// Pure gem data (no three.js, so it runs in Node tests): dome profile, colour presets, quality levels, per-gem variation.
import { createRng, seedFor, clamp01 } from './variation.js';

export const GEM_QUALITIES = ['high', 'medium', 'low'];

// Colour presets: body colour + the darker tint light takes on inside thick glass.
export const GEM_COLOR_PRESETS = {
  red: { color: '#c4122f', attenuationColor: '#8a0a1c' },
  blue: { color: '#1f4fd8', attenuationColor: '#0f2a8a' },
  green: { color: '#1c9c4a', attenuationColor: '#0c6a2c' },
  amber: { color: '#e8960c', attenuationColor: '#a85f05' },
  clear: { color: '#e8f4ff', attenuationColor: '#c8e0f0' },
  purple: { color: '#8a2be2', attenuationColor: '#541a94' },
};

// Profile for LatheGeometry as [radius, y] pairs: from the bottom centre, out along the flat base, round the
// lower edge, up the short side, then over the dome to the top centre. Order matters: it makes the faces point outwards.
export function gemProfile({ diameter, height, curvature = 1, edgeRoundness = 0.25, segments = 24 }) {
  const R = diameter / 2;
  const edge = Math.min(Math.max(edgeRoundness, 0), 1) * height * 0.5; // radius of the rounded base edge
  const sideTop = Math.max(edge, height * 0.25); // where the dome starts (the short side goes up to here)
  const k = Math.max(curvature, 0.2);
  const rings = Math.max(4, Math.round(segments / 2));
  const pts = [[0, 0], [R - edge, 0]];
  const edgeSteps = edge > 0 ? 4 : 0;
  for (let i = 1; i <= edgeSteps; i++) { // quarter circle from the base to the side
    const a = (i / edgeSteps) * (Math.PI / 2);
    pts.push([R - edge + Math.sin(a) * edge, edge - Math.cos(a) * edge]);
  }
  if (sideTop > edge) pts.push([R, sideTop]);
  for (let i = 1; i <= rings; i++) { // dome: radius shrinks with cos, height grows with sin^k
    const a = (i / rings) * (Math.PI / 2);
    pts.push([i === rings ? 0 : R * Math.cos(a), sideTop + (height - sideTop) * Math.pow(Math.sin(a), k)]);
  }
  return pts;
}

// Material values for one quality level. `m` is config.gems.material. Returns plain MeshPhysicalMaterial properties.
export function gemMaterialSpec(m, quality = m.quality) {
  const common = { color: m.color, roughness: m.roughness, clearcoat: m.clearcoat, clearcoatRoughness: m.clearcoatRoughness, ior: m.ior, envMapIntensity: m.envIntensity };
  if (quality === 'high') {
    return { ...common, transmission: m.transmission, thickness: m.thickness, attenuationColor: m.attenuationColor, attenuationDistance: m.attenuationDistance, transparent: false, opacity: 1, emissive: m.attenuationColor, emissiveIntensity: m.glow };
  }
  if (quality === 'medium') { // no second render pass: see-through, and a faint glow of the gem's own colour stands in for depth
    return { ...common, transmission: 0, thickness: 0, attenuationColor: '#ffffff', attenuationDistance: Infinity, transparent: true, opacity: 0.82, emissive: m.attenuationColor, emissiveIntensity: m.glow * 1.5 };
  }
  return { ...common, roughness: Math.max(m.roughness, 0.2), clearcoat: m.clearcoat * 0.5, transmission: 0, thickness: 0, attenuationColor: '#ffffff', attenuationDistance: Infinity, transparent: false, opacity: 1, emissive: m.attenuationColor, emissiveIntensity: m.glow * 0.4 };
}

// Small deterministic difference per gem index: scale +-5%, yaw any angle, tilt up to about 4 degrees (all x amount).
export function gemVariation(index, { amount = 0.5, seed = 1 } = {}) {
  const a = clamp01(amount);
  const rng = createRng(seedFor(`gem-${index}`, seed));
  const s = (rng() * 2 - 1) * 0.05 * a;
  return {
    scale: 1 + s,
    yaw: rng() * Math.PI * 2,
    tiltX: (rng() * 2 - 1) * 0.07 * a,
    tiltZ: (rng() * 2 - 1) * 0.07 * a,
  };
}
