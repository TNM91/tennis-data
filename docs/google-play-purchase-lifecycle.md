# Google Play purchase lifecycle

Android purchases use Google Play's canonical purchase API, the existing Vercel cron, and private Supabase ledgers. This path does not require Google Cloud Billing, Pub/Sub, or an RTDN subscription. `GOOGLE_PLAY_RTDN_ENABLED` remains false. Apple purchase settings and the submitted iOS binary are independent.

## Queued after Android 15: court-action confirmations

Call match, Start match and Return to queue now repeat the players, division, local date, start time, event time zone and court before Save reviewed change. The details use the existing navy review sheet and shared court/time formatting, with no new panel or stylesheet.

The review captures its original match details separately from a later desk snapshot. An interrupted save followed by a reschedule keeps the original court/time visible, leaves an uncertain retry disabled when the revision changed, and requires an explicit discard before reviewing the current schedule. Cancel, saved-receipt confirmation, discard and disposal clear that captured context. Purchase flows, API payloads and server authorization are unchanged.

Local verification passed all **122 Event Day phone checks** across Chromium and Safari: six new confirmation/recovery checks plus 116 existing regressions, with no retries or skips. The new layout checks cover 320px with larger text and 390px, correct players/court selection for all three actions, reachable Save controls and zero writes on cancellation. Eleven model/presentation checks, the release-source typecheck, focused lint and the first-party Android store bundle passed. All seventeen non-JavaScript bundled style, brand and metadata assets match signed Android 15 byte for byte. Evidence: `output/tournament-court-confirmations-20261208/verification-proof.json`.

This is source preparation for the next beta. Android 15, both public store selections and the existing testing groups are unchanged. The next signed candidate still requires its complete twenty release gates and package verification; this batch starts no cloud build, migration, API deployment or upload. The separate fresh-checkout “Purchase restored” wording observation remains for a later copy pass.

## Android 15 active Event Day acceptance — December 8, 2026

