// The final boss's arena, phase 1 (js/finalboss.js builds it: buildArena). A dark plain level with a black hole's accretion disk.
// You stand on dark, unlit stone that runs out flat to the horizon in every direction. The plain lies in the plane of a black hole's
// accretion disk, far away: the disk is a burning line on the horizon (yellow at the hot inner edge, through orange to deep orange), the
// hole's shadow stands up out of it like a distant wall, and the far side of the disk, bent by gravity, arches over the top of it.
// A few dead stations drift above, for scale. Nothing ends: walk anywhere.
// The black hole is ray traced per pixel: each view ray is bent along a Schwarzschild geodesic (the photon orbit equation
// u'' = -u (1 - 1.5 u^2), stepped with leapfrog) until it falls in, crosses the disk, or escapes to the stars. That integration, the
// adaptive step and the disk's Doppler factor are adapted from Otto Seiskari's "black-hole" (https://github.com/oseiskar/black-hole),
// MIT licensed, Copyright (c) 2015 Otto Seiskari. The disk's look (procedural fire and filaments), the stars, the colours, and the
// mapping into the game's sky are this file's own.
// No boundaries: the floor follows the camera wherever it goes (ARENA.BOUNDLESS); ARENA.R is only how far out the boss's attacks reach.
// API (the same as before): ARENA, ld(m), normalFromHeight(canvas, k), makeEnv(renderer), buildArena(scene, env, opts) ->
// { root, U, screens, keyLight, rimLight, lights, floor, sky, storm, onThunder, enableShadows(renderer), tick(dt, t, stage) }.
// opts: { steps (ray steps for the black hole, default 110), shadow (the key light's shadow map, default 2048) }.
// tick: all motion from t (the world's time), so a time stop (t held) holds the disk still; stage 1 = phase 2 (the disk goes blood red
// and spins faster).
'use strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// log depth: the renderer uses a logarithmic depth buffer; these shaders write it too (no early return in a fragment shader passed here)
export function ld(m) {
  m.vertexShader = '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + m.vertexShader.replace(/}\s*$/, '\n#include <logdepthbuf_vertex>\n}');
  m.fragmentShader = '#include <logdepthbuf_pars_fragment>\n' + m.fragmentShader.replace(/}\s*$/, '\n#include <logdepthbuf_fragment>\n}');
  return m;
}
const SM = (o) => ld(new THREE.ShaderMaterial(o));

// a normal map from a height map (a canvas, the height in its red channel): a new canvas texture, the input untouched
export function normalFromHeight(src, strength = 2) {
  const w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), out = g.createImageData(w, h), od = out.data;
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    od[i] = (-dx / l * 0.5 + 0.5) * 255; od[i + 1] = (dy / l * 0.5 + 0.5) * 255; od[i + 2] = (1 / l * 0.5 + 0.5) * 255; od[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// R: how far out the boss's attacks reach (the floor itself has no edge: BOUNDLESS); PILLAR: no-walk radius round the boss's column;
// K: the boss's scale; HUB: where its back cables rise to; SUN: toward the black hole (the key light comes from there)
const EL = 0.0, YAW = -0.62;   // the black hole on the horizon (you stand level with its disk), a little left of straight ahead from the spawn so the boss does not hide it
export const ARENA = { R: 34, RAIL: 34.6, PILLAR: 7.8, K: 2.3, HUB: new V3(0, 86, 0), SUN: new V3(Math.sin(YAW) * Math.cos(EL), Math.sin(EL), -Math.cos(YAW) * Math.cos(EL)), BOUNDLESS: true, CORE: Infinity, TOP: 0 };
// post settings the arena is tuned for (finalboss reads them): a high bloom threshold so only the photon ring's core and real hot spots glow,
// not the whole floor (light pollution); exposure a little lower.
ARENA.POST = { exposure: 0.85, bloom: { strength: 0.35, radius: 0.3, threshold: 1.4 } };

// the black hole's frame: Schwarzschild radius 1, you DIST from it, a little above its disk, the disk rolled a little
const DIST = 10.0, ABOVE = 0.0035, ROLL = 0.0, DISK_IN = 2.6, DISK_OUT = 8.0;
function bhFrame() {
  const f = ARENA.SUN.clone(), up = new V3(0, 1, 0);
  const u = up.clone().addScaledVector(f, -up.dot(f)).normalize();
  const n = u.clone().multiplyScalar(Math.cos(ABOVE)).addScaledVector(f, -Math.sin(ABOVE)).normalize().applyAxisAngle(f, ROLL);
  const ex = new V3().crossVectors(f, n).normalize(), ey = new V3().crossVectors(n, ex);
  const cam = new V3(-f.dot(ex), -f.dot(ey), -f.dot(n)).multiplyScalar(DIST);
  return { ex, ey, ez: n, cam };
}

export function makeEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), c = document.createElement('canvas'); c.width = 8; c.height = 128;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#05060a'); gr.addColorStop(0.42, '#120a08'); gr.addColorStop(0.5, '#3a1a08'); gr.addColorStop(0.58, '#100806'); gr.addColorStop(1, '#030304');
  x.fillStyle = gr; x.fillRect(0, 0, 8, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  es.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  // the disk: a bright band ahead, for anything shiny to catch
  const disk = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.35), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.2, 0.6), side: THREE.DoubleSide }));
  disk.position.copy(ARENA.SUN).multiplyScalar(4.5); disk.lookAt(0, 0, 0); es.add(disk);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.2, 0.4), side: THREE.DoubleSide }));
  ring.position.copy(disk.position); ring.lookAt(0, 0, 0); es.add(ring);
  const tex = pm.fromScene(es, 0.02).texture; pm.dispose(); return tex;
}

