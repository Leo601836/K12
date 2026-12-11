[CmdletBinding()]
param(
    [Parameter()]
    [string]$EnvFile,

    # This parameter exists so the script can be tested without an interactive
    # prompt. For normal use, omit it and enter the key in the hidden prompt.
    [Parameter(DontShow = $true)]
    [Security.SecureString]$ApiKey,

    [Parameter()]
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Windows PowerShell 5.1 can evaluate parameter default expressions before
# $PSScriptRoot is initialized. Resolve the default only after parameter
# binding so the documented `powershell.exe -File ...` command works reliably.
if ([string]::IsNullOrWhiteSpace($EnvFile)) {
    if ([string]::IsNullOrWhiteSpace($PSScriptRoot)) {
        throw '无法确定脚本目录；请使用 -File 运行此脚本。'
    }
    $EnvFile = Join-Path -Path $PSScriptRoot -ChildPath '..\apps\web\.env.local'
}

if (-not ('LocalAtomicFile' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class LocalAtomicFile
{
    private const int MOVEFILE_REPLACE_EXISTING = 0x1;
    private const int MOVEFILE_WRITE_THROUGH = 0x8;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool MoveFileEx(
        string existingFileName,
        string newFileName,
        int flags
    );

    public static void Replace(string sourcePath, string destinationPath)
    {
        if (!MoveFileEx(
            sourcePath,
            destinationPath,
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH
        ))
        {
            throw new Win32Exception(Marshal.GetLastWin32Error());
        }
    }
}
'@
}

function ConvertFrom-SecureValue {
    param(
        [Parameter(Mandatory = $true)]
        [Security.SecureString]$Value
    )

    $pointer = [IntPtr]::Zero
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    finally {
        if ($pointer -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        }
    }
}

$temporaryPath = $null
$plainTextKey = $null
$outputBytes = $null
$bodyBytes = $null
$saltBytes = $null
$rateLimitSalt = $null

try {
    $fullEnvPath = [IO.Path]::GetFullPath($EnvFile)
    if (-not (Test-Path -LiteralPath $fullEnvPath -PathType Leaf)) {
        throw "未找到配置文件：$fullEnvPath。请先从 apps\web\.env.example 创建 .env.local。"
    }

    if ($null -eq $ApiKey) {
        $ApiKey = Read-Host '请输入智谱 API Key（输入内容不会显示）' -AsSecureString
    }

    $plainTextKey = ConvertFrom-SecureValue -Value $ApiKey
    if ([string]::IsNullOrWhiteSpace($plainTextKey)) {
        throw 'API Key 不能为空。'
    }
    if ($plainTextKey.Length -lt 16 -or $plainTextKey.Length -gt 512) {
        throw 'API Key 长度不合理；应为 16 到 512 个字符。'
    }
    if ($plainTextKey -match '\s') {
        throw 'API Key 不能包含空格、换行或其他空白字符。'
    }

    $sourceBytes = [IO.File]::ReadAllBytes($fullEnvPath)
    $hasUtf8Bom = $sourceBytes.Length -ge 3 -and
        $sourceBytes[0] -eq 0xEF -and
        $sourceBytes[1] -eq 0xBB -and
        $sourceBytes[2] -eq 0xBF
    $offset = if ($hasUtf8Bom) { 3 } else { 0 }
    $utf8 = [Text.UTF8Encoding]::new($false, $true)

    try {
        $content = $utf8.GetString($sourceBytes, $offset, $sourceBytes.Length - $offset)
    }
    catch {
        throw '.env.local 不是有效的 UTF-8 文件；为避免损坏配置，脚本已停止。'
    }

    # The lookahead supports both LF and CRLF without consuming the newline,
    # so every other byte in the UTF-8 file remains unchanged.
    $keyLinePattern = '^(?<prefix>[ \t]*LLM_API_KEY[ \t]*=[ \t]*)(?<value>[^\r\n]*)(?=\r?$)'
    $keyLineRegex = [regex]::new(
        $keyLinePattern,
        [Text.RegularExpressions.RegexOptions]::Multiline -bor
            [Text.RegularExpressions.RegexOptions]::IgnoreCase
    )
    $keyLineMatches = $keyLineRegex.Matches($content)
    if ($keyLineMatches.Count -ne 1) {
        throw "配置文件中必须且只能有一行 LLM_API_KEY=；当前找到 $($keyLineMatches.Count) 行。脚本未修改文件。"
    }

    $updatedContent = $keyLineRegex.Replace(
        $content,
        [Text.RegularExpressions.MatchEvaluator]{
            param($match)
            return $match.Groups['prefix'].Value + $plainTextKey
        },
        1
    )

    $saltLinePattern = '^(?<prefix>[ \t]*LLM_RATE_LIMIT_SALT[ \t]*=[ \t]*)(?<value>[^\r\n]*)(?=\r?$)'
    $saltLineRegex = [regex]::new(
        $saltLinePattern,
        [Text.RegularExpressions.RegexOptions]::Multiline -bor
            [Text.RegularExpressions.RegexOptions]::IgnoreCase
    )
    $saltLineMatches = $saltLineRegex.Matches($updatedContent)
    if ($saltLineMatches.Count -ne 1) {
        throw "配置文件中必须且只能有一行 LLM_RATE_LIMIT_SALT=；当前找到 $($saltLineMatches.Count) 行。脚本未修改文件。"
    }

    $existingSalt = $saltLineMatches[0].Groups['value'].Value.Trim()
    if ([string]::IsNullOrWhiteSpace($existingSalt)) {
        $saltBytes = [byte[]]::new(32)
        $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $generator.GetBytes($saltBytes)
        }
        finally {
            $generator.Dispose()
        }
        $rateLimitSalt = [Convert]::ToBase64String($saltBytes)
        $rateLimitSalt = $rateLimitSalt.Replace('+', '-')
        $rateLimitSalt = $rateLimitSalt.Replace('/', '_')
        $rateLimitSalt = $rateLimitSalt.TrimEnd('=')
        $updatedContent = $saltLineRegex.Replace(
            $updatedContent,
            [Text.RegularExpressions.MatchEvaluator]{
                param($match)
                return $match.Groups['prefix'].Value + $rateLimitSalt
            },
            1
        )
    }
    elseif ($existingSalt.Length -lt 32) {
        throw 'LLM_RATE_LIMIT_SALT 长度不足 32 个字符；请清空该值后重新运行脚本以安全生成。'
    }

    if ($DryRun) {
        Write-Output '校验通过：干跑模式未写入任何文件，也未显示 API Key。'
        return
    }

    if ([string]::Equals($content, $updatedContent, [StringComparison]::Ordinal)) {
        Write-Output 'API Key 已是当前值；配置文件未改写。'
        return
    }

    $bodyBytes = $utf8.GetBytes($updatedContent)
    if ($hasUtf8Bom) {
        $outputBytes = [byte[]]::new($bodyBytes.Length + 3)
        $outputBytes[0] = 0xEF
        $outputBytes[1] = 0xBB
        $outputBytes[2] = 0xBF
        [Array]::Copy($bodyBytes, 0, $outputBytes, 3, $bodyBytes.Length)
    }
    else {
        $outputBytes = $bodyBytes
    }

    $directory = [IO.Path]::GetDirectoryName($fullEnvPath)
    $fileName = [IO.Path]::GetFileName($fullEnvPath)
    $temporaryPath = Join-Path $directory ".$fileName.$([Guid]::NewGuid().ToString('N')).tmp"

    $stream = [IO.FileStream]::new(
        $temporaryPath,
        [IO.FileMode]::CreateNew,
        [IO.FileAccess]::Write,
        [IO.FileShare]::None
    )
    try {
        $stream.Write($outputBytes, 0, $outputBytes.Length)
        $stream.Flush($true)
    }
    finally {
        $stream.Dispose()
    }

    # MoveFileEx performs a same-volume replacement without creating a
    # plaintext backup. If it fails, the temporary file is removed by the
    # finally block below.
    [LocalAtomicFile]::Replace($temporaryPath, $fullEnvPath)
    $temporaryPath = $null
    Write-Output '智谱 API Key 已安全写入本机 .env.local；密钥未显示，也未创建明文备份。'
}
finally {
    if ($null -ne $temporaryPath -and (Test-Path -LiteralPath $temporaryPath)) {
        Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue
    }
    if ($null -ne $outputBytes) {
        [Array]::Clear($outputBytes, 0, $outputBytes.Length)
    }
    if ($null -ne $bodyBytes -and -not [object]::ReferenceEquals($bodyBytes, $outputBytes)) {
        [Array]::Clear($bodyBytes, 0, $bodyBytes.Length)
    }
    if ($null -ne $saltBytes) {
        [Array]::Clear($saltBytes, 0, $saltBytes.Length)
    }
    $plainTextKey = $null
    $rateLimitSalt = $null
}
