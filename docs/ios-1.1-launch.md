# TenAceIQ iOS 1.1 launch

## Keep 1.0 independent

Apple received iOS 1.0 build 438 on December 22, 2026. The signed source was `ecdc5bc63`. Check App Store Connect for the current state and release setting. Preserve the submission, associated purchase items, reviewer accounts, notes and attachments. If the release setting is manual, release that specific build when Apple shows Pending Developer Release. If rejected, stop and resolve the issue. Confirm the live product page in the intended storefront before promoting it.

Prepare 1.1 separately. Apple requires 1.0 to reach [Ready for Distribution before creating a new version](https://developer.apple.com/help/app-store-connect/update-your-app/create-a-new-version/). Never reuse an internal-only IPA.

## Evidence and release scope

| Candidate | What it proves | Still to check |
| --- | --- | --- |
| 1.0 (438) submitted | Existing consumer version and reviewed purchase paths | Launch and sign-in against the release backend, store availability and receipt restoration |
| 1.0 (466) internal, `a08a69d99` | Paired TiQ branding, invitations with artwork, contact selection, exhibitions, roster import, availability and lineup tools | Send and revoke a test link on real phones. Test recipient routing with the app installed and absent. |
| 1.1 (467) internal, `9f6d6caea` | New invitation handoffs, report and block, age ranges, protected chat, family links, school schedules, guardian RSVPs, supervised updates, weekly coaching reports, squad eligibility, jersey numbers, lineup locks, substitution suggestions, guardian court confirmations and court check-ins | Test real devices and check review access before a signed distribution build |
| 1.1 (468) local preview | Verified workspace switcher, role-specific navigation and device preferences. School dates can appear in an adult’s calendar separately from exportable dates. | Verify a signed build on an iPhone with unrelated, staff, athlete and guardian accounts. Confirm a second school or child opens the correct record. |

Full first-party iOS only. Preserve **Free** and **Pro** access, the separately purchased league and tournament publishing options and existing receipts. Keep the fictional Schools walkthrough and tournament rehearsal in their designated test channels. The public update needs functional school tools with verifiable access. Keep new school pricing out of the listing until checkout and entitlement enforcement exist.

## Schools work before release

1. Verify staff appointments independently. Run a synthetic school pilot with an official, a teen athlete and a guardian using separate accounts. Check approvals, rejection, unlinking, expiration and suspension. Verify a fourth unrelated account cannot read or approve a request.
2. Verify the [guardian dashboard and posting permissions](player-connections-youth-safety.md#school-dashboard-in-the-local-11-candidate) in a staged program. Check that each family sees only their own athlete's RSVP. Test announcements, acknowledgments and a stale reply from a second phone. Keep adult-to-minor personal contact and contact suggestions disabled. Confirm access ends on removal, season end and account changes.
3. Test the 10-court, 125-player practice planner, attendance, supervised drills, cues and awards with synthetic accounts. Check the separate coaching permission, the individual sharing default and withdrawal by a second guardian. Test the independent Match Day permission, two-guardian consent, pre-play substitutions, score conflicts across devices and consent withdrawal during play. Confirm both squads share the same courts and athlete pool. Verify a final, reopen, game correction and second final change the season record exactly once. Open Season hub with each role. Verify a 125-player roster, team totals, court breakdowns, gated partners and the two-absence filter. Check that previewing a focus preserves the next practice settings until explicitly saved. In Weekly coaching report, verify a reversed doubles pairing counts once, a withdrawn link disappears, and a missed session opens the correct player. Test program suspension and reject family requests to the staff report. Confirm every real roster, message and result belongs to the selected school and season. No switchable demo identity may authorize access.
4. Review age assurance, consent, retention, privacy disclosures, app age rating and reporting operations with youth privacy counsel before onboarding students. A declared age range and a school match have limited evidentiary value. See [family-link operations](player-connections-youth-safety.md).

## Full 1.1 backend rehearsal

Build 467 is the internal baseline for the full 1.1 app. The TiQ-only branch tip `e375feb99` was parked before signing. Its CI run was canceled. Start from the full 1.1 source when preparing the next beta and recheck the release branch and unused build number.

Run `npx vitest run native-ios11-rehearsal-db native-account-api admin-team-chat native-player-chats-db --pool=threads --maxWorkers=1`. The combined test installs reviewed prerequisites and rehearses migrations `20261224000500` through `20261224002000` together, rolls them back, then reapplies their original files. It checks the account lifecycle, service permissions, school consent and revocation, teen chat restrictions, urgent reports, TiQ isolation, stale writes and cleanup.

The in-memory database uses a historical schema-only fixture, selected prior migrations, three helper stubs and synthetic accounts. Its pre-upgrade audit includes the two season tables added after the fixture. The test checks that the audit definition survives the upgrade unchanged and fails on unexpected schema drift. The HTTP bridge simulates identity and delivery. It runs the API handlers and database functions locally. No live emails, accounts or test rows are needed.

Before a device build, compare the actual target migration history with these prerequisites. In a separate test environment, verify account readiness before the upgrade, then run [the read-only SQL checks](../supabase/operations/verify-ios11-backend.sql) inside the rehearsal and again after installation. Check the actual API responses and email delivery with synthetic accounts. Keep production and the current App Store submission unchanged.

## Release gates

- **Compatibility first.** The new app checks `/api/mobile/family` on sign-in. The full TiQ update also requires `/api/mobile/first-party/tiq-performance` and `/api/mobile/first-party/tiq-progress`. Check all three signed-out reads and the signed-out progress write for HTTP 401 with `ok: false` before upload. These checks only confirm that the routes exist and reject anonymous access. Test authenticated reads, writes and error recovery on an isolated backend with synthetic accounts. Rehearse migrations `20261224000500` through `20261224002000` and all undeployed dependencies. Confirm the migration history before applying anything. Follow the [TiQ verification steps](native-tiq-performance-preview.md) for corrected matches, conflicts and private account copies.
- **Preserve 438 and Android.** Keep the current email provider, acceptance of terms and rate limits for older signup and returning login. An email request never changes age status. Test sign-in, settings, restores and both chat types on accounts that have never started screening. The first authenticated 1.1 session posts `screen` before opening the app or following an invite. It records an unanswered screen as restricted across devices. An age choice can be made once. Cancel, switch to an older app and verify that messaging stays restricted. Test a teen, a held account and an adult. Older clients cannot complete a pending screen. Use 1.1 to finish it. New TiQ tools and school roles require their own eligibility checks even for accounts that still use legacy chat. Retire the legacy communication path once all supported apps can screen.
- **Package.** Choose `first-party-full`, app version `1.1` and a fresh build number. Test an internal build first, then produce a new `app-store` export with `schools_beta=false`. Validate the IPA version, store channel, scope, artwork, entitlements and exact source. The internal group lookup still uses 1.0 build 272 as its reference. Check actual TestFlight availability. Do not submit a Schools beta export as a public app.
- **Physical phones.** Upgrade from the installed 1.0 version. Exercise adult, unknown, teen and review-required sessions, chat history reporting, a personal invitation, a group needing a fourth player, a contact invite, a captain import, a full lineup and a restored purchase. Check notification and calendar destinations, denied permissions, large text and VoiceOver.
- **Review parity.** Recheck every reviewer account after migrations and run the same paths as ordinary users. Keep identical authorization rules for reviewers. Provide ordinary synthetic accounts for each role, a sample roster and schedule, access instructions for every restricted screen, and current walkthroughs for both publishing purchases. List each entitlement, membership requirement and account state. Keep passwords in private review fields only. Reconcile screenshots, privacy labels, age declarations and the Terms of Use link in every localization.

## Draft What's New

Bring your tennis group together with player invitations and private match planning. Need a fourth for doubles? Ask your group, track replies and find a substitute. Captains can review a spreadsheet, fix player and schedule details, and build a lineup from availability. A refreshed TiQ design and clearer privacy controls round out this update.

Add Schools copy after verifying the exact release features. Publish only the features a user can reach in the signed public build.

## Draft reviewer walkthrough

### School workspaces from build 468

The same account rules apply to all users. Supply ordinary synthetic test accounts for each role in the private review materials. Do not use a real student’s details.

1. Sign in with an unrelated account. The personal tabs, My Lab, More and account settings have no school tools. Buying Pro does not grant school access.
2. Use a school-verified staff account or a linked guardian or athlete account. Tap the TenAceIQ header and choose the named school. A pending request opens Family links for approval. The school workspace becomes available after both parties approve.
3. Open Schedule, Updates and Access. A program with Match Day enabled has a Match Day tab. Staff can select Roster. Linked families can open Season when practice or match tools are enabled. Switch back to Personal Tennis. A teen returns to private practice.
4. In Account settings, open Workspaces. Choose where to start on this device, manage update badges or hide a program. Adults can opt in to seeing school dates in the personal calendar. Tap a date to open the current school event. Personal calendar exports exclude these dates.
5. Hide the program and restart. Restore it under Workspaces. Hiding preserves the relationship. To end a family link, select Manage family links and confirm Unlink accounts. The school office controls staff appointments.

Verified staff can open School colors & crest under Workspaces and choose a color and an authorized PNG or JPEG emblem. The small re-encoded image stays on that device. Use initials removes it. The app sends neither the file nor its name to the school or to other people.

The fictional team demo is for designated test builds. Use the real role paths above for distribution review. Device preferences do not grant access or change consent. School enrollment, billing and shared program branding need separate validation before rollout.

### Player, captain and supervised team tools

- In Chats, open Contacts, then Invite from contacts. Pick a test contact, check the destination and cancel before sending. Group invitations and participation in a specific match are separate actions.
- In a private group, open a future doubles exhibition with three confirmed players. Find a fourth appears when one place is open. It does not book a court.
- For an eligible captain team, open its roster and schedule tools. Review a test spreadsheet, correct a proposed match and confirm the import. Importing a contact does not send an invitation.
- The age range controls communication independently of payment. Teen members can practice individually. To test guardian approval, use the supplied school accounts. Open Schools · Family links on the teen's practice screen and approve the school request. The guardian can then confirm under Account settings. Select Open dashboard, review the team schedule and acknowledge a team update. In Access, check the guardian control for athlete RSVPs. School staff need separate approval for preset updates, scheduling, coaching and Match Day. In Access, all linked guardians must allow practice records before a coach can mark attendance, assign a drill or give that athlete a practice award. Check a team plan in Schedule → Open practice and individual recaps in Recent practices. Match records have a separate guardian switch in Access. Tap Open Match Day on a team match for the court and squad scores. For an upcoming match, reply Going and let each guardian share this reply in Match Day. As the coach, select Manage squads to set season eligibility. Preview the lineup, swap a player, save and lock the assignments. Change a shared Going reply from a family account. Refresh Match Day, unlock and review the suggested substitutes before confirming a change. Lock again to alert affected families in Schools. As a guardian, open the assignment from Updates and confirm receipt. Check the RSVP is unchanged and the coach sees the updated review count. Within two hours of a match, mark Running late as a guardian. Open Court check-in as staff and review the suggested substitutes before the start. Verify the athlete can see their own check-in and cannot edit it. Families can follow for 15 minutes or refresh manually. Open Season hub from Schedule to review finalized team results and the linked athlete’s shared records. Coaches can open Weekly coaching report for follow-ups, review results and preview a practice idea before saving it from the planner. Ending the link removes access. Use synthetic accounts with preconfigured relationships so reviewers never need actual student data.

Complete the final walkthrough from the signed build. Include the ordinary sign-in path, all additional role-dependent features and the subscription and event purchase walkthroughs in the private App Review materials.
