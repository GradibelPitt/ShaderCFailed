// The level-select hall as a plane of the final boss (选关大厅位面): the boss throws you out of the fight and you land on the grass
// before the great white screen, exactly as the hall is (js/hub.js: the same sky, the same field, the same screen with its lines).
// For a moment nothing is wrong. Then, off to one side, the sky cracks: a jagged split with lit edges, growing, hairline cracks running
// out from it, and behind it not space but the red lamps of the thing that threw you here. The red comes out of the crack and across the
// sky, slowly, until the whole of it is the colour of blood and the grass is dark under it; and on the screen the places you could go
// turn, one line after another, into ERROR.
//
// A module for the boss page (js/finalboss.js), on the same contract as js/bossplane_moon.js and js/bossplane_pool.js:
//   import { buildPlane } from './bossplane_hub.js';
//   const plane = buildPlane({ THREE, scene, camera, renderer, time, onEvent });   // onEvent('lightning') when the sky cracks
//   scene.add(plane.root); plane.enter();  ...each frame: plane.tick(dt, t)...  plane.exit(); scene.remove(plane.root); plane.dispose();
// It returns { root, floorY: 0, radius, canStand(x, z), spawn: { x, z, yaw }, background, fog: null, tick, enter, exit, dispose, phase, glitch }.
// The sky and the field are one full-screen shader (the hall's own, js/hub.js FS_HUB, brought over), drawn first and behind everything;
// an unseen sheet at the ground keeps what sinks into the floor hidden; the screen is a real slab. All of it runs on dt (dt = 0: stopped).
// Timeline (seconds after enter): 0-2.5 the hall as it was; 2.5 the crack snaps open, then goes on opening for most of a minute;
// 4-55 the red spreads from it across the sky and down onto the grass; from 9 on, a line of the screen every 5 s turns to ERROR.
// The breach (story plan 2026-12-08): the hall is one of the three places the player broke open in the dream, so under the lines the
// screen carries one more, in grey: BLACK TOWER. It never turns to ERROR; every few seconds the KERNEL tries to patch it over (PATCHING)
// and it springs back. The anchors are those patches: plane.patchBroken(left, total), called by the boss page as each anchor breaks,
// gives the lines back one by one, and when the last anchor goes, BLACK TOWER lights up white.
'use strict';
import * as THREE from 'three';

const SW = 8, SH = 9, ST = 0.2;      // the screen: half its width, its height, half its thickness (as in js/hub.js)
const SZ = -15;                       // it stands this far ahead of the middle of the arena, facing you (+z)
const T_CRACK = 2.5, T_RED0 = 2.5, T_RED1 = 16, T_ROW0 = 9, T_ROWGAP = 5;   // the sky goes red from the crack on, full in about 14 s (was 4 to 55 s: the user wanted it sooner and faster)

