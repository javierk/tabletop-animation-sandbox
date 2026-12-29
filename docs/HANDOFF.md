# Handoff: continue from Milestone 4

Read this first, then `README.md`. Milestones 1 (foundation), 2 (cards) and 3 (deck animations) are done and browser-tested. Next: Milestone 4 (dice).
Workflow rules from the user's `d:\CLAUDE PoCs\CLAUDE.md`: PowerShell syntax, propose a plan and wait for OK on non-trivial work,
ask before token-heavy work, no subagents without asking, no git commits, small focused changes, never overwrite without asking,
summarize changed files at the end, say plainly what failed or was skipped. The user works one milestone at a time.

## Project in one paragraph
Animation laboratory for a digital tabletop card game (NOT the game; no gameplay rules ever). Seated first-person fixed camera
looking at a dark wooden table. Vanilla JS + Vite + Three.js + GSAP + Rapier (installed, unused so far) + lil-gui + Howler (installed, unused).
1 world unit = 10 cm, XZ is the table, Y = 0 is the tabletop, camera on the +Z side. Durations in seconds, angles in degrees in configs.

## What exists (see src/)
- `core/` Engine (single loop: fixed-step accumulator -> `gsap.updateRoot` -> updatables -> render; GSAP's own ticker is removed), Renderer, Camera (dev OrbitControls toggle), Lighting, Scene, AssetManager (texture cache).
- `config/` `*Defaults` objects + `createRuntimeConfig()` in `config/index.js`. Runtime config is a deep copy; `main.js restoreDefaults()` deep-assigns defaults back in place (other modules hold references) then calls `controller.applyAll()`.
- `objects/` Table, Card (root > tilt > body/front/back; `restRotX` -PI/2 face-up, +PI/2 face-down; root rotation order YXZ), CardResources (shared geometry), Deck (layout only), CardSlot, cardStates.js (pure state machine), placeholderCards.js.
- `animations/` AnimationManager (one timeline per owner key, `run()` returns Promise true=finished / false=cancelled, `killAll`, `setSpeed`, `tweenCount`), CardAnimations (hover, pickup, release, flip; `_moveTo`), DeckAnimations (`fly()`: draw/deal/return/discard arc), ShuffleAnimations (runner + style registry, `shuffle(deck, {strategy})`), ShuffleStrategies (cascade, sidePile, riffle, combined; the strategy interface is documented at the top).
- `objects/` also: DiscardPile (face-up pile, left side).
- `interaction/` InputManager, RaycastManager (nearest hit only, must be `card.interactable`), SelectionManager (hover/inspect/flip/return, emits events), InspectionControls (touch buttons).
- `sandbox/` DebugPanel (lil-gui), SandboxController (composition + actions: drawOne, dealCards, shuffleDeck, returnSelectedToDeck, discardSelected, returnAllToDeck, flipAllDealt, cancelAnimations, resetTable). Four fixed slots (`slotCards`, null = empty).
- Deck sits at x=-4.6, z=1.4 (left; the debug panel covers the right edge). Four slots at z=-0.8, spacing 1.35.

## Gotchas learned
- This three.js version removed `PCFSoftShadowMap` (use `PCFShadowMap`). Vite 8, Node 26.
- Interrupt-safe animation pattern: tween from current values to a pose computed from card flags; use `alignAngle` before rotating; set state to ANIMATING first; end state via `tl.call`.
- A card held in the air must not cast shadow (`card.setShadow`), turned off at pickup start, on again at 70% of release. User tested and approved this; do not change it.
- Cards below the deck top are `interactable = false`; `Deck.layout()` sets this.
- User may already run `npm run dev` on port 5173 (Vite lock blocks a second one). Do not kill processes you did not start.
- Browser testing: headless Edge + `puppeteer-core` installed OUTSIDE the project (scratchpad). Launch args `--use-angle=swiftshader --enable-unsafe-swiftshader`, use a separate `--user-data-dir`. Dev hook: `window.__sandbox` (the `?demo=` URL hooks were removed in M3 step 5).
- Flat card art is readable but small at 0.63 wide; user has not decided on a bigger default yet.

## MILESTONE 3: DECK ANIMATIONS (DONE)
Built and browser-tested in five steps: deck logic, animated draw/deal/return/discard, shuffle styles, cancel/reset matrix, panel cleanup.
- Deck logic in `Deck.js` (draw, add, remove, shuffle, isValid, resetAll). Empty deck or full slots refuse without changing state.
- Shuffle: four styles (cascade, sidePile, riffle, combined). The user approved **cascade** as the default and asked for the others; riffle was added at the user's request even though the spec had it as future-only. Combined = riffle, sidePile, cascade, one pass each.
- Blocked while shuffling: draw, deal, return, discard, second shuffle. A deck card that is being inspected is put back before a shuffle.
- Cancel: `cancelAnimations()` ("Finish animations now") completes each card where it was heading; `resetTable()` puts everything back.
- Tests lived in the scratchpad, not the project: `Deck` logic and packet splitting in Node; 11-scenario reset/cancel matrix and real-mouse checks in headless Edge. Still open: no automated test runner in the project (planned for M6), and the motion has not been judged in a real browser.
- Removed: `layoutFour()`, the "Lay out 4 cards" action, and the `?demo=` URL hooks.
- Open question: "Restore default settings" mid-animation was not tested.

## MILESTONE 4: DICE
Rapier (`@dimforge/rapier3d-compat`, call `init()` first), fixed-step physics from `Engine.addFixedUpdatable`, gravity ~ -98.1 at this scale, static table collider + invisible walls, D6 with bevelled mesh, ivory material, dark pips, collider matching, configurable mass/friction/restitution, throw from the player's side with impulse + random angular velocity, multi-dice collisions, sleeping, stuck-die timeout, result by comparing local face normals with world up (never Euler angles), reroll, full cleanup of bodies/colliders, cards not affected, architecture ready for D4-D20 but only D6 now. No predetermined results. Files: `physics/PhysicsWorld.js`, `physics/DicePhysics.js`, `objects/Dice.js`, `materials/DiceMaterial.js`, `animations/DiceAnimations.js`. Panel: roll 1/2/5 D6, clear dice, size, throw force/height, angular velocity, friction, restitution, gravity, physics debug view, active bodies count.

## MILESTONE 5: ANIMATION LABORATORY
Complete panel (camera parallax, lighting, materials, performance incl. shadow resolution/pixel ratio/draw calls/triangles/bodies, presets: save/load/restore/export/import JSON with validation + localStorage), keyboard shortcuts (S shuffle, D draw, 4 deal, F flip, R roll one, T roll two, X reset, Escape cancel, H hide panel, P stats, O dev camera; ignore while typing; small collapsible help), visual presets (Dark Dungeon, Dark Minimalist) and animation presets (Realistic, Snappy, Cinematic) that change real config values live, AudioManager (Howler, silent/no files, no errors on missing assets, master volume, mute, variations, pitch variation, init after user gesture, impact-based dice volume prepared, documented how to add sounds), `api/Tabletop.js` public facade (initialize, shuffleDeck, drawCard, dealCards({count,stagger,faceUp}), pickCard, releaseCard, flipCard, moveCard, discardCard, returnCardToDeck, rollDice({type,count}) -> results, reset, dispose, event notifications) that the sandbox panel itself consumes. Replay-last-action. Easing presets.

## MILESTONE 6: VALIDATION AND DOCUMENTATION
Automated tests for non-WebGL logic (deck order/removal/insertion, shuffle integrity, config validation, dice face detection for all 6 orientations, card state transitions; plain `node --test` is enough), build + console check, repeated reset, rapid interaction, resize, config changes, memory leak check after repeated resets. Docs: `AGENTS.md`, `docs/PROJECT_CONTEXT.md, ARCHITECTURE.md, ANIMATIONS.md, ART_DIRECTION.md, CONFIGURATION.md, ROADMAP.md, CHANGELOG.md`, README update. Final report must separate tests run and passed / failed / not runnable / manual tests still needed. Never claim unimplemented features.

## Out of scope always
Any gameplay: combat, health, abilities, rules, progression, multiplayer, backend. Future-only: spread and magical shuffles, card bending, burning/dissolving, foil, D4-D20, predetermined dice results, post-processing, timeline editor.
