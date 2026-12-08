[CmdletBinding()]
param(
  [string]$PackageDirectory = "$PSScriptRoot\..\offline-packages",
  [string]$PnpmVersion = "12.4.2"
)
$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path "$PSScriptRoot\..")
$store = Join-Path $PackageDirectory "npm\store"
if (-not (Test-Path $store)) { throw "Offline pnpm store not found: $store" }

corepack prepare "pnpm@$PnpmVersion" --activate
pnpm install --offline --frozen-lockfile --store-dir $store

Write-Host "Offline dependencies installed."
