"""The weekly owner digest: proof, not just a pitch, that the AI "gets smarter every week".

The Morning Brief (app/services/morning_brief_service.py) already runs daily and writes a real
MorningBrief row from real insights.* tool output — but it is only ever surfaced in-app, and only
notifies the owner at all when a brief happens to contain a HIGH-priority insight. An owner who
never opens the dashboard sees nothing. This service does not re-derive anything: it rolls up the
past 7 days' already-generated MorningBrief rows (each one real data, not invented here) plus a
same-window count of automation runs, completed calls, automated AuditLog actions and lead activity,
into one real email.

Piggybacks on the Event Worker's existing tick (see app/main.py's combine_on_tick), exactly like
MorningBriefService.check_and_generate_scheduled — no second scheduler. Idempotent by construction:
NotificationService.notify()'s dedupe_key (keyed on the ISO year/week) means sending this twice for
the same tenant in the same week is a harmless no-op, so "is it due" only needs to check the local
day/time, never "did I already send this week".

The "X tasks handled automatically" line and its examples come from real AuditLog rows written by
ToolRegistry._audit() for every successful tool execution (action="tool.execute:<tool>", tool=<tool
name>) whose actor was not a human (AI/SYSTEM/AGENT/WORKFLOW, never USER or MCP_CLIENT, since those
are a person's own action or an external client's). "Leads captured" is a plain count of Lead rows
created in the window; "leads followed up" is the count of distinct leads an automated actor touched
(any AuditLog row with entity_type="lead" in the window) — both from the real Lead/AuditLog tables,
never invented. Same house rule as everywhere else: no "hours saved" figure here, because no
per-task-type time estimate is documented anywhere in this codebase to compute one from.
"""

import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.db.session import set_tenant_context
from app.models.actor import ActorType
from app.models.audit_log import AuditLog
from app.models.automation import AutomationExecution, ExecutionStatus
from app.models.crm import Lead
from app.models.morning_brief import MorningBrief
from app.models.notification import NotificationPriority, NotificationType
from app.models.organization import Organization
from app.models.voice import CallSession, CallStatus
from app.services.notification_service import NotificationService

_DIGEST_WEEKDAY = 0  # Monday, local to the tenant — same local-time fields the Morning Brief already uses
_AUTOMATED_ACTORS = (ActorType.AI, ActorType.SYSTEM, ActorType.AGENT, ActorType.WORKFLOW)
_MAX_TASK_EXAMPLES = 3


def _label(tool_name: str) -> str:
    """"crm.acknowledge_enquiry" -> "crm acknowledge enquiry" — the real tool name, just de-punctuated."""
    return tool_name.replace(".", " ").replace("_", " ")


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
            task_rows = (
                await session.execute(
                    select(AuditLog.tool, func.count())
                    .select_from(AuditLog)
                    .where(
                        AuditLog.created_at >= window_start,
                        AuditLog.result == "success",
                        AuditLog.tool.is_not(None),
                        AuditLog.actor_type.in_(_AUTOMATED_ACTORS),
                    )
                    .group_by(AuditLog.tool)
                    .order_by(func.count().desc())
                )
            ).all()
            leads_captured = (
                await session.execute(
                    select(func.count())
                    .select_from(Lead)
                    .where(Lead.created_at >= window_start)
                )
            ).scalar_one()
            leads_followed_up = (
                await session.execute(
                    select(func.count(distinct(AuditLog.entity_id)))
                    .select_from(AuditLog)
                    .where(
                        AuditLog.created_at >= window_start,
                        AuditLog.entity_type == "lead",
                        AuditLog.actor_type.in_(_AUTOMATED_ACTORS),
                    )
                )
            ).scalar_one()

        tasks_handled = sum(count for _tool, count in task_rows)
        if not briefs and automations_run == 0 and calls_handled == 0 and tasks_handled == 0 and leads_captured == 0:
            return  # a tenant with nothing real to report gets no digest — never a fabricated "all quiet" email
        recommendation_count = sum(len(b.source_data.get("recommendations", [])) for b in briefs)
        insight_count = sum(len(b.source_data.get("insights", [])) for b in briefs)

        lines = [f"This week, Klaros AI handled {calls_handled} call(s) and completed {automations_run} automation(s) on its own."]
        if insight_count or recommendation_count:
            lines.append(f"It also surfaced {insight_count} insight(s) and {recommendation_count} recommendation(s) across {len(briefs)} daily brief(s).")
        if tasks_handled:
            examples = ", ".join(f"{count} {_label(tool)}" for tool, count in task_rows[:_MAX_TASK_EXAMPLES])
            lines.append(f"It also handled {tasks_handled} task(s) on its own this week — including {examples}.")
        if leads_captured or leads_followed_up:
            lines.append(f"It captured {leads_captured} lead(s) and followed up on {leads_followed_up} of them, automatically.")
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
