"""Dropshipping knowledge structure: seventeen categories, seeded as clearly marked PLACEHOLDERS.

Nothing here is factual. Klaros does not know a business's products, prices, discounts, suppliers, delivery times or policies, and it must never invent them.
Each seeded file carries `PLACEHOLDER_MARKER` (so it can never be mistaken for verified knowledge), says what verified information is needed and who must
provide it, and is stored with provenance NULL ("not stated"). A person replaces it with real content and saves it as VERIFIED_BUSINESS; only then does
`verified_only` retrieval return it. Uses the existing generic KnowledgeFile store and provenance (knowledge_provenance.py).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import async_sessionmaker

from app.services import knowledge_provenance as kp
from app.services.knowledge_service import KnowledgeService

PREFIX = "dropshipping/"

_NOTE = (
    f"{kp.PLACEHOLDER_MARKER}\n\n"
    "> This file is a template. Everything below must be replaced with information a person at your business has verified. "
    "Until then, Klaros treats this file as **unverified** and an AI agent must not quote it as fact.\n\n"
)


@dataclass(frozen=True)
class Category:
    key: str
    slug: str
    title: str
    needs: str
    owner: str


CATEGORIES: tuple[Category, ...] = (
    Category("BUSINESS_OVERVIEW", "business-overview", "Business overview", "Trading name, what you sell, who you sell to, countries you ship to, contact details, support hours, languages.", "Business owner"),
    Category("PRODUCTS", "products", "Products", "The products you actually sell (names and categories), and the ones you do not. The catalogue itself lives in Klaros' product list.", "Business owner"),
    Category("PRODUCT_SPECS", "product-specs", "Product specifications", "Specifications for each product exactly as your supplier states them. Never write a specification you have not verified.", "Operations lead, with each supplier"),
    Category("PRICING", "pricing", "Pricing", "HOW you price (currency, taxes included or not, who may change a price). The prices themselves live in the catalogue; an AI agent must never state a price that is not recorded there.", "Business owner"),
    Category("DISCOUNTS", "discounts", "Discounts", "Whether discounts exist, who may authorise one, and the rules. An AI agent must never offer or invent a discount.", "Business owner"),
    Category("SHIPPING", "shipping", "Shipping", "Countries and carriers you use, shipping costs and how they are calculated, and what you can and cannot ship.", "Operations lead"),
    Category("DELIVERY", "delivery", "Delivery", "Delivery windows per product and destination as you can actually commit to them. No guarantees unless your supplier and carrier guarantee them in writing.", "Operations lead"),
    Category("RETURNS", "returns", "Returns", "Your return policy: window, condition, who pays for return shipping, which products cannot be returned.", "Business owner"),
    Category("REFUNDS", "refunds", "Refunds", "Your refund policy: when a refund is due, how long it takes, how it is paid. Only a person decides a refund.", "Business owner / finance"),
    Category("PAYMENTS", "payments", "Payments", "Payment methods you accept and how payment confirmation works. Klaros records payment status entered by staff; it does not process payments.", "Finance"),
    Category("ORDER_PROCESS", "order-process", "Order process", "How an enquiry becomes an order, who confirms it, and what the customer is told at each step.", "Operations lead"),
    Category("FULFILLMENT", "fulfillment", "Fulfillment", "How orders reach the customer: who places the order with the supplier, who ships, how tracking is shared.", "Operations lead"),
    Category("SUPPLIERS", "suppliers", "Suppliers", "Your suppliers (names and what they supply). Never include credentials or payment details here.", "Operations lead"),
    Category("CUSTOMER_SUPPORT", "customer-support", "Customer support", "How you handle questions, damaged or missing items and complaints; response-time commitments you can keep.", "Support lead"),
    Category("FAQ", "faq", "Frequently asked questions", "Answers to common questions that you have verified.", "Business owner"),
    Category("ESCALATION_POLICY", "escalation-policy", "Escalation policy", "Who takes over, how fast, and through which channel — for payment or refund disputes, chargebacks, suspected fraud, guarantee requests and anything missing from this knowledge base.", "Business owner"),
    Category("SALES_POLICY", "sales-policy", "Sales policy", "What the sales assistant may and may not say or do: no invented prices, stock, discounts or delivery promises; when to hand over to a person.", "Business owner"),
)

_BOUNDARIES = (
    "\n## Platform rules (fixed, not business data)\n"
    "- Klaros and its AI agents never state a price, discount, stock level, delivery date or promise, product specification, supplier detail, refund decision or payment status that is not recorded in verified business data.\n"
    "- A refund is decided by a person. Payment and shipping information in Klaros is entered by staff; Klaros processes no payment and has no live carrier tracking.\n"
    "- Disputes, chargebacks, suspected fraud and anything not covered here go to a person.\n"
)


def category_path(cat: Category) -> str:
    return f"{PREFIX}{cat.slug}.md"


def template_for(cat: Category) -> str:
    body = f"# {cat.title}\n\n" + _NOTE + f"**Needed (verified):** {cat.needs}\n\n**Provided by:** {cat.owner}\n\n"
    body += "## Content\n\n_(empty — replace this line with verified business information)_\n"
    if cat.key in ("SALES_POLICY", "ESCALATION_POLICY", "PRICING", "DISCOUNTS", "DELIVERY", "REFUNDS", "FAQ"):
        body += _BOUNDARIES
    return body


async def seed_templates(session_factory: async_sessionmaker, tenant_id: uuid.UUID, *, actor_id: uuid.UUID | None) -> dict[str, list[str]]:
    """Create every missing category file. Existing files are NEVER touched, so this is safe to call repeatedly."""
    service = KnowledgeService(session_factory)
    existing = {f.path for f in await service.list_files(tenant_id, prefix=PREFIX)}
    created: list[str] = []
    kept: list[str] = []
    for cat in CATEGORIES:
        path = category_path(cat)
        if path in existing:
            kept.append(path)
            continue
        await service.set_file(tenant_id, path, template_for(cat), actor_id=actor_id, provenance=None)
        created.append(path)
    return {"created": created, "existing": kept}


async def status(session_factory: async_sessionmaker, tenant_id: uuid.UUID) -> dict[str, Any]:
    """Per category: exists, provenance, and whether it may be quoted as fact. Content is never returned."""
    service = KnowledgeService(session_factory)
    files = {f.path: f for f in await service.list_files(tenant_id, prefix=PREFIX)}
    rows = []
    for cat in CATEGORIES:
        f = files.get(category_path(cat))
        rows.append(
            {
                "key": cat.key, "title": cat.title, "path": category_path(cat), "exists": f is not None, "provenance": f.provenance if f else None,
                "placeholder": bool(f and kp.is_placeholder(f.content)), "verified": bool(f and kp.is_verified(f.provenance, f.content)),
            }
        )
    return {
        "categories": rows, "total": len(rows), "seeded": sum(1 for r in rows if r["exists"]),
        "verified": sum(1 for r in rows if r["verified"]), "placeholders": sum(1 for r in rows if r["placeholder"]),
    }
