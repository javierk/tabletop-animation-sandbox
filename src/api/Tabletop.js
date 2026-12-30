import { Emitter } from '../utils/helpers.js';
import { resolveSource, assetIdOf, isAssetRef, ASSET_PREFIX } from '../assets/sourceRefs.js';
import { buildAppearanceSave, applyAppearanceSave } from '../assets/appearancePersistence.js';
import { SKIN_CATEGORIES, pickCategories, refsInSkin } from '../assets/SkinManager.js';
import { TabletopComponents } from '../tabletop/TabletopComponents.js';

const RELIC_LOOKS_KEY = 'tabletop-sandbox.relicLooks';

// Public facade over the sandbox. The debug panel and shortcuts call ONLY this, so anything the
// panel can do, outside code can do too. It adds no behaviour of its own except: argument
// checking, events, and remembering the last action for replay.
//
// Cards are addressed by id (card.id); omit the id to mean "the selected card" (inspected, else hovered).
// Every action returns a Promise. Refused actions resolve false / 0, they never throw
// (except rollDice with an unsupported dice type, which rejects).
//
// Events (tabletop.on(name, fn) returns an unsubscribe function):
//   'inspect' | 'release' | 'flip'  -> { cardId }          (from the player or from the API)
//   'shuffle' | 'draw' | 'deal' | 'discard' | 'returnToDeck' | 'move' -> { result }
//   'roll' -> { type, results }     'reset' -> {}           (fired when the action finishes)
//
// Table components (M8): tabletop.life / tabletop.hero / tabletop.relics (see tabletop/TabletopComponents.js).
//   life.set(n) damage(n) heal(n) setMax(n) get() reset()
//   hero.stepForward() stepBack() moveTo(i) setHero(id) getCurrentSpace() get() reset()
//   relics.add(id) remove(id) clear() select(id) deselect() get() reset()
//   tabletop.activeWeapon: set(cardId) clear({ to: 'discard' | 'deck' }) get()   (ONE face-up card; event 'activeWeapon:changed' { cardId, previousCardId })
//   tabletop.slayedMonsters: add(cardId) removeTop({ to }) get() count   (pile of up to 9; event 'slayedMonsters:changed' { cardIds, added, removed })
//   Events: 'life:changed' 'hero:moved' 'hero:enteredRest' 'relic:added' 'relic:removed' 'relic:selected'
//   Actions change state at once and resolve when their animation ends; per element they run in order.
const SUPPORTED_DICE = ['D6'];
const NOT_REPLAYABLE = ['setCardFront', 'setCardBack', 'setDeckBack', 'setAllCardBacks', 'setCardFit', 'setCardEdge', 'restoreCardAppearance', 'setDiceFace', 'setDiceSkin', 'setDiceSymbol', 'inspectDiceFaces', 'restoreDiceAppearance', 'setFilterPreset', 'setTableTexture','setTableTransform', 'setTableMaterial', 'restoreTableAppearance', 'restoreDefaultAppearance', 'importAsset', 'removeAsset', 'clearImportedAssets', 'saveSkin', 'applySkin', 'duplicateSkin', 'renameSkin', 'deleteSkin', 'importSkins', 'removeUnusedAssets', 'resetAllStoredSettings', 'reset', 'dispose', 'replayLast', 'initialize', 'cancelAnimations', 'setActiveWeapon', 'clearActiveWeapon', 'slayCard', 'removeTopSlayed'];

// The active weapon zone: one face-up card. A weapon already there is discarded when a new one is set.
// Both actions resolve true when the card has landed, false when refused. The event fires as soon as the zone changes.
class ActiveWeaponApi {
  constructor(tabletop, controller) { this.t = tabletop; this.c = controller; }

  get() { return this.c.weapon.get(); }

  set(cardId) {
    const card = this.t._card(cardId);
    if (!card) return Promise.resolve(false);
    return this.t._run('setActiveWeapon', [cardId], () => this.c.setActiveWeapon(card), null);
  }

