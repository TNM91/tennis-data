# Youth safety for player connections

## Local candidate and launch policy

Keep individual practice available to teens. Reserve personal connections, private messaging, unmoderated groups and meeting arrangements for adults across Free and Pro. Use a separate, supervised school or team space for teen communication once supervision is working. A paid plan, roster spot, contact match, verified email or captain role cannot establish age.

The local app asks for an age range before email signup and checks returning accounts before opening personal features or acting on an incoming link. A private, account-bound record stores the range, decision time and review flag. No birth date is requested. A paid membership never overrides a restriction. These changes are local. Production and the version under Apple review still have their previous behavior.

### First question

> **What’s your age range?**
>
> We use this to set your privacy and communication options.
>
> Under 13 · 13–17 · 18 or older

Use three equally prominent choices with no default. Allow cancel and use a separate Continue button. Ask before requesting a new account’s personal information. For existing members, protect inbound and outbound contact before asking at the next sign-in or social action. Keep reporting, blocking, leaving a chat, support and account deletion available even if the person declines.

| State | Access policy |
| --- | --- |
| Unknown, declined or conflicting signals | Restrict discovery, new contact, private chats, invitations, event sharing and location access until resolved. Never upgrade access on a failed check. |
| Under 13 | For a general-audience launch, stop self-registration before collecting email, phone, contacts or location. For an existing account, restrict data use and route it to a trained privacy lead for prompt handling of existing information, including deletion or appropriate consent. |
| 13–17 | Private solo drills with session-only progress and a family link. Hold chat, contact matching, unsupervised groups and player meetups until a supervised path exists. No public roster, location, routine or contact information. |
| Adult, with the required assurance for the feature and region | Mutual connections and ordinary player tools. The other participant’s restrictions still apply. Adult status alone confers no access to a teen. |

Self-declaration is a signal. Never label a self-declared user a verified adult. Evaluate platform age signals before enabling higher-risk actions. Store the minimum decision and its basis privately, avoid retaining birth dates or ID images, and prevent quick retries, reinstalls or profile edits from overriding restrictions. Provide a private correction process. Never show an age badge to other players.

