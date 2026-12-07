# Competition operations

**Current release: TestFlight 378 (T1).** The tournament check-in, entry follow-up, explicit-decision and league scorecard-tally batches are verified and assigned to the usual group. All 20 gates, signed-package identity and beta notes passed. Apple's selected public build stays on 363. Local source checks below were recorded before this release; physical iPhone acceptance remains separate. Evidence: `output/mobile-testing-release-378-20261206/release-proof.json`.

**Queued after 378:** League follow-up search is locally verified source, not a distributed update. See the follow-up search section below. No public-review action is part of this batch.

The first-party native app adds five connected workflows to existing paid league and tournament tools. Player access remains free; no tier or store product changes are part of this work.

## League readiness

The league overview flags upcoming fixtures with missing dates, start times or venues, unconfirmed proposals, and postponements awaiting a new date. Score review and overdue-score attention retain priority. Each issue opens the existing match scheduler.

For a published native league, **Review round readiness** loads the next 25 attested scheduled fixtures and current confirmations from linked captains or entry contacts. It distinguishes missing court assignments and unlinked contacts. An incomplete match opens its exact scheduler; confirmations do not stand in for RSVP, availability or a lineup. Later rounds remain accessible through Schedule.

The league owner's round view shows each match's time, time zone, venue and court, with a count of the displayed matches needing attention. It distinguishes incomplete schedules, pending confirmations, separate follow-up for unlinked contacts, missing entry contacts and confirmed linked contacts. It never treats zero linked contacts as a confirmed schedule. **Complete schedule** opens the existing scheduler for that exact match directly, without an intermediate confirmation read or a save. **Review details** and **Review confirmations** keep the existing nested return to the round. Chronological order and the next-25 limit stay unchanged. The API already excludes cancelled and completed fixtures from this upcoming list; match-level links continue to explain their closed state. No API, schema, notification or recurring work changes are needed.

## Tournament event day and entry desk

From Tournament Desk → an owned published event → Draw & courts, **Event day & entries** opens:

- Courts: waiting, ready to call, called, on court and finished. Both entries must be checked in and a court slot assigned before a call; doubles check-in means both partners are present. A call is bound to the current sides and slot. Results continue through the existing score workflow.
- Check-in: explicit review before saving an arrival or undo. An active court prevents an entry being checked out.
- Entries: withdraw, waitlist, confirm/promote and change a doubles partner before draw publication. A note goes to the linked applicant. Partner changes require eligibility, permission and the new partner's level. Original applicant attestations and payment records remain intact. A published field cannot be silently rewritten.

## Weather delays

League Schedule and tournament Draw & courts provide the same review flow. Select up to 50 unfinished eligible matches, choose a uniform delay of 1–1440 minutes, and review old and new start times before saving. Courts stay unchanged. Called or active tournament matches must first return to the queue.

The server checks the final collective schedule, including season dates, existing court/player bookings and tournament round rest intervals. The database locks the affected competition and saves the batch atomically. A failure rolls back the entire batch. The original request UUID and intent digest prevent a lost reply from duplicating a saved batch. The app requires checking the saved receipt before offering the same retry.

When selected, one current schedule update is added per eligible linked account using the existing Updates channel. Notification preferences, blocks and account deletion are respected. There is no new email/SMS service, polling job or guarantee of device push delivery. Unlinked people need separate follow-up.

## Durable schedule confirmations

**Schedule confirmations** is available on private-team practices, native league matches and a player's tournament My Event match; organizers can also open it from the event-day queue. Confirmation records live in a private account-owned table. Time, time zone, venue/court, status and participant binding form the canonical digest. A meaningful schedule change requires a fresh confirmation. RSVP notes, unrelated results and refreshes do not reset it. The practice screen preserves an unsaved RSVP note while a confirmation sheet is open.

Captains and owners can see grouped coverage only within their authorized resource. Ordinary players receive only their own confirmation. Unlinked groups are identified as separate follow-up, rather than counted as people who ignored a request. Repeating the same confirmation keeps its original timestamp. Account deletion cascades to its stored confirmations and operation receipts.

## Confirmation follow-up

Captains and organizers can filter confirmation coverage by **Needs confirmation**, **Unlinked**, or **Confirmed**. The full list places outstanding confirmations first. The assigned court appears with the saved time, time zone and venue.

For an open, complete schedule, **Review reminder** prepares a message for one linked player or entry contact. **Review details to share** gives unlinked contacts separate reply instructions. Review the message, then copy it or choose a recipient in the native share sheet. Other contacts' confirmation states are not included in the message. Replies outside the app do not alter its confirmation counts.

Before copying or sharing, the app rechecks the signed-in account, current manager access, recipient status and exact schedule. Changed details or a new confirmation require reviewing the current list again. Incomplete or closed schedules, confirmed contacts and ambiguous duplicate names do not offer a reminder. This uses the existing read API; it adds no migration, automatic messages or recurring job.

### Exact schedule links

Linked-contact reminders include `/schedule/confirm?source=…&resource=…` for one practice, league match or tournament match. The URL contains no player names, account ID, roster or access token and grants no access. The existing confirmation API verifies the recipient's own account and membership before returning details. Opening a link only reads; confirming the current revision still requires an explicit tap.

Supported native builds open these links directly from in-app chats, keep an unfinished form in place, and clear an open confirmation on sign-out or account changes. The existing short-lived, memory-only app-link handoff supports sign-in continuity. External links have a complete browser fallback with sign-in/free-account return paths, private metadata, no-referrer headers, and no advertising or analytics. Unlinked contacts continue to receive separate reply instructions.

OS-level website associations and the Android manifest are deliberately unchanged. External email/SMS links therefore use the browser fallback; the synthetic cold-link tests verify the app handler, not OS association delivery. Any future automatic external-to-app activation must be coordinated with a public app version that supports the route. Do not expand those associations while the older public-review build remains selected.