  clear({ to = 'discard' } = {}) {
    if (to !== 'discard' && to !== 'deck') return Promise.resolve(false);
    return this.t._run('clearActiveWeapon', [{ to }], () => this.c.clearActiveWeapon({ to }), null);
  }
}

// The SlayedMonsters pile: up to 9 face-up cards, each on top of the previous one, shifted right.
// add() resolves true when the card has landed, false when refused (full, already there, unknown card, shuffling).
class SlayedMonstersApi {
  constructor(tabletop, controller) { this.t = tabletop; this.c = controller; }

  get() { return this.c.slayed.get(); } // card ids, bottom first, top last
  get count() { return this.c.slayed.count; }

  add(cardId) {
    const card = this.t._card(cardId);
    if (!card) return Promise.resolve(false);
    return this.t._run('slayCard', [cardId], () => this.c.slayCard(card), null);
  }

  // Top card to the discard pile (default) or to the top of the deck.
  removeTop({ to = 'discard' } = {}) {
    if (to !== 'discard' && to !== 'deck') return Promise.resolve(false);
    return this.t._run('removeTopSlayed', [{ to }], () => this.c.removeTopSlayed({ to }), null);
  }
}

export class Tabletop extends Emitter {
  // assetStore: AssetStore for imported images (optional; without it 'asset:<id>' sources fail softly).
  // onAppearanceChange: called after any appearance change (main.js uses it to autosave).
  // resetSettings: main.js callback that puts config + saved config back to defaults.
  // skins: SkinManager for saved looks (optional; skin methods answer null/false without it).
  // tabletopConfig: config.tabletop (zones, life, relics...). Without it the components are not created.
  constructor({ controller, engine, assetStore = null, skins = null, onAppearanceChange = null, resetSettings = null, tabletopConfig = null }) {
    super();
    this.activeWeapon = new ActiveWeaponApi(this, controller);
    this.slayedMonsters = new SlayedMonstersApi(this, controller);
    controller.slayed.onChange((change) => this.emit('slayedMonsters:changed', change));
    controller.weapon.onChange((change) => this.emit('activeWeapon:changed', change));
    if (tabletopConfig) {
      this.components = new TabletopComponents({ config: tabletopConfig, emit: (name, data) => this.emit(name, data) });
      this.life = this.components.life;
      this.hero = this.components.hero;
      this.relics = this.components.relics;
      controller.resetHooks.push(() => this.components.resetAll()); // any scene reset restores the components too
    }
    this.skins = skins;
    this.controller = controller;
    this.engine = engine;
    this.assetStore = assetStore;
    this.resetSettings = resetSettings;
    if (onAppearanceChange) this._setAppearanceHook(onAppearanceChange);
    this.lastAction = null; // { name, args } of the last replayable action
    this.initialized = false;
    this._offs = ['inspect', 'release', 'flip'].map((name) =>
      controller.selection.on(name, (card) => this.emit(name, { cardId: card.id })));
  }

  _setAppearanceHook(fn) {
    const c = this.controller;
    for (const a of [c.cardAppearance, c.diceAppearance, c.tableAppearance]) a.onChange = fn;
  }

  // 'asset:<id>' -> File from the store (null if gone); URLs, Files and Blobs pass through.
  _src(source) { return resolveSource(source, this.assetStore); }

  // Starts the render/physics loop. Safe to call twice.
  initialize() {
    if (this.initialized) return this;
    this.initialized = true;
    this.engine.start();
    return this;
  }

  _run(name, args, fn, event = name) {
    if (!NOT_REPLAYABLE.includes(name)) this.lastAction = { name, args };
    return Promise.resolve(fn()).then((result) => {
      if (event) this.emit(event, { result });
      return result;
    });
  }

  _card(id) { return id == null ? null : this.controller.cardById(id); }

  // ---- Relic token looks (M8.4). The view is attached by main.js once it exists. ----
  // Saved in localStorage as refs only ({ relicId: { icon: 'asset:<id>', material, metalPreset } }); the images
  // themselves stay in IndexedDB like every other imported asset.
  attachRelicBoard(board) { this.relicBoard = board; }

