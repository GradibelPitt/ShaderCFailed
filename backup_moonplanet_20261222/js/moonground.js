// The Moon's ground, its heights only: one copy, shared by the Moon Station (js/moonstation.js) and the Earthfall cutscene (js/earthfall.js),
// which must stand on the same regolith (user, 2026-12-18). Metres, in the station's own measures. No three.js in here: each scene makes
// its own mesh and its own shader from groundGrid().
//   OUT          the ground's level (y), the settlement's crater: its middle (sx, sz) and radius (cr);  MOON_R the Moon's radius
//   rfbm(x, y)   ridged noise, 0..1 (the cliff in the hall is made with it too)
//   groundH      the height at x, z: hills, 700 craters, the curve of the Moon
//   groundGrid() the grid as drawn: { N, L, pos: [x, y, z, ...], idx: [...] }, fine under the settlement and coarse far off
export const OUT = { y: -700, sx: -10500, sz: -11000, cr: 1700 };
export const MOON_R = 1737000;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function n2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
export function rfbm(x, y) { let a = 0.5, s = 0; for (let k = 0; k < 6; k++) { const r = 1 - Math.abs(n2(x, y) * 2 - 1); s += a * r * r; x = x * 2.02 + 3.1; y = y * 2.02 + 7.3; a *= 0.5; } return s; }

// the craters: [x, z, radius, depth, flat floor]
const craters = [];
{
  const r = mulberry32(919);
  craters.push([OUT.sx, OUT.sz, OUT.cr, 0.09, 1]);
  for (let k = 0; k < 700; k++) { const R = 25 * Math.pow(400, r()), a = r() * Math.PI * 2, dist = 300 + r() * 90000; if (dist < 3800 + R) continue; craters.push([OUT.sx + Math.cos(a) * dist, OUT.sz + Math.sin(a) * dist * 0.9 - 6000, R, 0.12 + 0.12 * r()]); }
}
// which of them can reach a spot, by squares of the ground (a crater shows out to 1.8 of its radius). They are kept in the same order in
// every square, so the sums, and so the heights, come out the same to the last digit as going through all 700 each time.
const CELL = 2000, NONE = [], cells = new Map(), key = (i, j) => (i + 4096) * 8192 + (j + 4096);
for (const c of craters) {
  const e = c[2] * 1.8;
  for (let i = Math.floor((c[0] - e) / CELL); i <= Math.floor((c[0] + e) / CELL); i++) for (let j = Math.floor((c[1] - e) / CELL); j <= Math.floor((c[1] + e) / CELL); j++) {
    const k = key(i, j), l = cells.get(k); if (l) l.push(c); else cells.set(k, [c]);
  }
}
export function groundH(x, z) {
  const dd = Math.hypot(x - OUT.sx, z - OUT.sz), calm = 0.25 + 0.75 * clamp((dd - 2600) / 4000, 0, 1);   // the ground round the settlement is gentler
  let h = (260 * rfbm(x / 9000, z / 9000) + 60 * rfbm(x / 1500 + 5, z / 1500)) * calm;
  for (const c of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE) {
    const R = c[2], dp = c[3], dx = x - c[0], dz = z - c[1]; if (Math.abs(dx) > R * 1.8 || Math.abs(dz) > R * 1.8) continue;
    const d = Math.hypot(dx, dz) / R;
    if (d < 1) h += R * dp * ((c[4] ? d * d * d * d : d * d) - 1) * 0.9;
    h += R * dp * 0.28 * Math.exp(-Math.pow((d - 1) * 3.2, 2));
  }
  return OUT.y + clamp(h, -2600, 380) - dd * dd / (2 * 1737000);   // and the ground curves away: the Moon is small
}
export function groundGrid() {
  const N = 340, L = 115000, pos = [], idx = [];
  const at = (s) => Math.sign(s) * s * s * L;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = OUT.sx + at(i / N * 2 - 1), z = OUT.sz + at(j / N * 2 - 1), dd = Math.hypot(x - OUT.sx, z - OUT.sz), gh = groundH(x, z);
    // out toward the grid's edge the ground eases onto the Moon's true sphere, where the sphere past it takes over (no ragged edge)
    pos.push(x, gh + (OUT.y - (MOON_R - Math.sqrt(MOON_R * MOON_R - dd * dd)) - gh) * clamp((dd - 80000) / 20000, 0, 1), z);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  return { N, L, pos, idx };
}
// A mesh as big as this ground is never all in view, but as one piece all of it is worked through every frame. This cuts a geometry into
// pieces that are drawn only when they are in view (frustum culling). The pieces share the one set of points and normals, so there is no
// seam and nothing looks different. key(a): which piece the triangle starting at point a belongs to.
//   THREE    the page's three.js      returns a list of BufferGeometry, each with its own bounding sphere
export function cutUp(THREE, g, key) {
  const ix = g.index.array, pos = g.attributes.position, lists = new Map();
  for (let k = 0; k < ix.length; k += 3) { const q = key(ix[k]); let l = lists.get(q); if (!l) lists.set(q, l = []); l.push(ix[k], ix[k + 1], ix[k + 2]); }
  const out = [], v = new THREE.Vector3(), bx = new THREE.Box3();
  for (const l of lists.values()) {
    const p = new THREE.BufferGeometry(); for (const n in g.attributes) p.setAttribute(n, g.attributes[n]); p.setIndex(l);
    bx.makeEmpty(); for (const i of l) bx.expandByPoint(v.fromBufferAttribute(pos, i));
    const s = p.boundingSphere = new THREE.Sphere(); bx.getCenter(s.center); let r = 0; for (const i of l) r = Math.max(r, s.center.distanceToSquared(v.fromBufferAttribute(pos, i))); s.radius = Math.sqrt(r) + 1;
    p.boundingBox = bx.clone(); out.push(p);
  }
  return out;
}
// the whole ground as pieces: the grid (cut 5 by 5), and past it the rest of the Moon: the true sphere (radius 1737 km), from 100 km out to
// well past the horizon, a little under the grid so the two never fight where they overlap (cut in 8 round the compass).
// add(geometry, isSphere) is called for each; the grid's points come back, for finding the height as drawn.
export function buildGround(THREE, add) {
  const { N, L, pos, idx } = groundGrid(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n1 = N + 1, C = N / 5; for (const p of cutUp(THREE, g, (a) => Math.floor(Math.min(N - 1, a % n1) / C) + 5 * Math.floor(Math.min(N - 1, Math.floor(a / n1)) / C))) add(p, false);
  const sg = new THREE.SphereGeometry(MOON_R - 40, 512, 96, 0, Math.PI * 2, 100000 / MOON_R, 0.75);
  for (const p of cutUp(THREE, sg, (a) => Math.floor(Math.min(511, a % 513) / 64))) add(p, true);
  return { N, L, P: g.attributes.position.array };
}
