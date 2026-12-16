# Chat ownership and membership

Latest release: **TestFlight 404**, assigned to **T1 / TenAceIQ Internal** and
verified installable on December 16, 2026. The existing tester enrollment and
What to Test notes are verified. Membership controls first shipped in 402;
403 includes the chat and practice polish described below. Build 404 adds the
General practice sign-up shortcut, clearer Match brief actions, nearby map and
calendar actions, and evenly sized availability controls. Calendar's match
handoff now focuses and scrolls to **Can you play?**. The backend
migration and API remain live; this native release needed neither an API
deployment nor a new migration.

All **20 release gates** passed on source
`f265261cab0e97a188ac4d7a2873f4dc1f1757bb`. The signed App Store package
matches all **17 frozen native files** and **400 retained content checks**,
including canonical artwork and the tested JavaScript. Its archive digest
and ZIP entry CRCs were verified. Physical iPhone/VoiceOver acceptance remains
separate. Apple's selected public-review build is still **390**,
**Waiting for Review**; the release did not change that selection.

- CI: https://github.com/TNM91/tennis-data/actions/runs/49841085458
- Signed upload: https://github.com/TNM91/tennis-data/actions/runs/49851533627
- Evidence: `output/chat-match-day-testflight-404-tournament-checks-20261216/testflight-result.json`

The preparation records below retain the status and evidence from each
iteration. Their references to 402 as the latest delivered build describe
that earlier preparation state; the combined polish was delivered in 403.
Additions explicitly marked **Prepared after 403** are now delivered in 404.

## Prepared after 403: match directions and calendar

The readonly Next match view groups **Apple Maps** and **Share calendar**
directly after the current opponent, time and venue. Calendar sharing no
longer sits below availability and lineup sections. The existing map and
calendar actions keep their full accessible labels and freshness checks;
the copy identifies a one-time 90-minute or all-day calendar event.

The matchup uses the shared navy/royal palette, approved topic icons and a
fine ice sideline. The previous time/venue remain separately labeled after
a change. Utility actions use equal controls with at least 48px targets and
the selected text size. In, Maybe and Out now use readable, equal controls;
on narrow layouts with larger text all three stack rather than wrapping
into an uneven two-plus-one arrangement.

This is presentation and action placement only. Current-match reads,
reply/save guards, calendar contents, map destination validation, reminder
drafts and permissions are unchanged. No API, migration, background request,
tier or canonical artwork change is required.

The existing map/calendar journey retains its normal navigation and latest
venue checks before the viewport/font checks run. This keeps the visual
resize walkthrough from altering the handoff being tested. It covers
320/390px, 16px/22px type, equal reply controls, fully visible targets, no
horizontal overflow and no additional requests during layout changes.

Evidence: `output/chat-match-essentials-20261216/`. This joins the preceding
chat/practice polish for one future native release batch. It is not in
delivered build 403; normal global/release gates and signed-package checks
remain required before upload. Apple's public review is untouched.
Physical iPhone/VoiceOver and native sharing acceptance remain separate.

## Prepared after 403: clearer Match brief

The chat Match brief now uses the approved league icon and chevron, a clearer
time/venue hierarchy and a full-width next action. Recheck sits beside the
explicit Checked timestamp. Navy surfaces, royal outlines and a fine readiness
sideline match the practice controls; a checked ready state retains its lime
accent. No extra watermark or artwork is added.

The details area keeps bounded, keyboard-accessible scrolling so the composer
and actions remain visible on short phones. Action labels respect the selected
text size. Existing journeys check 320px phones and short 390px screens at
16px/22px type, touch targets, overflow, composer position and return focus.
The normal CSP stays enabled through same-origin fixture stylesheets.

This changes presentation only. Explicit checks, cached reads, account/room
identity, stale-control guards, captain/player permissions, private-lineup
boundaries and next-action selection are unchanged. No API, migration,
background polling, notification or tier change is needed.

Evidence: `output/chat-match-brief-premium-20261216/`. This joins the practice
shortcut below in the next native batch. It is not in delivered build 403;
normal release gates and signed-package comparison remain required before
upload. Apple's public review is untouched. Physical iPhone/VoiceOver
acceptance remains separate.

