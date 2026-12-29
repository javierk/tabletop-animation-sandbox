# Tabletop Animation Sandbox

## Goal
An animation laboratory for a digital tabletop card game: seated first-person camera, physical-looking cards and dice, tunable live from a debug panel. No gameplay rules live here.

## Run
```powershell
npm install
npm run dev      # development server
npm run build    # production build into dist/
npm run preview  # serve the production build

npm test                  # Node unit tests (no browser needed)
npm run test:browser      # browser stability checks; needs `npm run dev` running first
```

Browser tests use Microsoft Edge (set `EDGE_PATH` if it is installed elsewhere) and the dev server on `http://localhost:5173/` (or `SANDBOX_URL`).

## Status
Milestones 1 to 7 are done in code. Automated checks pass (44 Node tests, 6 browser checks, build). Motion, feel and artwork still need a human review in a real browser. See docs/FINAL_REPORT.md for what was tested and what was not. The M7 changes are not committed to git yet.

Start here for the project: docs/PROJECT_CONTEXT.md. Motion: docs/ANIMATIONS.md. Look: docs/ART_DIRECTION.md.

### Milestones 1 (Foundation), 2 (Cards), 3 (Deck animations) and 4 (Dice) done
- Vite + Three.js + GSAP + lil-gui + Rapier (physics, used for dice from Milestone 4); Howler (audio, silent until sounds are added)
- Single engine loop (fixed physics step accumulator, GSAP driven from the loop, pause on hidden tab)
- Fixed seated camera (38 deg FOV, 55 deg pitch), optional dev OrbitControls (panel checkbox)
- Warm key light + cool hemisphere + fill, configurable shadows and exposure
- Procedural wooden table (tintable, bump-mapped)
- Debug panel: camera, lighting, table material, performance, restore defaults

### Milestone 2 additions
- 20 procedural placeholder cards (4 families x 5 values), rounded 3D geometry shared by all cards, original dark-fantasy card back
- Deck stack (left side of the table); only the top card is interactable
- Hover (lift, tilt, scale, glow), pick up + inspect (card flies in front of the camera, pointer-driven tilt), flip, return
- Controls: hover = highlight, left click = pick up / return, right click or F = flip, Escape = return, on-screen Flip/Return buttons for touch
- Card state machine (`src/objects/cardStates.js`); animations interrupt each other safely
- Panel: Actions, Card settings, Deck settings, Animation settings

### Milestone 3 additions
- Deck logic: draw, add back, remove, shuffle (Fisher-Yates), reset; empty deck or full slots refuse cleanly
- Animated draw, deal four (staggered), return to deck, discard, return all, flip (several cards, also during a deal)
- Discard pile (left, face-up); four fixed table slots
- Shuffle styles, picked in the panel's "Shuffle style" dropdown:
  - **Tilted cascade** (default): deck tilts towards the camera and packets fall onto a pile
  - **Side pile**: packets carried to a side pile, which is then carried back
  - **Riffle**: deck cut in two, cards interleave as they fall
  - **Combined**: riffle, then side pile, then cascade, one pass each (per-pass dropdowns; "None" skips one)
- All actions can be cancelled: "Finish animations now" completes each card where it was heading; "Reset table" puts everything back to the start
- Panel: Actions, Card, Deck, Discard pile, Draw/deal, Shuffle, Animation, Camera, Lighting, Materials, Performance

### Milestone 4 additions (dice)
- Rapier physics world (WASM, fixed step) with a table slab and invisible walls; dice never touch cards. The far and side walls form a dice area inside what the camera sees (`dice.physics.areaFarZ` = -5.6, `areaHalfWidth` = 6.5), so dice never land off screen
- D6 with a bevelled mesh, ivory body and dark pips; the collider matches the bevel
- Throw: random release point on the player's side, random orientation and spin, impulse toward the far side
- Result is read from the die's top face (local normals compared with world up, never Euler angles). Dice that come to rest leaning on something are reported as "cocked", not re-rolled
- Roll 1, 2 or 5 dice from the panel (a roll with dice already on the table re-throws them); "Clear dice" removes meshes and bodies; "Reset table" also clears dice; "Finish animations now" freezes dice where they lie
- Panel folder "Dice (D6)": roll and clear buttons, readouts (dice on table, last result, physics bodies), die size/mass/friction/restitution, throw force/height/spin, gravity
- Size is applied when you release the slider or press Enter; the other die settings apply on release too
- Not done: physics debug view (collider outlines), table friction/restitution in the panel, D4-D20, predetermined results. The throw feel is judged in a real browser only; headless tests check the mechanics, not the look

