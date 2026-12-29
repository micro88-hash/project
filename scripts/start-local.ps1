# Starts the web app at http://127.0.0.1:5173. It needs no server.
#   -WithApi   also starts MongoDB and the API (apps/api), which the app does not use
[CmdletBinding()]
param([switch]$WithApi)
$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path "$PSScriptRoot\..").Path

if ($WithApi) {
  & "$PSScriptRoot\start-mongodb.ps1"
  Start-Process powershell -WorkingDirectory $projectRoot -ArgumentList "-NoExit", "-Command", "pnpm dev:api"
}
Start-Process powershell -WorkingDirectory $projectRoot -ArgumentList "-NoExit", "-Command", "pnpm dev:web"
Write-Host "Lola Speak starts at http://127.0.0.1:5173"
