# Klaros ↔ Halla — security and webhook readiness

**OVERALL STATUS: PRODUCTION BLOCKED**

Two material blockers remain and neither can be closed from inside Klaros:

1. **The RLS recursion / `USING (true)` defect lives in Halla's database** (`voice_tenants`, `team_members`, `ai_agents`, `ai_agent_configs`). Those tables do not exist anywhere in this repository. Fixing them means editing Halla's migrations, which this task forbids. **BLOCKED (Halla-owned).**
2. **The historical 429 root cause is unproven.** The evidence rules out Klaros's application code as the source of a plain-text 429; it cannot identify which edge layer produced it. **NOT PROVEN.**

Klaros's own RLS, webhook authentication, tenant isolation and idempotency are **REAL / PASSED**. The system as a whole is still blocked on the Halla-side items and the earlier pilot blockers (Halla agents not deployed, no Halla-side safety-policy control, restricted production DB role, hosting, integrations). Labels: **REAL / PASSED**, **REAL / FAILED**, **BLOCKED**, **MOCKED**, **NOT TESTED**, **EXPECTED-FAIL**.

---

## 1. Executive summary

* **Klaros's RLS is clean and now proven on a freshly migrated PostgreSQL as a non-superuser, non-BYPASSRLS role.** All 141 tenant tables have RLS; there is no permissive policy, no sub-query policy (so no cross-table recursion is possible), every policy keys on `current_tenant_id()`, and PUBLIC holds no table privilege. Tenant A/B isolation, anonymous access and the escalation-contact/secret path were exercised for read, update, delete and insert. Mutation tests prove the checks fail on a weakened schema.
* **The Halla-reported defect is not in Klaros.** Nothing named `voice_tenants`, `team_members`, `ai_agent_configs` exists here; Klaros's equivalents (`users`, `agents`, `integration_connections`) are covered by the proof. Halla must fix its own migration 011.
* **The webhook is hardened and observable.** Every non-2xx response now logs one safe structured line (status, route, request id, tenant id, event id, User-Agent, header-presence booleans, response content-type, Retry-After). No body, signature, secret, Authorization, e-mail or phone is ever logged.
* **429:** Klaros's application emits a 429 only as JSON `{"detail":"rate limit exceeded"}` with `Retry-After` and `X-Request-Id`. A plain-text 429 cannot have come from Klaros's code. Deliveries minutes apart cannot trip the 120/min limiter. See §6 for exactly what is and is not proven.
* **Order lookup for Halla: NOT AVAILABLE** (§11).

## 2. Baseline

Branch `main`, HEAD `21d9fc5`; 145 uncommitted entries preserved (nothing reset, stashed, checked out or discarded); nothing staged. Alembic head `0067` (local only). Production runs the `deploy/klaros-halla` branch at `1c19929` (a separate, older line than the uncommitted work here).

