## Engineering Principles

- No backward compatibility by default. Build the simplest complete solution for current requirements. Start with a working end-to-end path. Keep responsibilities separate and avoid speculative infrastructure or known throwaway designs.
- For new systems, check how mature products solve the problem. Prefer proven patterns.
- Check existing dependencies before adding a package or writing custom code. Prefer mature, maintained libraries. Justify reimplementation.
- Remove obsolete code within scope. Unless explicitly required, do not add compatibility layers, migrations, or fallbacks for obsolete behavior.

## Attune checks

- Keep user-facing strings, code and project documentation in English.
- Exercise detection with synthetic signals. Never enable live desktop collection in automated tests or seed production profiles.
- Run the type checker, lint, unit tests and Electron workflows before delivery. Inspect rendered desktop and bar states after UI changes.
