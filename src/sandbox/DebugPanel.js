import GUI from 'lil-gui';
import { PresetsPanel } from './PresetsPanel.js';

// Milestone 1 panel: only controls for systems that exist today
// (camera, lighting, table material, renderer, performance).
// Every control writes into the runtime config and then calls the
// matching apply function, so the effect is immediately visible.
export class DebugPanel {
  constructor({ config, camera, lighting, table, renderer, engine, controller, onReset, applyAll, onChange = () => {} }) {
    this.gui = new GUI({ title: 'Sandbox' });
    // Keep panel interaction away from the tabletop.
    for (const type of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) {
      this.gui.domElement.addEventListener(type, (e) => e.stopPropagation());
    }

    const applyCam = () => camera.apply();
    const applyLight = () => lighting.apply();
    const applyRender = () => { renderer.applyConfig(); lighting.applyShadowQuality(); };
    const applyTable = () => table.applyMaterialConfig();
    const rebuildTable = () => table.rebuild();

    const actions = this.gui.addFolder('Actions');
    actions.add({ run: () => controller.shuffleDeck() }, 'run').name('Shuffle deck');
    actions.add({ run: () => controller.drawOne() }, 'run').name('Draw one');
    actions.add({ run: () => controller.dealCards({ count: 4 }) }, 'run').name('Deal four');
    actions.add({ run: () => controller.flipSelected() }, 'run').name('Flip selected card');
    actions.add({ run: () => controller.flipAllDealt() }, 'run').name('Flip all dealt');
    actions.add({ run: () => controller.returnSelected() }, 'run').name('Put selected back (stop inspecting)');
    actions.add({ run: () => controller.returnSelectedToDeck() }, 'run').name('Return selected to deck');
    actions.add({ run: () => controller.discardSelected() }, 'run').name('Discard selected');
    actions.add({ run: () => controller.returnAllToDeck() }, 'run').name('Return all to deck');
    actions.add({ run: () => controller.cancelAnimations() }, 'run').name('Finish animations now');
    actions.add({ run: () => controller.resetTable() }, 'run').name('Reset table');

    // Dice (M4). Buttons call the controller; settings write into config.dice and apply on release.
    const dice = config.dice;
    this.controller = controller;
    const diceFolder = this.gui.addFolder('Dice (D6)');
    diceFolder.add({ run: () => controller.rollDice(1) }, 'run').name('Roll 1 die');
    diceFolder.add({ run: () => controller.rollDice(2) }, 'run').name('Roll 2 dice');
    diceFolder.add({ run: () => controller.rollDice(5) }, 'run').name('Roll 5 dice');
    diceFolder.add({ run: () => controller.clearDice() }, 'run').name('Clear dice');
    this.diceReadout = { onTable: 0, lastResult: '-', physicsBodies: 0 };
    diceFolder.add(this.diceReadout, 'onTable').name('Dice on table').listen().disable();
    diceFolder.add(this.diceReadout, 'lastResult').name('Last result').listen().disable();
    diceFolder.add(this.diceReadout, 'physicsBodies').name('Physics bodies (incl. table)').listen().disable();
    const applyDice = () => controller.applyDice();
    const applyPhysics = () => controller.physics.applyConfig();

    const die = diceFolder.addFolder('Die');
    die.add(dice.die, 'size', 0.4, 1.2, 0.01).name('Size').onFinishChange(applyDice);
    die.add(dice.die, 'mass', 0.2, 3, 0.1).name('Mass').onFinishChange(applyDice);
    die.add(dice.die, 'friction', 0, 1, 0.01).name('Friction').onFinishChange(applyDice);
    die.add(dice.die, 'restitution', 0, 1, 0.01).name('Restitution (bounce)').onFinishChange(applyDice);

    const throwF = diceFolder.addFolder('Throw');
    throwF.add(dice.throw, 'force', 5, 40, 0.5).name('Force');
    throwF.add(dice.throw, 'height', 0.5, 5, 0.1).name('Height');
    throwF.add(dice.throw, 'angularVelocity', 0, 60, 1).name('Spin (max rad/s per axis)');
    diceFolder.add(dice.physics, 'gravity', -200, -20, 1).name('Gravity').onFinishChange(applyPhysics);
    diceFolder.close();
    this.diceFolder = diceFolder;

    const cardCfg = config.cards;
    const cards = this.gui.addFolder('Card settings');
    const rebuild = () => controller.rebuildCards();
    cards.add(cardCfg.card, 'width', 0.3, 1.2, 0.01).name('Width (rebuild)').onFinishChange(rebuild);
    cards.add(cardCfg.card, 'height', 0.4, 1.6, 0.01).name('Height (rebuild)').onFinishChange(rebuild);
    cards.add(cardCfg.card, 'thickness', 0.001, 0.02, 0.001).name('Thickness (rebuild)').onFinishChange(rebuild);
    cards.add(cardCfg.card, 'cornerRadius', 0, 0.08, 0.005).name('Corner radius (rebuild)').onFinishChange(rebuild);
    cards.add(cardCfg.card, 'roughness', 0.3, 1, 0.01).name('Paper roughness').onChange(() => controller.applyCardMaterial());
    cards.add(cardCfg.slots, 'spacing', 0.8, 2, 0.05).name('Slot spacing').onChange(() => controller.relayout());
    cards.add(cardCfg.hover, 'height', 0, 0.5, 0.01).name('Hover height');
    cards.add(cardCfg.hover, 'tilt', 0, 25, 0.5).name('Hover tilt (deg)');
    cards.add(cardCfg.hover, 'scale', 1, 1.3, 0.01).name('Hover scale');
    cards.add(cardCfg.hover, 'highlight', 0, 0.6, 0.01).name('Hover glow');
    cards.add(cardCfg.inspect, 'distance', 2, 9, 0.1).name('Inspection distance');
    cards.add(cardCfg.inspect, 'scale', 1, 4, 0.1).name('Inspection scale');
    cards.add(cardCfg.inspect, 'tilt', 0, 30, 0.5).name('Inspection tilt (deg)');

    const deck = this.gui.addFolder('Deck settings');
    const relayout = () => controller.relayout();
    deck.add(cardCfg.deck, 'x', -9, 9, 0.1).name('Position x').onChange(relayout);
    deck.add(cardCfg.deck, 'z', -5, 5, 0.1).name('Position z').onChange(relayout);
    deck.add(cardCfg.deck, 'separation', 0.003, 0.03, 0.001).name('Card separation').onChange(relayout);
    deck.add(cardCfg.deck, 'misalignment', 0, 0.06, 0.002).name('Random misalignment').onChange(relayout);
    deck.add(cardCfg.deck, 'rotationJitter', 0, 6, 0.1).name('Random yaw (deg)').onChange(relayout);

    const discard = this.gui.addFolder('Discard pile');
    discard.add(cardCfg.discard, 'x', -9, 9, 0.1).name('Position x').onChange(relayout);
    discard.add(cardCfg.discard, 'z', -5, 5, 0.1).name('Position z').onChange(relayout);

    const draw = this.gui.addFolder('Draw / deal settings');
    const d = config.animation.draw;
    draw.add(d, 'duration', 0.2, 1.5, 0.01).name('Draw duration (s)');
    draw.add(d, 'arcHeight', 0, 3, 0.05).name('Arc height');
    draw.add(d, 'overshoot', 0, 0.4, 0.01).name('Landing overshoot');
    draw.add(d, 'rotationVariation', 0, 15, 0.5).name('Yaw variation (deg)');
    draw.add(d, 'durationVariation', 0, 0.3, 0.01).name('Duration variation');
    draw.add(config.animation.deal, 'stagger', 0, 0.5, 0.01).name('Stagger (s)');

    const shuffle = this.gui.addFolder('Shuffle settings');
    const sh = config.animation.shuffle;
    const styles = { 'Tilted cascade': 'cascade', 'Side pile': 'sidePile', Riffle: 'riffle', Combined: 'combined' };
    const passStyles = { 'Tilted cascade': 'cascade', 'Side pile': 'sidePile', Riffle: 'riffle', 'None (skip)': 'none' };
    shuffle.add(sh, 'strategy', styles).name('Shuffle style');

    const cascade = shuffle.addFolder('Tilted cascade');
    cascade.add(sh.cascade, 'duration', 0.6, 2.5, 0.05).name('Duration (s)');
    cascade.add(sh.cascade, 'packetCount', 2, 10, 1).name('Packet count');
    cascade.add(sh.cascade, 'packetVariation', 0, 0.9, 0.05).name('Packet size variation');
    cascade.add(sh.cascade, 'liftHeight', 0.4, 1.6, 0.05).name('Deck lift height');
    cascade.add(sh.cascade, 'tiltAngle', 0, 65, 1).name('Deck tilt (deg)');
    cascade.add(sh.cascade, 'fallTime', 0.08, 0.5, 0.01).name('Packet fall time (s)');
    cascade.add(sh.cascade, 'packetLift', 0, 0.6, 0.02).name('Packet arc height');

    const sidePile = shuffle.addFolder('Side pile');
    sidePile.add(sh.sidePile, 'duration', 0.6, 2.5, 0.05).name('Duration (s)');
    sidePile.add(sh.sidePile, 'packetCount', 2, 10, 1).name('Packet count');
    sidePile.add(sh.sidePile, 'packetVariation', 0, 0.9, 0.05).name('Packet size variation');
    sidePile.add(sh.sidePile, 'liftHeight', 0, 1, 0.05).name('Deck lift height');
    sidePile.add(sh.sidePile, 'packetLift', 0, 1.5, 0.05).name('Packet arc height');
    sidePile.add(sh.sidePile, 'sideOffset', 0.5, 2.5, 0.05).name('Side pile distance');

    const riffle = shuffle.addFolder('Riffle');
    riffle.add(sh.riffle, 'duration', 0.6, 2.5, 0.05).name('Duration (s)');
    riffle.add(sh.riffle, 'splitDistance', 0.2, 1.2, 0.05).name('Split distance');
    riffle.add(sh.riffle, 'splitAngle', 0, 40, 1).name('Split angle (deg)');
    riffle.add(sh.riffle, 'tiltAngle', 0, 40, 1).name('Halves tilt (deg)');
    riffle.add(sh.riffle, 'liftHeight', 0.2, 1, 0.05).name('Lift height');
    riffle.add(sh.riffle, 'fallTime', 0.05, 0.4, 0.01).name('Card fall time (s)');
    riffle.add(sh.riffle, 'cutVariation', 0, 0.3, 0.01).name('Cut position variation');

    const combined = shuffle.addFolder('Combined (three passes)');
    combined.add(sh.combined, 'first', passStyles).name('First pass');
    combined.add(sh.combined, 'second', passStyles).name('Second pass');
    combined.add(sh.combined, 'third', passStyles).name('Third pass');
    combined.add(sh.combined, 'durationScale', 0.3, 1, 0.05).name('Time scale per pass');
    for (const folder of [cascade, sidePile, riffle, combined]) folder.close();

    const anim = this.gui.addFolder('Animation settings (seconds)');
    const a = config.animation;
    anim.add(a, 'globalSpeed', 0.1, 3, 0.05).name('Global speed').onChange(() => controller.applyAnimationSettings());
    anim.add(a.hover, 'duration', 0.02, 1, 0.01).name('Hover duration');
    anim.add(a.pickup, 'duration', 0.05, 1.5, 0.01).name('Pickup duration');
    anim.add(a.release, 'duration', 0.05, 1.5, 0.01).name('Release duration');
    anim.add(a.flip, 'duration', 0.1, 1.5, 0.01).name('Flip duration');
    anim.add(a.flip, 'inspectLift', 0, 1, 0.01).name('Inspect flip hop');

    const cam = this.gui.addFolder('Camera');
    cam.add(config.camera, 'fov', 20, 70, 1).name('Field of view (deg)').onChange(applyCam);
    cam.add(config.camera, 'pitch', 20, 85, 1).name('Downward angle (deg)').onChange(applyCam);
    cam.add(config.camera, 'distance', 5, 25, 0.1).name('Distance').onChange(applyCam);
    cam.add(config.camera, 'targetX', -5, 5, 0.1).name('Target X').onChange(applyCam);
    cam.add(config.camera, 'targetZ', -5, 5, 0.1).name('Target Z').onChange(applyCam);
    cam.add(config.camera, 'devOrbit').name('Dev orbit controls').listen().onChange((v) => camera.setDevOrbit(v));

    const light = this.gui.addFolder('Lighting');
    const key = light.addFolder('Key light');
    key.addColor(config.lighting.key, 'color').onChange(applyLight);
    key.add(config.lighting.key, 'intensity', 0, 8, 0.05).onChange(applyLight);
    key.add(config.lighting.key, 'x', -15, 15, 0.1).name('position x').onChange(applyLight);
    key.add(config.lighting.key, 'y', 3, 25, 0.1).name('position y').onChange(applyLight);
    key.add(config.lighting.key, 'z', -15, 15, 0.1).name('position z').onChange(applyLight);
    const amb = light.addFolder('Ambient');
    amb.addColor(config.lighting.ambient, 'skyColor').onChange(applyLight);
    amb.addColor(config.lighting.ambient, 'groundColor').onChange(applyLight);
    amb.add(config.lighting.ambient, 'intensity', 0, 3, 0.05).onChange(applyLight);
    const fill = light.addFolder('Fill');
    fill.addColor(config.lighting.fill, 'color').onChange(applyLight);
    fill.add(config.lighting.fill, 'intensity', 0, 3, 0.05).onChange(applyLight);
    const shadow = light.addFolder('Shadows');
    shadow.add(config.lighting.key, 'shadowBias', -0.005, 0.005, 0.0001).name('bias').onChange(applyLight);
    shadow.add(config.lighting.key, 'shadowNormalBias', 0, 0.2, 0.005).name('normal bias').onChange(applyLight);
    shadow.add(config.lighting.key, 'shadowRadius', 0, 10, 0.5).name('softness').onChange(applyLight);
    shadow.add(config.scene.render, 'shadowQuality', [512, 1024, 2048, 4096]).name('resolution').onChange(applyRender);
    light.add(config.scene.render, 'exposure', 0.2, 3, 0.05).onChange(applyRender);

    const mat = this.gui.addFolder('Materials');
    mat.addColor(config.scene.table, 'color').name('Table colour').onChange(applyTable);
    mat.add(config.scene.table, 'roughness', 0.2, 1, 0.01).name('Table roughness').onChange(applyTable);
    mat.add(config.scene.table, 'bumpScale', 0, 3, 0.05).name('Table grain depth').onChange(applyTable);
    mat.add(config.scene.table, 'width', 12, 40, 0.5).name('Table width (rebuild)').onFinishChange(rebuildTable);
    mat.add(config.scene.table, 'depth', 10, 30, 0.5).name('Table depth (rebuild)').onFinishChange(rebuildTable);

    const perf = this.gui.addFolder('Performance');
    const readout = { fps: '-', frameMs: '-', drawCalls: 0, triangles: 0 };
    perf.add(readout, 'fps').listen().disable();
    perf.add(readout, 'frameMs').name('CPU frame (ms)').listen().disable();
    perf.add(readout, 'drawCalls').name('Draw calls').listen().disable();
    perf.add(readout, 'triangles').name('Triangles').listen().disable();
    perf.add(renderer, 'pixelRatio', 0.5, 2, 0.25).name('Pixel ratio').onChange((v) => renderer.setPixelRatio(v));
    this.readout = readout;
    this.engine = engine;
    this.renderer = renderer;

    new PresetsPanel({ gui: this.gui, config, controller, applyAll });
    this.gui.add({ resetDefaults: onReset }, 'resetDefaults').name('Restore default settings');

    // Keep the panel short: only the card-related folders start open.
    for (const folder of [cam, light, mat, perf, deck, discard, shuffle, anim]) folder.close();

    // Remember open/closed folders (config.debugUI.closedFolders) and report
    // every change so main.js can autosave. Folders are keyed by title path.
    this.closedFolders = config.debugUI.closedFolders;
    this.applyFolderStates();
    this.gui.onOpenClose((changed) => {
      this.closedFolders[folderPath(changed)] = changed._closed;
      onChange();
    });
    this.gui.onChange(onChange);
  }

