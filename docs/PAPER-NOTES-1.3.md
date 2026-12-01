# TIMOZA 1.3.0 paper-note candidate

Local candidate on `main`, based on stable `fdff08db7e49c19dc43eeb343641fa194380ee27` (1.2.1). Stable production and versioned 1.2.1 binaries are preserved. No commit, push, deployment, public release, hosted migration or Auth change is performed for this redesign.

## Using the minimal interface

1. Open **Previous Tasks** with the small top-left menu. On the desktop this is a separate, larger native window; on Web it is a separate dialog.
2. Choose **New note**, or select an existing note and choose **Add task**. The first task and every following task use that selected note. Adding a task does not open another task window.
3. Click a task's **Syllabus** to expand its multiline editor inside that section. Leaving the field or choosing **Save syllabus** persists it. Each section expands independently. A stale edit keeps the draft and displays the latest saved text for explicit review.
4. Click the task title or right-click its section for **Done**, **Archive task**, editing, deadline, movement and confirmed deletion. Only that task changes. Completed/archived tasks leave the active paper; their records and events remain. An all-completed note closes.
5. In **Previous Tasks**, search/filter and select a task to reveal or restore it. Completed/cancelled tasks reopen; archived tasks unarchive. The task UUID, title, syllabus, deadline and recurrence identity remain. Existing note membership is reused; retained completion context identifies the original note after note archiving/movement. Missing memberships recover into a deterministic account-specific **Recovered tasks** note.
6. **Note options** provides name, paper color and native pin/size/minimize/close controls. Close only dismisses that device's window. **More tools** retains calendar, lists, recurrence, audit-history visibility, backups, conflict resolution, account/settings, canvas controls and Mini. Mini is available through the tray or advanced tools rather than appearing automatically beside normal notes.

Native windows retain account/note identities, manual position and dimensions, pin, minimized state and scroll. Fresh windows fit content up to 85% of their display work area; manual resizing or a size preset disables content auto-size. Existing 1.2.1 geometry does not enable auto-size. Display changes clamp windows inside an available work area. Web uses separate internally scrolling paper panels and responsive layout; the retained advanced canvas supplies its existing persisted positioning controls.

## Data and security

- **Syllabus is `tasks.description`**, not a second store. Notes remain `workspaces`; one `task_cards` record per task holds membership. No field, local schema version, database path, hosted table, policy or migration changes.
- Startup does not rewrite old tasks/outbox/history. Legacy unassigned tasks appear in Previous Tasks and gain a note lazily when opened. Restore changes only required status/membership/preferences and appends existing-format events/operations. Old operations, conflicts and events remain intact.
- The controller initializes Auth/account and owns sync; notes wait for it. Switching accounts destroys old-account windows. Secure sender validation, sandboxing, context isolation and disabled Node integration remain. New History, sizing, syllabus and reveal APIs validate account, task/note membership and payloads.
- Countdowns always derive from each task's deadline and current time. No decrementing value is stored. Expiry does not complete a task.
- SQLite/IndexedDB, durable queue, protected PostgreSQL RPC and CAS/conflict resolution are unchanged. Local PostgreSQL tests exercise the existing migrations and RLS with synthetic owners. Simulated two-client transport tests prove offline syllabus/restore propagation and conflict retention; they are not hosted Supabase acceptance.

## Upgrade and recovery

Keep a backup using existing export controls before any real install. The packaged upgrade check uses a disposable profile seeded by the actual 1.2.1 executable, then opens it with the actual candidate payload. It compares tasks, descriptions, deadlines, history, series, outbox, conflicts and device history preferences before any restore command. It then tests original-note restoration, unassigned-task recovery and duplicate-window prevention.

No schema conversion is required. The older binary can read the same record shapes; the new optional `autoSize` window preference is ignored by old code. Reopening an older binary is not an undo of task edits. To recover a pre-upgrade database, close every TIMOZA process and follow the existing [recovery guide](RECOVERY.md), preserving both the current files and backup. Do not replace a live database.

## Executed validation

Executed on 1 December 2026. All automated tests use synthetic accounts/disposable profiles; none creates hosted accounts or sends registration/recovery email.

| Check | Executed result |
| --- | --- |
| TypeScript / unused-code lint | Passed (`pnpm lint`) |
| Guarded production Web and Electron build | Passed; dedicated public cloud-input presence/project-match flags all true, values redacted |
| Unit/integration | **200 passed in 21 files**, including embedded PostgreSQL/RLS/RPC, SQLite/IndexedDB, offline simulated transport, conflicts, recurrence, upgrade shapes and syllabus UI |
| Chromium browser | **34 passed**, including minimal notes and retained advanced workflows; responsive widths 375, 390, 430, 768, 1024, 1366 and 1920 |
| Development Electron regression | **32 passed** |
| Built PWA | **2 passed**: offline task/syllabus persistence and simulated foreground notification routing |
| SDK/Auth-form smoke | **1 passed**, deliberately invalid isolated test endpoint; not live registration/login/email |
| Windows NSIS x64 / portable builds | Both passed, `--publish never`, unsigned local candidates |
| Actual installer archive and extracted application | **32 passed**; all **25** compiled payload files matched the ASAR |
| Actual portable archive and extracted application | **32 passed**; all **25** compiled payload files matched the ASAR |
| Actual extracted 1.2.1 → 1.3.0 upgrade | Passed in a disposable profile: **7 tasks, 10 history events, 47 queued operations, 1 conflict**, series, annotations, history visibility, pin and manual geometry preserved |
| Source/bundle credential scan | **244 source files, 33 bundle files, zero findings**; both ASAR checks also found zero private-data paths and no unexpected runtime `node_modules` |
| Diff/scope review | `git diff --check` passed; no Android, Supabase migration/schema or lockfile changes |

