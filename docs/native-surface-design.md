# Native surface design

Keep TenAceIQ recognizable through its navy/royal/white/lime palette, typography, spacing, rounded controls and approved icons. A consistent brand does not require the same court watermark on every card. Choose a tennis detail for the information and action, with calm areas that let names, schedules and records lead.

| Context | Treatment | Purpose |
| --- | --- | --- |
| Standings, results and record summaries | Dark scoreboard surface; a recessed numeric area for the existing record/metric pair | Make saved performance easy to scan without decorative rank claims |
| Schedules, upcoming matches and court queues | Navy depth with a fine ice-blue sideline at the edge | Give match-day information an athletic frame without a background behind the text |
| Tournament draw matchups | Navy depth with a small net detail at the lower edge | Add a tennis-specific cue without implying court geometry or draw advancement |
| Entries, eligibility evidence, contact requests and save reviews | Quiet navy surface | Keep forms, permissions and proposed changes readable |
| Selected navigation and featured actions | Existing court inlay, used selectively | Retain the recognizable accent without repeating it through every list |

The prepared implementation changes CSS only. The new surfaces use no image or network resource; canonical artwork remains byte-identical. Existing colors, saved state labels, winner indicators, source order, entry and match IDs, calendar actions, focus/returns, required fields and request behavior retain their meaning. Lime remains tied to existing selected, recorded and primary-action states. Do not add a winner, rank, qualification or readiness claim through decoration.

Check long names, narrow phones, larger text, tablet widths, high contrast and touch targets using the built native styles. Quiet texture must stay outside text and controls; prefer removing it over lowering readability. Physical iPhone and VoiceOver acceptance remain separate from browser checks. Native release gates and signed-package verification remain required before upload.

This batch is prepared for the next native release; TestFlight 401 remains the latest delivered build, and Apple's review is unchanged. Evidence and before/after screenshots: `output/context-surfaces-20261214/`.

Focused verification passed 16 existing league/tournament/entry journeys across Chromium and WebKit, plus 50 minified-renderer/built-CSS layout states covering normal phones, enlarged text, wider fonts, tablets and forced colors. The native reference retains all 17 files; only `premium-surfaces.css` differs from the preceding prepared entry batch. App JavaScript and canonical artwork are byte-identical. No tests, retries, workers or deadlines were changed.

Full local verification passed lint, project typechecking, all 7,169 unit tests in 1,184 files, extension syntax and the production build. This prepared batch still requires the native release gates and signed-package checks before upload; it is not a new TestFlight delivery.

## Shared chat sheets

`mobile/src/chat-sheet-ui.ts` supplies the same heading, conversation identity
and approved action-icon treatment for captain invitations, member management
and personal hide/restore. The icon picker also reuses this helper unchanged,
with its selected preset preview beside the conversation name. Its **Current
icon** and **Preview** labels distinguish the saved choice from a local change;
only Save updates the shared icon. Keep the Save footer in normal flow so it
cannot overlap radio choices at enlarged phone text sizes. Let the picker grid
reduce to two columns when space/text size requires it, and keep every label
inside its tile. The scoped
`native-chat-sheet` finish uses restrained
navy/royal depth, a fine edge highlight and consistent type/spacing. Context and
member lists sit directly on that surface; confirmation sections must not
inherit a generic blue panel.

Give the primary action a single lime treatment. Close, Back, Refresh and
routine management actions stay quiet; destructive actions keep their separate
review and rose treatment. Identity emblems use the existing Phosphor action
icons, and member initials are decorative UI, not TenAceIQ artwork or a claim
about a player's status. No logo, court inlay or repeated watermark is added.

Reuse these helpers when extending the related chat sheets. Do not apply the
sheet class indiscriminately to other dialogs: each flow still needs its own
phone, text-size, focus, permission and return-path checks. See
[Chat ownership and membership](native-chat-management.md). This follow-up is
prepared alongside the member finder and invite controls for the next native
batch; TestFlight **402** remains the latest delivered build. Apple's public
review is unchanged. Evidence: `output/premium-chat-sheets-20261215/`.

