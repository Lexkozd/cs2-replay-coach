param(
    [Parameter(Position = 0)]
    [string]$Message = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Test-Path "$root\.git")) {
    throw "This folder is not initialized as a git repository."
}

$changes = git status --porcelain
if (-not $changes) {
    Write-Host "No uncommitted changes found. Checking if local branch is ahead of origin..." -ForegroundColor Yellow
    git push origin HEAD
    exit $LASTEXITCODE
}

if (-not $Message) {
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm"
    $Message = "Update CS2 Replay Coach ($timestamp)"
}

Write-Host "Staging changes..." -ForegroundColor Cyan
git add -A

Write-Host "Committing: $Message" -ForegroundColor Cyan
# post-commit hook handles pushing automatically when origin exists
git commit -m $Message
if ($LASTEXITCODE -ne 0) { throw "git commit failed." }

Write-Host "Done." -ForegroundColor Green
