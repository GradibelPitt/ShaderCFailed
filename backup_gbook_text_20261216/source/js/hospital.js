// The hospital. Between the old computer (js/pcos.js: the upload) and the Black Tower (blacktower.html).
// He uploads, and wakes... in a hospital bed. Memory Care, fourth floor. The cleanest, most perfect place in the game: nothing flickers,
// nothing is missing, the sun comes in through the windows. Only one door at the end of the hall, Ward 413, does not hold together.
// Dr. Lin (a medical robot) wants one last memory exercise before she signs his discharge: fetch your own file from Records (the key is on
// your bed). Bring it to her and she tells you that you are cured, the towers and the rain were the illness, and the credits roll.
// Halfway through they stop. "shader compilation failed", and that error window stays hanging in her office. The hospital drops to its grey
// model, and what the papers really say shows through. Dr. Lin stands frozen; her ID card is on the desk, and 413 has a card reader.
// Behind 413 there is no room: nothing at all to walk on, only the bare grey sky and, far off, a computer in a pool of light. Upload through it, and he wakes
// in the tower. (Puzzles simplified at the user's request, 2026-12-08: a key and a card, no codes.)
// Always first person: the intro, the ending and the credits only ever turn your head.
// #nointro: start standing in 407.  #twist: start after the credits broke (also when the save has hospTwist).  #deep: start at door 413, open.
// ?lite: no ambient occlusion pass (slower computers).  ?lores=0.5: render small (headless tests).
//
// How it looks (after the pool and the moon station): every surface has its own procedural albedo, roughness and normal map, laid on in
// world metres; the ceiling panels are real area lights (their reflections run down the glossy vinyl); the room is captured once as its own
// environment map; the sun comes through the north windows with soft shadows; GTAO darkens corners and contact; a light grade, grain and
// vignette on top. Static meshes are merged by material once everything is built.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(407);
const HASH = location.hash || '';
const SAVE = window.SCF_SAVE || { get: () => null, set() {} };
const QS = new URLSearchParams(location.search), LORES = parseFloat(QS.get('lores')) || 0, LITE = QS.has('lite');
const V2 = (a, b) => new THREE.Vector2(a, b == null ? a : b);

/* ================= renderer ================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const pickPR = () => LORES || Math.min(window.devicePixelRatio || 1, 1.25);
renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
const EXPO = 0.92;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = EXPO;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
RectAreaLightUniformsLib.init();
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0xbfe4ff, 700, 3200);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 900); camera.rotation.order = 'YXZ';

/* ================= textures drawn in code ================= */
// periodic value noise: an N x N tile of a Px x Py lattice (both dividing N, so it repeats without a seam), and fBm of it
function vnoise(N, Px, Py, seed) {
  const r = mulberry32(seed), g = new Float32Array(Px * Py); for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = y / N * Py, iy = Math.floor(fy), t0 = fy - iy, ty = t0 * t0 * (3 - 2 * t0), y0 = (iy % Py) * Px, y1 = ((iy + 1) % Py) * Px;
    for (let x = 0; x < N; x++) {
      const fx = x / N * Px, ix = Math.floor(fx), s0 = fx - ix, tx = s0 * s0 * (3 - 2 * s0), x0 = ix % Px, x1 = (ix + 1) % Px;
      const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
      out[y * N + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}
function fbm(N, Px, Py, oct, seed, gain = 0.5) {
  const out = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let k = 0; k < oct; k++) { const n = vnoise(N, Math.min(N, Px << k), Math.min(N, Py << k), seed + k * 101); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= gain; }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
function pix(N, fn) {   // fn(i, x, y) -> [r, g, b] (0..255)
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); const im = g.createImageData(N, N), d = im.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, v = fn(i, x, y), o = i * 4; d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = 255; }
  g.putImageData(im, 0, 0); return { c, g };
}
function finish(c, srgb, metres) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (metres) t.repeat.set(1 / metres, 1 / metres); return t;
}
const grey = (v) => { v = clamp(v, 0, 1) * 255; return [v, v, v]; };
function normalTex(h, N, k, metres) {
  return finish(pix(N, (i, x, y) => {
    const xl = (x + N - 1) % N, xr = (x + 1) % N, yu = (y + N - 1) % N, yd = (y + 1) % N;
    const dx = (h[y * N + xr] - h[y * N + xl]) * k, dy = (h[yd * N + x] - h[yu * N + x]) * k; const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  }).c, false, metres);
}
const TEX = {};
// sheet vinyl: warm pale grey with small chips, a welded seam every 2 m, scuffs that are a little duller
{
  const N = 1024, mot = fbm(N, 4, 4, 4, 11), mid = fbm(N, 16, 16, 3, 23), fine = fbm(N, 256, 256, 2, 37);
  const seam = (x) => { const d = Math.min(x, N - x); return d < 1.2 ? 1 : d < 2.6 ? 0.35 : 0; };
  const A = pix(N, (i, x) => { const m = (mot[i] - 0.5) * 18 + (mid[i] - 0.5) * 7, s = seam(x); return [194 + m - s * 60, 191 + m - s * 58, 182 + m - s * 52]; });
  const r = mulberry32(5), chips = ['rgba(118,116,110,', 'rgba(236,233,224,', 'rgba(148,156,160,', 'rgba(176,160,134,', 'rgba(92,100,106,'];
  for (let k = 0; k < 30000; k++) { A.g.fillStyle = chips[k % 5] + (0.3 + r() * 0.55) + ')'; const s = 0.7 + r() * 2.0; A.g.fillRect(r() * N, r() * N, s, s * (0.5 + r())); }
  TEX.floorA = finish(A.c, true, 2);
  TEX.floorR = finish(pix(N, (i, x) => grey(0.17 + mid[i] * 0.26 + (mot[i] - 0.5) * 0.16 + seam(x) * 0.45)).c, false, 2);
  const h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] = fine[i] * 0.5 - seam(x) * 0.7; }
  TEX.floorN = normalTex(h, N, 1.0, 2);
}
// painted plaster: off-white, faint unevenness, orange peel
{
  const N = 512, low = fbm(N, 3, 3, 3, 41), peel = fbm(N, 256, 256, 1, 43);
  TEX.wallA = finish(pix(N, (i) => { const v = (low[i] - 0.5) * 8; return [236 + v, 233 + v, 226 + v]; }).c, true, 1.6);
  TEX.wallR = finish(pix(N, (i) => grey(0.62 + (low[i] - 0.5) * 0.16 + (peel[i] - 0.5) * 0.14)).c, false, 1.6);
  TEX.wallN = normalTex(peel, N, 1.2, 1.6);
}
// acoustic ceiling tiles in a white T-bar grid (two 0.6 m tiles a side), pinholes and fissures
{
  const N = 512, T2 = N / 2, gw = 4, bev = 7, r = mulberry32(52), pin = fbm(N, 64, 64, 2, 51);
  const h = new Float32Array(N * N), isG = new Uint8Array(N * N), dark = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x % T2, v = y % T2, e = Math.min(u, T2 - u, v, T2 - v), i = y * N + x;
    if (e < gw) { isG[i] = 1; h[i] = 0.55; } else h[i] = 0.25 + Math.min(1, (e - gw) / bev) * 0.75 + (pin[i] - 0.5) * 0.08;
  }
  for (let k = 0; k < 3200; k++) { const x = r() * N | 0, y = r() * N | 0, i = y * N + x; if (!isG[i]) { h[i] -= 0.35; dark[i] = 0.25; } }
  for (let k = 0; k < 420; k++) { let x = r() * N, y = r() * N, a = r() * 6.28; for (let s = 0; s < 6 + r() * 10; s++) { a += (r() - 0.5) * 1.2; x = (x + Math.cos(a) + N) % N; y = (y + Math.sin(a) + N) % N; const i = (y | 0) * N + (x | 0); if (!isG[i]) { h[i] -= 0.18; dark[i] = Math.max(dark[i], 0.12); } } }
  TEX.ceilA = finish(pix(N, (i) => (isG[i] ? [247, 247, 244] : [231 - dark[i] * 120, 229 - dark[i] * 120, 223 - dark[i] * 116])).c, true, 1.2);
  TEX.ceilR = finish(pix(N, (i) => grey(isG[i] ? 0.35 : 0.93)).c, false, 1.2);
  TEX.ceilN = normalTex(h, N, 1.6, 1.2);
}
// light oak veneer, the grain running up the door
{
  const N = 512, gr = fbm(N, 64, 3, 4, 61), fl = fbm(N, 3, 6, 3, 62);
  const ring = (i, x) => 0.5 + 0.5 * Math.sin((x / N * 34 + fl[i] * 1.3) * Math.PI * 2);
  TEX.woodA = finish(pix(N, (i, x) => { const k = 0.86 + 0.07 * ring(i, x) + 0.16 * (gr[i] - 0.5) * 2; return [196 * k, 156 * k, 112 * k]; }).c, true, 1);
  TEX.woodR = finish(pix(N, (i, x) => grey(0.42 + 0.14 * gr[i] - 0.06 * ring(i, x))).c, false, 1);
  const h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = gr[i] * 0.5 + ring(i, i % N) * 0.12; TEX.woodN = normalTex(h, N, 0.8, 1);
}
// brushed stainless: fine streaks one way
{
  const N = 256, s = fbm(N, 2, 256, 2, 71), s2 = fbm(N, 8, 64, 2, 72);
  TEX.brushA = finish(pix(N, (i) => { const k = 0.9 + 0.12 * s[i] + 0.06 * s2[i]; return [182 * k, 186 * k, 190 * k]; }).c, true, 0.6);
  TEX.brushR = finish(pix(N, (i) => grey(0.22 + 0.2 * s[i] + 0.08 * s2[i])).c, false, 0.6);
  TEX.brushN = normalTex(s, N, 0.6, 0.6);
}
// woven cloth (sheets, curtains, upholstery)
{
  const N = 256, n = fbm(N, 32, 32, 2, 81), F = 48;
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const cx = Math.floor(x / N * F), cy = Math.floor(y / N * F), u = (x / N * F) % 1, v = (y / N * F) % 1; const over = (cx + cy) % 2 === 0; h[y * N + x] = (over ? Math.sin(u * Math.PI) : Math.sin(v * Math.PI)) * 0.6 + n[y * N + x] * 0.4; }
  TEX.fabA = finish(pix(N, (i) => { const v = 225 + (h[i] - 0.5) * 50; return [v, v, v]; }).c, true, 0.25);
  TEX.fabN = normalTex(h, N, 1.6, 0.25);
}
// diamond plate for the floor behind 413
{
  const N = 256, n = fbm(N, 16, 16, 3, 91); const h = new Float32Array(N * N), P = 8;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N * P) % 1, v = (y / N * P) % 1, a = (Math.floor(x / N * P) + Math.floor(y / N * P)) % 2; const du = u - 0.5, dv = v - 0.5; const q = a ? Math.abs(du + dv) * 0.7 + Math.abs(du - dv) * 0.12 : Math.abs(du - dv) * 0.7 + Math.abs(du + dv) * 0.12; h[y * N + x] = (q < 0.1 ? 1 - q * 6 : 0) * 0.8 + n[y * N + x] * 0.25; }
  TEX.plateN = normalTex(h, N, 2.5, 0.8);
  TEX.plateR = finish(pix(N, (i) => grey(0.35 + n[i] * 0.4)).c, false, 0.8);
}
// a city block's face: floors of windows (one texture = 16 m by 16 m of facade)
{
  const N = 512, n = fbm(N, 8, 8, 3, 101), r = mulberry32(102), rows = 4, cols = 8, W = N / cols, Hh = N / rows;
  const lit = []; for (let k = 0; k < rows * cols; k++) lit.push(r());
  const A = pix(N, (i, x, y) => {
    const u = x % W, v = y % Hh, cell = Math.floor(y / Hh) * cols + Math.floor(x / W), inW = u > W * 0.14 && u < W * 0.86 && v > Hh * 0.22 && v < Hh * 0.8;
    if (inW) { const g = v / Hh, L = lit[cell]; if (L > 0.85) return [205, 205, 200]; return [62 + g * 70 + L * 20, 82 + g * 64 + L * 18, 104 + g * 60 + L * 16]; }
    const c = 196 + (n[i] - 0.5) * 30 - (v > Hh * 0.86 ? 26 : 0); return [c, c - 3, c - 9];
  });
  TEX.faceA = finish(A.c, true, 16);
  TEX.faceR = finish(pix(N, (i, x, y) => { const u = x % W, v = y % Hh; return grey(u > W * 0.14 && u < W * 0.86 && v > Hh * 0.22 && v < Hh * 0.8 ? 0.12 : 0.9); }).c, false, 16);
}
{ const N = 256, n = fbm(N, 4, 4, 5, 111); TEX.grass = finish(pix(N, (i) => { const k = 0.75 + n[i] * 0.5; return [84 * k, 108 * k, 70 * k]; }).c, true, 24); }
// a sign or a printed page, in the hospital's own clean look
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; }
function textTex(lines, o = {}) {
  const W = o.w || 512, Hh = o.h || 256;
  return canvasTex(W, Hh, (g, w, h) => {
    g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, w, h);
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); }
    g.fillStyle = o.fg || '#1d2a33'; g.textBaseline = 'top'; g.textAlign = o.align || 'center';
    let y = o.top != null ? o.top : 18;
    for (const L of lines) {
      const [txt, size, weight, col] = Array.isArray(L) ? L : [L, o.size || 34, o.weight || '600', null];
      g.font = `${weight || '600'} ${size}px ${o.font || "'Segoe UI', Helvetica, Arial, sans-serif"}`; g.fillStyle = col || o.fg || '#1d2a33';
      g.fillText(txt, o.align === 'left' ? (o.pad || 22) : w / 2, y); y += size * 1.28;
    }
  });
}

