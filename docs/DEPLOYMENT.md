# Deployment preparation

Current target: existing `ghumonto/timoza`, repository `mr-akibbhai/TIMOZA`, branch `main`, public production origin `https://timoza.vercel.app/`. Do not create a duplicate project or request broad team access. The Git integration deploys verified pushed commits; inspect the GitHub Vercel status and independently compare production `/version.json` to the pushed SHA using `node scripts/test-production.mjs <sha>`. This check uses an isolated local workspace, not an authenticated production test account. See [Account callbacks](ACCOUNT-GUIDE.md) and [current delivery evidence](PRODUCT-COMPLETION.md).

## Web / Vercel

`vercel.json` sets the build command to `pnpm build:web:production`, output to `apps/web/dist`, SPA fallback and security headers. Use the repository root as the Vercel project directory. Keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` available to Production builds only, as directed by the owner. The gate requires the dedicated project's URL and a public publishable/anon key; missing fields, a different project or private credentials fail before bundling. Errors name settings without printing values. Build with pnpm 11.25.0 and Node 24 LTS. Keep the Supabase service-role key and VAPID private key out of Vercel client variables.

`pnpm build:production` runs the same preflight before building Web and Desktop. Ordinary `pnpm build` retains optional offline-only local/CI behavior. The Vite configuration also enforces the gate when `VERCEL_ENV=production`. Release-candidate jobs use the guarded commands. Node 24's native TypeScript support runs the small shared validation module; no new runtime dependency is installed.

`version.json` includes `cloudConfig.urlPresent`, `publicKeyPresent` and `projectMatches`, never the values. These identify build-input readiness, not successful account/email/sync acceptance. Production verification still requires exact commit/clean provenance, a working account form and live owner-driven acceptance.

Before deployment: run typecheck, unit/integration, Chromium workflows and built PWA offline tests. After deployment, confirm the exact HTTPS redirect in TIMOZA Auth and verify Auth, storage persistence, offline refresh and multi-device conflicts. The existing Git integration may deploy `main` after the authorized final push; no duplicate project or custom domain is needed.

## Windows

```powershell
pnpm install --frozen-lockfile
pnpm build:production
pnpm test:desktop
pnpm dist:win
```

NSIS produces `release/TIMOZA-Setup-<version>.exe`, a per-user installer with a directory picker and desktop shortcut. Launch-at-login remains opt-in through Widget preferences or the tray. Review candidates are unsigned: signing needs your own certificate and protected CI secrets. A successful installer build is distinct from executing the installer, validating an installed/uninstalled copy, and code signing.

Test the installed app on a clean Windows user profile before distributing it. Validate tray behavior, moving between monitors, native notification display, Windows launch-at-login, sleep/resume and retention after app upgrade. Tests use isolated temporary profiles and do not change the user's startup configuration.

The dist:win command explicitly uses --publish never. CI has contents: read permissions and supplies no publishing token. electron-builder 26 otherwise attempts implicit publishing under CI; the first hosted validation built the installer but failed at that unauthorized publishing stage because no token existed. The explicit flag prevents that stage. A public release requires a separate approved workflow.

## Source control / CI

The approved remote is `https://github.com/mr-akibbhai/TIMOZA`, branch `main`. Preserve its existing history. Source commit/push follows staged review and passing local checks; record the actual matching remote hash in the delivery response. For this final candidate, the owner requested one final commit/push and a hold if a critical blocker prevents safe completion. Personal email/account and transport acceptance remain explicit release blockers. Never force-push. The included Windows validation workflow runs lint, builds and automated checks without publicly releasing the installer. `.env`, credentials, databases, binaries and test profiles are ignored.

## Release gates

- All executed checks are listed in `docs/VALIDATION.md`.
- Dedicated hosted Supabase migration reviewed and applied.
- Registration, verification, login, reset, sign-out and session refresh tested against TIMOZA.
- Web/Desktop same-account synchronization and genuine concurrent-edit review tested live.
- Optional enhancement: a closed-browser Web Push scheduler requires separate server configuration and acceptance; local browser/native reminders do not depend on it.
- Installer signing and clean-machine installation verified.
- Explicit production deployment approval received.
