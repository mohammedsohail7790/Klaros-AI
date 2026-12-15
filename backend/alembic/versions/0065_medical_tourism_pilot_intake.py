"""Medical Tourism pilot: operational intake fields on `medical_tourism_patient_leads` and knowledge provenance.

Additive and backward compatible: every new column is nullable (no default needed, no backfill), so existing rows
keep working unchanged. Only the Medical Tourism vertical's extension table is touched — nothing is added to the
core `leads` table. RLS on both tables is unchanged (both are already tenant-isolated).

`medical_tourism_patient_leads`
  patient_country          ISO-3166 alpha-2 of where the patient lives
  preferred_language       short language code
  preferred_contact_time   free text window, e.g. "weekday evenings"
  budget_range             free text, patient-declared
  inquiry_type             what the enquiry is about (validated in the API, not here)
  urgency_type             patient-declared urgency (validated in the API)
  contact_consent          may we contact the patient?
  contact_preference       preferred channel
  medical_info_consent     explicit consent to store `medical_history_summary`
  consent_recorded_at      when consent was captured
  consent_wording_version  which configured wording the patient saw
  safety_category          result of the deterministic safety classifier — a category label only, never text
  safety_flagged_at        when a non-normal category was recorded
  preferred_provider_id    a provider a person (or the patient) chose; never inferred by the system

`knowledge_files`
  provenance               VERIFIED_BUSINESS | PATIENT_PROVIDED | AI_GENERATED; NULL = unspecified (never treated as verified)

No index is added: the dashboard reads a tenant's patient leads as one small set already served by the existing
`tenant_id` / `lead_id` access paths; the only new foreign key (`preferred_provider_id`) is indexed.

Revision ID: 0065
Revises: 0064
Create Date: 2026-10-04

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0065"
down_revision: Union[str, None] = "0064"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_PATIENT = "medical_tourism_patient_leads"


def upgrade() -> None:
    with op.batch_alter_table(_PATIENT) as batch_op:
        batch_op.add_column(sa.Column("patient_country", sa.String(2), nullable=True))
        batch_op.add_column(sa.Column("preferred_language", sa.String(16), nullable=True))
        batch_op.add_column(sa.Column("preferred_contact_time", sa.String(64), nullable=True))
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
        batch_op.add_column(sa.Column("preferred_provider_id", sa.Uuid(as_uuid=True), nullable=True))
        batch_op.create_foreign_key(
            "fk_mt_patient_leads_preferred_provider", "medical_tourism_providers", ["preferred_provider_id"], ["id"]
        )
        batch_op.create_index("ix_medical_tourism_patient_leads_preferred_provider_id", ["preferred_provider_id"])

    with op.batch_alter_table("knowledge_files") as batch_op:
        batch_op.add_column(sa.Column("provenance", sa.String(24), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("knowledge_files") as batch_op:
        batch_op.drop_column("provenance")

    with op.batch_alter_table(_PATIENT) as batch_op:
        batch_op.drop_index("ix_medical_tourism_patient_leads_preferred_provider_id")
        batch_op.drop_constraint("fk_mt_patient_leads_preferred_provider", type_="foreignkey")
        for col in (
            "preferred_provider_id", "safety_flagged_at", "safety_category", "consent_wording_version",
            "consent_recorded_at", "medical_info_consent", "contact_preference", "contact_consent", "urgency_type",
            "inquiry_type", "budget_range", "preferred_contact_time", "preferred_language", "patient_country",
        ):
            batch_op.drop_column(col)
