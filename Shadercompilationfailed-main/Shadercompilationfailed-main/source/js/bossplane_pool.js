// Phase two of the final boss: the pool plane (泳池崩坏位面). The boss drags you out of the tower and you land in the playroom's pool,
// exactly as it was in the prologue (the same room, built by the same code: js/poolplane_room.js is a copy of js/playroom.js's scene
// building), lamps on, water lapping. Then a vortex opens over it and drinks the room: the ceiling goes first, from the middle out, then
// the lamps, the slides, the ball pit and every ball in it, the play frames, the lounger, the walls and half the floor, all spiralling up
// into a funnel of black and white blocks that never comes down. The water stops being water. What is left is what was outside the walls
// all along: an endless ruin of circuit board, transistors as tall as tower blocks, burst capacitors and torn cables spitting sparks,
// running out under the haze for kilometres.
//
// This file only builds the place. The boss page (js/finalboss.js) owns the renderer, the camera, the player, the boss and its attacks,
// the HUD and the way in and out. Contract (agreed with the boss thread):
//
//   import { buildPlane } from './bossplane_pool.js';
//   const P = buildPlane({ THREE, scene, camera, renderer, time, onEvent });   // onEvent(name) optional: 'tear', 'frozen', 'open', 'lightning'
//   scene.add(P.root); scene.background = P.background; scene.fog = P.fog;
//   P.enter();            // starts the timeline (all of it driven by tick's dt, so a time-stop with dt = 0 freezes everything). enter({ at: s }) starts s seconds in
//   P.tick(dt, t);        // every frame while the plane is shown
//   P.exit();             // when leaving (restores camera.far and the renderer's shadow switch)
//   P.dispose();
//
//   P.floorY   0            feet stand at y = 0; the arena is centred on the origin, which is the middle of the pool
//   P.radius   22           flat walkable radius once the room has gone (it is walkable much further out too)
//   P.canStand(x, z)        false = blocked (keep the player out), not a pit. False outside the room's walls until they have gone and over
//                           the water until it has frozen and risen to the brim (~12 s). From ~12.5 s on it is true everywhere.
//   P.spawn    {x, z, yaw}  on the deck at the deep end; yaw is camera.rotation.y in 'YXZ' order; 0 looks toward -z, over the pool
//   P.phase()               'calm' | 'tearing' | 'open'
//   P.glitch()              0..1, a suggestion for how hard the boss page's screen glitch should hit right now
//
// Timeline (seconds after enter): 0-3.5 the pool as it was, with a stutter in the lamps near the end; 3.5-7.5 the ceiling turns to blocks
// and is pulled up into the vortex from the middle out; 4-10 everything in the room is torn loose and spirals up (the high things first),
// the lamps die as they go; 6-10.5 the walls go, top first; 8.5-12.5 a share of the floor tiles lift off and show the circuit board; 9-11
// the water fails to render, cell by cell, into a black mirror, and 11-12 rises to the brim; ~12.5 open.
//
// Scale: the room is the playroom at the size it is to you in the prologue (you are 0.3 of an adult there), so 48 m wide, 100 m long,
// 12 m high, the pool 28 x 40 m. Outside, the nearest transistor stands about 60 m tall; they grow with distance, out to silhouettes over
// a kilometre tall in the haze 2-3 km away. Everything is drawn in code, no external assets.
//
// Light and materials: the room keeps the playroom's own lamps (area lights, shadowed spots, bounce), scaled with it, and gets an
// environment map captured from inside it; outside, a low cold key light casts shadows over the arena, the parts and cables reflect a
// captured sky, metal legs and tabs are metallic, the bodies carry grime and are darker at the foot, the circuit board is a lit material
// (copper reads as metal, the solder mask as satin plastic) that takes the shadows of the parts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildPoolRoom } from './poolplane_room.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* layout: the playroom (its own units) scaled by K, the middle of its pool on the origin */
const K = 1 / 0.3, OZ = 16;
const toW = (x, y, z) => [x * K, y * K, (z - OZ) * K];
export const POOL = {
  K, CS: 0.24 * K,                                  // block edge: 2 x 2 of the room's wall tiles
  WX: 7.2 * K, WZ0: (-5 - OZ) * K, WZ1: (25 - OZ) * K, WH: 3.6 * K,     // the room: x in [-24, 24], z in [-70, 30], 12 high
  PX: 4.2 * K, PZ0: (10 - OZ) * K, PZ1: (22 - OZ) * K, WATER_Y: -0.12 * K,   // the pool: x in [-14, 14], z in [-20, 20]
  T_TEAR: 3.5, T_WALLS: 5.8, T_FLOOR: 8.4, T_FREEZE0: 9, T_FREEZE1: 11, T_RISE: 12, T_OPEN: 12.5,
};
const { CS, WX, WZ0, WZ1, WH, PX, PZ0, PZ1, WATER_Y, T_TEAR, T_WALLS, T_FLOOR, T_FREEZE0, T_FREEZE1, T_RISE, T_OPEN } = POOL;
const PZC = (PZ0 + PZ1) / 2, PZH = (PZ1 - PZ0) / 2;
const FOG = 0x66707c, FOG_D = 0.00062;   // a grey haze: the further, the paler, so the ruin layers away into it

