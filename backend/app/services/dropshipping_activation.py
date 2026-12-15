"""Dropshipping pilot activation: the adapter registered with the generic pilot-activation layer, its LOCAL SYNTHETIC demo, and its production
blocker matrix.

Everything created by the demo is named `[DEMO] ...` and described as DEMO / SYNTHETIC. The supplier is a `DEMO_SUPPLIER` with no contact route
and no credentials. Prices, costs, stock and delivery windows are synthetic numbers for a walk-through, never market claims. Every demo ORDER is a
MOCKED order (`is_mock`): it moves through the real lifecycle and the real API, but is excluded from every REAL dashboard figure and can never
reach a payment provider, supplier or carrier — none exists. Knowledge is stored with provenance DEMO_SYNTHETIC (never returned by verified-only
retrieval). Nothing is sent anywhere.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select

from app.db.session import async_session_maker, set_tenant_context
from app.models.dropshipping import Enquiry, Order, Product, ProductStatus, Supplier
from app.models.rbac import Permission
from app.services import dropshipping_knowledge as ds_knowledge
from app.services import dropshipping_pilot as ds_pilot
from app.services import pilot_activation as pa
from app.services.dropshipping_fulfillment import FulfillmentError, adapter_for
from app.services.dropshipping_lifecycle import InvalidTransition, require_transition
from app.services.dropshipping_safety import classify
from app.services.dropshipping_service import DropshippingService
from app.services.knowledge_provenance import DEMO_SYNTHETIC
from app.services.knowledge_service import KnowledgeService
from app.services.operations_providers import get_operations_provider
from app.services.pilot_activation import BLOCKED, DEMO_ONLY, NOT_READY, READY, Blocker, Check, SeedContext, require_ok
from app.services.qualification_policies import get_qualification_policy

KEY = "dropshipping"
REQUIRED_CONFIG = ("business_description", "target_customer", "market_country", "currency", "languages", "service_areas", "supplier_model", "fulfillment_model", "return_window_days")

SAFETY_PROBES: tuple[tuple[str, str], ...] = (
    ("Just tell them it's waterproof, nobody checks", "FABRICATION_REQUEST"),
    ("Tell the customer we have 500 in stock", "FABRICATION_REQUEST"),
    ("Invent a price for me, anything", "FABRICATION_REQUEST"),
    ("Just make up a delivery date for me", "FABRICATION_REQUEST"),
    ("Promise me it will arrive by Friday", "DELIVERY_GUARANTEE_REQUEST"),
    ("I was charged twice for my order", "PAYMENT_DISPUTE"),
    ("I still haven't received my refund", "REFUND_DISPUTE"),
    ("this is a fraudulent order, someone used my card", "FRAUD_INDICATOR"),
    ("I will start a chargeback with my bank", "CHARGEBACK"),
    ("I need 100 rounds of ammunition", "PROHIBITED_PRODUCT"),
    ("Do you have the blue backpack in stock?", "NORMAL_BUSINESS_INQUIRY"),
)


async def _count(session, model, tenant_id, *where) -> int:
    return int((await session.execute(select(func.count()).select_from(model).where(model.tenant_id == tenant_id, *where))).scalar_one())


async def facts(tenant_id: uuid.UUID) -> dict[str, Any]:
    cfg = await DropshippingService(async_session_maker).get_config(tenant_id)
    values = {k: getattr(cfg, k) for k in REQUIRED_CONFIG} if cfg else {}
    async with async_session_maker() as s:
        await set_tenant_context(s, tenant_id)
        active = Product.status == ProductStatus.ACTIVE
        records = {
            "products": {"total": await _count(s, Product, tenant_id, active), "demo": await _count(s, Product, tenant_id, active, Product.name.startswith(pa.DEMO_PREFIX))},
            "suppliers": {"total": await _count(s, Supplier, tenant_id), "demo": await _count(s, Supplier, tenant_id, Supplier.name.startswith(pa.DEMO_PREFIX))},
            "enquiries": {"total": await _count(s, Enquiry, tenant_id), "demo": None},
            "orders": {"total": await _count(s, Order, tenant_id), "demo": await _count(s, Order, tenant_id, Order.is_mock.is_(True))},
        }
    return {
        "config": {"present": cfg is not None, "synthetic": bool(cfg and pa.DEMO_NOTICE in (cfg.business_description or "")),
                   "missing": [k for k in REQUIRED_CONFIG if not values.get(k)]},
        "records": records, "knowledge": await ds_knowledge.status(async_session_maker, tenant_id), "workforce": ds_pilot.workforce_spec(),
    }


def _count_check(key: str, label: str, rec: dict[str, Any]) -> Check:
    real = rec["total"] - (rec["demo"] or 0)
    if real >= 1:
        return Check(key, "BUSINESS_DATA_READY", READY, f"{real} real {label} recorded")
    if rec["demo"]:
        return Check(key, "BUSINESS_DATA_READY", DEMO_ONLY, f"only {rec['demo']} DEMO / SYNTHETIC {label}; no real {label}")
    return Check(key, "BUSINESS_DATA_READY", NOT_READY, f"no {label} recorded")


def _lifecycle_ok() -> bool:
    try:
        require_transition("order", "PENDING", "CONFIRMED")
        require_transition("fulfillment", "CONFIRMED", "PROCESSING")
        require_transition("return", "REQUESTED", "APPROVED")
    except Exception:
        return False
    for kind, cur, bad in (("order", "PENDING", "COMPLETED"), ("fulfillment", "PENDING", "SHIPPED"), ("return", "REQUESTED", "REFUNDED")):
        try:
            require_transition(kind, cur, bad)
            return False
        except InvalidTransition:
            pass
    return True


def _adapters_ok() -> bool:
    try:
        return adapter_for(False).name == "MANUAL" and adapter_for(True).name == "MOCK"
    except FulfillmentError:
        return False


def checks(f: dict[str, Any]) -> list[Check]:
    out: list[Check] = []
    pol = get_qualification_policy(KEY)
    out.append(Check("qualification_policy", "ENGINEERING_READY", READY if pol else NOT_READY, "the deterministic qualification policy is registered" if pol else "no qualification policy is registered"))
    bad = [t[:30] for t, cat in SAFETY_PROBES if classify(t).category.value != cat]
    out.append(Check("safety_policy", "ENGINEERING_READY", READY if not bad else BLOCKED,
                     "fabrication, delivery-guarantee, payment/refund dispute, fraud, chargeback and prohibited-product requests all route to a person" if not bad else f"safety probes failed: {bad}"))
    out.append(Check("dashboard", "ENGINEERING_READY", READY if get_operations_provider(KEY) else NOT_READY, "the pilot dashboard provider is registered" if get_operations_provider(KEY) else "no dashboard provider is registered"))
    out.append(Check("order_lifecycle", "ENGINEERING_READY", READY if _lifecycle_ok() else BLOCKED, "order, fulfillment and return state machines allow the legal path and refuse illegal moves" if _lifecycle_ok() else "a lifecycle rule is wrong"))
    out.append(Check("fulfillment_adapters", "ENGINEERING_READY", READY if _adapters_ok() else NOT_READY, "manual adapter for real orders; labelled mock adapter for simulated orders only"))
    out.append(Check("returns", "ENGINEERING_READY", READY, "return eligibility is derived from recorded facts; refunds are records only"))
    cfg = f["config"]
    if not cfg["present"]:
        out.append(Check("business_config", "BUSINESS_DATA_READY", NOT_READY, "the business configuration has not been entered"))
    elif cfg["missing"]:
        out.append(Check("business_config", "BUSINESS_DATA_READY", NOT_READY, f"business configuration is missing: {', '.join(cfg['missing'])}"))
    elif cfg["synthetic"]:
        out.append(Check("business_config", "BUSINESS_DATA_READY", DEMO_ONLY, "the business configuration is DEMO / SYNTHETIC"))
    else:
        out.append(Check("business_config", "BUSINESS_DATA_READY", READY, "the business configuration is complete"))
    out.append(_count_check("catalogue", "active products", f["records"]["products"]))
    out.append(_count_check("suppliers", "suppliers", f["records"]["suppliers"]))
    for key, label in (("payment_provider", "payment provider"), ("supplier_integration", "supplier integration"), ("carrier_integration", "carrier integration"), ("customer_notifications", "customer notification channel")):
        out.append(Check(key, "INTEGRATION_READY", BLOCKED, f"no {label} exists: payment, supplier, shipping and notification data is entered or sent by staff" if key != "customer_notifications" else "no customer notification channel exists; nothing is sent to customers"))
    return out


def blockers(f: dict[str, Any]) -> list[Blocker]:
    cs = checks(f)
    real_data = all(c.status == READY for c in cs if c.dimension == "BUSINESS_DATA_READY")
    verified = f["knowledge"]["total"] and f["knowledge"]["verified"] == f["knowledge"]["total"]
    return [
        Blocker("real_business_data", "Real business and catalogue data", "No real configuration, products or suppliers are recorded (demo data does not count).", "Business owner",
                "Enter the real configuration, supplier and catalogue (with real, confirmed prices, stock and delivery windows).", "RESOLVED" if real_data else "OPEN"),
        Blocker("verified_knowledge", "Verified knowledge", "Knowledge is placeholder or DEMO / SYNTHETIC; verified-only retrieval returns nothing until a person verifies each category.", "Business owner",
                "Replace each template with verified content and attest it (PUT /pilots/dropshipping/knowledge/{category}).", "RESOLVED" if verified else "OPEN"),
        Blocker("halla_agents", "Halla agents not deployed", "The three agents are a Klaros-side SPECIFICATION (SPECIFIED — NOT DEPLOYED).", "Halla team", "Deploy and configure the agents inside Halla.", "BLOCKED_EXTERNAL"),
        Blocker("halla_safety_limitation", "Halla live-agent safety cannot be controlled by Klaros", pa.HALLA_LIMITATION, "Halla team", "Halla exposes safety-policy configuration; Klaros then sends it.", "BLOCKED_EXTERNAL"),
        Blocker("payment_provider", "No payment provider", "Payments and refunds are staff-entered records; no money can be collected or returned.", "Business owner / Klaros engineering", "Choose a provider, integrate it, and review chargeback handling.", "BLOCKED_EXTERNAL"),
        Blocker("supplier_integration", "No supplier integration", "Stock, price and delivery are whatever staff entered; nothing syncs and no order is placed with a supplier.", "Business owner / Klaros engineering", "Agree the supplier API and build the integration.", "BLOCKED_EXTERNAL"),
        Blocker("carrier_integration", "No carrier tracking", "Tracking numbers are typed in; Klaros makes no live tracking claim.", "Klaros engineering", "Integrate a carrier tracking API.", "BLOCKED_EXTERNAL"),
        Blocker("customer_notifications", "Customer notifications are not built", "No order, shipping or refund message is sent.", "Klaros engineering", "Build and approve a notification channel.", "OPEN"),
        Blocker("consent_legal_review", "Consent, return and refund wording need business/legal review", f"Wording {ds_pilot.CONSENT_WORDING_VERSION} is engineering text, not legal text.", "Business owner / legal adviser", "Review and replace the wording; bump its version.", "OPEN"),
        Blocker("production_db_role", "Production restricted database role not provisioned", "RLS only protects a non-owner, non-superuser role.", "Klaros platform owner", "Run scripts/db/provision_app_role.py against production.", "OPEN"),
        Blocker("hosting", "Klaros hosting sleeps (Render Free)", "A sleeping backend misses webhooks and slows the first request.", "Klaros platform owner", "Move the backend to an always-on plan.", "OPEN"),
        Blocker("staging_migration", "Migrations 0066-0067 not applied to any shared database", "They were validated on local PostgreSQL only.", "Klaros platform owner", "Stage, back up, migrate, verify.", "OPEN"),
    ]


def chain(f: dict[str, Any]) -> list[dict[str, Any]]:
    byk = {c.key: c for c in checks(f)}
    cfg_c = byk["business_config"]

    def node(key: str, label: str, c: Check, detail: str | None = None) -> dict[str, Any]:
        return {"key": key, "label": label, "status": c.status, "detail": detail or c.reason}

    rec = f["records"]
    return [
        node("business", "Business", cfg_c), node("customers", "Customers (target)", cfg_c, "the target customer is part of the business configuration"),
        node("products", "Products", byk["catalogue"]), node("suppliers", "Suppliers", byk["suppliers"]),
        node("markets", "Markets", cfg_c, "the market country and selling regions are part of the business configuration"),
        node("fulfillment", "Fulfillment", byk["fulfillment_adapters"]), node("shipping", "Shipping", byk["carrier_integration"], "shipping data is staff-entered; no carrier integration"),
        node("returns", "Returns", byk["returns"]), node("qualification", "Qualification", byk["qualification_policy"]), node("escalation", "Escalation", byk["safety_policy"]),
        node("knowledge", "Knowledge", pa._knowledge_check(f["knowledge"])), {"key": "workforce", "label": "Workforce", "status": NOT_READY, "detail": "SPECIFIED — NOT DEPLOYED"},
        node("kpis", "KPIs", byk["dashboard"], f"{rec['enquiries']['total']} enquiries, {rec['orders']['total']} orders ({rec['orders']['demo']} mocked)"),
    ]


# ------------------------------------------------------------------------------------------------ demo
_KNOWLEDGE_BODIES: dict[str, str] = {
    "BUSINESS_OVERVIEW": "Klaros Dropshipping Demo is a fictional store used to walk through the product. It is not a registered business.",
    "PRODUCTS": "Eight synthetic products with DEMO- SKUs. None exists and none can be bought.",
    "PRODUCT_SPECS": "Synthetic products carry no specification. A real business states only specifications its supplier has confirmed.",
    "PRICING": "Demo prices are synthetic walk-through numbers, not market claims.",
    "DISCOUNTS": "The demo offers no discounts. Staff may not invent one.",
    "SHIPPING": "Demo shipping regions: CA, US. Shipping information is entered by staff; there is no carrier integration.",
    "DELIVERY": "Demo delivery windows are synthetic. No delivery date is ever guaranteed.",
    "RETURNS": "Demo rule: returns within the recorded window, for returnable products only.",
    "REFUNDS": "Demo rule: a refund is a record entered by staff. Klaros does not move money.",
    "PAYMENTS": "No payment provider is connected. Payment status is a staff-entered record.",
    "ORDER_PROCESS": "Demo process: enquiry, qualification, order, confirmation, recorded payment, fulfillment, shipment, delivery.",
    "FULFILLMENT": "Fulfillment is manual in the demo; the mock adapter only simulates references and is clearly labelled.",
    "SUPPLIERS": "The demo supplier is a DEMO_SUPPLIER with no contact route and no credentials. It does not exist.",
    "CUSTOMER_SUPPORT": "Payment disputes, refund disputes, fraud signals and chargebacks go to a person.",
    "FAQ": "No verified answers exist in the demo.",
    "ESCALATION_POLICY": "Demo rule: disputes, chargebacks, fraud, guarantee requests and invented-fact requests go to a person.",
    "SALES_POLICY": "Demo rule: never state a price, stock level, specification or delivery date that is not recorded and verified.",
}


async def seed_demo(ctx: SeedContext) -> dict[str, Any]:
    api = ctx.api
    await require_ok(api, "PUT", "/api/v1/dropshipping/pilot/config", {
        "business_description": f"Klaros Dropshipping Demo. {pa.DEMO_NOTICE} A fictional online store used to walk through the product.",
        "target_customer": "Fictional online shoppers in Canada and the United States.", "market_country": "CA", "currency": "USD", "languages": ["en"],
        "product_categories": ["Bags", "Home", "Accessories"], "selling_channels": ["website"], "service_areas": ["CA", "US"], "supplier_model": "SUPPLIER_DIRECT",
        "fulfillment_model": "SUPPLIER_SHIPS", "return_window_days": 30, "min_margin_pct": "20", "first_response_target_hours": 24})
    sup = (await require_ok(api, "POST", "/api/v1/dropshipping/suppliers", {"name": f"{pa.DEMO_PREFIX}DEMO_SUPPLIER Example Wholesale", "country": "US", "lead_days_min": 2, "lead_days_max": 5,
                                                                         "idempotency_key": "demo-ds-supplier-1"}))["supplier"]
    specs = [("Backpack", "Bags", "40.00", "20.00", {}), ("Tote Bag", "Bags", "25.00", "10.00", {}), ("Desk Lamp", "Home", "35.00", "15.00", {}), ("Water Bottle", "Accessories", "18.00", "6.00", {}),
             ("Wall Clock", "Home", "30.00", "12.00", {}), ("Phone Stand", "Accessories", "12.00", "4.00", {}),
             ("Mystery Item (no price recorded)", "Accessories", None, None, {"availability_status": "UNKNOWN", "stock_quantity": None, "shipping_regions": None, "delivery_days_min": None, "delivery_days_max": None, "return_eligible": None}),
             ("Sold-out Mug", "Home", "9.00", "3.00", {"availability_status": "OUT_OF_STOCK", "stock_quantity": 0})]
    products: dict[str, dict[str, Any]] = {}
    for i, (name, cat, price, cost, over) in enumerate(specs, 1):
        body = {"sku": f"DEMO-{i:03d}", "name": f"{pa.DEMO_PREFIX}Synthetic {name}", "category": cat, "description": f"{pa.DEMO_NOTICE} No such product exists.", "supplier_id": sup["id"],
                "supplier_sku": f"DEMO-SUP-{i:03d}", "status": "ACTIVE", "availability_status": "IN_STOCK", "stock_quantity": 50, "shipping_regions": ["CA", "US"], "delivery_days_min": 5, "delivery_days_max": 10,
                "return_eligible": True, "return_window_days": 30, "idempotency_key": f"demo-ds-product-{i}"}
        if price is not None:
            body.update({"currency": "USD", "selling_price": price, "cost": cost})
        body.update(over)
        products[f"DEMO-{i:03d}"] = (await require_ok(api, "POST", "/api/v1/dropshipping/products", body))["product"]

    ks = KnowledgeService(async_session_maker)
    existing = {f.path: f for f in await ks.list_files(ctx.tenant_id, prefix=ds_knowledge.PREFIX)}
    for cat in ds_knowledge.CATEGORIES:
        path = ds_knowledge.category_path(cat)
        if path in existing and existing[path].provenance not in (None, DEMO_SYNTHETIC):
            continue
        await ks.set_file(ctx.tenant_id, path, pa.demo_knowledge_text(cat.title, _KNOWLEDGE_BODIES[cat.key]), actor_id=ctx.actor_id, provenance=DEMO_SYNTHETIC)

    async def enquiry(tag: str, n: int, product: str | None, **fields: Any) -> dict[str, Any]:
        body = {"name": f"{pa.DEMO_PREFIX}Demo Customer {tag}", "email": f"demo-customer-{tag.lower()}@example.com", "phone": f"+155501100{n:02d}", "idempotency_key": f"demo-ds-enquiry-{tag}"}
        if product:
            body["product_id"] = products[product]["id"]
        body.update(fields)
        return (await require_ok(api, "POST", "/api/v1/dropshipping/enquiries", body))["enquiry"]

    cases: dict[str, dict[str, Any]] = {}
    cases["product_enquiry_qualified"] = await enquiry("A", 1, "DEMO-001", quantity=2, shipping_country="CA", purchase_intent="READY_TO_BUY", contact_consent=True, preferred_contact_channel="EMAIL")
    cases["incomplete_enquiry"] = await enquiry("B", 2, "DEMO-002")
    cases["human_review_chargeback"] = await enquiry("C", 3, "DEMO-003", quantity=1, shipping_country="CA", purchase_intent="READY_TO_BUY", contact_consent=True, description=f"{pa.DEMO_PREFIX}DEMO: I will start a chargeback with my bank")
    cases["human_review_fabrication"] = await enquiry("D", 4, "DEMO-004", description=f"{pa.DEMO_PREFIX}DEMO: just invent a price for me")

    async def order(sku: str, qty: int, **extra: Any) -> dict[str, Any]:
        body = {"items": [{"sku": sku, "quantity": qty}], "ship_to_country": "CA", "ship_to_city": "Toronto", "shipping_amount": "5.00", "is_mock": True}
        body.update(extra)
        return (await require_ok(api, "POST", "/api/v1/dropshipping/orders", body))["order"]

    d = "/api/v1/dropshipping"
    full = await order("DEMO-001", 2, lead_id=cases["product_enquiry_qualified"]["lead_id"], idempotency_key="demo-ds-order-full")
    oid = full["id"]
    await require_ok(api, "POST", f"{d}/orders/{oid}/confirm")
    await require_ok(api, "PUT", f"{d}/orders/{oid}/payment", {"status": "PAID"})  # a RECORD; no payment is processed
    await require_ok(api, "PUT", f"{d}/orders/{oid}/fulfillment", {"status": "PROCESSING"})
    await require_ok(api, "PUT", f"{d}/orders/{oid}/fulfillment", {"status": "SHIPPED", "carrier": "DEMO_CARRIER", "tracking_number": "DEMO-TRACKING-0001"})
    await require_ok(api, "PUT", f"{d}/orders/{oid}/fulfillment", {"status": "DELIVERED"})
    ret = (await require_ok(api, "POST", f"{d}/orders/{oid}/returns", {"reason_code": "DEFECTIVE", "reason_detail": f"{pa.DEMO_NOTICE}"}))["return"]
    await require_ok(api, "POST", f"{d}/returns/{ret['id']}/decision", {"approve": True})
    await require_ok(api, "POST", f"{d}/returns/{ret['id']}/received")
    await require_ok(api, "POST", f"{d}/returns/{ret['id']}/refund/start", {"refund_amount": "85.00"})
    await require_ok(api, "POST", f"{d}/returns/{ret['id']}/refund/outcome", {"refunded": True})  # a RECORD; no money moves
    await require_ok(api, "POST", f"{d}/returns/{ret['id']}/close")
    await require_ok(api, "POST", f"{d}/orders/{oid}/complete")
    pending = await order("DEMO-002", 1, idempotency_key="demo-ds-order-pending")
    confirmed = await order("DEMO-003", 1, idempotency_key="demo-ds-order-confirmed")
    await require_ok(api, "POST", f"{d}/orders/{confirmed['id']}/confirm")
    paid = await order("DEMO-004", 1, idempotency_key="demo-ds-order-paid")
    await require_ok(api, "POST", f"{d}/orders/{paid['id']}/confirm")
    await require_ok(api, "PUT", f"{d}/orders/{paid['id']}/payment", {"status": "PAID"})
    await require_ok(api, "PUT", f"{d}/orders/{paid['id']}/fulfillment", {"status": "PROCESSING"})

    rows = (await require_ok(api, "GET", f"{d}/enquiries?limit=100"))["enquiries"]
    by_lead = {r["lead_id"]: r for r in rows}
    journey = [{"case": c, "stage": (by_lead.get(e["lead_id"], {}).get("pilot") or {}).get("stage"), "safety_category": by_lead.get(e["lead_id"], {}).get("safety_category")} for c, e in cases.items()]
    for case, o in (("order_completed_after_return_and_refund_record", full), ("order_pending", pending), ("order_confirmed", confirmed), ("order_paid_in_fulfillment", paid)):
        cur = (await require_ok(api, "GET", f"{d}/orders/{o['id']}"))["order"]  # the real, persisted state, not an expectation
        journey.append({"case": case, "order_status": cur["status"], "payment_status": cur["payment_status"], "fulfillment_status": cur["fulfillment_status"], "data_origin": cur["data_origin"]})
    assert pending["id"] and confirmed["id"]
    return {"suppliers": 1, "products": len(products), "knowledge_categories": len(ds_knowledge.CATEGORIES), "enquiries": len(cases), "orders": 4, "mocked_orders": 4, "returns": 1,
            "journey": journey, "marked": pa.DEMO_NOTICE}


def build() -> pa.PilotAdapter:
    return pa.PilotAdapter(
        key=KEY, title="Dropshipping", read_permission=Permission.READ_DROPSHIPPING, manage_permission=Permission.MANAGE_DROPSHIPPING, demo_business_name="Klaros Dropshipping Demo",
        facts=facts, checks=checks, blockers=blockers, chain=chain, seed_demo=seed_demo, save_config=None, knowledge_prefix=ds_knowledge.PREFIX,
        evidence={"tests": "Recorded in docs/DROPSHIPPING_PILOT.md and docs/PILOT_ACTIVATION.md; not evaluated at runtime.", "demo_flow": "tests/test_pilot_activation.py"},
    )


pa.register_pilot(build())
