"""section 8/9: AI qualification.

No LLM is connected in Phase 3 (ANTHROPIC_API_KEY is blank in this repo) —
qualification is real, deterministic, rule-based scoring
(app/services/scoring.py), explicitly labeled as such rather than dressed up
as an AI call that isn't really happening. The output shape (score,
qualification_status, concise reason, recommended action) matches what an
LLM-backed version would return, so swapping in a real model later is a
scoring-function change, not an API/event/workflow change.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import async_sessionmaker

from app.db.session import set_tenant_context
from app.events.bus import EventBus
from app.models.crm import Lead, LeadStatus, QualificationStatus
from app.models.event import EventType
from app.services.enrichment_service import LeadEnrichmentService
from app.services.qualification_policies import decide as decide_with_policies
from app.services.scoring import ScoreResult, score_lead


@dataclass
class QualificationOutcome:
    lead_id: str
    qualification_status: str
    score: int
    reason: str


class LeadNotFoundError(Exception):
    pass


class LeadQualificationService:
    def __init__(
        self,
        session_factory: async_sessionmaker,
        bus: EventBus,
        enrichment: LeadEnrichmentService,
    ) -> None:
        self._session_factory = session_factory
        self._bus = bus
        self._enrichment = enrichment

    async def qualify(self, tenant_id: uuid.UUID, lead_id: uuid.UUID, *, preserve_decided: bool = False, by_person: bool = False) -> QualificationOutcome:
        """`preserve_decided=True` is for the AUTOMATIC qualification a new lead triggers: if someone or something else (a
        person, or the AI workforce reporting through Halla) has already decided this lead, the automatic score is still
        recorded but never overwrites that decision — the handler runs asynchronously, so it can land after it. An explicit
        'qualify this lead' action leaves it False and always applies."""
        async with self._session_factory() as session:
            await set_tenant_context(session, tenant_id)
            lead = await session.get(Lead, lead_id)
            if lead is None or lead.tenant_id != tenant_id:
                raise LeadNotFoundError(f"Lead {lead_id} not found for tenant {tenant_id}")

            enrichment = await self._enrichment.enrich(tenant_id, lead)
            result = score_lead(lead, enrichment)
            decision = await decide_with_policies(session, tenant_id, lead, result)

            final_score = decision.score if decision is not None else result.score
            final_version = (decision.version if decision is not None else None) or result.version
            final_reason = decision.reason if decision is not None else result.reason
            final_qualification_status = decision.qualification_status if decision is not None else result.qualification_status
            extra_events = decision.events if decision is not None else []

            # A lead handed to a person (safety category, or Halla's needs_human_review) is never re-qualified by a machine: the score is
            # still recorded, the decision stays with a person. Only an explicit action by a signed-in person may move it on.
            # A policy's own `force` (e.g. a safety hand-over) always applies, even over an earlier decided lead.
            held_for_person = lead.qualification_status == QualificationStatus.REQUIRES_HUMAN and not by_person
            decided = not (decision is not None and decision.force) and (
                held_for_person or preserve_decided and (
                    lead.qualification_status != QualificationStatus.PENDING
                    or lead.status not in (LeadStatus.NEW, LeadStatus.CONTACTED)
                )
            )
            lead.lead_score = final_score
            lead.score_version = final_version
            lead.score_reason = final_reason
            if not decided:
                lead.qualification_status = final_qualification_status
                if decision is not None and decision.lead_status:
                    lead.status = decision.lead_status
                elif final_qualification_status == QualificationStatus.QUALIFIED:
                    lead.status = LeadStatus.QUALIFIED
                elif final_qualification_status == QualificationStatus.UNQUALIFIED:
                    lead.status = LeadStatus.UNQUALIFIED
            final_status = lead.qualification_status

            await session.commit()

        for etype, payload in extra_events:
            await self._bus.publish(
                tenant_id=tenant_id, event_type=EventType(etype), source="crm.qualification", entity_type="lead",
                entity_id=lead_id, payload=payload, idempotency_key=f"qualification-policy:{lead_id}:{etype}:{payload.get('category', '')}",
            )

        if decided:
            # A neutral update: announcing "qualified"/"unqualified" here would be a claim about a decision this step did not make.
            return QualificationOutcome(lead_id=str(lead_id), qualification_status=final_status, score=final_score, reason=final_reason)

        event_type = {
            QualificationStatus.QUALIFIED: EventType.LEAD_QUALIFIED,
            QualificationStatus.UNQUALIFIED: EventType.LEAD_UNQUALIFIED,
        }.get(final_status, EventType.LEAD_UPDATED)

        await self._bus.publish(
            tenant_id=tenant_id,
            event_type=event_type,
            source="crm.qualification",
            entity_type="lead",
            entity_id=lead_id,
            payload={"score": final_score, "qualification_status": final_status},
        )

        return QualificationOutcome(
            lead_id=str(lead_id),
            qualification_status=final_status,
            score=final_score,
            reason=final_reason,
        )
