$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeDir = Join-Path $env:USERPROFILE ".local\node"
if (Test-Path (Join-Path $nodeDir "node.exe")) {
    $env:PATH = "$nodeDir;$env:PATH"
    $env:NODE_OPTIONS = "--use-system-ca"
}

Write-Host "[1/3] Building frontend production bundle..." -ForegroundColor Cyan
Set-Location "$root\frontend"
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }

Write-Host "[2/3] Ensuring PyInstaller is installed..." -ForegroundColor Cyan
Set-Location $root
if (-not (Test-Path "$root\backend\.venv\Scripts\pyinstaller.exe")) {
    $uvCmd = Get-Command uv -ErrorAction SilentlyContinue
    $localUv = Join-Path $env:USERPROFILE ".local\bin\uv.exe"
    if ($uvCmd) {
        & $uvCmd.Source pip install --python "$root\backend\.venv\Scripts\python.exe" pyinstaller
    } elseif (Test-Path $localUv) {
        & $localUv pip install --python "$root\backend\.venv\Scripts\python.exe" pyinstaller
    } else {
        & "$root\backend\.venv\Scripts\pip.exe" install pyinstaller
    }
    if ($LASTEXITCODE -ne 0) { throw "PyInstaller installation failed." }
}

Write-Host "[3/3] Packaging dist\CS2ReplayCoach.exe..." -ForegroundColor Cyan
& "$root\backend\.venv\Scripts\pyinstaller.exe" --clean --noconfirm "$root\CS2ReplayCoach.spec"
if ($LASTEXITCODE -ne 0) { throw "PyInstaller build failed." }

$exe = Get-Item "$root\dist\CS2ReplayCoach.exe"
Write-Host ("Done! Built {0} ({1:N1} MB)" -f $exe.FullName, ($exe.Length / 1MB)) -ForegroundColor Green
