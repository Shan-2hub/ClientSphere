# ClientSphere

ClientSphere is a multi-tenant CRM, sales pipeline and workflow automation platform built to the supplied Project 06 assessment. It includes a Next.js interface, an Express/Prisma business API, PostgreSQL, Redis/BullMQ worker and a separate FastAPI intelligence service.

## Requirements
- Docker Desktop with Compose (recommended), or Node.js 20+, Python 3.11+, PostgreSQL 16 and Redis 7.
- A real, unique password and signing secrets configured locally. Do not use production credentials in local development.

## Run with Docker (recommended)
1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INTEGRATION_WEBHOOK_SECRET`, and `INTELLIGENCE_TOKEN` to unique random values. For the database password, use URL-safe random text (for example, a base64url string) because Compose inserts it into the database URL. The database URL is configured by Compose.
2. Run `docker compose up --build -d`.
3. Check `http://localhost:4000/api/v1/health`, `http://localhost:8000/health` and `http://localhost:8000/docs` (bound to loopback for local assessment use), and `http://localhost:3000`.
4. Open the UI and create an account through **Sign up**. Registration creates a tenant organization and an organization administrator. No demo account or seeded private credentials are required.
5. API docs: `http://localhost:4000/api/docs` (OpenAPI JSON at `/api/openapi.json`); FastAPI docs are at `http://localhost:8000/docs`.

## Windows PowerShell quick start
```powershell
Expand-Archive .\ClientSphere_Project.zip -DestinationPath .
Set-Location .\ClientSphere
Copy-Item .env.example .env
# Generate five separate random values and paste them into the matching fields in .env.
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
notepad .env
docker compose up --build -d
docker compose ps
```
After the containers report healthy, open `http://localhost:3000` and choose **Sign up**. The five generated values map, in order, to `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INTEGRATION_WEBHOOK_SECRET`, and `INTELLIGENCE_TOKEN`. Keep `.env` private.

## Run without Docker
- `cp .env.example .env` and configure PostgreSQL/Redis plus secrets.
- `npm install`
- `npm run db:generate && npm run db:sync` (development bootstrap; see `apps/api/prisma/README.md` for reviewed production migration workflow)
- `npm run dev` (Next.js :3000, Express :4000, worker, FastAPI :8000).
- Python service: `cd apps/intelligence && python -m venv .venv`; activate it, then `pip install -r requirements.txt`; run `uvicorn app.main:app --reload --port 8000`.

## Main workflows
- Sign up / sign in, refresh and revoke sessions; organization and role are established server-side.
- Manage leads, contacts, companies, opportunities, pipelines, activities and tasks.
- Associate contacts with multiple companies and collaborate on opportunities with multiple representatives.
- Import CSV leads with normalization, validation, duplicate candidates and explainable configurable score factors.
- Configure automation triggers, conditions, actions and delayed jobs; review execution history and retries.
- Review pipeline conversion, velocity, weighted forecast and lead priority analytics.
- Use the CRM assistant for grounded summaries and safe suggestions. The mock provider works without a model account. Hosted OpenAI-compatible providers are optional and configured only on the server.
- Review sandbox email/calendar/telephony actions, external lead capture, consent and webhook status.

## Security and data boundaries
- The Express API is the authority for tenant and resource permissions. The browser never decides access.
- Passwords are hashed; short-lived access tokens and rotating, hashed refresh tokens are used. Sensitive config is environment-only.
- The AI assistant receives authorized CRM context only. It does not execute arbitrary SQL, URLs, shell commands or unrestricted API calls. Consequential actions require a separate approval step and audit record.
- Integration adapters are sandbox implementations unless real provider credentials and adapters are explicitly configured. This repository does not claim live third-party email, calendar or telephony connectivity by default.
- Use synthetic assessment data only. Configure TLS, private networking, backups, retention and monitoring before any real deployment.

## Tests and quality checks
- Install the Python environment before running root `npm test`; the command runs API/worker Vitest and FastAPI pytest suites.
- `npm run build` builds API, UI and worker.
- `cd apps/api && npm run db:diff > prisma/migrations/20261209000000_init/migration.sql` creates the initial reviewed migration snapshot; review it before using `npm run db:migrate` in production. The Docker Compose assessment bootstrap uses `prisma db push` only against its local development database.
- `cd apps/intelligence && pytest -q` runs Python tests.
- GitHub Actions runs the deterministic test suite and static checks. Live provider smoke tests are intentionally not required by CI.

## Assessment map
See `docs/ASSESSMENT_MATRIX.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/INCIDENT_RUNBOOK.md`, `docs/AI_WORKFLOW.md`, the OpenAPI definition and `postman/ClientSphere.postman_collection.json`.

## Evidence and known boundaries
The implementation includes working local workflows and deterministic test fixtures. Cloud DNS/HTTPS, actual cloud backup/restore, protected-branch settings, external production credentials, production observability/alerting, and live-provider smoke evidence must be configured in the target accounts and cannot be truthfully claimed by source code alone. Review the assessment matrix for each item and use real test output as evidence.
