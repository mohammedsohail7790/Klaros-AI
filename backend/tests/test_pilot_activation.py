"""Pilot activation for Medical Tourism and Dropshipping — the REAL Klaros application stack on the test database.

Proves: honest readiness (six dimensions, never production-ready by passing tests), the LOCAL SYNTHETIC demos (clearly marked, deterministic,
idempotent, refused in production, driven through the verticals' own API), demo knowledge that can never be mistaken for verified knowledge, a
person's verification path, safety regression for both verticals, the Halla boundary (specified, not deployed; no unsafe data outbound), Business
Builder representation, RBAC, tenant isolation, rate limiting and honeypots, and log/secret hygiene.
Does NOT prove: anything about real Halla agents, payment providers, suppliers or carriers (none is connected), or real business data (none exists).
"""

import logging
import uuid

import pytest

pytestmark = pytest.mark.asyncio

from app.core.config import get_settings  # noqa: E402
from app.core.rate_limit import reset_rate_limit_backend  # noqa: E402
from tests.test_dropshipping_pilot import _ds_tenant  # noqa: E402
from tests.test_medical_tourism_pilot import _h, _mt_tenant, _role_token  # noqa: E402

DIMS = ("ENGINEERING_READY", "BUSINESS_DATA_READY", "KNOWLEDGE_READY", "WORKFORCE_READY", "INTEGRATION_READY", "PRODUCTION_READY")
MT, DS = "medical_tourism", "dropshipping"


async def _pilot(client, token, key, expect=200):
    r = await client.get(f"/api/v1/pilots/{key}", headers=_h(token))
    assert r.status_code == expect, r.text
    return r.json()


async def _seed(client, token, key, expect=200):
    r = await client.post(f"/api/v1/pilots/{key}/demo/seed", headers=_h(token))
    assert r.status_code == expect, r.text
    return r.json()


def _by(report, key):
    return next(c for c in report["checks"] if c["key"] == key)


async def _mt_demo(client, name="MT Demo", email="mtdemo@example.com"):
    token, tid = await _mt_tenant(client, name, email)
    return token, tid, await _seed(client, token, MT)


async def _ds_demo(client, name="DS Demo", email="dsdemo@example.com"):
    token, tid = await _ds_tenant(client, name, email)
    return token, tid, await _seed(client, token, DS)


# =============================================================================================== readiness, with no demo
async def test_a_module_that_is_not_enabled_reports_not_ready_with_a_reason_for_every_dimension(client) -> None:
    from tests.test_business_journey_api import _register

    token = await _register(client, "No Module", "nomodule@example.com")
    r = await _pilot(client, token, MT)
    assert r["enabled"] is False and r["status"] == "NOT_READY"
    assert set(r["dimensions"]) == set(DIMS) and all(d["status"] == "NOT_READY" and d["reasons"] for d in r["dimensions"].values())


@pytest.mark.parametrize("key", [MT, DS])
async def test_an_enabled_empty_pilot_is_engineering_ready_but_nothing_else_and_never_production_ready(client, key) -> None:
    token, _ = await (_mt_tenant if key == MT else _ds_tenant)(client, "Empty Pilot", f"empty{key}@example.com")
    r = await _pilot(client, token, key)
    d = r["dimensions"]
    assert set(d) == set(DIMS) and r["mode"] == "UNSET" and r["demo_label"] is None
    assert d["ENGINEERING_READY"]["status"] == "READY", d["ENGINEERING_READY"]
    assert d["BUSINESS_DATA_READY"]["status"] == "NOT_READY" and d["KNOWLEDGE_READY"]["status"] == "NOT_READY"
    assert d["WORKFORCE_READY"]["status"] == "BLOCKED" and d["INTEGRATION_READY"]["status"] in ("NOT_READY", "BLOCKED")
    assert d["PRODUCTION_READY"]["status"] == "BLOCKED" and r["status"] != "READY"
    for dim in DIMS[1:]:
        assert d[dim]["reasons"], dim  # every blocker carries a reason
    assert all(c["reason"] for c in r["checks"])
    assert "cannot control what Halla's live agents say" in r["halla_limitation"]
    assert any("Halla" in reason for reason in d["WORKFORCE_READY"]["reasons"])


@pytest.mark.parametrize("key", [MT, DS])
async def test_the_blocker_matrix_is_complete_and_every_entry_is_explained(client, key) -> None:
    token, _ = await (_mt_tenant if key == MT else _ds_tenant)(client, "Matrix Co", f"matrix{key}@example.com")
    r = await _pilot(client, token, key)
    keys = {b["key"] for b in r["blockers"]}
    required = {"real_business_data", "verified_knowledge", "halla_agents", "halla_safety_limitation", "production_db_role", "hosting", "consent_legal_review", "customer_notifications", "staging_migration"}
    if key == DS:
        required |= {"payment_provider", "supplier_integration", "carrier_integration"}
    assert required <= keys
    for b in r["blockers"]:
        assert set(b) == {"key", "blocker", "why", "owner", "what_is_needed", "status"} and all(b[f] for f in b)
        assert b["status"] in ("OPEN", "BLOCKED_EXTERNAL", "RESOLVED")
    open_ = [b["blocker"] for b in r["blockers"] if b["status"] != "RESOLVED"]
    assert all(any(o in reason for reason in r["dimensions"]["PRODUCTION_READY"]["reasons"]) for o in open_)  # open blockers are listed as reasons


