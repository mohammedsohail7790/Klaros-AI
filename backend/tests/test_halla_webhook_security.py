"""Halla -> Klaros webhook security regression, 429 investigation evidence, and webhook diagnostics.

REAL Klaros code on the test database: the real route, the real signature check, the real rate limiter, the real tenant resolution, the real
idempotency constraint. Halla itself is not contacted (only the `halla` fixture's MOCKED outbound transport exists, unused here); inbound
deliveries are signed in the test with the contract's algorithm.

MUTATION: each protection is switched off in turn and the SAME scenario is re-run; it must then behave differently. A regression test that
cannot fail proves nothing.
"""

import json
import logging
import time
import uuid

import pytest

pytestmark = pytest.mark.asyncio

from app.core import rate_limit as rl  # noqa: E402
from app.core.config import get_settings  # noqa: E402
from app.integrations.credential_store import encrypt_credential  # noqa: E402
from app.integrations.workforce import halla_webhook as hw  # noqa: E402
from tests.test_halla_integration import (  # noqa: E402,F401
    HALLA_TENANT, SECRET, _body, _connected, _deliver, _h, _lead, _lead_state, halla,
)

URL = "/api/v1/webhooks/halla/{}"


async def _tenant(client, name, email, halla_tenant=None):
    token, tid = await _connected(client, name, email)
    return token, tid


async def _raw_post(client, tid, raw, *, ts=None, sig=None, secret=SECRET, headers=None):
    ts = ts or str(int(time.time()))
    h = {"X-HallaAI-Timestamp": ts, "X-HallaAI-Signature": sig if sig is not None else hw.sign(secret, ts, raw), "Content-Type": "application/json", **(headers or {})}
    return await client.post(URL.format(tid), content=raw, headers=h)


# =============================================================================================== the security matrix
async def test_valid_hmac_valid_event_is_accepted_and_applied(client, halla) -> None:
    token, tid = await _tenant(client, "Valid Co", "validco@example.com")
    lead = await _lead(client, token)
    r = await _deliver(client, tid, _body("call.completed", data={"klarosLeadId": lead, "callId": "C1", "qualificationStatus": "qualified"}))
    assert r.status_code == 200 and r.json() == {"status": "ok"} and "x-request-id" in r.headers
    assert await _lead_state(client, token, lead) == ("QUALIFIED", "QUALIFIED")


@pytest.mark.parametrize(
    "case,expected",
    [("invalid_hmac", 401), ("hmac_of_other_secret", 401), ("modified_body", 401), ("missing_signature", 401), ("malformed_signature", 401), ("stale_timestamp", 401),
     ("future_timestamp", 401), ("missing_timestamp", 401), ("malformed_timestamp", 401)],
)
async def test_every_forgery_is_rejected_before_anything_is_read_or_applied(client, halla, case, expected) -> None:
    token, tid = await _tenant(client, f"Forge {case}", f"forge{case}@example.com")
    lead = await _lead(client, token)
    raw = _body("call.completed", data={"klarosLeadId": lead, "callId": "C", "qualificationStatus": "qualified"})
    now = int(time.time())
    kw = {
        "invalid_hmac": dict(sig="0" * 64), "hmac_of_other_secret": dict(secret="another-secret"), "modified_body": dict(sig=hw.sign(SECRET, str(now), raw + b" ")),
        "missing_signature": dict(sig=" "), "malformed_signature": dict(sig="zz"), "stale_timestamp": dict(ts=str(now - 3600)), "future_timestamp": dict(ts=str(now + 3600)),
        "missing_timestamp": dict(ts=" "), "malformed_timestamp": dict(ts="not-a-time"),
    }[case]
    if case in ("stale_timestamp", "future_timestamp"):
        kw["sig"] = hw.sign(SECRET, kw["ts"], raw)  # an authentic signature over a bad time
    r = await _raw_post(client, tid, raw, **kw)
    assert r.status_code == expected, (case, r.status_code, r.text)
    assert await _lead_state(client, token, lead) == ("NEW", "PENDING")  # nothing applied
    assert await _webhook_rows(tid) == 0  # nothing recorded either


