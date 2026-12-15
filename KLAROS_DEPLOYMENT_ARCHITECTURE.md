# KLAROS DEPLOYMENT ARCHITECTURE

Release commit: `0ee1bd274b3131f781c82f7af3ee56185965de57`
Round: 2 of the staging/production-readiness task.

## Environment clarification (binding)

This sandbox has no real cloud hosting account, no DNS access, and no
container orchestration platform connected (Docker itself is unavailable
here). "Staging deployment" in this and all other task documents means: the
real FastAPI backend, the real Next.js frontend, and a real disposable
PostgreSQL (built from the `pgserver` PyPI package, the methodology this
repository has used consistently since Phase 0) run as real local processes
on this machine, validated with a real browser. Where this document
describes a production target, it describes the **intended** architecture —
it does not claim anything is actually deployed to that target.

## Production domain

**`meetklaros.com`** is the intended production domain (confirmed by the
project coordinator this round; previously undetermined/TBD in earlier
planning documents such as `.env.staging.example`'s own comment that the
PaaS-vs-self-hosted platform choice was still open). This round documents it
as the specific target everywhere a domain/base-URL value is referenced.
Actual DNS registration/configuration, TLS certificate issuance, and real
hosting deployment to this domain remain **EXTERNAL** — none of them are
achievable from this sandbox (no DNS access, no cloud account, no CA
interaction). What follows documents what the configuration should be once
that external provisioning happens, not that it has happened.

Convention used throughout this document and the runbook: the frontend is
served from the apex/`www`, the API from an `api.` subdomain — i.e.:

- Frontend production origin: `https://meetklaros.com`
- Backend/API production origin: `https://api.meetklaros.com`

This matches the existing `NEXT_PUBLIC_API_URL` / `FRONTEND_BASE_URL`
separation already present in the codebase (see
`KLAROS_ENVIRONMENT_VARIABLE_MATRIX.md` §1-2) and is the standard pattern
for a Next.js frontend + separate FastAPI backend. If the actual deployment
instead reverse-proxies the API under `https://meetklaros.com/api`, only
`NEXT_PUBLIC_API_URL` and the backend's CORS entry need to change — no code
restructuring is implied either way.

### CORS / trusted-host / CSRF configuration check (this round's concrete finding)

Grepped the actual codebase rather than assuming:

- `backend/app/main.py` wires `CORSMiddleware` with
  `allow_origins=settings.CORS_ORIGINS` (`app/main.py:141-142`).
- `backend/app/core/config.py:121` — `CORS_ORIGINS: list[str] =
  ["http://localhost:3000"]` is the only default; **neither
  `.env.example` nor `.env.staging.example` currently references
  `meetklaros.com` or any production-looking origin anywhere** — both only
  ever show the localhost default or leave it to be filled in.
- **No `TrustedHostMiddleware` (FastAPI/Starlette's host-header
  allowlist) is registered anywhere in `backend/app/main.py`.** This is a
  genuine gap, not just a documentation gap: today, nothing in the
  application itself restricts which `Host` header is accepted (that
  protection would need to come from a reverse proxy/load balancer in
  front of the real deployment, which is itself EXTERNAL infra). Flagging
  this as **P2** (important operational limitation, not a hard blocker
  since a correctly configured reverse proxy in front of the real
  deployment mitigates it) — documenting it here rather than silently
  adding a new middleware, since adding `TrustedHostMiddleware` would be
  a genuine (if small) code change and this round's job is to document,
  not to expand scope unilaterally. Recommend as a concrete follow-up:
  add `TrustedHostMiddleware` scoped to `["meetklaros.com",
  "api.meetklaros.com", "www.meetklaros.com"]` in production.
- No CSRF-token middleware was found; the app relies on JWT
  bearer-token auth (not cookie-session auth) for its API, which is the
  standard reason CSRF protection is unnecessary for a pure
  `Authorization: Bearer` API — consistent with what `app/main.py` and
  `app/core/config.py` show. Documenting this as intentional architecture,
  not a gap.

