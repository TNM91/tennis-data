# Supervised coaching with local sign-ins

The normal school safeguarding suite uses PGlite and simulated sign-ins. The opt-in Windows test runs school coaching and independent lessons separately. Each run starts a new local PostgreSQL cluster with Supabase Auth and PostgREST. All accounts use the reserved example.test domain. The mobile family, school setup and safety review routes run directly in the test process.

## Run the test

Use a trusted, local-only tool folder. Never set this variable from untrusted input. It points to programs and the PostgreSQL driver, never to a project or URL.

```powershell
$env:TIQ_SCHOOL_SERVICE_DIR = (Resolve-Path $toolFolder).Path
.\node_modules\.bin\vitest.cmd run --pool=threads --no-file-parallelism lib/__tests__/school-real-signin.test.ts
```

Build the internal first-party mobile preview first and install Playwright WebKit. WebKit covers each role by default. To include Android, set `SCHOOLS_TEST_EMULATOR` to the serial of a disposable emulator running the offline `com.tenaceiq.schoolprobe` WebView. Only the fictional athlete uses that device. Optional screenshot paths use `SCHOOLS_TEST_CAPTURE` for the emulator and `FAMILY_CENTER_CAPTURE` for the family screens.

The Windows tool folder contains the following items.

- `auth.exe` and `auth-2.195.0/migrations` from Supabase Auth v2.195.0. The Windows build uses the Go default TCP listener in place of Unix port reuse. The authentication code is unchanged.
- `postgrest.exe` from PostgREST 14.4 for Windows x86-64.
- `package/native` from `@embedded-postgres/windows-x64@17.12.0-beta.19`, including the bin, share and lib directories.
- `driver/node_modules/pg` from `pg@8.16.3`. The test resolves this optional driver only when enabled.

## Scope

No shared environment variables, production keys or cloud migrations are needed. The test services bind to loopback. The fixture generates temporary passwords and signing material, routes the Supabase client only to the local services and closes the cluster after each scenario. It uses a minimal supporting schema, the same school migrations as the PGlite tests, and the normal route authorization functions with a cold role cache.

The test signs in by password using the Supabase SDK and gives each screen its own session. It checks service-only RPC access, staff permissions, approval ordering, an interrupted coach reply, guardian visibility, unlinking and private safety review. It also verifies that signing out one account does not interrupt another.

The school and independent lesson scenarios also pass a fictional guardian report to the scheduled safety route. A local mailbox replaces the external provider. The test simulates a failure, advances the local retry time, checks the delivery key, moves the report past 24 hours, and verifies the backup reviewer gets an anonymous reminder. It checks that closing the report stops further deliveries.

## Sharing changes on other devices

Start by leaving both practice screens in the foreground while the guardian withdraws permission. The coach and athlete should lose the check-in and feedback without tapping refresh. A follow-up approval is needed before either can see it again. The WebKit test advances the clock, checks that an unchanged response leaves an unsaved attendance choice intact and delays one response beyond the deadline. Only a fresh check can restore the records. The Android test uses the real clock.

For an iPhone-sized browser rehearsal, set `SCHOOLS_IPHONE=1` and `SCHOOLS_WEBKIT=1` with the emulator serial unset. Run `lib/__tests__/school-safeguarding.test.ts` in Vitest. The harness verifies touch events at 320, 375 and 390 CSS pixels. These profiles test browser interactions. They cannot verify iOS app suspension, secure storage or a signed installation.

To repeat the touch checks with separate local accounts, use a new PowerShell session with the same tool folder. Leave the emulator serial unset. The two cases run the school and independent coaching flows. The third case in the file is Android-only.

```powershell
$env:TIQ_SCHOOL_SERVICE_DIR = (Resolve-Path $toolFolder).Path
$env:SCHOOLS_IPHONE = '1'
.\node_modules\.bin\vitest.cmd run --pool=threads --no-file-parallelism lib/__tests__/school-real-signin.test.ts -t 'checks real local sign-ins' --reporter=verbose
```

Check for the touch profile confirmation and both scenarios passing. The browser clock advances for the foreground deadline check. Keep a separate physical iPhone check for actual elapsed time and app switching.

### Test the packaged iOS web app from sign-in

Use a separate shell with the local tool folder described above. Run from the project root. This builds only local packaging assets. It does not sign or upload the app.