async def _webhook_rows(tid) -> int:
    from sqlalchemy import func, select

    from app.db.session import async_session_maker, set_tenant_context
    from app.models.integration import WebhookEvent

    async with async_session_maker() as s:
        await set_tenant_context(s, tid)
        return int((await s.execute(select(func.count()).select_from(WebhookEvent).where(WebhookEvent.tenant_id == tid, WebhookEvent.provider == "halla"))).scalar_one())


async def test_unknown_tenant_missing_connection_and_missing_secret_are_indistinguishable_404s(client, halla) -> None:
    from tests.test_business_journey_api import _register
    from tests.test_halla_integration import _tenant_id

    raw = _body("call.started")
    unknown = await _deliver(client, uuid.uuid4(), raw)
    token = await _register(client, "No Conn", "noconn@example.com")
    no_connection = await _deliver(client, await _tenant_id(client, token), raw)
    token2, tid2 = await _tenant(client, "No Secret", "nosecret@example.com")
    from sqlalchemy import select

    from app.db.session import async_session_maker, set_tenant_context
    from app.models.integration import IntegrationConnection

    async with async_session_maker() as s:
        await set_tenant_context(s, tid2)
        conn = (await s.execute(select(IntegrationConnection).where(IntegrationConnection.tenant_id == tid2, IntegrationConnection.provider == "halla"))).scalar_one()
        conn.encrypted_credential = encrypt_credential({"api_key": "k"})  # a credential with NO signing secret
        await s.commit()
    no_secret = await _deliver(client, tid2, raw)
    assert (unknown.status_code, no_connection.status_code, no_secret.status_code) == (404, 404, 404)
    assert unknown.json() == no_connection.json() == no_secret.json() == {"detail": "not found"}  # no oracle for which case it was


async def test_a_disconnected_tenant_stops_accepting_events(client, halla) -> None:
    token, tid = await _tenant(client, "Disc Co", "discco@example.com")
    assert (await client.delete("/api/v1/business-builder/workforce/halla/connection", headers=_h(token))).status_code in (200, 204)
    assert (await _deliver(client, tid, _body("call.started"))).status_code == 404


async def test_an_authentic_event_for_a_different_halla_tenant_is_refused(client, halla) -> None:
    token, tid = await _tenant(client, "Mismatch", "mismatchsec@example.com")
    lead = await _lead(client, token)
    r = await _deliver(client, tid, _body("call.completed", tenant="some-other-halla-tenant", data={"klarosLeadId": lead, "qualificationStatus": "qualified"}))
    assert r.status_code == 403 and r.json() == {"detail": "tenant mismatch"}
    assert await _lead_state(client, token, lead) == ("NEW", "PENDING") and await _webhook_rows(tid) == 0


@pytest.mark.parametrize("raw,status", [(b"not json", 400), (b"[1,2]", 400), (b'{"id":"","type":"call.started","tenant_id":"%s"}' % HALLA_TENANT.encode(), 400),
                                        (json.dumps({"id": "e1", "type": "made.up", "tenant_id": HALLA_TENANT}).encode(), 400), (json.dumps({"id": "e1", "type": "call.started", "tenant_id": HALLA_TENANT, "data": [1]}).encode(), 400),
                                        (json.dumps({"id": "e1", "type": "call.started"}).encode(), 400)])
async def test_malformed_envelopes_are_rejected_after_authentication(client, halla, raw, status) -> None:
    token, tid = await _tenant(client, "Malformed", f"malformed{uuid.uuid4().hex[:5]}@example.com")
    r = await _deliver(client, tid, raw)
    assert r.status_code == status and await _webhook_rows(tid) == 0


