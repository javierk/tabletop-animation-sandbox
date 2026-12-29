import * as THREE from 'three';

// Paper, not plastic: high roughness, no metalness. The emissive channel
// is only used for the hover highlight (intensity animated by GSAP).
export function createFaceMaterial(map, config) {
  return new THREE.MeshStandardMaterial({
    map,
    roughness: config.roughness,
    metalness: 0,
    emissive: new THREE.Color('#ffb454'),
    emissiveIntensity: 0,
  });
}

export function createEdgeMaterial(config) {
  return new THREE.MeshStandardMaterial({ color: '#cdbb8c', roughness: config.roughness, metalness: 0 });
}
