// Relay 0417 (the satellite over the Moon Station). The pod docks on top of it (moonstation.html, then this page).
// Inside, it is one long maintenance shaft, nine metres across and 1860 metres deep, with the broadcast room at the bottom.
// You open the hatch in the docking collar and drop. All the way down, things cross the shaft: beams, plates with holes (some turning),
// rotors, pistons out of the walls, and grids of red broadcast light that switch on and off. The grapple launcher (js/equip.js 'grapple')
// works differently here: the line does not reel you in to the spot, it holds you on a rope. Hook a wall to hang and wait, to swing across,
// or to stop short of something; right click or Space lets go and you keep your swing. Landing hard on something hurts (the shared
// health bar, js/hpbar.js; Admin's Unlimited health is honoured); at zero you start again from the last ring of lights you fell past.
// At the bottom a field slows you down. In the broadcast room a wall of screens lists patients, every one of them BROADCASTING, yours too:
//   S-0417  STAMP 71%  BROADCASTING
// Four fuses (E). With the last your line reads SIGNAL LOST and the room goes red (the space outside stays as it is).
// The last fuse is pulled (it is not kept as an item: user 2026-12-16). The door opens: a short platform, the red Moon, and nothing. Walk off it,
// fall into white, and you are back in the grey stair void (level2.html#level-2).
// Kept in the save: the breach, through js/save.js SCF_BREACH.set('sat') (save key breachSat; the Moon is red from then on),
// relayFuse (true once you have the fuse). Always first person.
// Debug: ?test (no pause without the mouse lock), window.__sat: go(depth), bottom(), pullAll(), S (the state).
// Walking in (user, 2026-12-14): no page change after the dock. The pod's blast shutters open on the relay's airlock (dock port, pod
// behind you), the airlock cycles and its inner door goes up, and a corridor (green lights running along its floor) leads to the
// collar over the shaft. Its hatch is the start: E at the lever and its two halves slide apart. Without the grapple launcher the collar's
// screen shows the launcher's arrow and GRAPPLE IS MISSING; trying the lever anyway says Missing item and a Tips box points to the cinema.
// On the Moon Station page this module is loaded while you fly (js/podflight.js sets window.__SAT_EMBED: its own canvas, the Moon's
// canvas): it builds, then waits, and window.SCF_SAT.enter() swaps the canvases and starts it. Opened as satellite.html it starts at once,
// standing in the airlock (?dock or #dock: with the pod arrival, for testing).
import * as THREE from 'three';
import { makeShutter } from './podshutter.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createHPBar } from './hpbar.js';
import { prepare, drawAll } from './firstlook.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const TEST = /[?&]test\b/.test(location.search);
const SAVE = window.SCF_SAVE || { get: () => undefined, set() {} };
const BREACH = () => window.SCF_BREACH;
// Done here = the fuses were really pulled in this room (save key relayFuse). The breach alone (Admin's Breaches toggles, say) does not
// count: the room is always met whole, broadcasting, the first time, and its door stays shut until the four fuses are out.
const relayDone = () => !!SAVE.get('relayFuse');

/* ---------------- measures (metres) ---------------- */
const R = 9;               // the shaft's radius
// GAP_K (user 2026-12-20: more height between the obstacles): every obstacle and checkpoint depth in the course below is multiplied by it,
// and the shaft is that much deeper (was 1860 m with GAP_K 1)
const GAP_K = 1.4;
const FLOOR = Math.round(1860 * GAP_K);         // the broadcast room's floor is at y = -FLOOR (the collar's floor is y = 0)
const CR = 4, CH = 3.2;    // the docking collar: radius, height
const HATCH = 1.7;         // the hatch in its floor
const BR = 0.42, HH = 0.85, EYE = 1.62;   // you: radius, half height (centre = feet + HH), eyes over the feet
// GRAV was 15: lowered for this level only (user 2026-12-19)
const GRAV = 12, TERM = 32, AIR_ACC = 20, AIR_MAX = 8, WALK = 4.4, RUN = 6.8, JUMP = 4.6;
const REACH = 45, SHOOT = 90, REEL = 9, ROPE_MIN = 2.4;
const AD = 0, ADW = 0.13;          // the door: angle (from +z towards +x, as three's cylinders count), half width (radians)
const AW = 0.78, AWW = 0.32;       // the window
const AF = 1.42;                   // the fuse panel
const AC = -0.78;                  // the screens
const BRAKE = 58;                  // the slowing field: this far over the floor
const at = (a, r, y) => new V3(r * Math.sin(a), y, r * Math.cos(a));
// the way in, on the collar's level (y = 0), along +z: the collar's doorway, the corridor, the airlock, the dock port, the pod
const CDW = 1.0, CGA = Math.asin(CDW / CR), CDH = 2.3;   // corridor half width, the doorway's half angle in the collar wall, door height
const CZ1 = 18, AZ1 = 23, AXW = 2.0;                      // corridor ends / airlock begins, the airlock's back wall (dock port), its half width
const CHC = 2.6, AHC = 3.0, PORT = 0.95, POD_Z = AZ1 + 1.9;   // ceilings, the port's radius, where you sit in the pod

/* ---------------- renderer, scene ---------------- */
const EMBED = window.__SAT_EMBED || null;   // on the Moon Station page (see the top)
let live = !EMBED;                           // there: nothing here runs or listens until enter()
const canvas = EMBED ? EMBED.canvas : document.getElementById('c');
// (antialias: every picture goes through the composer's own targets, so on the canvas itself it only cost memory and time)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const pickPR = () => Math.min(window.devicePixelRatio || 1, 1.5);   // (read again on every resize: js/loading.js SCF_QUALITY answers less on a slow computer)
renderer.setPixelRatio(pickPR());
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020306);
const FOG = new THREE.Color(0x05070c);
scene.fog = new THREE.FogExp2(FOG, 0.0105);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 1600);
camera.rotation.order = 'YXZ';
scene.add(camera);

/* ---------------- textures drawn in code ---------------- */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rnd(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function panelTex() {
  const [c, g] = cv(512, 512), r = rnd(7);
  g.fillStyle = '#40464e'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { const v = 52 + r() * 22 | 0; g.fillStyle = `rgba(${v},${v + 4},${v + 10},.18)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 30, 1 + r() * 3); }
  // panels: two tall, one wide, seams and rivets
  const P = [[0, 0, 256, 320], [256, 0, 256, 192], [256, 192, 256, 128], [0, 320, 512, 192]];
  for (const [x, y, w, h] of P) {
    const sh = 60 + r() * 14 | 0; g.fillStyle = `rgb(${sh},${sh + 5},${sh + 12})`; g.fillRect(x + 4, y + 4, w - 8, h - 8);
    g.strokeStyle = '#1b1e22'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    g.fillStyle = '#23272c'; for (let k = 14; k < w - 8; k += 32) { g.fillRect(x + k, y + 9, 3, 3); g.fillRect(x + k, y + h - 12, 3, 3); }
  }
  g.fillStyle = 'rgba(210,170,40,.75)'; for (let k = 0; k < 512; k += 28) { g.beginPath(); g.moveTo(k, 300); g.lineTo(k + 14, 300); g.lineTo(k + 4, 318); g.lineTo(k - 10, 318); g.fill(); }
  g.fillStyle = 'rgba(230,230,230,.5)'; g.font = 'bold 18px monospace'; g.fillText('RELAY 0417', 280, 40); g.fillText('MAINT-A', 24, 360); g.font = '12px monospace'; g.fillText('NO STEP', 300, 240);
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) g.fillRect(r() * 512, 0, 1 + r() * 2, 512);   // drips
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function hazardTex() {
  const [c, g] = cv(128, 32); g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#d8a417';
  for (let k = -32; k < 160; k += 32) { g.beginPath(); g.moveTo(k, 32); g.lineTo(k + 16, 32); g.lineTo(k + 32, 0); g.lineTo(k + 16, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTex(text, w = 512, h = 128, col = '#d9dde2') {
  const [c, g] = cv(w, h); g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, h);
  g.fillStyle = col; g.font = `bold ${h * 0.55 | 0}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------------- materials ---------------- */
const TX = { panel: panelTex(), hazard: hazardTex() };
const wallMat = new THREE.MeshStandardMaterial({ map: TX.panel, color: 0xb9c0c8, roughness: 0.62, metalness: 0.55, side: THREE.BackSide });
TX.panel.repeat.set(-10, FLOOR / 7);   // (negative: seen from inside, the painted words read the right way round)
const hullTex = TX.panel.clone(); hullTex.repeat.set(10, 12); hullTex.needsUpdate = true;
const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, color: 0xd6d9dc, roughness: 0.5, metalness: 0.6 });
const metal = new THREE.MeshStandardMaterial({ color: 0x5d646d, roughness: 0.45, metalness: 0.8 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.55, metalness: 0.7 });
const hazMat = new THREE.MeshStandardMaterial({ map: TX.hazard, roughness: 0.5, metalness: 0.4 });
const lampRed = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 3 });
const lampGreen = new THREE.MeshStandardMaterial({ color: 0x002200, emissive: 0x39ff8a, emissiveIntensity: 1.5 });
const stripMat = new THREE.MeshStandardMaterial({ color: 0x111418, emissive: 0x9fc4ff, emissiveIntensity: 0.8 });
const ringMat = new THREE.MeshStandardMaterial({ color: 0x111418, emissive: 0xcfe2ff, emissiveIntensity: 1.4 });
const cpMat = new THREE.MeshStandardMaterial({ color: 0x111418, emissive: 0xffc46a, emissiveIntensity: 2.6 });

/* ---------------- the shaft ---------------- */
const hookables = [];       // meshes the hook bites into
function add(mesh, hook = true, parent = scene) { parent.add(mesh); if (hook) hookables.push(mesh); return mesh; }
// a band of wall with gaps in it (the door, the window): [angle, half width] each
// (its texture runs on from the wall it continues: v0 is where that wall's v = 0 is, vh its height, so there is no seam and no squashed panels)
function band(r, y0, y1, gaps, mat, v0, vh) {
  const g = gaps.slice().sort((a, b) => (a[0] - a[1]) - (b[0] - b[1])), parts = [];
  let a = -Math.PI;
  const norm = (x) => { while (x < -Math.PI) x += Math.PI * 2; while (x >= Math.PI) x -= Math.PI * 2; return x; };
  for (const [c, w] of g) { const s = norm(c - w); if (s > a) parts.push([a, s - a]); a = norm(c + w); }
  if (Math.PI > a) parts.push([a, Math.PI - a]);
  for (const [s, l] of parts) {
    const geo = new THREE.CylinderGeometry(r, r, y1 - y0, Math.max(3, Math.ceil(64 * l / (Math.PI * 2))), 1, true, s, l);
    const P = geo.attributes.position, U = geo.attributes.uv, yc = (y0 + y1) / 2;
    for (let i = 0; i < P.count; i++) U.setXY(i, (s + l * U.getX(i)) / (Math.PI * 2), (P.getY(i) + yc - v0) / vh);
    const m = new THREE.Mesh(geo, mat); m.position.y = yc; add(m);
  }
}
// a flat ring piece (sill, lintel) across the wall's thickness, from angle a0 to a1, top face at y
function arcSlab(r0, r1, a0, a1, y, th, mat) {
  const sh = new THREE.Shape(), n = 16;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; i ? sh.lineTo(r1 * Math.sin(a), -r1 * Math.cos(a)) : sh.moveTo(r1 * Math.sin(a), -r1 * Math.cos(a)); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; sh.lineTo(r0 * Math.sin(a), -r0 * Math.cos(a)); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.y = y - th; add(m); return m;
}
{
  const top = -FLOOR + 5;
  const main = new THREE.Mesh(new THREE.CylinderGeometry(R, R, -top, 64, 1, true), wallMat); main.position.y = top / 2; add(main);
  // the bottom four metres, with the door and the window cut out of them (inside and outside)
  const F = -FLOOR, door = [AD, ADW], win = [AW, AWW];
  for (const [r, m, v0, vh] of [[R, wallMat, top, -top], [R + 0.35, hullMat, F + 5, 120]]) {
    band(r, F, F + 1.4, [door], m, v0, vh); band(r, F + 1.4, F + 2.8, [door, win], m, v0, vh); band(r, F + 2.8, F + 3.6, [win], m, v0, vh); band(r, F + 3.6, F + 5, [], m, v0, vh);
  }
  // the openings' frames, across the wall's thickness (else the gap between the inner wall and the hull shows at their edges)
  for (const [a, w, y0, y1] of [[AD, ADW, F, F + 2.8], [AW, AWW, F + 1.4, F + 3.6]]) {
    for (const s of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(0.08, y1 - y0, 0.43), darkMetal); j.position.copy(at(a + s * w, R + 0.175, (y0 + y1) / 2)); j.rotation.y = a + s * w; add(j); }
    arcSlab(R - 0.02, R + 0.37, a - w, a + w, y1 + 0.06, 0.06, darkMetal);
    if (y0 > F) arcSlab(R - 0.02, R + 0.37, a - w, a + w, y0, 0.06, darkMetal);
  }
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.35, R + 0.35, 120, 64, 1, true), hullMat); hull.position.y = F + 5 + 60; add(hull);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(R + 0.35, 64), hullMat); cap.rotation.x = Math.PI / 2; cap.position.y = F - 0.35; add(cap);
  // the cabin's floor: grating, a landing ring
  const fl = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshStandardMaterial({ map: (() => { const t = TX.panel.clone(); t.repeat.set(3, 3); t.needsUpdate = true; return t; })(), color: 0x8a9096, roughness: 0.7, metalness: 0.6 }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = F; add(fl);
  const pad = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 64), cpMat); pad.rotation.x = -Math.PI / 2; pad.position.y = F + 0.01; add(pad, false);
  // the window's glass, and the door
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.05, R - 0.05, 2.2, 16, 1, true, AW - AWW, AWW * 2), new THREE.MeshStandardMaterial({ color: 0xe8eeff, transparent: true, opacity: 0.035, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.y = F + 2.5; add(glass, false);   // (the whole opening, F + 1.4 to F + 3.6: the window is cut out of two bands)
  // ribs on the wall every 8 m, light rings every 24 m, four light strips all the way down, cables
  const RIBS = Math.floor((FLOOR - 8) / 8), PER = 12;
  const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.35, 0.9), darkMetal, RIBS * PER); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new V3(1, 1, 1);
  let k = 0; for (let i = 0; i < RIBS; i++) for (let j = 0; j < PER; j++) { const a = (j + (i % 2) * 0.5) / PER * Math.PI * 2, p = at(a, R - 0.25, -6 - i * 8); Q.setFromAxisAngle(new V3(0, 1, 0), a); M.compose(p, Q, S1); ribs.setMatrixAt(k++, M); }
  add(ribs);
  const NR = Math.floor(FLOOR / 24);
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(R - 0.08, 0.07, 6, 72), ringMat, NR);
  for (let i = 0; i < NR; i++) { M.compose(new V3(0, -12 - i * 24, 0), new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2), S1); rings.setMatrixAt(i, M); }
  add(rings, false);
  for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2 + Math.PI / 4, s = new THREE.Mesh(new THREE.BoxGeometry(0.14, FLOOR - 10, 0.06), stripMat); s.position.copy(at(a, R - 0.04, -(FLOOR - 10) / 2 - 2)); s.rotation.y = a; add(s, false); }
  for (let j = 0; j < 3; j++) { const a = j * 2.1 + 0.4, c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, FLOOR - 6, 6), darkMetal); c.position.copy(at(a, R - 0.55, -(FLOOR - 6) / 2)); add(c); }
  // depth marks
  for (let d = 100; d < FLOOR - 40; d += 100) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: labelTex('-' + d + ' M'), transparent: true, fog: true }));
    const a = (d / 100) * 1.3; m.position.copy(at(a, R - 0.09, -d + 1.5)); m.rotation.y = a + Math.PI; add(m, false);
  }
}

