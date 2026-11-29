# TIMOZA on Android

The Android application bundles the existing React application through Capacitor 8, with native Kotlin integrations. It uses the same Supabase project/account and conflict-aware outbox as Web/Desktop. IndexedDB is stored in the application's private WebView storage. This is a bundled application, with no remote web URL configured. Android backup is disabled to avoid automatic export of account/session/widget data; TIMOZA JSON backups remain available.

Android JSON/CSV exports use the native document picker so you choose the destination explicitly; they do not depend on unsupported WebView blob downloads. Cancelling the picker leaves task data unchanged. Imports continue to use the shared ownership/schema validation.

## Build and install for testing

Free requirements: JDK 21, Android SDK Platform 36/Build Tools 36.0.0, Node 24 and pnpm 11.25.0. Android Studio is optional for the command-line build. Google SDK licenses require owner acceptance. The local toolchain is isolated in ignored `.tmp/toolchains`; set `JAVA_HOME` and `ANDROID_HOME` to use another verified installation. The Gradle wrapper distribution is pinned with its official SHA-256 checksum.

Run `powershell -NoProfile -File scripts/android.ps1 debug` from the repository. It builds the shared web application, copies it into the native project and builds a **debug** APK. Install the result with `adb install -r release/android/TIMOZA-1.2.1-debug.apk` only on your own test device/emulator. Android's generated debug signing key is for development and is never a production release identity. No debug APK is published as a release APK.

`scripts/android.ps1 test` runs native JVM tests; `lint` runs Android lint. Instrumented tests require a disposable emulator: from the repository root run `apps/android/gradlew.bat -p apps/android :app:connectedDebugAndroidTest` with its SDK/JDK configured. Scope instrumentation to the app; unqualified aggregate tasks also build third-party library test applications. Do not clear a physical user's app data to run tests.

If Windows PowerShell blocks local scripts under its execution policy, use an already approved PowerShell 7 session and run `./scripts/android.ps1 debug` directly. Local validation used that route; no execution policy was bypassed or changed.

## Account, reminders and Home Screen Widget

Register and verify your account using the same email/password flow as Web/Desktop. Verification and recovery links open the configured TIMOZA web site; return to Android to sign in after verifying or changing the password. No service-role key or private backend credential is bundled. The native app does not require a separate Google/Firebase account.

Enable reminders in Settings and grant Android's notification permission. Scheduled native local notifications use the existing task deadlines/reminders; changing account cancels the old account's pending notifications. Delivery can be delayed by Android battery/Doze restrictions; the app does not request unrestricted background execution or paid push services.

To add a widget, long-press the Android Home Screen → Widgets → TIMOZA → Timoza Mini, then select an active task. Multiple widget instances can select different tasks. **Choose task** reconfigures an instance; tapping the widget opens TIMOZA.

The widget uses native `AppWidgetProvider`, `RemoteViews` and `Chronometer`, never an HTML page. It stores only the current account ID and up to 2,000 active task ID/title/deadline projections in private app preferences. Account changes clear cached tasks/selections; completed/deleted tasks disappear from the projection. Countdown uses the absolute deadline/current wall time with a monotonic display base, and reinitializes after boot, clock/timezone changes, app upgrade and task updates. An inexact alarm refreshes labels near expiry and periodically; Doze may delay Overdue labels. The launcher Chronometer handles its own visible ticks.

Cloud synchronization occurs while the app is running/resumes. A closed app's widget shows its last synchronized local projection; it does not independently fetch cloud data or store Auth credentials. Continuous background cloud sync is not claimed.

## Owner-controlled release signing

Production signing requires an owner-created keystore; do not invent or send a keystore password in chat. This sensitive step has not been performed automatically.

1. Create a private, ACL-restricted `.release-secrets` directory (ignored). With the verified JDK's `keytool`, run `keytool -genkeypair -v -keystore .release-secrets/timoza-release.jks -alias timoza -keyalg RSA -keysize 3072 -validity 10000`. Enter your own keystore/key password and identity at the terminal prompts. Do not pass passwords as command arguments.
2. Back up the keystore and passwords securely outside the repository/cloud-synced development folder. Android updates must use the same application ID and signing identity. Losing that key prevents ordinary APK upgrades.
3. Enter `TIMOZA_ANDROID_KEYSTORE`, `TIMOZA_ANDROID_STORE_PASSWORD`, `TIMOZA_ANDROID_KEY_ALIAS` and `TIMOZA_ANDROID_KEY_PASSWORD` only into your local protected build process, or directly into protected GitHub environment secrets. Never commit them or a `keystore.properties` file.
4. Run `scripts/android.ps1 release`. Missing signing configuration blocks a release build. Verify with the Android SDK's `apksigner verify --verbose --print-certs <apk>`, record the public signing certificate SHA-256 and test an upgrade with the same identity before publishing.
5. The manually triggered release workflow requires signed Android output and owner release approval before public publication. No Play Store account, purchase or paid service is configured.

Manual acceptance: install/upgrade on a test device; register/login/logout with your own account; create/edit/complete/move/recurring tasks offline and reconnect; add/reconfigure two widgets; complete/delete a selected task; switch accounts; force-stop/reopen, reboot and change timezone/clock; check notification permission denial and battery restrictions; confirm uninstall/clear-data behavior and export backups first. Emulator results and physical-device acceptance must be reported separately.

Sources: [Capacitor Android](https://capacitorjs.com/docs/android), [native local notifications](https://capacitorjs.com/docs/apis/local-notifications), [Android widget updates](https://developer.android.com/develop/ui/views/appwidgets/advanced).
