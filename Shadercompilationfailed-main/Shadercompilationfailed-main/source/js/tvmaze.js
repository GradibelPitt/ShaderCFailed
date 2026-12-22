// STATIC: the maze of old televisions (user 2026-12-13). Out of the BACKSTAGE fly tower's little door at the top (js/backstage.js) you do
// not come out on the level-select hall's grass any more: you come out here. Heavy old CRT sets (deep boxy backs, bulging glass) stacked
// floor to dark in walls, corridor after corridor, no end you can see. Most screens show places: where you have been and where you are
// going (stills from every level, img/tvmaze_atlas.jpg). Others should not be showing what they show: static that is not quite static, a
// grey man at the end of a corridor of televisions, eyes that follow you, a face with nothing on it, the tag S-0417, door 413, a flat
// line. Some of the screens show you, from behind, live.
// The ways out are televisions too: big sets hung on cables from the ceiling at the end of dead ends, framed in their own colour, light
// running in to them (user 2026-12-13: obvious, not like the others). Hook one with the grapple launcher (js/grapple.js, through SCF_PULL
// like every walking scene) and the line takes you into it:
//   the level-select hall (deep inside, the farthest dead end: hub.html#backstage, as the backstage door did before),
//   the hospital (hospital.html#nointro), the moon station (moonstation.html), the pool (playroom.html).
// Little screens of the hall's grass, low at eye height beside the right openings, lead the way in to the hall's set.
// Big (34 x 34 cells, user 2026-12-13: seven times the first one), the ceiling 20 m up: the real sets go up to about 6 m and above them the
// walls are one flat face of more screens (a shader) to the ceiling. Chunks far from you are not drawn (radius follows the frame rate, ?cull=m).
// Nothing here hurts you. Always first person. Debug: tvmaze.html?deep (start beside the hall's set), ?fig (the man at once), window.__tv.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import './lightcull.js';   // (each pixel skips the lamps that do not reach it)
import { warmShaders } from './shaderwarm.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SAVE = window.SCF_SAVE;
const Q = location.search;

/* ---------------------------------------------------------------- */
/* renderer, scene, camera                                           */
/* ---------------------------------------------------------------- */
const canvas = document.getElementById('c');
canvas.style.display = 'block';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
const FOG = new THREE.Color(0x0a1820);   // (a blue haze in the air, lit by the screens)
const scene = new THREE.Scene();
scene.background = FOG.clone();
scene.fog = new THREE.Fog(FOG, 1.5, 40);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 120); camera.rotation.order = 'YXZ'; camera.layers.enable(2);   // (layer 2: glows the grapple's ray passes through)
// the glow round every lit screen (bloom, at half size), then the tone and colour out
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.7, 0.6, 0.72);
composer.addPass(bloom);
composer.addPass(new OutputPass());
addEventListener('resize', () => { const pr = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------------------------------------------------------------- */
/* the maze (the same every time: a seeded backtracker, a few rooms, a few loops)                                                     */
/* ---------------------------------------------------------------- */
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry(4170417);
const N = 34, CS = 3.8, WT = 1.6, HALF = (N - 1) / 2, CEIL = 20.5;
const cx = (i) => (i - HALF) * CS, cz = (j) => (j - HALF) * CS;
// wallE[i][j]: between (i,j) and (i+1,j); wallS[i][j]: between (i,j) and (i,j+1)
const wallE = [], wallS = [];
for (let i = 0; i < N; i++) { wallE.push(new Array(N).fill(true)); wallS.push(new Array(N).fill(true)); }
{
  const seen = new Set(), st = [[0, 17]]; seen.add('0,17');
  while (st.length) {
    const [i, j] = st[st.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(a + ',' + b));
    if (!nb.length) { st.pop(); continue; }
    const [a, b] = nb[Math.floor(rnd() * nb.length)];
    if (a > i) wallE[i][j] = false; else if (a < i) wallE[a][j] = false; else if (b > j) wallS[i][j] = false; else wallS[i][b] = false;
    seen.add(a + ',' + b); st.push([a, b]);
  }
}
// rooms: wider halls where the walls stand back and the rows of screens go on into the fog
const ROOMS = [];
for (let k = 0, tries = 0; k < 22 && tries < 400; tries++) {
  const w = 2 + Math.floor(rnd() * 3), h = 2 + Math.floor(rnd() * 3), i0 = 1 + Math.floor(rnd() * (N - w - 2)), j0 = 1 + Math.floor(rnd() * (N - h - 2));
  if (i0 < 4 && Math.abs(j0 + h / 2 - 17) < 5) continue;
  if (ROOMS.some((r) => i0 < r[0] + r[2] + 1 && r[0] < i0 + w + 1 && j0 < r[1] + r[3] + 1 && r[1] < j0 + h + 1)) continue;
  ROOMS.push([i0, j0, w, h]); k++;
}
for (const [i0, j0, w, h] of ROOMS) {
  for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + h; j++) { if (i < i0 + w - 1) wallE[i][j] = false; if (j < j0 + h - 1) wallS[i][j] = false; }
}
for (let k = 0; k < 84; k++) { const i = 1 + Math.floor(rnd() * (N - 3)), j = 1 + Math.floor(rnd() * (N - 3)); if (rnd() < 0.5) wallE[i][j] = false; else wallS[i][j] = false; }
const open = (i, j, a, b) => {
  if (a < 0 || b < 0 || a >= N || b >= N) return false;
  if (a > i) return !wallE[i][j]; if (a < i) return !wallE[a][j]; if (b > j) return !wallS[i][j]; return !wallS[i][b];
};
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cellOf = (x, z) => [clamp(Math.round(x / CS + HALF), 0, N - 1), clamp(Math.round(z / CS + HALF), 0, N - 1)];
const START = [0, 17];
// distances from the start
const dist = []; for (let i = 0; i < N; i++) dist.push(new Array(N).fill(-1));
const par = {};
{
  const q = [START]; dist[START[0]][START[1]] = 0;
  while (q.length) { const [i, j] = q.shift(); for (const [a, b] of DIRS) { const x = i + a, y = j + b; if (open(i, j, x, y) && dist[x][y] < 0) { dist[x][y] = dist[i][j] + 1; par[x + ',' + y] = [i, j]; q.push([x, y]); } } }
}
const exits = (i, j) => DIRS.filter(([a, b]) => open(i, j, i + a, j + b)).length;
const deadEnds = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (exits(i, j) === 1 && !(i === START[0] && j === START[1])) deadEnds.push([i, j, dist[i][j]]);
deadEnds.sort((a, b) => b[2] - a[2]);
const MAXD = deadEnds[0][2];
// the ways out, by how deep they are: the hall the deepest, the rest on the way
function pickDead(frac, taken) {
  let best = null, bd = 1e9;
  for (const d of deadEnds) { if (taken.some((t) => Math.abs(t[0] - d[0]) + Math.abs(t[1] - d[1]) < 3)) continue; const e = Math.abs(d[2] - frac * MAXD); if (e < bd) { bd = e; best = d; } }
  return best;
}
const PORTAL_DEF = [
  { id: 'hub', tile: 47, url: 'hub.html#backstage', frac: 1.0 },
  { id: 'hospital', tile: 41, url: 'hospital.html#nointro', frac: 0.35 },
  { id: 'moon', tile: 19, url: 'moonstation.html', frac: 0.55 },
  { id: 'pool', tile: 25, url: 'playroom.html', frac: 0.75 },
];
{ const taken = [START]; for (const P of PORTAL_DEF) { const d = pickDead(P.frac, taken); P.cell = [d[0], d[1]]; taken.push(P.cell); } }
// the way in to the hall's set: its cells, and where each turns
const PATH = [];
{ let c = PORTAL_DEF[0].cell; while (c) { PATH.unshift(c); c = par[c[0] + ',' + c[1]]; } }
const onPath = new Map(); PATH.forEach((c, k) => onPath.set(c[0] + ',' + c[1], k));

/* ---------------------------------------------------------------- */
/* the walls: segments, each with its two faces (the outside walls only their inner face)                                             */
/* ---------------------------------------------------------------- */
const segs = [];   // { x0, x1, z0, z1, faces: [{ px, pz, nx, nz, len, cell:[i,j], side }] }
function seg(xc, zc, along, faces) {
  const L = CS + WT;
  const s = along === 'z' ? { x0: xc - WT / 2, x1: xc + WT / 2, z0: zc - L / 2, z1: zc + L / 2 } : { x0: xc - L / 2, x1: xc + L / 2, z0: zc - WT / 2, z1: zc + WT / 2 };
  s.faces = faces.map((f) => ({ ...f, len: L, along })); segs.push(s); return s;
}
for (let i = -1; i < N; i++) for (let j = 0; j < N; j++) {   // walls along z, east of cell i
  const outer = i < 0 || i === N - 1; if (!outer && !wallE[i][j]) continue;
  const x = (i - HALF) * CS + CS / 2, z = cz(j), f = [];
  if (i >= 0) f.push({ px: x - WT / 2, pz: z, nx: -1, nz: 0, cell: [i, j] });
  if (i < N - 1) f.push({ px: x + WT / 2, pz: z, nx: 1, nz: 0, cell: [i + 1, j] });
  seg(x, z, 'z', f);
}
for (let j = -1; j < N; j++) for (let i = 0; i < N; i++) {   // walls along x, south of cell j
  const outer = j < 0 || j === N - 1; if (!outer && !wallS[i][j]) continue;
  const x = cx(i), z = (j - HALF) * CS + CS / 2, f = [];
  if (j >= 0) f.push({ px: x, pz: z - WT / 2, nx: 0, nz: -1, cell: [i, j] });
  if (j < N - 1) f.push({ px: x, pz: z + WT / 2, nx: 0, nz: 1, cell: [i, j + 1] });
  seg(x, z, 'x', f);
}
// a few towers standing free in the big room
for (const [i, j] of ROOMS.filter((r) => r[2] >= 3 && r[3] >= 3).map((r) => [r[0] + 1, r[1] + 1])) { const x = cx(i), z = cz(j); segs.push({ x0: x - 1.0, x1: x + 1.0, z0: z - 1.0, z1: z + 1.0, faces: DIRS.map(([a, b]) => ({ px: x + a * 1.0, pz: z + b * 1.0, nx: a, nz: b, len: 2.0, along: a ? 'z' : 'x', cell: [i, j], tower: true })) }); }

/* ---------------------------------------------------------------- */
/* the sets: one old CRT model (a deep tapered back, a bezel, a bulging screen), instanced by the thousand                            */
/* ---------------------------------------------------------------- */
function crtBody() {
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 2), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const z = p.getZ(k);
    if (z < -0.25) { p.setX(k, p.getX(k) * 0.58); p.setY(k, p.getY(k) * 0.6 + 0.04); }
    else if (Math.abs(z) < 0.01) p.setZ(k, 0.24);
  }
  g.computeVertexNormals(); return g;
}
const SW = 0.86, SH = 0.8;    // the glass, as a part of the front
function crtGlass() {
  const g = new THREE.PlaneGeometry(SW, SH, 6, 4), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const u = p.getX(k) / (SW / 2), v = p.getY(k) / (SH / 2); p.setZ(k, 0.505 + 0.018 * (1 - u * u * 0.8) * (1 - v * v * 0.8)); }
  p.needsUpdate = true; g.computeVertexNormals(); return g;
}
const BODY = crtBody(), GLASS = crtGlass();
const CAB = new THREE.BoxGeometry(1, 1, 1);
// the set's bezel, a darker frame inset round the glass (a thin box behind the glass, a little bigger than it)
const BEZ = new THREE.BoxGeometry(SW + 0.08, SH + 0.08, 0.04); BEZ.translate(0, 0, 0.475);   // (its face just behind the glass's edge, so the glass shows whole)

