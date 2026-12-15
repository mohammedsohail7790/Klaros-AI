"""Medical Tourism pilot stages: a DERIVED read model, not a second lifecycle.

Nothing here is stored. The stage is computed, on every read, from facts Klaros already persists:

    Lead.status                 NEW CONTACTED QUALIFIED UNQUALIFIED BOOKED LOST CONVERTED      (core enum, unchanged)
    Lead.qualification_status   PENDING QUALIFIED UNQUALIFIED REQUIRES_HUMAN
    Lead.urgency                (EMERGENCY is one of its values)
    PatientLead.safety_category label written by the safety policy (None = nothing flagged)
    Halla interaction state     derived from recorded `halla.*` events (events.derive_interaction_state)
    Appointment.status          TENTATIVE CONFIRMED CANCELLED COMPLETED NO_SHOW  (the lead's most relevant appointment)
    Consultation.status         SCHEDULED COMPLETED CANCELLED NO_SHOW

Deterministic mapping — the FIRST rule that matches wins
--------------------------------------------------------
 1. CONVERTED              Lead.status == CONVERTED
 2. LOST                   Lead.status in (LOST, UNQUALIFIED)     [a disqualified lead is closed; the policy never sets
                                                                    UNQUALIFIED itself — only a person or generic scoring does]
 3. HUMAN_REVIEW           a safety category is recorded, or urgency is EMERGENCY      [safety outranks every commercial stage]
 4. HUMAN_REVIEW           a confirmed/tentative appointment exists but no provider is attached to it (no Consultation): a
                           person must assign the provider before the appointment counts as confirmed   [see
                           medical_tourism_appointments.py — the system never invents a provider]
 5. APPOINTMENT_CONFIRMED  an appointment is CONFIRMED/COMPLETED, or a consultation is SCHEDULED/COMPLETED, or
                           Lead.status == BOOKED, or the Halla state is APPOINTMENT_CONFIRMED
 6. APPOINTMENT_REQUESTED  an appointment is TENTATIVE, or the Halla state is APPOINTMENT_REQUESTED
 7. HUMAN_REVIEW           qualification_status == REQUIRES_HUMAN, or the Halla state is ESCALATED
 8. QUALIFIED              Lead.status == QUALIFIED, or qualification_status == QUALIFIED, or the Halla state is QUALIFIED
 9. QUALIFYING             the Halla state is IN_PROGRESS or QUALIFICATION_PENDING, or (Lead.status == CONTACTED and
                           qualification_status == PENDING and an interaction was recorded)
10. CONTACTED              Lead.status == CONTACTED
11. NEW                    everything else

A cancelled or missed appointment (CANCELLED, NO_SHOW) and a cancelled Halla appointment do not confirm anything; the lead
falls back to the next matching rule. A booked lead with a safety flag is HUMAN_REVIEW (rule 3 precedes rule 5).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from typing import Any, Iterable

from sqlalchemy import select

from app.integrations.workforce import events as wf_events
from app.models.crm import Appointment, AppointmentStatus, Lead, LeadStatus, QualificationStatus, Urgency
from app.models.event import Event
from app.models.medical_tourism import Consultation, ConsultationStatus, PatientLead


class PilotStage(StrEnum):
    NEW = "NEW"
    CONTACTED = "CONTACTED"
    QUALIFYING = "QUALIFYING"
    QUALIFIED = "QUALIFIED"
    HUMAN_REVIEW = "HUMAN_REVIEW"
    APPOINTMENT_REQUESTED = "APPOINTMENT_REQUESTED"
    APPOINTMENT_CONFIRMED = "APPOINTMENT_CONFIRMED"
    LOST = "LOST"
    CONVERTED = "CONVERTED"


STAGE_ORDER: tuple[PilotStage, ...] = tuple(PilotStage)
STAGE_LABELS: dict[str, str] = {
    "NEW": "New", "CONTACTED": "Contacted", "QUALIFYING": "Qualifying", "QUALIFIED": "Qualified",
    "HUMAN_REVIEW": "Human review", "APPOINTMENT_REQUESTED": "Appointment requested",
    "APPOINTMENT_CONFIRMED": "Appointment confirmed", "LOST": "Lost", "CONVERTED": "Converted",
}

# Halla states that mean "something was actually recorded". Anything else (not connected, waiting...) says nothing about the lead.
_RECORDED_STATES = {
    wf_events.IN_PROGRESS, wf_events.QUALIFICATION_PENDING, wf_events.QUALIFIED, wf_events.ESCALATED,
    wf_events.APPOINTMENT_REQUESTED, wf_events.APPOINTMENT_CONFIRMED, wf_events.APPOINTMENT_CANCELLED,
}


def recorded_interaction_state(halla_events: Iterable[tuple[str, datetime]]) -> str | None:
    """The Halla interaction state IF events were recorded, else None (never a guess)."""
    events = list(halla_events)
    if not events:
        return None
    state = wf_events.derive_interaction_state("NOT_CONNECTED", events)
    return state if state in _RECORDED_STATES else None


def derive_pilot_stage(
    *,
    lead_status: str,
    qualification_status: str,
    urgency: str | None = None,
    safety_category: str | None = None,
    interaction_state: str | None = None,
    appointment_status: str | None = None,
    consultation_status: str | None = None,
    provider_unassigned: bool = False,
) -> PilotStage:
    """Pure and total: every combination of inputs maps to exactly one stage (see the module docstring)."""
    if lead_status == LeadStatus.CONVERTED:
        return PilotStage.CONVERTED
    if lead_status in (LeadStatus.LOST, LeadStatus.UNQUALIFIED):
        return PilotStage.LOST
    if safety_category or urgency == Urgency.EMERGENCY:
        return PilotStage.HUMAN_REVIEW
    if provider_unassigned:
        return PilotStage.HUMAN_REVIEW
    if (
        appointment_status in (AppointmentStatus.CONFIRMED, AppointmentStatus.COMPLETED)
        or consultation_status in (ConsultationStatus.SCHEDULED, ConsultationStatus.COMPLETED)
        or lead_status == LeadStatus.BOOKED
        or interaction_state == wf_events.APPOINTMENT_CONFIRMED
    ):
        return PilotStage.APPOINTMENT_CONFIRMED
    if appointment_status == AppointmentStatus.TENTATIVE or interaction_state == wf_events.APPOINTMENT_REQUESTED:
        return PilotStage.APPOINTMENT_REQUESTED
    if qualification_status == QualificationStatus.REQUIRES_HUMAN or interaction_state == wf_events.ESCALATED:
        return PilotStage.HUMAN_REVIEW
    if (
        lead_status == LeadStatus.QUALIFIED
        or qualification_status == QualificationStatus.QUALIFIED
        or interaction_state == wf_events.QUALIFIED
    ):
        return PilotStage.QUALIFIED
    if interaction_state in (wf_events.IN_PROGRESS, wf_events.QUALIFICATION_PENDING) or (
        lead_status == LeadStatus.CONTACTED and qualification_status == QualificationStatus.PENDING and interaction_state is not None
    ):
        return PilotStage.QUALIFYING
    if lead_status == LeadStatus.CONTACTED:
        return PilotStage.CONTACTED
    return PilotStage.NEW


@dataclass(frozen=True)
class PilotLeadState:
    lead_id: uuid.UUID
    stage: PilotStage
    escalated: bool
    appointment_status: str | None
    consultation_status: str | None
    needs_provider_assignment: bool  # a confirmed appointment exists but no consultation/provider is attached
    created_at: datetime
    source: str
    procedure_id: uuid.UUID | None
    destination: str | None
    safety_category: str | None


_APPOINTMENT_RANK = {
    AppointmentStatus.CONFIRMED: 0, AppointmentStatus.COMPLETED: 1, AppointmentStatus.TENTATIVE: 2,
    AppointmentStatus.NO_SHOW: 3, AppointmentStatus.CANCELLED: 4,
}


async def load_pilot_states(session, tenant_id: uuid.UUID, lead_ids: list[uuid.UUID] | None = None) -> dict[uuid.UUID, PilotLeadState]:
    """Pilot stages for a set of leads (default: every patient lead of the tenant), with four batched queries — never one
    query per lead. Reads only; the patient's free text is never selected."""
    lead_q = select(Lead).where(Lead.tenant_id == tenant_id)
    patient_q = select(
        PatientLead.lead_id, PatientLead.safety_category, PatientLead.procedure_id, PatientLead.preferred_destination_country
    ).where(PatientLead.tenant_id == tenant_id)
    if lead_ids is not None:
        lead_q = lead_q.where(Lead.id.in_(lead_ids))
        patient_q = patient_q.where(PatientLead.lead_id.in_(lead_ids))
    patients = {r.lead_id: r for r in (await session.execute(patient_q)).all()}
    if lead_ids is None:
        leads = [l for l in (await session.execute(lead_q.where(Lead.id.in_(list(patients))))).scalars()] if patients else []
    else:
        leads = list((await session.execute(lead_q)).scalars())
    ids = [l.id for l in leads]
    if not ids:
        return {}

    ev_rows = (
        await session.execute(
            select(Event.entity_id, Event.event_type, Event.created_at).where(
                Event.tenant_id == tenant_id, Event.entity_type == "lead", Event.entity_id.in_(ids), Event.event_type.in_(wf_events.HALLA_EVENT_TYPES)
            )
        )
    ).all()
    events_by_lead: dict[uuid.UUID, list[tuple[str, datetime]]] = {}
    for lid, etype, at in ev_rows:
        events_by_lead.setdefault(lid, []).append((etype, at))

    appts = (await session.execute(select(Appointment).where(Appointment.tenant_id == tenant_id, Appointment.lead_id.in_(ids)))).scalars().all()
    best_appt: dict[uuid.UUID, Appointment] = {}
    for a in appts:
        cur = best_appt.get(a.lead_id)
        if cur is None or _APPOINTMENT_RANK.get(a.status, 9) < _APPOINTMENT_RANK.get(cur.status, 9):
            best_appt[a.lead_id] = a
    consult_by_appt = {}
    if best_appt:
        consult_by_appt = {
            c.appointment_id: c.status
            for c in (
                await session.execute(
                    select(Consultation).where(Consultation.tenant_id == tenant_id, Consultation.appointment_id.in_([a.id for a in best_appt.values()]))
                )
            ).scalars()
        }

    out: dict[uuid.UUID, PilotLeadState] = {}
    for l in leads:
        p = patients.get(l.id)
        appt = best_appt.get(l.id)
        c_status = consult_by_appt.get(appt.id) if appt else None
        state = recorded_interaction_state(events_by_lead.get(l.id, []))
        unassigned = bool(p and appt and appt.status in (AppointmentStatus.CONFIRMED, AppointmentStatus.TENTATIVE) and c_status is None)
        stage = derive_pilot_stage(
            lead_status=l.status, qualification_status=l.qualification_status, urgency=l.urgency,
            safety_category=p.safety_category if p else None, interaction_state=state,
            appointment_status=appt.status if appt else None, consultation_status=c_status,
            provider_unassigned=unassigned,
        )
        out[l.id] = PilotLeadState(
            lead_id=l.id, stage=stage, escalated=state == wf_events.ESCALATED,
            appointment_status=appt.status if appt else None, consultation_status=c_status,
            needs_provider_assignment=unassigned,
            created_at=l.created_at, source=l.source, procedure_id=p.procedure_id if p else None,
            destination=p.preferred_destination_country if p else None, safety_category=p.safety_category if p else None,
        )
    return out


