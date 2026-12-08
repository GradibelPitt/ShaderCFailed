// The hospital. Between the old computer (js/pcos.js: the upload) and the Black Tower (blacktower.html).
// He uploads, and wakes... in a hospital bed. Memory Care, fourth floor. The cleanest, most perfect place in the game: nothing flickers,
// nothing is missing, the sun comes in through the windows. Only one door at the end of the hall, Ward 413, does not hold together.
// Dr. Lin wants one last memory exercise before she signs his discharge: fetch your own file from Records (the door code is on your chart).
// Bring it to her and she tells you that you are cured, the towers and the rain were the illness, and the credits roll in the sunlight.
// Halfway through they stop. "shader compilation failed". The hospital drops to its grey model, and what the papers really say shows through:
// the file on her desk, the drawer marked 413, the chart on the bed (the real date: the code for 413). Behind 413: the real ward, red and
// dark, the sleepers, and at the far end a computer. Upload through it, and he wakes in the tower.
// Always first person: the intro, the ending and the credits only ever turn your head.
// #nointro: start standing in 407.  #twist: start after the credits broke (also when the save has hospTwist).  #deep: start at door 413, open.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(407);
const HASH = location.hash || '';
const SAVE = window.SCF_SAVE || { get: () => null, set() {} };

/* ================= renderer ================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const pickPR = () => Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 1200); camera.rotation.order = 'YXZ';
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.6, 0.92); composer.addPass(bloom);
composer.addPass(new OutputPass());
addEventListener('resize', () => {
  renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

/* ================= textures drawn in code ================= */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const TEX = {
  // vinyl floor: two 0.6 m tiles a side, pale and speckled (one texture = 1.2 m)
  floor: canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#d8d3c8'; g.fillRect(0, 0, w, h);
    const r = mulberry32(3); for (let i = 0; i < 9000; i++) { const v = 150 + r() * 90 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 10},${0.25 + r() * 0.35})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 4; i++) { const x = (i % 2) * 256, y = (i >> 1) * 256; g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.05})`; g.fillRect(x, y, 256, 256); }
    g.strokeStyle = 'rgba(120,112,100,0.45)'; g.lineWidth = 2; for (const p of [0, 256]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, true),
  // acoustic ceiling tiles, 0.6 m
  ceil: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f2f1ee'; g.fillRect(0, 0, w, h);
    const r = mulberry32(5); for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(150,150,145,${0.15 + r() * 0.3})`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
    g.strokeStyle = '#c9c7c2'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, true),
  wood: canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#b48a5a'; g.fillRect(0, 0, w, h);
    const r = mulberry32(9); for (let i = 0; i < 160; i++) { const x = r() * w; g.strokeStyle = `rgba(${90 + r() * 40 | 0},${60 + r() * 30 | 0},${30 + r() * 20 | 0},${0.15 + r() * 0.25})`; g.lineWidth = 0.5 + r() * 2; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 8 - 4, h * 0.3, x + r() * 8 - 4, h * 0.7, x + r() * 6 - 3, h); g.stroke(); }
  }),
};
function tiled(tex, w, d, size) { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(w / size, d / size); return t; }
// a sign or a printed page, in the hospital's own clean look
function textTex(lines, o = {}) {
  const W = o.w || 512, Hh = o.h || 256;
  return canvasTex(W, Hh, (g, w, h) => {
    g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, w, h);
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); }
    g.fillStyle = o.fg || '#1d2a33'; g.textBaseline = 'top'; g.textAlign = o.align || 'center';
    let y = o.top != null ? o.top : 18;
    for (const L of lines) {
      const [txt, size, weight, col] = Array.isArray(L) ? L : [L, o.size || 34, o.weight || '600', null];
      g.font = `${weight || '600'} ${size}px ${o.font || "'Segoe UI', Helvetica, Arial, sans-serif"}`; if (col) g.fillStyle = col; else g.fillStyle = o.fg || '#1d2a33';
      g.fillText(txt, o.align === 'left' ? (o.pad || 22) : w / 2, y); y += size * 1.28;
    }
  });
}