// what each screen does (aInfo.y): 0 places (changes channel now and then), 1 static with something in it for a moment, 2 plain static,
// 3 off (dark glass), 4 you, live, 5 the hall's grass (the way), 6 an eye that follows you, 7 one picture that stays (creepy),
// 8 blue, no signal, 9 a way out (clean and steady)
const M_PLACE = 0, M_FLASH = 1, M_STATIC = 2, M_OFF = 3, M_LIVE = 4, M_WAY = 5, M_EYE = 6, M_STAY = 7, M_BLUE = 8;
const NLEV = 48, UNS0 = 48, NUNS = 15, T_HUB = 47, T_BSDOOR = 8, T_NOD = 64;
const CABS = [];
const _o = new THREE.Object3D();
const PAL = [0x101214, 0x0a0b0c, 0x1a1916, 0x1c140e, 0x26241f, 0x121619, 0x2e2a24];
const eyeSpots = [], liveSpots = [];
// the eye clusters and the live sets: in dead ends and wrong turns
{
  const de = deadEnds.filter((d) => !PORTAL_DEF.some((P) => P.cell[0] === d[0] && P.cell[1] === d[1]));
  for (let k = 0; k < de.length; k++) { const d = de[k]; if (k % 3 === 0) eyeSpots.push(d); else if (k % 3 === 1) liveSpots.push(d); }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!onPath.has(i + ',' + j) && exits(i, j) >= 3 && ((i * 7 + j * 3) % 4 === 0)) liveSpots.push([i, j]);
}
const isSpot = (list, c) => list.some((s) => s[0] === c[0] && s[1] === c[1]);
const PORTALS = [];
// the sets go into chunks as they are made (flat number lists: there are a hundred thousand of them, no object each)
const CH = 4 * CS, CHHALF = N * CS / 2 + CS, CHN = Math.ceil(2 * CHHALF / CH);
const CHUNKS = new Map();   // key -> { m: [], info: [], col: [], fac: { pos: [], uv: [], f: [] }, x, z }
function chunkAt(x, z) {
  const ci = clamp(Math.floor((x + CHHALF) / CH), 0, CHN - 1), cj = clamp(Math.floor((z + CHHALF) / CH), 0, CHN - 1), k = ci * 100 + cj;
  let c = CHUNKS.get(k);
  if (!c) { c = { m: [], info: [], col: [], fac: { pos: [], uv: [], f: [] }, x: -CHHALF + (ci + 0.5) * CH, z: -CHHALF + (cj + 0.5) * CH }; CHUNKS.set(k, c); }
  return c;
}
let tvCount = 0;
// a flat face of screens from y0 to the ceiling, a little behind the fronts of the real sets (they cover its foot)
function facade(c0x, c0z, nx, nz, len, y0, seed) {
  const rx = nz, rz = -nx, c = chunkAt(c0x, c0z), F = c.fac, base = F.pos.length / 3;
  const us = [-len / 2, len / 2, len / 2, -len / 2], ys = [0, 0, CEIL, CEIL];
  for (let k = 0; k < 4; k++) { F.pos.push(c0x + rx * us[k], ys[k], c0z + rz * us[k]); F.uv.push(us[k] + seed * 3.1, ys[k]); F.f.push(seed, y0, 0); }
  (F.idx || (F.idx = [])).push(base, base + 1, base + 2, base, base + 2, base + 3);
}
function placeFace(f) {
  const L = f.len, tx = f.along === 'z' ? 0 : 1, tz = f.along === 'z' ? 1 : 0;
  const yaw = Math.atan2(f.nx, f.nz);
  const cellKey = f.cell[0] + ',' + f.cell[1];
  const pk = onPath.get(cellKey);
  const eye = isSpot(eyeSpots, f.cell), live = isSpot(liveSpots, f.cell);
  const startWall = f.cell[0] === START[0] && f.cell[1] === START[1] && f.nx === 1;
  // where the right opening out of this cell is (for the little screens of grass beside it)
  let wayAt = null;
  if (pk !== undefined && pk < PATH.length - 1) { const nx = PATH[pk + 1]; wayAt = { x: (cx(f.cell[0]) + cx(nx[0])) / 2, z: (cz(f.cell[1]) + cz(nx[1])) / 2 }; }
  const tall = f.tower ? 5.6 : 4.2 + rnd() * 1.8 + (rnd() < 0.3 ? 0.8 : 0);   // (the real sets; above them the flat face goes on to the ceiling)
  let t = -L / 2 + rnd() * 0.1, minTop = 99;
  const cols = [];
  while (t < L / 2 - 0.3) { let w = 1.0 + rnd() * 0.5; if (t + w > L / 2 + 0.15) { w = L / 2 + 0.1 - t; if (w < 0.75) break; } cols.push({ t, w }); t += w + 0.02 + rnd() * 0.05; }   // (big sets, user 2026-12-15: fewer, bigger, so the high ones can still be read)
  cols.forEach((c, ci) => {
    let y = 0;
    const base = (rnd() < 0.45 && !f.tower) ? 0.35 + rnd() * 0.3 : 0;
    const along = c.t + c.w / 2;
    const wx = f.px + tx * along, wz = f.pz + tz * along;
    const ch = chunkAt(wx, wz);
    if (base > 0) { CABS.push({ x: wx + f.nx * 0.05, z: wz + f.nz * 0.05, y: base / 2, w: c.w + 0.04, h: base, d: 0.55, yaw, col: PAL[(ci * 3) % PAL.length] }); y = base; }
    while (y < tall) {
      const w = c.w * (0.88 + rnd() * 0.14), h = w * (0.72 + rnd() * 0.08);
      const d = Math.min(WT / 2 - 0.04, w * (0.85 + rnd() * 0.2));
      const up = sstep(2.0, 6.0, y);
      const out = (rnd() - 0.6) * 0.14 + up * rnd() * 0.2;
      const yj = (rnd() - 0.5) * (0.16 + 0.3 * up), pitch = y > 2.0 ? 0.06 + rnd() * 0.14 + 0.16 * up : (rnd() - 0.5) * 0.04, roll = (rnd() - 0.5) * (0.05 + 0.08 * up);
      const cy = y + h / 2;
      const px = wx + f.nx * (-d / 2 + out + 0.02), pz = wz + f.nz * (-d / 2 + out + 0.02);
      _o.position.set(px, cy, pz); _o.rotation.order = 'YXZ'; _o.rotation.set(pitch, yaw + yj, roll); _o.scale.set(w, h, d); _o.updateMatrix();
      // what it shows
      const eyeY = cy > 0.9 && cy < 2.3;
      let mode = M_PLACE, tile = Math.floor(rnd() * NLEV), r = rnd();
      if (startWall) { mode = M_STAY; tile = T_BSDOOR; }
      else if (wayAt && eyeY && Math.hypot(wx - wayAt.x, wz - wayAt.z) < 1.25 && exits(f.cell[0], f.cell[1]) >= 2) { mode = M_WAY; tile = T_HUB; }
      else if (eye && r < 0.7) mode = M_EYE;
      else if (live && r < 0.55 && cy < 3) mode = M_LIVE;
      else if (r < 0.1) { mode = M_FLASH; tile = UNS0 + Math.floor(rnd() * NUNS); }
      else if (r < 0.14) { mode = M_STAY; tile = UNS0 + Math.floor(rnd() * NUNS); }
      else if (r < 0.15 && eyeY) { mode = M_STAY; tile = T_NOD + Math.floor(rnd() * 8); }   // (other games' rooms, now and then: tiles 64-71)
      else if (r < 0.17) mode = M_STATIC;
      else if (r < 0.24) mode = M_OFF;
      else if (r < 0.25) mode = M_BLUE;
      if (mode === M_PLACE && tile === T_HUB) tile = 12;
      for (let k = 0; k < 16; k++) ch.m.push(_o.matrix.elements[k]);
      ch.info.push(tile, mode, rnd(), 0.75 + rnd() * 0.5); ch.col.push(PAL[Math.floor(rnd() * PAL.length)]);
      tvCount++;
      if (mode === M_LIVE) liveTVs.push(new V3(px + f.nx * d / 2, cy, pz + f.nz * d / 2));
      y += h * (0.98 + rnd() * 0.03);
      if (rnd() < 0.04 && y < tall - 1) y += 0.3 + rnd() * 0.4;   // (a gap where one is missing)
    }
    minTop = Math.min(minTop, y);
  });
  facade(f.px - f.nx * 0.22, f.pz - f.nz * 0.22, f.nx, f.nz, L, Math.max(0, minTop - 0.4), rnd());
}
const liveTVs = [];
for (const s of segs) for (const f of s.faces) placeFace(f);
// the free ends of walls: screens there too (a face across the end, a little in)
for (const s of segs) {
  if (s.faces[0] && s.faces[0].tower) continue;
  const alongZ = s.z1 - s.z0 > s.x1 - s.x0, mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2;
  for (const sg of [-1, 1]) {
    const ex = alongZ ? mx : (sg > 0 ? s.x1 : s.x0), ez = alongZ ? (sg > 0 ? s.z1 : s.z0) : mz;
    const bx = ex + (alongZ ? 0 : sg * 0.1), bz = ez + (alongZ ? sg * 0.1 : 0);
    if (segs.some((o) => o !== s && bx > o.x0 && bx < o.x1 && bz > o.z0 && bz < o.z1)) continue;
    const nx = alongZ ? 0 : sg, nz = alongZ ? sg : 0;
    facade(ex - nx * 0.3, ez - nz * 0.3, nx, nz, WT - 0.44, 0, rnd());
  }
}
// the ways out: hung from the ceiling in the middle of their dead end, facing the way you come in
for (const P of PORTAL_DEF) {
  const [i, j] = P.cell, o = DIRS.find(([a, b]) => open(i, j, i + a, j + b)) || [1, 0];
  PORTALS.push({ ...P, at: new V3(cx(i), 4.55, cz(j)), n: new V3(o[0], 0, o[1]) });
}

