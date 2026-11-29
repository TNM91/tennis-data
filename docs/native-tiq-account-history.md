# Your TiQ: account history and coach sharing

Your TiQ self-assessments can be saved to the signed-in player's account and restored on another device. Free players own their history. A coach with current Coach access can read only the individual assessments that a connected player has chosen to share. Coach observations remain a separate record and do not overwrite the self-rating.

## Player experience

- My Lab restores the current account assessment when available. The card identifies an account rating separately from a private device assessment. The six-skill calculation, optional singles/doubles scoring and drill recommendation retain their existing behavior.
- The final assessment step explains its save destination. **Save to my account** creates a new private snapshot. If account history cannot be loaded, the player can save on the device and add it to account history later. An edit keeps the destination selected when it began; a late background read cannot change a device save into an account upload.
- **Rating history & sharing** shows dated snapshots, all six skill levels and changes from the previous loaded assessment. Each request reads at most 25 assessments; **Load earlier assessments** reads the next page. Same-day assessments show their server save time. Dates use calendar-day semantics rather than device timezone conversion.
- Existing six-skill device assessments remain intact. **Assessments on this device** offers explicit account import for each available snapshot. The import identity derives from the owner, assessment date and canonical answers, so retrying an import or importing the same device copy twice does not create duplicate history. The older three-answer assessment remains on the device until the player completes the six-skill assessment.
- Sharing requires selecting a connected coach for one saved assessment. It does not share the rest of the player's history, and later assessments start private. **Stop sharing** revokes that snapshot. Account deletion removes account snapshots and share records; an individual snapshot also has a separate confirmed delete action. Deleting an account snapshot does not silently remove a distinct device-only copy.

- In the next native candidate, **Cancel** confirms before discarding answers that differ from the assessment's starting values. **Keep answering** restores the same step, including incomplete answers; **Discard answers** returns to Your TiQ without creating or deleting a saved rating. Untouched and fully reverted assessments close directly. The confirmation retains the in-progress assessment marker for existing refresh and alert protection, adds no storage or request, and keeps the original save destination.

## Coach experience

From the selected student's Coach assessments, **Player self-assessments** opens a read-only history of shared snapshots. The screen labels them as the player's own ratings. Coach observations and drill assignment keep their existing flow. An unavailable or revoked coach read clears the displayed answers. Closing the nested history returns to the original coach action.

## Compare self-assessments

### TiQ progress overview

TestFlight 356 adds a read-only **TiQ progress** view above the history list when at least two loaded assessments have a definite chronological order. It shows the latest six-skill TiQ, the rounded score change across the loaded range, and higher/same/lower skill counts. A navy chart uses the fixed 1–10 scale and places points in assessment order. Assessment dates take priority over import dates; same-day saves retain server microseconds. Tied save instants, malformed input and duplicate records do not create an invented trend. A dated, expandable score list provides the same values as text.

**Compare first and latest** opens the existing six-skill comparison with those exact loaded records. Loading earlier pages extends the chart while preserving an existing comparison until that shortcut is deliberately chosen again. Loading, failed refreshes and unconfirmed history remove the chart. Disconnected shortcuts and account changes cannot reopen older work.

Coach views use only the selected player's currently shared, loaded snapshots. The graph never reads an unshared account head or shares another assessment. A partial-history notice explains how to extend the view. Existing account history, pagination and revocation checks supply the data; the overview adds no request, write, storage, migration, notification or backend deployment. This view is available in TestFlight 356. Android 9 contains the same verified source but remains a draft pending rollout approval; the public Apple review is separate.

**Compare assessments** appears when two chronologically distinct assessments are loaded. Players can choose an earlier and a later assessment; coaches use the same comparison with only the snapshots shared through the selected player connection. The comparison shows the six skill levels, higher/same/lower self-rating counts and the rounded six-skill TiQ for both dates. Optional singles/doubles answers do not change this six-skill comparison. Coach observations remain in their existing assessment comparison.