| Baseline run | Result |
|---|---|
| Full backend suite, SQLite (this phase's code included) | **REAL / PASSED with one load-dependent failure**: 2272 passed, 405 skipped, **1 failed** — `test_phase9_e2e.py::test_morning_brief_recommendation_approval_resumes_and_executes_automatically` (an "overdue invoice" morning-brief assertion). It failed while the PostgreSQL suite ran concurrently and **passes in isolation 4 of 4 runs**. It is unrelated to this phase (morning brief / retention), but it is a flaky or time-sensitive test and is reported, not hidden. |
| Full backend suite, real PostgreSQL | **REAL / PASSED with two order/load-dependent failures**: 2660 passed, 16 skipped, **2 failed** — `test_openai_realtime_voice_service.py::test_voice_stream_route_dispatches_to_realtime_engine_when_configured` and `test_postgres_agent_single_action_reliability.py::test_ambiguous_non_idempotent_tool_never_reexecuted_under_concurrency` (the second logged asyncpg connection-termination errors). The full run was concurrent with the SQLite suite (~31 min); **both pass when re-run on the same PostgreSQL (27 passed together, 4 files) and the first also passes on SQLite (21 passed)**. Neither touches this phase's code. They are reported as unexplained flakiness under load, not as fixed. The 16 skips are the Redis-gated tests, which were run separately against real Redis (§12). |
| Halla integration + new webhook security tests, SQLite | **REAL / PASSED** (Halla integration 100; webhook security 34) |
| Real Redis (event transport) — Halla Redis + webhook security + rate limit | **REAL / PASSED**: 48 passed |
| Real Redis **rate-limit backend** (`RATE_LIMIT_BACKEND=redis`) — webhook security + rate limit | **REAL / PASSED**: 44 passed (real `ratelimit:*` keys observed). Needs `RATE_LIMIT_AUTH_PER_MINUTE` raised for the suite: 34 test registrations in one minute otherwise correctly trip the real auth limit. |
| Frontend vitest | **REAL / PASSED**: 289 passed, 37 files |
| `tsc --noEmit` | **REAL / PASSED** (clean) |
| `npm run build` | **REAL / PASSED** |
| Lint | **NOT TESTED** — no backend linter is installed and the frontend ESLint is not installed (running `next lint` would download it); backend `compileall` is clean |

## 3. The RLS defect

Reported by Halla: non-superuser access hits "infinite recursion detected in policy"; `voice_tenants` and `team_members` policies reference each other; migration 011 has a PUBLIC policy on `voice_tenants` with `USING (true)` that would expose rows (including escalation numbers) once the recursion is fixed.

**Where it lives:** Halla's database. A search of this repository for `voice_tenants`, `team_members` and `ai_agent_configs` finds nothing; there is no migration 011 here. **Status: BLOCKED — cannot be fixed here** without modifying Halla's repository, which is out of bounds. The intended access model (an authenticated user reads and writes only the rows of tenants they belong to; no anonymous access; escalation numbers visible only to that tenant) is the model Klaros already implements, below.

**What Klaros has instead, audited:** the 0056 "audit mode" `USING (true)` policies referenced by older migrations were replaced by real enforcement in later migrations; on the fully migrated schema there are **zero** permissive policies.

## 4. RLS fix

**No Klaros migration was needed or added for this** — the audit found nothing to fix on Klaros's side, and weakening or rewriting correct policies would be wrong. For Halla's team, the pattern that removes recursion without disabling RLS is: policies on every tenant table that call a `STABLE SECURITY DEFINER` helper (owned by a role that bypasses RLS, `SET search_path` pinned) returning the caller's tenant ids from the membership table, so `team_members` is read once inside the function rather than through its own policy; delete the PUBLIC `USING (true)` policy; grant nothing to PUBLIC. **This is a proposal, untested against Halla's schema.** Klaros's own equivalent is the single-GUC helper `current_tenant_id()`, which reads a session setting and touches no table, so recursion is impossible by construction.

## 5. RLS real-test evidence

`backend/tests/test_postgres_real_rls_isolation.py` — runs only on PostgreSQL (skipped on the SQLite default run); creates a scratch database, runs the real `alembic upgrade head`, provisions the real restricted role (`provision_app_role`), then asserts as that role. **REAL / PASSED: 8 passed.**

| Proof | Result |
|---|---|
| App role is non-superuser, no BYPASSRLS, no CREATEDB/CREATEROLE, owns no table | **REAL / PASSED** |
| Structure: 141 tenant tables all RLS-enabled; 0 permissive; 0 sub-query (recursion-prone); all key on `current_tenant_id()`; PUBLIC holds no privilege | **REAL / PASSED** |
| Plain `SELECT` on every one of the 141 tenant tables, with and without tenant context, never errors (no recursion) | **REAL / PASSED** |
| A reads its own data; A cannot read, update, delete or insert for B; B likewise — on `leads, customers, users, agents, knowledge_files, integration_connections, dropshipping_suppliers, medical_tourism_providers, pilot_activations` | **REAL / PASSED** |
| The Halla connection's encrypted secret and escalation contact never cross tenants; no rows visible with no tenant context | **REAL / PASSED** |
| Anonymous role (no privileges) refused; a role **granted SELECT on every table** still sees 0 tenant rows | **REAL / PASSED** |

Table mapping: Halla's `team_members` ≈ Klaros `users`; `ai_agents` ≈ `agents`; `ai_agent_configs` ≈ `agent_versions`/connection config; `voice_tenants` ≈ `integration_connections` (holds the Halla connection and escalation contact). The Halla tables themselves are **NOT TESTED** (not in this repo).

## 6. 429 investigation — evidence for application vs edge

**Klaros application — what can produce a 429:** exactly one place, `app/core/rate_limit.py`, via `HTTPException(429)`, which FastAPI renders as `application/json` `{"detail":"rate limit exceeded"}` with a `Retry-After` header. Every Klaros response also carries `X-Request-Id` (set by the request-id middleware). A test scans the whole application source and asserts that the rate-limit module is the **only** producer of a 429 status, that no `PlainTextResponse`/`text/plain` exists in `main.py`, and that the middleware stack is only the request-id/diagnostics middleware and CORS — nothing that can reject.

**The limiter itself:** fixed 60-second window, 120 requests/minute by default, keyed by `{tenant_id}:{client_ip}`. Deliveries **minutes apart** reset the window and are never rejected (tested: ten deliveries three minutes apart all allowed with the full allowance remaining). One tenant cannot exhaust another's allowance (tested). The default backend is per-process memory; a restart resets it. With the Redis backend the behaviour is identical (tested).

| Question | Conclusion |
|---|---|
| Could Klaros's application code emit a **plain-text** 429? | **No** — proven from source and by test. |
| Could Klaros's limiter have rejected deliveries spaced over minutes? | **No** — proven by test; the window resets and 120/min is far above the observed rate. |
| Therefore, was the observed plain-text 429 generated by Klaros's application? | **Almost certainly not.** |
| Was it generated by an edge/proxy (Render / Cloudflare / a platform limiter)? | **Consistent with the evidence, but NOT PROVEN.** Klaros cannot see its own edge; no edge configuration is in this repository (`Dockerfile` runs plain `uvicorn`; there is no proxy config, `render.yaml` or middleware here). Render's service settings and edge logs are outside this repo and were not touched. |
| Could the production build have differed from this code? | Possibly — production runs `deploy/klaros-halla` at `1c19929`; its rate limiter and webhook route are the same code lineage, but this was not re-verified against the live service (no production traffic or access was used). |

**Cheap decisive test for Halla's next diagnostic run:** a Klaros-generated rejection always has `content-type: application/json` **and** an `X-Request-Id` response header. If the next 429 has neither, it was produced in front of Klaros. Halla should add `x-request-id` and `content-type` to its allow-listed response headers.

## 7. Webhook security verification

`backend/tests/test_halla_webhook_security.py` — **REAL / PASSED: 34 passed** (real route, real signature check, real limiter, real database; Halla itself is not contacted).

| Case | Result |
|---|---|
| Valid HMAC + valid event: 200, applied | **REAL / PASSED** |
| Invalid HMAC, HMAC of another secret, modified body, missing/malformed signature, stale, future, missing and malformed timestamp: 401, nothing applied, nothing recorded | **REAL / PASSED** |
| Unknown tenant, no connection, connection without signing secret: identical `404 {"detail":"not found"}` (no oracle) | **REAL / PASSED** |
| Disconnected tenant stops accepting events | **REAL / PASSED** |
| Authentic event for a different Halla tenant: 403 `tenant mismatch`, nothing applied | **REAL / PASSED** |
| Malformed envelopes (not JSON, array, empty id, unsupported type, bad data, no tenant): 400 | **REAL / PASSED** |
| Duplicate and replay (fresh valid signature each time): exactly one effect, `duplicate_ignored` | **REAL / PASSED** |
| Retryable failure: 500 `processing_failed`, redelivery is reprocessed once, then a duplicate | **REAL / PASSED** |
| Events never cross tenants; A's lead cannot be changed through B's webhook | **REAL / PASSED** |
| Route accepts only the signed POST (GET/PUT/DELETE/PATCH → 405; unsigned → 401/404; oversized → 413) | **REAL / PASSED** |

Diagnostics added (Phase 5): `app/core/webhook_observability.py`, called from the request-id middleware, plus the route recording the parsed event id on `request.state`. A test proves one line per rejected request, none for 2xx, the User-Agent stripped of control characters and truncated, and that the body marker, phone, e-mail, signing secret, signature and Authorization never appear in output; attacker-controlled path text is never echoed.

## 8. Tenant isolation

API level (webhook cannot reach another tenant's lead; per-tenant limiter) and database level (§5): **REAL / PASSED**. Webhook tenant-resolution trust boundary: the URL selects whose secret to verify with and grants nothing; the envelope's tenant must equal the stored Halla tenant; the payload never selects a Klaros tenant.

## 9. Medical Tourism status

Safety (emergency, diagnosis, prescription, outcome guarantee, unknown provider, human escalation) is unchanged and re-verified by the existing Medical Tourism suites and the pilot-activation safety probes: **REAL / PASSED**. No RLS or webhook change touched them. Live Halla agent behaviour: **NOT TESTED** (not deployed).

## 10. Dropshipping status

Safety (payment dispute, refund dispute, chargeback, fraud, delivery guarantee, fabricated/unknown business information, human escalation): **REAL / PASSED** in the existing Dropshipping and Halla suites. Halla-facing events carry categories only. Live Halla behaviour: **NOT TESTED**.

## 11. Order API status — NOT AVAILABLE to Halla

Klaros has staff-facing order reads: `GET /api/v1/dropshipping/orders` and `/orders/{id}` (authenticated user JWT, `READ_DROPSHIPPING`, tenant-scoped by RLS and by query). There is **no machine credential, API key or Halla-scoped scope** that would let Halla call them, no agent tool, and no MCP tool for orders. Halla therefore **cannot** look up an order, and nothing was created to pretend otherwise. Building it needs a design decision (a narrowly scoped, read-only, per-tenant machine credential, rate-limited and audited) that was not authorized here.

## 12. Tests and exact counts

| Suite | Result |
|---|---|
| Real RLS proof (PostgreSQL) | **REAL / PASSED** 8 |
| Webhook security + mutation + diagnostics + 429 evidence (SQLite) | **REAL / PASSED** 34 |
| …with real Redis event transport / real Redis rate-limit backend | **REAL / PASSED** 48 / 44 |
| Full backend, SQLite | 2272 passed, 405 skipped, **1 failed** (load-dependent, see §2) |
| Full backend, real PostgreSQL | **REAL / PASSED with two order/load-dependent failures**: 2660 passed, 16 skipped, **2 failed** — `test_openai_realtime_voice_service.py::test_voice_stream_route_dispatches_to_realtime_engine_when_configured` and `test_postgres_agent_single_action_reliability.py::test_ambiguous_non_idempotent_tool_never_reexecuted_under_concurrency` (the second logged asyncpg connection-termination errors). The full run was concurrent with the SQLite suite (~31 min); **both pass when re-run on the same PostgreSQL (27 passed together, 4 files) and the first also passes on SQLite (21 passed)**. Neither touches this phase's code. They are reported as unexplained flakiness under load, not as fixed. The 16 skips are the Redis-gated tests, which were run separately against real Redis (§12). |
| Frontend / tsc / build | **REAL / PASSED** 289 / clean / ok |
| Lint | **NOT TESTED** |
| Secret scan (known token shapes, private keys, credentialed DB URLs) over every changed/added non-test file | **REAL / PASSED**: nothing found (one pre-existing doc mentions a key *class*, no value) |

## 13. Mutation-test results

| Mutation | Observed |
|---|---|
| Vulnerable RLS: a PUBLIC `USING (true)` policy on `integration_connections` and `leads` | **EXPECTED-FAIL achieved**: the structural audit, the A/B behavioural check (incl. the secret/escalation path) and the anonymous check all flagged it; restored → all clean |
| Recursive RLS: `leads` and `customers` select-policies referencing each other | **EXPECTED-FAIL achieved**: the exact error `infinite recursion detected in policy` surfaced and the structural audit flagged the sub-query; restored → clean |
| RLS disabled on a table | flagged; restored |
| Signature verification removed | forged request answers 200 instead of 401 |
| Tenant-mismatch protection removed | foreign-tenant event answers 200 instead of 403 |
| Idempotency defeated | replay returns `ok` twice instead of `duplicate_ignored` |
| Limiter disabled / counter that never resets | burst no longer 429s / spaced requests would be rejected |

## 14. Remaining blockers

1. **Halla's RLS defect** (recursion + PUBLIC `USING (true)` on `voice_tenants`) — Halla-owned, **BLOCKED**; Klaros cannot fix or verify it.
2. **Historical 429 root cause unproven** — needs Halla's allow-listed headers (§6) or Render/edge logs.
3. Halla agents not deployed; Klaros cannot control live-agent safety until Halla exposes safety-policy configuration.
4. Production restricted DB role not provisioned; hosting sleeps on Render Free; no payment/supplier/carrier/notification integrations; consent/legal review; real business data and verified knowledge; migrations 0065–0067 unstaged. (See `docs/PILOT_ACTIVATION.md`.)
5. One flaky/time-sensitive existing test (§2).
6. Order lookup for Halla: not available (§11).
7. Pre-existing: the Halla receiver stores a conversation `summary` in the `halla.interaction.completed` event payload; `client_ip` trusts the first `X-Forwarded-For` entry, so a caller who sets that header can vary their limiter key — a limiter-evasion weakness for an unauthenticated route (the signature, not the limiter, remains the security boundary). Neither was changed here.

## 15. Classification

| Item | Label |
|---|---|
| Klaros RLS isolation | **REAL / PASSED** |
| Halla database RLS (`voice_tenants` etc.) | **BLOCKED** (Halla repo; not in scope, not testable here) |
| Webhook authentication | **REAL / PASSED** |
| Webhook tenant isolation | **REAL / PASSED** |
| Webhook idempotency | **REAL / PASSED** |
| Historical 429 root cause | **NOT TESTED / unproven** (application ruled out as a plain-text source; edge not identified) |
| Medical Tourism integration (Klaros side) | **REAL / PASSED** |
| Dropshipping integration (Klaros side) | **REAL / PASSED** |
| Order lookup for Halla | **NOT AVAILABLE** |
| Live Halla model behaviour | **NOT TESTED** |
| Live production delivery | **NOT TESTED** (no production traffic generated) |
| Deployment readiness | **BLOCKED** |

## 16. Exact next action

1. Halla team: fix migration 011 (remove PUBLIC `USING (true)`; replace the mutually referencing policies with a non-recursive tenant check), then re-run a real non-superuser test like §5 against Halla's schema.
2. Halla team: include `x-request-id` and `content-type` in the allow-listed response headers of the next delivery diagnostic; if the 429 lacks both, escalate to the Render/edge layer.
3. Owner decides whether a Halla-scoped read-only order credential should be built (§11).
4. After authorization: commit and stage the migrations; do not deploy until the blockers above are cleared.