## Prepared after 403: practice access from General

First-party team General now exposes **Practice sign-ups** beside the
conversation. Captains open their existing practice controls; players open
their linked sign-up lists. General keeps its existing Match brief rather
than adding another Next match button. Named rooms retain both shortcuts.

The shortcuts reuse the approved calendar and league icons, shared navy/ice
palette and equal controls with at least 52px targets. They align with the
conversation's edges and reflow into full-width rows when larger text needs
the space. There is no new watermark, brand artwork, API or polling.

Opening practice controls explicitly focuses their source button so Safari
can return to it. Player practice sheets opened from a conversation say
**Back to chat**. Source restoration checks the room and connected trigger;
existing practice-card focus and post-to-selected-chat behavior remain intact.
Account, room, pending-send and practice-role guards are retained.

The existing captain, player and named-room journeys exercise the new
entry points, selected-chat posts and return focus. Phone layout checks
cover equal dimensions, readable type, aligned edges and 16px/22px text.
The native CSP remains in force; enlarged-text checks use a same-origin
fixture stylesheet. No test descriptors, workers or deadlines change.

Evidence: `output/chat-team-shortcuts-20261216/`. This is prepared for the
next related native batch; **403** remains the latest delivered TestFlight
build. Apple's public review remains unchanged. Physical iPhone/VoiceOver
acceptance is separate.

## Released membership controls

The native Chats inbox now provides **Chat options → Hide from my chats** and a
**Hidden chats** view with Restore. Inside a conversation, use **Manage chat**;
team rooms expose it under Team tools.

| Conversation | Creator | Other members |
| --- | --- | --- |
| Player group | Invite, remove/add back eligible contacts, delete for everyone, hide | Leave or hide |
| Private team's General | Invite, remove/add back eligible team members, delete General and its rooms, hide | Leave or hide |
| Named team room | Invite through the existing team invitation flow, remove/add back room members, delete room, hide | Leave room or hide |
| Official league General | Existing captain invitations and creator member controls; shared deletion is protected | Leave or hide |
| Direct player chat | Hide | Hide |
| Coaching connection | Hide; existing coaching invitations remain available | Hide |

Deletion closes the conversation and removes it from authorized inboxes. It is
not message erasure. Saved league results, roster links, and unrelated rooms are
retained. Leaving/removal affects chat access, not league registration. General
removal also removes access to child rooms; leaving a named room does not remove
General access. Existing coordinator/captain protections in General are retained.

Hide is an account-scoped **device preference**, stored beside pins and sort
order. It does not mute notifications or leave membership. Restore only changes
the local view and cannot restore departed or revoked server access. A hidden
team's rooms inherit its hidden state. Stable private-team identifiers preserve
visibility when display names change.

## Release preflight: readable practice filters

The full release matrix caught practice date and roster filters rendering below
the player's selected text size. Both now use at least the root text size.
Upcoming, Earlier and Cancelled stay in one equal-width row at ordinary phone
text sizes; a text-relative container query gives each a full-width row when
larger text needs more room. This prevents the former uneven two-plus-one wrap
without shrinking or clipping labels. Selection and 48px targets are retained.

The existing phone quality checks now verify readable filter text, equal
control dimensions and the intentional larger-text reflow. Reminder, travel,
creation, sign-up and chat-return checks use the rebuilt native bundle. The
Ubuntu CI helper also comments out only the runner's optional Noble Microsoft
product feed, which returned 403 before browser tests; official Ubuntu sources,
keyrings and APT signature verification remain intact.

The corrected release matrix passed 19 gates, but the second Safari
assessment lane reached its 25-minute runner cap while its tests passed.
Measured timings put 78 assessment cases plus two tournament groups above
that budget. All 16 player-result followups now run in Safari assessment
lane 1, which had measured spare capacity. The original case group,
one-worker command, 20 jobs, assertions and deadlines are retained; a
separate artifact directory preserves both result and draw previews.
The application, test sources and seventeen native files are unchanged by
this allocation-only revision. Its full CI is required before signing.

