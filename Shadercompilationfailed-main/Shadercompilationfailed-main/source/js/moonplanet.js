// The whole Moon (user, 2026-12-22: "it has to be an actual Moon, a sphere: you can fly the pod round to its far side, or any side;
// all of the regolith is solid; and nothing of how the Moon Station looks now may change").
//
// What was there before, and is still there untouched: the ground under the station (a grid of real hills and craters, 115 km every way,
// js/moonground.js) and past it a cap of the Moon's sphere out to some 1400 km. That is all that can be seen from the station, the platform,
// the gantry or the way out to RELAY 0417, so none of those views changes by a single pixel. This file adds the rest:
//
//   the far ground   The rest of the sphere, all the way round, drawn in pieces that get finer the nearer you are (a cube laid on the sphere,
//                    each face a quadtree of 32 x 32 patches with skirts down their edges; pieces behind the Moon's own curve, or under the
//                    ground that was already there, are never built). It wears the very same regolith: the material's own shader text is
//                    taken from js/moonstation.js as it runs and only told where it is (see chunkMaterial). Beyond 500 km from the station
//                    the far ground has hills and big craters of its own (relief below), so the far side is not a billiard ball.
//   being solid      hit(): the pod is stopped by the ground wherever it is, pushed back out along the Moon's own "up" (toward the pod from
//                    the Moon's middle), bounced and slid as before. Over the old grid nothing changes (the pod's own code runs as it did).
//   the way home     around(): the autopilot's straight line to the relay is bent over the Moon's edge when the Moon is in the way.
//
// Nothing of this is built, drawn or even looked at until the pod is far enough out for it to be seen; on foot it costs nothing.
// Far from the station (over 230 km) the old cap gives way to the pieces here, which lie true to the ground the pod is stopped by,
// and the camera sees far enough for the whole globe. Coming back, it is all put back as it was.
//
// How it is made follows the usual way of drawing planets (looked at for this: github.com/ZyFou/ProceduralPlanets, MIT: cube-sphere
// quadtree, horizon culling, skirts; github.com/tschie/terrain-cdlod, MIT; github.com/Illation/PlanetRenderer, MIT). No code of theirs is in here.
//
// moonstation.js:  const PLANET = initPlanet({ THREE, camera, parent: OUTG, mat, caps, gridL });  PLANET.frame(POD.active) every frame;
//                  initPod({ ..., planet: PLANET }).   window.__moon.planet for the console: stats(), at(lat, lon, alt), up(pos), alt(pos).
import { OUT, MOON_R } from './moonground.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------------- measures ---------------- */
export const RS = MOON_R - 40;                         // the sphere the old cap lies on (a little under the grid)
export const CY = OUT.y - MOON_R;                      // the Moon's middle: straight below the settlement (x OUT.sx, z OUT.sz)
const CAP_IN = 100000 / MOON_R, CAP_OUT = CAP_IN + 0.75;   // the old cap: from 100 km out to here (angles from the station's "up")
const N = 32, MAXL = 12, SPLIT = 1.2;                  // a piece is N x N; the finest are some 650 m across; split when nearer than SPLIT x its width
const FAR_ON = 230000, FAR_OFF = 200000;               // how far from the settlement the eye must be for the pieces to take over from the cap
const RELIEF0 = Math.cos(500000 / MOON_R), RELIEF1 = Math.cos(800000 / MOON_R);   // hills of its own: none within 500 km of the station, all beyond 800
const DEEP = 2600, HIGH = 600;                         // how far the far ground can lie under and over the sphere
const TILE = 524288, BAND = 3000;                      // the regolith's fine pattern is laid in tiles this big (m), cross-faded over this band

