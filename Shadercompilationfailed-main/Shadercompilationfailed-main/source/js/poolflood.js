// The pool's last secret (user 2026-12-13), loaded by js/playroom.js.
// 1. In the flooded maze behind the pool's round door, one cell has a second, much smaller door in its outer wall: only the shrunk you
//    (the size gun, js/sizegun.js) gets through it; at your usual size you only get "It's too narrow for you".
// 2. Behind it, a short passage and a little tiled room; in its end wall, three round slots with coloured rims, one for each of three of the
//    ball pit's colours (pink, lime, orange). Carry a ball of that colour in (E picks a ball up; it shrinks with you), E puts it in.
//    SCF_SAVE poolSlots: bitmask of the slots filled (1 pink, 2 lime, 4 orange). All three: the mechanism goes off somewhere above.
// 3. Back in the pool hall, a lever is now on the deep-end wall, "pull" and an arrow chalked beside it in white. Pulling it (E) knocks a
//    ceiling panel out at once (it falls into the pool), water pours in through that hole and leaks from cracks all over the ceiling, and
//    the hall fills up (SCF_SAVE poolFlood: 1 filling, 2 full, 3 gone on to the sewer). Full, the water stands up in
//    the shaft above the hole: swim up through it, come up for air, and you are on your way to the sewer (sewer.html).
//    Game state (user 2026-12-13): once the lever has been pulled, every later arrival in the playroom (level select, Continue / Load,
//    a reload, the TV maze, a resume note, any #start) finds the hall already full and the lever down. The fill is only ever seen once,
//    right after the pull. Read through window.SCF_POOL (js/save.js), which every page has.
// The water while it fills: a refracting, reflecting surface (MeshPhysicalMaterial transmission with wave and ripple normals of its own),
// its underside with Snell's window, falling streams, splashes and spray, foam where the streams land, and everything under water
// tinted by how much water you look through, with caustics playing on it (patched into the room's own materials, see patchMaterials).
import * as THREE from 'three';
import { loadStreamVAT, vatUniforms, VAT_VERT } from './fluidvat.js';   // (the baked water, see below)

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// the ball pit's colours (js/playroom.js pal): 0 pink, 1 lime, 2 mint, 3 orange, 4 white. The slots take these three.
export const SLOT_COLS = [0, 1, 3];
const SLOT_HEX = { 0: 0xd993c2, 1: 0xc4d232, 3: 0xe8742e };

