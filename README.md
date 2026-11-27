# TIMOZA

**Keep your time visible. Keep your progress moving.**

A TypeScript sticky-note desk for the web and Windows. Independent workspaces contain movable, resizable task notes with compact/normal/expanded modes, scrolling descriptions, checklists and live countdowns. Local-first tasks, calendar, permanent activity history, recurrence, reminders, independent floating Electron notes and the Mini widget share the same durable sync model.

See [sticky desk controls and persistence](docs/STICKY-DESK.md) and [current delivery status](docs/VALIDATION.md).

## Run locally

Use Node.js 24 LTS and pnpm 11.25.0. From this repository in PowerShell:

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:5173. No cloud account is required for local use. New workspaces contain the default categories and **no sample tasks**.

Build and launch Windows desktop:

```powershell
pnpm build
pnpm desktop
```

Build the Windows installer:

```powershell
pnpm dist:win
```

The installer is written to `release/TIMOZA-Setup-1.0.0.exe`. It is unsigned unless a signing identity is supplied to electron-builder. Neither running a build nor launching the app installs it into Windows.

## Cloud configuration

The dedicated TIMOZA project is **`sbgltlkcubgwfsxrdeln`**. Its three versioned migrations have been applied and verified, including hosted RLS/security acceptance. Email/Password, required email verification, a 12-character password minimum and exact local redirects are configured. The public client key is saved in ignored `.env`. Do not create a duplicate project or use another project's database or credentials.

Applied migration files are `20261125223631_timoza_initial.sql`, `20261125223636_harden_sync.sql` and `20261125223841_foreign_key_indexes.sql`; do not reapply them. Vite reads the repository environment through its explicit `envDir` and rejects private keys before bundling. Live registration/email/recovery and signed-in cross-device acceptance await the user's own registration; code, mocked tests and SQL acceptance are reported separately in `docs/VALIDATION.md`.

The 28 November sticky-desk migration `20261128000100_sticky_desk.sql` adds workspaces/task cards and extends the protected sync RPC. It passes local PostgreSQL/RLS tests but has **not been applied live**. Minimal-scope OAuth/read access and live baseline preflight now work. Database writes remain stopped under the latest troubleshooting instruction; resuming and verifying the new migration is required before cloud layout synchronization is ready. Local storage remains usable and existing records are preserved.

```dotenv
VITE_SUPABASE_URL=https://sbgltlkcubgwfsxrdeln.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_CLIENT_KEY
```

Do not put a service-role key in any `VITE_` variable. Registration, verification, sign-in, recovery, session refresh, and password changes use Supabase Auth. Email delivery and redirects require project configuration. See [cloud setup](docs/SETUP.md).

Local and signed-in workspaces are isolated. Signing in opens that account's cloud workspace; signing out returns to local work. A backup can only be restored to its original workspace. This deliberately avoids silently assigning private local data or another account's backup to an account.

## What is implemented

- Task creation/editing, categories, labels, priorities, notes, completion/reopening, cancellation, archive and confirmed soft deletion.
- UTC deadlines with separate IANA timezone, 1-second countdown, due-soon and overdue presentation, and recorded lifecycle events. Deadlines never complete a task automatically.
- Month/week/day/agenda calendar, date navigation, date-based creation and confirmed drag/drop rescheduling.
- Daily/weekly/monthly/custom recurrence, weekday selection, end dates, exceptions, deterministic occurrence IDs, and occurrence/future/series editing.
- Permanent activity timeline with search/date/activity/category/priority filters and CSV export.
- Analytics with explicit date ranges and definitions; all values derive from actual records.
- IndexedDB web storage and SQLite desktop storage through a shared repository interface. Queued operations survive restart.
- Supabase versioned compare-and-swap synchronization, retryable operations, idempotent RPC, and field-by-field conflict review.
- JSON backup with schema/ownership/reference checks and SHA-256 integrity validation; confirmed merge-only restore and safe CSV export.
- Dark/light/system themes, accents, timezone and time-format preferences, responsive mobile navigation and keyboard shortcuts.
- Electron Mini window, compact/expanded mode, drag/resize, topmost/opacity, remembered placement, tray, visibility and Windows startup settings.
- Persisted native reminder scheduler with resume recovery; browser reminders while open; optional server-driven Web Push infrastructure.
- Revisioned PWA app-shell cache, install icons, and offline data.

**Configuration and verification are distinct from implementation.** The dedicated hosted schema and RLS acceptance are verified. Live registration, email verification/recovery and signed-in multi-device transport await the user's own account acceptance. Production SMTP, closed-browser push and Vercel publication remain separate external/deployment gates. Read [validation status](docs/VALIDATION.md) for executed checks and remaining work.

## Commands

| Command                                 | Purpose                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                              | Local React/Vite web app                                                    |
| `pnpm typecheck`                        | Strict TypeScript validation                                                |
| `pnpm lint`                             | TypeScript unused-code/import lint checks                                   |
| `pnpm test`                             | Domain, IndexedDB, simulated sync, and actual embedded PostgreSQL/RLS tests |
| `pnpm exec playwright install chromium` | Install browser test runtime                                                |
| `pnpm test:e2e`                         | Chromium application workflow tests                                         |
| `pnpm test:desktop`                     | Real Electron integration tests, after `pnpm build`                         |
| `pnpm test:pwa`                         | Built app-shell/offline service-worker tests                                |
| `pnpm build:web`                        | Production web output in `apps/web/dist`                                    |
| `pnpm build`                            | Typecheck, production web output and Electron bundle                        |
| `pnpm desktop`                          | Run built Electron app                                                      |
| `pnpm dist:win`                         | Build NSIS Windows installer                                                |

Keyboard: **Ctrl+K** focuses search; **Ctrl+Enter** opens a task; **Escape** closes a dialog.

The additional `pnpm test:packaged` command runs the desktop suite against the packaged executable after `pnpm dist:win`.
`pnpm test:cloud-smoke` builds an isolated variant with invalid public test configuration and verifies that the real Supabase SDK and sign-in form initialize inside sandboxed Electron. It does not contact a real project or validate live authentication.

## Repository

```text
apps/web                 React UI, PWA, Supabase account flow
apps/desktop             Electron main/preload, SQLite, tray, native scheduler
packages/core            Pure countdown, recurrence, lifecycle, backup, statistics
packages/types           Shared Zod schemas and domain/IPC types
packages/database        Browser/Electron repository adapters
packages/sync            Supabase transport and conflict-aware queue processor
packages/notifications   Due reminder selection, browser delivery and push registration
packages/ui              Shared shadcn-style Radix primitives, buttons and countdown
packages/utils           Timezone, date, download and safe CSV utilities
supabase                 Additive SQL migration and optional Web Push function
tests                    Unit, repository, PostgreSQL, browser, desktop and PWA tests
docs                     Setup, architecture, security, deployment and validation
```

## Data and platform boundaries

The web's IndexedDB and desktop's SQLite are separate local stores. They share data through the same signed-in Supabase account after cloud setup. A local-only browser workspace is not automatically the same workspace as a local-only desktop install.

Desktop reminders run while the app remains in the Windows tray, including with both windows hidden. They catch up after a restart or wake. No process can show a notification while the computer is shut down. Browser timer reminders require an open app; closed-browser delivery uses the optional push worker, VAPID keys, a subscription and scheduler.

English is the active locale. English and Bangla resource dictionaries establish the localization boundary; full Bangla UI translation is not enabled yet.

See [architecture](docs/ARCHITECTURE.md), [security](docs/SECURITY.md), and [deployment](docs/DEPLOYMENT.md). Production deployment requires explicit approval.
