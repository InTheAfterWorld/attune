# Attune privacy guide

This guide covers the Windows 11 x64 desktop beta, **v0.3.0-beta.1**.

Attune works offline without an account. **Focus detection is off by default.** All planning, timing, note-taking, audio and review features work with it off. Your records and backup files are **unencrypted**.

## When detection runs

1. Start a Digital, Study or Reading focus session. In the main **Focus** window, choose **Detection off**. Detection is unavailable for Offline work or breaks.
2. **Allow app only** lets Attune read the foreground app's process name and how long Windows has been idle. **Allow app and title** also lets it read the foreground window title. Titles can expose filenames, visits to websites, messages or other sensitive information.
3. The bar appears with a shield. Check the current scope in Focus. Use **Stop detection** there, in **Settings → Privacy**, in **Settings → Focus Detection** or in the tray menu. You can also click the bar's shield.

Permission lasts for one uninterrupted focus interval. Detection stops when you pause, finish, restart the timer, start a break, lock Windows, put the computer to sleep, hide or minimize the bar, change rules or exclusions, or quit. It also stops if the helper fails. Resuming, reopening Attune or restoring data requires fresh permission to detect activity. Profiles and starter rules cannot grant access.

**Closing the main window can leave detection running in the tray.** Collapsing the bar, snoozing, turning distraction reminders off and starting a side trip leave sampling active. Use **Stop detection** to end collection. Stopping does not erase data already recorded.

## What detection reads and saves

- A bundled Windows PowerShell helper checks the foreground app about every 2.5 seconds. It uses the window handle and process ID to identify the process. Electron supplies the system idle duration. Attune uses local rules to estimate activity and decide when to show a reminder.
- In **Settings → Privacy → Excluded apps**, enter comma-separated parts of process names. Matches ignore case. The helper checks names before reading titles. Excluded apps stay out of usage totals. Built-in exclusions cover some Windows security screens and password managers. A browser exclusion applies to the whole browser. Exclusions can miss sensitive windows.
- With title permission, Attune can compare a title against your rules, task details and current side trip. Sampled titles are processed in memory. Attune keeps no title history and writes no sampled titles to its database or exports. It can store any text you enter yourself, including custom title rules.
- **Relevant** remembers an exact match for the current grant. With titles enabled, that match includes the title. Attune keeps temporary comparison hashes in memory and clears them when detection stops. **Always allow this app for this task** saves the app name and task ID as a rule and stops detection. Remove the rule in **Settings → Focus Detection**.
- Attune saves app names and estimated time per app with the session. It also saves detour counts, estimated distracted time and recovery durations. The manual **Off track** action can add detours and recovery times even with detection off. There is no stored sequence of raw foreground or idle samples.

Attune does not take screenshots, record the screen, use OCR, log keystrokes, read clipboard contents in the background or record microphone audio. Global shortcuts respond to the combinations you configure. Text you type or paste into Attune fields can become part of your records.

## Files on your computer

By default, Windows stores this account's Attune profile in `%APPDATA%\Attune`. It includes Electron's support files and the SQLite database `attune.sqlite`. The database can contain the following information.

- Tasks, subtasks, priorities, estimates, dates, completion criteria, next steps, calendar blocks and captured thoughts.
- Session times, pauses, saved notes and links, side trip questions and answers, progress, outcomes, review drafts and the activity estimates described above.
- Your current timer, profiles, sound levels and presets, bar position, shortcuts, exclusions, rules and other settings.

Anyone with access to these files can read them. Protect your Windows account and storage. People who can see your screen may also see task names or notes on the bar. Optional Windows notifications announce timer events. Windows can keep those alerts in Notification Center.

## Network and sharing

Attune has no telemetry, analytics, automatic crash uploads, cloud sync, remote AI processing or automatic update checks. Attune processes your data locally and sends no records to the developer.

Choosing a web link in a resume note or **GitHub issues** in Settings passes the URL to your browser, which may contact the destination. Only open links you trust. **Privacy policy** and **Third-party licenses** open local files with your default viewer or reveal them in File Explorer. Windows, your browser, security tools and any backup or roaming-profile services you use have their own policies. Files in a synced folder may leave your device.

## Retention, backups and deletion

Attune does not automatically expire saved records.

- **Settings → Data → Save backup** writes a JSON copy with an integrity check. **Export JSON** writes a readable copy without that check. Both can include all the private records above. Store them securely. **Restore** replaces current records and settings after confirmation. Restore only files you trust.
- Deleting a task removes its subtasks, linked calendar blocks and task-specific rules. Linked sessions lose their titles, notes, side trips, progress and next steps. Session times, outcomes and activity statistics, including app names, remain. Other records such as separately captured thoughts stay until removed.
- **Settings → Data → Delete all data** ends the current session, clears Attune's database records and resets preferences after confirmation. This cannot be undone from the app. The profile folder remains. Deleting the extracted app by itself also leaves this folder in place.
- To remove the entire local profile, choose **Quit Attune** and delete only `%APPDATA%\Attune`. Separately remove any exports, backups, synced copies and Recycle Bin items you no longer need. Local deletion cannot guarantee forensic erasure or remove copies held by other services.

For a privacy question or bug, use [GitHub Issues](https://github.com/InTheAfterWorld/attune/issues) with a fictional example. Treat reports as public. Never upload your profile, database, backup, export, raw logs or screenshots containing private information.
