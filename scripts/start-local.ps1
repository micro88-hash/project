[CmdletBinding()]
param([switch]$WebOnly)
$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path "$PSScriptRoot\..").Path

if (-not $WebOnly) {
  & "$PSScriptRoot\start-mongodb.ps1"
}

if (-not $WebOnly) {
  Start-Process powershell -WorkingDirectory $projectRoot -ArgumentList "-NoExit", "-Command", "pnpm dev:api"
}
Start-Process powershell -WorkingDirectory $projectRoot -ArgumentList "-NoExit", "-Command", "pnpm dev:web"
Write-Host "Local Lola Speak services have been launched."
