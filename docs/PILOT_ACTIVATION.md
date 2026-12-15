# Pilot activation (Medical Tourism and Dropshipping)

Status: **built and validated locally; not deployed, not committed.** This layer prepares both existing pilots for real-business validation **without inventing any real business fact** and without touching production.

Evidence labels: **REAL/PASSED**, **REAL/FAILED**, **BLOCKED**, **MOCKED**, **NOT TESTED**.

> **Neither pilot is production-ready, and passing tests does not change that.** `PRODUCTION_READY` is computed, and is `BLOCKED` while any dimension is not READY or any blocker is open. Today several blockers are external (Halla, payment, supplier, carrier) and cannot be closed from inside Klaros.

## 1. What was added

| Area | Where |
|---|---|
| Generic readiness / adapter registry / demo seeding | `backend/app/services/pilot_activation.py` (names no vertical) |
| Medical Tourism adapter, demo, blocker matrix | `backend/app/services/medical_tourism_activation.py` |
| Dropshipping adapter, demo, blocker matrix | `backend/app/services/dropshipping_activation.py` |
| API | `backend/app/api/v1/pilots.py` → `/api/v1/pilots` |
| Table (generic, RLS) | `pilot_activations`, migration `0067` |
| Provenance `DEMO_SYNTHETIC` | `knowledge_provenance.py` (never verified) |
| Business Builder | `modules[].pilot` (status, six dimensions, business chain) on `/business-builder/overview` |
| Frontend | `/pilots` (Pilot control center), demo banners on both pilot pages |
| Local demo runner | `backend/scripts/pilots/pilot_demo.py` (refuses any non-localhost base URL) |
| Tests | `backend/tests/test_pilot_activation.py` (60), frontend `app/pilots/__tests__` |

Two shared, backward-compatible changes beyond the new layer: (a) `knowledge.set_file` (the generic edit path used by agents and the plain editor) now **clears `VERIFIED_BUSINESS`** when a verified file is edited — before, an edit silently kept the "verified" label on text nobody had attested (security finding, fixed, tested); (b) additive `demo_mode` field on the two existing pilot overview responses.

## 2. Readiness model

Six dimensions per pilot, each `READY | BLOCKED | NOT_READY | DEMO_ONLY` with `reasons[]` for everything not READY, built from granular `checks[]`:

| Dimension | READY only when |
|---|---|
| `ENGINEERING_READY` | the qualification policy and dashboard provider are registered, the deterministic safety probes route correctly (6 probes Medical Tourism / 11 Dropshipping, **executed at request time**), the workforce spec has 3 agents, lifecycle / adapters behave |
| `BUSINESS_DATA_READY` | the business configuration is complete and **not demo**, and **real (non-`[DEMO]`) catalogue/directory records** exist |
| `KNOWLEDGE_READY` | **every** category is `VERIFIED_BUSINESS` (demo and placeholder content never count) |
| `WORKFORCE_READY` | the agents are deployed **and** Klaros can control their safety — neither is true; the safety-control check is permanently `BLOCKED` |
| `INTEGRATION_READY` | Halla is connected **live**; Dropshipping also needs payment, supplier, carrier and notification integrations (none exist → `BLOCKED`) |
| `PRODUCTION_READY` | every other dimension is READY **and** no blocker is open. It is never inferred from tests. |

Demo data makes a dimension at most `DEMO_ONLY`. An unseeded environment, a module that is not enabled, or no registry row all report `NOT_READY` with a reason (never an error).

Test results are **not evaluated at runtime**: each report carries an `evidence` pointer to this document instead of a made-up "tests pass" flag.

## 3. The synthetic demos

`POST /api/v1/pilots/{key}/demo/seed` (manager; **refused in production**; idempotent — a second call returns `already_seeded`). It drives the vertical's **own HTTP API in-process as the signed-in user**, so every validation, qualification, safety classification and event of the real flow applies to the demo; nothing is written around them. The only direct service call is knowledge provenance, for which no API exists.

Everything is clearly marked: records are named `[DEMO] ...` (providers `DEMO_PROVIDER`, supplier `DEMO_SUPPLIER`), described `DEMO / SYNTHETIC — not a real business, record or claim.`, people are fictional (`example.com`, fictional `+1555 01xx` numbers), the tenant mode becomes `DEMO_SYNTHETIC`, and every screen that shows the data shows a demo banner.

**Medical Tourism** ("Klaros Medical Tourism Demo"): configuration (target patients, destinations AE/TR/TH, languages, service areas, contact rules), 4 `DEMO_PROVIDER`s (no practitioner names, no credentials), 4 procedures (no price, "pricing policy NOT VERIFIED"), provider mappings (no price), 14 knowledge categories, and 5 patients: normal enquiry → consent → **QUALIFIED** → appointment request (tentative) → a person chooses provider/time → consultation → completed → **CONVERTED**; incomplete enquiry → stays **NEW**; emergency language → **HUMAN_REVIEW** (EMERGENCY); diagnosis request → **HUMAN_REVIEW** (DIAGNOSIS_REQUEST); outcome guarantee + unknown provider → **HUMAN_REVIEW** (OUTCOME_GUARANTEE_REQUEST).