Assessment dates determine order; save times disambiguate assessments on the same day, preserving server microseconds. Imported older assessments therefore remain earlier even if uploaded later. Same-day choices are numbered within the loaded date and display their save date/time. Equal assessment dates and equal save instants do not create an invented earlier/later order.

Date selection adds no requests or writes. **Load earlier assessments** expands the choices and retains a still-valid selected pair. A refresh or write suspends the comparison until history is confirmed; a failed refresh removes it. If a selected assessment is deleted or no longer shared, the comparison closes with a message rather than silently displaying a different pair. Account changes dispose the view and its in-memory comparison data.

### From a skill comparison to practice

TestFlight 356 adds a compact **Practice** fold under each of the player's six skill comparisons. It shows the existing measurable skill target and opens that skill's mapped drill in Level Up. **Back to TiQ history** returns to the same loaded assessment pair, expanded skill and launch button without refreshing or replacing the comparison. A notice explains that the player can explicitly refresh to check for newer assessments.

The history controller owns the training child dialog. Back closes the child first; navigation respects the existing unfinished-session and unconfirmed-save guards. An account change disposes both views. Disconnected buttons, unconfirmed history and pending assessment changes cannot launch a drill. Coach-shared histories remain read-only and use the existing coach assignment flow rather than logging training as the player.

Opening a drill performs Level Up's existing access and bounded training-history reads. Only an explicit completed-session save writes a private training record. Assessment answers and identifiers are not added to that record, no assessment or sharing decision changes, and practice does not raise TiQ automatically. This handoff needs no migration, API deployment, notification or additional background job. It is available in TestFlight 356 and the verified Android 9 draft, separately from the current public Apple submission.

Returning from a confirmed save now shows **Practice saved privately**, the mapped drill and the session's local completion date/time under the same skill. The confirmation explicitly says **Your TiQ is unchanged**. It uses only the confirmed owner/drill/private training receipt already returned by Level Up, including a lost reply recovered through the existing check action. Reading or discarding a drill creates no confirmation; reopening without a new save keeps the previous dated confirmation without duplicating it. Changing the assessment pair, refreshing history, closing or changing accounts clears this temporary notice. The training history remains the saved record. This focused presentation change adds no request, write, storage, sharing or artwork.

The confirmation passed 16 focused Chromium/WebKit phone checks, 11 comparison/trend unit checks, changed-file lint, full repository type checking and both native production bundle/source checks. Its enlarged-text 320px screenshot uses the existing transparent note style. Evidence is `output/tiq-practice-confirmation-20261128/verification-proof.json` in the main checkout. The combined candidate passed all thirteen release gates and is available in TestFlight 356; Android 9 is verified in the Google Play draft pending explicit rollout approval. The public Apple submission is unchanged. Release evidence is `output/mobile-testing-release-356-20261128/RELEASE.md` in the main checkout.

## Ownership, retries and access

`/api/mobile/first-party/tiq` uses verified bearer identity and private, no-store responses. Owner reads and writes do not require Pro; student reads require current Coach access. Caller-supplied owners, unknown fields, malformed dates/answers and unsupported scoring versions are rejected. The server accepts answers, never a caller-supplied TiQ score.

The migration creates private assessment and share tables, with RLS and no direct client or service table grants. Only the service-role RPCs execute through the verified HTTP handlers. Coach reads recheck the selected relationship, player and coach identities, connection revision, account eligibility and blocks. A changed connection requires a deliberate re-share. Revoking remains available when the original coach connection has changed.

New assessments are immutable and owner-serialized. A save compares the expected account head so a stale device cannot silently replace a newer rating. The owner-scoped save operation and answers are persisted before the HTTP write. After a lost reply, **Check saved assessment** retries the same identity. A conflict retains the answers and requires refreshing and reviewing the latest history before explicitly resaving. Share/revoke operations also compare the previously observed operation token; an old retry cannot undo a newer sharing decision.

