// The projection booth behind the back wall of the cinema's big hall (js/store.js builds the hall and calls buildBooth).
// From the service corridor behind the exit door at the top of the hall, a side door marked PROJECTION leads along a short passage
// into the booth: two projectors on their stands aimed through the ports, a long window over the seats and the screen, and two
// things you can use: the CHANNEL console (E: the next reel on the big screen) and an unmarked red button (E: a low roar, the same
// voice as the one in the pool hall's tunnels, every time).
// After the fourth reel the whole window, not the screen, goes to static. Then, through the same glass, from the same height,
// the pool hall seen from above: a man at the far side of the ball pit, throwing balls up at you, one after another.
// Press the button in time with his throws. Three rounds (steady, faster, long-short-short); two mistakes allowed in each.
// Lose the beat: the view tears back to static, the hall returns, the console offers a retry (from the round you lost).
// Keep it: he stops, looks up at you, and the pool hall drops to bare grey boxes (the simulation failing to compile) before the hall
// comes back. The big screen keeps that grey frame from then on (save key boothSync).
// How the view works: the pool hall is a small separate scene rendered each frame from a camera that mirrors yours through the window
// (same rotation; position mapped window-to-window and scaled), so the glass is a real window onto it. Its near side is clipped away.
// Debug: ?booth starts in the booth (store.html); window.__booth.go() / .skip() (straight to the rhythm) / .win() / .reset().
import * as THREE from 'three';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Where everything goes, in the store scene's coordinates. store.js needs this before it builds the hall's back wall (the window gap)
// and the service corridor's east wall (the door gap), and for the ceilings.
export function boothLayout(HALL, YD, DCOR) {
  const SX = (HALL.x0 + HALL.x1) / 2, ZF = HALL.z0 - 0.075;               // the screen's centre line; the booth side of the hall's back wall
  // Up where the projectors always were: the ports in the back wall are 3.6 m over the top row (store.js), so the booth's floor is
  // 2.6 m over it and the lenses look out a metre above that floor, through the glass. A stair climbs to it from the service corridor.
  const PY = YD + 3.6, BF = PY - 1.0;
  const BOOTH = { x0: SX - 6, x1: SX + 6, z0: ZF - 4.6, z1: ZF, c: BF + 3.2 };
  const WIN = { x0: SX - 4, x1: SX + 4, y0: BF + 0.12, y1: BF + 1.55 };     // low sill (you are small); the ports' height is inside it
  const DOOR = { z0: HALL.z0 - 3.0, z1: HALL.z0 - 1.8, y1: YD + 2.4 };      // in the service corridor's east wall, 2 m in from the exit door
  const PASS = { x0: DCOR.x1, x1: BOOTH.x0, z0: DOOR.z0, z1: DOOR.z1, c: BF + 2.6 };   // the stair up
  return { SX, ZF, BOOTH, WIN, DOOR, PASS, YD, PY, BF, rects: [BOOTH, PASS] };
}

