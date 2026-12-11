[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-True {
    param(
        [Parameter(Mandatory = $true)]
        [bool]$Condition,

        [Parameter(Mandatory = $true)]
        [string]$Message
    )

    if (-not $Condition) {
        throw "测试失败：$Message"
    }
}

$scriptUnderTest = Join-Path $PSScriptRoot 'set-zhipu-api-key.ps1'
$realEnvPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\apps\web\.env.local'))
$testDirectory = Join-Path ([IO.Path]::GetTempPath()) "zhipu-key-script-test-$([Guid]::NewGuid().ToString('N'))"
$testEnvPath = Join-Path $testDirectory '.env.test'
$dummyOldKey = 'old-dummy-key-1234567890'
$dummyNewKey = 'new-dummy-key-0987654321'

try {
    New-Item -ItemType Directory -Path $testDirectory | Out-Null

    # Static safety checks. These are deliberately conservative and complement
    # the executable dry-run and temporary-file tests below.
    $source = [IO.File]::ReadAllText($scriptUnderTest)
    Assert-True ($source -match 'Read-Host[\s\S]*-AsSecureString') '必须使用隐藏输入。'
    Assert-True ($source -match 'MoveFileEx') '必须使用 Windows 同卷原子替换。'
    Assert-True ($source -notmatch '(?m)^\s*Copy-Item\b') '不得创建明文备份。'
    Assert-True ($source -match 'Remove-Item -LiteralPath \$temporaryPath') '必须清理临时文件。'

    # Reproduce the user's documented launch shape in a fresh Windows
    # PowerShell 5.1 process. The copied script resolves its own fake project
    # .env file, so this test never reads or writes the real .env.local.
    $fakeProject = Join-Path $testDirectory 'default-path-project'
    $fakeScripts = Join-Path $fakeProject 'scripts'
    $fakeWeb = Join-Path $fakeProject 'apps\web'
    $fakeScript = Join-Path $fakeScripts 'set-zhipu-api-key.ps1'
    $fakeWrapper = Join-Path $fakeProject 'invoke-default-path.ps1'
    $fakeEnv = Join-Path $fakeWeb '.env.local'
    [IO.Directory]::CreateDirectory($fakeScripts) | Out-Null
    [IO.Directory]::CreateDirectory($fakeWeb) | Out-Null
    [IO.File]::Copy($scriptUnderTest, $fakeScript)
    $fakeDefaultContent = "LLM_API_KEY=$dummyOldKey`r`nLLM_MODEL=glm-4.7-flash`r`n"
    [IO.File]::WriteAllText($fakeEnv, $fakeDefaultContent, [Text.UTF8Encoding]::new($false))
    $wrapperContent = @"
`$key = ConvertTo-SecureString '$dummyNewKey' -AsPlainText -Force
& '$fakeScript' -ApiKey `$key -DryRun
"@
    [IO.File]::WriteAllText($fakeWrapper, $wrapperContent, [Text.UTF8Encoding]::new($false))
    $fakeHashBefore = (Get-FileHash -LiteralPath $fakeEnv -Algorithm SHA256).Hash

    $startInfo = [Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = (Get-Command powershell.exe -ErrorAction Stop).Source
    $startInfo.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$fakeWrapper`""
    $startInfo.UseShellExecute = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.CreateNoWindow = $true
    $child = [Diagnostics.Process]::new()
    $child.StartInfo = $startInfo
    Assert-True $child.Start() '必须能启动独立 Windows PowerShell 回归进程。'
    $childOutput = $child.StandardOutput.ReadToEnd()
    $childError = $child.StandardError.ReadToEnd()
    $child.WaitForExit()
    Assert-True ($child.ExitCode -eq 0) "省略 -EnvFile 的文档命令必须成功；错误：$childError"
    Assert-True ($childOutput.Length -gt 0) '独立进程必须返回默认路径干跑结果。'
    Assert-True (-not $childOutput.Contains($dummyNewKey)) '独立进程输出不得泄露新密钥。'
    Assert-True ($fakeHashBefore -eq (Get-FileHash -LiteralPath $fakeEnv -Algorithm SHA256).Hash) '独立进程干跑不得修改假配置。'

    $original = "LLM_API_MODE=chat_completions`r`nLLM_API_KEY=$dummyOldKey`r`nLLM_MODEL=glm-4.7-flash`r`n"
    [IO.File]::WriteAllText($testEnvPath, $original, [Text.UTF8Encoding]::new($false))
    $hashBeforeDryRun = (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash
    $secureDummy = ConvertTo-SecureString $dummyNewKey -AsPlainText -Force

    $dryRunOutput = (& $scriptUnderTest -EnvFile $testEnvPath -ApiKey $secureDummy -DryRun 2>&1 | Out-String)
    $hashAfterDryRun = (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash
    Assert-True ($hashBeforeDryRun -eq $hashAfterDryRun) '干跑不得写入测试配置文件。'
    Assert-True (-not $dryRunOutput.Contains($dummyNewKey)) '干跑输出不得泄露新密钥。'
    Assert-True (-not $dryRunOutput.Contains($dummyOldKey)) '干跑输出不得泄露旧密钥。'

    $writeOutput = (& $scriptUnderTest -EnvFile $testEnvPath -ApiKey $secureDummy 2>&1 | Out-String)
    $expected = "LLM_API_MODE=chat_completions`r`nLLM_API_KEY=$dummyNewKey`r`nLLM_MODEL=glm-4.7-flash`r`n"
    $actual = [IO.File]::ReadAllText($testEnvPath)
    Assert-True ($actual -ceq $expected) '只能替换 LLM_API_KEY 的值，其他内容必须逐字保持。'
    Assert-True (-not $writeOutput.Contains($dummyNewKey)) '成功输出不得泄露新密钥。'
    Assert-True (-not $writeOutput.Contains($dummyOldKey)) '成功输出不得泄露旧密钥。'
    Assert-True (-not (Get-ChildItem -LiteralPath $testDirectory -Filter '*.tmp' -File)) '成功后不得残留临时文件。'

    $hashBeforeInvalid = (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash
    $shortDummy = ConvertTo-SecureString 'too-short' -AsPlainText -Force
    $invalidRejected = $false
    try {
        & $scriptUnderTest -EnvFile $testEnvPath -ApiKey $shortDummy -DryRun *> $null
    }
    catch {
        $invalidRejected = $true
    }
    Assert-True $invalidRejected '过短的密钥必须被拒绝。'
    Assert-True ($hashBeforeInvalid -eq (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash) '无效输入不得修改文件。'

    $duplicateContent = "LLM_API_KEY=$dummyOldKey`nLLM_MODEL=glm-4.7-flash`nLLM_API_KEY=$dummyOldKey`n"
    [IO.File]::WriteAllText($testEnvPath, $duplicateContent, [Text.UTF8Encoding]::new($false))
    $duplicateHash = (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash
    $duplicateRejected = $false
    try {
        & $scriptUnderTest -EnvFile $testEnvPath -ApiKey $secureDummy -DryRun *> $null
    }
    catch {
        $duplicateRejected = $true
    }
    Assert-True $duplicateRejected '重复的 LLM_API_KEY 行必须被拒绝。'
    Assert-True ($duplicateHash -eq (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash) '重复配置不得被修改。'

    $mixedCaseDuplicateContent = "LLM_API_KEY=$dummyOldKey`nllm_api_key=$dummyOldKey`n"
    [IO.File]::WriteAllText($testEnvPath, $mixedCaseDuplicateContent, [Text.UTF8Encoding]::new($false))
    $mixedCaseDuplicateHash = (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash
    $mixedCaseDuplicateRejected = $false
    try {
        & $scriptUnderTest -EnvFile $testEnvPath -ApiKey $secureDummy -DryRun *> $null
    }
    catch {
        $mixedCaseDuplicateRejected = $true
    }
    Assert-True $mixedCaseDuplicateRejected '大小写不同的重复 API Key 配置也必须被拒绝。'
    Assert-True ($mixedCaseDuplicateHash -eq (Get-FileHash -LiteralPath $testEnvPath -Algorithm SHA256).Hash) '大小写不同的重复配置不得被修改。'

    Assert-True ([IO.Path]::GetFullPath($testEnvPath) -ne $realEnvPath) '测试目标不得是真实 .env.local。'
    Write-Output 'PASS：Windows PowerShell 文档命令、隐藏输入、干跑不写入、单行替换、不泄密、无备份、清理临时文件、无效输入拒绝。'
}
finally {
    if (Test-Path -LiteralPath $testDirectory) {
        Remove-Item -LiteralPath $testDirectory -Recurse -Force -ErrorAction SilentlyContinue
    }
}