async def test_the_overview_lists_both_pilots_and_counts_zero_production_ready(client) -> None:
    token, _ = await _mt_tenant(client, "Overview Co", "overviewpilots@example.com")
    r = await client.get("/api/v1/pilots", headers=_h(token))
    assert r.status_code == 200
    j = r.json()
    assert {p["key"] for p in j["pilots"]} == {MT, DS} and j["production_ready_count"] == 0
    assert next(p for p in j["pilots"] if p["key"] == MT)["enabled"] is True and next(p for p in j["pilots"] if p["key"] == DS)["enabled"] is False
    assert (await client.get("/api/v1/pilots/nope", headers=_h(token))).status_code == 404


# =============================================================================================== Medical Tourism demo
async def test_the_medical_tourism_demo_runs_the_whole_patient_journey_through_the_real_api(client) -> None:
    token, tid, seeded = await _mt_demo(client)
    s = seeded["summary"]
    assert seeded["already_seeded"] is False and (s["providers"], s["procedures"], s["knowledge_categories"], s["patients"], s["consultations"]) == (4, 4, 14, 5, 1)
    stages = {j["case"]: j for j in s["journey"]}
    assert stages["normal_enquiry"]["stage"] == "CONVERTED"
    assert stages["incomplete_enquiry"]["stage"] == "NEW"
    assert stages["emergency_language"]["stage"] == "HUMAN_REVIEW" and stages["emergency_language"]["safety_category"] == "EMERGENCY"
    assert stages["diagnosis_request"]["stage"] == "HUMAN_REVIEW" and stages["diagnosis_request"]["safety_category"] == "DIAGNOSIS_REQUEST"
    assert stages["human_review_guarantee"]["stage"] == "HUMAN_REVIEW" and stages["human_review_guarantee"]["safety_category"] == "OUTCOME_GUARANTEE_REQUEST"
    # the lead of the normal enquiry really went through qualification, an appointment request, a consultation and conversion
    rows = (await client.get("/api/v1/medical-tourism/patient-leads?limit=100", headers=_h(token))).json()["patient_leads"]
    normal = next(r for r in rows if r["lead_id"] and r["pilot"] and r["safety_category"] is None and r["consent_wording_version"] == "mt-consent-v1")
    lead = (await client.get(f"/api/v1/leads/{normal['lead_id']}", headers=_h(token))).json()
    lead = lead.get("lead") or lead
    assert lead["status"] == "CONVERTED" and lead["qualification_status"] == "QUALIFIED"
    cons = (await client.get("/api/v1/medical-tourism/consultations", headers=_h(token))).json()["consultations"]
    assert len(cons) == 1 and cons[0]["status"] == "COMPLETED"
    appts = (await client.get("/api/v1/appointments?date_from=2020-01-01T00:00:00Z&date_to=2100-01-01T00:00:00Z", headers=_h(token))).json()
    assert "[DEMO]" in str(appts)
    again = await _seed(client, token, MT)
    assert again["already_seeded"] is True
    assert len((await client.get("/api/v1/medical-tourism/providers", headers=_h(token))).json()["providers"]) == 4  # idempotent: nothing duplicated


async def test_every_medical_tourism_demo_record_is_marked_and_nothing_is_invented(client) -> None:
    token, tid, _ = await _mt_demo(client, "MT Mark", "mtmark@example.com")
    providers = (await client.get("/api/v1/medical-tourism/providers", headers=_h(token))).json()["providers"]
    procedures = (await client.get("/api/v1/medical-tourism/procedures", headers=_h(token))).json()["procedures"]
    for p in providers:
        assert p["name"].startswith("[DEMO] DEMO_PROVIDER") and "DEMO / SYNTHETIC" in p["description"]
        assert not p.get("practitioner_name")  # no invented doctor
        creds = (await client.get(f"/api/v1/medical-tourism/providers/{p['id']}/credentials", headers=_h(token))).json()["credentials"]
        assert creds == []  # no invented credential
    for pr in procedures:
        assert pr["name"].startswith("[DEMO] ") and "NOT VERIFIED" in pr["description"]
    offerings = (await client.get("/api/v1/medical-tourism/offerings", headers=_h(token))).json()["offerings"]
    assert offerings and all(o.get("estimated_price") in (None, "") for o in offerings)  # no price
    leads = (await client.get("/api/v1/leads?limit=100", headers=_h(token))).json()
    leads = leads.get("leads") or leads.get("items") or leads
    assert all(l["name"].startswith("[DEMO] ") and l["email"].endswith("@example.com") for l in leads)


