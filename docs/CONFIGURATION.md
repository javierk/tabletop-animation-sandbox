# Configuration and storage

Runtime config (`config/index.js`) is grouped into categories (`config/categories.js`): animation, camera, lighting, physics, geometry, material, audio, appearance (reserved, empty), debugUI. Presets and resets work per category.

| Storage | Key | Holds |
|---|---|---|
| localStorage | `tabletop-sandbox-config` (v1) | saved settings |
| localStorage | `tabletop-sandbox-presets` | user presets |
| localStorage | `tabletop-sandbox-appearance` (v1) | art refs + appearance settings (no image data) |
| localStorage | `tabletop-sandbox-skins` (v1) | skins |
| IndexedDB | db `tabletop-sandbox-assets`, store `assets` | imported image blobs (8 MB max each) |

**Resets:** Reset table/scene keeps art, imports and skins. Restore default appearance = procedural art (keeps imports, skins, filter/fit settings). Clear ALL imported images (confirm). Reset all stored settings (confirm; keeps imports and skins).
Appearance does not use the `appearance` config category because it holds per-card dynamic keys; it has its own key.
