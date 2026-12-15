"""Knowledge provenance: where a piece of knowledge came from, and therefore how far it may be trusted.

Five values, deliberately few:

    VERIFIED_BUSINESS   a person at the business confirmed this is true (price policy, a provider's real details...)
    PATIENT_PROVIDED    something a patient told us (Medical Tourism; never treated as a fact about the business)
    CUSTOMER_PROVIDED   something a customer told us (Dropshipping and other commerce; never treated as a fact about the business)
    DEMO_SYNTHETIC      clearly-marked synthetic demo content for a local pilot walk-through (NEVER treated as a fact about any business)
    AI_GENERATED        written by a model (never treated as verified, however fluent it reads)

`None` (the column is nullable) means "not stated" and is NEVER treated as verified — that includes every file that existed
before provenance was introduced. A template placeholder is never verified either: a file that still contains
`PLACEHOLDER_MARKER` is unverified whatever its provenance says, so an unfilled template cannot be mistaken for fact.

Only `is_verified` decides whether content may be quoted to a customer as a business fact. Provenance labels never contain
patient text: they are one of the constants above.
"""

from __future__ import annotations

VERIFIED_BUSINESS = "VERIFIED_BUSINESS"
PATIENT_PROVIDED = "PATIENT_PROVIDED"
CUSTOMER_PROVIDED = "CUSTOMER_PROVIDED"
AI_GENERATED = "AI_GENERATED"
DEMO_SYNTHETIC = "DEMO_SYNTHETIC"
PROVENANCE_VALUES = (VERIFIED_BUSINESS, PATIENT_PROVIDED, CUSTOMER_PROVIDED, AI_GENERATED, DEMO_SYNTHETIC)

# Present in every seeded template until a person replaces it with real, verified business data.
PLACEHOLDER_MARKER = "[REQUIRES VERIFIED BUSINESS DATA]"


class InvalidProvenanceError(ValueError):
    pass


def validate(provenance: str | None) -> str | None:
    if provenance is None:
        return None
    if provenance not in PROVENANCE_VALUES:
        raise InvalidProvenanceError(f"provenance must be one of {', '.join(PROVENANCE_VALUES)}")
    return provenance


def is_placeholder(content: str | None) -> bool:
    return PLACEHOLDER_MARKER in (content or "")


def is_verified(provenance: str | None, content: str | None) -> bool:
    """May this content be presented as a verified business fact? Only verified provenance AND no unfilled placeholder."""
    return provenance == VERIFIED_BUSINESS and not is_placeholder(content)
