# Halla AI: Google app verification prep (25 Nov 2026)

Goal: remove the "Google hasn't verified this app" warning clients see when they connect Google Calendar.
Google account to use: Hk's (owner of the OAuth project). Most of this needs Hk or someone with access to that Google Cloud project.

## 1. What the app asks for (live since the 25 Nov deploy, PR #204)

| Permission | Why |
|---|---|
| `openid`, `email` | Show which Google account is connected |
| `https://www.googleapis.com/auth/calendar.events` | Check free times, create, move and cancel appointments the AI books on the client's primary calendar |

Removed: the full `calendar` scope. The code never used it. Only events on the `primary` calendar are touched.
`calendar.events` is a "sensitive" scope: it needs verification but not the paid security assessment that "restricted" scopes need.

## 2. Reason text to paste into the Google form

"Halla AI is an AI phone receptionist for businesses. When a caller asks to book, move or cancel an appointment, Halla checks the business owner's Google Calendar for free times and creates, updates or deletes the matching event. We use calendar.events because we only read and change events on the connected primary calendar. We do not need access to calendar lists, settings or sharing. Data is used only to provide this booking feature to the account owner."

## 3. What Google will ask for, and where we stand

| Item | Status |
|---|---|
| Homepage on a domain we own (hallaai.com) | Live |
| Privacy policy page | Live, but has **no Google section** (see gaps) |
| Domain verified in Google Search Console | Unknown, Hk to check |
| App name, logo, support email on the consent screen | Hk to check in Google Cloud, OAuth consent screen |
| Authorized redirect URI matches the gateway callback | Hk to check (set by `GOOGLE_REDIRECT_URI` on Render) |
| Screen recording of the connect flow | Not done (see section 5) |
| Reason for each permission | Section 2 above |

## 4. Gaps found in our own product (fix before applying)

1. **Privacy policy has no Google wording.** Google requires a statement that our use of Google data follows the Google API Services User Data Policy, including the Limited Use rules (only used to give the booking feature, not sold, not used for ads, not used to train general AI models). Needs a short added section on the Privacy page.
2. **Disconnect does not revoke at Google.** `disconnect()` in `calendar.service.ts` clears the tokens on the tenant row and marks the connection `disconnected`, but it does not call Google's revoke endpoint, and the refresh token stays in the `calendar_connections` row. Reviewers and security-minded clients expect disconnect to delete the stored token and revoke it.
3. **Token storage.** The code stores access and refresh tokens as plain text columns (no app-level encryption seen). The database encrypts at rest, but a reviewer may ask. Worth encrypting the refresh token.
4. **Data retention wording.** Privacy page should say what calendar data we keep (we keep appointment records for the booking log) and that deleting the account removes it.

Items 1 to 3 are code and site changes I can do in separate PRs, with your approval.

## 5. Screen recording checklist (2 to 3 minutes)

1. Open the dashboard, Integrations, Google Calendar, Connect.
2. Show the Google consent screen with the app name and the single calendar permission.
3. Approve, show the dashboard saying connected.
4. Make a booking (test call or the booking test) and show the event appearing in Google Calendar.
5. Disconnect and show the status changing.
Needs a working booking path, which depends on the phone line test.

## 6. Order of work

1. I fix gaps 1 and 2 (privacy section, revoke and delete token on disconnect), then 3.
2. Hk checks Search Console, consent screen details and redirect URI.
3. Record the video.
4. Hk submits the verification form in Google Cloud. Google usually replies within a few days to a few weeks and may ask follow-up questions.
