# Deployment Workflow

TenAceIQ uses Vercel Git deployments and GitHub Actions checks.

## Environments

- `master`: production. A push or merge to `master` deploys the live site.
- `staging`: stable test lane. A push or merge to `staging` creates a Vercel preview deployment for final web, tablet, and phone review before production.
- Pull request branches: automatic previews are disabled by default. Only `master` and the intentional `staging` lane auto-deploy. Create a preview only when hosted verification is needed; do not bypass `vercel.json` exclusions for routine iteration.
- Local development: `npm run dev` for fast iteration before opening a PR.

## Standard Flow

1. Create a feature branch from `master`.
2. Iterate locally and batch related changes. For deployment-sensitive checks, build locally and smoke the production bundle.
3. Run full release verification once for the final candidate and open a PR. Required GitHub CI must pass.
4. Reuse an existing preview when hosted behavior needs proof. Use `staging` only when a stable shared device-review lane is necessary; it is not an extra mandatory build for every PR.
5. Confirm Vercel's current production branch is `master` and inspect existing deployments for the candidate commit. Resolve a mismatch before choosing a release path; do not assume an old checklist reflects current settings.
6. Merge to `master` for one Git production deployment. Do not manually deploy the same change before merging. Wait for the existing build instead of starting another.
7. Run one bounded live smoke of affected behavior and review recent errors. Repeat only when a failure or new evidence warrants it.

## Native visual and usability quality

Treat the visual finish as part of each enhancement. Use the shared navy, royal blue, white and lime tokens, approved feature icons and canonical brand assets. Keep typography, radius, spacing and controls consistent while choosing tennis details for the task: scoreboards for records, fine sideline accents for schedules, a restrained net detail for draws and quiet surfaces for forms. Reserve the court inlay for selected navigation and featured actions; do not apply the same watermark to every card. Lime identifies selected or recorded active states and important next actions; ordinary containers use the shared muted border. See [Native surface design](native-surface-design.md).

### Delivered: TestFlight 404 chat and Match Day handoffs

Build **1.0 (404)** is VALID, IN_BETA_TESTING and assigned to **T1 / TenAceIQ
Internal**. Tester enrollment, installability and What to Test notes were
verified on December 16, 2026. General has a direct Practice sign-ups shortcut;
the Match brief keeps its next action and message composer reachable. Next
match groups directions and calendar sharing beside current details, gives
availability equal readable controls, and focuses the RSVP section when opened
from Calendar. No API deployment, migration or artwork change was needed.

All **20 release gates** passed on
`f265261cab0e97a188ac4d7a2873f4dc1f1757bb`. The signed App Store package uses
the **iOS 27.2 SDK** and matches the seventeen frozen native files and all
400 retained content checks. Artifact SHA-256 and ZIP entry CRCs were checked.
The test-only tournament follow-up retained every case/assertion, used the
existing 45-second multi-step budget with 5-second action limits, and waited
for enabled controls before holding simulated network replies. The runtime
was byte-identical to the preceding fully verified candidate; the final CI
also ran full project verification on the released source.

One Safari navigation job required a bounded retry after its exact journey
passed locally on both engines. Signing's first attempt could not acquire a
hosted Mac and executed no steps. The existing run was retried after verifying
that Apple had no 404 upload; no duplicate build was dispatched.

CI: https://github.com/TNM91/tennis-data/actions/runs/49841085458

Signed upload: https://github.com/TNM91/tennis-data/actions/runs/49851533627

Evidence: `output/chat-match-day-testflight-404-tournament-checks-20261216/`.
Physical iPhone/VoiceOver and native Maps/share acceptance remain separate.
Apple's public submission still selects **390 / Waiting for Review** and was
left untouched. Earlier prepared records below retain their historical status.

### Prepared: one native chat membership path

First-party native player/group settings now point to Manage chat for
membership and visibility instead of repeating the older Hide, Remove and
Leave/Delete controls. Icon editing, invite-link controls and message safety
remain in settings. Browser/integrated presentation retains its existing
controls. Manage chat uses the approved settings icon in the native header.

Eligible Leave/Delete actions now appear before the member finder so long
rosters do not bury them. Server-returned permissions, explicit confirmation,
uncertain-save recovery and request behavior are unchanged. The player view
explicitly focuses its Manage chat trigger before opening the nested sheet,
fixing Safari's return focus. After a member-change refresh, focus returns to
the current room's new trigger only while that conversation is still active
and is the top dialog.

New owner/member/direct cases cover 320/390px, standard/enlarged text,
review-only deletion without a write, accessible actions and cancellation.
Separate cases cover a confirmed member change and retained browser controls.
They use the existing management suite and its unchanged deadlines/jobs.

The final candidate passed 72 Chromium/WebKit executions: 56 management and
recovery cases plus 16 conversation/navigation cases. Forty-eight previews
cover owner, member and direct-chat options and management at both phone
widths/text sizes. The 17-file native comparison changes only application
JavaScript and the premium stylesheet, retaining 395 prior package checks
and adding five presentation checks. Permission contracts, transport helpers,
save/recovery logic and approved artwork are unchanged.

Full local verification passed lint, project typechecking, 7,198 tests across
1,186 files, extension syntax and the production build. No build retry was
needed. All source and native hashes match the pre-verification candidate.

Prepared for a future native release; **402** remains the latest delivered
TestFlight build and Apple's review submission is unchanged. No API or
database migration is needed. Evidence: `output/chat-management-paths-20261215/`.

### Prepared: one starting point for chats and teams

Chats keeps Contacts directly in the heading and replaces the separate
creation/join controls with one + New action. Its navy sheet offers New chat,
Create a team and Join team, using approved chat, people and invitation icons.
The existing player/group composer, private-team setup and invite review
retain their permissions and save/retry behavior. Closing a setup screen
returns focus to New; closing Contacts returns to Contacts. Search and sort
preferences remain in place. The menu itself makes no data request.

Team setup guidance and captain invite sharing now describe Chats → New.
Two focused cases check the menu at 320/390px with standard/enlarged text,
keyboard order, Escape, reachable controls and all three cancellations.
Existing creation, group/contact recovery, invite and palette cases exercise
the updated paths. CI jobs, retries, workers and deadlines remain unchanged.

The final candidate passed 40 Chromium/WebKit executions, including the
cross-tab palette cases, with 16 standard/enlarged phone previews. All 383
previous package checks remain, alongside 12 new menu checks. In the 17-file
native payload, only application JavaScript and the premium stylesheet
change; existing data helpers and canonical artwork are unchanged.

Full local verification passed: lint, project typecheck, 7,198 unit tests
across 1,186 files, extension syntax and the production build. No build retry
was needed. Source and all 17 native file hashes match the frozen candidate.

This is prepared for a future native release. TestFlight **402** remains the
latest delivered build; Apple's review submission is unchanged. No API or
database migration is needed. Evidence: `output/chat-start-menu-20261215/`.

### Prepared: practice visual consistency and simpler chat actions

Fixed the captain practice empty state's square filled panel. The generic
section parity selector had higher specificity than the old empty-state
class; scoped styles now keep captain/player empty states transparent and
shadow-free. Three equal date filters retain 48px targets and fit large text.
The heading is Practices, Refresh stays beside it, and website-only tools sit
under More options. Create practice and sign-up sheets share the same navy
finish, smaller headings, readable fields and quiet context. Court inlays are
removed from practice cards and roster filters; actual statuses remain.

The regression checks inspect empty-state background/image/shadow, filter
alignment/equal widths, selected-state cues, reachable controls and fields of
at least 16px. Two focused visual cases use the existing coach/practice lane
instead of expanding the long create/icon journey beyond its 45-second limit.
No new CI job, worker, retry or deadline is added. Data contracts, access,
confirmation/RSVP semantics, requests, API/schema and approved artwork remain.

The final phone candidate passed 42 Chromium/WebKit executions, covering
320/390px layouts and standard/enlarged text, with 72 saved previews. The
broader practice cases also check copying, editing, current details,
cancellation, reminders and return-to-chat behavior. A smaller primary-button
font caught by enlarged-text regression was corrected before final checks.
The packaged native files retain all 369 previous release markers and add
14 practice presentation checks; only application presentation and the
premium stylesheet change in the 17-file native payload.

Full local verification passed: lint, project typecheck, 7,198 tests across
1,186 files, extension syntax and the production Next build. No build retry
was needed. Saved source and native hashes match the verified candidate.

Prepared for the next native release; **402** remains the latest delivered
TestFlight build. Apple's review submission is unchanged. Native release
gates and signed-package checks remain required before upload. Evidence and
the bounded visual review are in `output/practice-chat-quality-20261215/`.

### Prepared: team results and score entry

Team results now shares Match Day's navy sheet, approved feature icon and
separate team context. Team record uses aligned totals without nested boxes.
Match cards distinguish team tally from the player's own court, with quiet
court-score rows and full-width player scorecard actions. Text/set entry and
participant confirmation use consistent court cards, readable fields and
reachable Post/Save/Discard actions. Totals, defaults, wrap-up and recovery
states retain their actual messages and actions.

This is scoped styling and presentation markup only. Score validation,
permissions, revision/fresh-read guards, draft persistence, request cadence,
API/schema and canonical artwork are unchanged. Existing journeys extend
320/390px checks at standard/enlarged text; test descriptors, timeouts,
workers, retries and CI allocation are unchanged. Physical iPhone/VoiceOver
acceptance is separate.

Browser verification passed 54 unique Chrome/WebKit executions. Sixty phone
previews cover standard/enlarged text, totals, set entry, defaults, participant
confirmation, duplicate-player warnings, records, player courts and wrap-up.
The 17-file native reference retains all 351 previous package checks and adds
18 presentation checks. Only `app.js` presentation markup and the finishing
stylesheet changed; an exact source comparison verifies result logic stayed
unchanged.

Full local verification passed lint, full-project typecheck, 7,198 tests in
1,186 files, extension syntax and the Next production build. Final source and
native hashes match the captured candidate. The earlier lint run was stopped
for the validation-border refinement; the completed run uses the final source.

Prepared for the next native release; **402** remains the latest delivered
TestFlight build. Apple's review submission was left untouched. Full native
release gates and signed-package checks remain required before upload.
Evidence: `output/team-results-premium-20261215/`.

### Prepared: replacement and court-swap choices

Next match replacement choices now use a clear current-player/partner ticket,
quiet divided candidate rows and consistent actions. Long names wrap within
the row. Swap review distinguishes each court's Before and After assignments;
Apply remains an explicit change to the private plan. Empty/recovery states
retain their real messages. A blocked swap shows its rule once rather than
repeating the generic introduction.

This is scoped styling plus one render-copy condition. Replacement/swap
eligibility, validation, private-save/publish behavior, fresh-read guards,
permissions, API/schema, request cadence and canonical artwork are unchanged.
Existing journeys extend normal/enlarged phone checks for long names, choices,
swap review and no available replacements. Test descriptors, workers, retries,
deadlines and CI allocations remain unchanged. Physical iPhone/VoiceOver acceptance is
separate.

Local verification passed: 42 Chrome/WebKit executions, 28 saved standard and
enlarged-text phone previews, lint, full-project typecheck, 7,198 tests in 1,186
files, extension syntax and the Next production build. The 17-file native
package retains all 341 previous checks plus 10 new style checks. Only the
stylesheet and render-copy JavaScript changed; shared lineup logic and
canonical artwork match the previous candidate.

Prepared for the next native release; **402** remains the latest delivered
TestFlight build. Apple's review submission was left untouched. Full native
release gates and signed-package checks remain required before upload.
Evidence: `output/lineup-choices-premium-20261215/`.

### Prepared: lineup editing and publish review

Next match court editing now uses navy court cards, consistent player pickers
and quiet replacement/remove actions. A compact readiness summary keeps the
player fields nearer the top. Available teammates and tactics remain quiet
sections. Publish review separates changed, new and removed courts, preserves
the previous-player context, and keeps unchanged courts expandable. Saving a
private draft remains separate from publishing to teammates.

This is scoped CSS only: production JavaScript, selection/validation rules,
permissions, copy, API/schema, request cadence and approved artwork are
unchanged. Existing edit/review journeys extend phone/text-size coverage,
including reachable actions and at least 16px picker text. Native picker fit
uses visible label bounds because WebKit includes its border in scrollWidth;
page/card overflow and 44px target checks remain. No CI descriptors, workers,
retries, deadlines or allocations changed. Physical iPhone/VoiceOver acceptance
is separate.

Prepared for the next native release; **402** remains the latest delivered
TestFlight build. Apple's review submission was left untouched. Full native
release gates and signed-package checks remain required before upload.
Evidence: `output/lineup-editor-premium-20261215/`.

Browser verification passed **44 unique Chromium/WebKit executions**: eight
editor/publish journeys and thirty-six replacement, swap and access/readiness
checks. Twenty-four normal/enlarged phone previews cover editing, new lineups
and reviewed changes at 320/390px. Controls remain reachable at short heights,
and pickers retain at least 16px text. The seventeen-file native reference
changes only `premium-surfaces.css`, retains **331** earlier package checks
and adds ten scoped CSS checks. The stylesheet, browser tests and all native
files are captured before full verification for comparison afterward.

Full local verification passed lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build on the first run. Final
source/native hashes match the captured candidate. Production JavaScript,
lineup helpers, shared chat helpers and canonical artwork are unchanged.

### Prepared: match availability and assignments

Next match now uses consistent navy selection rows for availability and
assignment-response filters, aligned counts, quieter captain follow-ups and
a distinct court/partner ticket for players. Narrow cards and enlarged text
move follow-up actions below the player identity. The shared court plan and
tactics section no longer inherit a generic boxed surface. Lime continues to
identify real selected/confirmed/ready states; no readiness data is inferred.

This is scoped CSS only, with no production JavaScript, API, schema, permission,
copy, request-cadence or canonical-artwork change. Availability remains separate
from assignment confirmation, and the existing reminder/review guards remain.
Two existing journeys extend phone/text-size checks and preserve their actual
captain/player actions. No CI descriptors, workers, retries, deadlines or
allocations changed. Physical iPhone/VoiceOver acceptance is separate.

Prepared for the next native release; **402** remains the latest delivered
TestFlight build. Apple's review submission was left untouched. Full native
release gates and signed-package checks remain required before upload.
Evidence: `output/team-match-responses-premium-20261215/`.

Browser verification passed **28 unique Chromium/WebKit executions**: four
phone-layout journeys and twenty-four availability, filter, replacement and
confirmation handoffs. Twenty-eight normal/enlarged phone previews cover
readiness, captain assignments, availability, player court and shared plan.
Controls keep at least 44px targets and remain reachable at 320x568 and 390x844.
The seventeen-file reference changes only `premium-surfaces.css`; JavaScript,
canonical art and all **321** prior package checks remain. Ten scoped CSS
checks are added. The stylesheet, browser tests and all native files are
captured before full verification for comparison afterward.

Lint/typechecking, **7,198 tests in 1,186 files** and extension syntax passed.
The initial production build stopped on a public-player sitemap count fetch
failure. A bounded read-only connection check recovered, and one build-only
retry passed without source changes. Both results are retained in the evidence.
Final source/native hashes match the captured candidate; production JavaScript
and canonical artwork remain byte-identical to the prior prepared batch.

### Prepared: team match editor

Next match now has an approved calendar emblem, navy sheet finish and clear
team/league context. Matchup, When and Where fieldsets organize the editor
without adding colored panels. Date shortcuts and last-time/venue reuse stay
secondary; Save remains in normal scroll flow. Existing labels, date/time
handling, notices, save/retry identity, permissions, focus/return paths and
calendar exports are unchanged. The result sheet and shared match-summary
helper are unchanged. No API or database migration is needed.

