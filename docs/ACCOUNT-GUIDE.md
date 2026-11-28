# TIMOZA accounts and production callbacks

Use only Supabase project `sbgltlkcubgwfsxrdeln`. The verified public web origin is `https://timoza.vercel.app/`; the protected branch alias is not a substitute for public production acceptance.

## Owner callback configuration

In this project's Supabase dashboard, Authentication → URL Configuration:

- Site URL: `https://timoza.vercel.app/`
- Add the exact production redirect `https://timoza.vercel.app/`.
- Preserve every existing localhost/127.0.0.1 development redirect. Do not replace the whole list or add unrelated/wildcard domains.
- Keep Email/Password, email confirmation, SMTP/provider, password minimum and email templates unchanged for this callback step.

The app handles confirmation/recovery token hashes at the root URL, clears them from browser history, and requires an explicit continuation before OTP verification. Do not add a nonexistent `/auth/callback` route or paste email links/tokens into chat. The currently available project MCP tools expose database access, not Auth URL administration; dashboard verification is an owner/manual checkpoint if authenticated browser control is unavailable.

## Create an account and sign in

1. Open the production site, choose the account control and Create account.
2. Use your own email and a password of at least 12 characters. Never send the password to the developer.
3. Check inbox/spam, open the Supabase verification email and explicitly continue verification. If delivery fails, use the existing resend control sparingly and check provider restrictions/rate limits with the project owner.
4. Sign in on Web, Timoza Desktop and Android with the same verified account. Each platform retains its own offline data/cache; the durable queue synchronizes account-owned records when online.
5. For password recovery, request a recovery email, open its web link, continue recovery and choose a new password yourself. Return to other platforms to sign in again. No account or test email is created on your behalf.

Local workspaces are separate from cloud accounts. Signing out must clear account-specific native windows/widget projection and return to that device's local workspace. Backups retain their original account ownership and cannot be silently reassigned to another account.

## Live acceptance with the owner's account

Create a clearly named acceptance task on Web and verify it on Desktop, then reverse the direction. Repeat on Android after its APK is installed. Complete/reopen a task, edit offline and reconnect, race edits to produce an explicit conflict, test recurring tasks/history, restart each app, and sign out/in with a second owner-controlled account to check isolation. Record results separately from automated local transport/PostgreSQL tests. A rendered registration form, a public HTTP 200, or database administrator read access does not prove this acceptance.

Email delivery remains dependent on the configured Supabase provider. The built-in development mail service can restrict recipients and rate-limit messages. No SMTP/billing/password-security changes are made to work around that restriction. See [Supabase email delivery](https://supabase.com/docs/guides/auth/auth-smtp).
