# Assets: how to import artwork

Appearance (art) is independent of geometry, animation and physics. Changing any picture never changes card/dice/table shape, hit boxes, animations or dice results. With no imports the app shows procedural art.

## Easiest: Asset Playground
Click **Assets** (top left). Drop images on the dashed box (PNG, WebP, JPEG, max 8 MB, max 8192 px). They are stored in the browser (IndexedDB), nothing is uploaded. Then use the Card / Dice / Table tabs. Imported art and settings are saved and restored after a reload.

## Image specs
- **Card front/back:** ratio 63:88. Illustrated 1008x1408 px, pixel art 126x176 px. Alpha shows the card body colour. Keep key art ~5% in from the edges (rounded corners are cut). Fit modes: cover (default), contain, stretch.
- **Deck of 44:** spades and clubs 2-A, hearts and diamonds 2-10. Bulk import by filename `<number>_<suit>_01.png` (11=J, 12=Q, 13=K, 14=A). Ids: `2-spades` ... `J-spades` ... `A-clubs`, `10-hearts`.
- **Back:** one shared back; default procedural unless "All card backs" is used. Fronts import never touches it.
- **Dice faces:** six square images, 512x512 (pixel 64x64), transparent or opaque, symbol inside the central ~70%. Mapped by value (1-6) through `objects/diceFaces.js` (+Y=1, -Y=6, +Z=2, -Z=5, +X=3, -X=4), never by material index. Symbol rotation/scale/offset per face in the Dice tab. A face image applies to every die (no per-die skins).
- **Table:** 2048x2048, seamless, evenly lit (no baked shadows), sRGB. Repeat, scale, rotation, tint, roughness, metalness are adjustable.
- **Filtering:** `illustrated` (smooth, mipmaps) or `pixel` (nearest), separately for cards, dice and table; applies to imported art only.

## From code (console or your own script)
`window.__sandbox.tabletop` (see `api/Tabletop.js`): `importAsset(file)`, `setCardFront(id, src)`, `setCardBack`, `setDeckBack`, `setAllCardBacks`, `setCardFit`, `setCardEdge`, `setDiceFace(value, src)`, `setDiceSkin`, `setDiceSymbol`, `inspectDiceFaces`, `setTableTexture`, `setTableTransform`, `setTableMaterial`, `setFilterPreset(category, preset)`, `restoreDefaultAppearance`, `removeAsset`. A `src` is a URL, a File/Blob, or `asset:<id>` for an imported image. All return Promises; unknown ids and failed loads resolve false.

## Static files
Files in `public/assets/` are served by URL (`/assets/cards/fronts/11_spades_01.png`). Examples in `public/assets/examples/`. Static URLs are saved by URL; imported images are saved by id.

## Asset kinds
Built-in = procedural (always available). Imported = stored in this browser. A missing imported image falls back to procedural art with a console warning.

## Not built
Composite card mode (background/illustration/frame/symbol layers), normal/roughness/foil maps, animated sprites (M6.8/6.9: future).
