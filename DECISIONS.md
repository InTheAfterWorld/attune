# Engineering decisions

- Keep one authoritative clock and two native windows. A hidden main window continues to own audio. The bar uses inactive presentation except when the user requests text input.
- Use the SQLite runtime bundled with Electron to avoid native add-on ABI rebuilds. Pin Drizzle to the tested release candidate. The current record model favors small local datasets. Review query costs and versioning before a stable release.
- Keep session duration, task relevance and user-reported progress separate. No activity classifier marks a task complete.
- Require per-interval consent and keep detection optional. Explicit entertainment rules can raise one passive prompt. Stillness alone cannot trigger a distraction reminder. The prototype does not determine whether someone is watching a screen.
- Use original, procedurally generated sound textures and artwork. Store mixer levels and presets without autoplay on launch.
- Distribute an unsigned x64 ZIP for evaluation. No automatic installation, startup registration, cloud synchronization or update service.
