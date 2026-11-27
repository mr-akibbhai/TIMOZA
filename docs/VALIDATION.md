# TIMOZA validation and delivery status

Updated **28 November 2026, Asia/Dhaka**. The sticky-desk application is implemented and locally verified. Full live completion is blocked on reloading the authenticated MCP connection, permission to resume live database work after OAuth troubleshooting, application of the new migration, and the user's own registration/email/cross-client acceptance. No test account or outbound Auth email was created on the user's behalf during this work.

## Implemented product

- Sticky desk is the default view; independent named/color-coded workspace panels contain task notes. Tabs switch spaces; All spaces shows several panels together.
- Notes show a clear title, single-line ellipsis preview, status and live countdown. The title opens full details; Expanded provides internal vertical scrolling without changing the description.
- Compact/Normal/Expanded modes, Small/Medium/Large presets, custom drag resizing, pointer/keyboard movement, independent minimized/closed states, task assignments and close/reopen are persisted.
- Mobile stacks panels and notes, retaining desktop geometry for later use. Workspace creation remains available at every tested breakpoint.
- Independent framed Electron note windows support native dragging/resizing/minimize/maximize, topmost preference, saved account/task-specific bounds and monitor recovery. Sandbox/context isolation/restricted IPC remain enabled. Windows frame/DPI size drift was fixed.
- Checklists are edited in task details and checked inside notes. Checking a checklist or passing a deadline never completes a task. Completion remains an explicit user action with permanent history.
- Existing categories/tags, priorities, task editing/cancellation/archive/soft deletion, recurrence, calendar, countdown, filters/search/sort, analytics, JSON/CSV backups, validated restore, notification settings, browser/native reminders and Mini widget remain implemented.

See [controls and storage](STICKY-DESK.md) and [change inventory](DEVELOPMENT-AUDIT.md).

## Data preservation and synchronization

SQLite and IndexedDB/Dexie remain the canonical local stores. Existing file/store names, snapshot schema version 1, task UUIDs, account/guest isolation, queued operations and conflicts remain preserved. Existing unassigned tasks appear in Inbox. Old backups are checked against their original checksum before empty layout collections are added. Restore validates ownership/references and creates parents first; it preserves existing records.

Workspaces and task_cards are independent versioned collections. Each task-card ID equals its task UUID. Completed gestures enqueue one durable operation; replay, CAS conflicts and explicit local/cloud recovery use the existing sync engine. Simulated two-client tests verify conflicting layout changes preserve both drafts and resolve without loops. Actual signed-in web/Desktop transport remains pending personal registration and live migration.

## Supabase — exact applied/pending state

Only sbgltlkcubgwfsxrdeln is authorized. The following were applied and verified on 26 November:

| Hosted version                 | Migration           | Status                                          |
| ------------------------------ | ------------------- | ----------------------------------------------- |
| 20261125223631                 | timoza_initial      | Applied; hosted verification passed             |
| 20261125223636                 | harden_sync         | Applied; hosted verification passed             |
| 20261125223841                 | foreign_key_indexes | Applied; eight missing-FK-index findings fixed  |
| 20261128000100 (local version) | sticky_desk         | Locally PostgreSQL-tested; **NOT applied live** |

The last hosted verification found 14 RLS-enabled tables, 24 foreign keys, profile creation trigger, revoked direct sync-table writes, confirmed-email owner policies, immutable history and receipt/CAS behavior. Historical rollback-only acceptance left zero fixture rows. It was not rerun after the user's instruction prohibiting accounts/emails on their behalf.

The new non-destructive migration adds two tables, three indexes, owner read policies, same-owner task/workspace foreign keys, geometry/checklist validation and a compatible RPC extension. It retains the earlier validator as a private helper and removes no rows, history, IDs or receipts. Local PostgreSQL executes all four migrations, verifies RLS on all 16 tables and tests assignment spoofing, direct-write denial, malformed input, replay and concurrent layout edits.

On 28 November get_project_url failed with OAuth token-refresh parsing failure. An earlier fresh login expired before callback. Callback diagnosis then verified port 65122 was free, started the official CLI listener on IPv4 loopback, checked ownership and TCP connectivity before sharing the link, and captured successful login with exit code 0. Process 24408 subsequently exited normally and its listener closed; it did not move to another port. The running MCP connection still requests authentication and needs reload/reconnection. Settings navigation was interrupted by manual input; the user was asked to restart only timoza_supabase. No secrets:read was requested. The latest user instruction prohibits database modifications during diagnosis; the new migration remains unapplied. Live schema/history must be inspected before any later application and its actual hosted version recorded. See OAUTH-TROUBLESHOOTING.md.

## Authentication and security

