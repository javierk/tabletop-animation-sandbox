// Asset Playground: a plain HTML/CSS panel (left side, next to the lil-gui panel on the right).
// It only calls the public Tabletop API; it never touches geometry, animation or physics.
// Images are imported into the browser's IndexedDB (no upload anywhere) and then picked from a library.

import { cardIdFromFilename } from '../objects/pokerDeck.js';
import { RELIC_DEFINITIONS, METAL_PRESETS } from '../tabletop/relicDefinitions.js';

const MAX_SIDE = 8192; // refuse absurdly large images (GPU memory)
const CARD_RATIO = 63 / 88;

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) node.append(k);
  return node;
};

const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// Decode once to learn the size; also proves the file really is an image.
async function readDimensions(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class AssetPlayground {
  constructor({ tabletop, controller, gui = null }) {
    this.tabletop = tabletop;
    this.controller = controller;
    this.gui = gui;
    this.library = []; // metadata of imported assets
    this.thumbs = new Map(); // id -> object URL (revoked on refresh)
    this.pickers = new Set(); // functions that refill every asset dropdown
    this.uiHidden = false;
    this._build();
    this.refreshLibrary();
  }

  // ---------- skeleton ----------
  _build() {
    this.root = el('div', { className: 'ap-root' });
    this.toggleBtn = el('button', { className: 'ap-toggle', textContent: 'Assets', title: 'Open / close the Asset Playground' });
    this.hideBtn = el('button', { className: 'ap-hide', textContent: 'Hide UI', title: 'Hide / show all panels (U)' });
    this.body = el('div', { className: 'ap-body' });
    this.status = el('div', { className: 'ap-status' });

    this.tabs = {};
    const tabBar = el('div', { className: 'ap-tabs' });
    this.pages = {};
    const defs = { Card: () => this._cardTab(), Dice: () => this._diceTab(), Table: () => this._tableTab(), Relics: () => this._relicTab(), General: () => this._generalTab() };
    for (const [name, make] of Object.entries(defs)) {
      this.pages[name] = make();
      this.pages[name].hidden = true;
      this.tabs[name] = el('button', { textContent: name, onclick: () => this._showTab(name) });
      tabBar.append(this.tabs[name]);
    }
    this.body.append(this._intake(), tabBar, ...Object.values(this.pages), this.status);
    this.body.hidden = true;
    this.root.append(this.toggleBtn, this.body);
    document.body.append(this.root, this.hideBtn);
    this._showTab('Card');

    this.toggleBtn.onclick = () => { this.body.hidden = !this.body.hidden; };
    this.hideBtn.onclick = () => this.toggleUI();
    // Keep panel interaction away from the tabletop (same idea as the lil-gui panel).
    for (const type of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) {
      this.root.addEventListener(type, (e) => e.stopPropagation());
    }
    this._onKey = (e) => {
      if (e.key.toLowerCase() !== 'u' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
      this.toggleUI();
    };
    window.addEventListener('keydown', this._onKey);
  }

  _showTab(name) {
    for (const [n, page] of Object.entries(this.pages)) {
      page.hidden = n !== name;
      this.tabs[n].classList.toggle('active', n === name);
    }
  }

  // Hide-all-UI: both panels; the small button stays so the UI can come back.
  toggleUI() {
    this.uiHidden = !this.uiHidden;
    this.root.style.display = this.uiHidden ? 'none' : '';
    if (this.gui) this.gui.domElement.style.display = this.uiHidden ? 'none' : '';
    this.hideBtn.textContent = this.uiHidden ? 'Show UI' : 'Hide UI';
    this.hideBtn.classList.toggle('faded', this.uiHidden);
  }

  say(text, isError = false) {
    this.status.textContent = text;
    this.status.classList.toggle('error', isError);
  }

  // ---------- import (file picker + drag and drop) ----------
  _intake() {
    const input = el('input', { type: 'file', accept: 'image/png,image/webp,image/jpeg', multiple: true, hidden: true });
    input.onchange = () => { this.importFiles([...input.files]); input.value = ''; };
    const zone = el('div', { className: 'ap-drop', textContent: 'Drop images here or click to choose (PNG, WebP, JPEG)' });
    zone.onclick = () => input.click();
    zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('over'); };
    zone.ondragleave = () => zone.classList.remove('over');
    zone.ondrop = (e) => {
      e.preventDefault();
      zone.classList.remove('over');
      this.importFiles([...e.dataTransfer.files]);
    };
    return el('div', {}, zone, input);
  }

  // Validates, stores in IndexedDB, reports each file. Resolves the refs that were imported.
  async importFiles(files) {
    const refs = [];
    const notes = [];
    for (const file of files) {
      const dim = await readDimensions(file);
      if (!dim) { notes.push(`${file.name}: not a readable image`); continue; }
      if (dim.width > MAX_SIDE || dim.height > MAX_SIDE) { notes.push(`${file.name}: ${dim.width}x${dim.height} is over ${MAX_SIDE}px`); continue; }
      const res = await this.tabletop.importAsset(file);
      if (res.error) { notes.push(`${file.name}: ${res.error.message}`); continue; }
      refs.push(res.ref);
      const ratio = dim.width / dim.height;
      let hint = '';
      if (Math.abs(ratio - CARD_RATIO) / CARD_RATIO > 0.05) hint = ' (not 63:88: cards will crop or letterbox)';
      if (Math.abs(ratio - 1) > 0.02) hint += ' (not square: dice faces will crop)';
      notes.push(`${file.name}: imported ${dim.width}x${dim.height}, ${fmtBytes(file.size)}${hint}`);
    }
    await this.refreshLibrary();
    this.say(notes.join('\n') || 'Nothing to import.', refs.length === 0);
    return refs;
  }

  // ---------- library ----------
  async refreshLibrary() {
    this.library = await this.tabletop.assetStore?.list() ?? [];
    for (const url of this.thumbs.values()) URL.revokeObjectURL(url);
    this.thumbs.clear();
    for (const meta of this.library) {
      const res = await this.tabletop.assetStore.getFile(meta.id);
      if (!res.error) this.thumbs.set(meta.id, URL.createObjectURL(res.file));
    }
    for (const refill of this.pickers) refill();
    this._renderLibrary?.();
  }

  // A dropdown of imported images + "Use" button + preview. onUse(ref) gets 'asset:<id>'.
  _assetPicker(label, onUse) {
    const select = el('select');
    const preview = el('img', { className: 'ap-preview', alt: '' });
    const refill = () => {
      const keep = select.value;
      select.replaceChildren(el('option', { value: '', textContent: this.library.length ? '- choose an image -' : '- no imported images -' }));
      for (const m of this.library) select.append(el('option', { value: m.id, textContent: `${m.name} (${fmtBytes(m.size)})` }));
      select.value = [...select.options].some((o) => o.value === keep) ? keep : '';
      showPreview();
    };
    const showPreview = () => {
      const url = this.thumbs.get(select.value);
      preview.src = url ?? '';
      preview.style.visibility = url ? 'visible' : 'hidden';
    };
    select.onchange = showPreview;
    const use = el('button', { textContent: 'Use', onclick: async () => {
      if (!select.value) { this.say('Choose an imported image first.', true); return; }
      onUse(`asset:${select.value}`);
    } });
    this.pickers.add(refill);
    refill();
    return el('div', { className: 'ap-row' }, el('label', { textContent: label }), select, use, preview);
  }

  async _report(promise, okText) {
    const result = await promise;
    const ok = result === true || (typeof result === 'number' && result > 0);
    this.say(ok ? okText : 'Could not apply that image (it failed to load, or a newer request replaced it).', !ok);
  }

  // ---------- small control builders ----------
  _slider(label, { min, max, step, value }, onInput) {
    const out = el('span', { className: 'ap-val', textContent: String(value) });
    const input = el('input', { type: 'range', min, max, step, value });
    input.oninput = () => { out.textContent = input.value; onInput(parseFloat(input.value)); };
    const row = el('div', { className: 'ap-row' }, el('label', { textContent: label }), input, out);
    row.reset = (v) => { input.value = v; out.textContent = String(v); };
    return row;
  }

  _filterSelect(category) {
    const select = el('select', {}, el('option', { value: 'illustrated', textContent: 'Illustrated (smooth)' }), el('option', { value: 'pixel', textContent: 'Pixel art (crisp)' }));
    select.value = this.controller[{ cards: 'cardAppearance', dice: 'diceAppearance', table: 'tableAppearance' }[category]].filterPreset;
    select.onchange = async () => {
      await this.tabletop.setFilterPreset(category, select.value);
      this.say(`${category}: ${select.value} filtering`);
    };
    return el('div', { className: 'ap-row' }, el('label', { textContent: 'Filtering' }), select);
  }

  // ---------- Card tab ----------
  _cardTab() {
    const page = el('div', { className: 'ap-page' });
    const target = el('select');
    const fill = () => {
      target.replaceChildren(
        el('option', { value: 'allBacks', textContent: 'All card backs (and new cards)' }),
        el('option', { value: 'deckBack', textContent: 'Backs of cards in the deck' }),
      );
      this.controller.cards.forEach((c, i) => {
        target.append(el('option', { value: `front:${i}`, textContent: `Card ${c.id} front` }));
        target.append(el('option', { value: `back:${i}`, textContent: `Card ${c.id} back` }));
      });
    };
    fill();
    page.append(this._deckFrontsImport());
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Apply to' }), target));
    page.append(this._assetPicker('Image', (ref) => {
      const t = target.value;
      if (t === 'allBacks') return this._report(this.tabletop.setAllCardBacks(ref), 'Back applied to all cards.');
      if (t === 'deckBack') return this._report(this.tabletop.setDeckBack(ref), 'Back applied to the deck.');
      const [side, index] = t.split(':');
      const id = this.controller.cards[Number(index)].id;
      const fn = side === 'front' ? 'setCardFront' : 'setCardBack';
      return this._report(this.tabletop[fn](id, ref), `Card ${id} ${side} applied.`);
    }));

    const fit = el('select', {}, ...['cover', 'contain', 'stretch'].map((m) => el('option', { value: m, textContent: m })));
    fit.value = this.controller.cardAppearance.fit;
    fit.onchange = () => { this.tabletop.setCardFit(fit.value); this.say(`Fit: ${fit.value}`); };
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Fit' }), fit));
    page.append(this._filterSelect('cards'));

    // Edge look of one card
    const edgeCard = el('select', {}, ...this.controller.cards.map((c, i) => el('option', { value: i, textContent: `Card ${c.id}` })));
    const color = el('input', { type: 'color', value: '#e8dcc0' });
    let rough = 0.8;
    let metal = 0;
    const applyEdge = () => this.tabletop.setCardEdge(this.controller.cards[Number(edgeCard.value)].id, { color: color.value, roughness: rough, metalness: metal });
    color.oninput = applyEdge;
    page.append(
      el('h4', { textContent: 'Card edge (per card)' }),
      el('div', { className: 'ap-row' }, el('label', { textContent: 'Card' }), edgeCard, color),
      this._slider('Roughness', { min: 0, max: 1, step: 0.05, value: rough }, (v) => { rough = v; applyEdge(); }),
      this._slider('Metalness', { min: 0, max: 1, step: 0.05, value: metal }, (v) => { metal = v; applyEdge(); }),
    );
    page.append(el('button', { textContent: 'Restore procedural cards', onclick: async () => {
      await this.tabletop.restoreCardAppearance();
      this.say('Cards are procedural again.');
    } }));
    return page;
  }

  // Bulk import: files named <number>_<suit>_01.png (11=J, 12=Q, 13=K, 14=A) become the fronts of the
  // matching cards. The back is NOT touched (use "All card backs" below; default art if never set).
  _deckFrontsImport() {
    const input = el('input', { type: 'file', accept: 'image/png,image/webp,image/jpeg', multiple: true, hidden: true });
    const zone = el('div', { className: 'ap-drop', textContent: 'Deck fronts: drop all card images here (e.g. 11_spades_01.png) or click' });
    input.onchange = () => { this.importDeckFronts([...input.files]); input.value = ''; };
    zone.onclick = () => input.click();
    zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('over'); };
    zone.ondragleave = () => zone.classList.remove('over');
    zone.ondrop = (e) => { e.preventDefault(); zone.classList.remove('over'); this.importDeckFronts([...e.dataTransfer.files]); };
    return el('div', {}, zone, input);
  }

  // Resolves { applied, skipped: [names], missing: [card ids with no file], failed: [names] }.
  async importDeckFronts(files) {
    const byCard = new Map(); // card id -> file (a later duplicate replaces an earlier one)
    const skipped = [];
    for (const file of files) {
      const id = cardIdFromFilename(file.name);
      if (id && this.controller.cardById(id)) byCard.set(id, file); else skipped.push(file.name);
    }
    const failed = [];
    let applied = 0;
    let n = 0;
    for (const [id, file] of byCard) {
      this.say(`Importing deck fronts... ${++n} / ${byCard.size}`);
      const dim = await readDimensions(file);
      if (!dim || dim.width > MAX_SIDE || dim.height > MAX_SIDE) { failed.push(file.name); continue; }
      const res = await this.tabletop.importAsset(file);
      if (res.error) { failed.push(`${file.name} (${res.error.message})`); continue; }
      if (await this.tabletop.setCardFront(id, res.ref)) applied++; else failed.push(file.name);
    }
    const missing = this.controller.cards.filter((c) => !byCard.has(c.id)).map((c) => c.id);
    await this.refreshLibrary();
    const lines = [`${applied} of ${this.controller.cards.length} card fronts applied.`];
    if (missing.length) lines.push(`No file for ${missing.length}: ${missing.join(', ')}`);
    if (skipped.length) lines.push(`Skipped (name not recognised): ${skipped.join(', ')}`);
    if (failed.length) lines.push(`Failed: ${failed.join(', ')}`);
    this.say(lines.join('\n'), applied === 0 || failed.length > 0);
    return { applied, skipped, missing, failed };
  }

  // ---------- Dice tab ----------
  _diceTab() {
    const page = el('div', { className: 'ap-page' });
    page.append(el('div', { className: 'ap-note', textContent: 'A face picture shows on every die. Faces are chosen by value (1-6), not by position.' }));
    const sliders = [];
    for (let v = 1; v <= 6; v++) {
      const box = el('details', { className: 'ap-face' }, el('summary', { textContent: `Face ${v}` }));
      box.append(this._assetPicker('Image', (ref) => this._report(this.tabletop.setDiceFace(v, ref), `Face ${v} applied.`)));
      const mk = (label, key, min, max, step, def) => {
        const s = this._slider(label, { min, max, step, value: def }, (val) => this.tabletop.setDiceSymbol(v, { [key]: val }));
        s.defaults = def;
        sliders.push([s, def]);
        return s;
      };
      box.append(mk('Rotation', 'rotation', -180, 180, 1, 0), mk('Scale', 'scale', 0.3, 2, 0.05, 1), mk('Offset X', 'offsetX', -0.5, 0.5, 0.01, 0), mk('Offset Y', 'offsetY', -0.5, 0.5, 0.01, 0));
      page.append(box);
    }
    const inspector = el('input', { type: 'checkbox' });
    inspector.onchange = async () => {
      await this.tabletop.inspectDiceFaces(inspector.checked);
      this.say(inspector.checked ? 'Inspector on: faces tinted 1 red ... 6 purple.' : 'Inspector off.');
    };
    page.append(this._filterSelect('dice'));
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Face inspector (dev)' }), inspector));
    page.append(el('button', { textContent: 'Restore procedural dice', onclick: async () => {
      await this.tabletop.restoreDiceAppearance();
      for (const [s, def] of sliders) s.reset(def);
      this.say('Dice are procedural again.');
    } }));
    return page;
  }

  // ---------- Relics tab (M8.4) ----------
  _relicTab() {
    const page = el('div', { className: 'ap-page' });
    page.append(el('div', { className: 'ap-note', textContent: 'Icon: a black drawing on a transparent PNG. It is carved into the token (recess, grime, bump). Wobble strength: debug panel > Relic Tokens > Token material.' }));
    const relic = el('select');
    for (const d of RELIC_DEFINITIONS) relic.append(el('option', { value: d.id, textContent: d.name }));
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Relic' }), relic));
    page.append(this._assetPicker('Icon', (ref) => this._report(this.tabletop.setRelicIcon(relic.value, ref), 'Relic icon applied.')));
    page.append(el('button', { textContent: 'Use built-in icon', onclick: () => { this.tabletop.clearRelicIcon(relic.value); this.say('Built-in icon restored.'); } }));

    const material = el('select');
    for (const [v, t] of [['', 'as defined'], ['wood', 'old wood'], ['metal', 'old metal']]) material.append(el('option', { value: v, textContent: t }));
    const preset = el('select');
    for (const [v, t] of [['', 'default'], ...Object.keys(METAL_PRESETS).map((k) => [k, k])]) preset.append(el('option', { value: v, textContent: t }));
    const showSaved = () => {
      const look = this.tabletop.getRelicLook(relic.value);
      material.value = look.material ?? '';
      preset.value = look.metalPreset ?? '';
    };
    const applyMaterial = () => this.tabletop.setRelicMaterial(relic.value, { material: material.value || null, metalPreset: preset.value || null });
    material.onchange = applyMaterial;
    preset.onchange = applyMaterial;
    relic.onchange = showSaved;
    showSaved();
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Material' }), material));
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Metal' }), preset));
    page.append(el('button', { textContent: 'Add to board', onclick: async () => {
      const ok = await this.tabletop.relics.add(relic.value);
      this.say(ok ? 'Relic added.' : 'Not added (already on the board, or the board is full).', !ok);
    } }));
    return page;
  }

  // ---------- Table tab ----------
  _tableTab() {
    const page = el('div', { className: 'ap-page' });
    page.append(this._assetPicker('Texture', (ref) => this._report(this.tabletop.setTableTexture(ref), 'Table texture applied.')));
    const t = { repeatX: 1, repeatY: 1, rotation: 0, scale: 1 };
    const sliders = [];
    const mk = (label, key, min, max, step) => {
      const s = this._slider(label, { min, max, step, value: t[key] }, (v) => { t[key] = v; this.tabletop.setTableTransform({ [key]: v }); });
      sliders.push([s, key]);
      return s;
    };
    page.append(mk('Repeat X', 'repeatX', 0.25, 8, 0.05), mk('Repeat Y', 'repeatY', 0.25, 8, 0.05), mk('Scale', 'scale', 0.25, 4, 0.05), mk('Rotation', 'rotation', -180, 180, 1));
    const tint = el('input', { type: 'color', value: '#ffffff' });
    tint.oninput = () => this.tabletop.setTableMaterial({ tint: tint.value });
    const mat = { roughness: 0.8, metalness: 0 };
    const roughS = this._slider('Roughness', { min: 0, max: 1, step: 0.05, value: mat.roughness }, (v) => this.tabletop.setTableMaterial({ roughness: v }));
    const metalS = this._slider('Metalness', { min: 0, max: 1, step: 0.05, value: mat.metalness }, (v) => this.tabletop.setTableMaterial({ metalness: v }));
    page.append(el('div', { className: 'ap-row' }, el('label', { textContent: 'Tint' }), tint), roughS, metalS, this._filterSelect('table'));
    page.append(el('button', { textContent: 'Restore procedural table', onclick: async () => {
      await this.tabletop.restoreTableAppearance();
      Object.assign(t, { repeatX: 1, repeatY: 1, rotation: 0, scale: 1 });
      for (const [s, key] of sliders) s.reset(t[key]);
      tint.value = '#ffffff';
      roughS.reset(mat.roughness);
      metalS.reset(mat.metalness);
      this.say('Table is procedural again.');
    } }));
    return page;
  }

  // ---------- General tab ----------
  _generalTab() {
    const page = el('div', { className: 'ap-page' });
    const libList = el('div', { className: 'ap-list' });
    const usage = el('div', { className: 'ap-note' });
    const skinList = el('div', { className: 'ap-list' });
    const skinName = el('input', { type: 'text', placeholder: 'Skin name', maxLength: 60 });
    const skinFile = el('input', { type: 'file', accept: 'application/json,.json', hidden: true });

    this._renderLibrary = async () => {
      libList.replaceChildren();
      for (const m of this.library) {
        const img = el('img', { className: 'ap-thumb', src: this.thumbs.get(m.id) ?? '', alt: '' });
        const del = el('button', { textContent: 'Remove', onclick: async () => {
          await this.tabletop.removeAsset(m.id);
          await this.refreshLibrary();
          this.say(`Removed ${m.name}; anything using it is procedural again.`);
        } });
        libList.append(el('div', { className: 'ap-item' }, img, el('span', { textContent: `${m.name} (${fmtBytes(m.size)}, imported)` }), del));
      }
      if (!this.library.length) libList.append(el('div', { className: 'ap-note', textContent: 'No imported images. Built-in art is procedural.' }));
      const u = await this.tabletop.assetStore?.usage();
      usage.textContent = u ? `${u.count} image(s), ${fmtBytes(u.bytes)} stored in this browser.` : 'Browser storage unavailable.';
      renderSkins();
    };

    const renderSkins = () => {
      skinList.replaceChildren();
      for (const s of this.tabletop.listSkins()) {
        const act = (label, fn) => el('button', { textContent: label, onclick: fn });
        skinList.append(el('div', { className: 'ap-item' },
          el('span', { textContent: s.name }),
          act('Apply', async () => {
            const failed = await this.tabletop.applySkin(s.id);
            this.say(failed === false ? 'Skin not found.' : failed ? `Skin applied; ${failed} image(s) were missing (procedural used).` : 'Skin applied.', failed === false);
          }),
          act('Duplicate', () => { this.tabletop.duplicateSkin(s.id); renderSkins(); }),
          act('Rename', () => {
            const n = prompt('New name', s.name);
            if (n && this.tabletop.renameSkin(s.id, n)) renderSkins();
          }),
          act('Export', () => this._download(`${s.name}.skin.json`, this.tabletop.exportSkins([s.id]))),
          act('Delete', () => { if (confirm(`Delete skin "${s.name}"?`)) { this.tabletop.deleteSkin(s.id); renderSkins(); } }),
        ));
      }
      if (!skinList.children.length) skinList.append(el('div', { className: 'ap-note', textContent: 'No saved skins.' }));
    };

    skinFile.onchange = async () => {
      const f = skinFile.files[0];
      skinFile.value = '';
      if (!f) return;
      const res = this.tabletop.importSkins(await f.text());
      this.say(res?.error ? `Import failed: ${res.error}` : 'Skins imported (they reference images by id; missing ones fall back to procedural).', !!res?.error);
      renderSkins();
    };

    page.append(
      el('h4', { textContent: 'Imported images' }), libList, usage,
      el('button', { textContent: 'Delete unused images', onclick: async () => {
        const ids = await this.tabletop.removeUnusedAssets();
        await this.refreshLibrary();
        this.say(`Removed ${ids.length} unused image(s).`);
      } }),
      el('h4', { textContent: 'Skins (saved looks)' }),
      el('div', { className: 'ap-row' }, skinName, el('button', { textContent: 'Save current look', onclick: () => {
        const saved = this.tabletop.saveSkin(skinName.value.trim() || 'My skin');
        this.say(saved ? `Saved skin "${saved.name}".` : 'Could not save the skin.', !saved);
        renderSkins();
      } })),
      skinList,
      el('div', { className: 'ap-row' }, el('button', { textContent: 'Import skins file', onclick: () => skinFile.click() }), skinFile,
        el('button', { textContent: 'Export all', onclick: () => {
          const json = this.tabletop.exportSkins();
          if (json) this._download('skins.json', json);
        } })),
      el('h4', { textContent: 'Reset' }),
      el('button', { textContent: 'Restore default appearance', onclick: async () => {
        await this.tabletop.restoreDefaultAppearance();
        this.say('Cards, dice and table are procedural. Imports and skins are kept.');
      } }),
      el('button', { textContent: 'Clear ALL imported images...', onclick: async () => {
        if (!confirm('Delete every imported image from this browser? Art using them returns to procedural.')) return;
        await this.tabletop.clearImportedAssets({ confirmed: true });
        await this.refreshLibrary();
        this.say('All imported images deleted.');
      } }),
      el('button', { textContent: 'Reset all stored settings...', onclick: async () => {
        if (!confirm('Reset every setting and the saved appearance? Imported images and skins are kept. The page will reload.')) return;
        await this.tabletop.resetAllStoredSettings({ confirmed: true });
        location.reload();
      } }),
    );
    return page;
  }

  _download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
