# Contribution and review workflow

1. Create a feature branch from `main` using a focused name.
2. Keep CRM API, intelligence, UI and worker changes in clear modules.
3. Include deterministic tests for success, invalid input, authorization/boundary and failure behavior.
4. Treat database migrations, prompts, agent graphs, tool schemas and evaluation datasets as reviewed source artifacts.
5. Open a pull request using the template. Ask the appropriate owner to review migrations/security/agent changes.
6. Require CI to pass before merge. Configure branch protection, code-owner reviews and required status checks in GitHub repository settings.
7. Never commit `.env`, provider keys, customer data or other secrets.

The repository includes starter CODEOWNERS names. Replace those placeholders with real GitHub teams/users before turning on code-owner enforcement.
