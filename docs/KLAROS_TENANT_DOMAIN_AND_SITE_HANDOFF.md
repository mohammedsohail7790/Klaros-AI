# How a tenant's domain, website and business run on Klaros (handoff brief)

Written from the Medluxe Travel setup (domain at GoDaddy). The Clean Room tenant follows the same pattern. Replace `<domain>` with the tenant's domain.

## 1. The mental model
- Klaros is ONE multi-tenant product. A tenant (e.g. Medluxe, Clean Room) is a workspace inside it, not a separate deployment. Do not build a separate app or repo per business.
- The website is hosted BY Klaros (frontend on Vercel, backend on Render). GoDaddy only holds the domain and DNS records. GoDaddy hosts nothing.
- Visitors reach `www.<domain>` -> GoDaddy DNS -> Vercel (project `klaros-ai-frontend`) -> Klaros `proxy.ts` looks up the host and serves that tenant's published site.
- The site's contact/quote form posts to Klaros (`/api/v1/public/leads/<tenant>`), so each enquiry becomes a lead in that tenant's CRM and triggers the tenant's automation crew.

## 2. Publishing the website (in the Klaros UI)
1. Sign in to meetklaros.com as the tenant owner -> **Website** page -> card **"Your own site and domain"**.
2. **Upload a site**: a flat zip (or HTML files) with `index.html` at the root. Static files only (HTML/CSS/JS/images). No server code.
3. **Publish** the uploaded version. Updating later = upload a new zip -> Publish (each upload is a new version; unpublish is available).
4. If no site is published, the domain shows "This website could not be found". That is expected.

## 3. Connecting the GoDaddy domain
1. In the same card, **add domain** `www.<domain>`. Status starts at `WAITING_FOR_DNS` and Klaros shows the exact records.
2. In GoDaddy -> DNS, add (one at a time):
   - `CNAME  www  ->  cname.vercel-dns.com`
   - `TXT  _klaros-verify.www  =  <token Klaros shows for this domain>` (proves ownership)
3. A background sweeper in the backend checks every 60s: verifies the TXT, registers the domain with Vercel, and tracks the edge status. Result: status `VERIFIED` + edge `LIVE`, HTTPS automatic.
4. Do NOT touch existing MX/SPF/DKIM/DMARC records (the domain's email, e.g. Proton, depends on them).
5. The apex (`<domain>` without www) is NOT handled yet; it keeps pointing wherever it pointed before. Either redirect apex -> www in GoDaddy, or treat apex support as future work.
6. DNS is manual by design (no auto-DNS yet). Whoever owns the GoDaddy login must add the records.

Backend env on Render that makes this work: `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` (already set; shared by all tenants).

## 4. Email for the domain (optional but needed for the business)
- Outgoing mail goes through Brevo. In Brevo: authenticate `<domain>` (two `brevo1/brevo2._domainkey` CNAMEs + `TXT @ brevo-code:...`), then add the sender `info@<domain>`.
- Render env `BREVO_FROM_EMAIL=info@<domain>` sets the From address.
- Replies: Reply-To uses `r-<token>@reply.<domain>`; `MX reply -> inbound1/2.sendinblue.com`; Render env `INBOUND_REPLY_DOMAIN`, `INBOUND_EMAIL_WEBHOOK_SECRET`; replies show in the Klaros **Replies** page. These env vars are global per backend, so a second tenant needs a deliberate decision, not a copy-paste.

## 5. How the business is managed
- Everything operational lives in the tenant's Klaros workspace: Leads/CRM, Replies, Approvals, Marketing, Providers/vendors, Website.
- An **operating crew** of AI agents (created from playbooks in `backend/app/services/operating_crew.py`) runs departments on schedules or events (lead qualification, follow-up, marketing, onboarding, etc.). Sensitive actions (sending, publishing, referrals) queue for human approval; the owner clears them in **Approvals**.
- New tenant pipeline: create tenant -> setup plan/checklist -> provision crew -> upload + publish site -> attach domain -> connect email. Do not tick setup attestations (agreements signed, domain owned, etc.) unless the owner confirms they are true.
- Vertical-specific logic (e.g. medical tourism) must stay in extensions. Do not hardcode a business name in generic code.

## 6. Rules the other Claude should follow
- Do not commit or push without the owner's explicit say-so; production deploys from `origin/main` (Vercel auto, Render sometimes manual).
- Publishing a site version needs the owner's explicit "publish version N".
- Never solve CAPTCHAs, never read API-key pages, never enter passwords for the user.
- Clean Room-specific questions (services, pricing, service area, brand) must come from the owner; do not copy Medluxe's travel/clinic content.