  _relicLooks() {
    try { return JSON.parse(localStorage.getItem(RELIC_LOOKS_KEY)) ?? {}; } catch { return {}; }
  }

  _saveRelicLook(relicId, change) {
    const all = this._relicLooks();
    const next = { ...(all[relicId] ?? {}), ...change };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    if (Object.keys(next).length) all[relicId] = next; else delete all[relicId];
    try { localStorage.setItem(RELIC_LOOKS_KEY, JSON.stringify(all)); } catch { /* storage full or blocked: the look still applies */ }
  }

  // Carved icon from an imported image (black on transparent). Resolves true when applied.
  async setRelicIcon(relicId, source, { save = true } = {}) {
    if (!this.relicBoard || !relicId) return false;
    const file = await this._src(source);
    if (!file) return false;
    let image;
    try { image = await createImageBitmap(file); } catch { return false; }
    this.relicBoard.setCustomIcon(relicId, image, source);
    if (save) this._saveRelicLook(relicId, { icon: typeof source === 'string' ? source : null });
    return true;
  }

  // Back to the built-in placeholder icon.
  clearRelicIcon(relicId) {
    this.relicBoard?.clearCustomIcon(relicId);
    this._saveRelicLook(relicId, { icon: null });
    return true;
  }

  // Per-relic material: { material: 'wood' | 'metal' | null (definition), metalPreset: 'bronze' | 'brass' | 'iron' | null }.
  setRelicMaterial(relicId, { material = null, metalPreset = null } = {}) {
    if (!this.relicBoard || !relicId) return false;
    this.relicBoard.setOverride(relicId, { material, metalPreset });
    this._saveRelicLook(relicId, { material, metalPreset });
    return true;
  }

  getRelicLook(relicId) { return this._relicLooks()[relicId] ?? {}; }

  // Re-applies the saved looks after a reload. Resolves the number of icons that could not be restored.
  async restoreRelicLooks() {
    let failed = 0;
    for (const [relicId, look] of Object.entries(this._relicLooks())) {
      if (look.material || look.metalPreset) this.relicBoard?.setOverride(relicId, look);
      if (look.icon && !(await this.setRelicIcon(relicId, look.icon, { save: false }))) failed += 1;
    }
    return failed;
  }

  shuffleDeck(opts = {}) { return this._run('shuffleDeck', [opts], () => this.controller.shuffleDeck(opts), 'shuffle'); }

  drawCard(opts = {}) { return this._run('drawCard', [opts], () => this.controller.drawOne(opts), 'draw'); }

  dealCards(opts = {}) { return this._run('dealCards', [opts], () => this.controller.dealCards(opts), 'deal'); }

  // Inspect (hold up to the camera) a card that is at rest. Resolves true when it is in the air.
  pickCard(id) {
    const card = this._card(id);
    return this._run('pickCard', [id], () => (card ? this.controller.selection.inspect(card) : false), null);
  }

  // Put the inspected card back where it came from.
  releaseCard() { return this._run('releaseCard', [], () => this.controller.returnSelected(), null); }

  // Flip one card, or the selected card when no id is given.
  flipCard(id) {
    const card = this._card(id);
    return this._run('flipCard', [id], () => {
      if (id == null) return this.controller.flipSelected(); // the selection emits 'flip' itself
      if (!card) return false;
      this.emit('flip', { cardId: card.id });
      return this.controller.animations.flip(card);
    }, null);
  }

  discardCard(id) {
    return this._run('discardCard', [id], () => this.controller.discardSelected(this._card(id)), 'discard');
  }

  returnCardToDeck(id) {
    return this._run('returnCardToDeck', [id], () => this.controller.returnSelectedToDeck(this._card(id)), 'returnToDeck');
  }

