import { APPEARANCE_VERSION } from './appearancePersistence.js';

// Skins = named snapshots of the saved appearance shape (see appearancePersistence.js): refs and
// settings only, never image bytes. Stored as light JSON in localStorage. Pure logic: the storage
// is injected (any object with getItem/setItem), so it can be tested in Node.
//
// Stored shape: { version: 1, skins: [{ id, name, created, data: <appearance save> }] }
// Export file:  { type: 'tabletop-skins', version: 1, skins: [{ name, data }] }  (references only;
// 'asset:<id>' refs only work on a browser that has those images imported).
export const SKINS_KEY = 'tabletop-sandbox-skins';
export const SKINS_VERSION = 1;
export const SKIN_CATEGORIES = ['cards', 'dice', 'table'];
const MAX_IMPORT_CHARS = 1_000_000;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

// Keeps only the chosen categories of an appearance save (the rest is dropped).
export function pickCategories(data, categories = SKIN_CATEGORIES) {
  const out = { version: APPEARANCE_VERSION };
  for (const c of categories) if (SKIN_CATEGORIES.includes(c) && isObj(data?.[c])) out[c] = clone(data[c]);
  return out;
}

// Every asset ref ('asset:<id>' or URL) a skin's data points at.
export function refsInSkin(data) {
  const refs = new Set();
  const add = (v) => { if (typeof v === 'string') refs.add(v); };
  if (isObj(data?.cards)) { Object.values(data.cards.slots ?? {}).forEach(add); add(data.cards.defaultBack); }
  if (isObj(data?.dice)) Object.values(data.dice.faces ?? {}).forEach(add);
  if (isObj(data?.table)) add(data.table.texture);
  return refs;
}

export class SkinManager {
  constructor({ storage = globalThis.localStorage, key = SKINS_KEY } = {}) {
    this.storage = storage;
    this.key = key;
    this.skins = this._load();
  }

  _load() {
    try {
      const parsed = JSON.parse(this.storage.getItem(this.key));
      if (!isObj(parsed) || parsed.version !== SKINS_VERSION || !Array.isArray(parsed.skins)) return [];
      return parsed.skins.filter((s) => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string' && isObj(s.data));
    } catch {
      return [];
    }
  }

  _persist() {
    try {
      this.storage.setItem(this.key, JSON.stringify({ version: SKINS_VERSION, skins: this.skins }));
      return true;
    } catch (err) {
      console.warn('Could not save skins (storage full or blocked):', err);
      return false;
    }
  }

  _find(idOrName) { return this.skins.find((s) => s.id === idOrName) ?? this.skins.find((s) => s.name === idOrName) ?? null; }

  // Names are unique: "Skin", "Skin 2", "Skin 3" ...
  _uniqueName(base) {
    const name = (String(base ?? '').trim() || 'Skin').slice(0, 60);
    if (!this.skins.some((s) => s.name === name)) return name;
    let n = 2;
    while (this.skins.some((s) => s.name === `${name} ${n}`)) n++;
    return `${name} ${n}`;
  }

  list() { return this.skins.map(({ id, name, created }) => ({ id, name, created })); }
  get(idOrName) { const s = this._find(idOrName); return s ? clone(s.data) : null; }

  // Saves a snapshot under a name. Same name = overwrite that skin. Returns { id, name } or null.
  save(name, data, { overwrite = true } = {}) {
    if (!isObj(data)) return null;
    const trimmed = String(name ?? '').trim().slice(0, 60);
    const existing = trimmed && overwrite ? this._find(trimmed) : null;
    if (existing) {
      existing.data = clone(data);
    } else {
      this.skins.push({ id: `skin-${crypto.randomUUID()}`, name: this._uniqueName(trimmed), created: Date.now(), data: clone(data) });
    }
    const s = existing ?? this.skins[this.skins.length - 1];
    return this._persist() ? { id: s.id, name: s.name } : null;
  }

  duplicate(idOrName) {
    const s = this._find(idOrName);
    return s ? this.save(`${s.name} copy`, s.data, { overwrite: false }) : null;
  }

  rename(idOrName, newName) {
    const s = this._find(idOrName);
    const name = String(newName ?? '').trim().slice(0, 60);
    if (!s || !name || this.skins.some((o) => o !== s && o.name === name)) return false;
    s.name = name;
    return this._persist();
  }

  delete(idOrName) {
    const i = this.skins.findIndex((s) => s === this._find(idOrName));
    if (i < 0) return false;
    this.skins.splice(i, 1);
    return this._persist();
  }

  // Refs used by any saved skin (so "delete unused imports" never removes art a skin needs).
  usedRefs() {
    const all = new Set();
    for (const s of this.skins) for (const r of refsInSkin(s.data)) all.add(r);
    return all;
  }

  // One JSON string with the chosen skins (all if none given).
  exportJson(idsOrNames) {
    const chosen = idsOrNames ? idsOrNames.map((k) => this._find(k)).filter(Boolean) : this.skins;
    return JSON.stringify({ type: 'tabletop-skins', version: SKINS_VERSION, skins: chosen.map((s) => ({ name: s.name, data: s.data })) }, null, 2);
  }

  // Validates the WHOLE text first; nothing is added if anything is wrong.
  // Returns { added: [{id,name}] } or { error: message }.
  importJson(text) {
    if (typeof text !== 'string' || text.length > MAX_IMPORT_CHARS) return { error: 'File is empty or too large.' };
    let parsed;
    try { parsed = JSON.parse(text); } catch { return { error: 'Not valid JSON.' }; }
    if (!isObj(parsed) || parsed.type !== 'tabletop-skins') return { error: 'Not a skins file.' };
    if (parsed.version !== SKINS_VERSION) return { error: `Unsupported skins file version ${parsed.version}.` };
    if (!Array.isArray(parsed.skins)) return { error: 'No skins list in the file.' };
    for (const s of parsed.skins) {
      if (!isObj(s) || typeof s.name !== 'string' || !isObj(s.data) || s.data.version !== APPEARANCE_VERSION) return { error: 'A skin in the file is malformed.' };
    }
    const before = this.skins.length;
    const added = parsed.skins.map((s) => this.save(s.name, pickCategories(s.data), { overwrite: false })).filter(Boolean);
    if (added.length !== parsed.skins.length) { this.skins.length = before; this._persist(); return { error: 'Could not store the skins (storage full?).' }; }
    return { added };
  }
}
