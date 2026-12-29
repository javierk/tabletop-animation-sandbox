import './style.css';
import { createRuntimeConfig } from './config/index.js';
import { applyPreset, applyLook } from './config/presets.js';
import { resetCategoryValues } from './config/resets.js';
import { loadSavedConfig, createAutosave, saveConfig } from './config/persistence.js';
import { createScene } from './core/Scene.js';
import { Renderer } from './core/Renderer.js';
import { GameCamera } from './core/Camera.js';
import { Lighting } from './core/Lighting.js';
import { Engine } from './core/Engine.js';
import { Table } from './objects/Table.js';
import { DebugPanel } from './sandbox/DebugPanel.js';
import { SandboxController } from './sandbox/SandboxController.js';
import { Tabletop } from './api/Tabletop.js';
import { AudioManager } from './audio/AudioManager.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';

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

const controller = new SandboxController({ scene, engine, gameCamera, canvas, config, physics, audio });
// Parallax reads the existing pointer/selection state instead of adding its own listeners.
gameCamera.setParallaxSource(() => ({ pointer: controller.input.pointer, inspecting: !!controller.selection.inspected }));
const tabletop = new Tabletop({ controller, engine });
panel = new DebugPanel({ tabletop, config, camera: gameCamera, lighting, table, renderer, engine, controller, onReset: restoreDefaults, applyAll: applyAllConfig, onChange: autosave, audio });

engine.addUpdatable(() => panel.update());
tabletop.initialize();

// Handy for console inspection while developing.
window.__sandbox = { config, engine, scene, renderer, gameCamera, lighting, table, controller, physics, tools, audio, tabletop };
