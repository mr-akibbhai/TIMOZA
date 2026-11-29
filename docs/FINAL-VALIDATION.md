# TIMOZA 1.2.1 readiness and acceptance

Working candidate, 30 November 2026 (Asia/Dhaka). Baseline: `5b3d8c73c1d1d57b9b567c2241f759438b27a5e6`, `main`, https://github.com/mr-akibbhai/TIMOZA. This candidate is not yet committed, pushed or deployed. The requested single final push is held while the critical production configuration/access checkpoint is unresolved.

## Implemented changes

- Public client configuration accepts public publishable/anon key formats, rejects private keys pasted with whitespace, quotes or a Bearer prefix, and normalizes public inputs before SDK initialization. Regression tests reproduced the original failures before the guard was corrected.
- Hosted Production and release-candidate builds require the existing TIMOZA project URL and a public key before bundling. `pnpm build:web:production` builds Web; `pnpm build:production` builds Web/Desktop. Optional local/offline builds remain available.
- Vite emits only three build-input readiness booleans in `cloud-config-status.json`; `version.json` includes the same allowlisted flags. The metadata helper reads this asset without loading the Vite runtime in each Git-provenance subprocess. No URL/key values are copied into these fields.
- The production verification script retains exact commit, clean-source, application and Auth checks and additionally requires all cloud readiness flags. Desktop assertions, timeouts, production window bounds, storage schemas and task behavior are preserved.
- Electron test launchers await the initial file document before starting existing feature assertions. A controlled copy of the real app delayed initial window creation by 6.5 seconds: the original five-second window check failed as expected, then document readiness followed by the same five-second checks passed. Application source and installed data were not modified by the diagnostic.
- Candidate versions are consistent across Web/Desktop and Android's derived version name/code. No cloud migration is required.

## Live service observations

The dedicated local public configuration reaches only `sbgltlkcubgwfsxrdeln`. Read-only checks on 30 November returned:

| Check | Observation |
| --- | --- |
| Supabase Auth public settings | HTTP 200; Email/Password enabled; signup enabled; email confirmation required |
| Real SDK anonymous task/workspace/card reads | Each denied with HTTP 401, PostgreSQL code 42501 (permission denied) |
| Production app | Existing baseline loads, but the account dialog still displays cloud setup; real signup/login/sync acceptance remains outstanding |
| Vercel connector project metadata / variable metadata | HTTP 403, scoped requests to the existing TIMOZA project only; no broader team grant requested |
| Existing authenticated Vercel browser | Correct project ID and production domain confirmed; an account-security setup prompt appeared and was left for the owner |
| Supabase administrative tools | Custom MCP tools unavailable; the official connection was suggested without assuming connection or granting additional scopes |

These checks created no account, sent no email and wrote no cloud data. Prior migration/RLS/advisor inspections are historical evidence in `SETUP.md` and `SECURITY.md`; a new authenticated schema/advisor review is not claimed.

## Current validation record

Artifact/device results and checksums will be filled in before final delivery.

| Check | Current candidate result |
| --- | --- |
| Frozen lockfile installation | Passed |
| TypeScript and unused-code lint | Passed |
| Unit/integration, SQL/RLS, storage, sync and update security | 182 passed, 0 failed, 20 files; existing timeouts retained |
| Browser workflows and responsive layouts | 26 passed, 0 failed |
| Native Electron development suite | 26 passed, 0 failed after launcher readiness correction |
| Built PWA offline reload/create/persistence | 1 passed, 0 failed |
| Isolated public SDK initialization and Auth form | 1 passed, 0 failed; invalid test-only endpoint, no live account/email |
| Controlled initial-window delay diagnostic | Passed; original setup failure reproduced and unchanged assertions passed after document readiness |
| Production Web/Electron build | Passed with real dedicated public inputs; pre-commit dirty provenance retained |
| Windows installer/portable archives and packaged suite | Both built; 25 embedded build files match in each, no private-data paths/runtime node_modules; 26 packaged tests passed, 0 failed; both Authenticode signatures are NotSigned |
| Isolated 1.2.0 → 1.2.1 upgrade | Passed: exact preservation of 2 tasks, 4 history events, 22 queued operations, 1 conflict and 1 workspace; UUIDs and pin preference retained |
| Android native JVM / lint | 3 JVM tests passed with a fresh task-only rerun; lint task passed with zero errors and 24 app warnings (unchanged native analysis reused) |
| Android debug APK | Built; version 1.2.1/code 10201, debug signature verified, all 21 bundled Web files matched, no private-data paths |
| Android instrumentation / startup | Test APK compiled; 4 device tests and bundled-interface startup blocked by emulator debugging authorization; no device tests counted as passed |
| Workflow validation | Actionlint passed; optional ShellCheck/Pyflakes executables unavailable |
| Source/bundle private credential and generated-data scan | Passed: 230 source files and 46 Web/Desktop bundle files, zero credential signatures/forbidden source data paths |

