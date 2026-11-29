# TIMOZA validation and delivery status

For the current 1.2.1 candidate, use [final validation](FINAL-VALIDATION.md). The earlier 1.2.0 delivery is retained in [Product completion](PRODUCT-COMPLETION.md). Records below and the Phase 1/1.1 reports are historical evidence, not assumptions about the current checkout or a claim of live account acceptance.

Current local 1.1.0 multi-task notes candidate: see [implementation, preservation, tests and acceptance](MULTI-TASK-NOTES.md). This extends the uncommitted Windows Phase 1 work; it is not a production deployment or a live-authentication acceptance claim.

**Baseline record:** this document records the earlier delivered implementation. The subsequent uncommitted Windows Desktop 1.0.1 changes, current local test results and installer acceptance are documented in [Windows Phase 1](WINDOWS-PHASE-1.md). No commit, push, release, deployment or backend change is authorized as part of that local phase.

Updated **28 November 2026, Asia/Dhaka**. The sticky-desk application is implemented, built and locally tested. MCP OAuth works and the approved sticky-desk migration is now applied and verified live. Full live acceptance still awaits the user's own registration/email and authenticated cross-client tests. No account or outbound Auth email was created on the user's behalf.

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

Workspaces and task_cards are independent versioned collections. Each task-card ID equals its task UUID. Completed gestures enqueue one durable operation; replay, CAS conflicts and explicit local/cloud recovery use the existing sync engine. Simulated two-client tests verify conflicting layout changes preserve both drafts and resolve without loops. The live tables/RPC are now configured; real signed-in web/Desktop transport remains pending personal registration.

## Supabase — exact applied/pending state

Only sbgltlkcubgwfsxrdeln is authorized. The first three migrations were verified on 26 November; sticky_desk was applied after explicit resume approval on 28 November:

| Hosted version | Migration           | Status                                                 |
| -------------- | ------------------- | ------------------------------------------------------ |
| 20261125223631 | timoza_initial      | Applied; hosted verification passed                    |
| 20261125223636 | harden_sync         | Applied; hosted verification passed                    |
| 20261125223841 | foreign_key_indexes | Applied; eight missing-FK-index findings fixed         |
| 20261127191925 | sticky_desk         | Applied; live schema/privilege/validator checks passed |

Current hosted verification finds 16 RLS-enabled tables and 28 foreign keys. New owner policies, same-owner task/workspace references, primary/unique constraints, generated workspace column, indexes and denied direct client writes are present. All foreign keys have leading-column index coverage. New RPC/validator function fingerprints match the applied source; helper execution is revoked from anon/authenticated and the public RPC retains its pinned search_path. Historical rollback-only acceptance of the original schema left zero fixture rows; it was not rerun after the user's no-account instruction.

The non-destructive extension adds two tables, three indexes, owner read policies, same-owner task/workspace foreign keys, geometry/checklist validation and a compatible RPC extension. It retains the earlier validator as a private helper and removes no rows, history, IDs or receipts. Local PostgreSQL executes all four migrations and tests assignment spoofing, direct-write denial, malformed input, replay and concurrent layouts. Live pure validator checks accept valid layouts and reject negative positions, fractional sizes and invalid modes; an unverified owner predicate returns false. Anonymous HTTP reads of tasks, workspaces and task_cards all return 401.

The reviewed local filename was 20261128000100_sticky_desk.sql. It was renamed to the actual hosted UTC version 20261127191925_sticky_desk.sql without changing its SQL. Do not apply it again.

OAuth diagnosis verified a fresh official listener, TCP connectivity and successful CLI exit. After reload, get_project_url returned the exact TIMOZA URL and list_extensions returned 78 catalog entries. The approved eight tools/read_only=false configuration remains unchanged, using only projects:read/database:read/database:write and no secrets:read. The user then explicitly resumed migration and verification. See OAUTH-TROUBLESHOOTING.md.

Preflight verified the three existing migrations, 14 baseline RLS tables, available new names and exact reviewed baseline function bodies before application. Hosted history now records all four migrations.

## Authentication and security

Saved hosted configuration: Email/Password/signup enabled, required email confirmation, minimum password length 12, Site URL http://127.0.0.1:5173/ and exact redirects for that URL and http://localhost:5173/. On 28 November the public Auth endpoint returned 200 with email enabled, signup allowed and confirmation required; anonymous reads of all three task/workspace/card tables were denied.

Registration, verification callbacks, login/logout, session persistence, password recovery and password update are implemented and locally tested. The user confirmed they have not registered yet and will enter their own email/password. Live verification/recovery emails and authenticated cross-device acceptance remain **pending**, not counted as passed.

The Free project uses default email templates. Default SMTP restricts recipients and email frequency; production arbitrary-recipient delivery needs custom SMTP. No SMTP provider, paid service or billing was enabled. Client-only implicit callbacks support desktop-requested links opening in a browser; tokens are consumed/cleared and protected by no-referrer/CSP. Public configuration alone is in ignored .env; private service keys/tokens/passwords were not retrieved or embedded in source.

Post-migration advisors report two reviewed authenticated SECURITY DEFINER WARNs (protected CAS RPC and verified-owner predicate), one disabled leaked-password-protection WARN, and 26 unused-index INFO notices. [Supabase documents leaked-password protection as Pro-or-above](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection); the Free project was not upgraded. No missing-FK-index finding remains and no new public security-definer entrypoint was added. See [security rationale](SECURITY.md).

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

The first GitHub run for a496f408a7d599739c02f7afc71f26612fe11340 passed application checks and built its installer, then failed at implicit publishing because no token was configured. The follow-up explicitly sets --publish never and contents: read. Corrected application commit a89b7f14957ba70b6010653ded5242690dbfa530 passed [hosted Windows validation](https://github.com/mr-akibbhai/TIMOZA/actions/runs/46054700081), including installer construction and all seven packaged tests. The first failed run remains in history. No publishing credential was added and no public release was created.

Repository: https://github.com/mr-akibbhai/TIMOZA, branch main. Implementation commit a496f408a7d599739c02f7afc71f26612fe11340 and packaging correction a89b7f14957ba70b6010653ded5242690dbfa530 were pushed without force and their remote hashes verified. All 111 source files passed private-credential/path review. Environment files, databases, profiles, builds and installers are excluded. The final migration-alignment/report commit is recorded in the delivery response. Live email/account transport acceptance remains pending.

## Next user action

No further OAuth flow, MCP restart or migration approval is needed. Register personally using LOCAL-ACCEPTANCE.md, verify the actual email, then return control for authenticated web/Desktop/offline/conflict acceptance. Password recovery and changed-password login will also be checked by the user. Never send passwords or verification/recovery links in chat. This report does not declare the full project complete before those checks.
