# Windows Desktop Phase 1

Local implementation based on `a23be8a4500c9a36106404f7d1204bb4a9020ef5`, for review before any commit or push. Application version: **1.0.1**. No release, deployment, Supabase configuration/schema change or production-data write is part of this phase.

## Implemented behavior

- **Show on Desktop** is available on task cards, task rows (including compact rows), and task-details dialogs. It creates or reveals one native window for the task, restoring a minimized window instead of creating a duplicate.
- New task windows start always-on-top. The header's **On top** checkbox is available independently of the expanded body. Previously saved pin preferences are preserved, including legacy preferences for previously opened windows.
- Native notes show title, explicit deadline, countdown and status. Compact mode retains these at the tested minimum size. The title opens the existing full task editor; close dismisses the window without deleting its task.
- Open state, geometry and pin preferences are stored per account/task in device-local `native-windows.json`, separately from SQLite and the cloud task layout. General Mini dimensions are also stored here. Atomic replacement prevents partial preference JSON writes. Invalid entries cannot prevent opening the task database. Legacy `note-windows.json` is read without alteration.
- Only the dashboard initializes the main-process account, after resolving Auth and initializing local storage. Auxiliary windows use that main-process binding and do not create separate Auth clients or guest identities. Native roles come from the restricted preload, not a mutable navigation hash. Reloading the dashboard's Sticky widget page retains the dashboard role.
- Account changes immediately destroy the previous task windows and Mini's rendered contents. Saved preferences remain associated with the previous account. Saved `active-user.json` never selects an account at launch. Guest notes restore only after Auth resolves with no account session.
- Open, non-deleted, non-archived tasks restore automatically. Completed, cancelled, deleted and archived tasks are excluded; completing/deleting/archiving/cancelling closes their native notes. A completed task may still be explicitly opened for inspection. No task or permanent history is removed by window dismissal/restoration.
- Geometry is fitted wholly inside an available display work area on restart, monitor changes and resume. Oversized windows shrink to fit; negative coordinates on available monitors remain supported. Measured outer-frame correction prevents fractional-DPI rounding drift across restarts.
- Mini retains manually resized dimensions; opacity/topmost updates no longer reset its size. Switching its compact/expanded preference deliberately changes its height.
- Countdowns calculate the deadline minus `Date.now()` on each tick, wake, focus and visibility change. No decrementing countdown is stored. Native Mini/notes retain timer updates independently of dashboard visibility.
- Change notifications cancel stale in-flight snapshot reads before refetching, preventing an initial empty snapshot from hiding a just-created task. Subscription cleanup prevents old-account refreshes.
- Electron sandbox, context isolation, disabled Node integration, denied navigation/popups and source/frame/window IPC validation remain enabled. Reads/writes reject inactive account IDs; only the dashboard can initialize an account; task-window actions are bound to that window's account/task.
- Desktop builds now remove only the verified generated renderer directory before copying the current web build, preventing stale hashed bundles from accumulating in installers. The path is checked and symbolic-link targets are rejected. Task stores are outside this directory.

## Validation

Final local results are recorded below. Earlier development failures included compact clipping, fractional-DPI drift, initial Auth/query races, and test-fixture typing/readiness. These were investigated rather than removed from coverage. Intermediate serial-suite failures caused dependent tests to be skipped; the final runs executed every test listed below with no failures or skips. Supabase tests use local/mocked fixtures only; no test account or email is created.

| Check | Result |
| --- | --- |
| Strict TypeScript / unused-code lint | Passed |
| Unit/integration | 119 passed in 13 files |
| Native Electron tests | 15 passed |
| Browser workflows | 23 passed |
| PWA offline reload/create | 1 passed |
| Isolated cloud SDK/Auth smoke | 1 passed; deliberately invalid endpoint |
| Web + Electron production build | Passed |
| Windows NSIS x64 build | Passed; unsigned local test installer 1.0.1 |
| Installer archive and packaged source verification | Passed; 19 generated build files match the embedded ASAR byte-for-byte, no stale build files or private-data paths found |
| Packaged / installed application | 15 passed against the actual installed executable, using isolated user-data profiles |
| Real Windows silent installation/uninstallation | Both returned 0; Start Menu and desktop shortcuts created, then removed; test installation registrations removed |
| Existing local-data preservation during installer test | Existing SQLite/preference file hashes and absent-file states remained unchanged |
| Baseline-to-Phase-1 isolated SQLite upgrade | Passed against final 1.0.1: two tasks, four history events, 21 queued operations and one unresolved conflict match exactly; UUIDs and legacy pin preference preserved |

