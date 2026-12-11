[CmdletBinding()]
param(
    # Hidden test hook matching the secure writer. Normal users should omit it
    # and enter the key only in the hidden Read-Host prompt.
    [Parameter(DontShow = $true)]
    [Security.SecureString]$ApiKey,

    [Parameter(DontShow = $true)]
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($PSScriptRoot)) {
    throw 'Cannot determine the script directory. Run this script with -File.'
}

$testRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$envFile = Join-Path $testRoot '.env.local'
$exampleFile = Join-Path $testRoot '.env.example'
$secureWriter = [IO.Path]::GetFullPath(
    (Join-Path $PSScriptRoot '..\..\scripts\set-zhipu-api-key.ps1')
)

if (-not (Test-Path -LiteralPath $exampleFile -PathType Leaf)) {
    throw "Environment template not found: $exampleFile"
}
if (-not (Test-Path -LiteralPath $secureWriter -PathType Leaf)) {
    throw "Secure API key writer not found: $secureWriter"
}

if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) {
    Copy-Item -LiteralPath $exampleFile -Destination $envFile
}

$utf8 = [Text.UTF8Encoding]::new($false)
$content = [IO.File]::ReadAllText($envFile, $utf8)
$saltPattern = '(?m)^(?<prefix>[ \t]*LLM_RATE_LIMIT_SALT[ \t]*=[ \t]*)(?<value>[^\r\n]*)$'
$saltMatch = [regex]::Match($content, $saltPattern)
if (-not $saltMatch.Success) {
    throw 'LLM_RATE_LIMIT_SALT= is missing from the environment file.'
}
if ([string]::IsNullOrWhiteSpace($saltMatch.Groups['value'].Value)) {
    $bytes = [byte[]]::new(32)
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $generator.GetBytes($bytes)
    }
    finally {
        $generator.Dispose()
    }
    $salt = [Convert]::ToBase64String($bytes)
    $salt = $salt.Replace('+', '-')
    $salt = $salt.Replace('/', '_')
    $salt = $salt.TrimEnd('=')
    $content = [regex]::Replace(
        $content,
        $saltPattern,
        '${prefix}' + $salt,
        1
    )
    [IO.File]::WriteAllText($envFile, $content, $utf8)
    [Array]::Clear($bytes, 0, $bytes.Length)
    $salt = $null
}

$writerParameters = @{
    EnvFile = $envFile
}
if ($null -ne $ApiKey) {
    $writerParameters['ApiKey'] = $ApiKey
}
if ($DryRun) {
    $writerParameters['DryRun'] = $true
}

& $secureWriter @writerParameters

Write-Output 'Platform test model configuration is ready. The main product configuration was not changed.'