/* ---------------- the far ground's own hills and craters (heights only; metres over the sphere) ---------------- */
function h3(i, j, k) { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1103515245); n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296; }
function n3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const a = h3(i, j, k), b = h3(i + 1, j, k), c = h3(i, j + 1, k), d = h3(i + 1, j + 1, k), e = h3(i, j, k + 1), f = h3(i + 1, j, k + 1), g = h3(i, j + 1, k + 1), h = h3(i + 1, j + 1, k + 1);
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u, lo = p + (q - p) * v, hi = r + (s - r) * v;
  return lo + (hi - lo) * w;
}
function ridged(x, y, z, oct) { let a = 0.5, s = 0; for (let o = 0; o < oct; o++) { const r = 1 - Math.abs(n3(x, y, z) * 2 - 1); s += a * r * r; x = x * 2.02 + 3.1; y = y * 2.02 + 7.3; z = z * 2.02 + 5.9; a *= 0.5; } return s; }
const CRATERS = [[40000, 11], [12000, 23], [3600, 37]];   // sizes of the squares the craters are dealt out in (m), and a number of their own
// dx, dy, dz: which way from the Moon's middle (a unit vector, the station's own axes). Gentle rises, ridged hills at two sizes, craters at three.
export function relief(dx, dy, dz) {
  const g = 1 - sstep(RELIEF1, RELIEF0, dy); if (g <= 0) return 0;
  const x = dx * RS, y = dy * RS, z = dz * RS;
  let h = 260 * ridged(x / 9000, y / 9000, z / 9000, 5) + 60 * ridged(x / 1500 + 5, y / 1500, z / 1500, 4) - 125;
  h += 700 * (n3(x / 350000 + 2.5, y / 350000, z / 350000) + 0.5 * n3(x / 150000, y / 150000 + 4.5, z / 150000) - 0.75);
  for (let s = 0; s < 3; s++) {
    const S = CRATERS[s][0], sd = CRATERS[s][1], ci = Math.floor(x / S), cj = Math.floor(y / S), ck = Math.floor(z / S);
    for (let k = ck - 1; k <= ck + 1; k++) for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const r0 = h3(i + sd, j, k); if (r0 < 0.5) continue;
      let cx = (i + 0.5 + (h3(i, j + sd, k) - 0.5) * 0.8) * S, cy = (j + 0.5 + (h3(i, j, k + sd) - 0.5) * 0.8) * S, cz = (k + 0.5 + (h3(i + sd, j + sd, k) - 0.5) * 0.8) * S;
      const len = Math.sqrt(cx * cx + cy * cy + cz * cz); if (Math.abs(len - RS) > 0.75 * S) continue;   // (dealt out through space: only those near the ground count)
      const q = RS / len; cx *= q; cy *= q; cz *= q;
      const R = S * (0.07 + 0.5 * (r0 - 0.5)), ex = x - cx, ey = y - cy, ez = z - cz, d2 = ex * ex + ey * ey + ez * ez; if (d2 > R * R * 3.24) continue;
      const d = Math.sqrt(d2) / R, dp = 0.10 + 0.10 * h3(i, j + sd, k + sd);
      if (d < 1) h += R * dp * (d * d - 1) * 0.9;
      h += R * dp * 0.28 * Math.exp(-Math.pow((d - 1) * 3.2, 2));
    }
  }
  return g * clamp(h, -DEEP, HIGH);
}

/* ---------------- the cube on the sphere ---------------- */
// face f: [outward axis, sign, the two axes across it]
const FACES = [[0, 1, 1, 2], [0, -1, 1, 2], [1, 1, 0, 2], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 0, 1]];
const Q4 = Math.PI / 4, _d = [0, 0, 0];
function faceDir(f, u, v, out) {   // u, v in -1..1 across the face, equal steps of angle
  const F = FACES[f], a = Math.tan(u * Q4), b = Math.tan(v * Q4), l = 1 / Math.sqrt(1 + a * a + b * b);
  out[F[0]] = F[1] * l; out[F[2]] = a * l; out[F[3]] = b * l; return out;
}

