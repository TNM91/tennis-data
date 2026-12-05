# Native captain match preparation

Captain home and Match Center share a fixture card with opponent, date, start time and courts. Missing logistics remain explicit. Selected-player availability stays separate from shared court confirmations, and readiness remains unchecked until the captain requests a current snapshot.

Readiness metrics, the next decision and supporting tools use the native navy, ice and lime surfaces. Team planning actions sit in a responsive group. Match cards separate the date from the opponent, while private, shared and final lineup progress keeps its existing text with supporting state accents. Match-day counts show only explicit arrival updates.

This is a presentation change. It adds no endpoints, permissions, signing inputs, dependencies or artwork and preserves the existing fixture, version and stale-response checks. Chromium and WebKit fixtures cover narrow and enlarged-text layouts, step navigation, retained search, keyboard focus return, pending delivery, explicit arrivals and a fixture switch during a pending read. Fixtures isolate all external services; physical iPhone and VoiceOver checks remain separate.

## Published lineup blockers

When a published lineup needs attention, the match-readiness summary now names its current blockers: unfilled playing spots, repeated assignments, players no longer on the roster, Out or Maybe availability, unanswered availability replies and assignment change requests. Availability and assignment confirmations remain separate. A player can have confirmed an assignment and still need an availability review.

Counts use unique players in the published courts and change requests for that publication version. Private replacements, unused reserves and requests for old versions do not add blockers. Partial or unchecked roster/response data keeps the existing recheck state instead of naming speculative blockers. Logistics still take priority, and the existing review action opens published assignments. Refreshing a resolved plan restores the normal ready state; it does not publish private edits or write a response.

This native follow-up is queued after TestFlight 371. It reuses the existing navy readiness card and adds no network request, saved data, API, schema, notification, permission or artwork change. Full release verification and physical-device acceptance remain separate from focused local checks. Evidence: `output/captain-readiness-blockers-20261205/verification-proof.json`.

Focused verification passed 32 unit tests and 14 unique Chromium/WebKit phone scenarios. The four mixed-blocker cases were rechecked after wording explicitly distinguished unanswered availability. Checks cover 320px enlarged-text and 390px layouts, the published-assignment handoff, resolved blockers, partial rosters and player-only privacy. Focused lint, the full project typecheck and the internal first-party bundle passed; the 320px WebKit summary was visually reviewed.