The existing CI allocation tests now check all 16 expanded tournament
invocations, single ownership of the moved player-result group and both
artifact directories. They retain the 20-gate and unchanged-deadline guards.
Dependency logs also showed roughly nine-minute downloads from the public
Ubuntu archive on two runners. The source helper now prefers the existing
allowlisted Azure mirror, with the public archive as its bounded fallback;
package trust and signature verification are unchanged.

Evidence: `output/chat-polish-testflight-403-20261215/`. The first candidate's
CI failure is retained; the corrected candidate requires all release gates
before signing. TestFlight 402 remains the latest delivered build until that
release completes. Apple's selected public-review build is unchanged.

## Prepared: one native membership path

The latest prepared first-party native player/group settings use Manage chat
as the single membership/visibility path. The old native Hide, Remove and
Leave/Delete shortcuts are no longer repeated in Group/Player settings;
icons, invite-link controls and message safety remain accessible there.
Browser/integrated settings retain their existing controls. A settings icon
identifies Manage chat in the conversation header.

Manage chat shows eligible Leave/Delete actions before the member finder.
Owners keep their existing delete/invite/member permissions, ordinary group
members keep Leave, and direct chats keep Hide only. Prompts and API requests
are unchanged. Explicit focus restores the Manage chat trigger on Safari,
including after a confirmed member change refreshes the conversation. The
refresh return checks current room and top-dialog identity before focusing.

Evidence: `output/chat-management-paths-20261215/`. This is prepared for the
next native release; **402** remains the latest delivered TestFlight build and
Apple's current review is unchanged. Physical iPhone/VoiceOver acceptance and
the normal signed-release gates remain separate.

## Prepared: practice and hitting plans

Private player/group chat plans now use a navy match-note surface with a fine
ice sideline, approved calendar/ball icons and aligned When/Where facts.
Practice capacity and your RSVP remain factual; joined, declined and full
states retain their existing actions and sign-up list. Routine controls stay
quiet, the primary action uses lime, and cancellation keeps its rose treatment.

A confirmed hit is shown separately from a proposed change, with each time
and club attached to its own status. Calendar entries and directions continue
to use their existing confirmed/proposed identities. This is presentation
only: acceptance, capacity, owner/member controls, revision guards, time zones,
notifications and request cadence are unchanged. Browser-mode markup retains
its prior layout. No API or migration is needed.

Date/time fields stack on narrow cards or with larger text. Inputs keep at
least 16px type and 48px targets; actions keep at least 44px targets in normal
scroll flow. The club picker stays inside the card at enlarged text sizes.
Existing practice/proposal journeys check normal and enlarged phone layouts,
joined/full attendance, accepting a replacement, and calendar/directions
handoffs. The native CSP, test descriptors, workers, retries, deadlines and
CI allocations remain unchanged. Physical iPhone/VoiceOver acceptance is
separate.

Prepared for the next native batch; **402** remains the latest delivered
TestFlight build. Apple's selected public review is unchanged. Full native
release gates and signed-package comparison remain required before upload.
Evidence: `output/chat-plans-premium-20261215/`.

Browser verification passed **58 unique Chromium/WebKit executions**: 18
planning/reminder/chat-return checks and 40 combined management checks.
Twenty-four phone screenshots cover practice drafts, joined/full attendance,
hit drafts, confirmed plans and proposed changes at normal/enlarged text.
The seventeen-file native comparison changes only `app.js` and
`premium-surfaces.css`, retaining **304** prior package markers and adding
nine plan markers. Canonical artwork and the shared sheet helper are unchanged.

Full local verification passed lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build. Final source and native
hashes match the pre-verification snapshot; no app code changed during checks.

## Prepared: invitation review

Native incoming group/contact invitations now share the navy chat-sheet
heading, approved context icon and quiet identity/details layout. The preview
shows the server-returned name and invite type, with an explicit **Join group**
or **Save player** action. Group copy explains message/name visibility and
leaving/hiding; contact copy explains mutual contacts and the return to an
existing chat/group draft. No avatar, member count, inviter identity or trust
claim is invented from a link that supplies only a name and type.

Checking, ready and retry states remain separate. During a slow preview,
screen readers retain the live progress status, while the visual view shows
one concise context row and an enabled Close/Back action. A failed preview
retains the server error and explicit Retry invite action. Joining/saving
keeps its busy feedback and disabled controls until the existing request
finishes. Opening a preview never joins/saves automatically.

