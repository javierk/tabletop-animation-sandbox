import { extractCategory, applyCategory } from './categories.js';
import { createRuntimeConfig } from './index.js';

// Put one category back to its defaults, in place (other modules hold
// references to the config objects). Other categories are not touched, and
// session-only values (camera.devOrbit) are not part of a category extract.
export function resetCategoryValues(config, category) {
  const fresh = createRuntimeConfig();
  applyCategory(config, category, extractCategory(fresh, category));
}