/* ---------------- the docking collar (where the pod lets you in) ---------------- */
const collar = {};
{
  const cm = wallMat.clone(); cm.map = TX.panel.clone(); cm.map.repeat.set(-4, 0.5); cm.map.needsUpdate = true;
  band(CR, 0, CDH, [[0, CGA]], cm, 0, CH); band(CR, CDH, CH, [], cm, 0, CH);   // (the doorway to the corridor, at +z)
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(CR, 40), darkMetal); ceil.rotation.x = Math.PI / 2; ceil.position.y = CH; add(ceil);
  const clampRing = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 8, 40), ringMat); clampRing.rotation.x = Math.PI / 2; clampRing.position.y = CH - 0.05; add(clampRing, false);
  // the floor of the collar is the roof of the shaft: a plate with the hatch hole (a ring), under the hole two doors that slide apart
  const roofShape = new THREE.Shape(); roofShape.absarc(0, 0, R + 0.2, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, HATCH, 0, Math.PI * 2, true); roofShape.holes.push(hole);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 0.3, bevelEnabled: false, curveSegments: 48 }), metal); roof.rotation.x = -Math.PI / 2; roof.position.y = -0.3; add(roof);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(HATCH + 0.06, 0.05, 6, 48), hazMat); rim.rotation.x = Math.PI / 2; rim.position.y = 0.01; add(rim, false);
  collar.doors = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(HATCH + 0.1, HATCH + 0.1, 0.18, 32, 1, false, s > 0 ? 0 : Math.PI, Math.PI), hazMat); d.position.y = -0.42; add(d); collar.doors.push(d); d.userData.s = s;
  }
  // the console: a screen that says where you are
  const [c, g] = cv(512, 320); collar.screen = { c, g, t: new THREE.CanvasTexture(c) }; collar.screen.t.colorSpace = THREE.SRGBColorSpace;
  const desk = new THREE.Group(); desk.position.copy(at(Math.PI, CR - 0.45, 0)); desk.rotation.y = 0; scene.add(desk);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.6), darkMetal); body.position.y = 0.55; desk.add(body); hookables.push(body);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), new THREE.MeshBasicMaterial({ map: collar.screen.t })); scr.position.set(0, 1.55, 0.1); scr.rotation.x = -0.18; desk.add(scr);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.92, 0.08), metal); bez.position.set(0, 1.55, 0.04); bez.rotation.x = -0.18; desk.add(bez);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.12), lampRed); lever.position.set(0.45, 1.2, 0.18); desk.add(lever); collar.lever = lever;
  collar.desk = desk;
  const lamp = new THREE.PointLight(0xffe2c0, 5, 9, 1.4); lamp.position.set(0, CH - 0.4, 0); scene.add(lamp); collar.lamp = lamp;
}
const NEED_GRAPPLE = false;   // (user 2026-12-19: the hatch no longer checks for the grapple launcher; true brings the old check back)
const hasGrapple = () => { const E = window.Equip; return !!(E && E.has && E.has('grapple')); };   // owned: in a hand or in the backpack (Admin's too)
const CURSOR_ROWS = (window.SCF_PIXCURSOR && window.SCF_PIXCURSOR.rows) || ['B', 'BB', 'BWB', 'BWWB', 'BWWWB', 'BWWWWB', 'BWWWWWB', 'BWWWWWWB', 'BWWWWWWWB', 'BWWWWWWWWB', 'BWWWWWWWWWB', 'BWWWWWWBBBBB', 'BWWWBWWB', 'BWWBBWWB', 'BWB..BWWB', 'BB...BWWB', 'B.....BWWB', '......BWWB', '.......BB'];
collar.flashUntil = -1;
const nowS = () => performance.now() / 1000;
function drawCollarScreen(open) {
  const { g, t } = collar.screen;
  collar.shownHG = hasGrapple(); collar.shownFl = nowS() < collar.flashUntil;
  if (NEED_GRAPPLE && !collar.shownHG && !open) {   // the start, without the launcher: its arrow, crossed out, and the words
    const fl = collar.shownFl;
    g.fillStyle = fl ? '#3a0604' : '#140404'; g.fillRect(0, 0, 512, 320);
    const px = 9, ox = 60, oy = 50;
    CURSOR_ROWS.forEach((r, y) => { for (let x = 0; x < r.length; x++) { if (r[x] === '.') continue; g.fillStyle = r[x] === 'B' ? '#000' : '#f2f2ee'; g.fillRect(ox + x * px, oy + y * px, px, px); } });
    g.strokeStyle = '#ff3b2a'; g.lineWidth = 10; g.beginPath(); g.arc(ox + 54, oy + 86, 92, 0, Math.PI * 2); g.moveTo(ox + 54 - 65, oy + 86 + 65); g.lineTo(ox + 54 + 65, oy + 86 - 65); g.stroke();
    g.fillStyle = '#ff5a40'; g.font = 'bold 42px monospace'; g.fillText(fl ? 'MISSING' : 'CURSOR', 258, 140); g.fillText(fl ? 'ITEM' : 'IS MISSING', 258, 192);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < 320; y += 3) g.fillRect(0, y, 512, 1);
    t.needsUpdate = true; return;
  }
  g.fillStyle = '#04130a'; g.fillRect(0, 0, 512, 320);
  g.font = 'bold 30px monospace'; g.fillStyle = '#5dff9a'; g.fillText('RELAY 0417', 24, 50);
  g.font = '22px monospace'; g.fillStyle = '#3fcf78';
  g.fillText('STATUS  BROADCASTING', 24, 100); g.fillText('UPLINK  S-0417  71%', 24, 136); g.fillText('MAINT SHAFT  ' + FLOOR + ' M', 24, 172);
  g.fillStyle = open ? '#ffb347' : '#5dff9a'; g.fillText(open ? 'HATCH   OPEN' : 'HATCH   SEALED', 24, 220);
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < 320; y += 3) g.fillRect(0, y, 512, 1);
  t.needsUpdate = true;
}
{ // warning lamps round the hatch: they flash while its halves slide apart
  collar.warn = [];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3a1a, emissiveIntensity: 0.3 })); m.position.copy(at(a, HATCH + 0.32, 0.03)); scene.add(m); collar.warn.push(m); }
}

