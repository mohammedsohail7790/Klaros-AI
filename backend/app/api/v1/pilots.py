"""Pilot activation API (`/api/v1/pilots`): one generic surface over every registered vertical pilot.

    GET  /pilots                              readiness of every pilot the caller may read
    GET  /pilots/{key}                        full readiness: six dimensions, granular checks, production blocker matrix, chain
    PUT  /pilots/{key}/business-config        structured business configuration (verticals without their own config endpoint)
    POST /pilots/{key}/demo/seed              create the LOCAL SYNTHETIC demo set (refused in production; idempotent)
    PUT  /pilots/{key}/knowledge/{category}   write a knowledge category; `attest_verified` is a person's attestation that it is true

Permissions are the vertical's own READ_/MANAGE_ pair. Nothing here sends anything outside Klaros.
"""

from __future__ import annotations

from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.api.deps import CurrentUser, get_current_user
from app.db.session import async_session_maker
from app.models.rbac import role_has_permission
from app.services import medical_tourism_activation  # noqa: F401  (registers the pilot adapter)
from app.services import pilot_activation as pa

# dropshipping_activation (the other pilot adapter) is NOT imported here: it is written against the pre-Phase-A
# dropshipping schema (app.models.dropshipping.Enquiry and friends), which no longer exists — superseded by the
# real catalog store (Supplier/Product/Sku/Order/OrderLine/SupplierOrder/Shipment, see 0080_dropshipping_store).
# Re-enable it once it is rewritten against that schema; until then it would fail to import.
from app.services.knowledge_provenance import PLACEHOLDER_MARKER, VERIFIED_BUSINESS
from app.services.knowledge_service import KnowledgeService

router = APIRouter(prefix="/pilots", tags=["pilots"])


def _adapter(key: str) -> pa.PilotAdapter:
    try:
        return pa.get_pilot(key)
    except pa.PilotNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


def _can(user: CurrentUser, permission: Any) -> bool:
    return user.role is not None and role_has_permission(user.role, permission)


def _read(user: CurrentUser, adapter: pa.PilotAdapter) -> None:
    if not _can(user, adapter.read_permission):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")


def _manage(user: CurrentUser, adapter: pa.PilotAdapter) -> None:
    if not _can(user, adapter.manage_permission):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")


def _in_process_caller(request: Request) -> pa.ApiCaller:
    """Call this same application's own routes, in-process, as the signed-in user (same token, same validation, same events)."""
    transport = httpx.ASGITransport(app=request.app)
    headers = {"Authorization": request.headers.get("authorization", "")}

    async def call(method: str, path: str, body: dict[str, Any] | None = None) -> tuple[int, Any]:
        async with httpx.AsyncClient(transport=transport, base_url="http://pilot.internal", timeout=120) as c:
            r = await c.request(method, path, json=body, headers=headers)
        try:
            return r.status_code, r.json()
        except ValueError:
            return r.status_code, {}

    return call


@router.get("")
async def list_pilots(current_user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    readable = [a for a in pa.registered_pilots() if _can(current_user, a.read_permission)]
    if not readable:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
    full = await pa.overview(current_user.tenant_id)
    return {**full, "pilots": [p for p in full["pilots"] if p["key"] in {a.key for a in readable}]}


@router.get("/{key}")
async def get_pilot(key: str, current_user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    adapter = _adapter(key)
    _read(current_user, adapter)
    return await pa.evaluate(current_user.tenant_id, key)


@router.put("/{key}/business-config")
async def put_business_config(key: str, body: dict, current_user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    adapter = _adapter(key)
    _manage(current_user, adapter)
    try:
        return await pa.save_business_config(current_user.tenant_id, key, body)
    except pa.PilotRefused as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except pa.PilotError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/{key}/demo/seed")
async def seed_demo(key: str, request: Request, current_user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    adapter = _adapter(key)
    _manage(current_user, adapter)
    try:
        return await pa.seed_demo(current_user.tenant_id, key, _in_process_caller(request), current_user.id)
    except pa.PilotRefused as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except pa.PilotError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.put("/{key}/knowledge/{category}")
async def put_knowledge(key: str, category: str, body: dict, current_user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    """Write one knowledge category. `attest_verified: true` records a person's statement that the content is true business information: it is
    refused for empty/short content and for anything still carrying the placeholder or demo marker. Without it the file stays unverified."""
    adapter = _adapter(key)
    _manage(current_user, adapter)
    content = body.get("content")
    attest = body.get("attest_verified", False)
    if not isinstance(content, str) or not content.strip() or len(content) > 20000:
        raise HTTPException(status_code=422, detail="content must be non-empty text of at most 20000 characters")
    if not isinstance(attest, bool):
        raise HTTPException(status_code=422, detail="attest_verified must be true or false")
    facts = await adapter.facts(current_user.tenant_id)
    cat = next((c for c in facts["knowledge"]["categories"] if c["key"] == category.upper()), None)
    if cat is None:
        raise HTTPException(status_code=404, detail="knowledge category not found")
    if attest:
        if len(content.strip()) < 40:
            raise HTTPException(status_code=422, detail="verified content must be at least 40 characters")
        if PLACEHOLDER_MARKER in content or pa.DEMO_KNOWLEDGE_MARKER in content or pa.DEMO_NOTICE in content:
            raise HTTPException(status_code=422, detail="content still contains a placeholder or demo marker and cannot be attested as verified")
    saved = await KnowledgeService(async_session_maker).set_file(
        current_user.tenant_id, cat["path"], content, actor_id=current_user.id, provenance=VERIFIED_BUSINESS if attest else None
    )
    return {"category": cat["key"], "path": cat["path"], "provenance": saved.provenance, "verified": bool(attest)}
