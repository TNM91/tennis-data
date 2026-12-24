# Youth safety for player connections

## Recommended launch policy

Keep individual practice available to teens. Reserve personal connections, private messaging, unmoderated groups and meeting arrangements for adults across Free and Pro. Use a separate, supervised school or team space for teen communication once supervision is working. A paid plan, roster spot, contact match, verified email or captain role cannot establish age.

The current player chat service checks the account and email. The reporting patch below does **not** turn on an age screen, collect ages or verify guardians.

### First question

> **What’s your age range?**
>
> We use this to set your privacy and communication options.
>
> Under 13 · 13–17 · 18 or older

Use three equally prominent choices with no default. Allow cancel and use a separate Continue button. Ask before requesting a new account’s personal information. For existing members, protect inbound and outbound contact before asking at the next sign-in or social action. Keep reporting, blocking, leaving a chat, support and account deletion available even if the person declines.

| State | Recommended access |
| --- | --- |
| Unknown, declined or conflicting signals | Restrict discovery, new contact, private chats, invitations, event sharing and location access until resolved. Never upgrade access on a failed check. |
| Under 13 | For a general-audience launch, stop self-registration before collecting email, phone, contacts or location. For an existing account, restrict data use and route it to a trained privacy lead for prompt handling of existing information, including deletion or appropriate consent. |
| 13–17 | Private drills and progress. Hold chat, contact matching, unsupervised groups and player meetups until a supervised path exists. No public roster, location, routine or contact information. |
| Adult, with the required assurance for the feature and region | Mutual connections and ordinary player tools. The other participant’s restrictions still apply. Adult status alone confers no access to a teen. |

Self-declaration is a signal. Never label a self-declared user a verified adult. Evaluate platform age signals before enabling higher-risk actions. Store the minimum decision and its basis privately, avoid retaining birth dates or ID images, and prevent quick retries, reinstalls or profile edits from overriding restrictions. Provide a private correction process. Never show an age badge to other players.

The [FTC’s COPPA FAQs, sections D and E](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) explain neutral screening and how audience and knowledge affect obligations. Confirm the audience analysis separately for Schools and the general app. Have youth-privacy counsel review age assurance, consent, existing accounts, retention, incident reporting and launch regions before collecting ages. Evaluate [Apple’s age assurance options](https://developer.apple.com/support/age-assurance/) alongside the Android approach.

## Before enabling teen team chat

- Verify staff, roster membership and the guardian relationship. Require guardian approval. Start with team announcements and structured RSVPs. Keep coach communications visible to a linked guardian or another authorized adult. See [SafeSport’s electronic communications model, page 20](https://maapp.uscenterforsafesport.org/wp-content/uploads/2021/08/2025-MAAPP-Final.pdf#page=20).
- Prevent a team or group conversation from turning into private adult–teen contact through replies, removal of the supervisor, forwarding a link, changing roles, coaching invitations or switching workspaces. Pause communication if supervision lapses.
- Enforce the policy at the server for both sides, including reads, writes, existing sessions, old app builds, shared links, notification previews, calendar feeds and directions. Do not reveal that another member is a minor. Restrict access to rosters imported from phones or spreadsheets. An import grants no permission to message or share.
- Test with synthetic adult, teen, under-13 and unknown accounts. Cover each direction, mixed groups, stale links, blocked players, revoked guardians and offline retries. Confirm that help and reporting remain usable after a restriction.

## Reporting update prepared locally

Player chats can submit a private report and optionally block the author in one transaction. Team chat keeps its report-then-block flow. Both support **Safety of a minor**. Open youth reports appear first in the existing staff queue. A report is an allegation. It does not determine anyone’s age. Blocking hides posts and restricts direct chat. It does not remove someone from a shared event or team.

Before rollout, assign a trained queue owner and backup, define urgent escalation and response targets, and verify a monitored contact channel. Queue ordering alone does not alert a person. Review only what is necessary, restrict access, and follow a counsel-approved incident and evidence protocol. Never ask someone to copy or forward sensitive images. Check the full moderation flow against [Apple’s user-generated content requirements](https://developer.apple.com/app-store/review/guidelines/#user-generated-content).

Rehearse `20261224000500_player_youth_safety.sql` before deploying the API that uses its queue ordering and report function. Validate staff-only access, idempotent retries, old app compatibility and the report-to-review flow before distributing a new app build. No production change is part of this plan.
