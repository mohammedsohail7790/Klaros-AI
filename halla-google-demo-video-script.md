# Halla AI: Google verification demo video script (updated 11 Dec 2026)

Goal: a 2 to 3 minute screen recording, uploaded to YouTube as **Unlisted**, that Google's reviewer can follow without asking us anything. The link goes in Google Cloud, Data Access, "YouTube link".
Companion to `halla-google-verification-prep.md` (scopes: `openid`, `email`, `calendar.events`).

Status: everything below has been dry-run on the TEST workspace (28 Nov): connect, unverified-app and consent screens, booking, reschedule, cancel, disconnect plus revoke. Branding is verified and published, so the logo should show on the consent screen. What is left: record, upload, Hk adds the link and submits.

## What Google checks in the video

1. The OAuth consent screen is shown **in English**, with the app name "Halla AI" and the permissions list.
2. The browser **address bar is visible** while the consent screen is up, so the reviewer can see the `client_id=885682500627-...` in the address.
3. The "Google hasn't verified this app" screen appears and is shown (Google says this is expected).
4. The user grants access, and the video shows exactly **what the app does with `calendar.events`**: creates, changes and deletes events (and reads free times when booking). Nothing else.
5. Only test data. A test Google account, a test workspace, no real client names, no passwords on screen.
6. The video must cover **every OAuth client** in the project. We have one: "Halla AI Gateway".

## Before you press record (10 minutes)

- Use the **test Google account** that was used for the dry runs (md.sohail7790@gmail.com in this Chrome is the `/u/5` profile). Check which account the Connect step signs in with before recording. Gmail plus addresses will not work.
- Make sure Halla is **not** already authorised for that account (Google Account, Security, Third-party access): the dry run ended with it removed, so the consent screen will appear.
- Use the **TEST workspace**, not a real client's tenant, signed in as its **owner** (the test button is owner only). Google Calendar must show **Connect** (not connected).
- Delete old test bookings first so the date is predictable. "Add test appointment" books **two days from now at 2 PM** local time and moves to the next free day if the slot is taken.
- **Time zones:** the workspace is on India time and the Google calendar displays GMT, so 2 PM shows as 8:30 AM in Google. Either say so in the voice-over ("my calendar is set to GMT, so the time looks different") or change the calendar's display time zone first.
- Browser language English, window at normal size, bookmarks bar hidden, notifications off.
- Open two tabs: the Halla dashboard (English, `hallaai.com/en/dashboard`) and `calendar.google.com` for the test account.
- Record the whole screen with QuickTime (Cmd+Shift+5) with the microphone on. Say the voice lines in plain English. Do a full practice run first.

## Script (about 2:45)

| Time | On screen | Say (voice) |
|---|---|---|
| 0:00 | Halla dashboard, the signed-in test workspace | "This is Halla AI, an AI phone receptionist for businesses. This video shows how we use Google Calendar permissions. I'm in a test workspace with a test Google account." |
| 0:15 | Dashboard, Integrations, Google Calendar shows not connected, click Connect | "The business owner opens Integrations and chooses Google Calendar. It is not connected yet. I click Connect." |
| 0:30 | Google sign-in or account chooser opens. **Keep the address bar in frame and pause 2 seconds** so the `client_id` is readable | "This takes me to Google's own sign-in. Notice the address bar: this is the OAuth client for Halla AI." |
| 0:45 | "Google hasn't verified this app" screen. Click **Advanced**, then **Go to Halla AI (unsafe)** | "Because our calendar permission is still in verification, Google shows its standard unverified-app screen. This is expected. I continue." |
| 1:00 | Consent screen: app name "Halla AI", the logo and the list of permissions. **Pause 4 seconds, do not scroll.** Tick the box for viewing and editing events on your calendars | "Halla AI asks for three things: to know which account I am, my email address, and permission to view and edit events on my calendar. That last one is the only calendar permission we ask for." |
| 1:20 | Click Continue or Allow. Back in Halla, status shows **Connected** with the Google email | "I allow it. Halla shows the calendar is connected." |
| 1:30 | Halla Calendar page, owner card **Add test appointment**, click it. The appointment appears in the list | "Now the real use. When a caller books, Halla checks the calendar and creates the appointment. To show it without a phone call, the workspace owner has a test button that creates a booking the same way the AI receptionist does." |
| 1:50 | Switch to the Google Calendar tab, refresh (the event can take a few seconds), show the event | "In Google Calendar, the appointment appears. Halla created this event, on the primary calendar only." |
| 2:05 | Back in Halla Calendar, **Reschedule** the test appointment, then show Google Calendar updated | "If the caller changes the time, Halla updates the same event." |
| 2:20 | Halla Calendar, **Cancel** the appointment, show it gone from Google Calendar | "If they cancel, Halla deletes it. That is everything we do with calendar events." |
| 2:30 | Integrations, Google Calendar, click **Disconnect**. Wait about 4 seconds for the badge to change to Connect | "The owner can disconnect at any time. Halla stops accessing the calendar and revokes the access with Google." |
| 2:45 | Closing, same screen | "We only use calendar data to book, move and cancel appointments for the account owner. We do not use it for ads, we do not sell it, and we do not use it to train general AI models." |

Trim to fit under 3 minutes. Do not speed up or edit out the unverified-app screen or the consent screen.

## After recording

1. Upload to YouTube, visibility **Unlisted**, title "Halla AI Google Calendar permission demo".
2. Check the video plays when signed out.
3. Paste the link into Google Cloud, Data Access, "YouTube link", then Save. (Needs Hk's login, authuser may differ from before: check which Chrome profile is Hk's.)
4. Hk clicks Prepare for verification, fills the form and accepts the policy confirmations himself.

## Things to watch

- After Disconnect, check myaccount.google.com permissions for the test account: "Halla AI" should be gone (it was on the 28 Nov dry run).
- The unverified-app warning names Hk's account as the developer. That is expected. Do not hide it.
- Google may reply asking for a changed video. Keep the raw recording.
