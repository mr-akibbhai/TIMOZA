# TIMOZA 1.2.1 Windows/Web release-readiness report

30 November 2026, Asia/Dhaka. Audited baseline: clean local and remote `main` at `773abbd51ab44567f3076057b8063786d5fc5821`, repository `https://github.com/mr-akibbhai/TIMOZA`. This report records the release change set and local evidence before its final source commit. The delivery response records the actual final SHA, push, hosted CI and independently verified deployment after they exist; they are not inferred from local passes.

Scope: **Timoza Desktop, Timoza Web and Timoza Mini, version 1.2.1**. Android is outside this release. Its source, configuration and optional workflow definitions remain intact; no Android build, test, emulator action or release preparation was performed.

## Confirmed causes and corrections

1. **Missing Production configuration:** the authenticated existing Vercel project showed no variables, matching its failed `pnpm build:web:production` preflight. Exactly `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` were saved for Production only, using the dedicated project's already available validated public configuration. No duplicate/unrelated variable was changed and no private key was retrieved.
2. **Local default Auth URL:** the authenticated TIMOZA Supabase dashboard still had Site URL `http://127.0.0.1:5173/`. The verified production Site URL and exact allowed redirect are now `https://timoza.vercel.app/`; both existing local redirects remain. SMTP, confirmation, password security and templates were not changed.
3. **CI production coverage gap:** ordinary Windows CI used the optional-cloud build. It now uses `pnpm build:production` with the two already configured public repository variables. Missing/private/wrong-project configuration fails before bundling without printing values.
4. **Release scope mismatch:** Android jobs previously ran on ordinary pushes. Existing definitions now require explicit manual `include_android=true`. `test:release` excludes only three Android cases in two files; the full test command remains available.
5. **Packaged runtime coverage gap:** tests previously used `release/win-unpacked`. They now verify/extract each actual Setup/Portable archive and launch that embedded executable, retaining existing assertions, timeouts and profile-isolation checks.
6. **Reproduced Windows SQLite failure:** the first actual extracted-installer suite passed 25 cases and failed one rapid task-creation case with EPERM replacing `timoza.sqlite`. The writer now creates an exclusive temporary sibling, writes and flushes it, then retries temporary Windows sharing/permission failures for at most 860ms. It never deletes the destination. Permanent failure restores the exact previous in-memory account row and propagates the error. Eight new tests cover real-file/SQLite persistence with injected locks, write/flush failures, other-account preservation and reopening.
7. **Stale reports:** current documentation no longer labels previously delivered commits as uncommitted or missing variables/callbacks as owner tasks. Dated migration/Phase 1 records remain explicitly historical.

## Configuration and cloud boundaries

Only Vercel `ghumonto/timoza` (`prj_56SUksoiirByuU4j8RkuGXMef31N`) and Supabase `sbgltlkcubgwfsxrdeln` were accessed. Existing Vercel root is the repository root; `vercel.json` selects Vite, guarded web build, `apps/web/dist`, SPA routing and security headers. Git integration tracks `main` and assigns `timoza.vercel.app`. No new project/team, broad connector grant, blocked token helper, billing change or paid service was used.

The scoped Vercel connector returned 403; the existing authenticated dashboard allowed the required project configuration instead. An optional manual redeploy requested an owner identity check and created no deployment. The final authorized Git push uses the existing Git integration. Its actual deployment and production `/version.json` must match the final source SHA before reporting **Deployed/Verified**.

Fresh read-only public checks returned Auth settings HTTP 200, Email/Password signup enabled, confirmation required, and denied anonymous reads of tasks/workspaces/task cards (401 / PostgreSQL 42501). The authenticated Auth URL page showed exactly the production redirect and the two preserved local entries. The Emails page confirmed default templates and custom SMTP not configured; no mail setting was changed. No accounts, emails, hosted records, schemas or storage objects were created or modified.

The existing cloud engine was reviewed for durable queuing, idempotent receipts/CAS, reconnect/retry, stale/conflicting edits and disposal/account isolation. Native auxiliary windows retain the dashboard's account and cannot initialize their own Auth clients. Custom administrative Supabase MCP tools are not exposed in this session; the 28 November schema/RLS/advisor findings in [SECURITY.md](SECURITY.md) are dated evidence, not a fresh administrative database pass. No migration is required or applied.

## Executed validation

| Check | Result |
| --- | --- |
| Frozen lockfile installation | Passed; no dependency/lockfile or version change |
| Strict TypeScript / unused-code lint | Passed after the SQLite fix |
| Relevant unit/integration suite | 187 passed, zero failed across 19 files; includes eight new SQLite regression cases |
| Browser workflows/responsiveness | 26 passed, zero failed; widths 375–1920px |
| Native Electron development suite | 26 passed, zero failed after the SQLite fix |
| Built PWA offline reload/create | One passed, zero failed |
| Isolated real Supabase SDK/Auth form | One passed, zero failed; invalid test-only endpoint, no live account/email |
| Guarded Web/Electron production build | Passed; both real public fields validated, values redacted |
| Installer / portable | Both built; 26 actual installer-payload and 26 actual portable-payload cases passed, zero failed; all 25 embedded build files matched in each archive |
| Isolated packaged 1.2.0 → 1.2.1 data upgrade | Passed; exact preservation of two tasks, four events, 22 queued operations, one conflict and one workspace, including UUIDs and pin preference |
| Workflow syntax | Actionlint passed; optional ShellCheck/Pyflakes executables unavailable |
| Production dependency audit | No known vulnerabilities |
| Complete toolchain audit | One low esbuild and one moderate minimatch advisory; zero high/critical; see SECURITY.md |
| Private-key/generated-data scan | Source and Web/Desktop bundles passed; staged review repeated before commit |
| Android | Not run; explicitly outside scope, not counted as passed |