/* ================= materials ================= */
const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const fab = (color, o = {}) => std(Object.assign({ color, map: TEX.fabA, normalMap: TEX.fabN, normalScale: V2(0.5), roughness: 0.95 }, o));
const M = {
  floor: std({ map: TEX.floorA, roughnessMap: TEX.floorR, normalMap: TEX.floorN, normalScale: V2(0.5), roughness: 1, envMapIntensity: 0.85 }),
  wall: std({ map: TEX.wallA, roughnessMap: TEX.wallR, normalMap: TEX.wallN, normalScale: V2(0.1), roughness: 1, envMapIntensity: 0.6 }),
  guard: phys({ color: 0xa3bfb4, roughness: 0.4, clearcoat: 0.15, normalMap: TEX.wallN, normalScale: V2(0.12), envMapIntensity: 0.8 }),   // PVC wall protection, sage
  skirt: std({ color: 0x59605f, roughness: 0.42 }),
  ceil: std({ map: TEX.ceilA, roughnessMap: TEX.ceilR, normalMap: TEX.ceilN, normalScale: V2(0.7), roughness: 1, envMapIntensity: 0.5 }),
  rail: std({ map: TEX.woodA, roughnessMap: TEX.woodR, normalMap: TEX.woodN, normalScale: V2(0.2), roughness: 0.8, color: 0xe8d9c4 }),
  door: std({ map: TEX.woodA, roughnessMap: TEX.woodR, normalMap: TEX.woodN, normalScale: V2(0.35), roughness: 1 }),
  desk: std({ map: TEX.woodA, roughnessMap: TEX.woodR, normalMap: TEX.woodN, normalScale: V2(0.3), roughness: 0.85, color: 0xf0e6da }),
  frame: std({ color: 0xd2d5d7, roughness: 0.38, metalness: 0.35 }),
  steel: std({ color: 0xffffff, map: TEX.brushA, roughnessMap: TEX.brushR, normalMap: TEX.brushN, normalScale: V2(0.3), metalness: 1, roughness: 1 }),
  chrome: std({ color: 0xe6eaee, metalness: 1, roughness: 0.1 }),
  alu: std({ color: 0xc6cacd, metalness: 0.9, roughness: 0.32 }),
  darkMetal: std({ color: 0x34383d, roughness: 0.42, metalness: 0.7 }),
  white: std({ color: 0xf2f2ef, roughness: 0.5 }),
  plasticW: phys({ color: 0xeceeef, roughness: 0.35, clearcoat: 0.3 }),
  plasticG: std({ color: 0x9aa2a6, roughness: 0.45 }),
  plastic: std({ color: 0x23272b, roughness: 0.45 }),
  sheet: fab(0xf6f7f5),
  blanket: fab(0x8fa9c6),
  curtain: fab(0xb3ccd3, { side: THREE.DoubleSide }),
  chair: fab(0x6c9389),
  chairB: fab(0x8a7f74),
  cabinet: std({ color: 0xd7dade, roughness: 0.34, metalness: 0.45 }),
  counter: phys({ color: 0xebe7df, roughness: 0.28, clearcoat: 0.45 }),
  screen: std({ color: 0x06080a, roughness: 0.06, metalness: 0.5, envMapIntensity: 1.3 }),
  glass: phys({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.06, envMapIntensity: 0.8, depthWrite: false }),
  plant: std({ color: 0x3e6b37, roughness: 0.62, side: THREE.DoubleSide }),
  plant2: std({ color: 0x557f3e, roughness: 0.62, side: THREE.DoubleSide }),
  soil: std({ color: 0x3b2c20, roughness: 1 }),
  pot: phys({ color: 0xe5dfd4, roughness: 0.45, clearcoat: 0.2 }),
  red: phys({ color: 0xb3221c, roughness: 0.3, clearcoat: 0.5 }),
  book: [0x7b2f2f, 0x2f4b7b, 0x3f6b3f, 0xb89b5a, 0x555555, 0x8a5a2b, 0x2a6a6a].map((c) => std({ color: c, roughness: 0.7 })),
  lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.45, 2.6) }),     // the lit diffusers (over 1, so the bloom catches them)
  lampOff: std({ color: 0xe8eaec, roughness: 0.3 }),
  // the ward behind 413: never part of the hospital's skin, so it never goes grey
  realSteel: std({ color: 0x555862, map: TEX.brushA, normalMap: TEX.brushN, normalScale: V2(0.4), roughness: 0.48, metalness: 0.75 }),
  realFloor: std({ color: 0x2c2e33, roughnessMap: TEX.plateR, normalMap: TEX.plateN, normalScale: V2(1), roughness: 1, metalness: 0.8 }),
  realGlow: std({ color: 0x220508, emissive: 0xff3b55, emissiveIntensity: 1.6, roughness: 0.6 }),
  realSkin: std({ color: 0xb08a80, roughness: 0.7 }),
  realGlass: phys({ color: 0xff8090, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
  cable: std({ color: 0x0c0c0d, roughness: 0.55 }),
  pipe: std({ color: 0x3c3f45, roughness: 0.4, metalness: 0.8 }),
};
// The grey model: what is left when the hospital's textures fail. Lit flat, a 1 m grid (and a fine 0.25 m one) laid on in world space.
const GREY_U = { uTime: { value: 0 }, uTint: { value: new THREE.Color(0.42, 0.42, 0.43) } };
const GREY = new THREE.ShaderMaterial({
  uniforms: GREY_U,
  vertexShader: `varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform float uTime; uniform vec3 uTint; varying vec3 vW, vN;
    float grid(vec2 c, float s){ vec2 q = c / s; vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q); return 1.0 - min(min(g.x, g.y), 1.0); }
    void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 a = abs(n);
      vec2 c = a.y > 0.5 ? vW.xz : (a.x > a.z ? vW.zy : vW.xy);
      float L = 0.62 + 0.28 * dot(n, normalize(vec3(0.35, 1.0, 0.25))) + 0.06 * n.z;
      vec3 col = uTint * L;
      col *= 1.0 - 0.32 * grid(c, 1.0) - 0.1 * grid(c, 0.25);
      float d = length(vW - cameraPosition); col *= mix(1.0, 0.55, smoothstep(6.0, 40.0, d));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
function greyTex(lines, o = {}) { return textTex(lines, Object.assign({ bg: '#8d8d8f', fg: '#18181a', font: "Consolas, 'Courier New', monospace", weight: '700', border: '#5f5f62' }, o)); }
const greyMat = (lines, o) => new THREE.MeshBasicMaterial({ map: greyTex(lines, o), toneMapped: false });

/* ================= building blocks ================= */
const H = 3.0, T = 0.16;                     // ceiling height, wall thickness
const BOX = new THREE.BoxGeometry(1, 1, 1);
const world = new THREE.Group(); scene.add(world);
const COLS = [];                             // what you cannot walk through: {x0,z0,x1,z1,on}
const RAYABLE = [];                          // what stops your hand reaching for something (walls, doors, big furniture)
function addCol(x0, z0, x1, z1, on) { const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), on: on || null }; COLS.push(c); return c; }
// texture coordinates in world metres, picked by which way each face looks (so one material tiles the same on every box)
function worldUV(g, ox, oy, oz) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; if (!uv) return g;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz, nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (ay >= ax && ay >= az) uv.setXY(i, x, ny > 0 ? -z : z); else if (ax >= az) uv.setXY(i, nx > 0 ? -z : z, y); else uv.setXY(i, nz > 0 ? x : -x, y);
  }
  uv.needsUpdate = true; return g;
}
function box(w, h, d, mat, x, y, z, o = {}) {
  const r = o.round ? Math.min(o.round, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3) : 0;
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  if (o.uv !== false) worldUV(geo, x, y, z);
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = o.cast !== false; m.receiveShadow = true; (o.parent || world).add(m);
  if (o.col) addCol(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  if (o.ray !== false && (o.col || o.ray)) RAYABLE.push(m);
  if (o.keep) m.userData.keep = true; if (o.dyn) m.userData.dyn = true;
  return m;
}
function mesh(geo, mat, x, y, z, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  m.castShadow = o.cast !== false; m.receiveShadow = true; (o.parent || world).add(m); if (o.keep) m.userData.keep = true; if (o.dyn) m.userData.dyn = true; return m;
}
const cylG = (r0, r1, h, s) => new THREE.CylinderGeometry(r0, r1, h, s || 20);
function plane(w, d, mat, x, y, z, rx, ry, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0, 'YXZ');
  m.receiveShadow = true; m.castShadow = !!o.cast; (o.parent || world).add(m); if (o.keep) m.userData.keep = true; if (o.dyn) m.userData.dyn = true; return m;
}
function slab(x0, z0, x1, z1, y, mat, down) {   // a floor (or, down, a ceiling) in world UVs
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(down ? Math.PI / 2 : -Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); worldUV(g, 0, 0, 0);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; world.add(m); return m;
}
function floorAt(x0, z0, x1, z1, mat) { return slab(x0, z0, x1, z1, 0, mat || M.floor); }
function ceilAt(x0, z0, x1, z1, y = H) { const m = slab(x0, z0, x1, z1, y, M.ceil, true); m.castShadow = true; return m; }
// a wall along x (at z = c) or along z (at x = c), from a0 to a1, with holes {a, b, y0, y1}: a door when y0 is 0, a window otherwise
function wall(axis, c, a0, a1, holes = [], mat = M.wall, o = {}) {
  const top = o.h || H;
  const seg = (s0, s1, y0, y1) => {
    const len = s1 - s0, h = y1 - y0; if (len < 0.005 || h < 0.005 || y1 > top + 1e-6) return;
    const mid = (s0 + s1) / 2, ym = (y0 + y1) / 2;
    const m = axis === 'x' ? box(len, h, T, mat, mid, ym, c, { keep: o.keep }) : box(T, h, len, mat, c, ym, mid, { keep: o.keep });
    RAYABLE.push(m);
  };
  holes = holes.slice().sort((p, q) => p.a - q.a); let cur = a0;
  for (const ho of holes) { seg(cur, ho.a, 0, top); seg(ho.a, ho.b, 0, ho.y0); seg(ho.a, ho.b, Math.min(ho.y1, top), top); cur = ho.b; }
  seg(cur, a1, 0, top);
  const col = (s0, s1) => { if (s1 - s0 < 0.005) return; if (axis === 'x') addCol(s0, c - T / 2, s1, c + T / 2); else addCol(c - T / 2, s0, c + T / 2, s1); };
  let s = a0; for (const ho of holes) { if (ho.y0 < 0.05) { col(s, ho.a); s = ho.b; } } col(s, a1);
  // the corridor's trim, on one side (trim: +1 or -1, the side you see it from): a coved dark skirting, sage PVC wall guard to a metre with an
  // aluminium cap, and a wooden handrail on steel brackets
  if (o.trim) {
    let s2 = a0; const parts = []; for (const ho of holes) { if (ho.y0 < 0.05) { parts.push([s2, ho.a - 0.09]); s2 = ho.b + 0.09; } } parts.push([s2, a1]);
    for (const [p0, p1] of parts) {
      const len = p1 - p0; if (len < 0.1) continue; const mid = (p0 + p1) / 2, f = c + o.trim * T / 2;
      const put = (h, y, th, mat2, cast) => (axis === 'x' ? box(len, h, th, mat2, mid, y, f + o.trim * th / 2, { cast: !!cast }) : box(th, h, len, mat2, f + o.trim * th / 2, y, mid, { cast: !!cast }));
      put(0.1, 0.05, 0.014, M.skirt); put(0.9, 0.55, 0.006, M.guard); put(0.022, 1.0, 0.012, M.alu);
      const rl = axis === 'x' ? box(len, 0.055, 0.05, M.rail, mid, 0.91, f + o.trim * 0.075, { round: 0.02 }) : box(0.05, 0.055, len, M.rail, f + o.trim * 0.075, 0.91, mid, { round: 0.02 });
      rl.castShadow = true;
      for (let q = p0 + 0.25; q < p1 - 0.1; q += 1.2) { if (axis === 'x') box(0.03, 0.05, 0.05, M.steel, q, 0.865, f + o.trim * 0.03); else box(0.05, 0.05, 0.03, M.steel, f + o.trim * 0.03, 0.865, q); }
    }
  }
}
// a ceiling light: a recessed troffer, its lit diffuser, and (area) a real rectangular light the size of it
const LIGHTS = [];
function troffer(x, z, w, d, power, y = H) {
  box(w + 0.05, 0.03, d + 0.05, M.frame, x, y - 0.012, z, { cast: false });
  box(w, 0.02, d, M.lamp, x, y - 0.02, z, { cast: false });
  if (power) {
    const L = new THREE.RectAreaLight(0xf4f6ff, power, w, d); L.position.set(x, y - 0.035, z); L.rotation.x = -Math.PI / 2; scene.add(L); LIGHTS.push(L);
    return L;
  }
  return null;
}
// a spot under a troffer, only for its shadows (the area lights cast none)
function shadowSpot(x, z, power, tx, tz) {
  const s = new THREE.SpotLight(0xf4f6ff, power, 9, 1.15, 0.9, 2); s.position.set(x, H - 0.08, z); s.target.position.set(tx == null ? x : tx, 0, tz == null ? z : tz);
  s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 0.2; s.shadow.camera.far = 9; s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03; s.shadow.radius = 4;
  scene.add(s); scene.add(s.target); LIGHTS.push(s); return s;
}

/* ================= the floor plan =================
   The corridor runs along x from 0 (the lifts) to 40 (Ward 413), z from -1.6 to 1.6.
   North side (z < -1.6), 5 m a room: 401 403 405 407 409 411, Records (x 30-35), Dr. Lin's office (x 35-40).
   South side (z > 1.6): 402 404 406 408 410 412, the nurses' station (open, x 30-35), the day room (x 35-40).
   Behind 413 (x 40-64), narrower and lower: the real ward. At its end (x 64-72): the computer. */
const CZ = 1.6, RZ = 6.6, CX1 = 40;
const NORTH = ['401', '403', '405', '407', '409', '411', 'REC', 'OFF'];
const SOUTH = ['402', '404', '406', '408', '410', '412', 'NUR', 'DAY'];
const doorSpan = (i) => [5 * i + 3.4, 5 * i + 4.6];
const OPEN_ROOMS = new Set([3, 6, 7]);   // the north rooms you can go into (407, Records, the office); south: the nurses and the day room
floorAt(0, -CZ, CX1, CZ); ceilAt(0, -CZ, CX1, CZ);
for (let i = 0; i < 8; i++) {
  if (OPEN_ROOMS.has(i)) { floorAt(5 * i, -RZ, 5 * i + 5, -CZ); ceilAt(5 * i, -RZ, 5 * i + 5, -CZ); }
  if (i >= 6) { floorAt(5 * i, CZ, 5 * i + 5, RZ); ceilAt(5 * i, CZ, 5 * i + 5, RZ); }
}
{
  const nh = [], sh = [];
  for (let i = 0; i < 8; i++) { const [a, b] = doorSpan(i); nh.push({ a, b, y0: 0, y1: 2.15 }); }
  for (let i = 0; i < 8; i++) {
    if (SOUTH[i] === 'NUR') { sh.push({ a: 30.5, b: 34.5, y0: 0, y1: 2.3 }); continue; }
    if (SOUTH[i] === 'DAY') { sh.push({ a: 36.2, b: 38.8, y0: 0, y1: 2.3 }); continue; }
    const [a, b] = doorSpan(i); sh.push({ a, b, y0: 0, y1: 2.15 });
  }
  wall('x', -CZ, 0, CX1, nh, M.wall, { trim: 1 });
  wall('x', CZ, 0, CX1, sh, M.wall, { trim: -1 });
}
for (let i = 0; i <= 8; i++) { if (OPEN_ROOMS.has(i) || OPEN_ROOMS.has(i - 1)) wall('z', 5 * i, -RZ, -CZ); if (i >= 6) wall('z', 5 * i, CZ, RZ); }
wall('x', -RZ, 15, 20, [{ a: 15.9, b: 18.9, y0: 0.85, y1: 2.45 }]); wall('x', -RZ, 30, 40, [{ a: 35.8, b: 39.2, y0: 0.85, y1: 2.5 }]);
wall('x', RZ, 30, CX1, [{ a: 35.4, b: 39.6, y0: 0.5, y1: 2.6 }]);
wall('z', 0, -CZ, CZ, [], M.wall, { trim: 1 });
// windows: frames, mullions, the sill, and a pane of glass (gone with the textures)
function windowFrame(x0, x1, y0, y1, z) {
  const w = x1 - x0, xm = (x0 + x1) / 2, s = -Math.sign(z);
  box(w, 0.06, 0.2, M.frame, xm, y0 - 0.03, z); box(w, 0.06, 0.2, M.frame, xm, y1 + 0.03, z);
  box(0.06, y1 - y0, 0.12, M.frame, x0 + 0.03, (y0 + y1) / 2, z); box(0.06, y1 - y0, 0.12, M.frame, x1 - 0.03, (y0 + y1) / 2, z);
  const n = Math.round(w / 1.4); for (let k = 1; k < n; k++) box(0.05, y1 - y0, 0.09, M.frame, x0 + w * k / n, (y0 + y1) / 2, z);
  box(w, 0.04, 0.08, M.frame, xm, y0 + (y1 - y0) * 0.66, z);
  box(w + 0.16, 0.035, 0.26, M.counter, xm, y0 - 0.075, z + s * 0.12, { round: 0.01 });   // the sill
  const pane = plane(w, y1 - y0, M.glass, xm, (y0 + y1) / 2, z, 0, 0); pane.userData.greyHide = true; pane.userData.noAO = true; pane.castShadow = false; pane.receiveShadow = false;
}
windowFrame(15.9, 18.9, 0.85, 2.45, -RZ); windowFrame(35.8, 39.2, 0.85, 2.5, -RZ); windowFrame(35.4, 39.6, 0.5, 2.6, RZ);
wall('z', CX1, -CZ, CZ, [{ a: -0.6, b: 0.6, y0: 0, y1: 2.15 }], M.wall, { trim: -1 });
// lights: a troffer every 2.5 m down the corridor (every other one a real area light), one in each room you can go into
for (let x = 2.5; x < CX1; x += 5) { troffer(x, 0, 0.6, 1.2, 13); troffer(x + 2.5, 0, 0.6, 1.2, 0); }
troffer(17.5, -4.1, 1.2, 0.6, 14); troffer(32.5, -4.1, 1.2, 0.6, 13); troffer(37.5, -4.1, 1.2, 0.6, 12);
troffer(32.5, 4.1, 1.2, 0.6, 13); troffer(37.5, 4.1, 1.2, 0.6, 11);
shadowSpot(17.5, -4.1, 7, 16.8, -4.3); shadowSpot(37.5, -4.1, 6, 37.6, -4.8);
// what is on the ceiling: smoke detectors, sprinkler heads, square air diffusers, two camera domes
for (let x = 5; x < CX1; x += 10) mesh(cylG(0.06, 0.065, 0.035), M.plasticW, x, H - 0.018, 0.85, { cast: false });
for (let x = 1.25; x < CX1; x += 2.5) { mesh(cylG(0.018, 0.028, 0.02), M.chrome, x, H - 0.01, -0.85, { cast: false }); mesh(cylG(0.004, 0.004, 0.035), M.chrome, x, H - 0.035, -0.85, { cast: false }); }
for (let x = 1.25; x < CX1; x += 5) { box(0.6, 0.02, 0.6, M.plasticW, x, H - 0.01, 0, { cast: false }); for (let k = -2; k <= 2; k++) box(0.5 - Math.abs(k) * 0.08, 0.012, 0.012, M.frame, x, H - 0.025, k * 0.1, { cast: false }); }
const DOMES = [];
for (const x of [1.4, 38.4]) { mesh(cylG(0.09, 0.09, 0.03), M.plasticW, x, H - 0.015, 1.1, { cast: false }); DOMES.push(mesh(new THREE.SphereGeometry(0.075, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.screen, x, H - 0.03, 1.1, { cast: false })); }

/* ---------------- doors ---------------- */
// A door: a veneered slab in a painted steel frame, steel kick plates, a vision panel, lever handles, a closer. open(): it swings in.
const DOORS = {};
function makeDoor(id, x0, x1, z, side, o = {}) {
  const w = x1 - x0, xm = (x0 + x1) / 2, g = new THREE.Group(); world.add(g);
  box(0.07, 2.18, T + 0.05, M.frame, x0 + 0.035, 1.09, z); box(0.07, 2.18, T + 0.05, M.frame, x1 - 0.035, 1.09, z); box(w, 0.07, T + 0.05, M.frame, xm, 2.15, z);
  const pivot = new THREE.Group(); pivot.position.set(x0 + 0.07, 0, z); g.add(pivot);
  const sw = w - 0.14, slabM = box(sw, 2.08, 0.045, o.mat || M.door, sw / 2, 1.04, 0, { parent: pivot });
  for (const s of [-1, 1]) {
    box(sw - 0.02, 0.25, 0.004, M.steel, sw / 2, 0.14, s * 0.025, { parent: pivot, cast: false });                                          // kick plates
    const hx = sw - 0.09; mesh(cylG(0.026, 0.026, 0.012), M.steel, hx, 1.0, s * 0.03, { parent: pivot, rx: Math.PI / 2, cast: false });   // lever handles
    mesh(cylG(0.009, 0.009, 0.05), M.steel, hx, 1.0, s * 0.05, { parent: pivot, rx: Math.PI / 2, cast: false });
    box(0.13, 0.018, 0.018, M.steel, hx - 0.06, 1.0, s * 0.074, { parent: pivot, round: 0.008, cast: false });
  }
  if (o.vision) { box(0.16, 0.66, 0.05, M.screen, sw * 0.5, 1.45, 0, { parent: pivot, cast: false }); for (const s of [-1, 1]) { box(0.2, 0.7, 0.006, M.frame, sw * 0.5, 1.45, s * 0.026, { parent: pivot, cast: false }); box(0.14, 0.62, 0.007, M.screen, sw * 0.5, 1.45, s * 0.028, { parent: pivot, cast: false }); } }
  box(0.28, 0.05, 0.05, M.alu, sw * 0.3, 2.02, side * 0.05, { parent: pivot, round: 0.01, cast: false });                                 // the closer
  RAYABLE.push(slabM);
  const col = addCol(x0, z - 0.06, x1, z + 0.06, () => !D.open);
  const D = { id, open: false, t: 0, pivot, slab: slabM, col, side, x0, x1, z,
    tick(dt) { const tt = this.open ? 1 : 0; this.t += (tt - this.t) * Math.min(1, dt * 3.2); this.pivot.rotation.y = side * this.t * 1.45; },
  };
  DOORS[id] = D; return D;
}
for (let i = 0; i < 8; i++) { const [a, b] = doorSpan(i); makeDoor('n' + NORTH[i], a, b, -CZ, -1, { vision: NORTH[i].length === 3 && NORTH[i] !== 'REC' }); }
for (let i = 0; i < 6; i++) { const [a, b] = doorSpan(i); makeDoor('s' + SOUTH[i], a, b, CZ, 1, { vision: true }); }
// Ward 413's door, at the end of the corridor: heavier, steel, a red plate. Built in its own frame of reference and turned.
const D413 = (() => {
  const g = new THREE.Group(); g.position.set(CX1, 0, 0); g.rotation.y = Math.PI / 2; world.add(g);
  box(0.07, 2.18, T + 0.05, M.frame, -0.565, 1.09, 0, { parent: g }); box(0.07, 2.18, T + 0.05, M.frame, 0.565, 1.09, 0, { parent: g }); box(1.2, 0.07, T + 0.05, M.frame, 0, 2.15, 0, { parent: g });
  const pivot = new THREE.Group(); g.add(pivot);
  const mat = std({ color: 0xe6e7e8, roughness: 0.32, metalness: 0.35, normalMap: TEX.brushN, normalScale: V2(0.2) });
  const slabM = box(1.06, 2.08, 0.06, mat, 0, 1.04, 0, { parent: pivot }); RAYABLE.push(slabM);
  const plate = box(0.5, 0.12, 0.065, phys({ color: 0xa82424, roughness: 0.35, clearcoat: 0.6 }), 0, 1.6, 0, { parent: pivot, cast: false });
  box(1.0, 0.3, 0.064, M.steel, 0, 0.17, 0, { parent: pivot, cast: false });
  const col = addCol(CX1 - 0.07, -0.6, CX1 + 0.07, 0.6, () => !D.open);
  const D = { id: '413', open: false, t: 0, pivot, slab: slabM, mat, plate, col,
    tick(dt) { const tt = this.open ? 1 : 0; this.t += (tt - this.t) * Math.min(1, dt * 1.6); this.pivot.position.x = -this.t * 1.1; },
  };
  DOORS['413'] = D; return D;
})();

/* ---------------- signs ---------------- */
const SIGNS = [];   // grey is what the sign really says, once the textures go
function sign(lines, w, h, x, y, z, ry, o = {}, greyLines, go) {
  const clean = phys({ map: textTex(lines, Object.assign({ w: 512, h: 256 }, o)), roughness: 0.32, clearcoat: 0.6 });
  const m = plane(w, h, clean, x, y, z, 0, ry, { dyn: true }); m.castShadow = false;
  m.userData.greyMat = greyLines ? greyMat(greyLines, Object.assign({ w: 512, h: 256 }, go || o)) : null;
  SIGNS.push(m); return m;
}
const navy = { bg: '#24414f', fg: '#ffffff' };
for (let i = 0; i < 8; i++) {
  const [a] = doorSpan(i);
  if (i < 6) sign([[NORTH[i], 120, '700']], 0.3, 0.17, a - 0.3, 1.6, -CZ + T / 2 + 0.008, 0, Object.assign({ w: 256, h: 150, top: 8 }, navy));
  if (i < 6) sign([[SOUTH[i], 120, '700']], 0.3, 0.17, a - 0.3, 1.6, CZ - T / 2 - 0.008, Math.PI, Object.assign({ w: 256, h: 150, top: 8 }, navy));
}
sign([['RECORDS', 64, '700'], ['Staff only', 40, '500']], 0.46, 0.23, 33.0, 1.62, -CZ + T / 2 + 0.008, 0, Object.assign({ top: 40 }, navy));
sign([['Dr. M. LIN', 60, '700'], ['Attending Physician', 38, '500']], 0.46, 0.23, 38.0, 1.62, -CZ + T / 2 + 0.008, 0, Object.assign({ top: 44 }, navy), [['Dr. M. LIN', 60], ['npc_handler.prefab', 36]]);
sign([['NURSES', 64, '700']], 0.9, 0.22, 32.5, 2.48, CZ - T / 2 - 0.008, Math.PI, Object.assign({ w: 512, h: 128, top: 26 }, navy));
sign([['DAY ROOM', 64, '700']], 0.9, 0.22, 37.5, 2.48, CZ - T / 2 - 0.008, Math.PI, Object.assign({ w: 512, h: 128, top: 26 }, navy));
const SIGN413 = sign([['413', 120, '700']], 0.3, 0.17, CX1 - T / 2 - 0.008, 2.38, 0, -Math.PI / 2, Object.assign({ w: 256, h: 150, top: 8 }, navy), [['413', 120]], { w: 256, h: 150 });
sign([['KERNEL HEALTH SYSTEMS', 30, '600', '#6a8794'], ['4F  MEMORY CARE', 50, '700'], ['', 14], ['Wards 401 - 412', 36, '500'], ['Records  ·  Dr. M. Lin', 32, '500'], ['Nurses  ·  Day Room', 32, '500']],
  1.0, 0.75, 1.6, 1.55, -CZ + T / 2 + 0.008, 0, { w: 512, h: 384, top: 26, border: '#24414f' },
  [['4F', 70], ['wards: 1', 40], ['instances: 12', 40], ['subject: 413', 40]], { w: 512, h: 384, top: 40 });
box(1.04, 0.79, 0.012, M.alu, 1.6, 1.55, -CZ + T / 2, { cast: false });   // (its frame stays behind the sign's face)
// exit signs, lit green, hanging from the ceiling
const EXIT_M = new THREE.MeshBasicMaterial({ map: canvasTex(512, 192, (g, w, h) => { g.fillStyle = '#0d7a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2fff6'; g.font = "800 120px 'Segoe UI', Arial, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', w * 0.58, h / 2 + 6); g.beginPath(); g.moveTo(40, h / 2); g.lineTo(110, h / 2 - 50); g.lineTo(110, h / 2 + 50); g.fill(); }) });
EXIT_M.color = new THREE.Color(1.6, 1.6, 1.6);
for (const x of [3.2, 21.0]) { box(0.02, 0.24, 0.62, M.white, x, H - 0.33, 0, { cast: false }); for (const s of [-1, 1]) plane(0.58, 0.21, EXIT_M, x + s * 0.012, H - 0.33, 0, 0, s * Math.PI / 2, { dyn: true }); box(0.01, 0.2, 0.01, M.alu, x, H - 0.1, 0, { cast: false }); }
// the lifts, at the west end: brushed steel, a call panel, a floor indicator
{
  const ex = T / 2 + 0.02;
  box(0.06, 2.34, 1.76, M.steel, ex, 1.17, 0, { cast: false });
  box(0.05, 2.12, 0.74, M.steel, ex + 0.03, 1.06, -0.375, { col: true }); box(0.05, 2.12, 0.74, M.steel, ex + 0.03, 1.06, 0.375, { col: true });
  box(0.02, 0.26, 0.12, M.steel, ex + 0.01, 1.1, 1.1, { cast: false, round: 0.005 });
  for (const y of [1.15, 1.05]) mesh(cylG(0.018, 0.018, 0.01), M.chrome, ex + 0.025, y, 1.1, { rz: Math.PI / 2, cast: false });
  sign([['4', 90, '700']], 0.16, 0.12, ex + 0.04, 2.45, 0, Math.PI / 2, { w: 256, h: 192, top: 40, bg: '#101418', fg: '#ff8a3a' });
}
// a clock (stopped at 4:07)
{
  const c = plane(0.32, 0.32, std({ map: canvasTex(256, 256, (g) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#2b2b2b'; g.stroke();
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.lineWidth = 6; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); g.stroke(); }
    const hand = (a, l, wd) => { g.lineWidth = wd; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); };
    hand((4 + 7 / 60) / 12 * Math.PI * 2, 62, 9); hand(7 / 60 * Math.PI * 2, 92, 6);
  }), roughness: 0.3, alphaTest: 0.5 }), 21.2, 2.45, CZ - T / 2 - 0.035, 0, Math.PI, { dyn: true });
  mesh(cylG(0.17, 0.17, 0.03, 40), M.plasticW, 21.2, 2.45, CZ - T / 2 - 0.016, { rx: Math.PI / 2, cast: false });
}

/* ---------------- along the corridor ---------------- */
function sanitizer(x, z, s) { box(0.11, 0.24, 0.1, M.plasticW, x, 1.28, z + s * 0.05, { round: 0.02, cast: false }); box(0.07, 0.1, 0.004, M.plasticG, x, 1.31, z + s * 0.101, { cast: false }); box(0.05, 0.015, 0.03, M.plastic, x, 1.17, z + s * 0.09, { cast: false }); }
function outlet(x, y, z, s) { box(0.08, 0.12, 0.008, M.plasticW, x, y, z + s * 0.004, { cast: false }); for (const dy of [-0.025, 0.025]) box(0.012, 0.03, 0.004, M.plastic, x, y + dy, z + s * 0.009, { cast: false }); }
for (let i = 0; i < 8; i++) {
  const [, b] = doorSpan(i);
  sanitizer(b + 0.3, -CZ + T / 2, 1); outlet(b + 0.3, 0.35, -CZ + T / 2, 1);
  if (i < 6) { sanitizer(b + 0.3, CZ - T / 2, -1); outlet(b + 0.3, 0.35, CZ - T / 2, -1); }
}
// a fire extinguisher in a recessed cabinet, and a red pull station
{
  const z = -CZ + T / 2, x = 12.2;
  box(0.46, 0.8, 0.02, M.steel, x, 1.25, z + 0.01, { cast: false }); box(0.4, 0.74, 0.01, M.screen, x, 1.25, z + 0.022, { cast: false });
  mesh(cylG(0.075, 0.075, 0.42), M.red, x, 1.15, z + 0.08, { cast: false }); mesh(cylG(0.03, 0.04, 0.07), M.darkMetal, x, 1.4, z + 0.08, { cast: false });
  box(0.12, 0.16, 0.05, M.red, 27.1, 1.25, z + 0.025, { round: 0.01, cast: false });
}
// art: soft painted landscapes in pale frames
function art(x, y, z, ry, seed, w = 0.9, h = 0.62) {
  const r = mulberry32(seed);
  const t = canvasTex(512, 352, (g, W, Hh) => {
    const sky = g.createLinearGradient(0, 0, 0, Hh); sky.addColorStop(0, `hsl(${200 + r() * 20},45%,${70 + r() * 10}%)`); sky.addColorStop(1, `hsl(${30 + r() * 20},55%,88%)`); g.fillStyle = sky; g.fillRect(0, 0, W, Hh);
    for (let k = 0; k < 4; k++) { g.fillStyle = `hsl(${90 + r() * 60},${25 + k * 6}%,${62 - k * 10}%)`; g.beginPath(); g.moveTo(0, Hh); let yy = Hh * (0.45 + k * 0.12); g.lineTo(0, yy); for (let xx = 0; xx <= W; xx += 16) { yy += (r() - 0.5) * 18; g.lineTo(xx, yy); } g.lineTo(W, Hh); g.fill(); }
    g.fillStyle = 'rgba(255,245,220,0.8)'; g.beginPath(); g.arc(W * (0.2 + r() * 0.6), Hh * 0.25, 22, 0, 7); g.fill();
  });
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  box(w + 0.08, h + 0.08, 0.03, M.desk, 0, 0, 0.015, { parent: g, uv: false, cast: false });
  plane(w - 0.06, h - 0.06, std({ map: t, roughness: 0.8 }), 0, 0, 0.034, 0, 0, { parent: g });   // (in front of the white mount, whose face is at 0.032)
  box(w - 0.02, h - 0.02, 0.004, M.white, 0, 0, 0.03, { parent: g, cast: false });
}
art(6.4, 1.6, -CZ + T / 2, 0, 3); art(21.4, 1.6, -CZ + T / 2, 0, 5); art(11.3, 1.6, CZ - T / 2, Math.PI, 7); art(26.3, 1.6, CZ - T / 2, Math.PI, 9);
// a wheelchair parked by 406, a linen cart by 411, a bench outside Records
function wheelchair(x, z, ry) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  for (const s of [-1, 1]) {
    mesh(new THREE.TorusGeometry(0.29, 0.016, 8, 40), M.plastic, s * 0.3, 0.3, 0.05, { parent: g, ry: Math.PI / 2 }); mesh(new THREE.TorusGeometry(0.26, 0.006, 6, 40), M.chrome, s * 0.33, 0.3, 0.05, { parent: g, ry: Math.PI / 2, cast: false });
    mesh(cylG(0.06, 0.06, 0.03), M.plastic, s * 0.22, 0.06, -0.42, { parent: g, rz: Math.PI / 2 });
    mesh(cylG(0.012, 0.012, 0.9), M.chrome, s * 0.24, 0.62, 0.18, { parent: g, rx: -0.12 }); mesh(cylG(0.012, 0.012, 0.5), M.chrome, s * 0.24, 0.52, -0.1, { parent: g, rz: Math.PI / 2, ry: Math.PI / 2 });
    mesh(cylG(0.014, 0.014, 0.12), M.plastic, s * 0.24, 1.04, 0.28, { parent: g, rx: Math.PI / 2 });
  }
  box(0.46, 0.05, 0.44, M.chairB, 0, 0.5, -0.05, { parent: g, round: 0.015 }); box(0.46, 0.42, 0.04, M.chairB, 0, 0.78, 0.2, { parent: g, round: 0.015 });
  box(0.3, 0.02, 0.12, M.plastic, 0, 0.12, -0.42, { parent: g });
  addCol(x - 0.38, z - 0.5, x + 0.38, z + 0.35);
}
wheelchair(16.6, 1.12, Math.PI / 2 + 0.25);
{
  const x = 26.6, z = -1.12; const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.22, 0.22]) { mesh(cylG(0.012, 0.012, 1.1), M.chrome, sx, 0.62, sz, { parent: g }); mesh(cylG(0.04, 0.04, 0.03), M.plastic, sx, 0.04, sz, { parent: g, rz: Math.PI / 2 }); }
  for (const y of [0.25, 0.65]) box(0.82, 0.02, 0.46, M.chrome, 0, y, 0, { parent: g });
  box(0.7, 0.24, 0.38, M.sheet, 0, 0.39, 0, { parent: g, round: 0.05 }); box(0.7, 0.2, 0.38, M.blanket, 0, 0.78, 0, { parent: g, round: 0.05 });
  box(0.86, 0.5, 0.5, fab(0x3f6d8a), 0, 0.92, 0, { parent: g, round: 0.03 });
  addCol(x - 0.45, z - 0.27, x + 0.45, z + 0.27);
}
{ const x = 30.95, z = -1.3; box(1.2, 0.05, 0.42, M.desk, x, 0.45, z, { round: 0.015 }); for (const s of [-0.5, 0.5]) box(0.05, 0.43, 0.38, M.alu, x + s, 0.215, z); box(1.2, 0.26, 0.04, M.desk, x, 0.69, z - 0.19, { round: 0.015 }); addCol(x - 0.62, z - 0.24, x + 0.62, z + 0.22); }

/* ---------------- Ward 407: your room ---------------- */
const BED = { x: 16.25, z: -4.3 };
function bed(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  box(2.0, 0.09, 0.94, M.alu, 0, 0.42, 0, { parent: g });                                                         // the frame
  for (const sx of [-0.88, 0.88]) for (const sz of [-0.4, 0.4]) { mesh(cylG(0.02, 0.02, 0.32), M.chrome, sx, 0.25, sz, { parent: g }); mesh(cylG(0.05, 0.05, 0.035, 16), M.plastic, sx, 0.05, sz, { parent: g, rx: Math.PI / 2 }); }
  box(1.6, 0.06, 0.6, M.plastic, 0, 0.16, 0, { parent: g });
  box(1.96, 0.17, 0.9, M.sheet, 0, 0.555, 0, { parent: g, round: 0.06 });                                             // mattress in its sheet
  box(1.32, 0.05, 0.94, M.blanket, 0.3, 0.655, 0, { parent: g, round: 0.03 });                                         // the blanket, turned down
  box(0.18, 0.06, 0.95, M.sheet, -0.32, 0.665, 0, { parent: g, round: 0.03 });
  const pil = box(0.4, 0.11, 0.6, M.sheet, -0.72, 0.69, 0, { parent: g, round: 0.05 }); pil.rotation.z = 0.12;
  box(0.05, 0.62, 0.96, M.plasticW, -1.0, 0.82, 0, { parent: g, round: 0.02 }); box(0.06, 0.06, 0.96, M.desk, -1.0, 1.12, 0, { parent: g, round: 0.025 });   // head
  box(0.05, 0.4, 0.96, M.plasticW, 1.0, 0.68, 0, { parent: g, round: 0.02 }); box(0.06, 0.06, 0.96, M.desk, 1.0, 0.88, 0, { parent: g, round: 0.025 });     // foot
  for (const s of [-1, 1]) { box(0.8, 0.025, 0.025, M.chrome, -0.4, 0.82, s * 0.49, { parent: g }); box(0.8, 0.025, 0.025, M.chrome, -0.4, 0.68, s * 0.49, { parent: g }); for (const q of [-0.78, -0.02]) box(0.025, 0.17, 0.025, M.chrome, q, 0.75, s * 0.49, { parent: g }); }
  addCol(x - 1.04, z - 0.5, x + 1.04, z + 0.5); RAYABLE.push(pil);
}
bed(BED.x, BED.z);
// a key on the blanket, a paper tag on its ring: RECORDS
const KEY = new THREE.Group(); KEY.position.set(BED.x + 0.55, 0.683, BED.z + 0.18); KEY.rotation.y = 0.7; world.add(KEY);
{
  const brass = std({ color: 0xd2a94c, metalness: 1, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0035, 8, 24), brass); ring.rotation.x = Math.PI / 2; KEY.add(ring);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.004, 20), brass); bow.position.x = 0.03; KEY.add(bow);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.004, 0.007), brass); shaft.position.x = 0.065; KEY.add(shaft);
  for (const [dx, w] of [[0.07, 0.008], [0.082, 0.006]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, 0.009), brass); t.position.set(dx, 0, 0.007); KEY.add(t); }
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.002, 0.026), std({ map: textTex([['RECORDS', 64, '700']], { w: 256, h: 140, top: 34, bg: '#f4ead2' }), roughness: 0.9 })); tag.position.set(-0.04, 0.001, -0.01); tag.rotation.y = 0.4; KEY.add(tag);
  KEY.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
}
// the headwall: a console of outlets, the oxygen flowmeter, a reading light, the call button, and a monitor on an arm
{
  const x = 15 + T / 2;
  box(0.06, 0.24, 1.9, M.plasticW, x + 0.03, 1.5, BED.z, { round: 0.02 }); box(0.008, 0.04, 1.9, M.desk, x + 0.062, 1.5, BED.z);
  for (const [dz, c] of [[-0.6, 0x22aa55], [-0.45, 0xffffff], [-0.3, 0xe8e030], [0.35, 0xffffff], [0.5, 0x22aa55]]) mesh(cylG(0.022, 0.022, 0.012), std({ color: c, roughness: 0.4 }), x + 0.066, 1.52, BED.z + dz, { rz: Math.PI / 2, cast: false });
  mesh(cylG(0.025, 0.025, 0.11), phys({ color: 0xdfffee, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.5 }), x + 0.11, 1.48, BED.z - 0.6, { cast: false });
  box(0.05, 0.05, 0.3, M.plasticW, x + 0.04, 1.9, BED.z + 0.2, { round: 0.02 }); box(0.01, 0.02, 0.26, M.lamp, x + 0.065, 1.88, BED.z + 0.2, { cast: false });
  box(0.04, 0.09, 0.06, M.plasticW, x + 0.12, 0.85, BED.z - 0.52, { round: 0.01 }); mesh(cylG(0.012, 0.012, 0.01), M.red, x + 0.14, 0.87, BED.z - 0.52, { rz: Math.PI / 2, cast: false });
  box(0.08, 0.04, 0.04, M.alu, x + 0.04, 2.0, BED.z - 0.75); box(0.32, 0.03, 0.03, M.alu, x + 0.2, 2.0, BED.z - 0.75);
  const mon = new THREE.Group(); mon.position.set(x + 0.37, 1.95, BED.z - 0.75); mon.rotation.y = Math.PI / 2 - 0.5; world.add(mon);
  box(0.36, 0.26, 0.05, M.plastic, 0, 0, 0, { parent: mon, round: 0.012 });
  plane(0.32, 0.21, new THREE.MeshBasicMaterial({ map: canvasTex(320, 210, (g, w, h) => {
    g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h); g.lineWidth = 2;
    for (const [col, y0, amp, f] of [['#34ff7a', 50, 22, 0.09], ['#36d6ff', 110, 12, 0.05], ['#ffe14a', 160, 8, 0.03]]) { g.strokeStyle = col; g.beginPath(); for (let px = 6; px < 220; px++) { const s = (px * f) % 6.28; const v = px % 60 > 50 && col === '#34ff7a' ? -amp * 1.4 : Math.sin(s) * amp * 0.3; px === 6 ? g.moveTo(px, y0 + v) : g.lineTo(px, y0 + v); } g.stroke(); }
    g.font = 'bold 34px Consolas, monospace'; g.fillStyle = '#34ff7a'; g.fillText('72', 236, 62); g.fillStyle = '#36d6ff'; g.fillText('98', 236, 122); g.fillStyle = '#ffe14a'; g.font = 'bold 24px Consolas, monospace'; g.fillText('118/76', 228, 170);
  }), toneMapped: false }), 0, 0, 0.026, 0, 0, { parent: mon, dyn: true });
}
// the bedside cabinet, an overbed table, a visitor's chair, the IV stand, a wardrobe and a basin
box(0.46, 0.66, 0.46, M.plasticW, 15.4, 0.33, -5.62, { col: true, round: 0.02 }); box(0.48, 0.03, 0.48, M.desk, 15.4, 0.675, -5.62, { round: 0.01 });
mesh(cylG(0.035, 0.03, 0.1), M.white, 15.32, 0.74, -5.6); mesh(cylG(0.03, 0.04, 0.2), phys({ color: 0xcfe8ff, roughness: 0.05, transparent: true, opacity: 0.35 }), 15.5, 0.79, -5.7, { cast: false });
{ const x = 16.7, z = -3.55; box(0.8, 0.025, 0.4, M.desk, x, 0.92, z, { round: 0.01 }); mesh(cylG(0.018, 0.018, 0.88), M.chrome, x + 0.36, 0.47, z); box(0.06, 0.03, 0.55, M.alu, x + 0.36, 0.03, z + 0.05); box(0.32, 0.015, 0.24, M.plasticG, x - 0.1, 0.94, z, { round: 0.006 }); mesh(cylG(0.035, 0.03, 0.09), M.white, x + 0.12, 0.98, z - 0.05); addCol(x - 0.4, z - 0.2, x + 0.4, z + 0.2); }
{ const g = new THREE.Group(); g.position.set(18.9, 0, -5.55); g.rotation.y = -0.5; world.add(g); box(0.56, 0.12, 0.54, M.chair, 0, 0.44, 0, { parent: g, round: 0.04 }); box(0.56, 0.5, 0.12, M.chair, 0, 0.74, -0.24, { parent: g, round: 0.04 }); for (const s of [-1, 1]) { box(0.06, 0.24, 0.5, M.desk, s * 0.3, 0.6, 0, { parent: g, round: 0.02 }); box(0.03, 0.4, 0.03, M.alu, s * 0.27, 0.2, 0.2, { parent: g }); box(0.03, 0.4, 0.03, M.alu, s * 0.27, 0.2, -0.2, { parent: g }); } addCol(18.6, -5.85, 19.2, -5.25); }
{ const x = 15.62, z = -3.4; mesh(cylG(0.012, 0.012, 2.0), M.chrome, x, 1.02, z); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; mesh(cylG(0.01, 0.01, 0.3), M.chrome, x + Math.cos(a) * 0.14, 0.07, z + Math.sin(a) * 0.14, { rz: Math.PI / 2, ry: -a }); }
  mesh(cylG(0.006, 0.006, 0.3), M.chrome, x, 2.0, z, { rz: Math.PI / 2 }); box(0.13, 0.2, 0.04, phys({ color: 0xeef6ff, roughness: 0.1, transparent: true, opacity: 0.55 }), x + 0.12, 1.86, z, { round: 0.015, cast: false });
  mesh(cylG(0.003, 0.003, 1.1), phys({ color: 0xffffff, transparent: true, opacity: 0.6, roughness: 0.1 }), x + 0.12, 1.2, z, { cast: false }); addCol(x - 0.16, z - 0.16, x + 0.16, z + 0.16); }
box(0.6, 2.0, 0.55, M.plasticW, 19.6, 1.0, -5.9, { col: true, round: 0.01 }); box(0.005, 1.9, 0.5, M.frame, 19.297, 1.0, -5.9, { cast: false });
{ const x = 19.72, z = -2.6; box(0.5, 0.16, 0.42, M.counter, x, 0.82, z, { col: true, round: 0.03 }); mesh(cylG(0.012, 0.012, 0.2), M.chrome, x + 0.1, 1.0, z, { rz: Math.PI / 2 }); box(0.04, 0.6, 0.5, phys({ color: 0x9fb2bf, roughness: 0.02, metalness: 1 }), 19.9, 1.5, z, { cast: false }); box(0.12, 0.26, 0.28, M.plasticW, 19.86, 1.42, z - 0.5, { round: 0.02 }); }
// the privacy curtain on its ceiling track, mostly drawn back toward the window
{
  box(0.03, 0.02, 4.2, M.alu, 17.55, H - 0.02, -4.3, { cast: false });
  const g = new THREE.PlaneGeometry(1.1, 2.1, 64, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i); p.setZ(i, Math.sin(u * 34) * 0.085 + Math.sin(u * 13) * 0.03); }
  g.computeVertexNormals(); worldUV(g, 0, 0, 0);
  const c = mesh(g, M.curtain, 17.55, H - 1.1, -5.95, { ry: Math.PI / 2 }); c.castShadow = true;
}
const CHART = box(0.3, 0.4, 0.02, M.plasticW, BED.x + 1.06, 0.75, BED.z, { cast: false, dyn: true }); CHART.rotation.y = Math.PI / 2;
sign([['WARD 407', 44, '700'], ['WELLER, Arthur', 40, '600'], ['Admitted 03/14/2023', 34, '500'], ['Diet: soft', 30, '500'], ['Fall risk: low', 30, '500']], 0.28, 0.36, BED.x + 1.075, 0.75, BED.z, Math.PI / 2, { w: 384, h: 512, top: 40, bg: '#fbfbf6' },
  [['SUBJECT 413', 44], ['CONNECTED', 38], ['11/02/2041', 52], ['FEED: IV', 30], ['ANCHOR: holding', 30]], { w: 384, h: 512, top: 50 });

/* ---------------- Records ---------------- */
// grey steel cabinets of drawers, and a fourth, apart, marked 413, that will not open; archive shelving on the west wall
const DRAWERS = {};
// the top drawer of each cabinet is a real one (user, 2026-12-08: things happened too fast): a front with its handle and label holder, and
// behind it a steel tray of hanging folders, hidden in the cabinet until it slides out; a dark slot shows behind it while it is open
const FOLD_M = [0xd9c38f, 0x7d9a6a, 0x8aa1b4, 0xd4b77c].map((c) => std({ color: c, roughness: 0.85 }));
const SLOT_M = std({ color: 0x0b0c0d, roughness: 1 });
function drawer(x, y, zf, mine) {
  plane(0.54, 0.26, SLOT_M, x, y, zf - 0.0125, 0, 0, { uv: false });
  const g = new THREE.Group(); g.position.set(x, y, zf); world.add(g);
  const o = (r) => ({ parent: g, cast: false, dyn: true, round: r || 0 });
  box(0.56, 0.28, 0.035, M.cabinet, 0, 0, 0, o(0.006));
  box(0.16, 0.022, 0.03, M.steel, 0, 0.07, 0.03, o(0.008));
  box(0.09, 0.05, 0.004, M.steel, 0, 0.12, 0.019, o());
  box(0.5, 0.008, 0.5, M.cabinet, 0, -0.118, -0.27, o());
  for (const s of [-1, 1]) { box(0.008, 0.2, 0.5, M.cabinet, s * 0.246, -0.022, -0.27, o()); box(0.006, 0.01, 0.5, M.steel, s * 0.235, 0.083, -0.27, o()); }
  box(0.5, 0.2, 0.008, M.cabinet, 0, -0.022, -0.516, o());
  const r = mulberry32(Math.round(x * 100)); let mineF = null;
  for (let i = 0; i < 8; i++) {
    const zz = -0.05 - i * 0.056;
    if (mine && i === 2) { mineF = fileModel(); mineF.rotation.x = Math.PI / 2; mineF.position.set(0.02, -0.03, zz); g.add(mineF); continue; }
    box(0.46, 0.19, 0.004, FOLD_M[(r() * 4) | 0], 0, -0.02, zz, o());
    box(0.07, 0.024, 0.0045, M.white, -0.17 + ((i * 0.13) % 0.34), 0.084, zz, o());
  }
  return { g, z0: zf, mine: mineF };
}
function cabinet(x, z, label, id, o = {}) {
  box(0.62, 1.32, 0.66, M.cabinet, x, 0.66, z, { col: true, round: 0.01 });
  for (let k = 0; k < 3; k++) {
    box(0.56, 0.28, 0.035, M.cabinet, x, 0.2 + k * 0.32, z + 0.345, { cast: false, round: 0.006 });
    box(0.16, 0.022, 0.03, M.steel, x, 0.27 + k * 0.32, z + 0.375, { cast: false, round: 0.008 });
    box(0.09, 0.05, 0.004, M.steel, x, 0.32 + k * 0.32, z + 0.364, { cast: false });
  }
  const D = DRAWERS[id] = drawer(x, 1.16, z + 0.345, id === 'b');
  D.g.attach(sign([[label, 58, '700']], 0.2, 0.08, x, 1.25, z + 0.366, 0, { w: 320, h: 128, top: 30, bg: '#f7f3e6' }, o.grey, { w: 320, h: 128, top: 30 }));   // (the label rides on the drawer)
}
cabinet(30.8, -6.0, '401 - 404', 'a'); cabinet(31.5, -6.0, '405 - 408', 'b'); cabinet(32.2, -6.0, '409 - 412', 'c');
cabinet(34.3, -6.0, '413', 'd', { grey: [['413', 58]] });
{
  const x = 30.3; for (const y of [0.1, 0.55, 1.0, 1.45, 1.9]) box(0.4, 0.025, 2.6, M.cabinet, x, y, -3.9);
  for (const z of [-5.18, -2.62]) for (const dx of [-0.19, 0.19]) box(0.03, 2.0, 0.03, M.cabinet, x + dx, 1.0, z);
  const r = mulberry32(31); for (const y of [0.11, 0.56, 1.01, 1.46]) for (let z = -5.05; z < -2.75; z += 0.34) if (r() < 0.85) box(0.36, 0.26, 0.3, std({ color: [0xcdb48a, 0xd8c39a, 0xc2a77c][(r() * 3) | 0], roughness: 0.85 }), x, y + 0.14, z, { round: 0.005 });
  addCol(x - 0.22, -5.2, x + 0.22, -2.6);
}
box(1.2, 0.04, 0.6, M.desk, 32.6, 0.74, -2.6, { col: true, round: 0.01 }); for (const s of [-0.55, 0.55]) box(0.04, 0.72, 0.56, M.cabinet, 32.6 + s, 0.36, -2.6);
box(0.42, 0.36, 0.38, std({ color: 0xcdc6b0, roughness: 0.6 }), 32.6, 0.96, -2.7, { round: 0.03 }); box(0.32, 0.25, 0.01, M.screen, 32.6, 0.98, -2.506, { cast: false });

/* ---------------- Dr. Lin's office ---------------- */
box(1.5, 0.045, 0.75, M.desk, 37.6, 0.75, -4.6, { col: true, round: 0.012 });
box(0.04, 0.72, 0.7, M.desk, 36.9, 0.36, -4.6); box(0.04, 0.72, 0.7, M.desk, 38.3, 0.36, -4.6); box(1.36, 0.5, 0.02, M.desk, 37.6, 0.45, -4.93);
box(0.5, 0.3, 0.02, M.plastic, 37.9, 1.0, -4.82, { round: 0.006 }); box(0.47, 0.27, 0.004, M.screen, 37.9, 1.0, -4.808, { cast: false });
box(0.05, 0.12, 0.05, M.alu, 37.9, 0.83, -4.85); box(0.2, 0.012, 0.14, M.alu, 37.9, 0.778, -4.85);
box(0.42, 0.015, 0.14, M.plasticW, 37.75, 0.78, -4.45, { round: 0.005 }); box(0.06, 0.02, 0.1, M.plasticW, 38.1, 0.78, -4.42, { round: 0.01 });
mesh(cylG(0.04, 0.035, 0.1), phys({ color: 0x2d5f73, roughness: 0.25, clearcoat: 0.5 }), 37.0, 0.82, -4.75);
for (let k = 0; k < 5; k++) box(0.21, 0.004, 0.3, M.white, 36.95 + rnd() * 0.02, 0.775 + k * 0.004, -4.42 + rnd() * 0.02, { cast: false });
box(0.5, 0.42, 0.5, M.chair, 37.6, 0.44, -3.6, { col: true, round: 0.05 }); box(0.5, 0.45, 0.1, M.chair, 37.6, 0.75, -3.38, { round: 0.04 }); for (const sx of [-0.22, 0.22]) for (const sz of [-0.22, 0.22]) box(0.025, 0.24, 0.025, M.alu, 37.6 + sx, 0.12, -3.6 + sz);
{ const x = 35.32, z = -5.8; box(0.36, 1.95, 0.9, M.desk, x, 0.975, z, { col: true }); for (let k = 0; k < 5; k++) box(0.34, 0.02, 0.86, M.desk, x + 0.01, 0.06 + k * 0.45, z);
  for (let k = 0; k < 4; k++) { let zz = z - 0.4; while (zz < z + 0.38) { const w = 0.03 + rnd() * 0.03, h = 0.26 + rnd() * 0.1; const b = box(0.22, h, w, M.book[(rnd() * 7) | 0], x + 0.04, 0.08 + k * 0.45 + h / 2, zz + w / 2, { cast: false }); if (rnd() < 0.08) b.rotation.x = 0.2; zz += w + 0.004; } } }
for (const [z, s] of [[-3.0, 11], [-3.7, 12]]) { box(0.03, 0.34, 0.27, M.desk, 35.1, 1.75, z, { uv: false }); plane(0.24, 0.31, std({ map: textTex([['CERTIFICATE', 36, '700'], ['of Medical Practice', 22, '500'], ['', 30], ['M. LIN', 30, '700'], ['KERNEL HEALTH SYSTEMS', 18, '500']], { w: 256, h: 330, top: 40, bg: '#fbf8ef', border: '#c9a96a' }), roughness: 0.6 }), 35.117, 1.75, z, 0, Math.PI / 2, { dyn: true }); }
const DESKFILE = box(0.24, 0.015, 0.32, std({ color: 0xe9d9a8, roughness: 0.8 }), 37.3, 0.785, -4.5, { cast: false, dyn: true });
DESKFILE.visible = false;
// the breaches (js/save.js SCF_BREACH) leave marks here, never explained: the pool's breach puts a fish tank in her office whose water never compiled
const BREACH = (id) => { try { if (window.SCF_BREACH) return SCF_BREACH.has(id); return !!SAVE.get({ pool: 'breachPool', cinema: 'breachCinema', sat: 'breachSat' }[id]); } catch (e) { return false; } };
if (BREACH('pool')) {
  box(0.46, 0.74, 0.92, M.desk, 39.5, 0.37, -4.85, { col: true });
  box(0.42, 0.44, 0.86, std({ color: 0xdfe8ea, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }), 39.5, 0.96, -4.85, { cast: false, dyn: true, uv: false });
  box(0.39, 0.34, 0.83, GREY, 39.5, 0.91, -4.85, { cast: false, dyn: true });
  box(0.44, 0.03, 0.88, M.plastic, 39.5, 1.195, -4.85, { cast: false });
}
// pot plants: an urn of long leaves
function plant(x, z, sc = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(sc); world.add(g);
  mesh(cylG(0.17, 0.13, 0.38, 24), M.pot, 0, 0.19, 0, { parent: g }); mesh(cylG(0.16, 0.16, 0.02, 24), M.soil, 0, 0.37, 0, { parent: g });
  const r = mulberry32(Math.round(x * 100 + z * 7)), leaf = new THREE.PlaneGeometry(0.09, 0.55, 1, 6); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.55 + 0.5; p.setX(i, p.getX(i) * Math.sin(v * Math.PI) * 1.3); p.setZ(i, -v * v * 0.18); } leaf.translate(0, 0.275, 0); leaf.computeVertexNormals(); }
  for (let k = 0; k < 22; k++) { const l = mesh(leaf, k % 3 ? M.plant : M.plant2, 0, 0.37, 0, { parent: g }); l.rotation.set(0.15 + r() * 0.75, r() * Math.PI * 2, 0, 'YXZ'); l.scale.setScalar(0.7 + r() * 0.6); }
  addCol(x - 0.2 * sc, z - 0.2 * sc, x + 0.2 * sc, z + 0.2 * sc);
}
plant(39.4, -6.1, 1.1);
// venetian blinds, half down, slats tilted: the sun comes through them in stripes
function blinds(x0, x1, yTop, yBot, z, tilt) {
  const w = x1 - x0, xm = (x0 + x1) / 2, s = -Math.sign(z); box(w, 0.05, 0.06, M.plasticW, xm, yTop, z + s * 0.08, { round: 0.01 });
  for (let y = yTop - 0.05; y > yBot; y -= 0.045) { const sl = box(w - 0.02, 0.003, 0.05, M.plasticW, xm, y, z + s * 0.08, { uv: false }); sl.rotation.x = tilt; }
  box(w - 0.02, 0.02, 0.05, M.plasticW, xm, yBot, z + s * 0.08);
}
blinds(35.85, 39.15, 2.47, 1.95, -RZ, 0.55); blinds(15.95, 18.85, 2.42, 2.05, -RZ, 0.4);
const BEAM = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 1.1), new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
BEAM.position.set(37.5, 1.2, -5.4); BEAM.rotation.x = -0.55; world.add(BEAM); BEAM.userData.keep = true; BEAM.userData.noAO = true; BEAM.userData.dyn = true;

/* ---------------- the nurses' station ---------------- */
{
  box(4.0, 1.0, 0.08, M.desk, 32.5, 0.5, 2.12, { col: true }); box(4.0, 0.12, 0.5, M.skirt, 32.5, 0.06, 2.4);
  box(4.12, 0.04, 0.34, M.counter, 32.5, 1.1, 2.12, { round: 0.012 });                         // the high ledge
  box(4.0, 0.035, 0.66, M.counter, 32.5, 0.76, 2.5, { round: 0.01 });                           // the desk behind it
  for (const x of [30.55, 34.45]) box(0.05, 0.74, 0.62, M.desk, x, 0.37, 2.5);
  addCol(30.45, 1.95, 34.55, 2.85);
  for (const [x, ry] of [[31.6, 0.15], [33.3, -0.1]]) { const g = new THREE.Group(); g.position.set(x, 0.78, 2.62); g.rotation.y = Math.PI + ry; world.add(g); box(0.52, 0.32, 0.03, M.plastic, 0, 0.27, 0, { parent: g, round: 0.008 }); box(0.05, 0.12, 0.05, M.alu, 0, 0.06, 0.04, { parent: g }); box(0.2, 0.012, 0.15, M.alu, 0, 0.006, 0.04, { parent: g }); }
  box(0.45, 0.015, 0.15, M.plasticW, 31.6, 0.785, 2.32, { round: 0.005 }); box(0.45, 0.015, 0.15, M.plasticW, 33.3, 0.785, 2.32, { round: 0.005 });
  box(0.2, 0.06, 0.18, M.plastic, 34.0, 0.81, 2.4, { round: 0.02 });                              // a phone
  for (let k = 0; k < 4; k++) box(0.05, 0.3, 0.24, M.book[k + 1], 30.8 + k * 0.06, 0.93, 2.68);   // binders
  mesh(cylG(0.04, 0.035, 0.1), M.white, 32.4, 0.83, 2.45);                                       // the coffee, still warm
  box(0.5, 0.45, 0.5, M.chair, 32.8, 0.48, 3.35, { round: 0.06 }); mesh(cylG(0.03, 0.03, 0.4), M.alu, 32.8, 0.25, 3.35); box(0.5, 0.05, 0.05, M.alu, 32.8, 0.03, 3.35); box(0.05, 0.05, 0.5, M.alu, 32.8, 0.03, 3.35); addCol(32.55, 3.1, 33.05, 3.6);   // the chair is solid (2026-12-15 clipping pass: you walked through it)
  box(1.3, 0.9, 0.5, M.plasticW, 30.9, 0.45, 6.25, { col: true, round: 0.01 }); box(1.34, 0.035, 0.54, M.counter, 30.9, 0.915, 6.25, { round: 0.01 });
  box(0.6, 0.9, 0.45, M.cabinet, 34.4, 0.45, 6.2, { col: true, round: 0.02 });   // a medication cart
}
const NUR_SCR = plane(0.48, 0.28, new THREE.MeshBasicMaterial({ map: textTex([['KERNEL HEALTH', 34, '700', '#bfe2ff'], ['', 20], ['Please log in', 30, '500', '#e6f2ff'], ['', 10], ['__________', 26, '400', '#7fa7c4']], { w: 512, h: 300, top: 50, bg: '#10324a' }), toneMapped: false }), 31.6, 1.05, 2.6, 0, Math.PI + 0.15, { dyn: true });
NUR_SCR.position.set(31.6 - Math.sin(0.15) * 0.0, 1.05, 2.6 - 0.016);
const STICKY = box(0.07, 0.07, 0.004, std({ color: 0xf2e46b, roughness: 0.9 }), 31.82, 1.13, 2.585, { cast: false, dyn: true });
const BOARD = sign(['PATIENTS  ·  4F', ...['401  ADAMS, R.', '402  BRENNAN, J.', '403  CHO, H.', '404  DIAZ, M.', '405  EVANS, P.', '406  FOSTER, L.', '407  WELLER, A.', '408  GARCIA, S.', '409  HUANG, Y.', '410  IVES, K.', '411  JONES, D.', '412  KOWALSKI, E.'].map((s) => [s, 26, '500'])],
  1.3, 1.1, 33.5, 1.55, RZ - T / 2 - 0.01, Math.PI, { w: 512, h: 512, top: 16, align: 'left', pad: 40, size: 32, border: '#24414f' },
  ['PATIENTS', ...Array.from({ length: 12 }, (_, i) => [(401 + i) + '  WELLER, A.', 26])], { w: 512, h: 512, top: 16, align: 'left', pad: 40, size: 32 });
box(1.36, 1.16, 0.012, M.alu, 33.5, 1.55, RZ - T / 2, { cast: false });   // (its frame stays behind the board's face)

/* ---------------- the day room ---------------- */
function armchair(x, z, ry, mat) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  box(0.66, 0.16, 0.6, mat, 0, 0.4, 0.02, { parent: g, round: 0.06 }); box(0.66, 0.55, 0.16, mat, 0, 0.7, 0.28, { parent: g, round: 0.07 });
  for (const s of [-1, 1]) { box(0.12, 0.25, 0.62, mat, s * 0.36, 0.55, 0.02, { parent: g, round: 0.05 }); box(0.12, 0.03, 0.6, M.desk, s * 0.36, 0.69, 0.02, { parent: g, round: 0.012 }); for (const sz of [-0.25, 0.25]) box(0.035, 0.32, 0.035, M.desk, s * 0.36, 0.16, sz, { parent: g }); }
  addCol(x - 0.38, z - 0.36, x + 0.38, z + 0.36);
}
armchair(36.3, 5.3, 0.3, M.chair); armchair(37.5, 5.75, 0, M.chairB); armchair(38.7, 5.2, -0.4, M.chair); armchair(36.5, 3.4, 2.6, M.chairB);
box(0.9, 0.04, 0.6, M.desk, 37.6, 0.42, 4.25, { col: true, round: 0.015 }); for (const sx of [-0.4, 0.4]) for (const sz of [-0.26, 0.26]) box(0.035, 0.4, 0.035, M.desk, 37.6 + sx, 0.2, 4.25 + sz);
for (let k = 0; k < 3; k++) { const b = box(0.21, 0.008, 0.28, M.book[k + 2], 37.5 + k * 0.05, 0.445 + k * 0.009, 4.2 + k * 0.03, { cast: false }); b.rotation.y = k * 0.3; }
box(0.06, 0.62, 1.05, M.plastic, 39.88, 1.6, 4.0, { round: 0.01 }); box(0.005, 0.56, 0.99, M.screen, 39.85, 1.6, 4.0, { cast: false });   // the television, off
plant(39.35, 2.2, 1.0); plant(35.5, 6.1, 0.9);

/* ---------------- Dr. Lin ---------------- */
// Dr. Lin: a medical robot in the shape of a person. White shell, dark joints, a ball for a head with one camera eye.
const LIN = (() => {
  const shell = phys({ color: 0xf2f4f6, roughness: 0.3, metalness: 0.0, clearcoat: 0.8, clearcoatRoughness: 0.12 }), joint = std({ color: 0x2b2f36, roughness: 0.4, metalness: 0.7 });
  const accent = std({ color: 0x0b2a2a, emissive: 0x3fd8c8, emissiveIntensity: 1.4, roughness: 0.4 }), glass = std({ color: 0x050607, roughness: 0.05, metalness: 0.9 });
  const ring = std({ color: 0x081a1a, emissive: 0x52f0e0, emissiveIntensity: 2.2, roughness: 0.3 });
  const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 14), sph = (r) => new THREE.SphereGeometry(r, 20, 14), cyl = (r0, r1, h) => new THREE.CylinderGeometry(r0, r1, h, 18);
  const g = new THREE.Group(); g.position.set(37.6, 0, -5.45); world.add(g);
  const body = new THREE.Group(); g.add(body);
  // legs
  for (const s of [-1, 1]) {
    mesh(cap(0.065, 0.3), shell, s * 0.1, 0.72, 0, body); mesh(sph(0.055), joint, s * 0.1, 0.5, 0.005, body);
    mesh(cap(0.05, 0.3), shell, s * 0.1, 0.27, 0, body);
    const foot = mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), joint, s * 0.1, 0.03, 0.04, body); foot.geometry.translate(0, 0, 0);
  }
  mesh(cyl(0.15, 0.13, 0.12), joint, 0, 0.93, 0, body);                                    // hips
  mesh(cyl(0.1, 0.12, 0.16), joint, 0, 1.06, 0, body);                                    // waist
  const chest = mesh(sph(0.2), shell, 0, 1.3, 0, body); chest.scale.set(1.05, 1.15, 0.72);
  mesh(new THREE.BoxGeometry(0.02, 0.26, 0.01), accent, 0, 1.3, 0.146, body);              // the lit line down the chest
  mesh(new THREE.BoxGeometry(0.07, 0.07, 0.01), accent, -0.09, 1.42, 0.13, body).rotation.y = -0.35;
  mesh(cyl(0.035, 0.045, 0.1), joint, 0, 1.55, 0, body);                                   // neck
  // head: a ball, with one camera eye that follows you
  const head = new THREE.Group(); head.position.set(0, 1.6, 0); body.add(head);
  mesh(sph(0.13), shell, 0, 0.11, 0, head);
  mesh(new THREE.TorusGeometry(0.131, 0.006, 6, 40), joint, 0, 0.11, 0, head).rotation.x = Math.PI / 2;
  const eye = mesh(cyl(0.052, 0.058, 0.07), joint, 0, 0.12, 0.11, head); eye.rotation.x = Math.PI / 2;
  const lens = mesh(cyl(0.038, 0.038, 0.01), glass, 0, 0.12, 0.148, head); lens.rotation.x = Math.PI / 2;
  const glow = mesh(new THREE.TorusGeometry(0.042, 0.005, 6, 32), ring, 0, 0.12, 0.149, head);
  const rec = mesh(sph(0.008), std({ color: 0x300000, emissive: 0xff2a2a, emissiveIntensity: 2 }), 0.07, 0.17, 0.1, head);
  // arms (pivots at the shoulders: T-pose is z = +-90 degrees)
  const arm = (s) => {
    const p = new THREE.Group(); p.position.set(s * 0.25, 1.46, 0); body.add(p);
    mesh(sph(0.06), joint, 0, 0, 0, p); mesh(cap(0.048, 0.22), shell, 0, -0.17, 0, p); mesh(sph(0.042), joint, 0, -0.33, 0, p);
    mesh(cap(0.04, 0.2), shell, 0, -0.48, 0, p); mesh(new THREE.BoxGeometry(0.06, 0.1, 0.035), joint, 0, -0.64, 0, p);
    return p;
  };
  const aL = arm(-1), aR = arm(1); aR.rotation.x = -0.5; aR.rotation.z = 0.12; aL.rotation.z = -0.06;
  const clip = box(0.22, 0.3, 0.02, M.white, 0, -0.66, 0.08, { parent: aR }); clip.rotation.x = 0.6;
  addCol(37.3, -5.75, 37.9, -5.15);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 0.9, 0); g.add(hit);
  return { g, body, head, aL, aR, hit, ring, rec, frozen: false, t: 0 };
})();

/* ---------------- behind 413: walking on air ---------------- */
// No room at all (user's design, 2026-12-07/08): door 413 opens on the bare simulation, the grey grid of the sky all round you and under
// you, and nothing to walk on that you can see. Out there, far off, one thing: a white light falling on an old terminal. The path to it is
// there (invisible walls keep you on it) but it is not drawn. None of it goes grey; it is only there once the hospital has (DEEP.visible).
const TX = 80, PR = 5, WZ = 1.2;   // the terminal's spot and the round space round it; the path's half width
const WX1 = TX - Math.sqrt(PR * PR - WZ * WZ);   // where the path meets the round space
const DEEP = new THREE.Group(); world.add(DEEP);
const deepGlow = [], DEEP_L = [];
{
  const flat = (geo) => { geo.rotateX(-Math.PI / 2); return geo; };
  for (const s of [-1, 1]) addCol(CX1, s * WZ, WX1 + 0.2, s * (WZ + 0.15));   // the path's sides
  const gap = Math.asin(WZ / PR), t0 = 1.5 * Math.PI + gap, tl = 2 * Math.PI - 2 * gap;
  for (let k = 0; k < 64; k++) { const a = t0 + tl * k / 63, x = TX + (PR + 0.08) * Math.sin(a), z = (PR + 0.08) * Math.cos(a); addCol(x - 0.25, z - 0.25, x + 0.25, z + 0.25); }
  // the light from above: a soft cone, and where it lands, a pool of white on nothing
  const pool = canvasTex(256, 256, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,0.55)'); r.addColorStop(0.45, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const pl = new THREE.Mesh(flat(new THREE.PlaneGeometry(4.6, 4.6)), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pl.position.set(TX, 0.004, 0); pl.renderOrder = 4; DEEP.add(pl);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 2.0, 9, 64, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vY; varying vec3 vN, vV; void main(){ vY = position.y / 9.0 + 0.5; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vY; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.0) * (1.0 - vY) * smoothstep(0.0, 0.08, vY) * 0.16; gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * a, a); }`,
  }));
  cone.position.set(TX, 4.5, 0); cone.renderOrder = 5; DEEP.add(cone);
}
// the computer out there: an old beige terminal on a steel desk, in a white light from straight above
const tx = (x) => TX + (x - 70.6);   // (laid out first at x 70.6; kept relative to the desk)
box(1.6, 0.06, 0.8, M.realSteel, tx(70.6), 0.78, 0, { col: true, keep: true, parent: DEEP });
box(0.06, 0.75, 0.75, M.realSteel, tx(69.85), 0.375, 0, { keep: true, parent: DEEP }); box(0.06, 0.75, 0.75, M.realSteel, tx(71.35), 0.375, 0, { keep: true, parent: DEEP });
const CRT_MAT = std({ color: 0xcfc6ad, roughness: 0.6 });
box(0.5, 0.42, 0.48, CRT_MAT, tx(70.9), 1.03, 0, { keep: true, parent: DEEP }); box(0.62, 0.05, 0.25, CRT_MAT, tx(70.6), 0.83, 0, { keep: true, parent: DEEP });
const termCanvas = document.createElement('canvas'); termCanvas.width = 512; termCanvas.height = 384; const termG = termCanvas.getContext('2d');
const termTex = new THREE.CanvasTexture(termCanvas); termTex.colorSpace = THREE.SRGBColorSpace;
function drawTerm(lines, pct) {
  const g = termG; g.fillStyle = '#031006'; g.fillRect(0, 0, 512, 384); g.font = "bold 22px Consolas, 'Courier New', monospace"; g.fillStyle = '#5cff8a'; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 24, 22 + i * 30));
  if (pct != null) { g.strokeStyle = '#5cff8a'; g.lineWidth = 3; g.strokeRect(24, 322, 464, 28); g.fillRect(28, 326, 456 * pct, 20); }
  for (let y = 0; y < 384; y += 3) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y, 512, 1); }
  termTex.needsUpdate = true;
}
drawTerm(['KERNEL // WARD 413', 'MAINTENANCE TERMINAL', '', 'SUBJECT 413 ......... CONNECTED', 'ANCHOR .............. HOLDING', '', '> uplink ready', '> _']);
const TERM = plane(0.42, 0.32, new THREE.MeshBasicMaterial({ map: termTex, toneMapped: false }), tx(70.64), 1.05, 0, 0, -Math.PI / 2, { keep: true, parent: DEEP });
box(0.5, 0.45, 0.5, M.realSteel, tx(69.9), 0.225, 0.0, { keep: true, parent: DEEP });
{ const s = new THREE.SpotLight(0xf2f8ff, 520, 14, 0.42, 0.7, 2); s.position.set(TX - 0.6, 7, 0); s.target.position.set(TX, 0.8, 0); DEEP.add(s, s.target); DEEP_L.push(s);
  const f = new THREE.PointLight(0xdfeeff, 5, 6, 2); f.position.set(TX - 1.6, 1.6, 0.4); DEEP.add(f); DEEP_L.push(f); }
