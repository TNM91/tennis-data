# Local design reviews and internal TestFlight releases

## Iterate on a Mac or PC

Keep a change on its local branch until there is a useful group of improvements to test. Save local commits as you go. A commit does not upload anything. Keep a separate backup when needed. Start from the current native branch and use Node 22, locked dependencies and the installed Playwright browsers.

From the repository root, run one or both commands after a related set of changes.

```sh
node mobile/scripts/review-local.mjs --webkit
node mobile/scripts/review-local.mjs --webkit --small
```

The first command checks a 390px layout. The second checks a 320px layout with larger text. Omit `--webkit` for Chromium. Add `--axe` to include the existing accessibility checks. Each successful run prints the path to a self-contained `Review.html` in the ignored `output/local-reviews` directory. Screens come from the app with synthetic players. This does not sign an IPA or change the phone's TestFlight version.

Use a focused test for the feature being changed. Look for clipped or competing actions and check whether the screen answers a player's question. Who can play? Where and when? What should I work on next? Validate the real device experience for Apple purchases, alerts, VoiceOver, contact selection, calendar access and native sharing in a release candidate.

## Prepare a candidate

- Use the complete release gates in [Deployment workflow](deployment-workflow.md). For the final candidate run `npm run verify`, the mobile release safeguards and affected browser and packaging checks. Keep GitHub CI on the exact revision before signing.
- Check changes to navigation tests with `node scripts/verify-navigation-shards.mjs`. It compares actual Playwright discovery with the union of eight Safari jobs, detecting omissions and duplicate assignments. The seventh general shard and the separate coach/practice job have different responsibilities.
- Reuse setup-node's existing npm cache. Prefer locally available packages, fetch misses and retain locked installs. Browser workers reuse only static files. Account and response data stay isolated. No extra hosted jobs, paid runners or cloud caches are required.
- Run `node --test mobile/scripts/ios-release.test.mjs` to simulate the retry decisions without writing to Apple or GitHub.

### Timing baseline

Builds 491–493 provided timings for the seven general WebKit groups. The new weights use contiguous chunks of 245, 210, 161, 174, 237, 216 and 154 cases out of 1,397. For each historical build we matched passing cases by title, using the 493 duration for new cases, and minimized the largest replayed group. These estimates exclude setup and the separate coach/practice group.

| Timing sample | Slowest group with previous weights | Slowest group with new weights |
|---|---:|---:|
| 491 | 26m 24s | 27m 52s |
| 492 | 27m 38s | 26m 12s |
| 493 | 31m 21s | 27m 54s |

The tradeoff is a longer group on the 491 sample for a smaller worst case across the three runs. Compare actual hosted durations and total runner minutes after the next release. Queue times and billing can vary independently of case durations.

## Measure and monitor

Reports use the GitHub CLI's existing authenticated account. They read only workflow and job metadata. Supply the CI run ID and one or more signed build run IDs on that same revision. Redirect the output to an ignored local Markdown file for comparisons.

```sh
node mobile/scripts/ios-release.mjs --ci 52763660571 --run 52781100426 --run 52790135513 --run 52798852686
```

The report separates CI including reruns, waiting for a Mac, work on the Mac, upload and group verification. The elapsed time includes gaps between runs. Job times are not invoices. Check GitHub billing independently before making any spend decision.

### Optional Mac recovery for an authorized internal release

Start the normal manually authorized internal 1.1 upload from `codex/ios-first-party-release` once. Use the existing protected environment. A release operator can then watch that specific workflow from the local workstation. The run must carry the new internal-only display title. Older workflows can still be measured.

```sh
node mobile/scripts/ios-release.mjs --watch --retry-unclaimed --ci CI_ID --run SIGNING_ID --sha FULL_COMMIT_SHA --build BUILD_NUMBER
```

Replace all four placeholders. For observation only, omit `--retry-unclaimed`. Use the existing secure Apple credential handoff for `API_KEY` (base64 P8), `API_KEY_ID` and `API_ISSUER` in the release process environment only. Never put their values on a command line, in a report or in Git. The local Apple probe makes GET requests only. Missing credentials or uncertain responses stop recovery.

The watcher is a foreground process. It checks status after a minute and then every two minutes for up to 45 checks. It can request at most two reruns of the existing job, with 60s and 120s backoff. Each recovery uses a bounded set of metadata requests plus up to three Apple reads. The monitor adds no hosted polling job. GitHub still requires its usual protected environment approval when prompted. It never approves, dispatches, modifies a public submission or assigns testers itself.

Only GitHub's exact hosted-runner acquisition error qualifies. All earlier attempts must show no runner and zero steps. The tool checks the full source revision, branch, successful CI gates, newest signing workflow, and Apple builds and pending uploads. Any actual signing work, other failure, manual cancellation, API uncertainty or ambiguous write stops recovery. Inspect the existing run before taking action. If Apple already has a build, use the existing check-only workflow and independently verify T1 access. Never repeat an upload to fix group assignment.