The installer was installed into a newly created temporary directory after verifying that no existing TIMOZA registration or shortcuts would be replaced. All application tests asserted isolated user-data paths. The test installation was uninstalled and its registrations/shortcuts were verified absent afterward. The user's application database was never used as a test fixture. The original 1.0.0 installer checksum remains unchanged.

Build warnings were limited to dependency comment annotations removed by Rollup and terminal color-environment notices. Signing is deliberately disabled for this local test candidate. No public release, CI run, commit or push was performed; Git HEAD remains the baseline commit above and the index is empty.

## Installer and local acceptance

Artifact: `release/TIMOZA-Setup-1.0.1.exe` (138,887,415 bytes). The SHA-256 sidecar is `release/TIMOZA-Setup-1.0.1.exe.sha256`.

SHA-256: `e204adb82e934296b27106060db020d0713296670d65fcc44821fc353a41f759`

1. Open the installer and complete its per-user Windows wizard. This is an unsigned test candidate; the interactive trust/wizard experience remains a manual acceptance check.
2. Launch **TIMOZA** from the Start Menu. Create a task and select **Show on Desktop** on its card or task row.
3. Check **On top**, change display mode, drag/resize and open full details by clicking the title. Close dismisses the note; it preserves its task.
4. Leave an open note, choose **Quit TIMOZA** from the tray, then launch again. Eligible notes should restore after the current account initializes. Closing the dashboard alone keeps TIMOZA running.
5. Validate real sleep/wake, monitor/DPI changes, opt-in Windows startup and the user's own verified account login/logout. Do not send passwords or callback links to the developer.

Physical/manual acceptance still requires actual sleep/wake, disconnecting/reconnecting monitors, changing resolution/DPI, Windows logon startup and the user's own authenticated account-switch/offline workflow. Simulated events and local fixture identities do not constitute live Supabase authentication acceptance.

## Changed files

Desktop runtime and packaging:

- `apps/desktop/src/main.ts`
- `apps/desktop/src/preload.ts`
- `apps/desktop/src/window-state.ts` (new)
- `apps/desktop/package.json`
- `apps/desktop/electron-builder.yml`

Renderer and shared contracts:

- `apps/web/src/App.tsx`
- `apps/web/src/DesktopNoteButton.tsx` (new)
- `apps/web/src/desktop.ts` (new)
- `apps/web/src/query-subscription.ts` (new)
- `apps/web/src/StickyDesk.tsx`
- `apps/web/src/TaskForm.tsx`
- `apps/web/src/components.tsx`
- `apps/web/src/cloud.ts`
- `apps/web/src/state.ts`
- `apps/web/src/sticky-desk.css`
- `packages/types/src/index.ts`

Build/version, tests and documentation:

- `package.json`
- `scripts/build-desktop.mjs`
- `tests/desktop/app.spec.ts`
- `tests/desktop/phase1.spec.ts` (new)
- `tests/unit/desktop-cloud.test.ts` (new)
- `tests/unit/desktop-hooks.test.tsx` (new)
- `tests/unit/query-subscription.test.ts` (new)
- `tests/unit/window-state.test.ts` (new)
- `docs/STICKY-DESK.md`
- `docs/VALIDATION.md`
- `docs/WINDOWS-PHASE-1.md` (new)

No dependency, lockfile, SQLite schema, IndexedDB store, sync protocol, task UUID, RLS policy or Supabase Auth setting is changed. `.tmp` diagnostic scripts/profiles and `release` artifacts remain ignored and are not source changes for GitHub.