/* ---------------- the way in: dock port, airlock, corridor ---------------- */
const dock = { chev: [], innerT: 0, cycle: 'shut', ct: 0 };
{
  const grate = (() => { const t = TX.panel.clone(); t.repeat.set(1, 6); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0x7d848c, roughness: 0.75, metalness: 0.6 }); })();
  const wm = new THREE.MeshStandardMaterial({ map: (() => { const t = TX.panel.clone(); t.repeat.set(3, 0.6); t.needsUpdate = true; return t; })(), color: 0xb0b7bf, roughness: 0.6, metalness: 0.55, side: THREE.DoubleSide });
  const box = (sx, sy, sz, m, x, y, z, hook = true) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); me.position.set(x, y, z); add(me, hook); return me; };
  // the corridor: floor, ceiling, walls, ribs, a strip of light down the middle of the ceiling
  const z0 = CR - 0.25, L = CZ1 - z0, zc = (z0 + CZ1) / 2;
  box(CDW * 2 + 0.2, 0.2, L, grate, 0, -0.1, zc);
  box(CDW * 2 + 0.2, 0.2, L, darkMetal, 0, CHC + 0.1, zc);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(L, CHC), wm); w.position.set(s * CDW, CHC / 2, zc); w.rotation.y = -s * Math.PI / 2; add(w); }
  for (let z = z0 + 1.6; z < CZ1 - 0.5; z += 2.4) { box(CDW * 2, 0.16, 0.3, darkMetal, 0, CHC - 0.08, z, false); for (const s of [-1, 1]) box(0.14, CHC, 0.3, darkMetal, s * (CDW - 0.07), CHC / 2, z, false); }
  box(0.16, 0.04, L - 1, stripMat, 0, CHC - 0.02, zc, false);
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, L, 6), metal); c.rotation.x = Math.PI / 2; c.position.set(s * (CDW - 0.12), CHC - 0.35, zc); add(c, false); }
  // the green lights along the floor, running towards the collar
  const chevG = new THREE.ShapeGeometry((() => { const sh = new THREE.Shape(); sh.moveTo(-0.32, 0.12); sh.lineTo(0, -0.14); sh.lineTo(0.32, 0.12); sh.lineTo(0.32, 0.26); sh.lineTo(0, 0); sh.lineTo(-0.32, 0.26); sh.closePath(); return sh; })());
  chevG.rotateX(-Math.PI / 2);
  for (let z = AZ1 - 1.6; z > CR + 0.4; z -= 1.25) { const m = new THREE.Mesh(chevG, new THREE.MeshStandardMaterial({ color: 0x001a08, emissive: 0x39ff8a, emissiveIntensity: 0.3 })); m.position.set(0, 0.012, z); add(m, false); dock.chev.push(m); }
  // the doorway into the collar: frame, a lamp, and over it the shaft's mark
  for (const s of [-1, 1]) box(0.12, CDH, 0.5, darkMetal, s * (CDW + 0.02), CDH / 2, CR + 0.05, false);
  box(CDW * 2 + 0.3, 0.14, 0.5, hazMat, 0, CDH + 0.07, CR + 0.05, false);
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshBasicMaterial({ map: labelTex('MAINT SHAFT', 512, 96, '#ffcf6a'), transparent: true })); m.position.set(0, CDH + 0.32, CR + 0.32); m.rotation.y = Math.PI; scene.add(m); }
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshBasicMaterial({ map: labelTex('DOCK A', 512, 96, '#d9dde2'), transparent: true })); m.position.set(0, CDH + 0.32, CZ1 - 0.08); m.rotation.y = 0; scene.add(m); }
  const cl1 = new THREE.PointLight(0xcfe0ff, 2.4, 9, 1.4); cl1.position.set(0, CHC - 0.4, z0 + L * 0.3); scene.add(cl1);
  const cl2 = new THREE.PointLight(0xcfe0ff, 2.4, 9, 1.4); cl2.position.set(0, CHC - 0.4, z0 + L * 0.75); scene.add(cl2);
  // the airlock: a box room, its front wall with the inner door, its back wall with the round dock port
  const az = (CZ1 + AZ1) / 2, AL = AZ1 - CZ1;
  box(AXW * 2, 0.2, AL, grate, 0, -0.1, az); box(AXW * 2, 0.2, AL, darkMetal, 0, AHC + 0.1, az);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(AL, AHC), wm); w.position.set(s * AXW, AHC / 2, az); w.rotation.y = -s * Math.PI / 2; add(w); }
  for (const s of [-1, 1]) box(AXW - CDW, AHC, 0.2, hullMat, s * (CDW + (AXW - CDW) / 2), AHC / 2, CZ1, true);
  box(CDW * 2, AHC - CDH, 0.2, hullMat, 0, (AHC + CDH) / 2, CZ1, true);
  { const sh = new THREE.Shape(); sh.moveTo(-AXW, 0); sh.lineTo(AXW, 0); sh.lineTo(AXW, AHC); sh.lineTo(-AXW, AHC); sh.closePath(); const hl = new THREE.Path(); hl.absarc(0, 1.15, PORT, 0, Math.PI * 2, true); sh.holes.push(hl);
    const bw = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false, curveSegments: 40 }), hullMat); bw.position.z = AZ1 - 0.1; add(bw); }
  const port = new THREE.Mesh(new THREE.TorusGeometry(PORT + 0.04, 0.07, 8, 48), hazMat); port.position.set(0, 1.15, AZ1 - 0.12); add(port, false);
  const portL = new THREE.Mesh(new THREE.TorusGeometry(PORT + 0.16, 0.025, 6, 48), lampGreen); portL.position.set(0, 1.15, AZ1 - 0.14); scene.add(portL);
  // the inner door: one slab, goes up into the ceiling; a lamp each side (red while the air cycles, then green), a turning amber light
  const door = new THREE.Mesh(new THREE.BoxGeometry(CDW * 2, CDH, 0.16), hazMat); door.position.set(0, CDH / 2, CZ1); add(door); dock.door = door;
  dock.lamps = [];
  for (const s of [-1, 1]) for (const zz of [CZ1 - 0.14, CZ1 + 0.14]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff2a1a, emissiveIntensity: 2.5 })); m.position.set(s * (CDW + 0.3), 1.9, zz); scene.add(m); dock.lamps.push(m); }
  const bea = new THREE.Group(); bea.position.set(0, AHC - 0.1, az); scene.add(bea);
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xffa020, emissiveIntensity: 1.2 })); bea.add(b); dock.beaconMat = b.material; }
  dock.spin = new THREE.SpotLight(0xffa020, 0, 12, 0.5, 0.6, 1.2); dock.spin.position.set(0, AHC - 0.15, az); dock.spin.target.position.set(1, AHC - 1.4, az); scene.add(dock.spin); scene.add(dock.spin.target); dock.spinZ = az;
  dock.light = new THREE.PointLight(0xffe2c0, 4, 8, 1.4); dock.light.position.set(0, AHC - 0.5, az); scene.add(dock.light);
  // the pod, clamped on the outside of the port: you sit in it, facing the way in
  const pod = new THREE.Group(); pod.position.set(0, 1.15, AZ1 + 1.4); scene.add(pod); dock.pod = pod;
  const shellM = new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.6, metalness: 0.5, side: THREE.BackSide });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.6, 28, 1, true), shellM); shell.rotation.x = Math.PI / 2; pod.add(shell);
  const back = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), shellM); back.rotation.x = Math.PI / 2; back.position.z = 1.3; pod.add(back);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.6), darkMetal); seat.position.set(0, -0.62, 0.75); pod.add(seat);
  const seatB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.14), darkMetal); seatB.position.set(0, -0.1, 1.1); pod.add(seatB);
  for (const s of [-1, 1]) { const dsh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.2), darkMetal); dsh.position.set(s * 0.78, -0.42, 0.1); dsh.rotation.z = s * 0.5; pod.add(dsh);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.06), lampGreen); led.position.set(s * 0.78, -0.39, 0.1); led.rotation.z = s * 0.5; pod.add(led); }
  const pfl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 2.4), darkMetal); pfl.position.set(0, -1.19, 0.1); pod.add(pfl);
  const podL = new THREE.PointLight(0xcfe0ff, 0.7, 3.5, 2); podL.position.set(0, 0.6, 0.4); pod.add(podL);
}
// where you can stand on the way in (x, z on y = 0): the collar, the corridor, the airlock (once its door is up), the pod
function walkable(x, z) {
  if (x * x + z * z < (CR - BR) * (CR - BR)) return true;
  const open = dock.innerT > 0.9, ax = Math.abs(x);
  if (ax < CDW - BR && z > CR - 1 && z < (open ? CZ1 + BR + 0.2 : CZ1 - 0.1 - BR)) return true;
  if (ax < AXW - BR && z > (open ? CZ1 + 0.1 : CZ1 + 0.1 + BR) && z < AZ1 - BR) return true;
  if (ax < PORT - BR - 0.1 && z > AZ1 - BR - 0.2 && z < POD_Z + 0.35) return true;
  return false;
}
function ceilingAt(x, z) { if (x * x + z * z < CR * CR) return CH; if (z > AZ1 - 0.3) return 2.0; if (z > CZ1) return AHC; return CHC; }
// the airlock: shut when you come; it cycles once you are out of the pod (or a moment after you arrive standing), then its door goes up
function dockTick(dt) {
  const D = dock;
  if (D.cycle === 'shut' && (S.p.z < AZ1 - 0.25 || D.auto) && S.p.y > -1 && !ARR.lock) { D.cycle = 'cycling'; D.ct = 0; snd('hiss'); }
  if (D.cycle === 'cycling') { D.ct += dt; if (D.ct > 1.5) { D.cycle = 'open'; snd('clunk'); snd('door'); for (const m of D.lamps) m.material.emissive.setHex(0x39ff8a); } }
  if (D.cycle === 'open' && D.innerT < 1) { D.innerT = Math.min(1, D.innerT + dt / 1.3); D.door.position.y = CDH / 2 + D.innerT * (CDH - 0.05); }
  const on = D.cycle === 'cycling';
  D.spin.intensity = on ? 40 : 0; D.beaconMat.emissiveIntensity = on ? 4 : 0.6;
  if (on) { const a = D.ct * 9; D.spin.target.position.set(Math.cos(a) * 2, AHC - 1.4, D.spinZ + Math.sin(a) * 2); }
  // the floor lights run towards the collar (and go out once you are down the shaft)
  const t = clock * 2.2, n = D.chev.length;
  for (let i = 0; i < n; i++) D.chev[i].material.emissiveIntensity = S.p.y < -2 ? 0.05 : 0.25 + 2.2 * Math.max(0, Math.cos((i / n * 6 - t) * Math.PI * 0.5)) ** 8;
  // the hatch's halves sliding apart
  if (S.hatchOpen && S.hatchK < 1) {
    S.hatchK = Math.min(1, S.hatchK + dt / 2.4); const k = S.hatchK;
    const drop = Math.min(1, k / 0.18) * 0.08, slide = Math.max(0, Math.min(1, (k - 0.18) / 0.82)), e = slide * slide * (3 - 2 * slide);
    for (const d of collar.doors) { d.position.y = -0.42 - drop; d.position.x = d.userData.s * e * (HATCH * 2 + 0.25); }
    if (k > 0.18 && !S.hatchSlid) { S.hatchSlid = true; snd('door'); }
  }
  if (collar.warn) { const on2 = S.hatchOpen && S.hatchK < 1 && Math.sin(clock * 14) > 0; for (const m of collar.warn) m.material.emissiveIntensity = on2 ? 5 : 0.3; }
  // the screen: what it says changes if the launcher turns up (Admin) or goes
  if (S.p.y > -1) { const hg = hasGrapple(), fl = nowS() < collar.flashUntil; if (hg !== collar.shownHG || fl !== collar.shownFl) drawCollarScreen(S.hatchOpen); }
}
/* ---------------- what crosses the shaft ---------------- */
// Each obstacle: obj (a Group, no scale: its collision shape is in its own frame), col: { box: [hx, hy, hz] } or { plate: th, holes: [[x, z, r]...] },
// y (for culling), tick(t) (moves it), hurt (damage just for touching it: things that move), laser: { on() }.
const OBS = [];
const LASERS = [];
function lamp(parent, x, y, z, mat = lampRed, s = 0.12) { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), mat); m.position.set(x, y, z); parent.add(m); return m; }
const TOP_LAMP = new THREE.SphereGeometry(0.17, 10, 8), TOP_POOL = new THREE.CircleGeometry(0.65, 24); TOP_POOL.rotateX(-Math.PI / 2);
const poolMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });   // the red a lamp throws on the steel round it
{
  const [c, g] = cv(64, 64), q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.4, '#666'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  poolMat.map = new THREE.CanvasTexture(c); poolMat.color.setRGB(1.1, 0.07, 0.04);
}
function beam(y, ang, o = {}) { y *= GAP_K;
  const w = o.w || 1.3, th = o.th || 0.8, half = R + 0.3, obj = new THREE.Group(); obj.position.y = y; obj.rotation.y = ang; scene.add(obj);
  const m = new THREE.Mesh(new THREE.BoxGeometry(half * 2, th, w), o.spin ? hazMat : metal); add(m, true, obj);
  if (!o.spin) { const h = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.1, w + 0.02), hazMat); h.position.y = th / 2; add(h, false, obj); }
  for (let x = -6; x <= 6; x += 3) lamp(obj, x, -th / 2 - 0.05, 0);
  // the same lamps on its top face, each with its pool of light: you come from above, and that side was lost in the dark until you were on it
  const tops = new THREE.InstancedMesh(TOP_LAMP, lampRed, 5), pools = new THREE.InstancedMesh(TOP_POOL, poolMat, 5), M = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) { tops.setMatrixAt(i, M.makeTranslation(i * 3 - 6, th / 2 + 0.08, 0)); pools.setMatrixAt(i, M.makeTranslation(i * 3 - 6, th / 2 + 0.07, 0)); }
  obj.add(tops, pools);
  const ob = { obj, y, col: { box: [half, th / 2, w / 2] }, hurt: o.spin ? 16 : 0, a0: ang, spin: o.spin || 0 };
  if (o.spin) ob.tick = (t) => { obj.rotation.y = ob.a0 + ob.spin * t; };
  OBS.push(ob); return ob;
}
function rotor(y, arms, spin, a0 = 0) { y *= GAP_K;   // arms from a hub in the middle to the wall, turning
  const obj = new THREE.Group(); obj.position.y = y; scene.add(obj);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.2, 16), darkMetal); add(hub, true, obj);
  const list = [];
  for (let i = 0; i < arms; i++) {
    const g = new THREE.Group(); g.rotation.y = i / arms * Math.PI * 2; obj.add(g);
    const m = new THREE.Mesh(new THREE.BoxGeometry(R - 0.6, 0.7, 1.1), hazMat); m.position.x = (R - 0.6) / 2 + 0.3; add(m, true, g);
    lamp(g, R - 1, -0.4, 0);
    const ob = { obj: g, y, col: { box: [(R - 0.6) / 2, 0.35, 0.55], off: (R - 0.6) / 2 + 0.3 }, hurt: 18 }; OBS.push(ob); list.push(ob);
  }
  OBS.push({ obj, y, col: { box: [0.9, 0.6, 0.9] }, hurt: 0, tick: (t) => { obj.rotation.y = a0 + spin * t; } });
  return list;
}
const HOLE_GROW = 0.6;   // every green-ringed hole is this much wider in radius than its number below (user 2026-12-19: bigger holes)
function plate(y, holes, o = {}) { y *= GAP_K;
  holes = holes.map(([x, z, r]) => [x, z, r + HOLE_GROW]);
  const th = o.th || 0.6, sh = new THREE.Shape(); sh.absarc(0, 0, R + 0.2, 0, Math.PI * 2, false);
  for (const [x, z, r] of holes) { const p = new THREE.Path(); p.absarc(x, -z, r, 0, Math.PI * 2, true); sh.holes.push(p); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false, curveSegments: 40 }); geo.rotateX(-Math.PI / 2); geo.translate(0, -th / 2, 0);
  const obj = new THREE.Group(); obj.position.y = y; scene.add(obj);
  const m = new THREE.Mesh(geo, o.spin ? darkMetal : metal); add(m, true, obj);
  for (const [x, z, r] of holes) {   // a green ring of light round every hole: the way through
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 40), lampGreen); ring.rotation.x = Math.PI / 2; ring.position.set(x, th / 2 + 0.02, z); obj.add(ring);
    const ring2 = ring.clone(); ring2.position.y = -th / 2 - 0.02; obj.add(ring2);
  }
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; lamp(obj, Math.sin(a) * (R - 0.6), -th / 2 - 0.08, Math.cos(a) * (R - 0.6)); }
  const ob = { obj, y, col: { plate: th, holes }, hurt: 0, spin: o.spin || 0, a0: o.a0 || 0 };
  if (o.spin) ob.tick = (t) => { obj.rotation.y = ob.a0 + ob.spin * t; };
  OBS.push(ob); return ob;
}
const LASER_COLLAR = new THREE.TorusGeometry(R - 0.05, 0.22, 6, 64);
const LASER_SLOW = 1.5, LASER_WARN = 0.8;   // (user 2026-12-19: the grids flashed too fast) each on/off cycle 1.5x longer, a slower, longer warning flicker
function laser(y, ang, period, onFor, phase = 0) { y *= GAP_K;
  period *= LASER_SLOW; onFor *= LASER_SLOW; phase *= LASER_SLOW;   // a grid of red lines all the way across: on, off, and a flicker just before it comes on
  const obj = new THREE.Group(); obj.position.y = y; obj.rotation.y = ang; scene.add(obj);
  const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff1a10, emissiveIntensity: 4, transparent: true, opacity: 1, depthWrite: false });
  const n = 23, geo = new THREE.CylinderGeometry(0.035, 0.035, 1, 5); geo.rotateZ(Math.PI / 2);
  const inst = new THREE.InstancedMesh(geo, mat, n); const M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const z = -R + (i + 0.5) * (2 * R / n), half = Math.sqrt(Math.max(0.01, R * R - z * z)); M.makeScale(half * 2, 1, 1); M.setPosition(0, 0, z); inst.setMatrixAt(i, M); }
  obj.add(inst);
  // the emitter collar all round the wall, where the lines start and end (each line meets the wall at its own angle)
  const e = new THREE.Mesh(LASER_COLLAR, darkMetal); e.rotation.x = Math.PI / 2; obj.add(e);
  const L = { obj, y, period, onFor, phase, mat, inst, state: 0, on: false };
  L.tick = (t) => {
    const u = ((t + phase) % period + period) % period;
    L.on = u < onFor; const warn = !L.on && u > period - LASER_WARN;
    mat.opacity = L.on ? 1 : warn ? (Math.sin(t * 16) > 0 ? 0.5 : 0.05) : 0.04; mat.emissiveIntensity = L.on ? 4 : 1.2;
  };
  LASERS.push(L); return L;
}
function piston(y, ang, period, phase, reach = 6.6) { y *= GAP_K;   // a block that slams out of the wall and back
  const obj = new THREE.Group(); scene.add(obj); obj.rotation.y = ang - Math.PI / 2;
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 3), hazMat); add(m, true, obj);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 2.6), darkMetal); obj.add(face);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.6, 3.6), darkMetal); housing.position.copy(at(ang, R - 0.2, y)); housing.rotation.y = ang - Math.PI / 2; add(housing);
  lamp(housing, -0.35, 1.9, 0, lampRed, 0.16);
  const ob = { obj, y, col: { box: [0.5, 1.5, 1.5] }, hurt: 22 };
  ob.tick = (t) => {
    const u = ((t + phase) % period + period) % period / period;
    const out = u < 0.12 ? u / 0.12 : u < 0.5 ? 1 : u < 0.8 ? 1 - (u - 0.5) / 0.3 : 0;   // fast out, hold, slow back, rest
    const L = 0.3 + (reach - 0.3) * out;
    obj.position.copy(at(ang, R - L / 2, y)); ob.col.box[0] = L / 2; m.scale.x = L; face.position.x = -L / 2;
  };
  OBS.push(ob); return ob;
}
const CHECKS = [];   // rings of amber light: start again here
function deck(y) { y *= GAP_K;
  const r = new THREE.Mesh(new THREE.TorusGeometry(R - 0.12, 0.12, 8, 72), cpMat.clone()); r.rotation.x = Math.PI / 2; r.position.y = y; add(r, false);
  CHECKS.push({ y, ring: r });
}
// the course, top to bottom
// (spaced so that at full speed, about 32 m/s, there are two seconds or more between one thing and the next)
beam(-60, 0);
beam(-135, 0.6); beam(-135.01, 0.6 + Math.PI / 2, { th: 0.78 });
plate(-210, [[4.5, 0, 2.6], [-2.25, 3.9, 2.6], [-2.25, -3.9, 2.6]]);
plate(-285, [[-4.6, 1.5, 2.5]]);
laser(-360, 0.3, 3.4, 1.7, 0);
beam(-435, 0, { spin: 0.55 });
deck(-500);
plate(-565, [[5, 0, 2.4], [-5, 0, 2.4]], { spin: 0.45 });
plate(-635, [[0, 5, 2.4], [0, -5, 2.4]], { spin: -0.45 });
beam(-705, 0.0); beam(-760, 1.05); beam(-815, 2.1); beam(-870, 0.52);
laser(-945, 0.8, 2.8, 1.3, 0.6);
plate(-965, [[0, 0, 2.3]]);
beam(-1040, 0, { spin: 0.95 }); beam(-1052, Math.PI / 2, { spin: -0.95 });
plate(-1125, [[3.2, 3.2, 1.9]]);
deck(-1190);
piston(-1260, 0, 2.6, 0); piston(-1260, Math.PI, 2.6, 0);
piston(-1320, Math.PI / 2, 2.6, 1.3); piston(-1320, -Math.PI / 2, 2.6, 1.3);
laser(-1390, 1.2, 2.4, 1.1, 0.2);
plate(-1410, [[5.2, 0, 2.4]], { spin: 0.9 });
for (let i = 0; i < 4; i++) piston(-1490, i * Math.PI / 2 + 0.4, 3.0, i * 0.75, 6.2);
rotor(-1570, 3, 1.1);
laser(-1650, 0, 2.2, 1.0, 0); laser(-1660, Math.PI / 2, 2.2, 1.0, 1.1);
plate(-1740, [[-4, -4, 2.3], [4, 4, 2.3]], { spin: -0.6 });
deck(-1790);

// the slowing field at the bottom: rings of blue light that pulse
const brakeRings = [];
for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(R - 0.3, 0.1, 6, 64), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x4aa8ff, emissiveIntensity: 2 })); m.rotation.x = Math.PI / 2; m.position.y = -FLOOR + 6 + i * 9; scene.add(m); brakeRings.push(m); }

