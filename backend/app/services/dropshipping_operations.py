"""Dropshipping: the operational layer — dashboard figures, per-lead context and the AI-workforce context — contributed to the generic Business Operations
console through the same provider registry Medical Tourism uses (the generic code never names this module).

Every figure is derived from persisted rows; nothing is estimated beyond what a row says. Each metric carries a data quality:

    REAL          computed from recorded, non-mocked data
    UNAVAILABLE   cannot be computed from what is recorded (the reason is stated) — never shown as zero or a guess
    (MOCKED data is reported in its own section and is excluded from every REAL figure.)
"""

from __future__ import annotations

import uuid
from collections import Counter, defaultdict
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select

from app.db.session import async_session_maker, set_tenant_context
from app.models.dropshipping import Enquiry, Order, OrderItem, OrderStatus as O, PaymentStatus as P, PilotConfig, Product, ProductStatus, RefundRecordStatus, ReturnRequest
from app.services import dropshipping_lifecycle as lc
from app.services import dropshipping_pilot as _pilot
from app.services.dropshipping_stages import STAGE_LABELS, STAGE_ORDER, follow_up_status, load_states, stage_counts
from app.services.operations_providers import register_lead_context_provider, register_operations_provider, register_workforce_context_provider

REAL, UNAVAILABLE = "REAL", "UNAVAILABLE"


def _m(key: str, label: str, value: Any, *, route: str | None = None, note: str | None = None, quality: str = REAL) -> dict[str, Any]:
    out: dict[str, Any] = {"key": key, "label": label, "value": value if quality == REAL else None, "quality": quality}
    if route:
        out["route"] = route
    if note:
        out["note"] = note
    return out


def _money_by_currency(totals: dict[str, Decimal]) -> str:
    return ", ".join(f"{lc.money(v)} {cur}" for cur, v in sorted(totals.items()))