  // Move a card to 'deck' (top) or 'discard'. Other destinations (e.g. a table position) are not supported yet.
  moveCard(id, { to } = {}) {
    const dest = { deck: () => this.returnCardToDeck(id), discard: () => this.discardCard(id) }[to];
    if (!dest) return Promise.resolve(false);
    return this._run('moveCard', [id, { to }], dest, 'move');
  }

  // Throws real physics dice. Resolves with one result per die: { value, alignment, cocked, timedOut, cancelled }.
  async rollDice({ type = 'D6', count = 1 } = {}) {
    if (!SUPPORTED_DICE.includes(type)) throw new RangeError(`Unsupported dice type "${type}". Supported: ${SUPPORTED_DICE.join(', ')}`);
    this.lastAction = { name: 'rollDice', args: [{ type, count }] };
    const results = await this.controller.rollDice(count);
    this.emit('roll', { type, results });
    return results;
  }

  clearDice() { this.controller.clearDice(); return Promise.resolve(true); }

  // ---- Card appearance (art only; never changes geometry, animation or physics) ----
  // `source` = URL string, File or Blob. Resolve true when the art is showing, false when the
  // card id is unknown, the file failed to load, or a newer request for the same side won.
  // Not replayable (replayLast ignores them).
  async setCardFront(id, source) {
    const src = await this._src(source);
    return src ? this.controller.cardAppearance.setFace(this._card(id), 'front', src) : false;
  }

  async setCardBack(id, source) {
    const src = await this._src(source);
    return src ? this.controller.cardAppearance.setFace(this._card(id), 'back', src) : false;
  }

  // Back for the cards that are in the deck right now. Resolves the number of cards changed.
  async setDeckBack(source) {
    const src = await this._src(source);
    return src ? this.controller.cardAppearance.setDeckBack(src) : 0;
  }

  // Back for every card (also the default for cards added later). Resolves the number changed.
  async setAllCardBacks(source) {
    const src = await this._src(source);
    return src ? this.controller.cardAppearance.setAllBacks(src) : 0;
  }

  // 'contain' | 'cover' | 'stretch'. Resolves false for an unknown mode.
  setCardFit(mode) { return Promise.resolve(this.controller.cardAppearance.setFit(mode)); }

  // Own edge look for one card: { color, roughness, metalness }.
  setCardEdge(id, opts) {
    return Promise.resolve(this.controller.cardAppearance.setEdge(this._card(id), opts));
  }

  // Removes every imported card picture and custom edge. Does not touch dice, table or the scene.
  restoreCardAppearance() {
    this.controller.cardAppearance.restoreDefaults();
    return Promise.resolve(true);
  }

  // ---- Texture filtering (imported art only; procedural art is not affected) ----
  // category: 'cards' | 'dice' | 'table'; preset: 'illustrated' (smooth) | 'pixel' (crisp, nearest).
  // Resolves false for an unknown category or preset. Survives restore*Appearance (it is a setting).
  setFilterPreset(category, preset) {
    const c = this.controller;
    const target = { cards: c.cardAppearance, dice: c.diceAppearance, table: c.tableAppearance }[category];
    return Promise.resolve(target ? target.setFilterPreset(preset) : false);
  }

  // ---- Table appearance (art only; never changes the table size, collider or shadows) ----
  // `source` = URL, File or Blob. Resolves true when showing, false on a failed load or a newer request winning.
  async setTableTexture(source) {
    const src = await this._src(source);
    return src ? this.controller.tableAppearance.setTexture(src) : false;
  }

  // { repeatX, repeatY, rotation (degrees), scale } (any subset); applies to the imported texture.
  setTableTransform(opts) { return Promise.resolve(this.controller.tableAppearance.setTransform(opts)); }

  // { tint (css colour), roughness, metalness } (any subset); also works on the procedural wood.
  setTableMaterial(opts) { return Promise.resolve(this.controller.tableAppearance.setMaterial(opts)); }

  // Back to the procedural wood. Does not touch cards, dice or the scene.
  restoreTableAppearance() {
    this.controller.tableAppearance.restoreDefaults();
    return Promise.resolve(true);
  }

