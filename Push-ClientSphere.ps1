$ErrorActionPreference = 'Stop'

if (-not (Test-Path '.\compose.yaml') -or -not (Test-Path '.\apps\api') -or -not (Test-Path '.\apps\web')) {
    throw 'Run this script from the ClientSphere project root (the folder containing compose.yaml).'
}

if (-not (Test-Path '.\render.yaml')) {
    throw 'render.yaml is missing. Extract the deployment kit into this project folder and replace files when prompted.'
}

if (-not (Test-Path '.\.gitignore')) {
    throw '.gitignore is missing; restore the project .gitignore before continuing.'
}

# Ensure local secrets are ignored and are not accidentally committed.
if (-not (Select-String -Path '.\.gitignore' -Pattern '^\.env\*?$' -Quiet -ErrorAction SilentlyContinue)) {
    Add-Content '.\.gitignore' "`n.env`n.env.*`n!.env.example"
}

if (-not (Test-Path '.\.git')) {
    git init -b main
    if ($LASTEXITCODE -ne 0) { throw 'git init failed.' }
} else {
    git branch -M main
    if ($LASTEXITCODE -ne 0) { throw 'Could not set the current branch to main.' }
}

if (-not (git config user.name) -or -not (git config user.email)) {
    throw 'Git author identity is not configured. Run git config --global user.name "Your Name" and git config --global user.email "your-GitHub-email@example.com", then rerun this script.'
}

if (Test-Path '.\.env') {
    $trackedEnv = @(git ls-files -- .env)
    if ($trackedEnv.Count -gt 0) {
        git rm --cached -- .env | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Could not remove .env from the Git index.' }
    }
    git check-ignore -q .env
    if ($LASTEXITCODE -ne 0) { throw '.env is not ignored. Fix .gitignore before pushing.' }
}

$remoteNames = @(git remote)
if ($remoteNames -contains 'origin') {
    git remote set-url origin 'https://github.com/Shan-2hub/ClientSphere.git'
} else {
    git remote add origin 'https://github.com/Shan-2hub/ClientSphere.git'
}
if ($LASTEXITCODE -ne 0) { throw 'Could not configure the origin remote.' }

git add -A
if ($LASTEXITCODE -ne 0) { throw 'git add failed.' }

$staged = @(git diff --cached --name-only)
$unsafe = @($staged | Where-Object { (($_ -match '(^|/)\.env($|\.)') -and $_ -ne '.env.example') -or ($_ -match '\.(pem|key)$') })
if ($unsafe.Count -gt 0) {
    git reset | Out-Null
    throw "Secret-like files are staged; refusing to commit: $($unsafe -join ', ')"
}

if ($staged.Count -eq 0) {
    Write-Host 'No new file changes to commit. Attempting push of the current main branch.' -ForegroundColor Yellow
} else {
    git status --short
    git commit -m 'Initial commit: ClientSphere CRM platform'
    if ($LASTEXITCODE -ne 0) { throw 'Commit failed. Check the Git author identity and staged files.' }
}

git push -u origin main
if ($LASTEXITCODE -ne 0) { throw 'Push failed. Check GitHub sign-in / Git Credential Manager and retry.' }

Write-Host ''
Write-Host 'ClientSphere pushed to https://github.com/Shan-2hub/ClientSphere' -ForegroundColor Green
git log -1 --oneline
git status --short