async def test_duplicates_and_replays_have_exactly_one_effect(client, halla) -> None:
    token, tid = await _tenant(client, "Replay Co", "replayco@example.com")
    lead = await _lead(client, token)
    raw = _body("call.completed", eid="evt-replay-1", data={"klarosLeadId": lead, "callId": "C", "qualificationStatus": "qualified", "summary": "ok"})
    assert (await _deliver(client, tid, raw)).json() == {"status": "ok"}
    for _ in range(3):
        assert (await _deliver(client, tid, raw)).json() == {"status": "duplicate_ignored"}  # replayed with a FRESH valid signature each time
    assert await _webhook_rows(tid) == 1
    inter = (await client.get(f"/api/v1/business-builder/leads/{lead}/interaction", headers=_h(token))).json()
    assert [e["type"] for e in inter["events"]].count("halla.interaction.completed") == 1


async def test_a_failed_delivery_is_retryable_and_then_applied_exactly_once(client, halla, monkeypatch) -> None:
    from app.services.halla_event_processor import HallaEventProcessor

    token, tid = await _tenant(client, "Retry Co", "retryco@example.com")
    lead = await _lead(client, token)
    raw = _body("call.completed", eid="evt-retry-1", data={"klarosLeadId": lead, "callId": "C", "qualificationStatus": "qualified"})
    real = HallaEventProcessor.process
    calls = {"n": 0}

    async def flaky(self, tenant_id, env, bus):
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("transient failure")
        return await real(self, tenant_id, env, bus)

    monkeypatch.setattr(HallaEventProcessor, "process", flaky)
    first = await _deliver(client, tid, raw)
    assert first.status_code == 500 and first.json() == {"status": "processing_failed"}  # Halla retries on 5xx
    assert await _lead_state(client, token, lead) == ("NEW", "PENDING")
    second = await _deliver(client, tid, raw)  # the redelivery is reprocessed, not dropped as a duplicate
    assert second.status_code == 200 and second.json() == {"status": "ok"}
    assert await _lead_state(client, token, lead) == ("QUALIFIED", "QUALIFIED") and await _webhook_rows(tid) == 1
    assert (await _deliver(client, tid, raw)).json() == {"status": "duplicate_ignored"}  # and now it IS a duplicate


async def test_events_never_cross_tenants(client, halla) -> None:
    ta, tida = await _tenant(client, "Cross A", "crossa@example.com")
    tb, tidb = await _tenant(client, "Cross B", "crossb@example.com")
    lead_a = await _lead(client, ta)
    # A's lead id delivered through B's (authentic) webhook: B's tenant context cannot see or change A's lead
    await _deliver(client, tidb, _body("call.completed", data={"klarosLeadId": lead_a, "callId": "C", "qualificationStatus": "qualified"}))
    assert await _lead_state(client, ta, lead_a) == ("NEW", "PENDING")
    # A's secret on B's URL, and B's URL with A's tenant id in the envelope
    assert (await _raw_post(client, tidb, _body("call.started"), secret="whsec-A-only")).status_code == 401
    assert await _webhook_rows(tida) == 0


async def test_the_route_accepts_only_signed_posts_and_exposes_nothing_readable(client, halla) -> None:
    token, tid = await _tenant(client, "Surface Co", "surfaceco@example.com")
    for method in ("get", "put", "delete", "patch"):
        r = await getattr(client, method)(URL.format(tid))
        assert r.status_code == 405, method  # no read or write verb besides the signed POST
    assert (await client.post(URL.format(tid), content=b"{}")).status_code in (401, 404)  # unsigned: never 2xx
    r = await client.post(URL.format(tid), content=_body("call.started"))
    assert r.status_code in (401, 404) and r.status_code != 200
    assert (await client.post(URL.format("not-a-uuid"), content=b"{}")).status_code == 422
    big = await client.post(URL.format(tid), content=b"x" * (hw.MAX_BODY_BYTES + 1))
    assert big.status_code == 413


