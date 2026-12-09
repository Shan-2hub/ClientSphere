from __future__ import annotations

import csv
import hashlib
import hmac
import io
import logging
import math
import os
import re
import time
from collections import Counter
from contextlib import contextmanager
from typing import Any, Literal
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(message)s")
logger = logging.getLogger("clientsphere-intelligence")
DATABASE_URL = os.getenv("DATABASE_URL", "")
SERVICE_TOKEN = os.getenv("INTELLIGENCE_TOKEN", "")
EMBEDDING_VERSION = "hash-embedding-v1"
app = FastAPI(title="ClientSphere Intelligence Service", version="1.0.0", description="CSV normalization, CRM analytics, role-aware retrieval and bounded assistant support.")
app.add_middleware(CORSMiddleware, allow_origins=[], allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type", "X-Service-Token"])

class CSVRequest(BaseModel):
    content: str = Field(min_length=5, max_length=5_000_000)
    scoring_weights: dict[str, int] = Field(default_factory=lambda: {"email": 30, "phone": 20, "company": 20, "title": 15, "source": 15})

class Deal(BaseModel):
    amount: float = Field(ge=0)
    probability: int = Field(ge=0, le=100)
    stage: str
    created_at_days: int = Field(ge=0)
    expected_close_days: int | None = None

class ForecastRequest(BaseModel):
    opportunities: list[Deal] = Field(max_length=10000)

class ChunkInput(BaseModel):
    source_type: str = Field(min_length=2, max_length=60)
    source_id: str = Field(min_length=1, max_length=160)
    content: str = Field(min_length=5, max_length=12000)
    role_scope: list[Literal["SALES_REP", "SALES_MANAGER", "MARKETING", "SUPPORT", "ADMIN"]] = Field(min_length=1)
    owner_user_id: str | None = None
    allowed_user_ids: list[str] = Field(default_factory=list)
    retention_until: str | None = None

class IngestRequest(BaseModel):
    organization_id: str
    chunks: list[ChunkInput] = Field(min_length=1, max_length=300)

class RetrieveRequest(BaseModel):
    organization_id: str
    user_role: Literal["SALES_REP", "SALES_MANAGER", "MARKETING", "SUPPORT", "ADMIN"]
    user_id: str
    query: str = Field(min_length=2, max_length=2000)
    limit: int = Field(default=8, ge=1, le=30)

@contextmanager
def db_connection():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is not configured")
    parsed = urlsplit(DATABASE_URL)
    query = [(key, value) for key, value in parse_qsl(parsed.query) if key != "schema"]
    dsn = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(query), parsed.fragment))
    # Match Prisma's schema parameter so local (public) and hosted (clientsphere)
    # databases keep the same tenant data isolated from other applications.
    schema_name = dict(parse_qsl(parsed.query)).get("schema", "public")
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", schema_name):
        raise RuntimeError("Invalid PostgreSQL schema name")
    conn = psycopg.connect(dsn, connect_timeout=4, options=f"-c search_path={schema_name}")
    try:
        yield conn
    finally:
        conn.close()

def require_service_token(x_service_token: str | None = Header(default=None)):
    if not SERVICE_TOKEN or not x_service_token or not hmac.compare_digest(x_service_token, SERVICE_TOKEN):
        raise HTTPException(status_code=401, detail="Internal service authentication failed")

def normalize(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip())

def stable_embedding(text: str, dimensions: int = 96) -> list[float]:
    """Deterministic signed hashing embedding for local, reproducible demos; not a hosted model vector."""
    vector = [0.0] * dimensions
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    for token in tokens:
        digest = hashlib.sha256(token.encode()).digest()
        index = int.from_bytes(digest[:4], "big") % dimensions
        sign = 1.0 if digest[4] % 2 else -1.0
        vector[index] += sign * (1.0 + math.log1p(len(token)))
    norm = math.sqrt(sum(x*x for x in vector)) or 1.0
    return [round(x / norm, 7) for x in vector]

def cosine(left: list[float], right: list[float]) -> float:
    return sum(a*b for a, b in zip(left, right))

