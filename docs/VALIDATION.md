# TIMOZA validation

The local **1.3.0 paper-note candidate** is documented separately in [PAPER-NOTES-1.3.md](PAPER-NOTES-1.3.md). The dated evidence below describes the preserved **1.2.1** release, not the uncommitted redesign.

## TIMOZA 1.2.1 Windows/Web validation

Current release scope is **Windows Desktop, Web and Timoza Mini**. Android source/configuration is preserved, but Android builds, tests, emulator/device work and release artifacts are outside this release.

The current audit and executed evidence are in [FINAL-VALIDATION.md](FINAL-VALIDATION.md); [PRODUCT-COMPLETION.md](PRODUCT-COMPLETION.md) maps implementation to the remaining acceptance boundaries. Earlier [Windows Phase 1](WINDOWS-PHASE-1.md) and [multi-task notes](MULTI-TASK-NOTES.md) reports are historical, not current uncommitted-work statements.

## Current configuration review — 30 November 2026

Only Supabase project `sbgltlkcubgwfsxrdeln` and Vercel `ghumonto/timoza` were used. The validated public URL/key reach the intended Auth endpoint. Email/Password signup is enabled and email confirmation remains required. Anonymous reads of tasks, workspaces and task cards are denied with HTTP 401 / PostgreSQL 42501.

The authenticated Supabase dashboard now has Site URL `https://timoza.vercel.app/` and the exact production redirect, retaining both `http://127.0.0.1:5173/` and `http://localhost:5173/`. Only those authorized URL settings were changed. SMTP, password security, verification and templates were preserved. Vercel now has exactly the required public variables for Production; the fresh deployment must consume them before it is called verified.

## Test interpretation

- `pnpm test:release` covers the relevant unit/integration cases, including real embedded PostgreSQL/RLS, IndexedDB/SQLite, simulated cloud transport, conflicts, recurrence and update security. The three Android-only cases in two files are explicitly excluded; the full test command is retained. Eight additional SQLite/file-lock regression cases were added after an actual packaged failure; final executed totals are in the final report.
- Browser and native Electron suites each contain 26 cases. The same desktop assertions run separately against the actual extracted installer and portable payloads. Test profiles are disposable and account-scoped.
- SDK smoke initializes the real SDK against an invalid isolated test endpoint; it proves sandbox compatibility and form initialization, not live login/email.
- PWA and production smoke create only local browser fixtures. They never create hosted users, send emails or write cloud tasks.
- Packaged upgrade verification compares data/UUIDs, history, queued operations and conflicts exactly in one isolated profile. It does not overwrite the installed database or exercise the NSIS wizard.

Hosted CI, source push and production deployment are checked against the final SHA and reported separately from local passes. Android is intentionally skipped by default in hosted CI, not counted as passed. No failed check is converted into a pass by removing assertions or increasing timeouts.

## Dated hosted backend record

The 28 November authenticated inspection verified four applied migrations, 16 RLS tables, 28 foreign keys with index coverage, revoked direct writes, owner/verified-email policies and protected CAS/validation helpers. This release adds no migration and performs no hosted user/data writes. Custom Supabase administrative MCP tools are not exposed in this session; no fresh hosted schema/advisor pass is claimed.

Historical advisor findings are retained in [SECURITY.md](SECURITY.md): two reviewed definer-function warnings, disabled leaked-password protection on the Free plan and unused-index informational notices. See [SETUP.md](SETUP.md) for exact migration versions. Do not reapply them.

## Remaining acceptance

Owner-driven registration/email/recovery and authenticated Web/Desktop/offline-conflict checks; disposable Windows install/uninstall and real startup/monitor/DPI/sleep/notification checks; signing/publication and signed two-version update acceptance. No owner account or email is created to bypass these boundaries. Optional closed-browser push remains unprovisioned and is not required for local/native reminders while the app runs.
