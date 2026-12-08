# iPhone subscriptions and launch readiness — U.S. first

## Current submission — build 379, December 7, 2026

Version **1.0 (379)** was resubmitted at **6:09 PM America/Chicago on December 7**. App Store Connect and its API both confirm **Waiting for Review**. The existing submission retains all five items: the app version, Tournament Publishing, League Season Publishing, TenAceIQ Memberships and TenAceIQ Pro. The release option remains manual. This status does not establish approval or public availability.

Build 379 is App Store eligible, processed as valid and installable in the usual **TenAceIQ Internal (T1)** group, with Nathan still enrolled. Its signed package matches native source `eb8e30cf3a4e645156e33057d67c717f535d6f8d`. All **20 native CI gates** and **six backend CI gates** passed. The backend was merged to `master` at `6400f6c04aab0254017a2b365c01d2e7b196d01e` and deployed once through the Git production path. All five private Sandbox migrations, `20261207000100`–`20261207000500`, are applied; the final migration includes account-erasure catalog coverage. Do not apply them again from the historical instructions below.

Verified Apple Sandbox league and tournament purchases now create owner-only private organizer workspaces. The existing entry review, scheduling, courts, score review, results, standings and private award tools are available. Optional fictional participants require an explicit confirmation and send no invitations. Test events stay out of public discovery and real player history; their awards do not enter real player Trophy Cases. Production purchases retain their normal publishing path. These rules follow the verified receipt environment for every account, rather than reviewer identity or review status.

The saved App Review Information now describes build 379, both organizer walkthroughs, complimentary Pro on the primary ordinary-member demo, and the separate Free login in the existing private attachment. Credentials were unchanged. That attachment retains its historical `363` filename; the notes explicitly confirm that its credentials remain valid for 379. No new message was sent after submission: the queued submission no longer displayed Reply to App Review. The earlier conversation remains intact.

