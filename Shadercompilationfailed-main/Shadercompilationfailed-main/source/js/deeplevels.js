// The Deep, past the Shepherd (js/towerdeep.js starts it: initLevels). Two things in here:
//  - The deep's soldiers, for the hall (js/towerdeep.js puts them on its catwalks and bulkheads) and for the levels: runners (the
//    sleepers), brutes (big ones), gunners (armoured, a rifle on the arm, bursts of bolts), marksmen (a red line that finds you and then
//    one heavy shot: break the line), turrets (on walls, floors, ceilings), crawlers (mines on legs: they run at you and go off).
//  - Seven levels beyond the round door, one after another, each a place built round an old idea from shooter maps: three lanes, a yard of
//    containers, two houses across a street, a pit with a tower in it, a facility of rooms and doors, platforms over nothing, a long
//    hangar. Every one: a way in, things that want you dead, a door out that opens when they are.
// Always through your own eyes. English on screen.
'use strict';
import * as THREE from 'three';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const rnd = (a, b) => a + Math.random() * (b - a);
const STEP = 0.5, BODY = 0.3, HEIGHT = 1.75, EYE = 1.62;
const OFF = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// a ray against a box: the distance to where it goes in (0 if it starts inside), or -1
function slab(o, d, b) {
  let t0 = -1e9, t1 = 1e9;
  if (Math.abs(d.x) < 1e-9) { if (o.x < b.x0 || o.x > b.x1) return -1; } else { let a = (b.x0 - o.x) / d.x, c = (b.x1 - o.x) / d.x; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(d.y) < 1e-9) { if (o.y < b.y0 || o.y > b.y1) return -1; } else { let a = (b.y0 - o.y) / d.y, c = (b.y1 - o.y) / d.y; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(d.z) < 1e-9) { if (o.z < b.z0 || o.z > b.z1) return -1; } else { let a = (b.z0 - o.z) / d.z, c = (b.z1 - o.z) / d.z; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0 >= 0 ? t0 : (t1 >= 0 ? 0 : -1);
}
// the least distance between two segments
function segSeg(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s, t;
  if (a <= 1e-9 && e <= 1e-9) return r.length();
  if (a <= 1e-9) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-9) { t = 0; s = clamp(-c / a, 0, 1); }
    else { const b = d1.dot(d2), den = a * e - b * b; s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } }
  }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

/* ================= a world of boxes ================= */
// What every level is made of: boxes (walls you cannot climb: nowalk; overhead things nobody stands on: ceil; doors that move: door) and
// ramps. You stand on the highest top under you that is no more than a step above your feet; boxes that reach above that stop you.
// Enemies find their way over a grid of the floor's heights, by a flow field that runs out from where you are.
class World {
  constructor() { this.B = []; this.R = []; this.killY = -1e9; this.dist = null; this.flowAt = -1; this.flowT = 0; }
  solid(x0, y0, z0, x1, y1, z1, f) { const b = Object.assign({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1) }, f || {}); this.B.push(b); return b; }
  ramp(x0, z0, x1, z1, ya, yb, axis) { const r = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), axis, a: axis === 'x' ? x0 : z0, b: axis === 'x' ? x1 : z1, ya, yb }; this.R.push(r); return r; }
  rampH(r, x, z) { const u = ((r.axis === 'x' ? x : z) - r.a) / (r.b - r.a); return r.ya + (r.yb - r.ya) * clamp(u, 0, 1); }
  top(x, z, y) {   // the highest surface at (x, z) no higher than y
    let best = -Infinity;
    for (const b of this.B) if (!b.ceil && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 <= y && b.y1 > best) best = b.y1;
    for (const r of this.R) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { const h = this.rampH(r, x, z); if (h <= y + 1e-4 && h > best) best = h; }
    return best;
  }
  groundAt(x, z, y, rad) { rad = rad === undefined ? 0.2 : rad; let g = this.top(x, z, y + STEP); for (const [dx, dz] of OFF) g = Math.max(g, this.top(x + dx * rad, z + dz * rad, y + STEP)); return g; }
  push(p, rad, feet, hgt) {   // out of whatever box you have walked into
    for (let it = 0; it < 2; it++) for (const b of this.B) {
      if (b.y1 <= feet + STEP || b.y0 >= feet + hgt) continue;
      const nx = clamp(p.x, b.x0, b.x1), nz = clamp(p.z, b.z0, b.z1), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= rad * rad) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (rad - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const l = p.x - b.x0, r = b.x1 - p.x, f = p.z - b.z0, k = b.z1 - p.z, m = Math.min(l, r, f, k); if (m === l) p.x = b.x0 - rad; else if (m === r) p.x = b.x1 + rad; else if (m === f) p.z = b.z0 - rad; else p.z = b.z1 + rad; }
    }
  }
  ceilAt(x, z, y0, y1) {   // the lowest underside between y0 and y1 over (x, z): what a jump bumps its head on
    let best = Infinity; for (const b of this.B) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y0 >= y0 && b.y0 < y1 && b.y0 < best) best = b.y0; return best;
  }
  ray(o, d, max) {
    let best = max === undefined ? 400 : max;
    for (const b of this.B) { if (b.noray) continue; const t = slab(o, d, b); if (t >= 0 && t < best) best = t; }
    for (const r of this.R) {   // the ramp's slope
      const k = (r.yb - r.ya) / (r.b - r.a), oa = r.axis === 'x' ? o.x : o.z, da = r.axis === 'x' ? d.x : d.z, den = d.y - k * da;
      if (Math.abs(den) < 1e-9) continue; const t = (r.ya + k * (oa - r.a) - o.y) / den;
      if (t > 0 && t < best) { const x = o.x + d.x * t, z = o.z + d.z * t; if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) best = t; }
    }
    return best;
  }
  move(f, nx, nz, rad) {   // an enemy's step: out of the walls, onto the floor, never off an edge
    const p = new V3(nx, 0, nz); this.push(p, rad, f.pos.y, 1.6 * (f.sc || 1));
    const g = this.groundAt(p.x, p.z, f.pos.y, 0.12);
    if (g > -1e8 && g >= f.pos.y - 1.2) { f.pos.x = p.x; f.pos.z = p.z; if (!f.air) f.pos.y = g; return true; }
    if (g > -1e8 && g >= f.pos.y - 4.5) { f.pos.x = p.x; f.pos.z = p.z; if (!f.air) { f.air = true; f.vy = 0; } return true; }   // (off a ledge: down they go)
    return false;
  }
  /* the grid the enemies find their way over */
  buildNav() {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const b of this.B) if (!b.ceil) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); }
    for (const r of this.R) { x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1); z0 = Math.min(z0, r.z0); z1 = Math.max(z1, r.z1); }
    const C = 1; this.ox = x0; this.oz = z0; this.nx = Math.ceil((x1 - x0) / C); this.nz = Math.ceil((z1 - z0) / C); this.C = C;
    const n = this.nx * this.nz; this.h = new Float32Array(n);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C; let best = -Infinity, wall = false;
      // what stands on what: the lowest box here stands, and whatever sits on something that stands; a box hung in the air (a lintel, a
      // beam) is not a floor: it only matters if it leaves no room to stand under it
      const here = this.B.filter((b) => !b.ceil && !b.door && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1).sort((a, b) => a.y0 - b.y0), hung = [];
      let sup = -Infinity;
      for (const b of here) { if (sup === -Infinity || b.y0 <= sup + STEP) { sup = Math.max(sup, b.y1); if (b.y1 > best) { best = b.y1; wall = !!b.nowalk; } } else hung.push(b); }
      for (const b of hung) if (b.y0 < best + 1.6 && b.y1 > best + STEP) wall = true;
      for (const r of this.R) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { const hh = this.rampH(r, x, z); if (hh > best) { best = hh; wall = false; } }
      // (a little room round each cell: a cell hard against a wall is still walked, the push keeps them off it)
      this.h[j * this.nx + i] = wall || best === -Infinity ? NaN : best;
    }
    // the walls between cells: a thin wall (or a fence) can stand between two cells whose middles are both clear; a door, the same, but
    // only while it is locked
    this.eE = new Uint8Array(n); this.eN = new Uint8Array(n); this.dE = new Int16Array(n).fill(-1); this.dN = new Int16Array(n).fill(-1); this.DB = this.B.filter((b) => b.door);
    const R = 0.25, solids = this.B.filter((b) => !b.ceil && !b.door);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const a = j * this.nx + i, xa = x0 + (i + 0.5) * C, za = z0 + (j + 0.5) * C, ha = this.h[a]; if (!(ha === ha)) continue;
      for (const [E, bi] of [[true, i + 1 < this.nx ? a + 1 : -1], [false, j + 1 < this.nz ? a + this.nx : -1]]) {
        if (bi < 0) continue; const hb = this.h[bi]; if (!(hb === hb)) continue; const lo = Math.min(ha, hb), hi = Math.max(ha, hb);
        const sx0 = xa, sx1 = E ? xa + C : xa, sz0 = za, sz1 = E ? za : za + C;
        const cross = (b) => b.x1 + R >= sx0 && b.x0 - R <= sx1 && b.z1 + R >= sz0 && b.z0 - R <= sz1;
        let blk = 0; for (const b of solids) if (b.y0 < lo + 1.6 && b.y1 > hi + STEP && cross(b)) { blk = 1; break; }
        if (E) this.eE[a] = blk; else this.eN[a] = blk;
        for (let k = 0; k < this.DB.length; k++) if (cross(this.DB[k])) { if (E) this.dE[a] = k; else this.dN[a] = k; break; }
      }
    }
    this.dist = new Float32Array(n);
  }
  cell(x, z) { const i = Math.floor((x - this.ox) / this.C), j = Math.floor((z - this.oz) / this.C); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  ok(a, b) {
    const ha = this.h[a], hb = this.h[b]; if (!(ha === ha && hb === hb) || Math.abs(ha - hb) > 0.6) return false;
    const d = b - a, e = d === 1 ? a : d === -1 ? b : d === this.nx ? a : d === -this.nx ? b : -1; if (e < 0) return true;
    const EW = d === 1 || d === -1; if (EW ? this.eE[e] : this.eN[e]) return false;
    const di = EW ? this.dE[e] : this.dN[e]; return di < 0 || !this.DB[di].locked;
  }
  flow(dt) {   // distances out from you, over the grid (again when you move to another cell, at most four times a second)
    this.flowT -= dt;
    let c = this.cell(P_.pos.x, P_.pos.z); if (c < 0) return;
    if (!(this.h[c] === this.h[c]) || Math.abs(this.h[c] - P_.pos.y) > 1.2) {   // (on top of something they cannot reach: the nearest cell they can)
      let best = -1, bd = 1e9; const ci = c % this.nx, cj = (c / this.nx) | 0;
      for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; const k = j * this.nx + i, hh = this.h[k]; if (!(hh === hh)) continue; const d = di * di + dj * dj + Math.abs(hh - P_.pos.y) * 4; if (d < bd) { bd = d; best = k; } }
      if (best < 0) return; c = best;
    }
    if (c === this.flowAt && this.flowT > 0) return;
    if (this.flowT > -0.25 && c !== this.flowAt && this.flowT > 0) return;
    this.flowAt = c; this.flowT = 0.25;
    const D = this.dist, nx = this.nx, nz = this.nz; D.fill(Infinity); D[c] = 0; const q = new Int32Array(nx * nz); let qh = 0, qt = 0; q[qt++] = c;
    while (qh < qt) { const a = q[qh++], ai = a % nx, aj = (a / nx) | 0, da = D[a] + 1;
      if (ai > 0) { const b = a - 1; if (D[b] > da && this.ok(a, b)) { D[b] = da; q[qt++] = b; } }
      if (ai < nx - 1) { const b = a + 1; if (D[b] > da && this.ok(a, b)) { D[b] = da; q[qt++] = b; } }
      if (aj > 0) { const b = a - nx; if (D[b] > da && this.ok(a, b)) { D[b] = da; q[qt++] = b; } }
      if (aj < nz - 1) { const b = a + nx; if (D[b] > da && this.ok(a, b)) { D[b] = da; q[qt++] = b; } } }
  }
  steer(f) {   // which way to go to come at you
    const me = P_.pos, direct = new V3(me.x - f.pos.x, 0, me.z - f.pos.z); const dl = direct.length();
    let c = this.cell(f.pos.x, f.pos.z); if (c < 0 || !this.dist) return dl > 1e-3 ? direct.divideScalar(dl) : direct;
    if (this.dist[c] === Infinity) {   // (hard against a wall, its cell is the wall's: the best cell next to it instead, and toward that)
      const ci = c % this.nx, cj = (c / this.nx) | 0; let bk = -1, bd = Infinity;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; const k = j * this.nx + i, h = this.h[k]; if (!(h === h) || Math.abs(h - f.pos.y) > 0.7 || this.dist[k] === Infinity) continue;
        const tx = this.ox + i + 0.5 - f.pos.x, tz = this.oz + j + 0.5 - f.pos.z, L = Math.hypot(tx, tz); if (L > 1e-3 && this.ray(new V3(f.pos.x, f.pos.y + 0.8, f.pos.z), new V3(tx / L, 0, tz / L), L) < L - 0.05) continue;   // (not through the wall)
        const d = this.dist[k] + L * 0.6; if (d < bd) { bd = d; bk = k; } }
      if (bk < 0 || bd === Infinity) return dl > 1e-3 ? direct.divideScalar(dl) : direct;
      const v = new V3(this.ox + (bk % this.nx) + 0.5 - f.pos.x, 0, this.oz + ((bk / this.nx) | 0) + 0.5 - f.pos.z); const l = v.length(); return l > 1e-3 ? v.divideScalar(l) : direct.normalize();
    }
    if (this.dist[c] <= 1.5 && Math.abs(me.y - f.pos.y) < 0.8) return dl > 1e-3 ? direct.divideScalar(dl) : direct;
    const nx = this.nx, ci = c % nx, cj = (c / nx) | 0; let best = c, bd = this.dist[c];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= nx || j >= this.nz) continue; const k = j * nx + i;
      if (!this.ok(c, k)) continue; if (di && dj && (!this.ok(c, cj * nx + i) || !this.ok(c, j * nx + ci))) continue;
      const d = this.dist[k] + (di && dj ? 0.41 : 0); if (d < bd) { bd = d; best = k; }
    }
    if (best === c) return dl > 1e-3 ? direct.divideScalar(dl) : direct;
    const bx = this.ox + ((best % nx) + 0.5) * this.C, bz = this.oz + (((best / nx) | 0) + 0.5) * this.C; const v = new V3(bx - f.pos.x, 0, bz - f.pos.z); const l = v.length(); return l > 1e-3 ? v.divideScalar(l) : direct.normalize();
  }
}
let P_ = null;   // (the player, for the world's flow field)