// into chunks (so the far ones are not drawn), each an instanced body, glass and bezel, and the flat face above
const bodyM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.2 });
const bezM = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.35, metalness: 0.2 });
const cabM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.05 });
const atlas = new THREE.TextureLoader().load('img/tvmaze_atlas.jpg', () => { atlasReady = true; });
let atlasReady = false;
atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4; atlas.generateMipmaps = true;
const feedRT = new THREE.WebGLRenderTarget(320, 240, { depthBuffer: true });
feedRT.texture.colorSpace = THREE.SRGBColorSpace;
const blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blackTex.needsUpdate = true;
const U = {
  uAtlas: { value: atlas }, uFeed: { value: feedRT.texture }, uTime: { value: 0 }, uCam: { value: new V3() },
  uFogC: { value: FOG }, uFogN: { value: 1.5 }, uFogF: { value: 40 },
  uGlitch: { value: new THREE.Vector4(0, 0, 0, 0) }, uAll: { value: 0 }, uFig: { value: 0 },
};
const glassM = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: /* glsl */`
    attribute vec4 aInfo;
    varying vec2 vUv; varying vec4 vInfo; varying vec3 vW, vT, vB, vN; varying float vD;
    void main() {
      vUv = uv; vInfo = aInfo;
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0); vW = w.xyz;
      vT = normalize(mat3(m) * vec3(1.0, 0.0, 0.0)); vB = normalize(mat3(m) * vec3(0.0, 1.0, 0.0)); vN = normalize(mat3(m) * vec3(0.0, 0.0, 1.0));
      vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uAtlas, uFeed; uniform float uTime, uFogN, uFogF, uAll, uFig; uniform vec3 uCam, uFogC; uniform vec4 uGlitch;
    varying vec2 vUv; varying vec4 vInfo; varying vec3 vW, vT, vB, vN; varying float vD;
    float h1(float n) { return fract(sin(n * 91.345) * 43758.5453); }
    float h2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }   // (no sin: big arguments lose precision on some GPUs and the grain blew out)
    vec3 tile(float t, vec2 uv) { float c = mod(t, 8.0), r = floor(t / 8.0); uv = 0.012 + uv * 0.976; return texture2D(uAtlas, vec2((c + uv.x) / 8.0, (8.0 - r + uv.y) / 9.0)).rgb; }
    float snow(vec2 uv, float s) { float n = h2(floor(uv * vec2(260.0, 190.0)) + mod(floor(uTime * 24.0), 997.0) * 7.31 + s * 113.0); return n * n * 0.85 + 0.05 * sin(uv.y * 40.0 + uTime * 30.0); }
    vec3 eye(vec2 uv, float s) {
      vec3 toC = normalize(uCam - vW); vec2 look = clamp(vec2(dot(toC, vT), dot(toC, vB)) * 1.4, -1.0, 1.0);
      vec2 p = (uv - 0.5) * vec2(2.6, 2.0);
      float open = max(0.03, smoothstep(0.0, 0.05, abs(fract(uTime * 0.11 + s * 7.0) - 0.5) * 2.0));
      float lid = 0.62 * (1.0 - p.x * p.x / 1.3) * open;
      float inA = step(abs(p.y), lid) * step(abs(p.x), 1.12);
      vec2 ic = look * vec2(0.45, 0.22); float di = length(p - ic);
      float near = clamp(1.0 - length(uCam - vW) / 6.0, 0.0, 1.0);
      float pr = mix(0.2, 0.11, near);
      float ang = atan(p.y - ic.y, p.x - ic.x);
      vec3 sk = vec3(0.16, 0.18, 0.18) * (1.0 - 0.45 * length(p)) - 0.1 * smoothstep(0.0, 0.25, abs(abs(p.y) - lid - 0.08));
      vec3 sc = vec3(0.62, 0.64, 0.6) * (1.0 - 0.45 * p.x * p.x) * (0.85 + 0.15 * sin(p.x * 30.0 + p.y * 20.0));
      vec3 ir = vec3(0.35, 0.42, 0.4) * (0.75 + 0.25 * sin(ang * 23.0 + s * 9.0)) * (1.0 - 0.5 * di / 0.42);
      vec3 col = sc; col = mix(col, ir, step(di, 0.42)); col = mix(col, vec3(0.02), step(di, pr));
      col += step(length(p - ic - vec2(-0.12, 0.12)), 0.05) * 0.8;
      return mix(sk, col, inA);
    }
    void main() {
      float mode = vInfo.y, s = vInfo.z, br = vInfo.w, t0 = vInfo.x;
      vec3 toC = normalize(uCam - vW);
      // the curve of the glass
      vec2 q = vUv - 0.5; q *= 1.0 + dot(q, q) * 0.06; vec2 uv = q + 0.5;
      vec2 rq = max(abs(vUv - 0.5) - vec2(0.44, 0.42), 0.0); float inside = 1.0 - smoothstep(0.045, 0.06, length(rq));
      // a roll now and then, and a tear across
      float roll = fract(uTime * (0.07 + s * 0.05) + s);
      float tear = step(0.985, h1(floor(uTime * 9.0) + s * 77.0)) * (h2(vec2(floor(uv.y * 40.0), floor(uTime * 30.0))) - 0.5) * 0.08;
      uv.x += tear;
      vec3 col = vec3(0.0); float grain = 0.035, glow = 1.0;
      float per = 6.0 + s * 10.0, tt = uTime + s * 60.0, k = floor(tt / per), ph = mod(tt, per);
      if (mode < 0.5) {
        float tl = mod(t0 + k * 7.0 + floor(s * 13.0), 47.0);
        if (tl > 46.5) tl = 12.0;
        col = tile(tl, uv);
        float lum = dot(col, vec3(0.3, 0.55, 0.15)); col = mix(col, vec3(pow(lum, 1.25)) * vec3(0.5, 0.92, 1.05), 0.74) * 1.15;
        if (h1(s * 17.0 + k * 3.1) < 0.045) col = tile(64.0 + mod(floor(s * 31.0) + k, 8.0), uv) * 0.9;   // (now and then another game's picture: a nod)
        if (ph < 0.3) col = vec3(snow(uv, s)) * 0.35;
        if (h1(floor(uTime * 7.0) + s * 311.0) < 0.004) col = tile(48.0 + floor(h1(s + k) * 15.0), uv);
      } else if (mode < 1.5) {
        col = vec3(0.015, 0.025, 0.028) + vec3(snow(uv, s)) * 0.06;
        float on = step(per - 0.5 - s * 0.4, ph);
        col = mix(col, tile(48.0 + mod(t0 - 48.0 + k * 5.0, 15.0), uv) * 1.1, on);
        grain = 0.12;
      } else if (mode < 2.5) {
        col = vec3(snow(uv, s)) * vec3(0.24, 0.3, 0.32); grain = 0.0;
      } else if (mode < 3.5) {
        float sp = pow(max(0.0, dot(reflect(-toC, vN), normalize(vec3(0.2, 1.0, 0.1)))), 6.0);
        col = vec3(0.012, 0.02, 0.022) + vec3(0.05, 0.09, 0.1) * sp; grain = 0.0; glow = 0.0;
      } else if (mode < 4.5) {
        col = texture2D(uFeed, uv).rgb;
        float lum = dot(col, vec3(0.3, 0.55, 0.15)); col = vec3(lum) * vec3(0.7, 1.05, 1.0) * 1.5; grain = 0.12;
      } else if (mode < 5.5) {
        col = tile(t0, uv) * (0.55 + 0.04 * sin(uTime * 3.0 + s * 9.0)); grain = 0.04;
      } else if (mode < 6.5) {
        col = eye(uv, s) * 0.9; grain = 0.1;
      } else if (mode < 7.5) {
        col = tile(t0, uv); float lum = dot(col, vec3(0.3, 0.55, 0.15)); col = mix(col, vec3(lum) * vec3(0.7, 1.0, 1.0), 0.5); grain = 0.1;
        col *= 0.85 + 0.15 * step(0.08, h1(floor(uTime * 11.0) + s * 5.0));
      } else if (mode < 8.5) {
        col = vec3(0.05, 0.12, 0.6); grain = 0.02;
      } else {
        col = tile(t0, uv) * 0.78; grain = 0.015;
        col *= 0.93 + 0.07 * sin(uTime * 2.2 + s * 4.0);
        col += vec3(0.08, 0.12, 0.12) * (1.0 - smoothstep(0.35, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5))));
      }
      // when he goes: the sets round him all cut to snow
      float gd = length(vW - uGlitch.xyz);
      float gk = uGlitch.w * (1.0 - smoothstep(4.0, 9.0, gd));
      gk = max(gk, uAll);
      if (mode < 8.5 && mode != 3.0) col = mix(col, vec3(snow(uv, s + 3.0)), gk);
      // the tube: lines, grain, the bright band rolling up, the edges darker
      col *= 0.82 + 0.18 * sin(uv.y * 380.0);
      col *= 1.0 + (h2(floor(uv * vec2(320.0, 240.0)) + floor(uTime * 24.0) * 3.7) - 0.5) * grain * 5.0;   // (grain in proportion: added in linear light it turned every dark picture to snow)
      col *= 1.0 + 0.25 * smoothstep(0.05, 0.0, abs(uv.y - roll)) * glow;
      vec2 e = abs(vUv - 0.5) * 2.0; col *= 1.0 - 0.55 * pow(max(e.x, e.y), 4.0);
      col *= inside * br * 1.3;
      // a little light off the glass itself
      float fr = pow(1.0 - max(0.0, dot(toC, vN)), 3.0); col += vec3(0.02, 0.035, 0.04) * fr;
      col = mix(col, uFogC, smoothstep(uFogN + 6.0, uFogF, vD) * 0.92);
      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);   // (never below black: the bloom's float buffer keeps negatives and the tone curve turns them into bright specks)
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// the flat face of screens above the real sets: columns and rows of fronts, each its own channel (no geometry, all in the shader)
const facadeM = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: /* glsl */`
    attribute vec3 aF;
    varying vec2 vP; varying vec3 vF, vW; varying float vD;
    void main() { vP = uv; vF = aF; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uAtlas; uniform float uTime, uFogN, uFogF, uAll; uniform vec3 uFogC; uniform vec4 uGlitch;
    varying vec2 vP; varying vec3 vF, vW; varying float vD;
    float h2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      float cw = 1.6;
      float ci = floor(vP.x / cw), cu = fract(vP.x / cw);
      float hs = h2(vec2(ci, vF.x * 97.0));
      float rh = 1.15 + 0.25 * hs;
      float yy = vP.y - vF.y + hs * rh;
      float ri = floor(yy / rh), rv = fract(yy / rh);
      float cs = h2(vec2(ci * 3.1 + vF.x * 71.0, ri * 1.7 + 5.0)), cs2 = h2(vec2(ri * 2.3 + 1.0, ci * 1.3 + vF.x * 13.0));
      float body = step(0.025, cu) * step(cu, 0.975) * step(0.03, rv) * step(rv, 0.97);
      vec3 col = vec3(0.02, 0.022, 0.024) * (0.6 + 0.8 * cs2) * body;
      vec2 su = vec2((cu - 0.07) / 0.86, (rv - 0.1) / 0.8);
      vec2 rq = max(abs(su - 0.5) - vec2(0.42, 0.4), 0.0); float inside = (1.0 - smoothstep(0.06, 0.08, length(rq))) * step(abs(su.x - 0.5), 0.5) * step(abs(su.y - 0.5), 0.5);
      float k = floor((uTime + cs * 60.0) / (7.0 + cs * 9.0));
      vec3 sc;
      if (cs < 0.13) sc = vec3(0.012, 0.02, 0.022);
      else if (cs < 0.2) sc = vec3(h2(floor(su * vec2(90.0, 70.0)) + mod(floor(uTime * 20.0), 997.0) * 3.7 + cs * 50.0)) * vec3(0.22, 0.28, 0.3);
      else if (cs < 0.212) sc = vec3(0.05, 0.12, 0.6);
      else {
        float tl = mod(floor(cs * 997.0) + k * 7.0, 47.0); if (cs > 0.975) tl = 48.0 + mod(floor(cs * 1000.0), 15.0);
        vec2 sg = vec2(0.976 / (8.0 * cw * 0.86), 0.976 / (9.0 * rh * 0.8));
        vec2 tu = 0.012 + clamp(su, 0.0, 1.0) * 0.976; float c = mod(tl, 8.0), r = floor(tl / 8.0);
        sc = textureGrad(uAtlas, vec2((c + tu.x) / 8.0, (8.0 - r + tu.y) / 9.0), dFdx(vP) * sg, dFdy(vP) * sg).rgb;
        float lum = dot(sc, vec3(0.3, 0.55, 0.15)); sc = mix(sc, vec3(pow(lum, 1.25)) * vec3(0.5, 0.92, 1.05), 0.74) * 1.15;
        if (cs > 0.945 && cs < 0.975) { tl = 64.0 + mod(floor(cs * 4001.0) + k, 8.0); tu = 0.012 + clamp(su, 0.0, 1.0) * 0.976; c = mod(tl, 8.0); r = floor(tl / 8.0); sc = textureGrad(uAtlas, vec2((c + tu.x) / 8.0, (8.0 - r + tu.y) / 9.0), dFdx(vP) * sg, dFdy(vP) * sg).rgb * 0.9; }
      }
      float gk = max(uAll, uGlitch.w * (1.0 - smoothstep(4.0, 9.0, length(vW - uGlitch.xyz))));
      sc = mix(sc, vec3(h2(floor(su * vec2(90.0, 70.0)) + floor(uTime * 24.0) * 5.1 + cs * 9.0)), gk);
      sc *= 0.82 + 0.18 * sin(su.y * 300.0);
      vec2 e = abs(su - 0.5) * 2.0; sc *= (1.0 - 0.55 * pow(max(e.x, e.y), 4.0)) * (0.75 + 0.5 * cs2) * 1.1;
      col = mix(col, sc, inside * body);
      if (cs2 > 0.965) col = vec3(0.004);
      col = mix(col, vec3(0.008, 0.01, 0.011), step(vP.y, vF.y));
      col = mix(col, uFogC, smoothstep(uFogN + 6.0, uFogF, vD) * 0.92);
      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const tvMeshes = [], CHLIST = [];
{
  const col = new THREE.Color(), M = new THREE.Matrix4();
  for (const c of CHUNKS.values()) {
    const G = new THREE.Group(); G.userData = { x: c.x, z: c.z }; scene.add(G); CHLIST.push(G);
    const n = c.col.length;
    if (n) {
      const body = new THREE.InstancedMesh(BODY, bodyM, n), bez = new THREE.InstancedMesh(BEZ, bezM, n), glass = new THREE.InstancedMesh(GLASS, glassM, n);
      for (let k = 0; k < n; k++) {
        M.fromArray(c.m, k * 16); body.setMatrixAt(k, M); bez.setMatrixAt(k, M); glass.setMatrixAt(k, M);
        col.setHex(c.col[k]); body.setColorAt(k, col);
      }
      glass.geometry = GLASS.clone(); glass.geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(c.info), 4));
      for (const m of [body, bez, glass]) { m.computeBoundingSphere(); G.add(m); }
      tvMeshes.push(body, bez, glass);
    }
    if (c.fac.idx) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.fac.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.fac.uv, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(c.fac.f, 3));
      g.setIndex(c.fac.idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, facadeM); G.add(m); tvMeshes.push(m);
    }
    c.m = c.info = c.col = c.fac = null;
  }
  const cab = new THREE.InstancedMesh(CAB, cabM, CABS.length);
  CABS.forEach((c, k) => { _o.position.set(c.x, c.y, c.z); _o.rotation.set(0, c.yaw, 0); _o.scale.set(c.w, c.h, c.d); _o.updateMatrix(); cab.setMatrixAt(k, _o.matrix); col.setHex(c.col); cab.setColorAt(k, col); });
  cab.computeBoundingSphere(); scene.add(cab); tvMeshes.push(cab);
  // the inside of every wall, black to the ceiling (between the two faces of screens, and at the ends)
  const core = new THREE.InstancedMesh(CAB, new THREE.MeshBasicMaterial({ color: 0x000000 }), segs.length);
  segs.forEach((sg, k) => {
    const alongZ = sg.z1 - sg.z0 > sg.x1 - sg.x0, tw = sg.faces[0] && sg.faces[0].tower;
    const sx = (sg.x1 - sg.x0) - (tw ? 0.5 : alongZ ? 0.52 : 0.68), sz = (sg.z1 - sg.z0) - (tw ? 0.5 : alongZ ? 0.68 : 0.52);
    _o.position.set((sg.x0 + sg.x1) / 2, CEIL / 2, (sg.z0 + sg.z1) / 2); _o.rotation.set(0, 0, 0); _o.scale.set(sx, CEIL, sz); _o.updateMatrix(); core.setMatrixAt(k, _o.matrix);
  });
  core.computeBoundingSphere(); scene.add(core);
}

