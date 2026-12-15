"""Medical Tourism: attach a Consultation (with its provider) to an appointment Halla confirmed — without inventing a provider.

The gap this closes
-------------------
Halla is the booking authority: a Halla `appointment.confirmed` is mirrored into a core `Appointment` (see
`halla_event_processor`). A Medical Tourism `Consultation` additionally needs a `provider_id` (a hospital/clinic), which
Halla's event does not carry. Before this module the Consultation simply never existed for such appointments.

Provider resolution — deterministic, and it NEVER guesses (first rule that yields exactly one provider wins)
-----------------------------------------------------------------------------------------------------------
1. KNOWN_PREFERRED          the patient lead's `preferred_provider_id`, set by a person (or the patient), if that provider is
                            still active.
2. DETERMINISTIC_OFFERING   the patient asked for a specific procedure and exactly one ACTIVE provider offers it (narrowed
                            by the patient's destination country when several do and exactly one is in that country).
3. SINGLE_ACTIVE_PROVIDER   no procedure was named and the tenant has exactly one ACTIVE provider.
Otherwise there is no provider: AMBIGUOUS (several candidates) or NONE_AVAILABLE (none). In that case NO Consultation is
created, the Appointment is kept as it is, and a `lead.review_required` event (category PROVIDER_ASSIGNMENT_REQUIRED) asks
a person to assign the provider; the pilot stage shows HUMAN_REVIEW until they do.

Only leads that have a Medical Tourism patient record are handled; any other lead is left alone. Nothing here calls Halla.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

import structlog
from sqlalchemy import select

from app.models.medical_tourism import (
    Consultation,
    ConsultationStatus,
    PatientLead,
    Provider,
    ProviderProcedure,
    ProviderProcedureStatus,
    ProviderStatus,
)
from app.services.vertical_hooks import HookResult, register_appointment_hook

logger = structlog.get_logger(__name__)

KNOWN_PREFERRED = "KNOWN_PREFERRED"
DETERMINISTIC_OFFERING = "DETERMINISTIC_OFFERING"
SINGLE_ACTIVE_PROVIDER = "SINGLE_ACTIVE_PROVIDER"
AMBIGUOUS = "AMBIGUOUS"
NONE_AVAILABLE = "NONE_AVAILABLE"


@dataclass(frozen=True)
class ProviderResolution:
    provider_id: uuid.UUID | None
    basis: str
    candidates: int = 0


async def resolve_provider(session, tenant_id: uuid.UUID, patient: PatientLead) -> ProviderResolution:
    active = {
        r.id: r.country
        for r in (
            await session.execute(select(Provider.id, Provider.country).where(Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE))
        ).all()
    }
    if patient.preferred_provider_id is not None and patient.preferred_provider_id in active:
        return ProviderResolution(patient.preferred_provider_id, KNOWN_PREFERRED, 1)

    if patient.procedure_id is not None:
        offering = {
            pid
            for pid in (
                await session.execute(
                    select(ProviderProcedure.provider_id).where(
                        ProviderProcedure.tenant_id == tenant_id,
                        ProviderProcedure.procedure_id == patient.procedure_id,
                        ProviderProcedure.status == ProviderProcedureStatus.ACTIVE,
                    )
                )
            ).scalars().all()
            if pid in active
        }
        if len(offering) == 1:
            return ProviderResolution(next(iter(offering)), DETERMINISTIC_OFFERING, 1)
        if len(offering) > 1 and patient.preferred_destination_country:
            in_country = {pid for pid in offering if active[pid] == patient.preferred_destination_country}
            if len(in_country) == 1:
                return ProviderResolution(next(iter(in_country)), DETERMINISTIC_OFFERING, 1)
        return ProviderResolution(None, AMBIGUOUS if len(offering) > 1 else NONE_AVAILABLE, len(offering))

    if len(active) == 1:
        return ProviderResolution(next(iter(active)), SINGLE_ACTIVE_PROVIDER, 1)
    return ProviderResolution(None, AMBIGUOUS if len(active) > 1 else NONE_AVAILABLE, len(active))


async def on_appointment_mirrored(session, tenant_id: uuid.UUID, lead, appointment) -> HookResult | None:
    """Registered appointment hook. Idempotent: an appointment that already has a Consultation is left untouched."""
    patient = (
        await session.execute(select(PatientLead).where(PatientLead.tenant_id == tenant_id, PatientLead.lead_id == lead.id))
    ).scalar_one_or_none()
    if patient is None:
        return None  # not a Medical Tourism patient record: not ours
    existing = (
        await session.execute(select(Consultation.id).where(Consultation.tenant_id == tenant_id, Consultation.appointment_id == appointment.id))
    ).scalar_one_or_none()
    if existing is not None:
        return HookResult("CONSULTATION_EXISTS")

    resolution = await resolve_provider(session, tenant_id, patient)
    if resolution.provider_id is None:
        logger.info("mt_appointment_needs_provider", lead_id=str(lead.id), basis=resolution.basis, candidates=resolution.candidates)
        return HookResult(
            "NEEDS_PROVIDER_ASSIGNMENT",
            events=[("lead.review_required", {"category": "PROVIDER_ASSIGNMENT_REQUIRED", "severity": "medium", "source": "medical_tourism_appointments", "basis": resolution.basis})],
        )
    session.add(
        Consultation(
            tenant_id=tenant_id, appointment_id=appointment.id, provider_id=resolution.provider_id,
            procedure_id=patient.procedure_id, status=ConsultationStatus.SCHEDULED,
        )
    )
    logger.info("mt_consultation_attached", lead_id=str(lead.id), basis=resolution.basis)
    return HookResult(f"CONSULTATION_CREATED:{resolution.basis}")


register_appointment_hook("medical_tourism", on_appointment_mirrored)


async def assign_provider(session_factory, tenant_id: uuid.UUID, patient_lead_id: uuid.UUID, provider_id: uuid.UUID) -> dict:
    """A person chooses the provider for a patient. Records it on the patient record and, for the lead's confirmed/tentative
    appointments that still have no Consultation, attaches one with this provider (which resolves the HUMAN_REVIEW state).
    Raises LookupError when the patient record or an ACTIVE provider is not found in this tenant."""
    from app.db.session import set_tenant_context
    from app.models.crm import Appointment, AppointmentStatus

    async with session_factory() as session:
        await set_tenant_context(session, tenant_id)
        patient = (
            await session.execute(select(PatientLead).where(PatientLead.id == patient_lead_id, PatientLead.tenant_id == tenant_id))
        ).scalar_one_or_none()
        if patient is None:
            raise LookupError("patient record not found")
        provider = (
            await session.execute(
                select(Provider).where(Provider.id == provider_id, Provider.tenant_id == tenant_id, Provider.status == ProviderStatus.ACTIVE)
            )
        ).scalar_one_or_none()
        if provider is None:
            raise LookupError("active provider not found")
        patient.preferred_provider_id = provider.id
        appts = (
            await session.execute(
                select(Appointment).where(
                    Appointment.tenant_id == tenant_id, Appointment.lead_id == patient.lead_id,
                    Appointment.status.in_([AppointmentStatus.CONFIRMED, AppointmentStatus.TENTATIVE]),
                )
            )
        ).scalars().all()
        attached = 0
        for appt in appts:
            has = (
                await session.execute(select(Consultation.id).where(Consultation.tenant_id == tenant_id, Consultation.appointment_id == appt.id))
            ).scalar_one_or_none()
            if has is None:
                session.add(
                    Consultation(
                        tenant_id=tenant_id, appointment_id=appt.id, provider_id=provider.id,
                        procedure_id=patient.procedure_id, status=ConsultationStatus.SCHEDULED,
                    )
                )
                attached += 1
        await session.commit()
        return {"provider_id": str(provider.id), "consultations_attached": attached}