**Dropshipping** ("Klaros Dropshipping Demo"): configuration, 1 `DEMO_SUPPLIER` (no contact route, no credentials), 8 synthetic products (one with **no price/stock/regions** → shown as unknown, one out of stock), 17 knowledge categories, 4 enquiries (qualified → **QUALIFIED**; incomplete → **PRODUCT_INTEREST**; chargeback text → **HUMAN_REVIEW**; "invent a price" → **HUMAN_REVIEW**), and 4 orders — all **MOCKED** (`is_mock`, excluded from every REAL dashboard figure): one through confirm → payment *recorded* → processing → shipped → delivered → return → approved → received → refund *recorded* → closed → **COMPLETED**; one pending; one confirmed/unpaid; one paid and processing. No money moves; no provider, supplier or carrier is contacted (a test spies on the network and asserts zero external calls).

Run it against a local Klaros: `python -m scripts.pilots.pilot_demo --base http://127.0.0.1:8000`.

## 4. Knowledge and verification

Demo knowledge is stored with provenance **`DEMO_SYNTHETIC`**, carries the `[DEMO / SYNTHETIC — NOT VERIFIED BUSINESS DATA]` marker and **not** the placeholder marker. It is never `VERIFIED_BUSINESS`: ordinary retrieval can see it (labelled), **verified-only retrieval returns nothing** (tested for both verticals).

No API previously let a person mark knowledge verified. `PUT /api/v1/pilots/{key}/knowledge/{category}` with `attest_verified: true` is that act: manager only, content ≥ 40 characters, **refused** while the content still carries the placeholder or demo marker. Editing a verified file through the generic edit path clears the verification (see §1).

## 5. Business Builder

Each enabled module with a registered pilot carries `pilot: {status, mode, demo_label, dimensions, chain, route}` on `/business-builder/overview` (looked up by module key; no parallel builder).

* Medical Tourism chain: business → customers → services → destinations → procedures → providers → qualification → escalation → knowledge → workforce → KPIs
* Dropshipping chain: business → customers → products → suppliers → markets → fulfillment → shipping → returns → qualification → escalation → knowledge → workforce → KPIs

Each node carries a status and a detail; the workforce node always reads `SPECIFIED — NOT DEPLOYED`.

## 6. Halla boundary (unchanged; nothing sent)

Both workforces are **SPECIFIED — NOT DEPLOYED** (3 agents each; every agent has never-rules and hand-over triggers). The outbound configuration built from the demo tenants was checked: no medical history, customer data, e-mail/phone, payment data, supplier credentials, SKUs, costs, margins or tracking numbers. Halla was not contacted.

Spec-name finding: the requested Medical Tourism roles ("Reception / Patient Qualification", "Patient Coordinator", "Appointment / Follow-up") are covered by the three existing specified agents — *AI Receptionist / Intake*, *Qualification Agent*, *Follow-up / Coordination Agent* — but the names and the split are not 1:1 (there is no separate "Patient Coordinator" and "Appointment" agent). I did not rename them (renaming is a product decision and would break the existing contracts and tests). The Dropshipping agents match the requested names.

**Known limitation, still true:** Klaros cannot control what Halla's live agents say until Halla exposes safety-policy configuration.

## 7. Production blocker matrix

### Medical Tourism

| Blocker | Why | Owner | What is needed | Status |
|---|---|---|---|---|
| Real business data | No real configuration, providers or procedures (demo does not count) | Business owner / operations lead | Real configuration, real providers (with their agreement), real procedures | OPEN (computed; RESOLVED once real data exists) |
| Verified knowledge | Placeholder or DEMO content only; verified-only retrieval returns nothing | Business owner | Verify each of 14 categories | OPEN (computed) |
| Halla agents not deployed | Spec only | Halla team | Deploy and configure in Halla | BLOCKED_EXTERNAL |
| Halla live-agent safety | Klaros cannot control or read Halla's agent prompts | Halla team | Halla exposes safety-policy configuration | BLOCKED_EXTERNAL |
| Production restricted DB role | RLS only protects a non-owner, non-superuser role; production connects as an owner role | Klaros platform owner | Run `scripts/db/provision_app_role.py` on production | OPEN |
| Hosting | Render Free sleeps; webhooks can be missed | Klaros platform owner | Always-on plan | OPEN |
| Consent / legal review | `mt-consent-v1` is engineering text | Business owner / legal adviser | Review and replace wording, bump version | OPEN |
| Patient notifications | None built; nothing is sent | Klaros engineering | Build and approve a channel | OPEN |
| Migrations 0065–0067 | Validated locally only | Klaros platform owner | Stage, back up, migrate, verify | OPEN |

### Dropshipping

