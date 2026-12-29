import * as THREE from 'three';
import { mulberry32 } from '../utils/math.js';
import { POKER_SPECS } from '../objects/pokerDeck.js';

// Procedural placeholder art. Replace by loading real images in
// AssetManager and passing them to Card instead of these textures.
const W = 512;
const H = 724;
const GOLD = '#a98a3f';
const INK = '#2e2014';

// --- symbols: (ctx, cx, cy, r, color) -------------------------------------
function drawSun(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const w = 0.13;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - w) * r * 0.68, cy + Math.sin(a - w) * r * 0.68);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a + w) * r * 0.68, cy + Math.sin(a + w) * r * 0.68);
    ctx.fill();
  }
}
function drawMoon(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.rect(cx - r * 2, cy - r * 2, r * 4, r * 4);
  ctx.arc(cx + r * 0.45, cy - r * 0.12, r * 0.72, 0, Math.PI * 2);
  ctx.fill('evenodd'); // big rectangle minus inner circle = crescent
  ctx.restore();
}
function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.fill();
}
function drawGem(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.72, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.72, cy);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy); ctx.lineTo(cx + r * 0.72, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx - r * 0.3, cy); ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.3, cy); ctx.lineTo(cx, cy + r);
  ctx.stroke();
}

const glyph = (ch) => (ctx, cx, cy, r, color) => {
  ctx.fillStyle = color;
  ctx.font = `${Math.round(r * 2)}px Georgia, "Segoe UI Symbol", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, cx, cy);
  ctx.textBaseline = 'alphabetic';
};

// One look per suit (placeholder art until real card pictures are imported).
export const FAMILIES = {
  spades: { name: 'Spades', color: '#2e3a52', draw: glyph('\u2660') },
  clubs: { name: 'Clubs', color: '#2f6a47', draw: glyph('\u2663') },
  hearts: { name: 'Hearts', color: '#9b2d20', draw: glyph('\u2665') },
  diamonds: { name: 'Diamonds', color: '#a8561d', draw: glyph('\u2666') },
};

// 44-card poker-style deck (see objects/pokerDeck.js).
export const CARD_SPECS = POKER_SPECS.map((p) => ({ id: p.id, label: p.label, family: FAMILIES[p.suit], value: p.rank, number: p.number }));

function newCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  return [canvas, canvas.getContext('2d')];
}

function toTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function paintParchment(ctx, rand) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#e2cfa5');
  g.addColorStop(1, '#c9b07c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { // age blotches
    const x = rand() * W, y = rand() * H, r = 20 + rand() * 90;
    const b = ctx.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, `rgba(120,85,40,${0.05 + rand() * 0.08})`);
    b.addColorStop(1, 'rgba(120,85,40,0)');
    ctx.fillStyle = b;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < 320; i++) { // paper fibres
    const x = rand() * W, y = rand() * H, a = rand() * Math.PI;
    ctx.strokeStyle = `rgba(110,80,40,${0.04 + rand() * 0.07})`;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); ctx.stroke();
  }
  const edge = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.78);
  edge.addColorStop(0, 'rgba(60,35,15,0)');
  edge.addColorStop(1, 'rgba(60,35,15,0.5)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);
}

export function createFrontTexture(spec) {
  const rand = mulberry32(spec.number * 101 + spec.family.name.length * 977 + spec.family.name.charCodeAt(0));
  const [canvas, ctx] = newCanvas();
  const { family, value } = spec;
  paintParchment(ctx, rand);

  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(30, 30, W - 60, H - 60);

  // central medallion
  const cx = W / 2, cy = H / 2 - 8;
  const med = ctx.createRadialGradient(cx - 40, cy - 50, 20, cx, cy, 160);
  med.addColorStop(0, family.color);
  med.addColorStop(1, '#1d130d');
  ctx.fillStyle = med;
  ctx.beginPath(); ctx.arc(cx, cy, 155, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = 'rgba(169,138,63,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 138, 0, Math.PI * 2); ctx.stroke();
  family.draw(ctx, cx, cy, 98, '#efe1b8');

  // name plate
  ctx.fillStyle = INK;
  ctx.font = '600 30px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.letterSpacing = '6px';
  ctx.fillText(family.name.toUpperCase(), cx, H - 80);
  ctx.letterSpacing = '0px';

  // corner values (second one rotated 180 degrees)
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) { ctx.translate(W, H); ctx.rotate(Math.PI); }
    ctx.fillStyle = family.color;
    ctx.font = 'bold 88px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(value), 70, 125);
    family.draw(ctx, 70, 168, 24, family.color);
    ctx.restore();
  }
  return toTexture(canvas);
}

export function createBackTexture() {
  const rand = mulberry32(4242);
  const [canvas, ctx] = newCanvas();
  const bg = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.7);
  bg.addColorStop(0, '#2a1d3a');
  bg.addColorStop(1, '#0f0a16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(169,138,63,0.22)'; ctx.lineWidth = 2; // diamond lattice
  for (let i = -H; i < W + H; i += 44) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + H, 0); ctx.stroke();
  }
  for (let i = 0; i < 400; i++) { // subtle wear
    ctx.fillStyle = `rgba(255,240,210,${rand() * 0.03})`;
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }

  ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.lineWidth = 2; ctx.strokeRect(32, 32, W - 64, H - 64);

  // rosette: rotationally symmetric, so it reads the same upside down
  const cx = W / 2, cy = H / 2;
  ctx.fillStyle = '#150e1f';
  ctx.beginPath(); ctx.arc(cx, cy, 165, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD;
  for (const [r, w] of [[165, 5], [148, 2], [92, 3]]) {
    ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  drawStar(ctx, cx, cy, 138, 'rgba(169,138,63,0.85)');
  ctx.fillStyle = '#150e1f';
  ctx.beginPath(); ctx.arc(cx, cy, 82, 0, Math.PI * 2); ctx.fill();
  drawSun(ctx, cx, cy, 70, GOLD);
  for (const [x, y] of [[70, 70], [W - 70, 70], [70, H - 70], [W - 70, H - 70]]) {
    drawGem(ctx, x, y, 22, GOLD);
  }
  return toTexture(canvas);
}