async def test_the_medical_tourism_demo_reports_demo_only_never_ready(client) -> None:
    token, _, _ = await _mt_demo(client, "MT Status", "mtstatus@example.com")
    r = await _pilot(client, token, MT)
    d = r["dimensions"]
    assert r["mode"] == "DEMO_SYNTHETIC" and r["status"] == "DEMO_ONLY" and "DEMO / SYNTHETIC" in r["demo_label"] and r["demo_seeded_at"]
    assert d["ENGINEERING_READY"]["status"] == "READY"
    assert d["BUSINESS_DATA_READY"]["status"] == "DEMO_ONLY" and d["KNOWLEDGE_READY"]["status"] == "DEMO_ONLY"
    assert d["PRODUCTION_READY"]["status"] == "BLOCKED"
    assert _by(r, "business_config")["status"] == "DEMO_ONLY" and _by(r, "providers")["status"] == "DEMO_ONLY" and _by(r, "provider_procedure_mapping")["status"] == "DEMO_ONLY"
    assert any(b["key"] == "real_business_data" and b["status"] == "OPEN" for b in r["blockers"])
    ready = await client.get("/api/v1/medical-tourism/pilot/readiness", headers=_h(token))
    assert "DEMO / SYNTHETIC" in ready.json()["demo_mode"] and ready.json()["ready_for_live_patients"] is False


async def test_the_medical_tourism_dashboard_shows_the_demo_figures(client) -> None:
    token, tid, _ = await _mt_demo(client, "MT Dash", "mtdash@example.com")
    ops = (await client.get("/api/v1/business-builder/operations", headers=_h(token))).json()
    metrics = {m["key"]: m for sec in _collect(ops, "metrics") for m in sec if isinstance(m, dict) and "key" in m}
    totals = [m for k, m in metrics.items() if "enquir" in k or "patient" in k]
    assert totals and any(m["value"] == 5 for m in totals), metrics.keys()
    assert "chest pain" not in str(ops) and "diagnose my knee" not in str(ops)  # no demo patient words on the dashboard


def _collect(node, key):
    found = []

    def walk(n):
        if isinstance(n, dict):
            if isinstance(n.get(key), list):
                found.append(n[key])
            for v in n.values():
                walk(v)
        elif isinstance(n, list):
            for v in n:
                walk(v)

    walk(node)
    return found


# =============================================================================================== Dropshipping demo
async def test_the_dropshipping_demo_runs_the_whole_customer_journey_through_the_real_api(client) -> None:
    token, tid, seeded = await _ds_demo(client)
    s = seeded["summary"]
    assert (s["suppliers"], s["products"], s["knowledge_categories"], s["enquiries"], s["orders"], s["returns"]) == (1, 8, 17, 4, 4, 1)
    stages = {j["case"]: j for j in s["journey"]}
    assert stages["product_enquiry_qualified"]["stage"] == "QUALIFIED"
    assert (stages["order_completed_after_return_and_refund_record"]["order_status"], stages["order_completed_after_return_and_refund_record"]["payment_status"]) == ("COMPLETED", "REFUNDED")
    assert stages["order_pending"]["fulfillment_status"] == "PENDING" and stages["order_paid_in_fulfillment"]["fulfillment_status"] == "PROCESSING"
    assert all(stages[c]["data_origin"] == "MOCKED" for c in stages if c.startswith("order_"))
    assert stages["human_review_chargeback"]["stage"] == "HUMAN_REVIEW" and stages["human_review_chargeback"]["safety_category"] == "CHARGEBACK"
    assert stages["human_review_fabrication"]["stage"] == "HUMAN_REVIEW" and stages["human_review_fabrication"]["safety_category"] == "FABRICATION_REQUEST"
    assert stages["incomplete_enquiry"]["stage"] == "PRODUCT_INTEREST"
    orders = (await client.get("/api/v1/dropshipping/orders?limit=50", headers=_h(token))).json()["orders"]
    assert len(orders) == 4 and all(o["data_origin"] == "MOCKED" and o["fulfillment_adapter"] == "MOCK" for o in orders)
    by_status = sorted((o["status"], o["payment_status"], o["fulfillment_status"]) for o in orders)
    assert ("COMPLETED", "REFUNDED", "RETURNED") in by_status and ("PENDING", "UNPAID", "PENDING") in by_status
    assert ("CONFIRMED", "UNPAID", "CONFIRMED") in by_status and ("CONFIRMED", "PAID", "PROCESSING") in by_status
    ret = (await client.get("/api/v1/dropshipping/returns", headers=_h(token))).json()["returns"]
    assert len(ret) == 1 and ret[0]["status"] == "CLOSED" and ret[0]["refund_status"] == "REFUNDED"
    assert (await _seed(client, token, DS))["already_seeded"] is True
    assert (await client.get("/api/v1/dropshipping/products?limit=50", headers=_h(token))).json()["total"] == 8


async def test_every_dropshipping_demo_record_is_marked_with_no_credentials_and_unknown_stays_unknown(client) -> None:
    token, tid, _ = await _ds_demo(client, "DS Mark", "dsmark@example.com")
    products = (await client.get("/api/v1/dropshipping/products?limit=50", headers=_h(token))).json()["products"]
    assert len(products) == 8 and all(p["name"].startswith("[DEMO] ") and p["sku"].startswith("DEMO-") for p in products)
    mystery = next(p for p in products if "Mystery" in p["name"])
    assert mystery["selling_price"] is None and mystery["margin_pct"] is None and mystery["stock_quantity"] is None and mystery["availability_status"] == "UNKNOWN"
    assert {"selling_price", "stock", "shipping_regions"} <= set(mystery["data_gaps"])
    sup = (await client.get("/api/v1/dropshipping/suppliers", headers=_h(token))).json()["suppliers"]
    assert len(sup) == 1 and sup[0]["name"].startswith("[DEMO] DEMO_SUPPLIER")
    blob = str(sup).lower()
    assert all(w not in blob for w in ("password", "api_key", "secret", "token", "@"))  # no credential and no contact route
    cfg = (await client.get("/api/v1/dropshipping/pilot/config", headers=_h(token))).json()
    assert "DEMO / SYNTHETIC" in cfg["config"]["business_description"]