/* ================= materials ================= */
const std = (o) => new THREE.MeshStandardMaterial(o);
const M = {
  wall: std({ color: 0xf1efe9, roughness: 0.88 }),
  band: std({ color: 0xb7d2c8, roughness: 0.8 }),                    // the pale mint low on the corridor walls
  skirt: std({ color: 0x6f7a7c, roughness: 0.6 }),
  rail: std({ color: 0xc9a77a, roughness: 0.45, map: TEX.wood }),
  door: std({ color: 0xffffff, roughness: 0.55, map: TEX.wood }),
  frame: std({ color: 0xdcdcd8, roughness: 0.5, metalness: 0.2 }),
  metal: std({ color: 0xc4c8cc, roughness: 0.32, metalness: 0.75 }),
  darkMetal: std({ color: 0x3b3f44, roughness: 0.45, metalness: 0.6 }),
  white: std({ color: 0xfbfbfa, roughness: 0.7 }),
  sheet: std({ color: 0xf6f6f4, roughness: 0.95 }),
  blanket: std({ color: 0x9db6d4, roughness: 0.95 }),
  cabinet: std({ color: 0xd9dcdf, roughness: 0.4, metalness: 0.35 }),
  counter: std({ color: 0xe9e4da, roughness: 0.5 }),
  desk: std({ color: 0xffffff, roughness: 0.5, map: TEX.wood }),
  plastic: std({ color: 0x2b2f33, roughness: 0.5 }),
  screen: std({ color: 0x0b0f12, roughness: 0.2, emissive: 0x18303a, emissiveIntensity: 0.6 }),
  plant: std({ color: 0x4f7d45, roughness: 0.9 }),
  pot: std({ color: 0xe6e0d4, roughness: 0.7 }),
  chair: std({ color: 0x7fa39a, roughness: 0.8 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffffff }),                  // the ceiling light panels (bloom makes them glow)
  coat: std({ color: 0xf7f7f5, roughness: 0.85 }),
  skin: std({ color: 0xd9a988, roughness: 0.75 }),
  hair: std({ color: 0x1d1714, roughness: 0.8 }),
  trouser: std({ color: 0x33363d, roughness: 0.85 }),
  // the ward behind 413: never part of the hospital's skin, so it never goes grey
  realSteel: std({ color: 0x4a4c55, roughness: 0.5, metalness: 0.55 }),
  realFloor: std({ color: 0x0c0c0e, roughness: 0.35, metalness: 0.5 }),
  realGlow: std({ color: 0x220508, emissive: 0xff3b55, emissiveIntensity: 1.6, roughness: 0.6 }),
  realSkin: std({ color: 0xb08a80, roughness: 0.7 }),
  cable: std({ color: 0x0a0a0a, roughness: 0.6 }),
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
// how a grey sign or page looks: the true words, printed flat on grey
function greyTex(lines, o = {}) { return textTex(lines, Object.assign({ bg: '#8d8d8f', fg: '#18181a', font: "Consolas, 'Courier New', monospace", weight: '700', border: '#5f5f62' }, o)); }
const greyMat = (lines, o) => new THREE.MeshBasicMaterial({ map: greyTex(lines, o), toneMapped: false });

/* ================= building blocks ================= */
const H = 3.0, T = 0.16;                     // ceiling height, wall thickness
const BOX = new THREE.BoxGeometry(1, 1, 1);
const world = new THREE.Group(); scene.add(world);
const COLS = [];                             // what you cannot walk through: {x0,z0,x1,z1,on}
const RAYABLE = [];                          // what stops your hand reaching for something (walls, doors, big furniture)
function addCol(x0, z0, x1, z1, on) { const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), on: on || null }; COLS.push(c); return c; }
function box(w, h, d, mat, x, y, z, o = {}) {
  const m = new THREE.Mesh(BOX, mat); m.scale.set(w, h, d); m.position.set(x, y, z);
  m.castShadow = o.cast !== false; m.receiveShadow = true; (o.parent || world).add(m);
  if (o.col) addCol(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  if (o.ray !== false && (o.col || o.ray)) RAYABLE.push(m);
  if (o.keep) m.userData.keep = true;
  return m;
}
function plane(w, d, mat, x, y, z, rx, ry, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0, 'YXZ');
  m.receiveShadow = true; m.castShadow = !!o.cast; (o.parent || world).add(m); if (o.keep) m.userData.keep = true; return m;
}
function floorAt(x0, z0, x1, z1, mat) { const w = x1 - x0, d = z1 - z0; return plane(w, d, mat || std({ color: 0xffffff, roughness: 0.42, map: tiled(TEX.floor, w, d, 1.2) }), (x0 + x1) / 2, 0, (z0 + z1) / 2, -Math.PI / 2, 0); }
function ceilAt(x0, z0, x1, z1, y = H) {
  const w = x1 - x0, d = z1 - z0, m = plane(w, d, std({ color: 0xffffff, roughness: 0.9, map: tiled(TEX.ceil, w, d, 0.6) }), (x0 + x1) / 2, y, (z0 + z1) / 2, Math.PI / 2, 0);
  m.castShadow = true; m.material.shadowSide = THREE.DoubleSide; return m;
}
// a wall along x (at z = c) or along z (at x = c), from a0 to a1, with holes {a, b, y0, y1}: a door when y0 is 0, a window otherwise
function wall(axis, c, a0, a1, holes = [], mat = M.wall, o = {}) {
  const seg = (s0, s1, y0, y1) => {
    const len = s1 - s0, h = y1 - y0; if (len < 0.005 || h < 0.005) return;
    const mid = (s0 + s1) / 2, ym = (y0 + y1) / 2, top = o.h || H;
    if (y1 > top) return;
    const m = axis === 'x' ? box(len, h, T, mat, mid, ym, c, { keep: o.keep }) : box(T, h, len, mat, c, ym, mid, { keep: o.keep });
    RAYABLE.push(m);
  };
  const top = o.h || H;
  holes = holes.slice().sort((p, q) => p.a - q.a); let cur = a0;
  for (const ho of holes) { seg(cur, ho.a, 0, top); seg(ho.a, ho.b, 0, ho.y0); seg(ho.a, ho.b, Math.min(ho.y1, top), top); cur = ho.b; }
  seg(cur, a1, 0, top);
  const col = (s0, s1) => { if (s1 - s0 < 0.005) return; if (axis === 'x') addCol(s0, c - T / 2, s1, c + T / 2); else addCol(c - T / 2, s0, c + T / 2, s1); };
  let s = a0; for (const ho of holes) { if (ho.y0 < 0.05) { col(s, ho.a); s = ho.b; } } col(s, a1);
  // the corridor's trim: a dark skirting, the mint band and a wooden handrail, on one side (side: +1 or -1, the side you see it from)
  if (o.trim) {
    let s2 = a0; const parts = []; for (const ho of holes) { if (ho.y0 < 0.05) { parts.push([s2, ho.a - 0.1]); s2 = ho.b + 0.1; } } parts.push([s2, a1]);
    for (const [p0, p1] of parts) {
      const len = p1 - p0; if (len < 0.1) continue; const mid = (p0 + p1) / 2, off = c + o.trim * (T / 2 + 0.006);
      const put = (h, y, th, mat2) => (axis === 'x' ? box(len, h, th, mat2, mid, y, off + o.trim * th / 2, { cast: false }) : box(th, h, len, mat2, off + o.trim * th / 2, y, mid, { cast: false }));
      put(0.12, 0.06, 0.012, M.skirt); put(0.82, 0.53, 0.004, M.band);
      const rl = axis === 'x' ? box(len, 0.06, 0.06, M.rail, mid, 0.92, off + o.trim * 0.07) : box(0.06, 0.06, len, M.rail, off + o.trim * 0.07, 0.92, mid); rl.castShadow = true;
    }
  }
}
// a ceiling light panel (and, when asked, a real light under it)
const LIGHTS = [];
function ceilLight(x, z, w, d, power, y = H) {
  box(w, 0.03, d, M.lamp, x, y - 0.016, z, { cast: false });
  box(w + 0.06, 0.02, d + 0.06, M.frame, x, y - 0.006, z, { cast: false });
  if (power) { const L = new THREE.PointLight(0xfff4e6, power, 11, 2); L.position.set(x, y - 0.25, z); scene.add(L); LIGHTS.push(L); return L; }
  return null;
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
// floors and ceilings
floorAt(0, -CZ, CX1, CZ); ceilAt(0, -CZ, CX1, CZ);
for (let i = 0; i < 8; i++) { floorAt(5 * i, -RZ, 5 * i + 5, -CZ); ceilAt(5 * i, -RZ, 5 * i + 5, -CZ); floorAt(5 * i, CZ, 5 * i + 5, RZ); ceilAt(5 * i, CZ, 5 * i + 5, RZ); }
// the two corridor walls, with their doors (and the nurses' station's wide opening)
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
// the walls between the rooms, and the outside walls (windows where you can see out: 407, the office, the day room)
for (let i = 0; i <= 8; i++) { wall('z', 5 * i, -RZ, -CZ); wall('z', 5 * i, CZ, RZ); }
wall('x', -RZ, 0, CX1, [{ a: 15.9, b: 18.9, y0: 0.85, y1: 2.45 }, { a: 35.8, b: 39.2, y0: 0.85, y1: 2.5 }]);
wall('x', RZ, 0, CX1, [{ a: 35.4, b: 39.6, y0: 0.5, y1: 2.6 }]);
wall('z', 0, -CZ, CZ, [], M.wall, { trim: 1 });
// window frames and mullions
function windowFrame(x0, x1, y0, y1, z) {
  const w = x1 - x0, xm = (x0 + x1) / 2;
  box(w, 0.06, 0.24, M.frame, xm, y0 - 0.03, z); box(w, 0.06, 0.2, M.frame, xm, y1 + 0.03, z);
  box(0.05, y1 - y0, 0.08, M.frame, x0 + 0.025, (y0 + y1) / 2, z); box(0.05, y1 - y0, 0.08, M.frame, x1 - 0.025, (y0 + y1) / 2, z);
  for (let k = 1; k < Math.round(w / 1.4); k++) box(0.04, y1 - y0, 0.06, M.frame, x0 + w * k / Math.round(w / 1.4), (y0 + y1) / 2, z);
  box(w, 0.035, 0.06, M.frame, xm, y0 + (y1 - y0) * 0.62, z);
  box(w + 0.1, 0.04, 0.26, M.white, xm, y0 - 0.06, z + Math.sign(z) * -0.1);   // the sill
}
windowFrame(15.9, 18.9, 0.85, 2.45, -RZ); windowFrame(35.8, 39.2, 0.85, 2.5, -RZ); windowFrame(35.4, 39.6, 0.5, 2.6, RZ);
// the east end of the corridor: Ward 413's door
wall('z', CX1, -CZ, CZ, [{ a: -0.6, b: 0.6, y0: 0, y1: 2.15 }], M.wall, { trim: -1 });
// the lights: a panel every 2.5 m down the corridor, one or two in each room you can go into
const CORR_L = [];
for (let x = 2.5; x < CX1; x += 5) { CORR_L.push(ceilLight(x, 0, 0.6, 1.2, 9)); ceilLight(x + 2.5, 0, 0.6, 1.2, 0); }
ceilLight(17.5, -4.1, 1.2, 0.6, 7); ceilLight(32.5, -4.1, 1.2, 0.6, 7); ceilLight(37.5, -4.1, 1.2, 0.6, 6);
ceilLight(32.5, 4.1, 1.2, 0.6, 7); ceilLight(37.5, 4.1, 1.2, 0.6, 5);
for (let i = 0; i < 8; i++) { if (i !== 3 && i < 6) { ceilLight(5 * i + 2.5, -4.1, 1.2, 0.6, 0); ceilLight(5 * i + 2.5, 4.1, 1.2, 0.6, 0); } }

/* ---------------- doors ---------------- */
// A door: a slab in its frame. open(): swings it in (the ward doors) or slides it aside (413). While shut it is in COLS.
const DOORS = {};
function makeDoor(id, x0, x1, z, side, o = {}) {
  const w = x1 - x0, xm = (x0 + x1) / 2, g = new THREE.Group(); world.add(g);
  // the frame
  box(0.07, 2.18, T + 0.05, M.frame, x0 + 0.035, 1.09, z); box(0.07, 2.18, T + 0.05, M.frame, x1 - 0.035, 1.09, z); box(w, 0.07, T + 0.05, M.frame, xm, 2.15, z);
  const pivot = new THREE.Group(); pivot.position.set(x0 + 0.07, 0, z); g.add(pivot);
  const slab = box(w - 0.14, 2.08, 0.05, o.mat || M.door, (w - 0.14) / 2, 1.04, 0, { parent: pivot });
  slab.material = o.mat || M.door;
  const window_ = o.vision ? box(0.22, 0.6, 0.055, M.screen, (w - 0.14) * 0.5, 1.45, 0, { parent: pivot, cast: false }) : null;
  const handle = box(0.12, 0.025, 0.06, M.metal, w - 0.32, 1.0, side * 0.045, { parent: pivot, cast: false });
  box(0.12, 0.025, 0.06, M.metal, w - 0.32, 1.0, -side * 0.045, { parent: pivot, cast: false });
  RAYABLE.push(slab);
  const col = addCol(x0, z - 0.06, x1, z + 0.06, () => !D.open);
  const D = { id, open: false, t: 0, pivot, slab, handle, window_, col, side, slide: !!o.slide, x0, x1, z,
    tick(dt) { const tt = this.open ? 1 : 0; this.t += (tt - this.t) * Math.min(1, dt * 3.2); if (this.slide) this.pivot.position.x = x0 + 0.07 + this.t * (w - 0.1); else this.pivot.rotation.y = side * this.t * 1.45; },
  };
  DOORS[id] = D; return D;
}
for (let i = 0; i < 8; i++) { const [a, b] = doorSpan(i); makeDoor('n' + NORTH[i], a, b, -CZ, -1, { vision: NORTH[i].length === 3 && NORTH[i] !== 'REC' }); }
for (let i = 0; i < 6; i++) { const [a, b] = doorSpan(i); makeDoor('s' + SOUTH[i], a, b, CZ, 1, { vision: true }); }
// Ward 413's door, at the end of the corridor, along z: built in its own frame of reference and turned
const D413 = (() => {
  const g = new THREE.Group(); g.position.set(CX1, 0, 0); g.rotation.y = Math.PI / 2; world.add(g);
  box(0.07, 2.18, T + 0.05, M.frame, -0.565, 1.09, 0, { parent: g }); box(0.07, 2.18, T + 0.05, M.frame, 0.565, 1.09, 0, { parent: g }); box(1.2, 0.07, T + 0.05, M.frame, 0, 2.15, 0, { parent: g });
  const pivot = new THREE.Group(); g.add(pivot);
  const mat = std({ color: 0xe8e8e6, roughness: 0.35, metalness: 0.25 });
  const slab = box(1.06, 2.08, 0.06, mat, 0, 1.04, 0, { parent: pivot }); RAYABLE.push(slab);
  const plate = box(0.5, 0.12, 0.065, std({ color: 0xb02a2a, roughness: 0.5 }), 0, 1.6, 0, { parent: pivot, cast: false });
  const col = addCol(CX1 - 0.07, -0.6, CX1 + 0.07, 0.6, () => !D.open);
  const D = { id: '413', open: false, t: 0, pivot, slab, mat, plate, col,
    tick(dt) { const tt = this.open ? 1 : 0; this.t += (tt - this.t) * Math.min(1, dt * 1.6); this.pivot.position.x = -this.t * 1.1; },
  };
  DOORS['413'] = D; return D;
})();

/* ---------------- signs ---------------- */
const SIGNS = [];   // {mesh, clean, grey}: grey is what the sign really says, once the textures go
function sign(lines, w, h, x, y, z, ry, o = {}, greyLines, go) {
  const clean = new THREE.MeshStandardMaterial({ map: textTex(lines, Object.assign({ w: Math.round(512 * Math.min(1, w / h / 2) * 2) || 512, h: 256 }, o)), roughness: 0.6 });
  const m = plane(w, h, clean, x, y, z, 0, ry); m.castShadow = false;
  const grey = greyLines ? greyMat(greyLines, Object.assign({ w: 512, h: 256 }, go || o)) : null;
  m.userData.greyMat = grey; SIGNS.push(m); return m;
}
// ward numbers by the doors (on the corridor side)
for (let i = 0; i < 8; i++) {
  const [a] = doorSpan(i);
  if (NORTH[i].length === 3 && NORTH[i] !== 'REC' && NORTH[i] !== 'OFF') sign([[NORTH[i], 120, '700']], 0.34, 0.2, a - 0.32, 1.62, -CZ + T / 2 + 0.01, 0, { w: 256, h: 150, top: 8, bg: '#24414f', fg: '#ffffff' });
  if (i < 6) sign([[SOUTH[i], 120, '700']], 0.34, 0.2, a - 0.32, 1.62, CZ - T / 2 - 0.01, Math.PI, { w: 256, h: 150, top: 8, bg: '#24414f', fg: '#ffffff' });
}
sign([['RECORDS', 64, '700'], ['Staff only', 40, '500']], 0.5, 0.25, 33.08, 1.62, -CZ + T / 2 + 0.01, 0, { w: 512, h: 256, top: 40, bg: '#24414f', fg: '#ffffff' });
sign([['Dr. M. LIN', 60, '700'], ['Attending Physician', 38, '500']], 0.5, 0.25, 38.08, 1.62, -CZ + T / 2 + 0.01, 0, { w: 512, h: 256, top: 44, bg: '#24414f', fg: '#ffffff' }, [['Dr. M. LIN', 60], ['npc_handler.prefab', 36]]);
sign([['NURSES', 64, '700']], 0.9, 0.22, 32.5, 2.48, CZ - T / 2 - 0.01, Math.PI, { w: 512, h: 128, top: 26, bg: '#24414f', fg: '#ffffff' });
sign([['DAY ROOM', 64, '700']], 0.9, 0.22, 37.5, 2.48, CZ - T / 2 - 0.01, Math.PI, { w: 512, h: 128, top: 26, bg: '#24414f', fg: '#ffffff' });
const SIGN413 = sign([['413', 120, '700']], 0.34, 0.2, CX1 - T / 2 - 0.01, 2.38, 0, -Math.PI / 2, { w: 256, h: 150, top: 8, bg: '#24414f', fg: '#ffffff' }, [['413', 120]], { w: 256, h: 150 });
// the directory by the lifts: twelve wards, says the board. Count the doors.
sign([['KERNEL HEALTH SYSTEMS', 30, '600', '#6a8794'], ['4F  MEMORY CARE', 50, '700'], ['', 14], ['Wards 401 - 412', 36, '500'], ['Records  ·  Dr. M. Lin', 32, '500'], ['Nurses  ·  Day Room', 32, '500']],
  1.0, 0.75, 1.6, 1.55, -CZ + T / 2 + 0.01, 0, { w: 512, h: 384, top: 26, border: '#24414f' },
  [['4F', 70], ['wards: 1', 40], ['instances: 12', 40], ['subject: 413', 40]], { w: 512, h: 384, top: 40 });
// the lifts, at the west end
{
  const ex = T / 2 + 0.02;
  box(0.06, 2.3, 1.7, M.frame, ex, 1.15, 0, { cast: false });
  const L1 = box(0.05, 2.1, 0.74, M.metal, ex + 0.03, 1.05, -0.38, { col: true }); const L2 = box(0.05, 2.1, 0.74, M.metal, ex + 0.03, 1.05, 0.38, { col: true });
  box(0.04, 0.12, 0.08, M.plastic, ex + 0.02, 1.1, 1.05, { cast: false });
  sign([['4', 90, '700']], 0.16, 0.12, ex + 0.04, 2.45, 0, Math.PI / 2, { w: 256, h: 192, top: 40, bg: '#101418', fg: '#ff8a3a' });
}
// a clock in the corridor (stopped at 4:07)
{
  const c = plane(0.34, 0.34, new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#2b2b2b'; g.stroke();
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.lineWidth = 6; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); g.stroke(); }
    const hand = (a, l, wd) => { g.lineWidth = wd; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); };
    hand((4 + 7 / 60) / 12 * Math.PI * 2, 62, 9); hand(7 / 60 * Math.PI * 2, 92, 6);
  }), roughness: 0.4 }), 20, 2.45, CZ - T / 2 - 0.01, 0, Math.PI);
  c.castShadow = false;
}