Upgrade comparison matched the complete data, operations, conflicts, hidden-history IDs and schema version before any restoration. Completed/archived tasks then reopened in the original note; an unassigned task recovered without a new task UUID. Repeated reveal kept one native window. This ran the extracted real application binaries, not the NSIS installation wizard.

The three Android-only tests in two files are explicitly excluded by the existing `test:release` command; no Android build, emulator or device work was performed. Hosted CI for 1.3.0 is pending a source commit/push.

Development failures were retained and resolved: the new return control caused mobile header overflow; an in-flight blur save initially required a second collapse click; a foreground notification message initially left the new minimal view hiding the requested screen. Regression checks now pass for each. Older native tests needed menu navigation/readiness fixes (including a blank-URL Mini being mistaken for the hidden controller); exact task/window/geometry assertions and time limits were retained. A December-sensitive local SQL notification fixture was isolated without changing production behavior. Two five-second unit timeouts occurred during concurrent heavy checks; the unchanged **200-case suite passed sequentially**. An initial NSIS command failed on a missing temporary elevation helper after producing an archive; a fresh TIMOZA-local `APP_BUILDER_TMP_DIR` succeeded, as did both final builds. The upgrade script's recovered-window check now awaits the real document URL before asserting one window.

Detailed local evidence remains in ignored `.tmp/1.3-final-{build,lint,unit,pwa,sdk,installer,portable,packaged-setup,packaged-portable,upgrade}.log`, `.tmp/1.3-browser.log`, `.tmp/1.3-final-audit.json` and `.tmp/1.3-final-artifacts.json`. Preview: `artifacts/1.3-native-paper.png` and responsive Web screenshots `artifacts/1.3-paper-390.png` / `1.3-paper-1366.png`.

## Local artifacts and source status

These candidates are **Built, Tested and locally Verified**, **unsigned**, and **not Published**. They embed version **1.3.0**, source base `fdff08db7e49c19dc43eeb343641fa194380ee27` and **`dirty: true`**, accurately identifying the uncommitted redesign. They are not clean-commit release artifacts.

| Artifact | Exact bytes | SHA-256 |
| --- | ---: | --- |
| `release/TIMOZA-Setup-1.3.0.exe` | 131,705,722 | `c3b2d760c3fe252dbbb9539cd3f1b9a95872ea375b124c36509865a30e1fe9fe` |
| `release/TIMOZA-Portable-1.3.0.exe` | 135,259,505 | `af5d378311a8a2bb0846ffc19634297075c49201f84f70954a44bfde23f7a3ee` |

The versioned checksum manifest is `release/TIMOZA-1.3.0-SHA256SUMS.txt`; each executable also has a `.sha256` sidecar. Stable 1.2.1 executables and both its canonical/versioned checksum files were compared byte-for-byte by SHA-256 and are unchanged. Existing installed SQLite/IndexedDB stores were not used by tests or replaced.

The source remains on `main` with the 1.3.0 changes uncommitted. **Committed, Pushed, Deployed and Published: not performed for 1.3.0.** Production, hosted Auth settings and the database were not modified. Owner review/acceptance and approval to commit/push should precede any clean-commit rebuild and separately authorized production/public release.

## Changed source areas

| Area | Files |
| --- | --- |
| Minimal note/History UI | `apps/web/src/PaperNote.tsx`, `PaperDesk.tsx`, `PreviousTasks.tsx`, `paper-note.css`, `App.tsx`, `context.tsx` |
| Existing UI integration | `apps/web/src/NoteWorkspace.tsx`, `TaskForm.tsx`, `DesktopNoteButton.tsx` |
| Native windows and IPC | `apps/desktop/src/main.ts`, `preload.ts`, `window-state.ts`, `workspace-policy.ts` |
| Compatible commands/contracts | `packages/core/src/engine.ts`, `packages/types/src/index.ts` |
| Version and documentation | root/desktop `package.json`, `README.md`, `RELEASE_NOTES.md`, `docs/VALIDATION.md`, this guide |
| Repeatable checks | `scripts/test-paper-upgrade.mjs`, UI selectors/flow in `scripts/test-production.mjs` (prepared, not run against production) |
| Unit/integration tests | paper-note/syllabus/window-state cases; existing persistence-sync and embedded PostgreSQL/RLS cases |
| Browser/native checks | paper-note coverage and readiness helpers; existing Web/native multi-note, app, Phase 1, updater, SDK and PWA tests adapted to real menu/advanced-tools navigation |

## Acceptance boundaries

- Live registration, confirmation/recovery delivery and signed-in cross-device Web/Desktop synchronization require the owner's existing account acceptance. They are not established by simulated transport, local PostgreSQL or invalid-endpoint SDK smoke.
- Real Windows installation/uninstallation, physical monitor/DPI changes, OS sleep/wake and tray/startup behavior remain distinct from automated extracted-payload and simulated lifecycle checks. Existing installed user data is not replaced.
- Candidate binaries are unsigned, uncommitted builds and must not be published as trusted releases. No Android changes/builds/tests, signing purchase, paid service or live backend change is included.
