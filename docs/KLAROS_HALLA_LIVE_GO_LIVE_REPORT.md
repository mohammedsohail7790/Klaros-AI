# Klaros ↔ Halla — live go-live report

Status date: 2026-10-04. Classification: **REAL / PASSED**, **REAL / FAILED**, **BLOCKED**, **NOT TESTED**.
No secret appears in this report. Nothing was committed or pushed for this report.

## Verdict
**NOT READY for business pilot configuration.** Klaros is deployed, migrated and connected, but Halla is rate limiting Klaros (HTTP 429),
so authenticated Halla operations could not be validated. This is a Halla-side dependency, not a Klaros defect.

## What is proven in real production
| Test | Endpoint / event | Result | Evidence |
|---|---|---|---|
| Public API up | `GET https://klaros-backend.onrender.com/health` | 200 — REAL / PASSED | direct request |
| Ready, migrated | `GET /ready` | 200: database ok, migration ok (head `0064`), redis ok, credential encryption ok — REAL / PASSED | direct request |
| TLS | `klaros-backend.onrender.com:443` | valid certificate (Google Trust Services, expires 2026-12-20) — REAL / PASSED | `openssl s_client` |
| Deploy | Render `klaros-backend`, branch `deploy/klaros-halla` @ `4db3670` | Live — REAL / PASSED | Render dashboard |
| Webhook, unsigned | `POST /api/v1/webhooks/halla/<tenant>` | 401, no redirect — REAL / PASSED | direct request |
| Webhook, invalid signature | same, fresh timestamp, zeroed signature | 401 — REAL / PASSED | direct request |
| Webhook, unknown tenant | same, other UUID | 404 — REAL / PASSED | direct request |
| Webhook, GET | `GET` on the webhook path | 405 — REAL / PASSED | direct request |
| Webhook, trailing slash | `POST …/<tenant>/` | 307 — URL must be registered WITHOUT trailing slash — REAL / PASSED | direct request |
| Tenant connected | `halla_connect.sh` reported `CONNECTED` | REAL / PASSED (reported by the operator's run; health succeeded at that moment) | operator output |

Klaros tenant: `4f5f6d5f-0ab0-4fbb-b8d7-2595277d0351` · company slug `medical-tourism-2` · Halla tenant `f90e10ca-e975-4bf6-bc8d-97d7318cd9da`.
Webhook URL: `https://klaros-backend.onrender.com/api/v1/webhooks/halla/4f5f6d5f-0ab0-4fbb-b8d7-2595277d0351`.

## BLOCKED
| Test | Why |
|---|---|
| Health re-check | `POST /api/v1/business-builder/workforce/halla/health` → Klaros 200, body `status: ERROR`, `message: "Halla is rate limiting Klaros"` (Halla answered 429). Timestamps: earlier session, then `2026-10-04T08:10:15Z` (latency 3179 ms). Klaros does not forward Halla's `Retry-After` header or body, so neither is available. |
| Agents list | Klaros `GET /workforce/halla/agents` → 502 earlier, same cause. Not re-run after the 429 (stop rule). |
| Synthetic lead create / update | Requires Halla to accept calls. Not attempted. |
| Signed `lead.created` / `lead.updated` from Halla | Requires the synthetic lead. Not attempted. |

## NOT TESTED
- Stale timestamp, modified body, replay of a valid event: need the webhook signing secret, which is not available to the tool session. Not classified as pass.
- Workforce GET/PUT edit and restore: Klaros has no route that reads Halla's workforce config, so an edit cannot be restored. Not done to avoid overwriting live Halla configuration.
- Lead qualification, `call.completed`, escalation, appointments, outbound call: no safe real event exists; no outbound call was made.

## Halla-side dependency
Halla must say what rate limit applies to the `klaros-live-mac` key (and/or the Render egress address) and when the limit clears.
No key was regenerated, no Halla limit or code was touched.

## Known gap (Klaros, not fixed — no code changes in this task)
`halla_client.py` maps any 429 to a generic message and drops `Retry-After`. Surfacing it would let the UI and operators know when to retry.

## Other state
- No outbound call was made. No real customer data was used. No Halla repo or infrastructure was modified.
- The restricted database role `klaros_app` was not provisioned (needs secrets); the app connects as the owner role, as before this work.
- Neon backup branch `pre-halla-0039-backup` exists (auto-delete: never).
- Not committed: `backend/scripts/golive/*.sh` and this report.

## Next action
Get Halla's answer on the rate limit, wait until it clears, then run ONE health request, ONE agents request, create and update ONE synthetic lead, and read the Render logs for the signed events.
