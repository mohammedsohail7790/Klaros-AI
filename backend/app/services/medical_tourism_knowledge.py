"""Medical Tourism knowledge structure: fourteen categories, seeded as clearly marked PLACEHOLDERS.

Nothing here is factual. Klaros does not know a business's hospitals, doctors, prices, visa rules or clinical processes, and it
must never invent them. Each seeded file therefore:

  * carries `PLACEHOLDER_MARKER` (so it can never be mistaken for verified knowledge, whatever its provenance says), and
  * says what verified information is needed and who must provide it, and
  * is stored with provenance NULL ("not stated").

A person replaces the placeholder with real content and saves it as VERIFIED_BUSINESS (see knowledge_provenance.py). Only
then does `verified_only` retrieval return it. The structure uses the existing KnowledgeFile store (path = category/file).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import async_sessionmaker

from app.services import knowledge_provenance as kp
from app.services.knowledge_service import KnowledgeService

PREFIX = "medical-tourism/"

_NOTE = (
    f"{kp.PLACEHOLDER_MARKER}\n\n"
    "> This file is a template. Everything below must be replaced with information a person at your business has verified. "
    "Until then, Klaros treats this file as **unverified** and an AI agent must not quote it as fact.\n\n"
)


@dataclass(frozen=True)
class Category:
    key: str  # BUSINESS_OVERVIEW ...
    slug: str
    title: str
    needs: str  # what verified information is needed
    owner: str  # who should provide it


CATEGORIES: tuple[Category, ...] = (
    Category("BUSINESS_OVERVIEW", "business-overview", "Business overview", "Legal/trading name, what the company does, who it serves, how it is licensed or registered (as verified by the business), languages spoken, contact details, business hours.", "Business owner"),
    Category("SERVICES", "services", "Services", "The services you actually offer to patients (coordination, travel, accommodation, interpreting...) and the ones you do not.", "Business owner"),
    Category("PROCEDURES", "procedures", "Procedures", "Which procedures you facilitate. Names only, as verified with the provider — no clinical claims, no outcome statements.", "Operations lead, with each provider"),
    Category("PROVIDERS", "providers", "Providers", "Each partner doctor/practitioner, as verified with them: name, specialty, languages. Do not list anyone who has not agreed to be listed.", "Operations lead"),
    Category("FACILITIES", "facilities", "Facilities", "Each partner hospital/clinic: name, city, accreditation exactly as the facility states it, languages, contact route.", "Operations lead"),
    Category("DESTINATIONS", "destinations", "Destinations", "Destinations you serve and what you can verify about each (how patients usually travel, local contacts). No visa or regulatory statements unless verified.", "Operations lead"),
    Category("TREATMENT_PROCESS", "treatment-process", "Treatment process", "Your coordination steps from enquiry to follow-up, in your own words. This is YOUR process, not medical advice.", "Operations lead"),
    Category("TRAVEL_PROCESS", "travel-process", "Travel process", "What you arrange (flights, transfers, accommodation) and what the patient arranges. No visa/immigration claims unless verified.", "Operations lead"),
    Category("DOCUMENTS", "documents", "Documents", "Documents patients are asked to provide, and why, as required by you and your providers.", "Operations lead"),
    Category("APPOINTMENTS", "appointments", "Appointments", "How consultations are requested, confirmed, rescheduled and cancelled; who confirms; lead times you can actually commit to.", "Operations lead"),
    Category("PRICING_POLICY", "pricing-policy", "Pricing policy", "HOW you quote (not the numbers unless verified): who issues quotes, what a quote includes, validity, currency. An AI agent must never state a price that is not written here and verified.", "Finance / business owner"),
    Category("FAQ", "faq", "Frequently asked questions", "Answers to common NON-CLINICAL questions that you have verified. Clinical questions go to a person.", "Business owner"),
    Category("ESCALATION_POLICY", "escalation-policy", "Escalation policy", "Who takes over, how fast, and through which channel — for emergencies, complex medical questions, provider-specific questions and anything missing from this knowledge base. Include your emergency instruction and the number patients should call locally.", "Business owner"),
    Category("SAFETY_DISCLAIMER", "safety-disclaimer", "Safety disclaimer", "The disclaimer wording your business wants patients to see. Wording and any legal/regulatory statement must come from you; Klaros does not supply legal text.", "Business owner / legal adviser"),
)

_BOUNDARIES = (
    "\n## Platform rules (fixed, not business data)\n"
    "- Klaros and its AI agents do not diagnose, prescribe, recommend medication or doses, or guarantee any outcome.\n"
    "- They do not invent doctors, hospitals, prices or availability: only verified entries in this knowledge base and the provider directory may be stated.\n"
    "- Anything urgent or medical goes to a person; an emergency goes to local emergency services first.\n"
)


def category_path(cat: Category) -> str:
    return f"{PREFIX}{cat.slug}.md"


def template_for(cat: Category) -> str:
    body = f"# {cat.title}\n\n" + _NOTE + f"**Needed (verified):** {cat.needs}\n\n**Provided by:** {cat.owner}\n\n"
    body += "## Content\n\n_(empty — replace this line with verified business information)_\n"
    if cat.key in ("SAFETY_DISCLAIMER", "ESCALATION_POLICY", "PRICING_POLICY", "FAQ"):
        body += _BOUNDARIES
    return body


async def seed_templates(session_factory: async_sessionmaker, tenant_id: uuid.UUID, *, actor_id: uuid.UUID | None) -> dict[str, list[str]]:
    """Create every missing category file. Existing files are NEVER touched (a person's real content is never overwritten),
    so this is safe to call repeatedly."""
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
    """Per category: does the file exist, what is its provenance, and may it be quoted as fact? Content is never returned."""
    service = KnowledgeService(session_factory)
    files = {f.path: f for f in await service.list_files(tenant_id, prefix=PREFIX)}
    rows = []
    for cat in CATEGORIES:
        f = files.get(category_path(cat))
        rows.append(
            {
                "key": cat.key, "title": cat.title, "path": category_path(cat), "exists": f is not None,
                "provenance": f.provenance if f else None,
                "placeholder": bool(f and kp.is_placeholder(f.content)),
                "verified": bool(f and kp.is_verified(f.provenance, f.content)),
            }
        )
    return {
        "categories": rows,
        "total": len(rows),
        "seeded": sum(1 for r in rows if r["exists"]),
        "verified": sum(1 for r in rows if r["verified"]),
        "placeholders": sum(1 for r in rows if r["placeholder"]),
    }
