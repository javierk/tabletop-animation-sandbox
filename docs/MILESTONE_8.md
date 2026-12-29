# Milestone 8: Tabletop components

Status: **planned, not started.** Life gems, hand-carved hero miniature with room track, hand-carved relic tokens.

**Prerequisite:** only start this milestone once Milestone 7 (validation, documentation, stabilization) is complete and the production build passes. If Milestone 7 is not finished, stop and report it. (M7 is done in code and its manual review was completed by the user on 2026-12-29; see [ROADMAP.md](ROADMAP.md).)

Implement this milestone ONE STEP AT A TIME (8.0 to 8.8). At the end of each step: run the build, check the acceptance criteria, update the docs and report what changed. Do not start the next step until the current one is validated.

Use ONLY the existing stack: Vite, vanilla JavaScript, Three.js, GSAP, Rapier.js, lil-gui, Howler.js. You may use modules bundled in `three/examples/jsm` (GLTFLoader, DRACOLoader, RoomEnvironment, RoundedBoxGeometry, BufferGeometryUtils). Do not add any other runtime dependency without asking first. No React or Vue.

Keep the existing architecture: game logic and state stay separate from presentation and animation. Every new element must be controllable through a small public API so it can later be driven by the real roguelite game.

Preserve all functionality from Milestones 1-7.

---

## Visual direction

**General.** Everything must look like physical, slightly worn tabletop components sitting on the existing table, not like UI elements. Relic tokens, track plaques and the hero miniature must look HANDMADE: carved by hand, imperfect, a little irregular. Avoid perfect circles, perfect symmetry, perfectly clean lines and uniform surfaces on those elements.

**Life gems.** Translucent red glass cabochons. Round, flat bottom, smoothly domed top, roughly 2:1 diameter-to-height ratio. Strong glossy highlights, light passes through, deep red where the glass is thick, slight variation in size and shape between gems.

**Relic tokens.** Old hand-carved tokens, in two material families:
- OLD WOOD: dark, aged wood with visible grain, worn and slightly chipped edges, darker grime in carved recesses, lighter worn high points.
- OLD METAL: bronze, brass or iron coin-like discs with patina/tarnish, dark recesses, polished worn high points and edges.

Shape: roughly round but NOT perfect (slight ovality, uneven thickness, irregular bevel, occasional small chip). The symbol is CARVED (recessed, uneven depth, slightly wobbly hand-cut lines), not printed or laser-burnt. Each token has its own small variations.

**Hero miniature.** A small, simple, hand-carved figure of WOOD or METAL (pewter/bronze). Low detail, chunky shapes, visible facets or tool marks, slight asymmetry and imperfections, as if whittled or cast by an amateur. Despite the low detail, each hero must be clearly recognisable by its SILHOUETTE: its weapon or prop, headwear (hood, helmet, hat), body shape and cloak. It stands on a simple round, slightly uneven base.

**Room track.** Very simple. One straight line of small, flat, hand-carved wooden plaques sitting directly on the table. No curves, no board, no decoration around it.

---

## Scale (existing convention: 1 world unit = 10 cm)

Suggested starting values (all configurable):

| Element | Values |
|---|---|
| Gem | diameter 0.18-0.20, height ~0.08 |
| Relic token | diameter ~0.30, thickness 0.03-0.04 |
| Relic board | 3x3 slots, slot spacing ~0.36 |
| Miniature | total height ~0.30 (small), base diameter ~0.22, base thickness 0.03 |
| Life tray | holds up to 30 gems in a 5-column grid |
| Reserve bowl | diameter ~1.2, shallow |
| Room track | 18 spaces + start marker in ONE straight line, space size ~0.24, spacing ~0.30 (total length ~5.7 units). If it does not fit the chosen table edge, reduce spacing evenly (minimum ~0.26). Never bend or wrap the track. |

Check these values against the real card and dice sizes and the table bounds. Adjust proportions so the components read naturally next to the cards.

