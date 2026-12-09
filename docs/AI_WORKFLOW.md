# AI assistant, retrieval and agent workflow

## Provider boundary
The Express assistant service supports an OpenAI-compatible `/chat/completions` endpoint configured through `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL` and `AI_API_KEY`. Provider secrets never reach Next.js. Calls have a timeout and token ceiling. When the provider is disabled, missing, or fails, a deterministic CRM summary is returned so core workflows continue. Prompt version: `clientsphere-assistant-v1`.

## Grounded retrieval
1. An organization administrator or sales manager requests re-indexing through `POST /api/v1/ai/knowledge/index`.
2. Express selects tenant-owned leads and opportunities. It attaches source type/ID, role scope, record owner/collaborator IDs, content hash and retention metadata.
3. FastAPI creates a versioned deterministic 96-dimensional feature-hash vector and stores the chunk projection in PostgreSQL `KnowledgeChunk`.
4. Retrieval filters by organization, role, permitted user ID, revocation and retention before similarity ranking. Re-indexing revokes outdated chunks for the same source; explicit source revocation is available internally.
5. Express assistant reads only CRM records the caller can access and includes authorized retrieval results as evidence. Source IDs are returned to the user.

The feature-hash vector is a deterministic local assessment implementation, not a claim of semantic model embeddings. Replace it with an evaluated embedding adapter when a provider is available. `KnowledgeChunk.vector` is JSONB and cosine is computed in the FastAPI service: appropriate for a bounded assessment dataset, not large-scale production retrieval.

## Bounded tools
Machine-readable definitions are in `apps/api/src/agents/tools.json` and returned by `GET /api/v1/agent/tools`.
- `count_open_opportunities`: read-only count and forecast of visible opportunities.
- `summarize_leads`: read-only, tenant/ownership-filtered lead summary.
- `propose_followup_task`: write proposal only; stores an `Approval` and does not create the task until manager/admin approval.

No arbitrary URL, SQL, shell or unrestricted API tool exists. Arguments are Zod-validated. Tool output includes source record IDs.

## Agent state graph
```mermaid
flowchart TD
  A[User goal] --> B[Classify intent]
  B --> C[Authorize allowlisted tool]
  C --> D[Retrieve permitted CRM records]
  D --> E{Read-only or write proposal?}
  E -->|Read-only| F[Return evidence and answer]
  E -->|Write proposal| G[Persist checkpoint + Approval]
  G --> H[Human manager/admin decision]
  H -->|Reject| I[Close as rejected]
  H -->|Approve| J[Validate again and execute idempotently]
  J --> K[Audit action and finalize]
```

Agent runs persist `currentNode`, state, bounded iteration count, checkpoint JSON, status and correlation ID. Consequential actions remain pending until an authorized human decision. Provider failure does not block non-AI CRM operations.

## Evaluation
`apps/api/src/services/crm-math.test.ts`, `apps/worker/src/safety.test.ts`, and `apps/intelligence/tests/test_intelligence.py` cover deterministic business rules, unsafe prompt patterns, tool allowlists, CSV normalization, duplicate candidates, feature-vector determinism and forecast math. `apps/intelligence/evaluation/golden_dataset.json` provides domain examples and `evaluation/run_eval.py` runs a small deterministic check. Use `docs/AI_REVIEW_RUBRIC.md` for human review when groundedness cannot be mechanically scored.
