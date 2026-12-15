"""Vertical qualification policies: the one hook through which an industry module can OVERRIDE what generic lead
qualification decided, without the generic code ever naming it.

Same shape as `operations_providers.py`: a module registers one async function under its own registry key (the
`VerticalExtension.key` it is enabled by); `LeadQualificationService` looks the functions up from the tenant's
*enabled* verticals — never by an `if business_type == ...` branch — and applies the first decision returned.

A policy receives the open session (tenant context already set), the lead, and the generic result, and returns either
None ("not mine, keep the generic decision") or a `QualificationDecision`. `force=True` means the decision must apply
even to a lead that was already decided (a safety hand-over is never skipped because someone qualified the lead earlier).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

from app.services.vertical_hooks import enabled_vertical_keys


@dataclass
class QualificationDecision:
    score: int
    qualification_status: str
    reason: str
    lead_status: str | None = None  # None: leave the lead's status as it is
    version: str | None = None  # stored in `leads.score_version` (VARCHAR(20)): keep it short
    force: bool = False
    # (event type value, payload) pairs to publish after the commit. Payloads must carry no personal or medical text.
    events: list[tuple[str, dict[str, Any]]] = field(default_factory=list)


QualificationPolicy = Callable[[Any, uuid.UUID, Any, Any], Awaitable["QualificationDecision | None"]]

_REGISTRY: dict[str, QualificationPolicy] = {}


def register_qualification_policy(vertical_key: str, fn: QualificationPolicy) -> None:
    _REGISTRY[vertical_key] = fn


def get_qualification_policy(vertical_key: str) -> QualificationPolicy | None:
    return _REGISTRY.get(vertical_key)


async def enabled_policies(session, tenant_id: uuid.UUID) -> list[QualificationPolicy]:
    """The policies of the verticals this tenant has enabled."""
    if not _REGISTRY:
        return []
    return [fn for k in await enabled_vertical_keys(session, tenant_id) if (fn := _REGISTRY.get(k)) is not None]


async def decide(session, tenant_id: uuid.UUID, lead, generic_result) -> QualificationDecision | None:
    for policy in await enabled_policies(session, tenant_id):
        decision = await policy(session, tenant_id, lead, generic_result)
        if decision is not None:
            return decision
    return None
