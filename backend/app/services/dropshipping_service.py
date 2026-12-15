"""Dropshipping pilot service: configuration, suppliers, catalogue, enquiries, orders, fulfillment, shipping and returns.

Every method takes the tenant id and sets the tenant context first (real row-level security applies). Status changes go through the lifecycle
module only. Nothing here contacts a supplier, a carrier or a payment provider, and nothing invents a price, stock level, delivery window or
supplier detail: unknown values stay None and the callers route that to a person.
"""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import get_settings
from app.db.session import set_tenant_context
from app.models.crm import Customer, Lead
from app.models.dropshipping import (
    Availability,
    Eligibility,
    Enquiry,
    FulfillmentStatus as F,
    Order,
    OrderItem,
    OrderStatus as O,
    PaymentStatus as P,
    PilotConfig,
    Product,
    ProductStatus,
    RefundRecordStatus,
    ReturnRequest,
    ReturnStatus as R,
    Shipment,
    ShipmentStatus as S,
    Supplier,
    SupplierStatus,
)
from app.services import dropshipping_lifecycle as lc
from app.services.dropshipping_fulfillment import FulfillmentError, adapter_for

logger = structlog.get_logger(__name__)

PURCHASE_INTENTS = ("BROWSING", "CONSIDERING", "READY_TO_BUY")
URGENCY_TYPES = ("LOW", "MEDIUM", "HIGH")
CONTACT_CHANNELS = ("PHONE", "EMAIL", "MESSAGING", "ANY")
SUPPLIER_MODELS = ("SUPPLIER_DIRECT", "AGGREGATOR", "MANUAL_SOURCING")
FULFILLMENT_MODELS = ("SUPPLIER_SHIPS", "THIRD_PARTY_LOGISTICS", "MANUAL")
RETURN_REASONS = ("DEFECTIVE", "NOT_AS_DESCRIBED", "WRONG_ITEM", "CHANGED_MIND", "DAMAGED_IN_TRANSIT", "LATE_DELIVERY", "OTHER")
CONSENT_WORDING_VERSION = "ds-consent-v1"
CONSENT_WORDING = "I agree that this business may contact me about my enquiry using the details I have provided."


class NotFoundError(Exception):
    pass


class ConflictError(Exception):
    pass


class ValidationError(Exception):
    """An input is not acceptable. The message names the field, never the value."""


_SKU_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._\-/]{0,63}$")


def _choice(value: Any, allowed: tuple[str, ...], field: str, *, required: bool = False) -> str | None:
    if value is None or value == "":
        if required:
            raise ValidationError(f"{field} is required")
        return None
    v = str(value).strip().upper()
    if v not in allowed:
        raise ValidationError(f"{field} must be one of: {', '.join(allowed)}")
    return v


def _country(value: Any, field: str, *, required: bool = False) -> str | None:
    if value is None or value == "":
        if required:
            raise ValidationError(f"{field} is required")
        return None
    v = str(value).strip().upper()
    if len(v) != 2 or not v.isalpha():
        raise ValidationError(f"{field} must be a two-letter country code")
    return v


def _currency(value: Any, field: str = "currency", *, required: bool = False) -> str | None:
    if value is None or value == "":
        if required:
            raise ValidationError(f"{field} is required")
        return None
    v = str(value).strip().upper()
    if len(v) != 3 or not v.isalpha():
        raise ValidationError(f"{field} must be a three-letter currency code")
    return v


def _decimal(value: Any, field: str, *, allow_none: bool = True, minimum: Decimal | None = Decimal("0")) -> Decimal | None:
    if value is None or value == "":
        if allow_none:
            return None
        raise ValidationError(f"{field} is required")
    try:
        d = Decimal(str(value))
    except InvalidOperation as exc:
        raise ValidationError(f"{field} must be a number") from exc
    if not d.is_finite() or (minimum is not None and d < minimum) or d > Decimal("99999999999.99"):
        raise ValidationError(f"{field} is out of range")
    return lc.money(d)


def _int(value: Any, field: str, *, minimum: int = 0, maximum: int = 100000) -> int | None:
    if value is None or value == "":
        return None
    try:
        n = int(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"{field} must be a whole number") from exc
    if n < minimum or n > maximum:
        raise ValidationError(f"{field} is out of range")
    return n


def _codes(value: Any, field: str) -> list[str] | None:
    if value is None:
        return None
    if not isinstance(value, (list, tuple)) or len(value) > 250:
        raise ValidationError(f"{field} must be a list of two-letter country codes")
    out: list[str] = []
    for c in value:
        code = _country(c, field, required=True)
        if code not in out:
            out.append(code)
    return out


def _text_list(value: Any, field: str, *, max_items: int = 50, max_len: int = 120) -> list[str] | None:
    if value is None:
        return None
    if not isinstance(value, (list, tuple)) or len(value) > max_items:
        raise ValidationError(f"{field} must be a short list of text values")
    out = []
    for v in value:
        t = str(v).strip()
        if not t or len(t) > max_len:
            raise ValidationError(f"{field} contains an invalid entry")
        out.append(t)
    return out


# ------------------------------------------------------------------------------------------------------- serialisation


