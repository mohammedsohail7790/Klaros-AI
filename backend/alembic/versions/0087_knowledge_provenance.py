"""Knowledge files: provenance column.

Additive only: one nullable column on knowledge_files (provenance), where it stays NULL for existing rows ("not stated", never treated as verified).
The model (app/models/knowledge.py) already defines this column; this migration was missing, so a fresh database could not create a knowledge file.

Rollback: `alembic downgrade 0086_dropshipping_pay_reminders` drops the column.

Revision ID: 0087_knowledge_provenance
Revises: 0086_dropshipping_pay_reminders
Create Date: 2026-12-18
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0087_knowledge_provenance"
down_revision: Union[str, None] = "0086_dropshipping_pay_reminders"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("knowledge_files", sa.Column("provenance", sa.String(length=24), nullable=True))


def downgrade() -> None:
    op.drop_column("knowledge_files", "provenance")
