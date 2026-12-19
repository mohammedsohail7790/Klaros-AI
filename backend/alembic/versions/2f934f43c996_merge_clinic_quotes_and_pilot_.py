"""merge clinic_quotes and pilot_activation heads

Revision ID: 2f934f43c996
Revises: 0087_clinic_quotes, 0088_merge_pilot_activation
Create Date: 2026-12-19 17:20:30.412427

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '2f934f43c996'
down_revision: Union[str, None] = ('0087_clinic_quotes', '0088_merge_pilot_activation')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
