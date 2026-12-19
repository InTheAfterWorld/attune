# Attune

A desktop focus timer with a floating control bar, local task planning and a sound mixer. The first launch is empty. No account or API key is required.

[View the screenshot gallery](docs/screenshots/README.md)

## Windows 11 x64

Extract the entire Windows ZIP into a folder and open `Attune.exe`. The prototype is unsigned. Keep the executable and the other extracted files together. App data lives in the current user's Electron profile, separate from the executable.

The ZIP does not install a Start menu shortcut. Windows may suppress notifications even when enabled in Attune. Keep the Attune Bar visible if you rely on timer alerts.

## Run from source

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

For an optimized local build, run `npm run build` followed by `npm start`. To package Windows x64, run `npm run package:win`. The ZIP is written to `release/`.

## Daily use

- **Focus** — Choose a task or start immediately. Select the time to change the duration. The ring tracks remaining time or the current stopwatch minute. Finish to record progress, add a next step or start a break.
- **Pause & Resume** — Pause from either window or press `Ctrl+Alt+Space` during focus to open the bar and write a resume note. Press Enter to save. A web address in the note gets an open-link button. Resume keeps the task and remaining time. Restarting Attune restores the last saved position paused.
- **Side trip** — During focus, enter a question to look up. The five-minute reminder uses active focus time and pauses with the session. Record an optional answer, then choose **Back to task** or add five minutes. The focus deadline takes precedence. Use Capture for unrelated ideas.
- **Profiles** — Choose Coding, Reading or Writing, or save the current mode, duration, work mode, break and mix. A profile sets sound levels without starting playback or granting detection access. Pomodoro long breaks still use Timer settings.
- **Progress** — On finish, record progress or a blocker and a next step. Open a task for its history or choose **Insights → Day** for the daily recap. **Continue** starts a new interval on the open task.
- **Attune Bar** — Press `Ctrl+Shift+B`. Drag the ring to reposition the bar. Click the title or chevron to expand. The shield stops active detection.
- **Capture** — Press `Ctrl+Shift+Space` and save with Enter. Review thoughts in Tasks under Parking lot. Escape cancels.
- **Tasks** — Press `Ctrl+N` to add a task. Select a row for details, use F2 to rename, or right-click to schedule it. Drop a task before another to reorder.
- **Calendar** — Click the grid to schedule. Drag blocks in 15-minute increments. Select a block to edit its duration. Narrow amber tracks mark recorded sessions.
- **Soundscape** — Toggle tracks, set individual levels and save a mix. Playback continues across views. Restarting the app restores levels with playback stopped.
- **Navigation** — Use `Ctrl+1` through `Ctrl+6` to switch views. F11 enters immersive focus. Escape exits. Closing the main window normally leaves Attune in the tray. Use Quit Attune to exit.

## Local data and permissions

Detection is off by default. On Windows, start a session, then choose **Detection off** in Focus. Grant app-only access or explicitly include titles. The grant ends on pause, break, lock, sleep, session end, closing the bar or changing rules or exclusions. A new interval requires a new grant. No title history, screenshot capture, clipboard collection, keystroke logging or AI service is included.

Optional starter rules recognize selected editors, readers and streaming apps. A browser alone is insufficient evidence. Entertainment rules can prompt without recent input. Side trips suspend distraction prompts while preserving the current grant. **Off track** works even with detection disabled.

Choose **Relevant** to correct this exact app (and title if shared). Each correction lasts until detection stops. **Always allow this app for this task** saves the exact app name for the selected task and ends the current grant. Remove it under **Settings → Focus Detection**.

The local SQLite database is unencrypted. It includes notes, links, answers and, for authorized sessions, app names and estimated usage times. **Settings → Data** can save a checked backup, export readable JSON, restore either file or delete local records. Both files are unencrypted. Protect them and only open links you trust.

Before switching versions, save a backup outside the application folder. Restore replaces all local records and settings after confirmation. A running timer is restored paused. Old JSON exports can only recover the time already recorded in the file. Detection and playback stay off. Older builds can drop newer fields. Never open the current profile with an older build. To roll back, quit Attune and use a separate OS account or a copy of the profile saved before updating. Use this build or later to restore its backup.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run e2e
```

The desktop tests use Playwright with the installed Electron executable. They create disposable profiles with live observation disabled. Set `ATTUNE_SHOTS` to a directory to capture the visual suite. After packaging, run `node tests/packaged.mjs release/win-unpacked/Attune.exe` on Windows to exercise the executable. Set `ATTUNE_REAL_MINUTE=1` for the real deadline check.

See [architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [verification](PROGRESS.md) and [next milestones](ROADMAP.md).
