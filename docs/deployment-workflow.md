# Deployment Workflow

TenAceIQ uses Vercel Git deployments and GitHub Actions checks.

## Environments

- `master`: production. A push or merge to `master` deploys the live site.
- `staging`: stable test lane. A push or merge to `staging` creates a Vercel preview deployment for final web, tablet, and phone review before production.
- Pull request branches: automatic previews are disabled by default. Only `master` and the intentional `staging` lane auto-deploy. Create a preview only when hosted verification is needed; do not bypass `vercel.json` exclusions for routine iteration.
- Local development: `npm run dev` for fast iteration before opening a PR.

## Standard Flow

1. Create a feature branch from `master`.
2. Iterate locally and batch related changes. For deployment-sensitive checks, build locally and smoke the production bundle.
3. Run full release verification once for the final candidate and open a PR. Required GitHub CI must pass.
4. Reuse an existing preview when hosted behavior needs proof. Use `staging` only when a stable shared device-review lane is necessary; it is not an extra mandatory build for every PR.
5. Confirm Vercel's current production branch is `master` and inspect existing deployments for the candidate commit. Resolve a mismatch before choosing a release path; do not assume an old checklist reflects current settings.
6. Merge to `master` for one Git production deployment. Do not manually deploy the same change before merging. Wait for the existing build instead of starting another.
7. Run one bounded live smoke of affected behavior and review recent errors. Repeat only when a failure or new evidence warrants it.

## Browser schedule confirmations

The browser fallback for shared reminders uses the same confirmation view as TestFlight 369. Ship `schedule-confirmation-entry.tsx`, its CSS module and `mobile/src/schedule-acknowledgement-view.ts` together: the shared view's optional ninth argument is now `{className?, returnLabel?}`. The web entry closes back to **Open schedule details**, preserving focus. Current time, venue and court changes are marked while the sheet is open; cancelled and completed events stop requesting confirmations. A stale save performs one authenticated read and waits for a fresh explicit confirmation, while lost replies are checked without repeating the save. RSVP, availability, lineup and score records remain separate.

Both phone engines run the browser-only link suite and the connected captain/player API/SQL suite in the existing browser CI lane. They use synthetic accounts, local PGlite and blocked external requests; screenshots retain the existing three-day limit. The added SQL step reuses installed browsers and keeps the lane's 30-minute cap. Production smoke uses the signed-out route and anonymous API boundary, with no customer writes. This web release requires no new API, migration, store build or App Review selection change.

## Required Checks

- GitHub CI: `Verify` and `TIQ Schema Audit`.
- Vercel preview deployment: completed successfully when hosted review is needed.
- Manual smoke for major UI changes:
  - Logged-out desktop.
  - Logged-out iPhone.
  - Logged-in member header and portal navigation.
  - Tablet or narrow web around the compact-header breakpoint.

## Full verification runtime