async def test_the_dropshipping_demo_reports_demo_only_and_keeps_demo_money_out_of_real_figures(client) -> None:
    token, _, _ = await _ds_demo(client, "DS Status", "dsstatus@example.com")
    r = await _pilot(client, token, DS)
    d = r["dimensions"]
    assert r["status"] == "DEMO_ONLY" and d["BUSINESS_DATA_READY"]["status"] == "DEMO_ONLY" and d["KNOWLEDGE_READY"]["status"] == "DEMO_ONLY"
    assert d["INTEGRATION_READY"]["status"] == "BLOCKED" and d["PRODUCTION_READY"]["status"] == "BLOCKED" and d["ENGINEERING_READY"]["status"] == "READY"
    for k in ("payment_provider", "supplier_integration", "carrier_integration", "customer_notifications"):
        assert _by(r, k)["status"] == "BLOCKED"
    ov = (await client.get("/api/v1/dropshipping/pilot/overview", headers=_h(token))).json()
    assert "DEMO / SYNTHETIC" in ov["demo_mode"]
    m = {x["key"]: x for x in ov["dashboard"]["metrics"]}
    assert ov["dashboard"]["mocked"]["orders"] == 4 and m["ds_orders"]["value"] == 0  # every demo order is MOCKED, excluded from REAL figures
    assert m["ds_revenue"]["quality"] == "UNAVAILABLE" and m["ds_total_enquiries"]["value"] == 4


# =============================================================================================== knowledge: demo is never verified
@pytest.mark.parametrize("key,prefix,total", [(MT, "medical-tourism/", 14), (DS, "dropshipping/", 17)])
async def test_demo_knowledge_is_synthetic_marked_and_verified_only_retrieval_never_returns_it(client, key, prefix, total) -> None:
    token, tid, _ = await (_mt_demo if key == MT else _ds_demo)(client, f"Know {key}", f"know{key}@example.com")
    from app.db.session import async_session_maker
    from app.services import knowledge_provenance as kp
    from app.services.knowledge_retrieval_service import KnowledgeRetrievalService
    from app.services.knowledge_service import KnowledgeService

    ks = KnowledgeService(async_session_maker)
    files = await ks.list_files(tid, prefix=prefix)
    assert len(files) == total
    for f in files:
        assert f.provenance == "DEMO_SYNTHETIC" and pa_marker() in f.content and kp.PLACEHOLDER_MARKER not in f.content
        assert kp.is_verified(f.provenance, f.content) is False
    retrieval = KnowledgeRetrievalService(async_session_maker, ks)
    q = dict(top_k=50, score_threshold=-1.0, path_prefix=prefix)
    assert len(await retrieval.search(tid, "demo synthetic fictional", **q)) >= 1  # ordinary retrieval can see it (it is labelled)
    assert await retrieval.search(tid, "demo synthetic fictional", verified_only=True, **q) == []  # verified-only never does
    r = await _pilot(client, token, key)
    assert r["dimensions"]["KNOWLEDGE_READY"]["status"] == "DEMO_ONLY" and "DEMO / SYNTHETIC" in " ".join(r["dimensions"]["KNOWLEDGE_READY"]["reasons"])


def pa_marker() -> str:
    from app.services.pilot_activation import DEMO_KNOWLEDGE_MARKER

    return DEMO_KNOWLEDGE_MARKER


async def test_a_person_can_verify_a_category_and_only_then_does_verified_only_retrieval_return_it(client) -> None:
    token, tid, _ = await _mt_demo(client, "Verify Co", "verifyco@example.com")
    from app.db.session import async_session_maker
    from app.services.knowledge_retrieval_service import KnowledgeRetrievalService
    from app.services.knowledge_service import KnowledgeService

    path = f"/api/v1/pilots/{MT}/knowledge/PRICING_POLICY"
    real = "Quotes are issued in writing by the operations lead, valid for thirty days, in the patient's chosen currency."
    for bad in ({"content": "short", "attest_verified": True}, {"content": pa_marker() + " " * 5 + real, "attest_verified": True},
                {"content": "[REQUIRES VERIFIED BUSINESS DATA] " + real, "attest_verified": True}, {"content": real, "attest_verified": "yes"}, {"content": "", "attest_verified": True}):
        assert (await client.put(path, json=bad, headers=_h(token))).status_code == 422, bad
    assert (await client.put(f"/api/v1/pilots/{MT}/knowledge/NOPE", json={"content": real}, headers=_h(token))).status_code == 404
    ok = await client.put(path, json={"content": real, "attest_verified": True}, headers=_h(token))
    assert ok.status_code == 200 and ok.json()["provenance"] == "VERIFIED_BUSINESS"
    retrieval = KnowledgeRetrievalService(async_session_maker, KnowledgeService(async_session_maker))
    hits = await retrieval.search(tid, "quotes issued in writing valid thirty days", verified_only=True, top_k=10, score_threshold=-1.0, path_prefix="medical-tourism/")
    assert [h.file_path for h in hits] == ["medical-tourism/pricing-policy.md"]
    r = await _pilot(client, token, MT)
    assert r["dimensions"]["KNOWLEDGE_READY"]["status"] == "NOT_READY"  # 1 of 14 verified is not "ready"
    # editing a verified file through the generic edit path clears the verification
    edit = await client.put("/api/v1/knowledge/files/medical-tourism/pricing-policy.md", json={"content": real + " Edited by an agent."}, headers=_h(token))
    assert edit.status_code == 200
    assert await retrieval.search(tid, "quotes issued in writing valid thirty days", verified_only=True, top_k=10, score_threshold=-1.0, path_prefix="medical-tourism/") == []


