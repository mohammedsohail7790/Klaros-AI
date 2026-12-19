"""Dropshipping lifecycles: deterministic state machines for orders, fulfillment, payment records, shipments and returns.

Pure functions only — no database, no network. The service layer calls `require_transition` before it changes any status, so an illegal jump (for
example SHIPPED -> PENDING, or REFUNDED -> anything) can never be persisted, and every legal move is visible in one place.

What these states mean
----------------------
* ORDER status is the commercial state of the order. FULFILLMENT status is where the goods are. PAYMENT status is a RECORD entered by staff: Klaros has no
  payment provider connected and never processes a payment or a refund in this pilot; "PAID" means a person recorded that payment was received.
* RETURN: the customer asks, a person (or a documented rule) decides, the goods come back, a person records the refund. `REFUNDED` means a person
  recorded that a refund was made elsewhere — Klaros moved no money.

Cross-state rules (enforced by the service, defined here so they are testable on their own)
-------------------------------------------------------------------------------------------
* An order can start PROCESSING (be placed with the supplier) only when payment is recorded PAID.
* An order is COMPLETED only after fulfillment is DELIVERED and there is no open return.
* A return needs a DELIVERED order.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable

from app.models.dropshipping import (
    Eligibility,
    FulfillmentStatus as F,
    OrderStatus as O,
    PaymentStatus as P,
    ReturnStatus as R,
    ShipmentStatus as S,
)


class InvalidTransition(Exception):
    """A status change that the lifecycle does not allow. The message names the states, never customer data."""


ORDER_TRANSITIONS: dict[str, frozenset[str]] = {
    O.PENDING: frozenset({O.CONFIRMED, O.CANCELLED}),
    O.CONFIRMED: frozenset({O.CANCELLED, O.COMPLETED}),
    O.CANCELLED: frozenset(),
    O.COMPLETED: frozenset(),
}

FULFILLMENT_TRANSITIONS: dict[str, frozenset[str]] = {
    F.PENDING: frozenset({F.CONFIRMED, F.CANCELLED}),
    F.CONFIRMED: frozenset({F.PROCESSING, F.CANCELLED}),
    F.PROCESSING: frozenset({F.SHIPPED, F.FAILED, F.CANCELLED}),
    F.SHIPPED: frozenset({F.DELIVERED, F.FAILED}),
    F.DELIVERED: frozenset({F.RETURN_REQUESTED}),
    F.RETURN_REQUESTED: frozenset({F.RETURNED, F.DELIVERED}),  # back to DELIVERED when the return is rejected
    F.FAILED: frozenset({F.PROCESSING, F.CANCELLED}),
    F.CANCELLED: frozenset(),
    F.RETURNED: frozenset(),
}

PAYMENT_TRANSITIONS: dict[str, frozenset[str]] = {
    P.UNPAID: frozenset({P.PENDING, P.PAID, P.FAILED}),
    P.PENDING: frozenset({P.PAID, P.FAILED}),
    P.FAILED: frozenset({P.PENDING, P.PAID}),
    P.PAID: frozenset({P.REFUND_PENDING}),
    P.REFUND_PENDING: frozenset({P.REFUNDED, P.PAID}),  # back to PAID when a refund is refused
    P.REFUNDED: frozenset(),
}

SHIPMENT_TRANSITIONS: dict[str, frozenset[str]] = {
    S.NOT_SHIPPED: frozenset({S.SHIPPED}),
    S.SHIPPED: frozenset({S.IN_TRANSIT, S.DELIVERED, S.FAILED}),
    S.IN_TRANSIT: frozenset({S.DELIVERED, S.FAILED}),
    S.FAILED: frozenset({S.SHIPPED}),
    S.DELIVERED: frozenset(),
}

RETURN_TRANSITIONS: dict[str, frozenset[str]] = {
    R.REQUESTED: frozenset({R.APPROVED, R.REJECTED}),
    R.APPROVED: frozenset({R.RETURNED}),
    R.RETURNED: frozenset({R.REFUND_PENDING, R.CLOSED}),
    R.REFUND_PENDING: frozenset({R.REFUNDED, R.CLOSED}),  # CLOSED without a refund when it is refused
    R.REFUNDED: frozenset({R.CLOSED}),
    R.REJECTED: frozenset({R.CLOSED}),
    R.CLOSED: frozenset(),
}

_TABLES = {
    "order": ORDER_TRANSITIONS, "fulfillment": FULFILLMENT_TRANSITIONS, "payment": PAYMENT_TRANSITIONS,
    "shipment": SHIPMENT_TRANSITIONS, "return": RETURN_TRANSITIONS,
}


def allowed_next(kind: str, current: str) -> frozenset[str]:
    return _TABLES[kind].get(current, frozenset())


def require_transition(kind: str, current: str, target: str) -> None:
    if target not in allowed_next(kind, current):
        raise InvalidTransition(f"{kind} cannot move from {current} to {target}")


# ----------------------------------------------------------------------------------------------------- cross-state rules


def require_can_start_processing(payment_status: str) -> None:
    if payment_status != P.PAID:
        raise InvalidTransition("an order can be placed with the supplier only after payment has been recorded as PAID")


def require_can_complete(fulfillment_status: str, open_returns: int) -> None:
    if fulfillment_status not in (F.DELIVERED, F.RETURNED):
        raise InvalidTransition("an order can be completed only after it has been delivered (or returned)")
    if open_returns:
        raise InvalidTransition("an order with an open return cannot be completed")


OPEN_RETURN_STATUSES = frozenset({R.REQUESTED, R.APPROVED, R.RETURNED, R.REFUND_PENDING})


def is_open_return(status: str) -> bool:
    return status in OPEN_RETURN_STATUSES


# ----------------------------------------------------------------------------------------------------- money


_CENT = Decimal("0.01")


def money(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(_CENT, rounding=ROUND_HALF_UP)


def margin_pct(selling_price: Decimal | None, cost: Decimal | None) -> Decimal | None:
    """Gross margin as a percentage of the selling price; None whenever either figure is unknown (never a guess)."""
    if selling_price is None or cost is None or selling_price <= 0:
        return None
    return ((Decimal(selling_price) - Decimal(cost)) / Decimal(selling_price) * 100).quantize(_CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class LineInput:
    quantity: int
    unit_price: Decimal


def order_totals(lines: Iterable[LineInput], shipping_amount: Decimal | int | float | str = 0) -> tuple[Decimal, Decimal, Decimal]:
    """(subtotal, shipping, total) from the lines. Raises ValueError on a non-positive quantity or a negative price."""
    subtotal = Decimal("0.00")
    for ln in lines:
        if ln.quantity < 1:
            raise ValueError("quantity must be at least 1")
        if ln.unit_price < 0:
            raise ValueError("unit price cannot be negative")
        subtotal += money(ln.unit_price) * ln.quantity
    ship = money(shipping_amount)
    if ship < 0:
        raise ValueError("shipping cannot be negative")
    return subtotal, ship, subtotal + ship


# ----------------------------------------------------------------------------------------------------- return eligibility


@dataclass(frozen=True)
class EligibilityResult:
    eligibility: str
    note: str  # a rule code and short label — never customer text


def check_return_eligibility(
    *,
    fulfillment_status: str,
    delivered_at: datetime | None,
    window_days: int | None,
    product_return_eligible: bool | None,
    now: datetime | None = None,
) -> EligibilityResult:
    """Deterministic return eligibility. UNKNOWN (never a guess) whenever a fact is missing: a person then decides."""
    now = now or datetime.now(timezone.utc)
    if fulfillment_status != F.DELIVERED:
        return EligibilityResult(Eligibility.NOT_ELIGIBLE, "ORDER_NOT_DELIVERED")
    if product_return_eligible is False:
        return EligibilityResult(Eligibility.NOT_ELIGIBLE, "PRODUCT_NOT_RETURNABLE")
    if window_days is None:
        return EligibilityResult(Eligibility.UNKNOWN, "RETURN_WINDOW_NOT_CONFIGURED")
    if delivered_at is None:
        return EligibilityResult(Eligibility.UNKNOWN, "DELIVERY_DATE_UNKNOWN")
    delivered = delivered_at if delivered_at.tzinfo else delivered_at.replace(tzinfo=timezone.utc)
    if now > delivered + timedelta(days=window_days):
        return EligibilityResult(Eligibility.NOT_ELIGIBLE, "OUTSIDE_RETURN_WINDOW")
    if product_return_eligible is None:
        return EligibilityResult(Eligibility.UNKNOWN, "PRODUCT_RETURNABILITY_UNKNOWN")
    return EligibilityResult(Eligibility.ELIGIBLE, "WITHIN_RETURN_WINDOW")


def delivery_window_label(days_min: int | None, days_max: int | None) -> str | None:
    """A delivery window only if the business recorded one; None otherwise (never an invented promise)."""
    if days_min is None and days_max is None:
        return None
    lo = days_min if days_min is not None else days_max
    hi = days_max if days_max is not None else days_min
    return f"{lo}-{hi} days" if lo != hi else f"{lo} days"


def estimated_delivery(shipped_on: date, days_min: int | None, days_max: int | None) -> tuple[date, date] | None:
    if days_min is None or days_max is None:
        return None
    return shipped_on + timedelta(days=days_min), shipped_on + timedelta(days=days_max)