```powershell
$env:TIQ_SCHOOL_SERVICE_DIR = (Resolve-Path $toolFolder).Path
$env:TIQ_IOS_DISTRIBUTION = 'internal'
node mobile/scripts/build-bundled.mjs --first-party-full
$env:TIQ_SCHOOL_IOS_BUNDLE = '1'
.\node_modules\.bin\vitest.cmd run --pool=threads --no-file-parallelism lib/__tests__/school-real-signin.test.ts -t 'supervised iOS bundle access' --reporter=verbose
```

This case loads the full iOS web bundle from `mobile/bundled` in a fresh iPhone 13 WebKit context. It redirects the two service origins in memory to reserved test domains. Playwright supplies the packaged files and forwards only login, session, logout and family requests to the local services. Other requests are blocked. No credentials are placed in the bundle.

The athlete and the under-13 account use the app's sign-in form on the same browser profile. School staff and guardian actions run from separate local SDK sessions. The test checks approval order, a disconnected reload, unlinking before reconnection, an account switch, a second reload while restricted and a final restart after logout. A DOM observer checks for school controls, personal navigation and the previous account's drill controls during transitions.

WebKit uses browser session storage mechanisms. This check does not exercise iOS Keychain, the Capacitor network bridge, native screen snapshots, physical app switching or a signed update.

### Local iOS simulator project

This guided check uses an isolated copy of the generated internal project. It never signs a distribution build or submits anything to Apple. Use a local desktop, fictional accounts and a clean checkout with the locked dependencies installed in the project root and in `mobile`. Keep the disposable project and all local service files out of Git.

On a Mac, supply the same tool versions as above built for macOS in a private tools directory. Place the executables at `auth`, `postgrest` and `package/native/bin/` without the Windows extension. Include the Auth migrations and the pg driver. Use OpenSSL 3 on PATH, Playwright WebKit and an installed iPhone runtime matching the selected Xcode SDK.

```sh
set -eu
export TIQ_SCHOOL_SERVICE_DIR="/absolute/path/to/local-tools"
export TIQ_IOS_DISTRIBUTION=internal
export TIQ_SCHOOL_IOS_BUNDLE=1
unset TIQ_SCHOOL_IOS_NATIVE SCHOOLS_TEST_EMULATOR TIQ_SCHOOLS_BETA
node mobile/scripts/build-bundled.mjs --first-party-full
node mobile/scripts/prepare-ios.mjs
node mobile/scripts/check-ios.mjs --first-party-full
project=$(node mobile/scripts/prepare-family-simulator.mjs)
export TIQ_SCHOOL_IOS_SIM_DIR="${project##*/}"
./node_modules/.bin/vitest run --pool=threads --no-file-parallelism lib/__tests__/school-real-signin.test.ts -t 'supervised iOS bundle access' --reporter=verbose
```

The first run drives the generated assets in WebKit. A scoped Node client verifies the temporary HTTPS certificate and forwards requests over loopback. It checks the iOS origin separately. For the Windows rehearsal, set the same environment variables with PowerShell and use `Split-Path -Leaf` on the returned project path. Git for Windows supplies the native OpenSSL executable.

The next commands require a Mac. Use the same shell and a visible desktop. The target only permits the simulator. It has a different identifier, no push entitlements and an explicit compile error for physical devices. The test replaces the two application service origins only in this disposable copy. Do not use real logins, purchases, external links or unrelated screens.

```sh
xcodebuild -project "$project/App/App.xcodeproj" -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$project/DerivedData" CODE_SIGNING_ALLOWED=NO build
TIQ_SCHOOL_IOS_NATIVE=1 ./node_modules/.bin/vitest run --pool=threads --no-file-parallelism \
  lib/__tests__/school-real-signin.test.ts -t 'supervised iOS bundle access' --reporter=verbose
```

The guided run creates a disposable simulator. It trusts the temporary issuer inside that device only. Use **TiQ Local Test** and the two short-lived fictional accounts in the owner-only file shown by the runner. Keep that file private. Complete the prompts within four minutes. The runner closes the test service, removes the temporary credentials and deletes only the simulator it created on normal completion or a handled failure.

