# Deployment status and scope

The local Docker Compose stack includes the web app, Express API, FastAPI intelligence service, PostgreSQL, Redis and BullMQ worker. The Render free-tier Blueprint deploys the API, FastAPI intelligence service, PostgreSQL and Redis. The BullMQ worker is intentionally not included in the free Render Blueprint because Render background workers require a paid plan; it remains available in the local Compose stack.

Before using the cloud deployment, set the API `WEB_ORIGIN` to the exact Vercel production URL and Vercel `NEXT_PUBLIC_API_URL` to the Render API URL plus `/api/v1`. Both are environment settings, not code constants.

The Blueprint configures database and cache IP allowlists to block external ingress. Render service-to-service traffic uses the private network. The intelligence endpoints that process application data require the service token; the public `/health`, `/ready`, and API documentation paths are health/documentation endpoints.

Free services are suitable for evaluation only: web services can spin down when idle, free Key Value is non-persistent, and free Postgres has a limited lifetime. Do not store real customer data or treat this as durable production hosting.
