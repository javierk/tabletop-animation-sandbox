# Roadmap

| Milestone | Status |
|---|---|
| M1 Foundation, M2 Cards, M3 Deck animations, M4 Dice | Done |
| M5 Animation laboratory and dev tools | Done in code (see below); manual review completed by the user (2026-12-29) |
| M6 Custom artwork, sprites, asset playground | Done in code (steps 0-9); manual review completed by the user (2026-12-29); 6.8 composite cards and 6.9 extra maps are future |
| M7 Validation, documentation, stabilization | Done in code: Node tests (44, pass), browser stability script (6 checks, pass), docs, final report ([FINAL_REPORT.md](FINAL_REPORT.md)). Manual review of motion, feel and art completed by the user (2026-12-29). M7 is complete |
| M8 Tabletop components (life gems, hero miniature + 18-space room track, relic tokens) | Planned, not started. Full spec in [MILESTONE_8.md](MILESTONE_8.md). M7 prerequisite is met (manual review done); the production build must still pass before starting; steps 8.0-8.8, one at a time, 8.0 is plan-only |

## What M7 delivered so far
- `npm test`: 44 Node tests. `npm run test:browser`: 6 browser checks (see [ARCHITECTURE.md](ARCHITECTURE.md#tests)).
- Docs: PROJECT_CONTEXT, ANIMATIONS, ART_DIRECTION added; README, AGENTS, ARCHITECTURE, ROADMAP, CHANGELOG updated.
- Final report: [FINAL_REPORT.md](FINAL_REPORT.md) (tests passed, failed, not runnable, manual tests; the manual tests were completed by the user on 2026-12-29).

## What M5 delivered
Config categories + saved settings (localStorage) - presets and per-category resets - settings export/import - extensible panel sections - keyboard shortcuts - easing presets - camera parallax - performance counters - audio (silent, no files shipped, see AUDIO.md) - `api/Tabletop.js` facade with events and replay-last-action.
Not built from the original M5 wishlist: physics debug view, per-collision dice sounds, a table-position destination for `moveCard`.

## Extension points that M6 used (historical; M6 is now implemented, see ASSETS.md, SKINS.md, ARCHITECTURE.md)
- **Config category `appearance`** exists in `config/categories.js` and is empty on purpose. Skins/artwork refs belong there (light metadata only; image blobs go to IndexedDB, never localStorage).
- **Appearance resets:** a scene reset (`resetTable`) must keep imports and skins. Add a separate "restore default appearance" next to the existing per-category resets in `config/resets.js`.
- **Panel:** add an Asset Playground with `registerSection({ id, build(ctx) })` (`sandbox/DebugPanel.js`); sections can poll with `ctx.onUpdate(fn)`. No placeholder controls until the feature works.
- **Textures:** `core/AssetManager.js` is the texture cache; M6 extends it (ownership, never dispose a texture still in use, latest request wins). Materials must be updatable without recreating bodies (see `Card.setRoughness`, `Table.applyMaterialConfig`).
- **Dice faces:** the face-to-value mapping lives in `objects/diceFaces.js` (`D6_FACES`); never assume material index = value.
- **Public API:** new methods (`setCardFront`, `setDiceFace`, ...) go on `api/Tabletop.js` following its conventions: Promises, refusals resolve false, events via `on()`.
- **Audio:** sounds are added by editing `SOUND_MANIFEST` (AUDIO.md).
- Appearance must stay independent of geometry, animation and physics.

## Future (documented only)
- 6.8 Composite card mode (CanvasTexture: background, illustration, frame, symbol, dynamic value/name, overlays).
- 6.9 Material maps (normal, roughness, metalness, emissive, alpha, foil, animated sprites).
- Per-die skins, per-card fit and face roughness, physics debug view, per-collision dice sounds.
