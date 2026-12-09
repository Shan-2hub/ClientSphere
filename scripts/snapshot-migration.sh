#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/../apps/api"
mkdir -p prisma/migrations/20261209000000_init
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/20261209000000_init/migration.sql
printf '%s\n' 'Created baseline migration. Review it before production use.'
