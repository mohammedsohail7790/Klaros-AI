"""Re-create the pilot-activation table, and the medical-tourism intake columns an abandoned branch carried.

0065_medical_tourism_pilot_intake / 0066_dropshipping_pilot_domain / 0067_pilot_activation branched from 0064
alongside trunk and were deleted (never applied anywhere; they conflict outright with trunk's own 0066_mt_referrals,
which independently added two of the same patient_leads columns — confirmed by replaying them against a fresh
database here). Deleting them left `alembic upgrade head` with one head again; nothing needs a downgrade path back
through them. One real thing from that branch survives and is re-created directly here, on trunk: the
`pilot_activations` table (app/models/pilot_activation.py, app/services/pilot_activation.py, the generic
`/api/v1/pilots` router all depend on it) and the medical_tourism_patient_leads columns app/models/medical_tourism.py
still declares (patient_country, budget_range, inquiry_type, urgency_type, contact_consent, contact_preference,
medical_info_consent, consent_recorded_at, consent_wording_version, safety_category, safety_flagged_at,
preferred_provider_id) — preferred_language and preferred_contact_time are skipped as trunk's 0066_mt_referrals
already has them. knowledge_files.provenance, that branch's other addition, was already re-added by 0087.

Rollback: `alembic downgrade 0087_knowledge_provenance` removes only what this revision itself added.

Revision ID: 0088_merge_pilot_activation
Revises: 0087_knowledge_provenance
Create Date: 2026-12-18
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0088_merge_pilot_activation"
down_revision: Union[str, None] = "0087_knowledge_provenance"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_UUID = sa.Uuid(as_uuid=True)
_PATIENT = "medical_tourism_patient_leads"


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

    with op.batch_alter_table(_PATIENT) as batch_op:
        batch_op.add_column(sa.Column("patient_country", sa.String(2), nullable=True))
        batch_op.add_column(sa.Column("budget_range", sa.String(64), nullable=True))
        batch_op.add_column(sa.Column("inquiry_type", sa.String(32), nullable=True))
        batch_op.add_column(sa.Column("urgency_type", sa.String(24), nullable=True))
        batch_op.add_column(sa.Column("contact_consent", sa.Boolean(), nullable=True))
        batch_op.add_column(sa.Column("contact_preference", sa.String(16), nullable=True))
        batch_op.add_column(sa.Column("medical_info_consent", sa.Boolean(), nullable=True))
        batch_op.add_column(sa.Column("consent_recorded_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("consent_wording_version", sa.String(32), nullable=True))
        batch_op.add_column(sa.Column("safety_category", sa.String(40), nullable=True))
        batch_op.add_column(sa.Column("safety_flagged_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("preferred_provider_id", _UUID, nullable=True))
        batch_op.create_foreign_key(
            "fk_mt_patient_leads_preferred_provider", "medical_tourism_providers", ["preferred_provider_id"], ["id"]
        )
        batch_op.create_index("ix_medical_tourism_patient_leads_preferred_provider_id", ["preferred_provider_id"])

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
    with op.batch_alter_table(_PATIENT) as batch_op:
        batch_op.drop_index("ix_medical_tourism_patient_leads_preferred_provider_id")
        batch_op.drop_constraint("fk_mt_patient_leads_preferred_provider", type_="foreignkey")
        for col in (
            "patient_country", "budget_range", "inquiry_type", "urgency_type", "contact_consent", "contact_preference",
            "medical_info_consent", "consent_recorded_at", "consent_wording_version", "safety_category", "safety_flagged_at",
            "preferred_provider_id",
        ):
            batch_op.drop_column(col)
    op.drop_index("ix_pilot_activations_tenant_id", table_name="pilot_activations")
    op.drop_table("pilot_activations")