// the black hole, as GLSL: bhWorld(view direction in the world) -> colour
const BH_GLSL = `
uniform float uTime, uStage;
uniform vec3 uCamBH, uEx, uEy, uEz;
const float BH_PI = 3.14159265;
float bh_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bh_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bh_h(i), bh_h(i + vec3(1,0,0)), f.x), mix(bh_h(i + vec3(0,1,0)), bh_h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bh_h(i + vec3(0,0,1)), bh_h(i + vec3(1,0,1)), f.x), mix(bh_h(i + vec3(0,1,1)), bh_h(i + vec3(1,1,1)), f.x), f.y), f.z); }
// the stars and a faint dust behind (in the black hole's frame, after the bending)
vec3 bh_sky(vec3 d){
  vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 180.0 : 420.0; vec3 q = d * sc, id = floor(q), f = fract(q) - 0.5;
    float h = bh_h(id + float(k) * 17.0), on = step(k == 0 ? 0.992 : 0.985, h);
    vec3 off = (vec3(bh_h(id + 3.1), bh_h(id + 5.7), bh_h(id + 9.2)) - 0.5) * 0.6;
    float s = smoothstep(0.22, 0.0, length(f - off)) * on;
    vec3 tint = mix(vec3(1.0, 0.75, 0.5), vec3(0.7, 0.8, 1.0), bh_h(id + 1.3));
    c += tint * s * (k == 0 ? 2.2 : 0.8) * (0.4 + 0.6 * bh_h(id + 7.7));
  }
  float neb = bh_n(d * 3.0) * 0.6 + bh_n(d * 7.0) * 0.4;
  c += mix(vec3(0.012, 0.016, 0.03), vec3(0.03, 0.012, 0.005), bh_n(d * 1.7)) * smoothstep(0.35, 0.9, neb);
  return c;
}
// the disk where a ray crosses it: colour (rgb) and how much it covers (a)
vec4 bh_disk(vec3 p, vec3 rd){
  float r = length(p);
  vec4 res = vec4(0.0);
  if (r > ${DISK_IN.toFixed(2)} && r < ${DISK_OUT.toFixed(2)}) {
    float ang = atan(p.y, p.x), om = 0.9 * pow(r, -1.5) * (1.0 + 0.8 * uStage);
    float a2 = ang - uTime * om;
    vec2 cs = vec2(cos(a2), sin(a2));
    // filaments: fine across the radius, long round the orbit
    float rw = r + 0.2 * (bh_n(vec3(cs * 3.0, r * 0.7 + 21.0)) - 0.5) + 0.06 * (bh_n(vec3(cs * 11.0, r * 2.0 + 5.0)) - 0.5);   // the streaks wander in and out
    // thin threads (ridges of noise), long round the orbit, in bundles that come and go
    float r1 = 1.0 - abs(2.0 * bh_n(vec3(rw * 22.0, cs * 3.5)) - 1.0), r2 = 1.0 - abs(2.0 * bh_n(vec3(rw * 58.0, cs * 8.0 + 4.0)) - 1.0), r3 = 1.0 - abs(2.0 * bh_n(vec3(rw * 140.0, cs * 16.0 + 9.0)) - 1.0);
    float bundle = smoothstep(0.2, 0.8, bh_n(vec3(rw * 3.5, cs * 4.0 + 31.0)));
    float fil = (pow(r1, 7.0) * 0.8 + pow(r2, 9.0) * 0.7 + pow(r3, 10.0) * 0.5) * (0.25 + 0.75 * bundle) + 0.06 * bundle;
    float clump = bh_n(vec3(r * 1.6, cs * 2.2 + 13.0));
    float prof = smoothstep(${DISK_IN.toFixed(2)}, 3.3, r) * (exp(-(r - 3.0) / 4.5) + 0.12 * exp(-(r - 3.0) / 18.0)) * smoothstep(${DISK_OUT.toFixed(2)}, ${(DISK_OUT - 4).toFixed(2)}, r);
    // the colour: yellow at the hot inner edge, orange, deep orange out toward the horizon (phase 2: all of it toward blood red)
    float tr = clamp((r - ${DISK_IN.toFixed(2)}) / 7.0, 0.0, 1.0);
    vec3 cY = mix(vec3(1.0, 0.86, 0.3), vec3(1.0, 0.45, 0.2), uStage), cO = mix(vec3(1.0, 0.36, 0.02), vec3(0.95, 0.12, 0.04), uStage), cD = mix(vec3(0.5, 0.06, 0.0), vec3(0.45, 0.02, 0.01), uStage);
    vec3 col = tr < 0.25 ? mix(cY, cO, tr / 0.25) : mix(cO, cD, (tr - 0.25) / 0.75);
    col = mix(col, cY, fil * 0.25 * (1.0 - tr));
    float I = prof * (0.1 + 2.4 * fil) * (0.5 + 0.9 * clump) * 0.42 * (1.0 + 1.4 * exp(-(r - 2.6) * 1.6));
    // Doppler (after oseiskar/black-hole): the side turning toward you brighter and whiter
    vec3 v = vec3(-p.y, p.x, 0.0) / sqrt(2.0 * (r - 1.0)) / (r * r);
    float g = 1.0 / sqrt(max(1.0 - dot(v, v), 1e-3)), df = g * (1.0 + dot(rd, v));
    float beam = clamp(pow(df, -3.0), 0.15, 3.0);
    I *= beam; col = mix(col, cY, clamp((beam - 1.0) * 0.2, 0.0, 0.25));
    // seen edge on, a sheet looks brighter (and thicker) than face on
    I *= clamp(0.25 / max(abs(rd.z), 1e-3), 1.0, 2.5);
    res = vec4(col * I, clamp(prof * (0.35 + fil * 1.2) * 1.4, 0.0, 0.96));
  }
  return res;
}
vec3 bh(vec3 ray){
  vec3 pos = uCamBH;
  float u = 1.0 / length(pos), old_u, u0 = u;
  vec3 nv = normalize(pos), tv = normalize(cross(cross(nv, ray), nv));
  float du = -dot(ray, nv) / dot(ray, tv) * u, du0 = du, phi = 0.0;
  vec3 old_pos = pos, col = vec3(0.0); float cover = 0.0;
  for (int j = 0; j < BH_STEPS; j++) {
    float stp = 2.0 * 2.0 * BH_PI / float(BH_STEPS);
    float mx = (1.0 - log(u)) * 10.0 / float(BH_STEPS);
    if ((du > 0.0 || (du0 < 0.0 && u0 / u < 5.0)) && abs(du) > abs(mx * u) / stp) stp = mx * u / abs(du);
    old_u = u; u += du * stp; du += -u * (1.0 - 1.5 * u * u) * stp;
    if (u < 0.0) break;
    phi += stp; old_pos = pos; pos = (cos(phi) * nv + sin(phi) * tv) / u;
    vec3 seg = pos - old_pos; float sl = length(seg);
    if (old_pos.z * pos.z < 0.0) {
      vec3 isec = old_pos + seg * (-old_pos.z / seg.z);
      vec4 dk = bh_disk(isec, seg / sl);
      col += (1.0 - cover) * dk.rgb * dk.a; cover += (1.0 - cover) * dk.a;
    }
    if (u > 1.0 || cover > 0.97) break;
  }
  if (u < 1.0 && cover < 0.97) col += (1.0 - cover) * bh_sky(normalize(pos - old_pos));
  return col;
}
vec3 bhWorld(vec3 d){ return bh(normalize(vec3(dot(d, uEx), dot(d, uEy), dot(d, uEz)))); }
`;

