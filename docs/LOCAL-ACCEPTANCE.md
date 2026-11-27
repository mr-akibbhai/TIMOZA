# Local account acceptance

**28 November checkpoint:** the updated sticky desk and all four live migrations are ready. MCP OAuth, RLS/privileges, validator functions, public Auth settings and anonymous denial are verified. The user will now register personally; Codex will not create an account or send Auth email on their behalf. Real email and signed-in synchronization remain pending acceptance.

The configured app runs at **http://127.0.0.1:5173/** on this computer. Keep its development server running while opening verification/recovery links. These exact local callback URLs are already allowed by the dedicated TIMOZA Supabase project.

## Register personally

1. Open the app and select **Your personal space / Local workspace** at the bottom of the sidebar, then **Create a TIMOZA account**. Alternatively, open **Sync manager → Connect account**. The in-app browser has already been left on the registration form.
2. Enter your own email and a private password of at least 12 characters. Select **Create account**. Do not send either your password or an email link/token in chat.
3. Check your inbox and spam folder. Open the verification link on this computer. The link should return to the local TIMOZA app and establish a verified session. If necessary, select **Sign in** and use your password.
4. Open **Sync manager** and confirm the account is verified. Create a disposable task in the signed-in workspace and wait for its queue to drain.

The Free Supabase default sender only permits organization-authorized recipients and currently limits email delivery to two messages per hour. Use an address authorized for the organization containing TIMOZA. If delivery is refused or rate limited, report only the error text; do not repeatedly resend. Arbitrary-recipient production delivery needs a separately configured SMTP sender. No SMTP account, paid service or billing change has been enabled.

## Login, logout and recovery

1. Sign out from Settings. Confirm your existing local workspace is still available.
2. Sign in again and confirm the signed-in task returns.
3. When the email rate limit permits, sign out and select **Forgot password?**, enter your own email and select **Send recovery link**.
4. Open the recovery link on this computer. TIMOZA should show **Choose a new password**. Enter a new private password of at least 12 characters and select **Save new password**.
5. Sign out and sign back in with the new password. Report success or the displayed error without sharing credentials.

## Signed-in synchronization acceptance

The web app uses IndexedDB; the built Windows app uses SQLite. They keep independent local stores and synchronize only after signing in to the same verified account. Existing guest tasks and UUIDs are preserved in the guest workspace.

After registration, return control to Codex before coordinated cross-client testing. We will verify a new task travels web → desktop → web, completion history persists, queued offline changes retry after reconnect, and conflicting edits require review. Local automated tests and hosted SQL acceptance already pass; this real account transport test is still pending.

The unsigned installer is `release/TIMOZA-Setup-1.0.0.exe`. It has been built and tested as a packaged executable, but no installation or public release has been performed. Production deployment, public installer release and paid services remain outside the current approval.
