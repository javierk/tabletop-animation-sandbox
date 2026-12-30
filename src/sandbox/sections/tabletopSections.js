import { createRuntimeConfig } from '../../config/index.js';
import { resetCategoryValues } from '../../config/resets.js';
import { ZONE_NAMES, ZONE_COLORS } from '../../tabletop/zones.js';
import { ZoneOutlines } from '../../tabletop/ZoneOutlines.js';
import { spaceAt, TRACK_SPACES, REST_INDICES } from '../../tabletop/state/hero.js';
import { HERO_DEFINITIONS, resolveHero } from '../../tabletop/heroDefinitions.js';
import { GEM_COLOR_PRESETS, GEM_QUALITIES } from '../../tabletop/gemModel.js';
import { RELIC_DEFINITIONS, METAL_PRESETS } from '../../tabletop/relicDefinitions.js';

// Debug folders for the M8 table components. They only call the public API (tabletop.life / hero / relics)
// and edit config.tabletop.*; nothing here draws gems, tokens or the track yet (steps 8.2+).

const SPACE_LABEL = (s) => (s.type === 'start' ? 'start' : s.type === 'rest' ? `rest ${s.restNumber}` : `room ${s.roomNumber}`);

export const layoutSection = {
  id: 'tabletopLayout',
  build({ gui, config, controller, onChange, onUpdate, refresh }) {
    const folder = gui.addFolder('Tabletop Layout');
    const tt = config.tabletop;
    const outlines = new ZoneOutlines(controller.scene, tt.zones);
    onUpdate(() => outlines.sync()); // redraws only when a zone value changed (edit, reset, preset, import)

    const apply = () => { controller.relayout(); onChange(); }; // cards already in a zone follow its new position
    const view = { showZones: false };
    folder.add(view, 'showZones').name('Show zone outlines').onChange((v) => { outlines.visible = v; });
    for (const name of ZONE_NAMES) {
      const zf = folder.addFolder(name);
      zf.domElement.style.borderLeft = `3px solid ${ZONE_COLORS[name]}`; // same colour as the outline on the table
      const z = tt.zones[name];
      zf.add(z, 'x', -12, 12, 0.05).onChange(apply);
      zf.add(z, 'z', -8, 6, 0.05).onChange(apply);
      zf.add(z, 'rotation', -180, 180, 1).name('rotation (deg)').onChange(apply);
      zf.add(z, 'width', 0.1, 10, 0.05).onChange(apply);
      zf.add(z, 'depth', 0.1, 10, 0.05).onChange(apply);
      zf.close();
    }
    folder.add({ run: () => {
      const defaults = createRuntimeConfig().tabletop.zones;
      for (const name of ZONE_NAMES) Object.assign(tt.zones[name], defaults[name]);
      refresh(); apply();
    } }, 'run').name('Reset layout');

    const look = folder.addFolder('Handmade look (tokens, track, hero)');
    look.add(tt.imperfection, 'amount', 0, 1, 0.01).name('Imperfection (0 clean - 1 rough)').onChange(onChange);
    look.add(tt.imperfection, 'seed', 0, 9999, 1).onChange(onChange);
    look.close();
    return folder;
  },
};

export const lifeSection = {
  id: 'lifeGems',
  build({ gui, config, tabletop: t, onChange, onUpdate }) {
    const folder = gui.addFolder('Life Gems');
    const cfg = config.tabletop.life;
    const status = { life: '' };
    folder.add(status, 'life').name('Life (current / max)').listen().disable();
    onUpdate(() => { const l = t.life.get(); status.life = `${l.current} / ${l.max}`; });
    const amount = { n: 1 };
    folder.add(amount, 'n', 0, 30, 1).name('Amount');
    folder.add({ run: () => t.life.damage(amount.n) }, 'run').name('Damage');
    folder.add({ run: () => t.life.heal(amount.n) }, 'run').name('Heal');
    folder.add({ run: () => t.life.set(amount.n) }, 'run').name('Set life to amount');
    folder.add({ run: () => t.life.setMax(amount.n) }, 'run').name('Set max to amount');
    folder.add({ run: () => t.life.reset() }, 'run').name('Reset life');
    const start = folder.addFolder('Starting values (applied on reset)');
    start.add(cfg, 'max', 1, cfg.maxLimit, 1).name('Starting max').onChange(onChange);
    start.add(cfg, 'start', 0, cfg.maxLimit, 1).name('Starting life').onChange(onChange);
    start.close();
    return folder;
  },
};