Deploy the browser route, its shared view dependencies and privacy rules before distributing reminders containing these URLs. No schema or API-contract migration is needed. Keep the current Apple review unchanged.

## Confirmation return destinations

The shared confirmation sheet names the task it returns to: an open player's practice returns to **RSVP**, a closed practice to **practice**, captain management to **practice**, league coverage to **league**, event-day coverage to **event day**, and a tournament entry to **My Event**. Moving into a match from round coverage provides **Back to round** before leaving for the league. The browser fallback uses **Close details** and restores focus to **Open schedule details**.

These controls use the existing close/back behavior. They preserve the underlying task, notes and original opener, and do not save an RSVP, mark another player's confirmation, or change the schedule. Filters now share an adaptive layout in native and browser views: compact normal-text rows, whole-word labels at enlarged text, and a maximum of two columns.

If a confirmation receives a first-party `409 stale` or `409 closed` response, the sheet makes one authenticated read of the latest schedule and asks the player to review it. It never repeats the save. Closed practices offer no confirmation action; failed recovery or removed access clears the old details and requires an explicit check. A lost save reply also requires a read-only check. Saving a practice confirmation explicitly states that the RSVP is unchanged. The connected API/SQL browser tests cover these cases without production traffic. The additional read occurs only after an explicit rejected confirmation, with no polling or recurring work.

Successive verified reads of the same account and event mark changed **When**, **Where**, and **Court** details as **Updated**. These are changes observed while the sheet is open, not a saved schedule history or a comparison to an earlier confirmation. New events start without markers; a failed read clears them along with the details. Removed court assignments show **Not assigned**. Cancelled and completed events name their state before the schedule details, offer no confirmation action, and hide captain confirmation lists and reminders so they do not imply more follow-up is needed. Native and browser views share these behaviors with no additional reads or saved data.

The shared view's optional ninth argument is now `{className?, returnLabel?}`. Migrate the browser component and shared module together when preparing a web release; the default remains **Back** for standalone app links. This is a client-only change with no new API, schema, notification producer or recurring work.

The native handoff, readability and round-view updates are available in TestFlight **369**, verified and assigned to the established T1 group after all 18 release gates passed. The matching browser fallback shipped through PR **1888**, production commit `735b04a8491cae8624f957de10665c369cde71cf`, after its six release gates and bounded live Safari/Chrome smoke passed. Apple's selected review build was left on **363**. Physical iPhone acceptance of 369 remains separate from browser and package verification.

## Round attention follow-up

The round attention, scheduling, follow-up and recovery updates below are verified in **TestFlight 370**, with T1 assigned, all 18 CI gates passed, and the signed app matched to the tested bundle. Apple's selected public build stayed on **363**. No database migration, API deployment or Android release was required. Physical iPhone acceptance remains pending. Release evidence: `output/mobile-testing-release-370-20261205/release-proof.json`.

Round readiness now offers **All matches** and **Needs attention**, with counts for the loaded round. The attention list includes missing logistics, pending linked confirmations and contacts needing separate follow-up. Confirmed, cancelled and completed matches stay available in All matches. The 25-match boundary remains explicit; a clear attention list does not imply that availability or lineups are complete.

Switching filters makes no request or write. Opening a filtered match retains its original identity. Back to round reloads the current round, keeps the selected filter and focuses the same match even if rows move. If that match no longer needs attention, focus returns to the selected filter and the empty state explains the loaded scope. Detached match actions and busy or inactive filter controls are ignored. The filters reuse the existing adaptive navy controls and lime selected state, without new artwork or surfaces.

This follow-up is included in TestFlight 370. It adds no API, migration, polling, notification or saved preference. Focused phone-engine regressions cover mixed, resolved, closed, empty and next-25 lists, exact scheduler handoffs and return focus. Full release gates and physical iPhone/VoiceOver acceptance remain separate. Evidence: `output/round-readiness-attention-20261205`.

### Return from scheduling to the round

Completing schedule details from a round, including a match opened inside the round, now labels the scheduler's exit **Back to round**. Cancelling returns to a freshly read round with the same filter and match. A saved or uncertain change first refreshes the parent league through its existing authorized read, then reopens round readiness with the original context. The returned view uses current logistics and confirmation counts; it does not replay a save or mark a player confirmed.

If the league refresh fails, the old readiness sheet stays closed. An explicit Refresh retries the read and retains the round context. Lost scheduling access, a different league/account, or a disposed parent prevents automatic reopening. Scheduler exits during an in-flight write are ignored. Standalone scheduling and postponement keep their existing destinations. The context is session-local and contains only the round ID, selected filter and match ID, with no persistent preference or background polling.

This follow-up is included in TestFlight 370. It reuses existing scheduling, notification, stale-version and purchase rules, with no API, schema, artwork or store-submission change. Evidence: `output/round-scheduler-return-20261205`.

### Follow up from a saved match

A confirmed scheduling receipt now shows its saved court and offers **Review follow-up**. That action opens current confirmations for the exact match, with the existing linked/unlinked contacts, per-contact message review and freshness checks before copying or sharing. Notification preferences remain separate: opening follow-up sends nothing, and an external reply never becomes an app confirmation automatically. Postponement receipts do not offer schedule-confirmation follow-up.

**Back to saved match** restores the receipt and its opener. Native Back first leaves a message preview, then the follow-up sheet, before leaving the scheduler. A disposed scheduler removes its child sheet; late reads and detached controls cannot reopen it. Failed or revoked reads withhold contact details. This uses the existing navy controls, permission checks and transport, without new API, schema, notification or artwork changes. It is included in TestFlight 370. Evidence: `output/saved-match-followup-20261205`.