The preview revision/account guards, exact retry token, explicit acceptance,
in-flight join cancellation guard, source return/focus, draft selection and
browser-mode presentation are unchanged. Invite styling is removed when
returning to Contacts, setup or a conversation. No shared helper, API,
migration, request cadence, notification, tier or canonical artwork change is
required.

Four existing recovery journeys add long escaped-name, consent/busy-state and
normal/enlarged 320/390px layout coverage. Controls retain 44px targets and the
action can be scrolled fully into view without a sticky footer. Twenty-four
phone screenshots cover contact/group review, checking, retry and joining.
The native CSP stays in force; no case descriptors, workers, retries, deadlines
or CI allocations changed. Physical iPhone/VoiceOver acceptance remains separate.

The final browser set passes **76 unique executions** across Chromium/WebKit:
22 invitation/recovery journeys, 14 chat setup/return journeys and 40 combined
management journeys. It verifies preview-only calls before consent, disabled
join/dismissal controls until confirmation, cancellation/late replies, exact
tokens, draft/selection returns, name escaping and enlarged-text action access.

Full local verification passed lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build. The three changed source
files and all seventeen native files match the snapshot taken before that
verification. Only `app.js` and `premium-surfaces.css` differ from the previous
prepared batch; all **295** earlier package markers, the shared chat-sheet
helper and canonical artwork remain.

This is prepared for the next native batch, with **402** still the latest
delivered TestFlight build and Apple's public review unchanged. Full native
release gates and signed-package comparison remain required before upload.
Evidence: `output/chat-invitations-premium-20261215/`.

## Prepared: player and group conversations

Native private player/group conversations now share the navy chat finish,
with the saved avatar beside the title and compact Refresh, pin and group
member controls in the header. The full title remains accessible while its
visual layout is bounded to two lines. Add people stays in the header for
group owners. Header actions keep the existing busy/pending write guards.
When an update arrives during typing or history reading, Refresh highlights
with a small indicator and the accessible label **Check for updates**. It keeps
its compact size and existing explicit-refresh action instead of inserting
long text into the header or replacing the draft.

Incoming and outgoing messages use separate quiet navy/royal bubbles, retaining
the sender, full date/time, report form, escaping and source order. History
uses the space left by the header and composer, with its existing scroll,
pagination and read behavior. Group/player settings sit directly on the sheet;
member changes, blocks, leaving/deleting, icon editing and hide/restore keep
their existing permissions and confirmation flows.

Send has a dedicated normal-flow composer with the app font and an approved
send icon. Empty/whitespace drafts leave it disabled, without an API request.
Native room content keeps its scroll position through same-room refreshes;
new rooms and Contacts/setup returns reset their own layout state. Expanded
settings and practice/hitting-plan forms can scroll without an overlapping
sticky footer. Website/browser mode retains its previous presentation.

Two existing full-app journeys cover reporting while preserving a draft,
empty/whitespace Send state, header member actions, group settings refresh
position, normal/enlarged 320/390px layouts, 44px controls, bounded horizontal
layout and a reachable composer. No case descriptors, request cadence,
notifications, API, schema, tier or canonical artwork change is required.
Full native release gates and signed-package comparison remain required before
upload. Physical iPhone/VoiceOver and on-screen keyboard acceptance are separate.

Browser evidence covers **88 unique executions** across Chromium/WebKit:
48 full-app conversation/invitation/planning journeys and 40 management
journeys. The final set retains 46 navigation results and repeats both group
owner executions after allowing the existing Refresh action's two accessible
names. That test-only matcher correction leaves application code and all
seventeen native files unchanged. Sixteen normal/enlarged conversation
screenshots are saved; the existing 45-second journey budgets remain.

Full local verification passed lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build. Fresh changed-file lint
and a full project typecheck passed after the final test matcher correction.
The frozen seventeen-file reference changes only `app.js` and
`premium-surfaces.css`, retaining all **286** prior package markers and
canonical artwork. The shared chat-sheet helper is unchanged.

This is prepared for the next native batch; TestFlight **402** remains the
latest delivered build, and Apple's selected public review is unchanged.
Evidence: `output/chat-conversations-premium-20261215/`.

