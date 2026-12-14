// SEWER: an old brick sewer, and what lies past it. One long barrel vault with a channel of murky running water down the middle and a
// raised walkway on each side, a tube railing along the right one and a plank bridge across. At the far end the tunnel forks into two lower
// arches. The left one ends at a grate. The right one goes on through two more junctions (a T and a three-way room): one way on at each,
// the others stop after a few metres (bars, a fall of brick, a pipe too small). Nothing is written anywhere: the way on is where the water
// comes from, where the cable on the vault goes, where the lamps are, and at the last junction where the cold air and the hum come from.
// The last passage opens high in the wall of the machine abyss: a shaft hundreds of metres across and deep, pipes you could drive a train
// through, machines stacked level on level, grey light falling through the haze. A catwalk leads out onto one of the great pipes.
// By the back wall of the tunnel is a flooded drop shaft: sewer.html#frompool (or sessionStorage scfFrom = 'poolShaft') starts you under
// its water, rising, and puts you on the walkway.
// Everything is drawn in code (brick, stone, rust, water, steel): no image files. No story, no items, nothing on screen. Always first person.
// Layout (metres): the tunnel runs along -Z from the back wall (z = 4) to the fork (z = -70). x = 0 is the middle of the channel.
// The route: right at the fork, left (north) in the T room, right (east) in the three-way room, then the passage bends north to the abyss.
// Debug: sewer.html#fork, #bridge, #back, #branch, #branch2, #maze (the fork), #j2, #j3, #abyss (the last passage), #catwalk, #pipe, #view,
// #balcony, #frompool; window.__sw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------------------------------------------------------- */
/* measures                                                          */
/* ---------------------------------------------------------------- */
const W = 3.3;            // half the tunnel's width
const SPR = 1.7;          // where the side walls end and the vault begins (crown at SPR + W = 5.0)
const CH = 1.5;           // half the channel's width along the tunnel
const CHF = 2.1;          // ...and at the fork, where it widens to feed both branches
const FLOOR_Y = -1.1;     // the channel's bed
const WATER_Y = -0.55;
const Z0 = 4, ZF = -70;   // back wall, fork wall
const KERB = 0.34, KERB_H = 0.07;
const BR = { cx: 1.85, half: 1.45, spr: 1.5, kerb: 0.25, L: 22, straight: 4, rad: 14, step: 0.5 };   // a branch (u: across it, + is away from the pillar)
const BRIDGE_Z = -50, BRIDGE_HW = 0.7, DECK_Y = 0.1;
const TU = 1.55, TV = 2.05;  // what one tile of the brick texture covers (8 bricks long, 32 courses)
const edge = (z) => lerp(CH, CHF, sstep(-62, -68, z));   // half the channel's width at z

/* ---------------------------------------------------------------- */
/* renderer, scene, camera                                           */
/* ---------------------------------------------------------------- */
const canvas = document.getElementById('c');
canvas.style.display = 'block';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;   // nothing that casts a shadow ever moves: drawn once (see the frame)
const FOG = new THREE.Color(0x17150e);
const scene = new THREE.Scene();
scene.background = FOG.clone();
scene.fog = new THREE.FogExp2(FOG.getHex(), 0.026);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 160); camera.rotation.order = 'YXZ';
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------------------------------------------------------------- */
/* textures, drawn in code                                           */
/* ---------------------------------------------------------------- */
// smooth noise that tiles: a cx by cy lattice of random values, blended
function tnoise(S, cx, cy, rnd) {
  const g = new Float32Array(cx * cy); for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const fy = y / S * cy, iy = Math.floor(fy), iy1 = (iy + 1) % cy; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < S; x++) {
      const fx = x / S * cx, ix = Math.floor(fx), ix1 = (ix + 1) % cx; let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
      const a = g[iy * cx + ix], b = g[iy * cx + ix1], c = g[iy1 * cx + ix], d = g[iy1 * cx + ix1];
      out[y * S + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}
function fbm(S, cx, cy, oct, rnd) {
  const out = new Float32Array(S * S); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) { const n = tnoise(S, cx << o, cy << o, rnd); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function mkCanvas(S) { const cv = document.createElement('canvas'); cv.width = cv.height = S; return cv; }
function tex(cv, srgb) {
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// a normal map from heights (0..255), tiling
function normalCanvas(h, S, k) {
  const cv = mkCanvas(S), g = cv.getContext('2d'), im = g.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const xl = (x + S - 1) % S, xr = (x + 1) % S, yu = (y + S - 1) % S, yd = (y + 1) % S;
    let nx = (h[y * S + xl] - h[y * S + xr]) * k, ny = (h[yd * S + x] - h[yu * S + x]) * k; const l = Math.hypot(nx, ny, 1);
    nx /= l; ny /= l; const i = (y * S + x) * 4;
    d[i] = nx * 127 + 128; d[i + 1] = ny * 127 + 128; d[i + 2] = 127 / l + 128; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return cv;
}
// brickwork in running bond: colour, normal and roughness, all tiling
function brickSet(o) {
  const S = o.size, cols = o.cols, rows = o.rows, bw = S / cols, bh = S / rows, m = o.joint, rnd = rng(o.seed);
  const cC = mkCanvas(S), gC = cC.getContext('2d'), cH = mkCanvas(S), gH = cH.getContext('2d'), cR = mkCanvas(S), gR = cR.getContext('2d');
  gC.fillStyle = 'rgb(' + o.mortar.join(',') + ')'; gC.fillRect(0, 0, S, S);
  gH.fillStyle = 'rgb(70,70,70)'; gH.fillRect(0, 0, S, S);
  gR.fillStyle = 'rgb(240,240,240)'; gR.fillRect(0, 0, S, S);
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2, row = [];
    for (let c = 0; c < cols; c++) {
      const a = o.palette[Math.floor(rnd() * o.palette.length)], b = o.palette[Math.floor(rnd() * o.palette.length)], t = rnd() * 0.6, l = 0.78 + rnd() * 0.4;
      const burnt = rnd() < 0.08 ? 0.55 : 1;
      row.push({ col: [0, 1, 2].map((i) => Math.round(clamp(lerp(a[i], b[i], t) * l * burnt, 0, 255))), h: 165 + rnd() * 60, ro: 150 + rnd() * 90, dx: (rnd() - 0.5) * 2, dy: (rnd() - 0.5) * 1.6 });
    }
    for (let c = -1; c < cols; c++) {
      const k = row[(c + cols) % cols], x = c * bw + off + m / 2 + k.dx, y = r * bh + m / 2 + k.dy, w = bw - m, hh = bh - m;
      gC.fillStyle = 'rgb(' + k.col.join(',') + ')'; gC.fillRect(x, y, w, hh);
      // a darker lower edge and a paler top edge: worn arrises
      gC.fillStyle = 'rgba(0,0,0,0.22)'; gC.fillRect(x, y + hh - 2, w, 2); gC.fillStyle = 'rgba(255,235,200,0.10)'; gC.fillRect(x, y, w, 2);
      const hv = Math.round(k.h); gH.fillStyle = 'rgb(' + hv + ',' + hv + ',' + hv + ')'; gH.fillRect(x, y, w, hh);
      gH.fillStyle = 'rgba(70,70,70,0.45)'; gH.fillRect(x, y, w, 1.5); gH.fillRect(x, y + hh - 1.5, w, 1.5); gH.fillRect(x, y, 1.5, hh); gH.fillRect(x + w - 1.5, y, 1.5, hh);
      const rv = Math.round(k.ro); gR.fillStyle = 'rgb(' + rv + ',' + rv + ',' + rv + ')'; gR.fillRect(x, y, w, hh);
    }
  }
  // grain, soot and salt over everything
  const grain = fbm(S, 64, 64, 3, rnd), blot = fbm(S, 4, 4, 4, rnd);
  const iC = gC.getImageData(0, 0, S, S), iH = gH.getImageData(0, 0, S, S), iR = gR.getImageData(0, 0, S, S), h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const gq = grain[i], bq = blot[i], k = (0.68 + gq * 0.6) * (0.62 + bq * 0.7), salt = sstep(0.66, 0.8, bq) * 0.25 * o.salt;
    for (let c = 0; c < 3; c++) iC.data[i * 4 + c] = clamp(iC.data[i * 4 + c] * k * (1 - salt) + o.saltCol[c] * salt, 0, 255);
    h[i] = clamp(iH.data[i * 4] + (gq - 0.5) * 70, 0, 255);
    const rr = clamp(iR.data[i * 4] + (gq - 0.5) * 60, 0, 255); iR.data[i * 4] = iR.data[i * 4 + 1] = iR.data[i * 4 + 2] = rr;
  }
  gC.putImageData(iC, 0, 0); gR.putImageData(iR, 0, 0);
  return { map: tex(cC, true), normalMap: tex(normalCanvas(h, S, o.bump), false), roughnessMap: tex(cR, false) };
}
// cast stone blocks (kerbs, the cutwater): a joint every half tile
function stoneSet(seed) {
  const S = 512, rnd = rng(seed), a = fbm(S, 6, 6, 5, rnd), b = fbm(S, 48, 48, 2, rnd);
  const cC = mkCanvas(S), gC = cC.getContext('2d'), iC = gC.createImageData(S, S), cR = mkCanvas(S), gR = cR.getContext('2d'), iR = gR.createImageData(S, S), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, jx = Math.min(x % 256, 256 - (x % 256)), joint = jx < 3 ? 1 : 0, v = (0.55 + a[i] * 0.6) * (0.85 + b[i] * 0.3) * (joint ? 0.45 : 1);
    iC.data[i * 4] = clamp(126 * v, 0, 255); iC.data[i * 4 + 1] = clamp(112 * v, 0, 255); iC.data[i * 4 + 2] = clamp(92 * v, 0, 255); iC.data[i * 4 + 3] = 255;
    h[i] = joint ? 60 : 170 + (b[i] - 0.5) * 80 + (a[i] - 0.5) * 60;
    const r = clamp(150 + (a[i] - 0.5) * 160 + joint * 60, 0, 255); iR.data[i * 4] = iR.data[i * 4 + 1] = iR.data[i * 4 + 2] = r; iR.data[i * 4 + 3] = 255;
  }
  gC.putImageData(iC, 0, 0); gR.putImageData(iR, 0, 0);
  return { map: tex(cC, true), normalMap: tex(normalCanvas(h, S, 0.02), false), roughnessMap: tex(cR, false) };
}
// rust and scale for the pipes
function rustSet(seed) {
  const S = 256, rnd = rng(seed), a = fbm(S, 5, 5, 5, rnd), b = fbm(S, 40, 40, 2, rnd);
  const cC = mkCanvas(S), gC = cC.getContext('2d'), iC = gC.createImageData(S, S), cR = mkCanvas(S), gR = cR.getContext('2d'), iR = gR.createImageData(S, S), h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const t = sstep(0.4, 0.62, a[i]), v = 0.7 + b[i] * 0.6;
    iC.data[i * 4] = clamp(lerp(58, 132, t) * v, 0, 255); iC.data[i * 4 + 1] = clamp(lerp(54, 70, t) * v, 0, 255); iC.data[i * 4 + 2] = clamp(lerp(50, 38, t) * v, 0, 255); iC.data[i * 4 + 3] = 255;
    h[i] = 120 + t * 60 + (b[i] - 0.5) * 90;
    const r = clamp(lerp(110, 235, t) + (b[i] - 0.5) * 50, 0, 255); iR.data[i * 4] = iR.data[i * 4 + 1] = iR.data[i * 4 + 2] = r; iR.data[i * 4 + 3] = 255;
  }
  gC.putImageData(iC, 0, 0); gR.putImageData(iR, 0, 0);
  return { map: tex(cC, true), normalMap: tex(normalCanvas(h, S, 0.02), false), roughnessMap: tex(cR, false) };
}
// tread plate for the bridge: raised lozenges, two ways
function plateSet() {
  const S = 256, cH = mkCanvas(S), g = cH.getContext('2d'); g.fillStyle = '#505050'; g.fillRect(0, 0, S, S); g.fillStyle = '#d0d0d0';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.save(); g.translate(x * 32 + 16, y * 32 + 16); g.rotate((x + y) % 2 ? 0.785 : -0.785); g.beginPath(); g.ellipse(0, 0, 12, 3.2, 0, 0, 6.3); g.fill(); g.restore(); }
  const im = g.getImageData(0, 0, S, S), h = new Float32Array(S * S), rnd = rng(77), n = fbm(S, 6, 6, 4, rnd);
  const cC = mkCanvas(S), gC = cC.getContext('2d'), iC = gC.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { h[i] = im.data[i * 4]; const v = (0.62 + n[i] * 0.5) * (h[i] > 128 ? 1.12 : 0.9), ru = sstep(0.58, 0.72, n[i]);
    iC.data[i * 4] = clamp(lerp(118, 120, ru) * v, 0, 255); iC.data[i * 4 + 1] = clamp(lerp(122, 78, ru) * v, 0, 255); iC.data[i * 4 + 2] = clamp(lerp(124, 48, ru) * v, 0, 255); iC.data[i * 4 + 3] = 255; }
  gC.putImageData(iC, 0, 0);
  return { map: tex(cC, true), normalMap: tex(normalCanvas(h, S, 0.02), false) };
}
// what the damp does, looked up by where a surface is in the world: R long drips down the walls, G blotches (the tide line, puddles), B salt
function grimeTex() {
  const S = 512, rnd = rng(4242), st = fbm(S, 48, 2, 2, rnd), bl = fbm(S, 5, 5, 5, rnd), st2 = fbm(S, 90, 3, 2, rnd), fine = fbm(S, 24, 24, 3, rnd);
  const cv = mkCanvas(S), g = cv.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    im.data[i * 4] = sstep(0.52, 0.72, st[i]) * (0.5 + bl[i]) * 170;
    im.data[i * 4 + 1] = clamp(bl[i] * 0.75 + fine[i] * 0.25, 0, 1) * 255;
    im.data[i * 4 + 2] = sstep(0.6, 0.78, st2[i]) * sstep(0.4, 0.6, bl[i]) * 255;
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tex(cv, false);
}
function glowTex() {
  const S = 128, cv = mkCanvas(S), g = cv.getContext('2d'), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function streamTex() {
  const S = 64, cv = mkCanvas(S), g = cv.getContext('2d'), rnd = rng(9), n = fbm(S, 16, 3, 2, rnd), im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, e = Math.sin(x / (S - 1) * Math.PI);
    im.data[i * 4] = 226; im.data[i * 4 + 1] = 214; im.data[i * 4 + 2] = 160; im.data[i * 4 + 3] = clamp((0.25 + n[i] * 1.1) * e, 0, 1) * 235; }
  g.putImageData(im, 0, 0); const t = tex(cv, true); return t;
}

const TX = {
  wall: brickSet({ size: 1024, cols: 8, rows: 32, joint: 6, seed: 11, bump: 0.022, salt: 1, saltCol: [176, 164, 140],
    palette: [[134, 76, 54], [112, 62, 48], [148, 98, 64], [96, 60, 50], [142, 112, 78], [122, 72, 50], [104, 78, 60]], mortar: [70, 62, 52] }),
  pave: brickSet({ size: 512, cols: 4, rows: 16, joint: 5, seed: 23, bump: 0.02, salt: 0.5, saltCol: [120, 112, 96],
    palette: [[116, 72, 54], [98, 64, 50], [126, 86, 62], [86, 62, 52]], mortar: [58, 52, 44] }),
  stone: stoneSet(31), rust: rustSet(41), plate: plateSet(), grime: grimeTex(), glow: glowTex(), stream: streamTex(),
};

/* ---------------------------------------------------------------- */
/* materials                                                         */
/* ---------------------------------------------------------------- */
// Damp, added to a standard material by where the surface is in the world.
//  'wall': dark and wet below a ragged tide line, long drips from the vault, salt bloom above
//  'floor': puddles lying in the low places, the rest damp
function damp(mat, mode) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrime = { value: TX.grime };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const wall = `
      vec4 gA = texture2D(uGrime, vec2((vWp.z + vWp.x * 0.35) * 0.12, vWp.y * 0.15));
      vec4 gB = texture2D(uGrime, vec2((vWp.z - vWp.x * 0.2) * 0.031 + 0.37, vWp.y * 0.07 + 0.11));
      float tide = 1.0 - smoothstep(1.0, 1.3, vWp.y + (gB.g - 0.5) * 0.9 + (gA.g - 0.5) * 0.3);
      float drip = gA.r * (0.35 + 0.65 * gB.g);
      sWet = clamp(tide + drip * 0.8, 0.0, 1.0);
      diffuseColor.rgb *= 0.5 + 0.62 * smoothstep(0.28, 0.72, gB.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.40, 0.34), gA.b * 0.2 * (1.0 - tide));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.20, 0.15), tide * (0.35 + 0.3 * gA.g));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.52, 0.42), sWet);
      diffuseColor.rgb *= 0.5 + 0.5 * smoothstep(-1.1, 0.3, vWp.y);`;
    const floor = `
      vec4 gA = texture2D(uGrime, vWp.xz * 0.21);
      vec4 gB = texture2D(uGrime, vWp.xz * 0.047 + 0.23);
      float pud = smoothstep(0.50, 0.60, gB.g * 0.7 + gA.g * 0.3);
      sPud = pud;
      sWet = clamp(0.45 + pud, 0.0, 1.0);
      diffuseColor.rgb *= mix(vec3(0.80), vec3(0.30, 0.31, 0.26), pud);`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nuniform sampler2D uGrime;\nfloat sWet = 0.0;\nfloat sPud = 0.0;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (mode === 'wall' ? wall : floor))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ' + (mode === 'wall' ? 'roughnessFactor * 0.42' : '0.05') + ', ' + (mode === 'wall' ? 'sWet' : 'sPud') + ');' + (mode === 'wall' ? '' : '\nroughnessFactor *= 0.75;'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, sPud * 0.92));');
  };
  mat.customProgramCacheKey = () => 'damp-' + mode;
  return mat;
}
// something for bare metal to mirror: a dim warm glow overhead, black below
const envMap = (() => {
  const es = new THREE.Scene(), sg = new THREE.SphereGeometry(10, 24, 12), col = [], p = sg.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, k = Math.pow(clamp(y * 0.5 + 0.5, 0, 1), 2.2); col.push(0.02 + 0.75 * k, 0.02 + 0.6 * k, 0.015 + 0.4 * k); }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(es, 0.02).texture; pm.dispose(); sg.dispose(); return t;
})();
TX.wall.map.repeat.set(1, 1);
const M = {
  brick: damp(new THREE.MeshStandardMaterial({ map: TX.wall.map, normalMap: TX.wall.normalMap, roughnessMap: TX.wall.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9), side: THREE.DoubleSide }), 'wall'),
  pave: damp(new THREE.MeshStandardMaterial({ map: TX.pave.map, normalMap: TX.pave.normalMap, roughnessMap: TX.pave.roughnessMap, roughness: 1, side: THREE.DoubleSide }), 'floor'),
  stone: damp(new THREE.MeshStandardMaterial({ map: TX.stone.map, normalMap: TX.stone.normalMap, roughnessMap: TX.stone.roughnessMap, roughness: 1, side: THREE.DoubleSide }), 'floor'),
  steel: new THREE.MeshStandardMaterial({ color: 0x9a9d9c, roughness: 0.42, metalness: 0.75, envMap, envMapIntensity: 0.55 }),
  plate: new THREE.MeshStandardMaterial({ map: TX.plate.map, normalMap: TX.plate.normalMap, roughness: 0.5, metalness: 0.6, envMap, envMapIntensity: 0.5 }),
  rust: new THREE.MeshStandardMaterial({ map: TX.rust.map, normalMap: TX.rust.normalMap, roughnessMap: TX.rust.roughnessMap, roughness: 1, metalness: 0.35, envMap, envMapIntensity: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.5, envMap, envMapIntensity: 0.3 }),
  bars: new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.85, metalness: 0.2 }),
  black: new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, fog: false }),
};
TX.plate.map.repeat.set(3, 1.2); TX.plate.normalMap.repeat.set(3, 1.2);

/* ---------------------------------------------------------------- */
/* building                                                          */
/* ---------------------------------------------------------------- */
// a surface swept along frames ({ o: where, n: the way across, s: how far along }); prof(frame) gives [u, y] points across it
function sweep(frames, prof, o = {}) {
  const su = o.su || TU, sv = o.sv || TV, pos = [], uv = [], idx = []; let m = 0;
  frames.forEach((f) => {
    const pts = prof(f); m = pts.length; let arc = o.v0 || 0;
    pts.forEach((p, j) => { if (j) arc += Math.hypot(p[0] - pts[j - 1][0], p[1] - pts[j - 1][1]); pos.push(f.o.x + f.n.x * p[0], p[1], f.o.z + f.n.z * p[0]); uv.push(f.s / su, arc / sv); });
  });
  for (let i = 0; i < frames.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (o.flat) g = g.toNonIndexed();
  g.computeVertexNormals(); return g;
}
function add(geo, mat, cast = false, recv = true) { const me = new THREE.Mesh(geo, mat); me.castShadow = cast; me.receiveShadow = recv; scene.add(me); return me; }
// loose parts, gathered by material and joined into one mesh each at the end
const parts = new Map();
function part(mat, geo) { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo); }
const _q = new THREE.Quaternion(), _up = new V3(0, 1, 0), _m4 = new THREE.Matrix4(), _one = new V3(1, 1, 1);
function tube(mat, a, b, r, seg = 8) {
  const d = new V3().subVectors(b, a), len = d.length(), g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  _q.setFromUnitVectors(_up, d.normalize()); _m4.compose(new V3().addVectors(a, b).multiplyScalar(0.5), _q, _one); g.applyMatrix4(_m4);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.8);
  part(mat, g);
}
function block(mat, x, y, z, w, h, d, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d); _m4.makeRotationFromEuler(new THREE.Euler(0, ry, rz)); _m4.setPosition(x, y, z); g.applyMatrix4(_m4); part(mat, g);
}