/* ---------------------------------------------------------------- */
/* floor, dark above, light                                          */
/* ---------------------------------------------------------------- */
function cTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const SPAN = N * CS + WT * 2;
const floorTex = cTex(256, 256, (g, w) => {
  g.fillStyle = '#2a3236'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 38 + ((i * 3 + j * 5) % 4) * 4; g.fillStyle = `rgb(${v - 6},${v + 2},${v + 5})`; g.fillRect(i * 128 + 3, j * 128 + 3, 122, 122); }
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * w, 2 + Math.random() * 6, 1 + Math.random() * 3); }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(SPAN / 1.2, SPAN / 1.2);
// the light the screens throw on the floor, along every face (drawn sharp, then blurred once)
const glowTex = cTex(2048, 2048, (g, w) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = w; const h = cv.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, w, w); const k = w / SPAN;
  h.fillStyle = 'rgba(120,220,235,0.55)';
  for (const s of segs) for (const f of s.faces) {
    const x = (f.px + SPAN / 2) * k, z = (f.pz + SPAN / 2) * k, L = f.len * k, D = 0.9 * k;
    if (f.along === 'z') h.fillRect(f.nx > 0 ? x : x - D, z - L / 2, D, L); else h.fillRect(x - L / 2, f.nz > 0 ? z : z - D, L, D);
  }
  g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.filter = 'blur(' + Math.round(0.95 * k) + 'px)'; g.drawImage(cv, 0, 0); g.filter = 'none';
});
glowTex.colorSpace = THREE.SRGBColorSpace;
const floorM = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.22, metalness: 0.35, emissive: 0x3a8a9a, emissiveMap: glowTex, emissiveIntensity: 1.3 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), floorM); floor.rotation.x = -Math.PI / 2; scene.add(floor);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), new THREE.MeshBasicMaterial({ color: 0x000000 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; scene.add(ceil);
scene.add(new THREE.HemisphereLight(0x2e5c6a, 0x05090b, 0.22));
// the screens nearest you light the sets round them (a handful of lights that follow you from face to face; faces looked up by cell)
const faceGrid = new Map();
for (const s of segs) for (const f of s.faces) { const sp = { x: f.px + f.nx * 0.7, z: f.pz + f.nz * 0.7 }, c = cellOf(sp.x, sp.z), k = c[0] * 100 + c[1]; if (!faceGrid.has(k)) faceGrid.set(k, []); faceGrid.get(k).push(sp); }
const LIGHTS = []; for (let k = 0; k < 8; k++) { const l = new THREE.PointLight(0x8ee6ff, 3, 5.5, 1.6); l.position.set(0, 1.7, 0); scene.add(l); LIGHTS.push(l); }
// the ways out: big sets hung on two cables from the ceiling, a rim of their own colour, light running in to the glass, a halo, a light
const haloTex = cTex(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 8, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.35, 'rgba(255,255,255,0.25)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const PCOL = { hub: 0x9fe8a0, hospital: 0xe8f4ff, moon: 0x9ab8ff, pool: 0x7ff0d8 };
const portalBodyM = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.35, metalness: 0.3 });
const cableM = new THREE.MeshStandardMaterial({ color: 0x1a1e21, roughness: 0.6, metalness: 0.4 });
const pGlassV = /* glsl */`varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const pGlassF = /* glsl */`
  uniform sampler2D uAtlas; uniform float uTime, uFogN, uFogF, uAll, uTile, uBr; uniform vec3 uFogC, uCol;
  varying vec2 vUv; varying float vD;
  void main() {
    vec2 q = vUv - 0.5; float r = length(q);
    vec2 uv = q * (1.0 + dot(q, q) * 0.06) + 0.5;
    uv += (q / max(r, 1e-3)) * sin(r * 38.0 - uTime * 5.0) * 0.005;
    vec2 tu = 0.012 + clamp(uv, 0.0, 1.0) * 0.976; float c = mod(uTile, 8.0), rr = floor(uTile / 8.0);
    vec3 col = texture2D(uAtlas, vec2((c + tu.x) / 8.0, (8.0 - rr + tu.y) / 9.0)).rgb * 0.62 * uBr;
    col += uCol * pow(0.5 + 0.5 * sin(r * 16.0 - uTime * 3.0), 12.0) * (1.0 - smoothstep(0.15, 0.5, r)) * 0.22;
    float edge = smoothstep(0.3, 0.47, max(abs(q.x), abs(q.y)));
    col = mix(col, uCol * 0.9, edge * (0.32 + 0.14 * sin(uTime * 3.0)));
    col *= 0.88 + 0.12 * sin(vUv.y * 380.0);
    vec2 rq = max(abs(vUv - 0.5) - vec2(0.44, 0.42), 0.0); col *= 1.0 - smoothstep(0.045, 0.06, length(rq));
    col = mix(col, vec3(1.0), uAll * 0.3);
    col = mix(col, uFogC, smoothstep(uFogN + 10.0, uFogF + 8.0, vD) * 0.8);
    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const sparkV = /* glsl */`
  attribute vec3 aS; uniform float uTime; varying float vA;
  void main() {
    float ph = fract(uTime * 0.32 + aS.y), a = aS.x * 6.2832, R0 = 0.9 + aS.z * 0.9;
    vec3 p = mix(vec3(cos(a) * R0, sin(a) * R0 * 0.8, 0.7 + aS.z * 1.4), vec3(0.0, 0.0, 0.55), ph * ph);
    vA = sin(ph * 3.1416);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(260.0 * (1.0 - ph * 0.6) * 0.06 / max(-mv.z, 0.1) * 10.0, 1.0, 24.0);
  }`;
const sparkF = /* glsl */`uniform vec3 uCol; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uCol * vA * smoothstep(0.5, 0.0, d) * 0.8, 1.0); }`;
const PW = 1.75, PH = 1.32, PD = 1.1;
// under the front edge of each, the taped edge from backstage (js/backstage.js M.tape, the same stripes at the same size): this can be hooked
const tapeTex = cTex(64, 64, (g, w) => { g.fillStyle = '#5e5e5e'; g.fillRect(0, 0, w, w); g.fillStyle = '#efeadb'; for (let k = -2; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 16, 0); g.lineTo(k * 32 + 16 + 64, w); g.lineTo(k * 32 + 64, w); g.closePath(); g.fill(); } });
tapeTex.wrapS = tapeTex.wrapT = THREE.RepeatWrapping; tapeTex.repeat.set(2, 2);
const tapeM = new THREE.MeshStandardMaterial({ map: tapeTex, roughness: 0.7, emissive: 0x4a4a46, emissiveMap: tapeTex });
const TAPE = new THREE.BoxGeometry(PW + 0.14, 0.17, 0.36);
{ const uv = TAPE.attributes.uv, S = [[0.36, 0.17], [0.36, 0.17], [PW + 0.14, 0.36], [PW + 0.14, 0.36], [PW + 0.14, 0.17], [PW + 0.14, 0.17]]; for (let i = 0; i < 24; i++) { const [a, b] = S[i >> 2]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); } }   // (in metres)
for (const P of PORTALS) {
  const colr = new THREE.Color(PCOL[P.id]);
  const pivot = new THREE.Group(); pivot.position.set(P.at.x, CEIL, P.at.z); pivot.rotation.order = 'YXZ'; pivot.rotation.y = Math.atan2(P.n.x, P.n.z); scene.add(pivot);
  const drop = CEIL - P.at.y;
  const set = new THREE.Group(); set.position.y = -drop; set.rotation.x = 0.26; pivot.add(set);
  const unit = new THREE.Group(); unit.scale.set(PW, PH, PD); set.add(unit);
  unit.add(new THREE.Mesh(BODY, portalBodyM), new THREE.Mesh(BEZ, bezM));
  const gm = new THREE.ShaderMaterial({ uniforms: { uAtlas: U.uAtlas, uTime: U.uTime, uFogC: U.uFogC, uFogN: U.uFogN, uFogF: U.uFogF, uAll: U.uAll, uTile: { value: P.tile }, uBr: { value: P.id === 'hospital' ? 0.6 : 1 }, uCol: { value: colr } }, vertexShader: pGlassV, fragmentShader: pGlassF });
  unit.add(new THREE.Mesh(GLASS, gm));
  // the rim: its own colour, bright enough to glow
  const rimM = new THREE.MeshBasicMaterial({ color: colr.clone().multiplyScalar(1.35) });
  for (const [w, h, x, y] of [[PW + 0.14, 0.07, 0, PH / 2 + 0.035], [PW + 0.14, 0.07, 0, -PH / 2 - 0.035], [0.07, PH + 0.14, PW / 2 + 0.035, 0], [0.07, PH + 0.14, -PW / 2 - 0.035, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), rimM); m.position.set(x, y, PD / 2 - 0.02); set.add(m);
  }
  const tp = new THREE.Mesh(TAPE, tapeM); tp.position.set(0, -PH / 2 - 0.155, PD / 2 - 0.165); set.add(tp);
  // the bracket and the two cables up into the dark
  const br = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.5), cableM); br.position.set(0, PH / 2 + 0.08, -0.05); set.add(br);
  for (const sx of [-0.25, 0.25]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, drop - PH / 2, 6), cableM); c.position.set(sx, -(drop - PH / 2 - 0.1) / 2, 0); c.layers.set(2); pivot.add(c);
  }
  // light running in to the glass
  const NS = 70, aS = new Float32Array(NS * 3); for (let k = 0; k < NS * 3; k++) aS[k] = Math.random();
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NS * 3), 3)); sg.setAttribute('aS', new THREE.BufferAttribute(aS, 3));
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uCol: { value: colr } }, vertexShader: sparkV, fragmentShader: sparkF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; sparks.layers.set(2); set.add(sparks);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: colr, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
  sp.position.set(0, 0, PD / 2 + 0.1); sp.scale.set(PW * 2.6, PH * 2.6, 1); sp.layers.set(2); set.add(sp); P.halo = sp;
  const l = new THREE.PointLight(colr, 5, 8, 1.5); l.position.set(0, -0.2, PD / 2 + 1.0); set.add(l); P.light = l;
  P.pivot = pivot; P.set = set; P.w = PW; P.h = PH; P.pos = new V3(); P.n = new V3(); P.sway = Math.random() * 6;
}
// the way to each: a cable on the floor from where you come in, along the right corridors, up into its set; pulses of its colour run along
// it toward the set (user 2026-12-15: every set looked the same and the way out could not be found; show it, do not say it)
const towerCells = new Set(ROOMS.filter((r) => r[2] >= 3 && r[3] >= 3).map((r) => (r[0] + 1) + ',' + (r[1] + 1)));
const cableV = /* glsl */`varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const cableF = /* glsl */`
  uniform float uTime, uLen, uFogN, uFogF, uBr; uniform vec3 uCol, uFogC; varying vec2 vUv; varying float vD;
  void main() {
    float sL = vUv.x * uLen, p = pow(fract(sL / 2.4 - uTime * 0.85), 5.0), rim = 0.5 + 0.5 * sin(vUv.y * 6.2832);
    vec3 col = uCol * uBr * (0.16 + 1.7 * p) * (0.55 + 0.45 * rim);
    col = mix(col, uFogC, smoothstep(uFogN + 6.0, uFogF, vD) * 0.85);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const CABLES = [];
PORTALS.forEach((P, k) => {
  const cells = []; let c = P.cell; while (c) { cells.unshift(c); c = par[c[0] + ',' + c[1]]; }
  const main = P.id === 'hub', off = (k - 1.5) * 0.2, y = main ? 0.11 : 0.026;   // the way back to the hall is the main line: thick and bright; the side ways thin and dim
  const pts = [new V3(cx(START[0]) - 0.95, y, cz(START[1]) + off)];
  for (let m = 0; m < cells.length; m++) {
    const [i, j] = cells[m], nx = cells[m + 1], pv = cells[m - 1];
    const d = nx ? [nx[0] - i, nx[1] - j] : [i - pv[0], j - pv[1]];
    const sh = off + (towerCells.has(i + ',' + j) ? 1.6 : 0);
    pts.push(new V3(cx(i) - d[1] * sh, y, cz(j) + d[0] * sh));
  }
  const [ei, ej] = P.cell;
  pts.push(new V3(cx(ei), y, cz(ej)), new V3(cx(ei), 0.6, cz(ej)), new V3(cx(ei), P.at.y - 0.5, cz(ej)));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15), len = curve.getLength();
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(len * 3), y, 6, false), new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uFogC: U.uFogC, uFogN: U.uFogN, uFogF: U.uFogF, uLen: { value: len }, uBr: { value: main ? 1.4 : 0.4 }, uCol: { value: new THREE.Color(PCOL[P.id]) } }, vertexShader: cableV, fragmentShader: cableF }));
  m.layers.set(2); scene.add(m); CABLES.push(m);
});
{ // where they all come from: a little box by the door you came in through, a lamp for each
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 1.1), portalBodyM); box.position.set(cx(START[0]) - 0.95, 0.15, cz(START[1])); scene.add(box);
  PORTALS.forEach((P, k) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.08), new THREE.MeshBasicMaterial({ color: new THREE.Color(PCOL[P.id]).multiplyScalar(1.6) })); l.position.set(cx(START[0]) - 0.74, 0.22, cz(START[1]) + (k - 1.5) * 0.2); scene.add(l); });
}
const _pz = new V3();
function placePortals() {
  for (const P of PORTALS) {
    P.pivot.rotation.x = Math.sin(time * 0.5 + P.sway) * 0.006; P.pivot.rotation.z = Math.sin(time * 0.37 + P.sway * 2) * 0.008;
    P.pivot.updateMatrixWorld(true);
    P.pos.set(0, 0, PD / 2 + 0.05); P.set.localToWorld(P.pos);
    _pz.set(0, 0, 1).transformDirection(P.set.matrixWorld); P.n.copy(_pz);
    P.halo.material.opacity = 0.32 + 0.14 * Math.sin(time * 2.2 + P.sway);
  }
}