## Prepared: Contacts hub

Native **Contacts** now opens the shared navy sheet with saved players first,
aligned **New chat / New group** actions, and an **Add contact** action beside
the player count. With no saved players, Add contact is the primary action;
once an invite is created, Share invite takes that emphasis. Contact rows use
initials, a Message action and a separate, quiet rose Remove action. Removal
still asks for confirmation. Conversation cards retain saved icons, unread
labels, hidden preferences and their existing source order. No background
watermark or nested blue panel is added.

**Find a contact** filters the loaded contacts locally, including accent and
case normalization. Clear search returns focus to the search field. The query
survives Refresh and returning from a conversation within this open hub; it is
not persisted across accounts or app sessions. Empty/no-match guidance remains
distinct from loading. The existing paste-invite form stays directly available
below conversations. Website/browser mode keeps its previous layout.

Existing full-app journeys cover long and HTML-like names, accent-insensitive
search with no extra request, cancelling removal, direct-message and refresh
returns, group icons, empty contacts, contact invitations and practice creation.
Phone checks use 320/390px widths, enlarged text, 44px controls, transparent
sections, bounded horizontal layout and a reachable invite action. The shared
header helper and canonical artwork are unchanged. No API, schema, polling,
notification or tier change is required.

Local verification passed full lint/typechecking, **7,198 tests in 1,186
files**, extension syntax and the production build. **36 full-app Contacts,
setup and invitation-recovery executions** plus **40 chat-management
executions** passed across Chromium/WebKit. The leave-group check now targets
the membership dialog separately from shared sheet styling and explicitly
requires the Contacts hub to open; both corrected executions passed, with the
other 38 retained. Fresh test-file lint and a full project typecheck also passed.
Twelve normal/enlarged Contacts screenshots are saved. The seventeen-file
native reference changes only `app.js` and `premium-surfaces.css`, retaining all
278 prior package markers and canonical artwork.

This is prepared for the next native batch, not a TestFlight upload. Build
**402** remains the latest delivered build, and Apple's selected public review
is unchanged. Physical iPhone/VoiceOver acceptance, full native release gates
and signed-package comparison remain separate. Evidence:
`output/chat-contacts-hub-20261215/`.

## Prepared: starting chats and adding players

Native **New chat**, **New group** and **Add people** now use the shared navy
sheet heading, depth and controls. Chat type uses the royal selected treatment;
saved-player rows sit on the sheet with a clear selected state rather than
separate framed cards. Contact invites and their paste-link help keep quiet
surfaces. Conversations retain their own layout; Contacts uses the hub above.
Setup styling is removed when the flow returns to a room or inbox.

The picker shows the selected-player count even when search hides a selected
row. **Clear selection** resets choices and focuses search while preserving
the query and group name. Group setup explains its existing twenty-player
limit and that people can be invited after creation. New contacts, selected
players and the draft continue through the existing invitation/refresh flow.
No request is made by selecting, searching or clearing local choices.

Verification passed full lint/typechecking, **7,198 tests in 1,186 files**,
extension syntax and the production build. **18 existing full-app setup and
invitation-recovery executions** and **40 combined chat-management executions**
passed across Chromium/WebKit: **58 total**, with no new case descriptors.
Phone screenshots cover 320/390px, normal/enlarged text, 44px controls, reachable
primary actions, transparent picker/invite surfaces and returns to the room.
The **15 focused database/route tests** are included in the full unit total.
Larger text uses a same-origin test stylesheet under the original CSP; no
production style/script permissions were relaxed. Physical iPhone/VoiceOver
acceptance remains separate.

No API deployment, schema, shared-helper, artwork, tier, polling or notification
change is required. This is prepared for the next native batch; **402** remains
the latest delivered TestFlight build. Complete native release gates and
signed-package checks remain required before upload. Apple's selected public
review is unchanged. Evidence: `output/chat-setup-premium-20261215/`.

## Prepared: chat icon selection

The launch app's icon picker now uses the existing shared sheet heading and
navy/royal finish. A live preview sits beside the conversation name and labels
the choice **Current icon** or **Preview**. The six existing tennis presets and
Initials remain available; no artwork or upload mode is added. Selected tiles
have a royal treatment and a decorative check mark, while Save remains the
single lime action. The footer scrolls in normal flow so it cannot cover icon
choices, including on narrow phones with enlarged text.
The grid uses two columns when content space or text size makes three cramped;
option labels stay within their tiles.

