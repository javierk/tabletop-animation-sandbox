import * as THREE from 'three';

// Paper, not plastic: high roughness, no metalness. The emissive channel
// is only used for the hover highlight (intensity animated by GSAP).
export function createFaceMaterial(map, config) {
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: config.roughness,
    metalness: 0,
    emissive: new THREE.Color('#ffb454'),
    emissiveIntensity: 0,
  });
  // Art in "contain" fit leaves part of the face uncovered: skip those pixels so the card body
  // shows through. Inside 0..1 (all other fits, procedural art) this changes nothing.
  // Same code for every face material, so they all share one compiled shader.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `if (vMapUv.x < -0.001 || vMapUv.x > 1.001 || vMapUv.y < -0.001 || vMapUv.y > 1.001) discard;
      #include <map_fragment>`,
    );
  };
  return material;
}

export function createEdgeMaterial(config) {
  return new THREE.MeshStandardMaterial({ color: '#cdbb8c', roughness: config.roughness, metalness: 0 });
}
