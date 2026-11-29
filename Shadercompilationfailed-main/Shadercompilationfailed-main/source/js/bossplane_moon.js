// 血色位面 · 月球空间站 (the Blood Plane: the Moon Station, burning). One of the planes the final boss drags you into in its second phase.
// It is the Moon Station's hall (js/moonstation.js), the same 12 km of polished wet floor, the same leaning frames and the same cliff, but
// something has happened to it: the Earth below is on fire, blood-red, its seas dark, fire fronts running across it, smoke over everything;
// the roof (the frames leaning in over your head, 6 km up) has been torn open in great ragged holes with glowing edges, and through them
// you see satellites, broken and burning, hanging in the dark, while pieces of them fall to the Earth in long burning streaks. Torn-off
// plates of the roof hang in the air of the hall, turning slowly, as if time had stopped while they fell. Embers come down all the time.
//
// It is not a page but a module, for the boss page to build into its own scene (the contract agreed with the final-boss thread):
//   import { buildPlane } from './bossplane_moon.js';
//   const plane = buildPlane({ THREE, scene, camera, renderer, time: () => seconds }, { mirror: true });
//   scene.add(plane.root); plane.enter();  ...each frame: plane.tick(dt, t) BEFORE rendering...  plane.exit(); scene.remove(plane.root); plane.dispose();
// It returns { root, floorY: 0, radius, canStand(x, z), spawn: { x, z, yaw }, background, fog: null, tick, enter, exit, dispose }.
// The arena (a flat disc of `radius` round the origin, at y = 0) is a spot in the middle of the hall; everything else is the real size,
// kilometres off, so enter() raises camera.far (and exit() puts it back). All animation runs on dt (dt = 0 stops it: the time-stop).
// Everything is lit by its own shaders; the lights in root are only for the boss page's own (standard-material) things.
// Three r160, through the page's importmap. No assets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildPlane(T, opts = {}) {
const root = new THREE.Group(); root.name = 'bossplane_moon';
const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const MIRROR = opts.mirror !== false;
const BDEF = '\n#ifndef BLOOD\n#define BLOOD 1\n#endif\n';

/* ---------------- measures (metres), as in the Moon Station ---------------- */
const XL = -4300, XR = 4800, ZB = 3000, ZE = -9000, TOPY = 11800;   // cliff side, frame side (at the floor), back wall, the open end, where frames meet the cliff
const PAR_H = 150, PAR_D = 120, STRIP_Y = 70;                        // the low wall at the open end, and its line of light
const PZ1 = ZE - 600, XLP = XL - 5200;                                 // the white platform beyond the end of the hall: its outer edge, and its far (left) end
const DOOR = { x: 600, w: 1.1, h: 2.25 };                             // the door you came in by, in the back wall
const SL = Math.hypot(XR - XL, TOPY), SD = [(XL - XR) / SL, TOPY / SL], SN = [-SD[1], SD[0]];   // the frames' line: along it (up to the cliff), and across it into the hall
// (SN points down and left, into the hall)
const WALL_H = SD[1] * 900 + SN[1] * 290;   // the back wall stops here, level with the lowest row of red lamps on the frames (about 536 m); above it, open space
// where in the hall the arena is: the boss page's origin sits here (mid-hall, the open end and the burning Earth 9 km ahead)
const H0 = new V3(400, 0, -800);
root.position.set(-H0.x, -H0.y, -H0.z);   // so that this spot of the hall is the boss page's origin
const RADIUS = 22;

/* ---------------- the holes in the roof ---------------- */
// in the roof's own measures: a (along the frames, up toward the cliff top, 0 at the middle of the hall) and z; ra, rz how big
const _M = [(XR + XL) / 2, TOPY / 2];
const roofPt = (a, b = -150) => new V3(_M[0] + SD[0] * a + SN[0] * b, _M[1] + SD[1] * a + SN[1] * b, 0);
// the point of the roof straight over the arena: there must be a hole there
const aOver = (() => { let best = 0, bd = 1e9; for (let a = -8000; a < 8000; a += 10) { const d = Math.abs(roofPt(a).x - H0.x); if (d < bd) { bd = d; best = a; } } return best; })();
const HOLES = [
  { a: aOver - 200, z: H0.z + 300, ra: 3900, rz: 3300 },     // over the arena: most of the roof above you is gone
  { a: aOver - 3600, z: H0.z + 4200, ra: 2400, rz: 2200 },   // to the right and behind
  { a: aOver + 3400, z: H0.z - 3600, ra: 3200, rz: 2800 },   // up and ahead, toward the cliff top
  { a: aOver - 3300, z: H0.z - 5200, ra: 2000, rz: 3000 },   // low on the right, ahead
  { a: aOver + 600, z: H0.z - 8400, ra: 3400, rz: 2400 },    // far ahead, over the open end
  { a: aOver + 4600, z: H0.z + 4600, ra: 2000, rz: 1900 },   // high, behind
];
const HOLES_GLSL = HOLES.map((h) => `{ vec2 d = (vec2(a, z) - vec2(${h.a.toFixed(1)}, ${h.z.toFixed(1)})) / vec2(${h.ra.toFixed(1)}, ${h.rz.toFixed(1)}); m = max(m, 1.28 - length(d) + (n - 0.55) * 1.1); }`).join('\n  ');
const holeJS = (a, z) => { let m = -1; for (const h of HOLES) m = Math.max(m, 1.05 - Math.hypot((a - h.a) / h.ra, (z - h.z) / h.rz)); return m - 0.5 + 0.22; };   // > 0: (perhaps) in a hole