### Milestone 5 additions (laboratory and dev tools)
- Settings are split into categories (animation, camera, lighting, physics, geometry, material, audio, appearance [reserved for M6], debug UI) and saved in localStorage (versioned; missing keys fall back to defaults)
- Panel folder "Presets & Resets": built-in presets (Realistic/Snappy/Cinematic animation, Dark Dungeon/Dark Minimalist look), your own saved presets, per-category resets, settings export/import as one JSON file
- Panel built from registered sections (`DebugPanel.registerSection`, modules in `src/sandbox/sections/`): camera (incl. optional parallax), lighting, materials, audio, performance (FPS, frame time, draw calls, triangles, geometry/texture/body counts, pixel ratio)
- Keyboard shortcuts: S shuffle, D draw, 4 deal, Q discard selected card, 1/2/3/5 roll that many dice, F flip, Esc put back, R reset table, X finish animations, Y replay last action, T hide panel, H help, P presets, O animation settings; ignored while typing
- Audio (Howler): silent, no files shipped; see docs/AUDIO.md
- `src/api/Tabletop.js` (`window.__sandbox.tabletop`): public facade (shuffleDeck, drawCard, dealCards, pickCard, releaseCard, flipCard, moveCard, discardCard, returnCardToDeck, rollDice, reset, dispose, events, replayLast). The panel and shortcuts use it
- Roadmap and M6 extension points: docs/ROADMAP.md

## Asset Playground (Milestone 6, step 8)
Click **Assets** (top left) to import PNG/WebP/JPEG files (drop or pick; stored only in this browser) and use them on cards, dice faces and the table, tune fit/filtering/transform, save skins, and reset. **Hide UI** (bottom left) or key **U** hides all panels. It only calls the `window.__sandbox.tabletop` API; appearance never changes geometry, animation or physics.

Docs: docs/ASSETS.md (how to import art), SKINS.md, ART_DIRECTION.md, ARCHITECTURE.md, CONFIGURATION.md, ROADMAP.md, CHANGELOG.md; AGENTS.md for contributors. Static art goes in public/assets/ (see its README).

## Milestone 7 (validation and docs; report: docs/FINAL_REPORT.md)
- `npm test`: 44 Node tests (deck, card states, dice face mapping for all six orientations, config save/load/export/import, presets, resets, skins, pure transforms). All pass.
- `npm run test:browser`: 6 checks (load, 10x reset, texture/geometry leak check, rapid interaction, resize, config changes mid-animation). Needs the dev server running.
- New docs: PROJECT_CONTEXT.md, ANIMATIONS.md, ART_DIRECTION.md.

## Layout
`src/core` engine/renderer/camera/lighting · `src/objects` table · `src/materials` · `src/config` defaults + runtime copy · `src/sandbox` debug panel. Units: 1 world unit = 10 cm, Y = 0 is the tabletop.

## Learned / notes
- This three.js version removed `PCFSoftShadowMap`; `PCFShadowMap` + `shadow.radius` is used.
- Table is 22x15 (not 16x12) so wood fills the view from the camera.
- Every animation goes through `AnimationManager` (one timeline per card). Reset and cancel kill those timelines, and the tests check that no orphan tweens remain.
- Cards are only 0.008 apart when stacked, so a shuffle's final re-sort into the logical order is a small move. It is hard to see, which is the point.
- Headless browser testing runs at about 11 fps, so screenshots are snapshots. Judge motion in a real browser.

## Not done yet
Composite cards and extra material maps (6.8/6.9), physics debug view, per-collision dice sounds. Motion and feel of the M5 and M6 additions have not been judged in a real browser. The M7 final report (in progress) lists what is tested and what still needs a person.
