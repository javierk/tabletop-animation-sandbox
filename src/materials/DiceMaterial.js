import * as THREE from 'three';
import { D6_FACES } from '../objects/diceFaces.js';

// Body face with an optional picture. The picture is composited OVER the body colour using its
// alpha (a transparent PNG shows the ivory), and nothing is drawn outside UV 0..1, so a symbol
// scaled below 1 leaves the body colour around it instead of smearing the edge pixels.
function createFaceMaterial(config) {
  const mat = new THREE.MeshStandardMaterial({ color: config.color, roughness: config.roughness, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        float inside = step(0.0, vMapUv.x) * step(vMapUv.x, 1.0) * step(0.0, vMapUv.y) * step(vMapUv.y, 1.0);
        diffuseColor.rgb = mix( diffuseColor.rgb, sampledDiffuseColor.rgb, sampledDiffuseColor.a * inside );
      #endif`,
    );
  };
  return mat;
}

// faces: 6 body materials, indexed like the geometry groups (see BOX_GROUP_NORMALS in diceFaces.js).
// pips: 6 pip materials, indexed like D6_FACES, so one face's pips can be hidden on their own.
export function createDiceMaterials(config) {
  return {
    faces: Array.from({ length: 6 }, () => createFaceMaterial(config)),
    pips: D6_FACES.map(() => new THREE.MeshStandardMaterial({ color: config.pipColor, roughness: 0.6, metalness: 0 })),
  };
}

export function applyDiceMaterialConfig(materials, config) {
  for (const m of materials.faces) {
    m.color.set(config.color);
    m.roughness = config.roughness;
  }
  for (const m of materials.pips) m.color.set(config.pipColor);
}
