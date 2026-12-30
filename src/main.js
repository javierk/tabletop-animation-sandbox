import './style.css';
import { createRuntimeConfig } from './config/index.js';
import { applyPreset, applyLook } from './config/presets.js';
import { resetCategoryValues } from './config/resets.js';
import { loadSavedConfig, createAutosave, saveConfig, clearSavedConfig } from './config/persistence.js';
import { AssetStore } from './assets/AssetStore.js';
import { SkinManager } from './assets/SkinManager.js';
import { buildAppearanceSave, applyAppearanceSave, loadAppearanceSave, clearSavedAppearance, createAppearanceAutosave } from './assets/appearancePersistence.js';
import { createScene } from './core/Scene.js';
import { Renderer } from './core/Renderer.js';
import { GameCamera } from './core/Camera.js';
import { Lighting } from './core/Lighting.js';
import { Engine } from './core/Engine.js';
import { Table } from './objects/Table.js';
import { DebugPanel } from './sandbox/DebugPanel.js';
import { AssetPlayground } from './sandbox/AssetPlayground.js';
import { SandboxController } from './sandbox/SandboxController.js';
import { Tabletop } from './api/Tabletop.js';
import { AudioManager } from './audio/AudioManager.js';
import { GemSet } from './objects/GemSet.js';
import { Ashtray } from './objects/Ashtray.js';
import { LifeGems } from './objects/LifeGems.js';
import { LifeCounterLabel } from './tabletop/LifeCounterLabel.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { RelicBoard } from './objects/RelicBoard.js';
import { RoomTrack } from './objects/RoomTrack.js';
import { HeroMiniature } from './objects/HeroMiniature.js';

// Milestone 1 bootstrap. Later milestones route this through api/Tabletop.js.
const canvas = document.getElementById('scene');
const config = createRuntimeConfig();
// Overlay the saved settings (if any) before any system reads the config.
loadSavedConfig(config);
const autosave = createAutosave(config);
const audio = new AudioManager(config.audio); // silent until sounds are added; starts after the first click/key

const scene = createScene(config.scene);
const renderer = new Renderer(canvas, config.scene);
const gameCamera = new GameCamera(config.camera, canvas);
const lighting = new Lighting(scene, config.lighting, config.scene);
const table = new Table(scene, config.scene.table);
const engine = new Engine({ renderer, scene, camera: gameCamera.camera });
// Rapier loads WebAssembly, so this awaits once at startup (top-level await).
const physics = await PhysicsWorld.create(engine, config.dice, config.scene.table);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.resize(w, h);
  gameCamera.setAspect(w / h);
}
window.addEventListener('resize', resize);
resize();

const gems = new GemSet({ scene, renderer, config: config.gems, capacity: config.tabletop.life.maxLimit });
let panel;
// Push the current config values into every live system (after a restore, reset or preset).
function applyAllConfig() {
  gameCamera.apply();
  lighting.apply();
  renderer.applyConfig();
  table.rebuild();
  table.applyMaterialConfig();
  physics.applyConfig();
  audio.applyConfig();
  controller.applyAll();
  gems.applyConfig();
  ashtray.applyMaterial(); // shape changes are picked up by lifeGems on the next frame
  lifeGems.rebuildColliders();
  panel?.refresh();
  saveConfig(config);
}

function restoreDefaults() {
  const fresh = createRuntimeConfig();
  // Copy into the existing objects: other modules hold references to them.
  // debugUI (panel folder state) is a preference, not a setting: keep it.
  for (const group of Object.keys(fresh)) if (group !== 'debugUI') deepAssign(config[group], fresh[group]);
  gameCamera.setDevOrbit(false);
  applyAllConfig(); // the saved copy now matches the defaults
}

// Per-category reset and presets. A category only changes its own values.
const tools = {
  resetCategory(category) { resetCategoryValues(config, category); applyAllConfig(); },
  applyPreset(category, name) { const ok = applyPreset(config, category, name); if (ok) applyAllConfig(); return ok; },
  applyLook(name) { const ok = applyLook(config, name); if (ok) applyAllConfig(); return ok; },
};

function deepAssign(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object') deepAssign(target[key], source[key]);
    else target[key] = source[key];
  }
}

// Registered before the controller so the camera moves first each frame and hover
// raycasts (run by the controller's updatable) use the pose that will be rendered.
engine.addUpdatable((delta) => gameCamera.update(delta));