// Gem look (8.2) plus the ashtray, drop/remove timing and gem physics (8.3 redesign). Damage/heal are in "Life Gems".
export const gemAppearanceSection = {
  id: 'gemAppearance',
  build({ gui, config, gems, ashtray, lifeGems, onChange, refresh, applyAll }) {
    const folder = gui.addFolder('Gems & Ashtray');
    const g = config.gems;
    const apply = (what) => () => { gems[what](); onChange(); };

    folder.add(g.ashtray, 'style', ['wood', 'metal']).name('Ashtray style').onChange(() => { refresh(); onChange(); });
    folder.add(g.geometry, 'shape', ['cabochon', 'cube']).name('Gem shape').onChange(() => { gems.applyGeometry(); onChange(); });

    const metal = folder.addFolder('Metal ashtray');
    const mc = g.ashtray.metal;
    for (const [key, min, max, step, label] of [
      ['diameter', 0.6, 2.5, 0.05, 'Diameter'], ['height', 0.1, 0.8, 0.01, 'Height'], ['wallThickness', 0.008, 0.06, 0.002, 'Wall thickness'],
      ['floorThickness', 0.01, 0.1, 0.005, 'Floor thickness'], ['baseStep', 0, 0.12, 0.005, 'Base ring step'],
      ['notches', 0, 6, 1, 'Rim notches'], ['notchWidth', 0.04, 0.4, 0.01, 'Notch width'], ['notchDepth', 0, 0.2, 0.005, 'Notch depth'], ['segments', 24, 192, 1, 'Segments'],
    ]) metal.add(mc, key, min, max, step).name(label).onFinishChange(onChange);
    metal.addColor(mc, 'color').onChange(() => { ashtray.applyMaterial(); onChange(); });
    metal.add(mc, 'roughness', 0, 1, 0.01).onChange(() => { ashtray.applyMaterial(); onChange(); });
    metal.close();

    const cube = folder.addFolder('Square-cut gem');
    cube.add(g.geometry.cube, 'size', 0.08, 0.35, 0.005).onChange(apply('applyGeometry'));
    cube.add(g.geometry.cube, 'cornerCut', 0, 0.8, 0.01).name('Edge / corner cut').onChange(apply('applyGeometry'));
    cube.add(g.geometry.cube, 'crown', 0, 0.8, 0.01).name('Top crown slope').onChange(apply('applyGeometry'));
    cube.close();

    const tray = folder.addFolder('Wooden ashtray');
    const a = g.ashtray; // shape edits are picked up by LifeGems on the next frame (rebuild + gems dropped again)
    for (const [key, min, max, step, label] of [
      ['diameter', 0.6, 2.5, 0.05, 'Diameter'], ['height', 0.08, 0.5, 0.01, 'Height'], ['rimWidth', 0.02, 0.3, 0.01, 'Rim width'],
      ['floorThickness', 0.01, 0.15, 0.005, 'Floor thickness'], ['wallSlope', 0, 1, 0.05, 'Wall slope'], ['segments', 12, 96, 1, 'Segments'],
    ]) tray.add(a, key, min, max, step).name(label).onFinishChange(onChange);
    tray.addColor(a, 'color').onChange(() => { ashtray.applyMaterial(); onChange(); });
    tray.add(a, 'roughness', 0, 1, 0.01).onChange(() => { ashtray.applyMaterial(); onChange(); });
    tray.close();

    const motion = folder.addFolder('Drop & remove');
    motion.add(g.drop, 'height', 0.1, 2, 0.05).name('Drop height').onChange(onChange);
    motion.add(g.drop, 'spread', 0, 1, 0.05).name('Drop spread').onChange(onChange);
    motion.add(g.drop, 'stagger', 0, 0.5, 0.01).name('Drop stagger (s)').onChange(onChange);
    motion.add(g.remove, 'lift', 0, 1.5, 0.05).name('Lift height').onChange(onChange);
    motion.add(g.remove, 'duration', 0.1, 2, 0.05).name('Lift + fade (s)').onChange(onChange);
    motion.add(g.remove, 'stagger', 0, 0.5, 0.01).name('Remove stagger (s)').onChange(onChange);
    motion.close();

    const phys = folder.addFolder('Gem physics');
    for (const [key, min, max, step] of [['mass', 0.005, 0.5, 0.005], ['friction', 0, 1.5, 0.05], ['restitution', 0, 1, 0.05], ['linearDamping', 0, 3, 0.05], ['angularDamping', 0, 3, 0.05]]) {
      phys.add(g.physics, key, min, max, step).onFinishChange(() => { lifeGems.rebuildColliders(); onChange(); });
    }
    phys.close();
    folder.add(g.counter, 'show').name('Show "life / max" text').onChange(onChange);

    folder.add(g.material, 'quality', GEM_QUALITIES).name('Quality (high = transmission)').onChange(apply('applyMaterial'));
    folder.add(g.material, 'colorPreset', [...Object.keys(GEM_COLOR_PRESETS), 'custom']).name('Colour preset').onChange((name) => {
      if (gems.setColorPreset(name)) { refresh(); onChange(); }
    });

    const shape = folder.addFolder('Cabochon gem');
    shape.add(g.geometry, 'diameter', 0.08, 0.4, 0.005).onChange(apply('applyGeometry'));
    shape.add(g.geometry, 'height', 0.03, 0.2, 0.005).onChange(apply('applyGeometry'));
    shape.add(g.geometry, 'curvature', 0.4, 2.5, 0.05).name('Dome curvature').onChange(apply('applyGeometry'));
    shape.add(g.geometry, 'edgeRoundness', 0, 1, 0.05).name('Edge roundness').onChange(apply('applyGeometry'));
    shape.add(g.geometry, 'segments', 8, 64, 1).onChange(apply('applyGeometry'));
    shape.add(g.variation, 'amount', 0, 1, 0.01).name('Variation').onChange(() => { gems.applyConfig(); onChange(); });
    shape.add(g.variation, 'seed', 0, 9999, 1).onChange(() => { gems.applyConfig(); onChange(); });
    shape.close();

    const glass = folder.addFolder('Glass');
    const m = g.material;
    const custom = () => { m.colorPreset = 'custom'; gems.applyMaterial(); refresh(); onChange(); };
    glass.addColor(m, 'color').onChange(custom);
    glass.addColor(m, 'attenuationColor').name('Depth colour').onChange(custom);
    glass.add(m, 'attenuationDistance', 0.02, 1, 0.01).name('Depth distance').onChange(apply('applyMaterial'));
    glass.add(m, 'transmission', 0, 1, 0.01).onChange(apply('applyMaterial'));
    glass.add(m, 'thickness', 0, 0.3, 0.005).onChange(apply('applyMaterial'));
    glass.add(m, 'ior', 1, 2.3, 0.01).name('IOR').onChange(apply('applyMaterial'));
    glass.add(m, 'roughness', 0, 1, 0.01).onChange(apply('applyMaterial'));
    glass.add(m, 'clearcoat', 0, 1, 0.01).onChange(apply('applyMaterial'));
    glass.add(m, 'clearcoatRoughness', 0, 1, 0.01).onChange(apply('applyMaterial'));
    glass.add(m, 'glow', 0, 1.5, 0.01).name('Inner glow').onChange(apply('applyMaterial'));
    glass.add(m, 'envIntensity', 0, 3, 0.05).name('Reflection strength').onChange(apply('applyMaterial'));
    glass.close();

    folder.add({ run: () => { resetCategoryValues(config, 'gems'); applyAll(); } }, 'run').name('Reset gems & ashtray settings');
    return folder;
  },
};

