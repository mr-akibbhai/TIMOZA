# Architecture

The 1.2.1 Windows/Web candidate retains native multi-task workspace windows, offline-first persistence and signed-update preparation. Android integrations below describe preserved architecture and are outside this release's development/validation scope. See [product completion](PRODUCT-COMPLETION.md) for executed validation versus outstanding acceptance.

## Platform extensions

Existing `workspaces` represent multi-task notes and `task_cards.workspaceId` represents membership. No additional cloud table or migration is required. History optionally captures immutable task/note context; hide/restore preferences remain device-local and account-scoped. Archive moves task cards and retains note/task/event records. Native window state is kept separately from cloud task geometry.

Windows dashboard Auth controls auxiliary-window restoration. A note renderer cannot initialize an account or execute global sync/restore commands. The updater runs in main with a fixed TIMOZA GitHub origin, stable-version checks, pinned Ed25519 metadata, bounded verified downloads and explicit installation confirmation. Build output is self-contained; redundant root `node_modules` are excluded from desktop packages.

Android bundles the same React UI in Capacitor, using the existing IndexedDB repository/outbox. Kotlin projects only the active account's task IDs/titles/deadline milliseconds into private widget preferences. Native RemoteViews/Chronometer handle display; account changes invalidate stale projection/selection, while restoring the same account retains its selection. Native local notifications are reconciled on task changes/resume. Native document-picker exports reuse shared backup/CSV validation. No native service-role credential or independent background cloud sync is introduced.

Production web builds emit public `version.json` source/version metadata for independent deployment checks. GitHub candidate workflows are manually triggered and do not publish releases. Public binary signing/publication and emulator acceptance are deferred by the owner.

## Domain and lifecycle

`packages/types` defines validated shared models. Tasks store an absolute ISO UTC deadline and a separate IANA timezone. Only `open`, `completed` and `cancelled` are stored lifecycle values; upcoming, due soon (within 24 hours) and overdue are derived from the clock. Completion timestamps and activity events are written in the same local transaction as the task change. Deletion is a tombstone, and archiving is separate from completion. No maintenance operation removes historical records.

Countdowns compute deadline minus `Date.now()` on every visible tick. They never decrement a persisted duration. An elapsed deadline is an explicit expired state and clamps every displayed remaining component to zero. Temporal handles wall-clock editing and recurrence, including DST; nonexistent or ambiguous editor input is rejected so the user chooses an unambiguous time.

Recurring series hold their template and rule. Each generated task is an individual occurrence. UUIDv5(series UUID, local date key) is stable across devices, and PostgreSQL additionally enforces unique owner/series/date keys. Maintenance catches missed occurrences and extends a 90-day horizon, bounded to 500 generated occurrences per pass. Monthly day 31 clamps to a shorter month's last day. Skips are persisted as both a cancelled occurrence and a series exception.

## Persistence

SQLite file export uses a flushed, exclusively created temporary sibling and atomic replacement. Transient Windows sharing/permission failures receive bounded retries (860ms total); the destination is never deleted as a workaround. If a save fails permanently, the command throws and the previous in-memory account row is restored, matching the unchanged durable file. Other accounts and all existing storage paths/schema remain unchanged.

The renderer only knows `Repository.read/execute/subscribe`. Browser commands run inside one Dexie IndexedDB read/write transaction. Desktop commands run in Electron main, through a restricted preload bridge, against SQLite via SQL.js. SQLite snapshots are exported to a temporary file and atomically renamed after transactions. The local workspace is a versioned aggregate containing typed document collections, an outbox and conflicts. This avoids partial writes across task/event/reminder changes. It is optimized for personal workspaces, not millions of records; a future migration can normalize the local snapshot without changing the repository API.

Each workspace is keyed by its local UUID or authenticated Supabase UUID. BroadcastChannel invalidates other browser tabs. Electron main broadcasts changes to all registered renderer windows. TanStack Query owns the loaded snapshot; Zustand owns only navigation/search/toast state. React Hook Form and Zod validate task forms.

## Synchronization

