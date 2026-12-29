import { refOf } from './sourceRefs.js';

// Saves WHICH art is showing (light refs + settings) in localStorage; never image bytes
// (those live in AssetStore / IndexedDB). Separate key from the config save on purpose:
// per-card art needs dynamic keys, which the fixed-shape config categories do not support.
//
// Saved shape (all parts optional, unknown/mistyped values are ignored on load):
//   { version, cards: { fit, filter, defaultBack, slots: {'<cardId>:<side>': ref}, edges: {<cardId>: {...}} },
//     dice:  { filter, faces: {'1': ref}, symbols: {'1': {rotation,scale,offsetX,offsetY}} },
//     table: { filter, texture: ref, transform: {...}, material: {tint,roughness,metalness} } }
export const APPEARANCE_KEY = 'tabletop-sandbox-appearance';
export const APPEARANCE_VERSION = 1;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v) => typeof v === 'number' && Number.isFinite(v);

// Plain JSON snapshot of the three appearance classes. Pure (no browser APIs).
export function buildAppearanceSave({ cards, dice, table }) {
  const slots = {};
  for (const [k, src] of cards.sources) { const r = refOf(src); if (r) slots[k] = r; }
  const faces = {};
  for (const [v, src] of dice.sources) { const r = refOf(src); if (r) faces[v] = r; }
  const symbols = {};
  for (const [v, s] of dice.symbols) symbols[v] = { ...s };
  const edges = {};
  for (const [id, e] of cards.edges) edges[id] = { ...e };
  const save = {
    version: APPEARANCE_VERSION,
    cards: { fit: cards.fit, filter: cards.filterPreset, slots, edges },
    dice: { filter: dice.filterPreset, faces, symbols },
    table: { filter: table.filterPreset, transform: { ...table.transform }, material: { ...table.table.overrides } },
  };
  const back = refOf(cards.defaultBack);
  if (back) save.cards.defaultBack = back;
  const tex = table.source && refOf(table.source);
  if (tex) save.table.texture = tex;
  return save;
}

// Replays a saved snapshot through the Tabletop API (so every load goes through the normal,
// race-safe path and `asset:<id>` refs are read from the store). Missing assets leave the
// procedural art in place. Never throws. Resolves how many images could not be restored.
export async function applyAppearanceSave(save, tabletop) {
  if (!isObj(save) || save.version !== APPEARANCE_VERSION) return 0;
  const jobs = [];
  let failed = 0;
  const load = (p) => jobs.push(p.then((ok) => { if (!ok) failed++; }, () => { failed++; }));

  const { cards, dice, table } = save;
  // Settings first so the pictures are fitted/filtered as they load.
  if (isObj(cards)) {
    if (typeof cards.fit === 'string') await tabletop.setCardFit(cards.fit);
    if (typeof cards.filter === 'string') await tabletop.setFilterPreset('cards', cards.filter);
    if (isObj(cards.edges)) {
      for (const [id, e] of Object.entries(cards.edges)) if (isObj(e)) await tabletop.setCardEdge(id, e);
    }
    if (isObj(cards.slots)) {
      for (const [k, ref] of Object.entries(cards.slots)) {
        const [id, side] = k.split(':');
        if (typeof ref !== 'string') continue;
        if (side === 'front') load(tabletop.setCardFront(id, ref));
        else if (side === 'back') load(tabletop.setCardBack(id, ref));
      }
    }
    if (typeof cards.defaultBack === 'string') tabletop.controller.cardAppearance.defaultBack = cards.defaultBack;
  }
  if (isObj(dice)) {
    if (typeof dice.filter === 'string') await tabletop.setFilterPreset('dice', dice.filter);
    if (isObj(dice.symbols)) {
      for (const [v, s] of Object.entries(dice.symbols)) {
        if (!isObj(s)) continue;
        const opts = {};
        for (const key of ['rotation', 'scale', 'offsetX', 'offsetY']) if (num(s[key])) opts[key] = s[key];
        await tabletop.setDiceSymbol(Number(v), opts);
      }
    }
    if (isObj(dice.faces)) {
      for (const [v, ref] of Object.entries(dice.faces)) if (typeof ref === 'string') load(tabletop.setDiceFace(Number(v), ref));
    }
  }
  if (isObj(table)) {
    if (typeof table.filter === 'string') await tabletop.setFilterPreset('table', table.filter);
    if (isObj(table.transform)) {
      const t = {};
      for (const key of ['repeatX', 'repeatY', 'rotation', 'scale']) if (num(table.transform[key])) t[key] = table.transform[key];
      await tabletop.setTableTransform(t);
    }
    // The texture first: loading it sets a white tint, which the saved material then overrides.
    if (typeof table.texture === 'string') await tabletop.setTableTexture(table.texture).then((ok) => { if (!ok) failed++; });
    if (isObj(table.material)) {
      const m = {};
      if (typeof table.material.tint === 'string') m.tint = table.material.tint;
      for (const key of ['roughness', 'metalness']) if (num(table.material[key])) m[key] = table.material[key];
      await tabletop.setTableMaterial(m);
    }
  }
  await Promise.all(jobs);
  return failed;
}

export function loadAppearanceSave() {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('Saved appearance ignored (unreadable):', err);
    return null;
  }
}

export function saveAppearance(snapshot) {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(snapshot));
    return true;
  } catch (err) {
    console.warn('Could not save appearance (storage full or blocked):', err);
    return false;
  }
}

export function clearSavedAppearance() {
  try { localStorage.removeItem(APPEARANCE_KEY); } catch { /* storage unavailable */ }
}

// Debounced saver (many changes fire in a row, e.g. applying a whole skin).
// `pause()` stops saving while a saved state is being replayed; `resume()` re-enables it.
export function createAppearanceAutosave(getSnapshot, delay = 400) {
  let timer = 0;
  let paused = false;
  const notify = () => {
    if (paused) return;
    clearTimeout(timer);
    timer = setTimeout(() => saveAppearance(getSnapshot()), delay);
  };
  notify.pause = () => { paused = true; clearTimeout(timer); };
  notify.resume = () => { paused = false; };
  notify.cancel = () => { clearTimeout(timer); };
  return notify;
}
