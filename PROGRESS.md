# Prototype verification

## Version 0.2.0

- Strict TypeScript, ESLint, 38 unit and integration cases, and the production build passed. All 15 Electron workflows passed on a Linux virtual display. A screenshot timed out on the first run during packaging. The complete suite passed on rerun with the original checks and timeouts.
- The new workflows cover resuming a paused side trip after restart, switching between windows, returning from the daily recap, stopwatch reminders without focus theft, custom profiles, and privacy preferences.
- The packaged Linux app completed a real 60-second interval. A separate desktop check verified the global pause shortcut, note focus, saving and shortcut removal. Visual checks included both themes, a 790 × 600 window, 150% scaling and long notes. See the [gallery](docs/screenshots/README.md).
- An isolated test copy with a synthetic reader exercised a task-specific exception, side trip reminder suppression, fresh evidence after returning, revocation and task deletion. Live desktop monitoring was never enabled.
- The unsigned Windows x64 ZIP passed archive integrity checks. Both packages contained the same production JS, HTML and CSS. Windows execution, foreground detection and native shortcuts still need verification on Windows 11.

## Version 0.1.0

Version 0.1.0 includes a main window, independent floating bar, four timer modes, breaks and recovery, tasks, calendar blocks, an eight-track sound mixer, session history, settings, immersive focus and optional Windows activity rules.

### Automated checks

- TypeScript strict mode, ESLint and production builds pass locally.
- 23 unit cases cover timer boundaries, active spans, corrections, passive entertainment, consent, SQLite recovery, task deletion and malformed commands.
- Seven Electron workflows pass on a Linux virtual display. They cover task planning, calendar drag and drop, bar controls, shutdown and resume, audio settings, rule editing, inline actions, simulated lock, edge snapping, focus return to a synthetic editor and visual layouts.
- The [Windows build for 83298f4](https://github.com/InTheAfterWorld/attune/actions/runs/49453220924) passed all 23 unit cases and seven Electron workflows. It parsed the foreground helper without executing it, built a Windows x64 ZIP, extracted it and tested the packaged application. Both shortcut registrations succeeded. The inner archive `Attune-0.1.0-win.zip` has SHA-256 `c405c54bb8f1a2b7e99e691438b9a2c648e1b959e506b43faee146743bd6d38f`.
- A separate packaged Linux check used a real one-minute interval. Another isolated desktop check exercised native shortcut registration, drag, capture, focus restoration and closing to the tray. A separate synthetic editor process regained focus after capture in the hidden, compact and expanded bar states. Linux container checks used an isolated virtual display with the Chromium sandbox disabled for that test environment only.

### Visual review

The [gallery](docs/screenshots/README.md) contains original Electron captures. Reviews covered both themes, full screen, 800 × 600, 1180 × 790, 1280 × 720 and 1440 × 900 layouts. Iterations adjusted dial contrast, title truncation, timer controls, persistent task actions, bar sizing and recovery prompts.

## Boundaries

- The classifier uses local app and optional title rules. Its tests use synthetic observations only. Real foreground collection, organization-specific PowerShell policies, Windows 11 multi-monitor behavior and physical audio output require separate validation.
- Known limits include approximate app durations, a possible loss of up to the last checkpoint interval on an abrupt crash and a single active correction per grant. The database is unencrypted.
- No OCR, external inference, cloud synchronization, model training, calendar provider, code signing or automatic updates ship in this build.
