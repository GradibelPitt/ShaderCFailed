// The final boss's body (js/finalboss.js drives it): a great black cube hanging over the floor, three small cubes to a side. Every face
// of every small cube is a panel of red lamps in a black lattice frame, bright marks at its corners; splinters of the same stuff drift
// round it, and sheets of red grid. At its heart, shut in, is the core.
// It can come apart at any moment: the small cubes draw away from one another, nine of them (the eight corners and the one underneath)
// leave to do its striking, and while it is open the core shows and can be shot. Shut, only the shell can be hit.
// It stands in for the body js/fb_boss.js built, and hands js/finalboss.js the same things under the same names (`wings` are now the
// nine striking cubes; `layWing` puts one where its `tipP` says), plus: update(), ray(), flash(), setVisible(), reset(), makeAnchor().
// Boss space: built at scale 1 round the origin, y up; js/finalboss.js scales the whole by ARENA.K.
'use strict';
import * as THREE from 'three';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// S: a small cube's edge; SEAM: the gap between them shut; SPREAD: how much further apart they stand open; HY: the middle's height;
// CORE: the core's radius (all at scale 1)
export const CUBE = { S: 2.5, SEAM: 0.09, SPREAD: 3.1, HY: 8.8, CORE: 1.15, STRIKERS: 9 };

