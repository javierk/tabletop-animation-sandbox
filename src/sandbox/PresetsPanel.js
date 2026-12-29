import { listPresets, applyPreset, applyLook, VISUAL_LOOKS } from '../config/presets.js';
import { resetCategoryValues } from '../config/resets.js';
import {
  PRESET_CATEGORIES, cleanPresetName, listUserPresets, saveUserPreset, loadUserPreset, deleteUserPreset,
} from '../config/userPresets.js';
import {
  exportSettingsJson, importSettingsJson, SETTINGS_FILE_NAME, MAX_IMPORT_BYTES,
} from '../config/exportImport.js';

const NONE = '(none)';

// "Presets & Resets" folder. It only changes config through the config modules,
// then calls applyAll (main.js), which pushes values into the live systems.
export class PresetsPanel {
  constructor({ gui, config, controller, applyAll }) {
    this.config = config;
    this.controller = controller;
    this.applyAll = applyAll;
    this.ui = {
      animationPreset: listPresets('animation')[0],
      look: Object.keys(VISUAL_LOOKS)[0],
      category: PRESET_CATEGORIES[0],
      presetName: '',
      savedPreset: NONE,
      resetCategory: PRESET_CATEGORIES[0],
    };
    this.status = { text: 'Ready' };

    const folder = gui.addFolder('Presets & Resets');
    this.folder = folder;

    const built = folder.addFolder('Built-in presets');
    built.add(this.ui, 'animationPreset', listPresets('animation')).name('Animation preset');
    built.add({ run: () => this.act(() => applyPreset(config, 'animation', this.ui.animationPreset), 'Animation preset applied') }, 'run').name('Apply animation preset');
    built.add(this.ui, 'look', Object.keys(VISUAL_LOOKS)).name('Visual look');
    built.add({ run: () => this.act(() => applyLook(config, this.ui.look), 'Visual look applied') }, 'run').name('Apply visual look (lights + materials)');

    const saved = folder.addFolder('Saved presets (this browser)');
    saved.add(this.ui, 'category', PRESET_CATEGORIES).name('Category').onChange(() => this.refreshSavedOptions());
    saved.add(this.ui, 'presetName').name('Name (1-40 characters)');
    saved.add({ run: () => this.saveCurrent() }, 'run').name('Save current values as preset');
    this.savedSelect = saved.add(this.ui, 'savedPreset', [NONE]).name('Saved preset');
    saved.add({ run: () => this.act(() => loadUserPreset(config, this.ui.category, this.ui.savedPreset), 'Saved preset loaded') }, 'run').name('Load saved preset');
    saved.add({ run: () => this.deleteSaved() }, 'run').name('Delete saved preset');
    this.refreshSavedOptions();

    const resets = folder.addFolder('Resets (settings are kept)');
    resets.add({ run: () => this.act(() => { controller.resetTable(); return true; }, 'Scene cleared: cards and dice back to the table') }, 'run').name('Reset scene (cards + dice)');
    resets.add({ run: () => this.act(() => { controller.resetCards(); return true; }, 'Cards back in the deck') }, 'run').name('Reset cards only');
    resets.add({ run: () => this.act(() => { controller.resetDice(); return true; }, 'Dice removed') }, 'run').name('Reset dice only');
    resets.add(this.ui, 'resetCategory', PRESET_CATEGORIES).name('Category');
    resets.add({ run: () => this.resetCategory() }, 'run').name('Reset category to defaults');

    const file = folder.addFolder('Settings file (JSON)');
    file.add({ run: () => this.exportFile() }, 'run').name(`Export settings (${SETTINGS_FILE_NAME})`);
    file.add({ run: () => this.fileInput.click() }, 'run').name('Import settings from file...');
    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = '.json,application/json';
    this.fileInput.addEventListener('change', () => {
      const picked = this.fileInput.files[0];
      this.fileInput.value = '';
      if (picked) this.importFile(picked);
    });

    folder.add(this.status, 'text').name('Last action').listen().disable();
    folder.close();
  }

  // Runs a change; applies to the live scene only if it succeeded.
  act(change, doneMessage) {
    const ok = change();
    if (ok) this.applyAll();
    this.status.text = ok ? doneMessage : 'Nothing changed (no such preset).';
  }

  refreshSavedOptions(selected) {
    const names = listUserPresets(this.ui.category);
    this.ui.savedPreset = selected && names.includes(selected) ? selected : (names[0] ?? NONE);
    this.savedSelect = this.savedSelect.options(names.length ? names : [NONE]);
  }

  saveCurrent() {
    const name = cleanPresetName(this.ui.presetName);
    if (!name) {
      this.status.text = 'Type a name (1-40 characters) first.';
      return;
    }
    const saved = saveUserPreset(this.config, this.ui.category, name);
    if (!saved) {
      this.status.text = 'Could not save the preset (browser storage blocked or full).';
      return;
    }
    this.ui.presetName = '';
    this.refreshSavedOptions(saved);
    this.status.text = `Saved "${saved}" in ${this.ui.category}`;
  }

  deleteSaved() {
    const name = this.ui.savedPreset;
    if (name === NONE) {
      this.status.text = 'No saved preset selected.';
      return;
    }
    if (!window.confirm(`Delete the saved ${this.ui.category} preset "${name}"?`)) return;
    const ok = deleteUserPreset(this.ui.category, name);
    this.refreshSavedOptions();
    this.status.text = ok ? `Deleted "${name}"` : 'Could not delete the preset.';
  }

  resetCategory() {
    const category = this.ui.resetCategory;
    if (!window.confirm(`Reset every ${category} setting to its default? Saved presets are not changed.`)) return;
    resetCategoryValues(this.config, category);
    this.applyAll();
    this.status.text = `${category} reset to defaults`;
  }

  exportFile() {
    const url = URL.createObjectURL(new Blob([exportSettingsJson(this.config)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = SETTINGS_FILE_NAME;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.status.text = `Exported ${SETTINGS_FILE_NAME}`;
  }

  async importFile(file) {
    if (file.size > MAX_IMPORT_BYTES) {
      this.status.text = 'Import refused: file is larger than 1 MB.';
      return;
    }
    const result = importSettingsJson(this.config, await file.text());
    if (!result.ok) {
      this.status.text = `Import refused: ${result.error}`;
      return;
    }
    this.applyAll();
    this.refreshSavedOptions();
    const note = result.ignored.length ? ` (ignored unknown: ${result.ignored.join(', ')})` : '';
    this.status.text = `Imported ${file.name}${note}`;
  }
}