Android **15** is available to the existing **T1** list with both testers selected. Its signed source is `20662864cffe78e0ff334f38f79bbad8e1b65015`; all twenty release gates passed on [run 48231326029](https://github.com/TNM91/tennis-data/actions/runs/48231326029). Native compilation, lint and billing tests passed. Strict signature verification reused the existing upload key, and all 1,078 unsigned payload entries and eighteen bundled source files matched. The emulator updated through Google Play without uninstalling or clearing its signed-in session.

The completed **Android 14 Test Open** remained readable on that install: zero of three arrivals, both finished results and their saved schedules were retained, while the completion message and closed check-in/court-call controls appeared correctly. The older **Baseline Open · Demo** fixture was inspected but left unchanged. Both existing events were completed, so neither could establish an active court-flow result.

A separate **T1 Event Day Rehearsal** was prepared through the ordinary QA account's draft/setup APIs, after preserving the prior draft response. Google's normal license-test sheet explicitly stated that the order would not be charged; the test order succeeded and opened an owner-only test workspace. No receipt, purchase environment or account role was fabricated. The app loaded fictional sample entries without invitations, approved Sample Jordan's pending request, and published the private three-player draw. The first-round schedule fixture was set through the ordinary authenticated plan API for January 17, 2027 at 10:00 AM Central, Court B; this run does not claim device entry of those schedule fields.

On the Play-installed app, checking in Sample Casey left the match waiting and named Sample Jordan as missing. Checking Jordan in directly from the match card made the match ready. Call, start, return to queue, call again and start again all saved successfully. Returning to the queue retained both arrivals and the scheduled time/court. The match card then opened result entry: **Retirement**, Sample Jordan as winner, and an empty score saved successfully. Event Day showed the first round finished by retirement and resolved the final to Sample Avery vs Sample Jordan. The final is deliberately unfinished for another rehearsal; no championship award was attempted.

An independent owner API read confirmed the empty retirement score, winner, final pairing, two of three checked-in entries, unchanged schedule and zero pending entries. Anonymous Event Day access returned 401; another ordinary account's draw and Event Day reads returned 404 without either snapshot. The test event was absent from public discovery. Those are API checks for the second account, not a second-device sign-in. Physical Android hardware, a new Pro purchase/restore and a positive linked-account trophy award are not established by this run.

The public Apple build **379** selection and Google public build **13** submission were unchanged. This acceptance required no new binary, migration, API deployment, credential, role or Cloud billing setup. Evidence: `output/android-event-day-20261208/release-proof.json` and `output/android-active-event-day-20261208/acceptance-proof.json`. Two copy observations are retained for a later polish batch: a fresh successful checkout used the generic “Purchase restored” receipt text, and court-action review sheets identified the round without repeating the players or saved court/time. Neither prevented the verified saves.

## Private Google Test organizers — Android 14, December 7, 2026

The candidate completes the normal Google Test purchase path for leagues and tournaments. After canonical receipt verification, retained encrypted recovery and provider consumption, settlement creates one owner-only workspace. The receipt remains `Test`; the shared database `Sandbox` marker only controls private-workspace isolation. No Apple receipt is created. Production publishing retains its public path.

Test responses keep `publicId` empty and add `privateId` for the new client. The Android checkout offers **Open test league season** or **Open test tournament** only after settlement. Tournament navigation carries the private-test context into Draw & courts. A stale button rechecks the signed-in owner before opening. Completed/refunded setups stay locked; starting another setup is separate from restoring the existing purchase.

The existing organizer tools support entry decisions, league scheduling and score review, tournament draws/courts/results and private awards. Fictional samples remain an explicit, repeatable action with no invitations. Private results and awards stay out of public discovery, real match history and real player Trophy Cases. Canonical refunds close workspace access, and account deletion cascades through Google's private recovery records. Workspace environment and private visibility remain immutable.

Apply `20261208000100_google_private_organizers.sql` before the API/client rollout. It checks lifecycle and erasure readiness before and after the atomic change, preserves the verified Google ledger and serializes organizer mutations with settlement/refunds. It recovers settled legacy Test purchases only with retained proof and an unchanged saved setup. Changed/deleted setups are skipped for follow-up rather than overwritten. Installed clients keep their earlier public-ID contract.

Local integrated coverage includes ordinary-member team/individual league scheduling and score approval, tournament entry/draw/court/result/trophy actions, both receipt environments, restore/refund, cross-account and anonymous reads, deletion, legacy recovery and an Apple Sandbox regression. Phone-browser coverage exercises Test and Production handoffs, restores, refunds and account switching with synthetic native purchase responses. Those checks do not establish a new Play-installed purchase result.

Released to the existing **T1** internal track as **Android 14 - Private organizer workspaces** (both existing testers selected). The signed artifact comes from `a333903a354f0959e1d0d047f059fea2be8fcd90`; strict signing, all 1,078 unsigned payload entries and all 18 bundled source files matched. Local lint, TypeScript, 6,995 tests, the production build and Android native checks passed, as did all 20 native CI gates and all six backend gates. The guarded live rollback rehearsal passed; migration `20261208000100` was then committed with five passing postflight checks and an independently verified history record. Browser-upload history checks normalize Windows line endings while retaining exact source-content checks.

Backend PR #1890 merged as `9046c7c5169dbfbe3439faa643c1682eb0ba822b`. The emulator then received build 14 through Google Play, with `com.android.vending` verified as its installer. The existing T1 group remains selected with both testers.

On the Play-installed build, $0 license-test league checkout, explicit restore, private workspace access, fictional sample loading and sample entry approval passed. Tournament checkout exposed SQLSTATE 42703: the deployed event-division validator checked the parent's purchase environment without loading that field. Migration `20261208000200_tournament_parent_purchase_environment` changes only that parent projection. Tests now include the actual deployed metadata-trigger replacement, reproduce the failure, and cover metadata inheritance, private isolation and ownership checks. All six full backend release gates passed. A rollback-only live replay passed before the guarded atomic migration was committed; function permissions, catalog readiness, private visibility and the migration history were independently verified.

The correction merged in PR #1891 as `a8c013ff70d5d13ce055a4d125e994d0305d154c`; its single Git production deployment is `dpl_F2MqQ7BRaW8QbvvRG7wM1MnarH8x`. Six bounded API checks passed and the short deployment error-log query returned no matching errors. On build 14, Restore completed the retained tournament purchase without another checkout. Open test tournament reached owner-only Draw & courts; fictional entries and the sample draw remained after repeated restore and reopen. Read-only ledger checks confirmed one retained, settled, consumed purchase and one private workspace for each event type. Two older Test purchases without retained canonical proof were left unchanged rather than rebound.

These checks establish league/tournament purchase recovery and organizer handoffs; they do not represent a new build-14 Pro purchase or the complete physical-device score flow. The Android binary remains the signed `a333903a` artifact. Apple's selected build 379 and Google's current public launch review were left unchanged; no Cloud billing, credential or cron change was made.

## Android tournament day acceptance — December 8, 2026

Entry review on Play-installed build 14 exposed a missing column grant: the existing tournament metadata grants did not include `native_purchase_environment`. Migration `20261208000300_native_tournament_environment_read.sql` grants read access to that column only, with guards preserving row-level security and the restricted legacy `contacts` field. The entry lookup now validates owner/environment access before projecting the canonical publication snapshot required by the registration RPC. SQL fixtures reproduce the deployed column grants and cover the failure, correction, Production access, other-account denial and refunded-owner denial.

All six backend release gates passed on source `2cbac910e39f98e8a3ff1dd6171a8b81d8ef7d83`. The guarded live rollback rehearsal passed before the migration was committed; eight postflight checks and its history record were independently verified. PR #1892 merged as `f2ef579a2e0d39359fe1a6d8ede6c051829e8534`; Git production deployment `dpl_AZWRddBAiQrbYS5g82mjyhcHrkYS` is ready. A bounded production log query returned no matching error/fatal groups. Normal API checks confirmed owner entry access, anonymous/other-account denial, private-row isolation and continued denial of legacy contact reads.

The ordinary dedicated Demo Captain then completed the private tournament rehearsal on the same Play-installed build 14: approve Sample Jordan's entry, publish a three-player draw, assign Court A at 10:00 AM Central on January 16, record Sample Casey's walkover without a fake score, and assign the resolved final at noon. The final `6-4, 6-3` result made Sample Avery champion. Read-only API checks independently confirmed three approved entries, zero pending requests, a completed division, both court/time assignments and both results.

The trophy action correctly refused the unlinked fictional champion and explained that an approved entry tied to a TenAceIQ account is required. No trophy was issued and no real profile changed. This device run does not establish a positive award to a linked account, event-day check-in/call/start, retirement entry or a new Pro purchase/restore. The exact reviewed backend files are synced into this app branch; the installed Android artifact still comes from `a333903a354f0959e1d0d047f059fea2be8fcd90`. T1 remains on build 14 with both existing testers. Apple's selected build 379 and Google's public build 13 submission were not changed; no new binary, purchase, role, credential, billing or notification configuration was needed.

## Tournament event-day follow-up — December 8, 2026

On Play-installed Android 14, the event-day desk opened the completed private test division and correctly showed both finished matches. Its Check-in tab still offered an arrival change; saving was refused, receipt recovery found no saved change, and discard/refresh returned to zero of three arrivals. The backend already closes completed divisions. The client misleadingly grouped that closure with stale-desk conflicts.

The app source now explains that a completed division is read-only, keeps arrival records and results available, and removes closed check-in/court actions. A division completing while a reviewed change is open gets a specific closure message; the existing receipt check and discard/refresh path remain available. Detached controls cannot reopen a change. This is a client correction for the next native T1 candidate, not a change to the installed build 14 or either public store review.

The integrated Google Test SQL flow now checks arrival saves, ready/called/on-court phases, return to queue and idempotent replay receipts before saving results. It also proves that completed divisions reject further arrivals while private results, real player history and notifications remain isolated. Production event-desk SQL coverage remains part of the focused regression run. Phone-browser coverage checks completion at 320px and 390px, completion during review, retained arrival filters/results and zero unintended writes. Forty focused unit/SQL checks passed; all forty event-day browser cases passed across Chromium and WebKit, with one existing WebKit stability timeout passing on its isolated rerun. Source typechecking, targeted lint and diff checks passed. No migration, API deployment, new purchase or credential change is required for this client polish.

## Android Match Day acceptance — December 7, 2026

On Play-installed build 14, the purchased private team season accepted a fixture for Sample Your Team vs Sample Aces on January 4 at 6:00 PM Central, Vetta West, Indoor 2, for 120 minutes. The review summary, saved receipt and schedule card agreed, with notifications disabled. Its future team fixture correctly offered scheduling actions without score entry.

The existing private December player-league demo then completed the device score flow: submit `6-4, 6-2`, see one pending review on the overview, open it from the review queue, request correction with a note, edit the second set to `6-3`, resubmit and approve. The official scorecard opened updated standings showing Demo Captain 2–0 and Demo Player 0–2; the overview returned to zero pending reviews and two results. This used the ordinary organizer account that is also a participant, rather than a separate captain/coordinator device pair.

A read-only check using the existing Free demo player's account confirmed the corrected official result, Match Day result link and updated standings. Coordinator scheduling/review controls were absent and the coordinator score queue returned 403. This is API access evidence for the second account, not a second device sign-in. The January setup draft was backed up and left unchanged; the additional current-date season was unnecessary. No new purchase, binary, role grant, credential change or store submission was needed.

## Android organizer parity baseline — December 7, 2026

The last recorded Play candidate is **build 13**, source `6b68f1de875400442c3e53059998a1032d6b00d1`. Its December 3 proof records T1 availability, a Play-installed emulator smoke and Changes in review. This is a dated record, not a fresh Play Console status check. Pro purchase/restore, closed-app renewal and refund acceptance were recorded on build 12; build 13's restore smoke found no active purchase and retained complimentary Pro. Do not describe that smoke as a new Pro purchase test.

**Confirmed source gap:** Google Test league/tournament purchases can settle without creating an organizer workspace. `tenaceiq_google_lifecycle.publish_event` exits for non-Production receipts; the Google event API and store adapter expose publication IDs only for Production. The Android checkout client also rejects a public ID in Test. The private reviewer fixtures recorded for build 13 exercise organizer tools but do not prove that an ordinary Google test purchase unlocks them. Apple's build 379 fix does not change Google's separate receipt or publication flow.

The next Android candidate should carry the existing organizer experience through an ordinary, canonically verified and settled Google Test purchase. Reuse private organizer tools and optional fictional samples where their provider and ownership guards permit it. Keep public IDs null for old Test clients and add an explicit private-workspace handoff for the new client. Do not manufacture an Apple receipt, relabel a Google Test receipt as Production, grant a reviewer-only role or make a test competition public.

Before shipping that change, prove both event types through verification/settlement, idempotent reopen and recovery, refund/revocation, immutable environment, cross-account denial and account deletion. Private results and awards must stay out of public discovery and real player history. Preserve Production publication and the existing encrypted-token lifecycle. Then verify a signed, Play-installed candidate in T1 using Google's $0 license-test purchases. Determine the next available build number from Play before upload.

This audit changes no purchase flags, receipts, grants, cron cadence, billing account or active store submission. No Google Cloud Billing or RTDN setup is needed for the existing polling lifecycle or for this parity work. Apple's queued build 379 stays unchanged.

## Activation

1. Apply `20261202005000_google_purchase_lifecycle.sql` after the existing Google event migration. Its transaction checks the Google event and account-erasure catalogs before and after the change.
   Apply `20261202006000_google_legacy_test_recovery.sql` as well when upgrading earlier license-test accounts. Expired Test receipts without retained tokens can start checkout again; Production, retained, held, and paused subscriptions keep their canonical recovery safeguards.
2. Save a cryptographically random 32-byte key as the sensitive, server-only `GOOGLE_PLAY_TOKEN_ENCRYPTION_KEY` (64 lowercase hex characters). Preserve an encrypted recovery copy. Never put the key in Git, a public environment variable, the app, or logs.
3. Set `GOOGLE_PLAY_LIFECYCLE_ENABLED=true` on the backend. Deploy once through the normal verified `master` release.
4. Test purchase, restore, cancellation, expiry, renewal with the app closed, and refund/revocation using Google license-test purchases. Keep `GOOGLE_PLAY_PURCHASE_MODE=test` until acceptance checks pass.
5. Set `GOOGLE_PLAY_PURCHASE_MODE=production` for public checkout only after acceptance. Existing approved license-test accounts continue to require Test receipts; ordinary accounts require Production receipts. No receipt crosses environments or owners.

The required existing flags are `GOOGLE_PLAY_ENABLED`, `GOOGLE_PLAY_FULFILLMENT_ENABLED`, and `GOOGLE_PLAY_ENTITLEMENTS_ENABLED`. The existing scoped Play Publisher credential verifies purchases. No new Cloud role or billing account is needed.

## Purchase and access rules

- Canonical receipts must match the authenticated owner, account binding, catalog product, environment, and event binding. Save the receipt and encrypted recovery token before acknowledging or consuming a purchase.
- A Pro cancellation keeps access through Google's actual expiry. Renewals update that expiry. Hold, pause, expiration, and revocation follow the canonical resource; a failed read never extends access.
- Production Pro also requires a settled receipt, retained recovery token, and a successful verification within seven hours. Foreground access checks request a refresh after one hour. Existing active/held/paused subscriptions block another checkout while access is uncertain.
- League/tournament publication follows successful Google consumption and durable settlement. A restore returns the same public event. Refund/revocation withdraws public listings and preserves their history; it cannot publish a second event. Test events remain private.
- The refund feed only queues known token hashes. Re-read the current canonical resource before changing access: an older refunded renewal must not cancel a newer valid subscription.
- Raw recovery tokens are AES-256-GCM encrypted with owner, account, product, event, environment, and hash as authenticated data. The private schema is inaccessible to anonymous, member, and direct service-role table access. Only narrow server RPCs can use it. Account deletion cascades to recovery data.

## Bounds and cost

`/api/cron/google-purchases` runs every 15 minutes (96 invocations/day) with the existing `CRON_SECRET`. One invocation reads at most two refund-feed pages of 100 entries and verifies at most 64 due purchases within a 90-second soft budget (180-second route limit). Persisted leases, pagination, and a watermark prevent duplicate workers and skipped pages.

Pro is normally checked every six hours, or shortly after the known expiry if earlier; event receipts every 24 hours. Foreground refresh is limited to three owned due receipts. Provider failures back off from 15 minutes to six hours. Terminal event refunds and expired subscriptions stop routine polling; expired Pro recovery ciphertext is removed after 60 days.

At 1,000 active Pro subscriptions plus 1,000 settled event purchases, the nominal schedule is about 5,000 canonical reads/day plus foreground checks. Each currently needs an OAuth request and a Publisher GET; first-delivery settlement adds an acknowledgement or consumption call. Refund pagination adds up to 192 feed reads/day at this schedule. Batch capacity is 6,144 purchase checks/day before runtime limits and failures. Reassess measured backlog and existing Vercel/Supabase usage before changing cadence or capacity.

This avoids a new Google Cloud billing plan; existing hosting/database usage still applies. Refund detection is periodic, not instant. Backlog, provider outages, or paused hosting can delay processing beyond 15 minutes.

## Release proof and recovery

Use the real-SQL lifecycle tests for renewal, cancellation, expiry, refunds, private access, deletion, and event idempotency. Then verify a Play-installed T1 build using $0 license-test purchases. Never fabricate a Production purchase in the live database.

Live smoke: check the service-only catalog audit, unauthorized cron rejection, one authorized bounded lifecycle pass, and a short error-log window. Responses/logs contain aggregate counts only. No receipt tokens, ciphertext, service keys, or customer identifiers belong in diagnostics.

If the worker fails, preserve its key and encrypted records, inspect aggregate failures and provider availability, and retry through the existing backoff. Disabling the lifecycle flag stops background processing and blocks new Production checkout; it is not an entitlement repair. Do not delete durable purchases or overwrite expiry to make a test pass. Key replacement needs a separate re-encryption/recovery plan.