  // ---- Dice appearance (art only; never changes geometry, physics or the rolled value) ----
  // Faces are addressed by value 1-6. A picture shows on every die. `source` = URL, File or Blob.
  // Resolves true when showing, false for a bad value, failed load or a newer request winning.
  async setDiceFace(value, source) {
    const src = await this._src(source);
    return src ? this.controller.diceAppearance.setFace(value, src) : false;
  }

  // { 1: src, ..., 6: src } (any subset). Resolves how many faces are showing.
  async setDiceSkin(sources) {
    const entries = await Promise.all(Object.entries(sources ?? {}).map(async ([v, src]) => [v, await this._src(src)]));
    return this.controller.diceAppearance.setSkin(Object.fromEntries(entries.filter(([, src]) => src)));
  }

  // Per-face symbol: { rotation (degrees), scale, offsetX, offsetY } (any subset).
  setDiceSymbol(value, opts) { return Promise.resolve(this.controller.diceAppearance.setSymbolTransform(value, opts)); }

  // Dev aid: tints the six faces by value (1 red ... 6 purple) so the mapping can be checked by eye.
  inspectDiceFaces(on = true) {
    this.controller.diceAppearance.setInspector(on);
    return Promise.resolve(this.controller.diceAppearance.describeFaces());
  }

  // Removes every imported dice picture and symbol setting. Does not touch cards, table or the scene.
  restoreDiceAppearance() {
    this.controller.diceAppearance.restoreDefaults();
    return Promise.resolve(true);
  }

  // ---- Imported images and persistence ----
  // Imported pictures live in the browser's IndexedDB; use them as source 'asset:<id>' in any setter above.
  // The chosen art and its settings are saved automatically and restored after a reload.

  // Stores a PNG/WebP/JPEG File. Resolves { id, ref, meta } or { error: { code, message } }.
  async importAsset(file, opts) {
    if (!this.assetStore) return { error: { code: 'unavailable', message: 'No asset store.' } };
    const res = await this.assetStore.add(file, opts);
    return res.error ? res : { ...res, ref: ASSET_PREFIX + res.id };
  }

  // Reverts everything showing this image to procedural art, then deletes it. Accepts 'asset:<id>' or '<id>'.
  // Resolves true if it existed.
  async removeAsset(idOrRef) {
    if (!this.assetStore || typeof idOrRef !== 'string') return false;
    const id = idOrRef.startsWith(ASSET_PREFIX) ? assetIdOf(idOrRef) : idOrRef;
    this._clearAssetFromArt(ASSET_PREFIX + id);
    return this.assetStore.remove(id);
  }

  _clearAssetFromArt(ref) {
    const c = this.controller;
    for (const a of [c.cardAppearance, c.diceAppearance, c.tableAppearance]) a.clearAsset(ref);
  }

  // Deletes EVERY imported image (art using them goes back to procedural). The UI must ask the
  // user first; here { confirmed: true } is required, otherwise nothing happens and this resolves false.
  async clearImportedAssets({ confirmed = false } = {}) {
    if (!confirmed || !this.assetStore) return false;
    for (const meta of await this.assetStore.list()) this._clearAssetFromArt(ASSET_PREFIX + meta.id);
    return this.assetStore.clear();
  }

  // Cards, dice and table back to procedural art (filter presets stay: they are settings).
  // Imported images and saved skins are kept.
  restoreDefaultAppearance() {
    const c = this.controller;
    c.cardAppearance.restoreDefaults();
    c.diceAppearance.restoreDefaults();
    c.tableAppearance.restoreDefaults();
    return Promise.resolve(true);
  }

  // Puts every setting and the saved appearance back to defaults and clears what was saved.
  // Imported images are kept (use clearImportedAssets for those). Needs { confirmed: true }.
  async resetAllStoredSettings({ confirmed = false } = {}) {
    if (!confirmed || !this.resetSettings) return false;
    await this.restoreDefaultAppearance();
    for (const cat of ['cards', 'dice', 'table']) await this.setFilterPreset(cat, 'illustrated');
    this.controller.cardAppearance.setFit('cover');
    this.resetSettings();
    return true;
  }