// the uplink: a hair of light from the terminal straight up into the sky's pole, brighter while you upload
const UPBEAM = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 700, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
UPBEAM.position.set(tx(70.9), 351.2, 0); DEEP.add(UPBEAM); UPBEAM.visible = false;   // (only once you upload)
DEEP.traverse((o) => { o.userData.keep = true; if (o.isMesh && o.material && o.material.transparent) o.userData.noAO = true; });
DEEP.visible = false;

/* ---------------- outside ---------------- */
// A perfect summer morning, four floors down, in the Frutiger Aero look: glass towers, green hills, a lake, bubbles. Only the hospital was
// ever really built: when it fails, all of it goes with the sky.
const SKY_U = { uGrey: { value: 0 }, uSun: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.3, 0.62, -1).normalize() }, uTime: GREY_U.uTime };
const SKY = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({
  uniforms: SKY_U, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform float uGrey, uSun, uTime; uniform vec3 uSunDir; varying vec3 vD;
    float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    float fb(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++){ s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
    void main(){ vec3 d = normalize(vD); float h = d.y;
      vec3 sky = mix(vec3(0.6, 0.86, 1.0), vec3(0.02, 0.33, 0.88), pow(clamp(h, 0.0, 1.0), 0.6));
      sky = mix(vec3(0.8, 0.94, 1.0), sky, smoothstep(-0.02, 0.16, h));
      float s = max(dot(d, uSunDir), 0.0);
      if (h > 0.0) { vec2 cp = d.xz / (h + 0.2) * 0.85 + vec2(uTime * 0.003, 0.0); float n = fb(cp), n2 = fb(cp + uSunDir.xz * 0.07);
        float c = smoothstep(0.5, 0.66, n) * smoothstep(0.02, 0.22, h);
        vec3 cc = mix(vec3(1.0), vec3(0.66, 0.8, 0.97), clamp((n2 - n) * 5.0 + 0.25, 0.0, 1.0) * 0.75) + vec3(1.0, 0.97, 0.9) * pow(s, 6.0) * 0.35;
        sky = mix(sky, cc, c); }
      sky += vec3(1.0, 0.97, 0.88) * (pow(s, 900.0) * 30.0 + pow(s, 28.0) * (0.4 + uSun * 1.6) + pow(s, 4.0) * 0.1 + uSun * 0.5);
      float ang = acos(clamp(s, 0.0, 1.0)); sky += vec3(0.55, 0.85, 1.0) * (smoothstep(0.01, 0.0, abs(ang - 0.1)) * 0.22 + smoothstep(0.02, 0.0, abs(ang - 0.21)) * 0.1);
      vec2 q = vec2(atan(d.z, d.x) * 9.549, d.y * 30.0); vec2 gg = abs(fract(q - 0.5) - 0.5) / fwidth(q); float ln = 1.0 - min(min(gg.x, gg.y), 1.0);
      vec3 vo = vec3(0.035) + ln * 0.06;
      gl_FragColor = vec4(mix(sky, vo, uGrey), 1.0); }`,
}));
SKY.frustumCulled = false; SKY.renderOrder = -1; scene.add(SKY); SKY.userData.keep = true; SKY.userData.noAO = true;
const CITY = new THREE.Group(); scene.add(CITY);
// Frutiger Aero (the user's choice, 2026-12-07): the view is a mid-2000s desktop wallpaper. Glossy glass towers, rolling bright green hills,
// a blue lake, white wind turbines, round trees, soap bubbles drifting up past the windows. Too perfect, on purpose.
const AERO = { mats: [], bubbles: [], rotors: [], water: null, t: 0 };
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const GY = -13.2;   // the ground, four floors down
const LAKE = { x: 30, z: -175, rx: 160, rz: 78 };
const lakeE = (x, z) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2;
function groundH(x, z) {
  const d = Math.hypot(x - 20, z);
  let h = 0.5 * Math.sin(x * 0.05) * Math.sin(z * 0.043);   // the park round the hospital: nearly flat
  const hills = 8 + 7 * Math.sin(x * 0.0105 + 0.7) + 6 * Math.sin(z * 0.0128 + 1.9) + 10 * Math.sin(x * 0.0043 + z * 0.0057) + 2.5 * Math.sin(x * 0.027 - z * 0.019);
  h += Math.max(0, hills) * sstep(80, 300, d);
  const e = lakeE(x, z), k = sstep(0.8, 1.3, e); if (e < 1.3) h = h * k - 3.5 * (1 - k);
  return h;
}
const uvScale = (g, sx, sy) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); uv.needsUpdate = true; return g; };
{
  // rolling hills, bright and clean, lighter on the tops; a pale shore round the lake
  const g = new THREE.PlaneGeometry(2600, 2600, 260, 260); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cA = new THREE.Color(0x13852c), cB = new THREE.Color(0x63c93a), cS = new THREE.Color(0xe9f5d6), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 20, z = p.getZ(i), h = groundH(x, z); p.setXYZ(i, x, GY + h, z);
    c.copy(cA).lerp(cB, clamp(0.4 + h / 38 + 0.14 * Math.sin(x * 0.031 + z * 0.023) + 0.08 * Math.sin(x * 0.11 - z * 0.09), 0, 1));
    const e = lakeE(x, z); if (e < 1.2) c.lerp(cS, sstep(1.2, 1.0, e) * 0.7);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = std({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.55 }); AERO.mats.push(m); CITY.add(new THREE.Mesh(g, m));
  // the lake: deep clean blue, glassy, slow ripples
  const N = 256, n1 = fbm(N, 8, 8, 3, 131); const wn = normalTex(n1, N, 2.2, 24); AERO.water = wn;
  const wg = new THREE.CircleGeometry(1, 128); wg.scale(LAKE.rx * 1.2, LAKE.rz * 1.2, 1); wg.rotateX(-Math.PI / 2); wg.translate(LAKE.x, GY - 0.5, LAKE.z); worldUV(wg, 0, 0, 0);
  const wm = phys({ color: 0x0a78d6, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.04, normalMap: wn, normalScale: V2(0.2), envMapIntensity: 0.6 }); AERO.mats.push(wm);
  CITY.add(new THREE.Mesh(wg, wm));
  // a white path round the lake
  const pp = [], pi = [], K = 240;
  for (let k = 0; k <= K; k++) {
    const a = k / K * Math.PI * 2; for (const s of [1.1, 1.125]) { const x = LAKE.x + Math.cos(a) * LAKE.rx * s, z = LAKE.z + Math.sin(a) * LAKE.rz * s; pp.push(x, GY + groundH(x, z) + 0.12, z); }
    if (k < K) { const o = k * 2; pi.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setIndex(pi); pg.computeVertexNormals();
  const pm = std({ color: 0xf4f8f6, roughness: 0.6, side: THREE.DoubleSide }); AERO.mats.push(pm); CITY.add(new THREE.Mesh(pg, pm));
}
// the hospital's own lower floors and the building's face around these windows
const face = std({ map: TEX.faceA, roughnessMap: TEX.faceR, roughness: 1, envMapIntensity: 1.2 });
box(46, 12.8, 16, face, 20, -6.8, 0, { parent: CITY, cast: false });   // its roof stays under the ward floor (y 0)
// the outer skin of this floor, with the windows cut out of it (a plain box here would fill every window with wall)
const skin = std({ color: 0xe6eef2, roughness: 0.6, envMapIntensity: 0.6 });   // (lit by the corridor's env: the sky env would tint its soffits green)
{
  const facade = (z, holes) => {
    let x = -3; const seg = (x0, x1, y0, y1) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) box(x1 - x0, y1 - y0, 0.4, skin, (x0 + x1) / 2, (y0 + y1) / 2, z, { parent: CITY, cast: false, uv: false }); };
    for (const [a, b, y0, y1] of holes) { seg(x, a, 0, 4); seg(a, b, 0, y0); seg(a, b, y1, 4); x = b; } seg(x, 43, 0, 4);
  };
  facade(-RZ - 0.3, [[15.9, 18.9, 0.85, 2.45], [35.8, 39.2, 0.85, 2.5]]); facade(RZ + 0.3, [[35.4, 39.6, 0.5, 2.6]]);
}
// glass towers: cyan, aqua and blue glass in white bands, round or oval or a rounded slab, domes and fins on top
{
  const GT = canvasTex(256, 512, (g, W, Hh) => {
    const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#d8f8ff'); gr.addColorStop(0.5, '#8fdcf6'); gr.addColorStop(1, '#5fbde8'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    for (let x = 0; x < W; x += 32) { g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(x, 0, 2, Hh); }
    for (let y = 0; y < Hh; y += 32) { g.fillStyle = 'rgba(255,255,255,0.95)'; g.fillRect(0, y, W, 5); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, y + 5, W, 2); }
  });
  GT.wrapS = GT.wrapT = THREE.RepeatWrapping;
  const glass = [0xffffff, 0x9ff0e4, 0xa8ccff].map((c) => phys({ color: c, map: GT, metalness: 0.5, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 }));
  const trim = phys({ color: 0xf7fafc, roughness: 0.18, clearcoat: 0.8, envMapIntensity: 1.1 });
  AERO.mats.push(...glass, trim);
  const r = mulberry32(141);
  const tower = (x, z, kind, rad, h, mat) => {
    const G = new THREE.Group(); G.position.set(x, GY + groundH(x, z) - 1, z); CITY.add(G);
    const add = (geo, m, y, sx) => { const o = new THREE.Mesh(geo, m); o.position.y = y; if (sx) o.scale.x = sx; G.add(o); return o; };
    if (kind === 2) {
      add(uvScale(new RoundedBoxGeometry(rad * 2.4, h, rad * 1.2, 4, rad * 0.45), rad * 2.4 / 24, h / 56), mat, h / 2);
      add(new RoundedBoxGeometry(rad * 2.5, 2.4, rad * 1.3, 3, 1), trim, h + 1.2);
    } else {
      const sx = kind === 1 ? 1.7 : 1;
      add(uvScale(new THREE.CylinderGeometry(rad, rad * 1.05, h, 56, 1, true), 2 * Math.PI * rad / 24, h / 56), mat, h / 2, sx);
      add(new THREE.CylinderGeometry(rad * 1.06, rad * 1.06, 2.4, 56), trim, h + 1.2, sx);
      if (kind === 0) { const d = add(new THREE.SphereGeometry(rad * 0.98, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat, h + 2.4); d.scale.y = 0.42; }
      else { const f = add(new RoundedBoxGeometry(1.6, h * 0.25, rad * 1.2, 2, 0.6), trim, h + h * 0.125); f.position.x = rad * 0.6; }
    }
    add(new THREE.CylinderGeometry(rad * 1.6, rad * 1.75, 4, 48), trim, 2);   // a white podium
  };
  let n = 0;
  for (let k = 0; k < 400 && n < 30; k++) {
    const north = n < 20, x = -260 + r() * 560, z = north ? -270 - r() * 300 : 170 + r() * 300;
    if (lakeE(x, z) < 1.6 || Math.abs(x - 20) < 30 && Math.abs(z) < 40) continue;
    let near = false; for (const o of CITY.children) if (o.isGroup && Math.hypot(o.position.x - x, o.position.z - z) < 55) near = true; if (near) continue;
    const kind = n % 3, rad = 9 + r() * 9, h = Math.round(55 + r() * (Math.hypot(x - 20, z) > 400 ? 150 : 100));
    tower(x, z, kind, rad, h, glass[(n * 7) % 3]); n++;
  }
}
// round, glossy trees; a few hundred, in the park and over the hills (instanced)
{
  const r = mulberry32(151), list = [];
  for (let k = 0; k < 4000 && list.length < 520; k++) {
    const near = list.length < 240, a = r() * Math.PI * 2, d = near ? 24 + r() * 190 : 200 + r() * 520, x = 20 + Math.cos(a) * d, z = Math.sin(a) * d;
    if (lakeE(x, z) < 1.25 || (Math.abs(x - 20) < 27 && Math.abs(z) < 11)) continue;
    let clash = false; for (const o of CITY.children) if (o.isGroup && Math.hypot(o.position.x - x, o.position.z - z) < 30) clash = true; if (clash) continue;
    list.push([x, z, near ? 2.2 + r() * 2.2 : 3.5 + r() * 4, r()]);
  }
  const crownM = std({ color: 0xffffff, roughness: 0.5, envMapIntensity: 0.6 }), trunkM = std({ color: 0x8c6e56, roughness: 0.8 }); AERO.mats.push(crownM, trunkM);
  const crowns = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), crownM, list.length), trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 1, 8), trunkM, list.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), gA = new THREE.Color(0x15912f), gB = new THREE.Color(0x5cc83c);
  list.forEach(([x, z, s, v], i) => {
    const y = GY + groundH(x, z), th = s * 0.9;
    mtx.compose(new THREE.Vector3(x, y + th / 2, z), q, new THREE.Vector3(s * 0.5, th, s * 0.5)); trunks.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(x, y + th + s * 0.75, z), q, new THREE.Vector3(s, s * 0.92, s)); crowns.setMatrixAt(i, mtx);
    crowns.setColorAt(i, c.copy(gA).lerp(gB, v));
  });
  CITY.add(crowns, trunks);
}
// white wind turbines on the far hills, turning slowly
{
  const white = phys({ color: 0xfbfdff, roughness: 0.22, clearcoat: 0.6, envMapIntensity: 1 }); AERO.mats.push(white);
  for (const [a, d] of [[-1.25, 420], [-1.6, 520], [-1.95, 460], [1.4, 380], [1.85, 470], [-2.6, 560], [-0.55, 600]]) {
    const x = 20 + Math.cos(a) * d, z = Math.sin(a) * d, T = new THREE.Group(); T.position.set(x, GY + groundH(x, z) - 0.5, z); T.rotation.y = Math.atan2(20 - x, -z); CITY.add(T);
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.5, 52, 16), white); tw.position.y = 26; T.add(tw);
    const nac = new THREE.Mesh(new RoundedBoxGeometry(2.2, 2.2, 6, 2, 0.8), white); nac.position.set(0, 52.5, -0.8); T.add(nac);
    const rot = new THREE.Group(); rot.position.set(0, 52.5, 2.4); rot.rotation.z = a * 3; T.add(rot); AERO.rotors.push(rot);
    rot.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), white));
    for (let k = 0; k < 3; k++) { const pv = new THREE.Group(); pv.rotation.z = k * Math.PI * 2 / 3; rot.add(pv); const b = new THREE.Mesh(new RoundedBoxGeometry(1.3, 24, 0.35, 2, 0.15), white); b.position.y = 12.5; pv.add(b); }
  }
}
// soap bubbles drifting up past the windows (a thin iridescent rim and one bright highlight)
{
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = 1.0 - abs(dot(n, v));
        vec3 ir = 0.55 + 0.45 * cos(6.2831 * (f * 1.7 + vec3(0.0, 0.33, 0.67)));
        float sp = pow(max(dot(reflect(-v, n), normalize(vec3(0.3, 0.8, 0.5))), 0.0), 90.0);
        float a = 0.04 + pow(f, 3.0) * 0.75;
        gl_FragColor = vec4(mix(vec3(0.9, 0.97, 1.0), ir, 0.55) * (0.9 + f) + sp * 4.0, clamp(a + sp, 0.0, 1.0)); }`,
  });
  const geo = new THREE.SphereGeometry(1, 28, 18), r = mulberry32(161);
  const spawn = (b, first) => {
    const south = r() < 0.3; b.x = south ? 31 + r() * 13 : 8 + r() * 38; b.z = south ? 9 + r() * 26 : -9.5 - r() * 32;
    b.y = first ? GY + r() * 38 : GY - 1 - r() * 4; b.vy = 0.5 + r() * 1.1; b.ph = r() * 6.28; b.s = 0.12 + r() * r() * 0.8;
  };
  for (let k = 0; k < 46; k++) { const m = new THREE.Mesh(geo, mat), b = { m }; spawn(b, true); m.scale.setScalar(b.s); m.renderOrder = 2; CITY.add(m); AERO.bubbles.push(b); AERO.spawn = spawn; }
}
// the moon's breach: a red moon hangs in the perfect daytime sky, small, over the towers to the north
if (BREACH('sat')) { const rm = new THREE.Mesh(new THREE.SphereGeometry(22, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.2, 0.15), fog: false })); rm.position.set(-70, 185, -600); CITY.add(rm); }
CITY.traverse((o) => { o.userData.keep = true; o.userData.noAO = true; });
function aeroTick(dt) {
  if (!CITY.visible) return; AERO.t += dt;
  for (const b of AERO.bubbles) {
    b.y += b.vy * dt; b.x += Math.sin(AERO.t * 0.8 + b.ph) * 0.25 * dt; b.z += Math.cos(AERO.t * 0.6 + b.ph) * 0.15 * dt;
    if (b.y > 26) AERO.spawn(b, false);
    b.m.position.set(b.x, b.y, b.z); b.m.scale.setScalar(b.s * (1 + 0.04 * Math.sin(AERO.t * 3 + b.ph)));
  }
  for (const rt of AERO.rotors) rt.rotation.z += dt * 0.55;
  if (AERO.water) { AERO.water.offset.x += dt * 0.006; AERO.water.offset.y += dt * 0.003; }
}
// the light: a little sky light everywhere (the environment map does most of it), and the sun, high in the north-east, through the north windows
const HEMI = new THREE.HemisphereLight(0xe8f0ff, 0xcfc6b8, 0.35); scene.add(HEMI);
const AMB = new THREE.AmbientLight(0xffffff, 0.0); scene.add(AMB);
const SUN = new THREE.DirectionalLight(0xfff0d8, 4.2);
SUN.target.position.set(36, 0, 0); SUN.position.copy(SUN.target.position).addScaledVector(SKY_U.uSunDir.value, 60); scene.add(SUN); scene.add(SUN.target);
SUN.castShadow = true; { const k = LORES ? 2048 : 4096; SUN.shadow.mapSize.set(k, k); } SUN.shadow.bias = -0.0003; SUN.shadow.normalBias = 0.025; SUN.shadow.radius = 3;
// the shadow box: fitted round the whole building (x -2..74), so nothing indoors is ever outside it (outside it, everything would be sunlit)
{
  const c = SUN.shadow.camera; c.position.copy(SUN.position); c.lookAt(SUN.target.position); c.updateMatrixWorld(true);
  const inv = c.matrixWorld.clone().invert(), v = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const X of [-2, 74]) for (const Y of [-0.5, H + 0.8]) for (const Z of [-RZ - 1, RZ + 1]) { v.set(X, Y, Z).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, -v.z); z1 = Math.max(z1, -v.z); }
  c.left = x0 - 0.5; c.right = x1 + 0.5; c.bottom = y0 - 0.5; c.top = y1 + 0.5; c.near = Math.max(0.5, z0 - 2); c.far = z1 + 2; c.updateProjectionMatrix();
}
// a roof over all of it, above the ceilings (never seen): only for the sun's shadow
{ const roof = box(78, 0.3, 2 * RZ + 2.4, M.skirt, 36, H + 0.6, 0, { uv: false }); roof.receiveShadow = false; roof.userData.noAO = true; roof.userData.dyn = true; roof.userData.greyHide = true; }
// the sunlit floor throws a little warm light back up into the rooms it falls in
for (const [x, z] of [[17.4, -5.6], [37.5, -5.6]]) { const L = new THREE.PointLight(0xffe2c0, 1.6, 5, 2); L.position.set(x, 0.4, z); scene.add(L); LIGHTS.push(L); }

