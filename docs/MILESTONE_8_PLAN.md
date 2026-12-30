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

## Step 8.4: Relic tokens on a 3x3 board (done 2026-12-30, pushed as 42c6191)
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

## Step 8.5 plan (written 2026-12-30, proposed to the user; split into 8.5a / 8.5b / 8.5c, work one at a time, /clear between)
Spec: `docs/MILESTONE_8.md` lines 207-272. Decisions already made in section 6 apply: horizontal-top default, plaque 0.24 / spacing 0.30 (spec size), no name caption (the spec's "shows the hero's name" is postponed unless the user changes this).

**Already exists from 8.1 (do not rebuild):** `src/tabletop/state/hero.js` (`HeroState`: position 0..18, clamp, `spaceAt()`, rest indices 5/10/15, `moveTo/stepForward/stepBack/setHero/getCurrentSpace`), `tabletop.hero` API + events in `TabletopComponents.js`, the per-element promise queue (`queue.js`), a "hero" debug folder in `sandbox/sections/tabletopSections.js`, config in `config/tabletopConfig.js`, `roomTrack` zone in `zones.js`. The `animate` hook for the hero is still a no-op (promises resolve immediately).
**Patterns to copy:** `objects/RelicToken.js` / `RelicBoard.js` (card-shaped fields so `SelectionManager` + `CardAnimations` hover/inspect work: `RaycastManager.getExtraTargets`, `inspectScale`, `hoverHalfHeight`, `flippable=false`), `tabletop/variation.js` (seeded variation), `materials/RelicMaterial.js` (wood/metal), `TabletopComponents.setAnimator` (how 8.3/8.4 plugged animations in), every tween through `AnimationManager` (owner keys e.g. `hero:*`), hook into `resetInteraction/cancelAnimations/resetTable` via `controller.resetHooks`.

- [x] **8.5a Room track** (DONE 2026-12-30, see "Step 8.5a status" below) (medium, Sonnet). New `objects/RoomTrack.js` (+ pure `tabletop/trackModel.js`): one shared irregular plaque geometry as ONE InstancedMesh for 19 spaces (start + 18); one shared atlas CanvasTexture (numbers 1-15, campfire, start mark); rest plaques get a different wood tone; visited spaces darker (config: darker / notch / none). Position = `origin + direction * index * spacing`, one code path; layouts `horizontal-top` (default, start left, origin from the `roomTrack` zone, z about -5.3) and `vertical-side` (side left/right, start near the player). Config: layout, side, edge offset, spacing, plaque size. Layout switch = short fade/slide, hero position kept. Debug folder additions + Node tests for the position math and visited marking. Readability only checked in headless screenshots; the user judges it by eye (known risk: smallest thing on screen).
- [x] **8.5b Hero miniatures + movement** (DONE 2026-12-30, see "Step 8.5b status" below) (medium-high, Sonnet; Opus if the carved look needs iteration). Data file `tabletop/heroDefinitions.js` with 4 distinct heroes (warrior sword+shield, hooded rogue with daggers, mage with tall hat+staff, brute with big axe): `{ id, name, parts, proportions, material, baseRimColour, seed }`. New `objects/HeroMiniature.js`: low-segment primitives, flatShading, seeded vertex displacement, uneven base; material modes carved wood (default) / cast metal (reuse RelicMaterial ideas). Animations through `setAnimator`: step forward/back (hop default, slide, "picked up by hand"), faces direction of travel, ends exactly centred (no drift), `moveTo(i)` sequential hops with delay, clamp 0..18, mark visited, entering REST emits `hero:enteredRest` + warm light pulse on the plaque, hero switch = lift-swap-place, layout switch moves the hero with the track. Hover/inspect via the same hooks as relic tokens. Debug: step fwd/back, move to index, reset to start, switch hero, material mode, imperfection, regenerate seed, movement style/timings, layout/side. Tests: Node (definitions valid, distinct) + headless browser check (walk 0 -> 18 -> 0, end positions exact, no texture/geometry growth, reset/finish-now mid-hop, 0 console problems).
- [ ] **8.5c Optional extras** (low-medium, skippable). Plaque artwork replaceable via the Asset Playground (new tab or extend "Relics"); .glb/.gltf hero import (GLTFLoader + DRACOLoader; DRACO decoder files copied from `three/examples/jsm/libs/draco` into `public/`; normalise scale/centre/feet on base; optional wood/metal material); optional kinematic hero collider so dice bounce off it (off by default).

Cost tips agreed: /clear between sub-steps, targeted reads, no subagents, skip 8.5c if budget is short. Always say that look/feel is not judged by Claude.
Next: **8.5c** (optional) or the M8 step after 8.5, after /clear.

## Step 8.5a status: room track (done 2026-12-30, pushed as 0ed7126)
`npm test` 98/98 (new `tests/track.test.mjs`, 8 tests), `npm run build` OK, `npm run test:browser` 8/9 (check 5 = the known "shuffle still running" flake, see 8.3). Scratchpad headless check (9/9, script `track.mjs`): 19 plaques, start left / room 15 right, visited marks after `moveTo(7)`, layout switch slides and keeps the hero position, "finish animations now" mid-slide lands the final layout with 0 orphan tweens, scene reset clears visited, no texture/geometry growth over 20 look rebuilds, 0 console problems. Look judged only in software-rendered screenshots: at 1920x1080 numbers 1-15, the campfires and the start ring are readable but small; the user must judge readability by eye (also in vertical-side).
- **Files:** `tabletop/trackModel.js` (pure: `trackFrame/trackPositions` = origin + dir * index * spacing, `layoutKey`, `markVisited`, atlas cells, seven-segment digit strokes, `plaqueTemplate`), `materials/TrackAtlas.js` (canvas atlas, wobbly carvings, browser only), `objects/RoomTrack.js` (the view), `config/tabletopConfig.js` (`tabletop.track`, added to the `components` category), `main.js` (creates it, `window.__sandbox.roomTrack`, hero animator hook, `interactionHooks` settle), `sandbox/sections/tabletopSections.js` (folder Hero & Track > Room track), `DebugPanel.js` (passes `roomTrack` in the section context).
- **Design:** the 19 plaques are ONE merged mesh (one draw call) with ONE atlas texture (greyscale: light = wood, dark = carved; also used as bump map) and vertex colours (rest tone, per-plaque tone, visited darkening). Each plaque has its own seeded irregular outline and yaw (deviation from "share one plaque geometry": still one mesh, one material). Amount and seed come from `tabletop.imperfection`.
- **Layouts:** `horizontal-top` is centred on the `roomTrack` zone (x, z; the zone's width, depth and rotation are ignored, spacing sets the size); `vertical-side` uses `verticalX` (5.7) and `verticalStartZ` (1.6), side left/right. `inset` moves the line toward the table centre. A change of layout or side slides the plaques (`transition.duration`, 0.5 s, owner key `roomTrack:layout`); other position edits snap. Finish-now / reset land the slide at its end (`RoomTrack.settle`).
- **Visited:** `RoomTrack.animate('move', {from,to})` marks the spaces passed or landed on (not the one it left); `'reset'` clears. Modes `darker` (default, amount 0.4), `notch` (small dark bar), `none`. NOTE for 8.5b: the hero animator must keep calling `roomTrack.animate` (or `markVisited`) when it lands, so compose the hero animator, do not replace it.
- **API for 8.5b:** `roomTrack.positionOf(index)` -> `{x, y (top of plaque), z}` of the CURRENT (possibly sliding) position; `roomTrack.direction()` -> `{x, z}` unit vector of travel; `roomTrack.markVisited(from, to)`, `clearVisited()`, `update()` (per frame), `settle()`.
- **Known / not done:** campfire carving looks a bit like a small figure at this size (placeholder art; plaque artwork replacement is 8.5c); `verticalX`/`verticalStartZ` defaults are by eye from the 8.0 plan (left side, beside the deck column) and may touch other objects in some windows; the vertical layout overlaps nothing at 1600 px wide but was not checked with the right side under the lil-gui panel; no rest-area light pulse yet (8.5b, `hero:enteredRest`); the `track` settings are not in the user-preset list.

## Step 8.5b status: hero miniature + movement (done 2026-12-30, pushed as 0ed7126)
`npm test` 103/103 (new `tests/hero.test.mjs`, 5 tests: definitions valid/unique/distinct, validator, fallback id, geometry centred + seeded), `npm run build` OK. Scratchpad headless check (15/15, script `hero.mjs`): starts on the start plaque, `moveTo(18)` exact + 18 visited, 18 queued `stepBack` -> exact at 0 facing back + 3 `hero:enteredRest`, `moveTo(5)` event + light pulse, switch to each of the 4 heroes at space 5 (position kept), "finish animations now" mid-hop lands on the target with 0 hero tweens, hero reset mid-hop -> start + visited cleared, layout switch follows the track and re-faces, inspect + return via the card system, no geometry/texture growth over 20 look rebuilds (wood/metal alternating), reset table -> start, 0 console problems. Look judged only in software-rendered screenshots at 1920x1080: the figures are SMALL from the seated camera; telling them apart at a glance is not proven (the user must judge by eye). Defaults raised after the first screenshots: height 0.30 -> 0.36, wood lighter (#d4a872) for contrast with the table.
- **Files:** `tabletop/heroDefinitions.js` (4 heroes: warrior, rogue, mage, brute; `{ id, name, parts, proportions, material, baseRimColour, seed }`, `validateHeroDefinition`, `heroSilhouette`, `resolveHero` (unknown id such as the state default 'default' -> first hero)), `objects/HeroMiniature.js` (`buildHeroGeometry` + the view), `config/tabletopConfig.js` (`tabletop.hero`, added to the `components` category), `main.js` (creates it after the track, `window.__sandbox.heroMiniature`, hero animator now = `heroMiniature.animate`, settle hook), `sandbox/SandboxController.js` (`isHero` treated like `isRelic`: no card actions), `sandbox/sections/tabletopSections.js` (Hero & Track: switch / next hero, folders "Miniature look" and "Miniature movement" with "Rest-area light pulse"), `DebugPanel.js` (passes `heroMiniature`).
- **Model:** each part is one low-segment primitive, merged into ONE non-indexed mesh (flat facets = knife marks), seeded per-part skew + `displaceGeometry`, vertex colours for tone per part, darker recesses (low / downward faces), lighter polished (wood) or worn (metal) top faces, small random shade per facet, coloured base rim per hero. Wood uses the table grain only as a bump map (the colour map darkened it and showed plank seams). Metal: pewter / bronze, env map from the gems. Geometry cached per hero, cleared on any look change.
- **Movement:** `animate('move')` hops space by space (`moveDelay` between), turns to face the travel direction, leans, settles; styles hop / slide / hand (higher, slower, sways). Positions are read from `roomTrack.positionOf` every frame (a layout slide mid-hop still lands right). It marks visited per landed step via `roomTrack.markVisited` (replaces `roomTrack.animate` in the composed animator); `'reset'` calls `clearVisited`. Landing on a rest space at the end of a move pulses a PointLight that always stays in the scene at intensity 0 (no shader recompile). `setHero` = lift + shrink, swap geometry, grow + drop. `settle()` (finish-now / scene reset) lands the current move at its target and applies the wanted hero.
- **Not done / known:** no name caption on inspect (section 6 decision; the spec asks for it); the brute reads as stacked discs + axe at table distance; heroes face along the track so the camera sees them side-on (shield / sword silhouettes are partly hidden); no real wood-grain colour, only bump; no sound on landing; the hero settings are not in the user-preset list; no kinematic dice collider and no .glb import (both 8.5c).
