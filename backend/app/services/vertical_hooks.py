"""Generic hooks an industry module can register to react to core events, without the core ever naming the module.

Same registry shape as `operations_providers.py` / `qualification_policies.py`: a module registers one function under its
own key (the `VerticalExtension.key` it is enabled by); the generic caller runs the hooks of the verticals the tenant has
ENABLED. Hooks run inside the caller's open transaction (tenant context already set) and may return events to publish
after the commit — payloads must never carry personal or medical text.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

from sqlalchemy import select

from app.models.vertical_extension import OrganizationVerticalExtension, VerticalExtension


@dataclass
class HookResult:
    outcome: str
    events: list[tuple[str, dict[str, Any]]] = field(default_factory=list)


# fn(session, tenant_id, lead, appointment) -> HookResult | None
AppointmentHook = Callable[[Any, uuid.UUID, Any, Any], Awaitable["HookResult | None"]]

_APPOINTMENT_HOOKS: dict[str, AppointmentHook] = {}


def register_appointment_hook(vertical_key: str, fn: AppointmentHook) -> None:
    _APPOINTMENT_HOOKS[vertical_key] = fn


async def enabled_vertical_keys(session, tenant_id: uuid.UUID) -> list[str]:
    """Keys of the verticals this tenant has enabled (reference table joined to the tenant's own links)."""
    return sorted(
        (
            await session.execute(
                select(VerticalExtension.key)
                .join(OrganizationVerticalExtension, OrganizationVerticalExtension.vertical_extension_id == VerticalExtension.id)
                .where(OrganizationVerticalExtension.tenant_id == tenant_id)
            )
        ).scalars().all()
    )


async def run_appointment_hooks(session, tenant_id: uuid.UUID, lead, appointment) -> list[HookResult]:
    if not _APPOINTMENT_HOOKS:
        return []
    results: list[HookResult] = []
    for key in await enabled_vertical_keys(session, tenant_id):
        fn = _APPOINTMENT_HOOKS.get(key)
        if fn is None:
            continue
        r = await fn(session, tenant_id, lead, appointment)
        if r is not None:
            results.append(r)
    return results


# fn(session, tenant_id, lead, text, event_type) -> HookResult | None
# Called with the free-text summary of an AI conversation reported by the workforce platform, so an industry module can apply its own
# rules (e.g. a safety policy) to what was said. The text is read in memory and never stored, logged or republished by the caller.
InteractionTextHook = Callable[[Any, uuid.UUID, Any, str, str], Awaitable["HookResult | None"]]

_INTERACTION_HOOKS: dict[str, InteractionTextHook] = {}


def register_interaction_text_hook(vertical_key: str, fn: InteractionTextHook) -> None:
    _INTERACTION_HOOKS[vertical_key] = fn


async def run_interaction_hooks(session, tenant_id: uuid.UUID, lead, text: str, event_type: str) -> list[HookResult]:
    if not _INTERACTION_HOOKS or not text:
        return []
    results: list[HookResult] = []
    for key in await enabled_vertical_keys(session, tenant_id):
        fn = _INTERACTION_HOOKS.get(key)
        if fn is None:
            continue
        r = await fn(session, tenant_id, lead, text, event_type)
        if r is not None:
            results.append(r)
    return results