export const heroSection = {
  id: 'heroTrack',
  build({ gui, config, tabletop: t, onUpdate, onChange, roomTrack, heroMiniature }) {
    const folder = gui.addFolder('Hero & Track');
    const tr = config.tabletop.track;
    const status = { hero: '' };
    folder.add(status, 'hero').name('Hero position').listen().disable();
    onUpdate(() => { const h = t.hero.get(); status.hero = `${h.heroId}: ${h.position} (${SPACE_LABEL(spaceAt(h.position))})`; });
    folder.add({ run: () => t.hero.stepForward() }, 'run').name('Step forward');
    folder.add({ run: () => t.hero.stepBack() }, 'run').name('Step back');
    const target = { index: 0 };
    folder.add(target, 'index', 0, TRACK_SPACES, 1).name('Target space');
    folder.add({ run: () => t.hero.moveTo(target.index) }, 'run').name('Move to target');
    folder.add({ run: () => t.hero.reset() }, 'run').name('Reset hero position');

    // Hero miniature (8.5b).
    const hc = config.tabletop.hero;
    const pick = { hero: heroMiniature.heroId };
    onUpdate(() => { pick.hero = resolveHero(t.hero.get().heroId).id; });
    folder.add(pick, 'hero', Object.fromEntries(HERO_DEFINITIONS.map((h) => [h.name, h.id]))).name('Switch hero').listen()
      .onChange((id) => t.hero.setHero(id));
    folder.add({ run: () => t.hero.setHero(heroMiniature.nextHeroId()) }, 'run').name('Next hero');
    const mini = folder.addFolder('Miniature look');
    mini.add(hc, 'materialMode', ['wood', 'metal']).name('Material').onChange(onChange);
    mini.add(hc, 'metalPreset', ['pewter', 'bronze']).name('Metal').onChange(onChange);
    mini.add(hc, 'height', 0.15, 0.6, 0.01).name('Height').onChange(onChange);
    mini.add(hc, 'imperfection', -1, 1, 0.01).name('Imperfection (-1 = global)').onChange(onChange);
    mini.add({ run: () => { hc.seedOffset += 1; onChange(); } }, 'run').name('Regenerate seed');
    mini.addColor(hc.wood, 'color').name('Wood colour').onChange(onChange);
    mini.add(hc.wood, 'recess', 0, 1, 0.01).name('Wood: dark recesses').onChange(onChange);
    mini.add(hc.wood, 'polish', 0, 1, 0.01).name('Wood: polished tops').onChange(onChange);
    mini.add(hc.wood, 'roughness', 0.2, 1, 0.01).name('Wood: roughness').onChange(onChange);
    mini.add(hc.metal, 'recess', 0, 1, 0.01).name('Metal: dark recesses').onChange(onChange);
    mini.add(hc.metal, 'wear', 0, 1, 0.01).name('Metal: worn edges').onChange(onChange);
    mini.add(hc.metal, 'roughness', 0.1, 1, 0.01).name('Metal: roughness').onChange(onChange);
    mini.add(hc, 'inspectScale', 1, 5, 0.1).name('Inspect enlargement').onChange(onChange);
    const motion = folder.addFolder('Miniature movement');
    const m = hc.motion;
    motion.add(m, 'style', { Hop: 'hop', Slide: 'slide', 'Picked up by hand': 'hand' }).name('Style').onChange(onChange);
    motion.add(m, 'stepDuration', 0.1, 1.5, 0.01).name('Step time (s)').onChange(onChange);
    motion.add(m, 'hopHeight', 0, 0.5, 0.01).name('Hop height').onChange(onChange);
    motion.add(m, 'tilt', 0, 30, 1).name('Lean (deg)').onChange(onChange);
    motion.add(m, 'turnDuration', 0, 0.5, 0.01).name('Turn time (s)').onChange(onChange);
    motion.add(m, 'settleDepth', 0, 0.05, 0.001).name('Landing squash').onChange(onChange);
    motion.add(m, 'settleDuration', 0.02, 0.5, 0.01).name('Landing time (s)').onChange(onChange);
    motion.add(m, 'moveDelay', 0, 0.6, 0.01).name('Delay between hops (s)').onChange(onChange);
    motion.add(m, 'handDuration', 0.2, 2, 0.05).name('By hand: time (s)').onChange(onChange);
    motion.add(m, 'handHeight', 0.1, 1.5, 0.01).name('By hand: lift').onChange(onChange);
    motion.add(m, 'swapLift', 0, 1.5, 0.01).name('Hero switch: lift').onChange(onChange);
    motion.add(m, 'swapDuration', 0.1, 2, 0.05).name('Hero switch: time (s)').onChange(onChange);
    const pulse = motion.addFolder('Rest-area light pulse');
    pulse.addColor(hc.restPulse, 'color').name('Colour').onChange(onChange);
    pulse.add(hc.restPulse, 'intensity', 0, 0.5, 0.005).name('Intensity').onChange(onChange);
    pulse.add(hc.restPulse, 'duration', 0.2, 3, 0.05).name('Time (s)').onChange(onChange);
    pulse.add({ run: () => heroMiniature.pulse(REST_INDICES[0]) }, 'run').name('Preview on rest 1');
    mini.close(); motion.close(); pulse.close();

    // Room track (8.5a). Position of the line: Tabletop Layout > roomTrack (horizontal) or the values below (vertical).
    const track = folder.addFolder('Room track');
    track.add(tr, 'layout', ['horizontal-top', 'vertical-side']).name('Layout').onChange(onChange);
    track.add(tr, 'side', ['left', 'right']).name('Side (vertical only)').onChange(onChange);
    track.add(tr, 'inset', -2, 3, 0.05).name('Inset from edge').onChange(onChange);
    track.add(tr, 'spacing', 0.2, 0.6, 0.01).name('Spacing').onChange(onChange);
    track.add(tr, 'verticalX', 2, 9, 0.05).name('Vertical: distance from centre').onChange(onChange);
    track.add(tr, 'verticalStartZ', -3, 4, 0.05).name('Vertical: start z').onChange(onChange);
    track.add(tr.transition, 'duration', 0, 2, 0.05).name('Layout slide (s)').onChange(onChange);
    const plaque = track.addFolder('Plaques');
    plaque.add(tr.plaque, 'size', 0.12, 0.45, 0.01).name('Size').onChange(onChange);
    plaque.add(tr.plaque, 'height', 0.015, 0.1, 0.005).name('Thickness').onChange(onChange);
    plaque.addColor(tr.wood, 'color').name('Wood (rooms)').onChange(onChange);
    plaque.addColor(tr.wood, 'restColor').name('Wood (rest areas)').onChange(onChange);
    plaque.add(tr.wood, 'roughness', 0.3, 1, 0.01).name('Roughness').onChange(onChange);
    plaque.add(tr.wood, 'carveDepth', 0, 3, 0.05).name('Carving depth').onChange(onChange);
    const visited = track.addFolder('Visited spaces');
    visited.add(tr.visited, 'mode', ['darker', 'notch', 'none']).name('Mark as').onChange(onChange);
    visited.add(tr.visited, 'amount', 0, 0.8, 0.01).name('Darkening').onChange(onChange);
    visited.addColor(tr.visited, 'notchColor').name('Notch colour').onChange(onChange);
    visited.add({ run: () => roomTrack.markVisited(0, TRACK_SPACES) }, 'run').name('Preview: mark all visited');
    visited.add({ run: () => roomTrack.clearVisited() }, 'run').name('Clear visited marks');
    track.add({ note: 'Handmade amount and seed: Tabletop Layout > Handmade look' }, 'note').name('Note').disable();
    plaque.close(); visited.close(); track.close();
    return folder;
  },
};

