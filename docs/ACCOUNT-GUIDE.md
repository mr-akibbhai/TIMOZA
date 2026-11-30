# TIMOZA accounts and production callbacks

Use only Supabase project `sbgltlkcubgwfsxrdeln`. The verified public web origin is `https://timoza.vercel.app/`; the protected branch alias is not a substitute for public production acceptance.

## Owner callback configuration

These exact production settings were saved in the authenticated TIMOZA dashboard on 30 November 2026. Both existing local redirects remain. No SMTP, password, confirmation or template change was made.

In this project's Supabase dashboard, Authentication → URL Configuration:

- Site URL: `https://timoza.vercel.app/`
- Add the exact production redirect `https://timoza.vercel.app/`.
- Preserve every existing localhost/127.0.0.1 development redirect. Do not replace the whole list or add unrelated/wildcard domains.
- Keep Email/Password, email confirmation, SMTP/provider, password minimum and email templates unchanged for this callback step.

The app handles email links at the root URL. Supabase's default implicit callbacks are consumed and cleared by the SDK; optional custom TokenHash callbacks require explicit continuation before OTP verification. Do not add a nonexistent `/auth/callback` route or paste email links/tokens into chat. Auth URL administration was verified through the authenticated dashboard, not a database MCP tool.

## Create an account and sign in

1. Open the production site, choose the account control and Create account.
2. Use your own email and a password of at least 12 characters. Never send the password to the developer.
3. Check inbox/spam and open the Supabase verification email. If TIMOZA asks for explicit continuation, choose it. If delivery fails, avoid repeated registration requests and check provider restrictions/rate limits with the project owner.
4. Sign in on Web and Timoza Desktop with the same verified account. Each retains its own offline data/cache; the durable queue synchronizes account-owned records when online. Android source is retained but is outside the current Windows/Web release and acceptance scope.
5. For password recovery, request a recovery email, open its web link, continue if prompted and choose a new password yourself. Return to other platforms to sign in again. No account or test email is created on your behalf.

Local workspaces are separate from cloud accounts. Signing out must clear account-specific native windows/widget projection and return to that device's local workspace. Backups retain their original account ownership and cannot be silently reassigned to another account.

## Live acceptance with the owner's account

Create a clearly named acceptance task on Web and verify it on Desktop, then reverse the direction. Complete/reopen a task, edit offline and reconnect, race edits to produce an explicit conflict, test recurring tasks/history, restart each app, and sign out/in with a second owner-controlled account to check isolation. Record results separately from automated local transport/PostgreSQL tests. A rendered registration form, a public HTTP 200, or database administrator read access does not prove this acceptance. Android acceptance is outside this release.

Email delivery remains dependent on the configured Supabase provider. The built-in development mail service can restrict recipients and rate-limit messages. No SMTP/billing/password-security changes are made to work around that restriction. See [Supabase email delivery](https://supabase.com/docs/guides/auth/auth-smtp).