/* ---- frames ---- */
const mainFrames = [];
{
  const zs = []; for (let z = Z0; z > -62; z -= 2) zs.push(z); for (let z = -62; z >= ZF - 1e-6; z -= 0.5) zs.push(z);
  for (const z of zs) mainFrames.push({ o: new V3(0, 0, z), n: new V3(1, 0, 0), d: new V3(0, 0, -1), s: -z, z });
}
function branchFrames(sg, L) {
  const fr = []; fr.L = L; fr.step = BR.step; let x = sg * BR.cx, z = ZF;
  for (let i = 0; i <= Math.round(L / BR.step); i++) {
    const s = i * BR.step, phi = Math.max(0, s - BR.straight) / BR.rad, d = new V3(sg * Math.sin(phi), 0, -Math.cos(phi));
    fr.push({ o: new V3(x, 0, z), n: new V3(sg * Math.cos(phi), 0, Math.sin(phi)), d, s, sg });
    const ph2 = Math.max(0, s + BR.step / 2 - BR.straight) / BR.rad; x += sg * Math.sin(ph2) * BR.step; z -= Math.cos(ph2) * BR.step;
  }
  return fr;
}
const branches = [branchFrames(-1, BR.L), branchFrames(1, 26)];   // the left one ends at a grate; the right one turns a quarter circle and goes on
// a path of straight runs and turns: [length, how far it turns (radians, + to the right)]. th: 0 heads -Z, PI / 2 heads +X
function mkPath(x, z, th, segs, step = 0.5) {
  const fr = []; let s = 0;
  const put = () => fr.push({ o: new V3(x, 0, z), n: new V3(Math.cos(th), 0, Math.sin(th)), d: new V3(Math.sin(th), 0, -Math.cos(th)), s, th });
  put();
  for (const [len, turn] of segs) {
    const n = Math.round(len / step), dth = turn / n;
    for (let i = 0; i < n; i++) { const tm = th + dth / 2; x += Math.sin(tm) * step; z -= Math.cos(tm) * step; th += dth; s += step; put(); }
  }
  fr.L = s; fr.step = step; return fr;
}
function frameAt(fr, s) {
  const t = clamp(s / (fr.step || BR.step), 0, fr.length - 1), i = Math.min(fr.length - 2, Math.floor(t)), k = t - i, a = fr[i], b = fr[i + 1];
  return { o: new V3().lerpVectors(a.o, b.o, k), n: new V3().lerpVectors(a.n, b.n, k).normalize(), d: new V3().lerpVectors(a.d, b.d, k).normalize(), s };
}

/* ---- the main tunnel ---- */
const ARC = 28;
const vaultProf = (hw, spr, y0a, y0b) => () => {
  const p = [[-hw, y0a], [-hw, spr * 0.5], [-hw, spr]];
  for (let i = 1; i < ARC; i++) { const th = Math.PI * (1 - i / ARC); p.push([hw * Math.cos(th), spr + hw * Math.sin(th)]); }
  p.push([hw, spr], [hw, spr * 0.5], [hw, y0b]); return p;
};
add(sweep(mainFrames, vaultProf(W, SPR, 0, 0)), M.brick);
for (const sg of [-1, 1]) {
  add(sweep(sg < 0 ? mainFrames.slice(1) : mainFrames, (f) => [[sg * W, 0], [sg * (edge(f.z) + KERB), 0]], { su: 0.9, sv: 1.2 }), M.pave);   // the left one's first two metres: see the drop shaft
  add(sweep(mainFrames, (f) => { const e = edge(f.z); return [[sg * (e + KERB), 0], [sg * (e + KERB), KERB_H], [sg * (e + 0.06), KERB_H], [sg * e, KERB_H - 0.05], [sg * e, -0.1]]; }, { flat: true, su: 1.8, sv: 0.9 }), M.stone, true);
  add(sweep(mainFrames, (f) => { const e = edge(f.z); return [[sg * e, -0.1], [sg * e, FLOOR_Y]]; }), M.brick);
}

/* ---- the wall at the fork: two arches and the pillar between ---- */
{
  const sh = new THREE.Shape(), N = 24;
  sh.moveTo(-W, BR.spr); sh.lineTo(-W, SPR);
  for (let i = 1; i <= N; i++) { const th = Math.PI * (1 - i / N); sh.lineTo(W * Math.cos(th), SPR + W * Math.sin(th)); }
  sh.lineTo(W, BR.spr);
  for (let i = 1; i <= N; i++) { const th = Math.PI * i / N; sh.lineTo(BR.cx + BR.half * Math.cos(th), BR.spr + BR.half * Math.sin(th)); }
  sh.lineTo(BR.cx - BR.half, FLOOR_Y); sh.lineTo(-BR.cx + BR.half, FLOOR_Y); sh.lineTo(-BR.cx + BR.half, BR.spr);
  for (let i = 1; i < N; i++) { const th = Math.PI * i / N; sh.lineTo(-BR.cx + BR.half * Math.cos(th), BR.spr + BR.half * Math.sin(th)); }
  const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TU + 0.31, uv.getY(i) / TV);
  const me = add(g, M.brick, true); me.position.z = ZF;
  // the rings of bricks on end round each arch, standing a little proud
  for (const sg of [-1, 1]) {
    const pos = [], uvs = [], idx = [], K = 40, r0 = BR.half - 0.02, r1 = BR.half + 0.46;
    for (let i = 0; i <= K; i++) { const th = Math.PI * i / K, c = Math.cos(th), s = Math.sin(th);
      pos.push(sg * BR.cx + r0 * c, BR.spr + r0 * s, 0, sg * BR.cx + r1 * c, BR.spr + r1 * s, 0); uvs.push(0.02, th * BR.half / TV, 0.02 + (r1 - r0) / TU, th * BR.half / TV); }
    for (let i = 0; i < K; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx); rg.computeVertexNormals();
    const ring = add(rg, M.brick); ring.position.z = ZF + 0.05;
    // the inside of the ring's lip
    const lip = sweep([{ o: new V3(0, 0, ZF), n: new V3(1, 0, 0), s: 0 }, { o: new V3(0, 0, ZF + 0.05), n: new V3(1, 0, 0), s: 0.05 }], () => { const p = []; for (let i = 0; i <= K; i++) { const th = Math.PI * i / K; p.push([sg * BR.cx + r1 * Math.cos(th), BR.spr + r1 * Math.sin(th)]); } return p; });
    add(lip, M.brick);
  }
  // a stone band on the pillar and the cutwater at its foot, splitting the flow
  block(M.stone, 0, 0.62, ZF + 0.04, BR.cx * 2 - BR.half * 2 + 0.1, 0.5, 0.12);
  const nz = ZF + 1.5, hw = BR.cx - BR.half, yb = FLOOR_Y, yt = 0.38, yn = -0.12;
  const cp = [-hw, yb, ZF, 0, yb, nz, -hw, yt, ZF, 0, yn, nz, hw, yb, ZF, hw, yt, ZF];
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  cg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.8, 0, 0, 0.8, 0.8, 0.5, 1.6, 0, 1.6, 0.8], 2));
  cg.setIndex([0, 1, 2, 2, 1, 3, 1, 4, 3, 3, 4, 5, 2, 3, 5]);
  const cut = add(cg.toNonIndexed(), M.stone, true); cut.geometry.computeVertexNormals();
}

/* ---- the back wall: the water leaves under a low arch with bars ---- */
{
  const sh = new THREE.Shape(), N = 24, ay = 0.15, ah = 0.85;
  sh.moveTo(-W, 0); sh.lineTo(-W, SPR);
  for (let i = 1; i <= N; i++) { const th = Math.PI * (1 - i / N); sh.lineTo(W * Math.cos(th), SPR + W * Math.sin(th)); }
  sh.lineTo(W, 0); sh.lineTo(CH, 0);
  for (let i = 0; i <= N; i++) { const th = Math.PI * i / N; sh.lineTo(CH * Math.cos(th), ay + ah * Math.sin(th)); }
  sh.lineTo(-CH, 0);
  const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TU + 0.13, uv.getY(i) / TV);
  const me = add(g, M.brick); me.position.z = Z0; me.rotation.y = Math.PI;
  const fr = [Z0, Z0 + 2, Z0 + 4.5].map((z) => ({ o: new V3(0, 0, z), n: new V3(1, 0, 0), s: -z }));
  add(sweep(fr, () => { const p = [[-CH, FLOOR_Y], [-CH, ay]]; for (let i = 1; i < 12; i++) { const th = Math.PI * (1 - i / 12); p.push([CH * Math.cos(th), ay + ah * Math.sin(th)]); } p.push([CH, ay], [CH, FLOOR_Y]); return p; }), M.brick);
  const cap = add(new THREE.PlaneGeometry(4, 3), M.black, false, false); cap.position.set(0, 0, Z0 + 4.4);
  for (let x = -1.25; x <= 1.26; x += 0.25) tube(M.bars, new V3(x, FLOOR_Y, Z0 + 0.12), new V3(x, ay + ah * Math.sqrt(Math.max(0, 1 - x * x / (CH * CH))), Z0 + 0.12), 0.02, 6);
  tube(M.bars, new V3(-CH, 0.25, Z0 + 0.14), new V3(CH, 0.25, Z0 + 0.14), 0.025, 6);
}

/* ---- passages ---- */
const archY = (u, hw, spr) => spr + Math.sqrt(Math.max(0, hw * hw - u * u));
const brArch = (u) => archY(u, BR.half, BR.spr);
// one with a channel on its low side (u < kerb) and a ledge to walk on: walls and vault, ledge, kerb, the channel's side
function passageA(fr, cast = false) {
  const k0 = BR.kerb;
  add(sweep(fr, () => { const p = [[-BR.half, FLOOR_Y], [-BR.half, 0], [-BR.half, BR.spr]]; for (let i = 1; i < 16; i++) { const th = Math.PI * (1 - i / 16); p.push([BR.half * Math.cos(th), BR.spr + BR.half * Math.sin(th)]); } p.push([BR.half, BR.spr], [BR.half, 0]); return p; }, { v0: 1.1 }), M.brick, cast);
  add(sweep(fr, () => [[BR.half, 0], [k0 + KERB, 0]], { su: 0.9, sv: 1.2 }), M.pave);
  add(sweep(fr, () => [[k0 + KERB, 0], [k0 + KERB, KERB_H], [k0 + 0.06, KERB_H], [k0, KERB_H - 0.05], [k0, -0.1]], { flat: true, su: 1.8, sv: 0.9 }), M.stone);
  add(sweep(fr, () => [[k0, -0.1], [k0, FLOOR_Y]]), M.brick);
}
// a dry one: a vault over a paved floor
function passageB(fr, hw, spr) {
  add(sweep(fr, () => { const p = [[-hw, 0], [-hw, spr]]; for (let i = 1; i < 14; i++) { const th = Math.PI * (1 - i / 14); p.push([hw * Math.cos(th), spr + hw * Math.sin(th)]); } p.push([hw, spr], [hw, 0]); return p; }), M.brick);
  add(sweep(fr, () => [[hw, 0], [-hw, 0]], { su: 0.9, sv: 1.2 }), M.pave);
}
// bars across a passage (k0: the channel's edge, where the bars go down to its bed; null in a dry one)
function grate(fr, s, hw, spr, k0) {
  const f = frameAt(fr, s), at = (u, y) => new V3(f.o.x + f.n.x * u, y, f.o.z + f.n.z * u);
  for (let u = -hw + 0.12; u < hw; u += 0.2) tube(M.bars, at(u, k0 !== null && u < k0 ? FLOOR_Y : 0), at(u, archY(u, hw, spr)), 0.022, 6);
  for (const y of [0.55, 1.45, 2.3]) { if (y > spr + hw - 0.2) continue; const hu = Math.min(hw, Math.sqrt(Math.max(0, hw * hw - Math.pow(Math.max(0, y - spr), 2)))); tube(M.bars, at(-hu, y), at(hu, y), 0.03, 6); }
}
// black across a passage: nothing past it
function blackCap(f, hw, top) {
  const cg = new THREE.BufferGeometry(), c = (u, y) => [f.o.x + f.n.x * u, y, f.o.z + f.n.z * u];
  cg.setAttribute('position', new THREE.Float32BufferAttribute([...c(-hw - 0.15, -1.3), ...c(hw + 0.15, -1.3), ...c(-hw - 0.15, top), ...c(hw + 0.15, top)], 3)); cg.setIndex([0, 1, 2, 2, 1, 3]);
  add(cg, M.black, false, false);
}
branches.forEach((fr) => passageA(fr, true));
grate(branches[0], BR.L - 0.6, BR.half, BR.spr, BR.kerb); blackCap(branches[0][branches[0].length - 1], BR.half, 3.2);

/* ---- the railing along the right walkway, open at the bridge ---- */
const RAIL_IN = 0.17;
{
  const run = (za, zb) => {
    const n = Math.max(1, Math.round(Math.abs(za - zb) / 1.8)), P = [];
    for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n); P.push(new V3(edge(z) + RAIL_IN, KERB_H, z)); }
    P.forEach((p, i) => {
      tube(M.steel, p, new V3(p.x, 1.08, p.z), 0.024);
      block(M.steel, p.x, KERB_H + 0.006, p.z, 0.1, 0.012, 0.1);
      if (i) for (const y of [0.56, 1.06]) tube(M.steel, new V3(P[i - 1].x, y, P[i - 1].z), new V3(p.x, y, p.z), 0.021);
    });
  };
  run(2.9, BRIDGE_Z + BRIDGE_HW + 0.08); run(BRIDGE_Z - BRIDGE_HW - 0.08, ZF + 0.5);
}

/* ---- the plank bridge ---- */
{
  const hx = CH + 0.62, z = BRIDGE_Z;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, 0.035, BRIDGE_HW * 2), M.plate); deck.position.set(0, DECK_Y - 0.0175, z); deck.castShadow = deck.receiveShadow = true; scene.add(deck);
  for (const dz of [-0.5, 0, 0.5]) block(M.dark, 0, KERB_H - 0.04, z + dz, hx * 2 - 0.1, 0.09, 0.06);
  for (const dz of [-BRIDGE_HW + 0.03, BRIDGE_HW - 0.03]) {
    const xs = [-hx + 0.05, -0.6, 0.6, hx - 0.05];
    xs.forEach((x) => tube(M.steel, new V3(x, DECK_Y, z + dz), new V3(x, 1.08, z + dz), 0.024));
    for (const y of [0.56, 1.06]) tube(M.steel, new V3(xs[0], y, z + dz), new V3(xs[3], y, z + dz), 0.021);
    block(M.steel, 0, DECK_Y + 0.05, z + dz, hx * 2, 0.1, 0.012);
  }
}

/* ---- pipes along the upper left wall, the conduit and cable along the vault ---- */
const vaultAt = (deg, inset = 0) => { const th = deg * Math.PI / 180; return [(W - inset) * Math.cos(th), SPR + (W - inset) * Math.sin(th)]; };
{
  const pipe = (x, y, r, za, zb, every) => {
    tube(M.rust, new V3(x, y, za), new V3(x, y, zb), r, 10);
    for (let z = za - 1.2; z > zb; z -= every) tube(M.rust, new V3(x, y, z + 0.05), new V3(x, y, z - 0.05), r + 0.022, 10);
    for (let z = za - 0.4; z > zb; z -= 3.2) { block(M.dark, (x - W) / 2 - 0.02, y - r - 0.015, z, W + x + 0.1, 0.03, 0.05); block(M.dark, -W + 0.02, y, z, 0.04, r * 2 + 0.16, 0.07); }
  };
  pipe(-3.02, 2.12, 0.105, Z0, ZF, 5.5);
  pipe(-3.04, 2.52, 0.055, Z0, ZF, 4.1);
  // a branch pipe dropping to the walkway, and one crossing over the vault
  tube(M.rust, new V3(-3.02, 2.12, -23), new V3(-3.02, 0, -23), 0.08, 10); tube(M.rust, new V3(-3.02, 0.03, -23), new V3(-3.02, 0, -23), 0.13, 10);
  tube(M.rust, new V3(-3.02, 1.05, -23), new V3(-3.02, 0.95, -23), 0.105, 10);
  const [cx, cy] = vaultAt(64, 0.03);
  tube(M.dark, new V3(cx, cy, Z0), new V3(cx, cy, ZF), 0.02, 6);
  for (let z = Z0 - 1; z > ZF; z -= 2) block(M.dark, cx, cy, z, 0.07, 0.03, 0.03, 0, (64 - 90) * Math.PI / 180);
  // a looser cable, sagging between its hooks
  const [kx, ky] = vaultAt(70, 0.05), pts = [];
  for (let z = Z0; z >= ZF; z -= 0.5) { const t = ((Z0 - z) % 3) / 3; pts.push(new V3(kx - 0.02, ky - 0.16 * 4 * t * (1 - t), z)); }
  part(M.dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.011, 5));
}

/* ---- lamps ---- */
const WARM = 0xffc070, HOT = 0xffd6a0, COOL = 0xb2e4e2, PALE = 0xcfeee0;
const LAMPS = [
  { z: -3, col: COOL, I: 55, range: 22 }, { z: -17, col: COOL, I: 50, range: 22 }, { z: -31, col: COOL, I: 50, range: 22 },
  { z: -45, col: PALE, I: 50, range: 22, shadow: true }, { z: -57, col: WARM, I: 55, range: 24, shadow: true }, { z: -66.3, col: HOT, I: 70, range: 28, shadow: true },
];
const lampPos = [], lampCol = [], lampRange = [];
// Lamps without shadows are 'sites': five real lights serve whichever five sites are nearest, fading as they change over,
// so the number of lights (and the shaders) never changes however many lamps the passages have.
const SITES = [], POOL = [];
function site(pos, col, I, range) { const s = { pos, col: new THREE.Color(col), I, range, fk: 1 }; SITES.push(s); return s; }
function poolLight(s) { const l = lampLight(s ? s.pos : new V3(0, -60, 0), s ? s.col : 0xffffff, s ? s.I : 0, s ? s.range : 10, false); POOL.push({ light: l, site: s || null, k: s ? 1 : 0, i: lampPos.length - 1 }); }
function lampLight(pos, col, I, range, shadow) {
  const l = new THREE.PointLight(col, I, range, 2); l.position.copy(pos);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.2; l.shadow.camera.far = range; l.shadow.bias = -0.003; l.shadow.normalBias = 0.04; }
  scene.add(l); lampPos.push(pos.clone()); lampCol.push(new THREE.Color(col).multiplyScalar(I)); lampRange.push(range);
  return l;
}
function glow(pos, col, size, op, fog) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog }));
  s.position.copy(pos); s.scale.setScalar(size); scene.add(s); return s;
}
const bulbs = new Map();
function bulbMat(col) { if (!bulbs.has(col)) { const c = new THREE.Color(col); bulbs.set(col, new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.55).multiplyScalar(2.4) })); } return bulbs.get(col); }
const LAMP_DEG = 58;
for (const L of LAMPS) {
  const th = LAMP_DEG * Math.PI / 180, rx = Math.cos(th), ry = Math.sin(th), [sx, sy] = vaultAt(LAMP_DEG), at = (d, dz = 0) => new V3(sx - rx * d, sy - ry * d, L.z + dz), rz = th - Math.PI / 2;
  block(M.dark, at(0.02).x, at(0.02).y, L.z, 0.2, 0.03, 0.3, 0, rz);
  tube(M.dark, at(0.02), at(0.2), 0.022, 6);
  block(M.dark, at(0.22).x, at(0.22).y, L.z, 0.2, 0.09, 0.5, 0, rz);
  const b = at(0.33); tube(bulbMat(L.col), new V3(b.x, b.y, L.z - 0.2), new V3(b.x, b.y, L.z + 0.2), 0.062, 10);
  // the cage
  for (const dz of [-0.2, -0.07, 0.07, 0.2]) { const g = new THREE.TorusGeometry(0.085, 0.007, 4, 12); g.translate(b.x, b.y, L.z + dz); part(M.dark, g); }
  for (const a of [-1, 0, 1]) { const o = at(0.33 + 0.085 * Math.cos(a * 0.9)); o.x += -ry * 0.085 * Math.sin(a * 0.9); o.y += rx * 0.085 * Math.sin(a * 0.9); tube(M.dark, new V3(o.x, o.y, L.z - 0.22), new V3(o.x, o.y, L.z + 0.22), 0.006, 4); }
  // its junction box on the conduit
  const [jx, jy] = vaultAt(64, 0.05); block(M.dark, jx, jy, L.z, 0.12, 0.07, 0.14, 0, (64 - 90) * Math.PI / 180);
  tube(M.dark, new V3(jx, jy, L.z), at(0.1), 0.012, 5);
  if (L.shadow) L.light = lampLight(at(0.62), L.col, L.I, L.range, true); else { L.site = site(at(0.62), L.col, L.I, L.range); poolLight(L.site); }
  L.core = glow(at(0.36), L.col, 1.7, 0.9, false); L.halo = glow(at(0.6), L.col, 9, 0.2, false);
}
// a bulkhead lamp on the side of a passage's vault
function wallLamp(fr, s, hw, spr, col, I, range, side = 1, dim = 1) {
  const f = frameAt(fr, s), y = spr + 0.55, u = side * (Math.sqrt(hw * hw - 0.3025) - 0.01), p = new V3(f.o.x + f.n.x * u, y, f.o.z + f.n.z * u), yaw = Math.atan2(f.n.x, f.n.z);
  block(M.dark, p.x, p.y, p.z, 0.3, 0.16, 0.1, yaw); block(bulbMat(col), p.x - side * f.n.x * 0.07, p.y, p.z - side * f.n.z * 0.07, 0.22, 0.09, 0.05, yaw);
  const lp = new V3(p.x - side * f.n.x * 0.5, y - 0.05, p.z - side * f.n.z * 0.5);
  glow(lp.clone().addScaledVector(f.n, side * 0.35), col, 1.1, 0.7 * dim, true); glow(lp, col, 4.5, 0.12 * dim, true);
  return site(lp, col, I, range);
}
// one lamp round the bend of each branch: the right one's is the brighter
poolLight(wallLamp(branches[1], 14.5, BR.half, BR.spr, WARM, 13, 14)); poolLight(wallLamp(branches[0], 14.5, BR.half, BR.spr, COOL, 6, 12, 1, 0.5));
scene.add(new THREE.HemisphereLight(0x3a3626, 0x0c0d08, 0.5));