/* ---------------- shaders (the Moon Station's, gone red) ---------------- */
const uToHall = { value: new THREE.Matrix4() };
/* ---------------- shared shader pieces ---------------- */
const uTime = { value: 0 }, uCam = { value: new V3() };
const NOISE = BDEF + `
float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++){ s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float fbm8(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 8; i++){ s += a * noise3(p); p = p * 2.02 + vec3(5.3, 2.9, 8.1); a *= 0.5; } return s; }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a * noise3(p); p = p * 2.07 + vec3(4.1, 1.3, 7.7); a *= 0.5; } return s; }
`;
// light in the hall: what comes in from the open end (the Earth below it, bright and cold), the orange ring high up, the strip of white light
// along the low wall, the lamp over the door; and the haze it all hangs in, thick low down and brightest looking out
const LIGHT = BDEF + `
uniform vec3 uCam; uniform float uTime;
// the blood plane: the light from the Earth is the red of a world on fire, and it flickers; through the holes in the roof comes the
// orange of the burning satellites; the haze is smoke, dark red, brightest looking out toward the fire
#define BL_FL (0.86 + 0.14 * sin(uTime * 1.7) * sin(uTime * 0.63 + 1.0))
const vec3 BL_EC = vec3(1.00, 0.17, 0.07), BL_SP = vec3(0.95, 0.20, 0.09);
const vec3 DIR_R = vec3(${(-SN[0]).toFixed(4)}, ${(-SN[1]).toFixed(4)}, 0.0);
const vec3 DIR_E = vec3(0.0790, -0.1186, -0.9898);
const vec3 DIR_O = vec3(0.4446, 0.8398, -0.3113);
vec3 shade(vec3 p, vec3 n, vec3 alb, float rough, float spk){
  float op = 0.08 + 0.92 * exp(-max(0.0, p.z + 9000.0) / 6500.0);
  float e = dot(n, DIR_E);
  vec3 c = vec3(0.010, 0.013, 0.018);
  c += BL_EC * 2.0 * BL_FL * (max(e, 0.0) * 0.82 + 0.18 * (e * 0.5 + 0.5)) * op;
  c += vec3(0.14, 0.021, 0.013) * BL_FL;   // the red glow that fills the whole hall now
  c += vec3(1.0, 0.40, 0.12) * 0.22 * BL_FL * max(dot(n, DIR_R), 0.0);   // through the broken roof
  c += vec3(1.0, 0.10, 0.05) * 0.20 * max(dot(n, DIR_O), 0.0) * (0.3 + 0.7 * smoothstep(3000.0, 11000.0, p.y));
  vec3 sp = vec3(clamp(p.x, -4300.0, 4800.0), ${STRIP_Y.toFixed(1)}, ${PZ1.toFixed(1)}); vec3 sd = sp - p; float dd = length(sd) + 1.0;
  c += vec3(1.0, 0.55, 0.45) * 0.55 * max(dot(n, sd / dd), 0.0) / (1.0 + dd * dd / (1000.0 * 1000.0));
  vec3 dl = vec3(${DOOR.x.toFixed(1)}, 2.75, 2999.6) - p; float dld = length(dl) + 0.01;
  c += vec3(1.0, 0.72, 0.42) * 1.6 * max(dot(n, dl / dld), 0.0) / (1.0 + dld * dld / 9.0);
  vec3 v = normalize(uCam - p), h = normalize(DIR_E + v);
  float pw = 2.0 / max(rough * rough * rough * rough, 0.0004);
  // and the open end seen in it: glossy faces turned to catch it shine blue
  vec3 r = reflect(-v, n), to = normalize(vec3(clamp(p.x, -3000.0, 3000.0), 1800.0, -9300.0) - p);
  float sh = pow(max(dot(r, to), 0.0), mix(400.0, 6.0, rough));
  return alb * c + BL_EC * op * pow(max(dot(n, h), 0.0), pw) * spk + BL_SP * sh * spk * 0.9 * (0.4 + 0.6 * op);
}
vec3 haze(vec3 col, vec3 p){
  vec3 d = p - uCam; float L = length(d); vec3 rd = d / max(L, 1e-3);
  float yy = max(min(p.y, uCam.y), 0.0);
  float f = 1.0 - exp(-L / 25000.0 * (0.45 + 0.9 * exp(-yy / 2600.0)));
  float fw = pow(max(dot(rd, vec3(0.0, -0.05, -0.9987)), 0.0), 6.0);
  vec3 fc = mix(vec3(0.016, 0.005, 0.004), vec3(0.42, 0.07, 0.035), fw * 0.85);
  return mix(col, fc, f);
}
`;
const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vW; varying vec3 vN; varying vec4 vR; varying vec2 vUv2;
uniform mat4 uMirrorVP; uniform mat4 uToHall;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = (uToHall * w).xyz; vN = normalize(mat3(uToHall) * mat3(modelMatrix) * normal); vR = uMirrorVP * w; vUv2 = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
const FRAG = `#include <logdepthbuf_pars_fragment>
${NOISE}${LIGHT}
uniform vec3 uBase;
varying vec3 vW; varying vec3 vN; varying vec4 vR; varying vec2 vUv2;
float lines(float v, float period, float w){ float f = abs(fract(v / period + 0.5) - 0.5) * period; float aa = fwidth(v) * 1.2; return 1.0 - smoothstep(w - aa, w + aa, f); }
#if KIND == 2
// the rock: numbers for it that stay good however far along the cliff you are, noise that knows its own slope, and blocks with cracks between
varying float vAO;
vec2 rh2(vec2 p){ p = mod(p, 2048.0); vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float rh1(vec2 p){ p = mod(p, 2048.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 gnoise(vec2 p){   // x: the value (about -0.7 .. 0.7); yz: which way it rises
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = rh2(i) * 2.0 - 1.0, gb = rh2(i + vec2(1.0, 0.0)) * 2.0 - 1.0, gc = rh2(i + vec2(0.0, 1.0)) * 2.0 - 1.0, gd = rh2(i + vec2(1.0, 1.0)) * 2.0 - 1.0;
  float va = dot(ga, f), vb = dot(gb, f - vec2(1.0, 0.0)), vc = dot(gc, f - vec2(0.0, 1.0)), vd = dot(gd, f - vec2(1.0, 1.0));
  return vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * (va - vb - vc + vd),
              ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * (va - vb - vc + vd) + vec2(vb, vc) - va));
}
vec2 rG; float rTone, rDark, rShd;   // what the rock's layers add up: its lean (along the cliff, and up), its shade, the black of its cracks, shadow
// one thickness of beds, each bed broken into blocks by joints. Every block stands out of the face or back in it by its own amount, leans its own
// way, and has its own shade; where one stands out past the next its edge catches the light from the open end, and the other side lies in its shadow
void beds(vec2 u, float T, float sd, float px){
  float kk = 1.0 - smoothstep(0.14, 0.42, px / T); if (kk <= 0.0) return;
  vec3 wv = gnoise(u / (T * 3.3) + sd * 1.7), wu = gnoise(u / (T * 0.83) + sd * 4.3);   // nothing in it is straight
  float s = (u.y + 0.05 * u.x + wv.x * T * 0.6 + wu.x * T * 0.16) / T + sd * 3.71, zz = (u.x + wv.y * T * 0.45 + wu.y * T * 0.10) / T;
  float i = floor(s), f = s - i, b = 0.5 + 0.64 * (rh1(vec2(i, sd)) - 0.5), bed = i + step(b, f);
  float lo = bed - 0.5 + 0.64 * (rh1(vec2(bed - 1.0, sd)) - 0.5), hi = bed + 0.5 + 0.64 * (rh1(vec2(bed, sd)) - 0.5);
  float dLo = (s - lo) * T, dHi = (hi - s) * T;                               // metres to the bedding planes under it and over it
  vec2 hb = rh2(vec2(bed, sd + 5.0)), hb2 = rh2(vec2(bed, sd + 11.0));
  float asp = 0.8 + 3.4 * hb.x * hb.x;                                        // long blocks in this bed, or short ones
  float x = (zz + (s - bed) * (hb.y - 0.5) * 0.5) / asp + hb2.x * 7.0, sj = bed * 0.37 + sd * 13.0;   // the joints lean, each bed's its own way
  float j = floor(x), fx = x - j, c = 0.5 + 0.64 * (rh1(vec2(j, sj)) - 0.5), blk = j + step(c, fx);
  float l = blk - 0.5 + 0.64 * (rh1(vec2(blk - 1.0, sj)) - 0.5), r = blk + 0.5 + 0.64 * (rh1(vec2(blk, sj)) - 0.5);
  float dL = (x - l) * asp * T, dR = (r - x) * asp * T;                       // metres to the joints either side; L is the side the light comes from
  vec2 id = vec2(blk, sj + 3.3); vec2 h0 = rh2(id), h1 = rh2(id + 31.7);
  float oL = rh2(id - vec2(1.0, 0.0)).x, oR = rh2(id + vec2(1.0, 0.0)).x, out0 = h0.x + hb2.y;   // how far out: the block's own, and its bed's
  float oUp = rh2(vec2(bed + 1.0, sd + 11.0)).y, oDn = rh2(vec2(bed - 1.0, sd + 11.0)).y;
  float stL = h0.x - oL, stR = h0.x - oR, stU = hb2.y - oUp, stD = hb2.y - oDn;
  float e = px * 0.8, em = mix(1.0, 0.35, smoothstep(12.0, 200.0, T / px));   // the big ones go quiet as you come close, and leave the small ones to speak
  // cracks: the joints, and the bedding planes (never thinner than a pixel; fainter instead)
  float cw = T * 0.014, cx = max(cw, e), jl = 0.35 + 0.65 * h1.y;
  rDark += kk * em * min(1.0, cw / cx) * max((1.0 - smoothstep(cx * 0.4, cx, min(dL, dR))) * jl, (1.0 - smoothstep(cx * 0.4, cx, min(dLo, dHi))) * (0.4 + 0.6 * hb.y));
  // shadow: from the block next to it on the light's side, if that one stands further out; and under a bed that overhangs this one
  float sw = max(-stL, 0.0) * T * 1.3, su = max(-stU, 0.0) * T * 0.7;
  rShd += kk * em * max((1.0 - smoothstep(sw * 0.5, sw + e, dL)) * step(0.02, -stL), (1.0 - smoothstep(su * 0.3, su + e, dHi)) * step(0.02, -stU) * 0.8);
  // its edges, broken back: the one toward the light shines, the far one is dark; more so the further it stands out past its neighbour
  float bw = T * 0.09, fb = kk * (1.0 - smoothstep(0.3, 0.9, px / bw));
  float bL = 1.0 - smoothstep(0.0, bw * (0.5 + 2.0 * max(stL, 0.0)), dL), bR = 1.0 - smoothstep(0.0, bw * (0.5 + 2.0 * max(stR, 0.0)), dR);
  float bU = 1.0 - smoothstep(0.0, bw, dHi), bD = 1.0 - smoothstep(0.0, bw * (0.5 + 2.0 * max(stD, 0.0)), dLo);
  rG += vec2(-bL * bL * (0.5 + 2.2 * max(stL, 0.0)) + bR * bR * (0.5 + 2.2 * max(stR, 0.0)), bU * bU * 0.8 - bD * bD * (0.4 + 1.2 * max(stD, 0.0))) * fb;
  // a thin pale line where an edge stands clear (chipped, and the dust on it), for when the edge itself is too small to see
  float rw = max(T * 0.02, e), rl = min(1.0, T * 0.02 / rw);
  rTone += kk * rl * 0.5 * max((1.0 - smoothstep(rw * 0.5, rw, dL)) * smoothstep(0.05, 0.4, stL), (1.0 - smoothstep(rw * 0.5, rw, dLo)) * smoothstep(0.05, 0.4, stD) * 0.7);
  // the block's own lean and shade, and its bed's
  rG += (h1 - 0.5) * 0.52 * kk * mix(1.0, 0.6, smoothstep(12.0, 200.0, T / px));
  rTone += ((h0.y - 0.5) * 0.20 + (out0 - 1.0) * 0.12 + (hb.y - 0.5) * 0.24) * kk;
}
#endif
#if KIND == 0 || KIND == 1
// the station's side: steel plate on every scale. Each size of plate is cut into smaller ones, and those again; every plate has its seam,
// its edges rolled down to it (lit on the side toward the open end), its own tilt, shade and polish; some carry a grille of louvres or a
// recessed hatch, rows of bolts run along the edges, grime lies along their lower edges and has run down from the seams, and here and there
// a tiny lamp. As with the rock, whatever is too small for a pixel from where you stand is left out, so it stays sharp at any distance.
vec2 hh2(vec2 p){ p = mod(p, 2048.0); vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hh1(vec2 p){ p = mod(p, 2048.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hG; float hTone, hDark, hRough; vec3 hLit;
void plates(vec2 u, float T, float sd, float px){
  float kk = 1.0 - smoothstep(0.10, 0.35, px / T); if (kk <= 0.0) return;
  float em = mix(1.0, 0.45, smoothstep(15.0, 250.0, T / px));        // the big ones go quiet as you come close
  vec2 cs = vec2(T * 1.7, T);                                         // plates run long, along the frames
  vec2 q = u / cs + sd * 7.31, ci = floor(q), f = q - ci;
  vec2 h = hh2(ci + sd * 17.0);
  float nx = h.x < 0.45 ? 1.0 : (h.x < 0.8 ? 2.0 : 3.0), ny = h.y < 0.55 ? 1.0 : 2.0;
  vec2 g = f * vec2(nx, ny), gi = floor(g), gf = g - gi, ps = cs / vec2(nx, ny);
  vec2 pid = ci * 3.0 + gi + sd * 41.0;
  vec2 d0 = gf * ps, d1 = (1.0 - gf) * ps;                            // metres to the plate's edges: below / to one side, above / the other
  float dm = min(min(d0.x, d1.x), min(d0.y, d1.y));
  vec2 r = hh2(pid + 3.7), r2 = hh2(pid + 19.1);
  float e = px * 0.8;
  // the seam (never thinner than a pixel: fainter instead)
  float sw = T * 0.008, sx = max(sw, e);
  hDark += kk * min(1.0, sw / sx) * (1.0 - smoothstep(sx * 0.35, sx, dm)) * 0.85;
  // its edges rolled down to the seam, and the plate never quite flat
  float bw = T * 0.035, fb = kk * em * (1.0 - smoothstep(0.12, 0.4, px / bw));   // only once it is a few pixels wide: thinner, it would only sparkle
  vec2 b0 = 1.0 - smoothstep(0.0, bw, d0), b1 = 1.0 - smoothstep(0.0, bw, d1);
  hG += (b1 * b1 - b0 * b0) * 0.9 * fb;
  hG += (r - 0.5) * 0.07 * kk * em;
  float tk = 1.0 - smoothstep(0.04, 0.15, px / T);                   // a plate only a few pixels across keeps its own shade to itself (no mosaic)
  hTone += ((r2.x - 0.5) * 0.20 + (h.y - 0.5) * 0.06) * kk * em * tk;
  hRough += (r2.y - 0.5) * 0.30 * kk * em;
  // grime along each plate's lower edge, and streaks run down from the seam above it
  float sk = 1.0 - smoothstep(0.15, 0.5, px / (ps.y * 0.06));
  float st = noise3(vec3(d0.y / max(ps.y * 0.05, 1e-3), pid.x * 0.37, pid.y * 0.21));
  hTone -= kk * em * (0.20 * (1.0 - smoothstep(0.0, ps.x * 0.22, d0.x)) + 0.22 * sk * smoothstep(0.45, 0.85, st) * (1.0 - smoothstep(0.0, ps.x * (0.3 + 0.5 * r.y), d1.x)));
  // what some plates carry, while it can still be seen
  float ins = T * 0.10; vec2 i0 = d0 - ins, i1 = d1 - ins; float di = min(min(i0.x, i1.x), min(i0.y, i1.y));   // inside the inset: > 0
  float fk = kk * (1.0 - smoothstep(0.25, 0.7, px / (T * 0.03)));
  if (fk > 0.0){
    if (r.x < 0.11){
      // a grille: louvres across it, each one a slat leaning out, a dark slot under it
      float inn = smoothstep(0.0, e + T * 0.004, di), lp = T * 0.04, lk = 1.0 - smoothstep(0.10, 0.25, px / lp), lf = fract(d0.x / lp);
      hG.x += inn * fk * lk * (0.9 - 1.8 * smoothstep(0.0, 0.85, lf)) * 0.45;
      hDark += inn * fk * (lk * (1.0 - smoothstep(0.0, 0.3, lf)) * 0.75 + (1.0 - lk) * 0.25);
      hDark += fk * (1.0 - smoothstep(0.0, max(T * 0.004, e), abs(di))) * 0.5;
      hRough += inn * fk * 0.3;
    } else if (r.x < 0.19){
      // a hatch: the panel set back into the plate, its rim casting a line of shadow on the light's side
      float inn = smoothstep(-e, e, di), rw = max(T * 0.012, e * 0.5);
      vec2 w0 = 1.0 - smoothstep(0.0, rw * 1.5, i0), w1 = 1.0 - smoothstep(0.0, rw * 1.5, i1);
      hG += inn * fk * (w0 - w1) * 0.6 * step(0.0, di) * (1.0 - smoothstep(0.15, 0.45, px / rw));
      hDark += fk * (1.0 - smoothstep(0.0, rw, abs(di))) * 0.6;
      hTone -= inn * fk * 0.10;
    } else if (r.x < 0.24){
      // a plate left darker, rougher: worn through its paint
      hTone -= fk * 0.18; hRough += fk * 0.35;
    }
    // bolts in rows just in from the long edges, and the short ones
    float bs = T * 0.06, br = T * 0.0075, bk = fk * (1.0 - smoothstep(0.5, 1.3, px / br));
    if (bk > 0.0){
      float off = T * 0.04;
      float la = length(vec2(abs(fract(d0.x / bs) - 0.5) * bs, min(abs(d0.y - off), abs(d1.y - off))));
      float lb = length(vec2(abs(fract(d0.y / bs) - 0.5) * bs, min(abs(d0.x - off), abs(d1.x - off))));
      float bd = min(la, lb);
      hTone += bk * (1.0 - smoothstep(br * 0.5, br, bd)) * 0.30;
      hDark += bk * (smoothstep(br * 0.7, br, bd) - smoothstep(br, br * 1.5, bd)) * 0.35;
    }
  }
  // a tiny lamp, very rarely: amber or white, some of them slowly blinking
  if (T > 6.0 && r2.x > 0.988){
    vec2 lc = vec2(ps.x * (0.15 + 0.7 * r.y), ps.y * (0.3 + 0.4 * r2.y)); float ls = T * 0.010, lr = max(ls, px * 0.75);
    float on = (1.0 - smoothstep(lr * 0.55, lr, length(d0 - lc))) * (ls / lr) * (ls / lr);
    float bl = r.x > 0.6 ? 0.25 + 0.75 * step(0.55, fract(uTime * (0.15 + 0.2 * r.y) + r.x * 7.0)) : 1.0;
    hLit += mix(vec3(1.0, 0.55, 0.22), vec3(0.75, 0.85, 1.0), step(0.55, h.x)) * 3.2 * on * bl;
  }
}
#endif
#if KIND == 0 || KIND == 1
// where the roof is torn open: a few great rips placed by hand (so there is one over the arena and the wrecks are seen through them),
// and smaller ones the noise opens; their edges ragged at every size. Above 0.5 there is nothing left
float roofHole(float a, float z){
  float n = fbm3(vec3(a / 2100.0, z / 2100.0, 4.0)) * 0.85 + noise3(vec3(a / 420.0, z / 420.0, 9.0)) * 0.20 + noise3(vec3(a / 90.0, z / 90.0, 2.0)) * 0.07;
  float m = n - 0.24;
  ${HOLES_GLSL}
  return m * smoothstep(-5600.0, -4300.0, a);   // low down, near the floor, the side still holds
}
#endif
void main(){
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN); if (dot(n, uCam - vW) < 0.0) n = -n;
  vec3 col; float glow = 0.0;
#if KIND == 0 || KIND == 1
  // the frames (0) and the skin between them (1): the same plate, the frames lighter and polished, the skin darker and duller
  vec2 pl = vW.xy - vec2(${((XR + XL) / 2).toFixed(1)}, ${(TOPY / 2).toFixed(1)});
  const vec2 SDV = vec2(${SD[0].toFixed(6)}, ${SD[1].toFixed(6)}), SNV = vec2(${SN[0].toFixed(6)}, ${SN[1].toFixed(6)});
  float a = dot(pl, SDV), b = dot(pl, SNV);                          // along the frames (up toward the cliff), and out of the skin into the hall
  float hm = roofHole(a, vW.z);
#if KIND == 0
  const float hth = 0.53;   // the frames hold out a little past the skin: bent beams standing into the holes
#else
  const float hth = 0.50;
#endif
  if (hm > hth) discard;
  float ember = smoothstep(hth - 0.035, hth, hm), burnt = smoothstep(hth - 0.18, hth - 0.01, hm);
  vec3 ea = vec3(SDV, 0.0), eb; vec2 u;
  if (abs(n.z) > 0.7){ u = vec2(a, b); eb = vec3(SNV, 0.0); } else { u = vec2(a, vW.z); eb = vec3(0.0, 0.0, 1.0); }
  float px = length(fwidth(vW)) * 0.7 + 1e-4;
  hG = vec2(0.0); hTone = 0.0; hDark = 0.0; hRough = 0.0; hLit = vec3(0.0);
#if KIND == 0
  { float T = 150.0; for (int k = 0; k < 7; k++){ plates(u, T, float(k) * 2.0 + 1.0, px); T *= 0.36; } }
#else
  { float T = 260.0; for (int k = 0; k < 7; k++){ plates(u, T, float(k) * 2.0 + 21.0, px); T *= 0.36; } }
#endif
  // slow changes over the whole side, and long stains running down it
  hTone += (fbm3(vW * 0.0009) - 0.5) * 0.45
         + (noise3(vec3(u.y / 34.0, a / 1100.0, 1.0)) - 0.5) * 0.30 * (1.0 - smoothstep(0.1, 0.4, px / 34.0))
         + (noise3(vec3(u.y / 5.0, a / 160.0, 2.0)) - 0.5) * 0.18 * (1.0 - smoothstep(0.1, 0.4, px / 5.0));
  // close to, the grain of it
  { float k1 = 1.0 - smoothstep(0.12, 0.4, px / 0.25); if (k1 > 0.0) hTone += (noise3(vec3(u / 0.25, 3.0)) - 0.5) * 0.16 * k1; }
  // in the shadow of the frames: the skin close to them, and their sides close to the skin
#if KIND == 1
  float zr = mod(vW.z - ${(ZB - 120).toFixed(1)}, 520.0); zr = min(zr, 520.0 - zr);
  float occ = mix(0.40, 1.0, smoothstep(150.0, 330.0, zr));
#else
  float occ = abs(n.z) > 0.7 ? mix(0.50, 1.0, smoothstep(-150.0, 60.0, b)) : 1.0;
#endif
  vec2 g = hG / (1.0 + 0.4 * length(hG));
  vec3 ta = normalize(ea - n * dot(n, ea) + 1e-4), tb = normalize(eb - n * dot(n, eb) + 1e-4);
  vec3 nb = normalize(n + ta * g.x + tb * g.y);
  // where the bumps change faster than a pixel can show, the shine spreads and dims instead of breaking into sparks
  float nv = min(length(fwidth(nb)), 1.0), sq = 1.0 / (1.0 + nv * 8.0);
  float dk = clamp(hDark, 0.0, 1.0), tone = clamp(1.0 + hTone, 0.35, 1.8);
#if KIND == 0
  vec3 alb = vec3(0.085, 0.10, 0.12) * tone * (1.0 - 0.78 * dk) * occ;
  float rg = clamp(0.32 + hRough * 0.35, 0.16, 0.75); rg = min(sqrt(rg * rg + nv * 0.8), 0.95);   // never past 1: shade() raises to a power that turns negative there
  col = shade(vW, nb, alb, rg, 1.2 * (1.0 - 0.6 * dk) * sq);
#else
  vec3 alb = vec3(0.040, 0.046, 0.055) * tone * (1.0 - 0.75 * dk) * occ;
  float rg = clamp(0.62 + hRough * 0.30, 0.30, 0.92); rg = min(sqrt(rg * rg + nv * 0.8), 0.95);   // never past 1: shade() raises to a power that turns negative there
  col = shade(vW, nb, alb, rg, 0.30 * (1.0 - 0.6 * dk) * sq);
#endif
  col *= 1.0 - 0.85 * burnt;
  col += hLit * (1.0 - burnt);
  float fl = 0.75 + 0.25 * noise3(vec3(vW.xz / 60.0, uTime * 1.3));
  col += vec3(1.0, 0.24, 0.05) * (ember * ember * 1.25 + burnt * 0.08) * fl;   // the torn edges, still glowing
  glow = clamp(max(max(hLit.r, hLit.b) * (1.0 - burnt), ember), 0.0, 1.0);
#elif KIND == 2
  // the cliff: bare dark rock. Nothing here is soft: it is broken into blocks, the blocks into smaller blocks and those again, each one
  // tilted its own way with a crack round it; it lies in beds, some of them standing out as ledges; it is worn into flutes running down it;
  // and what is too small for a pixel from where you stand is left out, so twelve kilometres off it is still sharp, and so it is at arm's length
#ifdef CAPX
  vec2 u = vW.xy;                                                   // the rock's broken-off end faces -z: its pattern runs across x
#elif defined(CAPY)
  vec2 u = vW.zx;                                                   // the underside of the rock over the platform's way through
#else
  vec2 u = vW.zy;
#endif
  float px = length(fwidth(vW)) * 0.7 + 1e-4;                       // metres to a pixel, here
  float face = n.x > 0.0 ? 1.0 : -1.0;                              // the hall's side of it, or the outside
  rG = vec2(0.0); rTone = 0.0; rDark = 0.0; rShd = 0.0;
  // slow changes across the whole of it, and a wander to put on everything else so that nothing runs straight
  vec3 w1 = gnoise(u / 2600.0 + 3.7), w2 = gnoise(u / 640.0 + 11.3), w3 = gnoise(u / 640.0 + 41.9);
  rTone += w1.x * 0.30 + w2.x * 0.16;
  vec2 uw = u + vec2(w2.x, w3.x) * 110.0 + vec2(w1.x, -w1.x) * 260.0;
  // beds and blocks, six sizes of them: from a third of a kilometre thick down to a step
  { float T = 340.0; for (int k = 0; k < 6; k++){ beds(uw, T, 1.0 + float(k) * 2.0, px); T *= 0.3; } }
  // worn: flutes and ribs running down the face, creased, at every size; whatever is just big enough to see is what stands out most
  { mat2 R = mat2(1.0, 0.0, 0.0, 1.0); const mat2 M = mat2(0.8, 0.6, -0.6, 0.8); vec2 A = vec2(1.0, 0.40), q = uw * A / 260.0 + 5.3; float lam = 260.0, hs = 0.0, an = 0.0;
    for (int k = 0; k < 14; k++){
      float kk = 1.0 - smoothstep(0.16, 0.45, px / lam); if (kk <= 0.0) break;
      kk *= mix(1.0, 0.14, smoothstep(6.0, 80.0, lam / px));
      vec3 nn = gnoise(q); float r = 1.0 - min(abs(nn.x) * 1.7, 1.0);
      hs += (r * r - 0.3) * kk; an += kk;
      rG += (nn.yz * R) * A * (2.0 * r * 1.7 * sign(nn.x) * 0.13) * kk;
      q = M * q * 1.93; R = M * R; lam /= 1.93;
    }
    rTone += hs / max(an, 1.0) * 0.55;
  }
  vec2 g = rG; float tone = rTone, dark = rDark;
  // stains run down it
  tone += gnoise(vec2(u.x / 46.0, u.y / 1100.0) + 2.2).x * 0.22 * (1.0 - smoothstep(0.1, 0.4, px / 46.0))
        + gnoise(vec2(u.x / 9.0, u.y / 330.0) + 8.1).x * 0.14 * (1.0 - smoothstep(0.1, 0.4, px / 9.0));
  // and close to, its grain
  { float k1 = 1.0 - smoothstep(0.12, 0.4, px / 0.30), k2 = 1.0 - smoothstep(0.12, 0.4, px / 0.06);
    if (k1 > 0.0){ vec3 a = gnoise(u / 0.30 + 1.9); g += a.yz * 0.35 * k1; tone += a.x * 0.20 * k1; }
    if (k2 > 0.0){ vec3 a = gnoise(u / 0.06 + 6.4); g += a.yz * 0.25 * k2; tone += a.x * 0.16 * k2; } }
  // the hollows of the cliff's own shape sit in shade, its ridges stand a little clear
  float cv = vAO * face, occ = 1.0 - 0.50 * smoothstep(0.0, 0.9, -cv) + 0.14 * smoothstep(0.0, 0.9, cv);
  g /= 1.0 + 0.4 * length(g);
#ifdef CAPX
  vec3 ez = normalize(vec3(1.0, 0.0, 0.0) - n * n.x + 1e-4), ey = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + 1e-4);
#elif defined(CAPY)
  vec3 ez = normalize(vec3(0.0, 0.0, 1.0) - n * n.z + 1e-4), ey = normalize(vec3(1.0, 0.0, 0.0) - n * n.x + 1e-4);
#else
  vec3 ez = normalize(vec3(0.0, 0.0, 1.0) - n * n.z + 1e-4), ey = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + 1e-4);
#endif
  vec3 nb = normalize(n + ez * g.x + ey * g.y);
  vec3 alb = mix(vec3(0.022, 0.021, 0.020), vec3(0.098, 0.092, 0.083), clamp(0.52 + tone, 0.0, 1.0));
  alb = mix(alb, vec3(0.105, 0.102, 0.098), smoothstep(0.30, 0.85, nb.y) * 0.55);      // dust lying where it can
  alb *= (1.0 - 0.80 * clamp(dark, 0.0, 1.0)) * (1.0 - 0.62 * clamp(rShd, 0.0, 1.0)) * occ;
  col = shade(vW, nb, alb, 0.88, 0.05);
#elif KIND == 3
  // concrete: the back wall and the low wall at the end
  float g = max(lines(vW.x + 30.0, 60.0, 0.25), lines(vW.y, 30.0, 0.2));
  vec3 alb = vec3(0.07, 0.075, 0.08) * (0.8 + 0.4 * fbm3(vW * 0.05)) * (1.0 - 0.35 * g);
  col = shade(vW, n, alb, 0.6, 0.2);
#elif KIND == 5
  // the little door: painted steel, a frame round it
  vec3 alb = vec3(0.30, 0.31, 0.30);
  col = shade(vW, n, alb, 0.4, 0.5);
#elif KIND == 8
  // the tug's paint: glossy, a clear coat that shows the light of the open end, brighter at a glancing angle
  vec3 v8 = normalize(uCam - vW); float fr = pow(1.0 - max(dot(n, v8), 0.0), 5.0);
  col = shade(vW, n, uBase, 0.16, 1.5) + uBase * vec3(0.035, 0.04, 0.05) * (0.6 + 0.4 * max(n.y, 0.0)) + vec3(0.06, 0.08, 0.11) * fr;
#elif KIND == 9
  // rubber: near black, rough, the tread cut across the face of the tyre
  float tr = step(0.5, fract(vUv2.x * 64.0)) * smoothstep(0.25, 0.3, vUv2.y) * smoothstep(0.75, 0.7, vUv2.y);
  vec3 alb = vec3(0.028, 0.028, 0.03) * (1.0 - 0.5 * tr);
  col = shade(vW, n, alb, 0.8, 0.05) + alb * 0.4;
#elif KIND == 10
  // bright metal: the bumper, rims, lamp rims, the chequered step plate
  vec3 alb = vec3(0.55, 0.56, 0.58) * (0.9 + 0.2 * step(0.5, fract((vW.x + vW.z) * 30.0)) * step(0.5, fract((vW.x - vW.z) * 30.0)));
  col = shade(vW, n, alb, 0.12, 2.2) + alb * vec3(0.04, 0.045, 0.055);
#elif KIND == 11
  // black plastic, the steel frame, the seat: dark, satin
  vec3 alb = vec3(0.035, 0.036, 0.04);
  col = shade(vW, n, alb, 0.45, 0.35) + alb * 0.5;
#elif KIND == 7
  // the white platform and its rails
  float g = max(lines(vW.x, 12.0, 0.04), lines(vW.z, 12.0, 0.04));
  vec3 alb = vec3(0.66, 0.67, 0.68) * (0.92 + 0.12 * fbm3(vW * 0.05)) * (1.0 - 0.25 * g);
  col = shade(vW, n, alb, 0.45, 0.4) + alb * vec3(0.05, 0.06, 0.08);
#elif KIND == 12
  // burnt metal (the broken satellites, and the pieces of the roof hanging in the air): blackened plate, cracks in it still glowing
  float px12 = length(fwidth(vW)) + 1e-3;
  float cr = fbm3(vW * 0.02 + uBase * 7.0);
  float crk = exp(-pow((cr - 0.5) / max(0.014, px12 * 0.02), 2.0));
  vec3 alb = mix(vec3(0.03, 0.027, 0.028), vec3(0.13, 0.115, 0.11), noise3(vW * 0.05 + uBase)) * (0.6 + 0.7 * fbm3(vW * 0.006));
  col = shade(vW, n, alb, 0.55, 0.35);
  float hot = smoothstep(0.55, 0.78, fbm3(vW * 0.004 + uBase * 3.0 + vec3(0.0, uTime * 0.04, 0.0)));
  col += vec3(1.0, 0.28, 0.05) * (crk * hot * 2.8 + hot * hot * 0.3) * (0.8 + 0.2 * sin(uTime * 3.0 + cr * 20.0));
  glow = hot * 0.6;
#elif KIND == 13
  // solar panels: dark blue cells in a white grid, scorched toward the burning parts
  vec2 cu = vUv2 * vec2(24.0, 8.0); vec2 cf = abs(fract(cu) - 0.5); float gl = 1.0 - smoothstep(0.42, 0.47, max(cf.x, cf.y));
  float sc = smoothstep(0.35, 0.75, fbm3(vW * 0.01 + uBase * 5.0));
  vec3 alb = mix(mix(vec3(0.02, 0.035, 0.09), vec3(0.25, 0.25, 0.26), gl), vec3(0.02, 0.015, 0.012), sc);
  col = shade(vW, n, alb, 0.25, 1.4);
  col += vec3(1.0, 0.3, 0.05) * smoothstep(0.62, 0.8, fbm3(vW * 0.01 + uBase * 5.0)) * 1.6;
#elif KIND == 6
  // the car: glossy white paint, with a little light of its own so it never vanishes into the dark
  vec3 alb = vec3(0.78, 0.79, 0.80);
  col = shade(vW, n, alb, 0.22, 1.6) + alb * vec3(0.035, 0.04, 0.05) * (0.6 + 0.4 * max(n.y, 0.0));
#else
  col = uBase; glow = 1.0;
#endif
  gl_FragColor = vec4(mix(haze(col, vW), col, glow * 0.5), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const uMirrorVP = { value: new THREE.Matrix4() };
const matCache = {};
function mat(kind, base = [0, 0, 0], key = '') {
  const k = kind + key; if (matCache[k]) return matCache[k];
  return (matCache[k] = new THREE.ShaderMaterial({ uniforms: { uCam, uTime, uMirrorVP, uToHall, uBase: { value: new V3(...base) } }, vertexShader: VERT, fragmentShader: FRAG, defines: { KIND: kind }, side: THREE.DoubleSide }));
}
const add = (geo, m) => { const me = new THREE.Mesh(geo, m); me.frustumCulled = false; root.add(me); return me; };

/* ---------------- the frames, and the skin between them (both torn open by the shader) ---------------- */
/* ---------------- the frames ---------------- */
{
  const ang = Math.atan2(SD[1], SD[0]), mx = (XR + XL) / 2, my = TOPY / 2, parts = [];
  const LEN = SL + 2600;   // run on past the cliff top and down through the floor
  // three beams to a frame, stepped: the big one on the line, two narrower ones standing out of it into the hall
  const STEPS = [{ t: 300, d: 300, o: 0 }, { t: 130, d: 190, o: 200 }, { t: 60, d: 110, o: 290 }];
  for (let z = ZB - 120; z >= ZE - 1; z -= 520) {
    for (const s of STEPS) {
      const g = new THREE.BoxGeometry(LEN, s.t, s.d); g.rotateZ(ang); g.translate(mx + SD[0] * 600 + SN[0] * s.o, my + SD[1] * 600 + SN[1] * s.o, z); parts.push(g);
    }
  }
  add(mergeGeometries(parts), mat(0));
  // the skin behind them, one plane the length of the hall
  const sk = new THREE.PlaneGeometry(LEN, ZB - ZE + 400); sk.rotateY(Math.PI / 2); sk.rotateX(0);   // in (z, y), facing +x
  const p = sk.attributes.position;
  for (let i = 0; i < p.count; i++) { const zz = p.getZ(i), u = p.getY(i); p.setXYZ(i, mx + SD[0] * (u + 600) - SN[0] * 150, my + SD[1] * (u + 600) - SN[1] * 150, zz + (ZB + ZE) / 2 - 200); }
  sk.computeVertexNormals(); add(sk, mat(1));
}


/* ---------------- the cliff ---------------- */
// how far the rock comes out into the hall (from x = XL) at height y, position z: big ridges, smaller ones, and leaning out a little near the top
function n2(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
function rfbm(x, y) { let a = 0.5, s = 0; for (let k = 0; k < 6; k++) { const r = 1 - Math.abs(n2(x, y) * 2 - 1); s += a * r * r; x = x * 2.02 + 3.1; y = y * 2.02 + 7.3; a *= 0.5; } return s; }
const cliffOut = (y, z) => 80 + 620 * rfbm(z / 2600, y / 2600) + 260 * Math.sin(z / 1900 + 1.3) * Math.sin(y / 2300) + 500 * Math.pow(clamp((y - 6000) / 7000, 0, 1), 2);
const CZ1 = ZE - 1700;   // the rock runs on past the end of the floor, out into the light
{
  const NZ = 230, NY = 200, W = ZB + 300 - CZ1, Hh = 13600;
  const g = new THREE.PlaneGeometry(W, Hh, NZ, NY); g.rotateY(Math.PI / 2);   // spans z (as its x) and y, faces +x
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i) + (ZB + 300 + CZ1) / 2, y = p.getY(i) + Hh / 2 - 300;
    let x = XL + cliffOut(y, z);
    if (z < ZE + 300) x -= Math.pow((ZE + 300 - z) / 1400, 2) * 900 * (0.6 + 0.4 * rfbm(y / 900, z / 900));   // its far edge breaks back, ragged
    p.setXYZ(i, x, y, z);
  }
  // a slot at its foot where the platform runs out under it
  { const ix = g.index.array, keep = []; for (let t = 0; t < ix.length; t += 3) { let cut = true; for (let q = 0; q < 3; q++) { const v = ix[t + q], y = p.getY(v), z = p.getZ(v); if (!(y < 112 && z > PZ1 - 70 && z < ZE + 70)) cut = false; } if (!cut) keep.push(ix[t], ix[t + 1], ix[t + 2]); } g.setIndex(keep); }
  // how far each point stands out of the rock round it (a ridge) or sits back in it (a hollow), near and wide: the shader shades by it
  { const C = NZ + 1, Rr = NY + 1, H0 = new Float32Array(p.count); for (let i = 0; i < p.count; i++) H0[i] = p.getX(i);
    const blur = (s, R) => { const t = new Float32Array(s.length), o = new Float32Array(s.length);
      for (let j = 0; j < Rr; j++) for (let i = 0; i < C; i++) { let a = 0, c = 0; for (let k = -R; k <= R; k++) { const ii = i + k; if (ii >= 0 && ii < C) { a += s[j * C + ii]; c++; } } t[j * C + i] = a / c; }
      for (let j = 0; j < Rr; j++) for (let i = 0; i < C; i++) { let a = 0, c = 0; for (let k = -R; k <= R; k++) { const jj = j + k; if (jj >= 0 && jj < Rr) { a += t[jj * C + i]; c++; } } o[j * C + i] = a / c; }
      return o; };
    const b1 = blur(H0, 2), b2 = blur(H0, 9), ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) ao[i] = clamp((H0[i] - b1[i]) / 38 * 0.55 + (H0[i] - b2[i]) / 170 * 0.6, -1, 1);
    g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1)); }
  g.computeVertexNormals();
  add(g, new THREE.ShaderMaterial({ uniforms: { uCam, uTime, uMirrorVP, uToHall, uBase: { value: new V3() } }, defines: { KIND: 2 }, side: THREE.DoubleSide, fragmentShader: FRAG,
    vertexShader: VERT.replace('uniform mat4 uMirrorVP;', 'uniform mat4 uMirrorVP; attribute float aAO; varying float vAO;').replace('void main(){', 'void main(){ vAO = aAO;') }));
}

// The cliff is seen from outside too (from the platform past the end of the hall), so it is not a sheet but solid rock: all along its length
// it has a back, 0.9 to 1.6 km behind its face, and both its ends (the broken-off one out in the light, and the far one) close the gap.
{
  const NY = 200, Hh = 13600, y0 = -300, Z0b = CZ1, Z1b = ZB + 300, NZ = 230, NS = 14;
  const front = (y, z) => { let x = XL + cliffOut(y, z); if (z < ZE + 300) x -= Math.pow((ZE + 300 - z) / 1400, 2) * 900 * (0.6 + 0.4 * rfbm(y / 900, z / 900)); return x; };
  const thick = (y, z) => 900 + 700 * rfbm(z / 1500 + 9.1, y / 1500 + 2.3);
  const mesh = (pos, idx, cap) => {   // cap: false (the face's own pattern), true (across x), 'y' (lying flat)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1)); g.computeVertexNormals();
    add(g, new THREE.ShaderMaterial({ uniforms: { uCam, uTime, uMirrorVP, uToHall, uBase: { value: new V3() } }, defines: cap === 'y' ? { KIND: 2, CAPY: 1 } : cap ? { KIND: 2, CAPX: 1 } : { KIND: 2 }, side: THREE.DoubleSide, fragmentShader: FRAG,
      vertexShader: VERT.replace('uniform mat4 uMirrorVP;', 'uniform mat4 uMirrorVP; attribute float aAO; varying float vAO;').replace('void main(){', 'void main(){ vAO = aAO;') }));
  };
  const grid = (C, R, at, cut) => { const pos = [], idx = [];
    for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) pos.push(...at(i / C, j / R));
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1;
      if (cut && cut(pos, [a, b, c, d])) continue; idx.push(a, c, b, b, c, d); }
    return [pos, idx]; };
  // the back: the face pushed in by the rock's thickness (with a slot at its foot where the platform runs under, like the face)
  const back = grid(NZ, NY, (u, v) => { const z = Z0b + (Z1b - Z0b) * u, y = y0 + Hh * v; return [front(y, z) - thick(y, z), y, z]; },
    (pos, q) => q.every((k) => pos[k * 3 + 1] < 112 && pos[k * 3 + 2] > PZ1 - 70 && pos[k * 3 + 2] < ZE + 70));
  mesh(back[0], back[1], false);
  // the end: from the face's last edge to the back's, bulging out a little, ragged, as broken rock does
  const end = grid(NS, NY, (s, v) => { const y = y0 + Hh * v, xf = front(y, CZ1), xb = xf - thick(y, CZ1);
    const b = Math.sin(Math.PI * s) * (120 + 260 * rfbm(y / 700 + 4.2, s * 3.0 + 1.7)); return [xf + (xb - xf) * s, y, CZ1 - b]; });
  mesh(end[0], end[1], true);
  const end2 = grid(NS, NY, (s, v) => { const y = y0 + Hh * v, xf = front(y, Z1b), xb = xf - thick(y, Z1b);
    const b = Math.sin(Math.PI * s) * (120 + 260 * rfbm(y / 700 + 8.6, s * 3.0 + 5.1)); return [xf + (xb - xf) * s, y, Z1b + b]; });
  mesh(end2[0], end2[1], true);
  // and its top, from the face's upper edge back to the back's
  const top = grid(NZ, NS, (u, s) => { const z = Z0b + (Z1b - Z0b) * u, y = y0 + Hh, xf = front(y, z), xb = xf - thick(y, z);
    return [xf + (xb - xf) * s, y + Math.sin(Math.PI * s) * (60 + 140 * rfbm(z / 600 + 2.2, s * 3.0)), z]; });
  mesh(top[0], top[1], false);
  // the platform's way through at its foot is a tunnel in solid rock, not a gap into a hollow: a rock roof over it, and rock at both its sides
  const TY = 108, za = PZ1 - 70, zb = ZE + 70, ru = (a, b) => 18 * (rfbm(a, b) - 0.5);
  const roof = grid(16, 16, (s, u) => { const z = za + (zb - za) * u, xf = front(TY, z) + 30, xb = xf - 30 - thick(TY, z) - 30; return [xf + (xb - xf) * s, TY + ru(s * 4.1, u * 6.3), z]; });
  mesh(roof[0], roof[1], 'y');
  for (const z of [za, zb]) {
    const side = grid(16, 6, (s, v) => { const y = -5 + (TY + 10) * v, xf = front(y, z) + 30, xb = xf - 30 - thick(y, z) - 30; return [xf + (xb - xf) * s, y, z + ru(s * 3.7 + z, v * 2.9)]; });
    mesh(side[0], side[1], true);
  }
}


/* ---------------- floor, walls ---------------- */
const floorMat = new THREE.ShaderMaterial({
  uniforms: { uCam, uTime, uMirrorVP, uToHall, uRefl: { value: null }, uPx: { value: new THREE.Vector2(1, 1) } },
  vertexShader: VERT,
  fragmentShader: `#include <logdepthbuf_pars_fragment>
  ${NOISE}${LIGHT}
  uniform sampler2D uRefl; uniform vec2 uPx;
  varying vec3 vW; varying vec3 vN; varying vec4 vR;
  float lines(float v, float period, float w){ float f = abs(fract(v / period + 0.5) - 0.5) * period; float aa = fwidth(v) * 1.2; return 1.0 - smoothstep(w - aa, w + aa, f); }
  void main(){
    #include <logdepthbuf_fragment>
    vec2 q = vW.xz;
    // wet where it is wet: big pools, and smaller patches inside them
    float big = fbm3(vec3(q / 520.0, 0.0)), mid = fbm3(vec3(q / 46.0, 3.0)), small = noise3(vec3(q / 3.2, 7.0));
    float wet = clamp(smoothstep(0.38, 0.62, big) * 0.75 + smoothstep(0.42, 0.68, mid) * 0.35 + 0.08, 0.0, 1.0);
    // the floor: great slabs, joints between them, finer lines inside
    float j = max(lines(q.x, 240.0, 0.6), lines(q.y, 240.0, 0.6)), j2 = max(lines(q.x, 24.0, 0.04), lines(q.y, 24.0, 0.04));
    vec3 alb = vec3(0.060, 0.066, 0.074) * (0.75 + 0.5 * mid + 0.15 * small) * (1.0 - 0.55 * j - 0.18 * j2);
    vec3 n = vec3(0.0, 1.0, 0.0);
    vec3 col = shade(vW, n, alb * (1.0 - 0.45 * wet), 0.7, 0.0);
    // the hall seen in it: looked up in the upside-down picture, a little broken up by the surface, softer where it is dry
    vec2 uv = vR.xy / vR.w * 0.5 + 0.5;
    vec2 wob = (vec2(noise3(vec3(q / 7.0, 1.0)), noise3(vec3(q / 7.0, 5.0))) - 0.5) * 0.012 * (1.2 - wet);
    float rad = mix(9.0, 1.2, wet);
    vec3 rf = vec3(0.0);
    for (int k = 0; k < 7; k++){ float a = float(k) * 2.39996; float r = sqrt(float(k) / 7.0) * rad; rf += texture2D(uRefl, uv + wob + vec2(cos(a), sin(a)) * r * uPx).rgb; }
    rf /= 7.0;
    vec3 v = normalize(uCam - vW);
    float fres = 0.04 + 0.96 * pow(1.0 - max(v.y, 0.0), 5.0);
    float k = mix(0.12, 0.92, wet) * mix(0.55, 1.0, fres);
    col = col * (1.0 - k * 0.6) + rf * k;
    gl_FragColor = vec4(haze(col, vW), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const floor = add((() => { const g = new THREE.PlaneGeometry(XR - XL + 1200, ZB - ZE); g.rotateX(-Math.PI / 2); g.translate((XR + XL) / 2 + 400, 0, (ZB + ZE) / 2); return g; })(), floorMat);
// the back wall (a great plane; only the part inside the hall is ever seen), with the door. It goes up only to WALL_H, its top a thick
// straight edge; above it the back of the hall is open, and you look out into space (and at the sun, from the middle of the hall)
{
  const s = new THREE.Shape([new THREE.Vector2(-7000, 0), new THREE.Vector2(DOOR.x - DOOR.w / 2, 0), new THREE.Vector2(DOOR.x - DOOR.w / 2, DOOR.h), new THREE.Vector2(DOOR.x + DOOR.w / 2, DOOR.h), new THREE.Vector2(DOOR.x + DOOR.w / 2, 0), new THREE.Vector2(7000, 0), new THREE.Vector2(7000, WALL_H), new THREE.Vector2(-7000, WALL_H)]);
  const g = new THREE.ShapeGeometry(s); g.translate(0, 0, ZB); add(g, mat(3));
  const box = (x0, y0, z0, x1, y1, z1) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return b; };
  add(box(-7000, WALL_H - 24, ZB, 7000, WALL_H, ZB + 90), mat(3));                                                                 // its top edge, with some thickness to it
  add(box(DOOR.x - DOOR.w / 2, 0, ZB - 0.02, DOOR.x + DOOR.w / 2, DOOR.h, ZB + 0.04), mat(5));                                   // the door, shut
  add(mergeGeometries([box(DOOR.x - DOOR.w / 2 - 0.08, 0, ZB - 0.06, DOOR.x - DOOR.w / 2, DOOR.h + 0.08, ZB), box(DOOR.x + DOOR.w / 2, 0, ZB - 0.06, DOOR.x + DOOR.w / 2 + 0.08, DOOR.h + 0.08, ZB),
    box(DOOR.x - DOOR.w / 2 - 0.08, DOOR.h, ZB - 0.06, DOOR.x + DOOR.w / 2 + 0.08, DOOR.h + 0.08, ZB)]), mat(5));
  add(box(DOOR.x + 0.32, 1.0, ZB - 0.07, DOOR.x + 0.42, 1.04, ZB - 0.02), mat(4, [0.6, 0.6, 0.55], 'knob'));
  add(box(DOOR.x - 0.16, 2.68, ZB - 0.12, DOOR.x + 0.16, 2.78, ZB), mat(4, [6.0, 4.4, 2.6], 'doorlamp'));                        // the lamp over it
  // the low wall at the far end, and its line of light
  add(box(XL - 600, 0, PZ1 - PAR_D, XR + 900, PAR_H, PZ1), mat(3));
  add(box(XL - 600, STRIP_Y - 14, PZ1 + 0.5, XR + 900, STRIP_Y + 14, PZ1 + 3), mat(4, [1.3, 1.4, 1.5], 'strip')   /* toned down: it was glaring (was 3.6, 3.9, 4.2) */);
}


/* ---------------- little lights: how big it is ---------------- */
let blinkMat = null;
{
  const white = [], red = [];
  // along the top of the low wall
  for (let x = XL + 150; x < XR + 800; x += 260) white.push(x, PAR_H + 4, PZ1 - PAR_D / 2);
  // on the front edge of every frame: red lights at intervals up it
  for (let z = ZB - 120; z >= ZE - 1; z -= 520) for (let u = 900; u < SL; u += 1700) { if (holeJS((XR - (XR + XL) / 2) * SD[0] - TOPY / 2 * SD[1] + u, z) > 0.0) continue; const x = XR + SD[0] * u + SN[0] * 290, y = SD[1] * u + SN[1] * 290; red.push(x, y, z - 58); }
  // a few far up the cliff, where something must once have been fixed to it
  const r = mulberry32(7);
  for (let k = 0; k < 40; k++) { const z = ZB - r() * (ZB - ZE), y = 600 + r() * 9000; white.push(XL + cliffOut(y, z) + 12, y, z); }
  const pts = (arr, color, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const m = new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, depthWrite: false }); const p = new THREE.Points(g, m); p.frustumCulled = false; root.add(p); return m; };
  pts(white, new THREE.Color(2.2, 1.4, 1.2), 2.0);
  blinkMat = pts(red, new THREE.Color(4, 0.35, 0.25), 2.6);
}


