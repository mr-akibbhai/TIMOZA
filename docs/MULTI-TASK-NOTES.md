# TIMOZA multi-task notes: local delivery

Version 1.1.0 extends the existing uncommitted Windows Phase 1 work on baseline `a23be8a4500c9a36106404f7d1204bb4a9020ef5`. It is a local candidate awaiting review: no commit, push, public release, deployment, production migration or Supabase Auth configuration change is performed for this phase.

## Architecture and preservation

- A sticky note is an existing owner-scoped `workspace`. Its UUID, name, color and layout remain in the existing sync model. Each task belongs through its existing `task_cards.workspaceId`, with `null` representing Inbox. Moving a task changes the card relation and appends an event; it preserves the task UUID, deadline and existing events.
- The dashboard offers **Your notes**, **Add Note**, **Open note** and, in Electron, **Show on Desktop**. The existing canvas, task windows, lists, calendar, recurrence, backups, reminders and Mini widget remain available.
- Each native collection window is keyed by account UUID plus workspace UUID. Repeated opening reveals/restores that window. Adding tasks never opens individual task windows. New collection windows start always on top; Pin and Always on top control the same native preference.
- `native-windows.json` retains its version and legacy task-window preferences, adding a separate `workspaces` map for open/minimized state, bounds, pin, display mode and scroll offset. Geometry uses Electron device-independent pixels and is clamped to current display work areas. Local database paths, schema version and identifiers are unchanged.
- Only the dashboard initializes the active account and owns cloud synchronization. Auxiliary windows wait for that account and local snapshot; switching accounts destroys the previous account's windows before restoring the next account's eligible notes.
- Workspace IPC validates the actual sender, current account, UUIDs and command payloads. Note commands are restricted to their tasks/workspace; cross-note series edits require the dashboard. Global restore, pull, maintenance and history visibility operations are denied from a note. Context isolation, sandboxing, disabled Node integration and navigation restrictions remain enabled.
- Every countdown derives from the task deadline and current time. Existing interval, visibility/focus, resume and clock-change handling is reused. Deadline expiry records Overdue, never completion. Completed tasks have a timestamp and no active countdown.
- A series inherits the dominant existing note assignment, with a deterministic UUID tie-break. Moving one occurrence preserves its independent placement. Automatic legacy canvas positions are capped within their validated range so long lists/recurring series do not fail when the old canvas runs out of vertical space.

## Close, delete and history behavior

**Close note window** only closes that device's window. Reopen it from the dashboard. **Delete note** requires choosing Inbox or another open note and confirming; all assigned cards (including retained completed/deleted tasks) move first, then the workspace is archived using its existing closed flag. No task or history row is deleted. **Show archived notes → Restore note** restores the empty workspace. Ordinary legacy canvas closing remains available.

New task events optionally capture description, deadline, timezone, status, completion time and note ID/name at the time of the event. Earlier events are preserved as-is and explicitly show that original context is unavailable. Existing JSONB event payloads accept the optional context; local PostgreSQL tests verify compatibility and append-only enforcement. No schema migration is needed or applied.

History records are append-only. **Hide entry**, **Hide selected** and **Clear history view** change only an account-scoped, device-local `hiddenHistoryIds` list. Confirmation explains the count, device scope, preserved tasks/audit/outbox and restoration. Clearing includes records outside the current filters. Choose **Hidden history** to restore entries. These visibility preferences deliberately do not synchronize to another device and do not permanently delete audit records.

Offline commands use the existing durable outbox, idempotent operation IDs and version checks. Concurrent moves produce explicit conflicts rather than silent last-write-wins. Note archive is a set of existing card/event/workspace operations: if another client races the move/archive, the original records remain retained and the Sync page exposes conflicts. A native footer directs users to the dashboard when conflicts exist.

## Validation

Tests use synthetic data and isolated profiles; they do not register users, send Auth email, change production settings or use production task data.

| Check | Result |
| --- | --- |
| TypeScript and unused-code lint | Passed |
| Unit/integration, including local PostgreSQL security | 140 passed in 14 files |
| Native Electron regression suite | 23 passed |
| Chromium browser workflows/responsiveness | 26 passed |
| Production PWA offline test | 1 passed |
| Isolated configured SDK/Auth UI smoke | 1 passed, deliberately invalid test endpoint |
| Production web and Electron build | Passed |
| Windows NSIS x64 build | Passed; unsigned local 1.1.0 candidate, publishing disabled |
| Installer archive/payload verification | Passed; all 19 generated build files match the embedded ASAR, no stale build files or private-data paths |
| Native regression suite against installer-extracted executable | 23 passed, including multi-note display/scale-change recovery |
| Real installation/uninstallation | Skipped: existing TIMOZA registration detected; not replaced or removed |
| Isolated 1.0.1 to 1.1.0 SQLite upgrade | Passed: exact match for two tasks, four history events, 24 queued operations, one conflict and one workspace; UUIDs and legacy pin preference preserved; old collection opens in the new native note |

During development, a long recurring-series test exposed automatic legacy canvas positions exceeding the validated vertical extent; the placement is now capped and that regression passes. Initial UI test runs also caught completion-checkbox locators disappearing after a successful completion, and a legacy drag handle below the viewport after adding the notes library. The tests now click the changing completion control and scroll the drag target into view while retaining the actual state/geometry assertions. A local PostgreSQL test fixture initially leaked into another test's counts and now rolls back its transaction. Final suite results above have no failures or test skips; the separate real-installer check is explicitly skipped as noted.

Dark/light renderer captures with synthetic data are in `.tmp/multi-note-screenshots/windows-dark.png` and `windows-light.png`. They show an actual native-window renderer at the test machine's display scaling; they are not a photo of physical sleep/wake or monitor testing.

