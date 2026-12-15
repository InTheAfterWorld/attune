# Prototype verification

Version 0.1.0 includes a main window, independent floating bar, four timer modes, breaks and recovery, tasks, calendar blocks, an eight-track sound mixer, session history, settings, immersive focus and optional Windows activity rules.

## Automated checks

- TypeScript strict mode, ESLint and production builds pass locally.
- 23 unit cases cover timer boundaries, active spans, corrections, passive entertainment, consent, SQLite recovery, task deletion and malformed commands.
- Seven Electron workflows pass on a Linux virtual display. They cover task planning, calendar drag and drop, bar controls, shutdown and resume, audio settings, rule editing, inline actions, simulated lock, edge snapping, focus return to a synthetic editor and visual layouts.
- The [Windows job](https://github.com/InTheAfterWorld/attune/actions/workflows/desktop.yml) installs from the lockfile, checks helper syntax without observing the desktop, runs the tests, builds the ZIP and launches its extracted executable.
- A separate packaged Linux check used a real one-minute interval. Another isolated desktop check exercised native shortcut registration, drag, capture, focus restoration and closing to the tray. Linux container checks used an isolated virtual display with the Chromium sandbox disabled for that test environment only.

## Visual review

The [gallery](docs/screenshots/README.md) contains original Electron captures. Reviews covered both themes, full screen, 800 × 600, 1180 × 790, 1280 × 720 and 1440 × 900 layouts. Iterations adjusted dial contrast, title truncation, timer controls, persistent task actions, bar sizing and recovery prompts.

## Boundaries

- The classifier uses local app and optional title rules. Its tests use synthetic observations only. Real foreground collection, organization-specific PowerShell policies, Windows 11 multi-monitor behavior and physical audio output require separate validation.
- Known limits include approximate app durations, a possible loss of up to the last checkpoint interval on an abrupt crash and a single active correction per grant. The database is unencrypted.
- No OCR, external inference, cloud synchronization, model training, calendar provider, code signing or automatic updates ship in this build.