/* ---------------- the sky ---------------- */
// worked out per pixel from the direction looked in, in kilometres: the Earth 420 km below (its upper edge about 13 degrees above level, straight
// ahead out of the open end; the station keeps its own "down"), its thin bright air, the stars, and a ring round it, one edge of which glows orange
const sky = new THREE.Mesh(new THREE.SphereGeometry(30000, 64, 32), new THREE.ShaderMaterial({
  uniforms: { uTime, uSun: { value: 1 } }, toneMapped: true, side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
  }`,
  fragmentShader: `#include <logdepthbuf_pars_fragment>
  ${NOISE}
  uniform float uTime, uSun; varying vec3 vD;
  const float R = 6371.0, H = 420.0;
  // a galaxy far off, seen as a smudge: its disc turned at a slant (incl), turned in the picture (pa), with spiral arms if arms > 0
  float galaxy(vec3 rd, vec3 dir, float size, float incl, float pa, float arms){
    if (dot(rd, dir) < 0.99) return 0.0;
    vec3 ex = normalize(cross(dir, vec3(0.0, 1.0, 0.0))), ey = cross(ex, dir);
    vec2 p = vec2(dot(rd, ex), dot(rd, ey)) / size; float c = cos(pa), s = sin(pa); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.y /= cos(incl);
    float r = length(p); if (r > 3.5) return 0.0;
    float th = atan(p.y, p.x), sp = 0.5 + 0.5 * cos(2.0 * (th - 2.4 * log(r + 0.06)));
    float knots = fbm(vec3(p * 7.0, size * 300.0));
    float disk = exp(-r * 2.0) * mix(1.0, sp * (0.4 + 1.0 * knots), arms);
    float lane = arms > 0.0 ? 1.0 - 0.5 * smoothstep(0.35, 0.65, knots) * exp(-r * 1.5) * (1.0 - sp) : 1.0;
    return disk * lane + exp(-r * r * 30.0) * 1.4;
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 rd = normalize(vD);
    float el = radians(-57.0), az = 0.10;
    vec3 C = normalize(vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el))) * (R + H);
    vec3 S = normalize(vec3(-0.45, 0.62, 0.62));
    vec3 col = vec3(0.0);
    // stars
    vec3 q = rd * 420.0, id = floor(q); float h = hash3(id);
    if (h > 0.9975) { vec3 c = id + 0.5 + (vec3(hash3(id + 1.3), hash3(id + 2.7), hash3(id + 5.1)) - 0.5) * 0.6; float d = length(q - c); col += vec3(0.75, 0.82, 1.0) * smoothstep(0.16, 0.0, d) * (0.4 + 2.2 * fract(h * 931.7)); }
    // Behind the station (only that half of the sky: what lies ahead, out of the open end, is left as it was): our own galaxy, a great band
    // of star clouds across it with lanes and rifts of dark dust, its core a warm glow low down, dense faint stars along it, red and grey-blue
    // gas here and there; and other galaxies far off. All of it faint: it is only seen, it lights nothing.
    float back = smoothstep(-0.05, 0.40, rd.z);
    if (back > 0.0) {
      vec3 Gc = normalize(vec3(0.02, 0.10, 1.0)), Ng = normalize(cross(Gc, normalize(vec3(-0.62, 0.78, 0.0)))), Gb = cross(Ng, Gc);
      float gb = dot(rd, Ng), gl = atan(dot(rd, Gb), dot(rd, Gc));
      float wv = 0.06 + 0.11 * exp(-gl * gl / 0.30);                                  // the band thickens toward the core
      float wav = gb - 0.022 * sin(gl * 2.3 + 1.0) - 0.008 * sin(gl * 6.1);
      float band = exp(-pow(wav / wv, 2.0));
      float clouds = fbm(rd * 9.0) * 0.55 + fbm(rd * 33.0) * 0.45;
      float dust = smoothstep(0.42, 0.70, fbm(rd * 14.0 + 3.0)) * exp(-pow((wav + 0.012) / (wv * 0.5), 2.0));
      float rift = exp(-pow((wav - 0.006 * sin(gl * 7.0)) / (wv * 0.16), 2.0)) * smoothstep(0.30, 0.60, fbm(rd * 6.0 + 9.0));
      float core = exp(-(gl * gl + pow(gb * 1.7, 2.0)) / 0.045);
      vec3 mw = mix(vec3(0.40, 0.47, 0.62), vec3(0.95, 0.76, 0.52), clamp(core * 1.4 + exp(-gl * gl / 0.5) * 0.35, 0.0, 1.0));
      float I = (band * (0.30 + 1.0 * smoothstep(0.32, 0.78, clouds)) + core * 1.3) * (1.0 - 0.88 * clamp(dust + rift, 0.0, 1.0));
      vec3 gcol = mw * I * 0.075;
      // the faint stars thick in the band (and a few out of it)
      vec3 q2 = rd * 560.0, id2 = floor(q2); float h2 = hash3(id2 + 0.37);
      if (h2 > 0.992 - 0.10 * band * (1.0 - dust)) { vec3 c2 = id2 + 0.5 + (vec3(hash3(id2 + 1.7), hash3(id2 + 3.1), hash3(id2 + 4.9)) - 0.5) * 0.5;
        gcol += mix(vec3(0.78, 0.85, 1.0), vec3(1.0, 0.84, 0.66), hash3(id2 + 8.0)) * smoothstep(0.30, 0.0, length(q2 - c2)) * (0.12 + 0.55 * fract(h2 * 517.3)); }
      // glowing gas along it
      float neb = smoothstep(0.56, 0.80, fbm(rd * 7.0 + 21.0)) * exp(-pow(wav / (wv * 1.5), 2.0));
      gcol += mix(vec3(0.70, 0.16, 0.26), vec3(0.22, 0.40, 0.58), smoothstep(0.42, 0.60, fbm(rd * 4.0 + 5.0))) * neb * 0.045 * (0.5 + fbm(rd * 40.0));
      // other galaxies: a big spiral at a slant, a thin one edge-on, a round one; and faint specks of more, far beyond
      gcol += vec3(0.80, 0.84, 1.0) * galaxy(rd, normalize(vec3(-0.34, 0.30, 0.89)), 0.034, 1.05, 0.7, 1.0) * 0.11;
      gcol += vec3(0.95, 0.90, 0.82) * galaxy(rd, normalize(vec3(0.10, 0.36, 0.93)), 0.020, 1.50, -0.5, 0.0) * 0.10;
      gcol += vec3(1.0, 0.88, 0.72) * galaxy(rd, normalize(vec3(-0.30, 0.13, 0.95)), 0.008, 0.55, 0.3, 0.0) * 0.12;
      { vec3 q3 = rd * 70.0, id3 = floor(q3); float h3 = hash3(id3 + 2.9);
        if (h3 > 0.93) { vec3 c3 = id3 + 0.5 + (vec3(hash3(id3 + 4.1), hash3(id3 + 6.3), hash3(id3 + 7.7)) - 0.5) * 0.6, dv = q3 - c3;
          vec3 ax = normalize(vec3(hash3(id3 + 9.1), hash3(id3 + 1.9), hash3(id3 + 3.3)) - 0.5); float al = dot(dv, ax);
          float d3 = length(dv - ax * al * 0.65);   // stretched along its own axis
          gcol += vec3(0.85, 0.85, 0.95) * exp(-d3 * d3 / 0.0045) * 0.05 * (0.4 + fract(h3 * 77.0)); } }
      col += gcol * back;
    }
    // the Earth
    float b = dot(rd, C), cc = dot(C, C) - R * R, disc = b * b - cc, tE = 1e9;
    if (disc > 0.0 && b > 0.0) {
      tE = b - sqrt(disc);
      vec3 P = rd * tE, N = (P - C) / R;
      // the ground: continents with ragged coasts (the sphere a little warped first, so nothing comes out round), shallow seas
      // round them, green and dry country, mountains, ice toward the poles
      vec3 Nw = N + (vec3(fbm(N * 4.0 + 1.0), fbm(N * 4.0 + 7.0), fbm(N * 4.0 + 13.0)) - 0.5) * 0.09;
      float cont = fbm8(Nw * 3.2 + 3.0), land = smoothstep(0.515, 0.53, cont), shelf = smoothstep(0.47, 0.515, cont) * (1.0 - land);
      float mtn = fbm8(Nw * 22.0 + 5.0), dry = smoothstep(0.42, 0.62, fbm(Nw * 7.0 + 2.0));
      vec3 lc = mix(vec3(0.045, 0.085, 0.035), vec3(0.34, 0.25, 0.15), dry) * (0.7 + 0.6 * mtn);
      lc = mix(lc, vec3(0.55, 0.52, 0.48), smoothstep(0.62, 0.72, mtn) * 0.6);                              // bare rock on the high ground
      float lat = abs(dot(N, normalize(vec3(0.15, 1.0, 0.25))));
      lc = mix(lc, vec3(0.86, 0.89, 0.92), smoothstep(0.80, 0.86, lat + 0.06 * fbm(Nw * 9.0)));             // ice
      vec3 sea = mix(vec3(0.004, 0.028, 0.085), vec3(0.02, 0.13, 0.19), shelf);
      vec3 surf = mix(sea, lc, land);
      // the clouds: big swirling systems, streets of small ones, thin veils, and where they are thick a bluer grey underneath
      // (the whole of the weather is carried slowly over the ground, the same clouds, turning about an axis chosen so that from the station they go up and to the left)
      vec3 ax = vec3(0.845, 0.300, -0.443); float ca = cos(uTime * 0.0012), sa = sin(uTime * 0.0012);
      vec3 Nc = Nw * ca + cross(ax, Nw) * sa + ax * dot(ax, Nw) * (1.0 - ca);
      vec3 cw = Nc + (vec3(fbm(Nc * 10.0 + 4.0), fbm(Nc * 10.0 + 9.0), fbm(Nc * 10.0 + 2.0)) - 0.5) * 0.06;
      float c1 = fbm8(cw * vec3(7.0, 12.0, 7.0) + vec3(0.0, 0.0, uTime * 0.0006)), c2 = fbm8(cw * 34.0 + 3.0);
      float cl = smoothstep(0.42, 0.68, c1 * 0.75 + c2 * 0.35 - 0.05), veil = smoothstep(0.40, 0.58, c1) * 0.3;
      cl = max(cl, veil);
      vec3 cloud = mix(vec3(0.70, 0.74, 0.80), vec3(0.97, 0.97, 0.98), smoothstep(0.4, 0.75, c2));
      float lit = max(dot(N, S), 0.0), soft = smoothstep(-0.08, 0.25, dot(N, S));
      float mu = max(dot(N, -rd), 0.0);
      // the cloud shadows on the ground, and the sun caught on open water
      float shadow = smoothstep(0.46, 0.76, fbm8((cw + S * 0.004) * vec3(7.0, 12.0, 7.0) + vec3(0.0, 0.0, uTime * 0.0006)) * 0.82 + c2 * 0.32 - 0.04);
      vec3 hh = normalize(S - rd); float glint = pow(max(dot(N, hh), 0.0), 220.0) * (1.0 - land) * (1.0 - cl);
      vec3 c = mix(surf * (1.0 - 0.45 * shadow), cloud, cl);
      col = c * (0.012 + 0.85 * lit * soft) + vec3(1.0, 0.95, 0.85) * glint * 1.6 * soft;
      // the air over it: bluer and thicker toward the edge, warm along the line between day and night
      float haze = pow(1.0 - mu, 7.0), term = smoothstep(0.0, 0.12, lit) * (1.0 - smoothstep(0.12, 0.35, lit));
      col = mix(col, vec3(0.20, 0.42, 0.92) * (0.06 + 0.8 * soft), haze * 0.8) + vec3(0.015, 0.035, 0.08) * (1.0 - mu) * soft;
      col += vec3(0.45, 0.16, 0.05) * term * haze * 0.5;
      {
        // the burning world: the ground charred black, the seas gone the dark of old blood, fire fronts running over the land in long
        // burning lines, whole countries alight, cities burning as points, smoke over all of it lit red from below, and the air round it red
        float flk = 0.85 + 0.15 * sin(uTime * 2.3 + N.x * 40.0) * sin(uTime * 1.1 + N.z * 30.0);
        vec3 ground = mix(vec3(0.018, 0.004, 0.003), vec3(0.055, 0.016, 0.010), mtn);
        vec3 bsea = mix(vec3(0.045, 0.002, 0.004), vec3(0.15, 0.010, 0.012), clamp(shelf + 0.3 * fbm(Nw * 20.0), 0.0, 1.0));
        float fr1 = fbm8(Nw * 9.0 + vec3(0.0, uTime * 0.0015, 0.0));
        float front = exp(-pow((fr1 - 0.5) / 0.016, 2.0)) + 0.5 * exp(-pow((fr1 - 0.58) / 0.010, 2.0));
        float zone = smoothstep(0.50, 0.70, fbm(Nw * 5.0 + 11.0));
        float spots = smoothstep(0.80, 0.95, fbm(Nw * 60.0 + 3.0));
        vec3 fireC = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.60, 0.20), fbm(Nw * 80.0 + uTime * 0.02));
        vec3 gg = mix(bsea, ground, land);
        gg += fireC * land * (front * 2.4 + zone * (0.30 + 0.6 * fbm(Nw * 40.0 + uTime * 0.01)) + spots * 2.0) * flk;
        gg += vec3(0.6, 0.03, 0.02) * (1.0 - land) * (front * 0.5 + 0.06);   // the sea boiling where the fire comes down to it
        float smo = smoothstep(0.38, 0.70, c1 * 0.75 + c2 * 0.35 - 0.02);
        vec3 smk = mix(vec3(0.05, 0.010, 0.007), vec3(0.22, 0.045, 0.025), c2) * (0.5 + 0.9 * zone);
        gg = mix(gg, smk, smo * 0.80);
        col = gg * (0.40 + 0.60 * soft);   // the fire lights its own night side
        float hz = pow(1.0 - mu, 5.0);
        col = mix(col, vec3(0.70, 0.05, 0.025), hz * 0.85) + vec3(0.12, 0.008, 0.004) * (1.0 - mu);
      }
    } else if (b > 0.0) {
      // past the edge: a thin blazing line of air, then blue going to black
      float alt = sqrt(max(dot(C, C) - b * b, 0.0)) - R;
      vec3 Nl = normalize(rd * b - C); float lit = smoothstep(-0.25, 0.4, dot(Nl, S));
      // past the edge: a hair-thin white-blue line, a band of blue, then a faint violet going off into black
      col += (vec3(1.0, 0.35, 0.18) * exp(-alt / 6.0) * 2.6 + vec3(0.90, 0.05, 0.03) * exp(-alt / 22.0) * 1.1 + vec3(0.35, 0.02, 0.04) * exp(-alt / 80.0) * 0.35) * (0.45 + 0.55 * lit);
    }
    // the ring: a band of grey structure round the Earth, its inner edge lit orange
    vec3 Nr = normalize(vec3(-0.30, 0.42, 0.86));
    float dn = dot(rd, Nr);
    if (abs(dn) > 1e-4) {
      float t = dot(C, Nr) / dn;
      if (t > 0.0 && t < tE) {
        float r = length(rd * t - C), Rr = 9300.0;
        float d = r - Rr;
        float line = exp(-abs(d) / 9.0) * 3.2 + exp(-abs(d) / 120.0) * 0.35;
        // the band's face is built, not blank: concentric tracks with dark gaps between them, each track laid in plates of its own
        // shade, finer plates inside those, a few lamps; whatever is too small for a pixel from here is left out, so it reads as far off
        vec3 e1 = normalize(cross(Nr, vec3(0.0, 1.0, 0.0))), e2 = cross(Nr, e1), vv = rd * t - C;
        float th = atan(dot(vv, e2), dot(vv, e1)), wd = clamp(fwidth(d) * 0.9, 3.0, 40.0), wa = fwidth(th);
        float tex = 1.0, lamp = 0.0;
        {
          float k1 = 1.0 - smoothstep(0.12, 0.45, wd / 130.0), k2 = 1.0 - smoothstep(0.12, 0.45, wd / 32.5), k3 = 1.0 - smoothstep(0.12, 0.45, wd / 8.0);
          float i1 = floor(d / 130.0), i2 = floor(d / 32.5), i3 = floor(d / 8.0), f1 = fract(d / 130.0) * 130.0, f2 = fract(d / 32.5) * 32.5;
          tex *= 1.0 + (hash3(vec3(i1, 1.0, 4.0)) - 0.5) * 0.55 * k1; tex *= 1.0 + (hash3(vec3(i2, 2.0, 4.0)) - 0.5) * 0.40 * k2; tex *= 1.0 + (hash3(vec3(i3, 3.0, 4.0)) - 0.5) * 0.30 * k3;
          float g1 = max(7.0, wd), g2 = max(1.6, wd);
          tex *= 1.0 - 0.75 * k1 * min(1.0, 7.0 / g1) * (1.0 - smoothstep(g1 * 0.5, g1, min(f1, 130.0 - f1)));          // the gaps between the great tracks
          tex *= 1.0 - 0.50 * k2 * min(1.0, 1.6 / g2) * (1.0 - smoothstep(g2 * 0.5, g2, min(f2, 32.5 - f2)));
          // plates along each track: long ones, and short ones inside them (each track's joints fall in a different place)
          float A1 = 0.021, A2 = 0.0042, a1 = th / A1 + hash3(vec3(i1, 5.0, 1.0)) * 7.0, a2 = th / A2 + hash3(vec3(i2, 6.0, 1.0)) * 7.0;
          float q1 = (1.0 - smoothstep(0.12, 0.45, wa / A1)) * k1, q2 = (1.0 - smoothstep(0.12, 0.45, wa / A2)) * k2;
          tex *= 1.0 + (hash3(vec3(floor(a1), i1, 7.0)) - 0.5) * 0.60 * q1; tex *= 1.0 + (hash3(vec3(floor(a2), i2, 8.0)) - 0.5) * 0.45 * q2;
          float s1 = max(0.03, wa / A1), s2 = max(0.05, wa / A2);
          tex *= 1.0 - 0.6 * q1 * min(1.0, 0.03 / s1) * (1.0 - smoothstep(s1 * 0.5, s1, min(fract(a1), 1.0 - fract(a1))));
          tex *= 1.0 - 0.4 * q2 * min(1.0, 0.05 / s2) * (1.0 - smoothstep(s2 * 0.5, s2, min(fract(a2), 1.0 - fract(a2))));
          float lh = hash3(vec3(floor(a2), i2, 9.0)); lamp = step(0.965, lh) * q2 * smoothstep(0.22, 0.08, abs(fract(a2) - 0.5)) * smoothstep(0.22, 0.08, abs(f2 / 32.5 - 0.5));
        }
        float inband = step(0.0, d) * step(d, 520.0);
        col = mix(col, vec3(0.055, 0.058, 0.064) * tex * (0.4 + 0.6 * max(dot(Nr, S), 0.0)), inband * 0.92);
        col += mix(vec3(1.0, 0.75, 0.45), vec3(0.6, 0.8, 1.0), step(0.5, fract(hash3(vec3(floor(th / 0.0042), 3.0, 2.0))))) * lamp * 0.4 * inband;
        float brk = smoothstep(0.30, 0.45, noise3(vec3(th * 60.0, 1.0, 2.0)));   // the ring is broken: long stretches of it dark
        col += vec3(1.0, 0.09, 0.03) * 1.3 * line * brk;
        col += vec3(1.0, 0.35, 0.08) * 2.5 * exp(-abs(d - 260.0) / 40.0) * (1.0 - brk) * step(0.0, d) * step(d, 520.0) * smoothstep(0.55, 0.75, noise3(vec3(th * 300.0, 4.0, uTime * 0.2)));
      }
    }
    // small cruisers going round with the ring, a little off it, each with a bright engine and a long faint wake
    {
      vec3 e1 = normalize(cross(Nr, vec3(0.0, 1.0, 0.0))), e2 = cross(Nr, e1);
      for (int k = 0; k < 9; k++){
        float fk = float(k), w = (0.010 + 0.012 * fract(fk * 0.618)) * (mod(fk, 3.0) < 1.0 ? -1.0 : 1.0);
        float th = fk * 2.17 + uTime * w;
        vec3 Pp = C + (9300.0 + (fract(fk * 0.37) - 0.35) * 900.0) * (cos(th) * e1 + sin(th) * e2) + Nr * (fract(fk * 0.71) - 0.5) * 400.0;
        float dist = length(Pp); vec3 u = Pp / dist;
        if (dot(rd, u) < 0.999) continue;
        float bb = dot(u, C), dd = bb * bb - (dot(C, C) - R * R); if (bb > 0.0 && dd > 0.0 && bb - sqrt(dd) < dist) continue;   // behind the Earth
        vec3 T = normalize((-sin(th) * e1 + cos(th) * e2) * sign(w)); T = normalize(T - u * dot(T, u)); vec3 Np = cross(u, T);
        vec3 dv = rd - u; float x = dot(dv, T), y = dot(dv, Np);
        float hull = smoothstep(1.0, 0.4, (x * x) / (0.0026 * 0.0026) + (y * y) / (0.0007 * 0.0007));
        col = mix(col, vec3(0.78, 0.80, 0.84) * (0.4 + 0.6 * smoothstep(-0.0007, 0.0007, y)), hull);
        col += vec3(1.6, 0.35, 0.15) * 3.0 * exp(-(pow(x + 0.0026, 2.0) + y * y) / (0.0006 * 0.0006));
        if (x < -0.0026) col += vec3(1.0, 0.25, 0.08) * 0.9 * exp((x + 0.0026) / 0.014) * exp(-y * y / (0.00035 * 0.00035));
      }
    }
    // space itself has gone faintly red, smoke drifting across the stars
    col += vec3(0.11, 0.008, 0.005) * fbm(rd * 3.0 + uTime * 0.002) + vec3(0.06, 0.004, 0.003) * smoothstep(0.5, 0.8, fbm(rd * 9.0));
    // pieces of the satellites falling to the Earth and burning up on the way: a bright head, a long tail behind it
    {
      vec3 Ce = normalize(C);
      for (int k = 0; k < 18; k++){
        float fk = float(k), ph = fract(uTime * (0.010 + 0.012 * fract(fk * 0.73)) + fract(fk * 0.618));
        vec3 D0 = normalize(vec3(fract(fk * 0.37) * 2.0 - 1.0, 0.15 + fract(fk * 0.53) * 0.9, 0.6 - fract(fk * 0.29) * 1.6));
        vec3 hd = normalize(mix(D0, Ce, ph * 0.85));
        if (dot(rd, hd) < 0.96) continue;
        vec3 Tg = normalize(Ce - hd * dot(Ce, hd)), Bn = cross(hd, Tg); vec3 dv = rd - hd; float x = dot(dv, Tg), y = dot(dv, Bn);
        float fade = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.8, 1.0, ph));
        float w = 0.0012 + 0.0008 * fract(fk * 0.91);
        col += vec3(1.0, 0.62, 0.30) * 2.0 * exp(-(x * x + y * y) / (w * w)) * fade;
        if (x < 0.0) col += vec3(1.0, 0.22, 0.05) * 1.2 * exp(x / 0.05) * exp(-y * y / pow(w * (0.6 - x * 6.0), 2.0)) * fade;
      }
    }
    // the sun, behind the station: seen through the open top of the back wall from the middle of the hall. Only a white disc, its edge
    // darkening, and a thin uneven corona round it; kept dim enough that it lights nothing and hardly blooms (and the floor's mirror leaves it out)
    {
      vec3 SU = normalize(vec3(-0.15, 0.45, 0.88)); float sa = length(rd - SU), R0 = 0.0105;
      float limb = sqrt(max(1.0 - (sa / R0) * (sa / R0), 0.0));
      float disc = 1.0 - smoothstep(R0 * 0.94, R0, sa);
      vec3 ex = normalize(cross(SU, vec3(0.0, 1.0, 0.0))), ey = cross(ex, SU); float ang = atan(dot(rd, ey), dot(rd, ex));
      float rays = 0.65 + 0.7 * noise3(vec3(cos(ang) * 3.0, sin(ang) * 3.0, 1.0)) * noise3(vec3(cos(ang) * 9.0, sin(ang) * 9.0, 4.0)) * 2.0;
      float cor = (0.16 * exp(-max(sa - R0, 0.0) / 0.006) * rays + 0.035 * exp(-max(sa - R0, 0.0) / 0.05)) * step(R0 * 0.94, sa);
      col = mix(col, vec3(1.0, 0.55, 0.42) * (0.85 + 0.45 * limb), disc * uSun) + vec3(1.0, 0.45, 0.30) * cor * uSun;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
}));
sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
sky.onBeforeRender = (r, s, cam) => { cam.getWorldPosition(sky.position); root.worldToLocal(sky.position); sky.updateMatrixWorld(); };