/* ================= post-processing ================= */
const RT = new THREE.WebGLRenderTarget(Math.round(innerWidth * pickPR()), Math.round(innerHeight * pickPR()), { type: THREE.HalfFloatType, samples: LORES ? 0 : 4 });
const composer = new EffectComposer(renderer, RT);
composer.addPass(new RenderPass(scene, camera));
let gtao = null;
if (!LITE) {
  gtao = new GTAOPass(scene, camera, Math.round(innerWidth * pickPR()), Math.round(innerHeight * pickPR()));
  gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 16, distanceFallOff: 1.0 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
  // glass, light shafts, the sky and the city stay out of it
  const ov = gtao.overrideVisibility.bind(gtao);
  gtao.overrideVisibility = function () { ov(); scene.traverse((o) => { if (o.userData.noAO || (o.isMesh && o.material && (o.material.transparent || o.material.visible === false))) o.visible = false; }); };
  composer.addPass(gtao);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.55, 1.0); composer.addPass(bloom);
composer.addPass(new OutputPass());
// a print of it: a light, slightly cool grade (warmer in the sun), a touch of colour fringe toward the corners, vignette, grain
const GRADE = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrey: { value: 0 }, uWarm: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uGrey, uWarm; varying vec2 vUv;
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main(){
    vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 d = c * (0.0005 + r2 * 0.004);
    vec3 col = vec3(texture2D(tDiffuse, vUv - d).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + d).b);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, col * vec3(0.95, 1.0, 1.05), (1.0 - l) * 0.55);       // cool in the shadows
    col = mix(col, col * vec3(1.03, 1.0, 0.95), l * 0.35);               // neutral-warm in the light
    col = mix(col, col * vec3(1.08, 1.0, 0.86) + vec3(0.02, 0.012, 0.0), uWarm);
    float red = smoothstep(0.12, 0.35, col.r - max(col.g, col.b));   // (strong reds keep their colour: the error)
    col = mix(col, vec3(l), uGrey * 0.85 * (1.0 - red));
    col = col * 0.975 + 0.01;
    col *= 1.0 - smoothstep(0.1, 0.75, r2) * 0.34;
    col += (hash(gl_FragCoord.xy + fract(uTime * 7.31) * vec2(613.0, 271.0)) - 0.5) * 0.03;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`,
});
composer.addPass(GRADE);
addEventListener('resize', () => {
  renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});
// Merge the static meshes, one per material (fewer draw calls): only the direct children of the hospital that never move or change.
function bake() {
  const groups = new Map();
  for (const m of world.children.slice()) {
    if (!m.isMesh || m.userData.dyn || m.userData.greyMat || m.userData.greyHide || !m.material || m.material.visible === false || m.material.transparent || !m.geometry.attributes.uv) continue;
    const key = m.material.uuid + '|' + (m.userData.keep ? 1 : 0) + '|' + (m.castShadow ? 1 : 0);
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(m);
  }
  const ray = new Set(RAYABLE);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { m.updateMatrix(); let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); g.applyMatrix4(m.matrix); return g; });
    const g = mergeGeometries(geos, false); if (!g) continue;
    const mm = new THREE.Mesh(g, list[0].material); mm.castShadow = list[0].castShadow; mm.receiveShadow = true; mm.userData.keep = !!list[0].userData.keep;
    let anyRay = false; for (const m of list) { if (ray.has(m)) { anyRay = true; ray.delete(m); } world.remove(m); m.geometry.dispose(); }
    world.add(mm); if (anyRay) ray.add(mm);
  }
  RAYABLE.length = 0; for (const m of ray) RAYABLE.push(m);
}
// Capture the corridor as the environment every surface reflects (and is softly lit by), once, after it is built.
function captureEnv() {
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cc = new THREE.CubeCamera(0.1, 900, cubeRT); cc.position.set(20, 1.6, 0); scene.add(cc);
  renderer.shadowMap.needsUpdate = true; cc.update(renderer, scene);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(cubeRT.texture).texture; scene.remove(cc);
  // the outdoors reflects the sky (and green ground), not the corridor
  const out = new THREE.Scene(); out.add(new THREE.Mesh(SKY.geometry, SKY.material));
  const gd = new THREE.Mesh(new THREE.CircleGeometry(700, 32), new THREE.MeshBasicMaterial({ color: 0x5cbf5a })); gd.rotation.x = -Math.PI / 2; gd.position.y = -30; out.add(gd);
  const outEnv = pm.fromScene(out, 0, 0.1, 1000).texture; pm.dispose(); for (const m of AERO.mats) { m.envMap = outEnv; m.needsUpdate = true; }
}

/* ================= the grey model ================= */
// When the credits break, every surface of the hospital takes the grey material (signs and papers show what they really say),
// the city and the sky go, and the lights go flat. The ward behind 413 keeps its own look.
let GREYED = false;
function goGrey() {
  if (GREYED) return; GREYED = true;
  world.traverse((o) => {
    if (!o.isMesh || o.userData.keep || o === BEAM) return;
    if (o.material && o.material.visible === false) return;
    o.userData.cleanMat = o.material; o.material = o.userData.greyMat || GREY;
  });
  CITY.visible = false; SKY_U.uGrey.value = 1; BEAM.visible = false;
  DEEP.visible = true; SKY.position.x = TX;   // the path behind 413 is there now (invisible); the sky's pole sits right over the terminal
  HEMI.intensity = 0; AMB.intensity = 0.05; SUN.intensity = 0; for (const L of LIGHTS) L.intensity = 0;
  scene.environment = null; scene.fog = null; world.traverse((o) => { if (o.userData.greyHide) o.visible = false; if (o.userData.toBasic) o.userData.toBasic(); });
  LIN.frozen = true; LIN.ring.emissiveIntensity = 0; DESKFILE.visible = true;
  bloom.strength = 0.15; GRADE.uniforms.uGrey.value = 1; GRADE.uniforms.uWarm.value = 0;
}

/* ================= you ================= */
const EYE = 1.62, WALK = 1.55, RUN = 3.6, BODY = 0.27;
const P = { pos: new THREE.Vector3(18.0, 0, -3.5), vel: new THREE.Vector3(), yaw: 0, pitch: 0, bob: 0 };
const keys = Object.create(null);
let dragging = false;
const locked = () => document.pointerLockElement === canvas;
const lockIt = () => { if (!locked()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { dragging = true; }); } catch (err) { dragging = true; } } };
function blocked(x, z) {
  for (const c of COLS) { if (c.on && !c.on()) continue; const nx = clamp(x, c.x0, c.x1), nz = clamp(z, c.z0, c.z1); if ((x - nx) * (x - nx) + (z - nz) * (z - nz) < BODY * BODY) return true; }
  return false;
}
function step(dt) {
  if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
  if (keys.ArrowUp) P.pitch = Math.min(1.5, P.pitch + 1.3 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.5, P.pitch - 1.3 * dt);
  if (window.SCF_FLY && SCF_FLY(P.pos, P.yaw, P.pitch, dt, P.vel, RUN)) return;   // Admin settings: Noclip / Free fly
  if (P.pos.y !== 0) P.pos.y = Math.max(0, P.pos.y - 6 * dt);                          // (back down to the floor after flying)
  let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const il = Math.hypot(fw, st); if (il > 1) { fw /= il; st /= il; }
  const spd = keys.ShiftLeft || keys.ShiftRight ? RUN : WALK, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const wx = (-sy * fw + cy * st) * spd, wz = (-cy * fw - sy * st) * spd, k = 1 - Math.exp(-10 * dt);
  P.vel.x += (wx - P.vel.x) * k; P.vel.z += (wz - P.vel.z) * k;
  const ox = P.pos.x, oz = P.pos.z, nx = ox + P.vel.x * dt, nz = oz + P.vel.z * dt;
  if (blocked(ox, oz)) { P.pos.x = nx; P.pos.z = nz; }          // (stuck inside something, after flying: let it walk out)
  else {
    if (!blocked(nx, oz)) P.pos.x = nx; else P.vel.x = 0;
    if (!blocked(P.pos.x, nz)) P.pos.z = nz; else P.vel.z = 0;
  }
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (false && Math.floor(b0 / 0.7) !== Math.floor(P.bob / 0.7)) footstep(hs > 2.5 ? 1 : 0.65); }
}
const VIEW = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, k: 0 };   // a scripted head, blended over yours by k (the intro, the ending, the upload)
function placeCamera() {
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const px = P.pos.x, py = P.pos.y + EYE + Math.sin(P.bob * Math.PI * 2 / 1.4) * 0.02 * clamp(hs / 2, 0, 1), pz = P.pos.z;
  const k = VIEW.k;
  camera.position.set(lerp(px, VIEW.pos.x, k), lerp(py, VIEW.pos.y, k), lerp(pz, VIEW.pos.z, k));
  camera.rotation.set(lerp(P.pitch, VIEW.pitch, k), P.yaw + wrapPi(VIEW.yaw - P.yaw) * k, VIEW.roll * k);
  camera.updateMatrixWorld();
}

/* ================= sound ================= */
let AC = null, out = null, tone = null, air = null, hum = null;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); return; }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return; AC = new Ctx();
    out = AC.createGain(); out.gain.value = 0; out.connect(AC.destination); out.gain.setTargetAtTime(1, AC.currentTime, 1.5);
    const n = AC.sampleRate * 3, buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    air = AC.createGain(); air.gain.value = 0.05; src.connect(lp); lp.connect(air); air.connect(out); src.start();
    hum = AC.createGain(); hum.gain.value = 0.012; hum.connect(out);
    for (const f of [120, 240.4, 359.7]) { const o = AC.createOscillator(); o.frequency.value = f; const g = AC.createGain(); g.gain.value = f === 120 ? 1 : 0.3; o.connect(g); g.connect(hum); o.start(); }
    tone = AC.createGain(); tone.gain.value = 0; tone.connect(out);
  } catch (e) { AC = null; }
}
const audioOK = () => AC && AC.state === 'running';
function noise(dur, type, f, q, gain, at) {
  if (!audioOK()) return; const t = at || AC.currentTime, len = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const s = AC.createBufferSource(); s.buffer = buf; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain(); g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(out); s.start(t);
}
function beep(f, dur, gain, type) {
  if (!audioOK()) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
}
const footstep = (k) => { if (GREYED) noise(0.05, 'bandpass', 700, 1.2, 0.06 * k); else noise(0.06, 'bandpass', 1400 + Math.random() * 400, 1.0, 0.07 * k); };
// the credits' music: a slow, warm chord, nothing more
let PAD = null;
function padStart() {
  if (!audioOK() || PAD) return; PAD = { g: AC.createGain(), osc: [] }; PAD.g.gain.value = 0; PAD.g.connect(out); PAD.g.gain.setTargetAtTime(0.11, AC.currentTime, 2.5);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.connect(PAD.g);
  for (const [f, gg] of [[220, 0.5], [277.18, 0.35], [329.63, 0.35], [440, 0.22], [554.37, 0.12], [110, 0.4]]) for (const det of [-3, 3]) {
    const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det; const g = AC.createGain(); g.gain.value = gg * 0.5; o.connect(g); g.connect(lp); o.start(); PAD.osc.push(o);
  }
}
function padBreak() {   // it sticks, stutters, and cuts out
  if (!PAD || !audioOK()) return; const t = AC.currentTime, g = PAD.g.gain; g.cancelScheduledValues(t);
  for (let i = 0; i < 18; i++) { g.setValueAtTime(i % 2 ? 0 : 0.16, t + i * 0.07); }
  for (const o of PAD.osc) { o.detune.setValueAtTime(o.detune.value, t); o.detune.linearRampToValueAtTime(-1200, t + 1.3); }
  g.setValueAtTime(0, t + 1.3); for (const o of PAD.osc) o.stop(t + 1.4); PAD = null;
  noise(0.5, 'highpass', 3000, 0.7, 0.35, t + 1.3);
}

/* ================= on screen ================= */
const css = document.createElement('style');
css.textContent = `
#hsub{position:fixed;left:50%;bottom:11%;transform:translateX(-50%);max-width:70vw;text-align:center;font:500 20px/1.45 'Segoe UI',Helvetica,Arial,sans-serif;color:#fff;text-shadow:0 1px 3px #000,0 0 12px rgba(0,0,0,.7);opacity:0;transition:opacity .3s;z-index:20;pointer-events:none}
#hsub b{color:#bfe3ff;font-weight:600}
#hprompt{position:fixed;left:50%;top:56%;transform:translateX(-50%);font:600 14px/1 'Segoe UI',Helvetica,Arial,sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:7px 12px;border-radius:4px;letter-spacing:.04em;opacity:0;transition:opacity .15s;z-index:19;pointer-events:none}
#hprompt kbd{display:inline-block;border:1px solid #fff;border-radius:3px;padding:1px 6px;margin-right:8px;font:700 12px/1.3 inherit}
#hdot{display:none!important;position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,255,255,.75);z-index:18;pointer-events:none}
#hfade{position:fixed;inset:0;background:#000;opacity:0;z-index:30;pointer-events:none}
#hlids{position:fixed;inset:0;z-index:29;pointer-events:none}
#hlids i{position:absolute;left:0;right:0;height:50%;background:#000;box-shadow:0 0 60px 40px #000}
#hlids i:first-child{top:0}#hlids i:last-child{bottom:0}
#hpaper{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,88vw);max-height:80vh;overflow:auto;padding:34px 40px;background:#f8f6ef;color:#1d2328;font:15px/1.6 'Courier New',Courier,monospace;white-space:pre-wrap;box-shadow:0 12px 50px rgba(0,0,0,.6);z-index:25;display:none}
#hpaper.grey{background:#8e8e90;color:#151517;font:15px/1.55 Consolas,'Courier New',monospace;box-shadow:none;outline:2px solid #5d5d60}
#hpaper .t{font-weight:700;font-size:1.1em;margin-bottom:10px;display:block;letter-spacing:.03em}
#hpaper .x{display:block;margin-top:18px;font:12px/1 'Segoe UI',Arial,sans-serif;opacity:.6}
#hpad{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;padding:18px;background:#1c2024;border-radius:10px;box-shadow:0 12px 50px rgba(0,0,0,.7);z-index:25;display:none;font:600 15px/1 'Segoe UI',Arial,sans-serif;color:#dfe6ea;user-select:none}
#hpad .d{height:46px;background:#0b1a10;border-radius:4px;margin-bottom:14px;display:flex;align-items:center;justify-content:center;font:700 28px/1 Consolas,monospace;letter-spacing:.3em;color:#6cff9a}
#hpad .d.bad{color:#ff5050}
#hpad .g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#hpad button{height:42px;border:0;border-radius:5px;background:#3a4148;color:#fff;font:700 17px/1 'Segoe UI',Arial,sans-serif;cursor:pointer}
#hpad button:hover{background:#4c555d}
#hpad .h{margin-top:12px;font-size:11px;opacity:.55;text-align:center;font-weight:500}
#hcred{position:fixed;inset:0;z-index:24;pointer-events:none;display:none;overflow:hidden}
#hcred .col{position:absolute;left:50%;width:640px;margin-left:-320px;text-align:center;color:#fff;font:400 20px/1.5 Georgia,'Times New Roman',serif;text-shadow:0 1px 3px rgba(0,0,0,.8),0 0 18px rgba(40,25,0,.55)}
#hcred:before{content:'';position:absolute;left:50%;top:0;bottom:0;width:760px;margin-left:-380px;background:radial-gradient(ellipse at center,rgba(30,20,5,.28),transparent 70%)}
#hcred .col h1{font:400 34px/1.2 Georgia,serif;letter-spacing:.1em;white-space:nowrap;margin:0 0 6px}
#hcred .col .r{display:flex;justify-content:space-between;max-width:440px;margin:0 auto}
#hcred .col .r span:first-child{opacity:.75}
#hcred .col .gap{height:70px}
#herr{position:fixed;inset:0;z-index:31;display:none;align-items:center;justify-content:center;flex-direction:column;pointer-events:none;font:16px/1.5 Consolas,'Courier New',monospace;color:#ff5a4f;text-align:left}
#herr>div{background:rgba(0,0,0,.6);padding:4px 14px}
#herr .big{font-size:34px;letter-spacing:.04em;margin-bottom:18px;color:#ff3b30}
#hname{position:fixed;left:6vw;bottom:12vh;color:#fff;font:300 15px/1.6 'Segoe UI',Helvetica,Arial,sans-serif;letter-spacing:.35em;text-transform:uppercase;opacity:0;transition:opacity 2s;z-index:20;pointer-events:none;text-shadow:0 1px 6px rgba(0,0,0,.6)}
#hname b{display:block;font-weight:600;font-size:26px;letter-spacing:.2em}
#hpaper{animation:hp_in .3s ease-out}@keyframes hp_in{from{opacity:0;transform:translate(-50%,-46%)}to{opacity:1;transform:translate(-50%,-50%)}}
#hbar{position:fixed;right:28px;bottom:24px;z-index:17;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none;user-select:none;opacity:0;transition:opacity .3s;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)}
#hbar .row{display:flex;gap:8px;align-items:flex-end}
#hbar .it{position:relative;width:52px;height:52px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,230,220,.12);background:rgba(10,8,10,.35);transition:border-color .15s,box-shadow .15s}
#hbar .it svg{display:block;overflow:visible;opacity:.45;transition:opacity .15s}#hbar .it.on{border-color:rgba(255,230,220,.6)}#hbar .it.on svg{opacity:1}
#hbar .it .key{position:absolute;left:3px;top:2px;font:600 10px/1 'Segoe UI',system-ui,sans-serif;opacity:.75}
#hbar .lab{text-align:right;font:400 15px/1 'Times New Roman',Georgia,serif;letter-spacing:.22em;text-transform:uppercase;white-space:nowrap}#hbar .lab small{display:block;margin-top:6px;font:400 11px/1.2 'Segoe UI',system-ui,sans-serif;letter-spacing:.14em;text-transform:none;opacity:.6}
#hbar.pop .it.on{animation:hb_pop .4s ease-out}@keyframes hb_pop{0%{border-color:#fff;box-shadow:0 0 16px rgba(255,235,230,.55)}100%{box-shadow:0 0 0 rgba(255,235,230,0)}}
#hinsp{position:fixed;left:50%;bottom:8%;transform:translateX(-50%);z-index:21;width:min(640px,86vw);text-align:center;color:#fff;font:500 16px/1.5 'Segoe UI',Helvetica,Arial,sans-serif;text-shadow:0 1px 3px #000;opacity:0;transition:opacity .25s;pointer-events:none}
#hinsp b{display:block;font-size:24px;font-weight:600;letter-spacing:.03em}#hinsp p{margin:4px 0 12px;opacity:.85}
#hinsp div{display:flex;gap:18px;justify-content:center;font-size:13px;font-weight:600;letter-spacing:.04em}#hinsp kbd{display:inline-block;border:1px solid #fff;border-radius:3px;padding:1px 6px;margin-right:7px;font:700 12px/1.3 inherit}#hinsp .m{opacity:.55;font-weight:500}
`;
document.head.appendChild(css);
const el = (id, html, tag) => { const e = document.createElement(tag || 'div'); e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
const SUB = el('hsub'), PROMPT = el('hprompt'), DOT = el('hdot'), FADE = el('hfade'), LIDS = el('hlids', '<i></i><i></i>');
const PAPER = el('hpaper'), PAD_EL = el('hpad'), CRED = el('hcred'), ERR = el('herr'), NAME = el('hname', 'Memory Care<b>Fourth Floor</b>');
LIDS.style.display = 'none';

// ---------- subtitles: say([[who, text], ...], then) ----------
let SAY = null;
function say(lines, then) { SAY = { lines, i: -1, t: 0, dur: 0, then }; nextLine(); }
function nextLine() {
  if (!SAY) return; SAY.i++; if (SAY.i >= SAY.lines.length) { const f = SAY.then; SAY = null; SUB.style.opacity = '0'; if (f) f(); return; }
  const [who, txt] = SAY.lines[SAY.i]; SUB.innerHTML = (who ? '<b>' + who + ':</b> ' : '') + txt; SUB.style.opacity = '1'; SAY.t = 0; SAY.dur = 1.6 + txt.length * 0.055;
  beep(who ? 660 : 520, 0.08, 0.04);
}
function sayTick(dt) { if (!SAY) return; SAY.t += dt; if (SAY.t > SAY.dur) nextLine(); }

// ---------- reading ----------
let READING = false;
function read(title, text) {
  READING = true; PAPER.className = GREYED ? 'grey' : ''; PAPER.innerHTML = '';
  const t = document.createElement('span'); t.className = 't'; t.textContent = title; PAPER.appendChild(t);
  PAPER.appendChild(document.createTextNode(text));
  const x = document.createElement('span'); x.className = 'x'; x.textContent = 'E  or  Esc  to put it down'; PAPER.appendChild(x);
  PAPER.style.display = 'block'; noise(0.12, 'highpass', 2500, 0.6, 0.05);
}
function unread() { READING = false; PAPER.style.display = 'none'; }

// ---------- the keypads ----------
let KEYPAD = null;
function keypad(code, onOK, onBad) {
  KEYPAD = { code, onOK, onBad, v: '' };
  PAD_EL.innerHTML = '<div class="d">____</div><div class="g">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map((k) => `<button data-k="${k}">${k}</button>`).join('') + '</div><div class="h">Type the code · Enter · Esc to step back</div>';
  PAD_EL.style.display = 'block'; try { document.exitPointerLock(); } catch (e) {}
  PAD_EL.querySelectorAll('button').forEach((b) => { b.onclick = () => padKey(b.dataset.k); });
}
function padShow(txt, bad) { const d = PAD_EL.querySelector('.d'); if (!d) return; d.textContent = txt; d.classList.toggle('bad', !!bad); }
function padKey(k) {
  if (!KEYPAD || KEYPAD.busy) return;
  if (k === 'C') { KEYPAD.v = ''; beep(900, 0.05, 0.05, 'square'); }
  else if (k === 'OK') {
    const ok = KEYPAD.code && KEYPAD.v === KEYPAD.code; KEYPAD.busy = true;
    if (ok) { padShow('OPEN'); beep(1320, 0.12, 0.06, 'square'); setTimeout(() => beep(1760, 0.18, 0.06, 'square'), 120); setTimeout(() => { const f = KEYPAD.onOK; closePad(); f && f(); }, 650); }
    else { padShow('DENIED', true); beep(220, 0.35, 0.07, 'square'); setTimeout(() => { if (!KEYPAD) return; KEYPAD.busy = false; KEYPAD.v = ''; padShow('____'); KEYPAD.onBad && KEYPAD.onBad(); }, 900); }
    return;
  } else if (KEYPAD.v.length < 4) { KEYPAD.v += k; beep(1180, 0.05, 0.05, 'square'); }
  padShow((KEYPAD.v + '____').slice(0, 4));
}
function closePad() { KEYPAD = null; PAD_EL.style.display = 'none'; }

/* ================= what there is to do ================= */
const ST = { phase: 'intro', t: 0, hasFile: false, gaveFile: false, recOpen: false, talkedLin: false, read413: false, readDesk: false };
const ACTS = [];   // {hit, label, act, on}
function act(obj, label, fn, on) { const hit = obj; RAYABLE.push(hit); ACTS.push({ hit, label: typeof label === 'function' ? label : () => label, fn, on: on || (() => true) }); }
const hitBox = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); world.add(m); return m; };

const TXT = {
  chart: ['Ward 407 · Bed chart', 'PATIENT   WELLER, Arthur\nWARD      407\nADMITTED  03/14/2023\n\nDiet: soft\nAllergies: none known\nFall risk: low\n\nMorning: memory exercise with Dr. Lin.\nAfternoon: rest. Day room if he likes.'],
  chartG: ['bed_chart.tex  [texture missing]', 'Under where the chart was printed, plain and grey:\n\nSUBJECT     413\nSTATUS      CONNECTED\nSINCE       11/02/2041\nFEED        IV\nCORTEX LINK stable\nANCHOR      holding'],
  file: ['WELLER, Arthur · Ward 407', 'KERNEL HEALTH SYSTEMS · MEMORY CARE UNIT\n\nPATIENT    WELLER, Arthur\nWARD       407\nADMITTED   03/14/2023\n\nDIAGNOSIS  Alzheimer\'s disease, late onset.\n\nSYMPTOMS   Disorientation. Recurring visions: tall black towers, rows of\n           sleepers in a pink light, rain that does not stop, grey stairs\n           with no end. The patient calls them "memories".\n\n           They are not memories.  - M.L.\n\nTREATMENT  Daily memory exercises.  COMPLETED.\nSTATUS     Discharge approved.\n\nAttending: Dr. M. Lin'],
  fileG: ['patient_file.tex  [texture missing]', 'The words are gone. Under them, in the grey:\n\nPATIENT    WELLER, A.\nDIAGNOSIS  <none>\n\nANCHOR     "ALZHEIMER"  (implanted)\nVISIONS    not symptoms. retained input from outside.\n\nsee: cabinet 413'],
  d413: ['Cabinet 413', 'SUBJECT 413 - WELLER, A.\n\nSTATUS     CONNECTED  (day 2,114)\nANCHOR     "ALZHEIMER" - holding\nHANDLER    LIN (simulated)\n\nReported visions: towers, sleepers, rain.\nAll of them accurate. Do not let the subject verify.\n\nON "CURE": roll credits. Reset to ward 407.\n\nWARD 413 ACCESS: his real date of connection (MMDD).\nWritten where the false one was.'],
  sticky: ['A sticky note', 'No visitors on 4 until 407 is discharged.\n  - Lin'],
  stickyG: ['sticky.tex  [texture missing]', 'nurse_station: NPCs not loaded (0 of 3)'],
  board: ['Patients · 4F', '401  ADAMS, R.\n402  BRENNAN, J.\n403  CHO, H.\n404  DIAZ, M.\n405  EVANS, P.\n406  FOSTER, L.\n407  WELLER, A.\n408  GARCIA, S.\n409  HUANG, Y.\n410  IVES, K.\n411  JONES, D.\n412  KOWALSKI, E.'],
  boardG: ['patients.tex  [texture missing]', Array.from({ length: 12 }, (_, i) => (401 + i) + '  WELLER, A.').join('\n') + '\n\n12 instances. 1 subject.'],
  dir: ['Directory', 'KERNEL HEALTH SYSTEMS\n4F  MEMORY CARE\n\nWards 401 - 412\nRecords · Dr. M. Lin\nNurses · Day Room'],
  dirG: ['directory.tex  [texture missing]', '4F\nwards built: 1 (407)\nward instances: 12\nward 413: not part of this build'],
};
// the bed chart
act(hitBox(0.5, 0.6, 1.0, BED.x + 1.0, 0.75, BED.z), 'Read the chart', () => (GREYED ? read(...TXT.chartG) : read(...TXT.chart)));
// the bed itself
// (one look only, then it steps aside so the key on it is easy to take: user, 2026-12-08)
act(hitBox(2.0, 0.5, 1.0, BED.x, 0.65, BED.z), () => (GREYED ? 'The bed' : 'Your bed'), () => {
  if (GREYED) { ST.bedG = true; say([[null, 'A grey box the size of a bed. It is still warm.']]); return; }
  ST.bed = true; say([[null, 'Made, tight and white. Somebody did it while you were out.' + (ST.hasKey ? '' : ' A small key lies on the blanket.')]]);
}, () => (GREYED ? !ST.bedG : !ST.bed));
// the key on the blanket (its box stands a little above the bed's, so you can aim at it)
act(hitBox(0.46, 0.4, 0.46, BED.x + 0.55, 0.8, BED.z + 0.18), 'Take the key', () => {
  ST.hasKey = true; pickup('key', KEY, () => { pages(); if (ST.talkedLin) objFile(); });
}, () => !ST.hasKey && !GREYED);
ACTS[ACTS.length - 1].pri = 1;   // anywhere the aim passes through its (generous) box, the key wins over the bed, the chart, the table
// the window in 407
act(hitBox(3.0, 1.6, 0.3, 17.4, 1.65, -RZ + 0.2), 'Look outside', () => say([[null, GREYED ? 'Nothing out there. There never was.' : 'Glass towers, green hills, a lake so blue it hurts. Bubbles drift up past the glass. It looks like a desktop wallpaper.']]));
// the ward doors you cannot open
for (let i = 0; i < 8; i++) {
  if (NORTH[i].length !== 3 || NORTH[i] === 'REC' || NORTH[i] === 'OFF' || NORTH[i] === '407') continue;
  const D = DOORS['n' + NORTH[i]], [a, b] = doorSpan(i), num = NORTH[i];
  act(hitBox(b - a, 2.1, 0.3, (a + b) / 2, 1.05, -CZ), 'Ward ' + num, () => say([[null, GREYED ? 'A door with nothing behind it. Only 407 was ever built.' : 'Ward ' + num + '. Someone is asleep in there. Better not.']]));
}
for (let i = 0; i < 6; i++) { const [a, b] = doorSpan(i), num = SOUTH[i]; act(hitBox(b - a, 2.1, 0.3, (a + b) / 2, 1.05, CZ), 'Ward ' + num, () => say([[null, GREYED ? 'A door with nothing behind it. Only 407 was ever built.' : 'Ward ' + num + '. Someone is asleep in there. Better not.']])); }
// 407's door: open from the start (you walk out of it)
DOORS.n407.open = true;
// Dr. Lin's office: she is expecting you; knock and it opens (it was never opened anywhere before: bug fixed 2026-12-07)
act(hitBox(1.2, 2.1, 0.3, 39, 1.05, -CZ - 0.1), "Dr. Lin's office", () => {
  DOORS.nOFF.open = true; noise(0.25, 'lowpass', 500, 0.7, 0.1);
  if (!GREYED) say([['Dr. Lin', 'Come in, Arthur.']]);
}, () => !DOORS.nOFF.open);
// Records: the door takes the key from your bed (user, 2026-12-08: no more date puzzles); the cabinets
act(hitBox(1.2, 2.1, 0.3, 34, 1.05, -CZ - 0.1), 'Records', () => {
  if (!ST.hasKey) { say([[null, 'Locked. It takes a key.']]); return; }
  ST.recOpen = true;
  useItem('key', 'turn', () => { DOORS.nREC.open = true; noise(0.4, 'lowpass', 600, 0.7, 0.12); say([[null, 'The key turns. You leave it in the lock.']]); pages(); if (ST.talkedLin) objFile(); });
}, () => !ST.recOpen);
act(hitBox(0.66, 1.4, 0.5, 30.8, 0.7, -5.75), '401 - 404', () => say([[null, GREYED ? 'Empty. The drawers are painted on.' : 'Other people\'s files. Not yours.']]));
act(hitBox(0.66, 1.4, 0.5, 31.5, 0.7, -5.75), '405 - 408', () => {
  if (GREYED) { say([[null, 'Empty. The drawers are painted on.']]); return; }
  if (ST.hasFile || ST.gaveFile) { say([[null, 'Your file is not in here any more.']]); return; }
  ST.hasFile = true;   // the drawer slides out, your folder lifts out of it and up to you; E takes it (R reads it)
  slideDrawer(DRAWERS.b, true, () => pickup('file', DRAWERS.b.mine, () => { pages(); objFile(); setTimeout(() => slideDrawer(DRAWERS.b, false), 300); }));
});
act(hitBox(0.66, 1.4, 0.5, 32.2, 0.7, -5.75), '409 - 412', () => say([[null, GREYED ? 'Empty. The drawers are painted on.' : 'Other people\'s files. Not yours.']]));
act(hitBox(0.66, 1.4, 0.5, 34.3, 0.7, -5.75), () => (GREYED ? 'Cabinet 413' : '413'), () => {
  if (!GREYED) { say([[null, 'It will not open. The handle is cold, and it flickers when you touch it.']]); return; }
  if (!ST.read413) { ST.read413 = true; pages(); slideDrawer(DRAWERS.d, true, () => read(...TXT.d413)); return; }
  read(...TXT.d413);
});
// Dr. Lin
act(LIN.hit, () => (LIN.frozen ? 'Dr. Lin' : 'Talk to Dr. Lin'), () => {
  if (LIN.frozen) { say([['Dr. Lin', 'Go on. Look at th—'], ['Dr. Lin', 'Go on. Look at th—'], ['Dr. Lin', 'Go on. Look at th—']]); return; }
  if (ST.phase !== 'play') return;
  if (ST.hasFile) { useItem('file', 'give', () => fakeEnding()); return; }   // you hand it over
  if (!ST.talkedLin) {
    ST.talkedLin = true;
    // the whole errand in one go (user, 2026-12-08: no drip-feeding, one step at a time)
    say([['Dr. Lin', 'Good morning, Arthur. Sit, if you like.'], ['Dr. Lin', 'One last exercise, and I can sign your discharge: bring me your own file.'],
      ['Dr. Lin', ST.hasKey ? 'It is in Records, next door, in the cabinet marked 405 to 408. You already have the key, I see.' : 'It is in Records, next door, in the cabinet marked 405 to 408. The room is locked. The key is on your bed.'],
      ['Dr. Lin', 'Take your time.']], () => { pages(); objFile(); });
  } else say([['Dr. Lin', !ST.hasKey ? 'The key is on your bed. Then Records, next door: cabinet 405 to 408.' : !ST.recOpen ? 'Records, next door. Cabinet 405 to 408.' : 'Cabinet 405 to 408. Your name is on the tab.']]);
});
// Dr. Lin's ID card on her desk, a red stripe (red keeps its colour when everything goes grey): after the break you can take it, for 413
const IDCARD = new THREE.Group(); IDCARD.position.set(38.0, 0.776, -4.42); IDCARD.rotation.y = -0.35; world.add(IDCARD);
{
  const face = canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#e3241b'; g.fillRect(0, 0, w, 34); g.fillStyle = '#fff'; g.font = "700 20px 'Segoe UI', Arial, sans-serif"; g.fillText('KERNEL HEALTH SYSTEMS', 12, 24);
    g.fillStyle = '#9aa4ab'; g.fillRect(14, 48, 70, 90); g.fillStyle = '#d8dde0'; g.beginPath(); g.arc(49, 80, 18, 0, Math.PI * 2); g.fill(); g.fillRect(27, 104, 44, 34);
    g.fillStyle = '#1d2a33'; g.font = "700 22px 'Segoe UI', Arial, sans-serif"; g.fillText('Dr. M. LIN', 98, 70); g.font = "500 16px 'Segoe UI', Arial, sans-serif"; g.fillText('Attending', 98, 94); g.fillText('ACCESS: ALL WARDS', 98, 124);
  });
  const c = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.002, 0.054), [M.plasticW, M.plasticW, std({ map: face, roughness: 0.35 }), M.plasticW, M.plasticW, M.plasticW]); c.receiveShadow = true; IDCARD.add(c);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.002, 0.014), std({ color: 0xc8261e, roughness: 0.8 })); strap.position.set(-0.14, -0.0005, 0.0); strap.rotation.y = 0.25; IDCARD.add(strap);
  IDCARD.traverse((o) => { o.userData.keep = true; });
  // once the lights die it would go black: the card is the one thing that keeps its own light (unlit, true colours, the red stripe survives the grade)
  const idBasic = (() => { const W = new THREE.MeshBasicMaterial({ color: 0xeeeeee }); return { c: [W, W, new THREE.MeshBasicMaterial({ map: face }), W, W, W], s: new THREE.MeshBasicMaterial({ color: 0xe0281f }) }; })(), idLit = { c: c.material, s: strap.material };
  IDCARD.userData.toBasic = (on = true) => { IDCARD.userData.basic = on; c.material = on ? idBasic.c : idLit.c; strap.material = on ? idBasic.s : idLit.s; };
}
act(hitBox(0.3, 0.12, 0.25, 38.0, 0.82, -4.42), () => (GREYED ? 'Take the ID card' : 'ID card'), () => {
  if (!GREYED) { say([[null, 'Dr. Lin\'s ID card. Not yours to take.']]); return; }
  ST.hasCard = true; pickup('card', IDCARD, () => { obj('Swipe the card at door 413'); pages(); });
}, () => !ST.hasCard);
act(hitBox(0.4, 0.2, 0.45, 37.3, 0.8, -4.5), 'Your file', () => { ST.readDesk = true; read(...TXT.fileG); pages(); }, () => GREYED);
// the nurses' station
act(hitBox(0.2, 0.2, 0.15, 31.82, 1.36, 2.35), 'Sticky note', () => (GREYED ? read(...TXT.stickyG) : read(...TXT.sticky)));
act(hitBox(0.6, 0.45, 0.2, 31.5, 1.28, 2.35), 'Monitor', () => say([[null, GREYED ? 'MISSING TEXTURE, it says, in pink letters.' : 'Locked. "Please log in."']]));
act(hitBox(1.4, 1.2, 0.2, 33.5, 1.55, RZ - 0.15), 'Patient board', () => (GREYED ? read(...TXT.boardG) : read(...TXT.board)));
act(hitBox(2.0, 1.0, 0.4, 32.5, 0.9, 2.1), 'The desk', () => say([[null, GREYED ? 'No one was ever meant to sit here.' : 'Nobody at the desk. A cup of coffee, still warm.']]));
// the directory, the lifts
act(hitBox(1.1, 0.8, 0.2, 1.6, 1.55, -CZ + 0.1), 'Directory', () => (GREYED ? read(...TXT.dirG) : read(...TXT.dir)));
act(hitBox(0.3, 2.2, 1.6, 0.2, 1.1, 0), 'Lift', () => say([[null, GREYED ? 'There is no lift. There is nothing under this floor.' : 'The lift will not come. It is waiting for your discharge.']]));
// Ward 413: the door, its keypad
const KP_413 = box(0.03, 0.17, 0.12, M.plastic, CX1 - T / 2 - 0.02, 1.3, 0.9, { cast: false });
const KP_413_LED = box(0.01, 0.02, 0.02, new THREE.MeshBasicMaterial({ color: 0xff2020 }), CX1 - T / 2 - 0.04, 1.36, 0.9, { cast: false, keep: true, dyn: true });
act(hitBox(0.2, 0.3, 0.25, CX1 - 0.1, 1.3, 0.9), 'Card reader', () => {
  if (D413.open) { say([[null, 'Open.']]); return; }
  if (!GREYED) { say([[null, 'A card reader. It does not even seem to be listening.']]); return; }
  if (!ST.hasCard) { say([[null, 'It wants a card. Dr. Lin had one, on her desk.']]); return; }
  if (ST.swiping) return; ST.swiping = true;
  useItem('card', 'swipe', () => { beep(1320, 0.12, 0.06, 'square'); open413(); });   // (user, 2026-12-08: Dr. Lin's card, no code)
});
act(hitBox(0.3, 2.1, 1.2, CX1 - 0.12, 1.05, 0), 'Ward 413', () => say([[null, GREYED ? 'Ward 413. It does not look grey. It looks heavier than everything else.' : 'Ward 413. No handle on this side. It is not on the directory.']]), () => !D413.open);
function open413() { D413.open = true; obj(null); /* past 413 the light shows the way: no more hints */ KP_413_LED.material.color.set(0x20ff40); noise(1.4, 'lowpass', 300, 0.8, 0.2); beep(80, 1.2, 0.08, 'sawtooth'); pages(); }
// the computer
act(hitBox(0.6, 0.6, 0.6, tx(70.8), 1.05, 0), 'Use the computer', () => upload(), () => ST.phase === 'play' || ST.phase === 'broken');

// what you are looking at, within reach
const ray = new THREE.Raycaster(); ray.far = 2.3; const CENTER = new THREE.Vector2(0, 0);
let AIM = null;
function aimTick() {
  AIM = null;
  if (!(ST.phase === 'play' || ST.phase === 'broken') || READING || KEYPAD || (typeof HD !== 'undefined' && HD.mode !== 'idle')) { PROMPT.style.opacity = '0'; return; }
  ray.setFromCamera(CENTER, camera);
  const hits = ray.intersectObjects(RAYABLE, false);
  for (const h of hits) {   // the nearest thing you can use, unless one that matters more (pri) is also under the aim before a wall
    const A = ACTS.find((a) => a.hit === h.object);
    if (A) { if (A.on() && (!AIM || (A.pri || 0) > (AIM.pri || 0))) AIM = A; continue; }
    if (h.object.material && h.object.material.visible === false) continue;
    break;   // a wall (or a door) in the way
  }
  if (AIM) { PROMPT.innerHTML = '<kbd>E</kbd>' + AIM.label(); PROMPT.style.opacity = '1'; } else PROMPT.style.opacity = '0';
}

/* ================= the story ================= */
// ---------- waking up ----------
const LIE = { pos: new THREE.Vector3(BED.x - 0.6, 0.98, BED.z), yaw: -Math.PI / 2, pitch: 0.95 };
const STAND = { pos: new THREE.Vector3(17.75, 0, -3.25), yaw: Math.atan2(-(19 - 17.75), -(-1.6 + 3.25)) };
let ACH_WAKE = false;
function achWake() { ACH_WAKE = true; if (window.SCF_ACH) window.SCF_ACH.unlock('wake1'); }
function startIntro() {
  ST.phase = 'intro'; ST.t = 0; LIDS.style.display = 'block'; VIEW.k = 1; VIEW.pos.copy(LIE.pos); VIEW.yaw = LIE.yaw; VIEW.pitch = LIE.pitch;
  P.pos.copy(STAND.pos); P.yaw = STAND.yaw; P.pitch = -0.05;
}
function lidOpen(t) {   // 0 shut .. 1 wide open: blink, blink, open
  if (t < 1.2) return 0; if (t < 1.8) return ease((t - 1.2) / 0.6) * 0.35; if (t < 2.15) return 0.35 * (1 - ease((t - 1.8) / 0.35));
  if (t < 2.6) return 0; if (t < 4.2) return ease((t - 2.6) / 1.6) * 0.75; if (t < 4.45) return 0.75 * (1 - ease((t - 4.2) / 0.25) * 0.8); return lerp(0.15, 1, ease((t - 4.45) / 1.2));
}
let introSaid = false;
function introTick(dt) {
  if (window.SCF_LOADING && SCF_LOADING.active) return;
  ST.t += dt; const t = ST.t;
  const o = lidOpen(t); LIDS.children[0].style.height = LIDS.children[1].style.height = (50 * (1 - o)) + '%';
  if (t > 5.7 && !ACH_WAKE) achWake();   // the eyes are open: Wake up? (js/achieve.js)
  VIEW.yaw = LIE.yaw + Math.sin(t * 0.35) * 0.12; VIEW.pitch = LIE.pitch - Math.min(1, t / 10) * 0.25;   // (your head moves a little on the pillow)
  if (!introSaid && t > 3.2) {
    introSaid = true;
    say([['Intercom', 'Good morning, Arthur. It\'s Dr. Lin.'], ['Intercom', 'Today is a good day. Finish one last exercise, and I can sign your discharge.'], ['Intercom', 'Come and see me. My office is at the end of the hall.']], () => { ST.phase = 'rise'; ST.t = 0; });
  }
}
function riseTick(dt) {
  ST.t += dt; const k = ease(ST.t / 2.2);
  VIEW.pos.set(lerp(LIE.pos.x, STAND.pos.x, k), lerp(LIE.pos.y, STAND.pos.y + EYE, k) + Math.sin(k * Math.PI) * 0.12, lerp(LIE.pos.z, STAND.pos.z, k));
  VIEW.yaw = LIE.yaw + wrapPi(STAND.yaw - LIE.yaw) * k; VIEW.pitch = lerp(LIE.pitch - 0.25, -0.05, k); VIEW.k = 1;
  if (ST.t >= 2.2) { VIEW.k = 0; LIDS.style.display = 'none'; toPlay(); NAME.style.opacity = '1'; setTimeout(() => { NAME.style.opacity = '0'; }, 5500); }
}
// the objective box on the left (js/objective.js, the objective-hint thread's shared HUD)
const obj = (t, sub) => { if (window.SCF_OBJ) window.SCF_OBJ(t, sub); };
function objFile() {   // the errand Dr. Lin sends you on: one goal, the way there underneath (what is left of it)
  if (ST.hasFile) obj('Bring your file to Dr. Lin');
  else obj('Bring your file to Dr. Lin', !ST.hasKey ? 'Key on your bed · Records, next door · Cabinet 405 - 408' : !ST.recOpen ? 'Records, next door · Cabinet 405 - 408' : 'Cabinet 405 - 408');
}
function toPlay() { ST.phase = 'play'; pages(); if (!ST.talkedLin && !ST.hasFile) obj('Go talk with Dr. Lin'); }

// ---------- the fake ending ----------
const WINDOW_C = new THREE.Vector3(37.5, 1.75, -RZ);
function lookAtYawPitch(from, to) { const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z; return [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))]; }
const END = { y0: 0, p0: 0, y1: 0, p1: 0 };
function fakeEnding() {
  ST.phase = 'talk'; ST.hasFile = false; ST.gaveFile = true; P.vel.set(0, 0, 0); PROMPT.style.opacity = '0'; obj(null);
  // she turns to you; you stay where you are
  say([['Dr. Lin', 'You found it yourself, Arthur. That is the first time.'], ['Dr. Lin', 'Diagnosis... treatment complete. Discharge approved.'],
    ['Dr. Lin', 'The towers. The sleepers. The rain. They were never memories, Arthur. They were the illness.'], ['Dr. Lin', 'And now they are gone. You are cured.'],
    ['Dr. Lin', 'Sarah is waiting for you downstairs. Go on. Look at that sun.']], () => {
    ST.phase = 'sun'; ST.t = 0; VIEW.pos.set(P.pos.x, P.pos.y + EYE, P.pos.z); END.y0 = P.yaw; END.p0 = P.pitch;
    [END.y1, END.p1] = lookAtYawPitch(VIEW.pos, WINDOW_C); END.p1 += 0.08; padStart();
  });
}
function sunTick(dt) {
  ST.t += dt; const t = ST.t;
  const k = ease(t / 3.0); VIEW.k = 1; VIEW.yaw = END.y0 + wrapPi(END.y1 - END.y0) * k; VIEW.pitch = lerp(END.p0, END.p1, k);
  renderer.toneMappingExposure = EXPO * (1 + ease((t - 1) / 5) * 0.5); GRADE.uniforms.uWarm.value = ease((t - 0.5) / 4); SKY_U.uSun.value = ease((t - 0.5) / 5); BEAM.material.opacity = ease((t - 1) / 5) * 0.035;
  FADE.style.background = '#fff8ea'; FADE.style.opacity = String(ease((t - 3) / 4) * 0.32);
  if (t > 7.2) { ST.phase = 'credits'; ST.t = 0; startCredits(); }
}
// ---------- the credits (they never finish) ----------
const CREDITS = [
  ['h', 'SHADER COMPILATION FAILED'], ['gap'], ['p', 'Thank you for playing.'], ['gap'],
  ['r', 'Arthur Weller', 'You'], ['r', 'Dr. M. Lin', 'Herself'], ['r', 'Sarah', 'Waiting downstairs'], ['r', 'The nurses', 'Not present'], ['gap'],
  ['p', 'Memory Care Unit provided by'], ['p', 'KERNEL HEALTH SYSTEMS'], ['gap'],
  ['r', 'Sunlight', 'Approved'], ['r', 'Recovery', 'Approved'], ['r', 'Discharge', 'Approved'], ['r', 'Discharge', 'Approved'], ['r', 'Discharge', 'Approv'], ['gap'],
  ['p', 'No towers were harmed in the making of this memory.'], ['gap'], ['p', 'Rest now, Arthur.'],
];
let credCol = null, credY = 0;
function startCredits() {
  CRED.innerHTML = ''; credCol = document.createElement('div'); credCol.className = 'col'; CRED.appendChild(credCol);
  for (const c of CREDITS) {
    const d = document.createElement('div');
    if (c[0] === 'h') { d.innerHTML = '<h1></h1>'; d.firstChild.textContent = c[1]; }
    else if (c[0] === 'gap') d.className = 'gap';
    else if (c[0] === 'r') { d.className = 'r'; d.innerHTML = '<span></span><span></span>'; d.children[0].textContent = c[1]; d.children[1].textContent = c[2]; }
    else d.textContent = c[1];
    credCol.appendChild(d);
  }
  credY = innerHeight; credCol.style.top = credY + 'px'; CRED.style.display = 'block';
}
const FREEZE_AT = 17;
function creditsTick(dt) {
  ST.t += dt; const t = ST.t;
  FADE.style.opacity = String(0.32 - ease(t / 3) * 0.22); renderer.toneMappingExposure = EXPO * (1.5 - ease(t / 3) * 0.35);
  VIEW.pitch = END.p1 + Math.sin(t * 0.2) * 0.02; VIEW.yaw = END.y1 + Math.sin(t * 0.13) * 0.03;
  credY -= dt * 40; credCol.style.top = credY + 'px';
  if (t > FREEZE_AT) { ST.phase = 'freeze'; ST.t = 0; padBreak(); }
}
// ---------- it breaks ----------
function freezeTick(dt) {
  ST.t += dt; const t = ST.t;
  if (t < 1.35) {   // stuck: the text shakes and doubles, the picture jumps
    if (Math.random() < 0.5) credCol.style.transform = `translate(${(Math.random() - 0.5) * 30}px, ${(Math.random() - 0.5) * 14}px) skewX(${(Math.random() - 0.5) * 20}deg)`;
    credCol.style.textShadow = `${(Math.random() - 0.5) * 16}px 0 #f0f, ${(Math.random() - 0.5) * 16}px 0 #0ff`;
    FADE.style.background = Math.random() < 0.15 ? '#000' : '#fff8ea'; FADE.style.opacity = String(0.25 + Math.random() * 0.3);
    VIEW.roll = (Math.random() - 0.5) * 0.04; renderer.toneMappingExposure = EXPO * (1.4 + Math.random());
    return;
  }
  if (!GREYED) {   // the cut
    goGrey(); CRED.style.display = 'none'; FADE.style.opacity = '0'; renderer.toneMappingExposure = EXPO; VIEW.roll = 0;
    ERR.innerHTML = '<div class="big">shader compilation failed</div><div>ERROR: 0:407: \'cure\' : undeclared identifier<br>ERROR: 0:407: \'sunlight\' : no matching overloaded function found<br>ERROR: 0:413: \'discharge\' : l-value required<br>WARNING: falling back to untextured geometry</div>';
    ERR.style.display = 'flex'; SAVE.set('hospTwist', true); beep(55, 2.2, 0.12, 'sawtooth');
  }
  if (t > 5.4) {
    ERR.style.transition = 'opacity 1.5s'; ERR.style.opacity = '0'; setTimeout(() => { ERR.style.display = 'none'; ERR.style.opacity = '1'; ERR.style.transition = ''; }, 1600);
    errFromView();   // the overlay fades; the window stays, in the room
    obj('Take the ID card from Dr. Lin\'s desk');
    P.yaw = VIEW.yaw; P.pitch = VIEW.pitch; VIEW.k = 0; ST.phase = 'broken'; pages();
  }
}
// ---------- the error, left hanging in the air where it happened (user's idea, 2026-12-07) ----------
// When the overlay fades, the same window is there in the room, at the spot it covered, and it never goes. Seen from behind it reads the
// right way too (a second plane, turned round). Its pose is kept in the save (hospErr), so a reload past the twist finds it in the same place.
const ERRP = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const g = c.getContext('2d'), mono = "Consolas, 'Courier New', monospace";
  g.fillStyle = 'rgba(8,8,10,0.88)'; g.fillRect(0, 0, 1024, 400);
  g.fillStyle = '#ff3b30'; g.fillRect(0, 0, 1024, 42); g.strokeStyle = '#ff3b30'; g.lineWidth = 4; g.strokeRect(2, 2, 1020, 396);
  g.font = `bold 22px ${mono}`; g.fillStyle = '#1a0402'; g.textBaseline = 'middle'; g.fillText('KERNEL // shader compiler', 18, 22); g.textAlign = 'right'; g.fillText('[x]', 1006, 22); g.textAlign = 'left';
  g.textBaseline = 'top'; g.fillStyle = '#ff3b30'; g.font = `62px ${mono}`; g.fillText('shader compilation failed', 40, 72);
  g.fillStyle = '#ff5a4f'; g.font = `25px ${mono}`;
  ["ERROR: 0:407: 'cure' : undeclared identifier", "ERROR: 0:407: 'sunlight' : no matching overloaded function found", "ERROR: 0:413: 'discharge' : l-value required", 'WARNING: falling back to untextured geometry'].forEach((l, i) => g.fillText(l, 40, 178 + i * 48));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const G = new THREE.Group(), front = new THREE.Mesh(new THREE.PlaneGeometry(1, 400 / 1024), mat), back = new THREE.Mesh(front.geometry, mat);
  back.rotation.y = Math.PI; G.add(front, back); front.renderOrder = back.renderOrder = 6; G.visible = false; scene.add(G);
  G.traverse((o) => { o.userData.keep = true; o.userData.noAO = true; });
  return { G, mat, base: new THREE.Vector3(), t: 0, on: false, fade: 1 };
})();
function errHang(pos, quat, w, fadeIn) {
  ERRP.base.copy(pos); ERRP.G.position.copy(pos); ERRP.G.quaternion.copy(quat); ERRP.G.scale.setScalar(w);
  ERRP.G.visible = ERRP.on = true; ERRP.fade = fadeIn ? 0 : 1; ERRP.mat.opacity = ERRP.fade * 0.97;
}
function errFromView() {   // the overlay's own size and place on the screen, turned into a window in the room, 1.8 m in front of the eyes
  const d = 1.8, kids = [...ERR.children].map((e) => e.getBoundingClientRect()), wpx = Math.max(320, ...kids.map((r) => r.width));
  const w = clamp(wpx / innerHeight * 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fovEff || camera.fov) / 2), 0.9, 2.2);
  const dir = camera.getWorldDirection(new THREE.Vector3()), pos = camera.position.clone().addScaledVector(dir, d);
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(camera.rotation.x, camera.rotation.y, 0, 'YXZ'));
  errHang(pos, quat, w, true); SAVE.set('hospErr', { p: pos.toArray(), q: quat.toArray(), w });
}
function errRestore() {   // a reload past the twist: where it was left (or, from an older save, in front of the office window)
  const e = SAVE.get('hospErr');
  if (e && e.p && e.q) errHang(new THREE.Vector3().fromArray(e.p), new THREE.Quaternion().fromArray(e.q), e.w || 1.4, false);
  else errHang(new THREE.Vector3(37.5, 1.75, -4.6), new THREE.Quaternion(), 1.5, false);
}
function errTick(dt) {
  if (!ERRP.on) return; ERRP.t += dt; const t = ERRP.t;
  if (ERRP.fade < 1) { ERRP.fade = Math.min(1, ERRP.fade + dt / 1.5); ERRP.mat.opacity = ERRP.fade * 0.97; }
  ERRP.G.position.copy(ERRP.base); ERRP.G.position.y += Math.sin(t * 0.9) * 0.015;   // it hangs there, breathing a little
  if (Math.sin(t * 7.3) * Math.sin(t * 2.9) > 0.985) ERRP.G.translateX((Math.random() - 0.5) * 0.06);   // and now and then it jumps
}
// ---------- out: the computer behind 413 ----------
function upload() {
  ST.phase = 'upload'; ST.t = 0; P.vel.set(0, 0, 0); PROMPT.style.opacity = '0'; obj(null);
  VIEW.pos.set(P.pos.x, P.pos.y + EYE, P.pos.z); END.y0 = P.yaw; END.p0 = P.pitch;
  [END.y1, END.p1] = lookAtYawPitch(new THREE.Vector3(tx(70.0), 1.45, 0), new THREE.Vector3(tx(70.64), 1.05, 0));
  SAVE.set('hospDone', true); beep(440, 0.1, 0.05, 'square');
}
function uploadTick(dt) {
  ST.t += dt; const t = ST.t, k = ease(t / 1.6); VIEW.k = 1;
  VIEW.pos.set(lerp(P.pos.x, tx(70.05), k), lerp(P.pos.y + EYE, 1.38, k), lerp(P.pos.z, 0, k));
  VIEW.yaw = END.y0 + wrapPi(END.y1 - END.y0) * k; VIEW.pitch = lerp(END.p0, END.p1, k);
  const L = ['KERNEL // WARD 413', 'MAINTENANCE TERMINAL', ''];
  if (t > 1.0) L.push('> release anchor ALZHEIMER'); if (t > 1.8) L.push('  anchor released.'); if (t > 2.5) L.push('> upload --subject 413 --to REAL');
  const pct = t > 2.8 ? clamp((t - 2.8) / 4, 0, 1) : null; if (pct != null && pct >= 1) L.push('  done. wake up, Arthur.');
  UPBEAM.visible = t > 2.5; UPBEAM.material.opacity = pct != null ? 0.1 + pct * 0.75 : 0.1;
  if (Math.floor(t * 10) !== Math.floor((t - dt) * 10)) drawTerm(L, pct);
  if (t > 7.2) { FADE.style.background = '#fff'; FADE.style.opacity = String(ease((t - 7.2) / 1.6)); }
  if (t > 9.0 && !ST.left) { ST.left = true; FADE.style.background = '#000'; FADE.style.opacity = '1'; setTimeout(() => { (window.scfGo ? scfGo('blacktower.html') : (location.href = 'blacktower.html')); }, 800); }
}

