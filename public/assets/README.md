# public/assets

Optional artwork served as static files (URLs like `/assets/cards/fronts/11_spades_01.png`).
The app works with none of these: procedural art is the default and the fallback.
(The older empty `public/textures/` folders are unused; use this folder.)

| Folder | Put here | Size guide |
|---|---|---|
| cards/fronts, cards/backs | full card faces | 63:88, 1008x1408 (pixel art 126x176) |
| cards/illustrations, backgrounds, frames, symbols, overlays, materials | parts for the future composite card mode (M6.8, not built) | - |
| dice/faces | `face-1.png` ... `face-6.png`, square | 512x512 (pixel art 64x64) |
| dice/symbols, dice/materials | future use | - |
| table | seamless texture | 2048x2048 |
| fonts | future use | - |
| examples | example JSON (see docs/ASSETS.md) | - |

Static files are referenced by URL. To keep a picture inside the browser (saved with your look, works offline) import it with the Asset Playground instead.
