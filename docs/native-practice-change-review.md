# Practice change review

Captains see the old and new values before saving a practice edit. Only changed date, time range, location, focus and repeat settings appear. Database seconds normalize to the minute-level controls. Listed venues use compact club/court names; manual addresses remain complete. Text is escaped and larger phone text stays within the dialog.

An unchanged form cannot advance to review or create an edit request. A confirmed save retains existing RSVPs and captain-confirmed spots, shows the saved changes where the existing chat handoff is available, and makes the separate team announcement explicit. It does not reset attendance or record a new player reconfirmation.

The existing Share update action prepares a note containing changed date/time values and the names of other changed fields. It asks players to review their RSVP and any saved external calendar event. The note stays within the existing 300-character contract, excludes old addresses and focus text, and is held only in the open flow.

The suggestion is bound to the saved account, event and exact revision. Sharing reloads current details first. If the practice changed again or closed, the suggestion is dropped and the captain must review the current details. The update announcement type survives that refresh. Posting still requires the captain's explicit review and action, using the existing authorization, revision, receipt and recovery checks.

This changes native presentation and the existing handoff only: no endpoint, migration, storage, cron, dependency, permission or paid service is added. Existing team-chat eligibility stays intact. Build 366, its T1 assignment, the live calendar API and Apple's selected review build are unchanged.

## Local verification

Targeted lint, scoped mobile TypeScript, the production first-party native bundle, and 50 unit tests across eight related files passed. Eighteen phone regression cases passed in Chromium and WebKit; after tightening the comparison layout, all six directly affected cases passed again at 320/390 pixels with enlarged text. Checks cover no-op prevention, reviewed edits, explicit announcement posting, stale suggestions, venue privacy and the existing create/copy/player-calendar paths. External services were stubbed; no production practice, RSVP, announcement or notification was created.

This follow-up is saved locally for the next release batch. Full release CI and signed-package verification remain required before its next TestFlight upload. Real iPhone touch and calendar acceptance remain device checks.
