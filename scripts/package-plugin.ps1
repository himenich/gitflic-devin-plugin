[CmdletBinding()]
param(
    [string]$OutputDir
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
if (-not $OutputDir) {
    $OutputDir = Join-Path $root "dist"
}

$manifestPath = Join-Path $root ".devin-plugin/plugin.json"
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
$version = $manifest.version
if (-not $version) {
    $version = "unversioned"
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$zipPath = Join-Path $OutputDir "gitflic-devin-plugin-v$version.zip"
if (Test-Path $zipPath) {
    Remove-Item $zipPath -Force
}

$items = @(
    ".devin-plugin",
    "skills",
    "scripts",
    "README.md",
    "README.ru.md",
    "LICENSE",
    "install.ps1",
    "install.sh",
    "mcp_config.example.json",
    ".env.example"
) | ForEach-Object { Join-Path $root $_ } | Where-Object { Test-Path $_ }

Compress-Archive -Path $items -DestinationPath $zipPath -CompressionLevel Optimal
Write-Host "Created $zipPath"