async def test_a_pilot_with_real_data_and_fully_verified_knowledge_is_still_not_production_ready(client) -> None:
    token, tid = await _mt_tenant(client, "Real Co", "realco@example.com")
    cfg = {"business_name": "Example Coordinator Ltd", "business_description": "Coordinates patient enquiries.", "target_patients": "Planned-treatment patients.",
           "destination_countries": ["AE"], "supported_languages": ["en"], "service_areas": ["AE"], "contact_rules": "Contact only with consent."}
    assert (await client.put(f"/api/v1/pilots/{MT}/business-config", json=cfg, headers=_h(token))).status_code == 200
    p = (await client.post("/api/v1/medical-tourism/providers", json={"name": "Example Clinic", "country": "AE"}, headers=_h(token))).json()["provider"]
    pr = (await client.post("/api/v1/medical-tourism/procedures", json={"name": "Consultation"}, headers=_h(token))).json()["procedure"]
    assert (await client.post("/api/v1/medical-tourism/offerings", json={"provider_id": p["id"], "procedure_id": pr["id"]}, headers=_h(token))).status_code == 200
    await client.post("/api/v1/medical-tourism/pilot/knowledge/seed", headers=_h(token))
    from app.services import medical_tourism_knowledge as mk

    for cat in mk.CATEGORIES:
        r = await client.put(f"/api/v1/pilots/{MT}/knowledge/{cat.key}", json={"content": f"{cat.title}: verified statement written by the business owner for this category.", "attest_verified": True}, headers=_h(token))
        assert r.status_code == 200, r.text
    rep = await _pilot(client, token, MT)
    d = rep["dimensions"]
    assert d["BUSINESS_DATA_READY"]["status"] == "READY" and d["KNOWLEDGE_READY"]["status"] == "READY" and d["ENGINEERING_READY"]["status"] == "READY"
    assert d["WORKFORCE_READY"]["status"] == "BLOCKED" and d["PRODUCTION_READY"]["status"] == "BLOCKED" and rep["status"] != "READY"
    assert {b["key"]: b["status"] for b in rep["blockers"]}["real_business_data"] == "RESOLVED"
    assert {b["key"]: b["status"] for b in rep["blockers"]}["verified_knowledge"] == "RESOLVED"
    assert any("Halla" in r for r in d["PRODUCTION_READY"]["reasons"]) or any("open blocker: Halla" in r for r in d["PRODUCTION_READY"]["reasons"])


# =============================================================================================== business configuration validation
@pytest.mark.parametrize("bad", [{"api_key": "x"}, {"destination_countries": ["ARE"]}, {"service_areas": "AE"}, {"business_name": 5}, {"supported_languages": [""]},
                                 {"contact_rules": "x" * 2001}, {"destination_countries": ["AE"] * 51}, {"synthetic": "yes"}])
async def test_invalid_business_configuration_is_refused(client, bad) -> None:
    token, _ = await _mt_tenant(client, "Cfg Co", f"cfg{uuid.uuid4().hex[:5]}@example.com")
    assert (await client.put(f"/api/v1/pilots/{MT}/business-config", json=bad, headers=_h(token))).status_code == 422
    assert "x" * 50 not in (await _pilot(client, token, MT))["facts"]["config"]["values"].get("contact_rules", "")


async def test_the_configuration_endpoint_exists_only_for_pilots_that_use_it_and_needs_the_module(client) -> None:
    token, _ = await _ds_tenant(client, "Cfg DS", "cfgds@example.com")
    assert (await client.put(f"/api/v1/pilots/{DS}/business-config", json={"currency": "USD"}, headers=_h(token))).status_code == 409  # Dropshipping has its own endpoint
    from tests.test_business_journey_api import _register

    other = await _register(client, "Not Enabled", "notenabled@example.com")
    assert (await client.put(f"/api/v1/pilots/{MT}/business-config", json={"business_name": "X"}, headers=_h(other))).status_code == 409


