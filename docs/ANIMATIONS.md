# Animations

Written for: engineers changing motion code, and anyone wiring a new action into the sandbox.

## The core rules
1. **Every card and deck animation goes through `AnimationManager`** (`src/animations/AnimationManager.js`). It keeps one timeline per owner key (for example, one per card). Nothing else may create GSAP tweens, so reset and cancel can stop everything.
2. **`run()` returns a Promise** that resolves `true` when the animation finishes and `false` when it is cancelled.
3. **Bookkeeping changes first, visuals follow.** When an action starts, the logical state (deck order, card state, home position) changes at once. The animation then catches the visuals up. Each flight ends with `card.snapToHome()` and a `tl.call` that sets the final state.
4. **Every card state change must be a legal transition** in `src/objects/cardStates.js`. An illegal transition logs a console warning, which the tests treat as a failure.
5. **Interrupt-safe pattern:** tween from the current values to a pose computed from the card's flags. Use `alignAngle` before rotating so the card turns the short way. Set the state to ANIMATING first.

## Who does what
| File | Role |
|---|---|
| `core/Engine.js` | One loop: fixed-step accumulator, then `gsap.updateRoot`, then updatables, then render. GSAP's own ticker is removed, so the loop owns time. Pauses when the tab is hidden. |
| `animations/AnimationManager.js` | Timelines per owner, `run()`, `killAll()`, `setSpeed()`, `count`, `tweenCount` (used by tests to prove there are no orphans) |
| `animations/CardAnimations.js` | Hover, pick up, release, flip, and the shared move helper |
| `animations/DeckAnimations.js` | `fly()`: the arc used by draw, deal, return and discard |
| `animations/ShuffleAnimations.js` | Runs a shuffle as a list of passes; keeps a registry of styles |
| `animations/ShuffleStrategies.js` | The four shuffle styles (see below); strategies take `ctx.at` and `ctx.from` so they can be chained |
| `animations/DiceAnimations.js` | Dice throws and rest detection (no GSAP; see below) |
| `physics/PhysicsWorld.js`, `physics/DicePhysics.js` | Rapier world and dice throw / face reading |

## Card motion
- **Hover:** lift, tilt, scale and glow.
- **Pick up and inspect:** the card flies in front of the camera and follows the pointer for a small tilt.
- **Release:** the card returns to its home position.
- **Flip:** rotates the card face over. Several cards can flip at once, including during a deal.
- **Held card shadow:** a card in the air does not cast a shadow. The shadow is turned off at pick-up start and back on at 70% of the release. This was tested and approved; do not change it.

## Deck motion
- **Draw, deal four, return to deck, discard:** animated flights through `DeckAnimations.fly()`. Deal is staggered.
- **Blocked while shuffling:** draw, deal, return, discard and a second shuffle are refused until the shuffle ends. A deck card under inspection is put back before a shuffle starts.

## Shuffle styles
Picked in the panel's "Shuffle style" dropdown. Default is **tilted cascade**, which the user approved.
- **Tilted cascade:** the deck tilts toward the camera and packets fall onto a pile.
- **Side pile:** packets are carried to a side pile, which is then carried back.
- **Riffle:** the deck is cut in two and the halves interleave as they fall. Added at the user's request, although the original spec listed it as future work.
- **Combined:** riffle, then side pile, then cascade, one pass each. The panel can skip any pass.

Headless frames are low-frame-rate snapshots. Whether a shuffle looks right is judged in a real browser.

## Cancel and reset
- **Finish animations now (X, `cancelAnimations()`):** each card completes where it was heading. Dice freeze where they lie.
- **Escape:** puts the selected card back.
- **Reset table (R, `resetTable()`):** kills all timelines, puts every card back at its home, clears dice (meshes and physics bodies), and keeps imported artwork and skins.
- **Animation presets and easing:** change the timing values in the config and the panel (Realistic, Snappy and Cinematic presets; an easing preset dropdown). Whether a change applies to an animation already in progress was not tested.

Every new animation must be reachable from `resetInteraction()`, `cancelAnimations()` and `resetTable()` in `SandboxController`. Otherwise reset cannot stop it.

## Dice motion
Dice are **not** GSAP-driven. Rapier simulates them on the fixed physics step.
- A throw applies an impulse toward the far side with random spin and a random release point on the player's side.
- A die is at rest when Rapier reports it asleep, or when its speed and spin stay low for `settle.restTime`. `settle.stuckTimeout` ends a die that never settles.
- The result is the face whose local normal points most upward (see `objects/diceFaces.js`). It is never read from Euler angles.
- A die resting on an edge or leaning on something is reported as **cocked**, not re-rolled.
- Dice can only land inside the visible area; the far and side walls are set from `dice.physics`.

## Adding a new animated action
1. Put the motion in an existing or new module under `src/animations/`, and run it through `AnimationManager.run()`.
2. Update the card or deck state through `cardStates.js`.
3. Make it reachable from `cancelAnimations()` and `resetTable()`.
4. If it should be callable from outside, add it to `api/Tabletop.js` (returns a Promise; refusals resolve `false`; emits an event).
5. Add a browser check that `animationManager.count` and `tweenCount` return to 0 after the action and after a reset.

## Tests that cover this
- `npm test` (Node): deck logic, card state transitions, shuffle packet splitting, dice face mapping for all six orientations.
- `npm run test:browser` (needs `npm run dev` running): reset and leak checks, rapid interaction, resize mid-shuffle, config changes mid-animation.

## Not covered
- How the motion looks and feels. Headless runs cannot judge it.
- Real-mouse hover, inspect and touch.
- "Restore default settings" during an animation. It is covered through per-category resets, not `restoreDefaults()` itself.
- Physics debug view (not built).