async def build_dashboard(tenant_id: uuid.UUID) -> dict[str, Any]:
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        states = list((await load_states(session, tenant_id)).values())
        real_orders = list((await session.execute(select(Order).where(Order.tenant_id == tenant_id, Order.is_mock.is_(False)))).scalars())
        mocked_orders = int((await session.execute(select(func.count()).select_from(Order).where(Order.tenant_id == tenant_id, Order.is_mock.is_(True)))).scalar_one())
        real_ids = [o.id for o in real_orders]
        returns = list((await session.execute(select(ReturnRequest).where(ReturnRequest.tenant_id == tenant_id, ReturnRequest.order_id.in_(real_ids)))).scalars()) if real_ids else []
        paid_ids = [o.id for o in real_orders if o.payment_status == P.PAID and o.status != O.CANCELLED]
        items = list((await session.execute(select(OrderItem).where(OrderItem.tenant_id == tenant_id, OrderItem.order_id.in_(paid_ids)))).scalars()) if paid_ids else []
        products = {p.id: p.name for p in (await session.execute(select(Product).where(Product.tenant_id == tenant_id))).scalars()}
        cfg = (await session.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()

    by_stage = stage_counts(states)
    target = cfg.first_response_target_hours if cfg and cfg.first_response_target_hours else 24
    follow = follow_up_status(states, target_hours=target)
    total = len(states)
    live_orders = [o for o in real_orders if o.status != O.CANCELLED]
    with_order = sum(1 for s in states if s.order_id)
    open_returns = [r for r in returns if lc.is_open_return(r.status)]
    refunds_pending = [r for r in returns if r.refund_status == RefundRecordStatus.PENDING]

    paid = [o for o in real_orders if o.payment_status == P.PAID and o.status != O.CANCELLED]
    revenue: dict[str, Decimal] = defaultdict(Decimal)
    for o in paid:
        revenue[o.currency] += o.total
    aov = {cur: (amount / sum(1 for o in paid if o.currency == cur)) for cur, amount in revenue.items()}
    orders_by_id = {o.id: o for o in paid}
    margin: dict[str, Decimal] = defaultdict(Decimal)
    costed = 0
    for it in items:
        if it.unit_cost is None:
            continue
        costed += 1
        margin[orders_by_id[it.order_id].currency] += (it.unit_price - it.unit_cost) * it.quantity

    r = "/dropshipping/pilot"
    metrics = [
        _m("ds_total_enquiries", "Total enquiries", total, route=r),
        _m("ds_new_enquiries", "New enquiries", by_stage["NEW"], route=r),
        _m("ds_qualified", "Qualified leads", by_stage["QUALIFIED"], route=r),
        _m("ds_human_review", "Human review", by_stage["HUMAN_REVIEW"], route=r),
        _m("ds_product_enquiries", "Product enquiries", sum(1 for s in states if s.product_id), route=r),
        _m("ds_orders", "Orders", len(real_orders), route=r),
        (_m("ds_order_conversion_rate", "Order conversion rate (%)", round(100.0 * with_order / total, 1), route=r) if total
         else _m("ds_order_conversion_rate", "Order conversion rate (%)", None, quality=UNAVAILABLE, note="no enquiries recorded", route=r)),
        _m("ds_pending_orders", "Pending orders", sum(1 for o in real_orders if o.status == O.PENDING), route=r),
        _m("ds_fulfillment_pending", "Fulfillment pending", sum(1 for o in live_orders if o.status == O.CONFIRMED and o.fulfillment_status in ("CONFIRMED", "PROCESSING")), route=r),
        _m("ds_shipped", "Shipped", sum(1 for o in live_orders if o.fulfillment_status == "SHIPPED"), route=r),
        _m("ds_delivered", "Delivered", sum(1 for o in live_orders if o.fulfillment_status == "DELIVERED"), route=r),
        _m("ds_return_requests", "Return requests", len(open_returns), route=r),
        _m("ds_refunds_pending", "Refunds pending", len(refunds_pending), route=r),
        _m("ds_completed_orders", "Completed orders", sum(1 for o in real_orders if o.status == O.COMPLETED), route=r),
        _m("ds_lost_enquiries", "Lost enquiries", by_stage["LOST"], route=r),
        (_m("ds_revenue", "Revenue (recorded as paid)", _money_by_currency(revenue), route=r) if revenue
         else _m("ds_revenue", "Revenue (recorded as paid)", None, quality=UNAVAILABLE, note="no real order is recorded as paid", route=r)),
        (_m("ds_estimated_margin", "Estimated margin", _money_by_currency(margin), route=r, note=f"based on {costed} paid order line(s) with a recorded cost") if margin
         else _m("ds_estimated_margin", "Estimated margin", None, quality=UNAVAILABLE, note="no paid order line has a recorded cost", route=r)),
        (_m("ds_average_order_value", "Average order value", _money_by_currency(aov), route=r) if aov
         else _m("ds_average_order_value", "Average order value", None, quality=UNAVAILABLE, note="no real order is recorded as paid", route=r)),
    ]
    top_products = Counter(products.get(s.product_id) for s in states if s.product_id and products.get(s.product_id))
    top_countries = Counter(s.shipping_country for s in states if s.shipping_country)
    sources = Counter(s.source for s in states)
    attention = []
    if by_stage["HUMAN_REVIEW"]:
        attention.append({"id": "ds-human-review", "text": f"{by_stage['HUMAN_REVIEW']} enquir{'ies need' if by_stage['HUMAN_REVIEW'] != 1 else 'y needs'} a person's review", "route": r, "count": by_stage["HUMAN_REVIEW"]})
    if follow["first_response_overdue"]:
        attention.append({"id": "ds-first-response-overdue", "text": f"{follow['first_response_overdue']} enquir{'ies have' if follow['first_response_overdue'] != 1 else 'y has'} waited over {target} hours for a first response", "route": r, "count": follow["first_response_overdue"]})
    if follow["returns_awaiting_decision"]:
        attention.append({"id": "ds-returns-awaiting", "text": f"{follow['returns_awaiting_decision']} return request(s) awaiting a person's decision", "route": r, "count": follow["returns_awaiting_decision"]})
    failed = sum(1 for o in live_orders if o.fulfillment_status == "FAILED")
    if failed:
        attention.append({"id": "ds-fulfillment-failed", "text": f"{failed} order(s) failed in fulfillment", "route": r, "count": failed})
    if refunds_pending:
        attention.append({"id": "ds-refunds-pending", "text": f"{len(refunds_pending)} refund(s) waiting for a person to record the outcome", "route": r, "count": len(refunds_pending)})
    return {
        "funnel": [{"stage": s.value, "label": STAGE_LABELS[s.value], "count": by_stage[s.value]} for s in STAGE_ORDER],
        "metrics": metrics,
        "breakdowns": [
            {"key": "ds_stages", "label": "Enquiries by stage", "items": [{"label": STAGE_LABELS[s.value], "value": by_stage[s.value]} for s in STAGE_ORDER]},
            {"key": "ds_top_products", "label": "Most requested products", "items": [{"label": n, "value": c} for n, c in top_products.most_common(6)]},
            {"key": "ds_top_countries", "label": "Top shipping countries", "items": [{"label": n, "value": c} for n, c in top_countries.most_common(6)]},
            {"key": "ds_lead_sources", "label": "Lead sources", "items": [{"label": n, "value": c} for n, c in sources.most_common(8)]},
            {"key": "ds_follow_up", "label": "Follow-up status", "items": [
                {"label": "Awaiting first contact", "value": follow["awaiting_first_contact"]},
                {"label": f"First response overdue ({target}h)", "value": follow["first_response_overdue"]},
                {"label": "Awaiting human review", "value": follow["awaiting_human_review"]},
                {"label": "Returns awaiting a decision", "value": follow["returns_awaiting_decision"]},
            ]},
        ],
        "follow_up": follow,
        "attention": attention,
        "mocked": {"orders": mocked_orders, "label": "MOCKED DATA", "note": "Simulated demo orders. Excluded from every figure above."},
        "data_quality": {"REAL": "computed from recorded, non-mocked data", "UNAVAILABLE": "cannot be computed from what is recorded; the reason is given", "MOCKED": "reported separately and never mixed into real figures"},
    }


async def _operations(tenant_id: uuid.UUID) -> dict[str, Any]:
    d = await build_dashboard(tenant_id)
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)

        async def count(model, *where):
            return int((await session.execute(select(func.count()).select_from(model).where(model.tenant_id == tenant_id, *where))).scalar_one())

        products = await count(Product, Product.status == ProductStatus.ACTIVE)
        enquiries = await count(Enquiry)
        orders = await count(Order, Order.is_mock.is_(False))
    r = "/dropshipping/pilot"
    return {
        "activity": [], "attention": d["attention"], "metrics": d["metrics"],
        "data": [
            {"key": "ds_products", "label": "Products", "count": products, "route": r},
            {"key": "ds_enquiries", "label": "Enquiries", "count": enquiries, "route": r},
            {"key": "ds_orders", "label": "Orders", "count": orders, "route": r},
        ],
        "breakdowns": d["breakdowns"],
        "lead_stages": [
            {"key": "ds_qualification", "label": "Qualification", "kind": "ASSISTED", "state": "READY", "detail": "A deterministic policy qualifies enquiries; unconfirmed stock or shipping keeps them pending.", "route": r},
            {"key": "ds_human_review", "label": "Human review", "kind": "MANUAL", "state": "READY", "detail": "Disputes, chargebacks, fraud signals, guarantee requests and anything unverified go to a person.", "route": r},
            {"key": "ds_orders", "label": "Orders & fulfillment", "kind": "MANUAL", "state": "READY", "detail": "Your team confirms orders, records payment and shipping; nothing is processed automatically.", "route": r},
            {"key": "ds_returns", "label": "Returns & refunds", "kind": "MANUAL", "state": "READY", "detail": "A person decides returns and records refund outcomes; Klaros issues no refund.", "route": r},
        ],
    }