export function buildBooth(C) {
  const { stage, renderer, camera, solid, solids, inR, HALL, L, player, scr, audio, save } = C;
  const YC = C.YD, YD = L.BF;   // YC: the service corridor's floor (the top row's height); YD here: the booth's floor, up by the ports
  const { SX, ZF, BOOTH, WIN, DOOR, PASS } = L;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function bx(x0, x1, y0, y1, z0, z1, mat, coll, parent = stage) {
    const m = new THREE.Mesh(boxGeo, mat); m.scale.set(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    parent.add(m); if (coll) solid(x0, x1, z0, z1, y0, y1); return m;
  }
  function cTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.userData.g = g; t.userData.cv = cv; return t; }

  /* ---------------------------------------------------------------- */
  /* the room                                                          */
  /* ---------------------------------------------------------------- */
  const BM = {
    wall: std({ color: 0x4a4b46, roughness: 0.92 }),
    wallLow: std({ color: 0x2c2d2a, roughness: 0.9 }),
    floor: std({ map: cTex(256, 256, (g, w) => { g.fillStyle = '#2e2f2b'; g.fillRect(0, 0, w, w); for (let x = 0; x < w; x += 64) for (let y = 0; y < w; y += 64) { g.fillStyle = ((x + y) / 64) % 2 ? '#353631' : '#292a26'; g.fillRect(x, y, 64, 64); } for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); } }), roughness: 0.6 }),
    ceil: std({ color: 0x1c1c1b, roughness: 0.95 }),
    steel: std({ color: 0x8c8e8c, roughness: 0.35, metalness: 0.8 }),
    dark: std({ color: 0x141516, roughness: 0.6, metalness: 0.3 }),
    proj: std({ color: 0x2e3a36, roughness: 0.45, metalness: 0.55 }),
    reel: std({ color: 0x9a9ea0, roughness: 0.3, metalness: 0.85 }),
    film: std({ color: 0x1a120c, roughness: 0.5 }),
    cab: std({ color: 0x5a5244, roughness: 0.7, metalness: 0.2 }),
    knob: std({ color: 0x1b1b1b, roughness: 0.35, metalness: 0.2 }),
    red: std({ color: 0xa8140e, roughness: 0.35, emissive: 0x400404, emissiveIntensity: 0.6 }),
    lens: std({ color: 0x0a0d10, roughness: 0.05, metalness: 0.9, emissive: 0x9fb4d8, emissiveIntensity: 0.4 }),
  };
  BM.floor.map.wrapS = BM.floor.map.wrapT = THREE.RepeatWrapping; BM.floor.map.repeat.set(10, 4);
  const T = 0.15;
  // floor, ceiling, the three walls of its own (the fourth is the hall's back wall, with the window cut in it by store.js)
  bx(BOOTH.x0 - T, BOOTH.x1 + T, YD - 0.2, YD, BOOTH.z0 - T, BOOTH.z1, BM.floor, true);
  bx(BOOTH.x0 - T, BOOTH.x1 + T, BOOTH.c, BOOTH.c + T, BOOTH.z0 - T, BOOTH.z1, BM.ceil);
  bx(BOOTH.x0 - T, BOOTH.x1 + T, YD, BOOTH.c, BOOTH.z0 - T, BOOTH.z0, BM.wall, true);
  bx(BOOTH.x1, BOOTH.x1 + T, YD, BOOTH.c, BOOTH.z0, BOOTH.z1, BM.wall, true);
  bx(BOOTH.x0 - T, BOOTH.x0, YD, BOOTH.c, BOOTH.z0, PASS.z0, BM.wall, true); bx(BOOTH.x0 - T, BOOTH.x0, YD, BOOTH.c, PASS.z1, BOOTH.z1, BM.wall, true); bx(BOOTH.x0 - T, BOOTH.x0, YD + 2.4, BOOTH.c, PASS.z0, PASS.z1, BM.wall);
  bx(BOOTH.x0, BOOTH.x1, YD, YD + 0.9, BOOTH.z0, BOOTH.z0 + 0.02, BM.wallLow); bx(BOOTH.x1 - 0.02, BOOTH.x1, YD, YD + 0.9, BOOTH.z0, BOOTH.z1, BM.wallLow);   // a darker dado
  // the stair from the service corridor: a landing at the door, then steps low enough for you (12 cm), a landing at the top
  { const N = Math.ceil((YD - YC) / 0.12), rise = (YD - YC) / N, xa = PASS.x0 + 0.9, xb = PASS.x1 - 0.5, tread = (xb - xa) / N;
    bx(PASS.x0, xa, YC - 0.2, YC, PASS.z0 - T, PASS.z1 + T, BM.floor, true);
    for (let i = 1; i <= N; i++) { const x0 = xa + (i - 1) * tread; bx(x0, x0 + tread + (i === N ? 0 : 0.002), YC - 0.2, YC + i * rise, PASS.z0, PASS.z1, BM.floor, true);
      bx(x0, x0 + 0.012, YC + i * rise - 0.004, YC + i * rise + 0.001, PASS.z0 + 0.05, PASS.z1 - 0.05, BM.steel); }   // a nosing on each
    bx(xb, PASS.x1, YD - 0.2, YD, PASS.z0 - T, PASS.z1 + T, BM.floor, true);
    // a handrail up one side
    const a = new V3(xa, YC + 0.6, PASS.z1 - 0.06), b = new V3(xb, YD + 0.6, PASS.z1 - 0.06), g = new THREE.CylinderGeometry(0.015, 0.015, a.distanceTo(b), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize())); const rail = new THREE.Mesh(g, BM.steel); rail.position.copy(a).add(b).multiplyScalar(0.5); stage.add(rail); }
  bx(PASS.x0, PASS.x1, PASS.c, PASS.c + T, PASS.z0 - T, PASS.z1 + T, BM.ceil);
  bx(PASS.x0 + T, PASS.x1 - T, YC - 0.2, PASS.c, PASS.z0 - T, PASS.z0, BM.wall, true); bx(PASS.x0 + T, PASS.x1 - T, YC - 0.2, PASS.c, PASS.z1, PASS.z1 + T, BM.wall, true);
  bx(PASS.x0 - 0.05, PASS.x0 + T, YC + 2.4, PASS.c, PASS.z0, PASS.z1, BM.wall);   // over the corridor's door, up to the stair's ceiling
  // PROJECTION, over the door on the corridor side, and a caged bulb in the passage
  { const t = cTex(512, 96, (g, w, h) => { g.fillStyle = '#121310'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a8a7a'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#d8d2b8'; g.font = 'bold 54px "Trebuchet MS", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PROJECTION', w / 2, h / 2 + 3); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.16), std({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 })); m.position.set(PASS.x0 - 0.005, YC + 2.52, (PASS.z0 + PASS.z1) / 2); m.rotation.y = -Math.PI / 2; stage.add(m);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), std({ color: 0xffffff, emissive: 0xffd8a8, emissiveIntensity: 1.4 })); b.position.set((PASS.x0 + PASS.x1) / 2, PASS.c - 0.12, (PASS.z0 + PASS.z1) / 2); stage.add(b);
    const bl = new THREE.PointLight(0xffd8a8, 1.4, 7, 1.2); bl.position.copy(b.position).y -= 0.2; stage.add(bl); }
  // the window: a steel frame on the booth side, a sill
  bx(WIN.x0 - 0.06, WIN.x1 + 0.06, WIN.y0 - 0.05, WIN.y0, ZF - 0.12, ZF, BM.steel, true);
  bx(WIN.x0 - 0.06, WIN.x1 + 0.06, WIN.y1, WIN.y1 + 0.06, ZF - 0.05, ZF, BM.steel);
  for (const x of [WIN.x0 - 0.06, WIN.x1, SX - 1.33, SX + 1.33]) bx(x, x + 0.06, WIN.y0, WIN.y1, ZF - 0.05, ZF, BM.steel);
  solid(WIN.x0, WIN.x1, HALL.z0 - 0.04, HALL.z0 + 0.04, WIN.y0, WIN.y1);   // the glass stops you
  // the projectors on their stands, aimed through the two ports (store.js put the ports at screen centre +-1.1 m, 3.6 m above this floor)
  const PY = L.PY;
  for (const px of [SX - 1.1, SX + 1.1]) {
    const z1 = ZF - 0.3, z0 = ZF - 1.7;
    bx(px - 0.32, px + 0.32, YD, PY - 0.45, z0 + 0.2, z1 - 0.2, BM.dark, true);                       // the stand
    bx(px - 0.38, px + 0.38, PY - 0.45, PY + 0.25, z0, z1, BM.proj);                                  // the body
    bx(px - 0.26, px + 0.26, PY + 0.25, PY + 0.62, z0 + 0.35, z1 - 0.45, BM.proj);                    // the lamp house
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.35, 20), BM.lens); lens.rotation.x = Math.PI / 2; lens.position.set(px, PY, z1 + 0.17); stage.add(lens);
    for (const [dz, r] of [[-0.25, 0.55], [0.55, 0.5]]) { const reel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 32), BM.reel); reel.rotation.z = Math.PI / 2; reel.position.set(px, PY + 0.35 + r, (z0 + z1) / 2 + dz); stage.add(reel);
      const f = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.052, 32), BM.film); f.rotation.z = Math.PI / 2; f.position.copy(reel.position); stage.add(f); }
  }
  // a shelf of film cans along the back wall, a stool, a cable on the floor
  bx(BOOTH.x0 + 0.5, BOOTH.x0 + 3.5, YD + 1.1, YD + 1.14, BOOTH.z0, BOOTH.z0 + 0.4, BM.steel);
  { const rr = mulberry32(31); for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 20), BM.reel); c.position.set(BOOTH.x0 + 0.75 + i * 0.32, YD + 1.17 + (rr() < 0.3 ? 0.06 : 0), BOOTH.z0 + 0.2); stage.add(c); } }
  bx(SX - 3.4, SX - 3.0, YD, YD + 0.62, ZF - 1.4, ZF - 1.0, BM.dark, true);

  // the CHANNEL console: a low cabinet by the right end of the window, a small monitor on it, a big black knob on its face
  const CON = { x: SX + 2.55, z: ZF - 0.42 };
  bx(CON.x - 0.32, CON.x + 0.32, YD, YD + 0.34, CON.z - 0.22, CON.z + 0.22, BM.cab, true);
  const monTex = cTex(256, 160, () => {}); monTex.minFilter = THREE.LinearFilter;
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19), new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false })); m.position.set(CON.x + 0.08, YD + 0.47, CON.z + 0.02); m.rotation.y = Math.PI; m.rotation.x = 0.12; stage.add(m);
    bx(CON.x - 0.1, CON.x + 0.26, YD + 0.34, YD + 0.58, CON.z - 0.04, CON.z + 0.12, BM.dark); }
  const knob = new THREE.Group(); knob.position.set(CON.x - 0.19, YD + 0.2, CON.z - 0.225); stage.add(knob);
  { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 24), BM.knob); k.rotation.x = Math.PI / 2; knob.add(k);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.012), std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4 })); p.position.set(0, 0.035, -0.03); knob.add(p);
    const lt = cTex(256, 64, (g, w, h) => { g.fillStyle = '#5a5244'; g.fillRect(0, 0, w, h); g.fillStyle = '#e6dcc0'; g.font = 'bold 40px "Trebuchet MS", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CHANNEL', w / 2, h / 2 + 2); });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), std({ map: lt, roughness: 0.8 })); lab.position.set(CON.x - 0.19, YD + 0.29, CON.z - 0.222); lab.rotation.y = Math.PI; stage.add(lab); }
  // the red button: on its own short post, beside where you stand to look out
  const BTN = { x: SX + 1.05, z: ZF - 0.32 };
  bx(BTN.x - 0.1, BTN.x + 0.1, YD, YD + 0.24, BTN.z - 0.1, BTN.z + 0.1, BM.dark, true);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), BM.red); cap.position.set(BTN.x, YD + 0.25, BTN.z); stage.add(cap);
  { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 20), BM.steel); r.position.set(BTN.x, YD + 0.245, BTN.z); stage.add(r); }
  // lamps on the post's face: one big one (in time / not), and a row for the throws of this round
  const lampM = (c) => std({ color: 0x111111, emissive: c, emissiveIntensity: 0 });
  const syncLamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), lampM(0xffffff)); syncLamp.position.set(BTN.x, YD + 0.19, BTN.z - 0.1); stage.add(syncLamp);
  const rowLamps = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), lampM(0xffffff)); m.position.set(BTN.x - 0.072 + i * 0.018, YD + 0.12, BTN.z - 0.101); stage.add(m); rowLamps.push(m); }
  // light: one caged bulb, and the glow of the window on this side
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), std({ color: 0xffffff, emissive: 0xffc890, emissiveIntensity: 1.2 })); bulb.position.set(SX + 0.4, BOOTH.c - 0.4, ZF - 2.2); stage.add(bulb);
  const bulbL = new THREE.PointLight(0xffc890, 2.2, 9, 1.3); bulbL.position.copy(bulb.position); stage.add(bulbL);
  const winL = new THREE.PointLight(0xb8c8e0, 0, 7, 1.2); winL.position.set(SX, YD + 1.2, ZF - 0.6); stage.add(winL);

  /* ---------------------------------------------------------------- */
  /* the pool hall, as seen from up here (its own little scene)        */
  /* ---------------------------------------------------------------- */
  // in the playroom's own measures (js/playroom.js): room x -7.2..7.2, z -5..25, 3.6 high; pool x -4.2..4.2, z 10..22; pit x -1.1..1.9, z 0.7..3.3
  const PV = new THREE.Scene(); PV.background = new THREE.Color(0x07080a);
  const S = 0.4, WB = new V3(SX, (WIN.y0 + WIN.y1) / 2, HALL.z0), WP = new V3(0.4, 3.0, -4.4);   // window centre here, and there; scale there/here
  const clipPlane = new THREE.Plane(new V3(0, 0, 1), -WP.z);
  const tileTex = (base, grout, n = 8) => { const t = cTex(256, 256, (g, w) => { g.fillStyle = grout; g.fillRect(0, 0, w, w); const s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = (Math.random() - 0.5) * 10; g.fillStyle = base; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); g.fillStyle = `rgba(${v > 0 ? '255,255,255' : '0,0,0'},${Math.abs(v) / 120})`; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const PM = {
    floor: std({ map: tileTex('#efeae0', '#b9b4aa'), roughness: 0.35 }),
    wall: std({ map: tileTex('#f2dfe4', '#c4b0b6'), roughness: 0.5 }),
    poolTile: std({ map: tileTex('#9fd6e6', '#6aa4b6'), roughness: 0.3 }),
    water: new THREE.MeshStandardMaterial({ color: 0x48b8d8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.72, emissive: 0x0b3a4a, emissiveIntensity: 0.6 }),
    rim: std({ color: 0x3a7fd0, roughness: 0.6 }),
    pink: std({ color: 0xe08ac0, roughness: 0.4 }),
    yellow: std({ color: 0xf2c43a, roughness: 0.4 }),
    ball: std({ color: 0xffffff, roughness: 0.35 }),
    shirt: std({ color: 0x4d5763, roughness: 0.85 }),
    trousers: std({ color: 0x272a30, roughness: 0.85 }),
    skin: std({ color: 0xc4a08a, roughness: 0.7 }),
    hair: std({ color: 0x1b1714, roughness: 0.9 }),
    lamp: std({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 2.0 }),
  };
  const plane = (w, d, mat, x, y, z, rx, ry, rep) => { const g = new THREE.PlaneGeometry(w, d); if (rep) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / rep, uv.getY(i) * d / rep); } const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); PV.add(m); return m; };
  const RX = 7.2, Z0 = -5, Z2 = 25, PH = 3.6, PX = 4.2, PZ0 = 10, PZ1 = 22, PB = -1.9, WY = -0.12;
  const FL = -Math.PI / 2;
  plane(RX - PX, Z2 - Z0, PM.floor, -(RX + PX) / 2, 0, (Z0 + Z2) / 2, FL, 0, 0.96); plane(RX - PX, Z2 - Z0, PM.floor, (RX + PX) / 2, 0, (Z0 + Z2) / 2, FL, 0, 0.96);
  plane(2 * PX, PZ0 - Z0, PM.floor, 0, 0, (Z0 + PZ0) / 2, FL, 0, 0.96); plane(2 * PX, Z2 - PZ1, PM.floor, 0, 0, (PZ1 + Z2) / 2, FL, 0, 0.96);
  plane(2 * PX, PZ1 - PZ0, PM.poolTile, 0, PB, (PZ0 + PZ1) / 2, FL, 0, 0.96);
  plane(2 * PX, -PB, PM.poolTile, 0, PB / 2, PZ0, 0, 0, 0.96); plane(2 * PX, -PB, PM.poolTile, 0, PB / 2, PZ1, 0, Math.PI, 0.96);
  plane(PZ1 - PZ0, -PB, PM.poolTile, -PX, PB / 2, (PZ0 + PZ1) / 2, 0, Math.PI / 2, 0.96); plane(PZ1 - PZ0, -PB, PM.poolTile, PX, PB / 2, (PZ0 + PZ1) / 2, 0, -Math.PI / 2, 0.96);
  const water = plane(2 * PX, PZ1 - PZ0, PM.water, 0, WY, (PZ0 + PZ1) / 2, FL);
  plane(Z2 - Z0, PH, PM.wall, -RX, PH / 2, (Z0 + Z2) / 2, 0, Math.PI / 2, 0.96); plane(Z2 - Z0, PH, PM.wall, RX, PH / 2, (Z0 + Z2) / 2, 0, -Math.PI / 2, 0.96);
  plane(2 * RX, PH, PM.wall, 0, PH / 2, Z2, 0, Math.PI, 0.96); plane(2 * RX, PH, PM.wall, 0, PH / 2, Z0, 0, 0, 0.96);
  // the ball pit: padded blue rim, full of balls
  const PIT = { x0: -1.1, x1: 1.9, z0: 0.7, z1: 3.3, h: 0.5, t: 0.32 };
  const pbox = (x0, x1, y0, y1, z0, z1, mat) => bx(x0, x1, y0, y1, z0, z1, mat, false, PV);
  pbox(PIT.x0 - PIT.t, PIT.x1 + PIT.t, 0, PIT.h, PIT.z0 - PIT.t, PIT.z0, PM.rim); pbox(PIT.x0 - PIT.t, PIT.x1 + PIT.t, 0, PIT.h, PIT.z1, PIT.z1 + PIT.t, PM.rim);
  pbox(PIT.x0 - PIT.t, PIT.x0, 0, PIT.h, PIT.z0, PIT.z1, PM.rim); pbox(PIT.x1, PIT.x1 + PIT.t, 0, PIT.h, PIT.z0, PIT.z1, PM.rim);
  const BALLC = [0xd8322a, 0xf2c22a, 0x2f6fd0, 0x3fae4a, 0xe86aa8, 0xf08a2a].map((c) => new THREE.Color(c));
  const ballGeo = new THREE.SphereGeometry(0.058, 10, 8);
  let pitBalls;
  { const n = 1500, im = new THREE.InstancedMesh(ballGeo, PM.ball, n), o = new THREE.Object3D(), r = mulberry32(417);
    for (let i = 0; i < n; i++) { o.position.set(PIT.x0 + 0.06 + r() * (PIT.x1 - PIT.x0 - 0.12), 0.3 + r() * 0.14, PIT.z0 + 0.06 + r() * (PIT.z1 - PIT.z0 - 0.12)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, BALLC[Math.floor(r() * BALLC.length)]); }
    PV.add(im); pitBalls = im; }
  // stray balls on the floor round it
  { const r = mulberry32(88), im = new THREE.InstancedMesh(ballGeo, PM.ball, 40), o = new THREE.Object3D();
    for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = 1.9 + r() * 3.2; o.position.set(0.4 + Math.cos(a) * d, 0.058, 2.0 + Math.sin(a) * d * 0.8); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, BALLC[i % BALLC.length]); } PV.add(im); }
  // the slides: a pink tube coming down out of the dark at the left, a yellow junction ball, a frame
  { const curve = new THREE.CatmullRomCurve3([new V3(-6.2, 3.4, 0.5), new V3(-5.6, 2.6, 3.5), new V3(-4.4, 1.6, 4.2), new V3(-3.6, 0.9, 6.8), new V3(-3.0, 0.35, 8.6)]);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.36, 16, false), PM.pink); PV.add(m);
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), PM.yellow); s.position.set(4.2, 0.62, -2.0); PV.add(s);
    for (const [x, z] of [[3.2, -3.4], [5.2, -3.4], [3.2, -0.6], [5.2, -0.6]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 10), PM.pink); c.position.set(x, 1.5, z); PV.add(c); }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 3.1), PM.yellow); plat.position.set(4.2, 2.2, -2.0); PV.add(plat); }
  // light: three hanging lamps, as in the playroom
  PV.add(new THREE.HemisphereLight(0xfff4ea, 0x8a7a80, 0.55));
  const poolLights = [];
  for (const [x, z] of [[-0.3, -1.1], [-0.3, 13.9], [-0.3, 20.5]]) {
    const l = new THREE.PointLight(0xfff0dc, 16, 18, 1.2); l.position.set(x, 3.0, z); PV.add(l); poolLights.push(l);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, 0.24, 20, 1, true), std({ color: 0xf0e8dc, roughness: 0.6, side: THREE.DoubleSide })); shade.position.set(x, 3.15, z); PV.add(shade);
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), PM.lamp); b.rotation.x = Math.PI / 2; b.position.set(x, 3.04, z); PV.add(b);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), BM.dark); cord.position.set(x, 3.55, z); PV.add(cord);
  }

  // the man at the far side of the pit, facing you
  const man = new THREE.Group(); man.position.set(0.4, 0, PIT.z1 + PIT.t + 0.32); PV.add(man);
  const cap3 = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
  for (const s of [-1, 1]) { const leg = cap3(0.075, 0.72, PM.trousers); leg.position.set(s * 0.1, 0.45, 0); man.add(leg); }
  const hips = new THREE.Group(); hips.position.y = 0.9; man.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  { const b = cap3(0.17, 0.42, PM.shirt); b.position.y = 0.3; b.scale.set(1, 1, 0.7); torso.add(b); }
  const neck = new THREE.Group(); neck.position.y = 0.62; torso.add(neck);
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), PM.skin); h.position.y = 0.12; h.scale.set(0.92, 1.08, 1); neck.add(h);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), PM.hair); hr.position.y = 0.135; hr.rotation.x = 0.35; neck.add(hr); }
  const arm = (s) => { const sh = new THREE.Group(); sh.position.set(s * 0.21, 0.52, 0); torso.add(sh); const up = cap3(0.05, 0.22, PM.shirt); up.position.y = -0.15; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el); const fo = cap3(0.042, 0.2, PM.skin); fo.position.y = -0.13; el.add(fo);
    const hand = new THREE.Object3D(); hand.position.set(0, -0.29, -0.02); el.add(hand); return { sh, el, hand }; };
  const AR = arm(-1), AL = arm(1);   // he faces -z, so his right hand is at -x
  AL.sh.rotation.z = 0.08; AR.sh.rotation.z = -0.08;

  // the balls he throws
  const flying = [];
  const flyM = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), PM.ball);
  function newBall(c) { const m = flyM.clone(); m.material = PM.ball.clone(); m.material.color.copy(c); PV.add(m); return m; }
  let heldBall = null;

  // grey boxes: what the place is made of, underneath
  const greyTex = cTex(128, 128, (g, w) => { g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, w, w); g.strokeStyle = '#6e6e6e'; g.lineWidth = 2; for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } });
  greyTex.wrapS = greyTex.wrapT = THREE.RepeatWrapping;
  const greyM = std({ map: greyTex, roughness: 0.9 });
  const greyPlain = std({ color: 0x9a9a9a, roughness: 0.9 });
  let grey = false;
  function goGrey() {
    if (grey) return; grey = true;
    PV.traverse((o) => { if (!o.isMesh) return; if (o.isInstancedMesh) { o.instanceColor = null; o.material = greyPlain; } else o.material = o.geometry.type === 'PlaneGeometry' ? greyM : greyPlain; });
    PV.background = new THREE.Color(0x5a5a5a);
    for (const l of poolLights) { l.color.set(0xffffff); l.intensity = 9; }
  }

  // the portal: a camera that mirrors yours through the window
  const vcam = new THREE.PerspectiveCamera(80, 1, 0.01, 80); vcam.rotation.order = 'YXZ';
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const _sz = new THREE.Vector2();
  function renderPortal() {
    renderer.getDrawingBufferSize(_sz);
    const w = Math.max(4, Math.round(_sz.x * 0.75)), h = Math.max(4, Math.round(_sz.y * 0.75));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    glassMat.uniforms.uRes.value.copy(_sz);
    vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.near = Math.max(0.004, camera.near * S); vcam.updateProjectionMatrix();
    vcam.position.copy(camera.position).sub(WB).multiplyScalar(S).add(WP); vcam.quaternion.copy(camera.quaternion); vcam.updateMatrixWorld();
    const prevT = renderer.getRenderTarget(), prevC = renderer.clippingPlanes;
    renderer.clippingPlanes = [clipPlane]; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(PV, vcam);
    renderer.setRenderTarget(prevT); renderer.clippingPlanes = prevC;
  }
  // the still the big screen keeps afterwards: the grey pool from up here, him looking up
  let stillRT = null;
  function makeStill() {
    if (!stillRT) stillRT = new THREE.WebGLRenderTarget(512, 352, { type: THREE.HalfFloatType });
    const c = new THREE.PerspectiveCamera(46, 512 / 352, 0.05, 60); c.position.set(0.4, 3.1, -4.3); c.lookAt(0.4, 0.6, 3.6);
    const prevT = renderer.getRenderTarget(), prevC = renderer.clippingPlanes;
    renderer.clippingPlanes = [clipPlane]; renderer.setRenderTarget(stillRT); renderer.clear(); renderer.render(PV, c); renderer.setRenderTarget(prevT); renderer.clippingPlanes = prevC;
    if (scr.mesh) { scr.mesh.material.map = stillRT.texture; scr.mesh.material.color.set(0xb0b4b8); scr.mesh.material.needsUpdate = true; }
  }

  /* ---------------------------------------------------------------- */
  /* the glass                                                         */
  /* ---------------------------------------------------------------- */
  const glassMat = new THREE.ShaderMaterial({
    uniforms: { tPortal: { value: rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uStatic: { value: 0 }, uPortal: { value: 0 }, uTear: { value: 0 }, uHit: { value: new THREE.Vector2(0, 0) }, uHitT: { value: 99 } },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tPortal; uniform vec2 uRes, uHit; uniform float uTime, uStatic, uPortal, uTear, uHitT; varying vec3 vW;
      float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec2 suv = gl_FragCoord.xy / uRes;
        float d = distance(vW.xy, uHit), rip = uHitT < 3.0 ? sin(d * 26.0 - uHitT * 30.0) * exp(-uHitT * 3.5) * exp(-d * 1.6) : 0.0;
        float tear = uTear * (hash(vec2(floor(gl_FragCoord.y / 6.0), floor(uTime * 24.0))) - 0.5) * 0.08;
        vec3 portal = texture2D(tPortal, suv + vec2(rip * 0.006 + tear, rip * 0.004)).rgb;
        float n = hash(floor(gl_FragCoord.xy / 2.0) + fract(uTime * 61.0) * vec2(193.0, 71.0));
        float roll = 0.75 + 0.25 * smoothstep(0.0, 0.08, abs(fract(suv.y * 0.6 - uTime * 0.35) - 0.5));
        vec3 st = vec3(n * n * 1.25 * roll) * vec3(0.92, 0.97, 1.0) * (0.85 + 0.15 * sin(gl_FragCoord.y * 1.7));
        float hi = 0.04 * smoothstep(0.6, 1.0, sin(vW.x * 0.9 + vW.y * 1.7)) + 0.015;   // a little dust and a streak of reflection
        vec3 col = mix(vec3(hi), portal, uPortal);
        col = mix(col, st, uStatic);
        col += vec3(0.6, 0.7, 0.8) * max(rip, 0.0) * 0.12 * uPortal;
        float a = mix(0.16 + hi, 1.0, max(uPortal, uStatic));
        gl_FragColor = vec4(col, a);
      }`,
  });
  { const w = WIN.x1 - WIN.x0, h = WIN.y1 - WIN.y0;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); g.position.set(SX, (WIN.y0 + WIN.y1) / 2, HALL.z0 - 0.01); g.rotation.y = Math.PI; g.renderOrder = 2; stage.add(g);   // faces the booth
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: 0x0b0f14, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false })); o.position.set(SX, (WIN.y0 + WIN.y1) / 2, HALL.z0 + 0.01); stage.add(o); }   // and the hall

  /* ---------------------------------------------------------------- */
  /* sound                                                             */
  /* ---------------------------------------------------------------- */
  const AH = [[620, 5, 1], [1050, 7, 0.5], [2500, 8, 0.06]], OO = [[320, 6, 1], [800, 8, 0.45], [2400, 8, 0.05]];
  let SA = null;   // { AC, out, noise, rev, stat, hum }
  function snd() {
    const a = audio(); if (!a) return null;
    if (SA && SA.AC === a.AC) return SA;
    const AC = a.AC, len = Math.floor(AC.sampleRate * 4), ir = AC.createBuffer(2, len, AC.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4) - lp) * 0.14; d[i] = lp * 1.6; } }
    const rev = AC.createConvolver(); rev.buffer = ir; rev.connect(a.out);
    const ns = AC.createBufferSource(); ns.buffer = a.noise; ns.loop = true; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.45; const stat = AC.createGain(); stat.gain.value = 0; ns.connect(bp); bp.connect(stat); stat.connect(a.out); ns.start();
    const blen = AC.sampleRate * 4, bb = AC.createBuffer(1, blen, AC.sampleRate), bd = bb.getChannelData(0); let b = 0; for (let i = 0; i < blen; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = b * 3.5; }
    const hs = AC.createBufferSource(); hs.buffer = bb; hs.loop = true; const hl = AC.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 170; const hum = AC.createGain(); hum.gain.value = 0;
    const ho = AC.createOscillator(); ho.frequency.value = 49; const hog = AC.createGain(); hog.gain.value = 0.18; ho.connect(hog); hog.connect(hum); hs.connect(hl); hl.connect(hum); hum.connect(a.out); hs.start(); ho.start();
    SA = { AC, out: a.out, noise: a.noise, rev, stat, hum }; return SA;
  }
  function voice(A, dst, t, dur, f0, f1, peak, vowel, rough = 0) {   // as in the pool hall's tunnels (js/playroom.js, js/poolflip.js)
    const AC = A.AC, o = AC.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.94, t); o.frequency.linearRampToValueAtTime(f0, t + dur * 0.2); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const vib = AC.createOscillator(), vg = AC.createGain(); vib.frequency.value = 4.6 + Math.random() * 1.4 + rough * 3;
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f0 * (0.022 + rough * 0.03), t + dur * 0.5); vib.connect(vg); vg.connect(o.frequency);
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.5, dur * 0.25)); g.gain.setValueAtTime(peak, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, q, a] of vowel) { const bf = AC.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f; bf.Q.value = q; const ga = AC.createGain(); ga.gain.value = a; o.connect(bf); bf.connect(ga); ga.connect(g); }
    if (rough > 0) { const am = AC.createGain(); am.gain.value = 1 - rough * 0.5; const l = AC.createOscillator(); l.type = 'sawtooth'; l.frequency.value = 24 + Math.random() * 20;
      const lg = AC.createGain(); lg.gain.value = rough * 0.5; l.connect(lg); lg.connect(am.gain); g.connect(am); am.connect(dst); l.start(t); l.stop(t + dur + 0.05); }
    else g.connect(dst);
    o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }
  // the low roar: the pool hall's "one that is not crying at all" (84 -> 46 Hz and 59 -> 33 Hz, fully rough) with the deep sine
  // under it, cut to 1.4 s so it can be pressed in time
  function roar() {
    const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime + 0.01, dur = 1.4;
    const bus = AC.createGain(); bus.gain.value = 1.15; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2980; lp.Q.value = 0.3; bus.connect(lp);
    lp.connect(A.rev); const dry = AC.createGain(); dry.gain.value = 0.58; lp.connect(dry); dry.connect(A.out);
    voice(A, bus, t, dur, 84, 46, 0.6, AH, 1); voice(A, bus, t + 0.01, dur, 59, 33, 0.45, OO, 1);
    const o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(46, t); o.frequency.linearRampToValueAtTime(34, t + dur);
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur + 0.35);
  }
  function blip(f, dur, type, peak, at = 0) { const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime + at, o = AC.createOscillator(); o.type = type; o.frequency.value = f; const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur + 0.02); }
  function noiseHit(f, q, dur, peak) { const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime, s = AC.createBufferSource(); s.buffer = A.noise; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = AC.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(bp); bp.connect(g); g.connect(A.out); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  function clunk() { blip(170, 0.12, 'square', 0.05); noiseHit(2600, 1.2, 0.05, 0.25); blip(90, 0.18, 'sine', 0.2); }
  function thump() { const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime, o = AC.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18); const g = AC.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + 0.3); noiseHit(700, 1, 0.08, 0.18); }
  function errBeep() { blip(196, 0.5, 'square', 0.035); blip(147, 0.9, 'square', 0.035, 0.42); }

  /* ---------------------------------------------------------------- */
  /* the big screen's reels                                            */
  /* ---------------------------------------------------------------- */
  const sg = scr.g, SW = 256, SH = 160;
  function film(t) {   // flicker, dust, a scratch
    const k = 0.85 + Math.random() * 0.2; sg.fillStyle = `rgba(0,0,0,${1 - k})`; sg.fillRect(0, 0, SW, SH);
    for (let i = 0; i < 6; i++) { sg.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,240,0.5)'; sg.fillRect(Math.random() * SW, Math.random() * SH, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    if (Math.random() < 0.4) { sg.fillStyle = 'rgba(255,255,240,0.25)'; sg.fillRect((Math.sin(t * 0.7) * 0.5 + 0.5) * SW, 0, 1, SH); }
    const id = sg.getImageData(0, 0, SW, SH), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; } sg.putImageData(id, 0, 0);
  }
  const REELS = ['NO SIGNAL', 'TEST', 'LEADER', 'REEL 04', 'REEL ??'];
  function paintReel(ch, t) {
    sg.save();
    if (ch === 1) {   // colour bars
      const C7 = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'], bw = SW / 7;
      C7.forEach((c, i) => { sg.fillStyle = c; sg.fillRect(i * bw, 0, bw + 1, SH * 0.67); });
      C7.slice().reverse().forEach((c, i) => { sg.fillStyle = i % 2 ? '#111' : c; sg.fillRect(i * bw, SH * 0.67, bw + 1, SH * 0.08); });
      ['#00214c', '#ffffff', '#32006a', '#131313'].forEach((c, i) => { sg.fillStyle = c; sg.fillRect(i * SW / 4, SH * 0.75, SW / 4 + 1, SH * 0.25); });
      sg.fillStyle = '#000'; sg.fillRect(SW / 2 - 46, 8, 92, 16); sg.fillStyle = '#ddd'; sg.font = 'bold 11px monospace'; sg.textAlign = 'center'; sg.fillText('SCREEN 1 TEST', SW / 2, 20);
    } else if (ch === 2) {   // the countdown leader, over and over
      const n = 8 - (Math.floor(t) % 6), f = t % 1;
      sg.fillStyle = '#8a8a86'; sg.fillRect(0, 0, SW, SH);
      sg.fillStyle = '#5a5a56'; sg.beginPath(); sg.moveTo(SW / 2, SH / 2); sg.arc(SW / 2, SH / 2, 140, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); sg.closePath(); sg.fill();
      sg.strokeStyle = '#eee'; sg.lineWidth = 2; for (const r of [52, 62]) { sg.beginPath(); sg.arc(SW / 2, SH / 2, r, 0, 7); sg.stroke(); }
      sg.beginPath(); sg.moveTo(0, SH / 2); sg.lineTo(SW, SH / 2); sg.moveTo(SW / 2, 0); sg.lineTo(SW / 2, SH); sg.stroke();
      sg.fillStyle = '#111'; sg.font = 'bold 84px Georgia, serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText(String(n), SW / 2, SH / 2 + 4);
    } else if (ch === 3) {   // a title card
      sg.fillStyle = '#060606'; sg.fillRect(0, 0, SW, SH); sg.textAlign = 'center'; sg.textBaseline = 'middle';
      sg.fillStyle = '#e8e4d8'; sg.font = 'bold 26px Georgia, serif'; sg.fillText('LUCID CARE', SW / 2, 56);
      sg.font = '11px Georgia, serif'; sg.fillStyle = '#b8b4a8'; sg.fillText('MEMORY TRAINING', SW / 2, 84); sg.fillText('SESSION 04  ·  PATIENT S-0417', SW / 2, 102);
      sg.fillStyle = '#6a6860'; sg.font = '9px monospace'; sg.fillText('PLEASE REMAIN SEATED', SW / 2, 136);
    } else if (ch === 4) {   // the ball pit from above, wrong colours, rolling
      sg.fillStyle = '#d8d0c0'; sg.fillRect(0, 0, SW, SH);
      sg.fillStyle = '#5ab4d0'; sg.fillRect(SW * 0.2, SH * 0.62, SW * 0.6, SH * 0.5);
      const r = mulberry32(7); sg.fillStyle = '#2e64c8'; sg.fillRect(SW * 0.36, SH * 0.2, SW * 0.28, SH * 0.3);
      for (let i = 0; i < 240; i++) { sg.fillStyle = ['#c83228', '#e8b828', '#2f6fd0', '#3a9a44', '#d860a0'][Math.floor(r() * 5)]; sg.beginPath(); sg.arc(SW * 0.38 + r() * SW * 0.24, SH * 0.22 + r() * SH * 0.26, 2.2, 0, 7); sg.fill(); }
      sg.fillStyle = '#1a1c20'; sg.beginPath(); sg.arc(SW * 0.53, SH * 0.12, 6, 0, 7); sg.fill(); sg.fillRect(SW * 0.53 - 7, SH * 0.12, 14, 4);
      const y = ((t * 40) % (SH + 30)) - 15; sg.fillStyle = 'rgba(255,255,255,0.18)'; sg.fillRect(0, y, SW, 10);
    }
    sg.restore(); film(t); scr.tex.needsUpdate = true;
  }
  function paintMon(lines, col = '#9fe8a8') {
    const g = monTex.userData.g; g.fillStyle = '#061008'; g.fillRect(0, 0, 256, 160); g.fillStyle = col; g.font = 'bold 22px monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    lines.forEach((l, i) => g.fillText(l, 14, 16 + i * 30)); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 160; y += 3) g.fillRect(0, y, 256, 1); monTex.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- */
  /* the game                                                          */
  /* ---------------------------------------------------------------- */
  // three rounds, always the same: steady, faster, then long-short-short
  const ROUNDS = [Array(8).fill(1.6), Array(8).fill(1.15), [1.5, 0.75, 0.75, 1.5, 0.75, 0.75, 1.5, 0.75, 0.75]];
  const WINDOW = 0.24, ALLOW = 2, IMP = 0.78;   // IMP: flight time, release to the glass; a press on the release or on the hit both count
  const G = { state: 'idle', ch: 0, t0: 0, round: 0, throws: [], miss: 0, hitN: 0, stat: 0, portal: 0, tear: 0, flash: 0, flashC: new THREE.Color(), freeze: -1, look: 0 };
  let time = 0, perf0 = performance.now();
  const nowT = () => time + Math.min(0.05, (performance.now() - perf0) / 1000);
  const done = !!(save && save.get('boothSync'));
  if (done) { G.state = 'done'; G.round = 3; }
  function setState(s) { G.state = s; G.t0 = time; }
  function startRound() {
    const iv = ROUNDS[G.round]; let t = time + (G.round === 0 ? 2.6 : 2.4); G.throws = [];
    const r = mulberry32(1000 + G.round);
    for (let i = 0; i < iv.length; i++) { if (i) t += iv[i]; G.throws.push({ t, s: Math.min(1, (i ? iv[i] : 1.9) / 1.9), hit: false, judged: false, thrown: false, tx: WP.x + (r() - 0.5) * 2.4, ty: WP.y + (r() - 0.5) * 0.5 }); }
    G.miss = 0; G.hitN = 0; G.freeze = -1; setState('play');
  }
  const inside = (p) => (inR(BOOTH, p.x, p.z) && p.y > YD - 0.5 && p.y < BOOTH.c) || (inR(PASS, p.x, p.z) && p.y > YC - 0.5 && p.y < PASS.c);
  const inBooth = (p) => inR(BOOTH, p.x, p.z) && p.y > YD - 0.5 && p.y < BOOTH.c;
  function judgeMiss() { G.miss++; G.flash = 1; G.flashC.set(0xff2a1a); blip(110, 0.2, 'square', 0.03); }
  function press() {
    roar(); capT = 0.18;
    if (G.state !== 'play') return;
    const t = nowT(); let best = null, bd = 1e9;
    for (const th of G.throws) { if (th.judged) continue; const d = Math.min(Math.abs(t - th.t), Math.abs(t - th.t - IMP)); if (d < bd) { bd = d; best = th; } }
    if (best && bd <= WINDOW) { best.judged = true; best.hit = true; G.hitN++; G.flash = 1; G.flashC.set(0x3aff6a); }
    else judgeMiss();
  }
  function fail() { setState('fail'); G.freeze = time; }
  function win() { setState('win'); G.freeze = time; }
  function abort() { G.stat = 0; G.portal = 0; G.tear = 0; G.look = 0; G.freeze = -1; clearFlying(); setState(G.state === 'done' ? 'done' : 'retry'); }
  function clearFlying() { for (const b of flying) PV.remove(b.m); flying.length = 0; if (heldBall) { PV.remove(heldBall); heldBall = null; } }
  function useConsole() {
    clunk(); knobT = 0.25;
    if (G.state === 'idle') { G.ch = Math.min(4, G.ch + 1); G.chT = time; if (G.ch === 4) G.t0 = time; }
    else if (G.state === 'retry') { setState('static'); G.stat = 1; noiseHit(3000, 0.4, 0.4, 0.5); }
    else if (G.state === 'done') { G.ch = (G.ch + 1) % 4; G.chT = time; }
  }

  // his throw, as a function of time from the release (u) and how hurried it is (s: 1 = unhurried)
  const KEYS = { torso: [[-1.0, 0], [-0.75, 0.55], [-0.5, 0.1], [-0.12, -0.15], [0.15, 0.25], [0.6, 0]], sh: [[-1.0, 0.15], [-0.75, 0.75], [-0.5, 1.5], [-0.12, 3.6], [0.1, 1.4], [0.4, 0.6], [0.9, 0.15]], el: [[-1, 0.1], [-0.75, 0.2], [-0.12, 1.4], [0.08, 0.15], [0.9, 0.1]] };
  const key = (K, u) => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u <= K[i][0]) { const a = K[i - 1], b = K[i], f = (u - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f * f * (3 - 2 * f); } return K[K.length - 1][1]; };
  const _h = new V3();
  function animateMan(t) {
    let u = 9, s = 1, th = null;
    if (G.state === 'play' || G.freeze >= 0) {
      const tt = G.freeze >= 0 ? G.freeze : t;
      for (const x of G.throws) if (x.t + 0.9 * x.s > tt) { th = x; break; }
      if (th) { s = th.s; u = (tt - th.t) / s; }
    }
    const inK = u > -1 && u < 0.9;
    torso.rotation.x = -(inK ? key(KEYS.torso, u) : 0) + Math.sin(t * 0.9) * 0.015;
    AR.sh.rotation.x = inK ? key(KEYS.sh, u) : 0.15 + Math.sin(t * 1.1) * 0.03;
    AR.el.rotation.x = inK ? key(KEYS.el, u) : 0.1;
    AL.sh.rotation.x = inK ? 0.2 + 0.25 * Math.max(0, -key(KEYS.torso, u)) + (u > -0.12 && u < 0.4 ? 0.5 : 0) : 0.12; AL.el.rotation.x = 0.25;
    neck.rotation.x = G.look * 0.75 + (inK ? 0.15 * key(KEYS.torso, u) : 0);
    man.updateMatrixWorld(true);
    // the ball in his hand: picked up at the bottom of the bend, let go at u = 0
    if (G.state === 'play' && th && !th.thrown) {
      if (u > -0.62 && !heldBall) heldBall = newBall(BALLC[(G.throws.indexOf(th) + G.round * 3) % BALLC.length]);
      if (heldBall) { AR.hand.getWorldPosition(_h); heldBall.position.copy(_h); }
      if (u >= 0 && heldBall) {
        th.thrown = true; const Tf = IMP, p0 = heldBall.position.clone(), tgt = new V3(th.tx, th.ty, WP.z + 0.05);
        const v = tgt.clone().sub(p0).addScaledVector(new V3(0, -9.8, 0), -0.5 * Tf * Tf).divideScalar(Tf);
        flying.push({ m: heldBall, v, hit: false, age: 0 }); heldBall = null;
      }
    }
  }
  function stepBalls(dt) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const b = flying[i]; b.age += dt; b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt);
      if (!b.hit && b.m.position.z <= WP.z + 0.07) {   // against the glass
        b.hit = true; b.m.position.z = WP.z + 0.07; b.v.set(b.v.x * 0.2, Math.min(0, b.v.y) * 0.3, -b.v.z * 0.25);
        glassMat.uniforms.uHit.value.set(WB.x + (b.m.position.x - WP.x) / S, WB.y + (b.m.position.y - WP.y) / S); glassMat.uniforms.uHitT.value = 0;
        thump(); C.shake && C.shake(0.25);
      }
      if (b.m.position.y < 0.062) { b.m.position.y = 0.062; b.v.y = Math.abs(b.v.y) * 0.45; b.v.x *= 0.8; b.v.z *= 0.8; }
      if (b.age > 4) { PV.remove(b.m); flying.splice(i, 1); }
    }
  }

  let capT = 0, knobT = 0, stillPending = done, lastMon = '';
  const _d = new V3(), _v = new V3();
  const KNOB_P = new V3(CON.x - 0.19, YD + 0.2, CON.z - 0.24), BTN_P = new V3(BTN.x, YD + 0.27, BTN.z);
  function aim(P) { if (!inBooth(player.pos)) return false; camera.getWorldDirection(_d); _v.copy(P).sub(camera.position); const d = _v.length(); return d < 1.1 && _v.dot(_d) / d > 0.8; }

  function update(dt, t) {
    time = t; perf0 = performance.now();
    const p = player.pos, here = inside(p);
    if (stillPending) { stillPending = false; G.look = 1; animateMan(t); goGrey(); makeStill(); }
    if (!inBooth(p) && ['tostatic', 'static', 'reveal', 'play', 'fail', 'win'].includes(G.state)) abort();
    const e = time - G.t0;
    switch (G.state) {
      case 'idle': if (G.ch === 4 && e > 2.4) { setState('tostatic'); G.stat = 1; noiseHit(3000, 0.4, 0.5, 0.6); } break;
      case 'tostatic': if (e > 2.2) setState('reveal'); break;
      case 'static': if (e > 1.2) setState('reveal'); break;
      case 'reveal': G.portal = sstep(0, 1.2, e); G.stat = 1 - sstep(0.2, 1.4, e); G.tear = 1 - sstep(0.6, 1.6, e); if (e > 1.6) { G.stat = 0; G.tear = 0; startRound(); } break;
      case 'play': {
        G.portal = 1;
        for (const th of G.throws) if (!th.judged && time > th.t + IMP + WINDOW) { th.judged = true; judgeMiss(); }
        if (G.miss > ALLOW) { fail(); break; }
        const lastT = G.throws[G.throws.length - 1].t;
        if (G.throws.every((x) => x.judged) && time > lastT + IMP + 1.0) { G.round++; if (G.round >= ROUNDS.length) win(); else startRound(); }
        break; }
      case 'fail': G.tear = sstep(0.3, 0.8, e); if (e > 0.7 && G.stat < 1) { if (G.stat === 0) noiseHit(3000, 0.4, 0.6, 0.7); G.stat = 1; } if (e > 2.4) { G.portal = 0; G.stat = 0; G.tear = 0; clearFlying(); G.freeze = -1; setState('retry'); } break;
      case 'win':
        G.look = sstep(0.9, 2.2, e);
        if (e > 3.0 && !grey) { goGrey(); errBeep(); }
        if (e > 7.0 && G.stat === 0) { G.stat = 1; noiseHit(3000, 0.4, 0.5, 0.5); }
        if (e > 8.0) { makeStill(); G.stat = 0; G.portal = 0; clearFlying(); G.ch = 0; if (save) save.set('boothSync', true); setState('done'); }
        break;
    }
    // what the console says
    let mon;
    if (G.state === 'idle') mon = ['CH ' + G.ch + '/4', REELS[G.ch], G.ch === 0 ? 'TURN KNOB' : ''];
    else if (G.state === 'tostatic' || G.state === 'static' || G.state === 'reveal') mon = ['CH ?', '-- -- --', 'NO CARRIER'];
    else if (G.state === 'play') mon = ['ROUND ' + (G.round + 1) + '/3', 'SYNC ' + G.hitN + '/' + G.throws.length, 'ERR ' + G.miss + '/' + ALLOW];
    else if (G.state === 'fail') mon = ['SYNC LOST', '', ''];
    else if (G.state === 'retry') mon = ['SIGNAL LOST', 'ROUND ' + (G.round + 1) + '/3', 'TURN TO RETRY'];
    else if (G.state === 'win') mon = ['SYNC 100%', 'COMPILING...', grey ? 'FAILED' : ''];
    else mon = ['SESSION 04', 'COMPLETE', ''];
    const ms = mon.join('|'); if (ms !== lastMon) { lastMon = ms; paintMon(mon, G.state === 'retry' || G.state === 'fail' || (G.state === 'win' && grey) ? '#ff7a5a' : '#9fe8a8'); }
    // the big screen
    if (G.state === 'idle' && G.ch > 0 || G.state === 'done' && G.ch > 0) { if ((update.st = (update.st || 0) + dt) > 0.08) { update.st = 0; paintReel(G.ch, time - (G.chT || 0)); scr.light.intensity = scr.I * (0.75 + Math.random() * 0.25); } }
    if (G.state === 'done' && scr.mesh && G.ch === 0 && (!stillRT || scr.mesh.material.map !== stillRT.texture)) makeStill();
    if (G.state === 'done' && scr.mesh && G.ch > 0 && scr.mesh.material.map !== scr.tex) { scr.mesh.material.map = scr.tex; scr.mesh.material.color.set(0xc8d0dc); scr.mesh.material.needsUpdate = true; }
    // the man, the balls, the glass
    const looking = G.portal > 0.001 && here;
    if (looking || G.state === 'play') { animateMan(t); stepBalls(dt); }
    renderer.getDrawingBufferSize(_sz); glassMat.uniforms.uRes.value.copy(_sz);
    glassMat.uniforms.uTime.value = t; glassMat.uniforms.uStatic.value = G.stat; glassMat.uniforms.uPortal.value = G.portal; glassMat.uniforms.uTear.value = G.tear; glassMat.uniforms.uHitT.value += dt;
    water.material.emissiveIntensity = grey ? 0 : 0.55 + 0.1 * Math.sin(t * 1.3);
    if (looking) renderPortal();
    // lamps, button, knob, light
    G.flash = Math.max(0, G.flash - dt * 3.2); syncLamp.material.emissive.copy(G.flashC); syncLamp.material.emissiveIntensity = G.flash * 3;
    rowLamps.forEach((m, i) => { const th = G.state === 'play' ? G.throws[i] : null; m.visible = !!(G.state === 'play' ? th : i < 8); if (!th) { m.material.emissiveIntensity = 0; return; } m.material.emissive.set(th.judged ? (th.hit ? 0x3aff6a : 0xff2a1a) : 0x806040); m.material.emissiveIntensity = th.judged ? 2.2 : 0.4; });
    capT = Math.max(0, capT - dt); cap.position.y = YD + 0.25 - (capT > 0 ? 0.025 : 0); BM.red.emissiveIntensity = 0.6 + capT * 8;
    knobT = Math.max(0, knobT - dt); knob.rotation.z = -(G.ch / 4) * 2.4 - (knobT > 0 ? 0.15 : 0);
    const glow = G.stat * (0.7 + Math.random() * 0.6) + G.portal * 0.8;
    winL.intensity = glow * 2.2; bulbL.intensity = G.stat > 0.5 ? (Math.random() < 0.3 ? 0.2 : 1.6) : 2.2; bulb.material.emissiveIntensity = bulbL.intensity * 0.55;
    // sound beds
    const A = here ? snd() : null;
    if (SA) { SA.stat.gain.value += ((A ? G.stat * 0.22 : 0) - SA.stat.gain.value) * Math.min(1, dt * 20); SA.hum.gain.value += ((A && !grey ? G.portal * 0.3 : 0) - SA.hum.gain.value) * Math.min(1, dt * 4); }
  }
  function interact() {
    if (G.state === 'play' && inBooth(player.pos)) { press(); return true; }   // while he throws, any press in the booth is the button
    if (aim(BTN_P)) { press(); return true; }
    if (aim(KNOB_P)) { useConsole(); return true; }
    return false;
  }
  function promptPoint() { if (G.state === 'play') return null; if (aim(BTN_P)) return BTN_P; if (aim(KNOB_P)) return KNOB_P; return null; }
  const ownsScreen = () => (G.state === 'idle' && G.ch > 0) || G.state === 'done';
  function go() { player.pos.set(SX + 0.3, YD + 0.01, ZF - 0.9); player.vel.set(0, 0, 0); player.yaw = Math.PI; player.pitch = -0.05; }
  window.__booth = { G, go, skip() { go(); G.ch = 4; G.stat = 0; setState('reveal'); }, win() { go(); G.round = 2; startRound(); G.round = 3; win(); }, reset() { if (save) save.set('boothSync', false); location.reload(); }, roar };
  return { update, interact, promptPoint, ownsScreen, inside, go, debugStart: /[?&]booth\b/.test(location.search) };
}