1. Sign in as the teen. Open Family links and approve the guardian. Wait for the separate guardian fixture to confirm, refresh links and open the dashboard.
2. The runner restarts the app with family reads unavailable. Verify that private details stay hidden. After the fixture unlinks the family, tap **Try again**. Verify that only private drills and account and safety actions remain. Log out.
3. Sign in as the child. Confirm there is no school dashboard or teen drill history. Log out. Record the visual results separately. The server checks the request sequence and password login count. These checks alone cannot establish which frames iOS displayed.

The native rehearsal still needs an actual Mac run. Testing a signed update, device Keychain behavior, app switcher snapshots and remote delivery on physical hardware remains a separate step.

### Foreground checks and request budget

Only an open practice with participant records, a guardian activity view with entries or pending concerns, or a dashboard with coach feedback selects a background read. The read uses the existing practice, guardian activity or family center query. It never repeats a form submission. A new screen, app switch or manual request stops the old timer. The server still checks each action at the time it is taken.

An uninterrupted view waits 30 seconds between completed checks. No more than one automatic check runs at a time on that view. A failed check, an offline event or an eight-second deadline clears the records and requires a manual retry. After two minutes without interaction the next check hides records locally. Inactive views issue at most three automatic reads before pausing. This is periodic revalidation, so an already displayed record can remain visible between checks.

Budget at most 120 additional family requests per hour per continuously active view. A coach leaving the screen untouched after attendance adds at most three reads. Ten constantly active devices would add up to 1,200 requests per hour. Each uses the existing account verification and one database RPC.

The 125-player test measured 40,501 bytes for the synthetic members array alone, with a reply for every athlete. At 120 reads this portion represents about 4.86 MB per continuously active coach per hour before compression, or about 122 KB for three idle reads. The athlete receives only their own record. The one-athlete local browser fixture took about 24 ms per practice read in the touch-profile run, including browser automation. These figures exclude real network and hosting conditions. Measure hosted latency and full response size on large rolls before a shared rollout.

### Leaving and returning

After restoring permission, the athlete and coach leave their practice screens. The guardian turns off the check-in again. On return the athlete must see the permission requirement without tapping refresh. The coach’s first read is forced offline. Neither the error view nor the subsequent successful refresh may reveal the old feedback.

WebKit uses simulated document visibility events. With `SCHOOLS_TEST_EMULATOR` set, the athlete uses Android Home and resumes the offline WebView activity. Use a disposable emulator. The other participants continue to use WebKit.

Playwright keeps attached Chromium pages in the foreground. For the Android task switch the test disconnects it, waits for the launcher, then resumes the existing activity. An observer inside the original page must record both hidden and visible with no protected controls. The offline bridge delays the read until the driver reconnects and verifies those events. A fresh page, a missed transition or a retained drill card fails the test. Native dialogs are accepted only after checking the package, prompt and button, and each must close after a single tap.

A second guardian window leaves Family links open. Its cards, names and controls must disappear when hidden. The test holds an authorized response, backgrounds the window again, unlinks the family in the first window and resumes the second. A DOM observer checks that the older response never puts the card back, even briefly. The next read must show no links. All of these checks use fictional accounts.

## Reviewer handoff

Run both local sign-in cases with `-t 'checks real local sign-ins'`. Each case opens the overdue report on two WebKit pages for the primary reviewer and a separate page for the backup reviewer. The backup checks the guardian’s address, hides it and completes the review. The primary then tries to reveal the address from one old page and close the case from the other.

Both stale actions should return HTTP 409 with only `{"ok":false}`. Each page should clear the old report on that response and show an empty queue when reopened. History should show just one contact lookup and one completed review by the other reviewer, with no address. The test checks stale actions on request. It does not establish that a screen left untouched will refresh automatically.

The dashboard receives local sessions directly. This checks the reviewer screens and API permissions. Following an external email link through hosted sign-in needs a separate test.

## Optional Android upgrade

Use a fresh, read-only TenAceIQ_Pixel6_API36 emulator. Set `SCHOOLS_TEST_EMULATOR` to its serial and `TIQ_OFFLINE_UPGRADE_DIR` to the directory containing the two test APKs. Keep `TIQ_SCHOOL_SERVICE_DIR` set. Use the test filter to run only the upgrade on this emulator. The other walkthroughs use a different WebView.

```powershell
.\node_modules\.bin\vitest.cmd run --pool=threads --no-file-parallelism lib/__tests__/school-real-signin.test.ts -t 'keeps an Android teen'
```

