# Security and privacy

## Boundaries

- Only the dedicated TIMOZA project is authorized. No other source tree, database, key or deployment configuration is used.
- Electron renderer: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`; the preload exposes narrowly scoped methods and removable subscriptions. Navigation and new windows are denied. IPC validates the originating window, top-level frame, exact file URL, UUID and command.
- The renderer cannot request arbitrary paths, SQL, shell execution, URLs or operating-system commands. SQLite and widget preference filesystem access remain in main.
- Production web content has a restrictive CSP. React escapes descriptions and notes; no raw HTML rendering or dynamic evaluation is used. Development removes CSP only to allow Vite's refresh preamble.
- All 16 hosted application tables have RLS. Reads require the owner UUID from `auth.uid()` and a confirmed Auth email. Direct insert/update/delete privileges on synchronized tables are revoked. The fixed-allowlist sync RPC validates complete document shapes, ownership, timestamps, versions, bounded fields and immutable occurrence identities under transaction locks. Related records use owner-aware composite foreign keys. Historical events cannot be updated through the RPC. Both the initial policies and applied sticky-desk extension have been inspected live.
- The public Supabase key is not a secret. Auth refresh/access tokens are managed by Supabase's client session storage. Passwords are sent to Supabase Auth and never written into domain storage or logs. Service-role, scheduler and VAPID private keys belong only in a future server function environment; that optional worker has not been deployed or provisioned.
- Client builds reject `sb_secret_` keys and JWTs with a non-anon role before bundling. The hosted Free project uses default email templates with the supported client-only implicit callback; fragment tokens are consumed/cleared by the SDK and are not sent to servers. The app uses a no-referrer policy and CSP. Optional custom TokenHash links are removed from the address and exchanged only after explicit continuation. Custom SMTP/Pro was not enabled; no real verification/recovery email is claimed tested until the user verifies it.

## Hosted advisor review

Hosted schema/advisor statements below describe their dated prior inspections. On 30 November the custom Supabase MCP tools were unavailable, so no fresh authenticated schema/advisor review is claimed. Read-only probes with the dedicated public key confirmed Email/Password enabled, signup enabled, email confirmation required, and anonymous task/workspace/card reads denied (401). No account, email or production record was created to obtain those results.

The live schema has 16 RLS-enabled tables, 28 foreign keys, revoked direct task/card/workspace writes and server-only scheduler privileges. Historical rollback-only acceptance verified the original authorization/CAS/history behavior and left zero fixture rows. The new schema was inspected and its pure validators checked without creating accounts or records. Per the user's instruction, no live test accounts or emails will be created on their behalf.

Eight missing-FK-index notices were fixed by `20261125223841_foreign_key_indexes.sql`. The remaining unused-index informational notices are expected on a new empty schema; indexes were retained.

The security advisor reports two [authenticated SECURITY DEFINER warnings](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). These are reviewed, intentional entry points: `apply_sync_operation` checks verified auth.uid(), fixed entity allowlist, matching payload/record ownership, parent FKs, complete payload shapes, immutable occurrence identity, receipt fingerprints and CAS under transaction locks. `is_verified_owner` only answers whether the supplied ID equals the caller and that caller has a confirmed email; it exposes no other user's data. Both pin search_path; anonymous execution is revoked. Definer privileges are necessary because direct client writes and Auth-table reads remain revoked. Do not dismiss these notices as absent or switch to unrestricted writes to remove them.

- Backups are private plaintext exports. SHA-256 checks accidental corruption; it is not encryption or proof of authenticity. Restore verifies original workspace ownership and all references and never replaces existing records. Keep downloaded backups in your own protected storage.
- Local SQLite and IndexedDB are not encrypted at rest. They inherit the current Windows/browser profile's protection. Shared or untrusted computers need operating-system account controls and disk encryption. Electron session storage is profile-local; no claim of hardware-backed token protection is made.

## Verification

The 1.2.1 key guard normalizes whitespace and accepts public publishable/anon key formats only. Regression cases first demonstrated acceptance of private-key fixtures wrapped in whitespace/quotes or a Bearer prefix, and invalid key strings; all now fail safely. Client initialization normalizes public inputs and rejects private credentials before calling the SDK. Hosted Production and release-candidate preflight also require the exact dedicated TIMOZA URL and a public key. Missing configuration cannot silently become a newly published offline-only Production bundle. Optional local/offline builds remain available.

The 30 November production dependency audit reports no known vulnerabilities. The complete toolchain audit retains two development-only advisories: [esbuild path traversal on its Windows development server](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr), low, and [minimatch pattern amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249), moderate. This project uses esbuild's build API rather than its serving API; reviewed packaging calls use fixed project patterns and the default minimatch optimization level 1, while the reported amplification requires level 2 or above. Neither package is imported by application source or included as a runtime node_modules tree. The findings remain documented; no forced major-version override or audit suppression was introduced.

The test suite runs the actual SQL migration in embedded PostgreSQL with distinct authenticated/anonymous roles. It checks RLS on every table, cross-account read isolation, ownership spoof rejection, revoked direct writes, composite foreign keys, event immutability, idempotent operations, stale-version conflicts and inaccessible scheduler functions. This verifies SQL behavior; it does not substitute for a final hosted Supabase configuration review.

Electron tests exercise the real app, restricted API, absence of Node globals in renderers, independent topmost widget, cross-window changes and restart persistence. Source configuration is also reviewed for context isolation and sandboxing.

Before a public release, validate the hosted Auth redirect allowlist and email settings, run live multi-device tests, review dependency advisories, sign the Windows installer with your certificate, and confirm the production site's security headers. Do not deploy until explicitly approved.

Architecture decisions follow [Electron's security guidance](https://www.electronjs.org/docs/latest/tutorial/security) and [Supabase's RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Sticky-note windows and schema extension

Floating note IPC accepts only enumerated actions, UUID account/task IDs and boolean topmost preferences. A note window cannot read another account or control another note window. Main-account changes close prior-account notes. The original exact bundled-file, top-frame, registered-window, sandbox and context-isolation gates remain enabled. Window positions live in private app user data, never the source repository.

The applied sticky-desk migration grants owner/verified-email SELECT only; writes remain RPC-only. Same-owner task/workspace foreign keys prevent assignment spoofing. Bounded integral geometry, valid modes, checklist types/lengths and duplicate checklist IDs are validated server-side. Local PostgreSQL tests cover these boundaries, direct-write denial, replay and stale workspace drafts. Live policies/grants/constraints and pure validator checks pass. No new security-definer entrypoint was added.

## Fresh live review — 28 November

OAuth and approved migration access work. Post-migration advisors report two reviewed definer-function warnings, 26 unused-index informational notices and a disabled leaked-password-protection warning. [Supabase documents leaked-password protection as Pro-or-above](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). The Free plan, billing and Auth settings were not changed. All 16 live tables have RLS; normalized RPC/validator bodies match the reviewed source. All 28 foreign keys have index coverage. Anonymous reads of tasks/workspaces/cards return 401, direct authenticated writes are denied and unverified-owner checks return false. This is not a zero-findings report or a substitute for the user's signed-in acceptance.