New chat, New group and Add people now also use this finish. Contact rows use
quiet selected surfaces and the existing avatar treatment, with a local
selection count and Clear selection action. Keep counts independent of the
search filter, preserve the draft through contact invitations, and remove
setup-only styling when returning to a conversation or inbox. Primary actions
stay in normal scroll flow. Evidence: `output/chat-setup-premium-20261215/`.

Contacts now also uses this sheet finish, with players first and quiet divided
rows. Let long player names wrap and move Message/Remove below the identity
when phone width or text size needs more room. Wrap the section action below
its heading before squeezing the heading/count. Preserve each conversation's
existing icon, unread state and hidden preference. Contact search is local;
returning from a chat or refreshing retains its query within the open sheet.
Empty contacts emphasize Add contact, saved contacts emphasize New chat, and a
generated invite emphasizes Share invite. Keep the invite-review form and all
actions in normal scroll flow. Do not add a watermark or another colored panel
inside the sheet. Evidence: `output/chat-contacts-hub-20261215/`.

Private player/group conversations share this finish with an avatar/title
header, compact Refresh/pin controls and aligned owner actions. Keep the full
title accessible while bounding the visible header to two lines. Use restrained
navy/royal bubbles to distinguish incoming/outgoing messages without inventing
delivery or readiness status. Leave sender/date/time and reporting available.
Let history use the remaining height, and keep the composer in normal flow;
expanded settings and planning forms can scroll without a footer overlay.
Settings and member lists stay transparent. Match the app font in the message
field and keep Send disabled for whitespace-only drafts. Evidence:
`output/chat-conversations-premium-20261215/`.

Invitation review uses the same sheet heading, approved members/profile emblem
and quiet identity layout. Show the actual returned name/type, explain the
effect of joining or saving, and keep the primary action explicit. Preserve
long names and larger text, allowing normal scrolling to the action. A slow
preview needs one visual progress message and live screen-reader feedback;
failed previews retain their real error and a retry. Do not decorate an invite
with an invented logo, member count, inviter identity or verified/safe claim.
Evidence: `output/chat-invitations-premium-20261215/`.

Practice and hitting plans inside private player/group chats use a match-note
treatment: a fine ice sideline, approved calendar/ball icon, and quiet navy
depth. Keep When/Where facts readable at the same scale rather than inheriting
scoreboard typography. Show a real RSVP/capacity separately from management
actions. Confirmed details and a proposed change need their own status and
time/club facts, without another colored panel. Stack date/time fields when
phone width or enlarged text requires it, keep the club picker within the
card, and keep every action in normal scroll flow. No repeated court watermark
or new brand artwork is added. Evidence:
`output/chat-plans-premium-20261215/`.

Next match uses the same navy sheet finish with the approved calendar icon,
a compact match heading and separate team/league context. Group scheduling
fields under Matchup, When and Where using transparent fieldsets rather than
stacked blue panels. Keep the venue time zone visible, date shortcuts quiet,
and reuse-last actions beside their related fields. The Save action stays in
normal scroll flow, with the existing re-reply notice visible when editing.
Preserve native date/time sizing and allow shortcuts to wrap as text grows.
This treatment is scoped to Next match; results use the dedicated finish below.
Evidence: `output/team-match-editor-premium-20261215/`.

Availability and assignment-response filters in Next match use quiet navy
selection rows, with royal depth and a restrained lime edge only for the
selected choice. Keep factual totals aligned without separate colored boxes.
Let assignment actions move below the player's name/details when space or
text size needs it. The player's published court and partner get one distinct
ticket with a fine ice sideline. Keep shared lineup/tactics sections directly
on the sheet, and preserve the difference between availability and assignment
confirmation. Ready/confirmed colors follow existing states, with no inferred
progress. Evidence: `output/team-match-responses-premium-20261215/`.

