# Captain-to-player reminder verification

Run `npx playwright test --config tests/playwright.schedule-roundtrip.config.ts` for the connected private-practice flow. The suite uses separate captain and player browser contexts at 320px with enlarged text in Chromium and WebKit.

The real confirmation route handles each request. Its production body reader, response headers and acknowledgement parser run unchanged. The route calls the real PostgreSQL procedure from the production migration in an isolated, in-memory PGlite database under `service_role`. The identity provider and database transport are test adapters; authentication tokens and accounts are synthetic. Outbound server/browser requests are blocked. Reminder copying is captured, not delivered.

The suite checks:

- Linked-player reminders contain only the exact schedule URL; unlinked contacts receive separate reply instructions.
- A player opens the copied link, sees their own schedule and explicitly confirms it. The captain's next refresh reflects the stored confirmation.
- A schedule change between opening and confirming rejects the old details without saving. One authenticated read shows the current time and venue, marks changes and waits for a fresh explicit confirmation.
- Another schedule change invalidates the previous confirmation. RSVP status and notes remain unchanged.
- Players receive no manager roster. Account changes remove private details. Anonymous callers, unrelated accounts, forged actor fields and a captain trying to confirm for an uninvited self are rejected.
- Cancelled practices offer no confirmation action or captain follow-up list. Lost save replies require a read-only check; failed conflict recovery and removed access clear the previous private details.

The existing native league CI job now runs both this suite and `playwright.schedule-confirmation.config.ts` with both phone engines. It reuses installed browsers and keeps its current timeout; synthetic screenshots are retained for three days. These checks are required for the next internal candidate, without changing Apple's selected public-review build.

For unsaved UI drafts, run the existing focused cases:

```
npx playwright test --config tests/playwright.schedule-confirmation.config.ts --grep "chat tap respects"
npx playwright test --config tests/playwright.competition-operations.config.ts mobile-competition-readiness.e2e.ts --grep "private practice confirmation preserves"
```

This verifies API/SQL integration and app/browser behavior, not a physical iPhone, real Supabase sign-in, native share-sheet delivery, or OS link association. External links use the existing browser fallback. Build 369 passed these checks in CI before signing, and its final package was separately compared with the tested JavaScript. Adding this verification requires no production data change, deployment or migration.

## Readability follow-up

The 320px enlarged-text screenshot exposed mid-word breaks in the browser confirmation filters. A separate local CSS fix gives the filters enough width and wraps between whole words. The connected test checks actual text ranges for "confirmation", "Unlinked" and "Confirmed", including horizontal overflow, in both browser engines. The native view shares this readable layout in TestFlight 369. Matching browser styling is queued for a later web release. Apple's submission remains on build 363.
