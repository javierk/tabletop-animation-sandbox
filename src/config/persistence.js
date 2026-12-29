import { CATEGORIES, extractCategory, applyCategory } from './categories.js';

// Saved format: { version, categories: { <name>: { ...nested values } } }.
// Plain JSON in localStorage only (no binary data, no IndexedDB).
export const STORAGE_KEY = 'tabletop-sandbox-config';
export const SAVE_VERSION = 1;

export function buildSave(config) {
  const categories = {};
  for (const name of Object.keys(CATEGORIES)) categories[name] = extractCategory(config, name);
  return { version: SAVE_VERSION, categories };
}

// Overlay a parsed save onto config. Tolerant on purpose: unknown categories
// are ignored, missing ones keep defaults, so old and new saves both load.
export function applySave(config, save) {
  if (!save || typeof save !== 'object' || !save.categories || typeof save.categories !== 'object') return false;
  for (const name of Object.keys(CATEGORIES)) applyCategory(config, name, save.categories[name]);
  return true;
}

export function loadSavedConfig(config) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? applySave(config, JSON.parse(raw)) : false;
  } catch (err) {
    console.warn('Saved settings ignored (unreadable):', err);
    return false;
  }
}

export function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(buildSave(config)));
  } catch (err) {
    console.warn('Could not save settings:', err);
  }
}

export function clearSavedConfig() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
}

// Returns a function to call after any change; it saves once the changes stop
// for `delay` ms (sliders fire many events while dragging).
export function createAutosave(config, delay = 400) {
  let timer = 0;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(() => saveConfig(config), delay);
  };
}
