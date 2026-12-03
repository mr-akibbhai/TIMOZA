# Timoza Desktop installation

Download only a verified TIMOZA installer from the owner's release channel. Public binary publication is currently deferred; locally built candidates are unsigned Windows executables. SHA-256 sidecars and `SHA256SUMS.txt` identify the tested files. A checksum proves integrity against that checksum, not publisher identity; production updater authenticity also requires the pinned release signature described in [Updates](UPDATES.md).

## Install and use

The latest local UX update uses normal window stacking. Minimize keeps TIMOZA running; X hides its window. Tray **Show Window** restores it and **Exit TIMOZA** quits deliberately. Pin controls no longer force windows above other applications. See [current task and window behaviour](UX-BEHAVIOUR.md); older acceptance reports describe their original builds.

1. Export a JSON backup of important tasks from the existing application before testing an upgrade.
2. Open `TIMOZA-Setup-<version>.exe`, choose the per-user installation directory, and finish the wizard. Start Menu integration is included; the desktop shortcut is optional in the interactive wizard.
3. Launch Timoza Desktop from Start Menu. Choose Create New Note, optionally name it, then Add to This Note. Show on Desktop reveals existing windows without duplicates. Notes use normal Windows stacking.
4. Drag/resize each note, scroll its task list, choose Compact/Normal/Expanded, minimize/close and reopen it from the dashboard. Close preserves tasks. Delete note moves tasks to your chosen destination and archives the workspace.
5. Closing the dashboard keeps the tray and open notes running. Choose Exit TIMOZA in the tray to fully quit. Startup is opt-in through the existing widget/startup preferences; it is not enabled by installation.

The installer keeps the application's identity and data locations. SQLite task data and window preferences are separate from the installation folder. Safe uninstall has `deleteAppDataOnUninstall: false`; never manually delete your application-data folder unless you intend to remove your tasks. Backups retain ownership and merge through validation.

## Portable candidate

`pnpm dist:portable` builds a self-extracting portable executable without Start Menu/desktop shortcut installation. Its application data still uses the existing per-user application-data directory; it is not an isolated database on a USB stick. Do not run installed and portable copies against the same data simultaneously. Startup integration is intended for installed Desktop, not a portable file that may move. Automated tests use explicit isolated test profiles, never the existing user's SQLite files.

## Acceptance and recovery

For the 1.2.1 Windows/Web candidate, run `pnpm build:production` before packaging so both required public TIMOZA fields are validated. `pnpm test:packaged` verifies/extracts the actual Setup archive and launches its payload; `pnpm test:packaged --portable` repeats this for Portable. Neither command installs over an existing application or uses the owner's database. Current results and artifact provenance are recorded in [final validation](FINAL-VALIDATION.md).

See [multi-task acceptance](MULTI-TASK-NOTES.md) and [update recovery](UPDATES.md). Test actual sleep/wake, clock adjustment, multi-monitor removal, mixed DPI, real sign-in/out and Windows logon startup. A packaged Electron test is distinct from interactive installation and hardware acceptance. An existing registration prevents safe same-identity silent installation testing on the host; use a disposable VM for the full install/uninstall wizard. Windows Sandbox is not present on this machine and was not enabled.