/* ---------------- the floor's mirror ---------------- */
// the floor looks up its reflections in a picture of the whole scene (the boss's things too) drawn upside down, at reduced size
const mirrorCam = new THREE.PerspectiveCamera(); const _f = new V3(), _u = new V3(), _cp = new V3(), _cq = new THREE.Quaternion(), _cs = new V3();
let refl = null, reflW = 0, reflH = 0; const _sz = new THREE.Vector2();
function makeRefl() {
  T.renderer.getDrawingBufferSize(_sz);
  const w = Math.max(2, Math.round(_sz.x * 0.6)), h = Math.max(2, Math.round(_sz.y * 0.6));
  if (refl && w === reflW && h === reflH) return;
  if (refl) refl.dispose(); refl = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); reflW = w; reflH = h;
  floorMat.uniforms.uRefl.value = refl.texture; floorMat.uniforms.uPx.value.set(1 / w, 1 / h);
}
function renderMirror() {
  const r = T.renderer, cam = T.camera;
  makeRefl();
  cam.updateMatrixWorld(); cam.matrixWorld.decompose(_cp, _cq, _cs);
  const fy = root.getWorldPosition(_f).y; // the floor's height in the world
  mirrorCam.fov = cam.fov; mirrorCam.aspect = cam.aspect; mirrorCam.near = cam.near; mirrorCam.far = cam.far;
  mirrorCam.position.set(_cp.x, 2 * fy - _cp.y, _cp.z);
  _f.set(0, 0, -1).applyQuaternion(_cq); _f.y = -_f.y;
  _u.set(0, 1, 0).applyQuaternion(_cq); _u.y = -_u.y;
  mirrorCam.up.copy(_u); mirrorCam.lookAt(mirrorCam.position.clone().add(_f)); mirrorCam.updateMatrixWorld();
  mirrorCam.projectionMatrix.copy(cam.projectionMatrix); mirrorCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
  uMirrorVP.value.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse);
  const prev = r.getRenderTarget();
  floor.visible = false; sky.material.uniforms.uSun.value = 0;
  r.setRenderTarget(refl); r.clear(); r.render(T.scene, mirrorCam); r.setRenderTarget(prev);
  floor.visible = true; sky.material.uniforms.uSun.value = 1;
}
if (!MIRROR) { floorMat.uniforms.uRefl.value = new THREE.DataTexture(new Uint8Array([4, 1, 1, 255]), 1, 1); floorMat.uniforms.uRefl.value.needsUpdate = true; }

