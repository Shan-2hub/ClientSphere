$ErrorActionPreference = 'Stop'

if (!(Test-Path '.\compose.yaml') -or !(Test-Path '.\apps\api\prisma\schema.prisma')) {
    throw 'Run this script from the extracted ClientSphere project root (the folder containing compose.yaml).'
}

function Write-Utf8NoBom([string]$Path, [string]$Content) {
    [System.IO.File]::WriteAllText((Resolve-Path $Path).Path, $Content, (New-Object System.Text.UTF8Encoding($false)))
}

function Set-EnvValue([string]$Path, [string]$Key, [string]$Value) {
    $content = [System.IO.File]::ReadAllText((Resolve-Path $Path).Path)
    $pattern = '(?m)^' + [regex]::Escape($Key) + '=.*$'
    if ([regex]::IsMatch($content, $pattern)) {
        $content = [regex]::Replace($content, $pattern, "$Key=$Value")
    } else {
        $content = $content.TrimEnd() + "`r`n$Key=$Value`r`n"
    }
    Write-Utf8NoBom $Path $content
}

# Fix the Prisma generator declaration that caused P1012 in the worker image build.
$schemaPath = '.\apps\api\prisma\schema.prisma'
$schema = [System.IO.File]::ReadAllText((Resolve-Path $schemaPath).Path)
$schema = $schema.Replace('generator client { provider = "prisma-client-js" }', "generator client {`r`n  provider = `"prisma-client-js`"`r`n}")
Write-Utf8NoBom $schemaPath $schema

# Use host ports that do not collide with the user's existing projects.
$composePath = '.\compose.yaml'
$compose = [System.IO.File]::ReadAllText((Resolve-Path $composePath).Path)
$replacements = @(
    @('${WEB_ORIGIN:-http://localhost:3000}', '${WEB_ORIGIN:-http://localhost:3010}'),
    @('${NEXT_PUBLIC_API_URL:-http://localhost:4000/api/v1}', '${NEXT_PUBLIC_API_URL:-http://localhost:4010/api/v1}'),
    @('["4000:4000"]', '["4010:4000"]'),
    @('["3000:3000"]', '["3010:3000"]'),
    @('["127.0.0.1:8000:8000"]', '["127.0.0.1:8010:8000"]')
)
foreach ($pair in $replacements) { $compose = $compose.Replace($pair[0], $pair[1]) }
Write-Utf8NoBom $composePath $compose

# Update environment examples and the existing local .env without replacing generated secrets.
foreach ($path in @('.\.env.example', '.\.env')) {
    if (Test-Path $path) {
        Set-EnvValue $path 'WEB_ORIGIN' 'http://localhost:3010'
        Set-EnvValue $path 'NEXT_PUBLIC_API_URL' 'http://localhost:4010/api/v1'
        Set-EnvValue $path 'INTELLIGENCE_URL' 'http://localhost:8010'
    }
}

# Keep local non-Docker defaults and supporting tools aligned with the published host ports.
$configPath = '.\apps\api\src\config.ts'
$config = [System.IO.File]::ReadAllText((Resolve-Path $configPath).Path)
$config = $config.Replace("default('http://localhost:3000')", "default('http://localhost:3010')")
$config = $config.Replace("default('http://localhost:8000')", "default('http://localhost:8010')")
Write-Utf8NoBom $configPath $config

$clientPath = '.\apps\web\src\lib\api.ts'
$client = [System.IO.File]::ReadAllText((Resolve-Path $clientPath).Path).Replace('http://localhost:4000/api/v1', 'http://localhost:4010/api/v1')
Write-Utf8NoBom $clientPath $client

$packagePath = '.\package.json'
$package = Get-Content $packagePath -Raw | ConvertFrom-Json
$package.scripts.'dev:ai' = 'cd apps/intelligence && uvicorn app.main:app --reload --host 0.0.0.0 --port 8010'
$packageJson = $package | ConvertTo-Json -Depth 30
Write-Utf8NoBom $packagePath $packageJson

$postmanPath = '.\postman\ClientSphere.postman_collection.json'
if (Test-Path $postmanPath) {
    $postman = [System.IO.File]::ReadAllText((Resolve-Path $postmanPath).Path).Replace('localhost:4000', 'localhost:4010')
    Write-Utf8NoBom $postmanPath $postman
}

Write-Host ''
Write-Host 'ClientSphere local fixes applied.' -ForegroundColor Green
Write-Host 'Web app:       http://localhost:3010'
Write-Host 'API health:   http://localhost:4010/api/v1/health'
Write-Host 'API Swagger:  http://localhost:4010/api/docs'
Write-Host 'FastAPI docs: http://localhost:8010/docs'
Write-Host ''
Write-Host 'Existing .env secrets were preserved. Next run: docker compose up --build -d'