const VS = `varying vec3 vDir; uniform mat4 uPI, uCW;
void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); vec4 v = uPI * vec4(position.xy, 1.0, 1.0); vDir = mat3(uCW) * (v.xyz / v.w); }`;
const FS = `precision highp float;
varying vec3 vDir;
uniform vec3 uEye; uniform float uTime, uRed, uCrack, uGain, uSnap;
uniform vec3 uCD, uCA;                              // the crack: the middle of it in the sky, and the way it runs
const vec3 SUN = vec3(-0.699, 0.619, -0.359);
const vec3 BOX = vec3(${SW}.0, ${SH / 2}, ${ST});
const float SZ = ${SZ}.0;
const float GH = 0.17;
const vec3 G0 = vec3(0.035, 0.125, 0.020), G1 = vec3(0.130, 0.350, 0.055), G2 = vec3(0.350, 0.570, 0.120);
const vec3 HAZE = vec3(0.60, 0.80, 0.66);
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
vec3 finalize(vec3 c){ ivec2 i = ivec2(gl_FragCoord.xy) & 3; float b = (BAYER[i.y * 4 + i.x] + 0.5) / 16.0;
  vec3 q = floor(sqrt(clamp(c, 0.0, 1.0)) * 31.0 + b) / 31.0; return q * q; }
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
float fbm(vec2 p, float per){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p, per); p = p * 2.0 + vec2(17.0, 9.0); per *= 2.0; a *= 0.5; } return s; }
// a line with corners in it: straight between knots, each knot thrown off the line by its own amount
float zig(float u, float f, float seed){ float x = u * f, i = floor(x); return mix(h1(vec2(i, seed)), h1(vec2(i + 1.0, seed)), fract(x)) - 0.5; }
vec4 bank(vec2 uv, float per, float thr, float side){
  float d = fbm(uv, per), d2 = fbm(uv + vec2(side * 0.09, 0.12), per), cov = smoothstep(thr, thr + 0.055, d);
  float lit = clamp(0.74 - (d2 - d) * 6.5 - 0.22 * smoothstep(thr + 0.10, thr + 0.30, d), 0.0, 1.0);
  return vec4(vec3(lit), cov);
}
// how far the red has come at this part of the sky: it spreads out from the crack
float redAt(vec3 rd){ float ang = acos(clamp(dot(rd, uCD), -1.0, 1.0)) / 3.14159; return clamp((uRed * 1.45 - ang) / 0.42, 0.0, 1.0); }
// the crack: x how deep inside it (0 outside .. 1 well in), y the glow of its edge, z hairline cracks round it
vec3 crack(vec3 rd){
  if (uCrack <= 0.0) return vec3(0.0);
  vec3 cb = normalize(cross(uCD, uCA)); float w = dot(rd, uCD); if (w < 0.15) return vec3(0.0);
  float u = dot(rd, uCA) / w, v = dot(rd, cb) / w;                       // flat coordinates on the sky round the middle of the crack
  float L = 0.16 + 0.95 * uCrack, best = 1e3;
  // the main split
  { float z = zig(u, 7.0, 3.0) * 0.20 + zig(u, 23.0, 5.0) * 0.045, k = clamp(1.0 - (u * u) / (L * L), 0.0, 1.0);
    float wd = (0.012 + 0.085 * uCrack) * pow(k, 0.7) * (0.75 + 0.5 * h1(vec2(floor(u * 23.0), 9.0)));
    if (abs(u) < L) best = min(best, abs(v - z) - wd); }
  // branches off it
  for (int k = 0; k < 5; k++) { float fk = float(k), u0 = (h1(vec2(fk, 11.0)) - 0.5) * 1.5 * L, grown = clamp((uCrack - 0.12 - 0.13 * fk) / 0.35, 0.0, 1.0); if (grown <= 0.0) continue;
    float z0 = zig(u0, 7.0, 3.0) * 0.20 + zig(u0, 23.0, 5.0) * 0.045, a = (h1(vec2(fk, 17.0)) < 0.5 ? 1.0 : -1.0) * (0.7 + 0.7 * h1(vec2(fk, 23.0)));
    vec2 d = vec2(cos(a), sin(a)) * vec2(u0 < 0.0 ? -1.0 : 1.0, 1.0), q = vec2(u - u0, v - z0); float s = dot(q, d), n = dot(q, vec2(-d.y, d.x)), bl = (0.18 + 0.30 * h1(vec2(fk, 29.0))) * grown;
    if (s > 0.0 && s < bl) { float zz = zig(s, 19.0, 31.0 + fk) * 0.05 * smoothstep(0.0, 0.05, s), wd = (0.004 + 0.022 * uCrack) * (1.0 - s / bl); best = min(best, abs(n - zz) - wd); } }
  float inside = smoothstep(0.0, -0.010, best), edge = exp(-abs(best) / 0.007) + 0.10 * exp(-max(best, 0.0) / 0.07);
  // hairlines: a web of fine cracks in the sky near it
  float nr = exp(-max(best, 0.0) / (0.10 + 0.35 * uCrack)) * smoothstep(0.05, 0.4, uCrack);
  vec2 hp = vec2(u, v) * 9.0; float ridge = abs(vn(hp, 64.0) + 0.5 * vn(hp * 2.3 + 7.0, 64.0) - 0.75);
  float hair = smoothstep(0.022, 0.004, ridge) * nr * (1.0 - inside);
  return vec3(inside, edge * smoothstep(0.0, 0.03, uCrack), hair);
}
vec3 sky(vec3 rd, float rk){
  float y = max(rd.y, 0.0), sd = max(dot(rd, SUN), 0.0);
  vec3 blue = mix(vec3(0.66, 0.83, 0.87), vec3(0.13, 0.44, 0.72), 1.0 - exp(-y * 2.6));
  vec3 red = mix(vec3(0.62, 0.10, 0.05), vec3(0.11, 0.004, 0.012), 1.0 - exp(-y * 2.2));
  vec3 col = mix(blue, red, rk);
  col += mix(vec3(1.0, 0.90, 0.70), vec3(0.9, 0.12, 0.05), rk) * (0.18 * pow(sd, 6.0) + 0.40 * pow(sd, 48.0) + 2.0 * pow(sd, 900.0)) * (1.0 - 0.6 * rk);
  float az = atan(rd.x, rd.z) / 6.28318, side = sin(atan(SUN.x, SUN.z) - az * 6.28318);
  vec4 c1 = bank(vec2(az * 8.0 + uTime * 0.0013, y * 3.6), 8.0, 0.50 + 0.30 * smoothstep(0.30, 0.80, y), side);
  vec4 c2 = bank(vec2(az * 22.0 + uTime * 0.0021 + 5.0, y * 11.0 + 3.0), 22.0, 0.53 + 0.50 * smoothstep(0.10, 0.30, y), side);
  // clouds: white and grey under the blue; under the red, dark, lit from below like smoke over a fire
  vec3 lo = mix(vec3(0.50, 0.61, 0.67), vec3(0.07, 0.008, 0.012), rk), hi = mix(vec3(0.99, 0.965, 0.87), vec3(0.50, 0.07, 0.035), rk), hzc = mix(vec3(0.82, 0.90, 0.90), vec3(0.45, 0.06, 0.03), rk);
  float hz = smoothstep(0.0, 0.10, y);
  col = mix(col, mix(hzc, mix(lo, hi, c2.r), 0.25 + 0.60 * hz), c2.a * (0.50 + 0.40 * hz));
  col = mix(col, mix(hzc, mix(lo, hi, c1.r), 0.45 + 0.55 * hz), c1.a * (0.65 + 0.35 * hz));
  return col;
}
vec3 field(vec3 ro, vec3 rd, float t, float rk){
  vec2 p = ro.xz + rd.xz * t;
  float w = vn(p / 16.0 + uTime * vec2(0.10, 0.04), 24.0) * 0.6 + vn(p / 4.0 + uTime * vec2(0.33, 0.13), 96.0) * 0.4;
  float m = vn(p / 64.0, 6.0) * 0.55 + vn(p / 16.0 + 3.7, 24.0) * 0.45;
  float nearK = 1.0 - smoothstep(3.5, 10.0, t), midK = 1.0 - smoothstep(20.0, 80.0, t);
  float tf = mix(0.5, vn(p, 384.0) * 0.55 + vn(p * 4.0, 1536.0) * 0.45, midK);
  float tone = 0.34 + 0.26 * m + 0.24 * (w - 0.5), lum = 0.76 + 0.48 * tf;
  vec3 c = mix(G1, G2, tone) * lum;
  if (nearK > 0.001) {
    vec3 nc = mix(G0, G1, 0.80) * lum;
    vec2 lean = vec2(0.83, 0.56) * (0.15 + 0.95 * w) * GH;
    for (int k = 0; k < 12; k++) {
      float h = 1.0 - float(k) / 12.0, tl = (GH * h - ro.y) / rd.y;
      vec2 g = ro.xz + rd.xz * tl - lean * h * h, q = vec2(0.6 * g.x - 0.8 * g.y, 0.8 * g.x + 0.6 * g.y) * 62.5, id = floor(q), r = h2(mod(id, 4800.0)), r2 = h2(mod(id, 4800.0) + 71.3);
      float bh = 0.40 + 0.60 * r.x; if (h > bh) continue;
      vec2 f = fract(q) - 0.5 - (r2 - 0.5) * 0.55; float a = r.y * 6.2832, ca = cos(a), sa = sin(a); vec2 e = vec2(ca * f.x + sa * f.y, (ca * f.y - sa * f.x) * 2.2);
      float rad = 0.44 * (1.0 - h / bh) + 0.07;
      if (dot(e, e) < rad * rad) {
        vec3 tip = mix(G1, G2, tone + 0.34 * (r.x - 0.35)); tip = mix(tip, vec3(0.47, 0.53, 0.16), step(0.92, r.y) * 0.5);
        nc = mix(mix(G0, G1, 0.8), tip, smoothstep(0.0, 0.7, h / bh)) * (0.80 + 0.30 * h) * lum; break; }
    }
    c = mix(c, nc, nearK);
  }
  // the screen's long shadow over the grass, and its light on what is right before it
  float pz = p.y - SZ, ts = -pz / SUN.z; vec2 sp = vec2(p.x + SUN.x * ts, SUN.y * ts);
  float pen = 0.05 + 0.04 * ts, sh = ts > 0.0 ? 1.0 - smoothstep(-pen, pen, max(abs(sp.x) - BOX.x, sp.y - 2.0 * BOX.y)) : 0.0;
  c *= mix(vec3(1.0), vec3(0.46, 0.55, 0.68), sh * (1.0 - 0.7 * rk));
  float glow = pz > BOX.z ? exp(-(pz - BOX.z) / 6.5) * (1.0 - smoothstep(BOX.x - 1.0, BOX.x + 7.0, abs(p.x))) : 0.0;
  c = mix(c, c * 1.5 + vec3(0.05, 0.06, 0.05), 0.5 * glow);
  c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.5, max(abs(p.x) - BOX.x, abs(pz) - BOX.z)));
  float cl = vn(p / 96.0 + uTime * vec2(0.012, 0.004), 4.0) * 0.6 + vn(p / 32.0 + uTime * vec2(0.03, 0.01), 12.0) * 0.4;
  c *= mix(1.0, 0.80, smoothstep(0.48, 0.66, cl));
  // under the red sky: the green goes out of it, dark, a dull red where the light of the crack reaches
  float gl = dot(c, vec3(0.3, 0.6, 0.1));
  vec3 dead = vec3(0.30, 0.035, 0.025) * gl * 1.5 + vec3(0.02, 0.0, 0.0);
  dead += vec3(0.30, 0.02, 0.01) * gl * max(dot(normalize(vec3(p.x, 0.0, p.y) - vec3(ro.x, 0.0, ro.z) + 1e-4), normalize(vec3(uCD.x, 0.0, uCD.z))), 0.0) * (0.3 + 0.7 * exp(-t * 0.01));
  c = mix(c, dead, rk);
  return mix(c, mix(HAZE, vec3(0.42, 0.06, 0.035), rk), 0.55 * (1.0 - exp(-t * 0.0045)));
}
void main(){
  vec3 rd = normalize(vDir), ro = uEye;
  float rk = redAt(rd), rkG = smoothstep(0.08, 0.95, uRed);
  vec3 col = sky(rd, rk);
  vec3 ck = rd.y > -0.01 ? crack(rd) : vec3(0.0);
  float e = fwidth(rd.y) + 1e-6, gk = clamp(0.5 - rd.y / e, 0.0, 1.0);
  if (gk > 0.0) { float tg = min(-ro.y / min(rd.y, -2e-5), 6e4); col = mix(col, field(ro, rd, tg, rkG), gk); ck *= 1.0 - gk; }
  // through the crack: black, and far in it rows of red lamps going on and off
  vec3 extra = vec3(0.0);
  if (ck.x > 0.0 || ck.y > 0.0 || ck.z > 0.0) {
    vec3 cb = normalize(cross(uCD, uCA)); float w = max(dot(rd, uCD), 0.15); vec2 g = vec2(dot(rd, uCA), dot(rd, cb)) / w * 46.0, ci = floor(g), cf = fract(g);
    float lamp = step(0.14, cf.x) * step(cf.x, 0.86) * step(0.14, cf.y) * step(cf.y, 0.86), hh = h1(ci), on = h1(ci * 1.7 + floor(uTime * (0.3 + 0.9 * hh) + hh * 10.0));
    float pt = h1(floor(g / 4.0) + floor(uTime * 0.25));
    vec3 inside = vec3(0.012, 0.0, 0.002) + vec3(1.0, 0.05, 0.03) * lamp * mix(0.04, 1.0, smoothstep(0.35, 0.75, on)) * (0.25 + 0.9 * pt) * 0.75;
    col = mix(col, inside, ck.x);
    col = mix(col, vec3(0.05, 0.0, 0.0), ck.z * 0.85);                                              // hairlines: dark
    extra = vec3(1.0, 0.10, 0.05) * (ck.y * (0.55 + 1.4 * uSnap) + ck.z * 0.12) + vec3(1.0, 0.55, 0.40) * ck.y * ck.y * ck.y * (0.35 + 2.0 * uSnap);
  }
  vec3 q = finalize(col);
  gl_FragColor = vec4((pow(q, vec3(2.2)) + extra) * uGain, 1.0);
}`;