/* ------------------------------------------------------------------ */
/* shared GLSL                                                         */
/* ------------------------------------------------------------------ */
const LIGHT_UNI = `
uniform vec3 uSky, uGnd, uDirC, uDirV, uCam, uFogC; uniform float uFogD, uTime;
uniform vec3 uLP[4]; uniform vec3 uLC[4];
vec3 irradiance(vec3 n, vec3 w){
  vec3 irr = mix(uGnd, uSky, n.y * 0.5 + 0.5) + uDirC * max(dot(n, uDirV), 0.0);
  for (int i = 0; i < 4; i++) { vec3 l = uLP[i] - w; float d2 = max(dot(l, l), 0.2); irr += uLC[i] * max(dot(n, l * inversesqrt(d2)), 0.0) / d2; }
  return irr;
}
vec3 fogIt(vec3 c, vec3 w){ float d = length(w - uCam); return mix(c, uFogC, 1.0 - exp(-uFogD * uFogD * d * d)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export function buildPlane(T = {}) {
  const camera = T.camera, onEvent = T.onEvent || (() => {});
  const root = new THREE.Group(); root.name = 'bossplane_pool';
  const rand = mulberry32(20261129);
  const pick = (a) => a[(rand() * a.length) | 0];
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  /* uniforms shared by every hand-written shader here */
  const U = {
    uTime: { value: 0 }, uCam: { value: new V3() },
    uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uDirC: { value: new THREE.Color() }, uDirV: { value: new V3(-0.35, 0.8, 0.45).normalize() },
    uFogC: { value: new THREE.Color(FOG) }, uFogD: { value: FOG_D },
    uLP: { value: [new V3(), new V3(), new V3(), new V3()] }, uLC: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uFlash: { value: 0 }, uFreeze: { value: 0 }, uOpen: { value: 0 },
  };

  /* ---------------- lights (all in root; the boss page keeps only a weak hemisphere) ---------------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); root.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.copy(U.uDirV.value).multiplyScalar(1200); root.add(sun); root.add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 200, far: 2600 }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.25;
  const IN_SKY = new THREE.Color(0x22362b).multiplyScalar(0.3 * 3.14159), IN_GND = new THREE.Color(0x1b2a22).multiplyScalar(0.3 * 3.14159);   // the playroom's own dim fill
  const OUT_SKY = new THREE.Color(0x4c5a70).multiplyScalar(1.55), OUT_GND = new THREE.Color(0x2a241c).multiplyScalar(0.95);   // (was 2.6 and 1.6: so much fill that nothing cast a shadow you could see)
  const OUT_DIR = new THREE.Color(0xc2cce0).multiplyScalar(4.2), FLASH_C = new THREE.Color(0xc8d8ff);
  // lamps among the ruin: small lit points (a status light, a hot coil, a live trace), each throwing its colour on what stands near it
  const ruinLamps = [[-17, 6.5, -13, 0xff5a1e, 1.0], [19, 5.0, -6, 0x2cffb4, 0.8], [9, 7.5, 18, 0xff2a16, 1.0], [-21, 5.5, 12, 0xffb040, 0.9], [2, 10, -24, 0x5a8cff, 0.8]].map(([x, y, z, c, k], i) => {
    const l = new THREE.PointLight(c, 0, 60, 1.5); l.position.set(x, y, z); root.add(l);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0) })); b.position.copy(l.position); root.add(b);
    return { l, b, c: new THREE.Color(c), k, ph: i * 1.7 }; });

  /* ------------------------------------------------------------------ */
  /* the room: the playroom's pool as it was                            */
  /* ------------------------------------------------------------------ */
  RectAreaLightUniformsLib.init();
  const R = buildPoolRoom({ maxAniso: T.renderer ? T.renderer.capabilities.getMaxAnisotropy() : 8 });
  const room = R.group; room.scale.setScalar(K); room.position.set(0, 0, -OZ * K); root.add(room);
  const RC = R.consts;
  R.waters.uni.uK.value = K; R.waters.uni.uOff.value.set(0, 0, -OZ * K);
  // its lights were made for its own size: scale what scaling the group does not
  room.traverse((o) => {
    if (o.isSpotLight || o.isPointLight) { o.intensity *= K * K; if (o.distance) o.distance *= K; o.userData.i0 = o.intensity; }
    if (o.isRectAreaLight) { o.width *= K; o.height *= K; o.userData.i0 = o.intensity; }
    if (o.isHemisphereLight) o.userData.i0 = o.intensity;
    if (o.castShadow && o.shadow) { o.shadow.camera.near *= K; o.shadow.camera.far *= K; o.shadow.camera.updateProjectionMatrix(); o.shadow.normalBias *= K; }
  });
  const roomLamps = R.lamps.map((l) => ({ l, t0: 0, p: new V3() }));

  /* ------------------------------------------------------------------ */
  /* the blocks: the room's shell (walls, ceilings, floors) as blocks,   */
  /* swapped in for each surface as it starts to go, and the storm       */
  /* every block is animated on the GPU from its launch time             */
  /* ------------------------------------------------------------------ */
  const blocks = [];          // { hx, hy, hz, ox, oy, oz, t0, stay, ts, c:[r,g,b], s:[4], orb:[3] }
  function orbitFor() {   // where a block ends up: in a funnel over the pool that widens as it climbs, the high ones bigger
    const Yf = 18 + Math.pow(rand(), 0.75) * 420;
    const Rf = 18 + Math.pow(rand(), 1.3) * 110 + Yf * 0.38;
    return [Rf, Yf, 1 + Math.pow(Yf / 438, 1.5) * 10 * (0.3 + rand())];
  }
  const DMAX = Math.hypot(WX, WZ0);
  const shell = [];   // { s: surface, ts, meshes, gone }
  const wallPass = [];   // { axis, at, lo, hi, side, t }: when the bottom of each wall has gone
  for (const sf of R.surfaces) {
    const ts = sf.kind === 'ceil' ? T_TEAR - 0.1 : (sf.kind === 'wall' ? T_WALLS : T_FLOOR);
    shell.push({ sf, ts, gone: false });
    let lastBottom = 0;
    for (const c of sf.cells) {
      const [x, y, z] = toW(c.x, c.y, c.z), d = Math.hypot(x, z), r = rand();
      let t0, stay = false, out;
      if (sf.kind === 'ceil') { t0 = T_TEAR + (d / DMAX) * 3.6 + r * 0.5; out = [-x * 0.01, 1, -z * 0.01]; }
      else if (sf.kind === 'wall') {
        t0 = T_WALLS + 0.2 + (1 - y / WH) * 3 + (d / DMAX) * 1.2 + r * 0.6;
        stay = c.h < 0.24 && rand() < 0.3;
        out = [-x * 0.02 + c.n[0] * 0.5, 1, -z * 0.02 + c.n[2] * 0.5];
        if (!stay && c.h < 0.5) lastBottom = Math.max(lastBottom, t0);
      } else {
        const edge = Math.min(WX - Math.abs(x), z - WZ0, WZ1 - z);
        stay = rand() >= (edge < 5 ? 0.38 : 0.12);
        t0 = T_FLOOR + 0.1 + rand() * 4; out = [-x * 0.02, 1, -z * 0.02];
      }
      blocks.push({ hx: x, hy: y, hz: z, ox: out[0], oy: out[1], oz: out[2], t0, stay, ts, c: c.c, s: [rand(), rand(), rand(), rand()], orb: orbitFor() });
    }
    if (sf.kind === 'wall') {   // which way the wall faces tells where it stands
      const c0 = sf.cells[0], [x0, , z0] = toW(c0.x, 0, c0.z);
      const xs = sf.cells.map((c) => c.x * K), zs = sf.cells.map((c) => (c.z - OZ) * K);
      if (Math.abs(c0.n[0]) > 0.5) wallPass.push({ axis: 'x', at: x0, lo: Math.min(...zs), hi: Math.max(...zs), t: lastBottom });
      else wallPass.push({ axis: 'z', at: z0, lo: Math.min(...xs), hi: Math.max(...xs), t: lastBottom });
    }
  }
  const T_WALLS_DOWN = Math.max(...wallPass.map((w) => w.t));

  // the far storm: blocks that are already up there when the roof comes off, out to kilometres
  for (let n = 0; n < 420; n++) {
    const Rf = 300 + Math.pow(rand(), 0.8) * 1600;
    const b = { hx: 0, hy: 0, hz: 0, ox: 0, oy: 1, oz: 0, t0: -80 - rand() * 30, stay: false, ts: -1e3, c: [0.5, 0.5, 0.5], s: [rand(), rand(), rand(), rand()],
      orb: [Rf, 260 + Math.pow(rand(), 1.1) * 900, (Rf * (0.012 + rand() * 0.04)) / CS] };
    const a = rand() * Math.PI * 2; b.hx = Math.cos(a) * Rf; b.hz = Math.sin(a) * Rf; b.hy = b.orb[1];
    blocks.push(b);
  }
  const NB = blocks.length;
  const bGeo = keep(new THREE.InstancedBufferGeometry());
  const box = new THREE.BoxGeometry(1, 1, 1);
  bGeo.index = box.index; bGeo.setAttribute('position', box.attributes.position); bGeo.setAttribute('normal', box.attributes.normal);
  const aHome = new Float32Array(NB * 3), aOut = new Float32Array(NB * 3), aSeed = new Float32Array(NB * 4), aCol = new Float32Array(NB * 3), aT = new Float32Array(NB * 3), aOrb = new Float32Array(NB * 3);
  blocks.forEach((b, i) => {
    aHome.set([b.hx, b.hy, b.hz], i * 3); aOut.set([b.ox, b.oy, b.oz], i * 3); aSeed.set(b.s, i * 4); aCol.set(b.c, i * 3);
    aT.set([b.t0, b.stay ? 1 : 0, b.ts], i * 3); aOrb.set(b.orb, i * 3);
  });
  bGeo.setAttribute('aHome', new THREE.InstancedBufferAttribute(aHome, 3));
  bGeo.setAttribute('aOut', new THREE.InstancedBufferAttribute(aOut, 3));
  bGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 4));
  bGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  bGeo.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 3));
  bGeo.setAttribute('aOrb', new THREE.InstancedBufferAttribute(aOrb, 3));
  bGeo.instanceCount = NB;
  const blockMat = keep(new THREE.ShaderMaterial({
    uniforms: Object.assign({ uCS: { value: CS } }, U),
    vertexShader: `
      attribute vec3 aHome, aOut, aCol, aOrb; attribute vec4 aSeed; attribute vec3 aT;
      uniform float uTime, uCS;
      varying vec3 vN, vW, vL, vLN, vCol; varying float vBW, vK;
      float h1(float n){ return fract(sin(n) * 43758.5453123); }
      mat3 rotAxis(vec3 a, float g){ float s = sin(g), c = cos(g), o = 1.0 - c;
        return mat3(o*a.x*a.x + c, o*a.x*a.y + a.z*s, o*a.z*a.x - a.y*s,  o*a.x*a.y - a.z*s, o*a.y*a.y + c, o*a.y*a.z + a.x*s,  o*a.z*a.x + a.y*s, o*a.y*a.z - a.x*s, o*a.z*a.z + c); }
      void main(){
        float t = uTime - aT.x;
        vec3 p = aHome; float sc = 1.0; mat3 R = mat3(1.0);
        // before it goes: flickers black/white, then shakes
        if (uTime < aT.z) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }   // its surface has not been swapped for blocks yet
        float pre = smoothstep(-2.0, -0.3, t) * step(t, 0.0);
        float fl = step(0.84, h1(floor(uTime * 11.0) + aSeed.x * 917.0 + aSeed.y * 31.0));
        float glit = clamp(pre, 0.0, 1.0) * fl;
        if (t > -1.0 && t <= 0.0 && aT.y < 0.5) p += (vec3(h1(uTime * 61.0 + aSeed.x * 99.0), h1(uTime * 53.0 + aSeed.y * 77.0), h1(uTime * 47.0 + aSeed.z * 55.0)) - 0.5) * 0.05 * (t + 1.0);
        if (t > 0.0 && aT.y < 0.5) {
          vec3 ax = normalize(aSeed.xyz - 0.5 + vec3(1e-3));
          float tb = min(t, 4.0);
          vec3 vel = aOut * (2.0 + aSeed.y * 5.0) + vec3(0.0, 2.0 + aSeed.z * 5.0, 0.0);
          vec3 burst = aHome + vel * tb * (1.0 - tb / 8.0);
          vec2 d0 = aHome.xz; float r0 = max(length(d0), 0.5); float th0 = atan(d0.y, d0.x);
          float kk = smoothstep(0.0, 14.0, t);
          float rr = mix(r0, aOrb.x, kk);
          float w = 0.32 * sqrt(14.0 / (14.0 + aOrb.x)) * (0.6 + aSeed.w * 0.8);
          float yy = mix(aHome.y, aOrb.y, kk) + sin(uTime * 0.35 + aSeed.x * 40.0) * (0.4 + aOrb.x * 0.02) * kk;
          vec3 orb = vec3(cos(th0 + w * t) * rr, yy, sin(th0 + w * t) * rr);
          p = mix(burst, orb, smoothstep(0.0, 3.5, t));
          sc = mix(1.0, aOrb.z, smoothstep(1.0, 16.0, t));
          R = rotAxis(ax, t * (0.7 + aSeed.y * 2.6) / (1.0 + (sc - 1.0) * 0.06));
        }
        vBW = step(0.5, aSeed.w);
        vK = max(smoothstep(0.0, 0.5, t) * (1.0 - aT.y * 0.35), glit);
        vec3 wp = p + R * (position * uCS * sc);
        vN = R * normal; vLN = normal; vL = position; vW = wp; vCol = aCol;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: LIGHT_UNI + `
      uniform float uFlash;
      varying vec3 vN, vW, vL, vLN, vCol; varying float vBW, vK;
      void main(){
        vec3 an = abs(vLN);
        vec2 uv = an.x > 0.5 ? vL.zy : (an.y > 0.5 ? vL.xz : vL.xy);
        vec2 g = (uv + 0.5) * 2.0, gi = floor(g), gf = fract(g);
        float fw = fwidth(g.x) + fwidth(g.y);
        float e = min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y));
        float grout = 1.0 - smoothstep(0.045, 0.045 + fw, e);
        vec3 tile = vCol * (0.92 + 0.16 * hash12(gi + vCol.xy * 17.0 + floor(vW.xz * 2.5)));
        vec3 base = mix(tile, vCol * 0.35 + 0.05, grout * 0.85 * (1.0 - clamp(fw * 1.5, 0.0, 1.0)));
        float eb = min(0.5 - abs(uv.x), 0.5 - abs(uv.y));
        vec3 bw = vBW > 0.5 ? vec3(0.78) : vec3(0.008);
        bw = mix(bw, vBW > 0.5 ? vec3(0.18) : vec3(0.07), (1.0 - smoothstep(0.0, 0.035 + fw * 0.5, eb)) * 0.8);
        base = mix(base, bw, vK);
        vec3 n = normalize(vN);
        vec3 col = base * irradiance(n, vW) / 3.14159;
        gl_FragColor = vec4(fogIt(col, vW), 1.0);
      }`,
  }));
  const blockMesh = new THREE.Mesh(bGeo, blockMat); blockMesh.frustumCulled = false; root.add(blockMesh);

  /* ------------------------------------------------------------------ */
  /* everything else in the room: torn loose one by one and spiralled up */
  /* ------------------------------------------------------------------ */
  const shellMeshes = new Set();
  for (const s of shell) for (const m of s.sf.meshes) m.traverse((o) => shellMeshes.add(o));
  const waterMats = new Set([R.waters.top, R.waters.under, R.waters.caustic]);
  const debris = new THREE.Group(); root.add(debris);
  const objs = [];
  const _mw = new THREE.Matrix4(), _mc = new THREE.Matrix4(), _bb = new THREE.Box3(), _bc = new V3(), _bs = new V3();
  const _pp = new V3(), _qq = new THREE.Quaternion(), _ss = new V3();
  room.position.set(0, 0, 0); room.scale.setScalar(1); room.updateMatrixWorld(true);   // (read everything in the room's own units first)
  const cands = [];
  room.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !shellMeshes.has(o) && o.visible && !waterMats.has(o.material)) cands.push(o); });
  for (const m of cands) {
    _bb.setFromObject(m);
    const inBasinLocal = _bb.max.y < 0.005 && _bb.min.x > -RC.PX - 0.05 && _bb.max.x < RC.PX + 0.05 && _bb.min.z > RC.PZ0 - 0.05 && _bb.max.z < RC.PZ1 + 0.05;
    if (inBasinLocal) continue;   // the pool's own walls, floor and steps stay: the frozen mirror covers them
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    m.geometry.boundingBox.getCenter(_bc); m.geometry.boundingBox.getSize(_bs);
    _mw.copy(m.matrixWorld);
    if (_bc.lengthSq() > 1e-6) { m.geometry = m.geometry.clone(); keep(m.geometry); m.geometry.translate(-_bc.x, -_bc.y, -_bc.z); _mw.multiply(_mc.makeTranslation(_bc.x, _bc.y, _bc.z)); }
    _mw.decompose(_pp, _qq, _ss);
    m.removeFromParent(); debris.add(m);
    const [x, y, z] = toW(_pp.x, _pp.y, _pp.z);
    m.position.set(x, y, z); m.quaternion.copy(_qq); m.scale.copy(_ss).multiplyScalar(K);
    const size = _bs.length() * _ss.x * K, d = Math.hypot(x, z);
    const o = { m, x, y, z, q: _qq.clone(), r0: Math.max(0.5, d), th0: Math.atan2(z, x), size,
      t0: 4 + (1 - clamp(y / WH, 0, 1)) * 2.6 + (d / DMAX) * 2.4 + rand() * 1.2, acc: (3 + rand() * 4) / (1 + size * 0.04),
      ax: new V3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), spin: (0.4 + rand() * 1.4) / (1 + size * 0.08), gone: false };
    objs.push(o);
  }
  room.position.set(0, 0, -OZ * K); room.scale.setScalar(K); room.updateMatrixWorld(true);
  // the lamps go with their panels
  for (const L of roomLamps) {   // (the panel is in the debris now, in world units)
    const o = objs.find((q) => q.m === L.l.p);
    L.t0 = o ? o.t0 : T_TEAR + 1;
    L.p.copy(L.l.p.position); L.p.y -= 0.3;
  }
  // the balls in the pit, each on its own way up
  const BALLS = R.balls, ballObjs = [];
  room.remove(BALLS.mesh); debris.add(BALLS.mesh);
  for (let i = 0; i < BALLS.n; i++) {
    const [x, y, z] = toW(BALLS.pos[i * 3], BALLS.pos[i * 3 + 1], BALLS.pos[i * 3 + 2]);
    ballObjs.push({ x, y, z, r0: Math.max(0.5, Math.hypot(x, z)), th0: Math.atan2(z, x), t0: 5.2 + rand() * 3.5, acc: 6 + rand() * 6 });
  }
  const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bsc = new V3(BALLS.r ? K : K, K, K), _bpos = new V3();
  function syncBalls() {
    for (let i = 0; i < BALLS.n; i++) { const b = ballObjs[i]; const p = spiral(b, t - b.t0, _bpos); _bm.compose(p, _bq, _bsc); if (p.y > 700) _bm.makeScale(0, 0, 0); BALLS.mesh.setMatrixAt(i, _bm); }
    BALLS.mesh.instanceMatrix.needsUpdate = true;
  }
  // the path up: lifted ever faster, drawn in to the funnel (which widens as it climbs) and swung round it
  function spiral(o, tau, out) {
    if (tau <= 0) { out.set(o.x, o.y, o.z); if (tau > -0.7) { const k = (tau + 0.7) * 0.04 * K; out.x += (Math.random() - 0.5) * k; out.y += Math.random() * k * 0.5; out.z += (Math.random() - 0.5) * k; } return out; }
    const y = o.y + 0.5 * o.acc * tau * tau + 0.8 * tau;
    const rf = 10 + Math.max(0, y) * 0.38;
    const r = rf + (o.r0 - rf) * Math.exp(-0.45 * tau);
    const tc = 2.4, th = o.th0 + (tau < tc ? 0.15 * tau + 0.22 * tau * tau : 0.15 * tc + 0.22 * tc * tc + 1.2 * (tau - tc)) * (12 / (12 + Math.max(0, r - 10) * 0.3));
    return out.set(Math.cos(th) * r, y, Math.sin(th) * r);
  }
  const _sq = new THREE.Quaternion();
  function stepDebris() {
    for (const o of objs) {
      if (o.gone) continue;
      const tau = t - o.t0;
      spiral(o, tau, o.m.position);
      if (tau > 0) { _sq.setFromAxisAngle(o.ax, o.spin * tau * tau * 0.5); o.m.quaternion.copy(o.q).premultiply(_sq); } else o.m.quaternion.copy(o.q);
      if (o.m.position.y > 700) { o.m.visible = false; }
      else o.m.visible = true;
    }
  }

  /* ------------------------------------------------------------------ */
  /* the water: the playroom's own, until it freezes into a black mirror */
  /* that rises to the brim (walkable)                                   */
  /* ------------------------------------------------------------------ */
  const roomWaters = [];
  room.traverse((o) => { if (o.isMesh && waterMats.has(o.material)) roomWaters.push(o); });
  const waterMat = keep(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, side: THREE.DoubleSide, depthWrite: true,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: LIGHT_UNI + `
      uniform float uFreeze, uFlash;
      varying vec3 vW;
      void main(){
        vec2 p = vW.xz; vec3 v = normalize(uCam - vW);
        float fres = pow(1.0 - max(v.y, 0.0), 4.0);
        // a black mirror made of pixels; white cells blink in it, a grid of hairlines shows its resolution
        vec2 cell = floor(p * 0.75); vec2 cf = fract(p * 0.75);
        float lineW = fwidth(p.x * 0.75) * 1.2;
        float grid = 1.0 - smoothstep(0.0, lineW + 0.015, min(min(cf.x, 1.0 - cf.x), min(cf.y, 1.0 - cf.y)));
        float blink = step(0.985, hash12(cell + floor(uTime * 3.0 + hash12(cell) * 7.0)));
        vec3 fv = reflect(-v, vec3(0, 1, 0));
        vec3 mirror = vec3(0.004) + pow(max(fv.y, 0.0), 0.5) * vec3(0.02, 0.022, 0.028) + fres * mix(uFogC, uSky * 0.05, 0.5) * 0.6 + grid * 0.035 + blink * 0.9;
        mirror += uFlash * fres * 0.6;
        // it fails cell by cell, a front running in from the edges; where it has not, the room's water shows through
        float edgeD = min(${PX.toFixed(2)} - abs(p.x), ${PZH.toFixed(2)} - abs(p.y - ${PZC.toFixed(2)}));
        float k = step(hash12(cell * 1.7) * 0.6 + (1.0 - clamp(edgeD / 14.0, 0.0, 1.0)) * 0.4, uFreeze);
        float flick = (1.0 - k) * step(0.9, hash12(cell + floor(uTime * 15.0))) * step(0.02, uFreeze) * step(uFreeze, 0.99);
        float a = max(k, flick);
        if (a < 0.5) discard;
        gl_FragColor = vec4(fogIt(mirror, vW), 1.0);
      }`,
  }));
  const water = new THREE.Mesh(keep(new THREE.PlaneGeometry(2 * PX, 2 * PZH, 1, 1)), waterMat);
  water.rotation.x = -Math.PI / 2; water.position.set(0, WATER_Y + 0.01, PZC); water.renderOrder = 2; root.add(water);

  /* ------------------------------------------------------------------ */
  /* environment maps: one of the room from inside it, one of the ruin   */
  /* ------------------------------------------------------------------ */
  const renderer = T.renderer || null;
  let roomEnv = null, ruinEnv = null;
  if (renderer) {
    const pm = new THREE.PMREMGenerator(renderer);
    // the ruin: its haze and its dark sky, a warm glow low all round, a pale band where the haze is brightest
    const es = new THREE.Scene();
    const eg = new THREE.SphereGeometry(100, 48, 24), ec = new Float32Array(eg.attributes.position.count * 3), haze = new THREE.Color(FOG);
    for (let i = 0; i < eg.attributes.position.count; i++) {
      const y = eg.attributes.position.getY(i) / 100, x = eg.attributes.position.getX(i) / 100, z = eg.attributes.position.getZ(i) / 100;
      const c = new THREE.Color(0x020304).lerp(haze, Math.pow(1 - Math.abs(y), 6));
      if (y < 0) c.lerp(new THREE.Color(0x0a0d09), sstep(0, -0.3, y));
      const az = Math.atan2(z, x); c.r += 0.12 * Math.exp(-Math.abs(y) * 14) * Math.pow(0.5 + 0.5 * Math.cos(az - 2.2), 3);
      c.multiplyScalar(1.6);
      ec.set([c.r, c.g, c.b], i * 3);
    }
    eg.setAttribute('color', new THREE.BufferAttribute(ec, 3));
    es.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    ruinEnv = keep(pm.fromScene(es, 0, 0.1, 200).texture); eg.dispose();
    // the room, from the deck over the pool, with only the room in the picture
    const rs = new THREE.Scene(); const parentOfRoom = room.parent, parentOfDebris = debris.parent;
    rs.add(room); rs.add(debris);
    for (const o of objs) o.m.visible = true;
    const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(0.3, 300, cubeRT); cubeCam.position.set(0, 5, 10); rs.add(cubeCam);
    R.waters.uni.uCam.value.set(0, 5 / K, 10 / K + OZ);
    for (const p of R.panels) p.visible = false;
    cubeCam.update(renderer, rs);
    for (const p of R.panels) p.visible = true;
    roomEnv = keep(pm.fromCubemap(cubeRT.texture).texture); cubeRT.dispose();
    parentOfRoom.add(room); parentOfDebris.add(debris);
    pm.dispose();
    const seen = new Set();
    const give = (o) => { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) if (m && m.isMeshStandardMaterial && !seen.has(m)) { seen.add(m); m.envMap = roomEnv; m.needsUpdate = true; } };
    room.traverse((o) => o.isMesh && give(o)); debris.traverse((o) => o.isMesh && give(o));
  }

  /* ------------------------------------------------------------------ */
  /* the ground: circuit board, out to the horizon. A lit material: the  */
  /* copper is metal, the solder mask satin, and it takes the shadows    */
  /* ------------------------------------------------------------------ */
  const groundMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, envMap: ruinEnv, envMapIntensity: 0.9 }));
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uOpen = U.uOpen; sh.uniforms.uCamP = U.uCam;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; uniform float uTime, uOpen; uniform vec3 uCamP;
      float pcbCu = 0.0, pcbBurn = 0.0; vec3 pcbEmis = vec3(0.0);
      float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx * 0.7319 + 13.17) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
      float seg(vec2 p, vec2 b){ float h = clamp(dot(p, b) / dot(b, b), 0.0, 1.0); return length(p - b * h); }
      // one layer of traces on a grid of cell s: each cell joins a neighbour when the hash of their shared edge says so
      vec3 layer(vec2 wp, float s, float w, float thr){
        vec2 q = wp / s, c = floor(q), f = q - c - 0.5;
        float rr = step(thr, hash(c + vec2(0.5, 0.0) + s));
        float ll = step(thr, hash(c + vec2(-0.5, 0.0) + s));
        float uu = step(thr, hash(c + vec2(0.0, 0.5) + s * 1.7));
        float dd = step(thr, hash(c + vec2(0.0, -0.5) + s * 1.7));
        float dist = 9.0;
        if (rr > 0.5) dist = min(dist, seg(f, vec2(0.5, 0.0)));
        if (ll > 0.5) dist = min(dist, seg(f, vec2(-0.5, 0.0)));
        if (uu > 0.5) dist = min(dist, seg(f, vec2(0.0, 0.5)));
        if (dd > 0.5) dist = min(dist, seg(f, vec2(0.0, -0.5)));
        float deg = rr + ll + uu + dd;
        float fw = fwidth(q.x) + fwidth(q.y);
        float tr = deg > 0.5 ? 1.0 - smoothstep(w - fw, w + fw, dist) : 0.0;
        float padOn = (deg > 0.5 && (deg < 1.5 || hash(c + 5.3) > 0.86)) ? 1.0 : 0.0;
        float pr = length(f);
        float pad = padOn * (1.0 - smoothstep(w * 2.4 - fw, w * 2.4 + fw, pr));
        float hole = padOn * (1.0 - smoothstep(w * 1.1 - fw, w * 1.1 + fw, pr));
        float fade = smoothstep(0.18, 0.5, fw);
        return vec3(mix(max(tr, pad), 0.14, fade), mix(hole, 0.0, fade), hash(c + 1.9));
      }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 p = vPW.xz;
        if (abs(p.x) < ${PX.toFixed(2)} && abs(p.y - ${PZC.toFixed(2)}) < ${PZH.toFixed(2)}) discard;   // the pool
        float dist = length(p - uCamP.xz);
        float zone = smoothstep(0.42, 0.62, noise(p / 37.0));
        vec3 L0 = layer(p, 0.55, 0.09, 0.5);
        vec3 L1 = layer(p, 1.6, 0.075, 0.5);
        vec3 L2 = layer(p + 7.0, 11.0, 0.06, 0.55);
        vec3 L3 = layer(p + 31.0, 85.0, 0.05, 0.58);
        vec3 L4 = layer(p + 113.0, 640.0, 0.035, 0.6);
        float cu = max(max(max(L1.x, L0.x * 0.9) * zone, L2.x), max(L3.x, L4.x));
        float hole = max(max(L1.y * zone, L2.y), max(L3.y, L4.y));
        float n1 = fbm(p * 0.08), n2 = fbm(p * 0.012 + 4.0);
        vec3 sub = mix(vec3(0.012, 0.045, 0.024), vec3(0.03, 0.075, 0.042), n1);
        vec2 q2 = p / 24.0, c2 = floor(q2), f2 = fract(q2) - 0.5; float silk = 0.0;
        if (hash(c2 + 11.0) > 0.72) { vec2 bs = vec2(0.12 + 0.25 * hash(c2 + 2.0), 0.08 + 0.2 * hash(c2 + 4.0)); vec2 dd = abs(f2) - bs; float o = abs(max(dd.x, dd.y)); silk = (1.0 - smoothstep(0.004, 0.004 + fwidth(q2.x) * 1.5, o)) * (1.0 - smoothstep(60.0, 400.0, dist)); }
        float verd = smoothstep(0.45, 0.75, fbm(p * 0.05 + 9.0));
        vec3 copper = mix(vec3(0.62, 0.32, 0.12), vec3(0.12, 0.2, 0.11), verd);
        float burn = smoothstep(0.55, 0.8, n2);
        vec3 alb = mix(sub, copper, cu * 0.95);
        alb = mix(alb, vec3(0.55), silk * 0.4);
        alb = mix(alb, vec3(0.0), hole * 0.9);
        alb *= 1.0 - burn * 0.8;
        float cr = abs(fbm(p * 0.03 + 2.0) - 0.5);
        float crack = (1.0 - smoothstep(0.0, 0.012 + fwidth(cr) * 1.5, cr)) * (1.0 - smoothstep(200.0, 900.0, dist));
        alb *= 1.0 - crack * 0.95;
        diffuseColor.rgb = alb;
        pcbCu = cu * (1.0 - burn) * (1.0 - verd * 0.7) * (1.0 - hole); pcbBurn = burn;
        float live = step(0.9, L2.z) * L2.x + step(0.93, L3.z) * L3.x;
        pcbEmis = live * (0.55 + 0.45 * sin(uTime * 2.0 + L2.z * 40.0 + p.x * 0.05)) * vec3(1.0, 0.32, 0.06) * 0.8 * uOpen;
        pcbEmis += burn * step(0.988, hash(floor(p * 3.0))) * vec3(1.0, 0.25, 0.04) * (0.5 + 0.5 * sin(uTime * 3.0 + hash(floor(p * 3.0)) * 50.0)) * 1.4 * uOpen;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.58, 0.3, pcbCu) + pcbBurn * 0.3;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = pcbCu * 0.9;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += pcbEmis;');
  };
  groundMat.customProgramCacheKey = () => 'pcb-ground-v2';
  // (cut up finely: one pair of triangles 20 km across loses the depth precision to keep the floor blocks in front of it)
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(20000, 20000, 200, 200)), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; root.add(ground);

  /* ------------------------------------------------------------------ */
  /* the sky: no sky, only the void the place was rendered into          */
  /* ------------------------------------------------------------------ */
  const skyMat = keep(new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 w = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `
      uniform float uTime, uFlash; uniform vec3 uFogC;
      varying vec3 vD;
      float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec3 d = normalize(vD);
        float el = d.y, az = atan(d.z, d.x);
        vec3 col = mix(uFogC, vec3(0.006, 0.007, 0.01), smoothstep(0.0, 0.6, el));
        // a far, low glow of things still burning, all round the edge of the world, strongest one way
        col += vec3(0.05, 0.016, 0.004) * exp(-abs(el - 0.01) * 22.0) * (0.35 + 0.65 * pow(0.5 + 0.5 * cos(az - 2.2), 3.0));
        // the grid of the void, high up
        vec2 g = vec2(az * 36.0 / 3.14159, el * 36.0 / 1.5708);
        vec2 gf = abs(fract(g) - 0.5); float lw = fwidth(g.x) * 1.2 + 0.002;
        float grid = (1.0 - smoothstep(0.5 - lw, 0.5, max(gf.x, gf.y))) * smoothstep(0.4, 0.85, el);
        col += grid * vec3(0.008, 0.009, 0.011);
        // bands where the void itself fails to draw
        float band = step(0.93, hash12(vec2(floor(el * 60.0), floor(uTime * 2.0)))) * smoothstep(0.05, 0.3, el);
        col += band * 0.02 * step(0.5, hash12(vec2(floor(az * 30.0), floor(uTime * 7.0))));
        col += uFlash * vec3(0.10, 0.12, 0.17) * (0.4 + 0.6 * smoothstep(0.0, 0.6, el));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(8500, 48, 24)), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; root.add(sky);

  /* the parts: transistors, capacitors, chips, resistors, in the ruin  */
  /* ------------------------------------------------------------------ */
  function paint(geo, hex) {
    const g = geo.index ? geo.toNonIndexed() : geo; geo !== g && geo.dispose();
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g;
  }
  const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const BLACK = 0x121212, TIN = 0xaeb3b8, DARK = 0x262626, MARK = 0x8c8c8c;
  // TO-92: small black body with one flat face, three straight legs
  const to92 = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.5, 0.5, 1.15, 28), 0, 1.95, 0, 0, 0, 0, 1, 1, 0.72), BLACK),
    paint(at(new THREE.SphereGeometry(0.5, 28, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2.52, 0, 0, 0, 0, 1, 0.16, 0.72), BLACK),
    paint(at(new THREE.BoxGeometry(0.6, 0.06, 0.01), 0, 2.15, 0.362), MARK),
    paint(at(new THREE.BoxGeometry(0.44, 0.05, 0.01), 0, 1.98, 0.362), MARK),
    ...[-0.25, 0, 0.25].map((x) => paint(at(new THREE.BoxGeometry(0.07, 1.75, 0.05), x, 0.5, 0), TIN)),
  ]);
  // TO-220: black body, metal tab with its hole, three legs
  const tabShape = new THREE.Shape(); tabShape.moveTo(-0.5, 0); tabShape.lineTo(0.5, 0); tabShape.lineTo(0.5, 0.75); tabShape.lineTo(-0.5, 0.75); tabShape.lineTo(-0.5, 0);
  const tabHole = new THREE.Path(); tabHole.absarc(0, 0.42, 0.17, 0, Math.PI * 2, true); tabShape.holes.push(tabHole);
  const to220 = mergeGeometries([
    paint(at(new THREE.BoxGeometry(1.0, 0.9, 0.45), 0, 1.55, 0), BLACK),
    paint(at(new THREE.ExtrudeGeometry(tabShape, { depth: 0.08, bevelEnabled: false, curveSegments: 20 }), 0, 1.98, -0.225), TIN),
    paint(at(new THREE.BoxGeometry(0.62, 0.05, 0.01), 0, 1.7, 0.226), MARK),
    paint(at(new THREE.BoxGeometry(0.45, 0.05, 0.01), 0, 1.55, 0.226), MARK),
    ...[-0.32, 0, 0.32].map((x) => paint(at(new THREE.BoxGeometry(0.09, 1.5, 0.05), x, 0.35, 0), TIN)),
  ]);
  // electrolytic capacitor: blue sleeve and its stripe, scored top, two legs
  const cap = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.5, 0.5, 2.0, 32), 0, 1.4, 0), 0x1b2b57),
    paint(at(new THREE.BoxGeometry(0.26, 1.92, 0.03), 0, 1.4, 0.49), 0x93a0bd),
    paint(at(new THREE.CylinderGeometry(0.47, 0.47, 0.04, 32), 0, 2.42, 0), 0xa9afb5),
    paint(at(new THREE.BoxGeometry(0.8, 0.03, 0.035), 0, 2.445, 0), 0x55595e),
    paint(at(new THREE.BoxGeometry(0.035, 0.03, 0.8), 0, 2.445, 0), 0x55595e),
    paint(at(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 32), 0, 0.37, 0), DARK),
    ...[-0.2, 0.2].map((x) => paint(at(new THREE.BoxGeometry(0.06, 0.8, 0.06), x, 0.0, 0), TIN)),
  ]);
  // DIP-14 chip: long black body, notch, seven pins a side going down into the board
  const dipParts = [paint(at(new THREE.BoxGeometry(3.0, 0.45, 1.0), 0, 0.55, 0), BLACK),
    paint(at(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), -1.3, 0.78, 0), 0x2c2c2c),
    paint(at(new THREE.BoxGeometry(1.4, 0.01, 0.08), 0.1, 0.776, 0.1), MARK), paint(at(new THREE.BoxGeometry(0.9, 0.01, 0.08), -0.15, 0.776, -0.12), MARK)];
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
    const x = -1.2 + k * 0.4;
    dipParts.push(paint(at(new THREE.BoxGeometry(0.14, 0.05, 0.2), x, 0.62, s * 0.58), TIN));
    dipParts.push(paint(at(new THREE.BoxGeometry(0.1, 0.95, 0.05), x, 0.17, s * 0.67), TIN));
  }
  const dip = mergeGeometries(dipParts);
  // resistor: beige body, four bands, leads bent down into the board
  const resParts = [paint(at(new THREE.CylinderGeometry(0.32, 0.32, 1.5, 24), 0, 1.3, 0, 0, 0, Math.PI / 2), 0xc9b48a)];
  for (const s of [-1, 1]) resParts.push(paint(at(new THREE.SphereGeometry(0.4, 20, 12), s * 0.78, 1.3, 0, 0, 0, 0, 0.5, 1, 1), 0xc9b48a));
  [[-0.45, 0x5a3416], [-0.2, 0x0e0e0e], [0.05, 0xa02020], [0.45, 0xb8962e]].forEach(([x, c]) => resParts.push(paint(at(new THREE.CylinderGeometry(0.335, 0.335, 0.13, 24), x, 1.3, 0, 0, 0, Math.PI / 2), c)));
  for (const s of [-1, 1]) { resParts.push(paint(at(new THREE.BoxGeometry(0.42, 0.06, 0.06), s * 1.15, 1.3, 0), TIN)); resParts.push(paint(at(new THREE.BoxGeometry(0.06, 1.65, 0.06), s * 1.34, 0.5, 0), TIN)); }
  const res = mergeGeometries(resParts);
  const KINDS = [
    { geo: to92, h: 2.6, r: 0.5, n: 80 }, { geo: to220, h: 2.75, r: 0.55, n: 75 }, { geo: cap, h: 2.45, r: 0.5, n: 75 },
    { geo: dip, h: 0.8, r: 1.6, n: 45 }, { geo: res, h: 1.7, r: 1.4, n: 50 },
  ];
  // one material for every part: the vertex colour says what it is made of (grey and unsaturated = tin or aluminium: metal), grime in
  // patches over everything, darker toward the foot, burn marks here and there
  const partMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, envMap: ruinEnv, envMapIntensity: 1.0 }));
  partMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 pw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        pw = instanceMatrix * pw;
      #endif
        vPW = (modelMatrix * pw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; float partMetal = 0.0, partGrime = 0.0;
      float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 c = diffuseColor.rgb; float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float sat = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(max(c.r, max(c.g, c.b)), 1e-3);
        partMetal = smoothstep(0.2, 0.32, lum) * (1.0 - smoothstep(0.06, 0.16, sat));
        float g = n3(vPW * 0.06) * 0.6 + n3(vPW * 0.31) * 0.4;
        partGrime = smoothstep(0.35, 0.75, g);
        diffuseColor.rgb *= mix(1.0, 0.45, partGrime);
        diffuseColor.rgb *= mix(0.35, 1.0, smoothstep(0.0, 10.0, vPW.y));        // dark at the foot
        float burnt = smoothstep(0.78, 0.86, n3(vPW * 0.025 + 7.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.006, 0.005, 0.004), burnt * 0.9);
        partMetal *= 1.0 - burnt;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.48, 0.26, partMetal) + partGrime * 0.35;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = partMetal * 0.95;');
  };
  partMat.customProgramCacheKey = () => 'ruin-part-v2';
  const parts = [];   // { x, z, s, kind, top: V3, fallen }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new V3(), _p = new V3();
  const clearOf = (x, z, r) => !(Math.abs(x) < WX + 22 + r && z > WZ0 - 18 - r && z < WZ1 + 18 + r) && parts.every((o) => Math.hypot(o.x - x, o.z - z) > (o.s * KINDS[o.kind].r + r) * 1.3);
  function place(kind, x, z, s, tilt, yaw, fallen) { parts.push({ kind, x, z, s, tilt, yaw, fallen }); }
  // the ones close enough to read your size against
  place(1, 52, -28, 22, 0.05, 0.6, false);       // a TO-220 sixty metres tall, off to the right of the room
  place(0, -54, -44, 20, 0.22, -0.4, false);     // a TO-92 leaning
  place(2, -75, 95, 18, 1.45, 2.1, true);        // a capacitor lying on its side behind you
  place(3, 70, 40, 26, 0.04, 1.2, false);        // a chip as long as a street
  place(4, -80, -110, 24, 0.0, 0.3, false);
  place(2, 18, -125, 30, 0.0, 0.0, false);       // straight on past the far end of the room
  place(1, -24, -185, 40, 0.3, 2.5, false);
  for (let k = 0; k < KINDS.length; k++) {
    for (let n = 0; n < KINDS[k].n; n++) {
      for (let tries = 0; tries < 12; tries++) {
        const d = 110 + Math.pow(rand(), 1.15) * 2300, a = rand() * Math.PI * 2;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        const s = (8 + d * 0.06) * (0.55 + rand() * 0.9) * (rand() < 0.15 ? 2.2 : 1);
        if (!clearOf(x, z, s * KINDS[k].r)) continue;
        const fallen = rand() < 0.16;
        place(k, x, z, s, fallen ? 1.4 + rand() * 0.15 : Math.pow(rand(), 2) * 0.4, rand() * Math.PI * 2, fallen);
        break;
      }
    }
  }
  // the horizon: a ring of parts over a kilometre tall, half lost in the haze
  for (let n = 0; n < 26; n++) {
    const d = 1900 + rand() * 900, a = (n / 26) * Math.PI * 2 + rand() * 0.2;
    place(n % 3 === 0 ? 2 : (n % 3 === 1 ? 1 : 0), Math.cos(a) * d, Math.sin(a) * d, 380 + rand() * 300, rand() * 0.15, rand() * 6.28, false);
  }
  const byKind = KINDS.map(() => []);
  parts.forEach((p) => byKind[p.kind].push(p));
  const _up = new V3();
  byKind.forEach((list, k) => {
    const im = new THREE.InstancedMesh(KINDS[k].geo, partMat, list.length); keep(KINDS[k].geo);
    list.forEach((p, i) => {
      _e.set(p.tilt, p.yaw, 0, 'YXZ'); _q.setFromEuler(_e);
      const lift = p.fallen ? KINDS[k].r * p.s * 0.9 : 0;   // lying on its side, legs in the air
      _p.set(p.x, lift, p.z); _s.setScalar(p.s);
      _m.compose(_p, _q, _s); im.setMatrixAt(i, _m);
      _up.set(0, KINDS[k].h, 0).applyQuaternion(_q).multiplyScalar(p.s); p.top = new V3(p.x, lift, p.z).add(_up);
    });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true;
    root.add(im);
  });

  /* rubble: black, white and grey blocks fallen round the hall and round the parts */
  {
    const n = 2600, im = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshStandardMaterial({ roughness: 0.55, envMap: ruinEnv, envMapIntensity: 0.8 })), n);
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let x, z, s;
      if (i < 900) { const d = 30 + Math.pow(rand(), 1.5) * 170, a = rand() * 6.283; x = Math.cos(a) * d * 1.2; z = Math.sin(a) * d * 1.5 - 20; s = 0.2 + rand() * 1.0 * (d / 60); }
      else { const p = parts[(rand() * parts.length) | 0]; const a = rand() * 6.283, d = p.s * (0.8 + rand() * 3); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; s = p.s * (0.05 + rand() * 0.3); }
      if (Math.abs(x) < WX + 4 && z > WZ0 - 4 && z < WZ1 + 4) { x += Math.sign(x || 1) * (WX + 6); }
      _e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28); _q.setFromEuler(_e);
      _p.set(x, s * (rand() * 0.3 - 0.1), z); _s.set(s, s * (0.5 + rand()), s);
      _m.compose(_p, _q, _s); im.setMatrixAt(i, _m);
      const r = rand(); col.setRGB(r < 0.4 ? 0.01 : (r < 0.75 ? 0.7 : 0.12), r < 0.4 ? 0.01 : (r < 0.75 ? 0.72 : 0.12), r < 0.4 ? 0.01 : (r < 0.75 ? 0.7 : 0.13));
      im.setColorAt(i, col);
    }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; root.add(im);
  }

  /* ------------------------------------------------------------------ */
  /* cables: torn insulation, copper strands splayed at the ends, sparks */
  /* ------------------------------------------------------------------ */
  const INSUL = [0x7a1a14, 0x111111, 0xa08218, 0x1d3f7a, 0x3c5c2a, 0x6a6a6a];
  const cableGeos = [], copperGeos = [], emitters = [];   // emitter: { p: V3, s: scale, start, period }
  const COPPER = 0xd07a3a;
  function fray(end, dir, r, nStrands, s, start) {
    const side = new V3().crossVectors(dir, new V3(0, 1, 0)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    const up = new V3().crossVectors(side, dir).normalize();
    for (let k = 0; k < nStrands; k++) {
      const a = rand() * 6.283, sp = 0.3 + rand() * 0.9, len = r * (3 + rand() * 6);
      const off = side.clone().multiplyScalar(Math.cos(a) * r * 0.6).add(up.clone().multiplyScalar(Math.sin(a) * r * 0.6));
      const p0 = end.clone().add(off);
      const p2 = p0.clone().add(dir.clone().multiplyScalar(len)).add(side.clone().multiplyScalar(Math.cos(a) * len * sp)).add(up.clone().multiplyScalar(Math.sin(a) * len * sp));
      const p1 = p0.clone().lerp(p2, 0.5).add(dir.clone().multiplyScalar(len * 0.2));
      if (p2.y < 0.02) p2.y = 0.02;
      copperGeos.push(paint(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, p1, p2), 6, r * 0.12, 4, false), COPPER));
      if (k % 3 === 0) emitters.push({ p: p2.clone(), s, start, period: 1.2 + rand() * 4 });
    }
    // the copper core showing where the insulation is stripped back
    copperGeos.push(paint(new THREE.TubeGeometry(new THREE.LineCurve3(end.clone().sub(dir.clone().multiplyScalar(r * 1.5)), end.clone()), 1, r * 0.7, 8, false), COPPER));
  }
  function cable(pts, r, colour, frayEnd, start = 0, arenaOk = false) {
    if (!arenaOk && pts.some((p) => Math.abs(p.x) < WX + 14 && p.z > WZ0 - 14 && p.z < WZ1 + 14 && p.y < 8)) return;   // nothing big lying across the room or the fight's floor
    const curve = new THREE.CatmullRomCurve3(pts);
    cableGeos.push(paint(new THREE.TubeGeometry(curve, Math.max(12, pts.length * 10), r, 8, false), colour));
    if (frayEnd) { const e = curve.getPoint(1), d = curve.getTangent(1).normalize(); fray(e, d, r, 10, r * 0.9, start); }
  }
  function sag(a, b, amount, n = 9, floor = 0) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= amount * 4 * t * (1 - t); p.y = Math.max(p.y, floor); pts.push(p); }
    return pts;
  }
  const near = parts.filter((p) => Math.hypot(p.x, p.z) < 900 && p.top);
  for (let n = 0; n < 90; n++) {
    const A = near[(rand() * near.length) | 0], r = clamp(A.s * (0.03 + rand() * 0.05), 0.15, 6);
    const kind = rand(); const a = A.top.clone();
    if (kind < 0.4) {          // from the top of a part down to the board, lying along it and frayed at the end
      const ang = rand() * 6.283, d = A.s * (1.5 + rand() * 3);
      const b = new V3(A.x + Math.cos(ang) * d, r, A.z + Math.sin(ang) * d);
      const pts = sag(a, b, A.s * 0.6, 9, r);
      pts.push(b.clone().add(new V3(Math.cos(ang) * d * 0.3, 0, Math.sin(ang) * d * 0.3)));
      cable(pts, r, pick(INSUL), true);
    } else if (kind < 0.7) {   // torn in the air: hangs from the top and ends half way down, spitting sparks
      const ang = rand() * 6.283, d = A.s * (0.5 + rand() * 1.2);
      const b = new V3(A.x + Math.cos(ang) * d, A.top.y * (0.25 + rand() * 0.4), A.z + Math.sin(ang) * d);
      const mid = a.clone().lerp(b, 0.5); mid.y = Math.min(a.y, b.y) - A.s * 0.2;
      cable([a, a.clone().lerp(mid, 0.5).setY(a.y - A.s * 0.1), mid, b], r, pick(INSUL), true);
    } else {                   // strung between two parts
      const B = near[(rand() * near.length) | 0]; if (B === A || A.top.distanceTo(B.top) > 600) continue;
      cable(sag(a, B.top.clone(), a.distanceTo(B.top) * (0.1 + rand() * 0.2), 12, r), r, pick(INSUL), false);
    }
  }
  // close by: thin cables pulled out from under the floor when it went, across the board, two of them into the pool
  const nearFrom = cableGeos.length, nearCopperFrom = copperGeos.length;
  for (let n = 0; n < 14; n++) {
    const side = n % 4, r = 0.03 + rand() * 0.04;
    let a, dir;
    if (side < 2) { const sx = side ? 1 : -1; a = new V3(sx * (WX + 0.4), 0.05, WZ0 + 8 + rand() * (WZ1 - WZ0 - 16)); dir = new V3(-sx, 0, (rand() - 0.5) * 0.8).normalize(); }
    else { const sz = side === 3 ? 1 : -1; a = new V3(-WX + 4 + rand() * (2 * WX - 8), 0.05, sz > 0 ? WZ1 + 0.4 : WZ0 - 0.4); dir = new V3((rand() - 0.5) * 0.8, 0, -sz).normalize(); }
    const len = 4 + rand() * 9, pts = [a];
    for (let k = 1; k <= 6; k++) { const p = a.clone().add(dir.clone().multiplyScalar(len * k / 6)); p.x += Math.sin(k * 1.7 + n) * 0.5; p.z += Math.cos(k * 1.3 + n) * 0.5; p.y = r; pts.push(p); }
    cable(pts, r, pick(INSUL), true, T_OPEN - 2 + rand() * 3, true);
  }
  for (const sx of [-1, 1]) {   // two that fall into the water: they short out on the mirror
    const a = new V3(sx * (PX + 5), 0.04, 4 * sx), b = new V3(sx * (PX - 1.2), -0.05, 2.5 * sx);
    cable([a, new V3(sx * (PX + 1.6), 0.04, 3.4 * sx), new V3(sx * (PX - 0.2), 0.0, 3 * sx), b], 0.05, 0x111111, true, T_RISE, true);
  }
  const cableMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.0, envMap: ruinEnv, envMapIntensity: 0.9 }));
  const copperMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 1.0, envMap: ruinEnv, envMapIntensity: 1.4, emissive: 0x401606, emissiveIntensity: 0.6 }));
  // far cables in one mesh; the thin ones on the floor in another, shown once the floor has gone
  const mk = (geos, mat) => { const m = new THREE.Mesh(keep(mergeGeometries(geos)), mat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; root.add(m); return m; };
  mk(cableGeos.slice(0, nearFrom), cableMat); mk(copperGeos.slice(0, nearCopperFrom), copperMat);
  const nearCables = new THREE.Group(); root.add(nearCables);
  nearCables.add(mk(cableGeos.slice(nearFrom), cableMat)); nearCables.add(mk(copperGeos.slice(nearCopperFrom), copperMat));
  nearCables.visible = false;
  cableGeos.forEach((g) => g.dispose()); copperGeos.forEach((g) => g.dispose());

  /* sparks: every emitter throws a spray of sparks every few seconds, all worked out on the GPU from the time */
  const SPK = 40, NE = emitters.length;
  const sO = new Float32Array(NE * SPK * 3), sP = new Float32Array(NE * SPK * 4), sR = new Float32Array(NE * SPK * 4);
  emitters.forEach((em, e) => {
    for (let k = 0; k < SPK; k++) {
      const i = e * SPK + k;
      sO.set([em.p.x, em.p.y, em.p.z], i * 3); sP.set([em.s, em.period, em.start, rand()], i * 4); sR.set([rand(), rand(), rand(), rand()], i * 4);
    }
  });
  const sGeo = keep(new THREE.BufferGeometry());
  sGeo.setAttribute('position', new THREE.BufferAttribute(sO, 3)); sGeo.setAttribute('aP', new THREE.BufferAttribute(sP, 4)); sGeo.setAttribute('aR', new THREE.BufferAttribute(sR, 4));
  const sparkMat = keep(new THREE.ShaderMaterial({
    uniforms: Object.assign({ uPx: { value: 600 } }, U), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aP, aR; uniform float uTime, uPx; varying float vL; varying float vA;
      void main(){
        float t = uTime - aP.z; float P = aP.y;
        float cyc = floor(t / P); float lt = t - cyc * P - aR.w * 0.18;
        float life = 0.35 + aR.z * 0.75;
        float on = step(0.0, t) * step(0.0, lt) * step(lt, life) * step(0.25, fract(sin(cyc * 7.13 + aP.w * 91.7) * 4375.85));
        float hs = fract(sin(cyc * 12.9898 + aP.w * 78.233) * 43758.5453);
        float a = 6.2832 * fract(aR.x + hs * 0.37);
        float up = 0.2 + aR.y * 1.3;
        vec3 dir = normalize(vec3(cos(a), up, sin(a)));
        float S = aP.x;
        float sp = (2.0 + aR.z * 5.0) * S;
        vec3 p = position + dir * sp * lt - vec3(0.0, 5.0 * S * lt * lt, 0.0);
        p.y = max(p.y, 0.01);
        vL = lt / life; vA = on;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = on * max(1.5, (0.05 * S + 0.012) * uPx / -mv.z) * (1.0 - vL * 0.6);
      }`,
    fragmentShader: `varying float vL; varying float vA;
      void main(){ if (vA < 0.5) discard; vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard;
        vec3 col = mix(vec3(6.0, 5.2, 3.6), vec3(3.0, 0.9, 0.15), vL) * (1.0 - smoothstep(0.05, 0.25, d));
        gl_FragColor = vec4(col * (1.0 - vL * 0.7), 1.0); }`,
  }));
  const sparks = new THREE.Points(sGeo, sparkMat); sparks.frustumCulled = false; sparks.renderOrder = 5; root.add(sparks);

  /* one-off bursts (the lamps into the water), worked out here on the CPU */
  const NBU = 360, buP = new Float32Array(NBU * 3), buV = new Float32Array(NBU * 3), buL = new Float32Array(NBU), buS = new Float32Array(NBU);
  for (let i = 0; i < NBU; i++) buP[i * 3 + 1] = -1e4;
  const buGeo = keep(new THREE.BufferGeometry()); buGeo.setAttribute('position', new THREE.BufferAttribute(buP, 3)); buGeo.setAttribute('aL', new THREE.BufferAttribute(buL, 1));
  const burstMat = keep(new THREE.ShaderMaterial({
    uniforms: { uPx: sparkMat.uniforms.uPx }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aL; uniform float uPx; varying float vL; void main(){ vL = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = step(0.001, aL) * max(1.5, 0.05 * uPx / -mv.z); }`,
    fragmentShader: `varying float vL; void main(){ if (vL <= 0.0) discard; vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard; gl_FragColor = vec4(mix(vec3(3.0, 0.9, 0.2), vec3(6.0, 6.0, 5.0), vL), 1.0); }`,
  }));
  const burstPts = new THREE.Points(buGeo, burstMat); burstPts.frustumCulled = false; burstPts.renderOrder = 5; root.add(burstPts);
  let buNext = 0;
  function burst(p, n, speed) {
    for (let k = 0; k < n; k++) {
      const i = buNext; buNext = (buNext + 1) % NBU;
      const a = rand() * 6.283, u = 0.2 + rand();
      buP[i * 3] = p.x; buP[i * 3 + 1] = p.y; buP[i * 3 + 2] = p.z;
      const sp = speed * (0.4 + rand());
      buV[i * 3] = Math.cos(a) * sp; buV[i * 3 + 1] = u * sp; buV[i * 3 + 2] = Math.sin(a) * sp;
      buL[i] = 1; buS[i] = 0.5 + rand() * 0.9;
    }
  }
  function stepBursts(dt) {
    for (let i = 0; i < NBU; i++) {
      if (buL[i] <= 0) continue;
      buL[i] -= dt / buS[i]; buV[i * 3 + 1] -= 9.8 * dt;
      buP[i * 3] += buV[i * 3] * dt; buP[i * 3 + 1] = Math.max(-0.02, buP[i * 3 + 1] + buV[i * 3 + 1] * dt); buP[i * 3 + 2] += buV[i * 3 + 2] * dt;
      if (buL[i] <= 0) { buL[i] = 0; buP[i * 3 + 1] = -1e4; }
    }
    buGeo.attributes.position.needsUpdate = true; buGeo.attributes.aL.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ */
  /* lightning between the giants                                        */
  /* ------------------------------------------------------------------ */
  const boltMat = keep(new THREE.LineBasicMaterial({ color: new THREE.Color(0xd8e4ff).multiplyScalar(8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const boltGeo = keep(new THREE.BufferGeometry()); boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(200 * 3), 3));
  const bolt = new THREE.LineSegments(boltGeo, boltMat); bolt.frustumCulled = false; bolt.visible = false; root.add(bolt);
  const boltLight = new THREE.PointLight(0xc8d8ff, 0, 0, 1.0); root.add(boltLight);
  let boltNext = T_OPEN + 2.5, boltT = -1, flash = 0;
  const tall = parts.filter((p) => p.top && Math.hypot(p.x, p.z) > 100 && Math.hypot(p.x, p.z) < 1800);
  function strike() {
    const A = tall[(rand() * tall.length) | 0], a = A.top.clone(), b = a.clone().add(new V3((rand() - 0.5) * 400, 300 + rand() * 500, (rand() - 0.5) * 400));
    const arr = boltGeo.attributes.position.array; let n = 0;
    const seg = (p, q, depth, amp) => {
      if (n >= 196) return;
      if (depth === 0) { arr.set([p.x, p.y, p.z, q.x, q.y, q.z], n * 3); n += 2; return; }
      const m = p.clone().lerp(q, 0.5).add(new V3((rand() - 0.5) * amp, (rand() - 0.5) * amp * 0.5, (rand() - 0.5) * amp));
      seg(p, m, depth - 1, amp * 0.55); seg(m, q, depth - 1, amp * 0.55);
      if (depth === 3 && rand() < 0.6) { const br = m.clone().add(new V3((rand() - 0.5) * amp * 1.5, -amp * rand(), (rand() - 0.5) * amp * 1.5)); seg(m, br, depth - 2, amp * 0.4); }
    };
    seg(b, a, 6, a.distanceTo(b) * 0.25);
    boltGeo.setDrawRange(0, n); boltGeo.attributes.position.needsUpdate = true;
    boltLight.position.copy(a).lerp(b, 0.3);
    boltT = 0; flash = 1;
    onEvent('lightning');
  }

  /* ------------------------------------------------------------------ */
  /* state, timeline, tick                                               */
  /* ------------------------------------------------------------------ */
  let t = 0, running = false, sent = {}, savedFar = null, savedShadow = null;
  const _cam = new V3();
  const inBasin = (x, z) => Math.abs(x) < PX && Math.abs(z - PZC) < PZH;
  function canStand(x, z) {
    if (t >= T_OPEN) return true;
    if (inBasin(x, z)) return t >= T_RISE;
    const inside = Math.abs(x) < WX - 0.3 && z > WZ0 + 0.3 && z < WZ1 - 0.3;
    if (inside) return true;
    for (const w of wallPass) {   // still in the way?
      if (w.axis === 'x' && Math.sign(x) === Math.sign(w.at) && Math.abs(x) >= WX - 0.3 && z >= w.lo - 1 && z <= w.hi + 1 && t < w.t) return false;
      if (w.axis === 'z' && Math.sign(z - (WZ0 + WZ1) / 2) === Math.sign(w.at - (WZ0 + WZ1) / 2) && (z <= WZ0 + 0.3 || z >= WZ1 - 0.3) && x >= w.lo - 1 && x <= w.hi + 1 && t < w.t) return false;
    }
    return t >= T_WALLS_DOWN - 0.5 || !(Math.abs(x) < WX + 2 && z > WZ0 - 2 && z < WZ1 + 2);
  }
  function phase() { return t < T_TEAR ? 'calm' : (t < T_OPEN ? 'tearing' : 'open'); }
  function glitch() {
    if (!running) return 0;
    const pre = t > T_TEAR - 1.2 && t < T_TEAR ? 0.35 * (Math.sin(t * 23) > 0.5 ? 1 : 0.15) : 0;
    const tear = t >= T_TEAR && t < T_OPEN ? 0.22 + 0.25 * Math.max(0, Math.sin(t * 17)) + (t < T_TEAR + 0.35 ? 0.5 : 0) : 0;
    return Math.max(pre, tear, flash * 0.3);
  }
  const ROOF = (k) => sstep(T_TEAR, T_TEAR + 4.2, k);   // how much of the roof has gone
  const lampK = (L) => { const a = t - L.t0; if (a < -1.2) return 1; if (a < 0.2) return Math.random() < 0.45 ? 1.15 : 0.08; return 0; };
  const roomHemis = []; room.traverse((o) => { if (o.isHemisphereLight) roomHemis.push(o); });
  function tick(dt) {
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    if (running) t += dt;
    U.uTime.value = t; R.waters.uni.uTime.value = t;
    if (camera) { camera.getWorldPosition(_cam); U.uCam.value.copy(_cam); R.waters.uni.uCam.value.set(_cam.x / K, _cam.y / K, _cam.z / K + OZ); }
    const roof = ROOF(t), open = sstep(T_TEAR + 1, T_OPEN, t);
    U.uOpen.value = open;
    U.uFreeze.value = sstep(T_FREEZE0, T_FREEZE1, t);
    // the room's surfaces swap for their blocks as they start to go; everything loose spirals up
    for (const s of shell) { const g = t >= s.ts; if (g !== s.gone) { s.gone = g; for (const m of s.sf.meshes) m.visible = !g; } }
    if (dt > 0 || t === 0 || running) { stepDebris(); syncBalls(); }
    // the room's lamps: steady, a stutter, gone with their panels
    let li = 0;
    for (const L of roomLamps) {
      const k = lampK(L), l = L.l;
      l.ra.intensity = l.ra.userData.i0 * k; l.sp.intensity = l.sp.userData.i0 * k; l.bounce.intensity = l.bounce.userData.i0 * k * (1 - U.uFreeze.value);
      l.p.material.color.copy(l.c).multiplyScalar(k);
      U.uLP.value[li].copy(L.p); U.uLC.value[li].setRGB(0.95, 1, 0.96).multiplyScalar(l.sp.userData.i0 * 0.35 * k);
      li++;
    }
    for (const h of roomHemis) h.intensity = h.userData.i0 * (1 - roof);
    // the water: the room's until it freezes, then the mirror, rising to the brim
    for (const w of roomWaters) w.visible = t < T_FREEZE1 + 0.1;
    water.position.y = WATER_Y + 0.01 + (-0.01 - WATER_Y - 0.01) * sstep(T_FREEZE1, T_RISE, t);
    nearCables.visible = t >= T_FLOOR + 1;
    // light from outside: the void's sky, a low cold key, and the lightning
    flash = Math.max(0, flash - dt * 2.6);
    if (running && t > boltNext) { strike(); boltNext = t + 4 + rand() * 9; }
    if (boltT >= 0) { boltT += dt; bolt.visible = boltT < 0.09 || (boltT > 0.16 && boltT < 0.24); if (boltT > 0.3) { bolt.visible = false; boltT = -1; } if (boltT > 0.16 && boltT < 0.2) flash = Math.max(flash, 0.8); }
    boltLight.intensity = flash * 3e4;
    const inK = 1 - roof;
    const addC = (c, a, k) => { c.r += a.r * k; c.g += a.g * k; c.b += a.b * k; };
    addC(U.uSky.value.copy(OUT_SKY).lerp(IN_SKY, inK), FLASH_C, flash * 1.2);
    addC(U.uGnd.value.copy(OUT_GND).lerp(IN_GND, inK), FLASH_C, flash * 0.6);
    addC(U.uDirC.value.copy(OUT_DIR).multiplyScalar(roof), FLASH_C, flash * 1.5);
    U.uFlash.value = flash;
    hemi.color.copy(OUT_SKY).multiplyScalar(roof); addC(hemi.color, FLASH_C, flash * 1.2);
    hemi.groundColor.copy(OUT_GND).multiplyScalar(roof); hemi.intensity = 1;
    sun.color.copy(U.uDirC.value); sun.intensity = 1;
    for (const L of ruinLamps) { const f = roof * L.k * (0.8 + 0.2 * Math.sin(t * 2.3 + L.ph)) * (Math.sin(t * 13 + L.ph * 5) > -0.93 ? 1 : 0.3); L.l.intensity = 260 * f; L.b.material.color.copy(L.c).multiplyScalar(3.2 * f); }
    stepBursts(dt);
    if (renderer) sparkMat.uniforms.uPx.value = renderer.domElement.height / (2 * Math.tan((camera ? (camera.fovEff || camera.fov) : 70) * Math.PI / 360));
    if (!sent.tear && t >= T_TEAR) { sent.tear = true; onEvent('tear'); }
    if (!sent.frozen && t >= T_FREEZE1) { sent.frozen = true; onEvent('frozen'); }
    if (!sent.open && t >= T_OPEN) { sent.open = true; onEvent('open'); }
  }

  return {
    root, floorY: 0, radius: 22, canStand, spawn: { x: 0, z: 25, yaw: 0 },
    background: new THREE.Color(FOG), fog: new THREE.FogExp2(FOG, FOG_D),
    tick: (dt) => tick(dt),
    enter(opts = {}) {
      t = opts.at || 0; running = true; boltNext = Math.max(T_OPEN + 2.5, t + 3);
      sent = { tear: t >= T_TEAR, frozen: t >= T_FREEZE1, open: t >= T_OPEN };
      if (camera && savedFar === null) { savedFar = camera.far; camera.far = Math.max(camera.far, 9000); camera.updateProjectionMatrix(); }
      if (renderer && savedShadow === null) { savedShadow = renderer.shadowMap.enabled; renderer.shadowMap.enabled = true; }
      tick(0);
    },
    exit() {
      running = false;
      if (camera && savedFar !== null) { camera.far = savedFar; camera.updateProjectionMatrix(); savedFar = null; }
      if (renderer && savedShadow !== null) { renderer.shadowMap.enabled = savedShadow; savedShadow = null; }
    },
    dispose() { root.removeFromParent(); for (const d of disposables) d.dispose && d.dispose(); },
    phase, glitch,
    get time() { return t; },
  };
}
