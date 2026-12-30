# Milestone 8, Step 8.0: inspection and plan

Status: **plan written 2026-12-29, waiting for the user's OK.** No project code was changed in this step.
Production build checked first: `npm run build` passes (only the known chunk-size warning).

All numbers are world units (1 unit = 10 cm). XZ is the table, the camera sits on the +Z side.

## 1. What the default camera actually sees

Camera: fov 38, pitch 55, distance 11, target (0, -0.5), i.e. camera at about (0, 9.0, 5.8).
On a 16:9 window the visible part of the table is a trapezoid:

| Table z | Visible x (half-width) | Usable right edge with lil-gui open (1920 px / 1400 px wide) |
|---|---|---|
| +3.2 (screen bottom) | +/- 5.4 | 4.0 / 3.5 |
| +1.0 | +/- 6.2 | 4.6 / 4.0 |
| -2.0 | +/- 7.3 | 5.4 / 4.7 |
| -4.0 | +/- 8.0 | 5.9 / 5.2 |
| -6.6 (screen top) | +/- 8.9 | 6.6 / 5.8 |

The Asset Playground (left) is closed by default, so the left side is free. The lil-gui panel covers about 245 px on the right.

**Existing occupants**
- Deck (-4.6, 1.4) and discard pile (-4.6, -0.8): a left column, x -4.9 to -4.3.
- Four card slots at z -0.8, x -2.3 to +2.3.
- Card inspection floats in front of the camera (not on the table), so it does not need table space.
- **Dice area: walls at x +/- 6.5 and far z -5.6, near wall at the table edge.** Dice are released at z 6.3 and roll toward -Z. This covers almost the whole visible table.

**Main finding: with today's dice area there is no free table space** apart from a 1-unit strip at the very top (z -5.6 to -6.6) and thin far-corner triangles. To fit the components without overlapping the dice area, the dice area has to shrink (recommended), or the camera has to pull back.

## 2. Recommended layout (option A: smaller dice area, camera and cards unchanged)

```
 screen top (z -6.6)
 ┌───────────────────────────────────────────────────────────┐
 │        S 1 2 3 4 R 5 6 7 8 R 9 10 11 12 R 13 14 15         │  room track, z -5.3
 │                ┌ - - - dice far wall z -4.4 - - ┐          │
 │  (bowl) [tray] |                                | [relic]  │  life left, relics right
 │                |          dice area             | [board]  │  z about -2 .. -3.7
 │ [discard]      |  [slot][slot][slot][slot]      |          │  z -0.8
 │ [deck]         |                                |          │  z 1.4
 └───────────────────────────────────────────────────────────┘
 player (+Z)        x -3.0                     x +3.0
```

| Element | Zone name | Centre (x, z) | Footprint | Notes |
|---|---|---|---|---|
| Dice area | (physics config) | | x +/- 3.0 (was 6.5), far wall z -4.4 (was -5.6) | Only two config defaults change: `dice.physics.areaHalfWidth`, `areaFarZ`. Dice still roll over the card row, as today. |
| Room track, horizontal-top (default) | `roomTrack` | (0, -5.3) | x -3.2 to +3.2 | 19 positions (start + 18), start on the left. |
| Life tray | `lifeTray` | (-4.6, -2.9) | ~1.35 x 1.6 (5 columns x 6 rows) | Directly above the discard pile, 0.8 gap. |
| Reserve bowl | `reserveBowl` | (-6.2, -2.9) | diameter 1.2 | Beside the tray at the same depth; 0.7 margin to the screen edge. |
| Relic board 3x3 | `relicBoard` | (4.0, -2.6) | ~1.3 x 1.3 | Fits left of lil-gui at both 1920 and 1400 px. |
| Relic entry edge | `relicEntryEdge` | right table edge (x +11) | | Tokens slide in from off-screen right. |

**Scale adjustments suggested** (all still configurable): track plaque **0.28** (spec 0.24) and spacing **0.34** (spec 0.30). The track is the farthest object from the camera, where a 0.24 plaque is only about 27 px wide at 1080p. This keeps the line at about 6.4 units, which still fits. Gems (0.19), tokens (0.30) and the hero (0.30 tall) stay at the spec values. A token is about half a card wide, which reads naturally next to the 0.63 x 0.88 cards.

**Paths stay clear:** deck to slots and slots to discard stay at z -0.8 to 1.4, below the tray (z < -2.1). The hero at z -5.3 is at most about 0.4 units from the top edge of the screen, so it is never clipped, even with parallax.

