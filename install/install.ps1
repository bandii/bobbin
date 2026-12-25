# Bobbin installer bootstrap for Windows (PowerShell 5.1 or later).
# Makes sure Git for Windows and Node.js are present, then hands over to install.js, which checks
# and installs everything else. Options: --check (only report, change nothing), --yes (do not ask),
# --host claude|opencode|both (read by install.js).
#
# If script execution is blocked: powershell -ExecutionPolicy Bypass -File install\install.ps1

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Check = $args -contains '--check'
$Yes = ($args -contains '--yes') -or ($args -contains '-y')
$Tested = Get-Content -Raw (Join-Path $Root 'plugin\tested-versions.json') | ConvertFrom-Json
$MinNode = [version]$Tested.node
$Problems = @()

# A wrong --host value stops here, before anything is installed.
for ($i = 0; $i -lt $args.Count; $i++) {
    if ($args[$i] -ceq '--host' -and @('claude', 'opencode', 'both') -cnotcontains $args[$i + 1]) {
        Write-Host 'Invalid --host value. Use --host claude, --host opencode or --host both. Nothing was changed.'
        exit 2
    }
}

function Update-SessionPath {
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $user = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machine;$user"
}

function Get-NodeVersion {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $null }
    $text = (& node --version) -replace '^v', ''
    try { return [version]$text } catch { return $null }
}

function Confirm-Install([string]$Label, [string[]]$Command) {
    Write-Host "$Label is needed. Command:"
    Write-Host "  $($Command -join ' ')"
    if ($Check) { return $false }
    if ($Yes) { return $true }
    $answer = Read-Host 'Run it? [y/N]'
    return $answer -match '^(y|yes)$'
}

function Invoke-Install([string]$Label, [string[]]$Command) {
    if (-not (Confirm-Install $Label $Command)) { return }
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        Write-Host "winget is not available. Install $Label by hand."
        return
    }
    Write-Host "> $($Command -join ' ')"
    & $Command[0] $Command[1..($Command.Length - 1)]
    if ($LASTEXITCODE -ne 0) { Write-Host "FAILED (exit code $LASTEXITCODE): $($Command -join ' ')" }
    Update-SessionPath
}

$WingetFlags = @('-e', '--source', 'winget', '--accept-package-agreements', '--accept-source-agreements')

# Git for Windows
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Invoke-Install 'Git for Windows' (@('winget', 'install', '--id', 'Git.Git') + $WingetFlags)
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    $Problems += 'Git for Windows: missing. Install it from https://git-scm.com/download/win'
}

# Node.js
$node = Get-NodeVersion
if ($null -eq $node) {
    Invoke-Install "Node.js $MinNode or newer" (@('winget', 'install', '--id', 'OpenJS.NodeJS.LTS') + $WingetFlags)
} elseif ($node -lt $MinNode) {
    Write-Host "Node.js $node is older than $MinNode."
    Invoke-Install "Node.js $MinNode or newer" (@('winget', 'upgrade', '--id', 'OpenJS.NodeJS.LTS') + $WingetFlags)
}
$node = Get-NodeVersion

if ($null -eq $node -or $node -lt $MinNode) {
    $found = if ($null -eq $node) { 'missing' } else { "too old ($node)" }
    $Problems += "Node.js: $found, need $MinNode or newer. Install it from https://nodejs.org/en/download"
    $bar = '=' * 64
    Write-Host ''
    Write-Host $bar
    Write-Host '!!! MISSING OR WRONG - Bobbin is NOT ready !!!'
    Write-Host $bar
    foreach ($p in $Problems) { Write-Host "  x $p" }
    Write-Host '  The remaining checks need Node.js; run this script again once it is installed.'
    Write-Host $bar
    exit 1
}

& node (Join-Path $PSScriptRoot 'install.js') @args
exit $LASTEXITCODE
