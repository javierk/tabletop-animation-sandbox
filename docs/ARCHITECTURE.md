# Architecture

Layers: `core/` (engine, renderer, camera, lighting, AssetManager) - `objects/` (Card, Deck, Dice, Table, appearance classes) - `animations/` (AnimationManager and motion modules) - `physics/` (Rapier world, dice throw) - `interaction/` (input, raycast, selection) - `config/` (defaults, categories, presets, persistence) - `assets/` (store, refs, persistence, skins) - `api/Tabletop.js` (public facade) - `sandbox/` (panels, shortcuts, controller, asset playground) - `audio/` (Howler wrapper).

Motion rules are in [ANIMATIONS.md](ANIMATIONS.md). Art rules are in [ART_DIRECTION.md](ART_DIRECTION.md).

## Tests
- `tests/*.test.mjs` run with `npm test` (Node's built-in runner, no browser). They import pure modules directly, using fakes from `tests/helpers.mjs`.
- `tests/stability.browser.mjs` runs with `npm run test:browser` against the dev server. It drives the page through `window.__sandbox`.
- Not covered by automated tests: animations and physics in real time, AssetStore/AssetManager in the browser, UI, real mouse input.

## Appearance layer (Milestone 6)

- **AssetManager** (`core/AssetManager.js`): texture cache with ref-counts. `loadTexture(source, {slot, colorSpace, filter})` never rejects; latest request per `slot` wins; callers own one ref and `release(key)`. A texture still in use is never disposed. `filterPresets.js` holds the pixel/illustrated settings.
- **Appearance classes** (`CardAppearance`, `DiceAppearance`, `TableAppearance`): own the refs for their category, swap maps on existing materials (no body/geometry rebuild), track `sources` for persistence, and fall back to procedural art.
- **Cards:** per-card front/back materials; edge material cloned lazily per card. **Dice:** shared materials with six per-face materials mapped by value; pips hide per face. **Table:** `Table.overrides` re-applied over config.
- **AssetStore** (`assets/AssetStore.js`): IndexedDB blobs (`asset-<uuid>`), never throws, errors as `{error:{code,message}}`. **sourceRefs / appearancePersistence:** localStorage key `tabletop-sandbox-appearance` holds refs only. **SkinManager:** named snapshots.
- **Facade:** every appearance feature is a `Tabletop` method; the Asset Playground (`sandbox/AssetPlayground.js`, plain DOM) calls only that.
- **Independence rule:** appearance code never touches geometry, GSAP animation, Rapier bodies or dice result reading (`readTopFace` + `diceFaces.js`).
- **Deck:** `objects/pokerDeck.js` (44 cards, pure) feeds `placeholderCards.js`.
