// The final boss: the Grafted Mother. A level of its own for now (finalboss.html); nothing leads here yet.
// A round deck high among the megastructures (js/fb_world.js); the boss (js/fb_boss.js) stands in the middle on its column of cables:
// a towering winged Phyrexian, porcelain and chrome over sinew, six blade wings, a halo crown (an original design; no tentacles).
// THE BODY IS NOW THE CUBE (js/cubeboss.js): a great red and black cube of 26 small cubes hanging over the floor. To attack it comes
// apart; nine of the small cubes do what the wings did (they slam down, they sweep the floor on a beam, one comes for you); while it
// is apart its core shows and can be shot (BAL.dmgCore); shut, only the shell can be hit (BAL.dmgShell). Where the notes below say
// wing, head or eyes, read: a striking cube, the core. Drones now come down out of the sky.
// You fight it in first person with a Phyrexian machine gun (js/phyrexgun.js, hold to fire), and a time-stop device: the mouse wheel (or 1 / 2) switches
// between them; left click with the device stops everything but you for 5 s; then 60 s, counted from when the stop ends, to recharge.
// Shift is a dodge (a dash with a moment of invulnerability). The music never stops.
// The fight (sizes after the soulslikes: a ~68 m deck, a boss ~44 m tall, attacks shown well before they land, the player dead in three
// or four heavy hits, three heals):
//  - Phase 1: X lasers (two crossed beams at ankle height sweeping, roaming or scissoring, their speed changing at random; jump them),
//    wing slams (a wing rears up over you, then comes down: a shockwave runs out along the floor, jump it), a wing sweeping the floor,
//    blade-feathers falling on where you are going, drones.
//  - It drags you into other planes at fixed points, never by chance: the moon station under a burning Earth (js/bossplane_moon.js)
//    at 75 % health, the pool torn apart (js/bossplane_pool.js) at 25 % (a stand-in if a module fails to load). There,
//    feathers and lasers still come; shoot the three anchors to tear your way back, and its core is left open for a while.
// The entrance stays first person: your eyes are drawn up to its head as it wakes, eyes first, the halo, down to the core, then the
// wings unfold; an orchestra (js/fb_audio.js). After a death you start again at once, without the entrance.
'use strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildPistol, buildHands, GUN } from './towergun.js';
import { createPhyrexGun, PHYREX } from './phyrexgun.js';   // the boss fight's machine gun (its own thread's module)
import { buildArena, makeEnv, ARENA, ld } from './bossarena.js';   // the arena: its own thread's module (js/fb_world.js was the first one)
import { buildBoss } from './cubeboss.js';   // the body: the red and black cube (js/fb_boss.js, the winged one, is no longer used here)
import { createAudio } from './fb_audio.js';
import { createHPBar } from './hpbar.js';
import { installBGM } from './fb_bgm.js';   // the recorded fight music, looped (audio/finalboss_bgm.ogg)

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const rnd = (a, b) => a + Math.random() * (b - a);

/* ================= the numbers (the balance: change here) ================= */
const BAL = {
  bossHP: 4200, phase2At: 0.5,
  dmgBody: 10, dmgShell: 4, dmgHead: 16, dmgCore: 30, dmgTentAir: 6, dmgTentDown: 16, staggerCoreMul: 2,
  playerHP: 100, heals: 3, healAmt: 45, healTime: 1.0,
  hitSlam: 35, hitWave: 18, hitSweep: 25, hitLaser: 22, hitBolt: 8, hitRoarWave: 15,
  laserWarn: [1.1, 0.85], laserR: 1.0, gap: [[1.8, 2.8], [1.0, 1.8]], slamWind: [1.05, 0.75],
  tsDur: 5, tsCD: 60, bossTsCue: 0.7, bossTsDur: 4.5, bossTsCap: 10,   // its own time stop at half health: the cue, how long you are held, the most it can take from you meanwhile
   anchorHP: 70, dragCD: 45, staggerTime: 7,
};

