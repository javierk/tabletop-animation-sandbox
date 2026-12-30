import GUI from 'lil-gui';
import { cameraSection } from './sections/cameraSection.js';
import { lightingSection } from './sections/lightingSection.js';
import { materialsSection } from './sections/materialsSection.js';
import { audioSection } from './sections/audioSection.js';
import { performanceSection } from './sections/performanceSection.js';
import { presetsSection } from './sections/presetsSection.js';
import { tabletopSections } from './sections/tabletopSections.js';
import { Shortcuts, SHORTCUT_HELP } from './Shortcuts.js';

const EASE_PRESETS = {
  'Smooth (power2.inOut)': 'power2.inOut',
  'Snappy (power2.out)': 'power2.out',
  'Soft (sine.inOut)': 'sine.inOut',
  'Strong (expo.out)': 'expo.out',
  'Overshoot (back.out(1.4))': 'back.out(1.4)',
};

// Milestone 1 panel: only controls for systems that exist today
// (camera, lighting, table material, renderer, performance).
// Every control writes into the runtime config and then calls the
// matching apply function, so the effect is immediately visible.
export class DebugPanel {
  constructor({ config, camera, lighting, table, renderer, engine, controller, onReset, applyAll, onChange = () => {}, audio, tabletop: t, gems, ashtray, lifeGems, roomTrack, heroMiniature }) {
    this.gui = new GUI({ title: 'Sandbox' });
    // Keep panel interaction away from the tabletop.
    for (const type of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) {
      this.gui.domElement.addEventListener(type, (e) => e.stopPropagation());
    }


    const actions = this.gui.addFolder('Actions');
    actions.add({ run: () => t.shuffleDeck() }, 'run').name('Shuffle deck');
    actions.add({ run: () => t.drawCard() }, 'run').name('Draw one');
    actions.add({ run: () => t.dealCards({ count: 4 }) }, 'run').name('Deal four');
    actions.add({ run: () => t.flipCard() }, 'run').name('Flip selected card');
    actions.add({ run: () => t.flipAllDealt() }, 'run').name('Flip all dealt');
    actions.add({ run: () => t.releaseCard() }, 'run').name('Put selected back (stop inspecting)');
    actions.add({ run: () => t.returnCardToDeck() }, 'run').name('Return selected to deck');
    actions.add({ run: () => t.discardCard() }, 'run').name('Discard selected');
    actions.add({ run: () => t.activeWeapon.set(controller.selection.inspected?.id ?? controller.selection.hovered?.id) }, 'run').name('Set selected as active weapon');
    actions.add({ run: () => t.activeWeapon.clear() }, 'run').name('Clear active weapon (discard)');
    actions.add({ run: () => t.slayedMonsters.add(controller.selection.inspected?.id ?? controller.selection.hovered?.id) }, 'run').name('Slay selected card');
    actions.add({ run: () => t.slayedMonsters.removeTop() }, 'run').name('Remove top slayed (discard)');
    actions.add({ run: () => t.returnAllToDeck() }, 'run').name('Return all to deck');
    actions.add({ run: () => t.cancelAnimations() }, 'run').name('Finish animations now');
    actions.add({ run: () => t.replayLast() }, 'run').name('Replay last action');
    actions.add({ run: () => t.reset() }, 'run').name('Reset table');

    // Dice (M4). Buttons call the controller; settings write into config.dice and apply on release.
    const dice = config.dice;
    this.controller = controller;
    const diceFolder = this.gui.addFolder('Dice (D6)');
    diceFolder.add({ run: () => t.rollDice({ count: 1 }) }, 'run').name('Roll 1 die');
    diceFolder.add({ run: () => t.rollDice({ count: 2 }) }, 'run').name('Roll 2 dice');
    diceFolder.add({ run: () => t.rollDice({ count: 5 }) }, 'run').name('Roll 5 dice');
    diceFolder.add({ run: () => t.clearDice() }, 'run').name('Clear dice');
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
    // One ease for every card animation that has one (hover, pickup, release, flip, draw).
    const easePicker = { ease: EASE_PRESETS['Smooth (power2.inOut)'] };
    anim.add(easePicker, 'ease', EASE_PRESETS).name('Easing preset').onChange((v) => {
      for (const key of ['hover', 'pickup', 'release', 'flip', 'draw']) a[key].ease = v;
      onChange();
    });

    // Sections register themselves here, so later milestones can add folders without editing this file.
    this.updaters = [];
    const ctx = { gems, ashtray, lifeGems, roomTrack, heroMiniature, tabletop: t, audio, onUpdate: (fn) => this.updaters.push(fn), gui: this.gui, config, camera, lighting, table, renderer, engine, controller, applyAll, onChange, refresh: () => this.refresh() };
    this.sections = new Map();
    this.registerSection = ({ id, build }) => {
      const folder = build(ctx);
      this.sections.set(id, folder);
      return folder;
    };
    this.registerSection(cameraSection);
    this.registerSection(lightingSection);
    this.registerSection(materialsSection);
    this.registerSection(audioSection);
    const componentFolders = tabletopSections.map((section) => this.registerSection(section));

    const perf = this.registerSection(performanceSection);
    this.engine = engine;
    this.renderer = renderer;

    const presets = this.registerSection(presetsSection);
    this.gui.add({ resetDefaults: onReset }, 'resetDefaults').name('Restore default settings');

    // Collapsible keyboard help (key list as read-only rows).
    const help = this.gui.addFolder('Keyboard shortcuts');
    for (const [key, text] of SHORTCUT_HELP) help.add({ [key]: text }, key).disable();

    // Keep the panel short: only the card-related folders start open.
    for (const folder of [perf, deck, discard, shuffle, anim, help, ...componentFolders]) folder.close();

    const toggle = (folder) => folder.open(folder._closed);
    this.shortcuts = new Shortcuts({
      S: () => t.shuffleDeck(),
      D: () => t.drawCard(),
      4: () => t.dealCards({ count: 4 }),
      Q: () => t.discardCard(),
      1: () => t.rollDice({ count: 1 }),
      2: () => t.rollDice({ count: 2 }),
      3: () => t.rollDice({ count: 3 }),
      5: () => t.rollDice({ count: 5 }),
      R: () => t.reset(),
      X: () => t.cancelAnimations(),
      Y: () => t.replayLast(),
      T: () => (this.gui._hidden ? this.gui.show() : this.gui.hide()),
      H: () => { this.gui.show(); toggle(help); },
      P: () => { this.gui.show(); toggle(presets); },
      O: () => { this.gui.show(); toggle(anim); },
    });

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
    for (const fn of this.updaters) fn();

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
    this.shortcuts.dispose();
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
