# TIMOZA feature guide

**Keep your time visible. Keep your progress moving.**

- **Timoza Web:** responsive task workspace, Sticky Desk, task lists/calendar/countdown, local IndexedDB, PWA offline app shell and verified-account cloud sync.
- **Timoza Desktop:** the shared interface plus SQLite, tray, opt-in startup and independent native windows. Each named sticky note holds multiple tasks. Legacy per-task windows remain available.
- **Timoza Mini:** the existing Windows compact widget and native Android Home Screen Widget for a user-selected task/countdown. Android has a bundled Capacitor interface and Kotlin native integrations.

Tasks have stable UUIDs, deadlines with stored timezones, descriptions, priority/category/tags, optional reminders/checklists and recurring schedules. Countdowns derive from deadlines and current time. Expiry means Overdue; only an explicit action completes a task. Move changes note membership, retaining identity/history. Complete/reopen, cancellation, archive and confirmed soft deletion preserve audit history.

History supports search and filters, immutable event snapshots when available, individual/bulk hide, clear-view confirmation and restoration. Hiding is account-scoped and device-local; it never erases audit/outbox records. Older events accurately show unavailable original context.

Offline edits queue durable operations. Reconnection uses versioned compare-and-swap and explicit conflict resolution. Recurring occurrence IDs are deterministic. Local and cloud accounts remain isolated. See [accounts](ACCOUNT-GUIDE.md), [Windows](WINDOWS.md), [Android](ANDROID.md), [sticky controls](STICKY-DESK.md) and [updates](UPDATES.md).
