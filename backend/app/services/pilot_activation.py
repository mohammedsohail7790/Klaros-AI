"""Pilot activation: a generic, vertical-agnostic layer that says — honestly — how far a business pilot has got.

A *pilot adapter* is registered under a `VerticalExtension.key` (exactly like operations providers and qualification policies); this module
never names a vertical. For a tenant it produces six readiness dimensions, each READY / BLOCKED / NOT_READY / DEMO_ONLY with a reason for
everything that is not READY:

    ENGINEERING_READY      the vertical's code, registry row, safety policy and workforce specification are present and behave
    BUSINESS_DATA_READY    the business's own configuration and catalogue/directory exist and are not demo data
    KNOWLEDGE_READY        every knowledge category is VERIFIED business data (demo or placeholder content never counts)
    WORKFORCE_READY        the AI workforce is deployed AND its safety can be controlled — neither is true today (see HALLA_LIMITATION)
    INTEGRATION_READY      the integrations the pilot depends on exist and are connected
    PRODUCTION_READY       READY only when every other dimension is READY and no blocker is open. It is never inferred from passing tests.

Demo mode: a tenant may hold a clearly-marked SYNTHETIC demo set (records named `[DEMO] ...`, knowledge provenance DEMO_SYNTHETIC). Demo data
makes a dimension at most DEMO_ONLY — it can never satisfy BUSINESS_DATA_READY or KNOWLEDGE_READY.

Demo seeding calls the vertical's own HTTP API in-process (`ApiCaller`), so every validation rule, qualification, safety classification and
event the real flow applies is applied to the demo too; nothing is written around them. It is refused when ENV == "production".
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Protocol

from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import async_session_maker, set_tenant_context
from app.models.pilot_activation import MODE_DEMO_SYNTHETIC, MODE_UNSET, PilotActivation

READY = "READY"
BLOCKED = "BLOCKED"
NOT_READY = "NOT_READY"
DEMO_ONLY = "DEMO_ONLY"
STATUSES = (READY, BLOCKED, NOT_READY, DEMO_ONLY)
_SEVERITY = {BLOCKED: 3, NOT_READY: 2, DEMO_ONLY: 1, READY: 0}

DIMENSIONS = ("ENGINEERING_READY", "BUSINESS_DATA_READY", "KNOWLEDGE_READY", "WORKFORCE_READY", "INTEGRATION_READY", "PRODUCTION_READY")

DEMO_PREFIX = "[DEMO] "  # every synthetic record's name starts with this; readiness counts it separately from real data
DEMO_NOTICE = "DEMO / SYNTHETIC — not a real business, record or claim."
DEMO_KNOWLEDGE_MARKER = "[DEMO / SYNTHETIC — NOT VERIFIED BUSINESS DATA]"

HALLA_LIMITATION = (
    "Klaros enforces its safety rules on the text it receives and stores. It cannot control what Halla's live agents say until Halla exposes "
    "safety-policy configuration, and it cannot deploy or configure the agents inside Halla."
)

WORKFORCE_NOT_DEPLOYED = "SPECIFIED_NOT_DEPLOYED"


class PilotError(Exception):
    pass


class PilotNotFound(PilotError):
    pass


class PilotRefused(PilotError):
    """The request is understood but must not be done (production, module not enabled...)."""


@dataclass(frozen=True)
class Check:
    key: str
    dimension: str
    status: str
    reason: str  # required for everything that is not READY; a short statement of fact for READY

    def as_dict(self) -> dict[str, str]:
        return {"key": self.key, "dimension": self.dimension, "status": self.status, "reason": self.reason}


@dataclass(frozen=True)
class Blocker:
    key: str
    blocker: str
    why: str
    owner: str
    needed: str
    status: str  # OPEN | BLOCKED_EXTERNAL | RESOLVED

    def as_dict(self) -> dict[str, str]:
        return {"key": self.key, "blocker": self.blocker, "why": self.why, "owner": self.owner, "what_is_needed": self.needed, "status": self.status}


class ApiCaller(Protocol):
    async def __call__(self, method: str, path: str, body: dict[str, Any] | None = None) -> tuple[int, Any]: ...


@dataclass(frozen=True)
class SeedContext:
    """What a demo seeder may use: the vertical's own HTTP API (in-process, as the signed-in user) and, for the one thing no API exposes
    (knowledge provenance), the tenant and actor to call the knowledge service with."""

    api: ApiCaller
    tenant_id: uuid.UUID
    actor_id: uuid.UUID | None


@dataclass
class PilotAdapter:
    key: str  # the VerticalExtension key
    title: str
    read_permission: Any
    manage_permission: Any
    demo_business_name: str
    # facts(tenant_id) -> {"config": {...}, "records": {name: {"total": n, "demo": n}}, "knowledge": status dict, "workforce": [agents], ...}
    facts: Callable[[uuid.UUID], Awaitable[dict[str, Any]]]
    # checks(facts) -> checks for engineering / business data / integration / domain areas (knowledge, workforce, production are generic)
    checks: Callable[[dict[str, Any]], list[Check]]
    blockers: Callable[[dict[str, Any]], list[Blocker]]
    chain: Callable[[dict[str, Any]], list[dict[str, Any]]]
    seed_demo: Callable[[SeedContext], Awaitable[dict[str, Any]]]
    save_config: Callable[[uuid.UUID, dict[str, Any]], Awaitable[dict[str, Any]]] | None = None
    knowledge_prefix: str = ""
    evidence: dict[str, Any] = field(default_factory=dict)


_REGISTRY: dict[str, PilotAdapter] = {}


def register_pilot(adapter: PilotAdapter) -> None:
    _REGISTRY[adapter.key] = adapter


def get_pilot(key: str) -> PilotAdapter:
    adapter = _REGISTRY.get(key)
    if adapter is None:
        raise PilotNotFound(f"no pilot is registered for '{key}'")
    return adapter


def registered_pilots() -> list[PilotAdapter]:
    return [a for _, a in sorted(_REGISTRY.items())]


def worst(statuses: list[str]) -> str:
    return max(statuses, key=lambda s: _SEVERITY[s]) if statuses else NOT_READY


# ------------------------------------------------------------------------------------------------ persistence
async def get_activation(tenant_id: uuid.UUID, key: str) -> PilotActivation | None:
    async with async_session_maker() as s:
        await set_tenant_context(s, tenant_id)
        return (await s.execute(select(PilotActivation).where(PilotActivation.tenant_id == tenant_id, PilotActivation.vertical_key == key))).scalar_one_or_none()


async def _upsert(tenant_id: uuid.UUID, key: str, **values: Any) -> PilotActivation:
    async with async_session_maker() as s:
        await set_tenant_context(s, tenant_id)
        row = (await s.execute(select(PilotActivation).where(PilotActivation.tenant_id == tenant_id, PilotActivation.vertical_key == key).with_for_update())).scalar_one_or_none()
        if row is None:
            row = PilotActivation(tenant_id=tenant_id, vertical_key=key, mode=MODE_UNSET)
            s.add(row)
        for k, v in values.items():
            setattr(row, k, v)
        await s.commit()
        await s.refresh(row)
        return row


async def module_enabled(tenant_id: uuid.UUID, key: str) -> bool:
    from app.services.vertical_extension_service import VerticalExtensionNotFoundError, VerticalExtensionService

    try:
        return await VerticalExtensionService(async_session_maker).is_enabled_for_organization(tenant_id, key)
    except VerticalExtensionNotFoundError:  # no registry row (e.g. an unseeded environment) means nothing can be enabled
        return False


# ------------------------------------------------------------------------------------------------ generic checks
def _knowledge_check(k: dict[str, Any]) -> Check:
    total, seeded, verified = k.get("total", 0), k.get("seeded", 0), k.get("verified", 0)
    demo = sum(1 for c in k.get("categories", []) if c.get("provenance") == "DEMO_SYNTHETIC")
    if total and verified == total:
        return Check("knowledge", "KNOWLEDGE_READY", READY, f"all {total} knowledge categories are verified business data")
    if seeded == 0:
        return Check("knowledge", "KNOWLEDGE_READY", NOT_READY, "knowledge templates have not been created")
    if demo and demo == seeded and verified == 0:
        return Check("knowledge", "KNOWLEDGE_READY", DEMO_ONLY, f"{demo} knowledge categories hold DEMO / SYNTHETIC content; none is verified business data")
    return Check("knowledge", "KNOWLEDGE_READY", NOT_READY, f"{total - verified} of {total} knowledge categories are not verified business data ({demo} demo, {k.get('placeholders', 0)} placeholder)")


def _workforce_checks(agents: list[dict[str, Any]], expected: int) -> list[Check]:
    all_deployed = bool(agents) and all(a.get("deployment_status") != WORKFORCE_NOT_DEPLOYED for a in agents)
    return [
        Check("workforce_spec", "ENGINEERING_READY", READY if len(agents) == expected else NOT_READY, f"{len(agents)} of {expected} workforce agents are specified"),
        Check("workforce_deployed", "WORKFORCE_READY", READY if all_deployed else NOT_READY,
              "the workforce is deployed" if all_deployed else "the workforce is SPECIFIED — NOT DEPLOYED (deploying agents is a Halla-side action)"),
        Check("workforce_safety_control", "WORKFORCE_READY", BLOCKED, HALLA_LIMITATION),
    ]


async def _halla_check(tenant_id: uuid.UUID) -> Check:
    from app.integrations.workforce import get_workforce_integration

    try:
        report = await get_workforce_integration().get_status(tenant_id)
    except Exception:  # a status probe must never break the readiness view
        return Check("halla_connection", "INTEGRATION_READY", NOT_READY, "the Halla connection status could not be read")
    if report.status.value == "CONNECTED" and report.mode == "live":
        return Check("halla_connection", "INTEGRATION_READY", READY, "Halla is connected (live)")
    if report.status.value == "CONNECTED":
        return Check("halla_connection", "INTEGRATION_READY", DEMO_ONLY, f"Halla reports connected in '{report.mode}' mode, which is not a live connection")
    return Check("halla_connection", "INTEGRATION_READY", NOT_READY, f"Halla is not connected ({report.status.value})")


# ------------------------------------------------------------------------------------------------ evaluation
async def evaluate(tenant_id: uuid.UUID, key: str) -> dict[str, Any]:
    adapter = get_pilot(key)
    enabled = await module_enabled(tenant_id, key)
    act = await get_activation(tenant_id, key)
    mode = act.mode if act else MODE_UNSET
    base = {"key": key, "title": adapter.title, "enabled": enabled, "mode": mode, "demo_label": DEMO_NOTICE if mode == MODE_DEMO_SYNTHETIC else None,
            "demo_seeded_at": act.demo_seeded_at.isoformat() if act and act.demo_seeded_at else None, "demo_summary": (act.demo_summary if act else None),
            "evidence": adapter.evidence, "halla_limitation": HALLA_LIMITATION}
    if not enabled:
        reason = "the module is not enabled for this business"
        dims = {d: {"status": NOT_READY, "reasons": [reason]} for d in DIMENSIONS}
        return {**base, "status": NOT_READY, "dimensions": dims, "checks": [], "blockers": [], "chain": [], "facts": {}}

    facts = await adapter.facts(tenant_id)
    checks = list(adapter.checks(facts))
    checks.append(_knowledge_check(facts["knowledge"]))
    checks.extend(_workforce_checks(facts["workforce"], expected=3))
    checks.append(await _halla_check(tenant_id))
    blockers = adapter.blockers(facts)

    dims: dict[str, dict[str, Any]] = {}
    for d in DIMENSIONS[:-1]:
        mine = [c for c in checks if c.dimension == d]
        status = worst([c.status for c in mine]) if mine else NOT_READY
        dims[d] = {"status": status, "reasons": [c.reason for c in mine if c.status != READY]}
    open_blockers = [b for b in blockers if b.status != "RESOLVED"]
    prod_reasons = [f"{DIMENSIONS[i]} is {dims[d]['status']}" for i, d in enumerate(DIMENSIONS[:-1]) if dims[d]["status"] != READY]
    prod_reasons += [f"open blocker: {b.blocker}" for b in open_blockers]
    dims["PRODUCTION_READY"] = {"status": READY if not prod_reasons else BLOCKED, "reasons": prod_reasons}
    overall = READY if dims["PRODUCTION_READY"]["status"] == READY else (DEMO_ONLY if mode == MODE_DEMO_SYNTHETIC else worst([dims[d]["status"] for d in DIMENSIONS[:-1]]))
    return {**base, "status": overall, "dimensions": dims, "checks": [c.as_dict() for c in checks], "blockers": [b.as_dict() for b in blockers],
            "chain": adapter.chain(facts), "facts": {k: v for k, v in facts.items() if k in ("records", "config")}}


async def overview(tenant_id: uuid.UUID) -> dict[str, Any]:
    pilots = [await evaluate(tenant_id, a.key) for a in registered_pilots()]
    return {"pilots": [{k: p[k] for k in ("key", "title", "enabled", "mode", "demo_label", "status", "dimensions", "blockers")} for p in pilots],
            "production_ready_count": sum(1 for p in pilots if p["dimensions"]["PRODUCTION_READY"]["status"] == READY), "halla_limitation": HALLA_LIMITATION}


# ------------------------------------------------------------------------------------------------ business config + demo seeding
async def save_business_config(tenant_id: uuid.UUID, key: str, body: dict[str, Any]) -> dict[str, Any]:
    adapter = get_pilot(key)
    if adapter.save_config is None:
        raise PilotRefused("this pilot keeps its configuration in its own endpoint")
    if not await module_enabled(tenant_id, key):
        raise PilotRefused("the module is not enabled for this business")
    return await adapter.save_config(tenant_id, body)


async def seed_demo(tenant_id: uuid.UUID, key: str, api: ApiCaller, actor_id: uuid.UUID | None = None) -> dict[str, Any]:
    adapter = get_pilot(key)
    if str(get_settings().ENV).lower() == "production":
        raise PilotRefused("synthetic demo data can only be created locally; it is refused in production")
    if not await module_enabled(tenant_id, key):
        raise PilotRefused("enable the module before creating its demo")
    act = await get_activation(tenant_id, key)
    if act and act.demo_seeded_at:
        return {"already_seeded": True, "demo_seeded_at": act.demo_seeded_at.isoformat(), "summary": act.demo_summary}
    summary = await adapter.seed_demo(SeedContext(api=api, tenant_id=tenant_id, actor_id=actor_id))
    await _upsert(tenant_id, key, mode=MODE_DEMO_SYNTHETIC, demo_seeded_at=datetime.now(timezone.utc), demo_summary=summary)
    return {"already_seeded": False, "summary": summary}


async def require_ok(api: ApiCaller, method: str, path: str, body: dict[str, Any] | None = None, *, ok: tuple[int, ...] = (200, 201)) -> Any:
    status, data = await api(method, path, body)
    if status not in ok:
        raise PilotError(f"demo step failed: {method} {path} returned {status}")
    return data


def demo_knowledge_text(title: str, body: str) -> str:
    """Synthetic knowledge content. It carries the demo marker, never the placeholder marker, and is stored with provenance DEMO_SYNTHETIC."""
    return f"# {title}\n\n{DEMO_KNOWLEDGE_MARKER}\n\n> {DEMO_NOTICE} Written for a local walk-through. Do not quote it to a real customer.\n\n{body}\n"


def validate_business_config(body: dict[str, Any], *, text_keys: tuple[str, ...], list_keys: tuple[str, ...], country_keys: tuple[str, ...] = ()) -> dict[str, Any]:
    """Shared, strict validation for a vertical's structured business configuration. Unknown keys are refused; values are short text or short
    lists of short text; countries are ISO-3166 alpha-2. Nothing here is a secret and nothing may look like one."""
    allowed = set(text_keys) | set(list_keys) | {"synthetic"}
    unknown = sorted(set(body) - allowed)
    if unknown:
        raise PilotError(f"unknown configuration field(s): {', '.join(unknown)}")
    out: dict[str, Any] = {}
    for k in text_keys:
        if k in body and body[k] is not None:
            if not isinstance(body[k], str) or len(body[k]) > 2000:
                raise PilotError(f"{k} must be text of at most 2000 characters")
            out[k] = body[k].strip()
    for k in list_keys:
        if k in body and body[k] is not None:
            v = body[k]
            if not isinstance(v, list) or len(v) > 50 or any(not isinstance(i, str) or not i.strip() or len(i) > 100 for i in v):
                raise PilotError(f"{k} must be a list of at most 50 short text values")
            vals = [i.strip() for i in v]
            if k in country_keys:
                vals = [i.upper() for i in vals]
                if any(len(i) != 2 or not i.isalpha() for i in vals):
                    raise PilotError(f"{k} must contain two-letter country codes")
            out[k] = vals
    if "synthetic" in body:
        if not isinstance(body["synthetic"], bool):
            raise PilotError("synthetic must be true or false")
        out["synthetic"] = body["synthetic"]
    return out


async def demo_label(tenant_id: uuid.UUID, key: str) -> str | None:
    """The banner a screen must show when this tenant's pilot holds demo data; None otherwise."""
    act = await get_activation(tenant_id, key)
    return DEMO_NOTICE if act and act.mode == MODE_DEMO_SYNTHETIC else None
