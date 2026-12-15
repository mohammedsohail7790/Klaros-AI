"""Medical Tourism: the operational layer on top of the existing domain models —
provider matching for a lead, a lead's operating context (timeline + next action),
and the metrics this module contributes to the Business Operations console.

Nothing here adds a table or a second source of truth: every figure and every match
is derived from the existing Provider / Procedure / ProviderProcedure /
ProviderCredential / PatientLead / Consultation / Appointment / AuditLog rows.
Matching is deterministic and explains itself; it never invents a provider
capability and never sends, books or contacts anything.
"""

from __future__ import annotations

import re
import uuid

from app.services import pilot_safety as _pilot_safety
from collections import Counter
from typing import Any

from sqlalchemy import func, select

from app.db.session import async_session_maker, set_tenant_context
from app.models.audit_log import AuditLog
from app.models.crm import Appointment, Lead
from app.models.medical_tourism import (
    Consultation,
    CredentialStatus,
    PatientLead,
    Procedure,
    ProcedureStatus,
    Provider,
    ProviderCredential,
    ProviderProcedure,
    ProviderProcedureStatus,
    ProviderStatus,
    ReferralCommission,
)
<<<<<<< Updated upstream
=======
from app.services import medical_tourism_pilot as _pilot
from app.services.medical_tourism_stages import STAGE_LABELS, STAGE_ORDER, follow_up_status, load_pilot_states, stage_counts
>>>>>>> Stashed changes
from app.services.operations_providers import (
    register_lead_context_provider,
    register_operations_provider,
    register_workforce_context_provider,
)

_STOP = {"the", "and", "for", "with", "from", "need", "want", "would", "like", "please", "about", "have", "some", "that", "this", "your", "interested"}


def _tokens(text: str | None) -> set[str]:
    return {t for t in re.findall(r"[a-z]{4,}", (text or "").lower()) if t not in _STOP}


def _humanize_source(source: str) -> str:
    return {"WEB": "your website", "CHAT": "website chat", "PHONE": "a phone call"}.get(source, source.replace("_", " ").lower())


