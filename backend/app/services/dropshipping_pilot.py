"""Dropshipping pilot: the configuration Klaros holds for operating this business, as DATA.

Everything here is business configuration or an explicit platform rule. It contains no product, no price, no supplier, no delivery promise and no legal
text — where real business data is needed the value is None or a marked placeholder, and `pilot_readiness` reports honestly what is still missing.

What Klaros can and cannot claim (kept next to the data so it is never lost)
----------------------------------------------------------------------------
* Klaros enforces its safety rules on the text it receives and stores (dropshipping_safety.py).
* Klaros does NOT control what Halla's voice agents say on a call, and it cannot deploy Halla agents: the workforce below is a SPECIFICATION
  (`SPECIFIED_NOT_DEPLOYED`). Deploying and configuring the agents inside Halla is a Halla-side action, and Halla's workforce configuration has no
  safety-policy field. `HALLA_SIDE_GAP` states this verbatim for any report or screen.
* Klaros processes no payment, issues no refund, contacts no supplier and has no live carrier tracking in this pilot.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select

from app.db.session import async_session_maker, set_tenant_context
from app.models.dropshipping import Availability, Enquiry, Order, PilotConfig, Product, ProductStatus, Supplier
from app.services import dropshipping_knowledge as ds_knowledge

HALLA_SIDE_GAP = (
    "Klaros enforces its safety rules on the text it receives and stores. It does not control what Halla's voice agents say during a live call: "
    "Halla's workforce configuration has no safety-policy field and Klaros cannot read or set Halla's agent prompts. Deploying and configuring the "
    "three agents below inside Halla is a Halla-side action."
)

# ---------------------------------------------------------------------------------------------------- Halla context
QUALIFICATION_FIELDS: list[str] = [
    "Product of interest",
    "Quantity",
    "Shipping country",
    "Budget (only if the customer wishes to say)",
    "Purchase intent (browsing, considering or ready to buy)",
    "Preferred contact channel and language",
    "Consent to be contacted",
]

ESCALATION_TRIGGERS: list[str] = [
    "A payment dispute, a chargeback or any mention of the customer's bank",
    "A refund dispute, or any request for a refund decision (only a person decides refunds)",
    "Suspected fraud or an unauthorised payment",
    "A request to guarantee or promise a delivery date",
    "A request to invent or confirm a price, discount, stock level or product specification that is not in verified business data",
    "A request for a product the business does not sell, or a prohibited product",
    "A question the verified knowledge base does not cover",
    "A legal threat or a threat of public complaint",
    "The customer asks to speak to a person",
    "The customer says they do not want to be contacted",
]

BOOKING_RULES: list[str] = [
    "Collect business information only: never ask for card numbers, bank details or passwords.",
    "State a price, stock level, delivery window or specification only if it is recorded in verified business data; otherwise say a team member will confirm.",
    "Never offer or invent a discount, and never promise or guarantee a delivery date.",
    "Never state a payment status or decide a refund; hand those to a person.",
    "Ask for consent before any follow-up contact.",
]

# ---------------------------------------------------------------------------------------------------- consent
CONSENT_WORDING_VERSION = "ds-consent-v1"
CONSENT_WORDING = "I agree that this business may contact me about my enquiry using the details I have provided."

# ---------------------------------------------------------------------------------------------------- workforce spec
DEPLOYMENT_STATUS = "SPECIFIED_NOT_DEPLOYED"
DEPLOYMENT_LABEL = "SPECIFIED — NOT DEPLOYED"

WORKFORCE: list[dict[str, Any]] = [
    {
        "key": "sales_product_assistant",
        "name": "Sales / Product Assistant",
        "purpose": "Answers product questions from verified catalogue data, identifies the product of interest and collects the information needed to qualify an enquiry.",
        "responsibilities": ["Identify the product, quantity and destination", "Collect the qualification fields", "Share only verified catalogue facts", "Hand over anything unverified or off-policy"],
        "never": ["invent a price, discount, stock level or specification", "promise a delivery date", "name a supplier it has not been given", "take payment details"],
        "hands_over_when": ESCALATION_TRIGGERS,
        "knowledge_categories": ["BUSINESS_OVERVIEW", "PRODUCTS", "PRODUCT_SPECS", "PRICING", "DISCOUNTS", "SHIPPING", "DELIVERY", "FAQ", "SALES_POLICY", "ESCALATION_POLICY"],
        "klaros_outputs": ["lead created", "enquiry details", "interaction recorded"],
    },
    {
        "key": "customer_support",
        "name": "Customer Support Agent",
        "purpose": "Answers questions about orders, delivery, returns and refunds from verified policy, and routes problems to a person.",
        "responsibilities": ["Explain the verified return and shipping policies", "Log a return request for a person to decide", "Escalate payment, refund and delivery problems"],
        "never": ["decide or promise a refund", "state a payment status", "invent a delivery date or tracking detail", "argue with a customer about a dispute"],
        "hands_over_when": ESCALATION_TRIGGERS,
        "knowledge_categories": ["SHIPPING", "DELIVERY", "RETURNS", "REFUNDS", "PAYMENTS", "CUSTOMER_SUPPORT", "FAQ", "ESCALATION_POLICY"],
        "klaros_outputs": ["call.completed outcome", "lead.escalated"],
    },
    {
        "key": "order_fulfillment",
        "name": "Order & Fulfillment Agent",
        "purpose": "Follows an order through confirmation, fulfillment and shipping using the order record, and flags anything stuck for a person.",
        "responsibilities": ["Report order and shipping status exactly as recorded", "Flag failed or delayed fulfillment", "Escalate anything not in the order record"],
        "never": ["state shipping or tracking information that is not recorded", "place an order with a supplier", "change an order", "state a payment status it was not given"],
        "hands_over_when": ESCALATION_TRIGGERS,
        "knowledge_categories": ["ORDER_PROCESS", "FULFILLMENT", "SUPPLIERS", "SHIPPING", "DELIVERY", "ESCALATION_POLICY"],
        "klaros_outputs": ["lead.escalated"],
    },
]


def workforce_spec() -> list[dict[str, Any]]:
    return [{**a, "deployment_status": DEPLOYMENT_STATUS, "deployment_label": DEPLOYMENT_LABEL} for a in WORKFORCE]


# ---------------------------------------------------------------------------------------------------- KPIs
KPI_DEFINITIONS: list[dict[str, str]] = [
    {"key": "total_enquiries", "label": "Total enquiries", "definition": "Leads that have a Dropshipping enquiry record.", "source": "dropshipping_enquiries"},
    {"key": "new_enquiries", "label": "New enquiries", "definition": "Enquiries whose derived stage is NEW.", "source": "derived stage"},
    {"key": "qualified", "label": "Qualified leads", "definition": "Enquiries whose derived stage is QUALIFIED.", "source": "derived stage"},
    {"key": "human_review", "label": "Human review", "definition": "Enquiries whose derived stage is HUMAN_REVIEW.", "source": "derived stage"},
    {"key": "product_enquiries", "label": "Product enquiries", "definition": "Enquiries that name a catalogue product.", "source": "dropshipping_enquiries.product_id"},
    {"key": "orders", "label": "Orders", "definition": "Real (non-mocked) orders, any status.", "source": "dropshipping_orders"},
    {"key": "order_conversion_rate", "label": "Order conversion rate (%)", "definition": "Enquiries with a live order divided by total enquiries.", "source": "derived"},
    {"key": "pending_orders", "label": "Pending orders", "definition": "Real orders in status PENDING.", "source": "dropshipping_orders.status"},
    {"key": "fulfillment_pending", "label": "Fulfillment pending", "definition": "Real orders that are CONFIRMED and not yet shipped.", "source": "dropshipping_orders.fulfillment_status"},
    {"key": "shipped", "label": "Shipped", "definition": "Real orders whose fulfillment status is SHIPPED.", "source": "dropshipping_orders.fulfillment_status"},
    {"key": "delivered", "label": "Delivered", "definition": "Real orders whose fulfillment status is DELIVERED.", "source": "dropshipping_orders.fulfillment_status"},
    {"key": "return_requests", "label": "Return requests", "definition": "Returns in an open status.", "source": "dropshipping_returns.status"},
    {"key": "refunds_pending", "label": "Refunds pending", "definition": "Returns whose refund is recorded as PENDING.", "source": "dropshipping_returns.refund_status"},
    {"key": "completed_orders", "label": "Completed orders", "definition": "Real orders in status COMPLETED.", "source": "dropshipping_orders.status"},
    {"key": "lost_enquiries", "label": "Lost enquiries", "definition": "Enquiries whose derived stage is LOST.", "source": "derived stage"},
    {"key": "revenue", "label": "Revenue", "definition": "Sum of totals of real orders whose payment is RECORDED as PAID (staff-entered), per currency. Klaros processes no payments.", "source": "dropshipping_orders.payment_status"},
    {"key": "estimated_margin", "label": "Estimated margin", "definition": "(Unit price - unit cost) x quantity over paid real orders, only for lines with a recorded cost.", "source": "dropshipping_order_items"},
    {"key": "average_order_value", "label": "Average order value", "definition": "Revenue divided by the number of paid real orders, per currency.", "source": "derived"},
]


# ---------------------------------------------------------------------------------------------------- blueprint
def pilot_blueprint() -> dict[str, Any]:
    from app.services.dropshipping_qualification import POLICY_VERSION, QUALIFIED_THRESHOLD
    from app.services.dropshipping_service import CONTACT_CHANNELS, FULFILLMENT_MODELS, PURCHASE_INTENTS, RETURN_REASONS, SUPPLIER_MODELS
    from app.services.dropshipping_stages import STAGE_LABELS, STAGE_ORDER

    return {
        "version": "ds-pilot-blueprint-v1",
        "business": {"configurable": ["business_description", "target_customer", "market_country", "currency", "languages", "product_categories", "selling_channels", "service_areas",
                                      "supplier_model", "fulfillment_model", "return_window_days", "min_margin_pct", "first_response_target_hours"],
                     "supplier_models": list(SUPPLIER_MODELS), "fulfillment_models": list(FULFILLMENT_MODELS),
                     "note": "No company is hard-coded: every value is tenant data, and unknown stays unknown."},
        "catalogue": {"fields": ["sku", "name", "description", "category", "supplier", "supplier_sku", "cost", "selling_price", "currency", "margin (derived)", "availability",
                                 "shipping_regions", "delivery window", "return eligibility", "knowledge_ref"],
                      "never_invented": ["supplier", "stock", "price", "delivery promise", "product specifications"]},
        "intake": {"purchase_intents": list(PURCHASE_INTENTS), "contact_channels": list(CONTACT_CHANNELS), "consent": {"version": CONSENT_WORDING_VERSION, "wording": CONSENT_WORDING}},
        "stages": [{"key": s.value, "label": STAGE_LABELS[s.value]} for s in STAGE_ORDER],
        "qualification": {"policy": POLICY_VERSION, "qualified_threshold": QUALIFIED_THRESHOLD,
                          "required": ["a phone number or email", "a catalogue product of interest", "a quantity", "a shipping country"],
                          "confirmed_good_required": ["availability", "shipping feasibility", "purchase intent beyond browsing"],
                          "never_automatic": ["disqualification of a person", "qualification with unconfirmed availability or shipping"]},
        "safety": {"categories": ["CHARGEBACK", "FRAUD_INDICATOR", "PAYMENT_DISPUTE", "REFUND_DISPUTE", "PROHIBITED_PRODUCT", "DELIVERY_GUARANTEE_REQUEST", "FABRICATION_REQUEST", "AMBIGUOUS_HIGH_RISK"]},
        "orders": {"payment": "RECORDED by staff; no provider is connected", "fulfillment": "MANUAL adapter for real orders; MOCK adapter only for mocked orders outside production",
                   "shipping": "entered by staff; no live carrier tracking", "return_reasons": list(RETURN_REASONS),
                   "refunds": "a person records the outcome; Klaros issues no refund"},
        "ai_workforce": {"deployment_status": DEPLOYMENT_STATUS, "deployment_label": DEPLOYMENT_LABEL, "agents": workforce_spec(), "halla_side_gap": HALLA_SIDE_GAP},
        "human_escalation": {"triggers": ESCALATION_TRIGGERS, "needs_business_data": ["who takes over", "response time", "channel"]},
        "kpis": KPI_DEFINITIONS,
        "knowledge_categories": [c.key for c in ds_knowledge.CATEGORIES],
    }


# ---------------------------------------------------------------------------------------------------- readiness
async def pilot_readiness(tenant_id: uuid.UUID) -> dict[str, Any]:
    async with async_session_maker() as session:
        await set_tenant_context(session, tenant_id)

        async def count(model, *where):
            return int((await session.execute(select(func.count()).select_from(model).where(model.tenant_id == tenant_id, *where))).scalar_one())

        products = await count(Product, Product.status == ProductStatus.ACTIVE)
        priced = await count(Product, Product.status == ProductStatus.ACTIVE, Product.selling_price.is_not(None))
        confirmed = await count(Product, Product.status == ProductStatus.ACTIVE, Product.availability_status.in_([Availability.IN_STOCK, Availability.PREORDER]))
        with_regions = await count(Product, Product.status == ProductStatus.ACTIVE, Product.shipping_regions.is_not(None))
        suppliers = await count(Supplier)
        enquiries = await count(Enquiry)
        orders = await count(Order, Order.is_mock.is_(False))
        cfg = (await session.execute(select(PilotConfig).where(PilotConfig.tenant_id == tenant_id))).scalar_one_or_none()
    knowledge = await ds_knowledge.status(async_session_maker, tenant_id)
    blockers: list[str] = []
    if cfg is None or not (cfg.currency and cfg.market_country and cfg.supplier_model and cfg.fulfillment_model):
        blockers.append("The business configuration (market, currency, supplier model, fulfillment model) is incomplete.")
    if products == 0:
        blockers.append("No ACTIVE products in the catalogue.")
    else:
        if priced < products:
            blockers.append(f"{products - priced} of {products} active products have no recorded selling price.")
        if confirmed < products:
            blockers.append(f"{products - confirmed} of {products} active products have no confirmed availability.")
        if with_regions < products:
            blockers.append(f"{products - with_regions} of {products} active products have no recorded shipping regions.")
    if suppliers == 0:
        blockers.append("No suppliers recorded.")
    if knowledge["seeded"] == 0:
        blockers.append("Knowledge templates have not been created.")
    elif knowledge["verified"] < knowledge["total"]:
        blockers.append(f"{knowledge['total'] - knowledge['verified']} of {knowledge['total']} knowledge categories are not yet verified business data.")
    blockers.append("The AI workforce is specified but not deployed (a Halla-side action).")
    blockers.append("No payment provider, supplier integration or carrier tracking is connected (payment, fulfillment and shipping data are entered by staff).")
    return {
        "products": products, "suppliers": suppliers, "enquiries": enquiries, "orders": orders, "configured": cfg is not None, "knowledge": knowledge,
        "workforce_status": DEPLOYMENT_STATUS, "workforce_label": DEPLOYMENT_LABEL, "ready_for_live_customers": False,
        "blockers": blockers, "halla_side_gap": HALLA_SIDE_GAP,
    }
