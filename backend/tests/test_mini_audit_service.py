"""The free instant mini-audit: a real, narrow AI pipeline, honest about mode (ai vs
deterministic) and never fabricating prose it didn't actually get from a provider."""

import json

import pytest

from app.services.ai_provider import AICallOutcome, AIProvider, DeterministicAIProvider
from app.services.mini_audit_service import MiniAuditRequest, generate_mini_audit

pytestmark = pytest.mark.asyncio


class FakeAIProvider(AIProvider):
    is_connected = True
    name = "fake"
    model = "fake-model"

    def __init__(self, response: dict | str) -> None:
        self._response = response

    async def enrich_brief(self, *args, **kwargs):
        return None, None

    async def generate_structured(self, prompt: str) -> AICallOutcome:
        if self._response == "FAIL":
            return AICallOutcome(success=False, provider=self.name, model=self.model, latency_ms=1, error_detail="simulated failure")
        text = self._response if isinstance(self._response, str) else json.dumps(self._response)
        return AICallOutcome(success=True, provider=self.name, model=self.model, latency_ms=1, raw_text=text)


def _req(**overrides) -> MiniAuditRequest:
    base = {"industry": "Real estate", "team_size": "6 to 15", "bottleneck": "We answer calls by hand and miss a lot after hours.", "tools": "A spreadsheet"}
    base.update(overrides)
    return MiniAuditRequest(**base)


async def test_no_provider_configured_falls_back_to_deterministic_and_says_so() -> None:
    result = await generate_mini_audit(_req(), provider=DeterministicAIProvider())
    assert result.mode == "deterministic"
    assert len(result.findings) == 2
    assert result.closing


async def test_bottleneck_keyword_picks_the_matching_fallback_finding() -> None:
    result = await generate_mini_audit(_req(bottleneck="Answering phone calls takes most of our day."), provider=DeterministicAIProvider())
    assert "receptionist" in result.findings[0].body.lower()


async def test_a_successful_ai_call_is_used_and_labeled_ai() -> None:
    provider = FakeAIProvider({"findings": [{"title": "A", "body": "B"}, {"title": "C", "body": "D"}], "closing": "E"})
    result = await generate_mini_audit(_req(), provider=provider)
    assert result.mode == "ai"
    assert [f.title for f in result.findings] == ["A", "C"]
    assert result.closing == "E"


async def test_a_failed_ai_call_falls_back_to_deterministic() -> None:
    result = await generate_mini_audit(_req(), provider=FakeAIProvider("FAIL"))
    assert result.mode == "deterministic"


async def test_a_malformed_ai_response_falls_back_to_deterministic() -> None:
    result = await generate_mini_audit(_req(), provider=FakeAIProvider("not json at all"))
    assert result.mode == "deterministic"


async def test_an_ai_response_with_no_findings_falls_back_to_deterministic() -> None:
    result = await generate_mini_audit(_req(), provider=FakeAIProvider({"findings": [], "closing": "E"}))
    assert result.mode == "deterministic"


async def test_the_public_endpoint_is_wired_and_rejects_a_too_short_bottleneck(client) -> None:
    ok = await client.post(
        "/api/v1/public/mini-audit",
        json={"industry": "Real estate", "team_size": "6 to 15", "bottleneck": "We answer calls by hand and miss a lot after hours."},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["mode"] == "deterministic"
    assert len(body["findings"]) == 2

    bad = await client.post(
        "/api/v1/public/mini-audit",
        json={"industry": "Real estate", "team_size": "6 to 15", "bottleneck": "too short"},
    )
    assert bad.status_code == 422
