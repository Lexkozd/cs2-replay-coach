$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeDir = Join-Path $env:USERPROFILE ".local\node"
if (Test-Path (Join-Path $nodeDir "node.exe")) {
    $env:PATH = "$nodeDir;$env:PATH"
    $env:NODE_OPTIONS = "--use-system-ca"
}

Write-Host "Starting CS2 Replay Coach Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$backend = Start-Process -FilePath "$root\backend\.venv\Scripts\uvicorn.exe" `
    -ArgumentList "backend.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
    -WorkingDirectory $root -PassThru

Write-Host "Starting CS2 Replay Coach Frontend (http://127.0.0.1:5173)..." -ForegroundColor Cyan
$frontend = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory "$root\frontend" -PassThru

Write-Host "Both services started! Press Ctrl+C to stop." -ForegroundColor Green
try {
    while (-not $backend.HasExited -and -not $frontend.HasExited) {
        Start-Sleep -Seconds 1
    }
} finally {
    if (-not $backend.HasExited) { Stop-Process -Id $backend.Id -Force }
    if (-not $frontend.HasExited) { Stop-Process -Id $frontend.Id -Force }
}