/* ================= the G book ================= */
function pages() {
  if (!window.SCF_G) return;
  window.SCF_G.setPages(() => {
    const ps = [];
    if (!GREYED) {
      if (ST.hasFile || !ST.talkedLin) ps.push({ img: 'img/help-hosp-lin.jpg', cap: 'dr. lin', t: 'Dr. Lin', b: '' });
      else { if (!ST.hasKey) ps.push({ img: 'img/help-hosp-key.jpg', cap: 'the key', t: 'The key', b: '' }); ps.push({ img: 'img/help-hosp-records.jpg', cap: 'cabinet 405 - 408', t: 'Cabinet 405 - 408', b: '' }); }
    } else {
      if (!ST.hasCard) ps.push({ img: 'img/help-hosp-card.jpg', cap: 'the id card', t: 'The ID card', b: '' });
      if (!D413.open) ps.push({ img: 'img/help-hosp-413.jpg', cap: 'door 413', t: 'Door 413', b: '' });
    }
    return ps;
  });
}

/* ================= keys and the mouse ================= */
canvas.addEventListener('mousedown', () => { initAudio(); if (!READING && !KEYPAD) lockIt(); });
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', (e) => {
  if (!(ST.phase === 'play' || ST.phase === 'broken') || READING || KEYPAD) return;
  if (!locked() && !dragging) return;
  if (handMouse(e.movementX || 0, e.movementY || 0)) return;   // turning a thing held up close
  const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1);
  P.yaw -= (e.movementX || 0) * sk; P.pitch = clamp(P.pitch - (e.movementY || 0) * sk, -1.5, 1.5);
});
addEventListener('keydown', (e) => {
  initAudio();
  if (window.SCF_G && window.SCF_G.isOpen()) return;
  if (KEYPAD) {
    if (/^Digit\d$|^Numpad\d$/.test(e.code)) padKey(e.code.slice(-1));
    else if (e.key === 'Enter') padKey('OK'); else if (e.key === 'Backspace') { KEYPAD.v = KEYPAD.v.slice(0, -1); padShow((KEYPAD.v + '____').slice(0, 4)); }
    else if (e.key === 'Escape' || e.code === 'KeyE') { closePad(); if (e.code === 'KeyE') lockIt(); }
    e.preventDefault(); return;
  }
  if (READING) { if (e.code === 'KeyE' || e.key === 'Escape') { unread(); if (e.code === 'KeyE') lockIt(); } e.preventDefault(); return; }
  if (handKey(e)) { e.preventDefault(); return; }   // what you hold: look closer, take, switch
  keys[e.code] = true; if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat) {
    if (SAY && (ST.phase === 'talk' || ST.phase === 'intro' || SAY.then)) { nextLine(); return; }   // a talk that leads somewhere (Lin's first talk) is stepped through, never cut off
    if (AIM) { if (SAY) { SAY = null; SUB.style.opacity = '0'; } AIM.fn(); }
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; });