**Validation limit:** the owner explicitly authorized **“Submit using automated checks only.”** Automated UI, API/database, migration and signed-package checks passed. Fresh physical-iPhone league/tournament Sandbox checkout remains **unverified**; the waiver authorizes submission and is not a test pass. Use the [build 379 device checklist](mobile-app-readiness.md#build-379-device-follow-up--december-7-2026) to collect that evidence when convenient. Apple has not identified the feature behind its Guideline 5.6 finding, so the checkout defect is a confirmed product fix, not a proven explanation of the rejection.

Private release evidence is in the main workspace at `output/sandbox-organizer-activation-20261207/`: `apple-submission-final-proof.json`, `release-379-completion-proof.json`, `package-proof.json`, `live-migration-apply-proof.json`, `live-api-smoke-proof.json` and `publishing-environment-proof.json`. Keep passwords and purchase tokens out of documentation and diagnostics.

## Historical finding before build 379 — December 7, 2026

The selected public build is **363**, rejected under Guideline 5.6. TestFlight **378** remains assigned to the usual internal group. The clarification posted to App Review on December 7 at 10:55 AM requested the specific feature and reproduction path. A factual correction posted and verified at **11:11 AM America/Chicago** explains the Sandbox activation limitation below; the conversation increased from five to six messages. Apple has not identified the affected feature; the findings below are not a confirmed explanation of the rejection.

The primary reviewer can open **Compete → Browse leagues → Your entries → App Review Sample League**. That private sample covers score entry, review, results and standings, but does not grant scheduling or entry approvals. **App Review Sample Doubles** opens through the tournament browser. The organizer's saved Sandbox league and tournament report checkout ready, but the tournament plan read returns `404/missing`.

**The deployed builds verify an Apple Sandbox publishing purchase without activating an organizer event.** Both deployed completion functions return `paid` with a null `publicId` for Sandbox. Tournament setup and draw-plan functions select Production purchases, and native league organizer reads require a public season. The signed client also rejects a Sandbox response containing a `publicId`. This is an end-to-end product gap, not something a different demo role or an additional checkout attempt fixes. The earlier App Review message's statement that these drafts' published organizer tools require a normal Sandbox purchase was corrected: that purchase alone does not unlock them in build 363.

Before claiming full organizer walkthrough coverage or resubmitting, verify a complete usable league and tournament path after a real Sandbox purchase on the candidate build. Any change must apply to ordinary Sandbox purchasers, preserve Apple signature/current-status/product/environment/account-token verification, and isolate test events from public discovery, production purchases and real results. A review-email exception, a forged transaction, or setting test events public is not a remedy. Review existing paid Sandbox records, refund handling, relaunch recovery, organizer ownership and participant access as part of that work. Do not swap the selected build or grant production purchases to make a fixture appear activated.

Read-only live evidence and the posted-message proof are in `output/apple-rejection-20261207/` in the main workspace. Local verification on December 7 passed **12 tests across four files**: Apple event receipt verification, league drafts and publication SQL, tournament publication SQL, and the tournament plan route. The relevant checkout client, league publication helper and purchase-completion migrations match the frozen build 363 source; later migrations do not replace the purchase-completion functions. These tests confirm the existing Sandbox limitation and transaction/owner guards; they are not a completed organizer acceptance test or evidence that Apple has resolved Guideline 5.6.

### Private Sandbox organizer activation — implemented in build 379

The candidate gives every ordinary, verified Sandbox purchaser a private league season or tournament with the existing organizer tools. There is no reviewer-email exception. Apple verification, product/environment/account-token binding, stale-review checks and refund handling remain in place. A test event cannot become public or change purchase environment. Account-bound RLS excludes other users, and legacy client writes cannot put test scores into real player match history.

The checkout response keeps `publicId: null` in Sandbox for installed clients and supplies a separate `privateId` to the new client. A successful checkout opens the league overview or tournament Draw & courts. Empty test competitions offer **Load sample participants**, with a confirmation explaining the fictional entries and that no invitations are sent. This is optional test data inside a paid private event, not an alternative purchase or a hidden entitlement. Test champions can receive an award within that event; it does not appear in real player Trophy Cases, and partner award codes are withheld.

Migrations `20261207000100`–`20261207000400` implement activation, organizer tools, optional samples and recovery; `20261207000500` completes the account-erasure catalog. All five are applied. Recovery uses the same completion functions for previously recorded paid Sandbox checkouts, without altering Production purchases or replacing an existing event. Changed settings and deletion requests fail closed. Review recorded recovery totals and investigate skipped rows rather than forcing activation.

The database integration checks cover ordinary-member league scheduling, score approval, tournament entry review, draws, courts, results and private awards; the read-isolation checks use the real root and child policies. API tests cover verified-actor binding and old/new checkout response compatibility. Phone-browser checks cover checkout cancellation, lost-response recovery, organizer handoffs, sample setup and account changes in Chromium and WebKit. Full release gates, deployed API/schema verification and the signed App Store-eligible package passed before submission. The owner waived the fresh iPhone checkout gate for this submission; that device walkthrough remains unverified. These changes are deployed, available in T1 and submitted as build 379.

## Historical release snapshot — November 22, 2026

Internal build **345** was verified installable and assigned to the usual TenAceIQ Internal testing group at **10:36 UTC on November 22**. The separate App Store submission selected **324** and was Waiting for Review at that check. Pro, Tournament Publishing, League Season Publishing and the membership group were recorded as included in the earlier submission; this release check did not re-audit the catalog, billing flags or business agreements.

Complete the [current iPhone acceptance checklist](mobile-app-readiness.md#current-iphone-acceptance--november-22-2026), especially notification destinations, purchase/restore and organizer cancellation/recovery. Prior sandbox successes on older products or builds do not establish acceptance of the current offer on 345. Keep the current public review unchanged.

The approved offer below remains current. Setup gaps and rollout instructions elsewhere in this document are historical unless reconfirmed against the selected candidate; do not rerun a migration, enable purchases or treat an old Missing Metadata note as a new blocker based on those notes alone.

## First-party public launch offer

The approved offer is free Player access and **TenAceIQ Pro for $4.99/month**. Pro includes Coach and Captain tools. Joining a team, practicing, recording matches, entering competitions, and receiving coach assignments are part of Player access.

Organizers pay **$5 per tournament event**, including its divisions, or **$25 per league season** of up to 12 weeks. Drafting is free. These fees apply when publishing and are outside the Pro subscription. The organizer fee is distinct from any entry fee for players.

The first-party candidate offers only Pro. Existing Apple products are still recognized for receipt reconciliation, and the earlier app can continue to read its existing catalog. Pro has a one-month term and an approved U.S. price of $4.99. The earlier Missing Metadata and pending-migration notes describe its initial setup; use the current release snapshot above for submission status. Purchase and restore on the current beta remain pending iPhone acceptance.

Tournament Desk saves private setups with singles or doubles divisions, a draw format, and an entry deadline in the organizer's chosen time zone. Publishing binds the Apple purchase to the exact saved setup. A verified production transaction publishes the event and all divisions together and opens them for entries. Sandbox checkout leaves the event private. Refunds hide the event and its divisions. The organizer can check a purchase again after a lost connection.

Tournament Publishing uses the U.S. **$5.00 consumable** `com.tenaceiq.app.tournament.publish`, included in the current submission. Its initial rollout required the publication migration, API and signed client. Test cancellation and interrupted checkout on the current iPhone beta and verify that a second player can enter a private test fixture. A successful sandbox test does not change production enablement.

League checkout uses the U.S. **$25.00 consumable** `com.tenaceiq.app.league.publish`, included in the current submission. Its initial rollout required the league draft and scoring migrations with the signed client and backend. Test cancellation and recovery after relaunch on the current iPhone beta. A sandbox purchase keeps the season draft private. A verified production purchase creates one public season in Browse leagues. Free members can request entry, and the season owner can review requests and schedule either format. Team representatives and assigned singles players report scores from Match Day. Only approved results count in standings. Device acceptance should cover checkout and organizer and entrant workflows for both formats; production enablement is a separate release decision.

The next native candidate distinguishes organizer checkout loading from purchase recovery: **Retry checkout** reloads an unavailable checkout, **Retry loading price** reloads Apple's product price, and **Check purchase** resolves an unfinished attempt or transaction. These recovery actions keep the saved season or tournament and never start a purchase. Checkout starts only from the priced publish button. Focused Chromium and WebKit checks cover repeated loading failures, price recovery, cancellation, and lost receipt replies; signed iPhone acceptance remains separate.

League setup in that candidate also confirms before discarding unsaved form edits. **Keep editing** preserves incomplete details and returns focus to an input; cancelling the confirmation does the same. **Discard changes** leaves the form without writing or changing the saved season. Untouched or reverted forms leave directly. Pending save and checkout recovery keep their existing behavior. Closing the parent view disposes the confirmation, and no additional device storage or network request is introduced.

Tournament setup uses the same confirmation for unsaved event details and division/registration edits. Adding or removing divisions and correcting invalid settings preserve the original edit baseline. Reverting all changes leaves directly; discarding reloads the saved tournament without writing. Keep editing preserves incomplete fields, division IDs and entry types. Parent disposal removes the confirmation. Existing uncertain-save retries and checkout recovery remain separate and unchanged.

**Tournament Desk → Draw & courts** lets organizers review in-app entries, publish each division’s draw, and assign or move match times and courts. Publishing locks the approved field. Court assignments use a 60-minute window in the event’s time zone and appear in the player schedule and approved entrants’ calendars.

Organizers can record or correct played matches, walkovers, and retirements. Results advance knockout winners or refresh round-robin standings. The final result completes the division, and the last completed division closes the event. If a later result depends on a winner, corrections can update the score while keeping that winner. Review court assignments flagged when an advancing player has an overlap.

In a completed division, **Champion trophy** awards the account on the winning approved entry. For doubles, the organizer can share a one-time code for the partner to redeem in My Lab. For tied match-win leaders, the organizer confirms the champion using the tournament’s tiebreak rules. Withdraw an issued trophy before changing a match winner. Apply the draw, result, and trophy migrations before iPhone testing.

## October 29 audit

Current audit: October 29, 2026. This replaces the pre-implementation plan in this file. The owner selected a U.S.-first launch with **Player and Captain**; Coach and Full-Court are not in the first Apple catalog.

## Implemented and released to internal TestFlight

TenAceIQ 1.0 build 166 is validated and available to the existing TenAceIQ Internal group. PR #1727 merged as `13c83e0ffafaf7732b3fb122b05104d1e8c13040`; the signed package matched the locally verified native JavaScript, CSS and approved assets. Required candidate and master CI passed. Local verification passed 5,404 tests; the import browser suite passed 40 Chromium/WebKit checks at 320/390px. These results do not establish physical iPhone purchase, restore, keyboard or accessibility acceptance.

Apple purchasing and restore **are implemented**. The native StoreKit bridge loads localized prices, binds explicit purchases to an authenticated account token, handles pending transactions, restores purchases and opens Apple subscription management. `mobile/src/apple-purchases.ts` and `mobile/src/apple-memberships.ts` own the app flow; `lib/apple-purchase-server.ts` and `lib/apple-purchase-api.ts` verify signed transactions and current subscription status. The server notification route is `app/api/apple/notifications/[environment]/route.ts`. Account help includes Apple purchase data and cancellation instructions.

The approved release setup is sandbox testing for a dedicated test account. Live sales have not been authorized or verified. A validated TestFlight build, completed local tests or an existing catalog do not establish successful real-device purchasing, production entitlement behavior or App Review acceptance.

## Apple catalog verified read-only

The October 29 App Store Connect API audit confirmed one group, **TenAceIQ Memberships**, with these two monthly subscriptions:

| Plan | Product ID | U.S. monthly price | Group level | Apple state | Review screenshot |
| --- | --- | ---: | ---: | --- | --- |
| Player | `com.tenaceiq.app.player.monthly` | $1.99 | 2 | Missing Metadata | Missing |
| Captain | `com.tenaceiq.app.captain.monthly` | $4.99 | 1 | Missing Metadata | Missing |

Both products have en-US names/descriptions and USA-only availability. Future territories, Family Sharing and multiseat purchasing are disabled. Prices match `lib/apple-membership-products.ts`, `lib/product-story.ts` and `lib/pricing-plans.ts`. Customer-facing prices still come from StoreKit; this table is setup evidence, not a replacement for Apple's localized price response.

The missing review screenshots are a confirmed gap, not proof of the sole cause of the earlier `products_not_found` response. Paid Apps, banking and tax status were not queried in this audit; the owner's earlier Processing status must not be treated as Active without a fresh check. Retest on the actual iPhone after completing catalog/business setup.

## App Store draft verified read-only

Version 1.0 remains **Prepare for Submission**, with manual release selected. No submission or public release was made.

| Item | Observed state | Next step |
| --- | --- | --- |
| Store description and keywords | en-US values present | Review against the actual first-release scope |
| Support URL | `https://www.tenaceiq.com/contact` | Verify the support journey before submission |
| Store screenshots | No screenshot sets | Capture the real app with authorized, non-private sample content |
| App Review login | Required; username and password blank | Prepare a dedicated reviewer account and sample team, then verify access |
| App Review contact | Incomplete | Have the owner provide the contact details |
| App Review notes | Present | Update after testing the chosen submission build |
| Selected submission build | None | Select the final verified build when the launch gates are clear |
| Content-rights declaration | Unset | Resolve the USTA/TennisLink rights question before declaring it |
| App Privacy answers | Not inspected by this API audit | Review actual app/server/SDK data handling and complete the declaration |

User-provided USTA/TennisLink spreadsheet exports must be distinguished from direct collection. The owner has sent USTA an email about permitted use and partnership/data access; the response remains pending. Do not infer that permission has been granted or complete a rights declaration from the fact that a user can export a file.

## Next work, in order

1. Prepare accurate App Store and subscription-review screenshots, reviewer instructions and a dedicated review account using approved sample content. Keep credentials out of this repository, screenshots and public PRs. Do not substitute synthetic browser fixtures for proof of a real StoreKit purchase.
2. Complete catalog metadata and confirm the owner's Paid Apps/banking/tax status. The owner handles legal acceptance and sensitive financial entry. Run the physical iPhone purchase, sync, restore, account-switch and cancellation/access checks in Apple's sandbox; a canceled test must not become an entitlement or a second charge.
3. Verify one known user export end to end on an iPhone, including Files selection, the keyboard, correction preview, duplicate handling and the saved individual courts/player totals. Finish VoiceOver, Dynamic Type, notification and session-lifecycle checks on the chosen submission build.
4. Verify privacy, content-rights and age-rating declarations and complete any missing answers; provide the final support/reviewer details. Keep unverified items explicit. Prepare screenshots and copy from the actual first-release capabilities.
5. Review the concrete final submission package with the owner. Public App Store submission, live sales and new tester invitations are outside standing internal-beta approval. Verify production entitlement rules and provider-event handling before enabling live Apple memberships.

Existing website members retain their current access while Apple's source-specific entitlement and deletion rules are verified. The long-term product is the app; redirecting the website later does not eliminate the server APIs, purchase verification, support, privacy or account-deletion endpoints.

## Evidence and scope

The read-only Apple audit checked app identity, version state, localization presence, screenshot sets, reviewer-field presence, selected build, subscription configuration, U.S. price points, availability and review screenshots. It did not expose reviewer secrets, enter financial information, create an account, change metadata, declare legal/privacy answers, enable sales or submit anything. Private timestamped receipts stay outside version control. This documentation correction needs document/source checks, not another cloud deployment or signed beta.

Sources checked October 29, 2026:

- [App Review Guidelines — completeness, account access, privacy and account deletion](https://developer.apple.com/app-store/review/guidelines/)
- [App privacy details — include relevant third-party data handling](https://developer.apple.com/app-store/app-privacy-details/)
- [Manage App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)
- [Offer auto-renewable subscriptions](https://developer.apple.com/help/app-store-connect/manage-subscriptions/offer-auto-renewable-subscriptions/)
- [Submit an In-App Purchase — first subscriptions accompany an app version](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase)
- [Read a subscription's App Review screenshot](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-subscriptions-_id_-appstorereviewscreenshot)

## Purchase preparation recovery candidate

The current candidate addresses unbounded native preparation and purchase-sheet context after a tester reported the whole app becoming unresponsive. It does not establish the cause of that physical-device freeze. On iOS 18.2+, purchase confirmation is tied to the actual attached, visible foreground controller; compatible scene/fallback APIs remain for older iOS. Presentation is rechecked after all asynchronous preparation, and another native modal prevents starting a purchase.

Earlier-purchase reads have a 15-second deadline and native purchase preparation a 30-second deadline. Expired continuations cannot start a purchase, resolve twice or release a newer operation's lock. The deadline ends before Apple's payment confirmation starts; that confirmation is not timed out or retried automatically. Client recovery checks coalesce, and a second purchase, restore or subscription-management operation is rejected while a purchase remains unresolved, including after closing/reopening account settings.

Reopening account settings during an unfinished purchase or restore in the current app session now reads that existing operation lock before presenting the offers. **Sync purchase first** stays disabled as a purchase action, the recovery controls open, and the status explains how to finish or cancel with Apple. Restore and Manage also stay disabled until the operation settles; Sync and the parent Close remain usable. Syncing while Apple is still open does not unlock Subscribe or claim that the operation has ended. After the operation settles, explicit Sync refreshes the normal offer. This adds no native call, purchase retry, receipt write, polling or stored transaction state; account switching preserves the same global operation guard.

Progress and support codes distinguish earlier-purchase checks, preparation, confirmation, verification and finishing. Known pre-confirmation failures let the user explicitly retry; uncertain purchase results require Sync/Restore. Slow confirmation leaves the parent Close action available. These client/native changes require compilation and a launched JavaScript-to-native deadline probe on a Mac simulator, browser checks and a protected signed beta before another physical-device test. Test-only forced delays are injected exclusively into the generated unsigned Debug source and must be absent from the signed release.

## Build-169 app transaction recovery (superseded)

The physical build-168 report localizes the failure to `AppTransaction.shared`, before `Product.purchase`: `app_receipt/StoreKit.StoreKitError:2`. This numeric code alone does not establish a specific StoreKit error case or a completed purchase. The owner reports Paid Apps, bank and tax setup are now Active; this is user-reported, not a new financial-dashboard audit.

Purchase and explicit Restore now use Apple's documented `AppTransaction.refresh()` recovery once when the cached app transaction throws or is unverified. Refresh can ask for App Store authentication. Canceling stops the attempt, and a verified app transaction with the correct bundle and expected Sandbox/Production environment remains required. Price discovery and ordinary pending-transaction reads never prompt for authentication. Read deadlines pause before the interactive Apple sign-in and resume for remaining purchase preparation; the operation lock stays held until the attempt completes. No payment confirmation is timed out or retried automatically. The server still verifies the signed purchase, account token and current subscription status before durable acknowledgment and transaction finishing.

The unsigned simulator probe exercises recovery, one-refresh limits, unverified results, cancellation and refresh errors without signing into Apple or making a purchase. It does not replace a physical sandbox purchase, sync and restore. Retest those on the next released beta. See [Apple's app transaction refresh documentation](https://developer.apple.com/documentation/storekit/apptransaction/refresh%28%29).

## Internal sandbox transaction verification

The physical build-169 report shows that the explicit app-transaction refresh also failed: `app_authentication/StoreKit.StoreKitError:2`. This is still before the subscription purchase call. Requiring the free app's download transaction is blocking the purchase flow. The beta now verifies actual subscription transactions independently of app-download verification. No `AppTransaction.shared` or `AppTransaction.refresh()` is called.

A signed `TiqApplePurchaseChannel=TestFlightInternalSandbox` value binds the native bridge to Sandbox. Missing or altered identity/channel values, Production requests and Xcode environments are rejected. Xcode exports this pipeline as TestFlight Internal Only; upload validation checks the channel and internal-only export setting, and release verification must confirm Apple's `buildAudienceType=INTERNAL_ONLY`. A future public launch requires a separately reviewed production purchase channel and App Store eligible artifact. Do not submit this internal beta publicly.

Native transaction delivery, capture and finishing require a StoreKit-verified transaction for com.tenaceiq.app in Sandbox, an allowed monthly product and the account token. The server independently verifies Apple's signed transaction, bundle, environment, subscription group, U.S. storefront, ownership token and current subscription status before durable acknowledgment; those checks remain unchanged. No access is granted from the build flag. No production sales are enabled. Physical sandbox purchase, sync and restore are still pending an iPhone retest.

The native runtime probe checks that production, Xcode, missing-channel and wrong-bundle inputs are rejected. The simulator boots before compilation, so its existing runtime deadline does not include cold boot; diagnostics have their own bounded deadline.

Sources: [AppTransaction describes purchase of the app](https://developer.apple.com/documentation/StoreKit/AppTransaction), [Transaction environment](https://developer.apple.com/documentation/storekit/transaction/environment), [TestFlight Internal Only distribution](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases), [Apple build audience types](https://developer.apple.com/documentation/appstoreconnectapi/buildaudiencetype).

## Restore current verified memberships before optional account sync

The owner confirmed a successful build-170 Player sandbox purchase and sync on an iPhone. A matching read-only server check confirmed active Player access. The subsequent Restore test failed at AppStore.sync() with restore/StoreKit.StoreKitError:2 while the UI still showed active access. Purchase/sync is confirmed; successful physical restore remains unverified.

Restore now reads StoreKit's current entitlements first and sends verified, allowed, account-token-bearing subscription transactions through the same server verification and durable-acknowledgment path. It requests interactive App Store sync only when no such entitlement is available, then reads entitlements again. Read-only steps have a 15-second deadline; the optional Apple authentication prompt is not timed out. Native and client operation locks prevent another purchase, restore or management sheet while restore is unresolved. Unknown refresh failures and cancellation get restore-specific messages and do not revoke existing access or start another purchase.

Native probes cover existing-entitlement restoration without sync, empty-history refresh, refresh failure/cancellation and bounded-read lock recovery. Browser fixtures cover retry, unchanged active-membership messaging, sanitized diagnostics and transaction delivery at 320/390px. Synthetic/native probes do not establish successful physical restore; the next signed beta still needs that iPhone check. Server signature, current-status, ownership, environment and acknowledgment rules are unchanged.

Sources: [AppStore.sync is unnecessary for regular entitlement reads](https://developer.apple.com/documentation/storekit/appstore/sync%28%29?changes=_4), [currentEntitlements](https://developer.apple.com/documentation/storekit/transaction/currententitlements).

## StoreKit environment routing and resubmission

The store candidate reads the verified `AppTransaction` environment in the native purchases plugin and sends it with membership and organizer checkout requests. This selects the corresponding Apple verifier and purchase-history scope; it is not a receipt or entitlement. A newly registered account can prepare a Sandbox purchase without an operator adding it to a tester allowlist. Only after Apple signature, current status, product, subscription group, environment and app-account-token ownership checks succeed may the server enable Sandbox entitlement delivery for that account. Sandbox records remain Sandbox records, and live purchase management excludes Sandbox history.

The two December 1 migrations add service-only, environment-scoped membership reads and token-bound Sandbox confirmation, and remove the old account allowlist condition from private league checkout preparation. Existing ownership, deletion, revision, cancellation and verified completion guards remain. Deploy the migrations before the new API/client, configure production and Sandbox checkout availability together, and verify a normal Free account as well as the complimentary demo account. Legacy Player/Captain products remain restorable; new subscription purchases use Pro.

Store exports now require iOS 16, matching the StoreKit APIs already used by the native purchase implementation. The offline prototype keeps its existing minimum. Full CI, native compilation, a signed App Store-eligible export, and physical-device Sandbox purchase/restore checks remain release gates. Assign that same export to the established internal testing group and select it for App Review after the checks pass.

Apple's Guideline 5.6 rejection did not identify a specific hidden feature. These changes correct an observed account-dependent purchase-availability difference; they do not establish what triggered Apple's finding. Ask App Review for the affected screen or reproduction steps, disclose the complete feature set and demo roles, and do not mark the rejection resolved without evidence. Keep reviewer credentials out of repository files and screenshots.

Sources: [AppTransaction environment](https://developer.apple.com/documentation/storekit/apptransaction/environment), [Configure in-app purchases for review](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases), [Complete review preparation](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/).
