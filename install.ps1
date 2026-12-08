[CmdletBinding()]
param(
    [string]$Source = "https://github.com/himenich/gitflic-devin-plugin.git",
    [switch]$Local
)

$ErrorActionPreference = "Stop"

$devin = Join-Path $env:LOCALAPPDATA "Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe"
if (-not (Test-Path $devin)) {
    $command = Get-Command devin -ErrorAction SilentlyContinue
    if ($command) {
        $devin = $command.Source
    } else {
        throw "Devin CLI was not found. Install Devin or add devin to PATH."
    }
}

& $devin auth status | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Devin CLI is not logged in. Run this first:"
    Write-Host "  & `"$devin`" auth login"
    exit 1
}

if ($Local) {
    Write-Host "Installing linked local plugin from $PSScriptRoot ..."
    & $devin plugins install --local -y $PSScriptRoot
} else {
    Write-Host "Installing GitFlic plugin from $Source ..."
    & $devin plugins install -y $Source
}

if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "Installed. Start a new Devin session, then configure Customize -> MCPs -> gitflic -> Connect."
Write-Host "Cloud default: https://api.gitflic.ru"
Write-Host "Self-hosted: set GITFLIC_API_URL to your instance URL or /rest-api endpoint."
