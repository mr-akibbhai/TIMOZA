# Timoza Desktop updates

Settings → Timoza Desktop updates checks the stable release in `mr-akibbhai/TIMOZA`. The app accepts only stable semantic versions newer than its current version, an Ed25519-signed manifest for this repository/version, and a Windows installer with the exact signed byte count and SHA-256 digest. It rechecks the downloaded file before installation. Only approved GitHub/release-asset HTTPS endpoints are accepted, redirects are checked, metadata/download size is limited, and failed partial downloads are removed. No token is required for public release downloads.

The owner must pin the public release key in `apps/desktop/src/update-keys.json` before building the first production candidate. Without a key, an unauthenticated release can never be downloaded/installed through this updater. Automatic checks run after startup and daily only when a key is configured. Download and installation require user actions; a native Cancel/Quit and install dialog is the final step. The NSIS wizard runs interactively and the SQLite store is closed first. The app never forces an update in the middle of work.

## Owner signing setup

These steps require the owner's approval and direct local credential entry. They have not been executed automatically. Do not paste a private key or password into chat. Keep a separate encrypted recovery copy; loss of the private key prevents signing future releases accepted by the existing pinned key.

1. Create `.release-secrets` inside TIMOZA (ignored by Git). On Windows, remove inherited directory permissions and grant only the current Windows user and SYSTEM before creating keys. Verify the effective ACL. Use a local disk without shared access for long-term key custody.
2. With the verified OpenSSL installed with Git, run `openssl genpkey -algorithm ED25519 -aes-256-cbc -out .release-secrets/windows-update-private.pem`. Enter your own strong encryption password at the terminal prompt. Never supply it in a command argument or source file.
3. Run `openssl pkey -in .release-secrets/windows-update-private.pem -pubout -out .release-secrets/windows-update-public.pem`. Enter the password locally. Only this public PEM belongs in the `keys` array of `apps/desktop/src/update-keys.json`.
4. Build and verify the application with that public key pinned. For signing releases, provide the encrypted PEM and its password only to the isolated signing process, or directly configure `TIMOZA_RELEASE_SIGNING_KEY` and `TIMOZA_RELEASE_SIGNING_PASSWORD` as secrets in a protected GitHub `release` environment. Configure a required owner reviewer and restrict that environment to `main`. The private key never goes into a client build, artifact or repository.
5. After a clean reviewed commit and verified artifacts, `node scripts/prepare-release.mjs --sign` creates `timoza-update.json` and `timoza-update.sig`. It refuses a key that does not match the pinned public key. The current manual candidate workflow runs unsigned preparation only and never publishes a release. A future approved public-release workflow must enforce signing and acceptance before publication.

Ed25519 manifest signing authenticates TIMOZA releases for the updater. It does not create a Windows Authenticode identity, remove SmartScreen warnings or establish Microsoft publisher reputation. For that Windows trust experience, obtain a supported Authenticode code-signing identity/certificate or Microsoft signing service, configure electron-builder's supported Windows signing provider and verify the resulting signature. No certificate or service has been purchased or enabled. Electron's built-in Windows `autoUpdater` targets Squirrel.Windows/MSIX; this repository uses NSIS, so the implemented updater verifies signed release metadata and starts its verified NSIS installer instead.

## Recovery

- Cancel or postpone updates until convenient; your existing installed version continues to work.
- Export a TIMOZA JSON backup before manually testing an upgrade. Failed download/signature checks never start an installer.
- If the installer fails, keep the existing app data. Do not delete `%APPDATA%/TIMOZA` or the existing desktop data directory. Re-run a verified installer and retain the existing installation directory.
- To roll back binaries, quit TIMOZA and reinstall a previously verified compatible installer, keeping data. Restore from a backup only through the app's merge/ownership validation. Future incompatible data versions require a separately reviewed migration/recovery process; do not downgrade through one blindly.
- A compromised signing key requires revocation/rotation and independent distribution of a newly trusted application. Merely replacing a public key on a release server cannot change already installed clients' pinned trust roots.

Status: cryptographic/endpoint/failure tests are automated fixtures. A production signed release and a two-packaged-version install/update acceptance remain required before claiming production automatic updates work.

Sources: [Electron updates](https://www.electronjs.org/docs/latest/tutorial/updates), [Electron autoUpdater](https://www.electronjs.org/docs/latest/api/auto-updater/), [OpenSSL genpkey](https://docs.openssl.org/3.5/man1/openssl-genpkey/).