/* ---------------- the broadcast room ---------------- */
const room = {};
{
  const F = -FLOOR;
  // the screens: every patient, broadcasting
  const [c, g] = cv(1024, 512); room.scr = { c, g, t: new THREE.CanvasTexture(c), off: 0 }; room.scr.t.colorSpace = THREE.SRGBColorSpace;
  const bank = new THREE.Group(); bank.position.copy(at(AC, R - 0.5, F)); bank.rotation.y = AC + Math.PI; scene.add(bank);
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 0.8), darkMetal); base.position.y = 0.45; add(base, true, bank);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.9, 0.3), metal); fr.position.set(0, 1.95, -0.15); add(fr, true, bank);
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 1.7), new THREE.MeshBasicMaterial({ map: room.scr.t })); sc.position.set(0, 1.95, 0.02); bank.add(sc); room.scrMat = sc.material;
  room.bank = bank;
  // the fuse panel: four fuses in a row, each with its lamp
  const panel = new THREE.Group(); panel.position.copy(at(AF, R - 0.3, F)); panel.rotation.y = AF + Math.PI; scene.add(panel);
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 0.4), darkMetal); box.position.set(0, 1.55, 0); add(box, true, panel);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), new THREE.MeshBasicMaterial({ map: labelTex('BROADCAST  S-0417', 512, 64, '#ffcf6a'), transparent: true })); lab.position.set(0, 2.15, 0.21); panel.add(lab);
  room.fuses = [];
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5, f = new THREE.Group(); f.position.set(x, 1.45, 0.2); panel.add(f);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), metal); sock.rotation.x = Math.PI / 2; f.add(sock);
    const fuse = new THREE.Group(); f.add(fuse);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 14), new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: 0.35, metalness: 0.2, emissive: 0xff6a20, emissiveIntensity: 0.25 })); tube.rotation.x = Math.PI / 2; tube.position.z = 0.18; fuse.add(tube);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.5 })); grip.position.z = 0.36; fuse.add(grip);
    const led = lamp(f, 0, 0.32, 0.02, lampRed.clone(), 0.03); led.material.emissiveIntensity = 1.6;
    room.fuses.push({ g: f, fuse, tube, grip, led, out: false, t: 0, world: new V3() });
  }
  room.panel = panel;
  const pl = new THREE.PointLight(0xffb070, 6, 5, 1.3); pl.position.set(0, 2.4, 1.1); panel.add(pl); room.panelLight = pl;
  const bl = new THREE.PointLight(0x7dffb0, 4, 6, 1.3); bl.position.set(0, 2.6, 1.4); bank.add(bl); room.bankLight = bl;
  // the door: slides up into the wall
  const door = new THREE.Group(); door.position.copy(at(AD, R - 0.1, F)); door.rotation.y = AD + Math.PI; scene.add(door);
  const dm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.8, 0.25), hazMat); dm.position.y = 1.4; add(dm, true, door);
  const dw = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.05), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xff2a1a, emissiveIntensity: 0.4 })); dw.position.set(0, 2.2, 0.14); door.add(dw);
  room.door = door; room.doorMesh = dm; room.doorT = 0;
  // the platform outside, and its edge lights
  const plat = new THREE.Group(); plat.position.copy(at(AD, R, F)); plat.rotation.y = AD; scene.add(plat); room.plat = plat;
  const pm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 5), metal); pm.position.set(0, -0.15, 2.5); add(pm, true, plat);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 5), cpMat); e.position.set(s * 1.27, 0.02, 2.5); plat.add(e); }
  // the light in the room
  room.light = new THREE.PointLight(0xcfe0ff, 12, 22, 1.2); room.light.position.set(0, F + 4.2, 0); scene.add(room.light);
}
// Each fuse pulled takes some of the room's light with it: its lamps, the screens, the rings and strips up the shaft. The fuse panel keeps its
// own lamp. With the last one the red light comes on in full (goRed), as it always did.
room.dim = 1;
function dimTick(dt) {
  const want = S.done ? 1 : 1 - S.pulled * 0.24; if (room.dim === want) return;
  room.dim += (want - room.dim) * Math.min(1, dt * 6); if (Math.abs(room.dim - want) < 0.004) room.dim = want;
  const k = room.dim;
  room.light.intensity = (S.done ? 16 : 12) * k; room.bankLight.intensity = 4 * k; room.scrMat.color.setScalar(k); below.intensity = 40 * k;
  ringMat.emissiveIntensity = 1.4 * k; stripMat.emissiveIntensity = 0.8 * k; for (const b of brakeRings) b.material.emissiveIntensity = 2 * k;
}
/* ---------------- the pod, parked at the end of the platform outside the broadcast room (user, 2026-12-14) ---------------- */
// After the fuses the door opens on the pod that brought you, waiting beside the platform with its hatch open: walk in, E, and you fly on.
const exitPod = { g: null, hatch: null, board: 0, on: false };
{
  const g = new THREE.Group(); g.position.set(0, 1.25, 6.9); room.plat.add(g); exitPod.g = g;
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.8, 28, 1, true), hullMat); sk.rotation.x = Math.PI / 2; g.add(sk);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 2.8, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.6, metalness: 0.5, side: THREE.BackSide })); inner.rotation.x = Math.PI / 2; g.add(inner);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hullMat); nose.rotation.x = Math.PI / 2; nose.position.z = 1.4; g.add(nose);
  const noseIn = new THREE.Mesh(nose.geometry, inner.material); noseIn.rotation.x = Math.PI / 2; noseIn.position.z = 1.4; noseIn.scale.setScalar(0.95); g.add(noseIn);   // (its inside, seen through the hatch)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.07, 8, 40), hazMat); rim.position.z = -1.4; g.add(rim);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.03, 6, 40), lampGreen); ring.position.z = -1.42; g.add(ring); exitPod.ring = ring;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.6), darkMetal); seat.position.set(0, -0.62, 0.6); g.add(seat);
  const seatB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.14), darkMetal); seatB.position.set(0, -0.1, 0.95); g.add(seatB);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 2.8), darkMetal); fl.position.set(0, -1.21, 0); g.add(fl);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 2.2), hullMat); f.position.set(s * 1.3, -0.9, 0.2); f.rotation.z = s * 0.5; g.add(f); }
  const pl = new THREE.PointLight(0x7dffb0, 2.2, 5, 1.6); pl.position.set(0, 0.3, 0); g.add(pl);
  const ol = new THREE.PointLight(0xdbe6ff, 5, 9, 1.4); ol.position.set(0, 2.4, -1.2); g.add(ol);
  // the step from the platform's end into the hatch
  const st = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 1.4), metal); st.position.set(0, -0.06, 5.6); room.plat.add(st);
  g.visible = false;
}
const exitPodHatch = () => exitPod.g.localToWorld(new V3(0, -0.3, -1.0));
function boardPod() {
  if (exitPod.on) return; exitPod.on = true; exitPod.board = 0; snd('clunk'); obj(null); letGo(false); S.v.set(0, 0, 0);
  const seatW = exitPod.g.localToWorld(new V3(0, -1.25, 0.55));
  exitPod.from = S.p.clone(); exitPod.to = seatW; exitPod.yaw0 = S.yaw;
  const out = exitPod.g.localToWorld(new V3(0, 0, -3)).sub(seatW); exitPod.yaw1 = Math.atan2(-out.x, -out.z);   // sit facing out of the hatch
  try { window.dispatchEvent(new CustomEvent('scf:relay-board')); } catch (e) {}
}
function boardTick(dt) {
  if (!exitPod.on) { if (room.doorT > 0.3) exitPod.g.visible = true; if (exitPod.ring) exitPod.ring.material.emissiveIntensity = 1 + Math.sin(clock * 4) * 0.8; return; }
  exitPod.board += dt; const t = exitPod.board, k = clamp(t / 1.6, 0, 1), e = k * k * (3 - 2 * k);
  S.p.lerpVectors(exitPod.from, exitPod.to, e); let d = exitPod.yaw1 - exitPod.yaw0; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  S.yaw = exitPod.yaw0 + d * e; S.pitch += (-0.04 - S.pitch) * Math.min(1, dt * 3); ARR.sit = e;
  SH.set(clamp((t - 1.8) / 0.7, 0, 1));
  if (t > 1.8 && !exitPod.shutSnd) { exitPod.shutSnd = true; snd('door'); }
  if (t > 2.6 && !exitPod.left) { exitPod.left = true; snd('clunk'); afterBoard(); }
}
// once you are in (user, 2026-12-14; since 2026-12-17 only after Earthfall has played, see toEarthfall): the shutters open again out in space, halfway between the relay and the Moon Station, and you fly
// the pod on from there (js/podflight.js). On the Moon Station page that is the same page: the relay stops, the Moon takes over
// (window.__moon.flyFromRelay); opened as satellite.html it goes to moonstation.html?podmid.
// (user, 2026-12-17) The first time, the pod does not give you the stick: it goes on AUTOPILOT and Earthfall plays (js/earthfall.js, on its
// own page earthfall.html: seen from the pod's seat, the Earth is hit, space goes red, the station is broken open; it ends on the grass of
// the level-select hall, hub.html#wake). Kept in the save before the page is left: 'scene' = 'earthfall' (so Continue plays it again if you
// quit in the middle). When it has played, js/earthfall.js saves 'earthfall' = true (from then on the Moon Station is red and broken every
// time you come back, js/moonstation.js, and this does not play again: boarding here flies you back by hand as before) and 'scene' = 'hub'. The breach and the fuses were saved when the last fuse came out.
// satellite.html?noearthfall (or moonstation.html?noearthfall) keeps the old hand flight, for testing.
function toEarthfall() {
  live = false; S.phase = 'gone'; S.went = true; keys.clear(); letGo(false); obj(null);
  HP.show(false); hud.style.opacity = '0'; pause.style.display = 'none'; try { window.Equip && window.Equip.prompt(null); } catch (e) {}
  SAVE.set('scene', 'earthfall');
  try { window.dispatchEvent(new CustomEvent('scf:earthfall')); } catch (e) {}
  setTimeout(() => { (window.scfGo ? window.scfGo('earthfall.html#relay', { bg: '#000' }) : (location.href = 'earthfall.html#relay')); }, 300);
}
function afterBoard() {
  if (window.SCF_SAT && typeof window.SCF_SAT.onBoard === 'function') { window.SCF_SAT.onBoard(); return; }
  if (!SAVE.get('earthfall') && !/[?&]noearthfall(&|=|$)/.test(location.search)) { toEarthfall(); return; }
  if (EMBED && window.__moon && typeof window.__moon.flyFromRelay === 'function') { leaveToMoon(); return; }
  S.phase = 'gone'; S.went = true; SAVE.set('scene', 'moon');
  setTimeout(() => { (window.scfGo ? window.scfGo('moonstation.html?podmid', { bg: '#000' }) : (location.href = 'moonstation.html?podmid')); }, 300);
}
function leaveToMoon() {
  live = false; keys.clear(); letGo(false); obj(null); if (ac) ac.suspend().catch(() => {});   // (its hum and its wind stay here)
  HP.show(false); hud.style.opacity = '0'; pause.style.display = 'none'; try { window.Equip && window.Equip.prompt(null); } catch (e) {}
  canvas.style.display = 'none'; if (EMBED.moonCanvas) EMBED.moonCanvas.style.display = 'block';
  if (window.SCF_SAT) window.SCF_SAT.entered = false;
  SAVE.set('scene', 'moon');
  window.__moon.flyFromRelay();
}

let scrolled = 0;
function drawScreens(dt, lost) {
  const { g, t } = room.scr; scrolled += dt * 26;
  g.fillStyle = '#020a05'; g.fillRect(0, 0, 1024, 512); g.font = '22px monospace';
  const lineH = 26, first = Math.floor(scrolled / lineH);
  for (let i = -1; i < 22; i++) {
    const n = first + i, y = i * lineH - (scrolled % lineH) + 30;
    if (y < 8 || y > 500) continue;
    if (i === 9) continue;   // your line is held still in the middle (drawn below)
    const id = 'S-' + String((n * 7919 + 13) % 9973).padStart(4, '0'), st = 40 + (n * 37) % 59;
    g.fillStyle = '#2fae63'; g.fillText(id + '   STAMP ' + st + '%   BROADCASTING', 24, y);
    g.fillStyle = '#1d6e40'; g.fillText('POD ' + String(n % 4096).padStart(4, '0') + '  TOWER ' + (n % 211), 660, y);
  }
  const y = 9 * lineH + 30;
  g.fillStyle = lost ? 'rgba(120,0,0,.6)' : 'rgba(40,255,140,.12)'; g.fillRect(0, y - 22, 1024, 30);
  g.fillStyle = lost ? '#ff4a3a' : '#7dffb0'; g.font = 'bold 24px monospace';
  g.fillText(lost ? 'S-0417   SIGNAL LOST' : 'S-0417   STAMP 71%   BROADCASTING', 24, y);
  g.fillStyle = 'rgba(0,0,0,.28)'; for (let yy = 0; yy < 512; yy += 3) g.fillRect(0, yy, 1024, 1);
  t.needsUpdate = true;
}

/* ---------------- outside: the Moon Station's own space, round RELAY 0417 ---------------- */
// (user, 2026-12-14: no red Moon out there; the parkour happens inside the relay, so its window and the door at the bottom show the very
// space of the Moon Station page, reused as it is, not drawn again.) img/relay_sky/relay_*.jpg are six square views of moonstation.html
// itself, taken from the relay's place with the relay hidden, along the relay's own axes (which are this level's axes), 90 degrees each,
// in the order and turn of a CubeCamera's six faces. Here they are hung on a box round your eyes, each face exactly where it was seen,
// so nothing of the picture is changed (no light, fog or tone mapping of this scene on it).
const SKY_RED = window.SCF_RUIN ? window.SCF_RUIN() : (!/[?&]nored(&|=|$)/.test(location.search) && (/[?&]red(&|=|$)/.test(location.search) || !!SAVE.get('earthfall')));   // (2026-12-18: until THE KERNEL is beaten, js/save.js SCF_RUIN)
const sky = { box: new THREE.Group() };
{
  const cc = new THREE.CubeCamera(1, 10, new THREE.WebGLCubeRenderTarget(4)); cc.coordinateSystem = THREE.WebGLCoordinateSystem; cc.updateCoordinateSystem();
  const D = 700, L = new THREE.TextureLoader(), names = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  cc.children.forEach((ch, i) => {
    // (after Earthfall, save key 'earthfall', or with ?red: the same six views taken again from the red, broken station: img/relay_sky_red/)
    const t = L.load((SKY_RED ? 'img/relay_sky_red/relay_' : 'img/relay_sky/relay_') + names[i] + '.jpg'); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(D * 2.004, D * 2.004), new THREE.ShaderMaterial({ uniforms: { map: { value: t }, expo: { value: renderer.toneMappingExposure } }, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // (this scene's last step tone maps the frame (ACES, js/three OutputPass): undone here, so what reaches the screen is the picture as taken)
      fragmentShader: `uniform sampler2D map; uniform float expo; varying vec2 vUv;
        const mat3 AIN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
        const mat3 AOUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
        vec3 unfit(vec3 y){ y = clamp(y, 0.0, 0.985); vec3 A = 1.0 - 0.983729 * y, B = 0.0245786 - 0.4329510 * y, C = -(0.000090537 + 0.238081 * y);
          return (-B + sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A); }
        void main(){ vec3 c = texture2D(map, vUv).rgb;   // (decoded to linear: what the tone map put out)
          vec3 x = inverse(AIN) * unfit(inverse(AOUT) * c); gl_FragColor = vec4(max(x, 0.0) * 0.6 / expo, 1.0); }` }));
    m.quaternion.copy(ch.quaternion); m.position.set(0, 0, -D).applyQuaternion(ch.quaternion); m.renderOrder = -10; m.frustumCulled = false;
    sky.box.add(m);
  });
  sky.box.renderOrder = -10; scene.add(sky.box);
  sky.red = 0;
}
function setRed(k) { sky.red = k; }   // (the Moon outside no longer turns red: user, 2026-12-14; the room still goes red inside)

