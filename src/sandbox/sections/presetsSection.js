import { PresetsPanel } from '../PresetsPanel.js';

// Presets & Resets (the folder itself is built by PresetsPanel).
export const presetsSection = {
  id: 'presets',
  build({ gui, config, controller, applyAll }) {
    const presets = new PresetsPanel({ gui, config, controller, applyAll });
    return presets.folder;
  },
};