The Verify job keeps its existing lint, TypeScript, complete unit suite, production build, ownership, permission and packaging checks, with a 20-minute cap. The native release branch already uses this cap. Earlier candidate [47130612524](https://github.com/TNM91/tennis-data/actions/runs/47130612524) passed lint, TypeScript and 6,842 tests, but reached the former 15-minute cap as Next.js generated its static pages. Unit execution took 414.58 seconds, lint and standalone TypeScript about 259 seconds, and compilation/typechecking had already used about 162 seconds. Allow room for the remaining build and packaging steps instead of dispatching a candidate under the known insufficient limit.

Only this job's cap increases by five runner-minutes; commands, test selection, per-test limits, runners, retries and other jobs remain unchanged. Successful jobs stop when their checks finish. Record the actual candidate runtime before merging; the allowance is not a measured result or a guarantee. This adjustment adds no production requests or scheduled work.

## Private Sandbox organizer activation

Apply migrations `20261207000100` through `20261207000500` together in one reviewed transaction, including their migration-history records. The fifth migration advances the account-deletion schema digest for only the two reviewed environment columns. It preserves the existing audit function, privileges, foreign-key graph and delete-trigger checks; unrelated schema changes fail closed. Private sample receipts cascade when their account is deleted.

The prepared package has separate read-only preflight, rollback-only dry run, atomic apply and read-only postflight scripts. Before applying, confirm the existing account-deletion audit passes, check purchase counts and duplicate-workspace guards, and verify the migration ledger. After applying, confirm all five history records, the account-deletion audit, service-only sample creation and zero public Sandbox competitions. Review any unrecovered receipts rather than forcing publication. The API and updated client follow only after these checks and their normal release gates pass. A successful local rehearsal does not establish that the live migration ran.

The integration fixture installs the existing schedule-notification guard, paired league rehearsals and tournament walkthrough migrations before the new Sandbox changes. Its 23 affected routine bodies have been reconciled against read-only live source evidence. Preserve those existing access and notification paths, including per-fixture player visibility and multi-division event completion. Keep the source guards strict and investigate any mismatch before applying.

## Tournament metadata reads

Apply `20261208000300_native_tournament_environment_read` before releasing the registration snapshot projection fix. Tournament readers have column-level grants; the new immutable environment column needs its own read grant. The migration permits only that column and stops if table-wide reads or legacy contact-JSON reads are already enabled. Keep RLS, paid-owner Sandbox access and all existing column permissions unchanged. Verify the read grant, contact restrictions, Google lifecycle, account-erasure readiness and migration history after the atomic change.

The entry loader needs environment and creator fields for access checks, then passes only `tournamentEntryPublication` to the strict registration RPC. Those internal lookup fields are outside the reviewed publication snapshot. SQL fixtures must preserve deployed column grants so a table-wide test grant cannot conceal this failure. This server correction needs no replacement Android/iOS binary or store-review change.

## Production Rule

Use `master` as the only production branch. Treat `staging` as a rehearsal lane, not the source of truth.

An emergency manual release or rollback must have a concrete reason and a verified artifact. Prefer promoting an existing ready artifact to rebuilding it. Inspect the current commit/environment first, and account for any subsequent Git deployment so it does not duplicate the release. Never force a fresh cloud build solely to repeat a smoke check.

## Runtime Cost and Performance

Cloud development builds and live checks consume paid resources even when they add no user value. Local checks are the default. Keep production smoke requests and log queries bounded; avoid repeatedly running overlapping launch suites for a small fix.

Before tuning runtime costs, compare equal billing windows and identify the responsible route or job. Track request count, CPU, provisioned memory, monitoring events, and build usage separately from subscription fees and credit application. Aggregate billing alone cannot attribute a cost to a collector or establish an exact budget balance.

Collectors and refresh jobs must retain their freshness and completeness goals. Prefer skipping unchanged work, caching reusable results, bounded batches, and error backoff to simply reducing capacity. Verify latency, error rate, data freshness, and queue progress when changing runtime behavior. Keep useful error and performance monitoring while avoiding verbose success events and duplicate instrumentation.

Check usage after a material runtime change or a billing alert. Future recurring monitoring requires a requested schedule; do not create one automatically.

Account for recurring hosting and database costs before setting an overage budget; domain renewals and other providers are separate. Never claim a guaranteed combined cap from either provider's individual spending control. Keep account-specific billing amounts and usage exports out of repository documentation.

Scheduled TennisRecord collection and the legacy ratings rebuild are paused while TenAceIQ launches the first-party iOS app and awaits source permission. The previous schedule used three-minute collection checkpoints and one daily rebuild at 08:17 UTC. Restore those schedules and the collector setting together when collection resumes.

Separate automated training/SEO crawls and scheduled rating work from human traffic and cloud build charges. Robots exclusions request crawler cooperation; an enforced firewall rule must be reviewed separately. Preserve Google/Bing indexing and social link previews.

## Supabase Data API Grants

From October 30, 2026, new tables in `public` do not inherit Data API grants automatically. Existing production tables retain their grants, but fresh projects, preview branches, and database resets must be checked separately.

- Include explicit grants in the migration that creates a table. Grant only the operations and roles that its callers require; RLS policies do not replace table grants.
- Keep private and service-only tables private. Do not copy a blanket `anon` or `authenticated` CRUD grant across the schema.
- Check `service_role` access explicitly for server APIs and collectors, and sequence permissions when a caller inserts through an identity/serial sequence.
- Validate newly created tables with their actual API role after a reset or migration. Legacy migrations relying on inherited grants need a role-by-role audit before a fresh environment is treated as ready.