_NEXT_ACTION = {
    "NEW": "Review this enquiry and make first contact.",
    "CONTACTED": "Identify the product and quantity the customer wants.",
    "PRODUCT_INTEREST": "Collect quantity, destination and purchase intent.",
    "QUALIFYING": "Finish collecting the missing details.",
    "QUALIFIED": "Create the order and confirm it with the customer.",
    "ORDER_PENDING": "Confirm the order and record payment.",
    "ORDER_CONFIRMED": "Record payment so fulfillment can start.",
    "FULFILLMENT_PENDING": "Place the order with the supplier and record the supplier reference.",
    "SHIPPED": "Share the recorded tracking details; wait for delivery.",
    "DELIVERED": "Follow up with the customer and complete the order.",
    "RETURN_REQUESTED": "Decide the return request.",
    "REFUND_PENDING": "Record the refund outcome once a person has handled it.",
    "COMPLETED": "No action needed.",
    "HUMAN_REVIEW": "A person must review this before anything is promised.",
    "LOST": "No action — closed.",
}


async def _lead_context(tenant_id: uuid.UUID, lead_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    out: dict[uuid.UUID, dict[str, Any]] = {}
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        states = await load_states(session, tenant_id, lead_ids)
        names = {p.id: p.name for p in (await session.execute(select(Product).where(Product.tenant_id == tenant_id))).scalars()}
    for lid, s in states.items():
        out[lid] = {"country": s.shipping_country, "service": names.get(s.product_id) if s.product_id else None,
                    "next_action": {"text": _NEXT_ACTION[s.stage.value], "route": "/dropshipping/pilot", "state": "READY"}}
    return out


async def _workforce_context(tenant_id: uuid.UUID) -> dict[str, Any]:
    """What this module tells the AI workforce about the business: what it sells, where, what to ask, when to hand over. Business configuration only —
    product NAMES and categories, never prices, stock, supplier details or any customer data."""
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)
        rows = (await session.execute(select(Product.name, Product.category, Product.shipping_regions).where(Product.tenant_id == tenant_id, Product.status == ProductStatus.ACTIVE).order_by(Product.name).limit(100))).all()
        cfg = (await session.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()
    services = sorted({c for _, c, _ in rows if c})[:25] or [n for n, _, _ in rows][:25]
    region_codes = sorted({code for _, _, regions in rows for code in (regions or [])})
    markets = region_codes or (sorted(cfg.service_areas or []) if cfg else [])
    return {
        "services": services, "markets": markets, "qualification_fields": list(_pilot.QUALIFICATION_FIELDS),
        "escalation_triggers": list(_pilot.ESCALATION_TRIGGERS), "booking_rules": list(_pilot.BOOKING_RULES),
    }


# Importing the qualification module registers the policy and the interaction-text hook.
from app.services import dropshipping_qualification as _ds_qualification  # noqa: E402,F401

register_operations_provider("dropshipping", _operations)
register_lead_context_provider("dropshipping", _lead_context)
register_workforce_context_provider("dropshipping", _workforce_context)