export function initLevels(K) {
  const { deepMat, rayMat, DU, Kit, SND, tone, burst, spark, sparks, dust, shake, COMBAT, P, camera, keys, footstep, huskRig, HG, HG_ARMOR, pose, runPose, mix, KNEEL, STAND, huskSpheres, raySphere } = K;
  const S = COMBAT.state;
  P_ = P;
  const UP = new V3(0, 1, 0);
  const chest = () => new V3(P.pos.x, P.pos.y + 1.25, P.pos.z);

  /* ================= what flies about: bolts, flashes, lines of sight, blasts ================= */
  const FX = { scene: null, bolts: [], flashes: [], lights: [], lines: [] };
  const boltCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 1.5, 0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const boltGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.28, 0.07), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const bg1 = new THREE.CylinderGeometry(0.035, 0.035, 1, 6); bg1.rotateX(Math.PI / 2);
  const bg2 = new THREE.CylinderGeometry(0.13, 0.13, 1, 8); bg2.rotateX(Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const flashGeo = new THREE.SphereGeometry(1, 8, 6);
  function bolt(o, v, dmg, W) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(bg1, boltCore)); g.add(new THREE.Mesh(bg2, boltGlow)); g.scale.set(1, 1, 1.5); g.position.copy(o); g.lookAt(o.clone().add(v)); FX.scene.add(g);
    FX.bolts.push({ g, p: o.clone(), v: v.clone(), dmg, W, life: 4 });
  }
  function flash(p, s, I) { const m = new THREE.Mesh(flashGeo, flashMat); m.position.copy(p); m.scale.setScalar(s); FX.scene.add(m); FX.flashes.push({ m, life: 0.06 }); FX.lights.push({ p: p.clone(), col: new THREE.Color(1, 0.6, 0.3), I: I || 5, life: 0.07, max: 0.07 }); }
  function boltsTick(dt) {
    const feet = new V3(P.pos.x, P.pos.y + 0.25, P.pos.z), head = new V3(P.pos.x, P.pos.y + 1.6, P.pos.z);
    for (let i = FX.bolts.length - 1; i >= 0; i--) {
      const b = FX.bolts[i];
      if (window.SCF_BALLGUN && window.SCF_BALLGUN.drink(b.p)) { FX.scene.remove(b.g); FX.bolts.splice(i, 1); continue; }   // into the ball launcher's funnel (js/ballgun.js)
      b.life -= dt; const sp = b.v.length(), L = sp * dt, dir = b.v.clone().divideScalar(sp);
      const th = b.W.ray(b.p, dir, L), end = b.p.clone().addScaledVector(dir, Math.min(th, L)); let done = false;
      if (S.dead < 0 && segSeg(b.p, end, feet, head) < 0.38) { COMBAT.damage(b.dmg, b.p.clone()); sparks(end, 6, 3, dir.clone().negate()); done = true; }
      else if (th < L || b.life <= 0) { sparks(end, 8, 4, dir.clone().negate()); if (th < L) SND.ricochet(end); done = true; }
      b.p.copy(end); b.g.position.copy(end);
      if (done) { FX.scene.remove(b.g); FX.bolts.splice(i, 1); }
    }
    for (let i = FX.flashes.length - 1; i >= 0; i--) { const f = FX.flashes[i]; f.life -= dt; if (f.life <= 0) { FX.scene.remove(f.m); FX.flashes.splice(i, 1); } }
    for (let i = FX.lights.length - 1; i >= 0; i--) { FX.lights[i].life -= dt; if (FX.lights[i].life <= 0) FX.lights.splice(i, 1); }
  }
  function line(f) {
    if (!f.las) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)); const m = new THREE.LineBasicMaterial({ color: new THREE.Color(5, 0.3, 0.1), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }); f.las = new THREE.Line(g, m); f.las.frustumCulled = false; FX.scene.add(f.las);
      const dot = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); dot.scale.setScalar(0.07); FX.scene.add(dot); f.lasDot = dot; }
    return f.las;
  }
  function lineSet(f, a, b, op, white) { const L = line(f); L.geometry.attributes.position.array.set([a.x, a.y, a.z, b.x, b.y, b.z]); L.geometry.attributes.position.needsUpdate = true; L.material.opacity = op; L.material.color.setRGB(white ? 6 : 5, white ? 6 : 0.3, white ? 6 : 0.1); L.visible = true; f.lasDot.visible = true; f.lasDot.position.copy(b); f.lasDot.material.color.copy(L.material.color); }
  function lineOff(f) { if (f.las) { f.las.visible = false; f.lasDot.visible = false; } }
  // a blast: hurts you, and anything of theirs, near it
  function boom(p, r, dmg, W, big, lk) {   // (lk: how much light it throws, 1 by default)
    SND.boom(p, !!big); sparks(p, big ? 90 : 50, big ? 12 : 8); dust(p.clone().setY(p.y - 0.3), big ? 50 : 24, r * 0.6);
    for (let i = 0; i < 30; i++) spark(p.clone(), new V3(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 7)), [4, 1.4, 0.4], rnd(0.2, 0.5), 2, 1.6);
    FX.lights.push({ p: p.clone(), col: new THREE.Color(1, 0.5, 0.2), I: (big ? 40 : 22) * (lk === undefined ? 1 : lk), life: 0.4, max: 0.4 });
    const dme = p.distanceTo(new V3(P.pos.x, P.pos.y + 0.9, P.pos.z)); shake(clamp(1.2 - dme / 25, 0.15, 1.2));
    if (dme < r && S.dead < 0) COMBAT.damage(Math.round(dmg * (1 - dme / r) + dmg * 0.25), p.clone());
    for (const f of FOES) if (f.alive && f.st !== 'spawn' && f.pos.distanceTo(p) < r) hurt(f, f.type === 'crawler' ? 1 : 3, f.pos.clone().setY(f.pos.y + 0.8));
  }

  /* ================= the soldiers of the deep ================= */
  const FOES = [];
  const VISOR = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.15) });
  const GUN = (() => { const k = new Kit(); k.abox(-0.035, -0.8, -0.03, 0.035, -0.26, 0.09, 3); k.abox(-0.022, -0.88, 0.0, 0.022, -0.8, 0.05, 1); k.abox(-0.03, -0.55, 0.08, 0.03, -0.42, 0.2, 1); k.abox(-0.045, -0.4, -0.06, 0.045, -0.3, 0.0, 1); return k.take(); })();
  const RIFLE = (() => { const k = new Kit(); k.abox(-0.03, -1.2, -0.025, 0.03, -0.26, 0.07, 3); k.abox(-0.018, -1.32, 0.0, 0.018, -1.2, 0.04, 1); k.abox(-0.04, -0.7, 0.07, 0.04, -0.5, 0.17, 1); { const g = new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8); g.translate(0, -0.6, 0.15); k.geo(g, 1); } return k.take(); })();
  const VIS = (() => { const g = new THREE.BoxGeometry(0.17, 0.035, 0.04); g.translate(0, 0.1, 0.105); return g; })();
  const PLATE = (() => { const k = new Kit(); k.abox(-0.2, -0.05, 0.08, 0.2, 0.28, 0.16, 1); k.abox(-0.24, 0.2, -0.12, -0.12, 0.3, 0.1, 1); k.abox(0.12, 0.2, -0.12, 0.24, 0.3, 0.1, 1); return k.take(); })();
  const HELM = (() => { const k = new Kit(); const g = new THREE.SphereGeometry(0.135, 12, 8, 0, TAU, 0, Math.PI * 0.62); g.translate(0, 0.11, -0.005); k.geo(g, 3); return k.take(); })();
  const TUR = (() => {
    const base = new Kit(); { const g = new THREE.CylinderGeometry(0.32, 0.42, 0.42, 12); g.translate(0, 0.21, 0); base.geo(g, 1); } base.abox(-0.5, 0, -0.5, 0.5, 0.06, 0.5, 3);
    const head = new Kit(); head.abox(-0.3, -0.2, -0.32, 0.3, 0.2, 0.3, 1); head.abox(-0.34, -0.08, -0.2, 0.34, 0.08, 0.15, 3); head.abox(-0.22, 0.2, -0.25, 0.22, 0.27, 0.18, 1);
    for (const x of [-0.11, 0.11]) { const g = new THREE.CylinderGeometry(0.045, 0.05, 0.62, 8); g.rotateX(Math.PI / 2); g.translate(x, -0.02, 0.6); head.geo(g, 3); }
    return { base: base.take(), head: head.take() };
  })();
  const CRAWL = (() => { const k = new Kit(); { const g = new THREE.SphereGeometry(0.26, 14, 10); g.scale(1, 0.7, 1.15); k.geo(g, 3); } k.abox(-0.12, 0.12, -0.2, 0.12, 0.2, 0.18, 1); { const g = new THREE.TorusGeometry(0.24, 0.035, 6, 16); g.rotateX(Math.PI / 2); k.geo(g, 12); } return k.take(); })();
  const LEGG = (() => { const g = new THREE.BoxGeometry(0.03, 0.03, 0.34); g.translate(0, 0, 0.17); const k = new Kit(); k.geo(g, 1); const g2 = new THREE.BoxGeometry(0.025, 0.28, 0.025); g2.translate(0, -0.14, 0.33); k.geo(g2, 1); return k.take(); })();

  function rigUp(f, G, eyeMat) {
    Object.assign(f, huskRig(FX.scene, G, eyeMat)); f.g = f.root; if (f.spr) f.spr.owner = f;
  }
  function spawn(type, pos, o, W) {
    o = o || {};
    const f = { type, W, pos: pos.clone(), yaw: o.yaw !== undefined ? o.yaw : Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z), hp: 3, st: 'spawn', t: -(o.delay || 0), how: o.how || 'rise', tag: o.tag || null,
      perch: !!o.perch, hold: !!o.hold || !!o.perch, sc: 1, cool: rnd(0.8, 1.8), los: false, losT: 0, ph: rnd(0, TAU), twitch: new V3(), vy: 0, alive: true, dormant: !!o.dormant,
      hurtT: 0, yOff: 0, side: Math.random() < 0.5 ? 1 : -1, strafeT: 0, lost: 0, seen: 0, range: o.range || 60, n: 0 };
    if (type === 'runner') { rigUp(f, HG); f.hp = 3; f.speed = rnd(3.4, 4.3); }
    else if (type === 'brute') { rigUp(f, HG); f.sc = 1.45; f.root.scale.setScalar(1.45); f.hp = 14; f.speed = rnd(2.5, 2.9); }
    else if (type === 'gunner' || type === 'marksman') {
      rigUp(f, HG_ARMOR, VISOR); f.hp = type === 'gunner' ? 5 : 4; f.range = type === 'gunner' ? 45 : 95;
      const gm = new THREE.Mesh(type === 'gunner' ? GUN : RIFLE, deepMat); f.aR.fa.add(gm);
      const vm = new THREE.MeshBasicMaterial({ color: VISOR.color.clone() }); const vis = new THREE.Mesh(VIS, vm); f.head.add(vis); f.visMat = vm;
      f.chest.add(new THREE.Mesh(PLATE, deepMat)); f.head.add(new THREE.Mesh(HELM, deepMat));
    }
    else if (type === 'turret') {
      f.hp = 4; f.range = o.range || 38; const n = (o.n || UP).clone().normalize(); f.mount = n;
      const g = new THREE.Group(); FX.scene.add(g); f.g = g;
      const base = new THREE.Mesh(TUR.base, deepMat); base.position.copy(f.pos); base.quaternion.setFromUnitVectors(UP, n); g.add(base);
      const yawG = new THREE.Group(); yawG.position.copy(f.pos).addScaledVector(n, 0.62); g.add(yawG); const pitG = new THREE.Group(); yawG.add(pitG);
      pitG.add(new THREE.Mesh(TUR.head, deepMat)); const em = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.06) }); const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), em); eye.position.set(0, 0.04, 0.31); pitG.add(eye);
      Object.assign(f, { yawG, pitG, eyeMat: em, aimY: o.yaw0 || 0, aimP: 0, barrel: 0 }); yawG.rotation.y = f.aimY;
    }
    else if (type === 'crawler') {
      f.hp = 1; f.speed = rnd(4.8, 5.6); const g = new THREE.Group(); FX.scene.add(g); f.g = g; g.add(new THREE.Mesh(CRAWL, deepMat));
      const em = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.08) }); const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), em); eye.position.set(0, 0.12, 0.27); g.add(eye); f.eyeMat = em;
      f.legs = []; for (let i = 0; i < 6; i++) { const lg = new THREE.Mesh(LEGG, deepMat); const a = (i < 3 ? -1 : 1) * (Math.PI / 2) + ((i % 3) - 1) * 0.6; lg.rotation.y = a; lg.position.y = 0.05; g.add(lg); f.legs.push(lg); }
    }
    f.g.visible = false;
    FOES.push(f); return f;
  }
  function spheres(f) {
    if (f.type === 'turret') return [[f.yawG.getWorldPosition(new V3()), 0.75, 1]];
    if (f.type === 'crawler') return [[f.pos.clone().setY(f.pos.y + 0.3), 0.45, 1]];
    return huskSpheres(f);
  }
  function remove(f) { f.alive = false; if (f.g && f.g.parent) f.g.parent.remove(f.g); lineOff(f); if (f.las) { FX.scene.remove(f.las); FX.scene.remove(f.lasDot); } }
  function clear(test) { for (let i = FOES.length - 1; i >= 0; i--) { const f = FOES[i]; if (!test || test(f)) { remove(f); FOES.splice(i, 1); } } }
  const alive = (test) => FOES.filter((f) => f.alive && (!test || test(f)));
  function seeMe(f, o, dt) {
    f.losT -= dt; if (f.losT > 0) return f.los; f.losT = 0.18 + Math.random() * 0.06;
    const c = chest(), d = c.clone().sub(o), L = d.length(); d.divideScalar(Math.max(L, 1e-4));
    f.los = L < f.range && f.W.ray(o, d, L) >= L - 0.4; if (f.los) f.seen = 3; return f.los;
  }
  function turnTo(f, want, rate, dt) { f.yaw += clamp(wrapPi(want - f.yaw), -rate * dt, rate * dt); }
  function sepFrom(f, want) { for (const o of FOES) if (o !== f && o.alive && o.pos && o.type !== 'turret') { const d = new V3(f.pos.x - o.pos.x, 0, f.pos.z - o.pos.z), l = d.length(), m = 0.55 * (f.sc + (o.sc || 1)); if (l < m && l > 1e-3 && Math.abs(o.pos.y - f.pos.y) < 1) want.addScaledVector(d.divideScalar(l), (m - l) * 2.5); } return want; }
  function keepOff(f) { const dx = f.pos.x - P.pos.x, dz = f.pos.z - P.pos.z, l = Math.hypot(dx, dz), m = 0.55 + 0.4 * f.sc; if (l < m && Math.abs(f.pos.y - P.pos.y) < 1.4) { const k = m / Math.max(l, 1e-3); f.pos.x = P.pos.x + dx * k; f.pos.z = P.pos.z + dz * k; } }
  const DEAD = { y: 0.16, rx: -1.5, sp: -0.3, nk: 0.4, hx: 0.5, uaL: -2.2, uaR: -1.6, faL: -0.3, faR: -1.2, thL: -0.9, thR: -0.3, shL: 1.2, shR: 0.6 };
  const AIM = { y: 0.97, rx: 0.05, sp: 0.06, ch: 0.04, nk: -0.06, uaR: -1.5, faR: -0.04, uazR: 0.06, uaL: -1.2, faL: -0.62, uazL: -0.5, thL: -0.12, thR: 0.12, shL: 0.22, shR: 0.12 };

  // coming in: up out of a hatch in the floor, or dropped from above
  function enter(f) {
    f.g.visible = true; const W = f.W;
    if (f.type === 'turret') { f.st = 'idle'; return; }
    if (f.how === 'drop') { f.pos.y += f.dropH || 7; f.st = 'drop'; f.vy = 0; }
    else if (f.how === 'run') { f.st = f.type === 'gunner' || f.type === 'marksman' ? 'idle' : f.type === 'crawler' ? 'run' : 'run'; }
    else { f.st = 'rise'; f.yOff = -1.25 * f.sc; const c = f.pos.clone().setY(f.pos.y + 0.05); for (let i = 0; i < 40; i++) spark(c.clone().add(new V3(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5))), new V3(rnd(-1.5, 1.5), rnd(1, 4), rnd(-1.5, 1.5)), [1.6, 0.12, 0.05], rnd(0.5, 1.2), 9.8, 0.9); dust(c, 16, 1.2); SND.crack(c); }
    if (f.type === 'runner' || f.type === 'brute') SND.shriek(f.pos); else if (f.type === 'gunner' || f.type === 'marksman') tone(f.pos, 0.12, 0.5, 'sawtooth', 160, 420, 0.5, 0, 0.1);
    f.t = 0; void W;
  }

  function tickFoe(f, dt, t) {
    f.t += dt; f.hurtT = Math.max(0, f.hurtT - dt);
    if (f.st === 'spawn') { if (f.t >= 0) enter(f); else return; }
    if (f.type === 'runner' || f.type === 'brute') runnerTick(f, dt, t);
    else if (f.type === 'gunner' || f.type === 'marksman') gunTick(f, dt, t);
    else if (f.type === 'turret') turretTick(f, dt, t);
    else if (f.type === 'crawler') crawlerTick(f, dt, t);
  }
  function dropTick(f, dt, Q) {   // falling in from above: arms up, legs tucked; on landing, down on one knee and up
    f.vy -= 14 * dt; f.pos.y += f.vy * dt; const g = f.W.groundAt(f.pos.x, f.pos.z, f.pos.y + 0.3);
    if (Q) pose(f, Q);
    if (f.pos.y <= g) { f.pos.y = g; SND.thud(f.pos, f.sc > 1 ? 4 : 2.2); dust(f.pos.clone(), f.sc > 1 ? 30 : 14, 1.2 * f.sc); if (f.sc > 1) shake(0.5); return true; }
    return false;
  }
  const FALLQ = { y: 0.95, rx: -0.25, uaL: -2.5, uaR: -2.3, faL: -0.4, faR: -0.4, thL: -0.9, thR: -0.5, shL: 1.3, shR: 0.9, nk: -0.3 };
  function deadTick(f, dt) {
    if (f.st === 'fallD') {   // shot off a height: over and down
      f.vy -= 12 * dt; f.pos.y += f.vy * dt; const g = f.W.groundAt(f.pos.x, f.pos.z, f.pos.y + 0.2);
      const Q = mix(f.deadFrom || STAND, { y: 0.9, rx: -0.9, uaL: -2.8, uaR: -2.4, thL: -0.6, thR: 0.3, shL: 0.6, shR: 0.4, nk: 0.4 }, clamp(f.t / 0.5, 0, 1)); pose(f, Q);
      if (f.pos.y <= g) { f.pos.y = g; f.st = 'dead'; f.t = 0.6; f.deadFrom = Q; SND.thud(f.pos, 3); dust(f.pos.clone(), 16, 1); }
      return;
    }
    const k = clamp(f.t / 0.9, 0, 1); pose(f, mix(f.deadFrom || STAND, DEAD, k * k));
    if (k >= 1 && !f.landed) { f.landed = true; SND.thud(f.pos, 2 * f.sc); }
  }
  function runnerTick(f, dt, t) {
    const B = f.type === 'brute', me = P.pos, toMe = new V3(me.x - f.pos.x, 0, me.z - f.pos.z), dist = toMe.length(), dy = me.y - f.pos.y;
    if (Math.random() < dt * 1.2) f.twitch.set(rnd(-0.35, 0.35), rnd(-0.5, 0.5), rnd(-0.5, 0.5)); f.twitch.multiplyScalar(Math.exp(-dt * 5));
    f.cool = Math.max(0, f.cool - dt);
    switch (f.st) {
      case 'drop': if (dropTick(f, dt, FALLQ)) { f.st = 'rise'; f.t = 0.5; f.yOff = 0; } return;
      case 'rise': {
        const T = B ? 1.5 : 1.1, k = f.t / T, Q = k < 0.4 ? mix(KNEEL, KNEEL, 0) : mix(KNEEL, STAND, ease((k - 0.4) / 0.6));
        f.yOff = Math.min(0, f.yOff + dt * 2.4 * f.sc); Q.y += f.yOff / f.sc; Q.hz = Math.sin(f.t * 31) * 0.2 * (1 - k);
        turnTo(f, Math.atan2(toMe.x, toMe.z), 3, dt); pose(f, Q);
        if (k >= 1) { f.st = 'run'; f.t = 0; SND.shriek(f.pos); }
        return;
      }
      case 'run': {
        const want = sepFrom(f, f.W.steer(f));
        turnTo(f, Math.atan2(want.x, want.z), B ? 4 : 7, dt);
        const sp = dist > 2 ? f.speed : f.speed * 0.4, fw = new V3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
        f.W.move(f, f.pos.x + fw.x * sp * dt, f.pos.z + fw.z * sp * dt, 0.35 * f.sc); keepOff(f);
        const p0 = f.ph; f.ph += dt * sp * (B ? 1.6 : 2.3) / f.sc; if (Math.floor(p0 / Math.PI) !== Math.floor(f.ph / Math.PI)) { SND.thud(f.pos, B ? 2.2 : 0.8); if (B) shake(0.12 * clamp(1 - dist / 14, 0, 1)); }
        pose(f, runPose(f, sp / f.sc));
        if (dist < (B ? 2.5 : 1.75) && Math.abs(dy) < 1.3 && f.cool <= 0) { f.st = 'atk'; f.t = 0; f.hit = false; f.sw = false; SND.shriek(f.pos); }
        if (Math.random() < dt * 0.12) SND.shriek(f.pos);
        return;
      }
      case 'atk': {   // rears up, arms high; slashes down (a brute: slower, and it hits like a falling wall)
        const s = B ? 1.55 : 1, a = f.t / s; turnTo(f, Math.atan2(toMe.x, toMe.z), 4, dt);
        const up = a < 0.32 ? ease(a / 0.32) : 1 - ease((a - 0.32) / 0.2);
        const Q = mix(STAND, { y: 1.02, rx: -0.15, sp: -0.25, ch: -0.15, nk: -0.1, hx: -0.3, uaL: -2.9, uaR: -2.9, faL: -0.6, faR: -0.6, uazL: 0.6, uazR: 0.6, thL: -0.3, thR: 0.2, shL: 0.4, shR: 0.3 }, up);
        if (a > 0.32 && a < 0.55) { const k = (a - 0.32) / 0.23; Q.uaL = lerp(-2.9, 0.6, k); Q.uaR = lerp(-2.9, 0.6, k); Q.sp = lerp(-0.25, 0.8, k); Q.rx = lerp(-0.15, 0.35, k); const fw = new V3(Math.sin(f.yaw), 0, Math.cos(f.yaw)); f.W.move(f, f.pos.x + fw.x * 3.2 * dt, f.pos.z + fw.z * 3.2 * dt, 0.35 * f.sc); keepOff(f); }
        pose(f, Q);
        if (a > 0.32 && !f.sw) { f.sw = true; SND.swish(f.pos); }
        if (a > 0.42 && !f.hit) { f.hit = true; if (dist < (B ? 2.9 : 2.0) && Math.abs(dy) < 1.3) { SND.slash(f.pos); COMBAT.damage(B ? 26 : 13, f.pos.clone().setY(f.pos.y + 1.2)); P.vel.addScaledVector(toMe.clone().normalize(), B ? 6 : 3); if (B) { shake(0.8); P.vel.y = Math.max(P.vel.y, 2.5); P.ground = false; } } }
        if (a > 0.85) { f.st = 'run'; f.t = 0; f.cool = B ? 1.1 : 0.7; }
        return;
      }
      case 'stag': { const k = f.t / (B ? 0.45 : 0.28); const Q = runPose(f, 0.5); Q.sp = 0.5 - Math.sin(Math.min(1, k) * Math.PI) * 0.9; Q.hx = -Math.sin(Math.min(1, k) * Math.PI) * 0.6; pose(f, Q); if (k >= 1) { f.st = 'run'; f.t = 0; } return; }
      default: deadTick(f, dt);
    }
  }
  function muzzle(f) { f.root.updateMatrixWorld(true); return f.aR.fa.localToWorld(new V3(0, f.type === 'marksman' ? -1.34 : -0.9, 0.025)); }
  function gunTick(f, dt, t) {
    if (f.st === 'dead' || f.st === 'fallD') { deadTick(f, dt); return; }
    const M = f.type === 'marksman', me = P.pos, toMe = new V3(me.x - f.pos.x, 0, me.z - f.pos.z), dist = toMe.length();
    if (f.st === 'drop') { if (dropTick(f, dt, FALLQ)) { f.st = 'idle'; f.t = 0; } return; }
    if (f.st === 'rise') { f.yOff = Math.min(0, f.yOff + dt * 2.6); const Q = mix(KNEEL, AIM, ease(f.t / 0.9)); Q.y += f.yOff; turnTo(f, Math.atan2(toMe.x, toMe.z), 3, dt); pose(f, Q); if (f.t > 0.9) { f.st = 'idle'; f.t = 0; f.cool = rnd(0.6, 1.2); } return; }
    const eyeP = new V3(f.pos.x, f.pos.y + 1.55, f.pos.z), los = !f.dormant && seeMe(f, eyeP, dt);
    f.seen = Math.max(0, f.seen - dt);
    const aware = los || f.seen > 0;
    if (aware) turnTo(f, Math.atan2(toMe.x, toMe.z), M ? 2.2 : 4, dt);
    // its feet: a gunner closes in when it cannot see you, keeps its distance, steps side to side; a marksman holds its ground
    let moving = 0;
    if (!M && !f.hold && !f.dormant && f.st !== 'burst') {
      let mv = null;
      if ((!los && f.seen <= 0 && dist < 70) || (los && dist > 24) || (!los && f.seen > 0)) { mv = f.W.steer(f); moving = 2.3; }
      else if (los && f.st === 'idle') { f.strafeT -= dt; if (f.strafeT <= 0) { f.strafeT = rnd(1.0, 2.2); f.side = Math.random() < 0.5 ? 1 : -1; } mv = new V3(-toMe.z, 0, toMe.x).normalize().multiplyScalar(f.side); moving = 1.3; }
      if (mv) { sepFrom(f, mv); const ox = f.pos.x, oz = f.pos.z; f.W.move(f, f.pos.x + mv.x * moving * dt, f.pos.z + mv.z * moving * dt, 0.35); keepOff(f); if (Math.hypot(f.pos.x - ox, f.pos.z - oz) < moving * dt * 0.3) { f.side = -f.side; moving = 0; } if (!aware) turnTo(f, Math.atan2(mv.x, mv.z), 5, dt); }
    }
    const c = chest(), ap = Math.atan2(c.y - eyeP.y + 0.3, Math.max(dist, 0.5));
    let Q;
    if (moving > 0) { f.ph += dt * moving * 2.3; Q = runPose(f, moving); Object.assign(Q, { uaR: AIM.uaR - ap, faR: AIM.faR, uazR: AIM.uazR, uaL: AIM.uaL - ap, faL: AIM.faL, uazL: AIM.uazL, rx: 0.08, sp: 0.1, nk: -0.1 }); }
    else { Q = Object.assign({}, AIM); Q.uaR -= ap; Q.uaL -= ap; Q.y += Math.sin(t * 1.7 + f.ph) * 0.006; }
    if (f.hurtT > 0) { Q.sp = (Q.sp || 0) - f.hurtT * 3; Q.hx = -f.hurtT * 3; }
    pose(f, Q);
    const mz = muzzle(f);
    if (!M) {   // a gunner: a moment's aim (its visor flares, a red line), then three bolts
      f.cool -= los ? dt : dt * 0.3;
      if (f.st === 'idle' && los && f.cool <= 0) { f.st = 'aim'; f.t = 0; tone(mz, 0.06, 0.3, 'sine', 480, 1300, 0.45, 0, 0.05); }
      if (f.st === 'aim') { const k = f.t / 0.5; f.visMat.color.setRGB(6 + k * 10, 0.5 + k * 3, 0.15 + k); lineSet(f, mz, c, 0.25 + 0.5 * Math.abs(Math.sin(f.t * 30))); if (f.t >= 0.5) { f.st = 'burst'; f.t = 0; f.n = 0; lineOff(f); } }
      else if (f.st === 'burst') {
        if (f.t >= f.n * 0.15 && f.n < 3) {
          f.n++; const tgt = c.clone().addScaledVector(P.vel, Math.min(1, dist / 26) * 0.55).add(new V3(rnd(-0.4, 0.4), rnd(-0.3, 0.3), rnd(-0.4, 0.4)));
          const d = tgt.sub(mz).normalize(); bolt(mz.clone().addScaledVector(d, 0.1), d.multiplyScalar(27), 5, f.W); flash(mz, 0.12, 4);
          burst(mz, 0.4, 0.5, 0.12, 'bandpass', 1300, 1.2); tone(mz, 0.18, 0.4, 'square', 520, 150, 0.12);
        }
        if (f.t > 0.55) { f.st = 'idle'; f.t = 0; f.cool = rnd(1.6, 2.7); f.visMat.color.copy(VISOR.color); }
      }
    } else {   // a marksman: the line finds you, holds, goes white: then the shot, if it still has you
      f.cool -= dt;
      if (f.st === 'idle') { lineOff(f); if (los && f.cool <= 0) { f.st = 'track'; f.t = 0; f.aimP = c.clone(); f.lost = 0; tone(mz, 0.08, 0.6, 'sine', 900, 900, 0.35, 0, 0.02); } }
      else if (f.st === 'track') {
        f.aimP.lerp(c, Math.min(1, dt * 2.6)); const d = f.aimP.clone().sub(mz).normalize(), tw = f.W.ray(mz, d, 140), end = mz.clone().addScaledVector(d, tw);
        const white = f.t > 2.0 && Math.floor(f.t * 16) % 2 === 0; lineSet(f, mz, end, 0.45 + 0.4 * Math.min(1, f.t / 2), white); f.visMat.color.setRGB(6 + f.t * 6, 0.5 + f.t, 0.15);
        if (f.t > 2.0 && !f.beeped) { f.beeped = true; tone(mz, 0.15, 0.4, 'sine', 1800, 1800, 0.3); }
        if (!los) { f.lost += dt; if (f.lost > 0.4) { f.st = 'idle'; f.cool = 0.8; f.beeped = false; f.visMat.color.copy(VISOR.color); } } else f.lost = 0;
        if (f.t >= 2.45) {   // the shot
          const feet = new V3(P.pos.x, P.pos.y + 0.2, P.pos.z), head = new V3(P.pos.x, P.pos.y + 1.65, P.pos.z), d2 = f.aimP.clone().sub(mz).normalize(), t2 = f.W.ray(mz, d2, 160), e2 = mz.clone().addScaledVector(d2, t2);
          const onMe = S.dead < 0 && segSeg(mz, e2, feet, head) < 0.5, ate = onMe && !!window.SCF_BALLGUN && window.SCF_BALLGUN.drink(mz, 0xff3020, 200);   // (the ball launcher's funnel, sucking, toward it: it swallows the shot)
          if (ate) e2.set(P.pos.x, P.pos.y + 1.2, P.pos.z); else if (onMe) COMBAT.damage(28, mz.clone()); else sparks(e2, 14, 6);
          lineSet(f, mz, e2, 1, true); f.flashT = 0.12; flash(mz, 0.25, 12); SND.boom(mz, false); burst(mz, 0.7, 1.2, 0.25, 'highpass', 2200, 0.8);
          f.st = 'cool'; f.t = 0; f.beeped = false;
        }
      } else if (f.st === 'cool') { if (f.t > 0.12) lineOff(f); f.visMat.color.copy(VISOR.color); if (f.t > 1.6) { f.st = 'idle'; f.cool = rnd(0.4, 1.0); } }
    }
  }
  function turretTick(f, dt, t) {
    if (f.st === 'dead') { f.pitG.rotation.x += (0.7 - f.pitG.rotation.x) * Math.min(1, dt * 3); if (Math.random() < dt * 3) sparks(f.yawG.getWorldPosition(new V3()), 4, 3); return; }
    const head = f.yawG.getWorldPosition(new V3()), los = !f.dormant && seeMe(f, head, dt);
    if (!los) {   // looking about
      f.st = 'idle'; f.aimY += dt * 0.6 * f.side; f.aimP += (0.05 - f.aimP) * dt; if (Math.random() < dt * 0.3) f.side = -f.side;
      f.eyeMat.color.setRGB(2, 0.15, 0.05); f.cool = Math.max(f.cool, 0.5); lineOff(f);
    } else {
      const c = chest(), d = c.clone().sub(head), wy = Math.atan2(d.x, d.z), wp = Math.atan2(d.y, Math.hypot(d.x, d.z));
      f.aimY += clamp(wrapPi(wy - f.aimY), -dt * 3, dt * 3); f.aimP += clamp(wp - f.aimP, -dt * 3, dt * 3);
      f.cool -= dt;
      if (f.st === 'idle' && f.cool <= 0) { f.st = 'charge'; f.t = 0; tone(head, 0.1, 0.4, 'sawtooth', 300, 1200, 0.55, 0, 0.05); }
      if (f.st === 'charge') { const k = f.t / 0.55; f.eyeMat.color.setRGB(3 + k * 12, 0.2 + k * 3, 0.06 + k); lineSet(f, head, c, 0.2 + 0.4 * Math.abs(Math.sin(f.t * 30))); if (k >= 1) { f.st = 'burst'; f.t = 0; f.n = 0; lineOff(f); } }
      else if (f.st === 'burst') {
        if (f.t >= f.n * 0.12 && f.n < 4) {
          f.n++; f.barrel = 1 - f.barrel; f.yawG.updateMatrixWorld(true); const mz = f.pitG.localToWorld(new V3(f.barrel ? 0.11 : -0.11, -0.02, 0.95));
          const tgt = c.clone().add(new V3(rnd(-0.45, 0.45), rnd(-0.3, 0.3), rnd(-0.45, 0.45))), dd = tgt.sub(mz).normalize();
          bolt(mz, dd.multiplyScalar(24), 2, f.W); flash(mz, 0.12, 4); burst(mz, 0.35, 0.5, 0.08, 'highpass', 1800, 1); tone(mz, 0.12, 0.3, 'square', 700, 200, 0.08);
        }
        if (f.t > 0.6) { f.st = 'idle'; f.cool = rnd(1.5, 2.2); f.eyeMat.color.setRGB(3, 0.2, 0.06); }
      }
    }
    f.yawG.rotation.y = f.aimY; f.pitG.rotation.x = -f.aimP;
    if (f.hurtT > 0) { f.pitG.position.set(rnd(-1, 1) * 0.04, rnd(-1, 1) * 0.04, 0); f.eyeMat.color.setRGB(12, 11, 10); } else f.pitG.position.set(0, 0, 0);   // (hit: it shakes and its eye flashes white)
  }
  function crawlerTick(f, dt, t) {
    const me = P.pos, d3 = f.pos.distanceTo(new V3(me.x, me.y, me.z));
    if (f.st === 'drop') { f.vy -= 14 * dt; f.pos.y += f.vy * dt; const g = f.W.groundAt(f.pos.x, f.pos.z, f.pos.y + 0.2); if (f.pos.y <= g) { f.pos.y = g; f.st = 'run'; SND.thud(f.pos, 1); } }
    else if (f.st === 'rise') { f.yOff = Math.min(0, f.yOff + dt * 2); if (f.yOff >= 0) f.st = 'run'; }
    else if (f.st === 'run') {
      const want = sepFrom(f, f.W.steer(f)); turnTo(f, Math.atan2(want.x, want.z), 9, dt);
      const fw = new V3(Math.sin(f.yaw), 0, Math.cos(f.yaw)); f.W.move(f, f.pos.x + fw.x * f.speed * dt, f.pos.z + fw.z * f.speed * dt, 0.3);
      f.ph += dt * 22; if (Math.random() < dt * 4) tone(f.pos, 0.03, 0.1, 'square', 2400, 2400, 0.03);
      if (d3 < 1.7) { f.st = 'arm'; f.t = 0; }
    } else if (f.st === 'arm') { if (Math.floor(f.t * 14) !== Math.floor((f.t - dt) * 14)) tone(f.pos, 0.2, 0.2, 'square', 2600, 2600, 0.04); if (f.t > 0.42) { explodeCrawler(f); return; } }
    f.g.position.set(f.pos.x, f.pos.y + 0.26 + f.yOff, f.pos.z); f.g.rotation.y = f.yaw;
    for (let i = 0; i < f.legs.length; i++) f.legs[i].rotation.x = Math.sin(f.ph + i * 2.1) * 0.5 + 0.2;
    const bl = f.st === 'arm' ? (Math.floor(f.t * 14) % 2 ? 12 : 1) : 4 + 2 * Math.sin(t * 9); f.eyeMat.color.setRGB(bl, bl * 0.06, bl * 0.02);
  }
  function explodeCrawler(f) { if (f.exploded) return; f.exploded = true; f.alive = false; f.st = 'dead'; const p = f.pos.clone().setY(f.pos.y + 0.35); remove(f); boom(p, 3.4, 12, f.W, false); }   // (its blast: 24 before, user 2026-12-16 lower)

  function hurt(f, dmg, p) {
    if (!f.alive || f.st === 'spawn') return null;
    const metal = f.type === 'turret' || f.type === 'crawler' || ((f.type === 'gunner' || f.type === 'marksman') && dmg < 3);
    f.hp -= (window.SCF_DMG ? SCF_DMG(dmg, f.hp) : dmg); f.hurtT = 0.15; if (f.type !== 'turret' && f.type !== 'crawler') f.seen = 4;   // (Admin settings: Damage)
    if (metal) { sparks(p, 10, 5); SND.ping(p); } else if (f.spr && K.crawlBits) { SND.flesh(p); K.crawlBits(f, p, false); } else { SND.flesh(p); for (let i = 0; i < 14; i++) spark(p, new V3(rnd(-2, 2), rnd(-0.5, 2.5), rnd(-2, 2)), [1.3, 0.08, 0.04], rnd(0.4, 0.9), 9.8, 0.5); }
    if (f.hp <= 0) { kill(f, p); return 'kill'; }
    if (f.type === 'runner' && f.st === 'run') { f.st = 'stag'; f.t = 0; }
    if (f.type === 'brute' && dmg >= 3 && f.st === 'run') { f.st = 'stag'; f.t = 0; }
    return 'hit';
  }
  function kill(f, p) {
    f.alive = false; lineOff(f);
    if (f.type === 'crawler') { f.alive = true; explodeCrawler(f); return; }
    if (f.type === 'turret') { f.st = 'dead'; f.eyeMat.color.setRGB(0.05, 0.02, 0.02); const hp = f.yawG.getWorldPosition(new V3()); boom(hp, 1.6, 0, f.W, true, 0.7);   // blown apart: the head gone, the base left smoking
      for (let i = 0; i < 26; i++) spark(hp.clone(), new V3(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(4, 10)), [0.5, 0.45, 0.42], rnd(0.6, 1.2), 9.8, 1.2);
      f.pitG.visible = false; return; }
    f.deadFrom = f.st === 'run' ? runPose(f, f.speed || 2) : STAND; if (f.visMat) f.visMat.color.setRGB(0.1, 0.02, 0.01);
    const g = f.W.groundAt(f.pos.x, f.pos.z, f.pos.y - 0.6);
    f.st = f.pos.y - g > 1.2 ? 'fallD' : 'dead'; f.t = 0; f.vy = 1.5; f.landed = false;
    if ((f.type === 'runner' || f.type === 'brute') && f.spr && K.crawlBits) { SND.gurgle(p); K.crawlBits(f, p, true); }
    else if (f.type === 'runner' || f.type === 'brute') { SND.gurgle(p); for (let i = 0; i < 40; i++) spark(p, new V3(rnd(-3, 3), rnd(0, 3.5), rnd(-3, 3)), [1.4, 0.1, 0.05], rnd(0.5, 1.4), 9.8, 0.8); }
    else { sparks(p, 30, 7); SND.boom(p, false); }
  }
  // what a shot of yours strikes first, of theirs
  function pick(o, d, best) {
    let hit = null;
    for (const f of FOES) { if (!f.alive || f.st === 'spawn') continue; for (const [c, r, m] of spheres(f)) { const tt = raySphere(o, d, c, r); if (tt >= 0 && tt < best) { best = tt; hit = { f, m, t: tt }; } } }
    return hit;
  }
  function foeAt(o, d) { for (const f of FOES) { if (!f.alive || f.st === 'spawn') continue; for (const [c, r] of spheres(f)) if (raySphere(o, d, c, r * 1.3) >= 0) return true; } return false; }
  function tickAll(dt, t) {
    for (const f of FOES) {
      if (f.air && f.alive) { f.vy -= 14 * dt; f.pos.y += f.vy * dt; const g = f.W.groundAt(f.pos.x, f.pos.z, f.pos.y + 0.3); if (f.pos.y <= g) { f.pos.y = g; f.air = false; f.vy = 0; SND.thud(f.pos, 1.5 * f.sc); } }
      if (f.alive || f.st === 'dead' || f.st === 'fallD') { if (f.alive || f.st !== 'dead' || !f.landed || f.type === 'turret') tickFoe(f, dt, t); }
    }
    // the fallen pile up: past thirty, the oldest go
    const dead = FOES.filter((f) => !f.alive); if (dead.length > 30) { for (const f of dead.slice(0, dead.length - 30)) { remove(f); FOES.splice(FOES.indexOf(f), 1); } }
    boltsTick(dt);
  }

  /* ================= the levels ================= */
  const css = document.createElement('style'); css.textContent = `
    .dl-obj{position:fixed;left:28px;top:24px;pointer-events:none;z-index:6;font:400 13px/1.6 'Times New Roman',Georgia,serif;letter-spacing:.26em;color:#ece2dd;text-shadow:0 1px 4px #000;opacity:0;transition:opacity .8s}
    .dl-obj b{display:block;font-weight:400;font-size:11px;letter-spacing:.42em;opacity:.55}
    .dl-card{position:fixed;left:0;right:0;top:34%;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity 1.6s;font:400 50px/1 'Times New Roman',Georgia,serif;letter-spacing:.4em;color:#eadbd4;text-shadow:0 0 30px rgba(255,70,40,.3),0 2px 8px #000}
    .dl-card small{display:block;font-size:13px;letter-spacing:.7em;opacity:.6;margin-bottom:18px}
    .dl-card i{display:block;font-style:normal;font-size:14px;letter-spacing:.5em;opacity:.55;margin-top:18px}`;
  document.head.appendChild(css);
  const mk = (cls) => { const e = document.createElement('div'); e.className = cls; document.body.appendChild(e); return e; };
  const OBJ = mk('dl-obj'), CARD = mk('dl-card');

  const LV = { i: -1, W: null, scene: null, def: null, trig: [], cp: null, exit: null, doors: [], lamps: [], fade: 0, lock: false, done: false, t: 0, going: null, msg: '' };
  const DEFS = [];   // filled in below: the seven levels

  function builder() {
    const W = new World(), kit = new Kit(), scene = new THREE.Scene(), lamps = [], RY = { P: [], N: [], I: [], T: [] }, doors = [], trig = [], props = [];
    const B = {
      W, scene, lamps, doors, trig, props, start: null, exit: null, pal: null,
      box(x0, y0, z0, x1, y1, z1, k, f) { f = f || {}; if (!f.deco) W.solid(x0, y0, z0, x1, y1, z1, f); if (!f.invis) kit.abox(x0, y0, z0, x1, y1, z1, k === undefined ? 4 : k); },
      floor(x0, z0, x1, z1, y, k, th) { y = y || 0; B.box(x0, y - (th || 0.6), z0, x1, y, z1, k === undefined ? 4 : k); },
      wall(x0, z0, x1, z1, h, k, y0) { y0 = y0 || 0; B.box(x0, y0, z0, x1, y0 + h, z1, k === undefined ? 4 : k, { nowalk: true }); },
      block(x0, z0, x1, z1, h, k, y0) { y0 = y0 || 0; B.box(x0, y0, z0, x1, y0 + h, z1, k === undefined ? 4 : k); },
      ceil(x0, z0, x1, z1, y, k, th) { B.box(x0, y, z0, x1, y + (th || 0.5), z1, k === undefined ? 3 : k, { ceil: true }); },
      deco(x0, y0, z0, x1, y1, z1, k) { kit.abox(x0, y0, z0, x1, y1, z1, k); },
      geo(g, k) { kit.geo(g, k); },
      crate(x, z, w, d, h, k, y0) { y0 = y0 || 0; const hw = w / 2, hd = d / 2; B.box(x - hw, y0, z - hd, x + hw, y0 + h, z + hd, k === undefined ? 15 : k, { nowalk: h > 0.6 }); kit.abox(x - hw - 0.03, y0 + h - 0.08, z - hd - 0.03, x + hw + 0.03, y0 + h, z + hd + 0.03, 1); kit.abox(x - hw - 0.03, y0, z - hd - 0.03, x + hw + 0.03, y0 + 0.08, z + hd + 0.03, 1); },
      container(x0, z0, x1, z1, h, y0, nowalk) {   // a shipping box: steel, ribbed, doors at one end
        y0 = y0 || 0; B.box(x0, y0, z0, x1, y0 + h, z1, 1, { nowalk: !!nowalk });
        const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
        if (alongX) { for (let x = Math.min(x0, x1) + 0.3; x < Math.max(x0, x1) - 0.2; x += 0.45) for (const z of [Math.min(z0, z1) - 0.04, Math.max(z0, z1)]) kit.abox(x, y0 + 0.1, z, x + 0.12, y0 + h - 0.1, z + 0.04, 3); }
        else { for (let z = Math.min(z0, z1) + 0.3; z < Math.max(z0, z1) - 0.2; z += 0.45) for (const x of [Math.min(x0, x1) - 0.04, Math.max(x0, x1)]) kit.abox(x, y0 + 0.1, z, x + 0.04, y0 + h - 0.1, z + 0.12, 3); }
        kit.abox(Math.min(x0, x1) - 0.05, y0 + h - 0.12, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, y0 + h, Math.max(z0, z1) + 0.05, 3);
      },
      ramp(x0, z0, x1, z1, ya, yb, axis, k) {
        k = k === undefined ? 0 : k; W.ramp(x0, z0, x1, z1, ya, yb, axis);
        const lo = Math.min(ya, yb) - 0.02, A = axis === 'x', a = A ? x0 : z0, b = A ? x1 : z1, c0 = A ? Math.min(z0, z1) : Math.min(x0, x1), c1 = A ? Math.max(z0, z1) : Math.max(x0, x1);
        const P3 = (u, y, c) => A ? new V3(u, y, c) : new V3(c, y, u);
        kit.quad(P3(a, ya, c0), P3(b, yb, c0), P3(b, yb, c1), P3(a, ya, c1), UP, k);
        for (const [c, s] of [[c0, -1], [c1, 1]]) kit.quad(P3(a, ya, c), P3(b, yb, c), P3(b, lo, c), P3(a, lo, c), A ? new V3(0, 0, s) : new V3(s, 0, 0), 1);
        const hiE = yb > ya ? b : a, hiY = Math.max(ya, yb), sg = Math.sign((yb > ya ? b - a : a - b)); kit.quad(P3(hiE, hiY, c0), P3(hiE, hiY, c1), P3(hiE, lo, c1), P3(hiE, lo, c0), A ? new V3(sg, 0, 0) : new V3(0, 0, sg), 1);
        for (const c of [c0 + 0.03, c1 - 0.03]) { const p0 = P3(a, ya + 0.95, c), p1 = P3(b, yb + 0.95, c); kit.beam(p0, p1, 0.05, 0.05, 1); for (let u = 0; u <= 1.001; u += 0.25) { const q = P3(lerp(a, b, u), lerp(ya, yb, u), c); kit.beam(q, q.clone().setY(q.y + 0.95), 0.04, 0.04, 1); } }
      },
      rail(x0, z0, x1, z1, y) { const p0 = new V3(x0, y + 1.0, z0), p1 = new V3(x1, y + 1.0, z1); kit.beam(p0, p1, 0.05, 0.05, 1); kit.beam(p0.clone().setY(y + 0.5), p1.clone().setY(y + 0.5), 0.03, 0.03, 1); const L = p0.distanceTo(p1), n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) { const q = p0.clone().lerp(p1, i / n); kit.beam(q.clone().setY(y), q, 0.045, 0.045, 1); } },
      // a lamp: a housing, a lit face, and (if asked) its light hanging in the air
      lamp(p, tgt, I, cos, col, ray) {
        p = new V3(...p); const dir = tgt ? new V3(...tgt).sub(p).normalize() : null; col = col ? new THREE.Color(...col) : new THREE.Color(1, 0.92, 0.82);
        lamps.push({ p, dir, cos: tgt ? (cos || 0.6) : -2, col, I });
        kit.abox(p.x - 0.35, p.y + 0.02, p.z - 0.35, p.x + 0.35, p.y + 0.22, p.z + 0.35, 1); kit.abox(p.x - 0.28, p.y - 0.01, p.z - 0.28, p.x + 0.28, p.y + 0.02, p.z + 0.28, col.r > col.b * 1.2 ? 16 : 2);
        if (ray && dir) {
          const L = Math.min(18, (p.y + 0.5) / Math.max(0.2, -dir.y)), g = new THREE.CylinderGeometry(0.3, Math.tan(Math.acos(cos || 0.6)) * L * 0.55, L, 18, 4, true);
          g.translate(0, -L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), dir)); g.translate(p.x, p.y, p.z);
          const ng = g.toNonIndexed(), pp = ng.attributes.position, nn = ng.attributes.normal;
          for (let i = 0; i < pp.count; i++) { const v = new V3(pp.getX(i), pp.getY(i), pp.getZ(i)); RY.P.push(v.x, v.y, v.z); RY.N.push(nn.getX(i), nn.getY(i), nn.getZ(i)); RY.I.push(-1); RY.T.push(clamp(v.distanceTo(p) / L, 0, 1)); }
        }
      },
      pole(x, z, h, tgt, I) { kit.abox(x - 0.09, 0, z - 0.09, x + 0.09, h, z + 0.09, 1); W.solid(x - 0.12, 0, z - 0.12, x + 0.12, h, z + 0.12, { nowalk: true }); B.lamp([x, h + 0.3, z], tgt, I, 0.55, [1, 0.78, 0.5], true); },
      screen(x0, y0, z0, x1, y1, z1) { kit.abox(x0, y0, z0, x1, y1, z1, 13); },
      // the way out: a door in a wall (it rises when the level is clear), the light beyond it; or a pad on the floor that lights up
      door(x, y, z, n, w) {   // n: [nx, nz] the way into the level from the door
        w = w || 3; const nn = new V3(n[0], 0, n[1]).normalize(), side = new V3(-nn.z, 0, nn.x), c = new V3(x, y, z);
        const P2 = (s, f, yy) => c.clone().addScaledVector(side, s).addScaledVector(nn, f).setY(y + yy);
        const bx = (a, b, k, fl) => B.box(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z), k, fl);
        bx(P2(-w / 2 - 0.5, -0.4, 0), P2(-w / 2, 0.45, 4.2), 1, { nowalk: true }); bx(P2(w / 2, -0.4, 0), P2(w / 2 + 0.5, 0.45, 4.2), 1, { nowalk: true }); bx(P2(-w / 2 - 0.5, -0.4, 3.6), P2(w / 2 + 0.5, 0.45, 4.4), 1, { nowalk: true });
        bx(P2(-w / 2 - 0.5, 0.45, 0), P2(-w / 2 - 0.3, 0.5, 0.5), 12, { deco: true }); bx(P2(w / 2 + 0.3, 0.45, 0), P2(w / 2 + 0.5, 0.5, 0.5), 12, { deco: true });
        // the alcove beyond, full of light
        bx(P2(-w / 2, -4, -0.6), P2(w / 2, -0.4, 0), 4); bx(P2(-w / 2 - 0.3, -4, 0), P2(-w / 2, -0.4, 4.2), 4, { nowalk: true }); bx(P2(w / 2, -4, 0), P2(w / 2 + 0.3, -0.4, 4.2), 4, { nowalk: true });
        bx(P2(-w / 2, -4.3, 0), P2(w / 2, -4, 4.2), 11, { nowalk: true }); bx(P2(-w / 2, -4, 3.6), P2(w / 2, -0.4, 4.2), 3, { nowalk: true });
        const slabGeo = new THREE.BoxGeometry(w + 0.1, 3.6, 0.3); const sk = new Kit(); sk.geo(slabGeo, 1); for (let yy = -1.5; yy < 1.6; yy += 0.5) sk.abox(-w / 2, yy, 0.15, w / 2, yy + 0.08, 0.2, 3); sk.abox(-w / 2, -1.8, 0.15, w / 2, -1.5, 0.2, 12);
        const slab = new THREE.Mesh(sk.take(), deepMat); slab.position.copy(c).addScaledVector(nn, 0.0).setY(y + 1.8); slab.quaternion.setFromUnitVectors(new V3(0, 0, 1), nn); scene.add(slab);
        const a = P2(-w / 2, -0.2, 0), b = P2(w / 2, 0.2, 3.6); const solid = W.solid(Math.min(a.x, b.x), y, Math.min(a.z, b.z), Math.max(a.x, b.x), y + 3.6, Math.max(a.z, b.z), { nowalk: true, door: true, locked: true });
        const lightP = P2(0, -2.5, 2.2);
        B.exit = { kind: 'door', c, nn, slab, solid, open: 0, lightP, y };
      },
      pad(x, y, z) {
        const g = new THREE.CylinderGeometry(1.4, 1.4, 0.06, 32); g.translate(x, y + 0.03, z); kit.geo(g, 11); const r = new THREE.TorusGeometry(1.55, 0.12, 6, 32); r.rotateX(Math.PI / 2); r.translate(x, y + 0.06, z); kit.geo(r, 1);
        B.exit = { kind: 'pad', c: new V3(x, y, z), open: 0, lightP: new V3(x, y + 3, z), y };
      },
      sdoor(x0, z0, x1, z1, h, lock) {   // a sliding door between rooms (it goes up into the ceiling as you come near; a locked one, not until the rooms before it are clear)
        const b = W.solid(x0, 0, z0, x1, h, z1, { nowalk: true, door: true }); const k = new Kit(); k.abox(x0, 0, z0, x1, h, z1, 1); k.abox(x0 - 0.01, 0.0, z0 - 0.01, x1 + 0.01, 0.3, z1 + 0.01, 12);
        const m = new THREE.Mesh(k.take(), deepMat); scene.add(m); const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 3, 0.6) }); const lmp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), lm); lmp.position.set((x0 + x1) / 2, h + 0.25, (z0 + z1) / 2); scene.add(lmp);
        doors.push({ b, m, h, y0: 0, open: 0, lock: lock === undefined ? -1 : lock, lm, c: new V3((x0 + x1) / 2, 0, (z0 + z1) / 2) });
      },
      prop(m) { scene.add(m); props.push(m); },
      // bits of the dream left lying about down here (the story: these yards were built out of his memories). Never explained.
      pawn(x, y, z, s) { s = s || 1; const pts = [[0, 0], [0.22, 0], [0.22, 0.05], [0.17, 0.08], [0.15, 0.12], [0.09, 0.3], [0.07, 0.42], [0.12, 0.45], [0.07, 0.48], [0.1, 0.56], [0.1, 0.64], [0.06, 0.69], [0, 0.7]].map(([r, h]) => new THREE.Vector2(r * s, h * s)); const g = new THREE.LatheGeometry(pts, 16); g.translate(x, y, z); kit.geo(g, 14); },
      seats(x0, x1, z, y, face) { for (let x = x0; x <= x1 + 1e-6; x += 0.62) { kit.abox(x - 0.26, y, z - 0.22, x + 0.26, y + 0.45, z + 0.22, 3); kit.abox(x - 0.27, y + 0.45, z - 0.25, x + 0.27, y + 0.55, z + 0.25, 15); kit.abox(x - 0.27, y + 0.55, z + face * 0.2, x + 0.27, y + 1.05, z + face * 0.3, 15); kit.abox(x + 0.27, y + 0.4, z - 0.25, x + 0.33, y + 0.7, z + 0.25, 1); } },
      balls(cx, cz, y, r, n) { const g = new THREE.SphereGeometry(0.09, 10, 7), m = new THREE.MeshBasicMaterial({ color: 0xffffff }), im = new THREE.InstancedMesh(g, m, n), M4 = new THREE.Matrix4(), C = new THREE.Color(), COL = [[0.55, 0.08, 0.07], [0.07, 0.2, 0.5], [0.55, 0.45, 0.06], [0.08, 0.38, 0.12]]; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r; M4.makeTranslation(cx + Math.cos(a) * d, y + 0.09 + (Math.random() < 0.15 ? 0.13 : 0), cz + Math.sin(a) * d); im.setMatrixAt(i, M4); im.setColorAt(i, C.setRGB(...COL[i % 4]).multiplyScalar(0.55)); } B.prop(im); },
      cart(x, z, yaw) { const c = Math.cos(yaw), sn = Math.sin(yaw), Pt = (u, y, w) => new V3(x + u * c + w * sn, y, z - u * sn + w * c); for (const [u0, u1] of [[-0.3, 0.3]]) for (const w of [-0.45, 0.45]) kit.beam(Pt(u0, 0.95, w), Pt(u1, 0.95, w), 0.03, 0.03, 1); for (const u of [-0.3, 0.3]) kit.beam(Pt(u, 0.95, -0.45), Pt(u, 0.95, 0.45), 0.03, 0.03, 1); for (const [u, w] of [[-0.3, -0.45], [0.3, -0.45], [-0.3, 0.45], [0.3, 0.45]]) { kit.beam(Pt(u * 0.8, 0.15, w * 0.85), Pt(u, 0.95, w), 0.025, 0.025, 1); kit.abox(Pt(u * 0.8, 0, w * 0.85).x - 0.05, 0, Pt(u * 0.8, 0, w * 0.85).z - 0.05, Pt(u * 0.8, 0, w * 0.85).x + 0.05, 0.1, Pt(u * 0.8, 0, w * 0.85).z + 0.05, 3); } kit.beam(Pt(-0.32, 1.05, -0.6), Pt(0.32, 1.05, -0.6), 0.04, 0.04, 3); for (let i = -2; i <= 2; i++) kit.beam(Pt(i * 0.12, 0.5, -0.45), Pt(i * 0.12, 0.95, 0.45), 0.012, 0.012, 1); },
      take() {
        const m = new THREE.Mesh(kit.take(), deepMat); m.frustumCulled = false; scene.add(m);
        if (RY.P.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(RY.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(RY.N, 3)); g.setAttribute('aIdx', new THREE.Float32BufferAttribute(RY.I, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(RY.T, 1)); const r = new THREE.Mesh(g, rayMat); r.frustumCulled = false; r.renderOrder = 5; scene.add(r); }
        W.buildNav();
      },
    };
    return B;
  }

  // the level's lamps into the shader: the twelve that matter most from where you stand, and the flashes and blasts
  function lampsUp() {
    const cand = [], cp = camera.position;
    for (const l of LV.lamps) { const d2 = l.p.distanceToSquared(cp); cand.push([l.I / (1 + d2 * 0.004), l, l.I]); }
    for (const l of FX.lights) cand.push([99 + l.I, { p: l.p, dir: null, cos: -2, col: l.col }, l.I * (l.life / l.max)]);
    if (LV.exit && LV.exit.open > 0) cand.push([90, { p: LV.exit.lightP, dir: null, cos: -2, col: new THREE.Color(1, 0.97, 0.92) }, 9 * LV.exit.open]);
    cand.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < 12; i++) { const c = cand[i]; if (!c) { DU.uLP.value[i].w = 0; continue; } const l = c[1]; DU.uLP.value[i].set(l.p.x, l.p.y, l.p.z, c[2]); if (l.dir) DU.uLD.value[i].set(l.dir.x, l.dir.y, l.dir.z, l.cos); else DU.uLD.value[i].set(0, -1, 0, -2); DU.uLC.value[i].copy(l.col); }
  }

  function setPal(p) {
    DU.uZone.value = 1; DU.uTint.value.setRGB(...p.tint); DU.uAmb.value.setRGB(...p.amb); DU.uFogC.value.setRGB(...p.fog); DU.uFogK.value = p.fogK; DU.uFall.value = p.fall || 0.012; DU.uExit.value = 0;
  }
  function start(i) {
    clear(); for (const b of FX.bolts) FX.scene.remove(b.g); FX.bolts.length = 0;
    if (LV.scene) LV.scene.traverse((o) => { if (o.isMesh && o.geometry && o.material === deepMat && o.parent === LV.scene) o.geometry.dispose(); });
    LV.i = i; const def = DEFS[i]; LV.def = def;
    const B = builder(); def.build(B); B.take();
    LV.W = B.W; LV.scene = B.scene; LV.lamps = B.lamps; LV.doors = B.doors; LV.exit = B.exit; LV.trig = B.trig.map((tr, j) => Object.assign({ j, fired: false, t: 0 }, tr));
    LV.scene.background = new THREE.Color(...def.pal.fog); K.attachFx(LV.scene); FX.scene = LV.scene; setPal(def.pal);
    LV.cp = { p: new V3(...B.start.p), yaw: B.start.yaw, j: -1 }; LV.lock = false; LV.done = false; LV.t = 0; LV.going = null;
    P.pos.copy(LV.cp.p); P.yaw = LV.cp.yaw; P.pitch = 0; P.vel.set(0, 0, 0); P.ground = true;
    if (S.dead < 0) S.hp = Math.max(S.hp, 100);   // (each level from full health)
    LV.fade = 1; LV.fadeIn = true;
    CARD.innerHTML = `<small>LEVEL ${i + 1} OF ${DEFS.length}</small>${def.name}<i>${def.sub}</i>`; CARD.style.opacity = '1'; setTimeout(() => { CARD.style.opacity = '0'; }, 3800);
    OBJ.style.opacity = '1'; pages();
  }
  function pages() {
    if (!window.SCF_G) return;
    window.SCF_G.setPages(() => [
      { book: 'deeplevels/lv-' + LV.i }, { book: 'deeplevels/fights' },   // words + photos: source/book/10_deeplevels/
    ]);
  }
  const liveCount = () => alive((f) => f.type !== 'turret' || !f.optional).length;
  function trigTick(dt) {
    let allBefore = true;
    for (const tr of LV.trig) {
      if (!tr.fired) {
        let go = false; const when = tr.when || 'start';
        if (when === 'start') go = true;
        else if (when === 'clear') go = allBefore && liveCount() === 0;
        else if (when.zone) { const [x0, z0, x1, z1] = when.zone; go = P.pos.x > Math.min(x0, x1) && P.pos.x < Math.max(x0, x1) && P.pos.z > Math.min(z0, z1) && P.pos.z < Math.max(z0, z1) && (when.minY === undefined || P.pos.y > when.minY); }
        else if (when.minY !== undefined) go = P.pos.y > when.minY;
        if (go) { tr.wait = (tr.wait === undefined ? (tr.delay || 0) : tr.wait) - dt; if (tr.wait <= 0) fire(tr); }
        if (!tr.fired) allBefore = false;
      }
    }
  }
  function fire(tr) {
    tr.fired = true;
    if (tr.cp) { LV.cp = { p: new V3(tr.cp[0], LV.W.top(tr.cp[0], tr.cp[1], 999), tr.cp[1]), yaw: tr.cp[2] || 0, j: tr.j }; }
    if (tr.msg) LV.msg = tr.msg;
    if (tr.horn) SND.horn(new V3(P.pos.x, P.pos.y + 10, P.pos.z - 20));
    (tr.spawns || []).forEach((s, k) => {
      const [type, x, z, o] = s; const oo = Object.assign({ delay: (o && o.delay !== undefined ? o.delay : k * 0.35), tag: 'L' + tr.j }, o || {});
      const y = oo.y !== undefined ? oo.y : LV.W.top(x, z, 999); const f = spawn(type, new V3(x, y, z), oo, LV.W); f.trig = tr.j; if (oo.optional) f.optional = true;
    });
  }
  function doorsTick(dt) {
    const anyAlive = liveCount() > 0;
    for (const d of LV.doors) {
      // (a red door: shut until its trigger has gone and nothing that came before it is still alive; turrets do not count)
      let locked = false; if (d.lock >= 0) { const tr = LV.trig[d.lock]; locked = !tr || !tr.fired || (anyAlive && alive((f) => f.trig !== undefined && f.trig < d.lock && f.type !== 'turret').length > 0); } d.b.locked = locked;
      let near = Math.hypot(P.pos.x - d.c.x, P.pos.z - d.c.z) < 3.2; if (!near && !locked) for (const f of FOES) if (f.alive && f.pos && Math.hypot(f.pos.x - d.c.x, f.pos.z - d.c.z) < 2.6) { near = true; break; }
      const want = near && !locked ? 1 : 0, o0 = d.open; d.open = clamp(d.open + (want ? dt / 0.45 : -dt / 0.6), 0, 1);
      if ((o0 === 0 && d.open > 0) || (o0 === 1 && d.open < 1)) SND.gate(d.c.clone().setY(1.5));
      const y = ease(d.open) * (d.h - 0.2); d.m.position.y = y; d.b.y0 = y; d.b.y1 = y + d.h; d.lm.color.setRGB(locked ? 3 : 0.2, locked ? 0.15 : 3, locked ? 0.05 : 0.6);
    }
  }
  function exitTick(dt) {
    const E = LV.exit; if (!E) return;
    const clearNow = LV.trig.every((tr) => tr.fired) && liveCount() === 0;
    if (clearNow && E.open === 0) { E.opening = true; if (E.solid) E.solid.locked = false; SND.horn(E.c.clone().setY(E.y + 3)); SND.groan(E.c.clone().setY(E.y + 2)); LV.msg = 'THE WAY ON IS OPEN'; }
    if (E.opening && E.open < 1) {
      E.open = Math.min(1, E.open + dt / 2.2); DU.uExit.value = E.open;
      if (E.kind === 'door') { const y = ease(E.open) * 3.5; E.slab.position.y = E.y + 1.8 + y; E.solid.y0 = E.y + y; E.solid.y1 = E.y + 3.6 + y; if (Math.random() < dt * 8) dust(E.c.clone().setY(E.y), 3, 1.2); shake(0.06); }
    }
    if (E.open > 0.75 && !LV.going) {
      let inside = false;
      if (E.kind === 'door') { const rel = new V3(P.pos.x - E.c.x, 0, P.pos.z - E.c.z); inside = rel.dot(E.nn) < -0.5 && Math.abs(rel.dot(new V3(-E.nn.z, 0, E.nn.x))) < 2 && Math.abs(P.pos.y - E.y) < 1.5; }
      else inside = Math.hypot(P.pos.x - E.c.x, P.pos.z - E.c.z) < 1.4 && Math.abs(P.pos.y - E.y) < 1.2;
      if (inside) { LV.going = { t: 0 }; tone(null, 0.2, 1.4, 'sine', 220, 440, 1.2, 0, 0.3); }
    }
    if (LV.going) { LV.going.t += dt; LV.fade = clamp(LV.going.t / 0.9, 0, 1); LV.lock = true; if (LV.going.t > 1.3) { if (LV.i + 1 < DEFS.length) start(LV.i + 1); else { LV.done = true; OBJ.style.opacity = '0'; K.finish(); LV.going = null; } } }
  }
  function hud() {
    if (LV.done) return; const n = liveCount(), E = LV.exit;
    const line2 = E && E.open > 0 ? 'THE WAY ON IS OPEN' : (LV.msg || LV.def.goal) + (n > 0 ? `  ·  ${n} LEFT` : '');
    const html = `<b>${LV.i + 1} / ${DEFS.length} · ${LV.def.name}</b>${line2}`; if (OBJ._h !== html) { OBJ.innerHTML = html; OBJ._h = html; }
  }
  /* you, in a level: walking, running, jumping over a world of boxes */
  const WALK = 1.55, RUN = 4.6, GRAV = 9.8, JUMP = 3.6;
  function step(dt) {
    const W = LV.W; if (!W) return;
    if (!LV.lock) if (window.SCF_FLY && SCF_FLY(P.pos, P.yaw, P.pitch, dt, P.vel, RUN)) { P.ground = false; return; }   // Admin settings: Noclip / Free fly
    if (LV.lock) P.vel.set(0, P.vel.y, 0);
    else {
      if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
      if (keys.ArrowUp) P.pitch = Math.min(1.5, P.pitch + 1.3 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.5, P.pitch - 1.3 * dt);
      let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const il = Math.hypot(fw, st); if (il > 1) { fw /= il; st /= il; }
      const spd = keys.ShiftLeft || keys.ShiftRight ? RUN : WALK, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
      const wx = (-sy * fw + cy * st) * spd, wz = (-cy * fw - sy * st) * spd, k = 1 - Math.exp(-(P.ground ? 10 : 2) * dt);
      P.vel.x += (wx - P.vel.x) * k; P.vel.z += (wz - P.vel.z) * k;
      if (keys.Space && P.ground) { P.vel.y = JUMP; P.ground = false; }
    }
    const n = Math.max(1, Math.ceil(Math.hypot(P.vel.x, P.vel.z) * dt / 0.2));
    for (let i = 0; i < n; i++) {
      const p = new V3(P.pos.x + P.vel.x * dt / n, 0, P.pos.z + P.vel.z * dt / n); W.push(p, BODY, P.pos.y, HEIGHT);
      const g = W.groundAt(p.x, p.z, P.pos.y, 0.2);
      P.pos.x = p.x; P.pos.z = p.z;
      if (P.ground) { if (g > P.pos.y - 0.55 && g > -1e8) { P.pos.y = g; } else P.ground = false; }
    }
    if (!P.ground) {
      P.vel.y -= GRAV * dt; const ny = P.pos.y + P.vel.y * dt;
      if (P.vel.y > 0) { const c = W.ceilAt(P.pos.x, P.pos.z, P.pos.y + HEIGHT - 0.01, ny + HEIGHT + 0.01); if (c < Infinity) { P.vel.y = 0; } else P.pos.y = ny; }
      else { const g = W.groundAt(P.pos.x, P.pos.z, P.pos.y, 0.2); if (ny <= g && P.pos.y >= g - 0.05) { if (P.vel.y < -2.5) footstep(1.4); P.pos.y = g; P.vel.y = 0; P.ground = true; } else P.pos.y = ny; }
    } else P.vel.y = 0;
    if (P.pos.y < W.killY) fell();
    const hs = Math.hypot(P.vel.x, P.vel.z);
    if (P.ground && hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (false && Math.floor(b0 / 0.72) !== Math.floor(P.bob / 0.72)) footstep(hs > 3 ? 1.0 : 0.6); }
  }
  function fell() {   // into the dark: back at the last safe place, and it costs you
    P.pos.copy(LV.cp.p); P.yaw = LV.cp.yaw; P.vel.set(0, 0, 0); P.ground = true; COMBAT.damage(30, null); shake(0.6); if (window.SCF_WATCH) window.SCF_WATCH.clear();
  }
  function respawn() {   // dead in a level: at the last checkpoint, and whatever came after it, again
    clear((f) => f.alive); for (const b of FX.bolts) FX.scene.remove(b.g); FX.bolts.length = 0;
    for (const tr of LV.trig) if (tr.j > LV.cp.j && tr.fired) { tr.fired = false; tr.wait = undefined; }
    // (anything already placed before the checkpoint that still lives comes back too)
    for (const tr of LV.trig) if (tr.j <= LV.cp.j && tr.fired) { (tr.spawns || []).forEach(() => {}); }
    P.pos.copy(LV.cp.p); P.yaw = LV.cp.yaw; P.pitch = 0; P.vel.set(0, 0, 0); P.ground = true; LV.lock = false;
    if (LV.exit && LV.exit.open < 1) { LV.exit.opening = false; LV.exit.open = 0; DU.uExit.value = 0; }
    LV.msg = '';
  }
  function tick(dt, t) {
    if (!LV.W) return;
    LV.t += dt;
    if (LV.fadeIn) { LV.fade = Math.max(0, LV.fade - dt / 1.2); if (LV.fade <= 0) LV.fadeIn = false; }
    const FZ = !!(window.SCF_WATCH && window.SCF_WATCH.frozen());   // the pocket watch's time stop (js/watch.js): the soldiers and their shots hold still
    LV.W.flow(dt); trigTick(dt); doorsTick(dt); tickAll(FZ ? 0 : dt, window.SCF_WATCH ? window.SCF_WATCH.ft(t) : t); exitTick(dt); hud();
    lampsUp();
  }
  function shot(o, d) {
    const W = LV.W; let best = W.ray(o, d, 300);
    for (const dr of LV.doors) { const tt = slab(o, d, dr.b); if (tt >= 0 && tt < best) best = tt; }
    const h = pick(o, d, best); const p = o.clone().addScaledVector(d, h ? h.t : best);
    if (h) return hurt(h.f, h.m * (COMBAT.gunDmg || 1), p);   // (the pistol's damage per round: towercombat GUN_DMG)
    if (best < 299) { sparks(p, 7, 3, null); SND.ricochet(p); }
    return null;
  }

  /* ================= the seven ================= */
  const PAL = {
    shoot: { tint: [1.05, 1.0, 0.95], amb: [0.3, 0.27, 0.26], fog: [0.018, 0.012, 0.012], fogK: 0.9, fall: 0.03 },
    yard: { tint: [1.15, 1.02, 0.85], amb: [0.32, 0.27, 0.22], fog: [0.03, 0.02, 0.014], fogK: 1.3, fall: 0.02 },
    town: { tint: [1.0, 0.98, 1.02], amb: [0.22, 0.24, 0.32], fog: [0.012, 0.014, 0.024], fogK: 1.0, fall: 0.03 },
    pit: { tint: [1.25, 1.05, 0.8], amb: [0.36, 0.28, 0.2], fog: [0.04, 0.026, 0.016], fogK: 1.5, fall: 0.016 },
    lab: { tint: [0.95, 1.0, 1.08], amb: [0.16, 0.18, 0.2], fog: [0.01, 0.014, 0.018], fogK: 0.8, fall: 0.07 },
    void: { tint: [0.95, 0.98, 1.1], amb: [0.2, 0.22, 0.32], fog: [0.008, 0.01, 0.022], fogK: 1.1, fall: 0.02 },
    hangar: { tint: [1.0, 1.0, 1.0], amb: [0.26, 0.25, 0.25], fog: [0.016, 0.014, 0.014], fogK: 0.7, fall: 0.012 },
  };

  // 1. SHOOT HOUSE: three lanes up to the door: a long open one on the left (a marksman at the end of it), rooms down the middle, boxes on the right
  DEFS.push({ name: 'SHOOT HOUSE', sub: 'THREE WAYS THROUGH', goal: 'GET TO THE FAR DOOR', pal: PAL.shoot,
    help: 'Three ways up to the door: the long lane on the left (something at the end of it sees all of it), the rooms down the middle, the boxes on the right. They cross over twice.',
    build(B) {
      B.floor(-20, -34, 20, 30); B.floor(-6, -14, 6, 12, 0.02, 0, 0.1);
      B.wall(-20.6, -34.6, -20, 30.6, 7); B.wall(20, -34.6, 20.6, 30.6, 7); B.wall(-20.6, 30, 20.6, 30.6, 7);
      B.wall(-20.6, -34.6, -1.5, -34, 7); B.wall(1.5, -34.6, 20.6, -34, 7); B.wall(-1.5, -34.6, 1.5, -34, 2.8, 4, 4.2);
      B.ceil(-20.6, -34.6, 20.6, 30.6, 7);
      for (const x of [-6, 6]) { for (const [z0, z1] of [[9, 18], [-9, 6], [-26, -12]]) B.wall(x - 0.3, z1, x + 0.3, z0, 4.5); }
      // the house down the middle: four rooms, a low ceiling
      B.wall(-5.7, 11.7, -1.2, 12.3, 3.6, 14); B.wall(1.2, 11.7, 5.7, 12.3, 3.6, 14);
      B.wall(-5.7, -0.3, -4.5, 0.3, 3.6, 14); B.wall(-3, -0.3, 3, 0.3, 3.6, 14); B.wall(4.5, -0.3, 5.7, 0.3, 3.6, 14);
      B.wall(-5.7, -14.3, -1.2, -13.7, 3.6, 14); B.wall(1.2, -14.3, 5.7, -13.7, 3.6, 14);
      B.wall(-0.3, 8, 0.3, 11.7, 3.6, 14); B.wall(-0.3, 0.3, 0.3, 5, 3.6, 14); B.wall(-0.3, -4, 0.3, -0.3, 3.6, 14); B.wall(-0.3, -13.7, 0.3, -7, 3.6, 14);
      B.ceil(-5.7, -14.3, 5.7, 12.3, 3.6, 14, 0.4);
      for (const [x, z] of [[-3.5, 9.5], [3.2, 3], [-3.8, -10], [3.6, -5]]) B.crate(x, z, 1.4, 0.8, 0.9, 1);
      B.screen(-5.69, 1.6, 4, -5.65, 2.4, 6); B.screen(5.65, 1.6, -11, 5.69, 2.4, -9);
      // the long lane: low cover, the marksman's stand at the end
      for (const [x, z, w, d] of [[-15, 10, 2.4, 1.2], [-10, 1, 1.2, 2.4], [-16, -7, 2.6, 1.2], [-11, -17, 1.4, 1.4], [-15.5, -22, 2.4, 1.2]]) B.crate(x, z, w, d, 1.15);
      B.block(-20, -34, -13.5, -28, 3.2, 1); B.rail(-13.5, -28, -13.5, -34, 3.2); B.rail(-20, -28, -13.5, -28, 3.2);
      // the right lane: shipping boxes
      B.container(7, 8, 9.6, 14, 2.6, 0, true); B.container(13, 2, 19.5, 4.6, 2.6, 0, true); B.container(7.5, -8, 10.1, -2, 2.6, 0, true); B.container(14, -16, 16.6, -10, 2.6, 0, true); B.container(9, -24, 15, -21.6, 2.6, 0, true);
      // by the door: sandbags (crates, low), the start: a few boxes
      for (const [x, z] of [[-4, -29], [4, -29], [0, -25.5]]) B.crate(x, z, 2.6, 0.9, 1.0, 4);
      for (const [x, z] of [[-3, 21], [3.5, 23]]) B.crate(x, z, 1.4, 1.4, 1.2);
      B.pawn(-3.2, 1.2, 21.1, 0.8);
      B.door(0, 0, -34, [0, 1]);
      for (const [x, z] of [[0, 24], [-13, 14], [-13, -4], [-13, -22], [13, 14], [13, -4], [13, -22], [0, -29]]) B.lamp([x, 6.6, z], [x, 0, z - 1], 5.5, 0.62, null, true);
      for (const [x, z] of [[-3, 6], [3, 6], [-3, -7], [3, -7]]) B.lamp([x, 3.4, z], null, 2.4, 0, [1, 0.85, 0.65]);
      B.start = { p: [0, 0, 26], yaw: 0 };
      B.trig.push({ when: 'start', msg: 'GET TO THE FAR DOOR', spawns: [['marksman', -16.5, -31, { how: 'run', hold: true }], ['gunner', 16, -27, { how: 'run' }], ['gunner', 11, -12, { how: 'run' }]] });
      B.trig.push({ when: { zone: [-20, 14, 20, -40] }, spawns: [['runner', -3, 7, { delay: 0.3 }], ['runner', 3, 4], ['runner', -3, -7], ['crawler', 13, -6], ['runner', -12, -3]] });
      B.trig.push({ when: { zone: [-20, -6, 20, -40] }, cp: [0, -2, 0], spawns: [['gunner', -12, -30], ['gunner', 12, -30], ['runner', 0, -29, { how: 'drop' }], ['runner', -4, -27, { how: 'drop' }], ['runner', 4, -27, { how: 'drop' }], ['crawler', -12, -20]] });
    } });

  // 2. CONTAINER YARD: a small yard packed with containers, and they keep coming out of the hatches in its corners
  DEFS.push({ name: 'CONTAINER YARD', sub: 'HOLD OUT', goal: 'SURVIVE', pal: PAL.yard,
    help: 'A small yard packed with containers. They come out of the hatches in the corners, wave after wave; gunners take the tops of the tall stacks. The ramp in the middle takes you up onto the centre box.',
    build(B) {
      B.floor(-18, -18, 18, 18); B.wall(-18.6, -18.6, -18, 18.6, 8, 1); B.wall(18, -18.6, 18.6, 18.6, 8, 1); B.wall(-18.6, 18, 18.6, 18.6, 8, 1); B.wall(-18.6, -18.6, -1.5, -18, 8, 1); B.wall(1.5, -18.6, 18.6, -18, 8, 1); B.wall(-1.5, -18.6, 1.5, -18, 3.8, 1, 4.2);
      for (let x = -18; x < 18; x += 3) { B.deco(x, 0, -18.05, x + 0.2, 8, -17.95, 3); B.deco(x, 0, 17.95, x + 0.2, 8, 18.05, 3); B.deco(-18.05, 0, x, -17.95, 8, x + 0.2, 3); B.deco(17.95, 0, x, 18.05, 8, x + 0.2, 3); }
      B.container(-10.3, -12, -7.7, -6, 2.6, 0, true); B.container(-10.3, -12, -7.7, -6, 2.6, 2.6, false);
      B.container(-3, -10.3, 3, -7.7, 2.6, 0, true);
      B.container(7.7, -12, 10.3, -6, 2.6, 0, true); B.container(7.7, -12, 10.3, -6, 2.6, 2.6, false);
      B.container(-12, -1.3, -6, 1.3, 2.6, 0, true); B.container(-3, -1.3, 3, 1.3, 2.6, 0, false); B.container(6, -1.3, 12, 1.3, 2.6, 0, true);
      B.container(-10.3, 6, -7.7, 12, 2.6, 0, true); B.container(7.7, 6, 10.3, 12, 2.6, 0, true);
      B.ramp(-1, 6.5, 1, 1.3, 0, 2.6, 'z', 0);
      B.cart(-5.6, 14.4, 0.5);
      for (const [x, z] of [[3.2, 10.5], [-3.4, 11.5], [14, 3], [-14, -3], [14, -14], [-14, 14]]) B.crate(x, z, 1.3, 1.3, 1.2);
      for (const [x, z] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) { B.deco(x - 1.2, 0, z - 1.2, x + 1.2, 0.04, z + 1.2, 12); B.deco(x - 0.9, 0, z - 0.9, x + 0.9, 0.06, z + 0.9, 3); }
      B.door(0, 0, -18, [0, 1]);
      for (const [x, z] of [[-16.5, -16.5], [16.5, -16.5], [-16.5, 16.5], [16.5, 16.5]]) B.pole(x, z, 9, [x * 0.3, 0, z * 0.3], 8);
      B.lamp([0, 7.5, 0], [0, 0, 0], 2.2, 0.5, [1, 0.8, 0.55], true);
      B.start = { p: [0, 0, 15], yaw: 0 };
      const C = [[-15, -15], [15, -15], [-15, 15], [15, 15], [-15, -4], [15, 4]];
      B.trig.push({ when: 'start', delay: 2.5, msg: 'SURVIVE', horn: true, spawns: [['runner', ...C[0]], ['runner', ...C[1]], ['runner', ...C[4]], ['runner', ...C[5]]] });
      B.trig.push({ when: 'clear', delay: 2.5, horn: true, spawns: [['runner', ...C[0]], ['runner', ...C[1]], ['runner', ...C[2]], ['runner', ...C[3]], ['crawler', ...C[4]], ['crawler', ...C[5]], ['gunner', 9, -9, { how: 'drop', hold: true }]] });
      B.trig.push({ when: 'clear', delay: 2.5, horn: true, spawns: [['runner', ...C[0]], ['runner', ...C[1]], ['runner', ...C[4]], ['runner', ...C[5]], ['runner', ...C[2]], ['crawler', ...C[0]], ['crawler', ...C[3]], ['crawler', ...C[1]], ['gunner', -9, -9, { how: 'drop', hold: true }], ['brute', 0, -15]] });
      B.trig.push({ when: 'clear', delay: 2, horn: true, spawns: [['runner', ...C[0]], ['runner', ...C[1]], ['runner', ...C[2]], ['runner', ...C[3]], ['runner', ...C[4]], ['runner', ...C[5]], ['crawler', ...C[0]], ['crawler', ...C[1]], ['brute', -15, 0], ['gunner', 9, -9, { how: 'drop', hold: true }]] });
    } });

  // 3. TWIN HOUSES: a street between two houses facing each other; gunners in the upstairs windows, more coming over the back fences
  DEFS.push({ name: 'TWIN HOUSES', sub: 'ACROSS THE STREET', goal: 'CLEAR THE STREET', pal: PAL.town,
    help: 'A street between two houses facing each other, a wrecked bus in the middle. Gunners take the upstairs windows; the stairs up are round the back of each house. More come over the back fences.',
    build(B) {
      B.floor(-32, -26, 32, 26); B.floor(-8, -26, 8, 26, 0.02, 3, 0.1);
      for (let z = -24; z < 26; z += 4) { B.deco(-0.12, 0.03, z, 0.12, 0.04, z + 2, 14); }
      B.wall(-32.6, -26.6, -32, 26.6, 6); B.wall(32, -26.6, 32.6, 26.6, 6); B.wall(-32.6, 26, 32.6, 26.6, 6); B.wall(-32.6, -26.6, -2, -26, 6); B.wall(2, -26.6, 32.6, -26, 6); B.wall(-2, -26.6, 2, -26, 1.6, 4, 4.4);
      B.ceil(-32.6, -26.6, 32.6, 26.6, 16, 3, 1);
      for (const s of [-1, 1]) {
        const X = (a) => s * a;
        const hx0 = Math.min(X(26), X(14)), hx1 = Math.max(X(26), X(14));
        B.block(hx0, -10, hx1, 2, 3.2, 14);                         // the house, its upstairs floor on top
        B.wall(hx0, 2, hx1, 6, 0.2, 4); B.deco(hx0, 3.0, 2, hx1, 3.25, 6.2, 15); for (const z of [5.7]) for (const x of [hx0 + 0.3, hx1 - 0.6]) B.wall(x, z, x + 0.3, z + 0.3, 3.0, 15);   // the porch, its roof and posts
        const fx = s < 0 ? hx1 - 0.3 : hx0, fx1 = fx + 0.3;
        B.wall(fx, -10, fx1, -8.2, 3, 14, 3.2); B.wall(fx, -6, fx1, -3.2, 3, 14, 3.2); B.wall(fx, -1, fx1, 2, 3, 14, 3.2);       // upstairs, toward the street, with windows
        B.wall(fx, -8.2, fx1, -6, 1.0, 14, 3.2); B.wall(fx, -8.2, fx1, -6, 0.6, 14, 5.6); B.wall(fx, -3.2, fx1, -1, 1.0, 14, 3.2); B.wall(fx, -3.2, fx1, -1, 0.6, 14, 5.6);
        B.wall(hx0, -10.3, hx1, -10, 3, 14, 3.2); B.wall(hx0, 1.7, hx1, 2, 3, 14, 3.2); B.ceil(hx0 - 0.2, -10.4, hx1 + 0.2, 2.4, 6.2, 15, 0.3);
        const bx0 = s < 0 ? X(29) : X(26), bx1 = s < 0 ? X(26) : X(29);
        B.ramp(Math.min(bx0, bx1), 8.4, Math.max(bx0, bx1), 2, 0, 3.2, 'z', 0); B.block(Math.min(bx0, bx1), -10, Math.max(bx0, bx1), 2, 3.2, 1);   // the stairs round the back, the walkway along it
        B.rail(s < 0 ? X(29) : X(29), -10, s < 0 ? X(29) : X(29), 2, 3.2);
        for (const z of [-22, -14, 14, 22]) B.crate(X(20), z, 2.4, 1.2, 1.1, 15);
        B.wall(Math.min(X(8), X(8.3)), -24, Math.max(X(8), X(8.3)), -3, 1.1, 15); B.wall(Math.min(X(8), X(8.3)), 3, Math.max(X(8), X(8.3)), 24, 1.1, 15);   // fences along the street
        B.wall(Math.min(X(30), X(30.3)), -26, Math.max(X(30), X(30.3)), 26, 1.6, 15);    // the back fence
        B.screen(s < 0 ? hx1 - 0.35 : hx0 + 0.3, 4.2, -5.6, s < 0 ? hx1 - 0.3 : hx0 + 0.35, 4.8, -3.6);
      }
      B.block(-1.6, -7, 1.6, 7, 3.0, 1); for (let z = -6; z < 6; z += 1.6) { B.deco(-1.65, 1.7, z, 1.65, 2.5, z + 1.1, 13); } B.deco(-1.7, 0, -7.1, 1.7, 0.5, 7.1, 3);
      B.crate(5, 14, 2, 4.4, 1.4, 1); B.crate(-5, -14, 2, 4.4, 1.4, 1); B.crate(-4.5, 17, 1.2, 1.2, 1.0, 15); B.crate(4.5, -18, 1.2, 1.2, 1.0, 15);
      B.door(0, 0, -26, [0, 1]);
      for (const z of [16, 0, -16]) for (const s of [-1, 1]) B.pole(s * 9.2, z, 5.5, [s * 5, 0, z], 4.5);
      B.lamp([-20, 6.0, -4], null, 2.6, 0, [1, 0.8, 0.6]); B.lamp([20, 6.0, -4], null, 2.6, 0, [1, 0.8, 0.6]); B.lamp([-27.5, 5, 4], null, 2, 0, [1, 0.8, 0.6]); B.lamp([27.5, 5, 4], null, 2, 0, [1, 0.8, 0.6]); B.lamp([0, 7, -22], [0, 0, -24], 5, 0.6, null, true);
      B.start = { p: [0, 0, 22], yaw: 0 };
      B.trig.push({ when: 'start', msg: 'CLEAR THE STREET', spawns: [['gunner', 16, -7, { how: 'run', hold: true }], ['gunner', -16, -2, { how: 'run', hold: true }], ['runner', 0, -18], ['runner', -4, -20]] });
      B.trig.push({ when: { zone: [-32, 10, 32, -26] }, spawns: [['runner', -28.5, 6, { how: 'drop', dropH: 2.5 }], ['runner', -28.5, 12, { how: 'drop', dropH: 2.5 }], ['runner', 28.5, 6, { how: 'drop', dropH: 2.5 }], ['runner', 28.5, 12, { how: 'drop', dropH: 2.5 }], ['crawler', 5, -21], ['crawler', -5, -21]] });
      B.trig.push({ when: { zone: [-32, -2, 32, -26] }, cp: [0, 10, 0], spawns: [['gunner', -16, -7, { hold: true }], ['gunner', 16, -2, { hold: true }], ['brute', 0, -21], ['runner', -10, -22], ['runner', 10, -22], ['runner', 0, -24, { how: 'drop' }]] });
    } });

  // 4. THE PIT: a sunken yard of sand and pipes, a tower in the middle with its stairs round the outside; the way out is at the top
  DEFS.push({ name: 'THE PIT', sub: 'THE WAY OUT IS UP', goal: 'CLIMB THE TOWER', pal: PAL.pit,
    help: 'A sunken yard, pipes, scaffolding, and a tower in the middle with stairs round the outside of it. Something on top of the tower watches the whole pit. The way out is at the top.',
    build(B) {
      B.floor(-22, -22, 22, 22); B.wall(-22.6, -22.6, -22, 22.6, 9); B.wall(22, -22.6, 22.6, 22.6, 9); B.wall(-22.6, 22, 22.6, 22.6, 9); B.wall(-22.6, -22.6, 22.6, -22, 9);
      for (let i = 0; i < 40; i++) { const x = rnd(-20, 20), z = rnd(-20, 20); if (Math.abs(x) < 6 && Math.abs(z) < 6) continue; B.deco(x - rnd(0.5, 2), 0, z - rnd(0.5, 2), x + rnd(0.5, 2), rnd(0.03, 0.12), z + rnd(0.5, 2), 4); }
      B.wall(-2.5, -2.5, 2.5, 2.5, 10, 4); B.box(-2.5, 9.9, -2.5, 2.5, 10, 2.5, 0);
      B.ramp(-2.5, 2.5, 2.5, 4.5, 0, 2.5, 'x', 0); B.block(2.5, 2.5, 4.5, 4.5, 2.5, 1);
      B.ramp(2.5, 2.5, 4.5, -2.5, 2.5, 5, 'z', 0); B.block(2.5, -4.5, 4.5, -2.5, 5, 1);
      B.ramp(2.5, -4.5, -2.5, -2.5, 5, 7.5, 'x', 0); B.block(-4.5, -4.5, -2.5, -2.5, 7.5, 1);
      B.ramp(-4.5, -2.5, -2.5, 2.5, 7.5, 10, 'z', 0);
      B.rail(-2.5, 2.5, 2.5, 2.5, 10); B.rail(2.5, 2.5, 2.5, -2.5, 10); B.rail(-2.5, -2.5, 2.5, -2.5, 10);
      for (const [x, z] of [[2.6, 2.6], [-2.6, -2.6], [2.6, -2.6]]) B.deco(x - 0.1, 0, z - 0.1, x + 0.1, 10, z + 0.1, 1);
      // pipes: low ones to hide behind, a high one overhead
      B.box(-22, 0, -12.6, -6, 1.2, -11.4, 1, { nowalk: true }); for (let x = -21; x < -6; x += 3) B.deco(x, 0, -12.8, x + 0.4, 1.35, -11.2, 3);
      B.box(11.4, 0, 6, 12.6, 1.2, 22, 1, { nowalk: true }); for (let z = 7; z < 22; z += 3) B.deco(11.2, 0, z, 12.8, 1.35, z + 0.4, 3);
      B.box(6, 3.4, 11.5, 22, 4.4, 12.5, 1, { ceil: true }); for (const x of [8, 14, 20]) B.wall(x - 0.15, 11.85, x + 0.15, 12.15, 3.4, 1);
      // scaffolds: one with a ramp up (the gunners' stand), one you cannot reach
      B.block(14, -22, 22, -14, 4, 15); B.ramp(14, -6, 16, -14, 0, 4, 'z', 0); B.rail(14, -14, 14, -22, 4); B.rail(14, -14, 22, -14, 4);
      B.block(-22, 14, -15, 22, 3.6, 15); B.rail(-15, 14, -15, 22, 3.6);
      for (const [x, z] of [[-1.5, 13.5], [1.6, 14], [-12, 4], [8, -9], [-8, -16], [17, -2], [-17, 7]]) B.crate(x, z, 1.6, 1.2, 1.2, 1);
      B.pad(0, 10, 0);
      B.balls(-4.2, 6.2, 0, 1.1, 46);
      for (const [x, z] of [[-14, -14], [14, 14], [-14, 14], [14, -14]]) B.lamp([x, 9.5, z], [x * 0.4, 0, z * 0.4], 6, 0.6, [1, 0.82, 0.6], true);
      B.lamp([0, 13, 0], [0, 0, 0], 1.8, 0.4, [1, 0.8, 0.6], true); B.lamp([18, 7.5, -18], null, 2.5, 0, [1, 0.8, 0.6]);
      B.start = { p: [0, 0, 18], yaw: 0 };
      B.trig.push({ when: 'start', msg: 'CLIMB THE TOWER', spawns: [['marksman', 0, 1.8, { how: 'run', hold: true, y: 10 }], ['gunner', 17, -18, { how: 'run', hold: true }], ['gunner', 19.5, -16, { how: 'run', hold: true }], ['runner', -14, -8], ['runner', 12, -6]] });
      B.trig.push({ when: { zone: [-12, -12, 12, 12] }, spawns: [['crawler', -19, 0], ['crawler', 19, 4], ['crawler', 0, -19], ['runner', -18, -18], ['runner', 18, 18], ['runner', -18, 10]] });
      B.trig.push({ when: { minY: 4 }, cp: [-6, 4, 0], spawns: [['runner', -3.5, 3.5], ['runner', -6, 6], ['brute', 8, 8], ['gunner', -18, 18, { how: 'drop', hold: true }], ['crawler', 6, -6]] });
    } });

  // 5. THE FACILITY: a grid of rooms and the doors between them; turrets in the ceilings, things in the vents
  DEFS.push({ name: 'THE FACILITY', sub: 'ROOMS AND DOORS', goal: 'FIND THE WAY THROUGH', pal: PAL.lab,
    help: 'A grid of rooms and the doors between them. The doors open as you come; the red ones not until the rooms before them are clear. Turrets in the ceilings, crawlers in the vents.',
    build(B) {
      const H = 3.4, XS = [-18, -9, 0, 9, 18], ZS = [13.5, 4.5, -4.5, -13.5];
      B.floor(-18, -13.5, 18, 13.5, 0, 14, 0.6); B.ceil(-18.4, -13.9, 18.4, 13.9, H, 14, 0.3);
      // outer walls (the way out in the north wall of the last room)
      B.wall(-18.4, -13.9, -18, 13.9, H, 14); B.wall(18, -13.9, 18.4, 13.9, H, 14); B.wall(-18.4, 13.5, 18.4, 13.9, H, 14); B.wall(-18.4, -13.9, 12, -13.5, H, 14); B.wall(15, -13.9, 18.4, -13.5, H, 14);
      // the walls between the rooms: a door in the middle of some, nothing in the others
      const vdoor = { '-9': [1, 1, 0], '0': [0, 1, 1], '9': [1, 0, 1] };   // per row (r0 north .. r2 south): door?
      const hdoor = { '4.5': [0, 1, 1, 0], '-4.5': [1, 0, 1, 1] };         // per column (c0 west .. c3 east)
      const locks = { 'v0:2': 3, 'h-4.5:2': 3, 'v9:2': -1 };
      for (const x of [-9, 0, 9]) for (let r = 0; r < 3; r++) { const z1 = ZS[r], z0 = ZS[r + 1], zm = (z0 + z1) / 2; if (vdoor[String(x)][r]) { B.wall(x - 0.2, zm + 0.8, x + 0.2, z1, H, 14); B.wall(x - 0.2, z0, x + 0.2, zm - 0.8, H, 14); B.sdoor(x - 0.12, zm - 0.8, x + 0.12, zm + 0.8, H - 0.6, locks['v' + x + ':' + r] !== undefined ? locks['v' + x + ':' + r] : -1); B.wall(x - 0.2, zm - 0.8, x + 0.2, zm + 0.8, 0.6, 14, H - 0.6); } else B.wall(x - 0.2, z0, x + 0.2, z1, H, 14); }
      for (const z of [4.5, -4.5]) for (let c = 0; c < 4; c++) { const x0 = XS[c], x1 = XS[c + 1], xm = (x0 + x1) / 2; if (hdoor[String(z)][c]) { B.wall(x0, z - 0.2, xm - 0.8, z + 0.2, H, 14); B.wall(xm + 0.8, z - 0.2, x1, z + 0.2, H, 14); B.sdoor(xm - 0.8, z - 0.12, xm + 0.8, z + 0.12, H - 0.6, locks['h' + z + ':' + c] !== undefined ? locks['h' + z + ':' + c] : -1); B.wall(xm - 0.8, z - 0.2, xm + 0.8, z + 0.2, 0.6, 14, H - 0.6); } else B.wall(x0, z - 0.2, x1, z + 0.2, H, 14); }
      // in the rooms: desks and screens, the washroom's stalls, racks
      for (const [x, z] of [[-13.5, 9], [-4.5, 11.5], [4.5, 0], [-13.5, -9], [13.5, 0], [4.5, -9.5], [-4.5, -1.5]]) { B.block(x - 1.6, z - 0.5, x + 1.6, z + 0.5, 0.9, 1); B.screen(x - 0.5, 0.92, z - 0.1, x + 0.5, 1.5, z + 0.05); }
      for (const z of [6.2, 8.4, 10.6, 12.8]) B.wall(13.5, z - 0.05, 18, z + 0.05, 2.2, 14);
      for (const x of [-7.5, -1.5]) B.wall(x, -12.5, x + 0.6, -6.5, 2.4, 1);
      for (const [x, z] of [[-13.5, 9], [-4.5, 9], [4.5, 9], [13.5, 9], [-13.5, 0], [-4.5, 0], [4.5, 0], [13.5, 0], [-13.5, -9], [-4.5, -9], [4.5, -9], [13.5, -9]]) B.lamp([x, H - 0.25, z], null, 1.5, 0, [0.85, 0.95, 1.0]);
      for (const [x, z] of [[-4.5, 4], [4.5, -5], [8.6, -9]]) B.deco(x - 0.5, H - 0.05, z - 0.5, x + 0.5, H, z + 0.5, 3);
      B.door(13.5, 0, -13.5, [0, 1]);
      B.start = { p: [-13.5, 0, 11], yaw: Math.PI / 2 };
      B.trig.push({ when: 'start', msg: 'FIND THE WAY THROUGH', spawns: [['turret', -4.5, 0, { y: H - 0.05, n: new V3(0, -1, 0), dormant: false }], ['turret', 4.5, -9, { y: H - 0.05, n: new V3(0, -1, 0) }]] });
      B.trig.push({ when: { zone: [-9, 4.5, 0, 13.5] }, spawns: [['runner', -7.5, 12.5], ['runner', -1.5, 6], ['crawler', -4.5, 9, { how: 'drop', dropH: 2.8 }], ['gunner', -4.5, -1.8, { hold: true }]] });
      B.trig.push({ when: { zone: [-9, -4.5, 0, 4.5] }, cp: [-4.5, 7, Math.PI], spawns: [['crawler', 4.5, 0, { how: 'drop', dropH: 2.8 }], ['crawler', 4.5, 2, { how: 'drop', dropH: 2.8 }], ['runner', 4.5, 9], ['runner', 6.5, 11.5]] });
      B.trig.push({ when: { zone: [0, -4.5, 9, 4.5] }, cp: [-4.5, 0, -Math.PI / 2], spawns: [['runner', 4.5, 11], ['runner', 13.5, 9], ['runner', 15.5, 11.5], ['gunner', 4.5, -11, { hold: true }], ['runner', 3, 10]] });
      B.trig.push({ when: { zone: [0, -13.5, 9, -4.5] }, cp: [4.5, -2, Math.PI], spawns: [['brute', 13.5, -9], ['runner', 13.5, -12], ['runner', 16, -6], ['crawler', 4.5, -7, { how: 'drop', dropH: 2.8 }], ['crawler', 2, -11, { how: 'drop', dropH: 2.8 }]] });
    } });

  // 6. ASCENSION: platforms over nothing, joined by narrow bridges and ramps, climbing toward the way out
  DEFS.push({ name: 'ASCENSION', sub: 'OVER NOTHING', goal: 'CROSS TO THE FAR PLATFORM', pal: PAL.void,
    help: 'Platforms over nothing, narrow bridges and ramps between them, climbing to the way out. Fall and you are back where you last stood safe, the worse for it. Turrets guard the long bridge; a marksman the high one.',
    build(B) {
      B.W.killY = -30;
      const pl = (x0, z0, x1, z1, y, k) => { B.box(x0, y - 1.5, z0, x1, y, z1, k === undefined ? 1 : k); B.deco(x0 + 0.4, y - 3.5, z0 + 0.4, x1 - 0.4, y - 1.5, z1 - 0.4, 3); B.deco(x0, y - 0.04, z0, x1, y + 0.02, z0 + 0.25, 12); B.deco(x0, y - 0.04, z1 - 0.25, x1, y + 0.02, z1, 12); };
      pl(-4, 22, 4, 30, 0); B.box(-1, -0.6, 10, 1, 0, 22, 0); pl(-8, 0, 8, 10, 0);
      B.crate(-5, 5, 1.6, 1.2, 1.2, 1); B.crate(4, 3, 1.2, 1.6, 1.2, 1); B.crate(0, 1.5, 2, 0.8, 1.0, 1);
      B.ramp(4, 0, 7, -8, 0, 4, 'z', 0); pl(2, -18, 12, -8, 4); B.crate(6, -12, 1.6, 1.6, 1.2, 1); B.crate(10, -16, 1.2, 1.2, 1.0, 1);
      B.box(-16, 3.4, -14, 2, 4, -12, 0); B.box(-8, 3.4, -17.5, -6, 4, -14, 0); pl(-8.5, -18.5, -5.5, -17.5, 4); B.box(-12, 3.4, -12, -10, 4, -9, 0); pl(-12.5, -9, -9.5, -8, 4);
      pl(-24, -20, -16, -8, 4); B.crate(-20, -12, 1.6, 1.2, 1.2, 1);
      B.ramp(-22, -20, -19, -28, 4, 8, 'z', 0); pl(-26, -38, -14, -28, 8); B.crate(-17, -31, 1.2, 1.6, 1.2, 1);
      B.box(-14, 7.4, -34, 4, 8, -32, 0); pl(4, -38, 12, -28, 8);
      for (const [x0, z0, x1, z1, y] of [[12, -2, 17, 4, 2], [-10, -26, -5, -22, 6]]) pl(x0, z0, x1, z1, y);
      for (const [x, z, h] of [[0, -60, 70], [-40, -10, 60], [36, -30, 50], [30, 30, 40], [-34, 26, 45]]) B.deco(x - 4, -60, z - 4, x + 4, h, z + 4, 4);
      B.pad(8, 8, -34);
      { const lw = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.58, 0.62), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); lw.position.set(8, 11.5, -38.05); B.prop(lw); }
      for (const [x, y, z] of [[0, 4, 26], [0, 4, 5], [7, 8, -13], [-20, 8, -14], [-20, 12, -33], [8, 12, -33], [-7, 7, -13]]) B.lamp([x, y, z], [x, y - 6, z], 4.5, 0.5, [0.8, 0.9, 1.0], true);
      B.lamp([14.5, 5, 1], null, 2, 0, [1, 0.5, 0.3]); B.lamp([-7.5, 9, -24], null, 2, 0, [1, 0.5, 0.3]);
      B.start = { p: [0, 0, 27], yaw: 0 };
      B.trig.push({ when: 'start', msg: 'CROSS TO THE FAR PLATFORM', spawns: [['marksman', -20, -36, { how: 'run', hold: true }], ['gunner', 14.5, 1, { how: 'run', hold: true }], ['turret', -7, -18, { y: 4 }], ['turret', -11, -8.5, { y: 4 }]] });
      B.trig.push({ when: { zone: [-8, 0, 8, 10] }, spawns: [['runner', -4, 2, { how: 'drop' }], ['runner', 3, 7, { how: 'drop' }], ['runner', 5, 1, { how: 'drop' }], ['crawler', 0, 3, { how: 'drop' }]] });
      B.trig.push({ when: { zone: [2, -18, 12, -8], minY: 3 }, cp: [7, -10, Math.PI / 2], spawns: [['runner', 4, -16, { how: 'drop' }], ['runner', 10, -10, { how: 'drop' }], ['runner', 8, -17, { how: 'drop' }], ['gunner', -7.5, -24, { how: 'drop', hold: true }]] });
      B.trig.push({ when: { zone: [-24, -20, -16, -8], minY: 3 }, cp: [-18, -10, 0], spawns: [['brute', -20, -17, { how: 'drop' }], ['runner', -22, -10, { how: 'drop' }], ['runner', -18, -18, { how: 'drop' }]] });
      B.trig.push({ when: { zone: [-26, -38, -14, -28], minY: 7 }, cp: [-20, -30, 0], spawns: [['runner', -24, -36, { how: 'drop' }], ['runner', -16, -36, { how: 'drop' }], ['runner', -20, -37, { how: 'drop' }], ['crawler', 8, -31], ['crawler', 9, -35]] });
    } });

  // 7. THE LONG HANGAR: a hangar a hundred metres long, crates and wrecks down it, catwalks along its walls, the marksmen at the far end
  DEFS.push({ name: 'THE LONG HANGAR', sub: 'THE LAST WAY OUT', goal: 'REACH THE GANTRY', pal: PAL.hangar,
    help: 'A hangar a hundred metres long: crates and two wrecks down the floor, a catwalk along each wall (the ramps up are part way along), a gantry across the far end. The marksmen up there can see the whole floor. The way out is on the gantry.',
    build(B) {
      const L0 = 10, L1 = -110, HH = 22;
      B.floor(-20, L1, 20, L0); B.wall(-20.6, L1 - 0.6, -20, L0 + 0.6, HH, 4); B.wall(20, L1 - 0.6, 20.6, L0 + 0.6, HH, 4); B.wall(-20.6, L0, 20.6, L0 + 0.6, HH, 4); B.wall(-20.6, L1 - 0.6, 20.6, L1, HH, 4);
      B.ceil(-20.6, L1 - 0.6, 20.6, L0 + 0.6, HH, 3, 0.6);
      for (let z = L0 - 8; z > L1; z -= 12) { B.deco(-20, HH - 1.6, z - 0.3, 20, HH - 1.0, z + 0.3, 1); for (let x = -18; x <= 18; x += 6) B.deco(x - 0.1, HH - 2.6, z - 0.1, x + 0.1, HH - 1.6, z + 0.1, 1); B.deco(-20, 0, z - 0.5, -19.6, HH, z + 0.5, 1); B.deco(19.6, 0, z - 0.5, 20, HH, z + 0.5, 1); }
      for (let z = L0 - 2; z > L1; z -= 6) B.deco(-0.1, 0.01, z, 0.1, 0.02, z - 3, 12);
      // the catwalks (on solid footings: nothing walks under them), the ramps up to them, the gantry
      B.block(-20, L1, -17, -14, 7, 1); B.block(17, L1, 20, -14, 7, 1); B.rail(-17, -14, -17, L1 + 6, 7); B.rail(17, -14, 17, L1 + 6, 7);
      B.ramp(-17, 2, -14, -16, 0, 7, 'z', 0); B.ramp(14, -50, 17, -64, 0, 7, 'z', 0);
      B.block(-17, L1, 17, -104, 7, 1); B.rail(-17, -104, 17, -104, 7);
      for (let x = -15; x <= 15; x += 5) B.deco(x - 0.6, 0.4, -103.98, x + 0.6, 6.4, -103.9, 3);
      // the floor: crates, and two wrecked craft
      const crates = [[-9, -8, 2, 2, 1.2], [6, -6, 2, 2, 2.4], [-4, -18, 2.4, 1.2, 1.2], [11, -20, 2, 2, 1.2], [-13, -26, 2, 2, 2.4], [8, -32, 1.2, 2.4, 1.2], [-2, -50, 2, 2, 1.2], [-12, -54, 2, 2, 1.2], [12, -48, 2, 2, 2.4], [-6, -64, 2.4, 1.2, 1.2], [-14, -76, 2, 2, 2.4], [12, -90, 2, 2, 1.2], [-4, -92, 2, 2, 2.4], [5, -96, 2.4, 1.2, 1.2], [-11, -96, 2, 2, 1.2]];
      for (const [x, z, w, d, h] of crates) B.crate(x, z, w, d, h);
      const wreck = (x0, z0, x1, z1) => { B.box(x0, 0, z0, x1, 3.6, z1, 1, { nowalk: true }); B.box(x0 + 1, 3.6, z0 + 1, x1 - 1, 5, z1 - 1, 1, { nowalk: true }); B.deco(x0 - 3, 1.8, (z0 + z1) / 2 - 1, x0, 2.2, (z0 + z1) / 2 + 1, 1); B.deco(x1, 1.8, (z0 + z1) / 2 - 1, x1 + 3, 2.2, (z0 + z1) / 2 + 1, 1); for (let z = Math.min(z0, z1) + 1; z < Math.max(z0, z1) - 1; z += 2) B.deco(x0 - 0.02, 2.2, z, x1 + 0.02, 2.8, z + 1.2, 13); };
      wreck(-8, -44, 1, -30); wreck(2, -84, 10, -70);
      B.seats(12, 16.4, -1, 0, -1);
      B.door(0, 7, L1, [0, 1]);
      for (let z = L0 - 6; z > L1; z -= 18) for (const x of [-9, 9]) B.lamp([x, HH - 0.8, z], [x * 0.6, 0, z - 2], 6, 0.6, null, true);
      for (let z = -20; z > L1; z -= 22) { B.lamp([-18.5, 9.5, z], null, 2, 0, [1, 0.6, 0.35]); B.lamp([18.5, 9.5, z - 11], null, 2, 0, [1, 0.6, 0.35]); }
      B.lamp([0, 11, -106], [0, 7, -106], 4, 0.4, [1, 0.85, 0.7], true);
      B.start = { p: [0, 0, 6], yaw: 0 };
      B.trig.push({ when: 'start', msg: 'REACH THE GANTRY', spawns: [['marksman', -6, -107, { how: 'run', hold: true }], ['marksman', 6, -107, { how: 'run', hold: true }], ['gunner', -18.5, -50, { how: 'run', hold: true }], ['gunner', 18.5, -40, { how: 'run', hold: true }]] });
      B.trig.push({ when: { zone: [-20, -15, 20, L1] }, spawns: [['runner', -3, -27], ['runner', 0, -28], ['runner', 3, -27], ['runner', -10, -36], ['runner', 2, -46], ['crawler', 6, -40], ['crawler', -10, -40]] });
      B.trig.push({ when: { zone: [-20, -50, 20, L1] }, cp: [0, -46, 0], spawns: [['brute', -6, -62], ['brute', 6, -66], ['runner', -10, -66], ['runner', 10, -60], ['runner', 0, -68], ['runner', -2, -60], ['gunner', 18.5, -80, { how: 'drop', hold: true }]] });
      B.trig.push({ when: { zone: [-20, -85, 20, L1] }, cp: [0, -82, 0], horn: true, spawns: [['runner', -8, -94, { how: 'drop' }], ['runner', 8, -94, { how: 'drop' }], ['runner', 0, -98, { how: 'drop' }], ['runner', -14, -88, { how: 'drop' }], ['runner', 14, -88, { how: 'drop' }], ['runner', 0, -88, { how: 'drop' }], ['crawler', -6, -100], ['crawler', 6, -100], ['crawler', 0, -101], ['gunner', -10, -106, { how: 'drop', hold: true, y: 7 }], ['gunner', 10, -106, { how: 'drop', hold: true, y: 7 }]] });
    } });

  /* ================= what js/towerdeep.js asks of this ================= */
  return {
    FX, attach(scene) { FX.scene = scene; },
    foes: { spawn, tick: tickAll, pick, hurt, foe: foeAt, clear, alive, list: FOES, kill },
    bolt, boom, flash,
    start, tick, step, shot, respawn,
    foe(o, d) { return foeAt(o, d); },
    scene() { return LV.scene; },
    locked() { return LV.lock || LV.done; },
    fade() { return LV.fade; },
    state: LV, DEFS, World,
    skip() { clear((f) => f.alive); for (const tr of LV.trig) tr.fired = true; },
  };
}
