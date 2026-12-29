# Starts MongoDB (port 3000), the server with the accounts (port 3001) and the web app at http://127.0.0.1:5173.
#   -WebOnly   only the web app: it works without the server, but then progress stays on this PC
[CmdletBinding()]
param([switch]$WebOnly)
$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path "$PSScriptRoot\..").Path

if (-not $WebOnly) {
  & "$PSScriptRoot\start-mongodb.ps1"
  Start-Process powershell -WorkingDirectory $projectRoot -ArgumentList "-NoExit", "-Command", "pnpm server"
}
Start-Process powershell -WorkingDirectory $projectRoot -ArgumentList "-NoExit", "-Command", "pnpm dev:web"
Write-Host "Lola Speak starts at http://127.0.0.1:5173"