async def match_providers(tenant_id: uuid.UUID, lead_id: uuid.UUID) -> dict[str, Any] | None:
    """Suggest configured providers for a patient lead. Returns None when the lead has
    no patient context (it is not a patient lead)."""
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        lead = (await session.execute(select(Lead).where(Lead.id == lead_id, Lead.tenant_id == tenant_id))).scalar_one_or_none()
        patient = (
            await session.execute(select(PatientLead).where(PatientLead.lead_id == lead_id, PatientLead.tenant_id == tenant_id))
        ).scalar_one_or_none()
        if lead is None or patient is None:
            return None

        procedures = (
            await session.execute(select(Procedure).where(Procedure.tenant_id == tenant_id, Procedure.status == ProcedureStatus.ACTIVE))
        ).scalars().all()
        by_id = {p.id: p for p in procedures}

        target: list[Procedure] = []
        basis_source: str | None = None
        if patient.procedure_id and patient.procedure_id in by_id:
            target, basis_source = [by_id[patient.procedure_id]], "stated"
        else:
            words = _tokens(lead.service_requested) | _tokens(lead.description) | _tokens(patient.medical_history_summary)
            for p in procedures:
                if _tokens(p.name) & words:
                    target.append(p)
            if target:
                basis_source = "inferred from the enquiry text"

        providers = (
            await session.execute(select(Provider).where(Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE))
        ).scalars().all()
        # Only a provider that is currently VERIFIED can be matched or referred to: an unverified clinic is never presented as a vetted partner.
        from app.services import mt_referrals

        providers = [p for p in providers if await mt_referrals.provider_is_referable(session, tenant_id, p)]
        offerings = (
            await session.execute(
                select(ProviderProcedure).where(
                    ProviderProcedure.tenant_id == tenant_id, ProviderProcedure.status == ProviderProcedureStatus.ACTIVE
                )
            )
        ).scalars().all()
        verified = dict(
            (
                await session.execute(
                    select(ProviderCredential.provider_id, func.count())
                    .where(ProviderCredential.tenant_id == tenant_id, ProviderCredential.status == CredentialStatus.VERIFIED)
                    .group_by(ProviderCredential.provider_id)
                )
            ).all()
        )

    country = patient.preferred_destination_country
    target_ids = {p.id for p in target}
    matches: list[dict[str, Any]] = []
    for prov in providers:
        mine = [o for o in offerings if o.provider_id == prov.id and o.procedure_id in target_ids]
        in_country = bool(country) and prov.country == country
        if not mine and not (in_country and not target_ids):
            continue
        reasons: list[str] = []
        score = 0
        offers = []
        for o in mine:
            name = by_id[o.procedure_id].name
            price = f" (est. {o.estimated_price} {o.currency or ''})".replace(" )", ")") if o.estimated_price is not None else ""
            offers.append(name + price)
        if mine:
            score += 3
            reasons.append("Offers " + ", ".join(offers))
        if in_country:
            score += 2
            reasons.append(f"Located in {prov.country}" + (f" ({prov.city})" if prov.city else ""))
        elif country and mine:
            reasons.append(f"Located in {prov.country}, not the preferred {country}")
        if verified.get(prov.id):
            score += 1
            reasons.append(f"{verified[prov.id]} verified credential{'s' if verified[prov.id] != 1 else ''}")
        fit = "STRONG" if mine and (in_country or not country) else "PARTIAL"
        matches.append(
            {
                "provider_id": str(prov.id), "name": prov.name,
                "location": ", ".join(x for x in [prov.city, prov.country] if x),
                "score": score, "fit": fit, "reasons": reasons, "offerings": offers,
            }
        )
    matches.sort(key=lambda m: (-m["score"], m["name"]))

    none_reason = None
    if not matches:
        if not target_ids and not country:
            none_reason = "This enquiry names no treatment or destination Klaros can match on yet."
        elif target_ids:
            none_reason = "No verified provider offers " + ", ".join(p.name for p in target) + " yet — verify a provider and add an offering."
        else:
            none_reason = f"No verified provider is configured in {country}."
    return {
        "basis": {
            "procedures": [p.name for p in target],
            "procedure_source": basis_source,
            "destination_country": country,
            "criteria": ["Provider currently verified", "Treatment offered (active offering)", "Destination country", "Verified credentials"],
        },
        "matches": matches,
        "none_reason": none_reason,
    }


_TOOL_LABEL = {
    "crm.create_lead": "Lead created",
    "crm.update_lead": "Lead updated",
    "crm.qualify_lead": "Qualification recorded",
    "crm.ai_qualify_lead_advisory": "AI qualification advisory generated",
    "crm.create_appointment": "Appointment booked",
    "crm.cancel_appointment": "Appointment cancelled",
    "crm.reschedule_appointment": "Appointment rescheduled",
    "crm.create_note": "Note added",
    "marketing.enroll_lead_in_nurture": "Enrolled in a nurture sequence",
}
_ACTOR = {"AI": "by AI", "USER": "by a team member", "SYSTEM": "automatically"}


