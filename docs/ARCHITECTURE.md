# Architecture and data ownership

```mermaid
flowchart LR
  Browser[Next.js App Router] -->|JWT / REST| API[Express API]
  API --> PG[(PostgreSQL / Prisma)]
  API --> Redis[(Redis / BullMQ)]
  Redis --> Worker[Automation Worker]
  Worker --> PG
  API -->|Internal token| Intel[FastAPI Intelligence]
  Intel --> PG
  API --> External[Sandbox / approved providers]
```

## Service responsibilities
- **Next.js** owns presentation, form state, navigation and user feedback. It is not an authorization boundary and does not own business records.
- **Express** is the system's authoritative business API. It owns identity/session lifecycle, tenants, CRM entities, access rules, transitions, audits, approval records, automation rule creation and request correlation.
- **PostgreSQL** is the system of record. Prisma owns the schema and query layer. Relationships and uniqueness constraints protect data integrity.
- **FastAPI** owns domain processing: CSV preview/normalization/score factors, analytics contracts, deterministic feature embeddings, indexing and role/tenant-filtered retrieval. It writes only the `KnowledgeChunk` projection; authoritative CRM records remain in Express/PostgreSQL.
- **Redis/BullMQ worker** owns delayed automation execution and retry scheduling. Jobs identify database execution rows rather than carrying authoritative record state.

## Main relational entities
```mermaid
erDiagram
 Organization ||--o{ User : contains
 Organization ||--o{ Lead : owns
 Organization ||--o{ Contact : owns
 Organization ||--o{ Company : owns
 Contact ||--o{ ContactCompany : links
 Company ||--o{ ContactCompany : links
 Organization ||--o{ Pipeline : defines
 Pipeline ||--o{ Opportunity : groups
 Company ||--o{ Opportunity : associates
 Opportunity ||--o{ OpportunityMember : shares
 User ||--o{ OpportunityMember : collaborates
 User ||--o{ Lead : owns
 Lead ||--o{ Activity : records
 Opportunity ||--o{ Activity : records
 Lead ||--o{ Task : follows
 Opportunity ||--o{ Task : follows
 AutomationRule ||--o{ AutomationExecution : executes
 Organization ||--o{ AuditLog : records
 Organization ||--o{ KnowledgeChunk : indexes
```

## Data isolation
Every CRM entity carries `organizationId`. API queries bind the authenticated tenant ID rather than accepting a tenant ID from a browser form. Lead access uses owner/creator checks for sales representatives; manager/admin/support roles have the documented broader read boundary. Opportunity access uses owner or explicit `OpportunityMember` membership; managers/admins can inspect the organization pipeline. Contact-company links and opportunity collaborators are validated against active same-organization records before creation. FastAPI retrieval also filters by organization, role, allowed user IDs, revocation and retention date.

## Important design decisions
- Explicit join models preserve relationship metadata and permit uniqueness constraints.
- Refresh tokens are random, hashed at rest, rotated on refresh and revocable.
- Closed opportunity stage transitions are restricted to managers/admins; invalid transitions return conflict errors.
- CSV/webhook/automation retries use dedupe hashes or idempotency keys. Automation worker actions are allowlisted and idempotent per execution.
- Weighted forecast is amount × probability and excludes closed opportunities; assumptions are returned by the API.
- The local intelligence embedding is deterministic signed feature hashing (versioned). It keeps evaluation repeatable without an API key, with a documented scale/quality limitation.
