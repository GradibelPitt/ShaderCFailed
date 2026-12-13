// SEWER: an old brick sewer. One long barrel vault with a channel of murky running water down the middle and a raised
// walkway on each side, a tube railing along the right one and a plank bridge across. At the far end the tunnel forks into two
// lower arches with a brick pillar and a cutwater between them; each branch curves away into the dark and ends at a grate.
// Everything is drawn in code (brick, stone, rust, water): no image files.
// Standalone for now: no story, no items, nothing on screen. Always first person.
// Layout (metres): the tunnel runs along -Z from the back wall (z = 4) to the fork (z = -70). x = 0 is the middle of the channel.
// Debug: sewer.html#fork, #bridge, #back, #branch, #branch2 (where you start), window.__sw.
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
function branchFrames(sg) {
  const fr = []; let x = sg * BR.cx, z = ZF;
  for (let i = 0; i <= Math.round(BR.L / BR.step); i++) {
    const s = i * BR.step, phi = Math.max(0, s - BR.straight) / BR.rad, d = new V3(sg * Math.sin(phi), 0, -Math.cos(phi));
    fr.push({ o: new V3(x, 0, z), n: new V3(sg * Math.cos(phi), 0, Math.sin(phi)), d, s, sg });
    const ph2 = Math.max(0, s + BR.step / 2 - BR.straight) / BR.rad; x += sg * Math.sin(ph2) * BR.step; z -= Math.cos(ph2) * BR.step;
  }
  return fr;
}
const branches = [branchFrames(-1), branchFrames(1)];
function frameAt(fr, s) {
  const t = clamp(s / BR.step, 0, fr.length - 1), i = Math.min(fr.length - 2, Math.floor(t)), k = t - i, a = fr[i], b = fr[i + 1];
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
  add(sweep(mainFrames, (f) => [[sg * W, 0], [sg * (edge(f.z) + KERB), 0]], { su: 0.9, sv: 1.2 }), M.pave);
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

/* ---- the two branches ---- */
const brArch = (u) => BR.spr + Math.sqrt(Math.max(0, BR.half * BR.half - u * u));
branches.forEach((fr, bi) => {
  const k0 = BR.kerb;
  add(sweep(fr, () => { const p = [[-BR.half, FLOOR_Y], [-BR.half, 0], [-BR.half, BR.spr]]; for (let i = 1; i < 16; i++) { const th = Math.PI * (1 - i / 16); p.push([BR.half * Math.cos(th), BR.spr + BR.half * Math.sin(th)]); } p.push([BR.half, BR.spr], [BR.half, 0]); return p; }, { v0: 1.1 }), M.brick, true);
  add(sweep(fr, () => [[BR.half, 0], [k0 + KERB, 0]], { su: 0.9, sv: 1.2 }), M.pave);
  add(sweep(fr, () => [[k0 + KERB, 0], [k0 + KERB, KERB_H], [k0 + 0.06, KERB_H], [k0, KERB_H - 0.05], [k0, -0.1]], { flat: true, su: 1.8, sv: 0.9 }), M.stone);
  add(sweep(fr, () => [[k0, -0.1], [k0, FLOOR_Y]]), M.brick);
  // the end: a grate, and nothing past it
  const f = frameAt(fr, BR.L - 0.6), at = (u, y) => new V3(f.o.x + f.n.x * u, y, f.o.z + f.n.z * u);
  for (let u = -BR.half + 0.12; u < BR.half; u += 0.2) tube(M.bars, at(u, u < k0 ? FLOOR_Y : 0), at(u, brArch(u)), 0.022, 6);
  for (const y of [0.55, 1.45, 2.3]) { const hu = Math.min(BR.half, Math.sqrt(Math.max(0, BR.half * BR.half - Math.pow(Math.max(0, y - BR.spr), 2)))); tube(M.bars, at(-hu, y), at(hu, y), 0.03, 6); }
  const e = fr[fr.length - 1], cg = new THREE.BufferGeometry(), c = (u, y) => [e.o.x + e.n.x * u, y, e.o.z + e.n.z * u];
  cg.setAttribute('position', new THREE.Float32BufferAttribute([...c(-1.6, -1.3), ...c(1.6, -1.3), ...c(-1.6, 3.2), ...c(1.6, 3.2)], 3)); cg.setIndex([0, 1, 2, 2, 1, 3]);
  add(cg, M.black, false, false);
});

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
  L.light = lampLight(at(0.62), L.col, L.I, L.range, L.shadow);
  L.core = glow(at(0.36), L.col, 1.7, 0.9, false); L.halo = glow(at(0.6), L.col, 9, 0.2, false);
}
// one dim lamp far down each branch, round the bend
branches.forEach((fr, bi) => {
  const f = frameAt(fr, 14.5), col = bi ? WARM : COOL, p = new V3(f.o.x + f.n.x * (BR.half - 0.12), 2.05, f.o.z + f.n.z * (BR.half - 0.12));
  const yaw = Math.atan2(f.n.x, f.n.z);
  block(M.dark, p.x, p.y, p.z, 0.3, 0.16, 0.1, yaw); block(bulbMat(col), p.x - f.n.x * 0.07, p.y, p.z - f.n.z * 0.07, 0.22, 0.09, 0.05, yaw);
  const lp = new V3(p.x - f.n.x * 0.5, 2.0, p.z - f.n.z * 0.5);
  lampLight(lp, col, 11, 13, false); glow(lp.clone().addScaledVector(f.n, 0.35), col, 1.1, 0.7, true); glow(lp, col, 4.5, 0.12, true);
});
scene.add(new THREE.HemisphereLight(0x3a3626, 0x0c0d08, 0.5));