/* ---- water ---- */
const OUTFALLS = [{ z: -11, sg: -1 }, { z: -26, sg: 1 }, { z: -40, sg: -1 }, { z: -61, sg: 1 }];
const NL = lampPos.length;
const SPLASH = OUTFALLS.map((o) => new THREE.Vector2(o.sg * (edge(o.z) - 0.34), o.z)); SPLASH.push(new THREE.Vector2(1e4, 1e4));   // the last: where the small pipe pours in, past the third junction
const RISE = 0.16, WATER2 = WATER_Y + RISE;   // the water stands a little higher past the fork
const waterMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uLampPos: { value: lampPos }, uLampCol: { value: lampCol }, uLampRange: { value: lampRange },
    uFogColor: { value: FOG }, uFogDensity: { value: scene.fog.density },
    uSplash: { value: SPLASH }, uNose: { value: new THREE.Vector2(0, ZF + 1.6) },
  },
  defines: { NL, NS: SPLASH.length },
  vertexShader: `
    attribute vec2 aFlow; attribute float aTurb;
    varying vec2 vFlow; varying float vTurb; varying vec3 vWp; varying float vDepth;
    void main() {
      vFlow = aFlow; vTurb = aTurb;
      vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz;
      vec4 mv = viewMatrix * wp; vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uTime; uniform vec3 uLampPos[NL]; uniform vec3 uLampCol[NL]; uniform float uLampRange[NL];
    uniform vec3 uFogColor; uniform float uFogDensity; uniform vec2 uSplash[NS]; uniform vec2 uNose;
    varying vec2 vFlow; varying float vTurb; varying vec3 vWp; varying float vDepth;
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    const float SPEED = 1.7;
    // the surface: long swells drawn out along the flow, chop on top, and a boil where it is turbulent
    float surf(vec2 p, float turb) {
      float t = uTime; vec2 q = vec2(p.x, p.y - t * SPEED);
      float h = noise(q * vec2(1.7, 0.75)) * 0.55;
      h += noise(q * vec2(3.6, 1.7) + vec2(4.0, -t * 0.5)) * 0.30;
      h += noise(q * vec2(8.0, 4.4) + vec2(t * 0.25, -t * 1.1)) * 0.13;
      h += noise(q * vec2(17.0, 9.0) + vec2(-t * 0.4, -t * 1.6)) * 0.05;
      h += turb * (noise(p * 2.6 + vec2(t * 0.9, -t * 2.2)) * 0.75 + noise(p * 6.5 - vec2(t * 1.4, t * 2.7)) * 0.35);
      return h;
    }
    void main() {
      float turb = vTurb;
      vec2 dn = vWp.xz - uNose; turb += 0.9 * exp(-dot(dn * vec2(1.6, 0.55), dn * vec2(1.6, 0.55)));
      float ring = 0.0;
      for (int i = 0; i < NS; i++) { float d = length(vWp.xz - uSplash[i]); turb += 1.2 * exp(-d * d * 5.0); ring += exp(-d * d * 26.0) + 0.35 * exp(-d * d * 3.0) * (0.5 + 0.5 * sin(d * 30.0 - uTime * 9.0)); }
      vec2 p = vFlow; const float E = 0.05;
      float h = surf(p, turb), hx = surf(p + vec2(E, 0.0), turb), hz = surf(p + vec2(0.0, E), turb);
      vec3 n = normalize(vec3(-(hx - h) / E * 0.17, 1.0, -(hz - h) / E * 0.17));
      vec3 V = normalize(cameraPosition - vWp);
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
      // foam: streaks carried along, thicker where it boils
      vec2 q = vec2(p.x, p.y - uTime * SPEED);
      float st = noise(q * vec2(6.0, 1.1)) * 0.6 + noise(q * vec2(13.0, 3.2) + 5.0) * 0.4;
      float foam = smoothstep(0.66 - 0.22 * min(turb, 1.2), 0.86 - 0.2 * min(turb, 1.2), st + (h - 0.5) * 0.25) * (0.3 + turb * 0.55);
      foam = clamp(foam + ring * 0.9 + smoothstep(1.0, 1.8, turb) * 0.3 * noise(p * 9.0 - uTime * 3.0), 0.0, 1.0);
      vec3 mud = mix(vec3(0.15, 0.135, 0.04), vec3(0.44, 0.39, 0.12), smoothstep(0.3, 0.9, h));
      vec3 alb = mix(mud, vec3(0.80, 0.76, 0.56), foam);
      vec3 col = alb * vec3(0.012, 0.012, 0.008);
      for (int i = 0; i < NL; i++) {
        vec3 Lv = uLampPos[i] - vWp; float d = length(Lv); vec3 L = Lv / d;
        float fall = clamp(1.0 - pow(d / uLampRange[i], 4.0), 0.0, 1.0); float att = fall * fall / (d * d + 1.0);
        vec3 Hh = normalize(L + V); float nh = max(dot(n, Hh), 0.0);
        float spec = pow(nh, 220.0) * 9.0 + pow(nh, 28.0) * 0.5;
        // the lit vault round the lamp, mirrored: a broad warm sheen
        float sheen = pow(max(dot(reflect(-V, n), L), 0.0), 5.0) * 0.5;
        col += uLampCol[i] * att * (alb * (max(dot(n, L), 0.0) * 0.55 + 0.45) * 0.22 + (spec + sheen * vec3(0.8, 0.6, 0.4)) * fres * (1.0 - foam * 0.8));
      }
      float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
      gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
function waterStrip(frames, ua, ub, yFn, flowFn, turbFn) {
  const pos = [], fl = [], tb = [], idx = [];
  frames.forEach((f, i) => {
    for (const u of [ua(f), ub(f)]) { pos.push(f.o.x + f.n.x * u, yFn(f), f.o.z + f.n.z * u); const q = flowFn(f, u); fl.push(q[0], q[1]); tb.push(turbFn(f)); }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 2)); g.setAttribute('aTurb', new THREE.Float32BufferAttribute(tb, 1)); g.setIndex(idx);
  const me = new THREE.Mesh(g, waterMat); me.material.side = THREE.DoubleSide; me.frustumCulled = false; scene.add(me); return me;
}
{
  const wf = [{ o: new V3(0, 0, Z0 + 4.5), n: new V3(1, 0, 0), z: Z0 + 4.5 }, ...mainFrames];
  waterStrip(wf, (f) => -edge(f.z), (f) => edge(f.z), () => WATER_Y, (f, u) => [u, f.z], (f) => 0.12 + 0.55 * Math.exp(-Math.pow((f.z - ZF) / 5.5, 2)));
  branches.forEach((fr) => {
    const sg = fr[0].sg;
    waterStrip(fr, () => -BR.half, () => BR.kerb, (f) => WATER_Y + RISE * sstep(0.1, 1.5, f.s), (f, u) => [sg * (BR.cx + u), ZF - f.s], (f) => 0.2 + 0.9 * Math.exp(-Math.pow((f.s - 0.7) / 1.4, 2)));
  });
}

/* ---- outfalls: a pipe through the channel wall, a trickle, a ring of foam ---- */
const streamMat = new THREE.MeshBasicMaterial({ map: TX.stream, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xb8ac84 });
TX.stream.repeat.set(1, 0.6);
for (const o of OUTFALLS) {
  const e = edge(o.z), xw = o.sg * e, y = -0.24, r = 0.12;
  tube(M.rust, new V3(xw + o.sg * 0.05, y, o.z), new V3(xw - o.sg * 0.14, y, o.z), r, 12);
  tube(M.black, new V3(xw - o.sg * 0.141, y, o.z), new V3(xw - o.sg * 0.143, y, o.z), r - 0.02, 12);
  // the trickle: a ribbon along its fall
  const pos = [], uv = [], idx = [], N = 8, y0 = y - r + 0.035, x0 = xw - o.sg * 0.13;
  for (let i = 0; i <= N; i++) { const t = i / N, x = x0 - o.sg * 0.24 * t, yy = y0 - (y0 - WATER_Y + 0.02) * t * t, w = 0.05 + 0.03 * t;
    pos.push(x, yy, o.z - w, x, yy, o.z + w); uv.push(0, t, 1, t); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  add(g, streamMat, false, false);
}

const R0 = 0.3;   // how wide you are (half)
/* ================================================================ */
/* past the fork: two more junctions, one way on at each             */
/* ================================================================ */
// Where you may stand beyond the main tunnel: strips along a passage (k 0), floors (k 1), round platforms (k 2). See settle().
// y: how high the floor is (a number, or a function of x, z, u, s); top: how high your head may go; wet: how loud the water is there.
const regions = [];
function strip(name, fr, sA, sB, uA, uB, y, top, wet = 0.3) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const m = Math.max(Math.abs(uA), Math.abs(uB)) + 0.1;
  for (const f of fr) { x0 = Math.min(x0, f.o.x - m); x1 = Math.max(x1, f.o.x + m); z0 = Math.min(z0, f.o.z - m); z1 = Math.max(z1, f.o.z + m); }
  regions.push({ k: 0, name, fr, sA, sB, uA, uB, y, top, wet, x0, x1, z0, z1 });
}
function rect(name, x0, x1, z0, z1, y, top, wet = 0.3) { regions.push({ k: 1, name, x0, x1, z0, z1, y, top, wet }); }
function disc(name, cx, cz, r, y, top, wet = 0) { regions.push({ k: 2, name, cx, cz, r, y, top, wet, x0: cx - r, x1: cx + r, z0: cz - r, z1: cz + r }); }
const ledgeY = (x, z, u) => (u < BR.kerb + KERB ? KERB_H : 0);
const LEDGE = [BR.kerb + 0.2, BR.half - R0];

const HB = 1.15, SB = 1.25;      // a dry side passage: half its width, where its vault springs
const HF = 1.3, SF = 1.45;       // the last passage
const ROOM_H = 4.3;
const COLD = 0x9cc0e8;

/* ---- parts ---- */
// a wall of a room, with an arch cut for each door (t: along the wall)
function wallGeo(t0, t1, h, doors) {
  const sh = new THREE.Shape(), N = 16; sh.moveTo(t0, FLOOR_Y);
  for (const d of doors.slice().sort((a, b) => a.c - b.c)) {
    sh.lineTo(d.c - d.hw, FLOOR_Y); sh.lineTo(d.c - d.hw, d.spr);
    for (let i = 1; i <= N; i++) { const th = Math.PI * (1 - i / N); sh.lineTo(d.c + d.hw * Math.cos(th), d.spr + d.hw * Math.sin(th)); }
    sh.lineTo(d.c + d.hw, FLOOR_Y);
  }
  sh.lineTo(t1, FLOOR_Y); sh.lineTo(t1, h); sh.lineTo(t0, h);
  const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TU + 0.17, uv.getY(i) / TV);
  return g;
}
// the ring of bricks on end round an arch
function ringGeo(c, hw, spr) {
  const pos = [], uvs = [], idx = [], K = 32, r0 = hw - 0.02, r1 = hw + 0.42;
  for (let i = 0; i <= K; i++) { const th = Math.PI * i / K, co = Math.cos(th), si = Math.sin(th); pos.push(c + r0 * co, spr + r0 * si, 0, c + r1 * co, spr + r1 * si, 0); uvs.push(0.02, th * hw / TV, 0.02 + (r1 - r0) / TU, th * hw / TV); }
  for (let i = 0; i < K; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// the wall across the end of a passage, with a round hole if asked
function capWall(f, hw, spr, y0, hole) {
  const sh = new THREE.Shape(), N = 16; sh.moveTo(-hw, y0); sh.lineTo(-hw, spr);
  for (let i = 1; i <= N; i++) { const th = Math.PI * (1 - i / N); sh.lineTo(hw * Math.cos(th), spr + hw * Math.sin(th)); }
  sh.lineTo(hw, y0);
  if (hole) { const h = new THREE.Path(); h.absarc(hole.u, hole.y, hole.r, 0, Math.PI * 2, true); sh.holes.push(h); }
  const g = new THREE.ShapeGeometry(sh, 20), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TU + 0.41, uv.getY(i) / TV);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(f.n, _up, new V3().crossVectors(f.n, _up)).setPosition(f.o.x, 0, f.o.z));
  add(g, M.brick);
}
// a caged lamp hanging from a room's ceiling
function ceilLamp(x, z, h, col, I, range) {
  block(M.dark, x, h - 0.02, z, 0.3, 0.04, 0.3); tube(M.dark, new V3(x, h, z), new V3(x, h - 0.4, z), 0.02, 6);
  block(M.dark, x, h - 0.43, z, 0.5, 0.08, 0.2); tube(bulbMat(col), new V3(x - 0.2, h - 0.54, z), new V3(x + 0.2, h - 0.54, z), 0.06, 10);
  for (const dx of [-0.2, -0.07, 0.07, 0.2]) { const g = new THREE.TorusGeometry(0.085, 0.007, 4, 12); g.rotateY(Math.PI / 2); g.translate(x + dx, h - 0.54, z); part(M.dark, g); }
  const p = new V3(x, h - 0.8, z); glow(new V3(x, h - 0.56, z), col, 1.6, 0.85, true); glow(p, col, 7, 0.16, true);
  return site(p, col, I, range);
}
// a cable from point to point
function cable(pts, r = 0.016) { for (let i = 1; i < pts.length; i++) tube(M.dark, pts[i - 1], pts[i], r, 5); }
// ...and one along a passage's vault, sagging between its hooks
function cableAlong(fr, hw, spr, deg = 100) {
  const th = deg * Math.PI / 180, u = (hw - 0.05) * Math.cos(th), y = spr + (hw - 0.05) * Math.sin(th), pts = [];
  for (const f of fr) { const t = (f.s % 3) / 3; pts.push(new V3(f.o.x + f.n.x * u, y - 0.12 * 4 * t * (1 - t), f.o.z + f.n.z * u)); }
  part(M.dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.014, 5));
  return { a: pts[0].clone().setY(y), b: pts[pts.length - 1].clone().setY(y) };
}
const waterA = (fr, k) => waterStrip(fr, () => -BR.half, () => BR.kerb, () => WATER2, (f, u) => [u, k - f.s], () => 0.22);

// A room where passages meet. C: { x0, x1, z0, z1, h, pool (a rectangle of water, or none), bridge, doors }.
// A door: { w: which wall (N at z0, S at z1, W at x0, E at x1), c: its middle along the wall, hw, spr, ch: the channel's span or null, walk: the span you walk through }.
function chamber(C, name) {
  const { x0, x1, z0, z1, h } = C, P = C.pool, top = h - 0.25;
  const wm = (w, off = 0) => {
    const m = new THREE.Matrix4();
    if (w === 'N' || w === 'S') m.makeTranslation(0, 0, w === 'N' ? z0 + off : z1 - off);
    else { m.makeBasis(new V3(0, 0, 1), new V3(0, 1, 0), new V3(-1, 0, 0)); m.setPosition(w === 'W' ? x0 + off : x1 - off, 0, 0); }
    return m;
  };
  for (const w of ['N', 'S', 'W', 'E']) {
    const ds = C.doors.filter((d) => d.w === w), ns = w === 'N' || w === 'S';
    add(wallGeo(ns ? x0 : z0, ns ? x1 : z1, h, ds).applyMatrix4(wm(w)), M.brick);
    for (const d of ds) {
      add(ringGeo(d.c, d.hw, d.spr).applyMatrix4(wm(w, 0.05)), M.brick);
      const sill = (a, b) => { if (b - a < 0.01) return; const g = new THREE.PlaneGeometry(b - a, -FLOOR_Y); g.translate((a + b) / 2, FLOOR_Y / 2, 0); add(g.applyMatrix4(wm(w)), M.brick); };
      if (d.ch) { sill(d.c - d.hw, d.ch[0]); sill(d.ch[1], d.c + d.hw); } else sill(d.c - d.hw, d.c + d.hw);
      // the way through the wall
      const a = d.walk[0], b = d.walk[1], inn = R0 + 0.25, out = 0.7, tp = d.spr + 0.75;
      const dn = name + ' door ' + w;
      if (w === 'N') rect(dn, a, b, z0 - out, z0 + inn, 0, tp); else if (w === 'S') rect(dn, a, b, z1 - inn, z1 + out, 0, tp);
      else if (w === 'W') rect(dn, x0 - out, x0 + inn, a, b, 0, tp); else rect(dn, x1 - inn, x1 + out, a, b, 0, tp);
    }
  }
  // the ceiling, and two iron beams under it
  { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(Math.PI / 2); g.translate((x0 + x1) / 2, h, (z0 + z1) / 2);
    const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / TU, p.getZ(i) / TV); add(g, M.brick);
    for (const k of [1 / 3, 2 / 3]) { const z = lerp(z0, z1, k); block(M.rust, (x0 + x1) / 2, h - 0.11, z, x1 - x0, 0.22, 0.12); block(M.rust, (x0 + x1) / 2, h - 0.23, z, x1 - x0, 0.03, 0.24); } }
  // the floor: the room less the pool
  const fl = [];
  if (!P) fl.push([x0, x1, z0, z1, x0 + R0, x1 - R0, z0 + R0, z1 - R0]);
  else {
    const px0 = P.x0 > x0 ? P.x0 - 0.3 : x0 + R0, px1 = P.x1 < x1 ? P.x1 + 0.3 : x1 - R0;
    if (P.x0 > x0) fl.push([x0, P.x0, z0, z1, x0 + R0, P.x0 - 0.2, z0 + R0, z1 - R0]);
    if (P.x1 < x1) fl.push([P.x1, x1, z0, z1, P.x1 + 0.2, x1 - R0, z0 + R0, z1 - R0]);
    if (P.z0 > z0) fl.push([P.x0, P.x1, z0, P.z0, px0, px1, z0 + R0, P.z0 - 0.2]);
    if (P.z1 < z1) fl.push([P.x0, P.x1, P.z1, z1, px0, px1, P.z1 + 0.2, z1 - R0]);
  }
  const nearPool = (x, z) => (P && x > P.x0 - KERB && x < P.x1 + KERB && z > P.z0 - KERB && z < P.z1 + KERB ? KERB_H : 0);
  for (const [a, b, c, d, wa, wb, wc, wd] of fl) {
    const g = new THREE.PlaneGeometry(b - a, d - c); g.rotateX(-Math.PI / 2); g.translate((a + b) / 2, 0, (c + d) / 2);
    const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getZ(i) / 0.9, p.getX(i) / 1.2);
    add(g, M.pave); rect(name, wa, wb, wc, wd, nearPool, top, 0.8);
  }
  if (P) {
    // the pool's sides and kerbs, where a side is not a wall of the room
    const side = (ax, az, bx, bz, nx, nz) => {
      const len = Math.hypot(bx - ax, bz - az), g = new THREE.PlaneGeometry(len, -FLOOR_Y), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / TU, uv.getY(i) * -FLOOR_Y / TV);
      if (nx) g.rotateY(Math.PI / 2); g.translate((ax + bx) / 2, FLOOR_Y / 2, (az + bz) / 2); add(g, M.brick);
      block(M.stone, (ax + bx) / 2 + nx * KERB / 2, KERB_H / 2, (az + bz) / 2 + nz * KERB / 2, nx ? KERB : len, KERB_H, nx ? len : KERB);
    };
    if (P.x0 > x0) side(P.x0, P.z0, P.x0, P.z1, -1, 0); if (P.x1 < x1) side(P.x1, P.z0, P.x1, P.z1, 1, 0);
    if (P.z0 > z0) side(P.x0, P.z0, P.x1, P.z0, 0, -1); if (P.z1 < z1) side(P.x0, P.z1, P.x1, P.z1, 0, 1);
    waterStrip([P.z0, (P.z0 + P.z1) / 2, P.z1].map((z) => ({ o: new V3(P.x0, 0, z), n: new V3(1, 0, 0) })), () => 0, () => P.x1 - P.x0, () => WATER2, (f, u) => [P.x0 + u, f.o.z], () => 0.7);
  }
  if (C.bridge) {
    const B = C.bridge, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, hw = (B.z1 - B.z0) / 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(B.x1 - B.x0, 0.035, hw * 2), M.plate); deck.position.set(cx, DECK_Y - 0.0175, cz); deck.receiveShadow = true; scene.add(deck);
    for (const dz of [-0.5, 0, 0.5]) block(M.dark, cx, KERB_H - 0.04, cz + dz, B.x1 - B.x0 - 0.1, 0.09, 0.06);
    for (const dz of [-hw + 0.03, hw - 0.03]) {
      const xs = [B.x0 + 0.05, lerp(B.x0, B.x1, 0.33), lerp(B.x0, B.x1, 0.67), B.x1 - 0.05];
      xs.forEach((x) => tube(M.steel, new V3(x, DECK_Y, cz + dz), new V3(x, 1.08, cz + dz), 0.024));
      for (const y of [0.56, 1.06]) tube(M.steel, new V3(xs[0], y, cz + dz), new V3(xs[3], y, cz + dz), 0.021);
    }
    rect(name + ' bridge', B.x0 - 0.3, B.x1 + 0.3, B.z0 + 0.34, B.z1 - 0.34, (x) => (x > B.x0 && x < B.x1 ? DECK_Y : 0), top, 0.8);
  }
}
// a fall of brick that fills a dry passage from s0 on
function collapse(fr, s0, hw, spr) {
  const rnd = rng(9001 + Math.round(s0 * 10)), NU = 9, NT = 10, LEN = 3.6, pos = [], uv = [], idx = [];
  const hAt = (u, t, lump) => Math.min(archY(u, hw, spr) + 0.02, Math.pow(clamp(t, 0, 1), 0.7) * (spr + hw + 0.4) * lump * (0.8 + 0.2 * Math.cos(u / hw * 1.4)));
  for (let j = 0; j <= NT; j++) {
    const t = j / NT, f = frameAt(fr, s0 + t * LEN);
    for (let i = 0; i <= NU; i++) { const u = lerp(-hw, hw, i / NU), y = j === 0 ? 0 : hAt(u, t, 0.8 + rnd() * 0.45); pos.push(f.o.x + f.n.x * u, y, f.o.z + f.n.z * u); uv.push(u / TU * 1.5, t * LEN / TV * 1.5); }
  }
  for (let j = 0; j < NT; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const ng = g.toNonIndexed(); ng.computeVertexNormals(); add(ng, M.rubble);
  // loose bricks down the slope and across the floor before it
  for (let i = 0; i < 110; i++) {
    const t = -0.45 + rnd() * 1.1, u = (rnd() * 2 - 1) * (hw - 0.14), f = frameAt(fr, s0 + t * LEN), y = t <= 0 ? 0 : hAt(u, t, 0.85);
    if (y > archY(u, hw, spr) - 0.1) continue;
    block(M.brickbat, f.o.x + f.n.x * u, y + 0.04, f.o.z + f.n.z * u, 0.22, 0.075, 0.105, rnd() * 3.14, t <= 0 ? 0 : (rnd() - 0.5) * 0.9);
  }
  blackCap(frameAt(fr, s0 + LEN), hw, spr + hw + 0.2);
}
// the end of a channel passage: a wall, and the water coming out of a pipe too small to follow
function pipeEnd(fr) {
  const f = fr[fr.length - 1], hu = -0.62, hy = 0.42, hr = 0.36;
  capWall(f, BR.half, BR.spr, FLOOR_Y, { u: hu, y: hy, r: hr });
  const at = (u, y, b) => new V3(f.o.x + f.n.x * u - f.d.x * b, y, f.o.z + f.n.z * u - f.d.z * b);
  { const g = new THREE.CylinderGeometry(hr + 0.05, hr + 0.05, 0.75, 16, 1, true); g.rotateX(Math.PI / 2); g.rotateY(Math.atan2(f.d.x, f.d.z)); const c = at(hu, hy, 0); g.translate(c.x, c.y, c.z); part(M.rustIn, g); }
  for (const b of [0.36, 0.05]) { const g = new THREE.TorusGeometry(hr + 0.07, 0.035, 6, 18); g.rotateY(Math.atan2(f.d.x, f.d.z)); const c = at(hu, hy, b); g.translate(c.x, c.y, c.z); part(M.rust, g); }
  { const g = new THREE.CircleGeometry(hr + 0.04, 16); g.rotateY(Math.atan2(-f.d.x, -f.d.z)); const c = at(hu, hy, -0.36); g.translate(c.x, c.y, c.z); add(g, M.black, false, false); }
  // the water: a ribbon along its fall
  const pos = [], uv = [], idx = [], N = 8, y0 = hy - hr + 0.1;
  for (let i = 0; i <= N; i++) { const t = i / N, b = 0.34 + 0.55 * t, y = y0 - (y0 - WATER2 + 0.02) * t * t, w = 0.2 + 0.06 * t, p = at(hu - w, y, b), q = at(hu + w, y, b);
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z); uv.push(0, t, 1, t); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  add(g, streamMat, false, false);
  const sp = at(hu, 0, 0.9); SPLASH[SPLASH.length - 1].set(sp.x, sp.z);
}

/* ---- the layout ---- */
M.rubble = damp(new THREE.MeshStandardMaterial({ map: TX.wall.map, normalMap: TX.wall.normalMap, roughness: 1, color: 0xb0a090, flatShading: true }), 'floor');
M.brickbat = new THREE.MeshStandardMaterial({ color: 0x70402c, roughness: 1 });
M.rustIn = new THREE.MeshStandardMaterial({ map: TX.rust.map, roughness: 1, metalness: 0.2, side: THREE.DoubleSide });
const R1 = branches[1], E1 = R1[R1.length - 1].o;
// the second junction: a T. The water comes in from the north (left); the south door is dry and dark
const P2X = E1.x + 2.05, D2X = E1.x + 5.6;
const C2 = { x0: E1.x, x1: E1.x + 8, z0: E1.z - 4.5, z1: E1.z + 3.5, h: ROOM_H };
C2.pool = { x0: C2.x0, x1: P2X + BR.kerb, z0: C2.z0, z1: E1.z + BR.kerb };
C2.doors = [
  { w: 'W', c: E1.z, hw: BR.half, spr: BR.spr, ch: [E1.z - BR.half, E1.z + BR.kerb], walk: [E1.z + LEDGE[0], E1.z + LEDGE[1]] },
  { w: 'N', c: P2X, hw: BR.half, spr: BR.spr, ch: [P2X - BR.half, P2X + BR.kerb], walk: [P2X + LEDGE[0], P2X + LEDGE[1]] },
  { w: 'S', c: D2X, hw: HB, spr: SB, ch: null, walk: [D2X - HB + R0, D2X + HB - R0] },
];
const P2 = mkPath(P2X, C2.z0, 0, [[10, 0], [16, -Math.PI / 4], [20, 0], [16, Math.PI / 4], [22, 0]]);   // the way on: 84 m, a slow S
const D2 = mkPath(D2X, C2.z1, Math.PI, [[4, 0], [8, -0.6], [5, 0]]);                                   // the wrong way: the roof has come down
const E2 = P2[P2.length - 1].o;
// the third junction: three ways. Straight on the water comes out of a pipe; left, over the bridge, bars; right, the way on
const C3 = { x0: E2.x - 6, x1: E2.x + 4.5, z0: E2.z - 9, z1: E2.z, h: ROOM_H }, C3Z = E2.z - 4.5;
C3.pool = { x0: E2.x - BR.half, x1: E2.x + BR.kerb, z0: C3.z0, z1: C3.z1 };
C3.bridge = { x0: C3.pool.x0 - 0.62, x1: C3.pool.x1 + 0.62, z0: C3Z - 0.7, z1: C3Z + 0.7 };
C3.doors = [
  { w: 'S', c: E2.x, hw: BR.half, spr: BR.spr, ch: [E2.x - BR.half, E2.x + BR.kerb], walk: [E2.x + LEDGE[0], E2.x + LEDGE[1]] },
  { w: 'N', c: E2.x, hw: BR.half, spr: BR.spr, ch: [E2.x - BR.half, E2.x + BR.kerb], walk: [E2.x + LEDGE[0], E2.x + LEDGE[1]] },
  { w: 'W', c: C3Z, hw: HB, spr: SB, ch: null, walk: [C3Z - HB + R0, C3Z + HB - R0] },
  { w: 'E', c: C3Z, hw: HF, spr: SF, ch: null, walk: [C3Z - HF + R0, C3Z + HF - R0] },
];
const N3 = mkPath(E2.x, C3.z0, 0, [[6, 0], [6, 0.3]]);                              // straight on: 12 m to a wall and a pipe
const W3 = mkPath(C3.x0, C3Z, -Math.PI / 2, [[5, 0], [9, -0.95], [6, 0]]);          // left: bars across it
const FP = mkPath(C3.x1, C3Z, Math.PI / 2, [[12, 0], [18, -Math.PI / 2], [56, 0]]); // right: the last passage, east, then north to the abyss
const MOUTH = FP[FP.length - 1].o.clone();
const W3_BARS = 15, D2_FALL = 11.5;

chamber(C2, 'room2'); chamber(C3, 'room3');
passageA(P2); waterA(P2, C2.z0); passageA(N3); waterA(N3, C2.z0 - 80); pipeEnd(N3);
passageB(D2, HB, SB); collapse(D2, D2_FALL, HB, SB);
passageB(W3, HB, SB); grate(W3, W3_BARS, HB, SB, null); blackCap(W3[W3.length - 1], HB, SB + HB + 0.2);
passageB(FP, HF, SF);
strip('left branch', branches[0], 0, BR.L - 0.6 - R0 - 0.05, LEDGE[0], LEDGE[1], ledgeY, 2.35, 0.75);
strip('right branch', R1, 0, R1.L, LEDGE[0], LEDGE[1], ledgeY, 2.35, 0.75);
strip('P2', P2, 0, P2.L, LEDGE[0], LEDGE[1], ledgeY, 2.35, 0.75);
strip('N3', N3, 0, N3.L - R0 - 0.05, LEDGE[0], LEDGE[1], ledgeY, 2.35, 0.9);
strip('D2', D2, 0, D2_FALL - 0.35, -(HB - R0), HB - R0, 0, SB + 0.75, 0.12);
strip('W3', W3, 0, W3_BARS - R0 - 0.08, -(HB - R0), HB - R0, 0, SB + 0.75, 0.12);
strip('last passage', FP, 0, FP.L, -(HF - R0), HF - R0, 0, SF + 0.75, 0.1);

/* ---- lamps: only along the way on ---- */
ceilLamp((C2.x0 + C2.x1) / 2 + 0.8, (C2.z0 + C2.z1) / 2, ROOM_H, WARM, 34, 15);
wallLamp(P2, 16, BR.half, BR.spr, PALE, 13, 14); wallLamp(P2, 44, BR.half, BR.spr, COOL, 13, 14); wallLamp(P2, 70, BR.half, BR.spr, COOL, 13, 14);
ceilLamp((C3.x0 + C3.x1) / 2 + 1.2, C3Z, ROOM_H, PALE, 32, 15);
wallLamp(FP, 10, HF, SF, COLD, 12, 13, -1); wallLamp(FP, 42, HF, SF, COLD, 11, 13);
site(new V3(MOUTH.x, 2.1, MOUTH.z + 1.2), 0xa8c4de, 110, 36);
// the wrong ways have next to nothing: a failing lamp by the pipe, grey light through the fall of brick, a glimmer behind the bars
wallLamp(N3, 8.5, BR.half, BR.spr, PALE, 7, 10, 1, 0.5);
{ const f = frameAt(D2, D2_FALL - 0.9); site(new V3(f.o.x, 1.95, f.o.z), 0x8a98a8, 7, 10); const g = frameAt(W3, W3_BARS + 1.7); site(new V3(g.o.x, 1.1, g.o.z), 0x86a890, 6.5, 11); }   // daylight, of a kind, in the mouth of the last passage

/* ---- the cable: from the main vault into the right arch and all the way to the abyss ---- */
{
  const [vx, vy] = vaultAt(64, 0.03), [kx, ky] = vaultAt(70, 0.05), a = cableAlong(R1, BR.half, BR.spr);
  cable([new V3(vx, vy, ZF + 0.03), new V3(1.58, 3.52, ZF + 0.09), new V3(a.a.x, a.a.y + 0.02, ZF + 0.09), a.a], 0.02);
  cable([new V3(kx - 0.02, ky, ZF + 0.03), new V3(1.72, 3.56, ZF + 0.12), new V3(a.a.x + 0.06, a.a.y + 0.03, ZF + 0.12), a.a]);
  const b = cableAlong(P2, BR.half, BR.spr), yc = ROOM_H - 0.04;
  cable([a.b, new V3(C2.x0 + 0.06, yc, a.b.z), new V3(b.a.x, yc, a.b.z), new V3(b.a.x, yc, C2.z0 + 0.06), b.a]);
  const c = cableAlong(FP, HF, SF);
  cable([b.b, new V3(b.b.x, yc, C3.z1 - 0.06), new V3(b.b.x, yc, c.a.z), new V3(C3.x1 - 0.06, yc, c.a.z), c.a]);
}

/* ---- cold air from the abyss: thin mist drifting down the last passage into the room ---- */
const WISPS = [];
for (let i = 0; i < 16; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0x8fa6b8, transparent: true, opacity: 0, depthWrite: false, fog: true }));
  sp.scale.set(3.4, 1.5, 1); scene.add(sp); WISPS.push({ sp, s: (i / 16) * (FP.L + 8) - 8, u: ((i * 7) % 5 - 2) * 0.32, y: 0.35 + ((i * 3) % 4) * 0.3, v: 0.55 + (i % 3) * 0.12 });
}
function stepWisps(dt) {
  for (const w of WISPS) {
    w.s -= w.v * dt; if (w.s < -8) w.s += FP.L + 8;
    const s = w.s; let x, z;
    if (s >= 0) { const f = frameAt(FP, s); x = f.o.x + f.n.x * w.u; z = f.o.z + f.n.z * w.u; } else { x = C3.x1 + s; z = C3Z + w.u; }
    w.sp.position.set(x, w.y + 0.08 * Math.sin(time * 0.7 + w.s), z);
    w.sp.material.opacity = 0.075 * sstep(-8, -3, s) * sstep(FP.L, FP.L - 5, s);
  }
}
// the way on, as points to walk between (for tests)
const ROUTE = [];
{
  const along = (fr, u, s0 = 0, s1 = fr.L) => { for (let s = s0; s <= s1 + 1e-6; s += 2) { const f = frameAt(fr, s); ROUTE.push([f.o.x + f.n.x * u, f.o.z + f.n.z * u]); } };
  ROUTE.push([-2.4, 1.6], [-2.4, BRIDGE_Z], [2.6, BRIDGE_Z], [2.6, ZF + 1.5]); along(R1, 0.85); ROUTE.push([E1.x + 3.2, E1.z + 1.6], [P2X + 0.85, C2.z0 + 1.2]); along(P2, 0.85);
  ROUTE.push([E2.x + 0.9, C3.z1 - 1], [E2.x + 2.4, C3Z]); along(FP, 0);
}

/* ================================================================ */
/* the drop shaft by the back wall: flooded, where you come up from the pool */
/* ================================================================ */
const WELL = { x: -2.6, z: 3.2, r: 0.5, rim: 0.66, wy: -0.3, top: 0.32 };
const wellMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uStir: { value: 0 }, uFogColor: { value: FOG } }, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vWp; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
  fragmentShader: `
    uniform float uTime, uStir; uniform vec3 uFogColor; varying vec3 vWp;
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    float surf(vec2 p) { float r = length(p - vec2(${WELL.x.toFixed(2)}, ${WELL.z.toFixed(2)}));
      return noise(p * 5.0 + uTime * 0.35) * 0.6 + noise(p * 11.0 - uTime * 0.5) * 0.4 + uStir * 0.5 * sin(r * 26.0 - uTime * 7.0); }
    void main() {
      vec2 p = vWp.xz; const float E = 0.03; float h = surf(p);
      vec3 n = normalize(vec3(-(surf(p + vec2(E, 0.0)) - h) / E * (0.05 + uStir * 0.1), 1.0, -(surf(p + vec2(0.0, E)) - h) / E * (0.05 + uStir * 0.1)));
      vec3 V = normalize(cameraPosition - vWp); vec3 col;
      if (cameraPosition.y < vWp.y) {
        // from below: the lit vault through a shaking window
        float w = 0.5 + 0.5 * n.x * 6.0 + 0.5 * n.z * 6.0; col = mix(vec3(0.05, 0.16, 0.12), vec3(0.62, 0.78, 0.60), clamp(w, 0.0, 1.0)) * (0.7 + 0.5 * h);
      } else {
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 Rr = reflect(-V, n); float glint = pow(max(dot(Rr, normalize(vec3(0.35, 0.9, -0.3))), 0.0), 40.0);
        col = vec3(0.006, 0.014, 0.011) + vec3(0.30, 0.34, 0.27) * fres * (0.25 + 0.75 * smoothstep(0.2, 0.9, Rr.y)) + vec3(0.9, 0.95, 0.8) * glint * 0.8;
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
{
  // the walkway's first two metres, with the hole
  const sh = new THREE.Shape(); sh.moveTo(-W, -Z0); sh.lineTo(-(CH + KERB), -Z0); sh.lineTo(-(CH + KERB), -2); sh.lineTo(-W, -2);
  const hole = new THREE.Path(); hole.absarc(WELL.x, -WELL.z, WELL.r, 0, Math.PI * 2, true); sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh, 24), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / 0.9, (uv.getX(i) + W) / 1.2);
  g.rotateX(-Math.PI / 2); add(g, M.pave);
  // the shaft: a neck through the floor, widening below
  const lathe = (pts, mat, su, sv) => { const lg = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 28), u2 = lg.attributes.uv; for (let i = 0; i < u2.count; i++) u2.setXY(i, u2.getX(i) * su, u2.getY(i) * sv); lg.translate(WELL.x, 0, WELL.z); add(lg, mat); };
  lathe([[0.02, -11], [1.5, -11], [1.5, -1.75], [WELL.r, -1.15], [WELL.r, 0]], M.brick, 6, 5);
  lathe([[WELL.r, -0.02], [WELL.r, WELL.top], [WELL.rim, WELL.top], [WELL.rim + 0.03, WELL.top - 0.05], [WELL.rim + 0.03, 0]], M.stone, 3, 0.6);
  const wd = new THREE.Mesh(new THREE.CircleGeometry(WELL.r, 28), wellMat); wd.rotation.x = -Math.PI / 2; wd.position.set(WELL.x, WELL.wy, WELL.z); scene.add(wd);
  // rungs down its back, and its cover, lifted off and leant on the wall
  for (let y = 0.1; y > -10.6; y -= 0.34) { const r = y > -1.15 ? WELL.r : y > -1.75 ? lerp(WELL.r, 1.5, (-1.15 - y) / 0.6) : 1.5; tube(M.bars, new V3(WELL.x - 0.19, y, WELL.z + r - 0.07), new V3(WELL.x + 0.19, y, WELL.z + r - 0.07), 0.014, 5); }
  const lid = new THREE.Group(), lg = []; { const t = new THREE.TorusGeometry(0.6, 0.03, 6, 28); lg.push(t.toNonIndexed());
    for (let i = -4; i <= 4; i++) { const x = i * 0.125, hl = Math.sqrt(0.36 - x * x), c = new THREE.CylinderGeometry(0.014, 0.014, hl * 2, 5); c.translate(x, 0, 0); lg.push(c.toNonIndexed()); }
    for (const y of [-0.25, 0.25]) { const hl = Math.sqrt(0.36 - y * y), c = new THREE.CylinderGeometry(0.016, 0.016, hl * 2, 5); c.rotateZ(Math.PI / 2); c.translate(0, y, 0.02); lg.push(c.toNonIndexed()); } }
  const lm = new THREE.Mesh(mergeGeometries(lg, false), M.bars); lm.castShadow = true; lid.add(lm); lid.position.set(-W + 0.2, 0.585, 1.2); lid.rotation.set(0, Math.PI / 2, 0); lid.rotateX(0.3); scene.add(lid);
  WELL.site = site(new V3(WELL.x, -0.75, WELL.z), 0x7fd0a8, 0, 7);   // lit only while you are down there
}