export function buildArena(scene, env, opts = {}) {
  const R1 = mulberry32(1999), rr = (a, b) => a + R1() * (b - a);
  const root = new THREE.Group(); root.name = 'bossarena'; scene.add(root);
  const F = bhFrame();
  const U = { uTime: { value: 0 }, uStage: { value: 0 }, uCamBH: { value: F.cam }, uEx: { value: F.ex }, uEy: { value: F.ey }, uEz: { value: F.ez }, uSun: { value: ARENA.SUN } };
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(0.045, 0.02, 0.009), 0.0022);
  const steps = opts.steps || 110;

  /* ---------------- the sky: the black hole ---------------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 64, 32), SM({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false, defines: { BH_STEPS: steps },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: BH_GLSL + 'varying vec3 vW; void main(){ vec3 d = normalize(vW - cameraPosition); vec3 c = vec3(0.0); if (d.y > -0.004) c = bhWorld(d); gl_FragColor = vec4(c, 1.0); }',   // (below the horizon the floor draws it)
  }));
  sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
  sky.onBeforeRender = (r, s, cam) => { sky.position.copy(cam.position); sky.updateMatrixWorld(); };   // (always round the eye)

  /* ---------------- dead stations, drifting between you and it ---------------- */
  const steel = new THREE.MeshStandardMaterial({ color: 0x202228, metalness: 0.85, roughness: 0.4, envMap: env, envMapIntensity: 0.9, fog: false });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.4, 4), fog: false });
  const redMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.12), fog: false });
  const stations = [];
  {
    const p = [], l = [], rd = [];
    p.push(new THREE.TorusGeometry(10, 1.6, 10, 64));
    { const g = new THREE.TorusGeometry(10, 0.5, 6, 64); g.translate(0, 0, 2.2); p.push(g); }
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, g = new THREE.BoxGeometry(2.6, 2.2, 3.2); g.translate(Math.cos(a) * 10.4, Math.sin(a) * 10.4, 0); p.push(g); if (k % 2) { const w = new THREE.BoxGeometry(0.5, 0.5, 0.2); w.translate(Math.cos(a) * 11.8, Math.sin(a) * 11.8, 1.7); l.push(w); } }
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4, g = new THREE.BoxGeometry(0.6, 9, 0.6); g.translate(0, 4.8, 0); g.rotateZ(a); p.push(g); }
    { const g = new THREE.CylinderGeometry(2.4, 2.4, 6, 16); g.rotateX(Math.PI / 2); p.push(g); }
    { const g = new THREE.CylinderGeometry(0.4, 0.4, 14, 8); g.rotateX(Math.PI / 2); g.translate(0, 0, -7); p.push(g); }
    { const g = new THREE.SphereGeometry(0.35, 8, 6); g.translate(0, 0, -14); rd.push(g); }
    const strip = (gs) => mergeGeometries(gs.map((g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }));
    const gb = strip(p), gl = strip(l), gr = strip(rd);
    // [direction from the spawn: yaw (0 = toward the black hole), elevation], distance, size
    for (const [yaw, el, d, s] of [[0.32, 0.1, 1400, 2.2], [-0.42, 0.26, 2600, 3.0], [0.9, 0.06, 900, 1.2], [-1.1, 0.16, 1800, 1.6]]) {
      const g = new THREE.Group(); g.position.set(Math.sin(yaw) * Math.cos(el) * d, Math.sin(el) * d, -Math.cos(yaw) * Math.cos(el) * d); g.scale.setScalar(s);
      g.add(new THREE.Mesh(gb, steel), new THREE.Mesh(gl, lampMat), new THREE.Mesh(gr, redMat));
      g.rotation.set(rr(-0.5, 0.5), rr(0, TAU), rr(-0.4, 0.4)); root.add(g); stations.push({ g, sp: rr(0.01, 0.04), z0: g.rotation.z });
    }
  }

  /* ---------------- the floor: dark stone, without end, level with the disk ---------------- */
  // It does not glow: the light is all out on the horizon. Basalt-dark matte stone, seamless (Lambert: no specular glare off the disk), lit by the disk (key light) and
  // taking the boss's shadow. The plane follows you in whole tiles so its texture stays put in the world.
  const TILE = 24;
  const ftex = (() => {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data;
    const R2 = mulberry32(77), grid = 16, val = []; for (let k = 0; k < (grid + 1) * (grid + 1); k++) val.push(R2());
    const vn = (x, y) => { const xi = Math.floor(x) % grid, yi = Math.floor(y) % grid, xf = x - Math.floor(x), yf = y - Math.floor(y), I = (a, b) => val[(b % grid) * (grid + 1) + (a % grid)];
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return (I(xi, yi) * (1 - u) + I(xi + 1, yi) * u) * (1 - v) + (I(xi, yi + 1) * (1 - u) + I(xi + 1, yi + 1) * u) * v; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let n = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { n += a * vn(x / N * grid * f, y / N * grid * f); a *= 0.5; f *= 2; }
      const v = 0.55 + 0.6 * n, o = (y * N + x) * 4;   // (no seams: one continuous surface)
      d[o] = Math.min(255, v * 92); d[o + 1] = Math.min(255, v * 84); d[o + 2] = Math.min(255, v * 82); d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const FS = 6000; ftex.repeat.set(FS / TILE, FS / TILE);
  const floorMat = new THREE.MeshLambertMaterial({ map: ftex, color: 0xffffff });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FS, FS), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0; floor.frustumCulled = false; floor.receiveShadow = true; root.add(floor);
  floor.onBeforeRender = (r, sc, cam) => { floor.position.x = Math.round(cam.position.x / TILE) * TILE; floor.position.z = Math.round(cam.position.z / TILE) * TILE; floor.updateMatrixWorld(); };   // (no edge)

  /* ---------------- lights ---------------- */
  // the disk: a warm key from the black hole's direction (shadows round the boss)
  const keyLight = new THREE.DirectionalLight(0xffb070, 2.4);
  keyLight.position.copy(ARENA.SUN).setY(0.22).normalize().multiplyScalar(160); keyLight.target.position.set(0, 0, 0); root.add(keyLight, keyLight.target);
  keyLight.castShadow = true; keyLight.shadow.mapSize.set(opts.shadow || 2048, opts.shadow || 2048);
  Object.assign(keyLight.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 40, far: 320 }); keyLight.shadow.bias = -0.0004; keyLight.shadow.normalBias = 0.05;
  // the dark sky above: a faint cool fill so the boss's shadowed side still reads; and a dim warm bounce off the floor
  const rimLight = new THREE.DirectionalLight(0x6f84b0, 0.35); rimLight.position.set(0.3, 1, 0.6).multiplyScalar(100); root.add(rimLight, rimLight.target);
  const hemi = new THREE.HemisphereLight(0x1a2030, 0x2a140a, 1.0); root.add(hemi);

  const api = { onThunder: null };
  let stageS = 0;
  return Object.assign(api, {
    root, U, screens: [], keyLight, rimLight, lights: { key: keyLight, rim: rimLight, hemi }, floor, sky,
    storm: { hold: 0, next: Infinity },   // (no storm here any more: kept so old callers don't break)
    enableShadows(renderer) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; },
    tick(dt, t, stage) {
      U.uTime.value = t;
      stageS += ((stage ? 1 : 0) - stageS) * Math.min(1, dt * 0.6); U.uStage.value = stageS;
      keyLight.color.setRGB(1, 0.69 - 0.4 * stageS, 0.44 - 0.3 * stageS); keyLight.intensity = 2.2 + 0.4 * stageS;
      for (const s of stations) s.g.rotation.z = s.z0 + t * s.sp;
    },
  });
}
