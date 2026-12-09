# Test strategy and commands

## Deterministic local tests
- API domain logic: `npm --workspace apps/api test` covers explainable lead scores, normalized duplicate keys, forecast arithmetic and prompt-injection blocking.
- Worker boundaries: `npm --workspace apps/worker test` checks allowlisted actions and state validation.
- Python: `cd apps/intelligence && pip install -r requirements.txt && pytest -q` covers CSV normalization, duplicate candidates, invalid rows, deterministic vector features and forecast math.
- Golden evaluation: `cd apps/intelligence && python evaluation/run_eval.py` prints a versioned deterministic check report.
- Build/type checks: `npm run build` builds API, web and worker.

## Database-backed / browser tests to add during review
The project schema and APIs are designed for a disposable PostgreSQL/Redis environment. Execute Supertest integration cases for signup/signin/refresh/revoke, cross-tenant access, contact-company M:N integrity, opportunity collaborators, invalid transitions, duplicate concurrent imports, worker retry/idempotency, approval execution and failed-provider fallback. Add Playwright flows for account creation, lead creation, CSV upload, opportunity stage movement and task completion. Capture actual command output; never label an unexecuted test as passed.

## Suggested failure tests
- Missing JWT, expired access and revoked refresh token.
- Attempt to read a lead/opportunity from another tenant or a non-member opportunity.
- Duplicate email/phone in one CSV and concurrently submitted events.
- Invalid contact-company relationship and inactive/cross-tenant assignee.
- Invalid stage transition and unauthorized close.
- Automation action not on allowlist; failed action followed by same execution retry.
- Redis unavailable, database unavailable, AI provider timeout and FastAPI retrieval outage.
- Revoked/expired knowledge chunk and prompt injection in message/record content.
