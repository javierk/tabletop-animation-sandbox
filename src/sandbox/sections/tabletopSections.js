import { createRuntimeConfig } from '../../config/index.js';
import { ZONE_NAMES, ZONE_COLORS } from '../../tabletop/zones.js';
import { ZoneOutlines } from '../../tabletop/ZoneOutlines.js';
import { spaceAt, TRACK_SPACES } from '../../tabletop/state/hero.js';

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

export const heroSection = {
  id: 'heroTrack',
  build({ gui, tabletop: t, onUpdate }) {
    const folder = gui.addFolder('Hero & Track');
    const status = { hero: '' };
    folder.add(status, 'hero').name('Hero position').listen().disable();
    onUpdate(() => { const h = t.hero.get(); status.hero = `${h.heroId}: ${h.position} (${SPACE_LABEL(spaceAt(h.position))})`; });
    folder.add({ run: () => t.hero.stepForward() }, 'run').name('Step forward');
    folder.add({ run: () => t.hero.stepBack() }, 'run').name('Step back');
    const target = { index: 0 };
    folder.add(target, 'index', 0, TRACK_SPACES, 1).name('Target space');
    folder.add({ run: () => t.hero.moveTo(target.index) }, 'run').name('Move to target');
    folder.add({ run: () => t.hero.reset() }, 'run').name('Reset hero position');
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
    const input = { relicId: 'relic-1' };
    folder.add(input, 'relicId').name('Relic id');
    folder.add({ run: () => t.relics.add(input.relicId) }, 'run').name('Add');
    folder.add({ run: () => t.relics.remove(input.relicId) }, 'run').name('Remove');
    folder.add({ run: () => t.relics.select(input.relicId) }, 'run').name('Select');
    folder.add({ run: () => t.relics.deselect() }, 'run').name('Deselect');
    folder.add({ run: () => t.relics.clear() }, 'run').name('Clear all');
    folder.add(cfg, 'allowDuplicates').name('Allow duplicates (on reset)').onChange(onChange);
    folder.add({ run: () => t.relics.reset() }, 'run').name('Reset relics');
    return folder;
  },
};

export const tabletopSections = [layoutSection, lifeSection, heroSection, relicsSection];
