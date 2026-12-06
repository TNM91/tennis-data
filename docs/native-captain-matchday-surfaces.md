# Native captain match preparation

**TestFlight 372 status:** The readiness summaries, chat Match brief, player response handoff, checked captain court reviews and follow-up return behavior documented below are included in this build. All 19 release gates passed, the signed package matches source `92537a4a0bb1877a05626f9816b7705b0dc47ecf`, and the usual T1 group is assigned. Earlier queued notes record the work before this release. Apple's selected public build remains 363. Release evidence: `output/mobile-testing-release-372-20261205/release-proof.json`.

Captain home and Match Center share a fixture card with opponent, date, start time and courts. Missing logistics remain explicit. Selected-player availability stays separate from shared court confirmations, and readiness remains unchecked until the captain requests a current snapshot.

Readiness metrics, the next decision and supporting tools use the native navy, ice and lime surfaces. Team planning actions sit in a responsive group. Match cards separate the date from the opponent, while private, shared and final lineup progress keeps its existing text with supporting state accents. Match-day counts show only explicit arrival updates.

This is a presentation change. It adds no endpoints, permissions, signing inputs, dependencies or artwork and preserves the existing fixture, version and stale-response checks. Chromium and WebKit fixtures cover narrow and enlarged-text layouts, step navigation, retained search, keyboard focus return, pending delivery, explicit arrivals and a fixture switch during a pending read. Fixtures isolate all external services; physical iPhone and VoiceOver checks remain separate.

## Published lineup blockers

When a published lineup needs attention, the match-readiness summary now names its current blockers: unfilled playing spots, repeated assignments, players no longer on the roster, Out or Maybe availability, unanswered availability replies and assignment change requests. Availability and assignment confirmations remain separate. A player can have confirmed an assignment and still need an availability review.

Counts use unique players in the published courts and change requests for that publication version. Private replacements, unused reserves and requests for old versions do not add blockers. Partial or unchecked roster/response data keeps the existing recheck state instead of naming speculative blockers. Logistics still take priority, and the existing review action opens published assignments. Refreshing a resolved plan restores the normal ready state; it does not publish private edits or write a response.

This native follow-up is queued after TestFlight 371. It reuses the existing navy readiness card and adds no network request, saved data, API, schema, notification, permission or artwork change. Full release verification and physical-device acceptance remain separate from focused local checks. Evidence: `output/captain-readiness-blockers-20261205/verification-proof.json`.

Focused verification passed 32 unit tests and 14 unique Chromium/WebKit phone scenarios. The four mixed-blocker cases were rechecked after wording explicitly distinguished unanswered availability. Checks cover 320px enlarged-text and 390px layouts, the published-assignment handoff, resolved blockers, partial rosters and player-only privacy. Focused lint, the full project typecheck and the internal first-party bundle passed; the 320px WebKit summary was visually reviewed.

## Readiness in the chat match brief

After an explicit match check, a captain’s expanded chat brief now uses the same readiness label and explanation as Next match. A player marked Maybe still needs attention even when every assignment is confirmed. Complete, current snapshots can show Ready for match day; partial rosters or unchecked responses show the recheck state and withhold confirmation totals. Private edits retain their own state, and the existing action opens the appropriate match section after fresh access checks.

The existing navy card keeps a bounded details area so the composer and actions remain usable on short screens. Its details are keyboard-focusable, scrollable and visibly focused; only the ready label uses the existing lime accent. No new panel or artwork is introduced. Players retain their own-assignment view, and named chats keep their existing parent-schedule behavior.

Buttons from an earlier chat rendering cannot open a new match or request a new brief. Normal current controls, explicit rechecks, cached expansion and the existing refresh after a match handoff keep their behavior. Request count, polling, permissions, APIs and stored data are unchanged. Refreshing chat still closes the brief; reopening explicitly checks the current snapshot.

This follow-up is queued with the published-blocker summary after TestFlight 371. Focused checks passed 35 unit tests and 28 unique Chromium/WebKit phone scenarios, including 320px enlarged text, 390px/568px composer access, keyboard scrolling, partial-data recovery, private-lineup handoffs, failed or late reads, role changes and detached controls. The new stale-control test was corrected to reopen a refreshed brief and wait for its completed check before comparing request counts; earlier reports were preserved and both final engine checks passed. Lint, the full project typecheck and the internal first-party bundle passed. Full release gates, signed packaging and physical-device acceptance remain separate. Evidence: `output/chat-brief-readiness-20261205/verification-proof.json`.

## Player assignment response handoff

