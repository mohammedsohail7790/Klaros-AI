# End to end: youcleanroom.com on Klaros (Clean Room tenant)

Read `KLAROS_TENANT_DOMAIN_AND_SITE_HANDOFF.md` first for the model. This file is the concrete runbook for `youcleanroom.com` (DNS at GoDaddy). Same pattern as Medluxe Travel / `www.medluxetravel.com`.

Hosting reminder: GoDaddy is only the registrar/DNS. Klaros (Vercel frontend + Render backend) serves the site. Do not buy GoDaddy hosting or point the domain at GoDaddy site builders.

## Step 0. Preconditions (check, don't assume)
- Clean Room is a tenant (workspace) inside Klaros at https://meetklaros.com. Confirm the owner can sign in and see the Clean Room workspace. Create the tenant through the normal Klaros signup/new-tenant flow if it doesn't exist; never a separate deployment or repo.
- The owner (not Claude) signs in and holds the GoDaddy login. Claude may drive a browser the owner has already signed in, but never types passwords or solves CAPTCHAs.
- Check what youcleanroom.com currently points to in GoDaddy DNS (apex and www) and what email, if any, uses the domain (MX records). Record this before changing anything.

## Step 1. Build the site (static only)
- Flat folder: `index.html` at the root, plus css/js/images. No server code, no inline-script restrictions unknown, so keep JS in separate files.
- Content must come from the owner: services, pricing, service area, brand, claims. Do not reuse Medluxe's travel/clinic copy.
- Contact/quote form must POST to Klaros so enquiries become leads: `POST https://klaros-backend.onrender.com/api/v1/public/leads/<tenant>` with the consent field. Copy the exact payload shape from the published Medluxe site's form (see `backend/app/api/v1/public_leads.py`) and use Clean Room's tenant identifier.
- Zip it flat (index.html at zip root, not inside a subfolder).

## Step 2. Upload and publish in Klaros
1. meetklaros.com -> Clean Room workspace -> **Website** -> card "Your own site and domain".
2. **Upload a site** -> select the zip -> upload. Review.
3. **Publish** only when the owner says "publish version N". Updates later = upload new zip -> Publish (new version each time).

## Step 3. Attach the domain
1. In the same card add domain **www.youcleanroom.com**. Status = `WAITING_FOR_DNS`; Klaros displays the exact TXT value (`klaros-...`). Use that value, do not invent one.
2. In GoDaddy -> My Products -> youcleanroom.com -> DNS, add one record at a time:
   - Type CNAME, Name `www`, Value `cname.vercel-dns.com`
   - Type TXT, Name `_klaros-verify.www`, Value = token shown by Klaros
   - If a `www` record already exists (e.g. parked / Domain Forwarding / A record), replace it only after noting its old value. Remove GoDaddy "Domain Forwarding" for www if present, it conflicts.
3. Wait up to a few minutes. Backend sweeper (every 60s) verifies the TXT, registers the domain with Vercel; expect status `VERIFIED` and edge `LIVE` with working HTTPS.
4. Open https://www.youcleanroom.com and confirm the Clean Room site loads (if "This website could not be found", nothing is published yet).
5. Apex (`youcleanroom.com`) is not served by Klaros yet. Simplest: GoDaddy forwarding of apex -> `https://www.youcleanroom.com` (forwarding applies to apex only; make sure www remains the CNAME). Say so to the owner; don't claim apex works natively.
6. Do not touch MX/SPF/DKIM/DMARC records.

## Step 4. Email (needed for lead replies and follow-ups)
- Brevo: authenticate youcleanroom.com (the DKIM CNAMEs `brevo1/brevo2._domainkey` and `TXT @ brevo-code:...` shown by Brevo's wizard), then add sender e.g. `info@youcleanroom.com`.
- WARNING: Render env vars `BREVO_FROM_EMAIL`, `INBOUND_REPLY_DOMAIN`, `INBOUND_EMAIL_WEBHOOK_SECRET` are global to the shared backend and currently set for Medluxe (`info@medluxetravel.com`, `reply.medluxetravel.com`). Do NOT overwrite them for Clean Room. Per-tenant sender/reply-domain support must be checked in code (`communications/email_config.py`) and, if missing, added as a small generic change, with the owner's approval. Until then Clean Room mail goes out from the existing platform sender.
- Never read Brevo's API keys page.

## Step 5. Run the business
- Leads land in Clean Room's CRM (Leads page); replies show in Replies; approvals in Approvals.
- Provision the Clean Room operating crew through the tenant's setup plan (generic crew; no vertical-name branching in generic code). Review each agent's schedule and keep sending/publishing on human approval at first.
- Setup checklist attestations (domain owned, agreements signed, etc.) are ticked only if the owner says they're true.

## Step 6. Verify (report real results)
- `https://www.youcleanroom.com` loads over HTTPS and shows the published version.
- Submit a test enquiry through the form; confirm a lead appears in Clean Room's CRM (and mark/delete the test lead afterwards).
- Domain status in Klaros = VERIFIED / edge LIVE.
- Tell the owner anything not working (apex, email sender) rather than glossing over it.

## Hard rules
- No commits/pushes without the owner's explicit instruction. Production deploys from `origin/main`.
- Publishing needs the owner's explicit go-ahead.
- Never enter passwords, solve CAPTCHAs, or read API-key pages.
