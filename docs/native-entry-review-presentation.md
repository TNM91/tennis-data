# Native entry review presentation

Tournament entry readiness, league approval requests and missing entry contacts share the navy court-inlay cards used by match schedules and follow-ups. Division or entry type, saved status, name and next action have separate reading areas. Ordinary cards retain muted borders; the first existing review action uses the shared lime accent. Long names wrap, field labels stay quiet, and enlarged text scrolls vertically.

Tournament cards separate approval status from draw placement and app contacts. Approved does not imply placement in the field. Waitlists, unknown contacts, partner follow-up and published-field restrictions retain their explicit wording. The existing action order, division/follow-up filters, display limits and fresh-entry checks remain.

League approval cards distinguish ready for review, confirmation needed, waiting for the player and an eligibility mismatch. The selected entry groups its supplied rating, age and division evidence without changing their sources or approval meaning. Existing note, attestation, closed-season and uncertain-save requirements still control the decision buttons. Saved decisions use the same card surface.

Missing-contact cards distinguish an approved entry from its missing captain or contact connection. Copying or sharing a request still makes no connection claim. Returning from tournament partner-contact review restores the list position and brings the same action into view with focus. It retains the selected filters and adds no request.

The batch is prepared for a future native release; it is not included in TestFlight 401. No API deployment, migration, dependency, artwork, tier or permission change is needed. Evidence is recorded in `output/entry-review-polish-20261214/`. Physical iPhone and VoiceOver acceptance remain separate from local browser and built-layout checks. Full native release gates and signed-package checks remain required before upload.

Local verification passed full lint, project typechecking, 7,169 unit tests in 1,184 files, extension syntax and the production build. Focused Chromium/WebKit checks passed 60 browser executions across overlapping verification stages, plus 32 built-layout states covering small phones, enlarged text, tablet and forced colors. The strengthened Back assertion reproduced an offscreen action in both engines before the fix, then passed with the action fully visible. The 17-file native reference retains identical brand artwork; only `app.js` and `premium-surfaces.css` differ from 401.
