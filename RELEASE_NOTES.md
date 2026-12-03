# TIMOZA 1.0 UX update — local work, 4 December 2026

Technical package version remains 1.3.0. Existing 1.2.1 and 1.3.0 release artifacts are preserved. These changes are not committed, deployed or published.

- Normal Windows stacking, visible minimize/hide controls, tray Show Window and intentional Exit TIMOZA.
- Stable Active deadline ordering, reversible Done tasks at the bottom, and a separate per-task archive cross.
- Persistent automatic deadline completion with deterministic replay identities; explicitly reopened expired tasks remain Active for that deadline.
- Clear Add to This Note and Create New Note flows, optional names, and the existing identity-preserving archive restoration.
- Product label TIMOZA 1.0, with internal version/update compatibility preserved and no database migration.

See [behaviour, expiry semantics and validation boundaries](docs/UX-BEHAVIOUR.md).

## Historical TIMOZA 1.3.0 local candidate — 1 December 2026

Keep your time visible. Keep your progress moving.

- Minimal, frameless desktop paper notes with multiple vertically stacked tasks and one top-left navigation menu. Tasks scroll inside each note; fresh windows adapt to content until manually resized.
- Independent, inline multiline **Syllabus** sections reuse the existing description field. Saves check the task version; a stale draft stays visible for review instead of replacing newer text.
- Each task retains its own deadline, timezone and wall-clock countdown. Sleep/resume and clock/display-change handling reuse the existing native lifecycle.
- Separate **Previous Tasks** window with search, active/completed/archived filters and restoration of the original task UUID and note. Task title/right-click menus expose completion, editing, movement and confirmed deletion without permanent toolbars.
- Completing one task leaves the other tasks active; an all-completed note closes. Repeated restores reveal the same native window and never clone tasks.
- Existing advanced management, recurrence, backups, conflicts, Mini, authentication and synchronization remain available. Notes restore per account with saved bounds, pin and scroll preferences.
- No database migration, hosted data change or backend replacement. Existing SQLite/IndexedDB records and outbox are preserved; unassigned legacy tasks receive a reusable owner-specific note only when opened.

This is an uncommitted local review candidate. Stable 1.2.1, production and its versioned binaries remain unchanged. See [1.3 validation and acceptance limits](docs/PAPER-NOTES-1.3.md); local tests do not establish live account/email or cross-device acceptance. Unsigned candidates are not trusted public releases.

# TIMOZA 1.2.1 candidate — 30 November 2026

Keep your time visible. Keep your progress moving.

- Reject private Supabase keys even when pasted with whitespace, quotes or a Bearer prefix, and reject invalid key formats before bundling or SDK initialization. Normalize public configuration at the client boundary.
- Require the dedicated TIMOZA project and a public publishable/anon key for hosted Production and release-candidate builds. Missing configuration fails before producing a new bundle; error messages never include key values.
- Include only cloud-input presence/project-match booleans in source metadata, so deployment readiness can be inspected without revealing values. These booleans do not claim successful authentication or synchronization.
- Preserve optional local/offline builds, all task UUIDs, SQLite/IndexedDB stores, synchronization queues and existing task/note features. No database migration is required.
- Await the initial Electron document in automated launchers before starting the existing feature assertions. A controlled 6.5-second startup delay reproduces the original setup race; assertions and time limits remain unchanged.
- Validate both installer and portable archives, then launch each extracted packaged application with isolated test profiles. Packaged tests no longer rely on the separate unpacked build folder.
- Run guarded Web/Desktop production builds in CI with the two dedicated public repository variables. Ordinary pushes validate Windows/Web; existing Android jobs are retained behind an explicit manual opt-in and are outside this release.
- Correct the existing Vercel project's missing Production variables and the dedicated Supabase project's Site URL/production redirect, retaining localhost development callbacks. No database migration or SMTP/password/verification change is included.
- Preserve the last durable SQLite state when a file save fails. Write/flush an exclusive temporary sibling, retry transient Windows replacement locks for a bounded interval, and restore the previous in-memory account row on permanent failure. Eight new regression cases cover lock, disk/flush failure, restart and account isolation.

Production account, email and cross-device acceptance must be verified separately. This is a review candidate; it is not a signed or publicly published binary release.

# TIMOZA 1.2.0 candidate

Keep your time visible. Keep your progress moving.

- Multi-task native sticky notes with independent windows, pin/geometry/scroll restoration, safe task movement and note archiving.
- Retained history snapshots and account/device-scoped hide/restore controls.
- Bundled Android Capacitor application, Kotlin Home Screen Widget, native reminders, lifecycle refresh and account projection isolation.
- Desktop stable-update check, signed metadata verification, verified installer download and explicit installation confirmation. Production signing/update acceptance is deferred; untrusted updates cannot install.
- Windows installer and portable-candidate build commands, checksums, production source metadata and manually triggered candidate workflows.
- Windows/Android/account/update/privacy/troubleshooting guides and broader regression/security coverage.

No cloud schema migration is required. Existing task/note IDs, local storage and outbox/conflicts are preserved. Android release signing and public binary releases are deferred by the owner. Live account/email/cross-platform and physical-device acceptance remain distinct from local automated checks. The final product-completion report records exact executed results and deployment status.