/* ================= starting ================= */
bake(); captureEnv();
if (/twist/.test(HASH) || /deep/.test(HASH) || SAVE.get('hospTwist')) {
  goGrey(); ST.gaveFile = true; ST.phase = 'broken'; DOORS.nOFF.open = true; ST.recOpen = true; DOORS.nREC.open = true; ST.hasKey = true; KEY.visible = false; errRestore(); obj('Take the ID card from Dr. Lin\'s desk');   // you have been through both doors already; the error still hangs in the office
  P.pos.set(37.6, 0, -3.0); P.yaw = 0; P.pitch = -0.05;
  if (/deep/.test(HASH)) { open413(); P.pos.set(38.6, 0, 0); P.yaw = -Math.PI / 2; }
  pages();
} else if (/nointro/.test(HASH)) { P.pos.copy(STAND.pos); P.yaw = STAND.yaw; toPlay(); }
else startIntro();
SAVE.set('scene', 'hospital');   // Continue on the main menu comes back here
// Picking up where you left off (js/resume.js): noted only as you leave the page, and only while you walk (never in the waking up, a talk
// that ends it, the credits or the upload). What the save does not keep does not hold on the way back: before the break the key and
// Records are not kept (you wait in the hall outside Records); after it Dr. Lin's card is not kept (you wait at door 413).
// A restore skips the waking up the way #nointro does. #twist / #deep starts never restore.
if (window.SCF_RESUME) {
  const R = window.SCF_RESUME, num = (v) => typeof v === 'number' && isFinite(v);
  R.provide(() => ((ST.phase === 'play' || ST.phase === 'broken') ? { key: 'hospital', x: P.pos.x, y: 0, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, grey: GREYED ? 1 : 0 } : null));
  const got = /twist|deep/.test(HASH) ? null : R.take(['hospital']), r = got && got.rec;
  if (r && num(r.x) && num(r.z)) {
    const inR = (x0, x1, z0, z1) => r.x > x0 && r.x < x1 && r.z > z0 && r.z < z1;
    const hall = inR(0.3, CX1 - 0.3, -CZ - 0.05, CZ + 0.05), w407 = inR(15.3, 19.7, -RZ + 0.3, -CZ), rec = inR(30.3, 34.7, -RZ + 0.3, -CZ);
    const office = inR(35.3, 39.7, -RZ + 0.3, -CZ), south = inR(30.3, 39.7, CZ, RZ - 0.3);
    let x = r.x, z = r.z, yaw = num(r.yaw) ? r.yaw : 0;
    if (r.x >= CX1 - 0.3 && r.x < 200 && Math.abs(r.z) < 40) { x = 38.6; z = 0; yaw = -Math.PI / 2; }   // at or past 413: the card was not kept
    else if (rec && !ST.recOpen) { x = 34; z = -0.9; yaw = 0; }                                         // Records is locked again
    else if (office) DOORS.nOFF.open = true;                                                            // (a knock opens it anyway)
    else if (!(hall || w407 || rec || south)) { x = STAND.pos.x; z = STAND.pos.z; yaw = STAND.yaw; }
    P.pos.set(x, 0, z); P.yaw = yaw; P.pitch = num(r.pitch) ? clamp(r.pitch, -1.5, 1.5) : 0; P.vel.set(0, 0, 0);
    if (ST.phase === 'intro') { SAY = null; SUB.style.opacity = '0'; VIEW.k = 0; LIDS.style.display = 'none'; toPlay(); }
  }
}
if (ST.phase !== 'intro') setTimeout(achWake, 3000);   // (#nointro, #twist, a save past the twist: no eyelids, the achievement anyway)