setRed(0);

/* ---------------- light ---------------- */
scene.add(new THREE.HemisphereLight(0x8fa6c8, 0x1a1410, 0.35));
const carry = new THREE.PointLight(0xdbe6ff, 60, 34, 1.3); scene.add(carry);   // the light that goes down with you (your suit lamp)
const below = new THREE.PointLight(0x9fc4ff, 40, 60, 1.2); scene.add(below);    // and one well under you, so what is coming is lit

/* ---------------- post: bloom, then the screen effects (glitch, red, black, white) ---------------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.4, 0.9); composer.addPass(bloom);
composer.addPass(new OutputPass());
const fx = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uG: { value: 0 }, uHurt: { value: 0 }, uBlack: { value: 1 }, uWhite: { value: 0 }, uSpeed: { value: 0 }, uRedAmb: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uG, uHurt, uBlack, uWhite, uSpeed, uRedAmb; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; float row = floor(uv.y * 48.0);
      uv.x += (h(vec2(row, floor(uT * 30.0))) - 0.5) * 0.05 * uG * step(0.6, h(vec2(row, floor(uT * 12.0))));
      vec2 cc = uv - 0.5; uv -= cc * uSpeed * 0.012;   // a little zoom pull at speed
      vec4 c = texture2D(tDiffuse, uv);
      float g = dot(c.rgb, vec3(0.3, 0.59, 0.11)); c.rgb = mix(c.rgb, vec3(g * 0.8 + 0.08), uG * 0.85);
      vec2 cell = floor(vUv * vec2(16.0, 9.0)); float blk = step(1.0 - 0.16 * uG, h(cell + floor(uT * 9.0)));
      vec2 ch = floor(vUv * vec2(160.0, 90.0)); float chk = mod(ch.x + ch.y, 2.0);
      c.rgb = mix(c.rgb, mix(vec3(1.0, 0.0, 1.0), vec3(0.0), chk), blk * uG);
      float v = length(cc); c.rgb *= 1.0 - smoothstep(0.35, 0.85, v) * (0.35 + uSpeed * 0.35);
      c.rgb = mix(c.rgb, vec3(0.6, 0.0, 0.0), smoothstep(0.25, 0.8, v) * uHurt);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.25, 0.45, 0.4), uRedAmb);
      c.rgb = mix(c.rgb, vec3(0.0), uBlack); c.rgb = mix(c.rgb, vec3(1.0), uWhite);
      gl_FragColor = vec4(c.rgb, 1.0);
    }`,
});
composer.addPass(fx);
function resize() { renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

/* ---------------- the HUD: health, depth, pause ---------------- */
const HP = createHPBar();
const hud = document.createElement('div');
hud.style.cssText = "position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:7;pointer-events:none;user-select:none;font:400 12px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:.32em;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9);opacity:0;transition:opacity .4s;text-align:center";
document.body.appendChild(hud);
const pause = document.createElement('div');
pause.style.cssText = "position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;pointer-events:none;font:400 15px/1 'Times New Roman',Georgia,serif;letter-spacing:.3em;color:#e8dcd8;text-shadow:0 0 6px #000;background:rgba(0,0,0,.35)";
pause.textContent = 'CLICK TO CONTINUE'; document.body.appendChild(pause);
const obj = (t, s) => { try { if (window.SCF_OBJ) window.SCF_OBJ(t, s); } catch (e) {} };
const say = (t, s) => { try { if (window.Equip) window.Equip.say(t, s); } catch (e) {} };

// the grapple launcher is how you get down here. It is not handed out here (user, 2026-12-14): without it the hatch stays shut, the screen
// says so, and a Tips box points to the cinema (it is on the BACKSTAGE workbench). With it, it is put in your hand.
function grappleReady() {
  const E = window.Equip; if (!E || !E.has('grapple')) return false;
  if (E.sel() !== 'grapple') { if (E.setRight) E.setRight('grapple'); else for (let i = 0; i < 8 && E.sel() !== 'grapple'; i++) E.cycle(1); }
  return true;
}
let tipAt = -99;
function missingGrapple() {
  snd('buzz'); collar.flashUntil = nowS() + 2.2; drawCollarScreen(false); collar.jig = 0.5;
  say('Missing item', 2.2);
  if (nowS() - tipAt > 8) { tipAt = nowS(); setTimeout(() => { try { window.SCF_OBJ && window.SCF_OBJ.tip && window.SCF_OBJ.tip('Tips', ['Check cinema for missing item'], 6500); } catch (e) {} }, 1300); }
}

/* ---------------- sound ---------------- */
let ac = null, wind = null, master = null;   // (the volume in Settings is already on every sound of the page: js/settings.js)
function audio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
    master = ac.createGain(); master.connect(ac.destination);
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = 0.6;
    const gn = ac.createGain(); gn.gain.value = 0; src.connect(bp); bp.connect(gn); gn.connect(master); src.start();
    wind = { gn, bp };
    const hum = ac.createOscillator(), hg = ac.createGain(); hum.type = 'sawtooth'; hum.frequency.value = 52; hg.gain.value = 0.012; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; hum.connect(lp); lp.connect(hg); hg.connect(master); hum.start();
  } catch (e) { ac = null; }
}
function snd(kind, vol = 1) {
  if (!ac) return; try {
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(master);
    const env = (a, d) => { g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.start(t); o.stop(t + d + 0.02); };
    if (kind === 'fire') { o.type = 'sawtooth'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.18); env(0.05, 0.2); }
    else if (kind === 'bite') { o.type = 'square'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.1); env(0.08, 0.14); }
    else if (kind === 'let') { o.type = 'triangle'; o.frequency.setValueAtTime(500, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.08); env(0.04, 0.1); }
    else if (kind === 'thud') { o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25); env(0.35, 0.3); }
    else if (kind === 'zap') { o.type = 'square'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.2); env(0.08, 0.22); }
    else if (kind === 'chime') { o.type = 'sine'; o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(990, t + 0.12); env(0.06, 0.6); }
    else if (kind === 'clunk') { o.type = 'square'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18); env(0.2, 0.25); }
    else if (kind === 'alarm') { o.type = 'square'; for (let i = 0; i < 6; i++) o.frequency.setValueAtTime(i % 2 ? 440 : 330, t + i * 0.35); g.gain.setValueAtTime(0.05, t); g.gain.setValueAtTime(0.05, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1); o.start(t); o.stop(t + 2.15); }
    else if (kind === 'tick') { o.type = 'square'; o.frequency.value = 3200; env(0.012 * vol, 0.025); }
    else if (kind === 'pick') { o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(780, t + 0.15); env(0.05, 0.25); }
    else if (kind === 'buzz') { o.type = 'square'; o.frequency.setValueAtTime(110, t); o.frequency.setValueAtTime(92, t + 0.16); env(0.07, 0.42); }
    else if (kind === 'hiss') { const n = ac.createBufferSource(), len = ac.sampleRate * 1.4 | 0, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / 3000) * (1 - i / len); n.buffer = b; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200; n.connect(hp); hp.connect(g); g.gain.value = 0.09; n.start(t); o.disconnect(); }
    else if (kind === 'door') { o.type = 'sawtooth'; o.frequency.setValueAtTime(60, t); o.frequency.linearRampToValueAtTime(90, t + 1.6); env(0.06, 1.7); }
    else { o.type = 'sine'; o.frequency.value = 300; env(0.03, 0.1); }
  } catch (e) { /* sound is optional */ }
}

/* ---------------- state ---------------- */
const S = {
  p: new V3(0, 0, 2.6), v: new V3(), yaw: 0, pitch: -0.1, ground: true, hp: 100, inv: 0, hurt: 0,
  phase: 'collar',          // collar, fall, room, out, gone
  hatch: 0, hatchOpen: false, check: { y: 0, collar: true }, dead: 0, t: 0, black: 1, white: 0, glitch: 0, redAmb: 0,
  pulled: 0, done: false, fov: 72, hintRope: false, hatchK: 0, hatchSlid: false,
};
// arriving: 'pod' (from the dock, seated, shutters shut) or standing in the airlock
const ARR = { mode: null, t: 0, sit: 0, lock: false };
const SH = makeShutter(THREE); camera.add(SH.g);
const H = { phase: null, obj: null, local: new V3(), world: new V3(), len: 0, out: 0, dist: 0 };   // the rope
const keys = new Set();
const sens = () => { try { return (window.SCF_SETTINGS && +window.SCF_SETTINGS.get('sens')) || 1; } catch (e) { return 1; } };
const locked = () => document.pointerLockElement === canvas;
let started = false;
const inHand = (id) => !!window.Equip && window.Equip.sel() === id;

/* ---------------- input ---------------- */
canvas.addEventListener('click', () => { audio(); if (!locked()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } });
addEventListener('mousemove', (e) => {
  if (!live || !locked() || S.dead > 0) return; const k = 0.0022 * sens();
  if (S.turn && (Math.abs(e.movementX) > 2 || Math.abs(e.movementY) > 2)) S.turn = null;
  if (watch.insp) { if (watch.insp.mode === 'look') { watch.insp.ry += e.movementX * k * 1.6; watch.insp.rx = clamp(watch.insp.rx + e.movementY * k * 1.6, -1.4, 1.4); } return; }
  S.yaw -= e.movementX * k; S.pitch = clamp(S.pitch - e.movementY * k, -1.52, 1.52);
});
addEventListener('keydown', (e) => {
  if (!live || (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) return;
  keys.add(e.code);
  if (watch.insp) { if (e.code === 'KeyE') takeWatch(); return; }
  if (e.code === 'Space') { if (H.phase) { letGo(true); } else if (S.ground && S.dead <= 0) { S.v.y = JUMP; S.ground = false; } }
  if (e.code === 'KeyE') interact();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// the hook (taken before js/grapple.js sees the click, see satellite.html)
window.__SATHOOK = (e) => {
  if (!live) return false;
  if (watch.insp && locked()) return true;
  if (!locked() || !inHand('grapple') || S.dead > 0 || S.phase === 'gone') return false;
  if (e.button === 0) { if (!H.phase) fire(); return true; }
  if (e.button === 2) { if (H.phase) letGo(true); return true; }
  return false;
};


/* ---------------- the pocket watch: on a stand in the middle of the broadcast room ---------------- */
// The watch you carry into the last fight (js/finalboss.js: its time stop, R, needs it; save key watch, item 'watch' in js/equip.js).
// Look at it, E: it comes up to your eyes and turns as you move the mouse (as things do in the hospital); E again and it is yours.
const WATCH_ICON = '<circle cx="20" cy="23" r="12"/><path d="M20 11V8M17 6h6"/><path d="M20 23v-7M20 23l5 3"/><path d="M20 13.5v1.5M29.5 23H28M20 32.5V31M10.5 23H12" opacity=".6"/>';
if (window.Equip) window.Equip.define('watch', { name: 'Pocket watch', icon: WATCH_ICON });
const hasWatch = () => !!(SAVE.get('watch') || (window.Equip && (window.Equip.found || window.Equip.has)('watch')));   // taken off the stand (not Admin's)
function watchDial() {
  const [c, g] = cv(256, 256); g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.strokeStyle = '#2a2318'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r0 = i % 5 ? 104 : 96; g.lineWidth = i % 5 ? 1.5 : 4; g.beginPath(); g.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0); g.lineTo(128 + Math.sin(a) * 111, 128 - Math.cos(a) * 111); g.stroke(); }
  g.fillStyle = '#2a2318'; g.font = 'bold 28px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [['XII', 0], ['III', 3], ['VI', 6], ['IX', 9]].forEach(([t, h]) => { const a = h / 12 * Math.PI * 2; g.fillText(t, 128 + Math.sin(a) * 76, 128 - Math.cos(a) * 76); });
  g.font = '11px Georgia,serif'; g.fillText('S-0417', 128, 168);
  g.strokeStyle = '#2a2318'; g.beginPath(); g.arc(128, 92, 14, 0, 7); g.lineWidth = 1; g.stroke();   // the little seconds dial
  g.fillStyle = '#2a2318'; g.beginPath(); g.arc(128, 128, 6, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function watchHands(T, W, R, z) {   // real hands (user 2026-12-16): they run on from 4:17, the second hand ticking, and stand still while time is stopped (js/watch.js)
  const C = window.SCF_WCLK || (window.SCF_WCLK = { t: (4 * 60 + 17) * 60, at: 0, step() { const now = performance.now() / 1000; if (this.at && now > this.at && !(window.SCF_WATCH && window.SCF_WATCH.frozen && window.SCF_WATCH.frozen())) this.t += Math.min(0.1, now - this.at); this.at = now; return this.t; } });
  const ink = new T.MeshStandardMaterial({ color: 0x2a2318, roughness: 0.5, metalness: 0.2 }), red = new T.MeshStandardMaterial({ color: 0x9a1c12, roughness: 0.5 });
  const mk = (len, w, m, back) => { const p = new T.Group(); p.position.z = z; const h = new T.Mesh(new T.BoxGeometry(w, len + back, 0.0006), m); h.position.y = (len - back) / 2; p.add(h); W.add(p); return p; };
  const hr = mk(R * 0.41, R * 0.05, ink, R * 0.06), mn = mk(R * 0.64, R * 0.032, ink, R * 0.08), sc = mk(R * 0.78, R * 0.012, red, R * 0.16);
  const cap = new T.Mesh(new T.CylinderGeometry(R * 0.055, R * 0.055, 0.0014, 16), ink); cap.rotation.x = Math.PI / 2; cap.position.z = z + 0.0005; W.add(cap);
  cap.onBeforeRender = () => { const t = C.step(), TAU = Math.PI * 2; sc.rotation.z = -(Math.floor(t) % 60) / 60 * TAU; mn.rotation.z = -(t / 60 % 60) / 60 * TAU; hr.rotation.z = -(t / 3600 % 12) / 12 * TAU; };
}
const watch = { g: new THREE.Group(), stand: null, taken: false, insp: null };
{
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a94e, roughness: 0.28, metalness: 1, emissive: 0x3a2508, emissiveIntensity: 0.12 });
  const W = watch.g, R0 = 0.05;
  const caseM = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, 0.016, 48), gold); caseM.rotation.x = Math.PI / 2; W.add(caseM);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(R0 - 0.002, 0.0045, 10, 48), gold); bezel.position.z = 0.008; W.add(bezel);
  const back = bezel.clone(); back.position.z = -0.008; W.add(back);
  const face = new THREE.Mesh(new THREE.CircleGeometry(R0 - 0.005, 48), new THREE.MeshStandardMaterial({ map: watchDial(), roughness: 0.5, metalness: 0, emissive: 0x332c20, emissiveIntensity: 0.25 })); face.position.z = 0.0085; W.add(face); watchHands(THREE, W, R0 - 0.005, 0.0093);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(R0 - 0.004, 32, 8, 0, Math.PI * 2, 0, 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.02, metalness: 0.3, depthWrite: false }));
  glass.rotation.x = Math.PI / 2; glass.scale.set(1, 0.45, 1); W.add(glass);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.014, 12), gold); stem.position.y = R0 + 0.006; W.add(stem);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 16), gold); crown.position.y = R0 + 0.016; W.add(crown);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 8, 24), gold); bow.position.y = R0 + 0.034; W.add(bow);
  // a short chain, falling away from the bow
  for (let i = 0; i < 14; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0016, 6, 12), gold); l.position.set(0.006 * Math.sin(i * 0.5), R0 + 0.055 + i * 0.0095, -0.004 * i * i * 0.05); l.rotation.y = i % 2 ? Math.PI / 2 : 0; W.add(l); }
  W.userData.parts = [caseM, face];
  // the stand: a short black column with a warm light over it, in the middle of the landing ring
  const F = -FLOOR, stand = new THREE.Group(); stand.position.set(0, F, 0); scene.add(stand);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.95, 24), darkMetal); col.position.y = 0.475; add(col, true, stand);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 24), metal); top.position.y = 0.97; stand.add(top);
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.012, 6, 40), cpMat); glowRing.rotation.x = Math.PI / 2; glowRing.position.y = 0.995; stand.add(glowRing);
  const spot = new THREE.PointLight(0xffd59a, 1.6, 3.5, 1.5); spot.position.set(0, 1.9, 0); stand.add(spot);
  W.position.set(0, 1.003, 0.02); W.rotation.set(-Math.PI / 2 + 0.12, 0, 0.5); stand.add(W);
  watch.stand = stand;
  const standBox = new THREE.Group(); standBox.position.set(0, F + 0.5, 0); scene.add(standBox);
  OBS.push({ obj: standBox, y: F + 0.5, col: { box: [0.3, 0.5, 0.3] }, hurt: 0 });
}
// the words under it while you look (the hospital's way of showing a thing, in this game's HUD look)
const inspEl = document.createElement('div');
inspEl.style.cssText = "position:fixed;left:50%;bottom:9%;transform:translateX(-50%);z-index:9;width:min(620px,86vw);text-align:center;pointer-events:none;user-select:none;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9);opacity:0;transition:opacity .3s";
inspEl.innerHTML = "<div style=\"font:400 22px/1 'Times New Roman',Georgia,serif;letter-spacing:.24em;text-transform:uppercase\">Pocket watch</div>"
  + "<div style=\"margin:10px 0 14px;font:400 14px/1.5 'Segoe UI',system-ui,sans-serif;letter-spacing:.06em;opacity:.85\">Gold, still warm. It ticks, and its hands run on from 4:17.</div>"
  + "<div style=\"display:flex;gap:22px;justify-content:center;font:400 12px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:.1em\"><span><kbd style=\"display:inline-block;margin-right:7px;padding:3px 6px;border:1px solid rgba(255,230,220,.6);background:rgba(10,8,10,.55);color:#fff;font:600 11px/1 'Segoe UI',system-ui,sans-serif\">E</kbd>Take</span><span style=\"opacity:.55\">Move the mouse to turn it</span></div>";
