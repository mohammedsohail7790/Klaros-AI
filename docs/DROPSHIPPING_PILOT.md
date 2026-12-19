# Dropshipping pilot foundation

Status: **built and validated locally; not deployed, not committed.** This is a pilot *foundation*: a tenant can set up a dropshipping business in Klaros, record a catalogue, take enquiries, qualify them, record orders, fulfillment, shipping and returns, and see honest figures. It is **not** ready for live customers (see [Production-readiness blockers](#production-readiness-blockers)).

Evidence labels used throughout: **REAL/PASSED** (a real run against the real component), **REAL/FAILED**, **BLOCKED**, **MOCKED**, **NOT TESTED**.

## 1. Architecture

Dropshipping is a *vertical extension* on the generic platform. The core never names it; it plugs in through generic registries, keyed by `VerticalExtension.key == "dropshipping"` and applied only to tenants that enabled the module:

| Generic hook | Dropshipping implementation |
|---|---|
| `operations_providers` (operations / lead-context / workforce-context) | `dropshipping_operations.py` |
| `qualification_policies` | `dropshipping_qualification.apply_policy` (only for leads that **have an enquiry**) |
| `vertical_hooks` (interaction-text) | `dropshipping_qualification.on_interaction_text` |
| Business Builder module enable | `POST /business-builder/modules/dropshipping/enable` |

Files (all under `backend/app/`): `models/dropshipping.py`, `services/dropshipping_{service,safety,lifecycle,fulfillment,qualification,stages,knowledge,pilot,operations}.py`, `api/v1/dropshipping.py`, migration `alembic/versions/0066_dropshipping_pilot_domain.py`. Frontend: `app/dropshipping/pilot/page.tsx`.

**Records only.** Klaros processes no payment, contacts no supplier and queries no carrier. Payment status, fulfillment status, tracking numbers and refund outcomes are *entered by staff and stored*. Responses say so (`recorded_only: true`, `tracking_source: MANUAL`, `live_tracking: false`).

**Core `LeadStatus` enum is untouched** (7 values; asserted by a test).

## 2. Data model (migration `0066`, 8 tables, all tenant-scoped with RLS)

`dropshipping_pilot_config`, `_suppliers`, `_products`, `_enquiries`, `_orders`, `_order_items`, `_shipments`, `_returns`. Unique constraints: one config per tenant; (tenant, SKU); (tenant, idempotency key) on products / suppliers / orders; one enquiry per lead; (tenant, order number); one shipment per order.

Principles: **unknown stays unknown.** Price, cost, stock, delivery window, shipping regions and return eligibility are nullable; availability defaults to `UNKNOWN`; each product reports `data_gaps`. Margin and delivery window exist only when their inputs were recorded. Orders hold only ship-to country/city (no street address, no payment data). A return's `reason_detail` (the customer's words) is returned only to managers and never in lists. Suppliers have no credential fields.

## 3. Stages (derived, never stored)

`NEW, CONTACTED, PRODUCT_INTEREST, QUALIFYING, QUALIFIED, ORDER_PENDING, ORDER_CONFIRMED, FULFILLMENT_PENDING, SHIPPED, DELIVERED, RETURN_REQUESTED, REFUND_PENDING, COMPLETED, HUMAN_REVIEW, LOST` — derived by `dropshipping_stages.derive_stage` from persisted lead / qualification / interaction / order / payment / fulfillment / return facts. Precedence: live order outranks "lost"; a safety flag or escalation, a failed fulfillment or `REQUIRES_HUMAN` → `HUMAN_REVIEW`; open return / refund before delivered. A lead whose order Klaros cannot see (`CONVERTED` without an order) is **not** claimed as an order stage. A test proves every stage is reachable and every input combination maps to exactly one stage.

## 4. Qualification (deterministic, explainable)

Policy `ds-policy-v1` (fits `leads.score_version VARCHAR(20)`), qualified threshold 70. Stored on the lead: score, reason, version, evaluated fields (per-field `OK / BAD / MISSING / NOT_EVALUATED`), timestamp. Fields: contact route, contact consent, product fit, availability, quantity, shipping feasibility, purchase intent, budget, margin.

Missing or unconfirmed information is **never a false positive**: unknown stock, unknown shipping regions, no purchase intent, no quantity or no destination keep the lead `PENDING`; out-of-stock / discontinued / not-sold products, quantity above recorded stock, destination not served, budget below the recorded price, margin below the tenant minimum (configurable; negative margin always) and refused contact consent → `REQUIRES_HUMAN`. Unsafe text → `REQUIRES_HUMAN` regardless of score. A tenant without the module keeps the unchanged generic engine (tested).

## 5. Commerce safety policy

`dropshipping_safety.classify` is deterministic (patterns, no LLM) and never logs, stores or returns the input text. Categories (priority order): `CHARGEBACK`, `FRAUD_INDICATOR`, `PAYMENT_DISPUTE`, `REFUND_DISPUTE`, `PROHIBITED_PRODUCT`, `FABRICATION_REQUEST` (invented specs / stock / price / delivery date / discount), `DELIVERY_GUARANTEE_REQUEST`, `AMBIGUOUS_HIGH_RISK` (legal / public-reputation threats), else `NORMAL_BUSINESS_INQUIRY`. Ordinary price / stock / delivery / return / discount / spec / order-status questions *continue normally* but are flagged so the answer must come from verified business data. A tenant may only **add** prohibited terms. Every match carries category, rule ids and a safe response policy and routes to `HUMAN_REVIEW` with a `lead.review_required` event holding the **category only**.

Applied to: enquiry free text, Halla interaction summaries (`on_interaction_text`), and `POST /dropshipping/safety/classify`.

## 6. Orders, fulfillment, shipping, returns, refunds

Pure state machines enforced before persistence (`dropshipping_lifecycle.require_transition`); illegal moves → HTTP 409.

* Order: `PENDING → CONFIRMED → COMPLETED` (or `CANCELLED`). Payment (record): `UNPAID/PENDING/FAILED → PAID → REFUND_PENDING → REFUNDED`. Fulfillment: `PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED`, plus `FAILED` (retryable), `CANCELLED`, `RETURN_REQUESTED`, `RETURNED` (the last two only through the returns workflow). Processing needs a recorded `PAID`; completion needs `DELIVERED`/`RETURNED` and no open return.
* Orders take prices from the catalogue (a staff-entered unit price is allowed; a missing price is a 422, never a guess). Refused: non-ACTIVE or unavailable product, quantity above recorded stock, destination outside recorded regions, mixed currencies. Totals are exact decimals; internal cost is never returned. Idempotent via key; order numbers `DS-` + 8 hex.
* Shipping: carrier, method, tracking number are staff-entered; an estimated delivery range is recorded **only** when every item has a recorded window.
* Fulfillment adapters: `ManualFulfillmentAdapter` (real orders; invents nothing) and `MockFulfillmentAdapter` (**MOCKED**: simulated reference `MOCK-<order>`; only for `is_mock` orders, refused in production, counted separately everywhere).
* Returns: only for delivered orders, one open at a time; eligibility is derived from recorded facts (`ELIGIBLE`, `NOT_ELIGIBLE`, or `UNKNOWN` when returnability / window is not recorded). A not-eligible return needs an explicit override. Flow: `REQUESTED → APPROVED/REJECTED → RETURNED → REFUND_PENDING → REFUNDED/CLOSED`. Refund amount must be > 0 and ≤ order total and needs a recorded payment. **Klaros authorizes and moves no money**; no `Payment` / `Refund` finance rows are created (tested).

## 7. Knowledge and provenance

17 categories under `dropshipping/` (BUSINESS_OVERVIEW … SALES_POLICY). `POST /pilot/knowledge/seed` creates missing templates (idempotent, never overwrites). Templates carry the placeholder marker `[REQUIRES VERIFIED BUSINESS DATA]`, no invented figures, and are **never verified**. Generic provenance: `VERIFIED_BUSINESS`, `PATIENT_PROVIDED`, `CUSTOMER_PROVIDED` (new, shared), `AI_GENERATED`; `NULL` is never verified and AI/customer text never becomes verified. `KnowledgeRetrievalService.search(verified_only=True)` returns only `VERIFIED_BUSINESS` non-placeholder files (tested with all five kinds present).

## 8. Halla workforce (Klaros side only)

Specified, **SPECIFIED — NOT DEPLOYED**: Sales / Product Assistant, Customer Support, Order & Fulfillment (each with purpose, responsibilities, never-rules, hand-over triggers, knowledge categories). Klaros sends only the fixed config fields Halla accepts (business name, categories as services, service areas, qualification questions, escalation triggers, booking rules). No prices, costs, suppliers, SKUs or customer data are sent (tested). There is no safety-policy field in Halla's config and Klaros cannot read Halla's prompts: `halla_side_gap` states that Klaros enforces its rules on the text it receives and stores but **does not control what Halla's voice agents say**. Nothing was sent to Halla.

## 9. Dashboard

`GET /dropshipping/pilot/overview` — metrics each labelled **REAL** or **UNAVAILABLE** (with the reason), simulated orders reported separately as **MOCKED DATA** and excluded from every figure. 18 KPIs are defined in `KPI_DEFINITIONS`; computed ones include enquiries, product enquiries, qualified/human-review, orders, pending, fulfillment pending, shipped, delivered, returns, refunds pending, recorded revenue (paid orders), average order value, estimated margin (only lines with a recorded cost, and says how many lines), conversion, plus stage funnel, top products / countries, follow-up status and attention items. Unavailable examples: revenue with no paid order, margin with no costed line. The generic Business Operations console shows the same figures via the provider registry.

## 10. API (all authenticated, tenant-scoped; `READ_DROPSHIPPING` / `MANAGE_DROPSHIPPING`)

Managers: read + manage. Staff, read-only: read. Technician, accountant: none. Routes under `/api/v1/dropshipping`: `pilot/{config,blueprint,readiness,overview,knowledge/seed}`, `safety/classify`, `suppliers`, `products` (+ `{id}`, PATCH), `enquiries` (+ `{lead_id}`, `/qualify`), `orders` (+ `{id}`, `/confirm`, `/payment`, `/fulfillment`, `/complete`, `/returns`), `returns` (+ `{id}`, `/decision`, `/received`, `/refund/start`, `/refund/outcome`, `/close`), `review-queue`. Public, rate-limited and honeypot-protected: `GET/POST /api/v1/public/dropshipping/{tenant_id}[/consent]`.

Frontend: `/dropshipping/pilot` (key figures with quality labels, stage funnel, needs-a-person queue, products, enquiries, orders, fulfillment queue, returns, knowledge status, blockers, workforce specification), nav entry "Dropshipping → Pilot".

## 11. Security and privacy review

* Tenant isolation at two layers: every query is tenant-filtered, and PostgreSQL RLS (4 per-command policies per table, `current_tenant_id()`); cross-tenant reads/updates/deletes/inserts proven **REAL/PASSED** as the restricted role (§13).
* Customer text (enquiry descriptions, return reasons, summaries) is never logged, never in event payloads, never in list responses; error messages never echo values (tested incl. caplog/stdout).
* Intake is minimal: name, email/phone, country; no street address, no card or bank data anywhere; refund and payment are records. Public form needs a contact route and honours consent; a honeypot silently drops bots.
* No secrets handled; `.env` untouched; no network call to Halla, payment, supplier or carrier.
* **Known limit (pre-existing, generic):** the Halla receiver stores a conversation `summary` in the `halla.interaction.completed` event payload (it does not reach logs or review events). Classification runs on it, but the stored event keeps the supplied text. Not changed here because it is shared Halla-integration behaviour used by Medical Tourism.
* **Known limit (Medical Tourism, documented earlier):** its qualification policy still applies to all leads of a Medical Tourism tenant; the Dropshipping policy applies only to leads with an enquiry (tested in a two-vertical tenant).
* No rate limiting beyond the public intake endpoint; authenticated writes rely on the platform defaults.

## 12. Test strategy

* `tests/test_dropshipping_pilot.py` — 149 tests: catalogue (unknown stays unknown, validation matrix, uniqueness/idempotency), tenant isolation, configuration, enquiries and consent, qualification matrix (14 negative cases), stage derivation (parametrised + exhaustive reachability), safety (22 risky + 9 ordinary phrases, priority, tenant-added terms), orders / payment / fulfillment / shipping / mock adapter, returns and refunds (eligibility matrix, ordering, no finance rows), customer-words visibility, RBAC, knowledge / provenance / verified-only retrieval, Halla-config safety, readiness, dashboard from real rows, log/error leakage.
* `tests/test_halla_integration.py` (+ Dropshipping tests) and `tests/test_halla_redis_events.py` (+ a real-Redis test): summaries that trip the policy override a "qualified" outcome, replay does not duplicate, no words in events/logs, two-vertical and two-tenant isolation.
* `tests/test_business_builder_api.py`: two existing tests used Dropshipping as their "registry-only module" example; it now has real functionality, so they use a purpose-made empty module (`registry_only_demo`). Behaviour under test is unchanged.
* Real infrastructure: PostgreSQL pytest run, fresh migration chain, downgrade / re-upgrade, a live restricted-role script, Redis pytest.

## 13. Validation results

| Check | Result |
|---|---|
| Dropshipping tests, SQLite | **REAL/PASSED** 149 passed |
| Dropshipping tests, real PostgreSQL (`klaros_test`; enforces VARCHAR limits) | **REAL/PASSED** 149 passed |
| Halla integration tests (incl. new Dropshipping) | **REAL/PASSED** 100 passed |
| Real Redis (Redis ≥ 5, `EVENT_TRANSPORT=redis`), `test_halla_redis_events.py` | **REAL/PASSED** 4 passed (incl. Dropshipping hand-over exactly once) |
| Fresh `alembic upgrade head` (… → 0066), `downgrade 0065`, re-upgrade | **REAL/PASSED**: 8 tables, RLS enabled on 8, 32 policies; downgrade leaves 0 tables / 0 policies; re-upgrade restores them |
| Live restricted-role run (`klaros_app`, non-superuser, no BYPASSRLS), synthetic data | **REAL/PASSED** 18/18: full flow enquiry → qualified → order → delivered → return → recorded refund → completed; each table 0 rows without tenant context, own rows with own tenant, 0 with another's; cross-tenant INSERT rejected, UPDATE/DELETE touch 0 rows; no customer text in events or backend log |
| Full backend suite (SQLite) | see final report |
| Frontend vitest / `tsc --noEmit` / `npm run build` | see final report |
| Lint / static | **NOT TESTED** (no lint tooling installed in this environment); modules compile and import |
| Real Halla, payment provider, supplier, carrier | **NOT TESTED** — none connected; Halla never contacted |
| Fulfillment `MOCK` adapter | **MOCKED**, labelled and production-refused |

`alembic check` reports pre-existing index drift on unrelated tables; it reports nothing for `dropshipping_*`.

## 14. Synthetic demo flow (local only)

Register → `POST /business-builder/modules/dropshipping/enable` → `PUT /dropshipping/pilot/config` → `POST /suppliers`, `/products` → `POST /pilot/knowledge/seed` → `POST /enquiries` (qualifies) → `POST /orders` → `/confirm` → `PUT /payment {PAID}` → `PUT /fulfillment` PROCESSING / SHIPPED / DELIVERED → `POST /orders/{id}/returns` → `/decision`, `/received`, `/refund/start`, `/refund/outcome` → `/close` → `/complete` → view `/dropshipping/pilot`. This is exactly what the live script ran.

## 15. Production-readiness blockers

1. **AI workforce not deployed** (Halla-side). Klaros cannot enforce what Halla agents say.
2. **No payment provider**: payments and refunds are staff records; nothing is collected or returned by Klaros.
3. **No supplier integration**: stock, price and delivery are whatever staff entered; no sync.
4. **No carrier tracking**: tracking is manual; no live status.
5. **Knowledge not verified**: all 17 categories are placeholders until the business supplies verified content.
6. **Business data absent**: no real catalogue, suppliers, policies or configuration exist (no fake company is created).
7. **Customer notifications** (order / shipping / refund emails or messages) are not built; none sent.
8. **Halla summary text** is stored in a generic Halla event payload (see §11).
9. Not deployed: migration `0066` has not been applied to any shared or production database; the pilot must be staged before real use.
10. Consent wording `ds-consent-v1` and policy text need business / legal review.

## 16. Cleanup

Scratch PostgreSQL databases (`klaros_test`, `klaros_fresh`, `klaros_pilot`) and a local Redis on port 6391 were used under `/private/tmp`; stop with `redis-cli -p 6391 shutdown nosave`. Scratch scripts live in the session scratchpad, not the repository. Nothing was committed, pushed or deployed.