Every document change appends a UUID operation with `baseVersion` and its full record. Writes save locally before network access. The processor pushes operations in order, skips conflicted records, retries failures, then pulls paginated owner-visible documents. Local pending records are not overwritten by a pull.

The PostgreSQL RPC validates `auth.uid()`, allowed table names, IDs, payload size and ownership. Advisory transaction locks serialize an operation key and record key. A previously applied operation returns its stored result; altered content with the same operation ID is rejected. A stale base version returns the current cloud record as a conflict. User-facing conflict review retains both complete records and can select local, remote or individual merged fields. A resolution queues another CAS operation against the reviewed remote version; another concurrent edit produces another review instead of silent loss.

Direct client writes to synced tables are revoked. Only the RPC can change them. RLS controls reads, and composite foreign keys prevent a task from referring to another owner's category, series or related records. Cloud task occurrence rows are materialized by the RPC. Events are insert-only. Every table, including operational tables and subscriptions, has RLS.

## Synchronization recovery

The sync engine stops scheduling requests and acknowledgements when its account/workspace is disposed. A response lost after a server commit leaves the receipt-keyed operation queued for safe replay after restart. Conflict drafts track later local edits, and review commands reject an outdated local version before changing either draft.

## Cloud schema and verification

The active backend is Supabase Auth/PostgreSQL. The first migration defines 14 tables; hardening validates synchronized document shapes, requires confirmed email for owner reads/writes, creates Auth-derived profiles and protects occurrence identity. A third migration covers the eight foreign keys flagged by the live advisor. All three are applied to the dedicated project and exercised in embedded PostgreSQL. Hosted rollback-only acceptance additionally verified ownership, replay, stale writes and immutable history; it left no fixture accounts or records.

Tags are bounded task `labels` arrays in the shared JSON document, with no independent tag ownership or mutable tag metadata. Recurrence rules are versioned series documents; occurrences retain their UUIDs in `tasks` plus server-generated `task_occurrences`. Device and backup metadata tables are reserved for the corresponding optional workflows; they are not falsely presented as populated by the current client.

## Desktop

Dashboard and Mini use the same renderer with separate hash routes. Closing a window hides it; the tray owns application lifetime. Quit is explicit. Widget preferences and bounds persist locally; off-screen bounds recover to a visible display. Native scheduling occurs in main every 15 seconds and on power resume. IPC validates the originating main frame, window and exact bundled file path, validates UUIDs and commands, and exposes no shell or filesystem function.

## Web/PWA

Vite produces static assets. The PWA build generates correctly sized PNG icons and a revisioned cache listing every bundled chunk. Same-origin app-shell assets are cached; Auth/API responses are not. IndexedDB stores domain data independently of the cache. The push worker and native scheduler have durable de-duplication records. Notification support is capability- and permission-aware.

## Backup

Backups contain schema version, export date, workspace ID, timezone and all typed domain collections. SHA-256 covers canonical JSON, so key order is irrelevant. Import validates size, schema, checksum, ownership, duplicate IDs and references. The preview requires confirmation; restore adds absent IDs and preserves existing records. The outbox is rebuilt for imported records. Active conflicts and outbox internals are device-local and are not exported. Cloud sync is a live replica, not a versioned disaster-recovery service.

## Sticky desk extension — 28 November 2026

`workspaces` and `task_cards` are versioned domain collections using the same durable queue, receipts and explicit conflicts. The SQLite aggregate table named workspaces remains unchanged; it is distinct from the new visual workspace collection inside each snapshot. Legacy snapshots gain empty collections without changing schema version or UUIDs. Backup checksums are verified before defaults are added.

The additive sticky-desk migration is applied live as 20261127191925 after explicit resume approval. Live verification confirms 16 RLS tables, 28 foreign keys, protected helper/RPC grants and matching validator bodies. See VALIDATION.md for exact results and pending personal account/transport acceptance. Floating task windows use the trusted-window IPC gate, bind account/task IDs and reject other-account requests. Native monitor bounds stay device-local; logical in-app layouts use cloud synchronization.