def csv_process(payload: CSVRequest) -> dict[str, Any]:
    weights = payload.scoring_weights
    if any(not isinstance(v, int) or v < 0 for v in weights.values()) or sum(weights.values()) <= 0:
        raise HTTPException(status_code=422, detail="Scoring weights must be non-negative integers with a positive total")
    reader = csv.DictReader(io.StringIO(payload.content))
    if not reader.fieldnames:
        raise HTTPException(status_code=422, detail="CSV header row is required")
    output, seen, invalid, duplicate = [], set(), 0, 0
    for row_number, raw in enumerate(reader, start=2):
        row = {str(k or "").strip().lower().replace(" ", "_"): normalize(v) for k, v in raw.items()}
        first = row.get("firstname") or row.get("first_name") or row.get("name")
        email = (row.get("email") or "").lower()
        phone = re.sub(r"\D", "", row.get("phone") or "")
        if not first or not (email or phone):
            invalid += 1
            output.append({"row": row_number, "status": "INVALID", "reason": "first name and email or phone are required"})
            continue
        key = email or phone
        if key in seen:
            duplicate += 1
            output.append({"row": row_number, "status": "DUPLICATE_IN_FILE", "key": key})
            continue
        seen.add(key)
        first_name = first.split()[0]
        last_name = (row.get("last_name") or " ".join(first.split()[1:])).strip()
        factors = {"email": bool(email), "phone": bool(phone), "company": bool(row.get("company") or row.get("company_name")), "title": bool(row.get("title")), "source": bool(row.get("source"))}
        raw_score = sum(weights.get(name, 0) for name, present in factors.items() if present)
        max_score = sum(weights.values())
        score = round(100 * raw_score / max_score)
        output.append({"row": row_number, "status": "VALID", "lead": {"firstName": first_name, "lastName": last_name, "email": email or None, "phone": phone or None, "companyName": row.get("company") or row.get("company_name") or None, "title": row.get("title") or None, "source": row.get("source") or None}, "score": score, "scoreFactors": {name: weights.get(name, 0) if present else 0 for name, present in factors.items()}})
    return {"totalRows": len(output), "validRows": len(output) - invalid - duplicate, "duplicateCandidates": duplicate, "invalidRows": invalid, "rows": output, "scoringVersion": "lead-score-v1"}

@app.middleware("http")
async def request_metrics(request: Request, call_next):
    started = time.perf_counter()
    request_id = request.headers.get("x-request-id") or hashlib.md5(f"{time.time_ns()}".encode()).hexdigest()
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("request_failed request_id=%s path=%s", request_id, request.url.path)
        raise
    response.headers["x-request-id"] = request_id
    logger.info("request_complete request_id=%s method=%s path=%s status=%s latency_ms=%s", request_id, request.method, request.url.path, response.status_code, round((time.perf_counter()-started)*1000, 2))
    return response

@app.get("/health")
async def health():
    return {"status": "ok", "service": "clientsphere-intelligence", "embeddingVersion": EMBEDDING_VERSION}

@app.get("/ready")
async def ready():
    try:
        if not DATABASE_URL:
            return {"ready": True, "database": "not-configured; non-persistent endpoints available"}
        async with _db_check():
            return {"ready": True, "database": "ready"}
    except Exception:
        raise HTTPException(status_code=503, detail="Database dependency unavailable")

class _db_check:
    async def __aenter__(self):
        await run_in_threadpool(self._check)
    async def __aexit__(self, *_):
        return False
    @staticmethod
    def _check():
        with db_connection() as conn:
            conn.execute("SELECT 1")

@app.post("/v1/imports/preview")
async def preview_import(payload: CSVRequest, _: None = Depends(require_service_token)):
    return await run_in_threadpool(csv_process, payload)

@app.post("/v1/analytics/forecast")
async def forecast(payload: ForecastRequest, _: None = Depends(require_service_token)):
    open_items = [item for item in payload.opportunities if item.stage not in {"CLOSED_WON", "CLOSED_LOST"}]
    total = sum(item.amount for item in open_items)
    weighted = sum(item.amount * item.probability / 100 for item in open_items)
    by_stage: dict[str, dict[str, float | int]] = {}
    for item in open_items:
        group = by_stage.setdefault(item.stage, {"count": 0, "amount": 0.0, "weighted": 0.0})
        group["count"] += 1
        group["amount"] += item.amount
        group["weighted"] += item.amount * item.probability / 100
    cycle_days = [item.created_at_days for item in payload.opportunities if item.stage == "CLOSED_WON"]
    return {"assumption": "Open weighted forecast is amount multiplied by probability; closed stages excluded.", "openPipeline": round(total, 2), "weightedForecast": round(weighted, 2), "byStage": by_stage, "salesVelocityDays": round(sum(cycle_days)/len(cycle_days), 2) if cycle_days else None, "sampleSize": len(payload.opportunities)}

