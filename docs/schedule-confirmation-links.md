# Private schedule confirmation links

`/schedule/confirm?source=practice|league|tournament&resource=<id>` opens one current schedule after sign-in. It does not grant membership or contain a roster, owner ID or bearer token. The existing acknowledgement API authorizes each read and explicit confirmation against the signed-in account and current schedule revision.

The page preserves its exact destination through sign-in or free account creation. An account change disposes the previous private dialog before paint. A changed schedule requires another review before confirmation. Malformed, duplicate and unknown parameters are rejected; coordinator round lists cannot be shared through this route.

The page is dynamic and excluded from analytics, advertising, indexing and referrer sharing. Its API calls use the current same-origin path, the current account's token, no-store, no-referrer and no redirects. No schema migration or new scheduled task is required.

## Release order

1. Release this browser route and shared dependencies through the normal production Git workflow.
2. Verify the deployed anonymous page and unauthorized API response once.
3. Distribute the separately verified app update that adds these URLs to reminders and handles chat taps inside the app. Keep Apple's selected review build and submission unchanged.

OS link associations are intentionally unchanged. External links can use this complete browser fallback; supported app builds can handle direct in-app chat taps. Physical-device link delivery remains a release check separate from synthetic browser tests.

## Verification

The browser test configuration `tests/playwright.schedule-confirmation.config.ts` covers practice, league and tournament details, explicit confirmation, changed revisions, sign-in return, account changes and malformed links in Chromium and WebKit at 320px with enlarged text. CI runs the same configuration. Native handoff and draft-preservation checks live in the app branch and are not part of this web-only release.
