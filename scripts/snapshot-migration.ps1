$ErrorActionPreference = "Stop"
# Run after the schema and dependencies are installed. Review the SQL before production use.
$root = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $root "apps/api")
try {
  npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script | Set-Content -Encoding utf8 prisma/migrations/20261209000000_init/migration.sql
  if ($LASTEXITCODE -ne 0) { throw "Prisma migration diff failed" }
  Write-Host "Created baseline migration. Review it, then use prisma migrate deploy in production."
} finally { Pop-Location }
