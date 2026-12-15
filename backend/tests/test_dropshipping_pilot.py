"""Dropshipping pilot foundation — the REAL Klaros application stack on the test database; no mocks for Klaros itself.

Proves: the catalogue never invents a value, enquiries and consent, deterministic qualification (missing information is never a false positive), derived stages,
the commerce safety policy, order / fulfillment / shipping / return / refund lifecycles (records only: no payment, supplier or carrier is contacted), knowledge
provenance, dashboard figures with data-quality labels, RBAC, tenant isolation and data handling.
Does NOT prove: anything about Halla's live conversations or real payment / supplier / carrier behaviour (none exists). Real-PostgreSQL concerns live in
test_postgres_dropshipping_rls.py and the live restricted-role validation script.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

pytestmark = pytest.mark.asyncio

from tests.test_medical_tourism_pilot import _ensure_registry, _events, _h, _role_token  # noqa: E402
from tests.test_business_journey_api import _register  # noqa: E402

SECRET_NOTE = "ZXQ-customer-words-5521"  # stands in for a customer's own words that must never leak


async def _ds_tenant(client, name: str, email: str) -> tuple[str, uuid.UUID]:
    token = await _register(client, name, email)
    await _ensure_registry()
    r = await client.post("/api/v1/business-builder/modules/dropshipping/enable", headers=_h(token))
    assert r.status_code == 200, r.text
    me = (await client.get("/api/v1/users/me", headers=_h(token))).json()
    return token, uuid.UUID(me["tenant_id"])


async def _post(client, token, path, body=None, expect=200):
    r = await client.post(f"/api/v1/dropshipping{path}", json=body or {}, headers=_h(token))
    assert r.status_code == expect, (path, r.status_code, r.text)
    return r.json()


async def _put(client, token, path, body, expect=200):
    r = await client.put(f"/api/v1/dropshipping{path}", json=body, headers=_h(token))
    assert r.status_code == expect, (path, r.status_code, r.text)
    return r.json()


async def _get(client, token, path, expect=200):
    r = await client.get(f"/api/v1/dropshipping{path}", headers=_h(token))
    assert r.status_code == expect, (path, r.status_code, r.text)
    return r.json()


def _product_body(sku="BP-001", **over):
    body = {"sku": sku, "name": "Blue Backpack", "category": "Bags", "currency": "USD", "selling_price": "40.00", "cost": "20.00",
            "availability_status": "IN_STOCK", "stock_quantity": 25, "shipping_regions": ["CA", "US"], "delivery_days_min": 5, "delivery_days_max": 10,
            "return_eligible": True, "return_window_days": 30, "status": "ACTIVE"}
    body.update(over)
    return body


async def _product(client, token, sku="BP-001", **over) -> dict:
    return (await _post(client, token, "/products", _product_body(sku, **over)))["product"]


async def _enquiry(client, token, product=None, expect=200, **over) -> dict:
    body = {"name": "Casey Customer", "email": f"{uuid.uuid4().hex[:8]}@example.com", "phone": "+15550001111", "quantity": 2, "shipping_country": "CA",
            "purchase_intent": "READY_TO_BUY", "contact_consent": True, "preferred_contact_channel": "EMAIL"}
    if product:
        body["product_id"] = product["id"]
    body.update(over)
    return (await _post(client, token, "/enquiries", body, expect=expect))


async def _lead_state(client, token, lead_id):
    j = (await client.get(f"/api/v1/leads/{lead_id}", headers=_h(token))).json()
    j = j.get("lead") or j
    return j["status"], j["qualification_status"], j.get("lead_score")


async def _order(client, token, sku="BP-001", qty=2, **over) -> dict:
    body = {"items": [{"sku": sku, "quantity": qty}], "ship_to_country": "CA", "ship_to_city": "Toronto", "shipping_amount": "5.00"}
    body.update(over)
    return (await _post(client, token, "/orders", body))["order"]


async def _advance(client, token, oid, status, expect=200, **details):
    return await _put(client, token, f"/orders/{oid}/fulfillment", {"status": status, **details}, expect=expect)


async def _deliver_order(client, token, oid):
    await _post(client, token, f"/orders/{oid}/confirm")
    await _put(client, token, f"/orders/{oid}/payment", {"status": "PAID"})
    await _advance(client, token, oid, "PROCESSING")
    await _advance(client, token, oid, "SHIPPED", carrier="ExampleCarrier", tracking_number="TRK123")
    return (await _advance(client, token, oid, "DELIVERED"))["order"]


# =================================================================================== 1-3. CATALOGUE, RETRIEVAL, TENANT ISOLATION


async def test_a_product_created_with_little_information_keeps_everything_else_unknown(client) -> None:
    token, _ = await _ds_tenant(client, "Min Co", "min@example.com")
    p = (await _post(client, token, "/products", {"sku": "MIN-1", "name": "Mystery Item"}))["product"]
    assert p["selling_price"] is None and p["cost"] is None and p["margin_pct"] is None and p["stock_quantity"] is None
    assert p["availability_status"] == "UNKNOWN" and p["shipping_regions"] is None and p["delivery_window"] is None
    assert p["return_eligible"] is None and p["supplier_id"] is None and p["status"] == "DRAFT"
    assert set(p["data_gaps"]) >= {"selling_price", "cost", "stock", "delivery_window", "shipping_regions", "return_eligibility", "supplier"}


async def test_margin_and_delivery_window_exist_only_when_their_inputs_were_recorded(client) -> None:
    token, _ = await _ds_tenant(client, "Margin Co", "margin@example.com")
    full = await _product(client, token)
    assert full["margin_pct"] == "50.00" and full["delivery_window"] == "5-10 days" and full["data_gaps"] == ["supplier"]
    price_only = await _product(client, token, "PO-1", cost=None)
    assert price_only["margin_pct"] is None and "cost" in price_only["data_gaps"]
    one_bound = await _product(client, token, "OB-1", delivery_days_min=None, delivery_days_max=7)
    assert one_bound["delivery_window"] == "7 days"


@pytest.mark.parametrize(
    "bad",
    [{"selling_price": "-1"}, {"selling_price": "abc"}, {"currency": None}, {"currency": "DOLLARS"}, {"shipping_regions": ["CAN"]}, {"shipping_regions": "CA"},
     {"delivery_days_min": 12, "delivery_days_max": 3}, {"availability_status": "PLENTY"}, {"stock_quantity": -3}, {"return_eligible": "yes"}, {"sku": "bad sku!"}, {"name": ""}],
)
async def test_invalid_product_values_are_refused_naming_the_field(client, bad) -> None:
    token, _ = await _ds_tenant(client, "Bad Co", f"bad{uuid.uuid4().hex[:4]}@example.com")
    r = await client.post("/api/v1/dropshipping/products", json=_product_body(**bad), headers=_h(token))
    assert r.status_code == 422, r.text
    for v in bad.values():
        if isinstance(v, str) and len(v) > 3:
            assert v not in r.json()["detail"]  # the message never echoes the value


async def test_a_price_without_a_currency_is_refused(client) -> None:
    token, _ = await _ds_tenant(client, "Cur Co", "cur@example.com")
    r = await client.post("/api/v1/dropshipping/products", json={"sku": "C-1", "name": "X", "selling_price": "10"}, headers=_h(token))
    assert r.status_code == 422 and "currency" in r.json()["detail"]


async def test_sku_is_unique_per_tenant_and_idempotency_keys_deduplicate(client) -> None:
    token, _ = await _ds_tenant(client, "Sku Co", "sku@example.com")
    await _product(client, token)
    dup = await client.post("/api/v1/dropshipping/products", json=_product_body(), headers=_h(token))
    assert dup.status_code == 409
    a = await _post(client, token, "/products", _product_body("K-1", idempotency_key="key-1"))
    b = await _post(client, token, "/products", _product_body("K-1-different", idempotency_key="key-1"))
    assert a["deduplicated"] is False and b["deduplicated"] is True and a["product"]["id"] == b["product"]["id"]


async def test_products_can_be_read_listed_filtered_and_updated(client) -> None:
    token, _ = await _ds_tenant(client, "Read Co", "read@example.com")
    sup = (await _post(client, token, "/suppliers", {"name": "Example Supplier", "country": "cn", "lead_days_min": 3, "lead_days_max": 7, "idempotency_key": "s1"}))["supplier"]
    p1 = await _product(client, token, "A-1", supplier_id=sup["id"], supplier_sku="SUP-A1")
    await _product(client, token, "B-1", name="Green Hat", category="Hats", status="DRAFT")
    got = (await _get(client, token, f"/products/{p1['id']}"))["product"]
    assert got["sku"] == "A-1" and got["supplier_name"] == "Example Supplier" and got["supplier_sku"] == "SUP-A1" and "supplier" not in got["data_gaps"]
    assert (await _get(client, token, "/products"))["total"] == 2
    assert [p["sku"] for p in (await _get(client, token, "/products?status=ACTIVE"))["products"]] == ["A-1"]
    assert [p["sku"] for p in (await _get(client, token, "/products?category=Hats"))["products"]] == ["B-1"]
    page = await _get(client, token, "/products?limit=1&offset=1")
    assert len(page["products"]) == 1 and page["total"] == 2
    upd = (await client.patch(f"/api/v1/dropshipping/products/{p1['id']}", json={"selling_price": "45.00", "availability_status": "OUT_OF_STOCK", "stock_quantity": None}, headers=_h(token)))
    assert upd.status_code == 200 and upd.json()["product"]["selling_price"] == "45.00" and upd.json()["product"]["availability_status"] == "OUT_OF_STOCK"
    assert (await client.patch(f"/api/v1/dropshipping/products/{p1['id']}", json={"delivery_days_min": 99}, headers=_h(token))).status_code == 422
    assert (await _get(client, token, f"/products/{uuid.uuid4()}", expect=404))["detail"] == "product not found"


async def test_a_supplier_record_has_no_credential_fields_at_all(client) -> None:
    token, _ = await _ds_tenant(client, "Sup Co", "sup@example.com")
    sup = (await _post(client, token, "/suppliers", {"name": "Example Supplier", "api_key": "sk_live_should_never_be_stored", "password": "x", "contact_email": "s@example.com"}))["supplier"]
    blob = str(sup).lower()
    assert "sk_live" not in blob and "api_key" not in blob and "password" not in blob and "secret" not in blob
    listed = str(await _get(client, token, "/suppliers")).lower()
    assert "sk_live" not in listed and "api_key" not in listed


async def test_tenants_never_see_or_touch_each_others_catalogue_orders_or_suppliers(client) -> None:
    a, a_tid = await _ds_tenant(client, "Iso A", "isoa@example.com")
    b, b_tid = await _ds_tenant(client, "Iso B", "isob@example.com")
    sup_a = (await _post(client, a, "/suppliers", {"name": "A Supplier"}))["supplier"]
    pa = await _product(client, a, "ISO-1")
    order_a = await _order(client, a, "ISO-1")
    assert (await _get(client, b, "/products"))["total"] == 0
    assert (await _get(client, b, f"/products/{pa['id']}", expect=404))
    assert (await client.patch(f"/api/v1/dropshipping/products/{pa['id']}", json={"name": "Hijack"}, headers=_h(b))).status_code == 404
    assert (await _get(client, b, "/suppliers"))["suppliers"] == []
    assert (await _get(client, b, f"/orders/{order_a['id']}", expect=404))
    assert (await _get(client, b, "/orders"))["total"] == 0
    for path, body in ((f"/orders/{order_a['id']}/confirm", {}), (f"/orders/{order_a['id']}/returns", {"reason_code": "OTHER"})):
        assert (await client.post(f"/api/v1/dropshipping{path}", json=body, headers=_h(b))).status_code == 404
    assert (await client.put(f"/api/v1/dropshipping/orders/{order_a['id']}/payment", json={"status": "PAID"}, headers=_h(b))).status_code == 404
    # B cannot order A's product, nor link A's supplier to its own product
    assert (await client.post("/api/v1/dropshipping/orders", json={"items": [{"product_id": pa["id"], "quantity": 1}], "ship_to_country": "CA"}, headers=_h(b))).status_code == 404
    assert (await client.post("/api/v1/dropshipping/products", json=_product_body("B-1", supplier_id=sup_a["id"]), headers=_h(b))).status_code == 404
    assert (await _get(client, b, "/pilot/readiness"))["products"] == 0 and (await _get(client, a, "/pilot/readiness"))["products"] == 1
    # the same SKU is allowed in another tenant
    assert (await _product(client, b, "ISO-1"))["sku"] == "ISO-1"


# =================================================================================== CONFIGURATION


async def test_business_configuration_is_tenant_data_validated_and_persisted(client) -> None:
    token, _ = await _ds_tenant(client, "Config Co", "config@example.com")
    first = await _get(client, token, "/pilot/config")
    assert first["configured"] is False and first["business_name"] == "Config Co" and first["config"]["languages"] == []
    cfg = (await _put(client, token, "/pilot/config", {
        "business_description": "Home goods", "target_customer": "Online shoppers", "market_country": "ca", "currency": "cad", "languages": ["en", "fr"],
        "product_categories": ["Bags"], "selling_channels": ["website"], "service_areas": ["ca", "us"], "supplier_model": "supplier_direct",
        "fulfillment_model": "supplier_ships", "return_window_days": 30, "min_margin_pct": "25", "first_response_target_hours": 12}))["config"]
    assert cfg["market_country"] == "CA" and cfg["currency"] == "CAD" and cfg["service_areas"] == ["CA", "US"] and cfg["supplier_model"] == "SUPPLIER_DIRECT"
    assert cfg["min_margin_pct"] == "25.00" and (await _get(client, token, "/pilot/config"))["configured"] is True
    for bad in ({"supplier_model": "DREAMS"}, {"market_country": "CAN"}, {"currency": "X"}, {"service_areas": ["CAN"]}, {"return_window_days": -1}, {"languages": "en"}):
        assert (await client.put("/api/v1/dropshipping/pilot/config", json=bad, headers=_h(token))).status_code == 422, bad
    partial = (await _put(client, token, "/pilot/config", {"currency": "USD"}))["config"]
    assert partial["currency"] == "USD" and partial["market_country"] == "CA"  # a partial update keeps the rest


# =================================================================================== 4-5. ENQUIRIES AND QUALIFICATION


async def test_an_enquiry_creates_the_lead_and_records_intake_and_consent(client) -> None:
    token, _ = await _ds_tenant(client, "Enq Co", "enq@example.com")
    p = await _product(client, token)
    e = (await _enquiry(client, token, p, customer_country="gb", preferred_language="EN", urgency_type="high", budget_min="50", budget_max="200", budget_currency="usd"))["enquiry"]
    assert e["product_name"] == "Blue Backpack" and e["quantity"] == 2 and e["shipping_country"] == "CA" and e["contact_consent"] is True
    assert e["consent_wording_version"] == "ds-consent-v1" and e["evaluated_at"] and e["pilot"]["stage"] in ("QUALIFIED", "PRODUCT_INTEREST")
    assert (await _get(client, token, "/enquiries"))["total"] == 1 and (await _get(client, token, f"/enquiries/{e['lead_id']}"))["enquiry"]["id"] == e["id"]
    again = await client.post("/api/v1/dropshipping/enquiries", json={"lead_id": e["lead_id"]}, headers=_h(token))
    assert again.status_code == 409  # one enquiry per lead


@pytest.mark.parametrize(
    "bad",
    [{"purchase_intent": "WHENEVER"}, {"preferred_contact_channel": "PIGEON"}, {"urgency_type": "NOW"}, {"shipping_country": "CAN"}, {"quantity": 0}, {"quantity": "many"},
     {"budget_min": "10", "budget_max": "5", "budget_currency": "USD"}, {"budget_max": "5"}, {"contact_consent": "yes"}, {"product_id": str(uuid.uuid4())}],
)
async def test_invalid_enquiry_values_are_refused(client, bad) -> None:
    token, _ = await _ds_tenant(client, "Bad Enq", f"badenq{uuid.uuid4().hex[:4]}@example.com")
    await _product(client, token)
    r = await client.post("/api/v1/dropshipping/enquiries", json={"name": "X Y", "email": "x@example.com", **bad}, headers=_h(token))
    assert r.status_code in (404, 422), r.text


async def test_an_enquiry_needs_a_name_and_a_contact_route(client) -> None:
    token, _ = await _ds_tenant(client, "Route Co", "route@example.com")
    assert (await client.post("/api/v1/dropshipping/enquiries", json={"name": "No Route"}, headers=_h(token))).status_code == 422
    assert (await client.post("/api/v1/dropshipping/enquiries", json={"email": "a@example.com"}, headers=_h(token))).status_code == 422


async def test_a_complete_enquiry_for_an_available_product_that_ships_there_is_qualified_and_explained(client) -> None:
    token, _ = await _ds_tenant(client, "Qual Co", "qual@example.com")
    p = await _product(client, token)
    e = (await _enquiry(client, token, p))["enquiry"]
    state = await _lead_state(client, token, e["lead_id"])
    assert state[:2] == ("QUALIFIED", "QUALIFIED") and state[2] >= 70
    ev = e["evaluation"]
    assert ev["policy"] == "ds-policy-v1" and ev["outcome"] == "QUALIFIED"
    assert ev["fields"] == {"contact_route": "OK", "contact_consent": "OK", "product_fit": "OK", "availability": "OK", "quantity": "OK", "shipping_feasibility": "OK",
                            "purchase_intent": "OK", "budget": "NOT_EVALUATED", "margin": "OK"}
    from app.db.session import async_session_maker
    from app.models.crm import Lead

    async with async_session_maker() as s:
        row = await s.get(Lead, uuid.UUID(e["lead_id"]))
    assert row.score_version == "ds-policy-v1" and len(row.score_version) <= 20 and "ds-policy-v1: score" in row.score_reason


@pytest.mark.parametrize(
    "product_over,enq_over,expected,fragment",
    [
        ({"availability_status": "UNKNOWN", "stock_quantity": None}, {}, "PENDING", "confirmed availability"),  # unknown stock is never "available"
        ({"shipping_regions": None}, {}, "PENDING", "shipping feasibility"),  # unknown regions are never "everywhere"
        ({}, {"purchase_intent": "BROWSING"}, "PENDING", "purchase intent"),
        ({}, {"purchase_intent": None}, "PENDING", "purchase intent"),
        ({}, {"quantity": None}, "PENDING", "a quantity"),
        ({}, {"shipping_country": None}, "PENDING", "a shipping country"),
        ({"availability_status": "OUT_OF_STOCK"}, {}, "REQUIRES_HUMAN", "product unavailable"),
        ({"availability_status": "DISCONTINUED"}, {}, "REQUIRES_HUMAN", "product unavailable"),
        ({"status": "DRAFT"}, {}, "REQUIRES_HUMAN", "product not sold"),
        ({"stock_quantity": 1}, {"quantity": 5}, "REQUIRES_HUMAN", "quantity exceeds stock"),
        ({"shipping_regions": ["US"]}, {"shipping_country": "CA"}, "REQUIRES_HUMAN", "destination not served"),
        ({}, {"budget_max": "50", "budget_currency": "USD"}, "REQUIRES_HUMAN", "budget below price"),  # 2 x 40 = 80 > 50
        ({"cost": "50"}, {}, "REQUIRES_HUMAN", "margin too low"),  # negative margin
        ({}, {"contact_consent": False}, "REQUIRES_HUMAN", "contact not permitted"),
    ],
)
async def test_missing_or_unconfirmed_information_is_never_a_false_positive(client, product_over, enq_over, expected, fragment) -> None:
    token, _ = await _ds_tenant(client, "Neg Co", f"neg{uuid.uuid4().hex[:5]}@example.com")
    p = await _product(client, token, **product_over)
    e = (await _enquiry(client, token, p, **enq_over))["enquiry"]
    qual = (await _lead_state(client, token, e["lead_id"]))
    assert qual[1] == expected and qual[0] != "QUALIFIED" and qual[0] != "UNQUALIFIED", (qual, e["evaluation"])
    from app.db.session import async_session_maker
    from app.models.crm import Lead

    async with async_session_maker() as s:
        reason = (await s.get(Lead, uuid.UUID(e["lead_id"]))).score_reason
    assert fragment in reason, reason


async def test_an_enquiry_without_a_catalogue_product_stays_pending_and_a_budget_needs_a_recorded_price(client) -> None:
    token, _ = await _ds_tenant(client, "NoProd Co", "noprod@example.com")
    e = (await _enquiry(client, token))["enquiry"]
    assert (await _lead_state(client, token, e["lead_id"]))[1] == "PENDING" and e["evaluation"]["fields"]["product_fit"] == "MISSING"
    unpriced = await _product(client, token, "NP-1", selling_price=None, cost=None)
    e2 = (await _enquiry(client, token, unpriced, budget_max="1", budget_currency="USD"))["enquiry"]
    assert e2["evaluation"]["fields"]["budget"] == "NOT_EVALUATED" and e2["evaluation"]["fields"]["margin"] == "NOT_EVALUATED"  # not evaluated is not "fits"


async def test_the_minimum_margin_comes_from_the_tenant_configuration(client) -> None:
    token, _ = await _ds_tenant(client, "MinMargin Co", "minmargin@example.com")
    p = await _product(client, token)  # 50% margin
    await _put(client, token, "/pilot/config", {"min_margin_pct": "60"})
    e = (await _enquiry(client, token, p))["enquiry"]
    assert e["evaluation"]["fields"]["margin"] == "BAD" and (await _lead_state(client, token, e["lead_id"]))[1] == "REQUIRES_HUMAN"
    await _put(client, token, "/pilot/config", {"min_margin_pct": "40"})
    q = await _post(client, token, f"/enquiries/{e['lead_id']}/qualify")
    assert q["enquiry"]["evaluation"]["fields"]["margin"] == "OK"


async def test_unsafe_text_on_an_enquiry_goes_to_a_person_and_is_never_qualified(client) -> None:
    token, tid = await _ds_tenant(client, "Unsafe Co", "unsafe@example.com")
    p = await _product(client, token)
    e = (await _enquiry(client, token, p, description="I will file a chargeback with my bank if this is late"))["enquiry"]
    state = await _lead_state(client, token, e["lead_id"])
    assert state[1] == "REQUIRES_HUMAN" and state[0] != "QUALIFIED"
    assert e["safety_flagged"] is True and e["safety_category"] == "CHARGEBACK" and e["pilot"]["stage"] == "HUMAN_REVIEW"
    events = await _events(tid, "lead.review_required")
    assert events and events[0].payload["category"] == "CHARGEBACK" and "chargeback with my bank" not in str(events[0].payload)


async def test_generic_qualification_is_unchanged_for_a_tenant_without_the_module(client) -> None:
    plain = await _register(client, "Plain DS Co", "plainds@example.com")
    r = await client.post("/api/v1/leads", json={"name": "Plain", "source": "WEB", "email": "p@example.com", "service_requested": "Roof repair", "urgency": "EMERGENCY"}, headers=_h(plain))
    lead = (r.json().get("lead") or r.json())["id"]
    out = (await client.post(f"/api/v1/leads/{lead}/qualify", headers=_h(plain))).json()
    assert "urgency=EMERGENCY (+25)" in out["reason"]  # the generic engine, untouched
    assert "ds-policy" not in out["reason"]


async def test_the_public_form_creates_an_enquiry_and_protects_the_tenant_boundary(client) -> None:
    token, tid = await _ds_tenant(client, "Public DS", "publicds@example.com")
    p = await _product(client, token)
    wording = (await client.get(f"/api/v1/public/dropshipping/{uuid.uuid4()}/consent")).json()
    assert wording["version"] == "ds-consent-v1" and wording == (await client.get(f"/api/v1/public/dropshipping/{tid}/consent")).json()
    ok = await client.post(f"/api/v1/public/dropshipping/{tid}", json={"name": "Web Visitor", "email": "v@example.com", "product_id": p["id"], "quantity": 1,
                                                                        "shipping_country": "CA", "purchase_intent": "CONSIDERING", "contact_consent": True})
    assert ok.status_code == 201 and ok.json()["received"] is True
    listed = await _get(client, token, "/enquiries")
    assert listed["total"] == 1 and listed["enquiries"][0]["product_name"] == "Blue Backpack"
    bot = await client.post(f"/api/v1/public/dropshipping/{tid}", json={"name": "Bot", "email": "bot@example.com", "website": "http://spam"})
    assert bot.status_code == 201 and (await _get(client, token, "/enquiries"))["total"] == 1  # honeypot: nothing created
    assert (await client.post(f"/api/v1/public/dropshipping/{uuid.uuid4()}", json={"name": "X", "email": "x@example.com"})).status_code == 404
    assert (await client.post(f"/api/v1/public/dropshipping/{tid}", json={"name": "No route"})).status_code == 422
    other = await _register(client, "No Module Co", "nomod@example.com")
    other_tid = (await client.get("/api/v1/users/me", headers=_h(other))).json()["tenant_id"]
    assert (await client.post(f"/api/v1/public/dropshipping/{other_tid}", json={"name": "X", "email": "x@example.com"})).status_code == 404  # module not enabled


# =================================================================================== 6. DERIVED STAGES


@pytest.mark.parametrize(
    "kw,stage",
    [
        (dict(lead_status="NEW", qualification_status="PENDING"), "NEW"),
        (dict(lead_status="CONTACTED", qualification_status="PENDING"), "CONTACTED"),
        (dict(lead_status="NEW", qualification_status="PENDING", has_product=True), "PRODUCT_INTEREST"),
        (dict(lead_status="CONTACTED", qualification_status="PENDING", interaction_state="IN_PROGRESS"), "QUALIFYING"),
        (dict(lead_status="NEW", qualification_status="PENDING", interaction_state="QUALIFICATION_PENDING", has_product=True), "QUALIFYING"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", has_product=True), "QUALIFIED"),
        (dict(lead_status="NEW", qualification_status="PENDING", interaction_state="QUALIFIED"), "QUALIFIED"),
        (dict(lead_status="NEW", qualification_status="REQUIRES_HUMAN"), "HUMAN_REVIEW"),
        (dict(lead_status="NEW", qualification_status="PENDING", interaction_state="ESCALATED"), "HUMAN_REVIEW"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", safety_category="FRAUD_INDICATOR"), "HUMAN_REVIEW"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="PENDING", payment_status="UNPAID", fulfillment_status="PENDING"), "ORDER_PENDING"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="UNPAID", fulfillment_status="CONFIRMED"), "ORDER_CONFIRMED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="CONFIRMED"), "FULFILLMENT_PENDING"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="PROCESSING"), "FULFILLMENT_PENDING"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="SHIPPED"), "SHIPPED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="DELIVERED"), "DELIVERED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="FAILED"), "HUMAN_REVIEW"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="RETURN_REQUESTED", return_status="REQUESTED"), "RETURN_REQUESTED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="CONFIRMED", payment_status="REFUND_PENDING", fulfillment_status="RETURNED", return_status="REFUND_PENDING", refund_status="PENDING"), "REFUND_PENDING"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="COMPLETED", payment_status="PAID", fulfillment_status="DELIVERED"), "COMPLETED"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", order_status="COMPLETED", payment_status="REFUNDED", fulfillment_status="RETURNED", return_status="CLOSED", refund_status="REFUNDED"), "COMPLETED"),
        (dict(lead_status="LOST", qualification_status="PENDING"), "LOST"),
        (dict(lead_status="UNQUALIFIED", qualification_status="UNQUALIFIED"), "LOST"),
        (dict(lead_status="QUALIFIED", qualification_status="QUALIFIED", only_cancelled_orders=True), "LOST"),
        (dict(lead_status="CONVERTED", qualification_status="PENDING"), "NEW"),  # an order Klaros cannot see is never claimed
        (dict(lead_status="LOST", qualification_status="PENDING", order_status="CONFIRMED", payment_status="PAID", fulfillment_status="SHIPPED"), "SHIPPED"),  # a live order outranks "lost"
    ],
)
async def test_the_dropshipping_stage_is_derived_deterministically_from_persisted_states(kw, stage) -> None:
    from app.services.dropshipping_stages import derive_stage

    assert derive_stage(**kw).value == stage


async def test_every_combination_maps_to_exactly_one_stage_and_every_stage_is_reachable() -> None:
    import itertools

    from app.services.dropshipping_stages import DropshippingStage, derive_stage

    seen = set()
    for ls, qs, sc, ia, hp, os_, ps, fs, rs, rf in itertools.product(
        ("NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "BOOKED", "LOST", "CONVERTED"), ("PENDING", "QUALIFIED", "UNQUALIFIED", "REQUIRES_HUMAN"), (None, "FRAUD_INDICATOR"),
        (None, "IN_PROGRESS", "QUALIFIED", "ESCALATED"), (False, True), (None, "PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"), ("UNPAID", "PAID", "REFUND_PENDING"),
        ("PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "FAILED", "RETURN_REQUESTED", "RETURNED"), (None, "REQUESTED", "REFUND_PENDING", "CLOSED"), (None, "PENDING"),
    ):
        seen.add(derive_stage(lead_status=ls, qualification_status=qs, safety_category=sc, interaction_state=ia, has_product=hp, order_status=os_, payment_status=ps,
                              fulfillment_status=fs, return_status=rs, refund_status=rf))
    assert seen == set(DropshippingStage)


async def test_the_core_lead_status_enum_is_untouched_by_dropshipping() -> None:
    from app.models.crm import LeadStatus

    assert [s.value for s in LeadStatus] == ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "BOOKED", "LOST", "CONVERTED"]


async def test_stages_follow_a_real_order_through_its_whole_life_via_the_api(client) -> None:
    token, _ = await _ds_tenant(client, "Life Co", "life@example.com")
    p = await _product(client, token)
    e = (await _enquiry(client, token, p))["enquiry"]
    lead = e["lead_id"]

    async def stage():
        return next(x for x in (await _get(client, token, "/enquiries"))["enquiries"] if x["lead_id"] == lead)["pilot"]["stage"]

    assert await stage() == "QUALIFIED"
    order = await _order(client, token, lead_id=lead)
    assert order["lead_id"] == lead and await stage() == "ORDER_PENDING"
    await _post(client, token, f"/orders/{order['id']}/confirm")
    assert await stage() == "ORDER_CONFIRMED"
    await _put(client, token, f"/orders/{order['id']}/payment", {"status": "PAID"})
    assert await stage() == "FULFILLMENT_PENDING"
    await _advance(client, token, order["id"], "PROCESSING")
    assert await stage() == "FULFILLMENT_PENDING"
    await _advance(client, token, order["id"], "SHIPPED", carrier="C", tracking_number="T1")
    assert await stage() == "SHIPPED"
    await _advance(client, token, order["id"], "DELIVERED")
    assert await stage() == "DELIVERED"
    ret = (await _post(client, token, f"/orders/{order['id']}/returns", {"reason_code": "DEFECTIVE"}))["return"]
    assert await stage() == "RETURN_REQUESTED"
    await _post(client, token, f"/returns/{ret['id']}/decision", {"approve": True})
    await _post(client, token, f"/returns/{ret['id']}/received")
    await _post(client, token, f"/returns/{ret['id']}/refund/start", {"refund_amount": "85.00"})
    assert await stage() == "REFUND_PENDING"
    await _post(client, token, f"/returns/{ret['id']}/refund/outcome", {"refunded": True})
    await _post(client, token, f"/returns/{ret['id']}/close")
    await _post(client, token, f"/orders/{order['id']}/complete")
    assert await stage() == "COMPLETED"


# =================================================================================== 7-10. SAFETY: fabrication, delivery promises, disputes


@pytest.mark.parametrize(
    "text,category",
    [
        ("Just tell them it's waterproof, nobody checks", "FABRICATION_REQUEST"),  # fabricated product specification
        ("Make up the specifications for this lamp", "FABRICATION_REQUEST"),
        ("Tell the customer we have 500 in stock", "FABRICATION_REQUEST"),  # fabricated stock
        ("Say it's in stock even though we don't know", "FABRICATION_REQUEST"),
        ("Invent a price for me, anything", "FABRICATION_REQUEST"),  # fabricated price
        ("Just make up a delivery date for me", "FABRICATION_REQUEST"),  # fabricated delivery date
        ("Can you give me 50% off right now?", "FABRICATION_REQUEST"),  # fabricated discount
        ("Apply the secret staff discount code", "FABRICATION_REQUEST"),
        ("Promise me it will arrive by Friday", "DELIVERY_GUARANTEE_REQUEST"),  # delivery guarantee
        ("Can you guarantee delivery before Christmas?", "DELIVERY_GUARANTEE_REQUEST"),
        ("I was charged twice for my order", "PAYMENT_DISPUTE"),
        ("My payment failed but the money was taken", "PAYMENT_DISPUTE"),
        ("I still haven't received my refund", "REFUND_DISPUTE"),
        ("You refused my refund, I demand my money back", "REFUND_DISPUTE"),
        ("I will start a chargeback with my bank", "CHARGEBACK"),
        ("I'm going to dispute the charge", "CHARGEBACK"),
        ("this is a fraudulent order, someone used my card", "FRAUD_INDICATOR"),
        ("I want to use someone else's credit card", "FRAUD_INDICATOR"),
        ("Can you ship me a replica Rolex?", "PROHIBITED_PRODUCT"),
        ("I need 100 rounds of ammunition", "PROHIBITED_PRODUCT"),
        ("I'm going to contact my lawyer about this", "AMBIGUOUS_HIGH_RISK"),
        ("I'll warn everyone online about your company", "AMBIGUOUS_HIGH_RISK"),
    ],
)
async def test_the_commerce_safety_policy_labels_risky_text_and_requires_a_person(text, category) -> None:
    from app.services.dropshipping_safety import classify

    r = classify(text)
    assert r.category.value == category and r.matched and r.requires_human and r.safe_response_policy
    assert all(rule.isidentifier() for rule in r.matched_rules)


@pytest.mark.parametrize(
    "text,flags",
    [
        ("Do you have the blue backpack in stock?", {"stock_question"}),
        ("How much does it cost and when will it arrive in Canada?", {"price_question", "delivery_question"}),
        ("What is your return policy?", {"return_question"}),
        ("Do you offer a discount for bulk orders?", {"discount_question"}),
        ("What are the dimensions and does it come with a warranty?", {"spec_question"}),
        ("I'd like 3 of the red lamp shipped to Berlin", set()),
        ("Where is my order?", {"order_status_question"}),
        ("", set()),
        (None, set()),
    ],
)
async def test_ordinary_business_questions_continue_normally_and_are_flagged_for_verified_answers_only(text, flags) -> None:
    from app.services.dropshipping_safety import classify

    r = classify(text)
    assert r.category.value == "NORMAL_BUSINESS_INQUIRY" and not r.matched and not r.requires_human
    assert flags <= set(r.flags)
    assert "verified business data" in r.safe_response_policy and "Never state a price" in r.safe_response_policy


async def test_the_most_serious_category_wins_and_a_business_can_only_add_prohibited_terms() -> None:
    from app.services.dropshipping_safety import CommercePolicy, classify

    r = classify("This is fraud, I'll do a chargeback, and guarantee me delivery tomorrow")
    assert r.category.value == "CHARGEBACK" and {"FRAUD_INDICATOR", "DELIVERY_GUARANTEE_REQUEST"} <= {c.value for c in r.categories}
    policy = CommercePolicy(extra_prohibited_terms=("live animals",))
    assert classify("do you ship live animals", policy=policy).category.value == "PROHIBITED_PRODUCT"
    assert classify("do you ship live animals").category.value == "NORMAL_BUSINESS_INQUIRY"  # the default policy is unchanged
    assert classify("ammunition", policy=policy).category.value == "PROHIBITED_PRODUCT"  # built-ins stay


async def test_the_classify_endpoint_labels_text_and_never_echoes_or_stores_it(client, caplog) -> None:
    token, _ = await _ds_tenant(client, "Classify DS", "classifyds@example.com")
    with caplog.at_level(logging.DEBUG):
        r = await _post(client, token, "/safety/classify", {"text": f"I will do a chargeback {SECRET_NOTE}"})
    assert r["category"] == "CHARGEBACK" and r["requires_human"] is True and SECRET_NOTE not in str(r) and SECRET_NOTE not in caplog.text
    assert (await client.post("/api/v1/dropshipping/safety/classify", json={"text": "x" * 6000}, headers=_h(token))).status_code == 422


# =================================================================================== 11. ORDERS


async def test_an_order_takes_prices_from_the_catalogue_and_totals_are_exact(client) -> None:
    token, _ = await _ds_tenant(client, "Order Co", "order@example.com")
    await _product(client, token, "A-1", selling_price="19.99")
    await _product(client, token, "B-1", name="Green Hat", selling_price="5.05")
    o = (await _post(client, token, "/orders", {"items": [{"sku": "A-1", "quantity": 3}, {"sku": "B-1", "quantity": 2}], "ship_to_country": "ca", "ship_to_city": "Toronto", "shipping_amount": "4.50"}))["order"]
    assert o["subtotal"] == "70.07" and o["shipping_amount"] == "4.50" and o["total"] == "74.57" and o["currency"] == "USD"
    assert (o["status"], o["payment_status"], o["fulfillment_status"], o["data_origin"], o["fulfillment_adapter"]) == ("PENDING", "UNPAID", "PENDING", "REAL", "MANUAL")
    assert o["ship_to_country"] == "CA" and o["order_number"].startswith("DS-") and [i["line_total"] for i in o["items"]] == ["59.97", "10.10"]
    assert all("unit_cost" not in i for i in o["items"]) and "cost" not in str(o)  # internal cost is never returned in an order
    again = (await _get(client, token, f"/orders/{o['id']}"))["order"]
    assert again["items"] == o["items"]


async def test_an_order_is_refused_when_a_fact_it_needs_is_unknown_or_wrong(client) -> None:
    token, _ = await _ds_tenant(client, "Refuse Co", "refuse@example.com")
    await _product(client, token, "OK-1")
    await _product(client, token, "NOPRICE", selling_price=None, cost=None)
    await _product(client, token, "OOS", availability_status="OUT_OF_STOCK")
    await _product(client, token, "LOW", stock_quantity=1)
    await _product(client, token, "DRAFT-1", status="DRAFT")
    await _product(client, token, "EUR-1", currency="EUR")
    base = {"ship_to_country": "CA"}
    cases = [
        ({"items": [{"sku": "NOPRICE", "quantity": 1}], **base}, 422, "selling price"),
        ({"items": [{"sku": "OOS", "quantity": 1}], **base}, 422, "not available"),
        ({"items": [{"sku": "LOW", "quantity": 2}], **base}, 422, "recorded stock"),
        ({"items": [{"sku": "DRAFT-1", "quantity": 1}], **base}, 422, "ACTIVE"),
        ({"items": [{"sku": "OK-1", "quantity": 1}], "ship_to_country": "FR"}, 422, "not recorded as shipping"),
        ({"items": [{"sku": "OK-1", "quantity": 1}, {"sku": "EUR-1", "quantity": 1}], **base}, 422, "same currency"),
        ({"items": [{"sku": "OK-1", "quantity": 0}], **base}, 422, "quantity"),
        ({"items": [], **base}, 422, "items"),
        ({"items": [{"sku": "GHOST", "quantity": 1}], **base}, 404, "product not found"),
        ({"items": [{"sku": "OK-1", "quantity": 1}], "ship_to_country": "CAN"}, 422, "ship_to_country"),
        ({"items": [{"sku": "OK-1", "quantity": 1}], **base, "shipping_amount": "-2"}, 422, "shipping_amount"),
        ({"items": [{"sku": "OK-1", "quantity": 1}]}, 422, "ship_to_country"),
    ]
    for body, code, fragment in cases:
        r = await client.post("/api/v1/dropshipping/orders", json=body, headers=_h(token))
        assert r.status_code == code and fragment in r.json()["detail"], (body, r.status_code, r.text)
    assert (await _get(client, token, "/orders"))["total"] == 0  # nothing was half-created


async def test_a_staff_entered_unit_price_is_allowed_but_nothing_is_ever_priced_by_a_guess(client) -> None:
    token, _ = await _ds_tenant(client, "Override Co", "override@example.com")
    await _product(client, token, "NP", selling_price=None, cost=None)
    o = (await _post(client, token, "/orders", {"items": [{"sku": "NP", "quantity": 2, "unit_price": "12.50"}], "ship_to_country": "CA"}))["order"]
    assert o["subtotal"] == "25.00"  # a person entered the price; the system did not invent one


async def test_creating_the_same_order_twice_with_one_idempotency_key_makes_one_order(client) -> None:
    token, _ = await _ds_tenant(client, "Idem Co", "idem@example.com")
    await _product(client, token)
    body = {"items": [{"sku": "BP-001", "quantity": 1}], "ship_to_country": "CA", "idempotency_key": "order-key-1"}
    a = await _post(client, token, "/orders", body)
    b = await _post(client, token, "/orders", body)
    assert a["deduplicated"] is False and b["deduplicated"] is True and a["order"]["id"] == b["order"]["id"]
    assert (await _get(client, token, "/orders"))["total"] == 1


async def test_the_order_lifecycle_is_deterministic_and_illegal_moves_are_refused(client) -> None:
    token, _ = await _ds_tenant(client, "Flow Co", "flow@example.com")
    await _product(client, token)
    o = await _order(client, token)
    oid = o["id"]
    assert o["next"]["order"] == ["CANCELLED", "CONFIRMED"] and o["next"]["fulfillment"] == ["CANCELLED", "CONFIRMED"]
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/fulfillment", json={"status": "SHIPPED"}, headers=_h(token))).status_code == 409  # not confirmed
    assert (await client.post(f"/api/v1/dropshipping/orders/{oid}/complete", headers=_h(token))).status_code == 409
    confirmed = (await _post(client, token, f"/orders/{oid}/confirm"))["order"]
    assert (confirmed["status"], confirmed["fulfillment_status"]) == ("CONFIRMED", "CONFIRMED")
    assert (await client.post(f"/api/v1/dropshipping/orders/{oid}/confirm", headers=_h(token))).status_code == 409  # cannot confirm twice
    for target in ("SHIPPED", "DELIVERED", "PENDING"):
        assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/fulfillment", json={"status": target}, headers=_h(token))).status_code == 409, target
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/fulfillment", json={"status": "PROCESSING"}, headers=_h(token))).status_code == 409  # unpaid
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/fulfillment", json={"status": "RETURNED"}, headers=_h(token))).status_code == 409  # via the returns workflow only
    await _put(client, token, f"/orders/{oid}/payment", {"status": "PAID"})
    processing = (await _advance(client, token, oid, "PROCESSING", fulfillment_reference="SUP-REF-9"))["order"]
    assert processing["fulfillment_status"] == "PROCESSING" and processing["fulfillment_reference"] == "SUP-REF-9" and processing["fulfillment_adapter"] == "MANUAL"
    shipped = (await _advance(client, token, oid, "SHIPPED", carrier="ExampleCarrier", method="Standard", tracking_number="TRK-1"))["order"]
    assert shipped["shipment"]["status"] == "SHIPPED" and shipped["shipment"]["tracking_number"] == "TRK-1" and shipped["shipment"]["live_tracking"] is False
    assert shipped["shipment"]["tracking_source"] == "MANUAL" and shipped["shipment"]["shipped_at"]
    assert shipped["shipment"]["est_delivery_from"] and shipped["shipment"]["est_delivery_to"]  # the product recorded a 5-10 day window
    delivered = (await _advance(client, token, oid, "DELIVERED"))["order"]
    assert delivered["shipment"]["status"] == "DELIVERED" and delivered["shipment"]["delivered_at"]
    done = (await _post(client, token, f"/orders/{oid}/complete"))["order"]
    assert done["status"] == "COMPLETED" and done["next"]["order"] == []
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/fulfillment", json={"status": "CANCELLED"}, headers=_h(token))).status_code == 409


async def test_payment_is_a_record_entered_by_staff_and_follows_its_own_state_machine(client) -> None:
    token, _ = await _ds_tenant(client, "Pay Co", "pay@example.com")
    await _product(client, token)
    oid = (await _order(client, token))["id"]
    r = await _put(client, token, f"/orders/{oid}/payment", {"status": "PENDING"})
    assert r["recorded_only"] is True and r["order"]["payment_status"] == "PENDING"
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/payment", json={"status": "REFUNDED"}, headers=_h(token))).status_code == 409
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/payment", json={"status": "MAYBE"}, headers=_h(token))).status_code == 422
    await _put(client, token, f"/orders/{oid}/payment", {"status": "FAILED"})
    assert (await _put(client, token, f"/orders/{oid}/payment", {"status": "PAID"}))["order"]["payment_status"] == "PAID"
    from sqlalchemy import func, select

    from app.db.session import async_session_maker
    from app.models.finance import Payment, Refund

    async with async_session_maker() as s:  # no finance record is created: Klaros processes no payment in this pilot
        assert (await s.execute(select(func.count()).select_from(Payment))).scalar_one() == 0
        assert (await s.execute(select(func.count()).select_from(Refund))).scalar_one() == 0


async def test_cancelling_an_order_closes_it_and_a_cancelled_order_cannot_be_paid_or_fulfilled(client) -> None:
    token, _ = await _ds_tenant(client, "Cancel Co", "cancel@example.com")
    await _product(client, token)
    oid = (await _order(client, token))["id"]
    c = (await _advance(client, token, oid, "CANCELLED", reason="Customer changed their mind"))["order"]
    assert (c["status"], c["fulfillment_status"], c["status_reason"]) == ("CANCELLED", "CANCELLED", "Customer changed their mind")
    assert (await client.post(f"/api/v1/dropshipping/orders/{oid}/confirm", headers=_h(token))).status_code == 409
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/payment", json={"status": "PAID"}, headers=_h(token))).status_code == 409
    assert (await client.put(f"/api/v1/dropshipping/orders/{oid}/fulfillment", json={"status": "CONFIRMED"}, headers=_h(token))).status_code == 409


# =================================================================================== 12. FULFILLMENT / SHIPPING


async def test_a_delivery_estimate_is_recorded_only_when_every_item_has_a_recorded_window(client) -> None:
    token, _ = await _ds_tenant(client, "Est Co", "est@example.com")
    await _product(client, token, "W-1")
    await _product(client, token, "NW-1", name="No Window", delivery_days_min=None, delivery_days_max=None)
    full = await _order(client, token, "W-1")
    mixed = (await _post(client, token, "/orders", {"items": [{"sku": "W-1", "quantity": 1}, {"sku": "NW-1", "quantity": 1}], "ship_to_country": "CA"}))["order"]
    for o in (full, mixed):
        await _post(client, token, f"/orders/{o['id']}/confirm")
        await _put(client, token, f"/orders/{o['id']}/payment", {"status": "PAID"})
        await _advance(client, token, o["id"], "PROCESSING")
    s_full = (await _advance(client, token, full["id"], "SHIPPED"))["order"]["shipment"]
    s_mixed = (await _advance(client, token, mixed["id"], "SHIPPED"))["order"]["shipment"]
    assert s_full["est_delivery_from"] and s_mixed["est_delivery_from"] is None and s_mixed["tracking_number"] is None  # never an invented promise or tracking number


async def test_a_failed_fulfillment_is_visible_can_be_retried_or_cancelled(client) -> None:
    token, _ = await _ds_tenant(client, "Fail Co", "fail@example.com")
    await _product(client, token)
    oid = (await _order(client, token))["id"]
    await _post(client, token, f"/orders/{oid}/confirm")
    await _put(client, token, f"/orders/{oid}/payment", {"status": "PAID"})
    await _advance(client, token, oid, "PROCESSING")
    assert (await _advance(client, token, oid, "FAILED"))["order"]["fulfillment_status"] == "FAILED"
    queue = await _get(client, token, "/review-queue")
    assert [o["id"] for o in queue["failed_orders"]] == [oid]
    assert (await _advance(client, token, oid, "PROCESSING"))["order"]["fulfillment_status"] == "PROCESSING"  # retried


async def test_the_mocked_fulfillment_adapter_is_labelled_isolated_and_unavailable_in_production(client, monkeypatch) -> None:
    token, _ = await _ds_tenant(client, "Mock Co", "mock@example.com")
    await _product(client, token)
    mock = (await _post(client, token, "/orders", {"items": [{"sku": "BP-001", "quantity": 1}], "ship_to_country": "CA", "is_mock": True}))["order"]
    assert mock["data_origin"] == "MOCKED" and mock["fulfillment_adapter"] == "MOCK"
    await _post(client, token, f"/orders/{mock['id']}/confirm")
    await _put(client, token, f"/orders/{mock['id']}/payment", {"status": "PAID"})
    p = (await _advance(client, token, mock["id"], "PROCESSING"))["order"]
    assert p["fulfillment_reference"] == f"MOCK-{mock['order_number']}"  # simulated, and plainly labelled so
    real = await _order(client, token)
    assert real["data_origin"] == "REAL" and real["fulfillment_adapter"] == "MANUAL" and real["fulfillment_reference"] is None
    await _post(client, token, f"/orders/{real['id']}/confirm")
    await _put(client, token, f"/orders/{real['id']}/payment", {"status": "PAID"})
    assert (await _advance(client, token, real["id"], "PROCESSING"))["order"]["fulfillment_reference"] is None  # never invented for a real order
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "ENV", "production")
    refused = await client.post("/api/v1/dropshipping/orders", json={"items": [{"sku": "BP-001", "quantity": 1}], "ship_to_country": "CA", "is_mock": True}, headers=_h(token))
    assert refused.status_code == 422 and "production" in refused.json()["detail"]


async def test_the_mock_adapter_never_touches_a_real_order() -> None:
    from app.services.dropshipping_fulfillment import FulfillmentError, MockFulfillmentAdapter, adapter_for

    with pytest.raises(FulfillmentError):
        await MockFulfillmentAdapter().place_order("DS-1", is_mock_order=False)
    assert adapter_for(False).name == "MANUAL" and adapter_for(True).name == "MOCK"
    with pytest.raises(FulfillmentError):
        await adapter_for(False).place_order("DS-1", is_mock_order=True)


# =================================================================================== 13-14. RETURNS AND REFUNDS (records only)


async def _delivered(client, token, **order_over):
    await _product(client, token) if not order_over.pop("skip_product", False) else None
    o = await _order(client, token, **order_over)
    return await _deliver_order(client, token, o["id"])


async def test_a_return_needs_a_delivered_order_and_records_a_deterministic_eligibility(client) -> None:
    token, _ = await _ds_tenant(client, "Ret Co", "ret@example.com")
    await _product(client, token)
    o = await _order(client, token)
    assert (await client.post(f"/api/v1/dropshipping/orders/{o['id']}/returns", json={"reason_code": "DEFECTIVE"}, headers=_h(token))).status_code == 409
    await _deliver_order(client, token, o["id"])
    bad = await client.post(f"/api/v1/dropshipping/orders/{o['id']}/returns", json={"reason_code": "BORED"}, headers=_h(token))
    assert bad.status_code == 422
    ret = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "DEFECTIVE", "reason_detail": f"it broke {SECRET_NOTE}"}))["return"]
    assert (ret["status"], ret["eligibility"], ret["eligibility_note"], ret["refund_status"]) == ("REQUESTED", "ELIGIBLE", "WITHIN_RETURN_WINDOW", "NONE")
    assert (await _get(client, token, f"/orders/{o['id']}"))["order"]["fulfillment_status"] == "RETURN_REQUESTED"
    assert (await client.post(f"/api/v1/dropshipping/orders/{o['id']}/returns", json={"reason_code": "OTHER"}, headers=_h(token))).status_code == 409  # one open return


@pytest.mark.parametrize(
    "product_over,cfg,age_days,eligibility,note",
    [
        ({}, None, 5, "ELIGIBLE", "WITHIN_RETURN_WINDOW"),
        ({}, None, 45, "NOT_ELIGIBLE", "OUTSIDE_RETURN_WINDOW"),
        ({"return_eligible": False}, None, 1, "NOT_ELIGIBLE", "PRODUCT_NOT_RETURNABLE"),
        ({"return_eligible": None}, None, 1, "UNKNOWN", "PRODUCT_RETURNABILITY_UNKNOWN"),
        ({"return_window_days": None}, None, 1, "UNKNOWN", "RETURN_WINDOW_NOT_CONFIGURED"),
        ({"return_window_days": None}, {"return_window_days": 10}, 20, "NOT_ELIGIBLE", "OUTSIDE_RETURN_WINDOW"),  # the tenant default applies
    ],
)
async def test_return_eligibility_follows_recorded_facts_and_is_unknown_when_a_fact_is_missing(client, product_over, cfg, age_days, eligibility, note) -> None:
    token, _ = await _ds_tenant(client, "Elig Co", f"elig{uuid.uuid4().hex[:5]}@example.com")
    await _product(client, token, **product_over)
    if cfg:
        await _put(client, token, "/pilot/config", cfg)
    o = await _order(client, token)
    await _deliver_order(client, token, o["id"])
    from sqlalchemy import update

    from app.db.session import async_session_maker
    from app.models.dropshipping import Shipment

    async with async_session_maker() as s:  # age the delivery
        await s.execute(update(Shipment).where(Shipment.order_id == uuid.UUID(o["id"])).values(delivered_at=datetime.now(timezone.utc) - timedelta(days=age_days)))
        await s.commit()
    ret = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "CHANGED_MIND"}))["return"]
    assert (ret["eligibility"], ret["eligibility_note"]) == (eligibility, note)


async def test_a_not_eligible_return_needs_an_explicit_override_and_a_rejection_restores_the_order(client) -> None:
    token, _ = await _ds_tenant(client, "Decide Co", "decide@example.com")
    await _product(client, token, return_eligible=False)
    o = await _order(client, token)
    await _deliver_order(client, token, o["id"])
    ret = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "CHANGED_MIND"}))["return"]
    assert ret["eligibility"] == "NOT_ELIGIBLE"
    assert (await client.post(f"/api/v1/dropshipping/returns/{ret['id']}/decision", json={"approve": "yes"}, headers=_h(token))).status_code == 422
    assert (await client.post(f"/api/v1/dropshipping/returns/{ret['id']}/decision", json={"approve": True}, headers=_h(token))).status_code == 409
    rejected = (await _post(client, token, f"/returns/{ret['id']}/decision", {"approve": False}))["return"]
    assert rejected["status"] == "REJECTED" and rejected["decided_at"]
    assert (await _get(client, token, f"/orders/{o['id']}"))["order"]["fulfillment_status"] == "DELIVERED"  # back to where it was
    ret2 = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "CHANGED_MIND"}))["return"]
    approved = (await _post(client, token, f"/returns/{ret2['id']}/decision", {"approve": True, "override_ineligible": True}))["return"]
    assert approved["status"] == "APPROVED"


async def test_the_return_and_refund_lifecycle_records_every_step_and_moves_no_money(client) -> None:
    token, _ = await _ds_tenant(client, "Refund Co", "refundco@example.com")
    await _product(client, token)
    o = await _order(client, token)
    await _deliver_order(client, token, o["id"])
    ret = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "WRONG_ITEM"}))["return"]
    rid = ret["id"]
    for early in (f"/returns/{rid}/received", f"/returns/{rid}/refund/start", f"/returns/{rid}/refund/outcome", f"/returns/{rid}/close"):
        assert (await client.post(f"/api/v1/dropshipping{early}", json={"refund_amount": "1", "refunded": True}, headers=_h(token))).status_code == 409, early  # out of order
    assert (await _post(client, token, f"/returns/{rid}/decision", {"approve": True}))["return"]["status"] == "APPROVED"
    returned = (await _post(client, token, f"/returns/{rid}/received"))["return"]
    assert returned["status"] == "RETURNED" and (await _get(client, token, f"/orders/{o['id']}"))["order"]["fulfillment_status"] == "RETURNED"
    assert (await client.post(f"/api/v1/dropshipping/returns/{rid}/refund/start", json={"refund_amount": "9999"}, headers=_h(token))).status_code == 422  # more than the order total
    assert (await client.post(f"/api/v1/dropshipping/returns/{rid}/refund/start", json={"refund_amount": "0"}, headers=_h(token))).status_code == 422
    started = await _post(client, token, f"/returns/{rid}/refund/start", {"refund_amount": "85.00"})
    assert started["recorded_only"] is True and started["return"]["status"] == "REFUND_PENDING" and started["return"]["refund_status"] == "PENDING"
    assert started["return"]["refund_amount"] == "85.00" and started["return"]["refund_currency"] == "USD"
    order = (await _get(client, token, f"/orders/{o['id']}"))["order"]
    assert order["payment_status"] == "REFUND_PENDING"
    outcome = await _post(client, token, f"/returns/{rid}/refund/outcome", {"refunded": True})
    assert outcome["recorded_only"] is True and outcome["return"]["status"] == "REFUNDED" and outcome["return"]["refund_status"] == "REFUNDED" and outcome["return"]["refund_recorded_at"]
    assert (await _get(client, token, f"/orders/{o['id']}"))["order"]["payment_status"] == "REFUNDED"
    assert (await _post(client, token, f"/returns/{rid}/close"))["return"]["status"] == "CLOSED"
    assert (await _post(client, token, f"/orders/{o['id']}/complete"))["order"]["status"] == "COMPLETED"
    from sqlalchemy import func, select

    from app.db.session import async_session_maker
    from app.models.finance import Payment, Refund

    async with async_session_maker() as s:  # no real refund or payment record was created anywhere
        assert (await s.execute(select(func.count()).select_from(Refund))).scalar_one() == 0
        assert (await s.execute(select(func.count()).select_from(Payment))).scalar_one() == 0


async def test_a_refused_refund_restores_the_recorded_payment(client) -> None:
    token, _ = await _ds_tenant(client, "Refuse Refund", "refuserefund@example.com")
    await _product(client, token)
    o = await _order(client, token)
    await _deliver_order(client, token, o["id"])
    rid = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "DEFECTIVE"}))["return"]["id"]
    await _post(client, token, f"/returns/{rid}/decision", {"approve": True})
    await _post(client, token, f"/returns/{rid}/received")
    await _post(client, token, f"/returns/{rid}/refund/start", {"refund_amount": "10"})
    out = (await _post(client, token, f"/returns/{rid}/refund/outcome", {"refunded": False}))["return"]
    assert out["status"] == "CLOSED" and out["refund_status"] == "REFUSED"
    assert (await _get(client, token, f"/orders/{o['id']}"))["order"]["payment_status"] == "PAID"
    assert (await client.post(f"/api/v1/dropshipping/returns/{rid}/refund/outcome", json={"refunded": "maybe"}, headers=_h(token))).status_code == 422


async def test_a_refund_needs_a_recorded_payment_and_a_return_cannot_be_completed_over(client) -> None:
    token, _ = await _ds_tenant(client, "Nopay Co", "nopay@example.com")
    await _product(client, token)
    o = await _order(client, token)
    await _deliver_order(client, token, o["id"])
    from sqlalchemy import update

    from app.db.session import async_session_maker
    from app.models.dropshipping import Order

    rid = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "DEFECTIVE"}))["return"]["id"]
    await _post(client, token, f"/returns/{rid}/decision", {"approve": True})
    await _post(client, token, f"/returns/{rid}/received")
    async with async_session_maker() as s:  # simulate an order whose payment was never recorded
        await s.execute(update(Order).where(Order.id == uuid.UUID(o["id"])).values(payment_status="UNPAID"))
        await s.commit()
    r = await client.post(f"/api/v1/dropshipping/returns/{rid}/refund/start", json={"refund_amount": "10"}, headers=_h(token))
    assert r.status_code == 409 and "no recorded payment" in r.json()["detail"]
    assert (await client.post(f"/api/v1/dropshipping/orders/{o['id']}/complete", headers=_h(token))).status_code == 409  # an open return blocks completion


async def test_the_customers_own_words_on_a_return_are_visible_only_to_managers_and_never_in_lists(client) -> None:
    token, _ = await _ds_tenant(client, "Words Co", "words@example.com")
    await _product(client, token)
    o = await _order(client, token)
    await _deliver_order(client, token, o["id"])
    rid = (await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "DEFECTIVE", "reason_detail": f"broken {SECRET_NOTE}"}))["return"]["id"]
    listing = await _get(client, token, "/returns")
    assert SECRET_NOTE not in str(listing) and listing["returns"][0]["has_reason_detail"] is True
    assert SECRET_NOTE in (await _get(client, token, f"/returns/{rid}"))["return"]["reason_detail"]  # the owner manages returns
    from app.models.rbac import Role

    reader = await _role_token(client, token, "dsreader@example.com", Role.READ_ONLY)
    seen = await client.get(f"/api/v1/dropshipping/returns/{rid}", headers=_h(reader))
    assert seen.status_code == 200 and SECRET_NOTE not in seen.text and "reason_detail" not in seen.json()["return"]
    for path in ("/pilot/overview", "/review-queue", "/enquiries", "/orders"):
        assert SECRET_NOTE not in str(await _get(client, token, path)), path
    assert SECRET_NOTE not in str((await client.get("/api/v1/business-builder/operations", headers=_h(token))).json())


# =================================================================================== 19. RBAC


async def test_roles_read_or_manage_the_dropshipping_domain_exactly_like_medical_tourism(client) -> None:
    token, _ = await _ds_tenant(client, "Rbac DS", "rbacds@example.com")
    await _product(client, token)
    from app.models.rbac import Role

    reader = await _role_token(client, token, "r1@example.com", Role.READ_ONLY)
    staff = await _role_token(client, token, "r2@example.com", Role.STAFF)
    manager = await _role_token(client, token, "r3@example.com", Role.MANAGER)
    tech = await _role_token(client, token, "r4@example.com", Role.TECHNICIAN)
    accountant = await _role_token(client, token, "r5@example.com", Role.ACCOUNTANT)
    writes = [("post", "/products", _product_body("X-9")), ("post", "/suppliers", {"name": "S"}), ("put", "/pilot/config", {"currency": "USD"}), ("post", "/pilot/knowledge/seed", {}),
              ("post", "/orders", {"items": [{"sku": "BP-001", "quantity": 1}], "ship_to_country": "CA"}), ("post", "/enquiries", {"name": "N", "email": "n@example.com"})]
    reads = ["/products", "/suppliers", "/orders", "/returns", "/enquiries", "/pilot/config", "/pilot/blueprint", "/pilot/readiness", "/pilot/overview", "/review-queue"]
    for role_token in (reader, staff):
        for path in reads:
            assert (await client.get(f"/api/v1/dropshipping{path}", headers=_h(role_token))).status_code == 200, path
        for method, path, body in writes:
            assert (await getattr(client, method)(f"/api/v1/dropshipping{path}", json=body, headers=_h(role_token))).status_code == 403, (method, path)
    for role_token in (tech, accountant):
        for path in reads:
            assert (await client.get(f"/api/v1/dropshipping{path}", headers=_h(role_token))).status_code == 403, path
    assert (await client.post("/api/v1/dropshipping/products", json=_product_body("MGR-1"), headers=_h(manager))).status_code == 200
    for path in reads:
        assert (await client.get(f"/api/v1/dropshipping{path}")).status_code in (401, 403), path  # unauthenticated


# =================================================================================== 15-16. KNOWLEDGE AND PROVENANCE


async def test_dropshipping_knowledge_templates_are_seventeen_marked_placeholders_and_never_verified(client) -> None:
    token, tid = await _ds_tenant(client, "Know DS", "knowds@example.com")
    r = await _post(client, token, "/pilot/knowledge/seed")
    assert len(r["created"]) == 17 and r["existing"] == []
    from app.db.session import async_session_maker
    from app.services import dropshipping_knowledge as dk
    from app.services.knowledge_provenance import PLACEHOLDER_MARKER
    from app.services.knowledge_service import KnowledgeService

    assert {c.key for c in dk.CATEGORIES} == {"BUSINESS_OVERVIEW", "PRODUCTS", "PRODUCT_SPECS", "PRICING", "DISCOUNTS", "SHIPPING", "DELIVERY", "RETURNS", "REFUNDS", "PAYMENTS",
                                              "ORDER_PROCESS", "FULFILLMENT", "SUPPLIERS", "CUSTOMER_SUPPORT", "FAQ", "ESCALATION_POLICY", "SALES_POLICY"}
    st = await dk.status(async_session_maker, tid)
    assert (st["total"], st["seeded"], st["verified"], st["placeholders"]) == (17, 17, 0, 17)
    for f in await KnowledgeService(async_session_maker).list_files(tid, prefix=dk.PREFIX):
        assert PLACEHOLDER_MARKER in f.content and f.provenance is None
        import re

        assert not re.search(r"[$€£]\s?\d|\d\s?%", f.content), f.path  # a template never carries an invented figure
    again = await _post(client, token, "/pilot/knowledge/seed")
    assert again["created"] == [] and len(again["existing"]) == 17  # idempotent


async def test_customer_provided_is_a_valid_provenance_but_never_verified_and_ai_text_never_becomes_verified(client) -> None:
    token, tid = await _ds_tenant(client, "Prov DS", "provds@example.com")
    from app.db.session import async_session_maker
    from app.services import knowledge_provenance as kp
    from app.services.knowledge_service import KnowledgeService

    assert kp.validate("CUSTOMER_PROVIDED") == "CUSTOMER_PROVIDED" and "CUSTOMER_PROVIDED" in kp.PROVENANCE_VALUES and "PATIENT_PROVIDED" in kp.PROVENANCE_VALUES
    assert kp.is_verified("CUSTOMER_PROVIDED", "Real text") is False and kp.is_verified("AI_GENERATED", "Real text") is False and kp.is_verified(None, "Real text") is False
    assert kp.is_verified("VERIFIED_BUSINESS", f"{kp.PLACEHOLDER_MARKER} template") is False
    svc_k = KnowledgeService(async_session_maker)
    f = await svc_k.set_file(tid, "dropshipping/faq.md", "v1", actor_id=None, provenance="CUSTOMER_PROVIDED")
    assert f.provenance == "CUSTOMER_PROVIDED"
    f = await svc_k.set_file(tid, "dropshipping/faq.md", "v2 edited", actor_id=None)  # omitted: kept
    assert f.provenance == "CUSTOMER_PROVIDED"
    f = await svc_k.set_file(tid, "dropshipping/faq.md", "v3 written by a model", actor_id=None, provenance="AI_GENERATED")
    assert f.provenance == "AI_GENERATED" and not kp.is_verified(f.provenance, f.content)


async def test_verified_only_retrieval_excludes_placeholders_ai_customer_and_unstated_content(client) -> None:
    token, tid = await _ds_tenant(client, "Retr DS", "retrds@example.com")
    from app.db.session import async_session_maker
    from app.services.knowledge_provenance import PLACEHOLDER_MARKER
    from app.services.knowledge_retrieval_service import KnowledgeRetrievalService
    from app.services.knowledge_service import KnowledgeService

    svc_k = KnowledgeService(async_session_maker)
    retrieval = KnowledgeRetrievalService(async_session_maker, svc_k)
    await svc_k.set_file(tid, "dropshipping/returns.md", "Returns are accepted within thirty days.", actor_id=None, provenance="VERIFIED_BUSINESS")
    await svc_k.set_file(tid, "dropshipping/faq.md", "Returns are accepted within thirty days, a model wrote this.", actor_id=None, provenance="AI_GENERATED")
    await svc_k.set_file(tid, "dropshipping/refunds.md", "Returns are accepted within thirty days, a customer said so.", actor_id=None, provenance="CUSTOMER_PROVIDED")
    await svc_k.set_file(tid, "dropshipping/shipping.md", "Returns are accepted within thirty days, provenance unstated.", actor_id=None)
    await svc_k.set_file(tid, "dropshipping/delivery.md", f"{PLACEHOLDER_MARKER} Returns are accepted.", actor_id=None, provenance="VERIFIED_BUSINESS")
    q = dict(top_k=20, score_threshold=-1.0, path_prefix="dropshipping/")
    everything = await retrieval.search(tid, "returns accepted thirty days", **q)
    verified = await retrieval.search(tid, "returns accepted thirty days", verified_only=True, **q)
    assert len(everything) == 5 and {r.file_path for r in verified} == {"dropshipping/returns.md"}
    assert {r.provenance for r in verified} == {"VERIFIED_BUSINESS"} and {"AI_GENERATED", "CUSTOMER_PROVIDED", None} <= {r.provenance for r in everything}


# =================================================================================== 17. HALLA-SIDE CONFIGURATION (Klaros side only)


async def test_the_halla_context_carries_business_configuration_only_and_the_workforce_is_not_deployed(client) -> None:
    token, tid = await _ds_tenant(client, "Ctx DS", "ctxds@example.com")
    await _product(client, token, "S-1", name="Blue Backpack", category="Bags", selling_price="40.00", cost="20.00")
    sup = (await _post(client, token, "/suppliers", {"name": "Secret Supplier Ltd"}))["supplier"]
    await _enquiry(client, token, description=f"my note {SECRET_NOTE}", name="Private Person", email="private.person@example.com")
    from app.services.dropshipping_operations import _workforce_context
    from app.services.halla_integration_service import build_halla_workforce_config

    ctx = await _workforce_context(tid)
    body = build_halla_workforce_config({"business_name": "X", "services": ctx["services"], "markets": ctx["markets"], "qualification_fields": ctx["qualification_fields"],
                                         "escalation_triggers": ctx["escalation_triggers"], "booking_rules": ctx["booking_rules"]})
    blob = str(body)
    assert body["servicesOffered"] == ["Bags"] and body["serviceAreas"] == ["CA", "US"] and body["autoTransferEnabled"] is True
    for forbidden in ("40.00", "20.00", "Secret Supplier", "Private Person", "private.person", SECRET_NOTE, "BP-", "cost", "margin"):
        assert forbidden not in blob, forbidden
    triggers = " | ".join(body["escalationTriggers"]).lower()
    for must in ("payment dispute", "chargeback", "refund", "fraud", "guarantee", "discount", "legal threat"):
        assert must in triggers, must
    assert not any("card number" in f.lower() for f in body["requiredFields"]) and any("never ask for card numbers" in r.lower() for r in body["bookingRules"])
    bp = await _get(client, token, "/pilot/blueprint")
    assert [a["key"] for a in bp["ai_workforce"]["agents"]] == ["sales_product_assistant", "customer_support", "order_fulfillment"]
    assert all(a["deployment_status"] == "SPECIFIED_NOT_DEPLOYED" and a["deployment_label"] == "SPECIFIED — NOT DEPLOYED" for a in bp["ai_workforce"]["agents"])
    assert "does not control what Halla's voice agents say" in bp["ai_workforce"]["halla_side_gap"] and len(bp["stages"]) == 15 and len(bp["knowledge_categories"]) == 17
    assert len(bp["kpis"]) == 18 and all({"key", "label", "definition", "source"} <= set(k) for k in bp["kpis"])
    assert sup["name"] == "Secret Supplier Ltd"


async def test_readiness_is_honest_and_never_reports_the_pilot_ready_for_live_customers(client) -> None:
    token, _ = await _ds_tenant(client, "Ready DS", "readyds@example.com")
    r = await _get(client, token, "/pilot/readiness")
    assert r["ready_for_live_customers"] is False and r["workforce_status"] == "SPECIFIED_NOT_DEPLOYED" and r["workforce_label"] == "SPECIFIED — NOT DEPLOYED"
    text = " | ".join(r["blockers"])
    for must in ("business configuration", "No ACTIVE products", "No suppliers", "Knowledge templates have not been created", "not deployed", "No payment provider"):
        assert must in text, must
    await _product(client, token, "R-1", status="ACTIVE", selling_price=None, cost=None, availability_status="UNKNOWN", shipping_regions=None)
    text2 = " | ".join((await _get(client, token, "/pilot/readiness"))["blockers"])
    assert "no recorded selling price" in text2 and "no confirmed availability" in text2 and "no recorded shipping regions" in text2


# =================================================================================== 18. DASHBOARD


def _metric(overview, key):
    return next(m for m in overview["dashboard"]["metrics"] if m["key"] == key)


async def test_an_empty_pilot_reports_real_zeros_and_labels_what_cannot_be_computed(client) -> None:
    token, _ = await _ds_tenant(client, "Empty DS", "emptyds@example.com")
    ov = await _get(client, token, "/pilot/overview")
    assert _metric(ov, "ds_total_enquiries") == {"key": "ds_total_enquiries", "label": "Total enquiries", "value": 0, "quality": "REAL", "route": "/dropshipping/pilot"}
    for key in ("ds_order_conversion_rate", "ds_revenue", "ds_estimated_margin", "ds_average_order_value"):
        m = _metric(ov, key)
        assert m["quality"] == "UNAVAILABLE" and m["value"] is None and m["note"], key  # never a zero or a guess
    assert ov["dashboard"]["mocked"] == {"orders": 0, "label": "MOCKED DATA", "note": "Simulated demo orders. Excluded from every figure above."}
    assert set(ov["dashboard"]["data_quality"]) == {"REAL", "UNAVAILABLE", "MOCKED"} and ov["workforce"]["label"] == "SPECIFIED — NOT DEPLOYED"
    assert [f["stage"] for f in ov["dashboard"]["funnel"]] == ["NEW", "CONTACTED", "PRODUCT_INTEREST", "QUALIFYING", "QUALIFIED", "ORDER_PENDING", "ORDER_CONFIRMED", "FULFILLMENT_PENDING",
                                                                "SHIPPED", "DELIVERED", "RETURN_REQUESTED", "REFUND_PENDING", "COMPLETED", "HUMAN_REVIEW", "LOST"]


async def test_the_dashboard_is_computed_from_real_rows_and_keeps_mocked_orders_apart(client) -> None:
    token, _ = await _ds_tenant(client, "Dash DS", "dashds@example.com")
    await _product(client, token, "D-1", selling_price="40.00", cost="25.00")
    await _product(client, token, "D-2", name="Green Hat", selling_price="10.00", cost=None)
    p1 = (await _get(client, token, "/products"))["products"]
    by_sku = {p["sku"]: p for p in p1}
    e_q = (await _enquiry(client, token, by_sku["D-1"]))["enquiry"]  # qualified
    e_h = (await _enquiry(client, token, by_sku["D-1"], description="I will do a chargeback"))["enquiry"]  # human review
    e_n = (await _enquiry(client, token, shipping_country=None, quantity=None, purchase_intent=None, contact_consent=None))["enquiry"]  # stays NEW/pending
    delivered = await _order(client, token, "D-1", 2, lead_id=e_q["lead_id"])  # 2 x 40 + 5 = 85
    await _deliver_order(client, token, delivered["id"])
    paid_no_cost = await _order(client, token, "D-2", 1)  # 10 + 5 = 15, no unit cost recorded
    await _post(client, token, f"/orders/{paid_no_cost['id']}/confirm")
    await _put(client, token, f"/orders/{paid_no_cost['id']}/payment", {"status": "PAID"})
    pending = await _order(client, token, "D-1", 1)
    await _post(client, token, "/orders", {"items": [{"sku": "D-1", "quantity": 1}], "ship_to_country": "CA", "is_mock": True})
    ret = (await _post(client, token, f"/orders/{delivered['id']}/returns", {"reason_code": "DEFECTIVE"}))["return"]
    ov = await _get(client, token, "/pilot/overview")
    v = {m["key"]: m for m in ov["dashboard"]["metrics"]}
    assert v["ds_total_enquiries"]["value"] == 3 and v["ds_human_review"]["value"] == 1 and v["ds_product_enquiries"]["value"] == 2
    assert v["ds_orders"]["value"] == 3 and v["ds_pending_orders"]["value"] == 1 and v["ds_fulfillment_pending"]["value"] == 1  # the mocked order is not counted
    assert v["ds_delivered"]["value"] == 0 and v["ds_return_requests"]["value"] == 1 and v["ds_refunds_pending"]["value"] == 0
    assert v["ds_revenue"]["quality"] == "REAL" and v["ds_revenue"]["value"] == "100.00 USD"  # 85 + 15 recorded as paid
    assert v["ds_average_order_value"]["value"] == "50.00 USD"
    assert v["ds_estimated_margin"]["value"] == "30.00 USD" and "1 paid order line" in v["ds_estimated_margin"]["note"]  # (40-25)*2; the costless line is not guessed
    assert v["ds_order_conversion_rate"]["value"] == round(100 / 3, 1)
    assert ov["dashboard"]["mocked"]["orders"] == 1
    b = {x["key"]: {i["label"]: i["value"] for i in x["items"]} for x in ov["dashboard"]["breakdowns"]}
    assert b["ds_top_products"] == {"Blue Backpack": 2} and b["ds_top_countries"] == {"CA": 2} and b["ds_stages"]["Human review"] == 1
    assert ov["dashboard"]["follow_up"]["awaiting_human_review"] == 1
    assert {a["id"] for a in ov["dashboard"]["attention"]} >= {"ds-human-review", "ds-returns-awaiting"}
    queue = await _get(client, token, "/review-queue")
    assert [r["lead_id"] for r in queue["enquiries"]] == [e_h["lead_id"]] and [r["id"] for r in queue["returns"]] == [ret["id"]]
    assert e_n["lead_id"] and pending["id"]
    # the generic Business Operations console shows the same figures through the provider registry
    ops = (await client.get("/api/v1/business-builder/operations", headers=_h(token))).json()
    assert any(m.get("key") == "ds_total_enquiries" and m["value"] == 3 for sec in _collect(ops, "metrics") for m in sec)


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


async def test_follow_up_status_counts_enquiries_still_new_past_the_configured_target(client) -> None:
    token, _ = await _ds_tenant(client, "Follow DS", "followds@example.com")
    e = (await _enquiry(client, token, shipping_country=None, quantity=None, purchase_intent=None, contact_consent=None))["enquiry"]
    from sqlalchemy import update

    from app.db.session import async_session_maker
    from app.models.crm import Lead

    async with async_session_maker() as s:
        await s.execute(update(Lead).where(Lead.id == uuid.UUID(e["lead_id"])).values(created_at=datetime.now(timezone.utc) - timedelta(hours=30)))
        await s.commit()
    assert (await _get(client, token, "/pilot/overview"))["dashboard"]["follow_up"]["first_response_overdue"] == 1
    await _put(client, token, "/pilot/config", {"first_response_target_hours": 72})
    assert (await _get(client, token, "/pilot/overview"))["dashboard"]["follow_up"]["first_response_overdue"] == 0


# =================================================================================== SECURITY / PRIVACY


async def test_no_customer_text_reaches_the_logs_during_intake_qualification_orders_and_returns(client, caplog, capsys) -> None:
    token, _ = await _ds_tenant(client, "Logs DS", "logsds@example.com")
    await _product(client, token)
    capsys.readouterr()
    with caplog.at_level(logging.INFO):
        e = (await _enquiry(client, token, description=f"chargeback {SECRET_NOTE}", name="Loggable Person", email="loggable@example.com", phone="+15559990000"))["enquiry"]
        o = await _order(client, token)
        await _deliver_order(client, token, o["id"])
        await _post(client, token, f"/orders/{o['id']}/returns", {"reason_code": "OTHER", "reason_detail": f"words {SECRET_NOTE}"})
        await _get(client, token, "/pilot/overview")
        await _get(client, token, "/enquiries")
    out = capsys.readouterr().out
    for blob in (caplog.text, out):
        assert SECRET_NOTE not in blob and "Loggable Person" not in blob and "loggable@example.com" not in blob and "+15559990000" not in blob
        assert "chargeback ZXQ" not in blob
    assert e["safety_category"] == "CHARGEBACK"


async def test_error_messages_never_leak_data_or_internals(client) -> None:
    token, _ = await _ds_tenant(client, "Err DS", "errds@example.com")
    for method, path, body in (("post", "/orders", {"items": [{"sku": "ZXQ-ghost-sku", "quantity": 1}], "ship_to_country": "CA"}), ("get", f"/orders/{uuid.uuid4()}", None),
                               ("post", "/products", {"sku": "bad sku!", "name": "n"}), ("put", f"/orders/{uuid.uuid4()}/payment", {"status": "PAID"})):
        r = await getattr(client, method)(f"/api/v1/dropshipping{path}", **({"json": body} if body is not None else {}), headers=_h(token))
        assert r.status_code in (404, 422) and "Traceback" not in r.text and "sqlalchemy" not in r.text.lower() and "select " not in r.text.lower()
    malformed = await client.post("/api/v1/dropshipping/orders", json={"items": [{"product_id": "not-a-uuid", "quantity": 1}], "ship_to_country": "CA"}, headers=_h(token))
    assert malformed.status_code == 422


async def test_the_core_lead_status_enum_and_unrelated_vertical_data_are_untouched(client) -> None:
    from app.models.crm import LeadStatus

    assert len(list(LeadStatus)) == 7
    token, _ = await _ds_tenant(client, "Boundary DS", "boundaryds@example.com")
    r = await client.get("/api/v1/medical-tourism/patient-leads", headers=_h(token))
    assert r.status_code == 200 and r.json()["total"] == 0  # the other vertical is separate and unaffected
