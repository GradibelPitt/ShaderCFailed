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
// #balcony, #floor30, #floor82, #floor150 (the floors below), #tower (the bridge over the pit), #pitfloor (the bottom of the pit), #frompool; window.__sw.
// Another way to the abyss: two narrow side passages off the left walkway near the start drop you into fast water, and you drift with it
// (pipes, chambers, a chute, a reservoir) until it pours out of the abyss's wall into a catch tank; a stair and a gantry lead to the mouth.
// Debug: #slide (by the first passage), #drift, #drift2 (the reservoir), #falls (just before the fall), #landing (the tank's deck).
// From the Black Tower: sewer.html#fromshepherd (or sessionStorage scfFrom = 'shepherd') puts you on a tower's high deck in the abyss, the
// Shepherd's light gate shut behind you; sessionStorage scfGun = '1' means you carry the tower's pistol. Chimney things on the tank tops
// along the high main spit soot at you (only on this way in). A ladder and a walk on the main lead to a control room, whose console turns
// six arms into a way down to the next tower. Health (js/hpbar.js) is always shown; long falls hurt or kill; dead, you start again where
// you came in. Debug: #fromshepherd, #enemies (the same, with the pistol), #console (standing at the console).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { createHPBar } from './hpbar.js';
import './ctlpanel.js';
import { SP } from './sewerplay.js';   // the playground look for the Render Console's X key, and its slides (user 2026-12-22)
// (user 2026-12-17: under water like a real renderer, not a sheet of green over the screen) fog with a negative density is water:
// each colour is absorbed at its own rate (red first, then green; blue goes furthest) and the murk's own colour takes its place
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
  `#ifdef FOG_EXP2
  if (fogDensity < 0.0) { vec3 swT = exp(fogDensity * vFogDepth * vec3(1.0, 0.42, 0.34)); gl_FragColor.rgb = gl_FragColor.rgb * swT * mix(vec3(0.75, 0.92, 1.0), vec3(1.0), swT) + fogColor * (1.0 - swT); } else
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
// (2026-12-22, speed) a lamp out of a pixel's reach adds nothing to it: its shading is skipped, not worked out and thrown away
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');   // (the first of them = the point lamps, the only kind here)
import { buildPistol, GUN as PISTOL } from './towergun.js';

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
const SLIDE_Z = [-7, -21];   // the two side passages off the left walkway (see the drift)

/* ---------------------------------------------------------------- */
/* renderer, scene, camera                                           */
/* ---------------------------------------------------------------- */
const canvas = document.getElementById('c');
canvas.style.display = 'block';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const LOW = !!(window.SCF_QUALITY && window.SCF_QUALITY.low);   // a slow computer (js/loading.js): smaller shadow maps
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
addEventListener('resize', () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------------------------------------------------------------- */
/* textures, drawn in code                                           */
/* ---------------------------------------------------------------- */
// smooth noise that tiles: a cx by cy lattice of random values, blended
function tnoise(S, cx, cy, rnd) {
  const g = new Float32Array(cx * cy); for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(S * S), xi = new Int32Array(S), xj = new Int32Array(S), xt = new Float64Array(S);   // (each column's cell and blend, worked out once)
  for (let x = 0; x < S; x++) { const fx = x / S * cx, ix = Math.floor(fx), tx = fx - ix; xi[x] = ix; xj[x] = (ix + 1) % cx; xt[x] = tx * tx * (3 - 2 * tx); }
  for (let y = 0; y < S; y++) {
    const fy = y / S * cy, iy = Math.floor(fy), r0 = iy * cx, r1 = (iy + 1) % cy * cx, o = y * S; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < S; x++) {
      const tx = xt[x], a = g[r0 + xi[x]], b = g[r0 + xj[x]], c = g[r1 + xi[x]], d = g[r1 + xj[x]];
      out[o + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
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
  for (let i = 0; i < frames.length - 1; i++) for (let j = 0; j < m - 1; j++) { if (o.skip && o.skip(i, j)) continue; const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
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
add(sweep(mainFrames, vaultProf(W, SPR, 0, 0), { skip: (i, j) => j < 2 && SLIDE_Z.some((z) => mainFrames[i].z === z + 1) }), M.brick);   // less the left wall where the side passages' doors are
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
  if (shadow) { l.castShadow = true; l.shadow.mapSize.setScalar(LOW ? 512 : 1024); l.shadow.camera.near = 0.2; l.shadow.camera.far = range; l.shadow.bias = -0.003; l.shadow.normalBias = 0.04; }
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
poolLight(null); poolLight(null);   // two more to roam: the side passages, the drift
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
/* the side passages by the start, and the drift                     */
/* ================================================================ */
// Two narrow passages leave the left walkway (z = -7 and z = -21). Each goes down, turns slick and steep, and drops you into a sump: the water
// takes you under a wall and up into a flooded pipe. From there you drift: concrete pipe, a chamber where a side arch pours in, more pipe, a
// brick barrel, a chamber where a second stream joins, a dark narrow pipe and a chute, a reservoir hall where it slows, a last pipe towards
// grey light, and out of the abyss's wall as a waterfall into a catch tank (see the abyss). Everything is along one path: s is metres along it,
// u is how far to the right of its middle, heights are above the water unless said.
const GREEN = 0x7ff0a8, LIME = 0xb6f08a, HALL = 0xb4e6d2;
const OUT = { x: -57.7, R: 2.4, cy: 0.4, lip: -2.6, y: 0, yc: 0 };   // the outfall, in the abyss's own space (y: the water at the lip, set below)
const R_V0 = 6;                                                        // the speed the water's pattern is laid out for
const pw = (tab, s) => { let i = 0; while (i < tab.length - 2 && s > tab[i + 1][0]) i++; const a = tab[i], b = tab[i + 1]; return lerp(a[1], b[1], clamp((s - a[0]) / (b[0] - a[0]), 0, 1)); };

/* ---- the path ---- */
const RF = mkPath(-19, -20, -Math.PI / 2, [[24, 0], [30, -1.135], [16, 0], [14, 0], [30, 1.548], [26, 0], [30, 0.798], [34, 2.086], [32, 0], [34, -1.407], [16, 0], [30, -1.871], [14, 0], [30, 1.556], [14, 0], [76, 0]]);
{
  // the last pipe: a long S from the reservoir to the outfall, then straight through the abyss's wall
  const a = RF[RF.length - 1].o, bx = MOUTH.x + OUT.x, bz = MOUTH.z + 9, K = 95, pts = [];
  for (let i = 1; i <= 800; i++) { const t = i / 800, h00 = 2 * t * t * t - 3 * t * t + 1, h10 = t * t * t - 2 * t * t + t, h01 = -2 * t * t * t + 3 * t * t, h11 = t * t * t - t * t; pts.push([h00 * a.x + h01 * bx, h00 * a.z + h01 * bz - (h10 + h11) * K]); }
  for (let i = 1; i <= 60; i++) pts.push([bx, lerp(bz, MOUTH.z + OUT.lip, i / 60)]);
  let len = 0; const acc = [0]; let px = a.x, pz = a.z; for (const p of pts) { len += Math.hypot(p[0] - px, p[1] - pz); acc.push(len); px = p[0]; pz = p[1]; }
  const n = Math.round(len / 0.5); let j = 0; pts.unshift([a.x, a.z]);
  for (let i = 1; i <= n; i++) {
    const d = len * i / n; while (j < acc.length - 2 && acc[j + 1] < d) j++;
    const k = (d - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]), x = lerp(pts[j][0], pts[j + 1][0], k), z = lerp(pts[j][1], pts[j + 1][1], k), dx = pts[j + 1][0] - pts[j][0], dz = pts[j + 1][1] - pts[j][1], th = Math.atan2(dx, -dz);
    RF.push({ o: new V3(x, 0, z), n: new V3(Math.cos(th), 0, Math.sin(th)), d: new V3(Math.sin(th), 0, -Math.cos(th)), s: 450 + i * 0.5, th });
  }
  RF.L = 450 + n * 0.5;
}
const RL = RF.L;
// where things are along it
const RS = { x1: [70, 84], brick: [170, 270], x2: [270, 286], dark: [286, 374], chute: [360, 374], hall: [374, 450], in: 5 };
const HALL_DROP = 1.0;
const rLevel = (s) => (s <= 360 ? -3.0 - 0.0015 * s : s <= 374 ? -3.54 - 3.4 * sstep(360, 374, s) : -3.54 - 3.4 - HALL_DROP - 0.004 * Math.max(0, s - 450));
const HALL_Y = rLevel(400);
for (const f of RF) f.o.y = rLevel(f.s);
OUT.y = rLevel(RL); OUT.yc = OUT.y + OUT.cy;
// how fast it carries you, and how far from the middle you can get
const R_SPEED = [[0, 5], [8, 6.5], [70, 6.5], [77, 5.6], [84, 6.5], [100, 7], [170, 6.8], [176, 5.5], [270, 5.5], [278, 4.8], [286, 6.5], [296, 8.5], [360, 9.5], [368, 11.5], [374, 10], [380, 5], [390, 2.4], [438, 2.3], [450, 4.5], [470, 6.2], [RL - 30, 8], [RL, 9]];
const R_UMAX = [[0, 1.65], [71, 1.65], [75, 2.6], [79, 2.6], [83, 1.65], [169, 1.65], [172, 1.95], [269, 1.95], [272, 2.6], [282, 2.6], [285.5, 1.15], [374, 1.15], [382, 3.6], [440, 3.6], [449, 1.75], [RL, 1.75]];
{ let tau = 0; RF.forEach((f, i) => { if (i) tau += 0.5 / pw(R_SPEED, f.s - 0.25); f.L = tau * R_V0; }); }
const rfr = (s0, s1) => RF.slice(Math.round(s0 * 2), Math.round(s1 * 2) + 1);
const rFrame = (s) => RF[clamp(Math.round(s * 2), 0, RF.length - 1)];
const rCold = (s) => sstep(RL - 80, RL - 4, s);
// how much the walls glow of themselves: [green, cold]
const rAmb = (s) => [(1 - 0.85 * sstep(284, 294, s) * sstep(376, 368, s)) * (1 + 0.5 * sstep(372, 382, s) * sstep(452, 444, s)) * (1 - 0.7 * rCold(s)), rCold(s) * 1.5];
// how rough the water is
const R_BUMPS = [[1.5, 0, 1.5, 3.2]];   // [s, u, how much, how wide]
const rTurb = (s, u) => {
  let t = s < 70 ? 0.34 : s < 84 ? 0.45 : s < 170 ? 0.36 : s < 270 ? 0.26 : s < 286 ? 0.45 : s < 358 ? 0.5 : s < 374 ? 0.95 : s < 450 ? 0.05 + 0.3 * sstep(438, 450, s) : 0.34 + 0.3 * sstep(RL - 30, RL, s);
  for (const b of R_BUMPS) { const ds = s - b[0], du = u - b[1]; t += b[2] * Math.exp(-(ds * ds + du * du) / (b[3] * b[3])); }
  return t;
};

/* ---- textures and materials ---- */
function concSet(seed) {
  const S = 512, rnd = rng(seed), a = fbm(S, 5, 5, 5, rnd), b = fbm(S, 40, 40, 3, rnd), st = fbm(S, 26, 3, 3, rnd), crack = new Float32Array(S * S);
  for (let k = 0; k < 10; k++) {
    let x = rnd() * S, y = rnd() * S, dir = rnd() * 6.283; const n = 100 + rnd() * 240;
    for (let i = 0; i < n; i++) {
      dir += (rnd() - 0.5) * 0.8; if (rnd() < 0.012) dir += (rnd() - 0.5) * 2.5; x += Math.cos(dir); y += Math.sin(dir);
      const xi = ((x | 0) % S + S) % S, yi = ((y | 0) % S + S) % S; crack[yi * S + xi] = 1; crack[yi * S + (xi + 1) % S] = Math.max(crack[yi * S + (xi + 1) % S], 0.5);
    }
  }
  const cC = mkCanvas(S), gC = cC.getContext('2d'), iC = gC.createImageData(S, S), cR = mkCanvas(S), gR = cR.getContext('2d'), iR = gR.createImageData(S, S), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, jx = Math.min(x, S - x), joint = jx < 4 ? 1 : 0, lip = jx < 14 ? 1 : 0, board = y % 64 < 2 ? 1 : 0, c = crack[i];
    const v = (0.58 + a[i] * 0.6) * (0.86 + b[i] * 0.28) * (1 - 0.3 * sstep(0.5, 0.75, st[i])) * (joint ? 0.5 : 1) * (1 - c * 0.6) * (board ? 0.9 : 1);
    iC.data[i * 4] = clamp(128 * v, 0, 255); iC.data[i * 4 + 1] = clamp(130 * v, 0, 255); iC.data[i * 4 + 2] = clamp(118 * v, 0, 255); iC.data[i * 4 + 3] = 255;
    h[i] = joint ? 40 : (lip ? 190 : 165) + (b[i] - 0.5) * 70 + (a[i] - 0.5) * 50 - c * 110 - board * 25;
    const r = clamp(170 + (a[i] - 0.5) * 120 + joint * 40, 0, 255); iR.data[i * 4] = iR.data[i * 4 + 1] = iR.data[i * 4 + 2] = r; iR.data[i * 4 + 3] = 255;
  }
  gC.putImageData(iC, 0, 0); gR.putImageData(iR, 0, 0);
  return { map: tex(cC, true), normalMap: tex(normalCanvas(h, S, 0.025), false), roughnessMap: tex(cR, false) };
}
TX.conc = concSet(57);
TX.puff = (() => {
  const S = 128, cv = mkCanvas(S), g = cv.getContext('2d'), im = g.createImageData(S, S), n = fbm(S, 4, 4, 4, rng(808));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, r = Math.hypot(x - S / 2, y - S / 2) / (S / 2), a = clamp((1 - r) * 1.5, 0, 1) * sstep(0.25, 0.75, n[i] + (1 - r) * 0.4); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = a * 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
// the drift's walls: wet and green below a ragged line over the water (aHA.x: how high above it), streaked above; they glow a little of themselves
// (aHA.y green, aHA.z cold) so the long dark is never quite black
function rideDamp(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrime = { value: TX.grime };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHA;\nvarying vec3 vHA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHA = aHA;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHA;\nuniform sampler2D uGrime;\nfloat sWet = 0.0;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 gA = texture2D(uGrime, vMapUv * vec2(0.31, 0.55)); vec4 gB = texture2D(uGrime, vMapUv * vec2(0.083, 0.19) + 0.37);
      float tide = 1.0 - smoothstep(0.15, 0.8, vHA.x + (gB.g - 0.5) * 1.2 + (gA.g - 0.5) * 0.3);
      float drip = gA.r * (0.35 + 0.65 * gB.g);
      sWet = clamp(tide + drip * 0.8, 0.0, 1.0);
      diffuseColor.rgb *= 0.55 + 0.6 * smoothstep(0.28, 0.72, gB.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.38, 0.33), gA.b * 0.1 * (1.0 - tide));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.12, 0.07), tide * (0.55 + 0.3 * gA.g));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.62, 0.50), sWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor * 0.38, sWet);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vec3(0.07, 0.15, 0.105) * vHA.y + vec3(0.16, 0.185, 0.21) * vHA.z);');
  };
  mat.customProgramCacheKey = () => 'rideDamp';
  return mat;
}
const RM = {
  conc: rideDamp(new THREE.MeshStandardMaterial({ map: TX.conc.map, normalMap: TX.conc.normalMap, roughnessMap: TX.conc.roughnessMap, roughness: 1, side: THREE.DoubleSide })),
  brick: rideDamp(new THREE.MeshStandardMaterial({ map: TX.wall.map, normalMap: TX.wall.normalMap, roughnessMap: TX.wall.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9), side: THREE.DoubleSide })),
  slime: new THREE.MeshStandardMaterial({ color: 0x1f3a26, roughness: 0.16, metalness: 0, emissive: 0x07200f, side: THREE.DoubleSide }),
  pane: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.25, 1.1), side: THREE.DoubleSide }),
};

/* ---- the water: a ribbon along the path. It heaves in the vertex shader (standing waves that stay where they are while you are carried over
   them, and swells that travel with you); the same waves are worked out in rwave() to float the camera on ---- */
const RWAVE = `
  float rwave(vec3 fl, float t) {
    float q = fl.y - t * ${R_V0.toFixed(1)};
    return 0.50 * sin(fl.z * 1.15 + fl.x * 1.3 + 0.6 * sin(t * 1.7)) + 0.28 * sin(fl.z * 2.3 - fl.x * 2.1 + 1.3 + 0.5 * sin(t * 2.3 + 1.0))
      + 0.30 * sin(q * 0.9 + fl.x * 0.8) + 0.18 * sin(q * 2.1 - fl.x * 1.7 + 2.0);
  }`;
const rwave = (u, L, s, t) => { const q = L - t * R_V0; return 0.50 * Math.sin(s * 1.15 + u * 1.3 + 0.6 * Math.sin(t * 1.7)) + 0.28 * Math.sin(s * 2.3 - u * 2.1 + 1.3 + 0.5 * Math.sin(t * 2.3 + 1.0)) + 0.30 * Math.sin(q * 0.9 + u * 0.8) + 0.18 * Math.sin(q * 2.1 - u * 1.7 + 2.0); };
const rAmp = (turb) => 0.035 + 0.15 * Math.min(turb, 1.6);
const GLN = `
  float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const rideFogU = { uFogColor: { value: new THREE.Color(FOG) }, uFogDensity: { value: 0.026 } };
const rideWaterMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uLampPos: { value: lampPos }, uLampCol: { value: lampCol }, uLampRange: { value: lampRange }, uAmb: { value: new V3(0.2, 0.3, 0.24) }, ...rideFogU },
  defines: { NL: lampPos.length }, side: THREE.DoubleSide,
  vertexShader: `
    attribute vec3 aFlow; attribute vec4 aP;
    uniform float uTime;
    varying vec3 vFlow; varying vec4 vP; varying vec3 vWp; varying float vDepth; varying float vWv;
    ${RWAVE}
    void main() {
      vFlow = aFlow; vP = aP;
      float edge = clamp(abs(aFlow.x) / aP.y, 0.0, 1.0), wv = rwave(aFlow, uTime); vWv = wv;
      vec3 p = position; p.y += wv * (0.035 + 0.15 * min(aP.x, 1.6)) * (1.0 - 0.55 * edge * edge);
      vec4 wp = modelMatrix * vec4(p, 1.0); vWp = wp.xyz;
      vec4 mv = viewMatrix * wp; vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uTime; uniform vec3 uLampPos[NL]; uniform vec3 uLampCol[NL]; uniform float uLampRange[NL]; uniform vec3 uAmb;
    uniform vec3 uFogColor; uniform float uFogDensity;
    varying vec3 vFlow; varying vec4 vP; varying vec3 vWp; varying float vDepth; varying float vWv;
    ${GLN}
    const float V0 = ${R_V0.toFixed(1)};
    float hgt(vec2 q, vec2 q2, float sz, float turb, float t) {
      float h = noise(q * vec2(1.5, 0.6)) * 0.5 + noise(q * vec2(3.4, 1.5) + 7.0) * 0.3 + noise(q2 * vec2(7.5, 3.6) + 3.0) * 0.14;
      h += turb * (noise(vec2(q.x * 2.4, sz * 1.6) + vec2(t * 0.8, -t * 1.9)) * 0.6 + noise(q2 * 5.5 - vec2(t, 0.0)) * 0.3);
      h += noise(q * vec2(13.0, 6.5) + vec2(t * 1.7, 0.0)) * 0.05;
      return h;
    }
    float fbm3(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 11.3) * 0.3 + noise(p * 4.1 + 5.7) * 0.2; }
    void main() {
      float t = uTime, edge = clamp(abs(vFlow.x) / vP.y, 0.0, 1.0);
      float turb = vP.x + 0.4 * edge * edge * edge, far = smoothstep(5.0, 28.0, vDepth);
      // the surface runs a little faster than you are carried, and the froth a little slower
      vec2 q = vec2(vFlow.x, vFlow.y - t * V0 * 1.16), q2 = vec2(vFlow.x, vFlow.y - t * V0 * 0.82); const float E = 0.06;
      float h = hgt(q, q2, vFlow.z, turb, t), hx = hgt(q + vec2(E, 0.0), q2 + vec2(E, 0.0), vFlow.z, turb, t), hz = hgt(q + vec2(0.0, E), q2 + vec2(0.0, E), vFlow.z + E, turb, t);
      float k = (0.16 + 0.2 * min(turb, 1.5)) * (1.0 - 0.6 * far);
      vec3 n = normalize(vec3(-(hx - h) / E * k, 1.0, -(hz - h) / E * k));
      vec3 V = normalize(cameraPosition - vWp);
      // froth: rafts drawn out along the flow, broken into clumps and bubbles; more of it the rougher the water
      float cover = 0.27 + 0.52 * min(turb, 1.5), near = 1.0 - smoothstep(1.2, 5.0, vDepth);
      float f1 = fbm3(q2 * vec2(1.9, 0.55)), f2 = fbm3(q * vec2(6.5, 2.6) + 3.0), f3 = noise(q2 * vec2(26.0, 12.0) + f2 * 2.0);
      float fm = f1 * 0.6 + f2 * 0.4 + (h - 0.5) * 0.22 + vWv * 0.05;
      float foam = smoothstep(0.80 - 0.36 * cover, 0.93 - 0.30 * cover, fm);
      foam *= mix(0.22 + 0.78 * smoothstep(0.3, 0.62, f3 + foam * 0.3), 0.72, far);
      foam *= 1.0 - near * 0.5 * smoothstep(0.45, 0.7, noise(q2 * vec2(60.0, 30.0) + f3 * 3.0));
      float line = smoothstep(0.62, 0.8, noise(vec2(q.x * 8.0, q2.y * 0.3)) * 0.7 + f2 * 0.3) * (0.3 + 0.35 * min(turb, 1.0)) * (0.5 + 0.5 * f3);
      foam = clamp(foam + line * (1.0 - foam) + smoothstep(1.0, 1.9, turb) * 0.35, 0.0, 1.0);
      vec3 alb = mix(vec3(0.016, 0.040, 0.028), vec3(0.090, 0.175, 0.108), smoothstep(0.2, 0.95, h + vWv * 0.14 + turb * 0.2)) * (0.7 + 0.6 * f2);
      alb = mix(alb, vec3(0.47, 0.62, 0.52), foam);
      float ndv = max(dot(n, V), 0.0), fres = 0.03 + 0.55 * pow(1.0 - ndv, 4.0);
      vec3 col = alb * uAmb * vP.w * (1.0 + 0.25 * foam), lit = vec3(0.0);
      for (int i = 0; i < NL; i++) {
        vec3 Lv = uLampPos[i] - vWp; float d = length(Lv); vec3 L = Lv / d;
        float fall = clamp(1.0 - pow(d / uLampRange[i], 4.0), 0.0, 1.0); float att = fall * fall / (d * d + 1.0);
        vec3 Hh = normalize(L + V); float nh = max(dot(n, Hh), 0.0);
        float spec = pow(nh, 140.0) * 5.0 + pow(nh, 30.0) * 0.35;
        lit += uLampCol[i] * att;
        col += uLampCol[i] * att * (alb * (max(dot(n, L), 0.0) * 0.6 + 0.4) * 0.21 + spec * fres * (1.0 - foam * 0.85));
      }
      // near the outfall: the grey sky of the abyss on it
      col += vP.z * (alb * vec3(0.30, 0.36, 0.40) + fres * vec3(0.30, 0.35, 0.40) * smoothstep(0.35, 0.7, h) * (1.0 - foam * 0.7));
      if (cameraPosition.y < vWp.y) {
        float w = noise(q * 2.0 + t) * 0.6 + noise(q2 * 5.0 - t) * 0.4;
        col = mix(vec3(0.02, 0.10, 0.07), vec3(0.34, 0.66, 0.46), w) * (0.25 + 0.6 * uAmb.g * vP.w + lit.g * 1.5 + vP.z);
      }
      float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
      gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// water falling in a sheet: outfalls, the chute's foot, the great fall (aG: how wide, how fast, how soon it breaks up, how thick)
const GUSH_VS = `
  attribute vec4 aG; varying vec4 vG; varying vec2 vUv; varying vec3 vWp; varying float vDepth;
  void main() { vG = aG; vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vec4 mv = viewMatrix * wp; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
const gushFS = (abyss) => `
  uniform float uTime; varying vec4 vG; varying vec2 vUv; varying vec3 vWp; varying float vDepth;
  ${abyss ? HAZE : 'uniform vec3 uLampPos[NL]; uniform vec3 uLampCol[NL]; uniform float uLampRange[NL]; uniform vec3 uAmb; uniform vec3 uFogColor; uniform float uFogDensity;'}
  ${GLN}
  void main() {
    vec2 p = vec2(vUv.x * vG.x, vUv.y); float t = uTime * vG.y;
    float n = noise(vec2(p.x * 2.2, p.y * 0.55 - t * 0.55)) * 0.6 + noise(vec2(p.x * 6.0, p.y * 1.4 - t * 1.4)) * 0.4;
    float e = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
    float a = e * (0.5 + 0.7 * n) * vG.w; a *= mix(1.0, smoothstep(0.3, 0.62, n), clamp(vUv.y * vG.z, 0.0, 1.0));
    vec3 alb = mix(vec3(0.22, 0.46, 0.33), vec3(0.80, 0.95, 0.86), smoothstep(0.35, 0.8, n));
    ${abyss ? `
    vec3 V = cameraPosition - vWp; float d = length(V); V /= d; a *= 1.0 - smoothstep(60.0, 122.0, vUv.y);
    vec3 col = alb * vec3(0.50, 0.56, 0.60); float T = hazeT(cameraPosition, -V, d);
    col = mix(hazeCol(-V) * (0.3 + 0.7 * (1.0 - T)), col, T);` : `
    vec3 col = alb * uAmb * 1.25;
    for (int i = 0; i < NL; i++) { vec3 Lv = uLampPos[i] - vWp; float d = length(Lv); float fall = clamp(1.0 - pow(d / uLampRange[i], 4.0), 0.0, 1.0); col += uLampCol[i] * fall * fall / (d * d + 1.0) * alb * 0.3; }
    float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth); col = mix(col, uFogColor, fog);`}
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const gushMat = new THREE.ShaderMaterial({ uniforms: { uTime: rideWaterMat.uniforms.uTime, uLampPos: { value: lampPos }, uLampCol: { value: lampCol }, uLampRange: { value: lampRange }, uAmb: rideWaterMat.uniforms.uAmb, ...rideFogU },
  defines: { NL: lampPos.length }, vertexShader: GUSH_VS, fragmentShader: gushFS(false), transparent: true, depthWrite: false, side: THREE.DoubleSide });
// spray: points thrown from where the water breaks, falling back (all worked out in the shader from where and how each starts)
const sprayU = { uTime: rideWaterMat.uniforms.uTime, uPx: { value: 500 }, uLit: { value: new V3(0.3, 0.42, 0.34) }, ...rideFogU };
const sprayMat = (gain, foggy, lit) => new THREE.ShaderMaterial({
  uniforms: { ...sprayU, uLit: lit ? { value: lit } : sprayU.uLit, uGain: { value: gain }, uFogK: { value: foggy ? 1 : 0 } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec3 aV; attribute vec4 aS; uniform float uTime, uPx; varying float vA; varying float vDepth;
    void main() { float k = fract(uTime / aS.y + aS.x), tt = k * aS.y; vec3 p = position + aV * tt + vec3(0.0, -4.9 * aS.w * tt * tt, 0.0);
      vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); vDepth = -mv.z; vA = (1.0 - k) * smoothstep(0.0, 0.1, k) * smoothstep(0.12, 0.5, vDepth);
      gl_PointSize = clamp(aS.z * uPx / max(0.15, vDepth), 1.0, 60.0); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 uLit; uniform float uGain, uFogK; uniform vec3 uFogColor; uniform float uFogDensity; varying float vA; varying float vDepth;
    void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.15, 1.0, r)) * vA * uGain;
      float fog = (1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth)) * uFogK; gl_FragColor = vec4(mix(uLit, uFogColor, fog), a * (1.0 - fog * 0.7)); }`,
});
// one burst: n points from p (spread sp), thrown at v (spread sv)
function sprayGeo(list) {
  const pos = [], vel = [], prm = [], rnd = rng(4711);
  for (const e of list) for (let i = 0; i < e.n; i++) {
    pos.push(e.p.x + (rnd() - 0.5) * e.sp[0], e.p.y + (rnd() - 0.5) * e.sp[1], e.p.z + (rnd() - 0.5) * e.sp[2]);
    vel.push(e.v.x + (rnd() - 0.5) * e.sv, e.v.y + (rnd() - 0.3) * e.sv, e.v.z + (rnd() - 0.5) * e.sv);
    prm.push(rnd(), e.life * (0.6 + rnd() * 0.8), e.size * (0.5 + rnd()), e.g === undefined ? 1 : e.g);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(vel, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(prm, 4));
  return g;
}
const R_SPRAY = [], R_MIST = [], RVIS = [];
function mist(p, size, op, col = 0xa8d8c0, seed = 0) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.puff, color: col, transparent: true, opacity: op, depthWrite: false, fog: true, rotation: seed * 2.4 }));
  sp.position.copy(p); sp.scale.setScalar(size); scene.add(sp); R_MIST.push({ sp, p: p.clone(), size, op, ph: seed * 1.7 }); RVIS.push({ o: sp, c: p.clone() }); return sp;
}
function rGlow(p, col, size, op) { const g = glow(p, col, size, op, true); RVIS.push({ o: g, c: p.clone() }); return g; }

/* ---- building along the path ---- */
const RCH = [];   // the pieces, shown only when you are near
function rAdd(geo, mat, order = 0) { const me = new THREE.Mesh(geo, mat); geo.computeBoundingSphere(); me.renderOrder = order; scene.add(me); RCH.push({ o: me, c: geo.boundingSphere.center.clone(), r: geo.boundingSphere.radius }); return me; }
// a wall swept along frames; prof: [u, height] points; su, sv: what one tile of its texture covers
function rSweep(fr, prof, su, sv, amb = rAmb) {
  const pos = [], uv = [], ha = [], idx = [], m = prof.length;
  for (const f of fr) { const g = amb(f.s); let arc = 0;
    prof.forEach((p, j) => { if (j) arc += Math.hypot(p[0] - prof[j - 1][0], p[1] - prof[j - 1][1]); pos.push(f.o.x + f.n.x * p[0], f.o.y + p[1], f.o.z + f.n.z * p[0]); uv.push(f.s / su, arc / sv); ha.push(p[1], g[0], g[1]); }); }
  for (let i = 0; i < fr.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aHA', new THREE.Float32BufferAttribute(ha, 3)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
// a flat piece: an outline (and a hole) in its own two axes, put in place by at(a, b) -> [x, y, z, height above the water]
function rPlate(outer, hole, at, su, sv, amb) {
  const sh = new THREE.Shape(outer.map((p) => new THREE.Vector2(p[0], p[1]))); if (hole) sh.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv, ha = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), w = at(a, b); uv.setXY(i, a / su, b / sv); p.setXYZ(i, w[0], w[1], w[2]); ha[i * 3] = w[3]; ha[i * 3 + 1] = amb[0]; ha[i * 3 + 2] = amb[1]; }
  g.setAttribute('aHA', new THREE.BufferAttribute(ha, 3)); g.computeVertexNormals(); return g;
}
// a block, in a frame's own axes (u across, y up, w along)
function rBox(f, y0, u, y, w, su, sy, sw, amb) {
  const g = new THREE.BoxGeometry(su, sy, sw); g.translate(u, y, -w); g.applyMatrix4(new THREE.Matrix4().makeBasis(f.n, _up, f.d.clone().negate()).setPosition(f.o.x, y0, f.o.z));
  const p = g.attributes.position, ha = new Float32Array(p.count * 3), uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { ha[i * 3] = p.getY(i) - y0; ha[i * 3 + 1] = amb[0]; ha[i * 3 + 2] = amb[1]; uv.setXY(i, uv.getX(i) * Math.max(su, sw) / 2.4, uv.getY(i) * sy / 3); }
  g.setAttribute('aHA', new THREE.BufferAttribute(ha, 3)); return g;
}
const pipeProf = (R, cy, N = 28) => { const p = []; for (let j = 0; j <= N; j++) { const a = -Math.PI / 2 + j / N * Math.PI * 2; p.push([R * Math.cos(a), cy + R * Math.sin(a)]); } return p; };
const barrelProf = (hw, spr, bot, N = 14) => { const p = [[0, bot], [hw, bot], [hw, (bot + spr) / 2], [hw, spr]]; for (let j = 1; j < N; j++) { const a = j / N * Math.PI; p.push([hw * Math.cos(a), spr + hw * Math.sin(a)]); } p.push([-hw, spr], [-hw, (bot + spr) / 2], [-hw, bot], [0, bot]); return p; };
const archProf = (c, hw, spr, bot, N = 10) => { const p = [[c - hw, bot], [c + hw, bot], [c + hw, spr]]; for (let j = 1; j < N; j++) { const a = j / N * Math.PI; p.push([c + hw * Math.cos(a), spr + hw * Math.sin(a)]); } p.push([c - hw, spr]); return p; };
const PA = pipeProf(2.3, 0.25), PB = barrelProf(2.6, 0.9, -2.1), PD = pipeProf(1.75, 0.25, 24), PE = pipeProf(OUT.R, OUT.cy);
const CU = 2.4, CV = 3.0;   // one tile of the concrete
function rTunnel(s0, s1, prof, mat, su, sv) { for (let a = s0; a < s1; a += 36) rAdd(rSweep(rfr(a, Math.min(s1, a + 36)), prof, su, sv), mat); }
// the water over frames: hw(f) half its width, y(f) its level
function rWater(fr, hw, y, NU, o = {}) {
  const pos = [], fl = [], pr = [], idx = [], m = NU + 1;
  fr.forEach((f, i) => {
    const w = hw(f), yy = y(f);
    for (let j = 0; j <= NU; j++) { const u = lerp(-w, w, j / NU); pos.push(f.o.x + f.n.x * u, yy, f.o.z + f.n.z * u); fl.push(u, f.L, f.s); pr.push(o.turb === undefined ? rTurb(f.s, u) : o.turb, w, o.cold === undefined ? rCold(f.s) : o.cold, o.amb === undefined ? rAmb(f.s)[0] : o.amb); }
    if (i) for (let j = 0; j < NU; j++) { const a = (i - 1) * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(pr, 4)); g.setIndex(idx);
  return rAdd(g, rideWaterMat);
}
function rRiver(s0, s1, hw, NU = 8, y = (f) => f.o.y) { for (let a = s0; a < s1; a += 40) rWater(rfr(a, Math.min(s1, a + 40)), hw, y, NU); }
// a sheet of falling water from p0, thrown along dir at v0, dropping `drop`; hw0 -> hw1: half its width
const gushList = [];
function gush(p0, dir, v0, drop, hw0, hw1, G, list = gushList, N = 10, side) {
  const tf = Math.sqrt(2 * drop / 9.8), ax = new V3(-dir.z, 0, dir.x), pos = [], uv = [], ag = [], idx = []; let d = 0, px = 0, py = 0;
  for (let i = 0; i <= N; i++) {
    const t = tf * i / N, x = v0 * t, y = -4.9 * t * t, w = lerp(hw0, hw1, i / N); if (i) d += Math.hypot(x - px, y - py); px = x; py = y;
    // side: a sheet seen from beside the fall, standing in its plane that far off its middle
    const vy = 9.8 * t, vl = Math.hypot(v0, vy), nx = side === undefined ? 0 : vy / vl, ny = side === undefined ? 0 : v0 / vl, off = side || 0, wa = side === undefined ? w : 0;
    for (const sg of [-1, 1]) { pos.push(p0.x + dir.x * (x + nx * w * sg) + ax.x * (wa * sg + off), p0.y + y + ny * w * sg, p0.z + dir.z * (x + nx * w * sg) + ax.z * (wa * sg + off)); uv.push(sg < 0 ? 0 : 1, d); ag.push(G[0], G[1], G[2], G[3]); }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aG', new THREE.Float32BufferAttribute(ag, 4)); g.setIndex(idx);
  list.push(g); return new V3(p0.x + dir.x * v0 * tf, p0.y - drop, p0.z + dir.z * v0 * tf);
}
// a point in a frame's own axes
const rPt = (f, u, y, w = 0) => new V3(f.o.x + f.n.x * u + f.d.x * w, f.o.y + y, f.o.z + f.n.z * u + f.d.z * w);
// a room on the path, s0 to s1: brick walls, a concrete lid. inP, outP: the holes the path comes and goes by. sides: arches in its walls
function rChamber(C) {
  const f0 = rFrame(C.s0), L = C.s1 - C.s0, y0 = C.y0 === undefined ? f0.o.y : C.y0, { hw, top, bot } = C, amb = rAmb((C.s0 + C.s1) / 2), walls = [], lid = [];
  const at = (u, y, w) => [f0.o.x + f0.n.x * u + f0.d.x * w, y0 + y, f0.o.z + f0.n.z * u + f0.d.z * w, y];
  const box = [[-hw, bot], [hw, bot], [hw, top], [-hw, top]], su = C.wall === RM.brick ? TU : CU, sv = C.wall === RM.brick ? TV : CV;
  walls.push(rPlate(box, C.inP, (a, b) => at(a, b, 0), su, sv, amb), rPlate(box, C.outP, (a, b) => at(a, b, L), su, sv, amb));
  for (const sg of [-1, 1]) {
    const sd = (C.sides || []).filter((q) => q.sg === sg), q = sd[0];
    walls.push(rPlate([[0, bot], [L, bot], [L, top], [0, top]], q ? archProf(q.w, q.hw, q.spr, q.bot) : null, (a, b) => at(sg * hw, b, a), su, sv, amb));
    if (q) {
      // the passage behind the arch: a few metres of barrel, then black
      const fr = []; for (let k = 0; k <= q.depth; k += 1) { const p = at(sg * (hw + k), 0, q.w); fr.push({ o: new V3(p[0], y0, p[2]), n: f0.d.clone().multiplyScalar(sg), d: f0.n.clone().multiplyScalar(-sg), s: k, L: -k * 1.2 }); }
      const pr = archProf(0, q.hw, q.spr, q.bot); pr.push(pr[0]);
      walls.push(rSweep(fr, pr, su, sv, () => [amb[0] * 0.6, 0]));
      const e = fr[fr.length - 1]; rAdd(rPlate(archProf(0, q.hw + 0.1, q.spr, q.bot - 0.1), null, (a, b) => [e.o.x + e.n.x * a, y0 + b, e.o.z + e.n.z * a, b], 1, 1, [0, 0]), M.black);
      // a ring of bricks on end round the arch, standing a little proud of the wall
      { const K = 16, pos = [], uvs = [], ha = [], idx = [], pts = [[q.w - q.hw, q.bot, -1, 0]];
        for (let i = 0; i <= K; i++) { const th = Math.PI * (1 - i / K); pts.push([q.w + q.hw * Math.cos(th), q.spr + q.hw * Math.sin(th), Math.cos(th), Math.sin(th)]); }
        pts.push([q.w + q.hw, q.bot, 1, 0]); let arc = 0;
        pts.forEach((pt, i) => { if (i) arc += Math.hypot(pt[0] - pts[i - 1][0], pt[1] - pts[i - 1][1]);
          for (const r of [0, 0.3]) { const w = at(sg * (hw - 0.05), pt[1] + pt[3] * r, pt[0] + pt[2] * r); pos.push(w[0], w[1], w[2]); uvs.push(0.03 + r / TU * 2, arc / TV * 2); ha.push(w[3], amb[0], amb[1]); }
          if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
        const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setAttribute('aHA', new THREE.Float32BufferAttribute(ha, 3)); rg.setIndex(idx); rg.computeVertexNormals(); walls.push(rg); }
      { const lp = at(sg * (hw + Math.min(3, q.depth * 0.5)), q.spr + q.hw * 0.4, q.w); site(new V3(lp[0], lp[1], lp[2]), GREEN, 5, 7); }
      q.fr = fr; q.y0 = y0; q.mouth = new V3(at(sg * hw, 0, q.w)[0], y0, at(sg * hw, 0, q.w)[2]); q.dir = f0.n.clone().multiplyScalar(-sg);
    }
  }
  lid.push(rPlate([[-hw, 0], [hw, 0], [hw, L], [-hw, L]], null, (a, b) => at(a, top, b), CU, CV, amb), rPlate([[-hw, 0], [hw, 0], [hw, L], [-hw, L]], null, (a, b) => at(a, bot, b), CU, CV, amb));
  for (const k of C.beams || []) lid.push(rBox(f0, y0, 0, top - 0.2, k, hw * 2, 0.4, 0.5, amb));
  for (const b of C.boxes || []) lid.push(rBox(f0, y0, b[0], b[1], b[2], b[3], b[4], b[5], amb));
  rAdd(mergeGeometries(walls, false), C.wall); rAdd(mergeGeometries(lid, false), RM.conc);
  return { f0, y0, at };
}
// a lamp in a cage on the wall, lighting the water
function rLamp(s, u, y, col, I, range, y0) {
  const f = rFrame(s), p = rPt(f, u, y); if (y0 !== undefined) p.y = y0 + y; const inw = new V3(-f.n.x * Math.sign(u || 1), -0.5, -f.n.z * Math.sign(u || 1)).normalize();
  block(M.dark, p.x, p.y, p.z, 0.3, 0.14, 0.3, -f.th); const b = p.clone().addScaledVector(inw, 0.12); block(bulbMat(col), b.x, b.y, b.z, 0.2, 0.09, 0.2, -f.th);
  const lp = p.clone().addScaledVector(inw, 0.55); rGlow(p.clone().addScaledVector(inw, 0.2), col, 1.3, 0.85); rGlow(lp, col, 5.5, 0.16);
  return site(lp, col, I, range);
}
// a pipe through the wall, pouring into the stream
function rSpout(s, sg, R, cy, r = 0.3, v0 = 1.6) {
  const f = rFrame(s), y = cy + R * 0.42, u = sg * Math.sqrt(R * R - (y - cy) * (y - cy)), a = rPt(f, u + sg * 0.3, y), b = rPt(f, u - sg * 0.45, y), dir = new V3(-f.n.x * sg, 0, -f.n.z * sg);
  tube(M.rust, a, b, r, 12); tube(M.black, b.clone().addScaledVector(dir, 0.001), b.clone().addScaledVector(dir, 0.004), r - 0.03, 12);
  { const g = new THREE.TorusGeometry(r + 0.04, 0.035, 6, 14); g.rotateY(Math.atan2(dir.x, dir.z)); g.translate(b.x, b.y, b.z); part(M.rust, g); }
  const hit = gush(new V3(b.x, b.y - r * 0.35, b.z), dir, v0, y - r * 0.35 + 0.05, r * 0.7, r * 1.5, [r * 2.2, 2.2, 0.5, 0.95]);
  R_BUMPS.push([s, u - sg * (0.45 + v0 * Math.sqrt(2 * y / 9.8)), 0.9, 1.3]);
  R_SPRAY.push({ p: hit, sp: [0.5, 0.1, 0.5], v: new V3(dir.x * 0.6, 1.5, dir.z * 0.6), sv: 1.6, n: 26, life: 0.7, size: 0.05 });
  mist(hit.clone().add(new V3(0, 0.35, 0)), 1.8, 0.16, 0xa8d8c0, s);
}

/* ---- the two passages in from the tunnel ---- */
const SLIDES = [], SUMP_Y = -2.9;
function slidePassage(name, zc) {
  const fr = mkPath(-2.3, zc, -Math.PI / 2, [[1, 0], [3.5, 0], [5, 0.9], [5, 0]]), LIP = 10.5, END = fr.L, hw = 0.6, sp = 1.05;
  const fy = (s) => (s < 2 ? 0 : s < LIP ? -1.5 * Math.pow((s - 2) / (LIP - 2), 1.5) : -1.5 - (s - LIP) * 0.66);
  const spr = (s) => Math.max(fy(s) + sp, fy(LIP) + sp - Math.max(0, s - LIP) * 0.12);
  const wallP = (f) => { const y = fy(f.s), q = spr(f.s), p = [[-hw, y], [-hw, q]]; for (let i = 1; i < 10; i++) { const th = Math.PI * (1 - i / 10); p.push([hw * Math.cos(th), q + hw * Math.sin(th)]); } p.push([hw, q], [hw, y]); return p; };
  const g = fr.slice(2), i7 = g.findIndex((f) => f.s >= 7.5);
  add(sweep(g, wallP), M.brick);
  add(sweep(g.slice(0, i7 + 1), (f) => [[hw, fy(f.s)], [-hw, fy(f.s)]], { su: 0.9, sv: 1.2 }), M.pave);
  add(sweep(g.slice(i7), (f) => [[hw, fy(f.s)], [-hw, fy(f.s)]]), RM.slime, false, false);
  const e = fr[fr.length - 1]; capWall(e, hw, spr(END), fy(END));
  // the door in the tunnel's wall, and a ring of bricks on end round it
  { const sh = new THREE.Shape(); sh.moveTo(-zc - 1, 0); sh.lineTo(-zc + 1, 0); sh.lineTo(-zc + 1, SPR); sh.lineTo(-zc - 1, SPR);
    sh.holes.push(new THREE.Path(archProf(-zc, hw, sp, 0, 12).map((p) => new THREE.Vector2(p[0], p[1]))));
    const dg = new THREE.ShapeGeometry(sh), p = dg.attributes.position, uv = dg.attributes.uv; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i); uv.setXY(i, a / TU, b / TV); p.setXYZ(i, -W, b, -a); }
    dg.computeVertexNormals(); add(dg, M.brick);
    const K = 20, r0 = hw - 0.01, r1 = hw + 0.24, pos = [], uvs = [], idx = [];
    for (let i = 0; i <= K; i++) { const th = Math.PI * i / K, c = Math.cos(th), s = Math.sin(th); pos.push(-W + 0.035, sp + r0 * s, zc + r0 * c, -W + 0.035, sp + r1 * s, zc + r1 * c); uvs.push(0.02, th * hw / TV * 2, 0.02 + (r1 - r0) / TU * 2, th * hw / TV * 2); }
    for (let i = 0; i < K; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx); rg.computeVertexNormals(); add(rg, M.brick);
    for (const dz of [-hw - 0.115, hw + 0.115]) block(M.stone, -W + 0.02, sp / 2, zc + dz, 0.05, sp, 0.23); }
  // the sump at its foot
  const wf = fr.filter((f) => f.s >= END - 3).map((f) => ({ o: new V3(f.o.x, 0, f.o.z), n: f.n, d: f.d, s: -100, L: f.s * 1.5 }));
  rWater(wf, () => hw, () => SUMP_Y, 2, { turb: 1.15, cold: 0, amb: 1.6 });
  const sf = frameAt(fr, END - 1.2), sp0 = new V3(sf.o.x, SUMP_Y, sf.o.z);
  R_SPRAY.push({ p: sp0.clone().add(new V3(0, 0.05, 0)), sp: [0.8, 0.1, 1.6], v: new V3(0, 1.3, 0), sv: 1.1, n: 30, life: 0.7, size: 0.045 });
  mist(sp0.clone().add(new V3(0, 0.5, 0)), 2.0, 0.22, 0x9fe0c0, zc); mist(frameAt(fr, END - 3.2).o.clone().setY(fy(END - 3.2) + 0.7), 1.7, 0.14, 0x9fe0c0, zc + 1);
  rGlow(sp0.clone().add(new V3(0, 0.6, 0)), GREEN, 3.2, 0.3);
  // green light from below, reaching the door
  const lf = frameAt(fr, 3.0); site(new V3(lf.o.x, 1.05, lf.o.z), GREEN, 15, 9.5); rGlow(new V3(lf.o.x - 1.4, 1.0, lf.o.z), GREEN, 2.6, 0.24);
  rGlow(new V3(-W + 0.12, 0.85, zc), GREEN, 2.3, 0.26); mist(new V3(-W - 0.5, 0.7, zc), 1.5, 0.13, 0x9fe0c0, zc + 2);
  const l2 = frameAt(fr, END - 2.6); site(new V3(l2.o.x, fy(END - 2.6) + 1.7, l2.o.z), GREEN, 7, 8);
  strip(name, fr, 0, LIP + 0.3, -(hw - R0), hw - R0, (x, z, u, s) => fy(s), (s) => spr(s) + hw + 0.05, 1);
  const reg = regions[regions.length - 1]; reg.lip = LIP; reg.slick = 7.2; reg.slide = SLIDES.length;
  SLIDES.push({ name, zc, fr, LIP, END, fy, sump: sp0, reg });
}
slidePassage('slide A', SLIDE_Z[0]); slidePassage('slide B', SLIDE_Z[1]);

/* ---- the first pipe, and the chamber where an arch pours in from the right (s 70 to 84) ---- */
rTunnel(0, 70, PA, RM.conc, CU, CV); rTunnel(84, 170, PA, RM.conc, CU, CV);
rAdd(rPlate(PA, null, (a, b) => { const f = RF[0]; return [f.o.x + f.n.x * a, f.o.y + b, f.o.z + f.n.z * a, b]; }, CU, CV, rAmb(0)), RM.conc);
for (let u = -1.6; u <= 1.61; u += 0.4) { const f = RF[0], a = rPt(f, u, -1.4, 0.12), b = rPt(f, u, 0.25 + Math.sqrt(2.3 * 2.3 - u * u) - 0.9, 0.12); tube(M.bars, a, b, 0.03, 6); }
const X1 = { s0: 70, s1: 84, hw: 4.2, top: 3.4, bot: -2.2, inP: PA, outP: PA, wall: RM.brick, beams: [4.6, 9.4], sides: [{ sg: 1, w: 7.5, hw: 1.35, spr: 1.25, bot: 0.3, depth: 5 }] };
rChamber(X1);
{
  // the torrent out of the arch: a fast shallow run inside, then over the sill in a heap of foam
  const q = X1.sides[0], yw = q.y0 + q.bot + 0.38;
  rWater(q.fr.slice().reverse(), () => q.hw, () => yw, 3, { turb: 1.5, cold: 0 });
  const m = q.mouth.clone().setY(yw);
  const hit = gush(m, q.dir, 3.4, q.bot + 0.42, q.hw * 0.95, q.hw * 1.25, [2.7, 3.0, 0.25, 1.0]);
  gush(m.clone().add(new V3(0, -0.22, 0)), q.dir, 2.3, q.bot + 0.2, q.hw * 0.98, q.hw * 1.15, [2.7, 2.4, 0.35, 0.9]);
  gush(m.clone().add(new V3(0, 0.1, 0)), q.dir, 4.4, q.bot + 0.5, q.hw * 0.6, q.hw * 1.1, [1.8, 3.6, 0.9, 0.55]);
  R_BUMPS.push([77.5, 2.9, 1.7, 2.3], [79.5, 1.2, 0.9, 3.0]);
  R_SPRAY.push({ p: hit.clone().add(new V3(0, 0.1, 0)), sp: [1.6, 0.2, 2.4], v: new V3(q.dir.x * 1.6, 2.2, q.dir.z * 1.6), sv: 2.4, n: 90, life: 0.8, size: 0.07 });
  R_SPRAY.push({ p: m.clone(), sp: [0.3, 0.3, 2.2], v: new V3(q.dir.x * 3.2, 0.9, q.dir.z * 3.2), sv: 1.5, n: 40, life: 0.6, size: 0.06 });
  for (let i = 0; i < 4; i++) mist(hit.clone().add(new V3(q.dir.x * (i * 0.5 - 0.6), 0.5 + (i % 2) * 0.5, q.dir.z * (i * 0.5 - 0.6))).addScaledVector(rFrame(77).d, (i - 1.5) * 0.9), 3.0 + i * 0.4, 0.2, 0xb0e4cc, i);
  rLamp(73.5, -3.9, 2.5, LIME, 22, 15); rLamp(80, 3.9, 2.9, GREEN, 9, 11);
}

/* ---- the brick barrel (s 170 to 270), entered from the pipe by a headwall ---- */
rTunnel(170, 270, PB, RM.brick, TU, TV);
rAdd(rPlate(PB.slice(0, -1), PA.slice(0, -1), (a, b) => { const f = rFrame(170); return [f.o.x + f.n.x * a, f.o.y + b, f.o.z + f.n.z * a, b]; }, TU, TV, rAmb(170)), RM.brick);

/* ---- the chamber where another stream joins from the left (s 270 to 286) ---- */
const X2 = { s0: 270, s1: 286, hw: 4.6, top: 3.6, bot: -2.2, inP: PB.slice(0, -1), outP: PD, wall: RM.brick, beams: [5.3, 10.6], sides: [{ sg: -1, w: 7, hw: 1.9, spr: 0.7, bot: -1.7, depth: 9 }] };
rChamber(X2);
{
  const q = X2.sides[0];
  rWater(q.fr.slice().reverse(), () => q.hw, () => q.y0 + 0.02, 4, { turb: 0.7, cold: 0 });
  R_BUMPS.push([278, -2.6, 1.0, 3.2], [281, -0.5, 0.6, 3.5]);
  R_SPRAY.push({ p: q.mouth.clone().addScaledVector(q.dir, 1.2).add(new V3(0, 0.1, 0)), sp: [2.4, 0.15, 2.4], v: new V3(q.dir.x, 1.7, q.dir.z), sv: 1.8, n: 46, life: 0.7, size: 0.06 });
  mist(q.mouth.clone().addScaledVector(q.dir, 1.6).add(new V3(0, 0.6, 0)), 3.2, 0.16, 0xb0e4cc, 3);
  rLamp(276, 4.3, 2.9, GREEN, 18, 14);
}

/* ---- the dark pipe and the chute (s 286 to 374), and the reservoir it falls into (s 374 to 450) ---- */
rTunnel(286, 374, PD, RM.conc, CU, CV);
const HALL_HW = 13, HALL_TOP = 5.0, HALL_BOT = -2.6, HALL_COLS = [];
{
  const boxes = [], f0 = rFrame(374);
  for (let w = 6; w < 76; w += 8) for (const sg of [-1, 1]) { boxes.push([sg * 5.2, (HALL_TOP + HALL_BOT) / 2, w, 1.1, HALL_TOP - HALL_BOT, 1.1], [sg * 5.2, HALL_TOP - 0.25, w, 1.9, 0.5, 1.9], [sg * 9.1, HALL_TOP - 0.3, w, 6.7, 0.6, 0.7]); HALL_COLS.push([sg * 5.2, w]); if (sg > 0) boxes.push([0, HALL_TOP - 0.3, w, 9.4, 0.6, 0.7]); }
  for (const sg of [-1, 1]) boxes.push([sg * 5.2, HALL_TOP - 0.35, 38, 0.8, 0.7, 76]);
  const C = rChamber({ s0: 374, s1: 450, y0: HALL_Y, hw: HALL_HW, top: HALL_TOP, bot: HALL_BOT, inP: PD.map((p) => [p[0], p[1] + HALL_DROP]), outP: PE, wall: RM.conc, beams: [], boxes });
  // grey-green light through three gratings in the lid
  for (const w of [13, 38, 63]) {
    const p = C.at(0, HALL_TOP - 0.02, w), g = new THREE.PlaneGeometry(2.6, 2.6); g.rotateX(Math.PI / 2); g.rotateY(-f0.th); g.translate(p[0], p[1], p[2]); rAdd(g, RM.pane);
    for (let i = -2; i <= 2; i++) { const a = C.at(i * 0.52, HALL_TOP - 0.06, w - 1.3), b = C.at(i * 0.52, HALL_TOP - 0.06, w + 1.3); tube(M.bars, new V3(a[0], a[1], a[2]), new V3(b[0], b[1], b[2]), 0.035, 5); }
    const c = new V3(p[0], HALL_Y + HALL_TOP - 1.6, p[2]); site(c, HALL, 60, 30);
    const sh = rGlow(new V3(p[0], HALL_Y + 2.3, p[2]), HALL, 1, 0.13); sh.scale.set(4.6, 7.4, 1); rGlow(new V3(p[0], HALL_Y + HALL_TOP - 0.3, p[2]), HALL, 5, 0.5);
  }
  // the chute's water falling in, and three pipes high on the walls
  const m = rPt(f0, 0, 0.02), hit = gush(m, f0.d, 5.2, HALL_DROP, 1.72, 2.5, [3.4, 3.2, 0.3, 1.0]);
  gush(m.clone().add(new V3(0, -0.25, 0)), f0.d, 3.6, HALL_DROP - 0.25, 1.66, 2.2, [3.3, 2.6, 0.4, 0.9]);
  R_BUMPS.push([377.5, 0, 1.7, 4.2], [383, 0, 0.5, 6]);
  R_SPRAY.push({ p: hit.clone().add(new V3(0, 0.15, 0)), sp: [3.6, 0.2, 3.6], v: new V3(f0.d.x * 2.2, 2.6, f0.d.z * 2.2), sv: 2.6, n: 110, life: 0.9, size: 0.075 });
  for (let i = 0; i < 5; i++) mist(hit.clone().add(new V3(0, 0.6 + (i % 2) * 0.7, 0)).addScaledVector(f0.n, (i - 2) * 1.1).addScaledVector(f0.d, (i % 3) * 0.9), 3.6 + i * 0.3, 0.2, 0xb0e4cc, i + 5);
  for (const [w, sg] of [[22, -1], [44, 1], [62, -1]]) {
    const a = C.at(sg * (HALL_HW + 0.3), 2.5, w), b = C.at(sg * (HALL_HW - 0.7), 2.5, w), A = new V3(a[0], a[1], a[2]), B = new V3(b[0], b[1], b[2]), dir = f0.n.clone().multiplyScalar(-sg);
    tube(M.rust, A, B, 0.45, 12); tube(M.black, B.clone().addScaledVector(dir, 0.002), B.clone().addScaledVector(dir, 0.006), 0.41, 12);
    const h2 = gush(B.clone().add(new V3(0, -0.2, 0)), dir, 2.2, 2.3, 0.3, 0.7, [0.9, 2.4, 0.3, 0.95]);
    R_BUMPS.push([374 + w, sg * (HALL_HW - 0.7 - 2.2 * 0.69), 1.1, 2.4]);
    R_SPRAY.push({ p: h2, sp: [1, 0.1, 1], v: new V3(dir.x * 0.5, 1.6, dir.z * 0.5), sv: 1.6, n: 30, life: 0.8, size: 0.06 }); mist(h2.clone().add(new V3(0, 0.5, 0)), 3.0, 0.15, 0xb0e4cc, w);
  }
}

/* ---- the last pipe, to the lip in the abyss's wall ---- */
rTunnel(450, RL, PE, RM.conc, CU, CV);

/* ---- the water ---- */
const hwAt = (R, cy) => Math.sqrt(R * R - cy * cy) + 0.12;
rSpout(31, -1, 2.3, 0.25); rSpout(53, 1, 2.3, 0.25, 0.36, 2.0); rSpout(112, 1, 2.3, 0.25); rSpout(141, -1, 2.3, 0.25, 0.34, 1.9); rSpout(486, -1, OUT.R, OUT.cy, 0.34); rSpout(522, 1, OUT.R, OUT.cy, 0.3);
R_BUMPS.push([150, 0, 0.5, 4], [331, 0, 0.5, 4], [RL - 1, 0, 0.6, 5]);
rRiver(0, 70, () => hwAt(2.3, 0.25)); rRiver(70, 84, () => X1.hw, 10); rRiver(84, 170, () => hwAt(2.3, 0.25)); rRiver(170, 270, () => 2.6); rRiver(270, 286, () => X2.hw, 10);
rRiver(286, 374, () => hwAt(1.75, 0.25), 6); rRiver(374, 450, () => HALL_HW, 18, () => HALL_Y); rRiver(450, RL, () => hwAt(OUT.R, OUT.cy));
rAdd(mergeGeometries(gushList, false), gushMat, 3);
{ const pts = new THREE.Points(sprayGeo(R_SPRAY), sprayMat(0.55, true)); pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts); }
// the spray you throw up yourself: carried with you (see the frame)
const bow = new THREE.Points(sprayGeo([{ p: new V3(0, 0.02, -0.9), sp: [2.6, 0.06, 2.2], v: new V3(0, 1.2, 0.8), sv: 1.5, n: 70, life: 0.55, size: 0.04 }, { p: new V3(0, 0.02, -3.5), sp: [3.4, 0.06, 4], v: new V3(0, 1.0, 0.6), sv: 1.2, n: 60, life: 0.7, size: 0.05 }]), sprayMat(0.5, true));
bow.frustumCulled = false; bow.renderOrder = 4; bow.visible = false; scene.add(bow);

/* ---- cables along the crown, rings, lamps ---- */
{
  const cab = (s0, s1, R, cy, deg, r, sag, ph) => {
    const th = deg * Math.PI / 180, u = (R - r - 0.02) * Math.cos(th), y = cy + (R - r - 0.02) * Math.sin(th), pts = [];
    for (let s = s0; s <= s1 + 1e-6; s += 0.75) { const f = rFrame(s), t = ((s + ph) % 3) / 3; pts.push(rPt(f, u, y - sag * 4 * t * (1 - t))); }
    const g = tubeGeo(pts, r, 5); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); part(M.dark, g);
    for (let s = s0 + 0.01; s <= s1; s += 3) { const f = rFrame(s - ph), p = rPt(f, u, y + r); block(M.dark, p.x, p.y, p.z, 0.12, 0.05, 0.05, -f.th); }
  };
  for (const [a, b, R, cy] of [[0.5, 69.8, 2.3, 0.25], [84.2, 169.8, 2.3, 0.25], [450.2, RL - 0.5, OUT.R, OUT.cy]]) { cab(a, b, R, cy, 104, 0.05, 0.03, 0); cab(a, b, R, cy, 96, 0.032, 0.1, 1.5); cab(a, b, R, cy, 74, 0.04, 0.2, 0.75); }
  cab(170.3, 269.7, 2.6, 0.9, 100, 0.04, 0.14, 0);
  // a collar at every fourth joint of the concrete pipes
  const ring = (s, R, cy) => { const f = rFrame(s), g = new THREE.TorusGeometry(R - 0.03, 0.07, 5, 28); g.rotateY(-f.th); g.translate(f.o.x, f.o.y + cy, f.o.z); const p = g.attributes.position, ha = new Float32Array(p.count * 3), am = rAmb(s); for (let i = 0; i < p.count; i++) { ha[i * 3] = p.getY(i) - f.o.y; ha[i * 3 + 1] = am[0]; ha[i * 3 + 2] = am[1]; } g.setAttribute('aHA', new THREE.BufferAttribute(ha, 3)); return g; };
  const rings = []; for (let s = 4.8; s < 70; s += 9.6) rings.push(ring(s, 2.3, 0.25)); for (let s = 88.8; s < 170; s += 9.6) rings.push(ring(s, 2.3, 0.25)); for (let s = 292.8; s < 372; s += 9.6) rings.push(ring(s, 1.75, 0.25)); for (let s = 456; s < RL - 1; s += 9.6) rings.push(ring(s, OUT.R, OUT.cy));
  rAdd(mergeGeometries(rings, false), RM.conc);
  const onPipe = (s, R, cy, deg, col, I, range) => { const th = deg * Math.PI / 180; return rLamp(s, (R - 0.12) * Math.cos(th), cy + (R - 0.12) * Math.sin(th), col, I, range); };
  for (const [s, c] of [[14, GREEN], [40, LIME], [62, GREEN], [98, GREEN], [126, LIME], [152, GREEN]]) onPipe(s, 2.3, 0.25, 62, c, 17, 16);
  for (const s of [188, 216, 244]) rLamp(s, 2.45, 1.9, s === 216 ? WARM : PALE, 16, 15);
  // one far, failing lamp in the dark pipe; then light again
  onPipe(338, 1.75, 0.25, 70, GREEN, 3.5, 11);
  for (const [s, c, I] of [[468, GREEN, 14], [498, PALE, 14], [528, 0xbcd6e0, 18], [RL - 30, 0xb4cce0, 30]]) onPipe(s, OUT.R, OUT.cy, 64, c, I, 17);
  site(rPt(rFrame(RL - 5), 0, 2.2), 0xa8c4de, 100, 34);   // the abyss's daylight, in the mouth of the pipe
}

/* ================================================================ */
/* the machine abyss                                                 */
/* ================================================================ */
// Built in its own space: the origin is the sill of the last passage's mouth, -Z goes out into the void, Y is up.
// It has its own material (one light from above, sky light, pools of brightness under the shafts, haze by distance and depth): the sewer's
// lamps do not reach it. Everything is laid out from fixed seeds: the same place every time.
const AG = new THREE.Group(); AG.position.copy(MOUTH); scene.add(AG);
// the ways down on foot (see further on): what the floors are kept clear for (x0, x1, z0, z1, y), and what is noted as it is built
const NETK = { yg: -39.6 }, NLA = 6;
const KEEP = [[50.2, 55.8, -152, -86, -82], [10.5, 13.5, -89, -86, -82], [10, 54, -87.6, -86, -82], [8, 56, -119.9, -118.1, -82], [8, 10.5, -124.5, -118, -82]];
const FLOORS = [], TDECKS = [], TOWERS = [];
const AX0 = -130, AX1 = 170, AZN = -360, AYB = -420, AYT = 250, ADECK = -150, PITF = -330;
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
// the lamps near you: the six nearest light what is round them (see stepAbFx)
const LAMPGL = `
  uniform vec4 uLampP[${NLA}]; uniform vec3 uLampC[${NLA}];
  vec3 lamps(vec3 wp, vec3 n, vec3 V, float sh, out vec3 sp) {
    vec3 df = vec3(0.0); sp = vec3(0.0);
    for (int i = 0; i < ${NLA}; i++) { vec3 L = uLampP[i].xyz - wp; float d2 = dot(L, L), d = sqrt(d2); L /= d; float q = d / uLampP[i].w, a = clamp(1.0 - q * q, 0.0, 1.0); a = a * a / (1.0 + d2 * 0.09);
      float ndl = max(dot(n, L), 0.0); df += uLampC[i] * a * ndl; sp += uLampC[i] * a * ndl * pow(max(dot(n, normalize(L + V)), 0.0), sh); }
    return df;
  }`;
const abyssU = { uRust: { value: TX.rust.map }, uGrime: { value: TX.grime }, uShaft: { value: SKY.map((s) => new THREE.Vector4(MOUTH.x + s[0], MOUTH.z + s[1], s[2], s[3])) }, uSlant: { value: SLANT }, uTime: { value: 0 }, uLampP: { value: Array.from({ length: NLA }, () => new THREE.Vector4(0, -999, 0, 1)) }, uLampC: { value: Array.from({ length: NLA }, () => new V3()) } };
const ABYSS_VS = `
  varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
  void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vCol = color; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const ABYSS_FS = `
  uniform sampler2D uRust, uGrime; uniform vec4 uShaft[${SKY.length}]; uniform vec2 uSlant;
  varying vec3 vWp; varying vec3 vN; varying vec3 vCol;
  ${HAZE}
  ${LAMPGL}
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
      vec3 lsp; vec3 ld = lamps(vWp, n, V, 20.0, lsp);
      vec3 col = alb * (amb + key + ld) + vec3(0.8, 0.88, 1.0) * sp * 0.5 + lsp * 0.3 * (1.0 - ru * 0.7);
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
  SP.paint(g, col);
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
// the end of a pipe (g: its tube, first: the start or the end): closed with a plate on the tube's own last ring, so you never look into
// it; out in the open (not in a wall, the ceiling or the deck) it also gets a blind flange. Drawn only: nothing to walk on or bump into.
function pipeCap(g, first, P) {
  const p = g.attributes.position, n = P.seg + 1, nr = p.count / n; if (nr < 2) return;
  const i0 = first ? 0 : (nr - 1) * n, i1 = first ? n : (nr - 2) * n, c = new V3(), c1 = new V3(), v = new V3();
  for (let j = 0; j < P.seg; j++) { c.add(v.fromBufferAttribute(p, i0 + j)); c1.add(v.fromBufferAttribute(p, i1 + j)); } c.multiplyScalar(1 / P.seg); c1.multiplyScalar(1 / P.seg);
  const d = c.clone().sub(c1).normalize(), pos = [c.x, c.y, c.z], nor = [d.x, d.y, d.z], idx = [];
  for (let j = 0; j <= P.seg; j++) { v.fromBufferAttribute(p, i0 + j); pos.push(v.x, v.y, v.z); nor.push(d.x, d.y, d.z); }
  const e1 = new V3(pos[3] - c.x, pos[4] - c.y, pos[5] - c.z), e2 = new V3(pos[6] - c.x, pos[7] - c.y, pos[8] - c.z), fl = e1.cross(e2).dot(d) < 0;
  for (let j = 0; j < P.seg; j++) idx.push(0, fl ? j + 2 : j + 1, fl ? j + 1 : j + 2);
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); f.setIndex(idx);
  abAdd(f, P.dark).userData.nc = true;
  if (c.x > AX0 + 1 && c.x < AX1 - 1 && c.z > AZN + 1 && c.z < -1 && c.y < AYT - 1 && c.y > ADECK + 1) {
    aCyl(c.clone().addScaledVector(d, -P.ft * 2), c, P.fr, P.fr, P.seg, P.dark).userData.nc = true;
    aCyl(c, c.clone().addScaledVector(d, P.ft * 0.45), P.r * 0.9, P.r * 0.84, P.seg, P.dark).userData.nc = true;
  }
}
// a pipe through corner points, each corner rounded into an elbow, with flanges at the elbows and along the runs
// o.cut [run, f0, f1]: the stretch of straight run 'run' between its flanges f0 and f1 is left out here and kept in CUTS (see the arms:
// the console can cut it in the middle and turn the halves)
// CUTSEL: which pipes, by the order they are made in (a pipe added before one of these moves its number)
const CUTS = [], APIPES = [], CUTSEL = new Set([44, 45, 46, 47, 48, 49, 50, 51, 52, 56, 57, 58, 59, 60, 61, 63]);
// the longest straight run of a pipe: [run, 0, all its flanges]
function longRun(S, runs) { let bi = 0, bl = 0; runs.forEach((k, j) => { const l = S[k].distanceTo(S[k - 1]); if (l > bl) { bl = l; bi = j; } }); return [bi, 0, 1e9]; }
function aPipe(pts, r, col, o = {}) {
  const seg = o.seg || 12, fil = o.fillet || r * 2.0, P = pts, S = [P[0].clone()], rings = [], dark = [col[0] * 0.72, col[1] * 0.72, col[2] * 0.72], runs = [];
  SP.pipe(dark, r);
  for (let i = 1; i < P.length - 1; i++) {
    const a = new V3().subVectors(P[i], P[i - 1]), b = new V3().subVectors(P[i + 1], P[i]), la = a.length(), lb = b.length(); a.normalize(); b.normalize();
    const phi = Math.acos(clamp(a.dot(b), -1, 1)); if (phi < 0.03) continue;
    const t = Math.min(fil * Math.tan(phi / 2), la * 0.45, lb * 0.45), Fr = t / Math.tan(phi / 2), p0 = P[i].clone().addScaledVector(a, -t), ax = new V3().crossVectors(a, b).normalize();
    const cen = p0.clone().add(new V3().crossVectors(ax, a).multiplyScalar(Fr)), v = new V3().subVectors(p0, cen), N = Math.max(2, Math.ceil(phi / 0.27));
    const one = 2 * Fr * Math.sin(phi / 2) < r * 2.6;   // (a short bend: its two flanges would touch, so it gets one, in its middle)
    if (one) rings.push([v.clone().applyAxisAngle(ax, phi / 2).add(cen), a.clone().applyAxisAngle(ax, phi / 2)]); else rings.push([p0.clone(), a.clone()]); runs.push(S.length);
    for (let k = 0; k <= N; k++) S.push(v.clone().applyAxisAngle(ax, phi * k / N).add(cen));
    if (!one) rings.push([S[S.length - 1].clone(), b.clone()]);
  }
  S.push(P[P.length - 1].clone()); runs.push(S.length - 1);
  const every = o.every || r * 6, fr = r * (o.fr || 1.17), ft = r * 0.13, cut = o.cut || (CUTSEL.has(APIPES.length) ? longRun(S, runs) : null), ci = cut ? runs[cut[0]] : -1; let C = null;
  if (ci > 0) { const A = S[ci - 1], d = new V3().subVectors(S[ci], A), len = d.length(), n = len < every * 1.2 ? 0 : Math.floor(len / every), f0 = clamp(cut[1], 0, n), f1 = clamp(cut[2], f0 + 1, n + 1); d.normalize();
    C = { a: A.clone().addScaledVector(d, len * f0 / (n + 1)), b: A.clone().addScaledVector(d, len * f1 / (n + 1)), r, col, dark, seg, fr, ft, rings: [] };
    const S1 = S.slice(0, ci), S2 = S.slice(ci); if (f0 > 0) S1.push(C.a.clone()); if (f1 < n + 1) S2.unshift(C.b.clone());
    const PE = { r, seg, dark, fr, ft };
    if (S1.length > 1) pipeCap(abAdd(tubeGeo(S1, r, seg), col), true, PE);
    if (S2.length > 1) pipeCap(abAdd(tubeGeo(S2, r, seg), col), false, PE);
    C.capA = S1.length < 2; C.capB = S2.length < 2;
    if (!C.capA) rings.unshift([C.a.clone(), d.clone()]); if (!C.capB) rings.unshift([C.b.clone(), d.clone()]);   // (a flange over each joint with the long run)   // (an end of the whole pipe that is in the long run: closed with it, see the arms)
    if (S1.length > 1) aCyl(C.a.clone().addScaledVector(d, -0.3), C.a, r * 0.97, r * 0.97, seg, dark);
    if (S2.length > 1) aCyl(C.b, C.b.clone().addScaledVector(d, 0.3), r * 0.97, r * 0.97, seg, dark);
    for (let k = 1; k <= n; k++) { const q = A.clone().addScaledVector(d, len * k / (n + 1)); if (k > f0 && k < f1) C.rings.push(q); else if (o.flange !== false) rings.push([q, d]); }
    CUTS.push(C);
  } else { const g = abAdd(tubeGeo(S, r, seg), col), PE = { r, seg, dark, fr, ft }; pipeCap(g, true, PE); pipeCap(g, false, PE); }
  APIPES.push({ S, runs, r, every });
  if (o.flange !== false) {
    for (let i = 1; i < S.length; i++) { if (i === ci) continue; const d = new V3().subVectors(S[i], S[i - 1]), len = d.length(); if (len < every * 1.2) continue; d.normalize(); const n = Math.floor(len / every); for (let k = 1; k <= n; k++) rings.push([S[i - 1].clone().addScaledVector(d, len * k / (n + 1)), d]); }
    const kept = []; for (const R of rings) if (!kept.some((K) => K[0].distanceTo(R[0]) < fr * 1.3)) kept.push(R);
    for (const [p, d] of kept) aCyl(p.clone().addScaledVector(d, -ft), p.clone().addScaledVector(d, ft), fr, fr, seg, dark);
  }
  SP.pipe(null);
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
  if (deck) { const m = new V3().addVectors(a, b).multiplyScalar(0.5); aBox(m.x, m.y + 0.06, m.z, w * 0.8, 0.12, len, PAL.steel, Math.atan2(d.x, d.z)); TDECKS.push([m.x, m.z, w * 0.4, len / 2, Math.atan2(d.x, d.z), m.y + 0.12]); }
}
// a hand rail from a to b
function aRail(a, b, hgt = 1.08) {
  const len = a.distanceTo(b), n = Math.max(1, Math.round(len / 2.2));
  for (let i = 0; i <= n; i++) { const p = new V3().lerpVectors(a, b, i / n); aBeam(p, P3(p.x, p.y + hgt, p.z), 0.05, PAL.iron).userData.rail = true; }
  for (const y of [0.55, hgt]) aBeam(P3(a.x, a.y + y, a.z), P3(b.x, b.y + y, b.z), 0.045, PAL.iron).userData.rail = true;
}
// a rope of cable sagging from a to b
function aCable(a, b, sag, r = 0.12) { const S = []; for (let i = 0; i <= 10; i++) { const t = i / 10, p = new V3().lerpVectors(a, b, t); p.y -= sag * 4 * t * (1 - t); S.push(p); } abAdd(tubeGeo(S, r, 5), PAL.black).userData.nc = true; }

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
  const sv = AB.length, sl = ALIGHTS.length;
  const k = kind === undefined ? Math.floor(rnd() * 7) : kind, col = MPAL[Math.floor(rnd() * MPAL.length)], ry = rnd() < 0.5 ? 0 : Math.PI / 2;
  if (k === 0) mTankV(x, y, z, s * 0.3, s * (0.7 + rnd() * 0.9), col, det);
  else if (k === 1) mTankH(x, y, z, s * 0.24, s * 0.7, ry, col, det);
  else if (k === 2) mDome(x, y, z, s * 0.38, col, det);
  else if (k === 3) mTurbine(x, y, z, s * 0.95, s * 0.22, ry, col, det);
  else if (k === 4) mBlock(x, y, z, s * 0.7, s * (0.35 + rnd() * 0.5), s * 0.6, col, rnd, det);
  else if (k === 5) { mTankV(x - s * 0.22, y, z, s * 0.18, s * (0.6 + rnd() * 0.5), col, det); mTankV(x + s * 0.22, y, z, s * 0.18, s * (0.6 + rnd() * 0.5), col, det); }
  else { mBlock(x, y, z, s * 0.5, s * 0.3, s * 0.5, PAL.iron, rnd, det); mDome(x, y + s * 0.3, z, s * 0.22, col, det); }
  if (rnd() < 0.55) aLight(x + (rnd() - 0.5) * s * 0.5, y + s * (0.35 + rnd() * 0.6), z + (rnd() - 0.5) * s * 0.5, rnd() < 0.7 ? 0 : rnd() < 0.6 ? 1 : 2, 0.8 + rnd() * 0.8);
  // in the way of a stair or an aisle: taken away again (the numbers drawn stay the same, so nothing else moves)
  for (const k of KEEP) if (Math.abs(y - k[4]) < 1 && x + s * 0.5 > k[0] && x - s * 0.5 < k[1] && z + s * 0.5 > k[2] && z - s * 0.5 < k[3]) { AB.splice(sv).forEach((g) => g.dispose()); ALIGHTS.length = sl; break; }
}
// a floor with machines standing on it
// LIFTSEL: which of them, by the order they are made in, ride up and down from the console (see the arms): [metres down, metres up].
// Such a floor is left out of the still mesh and kept in LIFTS, its machines and lights with it.
const DECKN = [], LIFTS = [], LIFTSEL = new Map([[116, [25, 10]], [94, [25, 25]], [80, [25, 12]], [62, [25, 15]], [107, [25, 25]], [83, [4, 25]], [120, [25, 10]], [99, [25, 25]]]);
function aDeck(x0, x1, z0, z1, y, o = {}) {
  const rnd = rng(o.seed || 1), w = x1 - x0, d = z1 - z0, th = o.th || 1.4, cell = o.cell || 12, sv = AB.length, sl = ALIGHTS.length, lift = LIFTSEL.get(DECKN.length); DECKN.push([x0, x1, z0, z1, y]);
  aBox((x0 + x1) / 2, y - th / 2, (z0 + z1) / 2, w, th, d, o.col || PAL.conc); if (!lift) FLOORS.push([x0, x1, z0, z1, y]);
  aBox((x0 + x1) / 2, y - th - 0.9, (z0 + z1) / 2, w * 0.96, 1.8, d * 0.5, PAL.iron);
  const nx = Math.max(1, Math.floor(w / cell)), nz = Math.max(1, Math.floor(d / cell));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const r1 = rnd(), sz = cell * (0.6 + rnd() * 0.35); if (r1 > (o.fill === undefined ? 0.72 : o.fill)) continue;
    machine(x0 + (i + 0.5) * w / nx, y, z0 + (j + 0.5) * d / nz, sz, rnd, !!o.det, o.kind);
  }
  if (o.lights) for (let i = 0; i < o.lights; i++) aLight(x0 + rnd() * w, y + 1.5, rnd() < 0.5 ? z0 : z1, 0, 1);
  if (lift) LIFTS.push({ x0, x1, z0, z1, y, lo: -lift[0], hi: lift[1], geo: AB.splice(sv), lights: ALIGHTS.splice(sl) });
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
    const ov = 4 + rnd() * 7; aBox(x + ox, y + h - 0.6, z + oz, tw + ov * 2, 1.2, td + ov * 2, PAL.conc); FLOORS.push([x + ox - tw / 2 - ov, x + ox + tw / 2 + ov, z + oz - td / 2 - ov, z + oz + td / 2 + ov, y + h]); TOWERS.push({ x: x + ox, z: z + oz, tw, td, ov, y0: y, y1: y + h });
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

/* ---- the close-up kit: pieces with their own UVs and maps (tread plate, grating, chipped paint, concrete), lit like the abyss and by the lamps near you ---- */
function dataTex(d, S, srgb) {
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// heights and roughness (0..1) -> normal in RG, roughness in B
function nrmTex(h, ro, S, k) {
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const xl = (x + S - 1) % S, xr = (x + 1) % S, yu = (y + S - 1) % S, yd = (y + 1) % S, i = y * S + x;
    let nx = (h[y * S + xl] - h[y * S + xr]) * k, ny = (h[yu * S + x] - h[yd * S + x]) * k; const l = Math.hypot(nx, ny, 1);
    d[i * 4] = nx / l * 127 + 128; d[i * 4 + 1] = ny / l * 127 + 128; d[i * 4 + 2] = clamp(ro[i], 0, 1) * 255; d[i * 4 + 3] = 255;
  }
  return dataTex(d, S, false);
}
const DTX = {};
// a concrete floor, four metres to the tile: slabs two metres square, pores, stains, a few hair cracks
{
  const S = 1024, Q = S / 2, rnd = rng(9101), a = fbm(S, 4, 4, 5, rnd), b = fbm(S, 64, 64, 3, rnd), c = fbm(S, 8, 8, 4, rnd), po = fbm(S, 150, 150, 2, rnd), d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), ro = new Float32Array(S * S), cr = new Float32Array(S * S);
  for (let n = 0; n < 5; n++) { let x = rnd() * S, y = rnd() * S, th = rnd() * 6.283; const len = 260 + rnd() * 500; for (let i = 0; i < len; i++) { th += (rnd() - 0.5) * 0.34; x += Math.cos(th); y += Math.sin(th); const xi = ((x | 0) % S + S) % S, yi = ((y | 0) % S + S) % S; cr[yi * S + xi] = 1; } }
  const tint = [0, -0.03, 0.025, -0.012];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, jx = Math.min(x % Q, Q - x % Q), jy = Math.min(y % Q, Q - y % Q), j = Math.min(jx, jy), gr = sstep(4.5, 1.5, j), st = sstep(0.52, 0.74, c[i]), pore = sstep(0.69, 0.78, po[i]);
    let v = 0.33 + 0.2 * a[i] + 0.13 * (b[i] - 0.5) + tint[(x >= Q ? 1 : 0) + (y >= Q ? 2 : 0)]; v *= 1 - 0.34 * st; v *= 1 - 0.5 * gr - 0.22 * pore - 0.3 * cr[i]; v += 0.04 * sstep(16, 6, j) * (1 - gr);
    d[i * 4] = clamp(v * 255 + 8 * st, 0, 255); d[i * 4 + 1] = clamp(v * 252, 0, 255); d[i * 4 + 2] = clamp(v * 243 - 5 * st, 0, 255); d[i * 4 + 3] = 255;
    h[i] = 0.5 + (b[i] - 0.5) * 0.4 + a[i] * 0.15 - gr * 0.8 - pore * 0.22 - cr[i] * 0.35; ro[i] = 0.9 - 0.4 * st + 0.08 * gr;
  }
  DTX.conc = dataTex(d, S, true); DTX.concN = nrmTex(h, ro, S, 2.0);
}
// painted steel, two metres to the tile: plates a metre square with rivets along the seams; A is where the paint still holds, RGB what is under it
{
  const S = 512, rnd = rng(9202), a = fbm(S, 6, 6, 5, rnd), b = fbm(S, 48, 48, 3, rnd), c = fbm(S, 12, 12, 4, rnd), d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), ro = new Float32Array(S * S), rv = new Float32Array(S * S);
  for (let s = 0; s < 2; s++) for (let t = 0; t < 16; t++) for (const o of [-11, 11]) for (let ax = 0; ax < 2; ax++) {
    const cx = ax ? 16 + 32 * t : s * 256 + o, cy = ax ? s * 256 + o : 16 + 32 * t;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const r = Math.hypot(dx, dy); if (r > 4.6) continue; const xi = ((cx + dx) % S + S) % S, yi = ((cy + dy) % S + S) % S; rv[yi * S + xi] = Math.max(rv[yi * S + xi], Math.sqrt(1 - (r / 4.6) * (r / 4.6))); }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, jx = Math.min(x % 256, 256 - x % 256), jy = Math.min(y % 256, 256 - y % 256), j = Math.min(jx, jy), seam = sstep(2.2, 0.8, j), near = sstep(26, 4, j);
    const m = a[i] * 0.62 + c[i] * 0.38 + near * 0.06 + rv[i] * 0.05, chip = Math.max(sstep(0.625, 0.65, m), b[i] > 0.84 ? 0.85 : 0), halo = sstep(0.57, 0.625, m) * 0.28, pa = clamp(1 - chip - halo * (1 - chip) - seam * 0.5, 0, 1);
    const k = 0.62 + 0.75 * b[i], bare = sstep(0.66, 0.74, c[i]) * chip;
    d[i * 4] = clamp(lerp(lerp(74, 112, a[i]), 82, bare) * k, 0, 255); d[i * 4 + 1] = clamp(lerp(lerp(40, 58, a[i]), 84, bare) * k, 0, 255); d[i * 4 + 2] = clamp(lerp(lerp(24, 30, a[i]), 86, bare) * k, 0, 255); d[i * 4 + 3] = pa * 255;
    h[i] = 0.5 + rv[i] * 0.9 - seam * 0.5 - chip * 0.22 + chip * (b[i] - 0.5) * 0.5 + (a[i] - 0.5) * 0.06; ro[i] = lerp(0.46 + 0.14 * b[i], 0.93, chip) - bare * 0.4;
  }
  DTX.paint = dataTex(d, S, true); DTX.paintN = nrmTex(h, ro, S, 2.2);
}
// bar grating, half a metre to the tile: A is the steel, the rest is holes
{
  const S = 256, rnd = rng(9303), a = fbm(S, 5, 5, 4, rnd), b = fbm(S, 40, 40, 2, rnd), d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), ro = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, bx = x % 32, by = y % 64, bar = bx < 6, rod = by < 5, on = bar || rod, ru = sstep(0.56, 0.7, a[i] + (bar && rod ? 0.1 : 0)), k = 0.7 + 0.6 * b[i];
    d[i * 4] = on ? clamp(lerp(52, 84, ru) * k, 0, 255) : 6; d[i * 4 + 1] = on ? clamp(lerp(56, 48, ru) * k, 0, 255) : 7; d[i * 4 + 2] = on ? clamp(lerp(60, 28, ru) * k, 0, 255) : 8; d[i * 4 + 3] = on ? 255 : 0;
    h[i] = bar ? 1 - Math.pow((bx - 2.5) / 3.2, 2) * 0.6 : rod ? 0.7 - Math.pow((by - 2) / 2.8, 2) * 0.5 : 0; ro[i] = lerp(0.42, 0.9, ru);
  }
  DTX.grate = dataTex(d, S, true); DTX.grateN = nrmTex(h, ro, S, 1.6);
}
// tread plate, half a metre to the tile: raised lozenges two ways, worn bright on top
{
  const S = 256, cv = mkCanvas(S), g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = '#fff';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.save(); g.translate(x * 32 + 16, y * 32 + 16); g.rotate((x + y) % 2 ? 0.785 : -0.785); g.beginPath(); g.ellipse(0, 0, 12, 3.4, 0, 0, 6.3); g.fill(); g.restore(); }
  const im = g.getImageData(0, 0, S, S).data, rnd = rng(9404), a = fbm(S, 5, 5, 4, rnd), b = fbm(S, 36, 36, 2, rnd), d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), ro = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const up = im[i * 4] / 255, ru = sstep(0.6, 0.74, a[i]) * (1 - up * 0.7), k = (0.66 + 0.5 * b[i]) * (0.82 + 0.4 * up);
    d[i * 4] = clamp(lerp(60, 86, ru) * k, 0, 255); d[i * 4 + 1] = clamp(lerp(64, 50, ru) * k, 0, 255); d[i * 4 + 2] = clamp(lerp(68, 30, ru) * k, 0, 255); d[i * 4 + 3] = 255;
    h[i] = up + (b[i] - 0.5) * 0.12; ro[i] = lerp(lerp(0.5, 0.27, up), 0.92, ru);
  }
  DTX.plate = dataTex(d, S, true); DTX.plateN = nrmTex(h, ro, S, 2.4);
}
// hazard stripes, a metre to the tile, scuffed down to what is under them
{
  const S = 256, rnd = rng(9505), a = fbm(S, 6, 6, 4, rnd), b = fbm(S, 40, 40, 2, rnd), d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), ro = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, yel = ((x + y) >> 6) % 2 === 0, worn = sstep(0.56, 0.66, a[i] * 0.75 + b[i] * 0.25), k = 0.72 + 0.5 * b[i];
    d[i * 4] = clamp(lerp(yel ? 168 : 20, 70, worn) * k, 0, 255); d[i * 4 + 1] = clamp(lerp(yel ? 122 : 20, 70, worn) * k, 0, 255); d[i * 4 + 2] = clamp(lerp(yel ? 14 : 22, 66, worn) * k, 0, 255); d[i * 4 + 3] = 255;
    h[i] = 0.5 - worn * 0.3 + (b[i] - 0.5) * 0.2; ro[i] = lerp(0.5, 0.85, worn);
  }
  DTX.haz = dataTex(d, S, true); DTX.hazN = nrmTex(h, ro, S, 1.4);
}
// spilt oil: a dark blot with a ragged edge, and glass-smooth
{
  const S = 128, rnd = rng(9606), a = fbm(S, 4, 4, 4, rnd), d = new Uint8Array(S * S * 4), f = new Uint8Array(4 * 4 * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, r = Math.hypot(x - S / 2, y - S / 2) / (S / 2), al = sstep(0.0, 0.12, (1 - r) * 0.75 + (a[i] - 0.5) * 0.9 - 0.12); d[i * 4] = 9; d[i * 4 + 1] = 9; d[i * 4 + 2] = 11; d[i * 4 + 3] = al * 235; }
  for (let i = 0; i < 16; i++) { f[i * 4] = 128; f[i * 4 + 1] = 128; f[i * 4 + 2] = 8; f[i * 4 + 3] = 255; }
  DTX.oil = dataTex(d, S, true); DTX.oil.wrapS = DTX.oil.wrapT = THREE.ClampToEdgeWrapping; DTX.flatN = dataTex(f, 4, false);
}
const DET_VS = `
  uniform vec4 uK; varying vec3 vWp; varying vec3 vN; varying vec3 vCol; varying vec2 vUv;
  void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vCol = color; vUv = uv * uK.x; gl_Position = projectionMatrix * viewMatrix * wp; }`;
// uK: x how many tiles to the metre, y how much it mirrors head on, z how deep the relief, w where it has faded out (FADE)
const DET_FS = `
  uniform sampler2D uMap, uNrm, uRust, uGrime; uniform vec4 uShaft[${SKY.length}]; uniform vec2 uSlant; uniform vec4 uK;
  varying vec3 vWp; varying vec3 vN; varying vec3 vCol; varying vec2 vUv;
  ${HAZE}
  ${LAMPGL}
  void main() {
    vec3 V = cameraPosition - vWp; float d = length(V); V /= d;
    vec4 tx = texture2D(uMap, vUv), nt = texture2D(uNrm, vUv);
    #ifdef CUT
      float px = max(length(dFdx(vUv)), length(dFdy(vUv))) * 256.0;
      if (tx.a < mix(0.5, -1.0, smoothstep(1.1, 2.4, px))) discard;
    #endif
    vec3 ng = normalize(vN); if (!gl_FrontFacing) ng = -ng;
    float rough = nt.b, wet = 0.0, f0 = uK.y;
    #ifdef PAINT
      float low = texture2D(uRust, vUv * 0.13).g * 3.4;
      vec3 alb = mix(tx.rgb, vCol * (0.66 + 0.4 * low), tx.a);
    #else
      vec3 alb = tx.rgb * vCol;
    #endif
    #ifdef WET
      float g1 = texture2D(uGrime, vWp.xz * 0.0117).g, g2 = texture2D(uGrime, vWp.zx * 0.083 + 0.37).g, g3 = texture2D(uRust, vWp.xz * 0.021).r;
      wet = smoothstep(0.575, 0.66, g1 * 0.72 + g2 * 0.28 + (nt.b - 0.8) * 0.1);
      alb *= 0.66 + 0.62 * g2; alb = mix(alb, alb * vec3(0.72, 0.60, 0.46), smoothstep(0.2, 0.42, g3) * 0.55);
      alb = mix(alb, alb * vec3(0.46, 0.48, 0.5), wet); rough = mix(rough, 0.03, smoothstep(0.35, 0.9, wet)); f0 = mix(f0, 0.035, wet);
    #endif
    vec3 q0 = dFdx(vWp), q1 = dFdy(vWp); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
    vec3 q1p = cross(q1, ng), q0p = cross(ng, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
    float dt = max(dot(T, T), dot(B, B)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt);
    vec2 nm = (nt.xy * 2.0 - 1.0) * uK.z * (1.0 - wet) * (1.0 - smoothstep(30.0, 70.0, d));
    vec3 n = normalize(ng + (T * nm.x + B * nm.y) * sc);
    float pool = 0.0;
    for (int i = 0; i < ${SKY.length}; i++) { vec2 c = uShaft[i].xy - uSlant * (${AYT.toFixed(1)} - vWp.y); float r = uShaft[i].z * (1.0 + (${AYT.toFixed(1)} - vWp.y) / 800.0); pool += uShaft[i].w * (1.0 - smoothstep(r * 0.4, r * 1.25, length(vWp.xz - c))); }
    pool = min(pool, 1.2);
    vec3 L = normalize(vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)}));
    float ndl = max(dot(n, L), 0.0), ndv = max(dot(n, V), 0.0);
    float r2 = max(rough * rough, 0.02), sh = clamp(2.0 / (r2 * r2) - 2.0, 1.0, 1400.0), kn = min((sh + 8.0) / 25.0, 30.0);
    float F = f0 + (1.0 - f0) * pow(1.0 - ndv, 5.0);
    vec3 sun = vec3(0.84, 0.92, 1.0) * (0.15 + 1.4 * pool);
    vec3 amb = mix(vec3(0.024, 0.03, 0.038), vec3(0.115, 0.14, 0.17), n.y * 0.5 + 0.5) * (0.8 + 0.6 * pool);
    vec3 lsp; vec3 ld = lamps(vWp, n, V, sh, lsp);
    vec3 col = alb * (amb + sun * ndl + ld);
    col += (sun * ndl * pow(max(dot(n, normalize(L + V)), 0.0), sh) + lsp) * kn * F;
    col += hazeCol(reflect(-V, n)) * F * (1.0 - rough) * (1.0 - rough) * (0.3 + 0.6 * pool) * (0.4 + 0.6 * max(ng.y, 0.0)) * (1.0 + 1.6 * wet);
    float Tz = hazeT(cameraPosition, -V, d);
    col = mix(hazeCol(-V) * (0.3 + 0.7 * (1.0 - Tz)), col, Tz);
    float al = 1.0;
    #ifdef FADE
      al = 1.0 - smoothstep(uK.w * 0.55, uK.w, d);
    #endif
    #ifdef DECAL
      al *= tx.a;
    #endif
    gl_FragColor = vec4(col, al);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
function detMat(map, nrm, k, defs = {}, o = {}) {
  return new THREE.ShaderMaterial(Object.assign({ uniforms: { uRust: abyssU.uRust, uGrime: abyssU.uGrime, uShaft: abyssU.uShaft, uSlant: abyssU.uSlant, uLampP: abyssU.uLampP, uLampC: abyssU.uLampC, uMap: { value: map }, uNrm: { value: nrm }, uK: { value: new THREE.Vector4(k[0], k[1], k[2], k[3] || 100) } },
    vertexShader: DET_VS, fragmentShader: DET_FS, vertexColors: true, defines: defs }, o));
}
const OVER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
const DM = {
  plate: detMat(DTX.plate, DTX.plateN, [2, 0.3, 1.0]), paint: detMat(DTX.paint, DTX.paintN, [0.5, 0.05, 1.0], { PAINT: 1 }),
  grate: detMat(DTX.grate, DTX.grateN, [2, 0.25, 1.0], { CUT: 1 }, { side: THREE.DoubleSide }), haz: detMat(DTX.haz, DTX.hazN, [1, 0.04, 1.0]),
  oconc: detMat(DTX.conc, DTX.concN, [0.25, 0.04, 1.0, 170], { FADE: 1, WET: 1 }, OVER), oplate: detMat(DTX.plate, DTX.plateN, [2, 0.3, 1.0, 120], { FADE: 1 }, OVER),
  ohaz: detMat(DTX.haz, DTX.hazN, [1, 0.04, 1.0, 120], { FADE: 1 }, OVER), decal: detMat(DTX.oil, DTX.flatN, [1, 0.04, 0, 70], { FADE: 1, DECAL: 1 }, OVER),
};
const DORD = { oconc: -6, oplate: -5, ohaz: -4, decal: -3 };
const mkLists = () => ({ plate: [], paint: [], grate: [], haz: [], oconc: [], oplate: [], ohaz: [], decal: [] });
const DK = mkLists(), COL = [], GLOW2 = []; let DT = DK;   // DK: what is always there; DT: where new pieces go (a chunk's own lists while the small things are made)
const WHITE = [1, 1, 1], C_ST = [0.20, 0.23, 0.25], C_YEL = [0.50, 0.35, 0.05], C_RED = [0.34, 0.08, 0.06], C_GRN = [0.13, 0.22, 0.18], C_BLU = [0.11, 0.17, 0.26], C_GRY = [0.27, 0.28, 0.28], C_DRK = [0.07, 0.075, 0.08];
function dAdd(key, g, col = WHITE, nc = false) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; }
  SP.paint(g, col, key);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (nc) g.userData.nc = true; DT[key].push(g); return g;
}
// a box; its UVs are in metres
function boxUV(g, w, h, d, ou, ov) { const uv = g.attributes.uv; for (let i = 0; i < 24; i++) { const f = i >> 2; uv.setXY(i, uv.getX(i) * (f < 2 ? d : w) + ou, uv.getY(i) * (f === 2 || f === 3 ? d : h) + ov); } }
function dBox(key, x, y, z, w, h, d, col, ry = 0, nc = false) {
  const g = new THREE.BoxGeometry(w, h, d); boxUV(g, w, h, d, Math.abs(x * 0.37 + z * 0.61) % 1, Math.abs(y * 0.53 + x * 0.29) % 1);
  if (ry) g.rotateY(ry); g.translate(x, y, z); return dAdd(key, g, col, nc);
}
function dBeam(key, a, b, t, col, nc = false, t2 = t) {
  const dv = new V3().subVectors(b, a), len = dv.length(), g = new THREE.BoxGeometry(t, len, t2); boxUV(g, t, len, t2, Math.abs(a.x * 0.31 + a.z * 0.17) % 1, Math.abs(a.y * 0.23) % 1);
  _q.setFromUnitVectors(_up, dv.normalize()); _m4.compose(new V3().addVectors(a, b).multiplyScalar(0.5), _q, _one); g.applyMatrix4(_m4); return dAdd(key, g, col, nc);
}
function dCyl(key, a, b, r0, r1, seg, col, nc = false, open = false) {
  const dv = new V3().subVectors(b, a), len = dv.length(), g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open), uv = g.attributes.uv, ns = (seg + 1) * 2, rr = Math.max(r0, r1);
  for (let i = 0; i < uv.count; i++) { if (i < ns) uv.setXY(i, uv.getX(i) * 6.283 * rr, uv.getY(i) * len); else uv.setXY(i, (uv.getX(i) - 0.5) * 2 * rr, (uv.getY(i) - 0.5) * 2 * rr); }
  _q.setFromUnitVectors(_up, dv.normalize()); _m4.compose(new V3().addVectors(a, b).multiplyScalar(0.5), _q, _one); g.applyMatrix4(_m4); return dAdd(key, g, col, nc);
}
function dTorus(key, c, axis, Rr, r, col, seg = 18) {
  const g = new THREE.TorusGeometry(Rr, r, 6, seg), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * Rr, uv.getY(i) * 6.283 * r);
  _q.setFromUnitVectors(new V3(0, 0, 1), axis.clone().normalize()); _m4.compose(c, _q, _one); g.applyMatrix4(_m4); return dAdd(key, g, col, true);
}
// a flat piece through four corners (a, b, c, d going round, seen from its face); UVs from uvf(point), or its plan in metres
function dFlat(key, a, b, c, d, col, nc = false, uvf) {
  const g = new THREE.BufferGeometry(), P = [a, b, c, d], n = new V3().subVectors(b, a).cross(new V3().subVectors(d, a)).normalize(), pos = [], nor = [], uv = [];
  for (const p of P) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); const q = uvf ? uvf(p) : [p.x, -p.z]; uv.push(q[0], q[1]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.userData.thin = true;
  return dAdd(key, g, col, nc);
}
// a level rectangle, facing up
const dRect = (key, x0, x1, z0, z1, y, col, nc = false, uvf) => dFlat(key, P3(x0, y, z1), P3(x1, y, z1), P3(x1, y, z0), P3(x0, y, z0), col, nc, uvf);
// something only to be walked on or bumped into, never drawn
function cBox(x, y, z, w, h, d, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); COL.push(g); }
function cQuad(a, b, c, d) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.userData.thin = true; COL.push(g); }
// a hand rail from a to b (level or sloping): posts, two bars, a kick plate if level
function dRail(a, b, hgt = 1.08, col = C_YEL) {
  const len = a.distanceTo(b); if (len < 0.15) return; const n = Math.max(1, Math.round(len / 1.9));
  for (let i = 0; i <= n; i++) { const p = new V3().lerpVectors(a, b, i / n); dBeam('paint', p, P3(p.x, p.y + hgt, p.z), 0.05, col).userData.rail = true; }
  dBeam('paint', P3(a.x, a.y + hgt, a.z), P3(b.x, b.y + hgt, b.z), 0.055, col).userData.rail = true; dBeam('paint', P3(a.x, a.y + hgt * 0.52, a.z), P3(b.x, b.y + hgt * 0.52, b.z), 0.04, col).userData.rail = true;
  // (a beam along X stands on its first width, one along Z on its second: the plate is 0.14 high either way)
  const ax = Math.abs(b.x - a.x) > Math.abs(b.z - a.z);
  if (Math.abs(a.y - b.y) < 0.01) dBeam('paint', P3(a.x, a.y + 0.07, a.z), P3(b.x, b.y + 0.07, b.z), ax ? 0.14 : 0.012, C_ST, true, ax ? 0.012 : 0.14);
}
// a rail along a line with pieces left out: gaps are [from, to] in metres from a
function railGaps(a, b, gaps, f = dRail) { const len = a.distanceTo(b), at = (s) => new V3().lerpVectors(a, b, clamp(s / len, 0, 1)); let s = 0; for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g0 > s + 0.1) f(at(s), at(g0)); s = Math.max(s, g1); } if (s < len - 0.1) f(at(s), at(len)); }
// a grating deck with a frame under it; rails: which sides get one ('n' is -Z, 's' +Z, 'w' -X, 'e' +X), gaps: { side: [[from, to]...] } from the low end
function gang(x0, x1, z0, z1, y, rails = '', gaps = {}, col = C_ST) {
  dRect('grate', x0, x1, z0, z1, y, WHITE);
  const w = x1 - x0, d = z1 - z0, lx = w >= d;
  dBox('paint', (x0 + x1) / 2, y - 0.09, z0 + 0.05, w, 0.16, 0.1, col); dBox('paint', (x0 + x1) / 2, y - 0.09, z1 - 0.05, w, 0.16, 0.1, col); dBox('paint', x0 + 0.05, y - 0.09, (z0 + z1) / 2, 0.1, 0.16, d, col); dBox('paint', x1 - 0.05, y - 0.09, (z0 + z1) / 2, 0.1, 0.16, d, col);
  const m = Math.max(1, Math.round((lx ? w : d) / 1.5)); for (let i = 1; i < m; i++) { if (lx) dBox('paint', x0 + w * i / m, y - 0.07, (z0 + z1) / 2, 0.06, 0.1, d, col, 0, true); else dBox('paint', (x0 + x1) / 2, y - 0.07, z0 + d * i / m, w, 0.1, 0.06, col, 0, true); }
  const side = { n: [P3(x0, y, z0 + 0.04), P3(x1, y, z0 + 0.04)], s: [P3(x0, y, z1 - 0.04), P3(x1, y, z1 - 0.04)], w: [P3(x0 + 0.04, y, z0), P3(x0 + 0.04, y, z1)], e: [P3(x1 - 0.04, y, z0), P3(x1 - 0.04, y, z1)] };
  for (const s of rails) railGaps(side[s][0], side[s][1], gaps[s] || []);
}

/* ---- the shell: four walls with ribs, the ceiling and its skylights, the mouth you come out of ---- */
{
  const H = AYT - AYB, ym = (AYT + AYB) / 2, Wd = AX1 - AX0, xm = (AX0 + AX1) / 2, zm = AZN / 2;
  aBox(AX0 - 2, ym, zm, 4, H, -AZN, PAL.wall); aBox(AX1 + 2, ym, zm, 4, H, -AZN, PAL.wall); aBox(xm, ym, AZN - 2, Wd, H, 4, PAL.wall);
  // the wall west of the mouth, round a square hole for the drift's outfall
  { const xa = OUT.x - 2.95, xb = OUT.x + 2.95, ya = OUT.yc - 2.95, yb = OUT.yc + 2.95;
    aBox((AX0 + xa) / 2, ym, 2, xa - AX0, H, 4, PAL.wall); aBox((xb - 4) / 2, ym, 2, -4 - xb, H, 4, PAL.wall); aBox(OUT.x, (yb + AYT) / 2, 2, xb - xa, AYT - yb, 4, PAL.wall); aBox(OUT.x, (AYB + ya) / 2, 2, xb - xa, ya - AYB, 4, PAL.wall); }
  aBox((AX1 + 4) / 2, ym, 2, AX1 - 4, H, 4, PAL.wall);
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
  // the west rail is open where the gantry from the tank comes in
  aRail(P3(-3.1, 0, -0.3), P3(-3.1, 0, -3.1)); aRail(P3(-3.1, 0, -4.7), P3(-3.1, 0, -5.1)); aRail(P3(-3.1, 0, -5.1), P3(-0.85, 0, -5.1)); aRail(P3(0.85, 0, -5.1), P3(3.1, 0, -5.1)); aRail(P3(3.1, 0, -5.1), P3(3.1, 0, -2.6));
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
    const da = ((a0 + a1) / 2 - Math.atan2(-GP.dir.z, -GP.dir.x) + 9.4248) % 6.283 - 3.1416; if (Math.abs(da) < 0.42 || i === 3 || i === 14 || i === 15) continue;   // open to the pipe, to the stair down, and over the hanging platform
    aRail(P3(VP.x + Math.cos(a0) * 4.85, 0, VP.z + Math.sin(a0) * 4.85), P3(VP.x + Math.cos(a1) * 4.85, 0, VP.z + Math.sin(a1) * 4.85)); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; aBeam(P3(VP.x + Math.cos(a) * 4.6, -0.1, VP.z + Math.sin(a) * 4.6), P3(VP.x + Math.cos(a) * 1.5, -6, VP.z + Math.sin(a) * 1.5), 0.25, PAL.iron); }
  mValve(VP.x + GP.dir.x * 3.2 + 1.6, 1.1, VP.z + GP.dir.z * 3.2, 0.5, P3(0, 1, 0));
  // the gantry east along the wall, to a balcony over the machine floor
  aBox(27.5, -0.09, -1.7, 49, 0.18, 1.8, dk); aRail(P3(3.1, 0, -2.6), P3(50, 0, -2.6)); aBeam(P3(3, -0.4, -2.5), P3(52, -0.4, -2.5), 0.3, PAL.iron);
  for (let x = 6; x < 52; x += 6) aBeam(P3(x, -0.3, -2.5), P3(x, -4.5, -0.1), 0.2, PAL.iron);
  aBox(56, -0.09, -4.6, 8, 0.18, 7.6, dk); aRail(P3(52, 0, -8.4), P3(60, 0, -8.4)); aRail(P3(60, 0, -8.4), P3(60, 0, -3.55)); aRail(P3(60, 0, -2.45), P3(60, 0, -0.8)); aRail(P3(52, 0, -8.4), P3(52, 0, -2.6));
  for (const x of [52.3, 59.7]) aBeam(P3(x, -0.2, -8.2), P3(x, -9, -0.2), 0.3, PAL.iron);
}
const AW = (x, z) => [MOUTH.x + x, MOUTH.z + z];
{
  const [mx, mz] = AW(0, 0);
  // out here nothing is a strip any more (see the abyss's own walking code); only the sill is, where the two meet
  rect('landing', mx - (HF - R0), mx + (HF - R0), mz - 1.0, mz + 0.4, 0, 1e9, 0);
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
  railGaps(P3(24, y, -77.5), P3(126, y, -77.5), [[6.45, 8.55], [28.3, 30.2], [68.5, 70.5]], aRail); aRail(P3(126, y, -77.5), P3(126, y, -1));
  for (let i = 0; i < 26; i++) aLight(28 + rnd() * 94, y + 2 + rnd() * 9, -4 - rnd() * 70, rnd() < 0.75 ? 0 : 2, 1.3);
  // the flywheel of an engine at the floor's far corner
  const fw = new THREE.Group(), list = []; const sv = AB.length;
  aTorus(P3(0, 0, 0), P3(0, 0, 1), 5.4, 0.55, PAL.iron, 36); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; aBeam(P3(0, 0, 0), P3(Math.cos(a) * 5.3, Math.sin(a) * 5.3, 0), 0.5, PAL.steel); }
  aCyl(P3(0, 0, -0.8), P3(0, 0, 0.8), 1.0, 1.0, 12, PAL.iron); aBox(4.2, 0, 0.3, 1.6, 1.0, 0.7, PAL.ochre);
  list.push(...AB.splice(sv)); const fm = new THREE.Mesh(mergeGeometries(list, false), abyssMat); fw.add(fm); fw.position.set(100, y + 7.2, -66.5); AG.add(fw); WHEELS.push({ o: fw, v: 0.55 });
  mBlock(100, y, -70.5, 9, 5, 4, PAL.steel, rnd, true); aBox(100, y + 7.2, -69, 1.4, 1.4, 5, PAL.iron); aBeam(P3(96, y, -66.5), P3(100, y + 7.2, -67.6), 0.6, PAL.iron); aBeam(P3(104, y, -66.5), P3(100, y + 7.2, -67.6), 0.6, PAL.iron);
}

/* ---- the deep floor, a hundred and fifty metres down: rows on rows of machines, and the pit going further ---- */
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
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; aPipe([P3(-28 * Math.cos(a) * 1.1, PITF, -205 + 38 * Math.sin(a)), P3(-28 * Math.cos(a) * 1.1, y + 6, -205 + 38 * Math.sin(a)), P3(-60 * Math.cos(a), y + 6, -205 + 70 * Math.sin(a))], 2.2, PAL.rust, { seg: 8, flange: false }); }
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
const HPM = [];
{
  const rnd = rng(4242);
  // near the mouth, to the left: bent pipes coming down from the overhang (see below)
  aPipe([P3(-14, 26, -7), P3(-14, 9, -7), P3(-23, 9, -7), P3(-23, 9, -17), P3(-23, -150, -17)], 1.7, PAL.rust, { seg: 16 });   // high until it is clear of the view west to the outfall
  aPipe([P3(-31, 26, -11), P3(-31, 11, -11), P3(-31, 11, -26), P3(-31, -150, -26)], 2.3, PAL.steel, { seg: 16 });
  aPipe([P3(-9, 26, -4.2), P3(-9, 4, -4.2), P3(-9, 4, -11), P3(-9, -70, -11), P3(-60, -70, -11), P3(-60, -150, -11)], 0.9, PAL.rust, { seg: 12 });
  mValve(-23, 2, -5.1, 0.8, P3(0, 0, 1));
  // long ones going down and away into the depth
  aPipe([P3(-18, -24, 0), P3(-18, -24, -30), P3(16, -136, -196), P3(16, -150, -196)], 3.0, PAL.rust, { seg: 14, every: 22, fr: 1.08 });
  aPipe([P3(14, -46, 0), P3(14, -46, -44), P3(-12, -120, -248), P3(-12, PITF, -248)], 2.6, PAL.steel, { seg: 12, every: 20 });
  aPipe([P3(-52, -60, 0), P3(-52, -60, -60), P3(10, -150, -150)], 3.6, PAL.rust, { seg: 14, every: 24 });
  aPipe([P3(70, 40, 0), P3(70, 40, -70), P3(20, -30, -230), P3(20, -30, -300), P3(-10, -30, -300)], 4.2, PAL.steel, { seg: 14, every: 26 });
  // the cross in the middle distance, tower to tower
  aPipe([P3(-64, 60, -124), P3(-30, 60, -150), P3(70, -50, -160), P3(97, -50, -160)], 3.6, PAL.rust, { seg: 14, every: 24 });
  aPipe([P3(-64, -66, -130), P3(-30, -66, -168), P3(66, 66, -176), P3(97, 66, -170)], 3.6, PAL.steel, { seg: 14, every: 24 });
  // great mains from wall to wall, with a kink or two
  const mains = [[90, -196, 5.5], [150, -250, 6.5], [-70, -236, 5], [-105, -290, 6], [24, -330, 4.5], [190, -120, 4.2], [-200, -160, 5.2], [120, -64, 2.8]];
  for (const [y, z, r] of mains) { const k = AX0 + 60 + rnd() * 160, dy = (rnd() - 0.5) * 60, dz = (rnd() - 0.5) * 50, pts = [P3(AX0, y, z), P3(k, y, z), P3(k + 20 + rnd() * 30, y + dy, z + dz), P3(AX1, y + dy, z + dz)];
    if (y === 190) HPM.push(...pts);   // the high main (see the high deck further on)
    aPipe(pts, r, rnd() < 0.5 ? PAL.rust : PAL.steel, { seg: 12, every: r * 5 }); }
  for (let i = 0; i < 9; i++) { const x = AX0 + 30 + rnd() * 240, y = -130 + rnd() * 330, r = 2.5 + rnd() * 3.5, k = -150 - rnd() * 150, dx = (rnd() - 0.5) * 70, dy = (rnd() - 0.5) * 80;
    if (Math.abs(x - 20) < 45 && y > -40 && y < 60) continue;
    if (i === 8) { rnd(); continue; }   // (it ran through where the stair to the deep floor stands)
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

/* ---- where the drift comes out: the outfall in the wall, the catch tank far under it, the stair and the gantry back to the mouth ---- */
const TK = { x0: OUT.x - 5.7, x1: OUT.x + 5.3, z0: -20.5, t: 0.6, wy: Math.round((OUT.y - 16.6) * 10) / 10, rim: 0, bot: 0 };
TK.rim = TK.wy + 0.7; TK.bot = TK.wy - 3.4;
const STAIR = { x0: TK.x1 + 2.6, zc: -3.9, run: Math.round(-TK.rim / 0.7 * 2) / 2, x1: 0 }; STAIR.x1 = STAIR.x0 + STAIR.run;
const FALL = { vh: 6.2, tf: Math.sqrt(2 * (OUT.y - TK.wy) / 9.8), hit: 0 }; FALL.hit = OUT.lip - FALL.vh * FALL.tf;   // the jet: how fast it leaves, how long it falls, where it lands
const tankMat = new THREE.ShaderMaterial({
  uniforms: { uTime: abyssU.uTime, uHit: { value: new THREE.Vector2(MOUTH.x + OUT.x, MOUTH.z + FALL.hit) } }, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vWp; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
  fragmentShader: `uniform float uTime; uniform vec2 uHit; varying vec3 vWp;
    ${HAZE}
    ${GLN}
    void main() {
      vec2 p = vWp.xz; float d = length(p - uHit), t = uTime, boil = exp(-d * d * 0.05);
      float n = noise(p * 1.4 + vec2(t * 0.3, t * 0.5)) * 0.6 + noise(p * 3.7 - vec2(t * 0.9, t * 0.4)) * 0.4;
      float rings = 0.5 + 0.5 * sin(d * 3.2 - t * 5.0 + n * 3.0);
      float foam = clamp(boil * (0.8 + 0.5 * n) + smoothstep(0.6, 0.85, n + rings * 0.2 * exp(-d * 0.1)) * 0.5, 0.0, 1.0);
      vec3 col = mix(vec3(0.03, 0.09, 0.075), vec3(0.09, 0.22, 0.17), n); col = mix(col, vec3(0.60, 0.72, 0.70), foam) * 0.6;
      vec3 V = cameraPosition - vWp; float dist = length(V); V /= dist;
      if (cameraPosition.y < vWp.y) col = mix(vec3(0.03, 0.12, 0.10), vec3(0.42, 0.62, 0.56), n);
      else col += (0.04 + 0.96 * pow(1.0 - max(V.y, 0.0), 5.0)) * hazeCol(vec3(-V.x, V.y, -V.z)) * 0.5 * (1.0 - foam);
      float T = hazeT(cameraPosition, -V, dist); col = mix(hazeCol(-V) * (0.3 + 0.7 * (1.0 - T)), col, T);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const fallMat = new THREE.ShaderMaterial({ uniforms: { uTime: abyssU.uTime }, vertexShader: GUSH_VS, fragmentShader: gushFS(true), transparent: true, depthWrite: false, side: THREE.DoubleSide });
const A_MIST = [], ROUTE2 = [];
{
  const cx = (TK.x0 + TK.x1) / 2, cz = TK.z0 / 2, w = TK.x1 - TK.x0, d = -TK.z0, h = TK.rim - TK.bot, ym = (TK.rim + TK.bot) / 2, t = TK.t, zc = STAIR.zc;
  // the outfall: a plate round the hole, a steel collar, a concrete spout standing out of the wall
  { const sh = new THREE.Shape(); sh.moveTo(OUT.x - 3.4, OUT.yc - 3.4); sh.lineTo(OUT.x + 3.4, OUT.yc - 3.4); sh.lineTo(OUT.x + 3.4, OUT.yc + 3.4); sh.lineTo(OUT.x - 3.4, OUT.yc + 3.4);
    const ho = new THREE.Path(); ho.absarc(OUT.x, OUT.yc, OUT.R + 0.02, 0, Math.PI * 2, true); sh.holes.push(ho); const g = new THREE.ShapeGeometry(sh, 28); g.translate(0, 0, -0.04); abAdd(g, PAL.conc, 0, ABG); }
  aCyl(P3(OUT.x, OUT.yc, 0.2), P3(OUT.x, OUT.yc, OUT.lip), OUT.R + 0.4, OUT.R + 0.4, 28, PAL.conc, true);
  aCyl(P3(OUT.x, OUT.yc, 0.1), P3(OUT.x, OUT.yc, -0.7), OUT.R + 0.95, OUT.R + 0.95, 28, PAL.steel, true);
  for (const [r0, r1, z] of [[OUT.R, OUT.R + 0.4, OUT.lip], [OUT.R + 0.4, OUT.R + 0.95, -0.7]]) { const g = new THREE.RingGeometry(r0, r1, 28); g.translate(OUT.x, OUT.yc, z); abAdd(g, PAL.conc, 0, ABG); }
  for (const sx of [-1, 1]) aBeam(P3(OUT.x + sx * 1.6, OUT.yc - OUT.R - 0.3, OUT.lip + 0.3), P3(OUT.x + sx * 1.6, OUT.yc - OUT.R - 3.8, -0.1), 0.35, PAL.iron);
  // the tank: concrete, open, a notch in its far wall where it spills on down
  aBox(cx, TK.bot - 0.3, cz, w, 0.6, d, PAL.conc);
  aBox(TK.x0 + t / 2, ym, cz, t, h, d, PAL.conc, 0, 0.3); aBox(TK.x1 - t / 2, ym, cz, t, h, d, PAL.conc, 0, 0.3); aBox(cx, ym, -t / 2, w, h, t, PAL.conc, 0, 0.3);
  aBox((TK.x0 + OUT.x - 1.5) / 2, ym, TK.z0 + t / 2, OUT.x - 1.5 - TK.x0, h, t, PAL.conc, 0, 0.3); aBox((TK.x1 + OUT.x + 1.5) / 2, ym, TK.z0 + t / 2, TK.x1 - OUT.x - 1.5, h, t, PAL.conc, 0, 0.3);
  aBox(OUT.x, (TK.bot + TK.wy - 0.06) / 2, TK.z0 + t / 2, 3, TK.wy - 0.06 - TK.bot, t, PAL.conc); aBox(OUT.x, TK.wy - 0.2, TK.z0 - 0.5, 3.2, 0.25, 1.0, PAL.steel);
  for (let z = -3; z > TK.z0; z -= 4.3) aBox(TK.x0 - 0.2, ym, z, 0.4, h + 0.4, 0.5, PAL.iron);
  for (const x of [TK.x0 + 2.2, TK.x1 - 2.2]) aBox(x, ym, TK.z0 - 0.2, 0.5, h + 0.4, 0.4, PAL.iron);
  for (const x of [TK.x0 + 1.2, cx, TK.x1 - 1.2]) { aBox(x, TK.bot - 1.05, cz, 0.8, 0.9, d, PAL.iron); aBeam(P3(x, TK.bot - 1.2, TK.z0 + 1.5), P3(x, TK.bot - 15, -0.2), 0.8, PAL.iron); }
  { const g = new THREE.PlaneGeometry(w - 2 * t, d - 2 * t); g.rotateX(-Math.PI / 2); g.translate(cx, TK.wy, cz); AG.add(new THREE.Mesh(g, tankMat)); }
  // a ladder out of it, a deck, the stair up along the wall, the gantry to the landing
  const lx = TK.x1 - t - 0.07;
  for (const dz of [-0.22, 0.22]) aBeam(P3(lx, TK.wy - 1.2, zc + dz), P3(lx, TK.rim + 1.0, zc + dz), 0.05, PAL.iron);
  for (let y = TK.wy - 1.0; y < TK.rim + 0.9; y += 0.3) aBeam(P3(lx, y, zc - 0.22), P3(lx, y, zc + 0.22), 0.035, PAL.iron);
  aBox((TK.x1 - t + STAIR.x0) / 2, TK.rim - 0.09, zc, STAIR.x0 - TK.x1 + t, 0.18, 2.0, PAL.steel);
  for (const dz of [-1, 1]) { aRail(P3(TK.x1, TK.rim, zc + dz), P3(STAIR.x0, TK.rim, zc + dz)); aBeam(P3(STAIR.x0 - 0.3, TK.rim - 0.2, zc + dz * 0.9), P3(STAIR.x0 - 0.3, TK.rim - 4.5, -0.1), 0.25, PAL.iron); }
  const rise = -TK.rim, n = Math.round(rise / 0.19), run = STAIR.run;
  for (let i = 0; i < n; i++) aBox(STAIR.x0 + (i + 0.5) * run / n, TK.rim + (i + 0.6) * rise / n - 0.03, zc, run / n + 0.03, 0.06, 1.3, PAL.steel);
  for (const dz of [-0.7, 0.7]) { aBeam(P3(STAIR.x0, TK.rim - 0.24, zc + dz), P3(STAIR.x1, -0.24, zc + dz), 0.24, PAL.iron); aRail(P3(STAIR.x0, TK.rim, zc + dz), P3(STAIR.x1, 0, zc + dz)); }
  for (let x = STAIR.x0 + 5; x < STAIR.x1; x += 7) { const y = TK.rim + rise * (x - STAIR.x0) / run; aBeam(P3(x, y - 0.3, zc + 0.6), P3(x, y - 4.5, -0.1), 0.25, PAL.iron); }
  const gx0 = STAIR.x1, gx1 = -3.2;
  aBox((gx0 + gx1) / 2, -0.09, zc, gx1 - gx0, 0.18, 1.6, PAL.steel); aBeam(P3(gx0, -0.38, zc), P3(gx1, -0.38, zc), 0.3, PAL.iron);
  for (const dz of [-0.8, 0.8]) aRail(P3(gx0, 0, zc + dz), P3(gx1, 0, zc + dz));
  for (let x = gx0 + 1; x < gx1; x += 5.5) aBeam(P3(x, -0.3, zc + 0.7), P3(x, -4.4, -0.1), 0.2, PAL.iron);
  // the fall itself: three sheets from the lip to the tank, and the long spill from the notch into the depths
  const fl = [], dn = P3(0, 0, -1);
  gush(P3(OUT.x, OUT.y + 0.05, OUT.lip + 0.1), dn, FALL.vh, OUT.y - TK.wy, 2.25, 3.1, [5, 7, 0.07, 1.0], fl, 18);
  gush(P3(OUT.x, OUT.y - 0.8, OUT.lip + 0.1), dn, FALL.vh * 0.82, OUT.y - 0.8 - TK.wy, 2.0, 2.7, [4.4, 6, 0.1, 0.95], fl, 18);
  gush(P3(OUT.x, OUT.y - 0.3, OUT.lip + 0.1), dn, FALL.vh * 1.08, OUT.y - 0.3 - TK.wy, 1.5, 3.7, [6, 8, 0.2, 0.5], fl, 18);
  gush(P3(OUT.x, TK.wy - 0.05, TK.z0 - 0.95), dn, 1.6, TK.wy - ADECK - 4, 1.4, 4.5, [3, 12, 0.03, 0.85], fl, 24);
  for (const sd of [-2.3, 0, 2.3]) gush(P3(OUT.x, OUT.y - 0.45, OUT.lip + 0.1), dn, FALL.vh * 0.95, OUT.y - 0.45 - TK.wy, 0.55, 1.5, [2.4, 7, 0.07, sd ? 1.0 : 0.7], fl, 18, sd);
  for (const sd of [-1.3, 1.3]) gush(P3(OUT.x, TK.wy - 0.05, TK.z0 - 0.95), dn, 1.6, TK.wy - ADECK - 4, 0.12, 2.2, [1.6, 12, 0.03, 0.85], fl, 24, sd);
  const fm = new THREE.Mesh(mergeGeometries(fl, false), fallMat); fm.renderOrder = 6; fm.frustumCulled = false; AG.add(fm);
  for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.puff, color: 0xb4c2c8, transparent: true, opacity: 0, depthWrite: false, fog: false, rotation: i * 1.9 })); AG.add(sp); A_MIST.push({ sp, x: OUT.x + ((i * 5) % 7 - 3) * 0.9, y: TK.wy + 0.6, z: FALL.hit + ((i * 3) % 5 - 2) * 1.1, ph: i / 8 }); }
  const pts = new THREE.Points(sprayGeo([{ p: P3(OUT.x, TK.wy + 0.2, FALL.hit), sp: [5, 0.3, 4], v: P3(0, 4.5, -1.5), sv: 5, n: 220, life: 1.3, size: 0.12 }, { p: P3(OUT.x, OUT.y - 0.3, OUT.lip - 1), sp: [4.4, 0.8, 2], v: P3(0, 0.5, -FALL.vh), sv: 1.6, n: 80, life: 1.2, size: 0.1 }]), sprayMat(0.6, false, new V3(0.62, 0.68, 0.72)));
  pts.frustumCulled = false; pts.renderOrder = 7; AG.add(pts);
  // where you may walk
  const [mx, mz] = AW(0, 0);
  // the way from the tank to the look-out, as points to walk between (for tests)
  const P = [[TK.x1 + 0.9, zc], [STAIR.x0, zc], [STAIR.x1, zc], [-2.4, zc], [0, -3.2], [0, GP.zx], [VP.x, VP.z]]; ROUTE2.push([mx + P[0][0], mz + P[0][1]]);
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let k = 1; k <= m; k++) ROUTE2.push([mx + lerp(a[0], b[0], k / m), mz + lerp(a[1], b[1], k / m)]); }
}

/* ---- ways down: stair towers, ladders, gangways, a walk along a sloping pipe ---- */
// Nothing here holds you back: step off any edge and you fall onto whatever is below (see the walking code). These are the ways meant for feet:
//  T1 stairs, look-out to the machine floor (-30). L1 a ladder from the balcony to the same floor. L2 a ladder up to the low walkway over it.
//  T2 stairs, machine floor to the middle floor (-82). T3 stairs and L4 a long caged ladder, middle floor to the deep floor (-150).
//  T5 stairs up from the middle floor to a gantry (-39.6) west to the lattice bridge over the pit, which goes on north to a tower.
//  From the middle floor's west edge a gangway onto the walk along a sloping main, down over the pit to a platform, a gangway to the pit's rim, T6 stairs to the deep floor.
//  T7 stairs up the pit's east wall, from its bottom (PITF) to the deep floor.
rect('abyss', MOUTH.x + AX0, MOUTH.x + AX1, MOUTH.z + AZN, MOUTH.z - 0.5, 0, 1e9, 0);
const ABR = regions[regions.length - 1]; ABR.ab = true; ABR.y = () => _c.y;   // everything out here, as one place (see settleAb)
const LADDERS = [], WAYS = {}, LSITES = [], VENTS = [], DRIPS2 = [], PATHS = [], YG = NETK.yg;
function lampSite(x, y, z, warm = true, I = 1) { LSITES.push({ p: P3(MOUTH.x + x, y, MOUTH.z + z), c: warm ? new V3(1.0, 0.66, 0.36) : new V3(0.62, 0.8, 1.0), I: 5.5 * I, range: 17, k: 0, d: 0 }); }
// a bulkhead lamp in a cage, hanging from (x, y, z)
function dLamp(x, y, z, warm = true, I = 1) {
  dBox('paint', x, y - 0.03, z, 0.2, 0.05, 0.2, C_DRK, 0, true);
  const g = new THREE.BoxGeometry(0.12, 0.16, 0.12); g.translate(x, y - 0.14, z); abAdd(g, warm ? [5.6, 3.5, 1.5] : [3.0, 4.1, 5.4], 0, GLOW2);
  for (const [dx, dz] of [[-0.085, -0.085], [0.085, -0.085], [-0.085, 0.085], [0.085, 0.085]]) dBeam('paint', P3(x + dx, y - 0.05, z + dz), P3(x + dx, y - 0.25, z + dz), 0.014, C_DRK, true);
  dBox('paint', x, y - 0.255, z, 0.2, 0.014, 0.2, C_DRK, 0, true);
  aLight(x, y - 0.14, z, warm ? 0 : 1, 0.75); lampSite(x, y - 0.3, z, warm, I);
}
// (there were lamps on posts all over the abyss, along the decks, the gantries and the floors: taken away, the place has light enough.
// The lamps left are the bulkhead lamps on the stair towers and the one in the control room.)
function stairTower(name, ox, oz, ax, az, wx, wz, yB, yT, o = {}) {
  const LEN = 7.6, WID = 2.5, LD = 1.5, n = o.n || Math.round((yT - yB) / 3.2), h = (yT - yB) / n, col = C_ST, way = [];
  const P = (a, w, y) => P3(ox + ax * a + wx * w, y, oz + az * a + wz * w);
  const bx = (key, a0, a1, w0, w1, y0, y1, c, nc) => { const p = P((a0 + a1) / 2, (w0 + w1) / 2, (y0 + y1) / 2); return dBox(key, p.x, p.y, p.z, ax ? a1 - a0 : w1 - w0, y1 - y0, ax ? w1 - w0 : a1 - a0, c, 0, nc); };
  for (const a of [0, LEN]) for (const w of [0, WID]) dBeam('paint', P(a, w, yB - (o.below || 0)), P(a, w, yT + 1.1), 0.16, col);
  for (let k = 0; k <= n; k++) {
    const y = yB + k * h, end = k % 2, a0 = end ? LEN - LD : 0, a1 = a0 + LD, open = (o.open && o.open[k]) || '', ain = end ? a0 : a1;
    if (k > 0 || o.foot) {
      const p = P(a0, 0, y), q = P(a1, WID, y); dRect('grate', Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.z, q.z), Math.max(p.z, q.z), y, WHITE);
      bx('paint', a0, a1, 0, 0.08, y - 0.17, y - 0.01, col); bx('paint', a0, a1, WID - 0.08, WID, y - 0.17, y - 0.01, col); bx('paint', a0, a0 + 0.08, 0, WID, y - 0.17, y - 0.01, col); bx('paint', a1 - 0.08, a1, 0, WID, y - 0.17, y - 0.01, col);
      const ae = end ? LEN - 0.04 : 0.04;
      if (!open.includes('e')) dRail(P(ae, 0, y), P(ae, WID, y)); if (!open.includes('0')) dRail(P(a0, 0.04, y), P(a1, 0.04, y)); if (!open.includes('1')) dRail(P(a0, WID - 0.04, y), P(a1, WID - 0.04, y));
      // the lane no flight leaves by
      const dead = k === 0 ? 1 : k === n ? n % 2 : -1; if (dead >= 0) dRail(P(ain, dead ? WID - 1.1 : 0, y), P(ain, dead ? WID : 1.1, y));
      if (k % 2 === 0) { const lp = P(a0 + 0.75, 0.3, y + 2.3); dLamp(lp.x, lp.y, lp.z, k % 4 === 0); }
      if (k % 2 === 0) dBeam('paint', P(a0 + 0.75, 0, y + 2.3), P(a0 + 0.75, 0.3, y + 2.3), 0.04, col, true);
    }
    if (k > 0) { bx('paint', 0, LEN, -0.05, 0.05, y - 0.3, y - 0.18, col, true); bx('paint', 0, LEN, WID - 0.05, WID + 0.05, y - 0.3, y - 0.18, col, true); bx('paint', -0.05, 0.05, 0, WID, y - 0.3, y - 0.18, col, true); bx('paint', LEN - 0.05, LEN + 0.05, 0, WID, y - 0.3, y - 0.18, col, true); }
    if (k === n) break;
    for (const w of [-0.02, WID + 0.02]) dBeam('paint', P(end ? LEN : 0, w, y - 0.2), P(end ? 0 : LEN, w, y + h - 0.3), 0.07, col, true);
    const lane = k % 2, w0 = lane ? WID - 1.1 : 0, w1 = w0 + 1.1, aS = end ? LEN - LD : LD, aE = end ? LD : LEN - LD, nt = Math.round(h / 0.19);
    for (let i = 0; i < nt; i++) { const a = lerp(aS, aE, (i + 0.5) / nt), ty = y + (i + 0.55) * h / nt; bx('plate', a - 0.14, a + 0.14, w0 + 0.05, w1 - 0.05, ty - 0.03, ty, WHITE, true); }
    for (const w of [w0 + 0.03, w1 - 0.03]) { dBeam('paint', P(aS, w, y - 0.1), P(aE, w, y + h - 0.1), ax ? 0.2 : 0.05, col, true, ax ? 0.05 : 0.2); dRail(P(aS, w, y), P(aE, w, y + h), 1.0); }
    // what you walk on: a ramp under the treads
    { const a = P(aS, w0, y), b = P(aS, w1, y), c = P(aE, w1, y + h), d = P(aE, w0, y + h), up = new V3().subVectors(b, a).cross(new V3().subVectors(d, a)).y > 0; if (up) cQuad(a, b, c, d); else cQuad(a, d, c, b); }
  }
  for (let k = n; k >= 1; k--) { const lane = (k - 1) % 2, wc = lane ? WID - 0.55 : 0.55; way.push(P(k % 2 ? LEN - LD + 0.6 : LD - 0.6, wc, yB + k * h), P((k - 1) % 2 ? LEN - LD + 0.6 : LD - 0.6, wc, yB + (k - 1) * h)); }
  for (let i = 1; i < way.length; i++) PATHS.push([way[i - 1], way[i]]);
  return (WAYS[name] = { way, n, h, P });
}
// a ladder on a face at (x, z), from y0 up to y1; (nx, nz): the way the face looks. Walk into it and W and S climb.
function ladder(name, x, z, y0, y1, nx, nz, o = {}) {
  const tx = -nz, tz = nx, col = C_YEL, cx = x + nx * 0.38, cz = z + nz * 0.38;
  for (const s of [-0.24, 0.24]) dBeam('paint', P3(x + tx * s, y0, z + tz * s), P3(x + tx * s, y1 + 1.15, z + tz * s), 0.05, col, true);
  for (let y = y0 + 0.3; y < y1 + 0.05; y += 0.3) dBeam('paint', P3(x - tx * 0.24, y, z - tz * 0.24), P3(x + tx * 0.24, y, z + tz * 0.24), 0.028, C_ST, true);
  if (y1 - y0 > 6) {
    const N = 6, pt = (i, y) => { const a = (i / N - 0.5) * 3.6, c = Math.cos(a), s = Math.sin(a); return P3(cx + (nx * c + tx * s) * 0.42, y, cz + (nz * c + tz * s) * 0.42); };
    for (let y = y0 + 2.3; y < y1 + 1.0; y += 1.5) for (let i = 0; i < N; i++) dBeam('paint', pt(i, y), pt(i + 1, y), 0.03, col, true, 0.05);
    for (let i = 0; i <= N; i++) dBeam('paint', pt(i, y0 + 2.3), pt(i, y1 + 0.95), 0.03, col, true);
  }
  const off = o.off || 0.14; for (let y = y0 + 1.2; y < y1 - 0.2; y += 3) for (const s of [-0.24, 0.24]) dBeam('paint', P3(x + tx * s, y, z + tz * s), P3(x + tx * s - nx * off, y, z + tz * s - nz * off), 0.04, C_ST, true);
  LADDERS.push({ name, x: cx, z: cz, nx, nz, y0, y1, tx: x - nx * 0.62, tz: z - nz * 0.62 }); PATHS.push([P3(cx, y0, cz), P3(cx + nx * 1.2, y0, cz + nz * 1.2)]); PATHS.push([P3(x - nx * 0.2, y1, z - nz * 0.2), P3(x - nx * 1.6, y1, z - nz * 1.6)]);
}
// a plate walk along the top of a pipe from A to B (radius r), s0 to s1 along it, standing off it by `off`; a rail each side
function crestWalk(A, B, r, s0, s1, off, hw, gapE) {
  const d = new V3().subVectors(B, A).normalize(), lat = new V3(-d.z, 0, d.x).normalize(), nu = new V3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const pt = (s, u) => A.clone().addScaledVector(d, s).addScaledVector(nu, r + off).addScaledVector(lat, u), uvf = (p) => [p.clone().sub(A).dot(lat), p.clone().sub(A).dot(d)];
  const n = Math.ceil((s1 - s0) / 2.5);
  for (let i = 0; i < n; i++) { const sa = lerp(s0, s1, i / n), sb = lerp(s0, s1, (i + 1) / n), a = pt(sa, -hw), b = pt(sa, hw), c = pt(sb, hw), e = pt(sb, -hw), up = new V3().subVectors(b, a).cross(new V3().subVectors(e, a)).y > 0;
    if (up) dFlat('plate', a, b, c, e, WHITE, false, uvf); else dFlat('plate', a, e, c, b, WHITE, false, uvf);
    for (const u of [-hw * 0.8, hw * 0.8]) dBeam('paint', pt(sa, u).addScaledVector(nu, -0.02), pt(sa, u).addScaledVector(nu, -off - 0.1), 0.07, C_ST, true);
    dBeam('paint', pt(sa, -hw).addScaledVector(nu, -0.05), pt(sa, hw).addScaledVector(nu, -0.05), 0.07, C_ST, true); }
  for (const u of [-hw, hw]) { dBeam('paint', pt(s0, u).addScaledVector(nu, -0.05), pt(s1, u).addScaledVector(nu, -0.05), 0.07, C_ST, true); railGaps(pt(s0, u), pt(s1, u), u * lat.x > 0 && gapE ? [gapE] : []); }
  PATHS.push([pt(s0, 0), pt(s1, 0)]);
  return pt;
}
{
  const lo = P3(VP.x, 0, VP.z);
  // T1: the look-out to the machine floor
  const t1 = stairTower('T1', 30.75, -78, 1, 0, 0, -1, -30, 0, { n: 10, foot: true, open: { 0: '0', 10: '1' } });
  gang(30.75, 32.25, -85.3, -80.5, 0.012, 'we');
  for (const [x, z] of [[30.75, -78], [38.35, -78]]) aBeam(P3(x, -30.2, z - 0.1), P3(x, -36, z + 6), 0.3, PAL.iron);
  // L0: over the look-out's far edge a ladder to a platform hung under it; beside the ladder the edge is open, and you can just step off
  { const zr = lo.z - 5.02, yl = -9.5; ladder('L0', lo.x - 0.55, zr, yl, 0, 0, -1); gang(lo.x - 2.1, lo.x + 2.1, lo.z - 12.6, lo.z - 4.75, yl, 'nsew');
    for (const sx of [-1, 1]) { dRail(P3(lo.x + sx * 1.52, 0, lo.z - 4.62), P3(lo.x + sx * 1.02, 0, lo.z - 4.75)); aBeam(P3(lo.x + sx * 2.05, yl, lo.z - 12.55), P3(lo.x + sx * 1.6, -0.2, lo.z - 4.4), 0.11, PAL.iron); aBeam(P3(lo.x + sx * 2.05, yl, lo.z - 8.65), P3(lo.x + sx * 1.6, -0.2, lo.z - 4.4), 0.09, PAL.iron); aBeam(P3(lo.x + sx * 2.05, yl, lo.z - 4.8), P3(lo.x + sx * 1.9, -0.2, lo.z - 4.3), 0.09, PAL.iron); }
  }
  // L1: the balcony to the machine floor; L2: up to the low walkway
  ladder('L1', 60.1, -3.0, -30, 0, 1, 0); for (let y = -26; y < -2; y += 6) aBeam(P3(60.1, y, -3.0), P3(60.1, y, -0.05), 0.1, PAL.iron);
  ladder('L2', 70, -76.16, -30, -21.88, 0, -1);
  // T2: the machine floor to the middle floor
  const t2 = stairTower('T2', 52.5, -83.5, 1, 0, 0, -1, -82, -30, { n: 16, foot: true, open: { 0: '1', 16: '0' } });
  gang(52.5, 54, -83.5, -78, -30, 'we');
  for (const x of [52.5, 60.1]) { aBeam(P3(x, -30.3, -83.5), P3(x, -33, -78.4), 0.25, PAL.iron); aBeam(P3(x, -82.3, -83.6), P3(x, -85, -86.2), 0.25, PAL.iron); }
  // T3: the middle floor to the deep floor
  const t3 = stairTower('T3', 53, -152, 1, 0, 0, -1, ADECK, -82, { n: 22, open: { 0: 'e01', 22: '0' } });
  // T5: up from the middle floor to the gantry west, and the bridge over the pit
  const t5 = stairTower('T5', 51.6, -152, -1, 0, 0, -1, -82, YG, { n: 13, foot: true, open: { 0: '0', 13: 'e' } });
  for (const x of [44, 51.6]) aBeam(P3(x, -82.3, -154.5), P3(x, -86, -152.3), 0.25, PAL.iron);
  gang(-17.5, 44, -154.5, -152, YG, 'ns'); aTruss(P3(-17.5, YG - 1.95, -153.25), P3(44, YG - 1.95, -153.25), 2.1, 1.7, PAL.iron, 0.14);
  gang(-25.5, -17.5, -160, -152, YG, 'nsew', { n: [[0.5, 6.5]], e: [[5.5, 8]] });
  gang(-24.4, -19.6, -298, -160, YG + 0.02, 'we'); gang(-26, -18, -302, -298, YG + 0.02, 'nwe');
  // L4: the long ladder from the middle floor's south edge to the deep floor
  ladder('L4', 12, -85.9, ADECK, -82, 0, 1, { off: 0.9 });
  // the walk down the sloping main, from a gangway off the middle floor's west edge to a platform at its elbow over the pit
  const BA = P3(-18, -24, -30), BB = P3(16, -136, -196), bd = new V3().subVectors(BB, BA).normalize(), bnu = new V3(0, 1, 0).addScaledVector(bd, -bd.y).normalize(), OFF = 0.3;
  const sAt = (y) => (BA.y + bnu.y * (3 + OFF) - y) / -bd.y, sg = sAt(-82), se = 198;
  const bp = crestWalk(BA, BB, 3, sg - 0.25, se, OFF, 0.65, [0.2, 1.75]), g0 = bp(sg, 0), e0 = bp(se, 0);
  gang(g0.x + 0.6, 8, g0.z - 1.15, g0.z + 0.05, -82, 'ns');
  gang(13.4, 20, e0.z - 4, e0.z, e0.y, 'nsew', { s: [[e0.x - 13.4 - 0.8, e0.x - 13.4 + 0.8]], e: [[0.5, 2.0]] });
  gang(20, 36, e0.z - 3.5, e0.z - 2.0, e0.y, 'ns');
  const t6 = stairTower('T6', 36, e0.z - 1.5, 1, 0, 0, -1, ADECK, e0.y, { n: 6, open: { 0: 'e01', 6: 'e' } });
  aBeam(P3(16.7, e0.y - 0.2, e0.z - 2), P3(16.7, -137, -196), 0.3, PAL.iron); aBeam(P3(34.5, ADECK, e0.z - 2.75), P3(34.5, e0.y - 0.2, e0.z - 2.75), 0.35, PAL.iron); aBeam(P3(34.5, ADECK + 6, e0.z - 2.75), P3(24, e0.y - 0.25, e0.z - 2.75), 0.25, PAL.iron);
  // rails round the pit, with pieces gone
  { const gone = (L, seed) => { const g = [], rnd = rng(seed); for (let s = 4 + rnd() * 10; s < L - 8; s += 10 + rnd() * 16) g.push([s, s + 3.8 + rnd() * 4]); return g; };
    railGaps(P3(-34.3, ADECK, -159.7), P3(34.3, ADECK, -159.7), gone(68.6, 11)); railGaps(P3(34.3, ADECK, -159.7), P3(34.3, ADECK, -250.3), gone(90.6, 12).concat([[14.4, 18.0]])); railGaps(P3(34.3, ADECK, -250.3), P3(-34.3, ADECK, -250.3), gone(68.6, 13)); railGaps(P3(-34.3, ADECK, -250.3), P3(-34.3, ADECK, -159.7), gone(90.6, 14));
  }
  // the ways, as points to walk between (for tests and for keeping the small things out of the way)
  const fl = (a) => a.map((p) => [p.x, p.y, p.z]);
  WAYS.down = [[lo.x, 0, lo.z], [31.5, 0, -84.2], [31.5, 0, -80], ...fl(t1.way), [31.5, -30, -77], [53.25, -30, -77], [53.25, -30, -83], ...fl(t2.way), [53.25, -82, -87.2], [53.75, -82, -151.2], ...fl(t3.way), [52, ADECK, -150]];
  WAYS.pit = [[53.75, -82, -150.5], [50.85, -82, -151.2], ...fl(t5.way).reverse(), [42, YG, -153.25], [-16, YG, -153.25], [-22, YG, -157], [-22, YG + 0.02, -165], [-22, YG + 0.02, -296]];
  WAYS.pipe = [[53.5, -82, -119], [9.3, -82, -119], [9.3, -82, g0.z - 0.55], [g0.x + 1.2, -82, g0.z - 0.55], fl([bp(sg + 1.0, 0)])[0], fl([bp(se - 1, 0)])[0], [16.5, e0.y, e0.z - 2.7], [35, e0.y, e0.z - 2.75], ...fl(t6.way), [39, ADECK, e0.z - 5]];
  for (const k of ['down', 'pit', 'pipe']) for (let i = 1; i < WAYS[k].length; i++) PATHS.push([P3(...WAYS[k][i - 1]), P3(...WAYS[k][i])]);
  WAYS.safe = [[0, 0, -2.6], [lo.x, 0, lo.z], [62, -30, -38], [53.5, -82, -120], [57, ADECK, -146]];
}
/* ---- the bottom of the pit, a hundred and eighty metres under the deep floor: a concrete shaft, a floor, machines, and a stair back up ---- */
const PIT = { x0: -34, x1: 34, z0: -250, z1: -160, feet: [[-12, -248, 2.6]], outs: [] };
const PITV = { x: 38.6, z: -168 }, PITD = { z: -241, hw: 0.8, h: 2.3, x: -39.5 };   // the valve on the east rim; the small door at the foot of the west wall: a short tunnel through the wall to a lift car (user 2026-12-16)
{
  const y = PITF, { x0, x1, z0, z1 } = PIT, zm = (z0 + z1) / 2, top = ADECK - 6, hh = top - y + 6, ym = (top + y - 6) / 2, rnd = rng(33011), RIB = [0.2, 0.21, 0.215], RUST = [0.30, 0.19, 0.11];
  aBox(0, y - 3, zm, x1 - x0 + 8, 6, z1 - z0 + 8, PAL.floor); FLOORS.push([x0, x1, z0, z1, y]);
  { const za = z0 - 4, zb = z1 + 4, d0 = PITD.z - PITD.hw, d1 = PITD.z + PITD.hw, yb = y - 6, yt = yb + hh, yo = y + PITD.h;   // (the west wall, with the small door's way through it)
    aBox(x0 - 2, ym, (za + d0) / 2, 4, hh, d0 - za, PAL.wall, 0, 0.3); aBox(x0 - 2, ym, (d1 + zb) / 2, 4, hh, zb - d1, PAL.wall, 0, 0.3); aBox(x0 - 2, (yo + yt) / 2, PITD.z, 4, yt - yo, d1 - d0, PAL.wall, 0, 0.3); aBox(x0 - 2, (yb + y) / 2, PITD.z, 4, y - yb, d1 - d0, PAL.wall); }
  aBox(x1 + 2, ym, zm, 4, hh, z1 - z0 + 8, PAL.wall, 0, 0.3); aBox(0, ym, z0 - 2, x1 - x0, hh, 4, PAL.wall, 0, 0.3); aBox(0, ym, z1 + 2, x1 - x0, hh, 4, PAL.wall, 0, 0.3);
  // ribs up the walls (none where the stair stands)
  for (let z = -238; z < z1 - 6; z += 13.2) { aBox(x0 + 0.22, ym, z, 0.45, hh, 1.4, RIB, 0, 0.3); if (z < -187 || z > -173) aBox(x1 - 0.22, ym, z, 0.45, hh, 1.4, RIB, 0, 0.3); }
  for (let x = -27; x < x1 - 4; x += 13.5) { aBox(x, ym, z0 + 0.22, 1.4, hh, 0.45, RIB, 0, 0.3); aBox(x, ym, z1 - 0.22, 1.4, hh, 0.45, RIB, 0, 0.3); }
  // concrete close to, up the walls
  const wallQ = (ax, az, bx, bz, nx, nz, yq = y) => { let a = P3(ax, yq, az), b = P3(bx, yq, bz); if (-(bz - az) * nx + (bx - ax) * nz < 0) { const t = a; a = b; b = t; } dFlat('oconc', a, b, P3(b.x, top, b.z), P3(a.x, top, a.z), WHITE, true, (q) => [q.x * Math.abs(nz) + q.z * Math.abs(nx), q.y]); };
  wallQ(x0 + 0.012, z0, x0 + 0.012, PITD.z - PITD.hw, 1, 0); wallQ(x0 + 0.012, PITD.z + PITD.hw, x0 + 0.012, z1, 1, 0); wallQ(x0 + 0.012, PITD.z - PITD.hw, x0 + 0.012, PITD.z + PITD.hw, 1, 0, y + PITD.h); wallQ(x1 - 0.012, z0, x1 - 0.012, z1, -1, 0); wallQ(x0, z0 + 0.012, x1, z0 + 0.012, 0, 1); wallQ(x0, z1 - 0.012, x1, z1 - 0.012, 0, -1);
  // the eight risers come down to it, and the main in its north corner: a collar and a ring of bolts at each foot
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; PIT.feet.push([-28 * Math.cos(a) * 1.1, -205 + 38 * Math.sin(a), 2.2]); }
  for (const [fx, fz, r] of PIT.feet) {
    dCyl('paint', P3(fx, y, fz), P3(fx, y + 0.42, fz), r * 1.5, r * 1.45, 22, C_DRK); dCyl('paint', P3(fx, y + 0.42, fz), P3(fx, y + 0.6, fz), r * 1.28, r * 1.28, 22, RUST);
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; dCyl('paint', P3(fx + Math.cos(a) * r * 1.38, y + 0.42, fz + Math.sin(a) * r * 1.38), P3(fx + Math.cos(a) * r * 1.38, y + 0.5, fz + Math.sin(a) * r * 1.38), 0.07, 0.07, 6, C_GRY, true); }
    dTorus('paint', P3(fx, y + 2.6, fz), P3(0, 1, 0), r + 0.05, 0.09, C_DRK, 22); dTorus('paint', P3(fx, y + 5.4, fz), P3(0, 1, 0), r + 0.05, 0.09, C_DRK, 22);
    if (fz > z0 + 6) { const e = r * 1.5 + 0.7; for (const [sx, sz, w, d] of [[0, e, 2 * e + 0.4, 0.4], [0, -e, 2 * e + 0.4, 0.4], [e, 0, 0.4, 2 * e - 0.4], [-e, 0, 0.4, 2 * e - 0.4]]) dRect('ohaz', fx + sx - w / 2, fx + sx + w / 2, fz + sz - d / 2, fz + sz + d / 2, y + 0.02, WHITE, true); }
  }
  // drains through the walls, their lips dripping
  for (const [ox, oz, nx, nz] of [[x0, -188, 1, 0], [x0, -226, 1, 0], [8, z0, 0, 1], [-18, z1, 0, -1]]) {
    const yc = y + 4.3, a = P3(ox - nx * 0.5, yc, oz - nz * 0.5), b = P3(ox + nx * 2.3, yc, oz + nz * 2.3), n = P3(nx, 0, nz);
    aCyl(a, b, 1.5, 1.5, 18, PAL.conc, false, 0.25); aCyl(b, b.clone().addScaledVector(n, 0.03), 1.28, 1.28, 18, [0.012, 0.014, 0.016]);
    dCyl('paint', b.clone().addScaledVector(n, -0.3), b.clone().addScaledVector(n, 0.04), 1.62, 1.62, 20, RUST, true, true); dCyl('paint', P3(ox + nx * 0.02, yc, oz + nz * 0.02), P3(ox + nx * 0.16, yc, oz + nz * 0.16), 1.9, 1.9, 20, C_DRK, true);
    for (const t of [-0.45, 0.1, 0.5]) DRIPS2.push({ x: b.x + nx * 0.02 - nz * t, z: b.z + nz * 0.02 + nx * t, top: yc - Math.sqrt(1.28 * 1.28 - t * t), bot: y + 0.03, y: 0, v: 0, wait: rnd() * 3, gap: 0.5 + rnd() * 1.6 });
    PIT.outs.push([b.x + nx * 0.4, b.z + nz * 0.4]); aLight(b.x, yc + 2.2, b.z, 1, 0.8);
  }
  // machines: sump pumps and settling tanks, on plinths
  for (const [mx, mz, ms, kind] of [[-16, -220, 9, 3], [-16, -196, 9, 5], [-3, -208, 8, 4], [14, -213, 8, 1], [10, -233, 9, 2]]) {
    dBox('plate', mx, y + 0.09, mz, ms * 0.86, 0.18, ms * 0.86, [0.62, 0.63, 0.63]); for (const [sx, sz, w, d] of [[0, 0.46, 0.98, 0.06], [0, -0.46, 0.98, 0.06], [0.46, 0, 0.06, 0.86], [-0.46, 0, 0.06, 0.86]]) dRect('ohaz', mx + (sx - w / 2) * ms, mx + (sx + w / 2) * ms, mz + (sz - d / 2) * ms, mz + (sz + d / 2) * ms, y + 0.02, WHITE, true);
    machine(mx, y + 0.18, mz, ms, rng(4400 + mx * 7 + mz), true, kind);
  }
  for (let i = 0; i < 10; i++) aLight(i % 2 ? x0 + 0.6 : x1 - 0.6, y + 26 + i * 15, z0 + 10 + rnd() * 70, rnd() < 0.8 ? 0 : 2, 1.2);
  // the valve on the east rim: its pipe runs over the edge and down the wall. Opened, the pit fills (PITW, stepPit)
  { const vx = PITV.x, vz = PITV.z, Y = ADECK;
    aCyl(P3(vx, Y, vz), P3(vx, Y + 0.95, vz), 0.3, 0.3, 16, PAL.rust); aCyl(P3(vx, Y + 0.9, vz), P3(vx, Y + 1.02, vz), 0.44, 0.44, 16, PAL.iron); aCyl(P3(vx, Y, vz), P3(vx, Y + 0.08, vz), 0.5, 0.5, 16, PAL.iron);
    aCyl(P3(vx, Y + 0.42, vz), P3(x1 - 0.7, Y + 0.42, vz), 0.26, 0.26, 14, PAL.rust); aCyl(P3(x1 - 0.7, Y + 0.68, vz), P3(x1 - 0.7, Y - 3.2, vz), 0.26, 0.26, 14, PAL.rust); aCyl(P3(x1 - 0.7, Y - 3.2, vz), P3(x1 - 0.7, Y - 3.05, vz), 0.36, 0.36, 14, PAL.iron); }
  // the small door at the foot of the west wall: a framed way through the wall's four metres, a lamp over it, and at its end a lift car
  { const cz = PITD.z, hw = PITD.hw, dh = PITD.h, C = PAL.steel, xa = x0 - 4, xc = xa - 2.8, cw = 1.15, ch = 2.5, t = 0.15;
    for (const sz of [-1, 1]) aBox(x0 + 0.03, y + dh / 2, cz + sz * (hw + 0.06), 0.08, dh, 0.12, PAL.ochre); aBox(x0 + 0.03, y + dh + 0.06, cz, 0.08, 0.12, 2 * hw + 0.24, PAL.ochre);
    { const g = new THREE.BoxGeometry(0.06, 0.16, 1.0); g.translate(x0 + 0.05, y + dh + 0.34, cz); abAdd(g, [5.0, 4.2, 2.6], 0, GLOW2); }
    { const g = new THREE.BoxGeometry(0.5, 0.04, 0.24); g.translate(x0 - 2, y + dh - 0.02, cz); abAdd(g, [3.2, 2.9, 2.2], 0, GLOW2); }
    for (const sz of [-1, 1]) for (const k of [1, 2, 3]) aBox(x0 - k, y + dh / 2, cz + sz * (hw - 0.02), 0.1, dh, 0.04, PAL.iron);   // (ribs along the way through)
    // the car, behind the wall
    aBox((xa + xc) / 2, y - 0.25, cz, xa - xc, 0.5, 2 * cw + 2 * t, PAL.iron); aBox((xa + xc) / 2, y + ch + t / 2, cz, xa - xc, t, 2 * cw + 2 * t, PAL.iron); aBox(xc - t / 2, y + ch / 2, cz, t, ch, 2 * cw + 2 * t, C);
    for (const sz of [-1, 1]) { aBox((xa + xc) / 2, y + ch / 2, cz + sz * (cw + t / 2), xa - xc, ch, t, C); aBox(xa - 0.02, y + ch / 2, cz + sz * (hw + cw + t) / 2, 0.04, ch, cw + t - hw, C); aBox((xa + xc) / 2, y + 1.0, cz + sz * (cw - 0.03), xa - xc - 0.5, 0.05, 0.05, PAL.pale); }
    { const g = new THREE.BoxGeometry(1.0, 0.04, 1.0); g.translate((xa + xc) / 2, y + ch - 0.03, cz); abAdd(g, [4.2, 3.8, 3.0], 0, GLOW2); }
    LSITES.push({ p: P3(MOUTH.x + x0 + 1.8, y + 2.6, MOUTH.z + cz), c: new V3(1.0, 0.85, 0.6), I: 2.6, range: 18, k: 0, d: 0 }, { p: P3(MOUTH.x + xa - 1.2, y + 2.0, MOUTH.z + cz), c: new V3(1.0, 0.9, 0.72), I: 1.6, range: 9, k: 0, d: 0 }); }
  // a rope down the east wall beside the stair (user 2026-12-16): a fast way up and down, climbed like a ladder
  { const rx = x1 - 0.7, rz = -174.9, HEMP = [0.62, 0.5, 0.3];
    aBeam(P3(x1 + 0.5, ADECK, rz), P3(x1 + 0.5, ADECK + 2.3, rz), 0.14, PAL.iron); aBeam(P3(x1 + 0.6, ADECK + 2.3, rz), P3(rx - 0.15, ADECK + 2.3, rz), 0.12, PAL.iron); aBeam(P3(x1 + 0.5, ADECK + 1.2, rz), P3(rx + 0.2, ADECK + 2.25, rz), 0.07, PAL.iron);
    aCyl(P3(rx, y + 0.25, rz), P3(rx, ADECK + 2.3, rz), 0.05, 0.05, 6, HEMP).userData.nc = true;
    for (let ky = y + 1.2; ky < ADECK + 1.5; ky += 3) aCyl(P3(rx, ky - 0.06, rz), P3(rx, ky + 0.06, rz), 0.085, 0.085, 6, HEMP).userData.nc = true;
    aCyl(P3(rx, y + 0.05, rz), P3(rx, y + 0.3, rz), 0.11, 0.07, 8, PAL.iron).userData.nc = true;
    LADDERS.push({ name: 'ROPE', x: rx, z: rz, nx: -1, nz: 0, y0: y, y1: ADECK, tx: x1 + 1.1, tz: rz, fast: true }); }
  // T7: the stair up the east wall, from the bottom to the deep floor
  const t7 = stairTower('T7', x1, -176, 0, -1, -1, 0, y, ADECK, { n: 56, open: { 0: 'e01', 56: '0' } });
  for (let k = 4; k < 56; k += 4) { const ty = y + k * t7.h - 0.24; for (const z of [-176, -183.6]) aBeam(P3(x1 + 0.3, ty, z), P3(x1 - 2.5, ty, z), 0.22, PAL.iron); }
  dRect('ohaz', x1 - 3.4, x1, -176, -175.6, y + 0.02, WHITE, true); dRect('ohaz', x1 - 3.4, x1 - 3.0, -184, -176, y + 0.02, WHITE, true); dRect('ohaz', x1 - 3.4, x1, -184.4, -184, y + 0.02, WHITE, true);
  const fl = (a) => a.map((q) => [q.x, q.y, q.z]);
  WAYS.up = [[29, y, -176.9], ...fl(t7.way).reverse(), [x1 - 0.8, ADECK, -176.75], [x1 + 3, ADECK, -176.75]];
  PATHS.push([P3(22, y, -190), P3(29, y, -176.9)], [P3(29, y, -176.9), P3(x1 - 0.55, y, -176.9)], [P3(x1 - 1.95, ADECK, -176.9), P3(x1 + 3, ADECK, -176.75)]);
  WAYS.safe.push([22, y, -190]);
}
/* ---- the old floors and decks, close to: concrete and plate laid over them (fading out with distance), warning stripes at the edges ---- */
{
  FLOORS.push([23, 127, -78, 0, -30], [AX0, -34, AZN, 0, ADECK], [34, AX1, AZN, 0, ADECK], [-34, 34, -160, 0, ADECK], [-34, 34, AZN, -250, ADECK]);
  for (const [x0, x1, z0, z1, y] of FLOORS) dRect('oconc', x0, x1, z0, z1, y + 0.012, WHITE, true);
  const rot = (cx, cz, hw, hd, ry, y) => { const c = Math.cos(ry), s = Math.sin(ry), q = (u, v) => P3(cx + u * c + v * s, y, cz - u * s + v * c); dFlat('oplate', q(-hw, hd), q(hw, hd), q(hw, -hd), q(-hw, -hd), WHITE, true); };
  for (const t of TDECKS) rot(t[0], t[1], t[2], t[3], t[4], t[5] + 0.012);
  const zc = STAIR.zc;
  for (const [x0, x1, z0, z1, y] of [[-3.2, 3.2, -5.2, 0, 0], [-0.85, 0.85, CAT_Z, -5.2, 0], [3, 52, -2.6, -0.8, 0], [52, 60, -8.4, -0.8, 0], [STAIR.x1, -3.2, zc - 0.8, zc + 0.8, 0], [TK.x1 - TK.t, STAIR.x0, zc - 1, zc + 1, TK.rim]]) dRect('oplate', x0, x1, z0, z1, y + 0.012, WHITE, true);
  rot(0, GP.zx, 2.8, 3.3, -GP.th + Math.PI / 2, 0.012);
  { const g = new THREE.CircleGeometry(5, 28); g.rotateX(-Math.PI / 2); g.translate(VP.x, 0.012, VP.z); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i)); dAdd('oplate', g, WHITE, true); }
  // the top of the great pipe, where you walk: plate welded along its crest
  { const lat = new V3(-GP.dir.z, 0, GP.dir.x), N = 6, hw = 1.25, pt = (s, a) => GP.a.clone().addScaledVector(GP.dir, s).addScaledVector(lat, Math.sin(a) * (GP.r + 0.014)).add(P3(0, Math.cos(a) * (GP.r + 0.014), 0));
    for (let s = GP.s0 - 1; s < GP.s1 - 4; s += 3) for (let j = 0; j < N; j++) { const a0 = (j / N - 0.5) * 2 * hw / GP.r, a1 = ((j + 1) / N - 0.5) * 2 * hw / GP.r, uvf = (p) => [p.clone().sub(GP.a).dot(lat) * 1.02, p.clone().sub(GP.a).dot(GP.dir)];
      const a = pt(s, a0), b = pt(s, a1), c = pt(s + 3, a1), e = pt(s + 3, a0), up = new V3().subVectors(b, a).cross(new V3().subVectors(e, a)).y > 0; if (up) dFlat('oplate', a, b, c, e, WHITE, true, uvf); else dFlat('oplate', a, e, c, b, WHITE, true, uvf); } }
  // stripes: the machine floor's open west edge and along its north rail, round the middle floor, round the pit
  const hz = (x0, x1, z0, z1, y) => dRect('ohaz', x0, x1, z0, z1, y + 0.02, WHITE, true);
  hz(23, 23.6, -78, 0, -30); hz(23.6, 127, -77.4, -76.9, -30); hz(8, 112, -152, -151.4, -82); hz(8, 112, -86.6, -86, -82); hz(8, 8.6, -151.4, -86.6, -82);
  hz(-34.9, 34.9, -159.9, -159.0, ADECK); hz(-34.9, 34.9, -251, -250.1, ADECK); hz(34, 34.9, -250.1, -159.9, ADECK); hz(-34.9, -34, -250.1, -159.9, ADECK);
  // the moving parts, to bump into: the two wheels, the rams; and a stop inside the outfall
  { const g = new THREE.CylinderGeometry(5.95, 5.95, 1.3, 16); g.rotateX(Math.PI / 2); g.translate(100, -22.8, -66.5); COL.push(g); const g2 = new THREE.CylinderGeometry(16.3, 16.3, 3.2, 20); g2.rotateZ(Math.PI / 2); g2.translate(94.5, 22, -158); COL.push(g2);
    for (const z of [-112, -128]) { const g3 = new THREE.CylinderGeometry(2.6, 2.6, 48, 10); g3.translate(-62, 99, z); COL.push(g3); }
    const g4 = new THREE.CircleGeometry(OUT.R + 0.5, 12); g4.rotateY(Math.PI); g4.translate(OUT.x, OUT.yc, 0.25); g4.userData.thin = true; COL.push(g4); }
}

/* ---- high up: the deck you come out on from the Shepherd's light gate, the walk along the high main, the control room, the pads ---- */
// (abyss space) The main at y 190 runs east from the tower you arrive on to the far wall. A ladder goes from the deck's edge down to a
// platform on it, a plate walk follows its crest to a control room, and by the room six arms (walks and pipes on turntables: see the
// arms further on) can be turned from the console to make a way down to the next tower's floor. Round tank tops hang off the main.
const HI = { arr: P3(-63.12, 206.92, -126.72), yaw: -1.844, pitch: -0.27, wy: 0, ry: 0, room: { x0: 64, x1: 73, z0: 0, z1: 0 }, con: null, panel: null, cam: null, look: null, door: P3(-68.2, 210.32, -126.72), perch: [], pads: [], stages: [] };
const hiAxis = (x) => { for (let i = 1; i < HPM.length; i++) if (x <= HPM[i].x || i === HPM.length - 1) { const a = HPM[i - 1], b = HPM[i]; return new V3().lerpVectors(a, b, (x - a.x) / (b.x - a.x)); } return HPM[0].clone(); };
// a plate walk along the crest of a pipe (as crestWalk, without lamps); gN, gS: gaps in the north and south rails, in metres from A
function hiWalk(A, B, r, s0, s1, off, hw, gN = [], gS = []) {
  const d = new V3().subVectors(B, A).normalize(), lat = new V3(-d.z, 0, d.x).normalize(), nu = new V3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const pt = (s, u) => A.clone().addScaledVector(d, s).addScaledVector(nu, r + off).addScaledVector(lat, u), uvf = (p) => [p.clone().sub(A).dot(lat), p.clone().sub(A).dot(d)];
  const n = Math.ceil((s1 - s0) / 2.5);
  for (let i = 0; i < n; i++) { const sa = lerp(s0, s1, i / n), sb = lerp(s0, s1, (i + 1) / n), a = pt(sa, -hw), b = pt(sa, hw), c = pt(sb, hw), e = pt(sb, -hw), up = new V3().subVectors(b, a).cross(new V3().subVectors(e, a)).y > 0;
    if (up) dFlat('plate', a, b, c, e, WHITE, false, uvf); else dFlat('plate', a, e, c, b, WHITE, false, uvf);
    for (const u of [-hw * 0.8, hw * 0.8]) dBeam('paint', pt(sa, u).addScaledVector(nu, -0.02), pt(sa, u).addScaledVector(nu, -off - 0.1), 0.07, C_ST, true);
    dBeam('paint', pt(sa, -hw).addScaledVector(nu, -0.05), pt(sa, hw).addScaledVector(nu, -0.05), 0.07, C_ST, true); }
  for (const [u, gaps] of [[-hw, gN], [hw, gS]]) { dBeam('paint', pt(s0, u).addScaledVector(nu, -0.05), pt(s1, u).addScaledVector(nu, -0.05), 0.07, C_ST, true); railGaps(pt(s0, u), pt(s1, u), gaps.map((g) => [g[0] - s0, g[1] - s0])); }
  PATHS.push([pt(s0, 0), pt(s1, 0)]);
  return pt;
}
{
  const [A0, A1, A2, A3] = HPM, R4 = 4.2, OFF = 0.85, dy = HI.arr.y;
  const wy = HI.wy = A0.y + R4 + OFF, ry = HI.ry = Math.round((A2.y + R4 + OFF) * 100) / 100, zc = A2.z, RM = HI.room; RM.z0 = zc - 4; RM.z1 = zc + 4;
  // the walk: three runs, from under the deck's edge to the room's door
  const sA = -56.7 - A0.x;   // (the riser the main starts from stands in the way west of this)
  { const pt = hiWalk(A0, A1, R4, sA, A0.distanceTo(A1) + 0.2, OFF, 0.65, [[sA, sA + 1.5]]); dRail(pt(sA, -0.65), pt(sA, 0.65)); }
  hiWalk(A1, A2, R4, 0, A1.distanceTo(A2) + 0.2, OFF, 0.65);
  hiWalk(A2, A3, R4, 0, RM.x0 - A2.x, OFF, 0.65, [[57.4 - A2.x, 60.6 - A2.x]]);
  // the platform at the pipe's end, and the ladder up to the deck
  gang(-62.7, -55.2, -127.3, A0.z - 0.65, wy, 'nwes', { s: [[6, 7.5]] });
  for (const x of [-62.6, -58.9, -55.3]) aBeam(P3(x, wy - 0.15, -127.2), P3(x, A0.y + 0.6, A0.z - 4.05), 0.14, PAL.iron);
  ladder('L5', -62.03, -125.4, wy, dy, 1, 0, { off: 0.3 });
  for (const s of [-0.24, 0.24]) aBeam(P3(-62.2, dy - 0.3, -125.4 + s), P3(-62.2, dy - 1.1, -125.4 + s), 0.08, PAL.iron);
  // the light gate you came through, in the wall behind: it stands open on this side (user 2026-12-16), a round frame full of light; walk into
  // it and you are back behind the Shepherd's round door (stepGate)
  { const c = HI.door, R = 3.0, k = R / 8.6;
    aCyl(P3(c.x - 0.05, c.y, c.z), P3(c.x + 0.1, c.y, c.z), R + 0.95, R + 0.95, 8, PAL.steel);
    aTorus(P3(c.x + 0.3, c.y, c.z), P3(1, 0, 0), R + 0.2, 0.34, PAL.iron, 32);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.2832; aBox(c.x + 0.2, c.y + Math.sin(a) * (R + 0.62), c.z + Math.cos(a) * (R + 0.62), 0.3, 0.36, 0.36, PAL.black); }
    aBox(c.x + 0.7, dy + 0.14, c.z, 1.4, 0.28, 4.6, PAL.conc);
    LSITES.push({ p: P3(MOUTH.x + c.x + 2.4, c.y - 0.6, MOUTH.z + c.z), c: new V3(1.0, 0.93, 0.8), I: 2.2, range: 15, k: 0, d: 0 }); }
  // round tank tops hung off the main on arms: where the chimney things sit
  for (const [x, sg] of [[-50, 1], [-30, -1], [-6, 1], [16, -1], [38, 1]]) {
    const c = hiAxis(x), pz = c.z + sg * 11, top = Math.round((c.y + 7.4) * 10) / 10, r = 2.3;
    aCyl(P3(x, top - 2.8, pz), P3(x, top - 0.16, pz), r, r, 20, PAL.blue, false, 0.4); aCyl(P3(x, top - 0.18, pz), P3(x, top, pz), r * 1.04, r * 1.04, 20, [0.2, 0.15, 0.12]);
    aCyl(P3(x, top - 1.9, pz), P3(x, top - 1.72, pz), r * 1.05, r * 1.05, 20, PAL.iron); aDome(x, top - 2.8, pz, r, PAL.blue, 14, 0.4, true);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + 0.4 + x; aBox(x + Math.cos(a) * r, top - 0.02, pz + Math.sin(a) * r, 1.3, 0.1, 0.36, PAL.iron, -a).userData.nc = true; }
    aBeam(P3(x, c.y + 1.2, c.z + sg * 3.7), P3(x, top - 2.5, pz - sg * 0.6), 0.55, PAL.iron); aBeam(P3(x, c.y - 3.0, c.z + sg * 2.7), P3(x, top - 2.9, pz - sg * 1.3), 0.38, PAL.iron);
    mTankV(x + 2.9, top - 3.0, pz + sg * 0.6, 0.7, 2.0, PAL.pale, false);
    HI.perch.push(P3(x, top, pz));
  }
  // the control room, astride the main where the walk ends
  { const x0 = RM.x0, x1 = RM.x1, z0 = RM.z0, z1 = RM.z1, xm = (x0 + x1) / 2, C_RM = [0.15, 0.19, 0.21], t = 0.12;
    const wl = (xa, xb, za, zb, ya, yb, col = C_RM) => dBox('paint', (xa + xb) / 2, ry + (ya + yb) / 2, (za + zb) / 2, xb - xa, yb - ya, zb - za, col);
    dBox('plate', xm, ry - 0.05, zc, x1 - x0, 0.1, z1 - z0, WHITE); dBox('paint', xm, ry + 3.07, zc, x1 - x0 + 0.5, 0.14, z1 - z0 + 0.5, C_DRK);
    for (const x of [x0 + 1.8, x1 - 1.8]) { aBox(x, ry - 0.5, zc, 0.4, 0.8, z1 - z0 + 0.2, PAL.iron); for (const s of [-1, 1]) aBeam(P3(x, ry - 0.7, zc + s * 3.95), P3(x, A2.y - 1.6, zc + s * 3.85), 0.3, PAL.iron); }
    // west: the door
    wl(x0, x0 + t, z0, zc - 0.7, 0, 3); wl(x0, x0 + t, zc + 0.7, z1, 0, 3); wl(x0, x0 + t, zc - 0.7, zc + 0.7, 2.15, 3);
    for (const s of [-0.76, 0.76]) dBox('paint', x0 - 0.02, ry + 1.08, zc + s, 0.2, 2.16, 0.1, C_YEL, 0, true);
    // north, east and south: a band of windows
    wl(x0, x1, z0, z0 + t, 0, 1.0); wl(x0, x1, z0, z0 + t, 2.3, 3); for (const x of [x0 + 0.06, x0 + 2.3, xm, x1 - 2.3, x1 - 0.06]) wl(x - 0.06, x + 0.06, z0, z0 + t, 1.0, 2.3, C_DRK);
    wl(x1 - t, x1, z0, z1, 0, 1.0); wl(x1 - t, x1, z0, z1, 2.3, 3); for (const z of [z0 + 0.06, zc - 1.4, zc + 1.4, z1 - 0.06]) wl(x1 - t, x1, z - 0.06, z + 0.06, 1.0, 2.3, C_DRK);
    wl(x0, x0 + 1.6, z1 - t, z1, 0, 3); wl(x1 - 1.6, x1, z1 - t, z1, 0, 3); wl(x0 + 1.6, x1 - 1.6, z1 - t, z1, 0, 1.0); wl(x0 + 1.6, x1 - 1.6, z1 - t, z1, 2.3, 3); wl(xm - 0.06, xm + 0.06, z1 - t, z1, 1.0, 2.3, C_DRK);
    // the console's desk under the north windows, a dark screen over them, a locker, a lamp
    dBox('paint', xm, ry + 0.45, z0 + 0.62, 2.9, 0.9, 0.92, C_ST); dBox('paint', xm, ry + 0.915, z0 + 0.62, 3.0, 0.05, 1.0, C_DRK, 0, true);
    dBox('paint', xm, ry + 2.64, z0 + 0.26, 1.5, 0.6, 0.12, C_DRK, 0, true); { const g = new THREE.PlaneGeometry(1.36, 0.46); g.translate(xm, ry + 2.64, z0 + 0.33); abAdd(g, [0.35, 0.7, 1.0], 0, GLOW2); }
    dBox('paint', x1 - 0.5, ry + 1.0, z1 - 0.9, 0.7, 2.0, 1.3, C_GRN); dBox('paint', x0 + 0.5, ry + 0.4, z1 - 0.8, 0.7, 0.8, 1.1, C_GRY);
    dLamp(xm, ry + 3.0, zc + 0.8, false, 0.9);
    pFlange(P3(x1 - 1.5, ry + 3.16, zc), P3(0, 1, 0), 0.3, C_DRK); dCyl('paint', P3(x1 - 1.5, ry + 3.1, zc), P3(x1 - 1.5, ry + 4.2, zc), 0.22, 0.22, 10, C_GRY);
    HI.con = P3(xm, ry, z0 + 1.62); HI.panel = P3(xm, ry + 0.94, z0 + 0.62);
    PATHS.push([P3(x0 - 2, ry, zc), P3(xm, ry, zc)], [P3(xm, ry, zc), HI.con]);
  }
  // the camera over the arms, on a mast and a boom
  { const mz = zc + 1.9; aBeam(P3(55, ry - 0.8, mz), P3(55, 223, mz), 0.3, PAL.iron); aBeam(P3(55, 222.85, mz + 0.4), P3(55, 222.85, -135), 0.24, PAL.iron); aBeam(P3(55, 216, mz), P3(55, 222.7, -130), 0.1, PAL.iron).userData.nc = true;
    aBox(55, 222.35, -134.6, 0.5, 0.5, 0.9, PAL.black); aLight(55, 222.0, -134.6, 2, 0.8);
    HI.cam = P3(55, 221.9, -134.6); HI.look = P3(71, 186, -147.5); }
  // the pads the arms turn on: the first a balcony off the walk, the others on columns off a lattice girder hung under the main, the last the next tower's floor
  { const tw = TOWERS.find((t) => Math.abs(t.x - 119.8) < 1.5 && t.y1 > 178 && t.y1 < 184), fy = tw ? tw.y1 : 181.1, gy = 177.2, gz = -166, gx = 60;
    const P = HI.pads; P.push(P3(59, ry, zc - 6.6), P3(66, ry - 1.73, -141), P3(55, ry - 3.48, -150), P3(66, ry - 5.23, -159.5), P3(77, ry - 6.98, -167.5), P3(84, ry - 8.73, -157), P3(91.5, fy, -145.4));   // (clear of the riser on that floor)
    gang(57.4, 60.6, zc - 8.4, zc - 0.65, ry); for (const x of [57.44, 60.56]) { dRail(P3(x, ry, zc - 0.65), P3(x, ry, zc - 4.4)); aBeam(P3(x, ry - 0.2, zc - 8.3), P3(x, A2.y - 0.4, zc - 4.15), 0.16, PAL.iron); }
    aTruss(P3(gx, gy, zc - 4.7), P3(gx, gy, gz - 1.1), 2.2, 2.2, PAL.black, 0.2); aTruss(P3(gx - 1.1, gy, gz), P3(93, gy, gz), 2.2, 2.2, PAL.black, 0.2);
    for (const s of [-1.1, 1.1]) aBeam(P3(gx + s, gy + 2.2, zc - 4.9), P3(gx + s, A2.y - 0.6, zc - 4.1), 0.22, PAL.iron);
    aBeam(P3(93, gy + 0.3, gz), P3(98, gy - 5.5, gz), 0.4, PAL.iron);
    for (let i = 1; i < 6; i++) { const p = P[i];
      const f = Math.abs(p.z - gz) < Math.abs(p.x - gx) && p.x > gx ? P3(clamp(p.x, gx, 92), gy + 1.1, gz) : P3(gx, gy + 1.1, clamp(p.z, gz, zc - 5));
      if (Math.hypot(f.x - p.x, f.z - p.z) > 0.5) { aBeam(f, P3(p.x, gy + 1.1, p.z), 0.36, PAL.iron); aBeam(P3(f.x, gy + 2.2, f.z), P3(p.x, lerp(gy + 2.2, p.y, 0.6), p.z), 0.2, PAL.iron); }
      aCyl(P3(p.x, gy + 0.7, p.z), P3(p.x, p.y - 0.16, p.z), 0.3, 0.3, 10, PAL.steel); aCyl(P3(p.x, p.y - 0.5, p.z), P3(p.x, p.y - 0.16, p.z), 0.45, 1.1, 12, PAL.iron);
      aCyl(P3(p.x, p.y - 0.16, p.z), P3(p.x, p.y, p.z), 1.5, 1.5, 24, PAL.steel); }
    for (let i = 0; i < 6; i++) aTorus(P3(P[i].x, P[i].y + 0.015, P[i].z), P3(0, 1, 0), 1.42, 0.05, PAL.ochre, 28).userData.nc = true;
    dRect('haz', 89.8, 93.2, -147.0, -143.8, fy + 0.015, WHITE, true);
  }
  // further down (see the arms): four more sets off the tower's west side, floor to floor, and a fifth across to the machine floor.
  // Each: pads on columns off a lattice girder out of the tower's face, a landing against the face, a ladder down to the next floor.
  { const P = HI.pads, twr = (y) => TOWERS.find((t) => Math.abs(t.x - 120.5) < 4 && Math.abs(t.z + 159) < 5 && Math.abs(t.y1 - y) < 2), F = [181, 134, 70, 23, -27].map(twr), fy = F.map((t) => t.y1), xf = F.map((t) => t.x - t.tw / 2), ST = HI.stages;
    ST.push({ pads: P, kinds: ['walk', 'pipe', 'walk', 'pipe', 'walk', 'pipe'], way: [[89.7, -150], [89.7, -158]] });
    const ring = (p) => { aTorus(P3(p.x, p.y + 0.015, p.z), P3(0, 1, 0), 1.42, 0.05, PAL.ochre, 28).userData.nc = true; };
    const mark = (p) => { ring(p); dRect('haz', p.x - 1.4, p.x + 1.4, p.z - 1.4, p.z + 1.4, p.y + 0.016, WHITE, true); };
    const head = (p) => { aCyl(P3(p.x, p.y - 0.5, p.z), P3(p.x, p.y - 0.16, p.z), 0.45, 1.1, 12, PAL.iron); aCyl(P3(p.x, p.y - 0.16, p.z), P3(p.x, p.y, p.z), 1.5, 1.5, 24, PAL.steel); ring(p); };
    // a pad on a column off the nearest of the girders ([x0, z0, x1, z1] each, their foot at gy)
    const post = (p, gy, G) => { let f = null; for (const [x0, z0, x1, z1] of G) { const ex = x1 - x0, ez = z1 - z0, t = clamp(((p.x - x0) * ex + (p.z - z0) * ez) / (ex * ex + ez * ez), 0, 1), q = P3(x0 + ex * t, gy + 1.1, z0 + ez * t); if (!f || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(f.x - p.x, f.z - p.z)) f = q; }
      if (Math.hypot(f.x - p.x, f.z - p.z) > 0.5) { aBeam(f, P3(p.x, gy + 1.1, p.z), 0.36, PAL.iron); aBeam(P3(f.x, gy + 2.2, f.z), P3(p.x, lerp(gy + 2.2, p.y, 0.5), p.z), 0.2, PAL.iron); }
      aCyl(P3(p.x, gy + 0.7, p.z), P3(p.x, p.y - 0.16, p.z), 0.3, 0.3, 10, PAL.steel); head(p); };
    const girder = (x0, x1, gy, gz) => { aTruss(P3(x1, gy, gz), P3(x0, gy, gz), 2.2, 2.2, PAL.black, 0.2); for (const s of [-1.1, 1.1]) aBeam(P3(x1, gy - 9, gz + s), P3(lerp(x1, x0, 0.6), gy, gz + s), 0.3, PAL.iron); };
    // the rails a sliding walk runs on, across both its pads
    const runway = (a, b) => { const l = new V3(b.z - a.z, 0, a.x - b.x).normalize(); for (const p of [a, b]) { const q = P3(p.x, p.y - 0.3, p.z); aBeam(q.clone().addScaledVector(l, -9.4), q.clone().addScaledVector(l, 9.4), 0.26, PAL.iron); for (const s of [-1, 1]) aBeam(P3(p.x, p.y - 3.4, p.z), q.clone().addScaledVector(l, s * 5), 0.14, PAL.iron); } };
    // a landing against the face (x1), a ladder off its west edge at lz down to yb, the last arm coming in at az
    const land = (name, x0, x1, z0, z1, y, lz, az, yb) => { gang(x0, x1, z0, z1, y, 'nsw', { w: [[lz - z0 - 0.45, lz - z0 + 0.45], [az - z0 - 1.0, az - z0 + 1.0]] });
      for (const z of [z0 + 0.25, z1 - 0.25]) { aBeam(P3(x0 + 0.1, y - 0.22, z), P3(x1, y - 0.22, z), 0.18, PAL.iron); aBeam(P3(x0 + 0.2, y - 0.3, z), P3(x1, y - 2.4, z), 0.14, PAL.iron); }
      ladder(name, x0, lz, yb, y, -1, 0, { off: x1 - x0 }); };
    // 2: from the floor the first arms reach (181) to the next (134), at the tower's north-west corner
    { const y = fy[0], S = { pads: [P3(90.3, y, -187), P3(80, y - 2.6, -191.5), P3(72, y - 5.2, -183.5), P3(82.5, y - 7.9, -178), P3(95.9, y - 10.6, -182.3)], kinds: ['walk', 'pipe', 'draw', 'walk'], way: [[95.15, -172], [95.15, -164]] }, Q = S.pads, gy = y - 17.6;
      mark(Q[0]); girder(70.5, xf[0], gy, -182); for (let i = 1; i < 4; i++) post(Q[i], gy, [[70.5, -182, xf[0], -182]]);
      land('H2', 95.4, xf[0], -183.5, -178.9, Q[4].y, -179.7, Q[4].z, fy[1]); S.lad = [[96.4, -179.7, -1, 0]]; ST.push(S); }
    // 3: 134 to 70, at the south-west corner
    { const y = fy[1], S = { pads: [P3(91.4, y, -158.5), P3(80, y - 3, -163), P3(69, y - 6, -157), P3(71.5, y - 9, -145), P3(82, y - 12, -139.5), P3(94.5, y - 15, -137)], kinds: ['walk', 'pipe', 'slide', 'walk', 'pipe'], way: [] }, Q = S.pads, gy = y - 21.7;
      mark(Q[0]); girder(67, xf[1] - 1.7, gy, -158); aTruss(P3(76, gy, -156.9), P3(76, gy, -137.5), 2.2, 2.2, PAL.black, 0.2); for (let i = 1; i < 5; i++) post(Q[i], gy, [[67, -158, xf[1], -158], [76, -158, 76, -137.5]]); runway(Q[2], Q[3]);
      land('H3', 94, xf[1], -138.4, -133, Q[5].y, -134, Q[5].z, fy[2]); dRail(P3(92.25, fy[2], -136.4), P3(92.25, fy[2], -131.6)); S.lad = [[95, -134, -1, 0]]; ST.push(S); }
    // 4: 70 to 23; the landing has a narrow end, clear of the great wheel under it, and the ladder comes down on a deck built out from the floor
    { const y = fy[2], S = { pads: [P3(93.9, y, -139.5), P3(83.5, y - 2.9, -133), P3(72.5, y - 5.8, -138.5), P3(82, y - 8.7, -146.5), P3(95.1, y - 11.6, -144)], kinds: ['walk', 'draw', 'pipe', 'walk'], way: [] }, Q = S.pads, gy = y - 18.4, py = Q[4].y, x1 = xf[2];
      mark(Q[0]); girder(71, x1, gy, -144); for (let i = 1; i < 4; i++) post(Q[i], gy, [[71, -144, x1, -144]]);
      gang(94.6, x1, -146, -141.2, py, 'nw', { w: [[1, 3]] }); dRail(P3(94.6, py, -141.24), P3(96, py, -141.24)); gang(96, x1, -141.2, -139.2, py, 's'); dRail(P3(96.04, py, -141.2), P3(96.04, py, -140.65)); dRail(P3(96.04, py, -139.75), P3(96.04, py, -139.2));
      for (const z of [-145.75, -141.45]) { aBeam(P3(94.7, py - 0.22, z), P3(x1, py - 0.22, z), 0.18, PAL.iron); aBeam(P3(94.8, py - 0.3, z), P3(x1, py - 2.4, z), 0.14, PAL.iron); }
      ladder('H4', 96, -140.2, fy[3], py, -1, 0, { off: x1 - 96 }); S.lad = [[96.5, -140.2, -1, 0]]; ST.push(S); }
    // 5: 23 down to the bed of the great wheel (5.5), and a ladder off its south end to the floor at -27
    { const y = fy[3], S = { pads: [P3(92.4, y, -138.2), P3(82.5, y - 4.35, -131.5), P3(72.5, y - 8.7, -138.5), P3(82.5, y - 13.05, -146.5), P3(95.6, 5.5, -141.5)], kinds: ['walk', 'slide', 'pipe', 'walk'], way: [[99.6, -137.4], [99.6, -129.5]] }, Q = S.pads, gy = 0.15;
      gang(90.6, 94.95, -140.9, -135.9, y + 0.012); for (const z of [-140.6, -138.4, -136.2]) aBeam(P3(90.7, y - 0.25, z), P3(94.9, y - 1.0, z), 0.3, PAL.iron); ring(Q[0]);
      girder(68.5, xf[3], gy, -142.5); for (let i = 1; i < 4; i++) post(Q[i], gy, [[68.5, -142.5, xf[3], -142.5]]); runway(Q[1], Q[2]); ring(Q[4]);
      ladder('H5', 97, -137.97, fy[4], 5.5, 0, 1); S.lad = [[97, -138.8, 0, 1]]; ST.push(S); }
    // 6: from the floor at -27 south across the gap to a gangway off the machine floor's north edge; the pads stand on columns from the middle floor
    { const y = fy[4], S = { pads: [P3(97, y, -127.3), P3(101.5, -27.9, -116.5), P3(95, -28.6, -106), P3(99.5, -29.3, -95.5), P3(93.5, -30, -85.3)], kinds: ['walk', 'slide', 'pipe', 'walk'], way: [[93.5, -75.5]] }, Q = S.pads;
      mark(Q[0]); for (let i = 1; i < 4; i++) { const p = Q[i]; aCyl(P3(p.x, -82, p.z), P3(p.x, p.y - 0.16, p.z), 0.42, 0.42, 12, PAL.steel); aCyl(P3(p.x, -82, p.z), P3(p.x, -81.6, p.z), 1.0, 1.0, 12, PAL.iron); head(p); } runway(Q[1], Q[2]);
      gang(91.8, 95.2, -87.2, -83.4, -30); gang(92.6, 94.4, -83.4, -78, -30, 'we'); ring(Q[4]);
      for (const x of [92, 95]) aBeam(P3(x, -30.2, -87), P3(x, -31.8, -78.1), 0.24, PAL.iron);
      PATHS.push([P3(93.5, -30, -85.3), P3(93.5, -30, -75.5)]); ST.push(S); }
    // the ways between them, on the floors
    for (let k = 0; k < ST.length - 1; k++) { const S = ST[k], e = S.pads[S.pads.length - 1], n = ST[k + 1].pads[0]; let a = P3(e.x, n.y, e.z); for (const w of S.way.concat([[n.x, n.z]])) { const b = P3(w[0], n.y, w[1]); PATHS.push([a, b]); a = b; } }
  }
}

/* ---- join it all ---- */
let abyssTris = 0;
{
  const g1 = mergeGeometries(AB, false); abyssTris = g1.index.count / 3; AG.add(new THREE.Mesh(g1, abyssMat));
  AG.add(new THREE.Mesh(mergeGeometries(ABG, false), abyssMat2)); AG.add(new THREE.Mesh(mergeGeometries(ABG.glow, false), glowMat));
}

/* ---- what stops you out here: every solid thing above, as triangles in a tree (never drawn). Cables, rungs and trim are left out. ---- */
function colTree(lists) {
  let nv = 0, ni = 0; const use = [];
  for (const g of lists) { if (g.userData.nc) continue; g.computeBoundingBox(); const b = g.boundingBox; if (Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) < 0.3) continue; use.push(g); nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
  for (const g of use) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { pos[(vo + i) * 3] = p.getX(i); pos[(vo + i) * 3 + 1] = p.getY(i); pos[(vo + i) * 3 + 2] = p.getZ(i); }
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo; io += a.length; } else { for (let i = 0; i < p.count; i++) idx[io + i] = vo + i; io += p.count; } vo += p.count; }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setIndex(new THREE.BufferAttribute(idx, 1));
  return new MeshBVH(cg, { maxLeafTris: 8 });
}
const _ray = new THREE.Ray();
function abRay(x, y, z, dx, dy, dz, far, side = THREE.FrontSide) {
  _ray.origin.set(x, y, z); _ray.direction.set(dx, dy, dz); let best = null;
  for (const b of ABY.bvh) { const h = b.raycastFirst(_ray, side, 0, far); if (h && (!best || h.distance < best.distance)) best = h; }
  return best;
}
const ABY = { bvh: [], Line3: THREE.Line3, thin: null, rail: null, dyn: null, dynRail: null, last: { x: 1e9, y: 0, z: 1e9 }, tris: 0, on: false, fallTop: 0, lad: null, ladCool: 0, auto: null, slideT: 0, dip: 0, chk: false, hint: null, air: 0, falls: 0 };
{
  // rails stop the body but are not ground: nobody stands on a hand rail
  const solid = [], thin = [], rails = [], sort = (g) => (g.userData.rail ? rails : g.userData.thin ? thin : solid).push(g); for (const g of AB) sort(g); for (const g of ABG) thin.push(g);
  for (const k in DK) for (const g of DK[k]) sort(g); for (const g of COL) sort(g);
  ABY.rail = colTree(rails); const t = colTree(solid); ABY.thin = colTree(thin); ABY.bvh.push(t, ABY.thin); ABY.tris = t.geometry.index.count / 3 + ABY.thin.geometry.index.count / 3;
  AB.forEach((g) => g.dispose()); AB.length = 0;
}
/* ---- the arms: walks and pipes on turntables, turned from the control room's console ---- */
// Six by the control room, then set under set down the tower's west side and across to the machine floor (HI.stages). A walk or a pipe
// turns right round on its pad (yaw, no stop) and tips 80 degrees either way at a hinge out at the pad's rim (pitch); a draw only tips; a
// slide runs sideways on two rails. Some have a section that slides out to make them longer (the first walk and the pipes of each set).
// The giant pipes of the abyss themselves (CUTSEL: the longest straight run of each) can be cut in the middle: each half then turns and
// tips about its fixed end. Some of the platforms on the walls (LIFTSEL) ride up and down. All move smoothly. What stops you is one small tree of their triangles, moved with them (ABY.dyn,
// ABY.dynRail). Turned right, each arm reaches the next pad and the last of a set its landing.
// The console: E by it. The picture splits: above, a camera; below, the console. Nothing taken: W A S D and the mouse fly the camera
// (Space up, C down, Shift faster), the wheel picks an arm or a long pipe (it lights up, and the camera goes to it if it is out of sight).
// Enter cuts a long pipe still whole; else it takes the arm, then W A S D and the mouse move it, the wheel or R and F make it longer or
// shorter, Enter lets it go. E or Esc leaves. A legend at the top left shows the keys. Kept in SCF_SAVE sewerPipes (see armsLoad).
const ARMS = [], PIPES = [], CON = { on: false, sel: 0, grab: false, dial: 0, btn: 0, jx: 0, jy: 0, mx: 0, my: 0, wheelAt: 0, prompt: false, cam: null, pcam: null, parts: null, cyaw: 0, cpit: 0, vel: new V3(), fly: null, moved: false, order: [], fx: null, ui: null, uiKey: '' };
const HULL = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(1, 0.62, 0.12) }, uW: { value: 0.075 } }, side: THREE.BackSide,
  vertexShader: 'uniform float uW; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uW, 1.0); }', fragmentShader: 'uniform vec3 uCol; void main() { gl_FragColor = vec4(uCol, 1.0); }' });
const TINT = new THREE.MeshBasicMaterial({ color: 0xff9a22, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
function hiPart(build, mat) { const sv = AB.length; build(); const list = AB.splice(sv), m = new THREE.Mesh(mergeGeometries(list, false), mat || abyssMat); list.forEach((q) => q.dispose()); return m; }
// An arm is three nested parts: its mount (turns), the span hinged on it (tips), and for some a section that slides out of the span.
// A walk's hinge is out at the pad's rim and a pipe's past it, so that both tip 80 degrees either way clear of the pad, and turn right round.
// ARMH: how far out the hinge is. A span tips all the way round, up over the top and down under (no dead cone about the vertical; user 2026-12-16). A draw and a slide keep their hinge at the pad's middle.
const ARMH = { walk: 1.7, pipe: 2.25 }, PMAX = 1.4, TAU = Math.PI * 2, ARMN = { walk: 'Walkway', pipe: 'Pipe', draw: 'Drawbridge', slide: 'Slide', cut: 'Pipe half', lift: 'Platform' };
const armRaw = (list) => { let nv = 0, ni = 0; for (const q of list) { nv += q.attributes.position.count; ni += q.index.count; } const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
  for (const q of list) { pos.set(q.attributes.position.array, vo * 3); const ia = q.index.array; for (let j = 0; j < ia.length; j++) idx[io + j] = ia[j] + vo; io += ia.length; vo += q.attributes.position.count; } return { pos, idx, vo: 0 }; };
// one part of an arm: drawn under its node, with what stops you there and its glow (lv 0 mount, 1 span, 2 sliding section, 3 a pipe not yet cut)
function armPart(a, node, lv, groups) {
  const solid = [], rails = [], all = [];
  for (const [list, mat] of groups) { if (!list.length) continue; node.add(new THREE.Mesh(mergeGeometries(list, false), mat)); for (const q of list) { all.push(q); if (!q.userData.nc) (q.userData.rail ? rails : solid).push(q); } }
  if (!all.length) return null;
  const bare = (q) => { const c = new THREE.BufferGeometry(); c.setAttribute('position', q.attributes.position); c.setAttribute('normal', q.attributes.normal); c.setIndex(q.index); return c; };
  const hg = mergeGeometries(all.map(bare), false), hull = new THREE.Mesh(hg, HULL), tint = new THREE.Mesh(hg, TINT); hull.visible = tint.visible = false; node.add(hull, tint);
  const p = { lv, solid: armRaw(solid), rails: armRaw(rails), hl: [hull, tint] }; a.parts.push(p); all.forEach((q) => q.dispose()); return p;
}
// Which arms of each set are found turned away; the rest already reach the next pad (user 2026-12-22: the first set leaves one to practise on, the others two).
const OPENARM = [[0], [2, 3], [1, 2], [2, 3], [0, 2], [1, 3]];
{
  const OFFS = [[0.95, 0.2], [-1.2, -0.14], [0.7, 0.26], [-1.45, 0.17], [1.05, -0.2], [-0.8, 0.24]], MAG = [0.9, 1.3, 0.75, 1.15, 1.4];
  const dl = (fn) => { const L = mkLists(), keep = DT; DT = L; fn(); DT = keep; return Object.keys(L).map((k) => [L[k], DM[k]]); };
  HI.stages.forEach((S, st) => { const P = S.pads; S.c = P.reduce((c, p) => c.addScaledVector(p, 1 / P.length), new V3());
    for (let j = 0; j < P.length - 1; j++) {
      const i = ARMS.length, a = P[j], b = P[j + 1], kind = S.kinds[j], dx = b.x - a.x, dz = b.z - a.z, dh = Math.hypot(dx, dz), h = ARMH[kind] || 0, pipe = kind === 'pipe', hy = pipe ? 0.14 - 0.7 : 0;
      const len = Math.hypot(dh - h, b.y - a.y) + (j === P.length - 2 ? 1.5 : 0.7), E = pipe ? len * 0.8 : kind === 'walk' && j === 0 ? Math.min(len * 0.8, len - 2.2) : 0;
      const g = new THREE.Group(), t = new THREE.Group(), x = new THREE.Group(); g.position.copy(a); t.position.set(0, hy, -h); g.add(t); t.add(x); AG.add(g);
      const hd = Math.atan2(-dx, -dz), sp = Math.atan2(b.y - a.y, dh - h), o = OFFS[i] || [(i % 2 ? -1 : 1) * MAG[i % 5], OFFS[i % 6][1]];
      const A = { i, st, kind, g, t, x, o: a.clone(), lat: new V3(-dz, 0, dx).normalize(), hd, mid: new V3().addVectors(a, b).multiplyScalar(0.5), pipe, len, h, d3: a.distanceTo(b), E, free: h > 0, up: 1.6, sy: hd, sp, sp0: Math.atan2(b.y - a.y, dh),
        y0: hd + o[0] * 0.5 - 1.9, y1: hd + o[0] * 0.5 + 1.9, p0: -Math.PI, p1: Math.PI, dy: hd + o[0], dp: clamp(sp + o[1], -0.5, 0.4), b: b.clone(), L: Math.hypot(dh - h, b.y - a.y), hit: null, lit: 0, yaw: 0, pitch: 0, ty: 0, tp: 0, ext: 0, tl: 0, parts: [], cp: null, half: 0 };
      if (kind === 'walk') {   // a grating walk in a yellow frame, a rail each side; a short level piece on the pad out to the hinge
        armPart(A, g, 0, dl(() => { dRect('grate', -0.6, 0.6, -h, -0.45, 0.06, WHITE);
          for (const s of [-0.6, 0.6]) dBox('paint', s, -0.03, -(h + 0.45) / 2, 0.09, 0.18, h - 0.45, C_YEL);
          dCyl('paint', P3(-0.74, -0.06, -h), P3(0.74, -0.06, -h), 0.15, 0.15, 10, C_DRK, true); }));
        armPart(A, t, 1, dl(() => { dRect('grate', -0.6, 0.6, -len, 0, 0.06, WHITE);
          for (const s of [-0.6, 0.6]) dBox('paint', s, -0.03, -len / 2, 0.09, 0.18, len, C_YEL);
          for (let z = -0.4; z > -len; z -= 1.5) dBox('paint', 0, -0.04, z, 1.2, 0.1, 0.07, C_ST, 0, true);
          for (const s of [-0.57, 0.57]) dRail(P3(s, 0.06, -0.3), P3(s, 0.06, -len + 1.5), 1.05, C_ST); }));
        // (the section that slides out: a wider deck under the span, with its own rails outside the span's)
        if (E) armPart(A, x, 2, dl(() => { dRect('grate', -0.66, 0.66, -len, -0.5, 0.035, WHITE);
          for (const s of [-0.7, 0.7]) dBox('paint', s, -0.04, -(len + 0.5) / 2, 0.07, 0.16, len - 0.5, C_DRK);
          dBox('paint', 0, -0.04, -len + 0.04, 1.47, 0.16, 0.08, C_YEL);
          for (const s of [-0.68, 0.68]) dRail(P3(s, 0.035, -0.6), P3(s, 0.035, -len + 1.5), 0.98, C_YEL); }));
      } else if (pipe) {       // a rusty pipe from an elbow at the pad to a ball joint, and on: you walk its crest
        const r = 0.7, rust = [0.36, 0.2, 0.13];
        SP.pipe(rust, r, 0.15);
        armPart(A, g, 0, dl(() => { dCyl('paint', P3(0, -1.2, 0), P3(0, -0.01, 0), 0.8, 0.8, 16, C_DRK, true); dCyl('paint', P3(0, hy, -0.3), P3(0, hy, -h), r, r, 16, rust); }));
        armPart(A, t, 1, dl(() => { dAdd('paint', new THREE.SphereGeometry(0.78, 14, 10), C_DRK);
          dCyl('paint', P3(0, 0, 0), P3(0, 0, -len), r, r, 16, rust);
          for (let z = -1.2; z > -len + 0.3; z -= 2.6) dCyl('paint', P3(0, 0, z - 0.07), P3(0, 0, z + 0.07), r * 1.12, r * 1.12, 16, C_DRK, true);
          dCyl('paint', P3(0, 0, -len - 0.08), P3(0, 0, -len), r * 1.12, r * 1.12, 16, C_DRK, true); }));
        // (the section that slides out: a thinner pipe inside)
        armPart(A, x, 2, dl(() => { dCyl('paint', P3(0, 0, -len * 0.1), P3(0, 0, -len + 0.02), 0.58, 0.58, 14, [0.3, 0.25, 0.21]); dCyl('paint', P3(0, 0, -len + 0.14), P3(0, 0, -len + 0.02), 0.64, 0.64, 14, C_DRK, true); }));
        SP.pipe(null);
      } else {                 // a draw (posts, stays and weights) or a slide (shoes on the rails)
        armPart(A, t, 1, dl(() => { dRect('grate', -0.6, 0.6, -len, -0.45, 0.06, WHITE);
          for (const s of [-0.6, 0.6]) dBox('paint', s, -0.03, -(len + 0.45) / 2, 0.09, 0.18, len - 0.45, C_YEL);
          for (let z = -0.6; z > -len; z -= 1.5) dBox('paint', 0, -0.04, z, 1.2, 0.1, 0.07, C_ST, 0, true);
          for (const s of [-0.57, 0.57]) dRail(P3(s, 0.06, -1.9), P3(s, 0.06, -len + 1.5), 1.05, C_ST);
          if (kind === 'slide') { for (const z of [-0.62, -len + 1.0]) dBox('paint', 0, -0.13, z, 1.7, 0.12, 0.34, C_DRK, 0, true); }
          else { dCyl('paint', P3(-0.72, -0.12, -0.2), P3(0.72, -0.12, -0.2), 0.2, 0.2, 10, C_DRK, true);
            for (const s of [-0.66, 0.66]) { dBeam('paint', P3(s, 0, -0.5), P3(s, 2.1, -0.5), 0.1, C_YEL, true); dBeam('paint', P3(s, 2.05, -0.5), P3(s, 0.1, -len * 0.55), 0.06, C_DRK, true); dBox('paint', s, 1.2, 0.1, 0.16, 0.5, 0.7, C_DRK, 0, true); } } }));
      }
      if (kind === 'draw') { A.y0 = A.y1 = A.dy = hd; A.p0 = -1.45; A.p1 = 1.45; A.dp = sp + 1.05; }   // (found raised)
      if (kind === 'slide') { A.sy = 0; A.y0 = -8.4; A.y1 = 8.4; A.dy = o[0] > 0 ? 4.4 : -4.4; A.p0 = A.p1 = A.dp = sp; }   // (its 'yaw' is metres along the rails)
      if (!OPENARM[st].includes(j)) { A.dy = kind === 'slide' ? 0 : A.sy; A.dp = sp; }   // (found already joined to the next pad)
      ARMS.push(A);
    } });
  // the long pipes kept out of the still mesh (CUTS): each whole until the console cuts it, then two halves, each turning and tipping
  // about its joint with the rest of the pipe
  CUTS.forEach((C, n) => {
    const d = new V3().subVectors(C.b, C.a), span = d.length(), r = C.r, Lh = span / 2 - Math.max(0.25, r * 0.11), mid = new V3().lerpVectors(C.a, C.b, 0.5); d.normalize();
    const cp = { n, cut: false, U: new THREE.Group(), mid, r, d: d.clone(), halves: [] }; AG.add(cp.U); PIPES.push(cp);
    SP.pipe(C.dark, C.r);
    let st = 0; HI.stages.forEach((S, k) => { if (S.c.distanceToSquared(mid) < HI.stages[st].c.distanceToSquared(mid)) st = k; });
    const ab = (fn) => { const sv = AB.length; fn(); return [[AB.splice(sv), abyssMat]]; };
    for (const hf of [0, 1]) {
      const o = hf ? C.b : C.a, dir = hf ? d.clone().negate() : d, hd = Math.atan2(-dir.x, -dir.z), sp = Math.asin(clamp(dir.y, -1, 1));
      const g = new THREE.Group(), t = new THREE.Group(), x = new THREE.Group(); g.position.copy(o); g.add(t); t.add(x); AG.add(g); g.visible = false;
      const A = { i: ARMS.length, st, kind: 'cut', g, t, x, o: o.clone(), lat: new V3(), hd, mid: mid.clone(), pipe: true, len: Lh, h: 0, d3: Lh, E: 0, free: true, up: r / Math.max(0.35, Math.cos(sp)) + 1.5, sy: hd, sp, sp0: sp,
        y0: hd - Math.PI, y1: hd + Math.PI, p0: -Math.PI, p1: Math.PI, dy: hd, dp: sp, yaw: 0, pitch: 0, ty: 0, tp: 0, ext: 0, tl: 0, parts: [], cp, half: hf };
      if (!hf) armPart(A, cp.U, 3, ab(() => { const tg = abAdd(tubeGeo([C.a, C.b], r, C.seg), C.col); if (C.capA) pipeCap(tg, true, C); if (C.capB) pipeCap(tg, false, C); for (const q of C.rings) aCyl(q.clone().addScaledVector(d, -C.ft), q.clone().addScaledVector(d, C.ft), C.fr, C.fr, C.seg, C.dark); }));
      armPart(A, t, 1, ab(() => { aBall(0, 0, 0, r * 1.22, C.dark, 14); abAdd(tubeGeo([P3(0, 0, 0), P3(0, 0, -Lh)], r, C.seg), C.col);
        for (const q of C.rings) { const s = q.distanceTo(o); if (s > r * 1.4 && s < Lh - r * 0.6) aCyl(P3(0, 0, -s - C.ft), P3(0, 0, -s + C.ft), C.fr, C.fr, C.seg, C.dark); }
        aCyl(P3(0, 0, -Lh + r * 0.28), P3(0, 0, -Lh), r * 1.1, r * 1.1, C.seg, C.dark);
        const f = new THREE.CircleGeometry(r * 1.03, C.seg); f.rotateY(Math.PI); f.translate(0, 0, -Lh - 0.02); abAdd(f, [0.78, 0.76, 0.7]).userData.nc = true; }));
      cp.halves.push(A); ARMS.push(A);
    }
    SP.pipe(null);
  });
  // some of the platforms on the walls (LIFTS) ride up and down, each as it was built, its machines and lights with it (its 'yaw' is metres up)
  LIFTS.forEach((L) => {
    const c = P3((L.x0 + L.x1) / 2, L.y, (L.z0 + L.z1) / 2), g = new THREE.Group(), t = new THREE.Group(), x = new THREE.Group(); g.add(t); t.add(x); AG.add(g);
    let st = 0; HI.stages.forEach((S, k) => { if (S.c.distanceToSquared(c) < HI.stages[st].c.distanceToSquared(c)) st = k; });
    const A = { i: ARMS.length, st, kind: 'lift', g, t, x, o: c.clone(), lat: new V3(), hd: 0, mid: c.clone(), pipe: false, len: Math.max(L.x1 - L.x0, L.z1 - L.z0), h: 0, d3: 0, E: 0, free: false, up: 16, sy: 0, sp: 0, sp0: 0,
      y0: L.lo, y1: L.hi, p0: 0, p1: 0, dy: 0, dp: 0, yaw: 0, pitch: 0, ty: 0, tp: 0, ext: 0, tl: 0, parts: [], cp: null, half: 0, lift: L };
    armPart(A, g, 0, [[L.geo, abyssMat]].concat(dl(() => dRect('oconc', L.x0, L.x1, L.z0, L.z1, L.y + 0.012, WHITE, true))));
    ARMS.push(A);
  });
  // the wheel's order: set by set from the top, a set's own arms first and then the long pipes by it
  CON.order = ARMS.map((a) => a.i).sort((p, q) => ARMS[p].st - ARMS[q].st || p - q);
}
// the half of a pipe not yet cut is not a thing to pick: the first half stands for the whole pipe
const armHid = (a) => !!a.cp && !a.cp.cut && a.half === 1, armLit = (a) => a.parts.some((p) => p.hl[0].visible);
// what the console calls an arm: its kind, its set and its place in the set
function armName(a) { let n = 0; for (const k of CON.order) { if (ARMS[k].st === a.st) n++; if (k === a.i) break; } return (a.cp && !a.cp.cut ? 'Long pipe' : ARMN[a.kind]) + ' ' + (a.st + 1) + '-' + n; }
function armPose(a) {
  const g = a.g; if (a.kind === 'lift') { g.position.y = a.yaw; a.mid.y = a.o.y + a.yaw; return; }
  if (a.kind === 'slide') { g.position.set(a.o.x + a.lat.x * a.yaw, a.o.y, a.o.z + a.lat.z * a.yaw); g.rotation.y = a.hd; } else g.rotation.y = a.yaw;
  a.t.rotation.x = a.pitch; a.x.position.z = -a.ext;
  if (a.cp && a.cp.cut) { const c = Math.cos(a.pitch), L = (a.len + a.ext) / 2; a.mid.set(a.o.x - Math.sin(a.yaw) * c * L, a.o.y + Math.sin(a.pitch) * L, a.o.z - Math.cos(a.yaw) * c * L); }
}
function pipeShow(cp) { cp.U.visible = !cp.cut; for (const a of cp.halves) { a.g.visible = cp.cut; if (!cp.cut) a.mid.copy(cp.mid); armPose(a); } }
// Kept: [yaw, pitch, length out] an arm, and a fourth number (1: cut) for a pipe's half. A list from before there were lengths has two
// numbers an arm, its tip measured from the pad's middle: the tip is put where it was. A shorter list holds for the arms it has.
function armsLoad(v) {
  let old = false;
  if (v === undefined) { old = true; if (window.SCF_SAVE) v = window.SCF_SAVE.get('sewerPipes'); else { try { v = JSON.parse(sessionStorage.getItem('sewerPipes') || 'null'); } catch (e) { v = null; } } }   // (the save being played first: the tab's own copy is from whichever save was played last)
  for (const cp of PIPES) cp.cut = false;
  if (Array.isArray(v) && v.length === 43) v = v.slice(0, 27);   // (kept before the giant pipes themselves were the pieces: only its 27 arms hold)
  ARMS.forEach((a, i) => { const q = Array.isArray(v) && Array.isArray(v[i]) && isFinite(v[i][0]) && isFinite(v[i][1]) ? v[i] : [a.dy, a.dp, 0]; let p = +q[1];
    if (old && q.length === 2 && a.h) p = Math.atan2(a.d3 * Math.sin(p), a.d3 * Math.cos(p) - a.h);
    a.ty = a.yaw = a.free ? +q[0] : clamp(+q[0], a.y0, a.y1); a.tp = a.pitch = clamp(p, a.p0, a.p1); a.tl = a.ext = clamp(isFinite(q[2]) ? +q[2] : 0, 0, a.E); if (a.cp && q[3]) a.cp.cut = true; armPose(a); });
  PIPES.forEach(pipeShow);
}
function armsSave() {
  const r3 = (n) => Math.round(n * 1000) / 1000, v = ARMS.map((a) => { const q = [r3(a.ty), r3(a.tp), r3(a.tl)]; if (a.cp) q.push(a.cp.cut ? 1 : 0); return q; });
  try { sessionStorage.setItem('sewerPipes', JSON.stringify(v)); } catch (e) { /* private mode */ } if (window.SCF_SAVE) window.SCF_SAVE.set('sewerPipes', v);
}
const _am2 = new THREE.Matrix4(), _am3 = new THREE.Matrix4(), _amI = new THREE.Matrix4();
// what stops you follows each part; a part not there now (a whole pipe once cut, its halves before) is folded away to a far point
function armsFill(list = ARMS) {
  for (const a of list) { a.g.updateMatrix(); a.t.updateMatrix(); a.x.updateMatrix(); _am2.multiplyMatrices(a.g.matrix, a.t.matrix); _am3.multiplyMatrices(_am2, a.x.matrix);
    for (const p of a.parts) { const off = !!a.cp && (p.lv === 3) === a.cp.cut, e = (p.lv === 0 ? a.g.matrix : p.lv === 1 ? _am2 : p.lv === 2 ? _am3 : _amI).elements;
      for (const key of ['solid', 'rails']) { const P = ARMS.geo[key].attributes.position.array, s = p[key], q = s.pos;
        if (off) { for (let i = 0, o = s.vo * 3; i < q.length; i += 3, o += 3) { P[o] = 0; P[o + 1] = -9000; P[o + 2] = 0; } }
        else { for (let i = 0, o = s.vo * 3; i < q.length; i += 3, o += 3) { const x = q[i], y = q[i + 1], z = q[i + 2]; P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } } } } }
}
function armsPlace(list) { armsFill(list); ABY.dyn.refit(); ABY.dynRail.refit(); }
{
  ARMS.geo = {};
  for (const key of ['solid', 'rails']) { let nv = 0, ni = 0; for (const a of ARMS) for (const p of a.parts) { nv += p[key].pos.length / 3; ni += p[key].idx.length; } const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
    for (const a of ARMS) for (const p of a.parts) { const s = p[key]; s.vo = vo; for (let i = 0; i < s.idx.length; i++) idx[io + i] = s.idx[i] + vo; io += s.idx.length; vo += s.pos.length / 3; }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setIndex(new THREE.BufferAttribute(idx, 1)); ARMS.geo[key] = cg; }
  ARMS.own = []; for (const a of ARMS) for (const q of a.parts) ARMS.own.push([q.solid.vo, q.solid.vo + q.solid.pos.length / 3, a.i]);
  armsLoad(); armsFill();
  ABY.dyn = new MeshBVH(ARMS.geo.solid, { maxLeafTris: 8 }); ABY.dynRail = new MeshBVH(ARMS.geo.rails, { maxLeafTris: 8 }); ABY.bvh.push(ABY.dyn);
}
// put them as given ([[yaw, pitch, length out] an arm]; null: as they were first found; 'solved': so that they make the way down), and keep that
function armsSet(v) { armsLoad(v === 'solved' ? ARMS.map((a) => [a.sy, a.sp, 0]) : v); armsPlace(); armsSave(); }
// An arm that reaches the next pad lights the ring on it, with a click (user 2026-12-22). Joined: its far end within a stride of where it
// ends when it lies right. The rings are drawn over the console's picture as well (layer 1).
const _j0 = new V3(), _j1 = new V3();
const armEnd = (a, yaw, pitch, out) => { const y = a.kind === 'slide' ? a.hd : yaw, m = a.kind === 'slide' ? yaw : 0, r = a.h + Math.cos(pitch) * a.L; return out.set(a.o.x - Math.sin(y) * r + a.lat.x * m, a.o.y + Math.sin(pitch) * a.L, a.o.z - Math.cos(y) * r + a.lat.z * m); };
function armJoined(a) { armEnd(a, a.yaw, a.pitch, _j0); armEnd(a, a.sy, a.sp, _j1); const k = a.hit ? 1.25 : 1; return Math.hypot(_j0.x - _j1.x, _j0.z - _j1.z) < 0.9 * k && Math.abs(_j0.y - _j1.y) < 0.4 * k; }
const JOIN = { list: ARMS.filter((a) => a.b), mesh: null, m: new THREE.Matrix4(), c: new THREE.Color(), n: 0 };
{ const g = new THREE.TorusGeometry(1.42, 0.075, 6, 36); g.rotateX(Math.PI / 2);
  const M = JOIN.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false, toneMapped: false }), JOIN.list.length);
  M.frustumCulled = false; M.renderOrder = 6; M.layers.enable(1); AG.add(M); JOIN.list.forEach((a, i) => { M.setMatrixAt(i, JOIN.m.makeScale(0, 0, 0)); M.setColorAt(i, JOIN.c.setRGB(1, 0.62, 0.1)); }); }
function stepJoin(dt) {
  const M = JOIN.mesh; let ch = false;
  JOIN.list.forEach((a, i) => { const was = a.hit, on = armJoined(a);
    if (on !== was) { a.hit = on; ch = true; M.setMatrixAt(i, on ? JOIN.m.makeTranslation(a.b.x, a.b.y + 0.05, a.b.z) : JOIN.m.makeScale(0, 0, 0)); M.instanceMatrix.needsUpdate = true;
      if (on && was === false) { a.lit = 1; JOIN.n++; noiseHit(0.5, 2600, 900, 0.05, 1.4); toneHit(0.32, 210, 95, 0.13, 'triangle'); } }   // (null: as the page opened, no click)
    if (a.lit > 0 || ch) { a.lit = Math.max(0, a.lit - dt / 0.9); const b = 1 + 1.6 * a.lit; M.setColorAt(i, JOIN.c.setRGB(1.0 * b, 0.62 * b, 0.1 + 0.7 * a.lit)); M.instanceColor.needsUpdate = true; } });
}
function stepArms(dt) {
  const moved = [], k = 1 - Math.exp(-dt * 9);
  for (const a of ARMS) { const dy = a.ty - a.yaw, dp = a.tp - a.pitch, de = a.tl - a.ext; if (Math.abs(dy) + Math.abs(dp) + Math.abs(de) < 1e-6) continue;
    a.yaw += Math.abs(dy) < 3e-4 ? dy : dy * k; a.pitch += Math.abs(dp) < 3e-4 ? dp : dp * k; a.ext += Math.abs(de) < 1e-3 ? de : de * k; armPose(a); moved.push(a); }
  if (moved.length) armsPlace(moved);
}
// the cut: the pipe becomes its two halves, with a flash and sparks at the place
function pipeCut(cp) {
  if (cp.cut) return; cp.cut = true; pipeShow(cp); armsPlace(cp.halves); armsSave();
  const F = CON.fx; if (!F) return; F.t = 0; F.r = cp.r; F.g.position.copy(cp.mid); F.g.visible = true;
  const rnd = rng(900 + cp.n), u = new V3(-cp.d.z, 0, cp.d.x), P = F.pts.geometry.attributes.position.array; if (u.lengthSq() < 1e-6) u.set(1, 0, 0); u.normalize(); const w = new V3().crossVectors(cp.d, u);
  for (let i = 0; i < F.v.length; i += 3) { const a = rnd() * TAU, c = Math.cos(a), s = Math.sin(a), sp = 4 + rnd() * 9, ax = (rnd() - 0.5) * 5;
    P[i] = (u.x * c + w.x * s) * cp.r; P[i + 1] = (u.y * c + w.y * s) * cp.r; P[i + 2] = (u.z * c + w.z * s) * cp.r;
    F.v[i] = (u.x * c + w.x * s) * sp + cp.d.x * ax; F.v[i + 1] = (u.y * c + w.y * s) * sp + cp.d.y * ax + 2; F.v[i + 2] = (u.z * c + w.z * s) * sp + cp.d.z * ax; }
  F.pts.geometry.attributes.position.needsUpdate = true;
}
/* ---- the console: a dial, a button, a stick and three levers on the desk; two cameras for the split picture ---- */
// The camera over the arms starts on its boom and flies where you send it, inside CAMB and not through what is solid.
const CAMB = { x0: MOUTH.x + AX0 + 6, x1: MOUTH.x + AX1 - 6, y0: ADECK + 4, y1: 240, z0: MOUTH.z + AZN + 6, z1: MOUTH.z - 6 };
{
  const p = HI.panel, G = new THREE.Group(); G.position.copy(p); AG.add(G);
  const lit = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0x120d08, fog: false, toneMapped: false })); m.position.set(x, y, z); G.add(m); return m; };
  G.add(hiPart(() => { for (const [x, w, d] of [[-0.95, 0.7, 0.7], [-0.2, 0.46, 0.46], [0.45, 0.52, 0.52], [1.21, 0.86, 0.66]]) aBox(x, 0.012, 0, w, 0.024, d, PAL.steel);
    aCyl(P3(-0.2, 0.02, 0), P3(-0.2, 0.05, 0), 0.13, 0.12, 16, PAL.iron); aBall(0.45, 0.02, 0, 0.11, PAL.black, 12, 1, 0.5, 1);
    for (const x of [0.91, 1.11, 1.31, 1.51]) aBox(x, 0.03, 0, 0.05, 0.02, 0.46, PAL.black);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; aBox(-0.95 + Math.sin(a) * 0.2, 0.027, -Math.cos(a) * 0.2, 0.012, 0.006, 0.04, PAL.pale, -a); } }));
  const dial = hiPart(() => { aCyl(P3(0, 0, 0), P3(0, 0.07, 0), 0.15, 0.13, 16, PAL.iron); aBox(0, 0.078, -0.07, 0.035, 0.02, 0.17, PAL.ochre); }); dial.position.set(-0.95, 0.024, 0); G.add(dial);
  const lamps = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; lamps.push(lit(0.055, 0.03, 0.055, -0.95 + Math.sin(a) * 0.28, 0.04, -Math.cos(a) * 0.28)); }
  const btn = lit(0.17, 0.05, 0.17, -0.2, 0.075, 0); btn.geometry = new THREE.CylinderGeometry(0.085, 0.09, 0.05, 16);
  const stick = hiPart(() => { aCyl(P3(0, 0, 0), P3(0, 0.22, 0), 0.02, 0.018, 8, PAL.pale); aBall(0, 0.25, 0, 0.05, PAL.rust, 10); }); stick.position.set(0.45, 0.05, 0); G.add(stick);
  const lever = (x, col) => { const m = hiPart(() => { aBox(0, 0.09, 0, 0.03, 0.2, 0.03, PAL.pale); aBox(0, 0.2, 0, 0.1, 0.055, 0.055, col); }); m.position.set(x, 0.0, 0); G.add(m); return m; };
  CON.parts = { dial, lamps, btn, stick, ly: lever(0.91, PAL.ochre), lp: lever(1.11, PAL.blue), lc: lever(1.31, PAL.pale), ll: lever(1.51, PAL.rust) };
  // the flash and the sparks of a cut
  { const g = new THREE.Group(), n = 90, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffd28a, size: 0.55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); pts.frustumCulled = false;
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    g.add(pts, flash); g.visible = false; AG.add(g); CON.fx = { g, pts, flash, v: new Float32Array(n * 3), t: 0, r: 1 }; }
  CON.cam = new THREE.PerspectiveCamera(66, 2, 0.3, 1700); CON.cam.userData.fovUser = false; CON.cam.updateProjectionMatrix(); CON.cam.rotation.order = 'YXZ'; CON.cam.position.set(MOUTH.x + HI.cam.x, HI.cam.y, MOUTH.z + HI.cam.z);
  { const d = new V3().subVectors(HI.look, HI.cam); CON.cyaw = Math.atan2(-d.x, -d.z); CON.cpit = Math.atan2(d.y, Math.hypot(d.x, d.z)); CON.cam.rotation.set(CON.cpit, CON.cyaw, 0); }
  CON.pcam = new THREE.PerspectiveCamera(19, 6, 0.05, 60); CON.pcam.userData.fovUser = false; CON.pcam.updateProjectionMatrix(); CON.pcam.position.set(MOUTH.x + p.x + 0.06, p.y + 1.3, MOUTH.z + p.z + 1.05); CON.pcam.lookAt(MOUTH.x + p.x + 0.06, p.y + 0.06, MOUTH.z + p.z - 0.02);
}
function conNear() {
  const p = player.pos, c = HI.con, dx = MOUTH.x + c.x - p.x, dz = MOUTH.z + c.z - p.z; if (Math.abs(p.y - c.y) > 0.6 || dx * dx + dz * dz > 1.7 * 1.7) return false;
  const fx = MOUTH.x + HI.panel.x - p.x, fz = MOUTH.z + HI.panel.z - p.z, l = Math.hypot(fx, fz) || 1; return (-Math.sin(player.yaw) * fx - Math.cos(player.yaw) * fz) / l > 0.35;
}
const _cv = new V3(), _cw = new V3(), _cs = new THREE.Vector2();
const CAMD = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0.7, -0.14, 0.7], [-0.7, -0.14, 0.7], [0.7, -0.14, -0.7], [-0.7, -0.14, -0.7]];
// the camera: moved a step, one axis at a time, so that it slides along what it meets
function camGo(dx, dy, dz) {
  const p = CON.cam.position, B = CAMB;
  const go = (mx, my, mz) => { const nx = clamp(p.x + mx, B.x0, B.x1), ny = clamp(p.y + my, B.y0, B.y1), nz = clamp(p.z + mz, B.z0, B.z1), l = Math.hypot(nx - p.x, ny - p.y, nz - p.z); if (l < 1e-6) return;
    if (abRay(p.x - MOUTH.x, p.y, p.z - MOUTH.z, (nx - p.x) / l, (ny - p.y) / l, (nz - p.z) / l, l + 1.3, THREE.DoubleSide)) return; p.set(nx, ny, nz); };
  go(dx, 0, 0); go(0, dy, 0); go(0, 0, dz);
}
// is the arm in plain sight of the camera
function conSees(a) {
  const c = CON.cam, m = _cw.set(MOUTH.x + a.mid.x, a.mid.y + a.up, MOUTH.z + a.mid.z), d = c.position.distanceTo(m); if (d > (a.cp ? 60 + a.len : a.lift ? 70 + a.len : 60) || d < 7) return false;
  c.rotation.set(CON.cpit, CON.cyaw, 0); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); _cv.copy(m).project(c); if (Math.abs(_cv.x) > 0.72 || Math.abs(_cv.y) > 0.72 || _cv.z > 1) return false;
  return !abRay(c.position.x - MOUTH.x, c.position.y, c.position.z - MOUTH.z, (m.x - c.position.x) / d, (m.y - c.position.y) / d, (m.z - c.position.z) / d, d - 2.5, THREE.DoubleSide);
}
// a place to see it from: off to one side and above, in the clear; the side you are on now is tried first, then the open west and south
function conView(a) {
  const c = CON.cam.position, m = a.mid, cur = Math.atan2(c.x - MOUTH.x - m.x, c.z - MOUTH.z - m.z), R0 = a.cp ? 30 + a.len * 0.6 : a.lift ? 30 + a.len * 0.7 : 25, B = CAMB;
  for (const R of a.cp || a.lift ? [R0, R0 * 0.6, R0 * 0.35] : [R0]) for (const el of [0.8, 1.15, 0.45, 0.15]) for (const b of [cur, -1.1, cur + 0.8, cur - 0.8, 0, -2.2, 3.1416, 1.57]) {
    const dx = Math.sin(b) * Math.cos(el), dy = Math.sin(el), dz = Math.cos(b) * Math.cos(el), x = MOUTH.x + m.x + dx * R, y = m.y + a.up + dy * R, z = MOUTH.z + m.z + dz * R;
    if (x < B.x0 || x > B.x1 || y < B.y0 || y > B.y1 || z < B.z0 || z > B.z1) continue;
    if (abRay(m.x, m.y + a.up, m.z, dx, dy, dz, R + 2, THREE.DoubleSide)) continue;
    if (abInside(x - MOUTH.x, y, z - MOUTH.z)) continue;
    if (!CAMD.some((d) => abRay(x - MOUTH.x, y, z - MOUTH.z, d[0], d[1], d[2], 5, THREE.DoubleSide))) return { x, y, z, yaw: Math.atan2(dx, dz), pit: -el };   // (and nothing close about it)
  }
  return null;
}
// the set of arms the camera is looking at, and the arm of it nearest the middle of the picture
function conStage() { const c = CON.cam.position, cp = Math.cos(CON.cpit); _cv.set(c.x - MOUTH.x - Math.sin(CON.cyaw) * cp * 26, c.y + Math.sin(CON.cpit) * 26, c.z - MOUTH.z - Math.cos(CON.cyaw) * cp * 26); let best = 0, bd = 1e18; HI.stages.forEach((S, i) => { const d = S.c.distanceToSquared(_cv); if (d < bd) { bd = d; best = i; } }); return best; }
function conOff(a) { const c = CON.cam.position, cp = Math.cos(CON.cpit), fx = -Math.sin(CON.cyaw) * cp, fy = Math.sin(CON.cpit), fz = -Math.cos(CON.cyaw) * cp, x = a.mid.x + MOUTH.x - c.x, y = a.mid.y - c.y, z = a.mid.z + MOUTH.z - c.z, t = x * fx + y * fy + z * fz; return x * x + y * y + z * z - t * t; }
function conMid(st) { let best = -1, bd = 1e18; for (const a of ARMS) { if (a.st !== st || armHid(a)) continue; const d = conOff(a); if (d < bd) { bd = d; best = a.i; } } return best; }
// at the console the things you carry are put away: the item corner is hidden and nothing in it can be used (user 2026-12-14)
let conHeld = null;
// (the things' own mouse listeners run before this page's: with the console on, the hands are simply empty, and filled again after)
function conHands(on) {
  const E = window.Equip; if (!E || !E.scene) return;
  if (on) { conHeld = E.sel(); E.scene({ items: () => [], only: [] }); return; }
  if (PG.has) E.scene({ items: () => (PG.has ? ['pistol'] : []), only: ['grapple', 'watch', 'gun', 'socket', 'pump', 'rocket', 'ballgun'], sel: conHeld || 'pistol' }); else E.scene(null);
  conHeld = null;
}
function conHud(on) { for (const id of ['equip', 'grapple', 'eqsay', 'sizegun', 'scfW']) { const e = document.getElementById(id); if (e) e.style.visibility = on ? 'hidden' : ''; } }
let conInsp = false;
function conInspect() {   // (js/inspect.js comes late: its hooks are wrapped the first time the console is used)
  const I = window.SCF_INSPECT; if (conInsp || !I) return; conInsp = true;
  const look = I.canLook, hl = I.hideLeft, hr = I.hideRight;
  I.canLook = () => !CON.on && !(look && look() === false); I.hideLeft = () => CON.on || !!(hl && hl()); I.hideRight = () => CON.on || !!(hr && hr());
}
addEventListener('keydown', (e) => { if (CON.on && (e.code === 'KeyI' || /^Digit/.test(e.code))) e.stopImmediatePropagation(); }, true);
addEventListener('contextmenu', (e) => { if (CON.on) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
function conEnter() { if (CON.on) return; GZ.hide = null; conInspect(); conHands(true); conHud(true); CON.on = true; CON.grab = false; CON.mx = CON.my = 0; CON.moved = false; CON.fly = null; CON.vel.set(0, 0, 0); player.vel.set(0, 0, 0); if (window.Equip) window.Equip.prompt(null); CON.prompt = false; conUi(); }
function conLeave() { if (!CON.on) return; conHands(false); conHud(false); CON.on = false; CON.grab = false; CON.fly = null; armsSave(); conUi(); }
// the wheel: the next arm, top to bottom and round again; if you have flown the camera to another set, the arm of that set in the middle of the picture
function conPick(d) {
  if (!CON.on || CON.grab) return; const O = CON.order, n = O.length; let s = -1;
  if (CON.moved) { const st = conStage(); if (ARMS[CON.sel].st !== st) s = conMid(st); }
  if (s < 0) { let k = O.indexOf(CON.sel); do { k = (k + (d > 0 ? 1 : n - 1)) % n; } while (armHid(ARMS[O[k]])); s = O[k]; }
  CON.sel = s; CON.moved = false; CON.fly = null;
  if (!conSees(ARMS[s])) { const v = conView(ARMS[s]), c = CON.cam.position; if (v) { let dy = v.yaw - CON.cyaw; dy -= Math.round(dy / 6.2832) * 6.2832; CON.fly = { t: 0, T: clamp(c.distanceTo(_cv.set(v.x, v.y, v.z)) / 90, 0.7, 1.6), x: c.x, y: c.y, z: c.z, yaw: CON.cyaw, pit: CON.cpit, to: v, dy }; CON.vel.set(0, 0, 0); } }
}
// Enter: a long pipe still whole is cut (and the half nearer the middle of the picture picked); anything else is taken, or let go
function conGrab() {
  if (!CON.on) return; const a = ARMS[CON.sel]; CON.btn = 1;
  if (a.cp && !a.cp.cut) { pipeCut(a.cp); const [A, B] = a.cp.halves; CON.sel = conOff(B) < conOff(A) ? B.i : A.i; return; }
  CON.grab = !CON.grab; if (!CON.grab) armsSave();
}
// a walk, a pipe and a pipe's half turn right round, with no stop; all tip within their limits
function conTurn(dyaw, dpitch) {
  if (!CON.on || !CON.grab) return; const a = ARMS[CON.sel];
  if (a.kind === 'lift') { a.ty = clamp(a.ty + dpitch * 14, a.y0, a.y1); return; }
  if (a.free) { a.ty += dyaw; if (Math.abs(a.ty) > TAU) { const w = a.ty > 0 ? TAU : -TAU; a.ty -= w; a.yaw -= w; } } else a.ty = clamp(a.ty + (a.kind === 'slide' ? -dyaw * 5 : dyaw), a.y0, a.y1);
  a.tp = clamp(a.tp + dpitch, a.p0, a.p1);
}
// longer or shorter by d metres, for the arms that have a section to slide out
function conLen(d) { if (!CON.on || !CON.grab) return; const a = ARMS[CON.sel]; if (a.E) a.tl = clamp(a.tl + d, 0, a.E); }
// The legend at the top left while you are at the console: the shared retro Controls window (js/ctlpanel.js, SCF_CTL: the same one the
// pod and the moon tug use), the keys for what you are doing now, and the name of the picked arm in its read-out.
function conUi() {
  const C = window.SCF_CTL;
  if (!CON.on) { if (CON.ui) { CON.ui.remove(); CON.ui = null; } CON.uiKey = ''; return; }
  if (!C) return;
  const a = ARMS[CON.sel], whole = !!a.cp && !a.cp.cut, name = armName(a), key = (CON.grab ? 'g' : 'c') + (CON.tex ? 't' : '') + (whole ? 'w' : '') + (a.E ? 'x' : '') + a.kind;
  if (key !== CON.uiKey || !CON.ui) {
    CON.uiKey = key; const rows = [];
    if (CON.grab) { const tw = a.kind === 'draw' ? 'Tip' : a.kind === 'slide' ? 'Slide' : a.kind === 'lift' ? 'Raise' : 'Turn'; rows.push({ k: a.kind === 'lift' ? 'W S' : 'W A S D', t: tw }, { k: a.kind === 'lift' ? '↑ ↓' : '← ↑ ↓ →', t: tw }, { k: 'Mouse', t: tw }); if (a.E) rows.push({ k: 'Wheel', t: 'Length' }, { k: 'R F', t: 'Length' }); rows.push({ sep: true }, { k: 'LMB', t: 'Release' }, { k: 'RMB', t: 'Release' }, { k: 'Enter', t: 'Release' }, { k: 'X', t: SP.label(CON.tex), led: !!CON.tex }, { k: 'E', t: 'Leave' }); }
    else rows.push({ k: 'Mouse', t: 'Look' }, { k: 'W A S D', t: 'Move' }, { k: 'Space', t: 'Up' }, { k: 'C', t: 'Down' }, { k: 'Shift', t: 'Fast' }, { sep: true }, { k: 'Wheel', t: 'Select part' }, { k: 'LMB', t: whole ? 'Cut' : 'Take part' }, { k: 'RMB', t: whole ? 'Cut' : 'Take part' }, { k: 'Enter', t: whole ? 'Cut' : 'Take part' }, { k: 'X', t: SP.label(CON.tex), led: !!CON.tex }, { k: 'E', t: 'Leave' });
    CON.ui = C.panel('sewer', { title: 'Render Console', pos: 'tl', rows, reads: [{ id: 'part', t: 'Part', v: name }] }); CON.ui.el.id = 'conHelp'; CON.ui.show();
  }
  CON.ui.read('part', name);
}
function conLook(mx, my) { if (!CON.on || CON.grab) return; CON.cyaw -= mx; CON.cpit = clamp(CON.cpit - my, -1.5, 1.2); CON.moved = true; CON.fly = null; }
addEventListener('keydown', (e) => {
  if (typing(e) || e.repeat) return;
  if (CON.on) {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { conGrab(); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.code === 'KeyE' || e.code === 'Escape') { conLeave(); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.code === 'KeyX' && !paused()) { CON.tex = SP.next(CON.tex); CON.uiKey = ''; e.stopImmediatePropagation(); }   // (the camera view: white model <-> the sewer as it is; user 2026-12-16)
    return;
  }
  if (e.code === 'KeyE' && !paused() && LIFE.dead < 0 && conNear()) { conEnter(); e.stopImmediatePropagation(); }
}, true);
addEventListener('wheel', (e) => { if (!CON.on) return; e.stopImmediatePropagation(); if (Math.abs(e.deltaY) < 4) return;
  if (CON.grab) { const a = ARMS[CON.sel]; conLen(-clamp(e.deltaY / 100, -3, 3) * a.E / 10); return; }   // (taken: the wheel is its length, up for longer)
  const t = performance.now(); if (t - CON.wheelAt < 140) return; CON.wheelAt = t; conPick(e.deltaY); }, { capture: true, passive: true });
addEventListener('mousedown', (e) => { if (CON.on && !paused() && (e.button === 2 || (e.button === 0 && locked()))) conGrab(); if (CON.on || LIFE.dead >= 0) e.stopImmediatePropagation(); }, true);   // (the left and the right button take and let go, as Enter does; a click that only takes the pointer does not)
addEventListener('mousemove', (e) => { if (!CON.on || paused()) return; const mx = e.movementX || 0, my = e.movementY || 0; if (CON.grab) conTurn(-mx * 0.0022, -my * 0.0022); else { const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1); conLook(mx * sk, my * sk); } CON.mx += mx; CON.my += my; });
// Looking about with nothing taken, the piece the middle of the picture is on is the picked one (user 2026-12-16): the one the line of
// sight meets first, else the one nearest that line within a few degrees. With none there, the last one stays picked.
function conHover() {
  const c = CON.cam.position, cp = Math.cos(CON.cpit), fx = -Math.sin(CON.cyaw) * cp, fy = Math.sin(CON.cpit), fz = -Math.cos(CON.cyaw) * cp, ox = c.x - MOUTH.x, oz = c.z - MOUTH.z;
  _ray.origin.set(ox, c.y, oz); _ray.direction.set(fx, fy, fz); const hd = ABY.dyn.raycastFirst(_ray, THREE.DoubleSide, 0, 600), hs = abRay(ox, c.y, oz, fx, fy, fz, 600, THREE.DoubleSide);
  if (hd && hs && hd.distance <= hs.distance + 0.02) { const v = ARMS.geo.solid.index.array[hd.faceIndex * 3]; for (const o of ARMS.own) if (v >= o[0] && v < o[1]) { const a = ARMS[o[2]]; if (!armHid(a)) { CON.sel = a.i; return; } break; } }
  let best = -1, ba = 0.1; for (const a of ARMS) { if (armHid(a)) continue; const x = a.mid.x - ox, y = a.mid.y - c.y, z = a.mid.z - oz, t = x * fx + y * fy + z * fz; if (t < 4 || t > 260) continue; const an = Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)) / t; if (an < ba) { ba = an; best = a.i; } }
  if (best >= 0) CON.sel = best;
}
function stepCon(dt) {
  if (CON.on && !CON.grab && !CON.fly && CON.moved) conHover();
  if (armHid(ARMS[CON.sel])) CON.sel = ARMS[CON.sel].cp.halves[0].i;
  if (CON.grab && ARMS[CON.sel].cp && !ARMS[CON.sel].cp.cut) CON.grab = false;   // (a pipe put back whole is not held)
  const a = ARMS[CON.sel], Q = CON.parts, C = CON.cam, k = 1 - Math.exp(-dt * 12);
  let kx = 0, ky = 0;
  if (CON.on) { kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); ky = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0); }
  if (CON.on && CON.grab) { const fx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0), fy = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0), wx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), wy = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    conTurn(-(wx * 0.7 + fx * 0.22) * dt, (wy * 0.45 + fy * 0.15) * dt);   // (the arrows: the same, a third as fast, for the last few degrees; user 2026-12-16)
    const kl = (keys.has('KeyR') ? 1 : 0) - (keys.has('KeyF') ? 1 : 0); if (kl) conLen(kl * a.E * 0.4 * dt); }
  stepArms(dt); stepJoin(dt);
  // the camera: on its way to an arm just picked, or flown by hand (not while an arm is held)
  if (CON.on) {
    const ku = CON.grab ? 0 : (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0), F = CON.fly;
    if (!CON.grab && (kx || ky || ku)) { CON.fly = null; CON.moved = true; }
    if (CON.fly) { F.t = Math.min(1, F.t + dt / F.T); const e = ease(F.t); C.position.set(lerp(F.x, F.to.x, e), lerp(F.y, F.to.y, e), lerp(F.z, F.to.z, e)); CON.cyaw = F.yaw + F.dy * e; CON.cpit = lerp(F.pit, F.to.pit, e); if (F.t >= 1) CON.fly = null; }
    else { const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 34 : 13, cp = Math.cos(CON.cpit), sy = Math.sin(CON.cyaw), cy = Math.cos(CON.cyaw), g = CON.grab ? 0 : 1;
      _cv.set((-sy * cp * ky + cy * kx) * g, (Math.sin(CON.cpit) * ky + ku) * g, (-cy * cp * ky - sy * kx) * g); if (_cv.lengthSq() > 1) _cv.normalize();
      CON.vel.lerp(_cv.multiplyScalar(sp), 1 - Math.exp(-dt * 7)); if (CON.vel.lengthSq() > 1e-4) camGo(CON.vel.x * dt, CON.vel.y * dt, CON.vel.z * dt); }
    C.rotation.set(CON.cpit, CON.cyaw, 0);
  }
  // the selected arm glows: amber while it is only picked, pale green and beating once it is taken; the glow is thicker the further off it is
  for (const q of ARMS) { const on = CON.on && q === a, whole = !!q.cp && !q.cp.cut; for (const p of q.parts) { const v = on && (p.lv === 3) === whole; p.hl[0].visible = p.hl[1].visible = v; } }
  if (CON.on) { const b = 0.75 + 0.25 * Math.sin(time * 7); HULL.uniforms.uW.value = clamp(C.position.distanceTo(_cw.set(MOUTH.x + a.mid.x, a.mid.y, MOUTH.z + a.mid.z)) * 0.0042, 0.075, 0.5);
    if (CON.grab) { HULL.uniforms.uCol.value.setRGB(0.5 * b, 1.5 * b, 1.1 * b); TINT.color.setRGB(0.3, 1.0, 0.75); TINT.opacity = 0.2 + 0.16 * b; } else { HULL.uniforms.uCol.value.setRGB(1.5, 0.8, 0.12); TINT.color.setRGB(1.0, 0.6, 0.13); TINT.opacity = 0.2; } }
  // the desk: the dial follows the wheel and a lamp shows the set, the button goes down while an arm is held, the stick leans with the keys and
  // the mouse, two levers show where the arm stands and the third how high the camera is
  const want = CON.order.indexOf(CON.sel) / ARMS.length * 6.2832; let dd = want - CON.dial; dd -= Math.round(dd / 6.2832) * 6.2832; CON.dial += dd * k;
  CON.btn += ((CON.on && CON.grab ? 1 : 0) - CON.btn) * k;
  CON.jx += (clamp(kx + CON.mx * 0.08, -1, 1) - CON.jx) * k; CON.jy += (clamp(ky - CON.my * 0.08, -1, 1) - CON.jy) * k; CON.mx = CON.my = 0;
  Q.dial.rotation.y = -CON.dial; Q.btn.position.y = 0.075 - 0.03 * CON.btn; Q.btn.material.color.setRGB(0.5 + 2.2 * CON.btn, 0.07 + 0.25 * CON.btn, 0.04);
  Q.stick.rotation.set(-CON.jy * 0.5, 0, -CON.jx * 0.5);
  Q.ly.rotation.x = lerp(-0.7, 0.7, a.free ? (((a.yaw - a.sy) / TAU + 0.5) % 1 + 1) % 1 : (a.yaw - a.y0) / (a.y1 - a.y0 || 1)); Q.ll.rotation.x = lerp(0.7, -0.7, a.E ? a.ext / a.E : 0); Q.lp.rotation.x = lerp(0.7, -0.7, (a.pitch - a.p0) / (a.p1 - a.p0 || 1)); Q.lc.rotation.x = lerp(0.7, -0.7, (C.position.y - CAMB.y0) / (CAMB.y1 - CAMB.y0));
  Q.lamps.forEach((m, i) => { if (CON.on && i === a.st) { if (CON.grab) m.material.color.setRGB(0.3, 2.4, 1.2); else m.material.color.setRGB(2.4, 1.3, 0.2); } else m.material.color.setRGB(0.07, 0.05, 0.03); });
  // a cut's flash and sparks; the legend
  { const F = CON.fx; if (F.g.visible) { F.t += dt; const P = F.pts.geometry.attributes.position.array; for (let i = 0; i < F.v.length; i += 3) { F.v[i + 1] -= 9 * dt; P[i] += F.v[i] * dt; P[i + 1] += F.v[i + 1] * dt; P[i + 2] += F.v[i + 2] * dt; }
      F.pts.geometry.attributes.position.needsUpdate = true; F.pts.material.opacity = clamp(1.3 - F.t / 0.7, 0, 1); F.flash.scale.setScalar(F.r * (1.3 + 5 * F.t)); F.flash.material.opacity = clamp(1 - F.t / 0.25, 0, 1); F.flash.visible = F.t < 0.25; if (F.t > 0.9) F.g.visible = false; } }
  if (CON.on) conUi();
  // E over the console while you stand at it
  const near = !CON.on && LIFE.dead < 0 && conNear();
  if (window.Equip && (near || CON.prompt)) { if (near) { _cv.set(MOUTH.x + HI.panel.x, HI.panel.y + 0.25, MOUTH.z + HI.panel.z).project(camera); window.Equip.prompt((_cv.x * 0.5 + 0.5) * innerWidth, (-_cv.y * 0.5 + 0.5) * innerHeight); } else window.Equip.prompt(null); CON.prompt = near; }
}
// the split picture: the camera over most of the screen, the desk in a strip along the bottom
/* ---- the console's picture: a white model of the place, and on the picked piece a box of orange lines; taken, it shows its three axes (user 2026-12-15) ---- */
// The camera's part of the split picture is drawn with one clay material for everything solid (lights, haze, water and glows are left
// out of it), then the box and the axes over it (layer 1, never seen by the walking camera). The desk below is drawn as it is.
const CLAYBG = new THREE.Color(0.78, 0.8, 0.82);
const CLAY = (() => { const S = 128, d = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i + 0.5) / S * 2 - 1, y = (j + 0.5) / S * 2 - 1, r2 = Math.min(1, x * x + y * y), z = Math.sqrt(1 - r2), l = clamp(0.5 + 0.5 * (x * -0.35 + y * 0.6 + z * 0.72), 0, 1), v = Math.round(255 * (0.36 + 0.64 * l * l)), o = (j * S + i) * 4; d[o] = v; d[o + 1] = v; d[o + 2] = Math.min(255, v + 3); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const m = new THREE.MeshMatcapMaterial({ matcap: t, side: THREE.DoubleSide, toneMapped: false, fog: false });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.78, 0.8, 0.82), 1.0 - exp(-length(vViewPosition) * 0.0028));\n#include <tonemapping_fragment>'); };
  return m; })();
const GZ = { g: new THREE.Group(), box: [], ax: null, ring: null, hide: null, was: [] };
{
  const flat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: o, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const mk = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; m.layers.set(1); return m; };
  const edge = new THREE.BoxGeometry(1, 1, 1), om = flat(0xff9a2e);
  for (let i = 0; i < 12; i++) { const m = mk(edge, om, 50); GZ.box.push(m); GZ.g.add(m); }
  GZ.ax = new THREE.Group(); GZ.g.add(GZ.ax);
  const shaft = new THREE.CylinderGeometry(0.013, 0.013, 0.8, 8); shaft.translate(0, 0.4, 0); const tip = new THREE.ConeGeometry(0.055, 0.2, 14); tip.translate(0, 0.9, 0); const sq = new THREE.PlaneGeometry(0.17, 0.17);
  for (const [c, rx, rz] of [[0xe5484d, 0, -Math.PI / 2], [0x5fd23a, 0, 0], [0x3f8cff, Math.PI / 2, 0]]) { const m = flat(c), a = new THREE.Group(); a.rotation.set(rx, 0, rz); a.add(mk(shaft, m, 52), mk(tip, m, 52)); GZ.ax.add(a); }
  for (const [c, px, py, pz, rx, ry] of [[0x3f8cff, 0.3, 0.3, 0, 0, 0], [0xe5484d, 0, 0.3, 0.3, 0, Math.PI / 2], [0x5fd23a, 0.3, 0, 0.3, Math.PI / 2, 0]]) { const m = mk(sq, flat(c, 0.55), 51); m.position.set(px, py, pz); m.rotation.set(rx, ry, 0); GZ.ax.add(m); }
  GZ.ring = new THREE.Group(); GZ.ring.add(mk(new THREE.RingGeometry(0.1, 0.122, 28), flat(0xffffff), 53), mk(new THREE.CircleGeometry(0.1, 28), flat(0xffffff, 0.22), 53), mk(new THREE.CircleGeometry(0.022, 12), flat(0xffffff), 54)); GZ.g.add(GZ.ring);
  GZ.g.visible = false; scene.add(GZ.g);
  CON.fx.g.traverse((o) => o.layers.enable(1));
}
// the picked piece's box, in the frame of its moving part: { node, x0, x1, y0, y1, z0, z1 }
function gzBox(a) {
  if (a.cp && !a.cp.cut) { const h = a.cp.halves[0], r = a.cp.r * 1.2, L = h.o.distanceTo(a.cp.halves[1].o); return { node: h.t, x0: -r, x1: r, y0: -r, y1: r, z0: -L, z1: 0 }; }
  const p = a.parts.find((q) => q.lv === 1) || a.parts[0];
  if (!p.bb) { const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (const key of ['solid', 'rails']) { const q = p[key].pos; for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) { const v = q[i + k]; if (v < b[k * 2]) b[k * 2] = v; if (v > b[k * 2 + 1]) b[k * 2 + 1] = v; } } p.bb = b; }
  const b = p.bb; return { node: p.lv === 1 ? a.t : a.g, x0: b[0], x1: b[1], y0: b[2], y1: b[3], z0: b[4] - (a.E ? a.ext : 0), z1: b[5] };
}
const _gq = new THREE.Quaternion(), _gs = new V3(), _gc = new V3(), _ge = new V3();
function gzPlace() {
  const a = ARMS[CON.sel], B = gzBox(a), cam = CON.cam; B.node.updateWorldMatrix(true, false); B.node.matrixWorld.decompose(_gc, _gq, _gs);
  const cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2, cz = (B.z0 + B.z1) / 2, sx = B.x1 - B.x0, sy = B.y1 - B.y0, sz = B.z1 - B.z0;
  _gc.set(cx, cy, cz).applyMatrix4(B.node.matrixWorld); GZ.g.position.copy(_gc); GZ.g.quaternion.copy(_gq); GZ.g.updateMatrixWorld(true);
  const d = cam.position.distanceTo(_gc), t = clamp(d * 0.0026, 0.03, 1.2); let n = 0;
  for (const [ax, u, v] of [[0, 1, 2], [1, 0, 2], [2, 0, 1]]) for (const su of [-1, 1]) for (const sv of [-1, 1]) { const m = GZ.box[n++], S = [sx, sy, sz]; _ge.set(0, 0, 0); _ge.setComponent(u, su * S[u] / 2); _ge.setComponent(v, sv * S[v] / 2); m.position.copy(_ge); _ge.set(t, t, t); _ge.setComponent(ax, S[ax] + t); m.scale.copy(_ge); }
  GZ.ax.visible = GZ.ring.visible = CON.grab; const k = d * 0.16; GZ.ax.scale.setScalar(k); GZ.ring.scale.setScalar(k); GZ.ring.quaternion.copy(_gq).invert().multiply(cam.quaternion);
}
function conRender() {
  renderer.getSize(_cs); const w = _cs.x, h = _cs.y, hb = Math.round(h * 0.26), gap = 4, keep = dome.position.clone(), dv = dust.visible, bg = scene.background;
  if (!GZ.hide) { GZ.hide = [dome]; scene.traverse((o) => { if (o === GZ.g || o.parent === GZ.g || o.layers.mask === 2) return; const m = o.material; if (o.isPoints || o.isLine || o.isSprite || (o.isMesh && m && !Array.isArray(m) && (m === HULL || m.transparent || m.blending === THREE.AdditiveBlending))) GZ.hide.push(o); }); }
  renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.setScissorTest(true); dust.visible = false;
  CON.cam.aspect = w / (h - hb - gap); CON.cam.updateProjectionMatrix(); dome.position.copy(CON.cam.position);
  renderer.setViewport(0, hb + gap, w, h - hb - gap); renderer.setScissor(0, hb + gap, w, h - hb - gap);
  // the white model
  if (CON.tex) renderer.render(scene, CON.cam);   // (X: the sewer as it is)
  else {
    GZ.was.length = 0; for (const o of GZ.hide) { GZ.was.push(o.visible); o.visible = false; }
    scene.overrideMaterial = CLAY; scene.background = CLAYBG; renderer.render(scene, CON.cam); scene.overrideMaterial = null; scene.background = bg;
    for (let i = 0; i < GZ.hide.length; i++) GZ.hide[i].visible = GZ.was[i];
  }
  // the box and the axes over it
  gzPlace(); GZ.g.visible = true; CON.cam.layers.set(1); scene.background = null; renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, CON.cam); renderer.autoClear = true; scene.background = bg; CON.cam.layers.set(0); GZ.g.visible = false;
  CON.pcam.aspect = w / hb; CON.pcam.updateProjectionMatrix(); dome.position.copy(CON.pcam.position);
  renderer.setViewport(0, 0, w, hb); renderer.setScissor(0, 0, w, hb); renderer.render(scene, CON.pcam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); dome.position.copy(keep); dust.visible = dv;
}

/* ---- small things by the ways: valves, pumps, boxes, drums, crates, vents, hatches, lamps on posts. Made in pieces by place, each drawn only when you are near. ---- */
const CHUNKS = [], _bx = new THREE.Box3(), _I4 = new THREE.Matrix4();
function chunk(cx, cy, cz, fn) { const L = mkLists(); DT = L; fn(); DT = DK; CHUNKS.push({ c: P3(MOUTH.x + cx, cy, MOUTH.z + cz), L, g: null }); }
// room to stand a thing of radius r at (x, y, z): nothing solid there, and not in the way
function freeAt(x, y, z, r, hh = 1.5) {
  _bx.min.set(x - r, y + 0.14, z - r); _bx.max.set(x + r, y + hh, z + r); if (ABY.bvh[0].intersectsBox(_bx, _I4) || ABY.bvh[1].intersectsBox(_bx, _I4) || ABY.rail.intersectsBox(_bx, _I4)) return false;
  for (const [a, b] of PATHS) { if (Math.min(a.y, b.y) > y + 2.2 || Math.max(a.y, b.y) < y - 2.2) continue; const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1); if (Math.hypot(a.x + ex * t - x, a.z + ez * t - z) < r + 0.85) return false; }
  return true;
}
// build about the origin, then turn and put in place
function placed(x, y, z, ry, fn) { const keep = DT, tmp = mkLists(); DT = tmp; fn(); DT = keep; const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); for (const k in tmp) for (const g of tmp[k]) { g.applyMatrix4(m); DT[k].push(g); } }
const O3 = (x, y, z) => new V3(x, y, z);
function pFlange(p, ax, r, col) { const a = ax.clone().normalize(); dCyl('paint', p.clone().addScaledVector(a, -0.025), p.clone().addScaledVector(a, 0.025), r * 1.7, r * 1.7, 10, col, true); }
function pValve(x, y, z, ry, col) { placed(x, y, z, ry, () => {
  dCyl('paint', O3(-0.45, 0, 0), O3(-0.45, 0.62, 0), 0.1, 0.1, 10, col); dCyl('paint', O3(0.45, 0, 0), O3(0.45, 0.62, 0), 0.1, 0.1, 10, col); dCyl('paint', O3(-0.5, 0.62, 0), O3(0.5, 0.62, 0), 0.1, 0.1, 10, col);
  for (const sx of [-0.45, 0.45]) { dCyl('paint', O3(sx, 0, 0), O3(sx, 0.04, 0), 0.19, 0.19, 10, C_DRK, true); dBox('paint', sx, 0.62, 0, 0.24, 0.24, 0.24, col, 0, true); }
  pFlange(O3(-0.17, 0.62, 0), O3(1, 0, 0), 0.1, C_DRK); pFlange(O3(0.17, 0.62, 0), O3(1, 0, 0), 0.1, C_DRK);
  dBox('paint', 0, 0.66, 0, 0.3, 0.34, 0.26, C_RED); dCyl('paint', O3(0, 0.8, 0), O3(0, 1.12, 0), 0.025, 0.025, 6, C_DRK, true);
  dTorus('paint', O3(0, 1.12, 0), O3(0, 1, 0), 0.19, 0.02, C_RED, 14); dBeam('paint', O3(-0.19, 1.12, 0), O3(0.19, 1.12, 0), 0.022, C_RED, true); dBeam('paint', O3(0, 1.12, -0.19), O3(0, 1.12, 0.19), 0.022, C_RED, true);
}); }
function pJBox(x, y, z, ry, rnd) { placed(x, y, z, ry, () => {
  dBox('paint', 0, 0.8, 0, 0.07, 1.6, 0.07, C_ST); dBox('paint', 0, 0.02, 0, 0.3, 0.04, 0.3, C_ST, 0, true);
  dBox('paint', 0, 1.3, 0.13, 0.56, 0.7, 0.2, C_GRY); dBox('paint', 0, 1.3, 0.235, 0.48, 0.62, 0.012, [0.42, 0.43, 0.42], 0, true); dBox('paint', 0.19, 1.3, 0.25, 0.03, 0.1, 0.02, C_DRK, 0, true); dBox('paint', 0, 1.67, 0.14, 0.62, 0.03, 0.26, C_GRY, 0, true);
  for (const sx of [-0.16, 0, 0.16]) dCyl('paint', O3(sx, 0, 0.13), O3(sx, 0.95, 0.13), 0.022, 0.022, 6, C_DRK, true);
});
  const c = Math.cos(ry), s = Math.sin(ry), g = new THREE.BoxGeometry(0.035, 0.035, 0.02); g.translate(x + -0.17 * c + 0.25 * s, y + 1.52, z + 0.17 * s + 0.25 * c); abAdd(g, rnd() < 0.6 ? [0.5, 3.2, 0.9] : [4.0, 0.5, 0.3], 0, GLOW2);
}
function pPump(x, y, z, ry, col) { placed(x, y, z, ry, () => {
  dBox('paint', 0, 0.07, 0, 1.5, 0.14, 0.62, C_DRK); for (const sx of [-0.66, 0.66]) for (const sz of [-0.24, 0.24]) dCyl('paint', O3(sx, 0.14, sz), O3(sx, 0.18, sz), 0.03, 0.03, 6, C_GRY, true);
  dCyl('paint', O3(-0.62, 0.45, 0), O3(0.1, 0.45, 0), 0.25, 0.25, 14, col); for (let i = 0; i < 6; i++) dCyl('paint', O3(-0.55 + i * 0.11, 0.45, 0), O3(-0.535 + i * 0.11, 0.45, 0), 0.28, 0.28, 14, col, true);
  dCyl('paint', O3(-0.7, 0.45, 0), O3(-0.62, 0.45, 0), 0.2, 0.25, 14, C_DRK, true); dBox('paint', -0.28, 0.75, 0, 0.22, 0.14, 0.2, C_GRY, 0, true);
  dCyl('paint', O3(0.1, 0.45, 0), O3(0.22, 0.45, 0), 0.08, 0.08, 8, C_DRK, true); dCyl('paint', O3(0.22, 0.45, 0), O3(0.46, 0.45, 0), 0.31, 0.31, 14, C_BLU);
  dCyl('paint', O3(0.34, 0.6, 0), O3(0.34, 1.15, 0), 0.085, 0.085, 10, C_BLU); pFlange(O3(0.34, 0.95, 0), O3(0, 1, 0), 0.085, C_DRK);
  dCyl('paint', O3(0.34, 1.15, 0), O3(0.34, 1.15, -0.5), 0.085, 0.085, 10, C_BLU, true); dCyl('paint', O3(0.34, 1.15, -0.5), O3(0.34, 0, -0.5), 0.085, 0.085, 10, C_BLU);
  dCyl('paint', O3(0.46, 0.45, 0), O3(0.72, 0.45, 0), 0.1, 0.1, 10, C_BLU, true); pFlange(O3(0.6, 0.45, 0), O3(1, 0, 0), 0.1, C_DRK); dCyl('paint', O3(0.72, 0.45, 0), O3(0.72, 0, 0), 0.1, 0.1, 10, C_BLU, true);
}); }
function pDrum(x, y, z, col) { dCyl('paint', P3(x, y, z), P3(x, y + 0.88, z), 0.29, 0.29, 14, col); for (const h of [0.02, 0.3, 0.58, 0.86]) dCyl('paint', P3(x, y + h, z), P3(x, y + h + 0.025, z), 0.305, 0.305, 14, col, true); dCyl('paint', P3(x + 0.14, y + 0.88, z), P3(x + 0.14, y + 0.9, z), 0.04, 0.04, 6, C_DRK, true); }
function pCrate(x, y, z, s, ry, col) { dBox('paint', x, y + s * 0.4, z, s, s * 0.8, s * 0.8, col, ry); dBox('paint', x, y + s * 0.8 + 0.015, z, s * 1.04, 0.03, s * 0.84, C_DRK, ry, true); dBox('paint', x, y + 0.03, z, s * 1.04, 0.06, s * 0.84, C_DRK, ry, true); }
function pVent(x, y, z) { dCyl('paint', P3(x, y, z), P3(x, y + 1.25, z), 0.17, 0.17, 12, C_GRY); pFlange(P3(x, y + 0.03, z), P3(0, 1, 0), 0.15, C_DRK); dCyl('paint', P3(x, y + 1.33, z), P3(x, y + 1.5, z), 0.3, 0.06, 12, C_GRY, true); for (let i = 0; i < 3; i++) { const a = i * 2.094; dBeam('paint', P3(x + Math.cos(a) * 0.15, y + 1.2, z + Math.sin(a) * 0.15), P3(x + Math.cos(a) * 0.22, y + 1.36, z + Math.sin(a) * 0.22), 0.02, C_DRK, true); } VENTS.push({ p: P3(MOUTH.x + x, y + 1.5, MOUTH.z + z) }); }
function pHatch(x, y, z, ry) { placed(x, y + 0.02, z, ry, () => { dBox('plate', 0, 0, 0, 0.95, 0.03, 0.95, WHITE, 0, true); for (const [sx, sz, w, d] of [[0, 0.49, 1.06, 0.06], [0, -0.49, 1.06, 0.06], [0.5, 0, 0.06, 0.92], [-0.5, 0, 0.06, 0.92]]) dBox('haz', sx, 0.005, sz, w, 0.04, d, WHITE, 0, true); dBeam('paint', O3(-0.12, 0.05, 0.3), O3(0.12, 0.05, 0.3), 0.025, C_DRK, true); }); }
function pPuddle(x, y, z, s, ry = 0) { const c = Math.cos(ry) * s, k = Math.sin(ry) * s, q = (u, v) => P3(x + u * c + v * k, y + 0.03, z - u * k + v * c), uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; let i = 0; dFlat('decal', q(-1, 1), q(1, 1), q(1, -1), q(-1, -1), WHITE, true, () => uv[i++]); }
// a tray of cables on posts
function pTray(a, b, fy) { const d = new V3().subVectors(b, a), len = d.length(); d.normalize(); const m = new V3().addVectors(a, b).multiplyScalar(0.5), ry = Math.atan2(d.x, d.z);
  dBox('paint', m.x, m.y, m.z, 0.32, 0.02, len, C_GRY, ry, true); for (const s of [-0.16, 0.16]) dBox('paint', m.x + Math.cos(ry) * s, m.y + 0.04, m.z - Math.sin(ry) * s, 0.015, 0.08, len, C_GRY, ry, true);
  for (const [s, r, c] of [[-0.09, 0.028, C_DRK], [0, 0.035, [0.05, 0.05, 0.06]], [0.09, 0.024, C_RED]]) dCyl('paint', P3(a.x + Math.cos(ry) * s, a.y + 0.04, a.z - Math.sin(ry) * s), P3(b.x + Math.cos(ry) * s, b.y + 0.04, b.z - Math.sin(ry) * s), r, r, 6, c, true);
  for (let s = 0.5; s < len; s += 3) { const p = a.clone().addScaledVector(d, s); dBox('paint', p.x, (p.y + fy) / 2, p.z, 0.06, p.y - fy, 0.06, C_ST); dBox('paint', p.x, p.y - 0.03, p.z, 0.4, 0.04, 0.05, C_ST, ry, true); } }
const PCOL = [C_BLU, C_GRN, C_GRY, C_RED, C_YEL, [0.30, 0.20, 0.12]];
// n things strewn over a rectangle of floor, wherever there is room
function scatter(seed, x0, x1, z0, z1, y, n) {
  chunk((x0 + x1) / 2, y, (z0 + z1) / 2, () => {
    const rnd = rng(seed), own = []; let got = 0;
    for (let i = 0; i < n * 8 && got < n; i++) {
      const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()), k = Math.floor(rnd() * 10), ry = Math.floor(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.24, r = [0.75, 0.45, 0.95, 0.75, 0.8, 0.4, 0.75, 0.45, 0.9, 0.75][k], col = PCOL[Math.floor(rnd() * PCOL.length)];
      if (!freeAt(x, y, z, r) || own.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 0.25)) continue; own.push([x, z, r]); got++;
      if (k === 0 || k === 9) { pValve(x, y, z, ry, col); if (rnd() < 0.5) pPuddle(x + 0.5, y, z + 0.3, 0.7 + rnd() * 0.5, rnd() * 6); }
      else if (k === 1) pJBox(x, y, z, ry, rnd);
      else if (k === 2) { pPump(x, y, z, ry, col); pPuddle(x + (rnd() - 0.5) * 0.8, y, z + (rnd() - 0.5) * 0.8, 0.8 + rnd() * 0.7, rnd() * 6); }
      else if (k === 3) { const m = 1 + Math.floor(rnd() * 3); for (let j = 0; j < m; j++) pDrum(x + (j === 1 ? 0.6 : j === 2 ? 0.28 : 0) - 0.3, y, z + (j === 2 ? 0.55 : 0) - 0.15, PCOL[Math.floor(rnd() * PCOL.length)]); if (rnd() < 0.4) pPuddle(x, y, z + 0.5, 0.6, rnd() * 6); }
      else if (k === 4) { const s = 0.7 + rnd() * 0.5; pCrate(x, y, z, s, ry, rnd() < 0.5 ? C_GRN : [0.33, 0.27, 0.17]); if (rnd() < 0.5) pCrate(x + Math.cos(ry) * 0.05, y + s * 0.8 + 0.03, z, s * 0.62, ry + 0.3, C_GRY); }
      else if (k === 5) pVent(x, y, z);
      else if (k === 6) { pHatch(x, y, z, ry); }
      else if (k === 7) rnd();   // (a lamp on a post stood here: the place is left empty, the number it drew is still drawn)
      else if (k === 8) { pPuddle(x, y, z, 0.9 + rnd() * 0.8, rnd() * 6); const top = abRay(x, y + 60, z, 0, -1, 0, 59.5); if (top && top.point.y > y + 2.5) DRIPS2.push({ x, z, top: top.point.y, bot: y, y: 0, v: 0, wait: rnd() * 3, gap: 0.8 + rnd() * 2.5 }); }
    }
  });
}
// a tray of cables along a line (a row of lamps on posts stood along each of these lines once)
function lampRow(seed, a, b, every, tray) {
  chunk((a.x + b.x) / 2, a.y, (a.z + b.z) / 2, () => {
    if (tray) pTray(P3(a.x + tray[0], a.y + 2.2, a.z + tray[1]), P3(b.x + tray[0], b.y + 2.2, b.z + tray[1]), a.y); });
}
{
  // the machine floor
  for (let i = 0; i < 4; i++) scatter(700 + i, 24.5 + i * 25.5, 24.5 + (i + 1) * 25.5, -76.6, -72.8, -30, 7);
  for (let i = 0; i < 3; i++) { scatter(710 + i, 30 + i * 31, 30 + (i + 1) * 31, -41.4, -34.6, -30, 8); scatter(720 + i, 30 + i * 30, 30 + (i + 1) * 30, -6.6, -1.2, -30, 7); scatter(730 + i, 23.8, 33, -76 + i * 24, -52 + i * 24, -30, 6); }
  scatter(740, 66.6, 73.4, -72, -42, -30, 6); scatter(741, 66.6, 71.6, -34, -8, -30, 5); scatter(742, 118.5, 125.4, -72, -8, -30, 9);
  lampRow(750, P3(26, -30, -75.2), P3(124, -30, -75.2), 16, [0, 1.2]); lampRow(751, P3(31, -30, -38), P3(121, -30, -38), 18); lampRow(752, P3(24.6, -30, -70), P3(24.6, -30, -6), 16);
  // the middle floor: its avenue, its south edge
  for (let i = 0; i < 3; i++) scatter(800 + i, 44, 63, -151 + i * 21.5, -129.5 + i * 21.5, -82, 10);
  scatter(810, 10, 30, -90.5, -86.2, -82, 6); scatter(811, 30, 50, -90.5, -86.2, -82, 6); scatter(812, 8.4, 12, -128, -112, -82, 4); scatter(813, 12, 44, -120.6, -117.4, -82, 5);
  lampRow(820, P3(49.4, -82, -149), P3(49.4, -82, -89), 15, [-0.6, 0]); lampRow(821, P3(12, -82, -119), P3(46, -82, -119), 17);
  // the deep floor: by the stairs, the aisle south, the pit's rim
  scatter(900, 44, 66, -172, -140, ADECK, 12); for (let i = 0; i < 3; i++) scatter(901 + i, 54.4, 61.6, -140 + i * 27, -113 + i * 27, ADECK, 7);
  for (let i = 0; i < 3; i++) scatter(910 + i, 35.5, 52, -250 + i * 30, -220 + i * 30, ADECK, 9);
  scatter(920, -33, 0, -158.6, -145.5, ADECK, 9); scatter(921, 0, 33, -158.6, -145.5, ADECK, 9); scatter(922, 8.4, 15.6, -96, -66, ADECK, 7);
  scatter(923, -52, -35.5, -250, -205, ADECK, 9); scatter(924, -52, -35.5, -205, -160, ADECK, 9); scatter(925, -33, 33, -264, -251.6, ADECK, 10);
  lampRow(930, P3(58, ADECK, -64), P3(58, ADECK, -142), 20); lampRow(931, P3(42, ADECK, -162), P3(42, ADECK, -248), 22, [1.2, 0]);
  // the bottom of the pit: the same small things, and what has come down from above
  scatter(940, -33, -1, -204, -161.5, PITF, 12); scatter(941, 1, 30.5, -204, -161.5, PITF, 11); scatter(942, -33, -1, -249, -206, PITF, 12); scatter(943, 1, 33, -249, -206, PITF, 12);
  lampRow(950, P3(-26, PITF, -205), P3(26, PITF, -205), 13); lampRow(951, P3(30.2, PITF, -246), P3(30.2, PITF, -188), 14.5, [0.9, 0]); lampRow(952, P3(-28, PITF, -163.2), P3(26, PITF, -163.2), 18); lampRow(953, P3(-30, PITF, -236), P3(-30, PITF, -166), 18.5);
  for (const [seed, lx0, lx1] of [[960, -33, 0], [961, 0, 33]]) chunk((lx0 + lx1) / 2, PITF, -205, () => {
    const rnd = rng(seed), y = PITF, own = [], room = (x, z, r) => freeAt(x, y, z, r) && !own.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 0.2) && (own.push([x, z, r]), true);
    const at = () => [lerp(lx0 + 1.5, lx1 - 1.5, rnd()), lerp(PIT.z0 + 1.5, PIT.z1 - 1.5, rnd()), rnd() * 6.283];
    // sludge under the drains, and standing here and there
    for (const [ox, oz] of PIT.outs) if (ox >= lx0 && ox < lx1) { pPuddle(ox, y, oz, 3.4, rnd() * 6); pPuddle(ox + (rnd() - 0.5) * 3, y + 0.004, oz + (rnd() - 0.5) * 3, 2.2, rnd() * 6); }
    for (let i = 0; i < 9; i++) { const [x, z, ry] = at(); pPuddle(x, y + 0.002 * i, z, 1.6 + rnd() * 3.2, ry); }
    for (let i = 0; i < 46; i++) {
      const [x, z, ry] = at(), k = Math.floor(rnd() * 5), c = Math.cos(ry), s = Math.sin(ry), col = PCOL[Math.floor(rnd() * PCOL.length)];
      if (k === 0) {   // a length of hand rail from the rim
        const L = 1.6 + rnd() * 2.6; if (!room(x, z, L / 2)) continue;
        for (const o of [-0.27, 0.27]) dBeam('paint', P3(x - c * L / 2 - s * o, y + 0.035, z + s * L / 2 - c * o), P3(x + c * L / 2 - s * o, y + 0.035 + (o > 0 ? 0.0 : 0.05), z - s * L / 2 - c * o), 0.055, C_YEL, true);
        for (let t = -L / 2 + 0.1; t < L / 2; t += 0.95) dBeam('paint', P3(x + c * t + s * 0.27, y + 0.04, z - s * t + c * 0.27), P3(x + c * t - s * 0.27, y + 0.04, z - s * t - c * 0.27), 0.05, C_YEL, true);
      } else if (k === 1) {   // a sheet of plate, one edge up on a block
        if (!room(x, z, 0.95)) continue; const w = 0.9 + rnd() * 0.5;
        dBox('paint', x + c * 0.55, y + 0.14, z - s * 0.55, 0.34, 0.28, 0.5, C_GRY, ry); const pt = (u, v, h) => P3(x + c * u + s * v, y + h, z - s * u + c * v); dFlat('plate', pt(-0.8, w / 2, 0.025), pt(0.72, w / 2, 0.3), pt(0.72, -w / 2, 0.3), pt(-0.8, -w / 2, 0.025), WHITE, true);
      } else if (k === 2) {   // a drum on its side, dented in
        if (!room(x, z, 0.6)) continue;
        dCyl('paint', P3(x - c * 0.44, y + 0.29, z + s * 0.44), P3(x + c * 0.44, y + 0.29, z - s * 0.44), 0.29, 0.27, 14, col); for (const t of [-0.42, -0.14, 0.14, 0.42]) dCyl('paint', P3(x + c * (t - 0.012), y + 0.29, z - s * (t - 0.012)), P3(x + c * (t + 0.012), y + 0.29, z - s * (t + 0.012)), 0.305, 0.305, 14, col, true);
        if (rnd() < 0.6) pPuddle(x + s * 0.5, y + 0.02, z + c * 0.5, 0.7 + rnd() * 0.6, ry);
      } else if (k === 3) {   // a length of pipe, a flange on each end
        const L = 2.2 + rnd() * 3.2, r = 0.14 + rnd() * 0.12; if (!room(x, z, L / 2 + 0.2)) continue;
        dCyl('paint', P3(x - c * L / 2, y + r, z + s * L / 2), P3(x + c * L / 2, y + r, z - s * L / 2), r, r, 12, col, false, true); for (const e of [-1, 1]) dCyl('paint', P3(x + e * c * (L / 2 - 0.05), y + r, z - e * s * (L / 2 - 0.05)), P3(x + e * c * L / 2, y + r, z - e * s * L / 2), r * 1.55, r * 1.55, 12, C_DRK, true);
      } else {   // rubble
        if (!room(x, z, 0.9)) continue;
        for (let j = 0; j < 6; j++) { const q = 0.16 + rnd() * 0.3, a = rnd() * 6.283, d = rnd() * 0.75; dBox('paint', x + Math.cos(a) * d, y + q * 0.35, z + Math.sin(a) * d, q * 1.3, q * 0.7, q, [0.3 + rnd() * 0.08, 0.3 + rnd() * 0.06, 0.29], rnd() * 3, true); }
      }
    }
  });
}
/* ---- join the close-up pieces ---- */
const detMesh = (list, key) => { const m = new THREE.Mesh(mergeGeometries(list, false), DM[key]); if (DORD[key] !== undefined) m.renderOrder = DORD[key]; return m; };
let detTris = 0;
{
  for (const k in DK) if (DK[k].length) { const m = detMesh(DK[k], k); detTris += m.geometry.index.count / 3; AG.add(m); }
  const all = [];
  for (const c of CHUNKS) { c.g = new THREE.Group(); c.g.visible = false; let r = 0; for (const k in c.L) if (c.L[k].length) { const m = detMesh(c.L[k], k); m.geometry.computeBoundingSphere(); r = Math.max(r, m.geometry.boundingSphere.radius); detTris += m.geometry.index.count / 3; c.g.add(m); for (const g of c.L[k]) all.push(g); } c.r = r; AG.add(c.g); }
  if (all.length) ABY.bvh.push(colTree(all));
  for (const c of CHUNKS) for (const k in c.L) { c.L[k].forEach((g) => g.dispose()); } for (const k in DK) DK[k].forEach((g) => g.dispose());
  if (GLOW2.length) AG.add(new THREE.Mesh(mergeGeometries(GLOW2, false), glowMat));
}

/* ---- far lamps: points of light on the machines, some of them red and winking ---- */
const PXK = () => renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan((camera.fovEff || camera.fov) * Math.PI / 360));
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
  // the lights of a platform that rides up and down go with it
  for (const a of ARMS) { const Q = a.lift && a.lift.lights; if (!Q || !Q.length) continue; const m = Q.length / 5, lp = new Float32Array(m * 3), lc = new Float32Array(m * 3), ls = new Float32Array(m * 2);
    for (let i = 0; i < m; i++) { const k = Q[i * 5 + 3]; lp.set([Q[i * 5], Q[i * 5 + 1], Q[i * 5 + 2]], i * 3); lc.set(K[k], i * 3); ls[i * 2] = Q[i * 5 + 4]; ls[i * 2 + 1] = (k === 2 ? -1 : 1) * (0.05 + rnd()); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('aCol', new THREE.BufferAttribute(lc, 3)); lg.setAttribute('aSz', new THREE.BufferAttribute(ls, 2));
    const q = new THREE.Points(lg, lightMat); q.frustumCulled = false; a.g.add(q); }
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
/* ---- the pit's water (user 2026-12-16): the valve on the east rim lets it in, it fills the pit fast, and you dive to the small door at the
   bottom: a lift, up to the tower's roof (towertop.html: the freight lift, the cable car to the Spire). Kept in the save (sewerPitWater). ---- */
const PFOG = new THREE.Color(0x0e3a46);
const PITW = { open: false, y: PITF, top: ADECK - 0.6, T: 14, ride: -1, gone: false, near: false, pr: null, snd: 0, mesh: null, wheel: null, door: null };
const PTINT = { on: false, el: document.createElement('div') }; PTINT.el.style.cssText = 'position:fixed;inset:0;background:radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0) 45%, rgba(0,8,12,.55) 100%);opacity:0;pointer-events:none;z-index:3;transition:opacity .25s'; document.body.appendChild(PTINT.el);   // (under the pit's water: the view goes teal)
const pitIn = (x, z) => (x > PIT.x0 && x < PIT.x1 && z > PIT.z0 && z < PIT.z1) || (x > PIT.x0 - 7.2 && x <= PIT.x0 && Math.abs(z - PITD.z) < 1.5);   // (the pit, and the small door's way through its wall)
const pitWet = (x, y, z) => PITW.y > PITF + 0.05 && pitIn(x, z) && y + 0.9 < PITW.y;
{ const g = new THREE.PlaneGeometry(PIT.x1 - PIT.x0, PIT.z1 - PIT.z0); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: abyssU.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vP;
      void main() { float w = sin(vP.x * 0.9 + uTime * 1.3) * sin(vP.y * 0.7 - uTime * 1.1) + 0.6 * sin((vP.x + vP.y) * 1.9 + uTime * 2.3) + 0.4 * sin((vP.x - vP.y) * 3.1 - uTime * 1.7);
        float hl = smoothstep(1.1, 1.9, w); gl_FragColor = vec4(mix(vec3(0.015, 0.06, 0.07), vec3(0.34, 0.5, 0.52), hl * 0.55) + 0.02 * w, gl_FrontFacing ? 0.88 : 0.55); }` });
  PITW.mesh = new THREE.Mesh(g, m); PITW.mesh.position.set((PIT.x0 + PIT.x1) / 2, PITF, (PIT.z0 + PIT.z1) / 2); PITW.mesh.visible = false; PITW.mesh.renderOrder = 4; AG.add(PITW.mesh);
  PITW.wheel = aPart(() => { aTorus(P3(0, 0, 0), P3(0, 1, 0), 0.44, 0.05, [0.5, 0.09, 0.06], 24); aBox(0, 0, 0, 0.86, 0.05, 0.07, [0.5, 0.09, 0.06]); aBox(0, 0, 0, 0.07, 0.05, 0.86, [0.5, 0.09, 0.06]); aCyl(P3(0, -0.14, 0), P3(0, 0.06, 0), 0.07, 0.07, 10, PAL.iron); });
  PITW.wheel.position.set(PITV.x, ADECK + 1.16, PITV.z); AG.add(PITW.wheel);
  PITW.door = aPart(() => { aBox(0, PITD.h / 2, 0, 0.07, PITD.h, 2 * PITD.hw, PAL.iron); for (const k of [0.5, 1.1, 1.7]) aBox(0.04, k, 0, 0.02, 0.06, 2 * PITD.hw - 0.2, PAL.ochre); });   // (a shutter, down out of the wall over the car's mouth)
  PITW.door.position.set(PIT.x0 - 3.9, PITF + PITD.h, PITD.z); AG.add(PITW.door);
  if (window.SCF_SAVE && window.SCF_SAVE.get('sewerPitWater')) { PITW.open = true; PITW.y = PITW.top; } }
// The small door's lamp throws a shaft of light up the wall and a pool on the floor before it, seen from the rim and through the water
// (user 2026-12-22: nothing told you the way out was down there). No lamp of its own: one soft tube and one disc, added on top.
const PITL = (() => { const H = 165, seg = 28, pos = [], idx = [], c = P3(PIT.x0 + 1.9, PITF, PITD.z);
  for (let j = 0; j <= 10; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, t = j / 10, r = 1.3 + 6.2 * t; pos.push(Math.cos(a) * r, 0.03 + H * t, Math.sin(a) * r); }
  for (let j = 0; j < 10; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const n0 = pos.length / 3; for (const [x, z] of [[-1.85, -7], [7, -7], [7, 7], [-1.85, 7]]) pos.push(x, 0.05, z); idx.push(n0, n0 + 2, n0 + 1, n0, n0 + 3, n0 + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { uTime: abyssU.uTime, uH: { value: H } },
    vertexShader: 'varying vec3 vP; varying vec3 vW; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uH; varying vec3 vP, vW;
      void main() { vec3 V = cameraPosition - vW; float d = length(V), a; V /= d;
        if (vP.y < 0.06) { float r = length(vP.xz) / 6.6; a = pow(max(0.0, 1.0 - r), 2.0) * 1.5; }
        else { float t = vP.y / uH; vec2 n = normalize(vP.xz); float e = abs(dot(n, normalize(V.xz + 1e-5))); e = mix(e, 0.55, smoothstep(0.8, 0.99, abs(V.y)));   // (soft at its sides; looked at along its length, even)
          a = e * e * pow(1.0 - t, 1.1) * mix(0.3, 0.8, smoothstep(25.0, 130.0, d)) * (0.94 + 0.06 * sin(uTime * 0.7 + vP.y * 0.11)); a *= smoothstep(0.4, 5.0, d); }
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a * exp(-d * 0.0012), 1.0); }` });
  const M = new THREE.Mesh(g, m); M.position.copy(c); M.renderOrder = 5; AG.add(M); return M; })();
function pitOpen() { if (PITW.open) return; PITW.open = true; if (window.SCF_SAVE) window.SCF_SAVE.set('sewerPitWater', true); noiseHit(0.4, 900, 200, 0.5); toneHit(0.2, 180, 90, 0.5); }
function stepPit(dt) {
  const W = PITW, x = player.pos.x - MOUTH.x, y = player.pos.y, z = player.pos.z - MOUTH.z, live = ABY.on && !CON.on && LIFE.dead < 0;
  W.near = live && !W.open && Math.hypot(x - PITV.x, z - PITV.z) < 2.4 && Math.abs(y - ADECK) < 1.5;
  if (window.SCF_CTL) { if (!W.pr && W.near) W.pr = window.SCF_CTL.prompt('sewerValve'); if (W.pr) { if (W.near) W.pr.show('E', 'Valve'); else W.pr.hide(); } }
  if (W.open && W.y < W.top) { W.y = Math.min(W.top, W.y + (W.top - PITF) / W.T * dt); W.wheel.rotation.y += dt * 5; W.snd -= dt; if (W.snd <= 0) { W.snd = 0.35; noiseHit(0.22, 500, 120, 0.5); } }
  W.mesh.visible = W.y > PITF + 0.02; W.mesh.position.y = W.y;
  // through the small door: the car shuts, hums, and goes up
  if (W.ride < 0 && live && y < PITF + 1.5 && x < PIT.x0 - 4.5 && Math.abs(z - PITD.z) < 1.2) { W.ride = 0; if (window.SCF_WATCH && window.SCF_WATCH.cancel) window.SCF_WATCH.cancel(); }
  if (W.ride >= 0) {
    W.ride += dt; const t = W.ride, k = 1 - Math.exp(-dt * 5); player.vel.set(0, 0, 0);
    player.pos.x += (MOUTH.x + PITD.x - player.pos.x) * k; player.pos.z += (MOUTH.z + PITD.z - player.pos.z) * k; player.pos.y = player.eyeY = PITF; player.onGround = true;
    W.door.position.y = PITF + PITD.h * (1 - ease(clamp(t / 0.9, 0, 1)));
    if (t > 1.2) { ABY.dip = 0.012 * Math.sin(t * 41) + 0.008 * Math.sin(t * 17); W.snd -= dt; if (W.snd <= 0) { W.snd = 0.4; toneHit(0.1, 52, 64, 0.6); } }
    if (t > 3.2) { VEIL.style.background = '#000'; VEIL.style.opacity = clamp((t - 3.2) / 0.8, 0, 1).toFixed(3); }
    if (t > 4.1 && !W.gone) { W.gone = true; const u = 'towertop.html'; if (window.scfGo) window.scfGo(u, { bg: '#000' }); else location.href = u; }
  }
}
addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && PITW.near && !paused()) { pitOpen(); e.stopImmediatePropagation(); } }, true);
const dust = (() => { const n = 700, pos = new Float32Array(n * 3), rnd = rng(99); for (let i = 0; i < n * 3; i++) pos[i] = rnd() * 28; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const p = new THREE.Points(g, dustMat); p.frustumCulled = false; p.visible = false; scene.add(p); return p; })();
// the light gate's middle is not a flat white disc but a round tunnel seen in depth (user 2026-12-16): each pixel's ray is followed into a
// tube behind the frame: ribbed walls near the mouth, rings of light running inwards, all of it lost in white far in
const gateDeep = (() => { const c = HI.door, R = 3.09, g = new THREE.CircleGeometry(R, 48); g.rotateY(Math.PI / 2);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: abyssU.uTime, uC: { value: new V3(MOUTH.x + c.x + 0.13, c.y, MOUTH.z + c.z) }, uR: { value: R } }, toneMapped: false,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uR; uniform vec3 uC; varying vec3 vW;
      void main() { vec3 d = normalize(vW - cameraPosition); vec2 q = vW.yz - uC.yz, e = d.yz; float L = 46.0, s = L;
        float a = dot(e, e), b = dot(q, e), cc = dot(q, q) - uR * uR;
        if (a > 1e-6) { float t = (-b + sqrt(max(0.0, b * b - a * cc))) / a; s = min(L, max(0.0, -d.x * t)); }
        float k = s / L, ang = atan(q.y + e.y * (s / max(1e-4, -d.x)), q.x + e.x * (s / max(1e-4, -d.x)));
        float rib = smoothstep(0.42, 0.5, abs(fract(s / 2.6) - 0.5)), seam = smoothstep(0.46, 0.5, abs(fract(ang * 1.9099) - 0.5));
        float run = pow(0.5 + 0.5 * sin(s * 0.9 + uTime * 2.6), 6.0);   // (rings of light running inwards)
        vec3 wall = vec3(0.50, 0.46, 0.40) * (1.0 - 0.45 * rib) * (1.0 - 0.25 * seam) * (0.55 + 0.45 * exp(-s * 0.08));
        vec3 col = mix(wall, vec3(4.6, 4.2, 3.5), smoothstep(0.02, 0.85, k) * smoothstep(0.02, 0.85, k)) + vec3(1.6, 1.4, 1.0) * run * (0.25 + k);
        if (s >= L - 0.01) col = vec3(4.6, 4.2, 3.5);
        gl_FragColor = vec4(col, 1.0); }` });
  const o = new THREE.Mesh(g, m); o.position.set(c.x + 0.13, c.y, c.z); AG.add(o); return o; })();
// the open light gate breathes motes of light: they drift in towards it from the deck and flicker, so it reads as a way in (user 2026-12-16)
const gateMotes = (() => { const n = 340, pos = new Float32Array(n * 3), sd = new Float32Array(n * 3), rnd = rng(417); for (let i = 0; i < n * 3; i++) sd[i] = rnd();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: abyssU.uTime, uPx: lightMat.uniforms.uPx }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; attribute vec3 aSeed; varying float vA;
      void main() { float k = fract(aSeed.x + uTime * (0.07 + 0.09 * aSeed.z)), ang = aSeed.y * 6.2832 + uTime * (0.25 + 0.5 * aSeed.x) * (aSeed.z > 0.5 ? 1.0 : -1.0);
        float rad = mix(1.6 + 4.2 * aSeed.z, 0.8 + 3.0 * aSeed.z, k), x = mix(6.5, 0.15, k * k);
        vec3 p = vec3(x, sin(ang) * rad + 0.25 * sin(uTime * 1.3 + aSeed.y * 40.0), cos(ang) * rad);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
        float fl = 0.5 + 0.5 * sin(uTime * (2.0 + 6.0 * aSeed.y) + aSeed.x * 50.0); fl = fl * fl * (0.6 + 0.4 * sin(uTime * 0.9 + aSeed.z * 20.0));
        vA = fl * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.92, 1.0, k)) * smoothstep(0.2, 0.9, d);
        gl_PointSize = clamp((0.09 + 0.12 * aSeed.x) * uPx / max(0.3, d), 2.0, 22.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float c = (1.0 - smoothstep(0.0, 1.0, r)); gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * (c * c * 1.6 + step(r, 0.25) * 0.8) * vA, 1.0); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.position.copy(HI.door); AG.add(o); return o; })();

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
let AC = null, master = null, masterLP = null, rushG = null, weirG = null, weirPan = null, plinkOut = null, droneG = null, dronePan = null, windG = null, roarG = null, hissG = null, noiseBuf = null;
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
  // the drift: a low roar, and the hiss of spray
  const qlp = AC.createBiquadFilter(); qlp.type = 'lowpass'; qlp.frequency.value = 480; roarG = AC.createGain(); roarG.gain.value = 0; src.connect(qlp); qlp.connect(roarG); roarG.connect(master);
  const qhp = AC.createBiquadFilter(); qhp.type = 'highpass'; qhp.frequency.value = 2200; hissG = AC.createGain(); hissG.gain.value = 0; src.connect(qhp); qhp.connect(hissG); hissG.connect(master);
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
  const wet = ride.on ? 0.2 : where.reg < 0 ? 1 : regions[where.reg].wet;
  rushG.gain.setTargetAtTime(0.085 * wet, t, 0.3);
  weirG.gain.setTargetAtTime(0.012 * wet + 0.11 / (1 + dist * dist * 0.012), t, 0.2);
  if (weirPan) weirPan.pan.setTargetAtTime(clamp((dx * cy - dz * sy) / Math.max(1, dist), -1, 1) * 0.7, t, 0.15);
  // the hum grows as the abyss nears, and comes from where it is
  const mx = MOUTH.x - p.x, mz = MOUTH.z - p.z, md = Math.hypot(mx, mz), near = sstep(170, 6, md);
  droneG.gain.setTargetAtTime(zone.out ? 0.3 : 0.008 + 0.26 * near * near, t, 0.4);
  if (dronePan) dronePan.pan.setTargetAtTime(zone.out ? 0 : clamp((mx * cy - mz * sy) / Math.max(1, md), -1, 1) * 0.6, t, 0.2);
  windG.gain.setTargetAtTime(zone.out ? 0.05 : 0.03 * sstep(45, 4, md), t, 0.5);
  masterLP.frequency.setTargetAtTime(zone.under ? 320 : 20000, t, zone.under ? 0.02 : 0.25);
  // the fast water: loudest in the tight pipes, heard from the tunnel at the passages' doors, and under the fall in the abyss
  let roar = 0, hiss = 0;
  if (ride.on && ride.phase === 'drift') { const s = ride.s, tight = s >= 286 && s < 374 ? 1 : s >= 374 && s < 450 ? 0.2 + 0.5 * sstep(386, 374, s) : 0.62; roar = 0.1 + 0.2 * tight; hiss = 0.015 + 0.04 * Math.min(1.5, rTurb(s, ride.u)); }
  else if (ride.on) { roar = ride.phase === 'fall' ? 0.3 : 0.2; hiss = 0.07; }
  else {
    for (const sl of SLIDES) { const d2 = (sl.sump.x - p.x) * (sl.sump.x - p.x) + (sl.sump.y - p.y) * (sl.sump.y - p.y) + (sl.sump.z - p.z) * (sl.sump.z - p.z); roar += 0.2 / (1 + d2 * 0.03); hiss += 0.035 / (1 + d2 * 0.05); }
    if (zone.out) { const d2 = (MOUTH.x + OUT.x - p.x) * (MOUTH.x + OUT.x - p.x) + (TK.wy - p.y) * (TK.wy - p.y) + (MOUTH.z + FALL.hit - p.z) * (MOUTH.z + FALL.hit - p.z); roar += 0.24 / (1 + d2 * 0.0012); hiss += 0.07 / (1 + d2 * 0.004); }
  }
  roarG.gain.setTargetAtTime(roar, t, 0.25); hissG.gain.setTargetAtTime(hiss, t, 0.2);
}

/* ---------------------------------------------------------------- */
/* you                                                               */
/* ---------------------------------------------------------------- */
const H = 1.7, EYE = 0.12, R = R0, GRAV = 19, JUMP = 5.2, WALK = 3.6, RUN = 6.0;
const player = { pos: new V3(-2.1, 0, 1.6), vel: new V3(), yaw: -0.07, pitch: -0.03, onGround: true, eyeY: 0 };
const zone = { out: false, under: false, see: false, pit: false };   // out in the abyss / under the shaft's water / the abyss is drawn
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
  floor30: { p: [MOUTH.x + 62, -30, MOUTH.z - 38], yaw: -1.1, pitch: 0.02 },
  floor82: { p: [MOUTH.x + 53.5, -82, MOUTH.z - 120], yaw: 0.25, pitch: 0.05 },
  floor150: { p: [MOUTH.x + 57, -150, MOUTH.z - 146], yaw: 1.0, pitch: 0.55 },
  tower: { p: [MOUTH.x - 22, -39.58, MOUTH.z - 232], yaw: 0.35, pitch: -0.3 },
  pitfloor: { p: [MOUTH.x + 22, PITF, MOUTH.z - 190], yaw: 0.9, pitch: 0.12 },
};
SPAWNS.console = { p: [MOUTH.x + HI.con.x, HI.con.y, MOUTH.z + HI.con.z], yaw: 0, pitch: -0.3 };
// how you came in: by the tunnel (or a debug start), up the flooded shaft from the pool, or through the Shepherd's light gate. It says where
// you start again when you die (mode), whether the chimney things are there (foes) and whether you have the tower's pistol (gun).
const ENTRY = { mode: 'tunnel', foes: false, gun: false };
function toArrival() {
  const a = HI.arr, y = abFloor(a.x, a.y, a.z); snapLights = true;
  player.pos.set(MOUTH.x + a.x, y === null ? a.y : y, MOUTH.z + a.z); player.vel.set(0, 0, 0); player.yaw = HI.yaw; player.pitch = HI.pitch; player.eyeY = player.pos.y; player.onGround = true;
  ABY.on = true; ABY.fallTop = player.pos.y; ABY.lad = ABY.auto = null; where.reg = ABR.i;
}
// coming up out of the flooded shaft: the camera is moved for you (under water, up, out over the rim), then you have it
let arrive = null, snapLights = true;
function spawn() {
  ride.on = false; ride.phase = ''; ride.under = false; ABY.on = false; ABY.lad = ABY.auto = null;
  const h = location.hash.slice(1); let from = null, gun = false; try { from = sessionStorage.getItem('scfFrom'); if (from === 'poolShaft' || from === 'shepherd') sessionStorage.removeItem('scfFrom'); gun = sessionStorage.getItem('scfGun') === '1'; } catch (e) { /* private mode */ }
  const shep = h === 'fromshepherd' || h === 'enemies' || (from === 'shepherd' && h !== 'frompool' && !SPAWNS[h]);
  ENTRY.mode = shep ? 'shepherd' : h === 'frompool' || from === 'poolShaft' ? 'pool' : 'tunnel'; ENTRY.foes = shep; ENTRY.gun = gun || h === 'enemies';
  if (window.SCF_WATCH && window.SCF_WATCH.cancel) window.SCF_WATCH.cancel();
  if (shep) { arrive = null; toArrival(); return; }
  if (h === 'frompool' || from === 'poolShaft') { arrive = { t: 0, wet: false }; player.pos.set(-2.45, 0, 1.75); player.vel.set(0, 0, 0); player.yaw = -0.07; player.pitch = -0.03; player.eyeY = 0; player.onGround = true; return; }
  const s = SPAWNS[h]; if (!s) return;
  if (s.ride) { snapLights = true; rideJoin(s.ride); player.yaw = -ride.th; player.pitch = -0.04; return; }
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
addEventListener('mousemove', (e) => { if (!locked() || paused() || (arrive && !arrive.free) || CON.on || LIFE.dead >= 0) return; const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1); player.yaw -= (e.movementX || 0) * sk; player.pitch = clamp(player.pitch - (e.movementY || 0) * sk, -1.5, 1.5); });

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
  if (abHas(x, z)) return settleAb(x, z);
  _c.d = Infinity;
  const zc = clamp(z, ZF, Z0 - R - 0.05), e = edge(zc), zl = Math.min(zc, LEFT_Z1);
  consider(x, z, -clamp(-x, edge(zl) + 0.2, W - R), zl, -1, 0, 0);
  consider(x, z, clamp(x, e + RAIL_IN + 0.26, W - R), zc, -1, 0, 0);
  consider(x, z, clamp(x, -(W - R), W - R), clamp(z, BRIDGE_Z - BRIDGE_HW + 0.34, BRIDGE_Z + BRIDGE_HW - 0.34), -1, 0, 0);
  for (let i = 0; i < regions.length; i++) {
    const g = regions[i], bx = Math.max(g.x0 - x, 0, x - g.x1), bz = Math.max(g.z0 - z, 0, z - g.z1); if (g.ab || bx * bx + bz * bz >= _c.d) continue;
    inRegion(g, x, z);
  }
  return _c;
}
// every region the point is in (for tests)
function regionsAt(x, z, eps = 1e-5) {
  if (abHas(x, z)) return ['abyss'];
  const out = [], e2 = eps * eps; _c.d = Infinity; const zc = clamp(z, ZF, Z0 - R - 0.05), e = edge(zc), zl = Math.min(zc, LEFT_Z1);
  consider(x, z, -clamp(-x, edge(zl) + 0.2, W - R), zl, -1, 0, 0); consider(x, z, clamp(x, e + RAIL_IN + 0.26, W - R), zc, -1, 0, 0);
  consider(x, z, clamp(x, -(W - R), W - R), clamp(z, BRIDGE_Z - BRIDGE_HW + 0.34, BRIDGE_Z + BRIDGE_HW - 0.34), -1, 0, 0);
  if (_c.d < e2) out.push('main tunnel');
  for (const g of regions) { if (g.ab || x < g.x0 - eps || x > g.x1 + eps || z < g.z0 - eps || z > g.z1 + eps) continue; _c.d = Infinity; inRegion(g, x, z); if (_c.d < e2) out.push(g.name); }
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
/* ---------------------------------------------------------------- */
/* on foot in the abyss                                              */
/* ---------------------------------------------------------------- */
// No strips out here: what is solid stops you (the tree of triangles above), and nothing else does. A ray down finds the floor under your
// feet (five of them, so a foot on an edge still stands), a capsule from knee to head is pushed out of walls, rails and machines. Slopes
// steeper than about fifty degrees slide you off. A ladder takes you when you step onto it: W and S climb (W goes the way you face),
// Space lets go. A fall is only a fall: you land on whatever is under you, the bottom of the pit included.
// All of it in the abyss's own space (the origin is the mouth).
const STEP = 0.5, WALKN = 0.64, FOOT = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]];
const _seg = new THREE.Line3(), _cb = new THREE.Box3(), _tp = new V3(), _cp = new V3(), _pu = new V3(), _cn = new V3(), GND = { ok: false, steep: false, y: 0, sy: 0, n: new V3() };
let _grounded = false, _touch = false;
let _hlMin = 0.25;
const _cast = { intersectsBounds: (b) => b.intersectsBox(_cb), intersectsTriangle: (tri) => {
  const d = tri.closestPointToSegment(_seg, _tp, _cp); if (d >= R) return false;
  _pu.subVectors(_cp, _tp); let l = _pu.length(); if (l < 1e-5) { tri.getNormal(_pu); l = 1; } _pu.multiplyScalar(1 / l); let k = R - d;
  if (_grounded) { const hl = Math.hypot(_pu.x, _pu.z); if (hl < _hlMin) return false; k = Math.min(k / hl, k * 2.5); _pu.y = 0; _pu.multiplyScalar(1 / hl); }
  _seg.start.addScaledVector(_pu, k); _seg.end.addScaledVector(_pu, k); _cn.add(_pu); _touch = true; return false; } };
// push the body (feet at x, y, z) out of whatever it is in; the answer is left in _seg (its start is STEP + R over the feet), the way out in _cn
function abBody(x, y, z, grounded) {
  _grounded = grounded; _seg.start.set(x, y + STEP + R, z); _seg.end.set(x, y + H - R, z); _cn.set(0, 0, 0); let any = false;
  for (let it = 0; it < 4; it++) { _touch = false; _cb.min.set(_seg.start.x - R, _seg.start.y - R, _seg.start.z - R); _cb.max.set(_seg.end.x + R, _seg.end.y + R, _seg.end.z + R);
    _hlMin = 0.25; for (const b of ABY.bvh) b.shapecast(_cast); _hlMin = 0.06; ABY.rail.shapecast(_cast); ABY.dynRail.shapecast(_cast); if (!_touch) break; any = true; }
  return any;
}
// the floor you could stand on under (x, z), from `top` down `far`
function abGround(x, top, z, far) {
  const o = GND; o.ok = false; o.steep = false; o.y = -1e9;
  for (let i = 0; i < 5; i++) { const h = abRay(x + FOOT[i][0], top, z + FOOT[i][1], 0, -1, 0, far); if (!h) continue;
    if (h.face.normal.y >= WALKN) { if (h.point.y > o.y) { o.y = h.point.y; o.ok = true; } } else if (i === 0) { o.steep = true; o.sy = h.point.y; o.n.copy(h.face.normal); } }
  return o;
}
// inside something solid? (rays out of it cross its skin an odd number of times, and the nearest skin is seen from behind; the thin things, decks and plates, are not asked)
function abInside(x, y, z) {
  let odd = 0, back = 0;
  for (const [dx, dy, dz] of [[0.0131, 0.9998, 0.0077], [0.7437, 0.2113, 0.6342], [-0.3911, 0.5527, -0.7359]]) {
    _ray.origin.set(x, y, z); _ray.direction.set(dx, dy, dz).normalize(); let n = 0, near = null;
    for (const b of ABY.bvh) if (b !== ABY.thin && b !== ABY.dyn) for (const h of b.raycast(_ray, THREE.DoubleSide)) { n++; if (!near || h.distance < near.distance) near = h; }
    if (n % 2) odd++; if (near && near.face.normal.dot(_ray.direction) > 0) back++;
  }
  return odd === 3 && back > 0;
}
function abHas(wx, wz) { const x = wx - MOUTH.x, z = wz - MOUTH.z; return z < -0.5 && z > AZN && x > AX0 && x < AX1; }
// a floor with room to stand at (x, z): the first at or under hy, or with no hy the one nearest the level ny; null if there is none
function abFloor(x, hy, z, ny = 0) {
  let y = hy === null ? AYT - 1 : hy + 0.6, best = null;
  for (let i = 0; i < 60; i++) {
    const h = abRay(x, y, z, 0, -1, 0, 900); if (!h) break;
    const inTank = x > TK.x0 && x < TK.x1 && z > TK.z0 && z < 0 && h.point.y < TK.wy;
    if (h.face.normal.y >= WALKN && !inTank && !abRay(x, h.point.y + 0.12, z, 0, 1, 0, H, THREE.DoubleSide)) { if (hy !== null) return h.point.y; if (best === null || Math.abs(h.point.y - ny) < Math.abs(best - ny)) best = h.point.y; }
    y = h.point.y - 0.06;
  }
  return best;
}
function settleAb(wx, wz) {
  const x = wx - MOUTH.x, z = wz - MOUTH.z, p = player.pos, A = ABY, Rr = A.hint, Ls = A.last; let hy = null;
  if (Math.abs(wx - p.x) < 2.5 && Math.abs(wz - p.z) < 2.5) hy = p.y; else if (Math.abs(x - Ls.x) < 0.02 && Math.abs(z - Ls.z) < 0.02) hy = Ls.y; else if (Rr && Math.abs(wx - Rr.x) < 0.6 && Math.abs(wz - Rr.z) < 0.6) hy = Rr.y;
  let y = abFloor(x, hy, z), cx = x, cz = z;
  if (y === null) {   // nowhere to stand under there: the nearest safe place
    let best = 1e18; for (const s of WAYS.safe) { const d = (s[0] - x) * (s[0] - x) + (s[2] - z) * (s[2] - z) + (hy === null ? 0 : (s[1] - hy) * (s[1] - hy)); if (d < best) { best = d; cx = s[0]; y = s[1]; cz = s[2]; } }
  }
  Ls.x = cx; Ls.y = y; Ls.z = cz;
  _c.x = cx + MOUTH.x; _c.z = cz + MOUTH.z; _c.y = y; _c.reg = ABR.i; _c.u = 0; _c.s = 0; _c.d = (cx - x) * (cx - x) + (cz - z) * (cz - z); return _c;
}
function abStep(dt) {
  const p = player.pos, A = ABY, v = player.vel; let x = p.x - MOUTH.x, y = p.y, z = p.z - MOUTH.z;
  if (z > -0.02 && Math.abs(x) < HF && y > -0.6 && y < 2.4 && !A.lad && !A.auto) { A.on = false; return false; }   // back in the passage
  const put = () => { p.set(x + MOUTH.x, y, z + MOUTH.z); where.reg = ABR.i; };
  A.ladCool = Math.max(0, A.ladCool - dt); A.dip *= Math.exp(-dt * 7);
  // a broken place (not a number, under everything, let go inside something solid after noclip or the hook): the nearest floor, at once
  if (!isFinite(x + y + z) || y < AYB || (A.chk && abInside(x, y + 1, z))) {
    let fy = isFinite(x + y + z) ? abFloor(x, null, z, y) : null;
    if (fy === null) { let best = 1e18; for (const q of WAYS.safe) { const d = isFinite(x + y + z) ? (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y) + (q[2] - z) * (q[2] - z) : q[0] * q[0] + q[2] * q[2]; if (d < best) { best = d; x = q[0]; fy = q[1]; z = q[2]; } } }
    y = fy; v.set(0, 0, 0); player.onGround = true; A.fallTop = y; A.dip = 0; A.chk = false; put(); player.eyeY = y; return true;
  }
  A.chk = false;
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight'), sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
  if (A.auto) {   // over the top of a ladder, onto the deck
    const a = A.auto; a.t += dt; const k = Math.min(1, a.t / a.T), e = k * k * (3 - 2 * k); x = lerp(a.x0, a.x1, e); z = lerp(a.z0, a.z1, e); y = lerp(a.y0, a.y1, Math.min(1, k * 1.7)); v.set(0, 0, 0); A.fallTop = y;
    if (k >= 1) { A.auto = null; player.onGround = true; } put(); player.eyeY = y; return true;
  }
  if (A.lad) {
    const L = A.lad, kx = 1 - Math.exp(-dt * 12), dir = sy * L.nx + cy * L.nz > -0.25 ? 1 : -1, vy = f * dir * (L.fast ? (run ? 30 : 18) : run ? 5.4 : 3.3);
    x += (L.x - x) * kx; z += (L.z - z) * kx; y += vy * dt; v.set(0, 0, 0); player.onGround = false; A.fallTop = y;
    if (jumpQ > 0) { jumpQ = 0; A.lad = null; A.ladCool = 0.5; v.set(L.nx * 2.6, 2.0, L.nz * 2.6); }
    else if (y >= L.y1 && vy > 0) { A.lad = null; A.ladCool = 0.4; A.auto = { x0: x, y0: L.y1, z0: z, x1: L.tx, y1: L.y1 + 0.03, z1: L.tz, t: 0, T: 0.32 }; }
    else if (y <= L.y0 + 0.02 && vy < 0) { A.lad = null; A.ladCool = 0.5; player.onGround = true; }
    y = clamp(y, L.y0, L.y1 + 0.03); put(); player.eyeY = y; return true;
  }
  if (!A.ladCool) for (const L of LADDERS) {
    if (y < L.y0 - 0.1 || y > L.y1 + 0.25) continue; const dx = x - L.x, dz = z - L.z; if (dx * dx + dz * dz > 0.25) continue;
    if (player.onGround ? y < L.y0 + 0.6 && -(wx * L.nx + wz * L.nz) > 0.3 : y < L.y1 - 0.3 || v.y <= 0) { A.lad = L; v.set(0, 0, 0); player.onGround = false; A.fallTop = y; y = clamp(y, L.y0, L.y1); put(); player.eyeY = y; return true; }
  }
  if (PITW.ride >= 0) { v.set(0, 0, 0); return true; }   // (in the lift car)
  if (pitWet(x, y, z)) {   // the flooded pit: you swim where you look, Space up, C down; going down is fast (here only; user 2026-12-16)
    const up = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0), sn = Math.sin(player.pitch), cs = Math.cos(player.pitch), hs = run ? 6.5 : 4.5, kk = 1 - Math.exp(-dt * 4);
    let ty = f * sn; ty = (ty < 0 ? ty * 15 : ty * 7) + (up < 0 ? -15 : up * 7); ty = clamp(ty, -15, 7);
    v.x += ((-sy * f * cs + cy * s) * hs - v.x) * kk; v.z += ((-cy * f * cs - sy * s) * hs - v.z) * kk; v.y += (ty - v.y) * kk;
    const n = Math.max(1, Math.ceil(Math.hypot(v.x, v.y, v.z) * dt / 0.2)), h = dt / n;
    for (let i = 0; i < n; i++) {
      x += v.x * h; y += v.y * h; z += v.z * h;
      if (y > PITW.y - 1.25) { y = PITW.y - 1.25; if (v.y > 0) v.y = 0; }   // (afloat: your head is out)
      if (abBody(x, y, z, false)) { x = _seg.start.x; z = _seg.start.z; y = _seg.start.y - STEP - R; const l = _cn.length(); if (l > 1e-6) { _cn.multiplyScalar(1 / l); const vn = v.dot(_cn); if (vn < 0) v.addScaledVector(_cn, -vn); } }
      const g = abGround(x, y + STEP, z, STEP + 0.05); if (g.ok && v.y <= 0) { y = g.y; v.y = 0; }
    }
    player.onGround = false; A.fallTop = y; A.slideT = 0; A.lad = null; put(); player.eyeY = y; return true;
  }
  const sp = run ? RUN : WALK, k = 1 - Math.exp(-dt * (player.onGround ? 14 : wl > 0 ? 2.5 : 0.3));
  v.x += (wx * sp - v.x) * k; v.z += (wz * sp - v.z) * k;
  if (jumpQ > 0 && player.onGround) { v.y = JUMP; player.onGround = false; jumpQ = 0; A.fallTop = y; }
  const n = Math.max(1, Math.ceil(Math.hypot(v.x, v.y, v.z) * dt / 0.2)), h = dt / n;
  for (let i = 0; i < n; i++) {
    const yp = y, xp = x, zp = z, og = player.onGround; if (!player.onGround) { v.y = Math.max(-70, v.y - GRAV * h); y += v.y * h; }
    x += v.x * h; z += v.z * h;
    if (abBody(x, y, z, player.onGround)) {
      x = _seg.start.x; z = _seg.start.z; if (!player.onGround) y = _seg.start.y - STEP - R;
      const l = _cn.length(); if (l > 1e-6) { _cn.multiplyScalar(1 / l); const vn = v.dot(_cn); if (vn < 0) v.addScaledVector(_cn, -vn); }
    }
    const top = Math.max(yp, y) + STEP, g = abGround(x, top, z, top - y + (player.onGround ? 0.45 : 0.02));
    if (g.ok && (player.onGround || v.y <= 0 || g.y > y)) {
      if (!player.onGround) { A.dip = Math.min(0.45, Math.max(A.dip, -v.y * 0.022)); if (A.fallTop - g.y > 1) A.falls++; landed(A.fallTop - g.y, x > TK.x0 && x < TK.x1 && z > TK.z0 && z < 0 && g.y < TK.wy); }
      y = g.y; v.y = 0; player.onGround = true; A.slideT = 0;
    } else if (g.steep && g.sy >= y - 0.02) {
      y = g.sy; if (abBody(x, y, z, true)) { x = _seg.start.x; z = _seg.start.z; }
      const vn = v.dot(g.n); if (vn < 0) v.addScaledVector(g.n, -vn); A.slideT += h;
      player.onGround = A.slideT > 1.0 && v.lengthSq() < 2.5; if (player.onGround) { v.y = 0; landed(A.fallTop - y, false); A.fallTop = y; }   // (wedged: stand, so you can jump out)
    } else player.onGround = false;
    // no walking in under something too low to stand under
    if (og && player.onGround && abRay(x, y + STEP, z, 0, 1, 0, H - STEP, THREE.DoubleSide) && !abRay(xp, yp + STEP, zp, 0, 1, 0, H - STEP, THREE.DoubleSide)) { x = xp; y = yp; z = zp; v.x = 0; v.z = 0; }
  }
  if (player.onGround) A.fallTop = y; else A.fallTop = Math.max(A.fallTop, y);
  put();
  // the tank's water takes you, as it does at the end of the drift
  if (x > TK.x0 + TK.t && x < TK.x1 - TK.t && z > TK.z0 + TK.t && z < -TK.t && y < TK.wy - 0.7 && y > TK.bot - 0.6) { ride.on = true; ride.phase = 'plunge'; ride.t = 0; ride.dk = null; ride.roll = 0; ride.p0.set(p.x, TK.wy + 0.3, p.z); ride.d0.set(0, 0, 0); ride.eye.set(p.x, y + H - EYE, p.z); v.set(0, 0, 0); splash(); return true; }
  player.eyeY += (y - player.eyeY) * (1 - Math.exp(-dt * 18)); if (!player.onGround) player.eyeY = y;
  return true;
}
const GR_SCENE = { THREE, scene, camera };   // for the grapple launcher (js/grapple.js, carried with js/equip.js)
// and for the ball launcher (js/ballgun.js, found through the grapple's hook): one ball and a chimney thing is gone (user 2026-12-14:
// everything but a boss dies of one ball). Called late: FOES and hurtFoe are further down.
GR_SCENE.foes = () => (ENTRY.foes ? FOES.filter((f) => f.dead < 0 && f.g.visible !== false).map((f) => ({ x: f.pos.x, y: f.pos.y, z: f.pos.z, r: FOE.r, boss: false, hit: (q) => { f.hp = Math.min(f.hp, 1e-6); hurtFoe(f, q.x, q.y, q.z); } })) : []);
GR_SCENE.drinks = true;   // the ball launcher's funnel (held RMB) also takes the chimney things' soot balls (user 2026-12-16), one ammo each
function walkStep(dt) {
  const p = player.pos;
  if (arrive && !arrive.free) return;
  if (LIFE.dead >= 0 || CON.on) { player.vel.set(0, 0, 0); return; }
  if (window.SCF_FLY && SCF_FLY(p, player.yaw, player.pitch, dt, player.vel, WALK * 3)) {   // (Admin fly: three times as fast in here, the place is big; user 2026-12-16)
    // the pocket watch carrying you back along your path comes through here too (js/watch.js): that is not noclip, the drift goes on
    if (window.SCF_WATCH && window.SCF_WATCH.rewinding && window.SCF_WATCH.rewinding()) { if (!ride.on) { player.onGround = false; player.eyeY = p.y; ABY.lad = ABY.auto = null; ABY.fallTop = p.y; } return; }
    ride.on = false; ride.under = false; ride.fly = true; player.onGround = false; player.eyeY = p.y; ABY.lad = ABY.auto = null; ABY.chk = true; ABY.fallTop = p.y; return;   // Admin: noclip (it also takes you out of the drift)
  }
  if (ride.fly) { ride.fly = false; rideRescue(); }
  if (ride.on) { rideStep(dt); return; }
  if (SP.step(dt)) return;
  if (window.SCF_PULL && SCF_PULL(GR_SCENE, p, dt, player.vel, H)) { player.onGround = false; player.eyeY = p.y; ABY.lad = ABY.auto = null; ABY.chk = true; ABY.fallTop = p.y; return; }   // the grapple's line has you
  // out of the mouth: the abyss has its own way of walking
  if (ABY.on && p.z > MOUTH.z + 0.5) ABY.on = false;
  if (!ABY.on && abHas(p.x, p.z)) { ABY.on = true; ABY.fallTop = p.y; }
  if (ABY.on && abStep(dt)) return;
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-dt * (player.onGround ? 14 : 3));
  player.vel.x += (wx * sp - player.vel.x) * k; player.vel.z += (wz * sp - player.vel.z) * k;
  if (jumpQ > 0 && player.onGround) { player.vel.y = JUMP; player.onGround = false; jumpQ = 0; }
  const c = settle(p.x + player.vel.x * dt, p.z + player.vel.z * dt);
  p.x = c.x; p.z = c.z; where.reg = c.reg;
  const rg = c.reg < 0 ? null : regions[c.reg];
  if (rg && rg.lip !== undefined) {
    // a side passage: its floor turns slick, and past its lip you are gone
    if (c.s > rg.slick && c.s < rg.lip) { const f = frameAt(rg.fr, c.s), k = 4.6 * sstep(rg.slick, rg.lip, c.s) * dt; settle(p.x + f.d.x * k, p.z + f.d.z * k); p.x = c.x; p.z = c.z; }
    if (c.reg === rg.i && c.s >= rg.lip) { rideStart(SLIDES[rg.slide], c); return; }
  }
  const g = ground(), top = !rg ? 4.2 : typeof rg.top === 'function' ? rg.top(c.s) : rg.top;
  if (player.onGround && p.y - g < 0.3) { p.y = g; player.vel.y = 0; }
  else { player.vel.y -= GRAV * dt; p.y += player.vel.y * dt; if (p.y <= g) { p.y = g; player.vel.y = 0; player.onGround = true; } else player.onGround = false; }
  // the vaults are low at their sides: no jumping through them
  if (p.y + H > top) { p.y = Math.max(g, top - H); player.vel.y = Math.min(0, player.vel.y); }
  player.eyeY += (p.y - player.eyeY) * (1 - Math.exp(-dt * 18)); if (!player.onGround) player.eyeY = p.y;
}
/* ---------------------------------------------------------------- */
/* the drift: sliding in, being carried, going over the fall, climbing out */
/* ---------------------------------------------------------------- */
// While it has you the walking code is not run: rideStep() moves you along the path. A and D steer a little, S holds back a little.
const ride = { on: false, phase: '', s: 0, u: 0, uv: 0, t: 0, th: 0, q: 0, v: 0, h: 0, u0: 0, sl: null, dk: null, under: false, tw: -99, fly: false, roll: 0, done: 0, eye: new V3(), p0: new V3(), d0: new V3(), a: new V3(), b: new V3() };
const stoop = { v: 0 };
const R_DUNKS = [[78.2, 0.45, 0.9], [150.5, 0.3, 0.7], [280, 0.5, 1.0], [331.5, 0.3, 0.7], [376, 1.15, 1.7]];   // where a wave goes over your head: [s, how deep, how long]
const _rp = { x: 0, y: 0, z: 0, th: 0, L: 0, nx: 0, nz: 0, dx: 0, dz: 0 };
function rideAt(s) {
  const t = clamp(s * 2, 0, RF.length - 1), i = Math.min(RF.length - 2, Math.floor(t)), k = t - i, a = RF[i], b = RF[i + 1], th = lerp(a.th, b.th, k);
  _rp.x = lerp(a.o.x, b.o.x, k); _rp.z = lerp(a.o.z, b.o.z, k); _rp.th = th; _rp.L = lerp(a.L, b.L, k); _rp.nx = Math.cos(th); _rp.nz = Math.sin(th); _rp.dx = Math.sin(th); _rp.dz = -Math.cos(th);
  // the water's level under you: the chute's end falls a metre into the reservoir
  _rp.y = s > 374 && s < 377.3 ? HALL_Y + HALL_DROP * (1 - Math.pow((s - 374) / 3.3, 2)) : lerp(a.o.y, b.o.y, k);
  return _rp;
}
// half the free width at a height over the water, a hand's breadth inside the walls
function rideHalf(s, y) {
  const circ = (r, cy) => Math.sqrt(Math.max(0.01, (r - 0.3) * (r - 0.3) - (y - cy) * (y - cy)));
  const h = s < 70.6 || (s > 83.4 && s <= 170) ? circ(2.3, 0.25) : s < 83.4 ? X1.hw - 0.3 : s < 270.6 ? (y > 0.9 ? circ(2.6, 0.9) : 2.3) : s < 285.4 ? X2.hw - 0.3 : s <= 374 ? circ(1.75, 0.25) : s < 449.4 ? HALL_HW - 0.3 : circ(OUT.R, OUT.cy);
  return Math.min(h, pw(R_UMAX, s));
}
// how far the camera is from the nearest wall (for tests)
function rideMargin() {
  if (!ride.on || ride.phase !== 'drift') return 9;
  const s = ride.s, f = rideAt(s), u = (ride.eye.x - f.x) * f.nx + (ride.eye.z - f.z) * f.nz, y = ride.eye.y - rLevel(s);
  const circ = (r, cy) => r - Math.hypot(u, y - cy), box = (hw, top, bot) => Math.min(hw - Math.abs(u), top - y, y - bot);
  if (s < 70.3 || (s > 83.7 && s <= 170)) return circ(2.3, 0.25);
  if (s < 83.7) return box(X1.hw, X1.top, X1.bot);
  if (s <= 270.3) return Math.min(2.6 - Math.abs(u), y + 2.1, y > 0.9 ? 2.6 - Math.hypot(u, y - 0.9) : 9);
  if (s < 285.7) return box(X2.hw, X2.top, X2.bot);
  if (s <= 374) return circ(1.75, 0.25);
  if (s < 374.3) return circ(1.75, 0.25 + HALL_DROP);
  if (s < 449.7) { let m = box(HALL_HW, HALL_TOP, HALL_BOT); for (const c of HALL_COLS) m = Math.min(m, Math.max(Math.abs(u - c[0]), Math.abs(s - 374 - c[1])) - 0.55); return m; }
  return circ(OUT.R, OUT.cy);
}
function setUnder(b) { if (b === ride.under) return; ride.under = b; splash(); if (!b) ride.tw = time; }
// over the lip of a passage: you slide
function rideStart(sl, c) {
  ride.on = true; ride.phase = 'slide'; ride.sl = sl; ride.t = 0; ride.q = c.s; ride.u0 = c.u; ride.v = Math.max(3, Math.hypot(player.vel.x, player.vel.z)); ride.h = H - EYE - stoop.v; ride.under = false; ride.dk = null; ride.roll = 0;
  player.vel.set(0, 0, 0); rideStep(0);
}
// into the stream at s (wet: coming up from under it)
function rideJoin(s, wet) {
  ride.on = true; ride.phase = 'drift'; ride.s = clamp(s, 1, RL - 0.5); ride.u = 0; ride.uv = 0; ride.t = 0; ride.roll = 0; ride.dk = wet ? { t: 0.6, d: 0.8, T: 1.2 } : null; if (!wet) ride.under = false;
  const f = rideAt(ride.s); ride.th = f.th; ride.eye.set(f.x, f.y + 0.3 - (wet ? 0.8 : 0), f.z); player.pos.set(f.x, ride.eye.y - (H - EYE), f.z); player.eyeY = player.pos.y; player.vel.set(0, 0, 0); player.onGround = false;
}
function rideEnd() {
  ride.on = false; ride.phase = ''; ride.under = false; ride.roll = 0; ride.done++;
  player.pos.set(ride.b.x, TK.rim, ride.b.z); player.vel.set(0, 0, 0); player.eyeY = TK.rim; player.onGround = true; where.reg = settle(ride.b.x, ride.b.z).reg;
}
function rideStep(dt) {
  const p = player.pos;
  ride.a.set(MOUTH.x + TK.x1 - TK.t - 0.45, TK.wy + 0.3, MOUTH.z + STAIR.zc); ride.b.set(MOUTH.x + TK.x1 + 0.9, TK.rim, MOUTH.z + STAIR.zc);
  if (ride.phase === 'slide') {
    // down the chute on your back, faster and faster, and under
    const sl = ride.sl; ride.v += 6.5 * dt; ride.q += ride.v * dt; ride.t += dt; ride.u0 *= Math.exp(-dt * 4);
    const q = Math.min(ride.q, sl.END - 0.5), f = frameAt(sl.fr, q), k = clamp((ride.q - sl.LIP) / 1.6, 0, 1);
    ride.eye.set(f.o.x + f.n.x * ride.u0, sl.fy(q) + lerp(ride.h, 0.62, k * k * (3 - 2 * k)), f.o.z + f.n.z * ride.u0);
    ride.roll = Math.sin(ride.t * 9) * 0.02 * k; setUnder(ride.eye.y < SUMP_Y);
    if (ride.q >= sl.END - 0.5) { ride.phase = 'siphon'; ride.t = 0; ride.p0.copy(ride.eye); ride.d0.copy(f.d); }
  } else if (ride.phase === 'siphon') {
    // pulled under the wall, blind; then up in the pipe
    ride.t += dt; ride.eye.copy(ride.p0).addScaledVector(ride.d0, 0.35 * Math.min(1, ride.t)); ride.eye.y = ride.p0.y - 0.5 * Math.min(1, ride.t * 2); setUnder(true);
    if (ride.t >= 1.7) { rideJoin(RS.in, true); player.yaw = -ride.th; player.pitch = 0.05; }
  } else if (ride.phase === 'drift') {
    ride.t += dt;
    const back = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0, steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const s0 = ride.s; ride.s += pw(R_SPEED, ride.s) * (1 - 0.18 * back) * dt;
    for (const d of R_DUNKS) if (s0 < d[0] && ride.s >= d[0]) ride.dk = { t: 0, d: d[1], T: d[2] };
    if (ride.s >= RL) {
      const f = rideAt(RL); ride.phase = 'fall'; ride.t = 0; ride.p0.set(f.x + f.nx * ride.u, f.y + 0.3, f.z + f.nz * ride.u); ride.d0.set(f.dx, 0, f.dz); ride.eye.copy(ride.p0);
    } else {
      const f = rideAt(ride.s); player.yaw -= f.th - ride.th; ride.th = f.th;
      ride.uv += (steer * 1.8 - ride.uv) * (1 - Math.exp(-dt * 3.5)); ride.u += (ride.uv - ride.u * 0.12) * dt;
      let dunk = 0; if (ride.dk) { ride.dk.t += dt; if (ride.dk.t >= ride.dk.T) ride.dk = null; else dunk = ride.dk.d * Math.sin(Math.PI * ride.dk.t / ride.dk.T); }
      const turb = rTurb(ride.s, ride.u), e = clamp(Math.abs(ride.u) / (pw(R_UMAX, ride.s) + 0.6), 0, 1), wv = rwave(ride.u, f.L, ride.s, time) * rAmp(turb) * (1 - 0.55 * e * e);
      const ey = f.y + 0.3 + wv * 0.65 + 0.025 * Math.sin(ride.t * 2.1) - dunk, lim = rideHalf(ride.s, ey - rLevel(ride.s));
      if (Math.abs(ride.u) > lim) { ride.u = clamp(ride.u, -lim, lim); ride.uv = 0; }
      ride.eye.set(f.x + f.nx * ride.u, ey, f.z + f.nz * ride.u);
      ride.roll = (Math.sin(ride.t * 1.3) * 0.035 + Math.sin(ride.t * 2.9 + 1) * 0.02) * Math.min(1.4, 0.4 + turb) - ride.uv * 0.035;
      setUnder(ey < f.y + wv - 0.02);
    }
  } else if (ride.phase === 'fall') {
    // out of the wall and down with the water
    ride.t += dt; const t = ride.t; ride.eye.copy(ride.p0).addScaledVector(ride.d0, FALL.vh * t); ride.eye.y = ride.p0.y - 4.9 * t * t; ride.roll = Math.sin(t * 2.2) * 0.08;
    if (ride.eye.y <= TK.wy + 0.25) { ride.phase = 'plunge'; ride.t = 0; ride.p0.copy(ride.eye); ride.p0.y = TK.wy + 0.3; }
  } else if (ride.phase === 'plunge') {
    // deep into the tank, up again, and across to its ladder
    ride.t += dt; const t = ride.t, T = 6, sink = t < 1.7 ? 1.9 * Math.sin(Math.PI * t / 1.7) : 0, k0 = clamp((t - 0.9) / (T - 0.9), 0, 1), k = k0 * k0 * (3 - 2 * k0), fwd = 2.2 * (1 - Math.exp(-t * 1.5)) * (1 - k);
    ride.eye.set(lerp(ride.p0.x, ride.a.x, k) + ride.d0.x * fwd, TK.wy + 0.3 - sink + (t > 1.7 ? 0.03 * Math.sin(t * 2.1) : 0), lerp(ride.p0.z, ride.a.z, k) + ride.d0.z * fwd);
    ride.roll = Math.sin(t * 1.4) * 0.03 * (1 - k); setUnder(ride.eye.y < TK.wy);
    if (t >= T) { ride.phase = 'climb'; ride.t = 0; }
  } else if (ride.phase === 'climb') {
    ride.t += dt; const k = Math.min(1, ride.t / 2.6), u0 = clamp(k / 0.65, 0, 1), up = u0 * u0 * (3 - 2 * u0), o0 = clamp((k - 0.45) / 0.55, 0, 1), over = o0 * o0 * (3 - 2 * o0);
    ride.eye.set(lerp(ride.a.x, ride.b.x, over), lerp(ride.a.y, TK.rim + H - EYE, up) - Math.sin(Math.min(1, k * 1.5) * Math.PI) * 0.06, ride.a.z); ride.roll = 0; setUnder(false);
    if (k >= 1) { rideEnd(); return; }
  }
  p.set(ride.eye.x, ride.eye.y - (H - EYE), ride.eye.z); player.eyeY = p.y; player.onGround = false;
}
// noclip was on and is off again: back into the stream if you are in its pipes, out onto the deck if you are in the tank
function rideRescue() {
  const p = player.pos, ey = p.y + H - EYE; let best = 1e9, bi = -1;
  for (let i = 4; i < RF.length - 4; i += 2) { const o = RF[i].o, d = (o.x - p.x) * (o.x - p.x) + (o.z - p.z) * (o.z - p.z); if (d < best) { best = d; bi = i; } }
  const f = RF[bi], dy = ey - f.o.y, wide = f.s > 374 && f.s < 450 ? HALL_HW : (f.s > 70 && f.s < 84) || (f.s > 270 && f.s < 286) ? 4.6 : 2.6;
  if (Math.sqrt(best) < wide + 1.2 && dy > -3.2 && dy < (wide > 6 ? 6.5 : 4.5)) { const u = (p.x - f.o.x) * f.n.x + (p.z - f.o.z) * f.n.z; rideJoin(f.s, dy < 0.2); ride.u = clamp(u, -pw(R_UMAX, f.s), pw(R_UMAX, f.s)); return; }
  const lx = p.x - MOUTH.x, lz = p.z - MOUTH.z;
  if (lx > TK.x0 && lx < TK.x1 && lz > TK.z0 && lz < 0 && p.y > TK.bot - 2 && p.y < TK.rim + 1) { rideStep(0); rideEnd(); return; }
  // out in the rock: to whichever is nearer, the stream or a floor
  const c = settle(p.x, p.z); if (Math.sqrt(best) + 2 < Math.hypot(c.x - p.x, c.z - p.z)) rideJoin(f.s, true);
}
const RFOG = { green: new THREE.Color(0.030, 0.052, 0.040), dark: new THREE.Color(0.006, 0.012, 0.010), hall: new THREE.Color(0.040, 0.062, 0.056), cold: new THREE.Color(0.115, 0.135, 0.15) };
function rideFog(s, fog) {
  const kd = sstep(284, 292, s) * sstep(376, 368, s), kh = sstep(372, 380, s) * sstep(452, 444, s), kc = rCold(s);
  fog.color.copy(RFOG.green).lerp(RFOG.dark, kd).lerp(RFOG.hall, kh).lerp(RFOG.cold, kc); fog.density = 0.042 + 0.02 * kd - 0.014 * kh - 0.012 * kc;
}
// what moves, and what is drawn: only the pieces near the camera
function stepRideFx(dt) {
  const cp = camera.position, drifting = ride.on && ride.phase === 'drift';
  rideWaterMat.uniforms.uTime.value = time; rideFogU.uFogColor.value.copy(scene.fog.color); rideFogU.uFogDensity.value = scene.fog.density; sprayU.uPx.value = PXK();
  const far = ride.on || ride.fly ? 105 : 32; for (const c of RCH) c.o.visible = cp.distanceTo(c.c) < c.r + far;
  for (const c of RVIS) c.o.visible = cp.distanceToSquared(c.c) < 9000;
  for (const m of R_MIST) if (m.sp.visible) { const k = time * 0.5 + m.ph; m.sp.material.opacity = m.op * (0.7 + 0.3 * Math.sin(k * 1.3)); m.sp.scale.setScalar(m.size * (1 + 0.12 * Math.sin(k))); m.sp.material.rotation += dt * 0.15; m.sp.position.y = m.p.y + 0.12 * Math.sin(k * 0.8); }
  if (zone.see) for (const m of A_MIST) { const t = (time * 0.22 + m.ph) % 1; m.sp.position.set(m.x + Math.sin(m.ph * 20 + t * 3) * 1.5, m.y + t * 7, m.z - t * 3); m.sp.scale.setScalar(5 + t * 9); m.sp.material.opacity = 0.34 * Math.sin(Math.PI * t); }
  bow.visible = drifting;
  if (drifting) { const f = rideAt(ride.s); bow.position.set(ride.eye.x, f.y, ride.eye.z); bow.rotation.y = -f.th; bow.material.uniforms.uGain.value = clamp(0.1 + 0.5 * rTurb(ride.s, ride.u), 0, 0.75); }
}
SPAWNS.slide = { p: [-2.35, 0, SLIDE_Z[0] + 3.4], yaw: 0.28, pitch: -0.06 };
SPAWNS.drift = { ride: RS.in + 1 }; SPAWNS.drift2 = { ride: 388 }; SPAWNS.falls = { ride: RL - 36 };
SPAWNS.landing = { p: [MOUTH.x + TK.x1 + 0.9, TK.rim, MOUTH.z + STAIR.zc], yaw: 1.0, pitch: 0.45 };
spawn(); addEventListener('hashchange', spawn);

/* ---- coming up out of the shaft ---- */
// a sheet over the picture for the water in your eyes: green murk while under, runs of water down the glass after
const fx = document.createElement('canvas'); fx.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:2'; document.body.appendChild(fx);
const fxg = fx.getContext('2d'), RUNS = []; { const rnd = rng(2024); for (let i = 0; i < 34; i++) RUNS.push({ x: rnd(), y: rnd() * 0.7 - 0.3, l: 0.08 + rnd() * 0.22, v: 0.25 + rnd() * 0.6, w: 2 + rnd() * 5, d: rnd() * 0.8 }); }
const UFOG = new THREE.Color(0x0d3640);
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
  const a = arrive, rw = !a && (zone.under || time - ride.tw < 2.6);   // rw: wet from the drift
  if (!a && !rw) { if (fx.style.display !== 'none') { fx.style.display = 'none'; canvas.style.filter = ''; } return; }
  const w = Math.round(innerWidth / 2), h = Math.round(innerHeight / 2); if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
  fx.style.display = 'block'; fxg.clearRect(0, 0, w, h);
  if (zone.under) {
    const g = fxg.createRadialGradient(w / 2, h * 0.42, h * 0.08, w / 2, h / 2, h * 0.95); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,6,10,0.18)'); g.addColorStop(1, 'rgba(0,6,10,0.7)');   // (just the dark rim a mask or camera gives; the water's colour is in the picture itself)
    fxg.fillStyle = g; fxg.fillRect(0, 0, w, h); canvas.style.filter = 'blur(' + (0.9 + Math.sin((a ? a.t : time) * 1.7) * 0.3).toFixed(2) + 'px)';
  } else {
    const since = a ? a.t - (a.tw || 0) : time - ride.tw, q = clamp(1 - since / (a ? ARR.dry - ARR.breach + 0.6 : 2.6), 0, 1);
    canvas.style.filter = q > 0.02 ? 'blur(' + (q * q * (a ? 7 : 2.5)).toFixed(2) + 'px)' : '';
    fxg.fillStyle = 'rgba(30,90,75,' + (0.3 * q * q).toFixed(3) + ')'; fxg.fillRect(0, 0, w, h);
    for (const r of RUNS) {
      const tt = since - r.d * (a ? 1 : 0.3); if (tt < 0) continue; const y0 = (r.y + r.v * tt * (0.4 + 0.6 * q)) * h, x = r.x * w + Math.sin(tt * 2 + r.x * 30) * 3, g = fxg.createLinearGradient(0, y0 - r.l * h, 0, y0);
      g.addColorStop(0, 'rgba(210,235,225,0)'); g.addColorStop(0.85, 'rgba(210,235,225,' + (0.16 * q).toFixed(3) + ')'); g.addColorStop(1, 'rgba(240,255,250,' + (0.34 * q).toFixed(3) + ')');
      fxg.fillStyle = g; fxg.fillRect(x - r.w / 2, y0 - r.l * h, r.w, r.l * h); fxg.beginPath(); fxg.arc(x, y0, r.w * 0.75, 0, 6.3); fxg.fillStyle = 'rgba(235,250,245,' + (0.3 * q).toFixed(3) + ')'; fxg.fill();
    }
    if (a && q <= 0) arrive = null;
  }
}

/* ---- the abyss close to: which lamps light you, which small things are drawn, steam, drips ---- */
const LSLOT = Array.from({ length: NLA }, (_, i) => ({ i, s: null, k: 0 })), VSP = [];
for (let i = 0; i < 9; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.puff, color: 0xaab6bf, transparent: true, opacity: 0, depthWrite: false, fog: false, rotation: i * 2.1 })); sp.visible = false; scene.add(sp); VSP.push(sp); }
const drip2Pos = new Float32Array(Math.max(1, DRIPS2.length) * 6), drip2Geo = new THREE.BufferGeometry(); drip2Geo.setAttribute('position', new THREE.BufferAttribute(drip2Pos, 3));
{ const l = new THREE.LineSegments(drip2Geo, new THREE.LineBasicMaterial({ color: 0xaebcc4, transparent: true, opacity: 0.55, fog: false })); l.frustumCulled = false; AG.add(l); }
function stepAbFx(dt) {
  for (const sp of VSP) sp.visible = zone.see; if (!zone.see) return;
  const cp = camera.position, LP = abyssU.uLampP.value, LC = abyssU.uLampC.value;
  for (const s of LSITES) s.d = s.p.distanceToSquared(cp);
  const want = []; for (const s of LSITES) { if (s.d > 3600) continue; let j = want.length; if (j < NLA) want.push(s); else if (s.d < want[NLA - 1].d) j = NLA - 1; else continue; while (j > 0 && want[j - 1].d > s.d) { want[j] = want[j - 1]; j--; } want[j] = s; }
  for (const q of LSLOT) { const i = q.s ? want.indexOf(q.s) : -1; if (i >= 0) { want.splice(i, 1); q.k = Math.min(1, q.k + dt * 3); } else q.k = Math.max(0, q.k - dt * 4); }
  for (const q of LSLOT) { if (q.k <= 0) q.s = want.length ? want.shift() : null; const s = q.s; if (s) { LP[q.i].set(s.p.x, s.p.y, s.p.z, s.range); LC[q.i].copy(s.c).multiplyScalar(s.I * q.k); } else LC[q.i].set(0, 0, 0); }
  for (const c of CHUNKS) c.g.visible = c.c.distanceToSquared(cp) < 9000;
  // steam from the three nearest vents
  for (const w of VENTS) w.d = w.p.distanceToSquared(cp);
  const near = VENTS.filter((w) => w.d < 4900).sort((a, b) => a.d - b.d);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const sp = VSP[i * 3 + j], w = near[i]; if (!w) { sp.material.opacity = 0; continue; } const t = (time * 0.33 + j / 3 + i * 0.19) % 1;
    sp.position.set(w.p.x + Math.sin(t * 4 + i * 2 + j) * 0.25 * t + t * 0.5, w.p.y + t * 3.0, w.p.z + Math.cos(t * 3 + j * 2) * 0.2 * t); sp.scale.setScalar(0.45 + t * 2.2); sp.material.opacity = 0.34 * Math.sin(Math.PI * t) * (1 - t * 0.4); }
  for (let i = 0; i < DRIPS2.length; i++) {
    const d = DRIPS2[i]; let a = 0, b = 0;
    if (d.wait > 0) { d.wait -= dt; if (d.wait <= 0) { d.y = d.top; d.v = 0; } }
    else { d.v += 9.8 * dt; d.y -= d.v * dt; a = d.y; b = Math.min(d.top, d.y + 0.06 + d.v * 0.02); if (d.y <= d.bot) { d.wait = d.gap * (0.6 + ((i * 7 + frames) % 10) * 0.08); a = b = d.bot; } }
    drip2Pos[i * 6] = d.x; drip2Pos[i * 6 + 1] = a; drip2Pos[i * 6 + 2] = d.z; drip2Pos[i * 6 + 3] = d.x; drip2Pos[i * 6 + 4] = b; drip2Pos[i * 6 + 5] = d.z;
  }
  drip2Geo.attributes.position.needsUpdate = true;
}
/* ---------------------------------------------------------------- */
/* health, falls, dying; the chimney things and their soot; the pistol */
/* ---------------------------------------------------------------- */
// Health is the shared bar (js/hpbar.js), always shown. A drop of more than DROP.free metres hurts, DROP.k a metre past that (water does
// not). Dead: the view sinks and goes dark, then you are back where you came in (the high deck, the shaft's walkway, or the tunnel's start).
const LIFE = { hp: 100, max: 100, dead: -1, hurtT: 0, wake: 0, deaths: 0, lastFall: 0 }, DROP = { free: 6, k: 9 }, DEAD_T = 2.1;
const HPB = createHPBar(); HPB.show(true);
const VEIL = document.createElement('div'); VEIL.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4'; document.body.appendChild(VEIL);
const HURT = document.createElement('div'); HURT.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;z-index:4;background:radial-gradient(ellipse at center,rgba(120,0,0,0) 42%,rgba(150,12,0,.6) 100%)'; document.body.appendChild(HURT);
function noiseHit(vol, f0, f1, dur, q = 0.7) {
  if (!AC || AC.state !== 'running' || !noiseBuf) return;
  const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
function toneHit(vol, f0, f1, dur, type = 'sine') {
  if (!AC || AC.state !== 'running') return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
const fallDamage = (h) => (h <= DROP.free ? 0 : (h - DROP.free) * DROP.k);
function hurt(n, fall) {
  if (LIFE.dead >= 0 || !(n > 0)) return false;
  if (!fall && window.SCF_STORY && window.SCF_STORY()) n = 1;   // Story difficulty: hits take 1 (falls stay as they are)
  if (window.SCF_INFHP && window.SCF_INFHP()) return false;                    // Admin settings: Unlimited health
  if (window.SCF_WATCH && window.SCF_WATCH.inv && window.SCF_WATCH.inv()) return false;   // the pocket watch is carrying you back
  LIFE.hp -= n; LIFE.since = 0; LIFE.hurtT = 1; noiseHit(0.5, 500, 120, 0.22); toneHit(0.25, 120, 50, 0.2);
  if (LIFE.hp <= 0) { LIFE.hp = 0; LIFE.dead = 0; LIFE.deaths++; LIFE.inAby = ABY.on; conLeave(); PG.trig = false; }
  return true;
}
// down on a floor after a fall of h metres (wet: into water)
function landed(h, wet) { LIFE.lastFall = h; if (!wet) hurt(fallDamage(h), true); }
function respawn() {
  LIFE.dead = -1; LIFE.hp = LIFE.max; LIFE.hurtT = 0; LIFE.wake = 1;
  ride.on = false; ride.phase = ''; ride.under = false; ride.fly = false; ABY.lad = ABY.auto = null; ABY.dip = 0; arrive = null; player.vel.set(0, 0, 0); snapLights = true;
  if (ENTRY.mode === 'shepherd') toArrival();
  else if (LIFE.inAby) { const y = abFloor(0, 1.5, -1.6); player.pos.set(MOUTH.x, y === null ? 0 : y, MOUTH.z - 1.6); player.yaw = 0; player.pitch = -0.03; player.eyeY = player.pos.y; player.onGround = true; ABY.on = true; ABY.fallTop = player.pos.y; where.reg = ABR.i; }   // (died out in the abyss, having come by the tunnel: back on the landing at its mouth, not at the tunnel's start; user 2026-12-16)
  else { const q = ENTRY.mode === 'pool' ? [-2.45, 1.75] : [-2.1, 1.6]; ABY.on = false; player.pos.set(q[0], 0, q[1]); player.yaw = -0.07; player.pitch = -0.03; settle(q[0], q[1]); player.pos.y = player.eyeY = ground(); player.onGround = true; where.reg = -1; }
  if (window.SCF_WATCH && window.SCF_WATCH.cancel) window.SCF_WATCH.cancel();
}
function stepLife(dt) {
  if (LIFE.dead >= 0) { LIFE.dead += dt; if (LIFE.dead >= DEAD_T) respawn(); }
  LIFE.since = (LIFE.since || 0) + dt; if (LIFE.dead < 0 && window.SCF_STORY_REGEN) LIFE.hp = window.SCF_STORY_REGEN(LIFE.hp, LIFE.max, LIFE.since, dt);   // Story difficulty: health comes back
  LIFE.hurtT = Math.max(0, LIFE.hurtT - dt * 1.8); LIFE.wake = Math.max(0, LIFE.wake - dt * 1.3);
}
function drawLife(dt) {
  HPB.update(dt, LIFE.hp, LIFE.max);
  if (GATE_BACK.t < 0 && !(PITW.ride > 3.2)) VEIL.style.opacity = (LIFE.dead >= 0 ? clamp((LIFE.dead - 0.5) / 1.1, 0, 1) : LIFE.wake).toFixed(3);   // (not over the light gate's and the lift car's own fades: stepGate, stepPit)
  HURT.style.opacity = (LIFE.dead >= 0 ? 0.9 : LIFE.hurtT * 0.8).toFixed(3);
}

/* ---- soot: chunky square bits, black and grey with a few embers, on a coarse grid ---- */
const SOOT = [], SOOT_N = 700, SHOTS = [], _sm = new THREE.Matrix4(), _sc = new THREE.Color();
const sootMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }), SOOT_N);
sootMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); sootMesh.frustumCulled = false; sootMesh.count = 0; sootMesh.setColorAt(0, _sc.setRGB(0, 0, 0)); scene.add(sootMesh);
function soot(x, y, z, vx, vy, vz, T, s, em) { if (SOOT.length >= SOOT_N) SOOT.shift(); SOOT.push({ x, y, z, vx, vy, vz, t: 0, T, s, em, g: 0.012 + Math.random() * 0.05 }); }
function burst(x, y, z, n, sp, em = 0.25) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, b = Math.random() * 2 - 1, c = Math.sqrt(1 - b * b), v = sp * (0.3 + Math.random()); soot(x, y, z, Math.cos(a) * c * v, b * v + 0.6, Math.sin(a) * c * v, 0.5 + Math.random() * 0.9, [0.16, 0.24, 0.32][i % 3], Math.random() < em); } }
function stepSoot(dt) {
  const G = 0.08;
  if (dt > 0) for (let i = SOOT.length - 1; i >= 0; i--) { const q = SOOT[i]; q.t += dt; if (q.t >= q.T) { SOOT.splice(i, 1); continue; } const k = Math.exp(-dt * 1.6); q.vx *= k; q.vy = q.vy * k + 0.5 * dt; q.vz *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
  const n = SOOT.length; sootMesh.count = n; if (!n) return;
  for (let i = 0; i < n; i++) { const q = SOOT[i], a = q.t / q.T, s = a < 0.55 ? q.s : a < 0.8 ? q.s * 0.66 : q.s * 0.33;
    _sm.makeScale(s, s, s).setPosition(Math.round(q.x / G) * G, Math.round(q.y / G) * G, Math.round(q.z / G) * G); sootMesh.setMatrixAt(i, _sm);
    if (q.em) { const e = a < 0.5 ? 1 : a < 0.75 ? 0.5 : 0.15; _sc.setRGB(2.4 * e + q.g, 0.7 * e + q.g, 0.1 * e + q.g); } else _sc.setRGB(q.g, q.g, q.g * 1.1);
    sootMesh.setColorAt(i, _sc); }
  sootMesh.instanceMatrix.needsUpdate = true; sootMesh.instanceColor.needsUpdate = true;
}

/* ---- the chimney things: squat stacks of rusty sheet on the tank tops, an ember for a mouth; they stay where they are and spit soot ---- */
// Only there when you came in by the light gate. In range and in plain sight they draw breath (the mouth flares) and spit a ball of soot at
// you; a ball that reaches you hurts. The pistol kills them (FOE.hp); without it nothing does. While the pocket watch holds time they and
// their soot stand still.
const FOE = { hp: 6, range: 46, gap: 2.6, wind: 0.55, speed: 15, dmg: 12, r: 1.3, size: 1.4 }, FOES = [];
HI.perch.forEach((p, i) => {
  const g = new THREE.Group(); g.position.copy(p); g.scale.setScalar(FOE.size); g.visible = false; AG.add(g);
  const body = hiPart(() => {
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283 + 0.5; aBox(Math.cos(a) * 0.44, 0.1, Math.sin(a) * 0.44, 0.26, 0.2, 0.32, PAL.iron, -a); }
    aCyl(P3(0, 0.16, 0), P3(0, 1.25, 0), 0.68, 0.5, 12, [0.44, 0.23, 0.12], false, 0.35);
    aCyl(P3(0, 0.4, 0), P3(0, 0.48, 0), 0.675, 0.665, 12, PAL.iron); aCyl(P3(0, 0.92, 0), P3(0, 0.99, 0), 0.59, 0.58, 12, PAL.iron);
    aCyl(P3(0, 1.25, 0), P3(0, 1.44, 0), 0.55, 0.62, 12, [0.3, 0.17, 0.1]);
    for (let k = 0; k < 4; k++) { const a = k / 4 * 6.283 + 0.78; aBeam(P3(Math.cos(a) * 0.5, 1.44, Math.sin(a) * 0.5), P3(Math.cos(a) * 0.5, 1.66, Math.sin(a) * 0.5), 0.06, PAL.iron); }
    aCyl(P3(0, 1.66, 0), P3(0, 1.9, 0), 0.8, 0.12, 12, [0.36, 0.19, 0.11]);
    aBox(0, 0.74, -0.58, 0.7, 0.4, 0.14, PAL.black); aBox(0, 0.97, -0.6, 0.78, 0.06, 0.2, PAL.iron); aBox(0, 0.51, -0.61, 0.78, 0.06, 0.2, PAL.iron);
    for (const s of [-1, 1]) { aBox(s * 0.24, 1.16, -0.52, 0.2, 0.13, 0.1, PAL.black); aBox(s * 0.62, 0.7, -0.2, 0.1, 0.34, 0.2, PAL.iron, s * 0.4); }
  });
  const emb = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, toneMapped: false }), glowG = new THREE.Group();
  for (const [w, h, x, y, z] of [[0.56, 0.26, 0, 0.74, -0.655], [0.12, 0.07, -0.24, 1.16, -0.575], [0.12, 0.07, 0.24, 1.16, -0.575]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), emb); m.position.set(x, y, z); glowG.add(m); }
  body.add(glowG); g.add(body);
  FOES.push({ i, g, body, emb, hp: FOE.hp, cool: 1.4 + i * 0.37, wind: -1, pop: 0, hitT: 0, los: false, losT: i * 0.04, dead: -1, spits: 0, pos: new V3(MOUTH.x + p.x, p.y + 0.9 * FOE.size, MOUTH.z + p.z), my: p.y + 0.76 * FOE.size });
});
const wrapPi = (a) => a - Math.round(a / 6.2832) * 6.2832;
function spit(f, dx, dy, dz, d) {
  const ox = f.pos.x + dx / d * 1.1, oy = f.my + dy / d * 1.1, oz = f.pos.z + dz / d * 1.1;
  SHOTS.push({ x: ox, y: oy, z: oz, vx: dx / d * FOE.speed, vy: dy / d * FOE.speed, vz: dz / d * FOE.speed, t: 0, acc: 0 }); f.spits++;
  for (let i = 0; i < 7; i++) soot(ox, oy, oz, dx / d * 3 + Math.random() * 2 - 1, dy / d * 3 + Math.random() * 1.5, dz / d * 3 + Math.random() * 2 - 1, 0.5 + Math.random() * 0.5, 0.24, i === 0);
  const v = 1 / (1 + d * 0.07); noiseHit(0.9 * v, 900, 140, 0.3, 0.5); toneHit(0.35 * v, 90, 45, 0.25, 'triangle');
}
function hurtFoe(f, x, y, z) {
  const d = window.SCF_DMG ? window.SCF_DMG(GUN.dmg, f.hp) : GUN.dmg;   // (Admin settings: Damage)
  f.hp -= d; f.hitT = 1; burst(x, y, z, 6, 3, 0.6);
  if (f.hp <= 0) { f.hp = 0; f.dead = 0; f.wind = -1; burst(f.pos.x, f.pos.y + 0.2, f.pos.z, 46, 5, 0.3); noiseHit(0.8, 700, 60, 0.6, 0.4); toneHit(0.3, 160, 30, 0.5, 'sawtooth'); }
  else noiseHit(0.3, 2600, 900, 0.07, 2);
}
function stepShots(dt) {
  if (!(dt > 0)) return; const p = player.pos;
  for (let i = SHOTS.length - 1; i >= 0; i--) {
    const s = SHOTS[i], px = s.x, py = s.y, pz = s.z; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.t += dt; let end = 0;
    if (window.SCF_BALLGUN && window.SCF_BALLGUN.drink(s, 0xff6a20)) { SHOTS.splice(i, 1); continue; }   // sucked into the ball launcher
    // you: the ball's last step against your body (a line from shin to head)
    if (LIFE.dead < 0) for (let k = 0; k <= 2 && !end; k++) { const x = lerp(px, s.x, k / 2), y = lerp(py, s.y, k / 2), z = lerp(pz, s.z, k / 2); if (Math.hypot(x - p.x, y - clamp(y, p.y + 0.25, p.y + 1.65), z - p.z) < 0.72) end = 1; }
    if (!end && zone.see && abRay(px - MOUTH.x, py, pz - MOUTH.z, s.vx / FOE.speed, s.vy / FOE.speed, s.vz / FOE.speed, FOE.speed * dt + 0.15, THREE.DoubleSide)) end = 2;
    if (!end && s.t > FOE.range * 1.4 / FOE.speed) end = 3;
    if (end) { SHOTS.splice(i, 1); burst(s.x, s.y, s.z, end === 1 ? 16 : 9, end === 1 ? 4 : 2.5); if (end === 1) hurt(FOE.dmg); continue; }
    // the ball itself: a knot of big bits made afresh as it flies, and a trail left behind
    s.acc += dt; while (s.acc > 0.022) { s.acc -= 0.022; const r = () => (Math.random() - 0.5) * 0.5;
      soot(s.x + r(), s.y + r(), s.z + r(), s.vx * 0.75, s.vy * 0.75, s.vz * 0.75, 0.1 + Math.random() * 0.08, 0.4, false); soot(s.x + r(), s.y + r(), s.z + r(), s.vx * 0.7, s.vy * 0.7, s.vz * 0.7, 0.12, 0.32, Math.random() < 0.3);
      soot(s.x + r(), s.y + r(), s.z + r(), s.vx * 0.12 + r(), s.vy * 0.12 + 0.3, s.vz * 0.12 + r(), 0.7 + Math.random() * 0.6, 0.24, Math.random() < 0.12); }
  }
}
function stepFoes(dt) {
  const on = ENTRY.foes, W = window.SCF_WATCH, dtE = W && W.frozen && W.frozen() ? 0 : dt, tE = W && W.ft ? W.ft(time) : time, p = player.pos;
  for (const f of FOES) {
    f.g.visible = on; if (!on) continue;
    if (f.dead >= 0) { if (f.dead < 1) { f.dead = Math.min(1, f.dead + dtE / 0.8); const k = ease(f.dead); f.body.scale.set(1 + 0.3 * k, 1 - 0.7 * k, 1 + 0.3 * k); f.body.rotation.z = 0.3 * k; f.emb.color.setRGB(1.5 * (1 - k), 0.4 * (1 - k), 0); } continue; }
    const dx = p.x - f.pos.x, dy = p.y + 1.2 - f.my, dz = p.z - f.pos.z, d = Math.hypot(dx, dy, dz) || 1;
    f.losT -= dtE; if (f.losT <= 0) { f.losT = 0.2; f.los = LIFE.dead < 0 && d < FOE.range && !abRay(f.pos.x - MOUTH.x + dx / d * 1.1, f.my + dy / d * 1.1, f.pos.z - MOUTH.z + dz / d * 1.1, dx / d, dy / d, dz / d, d - 1.8, THREE.DoubleSide); }
    if (d < FOE.range * 1.4) f.g.rotation.y += wrapPi(Math.atan2(-dx, -dz) - f.g.rotation.y) * (1 - Math.exp(-dtE * 4));
    f.cool -= dtE;
    if (f.wind >= 0) { f.wind += dtE; if (f.wind >= FOE.wind) { f.wind = -1; f.cool = FOE.gap; f.pop = 1; spit(f, dx, dy, dz, d); } }
    else if (!f.los) f.cool = Math.max(f.cool, 0.7);
    else if (f.cool <= 0) f.wind = 0;
    f.pop = Math.max(0, f.pop - dtE * 5); f.hitT = Math.max(0, f.hitT - dtE * 6);
    const w = f.wind >= 0 ? f.wind / FOE.wind : 0, br = 1 + 0.03 * Math.sin(tE * 2.3 + f.i * 1.7), sx = 1 + 0.14 * w - 0.1 * f.pop;
    f.body.scale.set(sx, br * (1 - 0.14 * w + 0.2 * f.pop), sx);
    const e = 0.55 + 0.13 * Math.sin(tE * 5 + f.i) + 1.5 * w + 2 * f.hitT; f.emb.color.setRGB(2.0 * e, 0.62 * e + 1.2 * f.hitT, 0.1 * e + 1.2 * f.hitT);
  }
  stepShots(dtE); stepSoot(dtE);
}

/* ---- the pistol (the Black Tower's: js/towercombat.js, js/towergun.js): yours if you came with it (sessionStorage scfGun) ---- */
// A slot in the item bar beside what you carry (js/equip.js Equip.scene). In hand: hold the left button to fire, straight down the middle
// of the view. No magazine, as in the tower. GUN.dmg a round, through Admin's SCF_DMG.
const GUN = { dmg: 2, gap: 0.1, far: 160 }, PG = { has: false, trig: false, ads: 0, adsHeld: false, cool: 0, kick: 0, rec: 0, flashT: 0, shots: 0, vm: null, xh: null, hm: null };
const gunHeld = () => PG.has && (!window.Equip || !window.Equip.scene || window.Equip.sel() === 'pistol');
function gunSync() {
  if (PG.has === ENTRY.gun) return; PG.has = ENTRY.gun;
  if (window.Equip && window.Equip.scene) {
    if (PG.has) { window.Equip.define('pistol', { name: 'Pistol', icon: '<path d="M4 11h29v8H17l-2 3"/><path d="M8 19l-3 14h7l3-11"/><path d="M33 13h4" opacity=".6"/><path d="M14 22c0 3 2 4 4 4" opacity=".6"/>' });
      window.Equip.scene({ items: () => (PG.has ? ['pistol'] : []), only: ['grapple', 'watch', 'gun', 'socket', 'pump', 'rocket', 'ballgun'], sel: 'pistol' }); }
    else window.Equip.scene(null);
  }
  if (PG.has && !PG.vm) vmBuild();
}
function vmBuild() {
  const vs = new THREE.Scene(), vc = new THREE.PerspectiveCamera(70, camera.aspect, 0.01, 10), rig = new THREE.Group(); vc.userData.fovUser = false; vc.updateProjectionMatrix(); vs.add(vc); vc.add(rig);
  vs.add(new THREE.HemisphereLight(0xc4d2de, 0x30363c, 3.2)); const dl = new THREE.DirectionalLight(0xe6eef6, 5); dl.position.set(-0.5, 1, 0.6); vs.add(dl); { const rl = new THREE.DirectionalLight(0x9fb8d0, 2.5); rl.position.set(1, 0.3, -0.4); vs.add(rl); }
  { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), c = mkCanvas(64), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#dfe8f0'); gr.addColorStop(0.5, '#56626c'); gr.addColorStop(1, '#16191c'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; es.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }))); vs.environment = pm.fromScene(es, 0.02).texture; pm.dispose(); }
  const B = buildPistol(true); rig.add(B.group);
  const fc = mkCanvas(128), g = fc.getContext('2d'); g.translate(64, 64);
  for (let i = 0; i < 7; i++) { g.rotate(6.2832 / 7 + (i * 0.37 % 0.3)); const r = g.createLinearGradient(0, 0, 60, 0); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, -5); g.lineTo(58 * (0.6 + (i * 0.53 % 0.4)), 0); g.lineTo(0, 5); g.fill(); }
  { const r2 = g.createRadialGradient(0, 0, 0, 0, 0, 30); r2.addColorStop(0, 'rgba(255,250,230,1)'); r2.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r2; g.beginPath(); g.arc(0, 0, 30, 0, 6.2832); g.fill(); }
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(fc), color: new THREE.Color(1.9, 1.35, 0.85), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); flash.visible = false;
  B.group.add(flash); flash.position.set(0, PISTOL.boreY, -0.215); flash.scale.setScalar(0.09);
  PG.vm = { vs, vc, rig, flash };
  // the crosshair and the mark of a hit, as in the tower
  const XH = document.createElement('div'); XH.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:5;display:none';
  XH.innerHTML = [['-1px', '-12px', '2px', '7px'], ['-1px', '5px', '2px', '7px'], ['-12px', '-1px', '7px', '2px'], ['5px', '-1px', '7px', '2px'], ['-1px', '-1px', '2px', '2px']].map((q) => `<i style="position:absolute;left:${q[0]};top:${q[1]};width:${q[2]};height:${q[3]};background:rgba(255,240,235,.85);box-shadow:0 0 0 1px rgba(0,0,0,.55)"></i>`).join(''); document.body.appendChild(XH);
  const HM = document.createElement('div'); HM.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6;opacity:0';
  HM.innerHTML = [45, -45, 135, -135].map((r) => `<i style="position:absolute;left:-1px;top:-6px;width:2px;height:9px;background:var(--hc,#fff);box-shadow:0 0 0 1px rgba(0,0,0,.5),0 0 6px var(--hg,transparent);transform:rotate(${r}deg) translateY(-11px)"></i>`).join(''); document.body.appendChild(HM);
  PG.xh = XH; PG.hm = HM;
}
function marker(kill) { const HM = PG.hm; if (!HM || !HM.animate) return; HM.style.setProperty('--hc', kill ? '#ff4326' : '#fff'); HM.style.setProperty('--hg', kill ? 'rgba(255,60,30,.9)' : 'transparent');
  HM.animate([{ opacity: 1, transform: `scale(${kill ? 1.5 : 1.25})` }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 0, transform: 'scale(1)' }], { duration: kill ? 520 : 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
const raySphere = (o, d, c, r) => { const x = c.x - o.x, y = c.y - o.y, z = c.z - o.z, b = x * d.x + y * d.y + z * d.z, q = x * x + y * y + z * z - b * b; if (q > r * r) return -1; const t = b - Math.sqrt(r * r - q); return t >= 0 ? t : -1; };
const _go = new V3(), _gd = new V3();
function gunFire() {
  PG.cool = GUN.gap; PG.kick = 1; PG.rec = Math.min(0.06, PG.rec + 0.011); PG.flashT = 0.045; PG.shots++; noiseHit(0.55, 3200, 500, 0.11, 0.4); toneHit(0.4, 170, 45, 0.12, 'triangle');
  if (PG.vm) PG.vm.flash.material.rotation = Math.random() * 6.2832;
  const p = player.pos, cp = Math.cos(player.pitch); _go.set(p.x, player.eyeY + H - EYE, p.z); _gd.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
  let best = GUN.far, foe = null;
  if (zone.see) { const h = abRay(_go.x - MOUTH.x, _go.y, _go.z - MOUTH.z, _gd.x, _gd.y, _gd.z, GUN.far); if (h) best = h.distance; }
  if (ENTRY.foes) for (const f of FOES) { if (f.dead >= 0) continue; const t = raySphere(_go, _gd, f.pos, FOE.r); if (t >= 0 && t < best) { best = t; foe = f; } }
  const x = _go.x + _gd.x * best, y = _go.y + _gd.y * best, z = _go.z + _gd.z * best;
  if (foe) { hurtFoe(foe, x, y, z); marker(foe.dead >= 0); } else if (best < GUN.far) burst(x - _gd.x * 0.1, y - _gd.y * 0.1, z - _gd.z * 0.1, 4, 1.6, 0.8);
  return foe;
}
addEventListener('mousedown', (e) => { if (e.button === 0 && locked() && !paused()) PG.trig = true; if (e.button === 2 && locked() && !paused() && gunHeld()) PG.adsHeld = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) PG.trig = false; if (e.button === 2) PG.adsHeld = false; }); addEventListener('blur', () => { PG.trig = false; PG.adsHeld = false; });
// aiming down the sights (user 2026-12-16): right mouse held pulls the pistol up to the eye and pushes the view in, a little further than the tower used to
const ADS = { pose: { x: 0, y: -0.0217, z: -0.125, rx: 0, ry: 0 }, zoom: 1.6, t: 0.13, fov0: 72, vfov: 56 };
const gunFree = () => gunHeld() && LIFE.dead < 0 && !CON.on && !ride.on && !(arrive && !arrive.free);
function stepGun(dt) {
  gunSync(); PG.cool = Math.max(0, PG.cool - dt); PG.kick *= Math.exp(-dt * 16); PG.rec *= Math.exp(-dt * 8); PG.flashT = Math.max(0, PG.flashT - dt);
  if (PG.trig && PG.cool <= 0 && gunFree()) gunFire();
  PG.ads += ((PG.adsHeld && gunFree() ? 1 : 0) - PG.ads) * Math.min(1, dt / (ADS.t * 0.45)); if (PG.ads < 0.002) PG.ads = 0; if (PG.ads > 0.998) PG.ads = 1;
  { const f = 2 * Math.atan(Math.tan(ADS.fov0 * Math.PI / 360) / (1 + (ADS.zoom - 1) * PG.ads)) * 180 / Math.PI; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
  if (PG.xh) { PG.xh.style.display = gunFree() ? 'block' : 'none'; PG.xh.style.opacity = String(Math.max(0, 1 - PG.ads * 2.2)); }
}
function gunRender() {
  const V = PG.vm; if (!V || !gunFree()) return;
  if (V.vc.aspect !== camera.aspect) { V.vc.aspect = camera.aspect; V.vc.updateProjectionMatrix(); }
  const a = PG.ads, L = (p, q) => p + (q - p) * a, k = PG.kick * (1 - 0.5 * a), sw = Math.sin(bob.t) * 0.002 * (1 - 0.8 * a), P0 = ADS.pose;
  { const f = L(70, ADS.vfov); if (Math.abs(V.vc.fov - f) > 0.01) { V.vc.fov = f; V.vc.updateProjectionMatrix(); } }
  V.rig.position.set(L(0.070, P0.x) + sw, L(-0.060, P0.y) + Math.abs(sw) * 0.6 + k * 0.004, L(-0.190, P0.z) + k * 0.022); V.rig.rotation.set(L(0.04, P0.rx) + k * 0.11, L(0.06, P0.ry), 0); V.flash.visible = PG.flashT > 0;
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(V.vs, V.vc); renderer.autoClear = true;
}
// everything of the game that moves on its own, once a frame (tests call it too)
// into the open light gate on the high deck: back to the Shepherd's chamber, from behind its round door (towerdeep.js fromSewer)
const GATE_BACK = { t: -1 };
function stepGate(dt) {
  if (GATE_BACK.t >= 0) { GATE_BACK.t += dt; VEIL.style.background = '#fff'; VEIL.style.opacity = clamp(GATE_BACK.t / 0.5, 0, 1).toFixed(3); player.vel.set(0, 0, 0); return; }
  if (!ABY.on || CON.on || LIFE.dead >= 0) return;
  const c = HI.door, x = player.pos.x - MOUTH.x, z = player.pos.z - MOUTH.z;
  if (x > c.x + 1.1 || x < c.x - 1 || Math.abs(z - c.z) > 2.4 || Math.abs(player.pos.y - HI.arr.y) > 2.5) return;
  GATE_BACK.t = 0; if (window.SCF_WATCH && window.SCF_WATCH.cancel) window.SCF_WATCH.cancel();
  setTimeout(() => { const u = 'blacktower.html?fromsewer#nointro'; if (window.scfGo) window.scfGo(u, { bg: '#fff' }); else location.href = u; }, 550);
}
function stepGame(dt) { stepLife(dt); stepGun(dt); stepFoes(dt); stepCon(dt); stepGate(dt); stepPit(dt); }

/* ---------------------------------------------------------------- */
/* the frame                                                         */
/* ---------------------------------------------------------------- */
// the five roaming lights: each goes to one of the five nearest lamps, fading out and in when it moves
function stepLights(dt) {
  const p = zone.under ? camera.position : player.pos;
  for (const s of SITES) s.d = Math.hypot(s.pos.x - p.x, s.pos.y - 1.5 - p.y, s.pos.z - p.z);
  const want = SITES.filter((s) => s.I > 0).sort((a, b) => a.d - b.d).slice(0, POOL.length);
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
  if (!busy && !paused()) { walkStep(dt); stepGame(dt); }
  drawLife(dt);
  const p = player.pos;
  // which world is in sight: the abyss is drawn only from the last passage on
  const dm = Math.hypot(p.x - MOUTH.x, p.z - MOUTH.z);
  zone.out = p.z < MOUTH.z + 0.3; zone.see = ride.on && ride.phase === 'drift' ? ride.s > RL - 75 : zone.out || dm < 75 || p.z < MOUTH.z + 50;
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
  // you stoop in the side passages, and at their doors
  { let st = where.reg >= 0 && regions[where.reg].lip !== undefined ? 0.3 : 0; if (!st && p.x < -2.6 && p.x > -3.4) for (const z of SLIDE_Z) if (Math.abs(p.z - z) < 0.75) st = 0.3;
    if (window.SCF_NOCLIP && window.SCF_NOCLIP()) st = 0; stoop.v += (st - stoop.v) * (1 - Math.exp(-dt * 9)); }
  if (arrive && !arrive.free && !busy) stepArrive(dt);
  else if (ride.on) { camera.position.copy(ride.eye); camera.rotation.set(player.pitch, player.yaw, ride.roll); zone.under = ride.under; }
  else {
    if (arrive && arrive.free) arrive.t += dt;
    zone.under = false;
    camera.position.set(p.x, player.eyeY + H - EYE - stoop.v - (ABY.on ? ABY.dip : 0) + (moving ? Math.sin(bob.t) * 0.03 : 0), p.z);
    camera.rotation.set(player.pitch - PG.rec, player.yaw, 0);
  }
  SP.cam(camera);
  // dying: down and over on your side
  if (LIFE.dead >= 0) { const k = ease(clamp(LIFE.dead / 0.9, 0, 1)); camera.position.y -= 1.25 * k; camera.rotation.x += 0.22 * k; camera.rotation.z += 0.95 * k; }
  if (arrive && busy) { camera.position.set(WELL.x, -8.2, WELL.z); camera.rotation.set(1.42, -0.07, 0); zone.under = true; }
  // under water the murk closes in
  zone.pit = PITW.y > PITF + 0.05 && camera.position.y < PITW.y && pitIn(camera.position.x - MOUTH.x, camera.position.z - MOUTH.z);
  if (PTINT.on !== zone.pit) { PTINT.on = zone.pit; PTINT.el.style.opacity = zone.pit ? '1' : '0'; }
  if (zone.under) { scene.fog.color.copy(UFOG); scene.fog.density = -0.55; } else if (zone.pit) { scene.fog.color.copy(PFOG); scene.fog.density = -0.12; } else if (ride.on && ride.phase === 'drift') rideFog(ride.s, scene.fog); else if (scene.fog.density !== 0.026) { scene.fog.color.copy(FOG); scene.fog.density = 0.026; }
  dome.position.copy(camera.position);
  stepLights(dt); stepAbFx(dt); stepAudio(); drawFx(); stepRideFx(dt);
  if (frames < 4) renderer.shadowMap.needsUpdate = true;
  if (warm < 2 && !warmUp()) return;
  if (CON.on) conRender(); else { renderer.render(scene, camera); gunRender(); }
}
// The abyss is out of sight at the start, and the first sight of it used to build its shaders and send all its geometry in one frame: a long
// freeze at the last passage. Now it is behind the loading screen: every shader is handed over at once and built side by side, then all of
// it is drawn once into a single pixel. Nothing else is drawn until then.
let warm = 0, warmT = 0, warmM = null;
function warmUp() {
  const now = performance.now();
  if (warm === 0) { warm = 1; warmT = now; warmM = [...renderer.compile(scene, camera)]; return false; }
  if (now - warmT < 15000 && warmM.some((m) => { const p = renderer.properties.get(m).currentProgram; return p && !p.isReady(); })) return false;
  const vis = [AG.visible, dome.visible, dust.visible], cut = [];
  AG.visible = dome.visible = dust.visible = true; scene.traverse((o) => { if (o.frustumCulled) { cut.push(o); o.frustumCulled = false; } });
  renderer.getSize(_cs); renderer.setViewport(0, 0, 1, 1); renderer.render(scene, camera); renderer.setViewport(0, 0, _cs.x, _cs.y);
  for (const o of cut) o.frustumCulled = true;
  [AG.visible, dome.visible, dust.visible] = vis; warm = 2; warmM = null; return true;
}
if (window.SCF_LOADING && window.SCF_LOADING.hold) window.SCF_LOADING.hold(() => frames > 3 && warm === 2);
requestAnimationFrame(frame);
SP.init({ scene, camera, AG, abyssU, abyssMat, abyssMat2, glowMat, DM, dome, player, keys, ABY, ARMS, CUTS, APIPES, abFloor, abInside, abHas, dust, lightMat, renderer });
window.__sw = { SP, JOIN, PITL, stepJoin, player, keys, scene, camera, renderer, LAMPS, SPAWNS, SITES, POOL, settle, floorAt, ground, walkStep, edge, branches, regions, regionsAt, ROUTE, MOUTH, GP, VP, WELL, zone, M, AG,
  paths: { R1, P2, D2, N3, W3, FP }, ends: { D2: D2_FALL, W3: W3_BARS }, get arrive() { return arrive; }, get tris() { return abyssTris; },
  ABY, PIT, PITF, PITW, PITV, PITD, pitOpen, LADDERS, WAYS, CHUNKS, LSITES, VENTS, TOWERS, abRay, abInside, abFloor, abHas, get detTris() { return detTris; },
  HI, ENTRY, LIFE, DROP, FOE, FOES, SHOTS, SOOT, GUN, PG, CON, ARMS, HPB, hurt, respawn, fallDamage, stepGame, gunFire, gunHeld, armsSet, APIPES, CUTS, PIPES, DECKN, LIFTS, armLit, armHid, armName, pipeCut, conLen, conUi, conEnter, conLeave, conPick, conGrab, conTurn, conNear, conLook, conSees, conView, camGo, CAMB, toArrival, spawn,
  ride, rideJoin, rideAt, rideMargin, RF, RIDE: { L: RL, RS, SLIDES, TK, STAIR, OUT, FALL, ROUTE2, RCH, speed: R_SPEED, umax: R_UMAX } };
// picking up where you left off (js/sewerresume.js asks settle and floorAt): out in the abyss a place is on some level, so its height is kept in mind
try { const t = window.SCF_RESUME && window.SCF_RESUME.take(['sewer']); if (t && t.rec && isFinite(t.rec.y)) { ABY.hint = { x: t.rec.x, y: t.rec.y, z: t.rec.z }; arrive = null; } } catch (e) { /* no note */ }
