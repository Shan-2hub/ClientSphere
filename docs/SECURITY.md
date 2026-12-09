# Security and responsible-use controls

- **Identity:** bcrypt password hashes, minimum 12-character password validation, global unique email identity, short-lived signed access token, random hashed refresh token with rotation/revocation and one-time hashed invitation tokens.
- **Authorization:** tenant ID derives from verified JWT claims; organization-scoped database queries; role checks on admin/manager operations; lead ownership/creator restrictions; opportunity owner/member sharing; same-tenant validation on relationship links and assignment.
- **Input:** Zod on Express, Pydantic on FastAPI, file size and row validation, server-side state transitions, JSON schema allowlists for automation and agent tools.
- **AI:** server-only provider secrets, prompt version, request correlation ID, token/time budgets, deterministic fallback, prompt-injection refusal checks, record minimization, role/user/tenant-filtered retrieval, source evidence and human approval before write actions.
- **Integrations:** no real external delivery by default; explicit consent for sandbox events; shared-secret webhook authentication, event idempotency and validation of required contact data.
- **Observability:** request IDs, sanitized structured logs, audit records for relevant changes. Do not put passwords, refresh tokens, API keys or raw sensitive prompt data in logs.
- **Transport and infrastructure:** use HTTPS in deployed environments, keep database/Redis on private networks, use strong unique secrets, set backups and restore tests, rotate compromised credentials and configure rate/cost alerting.

This educational assessment build is not a legal, privacy or security certification. Use synthetic records only. Before real data, commission a security review, add production secret management and complete backup/restore, monitoring, penetration and incident exercises.