document.body.appendChild(inspEl);
let tickT = 0; const TICK_FAR = 26;   // how far off you can hear it (metres)
// a dark veil behind it while you look, so it reads against the bright room
const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, fog: false }));
veil.position.set(0, 0, -0.4); veil.renderOrder = 1; veil.visible = false; camera.add(veil);
function watchTick(dt) {
  const I = watch.insp;
  const want = I && I.mode !== 'take' ? 0.6 : 0; veil.material.opacity += (want - veil.material.opacity) * Math.min(1, dt * 6); veil.visible = veil.material.opacity > 0.01;
  if (!I) {
    // on its stand it ticks as it does in your hand, faint from up the shaft, plain once you are beside it
    if (watch.taken || S.phase === 'gone' || S.p.y > -FLOOR + TICK_FAR) return;
    tickT -= dt; if (tickT > 0) return; tickT = 0.5;
    const d = Math.hypot(S.p.x, S.p.y + FLOOR, S.p.z), k = 1 - d / TICK_FAR; if (k > 0) snd('tick', 2.4 * k * k);
    return;
  }
  I.k = Math.min(1, I.k + dt / (I.mode === 'take' ? 0.45 : 0.6));
  const e = I.k * I.k * (3 - 2 * I.k);
  if (I.mode === 'fly') {
    watch.g.position.lerpVectors(I.from, I.to, e); watch.g.quaternion.slerpQuaternions(I.q0, I.q1, e);
    if (I.k >= 1) { I.mode = 'look'; I.k = 0; inspEl.style.opacity = '1'; }
  } else if (I.mode === 'look') {
    watch.g.quaternion.setFromEuler(new THREE.Euler(I.rx, I.ry, 0));
    tickT -= dt; if (tickT <= 0) { tickT = 0.5; snd('tick'); }
  } else if (I.mode === 'take') {
    watch.g.position.lerpVectors(I.to, I.away, e); watch.g.scale.setScalar(1 - e * 0.8);
    if (I.k >= 1) { watch.g.visible = false; watch.insp = null; }
  }
}
function lookAtWatch() {
  if (watch.taken || watch.insp) return;
  letGo(false); S.v.set(0, 0, 0);
  camera.updateMatrixWorld(); camera.attach(watch.g);   // from here on it moves with your eyes
  const q1 = new THREE.Quaternion();
  watch.insp = { mode: 'fly', k: 0, from: watch.g.position.clone(), to: new V3(0, -0.005, -0.22), away: new V3(0.32, -0.3, -0.5), q0: watch.g.quaternion.clone(), q1, rx: 0.15, ry: -0.25 };
  q1.setFromEuler(new THREE.Euler(0.15, -0.25, 0));
  snd('pick'); if (window.Equip) window.Equip.prompt(null);
}
function takeWatch() {
  const I = watch.insp; if (!I || I.mode !== 'look') return;
  I.mode = 'take'; I.k = 0; I.to = watch.g.position.clone(); inspEl.style.opacity = '0'; watch.taken = true;
  SAVE.set('watch', true);
  if (window.Equip) { window.Equip.define('watch', { name: 'Pocket watch', icon: WATCH_ICON }); window.Equip.add('watch', { quiet: true }); }   // (it was just looked at, above)
  snd('chime');
}
if (hasWatch()) { watch.taken = true; watch.g.visible = false; }

/* ---------------- the hook ---------------- */
const rc = new THREE.Raycaster(); const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 5, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.8 }));
ropeMesh.geometry.translate(0, 0.5, 0); ropeMesh.geometry.rotateX(Math.PI / 2); ropeMesh.visible = false; ropeMesh.frustumCulled = false; scene.add(ropeMesh);
const hookMesh = new THREE.Group(); { const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), metal); c.rotation.x = Math.PI / 2; hookMesh.add(c); for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), metal); p.position.set(Math.cos(i * 2.1) * 0.06, Math.sin(i * 2.1) * 0.06, 0.07); p.rotation.set(Math.sin(i * 2.1) * 0.7, -Math.cos(i * 2.1) * 0.7, 0); hookMesh.add(p); } }
hookMesh.visible = false; scene.add(hookMesh);
const eye = () => new V3(S.p.x, S.p.y + EYE, S.p.z);
const centre = () => new V3(S.p.x, S.p.y + HH, S.p.z);
function fire() {
  camera.updateMatrixWorld(); rc.setFromCamera(new THREE.Vector2(0, 0), camera); rc.near = 0.1; rc.far = REACH;
  const hits = rc.intersectObjects(hookables, false); snd('fire');
  const h = hits.find((x) => x.object.visible);
  if (!h) { H.phase = 'miss'; H.out = 0; H.world.copy(rc.ray.direction).multiplyScalar(REACH * 0.6).add(eye()); H.dist = REACH * 0.6; return; }
  H.phase = 'fly'; H.out = 0; H.dist = h.distance; H.obj = h.object; H.obj.updateMatrixWorld(); H.local.copy(h.point); H.obj.worldToLocal(H.local); H.world.copy(h.point);
}
function letGo(keep) {
  if (H.phase === 'on' && keep) { S.v.multiplyScalar(1.08); S.v.y += 1.5; snd('let'); }
  H.phase = null; H.obj = null; ropeMesh.visible = false; hookMesh.visible = false;
}
function hand() {   // the launcher's point in your hand, where js/inspect.js draws it (SCF_INSPECT.tip, on the screen)
  const tp = window.SCF_INSPECT && window.SCF_INSPECT.tip;
  if (!tp) return camera.localToWorld(new V3(0.22, -0.26, -0.45));
  camera.updateMatrixWorld(); const eye = camera.getWorldPosition(new V3());
  return eye.clone().addScaledVector(new V3(tp.x / innerWidth * 2 - 1, 1 - tp.y / innerHeight * 2, 0.5).unproject(camera).sub(eye).normalize(), 0.45);
}
function ropeTick(dt) {
  if (!H.phase) return;
  if (!inHand('grapple')) { letGo(false); return; }
  if (H.obj) { H.obj.updateMatrixWorld(); H.world.copy(H.local); H.obj.localToWorld(H.world); }
  if (H.phase === 'miss') { H.out += SHOOT * dt; if (H.out >= H.dist) { letGo(false); snd('x'); } }
  else if (H.phase === 'fly') { H.out += SHOOT * dt; if (H.out >= H.dist) { H.phase = 'on'; H.len = centre().distanceTo(H.world); snd('bite'); if (!S.hintRope && S.phase === 'fall') { S.hintRope = true; say('Hold on to slow down. Let go to drop.', 3); } } }
  else if (H.phase === 'on') { H.len = Math.max(ROPE_MIN, H.len - REEL * dt); }
}
function ropeConstrain() {
  if (H.phase !== 'on') return;
  const c = centre(), d = c.clone().sub(H.world), L = d.length();
  if (L > H.len && L > 1e-4) {
    d.multiplyScalar(1 / L); const np = H.world.clone().addScaledVector(d, H.len); S.p.set(np.x, np.y - HH, np.z);
    const vn = S.v.dot(d); if (vn > 0) S.v.addScaledVector(d, -vn);
  }
}
function ropeDraw() {
  if (!H.phase) return;
  const a = hand(); let b;
  if (H.phase === 'on') b = H.world.clone(); else { const k = Math.min(1, H.out / Math.max(0.01, H.dist)); b = a.clone().lerp(H.world, k); }
  const d = b.clone().sub(a), L = d.length(); if (L < 0.01) return;
  ropeMesh.visible = true; ropeMesh.position.copy(a); ropeMesh.scale.set(1, 1, L); ropeMesh.lookAt(b);
  if (!hookMesh.userData.pix && window.SCF_PIXCURSOR) {   // the hook is the launcher's own look (js/pixcursor.js): the arrow pointer in 3D pixels, point first
    hookMesh.clear(); const pc = window.SCF_PIXCURSOR.build(THREE, { s: 0.022, glow: 0x555555 }); pc.rotation.set(0, Math.PI, 0.6); hookMesh.add(pc); hookMesh.userData.pix = true;
  }
  hookMesh.visible = true; hookMesh.position.copy(b); hookMesh.lookAt(b.clone().add(d));
  hookMesh.scale.setScalar(hookMesh.userData.pix ? Math.max(0.25, Math.min(6, camera.position.distanceTo(b) / 4)) : 1);   // (small as it leaves your hand)
  if (window.SCF_GRAPPLE && !window.SCF_GRAPPLE.ext) window.SCF_GRAPPLE.ext = () => !!H.phase;   // the hand is empty while it is out (js/inspect.js)
}