const NOISE = `
float pfH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float pfN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pfH(i), pfH(i + vec2(1.0, 0.0)), f.x), mix(pfH(i + vec2(0.0, 1.0)), pfH(i + vec2(1.0, 1.0)), f.x), f.y); }
float pfF(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * pfN(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
const NIMP = 16;
// the water's height field: a few long low swells crossing the hall, and, round every place a stream comes down, a heaving mound and rings
const WAVE = `
uniform float uT; uniform vec4 uImp[${NIMP}];
float wH(vec2 p){
  float h = 0.0;
  h += 0.0045 * sin(dot(p, vec2(0.83, 0.55)) * 4.1 + uT * 1.7);
  h += 0.0035 * sin(dot(p, vec2(-0.47, 0.88)) * 5.9 + uT * 2.1);
  h += 0.0022 * sin(dot(p, vec2(0.21, -0.98)) * 9.3 + uT * 2.9);
  h += 0.0014 * sin(dot(p, vec2(-0.9, -0.31)) * 15.0 + uT * 3.8);
  for (int i = 0; i < ${NIMP}; i++) {
    vec4 I = uImp[i]; if (I.z <= 0.0) continue;
    vec2 d = p - I.xy; float r = length(d), R = I.w;
    float far = I.z * exp(-max(r - R, 0.0) / (0.25 + R * 3.0));
    h += far * (0.010 * sin(r * 34.0 - uT * 13.0 + I.x * 5.0) + 0.006 * sin(r * 17.0 - uT * 7.5 + I.y * 3.0));
    h += I.z * 0.03 * exp(-r * r / (R * R * 1.6 + 0.002)) * (0.55 + 0.45 * sin(uT * 21.0 + I.x * 9.0 + r * 40.0));
  }
  return h;
}
vec3 wN(vec2 p){ const float e = 0.012; float h0 = wH(p); return normalize(vec3(-(wH(p + vec2(e, 0.0)) - h0) / e, 1.0, -(wH(p + vec2(0.0, e)) - h0) / e)); }
`;

export function makePoolFlood(o) {
  const { scene, camera, addCollider, std, RX, H, Z0, Z1, Z2, WATER_Y, PX, PZ0, PZ1, PSTEP, PSHALLOW, PDEEP, CAUSTIC, mazeMat, lampXZ, SAVE } = o;
  const rnd = (() => { let a = 41117; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();

  /* ---------------------------------------------------------------- */
  /* the small door, its passage, the slot room                        */
  /* ---------------------------------------------------------------- */
  // o.door: { x, z (the middle of the door, on the maze wall's face), y0 (maze floor), fx, fz (into the wall), cell } from js/playroom.js
  // User 2026-12-13: the door sits in the end wall of a quiet dead end. Behind it the way drops down a short shaft inside the wall's
  // thickened back (the slab js/playroom.js builds into the next cell) into the slot room under the maze floor.
  // Everything here is laid out in the door's own frame: u into the wall, v across it, y up from the maze floor.
  const D = o.door, W2 = 0.06, DH = 0.23;                  // the door: 12 cm wide, 23 cm high, its top rounded (user 2026-12-13: smaller, shut, no glow)
  const FX = D.fx, FZ = D.fz, SX = -FZ, SZ = FX;
  const W = (u, y, v) => [D.x + FX * u + SX * v, D.y0 + y, D.z + FZ * u + SZ * v];
  const Wv = (u, y, v) => [FX * u + SX * v, y, FZ * u + SZ * v];
  const loc = (x, z) => { const dx = x - D.x, dz = z - D.z; return [dx * FX + dz * FZ, dx * SX + dz * SZ]; };   // -> [u, v]
  const UA = 0.07, UB = 0.27, SW = 0.1;                      // the shaft down: from the back of the wall to the slab's far face (playroom WT 0.07 + slab 0.21), 20 cm across
  const RM = { u0: UA, u1: UA + 0.55, v: 0.275, y0: -0.47, y1: -0.09 };   // the slot room, under the maze floor
  const SLOTY = RM.y0 + 0.17, SLOTR = 0.046, slots = SLOT_COLS.map((c, k) => { const w = W(RM.u1, SLOTY, (k - 1) * 0.15); return { c, x: w[0], y: w[1], z: w[2], v: (k - 1) * 0.15, ball: -1, glow: 0, bad: 0, mat: null }; });
  const DOOR_SHUT = Math.atan2(FX, FZ) - Math.PI, DOOR_OPEN = DOOR_SHUT + 1.5;   // the leaf's hinge turn: shut in the wall, or swung out into the maze
  const DOOR = { piv: null, open: false, t: 0 };
  const inNook = (x, z) => { const [u, v] = loc(x, z); return u > -0.05 && u < RM.u1 + 0.05 && Math.abs(v) < RM.v + 0.05; };
  {
    const P = [], N = [], L = [], col = [];
    const lights = [{ p: W(0.12, 0.1, 0), c: [0.03, 0.08, 0.08], r: 0.2 }]
      .concat(slots.map((s) => { const h = new THREE.Color(SLOT_HEX[s.c]); return { p: W(RM.u1 - 0.04, s.y - D.y0, s.v), c: [h.r * 0.5, h.g * 0.5, h.b * 0.5], r: 0.16 }; }))
      .concat([{ p: W((RM.u0 + RM.u1) / 2, RM.y1 - 0.02, 0), c: [0.12, 0.30, 0.24], r: 0.3 }]);
    const lightAt = (x, y, z) => { let r = 0.02, g = 0.045, b = 0.045; for (const l of lights) { const k = Math.exp(-Math.hypot(x - l.p[0], y - l.p[1], z - l.p[2]) / l.r); r += l.c[0] * k; g += l.c[1] * k; b += l.c[2] * k; } return [r, g, b]; };
    const tri = (a, b, c, n) => { for (const v of [a, b, c]) { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); L.push(...lightAt(v[0], v[1], v[2])); } };
    const quad = (o0, u, v, n, seg = 4, collide = true) => {
      const at = (s, t) => [o0[0] + u[0] * s + v[0] * t, o0[1] + u[1] * s + v[1] * t, o0[2] + u[2] * s + v[2] * t];
      const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
      for (let a = 0; a < seg; a++) for (let b = 0; b < seg; b++) {
        const p00 = at(a / seg, b / seg), p10 = at((a + 1) / seg, b / seg), p11 = at((a + 1) / seg, (b + 1) / seg), p01 = at(a / seg, (b + 1) / seg);
        if (flip) { tri(p00, p11, p10, n); tri(p00, p01, p11, n); } else { tri(p00, p10, p11, n); tri(p00, p11, p01, n); }
      }
      if (collide) { const a0 = at(0, 0), a1 = at(1, 0), a2 = at(1, 1), a3 = at(0, 1); col.push(...a0, ...a1, ...a2, ...a0, ...a2, ...a3); }
    };
    // a quad given in the door's frame: corner [u, y, v], two edges and the normal, all (u, y, v)
    const LQ = (a, e1, e2, n, seg) => quad(W(a[0], a[1], a[2]), Wv(e1[0], e1[1], e1[2]), Wv(e2[0], e2[1], e2[2]), Wv(n[0], n[1], n[2]), seg);
    // through the wall: floor, roof, sides, as wide as the door
    LQ([0, 0, -W2], [UA, 0, 0], [0, 0, 2 * W2], [0, 1, 0], 2);
    LQ([0, DH, -W2], [UA, 0, 0], [0, 0, 2 * W2], [0, -1, 0], 2);
    LQ([0, 0, -W2], [UA, 0, 0], [0, DH, 0], [0, 0, 1], 2);
    LQ([0, 0, W2], [UA, 0, 0], [0, DH, 0], [0, 0, -1], 2);
    // the shaft down, a little wider (SW): its roof, its near side (under the lip, and beside the passage), far side, two sides
    LQ([UA, DH, -SW], [UB - UA, 0, 0], [0, 0, 2 * SW], [0, -1, 0], 2);
    LQ([UA, RM.y1, -SW], [0, 0, 2 * SW], [0, -RM.y1, 0], [1, 0, 0], 2);
    LQ([UA, 0, -SW], [0, 0, SW - W2], [0, DH, 0], [1, 0, 0], 1);
    LQ([UA, 0, W2], [0, 0, SW - W2], [0, DH, 0], [1, 0, 0], 1);
    LQ([UB, RM.y1, -SW], [0, 0, 2 * SW], [0, DH - RM.y1, 0], [-1, 0, 0], 4);
    LQ([UA, RM.y1, -SW], [UB - UA, 0, 0], [0, DH - RM.y1, 0], [0, 0, 1], 4);
    LQ([UA, RM.y1, SW], [UB - UA, 0, 0], [0, DH - RM.y1, 0], [0, 0, -1], 4);
    // the slot room
    const ru = RM.u1 - RM.u0, rh = RM.y1 - RM.y0, rv = 2 * RM.v;
    LQ([RM.u0, RM.y0, -RM.v], [ru, 0, 0], [0, 0, rv], [0, 1, 0], 6);
    LQ([RM.u0, RM.y0, -RM.v], [ru, 0, 0], [0, rh, 0], [0, 0, 1], 6);
    LQ([RM.u0, RM.y0, RM.v], [ru, 0, 0], [0, rh, 0], [0, 0, -1], 6);
    LQ([RM.u0, RM.y0, -RM.v], [0, 0, rv], [0, rh, 0], [1, 0, 0], 4);
    // its roof, with the shaft's square mouth at the near end
    LQ([RM.u0, RM.y1, -RM.v], [UB - RM.u0, 0, 0], [0, 0, RM.v - SW], [0, -1, 0], 2);
    LQ([RM.u0, RM.y1, SW], [UB - RM.u0, 0, 0], [0, 0, RM.v - SW], [0, -1, 0], 2);
    LQ([UB, RM.y1, -RM.v], [RM.u1 - UB, 0, 0], [0, 0, rv], [0, -1, 0], 6);
    // its end wall, with three round holes
    {
      const sh = new THREE.Shape(); sh.moveTo(-RM.v, RM.y0); sh.lineTo(RM.v, RM.y0); sh.lineTo(RM.v, RM.y1); sh.lineTo(-RM.v, RM.y1); sh.closePath();
      for (const s of slots) { const h = new THREE.Path(); h.absarc(s.v, SLOTY, SLOTR, 0, Math.PI * 2, true); sh.holes.push(h); }
      const g = new THREE.ShapeGeometry(sh, 24).toNonIndexed(), pa = g.attributes.position.array, n = Wv(-1, 0, 0);
      const flip = (() => { const a = Wv(0, 0, 1), b = [0, 1, 0]; const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return c[0] * n[0] + c[2] * n[2] < 0; })();
      for (let k = 0; k < pa.length; k += 9) { const v = [0, 1, 2].map((m) => W(RM.u1, pa[k + m * 3 + 1], pa[k + m * 3])); if (flip) tri(v[0], v[2], v[1], n); else tri(v[0], v[1], v[2], n); col.push(...v[0], ...v[1], ...v[2]); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('light', new THREE.Float32BufferAttribute(L, 3));
    scene.add(new THREE.Mesh(geo, mazeMat));
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(col, 3)); addCollider(cg, null);
    // the slots: a short dark socket behind each hole, a coloured rim round it
    const sock = new THREE.MeshBasicMaterial({ color: 0x020606, side: THREE.BackSide }), face = Math.atan2(FX, FZ);
    for (const s of slots) {
      const cyl = new THREE.CylinderGeometry(SLOTR * 0.8, SLOTR + 0.004, 0.07, 24, 1, false); cyl.rotateX(Math.PI / 2);   // wide end at the hole, narrowing away from it (was the other way round: void showed round the hole's edge)
      const m = new THREE.Mesh(cyl, sock); m.position.set(...W(RM.u1 + 0.035, SLOTY, s.v)); m.rotation.y = face; scene.add(m);
      const hex = SLOT_HEX[s.c];
      s.base = new THREE.Color(hex); { const hsl = {}; s.base.getHSL(hsl); s.base.setHSL(hsl.h, 1, 0.5); } s.base.r /= 0.55; s.base.g /= 0.98; s.base.b /= 1.02;   // (always seen under water, where the picture loses red: js/playroom.js grade)
      s.mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.2, emissive: s.base.clone(), emissiveIntensity: 0.35 });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(SLOTR + 0.006, 0.0085, 12, 40), s.mat); rim.rotation.y = face; rim.position.set(...W(RM.u1 - 0.004, SLOTY, s.v)); scene.add(rim);
      s.rim = rim; s.rimAt = rim.position.clone();
    }
    // the door's frame on the maze side: a little arched surround in white tile, and the shut door in it
    const y0 = D.y0;
    const frameM = std({ color: 0x9dbcb3, roughness: 0.5, metalness: 0.1 });   // (close to the tiles: it should not catch the eye)
    const fr = new THREE.Shape(); const fw = W2 + 0.018, fh = DH + 0.018;
    fr.moveTo(-fw, 0); fr.lineTo(fw, 0); fr.lineTo(fw, fh - fw); fr.absarc(0, fh - fw, fw, 0, Math.PI, false); fr.lineTo(-fw, 0);
    const ho = new THREE.Path(); ho.moveTo(-W2, 0); ho.lineTo(-W2, DH - W2); ho.absarc(0, DH - W2, W2, Math.PI, 0, true); ho.lineTo(W2, 0); ho.lineTo(-W2, 0); fr.holes.push(ho);
    const fg = new THREE.ExtrudeGeometry(fr, { depth: 0.012, bevelEnabled: false, curveSegments: 16 });
    const fm = new THREE.Mesh(fg, frameM); fm.rotation.y = DOOR_SHUT; fm.position.set(...W(-0.001, 0, 0)); scene.add(fm);
    // (the wall itself, with the hole: js/playroom.js builds it into the maze, with the same arch, see doorShape)
    const ds = new THREE.Shape(); ds.moveTo(0, 0); ds.lineTo(2 * W2, 0); ds.lineTo(2 * W2, DH - W2); ds.absarc(W2, DH - W2, W2, 0, Math.PI, false); ds.lineTo(0, 0);
    const dg = new THREE.ExtrudeGeometry(ds, { depth: 0.008, bevelEnabled: false, curveSegments: 12 });
    const xa = [Math.cos(DOOR_SHUT), 0, -Math.sin(DOOR_SHUT)];   // the leaf's own x axis, shut: along the wall
    const hp = W(-0.002, 0.003, 0);
    const piv = new THREE.Group(); piv.position.set(hp[0] + xa[0] * W2, hp[1], hp[2] + xa[2] * W2); piv.rotation.y = DOOR_SHUT; scene.add(piv);
    const leafM = std({ color: 0x9fb3ae, roughness: 0.45, metalness: 0.55 });
    const dm = new THREE.Mesh(dg, leafM); dm.position.set(-2 * W2, 0, -0.004); piv.add(dm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 12, 8), std({ color: 0xc9b27a, roughness: 0.3, metalness: 0.8 })); knob.position.set(-1.65 * W2, DH * 0.42, 0.011); piv.add(knob);
    DOOR.piv = piv;
  }
  // the door's opening, for js/playroom.js to cut out of the maze wall, in the wall's own (across, y) plane: across = x for a wall facing z, z for one facing x
  const doorShape = () => { const c = FZ !== 0 ? D.x : D.z, p = new THREE.Path(); p.moveTo(c - W2, D.y0); p.lineTo(c + W2, D.y0); p.lineTo(c + W2, D.y0 + DH - W2); p.absarc(c, D.y0 + DH - W2, W2, 0, Math.PI, false); p.lineTo(c - W2, D.y0); return p; };
  const doorAt = (u, y, v) => new V3(...W(u, y, v));
  const doorYaw = Math.atan2(-FX, -FZ);   // the player's yaw that looks through the door

  /* ---------------------------------------------------------------- */
  /* the lever and the chalk beside it                                 */
  /* ---------------------------------------------------------------- */
  const LV = { x: 1.05, y: 0.4, z: Z2 - 0.004, t: 0, pulled: false, group: null, arm: null };
  {
    const g = new THREE.Group(); g.position.set(LV.x, LV.y, LV.z); g.rotation.y = Math.PI; scene.add(g); LV.group = g;
    const steel = std({ color: 0x4d5653, roughness: 0.45, metalness: 0.85 }), dark = std({ color: 0x1b1f1e, roughness: 0.7, metalness: 0.4 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.014), steel); plate.position.z = 0.007; g.add(plate);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.2, 0.004), dark); slot.position.z = 0.0145; g.add(slot);
    for (const [x, y] of [[-0.042, 0.122], [0.042, 0.122], [-0.042, -0.122], [0.042, -0.122]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 10), steel); b.rotation.x = Math.PI / 2; b.position.set(x, y, 0.016); g.add(b); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 18), steel); hub.rotation.x = Math.PI / 2; hub.position.z = 0.03; g.add(hub);
    const arm = new THREE.Group(); arm.position.z = 0.03; g.add(arm); LV.arm = arm;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.17, 12), steel); rod.position.set(0, 0.085, 0.012); arm.add(rod);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.04, 6, 14), std({ color: 0xb2261d, roughness: 0.55 })); grip.position.set(0, 0.18, 0.012); arm.add(grip);
    arm.rotation.z = 0;   // up; pulled: down (rotation.x tips it out and down toward you)
    for (const m of [plate, slot, hub, rod, grip]) { m.castShadow = true; m.receiveShadow = true; }
    // "pull" and a curling arrow, in white chalk, handwritten (Gochi Hand, loaded by playroom.html, or any hand font there is)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const cx = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const draw = () => {
      cx.clearRect(0, 0, 512, 512); const r = (() => { let a = 77; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
      const chalk = (fn) => { for (let k = 0; k < 7; k++) { cx.save(); cx.translate((r() - 0.5) * 3, (r() - 0.5) * 3); cx.globalAlpha = 0.16 + r() * 0.1; fn(); cx.restore(); } };
      cx.fillStyle = '#ffffff'; cx.strokeStyle = '#ffffff'; cx.lineCap = 'round'; cx.lineJoin = 'round';
      chalk(() => { cx.font = "150px 'Gochi Hand', 'Segoe Print', 'Comic Sans MS', cursive"; cx.textAlign = 'left'; cx.textBaseline = 'alphabetic'; cx.save(); cx.translate(40, 190); cx.rotate(-0.08); cx.fillText('pull', 0, 0); cx.restore(); });
      // the arrow: from under the word, curling round and down past the lever's handle, head pointing down
      chalk(() => { cx.lineWidth = 13; cx.beginPath(); cx.moveTo(150, 235); cx.bezierCurveTo(120, 300, 190, 340, 280, 350); cx.bezierCurveTo(380, 362, 440, 400, 440, 470); cx.stroke();
        cx.beginPath(); cx.moveTo(400, 430); cx.lineTo(442, 482); cx.lineTo(478, 424); cx.stroke(); });
      // chalk grain: knock little holes out of it
      cx.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 2600; k++) { cx.globalAlpha = 0.35 + r() * 0.5; cx.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); } cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
      tex.needsUpdate = true;
    };
    draw(); try { if (document.fonts && document.fonts.load) document.fonts.load("150px 'Gochi Hand'").then(draw, () => {}); } catch (e) { /* keep the fallback hand */ }
    const chalkM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xd8dedb, toneMapped: false });
    const cp = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), chalkM); cp.position.set(-0.2, 0.06, 0.002); g.add(cp);   // (the group faces -z: its -x is the hall's +x, beside the lever)
    LV.chalk = cp;
    g.visible = false;
    // once the lever is up and not yet pulled (user 2026-12-15): it glows and a warm spot picks it out of the dimmed hall, so it is easy to find.
    // The spot is made now at 0 (a light added later would make every material recompile); LV.k (0..1) is that state, eased, js/playroom.js dims its lamps by it
    LV.gripM = grip.material; LV.plateM = plate.material = steel.clone(); hub.material = LV.plateM;
    const hl = new THREE.SpotLight(0xffc98a, 0, 5, 0.42, 0.7, 2); hl.position.set(LV.x, LV.y + 1.6, LV.z - 1.1); hl.target.position.set(LV.x - 0.08, LV.y, LV.z); scene.add(hl); scene.add(hl.target); LV.hl = hl;
    const hcv = document.createElement('canvas'); hcv.width = hcv.height = 128; const hx = hcv.getContext('2d'), hgr = hx.createRadialGradient(64, 64, 0, 64, 64, 64);
    hgr.addColorStop(0, 'rgba(255,214,160,1)'); hgr.addColorStop(0.35, 'rgba(255,170,110,0.45)'); hgr.addColorStop(1, 'rgba(255,140,90,0)'); hx.fillStyle = hgr; hx.fillRect(0, 0, 128, 128);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hcv), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.position.set(0, 0.06, 0.001); halo.userData.noGlitch = true; halo.visible = false; g.add(halo); LV.halo = halo;
    LV.k = 0;
  }
  function leverGlow(dt) {
    const want = LV.group.visible && !LV.pulled && FL.state === 0 ? 1 : 0;
    LV.k += (want - LV.k) * Math.min(1, dt * (want ? 0.8 : 2.5)); if (Math.abs(want - LV.k) < 0.002) LV.k = want;
    const k = LV.k, pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
    LV.gripM.emissive.setRGB(1, 0.18, 0.1); LV.gripM.emissiveIntensity = k * (1.6 + 1.4 * pulse);
    LV.plateM.emissive.setRGB(1, 0.75, 0.5); LV.plateM.emissiveIntensity = k * 0.12 * pulse;
    LV.hl.intensity = k * 9; LV.halo.visible = k > 0.01; LV.halo.material.opacity = k * 0.7 * pulse;
  }

  /* ---------------------------------------------------------------- */
  /* the ceiling panel that comes down, the hole, the shaft above      */
  /* ---------------------------------------------------------------- */
  const HOLE = o.hole, HS = 0.3, SH_TOP = H + 2.2, SH_W = H + 0.85;   // shaft: up to SH_TOP; when the hall is full the water stands at SH_W in it
  const inShaftXZ = (x, z) => Math.abs(x - HOLE.x) < HS && Math.abs(z - HOLE.z) < HS;
  const panel = { g: null, s: 0, vy: 0, vx: 0, vz: 0, wx: 0, wz: 0, state: 0, sunk: 0, splashed: false };
  {
    const g = new THREE.Group(); g.position.set(HOLE.x, H - 0.001, HOLE.z); scene.add(g); panel.g = g;
    const pg = new THREE.PlaneGeometry(2 * HS, 2 * HS); pg.rotateX(Math.PI / 2);
    { const uv = pg.attributes.uv, p = pg.attributes.position; for (let k = 0; k < uv.count; k++) { const x = p.getX(k) + HOLE.x, z = p.getZ(k) + HOLE.z; uv.setXY(k, (x + RX) / (2 * RX), (z - Z1) / (Z2 - Z1)); } }
    const under = new THREE.Mesh(pg, o.ceilMat); g.add(under);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2 * HS - 0.01, 0.035, 2 * HS - 0.01), std({ color: 0x6f7770, roughness: 0.95 })); body.position.y = 0.019; g.add(body);
    for (const m of [under, body]) { m.castShadow = true; m.receiveShadow = true; }
    // the shaft: rough dark render, wet, light coming down from somewhere above
    const sm = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uT; varying vec3 vW; ${NOISE}
      void main(){
        float up = clamp((vW.y - ${H.toFixed(2)}) / ${(SH_TOP - H).toFixed(2)}, 0.0, 1.0);
        vec2 q = vec2(vW.x + vW.z, vW.y);
        float n = pfF(q * 9.0), wet = smoothstep(0.45, 0.8, pfF(vec2(q.x * 5.0, q.y * 1.2 + uT * 0.05)));
        vec3 base = mix(vec3(0.045, 0.06, 0.055), vec3(0.11, 0.13, 0.12), n);
        float ring = step(0.92, fract(vW.y * 2.2)) * 0.5;
        vec3 col = base * (0.55 + 2.2 * up * up) * (1.0 - ring * 0.6) + vec3(0.05, 0.12, 0.1) * wet * up;
        gl_FragColor = vec4(col, 1.0);
      }`,
      side: THREE.DoubleSide,
    });
    panel.shaftMat = sm;
    const len = SH_TOP - H;
    for (const [dx, dz, ry] of [[-HS, 0, Math.PI / 2], [HS, 0, -Math.PI / 2], [0, -HS, 0], [0, HS, Math.PI]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2 * HS, len), sm); w.position.set(HOLE.x + dx, H + len / 2, HOLE.z + dz); w.rotation.y = ry; scene.add(w);
      w.updateMatrixWorld(true); addCollider(w.geometry, w.matrixWorld);
    }
    // the top: a far-off grey-green light through a grille
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(2 * HS, 2 * HS), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.5, 0.45) })); lid.rotation.x = Math.PI / 2; lid.position.set(HOLE.x, SH_TOP - 0.01, HOLE.z); scene.add(lid);
    const grille = new THREE.Group(); grille.position.set(HOLE.x, SH_TOP - 0.03, HOLE.z); scene.add(grille);
    for (let k = -4; k <= 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 2 * HS), std({ color: 0x111513, roughness: 0.6, metalness: 0.6 })); b.position.x = k * 0.065; grille.add(b); }
    { const cap = new THREE.PlaneGeometry(2 * HS, 2 * HS); cap.rotateX(Math.PI / 2); const m = new THREE.Mesh(cap); m.position.set(HOLE.x, SH_TOP, HOLE.z); m.updateMatrixWorld(true); addCollider(m.geometry, m.matrixWorld); }
  }

  // once the hall is full: light falling down the shaft into the water, the way out
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uOn: { value: 0 } },
    vertexShader: `varying vec3 vW, vN; varying float vS; void main(){ vS = -position.y; vN = normalize(vec3(position.x, 0.0, position.z)); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT, uOn; varying vec3 vW, vN; varying float vS; ${NOISE}
    void main(){
      float rays = pfN(vec2(atan(vW.z - ${HOLE.z.toFixed(2)}, vW.x - ${HOLE.x.toFixed(2)}) * 5.0, uT * 0.4)) * 0.7 + 0.3;
      float face = pow(abs(dot(vN, normalize(cameraPosition - vW))), 2.0);
      float a = (1.0 - vS) * (1.0 - vS) * rays * uOn * 0.12 * face;
      gl_FragColor = vec4(vec3(0.55, 0.9, 0.8) * a, 1.0);
    }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.CylinderGeometry(HS * 1.2, 1.4, 1, 32, 8, true); beamGeo.translate(0, -0.5, 0);
  const beam = new THREE.Mesh(beamGeo, beamMat); beam.scale.y = H - 0.2; beam.position.set(HOLE.x, H, HOLE.z); beam.visible = false; beam.renderOrder = 5; scene.add(beam);

  /* ---------------------------------------------------------------- */
  /* the rising water                                                  */
  /* ---------------------------------------------------------------- */
  const FL = { state: 0, y: WATER_Y, t: 0, startY: WATER_Y };
  const WU = { uWLevel: { value: -99 }, uWDen: { value: 0.34 }, uWCol: { value: new THREE.Color(0.04, 0.15, 0.2) }, uWBox: { value: new THREE.Vector4(-RX - 0.6, RX + 0.6, Z0 - 0.6, Z2 + 0.3) }, uWT: { value: 0 },
    uWWet: { value: [0, 1].map((k) => { const r = (o.wet || [])[k]; return r ? new THREE.Vector4(r[0], r[1], r[2], r[3]) : new THREE.Vector4(1e5, -1e5, 1e5, -1e5); }) } };   // the slide tunnels behind the walls fill too (js/playroom.js passes them as o.wet)
  const IMP = []; for (let i = 0; i < NIMP; i++) IMP.push(new THREE.Vector4(0, 0, 0, 0.05));
  const SU = { uT: WU.uWT, uImp: { value: IMP } };
  const lampU = lampXZ.map(([x, z]) => new V3(x, H, z));
  const LIT = `float pfLit(vec3 w){ float s = 0.08; ${lampU.map((l, k) => `{ vec3 d = vec3(${l.x.toFixed(3)}, ${l.y.toFixed(3)}, ${l.z.toFixed(3)}) - w; float r2 = dot(d, d); s += ${k === 2 ? '0.8 * ' : ''}max(d.y, 0.0) / sqrt(r2) * 14.0 / r2; }`).join(' ')} return s; }`;
  // the surface, seen from above: physically based, see-through, bending what is under it
  const surfMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.035, metalness: 0, transmission: 1, ior: 1.333, thickness: 0.9,
    attenuationColor: new THREE.Color(0.42, 0.86, 0.8), attenuationDistance: 1.6, specularIntensity: 1, envMapIntensity: 1.15, side: THREE.FrontSide });
  surfMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = SU.uT; sh.uniforms.uImp = SU.uImp;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${WAVE}\nvarying vec3 vPfW;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec4 pw = modelMatrix * vec4(transformed, 1.0); transformed.y += wH(pw.xz); vPfW = (modelMatrix * vec4(transformed, 1.0)).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${WAVE}\n${NOISE}\nvarying vec3 vPfW;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 nw = wN(vPfW.xz);
        vec2 q = vPfW.xz * 7.0 + vec2(uT * 0.31, -uT * 0.23); float e = 0.07;
        float a0 = pfN(q), ax = pfN(q + vec2(e, 0.0)), az = pfN(q + vec2(0.0, e));
        nw = normalize(nw + vec3(-(ax - a0), 0.0, -(az - a0)) * 0.35);
        normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`);
  };
  surfMat.customProgramCacheKey = () => 'pf-surface-1';
  const SEG_X = 144, SEG_Z = 300;
  const surfGeo = new THREE.PlaneGeometry(2 * RX, Z2 - Z0, SEG_X, SEG_Z); surfGeo.rotateX(-Math.PI / 2); surfGeo.translate(0, 0, (Z0 + Z2) / 2);
  const surf = new THREE.Mesh(surfGeo, surfMat); surf.visible = false; surf.frustumCulled = false; surf.renderOrder = 1; scene.add(surf);
  // the same surface from below: Snell's window overhead, a dim mirror of the water all round it
  const underMat = new THREE.ShaderMaterial({
    uniforms: { uT: SU.uT, uImp: SU.uImp, uLevel: WU.uWLevel },
    vertexShader: `${WAVE} varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); w.y += wH(w.xz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${WAVE} ${CAUSTIC} ${LIT} varying vec3 vW;
    void main(){
      vec3 n = -wN(vW.xz);
      vec3 v = normalize(vW - cameraPosition);
      vec3 rf = refract(v, n, 1.333);
      float win = dot(rf, rf) > 0.0 ? 1.0 : 0.0;
      float edge = smoothstep(0.0, 0.25, rf.y) * win;
      float c = caus(vW.xz * 0.5, uT * 0.5);
      float lit = pfLit(vW);
      vec3 mirror = vec3(0.02, 0.075, 0.1) * (0.35 + 0.5 * lit) + vec3(0.35, 0.6, 0.65) * (pow(caus(vW.xz * 1.1 + n.xz * 3.0, uT * 0.6), 0.5) * 0.22 + c * 0.08) * (0.4 + 0.4 * min(lit, 2.0));
      vec3 sky = vec3(0.7, 0.95, 0.88) * (0.18 + 0.5 * lit) * (0.7 + 0.6 * c);
      float a = mix(0.93, 0.18, edge);
      gl_FragColor = vec4(mix(mirror, sky, edge), a);
    }`,
    side: THREE.BackSide, transparent: true, depthWrite: false,
  });
  const underS = new THREE.Mesh(surfGeo, underMat); underS.visible = false; underS.frustumCulled = false; scene.add(underS);
  // the same in the shaft, once the hall is full
  const shaftGeo = new THREE.PlaneGeometry(2 * HS, 2 * HS, 24, 24); shaftGeo.rotateX(-Math.PI / 2);
  const shaftTop = new THREE.Mesh(shaftGeo, surfMat); shaftTop.position.set(HOLE.x, SH_W, HOLE.z); shaftTop.visible = false; scene.add(shaftTop);
  const shaftUnder = new THREE.Mesh(shaftGeo, underMat); shaftUnder.position.copy(shaftTop.position); shaftUnder.visible = false; scene.add(shaftUnder);
  // foam where the streams land, drifting off in streaks
  const foamMat = new THREE.ShaderMaterial({
    uniforms: { uT: SU.uT, uImp: SU.uImp },
    vertexShader: `${WAVE} varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); w.y += wH(w.xz) + 0.004; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform vec4 uImp[${NIMP}]; ${NOISE} ${LIT} varying vec3 vW;
    void main(){
      float f = 0.0;
      for (int i = 0; i < ${NIMP}; i++) { vec4 I = uImp[i]; if (I.z <= 0.0) continue; vec2 d = vW.xz - I.xy; float r = length(d);
        float ang = atan(d.y, d.x);
        float n = pfF(vec2(ang * 3.0 + I.x * 7.0, r * 9.0 - uT * 1.6)) * 0.7 + pfF(vW.xz * 26.0 + uT * 0.4) * 0.5;
        float reach = I.w * 2.2 + 0.18 * I.z;
        f += I.z * smoothstep(reach, reach * 0.25, r) * smoothstep(0.35, 0.75, n + 0.25 * smoothstep(reach * 0.6, 0.0, r)); }
      f = clamp(f, 0.0, 1.0);
      float lit = pfLit(vW);
      gl_FragColor = vec4(vec3(0.88, 0.97, 0.94) * (0.3 + 0.7 * min(lit, 1.6)), f * 0.85);
    }`,
    transparent: true, depthWrite: false,
  });
  const foam = new THREE.Mesh(surfGeo, foamMat); foam.visible = false; foam.frustumCulled = false; foam.renderOrder = 2; scene.add(foam);

  // the streams: from cracks all over the ceiling, and the big one through the hole
  const streamMat0 = new THREE.ShaderMaterial({
    uniforms: { uT: SU.uT, uLen: { value: 1 }, uR0: { value: 0.01 }, uR1: { value: 0.02 }, uOn: { value: 0 }, uSeed: { value: 0 }, uTurb: { value: 0 } },
    // (user 2026-12-17: falling water like a fluid simulation) a free-falling jet: the water speeds up under gravity, v = sqrt(v0^2 + 2gd),
    // so by continuity a thin leak narrows (r ~ sqrt(v0 / v)) and its ripples grow until it pinches off into drops (Plateau-Rayleigh);
    // the big torrent takes in air and spreads white. Every surface feature is carried with the water (looked up at the time it left
    // the ceiling, t - tau(d)), so it stretches as it falls instead of sliding down a fixed tube.
    vertexShader: `uniform float uT, uLen, uR0, uR1, uOn, uSeed, uTurb; varying float vS, vTau; varying vec3 vW, vN; varying float vA; ${NOISE}
    void main(){
      float s = -position.y, d = s * uLen, ang = atan(position.z, position.x);
      float v0 = mix(0.45, 1.6, uTurb), v = sqrt(v0 * v0 + 19.6 * d), tau = (v - v0) / 9.8;
      float rJet = uR0 * max(sqrt(v0 / v), 0.45);
      float rAir = mix(uR0, uR1 * 1.2, sqrt(s));
      float r = mix(rJet, rAir, smoothstep(0.35, 0.9, uTurb)) * uOn;
      vec2 ca = vec2(cos(ang), sin(ang)) * 1.3;   // (noise round the stream without a seam)
      float ph = uT - tau;                          // when this bit of water left the ceiling
      float grow = min(exp(tau * 6.0) * 0.03, 0.9); // ripples grow on the way down
      float lump = pfN(ca * 0.6 + vec2(ph * 9.0 + uSeed, uSeed)) - 0.5, lump2 = pfN(ca * 2.2 + vec2(ph * 23.0, uSeed * 3.0)) - 0.5;
      float neck = sin(ph * 38.0 + uSeed * 5.0);    // varicose necking of the thin jets
      r *= 1.0 + (0.1 + grow * (1.0 - 0.75 * uTurb)) * lump * 1.4 + grow * (1.0 - uTurb) * 0.8 * neck + s * 0.45 * uTurb * lump2;
      vec3 p = vec3(position.x * r, -d, position.z * r);
      float sway = tau * tau * (0.05 + uTurb * 0.12);
      p.x += sin(ph * 2.1 + uSeed) * sway; p.z += cos(ph * 1.7 + uSeed * 1.7) * sway;
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(vec3(position.x, 0.0, position.z)); vS = s; vA = ang; vTau = tau;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    fragmentShader: `uniform float uT, uLen, uOn, uSeed, uTurb; varying float vS, vTau; varying vec3 vW, vN; varying float vA; ${NOISE} ${LIT}
    void main(){
      float d = vS * uLen, ph = uT - vTau;
      float st = pfF(vec2(vA * 2.2 + uSeed, ph * 9.0));
      float st2 = pfN(vec2(vA * 6.0 - uSeed, ph * 24.0));
      float grow = min(exp(vTau * 6.0) * 0.03, 1.0);
      if (grow > 0.25 && pfN(vec2(vA * 3.0 + uSeed, ph * 30.0)) < (grow - 0.25) * (1.2 - uTurb * 0.9)) discard;   // pinching off into drops
      vec3 v = normalize(cameraPosition - vW);
      float fres = pow(max(1.0 - abs(dot(v, vN)), 0.0), 2.2);
      float streak = smoothstep(0.5, 0.85, st) * 0.7 + smoothstep(0.6, 0.95, st2) * 0.5;
      float lit = pfLit(vW);
      float aer = clamp(uTurb * 0.55 + streak * 0.6, 0.0, 1.0);
      vec3 col = mix(vec3(0.42, 0.68, 0.66), vec3(0.95, 1.0, 0.98), aer) * (0.25 + 0.75 * min(lit, 1.8));
      col += vec3(1.2) * pow(max(dot(reflect(-v, vN), normalize(vec3(0.0, 1.0, 0.0))), 0.0), 12.0) * lit * 0.3;
      float a = clamp(0.12 + 0.55 * fres + 0.5 * streak + uTurb * 0.35, 0.0, 0.94) * uOn * smoothstep(0.0, 0.03, vS);
      gl_FragColor = vec4(col, a);
    }`,
    transparent: true, depthWrite: false,
  });
  const streamGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 72, true); streamGeo.translate(0, -0.5, 0);
  // the cracks: spread over both halls, kept off the lamps; one stream each (the hole's own, much bigger, is the last one)
  const LEAKS = [[-5.4, 9.3], [4.9, 11.6], [-3.6, 20.9], [2.7, 18.2], [6.1, 23.4], [-6.2, 16.0], [1.4, 8.4], [5.5, 3.5], [-4.8, 1.2], [-1.6, -3.2], [3.9, -1.9], [0.8, 23.9], [-2.8, 13.0]];
  const streams = LEAKS.map(([x, z], k) => ({ x, z, k, r0: 0.012 + rnd() * 0.008, r1: 0.028 + rnd() * 0.02, turb: 0.1 + rnd() * 0.2, on: 0, start: 2.0 + k * 0.75 + rnd() * 0.8, hitY: 0, mesh: null, mat: null, stain: null, dripT: rnd() }))
    .concat([{ x: HOLE.x, z: HOLE.z, k: 99, r0: 0.17, r1: 0.26, turb: 1, on: 0, start: 0.75, hitY: 0, mesh: null, mat: null, big: true, dripT: 0 }]);
  const stainTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(10,14,12,0.85)'); gr.addColorStop(0.35, 'rgba(25,32,28,0.55)'); gr.addColorStop(1, 'rgba(40,50,44,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(5,8,7,0.9)'; g.lineWidth = 2; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(64, 64); let x = 64, y = 64; const a = k * 1.05 + 0.3; for (let s = 0; s < 6; s++) { x += Math.cos(a + (Math.random() - 0.5) * 0.9) * 8; y += Math.sin(a + (Math.random() - 0.5) * 0.9) * 8; g.lineTo(x, y); } g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const s of streams) {
    s.mat = streamMat0.clone(); s.mat.uniforms.uT = SU.uT; s.mat.uniforms.uSeed.value = s.k * 1.37 + 0.4; s.mat.uniforms.uTurb.value = s.turb; s.mat.uniforms.uR0.value = s.r0; s.mat.uniforms.uR1.value = s.r1;
    s.mesh = new THREE.Mesh(streamGeo, s.mat); s.mesh.position.set(s.x, H - 0.005, s.z); s.mesh.visible = false; s.mesh.frustumCulled = false; s.mesh.renderOrder = 3; scene.add(s.mesh);
    if (!s.big) { const sg = new THREE.PlaneGeometry(0.5, 0.5); sg.rotateX(Math.PI / 2); s.stain = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: stainTex, transparent: true, depthWrite: false, opacity: 0 })); s.stain.position.set(s.x, H - 0.008, s.z); s.stain.rotation.y = rnd() * 6; s.stain.visible = false; scene.add(s.stain); }
  }
  // baked water (user 2026-12-18): each stream plays a loop simulated once in Blender (js/fluidvat.js, bake_fluid/ in the game folder)
  // instead of the jet shader above, which stays as it is until the bake has loaded (or if it can't be)
  const vatFrag = streamMat0.fragmentShader.split('\n').filter((l) => !l.includes('pinching off into drops')).join('\n')
    .replace('varying float vA;', 'varying float vA; varying float vR;').replace('void main(){', 'void main(){ if (vR < 0.0012) discard;')
    .replace('12.0) * lit * 0.3;', '12.0) * min(lit, 1.8) * 0.3;')
    .replace('gl_FragColor = vec4(col, a);', 'vec4 o = vec4(clamp(col, 0.0, 2.0), clamp(a, 0.0, 1.0)); if (any(equal(floatBitsToUint(o) & uvec4(0x7f800000u), uvec4(0x7f800000u)))) discard; gl_FragColor = o;');   // (and never a NaN pixel)   // (baked normals tilt up to the lamps: keep the glint from blowing out into bloom squares)
  for (const [name, big] of [['pour_big', true], ['pour_leak', false]]) loadStreamVAT(name).then((v) => {
    for (const s of streams) { if (!!s.big !== big) continue;
      const m = new THREE.ShaderMaterial({ uniforms: Object.assign({}, s.mat.uniforms, vatUniforms(v, big ? 1 : s.r0 / v.meta.inR, Math.random() * v.meta.nf, Math.random() * 6.283)),
        vertexShader: VAT_VERT, fragmentShader: vatFrag, transparent: true, depthWrite: false });
      s.mat.dispose(); s.mat = m; s.mesh.material = m; s.mesh.geometry = v.geo; }
  }).catch((e) => console.warn('baked water not loaded, the jet shader stays', e));


  // spray and splashes: one pool of droplets, moved here, drawn as soft round sprites
  const NP = 3600, pMax = new Float32Array(NP), pPos = new Float32Array(NP * 3), pVel = new Float32Array(NP * 3), pLife = new Float32Array(NP), pAge = new Float32Array(NP), pSize = new Float32Array(NP), pA = new Float32Array(NP), pFloor = new Float32Array(NP);
  let pNext = 0;
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('aA', new THREE.BufferAttribute(pA, 1));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aSize, aA; varying float vA; varying vec3 vW; uniform float uScale;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aA; vW = position; gl_PointSize = aSize * uScale / max(-mv.z, 0.05); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vW; ${LIT}
    void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c); if (r > 0.5 || vA <= 0.0) discard;
      float body = smoothstep(0.5, 0.2, r), rim = smoothstep(0.32, 0.45, r) * smoothstep(0.5, 0.44, r), spec = smoothstep(0.16, 0.0, length(c - vec2(-0.13, -0.15)));
      float lit = min(pfLit(vW), 1.8);
      vec3 col = vec3(0.62, 0.86, 0.82) * (0.3 + 0.6 * lit) + vec3(1.0) * (rim * 0.35 + spec * 0.9) * (0.4 + 0.6 * lit);
      gl_FragColor = vec4(col, (body * 0.42 + rim * 0.35 + spec * 0.6) * vA); }`,
    transparent: true, depthWrite: false,
  });
  // specks hanging in the water round your eyes once you are under (user 2026-12-16: more real under water): a box of them that wraps with the camera
  const SN = 1400, snPos = new Float32Array(SN * 3); for (let i = 0; i < SN * 3; i++) snPos[i] = Math.random();
  const snGeo = new THREE.BufferGeometry(); snGeo.setAttribute('position', new THREE.BufferAttribute(snPos, 3));
  const snMat = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new V3() }, uT: { value: 0 }, uL: WU.uWLevel, uScale: pMat.uniforms.uScale, uOn: { value: 0 } },
    vertexShader: `uniform vec3 uCam; uniform float uT, uL, uScale; varying float vA;
    void main(){ const float B = 7.0; vec3 q = position * B + vec3(sin(uT * 0.11 + position.y * 40.0) * 0.4, -uT * 0.018, cos(uT * 0.09 + position.x * 37.0) * 0.4);
      vec3 w = uCam + mod(q - uCam + B * 0.5, B) - B * 0.5; vec4 mv = viewMatrix * vec4(w, 1.0); float d = -mv.z;
      vA = smoothstep(0.15, 0.6, d) * (1.0 - smoothstep(2.0, 3.4, d)) * step(w.y, uL - 0.02);
      gl_PointSize = (0.006 + 0.006 * fract(position.z * 91.7)) * uScale / max(d, 0.05); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uOn; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5 || vA <= 0.0) discard; gl_FragColor = vec4(vec3(0.62, 0.86, 0.8), smoothstep(0.5, 0.1, r) * vA * 0.35 * uOn); }`,
    transparent: true, depthWrite: false,
  });
  const snow = new THREE.Points(snGeo, snMat); snow.frustumCulled = false; snow.renderOrder = 4; snow.visible = false; snow.userData.noGlitch = true; scene.add(snow);
  const pts = new THREE.Points(pGeo, pMat); pts.frustumCulled = false; pts.renderOrder = 4; pts.visible = false; scene.add(pts);
  function emit(x, y, z, vx, vy, vz, life, size, floorY, alpha = 1) {
    const i = pNext; pNext = (pNext + 1) % NP; const o3 = i * 3;
    pPos[o3] = x; pPos[o3 + 1] = y; pPos[o3 + 2] = z; pVel[o3] = vx; pVel[o3 + 1] = vy; pVel[o3 + 2] = vz; pLife[i] = life; pAge[i] = 0; pSize[i] = size; pA[i] = alpha; pMax[i] = alpha; pFloor[i] = floorY;
  }
  function stepParticles(dt) {
    let live = 0, dirty = false;   // (no droplet in the air, as in the full hall: nothing to upload, nothing to draw)
    for (let i = 0; i < NP; i++) {
      if (pA[i] <= 0) continue; const o3 = i * 3; dirty = true;
      pAge[i] += dt; if (pAge[i] > pLife[i]) { pA[i] = 0; continue; }
      pVel[o3 + 1] -= 9.8 * dt; const drag = 1 - Math.min(1, dt * 0.8); pVel[o3] *= drag; pVel[o3 + 2] *= drag;
      pPos[o3] += pVel[o3] * dt; pPos[o3 + 1] += pVel[o3 + 1] * dt; pPos[o3 + 2] += pVel[o3 + 2] * dt;
      if (pPos[o3 + 1] < pFloor[i] && pVel[o3 + 1] < 0) { pA[i] = 0; continue; }
      pA[i] = pMax[i] * Math.min(1, (pLife[i] - pAge[i]) * 4, pAge[i] * 12 + 0.3); if (pA[i] > 0) live++;
    }
    if (dirty) { pGeo.attributes.position.needsUpdate = true; pGeo.attributes.aA.needsUpdate = true; pGeo.attributes.aSize.needsUpdate = true; }
    pts.visible = live > 0;
  }

  /* ---------------------------------------------------------------- */
  /* everything under the water: tinted by the water you look through, caustics on it */
  /* ---------------------------------------------------------------- */
  // the water's optical constants (absorption, scattering per metre; ambient light; lamp glow strength), shared by everything under it
  const MEDIUM = `#define PF_SA vec3(0.32, 0.075, 0.045)
#define PF_SS vec3(0.030, 0.050, 0.070)
#define PF_AMB 0.2
#define PF_LAMPK 0.14`;
  const patched = new Set();
  function patchMaterials(root) {
    root.traverse((m) => {
      if (!m.isMesh || m === surf || m === shaftTop) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!mat || patched.has(mat) || mat.transmission > 0) continue;
        // lit materials get the caustics too; unlit ones (tunnel insides, vertex-coloured bits, lamp panels) only the water's colour, or they stayed black/bright in it
        const lit = !!mat.isMeshStandardMaterial; if (!lit && !(mat.isMeshBasicMaterial && mat.blending !== THREE.AdditiveBlending)) continue;
        patched.add(mat);
        const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
        mat.onBeforeCompile = (sh, r) => {
          if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(mat, sh, r);
          Object.assign(sh.uniforms, WU);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfWP;')
            .replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 pfw = vec4(transformed, 1.0);
              #ifdef USE_INSTANCING
              pfw = instanceMatrix * pfw;
              #endif
              vPfWP = (modelMatrix * pfw).xyz; }`);
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPfWP; uniform float uWLevel, uWDen, uWT; uniform vec3 uWCol; uniform vec4 uWBox; uniform vec4 uWWet[2];\nbool pfIn(vec4 b, vec3 p) { return p.x > b.x && p.x < b.y && p.z > b.z && p.z < b.w; }\n${CAUSTIC}\n${LIT}\n${MEDIUM}`)
            .replace('#include <fog_fragment>', `#include <fog_fragment>
            if (uWLevel > -50.0 && (pfIn(uWBox, vPfWP) || pfIn(uWWet[0], vPfWP) || pfIn(uWWet[1], vPfWP))) {
              vec3 cp = cameraPosition, fp = vPfWP; float L = uWLevel, dd = distance(cp, fp), path = 0.0;
              if (cp.y < L) path = fp.y < L ? dd : dd * (L - cp.y) / max(fp.y - cp.y, 1e-4);
              else if (fp.y < L) path = dd * (L - fp.y) / max(cp.y - fp.y, 1e-4);
              // (user 2026-12-17: no more flat coat of teal) water as a medium, the way offline and game renderers do it:
              // light is absorbed per colour (pure water: red ~0.3/m, green ~0.06/m, blue ~0.03/m) and scattered a little,
              // so near things keep their own colours, far things sink into the water's glow, and deep things get less light
              if (${lit ? 'fp.y < L' : 'false'}) {   // caustics: bright moving light lines, on what faces up most, fading with depth
                vec3 nW = ${lit ? 'inverseTransformDirection(normal, viewMatrix)' : 'vec3(0.0, 1.0, 0.0)'};
                float dep = L - fp.y, c = caus((fp.xz + nW.xz * 0.2) * 0.55 + fp.y * 0.2, uWT * 0.55) + 0.6 * caus(fp.xz * 0.33 + 0.4, uWT * 0.4 + 1.3);
                float k = (0.3 + 0.7 * max(nW.y, 0.0)) * exp(-dep * 0.3) * smoothstep(0.0, 0.08, dep);
                gl_FragColor.rgb *= 0.9 + vec3(0.95, 1.0, 1.0) * c * 1.1 * k;
              }
              vec3 sA = PF_SA, sS = PF_SS, sT = sA + sS;
              // the light that lit this point came down through the water first (lamps and hole are above it)
              gl_FragColor.rgb *= exp(-sT * max(L - fp.y, 0.0) * 0.9);
              // and on the way to your eye: what is left of it, plus the light the water itself scatters toward you
              float t0 = 0.0, t1 = dd;
              if (cp.y < L) { if (fp.y >= L) t1 = dd * (L - cp.y) / max(fp.y - cp.y, 1e-4); }
              else t0 = dd * (cp.y - L) / max(cp.y - fp.y, 1e-4);
              t1 = max(t1, t0); path = t1 - t0;
              vec3 rd = (fp - cp) / max(dd, 1e-4);
              vec3 ins = vec3(0.0);
              float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
              float dt = path / 6.0;
              for (int i = 0; i < 6; i++) {
                float tt = t0 + (float(i) + jit) * dt; vec3 x = cp + rd * tt;
                float dpx = max(L - x.y, 0.0);
                // light shafts: the light coming down is broken up by the moving water above into slow vertical sheets
                float sh = 0.45 + 0.55 * (0.5 + 0.5 * sin(x.x * 4.7 + sin(x.z * 2.9 + uWT * 0.35) * 1.6)) * (0.5 + 0.5 * sin(x.z * 3.9 - uWT * 0.22 + sin(x.x * 2.3) * 1.3));
                vec3 e = vec3(PF_AMB) * (0.6 + 0.8 * sh) + PF_LAMPK * min(pfLit(x), 40.0) * sh;     // fill light from above + each lamp's own glow
                ins += e * exp(-sT * (dpx * 0.9 + (tt - t0))) * dt;
              }
              gl_FragColor.rgb = gl_FragColor.rgb * exp(-sT * path) + sS * ins;
            }`);
        };
        mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|pfw3';
        mat.needsUpdate = true;
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* sound                                                             */
  /* ---------------------------------------------------------------- */
  let aud = null;
  function audio() {
    const A = o.audio(); if (!A || !A.AC) return null;
    if (aud && aud.AC === A.AC) return aud;
    const AC = A.AC, out = A.out, rev = A.rev || A.out;
    const len = AC.sampleRate * 3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    aud = { AC, out, rev, noise: buf, roar: null };
    return aud;
  }
  function noiseHit(t0, dur, f, q, peak, dst, type = 'bandpass') {
    const a = audio(); if (!a) return; const AC = a.AC;
    try { const s = AC.createBufferSource(); s.buffer = a.noise; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain();
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(fl); fl.connect(g); g.connect(dst || a.out); s.start(t0, Math.random() * 2); s.stop(t0 + dur + 0.05); } catch (e) { /* sound is optional */ }
  }
  function tone(t0, f0, f1, dur, peak, type, dst) {
    const a = audio(); if (!a) return; const AC = a.AC;
    try { const os = AC.createOscillator(), g = AC.createGain(); os.type = type; os.frequency.setValueAtTime(f0, t0); os.frequency.exponentialRampToValueAtTime(f1, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); os.connect(g); g.connect(dst || a.out); os.start(t0); os.stop(t0 + dur + 0.05); } catch (e) { /* sound is optional */ }
  }
  const sndPlace = () => { const a = audio(); if (!a) return; const t = a.AC.currentTime; tone(t, 520, 300, 0.18, 0.08, 'triangle'); noiseHit(t, 0.12, 1800, 2, 0.05); tone(t + 0.08, 180, 90, 0.35, 0.06, 'sine', a.rev); };
  const sndDoor = () => { const a = audio(); if (!a) return; const t = a.AC.currentTime; noiseHit(t, 0.06, 2600, 3, 0.06); tone(t + 0.05, 340, 210, 0.3, 0.04, 'triangle', a.rev); };
  const sndWrong = () => { const a = audio(); if (!a) return; const t = a.AC.currentTime; tone(t, 120, 110, 0.25, 0.05, 'square'); };
  const sndMechanism = () => { const a = audio(); if (!a) return; const t = a.AC.currentTime; for (let k = 0; k < 3; k++) { tone(t + k * 0.32, 70, 40, 0.9, 0.16, 'sine', a.rev); noiseHit(t + k * 0.32, 0.35, 260, 1.5, 0.12, a.rev); } noiseHit(t + 1.1, 2.8, 120, 0.8, 0.08, a.rev, 'lowpass'); };
  const sndLever = () => { const a = audio(); if (!a) return; const t = a.AC.currentTime; noiseHit(t, 0.25, 900, 3, 0.12); tone(t + 0.18, 95, 50, 0.6, 0.18, 'sine', a.rev); noiseHit(t + 0.2, 0.5, 2400, 4, 0.06, a.rev); };
  const sndCrack = () => { const a = audio(); if (!a) return; const t = a.AC.currentTime; for (let k = 0; k < 6; k++) noiseHit(t + k * 0.05 + Math.random() * 0.03, 0.12, 1500 + Math.random() * 1500, 3, 0.1, a.rev); noiseHit(t + 0.2, 1.4, 180, 0.7, 0.14, a.rev, 'lowpass'); };
  const sndSplash = (big) => { const a = audio(); if (!a) return; const t = a.AC.currentTime; noiseHit(t, big ? 1.6 : 0.5, big ? 700 : 1400, 0.7, big ? 0.3 : 0.08, a.rev); tone(t, big ? 90 : 300, big ? 40 : 120, big ? 0.8 : 0.2, big ? 0.2 : 0.04, 'sine'); };
  function roar(level, dt) {   // the falling water, all of it: a rushing roar that swells with how much is coming down
    if (level <= 0 && !(aud && aud.roar)) return;   // (nothing falling and no roar yet, as on every later load of the full hall: no noise source left looping at 0)
    const a = audio(); if (!a) return; const AC = a.AC;
    if (!a.roar) {
      try { const s = AC.createBufferSource(); s.buffer = a.noise; s.loop = true; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; const bp = AC.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 500; bp.gain.value = 6;
        const g = AC.createGain(); g.gain.value = 0; s.connect(lp); lp.connect(bp); bp.connect(g); g.connect(a.rev); g.connect(a.out); s.start(); a.roar = { g, lp }; } catch (e) { a.roar = { g: { gain: { value: 0 } }, lp: { frequency: { value: 0 } } }; }
    }
    a.roar.g.gain.value += (level - a.roar.g.gain.value) * (1 - Math.pow(0.95, dt * 60));   // (0.05 a frame at 60 fps, the same swell at any frame rate)
  }

  /* ---------------------------------------------------------------- */
  /* state                                                             */
  /* ---------------------------------------------------------------- */
  const GS = window.SCF_POOL || { slots: () => (+SAVE.get('poolSlots') | 0) & 7, flooded: () => (+SAVE.get('poolFlood') | 0) >= 1 };   // (js/save.js)
  let mask = GS.slots();
  const ctx = { balls: null, player: null, small: () => false, bvh: null, toast: () => {}, shake: 0 };
  let toldAt = -1e9, mechT = -1, now = 0;
  const lvState = () => mask === 7;
  LV.group.visible = lvState() || GS.flooded();
  if (GS.flooded()) { LV.pulled = true; LV.t = 1; LV.arm.rotation.x = 1.9; }

  // how high the water stands at seconds t after the lever
  const FILL = 70;   // seconds from the deck to the ceiling
  const levelAt = (t) => {
    if (t < 1.2) return WATER_Y;
    const a = t - 1.2;
    if (a < 4) return WATER_Y + (0.0 - WATER_Y) * sstep(0, 4, a);   // the pool tops up first
    const b = a - 4;
    if (b < FILL) { const u = b / FILL; return H * (u < 0.06 ? u * u / 0.12 : u - 0.03) / 0.97; }
    return Math.min(SH_W, H + (b - FILL) * 0.18);
  };
  const tOfLevel = (y) => { let lo = 0, hi = 200; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (levelAt(m) < y) lo = m; else hi = m; } return hi; };

  function startFlood() {
    FL.state = 1; LV.pulled = true; SAVE.set('poolFlood', 1);
    surf.visible = underS.visible = foam.visible = pts.visible = true;
    if (o.onFloodStart) o.onFloodStart();
    FL.t = 0; panel.state = 1; panel.s = 0;
  }
  function placePanelOnBottom() {
    const g = panel.g; g.position.set(HOLE.x + 0.25, poolFloorAt(HOLE.x + 0.25, HOLE.z + 0.4) + 0.02, HOLE.z + 0.4); g.rotation.set(Math.PI, 0.5, 0.06);
  }
  const inBasin = (x, z) => x > -PX && x < PX && z > PZ0 && z < PZ1;
  const poolFloorAt = (x, z) => (inBasin(x, z) ? (z < PSTEP ? PSHALLOW * (z - PZ0) / (PSTEP - PZ0) : PSHALLOW + (PDEEP - PSHALLOW) * (z - PSTEP) / (PZ1 - PSTEP)) : 0);
  function setFull() {
    FL.state = 2; FL.t = 9999; FL.y = SH_W; if ((+SAVE.get('poolFlood') | 0) < 2) SAVE.set('poolFlood', 2); LV.group.visible = true; LV.pulled = true; LV.t = 1; LV.arm.rotation.x = 1.9;
    surf.visible = underS.visible = false; foam.visible = false; pts.visible = true; shaftTop.visible = shaftUnder.visible = true;
    panel.state = 3; placePanelOnBottom();
    for (const s of streams) { s.mesh.visible = false; if (s.stain) { s.stain.visible = true; s.stain.material.opacity = 0.8; } }
    if (o.onFloodStart) o.onFloodStart();
  }
  if (GS.flooded()) setFull();   // pulled before, in this save: full, whatever way you came in (left while it was still filling: full too)

  // the water surface over a point, while the hall floods (null where this has no say)
  function waterY(x, y, z) {
    if (FL.state === 0) return null;
    if (x > -RX && x < RX && z > Z0 && z < Z2 && y < H + 0.05) return Math.max(FL.y, WATER_Y);
    if (inShaftXZ(x, z) && y >= H - 0.05 && y < SH_TOP && FL.y > H) return FL.y;
    return null;
  }

  /* ---------------------------------------------------------------- */
  /* the small door: in, out, and the line it gives you                */
  /* ---------------------------------------------------------------- */
  // the small door stays shut until you press E at it. Too big: "It's too narrow for you" (only then, no text on the way up to it).
  // Small: it swings open into the maze and stays open. Open, near its mouth: drawn to its middle and down to its floor, so you slip through.
  const doorNear = () => { const p = ctx.player && ctx.player.pos; if (!p) return false; const [u, v] = loc(p.x, p.z); return u > -0.4 && u < 0.03 && Math.abs(v) < 0.3 && p.y > D.y0 - 0.05 && p.y < D.y0 + 0.5; };
  function doorPress() {
    if (DOOR.open || !doorNear()) return false;
    if (!ctx.small()) { if (now - toldAt > 1.5) { toldAt = now; ctx.toast("It's too narrow for you", 2600); } return true; }
    DOOR.open = true; sndDoor(); return true;
  }
  function doorAssist(dt) {
    const p = ctx.player.pos;
    const [u, v] = loc(p.x, p.z);
    if (!DOOR.open && inNook(p.x, p.z) && (u > 0.02 || p.y < D.y0 - 0.05)) DOOR.open = true;   // (already through: a load, a resume note, #slots)
    if (DOOR.t !== (DOOR.open ? 1 : 0)) { DOOR.t = Math.min(1, DOOR.t + dt / 0.5); const e = 1 - Math.pow(1 - DOOR.t, 3); if (DOOR.piv) DOOR.piv.rotation.y = DOOR_SHUT + (DOOR_OPEN - DOOR_SHUT) * e; }
    if (!DOOR.open) {   // shut: you cannot get in
      if (u > -0.06 && u < 0.04 && Math.abs(v) < W2 + 0.02 && p.y > D.y0 - 0.05 && p.y < D.y0 + DH) {
        const d = -0.06 - u; p.x += FX * d; p.z += FZ * d; const vel = ctx.player.vel, vf = vel.x * FX + vel.z * FZ; if (vf > 0) { vel.x -= FX * vf; vel.z -= FZ * vf; }
      }
      return;
    }
    if (!ctx.player.swim || !ctx.small()) return;
    if (u > -0.35 && u < 0.05 && Math.abs(v) < 0.3 && p.y > D.y0 - 0.05 && p.y < D.y0 + 0.5) {   // at the mouth: to its middle, down to its sill
      const f = u > -0.02 ? 1 : clamp((u + 0.35) / 0.33, 0, 1), k = Math.min(1, dt * 5 * f);
      p.x -= SX * v * k; p.z -= SZ * v * k; p.y += (D.y0 + 0.012 - p.y) * k * 0.7;
    } else if (u >= 0.05 && u < UB && Math.abs(v) < SW && p.y > D.y0 + RM.y1 - 0.1 && p.y < D.y0 + DH) {   // in the shaft: kept to its middle
      const k = Math.min(1, dt * 4), du = (UA + UB) / 2 - u; p.x += (FX * du - SX * v) * k; p.z += (FZ * du - SZ * v) * k;
    }
  }

  /* ---------------------------------------------------------------- */
  /* slots                                                             */
  /* ---------------------------------------------------------------- */
  const placing = [], BAD = new THREE.Color(1, 0.008, 0.0), BADC = new THREE.Color(0x2a0404), _dir = new V3();   // balls flying from the hand into a slot
  function slotAim() {
    const c = camera.position; if (!inNook(c.x, c.z) || c.y > D.y0 + RM.y1 + 0.02) return -1;
    const dir = camera.getWorldDirection(_dir); let best = -1, bd = 0.5;
    slots.forEach((s, k) => { const dx = s.x - c.x, dy = s.y - c.y, dz = s.z - c.z, d = Math.hypot(dx, dy, dz); if (d > 0.5) return; const a = (dx * dir.x + dy * dir.y + dz * dir.z) / d; const ang = Math.acos(clamp(a, -1, 1)); if (ang < 0.35 && ang < bd) { bd = ang; best = k; } });
    if (best < 0) slots.forEach((s, k) => { if (Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z) < 0.13 && best < 0) best = k; });
    return best;
  }
  function fixInSlot(k, i, instant) {
    const s = slots[k]; s.ball = i;
    if (instant) ctx.balls.fix(i, s.x + FX * 0.012, s.y, s.z + FZ * 0.012, 0.42);
    else { const from = ctx.balls.pos(i); placing.push({ k, i, t: 0, from }); ctx.balls.fix(i, from[0], from[1], from[2], ctx.balls.scale(i)); }
  }
  function loadSlots() {
    slots.forEach((s, k) => { if (!(mask & (1 << k)) || s.ball >= 0) return; const i = ctx.balls.findColour(s.c); if (i >= 0) { fixInSlot(k, i, true); s.glow = 1; } });
  }
  function placeBall() {
    const h = ctx.balls.held(); if (h < 0) return false;
    const k = slotAim(); if (k < 0) return false;
    const s = slots[k];
    if (s.ball >= 0) return true;
    if (ctx.balls.colour(h) !== s.c) { s.bad = 1; sndWrong(); return true; }   // not this one: the rim goes a dull red and shakes, the ball stays in your hand
    ctx.balls.release(); fixInSlot(k, h, false); return true;
  }
  function slotsStep(dt) {
    for (let n = placing.length - 1; n >= 0; n--) {
      const P = placing[n], s = slots[P.k]; P.t = Math.min(1, P.t + dt / 0.4); const e = P.t * P.t * (3 - 2 * P.t);
      const x = P.from[0] + (s.x + FX * 0.012 - P.from[0]) * e, y = P.from[1] + (s.y - P.from[1]) * e + Math.sin(e * Math.PI) * 0.03, z = P.from[2] + (s.z + FZ * 0.012 - P.from[2]) * e;
      ctx.balls.fix(P.i, x, y, z, ctx.balls.scale(P.i) + (0.42 - ctx.balls.scale(P.i)) * e);
      if (P.t >= 1) {
        placing.splice(n, 1); sndPlace(); s.glow = 1.6; mask |= 1 << P.k; SAVE.set('poolSlots', mask);
        if (mask === 7) { mechT = 0; sndMechanism(); ctx.shake = 0.6; LV.group.visible = true; if (window.SCF_OBJ) window.SCF_OBJ('Pull the lever in the pool hall'); }   // (at once, with the last ball; js/levelobj.js keeps it up after and ticks it off)
      }
    }
    for (const s of slots) {
      const lit = s.ball >= 0 ? 1 : 0;
      s.glow += (lit - s.glow) * Math.min(1, dt * 1.5); s.bad = Math.max(0, s.bad - dt * 1.5);
      const pulse = mask === 7 ? 0.6 + 0.4 * Math.sin(now * 2.6 + s.v * 30) : 1;
      const bk = Math.min(1, s.bad * 2.5);
      s.mat.emissiveIntensity = (0.35 + 0.55 * s.glow * pulse) * (1 - bk) + bk * 0.22;   // (darker than a rim at rest: never to be taken for the right one)
      s.mat.emissive.copy(s.base).lerp(BAD, bk); s.mat.color.setHex(SLOT_HEX[s.c]).lerp(BADC, bk);
      { const j = s.bad > 0 ? Math.sin(now * 70) * 0.006 * s.bad : 0; s.rim.position.set(s.rimAt.x + SX * j, s.rimAt.y, s.rimAt.z + SZ * j); }
    }
    if (mechT >= 0) { mechT += dt; if (mechT > 3) mechT = -1; }
  }

  /* ---------------------------------------------------------------- */
  /* the lever                                                         */
  /* ---------------------------------------------------------------- */
  const leverAt = new V3(LV.x, LV.y + 0.12, LV.z);
  function leverNear() {
    if (!LV.group.visible || LV.pulled || ctx.player.swim) return false;
    const c = camera.position, dir = camera.getWorldDirection(_dir), dx = leverAt.x - c.x, dy = leverAt.y - c.y, dz = leverAt.z - c.z, d = Math.hypot(dx, dy, dz);
    return d < 0.85 && (d < 0.35 || (dx * dir.x + dy * dir.y + dz * dir.z) / d > 0.6);
  }
  function pullLever() { LV.pulled = true; LV.t = 0; sndLever(); ctx.shake = 0.25; startFlood(); }

  /* ---------------------------------------------------------------- */
  /* per frame                                                         */
  /* ---------------------------------------------------------------- */
  let leftAt = -1;
  function update(dt, time) {
    now = time; WU.uWT.value = time; panel.shaftMat.uniforms.uT.value = time;
    pMat.uniforms.uScale.value = innerHeight * 0.5 / Math.tan((camera.fovEff || camera.fov) * Math.PI / 360) * (o.pixelRatio ? o.pixelRatio() : 1);
    ctx.shake = Math.max(0, ctx.shake - dt);
    if (ctx.player && ctx.player.mode === 'walk') doorAssist(dt);
    slotsStep(dt);
    leverGlow(dt);
    if (LV.pulled && LV.t < 1) { LV.t = Math.min(1, LV.t + dt / 0.45); const e = 1 - Math.pow(1 - LV.t, 3); LV.arm.rotation.x = 1.9 * e - Math.sin(e * Math.PI) * 0.1; }
    if (FL.state === 0) return;
    // the panel: cracks out, drops, tumbles into the pool, sinks
    if (panel.state === 1) {
      panel.s += dt;
      if (panel.s > 0.3 && !panel.cracked) { panel.cracked = true; sndCrack(); ctx.shake = 0.45; for (let k = 0; k < 40; k++) emit(HOLE.x + (Math.random() - 0.5) * 0.6, H - 0.02, HOLE.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.5, -Math.random() * 0.5, (Math.random() - 0.5) * 0.5, 1.6, 0.012, -3); }
      if (panel.s > 0.45) { panel.state = 2; panel.vy = 0; panel.wx = 2.4; panel.wz = 0.9; panel.vx = 0.4; panel.vz = 0.25; }
      else panel.g.position.y = H - 0.001 - Math.max(0, panel.s - 0.3) * 0.05 + (Math.random() - 0.5) * 0.004;
    } else if (panel.state === 2) {
      const g = panel.g, wl = Math.max(FL.y, WATER_Y), inW = g.position.y < wl;
      panel.vy -= (inW ? 1.2 : 9.8) * dt; if (inW) { panel.vy *= 1 - Math.min(1, dt * 3); panel.vx *= 1 - dt * 2; panel.vz *= 1 - dt * 2; panel.wx *= 1 - dt * 2; panel.wz *= 1 - dt * 2; }
      g.position.x += panel.vx * dt; g.position.y += panel.vy * dt; g.position.z += panel.vz * dt; g.rotation.x += panel.wx * dt; g.rotation.z += panel.wz * dt;
      if (inW && !panel.splashed) {
        panel.splashed = true; sndSplash(true); ctx.shake = 0.5;
        for (let k = 0; k < 700; k++) { const a = Math.random() * 6.283, sp = 0.6 + Math.random() * 2.6, up = 1.5 + Math.random() * 4.2; emit(g.position.x + Math.cos(a) * 0.25, wl + 0.02, g.position.z + Math.sin(a) * 0.25, Math.cos(a) * sp, up, Math.sin(a) * sp, 2.5, 0.01 + Math.random() * 0.03, wl - 0.02); }
        IMP[NIMP - 1].set(g.position.x, g.position.z, 2.2, 0.35); panel.impT = 0;
      }
      const fl = poolFloorAt(g.position.x, g.position.z) + 0.03;
      if (g.position.y <= fl) { panel.state = 3; g.position.y = fl; g.rotation.set(Math.PI, g.rotation.y, 0.06); sndSplash(false); }
    }
    if (panel.impT !== undefined) { panel.impT += dt; IMP[NIMP - 1].z = Math.max(0, 2.2 - panel.impT * 1.3); }
    // the water rises
    if (FL.state === 1) {
      FL.t += dt; FL.y = levelAt(FL.t);
      if (FL.y >= SH_W - 1e-4) { FL.state = 2; SAVE.set('poolFlood', 2); }
    }
    const wl = Math.max(FL.y, WATER_Y), full = wl >= H - 0.002;
    WU.uWLevel.value = Math.min(wl, H + 0.2);
    surf.position.y = underS.position.y = foam.position.y = wl;
    surf.visible = underS.visible = foam.visible = !full;
    shaftUnder.visible = wl > H + 0.01; shaftTop.position.y = shaftUnder.position.y = wl;
    // (the shaft's top side faces up and is single-sided: from below none of it is drawn, yet in view it still cost three.js its whole transmission pass, every frame of the full hall)
    shaftTop.visible = shaftUnder.visible && (FL.state !== 2 || camera.position.y > wl - 0.15);
    beamMat.uniforms.uOn.value = sstep(H - 0.05, H + 0.4, wl); beamMat.uniforms.uT.value = time; beam.visible = beamMat.uniforms.uOn.value > 0.001;
    if (o.setPoolWater) o.setPoolWater(wl);
    // streams
    let loud = 0, ni = 0;
    for (const s of streams) {
      const tOn = FL.state === 2 && !s.big ? 1e9 : s.start;
      const want = FL.t > tOn && wl < H - 0.03 ? 1 : 0;
      s.on += (want - s.on) * Math.min(1, dt * (want ? 0.9 : 2.5));
      if (s.stain) { s.stain.visible = FL.t > 0.4; s.stain.material.opacity = Math.min(0.8, Math.max(0, (FL.t - s.start + 1.6) * 0.4)); }
      const land = Math.max(wl, s.hitY), len = Math.max(0.01, H - 0.005 - land);
      const vis = s.on > 0.01;
      s.mesh.visible = vis;
      if (!vis) continue;
      s.mat.uniforms.uLen.value = len; s.mat.uniforms.uOn.value = Math.min(1, s.on * 1.4);
      const R = s.r1 * s.on;
      loud += (s.big ? 0.22 : 0.025) * s.on;
      if (ni < NIMP - 1) { IMP[ni].set(s.x, s.z, (land <= wl + 0.01 ? 1 : 0) * s.on * (s.big ? 1.3 : 0.55), Math.max(0.03, R)); ni++; }
      // spray where it lands, and drops peeling off it on the way down
      const rate = (s.big ? 260 : 30) * s.on; s.acc = (s.acc || 0) + rate * dt;
      const inWater = land <= wl + 0.01, speed = Math.sqrt(2 * 9.8 * len);
      for (let n = Math.floor(s.acc); n > 0; n--) {
        const a = Math.random() * 6.283, sp = (0.3 + Math.random() * (s.big ? 1.9 : 0.9)) * Math.min(1, speed / 6), up = (inWater ? 0.6 : 1.2) + Math.random() * (s.big ? 2.8 : 1.4) * Math.min(1, speed / 6);
        emit(s.x + Math.cos(a) * R, land + 0.01, s.z + Math.sin(a) * R, Math.cos(a) * sp, up, Math.sin(a) * sp, 1.2, 0.008 + Math.random() * (s.big ? 0.03 : 0.014), land - 0.01);
      }
      s.acc -= Math.floor(s.acc);
      if (Math.random() < dt * (s.big ? 30 : 3) * s.on) { const a = Math.random() * 6.283, sp = 0.2 + Math.random() * 0.5; emit(s.x + Math.cos(a) * R * 0.8, land + 0.02, s.z + Math.sin(a) * R * 0.8, Math.cos(a) * sp, 0.4 + Math.random() * 0.8, Math.sin(a) * sp, 1.6, (s.big ? 0.22 : 0.07) + Math.random() * 0.12, land - 0.3, 0.12); }   // mist
      if (Math.random() < dt * (s.big ? 40 : 6) * s.on) { const h = H - 0.05 - Math.random() * len * 0.9, a = Math.random() * 6.283; emit(s.x + Math.cos(a) * R * 1.4, h, s.z + Math.sin(a) * R * 1.4, Math.cos(a) * 0.2, -speed * 0.5, Math.sin(a) * 0.2, 2, 0.004 + Math.random() * 0.005, land - 0.01); }
      // before a crack opens: single drips
      if (!s.big && FL.t > 0.5 && FL.t < s.start + 1) { s.dripT -= dt; if (s.dripT < 0) { s.dripT = 0.35 + Math.random() * 0.5; emit(s.x, H - 0.02, s.z, 0, -0.2, 0, 3, 0.007, land - 0.01); } }
    }
    for (let k = ni; k < NIMP - 1; k++) IMP[k].z = 0;
    // under the water, nothing shows through the cracks: the water's own colour behind everything
    if (scene.background && scene.background.isColor) { const cy = camera.position.y, inR = Math.abs(camera.position.x) < RX && camera.position.z > Z0 && camera.position.z < Z2;
      if (inR && cy < wl) scene.background.copy(WU.uWCol.value); else scene.background.setRGB(0, 0, 0); }
    { const c = camera.position, sub = FL.state > 0 && c.y < wl - 0.02 && Math.abs(c.x) < RX + 0.6 && c.z > Z0 - 0.6 && c.z < Z2 + 0.3;
      snMat.uniforms.uOn.value += ((sub ? 1 : 0) - snMat.uniforms.uOn.value) * Math.min(1, dt * 3); snow.visible = snMat.uniforms.uOn.value > 0.01;
      snMat.uniforms.uCam.value.copy(c); snMat.uniforms.uT.value = time; }
    roar(Math.min(0.5, loud) * (FL.state === 2 ? 0.3 : 1), dt);
    stepParticles(dt);
    // the balls float up with it (js/playroom.js wakes the ones under water)
    // up the shaft and out: the sewer (sewer.html)
    const p = ctx.player && ctx.player.pos;
    if (p && wl > H + 0.01 && inShaftXZ(p.x, p.z) && p.y > H + 0.1 && leftAt < 0) leftAt = time;
    if (leftAt >= 0 && o.onLeave) { const k = (time - leftAt) / 1.4; o.fade(Math.min(1, k)); if (k >= 1.2) { leftAt = 1e9; SAVE.set('poolFlood', 3); o.onLeave(); } }
  }
  function bind(c) {
    Object.assign(ctx, c);
    // what each stream would land on with no water: the floor, the pool's bottom, or whatever stands in the way
    const ray = new THREE.Ray(), dn = new V3(0, -1, 0);
    for (const s of streams) { ray.origin.set(s.x, H - 0.03, s.z); ray.direction.copy(dn); const h = ctx.bvh.raycastFirst(ray, THREE.DoubleSide); s.hitY = h ? h.point.y : 0; }
    loadSlots();
  }
  function interact() {
    if (placeBall()) return true;
    if (doorPress()) return true;
    if (leverNear()) { pullLever(); return true; }
    return false;
  }
  function prompt() {   // where to show the E: the lever, or a slot with a ball in your hand
    if (leverNear()) return leverAt;
    if (!DOOR.open && ctx.small() && doorNear()) return doorAt(-0.01, DH + 0.04, 0);
    if (ctx.balls && ctx.balls.held() >= 0) { const k = slotAim(); if (k >= 0 && slots[k].ball < 0) return new V3(slots[k].x, slots[k].y + 0.07, slots[k].z); }
    return null;
  }
  return {
    doorShape, door: D, doorAt, doorYaw, inNook, waterY, update, bind, interact, prompt, patchMaterials, slots, lever: LV, FL, HOLE, SH_W, inShaftXZ,
    flooding: () => FL.state > 0, level: () => Math.max(FL.y, WATER_Y), shake: () => ctx.shake, busy: () => leftAt >= 0,
    debug: { startFlood, setFull, setMask(m) { mask = m & 7; SAVE.set('poolSlots', mask); LV.group.visible = mask === 7; loadSlots(); }, setT(t) { FL.t = t; }, levelAt },
  };
}
