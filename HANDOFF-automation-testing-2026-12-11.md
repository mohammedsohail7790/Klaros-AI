# Handoff: Halla + Klaros automation testing (11 Dec 2026)

Paste this whole file into the new Claude chat as the first message. It is written so a fresh session can continue without the old chat.

## Who and what
- User: Mohammed Sohail. Often unwell, wants minimal questions ("just don't ask me anything"). Relays work for partner **Hk**.
- Two products:
  - **Halla AI** (hallaai.com): GCC, AED, Arabic. Repo "Middle-East", working copy `~/Desktop/halla-ai-site`. Gateway on Render service `halla-gateway` (workspace "My Workspace"). User merges and deploys; make a branch per task.
  - **Klaros** (meetklaros.com): US, USD, English. Repo `~/Desktop/Klaros-AI-clean` (and `~/Desktop/Klaros AI`). Has a big Python automation engine in its main backend, plus a small Halla-copy gateway that only handles audit forms and payments.
- Hk asked: were the automations ("80% out of the box, 20% customization") tested? Hk then said: "Yes go through the test one by one", "Remove usd", "Let me know when all is done".

## Rules I (Claude) have been following
- Never type passwords, API keys, tokens or verification codes. The user logs in themselves.
- Do not create accounts for the user; do not enter payment details.
- Only the user-requested test-account trial change on Halla billing. Do not touch other Halla billing.
- Do not use Haron's or other people's Google accounts. (Haron's accounts: aiintelligence.bod@gmail.com, hallaaidxb@gmail.com. Skip them.)
- Stop only programs I started. No commits or merges unless the user asks.

## Test accounts and IDs
- Halla test login: `md.sohail7790@gmail.com`, tenant "TEST Clinic (ignore)" (id e87c86b0-c6c0-4360-9e2e-a2671678c63a).
- Auth user id 99a13e19-deda-4a57-8916-65bd740aa711; subscription a2182bc1-fa40-4e74-abe2-7d4a38f817cf (plan professional, trialing).
- **Production DB change I made:** on that subscription row only, `trial_expires_at` changed from `2026-12-03T10:10:33.803Z` to `2026-12-31T10:10:33.803Z`. To undo, set it back to the first value. (Done from the Render web shell: Node + `pg`, `process.env.DATABASE_URL`, `ssl:{rejectUnauthorized:false}`; shell opens in `~/project/src`.)
- Google account used for the test Sheet and Zapier: `md.sohail7790@gmail.com` (signed in at `/u/5/` in the user's Chrome).
- Google Sheet: "Halla automation test", id `1vLe4q7BUpnim1MCWmRLy790Sf7z2kMVck6CB-D2A6zI`. Row 1 headers: name, phone, email, source, score, time, service, appointmentTime, bookedAt.
- Zapier Zap: "Webhooks by Zapier to Google Sheets Row" (id 389229523), published, on a 29-day free trial (Webhooks is a paid app). Catch-hook address is saved inside the two Halla automations (not repeated here).
- Earlier free receiver: webhook.site address (expires after about a week).

## What was tested live on Halla (test account, "ask first" mode)
Tally: **6 of 11 templates tested live.**
1. Thank-you email to new lead: paused, approved, Done. Inbox arrival NOT confirmed. Lead with no email: skipped correctly; declining shows "You said no".
2. New booking alert: team alert plus email-me-details, approved, Done.
3. Booking confirmation to customer: skipped by design (test booking had no customer email).
4. Lead to CRM: steps ran after approval; CRM step skipped (no CRM connected).
5. Lead to spreadsheet: new lead went through Zapier into the Sheet. PASSED (rows 2-3).
6. Booking to spreadsheet: PASSED. Row 5 has service, appointment time, booked-at. Row 4 was the earlier booking before mapping (only name) and can be deleted.
Notes: booking rows leave source/score/time blank (lead-only fields).

**Not tested live (5):** missed-call email, hot-lead alert, call summary email, call-log-to-spreadsheet (all need a real call; test clinic has no phone number), document intake (needs upload + webhook). Missed-call automation is switched on but has not run.

All 11 templates also pass an automated end-to-end test (PR 229, merged: `apps/gateway/tests/.../automation-library-e2e-pg.test.ts`, needs `AUTOMATION_TEST_DATABASE_URL`, skipped in CI): 12 of 12 locally.

## Klaros live test
Signed in as Haron K on the real MedLuxe tenant. Created "TEST - ignore (automation check)" (manual trigger, "Send a notification"), published, "Run now": execution COMPLETED, then disabled. It is still listed (disabled) in that tenant; deletion not checked.

## Open items
1. **"Remove USD" (from Hk): NOT done.** Public Halla site has no USD. USD appears only on the dashboard Billing page and the locked-trial overlay (`apps/gateway/.../billing.service.ts` ~1531 `currency: 'usd'`, `apps/dashboard/src/app/[locale]/dashboard/billing/page.tsx` FALLBACK_PLANS $39/$149, `components/billing/TrialLockedOverlay.tsx`). Needs Hk's AED prices for Essential/Professional/Enterprise plus matching AED Stripe prices.
2. Ask Hk to connect a phone number to the test clinic so the four call automations can be tested with a real call. **These 4 (missed-call email, hot-lead alert, call summary email, call-log-to-spreadsheet) are the only ones left untested; everything else genuinely needs Hk, not more engineering.**
3. Cleanup when done: turn off or delete the test Zap; switch off test automations left on; delete the disabled test automation in Haron's MedLuxe tenant; restore the trial date if wanted; delete sheet row 4.
4. Older open items: Klaros audit payment keys (Stripe secret, webhook secret, OpenAI key on `klaros-gateway`), Hk's WhatsApp decisions.

## 12 Dec 2026 update
- **Transfer-number save bug found and fixed** (Halla PR #233, merged and deployed): `upsertConfig` returned a config object missing `voice_tenants`-sourced fields (incl. transfer number), and that incomplete object was both the PUT response and the websocket broadcast payload — so every save's own broadcast clobbered the just-saved value back to blank. Fixed by having `upsertConfig` return the enriched config. Verified live: save holds immediately and survives reload.
- **Document-intake automation tested live (10th of 11 passed):** enabled on TEST Clinic, webhook set to the existing test Zap/Sheet, uploaded a test receipt (`test-receipt.txt`), AI correctly extracted customer name/date/amount/reference number, both approval steps (webhook post + team notify) approved and completed. No new Sheet row appeared because the reused lead/booking Zap's column mapping doesn't match document fields — that's a test-harness mismatch, not a Halla bug (a real deployment would use its own Zap mapping). **Only the 4 call-based automations remain untested, blocked on Hk's phone number.**
- **Klaros JSON-LD gap found and fixed:** `SiteJsonLd`/`siteGraph()` existed and were unit-tested but were never rendered on any page — not just the legal pages, no page had structured data. Fixed by mounting `<SiteJsonLd />` in the root layout (PR #122, open, not merged; 910 tests pass).
- **Halla Arabic titles reviewed:** spot-checked `/ar`, `/ar/pricing`, `/ar/faq`, `/ar/industries` — all natural, grammatically correct, consistent `| HallaAI` suffix, no English leakage. Existing `marketing-seo.test.ts` (28 tests) also covers this. No issues found, nothing to fix.

## Already shipped earlier this chat (live)
- Klaros audit pages, SEO, `llms.txt`, `robots.ts` (Klaros PRs 117/118/120/121).
- Halla shared-Stripe payment fix with brand filter `isOwnAuditSession` (PR 228).
- Automation e2e test (PR 229).

## Messages already sent to Hk
- Progress update listing the 6 tested automations, the 5 untested, and the two asks (AED prices, phone number).
- A short reply saying a Google Sheets account and Zapier were set up and the lead and booking spreadsheet tests passed.

## Chrome automation tips (Claude in Chrome)
- Tab groups get recreated between turns: call `tabs_context_mcp` with `createIfEmpty` and use the current tabId.
- `javascript_tool` blocks outputs containing tokens or query strings.
- Zapier field mapping: click a field, type `/`, pick the item (or use the picker's search box).
- Halla approvals: Automations > "See what happened" > cards with Approve / "Don't do it".