The existing editor journey covers empty/filled fields at 320/390/430px with
16/22/32px root text, transparent groups, 44px controls, reachable Save and
cancel without a write. Phone screenshots cover normal/enlarged 320/390px
layouts. Test descriptors, workers, retries, deadlines and CI allocations
remain unchanged. Physical iPhone/VoiceOver acceptance is separate.

Prepared for the next native release; **402** remains the latest delivered
TestFlight build. Apple's selected public review is unchanged. Full native
release gates and signed-package checks remain required before upload.
Evidence: `output/team-match-editor-premium-20261215/`.

Browser verification passed **18 unique Chromium/WebKit executions**: six
editor/scheduling checks and twelve calendar/readiness/lineup handoffs. The
editor covers **36 width/text/state combinations** across both engines, with
sixteen phone previews saved. The seventeen-file native reference changes
only `app.js` and `premium-surfaces.css`, retaining **313** earlier markers
and adding eight editor markers. Three code/test files and all seventeen
native files are captured before full verification for comparison afterward.

Full local verification passed lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build. Final code/native hashes
match the captured candidate. Canonical artwork, the shared chat-sheet helper
and shared match-summary function are unchanged.

### Prepared: chat practice and hitting plans

Native private player/group chats give practice and hitting plans a quiet navy
match-note treatment, with approved topic icons, When/Where facts, factual
RSVP/capacity and a clear separation between confirmed details and a proposed
change. Small-phone/enlarged-text fields stack; the club picker stays bounded.
Controls remain reachable in normal scroll flow without an overlay footer.

This changes native presentation only. Browser-mode layout, time-zone rules,
acceptance/revision guards, capacity, permissions, calendar/directions,
notifications, canonical artwork, shared helpers and request cadence remain.
No API deployment or migration is needed. Existing browser journeys extend
layout coverage without adding CI descriptors or changing workers, retries,
deadlines or allocations. Full native gates and signed-package checks are
still required before upload; physical iPhone/VoiceOver testing is separate.

This batch is prepared for the next native release; **402** remains the latest
delivered TestFlight build. Apple's selected public review is unchanged.
Evidence: `output/chat-plans-premium-20261215/`.

The final browser set passes **58 unique executions** across Chromium/WebKit:
18 planning/reminder/return journeys and 40 combined management journeys.
Twenty-four normal/enlarged phone screenshots are saved. The native reference
retains **304** prior markers and adds nine plan markers; only `app.js` and
`premium-surfaces.css` differ from the previous prepared batch. Four code/test
files and all seventeen native files are captured before full verification.

Full local verification passed lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build. Final code/native hashes
match that snapshot. The frozen payload and execution proof are saved with
the phone previews in the evidence directory above.

### Prepared: premium invitation review

Native group/contact invite review reuses the shared chat finish with the
server-returned name, clear invite type, concise visibility/contact context and
an explicit Join group / Save player action. Checking/retry views keep Close
available for a read-only preview; submitted joins retain their existing busy
and cancellation guards. Source returns, selected players, draft names and
retry identity remain. Browser-mode presentation, shared helpers, canonical
art, API/schema, permissions and request cadence are unchanged.

Four existing recovery journeys add consent/busy, long escaped-name and
normal/enlarged phone checks. Twenty-four screenshots cover 320/390px review,
checking, retry and joining states, with 44px controls and a reachable primary
action in normal flow. The native CSP and CI descriptors/allocations/workers/
retries/deadlines remain. Full native release gates and signed-package checks
are still required before uploading; physical iPhone/VoiceOver acceptance is
separate.

Browser verification passes **76 unique executions** across Chromium/WebKit:
22 invitation/recovery, 14 chat setup/return and 40 combined management
journeys. The native source and seventeen-file payload are captured before
full verification for an exact comparison afterward.

Full local verification passed lint/typechecking, **7,198 unit tests in 1,186
files**, extension syntax and the production build. Final source/native hashes
match the pre-verification snapshot. The frozen reference changes only
`app.js` and `premium-surfaces.css`, retaining all **295** earlier package
markers, the shared chat-sheet helper and canonical artwork.

This batch is prepared for the next native release; **402** remains the latest
delivered TestFlight build. Apple's selected public review is unchanged.
Evidence: `output/chat-invitations-premium-20261215/`.

### Prepared: premium player/group conversations

Native player/group conversations reuse the shared chat finish, with a bounded
avatar/title header, compact Refresh/pin controls, retained owner Add people
action and navy/royal message bubbles. The history fits between the header and
normal-flow composer; expanded settings and planning forms remain scrollable.
Send stays disabled for empty/whitespace text, and same-room refreshes retain
content scroll position. Dates, report forms, members, permissions, draft,
read/pagination behavior, invitation handling and browser-mode presentation
remain. No shared helper, canonical art, API, schema, billing or polling change
is needed.

Deferred live updates highlight the compact Refresh control and expose
**Check for updates** as its accessible label/title. The existing focus,
draft and history guards still decide when to defer; no extra request or
automatic retry is added.

Two existing full-app cases add phone/text-size, draft/report, disabled-send
and settings-scroll coverage. No CI case descriptors, allocations, workers,
retries or deadlines changed. Actual full native gates and signed-package
comparison remain required before upload; physical iPhone/VoiceOver and the
native on-screen keyboard need separate acceptance.

The final browser set covers **88 unique executions**: 48 full-app journeys
and 40 management journeys across Chromium/WebKit. Forty-six navigation
results are retained and both group-owner executions pass with a corrected
matcher for the existing Refresh / Check for updates action. Application code
and the seventeen native files are unchanged by that test-only correction.
Sixteen conversation screenshots cover normal/enlarged 320/390px layouts.

Full local verification passed lint/typechecking, **7,198 unit tests in 1,186
files**, extension syntax and the production build. Final changed-file lint
and a full project typecheck passed after the test-only matcher correction.
Only `app.js` and `premium-surfaces.css` change in the seventeen-file native
reference; all **286** prior package markers, the shared chat-sheet helper and
canonical artwork remain.

This batch is prepared for the next native release, with **402** still the
latest delivered TestFlight build. Apple's selected public review is unchanged.
Evidence: `output/chat-conversations-premium-20261215/`.

### Prepared: premium Contacts hub

Native Contacts reuses the shared chat-sheet heading and navy finish. Saved
players lead, with local contact search, clear no-match/empty guidance, aligned
chat/group actions and separate Message/Remove controls. Filtering preserves
the query across Refresh and room returns within the open hub, without extra
requests. Conversation cards keep icons, unread flags, hidden preferences and
source order; the existing paste-invite form remains directly available.
Website/browser layout, shared helpers, canonical art, APIs, permissions and
request cadence are unchanged.

Two existing full-app journeys now cover populated and empty contacts,
accent/case search, long escaped names, removal cancellation, refresh/room
returns, contact invites and group/practice creation. Normal/enlarged phone
checks use 320/390px widths and the native CSP. No case descriptors, CI jobs,
workers, retries, deadlines or allocations changed. Full native release gates
and signed-package checks remain required before uploading.

No API deployment or migration is needed. This batch is prepared for the next
native release; **402** remains the latest delivered TestFlight build. Apple's
selected public review is unchanged. Evidence:
`output/chat-contacts-hub-20261215/`.

Full local verification passed lint/typechecking, **7,198 unit tests in 1,186
files**, extension syntax and the production build. The final browser evidence
covers **76 executions** across Chromium/WebKit: 36 full-app journeys plus
40 management journeys. The latter retains 38 passing executions and repeats
the two leave-group executions after scoping the membership-dialog selector
separately from shared sheet styling. Those checks now explicitly require the
Contacts hub to open. Fresh final test lint and full typechecking passed.
Twelve Contacts screenshots cover normal/enlarged phone layouts. Only `app.js`
and `premium-surfaces.css` change in the seventeen-file native reference; all
**278** prior package markers and canonical artwork remain.

### Prepared: premium chat setup and player selection

Native New chat, New group and Add people share the existing sheet heading, navy depth, royal type selection and quiet contact rows. Selected-player counts remain visible through filtering, and Clear selection retains the query/group draft while returning focus to search. Setup and contact-invite surfaces have no inherited blue panels. Room/inbox returns remove setup styling, and the existing invite, refresh, consent, group-limit and save/recovery behavior remains. See [Native chat management](native-chat-management.md).

Full local verification passed lint/typechecking, **7,198 tests in 1,186 files**, extension syntax and the production build. **18 existing full-app setup/invitation-recovery executions** plus **40 combined chat-management executions** passed across Chromium/WebKit: **58 total**. Existing cases now include selected counts, clearing filtered choices, preserved drafts/new contacts, normal/enlarged 320/390px layouts, 44px controls, reachable primary actions, transparent surfaces and removal of setup styling on return. The **15 focused database/route tests** are a subset of the full unit total. Larger-text fixtures keep the native CSP intact. Physical iPhone/VoiceOver acceptance is separate.

The frozen seventeen-file native reference changes only `app.js` and `premium-surfaces.css`; all **270** prior release/preparation markers and canonical brand assets remain. Application bytes also match the snapshot taken before the test-only typing correction.

No case descriptors, jobs, workers, retries, deadlines or test allocations were added or changed. Three existing setup journeys add layout/selection assertions and screenshots within their existing 45-second budgets. The combined chat step retains **40 executions**; actual complete native release gates and signed-package comparison remain required before upload. No cloud preview or deployment was needed for preparation.

Initial verification stopped at a screenshot-helper DOM typing error. The test-only cleanup now uses `Node.parentNode.removeChild`; fresh lint for that file and full typechecking, unit tests, extension syntax and the production build completed afterward. The earlier full lint covers all other unchanged files. Application source and all seventeen native files stayed identical. All six affected setup executions passed again; the other fifty-two browser executions cover unchanged code. No assertion, retry or deadline was weakened.

No API deployment, migration, shared-helper change, artwork, tier, request cadence or notification change is required. This batch is prepared for the next TestFlight release; **402** remains the latest delivered build, and Apple's selected public review is unchanged. Evidence: `output/chat-setup-premium-20261215/`.

### Prepared: chat icon picker

The first-party icon picker reuses the existing chat-sheet helper and finish, with a live preview beside the conversation name, explicit Current icon/Preview feedback and a clear selected tile. Initials remain an option, Save is the primary action, and the footer scrolls in normal flow without covering choices. Preview changes stay local; failed saves keep the choice for explicit retry, busy saves block dismissal, and disposed views ignore late completion. Existing parent-screen returns remain. See [Native chat management](native-chat-management.md).

Focused verification passed **16 contract/route tests**, changed-file lint, full-project typechecking and the complete first-party native bundle build. Final-source browser verification passed **40 combined chat-management executions** and **six existing full-app team/group icon and practice journeys** across Chromium/WebKit, including 320/390px, enlarged text and saved-icon propagation. This is focused native preparation, not a fresh full-project verification/release run. Physical iPhone/VoiceOver acceptance and the complete native release gates remain separate.

Six executions are added to the existing chat step, which now has **40**. Relative to build 402's fourteen, twenty-six complete twenty-second allowances plus thirty seconds of variation plan **1607/1800 seconds** for Captain weekly continuity, using its observed **1057-second** baseline. The **193-second** headroom is a planning estimate, not a hosted benchmark. Existing full-app journeys keep their prior allocation. No workflow, workers, retries, deadlines or other test selections changed.

No API deployment, migration, shared-helper change, artwork, tier or polling change is required. This is prepared for the next TestFlight batch; **402** remains the latest delivered build, and Apple's selected public review is unchanged. Complete native gates and signed-package comparison are required before upload. Evidence: `output/chat-icon-picker-20261215/`.

### Prepared: consistent premium chat sheets

Captain invitations, member management and personal Hide/Restore now share heading, conversation-identity and approved action-icon helpers. Scoped styling adds navy/royal depth, fine edge highlights and consistent hierarchy. Primary actions use lime; secondary navigation and routine controls stay quiet; destructive actions keep their separate review. Member initials and dividers replace repeated boxed rows, and confirmation sections cannot inherit the generic blue panel. See [Native surface design](native-surface-design.md) and [Native chat management](native-chat-management.md).

Final-source checks passed **34 chat-management browser executions** plus **six existing full-app invite returns** across Chromium/WebKit. They retain the permission, visibility, confirmed-write, uncertain-save, expiry, fresh-link-check and return-path assertions at 320/390px, including enlarged text. Normal/enlarged screenshots are saved, and confirmation views explicitly check for a transparent background with no inherited border. Platform delivery is stubbed; physical iPhone/VoiceOver acceptance remains separate.

Full local verification passed lint/typechecking, **7,198 tests in 1,186 files**, extension syntax and the production build. The frozen seventeen-file native reference changes only `app.js` and `premium-surfaces.css` and retains all **256** prior release/preparation markers and canonical brand assets.

No cases, workflow, workers, retries, deadlines, request cadence or CI allocation were added or changed. The existing combined chat step still has **34 executions**; the six full-app returns retain their existing allocation. The prior cumulative **1487/1800-second** Captain-lane plan remains a planning estimate; the actual complete native release gates and seventeen-file signed-package comparison are required before upload.

No API deployment, migration, artwork or tier change is included. This batch is prepared for the next TestFlight release; **402** remains the latest delivered build. Apple's selected public review is unchanged. Evidence: `output/premium-chat-sheets-20261215/`.

### Prepared: captain invite sheet

Captain invite controls now separate active links from collapsed history, show aligned expiry/join facts, and keep Share/Copy together on a quiet navy sheet. Review cancellation and All invite links restore the original control and reading position. Confirmed writes update the bounded list from their receipts. Each share/copy checks the exact link; expired/revoked links cannot be delivered, failed validation hides stale sharing controls, and an uncertain save retries only the same action identity. In-flight writes retain their sheet until the response arrives. See [Native chat management](native-chat-management.md).

Local verification passed full lint/typechecking, **7,198 tests in 1,186 files**, extension syntax and the production build. Final-source checks passed **34 combined chat-management browser executions** plus **six existing full-app invite returns**, across Chromium/WebKit. They cover 320/390px phones, enlarged text, aligned facts, quiet surfaces, touch targets, exact request counts, expiry while open, revoked links, failed reads, lost receipts, account changes and unavailable Share/Clipboard. The **38 focused contract/SQL tests** are included in the full unit total. Delivery uses test stubs; physical iPhone/VoiceOver and native share acceptance remain separate. The seventeen-file frozen native reference changes only `app.js` and `premium-surfaces.css` and retains all 243 release markers, the six member-finder markers and canonical artwork.

This adds twelve executions to the existing chat step, for **34** combined executions: twenty more than build 402. The unchanged Captain weekly continuity job took **1057/1800 seconds** in build 402. Twenty complete twenty-second case allowances plus thirty seconds of variation plan **1487/1800 seconds**, leaving **313 seconds**. This is a planning estimate, not a hosted benchmark. The six local full-app returns already run in their existing CI allocation. No workflow, worker, retry, deadline or test selection changed; complete native gates and signed-package verification remain required before upload.

No API deployment, migration, polling or background job is added. This batch is prepared locally alongside the member finder; TestFlight **402** remains the latest delivered build, and Apple's selected review is unchanged. Evidence: `output/captain-invite-sheet-20261215/`.

### Prepared: chat member finder

