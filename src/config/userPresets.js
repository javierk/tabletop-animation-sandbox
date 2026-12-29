import { extractCategory, applyCategory } from './categories.js';

// Named presets the user saves from the panel, per category, in localStorage.
// Format: { version, presets: { <category>: { <name>: values } } }. The values
// have the same nested shape as a category save, so loading goes through
// applyCategory and can only touch that category's own keys.
export const USER_PRESETS_KEY = 'tabletop-sandbox-presets';
export const USER_PRESETS_VERSION = 1;
export const PRESET_CATEGORIES = ['animation', 'camera', 'lighting', 'physics', 'geometry', 'material'];
const MAX_NAME_LENGTH = 40;

const own = (obj, key) => (obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined);

// Trimmed name, or null when empty or too long.
export function cleanPresetName(name) {
  const trimmed = String(name ?? '').trim();
  return trimmed && trimmed.length <= MAX_NAME_LENGTH ? trimmed : null;
}

function readAll() {
  try {
    const parsed = JSON.parse(localStorage.getItem(USER_PRESETS_KEY) ?? 'null');
    if (parsed?.version === USER_PRESETS_VERSION && parsed.presets && typeof parsed.presets === 'object') return parsed.presets;
  } catch (err) {
    console.warn('Saved presets ignored (unreadable):', err);
  }
  return {};
}

function writeAll(presets) {
  try {
    localStorage.setItem(USER_PRESETS_KEY, JSON.stringify({ version: USER_PRESETS_VERSION, presets }));
    return true;
  } catch (err) {
    console.warn('Could not save presets:', err);
    return false;
  }
}

export function listUserPresets(category) {
  const list = own(readAll(), category);
  return list && typeof list === 'object' ? Object.keys(list) : [];
}

// Stores the category's current values under `name`. Returns the cleaned name,
// or null when the name is invalid or storage is unavailable.
export function saveUserPreset(config, category, name) {
  const clean = cleanPresetName(name);
  if (!clean || !PRESET_CATEGORIES.includes(category)) return null;
  const presets = readAll();
  const list = own(presets, category);
  presets[category] = { ...(list && typeof list === 'object' ? list : {}), [clean]: extractCategory(config, category) };
  return writeAll(presets) ? clean : null;
}

export function loadUserPreset(config, category, name) {
  const values = own(own(readAll(), category), name);
  if (!values) return false;
  applyCategory(config, category, values);
  return true;
}

export function deleteUserPreset(category, name) {
  const presets = readAll();
  const list = own(presets, category);
  if (!own(list, name)) return false;
  delete list[name];
  return writeAll(presets);
}