---

## Step 8.0: Inspect and plan (no code changes)

Inspect: scene layout, table bounds, card zones, dice throwing area, physics world and collision groups, raycasting/hover/selection system, card inspection system, animation queue/timeline management, debug panel registration system, configuration categories, preset system, persistence (versioned localStorage), Asset Playground and IndexedDB asset storage from Milestone 6, audio system, reset operations.

Produce a short plan document covering:
- Proposed table layout: positions of the life tray, reserve bowl, the 3x3 relic board and the room track, without overlapping card zones or the dice throwing area.
- Room track placement: evaluate both supported layouts (horizontal along the far/top edge of the table, and vertical along the left or right side). Confirm the full 18-space straight line fits for each, without overlapping card zones, the dice area, the life tray/bowl or the relic board. Recommend which one to use as the default (preferred default: horizontal at the top).
- Which existing systems will be reused for each element (especially card hover/selection/inspection for tokens).
- Any risks found (performance, collision conflicts).

Wait for validation of the plan before coding.

---

## Step 8.1: Table components foundation

1. **Table zones.** A lightweight zone system: named regions on the tabletop with position, rotation and size, stored in configuration and editable in the debug panel. Zones: `lifeTray`, `reserveBowl`, `roomTrack`, `relicBoard`, `relicEntryEdge` (the table edge tokens arrive from and leave to). Debug toggle to show zone outlines.

2. **Component state vs visuals.** Each element has:
   - A pure state model:
     - `life: { current, max }`
     - `hero: { heroId, position }` (0 = start marker, 1..18 = track spaces)
     - `relics: { slots: [relicId | null] x9 }`
   - A view/controller that turns state changes into animations.

   State changes are instant; animations play the transition. The state is the source of truth.

3. **Public API** (adapt to existing conventions):
   - `tabletop.life.set(n)` / `damage(n)` / `heal(n)` / `setMax(n)`
   - `tabletop.hero.stepForward()` / `stepBack()` / `moveTo(i)`
   - `tabletop.hero.setHero(heroId)`
   - `tabletop.hero.getCurrentSpace()` returns `{ index, type, roomNumber | restNumber }`
   - `tabletop.relics.add(relicId)` / `remove(relicId)` / `clear()`
   - `tabletop.relics.select(relicId)` / `deselect()`

   Every action returns a Promise that resolves when its animation ends. Actions are queued per element so fast repeated calls never break the visuals. Emit events: `life:changed`, `hero:moved`, `hero:enteredRest`, `relic:added`, `relic:removed`, `relic:selected`.

4. **Integration.**
   - Register debug folders through the existing extensible debug panel: "Life Gems", "Hero & Track", "Relic Tokens", "Tabletop Layout".
   - New versioned config categories with safe defaults.
   - Separate resets: reset life, reset hero position, reset relics, reset component appearance. A normal scene reset restores the starting state but keeps the user's configuration and imported assets.
   - New interactive objects plug into the existing raycasting/hover system without breaking card or dice interaction. Use physics collision groups so gems never collide with cards in unexpected ways.

5. **Handmade variation utility** (shared by tokens, track plaques and hero). A small seeded utility to make geometry and textures look handmade:
   - Seeded random generator (stable variations per object id, so a token looks the same after every reload).
   - Low-frequency vertex displacement for irregular shapes.
   - Slight ovality, uneven thickness and edge chips.
   - Jittered/wobbly path drawing for Canvas 2D carvings.
   - A global "imperfection amount" (0 = clean, 1 = very rough) plus per-element overrides.

   Recompute vertex normals after displacement. Keep triangle counts reasonable.

**Acceptance:** zones visible in debug mode, API stubs callable from the console, the variation utility is deterministic per seed, no regressions.

---

## Step 8.2: Life gems, appearance

