# Native tournament entry

My Lab → Your competitions → Browse tournaments → open a division → Entry and registration.

Signed-in members can request singles entry or enter with a doubles partner. Linked player names are fixed to the account; other names and both levels are explicitly self-reported. The member confirms division eligibility and their partner's permission. Requests remain pending until the organizer approves them. Members see only their own account-linked receipt and the organizer's player-visible decision note. Existing anonymous website requests are not claimed by matching a name or email.

Organizers open **Review app entries**, check the players' eligibility, and approve or decline with a note to the player. Approval adds the entrant through the existing event registration desk in the same transaction, or updates a standalone draw. It never records a payment. Configured event fees are copied to the desk with zero paid. Self-rated levels retain the self evidence source even when the organizer confirms eligibility. This does not establish a USTA rating or verify a player identity.

The queue is explicitly limited to app requests, 50 at a time plus a more-results sentinel. It does not pretend to replace the complete website registration desk. Changes to an approved/declined entry, waitlisting, withdrawals, fee collection, full event creation, and result editing remain organizer follow-up work.

## Boundaries and consistency

GET/POST /api/mobile/tournaments/entry verifies the bearer session and uses only its caller-JWT Supabase client. The new authenticated-only native_tournament_registration capability derives ownership from auth.uid(); no owner override is accepted. Its two SECURITY DEFINER helpers are not callable by anonymous or authenticated API roles. No new table read/write grant or general entry RLS policy is added.

Both event and division must be public, non-draft and correctly related. Queue/decision actions require existing manager access to both. Inaccessible selections and unauthorized decisions are rejected before any tournament row is locked; access is rechecked after locks. The published director-email path stays with the director. Registration closes after the event-local deadline (inclusive on the deadline day); completed events and draws with any results or assigned courts cannot accept a new field member. Unsupported draw formats cannot accept an app entry. An organizer can review an already-received request after the deadline while the field remains unlocked.

One account has one create-only request per division. A locked parent/division serializes the ownership check and insertion; retries return the existing receipt before consuming another rate-limit allowance or notification. Approval/decline uses exact request timestamps and an actor/context revision, locks the same parent/division order as the existing desk, and permits only a still-pending app request. Approval invokes the existing duplicate-player and field-lock rules atomically. A failed desk write leaves the request pending. A stale or uncertain result requires a fresh status read before another mutation.

Requests allow at most eight new entries per account per hour across divisions. No email/phone is copied into the native request. Best-effort existing in-app notifications announce a fresh request to the creator and a decision to its exact submitting account; retries do not notify again. This batch adds no email, SMS or push delivery promise.

The phone rechecks the session before and after transport, binds responses to account/event/division, clears stale private views while refreshing, locks uncertain writes, ignores late responses, and closes child dialogs on parent disposal/backgrounding. Names, notes and long labels are escaped/wrapped. Device Back closes registration before changing the selected division.

## Production migration and deletion

`20261030000100_native_tournament_registration.sql` received explicit production approval and was installed on October 30, 2026. Nine catalog/permission checks and live read-only anonymous/authenticated role checks passed. This database update does not deploy the API or publish the app. It adds one bounded private JSON object to the existing entries table and the three scoped functions. It reuses submitted_by_user_id and its existing ON DELETE SET NULL reference; no additional account identifier or ownership table is introduced.

The same transaction pins the existing account-erasure functions by normalized source fingerprints, updates the exact public-column catalog hash, and inserts reviewed cleanup at an exact marker. Unknown catalog/function changes abort the transaction. FK, trigger and private Apple-purchase guards remain in force. Requests from accounts awaiting deletion are blocked.

Deletion removes all of the account's native entry requests, including approved requests and their private eligibility details, plus entry-rate-limit records. The confirmed draw field, separate registration-desk names/status/fee records, match results and shared competition history remain. This avoids leaving a blank self-rating that the website would normalize into a false level. Other accounts' requests are untouched. Existing shared-record retention remains part of the separate public-launch disclosure review.

## Verification

