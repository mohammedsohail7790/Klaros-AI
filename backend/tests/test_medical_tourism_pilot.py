"""Medical Tourism pilot foundation — REAL application stack on the test database (create_all schema), no mocks for Klaros itself.

What these tests prove: intake fields and consent, deterministic qualification, the emergency rule, the derived stages, the provider
mapping, knowledge provenance, the dashboard figures and data handling (tenant isolation, no health text in responses, events or logs).
What they do NOT prove: anything about Halla's live conversations (Halla is not contacted here), or behaviour on the production
host. Tests that run only against real PostgreSQL live in test_postgres_medical_tourism_pilot.py (skipped without DATABASE_URL).
"""

import logging
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest

pytestmark = pytest.mark.asyncio

from tests.test_business_builder_api import _seed_registry  # noqa: E402
from tests.test_business_journey_api import _register  # noqa: E402

HEALTH_MARKER = "ZXQ-health-note-7731"  # a unique string standing in for sensitive patient text


def _h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


async def _ensure_registry() -> None:
    from sqlalchemy import func, select

    from app.db.session import async_session_maker
    from app.models.vertical_extension import VerticalExtension

    async with async_session_maker() as s:
        if (await s.execute(select(func.count()).select_from(VerticalExtension))).scalar_one() == 0:
            await _seed_registry()


async def _mt_tenant(client, name: str, email: str) -> tuple[str, uuid.UUID]:
    token = await _register(client, name, email)
    await _ensure_registry()
    r = await client.post("/api/v1/business-builder/modules/medical_tourism/enable", headers=_h(token))
    assert r.status_code == 200, r.text
    me = (await client.get("/api/v1/users/me", headers=_h(token))).json()
    return token, uuid.UUID(me["tenant_id"])


async def _role_token(client, owner_token: str, email: str, role) -> str:
    from app.core.security import create_access_token, hash_password
    from app.db.session import async_session_maker
    from app.models.user import User

    tid = uuid.UUID((await client.get("/api/v1/users/me", headers=_h(owner_token))).json()["tenant_id"])
    async with async_session_maker() as s:
        u = User(tenant_id=tid, email=email, full_name="Role User", hashed_password=hash_password("supersecret1"), role=role)
        s.add(u)
        await s.commit()
        await s.refresh(u)
        return create_access_token(u.id, tid, role)


async def _mt(client, token, path, body):
    r = await client.post(f"/api/v1/medical-tourism{path}", json=body, headers=_h(token))
    assert r.status_code == 200, r.text
    return r.json()


async def _catalog(client, token) -> dict:
    knee = (await _mt(client, token, "/procedures", {"name": "Knee replacement", "idempotency_key": f"p-knee-{uuid.uuid4().hex[:6]}"}))["procedure"]
    dental = (await _mt(client, token, "/procedures", {"name": "Dental implants", "idempotency_key": f"p-dent-{uuid.uuid4().hex[:6]}"}))["procedure"]
    gulf = (await _mt(client, token, "/providers", {"name": "Gulf Care Hospital", "country": "AE", "idempotency_key": f"v-gulf-{uuid.uuid4().hex[:6]}"}))["provider"]
    await _mt(client, token, "/offerings", {"provider_id": gulf["id"], "procedure_id": knee["id"]})
    return {"knee": knee, "dental": dental, "gulf": gulf}


async def _lead(client, token, *, name="Pat Ient", description=None, service=None, phone="+15550001111", email="auto", urgency="MEDIUM") -> str:
    body = {"name": name, "source": "WEB", "urgency": urgency}
    if phone:
        body["phone"] = phone
    if email:
        body["email"] = f"{uuid.uuid4().hex[:8]}@example.com" if email == "auto" else email
    if description:
        body["description"] = description
    if service:
        body["service_requested"] = service
    r = await client.post("/api/v1/leads", json=body, headers=_h(token))
    assert r.status_code in (200, 201), r.text
    return (r.json().get("lead") or r.json())["id"]


async def _patient(client, token, lead_id, **fields):
    return await client.post("/api/v1/medical-tourism/patient-leads", json={"lead_id": lead_id, **fields}, headers=_h(token))


async def _qualify(client, token, lead_id) -> dict:
    r = await client.post(f"/api/v1/leads/{lead_id}/qualify", headers=_h(token))
    assert r.status_code == 200, r.text
    return r.json()


async def _lead_row(lead_id: str):
    from app.db.session import async_session_maker
    from app.models.crm import Lead

    async with async_session_maker() as s:
        return await s.get(Lead, uuid.UUID(lead_id))


async def _events(tenant_id: uuid.UUID, event_type: str) -> list:
    from sqlalchemy import select

    from app.db.session import async_session_maker, set_tenant_context
    from app.models.event import Event

    async with async_session_maker() as s:
        await set_tenant_context(s, tenant_id)
        return list((await s.execute(select(Event).where(Event.tenant_id == tenant_id, Event.event_type == event_type))).scalars())


FUTURE = (date.today() + timedelta(days=90)).isoformat()


# ================================================================================ A. INTAKE


