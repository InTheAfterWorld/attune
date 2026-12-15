# Attune

A desktop focus timer with a floating control bar, local task planning and a sound mixer. The first launch is empty. No account or API key is required.

[View the screenshot gallery](docs/screenshots/README.md)

## Windows 11 x64

Extract the entire Windows ZIP into a folder and open `Attune.exe`. The prototype is unsigned. Keep the executable and the other extracted files together. App data lives in the current user's Electron profile, separate from the executable.

## Run from source

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

For an optimized local build, run `npm run build` followed by `npm start`. To package Windows x64, run `npm run package:win`. The ZIP is written to `release/`.

## Daily use

- **Focus** — Choose a task or start immediately. Select the time to change the duration. The ring tracks remaining time or the current stopwatch minute. Finish to record progress, add a next step or start a break.
- **Attune Bar** — Press `Ctrl+Shift+B`. Drag the ring to reposition the bar. Click the title or chevron to expand. The shield stops active detection.
- **Capture** — Press `Ctrl+Shift+Space` and save with Enter. Review thoughts in Tasks under Parking lot. Escape cancels.
- **Tasks** — Press `Ctrl+N` to add a task. Select a row for details, use F2 to rename, or right-click to schedule it. Drop a task before another to reorder.
- **Calendar** — Click the grid to schedule. Drag blocks in 15-minute increments. Select a block to edit its duration. Narrow amber tracks mark recorded sessions.
- **Soundscape** — Toggle tracks, set individual levels and save a mix. Playback continues across views. Restarting the app restores levels with playback stopped.
- **Navigation** — Use `Ctrl+1` through `Ctrl+6` to switch views. F11 enters immersive focus. Escape exits. Closing the main window normally leaves Attune in the tray. Use Quit Attune to exit.

## Local data and permissions

Detection is off by default. On Windows, configure local rules in Settings, start a session, then choose **Detection off** in Focus. Grant app-only access or explicitly include titles. The grant ends on pause, break, lock, sleep, session end, closing the bar or changing rules or exclusions. A new interval requires a new grant. No title history, screenshot capture, clipboard collection, keystroke logging or AI service is included.

Activity matching uses deterministic rules. App names and estimated usage durations can be saved with authorized sessions. An entertainment rule can prompt without recent input. Use it only for contexts that are clearly unrelated. Select **Relevant** to correct the current match. Manual recovery is available through **Off track** with detection disabled.

The SQLite database is local and unencrypted. Settings → Data can export JSON or delete local records. Protect exported files separately.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run e2e
```

The desktop tests use Playwright with the installed Electron executable. They create disposable profiles with live observation disabled. Set `ATTUNE_SHOTS` to a directory to capture the visual suite. After packaging, run `node tests/packaged.mjs release/win-unpacked/Attune.exe` on Windows to exercise the executable. Set `ATTUNE_REAL_MINUTE=1` for the real deadline check.

See [architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [verification](PROGRESS.md) and [next milestones](ROADMAP.md).