The two debug APKs are named `family-478.apk` and `family-480.apk`. Their numbers identify local source snapshots, not Android store releases. Use the same test signing key and the separate application ID `com.tenaceiq.familycheck`. Both require the Capacitor App and Secure Storage plugins, WebView debugging, no backup, no INTERNET permission and local test URL replacements. The app's Supabase client uses `https://family.invalid` and the family route uses `https://tennis.invalid`. Playwright carries only sign-in and family requests to the isolated service. The app runs its own login form, age selection, native secure storage, interrupted cold start, retry and logout. The test refuses a pre-existing installation.

## Private HTTPS test on Android

The network test uses two separate debug APKs with application ID `com.tenaceiq.familywire`. It leaves the app's fetch and Capacitor HTTP paths intact. Use the same snapshots and debug key as the offline trial. The public app ID and the production URLs are never used for login or family calls.

1. Create a temporary test issuer and a short-lived TLS server certificate with an IP subject alternative name of 127.0.0.1. Keep only the public issuer in the debug app's network security configuration. Disable cleartext traffic and use the test issuer as the only trust anchor. Delete the issuer's signing key. Never install the test issuer on a device or computer.
2. Point both app origins in the **test copies only** to `https://127.0.0.1:38491`, including the bundle's connect policy. Use the local public key placeholder. Verify both APK signatures. The debug packages need internet permission for the loopback connection. Never distribute them.
3. Set `TIQ_HTTPS_UPGRADE_DIR` to the test APK directory and `TIQ_ANDROID_TEST_TLS` to the temporary directory holding `server.pem` and `server.key`. Leave `TIQ_OFFLINE_UPGRADE_DIR` unset. Run the same filtered Android test on a fresh read-only emulator.

The HTTPS listener accepts only test login, session and family requests. The runner removes its device port mapping before the update, waits for the restricted offline screen, restores the mapping on retry, and checks the restored identity and sign-out. It removes the mapping and closes the server at the end.

## Optional SMTP delivery rehearsal

Set `TIQ_SCHOOL_SMTP_TLS` to the directory containing the server certificate and key plus `issuer.pem`. Install nodemailer 8, smtp-server 3 and mailparser 3 under the private service directory's `mail-driver` subfolder. Run the school and independent lesson scenarios with the filter `-t 'checks real local sign-ins'`. Omit the emulator serial for WebKit-only tests.

The scheduled job uses its normal payload. A test adapter returns a failure on the first attempt and delivers subsequent messages to a loopback TLS SMTP inbox. Only reviewer and backup accounts under example.test are accepted. The listener parses the received MIME message and verifies the recipient, subject, body and review URL. It cannot relay mail. The URL is checked as text and never opened. Delete the temporary TLS material after testing.

## Family dashboard and coaching access

Run the safeguarding suite with `SCHOOLS_WEBKIT=1` and `SCHOOLS_IPHONE=1` for phone-sized coaching checks. Set `FAMILY_CENTER_CAPTURE` to a local filename prefix to keep screenshots of the directory, guardian dashboard, approvals and feedback from fictional accounts.

- Open a private coach invite with a teen account. A linked teen can review Family links. An unlinked teen can return to practice. Neither path should fetch the private invitation. Changing accounts should close the directory and the coach workspace together.
- As staff, filter by Pending and Linked. Search by the displayed account, the program or the short link ID. Two masked addresses can look alike. Only a linked entry with a matching staff appointment can open its schedule.
- As a guardian, open the next lesson, RSVP and review a cancellation. A reply counts for the athlete. Each guardian acknowledges a cancellation separately. Confirm that turning badges off leaves the schedule and feedback available.
- Withdraw check-in permission with the coach and athlete screens open. Both should clear the protected feedback on recheck. The safety report stays private.

The mobile badges use the existing family reads. They do not send push notifications. For a release, pair `20261227001500_guardian_schedule_notices.sql` with the mobile family API before distributing the client. Older responses omit `calendarCount` and `officeId`. The app then skips cancellation acknowledgments and direct staff links to a specific schedule.

## Remaining checks

An isolated cloud service, production schema dependencies, external mail delivery and store-signed builds need a separate rehearsal. Keep real athletes out of testing. An authorized adult must verify ages, the guardian relationship and instructor eligibility before enrollment.