Large conversations add name search and All / In chat / Removed filters with server-snapshot counts. Small lists keep the direct member view. Cancel and confirmed member changes return to the relevant member or result count; manual refresh returns to Refresh. Search/filter context survives refresh and uncertain-save recovery. Member controls use the sheet’s navy surface without an extra framed panel. See [Native chat management](native-chat-management.md).

Local verification passed full lint/typechecking, **7,198 tests in 1,186 files**, extension syntax and the production build. Final-source browser verification passed **22 Chromium/WebKit journeys**, including 320/390px phones, enlarged text, whole filter labels, fully visible actions, permission failures and lost-response recovery. The final focus correction also passed fresh changed-file lint and a focused typecheck with the framework globals. The frozen seventeen-file native reference changes only `app.js` and `premium-surfaces.css`; all 243 retained release markers and canonical artwork remain.

Eight new browser executions reuse the existing chat step. Build 402’s Captain lane took **1057/1800 seconds**; adding eight complete twenty-second case allowances and thirty seconds of variation plans **1247/1800 seconds**. This is a planning estimate, not a hosted benchmark. No workflow, worker, retry, deadline or other test selection changed; the next native release still requires its complete gates and signed-package verification.

No API deployment or migration is required, and search/filtering add no requests or background jobs. This batch is prepared locally; TestFlight **402** remains the latest delivered build, and Apple’s selected review is unchanged. Physical iPhone/VoiceOver acceptance remains separate. Evidence: `output/chat-member-finder-20261215/`.

### TestFlight 402: chat ownership, leaving and personal visibility

Creators can manage members and delete owned groups/private team chats/named rooms. Members can leave; personal Hide and Restore covers team, player/group and coaching inbox rows while preserving pins. Shared deletion closes conversations, retains saved league results and is distinct from personal device visibility. Old named-room open calls, message access, legacy website refresh/actions and Apple room notifications respect exclusions/closed state. See [Native chat management](native-chat-management.md).

