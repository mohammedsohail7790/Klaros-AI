"""Medical Tourism qualification policy: deterministic rules, registered as a vertical override of generic qualification.

Why a policy and not a change to generic scoring
------------------------------------------------
Generic scoring (`scoring.py`) was written for home-services businesses: it ADDS points for urgency, including
`Urgency.EMERGENCY` (+25). For a medical enquiry that is wrong — an emergency is not a better sales lead, it is a person
who needs a human and emergency services. Rather than change the engine every other vertical relies on, this module
registers a policy (see `qualification_policies.py`) that applies only to tenants with the Medical Tourism module
enabled, and the generic path is unchanged for everyone else.

Rules (all deterministic; nothing here is a clinical judgement)
---------------------------------------------------------------
1. SAFETY FIRST. If the safety classifier finds anything other than a normal enquiry — or the patient declared an
   emergency, or the lead's urgency is EMERGENCY — the lead goes to a person (qualification REQUIRES_HUMAN). It is never
   QUALIFIED, never gets a positive commercial score (emergency ⇒ score 0), and a `lead.review_required` event is
   published. This applies even to a lead that was already decided (`force`).
2. The patient has declined to be contacted (`contact_consent` is False) ⇒ a person decides; nobody contacts them.
3. The treatment requested is not something this business offers (a procedure that no active provider offers) ⇒ a
   person decides. The policy never marks a lead UNQUALIFIED automatically: a real person is never discarded by a rule.
4. QUALIFIED only when every required item is present AND the enquiry is a genuine treatment enquiry AND the commercial
   score reaches the threshold. Otherwise the lead stays PENDING, with the missing items named in the reason.

Commercial score (0-100), documented so it can be reviewed with the business. Urgency never adds points.
    contact route present (phone or email) .......... 15      contact consent given ............ 5
    procedure offered by an active provider ......... 20      free-text service only ........... 10
    destination stated .............................. 10      ...and a provider serves it ...... +5
    travel window stated ............................ 10      insurance or budget stated ....... 10
    preferred language stated ....................... 5       genuine treatment enquiry ........ 15
Required for QUALIFIED: contact route, a service or procedure, genuine treatment enquiry, score >= 60.

No patient text appears in any reason, event or log produced here — only labels.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from typing import Any

import structlog
from sqlalchemy import select

from app.models.crm import LeadStatus, QualificationStatus
from app.models.medical_tourism import (
    PatientLead,
    Procedure,
    ProcedureStatus,
    Provider,
    ProviderProcedure,
    ProviderProcedureStatus,
    ProviderStatus,
)
from app.services.medical_tourism_safety import SafetyCategory, SafetyResult, classify_many
from app.services.qualification_policies import QualificationDecision, register_qualification_policy

logger = structlog.get_logger(__name__)

POLICY_VERSION = "mt-policy-v1"
QUALIFIED_THRESHOLD = 60

INQUIRY_TYPES = ("GENERAL_INFORMATION", "TREATMENT_ENQUIRY", "QUOTE_REQUEST", "APPOINTMENT_REQUEST", "TRAVEL_LOGISTICS", "OTHER")
GENUINE_INQUIRY_TYPES = frozenset({"TREATMENT_ENQUIRY", "QUOTE_REQUEST", "APPOINTMENT_REQUEST"})
URGENCY_TYPES = ("ROUTINE", "PLANNED", "URGENT", "EMERGENCY")
CONTACT_PREFERENCES = ("PHONE", "EMAIL", "MESSAGING", "ANY")


@dataclass(frozen=True)
class QualificationInput:
    has_contact_route: bool
    contact_consent: bool | None = None
    procedure_selected: bool = False
    procedure_offered: bool | None = None  # None = not applicable (no procedure selected)
    service_text_given: bool = False
    destination: str | None = None
    destination_served: bool | None = None
    travel_start_date: date | None = None
    has_insurance: bool | None = None
    budget_range: str | None = None
    preferred_language: str | None = None
    inquiry_type: str | None = None
    urgency_type: str | None = None
    lead_urgency: str | None = None
    safety: SafetyResult | None = None
    today: date = field(default_factory=lambda: datetime.now(timezone.utc).date())


@dataclass(frozen=True)
class Evaluation:
    qualification_status: str
    score: int
    reason: str
    human_review: bool
    emergency: bool
    safety_category: str | None
    missing: tuple[str, ...]
    reason_code: str


def _is_emergency(inp: QualificationInput) -> bool:
    return bool(
        (inp.safety is not None and inp.safety.category == SafetyCategory.EMERGENCY and inp.safety.severity == "critical")
        or (inp.urgency_type or "").upper() == "EMERGENCY"
        or (inp.lead_urgency or "").upper() == "EMERGENCY"
    )


def evaluate(inp: QualificationInput) -> Evaluation:
    """Pure: the same inputs always give the same answer. No I/O, no text."""
    points = 0
    parts: list[str] = []
    missing: list[str] = []

    if inp.has_contact_route:
        points += 15
        parts.append("contact route (+15)")
    else:
        missing.append("a phone number or email")
    if inp.contact_consent:
        points += 5
        parts.append("contact consent (+5)")
    if inp.procedure_selected and inp.procedure_offered:
        points += 20
        parts.append("offered procedure (+20)")
    elif inp.service_text_given and not inp.procedure_selected:
        points += 10
        parts.append("service named (+10)")
    elif not inp.procedure_selected and not inp.service_text_given:
        missing.append("the treatment of interest")
    if inp.destination:
        points += 10
        parts.append("destination (+10)")
        if inp.destination_served:
            points += 5
            parts.append("destination served (+5)")
    else:
        missing.append("a preferred destination")
    if inp.travel_start_date and inp.travel_start_date >= inp.today:
        points += 10
        parts.append("travel window (+10)")
    else:
        missing.append("a travel window")
    if inp.has_insurance is not None or inp.budget_range:
        points += 10
        parts.append("funding stated (+10)")
    if inp.preferred_language:
        points += 5
        parts.append("language (+5)")
    genuine = (inp.inquiry_type or "").upper() in GENUINE_INQUIRY_TYPES
    if genuine:
        points += 15
        parts.append("treatment enquiry (+15)")
    points = max(0, min(100, points))

    safety = inp.safety
    safety_label = safety.category.value if safety is not None and safety.matched else None

    # 1. SAFETY FIRST — before any commercial consideration.
    emergency = _is_emergency(inp)
    if emergency or (safety is not None and safety.matched):
        label = "emergency" if emergency else (safety.category.value.lower().replace("_", " ") if safety else "safety")
        score = 0 if emergency else points
        return Evaluation(
            qualification_status=QualificationStatus.REQUIRES_HUMAN,
            score=score,
            reason=(
                f"{POLICY_VERSION}: {label} language detected — routed to a person. "
                + ("No commercial score applies to an emergency. " if emergency else "")
                + "Not qualified automatically."
            ),
            human_review=True,
            emergency=emergency,
            safety_category=(SafetyCategory.EMERGENCY.value if emergency else safety_label),
            missing=tuple(missing),
            reason_code="EMERGENCY" if emergency else (safety.category.value if safety else "SAFETY"),
        )

    # 2. The patient has declined contact.
    if inp.contact_consent is False:
        return Evaluation(
            QualificationStatus.REQUIRES_HUMAN, points,
            f"{POLICY_VERSION}: the patient has not consented to be contacted — a person must decide; do not contact.",
            True, False, None, tuple(missing), "CONTACT_NOT_PERMITTED",
        )

    # 3. Something this business does not offer: a person decides, the rule never discards the lead.
    if inp.procedure_selected and inp.procedure_offered is False:
        return Evaluation(
            QualificationStatus.REQUIRES_HUMAN, points,
            f"{POLICY_VERSION}: the requested procedure is not offered by any active provider — a person must review.",
            True, False, None, tuple(missing), "PROCEDURE_NOT_OFFERED",
        )

    # 4. QUALIFIED only with every required item, a genuine treatment enquiry and enough score.
    required_missing = [m for m in missing if m in ("a phone number or email", "the treatment of interest")]
    if not genuine:
        required_missing.append("a treatment enquiry (not general information)")
    if not required_missing and points >= QUALIFIED_THRESHOLD:
        return Evaluation(
            QualificationStatus.QUALIFIED, points,
            f"{POLICY_VERSION}: score {points}/100 ({', '.join(parts)}). Meets the pilot's qualification criteria.",
            False, False, None, tuple(missing), "QUALIFIED",
        )
    need = required_missing or missing
    return Evaluation(
        QualificationStatus.PENDING, points,
        f"{POLICY_VERSION}: score {points}/100"
        + (f"; still needed: {', '.join(need)}" if need else f"; below the {QUALIFIED_THRESHOLD}-point threshold")
        + ". More information is needed before this lead can be qualified.",
        False, False, None, tuple(missing), "MORE_INFORMATION_NEEDED",
    )


# ---------------------------------------------------------------------------------------------------- database layer


async def gather_input(session, tenant_id: uuid.UUID, lead, patient: PatientLead | None) -> tuple[QualificationInput, list[str]]:
    """Facts about one lead for `evaluate`. Reads only; the patient's free text is classified in memory and dropped."""
    provider_rows = (
        await session.execute(
            select(Provider.id, Provider.name, Provider.practitioner_name, Provider.country).where(
                Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE
            )
        )
    ).all()
    names = [n for _, name, practitioner, _ in provider_rows for n in (name, practitioner) if n]

    procedure_selected = bool(patient and patient.procedure_id)
    offered: bool | None = None
    served: bool | None = None
    destination = (patient.preferred_destination_country if patient else None) or None
    if procedure_selected:
        active_proc = (
            await session.execute(
                select(Procedure.id).where(
                    Procedure.tenant_id == tenant_id, Procedure.id == patient.procedure_id, Procedure.status == ProcedureStatus.ACTIVE
                )
            )
        ).scalar_one_or_none()
        offering_providers = set(
            (
                await session.execute(
                    select(ProviderProcedure.provider_id).where(
                        ProviderProcedure.tenant_id == tenant_id,
                        ProviderProcedure.procedure_id == patient.procedure_id,
                        ProviderProcedure.status == ProviderProcedureStatus.ACTIVE,
                    )
                )
            ).scalars().all()
        )
        active_ids = {pid for pid, *_ in provider_rows}
        offering_active = offering_providers & active_ids
        offered = bool(active_proc is not None and offering_active)
        if destination:
            served = any(country == destination for pid, _, _, country in provider_rows if pid in offering_active)

    texts = [lead.description, lead.service_requested, patient.medical_history_summary if patient else None]
    safety = classify_many(texts, known_provider_names=names)
    inp = QualificationInput(
        has_contact_route=bool((lead.phone or "").strip() or (lead.email or "").strip()),
        contact_consent=patient.contact_consent if patient else None,
        procedure_selected=procedure_selected,
        procedure_offered=offered,
        service_text_given=bool((lead.service_requested or "").strip()),
        destination=destination,
        destination_served=served,
        travel_start_date=patient.travel_start_date if patient else None,
        has_insurance=patient.has_insurance if patient else None,
        budget_range=patient.budget_range if patient else None,
        preferred_language=patient.preferred_language if patient else None,
        inquiry_type=patient.inquiry_type if patient else None,
        urgency_type=patient.urgency_type if patient else None,
        lead_urgency=lead.urgency,
        safety=safety,
    )
    return inp, names