Executed failures remain visible in ignored logs. An initial parallel desktop run passed 23 and failed three (two window-creation waits and one overall timeout). A subsequent sequential run passed 18, failed two initial-window checks and skipped six serial dependents. Traces located both failures before the relevant feature assertions. The corrected suite then passed all 26 without changing expected values, five-second assertions, test timeouts or production code. Unit runs reproduced five original key-validation failures before correction and encountered cold filesystem/Git-subprocess timeouts; the final unchanged-timeout suite passed all 182.

The first packaging attempt failed because command-line DNS could not resolve GitHub. A second inline-checksum cache configuration also failed before producing an installer. The installed builder's option handling was inspected; its supported cache-root/seeded-checksum path then built the installer using a project-local copy of the official cached Electron 45.5.0 ZIP, verified against the lockfile-pinned Electron package's checksum (`20155c8b8aa5b1f575f3757bdf21490e0bac2f19a65a26ce9ba99bcf9f2c69bd`). TLS and checksum checks remain enabled. No mirror, security bypass or shared-cache modification was used.

No authorized Android device was initially connected. The owner approved resuming the existing disposable `small_phone` emulator. It booted with WHPX acceleration, but ADB reports `unauthorized` even after the owner reported approving once. The same TIMOZA server remained alive throughout. A diagnostic briefly started an additional default server; only the owned emulator was attached, and that extra server was closed. One targeted transport reconnect preserved the server and keys, but the owner reported that no new prompt appeared. No further permission toggles, key injection, authentication disabling or device-data reset was performed. The application candidate was not installed by this attempt because its authorization precondition failed. The app-control inventory also timed out, so the permission screen could not be inspected automatically. The emulator remains available for owner troubleshooting. No Google sign-in or physical-device data access occurred.

The upgrade baseline is the archived local 1.2.0 candidate (`b59bd2aab2d66a33f6430d5c39fbabefa466fd6b`, dirty provenance), not a claim that an installed copy of the verified `5b3d8c7` commit was overwritten. Both versions ran with one disposable fixture profile. Interactive NSIS installation/uninstallation and the portable launcher wrapper remain manual acceptance items; archive/extracted-application checks do not replace them.

## Local candidate artifacts

These files are not published or signed production releases. Windows candidates embed `5b3d8c73c1d1d57b9b567c2241f759438b27a5e6` plus the uncommitted 1.2.1 application changes and accurately report `dirty: true`. A final clean-commit build is required after the outstanding acceptance checkpoint. The release-preparation manifest is unauthenticated and cannot pass the pinned-key updater's production trust gate.

| Artifact | SHA-256 |
| --- | --- |
| `release/TIMOZA-Setup-1.2.1.exe` | `0b0691087518789552683ebd66e22ec742a9893634e1181482bb1dc76090716c` |
| `release/TIMOZA-Portable-1.2.1.exe` | `df98b7abfe584ac286aa5fcdd61e54af5cdc75f127bfb703b3331a2f6b3048ba` |
| `release/android/TIMOZA-1.2.1-debug.apk` | `de3e54a190a1bdc32caed29ea324657ac9b992a0eb10631ab8fdc7169ee4ebc3` |

`release/TIMOZA-1.2.1-SHA256SUMS.txt` lists all three candidates. Windows SHA sidecars and the Android debug APK sidecar were generated separately. Android's valid development signature does not establish a production signing identity.

## Source change inventory

30 intended files are changed or new; generated artifacts, toolchains, profiles and logs are ignored.

