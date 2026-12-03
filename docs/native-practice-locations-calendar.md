# Practice locations, directions and calendar

Captains can choose a listed tennis club and enter a court when creating, copying or editing a practice. The picker puts the signed-in account's saved Home and Favorite clubs first. Other location preserves a manually entered address. Choosing another club clears the old court; switching back to Other location restores the unsaved manual address while the form stays open.

The existing practice `facility` field stores the listed club, street address and optional court. Cards display the club and court compactly. Existing manual locations and the review, save, conflict and interrupted-write recovery flows remain intact. This adds no database migration or new court provider.

## Player RSVP

Directions & calendar opens from the selected open practice. It checks the current practice before showing its details and again before opening Maps or Google Calendar. A changed practice requires another explicit choice. Apple and Google Maps use only an exact match to the existing listed-club catalog; manual locations do not receive guessed directions.

Apple Calendar opens an ICS file and Google Calendar opens an event template. Both contain one occurrence with the practice title, date, time, location and shared practice focus. Private RSVP notes, invitee names, rosters, public invitation tokens and session credentials are excluded. Missing end times use the existing 90-minute fallback, capped at 23:59, with the chosen end time explained. Invalid or missing start times disable calendar actions.

The user completes saving in the calendar app. Times are local/floating, so the review asks the user to check their calendar's time zone. Later practice changes do not sync automatically. Opening these actions never sends an RSVP. Returning preserves an unsent note and the underlying chat draft. Cancelled practices retain an unsent note read-only. Back stays available during reads; closing or changing accounts invalidates late responses.

## Private calendar file

`POST /api/mobile/practices/calendar.ics` uses the existing verified-player authentication and practice-access checks. It accepts an exact event ID and revision plus validated team scope. An open, accessible practice with valid times receives an opaque, AES-GCM encrypted two-minute ticket. The key is derived with a purpose-specific domain from the existing server-only service key; no new secret or persistent grant is created.

`GET` accepts only that ticket, validates its integrity and expiry, and repeats the current account/team/practice access and revision checks before returning one escaped calendar event. Changed, closed or revoked practices fail closed. Responses are private and non-cacheable. The file URL carries a short-lived bearer grant, not a session token, and is not saved in app storage. No new polling, cron, paid service or native calendar permission is introduced.

The endpoint also has an exact-path exception in the existing ordered Next.js referrer-header rules. The production smoke check caught the site-wide policy overriding the handler's header; the exception preserves `no-referrer` on the real compiled response while leaving the public default and other security headers intact.

## Verification and release

Synthetic units and API checks cover access, revisions, expiry, malformed inputs, ticket tampering, Unicode scope limits, private-field exclusion and cross-account responses. The production native bundle is exercised in Chromium and WebKit at 320 and 390 pixels with enlarged text. Scenarios include create/edit/copy, Home and Favorites, manual addresses, changed venues, calendar handoffs, late responses, Back, cancelled practices and draft retention. External services are stubbed; these checks do not send real messages, save calendar events or create production practices.

The calendar API must be available before native upload. The first-party API release probe requires this route to reject an unauthenticated POST with 401, preventing upload against a backend where it is missing. A physical iPhone check must still complete an Apple Calendar import and confirm the saved time/location. Public iOS review and Android distribution remain separate from this internal testing release.

## Release checkpoint — December 3, 2026

The calendar API is live from PR #1885, production commit `b49d7ec51263caacda46c059db38ca6376322eb6`. All six backend CI checks passed before the Git merge and single production deployment. A bounded live smoke confirmed sign-in, current team-access denial for an unlinked account, and private download headers. The temporary ordinary QA account was removed; no practice or message was written. A short deployment-scoped runtime-log query returned no matching calendar errors.

TestFlight **1.0 (366)** is `VALID`, `INTERNAL_ONLY` and `IN_BETA_TESTING`, assigned to the established **TenAceIQ Internal** group (T1). Nathan remains enrolled and the beta testing notes are saved. Native source is `506a751a47bb0f5ef256f6961bb303855b2f6fd2`; all 18 app CI checks passed. One tournament job initially timed out downloading browser dependencies; only that job was retried, and its tests passed.

Signed workflow `47220997978` passed with the iOS 27.2 SDK. The signed IPA matches the tested JavaScript, nine canonical text files and two approved brand assets; all 55 package entries passed CRC verification. Its SHA-256 is `5d254259ad19232731677f89566526dbda81183aee82e42c93037603525b6759`. Release evidence is saved under `output/mobile-testing-release-366-20261203/` and `output/player-practice-calendar-api-release-20261203/` in the main workspace.

App Store Connect was read back before and after the beta-note update: public version 1.0 still selects **363**, `WAITING_FOR_REVIEW`. No public-review write, Android submission, database migration, new secret or paid service was added. Physical iPhone acceptance remains: open directions from a player RSVP, finish an Apple Calendar import, and confirm the saved time and court.
