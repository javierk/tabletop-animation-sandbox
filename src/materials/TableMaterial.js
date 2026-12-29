import * as THREE from 'three';
import { mulberry32 } from '../utils/math.js';

const SIZE = 1024;
const PLANKS = 5;


// Greyscale-warm wood grain. It is tintable via material.color and also
// reused as the bump map. Grain runs along X; all waves use integer
// periods so the texture tiles seamlessly.
function createWoodTexture() {
  const rand = mulberry32(1337);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const plankH = SIZE / PLANKS;

  for (let p = 0; p < PLANKS; p++) {
    const y0 = p * plankH;
    const tone = 150 + rand() * 60; // per-plank brightness variation
    ctx.fillStyle = `rgb(${tone},${tone * 0.93},${tone * 0.85})`;
    ctx.fillRect(0, y0, SIZE, plankH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, SIZE, plankH);
    ctx.clip();
    const waves = [1, 2, 3].map(() => ({ k: 1 + Math.floor(rand() * 3), a: 2 + rand() * 6, ph: rand() * 6.28 }));
    for (let i = 0; i < 70; i++) {
      const base = y0 + rand() * plankH;
      const dark = rand() < 0.7;
      ctx.strokeStyle = dark ? `rgba(40,22,10,${0.08 + rand() * 0.22})` : `rgba(255,235,200,${0.05 + rand() * 0.1})`;
      ctx.lineWidth = 0.6 + rand() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= SIZE; x += 8) {
        let y = base;
        for (const w of waves) y += w.a * Math.sin((x / SIZE) * Math.PI * 2 * w.k + w.ph + i * 0.05);
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // dark seam between planks
    ctx.fillStyle = 'rgba(15,8,4,0.9)';
    ctx.fillRect(0, y0, SIZE, 3);
  }

  // worn scratches / dents
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(20,10,5,${0.1 + rand() * 0.2})`;
    ctx.lineWidth = 0.5 + rand();
    const x = rand() * SIZE, y = rand() * SIZE, len = 10 + rand() * 60, ang = (rand() - 0.5) * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1.5);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTableMaterial(config) {
  const map = createWoodTexture();
  // Bump map shares the same canvas but must not be sRGB-decoded.
  const bump = map.clone();
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap: bump,
    color: config.color,
    roughness: config.roughness,
    metalness: 0,
    bumpScale: config.bumpScale,
  });
  return material;
}

// `overrides` ({ tint, roughness, metalness }) are set by TableAppearance and win over the config,
// so re-applying the config (panel, presets) does not wipe an imported look.
export function applyTableMaterialConfig(material, config, overrides = {}) {
  material.color.set(overrides.tint ?? config.color);
  material.roughness = overrides.roughness ?? config.roughness;
  material.metalness = overrides.metalness ?? 0;
  material.bumpScale = config.bumpScale;
}
