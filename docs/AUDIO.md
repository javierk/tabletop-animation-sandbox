# Audio

`src/audio/AudioManager.js` wraps Howler. The sandbox ships **no sound files**, so it is silent and prints no errors.

## Adding sounds
1. Put files in `public/sounds/` (mp3/ogg/wav), e.g. `public/sounds/dice-throw-1.mp3`.
2. List them in `SOUND_MANIFEST` in `AudioManager.js`: `'dice-throw': ['/sounds/dice-throw-1.mp3', '/sounds/dice-throw-2.mp3']`.
   Several files under one name are variations; one is picked at random each play.
3. Play with `audio.play('dice-throw')` (also `window.__sandbox.audio`). `audio.register(name, urls)` adds sounds at runtime.

Files load after the first click/key press (browsers block audio before that). A file that is missing or cannot be decoded is skipped silently, and that sound simply stays silent.

## Settings (panel > Audio, category `audio`, saved with the other settings)
Master volume, mute, pitch variation, volume variation.

## Dice impact volume
`audio.playImpact(name, impactSpeed, maxSpeed)` scales volume by speed. Today it is only called once per roll (the throw, name `dice-throw`). Per-collision sounds need Rapier collision events in `PhysicsWorld`; not built yet.
