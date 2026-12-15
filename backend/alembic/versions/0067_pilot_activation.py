"""Pilot activation: one generic row per (tenant, vertical) holding the pilot's mode and structured business configuration.

`pilot_activations` is vertical-agnostic (the key is the `VerticalExtension.key`). It records:

    mode              UNSET | DEMO_SYNTHETIC   whether this tenant's pilot data is a clearly-marked local demo
    business_config   structured business configuration for verticals that have no table of their own (never secrets)
    demo_seeded_at    when the synthetic demo set was created (NULL = never)
    demo_summary      counts only, never personal data

Real row-level security (four per-command policies on `current_tenant_id()`), PostgreSQL only, as in 0066.

Revision ID: 0067
Revises: 0066
Create Date: 2026-10-05

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0067"
down_revision: Union[str, None] = "0066"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_UUID = sa.Uuid(as_uuid=True)


def upgrade() -> None:
    op.create_table(
        "pilot_activations",
        sa.Column("id", _UUID, primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("tenant_id", _UUID, nullable=False),
        sa.Column("vertical_key", sa.String(100), nullable=False),
        sa.Column("mode", sa.String(20), nullable=False, server_default="UNSET"),
        sa.Column("business_config", sa.JSON(), nullable=True),
        sa.Column("demo_seeded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("demo_summary", sa.JSON(), nullable=True),
        sa.UniqueConstraint("tenant_id", "vertical_key", name="uq_pilot_activations_tenant_vertical"),
    )
    op.create_index("ix_pilot_activations_tenant_id", "pilot_activations", ["tenant_id"])
    if op.get_bind().dialect.name != "postgresql":
        return
    op.execute("ALTER TABLE pilot_activations ENABLE ROW LEVEL SECURITY")
    op.execute("CREATE POLICY tenant_select ON pilot_activations FOR SELECT USING (tenant_id = current_tenant_id())")
    op.execute("CREATE POLICY tenant_insert ON pilot_activations FOR INSERT WITH CHECK (tenant_id = current_tenant_id())")
    op.execute("CREATE POLICY tenant_update ON pilot_activations FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())")
    op.execute("CREATE POLICY tenant_delete ON pilot_activations FOR DELETE USING (tenant_id = current_tenant_id())")


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for policy in ("tenant_select", "tenant_insert", "tenant_update", "tenant_delete"):
            op.execute(f"DROP POLICY IF EXISTS {policy} ON pilot_activations")
    op.drop_index("ix_pilot_activations_tenant_id", table_name="pilot_activations")
    op.drop_table("pilot_activations")