## 3. Room track: both layouts evaluated

- **horizontal-top (recommended default):** fits as shown, overlaps nothing, behind the dice far wall with a 0.9 gap. Readability is the open question: it is the smallest thing on screen. Check by eye at 8.5.
- **vertical-side:** does **not** fit the default view together with the rest of the layout.
  - Left side (x about -5.7, z +1.6 to -4.1) collides with the life tray and bowl. It would also sit right at the visible edge near the player (half-width 6.0 at z 1.6).
  - Right side sits under the lil-gui panel at 1920 and 1400 px and collides with the relic board.
  - Plan: build it anyway (one code path: `origin + direction * index * spacing`), but make it usable through the 8.6 "Track side" layout preset, which moves life and relics out of the way. Or use it with the panel hidden (T key).

## 4. Existing systems reused per element

| Need | Reused system | Change needed |
|---|---|---|
| State models (`life`, `hero`, `relics`) | Same pattern as `Deck.js`: pure modules, Node-testable | New `src/tabletop/state/*` + `node --test` files |
| Animations + per-element queues | `AnimationManager` (owner keys `life`, `hero`, `relics`; `run()` returns Promise; `killAll`, `tweenCount`) | Small promise queue per element; nothing uses GSAP directly |
| Public API + events | `api/Tabletop.js` facade and its `on()` events | Add `tabletop.life / hero / relics` sub-objects |
| Debug folders | `DebugPanel.registerSection` + `sandbox/sections/` | 4 new section modules |
| Config, presets, resets, persistence | `config/categories.js`, `presets.js`, `resets.js`, `persistence.js` (version 1, missing keys get defaults) | New categories; old saves stay valid by design |
| Imported icons / plaques / .glb | `AssetStore` (IndexedDB), `AssetManager.loadTexture`, `AssetPlayground` | New "Components" tab |
| Sounds | `AudioManager` (`SOUND_MANIFEST`, silent when files are missing) | New entries, silent placeholders |
| Reset / cancel | `SandboxController.resetInteraction / cancelAnimations / resetTable` | Hook the three components in |
| Token and hero hover / inspect | `SelectionManager` + `CardAnimations` (hover, pickup, release) | See risk 3 |
| Bowl and gem physics | `PhysicsWorld` (one Rapier world, fixed step via `Engine.addFixedUpdatable`) | Bowl collider, gem bodies, collision groups |

## 5. Risks

1. **Shrinking the dice area changes dice behaviour you already approved.** The box becomes about 6 x 12 instead of 13 x 13. More dice-to-dice and wall bounces are likely, possibly more "cocked" results with 5-10 dice. I'll re-run `npm run test:browser` and a roll sample after the change. You should judge the feel again.
2. **lil-gui covers the right edge.** The layout targets 1920x1080 with the panel open and still fits at 1400 px wide. Below that, the relic board starts to slide under the panel (hide it with T).
3. **Hover/inspection is card-only today.** `RaycastManager` only tests card bodies (`userData.card`). `SelectionManager` and `CardAnimations` expect a card-shaped object (`id, root, tilt, home, restRotX, faceUp, height, state/setState, setShadow, target, highlight`). Plan: generalise the raycaster to a list of pickable objects, and give tokens and the hero that same small interface, so the real hover/inspect code runs instead of a parallel copy. State changes must stay legal in `cardStates.js`, or the tests flag warnings.
4. **Cards have no name/description display.** The spec asks to "show the relic name and description in the same detail presentation used for cards", but none exists. I'll add a small HTML caption shown during any inspection: relic name + description, hero name. This is a small deviation from the spec.
5. **Glass transmission is expensive.** three.js renders the scene a second time for transmissive materials. That's why the spec has quality levels. FPS can only be measured in your real browser: headless Edge runs at about 11 fps on software rendering.
6. **Physics handover (8.3)** is the riskiest code: GSAP arc to Rapier dynamic body and back to kinematic. It needs CCD, a limited drop speed, and every tween owned by `AnimationManager` so reset kills it. Collision groups: dice vs static only; gems vs bowl/table/gems only. Dice can't reach the bowl anyway, since it's outside the walls.
7. **Optional .glb heroes need DRACO decoder files** copied from `three/examples/jsm/libs/draco` into `public/`. No new npm dependency, but extra static files. Could be skipped if you don't need compressed models.
8. **Texture count.** 9 tokens x 2-3 maps plus the track. Plan: the track uses one shared atlas texture (numbers 1-15, campfire, start mark) on merged static geometry, and token maps are cached per relic id. The texture count from the M7 leak check is the metric.