  // Apply saved folder states (only folders that have a saved entry change).
  applyFolderStates() {
    for (const folder of this.gui.foldersRecursive()) {
      const closed = this.closedFolders[folderPath(folder)];
      if (closed !== undefined) folder.open(!closed);
    }
  }

  // Called from the engine loop; cheap (a few property writes).
  update() {
    const { stats } = this.engine;
    const info = this.renderer.info.render;
    this.readout.fps = stats.fps.toFixed(0);
    this.readout.frameMs = stats.frameMs.toFixed(2);
    this.readout.drawCalls = info.calls;
    this.readout.triangles = info.triangles;

    const { controller, diceReadout: d } = this;
    d.onTable = controller.dice.length;
    d.physicsBodies = controller.physics.bodyCount;
    // Only reformat when a new roll has finished (the results array is replaced, never edited).
    if (controller.lastDiceResults !== this.shownResults) {
      this.shownResults = controller.lastDiceResults;
      d.lastResult = formatResults(this.shownResults);
    }
  }

  refresh() {
    this.gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }

  dispose() {
    this.gui.destroy();
  }
}

// "Shuffle settings/Riffle": titles from the top-level folder down.
function folderPath(folder) {
  const titles = [];
  for (let f = folder; f.parent; f = f.parent) titles.unshift(f._title);
  return titles.join('/');
}

// "3, 6 (cocked), 1" for the readout; '-' before the first finished roll.
function formatResults(results) {
  if (!results || results.length === 0) return '-';
  return results.map((r) => {
    if (r.cancelled) return 'cancelled';
    const flags = [r.cocked && 'cocked', r.timedOut && 'timed out'].filter(Boolean);
    return flags.length ? `${r.value} (${flags.join(', ')})` : `${r.value}`;
  }).join(', ');
}