Installer: `release/TIMOZA-Setup-1.1.0.exe` (138,894,283 bytes), with SHA-256 sidecar `release/TIMOZA-Setup-1.1.0.exe.sha256`.

SHA-256: `00d425f7e7233aa8059f3cb49bc0a91b1c2b09363c46a4900e61f9b730b493d2`

The retained 1.0.1 installer checksum is unchanged. Source credential-pattern and generated-bundle scans found no private credential patterns or private/session JWTs. The current renderer includes the existing TIMOZA project reference and public publishable key; no environment file or local database is embedded. Git diff whitespace checks pass; the index remains empty and HEAD remains the baseline commit. The packaged regression suite and upgrade test launched the executable extracted from the verified installer, each with a separate test profile; the existing registered installation was neither launched nor replaced for these checks.

## Changed files

This inventory includes the pre-existing uncommitted Phase 1 work preserved by this delivery. See [Windows Phase 1](WINDOWS-PHASE-1.md) for its original implementation/validation record.

| Area | Files |
| --- | --- |
| Desktop runtime | `apps/desktop/src/main.ts`, `preload.ts`, `window-state.ts`, `workspace-policy.ts` |
| Desktop packaging | `apps/desktop/package.json`, `apps/desktop/electron-builder.yml`, `scripts/build-desktop.mjs`, root `package.json` |
| New renderer components | `apps/web/src/NoteWorkspace.tsx`, `NoteLibrary.tsx`, `HistoryView.tsx`, `note-workspace.css` |
| Preserved Phase 1 helpers | `apps/web/src/DesktopNoteButton.tsx`, `desktop.ts`, `query-subscription.ts` |
| Renderer integration | `apps/web/src/App.tsx`, `StickyDesk.tsx`, `TaskForm.tsx`, `HistoryAnalytics.tsx`, `context.tsx`, `components.tsx`, `cloud.ts`, `state.ts`, `sticky-desk.css` |
| Shared domain/contracts | `packages/core/src/engine.ts`, `packages/types/src/index.ts` |
| Unit tests | `tests/unit/multi-task-notes.test.ts`, `window-state.test.ts`, `desktop-cloud.test.ts`, `desktop-hooks.test.tsx`, `query-subscription.test.ts` |
| Persistence/security tests | `tests/integration/persistence-sync.test.ts`, `postgres-security.test.ts` |
| Native tests | `tests/desktop/multi-note.spec.ts`, `phase1.spec.ts`, `app.spec.ts` |
| Browser tests | `tests/e2e/multi-note.spec.ts`, `sticky-desk.spec.ts` |
| Documentation | `docs/MULTI-TASK-NOTES.md`, `WINDOWS-PHASE-1.md`, `STICKY-DESK.md`, `VALIDATION.md` |

Generated installers, screenshots, profiles and installer-test evidence stay in ignored `release/`, `.tmp/` and `test-results/`; they are not source files or user-data migrations. No new dependency is added.

## Manual acceptance

1. Review the unsigned local installer and install it using the per-user Windows wizard. The automated installer test uses a separate test installation; interactive SmartScreen/wizard behavior still needs acceptance on the target machine.
2. Launch TIMOZA. Open Sticky Desk → **Add Note**, rename it **Study Tasks** and add three tasks with distinct deadlines and long descriptions. Verify one native window, single-line previews, independent countdowns and no per-task window creation.
3. From that note's options choose **Create new note**, rename it **Personal Tasks**, and add another task. Verify both notes and their collections remain independent. Repeated **Show on Desktop** should reveal one existing window.
4. Edit a title, description and deadline. Move a task to the other note. Check its task identity/deadline/history, complete it, select Completed, and reopen it. Let another deadline pass: it should remain active and display Overdue.
5. Add enough tasks to scroll. Verify the header stays fixed, descriptions truncate, and details show full text. Test dark/light themes, each color and compact/normal/expanded mode at small sizes.
6. Pin/unpin, drag and manually resize each note; scroll each to a different position and minimize one. Choose **Quit TIMOZA** from the tray, then restart. Notes should restore only after account initialization with their own bounds/pin/scroll/minimized state. Show on Desktop should reveal a minimized note. Close one, restart again and confirm it stays closed while tasks remain.
7. Close the dashboard while notes are open; test actual Windows sleep/resume and system clock adjustment, monitor removal/reconnection, differing monitor DPI and resolution changes. Windows should remain reachable and countdowns should recalculate from deadlines.
8. Cancel task deletion once, then confirm it; inspect retained History. Cancel Delete note once, then choose a destination and confirm. Verify all tasks survive there and restore the archived note from the library.
9. In History search/filter completed, cancelled and deleted entries. Inspect retained context. Hide one entry; select/hide several. Cancel Clear history view once, then confirm its stated scope. Verify tasks/notes remain and Hidden history restores entries. Older events should honestly report unavailable snapshots.
10. Using only your own verified TIMOZA accounts, test sign-out/account switching: previous windows must disappear and only the active account's windows restore. Existing automation uses isolated fixture identities and does not establish live authentication acceptance.
11. With two signed-in clients, create/edit/move tasks while offline, reconnect and verify eventual convergence without duplicates. Race moves to different notes and resolve the explicit Sync conflict. Check history context is accepted by the live backend. No production data was changed to perform local automated checks.

Remaining physical/live acceptance: actual sleep/resume, hot-plug/DPI changes, Windows logon/startup, interactive installer trust/wizard, the user's real Auth/email flow and authenticated cross-device/offline conflicts. Existing Supabase email-delivery limitations are not altered by this phase. Long task lists scroll but are not virtualized; the legacy canvas may overlap automatic placements once its validated extent is reached.
