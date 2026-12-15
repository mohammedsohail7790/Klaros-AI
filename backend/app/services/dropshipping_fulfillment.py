"""Fulfillment adapters for the Dropshipping pilot.

Klaros has no supplier integration. Two adapters exist, and the difference is deliberately loud:

* MANUAL  — the default and the only one real orders use. A person places the order with the supplier outside Klaros and records what they got back
  (a supplier reference, tracking). This adapter never contacts anyone and never invents a reference.
* MOCK    — a simulation for demos and tests, clearly labelled MOCKED. It works ONLY on orders flagged `is_mock`, and only when the deployment is NOT
  production. It never touches a real order and its output is counted apart from real figures on every dashboard.

A real supplier integration would be a third adapter behind the same two-method interface; nothing else would change.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from app.core.config import get_settings


@dataclass(frozen=True)
class Placement:
    reference: str | None  # the supplier's own reference, or None when there is none (never invented)
    adapter: str
    mocked: bool


class FulfillmentError(Exception):
    pass


class FulfillmentAdapter(Protocol):
    name: str
    mocked: bool

    async def place_order(self, order_number: str, *, is_mock_order: bool) -> Placement: ...


class ManualFulfillmentAdapter:
    name = "MANUAL"
    mocked = False

    async def place_order(self, order_number: str, *, is_mock_order: bool) -> Placement:
        if is_mock_order:
            raise FulfillmentError("a mocked order must use the MOCK adapter")
        return Placement(reference=None, adapter=self.name, mocked=False)


class MockFulfillmentAdapter:
    name = "MOCK"
    mocked = True

    async def place_order(self, order_number: str, *, is_mock_order: bool) -> Placement:
        if str(get_settings().ENV).lower() in ("production", "prod"):
            raise FulfillmentError("the MOCK fulfillment adapter is not available in production")
        if not is_mock_order:
            raise FulfillmentError("the MOCK adapter works only on orders flagged as mocked; a real order is never simulated")
        return Placement(reference=f"MOCK-{order_number}", adapter=self.name, mocked=True)


_MANUAL, _MOCK = ManualFulfillmentAdapter(), MockFulfillmentAdapter()


def adapter_for(is_mock_order: bool) -> FulfillmentAdapter:
    return _MOCK if is_mock_order else _MANUAL