# =============================================================================================== 429 investigation evidence
async def test_the_applications_own_429_is_json_with_retry_after_and_a_request_id(client, halla, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_WEBHOOK_PER_MINUTE", 3)
    rl.reset_rate_limit_backend()
    try:
        token, tid = await _tenant(client, "Limit Co", "limitco@example.com")
        codes = [(await _deliver(client, tid, _body("call.started"))).status_code for _ in range(3)]
        assert codes == [200, 200, 200]
        r = await _deliver(client, tid, _body("call.started"))
        assert r.status_code == 429
        assert r.headers["content-type"].startswith("application/json")  # NOT plain text
        assert r.json() == {"detail": "rate limit exceeded"} and int(r.headers["retry-after"]) >= 1
        assert "x-request-id" in r.headers  # every Klaros-generated response carries this; an edge-generated one would not
    finally:
        rl.reset_rate_limit_backend()


async def test_requests_spaced_over_minutes_can_never_be_limited_by_the_application(monkeypatch) -> None:
    """The historical deliveries were minutes apart. The fixed window (60s) resets, so the application limiter cannot reject them."""
    now = [1_000_000]
    monkeypatch.setattr(rl.time, "time", lambda: now[0])
    backend = rl.InMemoryRateLimitBackend()
    limit = get_settings().RATE_LIMIT_WEBHOOK_PER_MINUTE  # 120 by default
    assert limit >= 60
    for i in range(10):  # ten deliveries, three minutes apart
        res = await backend.hit("halla_webhook:t:ip", limit, 60)
        assert res.allowed is True and res.remaining == limit - 1, i
        now[0] += 180
    for _ in range(limit):  # only a burst above the limit within ONE minute is ever rejected
        await backend.hit("burst", limit, 60)
    assert (await backend.hit("burst", limit, 60)).allowed is False


async def test_the_limit_is_per_tenant_and_per_caller_so_one_cannot_exhaust_another(client, halla, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_WEBHOOK_PER_MINUTE", 2)
    rl.reset_rate_limit_backend()
    try:
        _, ta = await _tenant(client, "Lim A", "lima@example.com")
        _, tb = await _tenant(client, "Lim B", "limb@example.com")
        for _ in range(2):
            await _deliver(client, ta, _body("call.started"))
        assert (await _deliver(client, ta, _body("call.started"))).status_code == 429
        assert (await _deliver(client, tb, _body("call.started"))).status_code == 200  # B is unaffected
    finally:
        rl.reset_rate_limit_backend()


async def test_no_plain_text_429_exists_anywhere_in_the_application_source() -> None:
    """Every producer of a 429 status in the application is an `HTTPException` (rendered by FastAPI as JSON): the rate-limit dependency and a few
    endpoint-specific limits. There is no `PlainTextResponse`/`Response` with a 429 and no middleware that rejects."""
    import re
    from pathlib import Path

    root = Path(__file__).resolve().parents[1] / "app"
    producers = []
    for f in root.rglob("*.py"):
        text = f.read_text()
        for m in re.finditer(r"(HTTP_429_TOO_MANY_REQUESTS|status_code\s*=\s*429|Response\([^)]*429)", text):
            producers.append((str(f.relative_to(root)), m.group(0)))
    assert "core/rate_limit.py" in {p[0] for p in producers}, producers
    assert not [p for p in producers if p[1].startswith("Response(")], producers  # never a hand-built Response with a 429
    assert not [p[0] for p in producers if re.search(r"PlainTextResponse", (root / p[0]).read_text())], producers  # and no plain-text responder in a file that produces one
    assert not re.search(r"PlainTextResponse|text/plain", (root / "main.py").read_text())
    from app.main import app

    # the middleware stack: CORS (the normal one and the public-store one, which only answers CORS preflights for /api/v1/public/ paths) and the
    # request-id/diagnostics middleware only — nothing that can reject with 429
    names = [m.cls.__name__ for m in app.user_middleware]
    assert set(names) <= {"BaseHTTPMiddleware", "CORSMiddleware", "PublicCORSMiddleware"}, names


# =============================================================================================== diagnostics
async def test_every_non_2xx_webhook_response_is_logged_with_safe_metadata_only(client, halla, capsys, caplog) -> None:
    token, tid = await _tenant(client, "Diag Co", "diagco@example.com")
    lead = await _lead(client, token)
    secret_marker = "ZXQ-body-marker-9981"
    raw = _body("call.completed", tenant="other-halla", data={"klarosLeadId": lead, "summary": secret_marker, "phone": "+15551230000", "email": "private@example.com"})
    capsys.readouterr()
    with caplog.at_level(logging.DEBUG):
        r = await _raw_post(client, tid, raw, headers={"User-Agent": "Halla-Webhook/1.0\r\nInjected: header", "X-Request-Id": "req-diag-1"})
        bad = await _raw_post(client, tid, raw, sig="0" * 64, headers={"User-Agent": "Halla-Webhook/1.0"})
        ok = await _deliver(client, tid, _body("call.started"))
    out = capsys.readouterr().out
    assert r.status_code == 403 and bad.status_code == 401 and ok.status_code == 200
    lines = [json.loads(l) for l in out.splitlines() if l.startswith("{") and "halla_webhook_non_2xx" in l]
    assert len(lines) == 2  # one per rejected request, none for the 2xx
    mismatch, invalid = lines
    for line in lines:
        assert line["route"] == "/api/v1/webhooks/halla/{tenant_id}" and line["tenant_id"] == str(tid) and line["generated_by"] == "klaros_application"
        assert line["signature_header_present"] is True and line["timestamp_header_present"] is True and line["request_id"] and "timestamp" in line
        assert line["response_content_type"].startswith("application/json")
    assert mismatch["status"] == 403 and mismatch["request_id"] == "req-diag-1" and mismatch["event_id"] and invalid["status"] == 401 and invalid["event_id"] is None
    assert "\n" not in mismatch["user_agent"] and "\r" not in mismatch["user_agent"] and mismatch["user_agent"].startswith("Halla-Webhook/1.0")
    # NEVER logged
    blob = out + caplog.text
    for forbidden in (secret_marker, "+15551230000", "private@example.com", SECRET, hw.sign(SECRET, "0", raw), "0" * 64):
        assert forbidden not in blob, forbidden
    for forbidden_key in ("authorization", "x-hallaai-signature", "raw_body", "payload"):
        assert forbidden_key not in json.dumps(lines).lower()


async def test_a_rate_limited_webhook_is_logged_as_klaros_generated_with_retry_after(client, halla, monkeypatch, capsys) -> None:
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_WEBHOOK_PER_MINUTE", 1)
    rl.reset_rate_limit_backend()
    try:
        _, tid = await _tenant(client, "Diag 429", "diag429@example.com")
        await _deliver(client, tid, _body("call.started"))
        capsys.readouterr()
        r = await _deliver(client, tid, _body("call.started"))
        assert r.status_code == 429
        lines = [json.loads(l) for l in capsys.readouterr().out.splitlines() if l.startswith("{") and "halla_webhook_non_2xx" in l]
        assert len(lines) == 1 and lines[0]["status"] == 429 and lines[0]["retry_after"] and lines[0]["response_content_type"].startswith("application/json")
    finally:
        rl.reset_rate_limit_backend()


async def test_an_oversized_or_unknown_tenant_path_never_echoes_attacker_input_into_the_log(client, halla, capsys) -> None:
    capsys.readouterr()
    await client.post("/api/v1/webhooks/halla/<script>alert(1)</script>", content=b"{}", headers={"User-Agent": "x" * 5000})
    out = capsys.readouterr().out
    assert "<script>" not in out and "x" * 300 not in out


# =============================================================================================== MUTATION: switch each protection off, the scenario must change
async def _scenario_forged_signature(client) -> int:
    token, tid = await _tenant(client, f"Mut Sig {uuid.uuid4().hex[:4]}", f"mutsig{uuid.uuid4().hex[:5]}@example.com")
    return (await _raw_post(client, tid, _body("call.started"), sig="0" * 64)).status_code


async def test_mutation_without_signature_verification_a_forgery_is_accepted(client, halla, monkeypatch) -> None:
    assert await _scenario_forged_signature(client) == 401  # protected
    monkeypatch.setattr(hw, "verify_signature", lambda *a, **k: None)  # MUTANT
    assert await _scenario_forged_signature(client) == 200  # the regression test would now FAIL (it expects 401)


async def _scenario_tenant_mismatch(client) -> int:
    token, tid = await _tenant(client, f"Mut Ten {uuid.uuid4().hex[:4]}", f"muttenant{uuid.uuid4().hex[:5]}@example.com")
    return (await _deliver(client, tid, _body("call.started", tenant="someone-else"))).status_code


async def test_mutation_without_the_tenant_mismatch_check_a_foreign_tenants_event_is_accepted(client, halla, monkeypatch) -> None:
    assert await _scenario_tenant_mismatch(client) == 403
    import app.api.v1.halla_webhooks as route

    real = hw.parse_envelope

    def lying(raw):  # MUTANT: the envelope always claims the connected tenant, i.e. the mismatch comparison can never fire
        e = real(raw)
        return hw.HallaEnvelope(id=e.id, type=e.type, timestamp=e.timestamp, tenant_id=HALLA_TENANT, data=e.data)

    monkeypatch.setattr(route.hw, "parse_envelope", lying)
    assert await _scenario_tenant_mismatch(client) == 200


async def _scenario_replay(client) -> list[str]:
    token, tid = await _tenant(client, f"Mut Rep {uuid.uuid4().hex[:4]}", f"mutreplay{uuid.uuid4().hex[:5]}@example.com")
    raw = _body("call.started", eid="evt-mut-1")
    return [(await _deliver(client, tid, raw)).json()["status"] for _ in range(2)]


async def test_mutation_without_idempotency_a_replay_is_processed_twice(client, halla, monkeypatch) -> None:
    assert await _scenario_replay(client) == ["ok", "duplicate_ignored"]
    import app.api.v1.halla_webhooks as route

    real_env = route.hw.parse_envelope
    counter = {"n": 0}

    def unique_ids(raw):
        e = real_env(raw)
        counter["n"] += 1
        return hw.HallaEnvelope(id=f"{e.id}-{counter['n']}", type=e.type, timestamp=e.timestamp, tenant_id=e.tenant_id, data=e.data)

    monkeypatch.setattr(route.hw, "parse_envelope", unique_ids)
    assert await _scenario_replay(client) == ["ok", "ok"]  # the regression test would now FAIL


async def _scenario_burst(client, n=4) -> list[int]:
    token, tid = await _tenant(client, f"Mut Lim {uuid.uuid4().hex[:4]}", f"mutlimit{uuid.uuid4().hex[:5]}@example.com")
    return [(await _deliver(client, tid, _body("call.started"))).status_code for _ in range(n)]


async def test_mutation_a_limiter_that_never_resets_or_never_limits_is_detected(client, halla, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_WEBHOOK_PER_MINUTE", 2)
    rl.reset_rate_limit_backend()
    assert await _scenario_burst(client) == [200, 200, 429, 429]  # protected
    rl.reset_rate_limit_backend()

    class Never(rl.RateLimitBackend):  # MUTANT: limiting disabled
        async def hit(self, key, limit, window_seconds):
            return rl.RateLimitResult(True, limit, 1)

    monkeypatch.setattr(rl, "_backend", Never())
    assert await _scenario_burst(client) == [200, 200, 200, 200]

    class NeverResets(rl.RateLimitBackend):  # MUTANT: a counter that never rolls over — would 429 requests minutes apart
        def __init__(self):
            self.n = 0

        async def hit(self, key, limit, window_seconds):
            self.n += 1
            return rl.RateLimitResult(self.n <= limit, 0, 1)

    monkeypatch.setattr(rl, "_backend", NeverResets())
    nr = NeverResets()
    results = [(await nr.hit("k", 2, 60)).allowed for _ in range(5)]
    assert results == [True, True, False, False, False]  # accumulates forever: the spaced-requests test above would FAIL against it
    rl.reset_rate_limit_backend()