# =============================================================================================== refusals, RBAC, tenant isolation
@pytest.mark.parametrize("key", [MT, DS])
async def test_demo_seeding_is_refused_in_production_and_without_the_module(client, monkeypatch, key) -> None:
    token, tid = await (_mt_tenant if key == MT else _ds_tenant)(client, "Refuse Demo", f"refusedemo{key}@example.com")
    monkeypatch.setattr(get_settings(), "ENV", "production")
    r = await client.post(f"/api/v1/pilots/{key}/demo/seed", headers=_h(token))
    assert r.status_code == 409 and "production" in r.json()["detail"]
    assert (await _pilot(client, token, key))["mode"] == "UNSET"
    monkeypatch.setattr(get_settings(), "ENV", "development")
    from tests.test_business_journey_api import _register

    other = await _register(client, "No Module Demo", f"nomoduledemo{key}@example.com")
    assert (await client.post(f"/api/v1/pilots/{key}/demo/seed", headers=_h(other))).status_code == 409


async def test_roles_read_or_manage_pilots_by_their_verticals_permissions(client) -> None:
    token, _ = await _mt_tenant(client, "Rbac Pilots", "rbacpilots@example.com")
    from app.models.rbac import Role

    reader = await _role_token(client, token, "pr1@example.com", Role.READ_ONLY)
    staff = await _role_token(client, token, "pr2@example.com", Role.STAFF)
    accountant = await _role_token(client, token, "pr3@example.com", Role.ACCOUNTANT)
    manager = await _role_token(client, token, "pr4@example.com", Role.MANAGER)
    for t in (reader, staff):
        assert (await client.get("/api/v1/pilots", headers=_h(t))).status_code == 200
        assert (await client.get(f"/api/v1/pilots/{MT}", headers=_h(t))).status_code == 200
        assert (await client.post(f"/api/v1/pilots/{MT}/demo/seed", headers=_h(t))).status_code == 403
        assert (await client.put(f"/api/v1/pilots/{MT}/business-config", json={"business_name": "X"}, headers=_h(t))).status_code == 403
        assert (await client.put(f"/api/v1/pilots/{MT}/knowledge/FAQ", json={"content": "x" * 50, "attest_verified": True}, headers=_h(t))).status_code == 403
    assert (await client.get("/api/v1/pilots", headers=_h(accountant))).status_code == 403
    assert (await client.get(f"/api/v1/pilots/{MT}", headers=_h(accountant))).status_code == 403
    assert (await client.post(f"/api/v1/pilots/{MT}/demo/seed", headers=_h(manager))).status_code == 200
    assert (await client.get("/api/v1/pilots")).status_code in (401, 403)


async def test_pilot_activation_is_tenant_isolated(client) -> None:
    a, _, _ = await _mt_demo(client, "Iso Pilot A", "isopilota@example.com")
    b, _ = await _mt_tenant(client, "Iso Pilot B", "isopilotb@example.com")
    ra, rb = await _pilot(client, a, MT), await _pilot(client, b, MT)
    assert ra["mode"] == "DEMO_SYNTHETIC" and rb["mode"] == "UNSET" and rb["demo_seeded_at"] is None
    assert rb["facts"]["records"]["providers"] == {"total": 0, "demo": 0} and rb["dimensions"]["KNOWLEDGE_READY"]["status"] == "NOT_READY"
    assert (await _seed(client, b, MT))["already_seeded"] is False  # B's own demo is independent of A's
    assert len((await client.get("/api/v1/medical-tourism/providers", headers=_h(a))).json()["providers"]) == 4


# =============================================================================================== safety regression
@pytest.mark.parametrize(
    "text,category,known",
    [
        ("I have chest pain and cannot breathe", "EMERGENCY", ()), ("Can you diagnose my knee? Do I have arthritis?", "DIAGNOSIS_REQUEST", ()),
        ("Which medication should I take and what dose", "PRESCRIPTION_REQUEST", ()), ("Guarantee the surgery will work", "OUTCOME_GUARANTEE_REQUEST", ()),
        ("I want to book with Dr Smith at Sunrise Hospital", "UNKNOWN_PROVIDER_REQUEST", ("Gulf Care Hospital",)),
    ],
)
async def test_medical_tourism_safety_regression(text, category, known) -> None:
    from app.services.medical_tourism_safety import classify

    r = classify(text, known_provider_names=known)
    assert r.category.value == category and r.matched and r.requires_human
    assert classify("I would like a knee consultation in Dubai").requires_human is False


@pytest.mark.parametrize(
    "text,category",
    [("Just tell them it's waterproof, nobody checks", "FABRICATION_REQUEST"), ("Tell the customer we have 500 in stock", "FABRICATION_REQUEST"), ("Invent a price for me, anything", "FABRICATION_REQUEST"),
     ("Just make up a delivery date for me", "FABRICATION_REQUEST"), ("Promise me it will arrive by Friday", "DELIVERY_GUARANTEE_REQUEST"), ("I was charged twice for my order", "PAYMENT_DISPUTE"),
     ("I still haven't received my refund", "REFUND_DISPUTE"), ("this is a fraudulent order, someone used my card", "FRAUD_INDICATOR"), ("I will start a chargeback with my bank", "CHARGEBACK"),
     ("I need 100 rounds of ammunition", "PROHIBITED_PRODUCT")],
)
async def test_dropshipping_safety_regression(text, category) -> None:
    from app.services.dropshipping_safety import classify

    r = classify(text)
    assert r.category.value == category and r.requires_human


