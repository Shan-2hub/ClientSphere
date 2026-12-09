# Database bootstrap and migration workflow

The Compose development bootstrap runs `prisma db push --skip-generate` against the local assessment database so the project can be started without a hand-maintained migration history. This is intentionally a development bootstrap, not the production deployment strategy.

Before a production-like deployment, run `npm run db:diff` from `apps/api` (or `scripts/snapshot-migration.ps1` from PowerShell) to generate the initial SQL snapshot in `prisma/migrations/20261209000000_init/migration.sql`. Review that SQL as a pull request, apply it to an empty staging database, verify the schema and seed/restore process, and use `npm run db:migrate` (`prisma migrate deploy`) in deployment. Do not use `db push` against production data.
