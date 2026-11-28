# Deployment preparation

Current target: existing `ghumonto/timoza`, repository `mr-akibbhai/TIMOZA`, branch `main`, public production origin `https://timoza.vercel.app/`. Do not create a duplicate project or request broad team access. The Git integration deploys verified pushed commits; inspect the GitHub Vercel status and independently compare production `/version.json` to the pushed SHA using `node scripts/test-production.mjs <sha>`. This check uses an isolated local workspace, not an authenticated production test account. See [Account callbacks](ACCOUNT-GUIDE.md) and [current delivery evidence](PRODUCT-COMPLETION.md).

## Web / Vercel

`vercel.json` sets the build command to `pnpm build:web`, output to `apps/web/dist`, SPA fallback and security headers. Use the repository root as the Vercel project directory. Set only the dedicated project's public client variables. Build with pnpm 11.25.0 and Node 24 LTS. Keep the Supabase service-role key and VAPID private key out of Vercel client variables.

Before deployment approval: run typecheck, unit/integration, Chromium workflows and built PWA offline tests. After approval, publish to the selected Vercel account, add its exact HTTPS redirect to TIMOZA Auth and verify Auth, storage persistence, offline refresh, push permissions and multi-device conflicts. No Vercel project, custom domain or production deployment is created automatically by this repository.

## Windows

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm test:desktop
pnpm dist:win
```

NSIS produces `release/TIMOZA-Setup-1.0.0.exe`, a per-user installer with a directory picker and desktop shortcut. Launch-at-login remains opt-in through Widget preferences or the tray. The initial artifact is unsigned: signing needs your own certificate and protected CI secrets. A successful installer build is distinct from executing the installer, validating an installed/uninstalled copy, and code signing.

Test the installed app on a clean Windows user profile before distributing it. Validate tray behavior, moving between monitors, native notification display, Windows launch-at-login, sleep/resume and retention after app upgrade. Tests use isolated temporary profiles and do not change the user's startup configuration.

The dist:win command explicitly uses --publish never. CI has contents: read permissions and supplies no publishing token. electron-builder 26 otherwise attempts implicit publishing under CI; the first hosted validation built the installer but failed at that unauthorized publishing stage because no token existed. The explicit flag prevents that stage. A public release requires a separate approved workflow.

## Source control / CI

The approved remote is `https://github.com/mr-akibbhai/TIMOZA`, branch `main`. Git advertised no commits or branches, and the user explicitly approved its initial main commit/push. Local main/origin are configured. Source commit/push follows staged review and passing local checks; record the actual matching remote hash in the delivery response. Live OAuth, personal email/account and transport acceptance remain explicit release blockers. Never force-push. The included Windows workflow runs lint, builds and automated checks without uploading or publicly releasing the installer. `.env`, credentials, databases, binaries and test profiles are ignored.

## Release gates

- All executed checks are listed in `docs/VALIDATION.md`.
- Dedicated hosted Supabase migration reviewed and applied.
- Registration, verification, login, reset, sign-out and session refresh tested against TIMOZA.
- Web/Desktop same-account synchronization and genuine concurrent-edit review tested live.
- Optional push scheduler deployed with server-only secrets and tested with the browser closed.
- Installer signing and clean-machine installation verified.
- Explicit production deployment approval received.