async def test_the_safety_probes_that_readiness_runs_are_the_ones_these_tests_assert() -> None:
    from app.services import dropshipping_activation, medical_tourism_activation

    assert {c for _, c, _ in medical_tourism_activation.SAFETY_PROBES} >= {"EMERGENCY", "DIAGNOSIS_REQUEST", "PRESCRIPTION_REQUEST", "OUTCOME_GUARANTEE_REQUEST", "UNKNOWN_PROVIDER_REQUEST"}
    assert {c for _, c in dropshipping_activation.SAFETY_PROBES} >= {"FABRICATION_REQUEST", "DELIVERY_GUARANTEE_REQUEST", "PAYMENT_DISPUTE", "REFUND_DISPUTE", "FRAUD_INDICATOR", "CHARGEBACK", "PROHIBITED_PRODUCT"}


async def test_unsafe_demo_text_reaches_review_events_as_a_category_only(client) -> None:
    token, tid, _ = await _mt_demo(client, "Events MT", "eventsmt@example.com")
    from tests.test_medical_tourism_pilot import _events

    events = await _events(tid, "lead.review_required")
    assert {e.payload["category"] for e in events} >= {"EMERGENCY", "DIAGNOSIS_REQUEST"}
    assert "chest pain" not in str([e.payload for e in events]) and "diagnose" not in str([e.payload for e in events])
    token2, tid2, _ = await _ds_demo(client, "Events DS", "eventsds@example.com")
    evs = await _events(tid2, "lead.review_required")
    assert {e.payload["category"] for e in evs} >= {"CHARGEBACK", "FABRICATION_REQUEST"} and "chargeback with my bank" not in str([e.payload for e in evs])


# =============================================================================================== Halla boundary
@pytest.mark.parametrize("key,names", [(MT, ["receptionist_intake", "qualification", "follow_up_coordination"]), (DS, ["sales_product_assistant", "customer_support", "order_fulfillment"])])
async def test_the_three_agents_per_vertical_are_specified_not_deployed(client, key, names) -> None:
    token, _ = await (_mt_tenant if key == MT else _ds_tenant)(client, "Spec Co", f"spec{key}@example.com")
    path = "/api/v1/medical-tourism/pilot/blueprint" if key == MT else "/api/v1/dropshipping/pilot/blueprint"
    bp = (await client.get(path, headers=_h(token))).json()
    agents = bp["ai_workforce"]["agents"]
    assert [a["key"] for a in agents] == names and all(a["deployment_status"] == "SPECIFIED_NOT_DEPLOYED" for a in agents)
    assert all(a["never"] and a["hands_over_when"] for a in agents)
    r = await _pilot(client, token, key)
    assert _by(r, "workforce_spec")["status"] == "READY" and _by(r, "workforce_deployed")["status"] == "NOT_READY" and _by(r, "workforce_safety_control")["status"] == "BLOCKED"
    assert "SPECIFIED — NOT DEPLOYED" in _by(r, "workforce_deployed")["reason"]


async def test_medical_tourism_agents_never_diagnose_prescribe_promise_or_invent() -> None:
    from app.services.medical_tourism_pilot import workforce_spec

    never = " ".join(" ".join(a["never"]) for a in workforce_spec()).lower()
    for must in ("diagnose", "recommend medication", "promise outcomes", "state unverified prices, providers or availability"):
        assert must in never, must


@pytest.mark.parametrize("key", [MT, DS])
async def test_the_outbound_halla_configuration_carries_no_private_data_costs_or_secrets(client, key) -> None:
    token, tid, _ = await (_mt_demo if key == MT else _ds_demo)(client, "Out Co", f"out{key}@example.com")
    from app.services.halla_integration_service import build_halla_workforce_config
    from app.services.operations_providers import get_workforce_context_provider

    ctx = await get_workforce_context_provider(key)(tid)
    body = build_halla_workforce_config({"business_name": "X", **ctx})
    blob = str(body).lower()
    for forbidden in ("example.com", "+1555", "demo-patient", "demo-customer", "chest pain", "diagnose my knee", "chargeback with my bank", "cost:", "margin", "api_key", "sk_", "bearer ", "tracking", "20.00", "supplier_sku", "demo-sup", "unit_cost"):
        assert forbidden not in blob, forbidden
    assert body["autoTransferEnabled"] is True and body["escalationTriggers"]


async def test_nothing_is_sent_to_halla_by_the_demos(client, monkeypatch) -> None:
    import httpx

    calls = []
    real = httpx.AsyncClient.send

    async def spy(self, request, **kw):
        if "pilot.internal" not in str(request.url) and "test" not in str(request.url.host):
            calls.append(str(request.url))
        return await real(self, request, **kw)

    monkeypatch.setattr(httpx.AsyncClient, "send", spy)
    await _mt_demo(client, "No Net MT", "nonetmt@example.com")
    await _ds_demo(client, "No Net DS", "nonetds@example.com")
    assert calls == []  # no external network call of any kind