/* ---------------------------------------------------------------- */
/* him: the grey man from the ball pit, at the end of a corridor of sets, and then not                                                */
/* ---------------------------------------------------------------- */
function greyMan(mat) {
  const G = new THREE.Group(), cap = (r, l) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), mat);
  for (const s of [-1, 1]) { const l = cap(0.075, 0.72); l.position.set(s * 0.1, 0.45, 0); G.add(l); const a = cap(0.05, 0.5); a.position.set(s * 0.22, 1.12, 0); G.add(a); }
  const b = cap(0.17, 0.42); b.position.y = 1.2; b.scale.set(1, 1, 0.7); G.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), mat); h.position.y = 1.64; G.add(h);
  return G;
}
const manM = new THREE.MeshStandardMaterial({ color: 0x8b9294, roughness: 0.9, emissive: 0x161c1e });
const MAN = greyMan(manM); MAN.visible = false; scene.add(MAN);
// the one only the live sets see: right behind you (layer 1: the live camera sees it, your eyes do not)
const BEHIND = greyMan(manM); BEHIND.traverse((o) => o.layers.set(1)); BEHIND.visible = false; scene.add(BEHIND);
// you, as the live sets see you (layer 1)
const ME = greyMan(new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.85 })); ME.traverse((o) => o.layers.set(1)); scene.add(ME);
const FIG = { on: false, t: 0, seenT: 0, nextK: 0, at: null, burst: 0, behind: 0, behindDone: false, behindT: 0, yaw0: 0 };
const FIG_AT = [0.18, 0.42, 0.66, 0.86].map((u) => Math.floor(u * (PATH.length - 1)));

