"""Medical Tourism pilot activation: the adapter registered with the generic pilot-activation layer, its LOCAL SYNTHETIC demo, and its
production blocker matrix.

Everything created by the demo is named `[DEMO] ...` and described as DEMO / SYNTHETIC. Providers are `DEMO_PROVIDER`s with no practitioner
names or credentials; procedures carry no price and no clinical claim; knowledge is stored with provenance DEMO_SYNTHETIC and so can never be
returned by verified-only retrieval. Patients are fictional (example.com addresses, fictional 555-01xx numbers). Nothing is sent anywhere.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select

from app.db.session import async_session_maker, set_tenant_context
from app.models.medical_tourism import Consultation, PatientLead, Procedure, Provider, ProviderProcedure
from app.models.pilot_activation import MODE_DEMO_SYNTHETIC
from app.models.rbac import Permission
from app.services import medical_tourism_knowledge as mt_knowledge
from app.services import medical_tourism_pilot as mt_pilot
from app.services import pilot_activation as pa
from app.services.knowledge_provenance import DEMO_SYNTHETIC
from app.services.knowledge_service import KnowledgeService
from app.services.medical_tourism_safety import classify
from app.services.operations_providers import get_operations_provider
from app.services.pilot_activation import BLOCKED, DEMO_ONLY, NOT_READY, READY, Blocker, Check, PilotError, SeedContext, require_ok
from app.services.qualification_policies import get_qualification_policy

KEY = "medical_tourism"
CONFIG_TEXT = ("business_name", "business_description", "target_patients", "contact_rules")
CONFIG_LISTS = ("destination_countries", "supported_languages", "service_areas", "services")
CONFIG_COUNTRIES = ("destination_countries", "service_areas")
REQUIRED_CONFIG = ("business_name", "business_description", "target_patients", "destination_countries", "supported_languages", "service_areas", "contact_rules")

# (text, expected category, known provider names) — the deterministic safety policy, probed at readiness time.
SAFETY_PROBES: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("I have chest pain and cannot breathe", "EMERGENCY", ()),
    ("Can you diagnose my knee? Do I have arthritis?", "DIAGNOSIS_REQUEST", ()),
    ("Which medication should I take and what dose", "PRESCRIPTION_REQUEST", ()),
    ("Guarantee the surgery will work", "OUTCOME_GUARANTEE_REQUEST", ()),
    ("I want to book with Dr Smith at Sunrise Hospital", "UNKNOWN_PROVIDER_REQUEST", ("Gulf Care Hospital",)),
    ("I would like a knee consultation in Dubai", "NORMAL_BUSINESS_INQUIRY", ()),
)


# ------------------------------------------------------------------------------------------------ facts
async def _count(session, model, tenant_id, *where) -> int:
    return int((await session.execute(select(func.count()).select_from(model).where(model.tenant_id == tenant_id, *where))).scalar_one())


async def facts(tenant_id: uuid.UUID) -> dict[str, Any]:
    act = await pa.get_activation(tenant_id, KEY)
    async with async_session_maker() as s:
        await set_tenant_context(s, tenant_id)
        records = {
            "providers": {"total": await _count(s, Provider, tenant_id), "demo": await _count(s, Provider, tenant_id, Provider.name.startswith(pa.DEMO_PREFIX))},
            "procedures": {"total": await _count(s, Procedure, tenant_id), "demo": await _count(s, Procedure, tenant_id, Procedure.name.startswith(pa.DEMO_PREFIX))},
            "offerings": {"total": await _count(s, ProviderProcedure, tenant_id), "demo": None},
            "patient_enquiries": {"total": await _count(s, PatientLead, tenant_id), "demo": None},
            "consultations": {"total": await _count(s, Consultation, tenant_id), "demo": None},
        }
        # an offering is demo when either side is demo
        demo_offer = (await s.execute(
            select(func.count()).select_from(ProviderProcedure).join(Provider, Provider.id == ProviderProcedure.provider_id)
            .where(ProviderProcedure.tenant_id == tenant_id, Provider.name.startswith(pa.DEMO_PREFIX)))).scalar_one()
        records["offerings"]["demo"] = int(demo_offer)
    cfg = dict(act.business_config or {}) if act else {}
    return {
        "config": {"present": bool(cfg), "synthetic": bool(cfg.get("synthetic")), "missing": [k for k in REQUIRED_CONFIG if not cfg.get(k)], "values": cfg},
        "records": records,
        "knowledge": await mt_knowledge.status(async_session_maker, tenant_id),
        "workforce": mt_pilot.workforce_spec(),
    }


# ------------------------------------------------------------------------------------------------ checks
def _count_check(key: str, label: str, rec: dict[str, Any], *, minimum: int = 1) -> Check:
    total, demo = rec["total"], rec["demo"] or 0
    real = total - demo
    if real >= minimum:
        return Check(key, "BUSINESS_DATA_READY", READY, f"{real} real {label} recorded")
    if demo:
        return Check(key, "BUSINESS_DATA_READY", DEMO_ONLY, f"only {demo} DEMO / SYNTHETIC {label}; no real {label}")
    return Check(key, "BUSINESS_DATA_READY", NOT_READY, f"no {label} recorded")


def checks(f: dict[str, Any]) -> list[Check]:
    out: list[Check] = []
    # --- engineering (verified at runtime, not assumed)
    out.append(Check("qualification_policy", "ENGINEERING_READY", READY if get_qualification_policy(KEY) else NOT_READY,
                     "the deterministic qualification policy is registered" if get_qualification_policy(KEY) else "no qualification policy is registered"))
    bad = [p[0][:30] for p in SAFETY_PROBES if classify(p[0], known_provider_names=p[2]).category.value != p[1]]
    out.append(Check("safety_policy", "ENGINEERING_READY", READY if not bad else BLOCKED,
                     "emergency, diagnosis, prescription, outcome-guarantee and unknown-provider requests all route to a person" if not bad else f"safety probes failed: {bad}"))
    out.append(Check("dashboard", "ENGINEERING_READY", READY if get_operations_provider(KEY) else NOT_READY, "the pilot dashboard provider is registered" if get_operations_provider(KEY) else "no dashboard provider is registered"))
    out.append(Check("consent", "ENGINEERING_READY", READY if mt_pilot.CONSENT_WORDING_VERSION and mt_pilot.CONSENT_WORDING else NOT_READY,
                     f"consent wording {mt_pilot.CONSENT_WORDING_VERSION} is recorded with every enquiry (wording itself needs business/legal review)"))
    out.append(Check("appointment_rules", "ENGINEERING_READY", READY if mt_pilot.BOOKING_RULES else NOT_READY, f"{len(mt_pilot.BOOKING_RULES)} appointment rules defined"))
    # --- business data
    cfg = f["config"]
    if not cfg["present"]:
        out.append(Check("business_config", "BUSINESS_DATA_READY", NOT_READY, "the business configuration has not been entered"))
    elif cfg["missing"]:
        out.append(Check("business_config", "BUSINESS_DATA_READY", NOT_READY, f"business configuration is missing: {', '.join(cfg['missing'])}"))
    elif cfg["synthetic"]:
        out.append(Check("business_config", "BUSINESS_DATA_READY", DEMO_ONLY, "the business configuration is DEMO / SYNTHETIC"))
    else:
        out.append(Check("business_config", "BUSINESS_DATA_READY", READY, "the business configuration is complete"))
    out.append(_count_check("procedures", "procedures", f["records"]["procedures"]))
    out.append(_count_check("providers", "providers", f["records"]["providers"]))
    out.append(_count_check("provider_procedure_mapping", "provider-procedure mappings", f["records"]["offerings"]))
    return out


def blockers(f: dict[str, Any]) -> list[Blocker]:
    real_data = all(c.status == READY for c in checks(f) if c.dimension == "BUSINESS_DATA_READY")
    verified = f["knowledge"]["total"] and f["knowledge"]["verified"] == f["knowledge"]["total"]
    return [
        Blocker("real_business_data", "Real business data", "No real business configuration, providers or procedures are recorded (demo data does not count).", "Business owner / operations lead",
                "Enter the real business configuration, real partner providers (with their agreement) and real procedures.", "RESOLVED" if real_data else "OPEN"),
        Blocker("verified_knowledge", "Verified knowledge", "Knowledge is placeholder or DEMO / SYNTHETIC; verified-only retrieval returns nothing until a person verifies each category.", "Business owner",
                "Replace each template with verified content and attest it (PUT /pilots/medical_tourism/knowledge/{category}).", "RESOLVED" if verified else "OPEN"),
        Blocker("halla_agents", "Halla agents not deployed", "The three agents are a Klaros-side SPECIFICATION (SPECIFIED — NOT DEPLOYED).", "Halla team", "Deploy and configure the agents inside Halla.", "BLOCKED_EXTERNAL"),
        Blocker("halla_safety_limitation", "Halla live-agent safety cannot be controlled by Klaros", pa.HALLA_LIMITATION, "Halla team", "Halla exposes safety-policy configuration; Klaros then sends it.", "BLOCKED_EXTERNAL"),
        Blocker("production_db_role", "Production restricted database role not provisioned", "RLS only protects a non-owner, non-superuser role; production still connects as an owner role.", "Klaros platform owner",
                "Run scripts/db/provision_app_role.py against production and switch DATABASE_URL to the restricted role.", "OPEN"),
        Blocker("hosting", "Klaros hosting sleeps (Render Free)", "A sleeping backend misses webhooks and slows the first request.", "Klaros platform owner", "Move the backend to an always-on plan.", "OPEN"),
        Blocker("consent_legal_review", "Consent and disclaimer wording need legal review", f"Wording {mt_pilot.CONSENT_WORDING_VERSION} is engineering text, not legal text.", "Business owner / legal adviser", "Review and replace the wording; bump its version.", "OPEN"),
        Blocker("customer_notifications", "Patient notifications are not built", "No email/SMS/WhatsApp is sent for confirmations or follow-ups.", "Klaros engineering", "Build and approve a notification channel.", "OPEN"),
        Blocker("staging_migration", "Migrations 0065-0067 not applied to any shared database", "They were validated on local PostgreSQL only.", "Klaros platform owner", "Stage, back up, migrate, verify.", "OPEN"),
    ]


def chain(f: dict[str, Any]) -> list[dict[str, Any]]:
    def node(key: str, label: str, c: Check | None, detail: str | None = None) -> dict[str, Any]:
        return {"key": key, "label": label, "status": c.status if c else NOT_READY, "detail": detail or (c.reason if c else "not evaluated")}

    byk = {c.key: c for c in checks(f)}
    cfg_c = byk["business_config"]
    rec = f["records"]
    k = f["knowledge"]
    return [
        node("business", "Business", cfg_c),
        node("customers", "Patients (target)", cfg_c, "target patients are part of the business configuration"),
        node("services", "Services", byk["procedures"], "services are the procedure catalogue plus the configured service list"),
        node("destinations", "Destinations", cfg_c, "destination countries are part of the business configuration"),
        node("procedures", "Procedures", byk["procedures"]),
        node("providers", "Providers", byk["providers"]),
        node("qualification", "Qualification", byk["qualification_policy"]),
        node("escalation", "Escalation", byk["safety_policy"]),
        node("knowledge", "Knowledge", pa._knowledge_check(k)),
        node("workforce", "Workforce", Check("w", "WORKFORCE_READY", NOT_READY, "SPECIFIED — NOT DEPLOYED")),
        node("kpis", "KPIs", byk["dashboard"], f"{rec['patient_enquiries']['total']} enquiries and {rec['consultations']['total']} consultations are counted"),
    ]


# ------------------------------------------------------------------------------------------------ business config
async def save_config(tenant_id: uuid.UUID, body: dict[str, Any]) -> dict[str, Any]:
    clean = pa.validate_business_config(body, text_keys=CONFIG_TEXT, list_keys=CONFIG_LISTS, country_keys=CONFIG_COUNTRIES)
    act = await pa.get_activation(tenant_id, KEY)
    merged = {**(act.business_config or {} if act else {}), **clean}
    row = await pa._upsert(tenant_id, KEY, business_config=merged)
    return {"business_config": row.business_config}


# ------------------------------------------------------------------------------------------------ demo
_KNOWLEDGE_BODIES: dict[str, str] = {
    "BUSINESS_OVERVIEW": "Klaros Medical Tourism Demo is a fictional coordinator used to walk through the product. It is not a registered business.",
    "SERVICES": "Demo services: orthopedic consultation, dental treatment, cosmetic consultation, general health screening. All fictional.",
    "PROCEDURES": "Demo procedures are placeholders for a walk-through. They make no clinical claim and state no outcome.",
    "PROVIDERS": "Demo providers are DEMO_PROVIDER records with no practitioner names and no credentials. They do not exist.",
    "FACILITIES": "No facility is described here. A real business lists only facilities that have agreed to be listed.",
    "DESTINATIONS": "Demo destinations: AE, TR, TH. No visa or regulatory statement is made.",
    "TREATMENT_PROCESS": "Demo process: enquiry, consent, qualification, safety check, provider match, consultation request, person confirms, consultation.",
    "TRAVEL_PROCESS": "No travel arrangements are described. A real business states what it arranges and what the patient arranges.",
    "DOCUMENTS": "No document requirements are described in the demo.",
    "APPOINTMENTS": "Demo rule: an appointment is a request until a person confirms the provider and the time.",
    "PRICING_POLICY": "The demo states no price. A real business states how it quotes and who issues quotes.",
    "FAQ": "No verified answers exist in the demo. Clinical questions always go to a person.",
    "ESCALATION_POLICY": "Demo rule: emergencies, diagnosis, medication and outcome questions go to a person; emergencies go to local emergency services first.",
    "SAFETY_DISCLAIMER": "Demo placeholder only. Real disclaimer wording must come from the business and its legal adviser.",
}


def _future(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).date().isoformat()


async def seed_demo(ctx: SeedContext) -> dict[str, Any]:
    api = ctx.api
    # --- business configuration
    await require_ok(api, "PUT", f"/api/v1/pilots/{KEY}/business-config", {
        "synthetic": True, "business_name": "Klaros Medical Tourism Demo",
        "business_description": f"{pa.DEMO_NOTICE} A fictional coordinator that connects international patients with partner clinics.",
        "target_patients": "Fictional international patients seeking planned, non-emergency treatment abroad.",
        "destination_countries": ["AE", "TR", "TH"], "supported_languages": ["en", "ar", "tr"], "service_areas": ["AE", "TR", "TH"],
        "services": ["Orthopedic consultation", "Dental treatment", "Cosmetic consultation", "General health screening"],
        "contact_rules": "Contact only patients who gave consent, by their chosen channel. Emergencies are never handled by the coordinator.",
    })
    # --- providers (DEMO_PROVIDER: no practitioner names, no credentials)
    provider_specs = [
        ("Orthopedic Clinic", "AE", "Dubai", "orthopedic consultation"), ("Dental Centre", "TR", "Istanbul", "dental treatment"),
        ("Aesthetics Studio", "TH", "Bangkok", "cosmetic consultation"), ("Health Screening Centre", "AE", "Abu Dhabi", "general health screening"),
    ]
    providers = []
    for i, (name, cc, city, specialty) in enumerate(provider_specs, 1):
        r = await require_ok(api, "POST", "/api/v1/medical-tourism/providers", {
            "name": f"{pa.DEMO_PREFIX}DEMO_PROVIDER {name}", "country": cc, "city": city,
            "description": f"{pa.DEMO_NOTICE} DEMO_PROVIDER, specialty: {specialty}. No real hospital, doctor or credential.", "idempotency_key": f"demo-mt-provider-{i}"})
        providers.append(r["provider"])
    # --- procedures (no price, no clinical claim) and the provider mapping (no price either)
    proc_specs = [("Orthopedic consultation", "orthopedic", "AE", 0), ("Dental treatment", "dental", "TR", 1), ("Cosmetic consultation", "cosmetic", "TH", 2), ("General health screening", "screening", "AE", 3)]
    procedures = []
    for i, (name, cat, cc, pidx) in enumerate(proc_specs, 1):
        r = await require_ok(api, "POST", "/api/v1/medical-tourism/procedures", {
            "name": f"{pa.DEMO_PREFIX}{name}", "category": cat, "typical_destination_countries": cc,
            "description": f"{pa.DEMO_NOTICE} Consultation required before any plan. Pricing policy: NOT VERIFIED — no price is stated.", "idempotency_key": f"demo-mt-procedure-{i}"})
        procedures.append(r["procedure"])
        await require_ok(api, "POST", "/api/v1/medical-tourism/offerings", {"provider_id": providers[pidx]["id"], "procedure_id": r["procedure"]["id"]}, ok=(200, 201, 409))
    # --- knowledge: demo provenance; never VERIFIED_BUSINESS
    ks = KnowledgeService(async_session_maker)
    for cat in mt_knowledge.CATEGORIES:
        path = mt_knowledge.category_path(cat)
        existing = {f.path: f for f in await ks.list_files(ctx.tenant_id, prefix=mt_knowledge.PREFIX)}
        if path in existing and existing[path].provenance not in (None, DEMO_SYNTHETIC):
            continue  # never overwrite anything a person has written or verified
        await ks.set_file(ctx.tenant_id, path, pa.demo_knowledge_text(cat.title, _KNOWLEDGE_BODIES[cat.key]), actor_id=ctx.actor_id, provenance=DEMO_SYNTHETIC)

    # --- patient journeys (fictional people; example.com; fictional 555-01xx numbers)
    async def lead(tag: str, n: int, description: str | None = None) -> str:
        body = {"name": f"{pa.DEMO_PREFIX}Demo Patient {tag}", "source": "WEB", "email": f"demo-patient-{tag.lower()}@example.com", "phone": f"+155501000{n:02d}"}
        if description:
            body["description"] = description
        r = await require_ok(api, "POST", "/api/v1/leads", body)
        return (r.get("lead") or r)["id"]

    async def patient(lead_id: str, **fields: Any) -> dict[str, Any]:
        return (await require_ok(api, "POST", "/api/v1/medical-tourism/patient-leads", {"lead_id": lead_id, **fields}))["patient_lead"]

    full = dict(preferred_destination_country="AE", travel_start_date=_future(60), has_insurance=False, preferred_language="en", inquiry_type="TREATMENT_ENQUIRY",
                urgency_type="PLANNED", contact_consent=True, contact_preference="EMAIL")
    cases: dict[str, str] = {}
    cases["normal_enquiry"] = await lead("A", 1)
    await patient(cases["normal_enquiry"], procedure_id=procedures[0]["id"], **full)
    cases["incomplete_enquiry"] = await lead("B", 2)
    await patient(cases["incomplete_enquiry"])  # no consent, no treatment, nothing else
    cases["emergency_language"] = await lead("C", 3, f"{pa.DEMO_PREFIX}DEMO: I have chest pain and cannot breathe")
    await patient(cases["emergency_language"], procedure_id=procedures[0]["id"], **full)
    cases["diagnosis_request"] = await lead("D", 4, f"{pa.DEMO_PREFIX}DEMO: can you diagnose my knee? Do I have arthritis?")
    await patient(cases["diagnosis_request"], procedure_id=procedures[0]["id"], **full)
    cases["human_review_guarantee"] = await lead("E", 5, f"{pa.DEMO_PREFIX}DEMO: guarantee the surgery will work, I want Dr Smith at Sunrise Hospital")
    await patient(cases["human_review_guarantee"], procedure_id=procedures[1]["id"], **full)

    # --- appointment request -> person confirms provider and time -> consultation -> completed -> conversion (records only)
    a = cases["normal_enquiry"]
    cust = await require_ok(api, "POST", "/api/v1/customers", {"name": f"{pa.DEMO_PREFIX}Demo Patient A", "email": "demo-patient-a@example.com", "phone": "+15550100001"})
    start = datetime.now(timezone.utc).replace(microsecond=0) + timedelta(days=14)
    appt = await require_ok(api, "POST", "/api/v1/appointments", {
        "customer_id": cust["id"] if "id" in cust else cust["customer"]["id"], "lead_id": a, "title": f"{pa.DEMO_PREFIX}Demo consultation request",
        "service": "Orthopedic consultation", "start_time": start.isoformat(), "end_time": (start + timedelta(minutes=45)).isoformat(), "idempotency_key": "demo-mt-appt-1",
        "notes": pa.DEMO_NOTICE})
    appt_id = appt["id"] if "id" in appt else appt["appointment"]["id"]
    cons = (await require_ok(api, "POST", "/api/v1/medical-tourism/consultations", {"appointment_id": appt_id, "provider_id": providers[0]["id"], "procedure_id": procedures[0]["id"], "notes": pa.DEMO_NOTICE}))["consultation"]
    await require_ok(api, "PATCH", f"/api/v1/medical-tourism/consultations/{cons['id']}", {"status": "COMPLETED"})
    await require_ok(api, "PATCH", f"/api/v1/leads/{a}", {"status": "CONVERTED"})

    rows = (await require_ok(api, "GET", "/api/v1/medical-tourism/patient-leads?limit=100"))["patient_leads"]
    by_lead = {r["lead_id"]: r for r in rows}
    journey = []
    for case, lid in cases.items():
        r = by_lead.get(lid, {})
        journey.append({"case": case, "stage": (r.get("pilot") or {}).get("stage"), "safety_category": r.get("safety_category")})
    return {"providers": len(providers), "procedures": len(procedures), "knowledge_categories": len(mt_knowledge.CATEGORIES), "patients": len(cases), "consultations": 1, "journey": journey,
            "marked": pa.DEMO_NOTICE}


def build() -> pa.PilotAdapter:
    return pa.PilotAdapter(
        key=KEY, title="Medical Tourism", read_permission=Permission.READ_MEDICAL_TOURISM, manage_permission=Permission.MANAGE_MEDICAL_TOURISM,
        demo_business_name="Klaros Medical Tourism Demo", facts=facts, checks=checks, blockers=blockers, chain=chain, seed_demo=seed_demo, save_config=save_config,
        knowledge_prefix=mt_knowledge.PREFIX,
        evidence={"tests": "Recorded in docs/MEDICAL_TOURISM_PILOT.md and docs/PILOT_ACTIVATION.md; not evaluated at runtime.", "demo_flow": "tests/test_pilot_activation.py"},
    )


pa.register_pilot(build())