/* ================= what you carry: in your hand, in the bar, and up close ================= */
// (user, 2026-12-08) things were picked up before you could see them. Now a drawer slides out first; whatever you pick up comes up to your
// face and turns slowly, with its name and what it is (E takes it, R reads the file), then goes into your hand and into the bar at the
// bottom left (mouse wheel or 1-3 to switch, I to look at it again). Using a thing is shown: the key turns, the card is swiped, the file is
// handed over. The hand is its own little scene drawn over the picture, so it never sinks into a wall. (Not js/equip.js: that one is the
// save's carried things and would follow you out of the hospital.)
function fileModel() {
  const T = fileModel.tex || (fileModel.tex = {
    cover: canvasTex(620, 470, (g, w, h) => {
      g.fillStyle = '#dcc690'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${70 + Math.random() * 40},30,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(80,60,20,.25)'; g.lineWidth = 2; g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = '#3c3322'; g.textBaseline = 'top'; g.font = "600 22px 'Segoe UI', Arial, sans-serif"; g.fillText('LUCID CARE  ·  MEMORY CARE UNIT, 4F', 40, 40);
      g.font = "700 46px 'Segoe UI', Arial, sans-serif"; g.fillText('PATIENT FILE', 40, 86);
      g.fillStyle = '#f6f1e2'; g.fillRect(40, 170, 360, 120); g.strokeStyle = '#8c7a52'; g.strokeRect(40, 170, 360, 120);
      g.fillStyle = '#26241f'; g.font = "600 30px 'Courier New', monospace"; g.fillText('WELLER, Arthur', 56, 186); g.fillText('WARD 407', 56, 226);
      g.font = "500 20px 'Courier New', monospace"; g.fillText('S-0417', 300, 232);
      g.save(); g.translate(470, 350); g.rotate(-0.18); g.strokeStyle = 'rgba(178,34,34,.75)'; g.lineWidth = 5; g.strokeRect(-120, -34, 240, 68); g.fillStyle = 'rgba(178,34,34,.75)'; g.font = "800 34px 'Segoe UI', Arial, sans-serif"; g.textAlign = 'center'; g.fillText('CONFIDENTIAL', 0, -18); g.restore();
      g.strokeStyle = 'rgba(110,70,30,.18)'; g.lineWidth = 9; g.beginPath(); g.arc(150, 380, 46, 0.4, 5.6); g.stroke();   // a coffee ring
    }),
    tab: textTex([['WELLER, A.', 64, '700']], { w: 256, h: 96, top: 14, bg: '#f4ead2' }),
    edge: canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, w, h); for (let y = 2; y < h; y += 3) { g.fillStyle = `rgba(120,120,110,${0.25 + Math.random() * 0.3})`; g.fillRect(0, y, w, 1); } }),
  });
  const g = new THREE.Group(), man = std({ color: 0xd8c08a, roughness: 0.9 }), coverM = std({ map: T.cover, roughness: 0.85 }), paperE = std({ map: T.edge, roughness: 0.9 }), paperW = std({ color: 0xf4f2ea, roughness: 0.9 });
  const W = 0.31, Hh = 0.235;
  const front = new THREE.Mesh(new THREE.BoxGeometry(W, 0.0016, Hh), [man, man, coverM, man, man, man]); front.position.y = 0.0062; g.add(front);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, 0.0016, Hh), man); back.position.y = -0.0062; g.add(back);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(W - 0.012, 0.0105, Hh - 0.01), [paperE, paperE, paperW, paperW, paperE, paperE]); pages.position.set(0.002, 0, 0.003); g.add(pages);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.0018, 0.026), [man, man, std({ map: T.tab, roughness: 0.8 }), man, man, man]); tab.position.set(-0.08, 0.0062, -Hh / 2 - 0.012); g.add(tab);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.dyn = true; } });
  return g;
}
const VM = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 20) }; VM.cam.userData.fovUser = false; VM.cam.updateProjectionMatrix();   // held items keep their own view
const VM_HEMI = new THREE.HemisphereLight(0xfff4e6, 0x505660, 1.8); VM.scene.add(VM_HEMI);
const VM_SUN = new THREE.DirectionalLight(0xffffff, 3.0); VM_SUN.position.set(-0.7, 1.1, 0.9); VM.scene.add(VM_SUN);
const VM_BACK = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
VM_BACK.position.z = -1; VM_BACK.renderOrder = -1; VM_BACK.visible = false; VM.scene.add(VM_BACK);
addEventListener('resize', () => { VM.cam.aspect = innerWidth / innerHeight; VM.cam.updateProjectionMatrix(); });
const SVG = {   // line icons in the carried-things bar's look (js/equip.js, the final boss fight's slots): 40 x 40, stroked in currentColor
  key: '<circle cx="11" cy="20" r="6"/><path d="M17 20h18M29 20v5M33 20v4"/><path d="M7.5 25.5l-3 6.5 5 2 2.5-6" opacity=".55"/>',
  file: '<path d="M5 11h11l3 3h16v19H5z"/><path d="M10 21h12M10 26h8" opacity=".55"/><path d="M27 27l5-2" opacity=".55"/>',
  card: '<rect x="5" y="10" width="30" height="21" rx="2"/><path d="M5 15h30"/><rect x="9" y="19" width="7" height="8"/><path d="M20 21h11M20 25h8" opacity=".55"/>',
};
const IT = {
  key: { name: 'Records key', desc: 'A small brass key on a paper tag: RECORDS.', d: 0.27, look: [1.25, 0, 0], hand: { p: [0.17, -0.15, -0.42], e: [1.0, 0.55, -0.35] } },
  file: { name: 'Your file', desc: 'WELLER, Arthur. Ward 407. Heavier than a file should be.', d: 0.56, look: [1.45, 0, 0], hand: { p: [0.24, -0.29, -0.76], e: [1.1, -0.3, 0.12] }, read: () => read(...TXT.file) },
  card: { name: "Dr. Lin's ID card", desc: 'Dr. M. Lin. Attending. Access: all wards. Under the print, in grey: ACCESS 413.', d: 0.25, look: [1.3, 0, 0], hand: { p: [0.16, -0.14, -0.4], e: [1.05, 0.4, -0.25] } },
};
for (const id in IT) {
  const it = IT[id], g = new THREE.Group(); g.visible = false; VM.scene.add(g); it.g = g;
  const m = id === 'key' ? KEY.clone(true) : id === 'card' ? IDCARD.clone(true) : fileModel();
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.visible = true; g.add(m);
  if (id === 'card') m.remove(m.children[1]);   // (no lanyard in your hand: just the card)
  const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); m.position.copy(c).negate();   // turn about its middle
  m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
}
const HD = { inv: [], cur: null, mode: 'idle', id: null, k: 0, lower: 1, rx: 0, ry: 0, lt: 0, sx: 0, sy: 0, back: 0, hidden: false, take: null, from: null, use: null };
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _q2 = new THREE.Quaternion(), _p2 = new THREE.Vector3();
function handPose(id, outP, outQ) {
  const h = IT[id].hand, mv = clamp(Math.hypot(P.vel.x, P.vel.z) / 2, 0, 1), b = P.bob * Math.PI * 2 / 1.4;
  outP.set(h.p[0] + Math.sin(b * 0.5) * 0.008 * mv - HD.sx * 0.015, h.p[1] - Math.abs(Math.cos(b * 0.5)) * 0.007 * mv - HD.lower * 0.32 + HD.sy * 0.012, h.p[2]);
  outQ.setFromEuler(_e.set(h.e[0], h.e[1], h.e[2]));
}
function lookPose(id, outP, outQ) {
  const it = IT[id]; outP.set(0, 0.005, -it.d);
  outQ.setFromEuler(_e.set(it.look[0] + HD.rx, it.look[1] + HD.ry + Math.sin(HD.lt * 0.7) * 0.22, it.look[2]));
}
const lookish = () => HD.mode === 'fly' || HD.mode === 'look' || HD.mode === 'view' || HD.mode === 'unview' || HD.mode === 'stow';
// pick something up out of the world: it lifts and flies to your face
function pickup(id, obj3d, onTaken) {
  P.vel.set(0, 0, 0); camera.updateMatrixWorld();
  const box3 = new THREE.Box3().setFromObject(obj3d), c = box3.getCenter(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse);
  const k = Math.tan(THREE.MathUtils.degToRad(VM.cam.fov / 2)) / Math.tan(THREE.MathUtils.degToRad((camera.fovEff || camera.fov) / 2));
  const q0 = camera.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(obj3d.getWorldQuaternion(new THREE.Quaternion()));
  HD.from = { p: new THREE.Vector3(c.x * k, c.y * k, c.z), q: q0, s: k };
  obj3d.visible = false; HD.id = id; HD.take = onTaken || null; HD.mode = 'fly'; HD.rx = HD.ry = 0; HD.lt = 0;
  noise(0.12, 'highpass', 2600, 0.6, 0.05);
  tween(0.6, (t) => { HD.k = ease(t); }, () => { HD.mode = 'look'; insp(); });
}
function takeIt() {   // E on something just picked up: into your hand and into the bar
  if (HD.mode !== 'look' && HD.mode !== 'view') return;
  const id = HD.id, viewing = HD.mode === 'view' || HD.viewing;
  lookPose(id, _p, _q); HD.from = { p: _p.clone(), q: _q.clone(), s: 1 }; HD.mode = viewing ? 'unview' : 'stow'; insp();
  if (!viewing) { if (!HD.inv.includes(id)) HD.inv.push(id); HD.cur = id; HD.lower = 0; bar(true); beep(880, 0.06, 0.04); }
  tween(0.38, (t) => { HD.k = ease(t); }, () => { HD.mode = 'idle'; HD.viewing = false; const f = HD.take; HD.take = null; if (!viewing && f) f(); });
}
function viewHeld() {   // I: look at what is in your hand again
  if (HD.mode !== 'idle' || !HD.cur) { if (!HD.inv.length) say([[null, 'Your pockets are empty.']]); return; }
  P.vel.set(0, 0, 0); handPose(HD.cur, _p, _q); HD.from = { p: _p.clone(), q: _q.clone(), s: 1 }; HD.id = HD.cur; HD.mode = 'view'; HD.viewing = true; HD.rx = HD.ry = 0; HD.lt = 0;
  HD.k = 0; tween(0.35, (t) => { HD.k = ease(t); }, () => { if (HD.mode === 'view') insp(); });
  insp();
}
// use a thing in your hand (switching to it first): 'turn' (a key in a lock), 'swipe' (a card), 'give' (the file, to Dr. Lin)
function useItem(id, how, done) {
  P.vel.set(0, 0, 0); HD.cur = id; HD.id = id; HD.mode = 'use'; bar(); const raised = HD.lower < 0.5; HD.lower = 0;
  handPose(id, _p, _q); const p0 = _p.clone(), q0 = _q.clone(); if (!raised) p0.y -= 0.25;
  const fwd = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), qa = new THREE.Quaternion();
  if (how === 'turn') {
    const pA = new THREE.Vector3(0.02, -0.05, -0.32), qA = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    tween(0.5, (t) => { const k = ease(t); HD.use = { p: p0.clone().lerp(pA, k), q: q0.clone().slerp(qA, k) }; }, () => {
      noise(0.08, 'bandpass', 2200, 4, 0.06);
      tween(0.4, (t) => { const k = ease(t); qa.setFromAxisAngle(new THREE.Vector3(0, 0, -1), k * Math.PI / 2); HD.use = { p: new THREE.Vector3(0.02, -0.05, -0.34 - k * 0.01), q: qa.clone().multiply(qA) }; }, () => {
        noise(0.12, 'lowpass', 900, 2, 0.12);
        tween(0.25, () => {}, () => { HD.inv = HD.inv.filter((x) => x !== id); HD.cur = HD.inv[HD.inv.length - 1] || null; HD.lower = 1; HD.mode = 'idle'; HD.use = null; bar(); done && done(); });
      });
    });
  } else if (how === 'swipe') {
    const pA = new THREE.Vector3(0.012, 0.035, -0.3), pB = new THREE.Vector3(0.012, -0.075, -0.3), qA = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.25, Math.PI / 2));   // stood on its edge, through the slot
    tween(0.45, (t) => { const k = ease(t); HD.use = { p: p0.clone().lerp(pA, k), q: q0.clone().slerp(qA, k) }; }, () => {
      tween(0.2, (t) => { HD.use = { p: pA.clone().lerp(pB, t * t), q: qA }; }, () => {
        done && done();
        tween(0.45, (t) => { const k = ease(t); HD.use = { p: pB.clone().lerp(p0, k), q: qA.clone().slerp(q0, k) }; }, () => { HD.mode = 'idle'; HD.use = null; });
      });
    });
  } else {   // give
    const pA = new THREE.Vector3(0.0, -0.06, -0.55), qA = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.2, 0, 0));
    tween(0.6, (t) => { const k = ease(t); HD.use = { p: p0.clone().lerp(pA, k), q: q0.clone().slerp(qA, k) }; }, () => {
      noise(0.15, 'highpass', 2400, 0.6, 0.05);
      tween(0.35, (t) => { HD.use = { p: pA.clone().add(new THREE.Vector3(0, 0.02 * t, -0.5 * ease(t))), q: qA, s: 1 - t }; }, () => {
        HD.inv = HD.inv.filter((x) => x !== id); HD.cur = HD.inv[HD.inv.length - 1] || null; HD.lower = 1; HD.mode = 'idle'; HD.use = null; bar(); done && done();
      });
    });
  }
}
function slideDrawer(D, open, done) {
  const a = open ? 0 : 0.42, b = open ? 0.42 : 0;
  if (open) { HD.mode = 'busy'; P.vel.set(0, 0, 0); }
  noise(open ? 0.6 : 0.45, 'bandpass', open ? 900 : 700, 1.2, 0.08); setTimeout(() => noise(0.06, 'lowpass', 400, 1, 0.12), (open ? 0.6 : 0.45) * 1000);
  tween(open ? 0.65 : 0.5, (t) => { D.g.position.z = D.z0 + lerp(a, b, ease(t)); }, () => { if (open && HD.mode === 'busy') HD.mode = 'idle'; done && done(); });
}
function cycleHeld(d) { if (HD.mode !== 'idle' || HD.inv.length < 2) return; const i = HD.inv.indexOf(HD.cur); HD.cur = HD.inv[(i + d + HD.inv.length) % HD.inv.length]; HD.lower = 1; bar(true); beep(660, 0.04, 0.03); }
function selectHeld(n) { if (HD.mode !== 'idle' || !HD.inv[n] || HD.inv[n] === HD.cur) return; HD.cur = HD.inv[n]; HD.lower = 1; bar(true); beep(660, 0.04, 0.03); }
// on screen: the bar (bottom right, in the final boss fight's look) and the words under a thing held up close
const BAR = el('hbar'), INSP = el('hinsp');
function bar(pop) {
  if (!HD.inv.length) { BAR.innerHTML = ''; BAR.style.opacity = '0'; return; }
  BAR.innerHTML = (HD.cur ? '<div class="lab">' + IT[HD.cur].name + '<b class="kb" title="Look closer">I</b></div>' : '')
    + '<div class="row">' + HD.inv.map((id, n) => '<div class="it' + (id === HD.cur ? ' on' : '') + '"><b class="key">' + (n + 1) + '</b><svg width="34" height="34" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + SVG[id] + '</svg></div>').join('') + '</div>';   // lower right, like every level's bar
  if (pop) { BAR.classList.remove('pop'); void BAR.offsetWidth; BAR.classList.add('pop'); }
}
function insp() {
  const on = HD.mode === 'look' || HD.mode === 'view' && HD.k >= 1;
  if (!on) { INSP.style.opacity = '0'; return; }
  const it = IT[HD.id], taking = !HD.viewing;
  INSP.innerHTML = '<b>' + it.name + '</b><p>' + it.desc + '</p><div>' + (taking ? '<span><kbd>E</kbd>Take</span>' : '<span><kbd>I</kbd>Put away</span>') + (it.read ? '<span><kbd>R</kbd>Read</span>' : '') + '<span class="m">Move the mouse to turn it</span></div>';
  INSP.style.opacity = '1';
}
function handKey(e) {   // true when the key was for the hand
  if (HD.mode === 'look' || HD.mode === 'view') {
    if (e.repeat) return true;
    if (e.code === 'KeyR' && IT[HD.id].read) { IT[HD.id].read(); return true; }
    if (HD.viewing ? (e.code === 'KeyI' || e.code === 'KeyE' || e.key === 'Escape') : (e.code === 'KeyE' || e.key === 'Escape' || e.code === 'KeyI')) { takeIt(); return true; }
    return true;
  }
  if (HD.mode !== 'idle') return true;
  if (!(ST.phase === 'play' || ST.phase === 'broken')) return false;
  if (e.code === 'KeyI' && !e.repeat) { viewHeld(); return true; }
  const n = /^Digit([1-3])$/.exec(e.code); if (n) { selectHeld(+n[1] - 1); return true; }
  return false;
}
addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) < 4 || !(ST.phase === 'play' || ST.phase === 'broken')) return; const t = performance.now(); if (t - (HD.wheelAt || 0) < 220) { HD.wheelAt = t; return; } HD.wheelAt = t; cycleHeld(e.deltaY > 0 ? 1 : -1); }, { passive: true });
function handMouse(dx, dy) {   // true when the mouse turns the thing in your hands instead of your head
  if (HD.mode === 'look' || HD.mode === 'view') { HD.ry += dx * 0.006; HD.rx = clamp(HD.rx + dy * 0.006, -1.3, 1.3); return true; }
  if (HD.mode !== 'idle') return true;
  HD.sx = clamp(HD.sx + dx * 0.02, -1, 1); HD.sy = clamp(HD.sy + dy * 0.02, -1, 1); return false;
}
// a little clock for the in-between motions
const TW = [];
function tween(dur, f, done) { const t = { t: 0, dur, f, done }; TW.push(t); f(0); return t; }
function twTick(dt) { for (let i = 0; i < TW.length; i++) { const t = TW[i]; t.t += dt; const k = Math.min(1, t.t / t.dur); t.f(k); if (k >= 1) { TW.splice(i--, 1); if (t.done) t.done(); } } }
function vmTick(dt) {
  HD.lt += dt; HD.sx *= Math.exp(-dt * 6); HD.sy *= Math.exp(-dt * 6);
  const show = (ST.phase === 'play' || ST.phase === 'broken') && !HD.hidden;
  HD.back += ((lookish() && HD.mode !== 'stow' && HD.mode !== 'unview' ? 0.68 : 0) - HD.back) * Math.min(1, dt * 7);
  VM_BACK.material.opacity = HD.back; VM_BACK.visible = HD.back > 0.01;
  VM_HEMI.intensity = GREYED ? 1.1 : 1.8; VM_SUN.intensity = GREYED ? 2.0 : 3.0; VM.scene.environment = scene.environment;
  if (HD.mode === 'idle' || HD.mode === 'busy') HD.lower += ((show && HD.cur ? 0 : 1) - HD.lower) * Math.min(1, dt * 9);
  BAR.style.opacity = show && HD.inv.length ? '1' : '0';
  for (const id in IT) IT[id].g.visible = false;
  const id = HD.mode === 'idle' || HD.mode === 'busy' ? (HD.lower < 0.98 ? HD.cur : null) : HD.id;
  if (!id) return;
  const g = IT[id].g; g.visible = true; let s = 1;
  if (HD.mode === 'idle' || HD.mode === 'busy') handPose(id, _p, _q);
  else if (HD.mode === 'look' || HD.mode === 'view' && HD.k >= 1) lookPose(id, _p, _q);
  else if (HD.mode === 'use') { if (HD.use) { _p.copy(HD.use.p); _q.copy(HD.use.q); s = HD.use.s == null ? 1 : HD.use.s; } else handPose(id, _p, _q); }
  else {   // fly / view (towards the face), stow / unview (to the hand)
    if (HD.mode === 'fly' || HD.mode === 'view') lookPose(id, _p2, _q2); else handPose(id, _p2, _q2);
    _p.copy(HD.from.p).lerp(_p2, HD.k); _q.copy(HD.from.q).slerp(_q2, HD.k); s = lerp(HD.from.s, 1, HD.k);
    if (HD.mode === 'fly') _p.y += Math.sin(HD.k * Math.PI) * 0.06;   // up out of the drawer, off the bed
  }
  g.position.copy(_p); g.quaternion.copy(_q); g.scale.setScalar(Math.max(0.001, s));
  if (HD.mode === 'view' && HD.k >= 1 && INSP.style.opacity === '0') insp();
}
function vmRender() {
  let any = VM_BACK.visible; for (const id in IT) any = any || IT[id].g.visible; if (!any) return;
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(VM.scene, VM.cam); renderer.autoClear = true;
}

