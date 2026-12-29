import { CATEGORIES, applyCategory } from './categories.js';
import { buildSave, SAVE_VERSION } from './persistence.js';

// Settings as one JSON file (same format as the localStorage save). Only plain
// values; no binary data and no references to images or other files.
export const SETTINGS_FILE_NAME = 'tabletop-sandbox-settings.json';
export const MAX_IMPORT_BYTES = 1024 * 1024;

export const exportSettingsJson = (config) => JSON.stringify(buildSave(config), null, 2);

// Validates the whole file before changing anything.
// Returns { ok: true, ignored: [unknown category names] } or { ok: false, error }.
// Values inside a known category are type-checked by applyCategory (wrong types are skipped).
export function importSettingsJson(config, text) {
  let save;
  try {
    save = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  if (!save || typeof save !== 'object' || Array.isArray(save)) return { ok: false, error: 'The file does not contain a settings object.' };
  if (save.version !== SAVE_VERSION) return { ok: false, error: `Unsupported settings version: ${save.version}.` };
  const cats = save.categories;
  if (!cats || typeof cats !== 'object' || Array.isArray(cats)) return { ok: false, error: 'The file has no "categories" object.' };

  const ignored = Object.keys(cats).filter((name) => !Object.hasOwn(CATEGORIES, name));
  for (const name of Object.keys(CATEGORIES)) applyCategory(config, name, cats[name]);
  return { ok: true, ignored };
}
