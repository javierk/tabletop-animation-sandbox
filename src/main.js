import './style.css';
import { createRuntimeConfig } from './config/index.js';
import { loadSavedConfig, createAutosave, saveConfig } from './config/persistence.js';
import { createScene } from './core/Scene.js';
import { Renderer } from './core/Renderer.js';
import { GameCamera } from './core/Camera.js';
import { Lighting } from './core/Lighting.js';
import { Engine } from './core/Engine.js';
import { Table } from './objects/Table.js';
import { DebugPanel } from './sandbox/DebugPanel.js';
import { SandboxController } from './sandbox/SandboxController.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';

// Milestone 1 bootstrap. Later milestones route this through api/Tabletop.js.
const canvas = document.getElementById('scene');
const config = createRuntimeConfig();
// Overlay the saved settings (if any) before any system reads the config.
loadSavedConfig(config);
const autosave = createAutosave(config);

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
function restoreDefaults() {
  const fresh = createRuntimeConfig();
  // Copy into the existing objects: other modules hold references to them.
  // debugUI (panel folder state) is a preference, not a setting: keep it.
  for (const group of Object.keys(fresh)) if (group !== 'debugUI') deepAssign(config[group], fresh[group]);
  gameCamera.setDevOrbit(false);
  gameCamera.apply();
  lighting.apply();
  renderer.applyConfig();
  table.rebuild();
  table.applyMaterialConfig();
  physics.applyConfig();
  controller.applyAll();
  panel.refresh();
  saveConfig(config); // the saved copy now matches the defaults
}

function deepAssign(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object') deepAssign(target[key], source[key]);
    else target[key] = source[key];
  }
}

const controller = new SandboxController({ scene, engine, gameCamera, canvas, config, physics });
panel = new DebugPanel({ config, camera: gameCamera, lighting, table, renderer, engine, controller, onReset: restoreDefaults, onChange: autosave });

engine.addUpdatable(() => gameCamera.update());
engine.addUpdatable(() => panel.update());
engine.start();

// Handy for console inspection while developing.
window.__sandbox = { config, engine, scene, renderer, gameCamera, lighting, table, controller, physics };
