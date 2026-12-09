# ClientSphere deployment notes

## GitHub
Extract the contents of this kit into the existing ClientSphere project root, replacing `.gitignore` when prompted. The kit adds `render.yaml` and `Push-ClientSphere.ps1`.

From PowerShell in the folder containing `compose.yaml`:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
.\Push-ClientSphere.ps1
```

The script stages the project, checks that `.env` and key files are not staged, commits and pushes to `Shan-2hub/ClientSphere`.

## Render
The Blueprint defines a dedicated PostgreSQL database, private-access Key Value (Redis), a web API and a FastAPI intelligence web service in Singapore. Render generates the JWT, webhook and internal service secrets. During the first Blueprint sync, provide `WEB_ORIGIN` as the deployed Vercel frontend origin.

The BullMQ worker is not deployed in this free-tier Blueprint because Render background workers require a paid plan. It remains included in local Docker Compose. Do not claim hosted background-job execution until a worker is deployed on an approved paid plan.

Render free web services can sleep when idle, free Key Value is non-persistent, and free Postgres has a limited lifetime. This is an assessment/demo deployment, not a durable production data environment. Review Render's current plan limits before using real business data.

## Vercel
Create or connect a Vercel project named `clientsphere-crm` to `Shan-2hub/ClientSphere` with:
- Framework: Next.js
- Root directory: `apps/web`
- `NEXT_PUBLIC_API_URL`: `https://<clientsphere-api-host>/api/v1`

After Vercel gives the production frontend URL, set Render API `WEB_ORIGIN` to that exact origin, including `https://` and no trailing slash. Redeploy the API after changing it.

## Secrets
Never commit `.env`. Rotate the JWT, webhook and intelligence service secrets that were previously exposed in the shared terminal output. Use the generated Render secrets for the deployed environment; don't copy local development secrets into cloud settings.
