// Persistent store for imported images (the "blobs"), kept in IndexedDB.
// IndexedDB is the browser's built-in database; unlike localStorage it can hold
// binary files. Only this store touches it. Other code refers to an image by its
// asset id (a short string), and that id is what localStorage/skins will save later.
//
// Rules: no method throws. Failures come back as { error: { code, message } } with
// code one of: 'unsupported-type' | 'too-large' | 'quota' | 'unavailable' | 'not-found'
// | 'failed'. Nothing here knows about three.js, cards, dice or the table.

export const ALLOWED_TYPES = ['image/png', 'image/webp', 'image/jpeg'];
export const MAX_FILE_BYTES = 8 * 1024 * 1024; // per image; a 2048 px PNG is usually 2-6 MB

const DB_NAME = 'tabletop-sandbox-assets';
const STORE = 'assets';

const fail = (code, message) => ({ error: { code, message } });

function classify(err) {
  const name = err?.name ?? '';
  if (name === 'QuotaExceededError') return fail('quota', 'Browser storage is full. Remove some imported images and try again.');
  return fail('failed', err?.message ?? String(err));
}

// ---- Backends: { put(record), get(id), getAll(), remove(id), clear() }, all async ----

export function createMemoryBackend() {
  const map = new Map();
  return {
    async put(rec) { map.set(rec.id, rec); },
    async get(id) { return map.get(id) ?? null; },
    async getAll() { return [...map.values()]; },
    async remove(id) { return map.delete(id); },
    async clear() { map.clear(); },
  };
}

export function createIndexedDbBackend(idb = globalThis.indexedDB) {
  if (!idb) return null;
  let dbPromise = null;
  const open = () => (dbPromise ??= new Promise((resolve, reject) => {
    const req = idb.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  }));
  // Run one request in its own transaction; resolve with the request result once the
  // transaction has committed (so a quota error on commit is reported, not lost).
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error);
      tx.onabort = () => reject(tx.error ?? req.error);
    });
  };
  return {
    put: (rec) => run('readwrite', (s) => s.put(rec)),
    get: async (id) => (await run('readonly', (s) => s.get(id))) ?? null,
    getAll: () => run('readonly', (s) => s.getAll()),
    remove: (id) => run('readwrite', (s) => s.delete(id)),
    clear: () => run('readwrite', (s) => s.clear()),
  };
}

function newId() {
  const rnd = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `asset-${rnd}`;
}

// What the rest of the app may see about an asset (never the blob itself).
const toMeta = ({ id, name, type, size, createdAt }) => ({ id, name, type, size, createdAt, origin: 'imported' });

export class AssetStore {
  // backend = null means "no storage available": every call answers { error: 'unavailable' }.
  constructor({ backend = createIndexedDbBackend(), maxBytes = MAX_FILE_BYTES } = {}) {
    this.backend = backend;
    this.maxBytes = maxBytes;
  }

  get available() { return this.backend !== null; }

  // Validate and store one image. Resolves { id, meta } or { error }.
  async add(file, { name } = {}) {
    if (!this.backend) return fail('unavailable', 'Browser storage is not available.');
    if (!file || !ALLOWED_TYPES.includes(file.type)) return fail('unsupported-type', 'Only PNG, WebP and JPEG images are accepted.');
    if (file.size > this.maxBytes) return fail('too-large', `Image is larger than ${Math.round(this.maxBytes / 1048576)} MB.`);
    const record = {
      id: newId(),
      name: String(name ?? file.name ?? 'image').slice(0, 120),
      type: file.type,
      size: file.size,
      createdAt: Date.now(),
      blob: file,
    };
    try {
      await this.backend.put(record);
      return { id: record.id, meta: toMeta(record) };
    } catch (err) {
      return classify(err);
    }
  }

  // The stored image as a File whose name is its asset id and whose date is its creation
  // time, so AssetManager.keyFor() gives every stored asset its own cache key.
  // Resolves { file, meta } or { error: not-found }.
  async getFile(id) {
    if (!this.backend) return fail('unavailable', 'Browser storage is not available.');
    try {
      const rec = await this.backend.get(id);
      if (!rec) return fail('not-found', `No stored image with id "${id}".`);
      const file = typeof File === 'function'
        ? new File([rec.blob], rec.id, { type: rec.type, lastModified: rec.createdAt })
        : rec.blob;
      return { file, meta: toMeta(rec) };
    } catch (err) {
      return classify(err);
    }
  }

  async has(id) {
    if (!this.backend) return false;
    try { return (await this.backend.get(id)) !== null; } catch { return false; }
  }

  // Metadata of every stored image, oldest first. Resolves an array ([] on failure).
  async list() {
    if (!this.backend) return [];
    try {
      return (await this.backend.getAll()).map(toMeta).sort((a, b) => a.createdAt - b.createdAt);
    } catch {
      return [];
    }
  }

  // Delete one image. Resolves true if it existed. Unknown ids are not an error.
  async remove(id) {
    if (!this.backend) return false;
    try {
      const existed = (await this.backend.get(id)) !== null;
      await this.backend.remove(id);
      return existed;
    } catch {
      return false;
    }
  }

  // Delete stored images that nothing refers to. `inUse` is a Set/array of asset ids that
  // skins or settings still reference. Resolves the ids that were removed.
  async removeUnused(inUse) {
    const keep = new Set(inUse);
    const removed = [];
    for (const meta of await this.list()) {
      if (!keep.has(meta.id) && (await this.remove(meta.id))) removed.push(meta.id);
    }
    return removed;
  }

  // Delete everything. The UI must confirm with the user before calling this.
  async clear() {
    if (!this.backend) return false;
    try { await this.backend.clear(); return true; } catch { return false; }
  }

  // Total stored bytes (sum of image sizes) and the browser's quota estimate when known.
  // The quota is an estimate from the browser, never exact.
  async usage() {
    const items = await this.list();
    const bytes = items.reduce((n, m) => n + m.size, 0);
    let quota = null;
    try { quota = (await globalThis.navigator?.storage?.estimate?.())?.quota ?? null; } catch { /* unknown */ }
    return { count: items.length, bytes, quotaEstimate: quota };
  }
}
