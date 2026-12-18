"""Merge the pilot-activation and dropshipping migration chains.

Both branched from 0064_lead_external_reference: the Medical Tourism pilot chain as
0065_medical_tourism_pilot_intake -> 0067_pilot_activation (originally -> 0066_dropshipping_pilot_domain,
until that migration was removed along with the never-functional Dropshipping pilot feature it
belonged to), and the main line continuing on through 0065_halla_consent_evidence and eventually to
0086_dropshipping_pay_reminders. With 0066 gone, `alembic upgrade head` found two heads and refused
to run. This revision joins them and changes nothing in the schema.

Rollback: `alembic downgrade 0067` (or `0086_dropshipping_pay_reminders`) removes only this marker.

Revision ID: 0087_merge_pilot_activation_and_dropshipping
Revises: 0067, 0086_dropshipping_pay_reminders
Create Date: 2026-12-18
"""
from typing import Sequence, Union

revision: str = "0087_merge_pilot_activation_and_dropshipping"
down_revision: Union[str, Sequence[str], None] = ("0067", "0086_dropshipping_pay_reminders")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
