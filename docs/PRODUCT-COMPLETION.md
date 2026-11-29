# TIMOZA product validation

The current 1.2.1 candidate and remaining acceptance gates are recorded in [final validation](FINAL-VALIDATION.md). The 1.2.0 evidence below is retained as historical delivery history.

## TIMOZA 1.2.0 validation and delivery

Keep your time visible. Keep your progress moving.

This record covers Timoza Web, Timoza Desktop and Timoza Mini, including the Android candidate. The Phase 1, multi-task note and earlier validation reports are historical records. Implementation, automated verification, device acceptance and publication are separate states.

## Stabilization on 29 November 2026

The inspected baseline was `b59bd2aab2d66a33f6430d5c39fbabefa466fd6b` on `main`. [Validation run 5](https://github.com/mr-akibbhai/TIMOZA/actions/runs/46184985353) passed Android but failed Windows: the Mini test requested an absolute x-coordinate of 600, while the CI display correctly clamped it to 594. The test now uses the primary work area plus an offset and compares the actual resulting bounds after restart. Its assertions and production bounds code are preserved.

Local packaging also exposed an NSIS include-order error. The shortcut-page functions now expand inside the custom-page macro, after Modern UI is available. Production provenance checks ignore hosting-generated untracked files on Vercel while retaining tracked-edit detection and rejecting a mismatch between the checkout and hosting commit. Equivalent `vercel.json` serialization may be recognized only when its parsed JSON is identical, with no file-mode or other tracked change. Semantic configuration changes remain dirty. Six isolated Git-fixture tests cover that behavior.

Android instrumentation instructions now target the application module. The app's instrumentation APK compiles. The unqualified aggregate task also builds vendor library test applications and failed on a vendor Kotlin dependency collision; it does not establish a failure of the TIMOZA app APK. No dependency versions were forced or upgraded to conceal it.

## Automated checks

| Check | Result |
| --- | --- |
| Lockfile installation | Passed with `pnpm install --frozen-lockfile` |
| TypeScript and configured unused-code lint | Passed; no separate ESLint configuration |
| Unit/integration, local persistence, sync conflicts, PostgreSQL/RLS and update-security fixtures | 157 passed across 18 files |
| Native Electron development suite | 26 passed, including Mini restart bounds, account isolation and IPC restrictions |
| Controlled renderer-startup diagnostic | Passed: a 6.5-second module delay reproduced failure of the original URL-only setup; document readiness followed by the same five-second account assertion passed |
| Browser workflows | 26 passed, including responsive widths from 375 through 1920 pixels |
| Built PWA and isolated Supabase SDK initialization | 1 passed each; SDK smoke uses an invalid test-only endpoint |
| Windows installer/portable archive and packaged suite | Both built and archive-verified; all 24 embedded build files matched in each; 26 packaged tests passed; unsigned local candidates only |
| Isolated packaged 1.1.0 → 1.2.0 data upgrade | Passed: exact task/data, UUID, history, queue and conflict comparison; pin preference and existing workspace preserved |
| Android debug build, native JVM tests and lint | Built; 3 JVM tests passed; lint passed with 24 app warnings and no errors; APK debug signature verified |
| App instrumentation APK compilation | Passed; device execution deferred by owner |
| Production dependency audit | No known vulnerabilities reported |
| Source/bundle private-credential and generated-data scan | Passed |
| Workflow validation | Actionlint passed; optional ShellCheck/Pyflakes executables unavailable |

The initial stabilization passed both Windows and Android in [run 6](https://github.com/mr-akibbhai/TIMOZA/actions/runs/46202121982). Current hosted results: [TIMOZA validation on main](https://github.com/mr-akibbhai/TIMOZA/actions/workflows/ci.yml?query=branch%3Amain). The delivery response identifies the exact final pushed commit and Windows/Android job conclusions; this document does not substitute a local pass for a hosted run.

[Run 8](https://github.com/mr-akibbhai/TIMOZA/actions/runs/46202744416) passed Android but recorded 25 desktop passes and one setup failure on Windows. The failure preceded the wake test body: account IPC was polled after the window URL appeared, before document loading was awaited. The Phase 1 launcher now waits for `domcontentloaded` before its existing account assertion. The assertion, five-second polling deadline, test timeout, feature behavior and production bounds code are unchanged. Cloud smoke, PWA, installer and packaged steps in that failed run were skipped; they are not counted as passing that run.

After the readiness correction, both complete local desktop suites passed again (26 development and 26 packaged). The controlled delay check uses a separate fixture profile and does not modify application code or installed data.

## Builds, data and security

Candidates stay in ignored `release/`; test profiles, extracted payloads and logs stay in ignored `.tmp/` and `test-results/`. Windows artifact verification compares embedded build bytes and rejects unexpected dependencies or private-data paths. SHA-256 sidecars identify local artifacts. Unsigned pre-commit candidates retain dirty provenance and are not public releases.

SQLite and IndexedDB data, task UUIDs, queued operations and conflict records are preserved. The packaged upgrade fixture retained two tasks, four history events, 22 queued operations, one conflict and one workspace exactly. Automated upgrade checks use extracted packaged executables and isolated fixture profiles, never the installed user's database. An isolated Windows installer/uninstaller environment is unavailable, so interactive installation, uninstall, Start Menu/shortcut wizard and real upgrade acceptance remain pending.

Only public Supabase client configuration belongs in frontend builds. Environment files, credentials, database files, signing identities and generated artifacts remain excluded from Git. Stabilization requires no Supabase migration, authentication setting change or production data write. Only project `sbgltlkcubgwfsxrdeln` is in scope. No other project, billing setting or paid service is changed.

## Production and owner acceptance

The production application is [timoza.vercel.app](https://timoza.vercel.app/). Exact deployed commit metadata and a fresh browser smoke test must pass after the stabilization push before that revision is described as deployed. GitHub's existing integration is used; no broad Vercel team authorization or blocked token helper is used.

The first stabilization deployment matched `c960f0afacdc001c058c40d8010a9abfdfbd3efb` but still reported dirty source. Follow-up diagnostics identified `vercel.json` as the sole tracked change. Source metadata includes tracked path/change summaries, untracked-file counts, hosting-flag presence and configuration comparison results for diagnosis. It exposes no file contents, untracked filenames or environment values. The integrity assertion remains strict; deployment success alone does not establish a verified source build.

The owner still needs to confirm TIMOZA's Supabase Site URL and exact production redirect while preserving localhost URLs. SMTP, email confirmation, passwords and templates remain unchanged. Real registration, verification email, login/recovery and authenticated cross-device/offline conflict acceptance require the owner's own account. Automated local identities and RLS fixtures do not replace those checks.

Android emulator execution remains deferred by the owner. Physical Android widget, notification, reboot and clock-change behavior, Windows sleep/wake, monitor/DPI changes and startup behavior need physical acceptance. Android debug builds are testing artifacts, not release APKs.

Public binary releases and owner signing are deferred. The updater fails closed without a pinned release public key. Cryptographic fixture tests are implemented, but a signed two-packaged-version download/install acceptance is still required before claiming production automatic updates work. No public GitHub Release, signing key or paid certificate is created.

See [Android](ANDROID.md), [Windows installation](WINDOWS.md), [updates](UPDATES.md), [account setup](ACCOUNT-GUIDE.md), [security](SECURITY.md) and [release notes](../RELEASE_NOTES.md).
