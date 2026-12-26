# Windows 11 x64 acceptance checklist

Use the candidate ZIP in a disposable **standard Windows account** with fictional tasks and files. Test detection manually with explicit consent on an isolated desktop. Never automate live collection.

Record the date, tester, version, commit, ZIP SHA-256, Windows build, monitor scales and audio devices. Mark each check **Pass**, **Fail**, **Blocked** or **Not run** and explain any gaps.

## Launch and daily use

- [ ] **Trust.** Compare the ZIP hash with `SHA256SUMS.txt`. Record SmartScreen or antivirus messages. Stop on mismatch, uncertain source or a security block. Keep protections enabled.
- [ ] **First launch.** Extract all files into a new writable folder. Run `Attune.exe` without elevation. Expect an empty workspace, silent mixer and detection off. Check version, privacy and licenses under **Settings → General**.
- [ ] **Session.** Add and schedule a task. Start a one-minute Countdown. Pause with a note, resume and finish. Check timer agreement across windows, then save a review and verify the daily recap.
- [ ] **Displays.** Test 100%, 125%, 150%, 175% and 200% scaling where available. Move both windows across mixed-DPI monitors. Expand the bar near edges, toggle full screen and disconnect a display. Check that controls stay reachable.
- [ ] **Tray and shortcuts.** Close to tray during focus and reopen. Test all three global shortcuts. Save and cancel Capture over a test editor. Verify focus returns, saved thoughts reach Parking lot and disabling a shortcut releases it.
- [ ] **Notifications.** Check session and break toasts, click behavior, chime and visible bar at deadlines. Repeat with alerts off and Windows Do not disturb on.
- [ ] **Audio.** Play a mix. Switch between speakers and headphones, unplug an output, then pause and resume. Check output and levels at each step.

## Privacy and recovery

- [ ] **Default behavior.** Use **Off track** without granting access. Verify no foreground helper or app totals. Check Offline work and breaks cannot grant permission.
- [ ] **Consent.** With a unique fictional window title, verify a title rule cannot match under **Allow app only** and can under **Allow app and title**. Check the shield and exclusions. Remove the rule, then check an export for expected app estimates and absence of the sampled title.
- [ ] **Revocation.** Grant afresh per case. Stop via Focus, shield, tray and Settings. Repeat by hiding the bar, changing rules or exclusions, pausing and finishing. Verify the helper exits and access stays off after resume, break, next session or relaunch.
- [ ] **Lock and sleep.** Test lock/unlock and sleep/wake separately. Expect one pause, no downtime counted, detection off and explicit resume.
- [ ] **Restart and crash.** Quit mid-session and reopen. Repeat after at least 12 seconds using Task Manager to end only the disposable test instance. Expect recovery paused at the last save, audio and detection off, and no duplicate after finishing.
- [ ] **Update and restore.** Follow the [update guide](../README.md#backups-and-updates) with sample data. Verify records and settings. Check cancellation and invalid files preserve data. Restore a valid backup and verify replacement after restart.
- [ ] **Reset and exit.** In the disposable profile, cancel then confirm **Delete all data**. Check reset after relaunch. Choose **Quit Attune**. Verify tray, processes, helper, audio and shortcuts are gone. Removing the extracted folder should leave the profile intact.
