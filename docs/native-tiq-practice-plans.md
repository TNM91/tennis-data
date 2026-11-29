# TiQ practice plans and player–coach alignment

Free players can turn a saved TiQ assessment into one private practice focus. Pro coaches can compare a player's explicitly shared self-assessments with their own observations, assign a practice block, and open outstanding work across their roster. These features use first-party records and the existing six-skill TiQ model.

## Player flow

My Lab → Your TiQ → **My improvement plan**. Choose a saved baseline, skill, measurable court target, 1–12 practices and a review date. One plan can be active at a time. Plans keep up to 24 dated practice notes and can be archived; the latest 25 summaries remain available in the screen. Assessment history can be paged when choosing a baseline or reassessment.

Assessment choices use the same date and six-skill TiQ label in practice plans, progress comparisons and the player–coach view. Multiple assessments on one date are numbered in save order among the loaded records, even when their scores match. Their saved IDs remain the selection values; the label does not change eligibility, sharing or a TiQ score. Assessment dates stay on their recorded calendar day in every device time zone.

My Lab also shows the current private practice plan's skill, target, saved practice count and review date. **Resume practice plan** opens that exact plan through the existing editor; **Review practice plan** appears once the count or date is reached. Opening either action logs nothing and never changes a TiQ score. Confirmed empty or finished-only plan lists hide this summary. The TiQ card labels its separate recommendation **Assessment focus**.

The summary makes one bounded account read on entering My Lab and reads owner-scoped device retry details. Its **Refresh** action is explicit; there is no polling. Plan-editor reads and confirmed changes update only this summary from the responses already loaded, without another home request or rerendering an assessment form. Generation and account guards prevent a late home response from replacing confirmed progress or another player's screen. Failed reads clear the summary and offer **Retry plan** and **Open plans**, rather than implying that no plan exists.

Closing the editor restores keyboard focus to the current resume/review button after the summary updates. When archiving removes the summary, focus returns to **My improvement plan**. The resume action remains clear of the bottom navigation at small phone widths with larger text.

An uncertain save immediately changes the home action to **Confirm plan update**, including after relaunch. Counts are labelled **Last confirmed** while recovery is required. A retry for a different plan never displays the current plan's target as if it belonged to that update. Unreadable device retries also direct the player into the existing explicit recovery flow. These handoffs add no backend, migration, collector, notification or automatic sharing.

**Open drill** opens the matching existing training drill. Logging practice is a separate, explicit action. **Retake self-assessment** returns to the real TiQ questions; the player can then finish the plan with the newly saved assessment. Practice counts never increase a TiQ score. Deleted assessments are not retained inside plan payloads: their resolved baseline/review displays as removed.

In the next native candidate, reverting an ordinary unsaved practice note and date restores eligible plan and coach actions immediately, without rebuilding the form, losing keyboard focus or making a request. Controls retain their original eligibility, including the requirement for a newer assessment before a progress review. A saved training session prepared for explicit plan logging still counts as unfinished work even if its copied note is cleared; its existing review/leave flow remains in place. Pending saves and unreadable retries stay locked for recovery.

An assigned coach block can be adopted using the player's own baseline. Its skill, target, count and date must match the current coach assignment. Baselines and practice logs remain private. **Prepare coach check-in** rechecks the current assignment and prefills the existing check-in editor; the player reviews and sends that check-in explicitly.

### Choosing what to share

**Prepare coach check-in** rereads the original plan and current assignment. The player sees the practice count and target, then selects any court notes to include. Notes start unchecked. The preview preserves their complete text; a selection over the existing 300-character proof limit asks the player to choose fewer notes. **Continue to check-in** rechecks the plan revision, assignment revision, matching block and coach connection before opening the existing editable recap. Assessment answers and IDs are not added to this recap.

**Send check-in** remains a separate action and explicitly completes the assignment. Discarding the unsent recap returns to the note choices. A failed preflight keeps those choices for retry; a changed plan or assignment returns to the latest plan for another deliberate selection. Account changes clear the chooser and ignore late reads. Uncertain sends use the existing saved-check-in lookup.