/* ---- water ---- */
const OUTFALLS = [{ z: -11, sg: -1 }, { z: -26, sg: 1 }, { z: -40, sg: -1 }, { z: -61, sg: 1 }];
const NL = lampPos.length;
const waterMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uLampPos: { value: lampPos }, uLampCol: { value: lampCol }, uLampRange: { value: lampRange },
    uFogColor: { value: FOG }, uFogDensity: { value: scene.fog.density },
    uSplash: { value: OUTFALLS.map((o) => new THREE.Vector2(o.sg * (edge(o.z) - 0.34), o.z)) }, uNose: { value: new THREE.Vector2(0, ZF + 1.6) },
  },
  defines: { NL, NS: OUTFALLS.length },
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
  const RISE = 0.16;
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
/* sound: the water, made from noise; starts with the first click or key */
/* ---------------------------------------------------------------- */
let AC = null, rushG = null, weirG = null, weirPan = null, plinkOut = null;
function initAudio() {
  if (AC) return;
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  try { AC = new Ctx(); } catch (e) { return; }
  const len = AC.sampleRate * 3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); let b = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = b * 2.6 + w * 0.12; }
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; rushG = AC.createGain(); rushG.gain.value = 0;
  src.connect(lp); lp.connect(rushG); rushG.connect(AC.destination);
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.5; weirG = AC.createGain(); weirG.gain.value = 0;
  src.connect(bp); bp.connect(weirG);
  if (AC.createStereoPanner) { weirPan = AC.createStereoPanner(); weirG.connect(weirPan); weirPan.connect(AC.destination); } else weirG.connect(AC.destination);
  // drips ring on in the vault: a short echo
  plinkOut = AC.createGain(); const dl = AC.createDelay(0.5), fb = AC.createGain(); dl.delayTime.value = 0.21; fb.gain.value = 0.38;
  plinkOut.connect(AC.destination); plinkOut.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(AC.destination);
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
function stepAudio() {
  if (!AC || !rushG) return;
  const p = player.pos, dx = -p.x, dz = (ZF + 1) - p.z, dist = Math.hypot(dx, dz), t = AC.currentTime;
  const inBranch = p.z < ZF ? 0.75 : 1;
  rushG.gain.setTargetAtTime(0.085 * inBranch, t, 0.2);
  weirG.gain.setTargetAtTime(0.012 + 0.11 / (1 + dist * dist * 0.012), t, 0.2);
  if (weirPan) { const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), right = (dx * cy - dz * sy) / Math.max(1, dist); weirPan.pan.setTargetAtTime(clamp(right, -1, 1) * 0.7, t, 0.15); }
}