/* ================= warm-up: every shader built before you can move ================= */
// The first time a material is drawn in a new situation the graphics driver builds its shader, and the frame stalls (on Windows, under
// Direct3D, for a long time). Here every situation this chapter can reach is built once, behind the game's loading screen (loading.js
// holds until this is done): the 413 flicker (grey on a clean ward), the grey world after the freeze (no environment light, no fog, the
// ID card unlit), and the grey world with the lights behind 413 on. Each state is set up, compiled at once and put straight back.
async function prewarm() {
  const R = renderer, jobs = [];
  for (const t of (() => { const set = new Set(); [scene, VM.scene].forEach((S) => S.traverse((o) => { const ms = (o.material ? [].concat(o.material) : []).concat(o.userData.greyMat || [], o.userData.cleanMat || []); for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) set.add(v); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) set.add(v); } } })); return set; })()) { try { R.initTexture(t); } catch (e) {} }
  const env = scene.environment, fog = scene.fog, dv = DEEP.visible, Lv = DEEP_L.map((L) => L.visible), slab = D413.slab.material, wasBasic = !!IDCARD.userData.basic;
  const swapped = [];
  world.traverse((o) => { if (!o.isMesh || o.userData.keep || o === BEAM) return; if (o.material && o.material.visible === false) return; swapped.push([o, o.material]); });
  const target = R.getRenderTarget(); R.setRenderTarget(composer.readBuffer);   // (the scene is drawn into the composer's buffer: no tone mapping in its shaders)
  const compile = () => jobs.push(R.compileAsync ? R.compileAsync(scene, camera) : Promise.resolve(R.compile(scene, camera)));
  try {
    compile();                                                        // the ward as it is, all of it (not only what the first frames happen to look at)
    for (const [o] of swapped) o.material = o.userData.greyMat || GREY;
    compile();                                                        // the flicker: grey pieces in the clean, lit ward
    D413.slab.material = D413.mat; IDCARD.userData.toBasic(true); scene.environment = null; scene.fog = null; DEEP.visible = true;
    for (const on of [false, true]) { for (const L of DEEP_L) L.visible = on; compile(); }   // after the freeze, then with 413's lights
    R.setRenderTarget(null); VM.scene.environment = env; jobs.push(R.compileAsync ? R.compileAsync(VM.scene, VM.cam) : Promise.resolve(R.compile(VM.scene, VM.cam)));   // what you hold (drawn straight to the screen)
    VM.scene.environment = null; jobs.push(R.compileAsync ? R.compileAsync(VM.scene, VM.cam) : Promise.resolve(R.compile(VM.scene, VM.cam)));
  } finally {
    for (const [o, m] of swapped) o.material = m;
    D413.slab.material = slab; IDCARD.userData.toBasic(wasBasic); scene.environment = env; scene.fog = fog; DEEP.visible = dv; DEEP_L.forEach((L, i) => { L.visible = Lv[i]; });
    R.setRenderTarget(target);
  }
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 15000))]);
}
{ const w = prewarm().catch((e) => console.warn('hospital warm-up', e)); if (window.SCF_LOADING) SCF_LOADING.hold(w); window.__warm = w; w.then(() => { window.__warmDone = true; }); }

/* ================= the loop ================= */
canvas.style.display = 'block';
let last = -1, flickT = 1, flickOn = false, TS = 1;
function frame(now) {
  requestAnimationFrame(frame);
  if (last < 0) last = now; const dt = clamp((now - last) / 1000, 0, 1 / 20) * TS; last = now;
  const paused = !!(window.SCF_G && window.SCF_G.isOpen());
  GREY_U.uTime.value += dt;
  if (!paused) {
    sayTick(dt);
    if (ST.phase === 'intro') introTick(dt);
    else if (ST.phase === 'rise') riseTick(dt);
    else if (ST.phase === 'play' || ST.phase === 'broken') { if (!READING && !KEYPAD && HD.mode === 'idle') step(dt); }
    else if (ST.phase === 'sun') sunTick(dt);
    else if (ST.phase === 'credits') creditsTick(dt);
    else if (ST.phase === 'freeze') freezeTick(dt);
    else if (ST.phase === 'upload') uploadTick(dt);
    for (const id in DOORS) DOORS[id].tick(dt);
    twTick(dt); vmTick(dt);
  }
  // Ward 413, before: the one thing in the hospital that does not hold together. Now and then it drops to grey for an instant.
  if (!GREYED) {
    if ((flickT -= dt) < 0) {
      flickOn = !flickOn; flickT = flickOn ? 0.04 + Math.random() * 0.16 : 0.3 + Math.random() * 2.2;
      D413.slab.material = flickOn ? GREY : D413.mat; D413.plate.visible = !flickOn; SIGN413.material = flickOn ? SIGN413.userData.greyMat : SIGN413.userData.cleanMat || SIGN413.material;
      if (!SIGN413.userData.cleanMat && !flickOn) SIGN413.userData.cleanMat = SIGN413.material;
      if (flickOn && P.pos.x > 30) noise(0.05, 'bandpass', 4000, 3, 0.03);   // a click, no voice (user: glitch sounds ok, no voices)
    }
  } else { D413.slab.material = D413.mat; D413.plate.visible = true; }
  // Dr. Lin breathes, and looks at you; once it breaks, she stops mid-gesture, arms out
  if (!LIN.frozen) { LIN.t += dt; LIN.body.scale.y = 1 + Math.sin(LIN.t * 1.6) * 0.006; const dx = camera.position.x - LIN.g.position.x, dz = camera.position.z - LIN.g.position.z; const want = Math.atan2(dx, dz); LIN.g.rotation.y += wrapPi(want - LIN.g.rotation.y) * Math.min(1, dt * 2); LIN.head.rotation.x = -Math.atan2(camera.position.y - 1.72, Math.hypot(dx, dz)) * 0.8; LIN.head.rotation.z = Math.sin(LIN.t * 0.7) * 0.04; LIN.rec.visible = Math.sin(LIN.t * 4) > -0.3; }
  else { LIN.aL.rotation.set(0, 0, -Math.PI / 2); LIN.aR.rotation.set(0, 0, Math.PI / 2); LIN.body.scale.y = 1; LIN.head.rotation.set(0.12, 0, 0.18); }
  if (hum && AC) { hum.gain.value = GREYED ? 0.02 : 0.012; air.gain.value = GREYED ? 0.015 : 0.05; }
  for (const L of DEEP_L) L.visible = P.pos.x > 38.5 || D413.t > 0.01;   // (no light through the wall before 413 opens)
  GRADE.uniforms.uTime.value = GREY_U.uTime.value; aeroTick(dt); errTick(dt);
  placeCamera(); aimTick();
  DOT.style.opacity = (ST.phase === 'play' || ST.phase === 'broken') && !READING && !KEYPAD && HD.mode === 'idle' ? '1' : '0';
  composer.render(); vmRender();
}
requestAnimationFrame(frame);
// a handle for testing from the console
window.__hosp = { ST, P, camera, DOORS, goGrey, LIN, fakeEnding, upload, renderer, scene, HD,
  tp(x, z, yaw, pitch) { P.pos.set(x, 0, z); P.yaw = yaw || 0; P.pitch = pitch || 0; P.vel.set(0, 0, 0); },
  skipIntro() { SAY = null; SUB.style.opacity = '0'; VIEW.k = 0; LIDS.style.display = 'none'; P.pos.copy(STAND.pos); P.yaw = STAND.yaw; toPlay(); },
  give() { ST.hasFile = true; }, open413, speed(k) { TS = k; } };