The plan shows **Awaiting coach feedback** after a confirmed check-in. Current coach feedback, its date and next focus appear on the plan after a refresh, including for a reviewed plan. A paused or unavailable connection hides that feedback. Updated assignment blocks direct the player to My Lab → Training inbox → Coach assignments. These reads happen only on opening, refresh or deliberate check-in actions; there is no polling, migration, new API endpoint or automatic note sharing.

**Add review to calendar** exports one calendar event with a stable UID and a reminder at the selected local time. The native file-sharing bridge already supports calendar files. The player finishes adding the event in their calendar, which controls the alert. This does not claim an APNs notification or a scheduled device alert, and exports no assessment answers, targets or private practice notes.

### Following through on coach feedback

After a plan is reviewed or archived, **Plan next practice** turns current, dated coach feedback into an editable private plan. The action is available only when the player has a saved self-assessment and no active plan. It rereads the original plan, coach connection, feedback and assessment history before opening the editor. Changed feedback requires another deliberate selection; a paused connection hides the cue. If another device created an active plan, the player can open that plan instead. A failed read keeps the saved plan available and requires a refresh before retrying.

The editor shows the complete coach cue, assignment title and feedback date. It starts with the latest player self-assessment and the previous plan's structured skill; the player can change either. A cue within the 240-character target limit is copied intact. Longer cues stay visible in full and ask the player to write a shorter measurable target. Practice count and review date remain editable. **Review plan** precedes saving; **Edit plan** preserves those choices. **Cancel new plan** saves nothing. An adopted coach block also supports review-to-edit, while its assigned skill, target, count and date remain fixed.

The new plan has no source assignment and shares nothing automatically. It does not modify the completed plan, coach feedback, assessment or assignment, and it does not issue another coach assignment. Only an explicit save writes the private plan. An uncertain save keeps its exact operation for retry after relaunch and disables editing until that write is resolved. Account changes clear the transient feedback and ignore late reads. This handoff adds no migration, endpoint, collector, background polling or paid service.

## Coaching flow

Coach workspace → student → Coach assessments → **Player & coach view**. Select the two dated sources. A coach sees only the self-assessments shared through that current connection. Partial coach observations say **Not observed**; they are never filled from the player's answers or converted into a coach-issued overall TiQ. Dates and court context remain visible.

**Plan practice block** creates an ordinary coach assignment with validated `tiqGrowth` metadata and its matching drill. Review precedes assignment. Existing quick drill assignments, player check-ins, coach feedback and follow-up tools continue to work.

The roster's **Up next for your players** section shows check-ins awaiting feedback, students needing a practice plan, and assigned blocks whose review date has arrived, oldest first. A row opens the exact student/assignment and reuses the existing write validation. A player awaiting feedback is not also told to start a new plan. Reads cover the latest 500 roster records and 2,000 assignments, return at most 25 attention rows, and label truncation. Errors are not displayed as zero tasks. The attention read updates its own region so a late reply cannot interrupt typing in roster search.

## Guided practice review

The plan's **Up next** action opens its drill, focuses the next practice log, starts a fresh assessment, or previews the latest eligible assessment when the practice target or review date is reached. These are deliberate actions; opening a drill or preview never logs practice or finishes a plan.

Both the review preview and the saved review show the starting and review dates, the chosen skill's self-rating labels and court descriptions. Higher, same and lower self-ratings are labelled as self-assessments. Missing or deleted assessments show that the comparison is unavailable. Practice counts never change a TiQ rating.

Review choices exclude the baseline, assessments saved before the plan, and assessment dates earlier than an existing baseline. Unsaved practice notes immediately disable navigation and review shortcuts until the player reviews the log or chooses to leave. This follow-up uses the existing account responses and migration; it adds no API call, collection job or database change.

## Returning from a drill

Opening the plan's drill keeps its court target visible and provides **Back to plan**. A confirmed training save offers **Review practice for plan**. Returning reloads the original plan from the account before preparing an editable practice date and note; it does not switch to a replacement plan or record practice automatically. Long training notes are shortened to the plan's 160-character limit with an explanation and remain editable. **Review practice log** and **Confirm practice** are still required.