/* ================================================================ */
/* the machine abyss                                                 */
/* ================================================================ */
// Built in its own space: the origin is the sill of the last passage's mouth, -Z goes out into the void, Y is up.
// It has its own material (one light from above, sky light, pools of brightness under the shafts, haze by distance and depth): the sewer's
// lamps do not reach it. Everything is laid out from fixed seeds: the same place every time.
const AG = new THREE.Group(); AG.position.copy(MOUTH); scene.add(AG);
const AX0 = -130, AX1 = 170, AZN = -360, AYB = -420, AYT = 250, ADECK = -150;
const SUN = new V3(0.10, 1, -0.18).normalize();                      // towards the light
// the skylights, and the shaft of light under each: [x, z (at the ceiling), radius, strength]
const SKY = [[60, -146, 34, 1], [-40, -275, 30, 0.9], [122, -300, 22, 0.8], [-84, -112, 17, 0.6]];
const SLANT = new THREE.Vector2(SUN.x / SUN.y, SUN.z / SUN.y);        // how far a shaft has moved per metre it has come down: -SLANT
const HAZE = `
  vec3 hazeCol(vec3 rd) {
    vec3 c = mix(vec3(0.14, 0.163, 0.188), vec3(0.44, 0.50, 0.55), smoothstep(0.0, 0.9, rd.y));
    c = mix(c, vec3(0.07, 0.083, 0.097), 1.0 - smoothstep(-0.95, 0.0, rd.y));
    c += vec3(0.42, 0.46, 0.49) * pow(max(dot(rd, normalize(vec3(0.19, 0.85, -0.49))), 0.0), 5.0);
    return c;
  }
  float hazeT(vec3 ro, vec3 rd, float d) {
    const float SIG = 0.0045, HB = 0.0035;
    float k = HB * rd.y, f = abs(k) < 1e-5 ? d : (1.0 - exp(-k * d)) / k;
    return exp(-SIG * exp(-HB * ro.y) * f);
  }`;
const abyssU = { uRust: { value: TX.rust.map }, uGrime: { value: TX.grime }, uShaft: { value: SKY.map((s) => new THREE.Vector4(MOUTH.x + s[0], MOUTH.z + s[1], s[2], s[3])) }, uSlant: { value: SLANT }, uTime: { value: 0 } };
const ABYSS_VS = `
  varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
  void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vCol = color; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const ABYSS_FS = `
  uniform sampler2D uRust, uGrime; uniform vec4 uShaft[${SKY.length}]; uniform vec2 uSlant;
  varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
  ${HAZE}
  void main() {
    vec3 V = cameraPosition - vWp; float d = length(V); V /= d;
    #ifdef GLOWING
      vec3 col = vCol;
      col = mix(hazeCol(-V), col, pow(hazeT(cameraPosition, -V, d), 0.35));
    #else
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 an = abs(n); vec2 uvp = an.y > 0.6 ? vWp.xz : (an.x > an.z ? vWp.zy : vWp.xy);
      float near = 1.0 - smoothstep(18.0, 60.0, d);
      vec3 m = texture2D(uRust, uvp * 0.043).rgb, m2 = texture2D(uRust, uvp * 0.37).rgb;
      float fine = 1.0 - smoothstep(5.0, 16.0, d);
      vec3 m3 = texture2D(uRust, uvp * 2.3).rgb;
      float l = (m.r + m.g + m.b) * 2.6, l2 = (m2.r + m2.g + m2.b) * 2.6, l3 = (m3.r + m3.g + m3.b) * 2.6, lum = clamp(mix(l, l * 0.5 + l2 * 0.5, near), 0.3, 1.25) * (1.0 + fine * (l3 - 0.8) * 0.55);
      float ru = smoothstep(0.02, 0.11, mix(m.r - m.b, m2.r - m2.b, near * 0.6)) * smoothstep(0.05, 0.11, max(vCol.r, vCol.b));
      vec3 alb = vCol * (0.42 + 0.78 * lum);
      alb = mix(alb, vec3(0.15, 0.072, 0.04) * (0.4 + 0.7 * lum), ru * 0.5);
      float st = texture2D(uGrime, vec2((vWp.x + vWp.z) * 0.037, vWp.y * 0.0065)).r; alb *= 1.0 - 0.55 * st * (1.0 - an.y);
      if (near > 0.0) {
        float hh = l2 + fine * l3 * 0.12; vec3 dpx = dFdx(vWp), dpy = dFdy(vWp); float hx = dFdx(hh), hy = dFdy(hh); vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
        n = normalize(abs(det) * n - 0.012 * near * sign(det) * (hx * r1 + hy * r2));
      }
      float pool = 0.0;
      for (int i = 0; i < ${SKY.length}; i++) { vec2 c = uShaft[i].xy - uSlant * (${AYT.toFixed(1)} - vWp.y); float r = uShaft[i].z * (1.0 + (${AYT.toFixed(1)} - vWp.y) / 800.0); pool += uShaft[i].w * (1.0 - smoothstep(r * 0.4, r * 1.25, length(vWp.xz - c))); }
      pool = min(pool, 1.2);
      vec3 L = normalize(vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)}));
      float ndl = max(dot(n, L), 0.0);
      vec3 key = vec3(0.84, 0.92, 1.0) * ndl * (0.15 + 1.4 * pool);
      vec3 amb = mix(vec3(0.024, 0.03, 0.038), vec3(0.115, 0.14, 0.17), n.y * 0.5 + 0.5) * (0.8 + 0.6 * pool);
      float sp = pow(max(dot(n, normalize(L + V)), 0.0), 24.0) * (0.06 + 0.5 * pool) * (1.0 - ru * 0.7);
      vec3 col = alb * (amb + key) + vec3(0.8, 0.88, 1.0) * sp * 0.5;
      float T = hazeT(cameraPosition, -V, d);
      col = mix(hazeCol(-V) * (0.3 + 0.7 * (1.0 - T)), col, T);
    #endif
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const abyssMat = new THREE.ShaderMaterial({ uniforms: abyssU, vertexShader: ABYSS_VS, fragmentShader: ABYSS_FS, vertexColors: true });
const abyssMat2 = new THREE.ShaderMaterial({ uniforms: abyssU, vertexShader: ABYSS_VS, fragmentShader: ABYSS_FS, vertexColors: true, side: THREE.DoubleSide });
const glowMat = new THREE.ShaderMaterial({ uniforms: abyssU, vertexShader: ABYSS_VS, fragmentShader: ABYSS_FS, vertexColors: true, defines: { GLOWING: 1 }, side: THREE.DoubleSide });