1. **Geometry.** A flattened-dome cabochon (e.g. LatheGeometry with a flat bottom and smooth dome profile, slightly rounded edge). Expose diameter, height, dome curvature, edge roundness and segment count. Subtle per-gem variation (scale +-3-5%, small random rotation) with a configurable amount and fixed seed.

2. **Material.** MeshPhysicalMaterial imitating coloured glass: colour, transmission, thickness, IOR (~1.5), very low roughness, clearcoat, attenuationColor and attenuationDistance for depth of colour. Use an environment map (RoomEnvironment through PMREMGenerator, or the existing one).

3. **Quality levels** (transmission is expensive):
   - High: real transmission.
   - Medium: no transmission, transparent glossy material with a fake inner glow.
   - Low: opaque glossy material.

   Selectable in the debug panel. Show the performance impact using the existing stats.

4. **Rendering.** Share one geometry and one material across all gems (InstancedMesh if it suits the physics approach). Never create a geometry or material per gem.

5. **Customization.** Colour presets (red, blue, green, amber, clear, purple) plus a free colour picker. Gem style is its own preset category.

**Acceptance:** 30 gems render and read clearly as glass cabochons; quality levels work; FPS impact documented.

---

## Step 8.3: Life gems, tray, bowl and actions

1. **Containers.**
   - LIFE TRAY: a wooden tray with shallow carved slots in a 5-column grid (rows of 5 make life easy to count). Slot count follows `life.max` (15-30, configurable).
   - RESERVE BOWL: a shallow wooden or ceramic bowl (LatheGeometry) with a static trimesh/convex collider.
   - Simple procedural materials, replaceable later through the Asset Playground.

2. **Arrangement modes** (debug selectable):
   - "Tray + Bowl" (DEFAULT): current life = gems in tray slots; missing life = gems in the bowl.
   - "Loose on table": a small physics pile in the lifeTray zone (for comparison only).

3. **Actions.**
   - DAMAGE(n): one gem at a time with a configurable stagger; gems lift from the highest occupied slots, travel in a GSAP arc to the bowl, then hand over to Rapier physics and settle in the pile.
   - HEAL(n): gems are picked from the top of the bowl pile (kinematic), arc to the next free slot and land with a small settle (tiny bounce/rotation ease).
   - SET(n): animate the difference.
   - SET MAX(n): add or remove tray slots and gems smoothly.
   - Clamp life between 0 and max; out-of-range calls are ignored safely and logged.

4. **Hybrid animation-physics rules.**
   - Tray gems are NOT simulated (exact slot positions).
   - Bowl gems are dynamic bodies that sleep once settled. Switch body types cleanly (dynamic <-> kinematic) on pickup/drop.
   - Gems must never escape or tunnel through the bowl (CCD or limited drop velocity).

5. **Interaction** (debug/test):
   - Click tray = damage 1; click bowl = heal 1 (toggleable test shortcut).
   - Debug buttons: -1, +1, -5, +5, fill, empty, number inputs for life and max.
   - Hover on a container: subtle highlight.

6. **Config:** arc height, travel duration, stagger, landing bounce, slot spacing, tray/bowl size, colours, max gem limits, bowl friction/restitution.

**Acceptance:** life goes 0 <-> 30 repeatedly without lost, stuck or duplicated gems; the visual count always equals the state; rapid queued clicks stay correct; no physics explosions.

---

## Step 8.4: Relic tokens on a 3x3 board

1. **Relic board.**
   - A wooden board (or carved tray) with exactly 9 recessed slots in a 3x3 grid. All 9 tokens are visible at the same time; no token is ever hidden or stacked.
   - Empty slots are visible as carved hollows so free relic space is readable at a glance.
   - Configurable: board position/rotation, slot spacing, board material (aged wood by default), hand-carved irregularity of the board itself.
   - Capacity is fixed at 9. Adding a 10th relic is rejected with a logged warning and a small "board full" feedback (e.g. a slight shake of the board).