async def lead_operations(tenant_id: uuid.UUID, lead_id: uuid.UUID) -> dict[str, Any] | None:
    matched = await match_providers(tenant_id, lead_id)
    if matched is None:
        return None
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        lead = (await session.execute(select(Lead).where(Lead.id == lead_id, Lead.tenant_id == tenant_id))).scalar_one()
        patient = (await session.execute(select(PatientLead).where(PatientLead.lead_id == lead_id))).scalar_one()
        procedure = (
            (await session.execute(select(Procedure).where(Procedure.id == patient.procedure_id))).scalar_one_or_none()
            if patient.procedure_id
            else None
        )
        consults = (
            await session.execute(
                select(Consultation, Provider.name)
                .join(Appointment, Appointment.id == Consultation.appointment_id)
                .join(Provider, Provider.id == Consultation.provider_id)
                .where(Appointment.lead_id == lead_id, Consultation.tenant_id == tenant_id)
                .order_by(Consultation.created_at)
            )
        ).all()
        audits = (
            await session.execute(
                select(AuditLog)
                .where(AuditLog.tenant_id == tenant_id, AuditLog.entity_id == lead_id)
                .order_by(AuditLog.created_at)
            )
        ).scalars().all()

    timeline: list[dict[str, Any]] = [
        {"at": lead.created_at.isoformat(), "kind": "received", "text": f"Lead received from {_humanize_source(lead.source)}"}
    ]
    for a in audits:
        label = _TOOL_LABEL.get(a.tool or a.action)
        if label is None or (a.tool == "crm.create_lead" and a.result == "success"):
            continue
        suffix = "" if a.result == "success" else " (failed)"
        timeline.append({"at": a.created_at.isoformat(), "kind": "action", "text": f"{label} {_ACTOR.get(a.actor_type, '')}".strip() + suffix})
    for c, pname in consults:
        timeline.append({"at": c.created_at.isoformat(), "kind": "consultation", "text": f"Consultation {c.status.lower()} with {pname}"})
    timeline.sort(key=lambda t: t["at"])

    # The next action: only things a person can actually do in Klaros today.
    top = matched["matches"][0] if matched["matches"] else None
    if lead.status == "NEW":
        nxt = {"text": "Review this enquiry and contact the patient, then mark the lead as contacted.", "route": None, "state": "READY"}
    elif consults:
        nxt = {"text": "Follow the consultation and record any referral.", "route": "/medical-tourism/referrals", "state": "READY"}
    elif top:
        nxt = {"text": f"Schedule a consultation — {top['name']} is the closest match.", "route": "/medical-tourism/consultations", "state": "READY"}
    else:
        nxt = {"text": matched["none_reason"] or "Add a provider that can handle this enquiry.", "route": "/medical-tourism/providers", "state": "CONFIGURATION_REQUIRED"}

    return {
        "patient": {
            "treatment": procedure.name if procedure else None,
            "destination_country": patient.preferred_destination_country,
            # The text itself is not part of this operating view: only whether it exists and was consented to. A person who
            # manages the module reads it from the single patient record (GET /medical-tourism/patient-leads/{id}).
            "has_medical_history": bool(patient.medical_history_summary),
            "medical_info_consent": patient.medical_info_consent,
            "travel_start": patient.travel_start_date.isoformat() if patient.travel_start_date else None,
            "travel_end": patient.travel_end_date.isoformat() if patient.travel_end_date else None,
            "has_insurance": patient.has_insurance,
            "has_insurance_notes": bool(patient.insurance_notes),  # free text can carry health detail: shown only on the single patient record
        },
        "matching": matched,
        "consultations": [
            {"id": str(c.id), "provider": pname, "status": c.status, "notes": c.notes, "created_at": c.created_at.isoformat()}
            for c, pname in consults
        ],
        "timeline": timeline,
        "next_action": nxt,
    }


async def _operations(tenant_id: uuid.UUID) -> dict[str, Any]:
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)

        async def count(model, *where):
            return int((await session.execute(select(func.count()).select_from(model).where(model.tenant_id == tenant_id, *where))).scalar_one())

        providers = await count(Provider, Provider.status == ProviderStatus.ACTIVE)
        procedures = await count(Procedure, Procedure.status == ProcedureStatus.ACTIVE)
        offerings = await count(ProviderProcedure, ProviderProcedure.status == ProviderProcedureStatus.ACTIVE)
        # Every lead is a patient enquiry here — the same population the patient
        # board lists (mt_pipeline.build_pipeline). Counting only leads that have
        # an intake record made this figure disagree with the board.
        patients = await count(Lead)
        commissions = await count(ReferralCommission)
        consult_rows = (
            await session.execute(
                select(Consultation.status, func.count()).where(Consultation.tenant_id == tenant_id).group_by(Consultation.status)
            )
        ).all()
        top_procedures = (
            await session.execute(
                select(Procedure.name, func.count())
                .select_from(PatientLead)
                .join(Procedure, Procedure.id == PatientLead.procedure_id)
                .where(PatientLead.tenant_id == tenant_id)
                .group_by(Procedure.name)
                .order_by(func.count().desc(), Procedure.name)
                .limit(6)
            )
        ).all()
        top_destinations = (
            await session.execute(
                select(PatientLead.preferred_destination_country, func.count())
                .where(PatientLead.tenant_id == tenant_id, PatientLead.preferred_destination_country.is_not(None))
                .group_by(PatientLead.preferred_destination_country)
                .order_by(func.count().desc(), PatientLead.preferred_destination_country)
                .limit(6)
            )
        ).all()
        by_country = Counter(
            c for (c,) in (await session.execute(select(Provider.country).where(Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE))).all()
        )
        patients_with_consult = int(
            (
                await session.execute(
                    select(func.count(func.distinct(Appointment.lead_id)))
                    .select_from(Consultation)
                    .join(Appointment, Appointment.id == Consultation.appointment_id)
                    .where(Consultation.tenant_id == tenant_id, Appointment.lead_id.is_not(None))
                )
            ).scalar_one()
        )
    consultations = sum(n for _, n in consult_rows)
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        recent_providers = (await session.execute(select(Provider).where(Provider.tenant_id == tenant_id).order_by(Provider.created_at.desc()).limit(4))).scalars().all()
        recent_consults = (
            await session.execute(
                select(Consultation, Provider.name)
                .join(Provider, Provider.id == Consultation.provider_id)
                .where(Consultation.tenant_id == tenant_id)
                .order_by(Consultation.created_at.desc())
                .limit(4)
            )
        ).all()
