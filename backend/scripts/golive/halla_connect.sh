#!/usr/bin/env bash
# Step B — connect your Klaros company to Halla (run AFTER halla_register_webhook.sh).
#
# BEFORE running: the Halla signing secret must still be on the clipboard (the registration
# script put it there). You will be asked to type, hidden:
#   - your Klaros company slug, email and password (to sign in to Klaros), and
#   - your Halla API key (paste it when asked).
# Nothing secret is printed or saved. The clipboard is cleared at the end.
set -u

API="https://klaros-backend.onrender.com"
HALLA_TENANT_ID="f90e10ca-e975-4bf6-bc8d-97d7318cd9da"

SECRET="$(pbpaste | tr -d '[:space:]')"
if [ -z "$SECRET" ] || [[ "$SECRET" == sk_calliq_* ]] || [ "${#SECRET}" -lt 16 ]; then
  echo "STOP: the clipboard does not look like the Halla signing secret. Run halla_register_webhook.sh first (it copies the secret)."
  exit 1
fi

printf "Klaros company slug: "; read -r SLUG
printf "Klaros email: "; read -r EMAIL
printf "Klaros password (hidden): "; read -rs PASS; echo
printf "Halla API key (hidden, paste, press Enter): "; read -rs KEY; echo
case "$KEY" in sk_calliq_*) ;; *) echo "STOP: that is not a Halla API key (should start with sk_calliq_)."; exit 1;; esac

LOGIN_BODY="$(SLUG="$SLUG" EMAIL="$EMAIL" PASS="$PASS" python3 -c 'import json,os;print(json.dumps({"organization_slug":os.environ["SLUG"],"email":os.environ["EMAIL"],"password":os.environ["PASS"]}))')"
unset PASS
TOKEN="$(curl -s -m 60 -X POST "$API/api/v1/auth/login" -H 'Content-Type: application/json' -d "$LOGIN_BODY" \
  | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("access_token",""))
except Exception: print("")')"
unset LOGIN_BODY
if [ -z "$TOKEN" ]; then echo "STOP: Klaros sign-in failed (check slug, email, password)."; exit 1; fi

CONNECT_BODY="$(HID="$HALLA_TENANT_ID" KEY="$KEY" SEC="$SECRET" python3 -c 'import json,os;print(json.dumps({"halla_tenant_id":os.environ["HID"],"api_key":os.environ["KEY"],"signing_secret":os.environ["SEC"]}))')"
unset KEY SECRET
echo "Connecting (Klaros will now call Halla's health endpoint; this can take up to ~30s)..."
curl -s -m 120 -X PUT "$API/api/v1/business-builder/workforce/halla/connection" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "$CONNECT_BODY" \
  | python3 -c 'import json,sys
try:
    r=json.load(sys.stdin)
except Exception:
    print("The response was not JSON."); sys.exit(1)
print("status  :", r.get("status"))
print("message :", str(r.get("message"))[:200])'
unset CONNECT_BODY TOKEN
pbcopy < /dev/null
echo "Clipboard cleared."
