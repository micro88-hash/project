[CmdletBinding()]
param(
  [string]$MongoDPath = "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe",
  [string]$DataPath = "C:\MongoDB\data",
  [string]$LogDirectory = "C:\MongoDB\log",
  [ValidateRange(1, 65535)]
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $MongoDPath -PathType Leaf)) {
  throw "MongoDB executable not found: $MongoDPath"
}

$listener = Test-NetConnection -ComputerName 127.0.0.1 -Port $Port -WarningAction SilentlyContinue
if ($listener.TcpTestSucceeded) {
  Write-Host "A service is already listening on 127.0.0.1:$Port."
  return
}

New-Item -ItemType Directory -Force -Path $DataPath, $LogDirectory | Out-Null
$logFile = Join-Path $LogDirectory "mongod.log"
$arguments = @(
  "--dbpath `"$DataPath`"",
  "--port $Port",
  "--bind_ip 127.0.0.1",
  "--logpath `"$logFile`"",
  "--logappend"
)

$process = Start-Process -FilePath $MongoDPath -ArgumentList ($arguments -join " ") -WindowStyle Hidden -PassThru
for ($attempt = 0; $attempt -lt 20; $attempt++) {
  Start-Sleep -Milliseconds 500
  if ($process.HasExited) {
    throw "MongoDB exited during startup. Check its log: $logFile"
  }
  $listener = Test-NetConnection -ComputerName 127.0.0.1 -Port $Port -WarningAction SilentlyContinue
  if ($listener.TcpTestSucceeded) {
    Write-Host "MongoDB started on 127.0.0.1:$Port (PID $($process.Id))."
    return
  }
}

throw "MongoDB did not start listening on 127.0.0.1:$Port. Check its log: $logFile"
