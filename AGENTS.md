# AGENTS.md

Animation sandbox for a digital tabletop card game: no gameplay rules, ever. Read `docs/HANDOFF.md` first, then `README.md`.

- Stack: vanilla JS, Vite, three.js, GSAP, Rapier, lil-gui, Howler. 1 unit = 10 cm, XZ is the table.
- All animation goes through `AnimationManager`; dice use Rapier on the fixed step.
- Appearance (art) must stay independent of geometry, animation and physics. Use the `Tabletop` facade (`api/Tabletop.js`) for features.
- Never dispose a texture through anything but `AssetManager`; procedural art is the fallback.
- Treat any console warning/error as a test failure. `npm run build` must pass.
- Commit/push only when the user asks. Repo-local git author only.
- Tests: `npm test` (Node, must stay green); `npm run test:browser` with `npm run dev` running. Any console warning or error counts as a failure.
- Docs: `docs/PROJECT_CONTEXT.md`, `ANIMATIONS.md`, `ART_DIRECTION.md`, `ASSETS.md`, `SKINS.md`, `ARCHITECTURE.md`, `CONFIGURATION.md`, `ROADMAP.md`, `CHANGELOG.md`, `AUDIO.md`. Update the relevant one when you change behaviour.
