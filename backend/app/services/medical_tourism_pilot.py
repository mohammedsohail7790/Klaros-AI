"""Medical Tourism pilot: the configuration Klaros holds for operating this business, as DATA.

Everything here is business configuration or an explicit platform rule. It contains no clinical content, no prices, no
provider names and no legal text — where real business data is needed the value is None or a marked placeholder, and the
readiness view (`pilot_readiness`) reports honestly what is still missing.

What Klaros can and cannot claim (kept next to the data so it is never lost)
----------------------------------------------------------------------------
* Klaros enforces its safety rules on the text it receives and stores (medical_tourism_safety.py).
* Klaros does NOT control what Halla's voice agents say on a call, and it cannot deploy Halla agents: the workforce below is
  a SPECIFICATION. Deploying and configuring the agents inside Halla is a Halla-side action, and Halla's workforce
  configuration currently has no safety-policy field. `HALLA_SIDE_GAP` states this verbatim for any report or screen.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select

from app.db.session import async_session_maker, set_tenant_context
from app.models.medical_tourism import PatientLead, Procedure, ProcedureStatus, Provider, ProviderStatus
from app.services import medical_tourism_knowledge as mt_knowledge

HALLA_SIDE_GAP = (
    "Klaros enforces its safety rules on the text it receives and stores. It does not control what Halla's voice agents say "
    "during a live call: Halla's workforce configuration has no safety-policy field and Klaros cannot read or set Halla's "
    "agent prompts. Deploying and configuring the three agents below inside Halla is a Halla-side action."
)

# ---------------------------------------------------------------------------------------------------- Halla context
# These feed the existing Halla workforce configuration (halla_integration_service.build_halla_workforce_config). They are
# business configuration only: what to ask, when to hand over to a person, and booking rules.

QUALIFICATION_FIELDS: list[str] = [
    "Treatment of interest",
    "Preferred destination country",
    "Travel timeframe",
    "Insurance or self-pay",
    "Budget range (only if the patient wishes to say)",
    "Preferred language",
    "Preferred contact time and channel",
    "Consent to be contacted",
]

ESCALATION_TRIGGERS: list[str] = [
    "Any emergency or urgent medical situation (direct the person to local emergency services first, then hand over to a person)",
    "A complex or clinical medical question",
    "Any request for a diagnosis, medication advice or a guaranteed outcome",
    "A question about a specific doctor, hospital or price that is not in the verified knowledge base",
    "A question the verified knowledge base does not cover",
    "The patient asks to speak to a person",
    "The patient says they do not want to be contacted",
]

BOOKING_RULES: list[str] = [
    "Collect business information only: never ask for diagnoses, medical records or medication details.",
    "Ask for consent before recording anything about the patient's health, and before any follow-up contact.",
    "Never promise a provider, price, date or availability that a person has not confirmed.",
    "Record an appointment as a request; a person confirms the provider and the time.",
]

# ---------------------------------------------------------------------------------------------------- consent wording
CONSENT_WORDING_VERSION = "mt-consent-v1"
CONSENT_WORDING: dict[str, str] = {
    "contact": (
        "I agree that this business may contact me about my enquiry using the details I have provided."
    ),
    "medical_info": (
        "I choose to share the health-related information I have written. I understand it will be stored by this business "
        "to help coordinate my enquiry, will be visible only to staff who need it, and that I can ask for it to be corrected "
        "or removed."
    ),
}
# The wording is configurable data: a business can supply its own through its verified escalation/safety knowledge and bump
# the version. Klaros records WHICH version the patient saw (`consent_wording_version`), never a legal claim of its own.

# ---------------------------------------------------------------------------------------------------- AI workforce spec
# A specification, not a deployment. Status is explicit so no screen or report can call these agents live.
DEPLOYMENT_STATUS = "SPECIFIED_NOT_DEPLOYED"

WORKFORCE: list[dict[str, Any]] = [
    {
        "key": "receptionist_intake",
        "name": "AI Receptionist / Intake",
        "purpose": "Handles the first enquiry, collects basic business information, identifies the service of interest, detects urgency and routes.",
        "responsibilities": [
            "Greet and identify the service of interest",
            "Collect the qualification fields (no clinical information)",
            "Detect urgency and hand an urgent or medical situation to a person at once",
            "Route to qualification or to a person",
        ],
        "never": ["diagnose", "recommend medication", "promise outcomes", "state unverified prices, providers or availability", "discourage emergency care"],
        "hands_over_when": ESCALATION_TRIGGERS,
        "knowledge_categories": ["BUSINESS_OVERVIEW", "SERVICES", "FAQ", "ESCALATION_POLICY", "SAFETY_DISCLAIMER"],
        "klaros_outputs": ["lead created", "interaction recorded"],
    },
    {
        "key": "qualification",
        "name": "Qualification Agent",
        "purpose": "Collects the missing business information and reports whether the enquiry meets the business's qualification criteria.",
        "responsibilities": [
            "Ask only for the missing qualification fields",
            "Report an outcome (qualified / not qualified / needs a person); never decide a clinical question",
        ],
        "never": ["diagnose", "recommend medication", "promise outcomes", "disqualify a person on clinical grounds"],
        "hands_over_when": ESCALATION_TRIGGERS,
        "knowledge_categories": ["SERVICES", "PROCEDURES", "DESTINATIONS", "PRICING_POLICY", "TREATMENT_PROCESS"],
        "klaros_outputs": ["lead.qualified / call.completed outcome", "lead.escalated"],
    },
    {
        "key": "follow_up_coordination",
        "name": "Follow-up / Coordination Agent",
        "purpose": "Follows up on open enquiries and coordinates appointment requests; escalates when it cannot proceed.",
        "responsibilities": [
            "Follow up within the patient's stated contact preference and time",
            "Record an appointment request; a person confirms provider and time",
            "Escalate anything outside verified knowledge",
        ],
        "never": ["diagnose", "recommend medication", "promise outcomes", "contact a patient who declined contact", "confirm a provider or time itself", "state unverified prices or availability"],
        "hands_over_when": ESCALATION_TRIGGERS,
        "knowledge_categories": ["APPOINTMENTS", "TRAVEL_PROCESS", "DOCUMENTS", "ESCALATION_POLICY"],
        "klaros_outputs": ["appointment.confirmed / rescheduled / cancelled", "lead.escalated"],
    },
]


def workforce_spec() -> list[dict[str, Any]]:
    return [{**a, "deployment_status": DEPLOYMENT_STATUS} for a in WORKFORCE]


# ---------------------------------------------------------------------------------------------------- blueprint
def pilot_blueprint() -> dict[str, Any]:
    """The twelve sections of the pilot blueprint. Static structure + marked gaps; live counts come from `pilot_readiness`."""
    from app.services.medical_tourism_qualification import (  # local import: avoids a cycle at module load
        CONTACT_PREFERENCES,
        GENUINE_INQUIRY_TYPES,
        INQUIRY_TYPES,
        QUALIFIED_THRESHOLD,
        URGENCY_TYPES,
    )
    from app.services.medical_tourism_stages import STAGE_LABELS, STAGE_ORDER

    return {
        "version": "mt-pilot-blueprint-v1",
        "business_objective": {
            "statement": "Coordinate international patients' enquiries to partner hospitals and clinics, safely and responsively.",
            "needs_business_data": ["destinations served", "target patient markets", "languages", "business hours", "contact details"],
        },
        "target_customer": {"description": "International patients seeking planned treatment abroad, and their families.", "needs_business_data": ["priority source countries"]},
        "services": {"source": "the Medical Tourism procedure catalog and provider directory (live)", "knowledge_categories": ["SERVICES", "PROCEDURES", "PROVIDERS", "FACILITIES"]},
        "lead_sources": {"configured": ["website form", "chat widget"], "note": "Voice enquiries reach Klaros only through Halla events."},
        "qualification_criteria": {
            "policy": "mt-policy-v1 (deterministic; see medical_tourism_qualification.py)",
            "qualified_threshold": QUALIFIED_THRESHOLD,
            "required_for_qualified": ["a phone number or email", "a treatment of interest", "a genuine treatment enquiry"],
            "genuine_inquiry_types": sorted(GENUINE_INQUIRY_TYPES),
            "inquiry_types": list(INQUIRY_TYPES),
            "urgency_types": list(URGENCY_TYPES),
            "contact_preferences": list(CONTACT_PREFERENCES),
            "never_automatic": ["disqualification of a person", "qualification of an emergency"],
        },
        "customer_journey": [STAGE_LABELS[s.value] for s in STAGE_ORDER],
        "ai_workforce": {"deployment_status": DEPLOYMENT_STATUS, "agents": workforce_spec(), "halla_side_gap": HALLA_SIDE_GAP},
        "human_escalation": {"triggers": ESCALATION_TRIGGERS, "needs_business_data": ["who takes over", "response time", "channel", "emergency instruction"]},
        "appointment_flow": {
            "rules": BOOKING_RULES,
            "provider_assignment": "A confirmed appointment gets its provider only from a person's choice, a single offering provider, or a single active provider; otherwise it waits for a person (HUMAN_REVIEW).",
        },
        "follow_up": {"first_contact_target_hours": 24, "note": "The dashboard shows leads still NEW after the target."},
        "analytics": {"stages": [s.value for s in STAGE_ORDER], "never_aggregated": ["medical_history_summary", "insurance_notes"]},
        "kpis": ["patient enquiries", "qualified leads", "human-review leads", "appointments requested", "appointments confirmed", "escalations", "conversion rate", "first-contact overdue"],
        "knowledge_categories": [c.key for c in mt_knowledge.CATEGORIES],
        "consent": {"version": CONSENT_WORDING_VERSION, "wording": CONSENT_WORDING},
    }


# ---------------------------------------------------------------------------------------------------- readiness
async def pilot_readiness(tenant_id: uuid.UUID) -> dict[str, Any]:
    """What is actually in place for this tenant, with no flattering: counts, knowledge verification, workforce status."""
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        providers = (await session.execute(select(func.count()).select_from(Provider).where(Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE))).scalar_one()
        procedures = (await session.execute(select(func.count()).select_from(Procedure).where(Procedure.tenant_id == tenant_id, Procedure.status == ProcedureStatus.ACTIVE))).scalar_one()
        patients = (await session.execute(select(func.count()).select_from(PatientLead).where(PatientLead.tenant_id == tenant_id))).scalar_one()
    knowledge = await mt_knowledge.status(async_session_maker, tenant_id)
    blockers = []
    if providers == 0:
        blockers.append("No active providers in the directory.")
    if procedures == 0:
        blockers.append("No active procedures in the catalog.")
    if knowledge["seeded"] == 0:
        blockers.append("Knowledge templates have not been created.")
    elif knowledge["verified"] < knowledge["total"]:
        blockers.append(f"{knowledge['total'] - knowledge['verified']} of {knowledge['total']} knowledge categories are not yet verified business data.")
    blockers.append("The AI workforce is specified but not deployed (a Halla-side action).")
    return {
        "providers": providers, "procedures": procedures, "patient_leads": patients,
        "knowledge": knowledge, "workforce_status": DEPLOYMENT_STATUS,
        "ready_for_live_patients": False if blockers else True,
        "blockers": blockers, "halla_side_gap": HALLA_SIDE_GAP,
    }