The prepared log reuses the confirmed training session's UUID. A retry cannot count the same saved session twice. An uncertain training save must be verified using the existing account check before it can prepare a log. Archived, reviewed, missing, full or mismatched plans cannot receive the prepared session. Leaving an unfinished drill requires the existing discard decision; returning without a confirmed session invents no practice. Programmatic cleanup and account changes clear the private training context without reopening a plan. The flow adds no migration, background request or automatic coach sharing.

## Storage, authorization and cost

`20261120000200_native_tiq_growth.sql` reuses `my_lab_goals` under the owner-specific `tiq-growth:v1` namespace. It adds no table, collector, cron or paid service. Assessments are owner-filtered references, resolved on each read. The existing account-erasure path clears the plans; device erasure clears pending retries.

The RPCs are executable only by `service_role`. `/api/mobile/first-party/tiq/plans` derives its owner from a verified account and is available to free players. `/api/mobile/coach/overview` additionally requires current coaching access. Responses are private and uncached. Coach adoption checks the live, unblocked relationship and exact assigned block.

Owner-level transaction locking enforces one active plan. Revision checks prevent overwriting another device's edits. Stable operation and practice-log IDs preserve semantic receipts after later edits: an old retry cannot remove newer logs, reopen an archived plan or duplicate a completed practice. The native client keeps an uncertain operation in owner-scoped secure storage and offers explicit recovery after relaunch.

Plan, comparison, older-history and attention requests occur on opening or deliberate refresh. The roster overview uses one bounded RPC rather than a request per student. There is no background polling or automatic sharing.

## Scheduling from a TiQ comparison

Open a skill in the player's assessment comparison, open its drill, then choose **Schedule practice**. All six skills retain their exact drill and court target. The existing calendar editor offers a date, optional time and location, followed by review and **Save private practice**. Cancel uses the calendar's discard confirmation. Returning keeps the original comparison; opening the saved calendar event reopens its drill and target.

Scheduling creates a private calendar entry only. It does not record a completed session, change TiQ, share an assessment, book a court or message a team. Saved-entry recovery reuses the existing operation ID. Closing training, starting a session or changing accounts during the capability read prevents a late editor from opening.

Apply `20261128000100_tiq_practice_calendar.sql` before deploying the calendar API changes, then distribute the native candidate. The migration expands the existing private drill allowlist without adding columns, policies, grants or account-erasure catalog markers. The API preserves all stored focus data, while omitting newer drill IDs from responses to older binaries so their calendars remain readable. Older clients can reschedule these entries without losing the server-held focus.

New clients send `X-TenAceIQ-Practice-Focus: 2`. A deliberate TiQ scheduling tap makes one bounded authenticated calendar read to confirm backend support before opening the editor. An older or unavailable backend leaves the drill open with a retry message and makes no write. Existing scorecard scheduling keeps its four focus choices and existing request flow. There is no polling or new service.

