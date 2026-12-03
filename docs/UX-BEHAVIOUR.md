# TIMOZA 1.0 product experience — technical build 1.3.0

This local update follows the 4 December 2026 UX and task-management request. It has not been committed, deployed or published. Earlier Windows/1.3 validation reports describe their historical builds, not these new lifecycle rules.

## Windows

Dashboard, paper notes, legacy task windows and Mini use normal Windows stacking. History focuses the dashboard without making it topmost. Old pin values remain readable for compatibility, but cannot force a native window above other applications. Primary pin controls have been removed. Bounds, resizing, display recovery, scroll position, account boundaries and other window preferences remain supported.

Visible minimize and X controls affect only their own trusted native window. Minimize keeps the application running; X hides that window without changing task data or quitting. The native dashboard title-bar X also hides it. Tray **Show Window** restores the dashboard and current account's open note windows; **Exit TIMOZA** deliberately quits. Existing Close note/Archive note commands remain separate from the new hide control.

## Task lifecycle

- **✓ / Mark Done:** completes only that task. Its title is struck through, a Done label appears, and it stays at the bottom of its original note. A note containing only Done tasks remains available, including after restart.
- **✓ / Mark Active:** reverses completion without cloning the task. The task returns to deadline order.
- **× / Archive:** archives that task without confirmation or deletion. It leaves the note's visible list and remains recoverable from Previous Tasks. Restoration retains its UUID, syllabus, deadline, membership and existing history; the existing recovery-note fallback remains available when its original note is unavailable.
- The retained advanced task-list Restore action uses that same restoration command, including reopening an archived Done task as Active. Archival context is selected by event time rather than array position, because synchronization may return events in UUID order; retained membership disambiguates equal timestamps.
- Active tasks are displayed in ascending deadline order. Missing/invalid deadlines sort after dated Active tasks; equal deadlines retain the input sequence. Done tasks follow Active tasks and retain their relative input sequence. Sorting copies arrays and changes no stored task/card position. Existing data validation still requires a deadline when creating a task; this update does not introduce undated task creation or a schema migration.

### Automatic deadline completion

**A deadline passing now automatically marks its task Done, even if the real-world work was not finished.** This applies to existing expired Active tasks when the updated application opens, as well as tasks reaching their deadline while it runs. This deliberately supersedes the earlier overdue-only behaviour.

The shared command compares the stored UTC instant, keeping the task's IANA timezone for local input/display. The dashboard checks on wall-clock ticks, focus and visibility changes; Electron also catches up on wake and maintenance. Only eligible tasks cause expiry writes. Auxiliary windows cannot run account-wide expiry commands.

Automatic completion uses the existing completed status, event context, durable queue and version/conflict system. A deterministic event identity is based on task UUID and the canonical deadline instant. Matching offline snapshots derive matching operation identities and payloads, so a replay or a second client does not append another completion. Manual completion of an already-due task takes that same transition. Other simultaneous edits continue through the existing explicit conflict workflow; they are not silently overwritten.

Completion time is the later of the deadline and the task's last saved time, preventing a backdated task from being recorded as completed before its creation. The original deadline is retained. Remaining reminders use the existing completed-task suppression rules; before-deadline reminders remain supported.

An explicit reopen or restore of an expired task keeps it Active for that deadline, rather than immediately completing it again. Automatic completion is at most once per deadline instant. Choose a different deadline and mark the task Active to arm a new expiry. Moving the system clock backwards does not undo a saved Done transition.

## Notes and version labels

**Add to This Note** requires an existing selection, displays its name, and never silently creates a note. The task editor explains its destination. **Create New Note** opens a short form with **Note Name (Optional)** and **Create Note**, selects the new note, and opens its native window where available. Blank names use the display fallback **Untitled Note** through the existing non-empty name field. Renaming preserves note identity and membership.

The visible product label is **TIMOZA 1.0**. Package versions, artifact filenames, updater comparisons and compatibility versions remain **1.3.0**. The updater shows the technical build separately. A future public update still needs a suitable newer technical version and owner-controlled signing; this display-label change neither publishes a release nor makes older same-version binaries current.

## Safety and validation

There is no SQLite, IndexedDB or Supabase migration. No hosted configuration, account, production record, UUID, recurring occurrence identity or replay-protection policy is changed. Tests use disposable local profiles and simulated cloud transports; they do not establish live cross-device acceptance.

Existing release artifacts/checksums, screenshots and reports are preserved. Screenshots now use Playwright's per-test output paths, so shared `artifacts/` evidence is not overwritten. New logs, test profiles, generated-output backups and verification packages are isolated under `.tmp/ux-behaviour-20261204/`.

Final executed results and hashes are recorded in that folder's verification report. Physical acceptance remains necessary for Windows foreground interactions with Chrome/Word/VS Code, actual tray clicks, sleep/wake, monitor/DPI changes and the interactive installer/portable wrapper. Existing live email and real-account sync limitations are unaffected.