### Back while schedule details load

Back now leaves a read-only confirmation load immediately, through either the on-screen control or native navigation. Leaving a loading match inside a round restores the selected round/filter and performs its normal fresh read. Request generations and captured resource IDs prevent a late result from replacing that view, moving focus or changing its busy state. Already-started network requests may finish; their results are ignored after navigation, with no retry or polling.

Confirmation writes and copy/share verification remain protected until their operation settles. A definitively rejected stale/closed confirmation becomes a read-only recovery check and allows Back during that check. Native Back in the league scheduler also matches the existing on-screen exit during a read, while writes remain protected. Detached Back and Refresh controls are ignored. No API, schema, permission, notification or visual-style change is introduced. This is included in TestFlight 370; Apple's submission is unchanged. Evidence: `output/schedule-loading-back-20261205`.

### Review what a reschedule changes

Before saving a league reschedule, **What will change** compares the current and proposed date, start time, venue, court and match length. Only changed details appear in that list; removing a court explicitly shows **Not assigned**. The full new schedule stays visible, and both its review and saved receipt name the league time zone. Returning to Edit details recalculates the comparison from the original loaded match. Court prefixes and an exact venue-name/address match do not create false changes.

New matches and postponed matches show their new slot without presenting a previous slot as current. A lost save reply withholds the comparison because the previously loaded slot may already have changed. Reviewing never saves or sends an update; the existing explicit save, notification choice, stale-version protection and uncertain-save handling remain in place. This native-only follow-up reuses the navy schedule controls and existing detail-list styles, without new artwork, API, schema, extra reads or recurring work. It is included in TestFlight 370, with Apple's review unchanged. Evidence: `output/reschedule-comparison-20261205`.

### Unfinished schedule changes

Leaving an edited match schedule asks whether to **Keep editing** or **Discard changes**. Returning to the draft preserves participants, date, time, venue, court, match length, notification choice and the last focused field, including incomplete values that cannot yet be submitted. Native Back or Escape cancels the discard choice. Native Back from a reviewed schedule first returns to its form, retaining the existing editing flow.

Untouched forms leave immediately, including a match whose former venue is no longer selectable. Explicit discard keeps the existing return destination and round filter. Saved receipts, read-only loads, uncertain-save recovery and postponement keep their existing behavior; active writes remain protected. Detached forms and controls cannot submit or resurrect a discarded view. Drafts remain in memory only and are cleared on disposal. This native-only change adds no API, schema, extra reads, automatic saves, messages or persisted preference. It is included in TestFlight 370; Apple's submission remains unchanged. Evidence: `output/schedule-draft-protection-20261205`.

### Load the current schedule after a declined save

A declined scheduling save with a `409` response offers **Load latest schedule** directly in the editor. The app keeps the draft until that action is chosen. Changed drafts require an explicit replacement review, with **Keep editing** available; unchanged drafts can load immediately. This action performs one authorized schedule read, clears the old proposal and reopens the exact selected match with its current version. A new match remains a new match. Reviewing and saving again are separate actions with a new request ID.

Failed or revoked reads withhold the previous match details and offer an explicit retry for the same target. A removed or no-longer-editable match returns to Manage schedule. Back stays available during the read, and late results cannot reopen the scheduler. Returning to the league after a requested reload refreshes its current data and preserves the existing round context. Overlap errors can still be corrected directly. Lost or uncertain save replies retain their existing same-request retry, without offering a reload that could abandon the pending save. No API, schema, notification, recurring work or artwork changes are added; the work is included in TestFlight 370 with Apple's submission unchanged. Evidence: `output/schedule-conflict-reload-20261205`.

## Reminder return context

Leaving a reviewed reminder now says **Back to confirmations** and returns focus to the same contact, preserving the selected confirmation filter and list position. Native Back and Escape use the same return path. Copying or sharing still requires a fresh account, recipient and schedule check; returning to the list performs no read, save or send. The saved-match receipt and round remain the next destinations after leaving confirmations.

Controls from an earlier rendering cannot switch the selected recipient, replace a current preview, copy/share another message or confirm a newly loaded schedule. Disabled controls and inactive views are ignored. Return context stays in memory for the current schedule and clears on refresh, failed verification or disposal. Existing stale-schedule, uncertain-save and in-flight export protections remain in place.

This follow-up is included in **TestFlight 371**, verified and assigned to T1 after all 19 release gates passed. The shared confirmation view also supplies the browser fallback; carry it with the next scoped web parity release rather than deploying the native branch. No API, schema, notification producer, saved preference or artwork change was required. Apple's selected public build stayed on **363**. Release evidence: `output/mobile-testing-release-371-20261205/release-proof.json`.

Focused verification passed 64 unique Chromium/WebKit phone scenarios, including real API handlers against isolated SQL, plus 15 unit tests, the full project typecheck, focused lint and the internal first-party bundle. One WebKit integration case initially timed out before clicking; the complete six-case WebKit lane passed separately with unchanged source and deadlines. Evidence: `output/confirmation-followup-return-20261205/verification-proof.json`. The league and Match Day readiness CI workloads were subsequently separated for the full 19-gate release run. Physical-device acceptance remains separate.

## Organizer work queues (TestFlight 375)

League coordinators can narrow **Needs attention** to **All follow-ups**, **Missing scores**, or **Corrections**. Counts cover the loaded matches. The original oldest-first order, reminder cooldowns and scorecard actions stay intact. Switching the filter keeps the existing cards and feedback in place without a request. The chosen filter survives refreshes and scorecard returns, including a correction that has since been resolved; an empty filtered queue offers a clear path back to all follow-ups. Leaving the league resets the filter.