/* ---------------- Ward 407: your room ---------------- */
const BED = { x: 16.25, z: -4.3 };
function bed(x, z, mats) {
  const m = mats || {};
  box(2.05, 0.08, 0.98, m.frame || M.metal, x, 0.48, z, { col: true });
  for (const sx of [-0.95, 0.95]) for (const sz of [-0.42, 0.42]) box(0.05, 0.46, 0.05, m.frame || M.metal, x + sx, 0.23, z + sz, { cast: false });
  box(1.95, 0.16, 0.92, m.sheet || M.sheet, x, 0.6, z);
  box(1.3, 0.06, 0.94, m.blanket || M.blanket, x + 0.3, 0.7, z);
  box(0.42, 0.1, 0.62, m.sheet || M.white, x - 0.72, 0.73, z);
  box(0.04, 0.55, 0.98, m.frame || M.metal, x - 1.02, 0.78, z); box(0.04, 0.35, 0.98, m.frame || M.metal, x + 1.02, 0.68, z);
}
bed(BED.x, BED.z);
box(0.45, 0.6, 0.42, M.cabinet, 15.35, 0.3, -5.6, { col: true });                    // the bedside table
box(0.1, 0.18, 0.1, M.white, 15.3, 0.69, -5.6);                                     // a cup
box(0.48, 0.45, 0.48, M.chair, 18.7, 0.225, -5.4, { col: true }); box(0.48, 0.5, 0.06, M.chair, 18.7, 0.7, -5.62);
box(0.04, 1.9, 0.04, M.metal, 15.6, 0.95, -3.4, { cast: false }); box(0.16, 0.24, 0.04, std({ color: 0xdfe8ee, roughness: 0.2, transparent: true, opacity: 0.7 }), 15.6, 1.75, -3.4, { cast: false });   // an IV stand
const CHART = box(0.3, 0.4, 0.02, M.white, BED.x + 1.06, 0.75, BED.z, { cast: false }); CHART.rotation.y = Math.PI / 2;
sign([['WARD 407', 44, '700'], ['WELLER, Arthur', 40, '600'], ['Admitted 03/14/2023', 34, '500'], ['Diet: soft', 30, '500'], ['Fall risk: low', 30, '500']], 0.28, 0.36, BED.x + 1.075, 0.75, BED.z, Math.PI / 2, { w: 384, h: 512, top: 40, bg: '#fbfbf6' },
  [['SUBJECT 413', 44], ['CONNECTED', 38], ['11/02/2041', 52], ['FEED: IV', 30], ['ANCHOR: holding', 30]], { w: 384, h: 512, top: 50 });