def follow_up_status(states: Iterable[PilotLeadState], *, now: datetime | None = None, first_contact_hours: int = 24) -> dict[str, int]:
    """Counts a coordinator can act on. 'Overdue' = still NEW after `first_contact_hours` with no contact recorded."""
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=first_contact_hours)
    awaiting = overdue = review = provider = 0
    for s in states:
        created = s.created_at if s.created_at.tzinfo else s.created_at.replace(tzinfo=timezone.utc)
        if s.stage == PilotStage.NEW:
            awaiting += 1
            if created < cutoff:
                overdue += 1
        if s.stage == PilotStage.HUMAN_REVIEW:
            review += 1
        if s.needs_provider_assignment:
            provider += 1
    return {"awaiting_first_contact": awaiting, "first_contact_overdue": overdue, "awaiting_human_review": review, "awaiting_provider_assignment": provider}


def stage_counts(states: Iterable[PilotLeadState]) -> dict[str, int]:
    counts = {s.value: 0 for s in STAGE_ORDER}
    for st in states:
        counts[st.stage.value] += 1
    return counts


def as_dict(s: PilotLeadState) -> dict[str, Any]:
    return {
        "stage": s.stage.value, "stage_label": STAGE_LABELS[s.stage.value], "escalated": s.escalated,
        "needs_provider_assignment": s.needs_provider_assignment, "safety_flagged": bool(s.safety_category),
    }
