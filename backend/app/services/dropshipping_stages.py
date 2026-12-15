"""Dropshipping pilot stages: a DERIVED read model, not a second lifecycle.

Nothing here is stored. The stage is computed on every read from facts Klaros already persists:

    Lead.status / qualification_status     (core enum unchanged)
    Enquiry.safety_category, product_id     (the Dropshipping extension of the lead)
    Halla interaction state                 (from recorded `halla.*` events; never guessed)
    the lead's latest order                 (status, payment_status, fulfillment_status)
    that order's latest return              (status, refund_status)

Deterministic mapping — the FIRST rule that matches wins
--------------------------------------------------------
 1. LOST                  the lead is LOST/UNQUALIFIED and has no live order, or its only orders are CANCELLED
 2. HUMAN_REVIEW          a safety category is recorded on the enquiry                       [safety outranks every commercial stage]
 3. COMPLETED             the order is COMPLETED
 4. REFUND_PENDING        the latest return's refund is PENDING (or its status is REFUND_PENDING)
 5. RETURN_REQUESTED      the latest return is open (REQUESTED / APPROVED / RETURNED), or fulfillment is RETURN_REQUESTED / RETURNED
 6. HUMAN_REVIEW          fulfillment FAILED
 7. DELIVERED             fulfillment DELIVERED
 8. SHIPPED               fulfillment SHIPPED
 9. FULFILLMENT_PENDING   the order is CONFIRMED, payment is recorded PAID, and the goods have not shipped (fulfillment CONFIRMED / PROCESSING)
10. ORDER_CONFIRMED       the order is CONFIRMED (payment not yet recorded as PAID)
11. ORDER_PENDING         the order is PENDING
12. HUMAN_REVIEW          qualification_status == REQUIRES_HUMAN, or the Halla state is ESCALATED
13. QUALIFIED             Lead.status == QUALIFIED, or qualification_status == QUALIFIED, or the Halla state is QUALIFIED
14. QUALIFYING            the Halla state is IN_PROGRESS / QUALIFICATION_PENDING, or (CONTACTED + PENDING + a recorded interaction)
15. PRODUCT_INTEREST      the enquiry names a catalogue product
16. CONTACTED             Lead.status == CONTACTED
17. NEW                   everything else

"Order" means the lead's most recent order that is not CANCELLED. `Lead.status == CONVERTED` with no order record does not create a stage: Klaros will not claim an
order it cannot see. Stages that need data Klaros does not have are never produced — every stage above is derivable from the tables listed.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from typing import Any, Iterable

from sqlalchemy import select

from app.integrations.workforce import events as wf_events
from app.models.crm import Lead, LeadStatus, QualificationStatus
from app.models.dropshipping import Enquiry, FulfillmentStatus as F, Order, OrderStatus as O, PaymentStatus as P, ReturnRequest, ReturnStatus as R, RefundRecordStatus
from app.models.event import Event


class DropshippingStage(StrEnum):
    NEW = "NEW"
    CONTACTED = "CONTACTED"
    PRODUCT_INTEREST = "PRODUCT_INTEREST"
    QUALIFYING = "QUALIFYING"
    QUALIFIED = "QUALIFIED"
    ORDER_PENDING = "ORDER_PENDING"
    ORDER_CONFIRMED = "ORDER_CONFIRMED"
    FULFILLMENT_PENDING = "FULFILLMENT_PENDING"
    SHIPPED = "SHIPPED"
    DELIVERED = "DELIVERED"
    RETURN_REQUESTED = "RETURN_REQUESTED"
    REFUND_PENDING = "REFUND_PENDING"
    COMPLETED = "COMPLETED"
    HUMAN_REVIEW = "HUMAN_REVIEW"
    LOST = "LOST"


STAGE_ORDER: tuple[DropshippingStage, ...] = tuple(DropshippingStage)
STAGE_LABELS: dict[str, str] = {
    "NEW": "New", "CONTACTED": "Contacted", "PRODUCT_INTEREST": "Product interest", "QUALIFYING": "Qualifying", "QUALIFIED": "Qualified",
    "ORDER_PENDING": "Order pending", "ORDER_CONFIRMED": "Order confirmed", "FULFILLMENT_PENDING": "Fulfillment pending", "SHIPPED": "Shipped",
    "DELIVERED": "Delivered", "RETURN_REQUESTED": "Return requested", "REFUND_PENDING": "Refund pending", "COMPLETED": "Completed",
    "HUMAN_REVIEW": "Human review", "LOST": "Lost",
}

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


def derive_stage(
    *,
    lead_status: str,
    qualification_status: str,
    safety_category: str | None = None,
    interaction_state: str | None = None,
    has_product: bool = False,
    order_status: str | None = None,
    payment_status: str | None = None,
    fulfillment_status: str | None = None,
    return_status: str | None = None,
    refund_status: str | None = None,
    only_cancelled_orders: bool = False,
) -> DropshippingStage:
    """Pure and total: every combination of inputs maps to exactly one stage (see the module docstring)."""
    has_order = order_status is not None
    if (lead_status in (LeadStatus.LOST, LeadStatus.UNQUALIFIED) and not has_order) or (only_cancelled_orders and not has_order):
        return DropshippingStage.LOST
    if safety_category:
        return DropshippingStage.HUMAN_REVIEW
    if order_status == O.COMPLETED:
        return DropshippingStage.COMPLETED
    if has_order:
        if refund_status == RefundRecordStatus.PENDING or return_status == R.REFUND_PENDING:
            return DropshippingStage.REFUND_PENDING
        if return_status in (R.REQUESTED, R.APPROVED, R.RETURNED) or fulfillment_status in (F.RETURN_REQUESTED, F.RETURNED):
            return DropshippingStage.RETURN_REQUESTED
        if fulfillment_status == F.FAILED:
            return DropshippingStage.HUMAN_REVIEW
        if fulfillment_status == F.DELIVERED:
            return DropshippingStage.DELIVERED
        if fulfillment_status == F.SHIPPED:
            return DropshippingStage.SHIPPED
        if order_status == O.CONFIRMED and payment_status == P.PAID and fulfillment_status in (F.CONFIRMED, F.PROCESSING):
            return DropshippingStage.FULFILLMENT_PENDING
        if order_status == O.CONFIRMED:
            return DropshippingStage.ORDER_CONFIRMED
        if order_status == O.PENDING:
            return DropshippingStage.ORDER_PENDING
    if qualification_status == QualificationStatus.REQUIRES_HUMAN or interaction_state == wf_events.ESCALATED:
        return DropshippingStage.HUMAN_REVIEW
    if lead_status == LeadStatus.QUALIFIED or qualification_status == QualificationStatus.QUALIFIED or interaction_state == wf_events.QUALIFIED:
        return DropshippingStage.QUALIFIED
    if interaction_state in (wf_events.IN_PROGRESS, wf_events.QUALIFICATION_PENDING) or (
        lead_status == LeadStatus.CONTACTED and qualification_status == QualificationStatus.PENDING and interaction_state is not None
    ):
        return DropshippingStage.QUALIFYING
    if has_product:
        return DropshippingStage.PRODUCT_INTEREST
    if lead_status == LeadStatus.CONTACTED:
        return DropshippingStage.CONTACTED
    return DropshippingStage.NEW


@dataclass(frozen=True)
class EnquiryState:
    lead_id: uuid.UUID
    stage: DropshippingStage
    created_at: datetime
    source: str
    product_id: uuid.UUID | None
    shipping_country: str | None
    safety_flagged: bool
    escalated: bool
    order_id: uuid.UUID | None
    return_awaiting_decision: bool
    fulfillment_failed: bool


async def load_states(session, tenant_id: uuid.UUID, lead_ids: list[uuid.UUID] | None = None) -> dict[uuid.UUID, EnquiryState]:
    """Stages for a set of enquiry leads (default: every Dropshipping enquiry of the tenant) with a handful of batched queries, never one per lead.
    Reads identifiers, statuses and country codes only — no customer text."""
    eq = select(Enquiry.lead_id, Enquiry.product_id, Enquiry.shipping_country, Enquiry.safety_category).where(Enquiry.tenant_id == tenant_id)
    if lead_ids is not None:
        eq = eq.where(Enquiry.lead_id.in_(lead_ids))
    enquiries = {r.lead_id: r for r in (await session.execute(eq)).all()}
    if not enquiries:
        return {}
    ids = list(enquiries)
    leads = list((await session.execute(select(Lead).where(Lead.tenant_id == tenant_id, Lead.id.in_(ids)))).scalars())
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
    orders = list(
        (await session.execute(select(Order).where(Order.tenant_id == tenant_id, Order.lead_id.in_(ids), Order.is_mock.is_(False)).order_by(Order.created_at.desc()))).scalars()
    )
    live: dict[uuid.UUID, Order] = {}
    cancelled_only: dict[uuid.UUID, bool] = {}
    for o in orders:
        if o.status == O.CANCELLED:
            cancelled_only.setdefault(o.lead_id, True)
            continue
        cancelled_only[o.lead_id] = False
        live.setdefault(o.lead_id, o)
    rets: dict[uuid.UUID, ReturnRequest] = {}
    if live:
        for r in (await session.execute(select(ReturnRequest).where(ReturnRequest.tenant_id == tenant_id, ReturnRequest.order_id.in_([o.id for o in live.values()])).order_by(ReturnRequest.created_at.desc()))).scalars():
            rets.setdefault(r.order_id, r)
    out: dict[uuid.UUID, EnquiryState] = {}
    for l in leads:
        e = enquiries[l.id]
        o = live.get(l.id)
        r = rets.get(o.id) if o else None
        state = recorded_interaction_state(events_by_lead.get(l.id, []))
        stage = derive_stage(
            lead_status=l.status, qualification_status=l.qualification_status, safety_category=e.safety_category, interaction_state=state,
            has_product=e.product_id is not None, order_status=o.status if o else None, payment_status=o.payment_status if o else None,
            fulfillment_status=o.fulfillment_status if o else None, return_status=r.status if r else None, refund_status=r.refund_status if r else None,
            only_cancelled_orders=bool(cancelled_only.get(l.id)) and o is None,
        )
        out[l.id] = EnquiryState(
            lead_id=l.id, stage=stage, created_at=l.created_at, source=l.source, product_id=e.product_id, shipping_country=e.shipping_country,
            safety_flagged=bool(e.safety_category), escalated=state == wf_events.ESCALATED, order_id=o.id if o else None,
            return_awaiting_decision=bool(r and r.status == R.REQUESTED), fulfillment_failed=bool(o and o.fulfillment_status == F.FAILED),
        )
    return out


def stage_counts(states: Iterable[EnquiryState]) -> dict[str, int]:
    counts = {s.value: 0 for s in STAGE_ORDER}
    for st in states:
        counts[st.stage.value] += 1
    return counts


def follow_up_status(states: Iterable[EnquiryState], *, target_hours: int = 24, now: datetime | None = None) -> dict[str, int]:
    """Counts a coordinator can act on. 'Overdue' = still NEW after `target_hours` with no contact recorded."""
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=target_hours)
    awaiting = overdue = review = returns = 0
    for s in states:
        created = s.created_at if s.created_at.tzinfo else s.created_at.replace(tzinfo=timezone.utc)
        if s.stage == DropshippingStage.NEW:
            awaiting += 1
            if created < cutoff:
                overdue += 1
        if s.stage == DropshippingStage.HUMAN_REVIEW:
            review += 1
        if s.return_awaiting_decision:
            returns += 1
    return {"awaiting_first_contact": awaiting, "first_response_overdue": overdue, "awaiting_human_review": review, "returns_awaiting_decision": returns}


def as_dict(s: EnquiryState) -> dict[str, Any]:
    return {
        "stage": s.stage.value, "stage_label": STAGE_LABELS[s.stage.value], "safety_flagged": s.safety_flagged, "escalated": s.escalated,
        "order_id": str(s.order_id) if s.order_id else None, "return_awaiting_decision": s.return_awaiting_decision, "fulfillment_failed": s.fulfillment_failed,
    }
