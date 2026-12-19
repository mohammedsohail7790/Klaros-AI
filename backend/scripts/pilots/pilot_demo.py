"""Local synthetic pilot demo runner: drives BOTH pilots end to end through a locally running Klaros API.

    python -m scripts.pilots.pilot_demo [--base http://127.0.0.1:8000]

It registers a fresh, clearly synthetic tenant per pilot (example.com addresses), enables the module, creates the DEMO set through
POST /api/v1/pilots/{key}/demo/seed, and then verifies the result against the readiness endpoint. It REFUSES any base URL that is not
localhost, never reads or prints a secret, and calls nothing but the Klaros API you point it at. No external network is used by the demo
itself: Halla, payment providers, suppliers and carriers are never contacted.

Exit status 0 only if every check passes.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
results: list[bool] = []


def check(name: str, ok: bool, extra: str = "") -> None:
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f" {extra}" if extra else ""))


class Api:
    def __init__(self, base: str) -> None:
        host = urllib.parse.urlparse(base).hostname
        if host not in LOCAL_HOSTS:
            raise SystemExit(f"refusing to run against '{host}': the synthetic demo only runs against a local Klaros")
        self.base = base.rstrip("/")
        self.token: str | None = None

    def call(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        headers = {"content-type": "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        req = urllib.request.Request(self.base + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                raw = r.read()
                return r.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except ValueError:
                return e.code, {}


def run_pilot(base: str, key: str, label: str) -> None:
    api = Api(base)
    tag = uuid.uuid4().hex[:6]
    status, j = api.call("POST", "/api/v1/auth/register", {"organization_name": f"Synthetic {label} {tag}", "full_name": "Demo Owner", "email": f"demo-{key}-{tag}@example.com", "password": "Demo-Pass-" + tag + "1!"})
    if status != 201:
        raise SystemExit(f"could not register a synthetic tenant ({status}); is the local API running with its registry seeded?")
    api.token = j["tokens"]["access_token"]
    check(f"[{key}] module enabled", api.call("POST", f"/api/v1/business-builder/modules/{key}/enable")[0] == 200)
    before = api.call("GET", f"/api/v1/pilots/{key}")[1]
    check(f"[{key}] before the demo: engineering READY, production BLOCKED", before["dimensions"]["ENGINEERING_READY"]["status"] == "READY" and before["dimensions"]["PRODUCTION_READY"]["status"] == "BLOCKED")
    status, seeded = api.call("POST", f"/api/v1/pilots/{key}/demo/seed")
    check(f"[{key}] demo created", status == 200 and seeded.get("already_seeded") is False, str(status))
    check(f"[{key}] second run is a no-op", api.call("POST", f"/api/v1/pilots/{key}/demo/seed")[1].get("already_seeded") is True)
    after = api.call("GET", f"/api/v1/pilots/{key}")[1]
    d = after["dimensions"]
    check(f"[{key}] reported DEMO_ONLY (business data and knowledge), never READY", after["status"] == "DEMO_ONLY" and d["BUSINESS_DATA_READY"]["status"] == "DEMO_ONLY" and d["KNOWLEDGE_READY"]["status"] == "DEMO_ONLY")
    check(f"[{key}] workforce BLOCKED and production BLOCKED, each with reasons", d["WORKFORCE_READY"]["status"] == "BLOCKED" and d["PRODUCTION_READY"]["status"] == "BLOCKED" and d["PRODUCTION_READY"]["reasons"])
    check(f"[{key}] demo banner present", "DEMO / SYNTHETIC" in (after.get("demo_label") or ""))
    journey = seeded["summary"]["journey"]
    check(f"[{key}] journey cases recorded", len(journey) >= 5, f"({len(journey)} cases)")
    for case in journey:
        print("      ", {k: v for k, v in case.items() if v is not None})


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8000")
    args = ap.parse_args()
    run_pilot(args.base, "medical_tourism", "Medical Tourism")
    run_pilot(args.base, "dropshipping", "Dropshipping")
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
