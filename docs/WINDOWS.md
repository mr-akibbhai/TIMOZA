# Install the TIMOZA Windows Desktop Application

TIMOZA runs as a Windows desktop application with its own windows and Windows system tray. **The Windows Setup `.exe` is the recommended, primary download for normal laptop use.**

**Download availability:** No stable GitHub Release is published yet. The desktop installer will become available after the first GitHub Release is published. Existing 1.3.0 EXEs are local candidates, not public release downloads.

| Planned 1.3.0 asset | Installation option |
| --- | --- |
| **`TIMOZA-Setup-1.3.0.exe`** | **Primary:** install the Windows desktop application |
| `TIMOZA-Portable-1.3.0.exe` | Secondary, optional: run without a normal installation |

## Download and install — primary option

Once a verified stable release is published:

1. If upgrading an existing installation, export a JSON backup of important tasks first.
2. Open [TIMOZA GitHub Releases](https://github.com/mr-akibbhai/TIMOZA/releases) and choose the latest stable release. Under **Assets**, download the Windows **Setup `.exe`**. Use the actual version and asset name listed there; the planned 1.3.0 filename is **`TIMOZA-Setup-1.3.0.exe`**.
3. Run the downloaded Setup file. Choose the per-user installation directory and finish the wizard. Start Menu integration is included; the Desktop shortcut is optional in the wizard.
4. Open **TIMOZA** from the Windows **Start Menu**, or its **Desktop shortcut** if created. No source-code setup or browser installation is needed to launch the desktop application.
5. TIMOZA runs in its own Windows application windows and keeps its system tray available. **Show Window** restores it; **Exit TIMOZA** deliberately quits.

GitHub's **Source code (zip)** is for developers and is not the Windows installer. The Web App is a separate platform option, not the primary desktop installation path.

## Use the desktop application

The latest local UX update uses normal window stacking. Minimize keeps TIMOZA running; X hides its window. Tray **Show Window** restores it and **Exit TIMOZA** quits deliberately. Pin controls no longer force windows above other applications. See [current task and window behaviour](UX-BEHAVIOUR.md); older acceptance reports describe their original builds.

- Choose **Create New Note**, optionally name it, then **Add to This Note**. **Show on Desktop** reveals existing windows without duplicates.
- Drag/resize each note, scroll its task list, choose Compact/Normal/Expanded, minimize/close and reopen it from the dashboard. Close preserves tasks. Delete note moves tasks to your chosen destination and archives the workspace.
- The installed app opens a Sticky Note when you sign in to Windows. This starts the account in the background and restores existing note windows. If your workspace has no available notes, TIMOZA opens an empty one.
- In **Settings** or the tray menu, use **Open Sticky Note when Windows starts** to turn startup on or off for this Windows profile. A saved opt-out survives updates. The Portable edition leaves the Windows startup entry alone.
- The note’s **Hide TIMOZA window** button keeps it in the tray. Use **Show Sticky Note** to bring it back or **Show Window** to open the main interface.

The installer keeps the application's identity and data locations. SQLite task data and window preferences are separate from the installation folder. Safe uninstall has `deleteAppDataOnUninstall: false`; never manually delete your application-data folder unless you intend to remove your tasks. Backups retain ownership and merge through validation.

## Portable EXE — optional secondary choice

If you do not want a normal installation, choose the Portable EXE from the same verified stable GitHub Release once available. The planned 1.3.0 filename is `TIMOZA-Portable-1.3.0.exe`; always use the actual asset name/version shown in that release. Portable does not create the installed application's Start Menu/Desktop shortcuts. Prefer Setup for normal laptop use.

Its application data still uses the existing per-user application-data directory; it is not an isolated database on a USB stick. Do not run installed and portable copies against the same data simultaneously. Startup integration is intended for installed Desktop, not a portable file that may move.

## Candidate integrity and developer builds

Public binary publication is currently deferred; locally built candidates are unsigned Windows executables. SHA-256 sidecars and `SHA256SUMS.txt` identify the tested files. A checksum proves integrity against that checksum, not publisher identity; production updater authenticity also requires the pinned release signature described in [Updates](UPDATES.md).

For developers, `pnpm dist:win` builds the Setup candidate and `pnpm dist:portable` builds a self-extracting Portable candidate. Build commands are not the end-user installation process. Automated tests use explicit isolated test profiles, never the existing user's SQLite files.

## Acceptance and recovery

For the 1.2.1 Windows/Web candidate, run `pnpm build:production` before packaging so both required public TIMOZA fields are validated. `pnpm test:packaged` verifies/extracts the actual Setup archive and launches its payload; `pnpm test:packaged --portable` repeats this for Portable. Neither command installs over an existing application or uses the owner's database. Current results and artifact provenance are recorded in [final validation](FINAL-VALIDATION.md).

See [multi-task acceptance](MULTI-TASK-NOTES.md) and [update recovery](UPDATES.md). Test actual sleep/wake, clock adjustment, multi-monitor removal, mixed DPI, real sign-in/out and Windows logon startup. A packaged Electron test is distinct from interactive installation and hardware acceptance. An existing registration prevents safe same-identity silent installation testing on the host; use a disposable VM for the full install/uninstall wizard. Windows Sandbox is not present on this machine and was not enabled.