2. **Token geometry** (handmade).
   - Base: a low-segment cylinder with an irregular bevel.
   - Apply the handmade variation utility: slight ovality, uneven thickness, a few small edge chips, subtle surface unevenness. Seeded per relic id.
   - Configurable: diameter, thickness, bevel, imperfection amount, chip count/size.

3. **Token materials** (two families, selectable per relic and as a global default).
   - OLD WOOD: MeshStandardMaterial, dark aged wood colour, procedural grain (CanvasTexture), high roughness, darker grime in recesses, lighter worn edges.
   - OLD METAL: MeshStandardMaterial with metalness ~1, medium roughness, bronze/brass/iron colour presets, patina/tarnish colour in recesses, brighter worn high points and rim.
   - Optional plain or simple emblem back face.

4. **Carved icons.**
   - The icon is CARVED: generate from the same source image a colour/grime map (dark recess), a bumpMap/normalMap (recessed lines with uneven depth) and optionally a roughness variation.
   - Ship 9 built-in placeholder icons drawn with Canvas 2D using jittered, wobbly hand-cut paths (e.g. spiral, rune, tree, animal, sword, eye, skull, moon, key) so the system works with no external art.
   - Integrate with the Milestone 6 Asset Playground: the user can import a PNG/SVG icon (black on transparent) per relic. It is automatically converted into carved maps, with an optional "hand-cut wobble" filter. Stored in IndexedDB like other assets.
   - Relic definitions in a data file: `{ id, name, description, iconAssetId, material: 'wood' | 'metal', materialOverrides }`.

