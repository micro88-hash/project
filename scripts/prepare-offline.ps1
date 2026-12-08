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

Write-Host "Add the MongoDB Windows installer to $TransferDirectory\installers before transfer."
Write-Host "Redis is optional for the current foundation; add a Windows-compatible package only if enabling background jobs."
Write-Host "Offline preparation complete at $TransferDirectory"
