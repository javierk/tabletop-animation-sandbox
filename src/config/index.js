import { sceneDefaults } from './sceneConfig.js';
import { cameraDefaults } from './cameraConfig.js';
import { lightingDefaults } from './lightingConfig.js';
import { cardDefaults } from './cardConfig.js';
import { animationDefaults } from './animationConfig.js';
import { diceDefaults } from './diceConfig.js';
import { audioDefaults } from './audioConfig.js';
import { tabletopDefaults } from './tabletopConfig.js';
import { gemDefaults } from './gemConfig.js';

// Defaults stay untouched; the runtime config is a deep copy that the
// debug panel mutates. main.js restores defaults without a reload.
export function createRuntimeConfig() {
  return {
    scene: structuredClone(sceneDefaults),
    camera: structuredClone(cameraDefaults),
    lighting: structuredClone(lightingDefaults),
    cards: structuredClone(cardDefaults),
    animation: structuredClone(animationDefaults),
    dice: structuredClone(diceDefaults),
    audio: structuredClone(audioDefaults),
    tabletop: structuredClone(tabletopDefaults),
    gems: structuredClone(gemDefaults),
    // Panel state: folder path -> true when closed (filled in by DebugPanel).
    debugUI: { closedFolders: {} },
  };
}
