#!/usr/bin/env bash
# Step A — register Klaros's webhook with Halla.
#
# BEFORE running: copy your Halla API key (it starts with sk_calliq_) to the clipboard.
# The key is read from the clipboard and is never printed or written to a file.
# The signing secret Halla returns is copied to the clipboard (never printed).
# Prints only the webhook id and the active flag.
set -u

KLAROS_TENANT_ID="4f5f6d5f-0ab0-4fbb-b8d7-2595277d0351"
URL="https://klaros-backend.onrender.com/api/v1/webhooks/halla/${KLAROS_TENANT_ID}"   # no trailing slash

KEY="$(pbpaste | tr -d '[:space:]')"
case "$KEY" in
  sk_calliq_*) ;;
  *) echo "STOP: the clipboard does not hold a Halla API key (it should start with sk_calliq_). Copy it again."; exit 1;;
esac

BODY="$(python3 - "$URL" <<'PY'
import json, sys
print(json.dumps({
    "name": "Klaros",
    "url": sys.argv[1],
    "events": ["lead.created", "lead.updated", "lead.qualified", "lead.escalated",
               "call.completed", "appointment.confirmed", "appointment.rescheduled", "appointment.cancelled"],
}))
PY
)"

RESP="$(curl -s -m 60 -X POST "https://gateway.hallaai.com/api/v1/webhooks" \
  -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d "$BODY" -w $'\n%{http_code}')"
unset KEY
CODE="${RESP##*$'\n'}"
JSON="${RESP%$'\n'*}"

printf '%s' "$JSON" | HTTP_CODE="$CODE" python3 -c '
import json, os, subprocess, sys
code = os.environ["HTTP_CODE"]
try:
    r = json.load(sys.stdin)
except Exception:
    print("HTTP", code, "- the response was not JSON. Nothing was copied."); sys.exit(1)
d = r.get("data") if isinstance(r.get("data"), dict) else r
if not (200 <= int(code) < 300):
    err = r.get("error") if isinstance(r.get("error"), dict) else {}
    print("HTTP", code, "- Halla refused the request:", str(err.get("message") or r.get("message") or "no message")[:200])
    sys.exit(1)
secret = d.get("secret")
if isinstance(secret, str) and secret:
    subprocess.run(["pbcopy"], input=secret.encode(), check=True)
    print("Signing secret copied to the clipboard (not printed).")
else:
    print("No signing secret in the response. Response fields:", ", ".join(sorted(d.keys())))
print("webhook id :", d.get("id"))
print("active     :", d.get("active", d.get("isActive")))
'
echo "Registered URL: ${URL}"
