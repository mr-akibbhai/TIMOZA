# Sticky desk

The Sticky desk is the default view. Overview, task lists, calendar, countdown, history and the original Mini widget remain available in navigation.

The local 1.1.0 candidate adds **Your notes → Add Note** for multiple tasks in one floating note. See [multi-task notes](MULTI-TASK-NOTES.md) for close/archive behavior, retained History controls, data preservation and acceptance steps. The canvas and individual task windows described below remain available.

## Working with notes

- Create a workspace with a name such as University Tasks, Research or Personal. Rename it in its header; press Enter or leave the field to save.
- Use Add task in a workspace to assign a new task directly. Existing tasks retain their UUIDs and appear in Inbox until assigned with the note's Workspace selector.
- Task notes show a title, one-line ellipsis preview, deadline/countdown and status. The title opens full task details, including the original description. A preview never changes stored text.
- Choose Compact, Normal or Expanded. Expanded shows the complete description in an internally scrolling area. Checklists are available in Normal/Expanded and are editable one item per line in task details. Completing a checklist never completes the task.
- Small/Medium/Large size presets affect one note. On larger displays, drag a note/panel by its grip and resize using its lower-right handle. Focus a handle and use arrow keys for 10-pixel adjustments, or Shift+arrow for 40 pixels.
- Workspace tabs focus one space; All spaces displays the independent panels together. Arrange panels stacks open panels predictably. The desk itself scrolls when panels extend beyond the available area.
- Minimize to keep a header visible. Close hides a panel/note; Closed notes and workspaces reopens it. Closing never deletes tasks or history.
- Mobile uses stacked, touch-friendly panels. Desktop coordinates and custom widths remain stored, but overlapping windows and drag/resize grips are replaced by mode/preset controls on small screens.

## Floating Windows notes

In Electron, select **Show on Desktop** on a task card, task row or task-details dialog. Each task opens or reveals one framed, resizable native window. A minimized window is restored instead of duplicated. Newly opened task windows default to always-on-top; **On top** in the note header toggles this device-local preference. Existing saved pin preferences are retained. The note shows its title, absolute deadline, countdown and status; clicking the title opens full details. Multiple different tasks may remain visible together.

Windows use the existing sandbox, context isolation and disabled Node integration. Only registered app windows can invoke IPC. A floating window is bound to its account/task, rejects other-account reads and other-note window actions, and closes when the main account changes. No arbitrary URL, shell command or path is accepted.

The device-local `native-windows.json` file in Electron's user-data directory stores versioned per-account/task open state, pin preference and bounds, plus the general Mini's manually resized bounds. It is atomically replaced and contains no Auth tokens. Legacy `note-windows.json` geometry is read without modifying that file. Native windows restore only after the dashboard resolves Auth and initializes the current local account; a cached `active-user.json` never selects the account. Other accounts' window preferences stay saved but their windows are destroyed immediately on account changes. Mini's previous rendered contents are also discarded on account changes. Guest workspaces remain available after Auth resolves with no session.

Closing a note dismisses it without deleting its task. Completing, cancelling, archiving or deleting a task closes its native note; these tasks are excluded from automatic restoration. A completed task can still be explicitly shown for inspection. Quitting preserves the open preferences of eligible tasks. Window sizes and positions are fitted wholly inside an available display work area on restart, display changes and wake; fractional-DPI frame rounding is corrected using measured outer bounds. The general Mini remembers manual dimensions, and changing opacity/topmost does not reset its size. Cloud layout uses logical in-app coordinates; native monitor coordinates stay device-local.

Countdowns always use the deadline minus the current wall clock. Native resume events, focus/visibility changes and a one-second tick recalculate the display; no decrementing timer is persisted. Native note/Mini renderers keep timer updates enabled with the dashboard hidden. The dashboard owns cloud synchronization; other native windows share its SQLite workspace and receive change events.

## Storage, compatibility and conflicts

Two new versioned document entities, workspaces and task_cards, join the existing UUID/CAS/outbox protocol. A task card's ID equals its task UUID, enforcing one independent presentation/assignment record per task. Workspace ownership and task ownership are checked by composite foreign keys. Only the authenticated verified-owner sync RPC writes the cloud records; direct client writes are revoked.

Workspace/card geometry, modes, minimized/closed state, assignments and color use the existing synchronized records. The legacy task-card topmost field remains compatible with sync; Phase 1 native pin choices and screen bounds are device-local. Active tab selection is a per-session UI choice. Each completed drag/resize emits one operation; intermediate frames are local UI drafts. Concurrent record edits retain local/cloud versions in Sync manager and require explicit resolution.

IndexedDB store version/name, SQLite file/table, snapshot schema version 1, existing task UUIDs, queued operations and conflicts are retained. Old snapshots receive empty layout collections in memory. Old backups are verified against their original checksum before optional collections are added; restores validate task/workspace references and create parents first.

## Backend checkpoint

The initial three migrations were applied and verified on 26 November. The additive 20261127191925_sticky_desk.sql migration creates two tables, three indexes, verified-owner read policies, same-owner foreign keys, layout/checklist validation and a compatible sync RPC extension. It does not remove existing rows, policies, UUIDs or receipts. The original validator is retained as a private helper.

On 28 November minimal-scope OAuth was repaired and read-only preflight verified the exact baseline. The user explicitly resumed migration and verification. Sticky_desk is now applied as 20261127191925: all 16 live tables have RLS, all 28 foreign keys have index coverage, helper/RPC privileges match the design, validator checks pass and anonymous reads are denied. The local filename matches hosted history. Personal registration/email and actual authenticated cross-client transport remain pending. No account/email is created on the user's behalf.