/* ---- the builder: shapes with a colour at each corner, all joined into one mesh at the end ---- */
const AB = [], ABG = [], ALIGHTS = [];
const PAL = { steel: [0.105, 0.115, 0.125], iron: [0.065, 0.07, 0.078], blue: [0.17, 0.215, 0.26], pale: [0.40, 0.42, 0.42], rust: [0.17, 0.10, 0.065], conc: [0.33, 0.335, 0.325], ochre: [0.52, 0.37, 0.09], black: [0.035, 0.04, 0.045], wall: [0.135, 0.15, 0.165], floor: [0.52, 0.54, 0.55] };
const MPAL = [PAL.steel, PAL.blue, PAL.pale, PAL.rust, PAL.steel, PAL.blue, PAL.conc, PAL.iron];
const P3 = (x, y, z) => new V3(x, y, z);
function abAdd(g, col, shade = 0, list = AB) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3); let y0 = Infinity, y1 = -Infinity;
  if (shade) for (let i = 0; i < n; i++) { const y = p.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let i = 0; i < n; i++) { const k = shade ? 1 - shade * (1 - (p.getY(i) - y0) / Math.max(1e-3, y1 - y0)) : 1; c[i * 3] = col[0] * k; c[i * 3 + 1] = col[1] * k; c[i * 3 + 2] = col[2] * k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); list.push(g); return g;
}
function aBox(x, y, z, w, h, d, col, ry = 0, shade = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return abAdd(g, col, shade); }
// a round bar or drum from a to b (r0 at a, r1 at b)
function aCyl(a, b, r0, r1, seg, col, open = false, shade = 0) {
  const d = new V3().subVectors(b, a), len = d.length(), g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  _q.setFromUnitVectors(_up, d.normalize()); _m4.compose(new V3().addVectors(a, b).multiplyScalar(0.5), _q, _one); g.applyMatrix4(_m4); return abAdd(g, col, shade);
}
function aBeam(a, b, t, col) {
  const d = new V3().subVectors(b, a), len = d.length(), g = new THREE.BoxGeometry(t, len, t);
  _q.setFromUnitVectors(_up, d.normalize()); _m4.compose(new V3().addVectors(a, b).multiplyScalar(0.5), _q, _one); g.applyMatrix4(_m4); return abAdd(g, col);
}
function aDome(x, y, z, r, col, seg = 14, squash = 1, down = false) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1), 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, down ? -squash : squash, 1); if (down) g.index.array.reverse(); g.translate(x, y, z); return abAdd(g, col);
}
function aBall(x, y, z, r, col, seg = 12, sx = 1, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)); g.scale(sx, sy, sz); g.translate(x, y, z); return abAdd(g, col, 0.4); }
function aTorus(c, axis, Rr, r, col, seg = 20) { const g = new THREE.TorusGeometry(Rr, r, 6, seg); _q.setFromUnitVectors(new V3(0, 0, 1), axis.clone().normalize()); _m4.compose(c, _q, _one); g.applyMatrix4(_m4); return abAdd(g, col); }
function aLight(x, y, z, kind = 0, size = 1) { ALIGHTS.push(x, y, z, kind, size); }
// a tube through a row of points
function tubeGeo(S, r, seg) {
  const n = S.length, pos = [], nor = [], idx = [], T0 = new V3().subVectors(S[1], S[0]).normalize(), N = Math.abs(T0.y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0), T = new V3(), B = new V3();
  for (let i = 0; i < n; i++) {
    if (i === 0) T.copy(T0); else if (i === n - 1) T.subVectors(S[i], S[i - 1]).normalize(); else T.subVectors(S[i + 1], S[i - 1]).normalize();
    N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s; pos.push(S[i].x + nx * r, S[i].y + ny * r, S[i].z + nz * r); nor.push(nx, ny, nz); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// a pipe through corner points, each corner rounded into an elbow, with flanges at the elbows and along the runs
function aPipe(pts, r, col, o = {}) {
  const seg = o.seg || 12, fil = o.fillet || r * 2.0, P = pts, S = [P[0].clone()], rings = [], dark = [col[0] * 0.72, col[1] * 0.72, col[2] * 0.72];
  for (let i = 1; i < P.length - 1; i++) {
    const a = new V3().subVectors(P[i], P[i - 1]), b = new V3().subVectors(P[i + 1], P[i]), la = a.length(), lb = b.length(); a.normalize(); b.normalize();
    const phi = Math.acos(clamp(a.dot(b), -1, 1)); if (phi < 0.03) continue;
    const t = Math.min(fil * Math.tan(phi / 2), la * 0.45, lb * 0.45), Fr = t / Math.tan(phi / 2), p0 = P[i].clone().addScaledVector(a, -t), ax = new V3().crossVectors(a, b).normalize();
    const cen = p0.clone().add(new V3().crossVectors(ax, a).multiplyScalar(Fr)), v = new V3().subVectors(p0, cen), N = Math.max(2, Math.ceil(phi / 0.27));
    rings.push([p0.clone(), a.clone()]);
    for (let k = 0; k <= N; k++) S.push(v.clone().applyAxisAngle(ax, phi * k / N).add(cen));
    rings.push([S[S.length - 1].clone(), b.clone()]);
  }
  S.push(P[P.length - 1].clone());
  abAdd(tubeGeo(S, r, seg), col);
  if (o.flange !== false) {
    const every = o.every || r * 6, fr = r * (o.fr || 1.17), ft = r * 0.13;
    for (let i = 1; i < S.length; i++) { const d = new V3().subVectors(S[i], S[i - 1]), len = d.length(); if (len < every * 1.2) continue; d.normalize(); const n = Math.floor(len / every); for (let k = 1; k <= n; k++) rings.push([S[i - 1].clone().addScaledVector(d, len * k / (n + 1)), d]); }
    for (const [p, d] of rings) aCyl(p.clone().addScaledVector(d, -ft), p.clone().addScaledVector(d, ft), fr, fr, seg, dark);
  }
  return S;
}
// a square lattice girder from a to b (level or nearly), w wide, h deep
function aTruss(a, b, w, h, col, t = 0.22, deck = false) {
  const d = new V3().subVectors(b, a), len = d.length(); d.normalize(); const sd = new V3(-d.z, 0, d.x).normalize(), n = Math.max(2, Math.round(len / (h * 1.15)));
  const pt = (k, s, v) => a.clone().addScaledVector(d, len * k / n).addScaledVector(sd, s * w / 2).add(new V3(0, v * h, 0));
  for (const s of [-1, 1]) for (const v of [0, 1]) aBeam(pt(0, s, v), pt(n, s, v), t * 1.3, col);
  for (let k = 0; k <= n; k++) {
    for (const s of [-1, 1]) aBeam(pt(k, s, 0), pt(k, s, 1), t, col);
    aBeam(pt(k, -1, 1), pt(k, 1, 1), t, col); aBeam(pt(k, -1, 0), pt(k, 1, 0), t, col);
    if (k < n) { for (const s of [-1, 1]) aBeam(pt(k, s, k % 2), pt(k + 1, s, 1 - k % 2), t, col); aBeam(pt(k, -1, 1), pt(k + 1, 1, 1), t * 0.8, col); }
  }
  if (deck) { const m = new V3().addVectors(a, b).multiplyScalar(0.5); aBox(m.x, m.y + 0.06, m.z, w * 0.8, 0.12, len, PAL.steel, Math.atan2(d.x, d.z)); }
}
// a hand rail from a to b
function aRail(a, b, hgt = 1.08) {
  const len = a.distanceTo(b), n = Math.max(1, Math.round(len / 2.2));
  for (let i = 0; i <= n; i++) { const p = new V3().lerpVectors(a, b, i / n); aBeam(p, P3(p.x, p.y + hgt, p.z), 0.05, PAL.iron); }
  for (const y of [0.55, hgt]) aBeam(P3(a.x, a.y + y, a.z), P3(b.x, b.y + y, b.z), 0.045, PAL.iron);
}
// a rope of cable sagging from a to b
function aCable(a, b, sag, r = 0.12) { const S = []; for (let i = 0; i <= 10; i++) { const t = i / 10, p = new V3().lerpVectors(a, b, t); p.y -= sag * 4 * t * (1 - t); S.push(p); } abAdd(tubeGeo(S, r, 5), PAL.black); }

/* ---- machines ---- */
function mTankV(x, y, z, r, h, col, det) {
  aCyl(P3(x, y, z), P3(x, y + h, z), r, r, det ? 18 : 10, col, false, 0.45); aDome(x, y + h, z, r, col, det ? 18 : 10, 0.55);
  aCyl(P3(x, y + h * 0.3, z), P3(x, y + h * 0.3 + r * 0.08, z), r * 1.05, r * 1.05, det ? 18 : 10, PAL.iron); aCyl(P3(x, y + h * 0.75, z), P3(x, y + h * 0.75 + r * 0.08, z), r * 1.05, r * 1.05, det ? 18 : 10, PAL.iron);
  aCyl(P3(x, y + h + r * 0.5, z), P3(x, y + h + r * 0.9, z), r * 0.22, r * 0.22, 8, PAL.iron);
  if (det) { for (const dx of [-0.25, 0.25]) aBeam(P3(x + dx, y, z + r + 0.12), P3(x + dx, y + h, z + r + 0.12), 0.06, PAL.iron); for (let yy = y + 0.4; yy < y + h; yy += 0.4) aBeam(P3(x - 0.25, yy, z + r + 0.12), P3(x + 0.25, yy, z + r + 0.12), 0.04, PAL.iron); }
}
function mTankH(x, y, z, r, len, ry, col, det) {
  const dx = Math.cos(ry), dz = -Math.sin(ry), a = P3(x - dx * len / 2, y + r * 1.25, z - dz * len / 2), b = P3(x + dx * len / 2, y + r * 1.25, z + dz * len / 2), sg = det ? 18 : 10;
  aCyl(a, b, r, r, sg, col); aBall(a.x, a.y, a.z, r, col, sg, 1, 1, 1); aBall(b.x, b.y, b.z, r, col, sg, 1, 1, 1);
  for (const k of [0.2, 0.8]) { const p = new V3().lerpVectors(a, b, k); aBox(p.x, y + r * 0.35, p.z, r * 0.5, r * 0.7, r * 1.7, PAL.iron, ry); aCyl(p.clone().addScaledVector(P3(dx, 0, dz), -r * 0.05), p.clone().addScaledVector(P3(dx, 0, dz), r * 0.05), r * 1.04, r * 1.04, sg, PAL.iron); }
  aCyl(P3(x, y + r * 2.2, z), P3(x, y + r * 2.7, z), r * 0.3, r * 0.3, 8, PAL.iron);
}
function mDome(x, y, z, r, col, det) {
  const sg = det ? 30 : 12;
  aCyl(P3(x, y, z), P3(x, y + r * 0.55, z), r * 1.02, r, sg, col, false, 0.5); aCyl(P3(x, y + r * 0.55, z), P3(x, y + r * 0.68, z), r * 1.12, r * 1.12, sg, PAL.iron);
  aDome(x, y + r * 0.68, z, r, col, sg, 0.82); aCyl(P3(x, y + r * 1.45, z), P3(x, y + r * 1.75, z), r * 0.3, r * 0.24, det ? 18 : 10, PAL.iron); aCyl(P3(x, y + r * 1.75, z), P3(x, y + r * 1.82, z), r * 0.36, r * 0.36, det ? 18 : 10, PAL.iron);
  if (det) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; aBox(x + Math.cos(a) * r * 1.07, y + r * 0.72, z + Math.sin(a) * r * 1.07, r * 0.07, r * 0.07, r * 0.07, PAL.ochre, -a); }
}
function mTurbine(x, y, z, len, r, ry, col, det) {
  const dx = Math.cos(ry), dz = -Math.sin(ry), sg = det ? 18 : 10, prof = [[0, 0.5], [0.1, 0.5], [0.1, 0.95], [0.34, 1], [0.34, 0.78], [0.5, 0.78], [0.5, 1], [0.78, 0.9], [0.78, 0.55], [0.94, 0.5], [0.94, 0.3], [1, 0.3]];
  const at = (k) => P3(x + dx * len * (k - 0.5), y + r * 1.25, z + dz * len * (k - 0.5));
  for (let i = 1; i < prof.length; i++) if (prof[i][0] > prof[i - 1][0]) aCyl(at(prof[i - 1][0]), at(prof[i][0]), r * prof[i - 1][1], r * prof[i][1], sg, i % 4 === 3 ? PAL.iron : col);
  aBox(x, y + r * 0.3, z, len * 0.9, r * 0.6, r * 1.5, PAL.iron, ry, 0.3);
  if (det) for (const k of [0.22, 0.42, 0.64]) aCyl(at(k).add(P3(0, -r * 0.02, 0)), at(k + 0.02).add(P3(0, -r * 0.02, 0)), r * 1.06, r * 1.06, sg, PAL.ochre);
}
function mBlock(x, y, z, w, h, d, col, rnd, det) {
  aBox(x, y + h / 2, z, w, h, d, col, 0, 0.45);
  aBox(x + (rnd() - 0.5) * w * 0.3, y + h + h * 0.12, z + (rnd() - 0.5) * d * 0.3, w * 0.5, h * 0.24, d * 0.55, PAL.iron);
  aCyl(P3(x - w * 0.3, y + h, z - d * 0.3), P3(x - w * 0.3, y + h * (1.3 + rnd() * 0.5), z - d * 0.3), w * 0.09, w * 0.09, 8, PAL.iron);
  if (det) { for (let i = 0; i < 4; i++) aBox(x - w * 0.36 + i * w * 0.24, y + h * 0.55, z + d / 2 + 0.03, w * 0.16, h * 0.5, 0.06, PAL.iron); aBox(x, y + h * 0.1, z, w * 1.04, h * 0.06, d * 1.04, PAL.iron); }
}
function mValve(x, y, z, r, axis) { aTorus(P3(x, y, z), axis, r, r * 0.09, PAL.ochre, 16); const a = axis.clone().normalize(), s = Math.abs(a.y) > 0.9 ? P3(1, 0, 0) : P3(0, 1, 0), t = new V3().crossVectors(a, s).normalize(), u = new V3().crossVectors(a, t);
  aBeam(P3(x, y, z).addScaledVector(t, -r), P3(x, y, z).addScaledVector(t, r), r * 0.1, PAL.ochre); aBeam(P3(x, y, z).addScaledVector(u, -r), P3(x, y, z).addScaledVector(u, r), r * 0.1, PAL.ochre); aCyl(P3(x, y, z), P3(x, y, z).addScaledVector(a, -r * 1.3), r * 0.1, r * 0.1, 6, PAL.iron); }
function machine(x, y, z, s, rnd, det, kind) {
  const k = kind === undefined ? Math.floor(rnd() * 7) : kind, col = MPAL[Math.floor(rnd() * MPAL.length)], ry = rnd() < 0.5 ? 0 : Math.PI / 2;
  if (k === 0) mTankV(x, y, z, s * 0.3, s * (0.7 + rnd() * 0.9), col, det);
  else if (k === 1) mTankH(x, y, z, s * 0.24, s * 0.7, ry, col, det);
  else if (k === 2) mDome(x, y, z, s * 0.38, col, det);
  else if (k === 3) mTurbine(x, y, z, s * 0.95, s * 0.22, ry, col, det);
  else if (k === 4) mBlock(x, y, z, s * 0.7, s * (0.35 + rnd() * 0.5), s * 0.6, col, rnd, det);
  else if (k === 5) { mTankV(x - s * 0.22, y, z, s * 0.18, s * (0.6 + rnd() * 0.5), col, det); mTankV(x + s * 0.22, y, z, s * 0.18, s * (0.6 + rnd() * 0.5), col, det); }
  else { mBlock(x, y, z, s * 0.5, s * 0.3, s * 0.5, PAL.iron, rnd, det); mDome(x, y + s * 0.3, z, s * 0.22, col, det); }
  if (rnd() < 0.55) aLight(x + (rnd() - 0.5) * s * 0.5, y + s * (0.35 + rnd() * 0.6), z + (rnd() - 0.5) * s * 0.5, rnd() < 0.7 ? 0 : rnd() < 0.6 ? 1 : 2, 0.8 + rnd() * 0.8);
}
// a floor with machines standing on it
function aDeck(x0, x1, z0, z1, y, o = {}) {
  const rnd = rng(o.seed || 1), w = x1 - x0, d = z1 - z0, th = o.th || 1.4, cell = o.cell || 12;
  aBox((x0 + x1) / 2, y - th / 2, (z0 + z1) / 2, w, th, d, o.col || PAL.conc);
  aBox((x0 + x1) / 2, y - th - 0.9, (z0 + z1) / 2, w * 0.96, 1.8, d * 0.5, PAL.iron);
  const nx = Math.max(1, Math.floor(w / cell)), nz = Math.max(1, Math.floor(d / cell));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const r1 = rnd(), sz = cell * (0.6 + rnd() * 0.35); if (r1 > (o.fill === undefined ? 0.72 : o.fill)) continue;
    machine(x0 + (i + 0.5) * w / nx, y, z0 + (j + 0.5) * d / nz, sz, rnd, !!o.det, o.kind);
  }
  if (o.lights) for (let i = 0; i < o.lights; i++) aLight(x0 + rnd() * w, y + 1.5, rnd() < 0.5 ? z0 : z1, 0, 1);
}
// a tower of stacked floors, with tanks and pipes clinging to it
function aTower(x, z, w, d, y0, y1, seed) {
  const rnd = rng(seed); let y = y0, tw = w, td = d;
  while (y < y1) {
    const h = Math.min(y1 - y, 28 + rnd() * 46), ox = (rnd() - 0.5) * w * 0.12, oz = (rnd() - 0.5) * d * 0.12; tw = w * (0.72 + rnd() * 0.3); td = d * (0.72 + rnd() * 0.3);
    aBox(x + ox, y + h / 2, z + oz, tw, h, td, rnd() < 0.3 ? PAL.blue : PAL.wall, 0, 0.25);
    // relief on its faces
    for (let i = 0; i < 5; i++) { const fx = rnd() < 0.5, sgn = rnd() < 0.5 ? -1 : 1, pw = (fx ? td : tw) * (0.15 + rnd() * 0.3), ph = h * (0.2 + rnd() * 0.5), off = (rnd() - 0.5) * (fx ? td : tw) * 0.6, py = y + ph / 2 + rnd() * (h - ph);
      if (fx) aBox(x + ox + sgn * (tw / 2 + 0.8), py, z + oz + off, 1.8, ph, pw, PAL.steel); else aBox(x + ox + off, py, z + oz + sgn * (td / 2 + 0.8), pw, ph, 1.8, PAL.steel); }
    // a floor round its top, with things on it
    const ov = 4 + rnd() * 7; aBox(x + ox, y + h - 0.6, z + oz, tw + ov * 2, 1.2, td + ov * 2, PAL.conc);
    // a row of lit windows on one face
    { const fx = rnd() < 0.5, sgn = rnd() < 0.5 ? -1 : 1, wy = y + h * (0.25 + rnd() * 0.5), nw = 4 + Math.floor(rnd() * 7), span = (fx ? td : tw) * 0.8;
      for (let i = 0; i < nw; i++) { const o = (i / (nw - 1) - 0.5) * span; if (fx) aLight(x + ox + sgn * (tw / 2 + 0.3), wy, z + oz + o, 1, 1.5); else aLight(x + ox + o, wy, z + oz + sgn * (td / 2 + 0.3), 1, 1.5); } }
    const nm = 4 + Math.floor(rnd() * 6);
    for (let i = 0; i < nm; i++) { const a = rnd() * 4, s = a < 1 ? [-1, a * 2 - 1] : a < 2 ? [1, (a - 1) * 2 - 1] : a < 3 ? [(a - 2) * 2 - 1, -1] : [(a - 3) * 2 - 1, 1]; machine(x + ox + s[0] * (tw / 2 + ov * 0.5), y + h, z + oz + s[1] * (td / 2 + ov * 0.5), ov * (0.8 + rnd() * 0.5), rnd, false); }
    for (let i = 0; i < 6; i++) { const a = rnd() * 4, s = a < 1 ? [-1, a * 2 - 1] : a < 2 ? [1, (a - 1) * 2 - 1] : a < 3 ? [(a - 2) * 2 - 1, -1] : [(a - 3) * 2 - 1, 1]; aLight(x + ox + s[0] * (tw / 2 + ov), y + h + 1.6, z + oz + s[1] * (td / 2 + ov), rnd() < 0.8 ? 0 : 2, 1); }
    y += h;
  }
  // risers up its faces
  for (let i = 0; i < 5; i++) { const fx = rnd() < 0.5, sgn = rnd() < 0.5 ? -1 : 1, off = (rnd() - 0.5) * (fx ? d : w) * 0.8, r = 1.2 + rnd() * 2.2, px = fx ? x + sgn * (w / 2 + r + 0.5) : x + off, pz = fx ? z + off : z + sgn * (d / 2 + r + 0.5);
    aPipe([P3(px, y0, pz), P3(px, y1, pz)], r, rnd() < 0.5 ? PAL.rust : PAL.steel, { seg: 8, every: 22 }); }
}