Build **402** is installable in **T1 / TenAceIQ Internal**, with Nathan enrolled and beta notes saved. Source `cac2d2572084d2d24b1a140a6fd46dcdae2ee187` passed all **20 release gates** on [run 49559079012](https://github.com/TNM91/tennis-data/actions/runs/49559079012), including **7,198 tests in 1,186 files**, full lint/typechecking and the production build. All **420 tournament executions** completed within their existing job limits. The signed **iphoneos27.2** package matches all **17 frozen bundle files** and retains canonical brand assets.

Migration `20261215000100_chat_management.sql` was rehearsed with rollback, applied and source-recorded; service-only permissions and account-deletion readiness were verified. A temporary live server-role chat test verified owner deletion and closed access, then rolled back. The API shipped through [PR #1902](https://github.com/TNM91/tennis-data/pull/1902), production commit `f71f881814d6c876d914c74eba9ac086c1b64567`. Bounded live checks and a short runtime error scan passed. No customer chats were changed by verification.

The first candidate stopped before upload when one existing tournament journey still selected the old card's direct-child status span. A test-only correction targets the current status badge and adds the saved-state attribute assertion; the single-write and draw-lock checks remain. Six repeated full journeys passed locally. That test-only correction left all app/unit inputs and seventeen native files unchanged. A subsequent Safari gate caught a regular-size chat subtitle wrapping with wider Linux fonts. Scoped single-line subtitles keep ordinary rows aligned while enlarged text can wrap. Twelve repeated browser journeys cover default, wider and enlarged text; fourteen chat-management journeys passed after the correction. This last correction changes only the premium stylesheet in the seventeen-file native reference; the remaining sixteen files match the prior candidate. The final successor completed a fresh full release run before signing. No retry, worker or deadline was loosened.

Apple's public review remains selected on **390 / WAITING FOR REVIEW**, with no submission or product-page changes. Physical iPhone acceptance is separate. Evidence and device checklist: `output/chat-management-release-402-20261215/`.

### Shipped in 402: varied tennis surfaces

Competition records, schedules, draws and entry reviews now use task-specific surfaces within the shared palette. Published records use a dark score panel, scheduled matches a fine sideline, draws a small net detail outside the text area, and reviews a quiet navy surface. No artwork, content, data, behavior or permission changes are included. These surfaces shipped in TestFlight 402 with the chat controls after all release checks and signed-package verification passed. Apple's public review is unchanged. Original local evidence: `output/context-surfaces-20261214/`.

### Shipped in 402: entry readiness and approval cards

Tournament entry readiness, league approval requests and missing-contact lists use shared rounded navy cards, clear saved-state labels and a primary review action. Selected league reviews group the supplied evidence; approval requirements and contact checks remain. Tournament partner-contact Back restores the list position and makes the original action visible. See [Native entry review presentation](native-entry-review-presentation.md).

The follow-through includes the tournament Entries tab, waitlist/partner editor, reviewed registration change and shared league/tournament Contact request card. Current and proposed states remain separate; an attempted save with a lost reply reads Save not confirmed. Filters, eligibility requirements, contact checks and save recovery remain. Continuation evidence: `output/entry-desk-polish-20261214/`.

These visual batches shipped in TestFlight 402 with the chat controls after the full native release gates and signed-package checks passed. The visual changes themselves required no API deployment or migration; the integrated chat backend rollout is recorded above. Apple's public-review selection is unchanged. Original evidence: `output/entry-review-polish-20261214/`.

### TestFlight 401: competition match cards and follow-ups

Build **401** is installable in **T1 / TenAceIQ Internal**, with Nathan enrolled and beta notes saved. Native source `7a98c160191998e95150ccc8bf7ec62ba9def954` passed all **20 release gates** on [run 49421154750](https://github.com/TNM91/tennis-data/actions/runs/49421154750), including **7,169 tests in 1,184 files**, full lint/typechecking and the production build. Completed logs confirm all **420 tournament executions** across the unchanged sixteen invocations. The signed **iphoneos27.2** package matches all **17 frozen reference files** and canonical brand assets.

Tournament Schedule and Coming up use matchup-first cards with consistent saved/scheduled/court-call states. The organizer court queue puts its primary action first and uses a clearer reviewed slot. League follow-ups share the same surface, correction-note treatment and full-width phone venues. Focused preparation recorded **92 browser executions** and **90 built-layout states** across the three batches; these counts may overlap and are not additional release-gate totals.

Test-only regression corrections preserve the approved date, matchup-first layout and separately labelled time/court values. A compound Schedule-to-Results filter journey now uses the established 45-second multi-step budget with five-second interaction limits; the 320/390px variants retain every functional assertion. Explicit scrolling exposes controls after screenshot capture before real clicks, including entry readiness. Twenty-four repeated current-source browser journeys passed locally. These test-only corrections left app and unit inputs unchanged; all seventeen native files match the frozen reference. All twenty current-source release gates passed before signing.

No API deployment or migration was needed. Apple's public review remains selected on **390 / WAITING FOR REVIEW**, with no submission or product-page changes. Physical iPhone acceptance remains separate. The tightest observed gate was **Native Coach assessments (WebKit 1/3)**, **1332/1500 seconds**, leaving **168 seconds**. These are single-run observations, not controlled benchmarks. Evidence and the device checklist: `output/competition-polish-testflight-401-20261214-r5/`. This documentation follow-up requires no additional native build or cloud deployment.

### Shipped in 401: league score follow-ups

Needs attention now shares the court-inlay match cards: separate status, opponents, date, time and venue; full-width phone venues; and grouped correction feedback. View match or Open scorecard leads each card, followed by reminders and any eligible postponement. Saved order, filters, exact returns, role checks, reminder cooldowns and request counts remain unchanged. See [Native competition presentation](native-competition-presentation.md).

This shipped in TestFlight 401 with the tournament Schedule and court-queue changes after the full native release gates and signed-package checks passed. T1 is assigned and Apple's selected public-review build is unchanged. No API deployment or migration was needed.

Focused verification passed 31 unit cases, changed-file lint, full-project typechecking, 30 final-source Chromium/WebKit journeys and 18 minified component/built-CSS layout states. Checks preserve exact filtered scorecard returns, reminder cooldowns, lost-response recovery and account restrictions. Venue text uses full phone width after a visual review with long names and enlarged text. The seventeen-file native reference changes only `app.js` and `premium-surfaces.css` from the court-queue batch. Evidence: `output/league-followup-polish-20261214/`; physical iPhone acceptance is separate. During this preparation batch, CI inventory, allocation, retries, deadlines and workers stayed unchanged.

### Shipped in 401: tournament event-day court queue

The division court queue now shares the rounded court-inlay match surface: distinct status/round, stacked opponents and labelled date, time and court. Call match, Start match and Record result lead their eligible cards; existing secondary actions remain visible. Court-action review uses the same surface around its frozen players, slot and time zone. Existing phase/check-in rules, filters, account checks, reviewed saves and result-return behavior remain in force. See [Native competition presentation](native-competition-presentation.md).

This shipped in TestFlight 401 with the Schedule batch after all twenty native release gates and signed-package checks passed. T1 is assigned and Apple's selected public-review build is unchanged. No API deployment or migration was needed.

Focused verification passed 34 unit cases, changed-file lint, full-project typechecking, 34 browser executions across Chromium/WebKit and 36 minified layout/review states. Coverage includes primary-action order, frozen court reviews, uncertain-save recovery, exact filtered returns, check-in blockers, played results and walkovers/retirements. The seventeen-file native reference changes only `app.js` and `premium-surfaces.css` from the Schedule batch. Evidence: `output/tournament-desk-polish-20261214/`; physical iPhone acceptance is separate. During this preparation batch, CI inventory, allocation, retries, deadlines and workers stayed unchanged.

### Shipped in 401: published tournament Schedule cards

The tournament Schedule and Overview's Coming up preview now share the matchup-first court-inlay cards used by the updated draw and league views. Saved outcomes are separate from future schedules, and verified court calls use the same complete-slot rules as Draw. Partial assignments retain explicit missing details. Compact event/division/venue context and scoped Schedule spacing leave room for the first match's time and court without changing filters or return paths. See [Native competition presentation](native-competition-presentation.md).

This preparation shipped in TestFlight 401 after all twenty release gates and signed-package verification passed. T1 is assigned; Apple's public review selection and product page are unchanged. No API deployment or migration was needed.

Focused checks passed 65 unit cases, changed-file lint, full-project typechecking, 28 browser executions across Chromium/WebKit and 36 minified production layout/court-state combinations. Browser preparation uses a fresh bundled build. Enlarged-text checks require the first time and court values to be fully visible, rather than merely touching the viewport. All seventeen frozen native reference files remain; only `app.js` and `premium-surfaces.css` differ from 400. Evidence: `output/tournament-schedule-polish-20261214/`. During this preparation batch, CI allocation, timeouts, retries and workers stayed unchanged.

### TestFlight 400: group tournaments and league match days

Build **400** is installable in **T1 / TenAceIQ Internal**, with Nathan enrolled and beta notes saved. Native source `017904a2996de47c61a911913c334757e13d473a` passed all **20 release gates** on [run 49363158729](https://github.com/TNM91/tennis-data/actions/runs/49363158729), including **7,161 tests in 1,183 files**, lint/typechecking and the production build. Completed logs confirm all **420 tournament executions** across sixteen invocations. The signed **iphoneos27.2** App Store package matches all **17 frozen reference files** and canonical brand assets.

Round-robin and group-playoff draws now share the saved-match surface, with progress based only on published matches. Group records and league standings use the same labelled record cards; league schedules show date-grouped matchups, time/venue and readiness without inventing rounds or unfinished pairings. Local evidence includes **44 regression browser executions**, **eight final-spacing executions** and **84 minified production layout states**, plus **18 related navigation journeys**, **six Calendar handoff repetitions** and **28 first-screen states with default/wider fonts**; counts can overlap. The final candidate encountered three whole-test Safari timeouts in existing match-filter and doubles-entry journeys. Each unchanged complete journey passed five local repetitions per engine, thirty in total. The other nineteen gates passed. Only the affected full job was rerun once; no app code, assertions, configured retries, workers or deadlines changed. The exact hosted timing cause was not established. Final counts use the complete successful job set; earlier layout and heading corrections are recorded below.

No API deployment or migration was needed. Apple's public review remains on **390 / WAITING FOR REVIEW**, with no submission or product-page changes. Physical iPhone acceptance remains separate; see `output/competition-stages-testflight-400-20261214-r4/iphone-checklist.md`. The tightest observed gate was **Native tournament browser suites**, **1029/1200 seconds**, leaving **171 seconds**. These are single-run observations, not controlled benchmarks. Evidence: `release-proof.json`, `package-proof.json`, `ci-runtime-proof.json` and `tournament-allocation-runtime-proof.json` in `output/competition-stages-testflight-400-20261214-r4/`. This documentation follow-up needs no additional app build or cloud deployment.

### Shipped preparation: group draws and league match days

Round-robin and group-playoff draws now share the saved-match surface with single elimination. Group sections and progress use only published matches, while standings preserve saved records and source order. League standings share the same record cards, and public/League Office schedules show date-grouped matchups, complete-detail readiness and separate completed/cancelled states. Compact event context keeps the first draw matchup visible; responsive tabs retain unbroken labels and 44px targets. Group wrappers have no inherited blue panel. Details survive refresh/retry and Schedule returns without adding reads or writes. See [Native competition presentation](native-competition-presentation.md).

Verification passed **7,161 tests in 1,183 files**, full lint/typechecking, extension syntax and the production build. The first production build was blocked by the Windows sandbox's Turbopack junction permissions; only that build was repeated with the required permissions, and it passed. Evidence retains both logs. Focused checks passed **57 unit cases**, **44 regression browser executions**, **eight final-spacing executions** and **84 minified production layout states across six engine/width/text combinations**. Counts can overlap. The final native preview preserves all seventeen expected files and changes only `app.js` and `premium-surfaces.css`; all 207 prior release markers remain. Physical iPhone acceptance is separate.

Local CI listing retains all **416** previous tournament executions and adds **four** group-stage executions: **420 total** across the unchanged sixteen invocations and twenty gates. Normal shard growth moves one retained Safari device-Back case from assessment Chromium to the tournament runner. No worker, retry, deadline, browser install or workflow changes were made. Build 399 observations plus conservative 45-second case and 75-second startup/variation allowances plan **1015/1200 seconds** for the tournament runner and **1377/1500 seconds** for assessment Chromium; these are estimates, not hosted timings or guarantees. Those were planning estimates; the full release gates and actual hosted timings were verified above before signing build 400.

At the local-preparation checkpoint, no API deployment, migration, cloud check or native upload had started; TestFlight **399** and Apple's public review selection were unchanged. The batch subsequently shipped in **400**, as recorded above. Original preparation evidence: `output/competition-stages-20261214/`.

The first hosted candidate (`dc93b26511eced6c8542d230550ba9740c6fdb0e`, run 49345475002) found six league viewport failures after its fresh bundle preparation: the new readiness summary pushed the first match or its time/court below the initial phone view. Release stopped before signing/upload, and the remaining jobs were cancelled. The correction scopes compact finder/progress/day spacing to the shared league match view and tightens the existing compact league header; all information and viewport assertions remain. Local browser verification now explicitly follows `npm run build:bundled --prefix mobile`, matching the CI fixture preparation. Initial local evidence and the failed hosted log are retained; the corrected source completed the fresh twenty-gate run above before signing build 400. Follow-up evidence: `output/competition-stages-phone-fix-20261214/`.

The second hosted candidate (`d807b6b19450066bce9f6ef9b7887e5d68564e18`, run 49351306531) reduced those failures to the two 320px time/court checks on Linux, despite passing the corresponding local journeys and full local verification. It also stopped before signing/upload, and its remaining jobs were cancelled. Ordinary league subviews now use compact name/season context, with the full league location retained in Overview and each match's published venue in its card. The readiness bar keeps both labelled counts without a duplicate title/fraction; compact match status and schedule spacing leave more room. No viewport assertion, worker, retry or deadline is weakened. Verification includes initial-view checks at 320/390px with 18px text and a wider fallback font, plus screenshots before the existing viewport assertions. Final candidate evidence: `output/competition-stages-compact-context-20261214/`.

The third candidate (`62315445535f44f76a878dcba851dea860377eca`, run 49356499722) passed full Verify and the complete league gate, resolving the narrow-phone issue. Broader Chromium and Safari navigation checks then found that the compact stage-draw context had removed the division heading required by Calendar → Draw. That candidate also stopped before signing/upload; remaining jobs were cancelled. The corrected compact context keeps the event label and a visible semantic division heading. The existing calendar handoff is repeated on both engines, related tournament navigation is included locally, and the stage-draw journeys now assert the division heading without removing any existing checks. Evidence: `output/competition-stages-calendar-context-20261214/`.

### TestFlight 399: connected tournament draws

Build **399** is installable in **T1 / TenAceIQ Internal**, with Nathan enrolled and beta notes saved. Native source `76d66e45ac01e32d68120eae913b6283557141b3` passed all **20 release gates** on [run 49178638128](https://github.com/TNM91/tennis-data/actions/runs/49178638128), including **7,153 tests in 1,182 files**, lint/typechecking and the production build. Completed logs confirm all **416 tournament executions** across sixteen invocations. The signed **iphoneos27.2** App Store package matches all **17 frozen reference files** and canonical brand assets.

This delivers phone-width knockout draw cards and direct navigation to verified earlier matches and next-round destinations. Saved outcomes stay distinct from scheduled or waiting matches. Back restores the source control, details and reading position; Return to draw restores the original filters. The focused match uses compact event/division context and retains the Schedule handoff. The two local batches recorded **46 distinct phone browser executions** and **120 production layout states**, with ten final-source navigation repetitions; counts may overlap. No API deployment, migration, new request or notification was needed. Apple's public review remains on **390 / WAITING FOR REVIEW**, with no submission or product-page changes. Physical iPhone acceptance remains separate; see `output/knockout-draw-testflight-399-20261213/iphone-checklist.md`.

The initial candidate's full Verify gate found two stale CI-contract expectations for the prior artifact list and fourteen tournament invocations. That run was cancelled before upload to avoid continued runner usage. A test-only correction recognizes the knockout condition, checks all sixteen invocations and adds explicit once-per-engine coverage on the existing runners. It passed **38 focused checks**, lint and typechecking; all **17 frozen app files** remained unchanged. The complete fresh twenty-gate run reported above passed on the corrected source. Evidence is retained in `initial-candidate/` and `ci-contract-amendment.json`.

The corrected run encountered Safari timeouts in three existing journeys: draft recovery before entering Draw, full-screen tactics/export/library, and court scheduling conflict/retry. Each unchanged complete journey passed **ten local repetitions**, five per engine: **30 in total**. Once the other seventeen gates passed, only the three affected full jobs were retried once each. No assertions, configured retries, deadlines or app code changed; the precise hosted timing causes were not established. Final counts above use the complete successful job set. Logs, repetition reports and the bounded retry record are retained in `scoped-browser-retry.json` and its referenced evidence.

The tightest observed gate was **Native Coach assessments (WebKit 1/3)**, **1348/1500 seconds**, leaving **152 seconds**. These are single-run observations, not controlled benchmarks. Evidence: `release-proof.json`, `package-proof.json`, `ci-runtime-proof.json` and `tournament-allocation-runtime-proof.json` in `output/knockout-draw-testflight-399-20261213/`. This documentation follow-up requires no additional app build or cloud deployment.

### Shipped preparation: connected knockout match navigation

Earlier-match tiles and the next-round destination now open their exact published match inside Draw. Each action rechecks the current source/target connection, owning screen and active account before navigation. The focused view bypasses display filters without changing them, opens the target's details and keeps the shared court-inlay styling. A compact event/division line replaces the large event banner in this view, leaving more phone space for the match. Back/native Back restores the source control, scroll and expansion state; Return to draw restores the original filtered draw even after several rounds. Following an inverse connection returns along the existing trail. Schedule handoffs retain that context, and explicit tab/context changes reset it. No extra request, persistent storage, API/schema change or result write is added.

Focused verification passed **67 unit checks**, full-project typechecking and changed-file lint. **28 phone browser executions** cover the combined draw and navigation flows, followed by **ten final-source navigation repetitions** across Chromium/WebKit. Coverage includes narrow screens, keyboard links, exact filtered return, multi-round navigation, schedule handoffs, changed winners, missing targets, offline retry, cancelled reads, late replies, detached links and inactive accounts. The minified production-target renderer with the exact production CSS passed **72 states across six engine/width/text combinations**, including focused, removed and long-name matches. Physical iPhone acceptance remains separate. Evidence: `output/tournament-knockout-navigation-20261213/`.

Local listings retain all **406** previous tournament executions in their original jobs and add ten: **416 total**, with the same sixteen invocations and twenty release gates. There are now ten knockout journeys per engine on the already allocated assessment Chromium and Safari 3/3 runners. Build 398's observed job times plus ten full 45-second case allowances, 15 seconds of startup and 60 seconds of variation plan **1423/1500 seconds** and **1665/1800 seconds**. Those were planning estimates; the complete hosted timings and release gates above were verified before signing build **399**. This navigation and the preceding Draw redesign are now delivered to T1, with Apple's public review selection unchanged.

### Shipped preparation: phone knockout draws

The published **Draw** view now gives single-elimination matches a connected, vertical phone layout. Actual earlier matches feed the displayed pairing; the next-round destination appears only when its saved side agrees with the source match's winner or unresolved slot. Bye matches are never fabricated. Recorded winners, score order, walkovers and retirements retain their existing meaning. Court-call badges use only verified response data and require complete, valid schedule details. Expandable match details and the existing schedule handoff preserve the chosen round, filters, open details and return focus. Refresh replaces old progression, retains expansions through a failed read/retry, and clears expansions for removed matches. Round-robin and pool draw rendering is unchanged.

The cards reuse the shared navy court inlay, royal selection, white text, muted borders and lime winner/active accents. Local verification passed **64 unit checks**, full-project typechecking, focused lint, **18 distinct phone browser executions** and **10 final-source repetitions** across Chromium/WebKit. The minified production-target renderer with the exact production CSS passed **48 states across six engine/width/text combinations**, including 320px enlarged text, 390px normal text, tablet text, 64-player fields, byes, long doubles names, saved outcomes and both non-knockout formats. Physical iPhone acceptance remains separate. Evidence: `output/tournament-knockout-draw-20261213/`.

CI listing/parsed-workflow verification retains all **396** prior tournament executions in their original jobs and adds the ten new executions exactly once: **406 total**, with twenty gates, unchanged installed browsers, workers, retries and deadlines. Two added invocations reuse assessment Chromium and Safari 3/3 capacity; no runners or browser installs are added. Using build 398's observed job times plus five complete 45-second journey allowances, 15 seconds of fixture startup and 60 seconds of variation plans **1198/1500 seconds** and **1440/1800 seconds**. Those were planning estimates from the first prepared batch. The combined candidate completed the release gates and runtime checks above, then shipped in TestFlight **399**. No API deployment or migration was required, and Apple's selected public build **390** is unchanged.

### TestFlight 398: results and history

Build **398** is installable in the usual **T1 / TenAceIQ Internal** group, with Nathan enrolled and beta notes saved. Source `848090effb1837292efc0132538dcad8c3b422aa` passed all **20 native release gates** on [run 49150643940](https://github.com/TNM91/tennis-data/actions/runs/49150643940), including **7,133 tests in 1,181 files**, lint/typechecking and the production build. Completed logs retain all **396 tournament executions** across the unchanged fourteen invocations. The signed **iphoneos27.2** App Store package matches all **17 frozen reference files** and canonical brand assets.

This delivers consistent published tournament result cards and keeps the visible match when team, player and entrant histories refresh. Court expansions survive fresh reads, failed reads hide old evidence until retry, removed matches clear the old anchor and restored matchups receive a rounded focus treatment. Local batches recorded **50 phone browser executions**, eight repeated manual-scroll cases and **24 production layout/behavior combinations**; counts can overlap. No API deployment or migration was needed. Apple's public review remains on build **390**, **WAITING FOR REVIEW**, with no submission or product-page edits. Physical iPhone acceptance remains separate; see `output/history-results-testflight-398-20261213/iphone-checklist.md`.

The first candidate reached nineteen passed gates after one targeted two-job retry, but Safari Event Day still failed on two different scroll/stability waits. That candidate was not uploaded. A test-only follow-up explicitly scrolls controls into view, asserts viewport reachability and captures viewport screenshots instead of scrolling a tall element for diagnostics. All original assertions, deadlines, workers and retries remain intact. The follow-up passed 24 focused local browser executions and the complete fresh twenty-gate run reported above. All seventeen frozen app files remain identical to the original candidate. The underlying hosted Safari timing cause was not established; see `test-stability-amendment.json` and `original-candidate/`.

The updated candidate also encountered a Microsoft Ubuntu package-repository HTTP 403 during browser dependency installation, before that runner began testing. Only the affected navigation job was retried after the other nineteen gates finished. Counts above use the final successful job set. See `package-mirror-investigation.json` and `native-ci-before-package-mirror-retry.json`.

The tightest observed gate was **Native league browser suites** at **1149/1200 seconds**, leaving **51 seconds**. These are single-run observations, not controlled performance benchmarks. Evidence: `release-proof.json`, `package-proof.json`, `ci-runtime-proof.json` and `tournament-allocation-runtime-proof.json` in `output/history-results-testflight-398-20261213/`. Documentation-only follow-up needs no new app build or cloud run.

### TestFlight 397: result cards

Build **397** is installable in the usual **T1 / TenAceIQ Internal** group, with Nathan enrolled and beta notes saved. Source `fc417dd1c5735dc4dfacb3e034a94f8f2d6f85a3` passed all **20 native release gates** on [run 49136845843](https://github.com/TNM91/tennis-data/actions/runs/49136845843), including **7,133 tests in 1,181 files**, lint/typechecking and the production build. Completed logs retain all **396 tournament executions** in the same fourteen invocations. The signed **iphoneos27.2** App Store package matches all **17 frozen reference files** and canonical brand assets.

This delivers clearer player tournament result cards, readable Win/Loss and score/outcome labels, league matchups before the saved winner, shared navy court inlays and easier court-score expansion. Local validation covered **34 phone browser executions**, four repeated court regressions and **24 layout combinations** across the two focused batches; counts can overlap. No API deployment or migration was needed. Apple's public review selection remains build **390**, **WAITING FOR REVIEW**, with no submission or product-page changes. Physical iPhone acceptance remains separate; see `output/result-cards-testflight-397-20261213/iphone-checklist.md`.

The tightest observed native gate was **TIQ Schema Audit** at **61/300 seconds**, leaving **239 seconds**. These are single-run observations, not controlled performance benchmarks. Evidence: `release-proof.json`, `package-proof.json`, `ci-runtime-proof.json` and `tournament-allocation-runtime-proof.json` in `output/result-cards-testflight-397-20261213/`. Documentation-only follow-up work needs no new app build or cloud run.

### TestFlight 396: standings and season summaries

Build **396** is installable in the usual **T1 / TenAceIQ Internal** group, with Nathan enrolled and beta notes saved. Source `f6816989c0b83e9691401b693207ff37811c3e20` passed all **20 native release gates** on [run 49120168830](https://github.com/TNM91/tennis-data/actions/runs/49120168830), including **7,129 tests in 1,181 files**, full lint/typechecking and the production build. Completed logs retain all **396 tournament executions**. The signed **iphoneos27.2** App Store package matches all **17 frozen reference files** and canonical brand assets.

This batches clearer standings points and win rates, shared empty/retry feedback, court-inlay team/player/entrant summaries, large-text tournament navigation and clearer doubles pairings inside league court scores. Five local batches recorded **136 focused browser checks** and **240 layout checks**; these counts can overlap across batches. No API deployment or migration was needed. Apple's selected public review build remains **390**, still **Waiting for Review**, with no submission or product-page edits. Physical iPhone acceptance remains separate. Evidence: `output/competition-polish-testflight-396-20261213/release-proof.json` and its optional `iphone-checklist.md`.

The initial candidate was stopped after three stale empty-state copy assertions failed. A test-only correction updated those expectations and added explicit checks that unapproved or incomplete results produce no standings rows. On the final candidate, Match Day's first execution reached its existing **20-minute job cap** after all reported tests passed. One targeted job retry retained the other nineteen passes and completed successfully, with the same tests, assertions, workers, configured retries and deadlines. Release coverage counts describe the latest successful job set, excluding that cancelled execution. The original attempt and retry evidence are retained in `attempt-1/`, `qa-amendment-proof.json`, `manual-job-retry.json` and `native-ci-before-job-retry.json` inside the release evidence directory.

The tightest native gate was **Native Coach assessments (Chromium)** at **1438/1500 seconds**, leaving **62 seconds**. Match Day's successful retry used **872/1200 seconds**, leaving **328 seconds**. Reassess lane allocation before adding browser coverage; preserve all cases and limits. These are observations for this candidate, not controlled performance benchmarks. See `ci-runtime-proof.json` and `tournament-allocation-runtime-proof.json` in the release evidence directory. Documentation-only follow-up work needs no new app build or cloud verification run.

### Next candidate: player tournament result cards

My event now gives each posted result a full-width opponent name, a separate score or outcome, and an explicit Win/Loss label. The cards reuse the shared navy court inlay and muted border; lime is reserved for recorded wins. Published score order, result eligibility, calendar/directions actions and schedule confirmations are unchanged. Walkovers and retirements remain outcomes without invented completed scores.

Focused verification passed **32 unit checks**, **12 existing phone browser journeys**, and **12 layout checks** across Chromium and WebKit, 320/390/768-pixel widths and 16/22-pixel root text sizes. Full-project typechecking, focused lint and the local first-party production preview passed; layout checks use its exact production CSS with a minified renderer. Evidence: `output/tournament-player-results-20261213/`. These changes shipped in TestFlight **397** after the complete release gates passed. Apple's public review selection was untouched. No API deployment or migration was required.

### Next candidate: league result cards

League results now present the teams or players before the saved winner and score. A compact date/type header and the shared navy court inlay align them with the player tournament result cards. Court scores retain their own pairings and winners behind a full-width, minimum **44-pixel** disclosure with one clear expand/collapse arrow. Team wins, ties, unrecorded winners, incomplete scores, search matches and history restoration keep their existing meaning; no team tally is inferred from a potentially limited court sample.

Focused verification passed **64 unit checks** and **22 existing phone browser journeys** across Chromium and WebKit. Visual review caught and removed a duplicate legacy disclosure arrow; the four affected result journeys were repeated afterward. Full-project typechecking, focused lint and the local first-party production preview passed. Production-style checks cover five result cases at **12 engine/width/text combinations**, including long names, ties, incomplete scores and Enter/Space disclosure operation. Evidence: `output/league-result-cards-20261213/`. These changes shipped alongside the tournament result cards in TestFlight **397** after the complete release gates passed. Apple's public review selection was untouched. No API deployment or migration was required.

### Next candidate: published tournament results

Tournament Results and recorded entrant history now use the same reading order and navy court inlay as league result cards: matchup first, saved winner and score/outcome next, then published date, time and court. Compact Played, Walkover and Retirement labels describe the recorded match. Upcoming previews, pending entrant matches, draw/schedule views, result eligibility and published score order keep their existing behavior.

Focused verification passed **58 unit checks**, **20 existing phone browser executions**, full-project typechecking, focused lint and the local first-party production preview. Production-style checks cover six result cases across **12 engine/width/text combinations**, including long doubles names, wins on either draw side, walkovers and retirements with or without a partial score. Entrant refresh and return focus also passed. Evidence: `output/tournament-published-results-20261213/`. These changes shipped in TestFlight **398** after the complete release gates passed. Apple's public review selection was untouched. No API deployment or migration was required.

### Next candidate: retain the visible history result

Team, player and tournament entrant histories now retain the visible result by its stable match ID when refreshed below the Results heading. This also works after manually scrolling into results. The refreshed matchup receives focus below the sticky toolbar with a rounded card outline; expanded league court scores stay open. Failed reads hide old evidence while preserving the successful reading position for retry. If that result is removed, focus falls back to the current section heading and the old anchor is cleared. Summary navigation and opening another entry reset the position.

Focused verification passed **51 unit checks**, **30 existing phone browser executions** and eight repeated League Office cases for manual scrolling. Full-project typechecking and focused lint passed on the final TypeScript candidate. The final local first-party production preview and **12 minified production-style scenarios** passed across team/player/tournament views, Chromium/WebKit, 320-pixel screens at 22-pixel root text and 390-pixel screens at 16-pixel text. Those scenarios verify reordering, offline retry, removed-result fallback, cleared stale anchors, keyboard focus and the rounded focus treatment. Case counts can overlap. Evidence: `output/history-reading-position-20261213/`. No network request or persistence was added. These changes shipped alongside published tournament result polish in TestFlight **398** after the complete release gates passed. Apple's public review selection was untouched. No API deployment or migration was required.

### CI allocation after TestFlight 396

Build 396's final native run left **62 seconds** in `Native Coach assessments (Chromium)`. Match Day's first execution reached its **1200-second cap**, even though every reported test passed; its one-job retry finished in **872 seconds**. The existing sixteen Safari player-result cases now run in assessment **WebKit 2/3**, the eight Safari draw follow-ups in assessment **WebKit 1/3**, and the six Safari confirmation cases in the existing tournament job. Every case, engine, assessment/navigation shard, worker, assertion, configured retry and deadline is retained, with the same **20 jobs** and **14 expanded tournament invocations**. Installed browsers and existing diagnostic artifacts are reused; no app upload, API release or database migration was performed.

Planning uses completed job/step timestamps from build 396, including the slower first Match Day execution. The moved steps took **289**, **84**, and **142 seconds** respectively; the last step reported all six tests passing before its job was cancelled. Add fifteen seconds per received invocation and sixty seconds of variation to estimate:

| Existing job | Observed baseline (seconds) | Planned total (seconds) | Unchanged limit (seconds) | Planned margin (seconds) |
| --- | ---: | ---: | ---: | ---: |
| Coach assessments (Chromium) | 1438 | 1209 | 1500 | 291 |
| Coach assessments (WebKit 2/3) | 920 | 1284 | 1500 | 216 |
| Match Day readiness | 1216 | 1050 | 1200 | 150 |
| Coach assessments (WebKit 1/3) | 915 | 1074 | 1500 | 426 |
| Tournament browser suites | 717 | 934 | 1200 | 266 |

These were planning allowances from observed runs, not controlled benchmarks or guaranteed runtimes. Source `2b96ec852e28b815a158c2a16237f814c08e27a9` passed all **20 gates** on [run 49128733587](https://github.com/TNM91/tennis-data/actions/runs/49128733587), including **7,129 tests in 1,181 files**, lint, typechecking and the production build. Local case-identity comparison and completed logs verify all **396 tournament executions** exactly once across the same fourteen invocations. Parsed workflow comparison verifies that the existing controls are preserved.

| Existing job | Previous successful run (seconds) | Verified run (seconds) | Unchanged limit (seconds) | Observed margin (seconds) |
| --- | ---: | ---: | ---: | ---: |
| Coach assessments (Chromium) | 1438 | 1019 | 1500 | 481 |
| Coach assessments (WebKit 2/3) | 920 | 1116 | 1500 | 384 |
| Match Day readiness | 872 | 733 | 1200 | 467 |
| Coach assessments (WebKit 1/3) | 915 | 956 | 1500 | 544 |
| Tournament browser suites | 717 | 1002 | 1200 | 198 |

The first tournament execution hit an existing **5000-millisecond Safari action deadline** while opening a draft, before the moved follow-ups ran. App and browser-test source were unchanged; four local repetitions passed at the original deadlines. One targeted tournament-job retry passed, retaining the other nineteen successes. Coverage counts use the latest successful job set, excluding the failed execution. The timing failure's root cause was not established; no assertion, worker, configured retry or deadline was relaxed.

These are single-run observations, not a controlled performance benchmark. The tightest remaining gate is the unchanged **Native navigation (WebKit 8/8)** at **1405/1500 seconds**, leaving **95 seconds**; reassess that workload before adding substantial coverage. Evidence is in `output/ci-balance-20261213/`, including `runtime-proof.json`, `tournament-allocation-proof.json`, `timeout-investigation.json` and `manual-retry.json`. All **17 app reference files** remain identical to TestFlight **396**. This CI-only change leaves the installed beta and Apple's public review selection unchanged; the documentation follow-up requires no new cloud run.

### TestFlight 389: recorded schedule changes

Build **389** is installable in the usual **T1 / TenAceIQ Internal** group, with Nathan enrolled and beta notes saved. Source `bfe0601482cd07e0a9a781586379ef647e9a3c7c` passed all **20 native release gates** on [run 48671639432](https://github.com/TNM91/tennis-data/actions/runs/48671639432) (attempt 1), including **7,108 tests in 1,180 files**, full lint/typechecking and the production build. Completed logs verify **146 league readiness executions** (138 retained plus eight new) and **384 tournament executions** (382 retained plus two new). The signed **iphoneos27.2** App Store package matches all **17 tested reference files** and canonical brand assets.

Migration `20261210000300_native_schedule_change_history.sql` is applied and its source checksum, function bodies, service-only permissions and private-table access were verified. API [PR #1899](https://github.com/TNM91/tennis-data/pull/1899) passed all **six API gates** and reached production through one Git deployment from `master` at `158d56bf3ac8e399f9ded191afc31e7071d2b55f`. A bounded authenticated check verified league and tournament history, unchanged legacy replies, rejected stale confirmations and denied anonymous/other-account access, with no customer record writes. Apple's selected public review build remains **379**; no submission or product-page changes were made. Physical iPhone acceptance remains separate. Evidence: `output/schedule-change-testflight-20261210/release-proof.json`.

Safari assessment/Event Day groups used **1413/1500**, **1000/1500** and **1225/1800 seconds**. The first group has **87 seconds** of remaining capacity; reassess that allocation before adding browser coverage. All existing test bodies, assertions, workers, retries and deadlines were retained. These are observations for this candidate, not a controlled benchmark.

### TestFlight 388: league confirmation priorities

The candidate passed all **20 gates** on [run 48647304570](https://github.com/TNM91/tennis-data/actions/runs/48647304570) (attempt 1), including **7,098 tests in 1,179 files**, full lint/typechecking and the production build. Completed logs retain all **382 tournament executions** and verify **138 league readiness executions**, adding sixteen to the unchanged 122-case baseline. Native Match Day readiness used **862/1200 seconds**; preserve its coverage and reassess capacity before adding more scenarios. Safari assessment/Event Day **2/3** used **1403/1500 seconds**, leaving **97 seconds**; retain the passing run and review that allocation before adding more coverage. All retained cases, assertions, workers, retries and limits were unchanged. These are observations for this candidate, not a controlled benchmark.

The signed **iphoneos27.2** package matches all seventeen reference files and is installable in the usual **T1** group, with Nathan enrolled and notes saved. The existing API was verified against a private fixture without customer writes; no backend deployment or migration was needed. Apple's selected public build remains **379**, with no submission or metadata changes. Evidence: `output/league-confirmations-testflight-20261210/release-proof.json`.

### TestFlight 385: court controls delivery

The combined rescheduling and reviewed queue-return candidate passed all **20 gates** on [run 48565959064](https://github.com/TNM91/tennis-data/actions/runs/48565959064) (attempt 1), including **7,067 tests in 1,176 files**, full lint/typechecking and the production build. Completed tournament logs match **358 executions**, with Safari Event Day groups of **24 entry**, **24 court** and **53 result/attention** cases. The three Safari assessment/Event Day jobs took **982/1500 seconds**, **975/1500 seconds**, **1660/1800 seconds**; original cases, assertions, workers, retries and limits remain. These are observations for this candidate, not controlled benchmarks.

The signed App Store package matches all seventeen reference files. TestFlight **385** is assigned to the usual T1 group, with Nathan enrolled and beta notes saved. No API deployment or migration was needed; the verified production dependency is unchanged. Apple's selected public build remains **379**. Evidence: `output/tournament-court-controls-testflight-20261210/release-proof.json`, `tournament-execution-proof.json` and `ci-runtime-note.json`.

The third Safari assessment/Event Day job used **1660/1800 seconds**, leaving **140 seconds**. Reassess the Event Day group allocation before adding further browser coverage; preserve every case, assertion, worker, retry and deadline. The passing run is retained without another build.

### Court operations coverage and source planning

The combined court-rescheduling and reviewed queue-return source candidate selected **358 tournament executions**: 179 per engine, retaining all 346 cases from the rescheduling candidate and all 334 shipped court-view executions. The Safari Event Day groups remain complete and disjoint at **24 entry, 24 court and 53 result/attention** cases; draw coverage remains 78 per engine. The queue-return addition contributes six journeys per engine for called/on-court rescheduling, cross-division review/cancel, stale status and lost replies before/after commit. The earlier six rescheduling journeys per engine remain selected.

Both batches use the existing results lane. Its last shipped whole-job runtime was 908 seconds; allowing the full 45-second deadline for each of the twelve new journeys plus 60 seconds of variation estimates **1508/1800 seconds**. This is a planning allowance, not an observed candidate runtime. All workers, retries, assertions, per-case deadlines, job caps and twenty release gates remain unchanged. Those source-planning checks preceded the passing full gates and signed build 385 recorded above. The complete gates and package checks remain required for future releases. Current evidence: `output/tournament-queue-20261209/selection-proof.json` and `case-listings.json`; the prior rescheduling allocation remains in `output/tournament-reschedule-20261209/`.

Inspect actual captures at 320px with enlarged text and 390px with normal text. Check full player/partner names, aligned controls, at least 44px touch targets, useful information density and clear primary actions. Include loading, empty, error, stale and closed states, along with return focus and unfinished work. A passing DOM assertion alone does not establish a premium visual result. Visual changes must preserve permissions, review steps and truthful distinctions between missing information and confirmed status.

## Required Checks

- GitHub CI: `Verify` and `TIQ Schema Audit`.
- Vercel preview deployment: completed successfully when hosted review is needed.
- Manual smoke for major UI changes:
  - Logged-out desktop.
  - Logged-out iPhone.
  - Logged-in member header and portal navigation.
  - Tablet or narrow web around the compact-header breakpoint.

### Verify job runtime

Verify has a 20-minute job limit. Candidate run `47130612524` completed lint, full TypeScript and all 6,842 tests in 1,147 files, then reached the previous 15-minute limit as Next.js began generating 390 static pages. Unit execution took 414.58 seconds; lint and standalone TypeScript took about 259 seconds, and the production build had already spent about 162 seconds compiling and checking types. The equivalent local production build completed successfully. Allow roughly 16–17 minutes for the full cold-cache job and its remaining ownership, permissions and packaging checks, with a 20-minute cap for variation.

The limit change preserves the same commands, test selection, per-test deadlines, runner, permissions, retries and other job definitions. It adds no routine work or infrastructure traffic. The worst-case allowance increases by five runner-minutes for this one job; successful runs still stop when their existing checks finish. Run one new verification candidate for the workflow change rather than repeating the already cancelled job under the known 15-minute limit.

## Native iPhone browser checks

### Safari allocation after TestFlight 395

Build 395's passing run `49047313995` left **1 second** on `Native Coach assessments (WebKit 1/3)` (1499/1500 seconds) and **32 seconds** on `Native Coach experience` (1468/1500 seconds). The tournament job used 566/1200 seconds, and Match Day used 859/1200 seconds.

Move the eight Safari entry desk/decision/change journeys to the existing tournament job, retaining the other sixteen entry journeys in the first assessment lane. Move the six Safari confirmation journeys to the existing Match Day job. Build 395's individual test timings total 222.8 seconds for the moved entry reviews and 127.1 seconds for confirmations. Allowing fifteen seconds for the additional invocation in each receiving job and sixty seconds of variation gives planning totals of about 864/1200 seconds for tournaments, 1336/1500 for the first Safari assessment lane, 1061/1200 for Match Day, and 1401/1500 for Coach experience. These are planning allowances from one observed run, not controlled benchmarks or guaranteed durations.

Retain all 396 tournament executions in complete, disjoint groups, all twenty gates, runners, browser installs, workers, retries, assertions, job limits, and diagnostic retention. Before treating the new allocation as verified, compare the full selected test identities and collect completed logs and actual whole-job runtimes from one candidate CI run. This workflow-only change needs no app upload, API deployment, or database migration. Evidence: `output/ci-balance-20261212/` and `output/player-polish-testflight-395-20261212/ci-runtime-note.json`.

The allocation passed all **20 gates** on [run 49051181873](https://github.com/TNM91/tennis-data/actions/runs/49051181873), source `2a96b29d613990b883683d88533b04b7c6fbe131`, with **7,129 tests in 1,181 files** and all **396 tournament cases** verified in the successful job set. The first Safari assessment lane used 1052/1500 seconds; Coach experience used 1320/1500; tournaments used 896/1200; Match Day used 915/1200. Their observed margins were 448, 180, 304, and 285 seconds. These observations are not a controlled performance benchmark.

Two unchanged Safari journeys reached their existing 25-second test limit on the first attempt. Both passed locally under that same limit and then passed on one targeted rerun of their two failed jobs; the other eighteen successful jobs were retained. No assertions, workers, configured retries, or deadlines changed. The coverage count above describes the latest successful execution of each job, excluding the earlier failed-attempt executions. All seventeen app files remained byte-identical to TestFlight 395, so no app or backend release was performed.

### TestFlight 384: court view delivery

The exact candidate passed all **20 native gates** on [run 48449884829](https://github.com/TNM91/tennis-data/actions/runs/48449884829) (attempt 1), including **7,064 tests in 1,176 files**, full lint/typechecking and the production build. Completed tournament logs match the **334** selected executions and the Safari groups of **24 entry**, **24 court** and **41 result/attention** cases. The three Safari assessment/Event Day jobs took **1031/1500 seconds**, **1028/1500 seconds**, **908/1800 seconds**, with the same cases, assertions, workers, retries and limits. These are candidate observations, not controlled benchmarks or guarantees.

No new API or Vercel deployment was required; the unchanged verified production dependency was confirmed and reused. TestFlight **384** is assigned to T1 with beta notes saved. The signed seventeen-file App Store payload matches the tested reference. Apple's selected build remains **379**, with no review or metadata edits. Evidence: `output/tournament-courts-testflight-20261209/release-proof.json`, `tournament-execution-proof.json` and `ci-runtime-note.json`.

### Court view coverage and source planning

The complete tournament listing retains all **316** previous executions and adds eighteen for Court view, for **334** total: **78 draw** and **89 Event Day** cases per engine. The three Safari Event Day groups are **24 entry**, **24 court** and **41 result/attention** cases. Retention and partition checks prove the selected sets complete and disjoint. The nine new journeys per engine use the existing result/attention lane, with all twenty gates, workers, retries, assertions and deadlines retained.

TestFlight 383's results lane took **952/1800 seconds**. Budgeting the full 45-second allowance for each of nine new journeys plus sixty seconds of variation estimates **1417/1800 seconds**. This is a conservative planning allowance, not a hosted measurement or guarantee. Record the complete hosted gates and actual runtimes before signing the next beta. This native-only candidate requires no new API deployment or database migration. Evidence: `output/tournament-courts-20261209/selection-proof.json` and its retained case listings.

### TestFlight 383: Tournament entry readiness delivery

The exact source passed all **20 native gates** on [run 48434657680](https://github.com/TNM91/tennis-data/actions/runs/48434657680) (attempt 1), including **7,055 tests in 1,175 files**, full lint/typechecking and the production build. The three Safari assessment/Event Day lanes took **1124/1500 seconds**, **983/1500 seconds**, **952/1800 seconds**, with all existing cases, assertions, workers, retries and limits retained. These are observed candidate runtimes, not controlled comparisons or guarantees. Runtime evidence: `output/tournament-entry-readiness-testflight-20261209/ci-runtime-note.json`.

The API-only [PR 1896](https://github.com/TNM91/tennis-data/pull/1896) passed six gates and merged as `9b63cf0234aeb7f5ae5031e657e9fd7d5e949024` for one automatic Git production deployment. No manual, preview or staging deployment was added. The bounded private signed-in API smoke and five-minute error/fatal log check passed. TestFlight **383** is assigned to T1, and its signed seventeen-file App Store payload matches the tested reference. Apple's selected build remains **379**, with no review or metadata edits. No migration was required. Delivery evidence: `output/tournament-entry-readiness-testflight-20261209/release-proof.json`.

### Tournament entry readiness — source candidate

The complete listing retains all **302** prior tournament executions and adds fourteen, for **316** total: 78 draw and 80 Event Day cases per engine. The three Safari Event Day groups are **24 entry**, **24 court** and **32 result/attention** cases. Selection checks prove both partitions complete and disjoint. All seven new Safari journeys use the existing results/attention lane, preserving the first two assessment jobs' limited headroom, all twenty gates, workers, retries and deadlines.

The previous results lane took 752 seconds. Adding the full budgets for two 45-second and five 25-second journeys, plus sixty seconds of variation, estimates **1027/1800 seconds**. This is a planning allowance, not a hosted measurement or guarantee; all hosted gates and actual timings remain required before signing. The final fourteen local phone checks passed without retries or skips after compact-layout and synthetic-fixture corrections. Two earlier Safari deadlines during overlapping local verification are retained. Source verification includes 7,055 unit tests, source-wide typechecking, lint, the explicit iOS App Store bundle and an optimized production build with typechecking. No CI workflow, cloud deployment or store submission was triggered for this source batch. Evidence: `output/tournament-entry-readiness-20261209/selection-proof.json` and `verification-proof.json`.

### TestFlight 382: league entry readiness delivery

The candidate passed all **20 native gates** on [run 48409367662](https://github.com/TNM91/tennis-data/actions/runs/48409367662), including full lint/typechecking, **7,047 unit tests in 1,174 files**, the production build and the complete phone suites. Attempt one retained eighteen successful gates. Chromium assessments passed 205 cases and the final saved-assessment assertion before an element detached during screenshot capture. The exact unchanged journey then passed three local diagnostic runs. Verify passed all unit tests and compilation but hit its unchanged twenty-minute job cap during the build's second TypeScript phase; timings across lint, standalone typechecking, units and compilation were slower than the preceding candidate. Only these two unsuccessful jobs were rerun on unchanged source. Both passed, with Verify completing in **692/1200 seconds**. No assertion, case, worker, retry cap, job count or deadline was weakened. Earlier logs and proofs remain preserved.

The accepted Safari assessment/Event Day jobs took **1462/1500**, **1412/1500** and **752/1800 seconds**. The first two leave only **38** and **88 seconds**; reassess their allocation/setup before expanding them. These are observed candidate runtimes, not controlled comparisons or guarantees. Runtime evidence is in `output/league-entry-readiness-testflight-20261209/ci-runtime-note.json`.

The API-only [PR 1895](https://github.com/TNM91/tennis-data/pull/1895) passed six exact-source gates and merged as `3734d7cbeb54b83ab6db37601a75a38f8312eb0d`. The existing automatic Git production deployment was reused, with no manual/preview/staging deployment. Seven bounded live reads verified owner counts, current review agreement, legacy compatibility, malformed requests and access boundaries. The five-minute error/fatal log window contained no matching records. No migration was required. TestFlight **382** is assigned to T1, and its signed seventeen-file App Store payload matches the tested reference. Apple's selected public build remains **379**, with no review or metadata edits. Evidence: `output/league-entry-readiness-testflight-20261209/release-proof.json`.

### TestFlight 381: Safari Event Day balance

Build 380's combined Safari assessment 3/3 and Event Day lane passed in 1769 seconds under its unchanged 1800-second cap, leaving 31 seconds. The current source assigns complementary Event Day groups to the three existing WebKit assessment jobs: **entries** (24 cases), **courts** (24) and **results/Needs attention** (25). Chromium retains all 73 Event Day cases in Match Day readiness. Draw keeps its 78 cases per engine. The complete tournament selection is **302 executions**, retaining all 286 previous cases and adding 16 for Needs attention. Selection/parsed-workflow checks confirm no omissions or duplicates, no existing assertion edits, and the same twenty release gates, assessment shards, runners, browser installs, worker counts, retries, per-test budgets, job caps and artifact retention.

Only the three group fields and the existing Safari step's condition/group environment change. This adds two test processes and their local fixture compilation/upload work, without another runner or production request. An initial equal-shard allocation failed the planning budget because it clustered the eight new journeys in the first shard; its listings are retained. The semantic groups use build 380's measured per-case durations: 526 seconds for entry flows, 405.4 for court flows and 298.8 for result flows. Add each job's original non-Event-Day baseline (723/704/536 seconds), the full 45-second budget for each new case, thirty seconds for extra process/artifact work and sixty seconds for variation. Estimated totals are **1339/1500**, **1200/1500** and **1285/1800 seconds**. These are planning allowances, not measured hosted improvements or guarantees. One complete hosted candidate must verify the complete gates and record actual timings before signing the next release. Evidence: `output/tournament-needs-attention-20261209/allocation-proof.json` and the group listings. This candidate does not upload a binary or alter the public review.

The complete candidate passed all **20 gates** on [run 48375265882](https://github.com/TNM91/tennis-data/actions/runs/48375265882), on its first attempt. Execution logs match the selected Safari groups exactly: **24 entry**, **24 court** and **25 result/attention** cases, with no omissions or duplicates. The original assessment shards also passed. Observed whole-job times were **1055/1500**, **1150/1500** and **688/1800 seconds**, leaving **445**, **350** and **1112 seconds** respectively. These are candidate observations, not controlled benchmarks or guarantees. All 302 tournament cases were selected, and 7,028 unit tests, full lint/typechecking and the production build passed. The same verified native source shipped as **TestFlight 381**, with T1 assigned and Apple’s selected public build held on **379**. Delivery evidence: `output/tournament-attention-testflight-20261209/release-proof.json`; selection and execution evidence: `output/tournament-needs-attention-20261209/verification-proof.json` and `safari-execution-proof.json`.

### Competition overview release — TestFlight 380, December 9

The all-division overview, league priorities and player court-status candidate retains the existing twenty release gates and all prior browser selections. Discovery lists **286 tournament cases**: 65 Event Day and 78 draw cases per engine. Navigation lists **972 cases per engine**. The four new Event Day journeys, one new player-status journey and two new league-priority journeys per engine use existing jobs, workers, retries and deadlines. Selection evidence is `output/competition-overview-selection-proof.json`; listing proves selection, not hosted execution.

Using Android 16's observed times and the added journey budgets plus sixty seconds of variation estimates **751/1200 seconds** for Match Day, **1363/1800** for assessment plus Safari Event Day, and **925/1200** for tournament draw. Applying both new 45-second navigation journeys and the same allowance to the previous slowest navigation job estimates **1521/1500 seconds**. These are conservative planning totals, not observed runtimes or proof that the new shard assignment exceeds its limit. Reassess the actual retained/new case allocation before dispatching a signed beta candidate; preserve coverage, assertions and limits. The separate 192-case league job is unchanged and still needs its earlier setup/headroom review before expansion. These estimates were recorded before hosted verification; the completed release is recorded below.

The candidate shipped as **TestFlight 380** after all **20 gates** passed on [run 48343470664](https://github.com/TNM91/tennis-data/actions/runs/48343470664). The actual selection reassessment retained the previous busiest navigation shard unchanged; the two new league-priority journeys went to Safari 4/8. All **972 navigation cases per engine** and **286 tournament cases** remain selected across the existing jobs. The slowest Safari navigation job took **1096/1500 seconds** (404 seconds remaining); the new-journey lane took **907/1500**. League checks took **848/1200**, draw **791/1200**, and Match Day after its setup-only retry **627/1200**. The first attempt's Ubuntu dependency HTTP 404 is retained. No functional test failure, case removal, assertion weakening or deadline change was required.

The combined Safari assessment 3/3 and Event Day job took **1769/1800 seconds**, leaving only **31 seconds**. Its original 39 assessment cases and all 65 Event Day Safari cases passed, but this is tighter than the planning estimate. Reassess that lane's allocation/setup before expanding coverage, preserving all cases, assertions, workers, retries and limits. These are observed candidate times, not controlled benchmarks or guarantees. The API-only [PR 1893](https://github.com/TNM91/tennis-data/pull/1893) passed all six production gates and deployed once through `master`; the bounded signed-in API smoke and short error-log check passed. The signed App Store-eligible package matches the explicit iOS reference, T1 is assigned, and Apple's selected build remains **379**. Evidence: `output/competition-testflight-20261209/release-proof.json`, `navigation-allocation-proof.json` and `ci-runtime-note.json`.

### Practice navigation balance

Android Event Day candidate `47c2c40f` passed nineteen release gates. Its third general Safari shard reached the unchanged 25-minute cap twice, after 128/132 and 130/132 passing cases, with no assertion failures. The first run spent roughly six minutes in nineteen practice-completion/share journeys; the existing practice lane finished in 10m27s. Those nineteen cases now use the existing practice tag and lane. Keep the same eight Safari lanes, one worker per lane, all test cases and individual deadlines, the 25-minute navigation cap, and unfiltered Chromium coverage. This adds no job, runner tier, deployment or production traffic. Verify the discovered all/general/practice sets before the next complete candidate run; listing proves selection, while the release run proves execution.

The balanced candidate `20662864c` passed all twenty gates on [run 48231326029](https://github.com/TNM91/tennis-data/actions/runs/48231326029) and shipped as **Android 15** to the existing T1 list with both testers. Listing retained all 970 Safari navigation cases, with the general/practice groups disjoint and complete. The previously interrupted general Safari lane passed in **15m24s**; the practice lane was the slowest Safari navigation job at **20m21s**, leaving **279 seconds** under its unchanged 25-minute cap. Tournament draw checks took **18m41s**, leaving **79 seconds** under their existing 20-minute cap; reassess that workload before adding substantial draw-browser coverage. These are observed candidate timings, not controlled benchmarks. The signed package passed strict signature and payload checks, and Google Play installation plus completed and active private Event Day acceptance passed on the emulator. Both public store submissions were left unchanged. Evidence: `output/android-event-day-20261208/navigation-runtime-proof.json` and `output/android-active-event-day-20261208/acceptance-proof.json`.

### Android 16 release verification

Corrected source `88a769bd3c224483d76a74a1b50ed50c0b82753c` passed all **20 gates** on [run 48316840380](https://github.com/TNM91/tennis-data/actions/runs/48316840380) and shipped to the existing **T1** list with both testers selected. Verify passed lint, TypeScript, **7,006 tests in 1,169 files** and the production build. Native compilation, lint, billing tests, strict signing and payload/source comparisons passed. Google Play installed version code 16 on the existing emulator; the private tournament call/start/return reviews and explicit purchase restore passed. Google production build 13 and Apple's selected build 379 were unchanged. No backend deployment, migration, credential or paid service was needed.

Observed job times were **977/1800 seconds** for Captain weekly continuity, **840/1200** for tournament draw, **1163/1800** for assessment 3/3 plus Safari Event Day, **1176/1200** for league browser checks and **1371/1500** for the slowest navigation Safari lane. These are candidate observations, not controlled comparisons or runtime guarantees. The league job spent 4m05s downloading 139 MB of browser dependencies and 13.7 minutes executing its 192 browser checks. Reassess league setup/allocation before adding coverage: only **24 seconds** remained. The slowest navigation lane retained **129 seconds**. Preserve coverage, assertions, test deadlines, retries and release gates when addressing capacity. Evidence: `output/android-organizer-beta-20261209/release-proof.json` and `ci-runtime-note.json`.

### Android 16 Google checkout recovery coverage

The first combined Android 16 candidate, `ed9ed5e44`, exposed a clean-runner fixture dependency in [run 48314286816](https://github.com/TNM91/tennis-data/actions/runs/48314286816): the checkout step generated website templates, while the test attempted to read native bundle styles that a later step had not built yet. The remaining jobs were canceled after that actionable failure. Checkout fixtures now compose the same scoped production style sources, generated website CSS and their own esbuild CSS without reading `mobile/bundled`. All eighteen checks passed locally with that directory temporarily held outside the app and then restored. Test selection, assertions, retry settings and job controls are unchanged. The corrected candidate passed all twenty gates before signing, as recorded above; the interrupted candidate is not a release pass. Evidence: `output/android-organizer-beta-20261209/ci-attempt1-proof.json` and `clean-checkout-results.json`.

The existing Captain weekly continuity job already requests Google event-workspace checks in both mobile engines, but the base Safari project filter omitted that file. Adding that single filename retains its five original Chromium cases and selects the same five Safari cases. Four existing purchase journeys per engine cover truthful confirmation/restore messages and missing-workspace recovery. Four additional cases per engine now exercise the full league/tournament setup handoffs. All **18 focused checks** passed locally without retries or skips, using the bundled production styles. The original ten cases remain selected exactly once; no job, worker, runner, browser installation, retry setting or deadline changes.

Android 15's complete twenty-gate run measured **746 seconds** for Captain weekly continuity under its unchanged **1800-second** cap. Budgeting seventeen full 30-second cases (four changed original Chromium, four new Chromium and nine newly selected Safari cases), plus sixty seconds for variation, gives a conservative combined **1316/1800-second** planning total. This supersedes the earlier 1076-second estimate, double-counts the original changed Chromium cases and is not an observed hosted runtime or guarantee. Run all twenty release gates before the next signed candidate and record actual durations. This source preparation dispatches no cloud run or deployment. Evidence: `output/organizer-checkout-handoff-20261209/selection-proof.json`; the earlier ten-case allocation remains in `output/google-event-copy-20261209/selection-proof.json`.

### Android 16 court-confirmation coverage

The court-review batch adds three Event Day cases per engine and preserves all prior cases, for **61 Chromium and 61 Safari cases**. The six new checks and 116 existing phone regressions passed locally with the production styles, unchanged retries and original per-test budgets. The three new multi-step checks have 45-second journey budgets with five-second interaction limits. Test discovery assigns them to the existing Event Day groups; the draw group, twenty release gates, runners, workers and job caps are unchanged.

Using Android 15's observed job times, three full 45-second new-case budgets and sixty seconds for variation gives planning totals of **877/1200 seconds** for Match Day/Chromium and **1337/1800 seconds** for assessment 3/3 with Event Day/Safari. These are conservative planning allowances, not observed hosted runtimes or guarantees for the changed candidate. Complete the normal release workflow once before signing the next beta and record actual durations. Source-only preparation starts no cloud build or deployment. Evidence: `output/tournament-court-confirmations-20261208/selection-proof.json`.

Captain tools, league competition browsing, Match Day readiness and tournaments run in four independent browser jobs. Each keeps both phone engines and the same CI worker settings. League, readiness and tournament jobs build their own local app bundle before reading its styles. Their synthetic fixtures intercept external services; the split adds no production test traffic.

The Match Day readiness job also runs the schedule-confirmation link and connected captain/player API/SQL suites. Both reuse its browser install, synthetic identities and blocked external requests. Those two suites add no further runner setup, production requests or recurring work. They originally ran with league browsing: its earlier 11m44s runtime left room for the additional 30 link cases and 12 connected cases. Keep the existing 20-minute job caps and inspect each complete candidate's measured runtime. Synthetic screenshots retain the existing three-day retention and image patterns; the original competition image artifact stays intact.

The first complete candidate, [run 47483442373](https://github.com/TNM91/tennis-data/actions/runs/47483442373), passed all 18 gates. Its league job completed in **13m22s**; the two added steps took **31s** and **32s**, within the existing 20-minute cap. TestFlight 369's release proof records these measured timings alongside its signed-package checks.

The earlier combined captain job reached its 30-minute limit during the tournament stage after the other nine CI jobs had passed. Splitting the work adds two runner/browser setup sequences and two small local bundle builds, while preserving every test and avoiding a full captain-lane retry. Expected elapsed time is set by the longest lane; total browser test execution stays the same, with modest setup overhead. Measure hosted timings before claiming a speedup. Captain keeps its 30-minute cap; the isolated league and tournament jobs are capped at 20 minutes each. Existing UI images retain their three-day retention, and captain-workspace screenshots are retained with them.

`Verify`, `TIQ Schema Audit`, the remaining native browser matrix and the signed iOS workflow keep their existing definitions. An internal TestFlight release still needs its full verification, a verified signed package and assignment to the established internal group. A CI-only change does not require a new iPhone upload or an App Store review change.

TestFlight 370's expanded Match Day batch passed all 18 release gates on [run 47546531704](https://github.com/TNM91/tennis-data/actions/runs/47546531704). The league job took **19m32s**, leaving **28 seconds** under its unchanged 20-minute cap. Split or redistribute the league workload before adding another substantial browser batch; do not rely on that narrow margin. One tournament-job rerun was needed after two Safari scenarios exceeded their existing per-test deadlines. Both focused engine checks and the job rerun passed with unchanged source, limits and in-test retry settings. The other 17 passed gates were preserved. Evidence: `output/mobile-testing-release-370-20261205/ci-runtime-proof.json`.

For signed-package comparisons, use the same root and `mobile/` dependency layout as the signing workflow, which installs both lockfiles. Build 370's isolated worktree initially lacked `mobile/node_modules`, causing different JavaScript module deduplication despite identical source and locked versions. Rebuilding with both existing dependency directories reproduced the signed JavaScript byte for byte; 22 targeted Chromium/WebKit checks passed in that layout. The original 122-flow evidence and isolated bundle hash were preserved separately. Evidence: `output/mobile-testing-release-370-20261205/bundle-layout-verification.json`.

### Match Day readiness release checks

Competition browsing stays in `Native league browser suites`; the complete readiness file, schedule links and connected API/SQL flows now run in `Native Match Day readiness`. Listing the old combined command and both new commands confirms the same **356** cases exactly once: **192** discovery, **122** readiness, **30** schedule-link and **12** connected SQL cases. Both engines, per-test deadlines, retries, runners, 20-minute job caps and artifact steps remain unchanged. Workflow comparison also confirms every other CI job, trigger and concurrency setting is unchanged.

The prior combined job spent 986 seconds in discovery/readiness tests and 71 seconds in the two confirmation suites. One additional runner repeats checkout, Node/npm setup, browser installation and a native bundle—about **107 seconds** at the measured setup cost, plus a small extra test-process startup. Test execution remains the same; neither a new production request nor paid service is added. Measure hosted runtime with the next complete release candidate before claiming a speedup. The expanded workflow has **19 release gates**; historical builds with 18 gates keep their original evidence.

Local lane guards, packaging/source guards, the conservative website-build guard, focused lint and the full project typecheck verify the configuration change. Playwright listing proves selection, not execution; app checks still need the full release run before the next beta upload. Evidence: `output/match-readiness-ci-split-20261205/verification-proof.json`. No new cloud run, website deployment, native upload or App Store review change is needed for this local CI preparation.

The first complete split candidate, [run 47559366057](https://github.com/TNM91/tennis-data/actions/runs/47559366057), passed all **19 release gates** and shipped in TestFlight **371**. League browsing completed in **10m21s** and Match Day readiness, links and connected SQL in **7m44s**, each under its unchanged 20-minute cap. The previous combined job took 19m32s. These are observed runtimes from different candidates, not a controlled benchmark; the split preserves all test selection and limits with the additional setup described above. Evidence: `output/mobile-testing-release-371-20261205/release-proof.json`.

The consolidated captain/player update shipped in **TestFlight 372** after all 19 gates passed on [run 47589682130](https://github.com/TNM91/tennis-data/actions/runs/47589682130). League browsing took **12m19s**, and Match Day readiness with links and connected SQL took **7m11s**, under their unchanged 20-minute caps. The package matches the tested native bundle and is assigned to T1. This was a native release with no API migration or website deployment. Evidence: `output/mobile-testing-release-372-20261205/release-proof.json`.

## Safari navigation release checks

TestFlight 372's candidate includes **909 WebKit navigation cases**. Its first run completed 128 of 130 scenarios in one lane without an assertion failure before the existing 25-minute job limit stopped it. Both unfinished scenarios passed locally; only that job was rerun, preserving the other 18 passed gates. The retry passed all 130 cases, but its job took **24m16s**, leaving **44 seconds** under the cap. The source, worker count, assertions, per-test deadlines and retry settings stayed unchanged. Evidence: `output/mobile-testing-release-372-20261205/navigation-capacity-note.json`, `ci-targeted-retry.json` and `ci-proof.json`.

The first eight-group configuration runs all Chromium cases in one job and all WebKit cases across **eight** jobs, with one worker per WebKit job and the existing 25-minute job cap. Per-test deadlines, browser assertions, test selection and artifact retention stay unchanged. The expanded workflow has **20 release gates**; historical release evidence keeps its original gate count.

Local Playwright listing confirms the same **909 unique cases** in both the previous seven-job selection and the new eight-job selection: **114** cases in each of groups 1–7 and **111** in group 8, with no omissions or duplicates. Parsed workflow comparison confirms all other jobs, steps, triggers, concurrency and artifacts are unchanged. Six lane guards, ten packaging/browser-source guards, two conservative website-build guards, focused lint and the full-project typecheck pass. Listing verifies selection, not browser execution or hosted runtime. Evidence: `output/navigation-ci-capacity-20261205/verification-proof.json`.

The eight-job split adds one runner/browser setup sequence and one small native bundle build, about **62 additional runner-seconds** at the first build 372 lane's measured setup cost, plus test-process startup. Total selected browser work stays the same; no production traffic or recurring service is added. Measure hosted timing on the next complete release candidate before claiming a speedup. Do not dispatch a cloud run or upload a new iPhone binary solely for this local CI preparation. Before the next release, inspect existing candidate runs and use one complete verification run with all 20 gates. The current TestFlight build and public Apple review stay unchanged.

The first complete eight-group candidate shipped as **TestFlight 373** after all **20 release gates** passed on [run 47609525163](https://github.com/TNM91/tennis-data/actions/runs/47609525163). Its 928 WebKit navigation cases were selected exactly once, 116 per group, with all Chromium cases retained. The slowest Safari job took **24m14s**; the 25-minute job cap, one-worker Safari limit, assertions and per-test settings were unchanged. These are observed timings for this candidate, not a controlled speed comparison with build 372. The signed package matches the tested native bundle, T1 has access, and the public App Store selection stayed on 363. Evidence: `output/mobile-testing-release-373-20261205/release-proof.json` and `navigation-selection.json`.

The slowest group still left only **46 seconds** under the cap. Rebalance the slow coaching/practice fixture groups before another substantial navigation-test batch; equal case counts do not mean equal runtimes. Preserve coverage and test limits. Evidence: `output/mobile-testing-release-373-20261205/navigation-runtime-note.json`.

### Balanced coach/practice allocation (TestFlight 374)

Keep the same eight Safari job names and **20 release gates**, but assign the 51 cases in `mobile-assignment-practice-completion-cases.ts` and `mobile-coach-round-check-in-cases.ts` to the eighth job using `@navigation-coach-practice`. Divide the remaining 884 cases among jobs 1–7 with Playwright shards `1/7` through `7/7`: 127 cases in each of jobs 1–6 and 122 in job 7. Job 8 uses the tagged group with shard `1/1`. The `WebKit N/8` check names identify the eight lanes, not the general group's shard denominator. Chromium and an unset local group retain all cases. An unknown or blank `PLAYWRIGHT_NAVIGATION_GROUP` fails configuration instead of silently changing selection.

Before/after Playwright listings confirm all **935 unique cases** remain selected once per engine, with no missing, duplicate or extra cases. Browser assertions, hooks, network isolation, the existing skip definition, deadlines and retries are unchanged. One captain check now waits for the published lineup to reappear after Reload match before taking its request-count baseline; otherwise an unfinished reload could look like a request from the detached control. Parsed workflow comparison also preserves all other jobs, steps, triggers, concurrency, artifact retention, worker limits and the 25-minute cap. This adds no runner or setup job.

Using build 373's 928 case timings, 45 seconds for each of seven newer cases and the largest observed setup/reporting overhead (111 seconds per lane), the busiest lane is estimated at **19m26s**, compared with **24m47s** for the previous allocation on the same current selection. These are allocation estimates, not measured hosted improvements. Run the complete 20-gate candidate before signing the next native release and record the observed lane timings. This preparation does not upload a new binary or change the public App Store selection. Evidence: `output/navigation-workload-balance-20261205/allocation-proof.json` and `new-selection.json`.

All 51 tagged scenarios passed in both phone engines (**102 checks**), plus **20** captain/readiness checks using the general group. Nine group/matrix guards, ten packaging/browser-source guards, two conservative website-build guards, full-project typechecking and focused lint passed. The first general check exposed the reload-baseline race described above; its original failure and passing final run are retained separately. The existing production bundle is unchanged. These local checks verify the grouping and affected handoffs; they do not replace the complete hosted release candidate. Evidence: `output/navigation-workload-balance-20261205/verification-proof.json`.

The balanced candidate shipped as **TestFlight 374** after all **20 release gates** passed on [run 47617110746](https://github.com/TNM91/tennis-data/actions/runs/47617110746). All 935 Safari cases remain assigned exactly once across the same eight jobs, including the isolated 51-case coaching/practice group; Chromium retains the complete selection. The slowest Safari job completed in **19m43s**, leaving **317 seconds** under the unchanged 25-minute cap. These are observed candidate timings, not a controlled benchmark against build 373 or the earlier estimate. Full verification passed 6,929 unit tests in 1,161 files and the production build. The signed package matches tested source, T1 is assigned, and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-374-20261206/release-proof.json`, `navigation-selection.json` and `navigation-runtime-note.json`.

The league/tournament candidate shipped as **TestFlight 375** after all **20 release gates** passed on [run 47664886743](https://github.com/TNM91/tennis-data/actions/runs/47664886743). All 940 Safari navigation cases are selected once across the same eight jobs: 939 passed, with the existing Training Inbox skip preserved; Chromium retains the complete selection. The slowest Safari job completed in **23m09s**, leaving **111 seconds** under the unchanged 25-minute cap. The complete tournament job passed all 170 cases in **15m19s**, under its unchanged 20-minute cap. These are measured candidate runtimes, not a controlled benchmark or a guarantee based on the earlier 904-second estimate. Full verification passed 6,929 unit tests in 1,161 files and the production build. The signed package matches tested source, T1 is assigned, and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-375-20261206/release-proof.json`, `navigation-execution.json`, `navigation-runtime-note.json` and `tournament-runtime-note.json`.

The slowest build 375 Safari lane leaves **111 seconds** under the cap. Reassess the measured allocation before another substantial navigation-test batch; preserve selection, assertions and test limits rather than relying on that margin or the earlier build 374 timings.

For historical context, the earlier five-group run on `fad8653c` reached the 25-minute cap after 156 of 162 cases passed in one group. Its seven-group replacement preserved the then-current 810 unique Safari cases (116 each in groups 1–6 and 114 in group 7). That earlier run, annotations, logs and matrix evidence remain in `output/release-readiness-20261130/` in the app worktree.

## Tournament draw and Event day allocation (TestFlight 376)

Tournament browser checks now use complementary **draw** and **event-day** groups from `tests/playwright.native-tournaments.config.ts`. The tournament job retains discovery, entries, draws, scheduling and player-event checks. The existing Match Day readiness job runs check-in, court queues, scheduling handoffs and on-court result entry after its unchanged readiness, link and isolated-SQL checks. Both groups retain Chromium and WebKit, their original isolated origin, per-test deadlines, retry settings and one CI worker. The unset local group runs all tournament cases; unknown or blank groups fail configuration.

The same **20 release gates**, job names, runners, browser installations and 20-minute job caps remain. This reuses the readiness runner’s existing native bundle and browser install. It adds one Playwright process and one fixture-bundle setup, while selecting the same current tournament tests exactly once per engine. Event day screenshots use the existing readiness artifact with the same three-day retention; original tournament screenshot patterns stay intact. Synthetic fixtures continue to block external services, with no new production traffic or paid service.

Local selection listings, parsed-workflow comparison and lane/group guards must verify coverage and unchanged controls before the next full release candidate. Record the new jobs’ measured hosted timings after all 20 gates pass; planning estimates do not establish a speedup or guarantee headroom. This allocation does not dispatch a cloud run, upload a new binary or edit the public App Store submission. Evidence: `output/tournament-event-day-results-20261206/verification-proof.json` and `ci-allocation-proof.json`.

The current local listing contains **230 cases**, 115 per engine. The draw group selects **152** and Event day selects **78**, with no omissions or duplicates. Parsed YAML comparison confirms only the two declared test-step changes and the added Event day screenshot path; all other controls remain unchanged. Using build 375's measured 919-second tournament job, 835.394 seconds of test time and 514-second readiness job, scaling by case count estimates **1,214 seconds** without redistribution, **831 seconds** for draw and **906 seconds** for readiness plus Event day. The last estimate includes an unmeasured eight-second allowance for the additional process/setup. Case complexity and runner variation are not modeled. The next complete hosted candidate must establish actual runtime under both unchanged 1,200-second caps before signing.

The first complete candidate using this allocation shipped as **TestFlight 376** after all **20 gates** passed on [run 47692741140](https://github.com/TNM91/tennis-data/actions/runs/47692741140). All **230 tournament cases** passed exactly once across both engines: **152 draw** and **78 Event day**. The draw job took **12m40s**; readiness including Event day, its original readiness suite, links and connected SQL took **18m20s**, under their unchanged 20-minute caps. These are measured candidate runtimes, not controlled comparisons with build 375 or guarantees based on the estimates. Navigation retains all 940 Safari cases (939 passed and the existing Training Inbox skip); its slowest lane took **18m13s**, leaving **407 seconds** under the unchanged 25-minute cap. The signed package matches source, T1 has access, and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-376-20261206/release-proof.json`, `tournament-runtime-note.json` and `navigation-runtime-note.json` in that release directory.

The readiness job now leaves **100 seconds** under its cap. Reassess the measured allocation before another substantial readiness or Event day test batch. Preserve coverage, assertions and test limits; the draw job's 440-second margin does not transfer automatically to readiness.

## League score-review release (TestFlight 377)

The combined league review candidate shipped in **TestFlight 377** after all **20 gates** passed on [run 47707340733](https://github.com/TNM91/tennis-data/actions/runs/47707340733). All 958 Safari navigation cases are selected exactly once across the same eight jobs: **957 passed** and the existing Training Inbox skip remains. Chromium retains the complete selection. The slowest Safari lane took **18m04s**, leaving **416 seconds** under its unchanged 25-minute cap. These are observed candidate timings, not a controlled comparison or a guarantee based on the earlier 1,323-second planning estimate.

All 230 tournament checks passed across the existing draw and Event day groups. Match Day readiness including Event day, links and connected SQL took **15m40s**, leaving **260 seconds** under its unchanged 20-minute cap. Reassess measured allocation before another substantial browser-test batch; preserve coverage, assertions and limits. CI configuration, worker counts and release gates were unchanged by this app release. An earlier candidate hit the same Safari chat-invitation timeout twice despite six isolated diagnostics passing. The test now waits for the handled cancel event before releasing the pending join and adds assertions that Close remains disabled and the join remains pending. All original assertions and limits remain, and the earlier failures are retained in the release evidence. The current candidate's Match Day job reached its global 20-minute limit on its first attempt; only that job was rerun with every original suite and limit retained. Its partial synthetic fixture artifact remains in GitHub and has a digest-verified local archive. The signed internal package matches source, T1 has access and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-377-20261206/release-proof.json`, `navigation-runtime-note.json` and `tournament-runtime-note.json` in that release directory.

## Verified in TestFlight 378: league scorecard tally checks

The queued tally batch retains all 958 navigation cases per engine and adds two phone-layout/outcome cases, for **960 Chromium and 960 Safari cases**. Listing verifies the same eight Safari lanes select each case once; Chromium remains complete. There are still 20 release gates with unchanged workers, browser installs, per-test deadlines and 25-minute navigation caps. Historical build 376 timings plus the largest observed 129-second overhead and 45 seconds per added case estimate the busiest lane at **1401/1500 seconds**. This does not model runner variation or changed paths. The local estimates preceded the release; the full hosted gates and actual TestFlight 378 runtimes are recorded below. Evidence: `output/league-court-tally-20261206/navigation-allocation-proof.json`.

## Verified in TestFlight 378: Event Day checks by phone engine

Build 377 exposed the Match Day job's 20-minute limit: its original 122 readiness, 30 link and 12 connected-SQL checks passed, but Event Day was incomplete. A bounded retry passed, with both attempts retained. The queued check-in batch split Event Day by engine across existing jobs; the entry-management and explicit-decision batches retain that split.

- `Native Match Day readiness` retains all its original suites and runs the **52 Event Day Chromium cases**, one worker and unchanged 20-minute cap.
- `Native Coach assessments (WebKit 3/3)` retains its assessment shard and runs the **52 Event Day Safari cases** using its already-installed WebKit engine, one worker and unchanged 25-minute cap.
- The draw job retains 152 cases. The complete selection is **256 cases**, including all 254 prior source cases and two new decision checks. There remain **20 release gates**, with no additional runners or browser installs. Both Event Day steps must pass before distribution.

Reassessment includes all 13 queued check-in/entry/decision cases per engine. Conservative totals of observed per-case durations, using the slower result for repeated cases, are 28.9 seconds in Chromium and 175.1 seconds in Safari. Allow twice those durations plus 60 seconds, with a 270-second floor; retain the original 609/291-second job baselines and 200/700-second original-engine allowances. Planning estimates are **1079/1200 seconds** for Match Day and **1402/1500 seconds** for the assessment/Safari job. These are local observations and planning allowances, not controlled hosted comparisons or guarantees; the earlier cancelled suite has no complete runtime. These local estimates preceded signing. All full gates and observed TestFlight 378 timings are now recorded in the release below. Evidence: `output/tournament-entry-decisions-20261206/allocation-proof.json`.

## Combined competition release (TestFlight 378)

Build 378 passed all **20 release gates** on [run 47739054443](https://github.com/TNM91/tennis-data/actions/runs/47739054443) and is assigned to T1. The app bundle remains identical through the CI-guard refinement; the final source, full checks and signed package are recorded together. The old Verify failure is retained and does not count as verification for this candidate.

Navigation selected all 960 Safari cases exactly once (959 passed, one existing skip), with complete Chromium coverage. The slowest Safari lane took **16m02s**, leaving **538 seconds** under its unchanged 25-minute cap. All 256 tournament cases passed. Event Day Chromium's existing Match Day job took **11m48s** (492s remaining under 20 minutes); Event Day Safari's existing assessment 3/3 job took **16m51s** (489s remaining under 25 minutes). Its original assessment shard and all original readiness/link/SQL checks also passed. No runners, browser installs, assertions, retries or per-test/job deadlines were relaxed.

These are observed candidate timings, not controlled comparisons or guarantees. Reassess before adding substantial browser work. The internal package uses iphoneos27.2, matches tested JavaScript and canonical assets, and has T1 access and saved beta notes. Apple's selected public build remains 363. No API, database, website or Android release was required. Evidence: `output/mobile-testing-release-378-20261206/release-proof.json`, `navigation-runtime-note.json` and `tournament-runtime-note.json` in that release directory.

## Queued after TestFlight 378: league follow-up search

The locally verified **Needs attention** search adds five navigation cases per engine while retaining all previous 960. Listing confirms **965 Chromium and 965 Safari cases**, with every Safari case selected once across the same eight jobs. Workflow configuration, 20 gates, browser installations, workers, per-test deadlines, retries and job limits are unchanged.

Using build 378's measured per-case durations, the largest measured setup/reporting overhead (121 seconds), and 45 seconds for each new case estimates the busiest job at **1025/1500 seconds**. This does not model runner variation or changes to existing paths; complete hosted verification and measured runtimes remain required before signing a new release. No cloud run or distribution is triggered by this source-only batch. Final 36-check phone regression, typechecking, lint, native bundle and current-style identity checks pass. Evidence: `output/league-followup-search-20261206/verification-proof.json` and `navigation-allocation-proof.json`. TestFlight 378 and Apple's public review are unchanged.

## Queued after TestFlight 378: tournament recorded-result handoff

Local selection retains all 256 tournament cases and adds six for **262** total: 152 draw, 55 Event Day Chromium and 55 Event Day Safari. The existing engine split selects each case exactly once; CI configuration, 20 gates, workers, browser installs, retries and deadlines are unchanged. The 44-check focused phone run, full-project typecheck, lint and internal native bundle pass. Current production styles are identical in the phone fixture.

Planning adds the full 25-second deadline for each of three new and six assertion-changed cases per engine, plus 60 seconds for variation, to build 378's measured job times. This deliberately double-counts the original time of changed cases and estimates **993/1200 seconds** for Match Day/Chromium and **1296/1500 seconds** for assessment 3/3/Safari. These are planning estimates; complete hosted verification and measured runtimes remain required before signing. No new cloud run or distribution is triggered. Evidence: `output/tournament-result-receipt-20261206/verification-proof.json` and `allocation-proof.json`. TestFlight 378, the production branch and Apple's public review remain unchanged.

## Private Sandbox organizer rollout

Apply migrations `20261207000100` through `20261207000500` atomically with their history records. Verify the existing account-deletion audit before and after the rollout. The fixture includes the installed schedule-notification guard, paired league rehearsals and tournament walkthroughs; its 23 affected routine bodies have been reconciled against the live read-only source audit. Keep the strict source guards and review any mismatch before applying. The backend PR and App Store-eligible client retain their normal release gates.

## Browser dependency downloads

Native browser jobs prefer the main official Ubuntu archive after an Azure mirror dependency install consumed about 23 minutes of a 25-minute job. Azure remains the bounded fallback if the main archive is unreachable. The existing signed-release probe, APT signature checks, test selection, workers, retries, per-test deadlines and job caps are unchanged. Verify actual setup time on the next candidate; this ordering is not a runtime guarantee.

## Production Rule

The Safari assessment lane that also runs tournament Event Day has a 30-minute job cap; other lanes in that matrix keep 25 minutes. Candidate `0970443b` passed all 39 assessments and 54 of 55 Event Day cases before its former 25-minute cap interrupted the last case. A 28-minute allowance let candidate `e726ee00` finish both suites in 27m13s, exposing six whole-test deadlines rather than a job cancellation. All six passed twice locally under their original 25-second limits, with 15–21 interactions per journey and no recorded interaction longer than 1.6 seconds.

Seven cases covering those long check-in, scheduling, result and discard journeys now use a 45-second whole-journey budget and a five-second limit per interaction. Visibility, focus, viewport, data-isolation and write-count assertions remain unchanged; no forced clicks or retries are added. Allow two more runner-minutes in only the combined job for these complete sequences. Successful jobs still stop when finished. This changes test capacity and action bounds, with no production requests or scheduled work; the complete release gates must pass on the final candidate.

Use `master` as the only production branch. Treat `staging` as a rehearsal lane, not the source of truth.

An emergency manual release or rollback must have a concrete reason and a verified artifact. Prefer promoting an existing ready artifact to rebuilding it. Inspect the current commit/environment first, and account for any subsequent Git deployment so it does not duplicate the release. Never force a fresh cloud build solely to repeat a smoke check.

## Runtime Cost and Performance

Cloud development builds and live checks consume paid resources even when they add no user value. Local checks are the default. Keep production smoke requests and log queries bounded; avoid repeatedly running overlapping launch suites for a small fix.

Before tuning runtime costs, compare equal billing windows and identify the responsible route or job. Track request count, CPU, provisioned memory, monitoring events, and build usage separately from subscription fees and credit application. Aggregate billing alone cannot attribute a cost to a collector or establish an exact budget balance.

Collectors and refresh jobs must retain their freshness and completeness goals. Prefer skipping unchanged work, caching reusable results, bounded batches, and error backoff to simply reducing capacity. Verify latency, error rate, data freshness, and queue progress when changing runtime behavior. Keep useful error and performance monitoring while avoiding verbose success events and duplicate instrumentation.

Check usage after a material runtime change or a billing alert. Future recurring monitoring requires a requested schedule; do not create one automatically.

Account for recurring hosting and database costs before setting an overage budget; domain renewals and other providers are separate. Never claim a guaranteed combined cap from either provider's individual spending control. Keep account-specific billing amounts and usage exports out of repository documentation.

The scheduled full rating rebuild runs daily at 08:17 UTC, with at most one successful scheduled rebuild per UTC day. Results collected afterward remain queued until the next daily pass. Source collection keeps its existing cadence, checkpoints, and error backoff. Only the collector slot immediately before that daily rating run is reserved.

Separate automated training/SEO crawls and scheduled rating work from human traffic and cloud build charges. Robots exclusions request crawler cooperation; an enforced firewall rule must be reviewed separately. Preserve Google/Bing indexing and social link previews.

## Supabase Data API Grants

From October 30, 2026, new tables in `public` do not inherit Data API grants automatically. Existing production tables retain their grants, but fresh projects, preview branches, and database resets must be checked separately.

- Include explicit grants in the migration that creates a table. Grant only the operations and roles that its callers require; RLS policies do not replace table grants.
- Keep private and service-only tables private. Do not copy a blanket `anon` or `authenticated` CRUD grant across the schema.
- Check `service_role` access explicitly for server APIs and collectors, and sequence permissions when a caller inserts through an identity/serial sequence.
- Validate newly created tables with their actual API role after a reset or migration. Legacy migrations relying on inherited grants need a role-by-role audit before a fresh environment is treated as ready.


### TestFlight 386: player schedule confirmations

The final corrected source passed all **20 release gates** on [run 48593526213](https://github.com/TNM91/tennis-data/actions/runs/48593526213), including **7,080 unit tests in 1,177 files**, full lint/typechecking and the production build. Completed tournament logs match **370 executions**: 156 draw cases across both engines, 107 Chromium Event Day cases, and Safari groups of **24 entry**, **30 court/player-schedule**, and **53 result/attention** cases. The six new journeys use the existing court lane; the full selection remains complete and disjoint. All cases, assertions, workers, retries and deadlines remain.

Safari assessment/Event Day job runtimes were **1011/1500 seconds**, **1479/1500 seconds**, **1052/1800 seconds**. The court/player-schedule lane used **1479/1500 seconds**, leaving **21 seconds**. Rebalance the semantic groups before adding more coverage there; reuse the passing release artifact for this delivery. These are observations, not controlled benchmarks.

The signed **iphoneos27.2** package matches all seventeen tested reference files and canonical brand assets. Build **386** is assigned to the usual T1 group, with Nathan enrolled and beta notes saved. No API deployment or migration was needed. Apple's selected public build remains **379**, with no review or product-page edits. The superseded candidate and its explicit-alert fix are retained separately from the passing final-source evidence. Evidence: `output/player-schedule-testflight-20261210/release-proof.json`, `tournament-execution-proof.json` and `ci-runtime-note.json`.


### TestFlight 387: tournament confirmations

The client passed all **20 native gates** and **382 tournament browser executions**. Safari Event Day groups remain complete and disjoint: **24 entry**, **24 court**, and **65 result/attention** cases, plus 113 Chromium Event Day and 156 draw executions. The six player schedule cases moved into the result lane; all prior cases remain. Safari job runtimes were **1004/1500 seconds**, **977/1500 seconds**, **1248/1800 seconds**; these are observations, not controlled benchmarks. No deadlines, workers or assertions were relaxed. Two jobs passed one bounded failed-job retry after their initial journey timeouts.

The release applied `20261210000100_native_tournament_confirmations.sql` and the source-guarded `20261210000200_native_tournament_confirmation_access.sql`. Keep their history records and service-only grants. A live private test exposed the older individual-confirmation HTTP/private-workspace and Google purchase handoff; the focused repair passed all six backend gates and actual Apple/Google Sandbox/Production refund tests. The final live read-only smoke verifies the overview against individual match confirmations, unrelated-account refusal, unchanged legacy responses and denied direct member RPC access.

Build **387** is assigned to **T1 / TenAceIQ Internal** with Nathan enrolled and beta notes saved. Its **iphoneos27.2** App Store package matches all 17 reference files and canonical brand assets. Apple's selected review build remains **379**. Evidence: `output/tournament-confirmations-testflight-20261210/release-proof.json`.