export function buildPlane(T, opts = {}) {
  const root = new THREE.Group(); root.name = 'bossplane_hub';
  const camera = T.camera, onEvent = T.onEvent || (() => {});
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const keepers = []; const keep = (o) => { keepers.push(o); return o; };
  // the crack opens to the left of the screen as you face it, well up the sky; it runs slanting, low at the far end
  const CD = new THREE.Vector3(-0.80, 0.52, -0.42).normalize(), CA = new THREE.Vector3(-0.35, -0.30, -0.89); CA.addScaledVector(CD, -CA.dot(CD)).normalize();
  const U = { uEye: { value: camera ? camera.position : new THREE.Vector3(0, 1.62, 9) }, uTime: { value: 0 }, uRed: { value: 0 }, uCrack: { value: 0 }, uSnap: { value: 0 }, uGain: { value: 1.5 },
    uCD: { value: CD }, uCA: { value: CA }, uPI: { value: camera ? camera.projectionMatrixInverse : new THREE.Matrix4() }, uCW: { value: camera ? camera.matrixWorld : new THREE.Matrix4() } };
  const bg = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false })));
  bg.frustumCulled = false; bg.renderOrder = -10000; root.add(bg);
  // the ground, unseen: so that what goes into the floor (a spike's point) is hidden by it
  const gnd = new THREE.Mesh(keep(new THREE.PlaneGeometry(6000, 6000)), keep(new THREE.MeshBasicMaterial({ colorWrite: false }))); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -0.06; gnd.renderOrder = -9999; gnd.frustumCulled = false; root.add(gnd);

  /* ---------- the screen ---------- */
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 576;
  const tex = keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = T.renderer ? Math.min(8, T.renderer.capabilities.getMaxAnisotropy()) : 4;
  const faceMat = keep(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.3, 1.3, 1.3) }));
  const sideMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.64, 0.68) })), backMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.40, 0.42, 0.46) }));
  const slab = new THREE.Mesh(keep(new THREE.BoxGeometry(SW * 2, SH, ST * 2)), [sideMat, sideMat, sideMat, sideMat, faceMat, backMat]); slab.position.set(0, SH / 2, SZ); root.add(slab);
  // its lines: the three that are always there, then the places this save has been (as in js/hub.js), five at most
  const BASE = ['POOL', 'CHECKERED ROOM', 'LADDER'], LATER = [['BOUNCE HOUSE', 'bounce'], ['STORE', 'store'], ['RIVER', 'river'], ['MOON STATION', 'moon'], ['MIRROR POOL', 'mirror']];
  let rows = [];
  function readRows() {
    let v = [], all = false; try { if (window.SCF_SAVE) { const g = window.SCF_SAVE.get('visited'); if (Array.isArray(g)) v = g; all = !!window.SCF_SAVE.get('allLevels'); } } catch (e) {}
    rows = BASE.concat(LATER.filter((r) => all || v.includes(r[1])).map((r) => r[0])).slice(0, 5).map((label) => ({ label, shown: label, err: false, flip: -1 }));
    rows.push({ label: 'BLACK TOWER', shown: 'BLACK TOWER', err: false, flip: -1, breach: true });
  }
  const plain = () => rows.filter((r) => !r.breach), breachRow = () => rows.find((r) => r.breach);
  let healTarget = 0, freed = false, patchT = 0, patchK = -1;
  function scramble(from, to, k) { let s = ''; const n = Math.round(from.length + (to.length - from.length) * k);
    for (let i = 0; i < n; i++) s += Math.random() < k ? (to[i] || ' ') : JUNK[Math.floor(Math.random() * JUNK.length)]; return s; }
  const FACE = 'px "VT323","Courier New",ui-monospace,monospace', JUNK = 'ERROR#%&01?/\\_';
  let cursor = -1, invert = false;
  function paint() {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, n = rows.length, gap = Math.min(0.26, 0.84 / n), rowH = gap * 0.77;
    g.fillStyle = invert ? '#000' : '#fff'; g.fillRect(0, 0, W, H);
    g.font = '100' + FACE; const wide = Math.max(...rows.map((r) => g.measureText(r.label).width), g.measureText('ERROR').width) || 1;
    g.font = Math.round(Math.min(H * 0.27 * rowH / 0.2, 100 * (0.86 - 0.08) * W / wide)) + FACE; g.textAlign = 'center'; g.textBaseline = 'middle';
    rows.forEach((r, i) => { const y = (0.5 + (i - (n - 1) / 2) * gap) * H, on = (cursor === i) !== invert;
      if (cursor === i) { g.fillStyle = invert ? '#fff' : '#000'; g.fillRect(0.07 * W, y - rowH * H / 2, 0.86 * W, rowH * H); }
      g.fillStyle = r.breach && !freed && cursor !== i ? (invert ? '#5a5a5a' : '#a3a3a3') : on ? '#fff' : '#000'; g.fillText(r.shown, W / 2, y + H * 0.008); });
    tex.needsUpdate = true;
  }
  // the hall's pixel type (js/hub.js has it from its page); fetched here by hand so that being offline is silent: the screen then keeps the fallback face
  try { const have = document.querySelector('link[href*="VT323"]');
    (have ? Promise.resolve() : fetch('https://fonts.googleapis.com/css2?family=VT323&display=swap').then((r) => r.ok ? r.text() : Promise.reject()).then((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }))
      .then(() => document.fonts.load('112px "VT323"')).then(() => paint()).catch(() => {}); } catch (e) {}

  /* ---------- light for the boss page's own things (the anchors, the drones, what falls) ---------- */
  const hemi = new THREE.HemisphereLight(0xa8c8ea, 0x3d6a2a, 1.3), sun = new THREE.DirectionalLight(0xfff0d0, 2.2); sun.position.set(-0.699, 0.619, -0.359).multiplyScalar(100); root.add(hemi, sun, sun.target);
  const crackLight = new THREE.DirectionalLight(0xff2a14, 0); crackLight.position.copy(CD).multiplyScalar(100); root.add(crackLight, crackLight.target);
  const C = (r, g, b) => new THREE.Color(r, g, b);
  const H0 = [C(0.66, 0.78, 0.92), C(0.24, 0.42, 0.16)], H1 = [C(0.42, 0.05, 0.035), C(0.10, 0.012, 0.01)], S0 = C(1.0, 0.94, 0.82), S1 = C(0.75, 0.14, 0.07);
  const F0 = C(1.3, 1.3, 1.3), F1 = C(1.3, 0.56, 0.50);

  let t = 0, running = false, cracked = false, snap = 0, glitchK = 0, paintT = 0, far0 = 0;
  function reset() { t = 0; cracked = false; snap = 0; glitchK = 0; cursor = -1; invert = false; healTarget = 0; freed = false; patchT = 0; patchK = -1; readRows(); paint(); apply(); }
  function apply() {
    const red = sstep(T_RED0, T_RED1, t), cr = t < T_CRACK ? 0 : 0.30 * sstep(T_CRACK, T_CRACK + 0.35, t) + 0.70 * sstep(T_CRACK + 0.35, T_CRACK + 42, t);
    U.uRed.value = red; U.uCrack.value = cr; U.uSnap.value = snap;
    const rk = sstep(0.08, 0.95, red);
    hemi.color.copy(H0[0]).lerp(H1[0], rk); hemi.groundColor.copy(H0[1]).lerp(H1[1], rk); sun.color.copy(S0).lerp(S1, rk); sun.intensity = 2.2 - 1.3 * rk;
    crackLight.intensity = cr * (1.2 + 1.6 * rk) + snap * 3;
    faceMat.color.copy(F0).lerp(F1, rk * 0.8).multiplyScalar(1 + snap * 0.6 * (Math.random() - 0.3));
    sideMat.color.setRGB(0.62, 0.64, 0.68).lerp(C(0.30, 0.06, 0.05), rk); backMat.color.setRGB(0.40, 0.42, 0.46).lerp(C(0.16, 0.03, 0.03), rk);
  }
  function tick(dt, time) {
    if (!running) return;
    t += dt; U.uTime.value += dt; snap = Math.max(0, snap - dt * 1.4); glitchK = Math.max(0, glitchK - dt * 1.8);
    if (!cracked && t >= T_CRACK) { cracked = true; snap = 1; glitchK = 1; onEvent('lightning'); }
    // the lines turn, one after another: letters scrambling for a moment, then ERROR. When all have, the cursor wanders and the screen stutters
    let dirty = false; paintT -= dt;
    rows.forEach((r, i) => { const at = T_ROW0 + i * T_ROWGAP;
      if (r.breach || r.healed) return;
      if (!r.err && t >= at) { if (r.flip < 0) { r.flip = 0; glitchK = Math.max(glitchK, 0.55); snap = Math.max(snap, 0.3); }
        r.flip += dt; if (r.flip >= 0.9) { r.err = true; r.shown = 'ERROR'; cursor = i; dirty = true; }
        else if (paintT <= 0) { let s = ''; const n = Math.round(r.label.length + (5 - r.label.length) * (r.flip / 0.9)); for (let k = 0; k < n; k++) s += Math.random() < r.flip / 0.9 ? 'ERROR'[k % 5] : JUNK[Math.floor(Math.random() * JUNK.length)]; r.shown = s; cursor = i; dirty = true; } } });
    // a patch broken: the lines it held come back, scrambling from ERROR to their own names (the most recent ERROR first)
    if (dt > 0) { const pl = plain(); let healed = pl.filter((r) => r.healed).length;
      while (healed < healTarget) { const r = pl.filter((x) => !x.healed && x.err).pop() || pl.find((x) => !x.healed); if (!r) break; r.healed = true; r.heal = r.err ? 0 : 0.6; healed++; glitchK = Math.max(glitchK, 0.4); snap = Math.max(snap, 0.35); }
      pl.forEach((r) => { if (r.healed && r.heal !== undefined && r.heal < 0.6) { r.heal += dt; const i = rows.indexOf(r); cursor = i;
        if (r.heal >= 0.6) { r.err = false; r.shown = r.label; cursor = -1; } else if (paintT <= 0) r.shown = scramble('ERROR', r.label, r.heal / 0.6); dirty = true; } }); }
    // the breach line: the KERNEL keeps trying to paint over it and cannot; once every anchor is gone it stays lit
    const br = breachRow();
    if (br && dt > 0) { const bi = rows.indexOf(br);
      if (freed) { if (cursor !== bi) { cursor = bi; br.shown = br.label; dirty = true; } }
      else if (t >= T_ROW0) { patchT += dt;
        if (patchK < 0 && patchT >= 4.2) { patchK = 0; patchT = 0; glitchK = Math.max(glitchK, 0.3); }
        if (patchK >= 0) { patchK += dt;
          if (patchK < 0.6) { if (paintT <= 0) { br.shown = scramble(br.label, 'PATCHING', patchK / 0.6); dirty = true; } }
          else if (patchK < 1.2) { if (br.shown !== 'PATCHING') { br.shown = 'PATCHING'; dirty = true; } }
          else { br.shown = br.label; patchK = -1; patchT = 0; snap = Math.max(snap, 0.45); glitchK = Math.max(glitchK, 0.5); dirty = true; } } } }
    const pl0 = plain();
    if (!freed && pl0.length && pl0.every((r) => r.err && !r.healed) && paintT <= 0 && dt > 0) { if (Math.random() < 0.5) { cursor = Math.floor(Math.random() * rows.length); dirty = true; } const inv = Math.random() < 0.06; if (inv !== invert) { invert = inv; dirty = true; if (inv) glitchK = Math.max(glitchK, 0.25); } }
    if (freed && invert) { invert = false; dirty = true; }
    if (dirty || paintT <= 0) { if (dirty) paint(); paintT = 0.09; }
    apply();
  }
  const blocked = (x, z) => Math.abs(x) < SW + 0.5 && Math.abs(z - SZ) < ST + 0.6;
  readRows(); paint(); apply();
  return {
    root, floorY: 0, radius: 26, spawn: { x: 0, z: 9, yaw: 0 }, background: new THREE.Color(0x000000), fog: null,
    canStand: (x, z) => !blocked(x, z),
    tick,
    enter(o) { running = true; reset(); if (o && o.at) { t = o.at; cracked = t >= T_CRACK; rows.forEach((r, i) => { if (!r.breach && t >= T_ROW0 + i * T_ROWGAP + 0.9) { r.err = true; r.shown = 'ERROR'; r.flip = 1; } }); paint(); apply(); } if (camera) { far0 = camera.far; } },
    exit() { running = false; },
    // called by the boss page each time an anchor breaks (left: how many still stand, total: how many there were)
    patchBroken(left, total) { const n = plain().length; if (!total) return; healTarget = Math.min(n, Math.round(n * (total - left) / total));
      if (left <= 0 && !freed) { freed = true; healTarget = n; snap = 1; glitchK = 0.8; const br = breachRow(); if (br) br.shown = br.label; paint(); } },
    dispose() { for (const k of keepers) if (k.dispose) k.dispose(); },
    phase: () => (t < T_CRACK ? 'calm' : U.uRed.value < 0.98 ? 'tearing' : 'open'),
    glitch: () => glitchK * 0.6,
  };
}
