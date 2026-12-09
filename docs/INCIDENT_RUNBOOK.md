# Incident simulation and recovery runbook

## First response
1. Record UTC time, affected tenant, user-visible symptoms, request ID/correlation ID and suspected subsystem.
2. Preserve sanitized API/worker logs and relevant audit records. Do not export credentials or unnecessary customer fields.
3. Stop a repeated unsafe action by pausing the related automation rule, removing the queued job, or disabling the AI provider via `AI_ENABLED=false`. Preserve the normal CRM routes.
4. Verify database and Redis health; inspect idempotency keys, import batch reports and automation execution states.
5. Correct the root cause, add a deterministic regression test, replay only idempotent jobs and verify record counts/relationships.
6. Document impact, root cause, recovery, approvals, evidence and preventive controls.

## Scenario checklist
| Scenario | Detection | Containment / recovery | Regression test |
|---|---|---|---|
| Duplicate CSV import | Import batch duplicate count and lead dedupe key | Keep original record; do not mass-delete; correct normalized key and retry only invalid rows | Same email/phone imported twice creates one lead |
| Wrong lead assignment | Lead owner/creator and audit log | Manager reassigns to same-tenant active user; investigate import mapping | Reject cross-tenant or inactive owner |
| Automation repeats | BullMQ failed job + `AutomationExecution` and task `automationExecutionId` | Pause rule, stop repeat job, inspect idempotency key, retry after fix | Re-running same execution does not create a second task/activity |
| Forecast discrepancy | Compare open stages, amount, probability and returned assumptions | Reconcile stage/amount/probability; do not alter closed values without approval | Weighted forecast excludes closed stages and uses amount × probability |
| Slow reporting | Request ID, endpoint timing and DB query/index review | Reduce page size, investigate query plan, restore service | Bounded pagination and representative query test |
| AI provider outage | AI request metadata, latency/error rate and fallback provider | Set `AI_ENABLED=false` or keep deterministic fallback; CRM continues | Provider timeout returns safe fallback and core CRM endpoints stay available |
| Retrieval degradation | Retrieval result count/relevance and embedding version | Re-index authorized source records; revoke stale/deleted chunks | Another tenant/unauthorized owner/deleted chunk never appears |
| Repeated or unsafe tool proposal | Agent run/checkpoint, approval and audit trail | Do not approve; disable tool path; preserve approval evidence | Prompt injection/tool allowlist/approval boundary tests |

## Incident report template
- Incident ID / start and end time:
- Tenant and affected workflow:
- Detection and request/correlation IDs:
- Customer/business impact:
- Root cause:
- Containment performed:
- Recovery and data-consistency verification:
- Approval/audit evidence:
- Regression test added and result:
- Preventive follow-up and owner:
