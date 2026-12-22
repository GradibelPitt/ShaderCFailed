// BACKSTAGE: what is behind the cinema's big screen once it has torn open (js/booth.js: win the projection booth, the screen goes dark
// and splits down the middle; walk into the light). A theatre's fly tower, very tall, and all of it grey boxes: the simulation's bare
// model with nothing painted on. Battens hang in it with grey pieces of places you have been, like scenery waiting to be flown in
// (a length of slide, a chess pawn, a row of shelves, a slice of moon). Crates on the deck carry the names of the assets they hold.
// Some faces have lost their texture altogether (magenta and black).
// On the stagehand's workbench lies the grapple launcher: this is where it is found now (js/grapple.js, carried with js/equip.js).
// The way out is up: hook the taped edges of the galleries and battens (left click), the line reels you in and you pull yourself
// up over the edge. Fall, and you are back where you last stood: nothing here can hurt you. Now and then the man from the ball pit
// walks along the level above you, his back to you, and is gone.
// At the top, in the loading gallery, a small door with a lamp over it (made to your size, like the one at the Moon's station).
// Open it (E): the cinema's breach is open (SCF_BREACH 'cinema', save key breachCinema) and you step through into the maze of old
// televisions (tvmaze.html, js/tvmaze.js, since 2026-12-13); its way back to the level-select hall's grass is a set deep inside it.
// ?nomaze keeps the old way: straight out onto the hall's grass behind the white screen (hub.html#backstage, placed by js/main.js).
// Always first person. Debug: backstage.html?top (start at the top), ?mid, window.__bs.
import * as THREE from 'three';
import './lightcull.js';   // (each pixel skips the lamps that do not reach it)

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SAVE = window.SCF_SAVE;

/* ---------------------------------------------------------------- */
/* renderer, scene, camera                                           */
/* ---------------------------------------------------------------- */
const canvas = document.getElementById('sc');
canvas.style.display = 'block';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101113);
scene.fog = new THREE.Fog(0x101113, 26, 80);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 200); camera.rotation.order = 'YXZ';
addEventListener('resize', () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------------------------------------------------------------- */
/* grey boxes                                                        */
/* ---------------------------------------------------------------- */
function cTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// the modelling grid: 1 m squares, a finer line every 25 cm
const gridTex = cTex(256, 256, (g, w) => {
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = 2; for (let i = 64; i < w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 4; g.strokeRect(0, 0, w, w);
});
gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
const missTex = cTex(64, 64, (g) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#000' : '#ff00dc'; g.fillRect(x * 32, y * 32, 32, 32); } });
missTex.wrapS = missTex.wrapT = THREE.RepeatWrapping; missTex.magFilter = THREE.NearestFilter;
// the tape on the edges you can hook: pale and dark grey stripes, slanted, readable from far below (still no colour: it is all grey here)
const tapeTex = cTex(64, 64, (g, w) => { g.fillStyle = '#5e5e5e'; g.fillRect(0, 0, w, w); g.fillStyle = '#efeadb'; for (let k = -2; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 16, 0); g.lineTo(k * 32 + 16 + 64, w); g.lineTo(k * 32 + 64, w); g.closePath(); g.fill(); } });
tapeTex.wrapS = tapeTex.wrapT = THREE.RepeatWrapping; tapeTex.repeat.set(2, 2);
const M = {
  grey: new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.92 }),
  dark: new THREE.MeshStandardMaterial({ map: gridTex, color: 0x6a6a6a, roughness: 0.9 }),
  miss: new THREE.MeshBasicMaterial({ map: missTex }),
  tape: new THREE.MeshStandardMaterial({ map: tapeTex, roughness: 0.7, emissive: 0x4a4a46, emissiveMap: tapeTex }),
  steel: new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.55, metalness: 0.6 }),
  rope: new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 1, transparent: true, depthWrite: false }),
  wire: new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.55, metalness: 0.6, transparent: true, depthWrite: false }),   // (see-through to the hook: js/grapple.js passes over these)
};
// a box whose texture coordinates are in metres, so the grid is the same size on every face
function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // +x -x +y -y +z -z
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * S[f][0], uv.getY(k) * S[f][1]); }
  return g;
}
const solids = [];   // { x0, x1, y0, y1, z0, z1 }
function box(x0, x1, y0, y1, z0, z1, mat = M.grey, coll = true) {
  const m = new THREE.Mesh(boxGeo(x1 - x0, y1 - y0, z1 - z0), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); scene.add(m);
  if (coll) solids.push({ x0, x1, y0, y1, z0, z1 });
  return m;
}
// a platform you can hook: grey on top and below, its edges taped (the tape is what you aim at)
const plats = [];
function plat(x0, x1, z0, z1, top, th = 0.4, name = '') {
  const mats = [M.tape, M.tape, M.grey, M.dark, M.tape, M.tape];
  const m = box(x0, x1, top - th, top, z0, z1, mats);
  const P = { x0, x1, z0, z1, top, name, i: plats.length, m }; plats.push(P); return P;
}
function cable(x, z, y0, y1) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, y1 - y0, 4), M.wire); c.position.set(x, (y0 + y1) / 2, z); scene.add(c); }

/* ---------------------------------------------------------------- */
/* the tower                                                         */
/* ---------------------------------------------------------------- */
const T = { x0: -10, x1: 10, z0: -8, z1: 8, h: 46 };
box(T.x0 - 1, T.x1 + 1, -1, 0, T.z0 - 1, T.z1 + 1, M.dark);                    // the deck
box(T.x0 - 0.6, T.x0, 0, T.h, T.z0 - 0.6, T.z1 + 0.6);                          // walls
box(T.x1, T.x1 + 0.6, 0, 36.5, T.z0 - 0.6, T.z1 + 0.6);
box(T.x1, T.x1 + 0.6, 36.5, T.h, T.z0 - 0.6, -0.55); box(T.x1, T.x1 + 0.6, 36.5, T.h, 0.55, T.z1 + 0.6); box(T.x1, T.x1 + 0.6, 38.7, T.h, -0.55, 0.55);   // (the little door's gap)
box(T.x0, T.x1, 0, T.h, T.z0 - 0.6, T.z0);
box(T.x0, T.x1, 0, T.h, T.z1, T.z1 + 0.6);
box(T.x0 - 0.6, T.x1 + 0.6, T.h, T.h + 0.6, T.z0 - 0.6, T.z1 + 0.6, M.dark);    // the roof
// the gridiron near the top: slats, out of reach
for (let x = T.x0 + 0.5; x < T.x1; x += 0.9) box(x - 0.12, x + 0.12, 42.6, 42.9, T.z0, T.z1, M.dark, false);
// the back of the big screen, filling the front of the tower: a pale stretched canvas on a frame, the tear down its middle
const SCREEN = { x0: -8, x1: 8, y1: 14, z: 7.2 };
{
  const cm = new THREE.MeshStandardMaterial({ color: 0x8e8e8a, roughness: 1, side: THREE.DoubleSide });
  const half = (SCREEN.x1 - SCREEN.x0) / 2;
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(half - 0.06, SCREEN.y1), cm); m.position.set(s * (half + 0.06) / 2, SCREEN.y1 / 2 + 0.9, SCREEN.z); m.rotation.y = Math.PI; scene.add(m); }
  box(SCREEN.x0 - 0.15, SCREEN.x1 + 0.15, 0, 0.9, SCREEN.z, T.z1, M.dark);   // the stage's back edge under it
  for (const x of [SCREEN.x0, -4, 0.0001, 4, SCREEN.x1]) if (Math.abs(x) > 0.01) box(x - 0.08, x + 0.08, 0.9, SCREEN.y1 + 0.9, SCREEN.z + 0.02, SCREEN.z + 0.2, M.steel, false);
  box(SCREEN.x0, SCREEN.x1, SCREEN.y1 + 0.9, SCREEN.y1 + 1.06, SCREEN.z + 0.02, SCREEN.z + 0.2, M.steel, false);
  solids.push({ x0: SCREEN.x0, x1: SCREEN.x1, y0: 0, y1: SCREEN.y1 + 1, z0: SCREEN.z - 0.05, z1: T.z1 });   // you came through it; it does not let you back
}
const slitM = new THREE.ShaderMaterial({
  uniforms: { uW: { value: 1 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uW, uT; varying vec2 vU;
    float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
    void main(){ float y = vU.y, x = (vU.x - 0.5) * 2.0;
      float j = (h1(floor(y * 90.0)) - 0.5) * 0.05 + (h1(floor(y * 23.0) + 7.0) - 0.5) * 0.08;
      float w = 0.01 + uW * 0.22 * (1.15 - 0.6 * y), d = abs(x - j * (0.4 + uW));
      float v = smoothstep(w, w * 0.35, d) * 1.7 + exp(-d / (w * 2.5 + 0.04)) * 0.55;
      gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * v * (0.93 + 0.07 * sin(uT * 37.0 + y * 20.0)), 1.0); }`,
});
const slit = new THREE.Mesh(new THREE.PlaneGeometry(4, SCREEN.y1), slitM); slit.position.set(0, SCREEN.y1 / 2 + 0.9, SCREEN.z - 0.02); scene.add(slit);

/* ---------------------------------------------------------------- */
/* the deck: crates, the workbench, flats, the pin rail             */
/* ---------------------------------------------------------------- */
function labelMat(text, sub) {
  const t = cTex(512, 256, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#2a2a2a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 44px "Courier New", monospace'; g.fillText(text, w / 2, h / 2 - 16);
    g.font = '22px "Courier New", monospace'; g.fillStyle = '#3a3a3a'; g.fillText(sub, w / 2, h / 2 + 34);
  });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
}
function crate(x, y, z, w, h, d, text, sub, missFace) {
  const lab = labelMat(text, sub), mats = [lab, M.grey, M.grey, M.dark, lab, M.grey];
  if (missFace !== undefined) mats[missFace] = M.miss;
  const m = new THREE.Mesh(boxGeo(w, h, d), mats); m.position.set(x, y + h / 2, z); scene.add(m);
  solids.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
}
crate(5.2, 0, -3.2, 2.4, 1.6, 1.6, 'POOL_HALL_LOD2', 'mesh 0417 / 3 of 3');
crate(7.6, 0, -5.4, 1.6, 1.6, 1.6, 'SKY_PLACEHOLDER', 'tex missing', 5);
crate(5.0, 1.6, -3.3, 1.5, 1.0, 1.1, 'PATIENT_S0417_ROOM', 'do not load');
crate(-3.8, 0, -6.4, 2.0, 1.2, 1.2, 'CINEMA_HALL_A', 'seats x 306');
crate(2.0, 0, 3.6, 1.2, 0.9, 1.2, 'MOON_STATION', 'lod 4');
// a flat that never got its paint: leaning on the back wall
{ const m = new THREE.Mesh(boxGeo(7, 6, 0.15), [M.grey, M.grey, M.grey, M.grey, M.miss, M.grey]); m.position.set(-1, 3, T.z0 + 0.6); m.rotation.x = 0.09; scene.add(m); solids.push({ x0: -4.5, x1: 2.5, y0: 0, y1: 6, z0: T.z0, z1: T.z0 + 1.0 }); }
// the pin rail on the right wall and the rope lines up from it into the dark
box(T.x1 - 0.5, T.x1, 1.0, 1.25, -6, 6, M.steel);
for (let z = -5.6; z <= 5.6; z += 0.8) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 34, 5), M.rope); r.position.set(T.x1 - 0.32, 18.2, z); scene.add(r); }
// the stagehand's workbench against the left wall, a lamp on a cord over it; on it, the grapple launcher
const BENCH = { x0: -9.9, x1: -8.3, z0: 0.6, z1: 4.2, top: 0.95 };
box(BENCH.x0, BENCH.x1, BENCH.top - 0.08, BENCH.top, BENCH.z0, BENCH.z1, M.dark);
for (const [x, z] of [[BENCH.x0 + 0.1, BENCH.z0 + 0.1], [BENCH.x1 - 0.1, BENCH.z0 + 0.1], [BENCH.x0 + 0.1, BENCH.z1 - 0.1], [BENCH.x1 - 0.1, BENCH.z1 - 0.1]]) box(x - 0.04, x + 0.04, 0, BENCH.top - 0.08, z - 0.04, z + 0.04, M.steel, false);
solids.push({ x0: BENCH.x0, x1: BENCH.x1, y0: 0, y1: BENCH.top, z0: BENCH.z0, z1: BENCH.z1 });
box(-9.6, -9.0, BENCH.top, BENCH.top + 0.3, 3.3, 3.9, M.grey, false);   // a toolbox
// the launcher: a real thing among the grey (not grey itself)
const GR_AT = new V3(-9.05, BENCH.top + 0.06, 2.2);
const grapple = new THREE.Group(); grapple.position.copy(GR_AT); grapple.rotation.y = 0.5; scene.add(grapple);
{
  const body = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.45, metalness: 0.7 }), grip = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 }),
    brass = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.35, metalness: 0.9 }), red = new THREE.MeshStandardMaterial({ color: 0x9a2a1e, roughness: 0.5 });
  const oldG = new THREE.Group(); oldG.name = 'grapple-old'; grapple.add(oldG);   // (the first launcher; shown only if js/pixcursor.js is missing)
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); oldG.add(m); return m; };
  add(new THREE.BoxGeometry(0.34, 0.09, 0.09), body, 0, 0, 0);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 12), body, 0.27, 0.01, 0, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.06, 0.14, 0.06), grip, -0.08, -0.09, 0, 0, 0, -0.25);
  add(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16), red, 0.02, 0.0, 0.08, Math.PI / 2, 0, 0);   // the reel
  add(new THREE.ConeGeometry(0.04, 0.07, 10), brass, 0.43, 0.01, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; add(new THREE.BoxGeometry(0.07, 0.012, 0.012), brass, 0.44, 0.01 + Math.sin(a) * 0.03, Math.cos(a) * 0.03, a, 0, 0.5); }
}
// the launcher as it is now (user 2026-12-13): the old desktop arrow pointer in 3D pixels (js/pixcursor.js, loaded by js/equip.js),
// lying on the bench, propped a little on the toolbox side. Built as soon as that file is there.
let pixOnBench = false;
function pointerOnBench() {
  if (pixOnBench || !window.SCF_PIXCURSOR) return;
  const s = 0.014, pc = window.SCF_PIXCURSOR.build(THREE, { s }), old = grapple.getObjectByName('grapple-old');
  pc.position.set(6 * s, -0.06 + 1.5 * s + 0.004, 9.5 * s); pc.rotation.set(0, Math.PI, 0.12);
  grapple.add(pc); if (old) old.visible = false; pixOnBench = true;
}
pointerOnBench();
let hasGrapple = !!(window.Equip && (window.Equip.found || window.Equip.has)('grapple'));   // taken off this bench (Admin's launcher leaves it lying here)
if (hasGrapple) grapple.visible = false;   // (coming back: it is with you, not on the bench)

/* ---------------------------------------------------------------- */
/* the climb: galleries on the walls, battens across, each a little higher and the other way      */
/* ---------------------------------------------------------------- */
// (each edge is a hook: aim at the tape; the line puts your eyes at the hook, you pull yourself over)
// Three stretches (2026-12-22): three short hops up to gallery 2; then three edges you do not see from where you land (the shelves are in
// the way: go to an end of the gallery; batten C is right over your head: go to the other end and look back; a cloth hides gallery 3's
// edge: back off along the batten); last, from gallery 3, the taped line on the wall over your head, and from the air the loading gallery.
const P = [];
P.push(plat(T.x0, -7, -6, 6, 6.5, 0.4, 'gallery 1'));          // left fly gallery
P.push(plat(-4.2, 3.8, -1.8, -0.6, 11.0, 0.4, 'batten A'));      // a batten truss across the middle
P.push(plat(7, T.x1, -6, 6, 14.6, 0.4, 'gallery 2'));          // right fly gallery
P.push(plat(-6, 2, 1.2, 2.4, 20.0, 0.4, 'batten B'));
P.push(plat(-2, 6, 1.2, 2.4, 25.6, 0.4, 'batten C'));
P.push(plat(T.x0, -7, -6, 6, 31.5, 0.4, 'gallery 3'));
P.push(plat(5, T.x1, T.z0, T.z1, 36.5, 0.5, 'loading gallery')); // the top: the little door is here
// the galleries' hand rails, against the wall side only (the edge is left open, it is the way on)
for (const p of [P[0], P[2], P[5]]) { const wx = p.x0 < 0 ? T.x0 + 0.2 : T.x1 - 0.2; box(wx - 0.03, wx + 0.03, p.top + 0.95, p.top + 1.0, p.z0, p.z1, M.steel, false); }
// battens hang on cables from the gridiron
for (const p of [P[1], P[3], P[4]]) for (const x of [p.x0 + 0.4, (p.x0 + p.x1) / 2, p.x1 - 0.4]) cable(x, (p.z0 + p.z1) / 2, p.top, 42.6);
// Two bare cloths hang under the top, so no line from the deck gets there (one hook used to skip the whole climb). They overlap like slats:
// what passes the edge of one is stopped by the other. They have one side only, like any unfinished model: from above you look
// (and fall) straight through them. No floor, never solid.
const clothM = new THREE.MeshStandardMaterial({ map: gridTex, color: 0x9a9a96, roughness: 1, emissive: 0x1c1c1e, emissiveMap: gridTex });
function cloth(x0, x1, y, nx) {   // from wall to wall, a little slack and tied lower along both side walls (so that, hung right under it, your eyes never come over it)
  const w = x1 - x0, d = T.z1 - T.z0, g = new THREE.PlaneGeometry(w, d, nx, 24), p = g.attributes.position, uv = g.attributes.uv;
  g.rotateX(Math.PI / 2);   // (its one side looks down)
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w + 0.5) * Math.round(w / 4.2), v = (p.getZ(i) / d + 0.5) * 4; p.setY(i, Math.abs(p.getZ(i)) > d / 2 - 0.01 ? -0.9 : -0.26 * Math.pow(Math.sin(u * Math.PI) * Math.sin(v * Math.PI), 2)); uv.setXY(i, p.getX(i), p.getZ(i)); }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, clothM); m.position.set((x0 + x1) / 2, y, 0); scene.add(m);
  for (const e of [x0, x1]) if (e > T.x0) box(e - 0.05, e + 0.05, y - 0.05, y + 0.05, T.z0 + 0.7, T.z1 - 0.7, M.steel, false);
}
cloth(T.x0, -4.5, 30.0, 8);
cloth(-7, 5.6, 34.6, 18);
// the taped line on the wall over gallery 3: what you hook first on the last climb
{ const g = new THREE.PlaneGeometry(8, 0.4), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 0.4);
  const m = new THREE.Mesh(g, M.tape); m.rotation.y = Math.PI / 2; m.position.set(T.x0 + 0.012, 40.8, 0); scene.add(m); }

// grey pieces of places you have been, flown in on their battens
const greyM2 = M.grey;
{ // a length of the playroom's slide under batten A
  const sh = new THREE.Shape(); sh.moveTo(-0.45, 0); sh.lineTo(0.45, 0); sh.lineTo(0.45, 0.32); sh.lineTo(0.38, 0.32); sh.lineTo(0.38, 0.06); sh.lineTo(-0.38, 0.06); sh.lineTo(-0.38, 0.32); sh.lineTo(-0.45, 0.32); sh.closePath();
  const path = new THREE.CatmullRomCurve3([new V3(-3.2, 9.7, -1.2), new V3(-1.2, 8.9, -1.0), new V3(0.8, 7.7, -1.6), new V3(3.0, 6.9, -1.2)]);
  const g = new THREE.ExtrudeGeometry(sh, { steps: 40, extrudePath: path }); const m = new THREE.Mesh(g, greyM2); scene.add(m);
  cable(-2.8, -1.2, 9.9, 10.6); cable(2.8, -1.2, 7.1, 10.6);
}
{ // a chess pawn under batten B, as big as you
  const pts = [[0, 0], [0.55, 0], [0.55, 0.12], [0.42, 0.2], [0.42, 0.3], [0.25, 0.4], [0.18, 1.0], [0.32, 1.08], [0.32, 1.16], [0.16, 1.2], [0.0, 1.2]].map(([x, y]) => new THREE.Vector2(x, y * 1.4));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), greyM2); m.position.set(-1.0, 15.7, 1.8); scene.add(m);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), greyM2); head.position.set(-1.0, 15.7 + 1.68 + 0.26, 1.8); scene.add(head);
  cable(-1.0, 1.8, 15.7 + 2.2, 19.6);
}
{ // a row of the store's shelves, hung in front of gallery 2: batten B is behind it
  const z0 = -3.0, z1 = 3.0, x = 5.95, y0 = 16.4;
  for (let k = 0; k < 4; k++) box(x - 0.35, x + 0.35, y0 + k * 0.7, y0 + k * 0.7 + 0.05, z0, z1, M.grey, false);
  box(x - 0.37, x - 0.33, y0, y0 + 2.2, z0, z1, M.dark, false);
  for (const z of [z0, z1]) { box(x - 0.35, x + 0.35, y0, y0 + 2.2, z - 0.04, z + 0.04, M.steel, false); cable(x, z, y0 + 2.2, 42.6); }
  for (let i = 0; i < 18; i++) { const bz = z0 + 0.25 + (i % 9) * 0.65, by = y0 + 0.05 + (i < 9 ? 0.7 : 1.4); box(x - 0.1, x + 0.2, by, by + 0.42, bz, bz + 0.32, i === 13 ? M.miss : M.grey, false); }
}
{ // a slice of the moon on its own batten by the front wall, one side not painted
  const g = new THREE.CylinderGeometry(2.6, 2.6, 0.3, 40, 1, false, 0, Math.PI); const m = new THREE.Mesh(g, [M.grey, M.miss, M.grey]); m.rotation.set(Math.PI / 2, 0, -Math.PI / 2); m.position.set(1.5, 26.0, 5.6); scene.add(m);
  box(-2, 5, 29.0, 29.4, 5.2, 6.0, M.dark, true); for (const x of [-1.5, 4.5]) cable(x, 5.6, 29.4, 42.6); cable(-1.0, 5.6, 26.0, 29.0); cable(4.0, 5.6, 26.0, 29.0);
}

/* ---------------------------------------------------------------- */
/* the little door at the top                                        */
/* ---------------------------------------------------------------- */
const DOOR = { x: T.x1, y: 36.5, z: 0, w: 1.1, h: 2.2 };
const doorM = new THREE.MeshStandardMaterial({ color: 0x5a5d62, roughness: 0.55, metalness: 0.4 });
const door = new THREE.Group(); door.position.set(DOOR.x - 0.02, DOOR.y, DOOR.z - DOOR.w / 2); scene.add(door);   // hinged at its -z side
{ const d = new THREE.Mesh(new THREE.BoxGeometry(0.06, DOOR.h - 0.05, DOOR.w - 0.06), doorM); d.position.set(0, (DOOR.h - 0.05) / 2, DOOR.w / 2); door.add(d);
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), M.steel); k.position.set(-0.06, 1.0, DOOR.w - 0.15); door.add(k); }
box(DOOR.x - 0.08, DOOR.x, DOOR.y + DOOR.h, DOOR.y + DOOR.h + 0.12, DOOR.z - DOOR.w / 2 - 0.1, DOOR.z + DOOR.w / 2 + 0.1, M.steel, false);
solids.push({ x0: DOOR.x - 0.08, x1: DOOR.x + 0.6, y0: DOOR.y, y1: DOOR.y + DOOR.h, z0: DOOR.z - 0.6, z1: DOOR.z + 0.6 });
const lampM = new THREE.MeshStandardMaterial({ color: 0x302820, emissive: 0xffc070, emissiveIntensity: 3 });
{ const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), lampM); b.position.set(DOOR.x - 0.16, DOOR.y + DOOR.h + 0.32, DOOR.z); scene.add(b);
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x222222, wireframe: true })); cage.position.copy(b.position); scene.add(cage); }
const doorL = new THREE.PointLight(0xffc070, 18, 14, 2); doorL.position.set(DOOR.x - 0.5, DOOR.y + DOOR.h + 0.3, DOOR.z); scene.add(doorL);
// behind it: daylight (a white plane, seen as the door swings)
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, DOOR.h), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); m.position.set(DOOR.x + 0.3, DOOR.y + DOOR.h / 2, DOOR.z); m.rotation.y = -Math.PI / 2; scene.add(m); }

/* ---------------------------------------------------------------- */
/* light                                                             */
/* ---------------------------------------------------------------- */
scene.add(new THREE.HemisphereLight(0xc8ccd4, 0x3a3a3c, 0.55));
{ const d = new THREE.DirectionalLight(0xdfe6f0, 0.5); d.position.set(-6, 60, 10); scene.add(d); }
const slitL = new THREE.PointLight(0xfff0dc, 14, 30, 1.6); slitL.position.set(0, 2.2, SCREEN.z - 0.5); scene.add(slitL);
const benchL = new THREE.PointLight(0xffd9a0, 14, 9, 2); benchL.position.set(-9.0, 2.6, 2.4); scene.add(benchL);
{ const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), lampM); b.position.set(-9.0, 2.5, 2.4); scene.add(b); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, T.h - 2.5, 3), M.wire); c.position.set(-9.0, 2.5 + (T.h - 2.5) / 2, 2.4); scene.add(c); }
// a work light on each level, so the next edge is always lit from beside it
for (const [x, y, z] of [[-8.5, 9.6, -5.2], [8.5, 12.7, 5.2], [-1, 17.4, 3.6], [-5.2, 25.0, 4.6], [-4.2, 32.4, -3.0], [7.5, 39.8, -5.0]]) {
  const l = new THREE.PointLight(0xffe2b8, 26, 16, 2); l.position.set(x, y, z); scene.add(l);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), lampM); b.position.set(x, y, z); scene.add(b);
}

/* ---------------------------------------------------------------- */
/* him                                                               */
/* ---------------------------------------------------------------- */
const MAN = new THREE.Group(); MAN.visible = false; scene.add(MAN);
const legsM = [];
{
  const shirt = new THREE.MeshStandardMaterial({ color: 0x4d5763, roughness: 0.85 }), trousers = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.85 }),
    skin = new THREE.MeshStandardMaterial({ color: 0xc4a08a, roughness: 0.7 }), hair = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.9 });
  const cap = (r, l, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m);
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 0.1, 0.9, 0); const l = cap(0.075, 0.72, trousers); l.position.y = -0.45; g.add(l); MAN.add(g); legsM.push(g); }
  const b = cap(0.17, 0.42, shirt); b.position.y = 1.2; b.scale.set(1, 1, 0.7); MAN.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), skin); h.position.y = 1.64; MAN.add(h);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 10), hair); hr.position.set(0, 1.66, 0.02); hr.scale.set(1, 0.95, 1); MAN.add(hr);
  for (const s of [-1, 1]) { const a = cap(0.05, 0.5, shirt); a.position.set(s * 0.22, 1.12, 0); MAN.add(a); }
}
// where he walks: along the level above yours, away from you, then he is gone (once per level)
const ROUTES = {
  0: [new V3(-3.8, 11.0, -1.2), new V3(3.4, 11.0, -1.2)],
  1: [new V3(8.5, 14.6, -5.2), new V3(8.5, 14.6, 5.6)],
  2: [new V3(1.6, 20.0, 1.8), new V3(-5.6, 20.0, 1.8)],
  3: [new V3(5.6, 25.6, 1.8), new V3(-1.6, 25.6, 1.8)],
  4: [new V3(-8.5, 31.5, 5.6), new V3(-8.5, 31.5, -5.6)],
  5: [new V3(7.0, 36.5, 7.0), new V3(9.2, 36.5, 0.0)],
};
const walked = new Set(); let walk = null;
function startWalk(level) {
  if (walked.has(level) || !ROUTES[level]) return; walked.add(level);
  const [a, b] = ROUTES[level]; walk = { a, b, t: 0, dur: a.distanceTo(b) / 1.3 };
  MAN.visible = true; MAN.position.copy(a); MAN.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
}
function stepWalk(dt) {
  if (!walk) return; walk.t += dt; const u = walk.t / walk.dur;
  if (u >= 1) { MAN.visible = false; walk = null; return; }
  MAN.position.lerpVectors(walk.a, walk.b, u); const s = Math.sin(walk.t * 6.2) * 0.45; legsM[0].rotation.x = s; legsM[1].rotation.x = -s;
}

/* ---------------------------------------------------------------- */
/* sound                                                             */
/* ---------------------------------------------------------------- */
let AC = null, roomG = null;
function audio() {
  if (AC) return AC; const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  AC = new C(); const len = AC.sampleRate * 4, b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0); let v = 0;
  for (let i = 0; i < len; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.2; }
  const s = AC.createBufferSource(); s.buffer = b; s.loop = true; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
  roomG = AC.createGain(); roomG.gain.value = 0.0; s.connect(lp); lp.connect(roomG); roomG.connect(AC.destination); s.start();
  roomG.gain.setTargetAtTime(0.32, AC.currentTime, 2);
  return AC;
}
function tone(f, dur, type = 'sine', peak = 0.05, at = 0, f1 = 0) {
  const A = audio(); if (!A) return; const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + dur + 0.02);
}
function thud(k = 1) { tone(110, 0.22, 'sine', 0.18 * k, 0, 50); }
function creak() { tone(180 + Math.random() * 80, 0.9, 'sawtooth', 0.008, 0, 120 + Math.random() * 40); }

/* ---------------------------------------------------------------- */
/* you                                                               */
/* ---------------------------------------------------------------- */
const H = 1.7, EYE = 0.12, R = 0.3, GRAV = 19, JUMP = 6.2, WALK = 4.2, RUN = 6.4, STEP = 0.42, MANTLE = 1.85;
const player = { pos: new V3(0, 0.9, 6.3), vel: new V3(), yaw: 0, pitch: 0.05, onGround: true, safe: new V3(0, 0.9, 6.3), level: -1, best: -1 };
const START = /[?&]top\b/.test(location.search) ? 'top' : /[?&]mid\b/.test(location.search) ? 'mid' : '';
if (START === 'top') { player.pos.set(7.5, 36.5, -2); player.safe.copy(player.pos); player.yaw = -Math.PI / 2; }
if (START === 'mid') { player.pos.set(8.4, 16.5, 0); player.safe.copy(player.pos); player.yaw = Math.PI / 2; }
if (SAVE && !START) SAVE.set('scene', 'backstage');   // Continue on the main menu comes back here (the door at the top sets 'hub' as you leave)
// Picking up where you left off (js/resume.js): noted only as you leave the page. Never on the line or in the air: then it is the last
// place you stood (player.safe, where a fall puts you back too). Not while the door at the top is taking you out, nor in the vision.
// On the way back the spot must still stand on something, and high up only with the launcher still carried. ?top / ?mid never restore.
if (window.SCF_RESUME) {
  const RS = window.SCF_RESUME, num = (v) => typeof v === 'number' && isFinite(v);
  RS.provide(() => {
    if (leaving || (VIS.t >= 0 && !VIS.done)) return null;
    const air = !player.onGround || respawnT > 0 || (window.SCF_GRAPPLE && SCF_GRAPPLE.busy()), q = air ? player.safe : player.pos;
    return { key: 'backstage', x: q.x, y: q.y, z: q.z, yaw: player.yaw, pitch: player.pitch };
  });
  const got = START ? null : RS.take(['backstage']), r = got && got.rec;
  if (r && num(r.x) && num(r.y) && num(r.z)) {
    const inside = r.x > T.x0 + R && r.x < T.x1 - R && r.z > T.z0 + R && r.z < SCREEN.z - R && r.y > -0.5 && r.y < T.h - H;
    const g = inside ? topUnder(r.x, r.y + 0.2, r.z) : -Infinity;
    const carried = !!(window.Equip && window.Equip.has('grapple'));
    if (g > -1 && (g < 2.5 || carried) && !hitAt(r.x, g + 0.001, r.z)) {
      player.pos.set(r.x, g, r.z); player.safe.copy(player.pos); player.vel.set(0, 0, 0); player.onGround = true;
      player.yaw = num(r.yaw) ? r.yaw : player.yaw; player.pitch = num(r.pitch) ? clamp(r.pitch, -1.5, 1.5) : player.pitch;
    }
  }
}
const keys = new Set();
const typing = (e) => { const t = e.target; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
addEventListener('keydown', (e) => { if (typing(e)) return; keys.add(e.code); if (e.code === 'KeyE') interact(); if (e.code === 'Space') jumpQ = 0.15; });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let jumpQ = 0;
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('click', () => { audio(); if (AC && AC.state === 'suspended') AC.resume(); if (!locked()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* fine */ } } });
addEventListener('mousemove', (e) => { if (!locked()) return; const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1); player.yaw -= (e.movementX || 0) * sk; player.pitch = clamp(player.pitch - (e.movementY || 0) * sk, -1.5, 1.5); });

function hitAt(x, y, z) {   // the first solid the body (a box R wide, H tall, feet at y) is inside
  for (const b of solids) if (x + R > b.x0 && x - R < b.x1 && z + R > b.z0 && z - R < b.z1 && y + H > b.y0 && y < b.y1) return b;
  return null;
}
function topUnder(x, y, z) {   // the highest top under the feet, within a little
  let best = -Infinity;
  for (const b of solids) if (x + R > b.x0 && x - R < b.x1 && z + R > b.z0 && z - R < b.z1 && b.y1 <= y + 0.06 && b.y1 > best) best = b.y1;
  return best;
}
function moveAxis(ax, d) {
  const p = player.pos; const nx = ax === 'x' ? p.x + d : p.x, nz = ax === 'z' ? p.z + d : p.z;
  const b = hitAt(nx, p.y + 0.001, nz); if (!b) { p.x = nx; p.z = nz; return; }
  // a step, or (in the air, not dropping fast) an edge to pull yourself up onto
  const up = b.y1 - p.y, can = player.onGround ? STEP : (player.vel.y > -7 ? MANTLE : 0);
  if (up > 0 && up <= can && !hitAt(nx, b.y1 + 0.001, nz)) { p.x = nx; p.z = nz; p.y = b.y1; player.vel.y = 0; player.onGround = true; if (up > 0.6) { thud(0.6); mantled = 0.25; } return; }
  if (ax === 'x') player.vel.x = 0; else player.vel.z = 0;
}
let mantled = 0;
const GR_SCENE = { THREE, scene, camera };
let flown = false;   // this frame you were moved by noclip or the watch, not by your own weight: that is not a fall (trackSafe)
function walkStep(dt) {
  const p = player.pos; flown = false;
  if (window.SCF_FLY && SCF_FLY(p, player.yaw, player.pitch, dt, player.vel, WALK)) { player.onGround = false; flown = true; return; }   // Admin: noclip
  if (window.SCF_PULL && SCF_PULL(GR_SCENE, p, dt, player.vel, H)) { player.onGround = false; return; }                // the grapple's line has you
  const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-dt * (player.onGround ? 14 : 2.2));
  player.vel.x += (wx * sp - player.vel.x) * k; player.vel.z += (wz * sp - player.vel.z) * k;
  if (jumpQ > 0 && player.onGround) { player.vel.y = JUMP; player.onGround = false; jumpQ = 0; }
  player.vel.y -= GRAV * dt;
  const n = Math.ceil(Math.max(Math.abs(player.vel.x), Math.abs(player.vel.z), Math.abs(player.vel.y)) * dt / 0.2) || 1;
  for (let i = 0; i < n; i++) {
    const h = dt / n; moveAxis('x', player.vel.x * h); moveAxis('z', player.vel.z * h);
    const ny = p.y + player.vel.y * h;
    if (player.vel.y <= 0) {
      const g = topUnder(p.x, p.y, p.z);
      if (ny <= g) { if (!player.onGround && player.vel.y < -6) thud(Math.min(1, -player.vel.y / 14)); p.y = g; player.vel.y = 0; player.onGround = true; }
      else { p.y = ny; player.onGround = false; }
    } else {
      const b = hitAt(p.x, ny, p.z); if (b) { p.y = b.y0 - H - 0.001; player.vel.y = 0; } else p.y = ny;
      player.onGround = false;
    }
  }
}
// where you stood last: a fall of more than a few metres below it puts you back there
let respawnT = 0;
function trackSafe(dt) {
  const p = player.pos;
  if (player.onGround && !(window.SCF_GRAPPLE && SCF_GRAPPLE.busy())) {
    let lv = -1; for (const q of P) if (p.x > q.x0 - R && p.x < q.x1 + R && p.z > q.z0 - R && p.z < q.z1 + R && Math.abs(p.y - q.top) < 0.05) lv = q.i;
    if (lv >= 0 || p.y < 1.0) { player.safe.copy(p); player.level = lv; }
    if (lv > player.best) { player.best = lv; startWalk(lv); if (lv >= 1) creak(); }
    if (lv === -1 && p.y < 1.0 && player.best < 0 && hasGrapple) startWalk(0);
  }
  if (!flown && p.y < player.safe.y - 5.5 && respawnT <= 0) respawnT = 0.6;
  if (respawnT > 0) { respawnT -= dt; if (respawnT <= 0.3 && respawnT + dt > 0.3) { if (window.SCF_GRAPPLE) SCF_GRAPPLE.drop(); p.copy(player.safe); player.vel.set(0, 0, 0); thud(0.4); } }
}

/* ---------------------------------------------------------------- */
/* using things                                                      */
/* ---------------------------------------------------------------- */
const _d = new V3(), _v = new V3(), _pp = new V3();
const DOOR_AT = new V3(DOOR.x - 0.05, DOOR.y + 1.0, DOOR.z), DOOR_E = new V3(DOOR.x - 0.05, DOOR.y + 1.2, DOOR.z);   // where to look to open the little door, where its E shows
function looking(at, reach = 2.2, cos = 0.9) { camera.getWorldDirection(_d); _v.copy(at).sub(camera.position); const d = _v.length(); return d < reach && _v.dot(_d) / d > cos; }
let leaving = 0;
function interact() {
  if (leaving) return;
  if (grapple.visible && looking(GR_AT)) {
    grapple.visible = false; hasGrapple = true;
    // after the look at it (js/inspect.js) and a breath: the vision; the hint and the objective once it has gone
    const after = () => { if (window.Equip) window.Equip.say('A cursor. Aim at the taped edges.', 4); if (window.SCF_OBJ) window.SCF_OBJ('Climb to the top'); };
    VIS.cb = after; if (VIS.done) visionEnd();
    // (user 2026-12-18) first a line that the cinema puzzle is done (the pair of the Moon Station light wall's 'Area locked'), then the vision
    const taken = () => { if (window.Equip) window.Equip.say('Puzzle solved.', 2.4); visionLater(2.6); };
    if (window.Equip) { window.Equip.add('grapple', { from: grapple, camera, onTaken: taken }); if (!window.SCF_INSPECT || !window.SCF_INSPECT.busy()) taken(); } else taken();
    tone(660, 0.12, 'triangle', 0.05); tone(990, 0.2, 'triangle', 0.04, 0.08);
    return;
  }
  if (looking(DOOR_AT, 2.4, 0.8)) openDoor();
}
/* ---------------------------------------------------------------- */
/* the vision (2026-12-13): a moment after you take the launcher, the grey goes and for a few seconds you stand somewhere else: inside   */
/* the Spire's vault (js/spirevault.js, the room at the top of the central tower you have not seen yet), looking up the black spire of  */
/* cable at the hooded shape under the round window. No words. Then the grey again, and the launcher still in your hand.               */
/* Built only while the launcher is still on the bench (and behind the loading screen); ?vision shows it 3 s after arriving.           */
/* ---------------------------------------------------------------- */
const VIS = { scene: null, cam: null, V: null, ready: false, at: -1, t: -1, dur: 4.6, done: false, flash: null, cb: null };
const VIS_DEBUG = /[?&]vision\b/.test(location.search);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   // (only the vision's light casts shadows; drawn once)
if (!hasGrapple || VIS_DEBUG) {
  const ready = import('./spirevault.js').then((m) => {
    const vs = new THREE.Scene(); vs.background = new THREE.Color(0x000000);
    const list = cTex(1600, 600, (g, w, h) => { g.fillStyle = '#020604'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,255,170,0.35)'; for (let i = 0; i < 14; i++) g.fillRect(60, 40 + i * 38, 300 + ((i * 397) % 900), 14); });
    const V = m.buildSpireVault({ scene: vs, renderer, listTex: list, lite: true, racks: [] });
    // its own light to reflect: a cube map of the vault, as js/spire.js makes it
    try {
      const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.5, 300, rt); cc.position.set(0, 8, m.CZ + 14); vs.add(cc);
      renderer.shadowMap.needsUpdate = true; cc.update(renderer, vs); vs.remove(cc);
      const pm = new THREE.PMREMGenerator(renderer); vs.environment = pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose(); renderer.setRenderTarget(null);
    } catch (e) { /* plain is fine */ }
    const cam = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400); cam.rotation.order = 'YXZ';
    cam.position.set(0, 1.58, 2.4); cam.rotation.set(0.25, 0, 0); cam.updateMatrixWorld();
    if (V.showAll) V.showAll(true);
    try { V.tick(0.016, 0, cam); renderer.shadowMap.needsUpdate = true; renderer.render(vs, cam); } catch (e) { console.warn('vision warm', e); }   // (drawn once behind the loading screen: its shaders and pictures are then ready, no stall as it bursts in)
    if (V.showAll) V.showAll(false);
    VIS.scene = vs; VIS.cam = cam; VIS.V = V; VIS.CZ = m.CZ; VIS.ready = true;
  }).catch((e) => { console.warn('vision', e); VIS.done = true; });
  if (window.SCF_LOADING && window.SCF_LOADING.hold) window.SCF_LOADING.hold(ready);
} else VIS.done = true;   // (the launcher was carried in already: no vision)
{ const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;z-index:30;pointer-events:none;opacity:0;background:#e8fff4;mix-blend-mode:screen'; document.body.appendChild(f); VIS.flash = f; }
function visionLater(sec) { if (VIS.done || VIS.at >= 0) return; VIS.at = time + sec; }
function hudHide(on) { for (const id of ['equip', 'grapple', 'eqsay']) { const e = document.getElementById(id); if (e) e.style.visibility = on ? 'hidden' : ''; } if (window.SCF_OBJ && window.SCF_OBJ.hold) window.SCF_OBJ.hold(on); }
let visHum = null;
function visSound(on) {
  const A = audio(); if (!A) return;
  if (on) {
    const len = A.sampleRate * 2, b = A.createBuffer(1, len, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = A.createBufferSource(); s.buffer = b; s.loop = true; const bp = A.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.5;
    const g = A.createGain(); g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(A.destination); s.start();
    const o = A.createOscillator(); o.frequency.value = 41; const og = A.createGain(); og.gain.value = 0; o.connect(og); og.connect(A.destination); o.start();
    const t = A.currentTime; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.012, t + 0.5); og.gain.setTargetAtTime(0.22, t, 0.4);
    visHum = { s, o, g, og };
  } else if (visHum) {
    const t = A.currentTime, h = visHum; visHum = null; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(0.18, t); h.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); h.og.gain.setTargetAtTime(0, t, 0.08);
    setTimeout(() => { try { h.s.stop(); h.o.stop(); } catch (e) {} }, 600);
  }
}
// true while the vision is on screen (the frame then draws it instead of the tower)
function stepVision(dt) {
  if (VIS.done || VIS.at < 0 || time < VIS.at) return false;
  if (!VIS.ready) { if (time > VIS.at + 6) { VIS.done = true; visionEnd(); } return false; }   // (never came: let it go)
  if (VIS.t < 0) { VIS.t = 0; hudHide(true); visSound(true); thud(0.5); renderer.shadowMap.needsUpdate = true; }
  VIS.t += dt; const t = VIS.t, u = t / VIS.dur;
  if (u >= 1) { VIS.done = true; visionEnd(); return false; }
  // first person, at the vault's door: a slow step in, the eyes going up the spire to the shape at its top
  const c = VIS.cam; c.aspect = camera.aspect; c.fov = camera.fov + 6 * sstep(0, 1, u); c.updateProjectionMatrix();
  c.position.set(Math.sin(t * 7.3) * 0.004, 1.58 + Math.sin(t * 1.7) * 0.01, 2.6 - 3.4 * sstep(0, 1, u));
  c.rotation.set(0.12 + 0.62 * sstep(0.1, 0.85, u) + (Math.random() - 0.5) * 0.004, Math.sin(t * 0.5) * 0.03, Math.sin(t * 0.8) * 0.01);
  c.updateMatrixWorld();
  VIS.V.state.link = sstep(0.55, 1, u) * 0.6;
  VIS.V.tick(dt, time, c);
  // in on a burst of white, a few frames of the tower again half way, out on another burst
  const fl = Math.max(1 - sstep(0, 0.35, t), sstep(VIS.dur - 0.3, VIS.dur, t)) + (Math.random() < 0.04 ? 0.25 : 0);
  VIS.flash.style.opacity = String(Math.min(1, fl));
  const back = (t > 2.05 && t < 2.13) || (t > 3.3 && t < 3.34);
  return !back;
}
function visionFree() {   // the vault is seen once: its meshes and pictures come off the card (they would go back up by themselves if it were drawn again)
  if (!VIS.scene) return; const mats = new Set();
  VIS.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) mats.add(m); });
  for (const m of mats) { for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.isRenderTargetTexture) v.dispose(); } m.dispose(); }
}
function visionEnd() {
  hudHide(false); visSound(false); VIS.flash.style.opacity = '0'; renderer.toneMappingExposure = 1.05; visionFree();
  if (VIS.cb) { const f = VIS.cb; VIS.cb = null; f(); }
}
function openDoor() {
  leaving = 0.0001; tone(140, 0.35, 'square', 0.04); tone(95, 0.5, 'sine', 0.12, 0.05);
  if (window.SCF_OBJ) window.SCF_OBJ.done && window.SCF_OBJ.done();
  // the cinema's breach is open
  if (window.SCF_BREACH) window.SCF_BREACH.set('cinema'); else if (SAVE) SAVE.set('breachCinema', true);
  if (SAVE) SAVE.set('scene', 'hub');
}
const white = document.createElement('div'); white.style.cssText = 'position:fixed;inset:0;z-index:40;background:#fff;pointer-events:none;opacity:1;transition:none';
document.body.appendChild(white);
function stepDoor(dt) {
  if (!leaving) return;
  leaving += dt;
  door.rotation.y = -sstep(0, 1.2, leaving) * 1.9;
  if (leaving > 0.4) { const p = player.pos; p.x += (DOOR.x + 0.6 - p.x) * Math.min(1, dt * 1.2); p.z += (DOOR.z - p.z) * Math.min(1, dt * 2); player.yaw += (-Math.PI / 2 - player.yaw) * Math.min(1, dt * 3); player.pitch *= 1 - Math.min(1, dt * 3); }
  white.style.opacity = String(sstep(0.6, 2.0, leaving));
  if (leaving > 2.1 && !stepDoor.went) {
    stepDoor.went = true;
    const to = /[?&]nomaze\b/.test(location.search) ? 'hub.html#backstage' : 'tvmaze.html';
    try { sessionStorage.setItem('scfFrom', 'backstage'); } catch (e) { /* fine */ }
    if (window.scfGo) window.scfGo(to, { bg: '#fff' }); else location.href = to;
  }
}

/* ---------------------------------------------------------------- */
/* the G book page                                                   */
/* ---------------------------------------------------------------- */
// the G book: photos of what to look for, no instructions (user 2026-12-10)
if (window.SCF_G && window.SCF_G.setPages) window.SCF_G.setPages(() => [
  { book: 'backstage/bench' },
  { book: 'backstage/up' },
  { book: 'backstage/door' },
]);

/* ---------------------------------------------------------------- */
/* the frame                                                         */
/* ---------------------------------------------------------------- */
let last = performance.now(), time = 0, arrive = 0;
const bob = { t: 0 };
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  const busy = window.SCF_LOADING && window.SCF_LOADING.active;
  if (!busy) arrive += dt;
  jumpQ = Math.max(0, jumpQ - dt); mantled = Math.max(0, mantled - dt);
  const vision = stepVision(dt);
  if (!busy && !leaving && VIS.t < 0 || VIS.done) { if (!busy && !leaving) { walkStep(dt); trackSafe(dt); } }
  stepDoor(dt); stepWalk(dt);
  // the tear you came through closes behind you
  slitM.uniforms.uW.value = 1 - sstep(1.0, 6.0, arrive); slitM.uniforms.uT.value = time;
  slitL.intensity = 14 * (1 - sstep(1.0, 6.5, arrive)) + 1.5;
  if (!leaving) white.style.opacity = String(1 - sstep(0.0, 1.6, arrive));
  if (grapple.visible) { grapple.rotation.y = 0.5 + Math.sin(time * 0.6) * 0.02; if (!pixOnBench) pointerOnBench(); }
  // the camera, at your eyes
  const p = player.pos, moving = player.onGround && Math.hypot(player.vel.x, player.vel.z) > 0.5;
  if (moving) bob.t += dt * Math.hypot(player.vel.x, player.vel.z) * 1.9;
  const by = moving ? Math.sin(bob.t) * 0.035 : 0, rk = respawnT > 0 ? Math.sin(respawnT * 40) * 0.02 : 0;
  camera.position.set(p.x, p.y + H - EYE + by - mantled * 0.4, p.z);
  camera.rotation.set(player.pitch + rk, player.yaw, 0);
  // the E over what can be used
  let ep = null;
  if (!leaving && grapple.visible && looking(GR_AT)) ep = GR_AT;
  else if (!leaving && looking(DOOR_AT, 2.4, 0.8)) ep = DOOR_E;
  if (window.Equip) { if (ep && !vision) { _pp.copy(ep).project(camera); window.Equip.prompt((_pp.x * 0.5 + 0.5) * innerWidth, (-_pp.y * 0.5 + 0.5) * innerHeight); } else window.Equip.prompt(null); }
  if (vision) { renderer.toneMappingExposure = 1.15; renderer.render(VIS.scene, VIS.cam); renderer.toneMappingExposure = 1.05; } else renderer.render(scene, camera);
}
if (window.SCF_LOADING && window.SCF_LOADING.hold) window.SCF_LOADING.hold(() => true);
if (VIS_DEBUG) visionLater(3);
requestAnimationFrame(frame);
window.__bs = { player, P, solids, scene, camera, startWalk, openDoor, VIS, vision: (s) => { VIS.done = false; VIS.t = -1; VIS.at = -1; visionLater(s || 0); }, get hasGrapple() { return hasGrapple; } };