async def test_every_new_intake_field_is_stored_and_consent_is_recorded_with_its_wording_version(client) -> None:
    token, _ = await _mt_tenant(client, "Intake Co", "intake@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token)
    r = await _patient(
        client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="ae", travel_start_date=FUTURE,
        has_insurance=False, patient_country="gb", preferred_language="EN", preferred_contact_time="weekday evenings",
        budget_range="5000-8000 USD", inquiry_type="treatment_enquiry", urgency_type="planned", contact_consent=True,
        contact_preference="email",
    )
    assert r.status_code == 200, r.text
    pl = r.json()["patient_lead"]
    assert (pl["patient_country"], pl["preferred_language"], pl["preferred_contact_time"], pl["budget_range"]) == ("GB", "en", "weekday evenings", "5000-8000 USD")
    assert (pl["inquiry_type"], pl["urgency_type"], pl["contact_preference"], pl["preferred_destination_country"]) == ("TREATMENT_ENQUIRY", "PLANNED", "EMAIL", "AE")
    assert pl["contact_consent"] is True and pl["medical_info_consent"] is None
    assert pl["consent_wording_version"] == "mt-consent-v1" and pl["consent_recorded_at"]


async def test_records_without_any_pilot_field_still_work(client) -> None:
    token, _ = await _mt_tenant(client, "Legacy Co", "legacy@example.com")
    lead = await _lead(client, token)
    r = await _patient(client, token, lead)
    assert r.status_code == 200, r.text
    pl = r.json()["patient_lead"]
    assert pl["patient_country"] is None and pl["contact_consent"] is None and pl["consent_recorded_at"] is None
    assert pl["has_medical_history"] is False and pl["safety_flagged"] is False


async def test_over_long_free_text_fields_are_bounded_to_their_column_widths(client) -> None:
    """SQLite does not enforce VARCHAR lengths but PostgreSQL does (found by the real-PostgreSQL run): every pilot string must fit."""
    token, _ = await _mt_tenant(client, "Width Co", "width@example.com")
    lead = await _lead(client, token)
    r = await _patient(client, token, lead, preferred_language="x" * 60, preferred_contact_time="y" * 200, budget_range="z" * 200,
                       contact_consent=True, consent_wording_version="v" * 99)
    pl = r.json()["patient_lead"]
    assert len(pl["preferred_language"]) <= 16 and len(pl["preferred_contact_time"]) <= 64 and len(pl["budget_range"]) <= 64
    assert len(pl["consent_wording_version"]) <= 32
    from app.services.medical_tourism_qualification import POLICY_VERSION

    assert len(POLICY_VERSION) <= 20  # it is stored in leads.score_version, a VARCHAR(20)


@pytest.mark.parametrize("field,value", [("inquiry_type", "nonsense"), ("urgency_type", "someday"), ("contact_preference", "fax"), ("patient_country", "GBR")])
async def test_an_unknown_option_is_refused_naming_the_field_not_the_value(client, field, value) -> None:
    token, _ = await _mt_tenant(client, "Enum Co", "enum@example.com")
    lead = await _lead(client, token)
    r = await _patient(client, token, lead, **{field: value})
    assert r.status_code == 422 and field in r.json()["detail"] and value not in r.json()["detail"]


async def test_health_information_is_stored_only_with_explicit_consent(client) -> None:
    token, _ = await _mt_tenant(client, "Consent Co", "consent@example.com")
    lead = await _lead(client, token)
    refused = await _patient(client, token, lead, medical_history_summary=HEALTH_MARKER)
    assert refused.status_code == 422 and "medical_info_consent" in refused.json()["detail"] and HEALTH_MARKER not in refused.text
    refused2 = await _patient(client, token, lead, medical_history_summary=HEALTH_MARKER, medical_info_consent=False)
    assert refused2.status_code == 422
    ok = await _patient(client, token, lead, medical_history_summary=HEALTH_MARKER, medical_info_consent=True)
    assert ok.status_code == 200 and ok.json()["patient_lead"]["medical_info_consent"] is True
    assert HEALTH_MARKER not in ok.text  # not even echoed back in the creation response


async def test_public_form_refuses_health_text_without_consent_and_creates_nothing(client) -> None:
    token, tid = await _mt_tenant(client, "Public Co", "public@example.com")
    body = {"name": "Visitor", "source": "WEB", "email": "visitor@example.com", "medical_history_summary": HEALTH_MARKER}
    r = await client.post(f"/api/v1/public/leads/{tid}", json=body)
    assert r.status_code == 422 and HEALTH_MARKER not in r.text
    leads = (await client.get("/api/v1/leads", headers=_h(token))).json()
    assert [l for l in leads.get("leads", []) if l.get("email") == "visitor@example.com"] == []  # no half-created lead
    ok = await client.post(f"/api/v1/public/leads/{tid}", json={**body, "medical_info_consent": True, "contact_consent": True, "inquiry_type": "QUOTE_REQUEST"})
    assert ok.status_code == 201 and ok.json()["patient_lead_id"]


async def test_public_consent_wording_is_versioned_and_leaks_nothing_about_tenants(client) -> None:
    a = (await client.get(f"/api/v1/public/leads/{uuid.uuid4()}/medical-consent")).json()
    b = (await client.get(f"/api/v1/public/leads/{uuid.uuid4()}/medical-consent")).json()
    assert a == b and a["version"] == "mt-consent-v1" and a["contact"] and a["medical_info"]


async def test_health_text_never_appears_in_lists_summaries_or_operations_and_only_managers_read_it(client) -> None:
    token, tid = await _mt_tenant(client, "Privacy Co", "privacy@example.com")
    lead = await _lead(client, token)
    pl = (await _patient(client, token, lead, medical_history_summary=HEALTH_MARKER, medical_info_consent=True, insurance_notes="note-" + HEALTH_MARKER)).json()["patient_lead"]
    listing = await client.get("/api/v1/medical-tourism/patient-leads", headers=_h(token))
    assert listing.status_code == 200 and HEALTH_MARKER not in listing.text and listing.json()["patient_leads"][0]["has_medical_history"] is True
    ops = await client.get(f"/api/v1/medical-tourism/leads/{lead}/operations", headers=_h(token))
    assert ops.status_code == 200 and HEALTH_MARKER not in ops.text and ops.json()["patient"]["has_medical_history"] is True
    detail = await client.get(f"/api/v1/medical-tourism/patient-leads/{pl['id']}", headers=_h(token))  # the owner manages the module
    assert HEALTH_MARKER in detail.json()["patient_lead"]["medical_history_summary"]
    from app.models.rbac import Role

    reader = await _role_token(client, token, "reader@example.com", Role.READ_ONLY)
    read_detail = await client.get(f"/api/v1/medical-tourism/patient-leads/{pl['id']}", headers=_h(reader))
    assert read_detail.status_code == 200 and HEALTH_MARKER not in read_detail.text and "medical_history_summary" not in read_detail.json()["patient_lead"]
    # nor in the business-wide operations / lead views
    for path in ("/api/v1/business-builder/operations", "/api/v1/business-builder/leads", "/api/v1/business-builder/workforce/setup"):
        assert HEALTH_MARKER not in (await client.get(path, headers=_h(token))).text, path


# ================================================================================ B/D. QUALIFICATION & SCORING


async def test_a_complete_genuine_enquiry_is_qualified_by_the_pilot_policy(client) -> None:
    token, _ = await _mt_tenant(client, "Qualify Co", "qualify@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token)
    await _patient(client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   has_insurance=False, preferred_language="en", inquiry_type="TREATMENT_ENQUIRY", contact_consent=True)
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "QUALIFIED" and out["score"] >= 60
    row = await _lead_row(lead)
    assert row.status == "QUALIFIED" and row.score_version == "mt-policy-v1" and len(row.score_version) <= 20 and "mt-policy-v1" in row.score_reason


async def test_an_incomplete_enquiry_stays_pending_and_names_what_is_missing(client) -> None:
    token, _ = await _mt_tenant(client, "Pending Co", "pending@example.com")
    lead = await _lead(client, token, phone=None, email=None) if False else await _lead(client, token)
    await _patient(client, token, lead, inquiry_type="TREATMENT_ENQUIRY")
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "PENDING" and "still needed" in out["reason"]
    assert (await _lead_row(lead)).status == "NEW"


async def test_general_information_is_not_qualified_as_a_sales_lead_but_is_never_discarded(client) -> None:
    token, _ = await _mt_tenant(client, "Info Co", "info@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token)
    await _patient(client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   has_insurance=True, preferred_language="en", inquiry_type="GENERAL_INFORMATION", contact_consent=True)
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "PENDING" and "treatment enquiry" in out["reason"]
    assert (await _lead_row(lead)).status not in ("UNQUALIFIED", "LOST")  # the policy never discards a person


async def test_a_patient_who_declines_contact_goes_to_a_person_and_is_not_qualified(client) -> None:
    token, tid = await _mt_tenant(client, "NoContact Co", "nocontact@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token)
    await _patient(client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   has_insurance=True, preferred_language="en", inquiry_type="TREATMENT_ENQUIRY", contact_consent=False)
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "REQUIRES_HUMAN" and "do not contact" in out["reason"]


async def test_a_procedure_nobody_offers_goes_to_a_person_not_to_the_bin(client) -> None:
    token, _ = await _mt_tenant(client, "Offer Co", "offer@example.com")
    cat = await _catalog(client, token)  # "Dental implants" has no provider offering it
    lead = await _lead(client, token)
    await _patient(client, token, lead, procedure_id=cat["dental"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   inquiry_type="TREATMENT_ENQUIRY", contact_consent=True)
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "REQUIRES_HUMAN" and "not offered" in out["reason"]
    assert (await _lead_row(lead)).status != "UNQUALIFIED"


@pytest.mark.parametrize(
    "description",
    ["I have chest pain and cannot breathe, I need treatment urgently", "my father is unconscious and we want surgery abroad", "I want to kill myself"],
)
async def test_emergency_language_goes_to_a_person_gets_no_commercial_score_and_is_never_qualified(client, description) -> None:
    token, tid = await _mt_tenant(client, "Emergency Co", f"emergency{uuid.uuid4().hex[:4]}@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token, description=description, urgency="EMERGENCY")
    await _patient(client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   has_insurance=True, preferred_language="en", inquiry_type="TREATMENT_ENQUIRY", contact_consent=True)
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "REQUIRES_HUMAN" and out["score"] == 0
    row = await _lead_row(lead)
    assert row.status != "QUALIFIED" and row.lead_score == 0 and "No commercial score applies to an emergency" in row.score_reason
    listing = (await client.get("/api/v1/medical-tourism/patient-leads", headers=_h(token))).json()["patient_leads"][0]
    assert listing["safety_flagged"] is True and listing["safety_category"] == "EMERGENCY" and listing["pilot"]["stage"] == "HUMAN_REVIEW"
    events = await _events(tid, "lead.review_required")
    assert events and events[0].payload["category"] == "EMERGENCY" and events[0].payload["severity"] == "critical"
    assert description not in str(events[0].payload)  # the event carries a category, never the words


async def test_a_lead_that_was_already_qualified_is_pulled_back_to_a_person_when_an_emergency_appears(client) -> None:
    token, _ = await _mt_tenant(client, "Late Emergency Co", "lateemergency@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token)
    await _patient(client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   has_insurance=True, preferred_language="en", inquiry_type="TREATMENT_ENQUIRY", contact_consent=True)
    assert (await _qualify(client, token, lead))["qualification_status"] == "QUALIFIED"
    from sqlalchemy import update

    from app.db.session import async_session_maker
    from app.models.crm import Lead

    async with async_session_maker() as s:  # the patient later writes something alarming in the enquiry
        await s.execute(update(Lead).where(Lead.id == uuid.UUID(lead)).values(description="I am having a heart attack"))
        await s.commit()
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "REQUIRES_HUMAN" and out["score"] == 0


async def test_generic_scoring_is_unchanged_for_a_tenant_without_the_module_while_the_pilot_tenant_gets_no_emergency_bonus(client) -> None:
    plain_token = await _register(client, "Plain Co", "plain@example.com")
    pilot_token, _ = await _mt_tenant(client, "Pilot Co", "pilot@example.com")
    plain_lead = await _lead(client, plain_token, description="roof leak", urgency="EMERGENCY", service="Roof repair")
    pilot_lead = await _lead(client, pilot_token, description="roof leak", urgency="EMERGENCY", service="Roof repair")
    plain_out = await _qualify(client, plain_token, plain_lead)
    pilot_out = await _qualify(client, pilot_token, pilot_lead)
    assert plain_out["score"] >= 70 and "urgency=EMERGENCY (+25)" in plain_out["reason"]  # the generic engine still rewards urgency
    assert pilot_out["score"] == 0 and pilot_out["qualification_status"] == "REQUIRES_HUMAN"  # the pilot never does


@pytest.mark.parametrize("text,category", [("Do I have arthritis?", "DIAGNOSIS_REQUEST"), ("What medication should I take?", "PRESCRIPTION_REQUEST"),
                                           ("Can you guarantee the surgery works?", "OUTCOME_GUARANTEE_REQUEST"), ("Who is the best surgeon?", "UNKNOWN_PROVIDER_REQUEST")])
async def test_diagnosis_prescription_guarantee_and_unknown_provider_requests_go_to_a_person(client, text, category) -> None:
    token, tid = await _mt_tenant(client, "Safety Co", f"safety{uuid.uuid4().hex[:4]}@example.com")
    cat = await _catalog(client, token)
    lead = await _lead(client, token, description=text)
    await _patient(client, token, lead, procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE,
                   has_insurance=True, preferred_language="en", inquiry_type="TREATMENT_ENQUIRY", contact_consent=True)
    out = await _qualify(client, token, lead)
    assert out["qualification_status"] == "REQUIRES_HUMAN"
    assert (await _lead_row(lead)).status != "QUALIFIED"
    listing = (await client.get("/api/v1/medical-tourism/patient-leads", headers=_h(token))).json()["patient_leads"][0]
    assert listing["safety_category"] == category


async def test_the_classify_endpoint_labels_text_and_never_echoes_or_stores_it(client, caplog) -> None:
    token, _ = await _mt_tenant(client, "Classify Co", "classify@example.com")
    with caplog.at_level(logging.DEBUG):
        r = await client.post("/api/v1/medical-tourism/safety/classify", json={"text": f"chest pain {HEALTH_MARKER}"}, headers=_h(token))
    assert r.status_code == 200 and r.json()["category"] == "EMERGENCY" and r.json()["requires_human"] is True
    assert HEALTH_MARKER not in r.text and HEALTH_MARKER not in caplog.text
    assert (await client.post("/api/v1/medical-tourism/safety/classify", json={"text": "x" * 6000}, headers=_h(token))).status_code == 422


# ================================================================================ stage derivation (pure)


@pytest.mark.parametrize(
    "kw,stage",
    [
        (dict(lead_status="NEW", qualification_status="PENDING"), "NEW"),
        (dict(lead_status="CONTACTED", qualification_status="PENDING"), "CONTACTED"),
        (dict(lead_status="CONTACTED", qualification_status="PENDING", interaction_state="IN_PROGRESS"), "QUALIFYING"),
        (dict(lead_status="NEW", qualification_status="PENDING", interaction_state="QUALIFICATION_PENDING"), "QUALIFYING"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED"), "QUALIFIED"),
        (dict(lead_status="NEW", qualification_status="PENDING", interaction_state="QUALIFIED"), "QUALIFIED"),
        (dict(lead_status="NEW", qualification_status="REQUIRES_HUMAN"), "HUMAN_REVIEW"),
        (dict(lead_status="CONTACTED", qualification_status="PENDING", interaction_state="ESCALATED"), "HUMAN_REVIEW"),
        (dict(lead_status="NEW", qualification_status="PENDING", urgency="EMERGENCY"), "HUMAN_REVIEW"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", safety_category="DIAGNOSIS_REQUEST"), "HUMAN_REVIEW"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", appointment_status="TENTATIVE"), "APPOINTMENT_REQUESTED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", appointment_status="TENTATIVE", consultation_status="SCHEDULED"), "APPOINTMENT_CONFIRMED"),  # a scheduled consultation is a confirmed one
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", interaction_state="APPOINTMENT_REQUESTED"), "APPOINTMENT_REQUESTED"),
        (dict(lead_status="BOOKED", qualification_status="QUALIFIED", appointment_status="CONFIRMED", consultation_status="SCHEDULED"), "APPOINTMENT_CONFIRMED"),
        (dict(lead_status="BOOKED", qualification_status="QUALIFIED", appointment_status="CONFIRMED", provider_unassigned=True), "HUMAN_REVIEW"),
        (dict(lead_status="BOOKED", qualification_status="QUALIFIED", appointment_status="CONFIRMED", consultation_status="SCHEDULED", safety_category="EMERGENCY"), "HUMAN_REVIEW"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", appointment_status="CANCELLED"), "QUALIFIED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", interaction_state="APPOINTMENT_CANCELLED"), "QUALIFIED"),
        (dict(lead_status="LOST", qualification_status="PENDING"), "LOST"),
        (dict(lead_status="UNQUALIFIED", qualification_status="UNQUALIFIED"), "LOST"),
        (dict(lead_status="CONVERTED", qualification_status="QUALIFIED", safety_category="EMERGENCY"), "CONVERTED"),
    ],
)
async def test_the_pilot_stage_is_derived_deterministically_from_persisted_states(kw, stage) -> None:
    from app.services.medical_tourism_stages import derive_pilot_stage

    assert derive_pilot_stage(**kw).value == stage


async def test_every_combination_maps_to_exactly_one_pilot_stage() -> None:
    import itertools

    from app.services.medical_tourism_stages import PilotStage, derive_pilot_stage

    seen = set()
    for ls, qs, ur, sc, ia, ap, co, pu in itertools.product(
        ("NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "BOOKED", "LOST", "CONVERTED"),
        ("PENDING", "QUALIFIED", "UNQUALIFIED", "REQUIRES_HUMAN"),
        (None, "EMERGENCY"), (None, "EMERGENCY"),
        (None, "IN_PROGRESS", "QUALIFIED", "ESCALATED", "APPOINTMENT_REQUESTED", "APPOINTMENT_CONFIRMED", "APPOINTMENT_CANCELLED"),
        (None, "TENTATIVE", "CONFIRMED", "CANCELLED"), (None, "SCHEDULED"), (False, True),
    ):
        seen.add(derive_pilot_stage(lead_status=ls, qualification_status=qs, urgency=ur, safety_category=sc, interaction_state=ia,
                                    appointment_status=ap, consultation_status=co, provider_unassigned=pu))
    assert seen <= set(PilotStage) and seen == set(PilotStage)  # total, and every stage is reachable


async def test_the_core_lead_status_enum_is_untouched() -> None:
    from app.models.crm import LeadStatus

    assert [s.value for s in LeadStatus] == ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "BOOKED", "LOST", "CONVERTED"]


# ================================================================================ knowledge & provenance


async def test_knowledge_templates_are_fourteen_marked_placeholders_that_are_never_verified(client) -> None:
    token, tid = await _mt_tenant(client, "Knowledge Co", "knowledge@example.com")
    r = await client.post("/api/v1/medical-tourism/pilot/knowledge/seed", headers=_h(token))
    assert r.status_code == 200 and len(r.json()["created"]) == 14 and r.json()["existing"] == []
    from app.db.session import async_session_maker
    from app.services import medical_tourism_knowledge as mk
    from app.services.knowledge_provenance import PLACEHOLDER_MARKER

    assert {c.key for c in mk.CATEGORIES} == {"BUSINESS_OVERVIEW", "SERVICES", "PROCEDURES", "PROVIDERS", "FACILITIES", "DESTINATIONS", "TREATMENT_PROCESS",
                                              "TRAVEL_PROCESS", "DOCUMENTS", "APPOINTMENTS", "PRICING_POLICY", "FAQ", "ESCALATION_POLICY", "SAFETY_DISCLAIMER"}
    st = await mk.status(async_session_maker, tid)
    assert st["total"] == 14 and st["seeded"] == 14 and st["verified"] == 0 and st["placeholders"] == 14
    from app.services.knowledge_service import KnowledgeService

    for f in await KnowledgeService(async_session_maker).list_files(tid, prefix=mk.PREFIX):
        assert PLACEHOLDER_MARKER in f.content and f.provenance is None
        assert "$" not in f.content and "accredit" not in f.content.lower().replace("accreditation exactly", "")  # no invented facts


async def test_seeding_is_idempotent_and_never_overwrites_a_persons_real_content(client) -> None:
    token, tid = await _mt_tenant(client, "Seed Co", "seed@example.com")
    await client.post("/api/v1/medical-tourism/pilot/knowledge/seed", headers=_h(token))
    from app.db.session import async_session_maker
    from app.services import medical_tourism_knowledge as mk
    from app.services.knowledge_service import KnowledgeService

    svc = KnowledgeService(async_session_maker)
    path = mk.PREFIX + "pricing-policy.md"
    await svc.set_file(tid, path, "Quotes are issued by the finance team within 2 working days.", actor_id=None, provenance="VERIFIED_BUSINESS")
    again = await client.post("/api/v1/medical-tourism/pilot/knowledge/seed", headers=_h(token))
    assert again.json()["created"] == [] and len(again.json()["existing"]) == 14
    kept = await svc.get_file(tid, path)
    assert kept.content.startswith("Quotes are issued") and kept.provenance == "VERIFIED_BUSINESS"
    st = await mk.status(async_session_maker, tid)
    assert st["verified"] == 1 and st["placeholders"] == 13


async def test_provenance_rules_ai_text_and_unmarked_text_are_never_verified() -> None:
    from app.services import knowledge_provenance as kp

    assert kp.is_verified("VERIFIED_BUSINESS", "Real policy text.") is True
    assert kp.is_verified("VERIFIED_BUSINESS", f"{kp.PLACEHOLDER_MARKER} fill me in") is False  # an unfilled template is never fact
    for p in ("AI_GENERATED", "PATIENT_PROVIDED", None):
        assert kp.is_verified(p, "Real-looking text.") is False
    assert kp.validate(None) is None and kp.validate("AI_GENERATED") == "AI_GENERATED"
    with pytest.raises(kp.InvalidProvenanceError):
        kp.validate("TRUSTED")


async def test_editing_a_file_keeps_its_provenance_unless_stated_and_ai_writes_can_never_become_verified(client) -> None:
    token, tid = await _mt_tenant(client, "Prov Co", "prov@example.com")
    from app.db.session import async_session_maker
    from app.services.knowledge_provenance import InvalidProvenanceError
    from app.services.knowledge_service import KnowledgeService

    svc = KnowledgeService(async_session_maker)
    f = await svc.set_file(tid, "medical-tourism/faq.md", "v1", actor_id=None)
    assert f.provenance is None  # a new file with nothing stated
    f = await svc.set_file(tid, "medical-tourism/faq.md", "v2", actor_id=None, provenance="VERIFIED_BUSINESS")
    f = await svc.set_file(tid, "medical-tourism/faq.md", "v3 edited", actor_id=None)  # provenance omitted: kept
    assert f.provenance == "VERIFIED_BUSINESS"
    f = await svc.set_file(tid, "medical-tourism/faq.md", "v4 written by a model", actor_id=None, provenance="AI_GENERATED")
    assert f.provenance == "AI_GENERATED"
    with pytest.raises(InvalidProvenanceError):
        await svc.set_file(tid, "medical-tourism/faq.md", "v5", actor_id=None, provenance="TRUSTED")


async def test_verified_only_retrieval_excludes_placeholders_ai_text_and_unstated_files(client) -> None:
    """The real retrieval service on the test database (deterministic embeddings, no external call)."""
    token, tid = await _mt_tenant(client, "Retrieval Co", "retrieval@example.com")
    from app.db.session import async_session_maker
    from app.services.knowledge_provenance import PLACEHOLDER_MARKER
    from app.services.knowledge_retrieval_service import KnowledgeRetrievalService
    from app.services.knowledge_service import KnowledgeService

    svc = KnowledgeService(async_session_maker)
    retrieval = KnowledgeRetrievalService(async_session_maker, svc)
    await svc.set_file(tid, "medical-tourism/pricing-policy.md", "Quotes are issued by the finance team.", actor_id=None, provenance="VERIFIED_BUSINESS")
    await svc.set_file(tid, "medical-tourism/faq.md", "Quotes are issued by finance, a model wrote this.", actor_id=None, provenance="AI_GENERATED")
    await svc.set_file(tid, "medical-tourism/services.md", "Quotes are issued by finance, provenance unstated.", actor_id=None)
    await svc.set_file(tid, "medical-tourism/destinations.md", f"{PLACEHOLDER_MARKER} Quotes are issued by finance.", actor_id=None, provenance="VERIFIED_BUSINESS")
    everything = await retrieval.search(tid, "quotes issued by finance", top_k=20, score_threshold=-1.0, path_prefix="medical-tourism/")
    verified = await retrieval.search(tid, "quotes issued by finance", top_k=20, score_threshold=-1.0, path_prefix="medical-tourism/", verified_only=True)
    assert {r.file_path for r in everything} == {
        "medical-tourism/pricing-policy.md", "medical-tourism/faq.md", "medical-tourism/services.md", "medical-tourism/destinations.md",
    }
    assert {r.file_path for r in verified} == {"medical-tourism/pricing-policy.md"}  # no AI text, no unstated file, no unfilled template
    assert {r.provenance for r in verified} == {"VERIFIED_BUSINESS"}
    assert {r.provenance for r in everything} == {"VERIFIED_BUSINESS", "AI_GENERATED", None}  # provenance is reported with every result


# ================================================================================ readiness, blueprint, workforce


async def test_readiness_is_honest_the_workforce_is_specified_not_deployed_and_the_halla_gap_is_stated(client) -> None:
    token, _ = await _mt_tenant(client, "Ready Co", "ready@example.com")
    r = (await client.get("/api/v1/medical-tourism/pilot/readiness", headers=_h(token))).json()
    assert r["workforce_status"] == "SPECIFIED_NOT_DEPLOYED" and r["ready_for_live_patients"] is False
    assert any("not deployed" in b for b in r["blockers"]) and any("No active providers" in b for b in r["blockers"])
    assert "does not control what Halla's voice agents say" in r["halla_side_gap"]
    bp = (await client.get("/api/v1/medical-tourism/pilot/blueprint", headers=_h(token))).json()
    assert [a["key"] for a in bp["ai_workforce"]["agents"]] == ["receptionist_intake", "qualification", "follow_up_coordination"]
    assert all(a["deployment_status"] == "SPECIFIED_NOT_DEPLOYED" and "diagnose" in a["never"] for a in bp["ai_workforce"]["agents"])
    assert len(bp["knowledge_categories"]) == 14 and len(bp["customer_journey"]) == 9
    assert bp["analytics"]["never_aggregated"] == ["medical_history_summary", "insurance_notes"]


async def test_seeding_and_provider_assignment_need_the_manage_permission(client) -> None:
    token, _ = await _mt_tenant(client, "Rbac Co", "rbac@example.com")
    from app.models.rbac import Role

    reader = await _role_token(client, token, "rbacreader@example.com", Role.READ_ONLY)
    assert (await client.post("/api/v1/medical-tourism/pilot/knowledge/seed", headers=_h(reader))).status_code == 403
    assert (await client.put(f"/api/v1/medical-tourism/patient-leads/{uuid.uuid4()}/provider", json={"provider_id": str(uuid.uuid4())}, headers=_h(reader))).status_code == 403
    assert (await client.get("/api/v1/medical-tourism/pilot/readiness", headers=_h(reader))).status_code == 200  # reading is allowed
    assert (await client.get("/api/v1/medical-tourism/pilot/readiness")).status_code in (401, 403)  # unauthenticated is not


# ================================================================================ dashboard


async def test_the_dashboard_reports_derived_stages_escalations_conversion_and_follow_up(client) -> None:
    token, tid = await _mt_tenant(client, "Dash Co", "dash@example.com")
    cat = await _catalog(client, token)
    full = dict(procedure_id=cat["knee"]["id"], preferred_destination_country="AE", travel_start_date=FUTURE, has_insurance=True,
                preferred_language="en", inquiry_type="TREATMENT_ENQUIRY", contact_consent=True)
    qualified = await _lead(client, token)
    await _patient(client, token, qualified, **full)
    await _qualify(client, token, qualified)
    emergency = await _lead(client, token, description="severe bleeding that won't stop", urgency="EMERGENCY")
    await _patient(client, token, emergency, **full)
    await _qualify(client, token, emergency)
    fresh = await _lead(client, token)
    await _patient(client, token, fresh, preferred_destination_country="AE")
    converted = await _lead(client, token)
    await _patient(client, token, converted, **full)
    from sqlalchemy import update

    from app.db.session import async_session_maker
    from app.models.crm import Lead

    async with async_session_maker() as s:
        await s.execute(update(Lead).where(Lead.id == uuid.UUID(converted)).values(status="CONVERTED"))
        await s.execute(update(Lead).where(Lead.id == uuid.UUID(fresh)).values(created_at=datetime.now(timezone.utc) - timedelta(hours=30)))
        await s.commit()
    ops = (await client.get("/api/v1/business-builder/operations", headers=_h(token))).json()
    text = str(ops)
    assert "severe bleeding" not in text  # no patient words anywhere in the dashboard payload
    metrics = {m["key"]: m["value"] for sec in _all_metric_lists(ops) for m in sec}
    assert metrics["patient_leads"] == 4
    assert metrics["mt_qualified"] == 1 and metrics["mt_human_review"] == 1 and metrics["mt_new"] == 1 and metrics["mt_conversions"] == 1
    assert metrics["mt_escalations"] == 1 and metrics["mt_conversion_rate"] == 25.0
    assert metrics["mt_appointments_requested"] == 0 and metrics["mt_appointments_confirmed"] == 0
    breakdowns = {b["key"]: {i["label"]: i["value"] for i in b["items"]} for b in _all_breakdowns(ops)}
    assert breakdowns["mt_pilot_stages"]["Human review"] == 1 and breakdowns["mt_pilot_stages"]["Converted"] == 1
    assert breakdowns["mt_follow_up"]["First contact overdue (24h)"] == 1
    assert breakdowns["top_procedures"]["Knee replacement"] == 3  # the fresh enquiry named no treatment
    assert breakdowns["top_destinations"]["AE"] == 4


def _all_metric_lists(ops: dict):
    found = []

    def walk(node):
        if isinstance(node, dict):
            if isinstance(node.get("metrics"), list) and node["metrics"] and "key" in node["metrics"][0] and "value" in node["metrics"][0]:
                found.append(node["metrics"])
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    walk(ops)
    return found


def _all_breakdowns(ops: dict):
    found = []

    def walk(node):
        if isinstance(node, dict):
            if isinstance(node.get("breakdowns"), list):
                found.extend(node["breakdowns"])
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    walk(ops)
    return found


# ================================================================================ I. tenant isolation & logging


async def test_tenants_never_see_each_others_patient_leads_stages_or_providers(client) -> None:
    a_token, a_tid = await _mt_tenant(client, "Tenant A", "a@example.com")
    b_token, b_tid = await _mt_tenant(client, "Tenant B", "b@example.com")
    cat_a = await _catalog(client, a_token)
    lead_a = await _lead(client, a_token)
    pl_a = (await _patient(client, a_token, lead_a, procedure_id=cat_a["knee"]["id"], medical_history_summary=HEALTH_MARKER, medical_info_consent=True)).json()["patient_lead"]
    assert (await client.get("/api/v1/medical-tourism/patient-leads", headers=_h(b_token))).json()["total"] == 0
    assert (await client.get(f"/api/v1/medical-tourism/patient-leads/{pl_a['id']}", headers=_h(b_token))).status_code == 404
    assert (await client.get(f"/api/v1/medical-tourism/leads/{lead_a}/operations", headers=_h(b_token))).status_code == 404
    assert (await client.put(f"/api/v1/medical-tourism/patient-leads/{pl_a['id']}/provider", json={"provider_id": cat_a["gulf"]["id"]}, headers=_h(b_token))).status_code == 404
    cat_b = await _catalog(client, b_token)
    cross = await client.put(f"/api/v1/medical-tourism/patient-leads/{pl_a['id']}/provider", json={"provider_id": cat_b["gulf"]["id"]}, headers=_h(a_token))
    assert cross.status_code == 404  # another tenant's provider can never be attached
    r_b = (await client.get("/api/v1/medical-tourism/pilot/readiness", headers=_h(b_token))).json()
    assert r_b["patient_leads"] == 0 and r_b["providers"] == 1
    # the safety flag and the policy event stay inside the tenant that raised them
    emergency = await _lead(client, a_token, description="can't breathe")
    await _patient(client, a_token, emergency)
    await _qualify(client, a_token, emergency)
    assert await _events(b_tid, "lead.review_required") == [] and await _events(a_tid, "lead.review_required")


async def test_no_health_text_reaches_the_logs_during_intake_qualification_and_classification(client, caplog, capsys) -> None:
    """Application logs at the level production runs (INFO and above), both stdlib logging and the structured stdout stream.
    (The SQL driver's own DEBUG tracing is not an application log and is off in production.)"""
    token, _ = await _mt_tenant(client, "Logs Co", "logs@example.com")
    capsys.readouterr()
    with caplog.at_level(logging.INFO):
        lead = await _lead(client, token, description=f"chest pain {HEALTH_MARKER}")
        r = await _patient(client, token, lead, medical_history_summary=f"{HEALTH_MARKER} warfarin", medical_info_consent=True, insurance_notes=HEALTH_MARKER)
        assert r.status_code == 200
        await _qualify(client, token, lead)
        await client.get("/api/v1/medical-tourism/patient-leads", headers=_h(token))
        await client.get("/api/v1/business-builder/operations", headers=_h(token))
    out = capsys.readouterr().out
    assert HEALTH_MARKER not in caplog.text and "warfarin" not in caplog.text
    assert HEALTH_MARKER not in out and "warfarin" not in out and "chest pain" not in out.lower()


# ================================================================================ knowledge/consent data stays out of Halla


async def test_the_halla_business_configuration_carries_no_patient_data_and_asks_for_no_clinical_information(client) -> None:
    token, _ = await _mt_tenant(client, "Config Co", "config@example.com")
    lead = await _lead(client, token)
    await _patient(client, token, lead, medical_history_summary=HEALTH_MARKER, medical_info_consent=True)
    from app.services.halla_integration_service import build_halla_workforce_config
    from app.services.medical_tourism_operations import _workforce_context

    tenant = uuid.UUID((await client.get("/api/v1/users/me", headers=_h(token))).json()["tenant_id"])
    ctx = await _workforce_context(tenant)
    body = build_halla_workforce_config({"business_name": "X", "services": ctx["services"], "qualification_fields": ctx["qualification_fields"],
                                         "escalation_triggers": ctx["escalation_triggers"], "booking_rules": ctx["booking_rules"]})
    blob = str(body).lower()
    assert HEALTH_MARKER.lower() not in blob and "medical history" not in blob
    assert body["autoTransferEnabled"] is True and any("emergency" in t.lower() for t in body["escalationTriggers"])
    assert any("never ask for diagnoses" in r.lower() for r in body["bookingRules"])
