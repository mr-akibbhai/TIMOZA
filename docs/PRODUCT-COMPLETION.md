# TIMOZA 1.2.1 Windows/Web delivery

**Keep your time visible. Keep your progress moving.**

Current scope: Timoza Web, Timoza Desktop and Timoza Mini. Android is explicitly outside this release; its source and optional workflow configuration are preserved. The audit began from clean local/remote `main` at `773abbd51ab44567f3076057b8063786d5fc5821` on 30 November 2026 (Asia/Dhaka).

## Implemented and reviewed

Existing task CRUD, UTC deadline/countdown, recurrence, history, archive, multi-task notes, independent native windows, pin/geometry/scroll restoration, tray/startup preferences, SQLite/IndexedDB and account-scoped persistence were inspected and retained. Countdown derives from the actual deadline/current time, and native renderers refresh after wake and clock changes. The confirmed Windows SQLite replacement failure was hardened without changing storage paths, schema or UUIDs.

Cloud transport retains durable operations, idempotent CAS writes, retry/reconnect, owner checks and explicit conflict review. Supabase owns account sessions; native auxiliary windows cannot initialize independent cloud accounts. Restricted IPC checks the registered window, top-level bundled document, account and task/workspace scope. App shutdown captures window preferences and closes the local store. No storage schema/data migration is required for this release.

## Confirmed problems corrected

1. The existing Vercel project had no Production variables. Both dedicated public Supabase fields are now saved for Production only, without duplicates or private keys.
2. Supabase's default Site URL still pointed at local development. The verified production origin and exact redirect are now saved; both localhost redirects remain.
3. Windows CI used the optional-cloud build. It now runs the guarded Production build with the existing public repository variables.
4. Android jobs ran on ordinary pushes despite the requested release scope. Their definitions remain available behind an explicit manual opt-in; three Android-only TypeScript cases are explicitly excluded from the Windows/Web test command.
5. Packaged tests launched the adjacent unpacked folder. They now verify/extract each actual installer/portable archive and launch its embedded application with isolated profiles.
6. An actual packaged run reproduced Windows EPERM during rapid SQLite file replacement (25 passed, one failed). The writer now flushes an exclusively created temporary sibling and retries only temporary sharing/permission failures for at most 860ms. It never deletes the destination. A permanently rejected save restores the exact previous in-memory account row, avoiding changes that disappear on restart. Eight regression cases exercise real files/SQLite with injected lock, write and flush failures.
7. Delivery reports described already-committed work as uncommitted and retained old configuration blockers. Current reports distinguish this audit from historical Phase 1/migration records.

## Build and verification evidence

See [final validation](FINAL-VALIDATION.md) for executed totals, artifact/provenance checks and remaining acceptance. Local and hosted results are separate. A generated executable is **Built**; only the tested extracted payload is **Verified**. The interactive installer wizard and portable wrapper are not silently run against the existing user's data.

The source commit, remote push result, hosted Windows check and exact deployed production SHA are reported in the final delivery response after they exist. Generated checksums and build metadata remain in ignored output directories. No public Release, signing identity, paid service or automatic-update acceptance is implied by source delivery.

## Remaining acceptance boundaries

- Owner-driven registration, email verification/recovery, login/logout and same-account Web/Desktop sync, including concurrent offline edits. No account or outbound email is created on the owner's behalf.
- Default Supabase SMTP restricts recipients/rate; a broadly usable production sender needs separately approved SMTP configuration. Email confirmation remains required.
- Disposable clean-machine installer/uninstaller and real Windows startup, notifications, monitor/DPI and sleep/wake checks.
- Owner signing/public binary publication and signed two-packaged-version update acceptance, previously deferred. The updater fails closed without a pinned authenticity key.

No database migration, user/data deletion, unrelated project access, broad Vercel grant, blocked token helper, billing change or Android work was performed. See [Windows installation](WINDOWS.md), [deployment](DEPLOYMENT.md), [security](SECURITY.md) and [account setup](SETUP.md).