**Concrete production configuration action item (documented, not applied —
this is `.env` content, never committed):**

```
CORS_ORIGINS=["https://meetklaros.com","https://www.meetklaros.com"]
FRONTEND_BASE_URL=https://meetklaros.com
NEXT_PUBLIC_API_URL=https://api.meetklaros.com
QUICKBOOKS_REDIRECT_URI=https://api.meetklaros.com/api/v1/integrations/quickbooks/callback   # exact path TBD — see note below
GOOGLE_REDIRECT_URI=https://api.meetklaros.com/api/v1/integrations/google-calendar/callback  # exact path TBD — see note below
```

The exact OAuth callback paths above are illustrative based on the variable
names; confirming the real route paths for `QUICKBOOKS_REDIRECT_URI` and
`GOOGLE_REDIRECT_URI` against the actual integration router files is
deferred to a later round's integration smoke test (section 25) rather than
guessed further here.

## Deployment model

Existing repository infrastructure (preferred over introducing anything
new, per task scope rules):

- `docker-compose.yml` — full local/dev stack: `postgres`, `redis`,
  `temporal`, `temporal-ui`, `backend`, `worker`, `event-worker`,
  `frontend`.
- `docker-compose.prod.yml` — production-oriented compose: only
  `postgres`, `backend`, `frontend`. **Notably does not define `redis`,
  `temporal`, `worker`, or `event-worker` services.** Not yet resolved
  this round whether that's intentional (e.g. prod is meant to point at
  externally-managed Redis/Temporal rather than running them in the same
  compose file) or an incomplete file. Flagged **P2** pending
  confirmation; will check `DEPLOYMENT_RUNBOOK.md`/`DOCKER_DEPLOYMENT.md`
  (existing root-level docs) in a follow-up round before concluding
  either way.
- `backend/Dockerfile`, `backend/Dockerfile.combined`, `frontend/Dockerfile`
  exist — containerization is already the established path, consistent
  with "prefer existing project infrastructure."

| Layer | Target | This round's status |
|---|---|---|
| FRONTEND | Next.js, built via `frontend/Dockerfile`, served at `https://meetklaros.com` in production | Not yet run this round (prior rounds validated build/typecheck per baseline: PASS/PASS) |
| BACKEND | FastAPI, built via `backend/Dockerfile`/`Dockerfile.combined`, served at `https://api.meetklaros.com` | Not yet run as a live process this round; DB layer validated (see below) |
| DATABASE | PostgreSQL 16, restricted `klaros_app`/`klaros_discovery` runtime roles over a `klaros`-equivalent owner-migrated schema | **Validated this round** — see "Database validation" below |
| REDIS | Confirmed real dependency (rate limiting + EventBus transport in `app/core/rate_limit.py`, `app/events/factory.py`) | Not yet stood up this round — deferred to next round |
| TEMPORAL | Referenced via `TEMPORAL_HOST`/`NAMESPACE`/`TASK_QUEUE` settings and present in dev compose; not present in prod compose | Not yet validated this round |
| WORKERS | `worker` + `event-worker` services in dev compose | Not yet started this round |
| FILE STORAGE | Local-disk adapter (`STORAGE_LOCAL_ROOT`) by default; falls back to S3-compatible `OBJECT_STORAGE_*` when configured | Object storage account provisioning is EXTERNAL; local-disk fallback works today but is not durable/shared-safe in a real multi-instance production deployment — P2 |
| DOMAIN | `meetklaros.com` (frontend), `api.meetklaros.com` (backend, convention) | EXTERNAL — DNS registration/records not achievable from this sandbox |
| HTTPS | Real CA-issued TLS for `meetklaros.com`/`api.meetklaros.com` | EXTERNAL — would require a real cert (e.g. via Let's Encrypt against the real DNS record, or a managed platform's automatic TLS) in front of the real deployment; not achievable here |
| AI PROVIDER | OpenAI (real key present in `backend/.env`, confirmed by key name only) | Validation deferred to this round's AI-provider section (not yet reached) |
| OBSERVABILITY | `SENTRY_DSN`/`SENTRY_TRACES_SAMPLE_RATE` settings exist in code but are absent from both `.env.example` and `.env.staging.example` (see environment variable matrix §9) | Gap documented, P3 |

