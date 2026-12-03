# TIMOZA 1.0

**Keep your time visible. Keep your progress moving.**

## Windows Desktop Application — recommended installation

TIMOZA is available as a **Windows Desktop Application**, with its own windows and Windows system tray functionality. The Windows Setup installer is the primary installation option.

**Download availability:** No stable GitHub Release is published yet. The desktop installer will become available after the first GitHub Release is published. The current 1.3.0 EXEs are local candidates, not published downloads.

| Planned 1.3.0 asset | Use |
| --- | --- |
| **`TIMOZA-Setup-1.3.0.exe`** | **Primary:** normal Windows desktop installation |
| `TIMOZA-Portable-1.3.0.exe` | Optional: use without a normal installation |

When the first stable release is published:

1. Open [TIMOZA GitHub Releases](https://github.com/mr-akibbhai/TIMOZA/releases) and choose the latest stable release.
2. Under **Assets**, download the Windows **Setup `.exe`**. Use the actual version and asset name listed in that release; the planned 1.3.0 installer is **`TIMOZA-Setup-1.3.0.exe`**.
3. Run the downloaded Setup file and follow the installation wizard.
4. Open **TIMOZA** from the Windows **Start Menu**, or its **Desktop shortcut** if created.
5. Use TIMOZA as a Windows desktop app. Its windows support normal minimize/hide behaviour, and the system tray provides **Show Window** and **Exit TIMOZA**.

The **Portable** EXE is a secondary choice for users who do not want a normal installation. The Web App is a separate option; GitHub's **Source code (zip)** is for development and does not install the desktop application. See the [Windows installation guide](docs/WINDOWS.md) for details.

## About this repository

A TypeScript productivity workspace for **Timoza Web**, **Timoza Desktop** and **Timoza Mini**. Named sticky notes hold multiple tasks with independent deadlines/countdowns. Web IndexedDB and Desktop SQLite share a durable, conflict-aware Supabase synchronization model.

The current local UX update displays **TIMOZA 1.0**, with technical package version **1.3.0** preserved. Paper notes keep Active tasks in deadline order and Done tasks at the bottom. A checkmark completes/reopens one task; × archives it without deleting it. Expired deadlines automatically mark tasks Done. **Add to This Note** and **Create New Note** make task destinations explicit, with optional note names. Existing management features remain under **More tools**.

Stable local **1.2.1** and all existing **1.3.0** artifacts remain intact; they are not published GitHub Release downloads. See [current behaviour and compatibility](docs/UX-BEHAVIOUR.md). [Earlier paper-note validation](docs/PAPER-NOTES-1.3.md) and [1.2.1 validation](docs/FINAL-VALIDATION.md) describe historical builds. Public binary publication and production signing remain deferred by the owner.

Guides: [features](docs/FEATURES.md), [Windows installation](docs/WINDOWS.md), [Android](docs/ANDROID.md), [accounts](docs/ACCOUNT-GUIDE.md), [updates/recovery](docs/UPDATES.md), [troubleshooting](docs/TROUBLESHOOTING.md) and [privacy](docs/PRIVACY.md).

See [sticky desk controls and persistence](docs/STICKY-DESK.md) and [current delivery status](docs/VALIDATION.md).

## Developer setup — run from source

Use Node.js 24 LTS and pnpm 11.25.0. From this repository in PowerShell:

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:5173. No cloud account is required for local use. New workspaces contain the default categories and **no sample tasks**.

Build and launch Windows desktop:

```powershell
pnpm build:production
pnpm desktop
```

Build the Windows installer:

```powershell
pnpm dist:win
```

The installer is written to `release/TIMOZA-Setup-<version>.exe`. `pnpm dist:portable` creates the portable candidate. These local Windows candidates are unsigned; neither a build nor a normal app launch installs them. Production update authenticity requires the owner's pinned signing key. See [update status](docs/UPDATES.md).

Android is outside this release. Its existing [development guide](docs/ANDROID.md) and source are retained without executing Android builds or tests.

## Cloud configuration

The dedicated TIMOZA project is **`sbgltlkcubgwfsxrdeln`**. The 28 November hosted review verified four applied migrations, including sticky-desk tables and the protected RPC; no migration is needed for this release. Public Auth checks on 30 November confirm Email/Password signup and required email verification. The authenticated dashboard now has Site URL `https://timoza.vercel.app/` and that exact allowed redirect, preserving both `http://127.0.0.1:5173/` and `http://localhost:5173/`. SMTP, password security and email templates were not changed. The public client key is saved in ignored `.env` and the existing Vercel project's Production configuration.

Applied migration files are `20261125223631_timoza_initial.sql`, `20261125223636_harden_sync.sql`, `20261125223841_foreign_key_indexes.sql` and `20261127191925_sticky_desk.sql`; do not reapply them. Vite reads the repository environment through its explicit `envDir` and rejects private keys before bundling. Live registration/email/recovery and signed-in cross-device acceptance await the user's own registration; automated and live verification are reported separately in `docs/VALIDATION.md`.

The sticky-desk extension was applied after explicit resume approval on 28 November. That hosted review confirmed 16 RLS tables, 28 foreign keys, no missing FK indexes, private validators and owner policies. Fresh anonymous task/workspace/card reads were denied on 30 November. Local SQLite/IndexedDB data and UUIDs are preserved. Real account/email and cross-client sync acceptance remain pending the user's personal registration.

```dotenv
VITE_SUPABASE_URL=https://sbgltlkcubgwfsxrdeln.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_CLIENT_KEY
```

Do not put a service-role key in any `VITE_` variable. Registration, verification, sign-in, recovery, session refresh, and password changes use Supabase Auth. Email delivery and redirects require project configuration. See [cloud setup](docs/SETUP.md).

Local and signed-in workspaces are isolated. Signing in opens that account's cloud workspace; signing out returns to local work. A backup can only be restored to its original workspace. This deliberately avoids silently assigning private local data or another account's backup to an account.

## What is implemented

- Task creation/editing, categories, labels, priorities, notes, completion/reopening, cancellation, archive and confirmed soft deletion.
- UTC deadlines with separate IANA timezone, wall-clock countdowns and recorded lifecycle events. Expired Active tasks automatically become Done, even when the real-world work was not finished. Explicitly reopening an expired task keeps it Active for that deadline; see the [expiry policy](docs/UX-BEHAVIOUR.md).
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

**Configuration and verification are distinct from implementation.** Live account/email and authenticated multi-device acceptance require the owner's own accounts. The verified production domain is [timoza.vercel.app](https://timoza.vercel.app/); exact deployed-source verification and current acceptance status are in [product completion](docs/PRODUCT-COMPLETION.md). Production SMTP, closed-browser cloud refresh, signing and public binary publication remain separate gates.

## Commands

| Command                                 | Purpose                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                              | Local React/Vite web app                                                    |
| `pnpm typecheck`                        | Strict TypeScript validation                                                |
| `pnpm lint`                             | TypeScript unused-code/import lint checks                                   |
| `pnpm test`                             | Domain, IndexedDB, simulated sync, and actual embedded PostgreSQL/RLS tests |
| `pnpm test:release`                     | Relevant Windows/Web unit/integration tests; three Android-only cases excluded explicitly |
| `pnpm exec playwright install chromium` | Install browser test runtime                                                |
| `pnpm test:e2e`                         | Chromium application workflow tests                                         |
| `pnpm test:desktop`                     | Real Electron integration tests, after `pnpm build`                         |
| `pnpm test:pwa`                         | Built app-shell/offline service-worker tests                                |
| `pnpm build:web`                        | Production web output in `apps/web/dist`                                    |
| `pnpm build`                            | Typecheck, production web output and Electron bundle                        |
| `pnpm build:production`                 | Require valid TIMOZA public configuration, then build Web and Desktop       |
| `pnpm desktop`                          | Run built Electron app                                                      |
| `pnpm dist:win`                         | Build NSIS Windows installer                                                |

Keyboard: **Ctrl+K** focuses search; **Ctrl+Enter** opens a task; **Escape** closes a dialog.

After building the artifacts, `pnpm test:packaged` verifies/extracts the actual installer and runs the desktop suite against its embedded executable. `pnpm test:packaged --portable` does the same for the portable archive. Both use isolated test profiles; neither runs the installer wizard or overwrites the installed user's database.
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

See [architecture](docs/ARCHITECTURE.md), [security](docs/SECURITY.md), and [deployment](docs/DEPLOYMENT.md). The owner authorized deployment to the existing TIMOZA Vercel project; that does not authorize public binary releases or paid services.
