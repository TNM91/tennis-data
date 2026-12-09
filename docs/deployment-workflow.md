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

## Required Checks

- GitHub CI: `Verify` and `TIQ Schema Audit`.
- Vercel preview deployment: completed successfully when hosted review is needed.
- Manual smoke for major UI changes:
  - Logged-out desktop.
  - Logged-out iPhone.
  - Logged-in member header and portal navigation.
  - Tablet or narrow web around the compact-header breakpoint.

### Verify job runtime

Verify has a 20-minute job limit. Candidate run `47130612524` completed lint, full TypeScript and all 6,842 tests in 1,147 files, then reached the previous 15-minute limit as Next.js began generating 390 static pages. Unit execution took 414.58 seconds; lint and standalone TypeScript took about 259 seconds, and the production build had already spent about 162 seconds compiling and checking types. The equivalent local production build completed successfully. Allow roughly 16–17 minutes for the full cold-cache job and its remaining ownership, permissions and packaging checks, with a 20-minute cap for variation.

The limit change preserves the same commands, test selection, per-test deadlines, runner, permissions, retries and other job definitions. It adds no routine work or infrastructure traffic. The worst-case allowance increases by five runner-minutes for this one job; successful runs still stop when their existing checks finish. Run one new verification candidate for the workflow change rather than repeating the already cancelled job under the known 15-minute limit.

## Native iPhone browser checks

### Practice navigation balance

Android Event Day candidate `47c2c40f` passed nineteen release gates. Its third general Safari shard reached the unchanged 25-minute cap twice, after 128/132 and 130/132 passing cases, with no assertion failures. The first run spent roughly six minutes in nineteen practice-completion/share journeys; the existing practice lane finished in 10m27s. Those nineteen cases now use the existing practice tag and lane. Keep the same eight Safari lanes, one worker per lane, all test cases and individual deadlines, the 25-minute navigation cap, and unfiltered Chromium coverage. This adds no job, runner tier, deployment or production traffic. Verify the discovered all/general/practice sets before the next complete candidate run; listing proves selection, while the release run proves execution.