export const relicsSection = {
  id: 'relicTokens',
  build({ gui, config, tabletop: t, onChange, onUpdate }) {
    const folder = gui.addFolder('Relic Tokens');
    const cfg = config.tabletop.relics;
    const status = { slots: '', selected: '' };
    folder.add(status, 'slots').name('Board').listen().disable();
    folder.add(status, 'selected').name('Selected').listen().disable();
    onUpdate(() => {
      const r = t.relics.get();
      status.slots = r.slots.map((id) => id ?? '-').join(' ');
      status.selected = r.selected ?? 'none';
    });
    const ids = RELIC_DEFINITIONS.map((d) => d.id);
    const input = { relicId: ids[0] };
    folder.add(input, 'relicId', ids).name('Relic');
    folder.add({ run: () => t.relics.add(input.relicId) }, 'run').name('Add');
    folder.add({ run: () => t.relics.remove(input.relicId) }, 'run').name('Remove');
    folder.add({ run: () => t.relics.select(input.relicId) }, 'run').name('Select (inspect)');
    folder.add({ run: () => t.relics.deselect() }, 'run').name('Deselect');
    // The next definition not on the board yet; once all 9 are placed this tries a 10th, which is refused (board shakes).
    folder.add({ run: () => {
      const onBoard = t.relics.get().slots;
      t.relics.add(ids.find((id) => !onBoard.includes(id)) ?? `extra-${Date.now() % 1000}`);
    } }, 'run').name('Add next (10th = full test)');
    folder.add({ run: () => {
      const onBoard = t.relics.get().slots.filter(Boolean);
      if (onBoard.length) t.relics.remove(onBoard[Math.floor(Math.random() * onBoard.length)]);
    } }, 'run').name('Remove random');
    folder.add({ run: () => t.relics.clear() }, 'run').name('Clear all');
    folder.add(cfg, 'allowDuplicates').name('Allow duplicates (on reset)').onChange(onChange);
    folder.add(cfg, 'compactAfterRemoval').name('Compact after removal').onChange(onChange);
    folder.add({ run: () => t.relics.reset() }, 'run').name('Reset relics');

    // Look settings: the board view rebuilds itself when any of these change.
    const mat = folder.addFolder('Token material');
    mat.add(cfg, 'materialMode', ['perRelic', 'wood', 'metal']).name('Material (all)').onChange(onChange);
    mat.add(cfg, 'metalPreset', Object.keys(METAL_PRESETS)).name('Default metal').onChange(onChange);
    mat.addColor(cfg.wood, 'color').name('Wood colour').onChange(onChange);
    mat.add(cfg.wood, 'roughness', 0.3, 1, 0.01).name('Wood roughness').onChange(onChange);
    mat.add(cfg.wood, 'grime', 0, 1, 0.01).name('Wood grime').onChange(onChange);
    mat.add(cfg.wood, 'wear', 0, 1, 0.01).name('Wood worn edges').onChange(onChange);
    mat.add(cfg.metal, 'roughness', 0.05, 1, 0.01).name('Metal roughness').onChange(onChange);
    mat.add(cfg.metal, 'patina', 0, 1, 0.01).name('Metal patina').onChange(onChange);
    mat.add(cfg.metal, 'wear', 0, 1, 0.01).name('Metal worn high points').onChange(onChange);
    mat.add(cfg.icon, 'depth', 0, 3, 0.05).name('Carving depth').onChange(onChange);
    mat.add(cfg.icon, 'grime', 0, 1, 0.01).name('Carving grime').onChange(onChange);
    mat.add(cfg.icon, 'wobble', 0, 1, 0.01).name('Imported icon wobble').onChange(onChange);
    mat.close();

    const tok = folder.addFolder('Token shape');
    tok.add(cfg.token, 'diameter', 0.2, 0.45, 0.005).onChange(onChange);
    tok.add(cfg.token, 'thickness', 0.02, 0.12, 0.002).onChange(onChange);
    tok.add(cfg.token, 'bevel', 0, 0.03, 0.001).onChange(onChange);
    tok.add(cfg.token, 'imperfection', -1, 1, 0.01).name('Imperfection (-1 = global)').onChange(onChange);
    tok.add(cfg.token, 'chipCount', 0, 8, 1).name('Edge chips').onChange(onChange);
    tok.add(cfg.token, 'chipSize', 0.02, 0.3, 0.01).name('Chip size').onChange(onChange);
    tok.add(cfg, 'inspectScale', 1, 5, 0.1).name('Inspect enlargement').onChange(onChange);
    tok.close();

    const board = folder.addFolder('Board (position: Tabletop Layout > relicBoard)');
    board.add(cfg.board, 'slotSpacing', 0.3, 0.6, 0.005).name('Slot spacing').onChange(onChange);
    board.add(cfg.board, 'margin', 0.03, 0.3, 0.005).onChange(onChange);
    board.add(cfg.board, 'height', 0.04, 0.2, 0.005).onChange(onChange);
    board.add(cfg.board, 'hollowDepth', 0.005, 0.05, 0.001).name('Hollow depth').onChange(onChange);
    board.add(cfg.board, 'hollowClearance', 0.005, 0.06, 0.001).name('Hollow clearance').onChange(onChange);
    board.add(cfg.board, 'irregularity', 0, 1, 0.01).name('Hand-carved irregularity').onChange(onChange);
    board.addColor(cfg.board, 'color').onChange(onChange);
    board.add(cfg.board, 'roughness', 0.3, 1, 0.01).onChange(onChange);
    board.add(cfg.board, 'grime', 0, 1, 0.01).name('Hollow grime').onChange(onChange);
    board.close();

    const motion = folder.addFolder('Token motion');
    motion.add(cfg.motion, 'duration', 0.2, 2, 0.05).name('Arc duration (s)').onChange(onChange);
    motion.add(cfg.motion, 'arcHeight', 0, 2, 0.05).name('Arc height').onChange(onChange);
    motion.add(cfg.motion, 'settleDepth', 0, 0.04, 0.001).name('Settle dip').onChange(onChange);
    motion.add(cfg.motion, 'settleDuration', 0.05, 0.5, 0.01).name('Settle time (s)').onChange(onChange);
    motion.add(cfg.motion, 'removeLift', 0, 0.6, 0.01).name('Lift before leaving').onChange(onChange);
    motion.add(cfg.motion, 'stagger', 0, 0.5, 0.01).name('Clear stagger (s)').onChange(onChange);
    motion.add(cfg.motion, 'shakeAmount', 0, 0.1, 0.001).name('Full: shake amount').onChange(onChange);
    motion.add(cfg.motion, 'shakeDuration', 0.1, 1, 0.01).name('Full: shake time (s)').onChange(onChange);
    motion.close();
    return folder;
  },
};

export const tabletopSections = [layoutSection, lifeSection, gemAppearanceSection, heroSection, relicsSection];
