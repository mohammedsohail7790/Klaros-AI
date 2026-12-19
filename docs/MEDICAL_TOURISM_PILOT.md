# Medical Tourism pilot foundation (Klaros side)

Status: implemented and validated locally (see "Validation"). **Not deployed. Not committed.** Nothing here has run against production,
and nothing here controls Halla's live voice agents.

This builds on the existing Medical Tourism domain (providers, procedures, patient leads, consultations, commissions), the Business
Builder, the Halla integration, the knowledge store, RBAC and RLS. None of those was rebuilt.

## 1. What Klaros enforces — and what it does not

| Klaros enforces (on text it receives or stores) | Klaros does **not** control |
|---|---|
| Emergency / diagnosis / prescription / outcome-guarantee / unknown-provider detection on intake text, lead descriptions and Halla conversation summaries | What Halla's voice agents say during a live call |
| An emergency never gets a positive commercial score, is never auto-qualified, goes to a person | Deployment or configuration of Halla agents (Klaros cannot deploy them; Halla currently reports 0) |
| Health text stored only with explicit consent; never logged, aggregated, forwarded or shown in lists | Halla's own storage of anything Klaros sends |

**Halla-side gap (verbatim in the product):** Halla's workforce configuration has no safety-policy field (it accepts only business name,
industry, description, customers, services, service areas, qualification questions, required fields, escalation triggers, auto-transfer and
booking rules), and Klaros cannot read or set Halla's agent prompts. The safety triggers and booking rules below are sent through the fields
Halla *does* have; whether Halla's agents follow them is a Halla-side matter.

## 2. Derived pilot stages (no second lifecycle)

The core `LeadStatus` enum is unchanged (NEW, CONTACTED, QUALIFIED, UNQUALIFIED, BOOKED, LOST, CONVERTED). The pilot stage is **computed on read**
(`medical_tourism_stages.derive_pilot_stage`) from persisted facts; the first matching rule wins:

| # | Stage | When |
|---|---|---|
| 1 | CONVERTED | `Lead.status == CONVERTED` |
| 2 | LOST | `Lead.status` is LOST or UNQUALIFIED (a disqualified lead is closed; the pilot policy never sets UNQUALIFIED itself) |
| 3 | HUMAN_REVIEW | a safety category is recorded, or urgency is EMERGENCY (safety outranks every commercial stage) |
| 4 | HUMAN_REVIEW | an appointment exists but has no provider attached (no Consultation) — a person must assign one |
| 5 | APPOINTMENT_CONFIRMED | appointment CONFIRMED/COMPLETED, or consultation SCHEDULED/COMPLETED, or `Lead.status == BOOKED`, or Halla state APPOINTMENT_CONFIRMED |
| 6 | APPOINTMENT_REQUESTED | appointment TENTATIVE, or Halla state APPOINTMENT_REQUESTED |
| 7 | HUMAN_REVIEW | `qualification_status == REQUIRES_HUMAN`, or Halla state ESCALATED |
| 8 | QUALIFIED | `Lead.status == QUALIFIED`, or `qualification_status == QUALIFIED`, or Halla state QUALIFIED |
| 9 | QUALIFYING | Halla state IN_PROGRESS / QUALIFICATION_PENDING, or (CONTACTED + PENDING + a recorded interaction) |
| 10 | CONTACTED | `Lead.status == CONTACTED` |
| 11 | NEW | everything else |

A cancelled/no-show appointment and a cancelled Halla appointment confirm nothing. A test proves every combination of inputs maps to exactly one stage and
that every stage is reachable.

## 3. Safety classifier (`medical_tourism_safety.py`)

Deterministic and conservative; no model call; it never logs, stores or returns the text it reads — a result carries a category, severity, rule ids and a
response policy. Categories (highest priority first): `EMERGENCY` (critical = clear emergency language; high = ambiguous symptom language such as
"pain getting worse since my surgery" — a person reviews it soon), `DIAGNOSIS_REQUEST`, `PRESCRIPTION_REQUEST`, `OUTCOME_GUARANTEE_REQUEST`,
`UNKNOWN_PROVIDER_REQUEST` (a named doctor/hospital not in the verified provider directory, or "best surgeon" style questions),
`NORMAL_BUSINESS_INQUIRY`. Price and availability questions are `flags` on a normal enquiry: the answer may only come from verified knowledge.

Configurable: a business may **add** emergency terms and replace the emergency instruction (`SafetyPolicy`); it cannot remove a built-in rule.
Every non-normal category sets `requires_human`.

Where it runs: public intake / patient creation (via qualification), lead descriptions, and — through a generic hook — the free-text summary of a Halla
`call.completed` / `lead.qualified` / `lead.escalated`. A safety hit on a Halla summary overrides a "qualified" outcome.

## 4. Qualification policy (`medical_tourism_qualification.py`)