<<<<<<< Updated upstream
    attention = []
=======
    # Pilot stages (derived, never stored) and the figures a coordinator operates from. Only ids, statuses, countries and
    # labels are read here — never `medical_history_summary` or any patient text.
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        pilot_states = list((await load_pilot_states(session, tenant_id)).values())
    by_stage = stage_counts(pilot_states)
    follow_up = follow_up_status(pilot_states)
    escalations = sum(1 for st in pilot_states if st.escalated or st.safety_category)
    total_patients = len(pilot_states)
    conversion_rate = round(100.0 * by_stage["CONVERTED"] / total_patients, 1) if total_patients else 0.0

    attention = []
    if by_stage["HUMAN_REVIEW"]:
        attention.append({"id": "mt-human-review", "text": f"{by_stage['HUMAN_REVIEW']} patient lead{'s need' if by_stage['HUMAN_REVIEW'] != 1 else ' needs'} a person's review", "route": "/medical-tourism/leads", "count": by_stage["HUMAN_REVIEW"]})
    if follow_up["awaiting_provider_assignment"]:
        attention.append({"id": "mt-provider-assignment", "text": f"{follow_up['awaiting_provider_assignment']} appointment{'s are' if follow_up['awaiting_provider_assignment'] != 1 else ' is'} waiting for a provider to be assigned", "route": "/medical-tourism/consultations", "count": follow_up["awaiting_provider_assignment"]})
    if follow_up["first_contact_overdue"]:
        attention.append({"id": "mt-first-contact-overdue", "text": f"{follow_up['first_contact_overdue']} patient enquir{'ies have' if follow_up['first_contact_overdue'] != 1 else 'y has'} waited over 24 hours for a first contact", "route": "/medical-tourism/leads", "count": follow_up["first_contact_overdue"]})