| Blocker | Why | Owner | What is needed | Status |
|---|---|---|---|---|
| Real business and catalogue data | No real configuration, products or suppliers (demo does not count) | Business owner | Real configuration, supplier, catalogue with confirmed prices/stock/windows | OPEN (computed) |
| Verified knowledge | Placeholder or DEMO content only | Business owner | Verify each of 17 categories | OPEN (computed) |
| Halla agents not deployed | Spec only | Halla team | Deploy and configure in Halla | BLOCKED_EXTERNAL |
| Halla live-agent safety | As above | Halla team | Safety-policy configuration in Halla | BLOCKED_EXTERNAL |
| No payment provider | Payments/refunds are staff records; no money can be collected or returned | Business owner / Klaros engineering | Choose, integrate, review chargeback handling | BLOCKED_EXTERNAL |
| No supplier integration | Stock/price/delivery are staff-entered; no sync; no supplier order | Business owner / Klaros engineering | Agree a supplier API and build it | BLOCKED_EXTERNAL |
| No carrier tracking | Tracking is typed in; no live tracking claim | Klaros engineering | Carrier tracking integration | BLOCKED_EXTERNAL |
| Customer notifications | None built | Klaros engineering | Build and approve a channel | OPEN |
| Consent / return / refund wording | `ds-consent-v1` is engineering text | Business owner / legal adviser | Review, replace, bump version | OPEN |
| Production restricted DB role | As above | Klaros platform owner | `provision_app_role.py` on production | OPEN |
| Hosting | As above | Klaros platform owner | Always-on plan | OPEN |
| Migrations 0066–0067 | Local only | Klaros platform owner | Stage, back up, migrate, verify | OPEN |

## 8. Security review

* Tenant isolation proven in the API (two tenants) and in the database **as the restricted role**: `pilot_activations` — 0 rows without tenant context, own rows with own tenant, cross-tenant insert rejected, update/delete touch 0 rows.
* No customer text in logs, review events (category only) or demo summaries (counts and categories only); demo emails are never in event payloads.
* No `VERIFIED_BUSINESS` knowledge exists anywhere in demo tenants; no provider credentials exist; the supplier has no contact route or credential field.
* Business configuration is strictly validated (unknown keys, over-long values, bad country codes all refused) and cannot carry secrets.
* The seeder is refused in production, requires the manage permission and the enabled module, and only calls the API of the app it runs in (as the caller, with the caller's token).
* Public intake endpoints are rate limited (429) and the honeypot silently drops bots (tested for both).
* RBAC: read-only and staff may read pilots and cannot seed, configure or verify; accountant has no access.
* No `.env` change, no secret read or printed, no network call to Halla, payment, supplier or carrier.
* Fixed: editing a verified knowledge file through the generic path no longer keeps the verified label.
* Open (pre-existing, generic): the Halla receiver stores a conversation `summary` in the `halla.interaction.completed` event payload (not in logs or review events).

## 9. Validation results

See the final report for exact counts. Summary classification:

| Check | Result |
|---|---|
| New pilot activation tests, SQLite | **REAL/PASSED** (60) |
| Pilot suites (activation, Dropshipping, Medical Tourism, Halla, Business Builder) on real PostgreSQL | see final report |
| Real Redis (`EVENT_TRANSPORT=redis`): Halla Redis + pilot activation tests | **REAL/PASSED** (64) |
| Fresh migration chain to 0067, `downgrade 0067→0066→0064` (undoes 0067, 0066 and 0065), re-upgrade; RLS + 36 policies on the 9 pilot tables | **REAL/PASSED** |
| Live restricted-role run: both demos via `pilot_demo.py` (16/16) and RLS/isolation/leak script (12/12) | **REAL/PASSED** |
| Full backend suite, frontend, `tsc`, build | see final report |
| Lint / static | **NOT TESTED** (no lint tooling installed) |
| Real Halla, payment provider, supplier, carrier, customers | **NOT TESTED** — none connected or contacted |
| Dropshipping fulfillment adapter / demo orders | **MOCKED**, labelled |

## 10. Exact next actions

1. Business owners: supply real configuration, providers/procedures (Medical Tourism) and supplier/catalogue (Dropshipping), then verify knowledge via the attestation endpoint.
2. Halla team: deploy the six agents from the specifications; expose safety-policy configuration.
3. Platform owner: provision the production restricted DB role, move to always-on hosting, stage migrations 0065–0067.
4. Engineering: payment, supplier, carrier and notification integrations (Dropshipping); notification channel (Medical Tourism).
5. Business/legal: review consent, disclaimer, return and refund wording.

## 11. Cleanup

Local scratch databases (`klaros_test`, `klaros_fresh`, `klaros_pilot`) and a local Redis on port 6391 were used; stop with `redis-cli -p 6391 shutdown nosave`. Demo tenants exist only in those scratch databases. Scratch scripts are in the session scratchpad, not the repository. Nothing was committed, pushed or deployed.
