"""The weekly owner digest: driven by the same Event Worker tick as the Morning Brief scheduler
(app/services/weekly_digest_service.py), fires once a tenant-local Monday has arrived, and only
when there is something real to report."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.db.session import async_session_maker
from app.models.actor import ActorType
from app.models.audit_log import AuditLog
from app.models.crm import Lead, LeadSource
from app.models.notification import Notification, NotificationType
from app.models.organization import Organization
from app.services.weekly_digest_service import WeeklyDigestService

pytestmark = pytest.mark.asyncio


def _next_monday_at(now_utc: datetime, hhmm_offset_minutes: int) -> datetime:
    days_ahead = (0 - now_utc.weekday()) % 7  # 0 = Monday
    return now_utc + timedelta(days=days_ahead, minutes=hhmm_offset_minutes)


async def _make_org(*, enabled: bool, local_time: str) -> uuid.UUID:
    async with async_session_maker() as session:
        org = Organization(
            name="Digest Co", slug=f"digest-co-{uuid.uuid4().hex[:8]}",
            morning_brief_enabled=enabled, morning_brief_local_time=local_time, morning_brief_timezone="UTC",
        )
        session.add(org)
        await session.commit()
        await session.refresh(org)
        return org.id


async def test_a_tenant_with_nothing_real_this_week_gets_no_digest() -> None:
    now_utc = datetime.now(timezone.utc)
    monday_in_past = _next_monday_at(now_utc, -5)
    org_id = await _make_org(enabled=True, local_time=monday_in_past.strftime("%H:%M"))

    await WeeklyDigestService(async_session_maker).check_and_send_scheduled(now_override=monday_in_past)

    async with async_session_maker() as session:
        rows = (await session.execute(select(Notification).where(Notification.tenant_id == org_id))).scalars().all()
    assert rows == []


async def test_a_tenant_with_real_call_activity_gets_one_digest_and_it_is_idempotent() -> None:
    import app.models.voice as voice_models

    now_utc = datetime.now(timezone.utc)
    monday_in_past = _next_monday_at(now_utc, -5)
    org_id = await _make_org(enabled=True, local_time=monday_in_past.strftime("%H:%M"))

    async with async_session_maker() as session:
        session.add(
            voice_models.CallSession(
                tenant_id=org_id, provider="twilio", external_call_id=f"CA{uuid.uuid4().hex[:16]}",
                status=voice_models.CallStatus.COMPLETED, outcome="NEW_LEAD_CREATED",
                started_at=now_utc - timedelta(days=1), ended_at=now_utc - timedelta(days=1),
            )
        )
        await session.commit()

    service = WeeklyDigestService(async_session_maker)
    await service.check_and_send_scheduled(now_override=monday_in_past)
    await service.check_and_send_scheduled(now_override=monday_in_past)  # same tenant-week: must not double-send

    async with async_session_maker() as session:
        rows = (await session.execute(select(Notification).where(Notification.tenant_id == org_id))).scalars().all()
    assert len(rows) == 1
    assert rows[0].type == NotificationType.WEEKLY_DIGEST
    assert "1 call" in rows[0].body


async def test_a_tenant_whose_local_monday_has_not_arrived_yet_gets_nothing() -> None:
    now_utc = datetime.now(timezone.utc)
    monday_in_future = _next_monday_at(now_utc, +120)
    if monday_in_future.weekday() != 0:
        pytest.skip("weekday wrapped past Monday for this offset; not the scenario under test")
    org_id = await _make_org(enabled=True, local_time=monday_in_future.strftime("%H:%M"))

    await WeeklyDigestService(async_session_maker).check_and_send_scheduled(now_override=monday_in_future - timedelta(hours=3))

    async with async_session_maker() as session:
        rows = (await session.execute(select(Notification).where(Notification.tenant_id == org_id))).scalars().all()
    assert rows == []


async def test_a_disabled_tenant_is_skipped_even_on_monday() -> None:
    now_utc = datetime.now(timezone.utc)
    monday_in_past = _next_monday_at(now_utc, -5)
    org_id = await _make_org(enabled=False, local_time=monday_in_past.strftime("%H:%M"))

    await WeeklyDigestService(async_session_maker).check_and_send_scheduled(now_override=monday_in_past)

    async with async_session_maker() as session:
        rows = (await session.execute(select(Notification).where(Notification.tenant_id == org_id))).scalars().all()
    assert rows == []


async def test_automated_tool_runs_are_reported_as_tasks_handled_and_a_user_action_is_not() -> None:
    now_utc = datetime.now(timezone.utc)
    monday_in_past = _next_monday_at(now_utc, -5)
    org_id = await _make_org(enabled=True, local_time=monday_in_past.strftime("%H:%M"))

    async with async_session_maker() as session:
        session.add_all(
            [
                AuditLog(
                    tenant_id=org_id, actor_type=ActorType.AI, actor_id=None, action="tool.execute:crm.acknowledge_enquiry",
                    tool="crm.acknowledge_enquiry", result="success", created_at=now_utc - timedelta(days=1),
                ),
                AuditLog(
                    tenant_id=org_id, actor_type=ActorType.AGENT, actor_id=None, action="tool.execute:crm.acknowledge_enquiry",
                    tool="crm.acknowledge_enquiry", result="success", created_at=now_utc - timedelta(days=2),
                ),
                # a human doing the same thing must never be counted as something the AI "handled automatically"
                AuditLog(
                    tenant_id=org_id, actor_type=ActorType.USER, actor_id=None, action="tool.execute:crm.acknowledge_enquiry",
                    tool="crm.acknowledge_enquiry", result="success", created_at=now_utc - timedelta(days=1),
                ),
            ]
        )
        await session.commit()

    await WeeklyDigestService(async_session_maker).check_and_send_scheduled(now_override=monday_in_past)

    async with async_session_maker() as session:
        rows = (await session.execute(select(Notification).where(Notification.tenant_id == org_id))).scalars().all()
    assert len(rows) == 1
    assert "handled 2 task" in rows[0].body
    assert "crm acknowledge enquiry" in rows[0].body


async def test_leads_captured_and_followed_up_are_reported_from_real_rows() -> None:
    now_utc = datetime.now(timezone.utc)
    monday_in_past = _next_monday_at(now_utc, -5)
    org_id = await _make_org(enabled=True, local_time=monday_in_past.strftime("%H:%M"))

    async with async_session_maker() as session:
        lead = Lead(tenant_id=org_id, name="A Lead", source=LeadSource.WEB, created_at=now_utc - timedelta(days=1))
        session.add(lead)
        await session.commit()
        await session.refresh(lead)
        session.add(
            AuditLog(
                tenant_id=org_id, actor_type=ActorType.AI, actor_id=None, action="crm.enquiry_acknowledged",
                entity_type="lead", entity_id=lead.id, result="success", created_at=now_utc - timedelta(hours=12),
            )
        )
        await session.commit()

    await WeeklyDigestService(async_session_maker).check_and_send_scheduled(now_override=monday_in_past)

    async with async_session_maker() as session:
        rows = (await session.execute(select(Notification).where(Notification.tenant_id == org_id))).scalars().all()
    assert len(rows) == 1
    assert "captured 1 lead" in rows[0].body and "followed up on 1" in rows[0].body