/* ---- the shell: four walls with ribs, the ceiling and its skylights, the mouth you come out of ---- */
{
  const H = AYT - AYB, ym = (AYT + AYB) / 2, Wd = AX1 - AX0, xm = (AX0 + AX1) / 2, zm = AZN / 2;
  aBox(AX0 - 2, ym, zm, 4, H, -AZN, PAL.wall); aBox(AX1 + 2, ym, zm, 4, H, -AZN, PAL.wall); aBox(xm, ym, AZN - 2, Wd, H, 4, PAL.wall);
  aBox((AX0 - 4) / 2, ym, 2, -4 - AX0, H, 4, PAL.wall); aBox((AX1 + 4) / 2, ym, 2, AX1 - 4, H, 4, PAL.wall);
  aBox(0, (AYT + 5) / 2, 2, 8, AYT - 5, 4, PAL.wall); aBox(0, (AYB - 3) / 2, 2, 8, -3 - AYB, 4, PAL.wall);
  // round the mouth: a concrete face with the arch cut out of it, and a steel frame standing proud
  const sh = new THREE.Shape(); sh.moveTo(-4, -3); sh.lineTo(4, -3); sh.lineTo(4, 5); sh.lineTo(-4, 5);
  const ho = new THREE.Path(); ho.moveTo(-HF, 0); ho.lineTo(-HF, SF); for (let i = 1; i <= 16; i++) { const th = Math.PI * (1 - i / 16); ho.lineTo(HF * Math.cos(th), SF + HF * Math.sin(th)); } ho.lineTo(HF, 0); sh.holes.push(ho);
  abAdd(new THREE.ShapeGeometry(sh), PAL.conc, 0, ABG);
  aBox(-HF - 0.35, 1.5, -0.3, 0.5, 3.6, 0.6, PAL.steel); aBox(HF + 0.35, 1.5, -0.3, 0.5, 3.6, 0.6, PAL.steel); aBox(0, 3.35, -0.3, HF * 2 + 1.2, 0.5, 0.6, PAL.steel);
  // ribs and bands
  for (let x = AX0 + 14; x < AX1; x += 26) { if (Math.abs(x) > 9) aBox(x, ym, -1.5, 3.5, H, 3, PAL.wall); aBox(x, ym, AZN + 1.5, 3.5, H, 3, PAL.wall); }
  for (let z = -22; z > AZN; z -= 26) { aBox(AX0 + 1.5, ym, z, 3, H, 3.5, PAL.wall); aBox(AX1 - 1.5, ym, z, 3, H, 3.5, PAL.wall); }
  for (let y = AYB + 30; y < AYT; y += 44) {
    aBox(AX0 + 2, y, zm, 4, 3, -AZN, PAL.steel); aBox(AX1 - 2, y, zm, 4, 3, -AZN, PAL.steel); aBox(xm, y, AZN + 2, Wd, 3, 4, PAL.steel);
    if (Math.abs(y - 1) > 12) aBox(xm, y, -2, Wd, 3, 4, PAL.steel); else { aBox((AX0 - 8) / 2, y, -2, -8 - AX0, 3, 4, PAL.steel); aBox((AX1 + 8) / 2, y, -2, AX1 - 8, 3, 4, PAL.steel); }
  }
  // the ceiling: dark, deep girders under it, and the bright panes the light comes through
  aBox(xm, AYT + 3, zm, Wd, 6, -AZN, PAL.black);
  for (let x = AX0 + 20; x < AX1; x += 38) aBox(x, AYT - 5, zm, 4, 10, -AZN, PAL.iron);
  for (let z = -20; z > AZN; z -= 36) aBox(xm, AYT - 4, z, Wd, 8, 3.5, PAL.iron);
  for (const s of SKY) { const g = new THREE.PlaneGeometry(s[2] * 2.3, s[2] * 1.9); g.rotateX(Math.PI / 2); g.translate(s[0], AYT - 0.5, s[1]); abAdd(g, [3.2 * s[3], 3.5 * s[3], 3.8 * s[3]], 0, ABG.glow || (ABG.glow = [])); }
}

/* ---- where you walk: the landing, the catwalk, the great pipe, the look-out, the gantry along the wall ---- */
const GP = { r: 4, y: -4.05, a: P3(-48, -4.05, -14), b: P3(40, -4.05, -100) };   // the walkable pipe: its level run, from one elbow to the other
GP.dir = new V3().subVectors(GP.b, GP.a).normalize(); GP.len = GP.a.distanceTo(GP.b); GP.th = Math.atan2(GP.dir.x, -GP.dir.z);
GP.s0 = 13; GP.sx = (0 - GP.a.x) / GP.dir.x; GP.zx = GP.a.z + GP.dir.z * GP.sx;                   // sx: how far along it the catwalk meets it (x = 0)
GP.s1 = GP.len - 15; GP.every = 11;
const VP = new V3().copy(GP.a).addScaledVector(GP.dir, GP.s1);                                    // the look-out, by the far elbow
const CAT_Z = GP.zx + 3.2;                                                                         // the catwalk runs from the landing to here
{
  // the landing and the catwalk, hung from a girder overhead
  const dk = PAL.steel;
  aBox(0, -0.09, -2.6, 6.4, 0.18, 5.2, dk); aBox(0, -0.5, -2.6, 6.0, 0.5, 0.3, PAL.iron); aBox(0, -0.5, -5, 6.4, 0.5, 0.3, PAL.iron);
  for (const sx of [-2.9, 2.9]) aBeam(P3(sx, -0.2, -5), P3(sx * 0.5, -6, -0.2), 0.3, PAL.iron);
  aRail(P3(-3.1, 0, -0.3), P3(-3.1, 0, -5.1)); aRail(P3(-3.1, 0, -5.1), P3(-0.85, 0, -5.1)); aRail(P3(0.85, 0, -5.1), P3(3.1, 0, -5.1)); aRail(P3(3.1, 0, -5.1), P3(3.1, 0, -2.6));
  aBox(0, -0.09, (CAT_Z - 5.2) / 2, 1.7, 0.18, -CAT_Z - 5.2, dk);
  for (const sx of [-0.85, 0.85]) { aRail(P3(sx, 0, -5.2), P3(sx, 0, CAT_Z)); aBeam(P3(sx, -0.35, -5.2), P3(sx, -0.35, CAT_Z), 0.32, PAL.iron); }
  aTruss(P3(0, 24, -1), P3(0, 24, CAT_Z - 12), 3.2, 3.2, PAL.black, 0.3);
  for (let z = -8; z > CAT_Z; z -= 7) { for (const sx of [-0.85, 0.85]) aBeam(P3(sx, -0.3, z), P3(sx * 1.6, 24, z), 0.07, PAL.black); aBeam(P3(-0.95, -0.42, z), P3(0.95, -0.42, z), 0.14, PAL.iron); }
  // the platform where the catwalk comes down on the pipe
  const pz = GP.zx; aBox(0, -0.07, pz, 5.6, 0.14, 6.6, dk, -GP.th + Math.PI / 2);
  // the great pipe: up out of the depths by the wall, level across the void, and down again into the machines
  const S = aPipe([P3(GP.a.x, ADECK, GP.a.z), GP.a, GP.b, P3(GP.b.x, ADECK + 6, GP.b.z)], GP.r, PAL.rust, { seg: 28, fillet: 9, flange: false });
  for (let s = GP.s0 - 2; s < GP.len - 10; s += GP.every) { const p = GP.a.clone().addScaledVector(GP.dir, s); aCyl(p.clone().addScaledVector(GP.dir, -0.3), p.clone().addScaledVector(GP.dir, 0.3), GP.r + 0.18, GP.r + 0.18, 28, [0.15, 0.09, 0.06]); }
  for (let y = -20; y > ADECK; y -= 16) { aCyl(P3(GP.a.x, y - 0.4, GP.a.z), P3(GP.a.x, y + 0.4, GP.a.z), GP.r + 0.5, GP.r + 0.5, 24, [0.15, 0.09, 0.06]); aCyl(P3(GP.b.x, y - 0.4, GP.b.z), P3(GP.b.x, y + 0.4, GP.b.z), GP.r + 0.5, GP.r + 0.5, 24, [0.15, 0.09, 0.06]); }
  // saddles and hangers that hold it
  for (const s of [30, 58, 92]) { const p = GP.a.clone().addScaledVector(GP.dir, s); for (const sg of [-1, 1]) aBeam(P3(p.x - sg * GP.dir.z * (GP.r + 0.3), p.y, p.z + sg * GP.dir.x * (GP.r + 0.3)), P3(p.x - sg * GP.dir.z * 1.2, 130, p.z + sg * GP.dir.x * 1.2), 0.3, PAL.black); aTorus(p, GP.dir, GP.r + 0.25, 0.22, PAL.iron, 24); }
  // the look-out: a round deck straddling the pipe before its elbow, with a rail
  aCyl(P3(VP.x, -0.16, VP.z), P3(VP.x, 0, VP.z), 5, 5, 28, dk);
  for (let i = 0; i < 20; i++) { const a0 = i / 20 * 6.283, a1 = (i + 1) / 20 * 6.283;
    const da = ((a0 + a1) / 2 - Math.atan2(-GP.dir.z, -GP.dir.x) + 9.4248) % 6.283 - 3.1416; if (Math.abs(da) < 0.42) continue;
    aRail(P3(VP.x + Math.cos(a0) * 4.85, 0, VP.z + Math.sin(a0) * 4.85), P3(VP.x + Math.cos(a1) * 4.85, 0, VP.z + Math.sin(a1) * 4.85)); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; aBeam(P3(VP.x + Math.cos(a) * 4.6, -0.1, VP.z + Math.sin(a) * 4.6), P3(VP.x + Math.cos(a) * 1.5, -6, VP.z + Math.sin(a) * 1.5), 0.25, PAL.iron); }
  mValve(VP.x + GP.dir.x * 3.2 + 1.6, 1.1, VP.z + GP.dir.z * 3.2, 0.5, P3(0, 1, 0));
  // the gantry east along the wall, to a balcony over the machine floor
  aBox(27.5, -0.09, -1.7, 49, 0.18, 1.8, dk); aRail(P3(3.1, 0, -2.6), P3(50, 0, -2.6)); aBeam(P3(3, -0.4, -2.5), P3(52, -0.4, -2.5), 0.3, PAL.iron);
  for (let x = 6; x < 52; x += 6) aBeam(P3(x, -0.3, -2.5), P3(x, -4.5, -0.1), 0.2, PAL.iron);
  aBox(56, -0.09, -4.6, 8, 0.18, 7.6, dk); aRail(P3(52, 0, -8.4), P3(60, 0, -8.4)); aRail(P3(60, 0, -8.4), P3(60, 0, -0.8)); aRail(P3(52, 0, -8.4), P3(52, 0, -2.6));
  for (const x of [52.3, 59.7]) aBeam(P3(x, -0.2, -8.2), P3(x, -9, -0.2), 0.3, PAL.iron);
}
const AW = (x, z) => [MOUTH.x + x, MOUTH.z + z];
{
  const [mx, mz] = AW(0, 0);
  rect('landing', mx - 2.75, mx + 2.75, mz - 4.75, mz + 0.4, 0, 1e9, 0);
  rect('catwalk', mx - 0.5, mx + 0.5, mz + CAT_Z - 1.2, mz - 4.4, 0, 1e9, 0);
  const pa = GP.a.clone().addScaledVector(GP.dir, GP.s0), gfr = mkPath(mx + pa.x, mz + pa.z, GP.th, [[Math.round(GP.s1 - GP.s0), 0]]);
  const pipeY = (x, z, u, s) => GP.y + Math.sqrt(GP.r * GP.r - u * u) + (Math.abs((((s + 2) % GP.every + GP.every + GP.every / 2) % GP.every) - GP.every / 2) < 0.4 ? 0.17 : 0);
  strip('great pipe', gfr, 0, gfr.L, -1.3, 1.3, pipeY, 1e9, 0);
  disc('platform', mx, mz + GP.zx, 2.6, 0, 1e9); disc('look-out', mx + VP.x, mz + VP.z, 4.4, 0, 1e9);
  rect('gantry', mx + 2.4, mx + 52.6, mz - 2.25, mz - 1.2, 0, 1e9, 0); rect('balcony', mx + 52.4, mx + 59.6, mz - 8.0, mz - 1.2, 0, 1e9, 0);
  { const along = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3); for (let i = 1; i <= n; i++) ROUTE.push([lerp(ax, bx, i / n), lerp(az, bz, i / n)]); };
    along(mx, mz, mx, mz + GP.zx); along(mx, mz + GP.zx, mx + VP.x, mz + VP.z); }
}

/* ---- the near machine floor under the balcony (thirty metres down), in detail ---- */
const WHEELS = [];
{
  const y = -30, rnd = rng(3101);
  aBox(75, y - 1, -39, 104, 2, 78, PAL.floor); aBox(75, y - 4, -39, 100, 4, 40, PAL.iron);
  for (let x = 30; x <= 120; x += 30) aBeam(P3(x, y - 2, -76), P3(x, y - 40, -1), 1.6, PAL.iron);
  // yellow lines round the lots
  const line = (x0, x1, z0, z1) => { aBox((x0 + x1) / 2, y + 0.03, z0, x1 - x0, 0.06, 0.5, PAL.ochre); aBox((x0 + x1) / 2, y + 0.03, z1, x1 - x0, 0.06, 0.5, PAL.ochre); aBox(x0, y + 0.03, (z0 + z1) / 2, 0.5, 0.06, z1 - z0, PAL.ochre); aBox(x1, y + 0.03, (z0 + z1) / 2, 0.5, 0.06, z1 - z0, PAL.ochre); };
  // a pair of boiler domes, a row of turbines, tanks, blocks
  line(34, 66, -34, -8); mDome(42.5, y, -21, 6.2, PAL.pale, true); mDome(57.5, y, -21, 6.2, PAL.pale, true);
  aPipe([P3(42.5, y + 11.5, -21), P3(42.5, y + 17, -21), P3(57.5, y + 17, -21), P3(57.5, y + 11.5, -21)], 1.0, PAL.steel, { seg: 12, every: 5 });
  aPipe([P3(50, y + 17, -21), P3(50, y + 17, -2), P3(50, 60, -2)], 1.3, PAL.rust, { seg: 12 });
  line(72, 118, -30, -6); for (let i = 0; i < 4; i++) mTurbine(78 + i * 11.5, y, -18, 17, 3.2, Math.PI / 2, i % 2 ? PAL.blue : PAL.steel, true);
  line(34, 70, -70, -42); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) mTankV(40 + i * 11, y, -49 - j * 13, 3.6, 9 + ((i + j) % 2) * 3, PAL.blue, true);
  aPipe([P3(40, y + 4, -44), P3(40, y + 4, -38.5), P3(73, y + 4, -38.5), P3(73, y + 4, -20)], 0.9, PAL.ochre, { seg: 10, every: 6 });
  line(78, 122, -72, -38); mBlock(88, y, -56, 14, 9, 20, PAL.steel, rnd, true); mTankH(108, y, -50, 3.4, 16, Math.PI / 2, PAL.pale, true); mTankH(116, y, -50, 3.4, 16, Math.PI / 2, PAL.pale, true); mBlock(110, y, -67, 16, 5, 6, PAL.blue, rnd, true);
  // big flanged elbows coming up through the floor and into the wall
  aPipe([P3(28, y - 30, -60), P3(28, y + 13, -60), P3(28, y + 13, -1)], 2.6, PAL.rust, { seg: 18, fillet: 5 });
  aPipe([P3(124, y - 30, -34), P3(124, y + 20, -34), P3(170, y + 20, -34)], 3.0, PAL.steel, { seg: 18, fillet: 6 });
  mValve(28, y + 4, -62.9, 1.1, P3(0, 0, -1)); mValve(73, y + 5.6, -30, 0.8, P3(0, 1, 0));
  // a black lattice gantry crossing over it, and a lower walkway with a ladder
  aTruss(P3(22, -17, -36), P3(128, -17, -47), 3.4, 3.4, PAL.black, 0.3, true);
  aTruss(P3(70, y + 8, -76), P3(70, y + 8, -2), 2.4, 2.4, PAL.iron, 0.22, true);
  for (const dx of [-0.3, 0.3]) aBeam(P3(70.9 + dx, y, -40), P3(70.9 + dx, y + 8, -40), 0.08, PAL.iron); for (let yy = y + 0.4; yy < y + 8; yy += 0.4) aBeam(P3(70.6, yy, -40), P3(71.2, yy, -40), 0.05, PAL.iron);
  aRail(P3(24, y, -77.5), P3(126, y, -77.5)); aRail(P3(126, y, -77.5), P3(126, y, -1));
  for (let i = 0; i < 26; i++) aLight(28 + rnd() * 94, y + 2 + rnd() * 9, -4 - rnd() * 70, rnd() < 0.75 ? 0 : 2, 1.3);
  // the flywheel of an engine at the floor's far corner
  const fw = new THREE.Group(), list = []; const sv = AB.length;
  aTorus(P3(0, 0, 0), P3(0, 0, 1), 5.4, 0.55, PAL.iron, 36); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; aBeam(P3(0, 0, 0), P3(Math.cos(a) * 5.3, Math.sin(a) * 5.3, 0), 0.5, PAL.steel); }
  aCyl(P3(0, 0, -0.8), P3(0, 0, 0.8), 1.0, 1.0, 12, PAL.iron); aBox(4.2, 0, 0.3, 1.6, 1.0, 0.7, PAL.ochre);
  list.push(...AB.splice(sv)); const fm = new THREE.Mesh(mergeGeometries(list, false), abyssMat); fw.add(fm); fw.position.set(100, y + 7.2, -66.5); AG.add(fw); WHEELS.push({ o: fw, v: 0.55 });
  mBlock(100, y, -70.5, 9, 5, 4, PAL.steel, rnd, true); aBox(100, y + 7.2, -69, 1.4, 1.4, 5, PAL.iron); aBeam(P3(96, y, -66.5), P3(100, y + 7.2, -67.6), 0.6, PAL.iron); aBeam(P3(104, y, -66.5), P3(100, y + 7.2, -67.6), 0.6, PAL.iron);
}

/* ---- the deep floor, a hundred and fifty metres down: rows on rows of machines, and two pits going further ---- */
{
  const y = ADECK, rnd = rng(77001);
  const slab = (x0, x1, z0, z1) => aBox((x0 + x1) / 2, y - 3, (z0 + z1) / 2, x1 - x0, 6, z1 - z0, PAL.floor);
  slab(AX0, -34, AZN, 0); slab(34, AX1, AZN, 0); slab(-34, 34, -160, 0); slab(-34, 34, AZN, -250);
  // lots: each one kind of machine, in rows, with aisles between
  for (let lx = AX0 + 8; lx < AX1 - 30; lx += 46) for (let lz = -12; lz > AZN + 40; lz -= 44) {
    const x0 = lx, x1 = lx + 38, z1 = lz, z0 = lz - 36; if (x1 > -40 && x0 < 40 && z0 < -150 && z1 > -260) continue;
    const kind = Math.floor(rnd() * 7), cell = 9 + Math.floor(rnd() * 3) * 4.5, nx = Math.floor(38 / cell), nz = Math.floor(36 / cell), sk = rnd();
    if (sk < 0.12) continue;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const r = rng(1000 + i * 7 + j * 13 + Math.round(lx * 3 + lz)); machine(x0 + (i + 0.5) * 38 / nx, y, z0 + (j + 0.5) * 36 / nz, cell * 0.9, r, false, kind); }
    aBox((x0 + x1) / 2, y + 0.05, z0 - 1.5, 38, 0.1, 0.8, PAL.ochre); aBox(x0 - 1.5, y + 0.05, (z0 + z1) / 2, 0.8, 0.1, 36, PAL.ochre);
    for (let i = 0; i < 3; i++) aLight(x0 + rnd() * 38, y + 3 + rnd() * 8, z0 + rnd() * 36, rnd() < 0.8 ? 0 : 2, 1.6);
  }
  // what the great pipe goes down into
  mDome(GP.b.x, y, GP.b.z, 15, PAL.pale, true); mDome(GP.a.x, y, GP.a.z - 4, 11, PAL.steel, false);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; aPipe([P3(-28 * Math.cos(a) * 1.1, y - 110, -205 + 38 * Math.sin(a)), P3(-28 * Math.cos(a) * 1.1, y + 6, -205 + 38 * Math.sin(a)), P3(-60 * Math.cos(a), y + 6, -205 + 70 * Math.sin(a))], 2.2, PAL.rust, { seg: 8, flange: false }); }
}

/* ---- between the two: a floor eighty metres down, north of the near one ---- */
{
  const y = -82;
  aDeck(8, 112, -152, -86, y, { seed: 6061, cell: 11, fill: 0.85, lights: 6, col: PAL.floor });
  aTruss(P3(20, y + 14, -150), P3(20, y + 14, -84), 4, 4, PAL.black, 0.4, true); aTruss(P3(8, y + 22, -118), P3(112, y + 22, -112), 5, 5, PAL.black, 0.45, true);
  for (const x of [12, 60, 108]) aBeam(P3(x, y - 2, -150), P3(x, ADECK, -150), 2.4, PAL.iron);
  for (const x of [12, 60, 108]) aBeam(P3(x, y - 2, -88), P3(x, ADECK, -88), 2.4, PAL.iron);
  aPipe([P3(96, y, -100), P3(96, -40, -100), P3(96, -40, -70)], 2.4, PAL.steel, { seg: 14 });
}

/* ---- towers, and floors standing out from the walls at every height ---- */
aTower(-84, -122, 40, 44, ADECK, AYT, 501); aTower(120, -158, 46, 52, ADECK, AYT, 502); aTower(-22, -318, 58, 40, ADECK, AYT, 503);
aTower(98, -335, 60, 38, ADECK, AYT, 504); aTower(-104, -262, 38, 52, ADECK, AYT, 505);
{
  const rnd = rng(8800);
  for (let y = AYB + 40; y < AYT - 20; y += 30 + rnd() * 16) {
    // west and east walls
    for (const sg of [-1, 1]) { let z = -10 - rnd() * 30; while (z > AZN + 30) { const len = 30 + rnd() * 70, dep = 8 + rnd() * 20, z1 = Math.max(AZN + 4, z - len);
      if (rnd() < 0.62) { const xa = sg < 0 ? AX0 : AX1 - dep, hit = sg > 0 && y > -45 && y < 15 && z > -80; if (!hit) aDeck(xa, xa + dep, z1, z, y, { seed: Math.round(y * 7 + z + sg * 3), cell: 9 + rnd() * 6, fill: 0.6, lights: 2 }); }
      z = z1 - 8 - rnd() * 30; } }
    // north wall
    { let x = AX0 + 10 + rnd() * 30; while (x < AX1 - 30) { const len = 30 + rnd() * 70, dep = 8 + rnd() * 18, x1 = Math.min(AX1 - 4, x + len); if (rnd() < 0.6) aDeck(x, x1, AZN, AZN + dep, y, { seed: Math.round(y * 5 + x), cell: 10 + rnd() * 5, fill: 0.6, lights: 2 }); x = x1 + 8 + rnd() * 30; } }
    // the wall you came out of: keep clear of the mouth, the gantry, the near floor
    { let x = AX0 + 6 + rnd() * 20; while (x < AX1 - 20) { const len = 24 + rnd() * 50, dep = 7 + rnd() * 14, x1 = Math.min(AX1 - 4, x + len);
      const clash = (y > -60 && y < 70 && x1 > -64 && x < 132) || (x1 > -60 && x < -36);
      if (!clash && rnd() < 0.6) aDeck(x, x1, -dep, 0, y, { seed: Math.round(y * 3 + x), cell: 9 + rnd() * 5, fill: 0.6, lights: 2 }); x = x1 + 8 + rnd() * 24; } }
  }
}

