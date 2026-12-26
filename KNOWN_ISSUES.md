# Known issues and limits

These notes apply to Attune **v0.3.0-beta.1** for Windows 11 x64.

## Windows integration

- **Unsigned ZIP.** SmartScreen can warn about an unknown publisher or Windows policy can block launch. Check the source and SHA-256 as described in the [setup guide](README.md#get-the-windows-beta). Keep protections enabled. If blocked, stop.
- **Missing timer alerts.** The ZIP creates no Start menu shortcut. Windows notification settings, Do not disturb or app registration can affect delivery. Check **Settings → Notifications** and Windows notification settings. Keep the bar visible if you depend on an alert.
- **Shortcut already in use.** Windows or another app can reserve a key combination. Pick another in **Settings → Shortcuts**, turn it off or use the tray menu.
- **Display changes.** Bar placement and focus return after Capture can vary across mixed-DPI monitors. If the bar is hard to find, toggle it from the tray and drag its ring. Report the scale of each display and which one was primary.
- **Audio output changes.** If playback falls silent after switching devices, check the default Windows output and volume mixer, then pause and restart the mix. Audio starts off on launch.

## Sessions and detection

- **Crash recovery.** Attune normally saves a running clock and review edits every 12 seconds. A crash can lose changes since the last successful save. A recovered timer starts paused and excludes downtime. If saving fails, free disk space and retry before quitting.
- **Activity estimates.** Short app switches may be missed. A window title or idle time cannot establish what you were doing. Entertainment rules can prompt without recent input. Choose **Relevant** for a temporary correction or stop detection with the bar's shield.
- **Managed computers.** Optional detection depends on the bundled Windows PowerShell helper. If a policy blocks it, leave detection off. The timer and manual **Off track** action still work.
- **Overnight sessions.** Insights splits focused time at local midnight. App totals and detours belong to the day a session starts. The daily recap uses the day it ends.

## Local data

There is no cloud sync, external calendar integration or automatic update service. The database, backups and exports are unencrypted. Restore replaces the workspace, including settings. Older versions can discard newer fields. See [backup and update instructions](README.md#backups-and-updates) and [Privacy](PRIVACY.md).

For a new issue, [send a report](https://github.com/InTheAfterWorld/attune/issues) with sample data and redacted screenshots. For manual verification, see the [Windows 11 checklist](docs/windows-acceptance.md).