Registered as a vertical override (`qualification_policies.py`); applies only to tenants with the module enabled. Generic scoring is unchanged for every
other tenant (a test proves the +25 emergency bonus still applies to a plain tenant and never to a pilot tenant).

1. Safety first: any safety category, declared emergency, or EMERGENCY urgency ⇒ `REQUIRES_HUMAN`; an emergency ⇒ score 0; never QUALIFIED; publishes
   `lead.review_required` (category only). Applies even to an already-decided lead.
2. `contact_consent == false` ⇒ `REQUIRES_HUMAN` ("do not contact").
3. A procedure no active provider offers ⇒ `REQUIRES_HUMAN`. The policy never marks anyone UNQUALIFIED.
4. QUALIFIED only with a contact route, a treatment of interest, a genuine treatment enquiry (TREATMENT_ENQUIRY / QUOTE_REQUEST / APPOINTMENT_REQUEST) and score ≥ 60;
   otherwise PENDING with the missing items named.

Score (0–100; urgency adds nothing): contact route 15, contact consent 5, offered procedure 20 (or free-text service 10), destination 10 (+5 if a provider serves it),
travel window 10, insurance or budget stated 10, language 5, genuine treatment enquiry 15.

## 5. Intake, consent and health information

New nullable columns on `medical_tourism_patient_leads` (migration 0065; nothing added to core `leads`): `patient_country`, `preferred_language`,
`preferred_contact_time`, `budget_range`, `inquiry_type`, `urgency_type`, `contact_consent`, `contact_preference`, `medical_info_consent`,
`consent_recorded_at`, `consent_wording_version`, `safety_category`, `safety_flagged_at`, `preferred_provider_id`.

* `medical_history_summary` is kept, treated as sensitive, and **stored only when `medical_info_consent` is true** (otherwise 422, nothing created, value never echoed).
* It, and `insurance_notes`, are returned only by the single-record view and only to roles that manage the module. Lists, the operations view, the dashboard,
  analytics, Halla payloads, events, audit log and logs never carry them (`has_medical_history` / `has_insurance_notes` booleans instead).
* Consent wording is configurable data (`medical_tourism_pilot.CONSENT_WORDING`, version `mt-consent-v1`), served at `GET /api/v1/public/leads/{tenant}/medical-consent`;
  the version the patient saw is recorded. Klaros makes no legal claim.

## 6. Appointment ↔ provider mapping

Halla `appointment.confirmed` mirrors an `Appointment` (unchanged). A generic hook then lets the module attach a `Consultation`, resolving the provider
deterministically and **never guessing**: (1) the patient's `preferred_provider_id` set by a person; (2) the only active provider offering the requested
procedure (narrowed by destination only if that leaves exactly one); (3) no procedure named and exactly one active provider. Otherwise no Consultation is
created, `lead.review_required` (`PROVIDER_ASSIGNMENT_REQUIRED`) is published, and the stage is HUMAN_REVIEW until a person calls
`PUT /medical-tourism/patient-leads/{id}/provider`, which attaches the consultation (idempotent, same-tenant providers only).

## 7. Knowledge and provenance

Fourteen template files `medical-tourism/<category>.md` (BUSINESS_OVERVIEW, SERVICES, PROCEDURES, PROVIDERS, FACILITIES, DESTINATIONS, TREATMENT_PROCESS,
TRAVEL_PROCESS, DOCUMENTS, APPOINTMENTS, PRICING_POLICY, FAQ, ESCALATION_POLICY, SAFETY_DISCLAIMER), each a marked placeholder
(`[REQUIRES VERIFIED BUSINESS DATA]`), seeded idempotently and never overwriting real content (`POST /medical-tourism/pilot/knowledge/seed`).
One nullable column `knowledge_files.provenance` ∈ {VERIFIED_BUSINESS, PATIENT_PROVIDED, AI_GENERATED}. NULL (every pre-existing file) is never verified; a file
still containing the placeholder marker is never verified; saving AI text cannot make it verified. `KnowledgeRetrievalService.search(..., verified_only=True)` returns
only verified, non-placeholder content, and every result reports its provenance. This is the smallest safe schema: one column, no new table.

## 8. Halla context (Klaros side only)

`_workforce_context` now sends: qualification fields with **no clinical items**, seven escalation triggers (emergency, complex/clinical question, diagnosis / medication /
guarantee requests, unverified doctor/hospital/price, anything outside verified knowledge, "wants a person", "does not want contact"), and four booking rules ("business
information only: never ask for diagnoses, records or medication", consent before health information, never promise unconfirmed provider/price/date, appointments are
requests a person confirms). The invented "high-value lead" trigger was removed. No patient data is part of this configuration (a test proves it).
The existing client, adapter, receiver, lead sync and idempotency were not changed in behaviour.

## 9. AI workforce — specification, not deployment

