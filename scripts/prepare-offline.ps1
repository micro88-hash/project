[CmdletBinding()]
param(
  [string]$TransferDirectory = "$PSScriptRoot\..\offline-packages",
  [string]$PnpmVersion = "12.4.2"
)
$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path "$PSScriptRoot\..")
$npmStore = Join-Path $TransferDirectory "npm\store"
New-Item -ItemType Directory -Force -Path $npmStore | Out-Null
New-Item -ItemType Directory -Force -Path "$TransferDirectory\installers" | Out-Null

Write-Host "Preparing pnpm $PnpmVersion..."
corepack prepare "pnpm@$PnpmVersion" --activate
pnpm install --frozen-lockfile
pnpm fetch --store-dir $npmStore --frozen-lockfile

Write-Host "Also transfer the content pack (content-dist) and the caches of electron and electron-builder: see docs\OFFLINE_SETUP.md."
Write-Host "MongoDB is only needed for the API (apps\api)."
Write-Host "Offline preparation complete at $TransferDirectory"
