# TIMOZA Windows/Web deployment

Release scope: **1.2.1**, Timoza Web, Timoza Desktop and Timoza Mini. Android source/configuration is retained but is outside this release. Current executed evidence is in [final validation](FINAL-VALIDATION.md).

## Existing production target

- Repository: `mr-akibbhai/TIMOZA`, branch `main`.
- Vercel: `ghumonto/timoza`, project `prj_56SUksoiirByuU4j8RkuGXMef31N`, Hobby plan.
- Production origin: `https://timoza.vercel.app/`.
- Supabase: only `sbgltlkcubgwfsxrdeln`.

Do not create another project, use the blocked token helper, request broad team access or change billing. The existing Git integration tracks `main` and assigns the production domain. The authorized final push is the deployment trigger; a successful push alone is not deployment verification.

## Configuration

Keep the Vercel root directory at the repository root. `vercel.json` specifies `pnpm build:web:production`, output `apps/web/dist`, Vite, SPA fallback and security headers. Use pnpm 11.25.0; CI uses Node 24 LTS. The current Vercel project uses Node 26.x and local validation used Node 26.13.0.

On 30 November 2026, the authenticated TIMOZA dashboard had no variables. The two correct variables were saved as Config values for **Production only**, with one entry per name:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Only the dedicated project's validated public configuration was supplied. No private/service-role key, token, database password or unrelated variable was retrieved or changed. Vite public variables are necessarily present in the client bundle; they are not authorization secrets. RLS and Auth enforce access. Values must still stay out of reports, logs and committed environment files.

`scripts/check-production-env.mjs` explicitly loads the repository's production Vite environment and calls the shared public-key/project guard. `pnpm build:web:production` and `pnpm build:production` fail clearly before bundling if either field is missing, the URL identifies another project, or a private/invalid key is supplied. Vite also enforces this on Vercel Production. Ordinary local builds retain optional offline-only behavior.

The scoped Vercel connector returned 403. The existing authenticated project dashboard was used instead, without expanding connector access. A manual redeploy requested an owner identity check; no code/email was requested or entered and no redeploy was created by that attempt. Normal deployment through the existing Git integration remains the intended path.

## Auth callbacks

The dedicated Supabase dashboard was inspected and saved on 30 November:

- Site URL: `https://timoza.vercel.app/`.
- Allowed redirects: `https://timoza.vercel.app/`, `http://127.0.0.1:5173/`, `http://localhost:5173/`.

Both existing local entries were preserved. No SMTP, password, email-confirmation, template, schema, user or record change was made. Desktop-requested email links use the approved Site URL; Web uses its origin. Default free email restrictions and owner-driven account acceptance remain in [setup](SETUP.md).

## Windows and CI

```powershell
pnpm install --frozen-lockfile
pnpm lint
pnpm test:release
pnpm build:production
pnpm test:e2e
pnpm test:desktop
pnpm test:cloud-smoke
pnpm test:pwa
pnpm dist:win
pnpm dist:portable
pnpm test:packaged
pnpm test:packaged --portable
node scripts/prepare-release.mjs
```

CI uses the same guarded production build with the two public repository variables. The full `pnpm test` command is retained; `test:release` explicitly excludes three cases in the two Android-only files. Existing Android jobs are preserved and run only on a manual dispatch with `include_android=true`. No Android build or test is part of the current validation.

Both Windows targets use `--publish never`. Validation has read-only repository permissions; the manual candidate workflow uploads unsigned build artifacts for review without creating tags, GitHub Releases or deployments. Signing and public binary publication remain deferred. The updater refuses untrusted installation without a pinned owner key.

## Verification boundary

After the authorized push, compare remote `main` to the local SHA, await its Windows CI result and Vercel status, then run `node scripts/test-production.mjs <pushed-sha>`. The production check requires HTTP 200, exact clean source metadata, all three public-config readiness flags, a working Auth form, local note/task creation and offline/reload persistence in an isolated browser context. It creates no cloud account, email or cloud task.

Real registration, verification/recovery email, authenticated Web/Desktop synchronization and concurrent offline conflicts need the owner's own account. Local SQL/RLS and simulated transport tests are reported separately. Clean-machine installation/uninstallation, actual monitor/DPI/sleep/startup behavior and signed two-version updates remain manual acceptance; do not substitute extracted-app tests for those checks.
