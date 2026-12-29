# Roadmap

| Milestone | Status |
|---|---|
| M1 Foundation, M2 Cards, M3 Deck animations, M4 Dice | Done |
| M5 Animation laboratory and dev tools | Done in code (see below); motion/feel not yet judged in a real browser |
| M6 Custom artwork, sprites, asset playground | **Planned, not started** (spec in HANDOFF.md) |
| M7 Validation, documentation, stabilization | Planned (automated `node --test` tests, memory-leak checks, full docs set) |

## What M5 delivered
Config categories + saved settings (localStorage) - presets and per-category resets - settings export/import - extensible panel sections - keyboard shortcuts - easing presets - camera parallax - performance counters - audio (silent, no files shipped, see AUDIO.md) - `api/Tabletop.js` facade with events and replay-last-action.
Not built from the original M5 wishlist: physics debug view, per-collision dice sounds, a table-position destination for `moveCard`.

## Extension points for M6 (artwork) - none of M6 is implemented
- **Config category `appearance`** exists in `config/categories.js` and is empty on purpose. Skins/artwork refs belong there (light metadata only; image blobs go to IndexedDB, never localStorage).
- **Appearance resets:** a scene reset (`resetTable`) must keep imports and skins. Add a separate "restore default appearance" next to the existing per-category resets in `config/resets.js`.
- **Panel:** add an Asset Playground with `registerSection({ id, build(ctx) })` (`sandbox/DebugPanel.js`); sections can poll with `ctx.onUpdate(fn)`. No placeholder controls until the feature works.
- **Textures:** `core/AssetManager.js` is the texture cache; M6 extends it (ownership, never dispose a texture still in use, latest request wins). Materials must be updatable without recreating bodies (see `Card.setRoughness`, `Table.applyMaterialConfig`).
- **Dice faces:** the face-to-value mapping lives in `objects/diceFaces.js` (`D6_FACES`); never assume material index = value.
- **Public API:** new methods (`setCardFront`, `setDiceFace`, ...) go on `api/Tabletop.js` following its conventions: Promises, refusals resolve false, events via `on()`.
- **Audio:** sounds are added by editing `SOUND_MANIFEST` (AUDIO.md).
- Appearance must stay independent of geometry, animation and physics.