The [FTC’s COPPA FAQs, sections D and E](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) explain neutral screening and how audience and knowledge affect obligations. Confirm the audience analysis separately for Schools and the general app. Have youth-privacy counsel review age assurance, consent, existing accounts, retention, incident reporting and launch regions before collecting ages. Evaluate [Apple’s age assurance options](https://developer.apple.com/support/age-assurance/) alongside the Android approach.

## Private coach invitations · local 480 candidate

The native app and invitation link both check the signed-in player and the stored coach before returning a personal preview, reserving acceptance or completing a previously interrupted connection. Both need a confirmed email, an adult age selection, no pending account review or deletion, and no block in either direction. The response never identifies which check failed or which member was affected. A school or guardian link does not authorize a private coaching relationship.

An athlete aged 13–17 opening a link sees a private explanation. Family links appear only for an existing or pending school connection. Any open drill stays in place. Changing accounts during the age question discards the invitation. A denied recheck clears the preview.

Existing private relationships use the same two-account check for chats, linked assignments, assignment calendar feeds, badges and coaching alerts. Recheck at delivery even if a job has already claimed a notification. An explicit access denial on refresh, send or read clears the open conversation and draft. Temporary service errors keep the draft. A device can still show previously downloaded content until its next check. Previously delivered messages or calendar exports cannot be recalled. Blocking and safety reports must remain available. These age selections are self-reported.

Coach priorities filter linked records before counting assignments. Private coach observations, self-assessment shares and practice plans started from an assignment require the same pair check. Withdrawing an existing share does not require the other person to qualify. The personal assessment history stays separate from sharing.

**Release dependency.** Keep the paired API and these migrations out of the 479 rollout. Include `20261227000500_private_coach_connections.sql`, `20261227000600_existing_private_coaching.sql`, `20261227000700_private_coach_insights.sql` and `20261227001300_prior_coaching_safety.sql` in the same release. An unscreened member who only has build 438 or an older Android client cannot complete this check. Before activation, test the upgrade path on both platforms using synthetic older accounts. Rehearse the changes in order before deploying the API. The API needs the new service-only function and fails closed if it is unavailable. Check anonymous and authenticated roles cannot call it. Never backfill an adult decision from an existing account, subscription or roster.

**Earlier coaching messages.** After screening, a restricted member can report or block a sender from a prior direct coaching conversation. This covers the interval between the first chat cutoff and the earlier of the account’s recorded decision and the coaching rollout. The original cutoff still applies to other chats. The list shows sender, time and available safety actions for up to 60 incoming messages. It never displays message bodies. A report shares the selected message privately with the safety team. Neither reading nor reporting reopens the chat.

**Combined rehearsal from build 478**

Run `supabase/operations/verify-coaching-upgrade-baseline.sql` as a read-only check first. Look for `ready_for_rehearsal = true`. The result checks the migration version, account deletion, school ID mapping, calendar permissions, six tables with row-level security, six server-only functions and eight conditions the upgrade changes. If any check fails, investigate the reported column before continuing. This check never applies migrations.

If the partner practice changes for 479 have not shipped, use `node scripts/rehearse-coaching-upgrade.mjs` from the repository root to generate a rollback-only check for the two 479 migrations and all ten 480 migrations in order. Run the complete generated file in one session after confirming the intended project. It makes no migration history entries. It tests an empty school registry path and stops before any change if an existing school office requires a verified ID. Never remove an office to make this check pass. If the baseline advanced or school records need mapping, prepare a new rehearsal for that state.

Expect `TIQ_480_ROLLED_BACK`, version `20261227000200` and both readiness values true. A successful rehearsal leaves the live service unchanged. Before activating the new permissions, check installed app upgrades for both members of an existing coaching pair. On older clients without an age screen, private coaching will be unavailable for an undeclared member. Test adult, teen and deferred choices separately, including recovery of existing memberships.

After an authorized install, run `supabase/operations/verify-coaching-release.sql` on the target database. Stop if `ready_for_devices` is false, missing or the query errors. It checks permissions, restrictive policies, write guards, coaching predicates, historical reporting and account erasure without returning personal data. A pass allows device testing. Keep activation on hold until the device checks pass.

**Local upgrade checks**

- In the native worktree, build the mobile shell first. Set `COACH_PAIR_BROWSERS=1` for `npx vitest run lib/__tests__/native-ios11-rehearsal-db.test.ts -t "upgrades the same legacy"`. This connects WebKit and Chromium to the same in-memory database through the family API. It tests both upgrade orders, a deferred decision, a teen opening an old invitation and reporting a prior message, and simulated membership management. The test uses fictional users and prevents external network requests.
- Run `npx vitest run lib/__tests__/native-ios11-rehearsal-db.test.ts lib/__tests__/existing-private-coaching-db.test.ts`. The in-memory rehearsal preserves an existing assignment, upgrades the pair in both orders and checks account deletion readiness after each migration, rollback and reapplication. Keep the coaching view private. Public views also change the audited column list. Calendar feeds use scoped service-only functions.
- After building the mobile shell, run `node scripts/verify-native-account-upgrade.mjs`. WebKit and Chromium use the iOS and Android membership adapters with fictional sessions and store responses. Check that deferring, a failed age lookup and a youth selection keep the main navigation closed. Restore and management must remain reachable without starting a sale or automatically restoring anything.
- Before rollout, repeat on installed upgrades with test store accounts. Confirm a purchase belongs to the signed-in member, restore it and verify that membership never overrides age restrictions. These local checks do not exercise signed transactions, a real app update or a hosted calendar feed.

**Scope.** The database rechecks both accounts when accepting, attaching or reactivating. It preserves unlinked roster entries, pauses, revocation, unlinking, existing history and account deletion. It does not retroactively close pre-existing private chats for people who have never seen the age question. Test historical thread access, message delivery and alerts separately before ending legacy access. Keep reporting and blocking available.

## Schools family links

1. Operations verifies the school and designated official using district confirmation or a callback to a published school number. Keep evidence and season dates in the restricted staff process. In **Admin → School setup**, search by the school's permanent ID. After activation, open **Manage coaches → Authorize coach** and confirm the official's existing account email, team and season, end time and approved tools. This grants the ability to request family links. A coach cannot approve their own appointment.

2. The official checks the relationship against school records. In **Account settings → Schools · Family links**, they enter two existing verified account emails and attest to the check. The official, athlete and guardian must be separate accounts. Make sure the request goes to the right family before proceeding.
3. The teen opens **Schools · Family links** from **Your practice**. They can decline or approve. Only after approval can the guardian see the request in their own account settings. The guardian can decline or confirm. Both parties see masked account hints. These are in-app requests. No text, email or push notification is sent.
4. Pending links expire after seven days or at season end, whichever comes first. Any participant can end an active link. The link also stops working if an account loses eligibility, the school office is suspended or the season ends. For a staff departure or disputed relationship, suspend the office immediately and review the affected links before authorizing a new official.

An active link opens the selected program's supervised schedule and updates. It grants no private messaging, personal team access, score history, contact list, live location or access to the other account. The fictional Schools demo remains isolated. Operational verification of a relationship and legal consent for particular data uses are separate decisions.

## School dashboard in the local 1.1 candidate

Each appointment is for one program and season. A new season or staff replacement requires a new appointment. Never reuse an office ID or extend an expired term. Only eligible adult admins independent of the school can manage it. Staff have no self-service or delegation. Optional coaching, scheduling, announcements and Match Day permissions start off. Family link requests are included in every appointment.

Use **Edit access** to update permissions or shorten an active term after rechecking authorization. Choose **Suspend** immediately if necessary. Suspension blocks the office and linked access. Before using **Restore access**, review prior family links because eligible links may resume. Stale edits fail, so reopen setup and review the latest record before trying again. The receipt prefix identifies an entry in the private setup log, which records the operator, scope, action, selected method and changes without contact emails or free-form evidence. The interface hides records when the tab is hidden. No verification messages are sent.

| View | Permitted actions | Limits |
| --- | --- | --- |
| School staff | Open the school from Family links. With permission, schedule or cancel a practice, match or meeting, and independently post or withdraw preset updates. | One appointment's linked families only. Aggregate replies and acknowledgments on Schedule. Only explicitly shared Going replies appear individually in lineup planning. No recipient picker, text field, directions or photos. |
| Guardian | Open School tennis in My Lab or select the athlete in Family links. Respond to an event, acknowledge an update or change athlete RSVP permission in Access. | One shared reply per athlete and event. Acknowledgments are per guardian. The last reply shows who responded by role. |
| Athlete | Go to Your practice → Schools · Family links → Open dashboard. Read the same schedule and team updates. | Replies start off. All active guardians for that athlete in that program must allow RSVPs. No written replies. |

The dashboard reads the next 40 events and up to 20 announcements from the past 14 days. Posts stay in the app. The window limits what the app displays. It does not delete records. Decide retention and test purging before a real pilot. Revocation prevents new reads and writes. The app clears the open dashboard on backgrounding and rechecks on return, tab changes and actions. A foreground screen can show its previous view until refresh. No new background polling or push delivery is wired up.

Use synthetic families to verify concurrent edits, staff rights changes, account holds, unlinking and school suspension. Test the calendar time zone, the announcement receipt count and the absence of other families' details. This pilot has no individual coaching threads. Existing personal team and player messaging remain unavailable to teens.

### Supervised practices

A school needs to authorize coaching separately. The dashboard shows a team plan and team award to every linked family when coaching is enabled. There is no posting to personal trophy cases, public profiles or chat. A verified official with coaching access uses **Open practice** or **Recent practices** to work with the session. They can set 1–10 courts, 60–120 minutes and a focus. An on-device rotation preview uses the expected group size until at least two athletes are marked present, then uses the codes of those present. It supports up to 125 participants and never changes anyone’s attendance automatically.

- **Individual records** start off. Each active guardian has a separate choice under **Access**. All must agree before staff and the linked family can see that athlete’s records. This is separate from permission to reply to events. Families can see only their own athlete. Re-enabling sharing can reveal earlier records within the current window. Access changes do not delete history.
- **Attendance** opens 30 minutes before the scheduled start. Check the code on the athlete’s screen. The masked hint and code help find an athlete and confer no access. The code can change if the earliest link ends. Never rely on a code alone for identity verification. No RSVP is treated as proof of attendance.
- **Feedback and awards** use fixed choices. Coaches may assign a solo drill at check-in or later. Coaching cues and player awards require attendance and the practice start. A correction away from present clears both. A team award is possible from the start. All linked guardians can view the same personal update as the athlete.
- **Recent practices** shows up to 20 sessions from the past 14 days. Cancellation, suspension, loss of access and expired sessions must all reject further operations. Record updates are revision checked. Test conflicts and link changes on separate devices. A coach should refresh after a roster change.
- Before real use, obtain school authorization, review data handling and retention with counsel, and test role separation with synthetic accounts on a staged backend. The pilot keeps coaching inside the authenticated school program.

### Supervised drill check-ins · local 480 candidate

Open **Schools → Schedule → Recent practices** and choose a session that has started. The school coach assigns a solo drill on the practice roll. Individual records must already be shared. Each linked guardian can allow one check-in for that particular drill. RSVP permission is separate. The athlete can still open the drill steps if check-ins are off.

The athlete can choose **Completed** or **Need help** once. On the practice roll, the coach can jump to the next request for help before other check-ins. The only response to a help request is to review the drill at the next team practice. Completed drills also allow a preset repeat or recognition cue. The coach confirms the practice code before sharing. This does not schedule a session, send a notification or start a personal conversation.

The athlete, linked guardians and authorized school coach see the same dated updates when all permissions are active. Turning off a drill check-in hides the exchange and stops new replies. Restoring all permissions makes it visible again. Stopping individual practice sharing also removes that guardian’s consent. Assigning a different drill clears the prior exchange and permissions for the record. Changing only attendance or awards keeps them. Previously loaded screens reflect changes on refresh.

Rehearse `20261227000800_supervised_school_drills.sql` before rolling out the family API. Verify revocation across devices, conflicting edits and the existing practice flows on older apps. Use fictional accounts. The fictional team walkthrough and the authenticated Schools workspace are separate.

### Family activity · local 480 candidate

Guardians with an active school link can open **Schools → Schedule or Access → Family activity**. Choose the athlete’s school workspace first. This requires a signed-in account and is separate from the fictional team walkthrough.

- **Review** lists undecided drill check-ins. **Keep off** moves a drill into **History** without allowing replies. Guardians can change their own decision later. All active guardians must opt in. A replacement drill requires a fresh decision.
- **History** includes reviewed drills, cues, medals and permitted check-ins and responses from the most recent 20 practices within 14 days. **View practice** opens the session. Revoking record access hides that athlete’s activity. A stale decision requires a refresh.
- **Communication settings** opens the existing permission controls for athlete RSVPs, practice records and other school access. School badges affect only the Updates count for this workspace on this device. They do not mute messages, send notifications or change permissions.
- **Report a safety concern** works even when practice records are off. The guardian confirms a category. A second submission for the same link and category does not open another case while one is pending. The reporting guardian can see the pending category. The athlete, other linked guardians and coach do not receive the report.

### Private school safety dashboard · local 480 candidate

Open **Admin → School safety → Open safety dashboard** or use the link in **Team Chat Reports**. The service checks the current admin role and adult account status on every request. School officials, athletes and guardians are excluded from reviewing their own schools across every team and season, including expired offices and ended links. The permanent school ID determines affiliation. The same restrictions apply to automated alerts.

- **Reports** lists open cases, 20 per page, oldest first. The case reference is the first eight characters of the report ID. **View email** records the disclosure in the database before returning that guardian’s address. It hides after a minute. Switching accounts, hiding the tab or selecting **Hide details** clears the view. Follow up privately, then confirm **Mark reviewed**. Closing a report never changes anyone’s permissions. Refresh if another reviewer has already closed it.
- **Links** counts schools with paused accepted links, requests waiting for the athlete or guardian, or requests that expired within the last 14 days. Requests expire after seven days. Ended links and expired seasons are excluded. These are counts per school, without names, contact details or individual choices about optional sharing. Only the athlete and guardian can approve their link.
- **History** shows 30 days of report receipts, accepted email alerts, disclosures and completed reviews. The timeline distinguishes your actions from those of another reviewer. The disclosure records store a report ID, reviewer ID and timestamp, with no copy of the address. This display window is not a deletion policy. Ending a link preserves reports. Deleting a family row cascades to its cases, disclosures and alerts.

### Verified schools and escalation coverage · local 480 candidate

Before rollout, define independent coverage, escalation and retention. Verify erasure, access denial, cross-device revocation and existing practice consent with synthetic accounts. Rehearse `20261227000900_school_guardian_activity.sql` and `20261227001000_school_safety_dashboard.sql` after the supervised drills migration. The latter removes access to the pilot list of guardian email addresses.

1. In rehearsal, apply `20261227001100_verified_school_ids.sql` and `20261227001150_school_setup.sql` in order. Make the matching setup API and dashboard available before activation. In **Admin → School setup**, search for the verified institution first. Register each school once with a permanent ID of 3–16 uppercase letters, digits or hyphens, starting with a letter or digit. Reuse the ID across seasons, programs and spelling variants. Verify separate institutions with identical names independently. Never infer identity from a name or email suffix.
2. Under the correct school, choose **Match existing teams**. Compare every historical appointment against independent records. Stop if the masked hint and office reference are ambiguous. A match is permanent. Verify all assignments and the zero unmatched count before applying `20261227001200_school_safety_escalation.sql`. It stops if even one office lacks a school ID. Refresh setup after activation to open coach and reviewer controls.
3. In **Reviewers**, assign two different eligible adult admins with confirmed account emails to primary and backup shifts. End times are local to the operator's device. Duty is global across eligible schools. An admin cannot assign or change their own shift. The registry counts independent reviewers per school, excluding current and past affiliations. Check each school after staff or duty changes and before shift expiry. Assigning duty is separate from granting the admin role or enabling delivery. Never test live delivery with a family’s account.

4. Keep `SCHOOL_SAFETY_ALERTS_ENABLED` off until the duty roster, sender domain, delivery, failure response and manual monitoring are verified. The server needs `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` and `RESEND_API_KEY`. The sender uses `TENACEIQ_EMAIL_FROM` or the TenAceIQ notifications address. The scheduled route accepts only the cron credential. Give selected reviewers the private dashboard URL and agree how they will handle coverage gaps.

The proposed schedule runs at minute 7 each hour. It prioritizes reports still open after 24 hours for a different reviewer, preferring a backup. The initial alert prefers a primary. Each stage sends at most one generic email per run covering up to 100 reports for one eligible reviewer. A conflict, expired duty or lost account eligibility excludes that reviewer. No school, family, contact address, category or report reference appears in the message body. Provider acceptance does not establish delivery, reading or completion. A human must follow up privately and close the report.

The dashboard flags overdue cases even with email off. A missing reviewer or failed send returns HTTP 503 with aggregate status only. Monitor these failures and arrange coverage manually. A ten-minute lease limits overlapping claims. Failed delivery uses the same provider key on retries to the same reviewer and waits roughly one, two and then six hourly runs between attempts. Refresh the queue after a coverage change. Keep checking during outages. This is not an emergency service.

At deployment the proposed schedule adds 24 route invocations daily. With alerts disabled it skips database and mail calls. Enabled, it performs 48 claim checks daily and up to 48 acknowledgements and mail requests with a sustained backlog. Idle runs send nothing. Each enabled run has a 60-second limit, with at most six sequential network operations bounded to six seconds each. No new paid service or live schedule is enabled by the local change.

### Supervised lessons and family controls · local follow-up

This change is prepared locally. Migration `20261227001400_supervised_lessons.sql` follows the existing coaching migrations. The earlier rollback rehearsal and its release checks cover only the preceding schema. A live rollout needs a separate rehearsal of this additional migration.

**Independent lessons** begin with an authorized operator in School setup → Set up supervised lessons. The operator confirms the instructor’s identity and credentials, the ages of all three people, and the guardian relationship in person or against verified records. They must be separate from the participants. The app checks confirmed accounts and matching age bands, plus primary and backup safeguarding coverage at setup. It stores the check method and confirmations without collecting copies of identity documents or dates of birth. The checks depend on the operator performing them. General age declarations remain self-reported.

The athlete must be 13–17. The athlete approves first and the adult guardian confirms second. An appointment covers one instructor and one family for up to 180 days. Scheduling is limited to lessons. Individual practice records require guardian permission and each drill check-in has its own permission. Replies use fixed choices. A lesson never gives permission to use personal coach chat or to enroll another family. Unlinking, suspension, expiration or a block within that lesson ends access. A new term requires fresh verification and approvals.

**School questions** allow a coach with announcement access to choose a practice question. The same choices appear for the team for 72 hours. A guardian can vote for a family. An athlete can vote once all linked guardians agree. Turning permission off clears the athlete’s current vote. Coaches receive totals only. Small groups can still make responses inferable. Keep questions limited to tennis skills.

**Guardian controls** are in Family links → Open dashboard → Access. Guardians can review permissions, practice activity and private reporting options. The schedule shows new feedback for eligible practices from the past 14 days, up to 20 at a time. Notices refresh in the app and do not use texts, email or push. Reading a notice clears only that guardian’s copy of that revision. Muting badges does not change permissions.

**Local QA** uses synthetic accounts. Set `SCHOOLS_WEBKIT=1` after running `node mobile/scripts/build-bundled.mjs --first-party-preview`, then run `vitest run lib/__tests__/school-safeguarding.test.ts --pool=threads --no-file-parallelism`. The browser fixtures call local route handlers against a disposable database. They substitute authentication and transport. Verify real sign-in, session changes, expiry, report delivery, and cross-device visibility in isolation before using real families.

## School Match Day

- **School controls.** The verified staff appointment needs Match Day permission. Scheduling and coaching grants alone do not grant lineup or scoring access. The server accepts structured match actions only for a team match in the selected program. No opponent names, contact details, free text or private messages are needed.
- **Guardian controls.** Match records start off, independently of practice records and replies. Every active guardian for the athlete in the program must opt in. Families see squad totals. Only a linked athlete and their guardians can see that athlete’s courts and personal record in the family view. The response omits partner identities and staff roster handles. Staff use codes and account hints to find eligible athletes. Verify against the school roster before assigning a court. A code does not prove identity.
- **Withdrawal.** One guardian can turn sharing off. Individual records disappear on the next successful read. New assignments and scoring involving that athlete stop, and the staff view no longer provides the athlete’s code. An authorized official may substitute before play or remove an unfinished court after confirmation. Scores already recorded stay in the program and earlier individual results can reappear if consent is restored. Review retention and deletion with the school before rollout.
- **Scoring.** Varsity and JV share ten physical courts and one player pool per match. Up to 40 assignments can be played in successive rounds. Scoring opens at the scheduled time. The last game can be reversed. A completed court can only be reopened if the court and players are free. A match requires at least one court and all courts finished before finalization. Finalized scores count once by squad, with individual records based on courts. Reopening removes the match from all records until the next final. Changes close 14 days after the scheduled start or earlier if appointment access ends. The schedule shows up to 40 recent matches.
- **Refresh.** Family views offer manual refresh and an optional 15-minute session, up to 15 additional reads per follower at one-minute intervals. Requests stop on exit, finalization or a failed check. No background polling or push is required. Verify revocation, app backgrounding and stale-score recovery on physical devices before release.

## Season hub

The hub is part of the signed-in Schools preview. Opening it makes one authenticated request for the selected appointment. The service derives the role from the account and its active links. It accepts no athlete, roster, date or role override. There is no scheduled report, stored snapshot, message or export.

- **Team and player records.** The report uses finalized, uncancelled matches for this appointment. Squad records count team matches. Singles, doubles and individual records count courts. The five latest squad scores open the original Match Day view. The player view compares two groups of five courts once ten are available. Courts within the same match have no completion timestamps and are ordered by court record ID.
- **Partners.** Only authorized staff see pair records. Both players must still have match sharing enabled by all linked guardians. Up to three partners appear per player, ordered by courts played together, then most recent match. Revoking permission removes pair details on the next read. It does not rewrite finalized team totals or the other athlete’s own court result.
- **Practice history.** Only the last 14 days of uncancelled practices count. Only explicit attendance marks count toward present or absent totals. Two or more marked absences enable a coach filter. No automatic warning goes to anyone. Practice history, the latest assigned drill and awards use practice consent independently of match consent.
- **Coaching choices.** Suggestions use the team's final court counts. At least three courts in a format are required to suggest a focus based on losses. When both formats qualify, the higher loss rate guides the choice. Close team finishes can suggest pressure points. Otherwise the plan starts with serve and return. Staff must check and save any suggested change to the next practice. It uses the existing plan revision check.
- **Before rollout.** Test each school permission separately on a staged backend, including revocation, switching children, reopening results, sign-out and device backgrounding. Confirm family responses have no staff handles, account hints or partners and never return more than one athlete. Confirm the school authorization and guardian disclosures cover these summaries.

## Weekly coaching report

School staff open the report from Season hub. One authenticated read checks the current appointment and applicable roster permissions. Returning from a match or practice refreshes the report. It sends no messages and schedules no recurring jobs. The report uses the server time of the request for a rolling seven-day window and compares court results with the preceding seven days.

- **Match Day.** Only finalized matches count. Squad records count team wins, losses and ties. Court totals include singles and doubles. Unfinished matches appear oldest first for review. Cancelling a match removes it and reopening a final moves it back to follow-up.
- **Player progress.** The win-rate comparison requires at least two completed courts in each window. Only an increase appears. It does not change ratings or rankings. Doubles highlights require at least two wins together and more wins than losses in the current window. Reversing the two partners keeps one pairing. Both athletes must still have permission to share match records.
- **Attendance.** Staff see only authorized practice records. Two or more marked absences in the window link to the latest missed session. The roll looks up the full, current roster handle. If the link changes, it must not select another player automatically. Unmarked entries, cancelled practices and RSVPs do not count.
- **Planning.** Suggestions use the same practice rules as Season hub, with this week's finalized court counts. The next practice and team match are drawn from the coming seven days on the schedule. Opening a preview does not change the shared plan. Recheck permissions and record revisions on save.
- **Verification.** Rehearse the report migration after the season function. Use separate staff, guardian and athlete accounts on an isolated backend. Confirm that direct family requests fail and that non-week responses contain no weekly report. Verify one-permission programs, school suspension and withdrawal while viewing a profile or opening an attendance link.

## Smart lineup planning prepared locally

- **Families.** For an upcoming team match, reply Going in Schedule. In Match Day, each linked guardian can share that reply for this match only. All active guardians must also permit individual match records. An athlete cannot authorize sharing. A reply change clears all approvals for that reply, even if the athlete later switches back to Going. Withdrawing match access clears the guardian’s approvals. Stopping reply sharing removes eligibility for suggestions on refresh and leaves any saved court in place.
- **Coaches.** Open the match from Schedule or Weekly report. Pick varsity or JV, court counts, scoring and a priority. Check squad eligibility and match the full player code with the athlete before saving. The school decides eligibility. The planner and manual assignment tools enforce the coach’s season roster settings when saving.
- **Suggestions.** Only finalized results for this school appointment count. The preview considers up to five recent courts, singles and doubles records and previous partnerships. More playing time prioritizes fewer completed courts, regardless of duration. The preview shows available players and excludes existing assignments across both squads. Player changes, court swaps and setup changes remain on the device until a coach confirms.
- **Verification.** Rehearse migration `20261224001500` after Match Day and the reports. Check two guardians, a changed reply and a concurrent assignment between preview and save. The server rechecks appointment, permission, match start, revision, players and courts before adding all lines together. No partial batch should remain. Test ten courts and 125 athletes, a small phone, large text and VoiceOver. Confirm that family responses contain no other players’ handles or individual results.

## Squads and substitutions prepared locally

- **Season roster.** Staff with Match Day access can open Manage squads from Schedule or Match Day. Only athletes with active match permissions appear. Existing players default to Both for continuity. Varsity and JV restrict new assignments. On hold excludes an athlete from both squads. Up to 32 selections can be saved together. Edits never erase a saved court or historical result. Staff should review existing assignments after a change.
- **Match lock.** A single lock covers both squads for the selected fixture. Staff can unlock for changes. Scores and guardian privacy choices remain independent. Locking checks squad and match access again. A manual assignment can be locked without a shared reply. An absent shared reply prompts a check and does not reveal how a family responded.
- **Cover.** For upcoming matches, refresh to see unconfirmed or ineligible positions. Recommendations use eligible, unassigned players with a shared Going reply. They weigh format results, partner history and season opportunities. A coach must confirm the substitution. It keeps the court, squad, scoring format and other partner. If both doubles positions need eligibility fixes, edit the whole line. Families can refresh Match Day to see their own assignment. Locking the lineup makes the update available to them in Schools.
- **Verification.** Rehearse `20261224001600` after the lineup migration. Include a stale batch, a locked manual edit, a locked bulk save, a late change to a reply, a blocked substitute, scoring while locked and both families refreshing after a replacement. Verify teen and guardian accounts cannot read the roster, set eligibility or change the lock.

## Jersey numbers and court notices · local preview

- In Manage squads, approved staff can add, change or clear a number from 0 to 999. Each number is unique within that school roster. Use the Match Day code to verify the athlete. Numbers are optional and grant no access. The coach can search by number, including #17. A family with match sharing sees only its athlete’s number.
- Lock an upcoming lineup to show in-app notices on Schedule and Updates. No email, text, private chat or push is sent. New, changed and removed assignments link to Match Day. An unlocked match shows no notices. Refresh after locking again to see changes. Unchanged assignments retain their receipts.
- One active guardian can acknowledge the current notice for the family. Athletes can read it. Confirmation never changes availability, reply sharing or attendance. The coach can check reviews by current position and jump to the court. Former players receiving a removal notice do not appear in that count.
- Rehearse `20261224001700` after the squads migration. Verify duplicate numbers, a stale revision, an old notice after a partner change, withdrawn permission, an ended link, an unrelated guardian and a cancelled match. Confirm a coach can see a review state without a guardian name and that a family cannot see the roster or anyone else’s number.

## Match Day check-in · local preview

- Check-in runs from two hours before to six hours after the scheduled start on unscored, assigned courts. Use the server clock. Staff can refresh the court list manually. No new polling, GPS, free text, direct messaging or push notifications.
- Match record sharing is required from every active guardian. The athlete can read only their own check-in. A linked guardian or authorized match coach can mark Here, Running late or Can’t play, or clear the check-in. This changes neither the RSVP nor the guardian’s court receipt. The RSVP permission does not grant athlete check-in rights.
- A court is ready when all assigned positions are checked in. Coaches see unavailable players first, then late players and unresolved courts. Review substitutions before the start using the existing shared Going pool. Unlock a locked lineup before changing a player. Once play is scheduled to begin, use Edit or substitute on a court without a score. No automatic player swaps.
- Rehearse `20261224001800` after the court notices migration. Use different synthetic families for doubles partners. Verify an old save or substitute suggestion fails after a new check-in, revoking match access clears that athlete’s status, a substitute starts fresh and the other player keeps their status. Scoring clears the court’s check-ins. The server rejects check-ins outside the window, after play starts on a court or if the event is cancelled.

## Local safeguarding rehearsal

Run `npm test -- --run lib/__tests__/school-safeguarding.test.ts` from the project root. This creates an in-memory database with fictional accounts and runs the mobile and admin request handlers. It checks two-guardian consent, appointment limits, one supervised check-in and response, revocation, private reporting, suspension, independent review, escalation after 24 hours and closure. Only fixture dates advance. A local stub captures notifications without delivering mail.

For the optional phone walkthrough, use a workstation with Playwright WebKit installed. Run these commands in PowerShell from the project root.

```powershell
node mobile/scripts/build-bundled.mjs --first-party-preview
$env:SCHOOLS_WEBKIT = '1'
try {
  npm test -- --run lib/__tests__/school-safeguarding.test.ts
} finally {
  Remove-Item Env:SCHOOLS_WEBKIT
}
```

Each role opens in a separate WebKit session. The walkthrough starts at Family links and uses the mobile screens and a fresh local preview's styles. It checks that a reply already open when permission changes cannot be sent, that the athlete and coach lose access to activity after unlinking, and that the private report remains available to an independent reviewer. The test supplies fictional sessions and routes requests locally. Verify real authentication, app backgrounding, notification delivery and cross-device behavior on staging before a pilot.

### Local checks for supervised lessons

Run `npm test -- --run lib/__tests__/native-ios11-rehearsal-db.test.ts -t "rehearses partner practice"` in a disposable checkout. The in-memory test rolls back the original 12 migrations, installs that baseline locally, and rehearses the extra lesson migration in a separate transaction. It compares the previous family and school functions, grants, account erasure and queue checks after rollback. It then installs the lesson migration only in memory. No live database connection is used.

The read-only query in `supabase/operations/verify-supervised-lessons.sql` checks family permissions, trigger bindings and table access. Run it alongside `verify-coaching-release.sql`. The earlier check alone cannot establish readiness for lessons. Neither query checks whether a real instructor has been vetted.

For an optional Android walkthrough, start the offline `com.tenaceiq.schoolprobe` test WebView in a disposable emulator, set `SCHOOLS_TEST_EMULATOR` to its emulator serial and run the WebKit walkthrough above. The Android athlete and WebKit adults use the same simulated sign-in and local API. The school test exercises a family vote and drill help request. The independent test starts with operator verification, then saves a one-court lesson plan. Both check permission withdrawal during a response, matching feedback, badge preferences, a private report and unlinking. Clear the test variables afterward. The offline WebView does not test native app installation, real sign-in or notification delivery.

## Rollout checklist

- Coordinate the app, API and database release. Rehearse migrations `20261224000500` through `20261224001800` on an isolated database with the actual roles, grants and policies. Use synthetic accounts. Verify both private account reads and denials through the deployed API, including notification dispatch and legacy calendars.
- Prepare a compatible app upgrade and test the update path before enforcing the database rules. Old versions lack the age prompt. They cannot declare a range or complete new email registration under the new API. Existing accounts with no decision lose social access until they complete the check. Keep account access, purchase management, support and deletion available. Never mark existing members as adults by default.
- Assign a privacy lead to review restricted accounts and handle incorrect selections, age transitions and appeals. Do not change a saved range through profile edits or automatic retries. Use independent verification, a documented decision and restricted administrative access. Reassess active links on any correction. A self-declaration cannot establish identity or prevent misrepresentation on a new account.
- Test the protected path to report or block earlier player-chat activity without opening conversations. The list limits results to 60 historical incoming messages with sender and time. Support handles older reports. Confirm the monitoring and escalation process before rollout.

## Before enabling teen team chat

- Verify staff, roster membership and the guardian relationship. Require guardian approval. Start with team announcements and structured RSVPs. Keep coach communications visible to a linked guardian or another authorized adult. See [SafeSport’s electronic communications model, page 20](https://maapp.uscenterforsafesport.org/wp-content/uploads/2021/08/2025-MAAPP-Final.pdf#page=20).
- Prevent a team or group conversation from turning into private adult–teen contact through replies, removal of the supervisor, forwarding a link, changing roles, coaching invitations or switching workspaces. Pause communication if supervision lapses.
- Enforce the policy at the server for both sides, including reads, writes, existing sessions, old app builds, shared links, notification previews, calendar feeds and directions. Do not reveal that another member is a minor. Restrict access to rosters imported from phones or spreadsheets. An import grants no permission to message or share.
- Test with synthetic adult, teen, under-13 and unknown accounts. Cover each direction, mixed groups, stale links, blocked players, revoked guardians and offline retries. Confirm that help and reporting remain usable after a restriction.

## Reporting update prepared locally

Player chats can submit a private report and optionally block the author in one transaction. Team chat keeps its report-then-block flow. Both support **Safety of a minor**. Open youth reports appear first in the existing staff queue. A report is an allegation. It does not determine anyone’s age. Blocking hides posts and restricts direct chat. It does not remove someone from a shared event or team.

Before rollout, assign a trained queue owner and backup, define urgent escalation and response targets, and verify a monitored contact channel. Queue ordering alone does not alert a person. Review only what is necessary, restrict access, and follow a counsel-approved incident and evidence protocol. Never ask someone to copy or forward sensitive images. Check the full moderation flow against [Apple’s user-generated content requirements](https://developer.apple.com/app-store/review/guidelines/#user-generated-content).

Rehearse `20261224000500_player_youth_safety.sql` before deploying the API that uses its queue ordering and report function. Validate staff-only access, idempotent retries, old app compatibility and the report-to-review flow before distributing a new app build. No production change is part of this plan.