The final local full-suite total is **293 passing test executions, zero failures**, plus the passing upgrade fixture: 187 unit/integration, 26 browser, 26 development Electron, 26 installer-payload, 26 portable-payload, one PWA and one SDK smoke. Three Android-only cases are explicitly excluded. Clean-commit artifact provenance/runtime checks and hosted results are recorded separately in the final delivery evidence.

Failure history is retained in ignored logs. The first packaged run's EPERM was a genuine storage failure, now covered by regression tests. One subsequent full unit run passed 186/187 but a Git-provenance fixture exceeded its unchanged 5-second limit during cold filesystem/process work (5.665 seconds); it was rerun without weakening checks or extending timeouts. These earlier failures are not hidden or counted as passing.

## Windows artifacts and data safety

Artifacts are `release/TIMOZA-Setup-1.2.1.exe` and `release/TIMOZA-Portable-1.2.1.exe`. Generated `.sha256` sidecars and `release/SHA256SUMS.txt` identify the final local binaries. Final source metadata/checksums are reported after the clean-commit rebuild; pre-commit candidates accurately retain dirty provenance. `scripts/verify-windows-artifact.mjs` tests the archives, matches every embedded desktop build file, rejects private-data paths/runtime node_modules and identifies the executable actually launched by tests.

Both executables are unsigned (Authenticode NotSigned). They are local review artifacts, not a public GitHub Release or an authenticated update. The manual workflow prepares unsigned candidates only. No owner signing key/certificate was created or purchased, and no binary was published. Empty pinned updater keys keep untrusted installation blocked; signed two-version update acceptance remains deferred.

Upgrade verification uses the preserved archived 1.2.0 candidate (`b59bd2aab2d66a33f6430d5c39fbabefa466fd6b`, dirty provenance) and the new extracted installer in one disposable fixture profile. It does not overwrite an installed copy or the owner's SQLite database. Interactive NSIS installation/uninstallation and the portable wrapper are distinct from extracted-app execution. Windows Sandbox is unavailable; no unsafe same-identity installation was performed on the host.

## Complete source change inventory

| File | Purpose |
| --- | --- |
| `apps/desktop/src/atomic-file.ts` | Exclusive/flushed atomic file replacement and bounded Windows lock retries |
| `apps/desktop/src/sqlite.ts` | Use the writer; restore the previous in-memory account row on rejected save |
| `tests/unit/sqlite.test.ts` | Eight lock/failure/durability/account-isolation regression cases |
| `scripts/test-packaged.mjs` | Launch the verified actual installer or portable payload |
| `package.json` | Explicit Windows/Web unit/integration test command; retain full suite |
| `.github/workflows/ci.yml` | Guarded public-config build, both packaged checks, Android manual opt-in |
| `.github/workflows/release-candidate.yml` | Verify both actual Windows payloads; retain optional Android job |
| `README.md` | Current scope, commands, public configuration and acceptance boundaries |
| `RELEASE_NOTES.md` | Release-readiness/storage/packaging changes without public-release claims |
| `docs/ACCOUNT-GUIDE.md` | Saved callbacks and current Web/Desktop account acceptance scope |
| `docs/ARCHITECTURE.md` | Current scope and durable SQLite replacement behavior |
| `docs/DEPLOYMENT.md` | Exact target/build/variables/callbacks, CI and verification boundaries |
| `docs/FINAL-VALIDATION.md` | This current audit, evidence, failures and full change inventory |
| `docs/PRODUCT-COMPLETION.md` | Corrected causes, retained features and honest delivery/acceptance status |
| `docs/SECURITY.md` | Current scoped configuration review, audit findings and release boundaries |
| `docs/SETUP.md` | Verified production/local callbacks and public build configuration |
| `docs/UPDATES.md` | Correct unsigned candidate workflow description; future signing gate |
| `docs/VALIDATION.md` | Current Windows/Web interpretation and dated hosted evidence |
| `docs/WINDOWS.md` | Guarded build and actual extracted-payload validation instructions |

No unrelated source, `.env`, local database, private credential, generated build/toolchain/profile or installer is included in the source change set. All staged bytes and the final diff are reviewed before the single authorized commit/push. No force-push or published history rewrite is permitted.

## Remaining acceptance and owner decisions

Real registration, verification/recovery email, login/logout and authenticated Web/Desktop synchronization still need the owner's own account. No test account or email is created on their behalf. Default Supabase SMTP is restricted to organization members and currently two messages/hour, as documented by [Supabase](https://supabase.com/docs/guides/auth/auth-smtp); a broadly usable sender requires separately approved SMTP configuration. Confirmation/security settings remain enabled.

Disposable clean-machine installer/uninstaller, physical Windows sleep/wake, monitor/DPI, notification and launch-at-login checks remain manual. Automated emitted wake/display events are not physical hardware acceptance. Signing, public binary publication and signed two-version updates remain deferred. These limits are reported separately from the authorized source push and Web deployment.
