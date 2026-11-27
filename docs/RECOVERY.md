# Recovery and backup strategy

## Preserve local data

Keep the existing IndexedDB database name (`timoza-local-v1`), workspace keys, SQLite file (`timoza.sqlite`), record UUIDs and snapshot schema version 1. This development pass does not reset, relocate or convert them. Automated tests use fresh temporary browser/Electron profiles, never the user's existing application data.

Manual JSON export includes all domain collections, original UUIDs and workspace ownership, plus a canonical SHA-256 checksum. Restore validates model fields, a single workspace settings record, references and unique occurrence identities before a transaction. It merges absent IDs without replacing current records. Existing drafts and queue entries are retained. Outbox receipt internals and the alternate remote copies in conflict review are device-local; resolve/export important conflicts before retiring a device. JSON exports are private plaintext, not encrypted archives.

## Migration recovery

Both SQL migrations use explicit transactions. An error rolls back that migration; do not mark it applied or rerun other migrations blindly. Inspect TIMOZA's migration history and table definitions before deciding what remains. Never reset a hosted database or run DROP/TRUNCATE to recover an installation.

The second migration is additive hardening over the first. It preserves rows and UUIDs, changes authorization policies, adds validation functions and an Auth-profile trigger, and backfills missing profile IDs. Existing malformed documents, if any, need an owner-approved repair plan; do not silently delete them. Existing unverified accounts will need to confirm their email before cloud access. An application rollback must retain the database and its receipt/history records. Prefer a reviewed forward correction over destructive down migrations. Any operation that would discard data requires a separate explanation and explicit approval.

## Automatic cloud backup strategy — not deployed

Synchronization automatically copies acknowledged edits to PostgreSQL while the account is online; it is a live replica, not a historical backup. The active hosted plan, provider backup availability and recovery retention have not been inspected with the current two MCP tools.

For versioned TIMOZA backups, prepare a daily server-side snapshot from a consistent PostgreSQL transaction, validate records and checksum, then write a private owner-scoped object to Supabase Storage. Keep a manifest with schema version, owner, creation time and counts; verify the object before recording success. Retention or deletion must be explicitly approved. Restore downloads the selected snapshot to the existing validated, confirmed merge workflow. Bucket policies must deny cross-account access and public listing. A scheduler and backup worker need trusted server-only credentials; no private key belongs in either client.

Provisioning the private bucket, deploying the worker, selecting retention and enabling a scheduler are blocked on project inspection, permission approval and confirmation that the selected plan incurs no unapproved cost. None is enabled by this repository change. Manual JSON export is available now; a claim of working automatic historical cloud backups would be premature.