/* ---------------- collisions ---------------- */
const tmp = new V3(), tq = new THREE.Quaternion();
function hit(n, pen, ob) {
  S.p.addScaledVector(n, pen);
  const vn = S.v.dot(n);
  if (vn < 0) {
    const impact = -vn; S.v.addScaledVector(n, -vn);
    if (n.y > 0.6) { S.ground = true; S.gMove = !!(ob && ob.tick); }
    let dmg = impact > 11 ? (impact - 11) * 1.7 : 0;
    if (ob && ob.hurt) dmg = Math.max(dmg, ob.hurt);
    if (impact > 6) snd('thud');
    if (dmg > 0) damage(dmg, n);
  } else if (ob && ob.hurt) damage(ob.hurt, n);
}
function damage(d, n) {
  if (S.inv > 0 || S.dead > 0) return;
  if (window.SCF_WATCH && window.SCF_WATCH.inv()) return;   // rewinding (the pocket watch): nothing touches you
  S.inv = 0.7; S.hurt = 1;
  if (n) { S.v.x += n.x * 5; S.v.z += n.z * 5; if (n.y < -0.5) S.v.y = Math.min(S.v.y, -3); }
  if (window.SCF_INFHP && window.SCF_INFHP()) return;
  if (window.SCF_STORY && window.SCF_STORY()) d = 5;   // Story difficulty: a knock or a fall takes 5
  S.hp -= d; S.since = 0; if (S.hp <= 0) { S.hp = 0; die(); }
}
function collideObs() {
  const c = centre();
  for (const ob of OBS) {
    if (Math.abs(ob.y - c.y) > 14) continue;
    ob.obj.updateMatrixWorld(); tmp.copy(c); ob.obj.worldToLocal(tmp);
    if (ob.col.off) tmp.x -= ob.col.off;   // rotor arms: the box is offset from the arm's pivot
    ob.obj.getWorldQuaternion(tq);
    if (ob.col.box) {
      const [hx, hy, hz] = ob.col.box, px = hx + BR - Math.abs(tmp.x), py = hy + HH - Math.abs(tmp.y), pz = hz + BR - Math.abs(tmp.z);
      if (px <= 0 || py <= 0 || pz <= 0) continue;
      let n;
      if (py <= px && py <= pz) n = new V3(0, Math.sign(tmp.y) || 1, 0); else if (px <= pz) n = new V3(Math.sign(tmp.x) || 1, 0, 0).applyQuaternion(tq); else n = new V3(0, 0, Math.sign(tmp.z) || 1).applyQuaternion(tq);
      hit(n, Math.min(px, py, pz), ob); c.copy(centre());
    } else if (ob.col.plate !== undefined) {
      const th = ob.col.plate; if (Math.abs(tmp.y) >= th / 2 + HH) continue;
      let inHole = null, dd = 0;
      for (const hl of ob.col.holes) { const d = Math.hypot(tmp.x - hl[0], tmp.z - hl[1]); if (d < hl[2]) { inHole = hl; dd = d; break; } }
      if (inHole) {
        const lim = inHole[2] - BR - 0.04; if (dd <= lim) continue;
        const nl = new V3(inHole[0] - tmp.x, 0, inHole[1] - tmp.z).normalize().applyQuaternion(tq); hit(nl, dd - lim, null); c.copy(centre()); continue;
      }
      const pen = th / 2 + HH - Math.abs(tmp.y); hit(new V3(0, Math.sign(tmp.y) || 1, 0), pen, ob); c.copy(centre());
    }
  }
  // the hatch's doors, while shut
  if (!(S.hatchOpen && S.hatchK > 0.62) && Math.abs(c.y + 0.3) < HH + 0.15 && Math.hypot(c.x, c.z) < HATCH + 0.2) { hit(new V3(0, Math.sign(c.y + 0.3) || 1, 0), HH + 0.15 - Math.abs(c.y + 0.3), null); }
  // the collar's roof plate (the shaft's ceiling, with the hatch hole)
  {
    const cy = c.y + 0.15, r = Math.hypot(c.x, c.z);
    if (Math.abs(cy) < 0.15 + HH && r < R + 0.5) {
      if (r < HATCH) { const lim = HATCH - BR - 0.04; if (r > lim && Math.abs(cy) < 0.15 + HH - 0.25) hit(new V3(-c.x / r, 0, -c.z / r), r - lim, null); }
      else hit(new V3(0, Math.sign(cy) || 1, 0), 0.15 + HH - Math.abs(cy), null);
    }
  }
}
function inDoor(x, z) { const a = Math.atan2(x, z); let d = a - AD; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d) < ADW - 0.035; }
function walls() {
  const c = centre(), r = Math.hypot(c.x, c.z);
  if (c.y > 0.1) {   // in the collar, or on the way in to it: slide along whatever is in the way
    if (!walkable(S.p.x, S.p.z)) {
      if (walkable(S.p.x, S.okZ)) { S.p.z = S.okZ; S.v.z = 0; } else if (walkable(S.okX, S.p.z)) { S.p.x = S.okX; S.v.x = 0; } else { S.p.x = S.okX; S.p.z = S.okZ; S.v.x = S.v.z = 0; }
    }
    S.okX = S.p.x; S.okZ = S.p.z;
    const top = ceilingAt(S.p.x, S.p.z); if (S.p.y + EYE + 0.15 > top) { S.p.y = top - EYE - 0.15; if (S.v.y > 0) S.v.y = 0; }
    return;
  }
  S.okX = S.p.x; S.okZ = S.p.z;
  const doorOpen = room.doorT > 0.85, nearFloor = S.p.y < -FLOOR + 2.6;
  if (doorOpen && nearFloor && (inDoor(c.x, c.z) || r > R + 0.2)) {
    // through the door and out on the platform: its sides are open (you can fall off them), only the hull behind is solid
    if (r > R - BR && !inDoor(c.x, c.z) && r < R + 0.6) { const lim = R + 0.6; S.p.x *= lim / r; S.p.z *= lim / r; }
    return;
  }
  const lim = R - BR; if (r > lim) { S.p.x *= lim / r; S.p.z *= lim / r; const n = new V3(-c.x / r, 0, -c.z / r), vn = S.v.dot(n); if (vn < 0) S.v.addScaledVector(n, -vn); }
}
function floorCheck() {
  // the way in: corridor, airlock, pod floors (the collar's own floor is the roof plate, in collideObs)
  if (S.p.y < 0 && S.p.y > -0.6 && S.p.x * S.p.x + S.p.z * S.p.z > (CR - 0.6) * (CR - 0.6) && S.p.z > 0) { S.p.y = 0; if (S.v.y < 0) S.v.y = 0; S.ground = true; return; }
  const F = -FLOOR, r = Math.hypot(S.p.x, S.p.z);
  if (r <= R + 0.05) { if (S.p.y < F) { const impact = -S.v.y; S.p.y = F; if (S.v.y < 0) S.v.y = 0; S.ground = true; if (impact > 6) snd('thud'); if (impact > 13) damage((impact - 13) * 1.7, null); } return; }
  // on the platform outside: in the door's line, out to R + 5
  const lx = S.p.x * Math.cos(AD) - S.p.z * Math.sin(AD), lz = S.p.x * Math.sin(AD) + S.p.z * Math.cos(AD);
  if (Math.abs(lx) < 1.3 && lz < R + 5 && S.p.y < F && S.p.y > F - 0.6) { S.p.y = F; if (S.v.y < 0) S.v.y = 0; S.ground = true; }
}

/* ---------------- dying, starting again ---------------- */
function die() { S.dead = 1.6; letGo(false); snd('thud'); try { window.SCF_OBJ && window.SCF_OBJ.hold(true); } catch (e) {} }
function respawn() {
  S.hp = 100; S.inv = 1; S.v.set(0, 0, 0); letGo(false);
  if (S.check.collar) { S.p.set(0, 0, 2.6); S.yaw = 0; S.pitch = -0.1; }
  else { S.p.set(0, S.check.y - 3, 0); S.pitch = -0.9; }
  try { window.SCF_OBJ && window.SCF_OBJ.hold(false); } catch (e) {}
}

/* ---------------- E: the hatch, the fuses ---------------- */
function lookingAt(p, rad, reach) {
  const e = eye(), cp = Math.cos(S.pitch), d = new V3(-Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp);
  const to = p.clone().sub(e), along = to.dot(d); if (along < 0 || along > reach) return false;
  return to.addScaledVector(d, -along).length() < rad;
}
function target() {
  if (S.phase === 'collar' && !S.hatchOpen) { const p = collar.lever.getWorldPosition(new V3()); if (lookingAt(p, 0.6, 2.6)) return { kind: 'hatch', p }; }
  if (S.phase === 'room' || S.phase === 'fall') {
    if (!watch.taken && !watch.insp) { const wp = watch.g.getWorldPosition(new V3()); if (lookingAt(wp, 0.3, 2.6)) return { kind: 'watch', p: wp }; }
    for (const f of room.fuses) { if (f.out) continue; f.grip.getWorldPosition(f.world); if (lookingAt(f.world, 0.22, 2.4)) return { kind: 'fuse', f, p: f.world.clone() }; }
    if (S.done && room.doorT > 0.85 && !exitPod.on && exitPod.g.visible) { const hp = exitPodHatch(); if (lookingAt(hp, 1.1, 3.4)) return { kind: 'pod', p: hp }; }
  }
  return null;
}
function interact() {
  if (S.dead > 0 || !started) return; const t = target(); if (!t) return;
  if (t.kind === 'hatch') { if (hasGrapple() || !NEED_GRAPPLE) { grappleReady(); openHatch(); } else missingGrapple(); }
  if (t.kind === 'fuse') pullFuse(t.f);
  if (t.kind === 'watch') lookAtWatch();
  if (t.kind === 'pod') boardPod();
}
function openHatch(now) {
  if (now) { S.hatchK = 1; S.hatchSlid = true; for (const d of collar.doors) d.position.x = d.userData.s * (HATCH * 2 + 0.25); }
  S.hatchOpen = true; snd('clunk'); snd('door'); drawCollarScreen(true); collar.lever.rotation.x = 0.8;
  obj('Go down the shaft'); S.phase = 'fall';
}
function pullFuse(f) {
  f.out = true; f.t = 0; S.pulled++; snd('clunk'); snd('zap'); S.glitch = 1;
  f.led.material.emissiveIntensity = 0; f.tube.material.emissiveIntensity = 0;
  setRed(S.pulled / 4);
  const left = 4 - S.pulled;
  if (left > 0) { obj('Pull the fuses', left + ' left'); return; }
  // the last one: the line goes, the room goes red, the door opens (the fuse is not an item any more, user 2026-12-16)
  S.done = true; snd('alarm');
  try { const B = BREACH(); if (B) B.set('sat'); else SAVE.set('breachSat', true); } catch (e) { SAVE.set('breachSat', true); }
  SAVE.set('relayFuse', true);
  try { window.SCF_OBJ && window.SCF_OBJ.done(); } catch (e) {}
  setTimeout(() => { snd('door'); room.opening = true; }, 1600);
  setTimeout(() => obj('Get in the pod'), 3200);
}
function goRed() {
  room.light.color.setHex(0xff3322); room.light.intensity = 16;
  ringMat.emissive.setHex(0xff3a2a); stripMat.emissive.setHex(0xff2a1a); for (const b of brakeRings) b.material.emissive.setHex(0xff3a2a);
  scene.fog.color.setHex(0x1a0605); carry.color.setHex(0xffb0a0); below.color.setHex(0xff6050);
}

/* ---------------- checkpoints, the slowing field ---------------- */
function checkpoints() {
  for (const c of CHECKS) {
    if (!c.passed && S.p.y < c.y - 1) { c.passed = true; S.check = { y: c.y, collar: false }; snd('chime'); c.ring.material.emissiveIntensity = 6; setTimeout(() => { c.ring.material.emissiveIntensity = 2.6; }, 500); }
  }
}

/* ---------------- one frame ---------------- */
let last = -1, clock = 0, obClock = 0;   // obClock: the obstacles' own time, which the pocket watch can stop
// the pocket watch (js/watch.js): its time stop holds the rotors, pistons, spinning plates and laser grids where they are (a grid that is on stays on);
// with the watch in hand (mouse wheel) left click stops them, right click runs you back up the shaft 3 s (the rope lets go). Not while looking at the watch, dead, or on the way out.
function joinWatch() { if (window.SCF_WATCH) window.SCF_WATCH.join({ stop: true,
  snap: () => [S.p.x, S.p.y, S.p.z],
  load(a) { S.p.set(a[0], a[1], a[2]); S.v.set(0, 0, 0); },
  onRewind() { letGo(false); },
  canUse: () => live && started && !watch.insp && !(S.dead > 0) && !S.turn && S.phase !== 'gone' && !exitPod.on && !ARR.lock,
}); }
// Admin settings: Noclip / Free fly (js/save.js SCF_FLY), three times your running speed: through walls, plates and red light, with no rope.
// Not in the pod's seat or on the way out. Going past the shut hatch opens it, so the shaft and the room work as always.
function flyTick(dt) {
  if (ARR.lock || S.phase === 'gone' || !window.SCF_FLY || !window.SCF_FLY(S.p, S.yaw, S.pitch, dt, S.v, RUN * 3)) return false;
  S.ground = false; S.gMove = false; S.turn = null; if (H.phase) letGo(false);
  if (walkable(S.p.x, S.p.z)) { S.okX = S.p.x; S.okZ = S.p.z; }   // (where the walls put you back if it is switched off outside them)
  if (!S.hatchOpen && S.p.y < -3) { grappleReady(); openHatch(); }
  return true;
}
function moveTick(dt) {
  // moving: walk on what is under you, steer in the air
  const fw = new V3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), rt = new V3(Math.cos(S.yaw), 0, -Math.sin(S.yaw)), wish = new V3();
  if (keys.has('KeyW')) wish.add(fw); if (keys.has('KeyS')) wish.sub(fw); if (keys.has('KeyD')) wish.add(rt); if (keys.has('KeyA')) wish.sub(rt);
  if (wish.lengthSq() > 0) wish.normalize();
  if (ARR.lock) wish.set(0, 0, 0);
  if (S.ground) {
    const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK, k = Math.min(1, dt * 12);
    S.v.x = lerp(S.v.x, wish.x * sp, k); S.v.z = lerp(S.v.z, wish.z * sp, k);
  } else {
    const hv = new V3(S.v.x, 0, S.v.z), along = hv.dot(wish);
    if (along < AIR_MAX) S.v.addScaledVector(wish, AIR_ACC * dt);
    if (!H.phase || H.phase !== 'on') { S.v.x *= 1 - dt * 0.35; S.v.z *= 1 - dt * 0.35; }
  }
  S.v.y -= GRAV * dt; if (S.v.y < -TERM) S.v.y = -TERM;
  // the slowing field at the bottom
  if (S.p.y < -FLOOR + BRAKE && S.v.y < -4) { S.v.y += (-4 - S.v.y) * Math.min(1, dt * 2.6); }
  ropeTick(dt);
  // move in short steps (you can be falling at 30 m/s)
  const n = Math.max(1, Math.ceil(S.v.length() * dt / 0.3));
  S.ground = false; S.gMove = false;
  for (let i = 0; i < n; i++) { S.p.addScaledVector(S.v, dt / n); collideObs(); walls(); floorCheck(); }
  ropeConstrain(); walls();
  // red light: hurts while it is on (it does not stop you)
  const cy = S.p.y + HH;
  for (const L of LASERS) if (L.on && Math.abs(L.y - cy) < HH + 0.05) { if (S.inv <= 0) { snd('zap'); } damage(20, null); }
}
function step(dt) {
  clock += dt; S.t += dt;
  if (!(window.SCF_WATCH && window.SCF_WATCH.frozen())) obClock += dt;
  for (const ob of OBS) if (ob.tick) ob.tick(obClock);
  for (const L of LASERS) L.tick(obClock);
  S.since = (S.since || 0) + dt; if (S.dead <= 0 && window.SCF_STORY_REGEN) S.hp = window.SCF_STORY_REGEN(S.hp, 100, S.since, dt);   // Story difficulty: health comes back
  S.inv = Math.max(0, S.inv - dt); S.hurt = Math.max(0, S.hurt - dt * 1.8); S.glitch = Math.max(0, S.glitch - dt * 1.6);
  watchTick(dt);
  if (window.SCF_WATCH && window.SCF_WATCH.frame(dt)) return;   // (being carried back by the watch: no walking, no falling)
  if (S.turn) {   // on landing the head turns to the fuse panel (the screens are beside it); any mouse movement and it is yours again
    S.turn.t += dt; let d = S.turn.yaw - S.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    const k = Math.min(1, dt * 3); S.yaw += d * k; S.pitch += (-0.04 - S.pitch) * k; if (S.turn.t > 1.4) S.turn = null;
  }
  if (watch.insp || (window.SCF_INSPECT && window.SCF_INSPECT.busy())) return;   // (a thing held up close: no walking, no falling)
  dockTick(dt); arrTick(dt); boardTick(dt);
  if (exitPod.on) return;   // (getting into the pod: it moves you)
  if (collar.jig > 0) { collar.jig = Math.max(0, collar.jig - dt); collar.lever.rotation.x = Math.sin(collar.jig * 40) * 0.25 * collar.jig; }
  if (S.dead > 0) { S.dead -= dt; S.black = Math.min(1, S.black + dt * 2); if (S.dead <= 0) respawn(); return; }
  if (S.phase !== 'gone') S.black = Math.max(0, S.black - dt * 1.2);

  const flown = flyTick(dt); if (!flown) moveTick(dt);
  checkpoints(); footTick();

  // where the story is
  if (S.phase === 'fall' && S.p.y < -FLOOR + 3 && (S.ground || (flown && S.p.y > -FLOOR - 0.5 && Math.hypot(S.p.x, S.p.z) < R))) { S.phase = 'room'; obj(S.done ? 'Get in the pod' : 'Pull the fuses', S.done ? undefined : (4 - S.pulled) + ' left'); if (!S.done) { say('Four fuses. Pull them.', 3); const pp = room.panel.getWorldPosition(new V3()); if (!flown) S.turn = { yaw: Math.atan2(-(pp.x - S.p.x), -(pp.z - S.p.z)), t: 0 }; } }
  if (room.opening && room.doorT < 1) { room.doorT = Math.min(1, room.doorT + dt / 1.8); room.door.position.y = -FLOOR + room.doorT * 2.9; }
  if (S.done && S.redAmb < 1) { S.redAmb = Math.min(1, S.redAmb + dt * 0.6); if (!S.wentRed) { S.wentRed = true; goRed(); } }
  if (S.phase !== 'gone' && !flown && S.p.y < -FLOOR - 2.5) leave();
  if (S.phase === 'gone') { S.white = Math.min(1, S.white + dt * 0.55); if (S.white >= 1 && !S.went) { S.went = true; afterBoard(); } }   // (user 2026-12-19: walking off the platform instead of boarding went to the old stair void, so Earthfall never played and nothing turned red; now it goes where the pod goes)
  dimTick(dt);
  // fuses sliding out
  for (const f of room.fuses) if (!f.out) f.led.material.emissiveIntensity = Math.sin(clock * 6) > 0 ? 3 : 0.4;
  for (const f of room.fuses) if (f.out && f.t < 1) { f.t = Math.min(1, f.t + dt * 3); f.fuse.position.z = f.t * 0.28; f.fuse.rotation.x = f.t * 0.25; }
}
// the pod arrival: shutters shut, a clunk, they slide open on the airlock; you get up out of the seat
function arrTick(dt) {
  if (ARR.mode !== 'pod') return;
  ARR.t += dt; const t = ARR.t, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  if (t > 0.35 && !ARR.c1) { ARR.c1 = true; snd('clunk'); snd('hiss'); }
  SH.set(1 - sm((t - 0.7) / 1.0));
  if (t > 1.9) ARR.sit = 1 - sm((t - 1.9) / 0.9);
  if (t > 2.3 && ARR.lock) ARR.lock = false;
  if (t > 3) { ARR.mode = 'done'; ARR.sit = 0; SH.set(0); }
}
function startAt() {
  if (ARR.mode === 'pod') { S.p.set(0, 0, POD_Z); S.yaw = 0; S.pitch = -0.04; ARR.sit = 1; ARR.lock = true; SH.set(1); S.black = 0; }
  else { S.p.set(0, 0, AZ1 - 1.5); S.yaw = 0; S.pitch = -0.05; dock.auto = true; }
  S.okX = S.p.x; S.okZ = S.p.z; FOOT.copy(S.p);
}
function leave() { S.phase = 'gone'; obj(null); letGo(false); snd('door'); }