async def apply_policy(session, tenant_id: uuid.UUID, lead, generic_result: Any) -> QualificationDecision | None:
    """Registered as the Medical Tourism qualification policy. Applies to every lead of a tenant that has the module
    enabled (the enabled-vertical lookup is done by the caller)."""
    patient = (
        await session.execute(select(PatientLead).where(PatientLead.tenant_id == tenant_id, PatientLead.lead_id == lead.id))
    ).scalar_one_or_none()
    inp, _ = await gather_input(session, tenant_id, lead, patient)
    ev = evaluate(inp)

    events: list[tuple[str, dict[str, Any]]] = []
    if ev.safety_category and patient is not None:
        patient.safety_category = ev.safety_category
        patient.safety_flagged_at = datetime.now(timezone.utc)
    if ev.human_review and ev.reason_code not in ("MORE_INFORMATION_NEEDED",):
        events.append(
            (
                "lead.review_required",
                {
                    "category": ev.reason_code,
                    "severity": (inp.safety.severity if inp.safety and inp.safety.matched else "high") if not ev.emergency else "critical",
                    "source": "medical_tourism_policy",
                },
            )
        )
    logger.info("mt_qualification_policy_applied", lead_id=str(lead.id), outcome=ev.qualification_status, code=ev.reason_code)
    return QualificationDecision(
        score=ev.score,
        qualification_status=ev.qualification_status,
        reason=ev.reason,
        lead_status=LeadStatus.QUALIFIED if ev.qualification_status == QualificationStatus.QUALIFIED else None,
        version=POLICY_VERSION,
        force=bool(ev.safety_category),
        events=events,
    )


