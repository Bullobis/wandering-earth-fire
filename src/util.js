import * as THREE from 'three';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash2(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return h - Math.floor(h); }
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }

export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,220,150,.6)', outer = 'rgba(255,180,80,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.32, mid); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeJupiterTexture() {
  const rand = mulberry32(7781);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const bands = ['#d8b38a', '#b9855a', '#ead4b6', '#a9734c', '#dcc09a', '#c18d61', '#efe0c7', '#b07a52', '#d3ab80', '#8f5f42'];
  let y = 0, i = 0;
  while (y < 512) { const h = 12 + ((i * 37) % 44); g.fillStyle = bands[i % bands.length]; g.fillRect(0, y, 1024, h); y += h; i++; }
  for (let k = 0; k < 300; k++) {
    g.globalAlpha = 0.05 + rand() * 0.11; g.fillStyle = rand() > 0.5 ? '#fff0d8' : '#56361f';
    g.beginPath(); g.ellipse(rand() * 1024, rand() * 512, 60 + rand() * 240, 3 + rand() * 11, 0, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 0.85; g.fillStyle = '#bf5a3e'; g.beginPath(); g.ellipse(300, 332, 74, 34, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 0.45; g.strokeStyle = '#f2c2a0'; g.lineWidth = 7; g.stroke();
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

/** 程序化环境贴图（给金属材质做反射），equirect canvas -> PMREM */
export function makeEnvMap(renderer, { top = '#0a1630', horizon = '#9fc2ea', bottom = '#1b2634', sun = [0.62, 0.42], sunColor = '255,244,220' } = {}) {
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, top); grd.addColorStop(0.5, horizon); grd.addColorStop(1, bottom);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const sx = sun[0] * W, sy = sun[1] * H;
  const rg = g.createRadialGradient(sx, sy, 0, sx, sy, W * 0.22);
  rg.addColorStop(0, `rgba(${sunColor},1)`); rg.addColorStop(0.12, `rgba(${sunColor},.85)`); rg.addColorStop(1, `rgba(${sunColor},0)`);
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose(); pmrem.dispose();
  return rt.texture;
}

export function makeStars(count = 1800, radius = 9000, seed = 20260207) {
  const rand = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2, el = Math.acos(1 - 2 * rand()), rr = radius;
    pos[i * 3] = Math.sin(el) * Math.cos(a) * rr; pos[i * 3 + 1] = Math.cos(el) * rr; pos[i * 3 + 2] = Math.sin(el) * Math.sin(a) * rr;
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfeeff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  stars.frustumCulled = false;
  return stars;
}