export function initPlanet(ctx) {
  const { THREE, camera } = ctx, V3 = THREE.Vector3;
  const CX = OUT.sx, CZ = OUT.sz, L = ctx.gridL || 115000, caps = ctx.caps || [];
  const group = new THREE.Group(); group.visible = false; (ctx.parent || ctx.scene).add(group);
  const P = { group, far: false, on: false };

  /* ---------------- the regolith, told where it is ---------------- */
  // The ground's own material (kind 0 in outMat, js/moonstation.js) works its pattern out from where a point is in the world, flat: x and z.
  // Round a sphere that will not do as it is: seen from the side "x and z" smears, and millions of metres from the station the numbers
  // run out of digits. So its text is kept word for word and only given different numbers to work on:
  //   - which flat pair: x z on top and underneath (as at the station), y z or x y round the sides, cross-faded where they meet;
  //   - the fine pattern is laid in tiles (TILE across, the middle one on the station, where the numbers are then exactly the old ones),
  //     cross-faded into a second laying along the tiles' edges; the big far-off patches keep their true places;
  //   - where a point is, is taken from the piece's own middle plus a small offset (exact), not from the world (coarse out here).
  // If the text has changed so that this cannot be done, the pieces wear the material as it is (stretched at the sides, but all there).
  function chunkMaterial(m0) {
    const src = m0.fragmentShader, i0 = src.indexOf('#if KIND == 0'), i1 = src.indexOf('#elif KIND == 1'), im = src.indexOf('void main()'), it = src.lastIndexOf('float fogK'), ie = src.lastIndexOf('}');
    if (i0 < 0 || i1 < i0 || im < 0 || im > i0 || it < i1 || ie < it) return null;
    let body = src.slice(src.indexOf('\n', i0) + 1, i1), ok = true;
    const swap = (a, b) => { if (body.indexOf(a) < 0) ok = false; body = body.split(a).join(b); };
    swap('vec2 xz = vW.xz;', '');
    swap('vec3(-grad.x, 0.0, -grad.y)', '(-T1 * grad.x - T2 * grad.y)');
    if (body.indexOf('xz * 0.004') >= 0) body = body.split('xz * 0.004').join('xzT * 0.004');       // (the 250 m mottling and the 70 km patches: true places)
    if (body.indexOf('xz / 70000.0') >= 0) body = body.split('xz / 70000.0').join('xzT / 70000.0');
    { const a = 'max(dot(pn, uSun), 0.0)'; if (body.indexOf(a) >= 0) body = body.split(a).join(a + ' * day'); }   // (no sunlight on the bumps once the sun is under the Moon's own edge)
    if (!ok || /\bvW\b/.test(body) || src.slice(it, ie).indexOf('gl_FragColor') < 0) return null;
    const frag = src.slice(0, im) + `
uniform vec3 uOrgQ; uniform vec2 uOrgA[3]; uniform float uHole; uniform int uNF, uNW;
varying vec3 vRel; varying vec3 vL;
vec3 regolith(vec2 xz, vec2 xzT, vec3 n, vec3 T1, vec3 T2, float d, float day){
  vec3 col;
${body}
  return col;
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 Q = uOrgQ + vL, dm = normalize(vec3(Q.x - (${CX.toFixed(1)}), Q.y, Q.z - (${CZ.toFixed(1)})));   // Q: x and z as in the world, y from the Moon's middle
  if (dm.y > uHole) discard;                                                                             // (the ground that was always there lies here)
  vec3 n = normalize(vN);                                    // (always outward: on the night side a normal turned over would catch the sun)
  float d = length(vRel), glow = 0.0, day = smoothstep(-0.03, 0.05, dot(dm, uSun));   // (1 everywhere the old ground could be seen from)
  float wy = smoothstep(0.56, 0.66, abs(dm.y)), sx = smoothstep(-0.08, 0.08, abs(dm.x) - abs(dm.z));
  vec3 wf = vec3(wy, (1.0 - wy) * sx, (1.0 - wy) * (1.0 - sx));
  vec3 col = vec3(0.0); float wsum = 0.0;
  for (int f = 0; f < uNF; f++){
    float w = f == 0 ? wf.x : f == 1 ? wf.y : wf.z; if (w < 0.002) continue;
    vec2 loc = f == 0 ? vL.xz : f == 1 ? vL.yz : vL.xy, xzT = f == 0 ? Q.xz : f == 1 ? Q.yz : Q.xy;
    vec3 T1 = f == 1 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), T2 = f == 2 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
    vec2 mid = f == 0 ? vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)}) : vec2(0.0);
    vec2 a = uOrgA[f] + loc - mid; a -= ${TILE.toFixed(1)} * floor(a / ${TILE.toFixed(1)} + 0.5);   // in its tile, from the tile's middle
    vec2 bl = smoothstep(${(TILE / 2 - BAND).toFixed(1)}, ${(TILE / 2).toFixed(1)}, abs(a));       // toward the tile's edge: over to the second laying
    vec2 b2 = a - sign(a) * ${(TILE / 2).toFixed(1)} + ${(TILE / 4).toFixed(1)};
    for (int k = 0; k < uNW; k++){
      float wk = w * ((k == 1 || k == 3) ? bl.x : 1.0 - bl.x) * (k >= 2 ? bl.y : 1.0 - bl.y); if (wk < 0.002) continue;
      vec2 xz = mid + vec2((k == 1 || k == 3) ? b2.x : a.x, k >= 2 ? b2.y : a.y);
      col += wk * regolith(xz, xzT, n, T1, T2, d, day); wsum += wk;
    }
  }
  col /= max(wsum, 1e-3);
  ` + src.slice(it, ie) + '}';
    const vert = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vW; varying vec3 vN; varying vec4 vR; varying vec3 vRel; varying vec3 vL;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vRel = (vec4(mv.xyz, 0.0) * viewMatrix).xyz;   // from the eye to the point, in the world's axes (exact: no great numbers taken from each other)
  vL = position; vN = normal; vW = vRel + cameraPosition; vR = vec4(0.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
    const u = {}; for (const k in m0.uniforms) u[k] = m0.uniforms[k];
    u.uOrgQ = { value: new V3() }; u.uOrgA = { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] }; u.uHole = { value: 2 }; u.uNF = { value: 3 }; u.uNW = { value: 4 };
    return new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, defines: Object.assign({}, m0.defines), side: THREE.DoubleSide });
  }
  let mat = null;
  try { if (!/[?&]planetplain(&|=|$)/.test(location.search)) mat = chunkMaterial(ctx.mat); } catch (e) { mat = null; }
  const PLAIN = !mat;   // the material as it is: the pieces are then made in the world's own numbers
  if (PLAIN) { console.warn('moonplanet: the far ground wears the plain regolith'); mat = ctx.mat; }
  const U = PLAIN ? null : mat.uniforms;
  // (so that its shader is built with all the others, behind the loading screen: one triangle of no size, always in the scene)
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; (ctx.parent || ctx.scene).add(m); }

  /* ---------------- the pieces ---------------- */
  const NV = N + 1, NE = N + 3;                 // points along a side; and with one more ring round it, for the slopes at the edge
  const index = (() => {
    const I = [], sk = NV * NV;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * NV + i; I.push(a, a + NV, a + 1, a + 1, a + NV, a + NV + 1); }
    // skirts: each edge's points again, lower, joined to the edge
    const edge = (k, at) => { for (let i = 0; i < N; i++) { const a = at(i), b = at(i + 1), c = sk + k * NV + i, d = c + 1; I.push(a, c, b, b, c, d); } };
    edge(0, (i) => i); edge(1, (i) => N * NV + i); edge(2, (i) => i * NV); edge(3, (i) => i * NV + N);
    return new THREE.BufferAttribute(new Uint16Array(I), 1);
  })();
  const E = new Float64Array(NE * NE * 3);
  const nodes = new Map(); let built = 0, frameNo = 0;
  const split = ctx.low ? SPLIT * 0.8 : SPLIT;   // (a computer known to be slow: coarser a little sooner)
  function node(f, l, i, j) {
    const key = ((f * 16 + l) * 8192 + i) * 8192 + j; let n = nodes.get(key); if (n) return n;
    const size = 2 / (1 << l), u0 = -1 + i * size, v0 = -1 + j * size, cd = faceDir(f, u0 + size / 2, v0 + size / 2, [0, 0, 0]);
    let ang = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { faceDir(f, u0 + a * size, v0 + b * size, _d); ang = Math.max(ang, Math.acos(clamp(_d[0] * cd[0] + _d[1] * cd[1] + _d[2] * cd[2], -1, 1))); }
    n = { f, l, i, j, u0, v0, size, cd, ang, top: Math.acos(clamp(cd[1], -1, 1)), wide: ang * 1.42 * RS, mesh: null, kids: null, seen: 0, shown: false, w: false, cut: false };
    nodes.set(key, n); return n;
  }
  function build(n) {
    const { f, u0, v0, size, cd } = n, st = size / N;
    const ox = PLAIN ? 0 : CX + cd[0] * RS, oy = PLAIN ? 0 : CY + cd[1] * RS, oz = PLAIN ? 0 : CZ + cd[2] * RS;   // the piece's own middle; its points are kept from there
    for (let j = 0; j < NE; j++) for (let i = 0; i < NE; i++) {
      faceDir(f, u0 + (i - 1) * st, v0 + (j - 1) * st, _d);
      const r = RS + relief(_d[0], _d[1], _d[2]), o = (j * NE + i) * 3;
      E[o] = CX + _d[0] * r - ox; E[o + 1] = CY + _d[1] * r - oy; E[o + 2] = CZ + _d[2] * r - oz;
    }
    const nv = NV * NV + 4 * NV, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    let rad = 0;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const e = ((j + 1) * NE + i + 1) * 3, o = (j * NV + i) * 3;
      pos[o] = E[e]; pos[o + 1] = E[e + 1]; pos[o + 2] = E[e + 2];
      const ax = E[e + 3] - E[e - 3], ay = E[e + 4] - E[e - 2], az = E[e + 5] - E[e - 1], b = e + NE * 3, c = e - NE * 3, bx = E[b] - E[c], by = E[b + 1] - E[c + 1], bz = E[b + 2] - E[c + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const up = (E[e] + ox - CX) * nx + (E[e + 1] + oy - CY) * ny + (E[e + 2] + oz - CZ) * nz, q = (up < 0 ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nor[o] = nx * q; nor[o + 1] = ny * q; nor[o + 2] = nz * q;
      if (!PLAIN) rad = Math.max(rad, E[e] * E[e] + E[e + 1] * E[e + 1] + E[e + 2] * E[e + 2]);
    }
    // the skirts hang down toward the Moon's middle, deep enough to close any crack against a coarser neighbour
    const sk = Math.max(30, n.wide * 0.03) + (relief(cd[0], cd[1], cd[2]) !== 0 || n.top + n.ang > 0.28 ? Math.min(600, n.wide * 0.05) : 0);
    const skirt = (k, at) => { for (let i = 0; i < NV; i++) { const a = at(i) * 3, o = (NV * NV + k * NV + i) * 3;
      const gx = pos[a] + ox - CX, gy = pos[a + 1] + oy - CY, gz = pos[a + 2] + oz - CZ, q = sk / Math.sqrt(gx * gx + gy * gy + gz * gz);
      pos[o] = pos[a] - gx * q; pos[o + 1] = pos[a + 1] - gy * q; pos[o + 2] = pos[a + 2] - gz * q; nor[o] = nor[a]; nor[o + 1] = nor[a + 1]; nor[o + 2] = nor[a + 2]; } };
    skirt(0, (i) => i); skirt(1, (i) => N * NV + i); skirt(2, (i) => i * NV); skirt(3, (i) => i * NV + N);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index);
    if (PLAIN) g.computeBoundingSphere(); else g.boundingSphere = new THREE.Sphere(new V3(0, 0, 0), Math.sqrt(rad) + sk + 1);
    const m = new THREE.Mesh(g, mat); m.position.set(ox, oy, oz); m.matrixAutoUpdate = false; m.updateMatrix(); m.visible = false;
    if (!PLAIN) {
      // where the piece's middle is, for the shader: as it is (coarse), and within its tile for each of the three flat pairs (worked out here, exactly)
      const wrap = (v, mid) => v - TILE * Math.floor((v - mid) / TILE + 0.5), qy = oy - CY;
      const org = new V3(ox, qy, oz), A = [new THREE.Vector2(wrap(ox, CX), wrap(oz, CZ)), new THREE.Vector2(wrap(qy, 0), wrap(oz, 0)), new THREE.Vector2(wrap(ox, 0), wrap(qy, 0))];
      m.onBeforeRender = () => { U.uOrgQ.value = org; U.uOrgA.value = A; mat.uniformsNeedUpdate = true; };
    }
    group.add(m); n.mesh = m; built++;
  }
  function drop(n) { if (n.mesh) { group.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh = null; built--; } n.shown = false; }

  /* ---------------- which pieces, this frame ---------------- */
  const eye = [0, 0, 0], want = []; let eyeD = 1, horizon = 0, hole = 0, shown = [], shownNow = [];
  function hidden(n) {
    if (n.top + n.ang < hole) return true;                                                       // all of it under the ground that was already there
    const c = n.cd, a = Math.acos(clamp((eye[0] * c[0] + eye[1] * c[1] + eye[2] * c[2]) / eyeD, -1, 1));
    return a - n.ang > horizon;                                                                  // all of it round the Moon's curve
  }
  function near(n) { const c = n.cd, x = eye[0] - c[0] * RS, y = eye[1] - c[1] * RS, z = eye[2] - c[2] * RS; return Math.max(0, Math.sqrt(x * x + y * y + z * z) - n.ang * RS); }
  function show(n) { if (!n.mesh) return; n.seen = frameNo; if (!n.shown) { n.shown = true; n.mesh.visible = true; } shownNow.push(n); }
  // first, which pieces are wanted at all (so that nothing is built for a view that needs none: near the station that is every view)
  function wanted(n) {
    n.seen = frameNo;
    if (hidden(n)) return (n.w = false);
    n.cut = n.l < MAXL && near(n) < split * n.wide;
    if (!n.cut) return (n.w = true);
    if (!n.kids) n.kids = [node(n.f, n.l + 1, n.i * 2, n.j * 2), node(n.f, n.l + 1, n.i * 2 + 1, n.j * 2), node(n.f, n.l + 1, n.i * 2, n.j * 2 + 1), node(n.f, n.l + 1, n.i * 2 + 1, n.j * 2 + 1)];
    let any = false; for (const k of n.kids) if (wanted(k)) any = true;
    return (n.w = any);
  }
  // then: a piece is shown in its four finer parts once all of those that are wanted are made; until then, as it is
  function visit(n) {
    if (!n.w) return;
    if (n.cut) {
      let ready = true; for (const k of n.kids) if (k.w && !k.mesh) { ready = false; want.push(k); }
      if (ready) { for (const k of n.kids) visit(k); return; }
    }
    if (!n.mesh) { if (n.l === 0) build(n); else { want.push(n); return; } }
    show(n);
  }
  const roots = [0, 1, 2, 3, 4, 5].map((f) => node(f, 0, 0, 0));
  function update() {
    frameNo++;
    eye[0] = camera.position.x - CX; eye[1] = camera.position.y - CY; eye[2] = camera.position.z - CZ; eyeD = Math.hypot(eye[0], eye[1], eye[2]) || 1;
    const low = RS - DEEP;
    horizon = Math.acos(Math.min(1, low / eyeD)) + Math.acos(low / (RS + HIGH)) + 0.002;
    want.length = 0; shownNow = [];
    for (const r of roots) { r.w = wanted(r); visit(r); }
    for (const n of shown) if (n.seen !== frameNo || shownNow.indexOf(n) < 0) { n.shown = false; if (n.mesh) n.mesh.visible = false; }
    shown = shownNow;
    // build what is wanted: the coarse before the fine, a few milliseconds' worth a frame (one at least)
    if (want.length) {
      want.sort((a, b) => a.l - b.l || near(a) - near(b));
      const t0 = performance.now(); let k = 0;
      do { if (!want[k].mesh) build(want[k]); k++; } while (k < want.length && performance.now() - t0 < 5 && k < 24);
    }
    // and let go of what has not been looked at for a while
    if (built > 420 && frameNo % 30 === 0) for (const n of nodes.values()) if (n.mesh && n.l > 0 && frameNo - n.seen > 240) drop(n);
  }

  /* ---------------- every frame ---------------- */
  // active: the pod is being flown. Otherwise (on foot, in the tug) nothing of this is on, and nothing was changed.
  const FAR0 = camera.far;
  function setFar(on) {
    if (P.far === on) return; P.far = on;
    for (const c of caps) c.visible = !on;
    camera.far = on ? 1.3e7 : FAR0; camera.updateProjectionMatrix();
  }
  P.frame = function (active) {
    if (!active) { if (P.on) { P.on = false; group.visible = false; setFar(false); } return; }
    P.on = true;
    const dx = camera.position.x - CX, dy = camera.position.y - OUT.y, dz = camera.position.z - CZ, ds = Math.hypot(dx, dy, dz);
    if (!P.far && ds > FAR_ON) setFar(true); else if (P.far && ds < FAR_OFF) setFar(false);
    // under the ground that was there: the cap while it is shown (a hair's overlap, so no gap can open), else only the grid's circle
    hole = P.far ? CAP_IN - 0.00002 : CAP_OUT - 0.0003;
    if (U) U.uHole.value = Math.cos(hole);
    update();
    group.visible = shown.length > 0;
  };

  /* ---------------- being solid ---------------- */
  // Is the old ground (the grid, and the pod's own code for it) the one to ask here?
  const overGrid = (p) => p.y > CY && Math.abs(p.x - CX) < L && Math.abs(p.z - CZ) < L;
  // how high p is over the ground, along the Moon's own "up" there (anywhere but over the old grid)
  P.alt = function (p) { const x = p.x - CX, y = p.y - CY, z = p.z - CZ, r = Math.hypot(x, y, z) || 1; return r - RS - relief(x / r, y / r, z / r); };
  P.up = function (p, out) { return (out || new V3()).set(p.x - CX, p.y - CY, p.z - CZ).normalize(); };
  // The pod against the ground: -1 over the old grid (the pod's own code does it, as it always has); otherwise the pod is kept `clear`
  // over the ground, its speed into the ground turned back (three tenths of it) and its sliding slowed, and the speed it struck at comes back (0: no knock).
  P.hit = function (pos, vel, clear) {
    if (overGrid(pos)) return -1;
    const x = pos.x - CX, y = pos.y - CY, z = pos.z - CZ, r = Math.hypot(x, y, z) || 1, ux = x / r, uy = y / r, uz = z / r, R = RS + relief(ux, uy, uz) + clear;
    if (r >= R) return 0;
    pos.set(CX + ux * R, CY + uy * R, CZ + uz * R);
    const vn = vel.x * ux + vel.y * uy + vel.z * uz; if (vn >= 0) return 0;
    const tx = vel.x - ux * vn, ty = vel.y - uy * vn, tz = vel.z - uz * vn;
    vel.set(tx * 0.85 - ux * vn * 0.3, ty * 0.85 - uy * vn * 0.3, tz * 0.85 - uz * vn * 0.3);
    return -vn;
  };
  // the same for a point that only has to stay out of the ground (the view from behind the pod): true if it was seen to here
  P.lift = function (pos, clear) {
    if (overGrid(pos)) return false;
    const x = pos.x - CX, y = pos.y - CY, z = pos.z - CZ, r = Math.hypot(x, y, z) || 1, R = RS + relief(x / r, y / r, z / r) + clear;
    if (r < R) pos.set(CX + x / r * R, CY + y / r * R, CZ + z / r * R);
    return true;
  };
  // The autopilot's way: from pos straight toward `to`, unless the Moon is in the way; then round the Moon on that side, level with the
  // ground below (never down toward it, however fast the pod goes), climbing first if it starts too low. dir (a unit vector, the
  // straight way) is changed in place.
  const KEEP = 9000;
  P.around = function (pos, to, dir) {
    const px = pos.x - CX, py = pos.y - CY, pz = pos.z - CZ, L2 = Math.hypot(to.x - pos.x, to.y - pos.y, to.z - pos.z);
    const t = -(px * dir.x + py * dir.y + pz * dir.z); if (t <= 0 || t >= L2) return dir;          // nearest the Moon's middle at one of the ends
    if (Math.hypot(px + dir.x * t, py + dir.y * t, pz + dir.z * t) >= RS + HIGH + KEEP) return dir;
    const pr = Math.hypot(px, py, pz) || 1, ux = px / pr, uy = py / pr, uz = pz / pr, d = dir.x * ux + dir.y * uy + dir.z * uz;
    let wx = dir.x - ux * d, wy = dir.y - uy * d, wz = dir.z - uz * d, w = Math.hypot(wx, wy, wz);
    if (w < 1e-4) { wx = Math.abs(ux) < 0.6 ? 1 : 0; wy = 1 - wx; wz = 0; const e = wx * ux + wy * uy + wz * uz; wx -= ux * e; wy -= uy * e; wz -= uz * e; w = Math.hypot(wx, wy, wz) || 1; }   // (dead through the middle: any side will do)
    const k = Math.min(0.7, Math.max(0, (RS + HIGH + KEEP * 2 - pr) / KEEP));
    return dir.set(wx / w + ux * k, wy / w + uy * k, wz / w + uz * k).normalize();
  };

  /* ---------------- for the console and for tests ---------------- */
  // a place by its angle from the station's "up" (0: the settlement, 180: the far side), its bearing, and its height over the sphere
  P.at = function (deg, bearing = 0, alt = 0, out) { const a = deg * Math.PI / 180, b = bearing * Math.PI / 180, r = RS + alt; return (out || new V3()).set(CX + Math.sin(a) * Math.cos(b) * r, CY + Math.cos(a) * r, CZ + Math.sin(a) * Math.sin(b) * r); };
  P.stats = () => ({ far: P.far, plain: PLAIN, nodes: nodes.size, built, shown: shown.length, levels: shown.reduce((m, n) => Math.max(m, n.l), 0), tris: shown.length * index.count / 3 });
  P.relief = relief; P.RS = RS; P.centre = new V3(CX, CY, CZ);
  return P;
}
