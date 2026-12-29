# Art direction

Written for: artists and designers making or choosing artwork for the sandbox. This describes the look the app ships with and the rules any new art must follow. It is not a creative brief from the game team; that should replace or extend this file when it exists.

## Current look (procedural defaults)
The app runs on procedural art when nothing is imported. The default look is a **dark, low-key tabletop**:
- **Table:** dark wood, procedurally drawn (1024 px canvas) with a bump map. Tintable and tileable. Lit by a warm key light, a cool hemisphere light and a fill light, with soft shadows.
- **Cards:** rounded corners, a dark-fantasy card back, and fronts drawn procedurally (suit glyph and rank) for all 44 cards. The fronts are readable but small at the default size. Bigger default art has not been decided.
- **Dice:** ivory body with dark pips, bevelled edges. The collider matches the bevel.
- **Looks:** two built-in visual presets, **Dark Dungeon** and **Dark Minimalist**. They change lighting and table material only.

## Rules for any artwork
- **Art never changes shape, physics or motion.** Swapping a picture must not change card or die geometry, hit boxes, animations or dice results. This is a hard rule (see [AGENTS.md](../AGENTS.md)).
- **Keep key content away from the edges.** Card corners are rounded and cut off. Keep text and key art about 5% in from each edge.
- **Dice symbols sit inside the central ~70%** of each face, because the bevel takes the edges.
- **Dice faces are mapped by value, not by material slot.** Opposite faces sum to 7. Check the mapping in `objects/diceFaces.js` before naming files.
- **Table art should be evenly lit with no baked shadows.** The scene adds its own light and shadow on top.
- **Colour space:** sRGB for colour images.
- **Images:** PNG preferred for alpha; WebP and JPEG accepted. Keep files under a few megabytes.

## Sizes
| Asset | Size | Notes |
|---|---|---|
| Card front or back | 63:88 ratio; 1008x1408 illustrated, 126x176 pixel art | Same size for all fronts and backs |
| Dice face | 512x512 illustrated, 64x64 pixel art | Square, one per value 1-6 |
| Table | 2048x2048 | Seamless if possible; the table is 22 x 15 units |

Filtering: `illustrated` (smooth, mipmaps, anisotropic) or `pixel` (sharp, no mipmaps). Set separately for cards, dice and table. Filters apply to imported art only, not to procedural art.

## Style notes (from the current look)
- Keep the palette dark and warm, with the light coming from above and in front. Cards and dice should stay readable against the wood.
- Pixel art and illustrated art can both be used, but avoid mixing them on the same surface.
- Do not bake lighting, drop shadows or reflections into card or dice art. The scene does this.
- Card backs are shown the right way round (the app computes the back's UVs so the art is not mirrored). Check this on import anyway.

## How to test a piece of art
1. Open the **Assets** panel and import the file.
2. Apply it to one card or one die face first, then to the whole deck or set.
3. Check in a real browser: the face reads correctly, is not mirrored, sits inside the bevel, and the dice result still matches the face you see.
4. Use the dice face inspector (Assets > Dice > inspector) to confirm which face is which value.

## What is not covered
- Composite cards (layers for background, frame, symbol, live value and name): future work (6.8).
- Normal, roughness, metalness, emissive, foil and holographic maps: future work (6.9). Only a single colour map and per-object roughness/metalness numbers are supported today.
- Animated sprites.
- No judgement of the look has been recorded yet. The procedural art and any imported art still need a human review by eye.

See [ASSETS.md](ASSETS.md) for how to import art and [SKINS.md](SKINS.md) for saving a look.