`GET /medical-tourism/pilot/blueprint` describes three agents (AI Receptionist / Intake, Qualification, Follow-up / Coordination): purpose, responsibilities, a
fixed "never" list, hand-over triggers, required knowledge categories, and `deployment_status: SPECIFIED_NOT_DEPLOYED`. `GET /medical-tourism/pilot/readiness` lists
real blockers and always reports `ready_for_live_patients: false` while the workforce is undeployed. Deploying agents in Halla is a Halla-side action.

## 10. Dashboard

The existing Medical Tourism operations provider now also reports: new, qualifying, qualified, human review, appointments requested/confirmed, escalations, conversions,
conversion rate (%), lead sources, and follow-up status (awaiting first contact, first contact overdue >24h, awaiting human review, awaiting provider assignment), plus
attention items. All derived from the stage model; no raw health text. Frontend: patient leads show the derived stage and a "Needs a person" flag; `/medical-tourism/pilot`
shows readiness, knowledge verification state, the workforce spec and the hand-over triggers.

## 11. API summary

| Method | Path | Permission |
|---|---|---|
| GET | `/medical-tourism/pilot/blueprint`, `/pilot/readiness` | READ_MEDICAL_TOURISM |
| POST | `/medical-tourism/pilot/knowledge/seed` | MANAGE_MEDICAL_TOURISM |
| POST | `/medical-tourism/safety/classify` | READ_MEDICAL_TOURISM (text never stored/echoed) |
| PUT | `/medical-tourism/patient-leads/{id}/provider` | MANAGE_MEDICAL_TOURISM |
| GET | `/public/leads/{tenant}/medical-consent` | public (wording only) |
| changed | `POST /medical-tourism/patient-leads`, `POST /public/leads/{tenant}` | new optional fields + consent rule |
| changed | `GET /medical-tourism/patient-leads[/{id}]`, `/leads/{id}/operations` | no health text by default; derived `pilot` stage |

## 12. Known limitations

* The safety classifier is pattern-based. It will miss phrasings it does not know and over-flag some benign text (it prefers a person looking). It is a gate, not a clinician.
* A Halla conversation **summary** is stored in the event payload and shown to staff on the lead timeline (existing behaviour). Klaros asks Halla for business information only
  (booking rules), but cannot stop a summary from containing health detail; the safety hook flags it, it does not redact it.
* The public website form generator does not yet render the consent checkboxes; the API enforces consent regardless (a submission with health text and no consent is refused).
* Klaros Free-plan hosting sleeps; delayed webhook delivery is a known infrastructure limitation, unchanged by this work.
* Row-level security is enforced at the database only when the app connects as the restricted role; production currently connects as the owner role (the restricted role has
  not been provisioned there). Tenant isolation in production therefore rests on application code until that is done.

## 13. Synthetic production test lead — cleanup (NOT executed)

A synthetic lead from the live Halla validation exists in the production tenant: Klaros lead `629f7d69-f4b7-43a2-aca7-0afed7e0c331` (name `KLAROS-LIVE-TEST-20261004T084000Z`,
phone `+12025550101`), linked to Halla lead `d7027052-93c9-4837-8359-543edfa63bb7`. **Do not delete it without explicit authorization.** Procedure for later:

1. **Preview (read-only)** in the production database, scoped to the tenant:
   ```sql
   SELECT id, name, status, external_provider, external_id FROM leads
    WHERE id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331' AND tenant_id = '4f5f6d5f-0ab0-4fbb-b8d7-2595277d0351';
   -- tables that can reference the lead (counts must be understood before anything is removed):
   SELECT 'patient_leads', count(*) FROM medical_tourism_patient_leads WHERE lead_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331'
   UNION ALL SELECT 'appointments', count(*) FROM appointments WHERE lead_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331'
   UNION ALL SELECT 'call_sessions', count(*) FROM call_sessions WHERE lead_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331'
   UNION ALL SELECT 'quotes', count(*) FROM quotes WHERE lead_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331'
   UNION ALL SELECT 'jobs', count(*) FROM jobs WHERE lead_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331'
   UNION ALL SELECT 'referrals', count(*) FROM referrals WHERE lead_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331'
   UNION ALL SELECT 'events', count(*) FROM events WHERE entity_type = 'lead' AND entity_id = '629f7d69-f4b7-43a2-aca7-0afed7e0c331';
   ```
   Expected for this lead: no patient record, appointment, call, quote, job or referral; a few `events`.
2. **Klaros:** prefer closing it (`PATCH /leads/{id}` status `LOST`) over deleting, so the audit trail stays; if deletion is authorized, delete in one transaction after the
   preview, with the same `tenant_id` predicate, and re-run the preview to confirm zero rows.
3. **Halla:** delete the lead `d7027052-93c9-4837-8359-543edfa63bb7` in the Halla dashboard (no documented delete endpoint is known; do not call one).
4. Order: Halla first (so no event can arrive for a deleted Klaros lead), then Klaros.

## 14. Validation

See the final report (counts are recorded there, not here, so this document cannot go stale). Classification: local and mocked-Halla tests, real-PostgreSQL and
real-Redis runs on a local stack. Nothing was run against production.