## 6. Decisions needed from the user

1. Approve **option A** (shrink the dice area to x +/- 3.0, far wall z -4.4)? The alternative is option B: pull the camera back (distance 11 to about 13), keeping the dice area. That makes every card and die look about 15% smaller.
2. **horizontal-top as default**, with vertical-side reachable via the "Track side" preset / hidden panel: OK?
3. Track plaque 0.28 / spacing 0.34 instead of 0.24 / 0.30: OK?
4. New inspection caption for name/description (risk 4): OK?
5. Performance target: is **60 fps in your browser at 1920x1080** the target? No target is written in the project docs that I read.
6. Duplicate relics on the board: allow or reject by default?

### Answers (user, 2026-12-29)
1. Option A: shrink the dice area. Also reduce the die size from 0.7 to **0.4** (the user likes 0.4 as the size). Both are config defaults (`dice.die.size`, `dice.physics.areaHalfWidth`, `areaFarZ`). Smaller dice may let the dice area shrink further; re-check at the time of the change.
2. Track: **horizontal-top** default.
3. Track plaques: **keep the spec size** (0.24 / spacing 0.30), not the larger suggestion. Readability from the seated camera still has to be checked at 8.5.
4. **No caption** for relic/hero names for now. Inspection shows the object only (the spec's name/description display is postponed).
5. Performance target: **30 fps minimum, 60 fps if it is easy to achieve.**
6. **No duplicate relics** (`allowDuplicates: false` by default).

## Step 8.1b (added by the user 2026-12-29): activeWeapon zone
Deviation from MILESTONE_8.md. **Done 2026-12-29 (not committed)**: `npm test` 67/67, `test:browser` 8/8. `activeWeapon.clear()` discards by default, `{ to: 'deck' }` returns it to the deck. Add weapon also works on the deck top card. Relic board and entry edge moved to z -3.0. State: `src/tabletop/state/activeWeapon.js`; controller: `setActiveWeapon` / `clearActiveWeapon`.
- New zone `activeWeapon`, holds ONE card, face up. Default position right of the four card slots (about x +3.7, z -0.8, outside the shrunk dice area); configurable in the debug panel. The relic board moves to about z -3.0 to avoid overlap.
- The inspection button **"Flip" is replaced by "Add weapon"** (user request; Return stays). The `F` shortcut and right-click flip are NOT touched, so keyboard/mouse users can still flip; touch users lose flip while inspecting.
- Add weapon: closes the inspection, the card flies to the zone. If a weapon is already there it is discarded first (face-up pile), then the new one takes its place. The button is hidden when the inspected card is already the active weapon.
- The weapon can be hovered and inspected like any card; Return and Discard clear the zone. "Reset table" returns it to the deck.
- API: `tabletop.activeWeapon.set(cardId)`, `.clear()`, `.get()`, event `activeWeapon:changed`. The button uses the same API.
- Tests: Node tests for the one-card rule and replace-and-discard logic.
- Cost: low to medium, Sonnet.

## Step 8.1 status (done 2026-12-29, not committed)
Implemented: dice defaults (size 0.4, area x +/-3.0, far wall z -4.4), zone config + outlines (`src/tabletop/zones.js`, `ZoneOutlines.js`), pure state models (`src/tabletop/state/`), per-element queue (`queue.js`), `TabletopComponents.js` (events, resets) exposed as `tabletop.life / hero / relics`, seeded variation utility (`variation.js`), four debug folders (`sandbox/sections/tabletopSections.js`), new config categories `layout` and `components`, scene reset hook (`controller.resetHooks`).
Checks: `npm test` 64/64, `npm run build` ok, `npm run test:browser` 7/7.
Not done / notes:
- Animations are a no-op hook (`animate`), so promises resolve immediately until 8.2+.
- Zone outlines have colours but no text labels.
- Dice feel with the smaller area and 0.4 dice has not been judged by eye yet.
- `layout` / `components` are saved and reset like other categories but are not in the user-preset list (`PRESET_CATEGORIES`).
- "Finish animations now" (X) does not touch the components yet.

## Step 8.1c (added by the user 2026-12-29): SlayedMonsters zone
Done 2026-12-29 (not committed): `npm test` 72/72, `test:browser` 9/9.
- Zone `slayedMonsters` (default x 5.0, z 2.7, 1.95 x 0.95, about 3 card widths; movable in the panel like `activeWeapon`). Pile of up to 9 face-up cards, each on top of the previous and shifted right (offset derived from the zone width). 10th card is refused. Only the top card can be hovered/inspected.
- New inspection button "Slay" (hidden for cards already in the pile or when it is full). State: `src/tabletop/state/slayedMonsters.js`; controller `slayCard` / `removeTopSlayed`.
- API: `tabletop.slayedMonsters.add(cardId)`, `.removeTop({ to })`, `.get()`, `.count`; event `slayedMonsters:changed`.
- Also fixed: editing a zone in the panel now re-seats cards already in a zone (`controller.relayout()`).
- Open: the default position is bottom-right as requested, so part of the pile can sit under the debug panel (lil-gui) at narrower windows; move it in the panel or hide the panel with T.

## Step 8.1d (added by the user 2026-12-29): slayed hover + weapon discard rule
Done 2026-12-29: `npm test` 72/72. Not checked by eye in the browser yet.
- Every card in the SlayedMonsters pile can now be hovered/inspected (before: only the top card). Lower cards are reached through their visible strip.
- Rule (fixed 2026-12-30, first version missed the "replace weapon" case): whenever a weapon card LEAVES the ActiveWeapon zone (replaced by another card, Q, `clearActiveWeapon()` to discard or deck, or moved into the slayed pile), all slayed monsters at that moment go to the discard pile, top card first, staggered. Code: `_detach` + `_discardAllSlayed` in `SandboxController.js`; `setActiveWeapon` calls the rule by hand because it swaps the weapon before discarding the old one. They land under the weapon card on the discard pile.
- Not covered by an automated test (controller needs three.js).

## Step 8.2: Life gems, appearance (done 2026-12-30, not committed)
`npm test` 78/78 (new `tests/gems.test.mjs`), `npm run build` OK. Look checked in headless screenshots only (low fps, software GL); the user judges it in a real browser.
- New: `config/gemConfig.js` (category `gems`: geometry, variation, material incl. quality), `tabletop/gemModel.js` (pure: dome profile, 6 colour presets, quality specs, per-gem variation), `objects/GemSet.js` (ONE LatheGeometry + ONE MeshPhysicalMaterial + ONE InstancedMesh, capacity 30; `setPlacements`, `showGrid`, `applyGeometry/Material/Config`, `setColorPreset`, `clear`, `dispose`). Exposed as `window.__sandbox.gems`; `main.js` re-applies it in `applyAllConfig` and a scene reset hides the preview.
- Panel: folder "Gem Appearance" (preview 1-30 gems in the lifeTray zone, quality, colour preset, shape, variation, glass, reset).
- Glass reflections use a RoomEnvironment map on the gem material only (the scene environment is untouched, cards and table look as before).
- Quality: high = real transmission (+ inner glow), medium = transparent + stronger glow, low = opaque glossy. Measured in headless Edge with 30 gems: draw calls about 312 (high) vs 179 (medium/low), triangles 99k vs 81k. FPS NOT measured (software rendering).
- Finding: pure transmission over the dark wood looked grey/black, so an "Inner glow" (emissive in the depth colour, default 0.6) and a longer depth distance (0.3) were added.
- Not done (later steps): gems are only a debug preview (tray/bowl in 8.3), "Gem Style" preset category (8.6, colour presets exist as a dropdown), `gems` is not in the user-preset list.

## Step 8.3 REDESIGN (user, 2026-12-30): loose physics gems in a wooden ashtray
Deviation from MILESTONE_8.md 8.3: no tray with slots, no separate reserve bowl, no "loose on table" mode. User decisions: keep the 8.2 gem look for now (later: the user's own image on the gem); removal = lift and fade; reset = gems drop in visibly; counter = plain text for now (carving the number into the ashtray or table is an idea for later).
- **Ashtray** (`objects/Ashtray.js`, pure shape `tabletop/ashtrayModel.js`): lathe mesh with the table's procedural wood (own material instance), fixed Rapier body with a trimesh collider made from the same geometry. Sits at the centre of the `lifeTray` zone; moving the zone or editing its shape rebuilds it and drops the gems in again. The `reserveBowl` zone is now unused (left in the config).
- **Gems** (`objects/LifeGems.js`): one dynamic Rapier body per gem (convex hull of the gem profile, CCD on, size variation +-5% from 8.2), drawn through `GemSet` (one InstancedMesh, poses copied every frame). `drop(n)` releases gems one after another above the ashtray; `take(n)` lifts the top-most gem and fades it (GSAP via `AnimationManager`, owner keys `lifeGems:*`; a fading gem uses a temporary material clone, freed afterwards); pending drops are cancelled first. `reset(n)` = clear + drop. A gem that comes to rest outside the ashtray is dropped in again (`escapes` counter). Plugged in through `TabletopComponents.setAnimator`, so `tabletop.life.damage/heal/set/setMax` and their Promises/events now play the animation.
- **Counter** (`tabletop/LifeCounterLabel.js`): HTML text "current / max" under the ashtray, updated on `life:changed`. Fix: `resetLife` now also emits when only max changed.
- Panel folder "Gems & Ashtray" (the 8.2 preview grid was removed): ashtray shape/colour, drop & remove timing, gem physics, show counter, plus the 8.2 gem look controls.
- Checks: `npm test` 82/82 (new `tests/lifeGems.test.mjs`: ashtray profile, 30 gems all inside, 300 drops with 0 tunnelling, pending-cancel, reset frees bodies). Headless Edge (scratchpad `ash.mjs`): start 10/10, damage 3, setMax 20 + heal 13, reset mid-damage, finish-animations mid-take: counts, bodies, label and scene children all consistent, 0 console problems. Feel and look NOT judged by the user.
- Not done: collision groups (gems and dice cannot reach each other: the ashtray is outside the dice walls); per-gem custom image (future); carved counter (future).
- `npm run test:browser`: 8/9. Check 5 (config changes mid-animation) fails intermittently: the deck **shuffle** animation is still running after the 45 s wait. It also failed once after 8.2 (before the ashtray existed) and passed in another run, so it is not caused by the gems directly; suspected cause: very slow software-rendered frames (the glass gems add a second render pass) and NOT investigated yet. Test script changes: the resize check now waits for the camera aspect (up to 3 s) instead of a fixed 400 ms; "animations did not finish" now names the stuck animation; check 9 expects every slayed card to be interactable (8.1d rule).

## Experiment (branch `experiment/gem-styles`, 2026-12-30): square-cut gems and a metal ashtray
User request: alternatives to the current gems and ashtray, from two reference photos (a red square-cut gem; a stamped steel ashtray with taller walls). Both live next to the originals behind panel switches (folder "Gems & Ashtray"); defaults are unchanged (cabochon + wood).
- `config.gems.geometry.shape`: 'cabochon' | 'cube'. Square cut = convex hull of a cube with bevelled edges/corners and a sloped band around the top (`cubeGemPoints` in `gemModel.js`; `ConvexGeometry`, flat facets). Collider = the same hull. Settings: size 0.17, edge/corner cut, top crown slope. Same glass material, colours and quality levels.
- `config.gems.ashtray.style`: 'wood' | 'metal'. Metal (`config.gems.ashtray.metal`): diameter 1.25, height 0.36 (1.5x), thin wall, rolled lip, stacking ring, pressed floor ring, 3 V notches in the rim (`metalAshtrayProfile`, `notchCut`, `applyNotches` in `ashtrayModel.js`); the trimesh collider includes the notches. Brushed-steel material (metalness 1, roughness 0.32) reflecting the gems' environment map. Wood values stay at the top level of `config.gems.ashtray` so older saves load.
- Checks: `npm test` 85/85 (new: cube points, metal profile + notches, 150 square gems into the metal ashtray: all inside, none rescued). Headless screenshots of metal+cube, metal+cabochon, wood+cube, 0 console problems. Look not judged by the user.
- Known: the brushed texture (directional streaks) is not modelled, only the colour/roughness; the "Variation" slider sits in the cabochon folder but affects both shapes; changing the ashtray style re-drops the gems and the counter text can update before they have all landed.

## Step 8.4: Relic tokens on a 3x3 board (done 2026-12-30, not committed)
Done in one pass (user request). `npm test` 90/90 (new `tests/relics.test.mjs`), `npm run build` OK, `npm run test:browser` 8/9 (check 5 fails with the known, pre-existing "shuffle still running" symptom, see 8.3). Scratchpad headless check (15/15): add 9, 10th refused + shake + warning, mouse hover, click to inspect (only "Return" button), F does not flip, Escape returns, API select, discard refused for a token, remove keeps the other slots, finish-now mid-flight, metal mode, no texture/geometry growth over clear/add rounds, compact option, reset table, 0 console problems. Look judged only in software-rendered screenshots.
- **Board** (`objects/RelicBoard.js`): BoxGeometry whose top is pushed down into 9 round hollows (seeded off-grid, wobbly outline, uneven depth), vertex-colour grime in the hollows, the table's procedural wood (own instance). Position/rotation = `relicBoard` zone (its width/depth are ignored: the size comes from slot spacing, token size and margin). Rebuilds itself when any look setting changes (signature check every frame); tokens keep their slots and animations.
- **Tokens** (`objects/RelicToken.js`): low-segment lathe with an irregular bevel, then ovality / uneven thickness / edge chips / surface unevenness from `variation.js`, seeded per relic id. Two material groups: plain sides+back, carved face. Built facing +Z like a card, with the same fields as `Card` (root/tilt/body, state, home, highlight, snapToHome), so **SelectionManager + CardAnimations hover and inspect tokens unchanged**. Small hooks added there: `RaycastManager.getExtraTargets`, `card.inspectScale` (tokens enlarge extra, default 1.8), `card.hoverHalfHeight`, `card.flippable === false`.
- **Materials / icons** (`materials/RelicMaterial.js`, `tabletop/relicIcons.js`): 9 built-in icons drawn with jittered Canvas 2D strokes (spiral, rune, tree, fish, sword, eye, skull, moon, key). A mask -> colour map (wood grime / metal patina in the recess, lighter worn rim and edges), bump map (uneven depth) and roughness map, baked per relic and cached. Old wood (roughness ~0.88) and old metal (metalness 1, presets bronze/brass/iron, reflects the gems' environment map). Material mode: per relic (definition) or all wood / all metal.
- **Definitions** (`tabletop/relicDefinitions.js`): `{ id, name, description, icon, iconAssetId, material, materialOverrides }` for 9 relics. Unknown ids get a wood token with a seeded built-in icon.
- **Actions**: add = arc from `relicEntryEdge` (same sideways offset as the slot), face down -> face up, settle dip + sound hook (`relic-tap` / `relic-clink`, silent until sounds exist). Remove = lift, arc back off the edge turning face down. Others stay put; "Compact after removal" (off) slides them into the lowest free slots (`RelicsState.compact()`). 10th relic: `console.warn` + board shake. Duplicates: existing `allowDuplicates` (off).
- **Selection**: clicking a token opens the card inspection; `relic:selected` follows inspect/release; `relics.select(id)` from the API opens it. Card actions (discard, return to deck, weapon, slay, Q) refuse tokens (`SandboxController._claim`). One inspected item at a time (existing rule).
- **Asset Playground**: new "Relics" tab: pick a relic, use an imported image as its carved icon (black on transparent PNG; wobble filter in the debug panel), choose wood/metal and metal preset, add to board. API: `tabletop.setRelicIcon(id, 'asset:<id>')`, `clearRelicIcon`, `setRelicMaterial`, `getRelicLook`, `restoreRelicLooks`. Saved in localStorage key `tabletop-sandbox.relicLooks` (refs only, images stay in IndexedDB); "Remove unused images" keeps relic icons.
- **Debug panel** "Relic Tokens": relic dropdown, add / remove / select / "add next (10th = full test)" / remove random / clear, compact option, plus folders Token material, Token shape, Board, Token motion.
- **Config**: `config.tabletop.relics` (category `components`): board, token, wood, metal, icon, motion, inspectScale, materialMode, metalPreset, compactAfterRemoval.
- Not done / known: no name/description caption (user decision in section 6); SVG icons not accepted (AssetStore takes PNG/WebP/JPEG only); "Reset all stored settings" does not clear the relic looks key; the board is partly under the lil-gui panel at 1400 px (hide it with T, or move the zone); token sides use planar UVs (grain streaks on the edge); no real sounds; feel/look not judged by the user. `tests/lifeGems.test.mjs` tunnelling test failed once in a full run and passed 3/3 alone (random drops, flaky, not caused by 8.4). Note for headless runs: the Vite watcher once missed an edit to `SandboxController.js` (served stale code); touching the file fixed it.