5. **Actions** (no pouch; tokens come from the table edge).
   - ADD(relicId): the token enters from the `relicEntryEdge` in a short arc as if placed by an unseen hand, turns face up during the arc and lands in the first free slot with a small settle into the hollow (wood: soft tap; metal: light clink).
   - REMOVE(relicId): the token lifts out of its slot and slides/arcs back off the table edge. The other tokens STAY in their slots (no re-packing by default, so the player's mental map of relic positions stays stable). Option: "compact after removal" (off by default).
   - Adding a duplicate relic: configurable (allow/reject).

6. **Hover and selection** (reuse the card system).
   - Hover: same feel as card hover (slight lift, gentle tilt toward the camera, highlight). Reuse the existing card hover logic and settings where possible rather than writing a parallel system.
   - Select/click: open the token in the existing card inspection mode (it rises, faces the camera and enlarges) and show the relic name and description in the same detail presentation used for cards.
   - Close with the same input used to close a card inspection. Only one item (card or token) can be inspected at a time.
   - Selection emits `relic:selected`.

7. **Physics.** Tokens in slots are static and unaffected by dice by default. No dynamic physics needed for tokens.

8. **Debug:** add random relic, add a specific relic, remove a specific slot, clear all, fill all 9, switch material family, imperfection slider, regenerate seed.

**Acceptance:** 9 tokens visible at once in a 3x3 grid; add/remove works repeatedly with correct icons and positions; hover and inspection behave like cards; tokens look hand-carved and each one is slightly different; imported icons persist after a reload; no interference with cards or dice.

---

## Step 8.5: Hand-carved hero and 18-space room track

### 1. Room track (simple, straight, fixed)

**Shape and placement**
- Exactly 18 spaces plus a START marker, in ONE straight line. No curves, no corners, no wrapping, no decorative board around it.
- Two layouts, selectable in the debug panel and saved in config:
  - `horizontal-top` (DEFAULT): along the far edge of the table, running left to right. Start marker on the left, Room 15 on the right.
  - `vertical-side`: along the left or right table edge (configurable side), running from the near edge (start, close to the player) to the far edge (Room 15).
- Configurable: layout, side (for vertical), offset from the table edge, spacing, space size.
- Switching layout repositions the track and the hero smoothly (short fade or slide). The hero keeps its current position on the track.
- All positions are computed from: `origin + direction * index * spacing`. One code path for both layouts, only the origin and direction change.

**Sequence** (fixed, length locked to 18)

| Space | Name | Space | Name | Space | Name |
|---|---|---|---|---|---|
| 1 | Room 1 | 7 | Room 6 | 13 | Room 11 |
| 2 | Room 2 | 8 | Room 7 | 14 | Room 12 |
| 3 | Room 3 | 9 | Room 8 | 15 | REST 3 |
| 4 | Room 4 | 10 | REST 2 | 16 | Room 13 |
| 5 | REST 1 | 11 | Room 9 | 17 | Room 14 |
| 6 | Room 5 | 12 | Room 10 | 18 | Room 15 |

15 rooms + 3 rest areas after rooms 4, 8 and 12.

**Appearance** (keep it simple)
- Each space is a small, flat, slightly irregular hand-carved wooden plaque or disc sitting directly on the table, all the same shape and size.
- Rooms: a simple carved number (1-15).
- Rest areas: the same plaque with a different simple carved symbol (e.g. a small campfire) and a slightly different wood tone, so they stand out without breaking the line.
- Start marker: a small plain plaque or notch.
- Visited spaces: slightly darker wood (configurable: darker, small notch, or none).
- Keep geometry light: share one plaque geometry and one material; use instancing or merged static geometry.
- Plaque artwork is replaceable through the Asset Playground.
- Readability check: from the default seated camera, all 18 spaces and the hero's position must be readable in both layouts.

### 2. Miniature (procedural, hand-carved look)
- Build each hero procedurally from simple primitives: base, body/robe, head, and identifying parts (weapon, shield, hood, helmet, hat, cloak, backpack, staff...).
- Handmade look: low segment counts, flatShading or faceted normals for knife/tool marks, slight asymmetry, seeded vertex displacement, uneven base. Small and NOT detailed, but recognisable by silhouette.
- Material modes:
  - Carved wood (default): grain texture, warm colour, darker recesses, slightly polished high points.
  - Cast metal: pewter or bronze, dark recesses, worn bright edges.
- Hero definitions in a data file: `{ id, name, parts: [...], proportions, material, baseRimColour, seed }`. Ship 4 clearly distinct placeholder heroes (e.g. a warrior with sword and shield, a hooded rogue with daggers, a mage with a tall hat and staff, a broad brute with a big axe). The user will rename/replace them with the real roguelite heroes.
- Validate distinctness: from the default seated camera, each hero must be identifiable at a glance.
- Optional glTF support: import a .glb/.gltf through the Asset Playground (GLTFLoader + DRACOLoader). Normalise on import (scale to target height, centre on base, feet on base top) and optionally apply the wood/metal material.
- Switching hero: short lift-swap-place animation, works at any track position.

### 3. Actions
- STEP FORWARD / STEP BACK: exactly one space along the track direction (whichever layout is active): lift slightly, small hop arc, tiny tilt in the movement direction, land with a soft settle, and the space gets marked as visited.
- Movement styles in debug: hop (default), slide, "picked up by hand" (higher arc, slower).
- The miniature always faces the direction of travel.
- MOVE TO(i): sequential hops with a configurable delay.
- Clamp to 0 (start) .. 18 (Room 15).
- Entering a REST space: emit `hero:enteredRest` and play a subtle cue (e.g. a soft warm light pulse on the plaque) as a hook for future rest-area gameplay.
- `getCurrentSpace()` returns index, type and room/rest number.

### 4. Interaction
Hover highlight; click inspects the miniature using the existing inspection system (shows the hero's name).

### 5. Physics
No physics for the miniature (fully animated). Optional kinematic collider so dice bounce off it (off by default).

### 6. Debug
Step forward, step back, move to index, reset to start, switch hero, material mode, imperfection amount, regenerate seed, movement style and timings, track layout (horizontal-top / vertical-side) and side.

**Acceptance:** the track is one straight line of 18 spaces with rest areas at positions 5, 10 and 15; both layouts work and can be switched without losing the hero's position; the miniature walks from start to Room 15 and back without drift and always ends exactly centred on its space; the 4 placeholder heroes are clearly distinguishable; switching hero works mid-track.

---

## Step 8.6: Customization and presets

- Every visual parameter from 8.2-8.5 must be editable live in its debug folder and saved through versioned persistence.
- New preset categories, each affecting only itself and combinable with existing animation, lighting, camera and card/dice skin presets:
  - Gem Style: "Ruby glass", "Sapphire glass", "Amber".
  - Token Style: "Old oak", "Dark walnut", "Worn bronze", "Tarnished iron".
  - Miniature Style: "Carved pine", "Dark wood", "Pewter", "Old bronze".
  - Track Style: "Carved plaques", "Burnt wood".
  - Component Layout: "Compact", "Spacious", "Track top", "Track side".
- Extend the Milestone 6 skin system so a full visual skin can include component styles.
- Export/import component configuration as JSON (binary assets referenced by ID, not embedded).

**Acceptance:** presets combine without overwriting each other; settings and imported assets persist after a reload; "reset component appearance" restores defaults without touching anything else.

---

## Step 8.7: Audio, layout and game feel

- Sounds through the existing Howler setup (placeholder files or silent hooks if none exist): glass clink (gem in slot), gems clattering (bowl), wooden tap (wood token or wooden hero landing), metal clink (metal token or metal hero landing), soft wood slide (token entering/leaving). Slight random pitch/volume variation; volume per category.
- No component may block card drawing, card inspection, shuffling or the dice throwing area. Dice must not knock gems out of the tray or tokens out of the board (collision groups; optional "dice can bump components" mode off by default).
- Check readability from the default seated camera and with parallax on: life count, all 9 relic icons, hero identity and hero position must be readable at a glance, in both track layouts.
- Reduced-motion preference: shorter arcs, no bounces.

**Acceptance:** a full test sequence (take damage, heal, add 3 relics, inspect one relic, move the hero into Rest 1, throw dice, draw cards) runs smoothly with no visual conflicts.

---

## Step 8.8: Validation, performance and documentation

- "Demo run" debug button: plays a scripted mini game using only the public API (proves the logic/presentation separation).
- Performance check with 30 gems (each quality level), 9 tokens, the miniature, the 18-space track, the full deck and dice: report FPS, draw calls, triangles, textures. Optimise if below the project target (share materials, merge static track geometry, reuse generated textures).
- Memory leak check: repeatedly switch heroes, regenerate seeds, re-import icons, add/remove relics, switch track layout; textures and geometries must be disposed of correctly.
- Documentation: API reference for `tabletop.life` / `hero` / `relics`, config reference, the track structure and layouts, how to define heroes and relics in data, how to import token icons and optional .glb heroes, integration notes for the main roguelite prototype.
- Update the roadmap: mark Milestone 8 complete only when all acceptance criteria pass.

---

## Global acceptance criteria

- [ ] Life 15-30 gems with take/put actions; count always correct; life tray + reserve bowl by default
- [ ] Simple straight 18-space track (horizontal top by default, vertical side optional): 15 rooms + rest areas after rooms 4, 8 and 12; hero moves step by step in one direction
- [ ] Hero is a small hand-carved wood/metal figure; each hero recognisable by silhouette
- [ ] 9 relic tokens in a 3x3 board, all visible at once, hand-carved old wood or metal, each slightly different
- [ ] Tokens hover and inspect like cards, with name and description
- [ ] No token pouch; tokens enter/leave from the table edge
- [ ] Everything customizable live, through presets and imported assets
- [ ] Public API with Promises/events, logic decoupled
- [ ] No regressions in cards, dice, camera, parallax or tools
- [ ] Production build succeeds, no new console errors

Do not implement unrelated features. Do not start any further milestone.