The backend rollout is complete through [PR #1876](https://github.com/TNM91/tennis-data/pull/1876), merge `d360ad282b776f0cfb0e363f068685152eb11029`. The production constraint accepts nine drill IDs and the account-erasure catalog remains ready. All six backend release CI jobs passed. Eight authenticated production calendar requests verified a private save, a readable older-client response, older-client rescheduling with its target preserved, and deletion. The temporary QA account and practice were removed; the bounded deployment error scan returned no groups. Evidence is in `output/tiq-calendar-api-rollout-20261128/` at the main workspace root.

The native scheduling UI is available in TestFlight 357 for TenAceIQ Internal, with Nathan enrolled and beta notes saved. All thirteen release CI gates passed on the exact signed source. The signed package matches the tested app bundle and approved artwork. A test-only correction uses More → Calendar instead of assuming the next-event card remains empty after six saves; the eight shorter round trips passed locally in Chromium and mobile WebKit before release CI. Public Apple review remains on build 324. Physical-device acceptance remains separate. Do not reapply or redeploy the completed backend rollout solely to package this client.

Local verification passed lint, TypeScript, 6,643 unit checks across 1,129 files, extension syntax, the production build, and both prepared native packages' source/resource checks. The 142-case TiQ phone run passed 140 cases and exposed two test selectors that still expected Close instead of Back to TiQ history. After correcting the selector and waiting for the held request, all six late-response cases passed in Chromium and mobile WebKit. Four existing scorecard-practice regressions also passed. The 320px larger-text drill footer and calendar form were visually inspected. Evidence is in `output/tiq-practice-calendar-20261128/`; release CI and device acceptance remain separate.

## Scheduled drill context — next native candidate

A saved TiQ or scorecard practice keeps its date, time and location visible above the drill, using a compact transparent section and the shared navy palette. All-day entries and missing locations are labelled explicitly. The context is available only for the exact private, non-repeating drill and target that were opened.

From Calendar, **Back to Calendar** returns to the same practice details and restores the launch button's focus. From My Lab's Up next, **Edit practice date** leaves the drill and opens the existing calendar editor. It rereads the exact saved entry before editing, including dates moved beyond the loaded week. Review, save, cancellation and uncertain-write recovery retain their existing behavior. A removed entry offers no replacement save.

A confirmed training save retains the schedule context and explains that the private session does not change TiQ or the calendar entry. The return/date action is absent during an unfinished session or uncertain save. Disconnected buttons and account changes cannot reopen it. Choosing a separate repeat session clears the schedule association. Weekly-plan rep tracking keeps its existing behavior.

Opening a drill uses the schedule already loaded; it makes no extra calendar request. Editing its date uses the existing authenticated item lookup and mutation route, with one bounded summary refresh after a confirmed change. No new API, database migration, background polling, automatic sharing, paid service or artwork is introduced. This is queued after TestFlight 357; the selected public Apple submission is unchanged. Local evidence is in `output/scheduled-tiq-context-20261129/` in the app worktree. Release CI and physical-device acceptance remain separate.

Local verification passed full lint, final focused lint, TypeScript, 6,646 unit tests across 1,130 files, extension syntax and the production build. Chromium and mobile WebKit covered 16 new scenarios plus 16 existing TiQ, scorecard, weekly-rep and coached-practice regressions. The private-save return was additionally rechecked after the repeat-session guard. Visual review covered 320px larger text, 390px and the private-save context. The explicit internal iOS bundle, privacy/resource and approved-icon checks passed. Test-only corrections fixed the fixture date, configured the existing training-save fixture and clarified browser-helper types; the final phone scenarios pass.

## Choosing a club for private practice — next native candidate

The practice calendar editor offers the existing operator-listed St. Louis clubs, with this account's on-device Home and Favorites first. The choice starts empty when no club was saved on the entry; a saved home court never silently changes the location. Players can choose a club and an optional court label, or keep entering another location as text. Changing clubs clears the previous court label and preserves the other form fields, scroll position and picker focus.

The existing location field stores the complete club name, listed address and optional court label. No venue UUID, hitting plan or new calendar property is invented. New and older clients can read and reschedule the same private entry. Exact recognized club locations offer **Directions** in the editor, review and saved-practice details. The existing directions sheet opens Apple Maps or Google Maps only on request, using the listed club address. Arbitrary locations and approximate name matches never acquire a directions shortcut.

Scheduled drills show a concise club name and court label while Calendar retains the full address. The practice editor, review and details use the shared navy palette with unboxed form spacing. A booking note makes clear that saving does not reserve a court. Choosing a club or opening maps does not save the entry, change Home/Favorites, complete training, change TiQ, send an invite or share a target. Review/save, interrupted-save recovery, cancellation and account cleanup keep their existing guards.

The picker uses the already bundled club catalog and existing device preferences; it makes no lookup request and asks for no location permission. There is no backend change, migration, collector, paid service or production deployment. This is queued with the scheduled-context enhancement after TestFlight 357. The public Apple submission and Android publication are unchanged. Local evidence is in `output/practice-courts-20261129/` in the app worktree; release CI and physical-device acceptance remain separate.

Local checks passed full lint, TypeScript, extension syntax, the production build and internal iOS resource/privacy/icon checks. The unit run passed 6,649 tests and hit the existing five-second timeout while scanning repository files for retired brand references. The unchanged five-case brand file then passed in isolation, including the scan in 0.43 seconds; all 6,650 tests are verified without increasing a timeout or changing brand assets. Both phone browser engines passed 16 new club scenarios and 22 existing calendar/TiQ regressions, followed by three visual and saved-drill round-trip rechecks. The 320px larger-text editor, 390px review and compact drill context were inspected. The initial cancellation test was corrected to reopen the saved entry from the agenda after discarding; the existing cancellation behavior is preserved.

## Verification and rollout

Run the focused database/contract/route tests, `tests/playwright.tiq-growth.config.ts`, the affected native navigation and assessment suites, then the repository's full verification. The launch audit uses current native components, synthetic account/email services and isolated PostgreSQL migrations. It does not establish real email delivery, physical iPhone alerts, StoreKit acceptance or a live migration.

The existing coach-assessment CI step includes the new plan, alignment and launch-journey browser cases; the dedicated growth config runs them alone during local iteration.

Apply the migration after the existing account-history migration, deploy the matching API once through the normal Git release lane, and then package the native client. Keep the currently selected public App Store review unchanged. This implementation alone does not upload a TestFlight binary or change tester-group assignment.

Local verification for the practice and coaching handoffs on November 20 passed the complete repository check: lint, TypeScript, 6,264 unit checks across 1,088 files, extension syntax and the Next.js production build. The first-party native bundle also built and opened at 390px without a page error or horizontal overflow. The production build's TypeScript check and final focused lint cover the last context-specific cancel-label change.

Chromium and mobile WebKit covered 50 TiQ/coaching cases. The broad run passed 48 and identified two new test assertions that assumed a native click retained checkbox focus in Safari. The corrected test explicitly exercises keyboard Space while other cases cover pointer selection; both widths in both engines passed. Four visual rechecks and eight final cancellation/standard-training checks also passed, along with 12 final focused unit checks. Captures at 320px with larger text and at 390px were inspected. Evidence is in `output/tiq-coach-check-in-20261120/`, with the prior drill-return evidence in `output/tiq-practice-return-20261120/`. Physical iPhone acceptance and the next release's CI remain separate checks. This follow-up made no cloud build, migration, deployment, App Store review change or TestFlight upload.

The subsequent coach-feedback follow-up passed full local verification: lint, TypeScript, 6,267 unit checks across 1,088 files, extension syntax and the production build. All 66 growth/coaching browser checks passed in Chromium and mobile WebKit. These cover editable follow-up plans, complete long cues, unchanged completed records, changed or paused feedback, competing active plans, failed reads, owner changes and lost-save recovery after relaunch. The native bundle built and opened at 390px with no page error, external request or horizontal overflow; captures at 320px with larger text and at 390px were inspected. Evidence is in `output/tiq-coach-follow-up-20261120/`. This change is queued after TestFlight 335; it makes no migration, API deployment or public review change. Release CI, packaging and physical iPhone acceptance remain separate release checks.

The My Lab practice-resume handoff passed full local verification: lint, TypeScript, 6,272 unit checks across 1,089 files, extension syntax and the production build. Chromium and mobile WebKit passed all 82 growth/coaching scenarios, followed by 18 checks of the final compact summary and immediate uncertain-save recovery. Eight final focus/archiving checks and four existing player-progress/check-in regressions also passed. Inspected 320px larger-text and 390px captures show the resume action above the bottom navigation. The final native bundle opened at 390px with no page error, external request or horizontal overflow. Evidence is in `output/tiq-practice-resume-20261120/`. These local checks do not establish physical iPhone acceptance or release CI, and the work remains queued after build 335 without an upload, migration, cloud deployment or public review change.