  // ---- Skins (named, saved looks: references + settings only, never image bytes) ----
  // Applying a skin only changes art; cards, dice, physics and animations keep running untouched.
  // `categories` is any of 'cards' | 'dice' | 'table' (default all).

  listSkins() { return this.skins ? this.skins.list() : []; }

  // Saves the current look. Same name overwrites. Resolves { id, name } or null.
  saveSkin(name, { categories = SKIN_CATEGORIES } = {}) {
    if (!this.skins) return null;
    const c = this.controller;
    const snapshot = buildAppearanceSave({ cards: c.cardAppearance, dice: c.diceAppearance, table: c.tableAppearance });
    return this.skins.save(name, pickCategories(snapshot, categories));
  }

  // Each chosen category is first put back to procedural art, then the skin's art is loaded, so a
  // skin REPLACES the look. Resolves the number of images that could not load (0 = all fine), or
  // false for an unknown skin.
  async applySkin(idOrName, { categories = SKIN_CATEGORIES } = {}) {
    const data = this.skins?.get(idOrName);
    if (!data) return false;
    const cats = SKIN_CATEGORIES.filter((c) => categories.includes(c));
    const c = this.controller;
    if (cats.includes('cards')) c.cardAppearance.restoreDefaults();
    if (cats.includes('dice')) c.diceAppearance.restoreDefaults();
    if (cats.includes('table')) c.tableAppearance.restoreDefaults();
    return applyAppearanceSave(pickCategories(data, cats), this);
  }

  duplicateSkin(idOrName) { return this.skins?.duplicate(idOrName) ?? null; }
  renameSkin(idOrName, newName) { return this.skins?.rename(idOrName, newName) ?? false; }
  deleteSkin(idOrName) { return this.skins?.delete(idOrName) ?? false; }
  exportSkins(idsOrNames) { return this.skins ? this.skins.exportJson(idsOrNames) : null; }
  importSkins(jsonText) { return this.skins ? this.skins.importJson(jsonText) : { error: 'Skins are unavailable.' }; }

  // Deletes imported images that neither the current look nor any saved skin uses.
  // Resolves the removed asset ids.
  async removeUnusedAssets() {
    if (!this.assetStore) return [];
    const c = this.controller;
    const current = buildAppearanceSave({ cards: c.cardAppearance, dice: c.diceAppearance, table: c.tableAppearance });
    const relicIcons = Object.values(this._relicLooks()).map((l) => l.icon).filter(Boolean);
    const refs = new Set([...refsInSkin(current), ...(this.skins?.usedRefs() ?? []), ...relicIcons]);
    const ids = [...refs].filter(isAssetRef).map(assetIdOf);
    return this.assetStore.removeUnused(ids);
  }

  flipAllDealt() { return this._run('flipAllDealt', [], () => this.controller.flipAllDealt(), null); }

  returnAllToDeck() { return this._run('returnAllToDeck', [], () => this.controller.returnAllToDeck(), 'returnToDeck'); }

  // Finish every running animation where it was heading.
  cancelAnimations() { this.controller.cancelAnimations(); return Promise.resolve(true); }

  // Cards back in the deck, dice removed, animations killed. Settings and saved data are kept.
  reset() {
    this.controller.resetTable();
    this.emit('reset', {});
    return Promise.resolve(true);
  }

  // Repeat the last action with the same arguments (random parts, like a shuffle or a throw, differ).
  replayLast() {
    if (!this.lastAction) return Promise.resolve(false);
    const { name, args } = this.lastAction;
    return this[name](...args);
  }

  get canReplay() { return this.lastAction !== null; }

  dispose() {
    this._setAppearanceHook(() => {}); // disposing restores procedural art; that must not overwrite the saved art
    this._offs.forEach((off) => off());
    this.components?.cancelAll();
    this.clear();
    this.controller.dispose();
    this.engine.stop();
  }
}
