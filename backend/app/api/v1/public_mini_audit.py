"""The free instant mini-audit, same unauthenticated/rate-limited shape as public_contact.py.
No ContactMessage row, no tenant -- a visitor, not a customer yet -- see mini_audit_service.py."""

from fastapi import APIRouter, Depends, status

from app.core.rate_limit import rate_limit
from app.services.mini_audit_service import MiniAuditRequest, MiniAuditResult, generate_mini_audit

router = APIRouter(prefix="/public/mini-audit", tags=["public-mini-audit"])

_rate_limit_dependency = Depends(rate_limit("public_mini_audit", limit_setting="RATE_LIMIT_MINI_AUDIT_PER_MINUTE", window_seconds=60))


@router.post("", status_code=status.HTTP_200_OK, dependencies=[_rate_limit_dependency])
async def run_mini_audit(payload: MiniAuditRequest) -> MiniAuditResult:
    return await generate_mini_audit(payload)
