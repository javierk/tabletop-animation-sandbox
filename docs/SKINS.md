# Skins

A skin is a named, saved look: references and settings only, never image bytes. Stored in localStorage (`tabletop-sandbox-skins`); the images themselves live in IndexedDB.

- **Contents:** per category (cards, dice, table): filter preset, fit, edges, image refs (`asset:<id>` or a URL), dice symbol transforms, table transform/material.
- **Panel:** Assets > General: save current look, apply, duplicate, rename, export, delete, import.
- **API:** `listSkins`, `saveSkin(name, {categories})`, `applySkin(idOrName, {categories})`, `duplicateSkin`, `renameSkin`, `deleteSkin`, `exportSkins`, `importSkins(text)`, `removeUnusedAssets()`.
- **Applying** first puts the chosen categories back to procedural art, then loads the skin. It never resets cards, dice, physics or animations.
- **Same name** overwrites.
- **Export file:** `{ "type": "tabletop-skins", "version": 1, "skins": [{ "name", "data" }] }`. Example: `public/assets/examples/skin.json`. A skin imported on another browser whose `asset:<id>` images are missing shows procedural art for those.
- **Resets:** a scene reset and "Reset all stored settings" keep skins; "Clear ALL imported images" deletes images (skins then fall back to procedural).
- There is no built-in skin.
