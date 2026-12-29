# Changelog

## Manual review done (2026-12-29)
- The user completed the manual review of M5-M7 (motion, feel, art). ROADMAP, FINAL_REPORT section 5, PROJECT_CONTEXT, HANDOFF and MILESTONE_8 updated to say so.

## Milestone 8 documented (2026-12-29)
- Added docs/MILESTONE_8.md (tabletop components: life gems, hero miniature with 18-space room track, relic tokens) and a planned row in ROADMAP.md. Documentation only, no code changes.

## Extra hotkeys (2026-12-29)
- New shortcuts: Q discard selected card, 1/2/3/5 roll that many dice (same re-throw behaviour as the panel buttons).
- Added to the in-app help list and README; new tests/shortcuts.test.mjs.
- Browser stability script: new check 7 presses Q, 1, 2, 3, 5 with real key events (7 checks now).

## Milestone 7 (validation and docs, done in code, 2026-12-29)
- Final report: docs/FINAL_REPORT.md.
- Node test suite (`npm test`, 44 tests) and browser stability script (`npm run test:browser`, 6 checks).
- Docs: new PROJECT_CONTEXT, ANIMATIONS, ART_DIRECTION; updated README, AGENTS, ARCHITECTURE, ROADMAP, CHANGELOG.
- No gameplay or feature changes in this milestone so far.

## Milestone 6 (artwork, 2026-12-29)
- Async texture pipeline with ref-counting and latest-request-wins (AssetManager).
- Card art (front/back/edge/fit), dice face art with per-face symbol transform and inspector, table art; pixel/illustrated filtering.
- IndexedDB asset store, saved appearance refs, restore after reload, skins with export/import.
- Asset Playground panel, hide-all-UI (U), bulk deck-front import.
- Deck is now 44 poker-style cards (was 20 placeholders).
- Docs: ASSETS, SKINS, ARCHITECTURE, CONFIGURATION; `public/assets/` folders and examples.

## Milestone 5
Config categories, presets, panel sections, shortcuts, stats, audio, Tabletop facade (see ROADMAP.md).

## Milestones 1-4
Foundation, cards, deck animations, dice.
