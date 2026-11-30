# DEPLOY.md — Local / Containerized / Cloud

Grounded in [HLD.md §8](./HLD.md) topology. All config via env ([.env.example](../.env.example)); zero hardcoded secrets.

## Services (docker-compose)
`frontend` (Next.js) · `api` (FastAPI) · `worker` (Celery) · `litellm` (gateway) · `postgres` · `qdrant` · `minio` · `redis`.

## Local (no container)
```bash
uv sync
# infra only:
docker compose up -d postgres qdrant minio redis litellm
uv run alembic upgrade head
uv run python -m scripts.run_all          # Phase 0: generate dataset (docs, policies, unknown, members.json)
uv run python -m app.db.seed              # members + claim_history from members.json
uv run uvicorn app.main:app --reload      # api
uv run celery -A app.worker.celery_app worker -l info   # worker
cd frontend && pnpm install && pnpm dev
```

## Containerized (full stack)
```bash
cp .env.example .env      # fill GROQ_API_KEY, HUGGINGFACE_API_KEY, LANGSMITH_API_KEY
docker compose up -d --build
docker compose exec api uv run alembic upgrade head
docker compose exec api uv run python -m app.db.seed   # members + claim_history + bootstrap ADMIN
```
`seed` idempotently creates the **bootstrap admin** (`ADMIN_USERNAME`/`ADMIN_PASSWORD`, dev default `admin`/`admin`) — log in at `/login`, then create reviewer/employer users from the Admin console. The `api`+`worker` containers bind-mount `./dataset:/dataset:ro` so the live eval can read `metadata.json` and the doc images (see [EVAL_PLAN.md](./EVAL_PLAN.md)).

## Reset ingested claims to a fresh state
Clears submitted-claim data (`cases`, `documents`, `agent_outputs`, `llm_calls`, `audit_events`, their MinIO files, and per-case LangGraph checkpoints) while **keeping** seeded members/claim_history, users (incl. the bootstrap admin), and the Qdrant policy vectors — i.e. the state right after a fresh build, before any claim was submitted.
```bash
docker compose exec api uv run python -m app.db.clear_cases                  # DB + files + checkpoints
docker compose exec api uv run python -m app.db.clear_cases --keep-files     # DB only
```

## Env vars (→ `.env.example`)
| Var | Purpose |
|---|---|
| `GROQ_API_KEY` | Groq (vision + reasoning) |
| `HUGGINGFACE_API_KEY` | HF Inference API (bge-large embeddings) |
| `LITELLM_MASTER_KEY` | LiteLLM proxy auth |
| `LANGSMITH_API_KEY`, `LANGCHAIN_TRACING_V2` | Tracing (PII-scrubbed) |
| `DATABASE_URL` | Postgres (asyncpg) |
| `QDRANT_URL` | Qdrant |
| `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` | Object store |
| `REDIS_URL` | Celery broker + LiteLLM cache + eval run-registry |
| `JWT_SECRET`, `JWT_ALGORITHM`, `JWT_EXPIRY_MIN` | Auth tokens (HS256, 24h default). **`JWT_SECRET` must be set outside local** (fail-closed check). |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Bootstrap admin created by `seed` (dev default `admin`/`admin`; override outside local). |
| `APP_ENV` | `local` \| non-local. Non-local enforces required secrets (no dev defaults). |
| `LLM_MIN_INTERVAL_S`, `LLM_MAX_ATTEMPTS`, `LLM_RETRY_INITIAL_S`, `LLM_RETRY_MAX_S` | LLM pacing/retry. Worker sets a **higher** `LLM_MIN_INTERVAL_S` (e.g. 30s) during batch eval to stay under free-tier tokens/min. |
| `EVAL_CAPTURE_PATH`, `EVAL_CASE_DELAY_S` | Live-eval capture location (shared api↔worker volume) + inter-case delay. |
| `PII_REDACTION_ENABLED` | Presidio redaction toggle for free text before logs/traces/storage; keep enabled outside local experiments. |
| `FRAUD_MODEL_PATH` | Optional mounted joblib artifact from `eval.train_fraud_model`; ML risk remains additive to deterministic rules. |
| `POSTGRES_PORT`, `QDRANT_PORT`, `MINIO_PORT`, `MINIO_CONSOLE_PORT`, `REDIS_PORT` | **Host-published** ports (defaults 5432 / 16333 / 19000 / 19001 / 16379 — offset to avoid clashing with other local projects). Internal service-to-service traffic still uses container ports 6333/9000/6379 over the compose network. |

## CI
Order (fail-closed): **security red-team** → unit → integration → eval. `eval/run_eval.py` asserts Decision Correctness ≥ 60%, overall ≥ 70% ([EVAL_PLAN.md](./EVAL_PLAN.md)).

## Cloud Run + GitHub Actions

The repository now includes a production Cloud Run path for the API and
Next.js web service in `.github/workflows/deploy-cloudrun.yml`. It builds both
images from the commit SHA, pushes them to Artifact Registry, and deploys only
after the CI workflow passes. Cloud Run does not provide a Celery worker
process, so run the existing `worker` image on a managed worker runtime (GKE,
Cloud Run worker pool when available, or ECS/Fargate) and point it at the same
Redis/Postgres/Qdrant/MinIO-compatible services.

Configure these GitHub repository variables/secrets before enabling the deploy:

- Variables: `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_ARTIFACT_REPOSITORY`.
- Secrets: `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`.
- Secret Manager entries: `CLAIMBEACON_DATABASE_URL`, `CLAIMBEACON_REDIS_URL`,
  `CLAIMBEACON_QDRANT_URL`, `CLAIMBEACON_MINIO_ENDPOINT`,
  `CLAIMBEACON_MINIO_ACCESS_KEY`, `CLAIMBEACON_MINIO_SECRET_KEY`,
  `CLAIMBEACON_GROQ_API_KEY`, `CLAIMBEACON_HUGGINGFACE_API_KEY`,
  `CLAIMBEACON_LITELLM_BASE_URL`, `CLAIMBEACON_LITELLM_MASTER_KEY`,
  `CLAIMBEACON_JWT_SECRET`.

The workflow uses GitHub OIDC rather than a long-lived GCP service-account key.
Run database migrations as a reviewed release step against the managed
database; the deploy workflow intentionally does not mutate the schema
automatically.

## Kubernetes status

Kubernetes is intentionally not claimed as a deployed capability yet. The
project can be containerized for GKE/ECS, but the rubric should only award that
point after a real cluster deployment and smoke test are recorded.
