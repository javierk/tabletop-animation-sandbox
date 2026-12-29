# Final report: Milestone 7 (validation, documentation, stabilization)

Written for: the project owner and anyone deciding what to check by hand next. Date of the test runs: 2026-12-29.

## Summary
The sandbox (Milestones 1 to 6) builds, passes its automated checks and has a full docs set. Automated tests cover logic and mechanics. **They do not cover how anything looks or feels.** Motion, dice feel and artwork still need a person in a real browser (list below).

## 1. Tests run and passed
Run in this session, results as printed:

| Check | Command | Result |
|---|---|---|
| Node unit tests | `npm test` | **44 of 44 passed**, 0 failed, 0 skipped |
| Production build | `npm run build` | **Built OK** (325 ms). One Vite warning: the main chunk is about 5.2 MB (1.9 MB gzip) because Rapier embeds its WASM. Accepted for a PoC |
| Browser stability (headless Edge, against the dev server on :5173) | `npm run test:browser` | **6 of 6 passed** |

What the 44 Node tests cover: deck order, draw, add, remove, shuffle integrity and validity; card state transitions; dice face reading for all six orientations plus the face table and geometry-group mapping; config categories, save/load tolerance, export/import validation, presets and resets; poker-deck ids and filename parsing, source refs, shuffle packet splitting, fit/symbol/table transforms, and skin save/duplicate/rename/delete/export/import.

What the 6 browser checks cover: page load (44 cards, 50 textures, 1 physics body); 10 repeated resets (deck valid, no orphan tweens, physics back to baseline); leak check (textures, geometries and scene children identical between round 1 and round 10: 50 / 6 / 49); a rapid-interaction burst; resize to 4 sizes including mid-shuffle; presets, looks and per-category resets during animation. Any console error or warning fails a check.

## 2. Tests failed
None in this run.

## 3. Checks run earlier, not re-run today
These passed when they were written (earlier sessions) but their scripts live in a scratchpad outside the project, so they cannot be re-run from the repo. Treat them as history, not current proof:
- Milestone 6 regression run (16 items): art keeps card ids, transforms and geometry; shuffle, draw, deal, flip, pick and release with custom art; dice rolls valid with all six values seen; table art leaves physics unchanged; rapid texture swaps (last wins); no texture growth over 30 swaps; bad ids, missing assets and bad URLs handled; example skin imports and applies; art restored after reload; scene reset keeps imports and skins.
- Per-step browser checks for dice, facade API, asset store, skins and the Asset Playground (13 controls).

## 4. Not runnable here
- Real GPU rendering: headless Edge uses software rendering (SwiftShader) at about 11 fps, so timing and frame-rate claims cannot be made.
- Audio: no sound files ship, so playback was never exercised.
- Other browsers (Chrome, Firefox, Safari) and mobile devices: only Edge was used.
- `restoreDefaults()` mid-animation as a direct call: it is not exposed on `window.__sandbox`. It is covered only indirectly through per-category resets.
- Animations, Rapier physics, AssetStore and AssetManager are not in the Node test suite (they need a browser); they are covered only by the browser script and earlier scratchpad checks.

## 5. Manual tests (by a person, in a real browser): COMPLETED by the user, 2026-12-29
The list below is what was reviewed. Results were reported by the user; no per-item notes were recorded.
1. **Motion feel:** hover, pick up, inspect, flip, release; draw, deal four, return, discard; all four shuffle styles. The first shuffle was rewritten after the user disliked it, and later styles have been judged only partly.
2. **Dice feel:** throw force and spin, settle time, camera view of the landing area; dice result equals the visible top face (checked by tests of the maths and in headless frames, not by eye).
3. **Camera parallax** (feel, hover stability, touch). Amounts were tuned by guess.
4. **Artwork:** how imported card, dice and table art looks; no mirrored or rotated faces; the procedural look before versus after importing and restoring.
5. **Real mouse and touch:** hover and inspect with a real pointer, on-screen Flip/Return buttons on a touch device.
6. **Presets and looks:** the Realistic / Snappy / Cinematic animation presets and the Dark Dungeon / Dark Minimalist looks as a person would judge them.
7. **Asset Playground:** layout and usability (it passed 13 scripted control checks, but look and feel were not judged).
8. **Restore default settings** during an animation, by hand.

## 6. What is implemented
- **M1 Foundation:** single engine loop with fixed physics step, fixed seated camera, lighting and shadows, procedural wooden table, debug panel.
- **M2 Cards:** rounded 3D cards, deck stack, hover, pick up, inspect, flip, return, card state machine.
- **M3 Deck animations:** draw, deal, return, discard, flip; four shuffle styles; cancel and reset.
- **M4 Dice:** Rapier physics, D6 with bevelled mesh, throw, rest detection, top-face reading, multi-dice, reroll, cleanup. D6 only.
- **M5 Laboratory:** config categories with saved settings, presets, resets, settings export/import, panel sections, keyboard shortcuts, easing presets, camera parallax, performance counters, audio wrapper (silent), `Tabletop` facade with events and replay-last-action.
- **M6 Artwork:** asset pipeline with ref-counting, card/dice/table art, filtering presets, IndexedDB asset store, saved appearance, skins with export/import, Asset Playground, `public/assets/` folders and examples; 44-card deck.
- **M7:** 44 Node tests, browser stability script, documentation set (this report included).

## 7. Decisions worth knowing
- Appearance refs are saved under their own localStorage key, not the `appearance` config category, because that category cannot hold per-card dynamic keys.
- Reset table and "Reset all stored settings" keep skins and imported images. Only "Clear ALL imported images" deletes them (with a confirmation).
- A skin is global for dice (all dice share materials); no per-die skins.
- Riffle shuffle and the 44-card deck were added at the user's request, beyond the original spec.
- Dice that rest leaning on something are reported as "cocked", not re-rolled.
- The dice area is fixed (not camera-derived), chosen so 100% of tested dice landed on screen.
- ART_DIRECTION.md was written from the current look, not from a creative brief.

## 8. Known limitations
- No built-in skin. No physics debug view. No per-collision dice sounds. `moveCard` supports only `deck` and `discard`.
- Per-card fit and face roughness/metalness are not supported (edge only; fit is global). The "default back for new cards" is stored but nothing creates cards later.
- Table rotation is applied in UV space, so 90 degrees stretches on the non-square top. The same image on a card and the table shares one texture object, so repeat and filter settings can conflict.
- Playground sliders start at fixed defaults and are not read back after a skin is applied; it uses `confirm()` and `prompt()` for confirmations and rename.
- About 1% of dice rolls end cocked and about 0.2% with one die on top of another (measured over 600 throws in M4).
- The production bundle is large (about 5.2 MB) because of embedded Rapier WASM.
- A `console` warning is expected when a stored image is missing and the app falls back to procedural art.

## 9. Future work (documented, not built)
Composite card mode (6.8), extra material maps and animated sprites (6.9), D4 to D20, spread and magical shuffles, card bending, burning and dissolving, foil, post-processing, timeline editor, per-die skins, physics debug view, per-collision dice sounds. Gameplay is out of scope permanently.

## 10. Acceptance status
- Automated checks: **pass** (44/44 Node, 6/6 browser, build OK).
- Documentation set from the M7 spec: **present** (AGENTS, PROJECT_CONTEXT, ARCHITECTURE, ANIMATIONS, ART_DIRECTION, CONFIGURATION, ROADMAP, CHANGELOG, README, plus ASSETS, SKINS, AUDIO, HANDOFF and this report).
- Human acceptance of motion, feel and artwork: **not yet done**, see section 5.
- Git: M7 changes are not committed.