Lineup editing uses one restrained navy card per court, with a fine ice
sideline and readable player pickers. Keep replacement actions beside their
related player and removal quiet and rose. Compact the editor's readiness
summary while retaining all warnings and facts. Available teammates and
tactics sit directly on the sheet. Publish review uses fine state accents
and existing Updated/New/Removed labels, with current and previous players
separated and unchanged courts expandable. Keep Save private, Publish and
Back actions distinct and reachable in normal scroll flow. No watermark or
new artwork is added. Evidence: `output/lineup-editor-premium-20261215/`.

Replacement choices use one current-player/partner ticket followed by quiet,
divided rows. Let long player names wrap, keep eligibility text beside the
name, and retain a clear Choose or Review action. Swap review groups each
court's Before and After lines with a fine ice sideline, giving the proposed
assignment stronger type. Keep Apply and Back in normal scroll flow and keep
the private-plan explanation visible. Blocked swaps should show their actual
reason once. Empty and retry states share the same surface; no invented player
awards or availability are added. Evidence:
`output/lineup-choices-premium-20261215/`.

Team results shares the Match Day heading and navy sheet, using the existing
approved tournament/results feature icon. Team record is one aligned row of
facts without nested boxes. Give each match one restrained card; emphasize
the actual team tally and separate the player's own court with an ice
sideline. Keep scorecard actions full width when labels need room. Court
entry uses consistent cards and a legible Us/Them set grid; all numeric fields
remain at least 16px. The enclosing form and court list stay transparent.
Preserve rose invalid-player borders alongside the duplicate-player message;
the ordinary field border must not override that validation feedback.
Keep defaults, participant-only corrections, retries and explicit chat drafts
distinct; decorative states must not imply a score is approved or published.
Evidence: `output/team-results-premium-20261215/`.

Practice empty states must stay on the sheet, with no square filled panel or
inherited shadow. The shared parity rule `section:not(.website-ui section)`
can override a single empty-state class; use the owning dialog and section
class together. Check the rendered background, image and shadow rather than
assuming a transparent declaration wins. Upcoming/Earlier/Cancelled remain
three equal, aligned targets at 320/390px and standard/enlarged text sizes.
Use a quiet royal selection with a lime edge, without repeating the court
inlay inside filters. Keep Refresh in the heading, Create practice prominent,
and website-only utilities under More options. Creation and sign-up sheets
share this typography and spacing; roster filters use the same state cues.
Cover captain/player empty states, creation, saved practice and sign-ups in
visual checks before describing the practice journey as reviewed. Evidence:
`output/practice-chat-quality-20261215/`.

Chats has one + New entry point for a private chat/group, team creation and
joining by invite. Keep Contacts directly available beside it. The choice
sheet uses the same navy depth as conversation settings, quiet divided rows,
approved topic-specific icons and short descriptions. Do not wrap choices in
separate blue panels or repeat the court inlay. Preserve keyboard focus cues
and let larger text scroll naturally. Close/Escape and cancelled setup return
to New; Contacts returns to its own trigger. Keep the inbox query and sort
preference intact, and update setup/invite instructions when the path changes.
Evidence: `output/chat-start-menu-20261215/`.

Keep membership and personal visibility in Manage chat for first-party native
player/group conversations. Do not duplicate Hide, Remove or Leave/Delete in
the expanded conversation settings. Keep icon editing, invite-link controls
and message safety accessible there, with a short pointer to Manage chat.
Eligible Leave/Delete actions precede long member lists, retaining the quiet
rose treatment and explicit review. Direct chats keep personal hiding only.
Use the existing settings action icon beside Manage chat. Preserve the trigger
focus across Safari modal cancellation and an authorized member refresh; a
late refresh must not take focus from another room or dialog. Evidence:
`output/chat-management-paths-20261215/`.