After an acknowledged response, Next match checks the current schedule and published assignment before showing Assignment confirmed or Change requested. The focused result shows the player's court, partner, match details and separate availability. Back to team chat preserves the existing draft; Review match returns to the published assignment. The result uses the existing navy surface without another enclosing panel or duplicate Close action.

A reschedule, cancellation, new partner or changed availability after saving opens the current match comparison instead of a current-confirmation claim. A failed post-save read explains that the response saved and offers Reload; it does not retry the settled write. An uncertain write keeps the existing same-ID retry. Cancel and Escape from a response review return focus to the originating action. Detached or disabled controls cannot act on a newer review, and account changes discard late reads. Returning from the background leaves the result view and prompts a current check.

Each acknowledged save makes one bounded schedule read and one response read. The schedule check adds one read compared with the previous post-save refresh; there is no polling. APIs, database schema, permissions, notifications, pricing and artwork are unchanged. This follow-up is queued with the captain summary and chat brief after TestFlight 371; full release verification and device acceptance remain separate from local checks. Evidence: `output/player-confirmation-handoff-20261205/verification-proof.json`.

Focused checks passed 57 unit tests and 40 unique Chromium/WebKit phone scenarios, including 320px enlarged text, 390px layouts, unchanged availability, same-ID retry, post-save changes and failed reads, account changes, detached controls and draft preservation. The final resume checks focus one current-check notice and clear a previous notice after a fresh successful save. New test fixtures now clear old-version confirmations, and control/request-count assertions wait for the completed review. Earlier reports are preserved; no deadlines or retries were increased. Lint, the full project typecheck and the internal first-party bundle passed; the 320px result was visually reviewed.

## Checking captain court reviews

Review court now checks current assignment responses and the saved private lineup before opening the replacement picker. A resolved change request or resolved Out availability updates the follow-up list without opening an unnecessary edit. A changed published or private lineup stays closed until the captain explicitly reviews the current version. Unavailable captain access or replies withhold the editor, and detached or disabled review buttons cannot start a new check. Account changes discard late results.

The handoff makes one bounded match-replies request. The existing API checks team access and the current schedule revision before returning data, so an extra schedule read is unnecessary. A changed or cancelled match offers Reload; it cannot open an obsolete court. The check never writes a lineup, confirmation, availability response or chat message. Existing replacements, swaps, filters and unpublished-edit handling retain their behavior. CSS, artwork, APIs, database schema, permissions, notifications and pricing are unchanged.

This follow-up is queued after TestFlight 371 with the captain-readiness, chat-brief and player-confirmation changes. Full release gates, signing and physical-device acceptance remain separate from local verification. Evidence: `output/captain-court-handoff-20261205/verification-proof.json`.

Focused checks passed 57 unit tests and 36 Chromium/WebKit phone scenarios, including 320px enlarged text, 390px/568px layouts, resolved replies, changed lineups and schedules, access loss, read failures, detached controls, account changes, replacements, swaps and preserved filters. Request-count checks prove one reply read and no extra schedule read. Lint, the full project typecheck and the internal first-party bundle passed; the enlarged-text replacement picker was visually reviewed. The initial two-read candidate also passed, then was simplified to reuse the API's revision check; both reports are preserved. No deadlines or retries were increased.

## Returning to a captain follow-up

Cancel and Back from a court review now restore the original player and court, response filter and scroll position. The return survives the replacement picker, publication review and discarding unsaved edits. Players are matched by identity and court rather than their displayed name. Current response rows have programmatic focus anchors without adding keyboard tab stops.

The return uses the last checked match revision and published lineup. If a response resolves while editing, All can focus the current read-only row; Needs attention keeps it hidden and focuses the current section heading. Conflicts or an unchecked snapshot after backgrounding point to Reload. The return context is consumed when leaving and cleared by reload, save or another editor entry. Detached Cancel controls and obsolete discard prompts cannot close a newer editor.

Returning adds no read, write, polling or saved preference. Existing saved-lineup feedback, APIs, schema, permissions, pricing, artwork and CSS are unchanged. This follow-up is queued with the other captain and player changes after TestFlight 371; full release gates, signing and physical-device acceptance remain separate. Evidence: `output/captain-court-return-20261205/verification-proof.json`.

Focused verification passed 57 unit tests and 40 Chromium/WebKit phone scenarios, including 320px enlarged text, 390px/568px layouts, exact return position, both response filters, resolved rows, same-name players, discard/keep behavior, detached controls, saved-context cleanup and reload fallbacks. Lint, the full project typecheck and the internal first-party bundle passed. The first typecheck found four test-only element typing errors; explicit button types fixed them without changing runtime behavior. The enlarged-text WebKit return was visually reviewed. No deadlines, retries or fixed sleeps were added.
