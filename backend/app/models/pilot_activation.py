"""Generic pilot activation record: one row per (tenant, vertical).

It carries the pilot's MODE (a clearly-marked synthetic demo, or not yet set) and the structured business configuration for verticals
without a configuration table of their own. It never names a vertical (the key is `VerticalExtension.key`) and never holds secrets,
personal data or verified-knowledge claims.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, DateTime, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TenantScopedMixin

MODE_UNSET = "UNSET"
MODE_DEMO_SYNTHETIC = "DEMO_SYNTHETIC"


class PilotActivation(TenantScopedMixin, Base):
    __tablename__ = "pilot_activations"
    __table_args__ = (UniqueConstraint("tenant_id", "vertical_key", name="uq_pilot_activations_tenant_vertical"),)

    vertical_key: Mapped[str] = mapped_column(String(100), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), nullable=False, default=MODE_UNSET, server_default=MODE_UNSET)
    business_config: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    demo_seeded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    demo_summary: Mapped[dict | None] = mapped_column(JSON, nullable=True)
