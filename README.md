# Attune — A quiet workspace for focused work.

Plan your tasks, stay focused, and pick up where you left off.

Attune runs offline on Windows 11 x64. No account is required. Focus detection is off by default.

![Focus with a 25-minute Pomodoro ready for a field guide task](docs/screenshots/focus.png)

## Get the Windows beta

**[Attune v0.3.0-beta.1](https://github.com/InTheAfterWorld/attune/releases/tag/v0.3.0-beta.1)** is available for Windows 11 x64. Already using Attune? [Back up before updating](#backups-and-updates).

1. Download the [Windows x64 ZIP](https://github.com/InTheAfterWorld/attune/releases/download/v0.3.0-beta.1/Attune-0.3.0-beta.1-windows-x64.zip) and [SHA256SUMS.txt](https://github.com/InTheAfterWorld/attune/releases/download/v0.3.0-beta.1/SHA256SUMS.txt). GitHub's source archives don't include the app.
2. Open PowerShell in the download folder. Compare the full hash with the ZIP entry in the checksum file. Stop if they differ.

   ```powershell
   Get-FileHash .\Attune-0.3.0-beta.1-windows-x64.zip -Algorithm SHA256 | Select-Object -ExpandProperty Hash
   Get-Content .\SHA256SUMS.txt
   ```

3. Right-click the ZIP, select **Extract All** and choose a new writable folder. Keep the files together. Open **Attune.exe** as a regular user.

This beta is **unsigned**. Windows SmartScreen may warn about an unknown publisher. A matching hash checks file integrity but cannot verify the publisher. Keep Windows protections enabled. If Windows blocks the app or you have doubts about its source, stop.

## Try a session

1. In **Tasks**, add a task and a next step. Right-click the task and choose **Schedule** to plan a block in **Calendar**. Drag blocks in 15-minute steps.
2. In **Focus**, pick a task or start without one. Choose Pomodoro, Countdown, Stopwatch or Deep Work. Click the digits or **Adjust duration** to change the timer. Only Pomodoros that reach the target advance the long-break cycle. Optionally save the timer, work mode, break length and sound mix under **Profiles**. Choose **Start focus**.
3. Press `Ctrl+Shift+B` to bring up the **Attune Bar** over your work. Drag its ring to move it. Click its title to expand. In **Soundscape**, mix up to eight tracks and save a preset.
4. For an interruption, press `Ctrl+Alt+Space`, type where to resume and press Enter. For a quick lookup, choose **Side trip**. It counts toward focus time and reminds you after five active minutes unless focus ends first. For unrelated ideas, use **Capture** and revisit **Tasks → Parking lot**.
5. When the session ends, the dial shows your focus time and today's total. Choose **Take a break** or **Done**. To record progress, a blocker or a next step first, choose **Add a note**. Selecting **Completed** also completes the linked task when you save. In **Insights → Day**, select **Continue** beside an unfinished task to start a new interval.

Closing the main window normally leaves Attune running in the system tray. Use the tray menu or **Settings → General → Quit Attune** to exit. A running timer reopens paused at its last save. Audio and detection start off.

![Attune Bar expanded to show the timer and session controls](docs/screenshots/bar.png)

| Tasks | Calendar |
| --- | --- |
| ![Tasks with a next step and subtasks](docs/screenshots/tasks.png) | ![Calendar comparing scheduled blocks and recorded focus](docs/screenshots/calendar.png) |
| **Soundscape** | **Insights** |
| ![Soundscape mixing rain and forest sounds](docs/screenshots/soundscape.png) | ![Insights with weekly focus totals and session history](docs/screenshots/insights.png) |

These [Electron screenshots](docs/screenshots/README.md) use sample data on a virtual Linux display. Your first workspace starts empty.

## Keyboard shortcuts

| Default | Action | Where |
| --- | --- | --- |
| `Ctrl+Shift+B` | Show or hide the bar | System-wide |
| `Ctrl+Alt+Space` | Pause and take a resume note | System-wide during focus |
| `Ctrl+Shift+Space` | Capture a thought | System-wide |
| `Space` | Start, pause or resume | Focus or bar, outside controls |
| `Ctrl+K` | Capture a thought | Inside Attune |
| `Ctrl+N` / `F2` | Add a task / rename the focused task | Main window |
| `Ctrl+1` through `Ctrl+6` | Switch views in sidebar order | Main window |
| `Ctrl+,` | Open Settings | Main window |
| `F11` / `Esc` | Enter / leave immersive focus | Main window |

Change or disable global shortcuts in **Settings → Shortcuts**. In Capture, Enter saves and Esc cancels.

## Privacy and focus detection

During a Digital, Study or Reading session, choose **Detection off** in Focus to share the active app and idle time with Attune. Including window titles is a separate choice. Click the bar's shield or pause to stop detection. **Off track** works without it.

Attune saves records in an **unencrypted** SQLite database at `%APPDATA%\Attune\attune.sqlite`. With permission, that can include app names and estimated durations. Sampled titles stay in memory. See [Privacy](PRIVACY.md) for exact controls, what persists and how to delete records.

## Backups and updates

- **Before updating**, save edits and pause the timer. Choose **Settings → Data → Save backup**. If your 0.2.0 build lacks this option, use **Export JSON**. Both files are unencrypted. Keep them private and outside the app and profile folders.
- **Update manually.** Quit Attune, then copy `%APPDATA%\Attune` to a safe place for rollback. Verify and extract the new ZIP into a fresh folder. Launch under the same Windows account to reuse your profile. Check tasks and history before removing the old app folder.
- **Restore only if needed.** Finish the current session and review, save pending edits, then choose **Settings → Data → Restore**. Select a trusted backup or compatible JSON export. Confirming **Replace data** overwrites all current records and settings. A running session returns paused. Old exports recover only the time already recorded.
- **Rollback.** Older builds can drop newer data. Keep the current profile separate. Use the old build only with a copy of its pre-update profile or a different Windows account.

## Uninstall

Quit Attune and delete its extracted folder. The ZIP adds no installer or Start menu shortcut. Your profile remains. To remove it too, delete only `%APPDATA%\Attune` after quitting. Remove any separately saved backups and exports you no longer need.

## Help and feedback

Check [known issues](KNOWN_ISSUES.md), [release notes](RELEASE_NOTES.md) and the [changelog](CHANGELOG.md). Report a bug or request a feature in [GitHub Issues](https://github.com/InTheAfterWorld/attune/issues). Use sample data and remove private details from screenshots. Never attach your database or backups.

## Build from source

Use Node.js 24 and npm. For development, run `npm ci` followed by `npm run dev`. Use a separate account to keep an existing workspace isolated. To preview a production build, run `npm run build` followed by `npm start`. Windows package verification uses PowerShell 7 (`pwsh`).

```sh
npm run typecheck
npm run lint
npm test
npm run e2e
npm run package:win
```

The Windows ZIP and checksum file go to `release/`. The ZIP includes `PRIVACY.md`, `THIRD-PARTY-NOTICES.txt` and `licenses/` alongside the executable. Open the local documents from **Settings → General → About Attune**.

For a release build, run `python scripts/ffmpeg-source.py` before packaging (Python 3.11+ and internet access). On Windows, set `ATTUNE_REAL_MINUTE=1` and use `npm run package:win -- --smoke` to test the extracted app. Distribute the corresponding FFmpeg source, `ffmpeg-source-electron-45.8.2.tar.gz`, with the ZIP and checksum file. Running Attune requires only the extracted ZIP.

See [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md) and the [Windows 11 checklist](docs/windows-acceptance.md).