## Database validation (section 5/6, completed this round)

A fresh, disposable PostgreSQL 16.2 instance was provisioned via `pgserver`
at `/private/tmp/klaros_staging_round2_pgdata` (separate from, and not
reusing, a stale leftover instance found at `/private/tmp/klaros_pg_round4`
from an earlier round — see note below on why that instance was rejected).

Steps performed, in order:
1. `CREATE DATABASE klaros` + `CREATE EXTENSION vector` against the fresh
   instance.
2. `alembic upgrade head` run for real (not `conftest.py`'s
   `Base.metadata.create_all()`/hand-stamp shortcut) — completed cleanly
   through all 63 migrations (`0001` → `0063`) with no errors.
3. Queried `pg_class`/`pg_policy`/`pg_roles`/`information_schema` directly
   (not trusted from migration files or `alembic_version` alone):

   | Metric | Result | Expected (per task spec) |
   |---|---|---|
   | `alembic_version` | `0063` | `0063` ✓ |
   | tables in `public` schema | **136** | 136 ✓ |
   | tables with `relrowsecurity` true | **132** | 132 ✓ |
   | tables with `relforcerowsecurity` true | **0** | 0 (FORCE RLS forbidden) ✓ |
   | rows in `pg_policy` | **528** | (not specified numerically, but non-zero and consistent with 132 enforcing tables across multiple policies each) ✓ |

4. Provisioned `klaros_app` and `klaros_discovery` via the repository's own
   `scripts/db/provision_app_role.py` / `provision_discovery_role.py` (the
   real provisioning mechanism, not a hand-rolled substitute). Verified via
   `pg_roles`: both roles are `rolcanlogin=true`,
   `rolsuper=false, rolcreatedb=false, rolcreaterole=false,
   rolbypassrls=false, rolreplication=false` — exactly the restricted
   profile the task requires. Verified via `pg_tables` that all 136 tables
   remain owned by the migration/owner role, never by `klaros_app`.
5. Privilege-escalation smoke test against `klaros_app`: attempted
   `CREATE ROLE`, `ALTER ROLE ... SUPERUSER`, `ALTER ROLE ... BYPASSRLS`,
   `CREATE TABLE`, `DROP TABLE` (on `customers`), `ALTER TABLE` (on
   `customers`) — **all six failed** with `ProgrammingError` /
   insufficient-privilege, as required.

**Important methodology note confirmed independently again this round:** a
stale `pgserver` instance left over from an earlier round
(`/private/tmp/klaros_pg_round4`) reported `alembic_version = 0063` but, on
direct `pg_catalog` inspection, had **0** RLS-enabled tables and **0**
policies — i.e. exactly the trap this task's own instructions warned about
(a database whose `alembic_version` claims head without having gone through
real migrations, or whose RLS state was altered/reset after the fact by
some other process). That stale instance was **not** used for any
validation in this task; a completely fresh instance was built and migrated
for real instead, per the task's explicit methodology requirement. This is
worth normalizing as a strong footgun warning for future rounds: never
trust a long-lived/reused local Postgres data directory's `alembic_version`
without re-checking `pg_policy` directly.

Naming note: in this sandbox, the bootstrap/owner role `pgserver` creates is
named `postgres` (not `klaros` as the task spec's idealized role name
suggests) — this is a sandbox artifact of how `pgserver` initializes its
data directory, not a deviation from the intended production design. In a
real deployment the actual migration-owner role would be named `klaros` as
specified; the restricted runtime roles (`klaros_app`, `klaros_discovery`)
were provisioned with their exact specified names regardless.

## Scope confirmation

No Halla, Dropshipping, Inventory Source, new-vertical, or MCP-client code
was added or touched while producing this document or performing the
database validation above.
