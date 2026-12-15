# Chat ownership and membership

Shipped in **TestFlight 402**, assigned to **T1 / TenAceIQ Internal**. The backend migration and API are live. All 20 release gates and the 17-file signed-package comparison passed; physical iPhone acceptance remains separate. Apple’s selected public-review build is unchanged.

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
