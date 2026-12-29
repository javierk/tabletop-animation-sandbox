import * as THREE from 'three';

export function createDiceMaterials(config) {
  return {
    body: new THREE.MeshStandardMaterial({ color: config.color, roughness: config.roughness, metalness: 0 }),
    pip: new THREE.MeshStandardMaterial({ color: config.pipColor, roughness: 0.6, metalness: 0 }),
  };
}

export function applyDiceMaterialConfig(materials, config) {
  materials.body.color.set(config.color);
  materials.body.roughness = config.roughness;
  materials.pip.color.set(config.pipColor);
}