function render(dt) {
  // camera: eyes, a shake when hurt, wider view at speed
  const sp = Math.max(0, -S.v.y) / TERM;
  S.fov = lerp(S.fov, 72 + sp * 14, Math.min(1, dt * 3)); camera.fov = S.fov; camera.updateProjectionMatrix();
  const sh = S.hurt * 0.04 + sp * 0.006;
  camera.position.set(S.p.x + (Math.random() - 0.5) * sh, S.p.y + EYE - ARR.sit * 0.55 + (Math.random() - 0.5) * sh, S.p.z);
  camera.rotation.set(S.pitch, S.yaw, 0);
  camera.updateMatrixWorld();
  sky.box.position.copy(camera.position);   // (the far space stays far)
  carry.position.set(S.p.x * 0.6, S.p.y + (S.p.y > -1 ? 1.2 : 2.2), S.p.z * 0.6); carry.intensity = S.p.y < -FLOOR + 8 ? 12 * (0.4 + 0.6 * room.dim) : 30; below.position.set(S.p.x * 0.5, Math.max(-FLOOR + 3, S.p.y - 26), S.p.z * 0.5);
  ropeDraw();
  if (S.p.y < -FLOOR + 60) drawScreens(dt, S.done);
  fx.uniforms.uT.value = clock; fx.uniforms.uG.value = S.glitch; fx.uniforms.uHurt.value = Math.max(S.hurt, S.hp < 30 && !(window.SCF_INFHP && window.SCF_INFHP()) ? 0.35 + Math.sin(clock * 5) * 0.1 : 0);
  fx.uniforms.uBlack.value = S.black; fx.uniforms.uWhite.value = S.white; fx.uniforms.uSpeed.value = sp; const inRoom = clamp((R + 0.5 - Math.hypot(S.p.x, S.p.z)) / 1.5, 0, 1); fx.uniforms.uRedAmb.value = S.redAmb * 0.35 * inRoom;
  bloom.strength = S.p.y < -FLOOR + 6 ? lerp(0.12, 0.55, inRoom) : 0.55;   // (out on the platform the room's glow does not wash over the space)
  if (wind) { wind.gn.gain.value = lerp(wind.gn.gain.value, 0.02 + sp * sp * 0.5 + (S.phase === 'gone' ? 0.4 : 0), Math.min(1, dt * 4)); wind.bp.frequency.value = 300 + sp * 900; }
  // the HUD
  HP.update(dt, S.hp, 100); HP.show(S.phase !== 'gone'); HP.dim(S.dead > 0);
  const depth = Math.max(0, Math.round(-S.p.y));
  const showDepth = S.phase === 'fall' || (S.phase === 'room' && !S.done);
  hud.style.opacity = showDepth ? '1' : '0'; if (showDepth) { const t = 'RELAY 0417  ·  ' + depth + ' M'; if (hud.textContent !== t) hud.textContent = t; }
  const tg = started && S.dead <= 0 && !watch.insp ? target() : null;
  if (window.Equip) { if (tg) { const q = tg.p.clone().project(camera); window.Equip.prompt((q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight); } else window.Equip.prompt(null); }
  if (!shown) { shown = true; drawAll(scene, () => composer.render(dt)); } else composer.render(dt);
}

// every shader built before the first picture, also those for when the pod's own lamps come on outside the room (js/firstlook.js)
let warm = false, shown = false;
const warming = prepare(renderer, scene, camera, [() => { const v = exitPod.g.visible; exitPod.g.visible = !v; return () => { exitPod.g.visible = v; }; }]).then(() => { warm = true; });
function frame(now) {
  if (!live) return;   // (back out in the pod on the Moon Station page: the relay stops until you dock again)
  requestAnimationFrame(frame);
  if (!warm && window.SCF_LOADING && window.SCF_LOADING.active) return;   // (still building the shaders)
  if (last < 0) last = now; const dt = clamp((now - last) / 1000, 0, 1 / 20); last = now;
  const loading = !!(window.SCF_LOADING && window.SCF_LOADING.active);
  const menu = !!(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen());
  const paused = loading || menu || (!TEST && started && !locked() && S.phase !== 'gone');
  pause.style.display = !loading && !menu && started && !TEST && !locked() && S.phase !== 'gone' ? 'flex' : 'none';
  if (!started && !loading) { started = true; grappleReady(); startAt(); obj(relayDone() ? 'Go down the shaft' : 'Open the hatch'); if (relayDone()) { openHatch(true); } SAVE.set('scene', 'satellite'); if (ARR.mode !== 'pod') resumeAt(); }
  if (!paused) step(dt);
  if (!live) return;   // (just flown off in the pod: nothing more of the relay is drawn)
  render(paused ? 0 : dt);
}

/* ---------------- coming back after the breach: the fuses are out, the Moon is red ---------------- */
if (relayDone()) {
  for (const f of room.fuses) { f.out = true; f.t = 1; f.fuse.position.z = 0.28; f.fuse.rotation.x = 0.25; f.led.material.emissiveIntensity = 0; f.tube.material.emissiveIntensity = 0; }
  S.pulled = 4; S.done = true; setRed(1); room.opening = true; room.doorT = 1; room.door.position.y = -FLOOR + 2.9; S.redAmb = 1; S.wentRed = true; goRed();
}
function joinPage() {   // (on the Moon Station page: only from enter(), so the Moon keeps these while you fly)
  joinWatch();
  if (window.SCF_PROG) { try { window.SCF_PROG.where(() => 'moon'); } catch (e) {} }
  if (window.SCF_RESUME) window.SCF_RESUME.provide(resumeNote);
}

/* ---------------- back where you left off (js/resume.js) ---------------- */
// Noted once, as you leave the page (G book > Level select, the menu, closing the tab), never while you play. Never a spot in the air or
// on the rope: the last thing you stood on that does not move (the collar, a still beam or plate, the room's floor), copied in memory only.
// The save keeps no half-pulled fuses (relayFuse is all four), so until then the room comes back whole, and the platform outside the door
// counts only once the door is open (else you are put just inside). Falling past a ring of light without landing on anything since: that
// ring, as after dying. Coming back into the shaft or the room opens the hatch behind you.
const FOOT = new V3(0, 0, 2.6);
function footTick() { if (S.ground && !S.gMove && H.phase !== 'on' && !(S.dead > 0) && !watch.insp) FOOT.copy(S.p); }
function resumeNote() {
  if (!started || S.phase === 'gone' || S.dead > 0) return null;
  return { key: 'satellite', x: FOOT.x, y: FOOT.y, z: FOOT.z, yaw: S.yaw, pitch: S.pitch, check: S.check.collar ? 0 : S.check.y };
}
function resumeAt() {
  const got = window.SCF_RESUME && window.SCF_RESUME.take(['satellite']), r = got && got.rec, num = (v) => typeof v === 'number' && isFinite(v);
  if (!r || !num(r.x) || !num(r.y) || !num(r.z)) return;
  const p = new V3(r.x, r.y, r.z), rad = Math.hypot(p.x, p.z), fit = (lim) => { if (rad > lim) { p.x *= lim / rad; p.z *= lim / rad; } };
  const ring = num(r.check) && CHECKS.find((c) => Math.abs(c.y - r.check) < 1);
  if (ring && p.y > ring.y - 1) {   // the ring you last fell through is further down than anything you stood on
    if (!S.hatchOpen) openHatch(true);
    for (const c of CHECKS) if (c.y >= ring.y) c.passed = true;
    S.check = { y: ring.y, collar: false }; S.p.set(0, ring.y - 3, 0); S.v.set(0, 0, 0); S.ground = false; letGo(false); S.okX = S.okZ = 0; S.pitch = -0.9;
    if (num(r.yaw)) S.yaw = r.yaw;
    return;
  }
  if (p.y > -1) { p.y = 0; if (!walkable(p.x, p.z) || p.z > CZ1 - 0.5) { if (p.z > CZ1 - 0.5) p.set(0, 0, AZ1 - 1.5); else fit(CR - BR - 0.05); } else if (p.z > CR) dock.auto = true; }   // the collar, the corridor (the airlock: its door cycles again)
  else if (p.y < -FLOOR + 3) {   // the broadcast room (or the platform, once the fuses are out)
    p.y = -FLOOR;
    const onPlat = relayDone() && Math.abs(p.x) < 1.2 && p.z > 0 && p.z < R + 4.8;
    if (!onPlat) fit(R - 1);
    if (!S.hatchOpen) openHatch(true);
    S.phase = 'room'; obj(S.done ? 'Get in the pod' : 'Pull the fuses', S.done ? undefined : (4 - S.pulled) + ' left');
  } else {   // on something still in the shaft: the rings above count as passed
    fit(R - BR - 0.05); p.y += 0.02;
    if (!S.hatchOpen) openHatch(true);
    for (const c of CHECKS) if (p.y < c.y - 1) { c.passed = true; S.check = { y: c.y, collar: false }; }
  }
  S.p.copy(p); S.v.set(0, 0, 0); FOOT.copy(p); S.ground = true; letGo(false); S.okX = p.x; S.okZ = p.z;
  if (num(r.yaw)) S.yaw = r.yaw;
  if (num(r.pitch)) S.pitch = clamp(r.pitch, -1.4, 1.4);
}

// debug
window.__sat = {
  S, H, OBS, LASERS,
  go(depth) { S.p.set(0, -depth, 0); S.v.set(0, 0, 0); if (!S.hatchOpen) openHatch(true); letGo(false); },
  bottom() { S.p.set(0, -FLOOR + 0.01, 0); S.v.set(0, 0, 0); if (!S.hatchOpen) openHatch(true); },
  put(x, z, yaw, pitch) { S.p.set(x, 0, z); S.okX = x; S.okZ = z; S.v.set(0, 0, 0); if (yaw !== undefined) S.yaw = yaw; if (pitch !== undefined) S.pitch = pitch; },
  dock, ARR, SH, hasGrapple, missingGrapple, openHatch, boardPod, afterBoard, fx, bloom,
  aimAt(v) { const e = eye(), d = v.clone().sub(e); S.yaw = Math.atan2(-d.x, -d.z); S.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); },
  fuse(i) { const f = room.fuses[i]; return f.grip.getWorldPosition(new V3()); },
  target: () => { const t = target(); return t && t.kind; }, interact, V3,
  pullAll() { for (const f of room.fuses) if (!f.out) pullFuse(f); },
  watch: () => watch, takeWatch, lookAtWatch, watchPos: () => watch.g.getWorldPosition(new V3()),
  look(yaw, pitch) { S.yaw = yaw; S.pitch = pitch; },
  fire, letGo, step, keys,
};
if (!EMBED) {
  if (/[?&#]dock\b/.test(location.search + location.hash)) ARR.mode = 'pod';
  if (window.SCF_LOADING) window.SCF_LOADING.hold(warming);
  joinPage(); requestAnimationFrame(frame);
} else {
  // on the Moon Station page: built, shaders compiled out of sight, then waiting for the pod (js/podflight.js handOver)
  const SAT = window.SCF_SAT = { ready: false, entered: false };
  SAT.enter = function () {
    if (SAT.entered) return; SAT.entered = true; live = true; window.__satLive = true; keys.clear(); if (ac) audio();
    if (started) {   // docking again (after flying off in the pod): the same arrival, back in the airlock; the relay is as you left it
      Object.assign(ARR, { t: 0, c1: false, sit: 0, lock: false }); exitPod.on = false; exitPod.board = 0; exitPod.shutSnd = exitPod.left = false;
      S.v.set(0, 0, 0); S.dead = 0; S.white = 0; S.went = false; S.check = { y: 0, collar: true }; for (const c of CHECKS) c.passed = false; S.phase = S.hatchOpen ? 'fall' : 'collar';
      ARR.mode = 'pod'; startAt(); obj(S.hatchOpen ? 'Go down the shaft' : 'Open the hatch');
    }
    ARR.mode = 'pod'; canvas.style.display = 'block'; if (EMBED.moonCanvas) EMBED.moonCanvas.style.display = 'none';
    resize(); joinPage();
    try { const lk = document.pointerLockElement; if (lk && lk !== canvas) { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('scf:relay-inside')); } catch (e) {}
    last = -1; requestAnimationFrame(frame);
  };
  warming.then(() => { SAT.ready = true; });
}
