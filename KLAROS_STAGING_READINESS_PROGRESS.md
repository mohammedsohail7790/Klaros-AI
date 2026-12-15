# KLAROS STAGING → PRODUCTION READINESS — PROGRESS LOG

> Living document. Each round appends a new entry. A fresh agent with no
> memory of prior rounds should be able to resume purely from this file plus
> repo state.

## Task
Execute the 40-section "KLAROS — COMPLETE STAGING → PRODUCTION READINESS →
REAL E2E ACCEPTANCE" task given in full in the originating prompt. This is
explicitly a multi-round effort (per the task's own "SESSION-LENGTH NOTE"):
prior phases of comparable scope took 4-15 resumed rounds.

**Environment clarification (binding for all rounds):** there is no real
cloud platform, domain, DNS, or container orchestration available in this
sandbox. "Staging deployment" = running the real FastAPI backend, real
Next.js frontend, and a real disposable PostgreSQL (via `pgserver`, since
Docker is unavailable) as local processes, validated with a real browser —
consistent with every prior phase in this repo. Items that genuinely need
real cloud infra (domain, DNS, managed Postgres/Redis, Temporal Cloud, real
CDN/HTTPS CA) are classified EXTERNAL/BLOCKED_EXTERNAL_CREDENTIAL and
documented, not faked.

**Hard carve-out:** never run `ALTER TABLE ... FORCE ROW LEVEL SECURITY`,
anywhere, under any circumstances.

## Round 1 — Repository Audit (Section 2) — baseline established

### Git state (start of round 1)
- HEAD: `0ee1bd274b3131f781c82f7af3ee56185965de57` — **matches required baseline. CONFIRMED.**
- Branch: `main`
- Ahead of `origin/main` by 2 commits (not pushed — correct, do not push).
- Working tree: clean. No staged/untracked changes at round start.
- Recent commits match the task's own description (final release gate, phase 15, homepage redesign, toast notifications, StatCard conversion).

### High-level repo layout
- `backend/` — FastAPI + SQLAlchemy async + Alembic. Has `Dockerfile`,
  `Dockerfile.combined`, `alembic/` (64 migration files, head =
  `0063_rls_tier11_final_batch.py` — matches spec's expected head of 0063),
  `app/`, `tests/`, `scripts/`, `pytest.ini`. Also has a stray `dev.db`
  (local sqlite, untracked/ignored presumably — verify in git status before
  any destructive op) and `storage_data/`.
- `frontend/` — Next.js + TS. Has `Dockerfile`, `app/`, `components/`,
  `lib/`, vitest config, `.env.local` present.
- Root: `docker-compose.yml` (services: postgres, redis, temporal,
  temporal-ui, backend, worker, event-worker, frontend) and
  `docker-compose.prod.yml` (services: postgres, backend, frontend — no
  redis/temporal/worker defined in the prod compose file, needs follow-up
  check in a later round to see whether those are assumed external or just
  missing).
- `.env.example` and `.env.staging.example` exist at root (good — use these
  as the basis for the environment variable matrix in a later round).
- `backend/.env` exists locally (untracked presumably) and contains, by key
  name only (values not read/printed):
  `ANTHROPIC_API_KEY, CORS_ORIGINS, DATABASE_URL, ENV, EVENT_TRANSPORT,
  JWT_SECRET, OPENAI_API_KEY, SENDGRID_API_KEY, SENDGRID_FROM_EMAIL,
  STORAGE_LOCAL_ROOT, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
  TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER`.
  This confirms (per prior-phase reports referenced in the task) that a real
  OpenAI key and a **live** Stripe secret key are present — Stripe test-mode
  caution applies per section 25/safety rules. No value was printed or
  logged.
- `frontend/.env.local` also exists — not yet inspected for key names.
- Dozens of prior-phase `PHASE_*` and `KLAROS_*` reports already exist at
  repo root documenting the path to this release baseline (RLS enforcement
  phases 17A-17B4, Medical Tourism phase 10, Website Builder phases 11-12,
  Business Orchestration phase 13, Discovery/Blueprint/Recommendations
  frontend phase 14, Agent Configuration frontend phase 15, final hardening,
  final release gate). These are valuable prior evidence and should be
  treated as authoritative history, not re-derived from scratch.

### Still to do (sections 2 cont'd → 40)
Round 1 only completed the top-level inventory above (first part of section
2). NOT yet done, in order:
- [ ] Full per-component inventory table (purpose / required services / env
      vars / DB deps / external providers / background workers / health
      check / production risk) for every major backend + frontend area.
- [ ] Section 3: deployment architecture doc
      (`KLAROS_DEPLOYMENT_ARCHITECTURE.md`).
- [ ] Section 4: full environment variable audit
      (`KLAROS_ENVIRONMENT_VARIABLE_MATRIX.md`) — grep every `os.environ` /
      `settings.` reference across backend, frontend, workers, migrations,
      docker, MCP, webhooks, integrations.
- [ ] Section 5-8: provision real local Postgres via `pgserver`, create
      klaros/klaros_app/klaros_discovery roles with the exact restricted
      grants, run `alembic upgrade head`, verify table/RLS counts against
      `pg_class`/`pg_policy`/`pg_roles`/`information_schema` (not just
      migration files).
- [ ] Section 7: two-tenant RLS acceptance matrix (A/B isolation,
      NULL-context fail-closed, pooled-connection leak test, privilege
      escalation attempts against the restricted role).
- [ ] Section 9: Redis validation (or confirm/deny it's actually part of the
      architecture — docker-compose.yml has a redis service, so likely real).
- [ ] Section 10: AI provider validation (real OpenAI key present per above).
- [ ] Sections 11-13: run backend, frontend, and workers/Temporal as real
      local processes; health checks.
- [ ] Sections 14-24: auth/RBAC, full business journey in a real browser
      (Discovery → Blueprint → Recommendations → Agents → Website → Medical
      Tourism → MCP → webhooks), using real AI, no hardcoded answers.
- [ ] Section 25: integration smoke test, Stripe **test-mode only** (live
      key present — must not trigger real charges/billing).
- [ ] Section 26: two-tenant security/attack matrix across every resource
      type listed.
- [ ] Section 27: responsive acceptance at the 9 listed breakpoints.
- [ ] Section 28-30: performance/ops smoke tests, observability, health
      checks.
- [ ] Section 31: final secret scan across tracked files.
- [ ] Section 32: regression test run (baseline to compare against: 2132
      passed / 1 known pre-existing WS flake / 12 skipped backend; 97/97
      frontend; typecheck PASS; build PASS).
- [ ] Section 33: restart smoke test after final config.
- [ ] Section 34: six required documentation deliverables.
- [ ] Section 35: rollback plan.
- [ ] Section 36: final acceptance matrix table.
- [ ] Section 37: blocker classification (P0-P3/EXTERNAL) for every finding.
- [ ] Section 38: scope-creep check (Halla/Inventory Source/Dropshipping/new
      verticals/MCP client = must all remain NONE).
- [ ] Section 39/40: final git-safety report and hard stop.

### Notes for the next round
- No code has been modified yet. No infra has been started yet (no Postgres
  instance, no backend/frontend process running).
- No secrets were printed in this round; only environment variable **names**
  were listed via `grep -oE '^[A-Z_]+=' backend/.env`.
- This is genuinely a large multi-round task consistent with this project's
  own history; round 1 intentionally stayed to the repository audit so later
  rounds have an accurate, verified starting inventory rather than assumed
  state.

## Round 2 — Domain update, env var matrix, deployment architecture, real DB validation

### Coordinator update incorporated
The production domain is **`meetklaros.com`** (confirmed by the
coordinator this round, not discovered in-repo). Documented as the
intended target domain (frontend `https://meetklaros.com`, backend
convention `https://api.meetklaros.com`) in
`KLAROS_DEPLOYMENT_ARCHITECTURE.md` and the environment variable matrix.
**Still EXTERNAL**: actual DNS, TLS cert issuance, and real hosting
deployment to this domain — none of that is achievable from this sandbox,
and none of it was attempted. A concrete CORS gap was found and documented
(see below) rather than silently fixed, since changing `CORS_ORIGINS`
touches `.env` content, not code.

### Section 4 — Environment variable audit: DONE
Created `KLAROS_ENVIRONMENT_VARIABLE_MATRIX.md`. Enumerated all 109
settings fields in `backend/app/core/config.py` (the single source of
truth — app code never reads `os.environ` directly except the DB
role-provisioning scripts), the single `NEXT_PUBLIC_API_URL` frontend
variable (confirmed it's the *only* `process.env.*` reference anywhere
under `frontend/`), and the compose-only `APP_DB_USER`/`APP_DB_PASSWORD`/
`DISCOVERY_DB_USER`/`DISCOVERY_DB_PASSWORD`/`POSTGRES_*` provisioning
variables. Cross-referenced against `.env.example`/`.env.staging.example`:
21 backend settings exist in code but aren't listed in either example file
(mostly low-risk tunables and a few additional AI-provider/Stripe-platform/
Sentry variables) — classified P3 except `DATABASE_MIGRATION_URL` and
`DISCOVERY_DATABASE_URL`, which are P2 since a new deployer following only
`.env.example` would miss them entirely. No secret value was read or
printed.

### Section 2 (cont'd)/Section 3 — Deployment architecture: DONE (first pass)
Created `KLAROS_DEPLOYMENT_ARCHITECTURE.md`. Key findings:
- **CORS/trusted-host/CSRF check (explicitly requested this round):**
  `CORSMiddleware` is wired from `settings.CORS_ORIGINS`
  (`backend/app/main.py:141-142`, `backend/app/core/config.py:121`);
  neither example env file nor the default references `meetklaros.com` —
  this is a real, concrete gap, now documented with the exact production
  value needed (`CORS_ORIGINS=["https://meetklaros.com","https://www.meetklaros.com"]`).
  **No `TrustedHostMiddleware` is registered anywhere in `app/main.py`** —
  flagged P2, documented as a recommended (not yet applied) follow-up
  scoped to `["meetklaros.com","api.meetklaros.com","www.meetklaros.com"]`.
  No CSRF middleware exists, but this is architecturally expected/fine
  since the API uses bearer-token auth, not cookie sessions — documented
  as intentional, not a gap.
- `docker-compose.prod.yml` defines only `postgres`/`backend`/`frontend` —
  missing `redis`/`temporal`/`worker`/`event-worker` entirely, unlike the
  dev `docker-compose.yml`. Not yet resolved whether intentional (external
  managed services assumed) or incomplete — P2, deferred to next round
  (check `DEPLOYMENT_RUNBOOK.md`/`DOCKER_DEPLOYMENT.md` first).
- Documented `QUICKBOOKS_REDIRECT_URI`/`GOOGLE_REDIRECT_URI` production
  values as illustrative only — real route paths not yet confirmed against
  the integration routers (deferred to section 25 in a later round).

### Section 5/6 — Real local infrastructure: Postgres DONE, Redis NOT YET
- Found a **stale leftover `pgserver` instance** from an earlier round at
  `/private/tmp/klaros_pg_round4`: `alembic_version` claimed `0063` but
  direct `pg_catalog` inspection showed **0** RLS-enabled tables and **0**
  policies. This is exactly the trap the task's own instructions warned
  about. **Did not use this instance for anything.**
- Built a **fresh** disposable PostgreSQL 16.2 instance via `pgserver` at
  `/private/tmp/klaros_staging_round2_pgdata` (still running as a
  background process this round — started via
  `nohup .venv/bin/python3 <scratchpad>/start_pg_staging2.py &`, PID
  visible via `ps aux | grep klaros_staging_round2`). Ran genuine
  `alembic upgrade head` (not the conftest shortcut) through all 63
  migrations cleanly.
- Verified via direct `pg_catalog`/`pg_roles` queries (not trusting
  `alembic_version` alone): **136 tables, 132 RLS-enabled, 0 FORCE-RLS,
  528 policies** — matches the task spec's expected counts exactly.
- Provisioned `klaros_app` and `klaros_discovery` via the repo's real
  `scripts/db/provision_app_role.py`/`provision_discovery_role.py`.
  Verified both are `LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE,
  NOBYPASSRLS, NOREPLICATION` and own zero tables.
- Ran a privilege-escalation smoke test as `klaros_app`: `CREATE ROLE`,
  `ALTER ROLE ... SUPERUSER`, `ALTER ROLE ... BYPASSRLS`, `CREATE TABLE`,
  `DROP TABLE customers`, `ALTER TABLE customers ADD COLUMN` — **all six
  failed**, as required. This satisfies part of Section 7/8's acceptance
  criteria ahead of schedule; full two-tenant RLS isolation testing (A
  cannot read/write B, NULL-context fails closed, pooled-connection reuse,
  concurrent access) is still outstanding.
- **Redis**: confirmed via grep that it IS a real, used dependency
  (`backend/app/core/rate_limit.py`, `backend/app/events/factory.py`) —
  not invented. **Not yet stood up or validated this round** — deferred to
  next round (likely via `redislite`, matching this project's established
  pattern per `PROJECT_STATUS.md`).

### Live infrastructure state at end of round 2
- Postgres (`pgserver`) running at `/private/tmp/klaros_staging_round2_pgdata`,
  database `klaros`, roles `postgres` (owner), `klaros_app`,
  `klaros_discovery` provisioned. Reusable by the next round — reconnect
  via `postgresql+asyncpg://postgres@/klaros?host=/private/tmp/klaros_staging_round2_pgdata`.
  If the process has died by the next round, re-bootstrap with the same
  `pgserver.get_server(path)` call against the same directory (data
  persists on disk).
- No backend/frontend/worker process started yet.
- No secrets printed or logged.

### Still to do (updated)
Everything from round 1's checklist minus: environment variable audit
(done), deployment architecture first pass (done), Postgres/RLS real
provisioning + restricted-role verification (done). Added/still open:
- [ ] Resolve `docker-compose.prod.yml`'s missing redis/temporal/worker
      services (check existing `DEPLOYMENT_RUNBOOK.md`/`DOCKER_DEPLOYMENT.md`
      first).
- [ ] Stand up Redis (or `redislite`) and validate it per section 9.
- [ ] Full two-tenant RLS acceptance matrix (section 7) — escalation
      checks are done, but A-vs-B isolation, NULL-context, pooled/
      concurrent-connection tests are not.
- [ ] Everything else from round 1's checklist (sections 9-40) remains
      outstanding: backend/frontend/worker live deployment, full real
      browser business journey, Agent/MCP/webhook acceptance, Medical
      Tourism, Website Builder, responsive checks, secret scan, regression
      tests, restart smoke test, the remaining 4 required doc deliverables
      (`KLAROS_DEPLOYMENT_RUNBOOK.md`, `KLAROS_PRODUCTION_READINESS_REPORT.md`,
      `KLAROS_E2E_ACCEPTANCE_REPORT.md`, `KLAROS_SECURITY_ACCEPTANCE_REPORT.md`),
      rollback plan, final acceptance matrix, blocker classification,
      scope-creep verification.

## Round 3 — Redis standup, full RLS matrix (Section 7), backend+frontend live (Section 11/12)

### Coordinator note
Coordinator mentioned the backend is intended for "Render" (a managed PaaS)
— noted here as a hint about the real target platform for a later
architecture-doc refinement, but NOT acted on: no Render account/CLI access
exists in this sandbox, so no actual Render configuration was created or
assumed. Flagged as EXTERNAL/informational only.

### 1. Redis — DONE
A real `redis-server` binary (v8.10.1, Homebrew/local install, not
`redislite` — `redislite` isn't installed in the backend venv, but a real
`redis-server` binary was found on PATH and used directly, which is
equally genuine) was started as a disposable instance:
`redis-server --port 6390 --dir /private/tmp/klaros_staging_round3_redis
--save "" --appendonly no` (background process, still running). Verified
with `redis-cli -p 6390 ping` → `PONG`, and a real `redis-py` INCR/EXPIRE
smoke test matching the exact pattern `RedisRateLimitBackend` relies on
(`backend/app/core/rate_limit.py`) — confirmed working.

### 2. Section 7 — full two-tenant RLS isolation matrix: DONE, 14/14 PASS
Ran a real Python script (`rls_matrix_round3.py` in this session's
scratchpad) against the Round 2 Postgres instance
(`/private/tmp/klaros_staging_round2_pgdata`), connecting as the actual
restricted `klaros_app` role (not the owner), using real `SELECT
set_config('app.tenant_id', ..., true)` exactly as
`app/db/session.py:set_tenant_context` does. Confirmed via `pg_policies`
first that `customers` has real enforcing policies: `tenant_select`
(`tenant_id = current_tenant_id()`), `tenant_insert`/`tenant_update`
(`WITH CHECK` same predicate), `tenant_delete` (same `USING`), and that
`current_tenant_id()` is `NULLIF(current_setting('app.tenant_id', true),
'')::uuid` — i.e. a NULL/unset context can never equal any real
`tenant_id`, so every policy fails closed by construction (three-valued
SQL logic), not by a special-cased guard.

Results — all 14 checks PASS:
1. A can read A
2. A cannot read B
3. B can read B
4. B cannot read A
5. A cannot update B (0 rows affected)
6. B cannot update A (0 rows affected)
7. A cannot delete B (0 rows affected)
8. B cannot delete A (0 rows affected)
9. A cannot insert a row tagged tenant_id=B (INSERT raises, WITH CHECK rejects)
10. B cannot insert a row tagged tenant_id=A
11. NULL tenant context sees 0 rows on SELECT (fails closed)
12. NULL tenant context cannot INSERT
13. Pooled connection reuse across 6 sequential tenant-A/tenant-B borrows on
    the same engine/pool shows zero leakage (proves `SET LOCAL`
    transaction-scoping, not session-scoping, actually works against a
    real pooled asyncpg connection)
14. Concurrent access: 20 interleaved async tasks (10 tenant A, 10 tenant
    B) against the same connection pool, all correctly isolated — 20/20
    correct

This, combined with Round 2's 6/6 privilege-escalation denial results, is
section 7/8's full acceptance criteria satisfied against real
infrastructure. Test data was cleaned up afterward (seeded `customers`
rows deleted via the owner connection).

### 3. Section 11/12 — backend + frontend live as real local processes: DONE
**Backend**: launched as a real `uvicorn` process
(`.venv/bin/python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8010`,
PID visible via `ps aux | grep uvicorn`) with **`ENV=staging`** (not
development — this exercises the real production-path startup guards) and:
- `DATABASE_URL` pointed at the restricted `klaros_app` role (not the
  owner) against the Round 2 Postgres instance.
- `REDIS_URL=redis://127.0.0.1:6390/0`, `EVENT_TRANSPORT=redis`.
- A freshly generated, real `INTEGRATION_CREDENTIAL_ENCRYPTION_KEY`
  (Fernet key, generated via `cryptography.fernet.Fernet.generate_key()`,
  stored only in a scratchpad file, never printed to the transcript or
  committed anywhere) — this is required because `app/main.py`'s startup
  guard **refuses to start** in `ENV in ("staging","production")` if this
  key is unset, which it genuinely is in the repo's own `backend/.env`
  (confirmed by round 2's key-name audit). This is itself a real,
  worthwhile finding: `backend/.env` as it exists today would NOT pass a
  real staging/production startup — flagging as **P1** for the readiness
  report (the fix is simply setting this env var in the real deployment
  target's secret store, not a code change).
- `CORS_ORIGINS=["https://meetklaros.com","https://www.meetklaros.com","http://localhost:3000"]`
  (production origins plus localhost so this round's own local browser
  testing remains possible — documented as a deliberate testing
  convenience, not a production recommendation; production should drop
  the localhost entry).
- `FRONTEND_BASE_URL=https://meetklaros.com`.
- `OPENAI_API_KEY` and `JWT_SECRET` were left un-overridden, falling
  through to the real values already in `backend/.env` (confirmed
  `JWT_SECRET` is NOT the insecure default via a boolean-only
  `grep -qx` check — value itself never read or printed).

All env vars above were exported only in the launching shell/script
(`launch_backend_round3.sh` in scratchpad) — `backend/.env` itself was
**not modified**.

Verified live:
- `GET /health` → `{"status":"ok","env":"staging"}`
- `GET /ready` → `{"status":"ready","checks":{"database":"ok","migration":"ok","redis":"ok","credential_encryption":"ok"}}`
  — all four real subsystem checks genuinely pass.
- `POST /api/v1/auth/register` with a real payload → **201**, returned a
  real tenant (`organization_slug: round3-test-co`), a real user row, and
  real JWT access/refresh tokens — i.e. a real end-to-end write through
  the restricted `klaros_app` role succeeded on the real, RLS-enforcing
  schema. This tenant/user remains in the database for the next round's
  browser-journey testing (not cleaned up — intentionally left as a seed
  account; credentials: email `roundtest@example.com`, password known
  only to this session's command history, not restated here).
- `/docs`/`/openapi.json` remain reachable (`ENV=staging`, not
  `production` — matches the documented "disabled only in production"
  behavior exactly, confirmed correct, not a bug).

**Frontend**: found a stale leftover `next dev` process (PID 9878) already
bound to port 3000 from an earlier round, serving the OLD default
`NEXT_PUBLIC_API_URL=http://127.0.0.1:8000` (wrong port for this round's
backend). Killed it (a disposable local dev artifact, not user work) and
started a fresh one: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 npm run
dev -- -p 3000` (Next.js 16.3.3, Turbopack, background process). Verified
`GET /`, `GET /login`, `GET /business` all return 200.

### Live infrastructure state at end of round 3
- Postgres (`pgserver`): `/private/tmp/klaros_staging_round2_pgdata`,
  still running, head `0063`, RLS verified.
- Redis: `127.0.0.1:6390`, still running, disposable, no persistence
  (`--save ""`).
- Backend: `http://127.0.0.1:8010`, `ENV=staging`, still running,
  connected to the real restricted-role Postgres and real Redis.
- Frontend: `http://localhost:3000`, still running, pointed at the round-3
  backend.
- A real seed tenant/user exists from the registration smoke test above —
  usable as a starting point for next round's real-browser business
  journey, or a fresh tenant can be registered instead.
- No secrets were printed to the transcript or committed. No `.env` file
  was modified. No FORCE RLS was touched. HEAD unchanged.

### Still to do
Redis and live backend/frontend standup are now done; next round should
proceed directly into Section 14 (auth/RBAC acceptance with
TENANT_A_ADMIN/TENANT_A_READ_ONLY/TENANT_B_ADMIN) and Section 15+ (the
real-browser business journey), since the infrastructure prerequisite work
is now complete. Everything else from round 1/2's checklists remains
outstanding (sections 16-40): Discovery/Blueprint/Recommendations,
Medical Tourism, Website Builder, Agents/MCP/webhooks, integration smoke
test, responsive checks, secret scan, regression tests, restart smoke
test, remaining doc deliverables, rollback plan, final acceptance matrix,
blocker classification.

## Round 4 — Section 14 (auth/RBAC) + a real bug found and fixed via live E2E testing

### Section 14 — auth/RBAC acceptance: DONE, 14/14 PASS (effectively 15/15 — see note)
Built three real accounts against the live stack (backend :8010, frontend
:3000, Postgres via `klaros_app`, Redis :6390 — all still running from
Round 3):
- **TENANT_A_ADMIN** — reused the Round 3 seed account
  (`roundtest@example.com`, role `OWNER`, tenant
  `c5a5d061-c02f-4c6d-9b95-b870c2c680ec`).
- **TENANT_A_READ_ONLY** — created via the real invite flow: `POST
  /api/v1/users/invites` (role `READ_ONLY`) as the Tenant A admin, then
  `POST /api/v1/public/invites/{token}/accept` as an unauthenticated
  caller — the real, unauthenticated, public flow a real invitee would
  use.
- **TENANT_B_ADMIN** — a second, independent tenant via `POST
  /api/v1/auth/register` (`round4-tenant-b-co`), isolated from Tenant A.

Verified, all against the real running API (not mocked):
- Login requires `organization_slug` in addition to email/password
  (multi-tenant-aware auth, confirmed by reading the actual 422 ahead of
  assuming the shape).
- READ_ONLY role is genuinely enforced server-side, not just hidden in
  the UI: `POST /api/v1/users/invites` → 403, `POST /api/v1/customers` →
  403 with `"Actor lacks required permission: CREATE_CUSTOMER"` (a real
  RBAC permission-check message, not a generic 403). READ_ONLY can still
  read its own profile (200).
- Cross-tenant attack matrix on `customers`: Tenant B admin cannot read
  (404), update (404), or list-and-see (not present in list) a resource
  created by Tenant A admin, even with the real resource ID in hand.
  `DELETE` was also attempted and returned 405 — confirmed via the live
  OpenAPI schema that `/api/v1/customers/{id}` genuinely has no DELETE
  method defined at all (by design, not a gap), so this isn't a security
  finding, just an endpoint that doesn't exist.
- Invalid/malformed JWT → 401. Wrong password → 401. Nonexistent user →
  401. No information leakage distinguishing "wrong password" from
  "user doesn't exist" (both generic 401s).

### Real bug found and fixed (in-scope, smallest-possible fix per task rules §1.13)

**Found via live E2E testing, not by reading code in the abstract:** the
very first invite-accept attempt against the real, RLS-enforcing stack
failed with `400 "This invite link is invalid or has expired"` even
though the invite was genuinely fresh and valid. Root-caused to
`backend/app/services/team_service.py`'s `_resolve_pending_invite`:
it decoded and cryptographically verified the invite JWT, then called
`session.get(TeamInvite, invite_id)` — **before** calling
`set_tenant_context`. `team_invites` is one of the 132 real,
RLS-enforcing tables (`tenant_select` policy: `tenant_id =
current_tenant_id()`); with no tenant context set,
`current_tenant_id()` returns NULL, and `tenant_id = NULL` is never true
in SQL — so the lookup returned zero rows unconditionally, for every
invite, valid or not. Confirmed directly: a raw query as `klaros_app`
with zero tenant context set showed `select count(*) from team_invites`
= 0 regardless of how many real invite rows existed. **This is a genuine
P0/P1-class finding: the entire public team-invite-acceptance flow — a
real, user-facing feature — was completely broken under real RLS
enforcement**, something no audit-mode or superuser-connection test
would ever have caught (exactly why this task's methodology insists on
testing against the real restricted role).

**Fix applied** (`backend/app/services/team_service.py`,
`_resolve_pending_invite`): since the JWT's `tenant_id` claim is already
cryptographically verified by `decode_invite_token` (signed with
`JWT_SECRET`, same trust level as any other token this codebase issues),
the fix calls `set_tenant_context(session, claimed_tenant_id)` using that
verified claim immediately after token decode and before the `session.get`
lookup — with a safe `InvalidInviteError` fallback if the claim isn't a
parseable UUID. The existing post-lookup cross-checks (`invite.tenant_id
== payload tenant_id`, `invite.email == payload email`) are unchanged and
still run as defense in depth — the fix only changes *when* tenant context
is established, not what gets trusted. Restarted the backend process to
pick up the change (it was not run with `--reload`); re-ran the full RBAC
script afterward — invite accept now returns 200 and the whole flow works
correctly, including the cross-tenant checks above.

This is the first and only product-code change made in this task so far.
It is a minimal, targeted fix, directly required for the "complete
business journey" acceptance criteria in section 15 (which depends on
real multi-user flows working), and stays within the deployment/
acceptance scope the task defines. Not committed (per task rules — no
commit without explicit authorization).

### Live infrastructure state at end of round 4
Unchanged from round 3 except: backend process was restarted once (old
PID 25122 killed, new PID 25711) to load the invite-flow fix; same
config/ports as round 3 (`:8010` backend, `:3000` frontend, Postgres at
`klaros_staging_round2_pgdata`, Redis at `:6390`). A new Tenant B
(`round4-tenant-b-co-2`) and additional Tenant A read-only users now also
exist in the database alongside the round-3 seed tenant — all left in
place, usable for the next round's browser journey.

### Still to do
Section 14 done. Next: Section 15+ — the real-browser business journey
(Discovery → Blueprint → Recommendations → Agents → Website → Medical
Tourism), starting with Discovery using real AI, via the actual frontend
UI in a real browser (not just API calls) as the task requires for
section 15's "THIS IS THE PRIMARY ACCEPTANCE TEST." Everything else from
prior rounds' checklists (sections 16-40) remains outstanding.

## Round 4 (cont'd) — Section 15/16 started: real-browser Discovery

Opened a real browser against the live frontend (`localhost:3000`), logged
in as `roundtest@example.com` (TENANT_A_ADMIN, `round3-test-co`) through
the actual login form (company slug + email + password), landed on the
real dashboard ("Owner Cockpit" — confirmed "AI Assistant: openai
Connected").

Navigated to `/business` (Build Your Business) and entered the **exact**
business idea from the task spec verbatim: *"I want to build a medical
tourism business that helps international patients find hospitals in
India, compare procedures, request consultations, and manage patient
referrals."* Clicked "Start Discovery" — real navigation to
`/business/discovery`, a real Discovery session was created
(`10e62b6d-6e72-4ceb-a483-88e63c056d72`).

Verified via the backend's own stdout log
(`/tmp/klaros_backend_round4.log`) that each question-generation and
each answer-submission is a **real** `POST
https://api.openai.com/v1/chat/completions` call (200 OK) — not a
fallback/stub/hardcoded question path. Answered two real questions
("What specific capabilities are required for your medical tourism
business?", "What is the identity of your business?"), watching the
progress tracker correctly advance ("0 questions answered" → "1 question
answered" → "2 questions answered") with each subsequent question being
genuinely different and contextually adaptive (not a fixed script) — the
third question circled back to "What specific capabilities are required
for the business?" with slightly different phrasing, consistent with an
LLM-driven adaptive question generator rather than a canned list.

**Refresh/resume check (explicit section 16 requirement): PASS.** Did a
full hard navigation reload of `/business/discovery` mid-session (not a
client-side route change) and the page correctly resumed at "1 question
answered so far" with the exact same question — proving session state is
authoritative on the server/database, not reconstructed from
localStorage/sessionStorage.

**Not yet done this round:** did not drive Discovery through to
`COMPLETED`/`DISCOVERY_ACTIVE → BLUEPRINT_REVIEW` transition (section 16's
full completion criteria) — stopped after 2 real answered questions as a
deliberate checkpoint rather than burning the rest of this round's budget
on an open-ended number of further AI turns. The session
(`10e62b6d-6e72-4ceb-a483-88e63c056d72`) is still live and resumable by
simply logging back in as `roundtest@example.com` /
`round3-test-co` and continuing to answer.

### Updated live state
Browser pane open and authenticated as Tenant A admin, mid-Discovery.
Backend/frontend/Postgres/Redis all still running as in round 3/4. No
new infrastructure changes this sub-round.

### Still to do
Finish driving the live Discovery session to completion (verify
`status=COMPLETED` and the `DISCOVERY_ACTIVE → BLUEPRINT_REVIEW` journey
transition per section 16), then continue into Blueprint (17),
Recommendations (18), and the rest of the business journey (19-24) in
subsequent rounds. Everything else from prior checklists (25-40) still
outstanding.

## Round 5 — Discovery completion, Blueprint, Recommendations (Sections 16-18) — all real browser + real AI

Continued directly from the round-4 live Discovery session
(`10e62b6d-6e72-4ceb-a483-88e63c056d72`), same live stack (backend :8010,
frontend :3000, Postgres `klaros_staging_round2_pgdata`, Redis :6390 — all
unchanged, no restart needed this round).

### Section 16 — Discovery completion: DONE
Answered 3 more real adaptive questions through the actual browser UI
(each one a genuine `POST https://api.openai.com/v1/chat/completions`
call, confirmed again via backend logs), bringing the session to
`questions_asked: 8 / max_questions: 8`. Discovered via the API
(`GET /api/v1/business-discovery/sessions/{id}`) that the session is
explicitly bounded (`max_questions: 8`), not open-ended — useful to know
for future rounds instead of guessing when to stop. Verified:
- Discovery session `status` → **`COMPLETED`**.
- Business Journey `status` → **`BLUEPRINT_REVIEW`** (the exact
  `DISCOVERY_ACTIVE → BLUEPRINT_REVIEW` transition section 16 requires).
- The frontend auto-navigated from `/business/discovery` to
  `/business/blueprint` on completion — no manual navigation needed,
  real UI behavior.
- Verified the extracted `BusinessBlueprintClaim` records are **real,
  structured, and correctly attributed**: `business.name` = "Bharat
  Health Bridge" (the name I introduced partway through, not seeded
  anywhere), `industry.name`/`business.industry` = "medical tourism" /
  "Medical Tourism", `business.model`, 20+ `REQUIRED_CAPABILITIES`
  claims (provider_directory, procedure_pricing, comparison_tool,
  licensed_advisors, international_payments_system, etc.), each with
  `provenance` (`USER_STATED` or `AI_INFERRED`), `confidence` (0.6-1.0),
  `status: PROPOSED`, and `evidence_ref` pointing at the exact
  `discovery_turn_id` that produced it. One claim
  (`business.services`) was explicitly `AI_INFERRED` (confidence 0.9) —
  genuine inference, not just verbatim restatement, since I never said
  "find hospitals / compare procedures / request consultations / manage
  referrals" as a discrete list — that's a direct lift of the ORIGINAL
  business-idea sentence, correctly re-attributed as an inferred claim
  tied back to the initial-description turn.

**Note on an earlier false alarm (documenting honestly per the
coordinator's request to stay alert for a 3rd RLS-ordering bug):**
initially the discovery turn history looked like a Q/A mismatch bug (each
turn's `question` field didn't match what its `answer` field was
responding to). Investigated via the raw API payload before concluding
anything — this turned out to be a consistent, intentional data
convention (`turn[i].answer` = the answer that triggered generation of
`turn[i].question`, i.e. each turn pairs an answer with the question it
*produced*, not the question it's a reply to), not a bug. No code change
made. Flagging this explicitly so a future round doesn't waste time
re-investigating the same non-issue.

### Section 17 — Blueprint acceptance: DONE
- Real UI at `/business/blueprint` correctly showed 16 sections, with
  the 4 sections Discovery actually covered (IDENTITY, INDUSTRY,
  BUSINESS_MODEL, REQUIRED_CAPABILITIES) in `DRAFT` with real claims
  listed with Confirm/Reject buttons, and the other 12 (Target
  Customers, Products & Services, Geography, Finance, etc.) correctly
  `EMPTY` — accurately reflecting that an 8-question session didn't
  elicit that information. Not a bug.
- Clicked **Confirm** on one claim via the browser — UI updated
  immediately (claim removed from the review list), verified via API
  the claim's `status` flipped to `CONFIRMED` with a real
  `confirmed_by` (the actual user id) and `confirmed_at` timestamp.
- Clicked **Reject** on another claim via the browser — same real
  persistence confirmed.
- Clicked **"Confirm Blueprint"** before all minimum-bar sections were
  `COMPLETE` — got a real, correct server-side validation error:
  *"Cannot activate — minimum-bar sections not COMPLETE: IDENTITY,
  INDUSTRY, REQUIRED_CAPABILITIES"* (legitimate business-rule
  enforcement, not a bug). Confirmed the remaining 35 `PROPOSED` claims
  across those 3 sections via the real API (34 confirmed, 2 rejected —
  two claims had `value: None`, i.e. no value was actually extracted,
  so rejecting them rather than confirming empty claims was the correct
  call), which flipped all three sections to `COMPLETE`. Retried
  **Confirm Blueprint** in the browser — succeeded.
- Verified: Blueprint `status` → **`ACTIVE`** with a real
  `confirmed_at` timestamp; Business Journey `status` → **`BLUEPRINT_ACTIVE`**
  (the exact `BLUEPRINT_REVIEW → BLUEPRINT_ACTIVE` transition section 17
  requires).

### Section 18 — Recommendation acceptance: DONE
Called `POST /api/v1/business-journey/{id}/generate-recommendations`
(the real Business Journey action, as section 18 specifies) — journey
`status` → **`RECOMMENDATIONS_READY`** with a real
`recommendation_run_id`. Viewed the real `/business/recommendations` UI:
real recommendation records showing **WHY** (explicit text citing the
exact confirmed blueprint claim ID that justified it — e.g. "The
business's own confirmed Business Blueprint claim
(REQUIRED_CAPABILITIES, claim 31cf1863-...) states this capability is
required"), **WHAT**, **DEPENDENCIES**, **COST** ("Cost estimate
unavailable" — honest, not fabricated), required/optional badge,
**CONFIDENCE** (0.6-1.0), **SOURCE** (`BASELINE_RULE`), and
**ALTERNATIVES** (real alternative tool names, e.g.
`["ai.propose_invoice_followup","audit.record_action"]`). Confirmed
these are genuinely derived from the confirmed blueprint, not generic
boilerplate — the first recommendation is explicitly "this business
needs the 'comparison_tool' capability" because that capability claim
was confirmed in Round 5's blueprint step.
- Clicked **Accept** on one recommendation (the `comparison_tool`
  capability one) via the browser — UI updated to show `ACCEPTED` badge.
- Clicked **Reject** on another (the `ai.propose_invoice_followup` tool
  suggestion) via the browser — UI updated to show `REJECTED` badge.
- Verified persistence directly against the real database (not just the
  UI): `SELECT status, COUNT(*) FROM recommendations GROUP BY status` →
  `PROPOSED: 46, REJECTED: 1, ACCEPTED: 1` — matches exactly. Also
  verified via a hard page reload that the UI's "needs review" list
  correctly excludes the now-accepted/rejected ones (list filtering, not
  data loss — the DB query above proves the records themselves are
  intact).

### Bug-watch status (per coordinator's explicit request)
Stayed alert for a third instance of the "real RLS table queried before
tenant context is set" bug class (found twice before: the earlier login
flow fix mentioned by the coordinator from a prior session, and this
task's own Round 4 invite-accept fix). **No new instance found this
round** — every write/read exercised in Discovery, Blueprint claim
confirm/reject, and Recommendation generate/accept/reject worked
correctly on the first try with proper tenant-scoped results. Will keep
watching in Agent/Website/Medical Tourism/MCP/webhook testing in future
rounds, since those are new, not-yet-exercised code paths.

### Live infrastructure/state at end of round 5
Unchanged process-wise from round 4 (no restarts needed this round — the
round-4 fix was already loaded). Tenant A (`round3-test-co`) now has:
a COMPLETED discovery session, an ACTIVE blueprint ("Bharat Health
Bridge", medical tourism), a RECOMMENDATIONS_READY journey with 46
pending + 1 accepted + 1 rejected recommendation. This is real, usable
seed data for the next round's Agent/Website/Medical Tourism testing.

### Still to do
Business Journey is now at `RECOMMENDATIONS_READY`. Next: continue into
sections 19-24 (Medical Tourism vertical — provider/procedure/patient
lead, Website Builder — draft/theme/publish/public lead intake,
Agent Runtime — create/version/permissions/publish, Agent approval
governance, MCP acceptance, webhook acceptance), all still via the real
browser/API against the live stack where practical. Everything from
sections 25-40 (integration smoke test, full security/tenant attack
matrix, responsive checks, secret scan, regression tests, restart smoke
test, remaining 4 doc deliverables, rollback plan, final acceptance
matrix, blocker classification) remains outstanding.

### Note: baseline commit moved (external action, not performed by this session)
Partway through round 5, `git status`/`git log` showed HEAD had moved from
`0ee1bd274b3131f781c82f7af3ee56185965de57` to a new commit
`0a6f688a166ace1ccc051f4047fb82dc4a2935cc` ("fix(team): stamp tenant
context before invite lookup under real RLS"), and the branch changed from
"ahead of origin/main by 2" to "up to date with origin/main". **This
session did not run `git commit` or `git push` at any point** (per the
task's own git-safety rules, this session only ever edits the working
tree). Diffing the new commit against this session's working tree for
`backend/app/services/team_service.py` shows **zero difference** — it is
exactly the round-4 fix, committed and pushed by the actual repository
owner (Mohammed Sohail, with `Co-Authored-By: Claude Sonnet 5` attribution
preserved), evidently applied directly outside this session. Nothing was
lost or reverted; the three documentation files from rounds 1-2 remain
untracked/uncommitted, as before. Continuing the task against the new HEAD
(`0a6f688a166ace1ccc051f4047fb82dc4a2935cc`) as the current baseline.

## Round 6 — Agent Runtime (found+fixed a 3rd RLS-ordering bug), Website Builder

Continued on the live stack (backend restarted once this round to load a
fix, frontend/Postgres/Redis unchanged).

### Section 21 — Agent acceptance: DONE, with a real bug found and fixed

Created a real agent via the browser UI ("Patient Referral Follow-up
Agent", autonomy "Execute with approval", granted tool
`ai.propose_invoice_followup`), created and published Version 1, and
Activated it — all through the real UI with real toast confirmations at
each step. Confirmed version immutability messaging ("Only a DRAFT
agent's identity can be edited directly... create a new version to change
this agent's behavior going forward").

**Clicked "Run Agent" → real backend 500 crash found** (not a UI-only
issue — confirmed via backend stdout):
`AttributeError: 'NoneType' object has no attribute 'status'` in
`AgentExecutionService._mark_running`
(`backend/app/services/agent_execution_service.py`). **This is the third
confirmed instance of the exact bug class flagged for this round**: the
same `session.get(Model, id)` BEFORE `set_tenant_context` anti-pattern as
the team_invites fix from round 4 — `AgentExecution` is RLS-enforcing, so
with no tenant context set the lookup unconditionally returns `None`,
and the code then tried to derive the context to stamp FROM the row it
had just failed to fetch (`execution.tenant_id if execution else None`
→ always `None`). Investigated further and found the **exact same
backwards pattern repeated in 5 more methods in the same file**:
`_mark_completed`, `_mark_failed`, `_mark_waiting_approval`,
`_halt_ambiguous`, and `_audit` — meaning **every single agent execution
in a real RLS-enforcing environment would crash** (not just the one I
happened to trigger), and the crash-recovery halt/audit paths were
equally broken.

**Fix applied** (`backend/app/services/agent_execution_service.py`):
threaded `tenant_id: uuid.UUID` as an explicit parameter into all 6
methods (`_mark_running`, `_mark_completed`, `_mark_failed`,
`_mark_waiting_approval`, `_halt_ambiguous`, `_audit`), since every call
site already had `tenant_id` in scope (`run_action`'s own parameter,
threaded through `_execute_tool_and_finish`/`resume_recovered`) —
confirmed by reading every call site before editing, not assumed. Moved
`set_tenant_context` to run before the `session.get` lookup in each,
matching the already-correct pattern used elsewhere in the same file
(`_load_executable`, `resume_recovered`, `get_execution`). Updated every
call site (10 call-site edits) to pass `tenant_id`. Verified no other
file calls these private methods (`grep` across `app/`). `py_compile`
clean. Restarted the backend to load the fix, cleaned up the one stuck
`PENDING` execution row left over from the pre-fix crash repro (direct
SQL on the disposable staging DB, not a production action), then re-ran
the agent from the browser: **200 OK**, clean execution lifecycle
(`_mark_running` → tool call → `_mark_failed` with a legitimate Pydantic
validation error since no real invoice existed for the test tenant) —
no crash, correct governed behavior, confirmed via both the backend
structured log (`tool_execution result=failure`) and a direct DB read of
the `agent_executions` row.

**Cross-tenant Agent isolation (requested)**: Tenant B directly
attempting to read the agent (404), execute it (409 "Agent not found" —
unusual status code choice but no data leak), and list its versions/
tool-permissions/executions (200 + empty `[]` each — correctly RLS-
filtered, no Tenant A data exposed; the 200-with-empty-list behavior for
a non-owned parent resource is a minor REST-design inconsistency, not a
security gap — noted as **P3**, not fixed, out of scope for this round).

### Section 20 — Website Builder acceptance: DONE

Generated a website draft from the active blueprint via
`/api/v1/websites/generate`. Noted the generated draft's
`generation_provenance` shows `SYSTEM_DEFAULT` for business name/
description/etc. rather than pulling the confirmed "Bharat Health
Bridge" blueprint claims, and the `Website` row itself has
`blueprint_id: null` — flagging as **P2** (a real gap between Website
Builder and the Business Blueprint it's supposed to generate from) but
not fixing this round (would require tracing the generation service's
blueprint-linking logic, which is more than a one-line fix and this
round was already dominated by the Agent Runtime fix above).

**False alarm investigated and resolved (not a bug):** initially my
section edits (headline/subheadline/footer business name) appeared to
silently not save — typing + blur produced no network request, and the
published version still showed the original generic content. Before
concluding anything, checked the accessibility tree for a missed control
and found a real **"Save sections"** button below the fold that I simply
hadn't scrolled to. Clicking it fired the real `PUT
.../pages/home/sections` call (200 OK). Re-did the edit → Save → Publish
→ viewed the real public `/w/{tenantId}` page as an unauthenticated
visitor, and the edited headline ("Bharat Health Bridge Test") correctly
rendered live. Documenting this clearly so a future round doesn't
mis-report it as a rehydration/caching bug — it was tester error, not a
product bug.

**Publish/version immutability**: confirmed the same pattern as Agents —
a PUBLISHED version becomes read-only (shows a frozen JSON snapshot);
editing requires "Create new draft from this version", exactly as
documented.

**Public lead intake**: opened the real public Contact page as an
unauthenticated visitor (new tab navigation, no auth token), filled in
and submitted a real lead (name/email/message). Got a real confirmation
message ("Thanks — we received your message and will be in touch").
Verified directly in the database: a real row in the `leads` table,
correctly scoped to `tenant_id = c5a5d061-...` (Tenant A), with
`source: WEB`, `source_detail: public_web_form`, and the exact message
text submitted — no cross-tenant exposure, no data loss.

**provider_key rehydration (coordinator asked to re-confirm the final
hardening phase's fix)**: not yet specifically re-tested this round — the
generic website generated for this tenant doesn't have a Medical Tourism
provider directory section configured yet (that's config under the
Medical Tourism area, not the generic Website Builder pages). Deferred to
next round's Medical Tourism pass, where provider/procedure data will
actually exist to rehydrate.

### Bug-watch status (3rd instance found and fixed, as flagged)
This round found and fixed the third real instance of the "RLS table
queried before tenant context set" bug class (6 broken methods in one
file, all sharing the same root cause). Will keep watching in Medical
Tourism/MCP/webhook testing next round.

### Live infrastructure state at end of round 6
Backend restarted once (new PID, same port :8010, same `ENV=staging`
config as before) to load the agent_execution_service.py fix. Frontend
(:3000), Postgres (`klaros_staging_round2_pgdata`), Redis (:6390)
unchanged. Tenant A now additionally has: one published Agent ("Patient
Referral Follow-up Agent", ACTIVE, v1 published), one FAILED test
execution (legitimate validation failure, not a crash), one published
website (v2, "Bharat Health Bridge Test" headline), and one real
publicly-submitted lead (Priya Sharma). Tenant B
(`round4-tenant-b-co-2`) confirmed isolated from all of the above.

### Still to do
Medical Tourism acceptance (provider/procedure/patient lead via the
vertical's own flow, consultation/referral/commission, provider_key
rehydration re-check), MCP acceptance, webhook acceptance — all still
outstanding from this round's assignment, deferred to the next round due
to time spent on the real Agent Runtime bug fix. Everything from sections
25-40 remains outstanding as before.

## Round 7 — Medical Tourism acceptance (Section 19)

Resumed after a rate-limit interruption; confirmed via `git status`/`git
diff --stat` before continuing that nothing was lost (round 6's
`agent_execution_service.py` fix was intact, HEAD still
`0a6f688a166ace1ccc051f4047fb82dc4a2935cc`, nothing staged/committed/
pushed). Live stack (backend :8010, frontend :3000, Postgres, Redis) still
running unchanged from round 6.

**Noted for the record (not acted on):** the coordinator mentioned a
separate, much larger product-build task has started in parallel on this
same repo (marketing site overhaul, Business Builder UX, Business Map,
Halla boundary, Dropshipping validation) and may touch files outside this
task's scope. No unexpected file changes were observed this round beyond
this session's own edits; flagging awareness of this per the coordinator's
instruction rather than treating any future unexplained diff as
corruption.

### Section 19 — Medical Tourism acceptance: mostly DONE

All via the real API (and cross-checked in the real admin UI) against the
live Tenant A (`round3-test-co`) tenant:

- **Provider created**: "Apex Cardiac Institute" (Chennai, India) via
  `POST /api/v1/medical-tourism/providers` (tool-routed through
  `medical_tourism.create_provider`). **First attempt hit a real
  unhandled 500**: `country` is a `VARCHAR(2)` DB column (expects
  ISO-3166 alpha-2 codes) but the API/tool schema accepts any string with
  no length/format validation, so passing `"India"` produced a raw
  `StringDataRightTruncationError` surfaced to the caller as a generic
  `{"detail": "An unexpected error occurred."}` 500 instead of a clean
  422. **Not an RLS-ordering bug** (different class — missing input
  validation vs. a DB column constraint) — documented as **P2** (poor
  error UX, not a security/data issue), not fixed this round (the proper
  fix is tool-input-schema validation, a slightly larger change than
  this round had room for after the Agent Runtime fix). Retried with
  `"IN"` — succeeded (200).
- **Procedure created**: "Coronary Artery Bypass Graft (CABG)",
  category Cardiology. Same `typical_destination_countries` field turned
  out to be a single string, not a list (my own test-data assumption was
  wrong, not a bug — corrected and retried, succeeded).
- **Provider/procedure relationship (offering)**: created via
  `POST /offerings`, linking both, with `estimated_price: 7500.00 USD`.
- **Provider credential**: added a JCI accreditation credential (`PENDING`
  status), then called the verify endpoint — status correctly flipped to
  `VERIFIED` with a real `verified_at` timestamp.
- **Patient Lead — tied directly to round 6's real public-website
  contact-form submission**: called `POST /patient-leads` with
  `lead_id` = the real `Lead` row created when "Priya Sharma" submitted
  the public contact form in round 6 (`dedaedce-2a9e-...`), plus
  `procedure_id` (the CABG procedure) and a medical history summary.
  This is the exact "website lead intake → PatientLead persistence"
  chain the task asks for, proven end-to-end with a lead that genuinely
  originated from an unauthenticated public form submission. Verified
  both via the API (`GET /patient-leads` → 1 row) and the real admin UI
  at `/medical-tourism/leads`, which correctly displayed it.
- **Consultation created**: first created a real `Appointment` (reusing
  an existing Tenant A customer from round 4's RBAC testing), then
  `POST /medical-tourism/consultations` linking that appointment to the
  provider+procedure — succeeded, `status: SCHEDULED`.
- **Referral commission**: NOT reached this round. `POST
  /referral-commissions` requires a `referral_id` pointing at a
  `Referral` row, which is modeled in the separate Retention vertical
  (`app/models/retention.py`), not Medical Tourism itself — would need a
  referral-program setup first. Deferred to a future round rather than
  chasing a tangential dependency chain under time pressure.
- **Cross-tenant isolation**: Tenant B directly reading Tenant A's
  provider → 404; listing providers → `200 + []`; listing patient-leads
  → `200 + []`. No real data leaked in any case (same pattern as the
  Agent sub-resource endpoints from round 6 — empty-list-rather-than-404
  for list endpoints, not a security gap).
- **provider_key rehydration re-check (explicitly requested)**: NOT
  specifically re-tested this round — ran out of time after the
  consultation/appointment chain. The generic marketing website (not the
  Medical Tourism-specific provider directory website section) was the
  only website surface exercised in round 6. Still outstanding.

### Bug-watch status
No new instance of the RLS-ordering bug class found this round (the
country-length validation bug above is a different, unrelated class).
Will keep watching in MCP/webhook testing.

### Still to do
Referral commission completion (needs a Retention-vertical Referral
record first), provider_key rehydration re-check, MCP acceptance, webhook
acceptance — all deferred. Sections 25-40 remain outstanding as before.

## Round 8 — 4th real RLS-ordering bug found+fixed (AgentRecoveryService), a self-inflicted data-loss incident and recovery, MCP/webhook code review

### Coordinator update
Coordinator confirmed round 6's `agent_execution_service.py` fix was
committed directly by them (`ac1d8b4`, pushed) since this session has no
push access — consistent with the round-4 fix's handling. Nothing lost;
confirmed via `git status`/`log` at the start of this round.

### A 4th real instance of the RLS-ordering bug class — found and fixed

Per the coordinator's instruction to prioritize MCP/webhook code, this
round started with a proactive static sweep (not waiting to trigger it
live) for the exact anti-pattern across the codebase:
`grep -rn "tenant_id if.*else None)"`. This turned up
`app/services/agent_recovery_service.py:313` —
`AgentRecoveryService._recover_one` had the identical
`session.get()`-before-`set_tenant_context` pattern as the two prior
fixes. Investigating further (reading every method in the file, not just
the grep hit) found the bug was actually **worse and more
architecturally significant** than the first two instances:

- `_recover_one` and this file's own `_audit` had the same "derive
  context from the row I just failed to fetch" bug.
- `_claim` tried to discover an execution's owning tenant via
  `session.scalar(select(AgentExecution.tenant_id).where(id==...))` with
  no context set — **confirmed empirically against real Postgres** that
  this is equally blocked by RLS (`SELECT id, tenant_id FROM
  agent_executions` as `klaros_app` with no context returns zero rows).
- Most importantly: `AgentRecoveryService.sweep_once()` is **not dead
  code** — it's wired into both `app/main.py`'s background task and
  `app/events/worker.py`'s real periodic worker loop, **always called
  with no arguments** (`tenant_id=None`), which is the service's own
  documented "sweep every tenant" mode. `_find_stale_candidates(None,
  ...)` queries the ordinary restricted `klaros_app` session with no
  tenant context at all (correctly, since a true cross-tenant sweep has
  no single tenant_id to stamp) — meaning **the entire agent
  crash-recovery safety net found zero candidates, always, in a real
  RLS-enforcing environment.** This is a live, reachable, P0-class
  production bug: one of this platform's core reliability guarantees
  (documented across multiple `PHASE_*` reports) was silently
  non-functional under real RLS.

**Fix** (`backend/app/services/agent_recovery_service.py` +
`backend/scripts/db/provision_discovery_role.py`), following an
already-established precedent in the same codebase
(`McpCredentialService._resolve_tenant_id_via_discovery` in
`mcp_service.py`, which already solves the identical "resolve which
tenant owns this before any tenant context exists" problem the correct
way):
1. `_find_stale_candidates` now reads through the narrow, read-only
   `klaros_discovery` role (which already has a dedicated
   `discovery_select` RLS policy — `USING (true)` — on
   `agent_executions`, confirmed via `pg_policies`) when `tenant_id is
   None`, and now selects `(tenant_id, id)` pairs instead of bare ids.
   Fails closed (returns `[]`) if `discovery_session_maker` isn't
   configured in a given environment, exactly like the MCP precedent's
   own documented fallback.
2. `sweep_once`, `_claim`, `_recover_one`, and `_audit` all now take a
   real `tenant_id` parameter threaded from that discovery read, and
   `set_tenant_context` runs before every subsequent lookup — no method
   tries to self-discover a tenant_id via a context-less query anymore.
3. **`scripts/db/provision_discovery_role.py`**: the `klaros_discovery`
   role's existing column-level grant on `agent_executions` was `("id",)`
   only (deliberately narrow, matching what the pre-fix code used to
   select). Extended to `("id", "tenant_id", "status",
   "lease_expires_at", "created_at")` — confirmed empirically that
   PostgreSQL's column-level `GRANT SELECT` requires every column
   referenced ANYWHERE in a query (including `WHERE`, not just the
   `SELECT` list) to be explicitly granted; the fix's query needed all
   five.

**Verified end-to-end, live, not just read**: restarted the backend with
`DISCOVERY_DATABASE_URL` wired in, inserted a real orphaned `PENDING`
`AgentExecution` row directly (10 minutes old, past the 5-minute
orphan threshold), then ran `AgentRecoveryService.sweep_once()` with
**no arguments** — the exact call shape the real background worker uses
— through the app's real dependency wiring (mirroring
`app/api/tool_deps_agents.py` exactly). Result: the execution was found,
claimed, and recovered; final DB state showed `status: FAILED` (clean,
expected — the test script's own minimal `ToolRegistry` instance hadn't
registered every tool, not a bug), `recovery_attempt_count: 1`, and
**3 real audit log rows written** (`detected`/`claimed`/`failed`). Also
ran the existing `test_agent_recovery_service.py` (SQLite, 11 passed) and
the Postgres-marked recovery test files (18 passed, though those connect
as the owner role and so don't themselves exercise real RLS — consistent
with this project's own documented test-suite limitation) as a
regression check — no new failures.

This is the **fourth** confirmed real instance of this bug class
(auth/login → team invites → agent execution lifecycle → agent crash
recovery), and by a meaningful margin the most severe: a core,
always-running background reliability mechanism that was completely
inert under real RLS enforcement, in a way no test in the existing suite
(which mostly runs as the owner role) would ever catch.

### A self-inflicted incident this round: real data loss, caught and recovered

While regression-testing the fix above, I ran
`pytest tests/test_postgres_agent_recovery.py ...` with `DATABASE_URL`
pointed directly at the **live, long-running staging instance**
(`klaros_staging_round2_pgdata` — the one in continuous use since round
2) instead of a disposable scratch instance. `conftest.py`'s autouse
`_reset_database` fixture did exactly what this task's own instructions
have repeatedly warned about: it rebuilt the schema via
`Base.metadata.create_all()` (which does not create RLS policies) and
hand-stamped `alembic_version`, **wiping every row of real data** built
up across rounds 3-7 (both tenants, the agent, the published website, the
real public-submitted lead, all Medical Tourism records) and **removing
all 528 RLS policies**.

Caught this myself, immediately, before reporting anything as validated
on bad data: noticed `organizations` returned 0 rows where real tenants
should have existed, then confirmed via `pg_policy`/`relrowsecurity`
counts that RLS itself was gone (0 policies, 0 RLS-enabled tables) —
the exact signature of the conftest trap, not an external cause.

**Recovery**: did not attempt to repair the damaged instance in place —
a `DROP SCHEMA public CASCADE` was correctly blocked by this
environment's own safety classifier as irreversible destruction (a
reasonable gate; it has no way to know this was disposable staging data,
and I did not attempt to route around it). Instead built a **completely
fresh** `pgserver` instance (`klaros_staging_round8_pgdata`, purely
additive — a new directory, not a destructive operation), ran genuine
`alembic upgrade head` (confirmed again: 136 tables, 132 RLS-enabled, 528
policies), re-provisioned `klaros_app`/`klaros_discovery` with the same
known passwords, and repointed the backend's launch script at it.
**All round 3-7 seed data (tenants, agent, website, lead, Medical Tourism
records) is genuinely lost** — not recoverable from this session — and
is not pretended otherwise here.

**Lesson recorded for all future rounds, in the strongest terms this
document can state it: NEVER point `DATABASE_URL` (or
`DATABASE_MIGRATION_URL`) at the live staging instance when running
`pytest`. Always use a separate, disposable scratch Postgres instance for
the test suite, even for a single targeted test file.** This is distinct
from — but the same underlying footgun as — the conftest trap this task's
own instructions already warned about for *reading* a database's state;
this round shows it is equally dangerous to *run tests* against a
long-lived instance you care about.

### MCP / webhook code review (Sections 23/24 — partial)

Per the coordinator's priority, reviewed every `session.get`/
`session.scalar`/`session.execute` call site in `app/mcp/protocol.py`,
`app/api/v1/webhooks.py`, and `app/services/mcp_service.py` for the same
ordering bug. **All correctly ordered** — `set_tenant_context` runs
before every lookup in every case found. Also checked
`app/services/automation_service.py` (structurally the closest sibling to
the two already-buggy execution-lifecycle services) — all 14 `session.get`
call sites there are also correctly ordered. No 5th instance found this
round.

**Not yet done**: live exercise of MCP authentication/tool-allowlist/
cross-tenant isolation and webhook signature verification/idempotency
(sections 23/24's actual acceptance testing, as opposed to this static
code review) — ran out of round budget after the AgentRecoveryService fix
and its live verification. The static review above is real and
meaningful (it directly addresses the coordinator's "watch for a 4th/5th
instance" ask) but is not a substitute for the live acceptance tests
sections 23/24 still require.

### Live infrastructure state at end of round 8
**New Postgres instance**: `/private/tmp/klaros_staging_round8_pgdata`
(replaces `klaros_staging_round2_pgdata`, which is now corrupted —
schema-only, no data, no RLS — and should not be reused by any future
round). Backend (`:8010`) repointed at it and restarted; `/ready` passes
all four checks. Redis (`:6390`) and frontend (`:3000`) unchanged.
**All tenant/seed data from rounds 3-7 must be recreated from scratch in
a future round** if needed again — this round did not attempt to rebuild
it (out of scope/time; the priority was the live fix verification, which
only needed one freshly-created throwaway tenant+agent).

### Still to do
Sections 23/24's actual live acceptance tests (MCP auth/tool-allowlist/
isolation, webhook signature/idempotency) — code review done, live
testing not done. Referral commission completion and provider_key
rehydration re-check remain outstanding from round 7. Rebuilding
Tenant A/B seed data if a future round wants to continue the business
journey narrative. Everything in sections 25-40 remains outstanding.

## Round 9 — Final static sweep finds 3 more real bugs (7 total), full live MCP acceptance, a severe UNFIXED webhook finding

Confirmed via `git status`/`log` at round start: nothing lost, HEAD at
`abd824484ff896f05e81b36b2921cb74d86c8e1e` (coordinator's commit of round
8's AgentRecoveryService fix). Stack still live.

### Final static sweep (Section 1 of this round's ask): 5th, 6th, 7th real instances found

Wrote a small script to mechanically find every `session.get(`/
`session.scalar(` call with no `set_tenant_context` earlier in the same
session block, across the entire `app/` tree (not just services already
suspected). 8 raw candidates came back; 5 were false positives (reusable
`_get_job`/`_load`-style helper methods that take `session`/`tenant_id`
as parameters and are always called *after* the caller already stamped
context — `attachment_service.py`, `qa_service.py`,
`job_transition_service.py`, `approval_execution_service.py`,
`automation_handlers.py` — verified each caller individually, not assumed).
**3 were real**:

- **`app/events/bus.py::_handle_one`** (5th instance) — the real-time
  event-processing dispatcher (`process_pending` → `_handle_one`, the
  actual consumer-group read loop every Redis-backed event handler runs
  through) fetched the `Event` row by PK with no context, then derived
  context from it. Confirmed `events` is RLS-enforcing
  (`relrowsecurity=true`) and empirically that `SELECT COUNT(*) FROM
  events` as `klaros_app` with no context returns 0. **Fix was unusually
  clean**: `publish()` already puts `tenant_id` directly on the Redis
  transport message's own fields — `process_pending` just wasn't reading
  it back out. No discovery-role read needed at all; threaded
  `message.fields["tenant_id"]` straight through.
- **`app/events/bus.py::replay`** (6th instance) — same bug, the
  admin/tool-triggered single-event replay path
  (`ReplayDeadLetterTool.execute` → `EventBus.replay`). Its only caller
  already validates the dead-lettered event's tenant via
  `context.tenant_id` before calling replay — just wasn't passing it
  through. Threaded it.
- **`app/events/bus.py::reconcile_stuck_events`** (7th instance, and the
  one with the most interesting history) — the outbox-relay pass that
  recovers events whose Postgres row was written but the Redis enqueue
  step failed/crashed. Its own comment explicitly said *"`events` ...
  have no RLS policy today (Phase 17A §4)... a real system/global DB
  identity ... is Phase 17B-3's explicit job, not invented here"* — true
  when written, but the later Phase 17B-4 RLS rollout (migrations
  0053-0063) enabled real RLS on `events` and **nobody ever came back to
  update this method**, so it has been silently finding zero stuck events
  since RLS enforcement landed. Even more tellingly:
  `scripts/db/provision_discovery_role.py` **already had a column grant
  provisioned specifically for this method** (`"events": ("id",
  "tenant_id", "event_type", "status", "created_at")`, with a comment
  naming `reconcile_stuck_events` by name) — someone had already done the
  provisioning half of this fix and never finished the code half. Fixed
  by wiring it to `discovery_session_maker` (adding `correlation_id` to
  the grant, since column-level GRANT SELECT must cover every column a
  query touches anywhere, including ones only used to build the
  re-publish payload), with a documented fallback to the exact pre-fix
  query shape when no discovery role is configured (matching the
  established `McpCredentialService` precedent) so dev/test/SQLite keep
  working unchanged.
- **`app/services/agent_reasoning_service.py::_renew_lease`** — found
  while reviewing the REASONING-mode counterpart to the SINGLE_ACTION
  execution service already fixed in round 6. Identical `_claim`-style
  bug: tried to discover the owning tenant via a context-less
  `session.scalar(select(AgentExecution.tenant_id).where(...))`, which
  is exactly the query shape already proven empirically blocked. Real
  impact: a REASONING-mode agent's lease heartbeat silently never
  renewed, so a genuinely still-running multi-step execution could look
  "stale" to the recovery sweep — the exact race this method's own
  docstring says it exists to prevent. Its only caller (`_run_loop`)
  already has `tenant_id`; threaded it through.

All four fixes follow the same two patterns already established in
rounds 4/6/8 (thread an already-known tenant_id earlier, or read via
`discovery_session_maker` for genuine cross-tenant system sweeps with a
documented fallback) — no new pattern invented.

**Regression fallout, found and fixed**: changing `_handle_one`/`replay`'s
signatures broke 8 existing tests that called them directly with the old
argument shapes (`test_event_bus.py` x2, `test_e2e_acceptance.py` x1,
`test_event_worker.py` x3, `test_quickbooks_*_sync.py` x3). Fixed every
one by threading the already-in-scope `tenant_id`/`event.tenant_id` the
same way the production code now does. Also caught and fixed a
**first-draft mistake of my own**: my initial `reconcile_stuck_events`/
`_find_stale_candidates` fallback (when `discovery_session_maker is
None`) short-circuited to returning nothing instead of falling back to
the pre-fix query shape — which broke `test_event_outbox_reconciliation.py`
on SQLite (no RLS there, so the pre-fix query genuinely still works and
should keep working). Corrected to match the real established precedent.
**Full backend regression suite re-run after all fixes: 1752 passed, 0
failed, 393 skipped** (up from the baseline's 1744 passed — 8 more now
passing after the test-file signature fixes above; no new failures
anywhere else in the ~2100-test suite).

### Section 23 — MCP acceptance: DONE, fully live, all PASS

Registered a real tenant, used the real admin UI/API end to end: listed
240 real available tools, exposed one (`ai.propose_invoice_followup`) via
`PUT /mcp-admin/exposures`, issued a real `mcpkl_...` credential. Then
drove the actual JSON-RPC MCP protocol endpoint (`POST /api/v1/mcp`) as
an external MCP client would:
- `initialize` → correct protocol handshake response.
- `tools/list` → returned exactly the one exposed tool, with its real
  input schema.
- `tools/call` on the exposed tool with invalid input → clean governed
  JSON-RPC error (`isError: true`, Pydantic validation detail), not a
  crash.
- `tools/call` on a tool that exists but isn't exposed for this tenant →
  clean denial (`"... is not available via MCP for this tenant"`).
- `tools/call` on a tool that doesn't exist at all → the exact same
  denial message (no information leak distinguishing "not exposed" from
  "doesn't exist").
- **Cross-tenant isolation**: registered a second tenant, exposed a
  *different* tool for it, issued its own credential. Tenant B's
  `tools/list` showed only its own exposure — zero leakage of Tenant A's
  tool. Tenant A's credential attempting Tenant B's exposed tool name got
  the same clean denial.
- **Credential revocation**: revoked Tenant A's credential via
  `DELETE /mcp-admin/credentials/{id}` → `204`; the same token
  immediately started getting `401 "Invalid or revoked MCP credential"`.
- **Spoofed/garbage token**: a fabricated `mcpkl_...` token got the exact
  same 401 message as a genuinely revoked one — no oracle distinguishing
  "never existed" from "revoked."

Every one of these is real governance working correctly — ToolRegistry's
allowlist, tenant binding, and credential lifecycle are all genuinely
solid under live testing.

### Section 24 — webhook acceptance: PARTIAL — signature/replay-defense PASS, found a severe, un-fixed, systemic gap

Built a real local HMAC-signed test harness (reading the real
`STRIPE_WEBHOOK_SECRET` from `backend/.env` only to compute a valid
signature locally — no outbound call to Stripe's API was ever made, so
this stays within the "never trigger a real charge" boundary; the secret
value itself was never printed).

**PASS**: invalid signature → `400`. Missing signature header → `400`.
Valid HMAC but a stale timestamp (replay-attack defense,
`tolerance_seconds=300`) → `400`. All exactly correct.

**FOUND, NOT FIXED — flagging for your decision rather than rushing a
fix**: a valid, correctly-signed webhook with an unhandled/unrecognized
event type produced a real `500`. Root cause, confirmed via the backend's
own logs: `INSERT INTO webhook_events (..., tenant_id, ...) VALUES (...,
NULL, ...)` raises `InsufficientPrivilegeError: new row violates
row-level security policy for table "webhook_events"`. This is
**structurally different from every bug fixed so far** — not a
call-ordering mistake, but a genuine policy/design gap the original RLS
migration's own author explicitly flagged and deliberately deferred.
Migration `0053`'s docstring says, verbatim: *"`webhook_events.tenant_id`
is nullable (the one such case in the schema — a webhook can arrive
before tenant resolution)... Whatever currently creates/reads those
pre-resolution NULL-tenant rows must NOT be an ordinary `klaros_app`
tenant-context session; it needs its own system identity, **tracked as
follow-up work (not this migration's job)**."** That follow-up work was
never done. The practical impact: **every single incoming Stripe webhook
delivery** — not just unhandled types; `payment_intent.succeeded`,
`charge.refunded`, etc. all hit the identical unconditional
`tenant_id=None` bookkeeping INSERT before any event-type-specific
handler ever resolves a real tenant — **fails with a 500 under real RLS
enforcement**. Traced the same root issue into
`twilio_status_webhook` too (`session.execute(select(CommunicationLog)...)`
with no context, then `log_row.tenant_id if log_row is not None else
None` — the same backwards-derivation shape as every other bug this task
found, except here `webhook_events`' own INSERT policy is the actual
blocker, not just the later lookup).

**Why I stopped short of fixing this myself**: every fix so far only
ever *reordered* an already-correct amount of trust (thread an
already-known tenant_id earlier, or read via the already-provisioned,
narrowly-scoped `klaros_discovery` role). This one is different — it
needs an actual RLS **policy** change (e.g. relaxing `webhook_events`'
`tenant_insert`/`tenant_update` `WITH CHECK`/`USING` to also permit
`tenant_id IS NULL` rows, so the bootstrap-before-resolution write/update
can happen at all) on a financial-webhook-adjacent table, which is
exactly the kind of RLS-weakening decision this task's own safety rules
say to treat with real caution (never weaken RLS as an ad-hoc fix). I
verified the `tenant_select`/`tenant_delete` policies would stay
unchanged (so a NULL-tenant row stays invisible to every ordinary tenant
session even after this relaxation, matching the original author's
"invisible under every tenant context, by design" intent), but did not
write or apply the migration — this is a real design decision, not a
mechanical reorder, and deserves your sign-off given how carefully
staged the original 11-tier RLS rollout was. **Classifying this as
P0/P1: it blocks real production Stripe/Twilio webhook ingestion
entirely**, discovered through genuine live testing exactly as this task
intends, and documented here in full rather than quietly left for a
future round to rediscover.

### Live infrastructure state at end of round 9
Backend restarted twice this round (once after the initial EventBus/
AgentReasoningService fix, once more after correcting the discovery-role
fallback mistake) — currently running with all of this round's fixes
loaded, `/ready` passing. Postgres (`klaros_staging_round8_pgdata`),
Redis (`:6390`), frontend (`:3000`) unchanged. Two new disposable test
tenants exist from this round's MCP testing
(`event-test-co`/`eventtest@example.com`,
`mcp-tenant-b-co`/`mcptenantb@example.com`) plus the `recovery-test-co`
tenant+agent from round 8's live verification.

### Still to do
The webhook `tenant_id IS NULL` RLS policy gap above needs a decision
(fix via a new scoped migration, or explicit instruction to proceed) —
flagging rather than guessing. Referral commission completion and
provider_key rehydration re-check (deferred again this round — the
static sweep + MCP + webhook work filled the round). Everything in
sections 25-40 remains outstanding.

### Referral commission flow — completed this round (deferred since round 7)

Built the full chain via the real API: created a referral program
(`POST /retention/referrals/programs`), a customer, a referral code tied
to that customer (`POST /retention/referrals/codes`), a `Referral` row
from that code (`POST /retention/referrals`), then successfully created
the Medical Tourism referral commission against that real `referral_id`
(`POST /medical-tourism/referral-commissions`, 10% PERCENTAGE basis,
status `PENDING`), and transitioned it to `APPROVED` via `PATCH
.../status`. This closes out section 19's one remaining open item from
round 7. `provider_key` rehydration re-check remains outstanding (not
reached this round either — static sweep + MCP + webhook work filled the
time).

### Final full regression confirmation (round 9)
Full `pytest tests/ -q` run after all of this round's fixes (EventBus x3
methods, AgentReasoningService._renew_lease, AgentRecoveryService
fallback correction, 8 test-file signature updates): **1752 passed, 0
failed, 393 skipped, 466s**. Up from the pre-round baseline of 1744
passed (the 8 newly-passing tests are the ones whose call sites this
round had to update for the new, correct method signatures — not
previously-failing tests that started passing). Zero new failures
anywhere else in the ~2145-test suite.
