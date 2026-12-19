"""The weekly owner digest: proof, not just a pitch, that the AI "gets smarter every week".

The Morning Brief (app/services/morning_brief_service.py) already runs daily and writes a real
MorningBrief row from real insights.* tool output — but it is only ever surfaced in-app, and only
notifies the owner at all when a brief happens to contain a HIGH-priority insight. An owner who
never opens the dashboard sees nothing. This service does not re-derive anything: it rolls up the
past 7 days' already-generated MorningBrief rows (each one real data, not invented here) plus a
same-window count of automation runs and completed calls, into one real email.

Piggybacks on the Event Worker's existing tick (see app/main.py's combine_on_tick), exactly like
MorningBriefService.check_and_generate_scheduled — no second scheduler. Idempotent by construction:
NotificationService.notify()'s dedupe_key (keyed on the ISO year/week) means sending this twice for
the same tenant in the same week is a harmless no-op, so "is it due" only needs to check the local
day/time, never "did I already send this week".
"""

import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.db.session import set_tenant_context
from app.models.automation import AutomationExecution, ExecutionStatus
from app.models.morning_brief import MorningBrief
from app.models.notification import NotificationPriority, NotificationType
from app.models.organization import Organization
from app.models.voice import CallSession, CallStatus
from app.services.notification_service import NotificationService

_DIGEST_WEEKDAY = 0  # Monday, local to the tenant — same local-time fields the Morning Brief already uses


class WeeklyDigestService:
    def __init__(self, session_factory: async_sessionmaker) -> None:
        self._session_factory = session_factory
        self._notifications = NotificationService(session_factory)

    async def check_and_send_scheduled(self, *, now_override: datetime | None = None) -> None:
        """`now_override` exists only so a test can pin "today" to the digest's weekday (production
        never passes it) — the one thing check_and_generate_scheduled's otherwise-identical scheduling
        pattern doesn't need, since every day is a valid day for a DAILY brief."""
        # CROSS_TENANT_SYSTEM discovery — Organization only (same documented exception
        # MorningBriefService.check_and_generate_scheduled uses, for the same reason: finding which
        # orgs are due has no single tenant to scope to). Every per-tenant read below opens its own
        # session with set_tenant_context() first.
        async with self._session_factory() as session:
            orgs = (
                await session.execute(select(Organization).where(Organization.morning_brief_enabled.is_(True)))
            ).scalars().all()

        for org in orgs:
            try:
                tz = ZoneInfo(org.morning_brief_timezone)
            except Exception:  # noqa: BLE001 — a bad stored tz string must never crash the worker loop
                tz = ZoneInfo("UTC")
            local_now = (now_override.astimezone(tz) if now_override is not None else datetime.now(tz))
            if local_now.weekday() != _DIGEST_WEEKDAY:
                continue
            try:
                hour_str, minute_str = org.morning_brief_local_time.split(":")
                target = local_now.replace(hour=int(hour_str), minute=int(minute_str), second=0, microsecond=0)
            except (ValueError, IndexError):
                continue
            if local_now < target:
                continue
            await self._send_for(org.id, local_now)

    async def _send_for(self, tenant_id: uuid.UUID, local_now: datetime) -> None:
        window_start = (local_now - timedelta(days=7)).astimezone(timezone.utc)
        async with self._session_factory() as session:
            await set_tenant_context(session, tenant_id)
            briefs = (
                await session.execute(
                    select(MorningBrief)
                    .where(MorningBrief.created_at >= window_start)
                    .order_by(MorningBrief.brief_date)
                )
            ).scalars().all()
            automations_run = (
                await session.execute(
                    select(func.count())
                    .select_from(AutomationExecution)
                    .where(AutomationExecution.completed_at >= window_start, AutomationExecution.status == ExecutionStatus.COMPLETED)
                )
            ).scalar_one()
            calls_handled = (
                await session.execute(
                    select(func.count())
                    .select_from(CallSession)
                    .where(CallSession.ended_at >= window_start, CallSession.status == CallStatus.COMPLETED)
                )
            ).scalar_one()

        if not briefs and automations_run == 0 and calls_handled == 0:
            return  # a tenant with nothing real to report gets no digest — never a fabricated "all quiet" email
        recommendation_count = sum(len(b.source_data.get("recommendations", [])) for b in briefs)
        insight_count = sum(len(b.source_data.get("insights", [])) for b in briefs)

        lines = [f"This week, Klaros AI handled {calls_handled} call(s) and completed {automations_run} automation(s) on its own."]
        if insight_count or recommendation_count:
            lines.append(f"It also surfaced {insight_count} insight(s) and {recommendation_count} recommendation(s) across {len(briefs)} daily brief(s).")
        body = " ".join(lines)

        iso_year, iso_week, _ = local_now.isocalendar()
        await self._notifications.notify(
            tenant_id,
            NotificationType.WEEKLY_DIGEST,
            title="Your week with Klaros AI",
            body=body,
            priority=NotificationPriority.LOW,
            dedupe_key=f"weekly_digest:{tenant_id}:{iso_year}-{iso_week}",
        )