/* ---------------------------------------------------------------- */
/* you                                                               */
/* ---------------------------------------------------------------- */
const H = 1.7, EYE = 0.12, R = 0.3, GRAV = 19, JUMP = 5.2, WALK = 3.6, RUN = 6.0;
const player = { pos: new V3(-2.1, 0, 1.6), vel: new V3(), yaw: -0.07, pitch: -0.03, onGround: true, eyeY: 0 };
const SPAWNS = {
  fork: { p: [-2.05, 0, -58.5], yaw: -0.2, pitch: 0.02 },
  bridge: { p: [0, DECK_Y, BRIDGE_Z], yaw: 0, pitch: -0.24 },
  back: { p: [2.55, 0, -64], yaw: Math.PI + 0.05, pitch: 0.0 },
  branch: { p: [-2.6, 0, ZF - 6], yaw: 0.2, pitch: 0 },
  branch2: { p: [2.6, 0, ZF - 6], yaw: -0.2, pitch: 0 },
};
function spawn() {
  const s = SPAWNS[location.hash.slice(1)]; if (!s) return;
  player.pos.set(s.p[0], s.p[1], s.p[2]); player.vel.set(0, 0, 0); player.yaw = s.yaw; player.pitch = s.pitch; player.eyeY = s.p[1];
}
spawn(); addEventListener('hashchange', spawn);
const keys = new Set();
const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
const typing = (e) => { const t = e.target; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
let jumpQ = 0;
addEventListener('keydown', (e) => { if (typing(e)) return; keys.add(e.code); initAudio(); if (e.code === 'Space') { jumpQ = 0.15; if (document.pointerLockElement === canvas) e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('click', () => { initAudio(); if (AC && AC.state === 'suspended') AC.resume(); if (!locked() && !paused()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* fine */ } } });
addEventListener('mousemove', (e) => { if (!locked() || paused()) return; const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1); player.yaw -= (e.movementX || 0) * sk; player.pitch = clamp(player.pitch - (e.movementY || 0) * sk, -1.5, 1.5); });

// Where you may stand: the two walkways, the bridge, and the ledge in each branch. A point outside is brought to the nearest place inside,
// which is also what slides you along walls, kerbs and the railing. The channel is never stood in.
const _c = { x: 0, z: 0 };
function consider(x, z, cx, cz) { const d = (cx - x) * (cx - x) + (cz - z) * (cz - z); if (d < _c.d) { _c.d = d; _c.x = cx; _c.z = cz; } }
function settle(x, z) {
  _c.d = Infinity;
  const zc = clamp(z, ZF, Z0 - R - 0.05), e = edge(zc);
  consider(x, z, -clamp(-x, e + 0.2, W - R), zc);
  consider(x, z, clamp(x, e + RAIL_IN + 0.26, W - R), zc);
  consider(x, z, clamp(x, -(W - R), W - R), clamp(z, BRIDGE_Z - BRIDGE_HW + 0.34, BRIDGE_Z + BRIDGE_HW - 0.34));
  for (const fr of branches) {
    let best = Infinity, bs = 0;
    for (let i = 0; i < fr.length - 1; i++) {
      const a = fr[i].o, b = fr[i + 1].o, ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
      const px = a.x + ex * t - x, pz = a.z + ez * t - z, d = px * px + pz * pz; if (d < best) { best = d; bs = (i + t) * BR.step; }
    }
    const s = clamp(bs, 0, BR.L - 0.6 - R - 0.05), f = frameAt(fr, s), u = clamp((x - f.o.x) * f.n.x + (z - f.o.z) * f.n.z, BR.kerb + 0.2, BR.half - R);
    consider(x, z, f.o.x + f.n.x * u, f.o.z + f.n.z * u);
  }
  return _c;
}
function floorAt(x, z) {
  if (Math.abs(z - BRIDGE_Z) < BRIDGE_HW && Math.abs(x) < CH + 0.62) return DECK_Y;
  if (z > ZF && Math.abs(x) < edge(z) + KERB) return KERB_H;
  return 0;
}
function walkStep(dt) {
  const p = player.pos;
  if (window.SCF_FLY && SCF_FLY(p, player.yaw, player.pitch, dt, player.vel, WALK)) { player.onGround = false; player.eyeY = p.y; return; }   // Admin: noclip
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-dt * (player.onGround ? 14 : 3));
  player.vel.x += (wx * sp - player.vel.x) * k; player.vel.z += (wz * sp - player.vel.z) * k;
  if (jumpQ > 0 && player.onGround) { player.vel.y = JUMP; player.onGround = false; jumpQ = 0; }
  const c = settle(p.x + player.vel.x * dt, p.z + player.vel.z * dt);
  p.x = c.x; p.z = c.z;
  const g = floorAt(p.x, p.z);
  if (player.onGround && p.y - g < 0.3) { p.y = g; player.vel.y = 0; }
  else { player.vel.y -= GRAV * dt; p.y += player.vel.y * dt; if (p.y <= g) { p.y = g; player.vel.y = 0; player.onGround = true; } else player.onGround = false; }
  // the vault is low at the sides of a branch: no jumping through it
  const top = p.z < ZF ? 2.35 : 4.2; if (p.y + H > top) { p.y = top - H; player.vel.y = Math.min(0, player.vel.y); }
  player.eyeY += (p.y - player.eyeY) * (1 - Math.exp(-dt * 18)); if (!player.onGround) player.eyeY = p.y;
}

/* ---------------------------------------------------------------- */
/* the frame                                                         */
/* ---------------------------------------------------------------- */
let last = performance.now(), time = 0, frames = 0;
const bob = { t: 0 };
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; frames++;
  const busy = window.SCF_LOADING && window.SCF_LOADING.active;
  jumpQ = Math.max(0, jumpQ - dt);
  if (!busy && !paused()) walkStep(dt);
  waterMat.uniforms.uTime.value = time;
  TX.stream.offset.y = (time * 1.9) % 1;
  stepDrips(dt); stepAudio();
  // one lamp is on its way out
  const fl = LAMPS[1], fk = Math.sin(time * 31) * Math.sin(time * 7.3) > 0.82 ? 0.55 : 1;
  fl.light.intensity = fl.I * fk; fl.core.material.opacity = 0.9 * fk; lampCol[1].set(fl.col).multiplyScalar(fl.I * fk);
  const p = player.pos, speed = Math.hypot(player.vel.x, player.vel.z), moving = player.onGround && speed > 0.5 && !(window.SCF_NOCLIP && window.SCF_NOCLIP());
  if (moving) bob.t += dt * speed * 1.9;
  camera.position.set(p.x, player.eyeY + H - EYE + (moving ? Math.sin(bob.t) * 0.03 : 0), p.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  if (frames < 4) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
}
if (window.SCF_LOADING && window.SCF_LOADING.hold) window.SCF_LOADING.hold(() => frames > 3);
requestAnimationFrame(frame);
window.__sw = { player, keys, scene, camera, renderer, LAMPS, SPAWNS, settle, floorAt, walkStep, edge, branches, M };