- Shared cloud boundary: `packages/sync/src/public-config.ts`, `packages/sync/src/index.ts`.
- Build/deployment/version integration: `package.json`, `apps/desktop/package.json`, `apps/web/vite.config.ts`, `vercel.json`, `.github/workflows/release-candidate.yml`, `scripts/check-production-env.mjs`, `scripts/write-version.mjs`, `scripts/test-production.mjs`.
- Regression/acceptance fixtures: `tests/unit/public-config.test.ts`, `tests/unit/client-config.test.ts`, `tests/unit/production-build.test.ts`, `tests/unit/build-provenance.test.ts`, `tests/desktop/readiness.ts`, the four desktop spec files, `tests/cloud-smoke/sdk.spec.ts`, `scripts/test-cloud-smoke.mjs`.
- Documentation: `README.md`, `RELEASE_NOTES.md`, `docs/ANDROID.md`, `docs/DEPLOYMENT.md`, `docs/PRODUCT-COMPLETION.md`, `docs/SECURITY.md`, `docs/SETUP.md`, `docs/VALIDATION.md`, this report.

Local `main` remains at `5b3d8c73c1d1d57b9b567c2241f759438b27a5e6`; its remote matched at the initial audit. No candidate commit/push or new CI/deployment/release is claimed. The existing remote is `https://github.com/mr-akibbhai/TIMOZA`. Command-line DNS failed transiently during packaging. Subsequent fresh HTTP checks returned 200 for this GitHub repository, the dedicated Supabase Auth settings and production `/version.json`; production still identifies clean commit `5b3d8c73c1d1d57b9b567c2241f759438b27a5e6`, version 1.2.0. No broad Vercel grant, blocked token helper, duplicate project/team, billing change or other project's data was used.

Local validation used Node 26.13.0; the repository documents Node 24 LTS and CI pins Node 24. The new preflight uses the erasable TypeScript supported by Node 24. Current-candidate hosted CI remains pending the authorized final commit/push; the baseline's hosted Windows/Android run 9 passed.

## Production configuration and owner acceptance

The production origin is https://timoza.vercel.app/. Keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` available to Production builds only. Only the existing project's validated public values belong there. No private key or service-role key may enter frontend configuration. No values belong in chat, screenshots, Git or reports.

The Vercel account-security prompt requires the owner's own choice. A fresh browser observation reconfirmed the existing TIMOZA Environments page and the focused “Secure Your Account with 2FA” dialog, with “Set Up Authenticator App” and “Skip Setup.” Neither was clicked. After the owner closes this security flow, inspect only TIMOZA's Production variable names/targets and build settings. Preserve unrelated settings and keep billing disabled. A filtered, ignored upload file containing only the two already validated public build variables is prepared if the official project UI needs an import; values are not printed or reported. The current build's missing cloud initialization must be corrected and verified before the candidate is described as production-ready.

The owner performs registration, email verification/recovery and password entry directly in the application. No test account or email is created/sent on their behalf. Two authenticated clients must verify task create/edit/complete/delete, offline reconnect, replay/deduplication, conflicting edits, session restoration and logout/account separation. Automated mock/embedded-PostgreSQL results are recorded separately from hosted-account acceptance.

Native email callbacks use the Supabase Site URL; Web uses its actual origin. Confirm the exact production Site URL/redirect while preserving localhost URLs. SMTP, verification, password settings and templates require their existing authorization boundary; no setting is weakened to make tests pass.

## Data, release and security boundaries

SQLite, IndexedDB, UUIDs, outbox operations, conflicts and user files are preserved. Upgrade tests use isolated profiles and extracted verified executables. The existing Windows installation is not overwritten to simulate an isolated installer test. Windows Sandbox is unavailable; interactive installer/uninstaller and physical sleep/monitor/startup acceptance remain separately reportable.

Only disposable-emulator tests are authorized; a physical device is not implicitly disposable. ADB/security permission prompts are left to the owner. No authentication protection is disabled. Public Android signing and public Windows/Android binary releases remain deferred. Debug APK signing and unsigned Windows candidates are described accurately. Production automatic updates still require owner release keys and signed two-version acceptance.

The production dependency audit found no known vulnerabilities. The complete toolchain audit retained one low esbuild advisory and one moderate minimatch advisory; the reviewed project does not use the affected serve/glob configuration. See `SECURITY.md` for versions, conditions and source links. No forced major dependency override or audit suppression was added.

Candidate artifacts, checksum files, profiles and diagnostic logs remain in ignored output directories. Final source/staged review must exclude environment files, keys, databases, profiles and generated binaries. No SMSA, school, unrelated Vercel/Supabase project, billing setting or public release is involved.