register_qualification_policy("medical_tourism", apply_policy)


async def requalify(bus, tenant_id: uuid.UUID, lead_id: uuid.UUID) -> None:
    """Re-run qualification for a lead once its patient record exists (the automatic run on `lead.created` can land before
    the extension row does). Never raises into intake: a failure is logged by type only and the lead stays as created."""
    try:
        from app.db.session import async_session_maker
        from app.services.enrichment_service import LeadEnrichmentService
        from app.services.qualification_service import LeadQualificationService

        await LeadQualificationService(async_session_maker, bus, LeadEnrichmentService(async_session_maker)).qualify(tenant_id, lead_id)
    except Exception as exc:  # noqa: BLE001
        logger.error("mt_requalify_failed", lead_id=str(lead_id), error_type=type(exc).__name__)


async def on_interaction_text(session, tenant_id: uuid.UUID, lead, text: str, event_type: str):
    """Safety gate on what an AI conversation reported (Halla's call summary). Anything other than a normal enquiry sends the
    lead to a person and can never leave it QUALIFIED; an emergency also removes any commercial score. The summary is
    classified in memory and not kept: only a category label is stored."""
    from app.services.vertical_hooks import HookResult

    patient = (
        await session.execute(select(PatientLead).where(PatientLead.tenant_id == tenant_id, PatientLead.lead_id == lead.id))
    ).scalar_one_or_none()
    names = (
        await session.execute(select(Provider.name, Provider.practitioner_name).where(Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE))
    ).all()
    known = [n for row in names for n in row if n]
    r = classify_many([text], known_provider_names=known)
    if not r.matched:
        return None
    emergency = r.category == SafetyCategory.EMERGENCY and r.severity == "critical"
    if patient is not None:
        patient.safety_category = r.category.value
        patient.safety_flagged_at = datetime.now(timezone.utc)
    if lead.status not in (LeadStatus.CONVERTED, LeadStatus.LOST):
        lead.qualification_status = QualificationStatus.REQUIRES_HUMAN
        if lead.status == LeadStatus.QUALIFIED:
            lead.status = LeadStatus.CONTACTED  # a safety hand-over is never left looking like a qualified sales lead
    if emergency:
        lead.lead_score = 0
        lead.score_reason = f"{POLICY_VERSION}: emergency language reported in a conversation — routed to a person; no commercial score applies."
    logger.info("mt_interaction_safety_flag", lead_id=str(lead.id), category=r.category.value, severity=r.severity, source_event=event_type)
    return HookResult(
        f"SAFETY_FLAG:{r.category.value}",
        events=[("lead.review_required", {"category": r.category.value, "severity": r.severity, "source": "interaction_summary"})],
    )


def _register_interaction_hook() -> None:
    from app.services.vertical_hooks import register_interaction_text_hook

    register_interaction_text_hook("medical_tourism", on_interaction_text)


_register_interaction_hook()