/* ------------------------------------------------------------------ the panels' surface */
// One material for every cube and splinter. Each instance carries aFx: x a number of its own (so no two panels blink alike), y how
// hot it is (0..1: white-hot before a strike, or just hit), z how much power it has (0 dark .. 1 lit).
function panelMaterial(env) {
  const U = { uTime: { value: 0 }, uRate: { value: 1 }, uGain: { value: 1 } };
  const m = new THREE.MeshStandardMaterial({ color: 0x08080a, metalness: 0.82, roughness: 0.4, envMap: env || null, envMapIntensity: 0.9 });
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFx;\nvarying vec2 vCUv;\nvarying vec3 vFx;\nvarying vec3 vCN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCUv = uv; vFx = aFx; vCN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vCUv; varying vec3 vFx; varying vec3 vCN;
uniform float uTime, uRate, uGain;
float cbH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 cbEmis = vec3(0.0); float cbRough = 0.4;
{
  vec2 p = vCUv * 2.0 - 1.0, ap = abs(p); float edge = max(ap.x, ap.y);
  float face = dot(abs(vCN), vec3(1.0, 2.0, 3.0)) + step(0.0, dot(vCN, vec3(1.0))) * 3.0;
  float seed = vFx.x, hot = vFx.y, pw = vFx.z;
  // the panel of lamps: 9 by 9, each a small square; every lamp rolls a new brightness on a beat of its own
  const float PN = 0.74, NL = 9.0;
  float inP = step(edge, PN);
  vec2 g = (p / PN * 0.5 + 0.5) * NL, ci = floor(g), cf = fract(g);
  float lamp = smoothstep(0.08, 0.15, cf.x) * smoothstep(0.92, 0.85, cf.x) * smoothstep(0.08, 0.15, cf.y) * smoothstep(0.92, 0.85, cf.y);
  float h = cbH(ci + face * 17.0 + seed * 91.0);
  float tick = floor(uTime * (0.25 + 0.9 * h) * uRate + h * 10.0);
  float b = cbH(ci * 1.7 + vec2(tick, face) + seed * 13.0);
  // (big soft patches over the lamps, so some quarters of a panel are bright and some nearly out)
  vec2 q4 = floor(g / 3.0); float ptc = cbH(q4 + face * 5.0 + seed * 7.0 + floor(uTime * 0.2 * uRate + seed * 3.0));
  float lum = mix(0.05, 1.0, smoothstep(0.30, 0.72, b)) * (0.35 + 0.9 * ptc);
  // each lamp is itself a little grid of four
  vec2 sf = fract(cf * 2.0); float sub = 0.72 + 0.28 * step(0.12, sf.x) * step(0.12, sf.y);
  vec3 red = vec3(1.0, 0.045, 0.03), whit = vec3(1.0, 0.55, 0.42);
  cbEmis += inP * lamp * sub * (red * lum * 2.7 * pw + whit * hot * 6.0);
  // a thin lit line round the panel
  float ring = smoothstep(0.020, 0.008, abs(edge - (PN + 0.035)));
  cbEmis += ring * red * (0.5 * pw + 2.0 * hot);
  // the frame: black, a fine lattice in it
  vec2 lf = fract(vCUv * 30.0); float lat = 1.0 - step(0.14, lf.x) * step(0.14, lf.y);
  float frame = 1.0 - inP;
  diffuseColor.rgb = mix(vec3(0.004), vec3(0.020, 0.018, 0.020) + lat * 0.030, frame);
  cbRough = mix(0.22, 0.36 + lat * 0.25, frame);
  cbEmis += frame * lat * red * 0.05 * pw;
  // marks at the corners: two short bright strokes along the edges (four cubes' marks make a cross where they meet)
  float band = smoothstep(0.925, 0.94, edge) * smoothstep(0.975, 0.96, edge);
  float corner = step(0.66, min(ap.x, ap.y));
  cbEmis += band * corner * vec3(1.0, 0.16, 0.12) * (2.2 * pw + 5.0 * hot);
  cbEmis *= uGain;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cbRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cbEmis;');
  };
  return m;
}
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 1, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
function gridTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.clearRect(0, 0, S, S);
  const R = mulberry32(77), N = 16, q = S / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const d = Math.hypot(i - N / 2 + 0.5, j - N / 2 + 0.5) / (N / 2), a = Math.max(0, 1 - d * d) * (R() < 0.45 ? 0.5 * R() : 0.06); g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(i * q + 2, j * q + 2, q - 4, q - 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildBoss(scene, env) {
  const R = mulberry32(2026), rr = (a, b) => a + R() * (b - a);
  const BOSS = new THREE.Group(); scene.add(BOSS);
  const ROOT = new THREE.Group(); ROOT.position.set(0, CUBE.HY, 0); BOSS.add(ROOT);       // the cube's middle: hovers, tilts, turns
  const TORSO = new THREE.Group(); TORSO.position.set(0, CUBE.HY, 0); BOSS.add(TORSO);     // (kept for js/finalboss.js: nothing is drawn on these)
  const HEAD = new THREE.Group(); ROOT.add(HEAD);
  const mat = panelMaterial(env), U = mat.userData.U;
  const M = {
    panel: mat,
    porc: new THREE.MeshStandardMaterial({ color: 0x0a0a0c, metalness: 0.85, roughness: 0.3, emissive: new THREE.Color(0.5, 0.02, 0.015), envMap: env || null, envMapIntensity: 0.9 }),   // (the anchors' shards)
    flesh: { emissiveIntensity: 0 }, crownGlow: { color: new THREE.Color() },             // (old names js/finalboss.js still writes to)
    core: { color: new THREE.Color(0, 0, 0) },                                            // its red channel is read as how bright the core burns
  };

  /* ---------- the core: a burning ball in a turning cage ---------- */
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.01, 0.01) });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), coreMat); core.scale.setScalar(CUBE.CORE); ROOT.add(core);
  const cageMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.0, 0.0) });
  const cages = [];
  for (let i = 0; i < 3; i++) { const s = 1.32 + i * 0.2, c = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s, s, s)), new THREE.LineBasicMaterial({ color: new THREE.Color(2.5, 0.2, 0.15), transparent: true, opacity: 0.9 })); core.add(c); cages.push(c); }
  { const inner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), cageMat); inner.visible = false; core.add(inner); }
  const coreLight = new THREE.PointLight(0xff1a10, 0, 90, 1.5); coreLight.position.set(0, CUBE.HY, 0); BOSS.add(coreLight);
  const haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff1408, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); haze.scale.setScalar(30); ROOT.add(haze);

  /* ---------- the 26 small cubes ---------- */
  const BOXG = new THREE.BoxGeometry(1, 1, 1);
  const N = 26, cubes = [];
  const shellG = BOXG.clone(), shellFx = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); shellFx.setUsage(THREE.DynamicDrawUsage); shellG.setAttribute('aFx', shellFx);
  const shell = new THREE.InstancedMesh(shellG, mat, N); shell.frustumCulled = false; shell.castShadow = true; shell.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shell);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    const i = cubes.length, corner = Math.abs(x) + Math.abs(y) + Math.abs(z) === 3, under = !x && y === -1 && !z;
    cubes.push({ i, home: new V3(x, y, z), q: new Q4(), seed: R(), heat: 0, pow: 0, striker: corner || under, te: null,
      wob: new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)), ph: rr(0, TAU), pos: new V3(), quat: new Q4(), m: new M4(), inv: new M4(), docked: true,
      vel: new V3(), av: new V3(), rest: false });
  }
  const rootQ = new Q4(), rootP = new V3(), rootS = new V3(), _p = new V3(), _q = new Q4(), _q2 = new Q4(), _s = new V3(), _m = new M4(), _v = new V3(), _e = new THREE.Euler(), _ax = new V3();
  const AXES = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
  const ST = { open: 0, power: 0, time: 0, p2: false, twist: null, twistIn: 3, collapse: false, dead: false, visible: true, hy: CUBE.HY };

  /* ---------- splinters round it, a crust of them on its top, sheets of grid ---------- */
  const NF = 84, NCR = 46, fragG = BOXG.clone(), fragFx = new THREE.InstancedBufferAttribute(new Float32Array((NF + NCR) * 3), 3); fragFx.setUsage(THREE.DynamicDrawUsage); fragG.setAttribute('aFx', fragFx);
  const frag = new THREE.InstancedMesh(fragG, mat, NF + NCR); frag.frustumCulled = false; frag.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(frag);
  const frags = [];
  for (let i = 0; i < NF; i++) { const flat = R() < 0.4, s = flat ? rr(0.35, 1.15) : rr(0.12, 0.42);
    frags.push({ r: rr(7.5, 19), a: rr(0, TAU), y: rr(-6.5, 8.5) * (R() < 0.3 ? 1.5 : 1), w: rr(0.02, 0.09) * (R() < 0.5 ? -1 : 1), sc: flat ? new V3(s, s * rr(0.05, 0.16), s * rr(0.5, 1)) : new V3(s, s, s), tilt: new THREE.Euler(rr(-0.5, 0.5), rr(0, TAU), rr(-0.5, 0.5)), spin: rr(-0.25, 0.25), ph: rr(0, TAU), seed: R() }); }
  const crust = [];
  for (let i = 0; i < NCR; i++) { const top = cubes.filter((c) => c.home.y === 1), host = top[Math.floor(R() * top.length)], s = rr(0.12, 0.34) * (R() < 0.2 ? 1.6 : 1), h = s * rr(0.5, 2.2);
    crust.push({ host, o: new V3(rr(-0.42, 0.42), 0.5 + h / 2 - 0.01, rr(-0.42, 0.42)), sc: new V3(s, h, s * rr(0.7, 1.3)), seed: R() }); }
  const GT = gridTex(), sheets = [];
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: GT, color: new THREE.Color(2.4, 0.12, 0.08), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.frustumCulled = false; scene.add(m); sheets.push({ m, r: rr(8.5, 15), a: rr(0, TAU), y: rr(-5, 7), w: rr(0.015, 0.05) * (i % 2 ? 1 : -1), s: rr(5, 11), ph: rr(0, TAU), tilt: rr(-0.5, 0.5) }); }

  /* ---------- the nine that strike (js/finalboss.js moves each one's tipP; here it is drawn there) ---------- */
  const beamG = new THREE.BoxGeometry(1, 1, 1);
  const wings = [];
  for (const c of cubes) if (c.striker) {
    const g = new THREE.Group(); scene.add(g);
    const glow = new THREE.Object3D(); glow.visible = false; g.add(glow);          // (only its `visible` is read: the cube goes white-hot)
    const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.35, 0.2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); beam.frustumCulled = false; beam.visible = false; g.add(beam);
    const sheet = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.06, 0.04), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sheet.frustumCulled = false; sheet.visible = false; g.add(sheet);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2010, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(halo);
    const te = { i: wings.length, c, g, glow, beam, sheet, halo, tipP: new V3(), base: new V3(), out: new V3(1, 0, 0), back: new V3(0, 0, -1), low: 0, mode: 'idle', t: 0, live: true, dock: 1, lt: 0, fq: new Q4(), fav: new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)), slotP: new V3(), slotQ: new Q4(),
      rootFn: (w) => { w.base.copy(rootP); } };
    c.te = te; wings.push(te);
  }

  // a cube's place in the cube's own space: its home (with the layer that is turning turned), spread by how open it is
  function localOf(c, pos, quat) {
    const d = CUBE.S + CUBE.SEAM + CUBE.SPREAD * ST.open;
    pos.copy(c.home).multiplyScalar(d); quat.copy(c.q);
    const tw = ST.twist;
    if (tw && Math.round(c.home.getComponent(tw.axis)) === tw.layer) { _q2.setFromAxisAngle(AXES[tw.axis], tw.dir * Math.PI / 2 * ease(tw.t / tw.dur)); pos.applyQuaternion(_q2); quat.premultiply(_q2); }
    if (ST.open > 0.001) {                                                          // open: each drifts and rocks a little on its own
      const o = ST.open, t = ST.time;
      pos.x += Math.sin(t * 0.7 + c.ph) * 0.22 * o; pos.y += Math.sin(t * 0.9 + c.ph * 2.0) * 0.22 * o; pos.z += Math.cos(t * 0.6 + c.ph * 1.3) * 0.22 * o;
      _e.set(c.wob.x * 0.22 * o * Math.sin(t * 0.5 + c.ph), c.wob.y * 0.3 * o * Math.sin(t * 0.4 + c.ph * 1.7), c.wob.z * 0.22 * o * Math.cos(t * 0.45 + c.ph)); quat.multiply(_q2.setFromEuler(_e));
    }
  }
  function endTwist() {
    const tw = ST.twist; _q2.setFromAxisAngle(AXES[tw.axis], tw.dir * Math.PI / 2);
    for (const c of cubes) if (Math.round(c.home.getComponent(tw.axis)) === tw.layer) { c.home.applyQuaternion(_q2); c.home.set(Math.round(c.home.x), Math.round(c.home.y), Math.round(c.home.z)); c.q.premultiply(_q2).normalize(); }
    ST.twist = null;
  }
  function setFx(attr, i, seed, heat, pow) { attr.array[i * 3] = seed; attr.array[i * 3 + 1] = heat; attr.array[i * 3 + 2] = pow; }

  /* ---------- every frame (js/finalboss.js: bossTick) ----------
     st: { open: 0|1 wanted, p2, flare, stagger, state, deadT, intro (seconds into the entrance, or -1), title } */
  function update(dt, time, st) {
    ST.time = time; ST.p2 = !!st.p2; ST.dead = st.state === 'dead';
    const intro = st.intro == null ? -1 : st.intro;
    // how open: wanted by the fight; in the entrance it opens once to show the core
    let want = st.open ? 1 : 0;
    if (intro >= 0) want = intro > 5.6 && intro < 8.9 ? 1 : 0;
    if (st.title) want = 0;
    if (ST.dead) want = 1;
    ST.open += clamp(want - ST.open, -dt / (st.p2 ? 0.7 : 0.95), dt / (st.p2 ? 0.45 : 0.6));
    // power: nearly dark asleep; in the entrance it comes on from the bottom row up; dead, it goes out
    let pw = 1;
    if (st.title) pw = 0.05; else if (intro >= 0) pw = -1; else if (ST.dead) pw = st.deadT < 3 ? (Math.random() < 0.5 ? 1.4 : 0.15) : Math.max(0, 1 - (st.deadT - 3) * 0.5);
    ST.power = pw < 0 ? ease((intro - 0.8) / 4) : pw;
    U.uTime.value = time; U.uRate.value = (st.p2 ? 2.4 : 1) * (1 + (st.flare || 0) * 1.5) * (st.stagger ? 4 : 1); U.uGain.value = (st.p2 ? 1.25 : 1) * (1 + (st.flare || 0) * 0.35);
    // the whole: hovering, tilted on a corner, turning slowly; staggered it sags and shudders
    const sag = st.stagger ? 1 : 0;
    ST.hy = lerp(ST.hy, CUBE.HY - sag * 2.2, 1 - Math.exp(-2 * dt));
    ROOT.position.y = ST.hy + Math.sin(time * 0.6) * 0.25 + (sag ? Math.sin(time * 31) * 0.05 : 0);
    ROOT.rotation.set(0.42 + Math.sin(time * 0.23) * 0.07, time * (st.p2 ? 0.2 : 0.11), 0.30 + Math.sin(time * 0.19 + 1) * 0.06, 'YXZ');
    coreLight.position.y = ROOT.position.y;
    BOSS.updateMatrixWorld(true); ROOT.matrixWorld.decompose(rootP, rootQ, rootS);
    // a layer turns now and then while it is shut
    if (ST.twist) { ST.twist.t += dt; if (ST.twist.t >= ST.twist.dur) endTwist(); }
    else if (ST.open < 0.01 && !ST.dead && !st.title && !ST.collapse) { ST.twistIn -= dt; if (ST.twistIn <= 0) { ST.twist = { axis: Math.floor(Math.random() * 3), layer: Math.floor(Math.random() * 3) - 1, dir: Math.random() < 0.5 ? 1 : -1, t: 0, dur: st.p2 ? 0.45 : 0.7 }; ST.twistIn = st.p2 ? 0.5 + Math.random() : 1.6 + Math.random() * 2.6; } }
    // dead: after the burst the cubes drop where they are
    if (ST.dead && st.deadT > 3 && !ST.collapse) { ST.collapse = true; for (const c of cubes) { c.vel.copy(c.pos).sub(rootP).normalize().multiplyScalar(4 + Math.random() * 5); c.vel.y += 2; c.av.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3); c.rest = false; } }
    const size = CUBE.S * rootS.x, half = size / 2;
    for (const c of cubes) {
      c.heat = Math.max(0, c.heat - dt * 3.5);
      const rowPow = pw < 0 ? ease((intro - 0.9 - (c.home.y + 1) * 1.1) / 1.0) : ST.power;
      c.pow = rowPow * (ST.collapse && c.rest ? 0.25 : 1);
      if (ST.collapse) {
        if (!c.rest) { c.vel.y -= 9.8 * dt; c.pos.addScaledVector(c.vel, dt); _ax.copy(c.av); const al = _ax.length(); if (al > 1e-4) c.quat.premultiply(_q2.setFromAxisAngle(_ax.multiplyScalar(1 / al), al * dt)).normalize();
          if (c.pos.y < half * 1.25) { c.pos.y = half * 1.25; if (Math.abs(c.vel.y) < 2.5) { c.rest = true; } c.vel.y *= -0.25; c.vel.x *= 0.5; c.vel.z *= 0.5; c.av.multiplyScalar(0.4); } }
        c.m.compose(c.pos, c.quat, _s.setScalar(size)); c.docked = true;
      } else {
        localOf(c, _p, _q); _p.multiplyScalar(rootS.x).applyQuaternion(rootQ).add(rootP); _q.premultiply(rootQ);
        if (c.te) { c.te.slotP.copy(_p); c.te.slotQ.copy(_q); if (c.te.dock >= 1) { c.pos.copy(_p); c.quat.copy(_q); c.m.compose(c.pos, c.quat, _s.setScalar(size)); } }   // (a striker away from its place is laid by layWing)
        else { c.pos.copy(_p); c.quat.copy(_q); c.m.compose(c.pos, c.quat, _s.setScalar(size)); }
        c.docked = !c.te || c.te.dock >= 0.5;
      }
      shell.setMatrixAt(c.i, c.m); c.inv.copy(c.m).invert();
      setFx(shellFx, c.i, c.seed, Math.min(1, c.heat + (c.te && c.te.hot ? c.te.hot : 0)), c.pow);
    }
    shell.instanceMatrix.needsUpdate = true; shellFx.needsUpdate = true;
    // the core: dim shut, burning open; brighter the brighter js/finalboss.js sets M.core.color
    const drive = clamp(M.core.color.r / 4, 0, 4), ck = (0.25 + ST.open * 2.2) * (0.35 + drive) * (ST.dead && st.deadT > 3 ? 0 : 1) * (st.title ? 0.15 : 1);
    coreMat.color.setRGB(ck * 0.95, ck * (0.05 + 0.35 * sag), ck * (0.03 + 0.22 * sag));
    core.rotation.set(time * 0.7, time * 0.9, 0); cages.forEach((c, i) => { c.rotation.set(time * (0.5 + i * 0.3) * (i % 2 ? -1 : 1), time * (0.4 + i * 0.2), time * 0.3 * i); c.material.opacity = 0.25 + 0.75 * ST.open; });
    haze.material.opacity = (0.05 + 0.10 * ST.open) * ST.power;
    // the splinters and the crust
    const pwF = ST.power;
    for (let i = 0; i < NF; i++) { const f = frags[i], a = f.a + time * f.w, rad = f.r + ST.open * 2.5 + Math.sin(time * 0.3 + f.ph) * 0.4;
      _p.set(Math.cos(a) * rad, f.y + Math.sin(time * 0.4 + f.ph) * 0.5, Math.sin(a) * rad).multiplyScalar(rootS.x).add(rootP);
      if (ST.collapse) _p.y = Math.max(0.1, _p.y - Math.max(0, st.deadT - 3) * Math.max(0, st.deadT - 3) * 4.9);
      _e.set(f.tilt.x + time * f.spin, f.tilt.y + time * f.spin * 0.7, f.tilt.z); _q.setFromEuler(_e);
      _m.compose(_p, _q, _s.copy(f.sc).multiplyScalar(rootS.x)); frag.setMatrixAt(i, _m); setFx(fragFx, i, f.seed, 0, pwF * (0.55 + 0.45 * Math.sin(time * 0.8 + f.ph * 5))); }
    for (let i = 0; i < NCR; i++) { const k = crust[i], h = k.host; _m.compose(k.o, _q.identity(), k.sc); _m.premultiply(h.m); frag.setMatrixAt(NF + i, _m); setFx(fragFx, NF + i, k.seed, h.heat, h.pow); }
    frag.instanceMatrix.needsUpdate = true; fragFx.needsUpdate = true;
    for (const s of sheets) { const a = s.a + time * s.w; s.m.position.set(Math.cos(a) * s.r, s.y + Math.sin(time * 0.3 + s.ph), Math.sin(a) * s.r).multiplyScalar(rootS.x).add(rootP); s.m.rotation.set(s.tilt, -a + Math.PI / 2 + s.tilt, s.tilt * 0.5); s.m.scale.setScalar(s.s * rootS.x * (1 + 0.12 * ST.open));
      s.m.material.opacity = ST.power * (0.16 + 0.14 * Math.sin(time * 1.3 + s.ph)) * (Math.sin(time * 7 + s.ph * 9) > -0.96 ? 1 : 0.2) * (ST.collapse ? 0 : 1); }
    const vis = ST.visible; shell.visible = vis; frag.visible = vis; for (const s of sheets) s.m.visible = vis;
  }

  /* ---------- a striking cube (js/finalboss.js: tentTick, after it has moved te.tipP) ---------- */
  const FLOORY = 0.45;
  function layWing(te, time, K) {
    const dt = clamp(time - te.lt, 0, 0.1); te.lt = time;
    const c = te.c, size = CUBE.S * K, half = size / 2;
    const home = te.mode === 'idle' || te.mode === 'dormant' || te.mode === 'limp';
    te.dock = home ? Math.min(1, te.dock + dt * 1.1) : Math.max(0, te.dock - dt * 5);
    te.hot = lerp(te.hot || 0, te.glow.visible ? 1 : 0, 1 - Math.exp(-10 * dt));
    te.beam.visible = te.sheet.visible = false; te.halo.material.opacity = 0;
    if (ST.collapse) return;                                                        // dead: update() has it falling
    if (te.dock >= 1) { te.tipP.copy(te.slotP); te.fq.copy(te.slotQ); return; }      // in its place in the cube: update() lays it
    // on its own: where tipP says (never sunk in the floor); it turns as it flies, and squares up flat to land or to sweep
    const flat = te.mode === 'strike' || te.mode === 'lie' || te.mode === 'sweepLow' || te.mode === 'sweep';
    if (flat) { _q.setFromAxisAngle(_ax.set(0, 1, 0), Math.atan2(te.tipP.x, te.tipP.z)); te.fq.slerp(_q, 1 - Math.exp(-9 * dt)); }
    else if (!home) { _ax.copy(te.fav); const al = _ax.length(); te.fq.premultiply(_q.setFromAxisAngle(_ax.multiplyScalar(1 / al), al * 0.9 * dt)).normalize(); }
    const e = ease(te.dock);
    c.pos.copy(te.tipP); if (c.pos.y < half) c.pos.y = lerp(half, c.pos.y, e);
    c.pos.lerp(te.slotP, e); c.quat.copy(te.fq).slerp(te.slotQ, e);
    if (home && e > 0) te.fq.slerp(te.slotQ, 1 - Math.exp(-3 * dt));
    c.m.compose(c.pos, c.quat, _s.setScalar(size)); shell.setMatrixAt(c.i, c.m); c.inv.copy(c.m).invert(); shell.instanceMatrix.needsUpdate = true;
    te.halo.position.copy(c.pos); te.halo.scale.setScalar(size * 3.2); te.halo.material.opacity = 0.35 * te.hot;
    // sweeping the floor: a beam from the middle of the floor out to it, at ankle height (the whole line cuts: jump it)
    if (te.mode === 'sweepLow' || te.mode === 'sweep') {
      const live = te.mode === 'sweep', r = Math.hypot(c.pos.x, c.pos.z), a = Math.atan2(c.pos.z, c.pos.x), on = live ? 1 : (Math.sin(time * 40) > 0 ? 0.5 : 0.15) * clamp(te.t / 0.3, 0, 1);
      for (const [m, th, tw, op] of [[te.beam, 0.16, 0.16, 0.95], [te.sheet, 0.9, 0.5, 0.35]]) { m.visible = true; m.position.set(Math.cos(a) * r / 2, FLOORY, Math.sin(a) * r / 2); m.rotation.set(0, -a, 0); m.scale.set(r, live ? th : th * 0.4, live ? tw : tw * 0.4); m.material.opacity = op * on; }
    }
  }
  // where a striker waits: its place in the cube
  function wingPose(te, time, folded, out) { return out.copy(te.slotP); }
  // shots against a striker that is out of the cube (the ones in their places are part of ray() below)
  function rayBox(c, o, d, maxT, grow) {
    const lo = _p.copy(o).applyMatrix4(c.inv), ld = _v.copy(d).transformDirection(c.inv);   // (transformDirection normalises: put the length back)
    const sc = c.m.elements, k = 1 / Math.hypot(sc[0], sc[1], sc[2]); ld.multiplyScalar(k);
    const h = 0.5 * (grow || 1); let t0 = 0, t1 = maxT;
    for (let a = 0; a < 3; a++) { const oo = lo.getComponent(a), dd = ld.getComponent(a); if (Math.abs(dd) < 1e-9) { if (oo < -h || oo > h) return -1; continue; }
      let ta = (-h - oo) / dd, tb = (h - oo) / dd; if (ta > tb) { const s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return -1; }
    return t0;
  }
  function rayWing(te, o, d, maxT, K) { if (te.c.docked || ST.collapse) return -1; return rayBox(te.c, o, d, maxT, 1.05); }
  // a shot against the cube: the nearest of the small cubes in their places (the shell) or, if nothing is in the way, the core
  function ray(o, d, maxT) {
    let best = maxT, hit = null;
    for (const c of cubes) { if (!c.docked) continue; const t = rayBox(c, o, d, best, 1.04); if (t >= 0 && t < best) { best = t; hit = { t, part: 'shell', idx: c.i }; } }
    if (!ST.collapse && core.visible) { _p.copy(o).sub(rootP); const r = CUBE.CORE * rootS.x * 1.12, b = _p.dot(d), cc = _p.lengthSq() - r * r, h = b * b - cc; if (h >= 0) { const t = -b - Math.sqrt(h); if (t > 0 && t < best) { best = t; hit = { t, part: 'core', idx: -1 }; } } }
    return hit;
  }
  function flash(idx, amt) { if (idx >= 0 && cubes[idx]) cubes[idx].heat = Math.min(1, cubes[idx].heat + (amt || 0.5)); }
  function setVisible(v) { ST.visible = v; shell.visible = v; frag.visible = v; for (const s of sheets) s.m.visible = v; }
  function reset() { ST.collapse = false; ST.open = 0; ST.twist = null; ST.hy = CUBE.HY; for (const c of cubes) { c.rest = false; c.heat = 0; } for (const te of wings) { te.dock = 1; te.hot = 0; } core.visible = true; }

  /* ---------- an anchor: what holds one of its planes together (js/finalboss.js: makeAnchors). The same stuff as the cube itself:
     a small cube of red lamps tilted on a corner, eight smaller ones standing off its corners, two cages of light turning round it,
     a line of light up into the sky. Shot, it goes white-hot for a moment and its pieces are thrown outward; nearly gone, it stutters. ---------- */
  const cageG = [new THREE.EdgesGeometry(new THREE.BoxGeometry(2.7, 2.7, 2.7)), new THREE.EdgesGeometry(new THREE.BoxGeometry(3.3, 3.3, 3.3))];
  const beamAG = new THREE.CylinderGeometry(0.05, 0.05, 120, 6, 1, true);
  function makeAnchor() {
    const g = new THREE.Group(), NA = 9;
    const ag = BOXG.clone(), afx = new THREE.InstancedBufferAttribute(new Float32Array(NA * 3), 3); afx.setUsage(THREE.DynamicDrawUsage); ag.setAttribute('aFx', afx);
    const im = new THREE.InstancedMesh(ag, mat, NA); im.frustumCulled = false; im.castShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(im);
    const cages = cageG.map((cg, i) => { const l = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: new THREE.Color(2.2, 0.16, 0.1), transparent: true, opacity: 0.85 })); g.add(l); return l; });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff1c0c, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(6.5); g.add(halo);
    const beam = new THREE.Mesh(beamAG, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.07, 0.04), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.y = 60; g.add(beam);
    const light = new THREE.PointLight(0xff2010, 0, 16, 1.6); g.add(light);
    const seeds = []; for (let i = 0; i < NA; i++) seeds.push(Math.random());
    const A = { g, heat: 0, kick: 0, kv: 0, ph: Math.random() * TAU,
      hit(a) { A.heat = Math.min(1, A.heat + (a || 0.5)); A.kv += 7; },
      tick(dt, time, hp) {
        A.heat = Math.max(0, A.heat - dt * 3.2);
        A.kv += (-60 * A.kick - 9 * A.kv) * dt; A.kick += A.kv * dt;                       // the pieces spring out and come back
        const low = 1 - clamp(hp, 0, 1), stut = low > 0.6 && Math.sin(time * 37 + A.ph) > 0.2 ? 0.25 : 1;
        _e.set(0.62 + time * 0.5, time * 0.8 + A.ph, 0.5); _q.setFromEuler(_e);
        const s0 = 1.5 * (1 + 0.08 * A.kick);
        _m.compose(_p.set(0, 0, 0), _q, _s.setScalar(s0)); im.setMatrixAt(0, _m); setFx(afx, 0, seeds[0], A.heat, stut);
        let k = 1;
        for (let x = -1; x <= 1; x += 2) for (let y = -1; y <= 1; y += 2) for (let z = -1; z <= 1; z += 2) {
          const d = 1.02 + 0.55 * Math.max(0, A.kick) + 0.35 * low + 0.05 * Math.sin(time * 2.2 + k);
          _p.set(x, y, z).multiplyScalar(d).applyQuaternion(_q); _m.compose(_p, _q, _s.setScalar(0.42)); im.setMatrixAt(k, _m); setFx(afx, k, seeds[k], A.heat, stut * (0.7 + 0.3 * Math.sin(time * 3 + k * 2))); k++; }
        im.instanceMatrix.needsUpdate = true; afx.needsUpdate = true;
        cages[0].rotation.set(time * 0.9, time * 0.6, 0); cages[1].rotation.set(-time * 0.5, 0.4, time * 0.7);
        for (const c of cages) { c.material.color.setRGB(2.2 + 6 * A.heat, 0.16 + 3 * A.heat, 0.1 + 2.2 * A.heat); c.material.opacity = 0.85 * stut; c.scale.setScalar(1 + 0.12 * A.kick); }
        halo.material.opacity = (0.26 + 0.5 * A.heat) * stut; light.intensity = (30 + 160 * A.heat) * stut;
        beam.material.opacity = (0.45 + 0.4 * A.heat) * stut; beam.scale.x = beam.scale.z = 1 + 2 * A.heat;
      } };
    A.tick(0, 0, 1);
    return A;
  }

  // a spike thrown down (js/finalboss.js: "feather fall"): a long black needle with lit edges, its point at +y 1
  const spikeG = (() => { const g = new THREE.CylinderGeometry(0.004, 0.085, 1, 4, 1); g.translate(0, 0.5, 0); return g; })();
  const spikeE = new THREE.EdgesGeometry(spikeG), spikeL = new THREE.LineBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2) });
  function makeFeather() { const m = new THREE.Mesh(spikeG, M.porc); m.castShadow = true; m.add(new THREE.LineSegments(spikeE, spikeL)); scene.add(m); return m; }

  update(0, 0, { title: true, state: 'dormant' });
  return { LAMPS: [], BOSS, ROOT, TORSO, HEAD, ARMS: [], EYES: [], M, core, coreLight, wings, cubes, layWing, rayWing, wingPose, makeFeather, makeAnchor, update, ray, flash, setVisible, reset, ST, CUBE, isCube: true };
}