/* ---------------- fire, smoke, embers ---------------- */
// billboards, instanced: each one is born at its place, drifts off along the wind as it ages, grows, and goes from white-yellow to orange
// to dark red and out (the smoke: dark, and slower). All of it on the plane's own clock.
const FIRE_V = `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime; uniform vec3 uWind; uniform float uJit, uGrow;
attribute vec3 aE; attribute vec4 aS;   // where it is born; seed, size, how fast it ages, (unused)
varying vec2 vQ; varying float vAge, vSeed;
void main(){
  float age = fract(uTime * aS.z + aS.x);
  vec3 jit = vec3(fract(aS.x * 13.1), fract(aS.x * 29.7), fract(aS.x * 7.3)) - 0.5;
  vec3 c = aE + (uWind + jit * uJit) * age;
  float sz = aS.y * (0.4 + uGrow * age);
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  float ro = aS.x * 40.0 + uTime * (fract(aS.x * 3.7) - 0.5); vec2 q = mat2(cos(ro), sin(ro), -sin(ro), cos(ro)) * position.xy;
  mv.xy += q * sz;
  gl_Position = projectionMatrix * mv; vQ = position.xy; vAge = age; vSeed = aS.x;
  #include <logdepthbuf_vertex>
}`;
const FIRE_F = `#include <logdepthbuf_pars_fragment>
${NOISE}
uniform float uTime, uSmoke, uBright; varying vec2 vQ; varying float vAge, vSeed;
void main(){
  #include <logdepthbuf_fragment>
  float r = length(vQ) * 2.0, nz = noise3(vec3(vQ * 4.0, vSeed * 50.0 + uTime * 1.5));
  float a = smoothstep(1.0, 0.15, r + (nz - 0.5) * 0.7) * smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
  if (uSmoke > 0.5) {
    vec3 c = mix(vec3(0.20, 0.05, 0.03), vec3(0.05, 0.02, 0.02), vAge);
    gl_FragColor = vec4(c, a * 0.55);
  } else {
    vec3 c = mix(vec3(1.0, 0.52, 0.18) * 1.5, vec3(1.0, 0.16, 0.03) * 1.0, smoothstep(0.0, 0.40, vAge));   // (was 3.0 and 1.6, near white: every fire a lamp)
    c = mix(c, vec3(0.30, 0.03, 0.01), smoothstep(0.40, 1.0, vAge));
    gl_FragColor = vec4(c * a * min(uBright, 1.0) * 0.55, 1.0);   // added one on another: kept low, so a fire is a fire and not a glare
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const quad = new THREE.PlaneGeometry(1, 1);
const fxMats = [];
function fx(parent, E, S, o) {   // E: births (x, y, z, ...), S: (seed, size, rate, 0, ...)
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  g.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(E), 3)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4));
  g.instanceCount = E.length / 3;
  const m = new THREE.ShaderMaterial({ uniforms: { uTime, uWind: { value: o.wind.clone() }, uJit: { value: o.jit }, uGrow: { value: o.grow }, uSmoke: { value: o.smoke ? 1 : 0 }, uBright: { value: o.bright || 1 } },
    vertexShader: FIRE_V, fragmentShader: FIRE_F, transparent: true, depthWrite: false,
    blending: o.smoke ? THREE.NormalBlending : THREE.AdditiveBlending });
  fxMats.push(m);
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = o.smoke ? 2 : 3; parent.add(me); return me;
}

/* ---------------- the satellites: broken, burning, out past the holes ---------------- */
// Each is a body (a box of a thing, with a band round it), wings of solar panel (one of them snapped and hanging), a dish, a boom; it all
// sits a long way out past one of the holes in the roof, on the line from the arena through the hole, so that from the arena you see it
// framed by the torn edge. They are big (hundreds of metres, sized to the distance) so they read from 10 km off: a guess at what reads well.
const R = mulberry32(1337);
const wrecks = [];
const EYEH = new V3(H0.x, 1.7, H0.z);
function wreck(at, s, seed) {
  const g = new THREE.Group(); g.position.copy(at); root.add(g);
  const body = [], pan = [];
  const bx = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, list = body) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateX(rx); b.rotateY(ry); b.rotateZ(rz); b.translate(x, y, z); list.push(b); };
  bx(s, s * 0.8, s * 1.3, 0, 0, 0);
  bx(s * 1.08, s * 0.12, s * 1.38, 0, s * 0.15, 0);                                       // a band round it
  bx(s * 0.08, s * 0.08, s * 1.9, s * 0.1, -s * 0.2, -s * 1.3, 0.2, 0, 0);                // a boom, bent
  bx(s * 0.4, s * 0.25, s * 0.4, s * 0.1, -s * 0.25, -s * 2.2, 0.5, 0.3, 0);              // and what was on the end of it
  const cone = new THREE.CylinderGeometry(s * 0.75, s * 0.06, s * 0.28, 24, 1, true); cone.rotateZ(Math.PI / 2 + 0.5); cone.rotateY(0.4); cone.translate(-s * 0.2, s * 0.75, s * 0.3); body.push(cone);
  // the wings: one whole, out to the right; the other snapped off half way and hanging down
  bx(s * 3.4, s * 0.03, s * 0.95, s * 2.3, 0, 0, 0, 0, 0.04, pan);
  bx(s * 1.6, s * 0.03, s * 0.95, -s * 1.35, 0, 0, 0, 0, 0, pan);
  bx(s * 1.8, s * 0.03, s * 0.95, -s * 2.35, -s * 0.85, s * 0.2, 0.3, 0.2, 1.05, pan);
  bx(s * 0.6, s * 0.03, s * 0.5, -s * 3.4, -s * 2.0, s * 0.9, 1.2, 0.5, 0.7, pan);         // a piece of it, come loose
  const ok = (arr) => mergeGeometries(arr.map((q) => q.index ? q.toNonIndexed() : q));
  const mb = new THREE.Mesh(ok(body), mat(12, [seed, seed * 1.7, seed * 2.3], 'w' + (seed % 4))); mb.frustumCulled = false; g.add(mb);
  const mp = new THREE.Mesh(ok(pan), mat(13, [seed, 0, 0], 'p' + (seed % 3))); mp.frustumCulled = false; g.add(mp);
  g.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28);
  // the fires on it, and the smoke going off it (pointing away from the Earth: in a plane like this the fire has somewhere to go)
  const E = [], S = [], E2 = [], S2 = [];
  const spots = [[0, 0, 0], [-s * 1.35, 0, 0], [s * 0.1, -s * 0.25, -s * 2.2], [s * 0.3, s * 0.4, s * 0.5]];
  for (let k = 0; k < spots.length; k++) {
    const sp = spots[k], n = k === 0 ? 70 : 40;
    for (let i = 0; i < n; i++) { E.push(sp[0] + (R() - 0.5) * s * 0.5, sp[1] + (R() - 0.5) * s * 0.4, sp[2] + (R() - 0.5) * s * 0.5); S.push(R(), s * (0.55 + R() * 0.6), 0.25 + R() * 0.3, 0); }
    if (k < 2) for (let i = 0; i < 26; i++) { E2.push(sp[0], sp[1], sp[2]); S2.push(R(), s * (0.6 + R() * 0.6), 0.05 + R() * 0.04, 0); }
  }
  // the fire is in the wreck's own frame; the wind is in the world's, so it is turned into the wreck's frame
  const wind = new V3(-0.2, 1.0, 0.5).normalize(); const inv = new THREE.Quaternion().setFromEuler(g.rotation).invert();
  const wl = wind.clone().applyQuaternion(inv);
  fx(g, E, S, { wind: wl.clone().multiplyScalar(s * 1.3), jit: s * 0.9, grow: 1.6, bright: 1.6 });
  fx(g, E2, S2, { wind: wl.clone().multiplyScalar(s * 6.0), jit: s * 2.5, grow: 3.0, smoke: true });
  wrecks.push({ g, spin: new V3((R() - 0.5) * 0.004, (R() - 0.5) * 0.004, (R() - 0.5) * 0.004), drift: new V3((R() - 0.5), (R() - 0.5), (R() - 0.5)).multiplyScalar(s * 0.004) });
  return g;
}
// one (or two) beyond each hole, seen through it from the arena
HOLES.forEach((h, i) => {
  const rp = roofPt(h.a); rp.z = h.z;
  const dir = rp.clone().sub(EYEH);
  for (let j = 0; j < (i < 3 ? 2 : 1); j++) {
    const k = 1.25 + R() * 0.7 + j * 0.5, at = EYEH.clone().addScaledVector(dir, k);
    at.x += (R() - 0.5) * h.ra * 0.5; at.z += (R() - 0.5) * h.rz * 0.5;
    wreck(at, at.distanceTo(EYEH) * (0.036 + R() * 0.022), i * 3 + j + 1);
  }
});
// and two out past the open end, over the burning Earth, seen straight ahead from the arena
wreck(new V3(-1800, 2600, -17000), 460, 21);
wreck(new V3(2900, 5200, -14500), 330, 22);

/* ---------------- the roof's pieces, hanging in the air ---------------- */
// plates torn off the roof, stopped where they were falling, turning slowly; most of them high up under the holes, a few near enough
// to the arena to see their edges glow (none closer than 45 m)
const debris = [];
{
  const geoms = [];
  for (let k = 0; k < 6; k++) { const b = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1); geoms.push(b); }
  const place = (p, w, h, d, seed) => {
    const m = new THREE.Mesh(geoms[seed % geoms.length], mat(12, [seed * 0.37, seed * 0.11, 3.0], 'd' + (seed % 4))); m.scale.set(w, h, d); m.position.copy(p); m.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28); m.frustumCulled = false; root.add(m);
    debris.push({ m, w: new V3((R() - 0.5) * 0.05, (R() - 0.5) * 0.05, (R() - 0.5) * 0.05), y0: p.y, ph: R() * 6.28, amp: Math.min(30, h * 2 + w * 0.05) });
  };
  let seed = 1;
  for (const h of HOLES) {
    const rp = roofPt(h.a); rp.z = h.z;
    for (let i = 0; i < 9; i++) {
      const t = 300 + R() * Math.min(5000, rp.y * 0.8), p = rp.clone(); p.x += SN[0] * t; p.y += SN[1] * t; p.z += (R() - 0.5) * h.rz;
      p.x += (R() - 0.5) * 900; if (p.y < 200) p.y = 200 + R() * 400;
      const w = 60 + R() * 380; place(p, w, 6 + R() * 22, w * (0.3 + R() * 0.7), seed++);
    }
  }
  for (let i = 0; i < 12; i++) {   // near the arena
    const an = R() * Math.PI * 2, d = 45 + R() * 420, p = new V3(H0.x + Math.cos(an) * d, 18 + R() * 160 + d * 0.15, H0.z + Math.sin(an) * d);
    const w = 3 + R() * 26; place(p, w, 0.4 + R() * 1.6, w * (0.3 + R() * 0.7), seed++);
  }
}

/* ---------------- embers ---------------- */
{
  // coming down through the holes, kilometres of them
  const E = [], S = [];
  for (const h of HOLES) { for (let i = 0; i < 260; i++) { const a = h.a + (R() - 0.5) * h.ra * 1.4, z = h.z + (R() - 0.5) * h.rz * 1.4, p = roofPt(a, -100); E.push(p.x, p.y, z); S.push(R(), 4 + R() * 9, 0.006 + R() * 0.006, 0); } }
  fx(root, E, S, { wind: new V3(SN[0] * 600, -4800, 300), jit: 900, grow: 0.2, bright: 2.2 });
  // and close by: small ones, falling past you
  const E2 = [], S2 = [];
  for (let i = 0; i < 420; i++) { const an = R() * Math.PI * 2, d = Math.sqrt(R()) * 90; E2.push(H0.x + Math.cos(an) * d, 26 + R() * 30, H0.z + Math.sin(an) * d); S2.push(R(), 0.05 + R() * 0.12, 0.05 + R() * 0.05, 0); }
  fx(root, E2, S2, { wind: new V3(6, -46, 3), jit: 14, grow: 0.2, bright: 2.5 });
}

/* ---------------- lights, for the boss page's own things ---------------- */
{
  const key = new THREE.DirectionalLight(new THREE.Color(1.0, 0.22, 0.10), 1.6); key.position.set(0.079 * 100, -0.1186 * 100, -0.9898 * 100).add(H0); key.target.position.copy(H0); root.add(key, key.target);
  const fill = new THREE.DirectionalLight(new THREE.Color(1.0, 0.45, 0.15), 0.5); fill.position.set(-SN[0] * 100, -SN[1] * 100, 0).add(H0); fill.target.position.copy(H0); root.add(fill, fill.target);
  root.add(new THREE.HemisphereLight(new THREE.Color(0.30, 0.06, 0.04), new THREE.Color(0.10, 0.03, 0.03), 0.6));
}

/* ---------------- the plane's clock, and its handle ---------------- */
const _cam = new V3();
let far0 = null, near0 = null;
function tick(dt) {
  dt = Math.max(0, Math.min(dt || 0, 0.1));
  uTime.value += dt;
  root.updateMatrixWorld(); uToHall.value.copy(root.matrixWorld).invert();
  T.camera.getWorldPosition(_cam); uCam.value.copy(_cam).applyMatrix4(uToHall.value);
  if (blinkMat) blinkMat.opacity = 0.15 + 0.85 * (Math.sin(uTime.value * Math.PI * 0.9) > 0.2 ? 1 : 0);
  for (const w of wrecks) { w.g.rotation.x += w.spin.x * dt; w.g.rotation.y += w.spin.y * dt; w.g.rotation.z += w.spin.z * dt; w.g.position.addScaledVector(w.drift, dt); }
  for (const d of debris) { d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt; d.m.position.y = d.y0 + Math.sin(uTime.value * 0.15 + d.ph) * d.amp; }
  if (MIRROR) renderMirror();
}
return {
  root, floorY: 0, radius: RADIUS,
  canStand: (x, z) => Math.hypot(x, z) <= RADIUS,   // the floor itself is whole: the whole disc is solid
  spawn: { x: 0, z: 12, yaw: 0 },                   // facing -z: the open end, and the Earth on fire below it
  background: new THREE.Color(0x000000), fog: null,
  tick,
  enter() { far0 = T.camera.far; near0 = T.camera.near; T.camera.far = Math.max(T.camera.far, 60000); T.camera.updateProjectionMatrix(); uTime.value = 0; tick(0); },
  exit() { if (far0 !== null) { T.camera.far = far0; T.camera.near = near0; T.camera.updateProjectionMatrix(); } },
  dispose() {
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (refl) refl.dispose(); quad.dispose();
  },
  // for testing: the hall's own coordinates of the arena, and the holes
  _debug: { H0, HOLES, uTime },
};
}