/* ---------------------------------------------------------------- */
/* sound: the hum of a room of tubes, their whistle, snow close by, steps                                                             */
/* ---------------------------------------------------------------- */
let AC = null, humG = null, snowG = null, whG = null;
function audio() {
  if (AC) return AC; const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  AC = new C(); const master = AC.createGain(); master.connect(AC.destination); AC.M = master;
  const o1 = AC.createOscillator(), o2 = AC.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60; o2.type = 'sine'; o2.frequency.value = 120.4;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; humG = AC.createGain(); humG.gain.value = 0;
  o1.connect(lp); o2.connect(lp); lp.connect(humG); humG.connect(master); o1.start(); o2.start(); humG.gain.setTargetAtTime(0.05, AC.currentTime, 2);
  const wh = AC.createOscillator(); wh.frequency.value = 15625; whG = AC.createGain(); whG.gain.value = 0.0035; wh.connect(whG); whG.connect(master); wh.start();
  const len = AC.sampleRate * 2, b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const sn = AC.createBufferSource(); sn.buffer = b; sn.loop = true; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.4;
  snowG = AC.createGain(); snowG.gain.value = 0; sn.connect(bp); bp.connect(snowG); snowG.connect(master); sn.start(); AC.noise = b;
  return AC;
}
function burst(k = 1, dur = 0.5) {
  const A = audio(); if (!A) return; const s = A.createBufferSource(); s.buffer = A.noise; const g = A.createGain(); const t = A.currentTime;
  g.gain.setValueAtTime(0.25 * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g); g.connect(A.M); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(f, dur, type = 'sine', peak = 0.05, at = 0, f1 = 0) {
  const A = audio(); if (!A) return; const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(A.M); o.start(t); o.stop(t + dur + 0.02);
}

/* ---------------------------------------------------------------- */
/* you                                                               */
/* ---------------------------------------------------------------- */
const H = 1.7, EYE = 0.12, R = 0.3, GRAV = 19, WALK = 3.6, RUN = 5.6;
const player = { pos: new V3(cx(START[0]) - 0.6, 0, cz(START[1])), vel: new V3(), yaw: -Math.PI / 2, pitch: 0.02, onGround: true };
{ const n1 = PATH[1] || [START[0] + 1, START[1]]; player.yaw = Math.atan2(-(n1[0] - START[0]), -(n1[1] - START[1])); }
if (/[?&]deep\b/.test(Q)) { const P = PORTALS.find((p) => p.id === 'hub'); if (P) { player.pos.set(P.at.x + P.n.x * 3.2, 0, P.at.z + P.n.z * 3.2); player.yaw = Math.atan2(P.n.x, P.n.z); player.pitch = 0.62; } }
const keys = new Set();
const typing = (e) => { const t = e.target; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
addEventListener('keydown', (e) => { if (typing(e)) return; keys.add(e.code); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('click', () => { audio(); if (AC && AC.state === 'suspended') AC.resume(); if (!locked()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* fine */ } } });
addEventListener('mousemove', (e) => { if (!locked()) return; const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1); player.yaw -= (e.movementX || 0) * sk; player.pitch = clamp(player.pitch - (e.movementY || 0) * sk, -1.5, 1.5); });

// the walls go up for ever as far as your body is concerned (no standing on top of a stack)
// (walls looked up by a grid of cells, not all of them each time)
const SEGG = new Map(), GC = CS, GO = N * CS / 2 + CS * 2, gk = (a, b) => a * 1000 + b;
for (const s of segs) for (let a = Math.floor((s.x0 - 0.5 + GO) / GC); a <= Math.floor((s.x1 + 0.5 + GO) / GC); a++) for (let b = Math.floor((s.z0 - 0.5 + GO) / GC); b <= Math.floor((s.z1 + 0.5 + GO) / GC); b++) { const k = gk(a, b); if (!SEGG.has(k)) SEGG.set(k, []); SEGG.get(k).push(s); }
function hitAt(x, z) { const l = SEGG.get(gk(Math.floor((x + GO) / GC), Math.floor((z + GO) / GC))); if (l) for (const s of l) if (x + R > s.x0 && x - R < s.x1 && z + R > s.z0 && z - R < s.z1) return s; return null; }
function moveAxis(ax, d) { const p = player.pos; const nx = ax === 'x' ? p.x + d : p.x, nz = ax === 'z' ? p.z + d : p.z; if (!hitAt(nx, nz)) { p.x = nx; p.z = nz; } else if (ax === 'x') player.vel.x = 0; else player.vel.z = 0; }
function unstick() {   // after the line has pulled you into a wall: out by the shortest way
  const p = player.pos; const s = hitAt(p.x, p.z); if (!s) return;
  const o = [[s.x0 - R - 0.01 - p.x, 0], [s.x1 + R + 0.01 - p.x, 0], [0, s.z0 - R - 0.01 - p.z], [0, s.z1 + R + 0.01 - p.z]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
  for (const [dx, dz] of o) if (!hitAt(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return; }
}
const GR_SCENE = { THREE, scene, camera };
function walkStep(dt) {
  const p = player.pos;
  if (window.SCF_FLY && SCF_FLY(p, player.yaw, player.pitch, dt, player.vel, WALK)) { player.onGround = false; return; }   // Admin: noclip
  if (window.SCF_PULL && SCF_PULL(GR_SCENE, p, dt, player.vel, H)) { player.onGround = false; return; }                // the grapple's line has you
  unstick();
  const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-dt * (player.onGround ? 12 : 2));
  player.vel.x += (wx * sp - player.vel.x) * k; player.vel.z += (wz * sp - player.vel.z) * k;
  player.vel.y -= GRAV * dt;
  const n = Math.ceil(Math.max(Math.abs(player.vel.x), Math.abs(player.vel.z)) * dt / 0.15) || 1;
  for (let i = 0; i < n; i++) { moveAxis('x', player.vel.x * dt / n); moveAxis('z', player.vel.z * dt / n); }
  p.y += player.vel.y * dt; if (p.y <= 0) { if (!player.onGround && player.vel.y < -5) tone(90, 0.2, 'sine', 0.12, 0, 50); p.y = 0; player.vel.y = 0; player.onGround = true; } else player.onGround = false;
}

/* ---------------------------------------------------------------- */
/* the ways out                                                      */
/* ---------------------------------------------------------------- */
let leaving = null;
const white = document.createElement('div'); white.style.cssText = 'position:fixed;inset:0;z-index:40;pointer-events:none;opacity:1;transition:none;background:' + (sessionStorage.getItem('scfFrom') === 'backstage' ? '#fff' : '#000');
try { sessionStorage.removeItem('scfFrom'); } catch (e) { /* fine */ }
document.body.appendChild(white);
function checkPortals() {
  if (leaving) return;
  const busy = window.SCF_GRAPPLE && SCF_GRAPPLE.busy();
  const noHook = !(window.Equip && Equip.has('grapple'));   // (come in without the launcher, from Admin: standing under one is enough)
  const e = camera.position;
  for (const P of PORTALS) {
    const d = e.distanceTo(P.pos);
    if ((busy && d < 2.3) || (noHook && d < 3.4)) { enter(P); return; }
  }
}
function enter(P) {
  leaving = { P, t: 0 };
  if (window.SCF_GRAPPLE) SCF_GRAPPLE.drop();
  burst(1.2, 1.2); tone(220, 1.2, 'sine', 0.08, 0, 880);
  white.style.background = P.id === 'hub' ? '#fff' : '#dff';
  if (window.SCF_OBJ && SCF_OBJ.done) SCF_OBJ.done();
  if (P.id === 'hub' && SAVE) SAVE.set('scene', 'hub');
}
function stepLeave(dt) {
  if (!leaving) return;
  leaving.t += dt; const P = leaving.P, t = leaving.t;
  // into the glass: the screen fills your view
  const p = player.pos, goal = P.pos.clone().addScaledVector(P.n, 0.25);
  p.x += (goal.x - p.x) * Math.min(1, dt * 3); p.z += (goal.z - p.z) * Math.min(1, dt * 3); p.y += (goal.y - (H - EYE) - p.y) * Math.min(1, dt * 3);
  const yaw = Math.atan2(P.n.x, P.n.z); let dy = yaw - player.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); player.yaw += dy * Math.min(1, dt * 4); player.pitch *= 1 - Math.min(1, dt * 4);
  U.uAll.value = sstep(0.5, 1.2, t) * 0.6;
  white.style.opacity = String(sstep(0.6, 1.6, t));
  if (t > 1.7 && !leaving.went) { leaving.went = true; if (P.id === 'moon') { try { sessionStorage.setItem('scfResume', JSON.stringify({ k: 'moon', to: 'moonstation.html', t: Date.now() })); } catch (e) {} }   // (user 2026-12-18) back where you left the station, in the car if you were driving (js/resume.js)
  if (window.scfGo) window.scfGo(P.url, { bg: P.id === 'hub' ? '#fff' : '#000' }); else location.href = P.url; }
}

/* ---------------------------------------------------------------- */
/* the man                                                           */
/* ---------------------------------------------------------------- */
function stepFigure(dt) {
  const c = cellOf(player.pos.x, player.pos.z), k = onPath.get(c[0] + ',' + c[1]);
  const force = /[?&]fig\b/.test(Q) && FIG.nextK === 0 && time > 2;
  if (!FIG.on && FIG.nextK < FIG_AT.length && (force || (k !== undefined && k >= FIG_AT[FIG.nextK]))) {
    // the longest straight run of open cells from here, the way you are looking first
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); let best = null, bs = -1e9;
    for (const [a, b] of DIRS) {
      let n = 0, i = c[0], j = c[1]; while (open(i, j, i + a, j + b)) { i += a; j += b; n++; }
      const sc = n + (a * fx + b * fz) * 3; if (n >= 2 && sc > bs) { bs = sc; best = [i, j, a, b]; }
    }
    if (best) {
      FIG.nextK++; FIG.on = true; FIG.t = 0; FIG.seenT = 0;
      MAN.position.set(cx(best[0]), 0, cz(best[1])); MAN.rotation.y = Math.atan2(best[2], best[3]); MAN.visible = true;
      if (humG && AC) humG.gain.setTargetAtTime(0.0, AC.currentTime, 0.4);
    }
  }
  if (FIG.on) {
    FIG.t += dt; const d = MAN.position.distanceTo(player.pos);
    _v.copy(MAN.position).setY(1.4).sub(camera.position).normalize(); camera.getWorldDirection(_d);
    if (_v.dot(_d) > 0.9) FIG.seenT += dt;
    if (d < 6.5 || FIG.seenT > 2.6 || FIG.t > 10) {
      FIG.on = false; MAN.visible = false; U.uGlitch.value.set(MAN.position.x, 1.5, MAN.position.z, 1); FIG.burst = 0.6; burst(0.9, 0.6);
      if (humG && AC) humG.gain.setTargetAtTime(0.05, AC.currentTime, 1.2);
    }
  }
  if (FIG.burst > 0) { FIG.burst -= dt; U.uGlitch.value.w = Math.max(0, FIG.burst / 0.6); }
}
// the live sets: the man is behind you on them once, if you stand and watch one long enough; turn round and there is no one
function stepBehind(dt, liveNear) {
  if (FIG.behindDone) return;
  if (!FIG.behind) {
    if (liveNear && liveNear.look) { FIG.behindT += dt; if (FIG.behindT > 1.4) { FIG.behind = 1; FIG.yaw0 = player.yaw; tone(48, 2.5, 'sine', 0.12); } }
    else FIG.behindT = Math.max(0, FIG.behindT - dt);
  } else {
    FIG.behind += dt; let dy = player.yaw - FIG.yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    if (Math.abs(dy) > 1.3 || FIG.behind > 7) { FIG.behindDone = true; FIG.behind = 0; burst(0.6, 0.4); U.uGlitch.value.set(player.pos.x, 1.5, player.pos.z, 1); FIG.burst = 0.6; }
  }
}

/* ---------------------------------------------------------------- */
/* the G book page                                                   */
/* ---------------------------------------------------------------- */
// photos only (user 2026-12-10)
if (window.SCF_G && window.SCF_G.setPages) window.SCF_G.setPages(() => [
  { book: 'tvmaze/grass' },
  { book: 'tvmaze/hall' },
]);

/* ---------------------------------------------------------------- */
/* the frame                                                         */
/* ---------------------------------------------------------------- */
// how far is drawn: chunks past the radius are hidden, the fog closes in at the same distance; the radius follows the frame time
const CULL = { r: 40, ema: 16, n: 0, fixed: +((Q.match(/[?&]cull=(\d+)/) || [])[1] || 0) };
if (CULL.fixed) CULL.r = CULL.fixed;
function cull(dt) {
  CULL.ema += (dt * 1000 - CULL.ema) * 0.05;
  if (++CULL.n % 8) return;
  if (!CULL.fixed && arrive > 3) { if (CULL.ema > 21) CULL.r = Math.max(24, CULL.r - 1.5); else if (CULL.ema < 14) CULL.r = Math.min(48, CULL.r + 0.5); }
  const e = camera.position, lim = CULL.r + CH * 0.72;
  for (const G of CHLIST) { const d = Math.hypot(G.userData.x - e.x, G.userData.z - e.z); G.visible = d < lim; }
  scene.fog.far = CULL.r; U.uFogF.value = CULL.r;
}
const feedCam = new THREE.PerspectiveCamera(62, 4 / 3, 0.05, 40); feedCam.userData.fovUser = false; feedCam.updateProjectionMatrix(); feedCam.rotation.order = 'YXZ'; feedCam.layers.enable(1); feedCam.layers.enable(2);
const _d = new V3(), _v = new V3();
let last = performance.now(), time = 0, arrive = 0, frameN = 0, objT = 0;
const bob = { t: 0 };
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(); const last0 = last; const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; frameN++;
  const busy = window.SCF_LOADING && window.SCF_LOADING.active;
  const rdt = Math.max(dt, Math.min(0.25, (now - last0) / 1000));   // (real time, for the fades: they must not slow down with the frame rate)
  if (!busy) arrive += rdt;
  if (!busy && !leaving) { walkStep(dt); checkPortals(); stepFigure(dt); }
  stepLeave(rdt);
  if (!leaving) white.style.opacity = String(1 - sstep(0.0, 2.2, arrive));
  if (!busy && !leaving) { objT += dt; if (objT > 50 && objT - dt <= 50 && window.SCF_OBJ) SCF_OBJ('Find a way out'); }
  // the camera, at your eyes
  const p = player.pos, moving = player.onGround && Math.hypot(player.vel.x, player.vel.z) > 0.5;
  if (moving) bob.t += dt * Math.hypot(player.vel.x, player.vel.z) * 1.9;
  const by = moving ? Math.sin(bob.t) * 0.03 : 0;
  camera.position.set(p.x, p.y + H - EYE + by, p.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  camera.updateMatrixWorld();
  U.uTime.value = time; U.uCam.value.copy(camera.position);
  // the lights, on the faces nearest you
  const pc = cellOf(p.x, p.z), near = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const l = faceGrid.get((pc[0] + a) * 100 + pc[1] + b); if (l) for (const f of l) near.push([f, (f.x - p.x) ** 2 + (f.z - p.z) ** 2]); }
  near.sort((a, b) => a[1] - b[1]);
  LIGHTS.forEach((l, k) => { if (!near[k]) return; const f = near[k][0]; l.position.set(f.x, 1.2 + (k % 3) * 1.3, f.z); l.intensity = 1.9 + Math.sin(time * 13 + k * 2.1) * 0.25 + (Math.sin(time * 0.7 + k) > 0.97 ? -1.5 : 0); });
  placePortals();
  cull(dt);
  // snow in your ears when sets of snow are near
  if (snowG && AC) snowG.gain.setTargetAtTime(0.012 + (U.uGlitch.value.w + U.uAll.value) * 0.2, AC.currentTime, 0.1);
  // you, from behind, on the live sets (only drawn when one is near)
  let liveNear = null;
  camera.getWorldDirection(_d);
  for (const lp of liveTVs) { const d2 = lp.distanceToSquared(camera.position); if (d2 < 169) { const d = Math.sqrt(d2); _v.copy(lp).sub(camera.position).normalize(); const look = d < 5 && _v.dot(_d) > 0.85; if (!liveNear || look) liveNear = { d, look }; } }
  if (!busy && !leaving) stepBehind(dt, liveNear);
  ME.position.set(p.x, p.y, p.z); ME.rotation.y = player.yaw + Math.PI;
  const bk = FIG.behind > 0;
  BEHIND.visible = bk; if (bk) { BEHIND.position.set(p.x + Math.sin(player.yaw) * 1.3, p.y, p.z + Math.cos(player.yaw) * 1.3); BEHIND.rotation.y = player.yaw + Math.PI; }
  if (liveNear && frameN % 2 === 0) {
    let back = 3.2; while (back > 0.8 && hitAt(p.x + Math.sin(player.yaw) * back, p.z + Math.cos(player.yaw) * back)) back -= 0.3;
    feedCam.position.set(p.x + Math.sin(player.yaw) * back, p.y + 2.5, p.z + Math.cos(player.yaw) * back);
    feedCam.rotation.set(-0.32, player.yaw, 0); feedCam.updateMatrixWorld();
    U.uFeed.value = blackTex; renderer.setRenderTarget(feedRT); renderer.render(scene, feedCam); renderer.setRenderTarget(null); U.uFeed.value = feedRT.texture;
  }
  composer.render();
}
if (window.SCF_LOADING && window.SCF_LOADING.hold) { window.SCF_LOADING.hold(() => atlasReady); window.SCF_LOADING.hold(warmShaders(renderer, scene, camera)); }   // (also what only turns up later: him, the hanging sets)
requestAnimationFrame(frame);
window.__tv = { go: (i, j, yaw = 0, pitch = 0) => { player.pos.set(cx(i), 0, cz(j)); player.yaw = yaw; player.pitch = pitch; }, eyeSpots, liveSpots, ROOMS, player, PORTALS, PATH, TVS: { length: tvCount }, segs, scene, camera, FIG, U, enter: (id) => { const P = PORTALS.find((q) => q.id === id); if (P) enter(P); }, cull: () => ({ radius: CULL.r, ema: CULL.ema, shown: CHLIST.filter((g) => g.visible).length, of: CHLIST.length }), count: () => ({ tvs: tvCount, meshes: tvMeshes.length, info: renderer.info.render }) };
