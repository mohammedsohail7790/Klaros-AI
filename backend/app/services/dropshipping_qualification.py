"""Dropshipping qualification policy: deterministic, explainable, registered as a vertical override of generic qualification.

Generic scoring was written for service businesses and knows nothing about products, stock or shipping feasibility. This policy applies only to tenants
with the Dropshipping module enabled (see `qualification_policies.py`); everyone else keeps the generic engine. Medical logic is not used here.

What it evaluates (each is recorded by name in `evaluated_fields`, with an outcome and no customer text)
-------------------------------------------------------------------------------------------------------
  contact_route        a phone number or email exists                      (REQUIRED)
  contact_consent      the customer has not declined contact               (declined => a person decides; nobody contacts them)
  product_fit          the enquiry names a catalogue product that is ACTIVE (REQUIRED)
  availability         recorded availability is IN_STOCK or PREORDER; UNKNOWN is "not confirmed" and keeps the lead PENDING; OUT_OF_STOCK / DISCONTINUED goes to a person
  quantity             a whole number >= 1 (REQUIRED); more than the recorded stock goes to a person
  shipping_feasibility the shipping country is in the product's recorded shipping regions; no recorded regions = "not confirmed" (PENDING), never "yes"
  purchase_intent      READY_TO_BUY or CONSIDERING counts; BROWSING alone cannot qualify
  budget               when a budget is given AND the price is recorded: the order value must fit; an unrecorded price means "not evaluated", not "fits"
  margin               when price and cost are both recorded: below the configured minimum margin (or negative) goes to a person; unknown margin is not evaluated

Outcome rules
-------------
1. Safety first (dropshipping_safety): any non-normal category => REQUIRES_HUMAN, never QUALIFIED. Applies even to a lead that was already decided.
2. Declined contact, an unavailable/unsupported product, quantity above stock, a budget the order cannot meet, or a negative/too-low margin => REQUIRES_HUMAN.
3. QUALIFIED only when every REQUIRED field is present AND availability, shipping feasibility and intent are CONFIRMED good AND score >= threshold.
4. Otherwise PENDING with the missing/unconfirmed items named. The policy never marks anyone UNQUALIFIED: a person is never discarded by a rule.

Score (0-100): contact route 15, consent given 5, product fit 20, availability confirmed 15, quantity 10, shipping feasible 15, intent 10 (READY_TO_BUY) / 5 (CONSIDERING),
budget fits 5, margin acceptable 5.  Threshold 70.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

import structlog
from sqlalchemy import select

from app.models.crm import LeadStatus, QualificationStatus
from app.models.dropshipping import Availability, Enquiry, PilotConfig, Product, ProductStatus
from app.services import dropshipping_lifecycle as lc
from app.services.dropshipping_safety import CommerceSafetyResult, classify_many
from app.services.qualification_policies import QualificationDecision, register_qualification_policy

logger = structlog.get_logger(__name__)

POLICY_VERSION = "ds-policy-v1"  # stored in leads.score_version (VARCHAR(20)) — keep it short
QUALIFIED_THRESHOLD = 70
OK, MISSING, UNCONFIRMED, BAD, SKIPPED = "OK", "MISSING", "UNCONFIRMED", "BAD", "NOT_EVALUATED"


@dataclass(frozen=True)
class QualificationInput:
    has_contact_route: bool
    contact_consent: bool | None = None
    product_found: bool = False
    product_status: str | None = None
    availability: str | None = None
    stock_quantity: int | None = None
    quantity: int | None = None
    shipping_country: str | None = None
    shipping_regions: list[str] | None = None
    purchase_intent: str | None = None
    budget_max: Decimal | None = None
    budget_currency: str | None = None
    selling_price: Decimal | None = None
    cost: Decimal | None = None
    product_currency: str | None = None
    min_margin_pct: Decimal | None = None
    safety: CommerceSafetyResult | None = None


@dataclass(frozen=True)
class Evaluation:
    qualification_status: str
    score: int
    reason: str
    human_review: bool
    safety_category: str | None
    fields: dict[str, str]  # field name -> outcome (OK / MISSING / UNCONFIRMED / BAD / NOT_EVALUATED)
    reason_code: str
    required_missing: tuple[str, ...] = field(default_factory=tuple)


def evaluate(inp: QualificationInput) -> Evaluation:
    """Pure: the same inputs always give the same answer. No I/O, and no customer text anywhere in the output."""
    f: dict[str, str] = {}
    points = 0
    missing_required: list[str] = []
    unconfirmed: list[str] = []
    human: list[str] = []

    f["contact_route"] = OK if inp.has_contact_route else MISSING
    if inp.has_contact_route:
        points += 15
    else:
        missing_required.append("a phone number or email")

    if inp.contact_consent is False:
        f["contact_consent"] = BAD
        human.append("CONTACT_NOT_PERMITTED")
    elif inp.contact_consent is True:
        f["contact_consent"] = OK
        points += 5
    else:
        f["contact_consent"] = UNCONFIRMED

    if not inp.product_found:
        f["product_fit"] = MISSING
        missing_required.append("a catalogue product of interest")
    elif inp.product_status != ProductStatus.ACTIVE:
        f["product_fit"] = BAD
        human.append("PRODUCT_NOT_SOLD")
    else:
        f["product_fit"] = OK
        points += 20

    if inp.product_found:
        if inp.availability in (Availability.OUT_OF_STOCK, Availability.DISCONTINUED):
            f["availability"] = BAD
            human.append("PRODUCT_UNAVAILABLE")
        elif inp.availability in (Availability.IN_STOCK, Availability.PREORDER):
            f["availability"] = OK
            points += 15
        else:
            f["availability"] = UNCONFIRMED  # UNKNOWN: never read as "available"
            unconfirmed.append("confirmed availability")
    else:
        f["availability"] = SKIPPED

    if inp.quantity is None or inp.quantity < 1:
        f["quantity"] = MISSING
        missing_required.append("a quantity")
    elif inp.stock_quantity is not None and inp.quantity > inp.stock_quantity:
        f["quantity"] = BAD
        human.append("QUANTITY_EXCEEDS_STOCK")
    else:
        f["quantity"] = OK
        points += 10

    if not inp.shipping_country:
        f["shipping_feasibility"] = MISSING
        missing_required.append("a shipping country")
    elif not inp.product_found:
        f["shipping_feasibility"] = SKIPPED
    elif inp.shipping_regions is None:
        f["shipping_feasibility"] = UNCONFIRMED  # the business has not stated where this ships: not "everywhere"
        unconfirmed.append("shipping feasibility")
    elif inp.shipping_country in inp.shipping_regions:
        f["shipping_feasibility"] = OK
        points += 15
    else:
        f["shipping_feasibility"] = BAD
        human.append("DESTINATION_NOT_SERVED")

    if inp.purchase_intent == "READY_TO_BUY":
        f["purchase_intent"] = OK
        points += 10
    elif inp.purchase_intent == "CONSIDERING":
        f["purchase_intent"] = OK
        points += 5
    elif inp.purchase_intent == "BROWSING":
        f["purchase_intent"] = UNCONFIRMED
        unconfirmed.append("a purchase intent beyond browsing")
    else:
        f["purchase_intent"] = MISSING
        unconfirmed.append("purchase intent")

    if inp.budget_max is None:
        f["budget"] = SKIPPED
    elif inp.selling_price is None or inp.quantity is None or inp.quantity < 1:
        f["budget"] = SKIPPED  # not evaluated is not "fits"
    elif inp.budget_currency and inp.product_currency and inp.budget_currency != inp.product_currency:
        f["budget"] = SKIPPED  # no exchange rates are invented
    elif lc.money(inp.selling_price) * inp.quantity > inp.budget_max:
        f["budget"] = BAD
        human.append("BUDGET_BELOW_PRICE")
    else:
        f["budget"] = OK
        points += 5

    m = lc.margin_pct(inp.selling_price, inp.cost)
    if m is None:
        f["margin"] = SKIPPED
    else:
        floor = inp.min_margin_pct if inp.min_margin_pct is not None else Decimal("0")
        if m < floor or m < 0:
            f["margin"] = BAD
            human.append("MARGIN_TOO_LOW")
        else:
            f["margin"] = OK
            points += 5
    points = max(0, min(100, points))

    safety = inp.safety
    safety_label = safety.category.value if safety is not None and safety.matched else None
    if safety is not None and safety.matched:
        return Evaluation(
            QualificationStatus.REQUIRES_HUMAN, points,
            f"{POLICY_VERSION}: {safety.category.value.lower().replace('_', ' ')} detected — routed to a person. Not qualified automatically.",
            True, safety_label, f, safety.category.value, tuple(missing_required),
        )
    if human:
        code = human[0]
        return Evaluation(
            QualificationStatus.REQUIRES_HUMAN, points,
            f"{POLICY_VERSION}: needs a person ({', '.join(sorted(set(h.lower().replace('_', ' ') for h in human)))}). Not qualified automatically.",
            True, None, f, code, tuple(missing_required),
        )
    confirmed_good = f["availability"] == OK and f["shipping_feasibility"] == OK and f["purchase_intent"] == OK
    if not missing_required and confirmed_good and points >= QUALIFIED_THRESHOLD:
        return Evaluation(QualificationStatus.QUALIFIED, points, f"{POLICY_VERSION}: score {points}/100. Required information present and availability, shipping and intent confirmed.", False, None, f, "QUALIFIED", ())
    need = missing_required + unconfirmed
    return Evaluation(
        QualificationStatus.PENDING, points,
        f"{POLICY_VERSION}: score {points}/100; still needed: {', '.join(need) if need else 'a higher score'}. Not qualified until the missing items are confirmed.",
        False, None, f, "MORE_INFORMATION_NEEDED", tuple(missing_required),
    )


# ---------------------------------------------------------------------------------------------------- database layer


async def gather_input(session, tenant_id: uuid.UUID, lead, enquiry: Enquiry | None) -> QualificationInput:
    product = None
    if enquiry is not None and enquiry.product_id is not None:
        product = (await session.execute(select(Product).where(Product.id == enquiry.product_id, Product.tenant_id == tenant_id))).scalar_one_or_none()
    cfg = (await session.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()
    safety = classify_many([lead.description, lead.service_requested])
    return QualificationInput(
        has_contact_route=bool((lead.phone or "").strip() or (lead.email or "").strip()),
        contact_consent=enquiry.contact_consent if enquiry else None,
        product_found=product is not None, product_status=product.status if product else None,
        availability=product.availability_status if product else None, stock_quantity=product.stock_quantity if product else None,
        quantity=enquiry.quantity if enquiry else None,
        shipping_country=(enquiry.shipping_country if enquiry else None) or None, shipping_regions=product.shipping_regions if product else None,
        purchase_intent=enquiry.purchase_intent if enquiry else None, budget_max=enquiry.budget_max if enquiry else None,
        budget_currency=enquiry.budget_currency if enquiry else None, selling_price=product.selling_price if product else None,
        cost=product.cost if product else None, product_currency=product.currency if product else None,
        min_margin_pct=cfg.min_margin_pct if cfg else None, safety=safety,
    )


async def apply_policy(session, tenant_id: uuid.UUID, lead, generic_result: Any) -> QualificationDecision | None:
    enquiry = (await session.execute(select(Enquiry).where(Enquiry.tenant_id == tenant_id, Enquiry.lead_id == lead.id))).scalar_one_or_none()
    if enquiry is None:
        # Not (yet) a Dropshipping enquiry: leave generic qualification alone — EXCEPT unsafe text, which must reach a person even if
        # the enquiry record has not been created yet (the automatic run on `lead.created` can land before it).
        r = classify_many([lead.description, lead.service_requested])
        if not r.matched:
            return None
        return QualificationDecision(
            score=0, qualification_status=QualificationStatus.REQUIRES_HUMAN,
            reason=f"{POLICY_VERSION}: {r.category.value.lower().replace('_', ' ')} detected — routed to a person. Not qualified automatically.",
            version=POLICY_VERSION, force=True, events=[("lead.review_required", {"category": r.category.value, "severity": r.severity, "source": "dropshipping_policy"})],
        )
    ev = evaluate(await gather_input(session, tenant_id, lead, enquiry))
    now = datetime.now(timezone.utc)
    enquiry.evaluated_fields = {"policy": POLICY_VERSION, "outcome": ev.qualification_status, "fields": ev.fields}
    enquiry.evaluated_at = now
    if ev.safety_category:
        enquiry.safety_category = ev.safety_category
        enquiry.safety_flagged_at = now
    events: list[tuple[str, dict[str, Any]]] = []
    if ev.human_review:
        events.append(("lead.review_required", {"category": ev.reason_code, "severity": "high", "source": "dropshipping_policy"}))
    logger.info("ds_qualification_policy_applied", lead_id=str(lead.id), outcome=ev.qualification_status, code=ev.reason_code)
    return QualificationDecision(
        score=ev.score, qualification_status=ev.qualification_status, reason=ev.reason,
        lead_status=LeadStatus.QUALIFIED if ev.qualification_status == QualificationStatus.QUALIFIED else None,
        version=POLICY_VERSION, force=bool(ev.safety_category), events=events,
    )


async def requalify(bus, tenant_id: uuid.UUID, lead_id: uuid.UUID) -> None:
    """Re-run qualification once the enquiry record exists. Never raises into intake; a failure is logged by type only."""
    try:
        from app.db.session import async_session_maker
        from app.services.enrichment_service import LeadEnrichmentService
        from app.services.qualification_service import LeadQualificationService

        await LeadQualificationService(async_session_maker, bus, LeadEnrichmentService(async_session_maker)).qualify(tenant_id, lead_id)
    except Exception as exc:  # noqa: BLE001
        logger.error("ds_requalify_failed", lead_id=str(lead_id), error_type=type(exc).__name__)


async def on_interaction_text(session, tenant_id: uuid.UUID, lead, text: str, event_type: str):
    """Safety gate on what an AI conversation reported (Halla's call summary). Anything other than a normal enquiry sends the lead to a person and can never
    leave it QUALIFIED. The summary is classified in memory and not kept: only a category label is stored."""
    from app.services.vertical_hooks import HookResult

    r = classify_many([text])
    if not r.matched:
        return None
    enquiry = (await session.execute(select(Enquiry).where(Enquiry.tenant_id == tenant_id, Enquiry.lead_id == lead.id))).scalar_one_or_none()
    if enquiry is not None:
        enquiry.safety_category = r.category.value
        enquiry.safety_flagged_at = datetime.now(timezone.utc)
    if lead.status not in (LeadStatus.CONVERTED, LeadStatus.LOST):
        lead.qualification_status = QualificationStatus.REQUIRES_HUMAN
        if lead.status == LeadStatus.QUALIFIED:
            lead.status = LeadStatus.CONTACTED
    logger.info("ds_interaction_safety_flag", lead_id=str(lead.id), category=r.category.value, source_event=event_type)
    return HookResult(f"SAFETY_FLAG:{r.category.value}", events=[("lead.review_required", {"category": r.category.value, "severity": r.severity, "source": "interaction_summary"})])


register_qualification_policy("dropshipping", apply_policy)


def _register_hooks() -> None:
    from app.services.vertical_hooks import register_interaction_text_hook

    register_interaction_text_hook("dropshipping", on_interaction_text)


_register_hooks()