/* ---------------- Records ---------------- */
// three grey cabinets of drawers, and a fourth, apart, marked 413, that will not open
const DRAWERS = {};
function cabinet(x, z, label, id, o = {}) {
  box(0.62, 1.32, 0.66, M.cabinet, x, 0.66, z, { col: true });
  for (let k = 0; k < 4; k++) {
    const dr = box(0.56, 0.28, 0.04, M.cabinet, x, 0.2 + k * 0.32, z + 0.34, { cast: false });
    box(0.14, 0.02, 0.03, M.metal, x, 0.27 + k * 0.32, z + 0.37, { cast: false });
    if (k === 3) { DRAWERS[id] = dr; }
  }
  sign([[label, 58, '700']], 0.2, 0.08, x, 1.25, z + 0.364, 0, { w: 320, h: 128, top: 30, bg: '#f7f3e6' }, o.grey, { w: 320, h: 128, top: 30 });
}
cabinet(30.8, -6.0, '401 - 404', 'a'); cabinet(31.5, -6.0, '405 - 408', 'b'); cabinet(32.2, -6.0, '409 - 412', 'c');
cabinet(34.3, -6.0, '413', 'd', { grey: [['413', 58]] });
box(1.2, 0.75, 0.6, M.desk, 32.6, 0.375, -2.6, { col: true }); box(0.5, 0.32, 0.03, M.plastic, 32.6, 0.95, -2.75);
// the keypad by the Records door (on the corridor side)
const KP_REC = box(0.12, 0.17, 0.03, M.plastic, 32.86, 1.3, -CZ + T / 2 + 0.02, { cast: false });
const KP_REC_LED = box(0.02, 0.02, 0.01, new THREE.MeshBasicMaterial({ color: 0xff2020 }), 32.86, 1.36, -CZ + T / 2 + 0.04, { cast: false, keep: true });