>>>>>>> Stashed changes
    awaiting = max(0, patients - patients_with_consult)
    if awaiting:
        attention.append({"id": "mt-awaiting-consultation", "text": f"{awaiting} patient enquir{'ies have' if awaiting != 1 else 'y has'} no consultation yet", "route": "/medical-tourism/leads", "count": awaiting})
    if patients and not (providers and offerings):
        attention.append({"id": "mt-no-providers", "text": "Patient enquiries can't be matched until providers and what they offer are added", "route": "/medical-tourism/providers", "count": 1})
    activity = [{"at": p.created_at, "kind": "data", "text": f"Provider added: {p.name}", "route": "/medical-tourism/providers"} for p in recent_providers]
    activity += [{"at": c.created_at, "kind": "consultation", "text": f"Consultation {c.status.lower()} with {n}", "route": "/medical-tourism/consultations"} for c, n in recent_consults]
    return {
        "activity": activity,
        "attention": attention,
        "metrics": [
            {"key": "patient_leads", "label": "Patient enquiries", "value": patients, "route": "/medical-tourism/leads"},
            {"key": "consultations", "label": "Consultations", "value": consultations, "route": "/medical-tourism/consultations"},
            {"key": "patients_with_consultation", "label": "Patients with a consultation", "value": patients_with_consult, "route": "/medical-tourism/consultations"},
            {"key": "referral_commissions", "label": "Referral commissions", "value": commissions, "route": "/medical-tourism/referrals"},
            {"key": "mt_new", "label": "New enquiries", "value": by_stage["NEW"], "route": "/medical-tourism/leads"},
            {"key": "mt_qualifying", "label": "Qualifying", "value": by_stage["QUALIFYING"], "route": "/medical-tourism/leads"},
            {"key": "mt_qualified", "label": "Qualified", "value": by_stage["QUALIFIED"], "route": "/medical-tourism/leads"},
            {"key": "mt_human_review", "label": "Human review", "value": by_stage["HUMAN_REVIEW"], "route": "/medical-tourism/leads"},
            {"key": "mt_appointments_requested", "label": "Appointments requested", "value": by_stage["APPOINTMENT_REQUESTED"], "route": "/medical-tourism/leads"},
            {"key": "mt_appointments_confirmed", "label": "Appointments confirmed", "value": by_stage["APPOINTMENT_CONFIRMED"], "route": "/medical-tourism/consultations"},
            {"key": "mt_escalations", "label": "Escalations", "value": escalations, "route": "/medical-tourism/leads"},
            {"key": "mt_conversions", "label": "Conversions", "value": by_stage["CONVERTED"], "route": "/medical-tourism/leads"},
            {"key": "mt_conversion_rate", "label": "Conversion rate (%)", "value": conversion_rate, "route": "/medical-tourism/leads"},
        ],
        "data": [
            {"key": "providers", "label": "Providers", "count": providers, "route": "/medical-tourism/providers"},
            {"key": "procedures", "label": "Procedures", "count": procedures, "route": "/medical-tourism/procedures"},
            {"key": "offerings", "label": "Provider offerings", "count": offerings, "route": "/medical-tourism/providers"},
            {"key": "patient_leads", "label": "Patient enquiries", "count": patients, "route": "/medical-tourism/leads"},
            {"key": "consultations", "label": "Consultations", "count": consultations, "route": "/medical-tourism/consultations"},
            {"key": "referral_commissions", "label": "Referral commissions", "count": commissions, "route": "/medical-tourism/referrals"},
        ],
        "breakdowns": [
            {"key": "providers_by_country", "label": "Providers by country", "items": [{"label": c, "value": n} for c, n in by_country.most_common(8)]},
            {"key": "top_procedures", "label": "Most requested treatments", "items": [{"label": n, "value": c} for n, c in top_procedures]},
            {"key": "top_destinations", "label": "Preferred destinations", "items": [{"label": n, "value": c} for n, c in top_destinations]},
            {"key": "consultations_by_status", "label": "Consultations by status", "items": [{"label": s.replace("_", " ").title(), "value": n} for s, n in consult_rows]},
            {"key": "mt_pilot_stages", "label": "Patient leads by stage", "items": [{"label": STAGE_LABELS[st.value], "value": by_stage[st.value]} for st in STAGE_ORDER]},
            {"key": "mt_lead_sources", "label": "Lead sources", "items": [{"label": _humanize_source(src), "value": n} for src, n in Counter(x.source for x in pilot_states).most_common(8)]},
            {"key": "mt_follow_up", "label": "Follow-up status", "items": [
                {"label": "Awaiting first contact", "value": follow_up["awaiting_first_contact"]},
                {"label": "First contact overdue (24h)", "value": follow_up["first_contact_overdue"]},
                {"label": "Awaiting human review", "value": follow_up["awaiting_human_review"]},
                {"label": "Awaiting provider assignment", "value": follow_up["awaiting_provider_assignment"]},
            ]},
        ],
        "lead_stages": [
            {
                "key": "provider_matching", "label": "Provider matching", "kind": "ASSISTED",
                "state": "READY" if providers and offerings else "CONFIGURATION_REQUIRED",
                "detail": "Klaros suggests providers on each patient lead." if providers and offerings else "Add providers and what they offer so Klaros can suggest matches.",
                "route": "/medical-tourism/providers",
            },
            {
                "key": "human_review", "label": "Human review", "kind": "MANUAL", "state": "READY",
                "detail": "Your team reviews the suggested matches before anything is sent to a patient or provider.", "route": "/leads",
            },
            {
                "key": "consultation", "label": "Consultation booking", "kind": "MANUAL", "state": "READY",
                "detail": "Your team schedules consultations — nothing is booked automatically.", "route": "/medical-tourism/consultations",
            },
            {
                "key": "referral", "label": "Referral & commission", "kind": "MANUAL", "state": "READY",
                "detail": "Your team records referrals and commissions.", "route": "/medical-tourism/referrals",
            },
            {
                "key": "follow_up", "label": "Follow-up", "kind": "MANUAL", "state": "READY",
                "detail": "Your team follows up with the patient after the consultation.", "route": "/leads",
            },
        ],
    }


