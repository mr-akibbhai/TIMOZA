# Dedicated TIMOZA cloud setup

Fresh public-service checks on 30 November 2026: the existing public configuration reaches TIMOZA Auth (200), Email/Password signup is enabled with confirmation required, and anonymous REST reads of tasks/workspaces/task cards are denied (401). These checks create no accounts, send no email and write no data. Custom administrative MCP tools are not exposed in this session; the authenticated browser reviewed TIMOZA's Auth URLs and the default-email/provider notice. Only the authorized URL settings were changed. Dated schema/advisor records below are not a fresh hosted database review. See [final validation](FINAL-VALIDATION.md).

Use only the existing TIMOZA project `sbgltlkcubgwfsxrdeln` at `https://sbgltlkcubgwfsxrdeln.supabase.co`. The first three migrations were verified on 26 November; `20261127191925_sticky_desk.sql` was applied and verified after explicit resume approval on 28 November. All four are live. Official MCP OAuth uses only projects:read, database:read and database:write; secrets:read was explicitly excluded. The public client key was read from the project's Connect dialog and saved only to ignored `.env`.

| Hosted version | Local file                                                   |
| -------------- | ------------------------------------------------------------ |
| 20261125223631 | `supabase/migrations/20261125223631_timoza_initial.sql`      |
| 20261125223636 | `supabase/migrations/20261125223636_harden_sync.sql`         |
| 20261125223841 | `supabase/migrations/20261125223841_foreign_key_indexes.sql` |
| 20261127191925 | `supabase/migrations/20261127191925_sticky_desk.sql`         |

Local filenames match hosted history. Do not reapply these migrations or reset the database. Future schema changes require a reviewed forward migration.

The following records current configuration and the boundaries for future changes:

1. Inspect only TIMOZA's schema/history before future migrations. The four migrations above are already applied; do not create a duplicate project or reset the database. See `RECOVERY.md` for forward-migration and recovery boundaries.
2. Email/Password signup, required email confirmation and the minimum password length of 12 are already configured. A production sender requires a separately approved SMTP setup.
3. Auth URLs were inspected and saved through the authenticated TIMOZA dashboard on 30 November: Site URL `https://timoza.vercel.app/`; exact redirects `https://timoza.vercel.app/`, `http://127.0.0.1:5173/` and `http://localhost:5173/`. Both existing local entries were preserved. Desktop verification/recovery links open the approved web application; after verification the desktop accepts ordinary password login. Email confirmation, SMTP, password security and templates were not changed. The minimum password length of 12 is the dated 26 November configuration record, not a fresh password-settings inspection.

   The Free project uses default Supabase emails. This client-only app uses the supported implicit email callback flow: the SDK consumes fragment tokens, clears the fragment and emits PASSWORD_RECOVERY. Fragments are not sent to the web server, and the app uses no-referrer/CSP protections. This allows a desktop-requested email to open in the browser without a missing PKCE verifier. MCP developer OAuth remains PKCE and is unrelated to application login. See [Supabase implicit flow](https://supabase.com/docs/guides/auth/sessions/implicit-flow).

   Custom TokenHash templates remain available in `supabase/templates` for an optional future custom SMTP/local stack. On 30 November the authenticated Emails page confirmed default templates and a requirement to configure custom SMTP before editing them. No custom SMTP or Pro was enabled. Default SMTP restricts recipients to project-organization members and currently allows two messages/hour; arbitrary-address production email requires a separately configured sender. See [Supabase SMTP restrictions](https://supabase.com/docs/guides/auth/auth-smtp). No account or email is created/sent on the user's behalf; live registration, verification and recovery await the user's own actions.

4. This checkout's ignored `.env` already contains the dedicated TIMOZA URL and public publishable key. Both public fields are also saved in the existing Vercel project's Production environment and in the GitHub repository's public Actions variables. No values are printed in delivery reports. For a separate checkout, copy `.env.example` to `.env` and supply only public configuration, then restart Vite or rebuild both applications. The client intentionally works without these variables in local mode; `pnpm build:production` and hosted Production reject missing/invalid configuration.
5. The user will register personally and verify their own emails. Follow `LOCAL-ACCEPTANCE.md` for registration, recovery and signed-in synchronization acceptance. Do not create accounts or send email on their behalf.

For local Supabase integration use Docker and the Supabase CLI, then `supabase start` in this repository. `supabase/config.toml` uses isolated local ports. Live Auth, SMTP and hosted transport tests must still run against TIMOZA before release. The embedded PostgreSQL tests execute the production migration with a minimal Auth fixture and real roles/RLS; they do not emulate the hosted Auth service.

## Optional closed-browser Web Push

1. Generate a VAPID key pair with the `web-push` tool. Keep the private key out of the repository and all Vite variables.
2. Set `VITE_VAPID_PUBLIC_KEY` during the web build.
3. Deploy `supabase/functions/deliver-reminders` to TIMOZA only. Set function secrets `SCHEDULER_SECRET`, `VAPID_SUBJECT` (a `mailto:` contact), `VAPID_PUBLIC_KEY`, and `VAPID_PRIVATE_KEY`. Supabase supplies the URL and service-role key to the function environment; never copy them into the client.
4. Schedule an HTTPS POST once per minute with `Authorization: Bearer <SCHEDULER_SECRET>`. The function has its own constant-time bearer check because platform JWT verification is disabled for this scheduler endpoint. Do not expose the scheduler bearer to browsers.
5. On HTTPS, sign in, enable notifications and select “Enable background push” in Settings. The browser must support Push API and grant permission. A user gesture is required.
6. Confirm delivery with all app tabs closed, duplicate scheduler invocations, expired subscriptions, temporary send failures, snooze and permission revocation. Delivery claims expire after two minutes and retry up to ten attempts. App/native and push delivery use the reminder UUID as a notification tag.

The worker delivers only to the subscription's own account and never accepts arbitrary user IDs from an unauthenticated caller. Synced reminder settings and dismissals control due selection. Browser policies and operating-system notification settings can still prevent display.

## Troubleshooting this development environment

If pnpm's bundled runtime reports a short-profile `TEMP` path permission error, use a directory inside this repository for the command session:

```powershell
New-Item -ItemType Directory -Path .tmp -Force | Out-Null
$env:TEMP = (Resolve-Path .tmp).Path
$env:TMP = $env:TEMP
pnpm install --frozen-lockfile
```

Restricted execution environments may need approval to access pnpm's hard-linked package store or to launch Chromium/Electron. Do not disable Electron sandboxing or browser security to work around application defects.
