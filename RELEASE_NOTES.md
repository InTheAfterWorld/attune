# Attune v0.3.0-beta.1

A quiet workspace for focused work. Plan your tasks, stay focused, and pick up where you left off.

This is the first public beta for **Windows 11 x64**. It runs from an extracted ZIP. No account, installer or API key is required.

## What to try

- Schedule a task on the calendar and start a focus session. Choose Pomodoro, Countdown, Stopwatch or Deep Work.
- Keep the floating Attune Bar over your work with `Ctrl+Shift+B`. Pause and leave a resume note with `Ctrl+Alt+Space`. Capture an unrelated thought with `Ctrl+Shift+Space`.
- Use a timed side trip for a quick lookup. Mix eight background sounds and save a focus profile.
- Check today's total on the dial, take a break or choose **Add a note** to leave a next step. Return from the daily recap in **Insights → Day**.

## Download and run

Download the [Windows x64 ZIP](https://github.com/InTheAfterWorld/attune/releases/download/v0.3.0-beta.1/Attune-0.3.0-beta.1-windows-x64.zip) and [SHA256SUMS.txt](https://github.com/InTheAfterWorld/attune/releases/download/v0.3.0-beta.1/SHA256SUMS.txt). The [FFmpeg source archive](https://github.com/InTheAfterWorld/attune/releases/download/v0.3.0-beta.1/ffmpeg-source-electron-45.8.2.tar.gz) and GitHub source archives are for developers.

Open PowerShell in the download folder and run the following command.

```powershell
Get-FileHash .\Attune-0.3.0-beta.1-windows-x64.zip -Algorithm SHA256 | Select-Object -ExpandProperty Hash
```

Compare the entire hash with the ZIP entry in `SHA256SUMS.txt`. Stop if they differ. **The beta is unsigned.** A hash checks the download's integrity but cannot authenticate the publisher. SmartScreen may warn or block launch. Keep Windows security protections enabled and stop if the source is uncertain or launch is blocked.

Choose **Extract All**, keep the folder intact and open **Attune.exe** as a regular user. Use the tray's **Quit Attune** to exit. Closing the main window normally leaves the app running.

## Before switching versions

Save a private copy in **Settings → Data → Save backup**. Use **Export JSON** on early 0.2.0 builds without backup support. Quit fully, copy `%APPDATA%\Attune` for rollback and extract the new version into a fresh folder. The same Windows account normally reuses its profile. Older builds can lose newer fields. Keep them away from the updated profile.

## Privacy and beta limits

Full Windows 11 hardware testing is pending. Please report issues with display scaling, notification delivery, audio device changes or optional detection.

- Detection starts off. If you opt in, Attune reads the active app and idle time. Titles require a separate choice and stay in memory. The bar's shield stops detection. App names and estimated durations already saved remain in history.
- Local data, backups and exports are unencrypted. Read the bundled `PRIVACY.md` or open **Settings → General → Privacy policy**.
- Global shortcuts can conflict, Windows can suppress notifications and PowerShell policies can prevent optional detection. Keep the bar visible for time-sensitive sessions. An abrupt shutdown can lose recent edits or timer progress. There are no automatic updates.

Please report bugs and suggestions through [GitHub Issues](https://github.com/InTheAfterWorld/attune/issues). Include your Attune version, Windows build, display scaling and reproduction steps. Remove personal information and never attach a backup or database.