async def _lead_context(tenant_id: uuid.UUID, lead_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    """Per-lead country / treatment / next action for a whole page of leads — one batched
    set of queries, whatever the page size."""
    if not lead_ids:
        return {}
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        rows = (
            await session.execute(
                select(PatientLead, Procedure.name, Lead.status)
                .join(Lead, Lead.id == PatientLead.lead_id)
                .outerjoin(Procedure, Procedure.id == PatientLead.procedure_id)
                .where(PatientLead.tenant_id == tenant_id, PatientLead.lead_id.in_(lead_ids))
            )
        ).all()
        with_consult = set(
            (
                await session.execute(
                    select(Appointment.lead_id)
                    .select_from(Consultation)
                    .join(Appointment, Appointment.id == Consultation.appointment_id)
                    .where(Consultation.tenant_id == tenant_id, Appointment.lead_id.in_(lead_ids))
                )
            ).scalars()
        )
    out: dict[uuid.UUID, dict[str, Any]] = {}
    for pl, procedure_name, status in rows:
        if status in ("LOST", "UNQUALIFIED"):
            nxt = None
        elif status == "NEW":
            nxt = {"text": "Contact the patient", "route": f"/leads/{pl.lead_id}"}
        elif pl.lead_id in with_consult:
            nxt = {"text": "Follow the consultation", "route": f"/leads/{pl.lead_id}"}
        else:
            nxt = {"text": "Review provider matches", "route": f"/leads/{pl.lead_id}"}
        out[pl.lead_id] = {"country": pl.preferred_destination_country, "service": procedure_name, "next_action": nxt}
    return out


async def _workforce_context(tenant_id: uuid.UUID) -> dict[str, Any]:
    """What this module tells the AI workforce about the business: what it offers, where,
    what to ask, and when to hand over to a person. Business configuration — not clinical logic."""
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        services = (
            await session.execute(
                select(Procedure.name).where(Procedure.tenant_id == tenant_id, Procedure.status == ProcedureStatus.ACTIVE).order_by(Procedure.name).limit(25)
            )
        ).scalars().all()
        markets = (
            await session.execute(
                select(Provider.country).where(Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE).distinct().order_by(Provider.country)
            )
        ).scalars().all()
    return {
        "services": list(services),
        "markets": list(markets),
<<<<<<< Updated upstream
        "qualification_fields": ["Treatment of interest", "Budget", "Travel timeline", "Preferred destination", "Medical history (only what the patient chooses to share)"],
        "escalation_triggers": ["Complex medical questions", "High-value lead", *_pilot_safety.MEDICAL_ESCALATION_TRIGGERS],
    }


=======
        # Business configuration only (see medical_tourism_pilot.py): no clinical fields are requested, and no raw patient data is sent.
        "qualification_fields": list(_pilot.QUALIFICATION_FIELDS),
        "escalation_triggers": list(_pilot.ESCALATION_TRIGGERS),
        "booking_rules": list(_pilot.BOOKING_RULES),
    }


# Importing the qualification policy registers it (a vertical override of generic qualification, see its docstring).
from app.services import medical_tourism_appointments as _mt_appointments  # noqa: E402,F401  (registers the appointment hook)
from app.services import medical_tourism_qualification as _mt_qualification  # noqa: E402,F401

>>>>>>> Stashed changes
register_operations_provider("medical_tourism", _operations)
register_lead_context_provider("medical_tourism", _lead_context)
register_workforce_context_provider("medical_tourism", _workforce_context)
