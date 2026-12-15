"""Dropshipping pilot: the product / supplier / enquiry / order / shipment / return tables, with real row-level security.

Eight tenant-scoped tables (see app/models/dropshipping.py for the reasoning behind each):

    dropshipping_pilot_config   one row per tenant: the business's structured configuration
    dropshipping_suppliers      non-secret supplier reference data (never credentials)
    dropshipping_products       the catalogue; price, cost, stock, delivery window, return eligibility are all NULLABLE (unknown stays unknown)
    dropshipping_enquiries      one-to-one extension of a core lead (commerce intake fields, consent, safety label, last evaluation)
    dropshipping_orders         orders (payment/fulfillment status are RECORDS entered by staff; nothing is processed)
    dropshipping_order_items    line items with price/cost snapshots
    dropshipping_shipments      manually entered shipping information (tracking_source = MANUAL)
    dropshipping_returns        return requests and recorded refund state

Also promotes the `dropshipping` VerticalExtension registry row from registry-only to ACTIVE with its real capabilities (the single source
of truth is app/data/vertical_extension_seed.py, as for medical_tourism in 0049).

On PostgreSQL every table gets ROW LEVEL SECURITY with the four per-command policies on `current_tenant_id()` (the proven 0053-0063 pattern).
The restricted application role already inherits table privileges through the default privileges set by `provision_app_role`.

Revision ID: 0066
Revises: 0065
Create Date: 2026-10-05

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0066"
down_revision: Union[str, None] = "0065"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_TABLES = (
    "dropshipping_pilot_config",
    "dropshipping_suppliers",
    "dropshipping_products",
    "dropshipping_enquiries",
    "dropshipping_orders",
    "dropshipping_order_items",
    "dropshipping_shipments",
    "dropshipping_returns",
)

_UUID = sa.Uuid(as_uuid=True)


def _std() -> list[sa.Column]:
    return [
        sa.Column("id", _UUID, primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("tenant_id", _UUID, nullable=False),
    ]


def _tenant_index(table: str) -> None:
    op.create_index(f"ix_{table}_tenant_id", table, ["tenant_id"])


def _create_real_policies(table: str) -> None:
    op.execute(f"CREATE POLICY tenant_select ON {table} FOR SELECT USING (tenant_id = current_tenant_id())")
    op.execute(f"CREATE POLICY tenant_insert ON {table} FOR INSERT WITH CHECK (tenant_id = current_tenant_id())")
    op.execute(
        f"CREATE POLICY tenant_update ON {table} FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())"
    )
    op.execute(f"CREATE POLICY tenant_delete ON {table} FOR DELETE USING (tenant_id = current_tenant_id())")


def upgrade() -> None:
    op.create_table(
        "dropshipping_pilot_config",
        *_std(),
        sa.Column("business_description", sa.Text(), nullable=True),
        sa.Column("target_customer", sa.Text(), nullable=True),
        sa.Column("market_country", sa.String(2), nullable=True),
        sa.Column("currency", sa.String(3), nullable=True),
        sa.Column("languages", sa.JSON(), nullable=True),
        sa.Column("product_categories", sa.JSON(), nullable=True),
        sa.Column("selling_channels", sa.JSON(), nullable=True),
        sa.Column("service_areas", sa.JSON(), nullable=True),
        sa.Column("supplier_model", sa.String(24), nullable=True),
        sa.Column("fulfillment_model", sa.String(24), nullable=True),
        sa.Column("return_window_days", sa.Integer(), nullable=True),
        sa.Column("min_margin_pct", sa.Numeric(5, 2), nullable=True),
        sa.Column("first_response_target_hours", sa.Integer(), nullable=True),
        sa.UniqueConstraint("tenant_id", name="uq_dropshipping_pilot_config_tenant"),
    )
    _tenant_index("dropshipping_pilot_config")

    op.create_table(
        "dropshipping_suppliers",
        *_std(),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("country", sa.String(2), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("contact_email", sa.String(255), nullable=True),
        sa.Column("lead_days_min", sa.Integer(), nullable=True),
        sa.Column("lead_days_max", sa.Integer(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("idempotency_key", sa.String(255), nullable=True),
        sa.UniqueConstraint("tenant_id", "idempotency_key", name="uq_dropshipping_suppliers_tenant_idempotency_key"),
    )
    _tenant_index("dropshipping_suppliers")

    op.create_table(
        "dropshipping_products",
        *_std(),
        sa.Column("sku", sa.String(64), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("category", sa.String(120), nullable=True),
        sa.Column("supplier_id", _UUID, sa.ForeignKey("dropshipping_suppliers.id"), nullable=True),
        sa.Column("supplier_sku", sa.String(64), nullable=True),
        sa.Column("cost", sa.Numeric(14, 2), nullable=True),
        sa.Column("selling_price", sa.Numeric(14, 2), nullable=True),
        sa.Column("currency", sa.String(3), nullable=True),
        sa.Column("availability_status", sa.String(20), nullable=False),
        sa.Column("stock_quantity", sa.Integer(), nullable=True),
        sa.Column("shipping_regions", sa.JSON(), nullable=True),
        sa.Column("delivery_days_min", sa.Integer(), nullable=True),
        sa.Column("delivery_days_max", sa.Integer(), nullable=True),
        sa.Column("return_eligible", sa.Boolean(), nullable=True),
        sa.Column("return_window_days", sa.Integer(), nullable=True),
        sa.Column("knowledge_ref", sa.String(255), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("idempotency_key", sa.String(255), nullable=True),
        sa.UniqueConstraint("tenant_id", "sku", name="uq_dropshipping_products_tenant_sku"),
        sa.UniqueConstraint("tenant_id", "idempotency_key", name="uq_dropshipping_products_tenant_idempotency_key"),
    )
    _tenant_index("dropshipping_products")
    op.create_index("ix_dropshipping_products_category", "dropshipping_products", ["category"])
    op.create_index("ix_dropshipping_products_supplier_id", "dropshipping_products", ["supplier_id"])
    op.create_index("ix_dropshipping_products_status", "dropshipping_products", ["status"])

    op.create_table(
        "dropshipping_enquiries",
        *_std(),
        sa.Column("lead_id", _UUID, sa.ForeignKey("leads.id"), nullable=False),
        sa.Column("product_id", _UUID, sa.ForeignKey("dropshipping_products.id"), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=True),
        sa.Column("budget_min", sa.Numeric(14, 2), nullable=True),
        sa.Column("budget_max", sa.Numeric(14, 2), nullable=True),
        sa.Column("budget_currency", sa.String(3), nullable=True),
        sa.Column("purchase_intent", sa.String(20), nullable=True),
        sa.Column("customer_country", sa.String(2), nullable=True),
        sa.Column("shipping_country", sa.String(2), nullable=True),
        sa.Column("preferred_language", sa.String(16), nullable=True),
        sa.Column("preferred_contact_channel", sa.String(16), nullable=True),
        sa.Column("urgency_type", sa.String(16), nullable=True),
        sa.Column("contact_consent", sa.Boolean(), nullable=True),
        sa.Column("consent_recorded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("consent_wording_version", sa.String(32), nullable=True),
        sa.Column("safety_category", sa.String(40), nullable=True),
        sa.Column("safety_flagged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("evaluated_fields", sa.JSON(), nullable=True),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("tenant_id", "lead_id", name="uq_dropshipping_enquiries_tenant_lead"),
    )
    _tenant_index("dropshipping_enquiries")
    op.create_index("ix_dropshipping_enquiries_lead_id", "dropshipping_enquiries", ["lead_id"])
    op.create_index("ix_dropshipping_enquiries_product_id", "dropshipping_enquiries", ["product_id"])

    op.create_table(
        "dropshipping_orders",
        *_std(),
        sa.Column("order_number", sa.String(32), nullable=False),
        sa.Column("lead_id", _UUID, sa.ForeignKey("leads.id"), nullable=True),
        sa.Column("customer_id", _UUID, sa.ForeignKey("customers.id"), nullable=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("payment_status", sa.String(20), nullable=False),
        sa.Column("fulfillment_status", sa.String(20), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("subtotal", sa.Numeric(14, 2), nullable=False),
        sa.Column("shipping_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("total", sa.Numeric(14, 2), nullable=False),
        sa.Column("ship_to_country", sa.String(2), nullable=False),
        sa.Column("ship_to_city", sa.String(120), nullable=True),
        sa.Column("supplier_id", _UUID, sa.ForeignKey("dropshipping_suppliers.id"), nullable=True),
        sa.Column("fulfillment_reference", sa.String(120), nullable=True),
        sa.Column("fulfillment_adapter", sa.String(16), nullable=False),
        sa.Column("is_mock", sa.Boolean(), nullable=False),
        sa.Column("status_reason", sa.String(255), nullable=True),
        sa.Column("created_by", _UUID, nullable=True),
        sa.Column("idempotency_key", sa.String(255), nullable=True),
        sa.UniqueConstraint("tenant_id", "order_number", name="uq_dropshipping_orders_tenant_order_number"),
        sa.UniqueConstraint("tenant_id", "idempotency_key", name="uq_dropshipping_orders_tenant_idempotency_key"),
    )
    _tenant_index("dropshipping_orders")
    op.create_index("ix_dropshipping_orders_lead_id", "dropshipping_orders", ["lead_id"])
    op.create_index("ix_dropshipping_orders_customer_id", "dropshipping_orders", ["customer_id"])
    op.create_index("ix_dropshipping_orders_status", "dropshipping_orders", ["status"])
    op.create_index("ix_dropshipping_orders_fulfillment_status", "dropshipping_orders", ["fulfillment_status"])

    op.create_table(
        "dropshipping_order_items",
        *_std(),
        sa.Column("order_id", _UUID, sa.ForeignKey("dropshipping_orders.id"), nullable=False),
        sa.Column("product_id", _UUID, sa.ForeignKey("dropshipping_products.id"), nullable=True),
        sa.Column("sku", sa.String(64), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price", sa.Numeric(14, 2), nullable=False),
        sa.Column("unit_cost", sa.Numeric(14, 2), nullable=True),
        sa.Column("line_total", sa.Numeric(14, 2), nullable=False),
    )
    _tenant_index("dropshipping_order_items")
    op.create_index("ix_dropshipping_order_items_order_id", "dropshipping_order_items", ["order_id"])

    op.create_table(
        "dropshipping_shipments",
        *_std(),
        sa.Column("order_id", _UUID, sa.ForeignKey("dropshipping_orders.id"), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("carrier", sa.String(80), nullable=True),
        sa.Column("method", sa.String(80), nullable=True),
        sa.Column("tracking_number", sa.String(120), nullable=True),
        sa.Column("tracking_source", sa.String(16), nullable=False),
        sa.Column("est_delivery_from", sa.Date(), nullable=True),
        sa.Column("est_delivery_to", sa.Date(), nullable=True),
        sa.Column("shipped_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("tenant_id", "order_id", name="uq_dropshipping_shipments_tenant_order"),
    )
    _tenant_index("dropshipping_shipments")
    op.create_index("ix_dropshipping_shipments_order_id", "dropshipping_shipments", ["order_id"])

    op.create_table(
        "dropshipping_returns",
        *_std(),
        sa.Column("order_id", _UUID, sa.ForeignKey("dropshipping_orders.id"), nullable=False),
        sa.Column("order_item_id", _UUID, sa.ForeignKey("dropshipping_order_items.id"), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("reason_code", sa.String(32), nullable=False),
        sa.Column("reason_detail", sa.Text(), nullable=True),
        sa.Column("eligibility", sa.String(16), nullable=False),
        sa.Column("eligibility_note", sa.String(255), nullable=True),
        sa.Column("decided_by", _UUID, nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("refund_amount", sa.Numeric(14, 2), nullable=True),
        sa.Column("refund_currency", sa.String(3), nullable=True),
        sa.Column("refund_status", sa.String(16), nullable=False),
        sa.Column("refund_recorded_by", _UUID, nullable=True),
        sa.Column("refund_recorded_at", sa.DateTime(timezone=True), nullable=True),
    )
    _tenant_index("dropshipping_returns")
    op.create_index("ix_dropshipping_returns_order_id", "dropshipping_returns", ["order_id"])
    op.create_index("ix_dropshipping_returns_status", "dropshipping_returns", ["status"])

    # Promote the registry row now that its table family ships (single source of truth: the seed module).
    from app.data.vertical_extension_seed import DROPSHIPPING_ID, SEED_VERTICALS

    updated = next(v for v in SEED_VERTICALS if v["id"] == DROPSHIPPING_ID)
    vertical_extensions = sa.table(
        "vertical_extensions",
        sa.column("id", _UUID),
        sa.column("version", sa.String),
        sa.column("status", sa.String),
        sa.column("capabilities", sa.JSON),
        sa.column("description", sa.Text),
    )
    op.execute(
        vertical_extensions.update()
        .where(vertical_extensions.c.id == DROPSHIPPING_ID)
        .values(
            version=updated["version"], status=str(updated["status"]), capabilities=updated["capabilities"], description=updated["description"]
        )
    )

    if op.get_bind().dialect.name != "postgresql":
        return  # RLS is PostgreSQL-only, as in every RLS migration since 0040
    for table in _TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        _create_real_policies(table)


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for table in _TABLES:
            for policy in ("tenant_select", "tenant_insert", "tenant_update", "tenant_delete"):
                op.execute(f"DROP POLICY IF EXISTS {policy} ON {table}")

    vertical_extensions = sa.table(
        "vertical_extensions",
        sa.column("id", _UUID),
        sa.column("version", sa.String),
        sa.column("status", sa.String),
        sa.column("capabilities", sa.JSON),
        sa.column("description", sa.Text),
    )
    from app.data.vertical_extension_seed import DROPSHIPPING_ID

    op.execute(
        vertical_extensions.update()
        .where(vertical_extensions.c.id == DROPSHIPPING_ID)
        .values(
            version="0.0.0-registry-only",
            status="BETA",
            capabilities=[],
            description="Supplier/product/order/fulfillment domain. Table family ships in a later phase; this row exists so the registry mechanism can be exercised now.",
        )
    )

    for table in reversed(_TABLES):
        op.drop_table(table)