The private tables use deletion cascades for account and relationship references. The account-erasure integration test applies this migration with the audited production schema, verifies the existing catalog guard, runs the erasure flow and confirms both new tables are cleared. No public column/FK catalog or erasure function body is changed.

## Cost and release

My Lab adds one bounded history RPC per mount. History refresh, older pages and sharing reads occur on deliberate actions. Coach connections are capped at 50 displayed rows with an explicit coverage message; shares are capped at 50 connections per assessment. There is no background polling, scheduled job, new paid service, source-data import or USTA dependency.

The account-history foundation shipped in build 332, and the comparison is included in the current TestFlight 355 / Android 8 code. Its original rollout order was `supabase/migrations/20261120000100_native_tiq_account_history.sql`, matching API deployment, then the native client. Device assessments remain accessible when the account API is unavailable. The new progress overview reuses that foundation and requires no new migration or API deployment.

The feature uses isolated PostgreSQL, HTTP-handler, storage/retry and two-engine browser verification, including a fresh second-device browser context. Those checks do not establish physical iPhone acceptance or a live migration. Keep the currently selected App Store review build unchanged during this implementation; the next internal beta and any later public candidate have separate release checks.

## Verification commands

```powershell
npm run verify
npx playwright test --config=tests/playwright.coach-assessment.config.ts --workers=2 --retries=0
```

The existing Coach assessment CI step includes the account-history browser cases. The dedicated `tests/playwright.tiq-account.config.ts` runs just the new feature when a focused check is appropriate. Package and check the first-party native bundle before its next TestFlight release.

Local verification on November 20 passed full lint, typecheck, extension syntax and the Next.js production build. The final unit pass completed 6,227 tests across 1,081 files, including owner-scoped identifier isolation and the LF/CRLF account-erasure integration. Forty distinct browser scenarios passed in Chromium and WebKit: 16 account-history scenarios, 12 existing coach-assessment scenarios, eight opening-screen/notification/palette checks and four existing self-assessment/coach handoff checks. The final first-party native bundle built, and three signed-out local production requests confirmed authentication, rejected owner injection and private cache headers. These checks used fixtures or a local server, with no production writes, migration, deployment, tester assignment or public review change.

The subsequent self-assessment comparison passed full verification with 6,232 unit tests across 1,082 files, the first-party native bundle, and 38 account/coach browser checks in Chromium and WebKit. The browser checks cover 320px enlarged-text and 390px layouts, same-day ordering, earlier-page selection, deletion, failed refresh, revocation and account switching. The final notice correction also passed changed-file lint and a fresh full typecheck. Build 332 introduced account history and sharing; later native releases, including 355/8, include the comparison. No additional backend migration or deployment is needed for the comparison or the new overview.

Final verification passed all 114 TiQ account-history Chromium/WebKit phone journeys, repository lint/type checking, all 6,618 unit tests in 1,128 files, extension syntax and both native production bundles/source checks. The initial concurrent unit run passed 6,617 tests and hit one unchanged database setup hook timeout; its seven tests passed in isolation, followed by a clean full rerun with unchanged source and limits. The unchanged website reuses its verified production build. Evidence is `output/tiq-progress-trend-20261128/verification-proof.json` in the main checkout. These checks do not establish physical-device acceptance or a new store release.

The practice handoff passed all 126 TiQ account-history Chromium/WebKit phone checks and 12 existing practice-plan return checks in clean sequential runs. Earlier overlapping runs recorded browser/worker process exits (121 account checks passed with five process failures; eight plan checks passed with four process failures); application code and test limits were unchanged for the clean reruns. Full repository lint/type checking, all 6,618 unit tests in 1,128 files, extension syntax and both native production bundles/source checks passed. The initial unit run passed 6,617 tests and hit the unchanged brand scan’s 5000ms limit; all five scan tests passed in isolation, followed by a clean full rerun without code or limit changes. The unchanged website reuses its verified production build. Evidence is `output/tiq-practice-handoff-20261128/verification-proof.json` in the main checkout. These are local synthetic checks, not physical-device acceptance or a new store release.