@app.post("/v1/knowledge/ingest", dependencies=[Depends(require_service_token)])
async def ingest(payload: IngestRequest):
    def persist():
        inserted, skipped = 0, 0
        with db_connection() as conn:
            with conn.transaction():
                for chunk in payload.chunks:
                    content = normalize(chunk.content)
                    digest = hashlib.sha256(content.encode()).hexdigest()
                    embedding = stable_embedding(content)
                    conn.execute('UPDATE "KnowledgeChunk" SET "revokedAt"=NOW(), "updatedAt"=NOW() WHERE "organizationId"=%s AND "sourceType"=%s AND "sourceId"=%s AND "contentHash"<>%s AND "revokedAt" IS NULL', (payload.organization_id, chunk.source_type, chunk.source_id, digest))
                    result = conn.execute('''INSERT INTO "KnowledgeChunk" (id, "organizationId", "sourceType", "sourceId", "roleScope", "ownerUserId", "allowedUserIds", content, "contentHash", "embeddingVersion", vector, "retentionUntil", "updatedAt", "createdAt") VALUES (%s,%s,%s,%s,(%s)::"Role"[],%s,%s,%s,%s,%s,%s,%s,NOW(),NOW()) ON CONFLICT ("organizationId", "sourceType", "sourceId", "contentHash") DO NOTHING''', (f"k_{hashlib.sha256((payload.organization_id+chunk.source_id+digest).encode()).hexdigest()[:24]}", payload.organization_id, chunk.source_type, chunk.source_id, chunk.role_scope, chunk.owner_user_id, chunk.allowed_user_ids, content, digest, EMBEDDING_VERSION, psycopg.types.json.Json(embedding), chunk.retention_until))
                    inserted += result.rowcount
                    skipped += 1 - result.rowcount
        return {"inserted": inserted, "unchanged": skipped, "embeddingVersion": EMBEDDING_VERSION}
    try:
        return await run_in_threadpool(persist)
    except Exception as exc:
        logger.exception("knowledge_ingest_failed")
        raise HTTPException(status_code=503, detail="Knowledge ingestion could not be persisted") from exc

@app.post("/v1/knowledge/revoke", dependencies=[Depends(require_service_token)])
async def revoke(payload: dict[str, str]):
    organization_id = payload.get("organization_id", "")
    source_type = payload.get("source_type", "")
    source_id = payload.get("source_id", "")
    if not organization_id or not source_type or not source_id:
        raise HTTPException(status_code=422, detail="Organization, source type and source ID are required")
    def update():
        with db_connection() as conn:
            cur = conn.execute('UPDATE "KnowledgeChunk" SET "revokedAt"=NOW(), "updatedAt"=NOW() WHERE "organizationId"=%s AND "sourceType"=%s AND "sourceId"=%s AND "revokedAt" IS NULL', (organization_id, source_type, source_id))
            return cur.rowcount
    try:
        return {"revoked": await run_in_threadpool(update)}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Revocation service is unavailable") from exc

@app.post("/v1/knowledge/retrieve", dependencies=[Depends(require_service_token)])
async def retrieve(payload: RetrieveRequest):
    query_vector = stable_embedding(payload.query)
    def search():
        with db_connection() as conn:
            rows = conn.execute('''SELECT id, "sourceType", "sourceId", content, vector FROM "KnowledgeChunk" WHERE "organizationId"=%s AND (%s IN ('ADMIN','SALES_MANAGER','SUPPORT') OR (%s = ANY("roleScope") AND (%s = ANY("allowedUserIds") OR cardinality("allowedUserIds")=0))) AND "revokedAt" IS NULL AND ("retentionUntil" IS NULL OR "retentionUntil" > NOW()) AND vector IS NOT NULL LIMIT 1500''', (payload.organization_id, payload.user_role, payload.user_role, payload.user_id)).fetchall()
        scored=[]
        for row in rows:
            vector=row[4]
            if isinstance(vector, str):
                import json; vector=json.loads(vector)
            score=cosine(query_vector, vector)
            scored.append({"id":row[0],"sourceType":row[1],"sourceId":row[2],"content":row[3],"score":round(score,5)})
        return sorted(scored,key=lambda item:item["score"],reverse=True)[:payload.limit]
    try:
        results=await run_in_threadpool(search)
        return {"results":results,"embeddingVersion":EMBEDDING_VERSION,"grounded":bool(results)}
    except Exception as exc:
        logger.exception("retrieval_failed")
        raise HTTPException(status_code=503, detail="Knowledge retrieval is temporarily unavailable") from exc