/* ================= renderer, scene ================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
const pickPR = () => Math.min(window.devicePixelRatio || 1, Math.sqrt(2.2e6 / Math.max(1, innerWidth * innerHeight)), 1.5);
renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;   // (replaced below by the arena's shared post settings when it has them)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070b);
// (the fog and the sky are set by buildArena)
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 9000); camera.rotation.order = 'YXZ';
const FAR0 = camera.far;
const env = makeEnv(renderer);
const arena = buildArena(scene, env);
const BS = buildBoss(scene, env);
const { BOSS, TORSO, HEAD, ARMS, EYES, M: BM, wings: WINGS } = BS;
const K = ARENA.K;   // the boss is built at 1 and stands K times that: about 40 m to the tips of its crown
BOSS.scale.setScalar(K);
BS.coreLight.distance = 90; BS.coreLight.decay = 1.5; BS.coreLight.castShadow = false;

/* ================= post: bloom, then the grade (hurt, death, time stopped, the tear between planes) ================= */
const composer = new EffectComposer(renderer); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
// post settings shared with the arena (js/bossarena.js ARENA.POST): only HDR values over the threshold glow, so the bright floor and big
// effects do not wash the picture out; effects keep thin cores over it and large areas under ~1
const POST = ARENA.POST || { exposure: 0.85, bloom: { strength: 0.35, radius: 0.3, threshold: 1.4 } };
renderer.toneMappingExposure = POST.exposure;
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), POST.bloom.strength, POST.bloom.radius, POST.bloom.threshold); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uDead: { value: 0 }, uStop: { value: 0 }, uWave: { value: 9 }, uTear: { value: 0 }, uGlitch: { value: 0 }, uAsp: { value: 1 }, uFade: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uHurt, uDead, uStop, uWave, uTear, uGlitch, uAsp, uFade; varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv, c = vUv - 0.5; float r2 = dot(c, c);
      // the ripple as time stops (and starts)
      { float d = length(c * vec2(uAsp, 1.0)); float w = exp(-pow((d - uWave) * 12.0, 2.0)); uv += normalize(c + 1e-5) * w * 0.025; }
      // torn: bands of the picture slid sideways
      float tg = max(uTear, uGlitch * 0.5);
      if (tg > 0.0) { float band = floor(vUv.y * 36.0 + floor(uTime * 23.0) * 7.0); float on = step(1.0 - tg * 0.8, hash(vec2(band, floor(uTime * 17.0))));
        uv.x += (hash(vec2(band, 5.0 + floor(uTime * 13.0))) - 0.5) * 0.18 * tg * on; }
      float ca = 0.0012 + 0.004 * uStop + 0.003 * uHurt + 0.02 * tg;
      vec3 col = vec3(texture2D(tDiffuse, uv - c * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + c * ca).b);
      // time stopped: drained to a cold grey-blue, the bright parts a little negative
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 st = vec3(l) * vec3(0.72, 0.9, 1.18) + vec3(0.01, 0.025, 0.05);
      col = mix(col, st, uStop * 0.88); col += vec3(0.03, 0.08, 0.13) * uStop * smoothstep(0.08, 0.5, r2);
      // the tear: red, then black
      col = mix(col, col * vec3(1.4, 0.18, 0.12) + vec3(0.12, 0.0, 0.0) * hash(uv * 300.0 + uTime), clamp(uTear * 1.3, 0.0, 0.85));
      col *= 1.0 - smoothstep(0.65, 1.0, uTear);
      // hurt: the edges go red and dark; dead: it all goes
      { float vg = smoothstep(0.03, 0.5, r2); col = mix(col, col * vec3(0.9, 0.25, 0.2) + vec3(0.16, 0.0, 0.0) * (0.6 + 0.4 * sin(uTime * 6.0)), clamp(uHurt * vg * 1.3, 0.0, 0.9)); }
      col *= 1.0 - smoothstep(0.12, 0.75, r2) * 0.5;
      col *= (1.0 - uDead) * (1.0 - uFade);
      col += (hash(gl_FragCoord.xy + fract(uTime * 7.31) * vec2(613.0, 271.0)) - 0.5) * 0.04;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
});
composer.addPass(grade);
addEventListener('resize', () => {
  renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

/* ================= sound ================= */
const AU = createAudio(camera, THREE), SND = AU.S;
installBGM(AU);
// thunder when the storm outside flashes (js/bossarena.js tells us when it should land)
if ('onThunder' in arena) arena.onThunder = (delay, k, close) => setTimeout(() => { if (!PLANE && !paused()) { SND.boom(camera.position.clone().add(new V3(rnd(-1, 1) * 200, 60, rnd(-1, 1) * 200)), close); if (close) S.shake = Math.max(S.shake, 0.3 * k); } }, delay * 1000);

/* ================= you ================= */
// Controls: WASD, Space to jump, as in the tower; Shift is a dodge here instead of a run (a dash with a moment of invulnerability).
// [guess, to tune] move 4.0 m/s; dash 7.5 m in 0.35 s, invulnerable for the first 0.3 s, 0.6 s before the next.
const EYE = 1.62, WALK = 4.0, GRAV = 9.8, JUMP = 3.6, BODY = 0.3;
const DODGE = { dist: 7.5, dur: 0.35, inv: 0.3, cd: 0.6 };
const SPAWN = { x: 0, z: 30, yaw: 0 };
const P = { pos: new V3(SPAWN.x, 0, SPAWN.z), vel: new V3(), yaw: 0, pitch: 0.05, ground: true, bob: 0 };
let PLANE = null;   // the plane you are in (null: the deck)
function canStand(x, z) {
  const r = Math.hypot(x, z);
  if (PLANE) { if (r > PLANE._hard - BODY) return false; return PLANE.canStand ? !!PLANE.canStand(x, z) : true; }
  return r >= ARENA.PILLAR + BODY + 0.9 && (ARENA.BOUNDLESS || r <= ARENA.R - BODY);   // a boundless arena (the mirror floor) has no outer edge
}
function slideRound(x, z) {
  const r = Math.hypot(x, z); if (r < 1e-3) return null;
  const lo = PLANE ? 0 : ARENA.PILLAR + BODY + 0.9 + 1e-3, hi = (PLANE ? PLANE._hard : (ARENA.BOUNDLESS ? 1e9 : ARENA.R)) - BODY - 1e-3, rr = clamp(r, lo, hi);
  if (rr === r) return null; const px = x / r * rr, pz = z / r * rr; return canStand(px, pz) ? [px, pz] : null;
}
const keys = Object.create(null);
let dragging = false;
const locked = () => document.pointerLockElement === canvas;
const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
function step(dt) {
  if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
  if (keys.ArrowUp) P.pitch = Math.min(1.5, P.pitch + 1.3 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.5, P.pitch - 1.3 * dt);
  let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const il = Math.hypot(fw, st); if (il > 1) { fw /= il; st /= il; }
  if (S.mode !== 'fight') fw = st = 0;
  const spd = WALK * (S.heal >= 0 ? 0.5 : 1) * (PG.ads > 0.5 ? 0.6 : 1), sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const wx = (-sy * fw + cy * st) * spd, wz = (-cy * fw - sy * st) * spd, k = 1 - Math.exp(-(P.ground ? 10 : 2) * dt);
  P.vel.x += (wx - P.vel.x) * k; P.vel.z += (wz - P.vel.z) * k;
  S.dodgeCD = Math.max(0, S.dodgeCD - dt);
  if (S.dodge >= 0) {   // the dash: fast at first, easing out, along the direction it was started in
    S.dodge += dt; const u = clamp(S.dodge / DODGE.dur, 0, 1), v = DODGE.dist / DODGE.dur * 2 * (1 - u);
    P.vel.x = S.dodgeDir.x * v; P.vel.z = S.dodgeDir.z * v; if (u >= 1) { S.dodge = -1; P.vel.multiplyScalar(0.35); }
  }
  const ox = P.pos.x, oz = P.pos.z, nx = ox + P.vel.x * dt, nz = oz + P.vel.z * dt;
  const rc = slideRound(nx, nz);
  if (canStand(nx, nz)) { P.pos.x = nx; P.pos.z = nz; }
  else if (rc) { P.pos.x = rc[0]; P.pos.z = rc[1]; }
  else if (canStand(nx, oz)) { P.pos.x = nx; P.vel.z = 0; }
  else if (canStand(ox, nz)) { P.pos.z = nz; P.vel.x = 0; }
  else { P.vel.x = P.vel.z = 0; }
  if (!canStand(P.pos.x, P.pos.z) && PLANE) { const r = Math.hypot(P.pos.x, P.pos.z), m = (PLANE._hard - BODY - 0.05) / Math.max(r, 1e-3); if (m < 1) { P.pos.x *= m; P.pos.z *= m; } }
  if (keys.Space && P.ground && S.mode === 'fight') { P.vel.y = JUMP; P.ground = false; }
  if (P.ground) { P.pos.y = 0; P.vel.y = 0; }
  else { P.vel.y -= GRAV * dt; P.pos.y += P.vel.y * dt; if (P.pos.y <= 0) { if (P.vel.y < -2.5) footstep(1.4); P.pos.y = 0; P.vel.y = 0; P.ground = true; } }
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (P.ground && hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (Math.floor(b0 / 0.72) !== Math.floor(P.bob / 0.72)) footstep(hs > 3 ? 1.0 : 0.6); }
}
function footstep(k) { if (!AU.running()) return; const a = AU.ac, t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = 300 + Math.random() * 100; g.gain.setValueAtTime(0.012 * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(AU.sfx); o.start(t); o.stop(t + 0.25); }
const chest = () => new V3(P.pos.x, P.pos.y + 1.25, P.pos.z);

/* ================= state ================= */
const S = {
  mode: 'title', hp: BAL.playerHP, hpShown: BAL.playerHP, heals: BAL.heals, heal: -1, inv: 0, hurtT: 0, dead: -1, shake: 0,
  slot: 0, swap: -1, swapTo: 0, ts: 0, tsCD: 0, tsWave: 9, stopK: 0,
  mag: 17, cool: 0, reload: -1, slide: 0, kick: 0, draw: 0, flashT: 0, slideLock: false,
  dodge: -1, dodgeCD: 0, dodgeDir: new V3(), bossTS: 0, bossDmg: 0, intro: -1, introSeen: false, end: -1, trans: null, plane: null, msgT: 0,
};
const MAG = PHYREX.magMax;
let WT = 0;   // world time: everything that is not you; stands still while time is stopped
const frozen = () => S.ts > 0;

/* ================= effects ================= */
function makeParticles(n, hot, cold, grav, size) {
  const P2 = { n, i: 0, pos: new Float32Array(n * 3), vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n).fill(1) };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P2.pos, 3)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(n), 1)); P2.geo = g;
  const m = ld(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aL; varying float vL; void main(){ vL = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aL > 0.0 ? (${size.toFixed(1)} + 10.0 * aL) / -mv.z * 3.0 : 0.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); vec3 col = mix(vec3(${cold}), vec3(${hot}), vL); gl_FragColor = vec4(col * a * vL, 1.0); }` }));
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  P2.emit = (p, k, speed, dir) => { for (let q = 0; q < k; q++) { const i = P2.i = (P2.i + 1) % n; P2.pos[i * 3] = p.x; P2.pos[i * 3 + 1] = p.y; P2.pos[i * 3 + 2] = p.z;
    const v = new V3(rnd(-1, 1), rnd(-0.5, 1.2), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1)); if (dir) v.addScaledVector(dir, speed * 0.6);
    P2.vel[i * 3] = v.x; P2.vel[i * 3 + 1] = v.y; P2.vel[i * 3 + 2] = v.z; P2.max[i] = rnd(0.25, 0.9); P2.life[i] = P2.max[i]; } };
  P2.tick = (dt) => { const L = g.attributes.aL.array; for (let i = 0; i < n; i++) { if (P2.life[i] <= 0) { L[i] = 0; continue; } P2.life[i] -= dt; P2.vel[i * 3 + 1] -= grav * dt; for (let c = 0; c < 3; c++) P2.pos[i * 3 + c] += P2.vel[i * 3 + c] * dt; if (P2.pos[i * 3 + 1] < 0.02 && P2.vel[i * 3 + 1] < 0) { P2.vel[i * 3 + 1] *= -0.3; P2.vel[i * 3] *= 0.6; P2.vel[i * 3 + 2] *= 0.6; } L[i] = Math.max(0, P2.life[i] / P2.max[i]); }
    g.attributes.position.needsUpdate = true; g.attributes.aL.needsUpdate = true; };
  P2.clear = () => P2.life.fill(0);
  return P2;
}
const SPK = makeParticles(900, '2.2, 1.4, 0.6', '0.9, 0.12, 0.03', 9.8, 5);
const GORE = makeParticles(500, '1.2, 0.08, 0.04', '0.25, 0.01, 0.01', 12, 10);
const DUST = makeParticles(500, '0.3, 0.32, 0.38', '0.05, 0.05, 0.06', 2.5, 18);
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const glow = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; };
const coreHalo = glow(0xff4020, 2.2); coreHalo.material.opacity = 0; BS.core.add(coreHalo);

// marks on the floor (where a slam will land, a rift opening): a ring and a fill that grows as it comes
const ringGeo = new THREE.RingGeometry(0.9, 1.0, 48); ringGeo.rotateX(-Math.PI / 2);
const discGeo = new THREE.CircleGeometry(1, 40); discGeo.rotateX(-Math.PI / 2);
const decals = [];
function decal(pos, r, color, life) {
  const mk = (geo) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.copy(pos).setY(0.03); m.scale.setScalar(r); scene.add(m); return m; };
  const d = { ring: mk(ringGeo), disc: mk(discGeo), r, t: 0, life, color: new THREE.Color(color), pos: pos.clone(), gone: false };
  decals.push(d); return d;
}
function decalTick(d, dt) {
  d.t += dt; const k = clamp(d.t / d.life, 0, 1), pulse = 0.6 + 0.4 * Math.sin(WT * 18);
  d.ring.position.set(d.pos.x, 0.03, d.pos.z); d.disc.position.set(d.pos.x, 0.025, d.pos.z);
  d.ring.material.color.copy(d.color).multiplyScalar(0.6 * pulse); d.disc.scale.setScalar(Math.max(0.01, d.r * k)); d.disc.material.color.copy(d.color).multiplyScalar(0.14);
  if (d.t > d.life + 0.25 || d.kill) { scene.remove(d.ring); scene.remove(d.disc); d.gone = true; }
}
// shockwaves: a ring running out along the floor; jump it
const waves = [];
const waveGeo = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true); waveGeo.translate(0, 0.5, 0);
function shockwave(pos, maxR, speed, dmg, h) {
  const m = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.2, 0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.position.copy(pos).setY(0); scene.add(m); waves.push({ m, c: pos.clone().setY(0), r: 0.5, maxR, speed, dmg, h: h || 0.55, hit: false });
}
function waveTick(w, dt) {
  const r0 = w.r; w.r += w.speed * dt; const k = 1 - w.r / w.maxR;
  w.m.scale.set(w.r, w.h * (0.4 + 0.6 * k), w.r); w.m.material.color.setRGB(0.8 * k, 0.3 * k, 0.12 * k);
  if (Math.random() < dt * 30) { const a = Math.random() * TAU; DUST.emit(new V3(w.c.x + Math.cos(a) * w.r, 0.1, w.c.z + Math.sin(a) * w.r), 2, 1.5); }
  if (!w.hit && w.dmg && S.dead < 0) { const d = Math.hypot(P.pos.x - w.c.x, P.pos.z - w.c.z); if (d > r0 - 0.4 && d < w.r + 0.4 && P.pos.y < 0.35) { w.hit = true; damage(w.dmg, w.c); } }
  if (w.r >= w.maxR) { scene.remove(w.m); w.gone = true; }
}

/* ================= the lasers: an X of two beams ================= */
// Two beams crossing low over the floor (jump them), fed by a beam from its eyes down to where they cross. They spin, slide about,
// open and close like scissors, and change speed at random, fast and slow and back the other way: you never quite know when the next
// arm comes round. Shown first faint and flickering for a second, then live.
const XL = [];
const xBox = new THREE.BoxGeometry(1, 1, 1);
const xMat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const sheetTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c); })();
const XH = 0.45;   // how high the beams run (your feet clear them at the top of a jump)
function makeX(kind, c, dur, warn) {
  const g = new THREE.Group(); g.position.set(c.x, XH, c.z); scene.add(g); const arms = [];
  for (let i = 0; i < 2; i++) {
    const a = new THREE.Group(); g.add(a);
    const core = new THREE.Mesh(xBox, xMat(2.4, 0.6, 0.3)); core.scale.set(170, 0.06, 0.06); a.add(core);
    const halo = new THREE.Mesh(xBox, xMat(0.4, 0.04, 0.02)); halo.scale.set(170, 0.22, 0.22); a.add(halo);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(170, 1.4), new THREE.MeshBasicMaterial({ map: sheetTex, color: new THREE.Color(0.3, 0.03, 0.01), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); a.add(sheet);
    arms.push({ a, core, halo, sheet });
  }
  const src = new THREE.Mesh(xBox, xMat(1.2, 0.25, 0.12)); scene.add(src);
  const x = { kind, g, arms, src, c: c.clone().setY(0), ang: Math.random() * TAU, open: Math.PI / 2, w: 0, wT: rnd(0.5, 1) * (Math.random() < 0.5 ? -1 : 1), v: new V3(), vT: new V3(), t: -warn, dur, change: 0, sr: 1, sph: 0, snd: null, said: false, gone: false };
  XL.push(x); SND.charge(c); return x;
}
const _xd = new V3(), _xs = new V3(), _xq = new THREE.Quaternion();
function xTick(x, dt) {
  x.t += dt; const live = x.t >= 0, end = x.t > x.dur, p2 = B.phase > 1;
  if (live && !x.said) { x.said = true; SND.laserFire(x.c); if (AU.running()) x.snd = AU.loop('drone'); }
  // the speed changes at random: fast, slow, reversing
  x.change -= dt;
  if (x.change <= 0) {
    x.change = rnd(0.3, 1.1); const fast = Math.random() < 0.4, sgn = Math.random() < 0.35 ? -Math.sign(x.wT || 1) : Math.sign(x.wT || 1);
    x.wT = sgn * (fast ? rnd(1.5, 2.5) : rnd(0.25, 0.9)) * (p2 ? 1.2 : 1) * (x.kind === 'spin' ? 1 : 0.8);
    if (x.kind === 'roam') { const a = Math.random() * TAU, sp = fast ? rnd(6, 11) : rnd(1.5, 4); x.vT.set(Math.cos(a) * sp, 0, Math.sin(a) * sp); const toC = P.pos.clone().sub(x.c).setY(0); if (toC.length() > 12) x.vT.addScaledVector(toC.normalize(), 4); }
    if (x.kind === 'scissor') { x.sr = fast ? rnd(2.2, 3.4) : rnd(0.6, 1.4); }
  }
  x.w += clamp(x.wT - x.w, -6 * dt, 6 * dt);
  x.ang += (live ? x.w : x.w * 0.25) * dt;
  if (x.kind === 'roam') { x.v.lerp(x.vT, 1 - Math.exp(-4 * dt)); x.c.addScaledVector(x.v, live ? dt : dt * 0.3); const lim = (PLANE ? PLANE.radius : ARENA.R) - 3, r = Math.hypot(x.c.x, x.c.z); if (r > lim) { x.c.multiplyScalar(lim / r); x.vT.multiplyScalar(-1); x.v.multiplyScalar(-0.5); } }
  if (x.kind === 'scissor') { x.sph += x.sr * dt; x.open = Math.PI / 2 + Math.sin(x.sph) * 1.2; }
  x.g.position.set(x.c.x, XH, x.c.z);
  const fade = end ? Math.max(0, 1 - (x.t - x.dur) / 0.3) : 1, k = live ? fade : 0.25 + 0.2 * Math.sin(WT * 45);
  const angs = [x.ang - x.open / 2, x.ang + x.open / 2];
  x.arms.forEach((A, i) => { A.a.rotation.y = angs[i]; const fl = live ? 1 + 0.15 * Math.sin(WT * 70 + i) : 1; A.core.material.opacity = k; A.halo.material.opacity = k * 0.8; A.sheet.material.opacity = live ? k * 0.5 : k * 0.2; A.core.scale.y = A.core.scale.z = 0.06 * fl * (live ? 1 : 0.5); });
  // fed from its eyes (in a plane: from the sky over the crossing)
  const from = PLANE || !BOSS.visible ? new V3(x.c.x, 90, x.c.z) : headW(), to = _xs.set(x.c.x, XH, x.c.z);
  _xd.subVectors(to, from); const L = _xd.length(); x.src.position.copy(from).addScaledVector(_xd, 0.5); _xq.setFromUnitVectors(new V3(0, 1, 0), _xd.normalize()); x.src.quaternion.copy(_xq); x.src.scale.set(live ? 0.25 : 0.08, L, live ? 0.25 : 0.08); x.src.material.opacity = k;
  if (x.snd) x.snd.set(x.c, 0.12 * fade, 2.6 + Math.abs(x.w) * 0.4);
  // you: caught by an arm unless your feet are over it
  if (live && !end && S.dead < 0 && P.pos.y < XH + 0.05) { const dx = P.pos.x - x.c.x, dz = P.pos.z - x.c.z;
    for (const a of angs) { const cr = Math.abs(dx * -Math.sin(a) - dz * Math.cos(a)); if (cr < 0.12 + BODY) { damage(BAL.hitLaser, new V3(P.pos.x, XH, P.pos.z)); SPK.emit(new V3(P.pos.x, XH, P.pos.z), 10, 3); break; } } }
  if (x.t > x.dur + 0.3) removeX(x);
}
function removeX(x) { if (x.gone) return; x.gone = true; scene.remove(x.g); scene.remove(x.src); if (x.snd) { x.snd.stop(); x.snd = null; } }
function clearX() { for (const x of XL) removeX(x); XL.length = 0; }

/* ================= feathers thrown down ================= */
// A blade-feather the size of a tree falls on where you will be; a red ring shows it a second ahead. It stands in the deck a while.
const feathers = [];
function featherFall(n, spread, gap) {
  for (let i = 0; i < n; i++) later(i * gap, () => {
    const p = predictPlayer(1.0).add(new V3(rnd(-spread, spread), 0, rnd(-spread, spread))); const r = Math.hypot(p.x, p.z), hi = (PLANE ? PLANE._walk : (ARENA.BOUNDLESS ? 1e9 : ARENA.R)) - 1, lo = PLANE ? 0 : ARENA.PILLAR + 1.5; if (r > hi) p.multiplyScalar(hi / r); if (!PLANE && r < lo) p.multiplyScalar(lo / Math.max(r, 0.1));
    const m = BS.makeFeather(); const L = 5 * K; m.scale.set(K * 3.2, L, K * 3.2); m.rotation.set(Math.PI + rnd(-0.15, 0.15), rnd(0, TAU), rnd(-0.15, 0.15)); m.visible = false;
    feathers.push({ m, p, L, t: -1.0, dec: decal(p, 2.6, 0xff3018, 1.0), hit: false, gone: false });
    SND.whoosh(p.clone().setY(30), false);
  });
  return (n - 1) * gap + 2.2;
}
function featherTick(f, dt) {
  f.t += dt; const m = f.m;
  if (f.t < -0.32) return;
  m.visible = true;
  if (f.t < 0) { const k = (f.t + 0.32) / 0.32; m.position.set(f.p.x, lerp(90, f.L - 1.5, k * k), f.p.z); return; }
  if (!f.hit) { f.hit = true; m.position.y = f.L - 1.5; SND.slam(f.p); DUST.emit(f.p.clone().setY(0.3), 30, 6); SPK.emit(f.p.clone().setY(0.3), 20, 7); S.shake = Math.max(S.shake, clamp(1.2 - f.p.distanceTo(P.pos) / 25, 0.2, 1.2));
    if (S.dead < 0 && Math.hypot(P.pos.x - f.p.x, P.pos.z - f.p.z) < 2.4 + BODY) damage(BAL.hitSlam - 7, f.p); shockwave(f.p, 9, 10, BAL.hitWave); if (f.dec) f.dec.kill = true; }
  if (f.t > 2.6) m.position.y -= dt * 8;
  if (f.t > 3.6) { scene.remove(m); f.gone = true; }
}
function clearFeathers() { for (const f of feathers) { scene.remove(f.m); if (f.dec) f.dec.kill = true; } feathers.length = 0; }

/* ================= on screen ================= */
const css = document.createElement('style');
css.textContent = `
.fb-hud{position:fixed;pointer-events:none;z-index:6;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)}
#fbBoss{left:50%;bottom:84px;width:min(760px,70vw);transform:translateX(-50%);opacity:0;transition:opacity 1.2s}
#fbBoss .nm{font:400 19px/1 'Times New Roman',Georgia,serif;letter-spacing:.22em;margin-bottom:8px}
#fbBoss .nm small{font-size:12px;letter-spacing:.2em;opacity:.6;margin-left:12px}
#fbBoss .bar{height:7px;background:rgba(10,4,4,.75);border:1px solid rgba(255,220,210,.22);position:relative;overflow:hidden}
#fbBoss .lag{position:absolute;inset:0;background:#e8c8a8;transform-origin:left}
#fbBoss .fill{position:absolute;inset:0;background:linear-gradient(#a8241c,#5a0c08);transform-origin:left}
#fbBoss .mark{position:absolute;top:-3px;bottom:-3px;width:1px;background:rgba(255,230,220,.5)}
#fbSlots{right:28px;bottom:24px;text-align:right;font-size:13px;letter-spacing:.06em}
#fbSlots .s{padding:6px 10px;margin-top:6px;border:1px solid rgba(255,230,220,.12);background:rgba(10,8,10,.35);opacity:.45;transition:opacity .15s,border-color .15s}
#fbSlots .s.on{opacity:1;border-color:rgba(255,230,220,.6)}
#fbSlots .s .big{font:300 22px/1 'Segoe UI Light','Segoe UI',Arial,sans-serif;margin-left:10px}
#fbSlots .ts .st{display:inline-block;min-width:92px;margin-left:10px}
#fbSlots .ts .cd{height:3px;margin-top:5px;background:rgba(120,200,255,.15)}
#fbSlots .ts .cd i{display:block;height:100%;background:#7cd0ff;transform-origin:left}
#fbXH{left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,235,230,.6);box-shadow:0 0 3px rgba(0,0,0,.8)}
#fbHM{left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;opacity:0;transition:opacity .12s}
#fbHM:before,#fbHM:after{content:'';position:absolute;left:10px;top:-2px;width:2px;height:26px;background:#fff;transform:rotate(45deg)}
#fbHM:after{transform:rotate(-45deg)}
#fbMsg{left:0;right:0;top:38%;text-align:center;font:400 42px/1.2 'Times New Roman',Georgia,serif;letter-spacing:.32em;text-indent:.32em;opacity:0;transition:opacity .8s}
#fbMsg small{display:block;font-size:14px;letter-spacing:.35em;margin-top:12px;opacity:.75}
#fbSub{left:0;right:0;bottom:22%;text-align:center;font-size:15px;letter-spacing:.12em;opacity:0;transition:opacity .4s}
#fbTitle{inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,.55);pointer-events:auto;cursor:pointer;z-index:7}
#fbTitle h1{font:400 44px/1 'Times New Roman',Georgia,serif;letter-spacing:.3em;text-indent:.3em;margin:0 0 16px}
#fbTitle p{font-size:14px;letter-spacing:.2em;opacity:.7;margin:4px}
#fbAnch{left:50%;top:24px;transform:translateX(-50%);font-size:14px;letter-spacing:.2em;opacity:0;transition:opacity .4s;text-align:center}
`;
document.head.appendChild(css);
const el = (id, html) => { const d = document.createElement('div'); d.id = id; d.className = 'fb-hud'; d.innerHTML = html || ''; document.body.appendChild(d); return d; };
const HUD = {
  boss: el('fbBoss', '<div class="nm">THE KERNEL</div><div class="bar"><div class="lag"></div><div class="fill"></div><div class="mark" style="left:50%"></div></div>'),
  slots: el('fbSlots', '<div class="s gun"><span>MACHINE GUN</span><span class="big">' + PHYREX.magMax + '</span></div><div class="s ts"><span>TIME STOP</span><span class="st">READY</span><div class="cd"><i></i></div></div>'),
  xh: el('fbXH'), hm: el('fbHM'), msg: el('fbMsg'), sub: el('fbSub'), anch: el('fbAnch'),
  title: el('fbTitle', '<h1>THE KERNEL</h1><p style="margin-top:28px">CLICK TO BEGIN</p><p style="font-size:12px;opacity:.5">WASD move · Shift dodge · Right click aim · Space jump · Hold left click fire / use · Wheel or 1/2 switch · Q heal · G help</p>'),
};
const Q = (e, s) => e.querySelector(s);
function showMsg(main, small, dur) { HUD.msg.innerHTML = main + (small ? '<small>' + small + '</small>' : ''); HUD.msg.style.opacity = '1'; S.msgT = dur || 3.5; }
function showSub(txt, dur) { HUD.sub.textContent = txt; HUD.sub.style.opacity = txt ? '1' : '0'; S.subT = dur || 3; }
let hmT = 0; function hitmark(core) { HUD.hm.style.opacity = '1'; HUD.hm.style.filter = core ? 'drop-shadow(0 0 4px #ff8040) sepia(1) saturate(6) hue-rotate(-20deg)' : ''; hmT = 0.12; SND.hitmark(core); }
const PHP = createHPBar({ heals: true });   // your health: the shared bar, lower left (js/hpbar.js)
function hudTick(dt) {
  S.hpShown = S.hpShown > S.hp ? Math.max(S.hp, S.hpShown - dt * 30) : S.hp;
  PHP.update(dt, S.hp, BAL.playerHP); PHP.setHeals(S.heals, BAL.heals);
  B.hpShown = B.hpShown > B.hp ? Math.max(B.hp, B.hpShown - dt * 260) : B.hp;
  Q(HUD.boss, '.fill').style.transform = `scaleX(${B.hp / BAL.bossHP})`; Q(HUD.boss, '.lag').style.transform = `scaleX(${B.hpShown / BAL.bossHP})`;
  const gs = Q(HUD.slots, '.gun'), ts = Q(HUD.slots, '.ts'); gs.classList.toggle('on', S.slot === 0); ts.classList.toggle('on', S.slot === 1);
  const ammo = PG.infinite ? '∞' : S.reload >= 0 ? '<span style="font-size:13px">RELOADING</span>' : (S.mag > 0 ? S.mag : '<span style="font-size:13px;color:#ff9a8a">R reload</span>'); const ab = Q(gs, '.big'); if (ab.innerHTML !== String(ammo)) ab.innerHTML = ammo;
  const stt = S.ts > 0 ? `ACTIVE ${S.ts.toFixed(1)}s` : S.tsCD > 0 ? `COOLDOWN ${Math.ceil(S.tsCD)}s` : 'READY'; const se = Q(ts, '.st'); if (se.textContent !== stt) se.textContent = stt;
  se.style.color = S.ts > 0 ? '#bfe8ff' : S.tsCD > 0 ? '#c08a80' : '#9fe0ff';
  Q(ts, '.cd i').style.transform = `scaleX(${S.ts > 0 ? S.ts / BAL.tsDur : S.tsCD > 0 ? 1 - S.tsCD / BAL.tsCD : 1})`;
  if (hmT > 0) { hmT -= dt; if (hmT <= 0) HUD.hm.style.opacity = '0'; }
  if (S.msgT > 0) { S.msgT -= dt; if (S.msgT <= 0) HUD.msg.style.opacity = '0'; }
  if (S.subT > 0) { S.subT -= dt; if (S.subT <= 0) HUD.sub.style.opacity = '0'; }
  const fight = S.mode === 'fight' || S.mode === 'dead';
  HUD.slots.style.display = HUD.xh.style.display = fight ? 'block' : 'none';
  PHP.show(S.mode !== 'title'); PHP.dim(S.mode === 'intro' || S.mode === 'victory');
}

/* ================= in your hands: the machine gun (js/phyrexgun.js), and the time-stop device ================= */
const VM = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 10), rig: new THREE.Group(), ready: false, shells: [] };
VM.scene.add(VM.cam); VM.cam.add(VM.rig);
const VL = { hemi: new THREE.HemisphereLight(0x5a6c90, 0x1a0806, 0.6), key: new THREE.DirectionalLight(0xff4a30, 1.2), sky: new THREE.DirectionalLight(0xa8c0ff, 0.5), muz: new THREE.PointLight(0xffb070, 0, 1.6, 2), dev: new THREE.PointLight(0x80d8ff, 0, 0.8, 2) };
for (const k in VL) VM.scene.add(VL[k]); VL.muz.position.set(0.08, -0.05, -0.42); VM.cam.add(VL.muz); VL.dev.position.set(0.09, -0.04, -0.2); VM.cam.add(VL.dev);
VM.scene.environment = env; VM.scene.environmentIntensity = 0.35;
{ const vmPass = new RenderPass(VM.scene, VM.cam); vmPass.clear = false; vmPass.clearDepth = true; composer.insertPass(vmPass, 1);
  // a guard before the bloom: any NaN pixel (a degenerate normal somewhere) would be smeared by it into a black square
  composer.insertPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (!(c.r >= 0.0 && c.r < 6e4) || !(c.g >= 0.0 && c.g < 6e4) || !(c.b >= 0.0 && c.b < 6e4)) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = c; }' }), 2); }
const BASE = { x: 0.070, y: -0.060, z: -0.190, rx: 0.04, ry: 0.06 };
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64);
  for (let i = 0; i < 7; i++) { g.rotate(TAU / 7 + Math.random() * 0.3); const r = g.createLinearGradient(0, 0, 60, 0); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, -5); g.lineTo(58 * (0.6 + Math.random() * 0.4), 0); g.lineTo(0, 5); g.fill(); }
  const r2 = g.createRadialGradient(0, 0, 0, 0, 0, 30); r2.addColorStop(0, 'rgba(255,250,230,1)'); r2.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r2; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); return new THREE.CanvasTexture(c); })();
VM.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(1.8, 1.3, 0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); VM.flash.visible = false;
const shellGeo = (() => { const g = new THREE.CylinderGeometry(0.0049, 0.0049, 0.019, 14); g.rotateZ(Math.PI / 2); return g; })(), shellMat = new THREE.MeshStandardMaterial({ color: 0xb08a3a, metalness: 1, roughness: 0.3 });
if (false) new GLTFLoader().loadAsync('models/right.glb').then(async (gR) => {   // the tower's pistol, no longer used here (kept for reference)
  const gL = await new GLTFLoader().loadAsync('models/left.glb');
  const Bp = buildPistol(true), H = buildHands(gR, gL); VM.P = Bp; VM.H = H;
  const gunRig = new THREE.Group(); gunRig.add(Bp.group); gunRig.add(H.group); VM.rig.add(gunRig); VM.gun = gunRig;
  Bp.group.add(VM.flash); VM.flash.position.set(0, GUN.boreY, -0.215); VM.flash.scale.setScalar(0.09);
  VM.ready = true;
}).catch((e) => console.warn('hands', e));
// the machine gun (js/phyrexgun.js): its own model, hands, fire, reload and sound; hits are worked out here (fire(shot))
const PG = createPhyrexGun(THREE, { camera, vmScene: VM.scene, worldScene: scene, audio: () => ({ ac: AU.ac, out: AU.sfx, verb: AU.verb }) });
VM.rig.add(PG.root);
// the device: a dark puck with a ring of light round a clock face; the face shows its state (ready, the seconds left, the wait)
const DEV = (() => {
  const g = new THREE.Group(); VM.rig.add(g); g.visible = false; g.scale.setScalar(0.62);
  const metal = new THREE.MeshStandardMaterial({ color: 0x1c1f26, metalness: 0.9, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.022, 32), metal); body.rotation.x = Math.PI / 2; g.add(body);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.018), metal); grip.position.set(0.004, -0.04, 0.006); grip.rotation.z = -0.25; g.add(grip);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.4, 3.2) });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0022, 8, 48), ringMat); ring.position.z = 0.0115; g.add(ring);
  const c = document.createElement('canvas'); c.width = c.height = 128; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.028, 40), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.4, 1.4, 1.4) })); face.position.z = 0.0112; g.add(face);
  for (let i = 0; i < 3; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.024), metal); const a = i / 3 * TAU + 0.5; fin.position.set(Math.cos(a) * 0.039, Math.sin(a) * 0.039, 0); fin.rotation.z = a; g.add(fin); }
  let drawT = 0;
  function draw(t) {
    const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128); x.fillStyle = '#02070c'; x.beginPath(); x.arc(64, 64, 64, 0, TAU); x.fill();
    const col = S.ts > 0 ? '#e8f8ff' : S.tsCD > 0 ? '#ff7060' : '#7cd8ff';
    x.strokeStyle = col; x.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.beginPath(); x.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); x.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); x.stroke(); }
    const k = S.ts > 0 ? S.ts / BAL.tsDur : S.tsCD > 0 ? 1 - S.tsCD / BAL.tsCD : 1; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 42, -Math.PI / 2, -Math.PI / 2 + k * TAU); x.stroke();
    const ha = S.ts > 0 ? -Math.PI / 2 : t * 2; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(ha) * 34, 64 + Math.sin(ha) * 34); x.stroke();
    x.fillStyle = col; x.font = 'bold 22px monospace'; x.textAlign = 'center'; x.fillText(S.ts > 0 ? S.ts.toFixed(1) : S.tsCD > 0 ? String(Math.ceil(S.tsCD)) : '', 64, 100);
    tex.needsUpdate = true;
  }
  return { g, ring, ringMat, tick(dt, t) { drawT -= dt; if (drawT <= 0) { drawT = 1 / 15; draw(t); } ring.rotation.z += dt * (S.ts > 0 ? 9 : 1); const k = S.ts > 0 ? 2.2 + Math.sin(t * 20) * 0.6 : S.tsCD > 0 ? 0.25 : 1; ringMat.color.setRGB((S.tsCD > 0 && S.ts <= 0 ? 2.5 : 0.6) * k, (S.tsCD > 0 && S.ts <= 0 ? 0.3 : 2.4) * k, (S.tsCD > 0 && S.ts <= 0 ? 0.2 : 3.2) * k); VL.dev.intensity = S.slot === 1 ? 0.6 * k : 0; } };
})();
let yawP = 0, pitchP = 0, swayX = 0, swayY = 0;
function vmTick(dt, t) {
  VM.cam.aspect = camera.aspect; VM.cam.fov = PG.vmFov; VM.cam.updateProjectionMatrix();
  VM.rig.visible = S.mode === 'fight' || (S.mode === 'dead' && S.dead < 0.6) || S.mode === 'victory';
  if (!VM.rig.visible) return;
  // light: the boss's red from wherever it is, cold from above
  const inv = camera.quaternion.clone().invert(), toB = PLANE ? new V3(0, 0.3, -1) : BOSS.position.clone().add(new V3(0, 10, 0)).sub(camera.position).normalize();
  VL.key.position.copy(toB.applyQuaternion(inv)); VL.key.intensity = PLANE ? 0.8 : 0.6 + 0.8 * BM.flesh.emissiveIntensity;
  VL.sky.position.copy(new V3(0, 1, 0.3).applyQuaternion(inv)); VL.muz.intensity = S.flashT > 0 ? 9 : 0;
  const dyaw = wrapPi(P.yaw - yawP), dpit = P.pitch - pitchP; yawP = P.yaw; pitchP = P.pitch;
  swayX = lerp(swayX, clamp(dyaw * 2.2, -0.05, 0.05), Math.min(1, dt * 10)); swayY = lerp(swayY, clamp(dpit * 2.2, -0.05, 0.05), Math.min(1, dt * 10));
  const hs = Math.hypot(P.vel.x, P.vel.z), run = S.dodge >= 0 ? 0.6 : 0;
  VM.run = lerp(VM.run || 0, run, Math.min(1, dt * 6));
  const bob = P.bob * Math.PI * 2 / 1.44, bk = clamp(hs / 2, 0, 1);
  S.kick = Math.max(0, S.kick - dt * 9); S.slide = Math.max(0, S.slide - dt * 16);
  let x = BASE.x + swayX * 0.6 + Math.sin(bob * 0.5) * 0.006 * bk, y = BASE.y - swayY * 0.4 - Math.abs(Math.cos(bob * 0.5)) * 0.006 * bk - VM.run * 0.05, z = BASE.z + S.kick * 0.035;
  let rx = BASE.rx + S.kick * 0.22 - VM.run * 0.55, ry = BASE.ry + swayX * 1.5 + VM.run * 0.3, rz = -swayX * 1.2 + VM.run * 0.25;
  // switching: the one in hand goes down, the other comes up; healing: lowered
  let low = 0;
  if (S.swap >= 0) { S.swap += dt; const k = S.swap / 0.36; if (k < 0.5) low = ease(k * 2); else { if (S.slot !== S.swapTo) { S.slot = S.swapTo; } low = 1 - ease((k - 0.5) * 2); } if (k >= 1) S.swap = -1; }
  if (S.draw >= 0) { S.draw += dt / 0.6; low = Math.max(low, 1 - ease(S.draw)); if (S.draw >= 1) S.draw = -1; }
  if (S.heal >= 0) low = Math.max(low, Math.sin(clamp(S.heal / BAL.healTime, 0, 1) * Math.PI) * 0.8);
  y -= low * 0.22; rx -= low * 0.9;
  if (VM.ready) VM.gun.visible = S.slot === 0;
  DEV.g.visible = S.slot === 1;
  if (S.slot === 1) { DEV.g.position.set(0.09 + swayX * 0.6, -0.075 - swayY * 0.4 - low * 0.2 - Math.abs(Math.cos(bob * 0.5)) * 0.006 * bk, -0.2); DEV.g.rotation.set(0.35 - low * 0.8 - VM.run * 0.4, -0.35 + swayX * 1.5, 0.15 - swayX); }
  DEV.tick(dt, t);
  { const hsp = Math.hypot(P.vel.x, P.vel.z); if (S.slot === 0) PG.show(); else PG.hide();
    const shots = PG.tick(S.bossTS > 0 ? 0 : dt, { moving: hsp > 0.5, sprint: S.dodge >= 0, low, swayX, swayY, bob, canFire: S.mode === 'fight' && S.dead < 0 && S.swap < 0 && S.draw < 0 && S.heal < 0 && S.slot === 0 });
    for (const sh of shots) fire(sh); P.pitch = clamp(P.pitch + PG.recoil.pitch, -1.5, 1.5); P.yaw += PG.recoil.yaw; S.mag = PG.mag; S.reload = PG.reloading ? 0 : -1;
    // aiming: the view closes in (the entrance sets its own fov; only touched in the fight)
    if (S.mode !== 'intro' && S.mode !== 'title') { const f = 2 * Math.atan(Math.tan(70 * Math.PI / 360) / PG.zoom) * 180 / Math.PI; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
    HUD.xh.style.opacity = String(1 - clamp((PG.ads - 0.3) / 0.4, 0, 1)); }
  if (!VM.ready) return;
  const LH = VM.H.gL, mag = VM.P.mag; LH.position.set(0, 0, 0); mag.position.set(0, 0, 0); mag.visible = true;
  if (S.reload >= 0) {
    S.reload += dt; const r = S.reload, D = S.reloadEmpty ? 1.75 : 1.45;
    const tilt = ease(r / 0.25) * (1 - ease((r - D + 0.3) / 0.3)); rz += tilt * 0.45; rx += tilt * 0.18; y += tilt * 0.015;
    if (r > 0.2 && !S.r1) { S.r1 = true; SND.magOut(); }
    if (r > 0.2 && r < 0.9) { mag.position.y = -ease((r - 0.2) / 0.25) * 0.2; mag.visible = r < 0.5; }
    const away = ease((r - 0.15) / 0.3) * (1 - ease((r - 0.75) / 0.3)); LH.position.set(-0.04 * away, -0.16 * away, 0.05 * away);
    if (r > 0.6 && r < 1.05) { mag.visible = true; mag.position.y = -(1 - ease((r - 0.6) / 0.45)) * 0.16; }
    if (r > 1.05 && !S.r2) { S.r2 = true; SND.magIn(); }
    if (S.reloadEmpty && r > D - 0.4 && !S.r3) { S.r3 = true; SND.slideRel(); S.slideLock = false; }
    if (r >= D) { S.reload = -1; S.r1 = S.r2 = S.r3 = false; S.mag = MAG; S.slideLock = false; }
  }
  VM.gun.position.set(x, y, z); VM.gun.rotation.set(rx, ry, rz);
  VM.P.slide.position.z = Math.max(S.slide, S.slideLock ? 0.85 : 0) * 0.026;
  for (let i = VM.shells.length - 1; i >= 0; i--) { const s = VM.shells[i]; s.t += dt; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt; if (s.t > 0.7) { VM.cam.remove(s.m); VM.shells.splice(i, 1); } }
}

/* ================= the boss ================= */
const B = { hp: BAL.bossHP, hpShown: BAL.bossHP, phase: 1, state: 'dormant', t: 0, next: 2, last: '', yaw: 0, droneCD: 12, dragCD: 0, planes: 0, stagger: 0, wake: 0, roarT: -1, lean: 0, look: 0, flare: 0 };
const _w = new V3(), _w2 = new V3();
const coreW = () => BS.core.getWorldPosition(_w.clone());
const headW = () => BS.core.getWorldPosition(new V3());   // (the cube has no head: what came from its eyes comes from its core)
function bossVisible(v) { BOSS.visible = v; BS.setVisible(v); for (const te of WINGS) te.g.visible = v; }
// where a waiting wing's tip is: spread and beating slowly; folded round the body like a cloak (asleep, and dead)
const idleTip = (te, out) => BS.wingPose(te, WT, false, out);
const dormantTip = (te, out) => BS.wingPose(te, WT, true, out);
function predictPlayer(t) { const p = P.pos.clone().addScaledVector(P.vel, t); const r = Math.hypot(p.x, p.z), hi = (PLANE ? PLANE._walk : (ARENA.BOUNDLESS ? 1e9 : ARENA.R)) - 0.5, lo = PLANE ? 0 : ARENA.PILLAR + 1.5; if (r > hi) p.multiplyScalar(hi / r); if (r < lo && r > 1e-3) p.multiplyScalar(lo / r); p.y = 0; return p; }
const SWR = ARENA.R * 0.8;   // how far out a sweeping wing's tip runs
function tentTick(te, dt) {
  te.rootFn(te);
  te.t += dt; const k6 = 1 - Math.exp(-6 * dt), k3 = 1 - Math.exp(-3 * dt);
  switch (te.mode) {
    case 'dormant': dormantTip(te, _w2); te.tipP.lerp(_w2, k3); te.low = lerp(te.low, 1, k3); break;
    case 'idle': idleTip(te, _w2); te.tipP.lerp(_w2, B.state === 'transition' ? 1 - Math.exp(-8 * dt) : k3); te.low = lerp(te.low, 0, k3); break;
    case 'raise': {
      if (te.t < te.wind * 0.72) { te.target.copy(predictPlayer(te.wind - te.t + 0.22)); if (te.dec) te.dec.pos.copy(te.target); }
      _w2.copy(te.base).lerp(te.target, 0.45).setY(32); te.tipP.lerp(_w2, k6); te.low = lerp(te.low, 0, k6); te.glow.visible = true;
      if (te.t >= te.wind) { te.mode = 'strike'; te.t = 0; te.from = te.tipP.clone(); SND.whoosh(te.tipP, false); }
      break;
    }
    case 'strike': { const k = clamp(te.t / 0.22, 0, 1); te.tipP.copy(te.from).lerp(te.target, k * k); te.low = k; if (k >= 1) { impact(te); te.mode = 'lie'; te.t = 0; } break; }
    case 'lie': te.low = 1; te.tipP.copy(te.target).setY(0.3); if (te.t > te.lieDur) { te.mode = 'recover'; te.t = 0; te.glow.visible = false; } break;
    case 'recover': idleTip(te, _w2); te.tipP.lerp(_w2, 1 - Math.exp(-4 * dt)); te.low = lerp(te.low, 0, 1 - Math.exp(-5 * dt)); if (te.t > 0.8) { te.mode = 'idle'; te.t = 0; } break;
    case 'sweepLow': {
      _w2.set(Math.cos(te.a0) * SWR, 0.3, Math.sin(te.a0) * SWR); te.tipP.lerp(_w2, k6); te.low = lerp(te.low, 1, k6); te.glow.visible = Math.sin(WT * 30) > 0;
      if (te.t >= te.wind) { te.mode = 'sweep'; te.t = 0; te.hitDone = false; SND.whoosh(te.tipP, true); }
      break;
    }
    case 'sweep': {
      const k = ease(te.t / te.dur), a = te.a0 + te.dir * te.arc * k; te.tipP.set(Math.cos(a) * SWR, 0.3, Math.sin(a) * SWR); te.low = 1; te.glow.visible = true;
      if (Math.random() < dt * 40) DUST.emit(te.tipP, 2, 2);
      if (!te.hitDone && S.dead < 0 && P.pos.y < 0.5) { const pa = Math.atan2(P.pos.z, P.pos.x), pr = Math.hypot(P.pos.x, P.pos.z), da = Math.abs(wrapPi(pa - a)) * pr; if (pr > ARENA.PILLAR && pr < SWR + 2 && da < 1.3) { te.hitDone = true; damage(BAL.hitSweep, te.tipP); } }
      if (te.t >= te.dur) { te.mode = 'recover'; te.t = 0; te.glow.visible = false; }
      break;
    }
    case 'grab': {   // reaching for you: rears up before it, then comes straight at your face
      const me = camera.position;
      if (te.t < te.wind) { _w2.copy(te.base).lerp(me, 0.45).setY(24 + Math.sin(WT * 6) * 0.8); te.tipP.lerp(_w2, k6); te.low = lerp(te.low, 0, k6); te.glow.visible = true; }
      else { if (!te.from) { te.from = te.tipP.clone(); SND.whoosh(te.tipP, false); } const k = clamp((te.t - te.wind) / 0.4, 0, 1); te.tipP.copy(te.from).lerp(me, k * k); if (k >= 1 && !S.trans) startTrans('in'); }
      break;
    }
    case 'limp': dormantTip(te, _w2); te.tipP.lerp(_w2, 1 - Math.exp(-2 * dt)); te.low = lerp(te.low, 1, 1 - Math.exp(-2 * dt)); te.glow.visible = false; break;
  }
  BS.layWing(te, WT, K);
}
function impact(te) {
  const p = te.target.clone().setY(0); SND.slam(p); S.shake = Math.max(S.shake, 1.4 * clamp(1 - p.distanceTo(P.pos) / 30, 0.2, 1));
  DUST.emit(p.clone().setY(0.2), 40, 6); SPK.emit(p.clone().setY(0.2), 20, 7); GORE.emit(p.clone().setY(0.6), 10, 3);
  if (te.dec) { te.dec.kill = true; te.dec = null; }
  // under it: the cube's own square on the floor
  if (S.dead < 0 && P.pos.y < BS.CUBE.S * K) { const hs = BS.CUBE.S * K / 2 + BODY, q = new V3(P.pos.x - p.x, 0, P.pos.z - p.z).applyAxisAngle(new V3(0, 1, 0), -Math.atan2(p.x, p.z)); if (Math.abs(q.x) < hs && Math.abs(q.z) < hs) damage(BAL.hitSlam, p); }
  shockwave(p, B.phase > 1 ? 20 : 16, 11, BAL.hitWave);
}
const freeTent = () => WINGS.filter((te) => te.mode === 'idle' && te.live);
function slam(n, gapT) {
  const list = freeTent().sort((a, b) => a.tipP.distanceTo(P.pos) - b.tipP.distanceTo(P.pos)).slice(0, n);
  list.forEach((te, i) => later(i * (gapT || 0.7), () => { if (te.mode !== 'idle') return; te.mode = 'raise'; te.t = 0; te.wind = BAL.slamWind[B.phase - 1]; te.lieDur = B.phase > 1 ? 1.1 : 1.6; te.target = predictPlayer(te.wind); te.dec = decal(te.target, 3.4, 0xff3018, te.wind + 0.22); }));
  return n * (gapT || 0.7) + 2.6;
}
function sweep(n) {
  const list = freeTent().slice(0, n); const pa = Math.atan2(P.pos.z, P.pos.x);
  list.forEach((te, i) => later(i * 1.15, () => { if (te.mode !== 'idle') return; const dir = i % 2 ? -1 : 1; te.mode = 'sweepLow'; te.t = 0; te.wind = B.phase > 1 ? 0.8 : 1.0; te.dur = 1.3; te.arc = 2.1; te.dir = dir; te.a0 = pa - dir * 1.05; }));
  return n * 1.15 + 2.6;
}
// the queue of things to happen (in world time: held while time is stopped)
const EV = [];
function later(dt, fn) { EV.push({ at: WT + dt, fn }); }
function evTick() { for (let i = 0; i < EV.length; i++) if (WT >= EV[i].at) { const e = EV[i]; EV.splice(i, 1); i--; e.fn(); } }

function chooseAttack() {
  const p2 = B.phase > 1, d = Math.hypot(P.pos.x, P.pos.z), alive = drones.filter((x) => x.dead < 0).length;
  const opts = [
    ['slam', d < 28 ? 3 : 1.2], ['xspin', 1.7], ['xroam', 1.3], ['xscissor', p2 ? 1.4 : 0.8], ['feathers', 1.5], ['sweep', p2 ? 1.8 : 0.8],
    ['drones', alive < 2 && B.droneCD <= 0 ? 2.4 : 0], ['drag', 0],   // never by chance: see planeDue()
  ];
  if (planeDue() && !S.trans && !PLANE) return 'drag';
  let sum = 0; for (const o of opts) { if (o[0] === B.last) o[1] *= 0.25; sum += o[1]; }
  let r = Math.random() * sum; for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; } return 'slam';
}
function doAttack(kind) {
  const p2 = B.phase > 1; B.last = kind; let dur = 3;
  if (kind === 'slam') dur = slam(p2 ? (Math.random() < 0.5 ? 3 : 2) : (Math.random() < 0.3 ? 2 : 1), p2 ? 0.55 : 0.8);
  else if (kind === 'xspin') { B.flare = 1.5; const dd = p2 ? 7 : 6; makeX('spin', new V3(0, 0, 0), dd, 1.0); if (p2 && Math.random() < 0.4) makeX('roam', predictPlayer(0).add(new V3(rnd(-8, 8), 0, rnd(-8, 8))), dd, 1.2); dur = dd + 1.6; if (p2) later(3, () => slam(1)); }
  else if (kind === 'xroam') { B.flare = 1.5; const dd = 6; makeX('roam', predictPlayer(0).add(new V3(rnd(-9, 9), 0, rnd(-9, 9))), dd, 1.0); dur = dd + 1.6; if (p2) later(2.4, () => featherFall(3, 4, 0.4)); }
  else if (kind === 'xscissor') { B.flare = 1.5; const dd = 6; makeX('scissor', new V3(0, 0, 0), dd, 1.0); dur = dd + 1.6; }
  else if (kind === 'feathers') { B.flare = 0.8; SND.roar(headW(), false); dur = featherFall(p2 ? 10 : 6, p2 ? 7 : 5, p2 ? 0.32 : 0.45); }
  else if (kind === 'sweep') dur = sweep(p2 ? 2 : 1);
  else if (kind === 'drones') { B.droneCD = 28; SND.roar(coreW(), false); const n = p2 ? 4 : 3; for (let i = 0; i < n; i++) later(0.5 + i * 0.35, () => makeDrone(new V3(P.pos.x + rnd(-16, 16), 70 + rnd(0, 12), P.pos.z + rnd(-16, 16)), i, n));   /* they come down out of the sky, not out of it */ dur = 2.5; }
  else if (kind === 'drag') { dur = 99; startDrag(); }
  B.state = 'attack'; B.t = 0; B.attackDur = dur;
}
function bossTick(dt, rdt) {
  const p2 = B.phase > 1;
  B.droneCD -= dt; B.dragCD -= dt; B.flare = Math.max(0, B.flare - dt);
  // turning to face you (slowly; it is huge)
  if (B.state !== 'dormant' && B.state !== 'dead' && !PLANE) { const want = Math.atan2(P.pos.x, P.pos.z); B.yaw += clamp(wrapPi(want - B.yaw), -dt * (p2 ? 0.75 : 0.55), dt * (p2 ? 0.75 : 0.55)); }
  BOSS.rotation.y = B.yaw;
  ARMS.forEach((A, i) => { const sx = i ? 1 : -1; A.rotation.z = sx * (0.06 + 0.04 * Math.sin(WT * 0.7 + i)) + (B.flare > 0 ? sx * 0.25 : 0); A.rotation.x = -0.1 + 0.05 * Math.sin(WT * 0.5 + i * 2) - (B.state === 'dead' ? -0.3 : 0); });
  for (const [m, ph] of BS.LAMPS) m.visible = ((WT + ph) % 1.6) < 0.25;
  // breathing, leaning, the head looking at you
  const br = Math.sin(WT * (p2 ? 2.2 : 1.4));
  TORSO.scale.set(1 + br * 0.012, 1 + br * 0.018, 1 + br * 0.012);
  const stag = B.stagger > 0 ? 1 : 0;
  B.lean = lerp(B.lean, stag ? 0.35 : B.state === 'dead' ? 0.5 : 0, 1 - Math.exp(-2 * dt)); TORSO.rotation.x = B.lean;
  if (B.state !== 'dormant') { const hw = HEAD.getWorldPosition(new V3()), c = camera.position; const look = Math.atan2(hw.y + 2 - c.y, Math.hypot(c.x - hw.x, c.z - hw.z)); B.look = lerp(B.look, B.flare > 0 ? -0.5 : stag ? 0.5 : clamp(look - 0.2, -0.3, 0.6), 1 - Math.exp(-3 * dt)); HEAD.rotation.x = B.look; }
  // glow: veins, eyes, crown, core
  const beat = Math.pow(Math.max(0, Math.sin(WT * (p2 ? 5 : 3.2))), 8);
  if (B.state !== 'dormant' && B.state !== 'intro') {
    BM.flesh.emissiveIntensity = (p2 ? 0.32 : 0.14) + beat * 0.2 + B.flare * 0.3;
    const ek = (p2 ? 3 : 2) * (1 + 0.5 * B.flare); for (const e of EYES) e.material.color.setRGB(ek, p2 ? ek * 0.5 : ek * 0.15, ek * 0.08);
    BM.crownGlow.color.setRGB(1.6 * (1 + 0.4 * B.flare), 0.32, 0.16);
    const ck = (p2 ? 2.6 : 1.8) * (1 + beat * 0.4) * (stag ? 1.8 + Math.sin(WT * 14) * 0.5 : 1); BM.core.color.setRGB(ck, ck * 0.28, ck * 0.08); BS.coreLight.intensity = 160 + beat * 220 + stag * 500; if (arena.under) arena.under.intensity = 140 + beat * 140; coreHalo.material.opacity = 0.15 + beat * 0.1 + stag * 0.25;
  }
  // the cube: it comes apart to attack (and when staggered, and for as long as a laser of its is lit); its core shows while it is apart
  BS.update(dt, WT, { open: B.state === 'attack' || B.state === 'transition' || B.stagger > 0 || XL.length > 0, p2, flare: B.flare, stagger: B.stagger > 0, state: B.state, deadT: B.t, intro: S.mode === 'intro' ? S.intro : -1, title: S.mode === 'title' });
  if (B.stagger > 0) { B.stagger -= dt; if (B.stagger <= 0) showSub('', 0.1); }
  // what it does
  B.t += dt;
  if (B.state === 'fight' || (B.state === 'attack' && B.t > B.attackDur)) {
    if (B.state === 'attack') { B.state = 'fight'; B.next = rnd(...BAL.gap[B.phase - 1]); }
    if (B.stagger <= 0 && !PLANE && S.dead < 0) { B.next -= dt; if (B.next <= 0) doAttack(chooseAttack()); }
  }
  if (B.state === 'transition') { if (B.t > (B.tsEnd || 3.4)) { B.state = 'fight'; B.next = 0.6; B.dragCD = 0; } }
  if (B.state === 'dead') deathTick(dt);
}
function hurtBoss(dmg, p, part) {
  if (B.state === 'dead' || B.state === 'dormant' || B.state === 'intro') return;
  if (B.state === 'transition') { SPK.emit(p, 6, 3); SND.ping(p, false); return; }
  if (part === 'core' && B.stagger > 0) dmg *= BAL.staggerCoreMul;
  // a plane still owed cannot be skipped: its health holds just under that plane's mark until you have been through it
  const floor = B.planes < PLANE_ORDER.length ? BAL.bossHP * (PLANE_AT(B.planes) - 0.03) : 0;
  B.hp = Math.max(floor, B.hp - dmg); hitmark(part === 'core');
  if (part === 'core') { GORE.emit(p, 14, 4); SND.flesh(p, true); SPK.emit(p, 8, 4); } else { SPK.emit(p, 7, 3); SND.ping(p, false); }   // the shell rings; the core bleeds
  if (B.hp <= 0) { bossDie(); return; }
  if (B.phase === 1 && B.hp <= BAL.bossHP * BAL.phase2At) phase2();
}
function phase2() {
  B.phase = 2; B.state = 'transition'; B.t = 0; EV.length = 0; clearX(); clearFeathers();
  for (const te of WINGS) if (te.mode !== 'idle') { te.mode = 'recover'; te.t = 0; if (te.dec) { te.dec.kill = true; te.dec = null; } te.glow.visible = false; }
  SND.roar(headW(), true); S.shake = 2.2; AU.musicBattle(2);
  if (S.ts > 0) { S.ts = 0; S.tsCD = BAL.tsCD; S.tsWave = 0; AU.setMuffle(false); }   // yours ends: time is its now
  B.tsEnd = BAL.bossTsCue + BAL.bossTsDur + 0.9;   // it stays in its transition (no ordinary attacks) until its stop is over
  later(BAL.bossTsCue, bossTimeStop);
  showMsg('KERNEL PANIC', '', 3.2);
}
// At half health it stops time for itself: everything still moves except you (you cannot move, look, shoot or dodge). It uses the time:
// blades and a laser on you while you are held (at most BAL.bossTsCap damage in all, the user's compensation), and it lays what comes
// when time starts again: feathers marked round you and a shockwave from it, both clear to see while you wait.
function bossTimeStop() {
  if (B.state === 'dead' || S.dead >= 0) return;
  const D = BAL.bossTsDur;
  S.bossTS = D; S.bossDmg = 0; S.tickN = Math.ceil(D); S.tsWave = 0; SND.tsOn(); AU.setMuffle(true); PG.fireUp(); PG.aimUp(); keysClear();
  showSub('It has stopped time. You cannot move.', D);
  later(0.4, () => featherFall(3, 2.5, 0.3));                                              // on you, now
  later(1.6, () => makeX('spin', P.pos.clone().setY(0), 1.8, 0.6));                        // through you, now (gone before you are free)
  later(D - 0.3, () => featherFall(5, 6, 0.25));                                           // marked as you wait, they land just after you come free
  later(D + 0.35, () => { shockwave(new V3(0, 0, 0), ARENA.R + 2, 13, BAL.hitRoarWave, 0.7); SND.boom(new V3(0, 0, 0), true); });   // jump it
}
function keysClear() { for (const k in keys) keys[k] = false; }
function bossDie() {
  B.state = 'dead'; B.t = 0; EV.length = 0; clearX(); clearFeathers(); S.end = 0;
  for (const te of WINGS) { te.mode = 'limp'; if (te.dec) { te.dec.kill = true; te.dec = null; } }
  for (const d of drones) if (d.dead < 0) killDrone(d);
  SND.roar(headW(), true); S.shake = 2;
}
function deathTick(dt) {
  const t = B.t, flick = Math.random() < 0.5 ? 1 : 0.2;
  if (t < 3) { const ck = 8 * flick; BM.core.color.setRGB(ck, ck * 0.3, ck * 0.1); BS.coreLight.intensity = 1200 * flick; if (Math.random() < dt * 20) GORE.emit(coreW(), 4, 4); }
  if (t >= 3 && !B.burst) { B.burst = true; const c = coreW(); SND.boom(c, true); SND.boom(c, true); SPK.emit(c, 160, 12); GORE.emit(c, 160, 9); BS.core.visible = false; coreHalo.visible = false; BS.coreLight.intensity = 0; S.shake = 2.5; AU.musicEnd(); }
  if (t > 3) { BM.flesh.emissiveIntensity = Math.max(0, BM.flesh.emissiveIntensity - dt * 0.4); BM.crownGlow.color.multiplyScalar(Math.exp(-dt * 2)); EYES.forEach((e, i) => { if (t > 3.3 + i * 0.3) e.material.color.setRGB(0, 0, 0); }); HEAD.rotation.x = lerp(HEAD.rotation.x, 0.9, 1 - Math.exp(-dt)); }
  if (t > 4.5 && !B.said) { B.said = true; showMsg('PROCESS TERMINATED', '', 7); HUD.boss.style.opacity = '0'; S.mode = 'victory'; }
  if (t > 11 && !B.said2) { B.said2 = true; showSub('Press E to fight again', 999); }
}

/* ================= drones (the tower's, as in js/towercombat.js; a bigger, finer one may come from the drone thread later) ================= */
const DRONE = (() => {
  const p = [], eye = [], rot = []; const add = (g, list) => (list || p).push(g);
  { const g = new THREE.BoxGeometry(0.44, 0.15, 0.6); add(g); } { const g = new THREE.BoxGeometry(0.3, 0.09, 0.36); g.translate(0, 0.11, 0.02); add(g); }
  { const g = new THREE.BoxGeometry(0.2, 0.12, 0.16); g.translate(0, -0.06, -0.3); add(g); } { const g = new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8); g.rotateX(Math.PI / 2); g.translate(0, -0.11, -0.4); add(g); }
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { { const g = new THREE.BoxGeometry(0.05, 0.04, 0.58); g.rotateY(Math.atan2(x, z)); g.translate(x * 0.21, 0, z * 0.21); add(g); } { const g = new THREE.CylinderGeometry(0.05, 0.06, 0.1, 12); g.translate(x * 0.42, 0.02, z * 0.42); add(g); } { const g = new THREE.TorusGeometry(0.25, 0.012, 6, 32); g.rotateX(Math.PI / 2); g.translate(x * 0.42, 0.06, z * 0.42); add(g); } }
  { const g = new THREE.SphereGeometry(0.045, 12, 8); g.translate(0, -0.02, -0.31); add(g, eye); } { const g = new THREE.BoxGeometry(0.46, 0.006, 0.035); add(g, rot); }
  return { body: mergeGeometries(p), eye: mergeGeometries(eye), rotor: mergeGeometries(rot) };
})();
const droneMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, metalness: 0.85, roughness: 0.4, envMap: env, envMapIntensity: 0.7 });
const droneEye = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.3, 0.1) });
const discMat = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
const drones = [], bolts = [];
function makeDrone(from, slot, n) {
  const g = new THREE.Group(); g.scale.setScalar(1.4); g.add(new THREE.Mesh(DRONE.body, droneMat)); const eye = new THREE.Mesh(DRONE.eye, droneEye); g.add(eye);
  const rotors = []; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const r = new THREE.Mesh(DRONE.rotor, droneMat); r.position.set(x * 0.42, 0.08, z * 0.42); g.add(r); rotors.push(r); const d = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), discMat); d.rotation.x = -Math.PI / 2; d.position.copy(r.position); g.add(d); }
  const halo = glow(0xff2a10, 0.6); halo.position.set(0, -0.02, -0.34); halo.material.opacity = 0.6; g.add(halo);
  g.position.copy(from); scene.add(g); GORE.emit(from, 12, 3);
  const d = { g, eye, halo, rotors, hp: 3, slot, n, phase: rnd(0, TAU), vel: new V3(rnd(-3, 3), 4, rnd(-3, 3)), fire: rnd(2.2, 4.0), charge: -1, dead: -1, spin: rnd(-6, 6), snd: null, rad: rnd(7, 10.5), hgt: rnd(2.2, 4.8) };
  drones.push(d); return d;
}
const _tmp = new V3();
function droneTick(d, dt) {
  if (d.dead >= 0) { d.dead += dt; d.vel.y -= 9.8 * dt; d.g.position.addScaledVector(d.vel, dt); d.g.rotation.y += d.spin * dt; d.g.rotation.x += d.spin * 0.3 * dt; if (d.g.position.y < 0.2 && d.vel.y < 0) { d.vel.multiplyScalar(0.3); d.vel.y = 0; d.g.position.y = 0.2; } if (Math.random() < dt * 20) SPK.emit(d.g.position, 2, 2); if (d.dead > 5) { scene.remove(d.g); d.gone = true; } return; }
  const a = d.slot / d.n * TAU + WT * 0.22 + Math.sin(WT * 0.5 + d.phase) * 0.4, me = chest();
  const want = new V3(me.x + Math.cos(a) * d.rad, me.y + d.hgt + Math.sin(WT * 0.9 + d.phase) * 0.8, me.z + Math.sin(a) * d.rad);
  const wr = Math.hypot(want.x, want.z), lim = PLANE ? PLANE.radius + 4 : ARENA.R + 3; if (!PLANE && wr < ARENA.PILLAR + 2) want.multiplyScalar((ARENA.PILLAR + 2) / Math.max(wr, 0.01)).setY(me.y + d.hgt); if (wr > lim) { want.x *= lim / wr; want.z *= lim / wr; }
  _tmp.subVectors(want, d.g.position); const acc = _tmp.multiplyScalar(2.2).addScaledVector(d.vel, -1.6);
  d.vel.addScaledVector(acc, dt); if (d.vel.length() > 13) d.vel.setLength(13); d.g.position.addScaledVector(d.vel, dt);
  if (!PLANE) { const r = Math.hypot(d.g.position.x, d.g.position.z); const kr = ARENA.PILLAR + 0.5; if (r < kr && d.g.position.y < 20 * K) { d.g.position.x *= kr / Math.max(r, 0.01); d.g.position.z *= kr / Math.max(r, 0.01); } }
  const look = me.clone().sub(d.g.position); d.g.rotation.order = 'YXZ'; d.g.rotation.y = Math.atan2(-look.x, -look.z);
  d.g.rotation.x = clamp(-d.vel.dot(new V3(-Math.sin(d.g.rotation.y), 0, -Math.cos(d.g.rotation.y))) * 0.04, -0.4, 0.4); d.g.rotation.z = clamp(d.vel.dot(new V3(Math.cos(d.g.rotation.y), 0, -Math.sin(d.g.rotation.y))) * 0.04, -0.4, 0.4);
  for (const r of d.rotors) r.rotation.y += dt * 80;
  const near = d.g.position.distanceTo(me) < 30 && S.dead < 0;
  if (d.charge < 0) { d.fire -= dt; if (d.fire <= 0 && near) { d.charge = 0; SND.charge(d.g.position); } }
  else { d.charge += dt; d.halo.scale.setScalar(0.6 + d.charge * 2.4); d.halo.material.opacity = 0.6 + d.charge;
    if (d.charge >= 0.45) { d.charge = -1; d.fire = rnd(1.8, 3.3); d.halo.scale.setScalar(0.6); d.halo.material.opacity = 0.6;
      const from = d.g.localToWorld(new V3(0, -0.11, -0.56)), aimAt = me.clone().addScaledVector(P.vel, 0.25 + Math.random() * 0.2);
      const v = aimAt.sub(from).normalize(); v.x += rnd(-0.03, 0.03); v.y += rnd(-0.03, 0.03); v.z += rnd(-0.03, 0.03); v.normalize().multiplyScalar(24); shootBolt(from, v); SND.zap(from); } }
  if (!d.snd && AU.running()) d.snd = AU.loop('drone'); if (d.snd) d.snd.set(d.g.position, 0.11, 1 + d.vel.length() * 0.01);
}
const boltGeo = (() => { const g = new THREE.CylinderGeometry(0.025, 0.012, 0.9, 6); g.rotateX(Math.PI / 2); return g; })();
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.4, 0.15), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
function shootBolt(p, v) { const m = new THREE.Mesh(boltGeo, boltMat); m.position.copy(p); m.lookAt(p.clone().add(v)); scene.add(m); const h = glow(0xff4a20, 0.7); m.add(h); h.position.z = 0.4; bolts.push({ m, v, life: 3, whizz: false }); }
function boltTick(b, dt) {
  const p0 = b.m.position.clone(); b.m.position.addScaledVector(b.v, dt); b.life -= dt;
  const me = chest(), seg = b.m.position.clone().sub(p0), tt = clamp(me.clone().sub(p0).dot(seg) / Math.max(seg.lengthSq(), 1e-6), 0, 1), cp = p0.clone().addScaledVector(seg, tt), dd = cp.distanceTo(me);
  if (dd < 0.5 && S.dead < 0) { damage(BAL.hitBolt, p0, 0.15); b.life = 0; SPK.emit(cp, 8, 3); } else if (dd < 2 && !b.whizz) { b.whizz = true; SND.whizz(cp); }
  if (b.m.position.y < 0) { SPK.emit(b.m.position, 8, 3); b.life = 0; SND.ricochet(b.m.position); }
  if (b.life <= 0) { scene.remove(b.m); b.gone = true; }
}
function killDrone(d) { d.dead = 0; d.eye.visible = false; d.halo.visible = false; d.vel.multiplyScalar(0.3).add(new V3(rnd(-2, 2), 2, rnd(-2, 2))); SPK.emit(d.g.position, 50, 6); SND.boom(d.g.position, false); if (d.snd) { d.snd.stop(); d.snd = null; } }
function hurtDrone(d, p) { d.hp -= PHYREX.dmgMul; SPK.emit(p, 14, 4); SND.ping(p, false); hitmark(false); if (d.hp <= 0) killDrone(d); }

/* ================= the planes ================= */
// It drags you through into another place: a wing comes for your face, the picture tears, and you are there. Three anchors hold
// the plane together; shoot them all and it tears again, back to the deck, with its core open. There is no time limit: the anchors are the only way out. The places themselves come from their own modules (see the contract in the header of this file's thread
// notes: buildPlane(T) -> { root, floorY 0, radius, canStand, spawn, background, fog, tick, enter, exit, dispose }).
const PLANES = { moon: null, pool: null };
// Every plane is guaranteed, in this order, at a fixed share of the boss's health, never left to chance (the user's rule; keep it when
// adding planes): the moon station in the first half (75 %), the pool in the second (25 %). The boss's health cannot fall past a plane's
// mark until you have been through that plane, so none can be skipped. Add a plane by adding a row here.
const PLANE_PLAN = [['moon', 0.75], ['pool', 0.25]];
const PLANE_ORDER = PLANE_PLAN.map((r) => r[0]);
const PLANE_AT = (i) => PLANE_PLAN[i][1];
const planeDue = () => B.planes < PLANE_ORDER.length && B.hp <= BAL.bossHP * PLANE_AT(B.planes);
async function loadPlane(name) {
  if (PLANES[name]) return PLANES[name];
  const T = { THREE, scene, camera, renderer, time: () => WT, onEvent: (e) => { if (e === 'lightning') { SND.boom(null, false); S.shake = Math.max(S.shake, 0.3); } } };
  try { const mod = await import(`./bossplane_${name}.js`); PLANES[name] = mod.buildPlane(T); PLANES[name].real = true; }
  catch (e) { console.warn('plane ' + name + ' not ready, using a stand-in', e); PLANES[name] = standInPlane(name); }
  if (PLANES[name].root.parent) PLANES[name].root.parent.remove(PLANES[name].root);
  return PLANES[name];
}
for (const n of PLANE_ORDER) setTimeout(() => loadPlane(n), 4000);   // built quietly after the page is up, so the drag does not stall
// stand-ins, drawn here until the real planes are delivered: a grey moon deck under a red burning planet; a white tiled floor with cubes
function standInPlane(name) {
  const root = new THREE.Group(), U2 = { t: 0 };
  root.add(new THREE.HemisphereLight(name === 'moon' ? 0xff6040 : 0xffffff, 0x101010, name === 'moon' ? 0.8 : 1.0));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 64), new THREE.MeshStandardMaterial({ color: name === 'moon' ? 0x55504c : 0xe8ecef, roughness: 0.8 })); floor.rotation.x = -Math.PI / 2; root.add(floor);
  const cubes = [];
  if (name === 'moon') {
    const planet = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.35, 0.15) })); planet.position.set(0, -120, -900); root.add(planet);
    const kl = new THREE.DirectionalLight(0xff5030, 1.5); kl.position.set(0, -0.3, -1); root.add(kl);
  } else {
    const box = new THREE.BoxGeometry(1, 1, 1), bm = new THREE.MeshStandardMaterial({ color: 0x111111 }), wm = new THREE.MeshStandardMaterial({ color: 0xf0f0f0 });
    for (let i = 0; i < 160; i++) { const m = new THREE.Mesh(box, i % 2 ? bm : wm); m.position.set(rnd(-40, 40), rnd(2, 40), rnd(-40, 40)); m.scale.setScalar(rnd(0.4, 2.5)); root.add(m); cubes.push([m, new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))]); }
    const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(3, 10, 2); root.add(dl);
  }
  return { root, floorY: 0, radius: 21, spawn: { x: 0, z: 16, yaw: 0 }, background: new THREE.Color(name === 'moon' ? 0x0a0202 : 0x202428), fog: new THREE.FogExp2(name === 'moon' ? 0x1a0402 : 0x9aa0a8, 0.012),
    tick(dt) { U2.t += dt; for (const [m, w] of cubes) { m.rotation.x += w.x * dt; m.rotation.y += w.y * dt; m.position.y += Math.sin(U2.t + m.id) * dt * 0.5; } }, enter() {}, exit() {}, dispose() {}, standIn: true };
}
// the anchors: a white-metal shard round a burning knot of flesh, rings turning round it, a cable of light up into the sky
const anchors = [];
function makeAnchors() {
  const spots = [[-8, 3.2, -8], [8, 4.2, -1], [-3, 4.6, 9]];
  for (const [x, y, z] of spots) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), BM.porc); shard.scale.set(0.7, 1.6, 0.7); g.add(shard);
    const knot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.7, 0.25) })); g.add(knot);
    const rings = []; for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.4, 0.04, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.22, 0.1) })); g.add(r); rings.push(r); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 120, 6, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.1, 0.05), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.y = 60; g.add(beam);
    const h = glow(0xff3010, 2.2); h.material.opacity = 0.5; g.add(h);
    anchors.push({ g, knot, shard, rings, hp: BAL.anchorHP, dead: false, y0: y, ph: Math.random() * TAU });
  }
}
function clearAnchors() { for (const a of anchors) scene.remove(a.g); anchors.length = 0; }
function anchorTick(a, dt) {
  if (a.dead) { a.g.scale.multiplyScalar(Math.exp(-dt * 6)); if (a.g.scale.x < 0.02) { scene.remove(a.g); a.gone = true; } return; }
  a.g.position.y = a.y0 + Math.sin(WT * 1.3 + a.ph) * 0.3; a.shard.rotation.y += dt * 0.6; a.rings[0].rotation.x += dt * 1.5; a.rings[1].rotation.y += dt * 1.1;
  const k = 2.2 + Math.sin(WT * 6 + a.ph) * 0.6; a.knot.material.color.setRGB(k, k * 0.15, k * 0.06);
}
function hurtAnchor(a, p) {
  a.hp -= BAL.dmgBody * PHYREX.dmgMul; GORE.emit(p, 8, 3); SPK.emit(p, 6, 3); SND.flesh(p, true); hitmark(true);
  if (a.hp <= 0) { a.dead = true; SND.boom(a.g.position, true); GORE.emit(a.g.position, 80, 7); SPK.emit(a.g.position, 60, 8); S.shake = 1;
    const left = anchors.filter((x) => !x.dead).length; anchorHud(); if (left === 0) { S.plane.done = true; later(0.8, () => startTrans('out')); } }
}
function anchorHud() { const left = anchors.filter((x) => !x.dead).length; HUD.anch.innerHTML = `ANCHORS ${3 - left} / 3<br><span style="font-size:11px;opacity:.7">break the anchors to tear your way out</span>`; HUD.anch.style.opacity = PLANE ? '1' : '0'; }
function startDrag() {
  const te = freeTent().sort((a, b) => a.tipP.distanceTo(P.pos) - b.tipP.distanceTo(P.pos))[0] || WINGS[0];
  te.mode = 'grab'; te.t = 0; te.wind = 1.7; te.from = null; SND.roar(headW(), false); B.flare = 2; B.grabT = te;
  S.nextPlane = PLANE_ORDER[Math.min(B.planes, PLANE_ORDER.length - 1)]; loadPlane(S.nextPlane);
  showSub('It reaches for you', 1.8);
}
function startTrans(dir) {
  S.trans = { dir, t: 0, swapped: false };
  if (dir === 'in') { SND.tear(); S.shake = 2; }
  else { SND.tear(); }
}
async function transTick(dt) {
  const T = S.trans; if (!T) return; T.t += dt;
  const k = T.t < 0.6 ? ease(T.t / 0.6) : 1 - ease((T.t - 0.9) / 0.9);
  grade.uniforms.uTear.value = k;
  if (T.t >= 0.6 && !T.swapped) { T.swapped = true; if (T.dir === 'in') await enterPlane(S.nextPlane); else exitPlane(true); }
  if (T.t > 1.8) { S.trans = null; grade.uniforms.uTear.value = 0; }
}
function clearHazards() {
  EV.length = 0; clearX(); clearFeathers();
  for (const d of decals) d.kill = true; for (const w of waves) { scene.remove(w.m); } waves.length = 0;
  for (const d of drones) { scene.remove(d.g); if (d.snd) d.snd.stop(); } drones.length = 0;
  for (const b of bolts) scene.remove(b.m); bolts.length = 0;
  SPK.clear(); GORE.clear(); DUST.clear();
}
async function enterPlane(name) {
  const pl = await loadPlane(name);
  clearHazards();
  for (const te of WINGS) { te.mode = 'idle'; te.t = 0; te.glow.visible = false; te.from = null; }
  arena.root.visible = false; bossVisible(false);
  // how far you may go: a plane whose spawn lies outside its flat radius (the pool's deck) keeps you in with its own canStand
  { const sd = Math.hypot(pl.spawn.x, pl.spawn.z); pl._hard = sd > pl.radius - 1 ? Math.max(75, sd + 10) : pl.radius; pl._walk = Math.max(pl.radius, sd + 3); }
  scene.add(pl.root); PLANE = pl; S.plane = { name, t: 0, done: false, next: 2.5 };
  S.saved = { bg: scene.background, fog: scene.fog };
  scene.background = pl.background || new THREE.Color(0); scene.fog = pl.fog || null;
  P.pos.set(pl.spawn.x, 0, pl.spawn.z); P.yaw = pl.spawn.yaw || 0; P.pitch = 0.05; P.vel.set(0, 0, 0); P.ground = true;
  try { pl.enter && pl.enter(); } catch (e) { console.warn(e); }
  makeAnchors(); anchorHud();
  showMsg(name === 'moon' ? 'BLOOD MOON STATION' : 'THE BROKEN POOL', 'break the three anchors', 3);
  B.planes++;
}
function exitPlane(won) {
  const pl = PLANE; if (!pl) return;
  try { pl.exit && pl.exit(); } catch (e) { console.warn(e); }
  scene.remove(pl.root); PLANE = null; scene.background = S.saved.bg; scene.fog = S.saved.fog; camera.far = FAR0; camera.updateProjectionMatrix();
  clearHazards(); clearAnchors(); HUD.anch.style.opacity = '0';
  arena.root.visible = true; bossVisible(true);
  for (const te of WINGS) { te.mode = 'idle'; te.t = 0; te.glow.visible = false; te.from = null; idleTip(te, te.tipP); }
  const a = Math.atan2(P.pos.x, P.pos.z) || 0; P.pos.set(Math.sin(B.yaw) * 27, 0, Math.cos(B.yaw) * 27); P.yaw = B.yaw; P.vel.set(0, 0, 0);
  B.dragCD = BAL.dragCD; B.state = 'fight'; B.next = won ? BAL.staggerTime + 1 : 2;
  if (won) { B.stagger = BAL.staggerTime; showMsg('CORE EXPOSED', '', 2.5); showSub('Shoot the core: double damage', BAL.staggerTime); SND.roar(headW(), false); }
}
function planeTick(dt) {
  const st = S.plane; if (!st || !PLANE) return;
  st.t += dt; anchorHud();
  if (PLANE.glitch) grade.uniforms.uGlitch.value = clamp(PLANE.glitch() || 0, 0, 1);
  if (st.done) return;
  st.next -= dt;
  if (st.next <= 0) {
    const r = Math.random();
    if (r < 0.35) { featherFall(Math.random() < 0.5 ? 3 : 5, 5, 0.45); st.next = rnd(2.8, 3.6); }
    else if (r < 0.6) { makeX('spin', new V3(0, 0, 0), 5.5, 1.0); st.next = 7; }
    else if (r < 0.85) { makeX('roam', predictPlayer(0).add(new V3(rnd(-8, 8), 0, rnd(-8, 8))), 5.5, 1.0); st.next = 6.5; }
    else { if (drones.filter((x) => x.dead < 0).length < 3) for (let i = 0; i < 2; i++) makeDrone(randomFloor().setY(12), i, 2); st.next = 2.5; }
  }
}
/* ================= firing ================= */
const raySphere = (o, dir, c, r) => { const oc = o.clone().sub(c), b = oc.dot(dir), cc = oc.lengthSq() - r * r, h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : (-b + Math.sqrt(h) > 0 ? 0 : -1); };
function rayCylOut(o, d, R) { const a = d.x * d.x + d.z * d.z, b = 2 * (o.x * d.x + o.z * d.z), c = o.x * o.x + o.z * o.z - R * R, h = b * b - 4 * a * c; if (h < 0 || a < 1e-9) return Infinity; const t = (-b - Math.sqrt(h)) / (2 * a); return t > 0 ? t : Infinity; }
function fire(shot) {   // one round from the machine gun: a ray (spread already in it) from js/phyrexgun.js
  S.shake = Math.max(S.shake, 0.18);
  const o = shot.origin, d = shot.dir, MUL = shot.dmgMul;
  let best = 300, hit = null;
  if (d.y < -1e-4) best = Math.min(best, -o.y / d.y);
  if (!PLANE && BOSS.visible) {
    const h = BS.ray(o, d, best); if (h) { best = h.t; hit = { kind: 'boss', part: h.part, idx: h.idx, dmg: h.part === 'core' ? BAL.dmgCore : BAL.dmgShell }; }   // shut, only the shell can be hit; apart, the core shows between the cubes
  }
  for (const te of (BOSS.visible ? WINGS : [])) { const t = BS.rayWing(te, o, d, best, K); if (t >= 0 && t < best) { best = t; hit = { kind: 'boss', part: 'tent', idx: te.c.i, dmg: te.low > 0.8 ? BAL.dmgTentDown : BAL.dmgTentAir }; } }
  for (const dr of drones) if (dr.dead < 0) { const t = raySphere(o, d, dr.g.position, 0.7); if (t >= 0 && t < best) { best = t; hit = { kind: 'drone', dr }; } }
  for (const a of anchors) if (!a.dead) { const t = raySphere(o, d, a.g.position, 1.3); if (t >= 0 && t < best) { best = t; hit = { kind: 'anchor', a }; } }
  const p = o.clone().addScaledVector(d, best);
  PG.tracer(p);
  if (hit && hit.kind === 'boss') { hurtBoss(hit.dmg * MUL, p, hit.part); if (hit.idx != null) BS.flash(hit.idx, 0.35); }
  else if (hit && hit.kind === 'drone') hurtDrone(hit.dr, p);
  else if (hit && hit.kind === 'anchor') hurtAnchor(hit.a, p);
  else if (best < 299) { SPK.emit(p, 7, 3); SND.ricochet(p); }
}
function startReload() { if (S.dead >= 0) return; PG.reload(); }
function ejectShell() { if (!VM.ready) return; const m = new THREE.Mesh(shellGeo, shellMat); VM.cam.add(m); const port = VM.P.group.localToWorld(new V3(0.012, 0.012, -0.13)); VM.cam.worldToLocal(port); m.position.copy(port); VM.shells.push({ m, v: new V3(rnd(0.9, 1.3), rnd(1.1, 1.6), rnd(-0.1, 0.25)), w: new V3(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)), t: 0 }); }

/* ================= time stop ================= */
function useTimeStop() {
  if (S.swap >= 0 || S.dead >= 0) return;
  if (S.ts > 0 || S.tsCD > 0) { SND.deny(); return; }
  S.ts = BAL.tsDur; S.tsWave = 0; SND.tsOn(); AU.setMuffle(true); S.tickN = Math.ceil(BAL.tsDur);
}
function tsTick(rdt) {
  if (S.ts > 0) { S.ts -= rdt; if (Math.ceil(S.ts) < S.tickN) { S.tickN = Math.ceil(S.ts); if (S.tickN > 0) SND.tick(); } if (S.ts <= 0) { S.ts = 0; S.tsCD = BAL.tsCD; S.tsWave = 0; SND.tsOff(); AU.setMuffle(false); } }
  else if (S.tsCD > 0) S.tsCD = Math.max(0, S.tsCD - rdt);
  if (S.bossTS > 0) { S.bossTS -= rdt; if (Math.ceil(S.bossTS) < S.tickN) { S.tickN = Math.ceil(S.bossTS); if (S.tickN > 0) SND.tick(); } if (S.bossTS <= 0 || S.dead >= 0 || B.state === 'dead') { S.bossTS = 0; S.inv = Math.max(S.inv, 0.6); S.tsWave = 0;   /* a breath to move before anything can touch you */ SND.tsOff(); AU.setMuffle(false); showSub('', 0.1); } }
  S.stopK = lerp(S.stopK, S.ts > 0 || S.bossTS > 0 ? 1 : 0, 1 - Math.exp(-rdt * 10));
  S.tsWave += rdt * 1.6; grade.uniforms.uStop.value = S.stopK; grade.uniforms.uWave.value = S.tsWave;
}
function dodge() {
  if (S.mode !== 'fight' || S.dead >= 0 || S.dodge >= 0 || S.dodgeCD > 0 || S.heal >= 0 || !P.ground) return;
  let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); if (!fw && !st) fw = -1;   // no direction held: a step back
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw); S.dodgeDir.set(-sy * fw + cy * st, 0, -cy * fw - sy * st).normalize();
  S.dodge = 0; S.dodgeCD = DODGE.dur + DODGE.cd; S.inv = Math.max(S.inv, DODGE.inv); S.dodgeTilt = st; SND.dodge();
}
function swapTo(slot) { if (slot === S.slot && S.swap < 0) return; if (PG.reloading || S.heal >= 0) return; PG.fireUp(); PG.aimUp(); S.swapTo = slot; S.swap = 0; SND.swap(); }

/* ================= being hurt, healing, dying ================= */
function damage(n, from, inv) {
  if (S.dead >= 0 || S.mode !== 'fight' || S.inv > 0) return;
  if (window.SCF_INFHP && window.SCF_INFHP()) return;   // Admin settings: Unlimited health
  if (S.bossTS > 0) { n = Math.min(n, BAL.bossTsCap - S.bossDmg); if (n <= 0) return; S.bossDmg += n; inv = 0.25; }   // held in its time stop: 10 at most in all
  S.hp -= n; S.hurtT = 1; S.inv = inv == null ? 0.6 : inv; S.shake = Math.max(S.shake, 1.0); SND.hurt();
  if (S.hp <= 0) { S.hp = 0; S.dead = 0; S.mode = 'dead'; showMsg('<span style="color:#b8201a;letter-spacing:.5em">YOU DIED</span>', '', 3.2); }
}
function heal() { if (S.heals <= 0 || S.heal >= 0 || S.hp >= BAL.playerHP || S.dead >= 0 || S.reload >= 0 || S.swap >= 0) return; S.heal = 0; S.heals--; S.healed = false; }
function resetFight() {
  clearHazards(); clearAnchors();
  if (PLANE) { try { PLANE.exit && PLANE.exit(); } catch (e) {} scene.remove(PLANE.root); PLANE = null; scene.background = S.saved.bg; scene.fog = S.saved.fog; camera.far = FAR0; camera.updateProjectionMatrix(); arena.root.visible = true; }
  bossVisible(true); BS.reset(); BS.core.visible = true; coreHalo.visible = true; HUD.anch.style.opacity = '0'; grade.uniforms.uTear.value = 0; grade.uniforms.uGlitch.value = 0; S.trans = null;
  Object.assign(B, { hp: BAL.bossHP, hpShown: BAL.bossHP, phase: 1, state: 'fight', t: 0, next: 3.5, last: '', droneCD: 12, dragCD: 0, planes: 0, stagger: 0, burst: false, said: false, said2: false, flare: 0 });
  for (const te of WINGS) { te.mode = 'idle'; te.t = 0; te.glow.visible = false; te.live = true; }
  Object.assign(S, { hp: BAL.playerHP, hpShown: BAL.playerHP, heals: BAL.heals, heal: -1, inv: 0, dead: -1, mode: 'fight', ts: 0, tsCD: 0, mag: MAG, reload: -1, slideLock: false, plane: null, end: -1, draw: 0, dodge: -1, dodgeCD: 0, bossTS: 0, bossDmg: 0 }); PG.reset();
  AU.setMuffle(false);
  P.pos.set(SPAWN.x, 0, SPAWN.z); P.yaw = 0; P.pitch = 0.05; P.vel.set(0, 0, 0); P.ground = true; B.yaw = 0;
  HUD.boss.style.opacity = '1'; showSub('', 0.1); SND.roar(headW(), false); AU.musicBattle(1);
}

/* ================= the entrance ================= */
// You stand before it; your eyes are drawn up to its head (closer, as if you lean in to look), it wakes eye by eye, the head lifts,
// the light runs down its neck to the core, which catches; the wings unfold; it roars. Then you are free.
function startIntro() {
  S.mode = 'intro'; S.intro = 0; HUD.title.style.display = 'none'; AU.musicIntro();
  for (const te of WINGS) te.mode = 'dormant';
}
const INTRO_END = 10.6;
function introTick(dt) {
  const t = S.intro += dt;
  if (!S.introAim) { const hw = headW(), cw = coreW(), dz = SPAWN.z; S.introAim = [Math.atan2(hw.y - EYE, dz - hw.z), Math.atan2(cw.y - EYE, dz - cw.z)]; }
  const [headPitch, corePitch] = S.introAim;
  let pitch, fov;
  if (t < 2.8) { pitch = lerp(0.05, headPitch, ease(t / 2.2)); fov = lerp(70, 28, ease(t / 2.8)); }
  else if (t < 5.6) { const k = ease((t - 3.2) / 2.4); pitch = lerp(headPitch, corePitch, k); fov = lerp(28, 36, k); }
  else if (t < 8.0) { const k = ease((t - 5.6) / 2.0); pitch = lerp(corePitch, 0.55, k); fov = lerp(36, 76, k); }
  else { const k = ease((t - 8.6) / 1.8); pitch = lerp(0.55, 0.25, k); fov = lerp(76, 70, k); }
  P.pitch = pitch; P.yaw = 0; camera.fov = fov; camera.updateProjectionMatrix();
  // the eyes, top first
  EYES.forEach((e, i) => { const k = clamp((t - 0.8 - i * 0.35) / 0.25, 0, 1); const v = k * (2 + 2 * Math.max(0, 1 - (t - 0.8 - i * 0.35) * 2)); e.material.color.setRGB(v, v * 0.15, v * 0.08); });
  HEAD.rotation.x = lerp(0.75, -0.05, ease((t - 2.6) / 1.6)) + (t > 8 ? Math.sin(t * 30) * 0.02 * clamp(9.5 - t, 0, 1) : 0);
  BM.crownGlow.color.setRGB(1.6 * ease((t - 3.2) / 0.8), 0.32 * ease((t - 3.2) / 0.8), 0.16 * ease((t - 3.2) / 0.8));
  BM.flesh.emissiveIntensity = 0.3 * ease((t - 3.4) / 2.2);
  if (t > 5.6) { const ck = 1.8 + 5 * Math.max(0, 1 - (t - 5.6) * 1.5); BM.core.color.setRGB(ck, ck * 0.28, ck * 0.08); BS.coreLight.intensity = 160 + 1400 * Math.max(0, 1 - (t - 5.6)); coreHalo.material.opacity = 0.7; if (!S.coreLit) { S.coreLit = true; SPK.emit(coreW(), 40, 6); S.shake = 0.8; } }
  if (t > 5.8) WINGS.forEach((te, i) => { if (te.mode === 'dormant' && t > 5.8 + Math.floor(i / 2) * 0.45) { te.mode = 'idle'; SND.whoosh(te.tipP, true); DUST.emit(te.base, 10, 4); } });
  if (t > 8.0 && !S.roared) { S.roared = true; SND.roar(headW(), true); S.shake = 2.4; shockwave(new V3(0, 0, 0), ARENA.R + 2, 15, 0, 0.8); }
  if (t > 8.4 && !S.named) { S.named = true; showMsg('THE KERNEL', '', 3.5); }
  if (t > 9.4) HUD.boss.style.opacity = '1';
  if (t > INTRO_END) { S.mode = 'fight'; S.introSeen = true; B.state = 'fight'; B.next = 2.2; S.draw = 0; camera.fov = 70; camera.updateProjectionMatrix(); }
}

/* ================= input ================= */
function start() { AU.init(); if (S.mode === 'title') startIntro(); }
canvas.addEventListener('mousedown', (e) => {
  AU.init();
  if (!locked()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { dragging = true; }); } catch (err) { dragging = true; } }
  if (S.bossTS > 0) return;   // held in its time stop
  if (e.button === 2 && !paused() && S.mode === 'fight' && S.slot === 0) { PG.aimDown(); return; }   // right button: aim down the sights
  if (e.button !== 0 || paused() || !locked() || S.mode !== 'fight') return;
  if (S.slot === 0) PG.fireDown(); else useTimeStop();
});
HUD.title.addEventListener('mousedown', () => { start(); try { canvas.requestPointerLock(); } catch (e) {} });
addEventListener('mouseup', (e) => { dragging = false; if (e.button === 0) PG.fireUp(); if (e.button === 2) PG.aimUp(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (S.mode === 'intro' || S.mode === 'title') return; if (!locked() && !dragging) return;
  const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1) / PG.zoom;   // slower look while aiming
  if (S.bossTS > 0) return;
  P.yaw -= (e.movementX || 0) * sk; P.pitch = clamp(P.pitch - (e.movementY || 0) * sk, -1.5, 1.5);
});
let wheelT = 0;
addEventListener('wheel', (e) => { if (paused() || S.mode !== 'fight' || S.bossTS > 0 || Math.abs(e.deltaY) < 1) return; const now = performance.now(); if (now - wheelT < 180) return; wheelT = now; swapTo(1 - (S.swap >= 0 ? S.swapTo : S.slot)); }, { passive: true });
addEventListener('keydown', (e) => {
  keys[e.code] = true; AU.init(); if (e.code === 'Space') e.preventDefault();
  if (paused() || e.repeat) return;
  if (S.mode === 'fight' && !(S.bossTS > 0)) { if (e.code === 'KeyR' && S.slot === 0) startReload(); if (e.code === 'Digit1') swapTo(0); if (e.code === 'Digit2') swapTo(1); if (e.code === 'KeyQ') heal(); if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dodge(); }
  if (S.mode === 'victory' && e.code === 'KeyE' && B.said2) { resetFight(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; PG.fireUp(); PG.aimUp(); });
if (window.SCF_G) window.SCF_G.setPages(() => [{ t: 'The Kernel', html: '<p>A cube of red light in a black frame. It comes apart to strike, and what it keeps inside shows.</p><p><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to move, <kbd>Shift</kbd> to dodge (a quick dash; you cannot be hurt for a moment), <kbd>Space</kbd> to jump (shockwaves and floor sweeps can be jumped).</p><p>Hold left click to fire the machine gun (it never runs dry). Shut, only its shell can be hit, for little. When it comes apart to attack, shoot the core between the cubes.</p><p>Mouse wheel or <kbd>1</kbd> / <kbd>2</kbd>: machine gun or time stop. Time stop: left click, everything but you stands still for 5 s; then 60 s to recharge, counted from when it ends.</p><p><kbd>Q</kbd> to heal (three times).</p><p>Red X on the floor: two laser beams about to sweep; jump them or dodge through. Red rings: a cube or a spike about to land. A cube sweeping the floor drags a beam: jump it. Dragged into another plane: break the three anchors to get back, and its core is left open.</p>' }]);

/* ================= every frame ================= */
canvas.style.display = 'block';
let last = -1, fadeT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (last < 0) last = now; const rdt = clamp((now - last) / 1000, 0, 1 / 20); last = now;
  const loading = !!(window.SCF_LOADING && SCF_LOADING.active); if (!loading) fadeT += rdt;
  grade.uniforms.uTime.value += rdt; grade.uniforms.uAsp.value = camera.aspect; grade.uniforms.uFade.value = clamp(1 - fadeT / 2.5, 0, 1);
  const pz = paused();
  if (!pz) {
    tsTick(rdt);
    const wdt = frozen() ? 0 : rdt; WT += wdt;
    // you
    if (S.mode === 'intro') introTick(rdt);
    else if (S.bossTS > 0) { P.vel.set(0, 0, 0); }   // held in its time stop
    else if (S.mode === 'fight' || S.mode === 'victory') step(rdt);
    S.inv = Math.max(0, S.inv - rdt); S.cool = Math.max(0, S.cool - rdt); S.hurtT = Math.max(0, S.hurtT - rdt * 1.6);
    if (S.heal >= 0) { S.heal += rdt; if (S.heal > BAL.healTime * 0.55 && !S.healed) { S.healed = true; S.hp = Math.min(BAL.playerHP, S.hp + BAL.healAmt); SND.heal(); } if (S.heal >= BAL.healTime) S.heal = -1; }
    if (S.dead >= 0) { S.dead += rdt; grade.uniforms.uDead.value = ease(S.dead / 1.4) * 0.92; if (S.dead > 4.5) { grade.uniforms.uDead.value = 0; resetFight(); } }
    else grade.uniforms.uDead.value = Math.max(0, grade.uniforms.uDead.value - rdt);
    grade.uniforms.uHurt.value = Math.max(S.hurtT * 0.9, (1 - S.hp / BAL.playerHP) * 0.7);
    // the world (held still while time is stopped)
    evTick();
    bossTick(wdt, rdt);
    for (const te of WINGS) if (te.g.visible) tentTick(te, wdt);
    for (const x of XL) xTick(x, wdt); for (let i = XL.length - 1; i >= 0; i--) if (XL[i].gone) XL.splice(i, 1);
    for (const f of feathers) featherTick(f, wdt); for (let i = feathers.length - 1; i >= 0; i--) if (feathers[i].gone) feathers.splice(i, 1);
    for (const d of decals) decalTick(d, wdt); for (let i = decals.length - 1; i >= 0; i--) if (decals[i].gone) decals.splice(i, 1);
    for (const w of waves) waveTick(w, wdt); for (let i = waves.length - 1; i >= 0; i--) if (waves[i].gone) waves.splice(i, 1);
    for (const d of drones) droneTick(d, wdt); for (let i = drones.length - 1; i >= 0; i--) if (drones[i].gone) drones.splice(i, 1);
    for (const b of bolts) boltTick(b, wdt); for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].gone) bolts.splice(i, 1);
    for (const a of anchors) anchorTick(a, wdt); for (let i = anchors.length - 1; i >= 0; i--) if (anchors[i].gone) anchors.splice(i, 1);
    SPK.tick(wdt); GORE.tick(wdt); DUST.tick(wdt);
    if (B.state === 'dead') B.t += 0;   // (its own clock runs in bossTick)
    planeTick(wdt); transTick(rdt);
    if (!PLANE) arena.tick(wdt, WT, B.phase > 1 ? 1 : 0); else if (PLANE.tick) PLANE.tick(wdt, WT);
    AU.musicTick();
  }
  // the camera: you, shaken
  const hs = Math.hypot(P.vel.x, P.vel.z);
  camera.position.set(P.pos.x, P.pos.y + EYE + Math.sin(P.bob * Math.PI * 2 / 1.44) * 0.022 * clamp(hs / 2, 0, 1), P.pos.z);
  let dip = 0, roll = 0; if (S.dodge >= 0) { const u = S.dodge / DODGE.dur; dip = Math.sin(u * Math.PI) * 0.28; roll = -Math.sin(u * Math.PI) * 0.06 * (S.dodgeTilt || 0); }
  camera.position.y -= dip; camera.rotation.set(P.pitch, P.yaw, roll);
  if (S.shake > 0) { S.shake = Math.max(0, S.shake - rdt * 2.5); const k = S.shake * S.shake; camera.rotation.x += (Math.random() - 0.5) * 0.02 * k + S.kick * 0.012; camera.rotation.z += (Math.random() - 0.5) * 0.02 * k; }
  camera.updateMatrixWorld();
  if (!pz) vmTick(rdt, grade.uniforms.uTime.value);
  hudTick(rdt);
  composer.render();
}
requestAnimationFrame(frame);
// a handle for testing from the console
window.__boss = { PG, P, S, B, BAL, BS, WINGS, camera, doAttack, startIntro, resetFight, damage, hurtBoss, enterPlane, exitPlane, startTrans, makeX, featherFall, phase2, get PLANE() { return PLANE; }, skip() { S.intro = INTRO_END - 0.01; } };
