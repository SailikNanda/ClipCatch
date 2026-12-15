$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$keyPath = Join-Path $env:USERPROFILE ".tauri\clipcatch-updater.key"
$passwordPath = Join-Path $env:USERPROFILE ".tauri\clipcatch-updater.password.txt"

if (-not $env:TAURI_SIGNING_PRIVATE_KEY) {
  if (-not (Test-Path -LiteralPath $keyPath)) {
    throw "Updater private key not found at $keyPath. Restore the backup or set TAURI_SIGNING_PRIVATE_KEY."
  }
  $env:TAURI_SIGNING_PRIVATE_KEY = [System.IO.File]::ReadAllText($keyPath)
}

if (-not $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
  if (-not (Test-Path -LiteralPath $passwordPath)) {
    throw "Updater key password not found at $passwordPath. Restore the backup or set TAURI_SIGNING_PRIVATE_KEY_PASSWORD."
  }
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [System.IO.File]::ReadAllText($passwordPath)
}

Write-Host "Building ClipCatch with updater signing enabled..."
Push-Location $repoRoot
try {
  npm run tauri build
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}