Focused tests exercise actual isolated PostgreSQL functions, account/manager boundaries, duplicate and stale writes, singles/doubles validation, fees without payment, registration locks/deadlines, rate limits, bounded queues and automated erasure with both LF/CRLF source. Route/transport tests cover bounded JSON bytes, private response projections, cache controls and account/selection binding.

The existing tournament phone suite now also covers entry receipts, partner attestations, organizer confirmation, lost replies, closed/director registrations, device Back, disposal and long names at 320/390 px on Chromium and WebKit using the packaged styles. Full repository verification and required GitHub CI still gate release. Test data stays isolated; no real member request, notification, draw or payment is written for QA. A physical TestFlight check remains necessary after the approved migration and signed build.

Entry closes to its explicit opener on WebKit and Chromium, including devices where a pointer tap does not focus a button. Device Back closes the child before navigating the selected division; match and standings filters remain independent and unchanged.

## TestFlight 386: player schedule changes

Build **386** is installable in the usual **T1 / TenAceIQ Internal** group, with Nathan enrolled and beta notes saved. The final source passed all **20 release gates** on [run 48593526213](https://github.com/TNM91/tennis-data/actions/runs/48593526213), including **7,080 unit tests in 1,177 files**, full lint/typechecking and the production build. Completed logs match all **370 tournament executions**, preserving all 358 shipped cases and adding 12. The signed **iphoneos27.2** App Store package matches all **17 tested reference files** and canonical brand assets. The current backend is reused with no deployment or migration. Apple's selected public build remains **379**, with no submission or product-page edits. Physical iPhone acceptance remains separate. Evidence: `output/player-schedule-testflight-20261210/release-proof.json`.

### Player schedule changes

The first-party My Event match card reads the existing account-bound schedule confirmation. A previous confirmation for an older revision displays **Schedule changed** and **Review & confirm** above Calendar and Maps. Never-confirmed, currently confirmed, and unavailable confirmation states remain distinct. Opening a card or reviewing the schedule performs no write. Only the confirmation sheet's explicit Confirm action saves the existing revision receipt; stale revisions require another review. Returning to My Event rechecks the entry, draw, and confirmation before updating the card and restoring action focus.

Confirmation status is bound to the exact division, match sides, date, time, court, and time zone. A draw/confirmation race receives at most one additional read pair, then shows confirmation unavailable. No polling, migration, new API, notification, entitlement, or organizer permission is added. The existing receipt stores a revision digest, not an old schedule snapshot, so the card does not invent old values or identify changed fields. Address-only edits are not part of that existing receipt; directions independently recheck the current published address.

Calendar and Maps actions revalidate the same approved entry and selected match immediately before opening. Calendar uses the latest date to choose its fetch month, preserving the previous displayed schedule for the existing moved-match explanation. Maps uses the latest division venue/address and never falls back to a parent address when the division has a different venue. Removed addresses, withdrawn entries, failed reads, detached controls, duplicate taps, account changes and replies arriving after Back cannot open a remembered destination. Court inlay, navy surfaces, a transparent lime-accented notice, wrapping text, and 44px minimum actions retain the shared phone styling.

Coverage includes 320px enlarged text and 390px layouts in Chromium/WebKit, explicit confirmation and stale-write recovery, unavailable/raced receipts, venue removal, cross-month Calendar moves, failed reads and cancellation/account changes. The six new player journeys belong to the existing court-workflow test lane; the 185 cases per engine remain completely and uniquely allocated (draw 78; event day 107: entries 24, courts 30, results 53). Workers, retries, job deadlines and release gates are unchanged. These controls shipped in TestFlight 386 while leaving Apple's current review unchanged.

Local verification covered **24 phone-browser cases** in Chromium/WebKit: 22 player/My Event journeys and two explicit tournament-alert journeys. The first hosted candidate caught a removed-match alert message regression; the corrected source preserves the specific unavailable-match message and passed the same assertions in both engines, followed by the complete release gates. No assertions, retries, workers or deadlines were relaxed. Earlier local scan timeouts and the superseded CI run are retained in the evidence archive; the final hosted unit run is fully green.
