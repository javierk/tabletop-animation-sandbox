# Architecture (appearance layer, Milestone 6)

Layers: `core/` (engine, AssetManager) - `objects/` (Card, Dice, Table, appearance classes) - `assets/` (store, refs, persistence, skins) - `api/Tabletop.js` (public facade) - `sandbox/` (panels, controller).

- **AssetManager** (`core/AssetManager.js`): texture cache with ref-counts. `loadTexture(source, {slot, colorSpace, filter})` never rejects; latest request per `slot` wins; callers own one ref and `release(key)`. A texture still in use is never disposed. `filterPresets.js` holds the pixel/illustrated settings.
- **Appearance classes** (`CardAppearance`, `DiceAppearance`, `TableAppearance`): own the refs for their category, swap maps on existing materials (no body/geometry rebuild), track `sources` for persistence, and fall back to procedural art.
- **Cards:** per-card front/back materials; edge material cloned lazily per card. **Dice:** shared materials with six per-face materials mapped by value; pips hide per face. **Table:** `Table.overrides` re-applied over config.
- **AssetStore** (`assets/AssetStore.js`): IndexedDB blobs (`asset-<uuid>`), never throws, errors as `{error:{code,message}}`. **sourceRefs / appearancePersistence:** localStorage key `tabletop-sandbox-appearance` holds refs only. **SkinManager:** named snapshots.
- **Facade:** every appearance feature is a `Tabletop` method; the Asset Playground (`sandbox/AssetPlayground.js`, plain DOM) calls only that.
- **Independence rule:** appearance code never touches geometry, GSAP animation, Rapier bodies or dice result reading (`readTopFace` + `diceFaces.js`).
- **Deck:** `objects/pokerDeck.js` (44 cards, pure) feeds `placeholderCards.js`.
