# TIMOZA development audit — 26 November 2026

## Scope and architecture

Audited the monorepo's shared types, domain/recurrence/countdown/backup logic, IndexedDB repository, Electron SQLite/IPC/native scheduler, Supabase transport and SQL, Auth/UI, build scripts, tests and documentation. No ancestor or repository AGENTS.md was found. Supabase is the implemented provider; Firebase was only a planning document and is now marked superseded. No Firebase account, SDK or resource is required.

Keep SQLite and IndexedDB names, snapshot schema version 1, workspace IDs, task UUIDs, durable operations and stored conflicts. Existing user databases have not been opened by the test runs; browser and Electron test profiles are isolated. Deadlines derive overdue status from absolute time and never complete tasks automatically.

## Confirmed defects fixed

- Removed the unsupported Testing Library `exact` option that failed strict TypeScript.
- Updated the saved local conflict draft after later edits; added a reviewed-version guard so another tab cannot silently invalidate a merge review.
- Stopped old sync engines after account transitions, retaining in-flight unacknowledged operations for receipt-safe replay.
- Added prompt debounced automatic synchronization while retaining the durable 30-second/reconnect retry path.
- Added explicit TokenHash confirmation/recovery screens, token removal from the address, no-referrer policy and optional custom email templates. The client-only app uses implicit callbacks with hosted default emails so a desktop-requested link can open in a browser; developer MCP OAuth remains separate.
- Added verified-email gating in the client and prepared database policies/RPC, Auth-derived profile creation, and server validation of synchronized fields and occurrence identities.
- Added restore-boundary validation for singleton settings, references, occurrence uniqueness and completion timestamps.
- Corrected deadline/history ordering for valid ISO timestamps with different UTC offsets.
- Added a public-client-key guard at build/runtime initialization, unused-code lint command, CI lint and stronger credential/database ignore patterns.

## Change inventory

Behavior/security: `packages/types/src/index.ts`, `packages/core/src/engine.ts`, `packages/core/src/backup.ts`, `packages/sync/src/index.ts`, new `packages/sync/src/public-config.ts`; `apps/web/src/App.tsx`, `Auth.tsx`, new `auth-actions.ts`, `context.tsx`, `Sync.tsx`, `Settings.tsx`, task/calendar/widget/history ordering; `apps/web/vite.config.ts`, `apps/web/index.html`, `vercel.json`.

Database: reviewed initial migration, additive `supabase/migrations/20261125223636_harden_sync.sql` and eight-index `20261125223841_foreign_key_indexes.sql`; `supabase/templates/confirmation.html`, `recovery.html`, local `supabase/config.toml` and rollback-only SQL acceptance script. All three migrations are applied to the dedicated hosted project. The first migration creates 14 tables. Tags are bounded labels in task JSON, recurrence rules are versioned series and occurrences have stable UUIDs plus server materialization. Device/backup metadata tables support optional workflows and are not claimed populated.

Tests: new Auth, public-key and restore-validation suites; expanded persistence/sync, SQL/RLS and UI tests. Other source import edits remove unused imports and formatting. No local storage reset or UUID conversion was introduced.

Docs/tooling: README, setup/security/architecture/deployment/validation, archived Firebase plan, new recovery strategy, `.env.example`, `.gitignore`, package lint command and CI.

## Validation results

Initial state: 61 tests passed, but TypeScript failed on a UI test option. That failure is fixed. The final suite passes 89 unit/integration tests, 12 Chromium workflows, six Electron tests, one built offline-PWA test and six packaged-app tests. Strict lint/build, the Windows installer build, Deno notification-function check and production dependency audit pass. Hosted schema/RLS acceptance passed with zero remaining fixture rows. Auth settings are configured; real email/account and two-client transport acceptance await the user's own registration. See VALIDATION.md for exact boundaries.

## External checkpoints

The user approved expanding only `timoza_supabase` for project `sbgltlkcubgwfsxrdeln`, retaining the existing two tools and adding only list_tables, list_migrations, get_publishable_keys, apply_migration, execute_sql and get_advisors. The live schema/history was inspected before applying the three compatible migrations. OAuth excludes secrets:read; the public client key came from the dedicated project's Connect dialog. Hosted Email/Password, verification, password minimum and exact local callbacks are configured. No destructive operation, existing-user deletion, billing change, paid service, production deployment or public release occurred.

GitHub destination approved: `https://github.com/mr-akibbhai/TIMOZA`, branch `main`. The remote is reachable and advertises no commits or branches; the user approved creating its initial main commit. Local main and origin are configured. Final commit/push and matching remote-hash verification remain pending the required live account acceptance and staged review. No force-push is authorized.

Automatic historical cloud backups and closed-browser push remain distinct from ordinary sync/native reminders. See RECOVERY.md for the backup strategy. Any provisioning/deployment requires plan/cost verification and the necessary explicit permission; none is silently enabled.

## Sticky desk follow-up — 28 November 2026

Read the complete new brief and inspected the existing source, staged files, remote history and approved MCP scope. Added first-class visual workspaces, one versioned card per task, controlled scrolling, independent modes/sizes, pointer/keyboard move/resize, close/reopen, mobile stacking, checklist editing/history and secure floating Electron notes. Existing task IDs, SQLite/IndexedDB names, data and outbox remain preserved.

New source: `apps/web/src/StickyDesk.tsx`, `sticky-desk.css`, `supabase/migrations/20261127191925_sticky_desk.sql`, `tests/unit/sticky-desk.test.ts`, `tests/e2e/sticky-desk.spec.ts` and `docs/STICKY-DESK.md`. Shared types/core/backup/repositories, App/TaskForm/navigation, main/preload and existing test suites were extended. Existing tests remain, with Overview workflows explicitly navigating to Overview now that Sticky desk is the default.

Confirmed fixes during QA: independent initial card placement; visible workspace creation on small screens; immediate checkbox feedback while persisting; exact native outer-bounds restoration after Windows frame creation. Development-server offline reload is tested after reconnect; the separate production PWA test verifies true offline reload.

MCP get_project_url failed OAuth token refresh. A minimal projects:read/database:read/database:write authorization attempt expired before callback. No new live schema access or migration is claimed. User has not registered and will do so personally after preparation. Code/installer verification and approved Git delivery proceed independently; live application/email/transport acceptance remain explicit blockers.

During callback repair, official CLI login completed successfully after a verified loopback listener and TCP check. Its process exited normally, closing the one-time listener. At that checkpoint the running connection needed reload and writes were paused during diagnosis. Subsequent resolution/application is recorded below. Automated verification passes 137 tests across unit/integration, browser, Electron, packaged Electron, PWA and SDK smoke suites. The installer matches all 44 built files.

Final follow-up: MCP URL/extensions now work. After exact baseline/function preflight, the user explicitly resumed migration. Sticky_desk was applied as hosted version 20261127191925 and its local filename aligned without changing SQL. Live verification passes for 16 RLS tables, 28 indexed foreign keys, owner policies, restricted grants, matching RPC/validator bodies, pure validator rejection cases, required email confirmation and anonymous HTTP denial. No account/email was created. The post-migration advisor retains two reviewed definer warnings, disabled leaked-password protection (a Pro-plan feature) and 26 unused-index INFO notices. The corrected hosted Windows CI passed. Personal registration and authenticated transport acceptance remain pending.