Tournament organizers can combine entry/court search with **Waiting**, **Ready to call**, **Called**, **On court**, or **Finished** on Event day’s Courts view. Each option shows its division count, and the visible-match summary reflects both filters. **Clear filters** restores all matches and returns focus to the status field. Queue selection survives Check-in/Entries view changes, refreshes, reviewed changes and lost-reply recovery; a division change or a newly opened desk starts with all matches. Fresh counts use the existing court-call identity and schedule checks, so a call for an old time is not treated as current.

Both views use the existing navy field colors, readable count summaries and 44px controls. Filters add no API, database write, notification, polling or paid service. Existing role checks, review/save steps and receipt recovery are unchanged. The multi-court test fixture now retains other courts’ calls when one match changes, matching the real desk behavior.

Focused local verification covers both phone engines, enlarged 320px and normal 390px layouts, combined search/status filters, zero-result recovery, disabled/detached controls, removed coordinator access, reminder feedback, refreshes, scorecard return and reviewed/lost-reply court calls. These changes shipped in TestFlight 375 after all 20 release gates and signed-package checks passed. Apple’s public review was not edited. Evidence: `output/organizer-work-queues-20261206/verification-proof.json`.

## Protect unfinished tournament court assignments (TestFlight 375)

Tournament scheduling now follows the league editor’s **Keep editing** / **Discard changes** pattern. Back asks before leaving changed date, time or court fields. Refresh offers **Discard and refresh** before replacing edits with the current draw. Untouched or fully reverted forms leave immediately.

Keeping edits preserves incomplete values, the last focused field, text selection and the editor’s scroll position. Native Back or Escape cancels an open discard choice and returns to editing. Returning to the draw restores the same assignment action. Drafts stay in memory and clear when the tournament closes; old forms and discard controls cannot submit or replace a later edit.

Existing explicit save, deterministic error handling, same-write retry after a lost reply and result editing remain in place. Keeping, discarding or returning from a draft adds no save or message. An explicitly confirmed refresh uses the existing single draw read. This change reuses existing navy/lime dialog controls without new artwork, styles, API, schema, permissions, polling or paid services. It shipped with the organizer filters in TestFlight 375 after all 20 release gates and signed-package checks passed. Apple’s public review was not edited.

Focused Chromium/WebKit checks cover enlarged 320px and normal 390px prompts, incomplete values, caret/focus return, untouched/reverted forms, refresh, native Back/Escape, deterministic save rejection, lost replies, disposal and detached controls. The existing draw-publication and played/walkover/retirement result flows are included as regressions. Evidence: `output/tournament-slot-drafts-20261206/verification-proof.json`.

All 20 unique phone-browser checks pass, alongside full-project typechecking, focused lint and the internal first-party bundle. Two initial focus assertions expected Court even though Start time was edited last; the corrected last-field assertions passed in both engines, with both reports retained. The complete tournament selection is now 170 cases, including both feature batches. Build 374’s tournament job took 780 seconds under its unchanged 1,200-second cap. The planning estimate for the expanded selection was 904 seconds, scaling measured test time by case count without modeling case complexity or runner variation. No runner, timeout, worker, coverage or retry setting was changed. Planning evidence: `output/tournament-slot-drafts-20261206/capacity-note.json`. Before signing build 375, the complete tournament job passed all 170 cases in **15m19s**, leaving **281 seconds** under the same cap. This is an observed candidate runtime, not a controlled comparison with the planning estimate. Release evidence: `output/mobile-testing-release-375-20261206/tournament-runtime-note.json`.

## Match check-in from the court queue (TestFlight 376)

Waiting tournament matches now identify missing dates, start times, courts and entry check-ins separately. A match awaiting earlier results does not offer check-in for provisional participants. Unrecognized entry details require review rather than creating an arrival for an unknown name.

Organizers can choose **Check in [entry]** directly from the match card. The existing review and explicit save remain required, with a reminder to check in a doubles entry only when both partners are present. Cancelling returns to the same entry action. A saved arrival returns to the next check-in or court-call action on that match, retaining the selected status, search and list position unless scrolling is needed to keep the next action visible. If the updated match leaves the filtered queue, focus returns to Match status and the existing empty-result recovery remains available.

Lost replies still require **Check saved change** before the same reviewed write can be retried. Busy, detached and disposed shortcuts cannot open a new review or save an arrival. Return context stays in memory and clears on completion or disposal. This reuses existing permissions, revision checks, receipt recovery and navy controls; it adds no API, schema, automatic messages, polling, artwork or saved preference. The batch shipped in TestFlight 376 after full release gates and signed-package verification; Apple’s public review stayed unchanged.

Focused phone-browser verification covers exact blockers, 320px enlarged text, 390px layouts, review cancellation, doubles, lost receipts, retained filters, queue reordering, visible focus, inactive controls and disposal. Existing court-call, confirmation, entry-management and account-change flows are included as regressions. Earlier parallel Safari timeouts and subsequent passing serial runs are retained with unchanged assertions and deadlines. Evidence: `output/tournament-match-check-in-20261206/verification-proof.json`.

## Complete tournament assignments from Event day (TestFlight 376)

An eligible waiting match with missing date, start time or court offers **Set time & court**. It opens the existing assignment editor after a fresh read of the exact division and match. A removed, completed or already-assigned match offers no stale form and never falls back to another match. Rescheduling a complete assignment stays in Draw & courts.

The editor retains the existing explicit save, conflict checks, unsaved-draft choices and same-intent retry after an uncertain save. Back returns to **event day**, including during a read-only load; late replies cannot replace the queue. A failed fresh read withholds the form until an explicit retry. An uncertain write keeps Refresh disabled while the existing Retry save action is available. Each editor has its own accessible heading target when opened above another draw editor.