/* ---- pipes across the void ---- */
{
  const rnd = rng(4242);
  // near the mouth, to the left: bent pipes coming down from the overhang (see below)
  aPipe([P3(-14, 26, -7), P3(-14, 9, -7), P3(-23, 9, -7), P3(-23, -7, -7), P3(-23, -7, -17), P3(-23, -150, -17)], 1.7, PAL.rust, { seg: 16 });
  aPipe([P3(-31, 26, -11), P3(-31, -13, -11), P3(-31, -13, -26), P3(-31, -150, -26)], 2.3, PAL.steel, { seg: 16 });
  aPipe([P3(-9, 26, -4.2), P3(-9, 4, -4.2), P3(-9, 4, -11), P3(-9, -70, -11), P3(-60, -70, -11), P3(-60, -150, -11)], 0.9, PAL.rust, { seg: 12 });
  mValve(-23, 2, -5.1, 0.8, P3(0, 0, 1));
  // long ones going down and away into the depth
  aPipe([P3(-18, -24, 0), P3(-18, -24, -30), P3(16, -136, -196), P3(16, -150, -196)], 3.0, PAL.rust, { seg: 14, every: 22 });
  aPipe([P3(14, -46, 0), P3(14, -46, -44), P3(-12, -120, -248), P3(-12, -300, -248)], 2.6, PAL.steel, { seg: 12, every: 20 });
  aPipe([P3(-52, -60, 0), P3(-52, -60, -60), P3(10, -150, -150)], 3.6, PAL.rust, { seg: 14, every: 24 });
  aPipe([P3(70, 40, 0), P3(70, 40, -70), P3(20, -30, -230), P3(20, -30, -300), P3(-10, -30, -300)], 4.2, PAL.steel, { seg: 14, every: 26 });
  // the cross in the middle distance, tower to tower
  aPipe([P3(-64, 60, -124), P3(-30, 60, -150), P3(70, -50, -160), P3(97, -50, -160)], 3.6, PAL.rust, { seg: 14, every: 24 });
  aPipe([P3(-64, -66, -130), P3(-30, -66, -168), P3(66, 66, -176), P3(97, 66, -170)], 3.6, PAL.steel, { seg: 14, every: 24 });
  // great mains from wall to wall, with a kink or two
  const mains = [[90, -196, 5.5], [150, -250, 6.5], [-70, -236, 5], [-105, -290, 6], [24, -330, 4.5], [190, -120, 4.2], [-200, -160, 5.2], [120, -64, 2.8]];
  for (const [y, z, r] of mains) { const k = AX0 + 60 + rnd() * 160, dy = (rnd() - 0.5) * 60, dz = (rnd() - 0.5) * 50; aPipe([P3(AX0, y, z), P3(k, y, z), P3(k + 20 + rnd() * 30, y + dy, z + dz), P3(AX1, y + dy, z + dz)], r, rnd() < 0.5 ? PAL.rust : PAL.steel, { seg: 12, every: r * 5 }); }
  for (let i = 0; i < 9; i++) { const x = AX0 + 30 + rnd() * 240, y = -130 + rnd() * 330, r = 2.5 + rnd() * 3.5, k = -150 - rnd() * 150, dx = (rnd() - 0.5) * 70, dy = (rnd() - 0.5) * 80;
    if (Math.abs(x - 20) < 45 && y > -40 && y < 60) continue;
    aPipe([P3(x, y, k + 100 > -40 ? -60 : k + 100), P3(x, y, k), P3(x + dx, y + dy, k - 40), P3(x + dx, y + dy, AZN)], r, rnd() < 0.5 ? PAL.rust : PAL.steel, { seg: 10, every: r * 5.5 }); }
  // risers in the open, floor to ceiling
  for (const [x, z, r] of [[-64, -172, 4.5], [78, -236, 5.5], [8, -276, 3.5], [150, -60, 3.2], [-112, -40, 3.6], [140, -230, 4]]) aPipe([P3(x, ADECK, z), P3(x, AYT, z)], r, rnd() < 0.5 ? PAL.rust : PAL.steel, { seg: 12, every: r * 6 });
}

/* ---- overhead near the mouth: two dark overhangs with pipes slung under them, the hanging machine, cables ---- */
{
  const rnd = rng(1212);
  aBox(-53, 37, -26, 86, 26, 52, PAL.wall, 0, 0.3); aBox(70, 49, -20, 112, 26, 40, PAL.wall, 0, 0.3);
  for (let i = 0; i < 7; i++) aPipe([P3(-92, 22.4 - (i % 2) * 0.5, -6 - i * 6.5), P3(-14 - i * 1.5, 22.4 - (i % 2) * 0.5, -6 - i * 6.5), P3(-14 - i * 1.5, 22.4 - (i % 2) * 0.5, -70 - i * 9), P3(-14 - i * 1.5, 80, -70 - i * 9)], 1.3 + (i % 3) * 0.5, i % 2 ? PAL.rust : PAL.steel, { seg: 10, every: 9 });
  for (let i = 0; i < 5; i++) aPipe([P3(16, 34.5, -6 - i * 7), P3(124, 34.5, -6 - i * 7), P3(124, 34.5, -60 - i * 10), P3(170, 34.5, -60 - i * 10)], 1.5 + (i % 2) * 0.8, i % 2 ? PAL.steel : PAL.rust, { seg: 10, every: 11 });
  // cables: loops under the right overhang, loose ends, and long spans out to the towers
  for (let i = 0; i < 16; i++) { const x = 16 + rnd() * 90, z = -4 - rnd() * 34; aCable(P3(x, 36, z), P3(x + 6 + rnd() * 16, 36, z - rnd() * 6), 3 + rnd() * 9, 0.09 + rnd() * 0.08); }
  for (let i = 0; i < 9; i++) { const x = 18 + rnd() * 70, z = -6 - rnd() * 30, l = 5 + rnd() * 16; aCable(P3(x, 36, z), P3(x + (rnd() - 0.5) * 2, 36 - l, z + (rnd() - 0.5) * 2), -0.4, 0.08); }
  for (let i = 0; i < 12; i++) { const a = P3(-80 + rnd() * 190, 24 + rnd() * 30, -30 - rnd() * 20), b = P3(AX0 + 30 + rnd() * 240, 10 + rnd() * 200, -120 - rnd() * 200); aCable(a, b, 14 + rnd() * 30, 0.16); }
  // the hanging machine: a great drum let down from the ceiling on a column
  const hx = -34, hz = -206;
  const prof = [[AYT, 7], [150, 7], [150, 22], [142, 24.5], [138, 24.5], [138, 22], [104, 22], [104, 24], [98, 24], [98, 17], [80, 15], [80, 18], [74, 18], [74, 13], [62, 6], [62, 4], [50, 3.4]];
  for (let i = 1; i < prof.length; i++) if (prof[i][0] < prof[i - 1][0]) aCyl(P3(hx, prof[i][0], hz), P3(hx, prof[i - 1][0], hz), prof[i][1], prof[i - 1][1], 28, i % 3 === 1 ? PAL.steel : PAL.blue, false, 0.25);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; aBox(hx + Math.cos(a) * 23.5, 121, hz + Math.sin(a) * 23.5, 4.5, 26, 5, PAL.steel, -a); aLight(hx + Math.cos(a) * 25, 100, hz + Math.sin(a) * 25, 0, 2.2); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.6; mTankV(hx + Math.cos(a) * 30, 112, hz + Math.sin(a) * 30, 5, 22, PAL.pale, false); aBeam(P3(hx + Math.cos(a) * 30, 146, hz + Math.sin(a) * 30), P3(hx + Math.cos(a) * 18, 152, hz + Math.sin(a) * 18), 2, PAL.iron); aBeam(P3(hx + Math.cos(a) * 30, 112, hz + Math.sin(a) * 30), P3(hx + Math.cos(a) * 20, 106, hz + Math.sin(a) * 20), 2, PAL.iron); }
  aLight(hx, 49, hz, 2, 3);
  // lattice gantries in the distance, tower to tower and tower to wall
  aTruss(P3(-64, 20, -118), P3(97, 34, -150), 7, 7, PAL.black, 0.7); aTruss(P3(-22, -40, -298), P3(-22, -40, -160), 6, 6, PAL.black, 0.6);
  aTruss(P3(AX0, 100, -200), P3(-54, 100, -206), 8, 8, PAL.black, 0.8); aTruss(P3(143, -90, -150), P3(AX1, -90, -120), 6, 6, PAL.black, 0.6); aTruss(P3(98, 130, -316), P3(-22, 110, -300), 8, 8, PAL.black, 0.8);
}


/* ---- parts that move: a great wheel on a tower's face, two rams ---- */
const RAMS = [];
function aPart(build) { const sv = AB.length; build(); const list = AB.splice(sv), m = new THREE.Mesh(mergeGeometries(list, false), abyssMat); list.forEach((g) => g.dispose()); return m; }
{
  const big = aPart(() => { aTorus(P3(0, 0, 0), P3(0, 0, 1), 15, 1.3, PAL.iron, 44); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; aBeam(P3(0, 0, 0), P3(Math.cos(a) * 15, Math.sin(a) * 15, 0), 1.1, PAL.steel); } aCyl(P3(0, 0, -2), P3(0, 0, 2), 2.6, 2.6, 14, PAL.iron); aBox(11, 0, 0.6, 5, 3, 1.6, PAL.rust); });
  const hold = new THREE.Group(); hold.position.set(94.5, 22, -158); hold.rotation.y = Math.PI / 2; hold.add(big); AG.add(hold); WHEELS.push({ o: big, v: -0.16 });
  aBox(96, 22, -158, 3, 9, 9, PAL.iron); aBox(96, 4, -158, 4, 3, 40, PAL.steel);
  for (const [x, z, ph] of [[-62, -112, 0], [-62, -128, 2.1]]) {
    const ram = aPart(() => { aCyl(P3(0, -14, 0), P3(0, 14, 0), 1.3, 1.3, 12, PAL.pale); aBox(0, 15.5, 0, 5, 3, 5, PAL.iron); });
    ram.position.set(x, 96, z); AG.add(ram); RAMS.push({ o: ram, y: 96, a: 7, w: 0.5, ph });
    aCyl(P3(x, 70, z), P3(x, 96, z), 2.3, 2.3, 14, PAL.steel); aBox(x, 69, z, 8, 2, 8, PAL.iron);
  }
}

/* ---- join it all ---- */
let abyssTris = 0;
{
  const g1 = mergeGeometries(AB, false); abyssTris = g1.index.count / 3; AG.add(new THREE.Mesh(g1, abyssMat));
  AG.add(new THREE.Mesh(mergeGeometries(ABG, false), abyssMat2)); AG.add(new THREE.Mesh(mergeGeometries(ABG.glow, false), glowMat));
  AB.forEach((g) => g.dispose()); AB.length = 0;
}

/* ---- far lamps: points of light on the machines, some of them red and winking ---- */
const PXK = () => renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan(camera.fov * Math.PI / 360));
const lightMat = new THREE.ShaderMaterial({
  uniforms: { uTime: abyssU.uTime, uPx: { value: 500 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute vec3 aCol; attribute vec2 aSz; uniform float uPx, uTime; varying vec3 vC; ${HAZE}
    void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vec3 V = wp.xyz - cameraPosition; float d = length(V); vec4 mv = viewMatrix * wp;
      float blink = aSz.y < 0.0 ? step(0.5, fract(uTime * 0.6 - aSz.y)) : 0.85 + 0.15 * sin(uTime * 3.0 + aSz.y * 40.0);
      vC = aCol * blink * pow(hazeT(cameraPosition, V / d, d), 0.6); gl_PointSize = clamp(aSz.x * 0.7 * uPx / max(0.1, -mv.z), 1.6, 36.0); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.15, 1.0, r)); gl_FragColor = vec4(vC * a * a * 1.5, 1.0); }',
});
{
  const n = ALIGHTS.length / 5, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n * 2), K = [[1.0, 0.70, 0.36], [0.70, 0.86, 1.0], [1.0, 0.16, 0.09]], rnd = rng(31337);
  for (let i = 0; i < n; i++) { const k = ALIGHTS[i * 5 + 3]; pos.set([ALIGHTS[i * 5], ALIGHTS[i * 5 + 1], ALIGHTS[i * 5 + 2]], i * 3); col.set(K[k], i * 3); sz[i * 2] = ALIGHTS[i * 5 + 4]; sz[i * 2 + 1] = (k === 2 ? -1 : 1) * (0.05 + rnd()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSz', new THREE.BufferAttribute(sz, 2));
  const pts = new THREE.Points(g, lightMat); pts.frustumCulled = false; AG.add(pts);
}

/* ---- the shafts of light under the skylights: cones of haze, added to what is behind them ---- */
const shaftMat = new THREE.ShaderMaterial({
  uniforms: { uTime: abyssU.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'attribute float aI; varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying float vI; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vI = aI; gl_Position = projectionMatrix * viewMatrix * wp; }',
  fragmentShader: `uniform float uTime; varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying float vI;
    void main() { vec3 V = cameraPosition - vWp; float d = length(V); V /= d; float e = abs(dot(normalize(vN), V)), a = e * e * (3.0 - 2.0 * e);
      float g = vUv.x * 6.2832, st = 0.62 + 0.38 * sin(g * 5.0 + sin(g * 2.0 + uTime * 0.03) * 2.5) * sin(g * 11.0 + 1.3);
      float al = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
      gl_FragColor = vec4(vec3(0.56, 0.64, 0.72) * vI * a * st * al * exp(-d * 0.0011), 1.0); }`,
});
{
  const list = [], LEN = 480;
  for (const s of SKY) for (const [k, I] of [[1, 0.10], [0.62, 0.09], [0.3, 0.07]]) {
    const g = new THREE.CylinderGeometry(s[2] * 0.95 * k, s[2] * 1.7 * k, LEN, 40, 1, true);
    _q.setFromUnitVectors(_up, SUN); _m4.compose(new V3(s[0], AYT, s[1]).addScaledVector(SUN, -LEN / 2), _q, _one); g.applyMatrix4(_m4);
    g.setAttribute('aI', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(I * s[3]), 1)); list.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(list, false), shaftMat); m.frustumCulled = false; m.renderOrder = 5; AG.add(m);
}

/* ---- steam rising off the deep floor; dust in the air round you ---- */
const PUFFS = [];
{
  const S = 128, cv = mkCanvas(S), g = cv.getContext('2d'), im = g.createImageData(S, S), n = fbm(S, 4, 4, 4, rng(555));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, r = Math.hypot(x - S / 2, y - S / 2) / (S / 2), a = clamp((1 - r) * 1.6, 0, 1) * sstep(0.3, 0.75, n[i] + (1 - r) * 0.35); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = a * 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  for (const [x, y, z, h, sc] of [[-4, ADECK + 10, -120, 90, 1], [86, ADECK + 8, -100, 70, 0.8], [-70, ADECK + 12, -200, 110, 1.3], [60, -22, -58, 26, 0.3], [130, 40, -200, 60, 0.8]]) for (let i = 0; i < 5; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0x8e9aa6, transparent: true, opacity: 0, depthWrite: false, fog: false, rotation: i * 1.3 })); AG.add(sp); PUFFS.push({ sp, x, y, z, h, sc, ph: i / 5 });
  }
}
function stepPuffs() {
  for (const p of PUFFS) { const t = (time * 0.035 / p.sc + p.ph) % 1; p.sp.position.set(p.x + Math.sin(t * 5 + p.ph * 9) * 6 * p.sc + t * 14 * p.sc, p.y + t * p.h, p.z); p.sp.scale.setScalar((16 + t * 46) * p.sc); p.sp.material.opacity = 0.3 * Math.sin(Math.PI * t) * Math.sin(Math.PI * t); }
}
const dustMat = new THREE.ShaderMaterial({
  uniforms: { uTime: abyssU.uTime, uPx: lightMat.uniforms.uPx }, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime, uPx; varying float vA;
    void main() { vec3 p = position + vec3(uTime * 0.05, -uTime * 0.11, uTime * 0.03) + 0.5 * sin(uTime * 0.17 + position.yzx * 2.0);
      p = mod(p - cameraPosition + 14.0, 28.0) - 14.0 + cameraPosition; vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
      vA = (1.0 - smoothstep(8.0, 14.0, d)) * smoothstep(0.3, 1.5, d); gl_PointSize = clamp(0.022 * uPx / max(0.2, d), 1.0, 5.0); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.62, 0.68, 0.74), (1.0 - smoothstep(0.3, 1.0, r)) * vA * 0.5); }',
});
const dust = (() => { const n = 700, pos = new Float32Array(n * 3), rnd = rng(99); for (let i = 0; i < n * 3; i++) pos[i] = rnd() * 28; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const p = new THREE.Points(g, dustMat); p.frustumCulled = false; p.visible = false; scene.add(p); return p; })();

/* ---- the haze behind everything ---- */
const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 vD; ${HAZE}
    void main() { gl_FragColor = vec4(hazeCol(normalize(vD)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);

/* ---- join the loose parts ---- */
for (const [mat, list] of parts) {
  const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)), false);
  const lit = mat.isMeshStandardMaterial; add(g, mat, lit && mat !== M.bars, lit);
  list.forEach((x) => x.dispose());
}

/* ---- drips from the vault ---- */
const DRIPS = 36, dripPos = new Float32Array(DRIPS * 6), drips = [];
const dripGeo = new THREE.BufferGeometry(); dripGeo.setAttribute('position', new THREE.BufferAttribute(dripPos, 3));
const dripLines = new THREE.LineSegments(dripGeo, new THREE.LineBasicMaterial({ color: 0xcfc8a8, transparent: true, opacity: 0.4 })); dripLines.frustumCulled = false; scene.add(dripLines);
// fixed leaks, so the same joints always drip
{
  const rnd = rng(606);
  for (let i = 0; i < DRIPS; i++) { const x = (rnd() * 2 - 1) * (W - 0.4), z = lerp(Z0 - 1, ZF + 1, rnd()); drips.push({ x, z, top: SPR + Math.sqrt(W * W - x * x) - 0.03, y: 0, v: 0, wait: rnd() * 4, gap: 1.2 + rnd() * 4, bot: Math.abs(x) < edge(z) ? WATER_Y : 0 }); }
}
function stepDrips(dt) {
  for (let i = 0; i < DRIPS; i++) {
    const d = drips[i]; let a = 0, b = 0;
    if (d.wait > 0) { d.wait -= dt; if (d.wait <= 0) { d.y = d.top; d.v = 0; } }
    else { d.v += 9.8 * dt; d.y -= d.v * dt; a = d.y; b = Math.min(d.top, d.y + 0.05 + d.v * 0.018); if (d.y <= d.bot) { d.wait = d.gap * (0.6 + Math.random() * 0.8); plink(d); a = b = 0; } }
    dripPos[i * 6] = d.x; dripPos[i * 6 + 1] = a; dripPos[i * 6 + 2] = d.z; dripPos[i * 6 + 3] = d.x; dripPos[i * 6 + 4] = b; dripPos[i * 6 + 5] = d.z;
  }
  dripGeo.attributes.position.needsUpdate = true;
}