def product_to_dict(p: Product, *, supplier_name: str | None = None) -> dict[str, Any]:
    """Catalogue view. `margin_pct` and `delivery_window` exist only when the business recorded the inputs; `data_gaps` names everything still unknown."""
    gaps = [
        name for name, missing in (
            ("selling_price", p.selling_price is None), ("cost", p.cost is None), ("stock", p.availability_status == Availability.UNKNOWN and p.stock_quantity is None),
            ("delivery_window", p.delivery_days_min is None or p.delivery_days_max is None), ("shipping_regions", p.shipping_regions is None),
            ("return_eligibility", p.return_eligible is None), ("supplier", p.supplier_id is None),
        ) if missing
    ]
    return {
        "id": str(p.id), "product_id": str(p.id), "sku": p.sku, "name": p.name, "description": p.description, "category": p.category,
        "supplier_id": str(p.supplier_id) if p.supplier_id else None, "supplier_name": supplier_name, "supplier_sku": p.supplier_sku,
        "cost": str(p.cost) if p.cost is not None else None, "selling_price": str(p.selling_price) if p.selling_price is not None else None,
        "currency": p.currency, "margin_pct": str(lc.margin_pct(p.selling_price, p.cost)) if lc.margin_pct(p.selling_price, p.cost) is not None else None,
        "availability_status": p.availability_status, "stock_quantity": p.stock_quantity, "shipping_regions": p.shipping_regions,
        "delivery_days_min": p.delivery_days_min, "delivery_days_max": p.delivery_days_max,
        "delivery_window": lc.delivery_window_label(p.delivery_days_min, p.delivery_days_max),
        "return_eligible": p.return_eligible, "return_window_days": p.return_window_days, "knowledge_ref": p.knowledge_ref, "status": p.status,
        "data_gaps": gaps, "created_at": p.created_at.isoformat() if p.created_at else None, "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


def supplier_to_dict(s: Supplier) -> dict[str, Any]:
    # Reference data only: this model has no credential field, so there is nothing secret that could be returned.
    return {
        "id": str(s.id), "name": s.name, "country": s.country, "status": s.status, "contact_email": s.contact_email,
        "lead_days_min": s.lead_days_min, "lead_days_max": s.lead_days_max, "notes": s.notes, "created_at": s.created_at.isoformat() if s.created_at else None,
    }


def config_to_dict(c: PilotConfig | None) -> dict[str, Any]:
    c = c or PilotConfig(tenant_id=uuid.uuid4())
    return {
        "business_description": c.business_description, "target_customer": c.target_customer, "market_country": c.market_country, "currency": c.currency,
        "languages": c.languages or [], "product_categories": c.product_categories or [], "selling_channels": c.selling_channels or [],
        "service_areas": c.service_areas or [], "supplier_model": c.supplier_model, "fulfillment_model": c.fulfillment_model,
        "return_window_days": c.return_window_days, "min_margin_pct": str(c.min_margin_pct) if c.min_margin_pct is not None else None,
        "first_response_target_hours": c.first_response_target_hours,
    }


def order_to_dict(o: Order, items: list[OrderItem] | None = None, shipment: Shipment | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": str(o.id), "order_number": o.order_number, "lead_id": str(o.lead_id) if o.lead_id else None, "status": o.status,
        "payment_status": o.payment_status, "fulfillment_status": o.fulfillment_status, "currency": o.currency, "subtotal": str(o.subtotal),
        "shipping_amount": str(o.shipping_amount), "total": str(o.total), "ship_to_country": o.ship_to_country, "ship_to_city": o.ship_to_city,
        "fulfillment_adapter": o.fulfillment_adapter, "fulfillment_reference": o.fulfillment_reference, "data_origin": "MOCKED" if o.is_mock else "REAL",
        "status_reason": o.status_reason, "created_at": o.created_at.isoformat() if o.created_at else None,
        "updated_at": o.updated_at.isoformat() if o.updated_at else None,
        "next": {"order": sorted(lc.allowed_next("order", o.status)), "fulfillment": sorted(lc.allowed_next("fulfillment", o.fulfillment_status)),
                 "payment": sorted(lc.allowed_next("payment", o.payment_status))},
    }
    if items is not None:
        out["items"] = [
            {"id": str(i.id), "product_id": str(i.product_id) if i.product_id else None, "sku": i.sku, "name": i.name, "quantity": i.quantity,
             "unit_price": str(i.unit_price), "line_total": str(i.line_total)}  # unit_cost is internal and never returned here
            for i in items
        ]
    if shipment is not None:
        out["shipment"] = shipment_to_dict(shipment)
    return out


def shipment_to_dict(s: Shipment) -> dict[str, Any]:
    return {
        "status": s.status, "carrier": s.carrier, "method": s.method, "tracking_number": s.tracking_number,
        "tracking_source": s.tracking_source, "live_tracking": False,  # Klaros has no carrier integration: shipping data is entered by staff
        "est_delivery_from": s.est_delivery_from.isoformat() if s.est_delivery_from else None,
        "est_delivery_to": s.est_delivery_to.isoformat() if s.est_delivery_to else None,
        "shipped_at": s.shipped_at.isoformat() if s.shipped_at else None, "delivered_at": s.delivered_at.isoformat() if s.delivered_at else None,
    }


def return_to_dict(r: ReturnRequest, *, include_detail: bool = False) -> dict[str, Any]:
    out = {
        "id": str(r.id), "order_id": str(r.order_id), "status": r.status, "reason_code": r.reason_code, "eligibility": r.eligibility,
        "eligibility_note": r.eligibility_note, "decided_at": r.decided_at.isoformat() if r.decided_at else None,
        "refund_amount": str(r.refund_amount) if r.refund_amount is not None else None, "refund_currency": r.refund_currency,
        "refund_status": r.refund_status, "refund_recorded_at": r.refund_recorded_at.isoformat() if r.refund_recorded_at else None,
        "created_at": r.created_at.isoformat() if r.created_at else None, "next": sorted(lc.allowed_next("return", r.status)),
    }
    if include_detail:
        out["reason_detail"] = r.reason_detail  # the customer's own words: single-record view for managers only
    else:
        out["has_reason_detail"] = bool(r.reason_detail)
    return out


class DropshippingService:
    def __init__(self, session_factory: async_sessionmaker) -> None:
        self._sf = session_factory

    # ---------------------------------------------------------------------------------------------- configuration
    async def get_config(self, tenant_id: uuid.UUID) -> PilotConfig | None:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            return (await s.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()

    async def upsert_config(self, tenant_id: uuid.UUID, body: dict[str, Any]) -> PilotConfig:
        values: dict[str, Any] = {}
        if "business_description" in body:
            values["business_description"] = (str(body["business_description"]).strip()[:4000] or None) if body["business_description"] is not None else None
        if "target_customer" in body:
            values["target_customer"] = (str(body["target_customer"]).strip()[:2000] or None) if body["target_customer"] is not None else None
        if "market_country" in body:
            values["market_country"] = _country(body["market_country"], "market_country")
        if "currency" in body:
            values["currency"] = _currency(body["currency"])
        if "languages" in body:
            values["languages"] = _text_list(body["languages"], "languages", max_items=20, max_len=16)
        if "product_categories" in body:
            values["product_categories"] = _text_list(body["product_categories"], "product_categories")
        if "selling_channels" in body:
            values["selling_channels"] = _text_list(body["selling_channels"], "selling_channels", max_items=20)
        if "service_areas" in body:
            values["service_areas"] = _codes(body["service_areas"], "service_areas")
        if "supplier_model" in body:
            values["supplier_model"] = _choice(body["supplier_model"], SUPPLIER_MODELS, "supplier_model")
        if "fulfillment_model" in body:
            values["fulfillment_model"] = _choice(body["fulfillment_model"], FULFILLMENT_MODELS, "fulfillment_model")
        if "return_window_days" in body:
            values["return_window_days"] = _int(body["return_window_days"], "return_window_days", maximum=3650)
        if "min_margin_pct" in body:
            values["min_margin_pct"] = _decimal(body["min_margin_pct"], "min_margin_pct", minimum=Decimal("-100"))
        if "first_response_target_hours" in body:
            values["first_response_target_hours"] = _int(body["first_response_target_hours"], "first_response_target_hours", minimum=1, maximum=720)
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            cfg = (await s.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()
            if cfg is None:
                cfg = PilotConfig(tenant_id=tenant_id)
                s.add(cfg)
            for k, v in values.items():
                setattr(cfg, k, v)
            await s.commit()
            await s.refresh(cfg)
            return cfg

    # ---------------------------------------------------------------------------------------------- suppliers
    async def create_supplier(self, tenant_id: uuid.UUID, body: dict[str, Any]) -> tuple[Supplier, bool]:
        name = str(body.get("name") or "").strip()
        if not name or len(name) > 255:
            raise ValidationError("name is required (255 characters at most)")
        email = str(body["contact_email"]).strip() if body.get("contact_email") else None
        if email and (len(email) > 255 or "@" not in email):
            raise ValidationError("contact_email is not valid")
        lo, hi = _int(body.get("lead_days_min"), "lead_days_min", maximum=365), _int(body.get("lead_days_max"), "lead_days_max", maximum=365)
        if lo is not None and hi is not None and lo > hi:
            raise ValidationError("lead_days_min cannot exceed lead_days_max")
        key = str(body["idempotency_key"])[:255] if body.get("idempotency_key") else None
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            if key:
                existing = (await s.execute(select(Supplier).where(Supplier.tenant_id == tenant_id, Supplier.idempotency_key == key))).scalar_one_or_none()
                if existing is not None:
                    return existing, True
            sup = Supplier(
                tenant_id=tenant_id, name=name, country=_country(body.get("country"), "country"), status=SupplierStatus.ACTIVE, contact_email=email,
                lead_days_min=lo, lead_days_max=hi, notes=(str(body["notes"])[:2000] if body.get("notes") else None), idempotency_key=key,
            )
            s.add(sup)
            await s.commit()
            await s.refresh(sup)
            return sup, False

    async def list_suppliers(self, tenant_id: uuid.UUID) -> list[Supplier]:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            return list((await s.execute(select(Supplier).where(Supplier.tenant_id == tenant_id).order_by(Supplier.name))).scalars())

    # ---------------------------------------------------------------------------------------------- catalogue
    def _product_values(self, body: dict[str, Any], *, partial: bool) -> dict[str, Any]:
        v: dict[str, Any] = {}

        def has(k: str) -> bool:
            return (k in body) if partial else True

        if has("sku"):
            sku = str(body.get("sku") or "").strip()
            if not _SKU_RE.match(sku):
                raise ValidationError("sku is required (letters, digits, . _ - /; 64 characters at most)")
            v["sku"] = sku
        if has("name"):
            name = str(body.get("name") or "").strip()
            if not name or len(name) > 255:
                raise ValidationError("name is required (255 characters at most)")
            v["name"] = name
        for k, mx in (("description", 8000), ("category", 120), ("supplier_sku", 64), ("knowledge_ref", 255)):
            if has(k):
                v[k] = (str(body[k]).strip()[:mx] or None) if body.get(k) is not None else None
        if has("cost"):
            v["cost"] = _decimal(body.get("cost"), "cost")
        if has("selling_price"):
            v["selling_price"] = _decimal(body.get("selling_price"), "selling_price")
        if has("currency"):
            v["currency"] = _currency(body.get("currency"))
        if has("availability_status"):
            v["availability_status"] = _choice(body.get("availability_status") or Availability.UNKNOWN, tuple(a.value for a in Availability), "availability_status")
        if has("stock_quantity"):
            v["stock_quantity"] = _int(body.get("stock_quantity"), "stock_quantity", maximum=10_000_000)
        if has("shipping_regions"):
            v["shipping_regions"] = _codes(body.get("shipping_regions"), "shipping_regions")
        if has("delivery_days_min"):
            v["delivery_days_min"] = _int(body.get("delivery_days_min"), "delivery_days_min", maximum=365)
        if has("delivery_days_max"):
            v["delivery_days_max"] = _int(body.get("delivery_days_max"), "delivery_days_max", maximum=365)
        if has("return_eligible"):
            r = body.get("return_eligible")
            if r is not None and not isinstance(r, bool):
                raise ValidationError("return_eligible must be true, false or null (unknown)")
            v["return_eligible"] = r
        if has("return_window_days"):
            v["return_window_days"] = _int(body.get("return_window_days"), "return_window_days", maximum=3650)
        if has("status"):
            v["status"] = _choice(body.get("status") or ProductStatus.DRAFT, tuple(x.value for x in ProductStatus), "status")
        return v

    @staticmethod
    def _check_product(v: dict[str, Any], current: Product | None = None) -> None:
        def pick(k):
            return v[k] if k in v else (getattr(current, k) if current is not None else None)

        if (pick("selling_price") is not None or pick("cost") is not None) and not pick("currency"):
            raise ValidationError("currency is required when a price or cost is recorded")
        lo, hi = pick("delivery_days_min"), pick("delivery_days_max")
        if lo is not None and hi is not None and lo > hi:
            raise ValidationError("delivery_days_min cannot exceed delivery_days_max")

    async def create_product(self, tenant_id: uuid.UUID, body: dict[str, Any]) -> tuple[Product, bool]:
        v = self._product_values(body, partial=False)
        self._check_product(v)
        key = str(body["idempotency_key"])[:255] if body.get("idempotency_key") else None
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            if key:
                existing = (await s.execute(select(Product).where(Product.tenant_id == tenant_id, Product.idempotency_key == key))).scalar_one_or_none()
                if existing is not None:
                    return existing, True
            supplier_id = None
            if body.get("supplier_id"):
                supplier_id = await self._own_supplier(s, tenant_id, body["supplier_id"])
            product = Product(tenant_id=tenant_id, supplier_id=supplier_id, idempotency_key=key, **v)
            s.add(product)
            try:
                await s.commit()
            except IntegrityError as exc:
                await s.rollback()
                raise ConflictError("a product with this SKU already exists") from exc
            await s.refresh(product)
            return product, False

    async def _own_supplier(self, s, tenant_id: uuid.UUID, supplier_id: Any) -> uuid.UUID:
        try:
            sid = uuid.UUID(str(supplier_id))
        except ValueError as exc:
            raise ValidationError("supplier_id must be a UUID") from exc
        row = (await s.execute(select(Supplier.id).where(Supplier.id == sid, Supplier.tenant_id == tenant_id))).scalar_one_or_none()
        if row is None:
            raise NotFoundError("supplier not found")  # another tenant's supplier is indistinguishable from a missing one
        return sid

    async def update_product(self, tenant_id: uuid.UUID, product_id: uuid.UUID, body: dict[str, Any]) -> Product:
        v = self._product_values(body, partial=True)
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            p = (await s.execute(select(Product).where(Product.id == product_id, Product.tenant_id == tenant_id))).scalar_one_or_none()
            if p is None:
                raise NotFoundError("product not found")
            self._check_product(v, p)
            if "supplier_id" in body:
                p.supplier_id = await self._own_supplier(s, tenant_id, body["supplier_id"]) if body["supplier_id"] else None
            for k, val in v.items():
                setattr(p, k, val)
            try:
                await s.commit()
            except IntegrityError as exc:
                await s.rollback()
                raise ConflictError("a product with this SKU already exists") from exc
            await s.refresh(p)
            return p

    async def get_product(self, tenant_id: uuid.UUID, product_id: uuid.UUID) -> tuple[Product, str | None]:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            p = (await s.execute(select(Product).where(Product.id == product_id, Product.tenant_id == tenant_id))).scalar_one_or_none()
            if p is None:
                raise NotFoundError("product not found")
            name = (await s.execute(select(Supplier.name).where(Supplier.id == p.supplier_id))).scalar_one_or_none() if p.supplier_id else None
            return p, name

    async def list_products(self, tenant_id: uuid.UUID, *, status: str | None = None, category: str | None = None, limit: int = 50, offset: int = 0) -> tuple[list[tuple[Product, str | None]], int]:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            q = select(Product).where(Product.tenant_id == tenant_id)
            if status:
                q = q.where(Product.status == status.upper())
            if category:
                q = q.where(Product.category == category)
            total = (await s.execute(select(func.count()).select_from(q.subquery()))).scalar_one()
            rows = list((await s.execute(q.order_by(Product.name).limit(limit).offset(offset))).scalars())
            names = {r.id: r.name for r in (await s.execute(select(Supplier).where(Supplier.tenant_id == tenant_id))).scalars()}
            return [(p, names.get(p.supplier_id)) for p in rows], total

    # ---------------------------------------------------------------------------------------------- enquiries
    async def create_enquiry(self, tenant_id: uuid.UUID, lead_id: uuid.UUID, body: dict[str, Any]) -> Enquiry:
        quantity = _int(body.get("quantity"), "quantity", minimum=1, maximum=100000)
        bmin, bmax = _decimal(body.get("budget_min"), "budget_min"), _decimal(body.get("budget_max"), "budget_max")
        if bmin is not None and bmax is not None and bmin > bmax:
            raise ValidationError("budget_min cannot exceed budget_max")
        bcur = _currency(body.get("budget_currency"), "budget_currency")
        if (bmin is not None or bmax is not None) and not bcur:
            raise ValidationError("budget_currency is required when a budget is given")
        consent = body.get("contact_consent")
        if consent is not None and not isinstance(consent, bool):
            raise ValidationError("contact_consent must be true or false")
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            lead = (await s.execute(select(Lead).where(Lead.id == lead_id, Lead.tenant_id == tenant_id))).scalar_one_or_none()
            if lead is None:
                raise NotFoundError("lead not found")
            if (await s.execute(select(Enquiry.id).where(Enquiry.tenant_id == tenant_id, Enquiry.lead_id == lead_id))).scalar_one_or_none() is not None:
                raise ConflictError("this lead already has a Dropshipping enquiry")
            product_id = None
            if body.get("product_id"):
                try:
                    pid = uuid.UUID(str(body["product_id"]))
                except ValueError as exc:
                    raise ValidationError("product_id must be a UUID") from exc
                if (await s.execute(select(Product.id).where(Product.id == pid, Product.tenant_id == tenant_id))).scalar_one_or_none() is None:
                    raise NotFoundError("product not found")
                product_id = pid
            enq = Enquiry(
                tenant_id=tenant_id, lead_id=lead_id, product_id=product_id, quantity=quantity, budget_min=bmin, budget_max=bmax, budget_currency=bcur,
                purchase_intent=_choice(body.get("purchase_intent"), PURCHASE_INTENTS, "purchase_intent"),
                customer_country=_country(body.get("customer_country"), "customer_country"), shipping_country=_country(body.get("shipping_country"), "shipping_country"),
                preferred_language=(str(body["preferred_language"]).strip().lower()[:16] or None) if body.get("preferred_language") else None,
                preferred_contact_channel=_choice(body.get("preferred_contact_channel"), CONTACT_CHANNELS, "preferred_contact_channel"),
                urgency_type=_choice(body.get("urgency_type"), URGENCY_TYPES, "urgency_type"), contact_consent=consent,
                consent_recorded_at=datetime.now(timezone.utc) if consent is not None else None,
                consent_wording_version=((str(body.get("consent_wording_version") or CONSENT_WORDING_VERSION)).strip()[:32]) if consent is not None else None,
            )
            s.add(enq)
            await s.commit()
            await s.refresh(enq)
            return enq

    # ---------------------------------------------------------------------------------------------- orders
    @staticmethod
    def _order_number() -> str:
        return "DS-" + uuid.uuid4().hex[:8].upper()

    async def create_order(self, tenant_id: uuid.UUID, body: dict[str, Any], *, created_by: uuid.UUID | None) -> tuple[Order, bool]:
        is_mock = bool(body.get("is_mock"))
        if is_mock and str(get_settings().ENV).lower() in ("production", "prod"):
            raise ValidationError("mocked orders cannot be created in production")
        items_in = body.get("items")
        if not isinstance(items_in, list) or not items_in or len(items_in) > 50:
            raise ValidationError("items must be a non-empty list (50 at most)")
        country = _country(body.get("ship_to_country"), "ship_to_country", required=True)
        city = (str(body["ship_to_city"]).strip()[:120] or None) if body.get("ship_to_city") else None
        shipping_amount = _decimal(body.get("shipping_amount", 0), "shipping_amount", allow_none=False)
        key = str(body["idempotency_key"])[:255] if body.get("idempotency_key") else None
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            if key:
                existing = (await s.execute(select(Order).where(Order.tenant_id == tenant_id, Order.idempotency_key == key))).scalar_one_or_none()
                if existing is not None:
                    return existing, True
            lead_id = customer_id = None
            if body.get("lead_id"):
                lead = (await s.execute(select(Lead).where(Lead.id == uuid.UUID(str(body["lead_id"])), Lead.tenant_id == tenant_id))).scalar_one_or_none()
                if lead is None:
                    raise NotFoundError("lead not found")
                lead_id, customer_id = lead.id, lead.customer_id
            if body.get("customer_id"):
                cid = uuid.UUID(str(body["customer_id"]))
                if (await s.execute(select(Customer.id).where(Customer.id == cid, Customer.tenant_id == tenant_id))).scalar_one_or_none() is None:
                    raise NotFoundError("customer not found")
                customer_id = cid
            lines: list[tuple[Product, int, Decimal]] = []
            currency: str | None = None
            for raw in items_in:
                qty = _int(raw.get("quantity"), "quantity", minimum=1, maximum=100000)
                if qty is None:
                    raise ValidationError("quantity is required")
                prod = None
                if raw.get("product_id"):
                    prod = (await s.execute(select(Product).where(Product.id == uuid.UUID(str(raw["product_id"])), Product.tenant_id == tenant_id))).scalar_one_or_none()
                elif raw.get("sku"):
                    prod = (await s.execute(select(Product).where(Product.sku == str(raw["sku"]).strip(), Product.tenant_id == tenant_id))).scalar_one_or_none()
                if prod is None:
                    raise NotFoundError("product not found")
                if prod.status != ProductStatus.ACTIVE:
                    raise ValidationError("only ACTIVE products can be ordered")
                if prod.availability_status in (Availability.OUT_OF_STOCK, Availability.DISCONTINUED):
                    raise ValidationError("this product is not available")
                if prod.stock_quantity is not None and prod.stock_quantity < qty:
                    raise ValidationError("the requested quantity exceeds the recorded stock")
                if prod.shipping_regions is not None and country not in prod.shipping_regions:
                    raise ValidationError("this product is not recorded as shipping to that country")
                price = _decimal(raw["unit_price"], "unit_price", allow_none=False) if raw.get("unit_price") is not None else prod.selling_price
                if price is None:
                    raise ValidationError("no selling price is recorded for a product: a person must set one before it can be ordered")
                cur = prod.currency
                if cur is None:
                    raise ValidationError("a product has no currency recorded")
                if currency is not None and cur != currency:
                    raise ValidationError("all items in one order must use the same currency")
                currency = cur
                lines.append((prod, qty, price))
            subtotal, ship, total = lc.order_totals([lc.LineInput(q, p) for _, q, p in lines], shipping_amount)
            order = Order(
                tenant_id=tenant_id, order_number=self._order_number(), lead_id=lead_id, customer_id=customer_id, currency=currency or "", subtotal=subtotal,
                shipping_amount=ship, total=total, ship_to_country=country, ship_to_city=city, is_mock=is_mock, fulfillment_adapter="MOCK" if is_mock else "MANUAL",
                created_by=created_by, idempotency_key=key,
            )
            s.add(order)
            await s.flush()
            for prod, qty, price in lines:
                s.add(OrderItem(tenant_id=tenant_id, order_id=order.id, product_id=prod.id, sku=prod.sku, name=prod.name, quantity=qty, unit_price=price,
                                unit_cost=prod.cost, line_total=lc.money(price) * qty))
            try:
                await s.commit()
            except IntegrityError as exc:
                await s.rollback()
                if key:  # a concurrent request with the same idempotency key won the race
                    async with self._sf() as s2:
                        await set_tenant_context(s2, tenant_id)
                        again = (await s2.execute(select(Order).where(Order.tenant_id == tenant_id, Order.idempotency_key == key))).scalar_one_or_none()
                        if again is not None:
                            return again, True
                raise ConflictError("the order could not be created") from exc
            await s.refresh(order)
            return order, False

    async def _load_order(self, s, tenant_id: uuid.UUID, order_id: uuid.UUID) -> Order:
        o = (await s.execute(select(Order).where(Order.id == order_id, Order.tenant_id == tenant_id).with_for_update())).scalar_one_or_none()
        if o is None:
            raise NotFoundError("order not found")
        return o

    async def get_order(self, tenant_id: uuid.UUID, order_id: uuid.UUID) -> tuple[Order, list[OrderItem], Shipment | None]:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            o = (await s.execute(select(Order).where(Order.id == order_id, Order.tenant_id == tenant_id))).scalar_one_or_none()
            if o is None:
                raise NotFoundError("order not found")
            items = list((await s.execute(select(OrderItem).where(OrderItem.order_id == o.id, OrderItem.tenant_id == tenant_id))).scalars())
            ship = (await s.execute(select(Shipment).where(Shipment.order_id == o.id, Shipment.tenant_id == tenant_id))).scalar_one_or_none()
            return o, items, ship

    async def list_orders(self, tenant_id: uuid.UUID, *, status: str | None = None, limit: int = 50, offset: int = 0) -> tuple[list[Order], int]:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            q = select(Order).where(Order.tenant_id == tenant_id)
            if status:
                q = q.where(Order.status == status.upper())
            total = (await s.execute(select(func.count()).select_from(q.subquery()))).scalar_one()
            return list((await s.execute(q.order_by(Order.created_at.desc()).limit(limit).offset(offset))).scalars()), total

    async def confirm_order(self, tenant_id: uuid.UUID, order_id: uuid.UUID) -> Order:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            o = await self._load_order(s, tenant_id, order_id)
            lc.require_transition("order", o.status, O.CONFIRMED)
            lc.require_transition("fulfillment", o.fulfillment_status, F.CONFIRMED)
            o.status, o.fulfillment_status = O.CONFIRMED, F.CONFIRMED
            await s.commit()
            await s.refresh(o)
            return o

    async def record_payment(self, tenant_id: uuid.UUID, order_id: uuid.UUID, target: str) -> Order:
        """RECORDS a payment status entered by a person. No provider is contacted; no money moves."""
        target = _choice(target, tuple(p.value for p in P), "payment_status", required=True)
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            o = await self._load_order(s, tenant_id, order_id)
            if o.status == O.CANCELLED and target == P.PAID:
                raise lc.InvalidTransition("a cancelled order cannot be recorded as paid")
            lc.require_transition("payment", o.payment_status, target)
            o.payment_status = target
            await s.commit()
            await s.refresh(o)
            return o

    async def advance_fulfillment(self, tenant_id: uuid.UUID, order_id: uuid.UUID, target: str, details: dict[str, Any] | None = None) -> tuple[Order, Shipment | None]:
        details = details or {}
        target = _choice(target, tuple(f.value for f in F), "fulfillment_status", required=True)
        if target in (F.RETURN_REQUESTED, F.RETURNED):
            raise lc.InvalidTransition("return states are changed through the returns workflow")
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            o = await self._load_order(s, tenant_id, order_id)
            if o.status == O.CANCELLED:
                raise lc.InvalidTransition("a cancelled order cannot be fulfilled")
            if o.status == O.PENDING and target != F.CANCELLED:
                raise lc.InvalidTransition("confirm the order before fulfilling it")
            lc.require_transition("fulfillment", o.fulfillment_status, target)
            shipment = (await s.execute(select(Shipment).where(Shipment.order_id == o.id, Shipment.tenant_id == tenant_id))).scalar_one_or_none()
            now = datetime.now(timezone.utc)
            if target == F.PROCESSING:
                lc.require_can_start_processing(o.payment_status)
                try:
                    placement = await adapter_for(o.is_mock).place_order(o.order_number, is_mock_order=o.is_mock)
                except FulfillmentError as exc:
                    raise lc.InvalidTransition(str(exc)) from exc
                o.fulfillment_adapter = placement.adapter
                if details.get("supplier_id"):
                    o.supplier_id = await self._own_supplier(s, tenant_id, details["supplier_id"])
                ref = (str(details["fulfillment_reference"]).strip()[:120] or None) if details.get("fulfillment_reference") else placement.reference
                o.fulfillment_reference = ref  # None when nobody entered one: never invented
            elif target == F.SHIPPED:
                if shipment is None:
                    shipment = Shipment(tenant_id=tenant_id, order_id=o.id)
                    s.add(shipment)
                lc.require_transition("shipment", shipment.status if shipment.status else S.NOT_SHIPPED, S.SHIPPED)
                shipment.status, shipment.shipped_at = S.SHIPPED, now
                shipment.carrier = (str(details["carrier"]).strip()[:80] or None) if details.get("carrier") else shipment.carrier
                shipment.method = (str(details["method"]).strip()[:80] or None) if details.get("method") else shipment.method
                shipment.tracking_number = (str(details["tracking_number"]).strip()[:120] or None) if details.get("tracking_number") else shipment.tracking_number
                items = list((await s.execute(select(OrderItem).where(OrderItem.order_id == o.id, OrderItem.tenant_id == tenant_id))).scalars())
                windows = []
                for it in items:
                    prod = (await s.execute(select(Product).where(Product.id == it.product_id))).scalar_one_or_none() if it.product_id else None
                    windows.append((prod.delivery_days_min, prod.delivery_days_max) if prod else (None, None))
                known = [w for w in windows if w[0] is not None and w[1] is not None]
                if known and len(known) == len(windows):  # an estimate only when EVERY item has a recorded window
                    est = lc.estimated_delivery(now.date(), max(w[0] for w in known), max(w[1] for w in known))
                    shipment.est_delivery_from, shipment.est_delivery_to = est if est else (None, None)
            elif target == F.DELIVERED:
                if shipment is None:
                    shipment = Shipment(tenant_id=tenant_id, order_id=o.id, status=S.SHIPPED, shipped_at=now)
                    s.add(shipment)
                lc.require_transition("shipment", shipment.status, S.DELIVERED)
                shipment.status, shipment.delivered_at = S.DELIVERED, now
            elif target == F.FAILED and shipment is not None and shipment.status in (S.SHIPPED, S.IN_TRANSIT):
                shipment.status = S.FAILED
            if target == F.CANCELLED:
                lc.require_transition("order", o.status, O.CANCELLED)
                o.status = O.CANCELLED
                o.status_reason = (str(details["reason"]).strip()[:255] or None) if details.get("reason") else "CANCELLED"
            o.fulfillment_status = target
            await s.commit()
            await s.refresh(o)
            if shipment is not None:
                await s.refresh(shipment)
            return o, shipment

    async def complete_order(self, tenant_id: uuid.UUID, order_id: uuid.UUID) -> Order:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            o = await self._load_order(s, tenant_id, order_id)
            lc.require_transition("order", o.status, O.COMPLETED)
            open_returns = (
                await s.execute(select(func.count()).select_from(ReturnRequest).where(ReturnRequest.order_id == o.id, ReturnRequest.status.in_(list(lc.OPEN_RETURN_STATUSES))))
            ).scalar_one()
            lc.require_can_complete(o.fulfillment_status, open_returns)
            o.status = O.COMPLETED
            await s.commit()
            await s.refresh(o)
            return o

    # ---------------------------------------------------------------------------------------------- returns & refunds (records only)
    async def request_return(self, tenant_id: uuid.UUID, order_id: uuid.UUID, body: dict[str, Any]) -> ReturnRequest:
        reason = _choice(body.get("reason_code"), RETURN_REASONS, "reason_code", required=True)
        detail = str(body["reason_detail"]).strip()[:2000] if body.get("reason_detail") else None
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            o = await self._load_order(s, tenant_id, order_id)
            if (await s.execute(select(ReturnRequest.id).where(ReturnRequest.order_id == o.id, ReturnRequest.status.in_(list(lc.OPEN_RETURN_STATUSES))))).first():
                raise ConflictError("this order already has an open return")
            lc.require_transition("fulfillment", o.fulfillment_status, F.RETURN_REQUESTED)
            item_id = None
            if body.get("order_item_id"):
                iid = uuid.UUID(str(body["order_item_id"]))
                if (await s.execute(select(OrderItem.id).where(OrderItem.id == iid, OrderItem.order_id == o.id))).scalar_one_or_none() is None:
                    raise NotFoundError("order item not found")
                item_id = iid
            items = list((await s.execute(select(OrderItem).where(OrderItem.order_id == o.id))).scalars())
            prods = [(await s.execute(select(Product).where(Product.id == i.product_id))).scalar_one_or_none() for i in items if (item_id is None or i.id == item_id) and i.product_id]
            cfg = (await s.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()
            ship = (await s.execute(select(Shipment).where(Shipment.order_id == o.id))).scalar_one_or_none()
            windows = [p.return_window_days for p in prods if p is not None and p.return_window_days is not None]
            window = min(windows) if windows else (cfg.return_window_days if cfg else None)
            elig_flags = [p.return_eligible for p in prods if p is not None]
            product_eligible: bool | None = False if any(f is False for f in elig_flags) else (True if elig_flags and all(f is True for f in elig_flags) else None)
            res = lc.check_return_eligibility(
                fulfillment_status=o.fulfillment_status, delivered_at=ship.delivered_at if ship else None, window_days=window, product_return_eligible=product_eligible
            )
            ret = ReturnRequest(tenant_id=tenant_id, order_id=o.id, order_item_id=item_id, reason_code=reason, reason_detail=detail, eligibility=res.eligibility, eligibility_note=res.note)
            s.add(ret)
            o.fulfillment_status = F.RETURN_REQUESTED
            await s.commit()
            await s.refresh(ret)
            return ret

    async def _load_return(self, s, tenant_id: uuid.UUID, return_id: uuid.UUID) -> ReturnRequest:
        r = (await s.execute(select(ReturnRequest).where(ReturnRequest.id == return_id, ReturnRequest.tenant_id == tenant_id).with_for_update())).scalar_one_or_none()
        if r is None:
            raise NotFoundError("return not found")
        return r

    async def decide_return(self, tenant_id: uuid.UUID, return_id: uuid.UUID, *, approve: bool, decided_by: uuid.UUID | None, override_ineligible: bool = False) -> ReturnRequest:
        """A person's decision. Eligibility is a recommendation: approving a NOT_ELIGIBLE return needs an explicit override. No refund is made."""
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            r = await self._load_return(s, tenant_id, return_id)
            target = R.APPROVED if approve else R.REJECTED
            lc.require_transition("return", r.status, target)
            if approve and r.eligibility == Eligibility.NOT_ELIGIBLE and not override_ineligible:
                raise lc.InvalidTransition("this return is recorded as NOT_ELIGIBLE; approving it needs an explicit override")
            o = await self._load_order(s, tenant_id, r.order_id)
            r.status, r.decided_by, r.decided_at = target, decided_by, datetime.now(timezone.utc)
            if not approve:
                lc.require_transition("fulfillment", o.fulfillment_status, F.DELIVERED)
                o.fulfillment_status = F.DELIVERED
            await s.commit()
            await s.refresh(r)
            return r

    async def mark_returned(self, tenant_id: uuid.UUID, return_id: uuid.UUID) -> ReturnRequest:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            r = await self._load_return(s, tenant_id, return_id)
            lc.require_transition("return", r.status, R.RETURNED)
            o = await self._load_order(s, tenant_id, r.order_id)
            lc.require_transition("fulfillment", o.fulfillment_status, F.RETURNED)
            r.status, o.fulfillment_status = R.RETURNED, F.RETURNED
            await s.commit()
            await s.refresh(r)
            return r

    async def start_refund(self, tenant_id: uuid.UUID, return_id: uuid.UUID, *, amount: Any) -> ReturnRequest:
        """Marks a refund as PENDING a person's action. Klaros issues nothing."""
        amt = _decimal(amount, "refund_amount", allow_none=False, minimum=Decimal("0.01"))
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            r = await self._load_return(s, tenant_id, return_id)
            lc.require_transition("return", r.status, R.REFUND_PENDING)
            o = await self._load_order(s, tenant_id, r.order_id)
            if o.payment_status != P.PAID:
                raise lc.InvalidTransition("there is no recorded payment to refund")
            if amt > o.total:
                raise ValidationError("refund_amount cannot exceed the order total")
            lc.require_transition("payment", o.payment_status, P.REFUND_PENDING)
            r.status, r.refund_amount, r.refund_currency, r.refund_status = R.REFUND_PENDING, amt, o.currency, RefundRecordStatus.PENDING
            o.payment_status = P.REFUND_PENDING
            await s.commit()
            await s.refresh(r)
            return r

    async def record_refund_outcome(self, tenant_id: uuid.UUID, return_id: uuid.UUID, *, refunded: bool, recorded_by: uuid.UUID | None) -> ReturnRequest:
        """A person RECORDS that a refund was made (or refused) elsewhere. Klaros moves no money."""
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            r = await self._load_return(s, tenant_id, return_id)
            o = await self._load_order(s, tenant_id, r.order_id)
            now = datetime.now(timezone.utc)
            if refunded:
                lc.require_transition("return", r.status, R.REFUNDED)
                lc.require_transition("payment", o.payment_status, P.REFUNDED)
                r.status, r.refund_status, o.payment_status = R.REFUNDED, RefundRecordStatus.REFUNDED, P.REFUNDED
            else:
                lc.require_transition("return", r.status, R.CLOSED)
                lc.require_transition("payment", o.payment_status, P.PAID)
                r.status, r.refund_status, o.payment_status = R.CLOSED, RefundRecordStatus.REFUSED, P.PAID
            r.refund_recorded_by, r.refund_recorded_at = recorded_by, now
            await s.commit()
            await s.refresh(r)
            return r

    async def close_return(self, tenant_id: uuid.UUID, return_id: uuid.UUID) -> ReturnRequest:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            r = await self._load_return(s, tenant_id, return_id)
            lc.require_transition("return", r.status, R.CLOSED)
            r.status = R.CLOSED
            await s.commit()
            await s.refresh(r)
            return r

    async def get_return(self, tenant_id: uuid.UUID, return_id: uuid.UUID) -> ReturnRequest:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            r = (await s.execute(select(ReturnRequest).where(ReturnRequest.id == return_id, ReturnRequest.tenant_id == tenant_id))).scalar_one_or_none()
            if r is None:
                raise NotFoundError("return not found")
            return r

    async def list_returns(self, tenant_id: uuid.UUID, *, status: str | None = None, limit: int = 50, offset: int = 0) -> tuple[list[ReturnRequest], int]:
        async with self._sf() as s:
            await set_tenant_context(s, tenant_id)
            q = select(ReturnRequest).where(ReturnRequest.tenant_id == tenant_id)
            if status:
                q = q.where(ReturnRequest.status == status.upper())
            total = (await s.execute(select(func.count()).select_from(q.subquery()))).scalar_one()
            return list((await s.execute(q.order_by(ReturnRequest.created_at.desc()).limit(limit).offset(offset))).scalars()), total