Last saved hosted configuration: Email/Password/signup enabled, required email confirmation, minimum password length 12, Site URL http://127.0.0.1:5173/ and exact redirects for that URL and http://localhost:5173/. Public Auth settings and anonymous task denial were verified on 26 November. Current live reinspection is blocked by the cached MCP connection requiring reload.

Registration, verification callbacks, login/logout, session persistence, password recovery and password update are implemented and locally tested. The user confirmed they have not registered yet and will enter their own email/password. Live verification/recovery emails and authenticated cross-device acceptance remain **pending**, not counted as passed.

The Free project uses default email templates. Default SMTP restricts recipients and email frequency; production arbitrary-recipient delivery needs custom SMTP. No SMTP provider, paid service or billing was enabled. Client-only implicit callbacks support desktop-requested links opening in a browser; tokens are consumed/cleared and protected by no-referrer/CSP. Public configuration alone is in ignored .env; private service keys/tokens/passwords were not retrieved or embedded in source.

The last hosted advisor review had two intentional authenticated SECURITY DEFINER WARNs (protected CAS RPC and verified-owner predicate), plus unused-index INFO on the empty schema. The eight missing-FK indexes were fixed. The new migration adds no public security-definer entrypoint. This is not a fresh live zero-findings claim; see [security rationale](SECURITY.md).

## Executed checks

| Check                                          | Latest result                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| Strict TypeScript and unused-code lint         | Passed                                                                  |
| Unit/integration, including all migrations/RLS | 98 passed across 9 files, including the final legacy-restore adjustment |
| Browser workflows                              | 23 passed                                                               |
| Requested widths                               | Passed: 375, 390, 430, 768, 1024, 1366, 1920px                          |
| Electron integration                           | 7 passed, including independent floating windows and restricted IPC     |
| Built PWA offline reload/create                | 1 passed                                                                |
| Isolated SDK/Auth initialization               | 1 passed; invalid test-only URL, no real account/email                  |
| Production web/Electron builds                 | Passed with final source and public project configuration               |
| Windows installer / packaged tests             | Final unsigned installer built; 7 packaged tests passed                 |
| Production dependency audit                    | No known vulnerabilities found                                          |
| Optional notification function                 | Previously Deno type-checked; unchanged and not deployed                |

Intermediate failures were investigated: overlapping initial assignments, hidden mobile workspace actions, delayed controlled-checkbox feedback, duplicate task-button labels, development-server offline reload expectations and Windows outer-bounds drift. Corrections were implemented without removing existing tests. Final automated results: 137 passed across the listed suites, zero failed and zero skipped. Manual live acceptance is pending separately.

Manual/pending checks: real registration/email/recovery; signed-in web/Desktop transport and concurrent offline edits; clean-machine installation/uninstallation, physical sleep/resume, multi-monitor and launch-at-login behavior. No hosted accounts are invented to substitute for the user's acceptance.

## Build, deployment and backup boundaries

Local app: http://127.0.0.1:5173/. Installer: release/TIMOZA-Setup-1.0.0.exe. Installer is unsigned, built for verification, and not installed/publicly released. SHA-256: f6245024f9c0ed76e89ba3741e167f5088f8b34c3946550eb24dd2774b2d8432. All 44 final desktop build files match the packaged ASAR bytes. CI builds/tests without uploading an installer for distribution.

No production website, public release, paid service or billing change was made. Closed-browser push infrastructure remains unprovisioned; native/open-tab reminders are supported while running. Historical cloud backup strategy/retention/recovery is documented in RECOVERY.md; ordinary sync is not point-in-time backup and no automatic backup worker was deployed.

## GitHub delivery

The first GitHub run for a496f408a7d599739c02f7afc71f26612fe11340 passed application checks and built its installer, then failed because electron-builder attempted implicit CI publishing and no publishing token was configured. The follow-up disables publishing explicitly with --publish never and limits the workflow token to contents: read. No publishing credential was added. Hosted rerun status is reported separately; this failed first run is retained in history.

Approved repository: https://github.com/mr-akibbhai/TIMOZA, branch main. The remote was rechecked and remained empty; the initial main commit/push is authorized. Intended source is reviewed for private data/secrets; .env, databases, profiles, build outputs and installers are excluded. Source commit/push proceeds after the local checks; its exact hash and verified remote status are reported in the delivery response. Live OAuth/email acceptance remains a separate explicit blocker. Never force-push.

## Next user action

Restart/reconnect only timoza_supabase so its saved successful OAuth login is loaded; do not start another OAuth URL or paste tokens/callback URLs. Verify project metadata first. Database modifications remain stopped under the latest troubleshooting instruction. Once the user resumes live setup, inspect schema/history, apply/verify the compatible migration and then register personally using LOCAL-ACCEPTANCE.md. No password or verification/recovery link should be sent in chat. Further implementation/testing resumes after that action; this report does not declare the full project complete.
