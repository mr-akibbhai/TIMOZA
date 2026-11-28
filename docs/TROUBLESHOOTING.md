# TIMOZA troubleshooting

## Email, sign-in and synchronization

Check the email address/spam folder and the exact production callback configuration in [Account guide](ACCOUNT-GUIDE.md). Avoid repeated resend attempts. Supabase's built-in test mail provider restricts recipients/rate limits; configuring an approved SMTP provider is a separate owner action. Never disable email confirmation or share passwords/tokens to work around delivery.

Only verified signed-in accounts synchronize cloud tasks. Local guest tasks belong to that device's local workspace. If a task is missing, confirm account, connectivity, Sync manager/outbox and conflicts before changing data. Resolve conflicts explicitly; do not delete a database or clear queues. Backups may only be restored to their original owner.

## Windows

Show on Desktop restores a minimized window. Closed windows reopen from Sticky Desk. Archived notes restore through Show archived notes; tasks moved during archiving remain at the selected destination. Quit from the tray to test a real restart. Geometry is clamped to current displays, but physical hot-plug/DPI acceptance remains necessary. See [installation](WINDOWS.md) and [update recovery](UPDATES.md).

## Android

Use JDK 21, SDK Platform 36 and the pinned Gradle wrapper. `scripts/android.ps1` keeps local SDK configuration/build caches ignored. Missing owner signing credentials intentionally block release APKs; debug APKs are test artifacts. A debug-to-release APK identity change can require exporting data and a deliberate migration; do not uninstall a user's debug app without preserving its data.

Open/sync TIMOZA before selecting a widget task. Completed/deleted tasks are removed from the projection. Widgets reflect the last local snapshot while the app is closed, and Android may delay background alarm/notification labels in Doze. Reconfigure a widget after changing account. If permission is denied, grant notifications in the app's Android settings yourself; no background-access protection is bypassed.

## Deployment and development

A Vercel login page is deployment protection, not a successfully loaded TIMOZA app. Use the verified public Production domain and check `/version.json` against the pushed SHA. Do not request a broad team token or reuse the blocked token helper. Supabase MCP OAuth expiry affects administrator tools independently from the app's public Auth client; reauthorize through official OAuth when needed without sending callback codes/tokens in chat.

Run `pnpm lint`, `pnpm test --maxWorkers=2`, browser/Electron checks and builds. The worker limit avoids starving UI fixture setup while Gradle/emulator builds use the same machine. Report failures before rerunning them; do not suppress application errors or security checks to make a suite pass.