Preview changes make no requests. Returning to the original choice clears the
unsaved feedback and disables Save. A failed save keeps the selected preview
and offers explicit retry; controls and dismissal stay disabled while saving,
and a disposed view ignores a late completion. Existing parent-screen focus
and return handling remain in place. Real-app checks include team/group icon
saving and propagation to the chat and inbox.

Focused verification passed **16 contract/route tests**, changed-file lint,
full-project typechecking and the complete first-party native bundle build.
Final-source browser checks passed **40 combined chat-management executions**
plus **six existing full-app icon/practice journeys**, across Chromium/WebKit.
The phone cases cover 320/390px, enlarged text, 44px controls, a Save button that
does not overlap any icon choice, contained option labels, preview-only
changes, returning to initials, failed saves, busy dismissal and late replies.
Physical iPhone/VoiceOver acceptance remains separate.

This focused native follow-up does not change an API, schema, shared helper,
request cadence, artwork or tier. It is prepared for the next native batch,
not a new upload; **402** remains the latest delivered TestFlight build.
Complete native release gates and signed-package comparison remain required
before upload. Apple's selected public review is unchanged. Evidence:
`output/chat-icon-picker-20261215/`.

## Prepared: shared premium sheet presentation

Captain invitations, member management and personal Hide/Restore now share
`chat-sheet-ui.ts` headings, conversation identity and approved action icons.
Their scoped sheet treatment adds restrained navy/royal depth and a fine edge
highlight, with consistent type, spacing and controls. Lime identifies the
primary action. Close, refresh, routine management and secondary navigation are
quieter; destructive actions retain their own review and rose treatment.
Member rows use initials and fine dividers rather than a separate boxed card
for each person. Confirmation views explicitly suppress inherited blue panels.

The existing permission, focus, return, status-check and save-recovery behavior
is preserved. Final-source browser checks passed **34 chat-management journeys**
and **six existing real-app invite returns** across Chromium/WebKit, including
320/390px phones, enlarged text, visible 44px controls and transparent
confirmation sections. Saved screenshots include normal and enlarged text.
Native Share/Clipboard delivery remains stubbed in browser verification;
physical iPhone/VoiceOver acceptance is separate.

Full local verification passed lint/typechecking, **7,198 tests in 1,186 files**,
extension syntax and the production build. The frozen seventeen-file native
reference changes only `app.js` and `premium-surfaces.css`; all 256 retained
release/preparation markers and canonical brand assets remain.

No schema, API, polling, tier or canonical artwork change is required. This is
prepared alongside the member finder and invite sheet below; it is not a new
TestFlight upload. **402** remains the latest delivered build. Full native gates
and signed-package comparison are required before the next upload, and Apple's
selected public review is unchanged. Evidence:
`output/premium-chat-sheets-20261215/`.

## Prepared: finding and managing members

Small conversations keep the direct member list. Lists with more than six
members add name search and **All / In chat / Removed** filters with counts
from the current permission snapshot. Search ignores case and accents and
matches words in either order. Search and filtering make no API requests.

Canceling a member change returns focus to that member. Confirmed removal or
add-back refreshes permissions, shows a receipt, and retains the search/filter.
If the member leaves the filtered list, focus moves to the updated result count.
Manual refresh retains the same context. A failed refresh removes stale actions;
an uncertain save still requires a fresh permission read before another write.

The member list uses the sheet's navy background with no extra framed panel.
Refresh and Clear filters are quiet text controls with 44px touch targets;
selected filters use the shared royal-blue treatment. Narrow-phone and enlarged
text checks include fully visible member actions and uncut filter labels.

This is prepared for the next native batch. TestFlight **402** remains the latest
delivered build. No database migration, API deployment, polling change, or App
Review change is needed. Full native release gates and signed-package checks
remain required before uploading this follow-up. Physical iPhone/VoiceOver
acceptance is separate. Local evidence: `output/chat-member-finder-20261215/`.

## Prepared: captain invite sheet