The balanced candidate `20662864c` passed all twenty gates on [run 48231326029](https://github.com/TNM91/tennis-data/actions/runs/48231326029) and shipped as **Android 15** to the existing T1 list with both testers. Listing retained all 970 Safari navigation cases, with the general/practice groups disjoint and complete. The previously interrupted general Safari lane passed in **15m24s**; the practice lane was the slowest Safari navigation job at **20m21s**, leaving **279 seconds** under its unchanged 25-minute cap. Tournament draw checks took **18m41s**, leaving **79 seconds** under their existing 20-minute cap; reassess that workload before adding substantial draw-browser coverage. These are observed candidate timings, not controlled benchmarks. The signed package passed strict signature and payload checks, and Google Play installation plus completed and active private Event Day acceptance passed on the emulator. Both public store submissions were left unchanged. Evidence: `output/android-event-day-20261208/navigation-runtime-proof.json` and `output/android-active-event-day-20261208/acceptance-proof.json`.

### Queued Google checkout recovery coverage

The first combined Android 16 candidate, `ed9ed5e44`, exposed a clean-runner fixture dependency in [run 48314286816](https://github.com/TNM91/tennis-data/actions/runs/48314286816): the checkout step generated website templates, while the test attempted to read native bundle styles that a later step had not built yet. The remaining jobs were canceled after that actionable failure. Checkout fixtures now compose the same scoped production style sources, generated website CSS and their own esbuild CSS without reading `mobile/bundled`. All eighteen checks passed locally with that directory temporarily held outside the app and then restored. Test selection, assertions, retry settings and job controls are unchanged. Run all twenty gates on the corrected candidate before signing; the interrupted candidate is not a release pass. Evidence: `output/android-organizer-beta-20261209/ci-attempt1-proof.json` and `clean-checkout-results.json`.

The existing Captain weekly continuity job already requests Google event-workspace checks in both mobile engines, but the base Safari project filter omitted that file. Adding that single filename retains its five original Chromium cases and selects the same five Safari cases. Four existing purchase journeys per engine cover truthful confirmation/restore messages and missing-workspace recovery. Four additional cases per engine now exercise the full league/tournament setup handoffs. All **18 focused checks** passed locally without retries or skips, using the bundled production styles. The original ten cases remain selected exactly once; no job, worker, runner, browser installation, retry setting or deadline changes.

Android 15's complete twenty-gate run measured **746 seconds** for Captain weekly continuity under its unchanged **1800-second** cap. Budgeting seventeen full 30-second cases (four changed original Chromium, four new Chromium and nine newly selected Safari cases), plus sixty seconds for variation, gives a conservative combined **1316/1800-second** planning total. This supersedes the earlier 1076-second estimate, double-counts the original changed Chromium cases and is not an observed hosted runtime or guarantee. Run all twenty release gates before the next signed candidate and record actual durations. This source preparation dispatches no cloud run or deployment. Evidence: `output/organizer-checkout-handoff-20261209/selection-proof.json`; the earlier ten-case allocation remains in `output/google-event-copy-20261209/selection-proof.json`.

### Queued court-confirmation coverage

The court-review batch adds three Event Day cases per engine and preserves all prior cases, for **61 Chromium and 61 Safari cases**. The six new checks and 116 existing phone regressions passed locally with the production styles, unchanged retries and original per-test budgets. The three new multi-step checks have 45-second journey budgets with five-second interaction limits. Test discovery assigns them to the existing Event Day groups; the draw group, twenty release gates, runners, workers and job caps are unchanged.

Using Android 15's observed job times, three full 45-second new-case budgets and sixty seconds for variation gives planning totals of **877/1200 seconds** for Match Day/Chromium and **1337/1800 seconds** for assessment 3/3 with Event Day/Safari. These are conservative planning allowances, not observed hosted runtimes or guarantees for the changed candidate. Complete the normal release workflow once before signing the next beta and record actual durations. Source-only preparation starts no cloud build or deployment. Evidence: `output/tournament-court-confirmations-20261208/selection-proof.json`.

Captain tools, league competition browsing, Match Day readiness and tournaments run in four independent browser jobs. Each keeps both phone engines and the same CI worker settings. League, readiness and tournament jobs build their own local app bundle before reading its styles. Their synthetic fixtures intercept external services; the split adds no production test traffic.

The Match Day readiness job also runs the schedule-confirmation link and connected captain/player API/SQL suites. Both reuse its browser install, synthetic identities and blocked external requests. Those two suites add no further runner setup, production requests or recurring work. They originally ran with league browsing: its earlier 11m44s runtime left room for the additional 30 link cases and 12 connected cases. Keep the existing 20-minute job caps and inspect each complete candidate's measured runtime. Synthetic screenshots retain the existing three-day retention and image patterns; the original competition image artifact stays intact.

The first complete candidate, [run 47483442373](https://github.com/TNM91/tennis-data/actions/runs/47483442373), passed all 18 gates. Its league job completed in **13m22s**; the two added steps took **31s** and **32s**, within the existing 20-minute cap. TestFlight 369's release proof records these measured timings alongside its signed-package checks.

The earlier combined captain job reached its 30-minute limit during the tournament stage after the other nine CI jobs had passed. Splitting the work adds two runner/browser setup sequences and two small local bundle builds, while preserving every test and avoiding a full captain-lane retry. Expected elapsed time is set by the longest lane; total browser test execution stays the same, with modest setup overhead. Measure hosted timings before claiming a speedup. Captain keeps its 30-minute cap; the isolated league and tournament jobs are capped at 20 minutes each. Existing UI images retain their three-day retention, and captain-workspace screenshots are retained with them.

`Verify`, `TIQ Schema Audit`, the remaining native browser matrix and the signed iOS workflow keep their existing definitions. An internal TestFlight release still needs its full verification, a verified signed package and assignment to the established internal group. A CI-only change does not require a new iPhone upload or an App Store review change.

TestFlight 370's expanded Match Day batch passed all 18 release gates on [run 47546531704](https://github.com/TNM91/tennis-data/actions/runs/47546531704). The league job took **19m32s**, leaving **28 seconds** under its unchanged 20-minute cap. Split or redistribute the league workload before adding another substantial browser batch; do not rely on that narrow margin. One tournament-job rerun was needed after two Safari scenarios exceeded their existing per-test deadlines. Both focused engine checks and the job rerun passed with unchanged source, limits and in-test retry settings. The other 17 passed gates were preserved. Evidence: `output/mobile-testing-release-370-20261205/ci-runtime-proof.json`.

For signed-package comparisons, use the same root and `mobile/` dependency layout as the signing workflow, which installs both lockfiles. Build 370's isolated worktree initially lacked `mobile/node_modules`, causing different JavaScript module deduplication despite identical source and locked versions. Rebuilding with both existing dependency directories reproduced the signed JavaScript byte for byte; 22 targeted Chromium/WebKit checks passed in that layout. The original 122-flow evidence and isolated bundle hash were preserved separately. Evidence: `output/mobile-testing-release-370-20261205/bundle-layout-verification.json`.

### Match Day readiness release checks

Competition browsing stays in `Native league browser suites`; the complete readiness file, schedule links and connected API/SQL flows now run in `Native Match Day readiness`. Listing the old combined command and both new commands confirms the same **356** cases exactly once: **192** discovery, **122** readiness, **30** schedule-link and **12** connected SQL cases. Both engines, per-test deadlines, retries, runners, 20-minute job caps and artifact steps remain unchanged. Workflow comparison also confirms every other CI job, trigger and concurrency setting is unchanged.

The prior combined job spent 986 seconds in discovery/readiness tests and 71 seconds in the two confirmation suites. One additional runner repeats checkout, Node/npm setup, browser installation and a native bundle—about **107 seconds** at the measured setup cost, plus a small extra test-process startup. Test execution remains the same; neither a new production request nor paid service is added. Measure hosted runtime with the next complete release candidate before claiming a speedup. The expanded workflow has **19 release gates**; historical builds with 18 gates keep their original evidence.

Local lane guards, packaging/source guards, the conservative website-build guard, focused lint and the full project typecheck verify the configuration change. Playwright listing proves selection, not execution; app checks still need the full release run before the next beta upload. Evidence: `output/match-readiness-ci-split-20261205/verification-proof.json`. No new cloud run, website deployment, native upload or App Store review change is needed for this local CI preparation.

The first complete split candidate, [run 47559366057](https://github.com/TNM91/tennis-data/actions/runs/47559366057), passed all **19 release gates** and shipped in TestFlight **371**. League browsing completed in **10m21s** and Match Day readiness, links and connected SQL in **7m44s**, each under its unchanged 20-minute cap. The previous combined job took 19m32s. These are observed runtimes from different candidates, not a controlled benchmark; the split preserves all test selection and limits with the additional setup described above. Evidence: `output/mobile-testing-release-371-20261205/release-proof.json`.

The consolidated captain/player update shipped in **TestFlight 372** after all 19 gates passed on [run 47589682130](https://github.com/TNM91/tennis-data/actions/runs/47589682130). League browsing took **12m19s**, and Match Day readiness with links and connected SQL took **7m11s**, under their unchanged 20-minute caps. The package matches the tested native bundle and is assigned to T1. This was a native release with no API migration or website deployment. Evidence: `output/mobile-testing-release-372-20261205/release-proof.json`.

## Safari navigation release checks

TestFlight 372's candidate includes **909 WebKit navigation cases**. Its first run completed 128 of 130 scenarios in one lane without an assertion failure before the existing 25-minute job limit stopped it. Both unfinished scenarios passed locally; only that job was rerun, preserving the other 18 passed gates. The retry passed all 130 cases, but its job took **24m16s**, leaving **44 seconds** under the cap. The source, worker count, assertions, per-test deadlines and retry settings stayed unchanged. Evidence: `output/mobile-testing-release-372-20261205/navigation-capacity-note.json`, `ci-targeted-retry.json` and `ci-proof.json`.

The first eight-group configuration runs all Chromium cases in one job and all WebKit cases across **eight** jobs, with one worker per WebKit job and the existing 25-minute job cap. Per-test deadlines, browser assertions, test selection and artifact retention stay unchanged. The expanded workflow has **20 release gates**; historical release evidence keeps its original gate count.

Local Playwright listing confirms the same **909 unique cases** in both the previous seven-job selection and the new eight-job selection: **114** cases in each of groups 1–7 and **111** in group 8, with no omissions or duplicates. Parsed workflow comparison confirms all other jobs, steps, triggers, concurrency and artifacts are unchanged. Six lane guards, ten packaging/browser-source guards, two conservative website-build guards, focused lint and the full-project typecheck pass. Listing verifies selection, not browser execution or hosted runtime. Evidence: `output/navigation-ci-capacity-20261205/verification-proof.json`.

The eight-job split adds one runner/browser setup sequence and one small native bundle build, about **62 additional runner-seconds** at the first build 372 lane's measured setup cost, plus test-process startup. Total selected browser work stays the same; no production traffic or recurring service is added. Measure hosted timing on the next complete release candidate before claiming a speedup. Do not dispatch a cloud run or upload a new iPhone binary solely for this local CI preparation. Before the next release, inspect existing candidate runs and use one complete verification run with all 20 gates. The current TestFlight build and public Apple review stay unchanged.

The first complete eight-group candidate shipped as **TestFlight 373** after all **20 release gates** passed on [run 47609525163](https://github.com/TNM91/tennis-data/actions/runs/47609525163). Its 928 WebKit navigation cases were selected exactly once, 116 per group, with all Chromium cases retained. The slowest Safari job took **24m14s**; the 25-minute job cap, one-worker Safari limit, assertions and per-test settings were unchanged. These are observed timings for this candidate, not a controlled speed comparison with build 372. The signed package matches the tested native bundle, T1 has access, and the public App Store selection stayed on 363. Evidence: `output/mobile-testing-release-373-20261205/release-proof.json` and `navigation-selection.json`.

The slowest group still left only **46 seconds** under the cap. Rebalance the slow coaching/practice fixture groups before another substantial navigation-test batch; equal case counts do not mean equal runtimes. Preserve coverage and test limits. Evidence: `output/mobile-testing-release-373-20261205/navigation-runtime-note.json`.

### Balanced coach/practice allocation (TestFlight 374)

Keep the same eight Safari job names and **20 release gates**, but assign the 51 cases in `mobile-assignment-practice-completion-cases.ts` and `mobile-coach-round-check-in-cases.ts` to the eighth job using `@navigation-coach-practice`. Divide the remaining 884 cases among jobs 1–7 with Playwright shards `1/7` through `7/7`: 127 cases in each of jobs 1–6 and 122 in job 7. Job 8 uses the tagged group with shard `1/1`. The `WebKit N/8` check names identify the eight lanes, not the general group's shard denominator. Chromium and an unset local group retain all cases. An unknown or blank `PLAYWRIGHT_NAVIGATION_GROUP` fails configuration instead of silently changing selection.

Before/after Playwright listings confirm all **935 unique cases** remain selected once per engine, with no missing, duplicate or extra cases. Browser assertions, hooks, network isolation, the existing skip definition, deadlines and retries are unchanged. One captain check now waits for the published lineup to reappear after Reload match before taking its request-count baseline; otherwise an unfinished reload could look like a request from the detached control. Parsed workflow comparison also preserves all other jobs, steps, triggers, concurrency, artifact retention, worker limits and the 25-minute cap. This adds no runner or setup job.

Using build 373's 928 case timings, 45 seconds for each of seven newer cases and the largest observed setup/reporting overhead (111 seconds per lane), the busiest lane is estimated at **19m26s**, compared with **24m47s** for the previous allocation on the same current selection. These are allocation estimates, not measured hosted improvements. Run the complete 20-gate candidate before signing the next native release and record the observed lane timings. This preparation does not upload a new binary or change the public App Store selection. Evidence: `output/navigation-workload-balance-20261205/allocation-proof.json` and `new-selection.json`.

All 51 tagged scenarios passed in both phone engines (**102 checks**), plus **20** captain/readiness checks using the general group. Nine group/matrix guards, ten packaging/browser-source guards, two conservative website-build guards, full-project typechecking and focused lint passed. The first general check exposed the reload-baseline race described above; its original failure and passing final run are retained separately. The existing production bundle is unchanged. These local checks verify the grouping and affected handoffs; they do not replace the complete hosted release candidate. Evidence: `output/navigation-workload-balance-20261205/verification-proof.json`.

The balanced candidate shipped as **TestFlight 374** after all **20 release gates** passed on [run 47617110746](https://github.com/TNM91/tennis-data/actions/runs/47617110746). All 935 Safari cases remain assigned exactly once across the same eight jobs, including the isolated 51-case coaching/practice group; Chromium retains the complete selection. The slowest Safari job completed in **19m43s**, leaving **317 seconds** under the unchanged 25-minute cap. These are observed candidate timings, not a controlled benchmark against build 373 or the earlier estimate. Full verification passed 6,929 unit tests in 1,161 files and the production build. The signed package matches tested source, T1 is assigned, and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-374-20261206/release-proof.json`, `navigation-selection.json` and `navigation-runtime-note.json`.

The league/tournament candidate shipped as **TestFlight 375** after all **20 release gates** passed on [run 47664886743](https://github.com/TNM91/tennis-data/actions/runs/47664886743). All 940 Safari navigation cases are selected once across the same eight jobs: 939 passed, with the existing Training Inbox skip preserved; Chromium retains the complete selection. The slowest Safari job completed in **23m09s**, leaving **111 seconds** under the unchanged 25-minute cap. The complete tournament job passed all 170 cases in **15m19s**, under its unchanged 20-minute cap. These are measured candidate runtimes, not a controlled benchmark or a guarantee based on the earlier 904-second estimate. Full verification passed 6,929 unit tests in 1,161 files and the production build. The signed package matches tested source, T1 is assigned, and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-375-20261206/release-proof.json`, `navigation-execution.json`, `navigation-runtime-note.json` and `tournament-runtime-note.json`.

The slowest build 375 Safari lane leaves **111 seconds** under the cap. Reassess the measured allocation before another substantial navigation-test batch; preserve selection, assertions and test limits rather than relying on that margin or the earlier build 374 timings.

For historical context, the earlier five-group run on `fad8653c` reached the 25-minute cap after 156 of 162 cases passed in one group. Its seven-group replacement preserved the then-current 810 unique Safari cases (116 each in groups 1–6 and 114 in group 7). That earlier run, annotations, logs and matrix evidence remain in `output/release-readiness-20261130/` in the app worktree.

## Tournament draw and Event day allocation (TestFlight 376)

Tournament browser checks now use complementary **draw** and **event-day** groups from `tests/playwright.native-tournaments.config.ts`. The tournament job retains discovery, entries, draws, scheduling and player-event checks. The existing Match Day readiness job runs check-in, court queues, scheduling handoffs and on-court result entry after its unchanged readiness, link and isolated-SQL checks. Both groups retain Chromium and WebKit, their original isolated origin, per-test deadlines, retry settings and one CI worker. The unset local group runs all tournament cases; unknown or blank groups fail configuration.

The same **20 release gates**, job names, runners, browser installations and 20-minute job caps remain. This reuses the readiness runner’s existing native bundle and browser install. It adds one Playwright process and one fixture-bundle setup, while selecting the same current tournament tests exactly once per engine. Event day screenshots use the existing readiness artifact with the same three-day retention; original tournament screenshot patterns stay intact. Synthetic fixtures continue to block external services, with no new production traffic or paid service.

Local selection listings, parsed-workflow comparison and lane/group guards must verify coverage and unchanged controls before the next full release candidate. Record the new jobs’ measured hosted timings after all 20 gates pass; planning estimates do not establish a speedup or guarantee headroom. This allocation does not dispatch a cloud run, upload a new binary or edit the public App Store submission. Evidence: `output/tournament-event-day-results-20261206/verification-proof.json` and `ci-allocation-proof.json`.

The current local listing contains **230 cases**, 115 per engine. The draw group selects **152** and Event day selects **78**, with no omissions or duplicates. Parsed YAML comparison confirms only the two declared test-step changes and the added Event day screenshot path; all other controls remain unchanged. Using build 375's measured 919-second tournament job, 835.394 seconds of test time and 514-second readiness job, scaling by case count estimates **1,214 seconds** without redistribution, **831 seconds** for draw and **906 seconds** for readiness plus Event day. The last estimate includes an unmeasured eight-second allowance for the additional process/setup. Case complexity and runner variation are not modeled. The next complete hosted candidate must establish actual runtime under both unchanged 1,200-second caps before signing.

The first complete candidate using this allocation shipped as **TestFlight 376** after all **20 gates** passed on [run 47692741140](https://github.com/TNM91/tennis-data/actions/runs/47692741140). All **230 tournament cases** passed exactly once across both engines: **152 draw** and **78 Event day**. The draw job took **12m40s**; readiness including Event day, its original readiness suite, links and connected SQL took **18m20s**, under their unchanged 20-minute caps. These are measured candidate runtimes, not controlled comparisons with build 375 or guarantees based on the estimates. Navigation retains all 940 Safari cases (939 passed and the existing Training Inbox skip); its slowest lane took **18m13s**, leaving **407 seconds** under the unchanged 25-minute cap. The signed package matches source, T1 has access, and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-376-20261206/release-proof.json`, `tournament-runtime-note.json` and `navigation-runtime-note.json` in that release directory.

The readiness job now leaves **100 seconds** under its cap. Reassess the measured allocation before another substantial readiness or Event day test batch. Preserve coverage, assertions and test limits; the draw job's 440-second margin does not transfer automatically to readiness.

## League score-review release (TestFlight 377)

The combined league review candidate shipped in **TestFlight 377** after all **20 gates** passed on [run 47707340733](https://github.com/TNM91/tennis-data/actions/runs/47707340733). All 958 Safari navigation cases are selected exactly once across the same eight jobs: **957 passed** and the existing Training Inbox skip remains. Chromium retains the complete selection. The slowest Safari lane took **18m04s**, leaving **416 seconds** under its unchanged 25-minute cap. These are observed candidate timings, not a controlled comparison or a guarantee based on the earlier 1,323-second planning estimate.

All 230 tournament checks passed across the existing draw and Event day groups. Match Day readiness including Event day, links and connected SQL took **15m40s**, leaving **260 seconds** under its unchanged 20-minute cap. Reassess measured allocation before another substantial browser-test batch; preserve coverage, assertions and limits. CI configuration, worker counts and release gates were unchanged by this app release. An earlier candidate hit the same Safari chat-invitation timeout twice despite six isolated diagnostics passing. The test now waits for the handled cancel event before releasing the pending join and adds assertions that Close remains disabled and the join remains pending. All original assertions and limits remain, and the earlier failures are retained in the release evidence. The current candidate's Match Day job reached its global 20-minute limit on its first attempt; only that job was rerun with every original suite and limit retained. Its partial synthetic fixture artifact remains in GitHub and has a digest-verified local archive. The signed internal package matches source, T1 has access and Apple’s selected public build stayed on 363. Evidence: `output/mobile-testing-release-377-20261206/release-proof.json`, `navigation-runtime-note.json` and `tournament-runtime-note.json` in that release directory.

## Verified in TestFlight 378: league scorecard tally checks

The queued tally batch retains all 958 navigation cases per engine and adds two phone-layout/outcome cases, for **960 Chromium and 960 Safari cases**. Listing verifies the same eight Safari lanes select each case once; Chromium remains complete. There are still 20 release gates with unchanged workers, browser installs, per-test deadlines and 25-minute navigation caps. Historical build 376 timings plus the largest observed 129-second overhead and 45 seconds per added case estimate the busiest lane at **1401/1500 seconds**. This does not model runner variation or changed paths. The local estimates preceded the release; the full hosted gates and actual TestFlight 378 runtimes are recorded below. Evidence: `output/league-court-tally-20261206/navigation-allocation-proof.json`.

## Verified in TestFlight 378: Event Day checks by phone engine

Build 377 exposed the Match Day job's 20-minute limit: its original 122 readiness, 30 link and 12 connected-SQL checks passed, but Event Day was incomplete. A bounded retry passed, with both attempts retained. The queued check-in batch split Event Day by engine across existing jobs; the entry-management and explicit-decision batches retain that split.

- `Native Match Day readiness` retains all its original suites and runs the **52 Event Day Chromium cases**, one worker and unchanged 20-minute cap.
- `Native Coach assessments (WebKit 3/3)` retains its assessment shard and runs the **52 Event Day Safari cases** using its already-installed WebKit engine, one worker and unchanged 25-minute cap.
- The draw job retains 152 cases. The complete selection is **256 cases**, including all 254 prior source cases and two new decision checks. There remain **20 release gates**, with no additional runners or browser installs. Both Event Day steps must pass before distribution.

Reassessment includes all 13 queued check-in/entry/decision cases per engine. Conservative totals of observed per-case durations, using the slower result for repeated cases, are 28.9 seconds in Chromium and 175.1 seconds in Safari. Allow twice those durations plus 60 seconds, with a 270-second floor; retain the original 609/291-second job baselines and 200/700-second original-engine allowances. Planning estimates are **1079/1200 seconds** for Match Day and **1402/1500 seconds** for the assessment/Safari job. These are local observations and planning allowances, not controlled hosted comparisons or guarantees; the earlier cancelled suite has no complete runtime. These local estimates preceded signing. All full gates and observed TestFlight 378 timings are now recorded in the release below. Evidence: `output/tournament-entry-decisions-20261206/allocation-proof.json`.

## Combined competition release (TestFlight 378)

Build 378 passed all **20 release gates** on [run 47739054443](https://github.com/TNM91/tennis-data/actions/runs/47739054443) and is assigned to T1. The app bundle remains identical through the CI-guard refinement; the final source, full checks and signed package are recorded together. The old Verify failure is retained and does not count as verification for this candidate.

Navigation selected all 960 Safari cases exactly once (959 passed, one existing skip), with complete Chromium coverage. The slowest Safari lane took **16m02s**, leaving **538 seconds** under its unchanged 25-minute cap. All 256 tournament cases passed. Event Day Chromium's existing Match Day job took **11m48s** (492s remaining under 20 minutes); Event Day Safari's existing assessment 3/3 job took **16m51s** (489s remaining under 25 minutes). Its original assessment shard and all original readiness/link/SQL checks also passed. No runners, browser installs, assertions, retries or per-test/job deadlines were relaxed.

These are observed candidate timings, not controlled comparisons or guarantees. Reassess before adding substantial browser work. The internal package uses iphoneos27.2, matches tested JavaScript and canonical assets, and has T1 access and saved beta notes. Apple's selected public build remains 363. No API, database, website or Android release was required. Evidence: `output/mobile-testing-release-378-20261206/release-proof.json`, `navigation-runtime-note.json` and `tournament-runtime-note.json` in that release directory.

## Queued after TestFlight 378: league follow-up search

The locally verified **Needs attention** search adds five navigation cases per engine while retaining all previous 960. Listing confirms **965 Chromium and 965 Safari cases**, with every Safari case selected once across the same eight jobs. Workflow configuration, 20 gates, browser installations, workers, per-test deadlines, retries and job limits are unchanged.

Using build 378's measured per-case durations, the largest measured setup/reporting overhead (121 seconds), and 45 seconds for each new case estimates the busiest job at **1025/1500 seconds**. This does not model runner variation or changes to existing paths; complete hosted verification and measured runtimes remain required before signing a new release. No cloud run or distribution is triggered by this source-only batch. Final 36-check phone regression, typechecking, lint, native bundle and current-style identity checks pass. Evidence: `output/league-followup-search-20261206/verification-proof.json` and `navigation-allocation-proof.json`. TestFlight 378 and Apple's public review are unchanged.

## Queued after TestFlight 378: tournament recorded-result handoff

Local selection retains all 256 tournament cases and adds six for **262** total: 152 draw, 55 Event Day Chromium and 55 Event Day Safari. The existing engine split selects each case exactly once; CI configuration, 20 gates, workers, browser installs, retries and deadlines are unchanged. The 44-check focused phone run, full-project typecheck, lint and internal native bundle pass. Current production styles are identical in the phone fixture.

Planning adds the full 25-second deadline for each of three new and six assertion-changed cases per engine, plus 60 seconds for variation, to build 378's measured job times. This deliberately double-counts the original time of changed cases and estimates **993/1200 seconds** for Match Day/Chromium and **1296/1500 seconds** for assessment 3/3/Safari. These are planning estimates; complete hosted verification and measured runtimes remain required before signing. No new cloud run or distribution is triggered. Evidence: `output/tournament-result-receipt-20261206/verification-proof.json` and `allocation-proof.json`. TestFlight 378, the production branch and Apple's public review remain unchanged.

## Private Sandbox organizer rollout

Apply migrations `20261207000100` through `20261207000500` atomically with their history records. Verify the existing account-deletion audit before and after the rollout. The fixture includes the installed schedule-notification guard, paired league rehearsals and tournament walkthroughs; its 23 affected routine bodies have been reconciled against the live read-only source audit. Keep the strict source guards and review any mismatch before applying. The backend PR and App Store-eligible client retain their normal release gates.

## Browser dependency downloads

Native browser jobs prefer the main official Ubuntu archive after an Azure mirror dependency install consumed about 23 minutes of a 25-minute job. Azure remains the bounded fallback if the main archive is unreachable. The existing signed-release probe, APT signature checks, test selection, workers, retries, per-test deadlines and job caps are unchanged. Verify actual setup time on the next candidate; this ordering is not a runtime guarantee.

## Production Rule

The Safari assessment lane that also runs tournament Event Day has a 30-minute job cap; other lanes in that matrix keep 25 minutes. Candidate `0970443b` passed all 39 assessments and 54 of 55 Event Day cases before its former 25-minute cap interrupted the last case. A 28-minute allowance let candidate `e726ee00` finish both suites in 27m13s, exposing six whole-test deadlines rather than a job cancellation. All six passed twice locally under their original 25-second limits, with 15–21 interactions per journey and no recorded interaction longer than 1.6 seconds.

Seven cases covering those long check-in, scheduling, result and discard journeys now use a 45-second whole-journey budget and a five-second limit per interaction. Visibility, focus, viewport, data-isolation and write-count assertions remain unchanged; no forced clicks or retries are added. Allow two more runner-minutes in only the combined job for these complete sequences. Successful jobs still stop when finished. This changes test capacity and action bounds, with no production requests or scheduled work; the complete release gates must pass on the final candidate.

Use `master` as the only production branch. Treat `staging` as a rehearsal lane, not the source of truth.

An emergency manual release or rollback must have a concrete reason and a verified artifact. Prefer promoting an existing ready artifact to rebuilding it. Inspect the current commit/environment first, and account for any subsequent Git deployment so it does not duplicate the release. Never force a fresh cloud build solely to repeat a smoke check.

## Runtime Cost and Performance

Cloud development builds and live checks consume paid resources even when they add no user value. Local checks are the default. Keep production smoke requests and log queries bounded; avoid repeatedly running overlapping launch suites for a small fix.

Before tuning runtime costs, compare equal billing windows and identify the responsible route or job. Track request count, CPU, provisioned memory, monitoring events, and build usage separately from subscription fees and credit application. Aggregate billing alone cannot attribute a cost to a collector or establish an exact budget balance.

Collectors and refresh jobs must retain their freshness and completeness goals. Prefer skipping unchanged work, caching reusable results, bounded batches, and error backoff to simply reducing capacity. Verify latency, error rate, data freshness, and queue progress when changing runtime behavior. Keep useful error and performance monitoring while avoiding verbose success events and duplicate instrumentation.

Check usage after a material runtime change or a billing alert. Future recurring monitoring requires a requested schedule; do not create one automatically.

Account for recurring hosting and database costs before setting an overage budget; domain renewals and other providers are separate. Never claim a guaranteed combined cap from either provider's individual spending control. Keep account-specific billing amounts and usage exports out of repository documentation.

The scheduled full rating rebuild runs daily at 08:17 UTC, with at most one successful scheduled rebuild per UTC day. Results collected afterward remain queued until the next daily pass. Source collection keeps its existing cadence, checkpoints, and error backoff. Only the collector slot immediately before that daily rating run is reserved.

Separate automated training/SEO crawls and scheduled rating work from human traffic and cloud build charges. Robots exclusions request crawler cooperation; an enforced firewall rule must be reviewed separately. Preserve Google/Bing indexing and social link previews.

## Supabase Data API Grants

From October 30, 2026, new tables in `public` do not inherit Data API grants automatically. Existing production tables retain their grants, but fresh projects, preview branches, and database resets must be checked separately.

- Include explicit grants in the migration that creates a table. Grant only the operations and roles that its callers require; RLS policies do not replace table grants.
- Keep private and service-only tables private. Do not copy a blanket `anon` or `authenticated` CRUD grant across the schema.
- Check `service_role` access explicitly for server APIs and collectors, and sequence permissions when a caller inserts through an identity/serial sequence.
- Validate newly created tables with their actual API role after a reset or migration. Legacy migrations relying on inherited grants need a role-by-role audit before a fresh environment is treated as ready.