const controller = new SandboxController({ scene, engine, gameCamera, canvas, config, physics, audio, table });
// Parallax reads the existing pointer/selection state instead of adding its own listeners.
gameCamera.setParallaxSource(() => ({ pointer: controller.input.pointer, inspecting: !!controller.selection.inspected }));
// Imported images (IndexedDB) + the saved choice of art (localStorage, refs only).
const assetStore = new AssetStore();
const autosaveAppearance = createAppearanceAutosave(() => buildAppearanceSave({
  cards: controller.cardAppearance, dice: controller.diceAppearance, table: controller.tableAppearance,
}));
// "Reset all stored settings": defaults everywhere and nothing saved. Imported images are kept.
function resetStoredSettings() {
  restoreDefaults();
  clearSavedConfig();
  autosaveAppearance.cancel();
  clearSavedAppearance();
}
const tabletop = new Tabletop({ controller, engine, assetStore, skins: new SkinManager(), onAppearanceChange: autosaveAppearance, resetSettings: resetStoredSettings, tabletopConfig: config.tabletop });
// Put the saved art back without blocking the first frame; saving is paused meanwhile so a
// missing image does not overwrite the saved choice. The next change saves the real state.
autosaveAppearance.pause();
applyAppearanceSave(loadAppearanceSave(), tabletop)
  .then((failed) => { if (failed) console.warn(`${failed} saved image(s) could not be restored; procedural art is shown instead.`); })
  .catch((err) => console.warn('Saved appearance could not be restored:', err))
  .finally(() => autosaveAppearance.resume());
// Life gems (M8): loose physics gems in a wooden ashtray at the lifeTray zone, plus a "current / max" label.
const ashtray = new Ashtray({ scene, physics, config: config.gems.ashtray, zone: config.tabletop.zones.lifeTray, envMap: gems.environment });
const lifeGems = new LifeGems({ scene, engine, physics, animationManager: controller.animationManager, gemSet: gems, ashtray, config: config.gems });
const lifeLabel = new LifeCounterLabel({ camera: gameCamera.camera, canvas, ashtray, config: config.gems.counter });
// Relic board (M8.4): 3x3 carved board; tokens are hovered / inspected through the card selection system.
const relicBoard = new RelicBoard({
  scene, animationManager: controller.animationManager, selection: controller.selection, raycast: controller.raycast, audio,
  config: config.tabletop.relics, zones: config.tabletop.zones, imperfection: config.tabletop.imperfection, envMap: gems.environment, relicsApi: tabletop.relics,
});
controller.interactionHooks.push(() => relicBoard.settle());
engine.addUpdatable(() => relicBoard.update());
tabletop.attachRelicBoard(relicBoard);
tabletop.restoreRelicLooks().then((failed) => { if (failed) console.warn(`${failed} saved relic icon(s) could not be restored; the built-in icon is shown instead.`); });
// Room track (M8.5a) + hero miniature (M8.5b): the hero animator plays the moves and marks visited plaques.
const roomTrack = new RoomTrack({ scene, animationManager: controller.animationManager, config: config.tabletop.track, zones: config.tabletop.zones, imperfection: config.tabletop.imperfection });
controller.interactionHooks.push(() => roomTrack.settle());
engine.addUpdatable(() => roomTrack.update());
const heroMiniature = new HeroMiniature({
  scene, animationManager: controller.animationManager, selection: controller.selection, raycast: controller.raycast, roomTrack,
  heroApi: tabletop.hero, config: config.tabletop.hero, imperfection: config.tabletop.imperfection, envMap: gems.environment,
});
controller.interactionHooks.push(() => heroMiniature.settle()); // after the track settled, so it lands on the final plaque
engine.addUpdatable(() => heroMiniature.update());
const animators = { life: (kind, payload) => lifeGems.animate(kind, payload), relics: (kind, payload) => relicBoard.animate(kind, payload), hero: (kind, payload) => heroMiniature.animate(kind, payload) };
tabletop.components.setAnimator((element, kind, payload) => animators[element]?.(kind, payload) ?? Promise.resolve(true));
lifeLabel.setValue(tabletop.life.get());
tabletop.on('life:changed', () => lifeLabel.setValue(tabletop.life.get())); // after the animation has played
engine.addUpdatable(() => lifeLabel.update());
lifeGems.drop(tabletop.life.get().current); // the starting gems fall in visibly
panel = new DebugPanel({ tabletop, config, camera: gameCamera, lighting, table, renderer, engine, controller, onReset: restoreDefaults, applyAll: applyAllConfig, onChange: autosave, audio, gems, ashtray, lifeGems, roomTrack, heroMiniature });

const playground = new AssetPlayground({ tabletop, controller, gui: panel.gui });
engine.addUpdatable(() => panel.update());
tabletop.initialize();


// Handy for console inspection while developing.
window.__sandbox = { config, engine, scene, renderer, gameCamera, lighting, table, controller, physics, tools, audio, tabletop, playground, gems, ashtray, lifeGems, relicBoard, roomTrack, heroMiniature };
