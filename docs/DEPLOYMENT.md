# Deployment guide

## Local Compose
1. Copy `.env.example` to `.env` and replace the database password, JWT secrets, webhook secret and intelligence service token with unique random values. Do not commit `.env`.
2. Use a URL-safe database password when Compose builds `DATABASE_URL` from `POSTGRES_PASSWORD`.
3. Run `docker compose up --build -d` and `docker compose ps`.
4. Check API `/api/v1/health`, API `/api/v1/ready`, and intelligence `/health` from the internal network or a local test container.
5. Visit the web UI at `http://localhost:3000` and register an organization administrator.
6. `docker compose logs -f api worker intelligence` for sanitized service logs; `docker compose down` retains named volumes; `docker compose down -v` destroys local database/cache data.

## Production-like hosting checklist
- Use a private managed PostgreSQL and Redis service; never publish database/cache ports to the Internet.
- Generate unique secrets in the hosting secret manager. Do not bake keys into Docker images or expose them as `NEXT_PUBLIC_*`.
- Deploy the Express API and FastAPI intelligence service privately; expose only the HTTPS Next.js app and API/reverse proxy routes.
- Set `WEB_ORIGIN`, `NEXT_PUBLIC_API_URL`, `DATABASE_URL`, `REDIS_URL`, `INTELLIGENCE_URL`, `INTELLIGENCE_TOKEN`, provider settings and webhook secret per environment.
- Use reviewed Prisma migration SQL and `prisma migrate deploy`, not `db push`, for production schema changes.
- Configure DNS/TLS, HSTS, backups, point-in-time recovery, periodic restore drills, log/metric retention, rate and cost alerts, queue depth alerts, provider fallback and prompt rollback.
- Keep email/calendar/telephony sandbox until real provider credentials, consent/legal requirements and webhook verification are configured.

Cloud vendor-specific deployment is deliberately not claimed here. The repository owner must configure and capture hosting account evidence.