A confirmed save returns to a fresh Event day read with the same search and match-status filter. Cancelling also returns through one desk refresh and restores the original scheduling action when still available. If an assignment makes the match ready, the next check-in or court-call action receives visible focus; a match leaving the filtered list returns focus to Match status. Parent desk controls stay inactive while the editor is open. Current division, match identity and access are checked again through the existing authenticated APIs. Changed draw revisions also refresh the parent draw on return.

Opening makes one plan read; returning makes one event-desk read. Only an explicit save writes an assignment, using the existing schedule-update behavior. The targeted editor reuses compact Event day styling, with no new CSS or artwork. No API, schema, billing, notification producer or polling changes are introduced. The synthetic fixture now applies slot writes to their requested match rather than always changing the first match. This batch shipped in TestFlight 376 after full release gates and signed-package verification. Apple’s public submission stayed unchanged.

Focused verification covers exact-match binding, 320px enlarged text, 390px layouts, retained filters, fresh already-assigned or removed matches, read failures, read-only Back, conflicts, lost save replies, inactive parent controls and disposal. Original check-in, entry-management, draw-publication, score/result and draft-refresh flows are included as regressions. Initial duplicate heading IDs were corrected for nested dialogs; failure evidence and passing checks retain the same assertions and deadlines. Evidence: `output/tournament-queue-scheduling-20261206/verification-proof.json`.

## Results from the on-court match card (TestFlight 376)

An organizer can choose **Record result** on an on-court Event day match. The existing result editor loads the exact current division and match, checking the players and saved date/time/court against the card. A changed match or an already-recorded result offers no stale form. Corrections remain available through Draw & courts.

Played matches, walkovers and retirements retain the existing result validation and explicit save. A walkover needs a winner without an invented score; a retirement can keep an unfinished score. Confirmed results return to a fresh Event day queue with the same search and match-status filter. A visible finished match receives focus on its saved winner/score summary, even when the winner also appears in the next round. If it leaves the filtered list, focus returns to Match status. Draw advancement stays with the existing server operation.

Both the Event day shortcut and the original draw editor protect unfinished result fields on Back or Refresh. **Keep editing** preserves outcome, winner, incomplete score, focus and text selection; native Back or Escape cancels the discard choice. Unchanged forms leave directly. Returning to the draw restores the exact result opener. Uncertain saves retain the existing same-intent retry, with Refresh disabled in the targeted editor. Detached forms, inactive parent controls, disposal and late reads cannot save or replace another match.

Opening makes one authenticated plan read; returning makes one event-desk read. Only an explicit save posts a result. There is no new API, schema, entitlement, notification producer, polling, artwork or CSS. The fixture uses the real knockout preview, preserves court slots during advancement and enables the existing isolated event desk for result scenarios. This batch shipped in TestFlight 376 after full release gates and signed-package verification. Apple’s public submission stayed unchanged.

Focused verification passes **54 unique phone-browser checks** in Chromium and WebKit: 28 result-entry cases and 26 scheduling, check-in, entries, draw, result, trophy and draft regressions. Coverage includes 320px enlarged text, 390px layouts, played/walkover/retirement outcomes, raw draft and caret retention, stale match details, uncertain replies, inactive controls and disposal. Initial dropdown selectors were corrected to use their accessible combobox roles; a finished result summary now scrolls to the center when focused so it is fully visible. The original failures and final passing checks retain the same assertions and deadlines. Lane/group guards, full-project typechecking, focused lint and the internal first-party bundle are recorded with the local evidence. Physical-device acceptance remains separate. Evidence: `output/tournament-event-day-results-20261206/verification-proof.json`.