Captain invitations now separate **Active links** from collapsed **Past links**.
Each reviewed link shows its expiry and recorded joins, with equal Share/Copy
actions on the sheet's quiet navy surface. Expired, revoked, inactive and
unconfirmed states have distinct labels. No extra blue section or artwork is
added. Long team names and enlarged text retain 44px controls at 320/390px.

**All invite links** returns to the original link and reading position without
another request. Canceling a create/revoke review returns to its action. New
links and revocations update the bounded local list from their confirmed
receipts. The review keeps the team, selected expiry and joins visible; creating
another link does not silently revoke earlier links or send an invitation.

Share and Copy recheck the exact link before delivery. A failed check hides the
old URL and sharing controls until refreshed; a link that expires while the
sheet stays open immediately shows its expired state on the next action. An
unavailable share sheet offers copy guidance, and failed clipboard access keeps
the verified URL selectable. Closing a share sheet never claims delivery.
Uncertain saves retain the same explicit retry identity; an in-flight write
keeps Close/Escape from discarding its receipt. Account/screen checks remain in
force, and no automatic retry, polling, API or schema change is added.

Local verification passed full lint/typechecking, **7,198 tests in 1,186 files**,
extension syntax and the production build. **40 Chromium/WebKit executions**
cover the combined chat suite and existing real-app invite returns; **38 focused
contract/SQL tests** are a subset of the full unit total. Platform delivery is
stubbed in browser tests; physical iPhone/VoiceOver and native share acceptance
remain separate. The seventeen-file native reference changes only `app.js` and
`premium-surfaces.css`, retaining all prior package markers and canonical art.

This is prepared for the next native batch, alongside the member finder above.
TestFlight **402** remains the latest delivered build. Full native release gates
and signed-package checks remain required before uploading. Apple's selected
public review is unchanged. Evidence: `output/captain-invite-sheet-20261215/`.

## Backend and rollout

Apply `supabase/migrations/20261215000100_chat_management.sql` before deploying
the API/native client. The migration replaces the current shared team access
helper and named-room dispatcher while preserving scope/source/roster checks;
child exclusions and closed conversations now deny old open calls and message
RLS access. It adds no tables or background jobs.

`/api/mobile/first-party/chat-management` verifies the account, accepts only an
exact room/action/target payload, and invokes a service-only RPC with automatic
retries disabled. The RPC rechecks creator identity, current access, contact
consent, blocks and parent-team membership. Its narrowly granted definer facade
keeps private contact and invitation tables inaccessible to direct clients and
to the service role. Destructive actions require an explicit review screen;
uncertain responses require an access refresh before another write.

There are no new polling intervals or scheduled jobs. Inbox loading adds two
bounded lookups for up to 50 reviewed teams. Named-room Apple push delivery adds
one exclusion lookup for the existing batch of up to 100 recipient candidates.
Legacy captain reads now check for the captain’s own departure rather than
skipping the removal lookup. Existing refresh cadence is unchanged.

The API inbox omits removed/closed roots, and the legacy website cannot reopen
closed General conversations. Existing invitation acceptance, reports, blocks,
and contact consent remain in force. The Apple team-chat notification device
lookup also checks child-room exclusions, including a retained stale participant
row. Hidden conversations remain eligible for alerts; departed rooms do not.
Legacy roster synchronization also respects a captain’s explicit departure;
opening the website cannot silently add that captain back into the chat.

The migration is additive to the API surface, so deploy it first, then the API,
then the native build. Roll back the client/API if necessary while retaining
closed-state and exclusion guards. Do not reopen closed chats or remove
exclusions as a rollback. No customer chat is changed by applying the migration.

## Verification

Real PostgreSQL-in-WASM tests exercise creator/member/stranger actions, the
actual service role, denied direct client grants, contact consent, child-link
bypasses, authenticated message RLS, leave/removal isolation, repeat deletion,
and invite revocation. Route tests verify payload/session boundaries, private
responses, inbox exclusions and closed legacy routes. Chromium and WebKit use
minified real native modules and bundled CSS to exercise confirmations, member
changes, hide/restore, pins/reload, stale accounts and lost responses at phone
widths, including enlarged text.

This development batch does not change Apple's selected public-review build.
