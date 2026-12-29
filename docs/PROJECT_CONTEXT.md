# Project context

Written for: engineers and artists joining the project, and anyone picking it up after a break.

## What this is
An **animation laboratory** for a digital tabletop card game. It shows a seated, first-person view of a dark wooden table with physical-looking cards and dice. Everything can be tuned live in a debug panel, and the look (artwork) can be swapped without touching the simulation.

## What this is not
- **No gameplay.** No rules, combat, health, abilities, progression, turns, scoring, multiplayer or backend. Dice results are random, never predetermined.
- **Not the game.** It is a sandbox for motion, feel and presentation. Decisions about how the real game plays belong elsewhere.

## Scope summary
| Area | In this project |
|---|---|
| Table and camera | Fixed seated camera, optional dev orbit, optional light parallax |
| Cards | 44-card poker-style deck (spades/clubs 2-A, hearts/diamonds 2-10), hover, pick up, inspect, flip, return, discard |
| Deck | Draw, deal four, return, discard, four shuffle styles, cancel and reset |
| Dice | D6 only, physics-driven throw, result read from the top face, reroll, clear |
| Look | Procedural art by default; imported artwork, skins, filters (see [ART_DIRECTION.md](ART_DIRECTION.md), [ASSETS.md](ASSETS.md), [SKINS.md](SKINS.md)) |
| Tools | Lil-gui debug panel, presets, resets, settings export/import, keyboard shortcuts, performance counters, audio hooks, public `Tabletop` API |

## Units and conventions
- 1 world unit = 10 cm. The XZ plane is the table; Y = 0 is the tabletop. The camera sits on the +Z side.
- Durations are in seconds; angles in configs are in degrees.
- Configs live in `src/config/`. Settings are grouped into categories (see [CONFIGURATION.md](CONFIGURATION.md)).

## Technology
Vanilla JavaScript (ES modules), Vite, three.js, GSAP (animation tweens), Rapier (physics, WASM), lil-gui (debug panel), Howler (audio). No framework.

## Status
Milestones 1 to 7 are done (M7 validation and documentation included). Milestone 8 (tabletop components) is documented in [MILESTONE_8.md](MILESTONE_8.md) but not started. See [ROADMAP.md](ROADMAP.md) for the milestone table and [CHANGELOG.md](CHANGELOG.md) for what changed when.

The motion and feel of the animations and dice and the look of the artwork were reviewed manually by the user in a real browser (completed 2026-12-29). Automated tests check logic and mechanics, not how things look or move. See the "Not done" list in [ROADMAP.md](ROADMAP.md).

## Working rules for contributors
- Read [AGENTS.md](../AGENTS.md) first. It lists the hard rules (animation only through `AnimationManager`, appearance independent of geometry, animation and physics, textures disposed only through `AssetManager`).
- Keep changes small and focused. Document only what is built, and say plainly what was skipped.
- Run `npm test` and `npm run build` before calling a change done.

## Related docs
- [ARCHITECTURE.md](ARCHITECTURE.md): how the code is laid out
- [ANIMATIONS.md](ANIMATIONS.md): how motion is built and how it is cancelled
- [CONFIGURATION.md](CONFIGURATION.md): settings, presets, storage keys
- [ART_DIRECTION.md](ART_DIRECTION.md): the current look and the art rules
- [ASSETS.md](ASSETS.md), [SKINS.md](SKINS.md), [AUDIO.md](AUDIO.md): artwork, skins and sound