The three Event day batches shipped together in **TestFlight 376** after all **20 release gates** passed on [run 47692741140](https://github.com/TNM91/tennis-data/actions/runs/47692741140). The signed internal package matches tested source, T1 is assigned, the usual tester remains enrolled and beta notes are saved. Full verification passed 6,933 unit tests in 1,162 files, lint, typechecking and the production build. All 230 tournament checks passed: 152 draw and 78 Event day cases in both engines combined. No API, schema, website or Android deployment was needed; Apple’s selected public build stayed on 363. Physical-device acceptance remains separate. Evidence: `output/mobile-testing-release-376-20261206/release-proof.json`.

## League score-review return context (TestFlight 377)

Back and **Return to score review** keep coordinators in their review workflow. **View updated standings** remains an explicit action on an approved scorecard. Completing the queue and returning to Overview focuses the current review action or the **You’re caught up** summary, rather than changing tabs automatically. Approved results still update standings through the existing server operation.

Returning from a correction preserves the selected follow-up filter and list position. An unchanged correction restores its visible scorecard action without a read. A changed scorecard uses the existing league refresh; if the correction has left the filtered queue, focus returns to Follow-up status, including a retained empty Corrections queue. An unavailable queue falls back to the existing league heading without restoring removed coordinator controls.

Score actions and follow-up filtering stay inactive beneath another league tool. Detached, hidden or disabled openers cannot reopen a scorecard or send a reminder. Existing reminder cooldowns, current-account checks, score validation and same-intent lost-save recovery remain unchanged. No new read, write, notification producer, API, schema, preference, CSS or artwork is introduced. This batch shipped in TestFlight 377 after full release gates and signed-package checks; Apple’s public submission stayed unchanged.

Focused checks pass **32 unique phone-browser scenarios** in Chromium and WebKit: 16 new return-context checks and 16 regression checks covering captain resubmission, individual walkovers, explicit standings navigation, retained filters, role changes and reminder cooldowns. New synthetic resubmissions clear their former correction note, matching the existing scorecard contract; initial rejection evidence and final passing runs are retained with unchanged assertions and deadlines. Full-project typechecking, focused lint and the internal first-party bundle are recorded with the verification evidence. Physical-device acceptance remains separate. Evidence: `output/league-review-return-20261206/verification-proof.json`.

The current navigation listing retains all 940 previous cases and adds eight, for **948 cases per engine**. Every Safari case is selected exactly once across the same eight jobs, with 20 release gates and unchanged workers and deadlines. Using build 376's case timings, the largest measured setup/reporting overhead (129 seconds) and a conservative 45 seconds per new case estimates the busiest lane at **1,155 seconds** under its unchanged 1,500-second cap. This is a planning estimate; runner variation and changed path duration are not modeled. The next signed release still requires all hosted gates and measured runtimes. No cloud run was dispatched for this source batch. Evidence: `output/league-review-return-20261206/navigation-allocation-proof.json`.

## Search the league score-review queue (TestFlight 377)

Coordinators can use **Find a team or player** to narrow the loaded pending scorecards. Search ignores case and extra whitespace, preserves the returned queue order, and shows matching/loaded counts. A search with no matches offers **Clear search** without making another request. An empty review queue remains distinct from a search with no matching scorecards.

Opening a scorecard keeps the search and queue position in memory. Back and **Return to score review** use the existing fresh queue read, then focus the same pending match when it is still visible. Approval or correction requests remove that entry from the pending queue; focus returns to the retained search when the match no longer matches. Reordered entries keep their exact match identity. Failed, revoked or duplicate-ID reads withhold the previous list until an explicit reload succeeds; search context survives that retry and clears when the score view closes.

Queue, scorecard, form and discard controls must belong to the current live view before they can act. Hidden/detached entries cannot open a different match, and an obsolete approval button cannot approve a later scorecard. Existing draft protection, explicit standings choice, score validation and same-request recovery remain required. Read-only failures now identify a load problem rather than suggesting a score change was sent.

Search adds no request, save, automatic message, API, schema, preference, CSS or artwork. Returning from a scorecard still makes the existing one queue read. The synthetic multi-match fixture validates the existing write contract, binds receipts to the requested match and models pending, approved and returned cards separately. The batch shipped in TestFlight 377 after full release gates and signed-package checks; Apple’s current submission stayed unchanged.

Verification passes **52 unique phone-browser scenarios** in Chromium and WebKit: 20 new queue checks and 32 regression checks. Coverage includes 320px enlarged text, 390px layouts, whitespace/case search, zero matches, clear, reordered returns, exact-match approvals and corrections, lost receipts, failed/revoked/duplicate reads, draft protection, detached controls, account changes and late replies. Four additional layout executions capture the visible modal rather than a child taller than its scrolling viewport. Full-project typechecking, focused lint and the internal first-party bundle are recorded with the local evidence. Physical-device acceptance remains separate. Evidence: `output/league-score-queue-20261206/verification-proof.json`.

Navigation selection now contains **958 cases per engine**, retaining all 948 previously queued cases and adding ten. The same eight Safari jobs select each case once, with 20 release gates and unchanged workers/deadlines. Using build 376 case timings, 129 seconds for the largest observed setup/reporting overhead and a 45-second allowance for each of the 18 cases added since that release estimates the busiest lane at **1,323 seconds**, below the unchanged 1,500-second cap. This is a planning estimate, not a hosted measurement or guarantee; the next signed candidate requires all full gates and observed runtimes. The readiness job's separate 100-second margin is unaffected. No cloud run is needed for this source preparation. Evidence: `output/league-score-queue-20261206/navigation-allocation-proof.json`.

The two league score-review batches shipped together in **TestFlight 377** after all **20 release gates** passed on [run 47707340733](https://github.com/TNM91/tennis-data/actions/runs/47707340733). The signed package matches tested source, T1 is assigned, the usual tester remains enrolled and beta notes are saved. Full verification passed 6,933 unit tests in 1,162 files, lint, typechecking and the production build. Navigation retains all 958 Safari cases (957 passed and the existing Training Inbox skip), with Chromium coverage intact; all 230 tournament checks passed. No API, schema, website or Android deployment was needed. Apple’s selected public build stayed on 363. Physical-device acceptance remains separate. Evidence: `output/mobile-testing-release-377-20261206/release-proof.json`.

## Tournament check-in follow-up (TestFlight 378)

Released in 378 after full verification. The local source-check details below describe implementation work before this release.

In Event day → Check-in, organizers can choose **All entries**, **Not checked in** or **Checked in** with counts for the selected division. Totals count doubles pairs as entries, rather than claiming both players checked in separately. Search ignores case and extra spaces and combines with the status filter without another request. Completed check-in and an empty division have distinct messages.

Cancelling a review returns to its exact entry. A confirmed check-in or undo uses the returned desk snapshot, keeps search/status, and focuses that entry's current action, even when entries reorder. If the entry has left the filtered list, focus returns to Check-in status. Lost replies still require checking the existing receipt before any same-intent retry; checking a saved change does not repeat the write. Failed or invalid reads do not restore old entry controls. Hidden rows, detached controls, busy refreshes and disposed desks cannot open a new review or change arrivals.

The status selection survives switches between desk views; the existing search reset on view changes stays in place. Changing division or closing the desk clears this check-in context. Existing court actions, arrival review, doubles permission copy, protected entry edits and confirmations remain required. No API, schema, automatic notification, polling, CSS or artwork change is introduced.

Focused verification passes **42 unique phone-browser checks** across Chromium and WebKit: 12 new check-in scenarios and 30 surrounding regressions. Coverage includes 320px enlarged text, 390px layouts, counts/search, doubles and empty divisions, cancel/save/undo with reordered entries, lost receipts, invalid refreshes, hidden/detached/busy controls and late disposed reads. Full-project typechecking, focused lint and the internal first-party bundle pass. The narrow-phone screenshots have been inspected. One follow-up type annotation leaves emitted test JavaScript identical to the passing run. Physical-device acceptance and all hosted release gates remain required before distribution. Evidence: `output/tournament-check-in-20261206/verification-proof.json`.

Tournament browser selection retains all **230 previous cases** and adds 12, for **242** total. The draw job keeps 152 cases. Event Day runs 45 Chromium cases in the original Match Day job and 45 Safari cases in the existing Coach assessment 3/3 job. Every case is selected once, both phone engines are retained and all original readiness/assessment commands remain. There are still 20 gates, with unchanged workers/time limits and no additional runners or browser installs. The next release must verify both Event Day steps, not just the Match Day job. Evidence: `output/tournament-check-in-20261206/allocation-proof.json`.

## Tournament entry follow-up (TestFlight 378)

Released in 378 after full verification. The local source-check details below describe implementation work before this release.

Event day → Entries provides **All entries**, **Pending**, **Confirmed**, **Waitlisted** and **Withdrawn**, with counts for the selected division. Status and case/whitespace-insensitive search combine without another request. Status labels use readable names. Registration actions identify the exact registration UUID instead of its list position.

Back from an unchanged form returns to that registration. Back from review keeps the edited fields, while a dirty-form exit still asks whether to keep or discard them. A discard performs the existing current-desk read, then returns to the entry or retained status filter. A confirmed promotion, withdrawal or partner change preserves search/status and returns to the current entry when visible; if the changed status/name removes it from the filtered list, focus returns to Entry status. A newly locked draw offers its current registration details without restoring an old edit action.

Partner permission, eligibility/level checks, required organizer notes and draw-publication locks remain required. Lost replies use the existing receipt check without another POST. Hidden, detached, busy and obsolete controls cannot open another registration or bypass a lock; owner changes/disposal ignore late replies. The status survives view changes and resets on division change or desk close; the existing search reset on view changes remains. No API, schema, notification, polling, CSS or artwork changes are introduced.

The synthetic desk validates writes with the production contract and updates the requested registration ID, including its derived partner display name. This makes reorder and multiple-registration checks meaningful. **54 unique phone-browser checks** pass in Chromium and WebKit: 12 new entry flows plus 42 prior checks. Full-project typechecking, focused lint and the internal first-party bundle pass; narrow-phone screenshots at 320px enlarged text and 390px were inspected. The first selector failure is retained; the corrected tests use the dropdown's exact accessible combobox role without changing assertions or deadlines. Physical-device acceptance and all hosted release gates remain required. Evidence: `output/tournament-entry-followup-20261206/verification-proof.json`.

Tournament selection retains all 242 earlier source cases and adds 12, for **254** total: 152 draw cases, 51 Event Day Chromium cases and 51 Event Day Safari cases. The existing engine split, 20 jobs, workers and test limits remain unchanged. Both Event Day steps must pass before distribution. Evidence: `output/tournament-entry-followup-20261206/allocation-proof.json`.

## Tournament entry decisions (TestFlight 378)

Released in 378 after full verification. The local source-check details below describe implementation work before this release.

A pending registration now starts with **Choose an entry decision**, rather than silently selecting Waitlisted. An explicit Confirmed, Waitlisted or Withdrawn decision is required before review; both browser validation and the submit guard reject an empty decision without a request. Existing registrations retain their current status. Back from an untouched pending form remains a clean exit.

Entry review shows the intended player/pair, the readable status transition, any partner change, an organizer-provided partner level when supplied, and the required player note. It uses the normalized, validated write payload and escapes player-entered text. Fees and payments remain unchanged. New reviews start at the top of the dialog so the heading and Back control are visible after a scrolled form. Saved return positions remain unchanged. Arrival, undo, call/start and return-to-queue reviews explain the relevant action; court instructions no longer appear on an entry review. After an uncertain save the review warns that the change may already be saved and preserves receipt checking.

Existing partner permission, eligibility checks, draft protection, exact-registration return, status/search, draw locks and same-intent receipt recovery remain required. **56 unique phone-browser checks** pass across Chromium and WebKit, including explicit decisions at 320px enlarged text, confirmation eligibility, review/Back, safe notes, single writes, promotions, partner changes, withdrawals, arrivals, court handoffs and stale controls. After the screenshot-driven review-scroll fix, 26 affected checks were repeated on the final source with new in-viewport heading and Back assertions; all pass. The 56-check regression run from immediately before that one-line fix is retained separately. Full-project typechecking, focused lint and the internal first-party bundle pass on the final source. Final narrow-phone review screenshots were inspected. The initial six selector failures remain in the evidence; test locators were corrected to match labeled paragraphs and the option's native disabled property, with existing assertions and deadlines retained. A new unfiltered-list case checks return to the still-visible registration, while prior filtered-list checks retain their status-filter return. Physical-device acceptance and all hosted gates remain required. Evidence: `output/tournament-entry-decisions-20261206/verification-proof.json`.

All 254 prior tournament cases remain, with two new executions for **256** total: 152 draw, 52 Event Day Chromium and 52 Event Day Safari. The entry-decision implementation introduced no API, database, CSS, artwork, website deployment or public-review change. It is included in TestFlight 378.

## League scorecard tally (TestFlight 378)

Released in 378 after full verification. The local source-check details below describe implementation work before this release.

Team scorecards show **Submitted court tally**, **Court tally to correct**, or **Official court tally** within the existing match header. Each side's count comes from the validated court winners, including walkovers and retirements. A tied count remains a tally; it does not invent a match winner or change league points. The summary identifies special outcomes and stays hidden while a captain edits a returned scorecard. Individual leagues retain their match result without a team-court tally.

Every recorded court now labels **Winner**, separately from the score or outcome. The scorecard names the order of the two sides for reading set scores, so a retirement winner is clear even if trailing when play stopped. Existing approval, correction, draft, receipt, return and standings operations remain unchanged. No additional request, notification, API, database, rating or pricing change is introduced.

The tally uses the existing navy context and premium tokens, with one divider instead of a nested panel. New phone checks cover 320px enlarged text and 390px, played/walkover/retirement totals, a 2–2 tie, one exact-match approval, invalid-winner refreshes, and transparent/no-side-border/no-shadow styling. The fixture derives court labels/formats for its multi-court cards.

Verification covers **34 unique phone-browser scenarios** across Chromium and WebKit. The initial 32-check regression passed. After the surface correction, six affected checks passed; the two walkover/retirement checks passed after scoping their new winner assertions to the exact court row. Both selector failures and the initial nested-panel screenshot remain in the evidence; no product logic, assertion or deadline was weakened to clear them. Final typechecking, lint and the internal first-party native bundle pass. Chrome 320px and Safari 390px header screenshots were inspected; physical-device acceptance and all hosted release gates remain required. Evidence: `output/league-court-tally-20261206/verification-proof.json`.

All 958 prior navigation cases per engine remain, plus two new cases per engine, for **960** each. The eight Safari lanes still select every case once, alongside Chromium, with the existing 20 gates and workers/time limits. The busiest planning estimate is 1401/1500 seconds, using the historical per-case model; it is not a hosted measurement or guarantee. The local source checks above preceded this release. The app changes are now included in TestFlight 378 after full CI and signing; the website/API and Apple review are unchanged.

## Combined league and tournament release (TestFlight 378)

All **20 gates** passed on [CI 47739054443](https://github.com/TNM91/tennis-data/actions/runs/47739054443); the [signed internal build](https://github.com/TNM91/tennis-data/actions/runs/47741353348) matches source `f63ab7f9eec0dd62121dea5701dab949dcc5bc9f`. Full verification passed 6,933 unit tests in 1,162 files, lint, typechecking and the production build. The first candidate exposed a stale CI guard that expected Event Day's old combined command. The guard now verifies both engines across the existing jobs, retained assessment shards, workers, caps and 20 gates. Ten focused guard/group checks and the complete new candidate pass; the earlier failure is retained. App bundle bytes were unchanged by that guard correction.

All **960 Safari navigation cases** were selected once: **959 passed**, with the existing Training Inbox skip retained. Chromium kept all 960 cases. All **256 tournament checks** passed: 152 draw, 52 Event Day Chromium and 52 Event Day Safari. Original Match Day readiness, schedule links, connected SQL and Safari assessment work remain required and passed. T1 assignment, tester membership, installability and saved notes are verified. No API, migration, website or Android deployment was needed. Apple's selected public build remains 363. Physical-device acceptance is not claimed. Evidence: `output/mobile-testing-release-378-20261206/release-proof.json`.

## League follow-up search (queued after TestFlight 378)

Coordinators can find a team or player in **Needs attention** and combine the search with **Missing scores** or **Corrections**. Matching ignores case and repeated whitespace, keeps the server's original order, and reports the number shown from loaded follow-ups. Status-option counts continue to describe the complete loaded queue. Clear search removes only the query and returns focus to the input. Typing, clearing and filtering make no network request or write.

Search and status survive an unchanged scorecard return, an approval and its receipt recovery, Refresh, and Schedule/Overview handoffs within the league. Returning from a resolved searched correction focuses the retained search; returns without a query retain the existing status-filter fallback. Leaving the league or changing accounts resets the context. Inactive, detached and hidden controls cannot change saved context or restore removed coordinator access. Existing reminder cooldowns, score permissions, revision/digest checks and approval writes remain unchanged.

All **36 phone-browser checks** pass across Chromium and WebKit, including 320px enlarged text and 390px, correction returns, lost approval receipts, exact retry bodies, reminder cooldowns, removed roles and account changes. Full-project typechecking, focused lint and the internal first-party native bundle pass. Final phone screenshots were inspected against current production styles. The initial typecheck found three missing DOM element types in the test fixture; those types were corrected, and the affected case passed again in both engines. Older generated validation CSS was refreshed from unchanged production styles before the final complete 36-check run. Initial evidence is preserved. Evidence: `output/league-followup-search-20261206/verification-proof.json`.

Selection retains all 960 previous navigation cases per engine and adds five, for **965 Chromium and 965 Safari cases**. The same eight Safari jobs cover every case once, and all 20 release gates, workers, deadlines and retries remain unchanged. Build 378 per-case timings, the largest measured 121-second overhead and 45 seconds per new case estimate the busiest job at **1025/1500 seconds**; this is planning evidence, not a hosted measurement or guarantee. Full hosted checks, signed-package verification and device acceptance remain required before distribution. No cloud run, native upload, API, database, CSS, artwork, website or Android change is included. TestFlight remains 378; Apple's public review is untouched.

## Deployment and verification

Apply these migrations in order after existing native publication/scheduling migrations:

1. `20261204000100_native_tournament_event_operations.sql`
2. `20261204000200_native_league_weather_delay.sql`
3. `20261204000300_native_schedule_acknowledgements.sql`

Then deploy the three account-verified API routes before distributing the native bundle. All RPC writes are service-only, authorize current account/role/publication ownership, reject stale reviews, and use no automatic HTTP retries. No external-data import is introduced. The database tests exercise actual SQL in isolated PGlite; API tests verify actor binding and request contracts; phone fixtures block external services and exercise the real native views and parent handoffs. These local tests do not prove physical-device push or a production migration.

TestFlight 370 is an internal UI release with no new migration or production API deployment. The current Apple review and Android submission remain unchanged. Future candidates still require the normal full release checks.
