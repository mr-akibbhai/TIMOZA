# Sticky desk

The Sticky desk is the default view. Overview, task lists, calendar, countdown, history and the original Mini widget remain available in navigation.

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

In Electron, select the external-window icon on a task note. Each task opens its own framed, resizable window with native move/minimize/maximize controls. Display modes and On top are available inside it. Multiple note windows may remain visible together.

Windows use the existing sandbox, context isolation and disabled Node integration. Only registered app windows can invoke IPC. A floating window is bound to its account/task, rejects other-account reads and other-note window actions, and closes when the main account changes. No arbitrary URL, shell command or path is accepted.

Native bounds are stored per account/task in the app's private user-data directory, independently of the task-card dimensions. They restore on reopening and fall back to a visible monitor after display changes. Outer bounds are reapplied after the Windows frame exists to prevent DPI border size drift. Cloud layout uses logical in-app coordinates; native monitor coordinates stay device-local.

## Storage, compatibility and conflicts

Two new versioned document entities, workspaces and task_cards, join the existing UUID/CAS/outbox protocol. A task card's ID equals its task UUID, enforcing one independent presentation/assignment record per task. Workspace ownership and task ownership are checked by composite foreign keys. Only the authenticated verified-owner sync RPC writes the cloud records; direct client writes are revoked.

Workspace/card geometry, modes, minimized/closed state, assignments, color and topmost preference are persisted locally and synchronized after the new migration is applied. Active tab selection is a per-session UI choice. Each completed drag/resize emits one operation; intermediate frames are local UI drafts. Concurrent record edits retain local/cloud versions in Sync manager and require explicit resolution.

IndexedDB store version/name, SQLite file/table, snapshot schema version 1, existing task UUIDs, queued operations and conflicts are retained. Old snapshots receive empty layout collections in memory. Old backups are verified against their original checksum before optional collections are added; restores validate task/workspace references and create parents first.

## Backend checkpoint

The initial three migrations were applied and verified on 26 November. The additive 20261128000100_sticky_desk.sql migration creates two tables, three indexes, verified-owner read policies, same-owner foreign keys, layout/checklist validation and a compatible sync RPC extension. It does not remove existing rows, policies, UUIDs or receipts. The original validator is retained as a private helper.

On 28 November the official MCP connection failed OAuth refresh. A verified fresh listener completed projects:read/database:read/database:write login successfully. After reload, get_project_url and list_extensions now work. Live baseline preflight matches the three original migrations and reviewed function bodies; all 14 current tables have RLS and the proposed table names are available. The user stopped writes during diagnosis, so the new migration remains locally tested and unapplied live. Live workspace sync awaits resumed migration application/verification and personal signed-in acceptance. No account/email is created on the user's behalf.