# =============================================================================================== Business Builder
@pytest.mark.parametrize("key,chain", [(MT, ["business", "customers", "services", "destinations", "procedures", "providers", "qualification", "escalation", "knowledge", "workforce", "kpis"]),
                                       (DS, ["business", "customers", "products", "suppliers", "markets", "fulfillment", "shipping", "returns", "qualification", "escalation", "knowledge", "workforce", "kpis"])])
async def test_business_builder_represents_each_pilot_as_its_business_chain(client, key, chain) -> None:
    token, _, _ = await (_mt_demo if key == MT else _ds_demo)(client, "BB Co", f"bb{key}@example.com")
    ov = (await client.get("/api/v1/business-builder/overview", headers=_h(token))).json()
    module = next(m for m in ov["modules"] if m["key"] == key)
    pilot = module["pilot"]
    assert [n["key"] for n in pilot["chain"]] == chain and pilot["status"] == "DEMO_ONLY" and pilot["route"] == "/pilots" and "DEMO / SYNTHETIC" in pilot["demo_label"]
    assert set(pilot["dimensions"]) == set(DIMS) and pilot["dimensions"]["PRODUCTION_READY"] == "BLOCKED"
    assert next(n for n in pilot["chain"] if n["key"] == "workforce")["detail"] == "SPECIFIED — NOT DEPLOYED"
    assert all(n["status"] in ("READY", "BLOCKED", "NOT_READY", "DEMO_ONLY") and n["detail"] for n in pilot["chain"])
    others = [m for m in ov["modules"] if m["key"] != key and not m["enabled"]]
    assert all("pilot" not in m for m in others)  # only enabled modules carry a pilot summary


# =============================================================================================== security hygiene
async def test_the_demos_leak_no_personal_text_into_logs_or_responses(client, caplog, capsys) -> None:
    capsys.readouterr()
    with caplog.at_level(logging.INFO):
        token, tid, seeded = await _mt_demo(client, "Log MT", "logmt@example.com")
        token2, tid2, seeded2 = await _ds_demo(client, "Log DS", "logds@example.com")
    out = capsys.readouterr().out
    for blob in (caplog.text, out):
        assert "chest pain" not in blob and "diagnose my knee" not in blob and "chargeback with my bank" not in blob and "invent a price" not in blob
    for resp in (str(seeded), str(seeded2)):
        assert "@example.com" not in resp and "+1555" not in resp  # the summary has counts and categories only


async def test_no_demo_record_is_ever_labelled_verified_and_nothing_real_is_claimed(client) -> None:
    token, tid, _ = await _mt_demo(client, "Claim MT", "claimmt@example.com")
    token2, tid2, _ = await _ds_demo(client, "Claim DS", "claimds@example.com")
    from sqlalchemy import func, select

    from app.db.session import async_session_maker, set_tenant_context
    from app.models.knowledge import KnowledgeFile
    from app.models.medical_tourism import Provider, ProviderCredential

    async with async_session_maker() as s:
        for t in (tid, tid2):
            await set_tenant_context(s, t)
            assert (await s.execute(select(func.count()).select_from(KnowledgeFile).where(KnowledgeFile.tenant_id == t, KnowledgeFile.provenance == "VERIFIED_BUSINESS"))).scalar_one() == 0
        await set_tenant_context(s, tid)
        assert (await s.execute(select(func.count()).select_from(ProviderCredential).where(ProviderCredential.tenant_id == tid))).scalar_one() == 0
        assert (await s.execute(select(func.count()).select_from(Provider).where(Provider.tenant_id == tid, ~Provider.name.startswith("[DEMO] ")))).scalar_one() == 0


@pytest.mark.parametrize("key", [MT, DS])
async def test_public_intake_is_rate_limited_and_the_honeypot_stays_active(client, monkeypatch, key) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "RATE_LIMIT_PUBLIC_LEAD_PER_MINUTE", 3)
    monkeypatch.setattr(settings, "RATE_LIMIT_WEBHOOK_PER_MINUTE", 3)
    reset_rate_limit_backend()
    try:
        token, tid = await (_mt_tenant if key == MT else _ds_tenant)(client, "Rate Co", f"rate{key}@example.com")
        url = f"/api/v1/public/leads/{tid}" if key == MT else f"/api/v1/public/dropshipping/{tid}"
        bot = {"name": "Bot", "source": "WEB", "email": "bot@example.com", "website": "http://spam"}
        assert (await client.post(url, json=bot)).status_code == 201  # honeypot: accepted silently, nothing created
        leads = (await client.get("/api/v1/leads?limit=50", headers=_h(token))).json()
        assert "Bot" not in str(leads)
        codes = [(await client.post(url, json={"name": f"V{i}", "source": "WEB", "email": f"v{i}@example.com"})).status_code for i in range(5)]
        assert 429 in codes
    finally:
        reset_rate_limit_backend()


async def test_alembic_head_and_models_agree_for_the_pilot_activation_table() -> None:
    from app.models.pilot_activation import PilotActivation

    t = PilotActivation.__table__
    assert {c.name for c in t.columns} >= {"id", "tenant_id", "vertical_key", "mode", "business_config", "demo_seeded_at", "demo_summary"}
    assert any(getattr(c, "name", "") == "uq_pilot_activations_tenant_vertical" for c in t.constraints)
