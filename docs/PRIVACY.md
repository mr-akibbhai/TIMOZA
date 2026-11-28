# Privacy and security notes

TIMOZA stores task content locally in IndexedDB (Web/Android) or SQLite (Windows). Signing into the dedicated TIMOZA Supabase project synchronizes that account's task records, notes, lifecycle events, settings and queued operations through HTTPS. Local guest data is not silently reassigned to a signed-in account. Auth/session credentials are handled by Supabase's client and kept out of task backups and widget projections.

The public Supabase project URL and publishable/anon key are client configuration. They do not grant service-role privileges; owner RLS and verified-account checks protect cloud records. Never put service-role keys, database passwords, SMTP passwords, access tokens or signing keys into frontend variables. Build guards reject private client keys. No product analytics/telemetry service is added by this implementation.

Windows windows use sandboxing, context isolation, disabled Node integration, sender/account/command validation and restricted preload APIs. The desktop updater contacts only the fixed TIMOZA GitHub release endpoints and approved GitHub asset redirects. Signed metadata and file hashes are required before an installer is offered. Automatic checks are inactive until an owner trust key is pinned.

Android widgets cache only the current account UUID and active task IDs/titles/deadlines in private application preferences. Signing out or switching accounts clears that projection and old pending notifications. Widget titles are visible on the Home Screen by design; avoid selecting sensitive tasks on a shared screen. Android backup/device-transfer rules exclude app data. This is application sandboxing, not a claim that task databases are encrypted against a compromised OS or an unlocked account.

TIMOZA exports are explicit user actions and may contain private task data; store them securely. Browser/site-data clearing or Android uninstall/clear-storage can remove local-only data. Confirm cloud synchronization and export important backups before those actions. Desktop uninstall deliberately retains application data.

No billing, paid services, new cloud projects or unrelated project access is needed. Public binary publication/signing is deferred by the owner. Live Auth/email and cross-device acceptance must use the owner's accounts; automated fixtures do not establish those results.
