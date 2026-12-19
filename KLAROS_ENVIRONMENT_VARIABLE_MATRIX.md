# KLAROS ENVIRONMENT VARIABLE MATRIX

Release commit: `0ee1bd274b3131f781c82f7af3ee56185965de57`
Generated: Round 2 of the staging/production-readiness task.
Method: enumerated every setting referenced in `backend/app/core/config.py`
(the single Pydantic `Settings` source of truth — all backend code reads
config through `get_settings()`, never `os.environ` directly, except the
handful of deployment/provisioning scripts noted below), every
`process.env.*` reference in `frontend/`, and every `${VAR}` substitution in
`docker-compose.yml` / `docker-compose.prod.yml`. **No secret value was read
or printed anywhere in this audit — only variable names.**

Legend — Required: `REQUIRED_RUNTIME` / `REQUIRED_BUILD` /
`REQUIRED_MIGRATION` / `OPTIONAL` / `DEVELOPMENT_ONLY` / `TEST_ONLY`.
Secret: `SECRET` / `NON-SECRET`.

## 1. Core / platform

| Variable | Component | Required | Purpose | Secret | Where configured | Status |
|---|---|---|---|---|---|---|
| `ENV` | backend | REQUIRED_RUNTIME | Selects environment (`development`/`staging`/`production`); gates `/docs`,`/redoc`,`/openapi.json` (disabled only in `production`, per `app/main.py`) | NON-SECRET | `.env.example`, `.env.staging.example` | Present in both examples |
| `DATABASE_URL` | backend, migrations | REQUIRED_RUNTIME, REQUIRED_MIGRATION | Primary async SQLAlchemy connection string the app runtime uses (intended to point at the restricted `klaros_app` role in prod) | SECRET (embeds credentials) | both examples | Present |
| `DATABASE_MIGRATION_URL` | migrations, `scripts/db/provision_*role.py` | REQUIRED_MIGRATION | Schema-owning role's connection string; used to run Alembic and to run the two role-provisioning scripts (GRANT-only, never alters the owner role) | SECRET | `.env.staging.example` only — **missing from `.env.example`** (dev likely always equals `DATABASE_URL`, acceptable but worth stating explicitly) | Gap: add to `.env.example` or document the dev-equivalence |
| `DISCOVERY_DATABASE_URL` | backend (system/global discovery identity) | OPTIONAL (falls back to `DATABASE_URL`-equivalent if unset — verify in code before marking required) | Connection used under the `klaros_discovery` restricted identity for cross-tenant discovery/system sweeps | SECRET | **Not in `.env.example` or `.env.staging.example`** | Gap — add |
| `JWT_SECRET` | backend auth | REQUIRED_RUNTIME | Signs/verifies access+refresh JWTs | SECRET | both examples (default `"change-me-in-production"` in code — must be overridden) | Present; code comment confirms unsafe default |
| `JWT_ALGORITHM` | backend auth | OPTIONAL (defaults `HS256`) | JWT signing algorithm | NON-SECRET | **not in either example** | Gap — low risk, has safe default |
| `ACCESS_TOKEN_EXPIRE_MINUTES` / `REFRESH_TOKEN_EXPIRE_DAYS` | backend auth | OPTIONAL (safe defaults) | Token lifetimes | NON-SECRET | not in examples | Gap, low risk |
| `INTEGRATION_CREDENTIAL_ENCRYPTION_KEY` | backend integrations | REQUIRED_RUNTIME before any real tenant integration credential is stored (code comment: falls back to an **insecure, publicly-known key** when unset) | Encrypts tenant-owned OAuth tokens/API keys at rest | SECRET | present in examples | **P1-relevant**: must be verified set to a real random value before any real tenant credential is stored in production — flagging for the security report |
| `CORS_ORIGINS` | backend | REQUIRED_RUNTIME | List of origins allowed to call the API (`CORSMiddleware`) | NON-SECRET | both examples, default `["http://localhost:3000"]` | **Must be updated for production to include `https://meetklaros.com` (and the frontend's deployed origin) — see architecture doc** |
| `FRONTEND_BASE_URL` | backend (OAuth redirect target) | REQUIRED_RUNTIME | Where the backend redirects the browser after provider OAuth callbacks (QuickBooks etc.) — distinct from `CORS_ORIGINS` | NON-SECRET | both examples, default `http://localhost:3000` | **Must be `https://meetklaros.com` in production** |

## 2. Frontend

| Variable | Component | Required | Purpose | Secret | Where configured | Status |
|---|---|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | frontend (build+runtime, bundled into client JS since `NEXT_PUBLIC_*`) | REQUIRED_BUILD, REQUIRED_RUNTIME | Base URL the browser calls for the API | NON-SECRET (by Next.js convention, anything `NEXT_PUBLIC_*` ships to the browser — confirmed this is the ONLY `process.env.*` reference found anywhere under `frontend/app`, `frontend/components`, `frontend/lib`) | `.env.example`, `frontend/.env.local` (local dev value `http://127.0.0.1:8000`) | **Must be `https://api.meetklaros.com` (or equivalent prod backend origin) in production** — see architecture doc for the api subdomain convention question |

No other `process.env.*` reference was found anywhere in the frontend tree —
this is a genuinely small, auditable surface.

## 3. Redis / background processing

| Variable | Component | Required | Purpose | Secret | Where configured | Status |
|---|---|---|---|---|---|---|
| `REDIS_URL` | backend (`app/core/rate_limit.py`, `app/events/factory.py`) | REQUIRED_RUNTIME in `production`-equivalent configs (rate limiting + EventBus transport genuinely read it — confirmed by grep, not assumed) | Redis connection string | SECRET if it embeds auth | both examples | Present. Confirmed real dependency, not invented — see round note below |
| `EVENT_TRANSPORT` | backend | REQUIRED_RUNTIME | Selects EventBus transport implementation (Redis-backed vs. in-process) | NON-SECRET | present in `.env` locally | Present |
| `EVENT_WORKER_POLL_SECONDS` | backend event worker | OPTIONAL | Poll interval for the event worker process | NON-SECRET | not in examples | Gap, low risk |
| `RATE_LIMIT_ENABLED` / `RATE_LIMIT_BACKEND` / `RATE_LIMIT_*_PER_MINUTE` (7 vars) | backend | OPTIONAL (safe defaults) | Rate-limit toggles/thresholds per endpoint class | NON-SECRET | `RATE_LIMIT_PUBLIC_INVITE_PER_MINUTE` missing from `.env.example`, rest present | Minor gap |

## 4. Temporal / workers

| Variable | Component | Required | Purpose | Secret | Where configured | Status |
|---|---|---|---|---|---|---|
| `TEMPORAL_HOST` | backend workers | REQUIRED_RUNTIME if Temporal workflows are enabled | Temporal server address | NON-SECRET | both examples, default `localhost:7233` | Present |
| `TEMPORAL_NAMESPACE` | backend workers | REQUIRED_RUNTIME | Temporal namespace | NON-SECRET | both examples | Present |
| `TEMPORAL_TASK_QUEUE` | backend workers | REQUIRED_RUNTIME | Task queue name | NON-SECRET | both examples | Present |

`docker-compose.yml` (dev/full stack) defines `temporal` + `temporal-ui`
services; `docker-compose.prod.yml` does **not** define Temporal, Redis, or
worker services at all — flagged in the architecture doc as something to
resolve (either prod runs a slimmer subset intentionally, or the prod
compose file is incomplete; not yet determined this round).

## 5. AI providers

| Variable | Component | Required | Purpose | Secret | Where configured | Status |
|---|---|---|---|---|---|---|
| `AI_PROVIDER` | backend | REQUIRED_RUNTIME | Selects active provider | NON-SECRET | not in either example (gap) | Gap |
| `OPENAI_API_KEY` | backend | REQUIRED_RUNTIME (for OpenAI) | OpenAI credential | SECRET | both examples | **Present in `backend/.env` — a real key is configured per prior-phase reports (not read/printed this round)** |
| `OPENAI_MODEL`, `OPENAI_REALTIME_MODEL`, `OPENAI_MAX_OUTPUT_TOKENS`, `OPENAI_MAX_RETRIES`, `OPENAI_TIMEOUT_SECONDS` | backend | OPTIONAL (defaults) | OpenAI tuning | NON-SECRET | `OPENAI_REALTIME_MODEL` missing from `.env.example`, rest present | Minor gap |
| `ANTHROPIC_API_KEY` + 4 tuning vars | backend | OPTIONAL/REQUIRED_RUNTIME if selected as provider | Anthropic credential + tuning | SECRET (key) / NON-SECRET (tuning) | present in examples | Present |
| `GOOGLE_API_KEY`, `GOOGLE_MODEL` | backend | OPTIONAL | Google AI provider | SECRET / NON-SECRET | **not in either example** | Gap |
| `GROQ_API_KEY`, `GROQ_MODEL`, `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `NVIDIA_API_KEY`, `NVIDIA_MODEL` | backend | OPTIONAL | Alternate AI providers | SECRET (keys) / NON-SECRET (models) | **not in either example** | Gap — these are additional provider options beyond the two documented; not in scope to add new providers, but should at least be listed |
| `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL` | backend (Discovery/Knowledge vector search) | REQUIRED_RUNTIME if semantic search features are used | Embedding model selection | NON-SECRET | present in examples | Present |
| `KNOWLEDGE_CHUNK_SIZE_CHARS`, `KNOWLEDGE_CHUNK_OVERLAP_CHARS`, `KNOWLEDGE_SEARCH_TOP_K`, `KNOWLEDGE_SEARCH_SCORE_THRESHOLD` | backend | OPTIONAL (defaults) | Knowledge-base chunking/retrieval tuning | NON-SECRET | present | Present |

## 6. Voice / speech (Twilio-adjacent)

| Variable | Component | Required | Purpose | Secret | Status |
|---|---|---|---|---|---|
| `STT_PROVIDER`, `TTS_PROVIDER`, `VOICE_AI_ENGINE` | backend voice pipeline | OPTIONAL | Provider selection | NON-SECRET | `VOICE_AI_ENGINE` missing from `.env.example` |
| `DEEPGRAM_API_KEY`, `ELEVENLABS_API_KEY` | backend voice pipeline | OPTIONAL | STT/TTS provider credentials | SECRET | present in examples |
| `SPEECH_TIMEOUT_SECONDS`, `VOICE_MAX_TURNS_PER_CALL`, `VOICE_MEDIA_STREAM_IDLE_TIMEOUT_SECONDS`, `VOICE_SILENCE_*` (3 vars) | backend voice pipeline | OPTIONAL (defaults) | Call-handling timing/thresholds | NON-SECRET | present |

## 7. Billing / Stripe

| Variable | Component | Required | Purpose | Secret | Status |
|---|---|---|---|---|---|
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | backend, tenant-facing billing | REQUIRED_RUNTIME if billing enabled | Stripe credential + webhook signature secret | SECRET | present in examples. **`backend/.env` holds a LIVE (`sk_live_`-class) key per prior-phase documentation — round 2 did not read it; all Stripe validation in this task must stay test-mode-safe per the task's own instruction** |
| `STRIPE_PLATFORM_SECRET_KEY`, `STRIPE_PLATFORM_WEBHOOK_SECRET` | backend (platform-level billing, distinct from per-tenant) | REQUIRED_RUNTIME if platform billing enabled | Platform Stripe account credential | SECRET | **not in either example** | Gap — notable since this is a second, distinct Stripe credential pair from the tenant one |
| `STRIPE_PRICE_SOLO`, `STRIPE_PRICE_GROWTH` | backend | REQUIRED_RUNTIME if billing enabled | Stripe Price IDs for plan tiers | NON-SECRET (IDs, not keys) | **not in either example** | Gap |
| `STRIPE_MAX_RETRIES`, `STRIPE_TIMEOUT_SECONDS` | backend | OPTIONAL | Stripe client tuning | NON-SECRET | present |

## 8. Other third-party integrations (OAuth-based, tenant-configured)

| Variable group | Purpose | Secret | Status |
|---|---|---|---|
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | SMS/voice | SID non-secret-ish/token SECRET | present in examples; present in `backend/.env` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALENDAR_MAX_RETRIES`, `GOOGLE_CALENDAR_TIMEOUT_SECONDS` | Google Calendar integration OAuth | SECRET (secret)/NON-SECRET (rest) | present |
| `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN` | Google Ads integration | SECRET | present |
| `GOOGLE_BUSINESS_CLIENT_ID`, `GOOGLE_BUSINESS_CLIENT_SECRET` | Google Business Profile | SECRET | present |
| `META_ADS_APP_ID`, `META_ADS_APP_SECRET` | Meta Ads | SECRET (secret) | present |
| `QUICKBOOKS_CLIENT_ID`, `QUICKBOOKS_CLIENT_SECRET`, `QUICKBOOKS_ENVIRONMENT`, `QUICKBOOKS_REDIRECT_URI`, `QUICKBOOKS_MAX_RETRIES`, `QUICKBOOKS_TIMEOUT_SECONDS` | QuickBooks integration | SECRET (secret)/NON-SECRET (rest) | present. `QUICKBOOKS_REDIRECT_URI` will need to point at the production domain once deployed — see architecture doc |
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` | Xero integration | SECRET | present |
| `JOBBER_CLIENT_ID`, `JOBBER_CLIENT_SECRET` | Jobber integration | SECRET | present |
| `SERVICETITAN_CLIENT_ID`, `SERVICETITAN_CLIENT_SECRET` | ServiceTitan integration | SECRET | present |
| `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL` | Transactional email | SECRET (key)/NON-SECRET (from-address) | present; present in `backend/.env` |

All of the above are `NOT_CONFIGURED` in `backend/.env` except Twilio,
SendGrid, and (per section 25's forthcoming integration smoke test) OpenAI
and Stripe — confirmed by key-name-only grep, no values read.

## 9. Storage / observability / misc

| Variable | Component | Required | Purpose | Secret | Status |
|---|---|---|---|---|---|
| `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY`, `OBJECT_STORAGE_SECRET_KEY` | backend file storage | OPTIONAL — falls back to `STORAGE_LOCAL_ROOT` local-disk adapter when `OBJECT_STORAGE_ENDPOINT` unset | Object storage for uploaded documents | SECRET (keys) | present in examples. **In production, local-disk storage is not durable/shared across instances — flag as a production limitation (P2) until real object storage (S3-compatible) is configured, which is itself EXTERNAL (needs a cloud storage account)** |
| `STORAGE_LOCAL_ROOT` | backend | DEVELOPMENT_ONLY in practice | Local disk fallback path | NON-SECRET | present |
| `SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE` | backend observability | OPTIONAL | Error tracking | SECRET (DSN embeds a project key) / NON-SECRET | **not in either example** | Gap — worth adding since observability (section 29) depends on it being configurable |
| `REVIEW_MARKETING_MIN_RATING`, `STALE_QUOTE_FOLLOWUP_DAYS` | backend business logic thresholds | OPTIONAL | Product behavior tuning, not infra | NON-SECRET | not in examples, low risk |

## 10. Database role provisioning (deployment scripts, not app runtime)

| Variable | Component | Required | Purpose | Secret | Status |
|---|---|---|---|---|---|
| `APP_DB_USER`, `APP_DB_PASSWORD` | `scripts/db/provision_app_role.py` (also referenced by `docker-compose.yml`) | REQUIRED_MIGRATION (one-time/idempotent provisioning step, not ongoing runtime) | Restricted runtime role credentials — this round provisioned `klaros_app` with these | SECRET (password) | compose + script env, not `.env.example` (expected — these are provisioning-time secrets, not app config) | Confirmed working this round against a genuinely-migrated DB |
| `DISCOVERY_DB_USER`, `DISCOVERY_DB_PASSWORD` | `scripts/db/provision_discovery_role.py` | REQUIRED_MIGRATION | Restricted discovery/system identity role credentials — this round provisioned `klaros_discovery` | SECRET | same as above | Confirmed working this round |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `docker-compose.yml` (postgres service) | REQUIRED_RUNTIME (compose-only) | Postgres bootstrap/owner role for the `postgres` container | SECRET (password) | compose env | Present |

## Summary

- **109** distinct settings fields enumerated in `backend/app/core/config.py`.
- **1** frontend `NEXT_PUBLIC_*` variable (`NEXT_PUBLIC_API_URL`) — the only
  `process.env.*` reference anywhere in `frontend/`.
- **21** backend settings exist in code but are **not listed in
  `.env.example`** (see per-section "Gap" notes above) — mostly either
  low-risk tunables with safe defaults, or additional AI-provider/Stripe
  platform/Sentry variables that deployers would otherwise have to discover
  by reading `config.py` directly. Classified **P3** (non-blocking
  documentation improvement) except `DATABASE_MIGRATION_URL` and
  `DISCOVERY_DATABASE_URL`, which are **P2** (operationally important —
  someone standing up a new environment from `.env.example` alone would
  miss the migration-owner URL and the discovery-identity URL entirely).
- **No actual secret value was read or printed** anywhere in this audit.
- Domain-dependent variables that need a production value once
  `meetklaros.com` is actually deployed to real infrastructure:
  `CORS_ORIGINS`, `FRONTEND_BASE_URL`, `NEXT_PUBLIC_API_URL`,
  `QUICKBOOKS_REDIRECT_URI`, `GOOGLE_REDIRECT_URI` — see
  `KLAROS_DEPLOYMENT_ARCHITECTURE.md` for the specific values and the
  current CORS configuration gap.