/* ---------------- Dr. Lin's office ---------------- */
box(1.5, 0.05, 0.75, M.desk, 37.6, 0.75, -4.6, { col: true });
box(0.05, 0.72, 0.7, M.desk, 36.9, 0.36, -4.6); box(0.05, 0.72, 0.7, M.desk, 38.3, 0.36, -4.6);
box(0.42, 0.28, 0.03, M.plastic, 37.9, 0.95, -4.85); box(0.08, 0.15, 0.08, M.plastic, 37.9, 0.83, -4.85);
box(0.5, 0.45, 0.5, M.chair, 37.6, 0.225, -3.6, { col: true });                               // the chair you would sit in
box(0.5, 1.9, 0.35, M.desk, 35.4, 0.95, -5.9, { col: true });                                  // a bookcase
for (let k = 0; k < 4; k++) for (let j = 0; j < 7; j++) box(0.05, 0.28 + rnd() * 0.06, 0.24, std({ color: [0x7b2f2f, 0x2f4b7b, 0x3f6b3f, 0xb89b5a, 0x555555][(k * 7 + j) % 5], roughness: 0.7 }), 35.24 + j * 0.055, 0.35 + k * 0.45, -5.86, { cast: false });
const DESKFILE = box(0.24, 0.015, 0.32, std({ color: 0xe9d9a8, roughness: 0.8 }), 37.3, 0.785, -4.5, { cast: false });
DESKFILE.visible = false;
const PLANT = new THREE.Group(); world.add(PLANT); PLANT.position.set(39.4, 0, -6.1);
box(0.32, 0.36, 0.32, M.pot, 0, 0.18, 0, { parent: PLANT }); for (let k = 0; k < 9; k++) { const l = box(0.06, 0.5 + rnd() * 0.3, 0.16, M.plant, 0, 0.6, 0, { parent: PLANT, cast: true }); l.rotation.set(rnd() - 0.5, rnd() * 6, rnd() - 0.5); }
// the light coming in: a soft shaft from the window down to the floor (it fills up when she tells you you are cured)
const BEAM = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 1.1), new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
BEAM.position.set(37.5, 1.2, -5.4); BEAM.rotation.x = -0.55; world.add(BEAM); BEAM.userData.keep = true;
// Dr. Lin herself, behind her desk
// Dr. Lin: a medical robot in the shape of a person. White shell, dark joints, a ball for a head with one camera eye.
const LIN = (() => {
  const shell = std({ color: 0xf2f4f6, roughness: 0.22, metalness: 0.08 }), joint = std({ color: 0x2b2f36, roughness: 0.4, metalness: 0.7 });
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

/* ---------------- the nurses' station ---------------- */
box(4.0, 1.05, 0.5, M.counter, 32.5, 0.525, 2.35, { col: true }); box(4.1, 0.04, 0.62, M.white, 32.5, 1.07, 2.32);
box(0.5, 0.34, 0.03, M.plastic, 31.6, 1.28, 2.42); const NUR_SCR = box(0.46, 0.3, 0.005, M.screen, 31.6, 1.28, 2.405, { cast: false });
const STICKY = box(0.07, 0.07, 0.004, std({ color: 0xf2e46b, roughness: 0.9 }), 31.82, 1.36, 2.4, { cast: false });
box(0.5, 0.45, 0.5, M.chair, 32.8, 0.225, 3.4); box(1.3, 0.9, 0.5, M.cabinet, 30.9, 0.45, 6.2, { col: true });
const BOARD = sign(['PATIENTS  ·  4F', ...['401  ADAMS, R.', '402  BRENNAN, J.', '403  CHO, H.', '404  DIAZ, M.', '405  EVANS, P.', '406  FOSTER, L.', '407  WELLER, A.', '408  GARCIA, S.', '409  HUANG, Y.', '410  IVES, K.', '411  JONES, D.', '412  KOWALSKI, E.'].map((s) => [s, 26, '500'])],
  1.3, 1.1, 33.5, 1.55, RZ - T / 2 - 0.01, Math.PI, { w: 512, h: 512, top: 16, align: 'left', pad: 40, size: 32, border: '#24414f' },
  ['PATIENTS', ...Array.from({ length: 12 }, (_, i) => [(401 + i) + '  WELLER, A.', 26])], { w: 512, h: 512, top: 16, align: 'left', pad: 40, size: 32 });

/* ---------------- the day room ---------------- */
for (const [x, z, r] of [[36.3, 5.2, 0.3], [37.4, 5.6, 0], [38.7, 5.1, -0.4], [36.6, 3.4, 2.6]]) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; world.add(g);
  box(0.6, 0.42, 0.6, M.chair, 0, 0.21, 0, { parent: g }); box(0.6, 0.5, 0.1, M.chair, 0, 0.62, 0.27, { parent: g });
  addCol(x - 0.32, z - 0.32, x + 0.32, z + 0.32);
}
box(0.8, 0.45, 0.8, M.desk, 37.6, 0.225, 4.2, { col: true });
{ const p = new THREE.Group(); p.position.set(39.4, 0, 2.2); world.add(p); box(0.36, 0.4, 0.36, M.pot, 0, 0.2, 0, { parent: p }); for (let k = 0; k < 11; k++) { const l = box(0.07, 0.6 + rnd() * 0.4, 0.2, M.plant, 0, 0.7, 0, { parent: p }); l.rotation.set(rnd() - 0.5, rnd() * 6, rnd() - 0.5); } }

/* ---------------- behind 413: the real ward ---------------- */
// Narrow, low and dark: black steel, the sleepers in their beds along both walls, each lit from inside a pink-red that beats like a heart
// (the tower's own light, come through). None of it is the hospital's skin, so none of it goes grey.
const DEEP_H = 2.6, DX0 = CX1, DX1 = 64, DZ = 1.4, EX1 = 72, EZ = 3.0;
const deepGlow = [];
floorAt(DX0, -DZ, DX1, DZ, M.realFloor).userData.keep = true; floorAt(DX1, -EZ, EX1, EZ, M.realFloor).userData.keep = true;
{ const c = ceilAt(DX0, -DZ, EX1, EZ, DEEP_H); c.material = M.realSteel; c.userData.keep = true; }
{ const c = ceilAt(DX0, -EZ, EX1, -DZ, DEEP_H); c.material = M.realSteel; c.userData.keep = true; const c2 = ceilAt(DX0, DZ, EX1, EZ, DEEP_H); c2.material = M.realSteel; c2.userData.keep = true; }
wall('x', -DZ, DX0, DX1, [], M.realSteel, { keep: true, h: DEEP_H }); wall('x', DZ, DX0, DX1, [], M.realSteel, { keep: true, h: DEEP_H });
wall('z', DX1, -EZ, -DZ, [], M.realSteel, { keep: true, h: DEEP_H }); wall('z', DX1, DZ, EZ, [], M.realSteel, { keep: true, h: DEEP_H });
wall('x', -EZ, DX1, EX1, [], M.realSteel, { keep: true, h: DEEP_H }); wall('x', EZ, DX1, EX1, [], M.realSteel, { keep: true, h: DEEP_H }); wall('z', EX1, -EZ, EZ, [], M.realSteel, { keep: true, h: DEEP_H });
// the sleepers, in recesses along both walls
for (let x = DX0 + 2.5; x < DX1 - 1; x += 3) for (const s of [-1, 1]) {
  const z = s * (DZ - 0.42);
  box(2.1, 0.5, 0.7, M.realSteel, x, 0.25, z, { col: true, keep: true });
  const glow = box(1.95, 0.05, 0.6, M.realGlow, x, 0.52, z, { cast: false, keep: true }); deepGlow.push(glow);
  const body = box(1.6, 0.16, 0.36, M.realSkin, x + 0.1, 0.62, z, { keep: true }); body.material = M.realSkin;
  box(0.22, 0.2, 0.22, M.realSkin, x - 0.82, 0.64, z, { keep: true });
  box(0.03, DEEP_H - 0.7, 0.03, M.cable, x - 0.85, 0.7 + (DEEP_H - 0.7) / 2, z, { cast: false, keep: true });   // the cable from the head to the ceiling
  box(0.6, 0.04, 0.04, M.cable, x - 0.55, DEEP_H - 0.05, z, { cast: false, keep: true });
}
const DEEP_L = [];
for (let x = DX0 + 3; x <= DX1; x += 6) { const L = new THREE.PointLight(0xff3048, 12, 10, 2); L.position.set(x, DEEP_H - 0.4, 0); scene.add(L); DEEP_L.push(L); }
// the computer at the far end: an old beige terminal on a steel desk, in the only white light down here
box(1.6, 0.06, 0.8, M.realSteel, 70.6, 0.78, 0, { col: true, keep: true });
box(0.06, 0.75, 0.75, M.realSteel, 69.85, 0.375, 0, { keep: true }); box(0.06, 0.75, 0.75, M.realSteel, 71.35, 0.375, 0, { keep: true });
const CRT_MAT = std({ color: 0xcfc6ad, roughness: 0.6 });
box(0.5, 0.42, 0.48, CRT_MAT, 70.9, 1.03, 0, { keep: true }); box(0.62, 0.05, 0.25, CRT_MAT, 70.6, 0.83, 0, { keep: true });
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
const TERM = plane(0.42, 0.32, new THREE.MeshBasicMaterial({ map: termTex, toneMapped: false }), 70.64, 1.05, 0, 0, -Math.PI / 2, { keep: true });
TERM.userData.keep = true;
{ const L = new THREE.PointLight(0xdff6ff, 9, 9, 2); L.position.set(69.6, 2.2, 0); scene.add(L); DEEP_L.push(L); }
box(0.5, 0.45, 0.5, M.realSteel, 69.9, 0.225, 0.0, { keep: true });

/* ---------------- outside ---------------- */
// A summer morning over a city, four floors down. Only the hospital was ever really built: when it fails, the city goes with the sky.
const SKY_U = { uGrey: { value: 0 }, uSun: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.25, 0.55, -1).normalize() }, uTime: GREY_U.uTime };
const SKY = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  uniforms: SKY_U, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform float uGrey, uSun, uTime; uniform vec3 uSunDir; varying vec3 vD;
    void main(){ vec3 d = normalize(vD); float h = d.y;
      vec3 sky = mix(vec3(0.62, 0.76, 0.92), vec3(0.18, 0.38, 0.78), clamp(h * 1.6, 0.0, 1.0));
      sky = mix(vec3(0.78, 0.8, 0.78), sky, smoothstep(-0.08, 0.2, h));
      float s = max(dot(d, uSunDir), 0.0); sky += vec3(1.0, 0.92, 0.75) * (pow(s, 900.0) * 30.0 + pow(s, 10.0) * (0.25 + uSun * 1.6) + uSun * 0.6);
      vec2 q = vec2(atan(d.z, d.x) * 9.549, d.y * 30.0); vec2 gg = abs(fract(q - 0.5) - 0.5) / fwidth(q); float ln = 1.0 - min(min(gg.x, gg.y), 1.0);
      vec3 vo = vec3(0.035) + ln * 0.06;
      gl_FragColor = vec4(mix(sky, vo, uGrey), 1.0); }`,
}));
SKY.frustumCulled = false; SKY.renderOrder = -1; scene.add(SKY); SKY.userData.keep = true;
const CITY = new THREE.Group(); scene.add(CITY);
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), std({ color: 0x6f7d66, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -13; ground.receiveShadow = false; CITY.add(ground);
  box(46, 13, 18, M.wall, 20, -6.5, 0, { parent: CITY, cast: false });   // the hospital's own lower floors
  const cols = [0xd9d4ca, 0xc3c7cc, 0xe5dfd3, 0xa9b3bb, 0xcfc2b0];
  const r = mulberry32(77);
  for (let k = 0; k < 140; k++) {
    const a = r() * Math.PI * 2, d = 70 + r() * 320, x = 20 + Math.cos(a) * d, z = Math.sin(a) * d, w = 10 + r() * 24, h = 8 + r() * (d > 200 ? 70 : 40);
    const m = new THREE.Mesh(BOX, std({ color: cols[k % 5], roughness: 0.9 })); m.scale.set(w, h, 10 + r() * 24); m.position.set(x, -13 + h / 2, z); CITY.add(m);
  }
  for (let k = 0; k < 60; k++) { const a = r() * Math.PI * 2, d = 30 + r() * 60, t = new THREE.Mesh(new THREE.SphereGeometry(2 + r() * 2, 10, 8), M.plant); t.position.set(20 + Math.cos(a) * d, -11, Math.sin(a) * d); CITY.add(t); }
}
CITY.traverse((o) => { o.userData.keep = true; });
// the light: a soft sky everywhere, and the sun, high in the north-east, through the north windows
const HEMI = new THREE.HemisphereLight(0xeaf2ff, 0xd8cfc2, 0.9); scene.add(HEMI);
const AMB = new THREE.AmbientLight(0xffffff, 0.12); scene.add(AMB);
const SUN = new THREE.DirectionalLight(0xfff0d8, 3.2); SUN.position.set(30, 14, -30); SUN.target.position.set(24, 0, -2); scene.add(SUN); scene.add(SUN.target);
SUN.castShadow = true; SUN.shadow.mapSize.set(2048, 2048); { const c = SUN.shadow.camera; c.left = -30; c.right = 30; c.top = 20; c.bottom = -20; c.near = 1; c.far = 90; } SUN.shadow.bias = -0.0005; SUN.shadow.normalBias = 0.02;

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
  HEMI.intensity = 0; AMB.intensity = 0.05; SUN.intensity = 0; for (const L of LIGHTS) L.intensity = 0;
  LIN.frozen = true; DESKFILE.visible = true;
  bloom.strength = 0.25;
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
  if (hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (Math.floor(b0 / 0.7) !== Math.floor(P.bob / 0.7)) footstep(hs > 2.5 ? 1 : 0.65); }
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
#hdot{position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,255,255,.75);z-index:18;pointer-events:none}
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
act(hitBox(2.0, 0.5, 1.0, BED.x, 0.65, BED.z), () => (GREYED ? 'The bed' : 'Your bed'), () => say([[null, GREYED ? 'A grey box the size of a bed. It is still warm.' : 'Made, tight and white. Somebody did it while you were out.']]));
// the window in 407
act(hitBox(3.0, 1.6, 0.3, 17.4, 1.65, -RZ + 0.2), 'Look outside', () => say([[null, GREYED ? 'Nothing out there. There never was.' : 'Sun on the roofs. A city, a park, a summer morning. It looks like a postcard.']]));
// the ward doors you cannot open
for (let i = 0; i < 8; i++) {
  if (NORTH[i].length !== 3 || NORTH[i] === 'REC' || NORTH[i] === 'OFF' || NORTH[i] === '407') continue;
  const D = DOORS['n' + NORTH[i]], [a, b] = doorSpan(i), num = NORTH[i];
  act(hitBox(b - a, 2.1, 0.3, (a + b) / 2, 1.05, -CZ), 'Ward ' + num, () => say([[null, GREYED ? 'A door with nothing behind it. Only 407 was ever built.' : 'Ward ' + num + '. Someone is asleep in there. Better not.']]));
}
for (let i = 0; i < 6; i++) { const [a, b] = doorSpan(i), num = SOUTH[i]; act(hitBox(b - a, 2.1, 0.3, (a + b) / 2, 1.05, CZ), 'Ward ' + num, () => say([[null, GREYED ? 'A door with nothing behind it. Only 407 was ever built.' : 'Ward ' + num + '. Someone is asleep in there. Better not.']])); }
// 407's door: open from the start (you walk out of it)
DOORS.n407.open = true;
// Records: the keypad; the cabinets
act(hitBox(0.25, 0.3, 0.2, 32.86, 1.3, -CZ + 0.1), 'Records keypad', () => {
  if (ST.recOpen) { say([[null, 'It is already open.']]); return; }
  keypad('0314', () => { ST.recOpen = true; DOORS.nREC.open = true; KP_REC_LED.material.color.set(0x20ff40); noise(0.4, 'lowpass', 600, 0.7, 0.12); lockIt(); }, () => {});
});
act(hitBox(1.2, 2.1, 0.3, 34, 1.05, -CZ - 0.1), 'Records', () => say([[null, ST.recOpen ? 'Open.' : 'Locked. There is a keypad on the wall beside it.']]), () => !ST.recOpen);
act(hitBox(0.66, 1.4, 0.5, 30.8, 0.7, -5.75), '401 - 404', () => say([[null, GREYED ? 'Empty. The drawers are painted on.' : 'Other people\'s files. Not yours.']]));
act(hitBox(0.66, 1.4, 0.5, 31.5, 0.7, -5.75), '405 - 408', () => {
  if (GREYED) { say([[null, 'Empty. The drawers are painted on.']]); return; }
  if (ST.hasFile || ST.gaveFile) { say([[null, 'Your file is not in here any more.']]); return; }
  ST.hasFile = true; DRAWERS.b.position.z += 0.25; read(...TXT.file); pages();
});
act(hitBox(0.66, 1.4, 0.5, 32.2, 0.7, -5.75), '409 - 412', () => say([[null, GREYED ? 'Empty. The drawers are painted on.' : 'Other people\'s files. Not yours.']]));
act(hitBox(0.66, 1.4, 0.5, 34.3, 0.7, -5.75), () => (GREYED ? 'Cabinet 413' : '413'), () => {
  if (!GREYED) { say([[null, 'It will not open. The handle is cold, and it flickers when you touch it.']]); return; }
  if (!ST.read413) { ST.read413 = true; DRAWERS.d.position.z += 0.25; pages(); }
  read(...TXT.d413);
});
// Dr. Lin
act(LIN.hit, () => (LIN.frozen ? 'Dr. Lin' : 'Talk to Dr. Lin'), () => {
  if (LIN.frozen) { say([['Dr. Lin', 'Go on. Look at th—'], ['Dr. Lin', 'Go on. Look at th—'], ['Dr. Lin', 'Go on. Look at th—']]); return; }
  if (ST.phase !== 'play') return;
  if (ST.hasFile) { fakeEnding(); return; }
  if (!ST.talkedLin) {
    ST.talkedLin = true;
    say([['Dr. Lin', 'Good morning, Arthur. Sit, if you like.'], ['Dr. Lin', 'One last exercise, and I can sign your discharge.'], ['Dr. Lin', 'Your file is in Records, next door. Bring it to me.'],
      ['Dr. Lin', 'The door code is the day you came here. Month, then day.'], ['Dr. Lin', 'It is on your chart, if you must. But try to remember it yourself.']], () => pages());
  } else say([['Dr. Lin', 'Records, next door. The day you came here: month, then day.']]);
});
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
const KP_413_LED = box(0.01, 0.02, 0.02, new THREE.MeshBasicMaterial({ color: 0xff2020 }), CX1 - T / 2 - 0.04, 1.36, 0.9, { cast: false, keep: true });
act(hitBox(0.2, 0.3, 0.25, CX1 - 0.1, 1.3, 0.9), 'Keypad', () => {
  if (D413.open) { say([[null, 'Open.']]); return; }
  keypad(GREYED ? '1102' : null, () => { open413(); lockIt(); }, () => { if (!GREYED) say([[null, 'Nothing you type is right. It does not even seem to be listening.']]); });
});
act(hitBox(0.3, 2.1, 1.2, CX1 - 0.12, 1.05, 0), 'Ward 413', () => say([[null, GREYED ? 'Ward 413. It does not look grey. It looks heavier than everything else.' : 'Ward 413. No handle on this side. It is not on the directory.']]), () => !D413.open);
function open413() { D413.open = true; KP_413_LED.material.color.set(0x20ff40); noise(1.4, 'lowpass', 300, 0.8, 0.2); beep(80, 1.2, 0.08, 'sawtooth'); pages(); }
// the computer
act(hitBox(0.6, 0.6, 0.6, 70.8, 1.05, 0), 'Use the computer', () => upload(), () => ST.phase === 'play' || ST.phase === 'broken');

// what you are looking at, within reach
const ray = new THREE.Raycaster(); ray.far = 2.3; const CENTER = new THREE.Vector2(0, 0);
let AIM = null;
function aimTick() {
  AIM = null;
  if (!(ST.phase === 'play' || ST.phase === 'broken') || READING || KEYPAD) { PROMPT.style.opacity = '0'; return; }
  ray.setFromCamera(CENTER, camera);
  const hits = ray.intersectObjects(RAYABLE, false);
  for (const h of hits) {
    const A = ACTS.find((a) => a.hit === h.object);
    if (A) { if (A.on()) { AIM = A; break; } continue; }
    if (h.object.material && h.object.material.visible === false) continue;
    break;   // a wall (or a door) in the way
  }
  if (AIM) { PROMPT.innerHTML = '<kbd>E</kbd>' + AIM.label(); PROMPT.style.opacity = '1'; } else PROMPT.style.opacity = '0';
}

/* ================= the story ================= */
// ---------- waking up ----------
const LIE = { pos: new THREE.Vector3(BED.x - 0.6, 0.98, BED.z), yaw: -Math.PI / 2, pitch: 0.95 };
const STAND = { pos: new THREE.Vector3(17.75, 0, -3.25), yaw: Math.atan2(-(19 - 17.75), -(-1.6 + 3.25)) };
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
function toPlay() { ST.phase = 'play'; pages(); }

// ---------- the fake ending ----------
const WINDOW_C = new THREE.Vector3(37.5, 1.75, -RZ);
function lookAtYawPitch(from, to) { const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z; return [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))]; }
const END = { y0: 0, p0: 0, y1: 0, p1: 0 };
function fakeEnding() {
  ST.phase = 'talk'; ST.hasFile = false; ST.gaveFile = true; P.vel.set(0, 0, 0); PROMPT.style.opacity = '0';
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
  renderer.toneMappingExposure = 1 + ease((t - 1) / 5) * 0.9; SKY_U.uSun.value = ease((t - 0.5) / 5); BEAM.material.opacity = ease((t - 1) / 5) * 0.07;
  FADE.style.background = '#fff8ea'; FADE.style.opacity = String(ease((t - 3) / 4) * 0.5);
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
  FADE.style.opacity = String(0.5 - ease(t / 3) * 0.38); renderer.toneMappingExposure = 1.9 - ease(t / 3) * 0.6;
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
    VIEW.roll = (Math.random() - 0.5) * 0.04; renderer.toneMappingExposure = 1.4 + Math.random();
    return;
  }
  if (!GREYED) {   // the cut
    goGrey(); CRED.style.display = 'none'; FADE.style.opacity = '0'; renderer.toneMappingExposure = 1; VIEW.roll = 0;
    ERR.innerHTML = '<div class="big">shader compilation failed</div><div>ERROR: 0:407: \'cure\' : undeclared identifier<br>ERROR: 0:407: \'sunlight\' : no matching overloaded function found<br>ERROR: 0:413: \'discharge\' : l-value required<br>WARNING: falling back to untextured geometry</div>';
    ERR.style.display = 'flex'; SAVE.set('hospTwist', true); beep(55, 2.2, 0.12, 'sawtooth');
  }
  if (t > 5.4) {
    ERR.style.transition = 'opacity 1.5s'; ERR.style.opacity = '0'; setTimeout(() => { ERR.style.display = 'none'; ERR.style.opacity = '1'; ERR.style.transition = ''; }, 1600);
    P.yaw = VIEW.yaw; P.pitch = VIEW.pitch; VIEW.k = 0; ST.phase = 'broken'; pages();
  }
}
// ---------- out: the computer behind 413 ----------
function upload() {
  ST.phase = 'upload'; ST.t = 0; P.vel.set(0, 0, 0); PROMPT.style.opacity = '0';
  VIEW.pos.set(P.pos.x, P.pos.y + EYE, P.pos.z); END.y0 = P.yaw; END.p0 = P.pitch;
  [END.y1, END.p1] = lookAtYawPitch(new THREE.Vector3(70.0, 1.45, 0), new THREE.Vector3(70.64, 1.05, 0));
  SAVE.set('hospDone', true); beep(440, 0.1, 0.05, 'square');
}
function uploadTick(dt) {
  ST.t += dt; const t = ST.t, k = ease(t / 1.6); VIEW.k = 1;
  VIEW.pos.set(lerp(P.pos.x, 70.05, k), lerp(P.pos.y + EYE, 1.38, k), lerp(P.pos.z, 0, k));
  VIEW.yaw = END.y0 + wrapPi(END.y1 - END.y0) * k; VIEW.pitch = lerp(END.p0, END.p1, k);
  const L = ['KERNEL // WARD 413', 'MAINTENANCE TERMINAL', ''];
  if (t > 1.0) L.push('> release anchor ALZHEIMER'); if (t > 1.8) L.push('  anchor released.'); if (t > 2.5) L.push('> upload --subject 413 --to REAL');
  const pct = t > 2.8 ? clamp((t - 2.8) / 4, 0, 1) : null; if (pct != null && pct >= 1) L.push('  done. wake up, Arthur.');
  if (Math.floor(t * 10) !== Math.floor((t - dt) * 10)) drawTerm(L, pct);
  if (t > 7.2) { FADE.style.background = '#fff'; FADE.style.opacity = String(ease((t - 7.2) / 1.6)); }
  if (t > 9.0 && !ST.left) { ST.left = true; FADE.style.background = '#000'; FADE.style.opacity = '1'; setTimeout(() => { (window.scfGo ? scfGo('blacktower.html') : (location.href = 'blacktower.html')); }, 800); }
}

/* ================= the G book ================= */
function pages() {
  if (!window.SCF_G) return;
  window.SCF_G.setPages(() => {
    const ps = [{ t: 'Memory Care, 4F', html: '<p>A hospital floor: clean, quiet, sunny. Ward 407 is yours.</p><p><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk, hold <kbd>Shift</kbd> to walk faster. <kbd>E</kbd> to read, use or talk, when you are close enough. Keypads take the number keys and <kbd>Enter</kbd>.</p>' }];
    if (!GREYED) {
      if (ST.hasFile) ps.push({ t: 'Your file', html: '<p>You have your file. Dr. Lin is waiting for it.</p>' });
      else if (ST.talkedLin) ps.push({ t: 'The exercise', html: '<p>Your file is in Records, next door to Dr. Lin. The code is the day you came here, month then day.</p>' });
      else ps.push({ t: 'Dr. Lin', html: '<p>Her office is at the end of the hall.</p>' });
    } else {
      ps.push({ t: 'Untextured', html: '<p>Nothing here was finished. Read things again: what is printed on them now is what was always underneath.</p>' + (D413.open ? '<p>413 is open.</p>' : '') });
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
  keys[e.code] = true; if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat) {
    if (SAY && (ST.phase === 'talk' || ST.phase === 'intro')) { nextLine(); return; }
    if (AIM) { if (SAY) { SAY = null; SUB.style.opacity = '0'; } AIM.fn(); }
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; });

/* ================= starting ================= */
if (/twist/.test(HASH) || /deep/.test(HASH) || SAVE.get('hospTwist')) {
  goGrey(); ST.gaveFile = true; ST.phase = 'broken';
  P.pos.set(37.6, 0, -3.0); P.yaw = 0; P.pitch = -0.05;
  if (/deep/.test(HASH)) { open413(); P.pos.set(38.6, 0, 0); P.yaw = -Math.PI / 2; }
  pages();
} else if (/nointro/.test(HASH)) { P.pos.copy(STAND.pos); P.yaw = STAND.yaw; toPlay(); }
else startIntro();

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
    else if (ST.phase === 'play' || ST.phase === 'broken') { if (!READING && !KEYPAD) step(dt); }
    else if (ST.phase === 'sun') sunTick(dt);
    else if (ST.phase === 'credits') creditsTick(dt);
    else if (ST.phase === 'freeze') freezeTick(dt);
    else if (ST.phase === 'upload') uploadTick(dt);
    for (const id in DOORS) DOORS[id].tick(dt);
  }
  // Ward 413, before: the one thing in the hospital that does not hold together. Now and then it drops to grey for an instant.
  if (!GREYED) {
    if ((flickT -= dt) < 0) {
      flickOn = !flickOn; flickT = flickOn ? 0.04 + Math.random() * 0.16 : 0.3 + Math.random() * 2.2;
      D413.slab.material = flickOn ? GREY : D413.mat; D413.plate.visible = !flickOn; SIGN413.material = flickOn ? SIGN413.userData.greyMat : SIGN413.userData.cleanMat || SIGN413.material;
      if (!SIGN413.userData.cleanMat && !flickOn) SIGN413.userData.cleanMat = SIGN413.material;
      if (flickOn && P.pos.x > 30) noise(0.05, 'bandpass', 4000, 3, 0.03);
    }
  } else { D413.slab.material = D413.mat; D413.plate.visible = true; }
  // Dr. Lin breathes, and looks at you; once it breaks, she stops mid-gesture, arms out
  if (!LIN.frozen) { LIN.t += dt; LIN.body.scale.y = 1 + Math.sin(LIN.t * 1.6) * 0.006; const dx = camera.position.x - LIN.g.position.x, dz = camera.position.z - LIN.g.position.z; const want = Math.atan2(dx, dz); LIN.g.rotation.y += wrapPi(want - LIN.g.rotation.y) * Math.min(1, dt * 2); LIN.head.rotation.x = -Math.atan2(camera.position.y - 1.72, Math.hypot(dx, dz)) * 0.8; LIN.head.rotation.z = Math.sin(LIN.t * 0.7) * 0.04; LIN.rec.visible = Math.sin(LIN.t * 4) > -0.3; }
  else { LIN.aL.rotation.set(0, 0, -Math.PI / 2); LIN.aR.rotation.set(0, 0, Math.PI / 2); LIN.body.scale.y = 1; LIN.head.rotation.set(0.12, 0, 0.18); }
  // the real ward's heartbeat
  { const tt = GREY_U.uTime.value * 0.9, x = tt - Math.floor(tt), b = Math.exp(-Math.pow((x - 0.08) * 18, 2)) + 0.55 * Math.exp(-Math.pow((x - 0.26) * 16, 2));
    M.realGlow.emissiveIntensity = 0.8 + 1.6 * b; for (let i = 0; i < DEEP_L.length - 1; i++) DEEP_L[i].intensity = 6 + 10 * b; }
  if (hum && AC) { hum.gain.value = GREYED ? 0.02 : 0.012; air.gain.value = GREYED ? 0.015 : 0.05; }
  placeCamera(); aimTick();
  DOT.style.opacity = (ST.phase === 'play' || ST.phase === 'broken') && !READING && !KEYPAD ? '1' : '0';
  composer.render();
}
requestAnimationFrame(frame);
// a handle for testing from the console
window.__hosp = { ST, P, camera, DOORS, goGrey, LIN, fakeEnding, upload, renderer, scene,
  tp(x, z, yaw, pitch) { P.pos.set(x, 0, z); P.yaw = yaw || 0; P.pitch = pitch || 0; P.vel.set(0, 0, 0); },
  skipIntro() { SAY = null; SUB.style.opacity = '0'; VIEW.k = 0; LIDS.style.display = 'none'; P.pos.copy(STAND.pos); P.yaw = STAND.yaw; toPlay(); },
  give() { ST.hasFile = true; }, open413, speed(k) { TS = k; } };