/* ---------------------------------------------------------------- */
/* sound: all made from noise and a few low notes; starts with the first click or key */
/* ---------------------------------------------------------------- */
let AC = null, master = null, masterLP = null, rushG = null, weirG = null, weirPan = null, plinkOut = null, droneG = null, dronePan = null, windG = null, noiseBuf = null;
function initAudio() {
  if (AC) return;
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  try { AC = new Ctx(); } catch (e) { return; }
  // everything goes out through one filter, which closes while you are under water
  master = AC.createGain(); masterLP = AC.createBiquadFilter(); masterLP.type = 'lowpass'; masterLP.frequency.value = 20000; master.connect(masterLP); masterLP.connect(AC.destination);
  const len = AC.sampleRate * 3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); let b = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = b * 2.6 + w * 0.12; }
  noiseBuf = buf;
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; rushG = AC.createGain(); rushG.gain.value = 0;
  src.connect(lp); lp.connect(rushG); rushG.connect(master);
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.5; weirG = AC.createGain(); weirG.gain.value = 0;
  src.connect(bp); bp.connect(weirG);
  if (AC.createStereoPanner) { weirPan = AC.createStereoPanner(); weirG.connect(weirPan); weirPan.connect(master); } else weirG.connect(master);
  // drips ring on in the vault: a short echo
  plinkOut = AC.createGain(); const dl = AC.createDelay(0.5), fb = AC.createGain(); dl.delayTime.value = 0.21; fb.gain.value = 0.38;
  plinkOut.connect(master); plinkOut.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(master);
  // the machines: low notes beating against each other, a rumble under them, all slowly throbbing
  droneG = AC.createGain(); droneG.gain.value = 0; const dlp = AC.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 210; const throb = AC.createGain(); throb.gain.value = 0.8;
  for (const [f, g, ty] of [[41, 0.34, 'sawtooth'], [41.6, 0.3, 'sawtooth'], [61.7, 0.2, 'sawtooth'], [82.9, 0.12, 'sine'], [123.4, 0.05, 'sine']]) { const o = AC.createOscillator(), og = AC.createGain(); o.type = ty; o.frequency.value = f; og.gain.value = g; o.connect(og); og.connect(dlp); o.start(); }
  const rlp = AC.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 95; const rg = AC.createGain(); rg.gain.value = 1.6; src.connect(rlp); rlp.connect(rg); rg.connect(dlp);
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 0.21; lg.gain.value = 0.2; lfo.connect(lg); lg.connect(throb.gain); lfo.start();
  dlp.connect(throb); throb.connect(droneG);
  if (AC.createStereoPanner) { dronePan = AC.createStereoPanner(); droneG.connect(dronePan); dronePan.connect(master); } else droneG.connect(master);
  // air moving in the great space
  const wbp = AC.createBiquadFilter(); wbp.type = 'bandpass'; wbp.frequency.value = 330; wbp.Q.value = 0.35; windG = AC.createGain(); windG.gain.value = 0; src.connect(wbp); wbp.connect(windG); windG.connect(master);
  src.start();
}
function plink(d) {
  if (!AC || AC.state !== 'running') return;
  const dist = Math.hypot(d.x - player.pos.x, d.z - player.pos.z); if (dist > 14) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), f = (d.bot < 0 ? 900 : 1500) + Math.random() * 900;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.05);
  g.gain.setValueAtTime(0.05 / (1 + dist * 0.5), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g); g.connect(plinkOut); o.start(t); o.stop(t + 0.1);
}
function splash() {
  if (!AC || AC.state !== 'running') return;
  const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.5); f.Q.value = 0.6;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
  s.connect(f); f.connect(g); g.connect(plinkOut); s.start(t, Math.random() * 1.5); s.stop(t + 1.4);
}
function stepAudio() {
  if (!AC || !rushG) return;
  const p = player.pos, dx = -p.x, dz = (ZF + 1) - p.z, dist = Math.hypot(dx, dz), t = AC.currentTime, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  const wet = where.reg < 0 ? 1 : regions[where.reg].wet;
  rushG.gain.setTargetAtTime(0.085 * wet, t, 0.3);
  weirG.gain.setTargetAtTime(0.012 * wet + 0.11 / (1 + dist * dist * 0.012), t, 0.2);
  if (weirPan) weirPan.pan.setTargetAtTime(clamp((dx * cy - dz * sy) / Math.max(1, dist), -1, 1) * 0.7, t, 0.15);
  // the hum grows as the abyss nears, and comes from where it is
  const mx = MOUTH.x - p.x, mz = MOUTH.z - p.z, md = Math.hypot(mx, mz), near = sstep(170, 6, md);
  droneG.gain.setTargetAtTime(zone.out ? 0.3 : 0.008 + 0.26 * near * near, t, 0.4);
  if (dronePan) dronePan.pan.setTargetAtTime(zone.out ? 0 : clamp((mx * cy - mz * sy) / Math.max(1, md), -1, 1) * 0.6, t, 0.2);
  windG.gain.setTargetAtTime(zone.out ? 0.05 : 0.03 * sstep(45, 4, md), t, 0.5);
  masterLP.frequency.setTargetAtTime(zone.under ? 320 : 20000, t, zone.under ? 0.02 : 0.25);
}

/* ---------------------------------------------------------------- */
/* you                                                               */
/* ---------------------------------------------------------------- */
const H = 1.7, EYE = 0.12, R = R0, GRAV = 19, JUMP = 5.2, WALK = 3.6, RUN = 6.0;
const player = { pos: new V3(-2.1, 0, 1.6), vel: new V3(), yaw: -0.07, pitch: -0.03, onGround: true, eyeY: 0 };
const zone = { out: false, under: false, see: false };   // out in the abyss / under the shaft's water / the abyss is drawn
const where = { reg: -1 };                               // which region you stand in (-1: the main tunnel)
const AT = (x, z) => [MOUTH.x + x, 0, MOUTH.z + z];
const SPAWNS = {
  fork: { p: [-2.05, 0, -58.5], yaw: -0.2, pitch: 0.02 },
  bridge: { p: [0, DECK_Y, BRIDGE_Z], yaw: 0, pitch: -0.24 },
  back: { p: [2.55, 0, -64], yaw: Math.PI + 0.05, pitch: 0.0 },
  branch: { p: [-2.6, 0, ZF - 6], yaw: 0.2, pitch: 0 },
  branch2: { p: [2.6, 0, ZF - 6], yaw: -0.2, pitch: 0 },
  maze: { p: [2.6, 0, ZF + 5], yaw: 0.05, pitch: 0 },
  j2: { p: [E1.x - 1.5, 0, E1.z + 0.8], yaw: -Math.PI / 2, pitch: 0 },
  j3: { p: [E2.x + 0.85, 0, E2.z + 2.5], yaw: 0, pitch: 0 },
  abyss: { p: [MOUTH.x, 0, MOUTH.z + 12], yaw: 0, pitch: 0 },
  catwalk: { p: AT(0, -2.2), yaw: 0.05, pitch: 0.06 },
  pipe: { p: AT(GP.a.x + GP.dir.x * (GP.sx + 22), GP.a.z + GP.dir.z * (GP.sx + 22)), yaw: -GP.th + 0.25, pitch: -0.12 },
  view: { p: AT(VP.x - 3.4, VP.z - 2.4), yaw: 0.95, pitch: -0.85 },
  balcony: { p: AT(58.6, -7.6), yaw: -0.55, pitch: -1.0 },
};
// coming up out of the flooded shaft: the camera is moved for you (under water, up, out over the rim), then you have it
let arrive = null, snapLights = true;
function spawn() {
  const h = location.hash.slice(1); let from = null; try { from = sessionStorage.getItem('scfFrom'); if (from === 'poolShaft') sessionStorage.removeItem('scfFrom'); } catch (e) { /* private mode */ }
  if (h === 'frompool' || from === 'poolShaft') { arrive = { t: 0, wet: false }; player.pos.set(-2.45, 0, 1.75); player.vel.set(0, 0, 0); player.yaw = -0.07; player.pitch = -0.03; player.eyeY = 0; player.onGround = true; return; }
  const s = SPAWNS[h]; if (!s) return;
  snapLights = true; player.pos.set(s.p[0], s.p[1], s.p[2]); player.vel.set(0, 0, 0); player.yaw = s.yaw; player.pitch = s.pitch; settle(s.p[0], s.p[2]); player.pos.y = player.eyeY = ground(); player.onGround = true;
}
const keys = new Set();
const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
const typing = (e) => { const t = e.target; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
let jumpQ = 0;
addEventListener('keydown', (e) => { if (typing(e)) return; keys.add(e.code); initAudio(); if (e.code === 'Space') { jumpQ = 0.15; if (document.pointerLockElement === canvas) e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('click', () => { initAudio(); if (AC && AC.state === 'suspended') AC.resume(); if (!locked() && !paused()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* fine */ } } });
addEventListener('mousemove', (e) => { if (!locked() || paused() || (arrive && !arrive.free)) return; const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1); player.yaw -= (e.movementX || 0) * sk; player.pitch = clamp(player.pitch - (e.movementY || 0) * sk, -1.5, 1.5); });

// Where you may stand: the two walkways and the bridge of the main tunnel, and every region beyond (ledges, rooms, catwalks, the great pipe).
// A point outside is brought to the nearest place inside, which is also what slides you along walls, kerbs and railings and keeps you
// from stepping off into the water or the void.
const _c = { x: 0, z: 0, d: 0, reg: -1, u: 0, s: 0 };
function consider(x, z, cx, cz, reg, u, s) { const d = (cx - x) * (cx - x) + (cz - z) * (cz - z); if (d < _c.d) { _c.d = d; _c.x = cx; _c.z = cz; _c.reg = reg; _c.u = u; _c.s = s; } }
const LEFT_Z1 = WELL.z - WELL.rim - R - 0.06;   // the left walkway stops at the shaft's rim
function inRegion(g, x, z) {
  if (g.k === 1) consider(x, z, clamp(x, g.x0, g.x1), clamp(z, g.z0, g.z1), g.i, 0, 0);
  else if (g.k === 2) { const dx = x - g.cx, dz = z - g.cz, l = Math.hypot(dx, dz), q = l > g.r ? g.r / l : 1; consider(x, z, g.cx + dx * q, g.cz + dz * q, g.i, 0, 0); }
  else {
    const fr = g.fr; let best = Infinity, bs = 0;
    for (let i = 0; i < fr.length - 1; i++) {
      const a = fr[i].o, b = fr[i + 1].o, ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
      const px = a.x + ex * t - x, pz = a.z + ez * t - z, d = px * px + pz * pz; if (d < best) { best = d; bs = (i + t) * fr.step; }
    }
    const s = clamp(bs, g.sA, g.sB), f = frameAt(fr, s), u = clamp((x - f.o.x) * f.n.x + (z - f.o.z) * f.n.z, g.uA, g.uB);
    consider(x, z, f.o.x + f.n.x * u, f.o.z + f.n.z * u, g.i, u, s);
  }
}
regions.forEach((g, i) => { g.i = i; });
function settle(x, z) {
  _c.d = Infinity;
  const zc = clamp(z, ZF, Z0 - R - 0.05), e = edge(zc), zl = Math.min(zc, LEFT_Z1);
  consider(x, z, -clamp(-x, edge(zl) + 0.2, W - R), zl, -1, 0, 0);
  consider(x, z, clamp(x, e + RAIL_IN + 0.26, W - R), zc, -1, 0, 0);
  consider(x, z, clamp(x, -(W - R), W - R), clamp(z, BRIDGE_Z - BRIDGE_HW + 0.34, BRIDGE_Z + BRIDGE_HW - 0.34), -1, 0, 0);
  for (let i = 0; i < regions.length; i++) {
    const g = regions[i], bx = Math.max(g.x0 - x, 0, x - g.x1), bz = Math.max(g.z0 - z, 0, z - g.z1); if (bx * bx + bz * bz >= _c.d) continue;
    inRegion(g, x, z);
  }
  return _c;
}
// every region the point is in (for tests)
function regionsAt(x, z, eps = 1e-5) {
  const out = [], e2 = eps * eps; _c.d = Infinity; const zc = clamp(z, ZF, Z0 - R - 0.05), e = edge(zc), zl = Math.min(zc, LEFT_Z1);
  consider(x, z, -clamp(-x, edge(zl) + 0.2, W - R), zl, -1, 0, 0); consider(x, z, clamp(x, e + RAIL_IN + 0.26, W - R), zc, -1, 0, 0);
  consider(x, z, clamp(x, -(W - R), W - R), clamp(z, BRIDGE_Z - BRIDGE_HW + 0.34, BRIDGE_Z + BRIDGE_HW - 0.34), -1, 0, 0);
  if (_c.d < e2) out.push('main tunnel');
  for (const g of regions) { if (x < g.x0 - eps || x > g.x1 + eps || z < g.z0 - eps || z > g.z1 + eps) continue; _c.d = Infinity; inRegion(g, x, z); if (_c.d < e2) out.push(g.name); }
  return out;
}
function mainFloor(x, z) {
  if (Math.abs(z - BRIDGE_Z) < BRIDGE_HW && Math.abs(x) < CH + 0.62) return DECK_Y;
  if (z > ZF && Math.abs(x) < edge(z) + KERB) return KERB_H;
  return 0;
}
// the floor under the point settle() last gave
function ground() { if (_c.reg < 0) return mainFloor(_c.x, _c.z); const g = regions[_c.reg]; return typeof g.y === 'function' ? g.y(_c.x, _c.z, _c.u, _c.s) : g.y; }
function floorAt(x, z) { settle(x, z); return ground(); }
function walkStep(dt) {
  const p = player.pos;
  if (arrive && !arrive.free) return;
  if (window.SCF_FLY && SCF_FLY(p, player.yaw, player.pitch, dt, player.vel, WALK)) { player.onGround = false; player.eyeY = p.y; return; }   // Admin: noclip
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-dt * (player.onGround ? 14 : 3));
  player.vel.x += (wx * sp - player.vel.x) * k; player.vel.z += (wz * sp - player.vel.z) * k;
  if (jumpQ > 0 && player.onGround) { player.vel.y = JUMP; player.onGround = false; jumpQ = 0; }
  const c = settle(p.x + player.vel.x * dt, p.z + player.vel.z * dt);
  p.x = c.x; p.z = c.z; where.reg = c.reg;
  const g = ground(), top = c.reg < 0 ? 4.2 : regions[c.reg].top;
  if (player.onGround && p.y - g < 0.3) { p.y = g; player.vel.y = 0; }
  else { player.vel.y -= GRAV * dt; p.y += player.vel.y * dt; if (p.y <= g) { p.y = g; player.vel.y = 0; player.onGround = true; } else player.onGround = false; }
  // the vaults are low at their sides: no jumping through them
  if (p.y + H > top) { p.y = Math.max(g, top - H); player.vel.y = Math.min(0, player.vel.y); }
  player.eyeY += (p.y - player.eyeY) * (1 - Math.exp(-dt * 18)); if (!player.onGround) player.eyeY = p.y;
}
spawn(); addEventListener('hashchange', spawn);

/* ---- coming up out of the shaft ---- */
// a sheet over the picture for the water in your eyes: green murk while under, runs of water down the glass after
const fx = document.createElement('canvas'); fx.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:2'; document.body.appendChild(fx);
const fxg = fx.getContext('2d'), RUNS = []; { const rnd = rng(2024); for (let i = 0; i < 34; i++) RUNS.push({ x: rnd(), y: rnd() * 0.7 - 0.3, l: 0.08 + rnd() * 0.22, v: 0.25 + rnd() * 0.6, w: 2 + rnd() * 5, d: rnd() * 0.8 }); }
const UFOG = new THREE.Color(0x05221c);
const ease = (t) => t * t * (3 - 2 * t);
const ARR = { rise: 4.4, breach: 5.6, out: 8.6, dry: 11.5 };
const eye = new V3();
function stepArrive(dt) {
  const a = arrive, t = (a.t += dt), bobble = Math.sin(t * 2.3) * 0.03;
  let y, x = WELL.x, z = WELL.z, pitch, yaw = -0.07;
  if (t < ARR.rise) { const k = t / ARR.rise; y = lerp(-8.2, WELL.wy - 0.22, 1 - Math.pow(1 - k, 1.7)); pitch = lerp(1.42, 1.2, k); x += Math.sin(t * 1.3) * 0.08 * (1 - k); z += Math.cos(t * 1.1) * 0.06 * (1 - k); yaw += Math.sin(t * 0.7) * 0.25; }
  else if (t < ARR.breach) { const k = ease((t - ARR.rise) / (ARR.breach - ARR.rise)); y = lerp(WELL.wy - 0.22, 0.56, k) + bobble; pitch = lerp(1.2, 0.1, k); }
  else if (t < ARR.out) { const k = (t - ARR.breach) / (ARR.out - ARR.breach), k2 = ease(k), pull = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.12;
    y = lerp(0.56, H - EYE, ease(Math.min(1, k * 1.35))) - pull + bobble * (1 - k); x = lerp(WELL.x, player.pos.x, k2); z = lerp(WELL.z, player.pos.z, ease(clamp(k * 1.25 - 0.2, 0, 1))); pitch = lerp(0.1, player.pitch, k2) - Math.sin(k * Math.PI) * 0.35; }
  if (t >= ARR.out) { y = H - EYE; x = player.pos.x; z = player.pos.z; pitch = player.pitch; a.free = true; }
  eye.set(x, y, z); camera.position.copy(eye); camera.rotation.set(pitch, yaw, 0);
  const under = y < WELL.wy;
  if (!under && zone.under) { a.tw = t; splash(); }
  zone.under = under; WELL.site.I = under ? 2.6 : 0;
  wellMat.uniforms.uStir.value = under ? 0.25 : Math.max(0, 1 - (t - (a.tw || t)) / 3.5);
}
function drawFx() {
  const a = arrive; if (!a) { if (fx.style.display !== 'none') { fx.style.display = 'none'; canvas.style.filter = ''; } return; }
  const w = Math.round(innerWidth / 2), h = Math.round(innerHeight / 2); if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
  fx.style.display = 'block'; fxg.clearRect(0, 0, w, h);
  if (zone.under) {
    const g = fxg.createRadialGradient(w / 2, h * 0.42, h * 0.08, w / 2, h / 2, h * 0.95); g.addColorStop(0, 'rgba(40,110,90,0.10)'); g.addColorStop(0.55, 'rgba(10,60,50,0.45)'); g.addColorStop(1, 'rgba(0,18,16,0.92)');
    fxg.fillStyle = g; fxg.fillRect(0, 0, w, h); canvas.style.filter = 'blur(' + (1.6 + Math.sin(a.t * 1.7) * 0.5).toFixed(2) + 'px)';
  } else {
    const q = clamp(1 - (a.t - (a.tw || 0)) / (ARR.dry - ARR.breach + 0.6), 0, 1);
    canvas.style.filter = q > 0.02 ? 'blur(' + (q * q * 7).toFixed(2) + 'px)' : '';
    fxg.fillStyle = 'rgba(30,90,75,' + (0.3 * q * q).toFixed(3) + ')'; fxg.fillRect(0, 0, w, h);
    for (const r of RUNS) {
      const tt = a.t - (a.tw || 0) - r.d; if (tt < 0) continue; const y0 = (r.y + r.v * tt * (0.4 + 0.6 * q)) * h, x = r.x * w + Math.sin(tt * 2 + r.x * 30) * 3, g = fxg.createLinearGradient(0, y0 - r.l * h, 0, y0);
      g.addColorStop(0, 'rgba(210,235,225,0)'); g.addColorStop(0.85, 'rgba(210,235,225,' + (0.16 * q).toFixed(3) + ')'); g.addColorStop(1, 'rgba(240,255,250,' + (0.34 * q).toFixed(3) + ')');
      fxg.fillStyle = g; fxg.fillRect(x - r.w / 2, y0 - r.l * h, r.w, r.l * h); fxg.beginPath(); fxg.arc(x, y0, r.w * 0.75, 0, 6.3); fxg.fillStyle = 'rgba(235,250,245,' + (0.3 * q).toFixed(3) + ')'; fxg.fill();
    }
    if (q <= 0) arrive = null;
  }
}

/* ---------------------------------------------------------------- */
/* the frame                                                         */
/* ---------------------------------------------------------------- */
// the five roaming lights: each goes to one of the five nearest lamps, fading out and in when it moves
function stepLights(dt) {
  const p = zone.under ? eye : player.pos;
  for (const s of SITES) s.d = Math.hypot(s.pos.x - p.x, s.pos.y - 1.5 - p.y, s.pos.z - p.z);
  const want = SITES.slice().sort((a, b) => a.d - b.d).slice(0, POOL.length);
  if (snapLights) { snapLights = false; POOL.forEach((q, i) => { q.site = want[i]; q.k = 1; q.light.position.copy(q.site.pos); q.light.color.copy(q.site.col); q.light.distance = q.site.range; }); }
  for (const q of POOL) { const i = q.site ? want.indexOf(q.site) : -1; if (i >= 0) { want.splice(i, 1); q.k = Math.min(1, q.k + dt * 3); } else q.k = Math.max(0, q.k - dt * 4); }
  for (const q of POOL) {
    if (q.k <= 0 && want.length) { q.site = want.shift(); q.light.position.copy(q.site.pos); q.light.color.copy(q.site.col); q.light.distance = q.site.range; }
    const s = q.site; q.light.intensity = s ? s.I * s.fk * q.k * sstep(62, 46, s.d) : 0;
  }
  for (const q of POOL) { lampPos[q.i].copy(q.light.position); lampCol[q.i].copy(q.light.color).multiplyScalar(q.light.intensity); lampRange[q.i] = q.light.distance; }
}
let last = performance.now(), time = 0, frames = 0, camFar = 160;
const bob = { t: 0 };
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; frames++;
  const busy = window.SCF_LOADING && window.SCF_LOADING.active;
  jumpQ = Math.max(0, jumpQ - dt);
  if (!busy && !paused()) walkStep(dt);
  const p = player.pos;
  // which world is in sight: the abyss is drawn only from the last passage on
  const dm = Math.hypot(p.x - MOUTH.x, p.z - MOUTH.z);
  zone.out = p.z < MOUTH.z + 0.3; zone.see = zone.out || dm < 75 || p.z < MOUTH.z + 50;
  if (AG.visible !== zone.see) { AG.visible = dome.visible = zone.see; }
  dust.visible = zone.out;
  const far = zone.see ? 1700 : 160, near = zone.out ? 0.1 : 0.05;
  if (far !== camFar || camera.near !== near) { camFar = far; camera.far = far; camera.near = near; camera.updateProjectionMatrix(); }
  waterMat.uniforms.uTime.value = time; wellMat.uniforms.uTime.value = time; abyssU.uTime.value = time;
  TX.stream.offset.y = (time * 1.9) % 1;
  stepDrips(dt); stepWisps(dt);
  if (zone.see) { for (const w of WHEELS) w.o.rotation.z += w.v * dt; for (const r of RAMS) r.o.position.y = r.y + r.a * Math.sin(time * r.w + r.ph); stepPuffs(); lightMat.uniforms.uPx.value = PXK(); }
  // one lamp is on its way out
  const fl = LAMPS[1], fk = Math.sin(time * 31) * Math.sin(time * 7.3) > 0.82 ? 0.55 : 1;
  fl.site.fk = fk; fl.core.material.opacity = 0.9 * fk;
  const speed = Math.hypot(player.vel.x, player.vel.z), moving = player.onGround && speed > 0.5 && !(window.SCF_NOCLIP && window.SCF_NOCLIP());
  if (moving) bob.t += dt * speed * 1.9;
  if (arrive && !arrive.free && !busy) stepArrive(dt);
  else {
    if (arrive && arrive.free) arrive.t += dt;
    zone.under = false;
    camera.position.set(p.x, player.eyeY + H - EYE + (moving ? Math.sin(bob.t) * 0.03 : 0), p.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
  }
  if (arrive && busy) { camera.position.set(WELL.x, -8.2, WELL.z); camera.rotation.set(1.42, -0.07, 0); zone.under = true; }
  // under water the murk closes in
  if (zone.under) { scene.fog.color.copy(UFOG); scene.fog.density = 0.3; } else if (scene.fog.density !== 0.026) { scene.fog.color.copy(FOG); scene.fog.density = 0.026; }
  dome.position.copy(camera.position);
  stepLights(dt); stepAudio(); drawFx();
  if (frames < 4) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
}
if (window.SCF_LOADING && window.SCF_LOADING.hold) window.SCF_LOADING.hold(() => frames > 3);
requestAnimationFrame(frame);
window.__sw = { player, keys, scene, camera, renderer, LAMPS, SPAWNS, SITES, POOL, settle, floorAt, ground, walkStep, edge, branches, regions, regionsAt, ROUTE, MOUTH, GP, VP, WELL, zone, M, AG,
  paths: { R1, P2, D2, N3, W3, FP }, ends: { D2: D2_FALL, W3: W3_BARS }, get arrive() { return arrive; }, get tris() { return abyssTris; } };
