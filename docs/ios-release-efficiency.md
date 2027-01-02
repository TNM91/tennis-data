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
- Check changes to navigation tests with `node scripts/verify-navigation-shards.mjs`. It compares actual Playwright discovery with the union of eight Safari jobs, detecting omissions and duplicate assignments.
- Reuse setup-node's existing npm cache. Prefer locally available packages, fetch misses and retain locked installs. Browser workers reuse only static files. Account and response data stay isolated. No extra hosted jobs, paid runners or cloud caches are required.
- Run `node --test mobile/scripts/ios-release.test.mjs` to simulate the retry decisions without writing to Apple or GitHub.

### Navigation and signing after build 498

Keep the 20 required checks. The eight WebKit navigation jobs use the same
Ubuntu hosts and the same 40-minute limits. Six jobs split the general
cases by their build 498 timings, with two isolated workers on each host.
The seventh runs extended journeys on one worker. The eighth runs the
remaining coach and practice journeys on one worker. This protects long
flows such as the weekly recaps, which hit their 60-second deadlines
when run together in the local stress test. Keep the existing per-test
deadlines, visual checks, test selection, failure artifacts and retry policy.

On the release PC with two logical processors available to the test process,
the same 21 WebKit cases took 291 seconds sequentially and 168 seconds with
two workers. This is a local comparison, not a forecast for an entire release.
The slowest group, other parallel jobs and availability of a signing Mac
determine actual delivery time.

Build 501 spent 36 minutes 22 seconds downloading 221 MB of Ubuntu packages
on one runner after the small release index loaded quickly. Each browser job
now requests the first 512 KiB of the Noble package index as a speed sample
from the same official archive. If the release index and sample take over
1.5 seconds or fail, the other official archive joins the race once. The
first complete sample wins. If neither sample works, use the first archive
that supplied the expected release header. If neither header is valid, stop.

The runner requests one extra range per archive, normally 512 KiB per job
and up to 1 MiB across two archives. It stops reading at the sample size
even when the server ignores the range. Only one package installation runs.
APT still verifies the distribution signature and package hashes. Check the
actual APT transfer time on the next release. A short sample cannot predict
the speed of every package transfer.

### Historical timing baseline

Builds 491–493 provided timings for the former seven general WebKit groups. At that time, the revised weights used contiguous chunks of 245, 210, 161, 174, 237, 216 and 154 cases out of 1,397. For each historical build we matched passing cases by title, using the 493 duration for new cases, and minimized the largest replayed group. These estimates exclude setup and the separate coach/practice group.

| Timing sample | Slowest group with previous weights | Slowest group with new weights |
|---|---:|---:|
| 491 | 26m 24s | 27m 52s |
| 492 | 27m 38s | 26m 12s |
| 493 | 31m 21s | 27m 54s |

The tradeoff is a longer group on the 491 sample for a smaller worst case across the three runs. Compare actual hosted durations and total runner minutes after the next release. Queue times and billing can vary independently of case durations.

## Measure and monitor

Reports use the GitHub CLI's existing authenticated account and read only
workflow and job metadata. For a delayed or failed CI run, diagnose it before
retrying. No signing ID or Apple credential is needed for this check.

```sh
node mobile/scripts/ios-release.mjs --ci 53089114986
```

Check the browser installation time and cancelled WebKit groups. Inspect
the failed job before retrying. For a confirmed transient infrastructure
failure, rerun only that job on the same commit. Fix an assertion failure
locally. Do not rerun a whole workflow for a single timeout.

After signing, supply one or more signed build run IDs on the same revision.
Compare elapsed time and runner minutes separately against the last release.

```sh
node mobile/scripts/ios-release.mjs --ci 53100520440 --run 53107894518
```

The report separates CI including reruns, waiting for a Mac, work on the Mac, upload and group verification. The elapsed time includes gaps between runs. Compare the sum of CI job durations and the portion spent on retries with the previous release. Parallel jobs overlap in elapsed time and count separately in the sum. Check GitHub billing independently before making any spend decision.

For comparison, build 498's [successful CI run](https://github.com/TNM91/tennis-data/actions/runs/53100520440) took 69m 58s elapsed and 480m 08s summed across runners. One WebKit job ran again for 29m 12s. Through [TestFlight assignment](https://github.com/TNM91/tennis-data/actions/runs/53107894518) the total was 78m 50s. These figures exclude the [earlier cancelled revision](https://github.com/TNM91/tennis-data/actions/runs/53089114986). Check both elapsed time and total work on the next normal release before adjusting weights again.

### Optional Mac recovery for an authorized internal release

The signed internal 1.1 workflow checks Apple's builds and pending uploads
before installing dependencies. A matching record or uncertain answer stops
the run. The probe makes three reads and never writes. If Apple already has
the build, check its state instead of signing again. For a missing T1 link on
a valid internal-only build, use the existing status workflow with the same
version, number, profile and branch, upload off, check_testflight on and
assign_previous_group on. Confirm the internal group has install access.

During 1.1 group verification, transient Apple read failures have a shared
budget of two extra GETs with two and five seconds of backoff. An ambiguous
assignment response leads to read-back only, never another assignment POST.
Approval, upload, polling limits and public submission settings are unchanged.
The local monitor tolerates up to two temporary GitHub status read failures
within its existing observation budget. A recovery checks the branch and
latest run again after the Apple probe, adding two metadata reads per
eligible recovery. It cannot force GitHub to supply a Mac.

Start the normal manually authorized internal 1.1 upload from `codex/ios-first-party-release` once. Use the existing protected environment. A release operator can then watch that specific workflow from the local workstation. The run must carry the new internal-only display title. Older workflows can still be measured.

```sh
node mobile/scripts/ios-release.mjs --watch --retry-unclaimed --ci CI_ID --run SIGNING_ID --sha FULL_COMMIT_SHA --build BUILD_NUMBER
```

Replace all four placeholders. For observation only, omit `--retry-unclaimed`. Use the existing secure Apple credential handoff for `API_KEY` (base64 P8), `API_KEY_ID` and `API_ISSUER` in the release process environment only. Never put their values on a command line, in a report or in Git. The local Apple probe makes GET requests only. Missing credentials or uncertain responses stop recovery.

The watcher is a foreground process. It checks status after a minute and then every two minutes for up to 45 checks. It can request at most two reruns of the existing job, with 60s and 120s backoff. Each recovery uses a bounded set of metadata requests plus up to three Apple reads. The monitor adds no hosted polling job. GitHub still requires its usual protected environment approval when prompted. It never approves, dispatches, modifies a public submission or assigns testers itself.

Only GitHub's exact hosted-runner acquisition error qualifies. All earlier attempts must show no runner and zero steps. The tool checks the full source revision, branch, successful CI gates, newest signing workflow, and Apple builds and pending uploads. Any actual signing work, other failure, manual cancellation, API uncertainty or ambiguous write stops recovery. Inspect the existing run before taking action. If Apple already has a build, use the existing check-only workflow and independently verify T1 access. Never repeat an upload to fix group assignment.
