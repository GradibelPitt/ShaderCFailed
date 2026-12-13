// The final boss: the Grafted Mother. A level of its own for now (finalboss.html); nothing leads here yet.
// A round deck high among the megastructures (js/fb_world.js); the boss (js/fb_boss.js) stands in the middle on its column of cables:
// a towering winged Phyrexian, porcelain and chrome over sinew, six blade wings, a halo crown (an original design; no tentacles).
// THE BODY IS NOW THE CUBE (js/cubeboss.js): a great red and black cube of 26 small cubes hanging over the floor. To attack it comes
// apart; nine of the small cubes do what the wings did (they slam down, they sweep the floor on a beam, one comes for you); while it
// is apart its core shows and can be shot (BAL.dmgCore); shut, only the shell can be hit (BAL.dmgShell). Where the notes below say
// wing, head or eyes, read: a striking cube, the core.
// You fight it in first person with a Phyrexian machine gun (js/phyrexgun.js, hold to fire), and a time-stop device: the mouse wheel (or 1 / 2) switches
// between them; left click with the device stops everything but you for 5 s; then 60 s, counted from when the stop ends, to recharge.
// Shift is a dodge (a dash with a moment of invulnerability). The music never stops.
// The fight (sizes after the soulslikes: a ~68 m deck, a boss ~44 m tall, attacks shown well before they land, the player dead in three
// or four heavy hits, three heals):
//  - Phase 1: X lasers (two crossed beams at ankle height sweeping, roaming or scissoring, their speed changing at random; jump them),
//    wing slams (a wing rears up over you, then comes down: a shockwave runs out along the floor, jump it), a wing sweeping the floor,
//    blade-feathers falling on where you are going (no drones in this fight).
//  - It drags you into other planes at fixed points, never by chance: the moon station under a burning Earth (js/bossplane_moon.js)
//    at 75 % health, the pool torn apart (js/bossplane_pool.js) at 25 % (a stand-in if a module fails to load). There,
//    feathers and lasers still come; shoot the seven anchors (three of them high in its sky) to tear your way back, and its core is left open for a while.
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
  bossHP: 4200, phase2At: 2 / 3, phase3At: 1 / 3,   // three phases, a third of its health each (its time stop opens the second)
  dmgBody: 10, dmgShell: 4, dmgHead: 16, dmgCore: 30, dmgTentAir: 6, dmgTentDown: 16, staggerCoreMul: 2,
  playerHP: 100, heals: 3, healAmt: 45, healTime: 1.0, shieldCD: 8,   // healAmt: what a lit face gives back (see litHit); Q: a shield around you that takes the next hit whole, then shieldCD s to raise it again
  hitSlam: 35, hitWave: 18, hitSweep: 25, hitLaser: 1,   /* the floor lasers: 1 a touch (the user made the fight easier) */  hitBolt: 8, hitRoarWave: 15, hitRoll: 100,   /* the giant crushing you: 100 (the user's call; your full health, unless a shield takes it) */
  laserWarn: [1.1, 0.85], laserR: 1.0, gap: [[1.8, 2.8], [1.0, 1.8], [0.9, 1.5]], slamWind: [1.05, 0.75, 0.7],
  tsDur: 5, tsCD: 15, bossTsCue: 0.7, bossTsDur: 4.5,   // its own time stop at half health: the cue, how long you are held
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
const _preBoss = new Set(scene.children);
const BS = buildBoss(scene, env);
const BS_ADDED = scene.children.filter((o) => !_preBoss.has(o));   // (its shell, splinters and grid sheets: copied for the clones)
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
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uDead: { value: 0 }, uStop: { value: 0 }, uYel: { value: 0 }, uWave: { value: 9 }, uMR: { value: 0 }, uMG: { value: 0 }, uTear: { value: 0 }, uGlitch: { value: 0 }, uAsp: { value: 1 }, uFade: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uHurt, uDead, uStop, uYel, uWave, uMR, uMG, uTear, uGlitch, uAsp, uFade; varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv, c = vUv - 0.5; float r2 = dot(c, c);
      // the ripple as time stops (and starts)
      { float d = length(c * vec2(uAsp, 1.0)); float w = exp(-pow((d - uWave) * 12.0, 2.0)); uv += normalize(c + 1e-5) * w * 0.025; }
      // mirror space: green spreads out from the middle (or falls back into it) behind three rings of ripple
      float md = length(c * vec2(uAsp, 1.0)), mring = 0.0;
      if (uMG > 0.0 && uMR < 2.0) { for (int k = 0; k < 3; k++) { float fk = float(k); float w = exp(-pow((md - (uMR - fk * 0.09)) * (16.0 - fk * 3.0), 2.0)) * (1.0 - fk * 0.3); mring += w; }
        uv += normalize(c + 1e-5) * mring * 0.022 * uMG * (1.2 - min(uMR, 1.2) * 0.6) * (0.8 + 0.2 * sin(md * 60.0 - uTime * 20.0)); }
      // torn: bands of the picture slid sideways
      float tg = max(uTear, uGlitch * 0.5);
      if (tg > 0.0) { float band = floor(vUv.y * 36.0 + floor(uTime * 23.0) * 7.0); float on = step(1.0 - tg * 0.8, hash(vec2(band, floor(uTime * 17.0))));
        uv.x += (hash(vec2(band, 5.0 + floor(uTime * 13.0))) - 0.5) * 0.18 * tg * on; }
      float ca = 0.0012 + 0.004 * uStop + 0.003 * uHurt + 0.02 * tg;
      vec3 col = vec3(texture2D(tDiffuse, uv - c * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + c * ca).b);
      // time stopped: drained to a cold grey-blue, the bright parts a little negative
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 st = vec3(l) * mix(vec3(0.72, 0.9, 1.18), vec3(1.22, 1.0, 0.5), uYel) + mix(vec3(0.01, 0.025, 0.05), vec3(0.045, 0.03, 0.0), uYel);   // (the boss's own stop: amber instead)
      col = mix(col, st, uStop * 0.88); col += mix(vec3(0.03, 0.08, 0.13), vec3(0.14, 0.1, 0.01), uYel) * uStop * smoothstep(0.08, 0.5, r2);
      { float inside = uMR >= 2.0 ? 1.0 : smoothstep(uMR + 0.015, uMR - 0.05, md); float lg = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, vec3(lg * 0.32, lg * 1.3 + 0.015, lg * 0.55), uMG * inside * 0.8); col += vec3(0.12, 0.6, 0.25) * mring * uMG * 0.18; }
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
// Shift is a fast sprint again (this level needs speed); the jump is quick and snappy (strong gravity, a fast take-off: about 0.9 m high,
// half a second in the air) so it can be pressed again and again. [the numbers are a guess, to tune]
const EYE = 1.62, WALK = 4.0, RUN = 9.5, GRAV = 26, JUMP = 6.8, BODY = 0.3;
const DODGE = { dist: 7.5, dur: 0.35, inv: 0.3, cd: 0.6 };
const RECALL = { back: 3, cd: 7, dur: 1.2 };   // E: back to where you were 3 s ago (only where you were: not your health), every 7 s (the user's numbers)
const BLINKP = { range: 20, cd: 3, inv: 0.3, max: 3 };   // right click: a blink to where you look on the floor (at most 20 m); up to 3 held, each coming back 3 s after the last (one at a time), a moment untouchable
const SPAWN = { x: 0, z: 30, yaw: 0 };
const P = { pos: new V3(SPAWN.x, 0, SPAWN.z), vel: new V3(), yaw: 0, pitch: 0.05, ground: true, bob: 0 };
let PLANE = null;   // the plane you are in (null: the deck)
const PLANE_ROOM = 160;   // how far you may go in a plane (their floors go on for kilometres; the moon's own disc edge is not used)
function canStand(x, z) {
  const r = Math.hypot(x, z);
  if (PLANE) { if (r > PLANE._hard - BODY) return false; if (S.plane && S.plane.name === 'moon') return true; return PLANE.canStand ? !!PLANE.canStand(x, z) : true; }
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
const paused = () => !!(window.SCF_FB_G || (window.SCF_G && window.SCF_G.isOpen()));   // G here shows only a line (finalboss.html)
function step(dt) {
  if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
  if (keys.ArrowUp) P.pitch = Math.min(1.5, P.pitch + 1.3 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.5, P.pitch - 1.3 * dt);
  let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const il = Math.hypot(fw, st); if (il > 1) { fw /= il; st /= il; }
  if (S.mode !== 'fight') fw = st = 0;
  if (MIRROR.t >= 0) { fw = -fw; st = -st; }   // mirror space: W is S, S is W, D is A, A is D
  const sprint = (keys.ShiftLeft || keys.ShiftRight) && PG.ads < 0.5 && S.heal < 0;
  const spd = (sprint ? RUN : WALK) * (S.heal >= 0 ? 0.5 : 1) * (PG.ads > 0.5 ? 0.6 : 1), sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const wx = (-sy * fw + cy * st) * spd, wz = (-cy * fw - sy * st) * spd, k = 1 - Math.exp(-(P.ground ? 10 : 2) * dt);
  P.vel.x += (wx - P.vel.x) * k; P.vel.z += (wz - P.vel.z) * k;
  S.dodgeCD = Math.max(0, S.dodgeCD - dt); if ((S.blinkN ?? BLINKP.max) < BLINKP.max) { S.blinkCD = (S.blinkCD || 0) - dt; if (S.blinkCD <= 0) { S.blinkN = (S.blinkN ?? BLINKP.max) + 1; S.blinkCD = S.blinkN < BLINKP.max ? S.blinkCD + BLINKP.cd : 0; } } else S.blinkCD = 0; S.blinkFx = Math.max(0, (S.blinkFx || 0) - dt * 3); S.recallCD = Math.max(0, (S.recallCD || 0) - dt); if (!S.shield) S.shieldCD = Math.max(0, (S.shieldCD || 0) - dt);
  if (S.rw) { rewindTick(dt); return; }
  if (S.mode === 'fight' && S.dead < 0) if (window.SCF_FLY && SCF_FLY(P.pos, P.yaw, P.pitch, dt, P.vel, RUN)) { P.ground = false; S.dodge = -1; return; }   // Admin settings: Noclip / Free fly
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
  S.jumpBuf = Math.max(0, (S.jumpBuf || 0) - dt);   // a press just before landing still counts
  if ((keys.Space || S.jumpBuf > 0) && P.ground && S.mode === 'fight') { P.vel.y = JUMP; P.ground = false; S.jumpBuf = 0; S.dj = false; }
  // a second jump in the air (once until you land): a fresh press of Space while off the floor
  if (S.djReq && !P.ground && !S.dj && S.mode === 'fight' && S.dead < 0 && !S.rw) { S.dj = true; S.jumpBuf = 0; P.vel.y = Math.max(P.vel.y, JUMP * 0.92); SPK.emit(new V3(P.pos.x, P.pos.y + 0.1, P.pos.z), 10, 2.5); SND.whoosh(null, false); }
  S.djReq = false;
  if (P.ground) { P.pos.y = 0; P.vel.y = 0; }
  else { P.vel.y -= GRAV * dt; P.pos.y += P.vel.y * dt; if (P.pos.y <= 0) { if (P.vel.y < -2.5) footstep(1.4); P.pos.y = 0; P.vel.y = 0; P.ground = true; S.dj = false; } }
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (P.ground && hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (Math.floor(b0 / 0.72) !== Math.floor(P.bob / 0.72)) footstep(hs > 3 ? 1.0 : 0.6); }
  // where you have been (for E): a point every 0.05 s, the last RECALL.back seconds of it
  if (S.mode === 'fight' && S.dead < 0) { const H = S.hist || (S.hist = []); S.histT = (S.histT || 0) + dt; if (S.histT >= 0.05) { S.histT = 0; H.push([P.pos.x, P.pos.y, P.pos.z]); const max = Math.round(RECALL.back / 0.05) + 1; if (H.length > max) H.splice(0, H.length - max); } }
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
// The pocket watch (your time stop, R) is found at the bottom of Relay 0417 (js/satellite.js, save key watch, item 'watch'); Admin's Unlock all items gives it too.
// Without it the watch slot and the rewind slot are hidden, and R (time stop) and E (rewind) do nothing. ?watch on the address gives it for testing.
const hasWatch = () => { try { const v = window.SCF_SAVE; if (!v || /[?&]watch\b/.test(location.search)) return true; const it = v.get('items'); return !!(v.get('watch') || v.get('allItems') || (Array.isArray(it) && it.includes('watch'))); } catch (e) { return true; } };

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
const BLK = makeParticles(160, '0.7, 1.2, 2.0', '0.06, 0.16, 0.4', -0.8, 3);   // the blink's few cold motes (they rise a little)
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const glow = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; };
const coreHalo = glow(0xff4020, 2.2); coreHalo.material.opacity = 0; BS.core.add(coreHalo);
// the core drawn as an angry pixel eye that never stops looking at you (the user's wish; js/cubeboss.js is left as it is:
// its ball is only hidden, its cages, light and hit sphere stay, and the eye burns as bright as the ball would have)
const EYE3 = (() => {
  const N = 32, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N);
  const H = (u) => 9.5 * Math.sqrt(Math.max(0, 1 - (u / 14.5) ** 2)), TOP = (u) => Math.min(H(u), 1.5 + 0.62 * Math.abs(u));   // the upper lid comes down in a scowl
  const inEye = (u, v) => v <= TOP(u) && v >= -H(u);
  const put = (x, y, h) => { const i = (y * N + x) * 4, n = parseInt(h.slice(1), 16); img.data[i] = n >> 16; img.data[i + 1] = (n >> 8) & 255; img.data[i + 2] = n & 255; img.data[i + 3] = 255; };
  let seed = 7; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x - 15.5, v = 15.5 - y, t = TOP(u);
    if (inEye(u, v)) {
      const edge = !inEye(u - 1, v) || !inEye(u + 1, v) || !inEye(u, v + 1) || !inEye(u, v - 1);
      const d = Math.hypot(u, v + 0.5);
      if (edge) put(x, y, '#1a0303');
      else if (Math.abs(u) <= 1 && Math.abs(v + 0.5) <= 5.5) put(x, y, '#050000');          // a slit of a pupil
      else if (u >= 2 && u <= 3 && v >= 1 && v <= 2 && d < 6) put(x, y, '#fff6d0');         // its glint
      else if (d <= 4.2) put(x, y, '#ffd84a');
      else if (d <= 6.3) put(x, y, d > 5.5 ? '#c03a08' : '#ff9a18');
      else put(x, y, rr() < 0.12 + 0.25 * (Math.abs(u) / 14) ? '#b0180c' : (v > t - 1.6 ? '#d84a28' : '#ff7a4a'));   // bloodshot white, shadowed under the lid
    } else if (Math.abs(u) <= 13.5 && v > t + 1 && v <= t + 4 - Math.abs(u) * 0.08 && v < H(u) + 6) put(x, y, Math.abs(u) > 11 ? '#3a0606' : '#240404');   // the brow, drawn down hard
  }
  g.putImageData(img, 0, 0);
  const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; };
  const tex = mk(c);
  // dead: the eye is an X
  const cx = document.createElement('canvas'); cx.width = cx.height = N; const gx = cx.getContext('2d'), ix = gx.createImageData(N, N);
  const inX = (u, v) => Math.abs(u) <= 11.5 && Math.abs(v) <= 11.5 && (Math.abs(u - v) <= 2.6 || Math.abs(u + v) <= 2.6);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x - 15.5, v = 15.5 - y; if (!inX(u, v)) continue;
    const edge = !inX(u - 1, v) || !inX(u + 1, v) || !inX(u, v + 1) || !inX(u, v - 1), mid = Math.min(Math.abs(u - v), Math.abs(u + v)) < 1.2;
    const h = edge ? '#1a0303' : mid ? '#fff2c0' : '#ff9a18', i = (y * N + x) * 4, n = parseInt(h.slice(1), 16); ix.data[i] = n >> 16; ix.data[i + 1] = (n >> 8) & 255; ix.data[i + 2] = n & 255; ix.data[i + 3] = 255; }
  gx.putImageData(ix, 0, 0); const texX = mk(cx);
  // before the mirror space: a question mark (a pixel glyph, 8 by 11, drawn twice the size)
  const QG = ['..####..', '.######.', '##....##', '......##', '.....##.', '....##..', '...##...', '...##...', '........', '...##...', '...##...'];
  const cq = document.createElement('canvas'); cq.width = cq.height = N; const gq = cq.getContext('2d'), iq = gq.createImageData(N, N);
  const inQ = (x, y) => { const gx = Math.floor((x - 8) / 2), gy = Math.floor((y - 5) / 2); return gx >= 0 && gx < 8 && gy >= 0 && gy < 11 && QG[gy][gx] === '#'; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const on = inQ(x, y), rim = !on && (inQ(x - 1, y) || inQ(x + 1, y) || inQ(x, y - 1) || inQ(x, y + 1)); if (!on && !rim) continue;
    const h = rim ? '#1a0303' : (inQ(x - 1, y) && inQ(x, y - 1) && !inQ(x - 2, y)) ? '#fff2c0' : '#ff9a18', i = (y * N + x) * 4, n = parseInt(h.slice(1), 16); iq.data[i] = n >> 16; iq.data[i + 1] = (n >> 8) & 255; iq.data[i + 2] = n & 255; iq.data[i + 3] = 255; }
  gq.putImageData(iq, 0, 0); const texQ = mk(cq);
  // mending: a clock (drawn each frame, its hands turning)
  const cc = document.createElement('canvas'); cc.width = cc.height = N; const texC = mk(cc);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
  face.position.z = 1.0;
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.01, 0.005) }));
  const grp = new THREE.Group(); grp.add(ball); grp.add(face); BS.core.parent.add(grp);
  BS.core.material.visible = false;
  return { grp, face, ball, tex, texX, texC, texQ, cc, blink: 3, bt: -1 };
})();
const _eyeT = new V3();
function clockDraw(E) {
  const N = 32, g = E.cc.getContext('2d'), img = g.createImageData(N, N), t = WT;
  const put = (x, y, h) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (y * N + x) * 4, n = parseInt(h.slice(1), 16); img.data[i] = n >> 16; img.data[i + 1] = (n >> 8) & 255; img.data[i + 2] = n & 255; img.data[i + 3] = 255; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x - 15.5, v = 15.5 - y, r = Math.hypot(u, v);
    if (r <= 13.5) put(x, y, r > 12.2 ? '#1a0303' : r > 10.6 ? '#ffb02a' : '#3a0a06');
    if (r > 12.2 && r <= 13.5 && Math.abs(u) <= 1 && v > 0) put(x, y, '#ffb02a'); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x - 15.5, v = 15.5 - y, r = Math.hypot(u, v); if (r > 8 && r < 10.3) { const a = Math.atan2(u, v), q = Math.round(a / (Math.PI / 6)); if (Math.abs(a - q * Math.PI / 6) * r < 0.7) put(x, y, '#ffe08a'); } }   // the twelve marks
  const hand = (a, L, col) => { for (let i = 0; i <= L * 3; i++) { const d = i / 3, x = Math.round(15.5 + Math.sin(a) * d - 0.5), y = Math.round(15.5 - Math.cos(a) * d - 0.5); put(x, y, col); } };
  hand(t * 0.6, 6, '#ffe08a'); hand(t * 6, 9, '#fff6d0');   // (it runs fast: time is its)
  put(15, 15, '#fff6d0'); put(16, 15, '#fff6d0'); put(15, 16, '#fff6d0'); put(16, 16, '#fff6d0');
  g.putImageData(img, 0, 0); E.texC.needsUpdate = true;
}
function eyeTick(dt) {
  const E = EYE3; E.grp.visible = BS.core.visible && BS.core.parent.visible !== false;
  if (!E.grp.visible) return;
  E.grp.position.copy(BS.core.position); E.grp.scale.copy(BS.core.scale);
  E.grp.lookAt(_eyeT.set(P.pos.x, P.pos.y + EYE, P.pos.z));   // always on you
  const cc = BS.core.material.color, b = Math.max(0.08, cc.r * 0.75);   // as bright as the ball would burn
  E.face.material.color.setRGB(b, b, b); E.ball.material.color.setRGB(cc.r * 0.25, cc.g * 0.25, cc.b * 0.25);
  const dead = B.state === 'dead', mend = B.state === 'regen' || (B.phase === 2 && B.state === 'transition');   /* the clock also while it winds up and holds its time stop (the user's call: to mislead you) */ if (mend) clockDraw(E); const want = dead ? E.texX : mend ? E.texC : (B.state === 'mcharge' || MIRROR.t >= 0) ? E.texQ : E.tex; if (E.face.material.map !== want) E.face.material.map = want;   // dead: an X
  // now and then a quick blink
  E.blink -= dt; if (E.blink <= 0) { E.blink = 2.5 + Math.random() * 4; E.bt = 0; }
  if (E.bt >= 0) { E.bt += dt; if (E.bt > 0.16) E.bt = -1; }
  E.face.scale.y = dead || mend ? 1 : E.bt >= 0 ? Math.max(0.08, Math.abs(1 - E.bt / 0.08)) : 1;
}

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
const XH = 0.35;   // how high the beams run (a jump clears them as soon as your feet are off the floor: see XCLEAR)
const XCLEAR = 0.18;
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
  if (live && !end && S.dead < 0 && P.pos.y < XCLEAR) { const dx = P.pos.x - x.c.x, dz = P.pos.z - x.c.z;
    for (const a of angs) { const cr = Math.abs(dx * -Math.sin(a) - dz * Math.cos(a)); if (cr < 0.12 + BODY) { damage(BAL.hitLaser, new V3(P.pos.x, XH, P.pos.z)); SPK.emit(new V3(P.pos.x, XH, P.pos.z), 10, 3); break; } } }
  if (x.t > x.dur + 0.3) removeX(x);
}
function removeX(x) { if (x.gone) return; x.gone = true; scene.remove(x.g); scene.remove(x.src); if (x.snd) { x.snd.stop(); x.snd = null; } }
const XFREEZE = 3;   // each anchor broken holds the floor lasers still for this long (they still hurt; they turn cold blue)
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
#fbBoss .fill{position:absolute;inset:0;background:linear-gradient(#a8241c,#5a0c08);transform-origin:left;transition:background .25s}
#fbBoss.lock .fill{background:linear-gradient(#ffe08a,#b88a1c);box-shadow:0 0 8px rgba(255,210,110,.5)}
#fbBoss .mark{position:absolute;top:-3px;bottom:-3px;width:3px;margin-left:-1px;background:#0a0404;box-shadow:0 0 0 1px rgba(255,230,220,.35)}
#fbSlots{right:28px;bottom:24px;display:flex;gap:8px;align-items:flex-end}
#fbSlots .s{position:relative;width:52px;height:52px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,230,220,.12);background:rgba(10,8,10,.35);transition:border-color .15s;color:#e8dcd8}
#fbSlots .gun:not(.on) svg,#fbSlots .ts:not(.on):not(.act) svg{opacity:.45}
#fbSlots .s.on{border-color:rgba(255,230,220,.6)}
#fbSlots svg{display:block;overflow:visible}
#fbSlots .ts{color:#9fe0ff}
#fbSlots .ts.cool{color:#c08a80}
#fbSlots .ts.act{color:#d8f4ff;border-color:rgba(160,220,255,.8);opacity:1;box-shadow:0 0 12px rgba(120,200,255,.35)}
#fbSlots .ts .prog{transition:stroke .2s}
#fbSlots .gd{color:#e8dcd8}
#fbSlots .gd.on{color:#fff;border-color:rgba(255,255,255,.85);box-shadow:0 0 12px rgba(255,255,255,.3)}
#fbSlots .gd.on{color:#bfe6ff;border-color:rgba(150,210,255,.9);box-shadow:0 0 14px rgba(120,190,255,.45)}
#fbSlots .gd.cool svg{opacity:.4}
#fbShieldRim{inset:0;opacity:0;pointer-events:none;background:radial-gradient(ellipse 75% 70% at 50% 50%,rgba(0,0,0,0) 62%,rgba(90,160,255,.14) 80%,rgba(140,200,255,.38) 100%)}
#fbLit{left:0;right:0;top:20vh;text-align:center;font-size:18px;letter-spacing:.2em;color:#cfe4ff;text-shadow:0 0 10px rgba(120,170,255,.8);opacity:0;transition:opacity .2s}
#fbLit small{display:block;font-size:11px;letter-spacing:.14em;opacity:.7;margin-top:4px}
#fbSlots .key{position:absolute;left:3px;top:2px;font:600 10px/1 'Segoe UI',system-ui,sans-serif;color:#e8dcd8;opacity:.75;letter-spacing:0}
#fbSlots .cdn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 17px/1 'Segoe UI',system-ui,sans-serif;color:#fff;text-shadow:0 0 4px #000,0 0 2px #000;pointer-events:none}
#fbSlots .ts.cool svg{opacity:.3}
#fbSlots .bl .bar{position:absolute;left:4px;right:4px;bottom:4px;height:2px;background:#e8dcd8;transform-origin:left}
#fbSlots .bl{opacity:.95}
#fbSlots .bl .pips{position:absolute;left:0;right:0;bottom:10px;display:flex;justify-content:center;gap:4px}
#fbSlots .bl .pip{width:4px;height:4px;border:1px solid #e8dcd8;transform:rotate(45deg);opacity:.7}
#fbSlots .bl .pip.on{background:#e8dcd8;opacity:1}
#fbWhite{inset:0;opacity:0;background:#fff;pointer-events:none}
#fbSlots .bl.cool svg{opacity:.3}
#fbSlots .rw{opacity:.95;color:#f0d9a8}
#fbSlots .rw .bar{position:absolute;left:4px;right:4px;bottom:4px;height:2px;background:#f0d9a8;transform-origin:left}
#fbSlots .rw.cool svg{opacity:.3}
#fbFlash.rw{background:radial-gradient(ellipse at center,rgba(255,220,150,0) 25%,rgba(255,215,140,.4) 100%)}
#fbVHS{inset:0;opacity:0;transition:opacity .12s;z-index:8;font-family:'VCR OSD Mono','Courier New',ui-monospace,monospace;color:#f4f4f4;text-shadow:2px 0 rgba(255,40,60,.75),-2px 0 rgba(40,200,255,.75)}
#fbVHS.on{opacity:1}
#fbVHS .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 2px,rgba(255,255,255,.03) 2px 4px);mix-blend-mode:multiply}
#fbVHS .trk{position:absolute;left:0;right:0;height:9vh;top:-10vh;background:linear-gradient(transparent,rgba(255,255,255,.16) 40%,rgba(255,255,255,.08) 60%,transparent);filter:blur(1px)}
#fbVHS.on .trk{animation:fbTrk .55s linear infinite}
@keyframes fbTrk{from{top:105vh}to{top:-10vh}}
#fbVHS .lbl{position:absolute;left:5vw;top:7vh;font-size:clamp(24px,3vw,44px);letter-spacing:.12em}
#fbVHS.on .tri{animation:fbBlink .3s steps(1) infinite}
@keyframes fbBlink{50%{opacity:0}}
#fbVHS .tc{position:absolute;right:5vw;top:7vh;font-size:clamp(16px,1.6vw,24px);letter-spacing:.08em}
#fbVHS .play{display:none}
#fbFlash{inset:0;opacity:0;background:radial-gradient(ellipse at center,rgba(200,230,255,0) 30%,rgba(200,230,255,.35) 100%)}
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
  boss: el('fbBoss', '<div class="nm">THE KERNEL<small class="ph">PHASE I</small></div><div class="bar"><div class="lag"></div><div class="fill"></div><div class="mark" style="left:33.333%"></div><div class="mark" style="left:66.667%"></div></div>'),
  slots: el('fbSlots', '<div class="s gun"><b class="key">1</b><b class="cdn"></b><svg width="16" height="34" viewBox="0 0 16 34"><path d="M8 1C11.5 4 12.5 8 12.5 12H3.5C3.5 8 4.5 4 8 1Z" fill="currentColor" opacity=".95"/><rect x="3" y="13" width="10" height="16" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="2" y="29.5" width="12" height="3" rx=".6" fill="currentColor"/></svg></div><div class="s ts"><b class="key">R</b><b class="cdn"></b><svg width="38" height="42" viewBox="0 0 38 42"><circle cx="19" cy="3.2" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="17.2" y="5.4" width="3.6" height="3.4" rx=".6" fill="currentColor"/><circle cx="19" cy="24" r="14.5" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2.2"/><circle class="prog" cx="19" cy="24" r="14.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 19 24)"/><g stroke="currentColor" stroke-width="1.2" opacity=".7"><line x1="19" y1="12.5" x2="19" y2="14.6"/><line x1="30.5" y1="24" x2="28.4" y2="24"/><line x1="19" y1="35.5" x2="19" y2="33.4"/><line x1="7.5" y1="24" x2="9.6" y2="24"/></g><line class="hand" x1="19" y1="24" x2="19" y2="15.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><line x1="19" y1="24" x2="24" y2="26.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="19" cy="24" r="1.4" fill="currentColor"/></svg></div><div class="s gd"><b class="key">Q</b><b class="cdn"></b><svg width="30" height="34" viewBox="0 0 30 34"><path d="M15 2.5L26 6.5V15.5C26 23 21 28.5 15 31.5C9 28.5 4 23 4 15.5V6.5Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 8V25" stroke="currentColor" stroke-width="1.6" opacity=".6"/></svg></div><div class="s rw"><b class="key">E</b><b class="cdn"></b><svg width="34" height="34" viewBox="0 0 34 34"><path d="M8.2 11.5A11 11 0 1 1 6 18.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M8.8 4.8v7.2h7.2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 12.5l8 5-8 5z" fill="currentColor"/></svg><i class="bar"></i></div><div class="s bl"><b class="key">RMB</b><b class="cdn"></b><svg width="38" height="34" viewBox="0 0 38 34"><path d="M5 9l8 8-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" opacity=".4"/><path d="M14 9l8 8-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" opacity=".7"/><path d="M23 9l8 8-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" opacity="1"/></svg><i class="bar"></i></div>'),   // icons only: a cartridge (it never runs dry), a pocket watch (its ring the time left or the recharge), three arrows for the blink (right click) and a player's replay sign for the recall (E), their bars the recharge
  flash: el('fbFlash', ''),
  lit: el('fbLit', ''),
  vhs: el('fbVHS', '<div class="scan"></div><div class="trk"></div><div class="lbl"><span class="tri">&#9664;&#9664;</span> REWIND</div><div class="tc">TAPE -00:00:03.00</div><div class="play">PLAY</div>'),
  xh: el('fbXH'), hm: el('fbHM'), msg: el('fbMsg'), sub: el('fbSub'), anch: el('fbAnch'),
  title: el('fbTitle', '<h1>THE KERNEL</h1><p style="margin-top:28px">CLICK TO BEGIN</p><p style="font-size:12px;opacity:.5">WASD move · Shift sprint · Space jump · Hold left click fire · R time stop · Right click blink · E recall · Q shield · F view</p>'),
};
const Q = (e, s) => e.querySelector(s);
function showMsg(main, small, dur) { HUD.msg.innerHTML = main + (small ? '<small>' + small + '</small>' : ''); HUD.msg.style.opacity = '1'; S.msgT = dur || 3.5; }
function showSub(txt, dur) { HUD.sub.textContent = txt; HUD.sub.style.opacity = txt ? '1' : '0'; S.subT = dur || 3; }
let hmT = 0; function hitmark(core) { HUD.hm.style.opacity = '1'; HUD.hm.style.filter = core ? 'drop-shadow(0 0 4px #ff8040) sepia(1) saturate(6) hue-rotate(-20deg)' : ''; hmT = 0.12; SND.hitmark(core); }
HUD.vhsTc = Q(HUD.vhs, '.tc');
Q(HUD.slots, '.bl').insertAdjacentHTML('beforeend', '<span class="pips"><i class="pip on"></i><i class="pip on"></i><i class="pip on"></i></span>');
HUD.white = el('fbWhite');
const PHP = createHPBar({ heals: false });   // your health: the shared bar, lower left (js/hpbar.js)
function hudTick(dt) {
  S.hpShown = S.hpShown > S.hp ? Math.max(S.hp, S.hpShown - dt * 30) : S.hp;
  PHP.update(dt, S.hp, BAL.playerHP);
  B.hpShown = B.hpShown > B.hp ? Math.max(B.hp, B.hpShown - dt * 260) : B.hp;
  Q(HUD.boss, '.fill').style.transform = `scaleX(${B.hp / BAL.bossHP})`; { const lock = B.state === 'transition' || B.state === 'mcharge' || cloneLock() || B.hidden || !!PLANE || (B.planes < PLANE_ORDER.length && B.hp <= BAL.bossHP * (PLANE_AT(B.planes) - 0.03) + 0.5); HUD.boss.classList.toggle('lock', lock); }
  { const ph = Q(HUD.boss, '.ph'), t = 'PHASE ' + ['I', 'II', 'III'][B.phase - 1]; if (ph.textContent !== t) ph.textContent = t; } Q(HUD.boss, '.lag').style.transform = `scaleX(${B.hpShown / BAL.bossHP})`;
  const gs = Q(HUD.slots, '.gun'), ts = Q(HUD.slots, '.ts'); gs.classList.toggle('on', S.slot === 0); ts.classList.toggle('on', S.slot === 1);
  ts.style.display = hasWatch() ? '' : 'none'; Q(HUD.slots, '.rw').style.display = hasWatch() ? '' : 'none';
  { const act = S.ts > 0, cool = !act && S.tsCD > 0, k = act ? S.ts / BAL.tsDur : cool ? 1 - S.tsCD / BAL.tsCD : 1;
    ts.classList.toggle('act', act); ts.classList.toggle('cool', cool);
    { const gd = Q(HUD.slots, '.gd'); gd.classList.toggle('on', !!S.shield); gd.classList.toggle('cool', !S.shield && (S.shieldCD || 0) > 0); }
    { const bl = Q(HUD.slots, '.bl'), n = S.blinkN ?? BLINKP.max, kb = n >= BLINKP.max ? 1 : 1 - (S.blinkCD || 0) / BLINKP.cd; bl.classList.toggle('cool', n <= 0); bl.querySelectorAll('.pip').forEach((e, i) => e.classList.toggle('on', i < n)); Q(bl, '.bar').style.transform = `scaleX(${kb.toFixed(3)})`; }
    // the seconds left on each one that is recharging (and on the watch while your stop runs)
    { const cdn = (el2, v) => { const t = v > 0 ? (v < 1 ? v.toFixed(1) : String(Math.ceil(v))) : ''; const c = Q(el2, '.cdn'); if (c.textContent !== t) c.textContent = t; };
      cdn(ts, act ? S.ts : cool ? S.tsCD : 0); cdn(Q(HUD.slots, '.bl'), (S.blinkN ?? BLINKP.max) <= 0 ? S.blinkCD || 0 : 0); cdn(Q(HUD.slots, '.rw'), S.recallCD || 0); cdn(Q(HUD.slots, '.gd'), S.shield ? 0 : S.shieldCD || 0); }
    { const rw = Q(HUD.slots, '.rw'), kr = 1 - (S.recallCD || 0) / RECALL.cd; rw.classList.toggle('cool', kr < 1); Q(rw, '.bar').style.transform = `scaleX(${kr.toFixed(3)})`; }
    Q(ts, '.prog').setAttribute('stroke-dasharray', `${(k * 100).toFixed(1)} 100`);
    Q(ts, '.hand').setAttribute('transform', `rotate(${act ? ((1 - k) * 360).toFixed(1) : (performance.now() / 1000 * 6 % 360).toFixed(1)} 19 24)`); }
  if (hmT > 0) { hmT -= dt; if (hmT <= 0) HUD.hm.style.opacity = '0'; }
  if (S.msgT > 0) { S.msgT -= dt; if (S.msgT <= 0) HUD.msg.style.opacity = '0'; }
  if (S.subT > 0) { S.subT -= dt; if (S.subT <= 0) HUD.sub.style.opacity = '0'; }
  const fight = S.mode === 'fight' || S.mode === 'dead';
  HUD.xh.style.display = fight ? 'block' : 'none'; HUD.slots.style.display = fight ? 'flex' : 'none';
  PHP.show(S.mode !== 'title'); PHP.dim(S.mode === 'intro' || S.mode === 'victory');
}

/* ================= in your hands: the machine gun (js/phyrexgun.js), and the time-stop device ================= */
const VM = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 10), rig: new THREE.Group(), ready: false, shells: [] };
VM.scene.add(VM.cam); VM.cam.add(VM.rig);
const VL = { hemi: new THREE.HemisphereLight(0x5a6c90, 0x1a0806, 0.6), key: new THREE.DirectionalLight(0xff4a30, 1.2), sky: new THREE.DirectionalLight(0xa8c0ff, 0.5), muz: new THREE.PointLight(0xffb070, 0, 1.6, 2), dev: new THREE.PointLight(0x80d8ff, 0, 0.8, 2) };
for (const k in VL) VM.scene.add(VL[k]); VL.muz.position.set(0.08, -0.05, -0.42); VM.cam.add(VL.muz); VL.dev.position.set(0.09, -0.04, -0.2); VM.cam.add(VL.dev);
VM.scene.environment = env; VM.scene.environmentIntensity = 0.35;
{ const vmPass = new RenderPass(VM.scene, VM.cam); vmPass.clear = false; vmPass.clearDepth = true; composer.insertPass(vmPass, 1); VM.pass = vmPass;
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
  const hs = Math.hypot(P.vel.x, P.vel.z), run = (keys.ShiftLeft || keys.ShiftRight) && hs > 5 ? 1 : 0;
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
    const shots = PG.tick(S.bossTS > 0 ? 0 : dt, { moving: hsp > 0.5, sprint: (keys.ShiftLeft || keys.ShiftRight) && hsp > 5, low, swayX, swayY, bob, canFire: !((keys.ShiftLeft || keys.ShiftRight) && hsp > 0.5 && PG.ads < 0.5) && S.mode === 'fight' && S.dead < 0 && S.swap < 0 && S.draw < 0 && S.heal < 0 && S.slot === 0 });
    for (const sh of shots) fire(sh); if (shots.length) ME.fireT = 1; P.pitch = clamp(P.pitch + PG.recoil.pitch, -1.5, 1.5); P.yaw += PG.recoil.yaw; S.mag = PG.mag; S.reload = PG.reloading ? 0 : -1;
    // aiming: the view closes in (the entrance sets its own fov; only touched in the fight)
    if (S.mode !== 'intro' && S.mode !== 'title') { const f = 2 * Math.atan(Math.tan((70 + 14 * (S.blinkFx || 0)) * Math.PI / 360) / PG.zoom) * 180 / Math.PI; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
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
const B = { hp: BAL.bossHP, hpShown: BAL.bossHP, phase: 1, state: 'dormant', t: 0, next: 2, last: '', yaw: 0, droneCD: 12, dragCD: 0, blinkCD: 14, blink: null, hidden: false, planes: 0, stagger: 0, wake: 0, roarT: -1, lean: 0, look: 0, flare: 0 };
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
      if (!te.hitDone && S.dead < 0 && P.pos.y < XCLEAR) { const pa = Math.atan2(P.pos.z, P.pos.x), pr = Math.hypot(P.pos.x, P.pos.z), da = Math.abs(wrapPi(pa - a)) * pr; if (pr > ARENA.PILLAR && pr < SWR + 2 && da < 1.3) { te.hitDone = true; damage(BAL.hitSweep, te.tipP); } }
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
// The phantom step: now and then it goes to a ghost of itself and is gone, and comes out of nothing behind you. The tell: it roars
// and its cubes flicker and stretch (about 0.7 s), a red outline of it is left where it stood; then, from behind you, a rush of air
// and an outline of it closing in (0.4 s before it is there). It strikes at once from there (a slam on where you are going), and
// when that is done it steps back to its place the same way. Hidden, it cannot be hit. (The body itself, js/cubeboss.js, is
// untouched: this only moves it, hides its pieces and stretches the whole.) Its light stays on at nothing while it is hidden:
// taking a light out would rebuild every shader in view.
const BLINK = { out: 0.8, gone: 0.9, warn: 0.5, inn: 0.65, dist: 13 };
const ghostG = new THREE.EdgesGeometry(new THREE.BoxGeometry(9, 9, 9));
function makeGhost() { const g = new THREE.Group(); for (const k of [1, 0.62]) { const l = new THREE.LineSegments(ghostG, new THREE.LineBasicMaterial({ color: new THREE.Color(2.0, 0.12, 0.06), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); l.scale.setScalar(k); g.add(l); } g.visible = false; scene.add(g); return g; }
const GHOSTS = [makeGhost(), makeGhost()];
function ghostAt(g, pos, yaw) { g.position.copy(pos).setY(BS.CUBE.HY * K); g.rotation.set(0.42, yaw, 0.3); g.visible = true; }
function ghostSet(g, k, sc) { for (const l of g.children) l.material.opacity = k; g.scale.setScalar(sc * K); if (k <= 0.001) g.visible = false; }
function phantomHide(v) { B.hidden = v; BS.setVisible(!v); BS.core.visible = !v && B.state !== 'dead'; for (const te of WINGS) te.g.visible = !v; }
function blinkSpot() {
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), to = new V3(P.pos.x - fx * BLINK.dist, 0, P.pos.z - fz * BLINK.dist);
  const r = Math.hypot(to.x, to.z), hi = ARENA.BOUNDLESS ? 1e9 : ARENA.R - 3, lo = ARENA.PILLAR + 4;
  if (r > hi) to.multiplyScalar(hi / r); else if (r < lo) to.multiplyScalar(lo / Math.max(r, 0.01));
  return to;
}
function startBlink() {
  B.blinkCD = B.phase > 1 ? 16 : 22; B.flare = 1.2;
  B.blink = { t: 0, leg: 'go', from: BOSS.position.clone(), to: null, warned: false, shown: false, struck: false, homeAt: 0 };
  SND.roar(coreW(), false); ghostAt(GHOSTS[0], BOSS.position, B.yaw);
}
// Light columns: where it goes from and where it comes out, a red shaft from the sky that swells and thins away.
const COL = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); g.translate(0, 0.5, 0);
  const pool = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.12, 0.06), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; scene.add(m); pool.push({ m, live: false }); }
  return { pool };
})();
function colStart(pos, o) { const c = COL.pool.find((x) => !x.live) || COL.pool[0]; Object.assign(c, { live: true, t: 0, x: pos.x, z: pos.z, y0: Math.min(0, pos.y - 40), w: o.w || 2, grow: o.grow || 0.2, hold: o.hold || 0, fade: o.fade || 0.4 }); c.m.visible = true; return c; }
function colTick(dt) {
  for (const c of COL.pool) { if (!c.live) continue; c.t += dt; const e = c.t < c.grow ? ease(c.t / c.grow) : c.t < c.grow + c.hold ? 1 : 1 - ease((c.t - c.grow - c.hold) / c.fade);
    if (c.t > c.grow + c.hold + c.fade) { c.live = false; c.m.visible = false; continue; }
    const w = c.w * K * (c.t < c.grow ? 0.15 + 0.85 * e : e * e); c.m.position.set(c.x, c.y0, c.z); c.m.scale.set(w, 260, w); c.m.material.opacity = 0.2 * Math.min(1, e * 1.4); }
}
function colClear() { for (const c of COL.pool) { c.live = false; c.m.visible = false; } }
const elasticOut = (x) => { x = clamp(x, 0, 1); return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (TAU / 3)) + 1; };
const rootCenter = () => BS.ROOT.getWorldPosition(new V3());
// going: drawn up and thin, motes streaming off it upward, flickering only at the very end
function goOut(k, dt) {
  const e = ease(k); BOSS.scale.set(1 - 0.78 * e, 1 + 1.5 * e, 1 - 0.78 * e).multiplyScalar(K);
  phantomHide(k > 0.62 && Math.sin(WT * 95) > 1 - (k - 0.62) * 5.2);
  if (Math.random() < dt * (20 + 60 * k)) { const c = rootCenter(); SPK.emit(c.add(new V3(rnd(-7, 7), rnd(-8, 8), rnd(-7, 7)).multiplyScalar(K * (1 - 0.6 * e))), 1, 2.5); }
}
// arriving: a thin column of it that swells out to its shape, overshooting a little and settling
const arriveScale = (ki, out) => out.set(0.22 + 0.78 * elasticOut(ki), 2.4 - 1.4 * (1 - Math.pow(1 - clamp(ki, 0, 1), 3)), 0.22 + 0.78 * elasticOut(ki)).multiplyScalar(K);
function blinkTick(dt) {
  const b = B.blink; b.t += dt; const t = b.t, O = BLINK.out, G = BLINK.gone, W = BLINK.warn, I = BLINK.inn;
  if (t < O) {   // going
    const k = t / O; goOut(k, dt); ghostSet(GHOSTS[0], 0.9 * ease(k), 1 + 0.2 * k);
    if (!b.colOut && k > 0.45) { b.colOut = true; colStart(BOSS.position, { w: 2.4, grow: 0.3, hold: 0.12, fade: 0.45 }); }
    return;
  }
  if (t < O + G) {   // gone
    if (!b.gone) { b.gone = true; const c = rootCenter(); SPK.emit(c, 40, 7); SND.whoosh(c, true); if (!b.colOut) { b.colOut = true; colStart(BOSS.position, { w: 2.4, grow: 0.05, hold: 0.1, fade: 0.45 }); } }
    phantomHide(true); BOSS.scale.set(0.22, 2.4, 0.22).multiplyScalar(K);
    const kg = (t - O) / G; ghostSet(GHOSTS[0], 0.9 * (1 - ease(kg)), 1.2 + 0.6 * kg);
    if (!b.warned && t >= O + G - W) {   // the warning, behind you: its outline and a thin shaft of light where it will be
      b.warned = true; b.to = b.leg === 'go' ? blinkSpot() : b.from.clone();
      const y = Math.atan2(P.pos.x - b.to.x, P.pos.z - b.to.z); ghostAt(GHOSTS[1], b.to, y); b.colIn = colStart(b.to, { w: 0.8, grow: W, hold: 0.05, fade: 0.5 });
      SND.whoosh(b.to.clone().setY(BS.CUBE.HY), true); if (b.leg === 'go') SND.whoosh(b.to.clone().setY(2), false);
    }
    if (b.warned) { const kw = clamp((t - (O + G - W)) / W, 0, 1); ghostSet(GHOSTS[1], 0.95 * ease(kw), 1.8 - 0.8 * ease(kw)); }
    return;
  }
  if (!b.shown) {   // there
    b.shown = true; BOSS.position.copy(b.to); B.yaw = Math.atan2(P.pos.x - b.to.x, P.pos.z - b.to.z); BOSS.rotation.y = B.yaw;
    for (const te of WINGS) if (te.mode === 'idle') idleTip(te, te.tipP);
    ghostSet(GHOSTS[0], 0, 1); phantomHide(false);
    colStart(b.to, { w: 3.2, grow: 0.06, hold: 0.05, fade: 0.5 }); DUST.emit(b.to.clone().setY(0.3), 50, 10);
    if (b.leg === 'go') { SND.roar(coreW(), false); S.shake = Math.max(S.shake, 0.5); SPK.emit(coreW(), 50, 9); }
  }
  const ki = clamp((t - O - G) / I, 0, 1); arriveScale(ki, BOSS.scale); ghostSet(GHOSTS[1], 0.95 * (1 - ease(ki * 1.6)), 1 + 0.15 * ki);
  if (b.leg === 'home') { if (ki >= 1) { BOSS.scale.setScalar(K); B.blink = null; B.attackDur = B.t; } return; }
  if (!b.struck && t >= O + G + I + 0.15) { b.struck = true; b.homeAt = t + slam(B.phase > 1 ? 2 : 1, 0.55) + 0.2; }
  if (b.struck && t >= b.homeAt) {   // and back to its place, the same way
    B.blink = { t: 0, leg: 'home', from: new V3(0, 0, 0), to: null, warned: false, shown: false, struck: false, homeAt: 0 };
    ghostAt(GHOSTS[0], BOSS.position, B.yaw); SND.whoosh(coreW(), true);
  }
}
// back in its place at once (when something bigger happens: its own time stop, a plane, its death, a restart)
function blinkCancel() {
  for (const g of GHOSTS) ghostSet(g, 0, 1); colClear();
  if (B.giant) { if (B.giant.strip) scene.remove(B.giant.strip); B.giant = null; BOSS.quaternion.identity(); BOSS.rotation.y = B.yaw; BOSS.scale.setScalar(K); for (const te of WINGS) te.g.visible = !B.hidden; }
  if (B.clone) { for (const f of CLONE.sets) cloneShow(f, false); B.clone = null; CLHL.visible = false; for (const te of WINGS) te.g.visible = !B.hidden; }
  if (B.hidden || B.blink || BOSS.position.lengthSq() > 1e-6 || Math.abs(BOSS.scale.x - K) > 1e-4) { phantomHide(false); BOSS.position.set(0, 0, 0); BOSS.scale.setScalar(K); B.blink = null; for (const te of WINGS) if (te.mode === 'idle') idleTip(te, te.tipP); }
}

/* ---- the giant: it grows to three times its size, shut, settles flat on the floor and rolls at you face by face: each time it turns
   on the floor to face you, shows the square where it will land (red), then tips over its edge and comes down flat with a crash (3 tips
   in the first phase, 4 after). Under it when it lands: hurt (get out of the square, or take it on your shield). Then it shrinks where
   it stopped and steps back to its place. (Only the whole is moved, turned and scaled: the cube's own slow tilt is undone here so it
   can lie flat; js/cubeboss.js is left as it is.) ---- */
const GIANT = { grow: 1.8, scale: 3, turn: 0.4, warn: 0.75, tip: 0.6, settle: 0.2, shrink: 1.3, cd: 26, cd3: 9 };   // cd3: in the third phase it does it often (the user's call)
const GHALF = 1.5 * (BS.CUBE.S + BS.CUBE.SEAM);   // half the shut cube's width, at scale 1
const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.08, 0.04), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const stripGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
const _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion(), _gq3 = new THREE.Quaternion(), _gv = new V3(), _gv2 = new V3(), _gup = new V3(0, 1, 0), _ge = new THREE.Euler();
// the cube's own turn, as js/cubeboss.js sets it each frame (so it can be undone)
const rootQ = (out) => out.setFromEuler(_ge.set(0.42 + Math.sin(WT * 0.23) * 0.07, WT * (B.phase > 1 ? 0.2 : 0.11), 0.30 + Math.sin(WT * 0.19 + 1) * 0.06, 'YXZ'));
const giantA = (g) => GHALF * K * g;   // half its width now
function startGiant() {
  B.giantCD = B.phase === 3 ? GIANT.cd3 : GIANT.cd; B.flare = 1.5;
  B.giant = { t: 0, leg: 'grow', g: 1, c: new V3(BOSS.position.x, 0, BOSS.position.z), Q: new THREE.Quaternion().setFromAxisAngle(_gup, B.yaw), tips: B.phase > 1 ? 4 : 3, strip: null, dir: new V3(), axis: new V3(), d0: 0, q0: new THREE.Quaternion(), qs: null };
  for (const te of WINGS) te.g.visible = false;
  SND.roar(coreW(), true); S.shake = Math.max(S.shake, 1.2);
}
function giantNextTip() {   // face you: turn on the floor so a face looks at you
  const G = B.giant, to = predictPlayer(0.6); G.dir.set(to.x - G.c.x, 0, to.z - G.c.z); if (G.dir.lengthSq() < 1e-4) G.dir.set(0, 0, 1); G.dir.normalize();
  const want = Math.atan2(G.dir.x, G.dir.z); let best = 9;
  for (const e of [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)]) { const n = e.applyQuaternion(G.Q); if (Math.abs(n.y) > 0.5) continue; let dl = wrapPi(want - Math.atan2(n.x, n.z)); dl = dl - Math.round(dl / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(dl) < Math.abs(best)) best = dl; }
  G.turnBy = best === 9 ? 0 : best; G.q0.copy(G.Q); G.leg = 'turn'; G.t = 0; SND.whoosh(G.c.clone().setY(2), true);
}
function giantShowLanding() {
  const G = B.giant, a = giantA(G.g); G.axis.crossVectors(_gup, G.dir).normalize();
  G.strip = new THREE.Mesh(stripGeo, stripMat.clone()); G.strip.position.set(G.c.x + G.dir.x * 2 * a, 0.05, G.c.z + G.dir.z * 2 * a); G.strip.rotation.y = Math.atan2(G.dir.x, G.dir.z); G.strip.scale.set(2 * a, 1, 2 * a); scene.add(G.strip);
  G.leg = 'warn'; G.t = 0; SND.charge(G.strip.position);
}
function giantTick(dt) {
  const G = B.giant; G.t += dt; const a = giantA(G.g);
  let Qw = G.Q, cx = G.c.x, cz = G.c.z, cy = a;   // its middle and how it lies (in the world)
  if (G.leg === 'grow') {
    const k = ease(G.t / GIANT.grow); G.g = 1 + (GIANT.scale - 1) * k;
    if (!G.qs) G.qs = new THREE.Quaternion();
    G.qs.setFromAxisAngle(_gup, B.yaw).multiply(rootQ(_gq3)); Qw = _gq.copy(G.qs).slerp(G.Q, k);   // from its own tilt to lying flat
    cy = lerp(BS.ST.hy * K, giantA(G.g), k);
    if (Math.random() < dt * 10) S.shake = Math.max(S.shake, 0.4);
    if (G.t >= GIANT.grow) { SND.slam(G.c); DUST.emit(G.c.clone().setY(0.3), 50, 10); S.shake = Math.max(S.shake, 1.6); giantNextTip(); }
  }
  else if (G.leg === 'turn') { const k = ease(G.t / GIANT.turn); G.Q.copy(G.q0).premultiply(_gq2.setFromAxisAngle(_gup, G.turnBy * k)); if (Math.random() < dt * 30) DUST.emit(G.c.clone().setY(0.3).addScaledVector(new V3(rnd(-1, 1), 0, rnd(-1, 1)), a), 2, 3); if (G.t >= GIANT.turn) giantShowLanding(); }
  else if (G.leg === 'warn') { G.strip.material.opacity = 0.16 + 0.2 * Math.max(0, Math.sin(WT * 18)); if (G.t >= GIANT.warn) { G.leg = 'tip'; G.t = 0; G.q0.copy(G.Q); SND.whoosh(G.c.clone().setY(a), true); } }
  else if (G.leg === 'tip' || G.leg === 'settle') {
    // over its leading bottom edge: the middle swings round the edge, a quarter turn
    const k = G.leg === 'tip' ? clamp(G.t / GIANT.tip, 0, 1) : 1, ph = (Math.PI / 2) * k * k;   // (slow to start, falling faster)
    const px = G.c.x + G.dir.x * a, pz = G.c.z + G.dir.z * a, f = -a * Math.cos(ph) + a * Math.sin(ph), up = a * Math.cos(ph) + a * Math.sin(ph);
    cx = px + G.dir.x * f; cz = pz + G.dir.z * f; cy = up; Qw = _gq.copy(G.q0).premultiply(_gq2.setFromAxisAngle(G.axis, ph));
    if (G.leg === 'tip' && k >= 1) {   // down: flat on its next face
      G.c.set(G.c.x + G.dir.x * 2 * a, 0, G.c.z + G.dir.z * 2 * a); G.Q.copy(Qw); G.leg = 'settle'; G.t = 0;
      const at = G.c.clone().setY(0.3); SND.slam(at); SND.boom(at, false); DUST.emit(at, 70, 14); S.shake = Math.max(S.shake, 2.2 * clamp(1 - at.distanceTo(P.pos) / 120, 0.3, 1));
      if (G.strip) { scene.remove(G.strip); G.strip = null; }
      const lx = (P.pos.x - G.c.x) * G.dir.x + (P.pos.z - G.c.z) * G.dir.z, ls = (P.pos.x - G.c.x) * G.axis.x + (P.pos.z - G.c.z) * G.axis.z;
      if (S.dead < 0 && Math.abs(lx) < a * 0.95 && Math.abs(ls) < a * 0.95 && P.pos.y < 2 * a) damage(BAL.hitRoll, at);
      cx = G.c.x; cz = G.c.z; cy = a;
    }
    if (G.leg === 'settle') { cx = G.c.x; cz = G.c.z; cy = a; Qw = G.Q; if (G.t >= GIANT.settle) { G.tips--; if (G.tips > 0) giantNextTip(); else { G.leg = 'shrink'; G.t = 0; G.q0.copy(G.Q); } } }
  }
  else if (G.leg === 'shrink') {
    const k = ease(G.t / GIANT.shrink); G.g = GIANT.scale - (GIANT.scale - 1) * k;
    Qw = _gq.copy(G.q0).slerp(_gq2.setFromAxisAngle(_gup, B.yaw).multiply(rootQ(_gq3)), k); cy = lerp(giantA(GIANT.scale), BS.ST.hy * K, k);
    if (G.t >= GIANT.shrink) {
      B.giant = null; BOSS.quaternion.identity(); BOSS.scale.setScalar(K); BOSS.position.set(G.c.x, 0, G.c.z); BOSS.rotation.y = B.yaw;
      if (Math.hypot(G.c.x, G.c.z) > 1) { B.blink = { t: BLINK.out, leg: 'home', from: new V3(0, 0, 0), to: null, warned: false, shown: false, struck: false, homeAt: 0, colOut: true }; ghostAt(GHOSTS[0], BOSS.position, B.yaw); SND.whoosh(coreW(), true); phantomHide(true); }
      else { BOSS.position.set(0, 0, 0); for (const te of WINGS) te.g.visible = true; B.attackDur = B.t + 1.2; }
      return;
    }
  }
  // the whole: its own tilt undone (so the cube lies as Qw says), scaled, its middle at (cx, cy, cz)
  const sc = K * G.g; BOSS.scale.setScalar(sc); BOSS.quaternion.copy(Qw).multiply(rootQ(_gq3).invert());
  _gv.set(0, (BS.ST.hy + Math.sin(WT * 0.6) * 0.25) * sc, 0).applyQuaternion(BOSS.quaternion); BOSS.position.set(cx, cy, cz).sub(_gv);
}

/* ---- the clones (third phase, once): it goes, and nine of it hang in the sky round and over you for 7 s, every one firing at you. Only one is
   real; all of them fire at you. A false one takes 20 rounds, the real one 40; break the real one (it is lit gold while your time
   stop holds) and the rest go at once. It lasts until one or the other: every false one broken, or the real one hit. The false ones are drawn
   from the real one's own pieces each frame (its shell, splinters, sheets, core and eye), moved to their places. ---- */
const CLONE = { n: 9, hp: 90, hpReal: 180, tiers: [[5, 66, 24, 0], [3, 42, 68, 0.6], [1, 12, 100, 0]], sets: [] };   // hp: a false one's, hpReal: the real one's (a round does 4.5: 20 rounds and 40)
{
  const shell = BS_ADDED.find((o) => o.isInstancedMesh && o.count === 26), frag = BS_ADDED.find((o) => o.isInstancedMesh && o !== shell), sheets = BS_ADDED.filter((o) => o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.type === 'PlaneGeometry');
  CLONE.src = { shell, frag, sheets };
  for (let k = 0; k < CLONE.n - 1; k++) {
    const f = { off: new V3(), alive: false, parts: [] };
    if (shell) { f.shell = new THREE.InstancedMesh(shell.geometry, shell.material, shell.count); f.shell.frustumCulled = false; f.parts.push(f.shell); }
    if (frag) { f.frag = new THREE.InstancedMesh(frag.geometry, frag.material, frag.count); f.frag.frustumCulled = false; f.parts.push(f.frag); }
    f.sheets = sheets.map((m) => { const c = new THREE.Mesh(m.geometry, m.material); c.frustumCulled = false; f.parts.push(c); return c; });
    f.core = BS.core.clone(); f.parts.push(f.core); f.eye = EYE3.grp.clone(); f.parts.push(f.eye);
    for (const o of f.parts) { o.visible = false; scene.add(o); }
    CLONE.sets.push(f);
  }
}
function cloneShow(f, v) { f.alive = v; f.burst = false; f.hp = CLONE.hp; f.dieT = null; for (const o of f.parts) o.visible = v; }
const _cm = new THREE.Matrix4(), _cp = new V3(), _cq = new THREE.Quaternion(), _cs = new V3();
function cloneMirror() {   // after BS.update: each false one takes the real one's pose, moved to its place and scaled by its own S
  const src = CLONE.src, C = B.clone; if (!C) return; const frozen = C.leg === 'end';
  const rc = frozen ? C.rc : BS.ROOT.getWorldPosition(_cr);
  const srcParts = [...src.sheets, BS.core, EYE3.grp];
  for (const f of CLONE.sets) {
    if (!f.alive) continue;
    const S = f.S, sl = C.slots[f.slot], vis = !!f.vis;
    if (!frozen) {
      if (f.shell) { f.shell.instanceMatrix.array.set(src.shell.instanceMatrix.array); f.shell.instanceMatrix.needsUpdate = true; }
      if (f.frag) { f.frag.instanceMatrix.array.set(src.frag.instanceMatrix.array); f.frag.instanceMatrix.needsUpdate = true; }
      srcParts.forEach((m, i) => { m.updateMatrixWorld(); m.matrixWorld.decompose(_cp, _cq, _cs); const r = f.rel[i] || (f.rel[i] = { p: new V3(), q: new THREE.Quaternion(), s: new V3(), v: true }); r.p.copy(_cp).sub(rc); r.q.copy(_cq); r.s.copy(_cs); r.v = i < src.sheets.length ? m.visible : true; });
      BS.core.children.forEach((ch, i) => { if (f.core.children[i]) f.core.children[i].rotation.copy(ch.rotation); });
      f.eye.children[1].scale.y = EYE3.face.scale.y;
    }
    for (const im of [f.shell, f.frag]) { if (!im) continue; im.position.set(sl.x - S.x * rc.x, sl.y - S.y * rc.y, sl.z - S.z * rc.z); im.scale.copy(S); im.visible = vis; }
    const parts = [...f.sheets, f.core, f.eye];
    parts.forEach((c, i) => { const r = f.rel[i]; if (!r) return; c.position.set(sl.x + S.x * r.p.x, sl.y + S.y * r.p.y, sl.z + S.z * r.p.z); c.quaternion.copy(r.q); c.scale.set(r.s.x * S.x, r.s.y * S.y, r.s.z * S.z); c.visible = vis && r.v; });
    f.eye.lookAt(P.pos.x, P.pos.y + EYE, P.pos.z);
  }
}
const _cr = new V3();
const rootRel = () => BS.ST.hy * K;   // the cube's middle above its feet
function startClones() {
  B.flare = 1.5; B.cloneUsed = true;
  const a0 = Math.random() * TAU, real = Math.floor(Math.random() * CLONE.n), c = P.pos.clone().setY(0), slots = [];
  // not one flat ring: a dome over you, five low round you, three higher, one nearly straight overhead (look up)
  for (const [n, r, h, da] of CLONE.tiers) for (let i = 0; i < n; i++) { const a = a0 + da + i * TAU / n + rnd(-0.12, 0.12); slots.push(new V3(c.x + Math.cos(a) * r, h + rnd(-4, 4), c.z + Math.sin(a) * r)); }
  // they come out one after another (each with its own shaft of light), in no order you can learn
  const order = slots.map((_, i) => i).sort(() => Math.random() - 0.5), delay = []; order.forEach((si, n) => { delay[si] = 0.12 + n * 0.11; });
  B.clone = { t: 0, leg: 'out', realHP: CLONE.hpReal, slots, real, delay, shown: slots.map(() => false), fireT: slots.map(() => rnd(1.2, 2.6)), from: BOSS.position.clone() };
  SND.roar(coreW(), true); ghostAt(GHOSTS[0], BOSS.position, B.yaw);
}
function clonePop(f, at) { cloneShow(f, false); SPK.emit(at, 50, 9); SND.boom(at, false); colStart(at, { w: 1.2, grow: 0.05, hold: 0, fade: 0.35 }); }
function clonesEnd() {
  const C = B.clone; C.leg = 'end'; C.t = 0; C.rc = BS.ROOT.getWorldPosition(new V3());
  CLHL.visible = false;
  const order = CLONE.sets.filter((f) => f.alive).sort(() => Math.random() - 0.5); order.forEach((f, n) => { f.endAt = 0.15 + n * 0.08; });
  // the real one back to its place, the way it steps
  B.blink = { t: 0, leg: 'home', from: new V3(0, 0, 0), to: null, warned: false, shown: false, struck: false, homeAt: 0 }; ghostAt(GHOSTS[0], BOSS.position, B.yaw); SND.whoosh(coreW(), true);
}
let _rdtB = 0.016; const rdtB = () => _rdtB;   // (the real frame time: a hit still shows while time is stopped)
function cloneTick(dt) {
  const C = B.clone; C.t += dt;
  if (C.leg === 'out') {
    const k = C.t / BLINK.out; goOut(k, dt); ghostSet(GHOSTS[0], 0.9 * ease(k), 1 + 0.2 * k);
    if (!C.colOut && k > 0.45) { C.colOut = true; colStart(BOSS.position, { w: 2.4, grow: 0.3, hold: 0.12, fade: 0.45 }); }
    if (C.t >= BLINK.out) {   // gone; it is placed (hidden) where the real one will be, and they come out one by one
      C.leg = 'hold'; C.t = 0; ghostSet(GHOSTS[0], 0, 1); phantomHide(true); SPK.emit(rootCenter(), 40, 7);
      const rs = C.slots[C.real]; BOSS.scale.setScalar(K * 0.02); BOSS.position.set(rs.x, rs.y - rootRel() * 0.02, rs.z); B.yaw = Math.atan2(P.pos.x - rs.x, P.pos.z - rs.z); BOSS.rotation.y = B.yaw;
      let k2 = 0; C.slots.forEach((sl, i) => { if (i === C.real) return; const f = CLONE.sets[k2++]; f.slot = i; f.vis = false; f.rel = []; f.S = f.S || new V3(); f.S.setScalar(0.02); cloneShow(f, true); for (const o of f.parts) o.visible = false; });
      SND.roar(rs, true);
    }
    return;
  }
  if (C.leg === 'end') {   // the false ones fold up one after another and are gone
    let any = false;
    for (const f of CLONE.sets) { if (!f.alive) continue; any = true; const x = clamp((C.t - f.endAt) / 0.42, 0, 1), e = ease(x);
      f.S.set(1 - 0.85 * e, 1 + 1.3 * e, 1 - 0.85 * e);
      if (x > 0.6 && Math.random() < dt * 30) SPK.emit(C.slots[f.slot].clone().add(new V3(rnd(-5, 5), rnd(-8, 8), rnd(-5, 5))), 1, 2);
      if (x >= 1) clonePop(f, C.slots[f.slot].clone()); }
    if (!any) B.clone = null;
    return;
  }
  // coming out: each in turn, a shaft of light, then it swells out of a thin line to its shape
  const rs = C.slots[C.real], tIn = 0.55;
  const sOf = (i) => { const x = (C.t - C.delay[i]) / tIn; return x <= 0 ? 0.02 : Math.max(0.02, elasticOut(x)); };
  C.slots.forEach((sl, i) => { if (!C.shown[i] && C.t >= C.delay[i] - 0.18) { C.shown[i] = true; colStart(sl, { w: 2.2, grow: 0.18, hold: 0.08, fade: 0.5 }); SND.whoosh(sl, i === C.real); } });
  const sR = sOf(C.real);
  if (C.t < C.delay[C.real] + tIn + 0.1) { BOSS.scale.setScalar(K * sR); BOSS.position.set(rs.x, rs.y - rootRel() * sR, rs.z); if (C.t >= C.delay[C.real] && B.hidden) { phantomHide(false); for (const te of WINGS) te.g.visible = false; SPK.emit(rs, 30, 8); } }
  else if (BOSS.scale.x !== K) { BOSS.scale.setScalar(K); BOSS.position.set(rs.x, rs.y - rootRel(), rs.z); }
  for (const f of CLONE.sets) { if (!f.alive) continue; const i = f.slot; f.vis = C.t >= C.delay[i]; if (f.vis && !f.burst) { f.burst = true; SPK.emit(C.slots[i], 30, 8); }
    if (f.dieT != null) continue;
    // hit: it jolts and swells a little; badly hurt, it flickers and sheds sparks
    f.kick = Math.max(0, (f.kick || 0) - rdtB() * 6); f.S.setScalar(sOf(i) / sR * (1 + 0.06 * f.kick));
    if (f.vis && f.hp < CLONE.hp * 0.35) { if (Math.sin(performance.now() * 0.05 + i) > 0.82) f.vis = false; if (Math.random() < rdtB() * 6) SPK.emit(C.slots[i].clone().add(new V3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6))), 2, 3); } }
  if (C.leg !== 'hold') return;
  // everyone fires (the false ones' shots hurt as much: you cannot tell by them)
  C.slots.forEach((sl, i) => {
    const f = i === C.real ? null : CLONE.sets.find((x) => x.slot === i); if (f && !f.alive) return; if (C.t < C.delay[i] + 0.4) return;
    C.fireT[i] -= dt; if (C.fireT[i] <= 0 && S.dead < 0) { C.fireT[i] = rnd(1.8, 2.8); const v = chest().sub(sl).normalize().multiplyScalar(24); shootBolt(sl.clone(), v); SND.zap(sl); }
  });
  // the false ones the player broke fold up and burst; when none is left, or the real one has been hit, it is over
  for (const f of CLONE.sets) { if (!f.alive || f.dieT == null) continue; f.dieT += dt; const e = ease(f.dieT / 0.4); f.S.set(1 - 0.85 * e, 1 + 1.3 * e, 1 - 0.85 * e); if (f.dieT >= 0.4) clonePop(f, C.slots[f.slot].clone()); }
  // the real one: lit gold while your time stop holds (the only way to tell)
  const lit = S.ts > 0; CLHL.visible = lit; if (lit) { BS.ROOT.matrixWorld.decompose(_cp, _cq, _cs); CLHL.position.copy(_cp); CLHL.quaternion.copy(_cq); CLHL.scale.setScalar(_cs.x * 1.08); const pk = 0.6 + 0.4 * Math.sin(performance.now() * 0.008); CLHL.children.forEach((l) => { l.material.opacity = pk; }); CLHL.userData.halo.material.opacity = 0.35 * pk; }
  const allOut = C.t > Math.max(...C.delay) + 0.6;
  if (allOut && (C.found || !CLONE.sets.some((f) => f.alive && f.dieT == null))) { CLHL.visible = false; if (C.found) { SND.roar(coreW(), true); S.shake = Math.max(S.shake, 0.8); } clonesEnd(); }
}
// the real one's gold outline (in your time stop)
const CLHL = (() => {
  const g = new THREE.Group(), eg = new THREE.EdgesGeometry(new THREE.BoxGeometry(9, 9, 9));
  for (const k of [1, 0.66]) { const l = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: new THREE.Color(5, 4, 1.4), transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })); l.scale.setScalar(k); g.add(l); }
  const h = glow(0xffd060, 26); h.material.opacity = 0; h.material.depthTest = false; g.add(h); g.userData.halo = h;
  g.visible = false; g.renderOrder = 10; scene.add(g); return g;
})();
// the queue of things to happen (in world time: held while time is stopped)
const EV = [];
function later(dt, fn) { EV.push({ at: WT + dt, fn }); }
function evTick() { for (let i = 0; i < EV.length; i++) if (WT >= EV[i].at) { const e = EV[i]; EV.splice(i, 1); i--; e.fn(); } }

function chooseAttack() {
  const p2 = B.phase > 1, d = Math.hypot(P.pos.x, P.pos.z), alive = drones.filter((x) => x.dead < 0).length;
  const opts = [
    ['slam', d < 28 ? 3 : 1.2], ['xspin', 1.7], ['xroam', 1.3], ['xscissor', p2 ? 1.4 : 0.8], ['feathers', 1.5], ['sweep', p2 ? 1.8 : 0.8], ['blink', B.blinkCD <= 0 ? (p2 ? 1.6 : 1.1) : 0], ['giant', (B.giantCD ?? 20) <= 0 ? (B.phase === 3 ? 4 : p2 ? 1.4 : 1.0) : 0],
    ['drones', 0]   /* no drones in this fight (the user's call) */, ['drag', 0],   // never by chance: see planeDue()
  ];
  if (B.phase === 3 && !B.cloneUsed && !PLANE && !S.trans) return 'clones';   // once, as the third phase opens: before anything else, a plane too
  if (planeDue() && !S.trans && !PLANE && MIRROR.t < 0) return 'drag';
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
  else if (kind === 'blink') { dur = 99; startBlink(); }
  else if (kind === 'giant') { dur = 99; startGiant(); }
  else if (kind === 'clones') { dur = 99; startClones(); }
  else if (kind === 'mirror') { B.mirrorUsed = true; B.flare = 1.5; SND.roar(headW(), false); startMirror(); dur = 1.4; }   // it goes on attacking while the picture is turned
  B.state = 'attack'; B.t = 0; B.attackDur = dur;
}
function bossTick(dt, rdt) {
  const p2 = B.phase > 1;
  B.droneCD -= dt; B.dragCD -= dt; B.blinkCD -= dt; B.giantCD = (B.giantCD ?? 20) - dt; colTick(dt); if (B.blink) blinkTick(dt); B.flare = Math.max(0, B.flare - dt);
  // turning to face you (slowly; it is huge)
  if (B.state !== 'dormant' && B.state !== 'dead' && !PLANE) { const want = Math.atan2(P.pos.x - BOSS.position.x, P.pos.z - BOSS.position.z); B.yaw += clamp(wrapPi(want - B.yaw), -dt * (p2 ? 0.75 : 0.55), dt * (p2 ? 0.75 : 0.55)); }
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
    const ck = (p2 ? 2.6 : 1.8) * (1 + beat * 0.4) * (stag ? 1.8 + Math.sin(WT * 14) * 0.5 : 1); BM.core.color.setRGB(ck, ck * 0.28, ck * 0.08); BS.coreLight.intensity = 160 + beat * 220 + stag * 500; if (B.hidden) BS.coreLight.intensity = 0; if (arena.under) arena.under.intensity = 140 + beat * 140; coreHalo.material.opacity = 0.15 + beat * 0.1 + stag * 0.25;
  }
  // the cube: it comes apart to attack (and when staggered, and for as long as a laser of its is lit); its core shows while it is apart
  if (B.giant) giantTick(dt); if (B.clone) cloneTick(dt);
  BS.update(dt, WT, { open: (B.state === 'attack' || B.state === 'transition' || B.state === 'regen' || B.state === 'mcharge' || B.stagger > 0 || XL.length > 0) && !(B.giant && B.giant.leg !== 'shrink'), p2, flare: B.flare, stagger: B.stagger > 0, state: B.state, deadT: B.state === "dead" && !B.burst ? Math.min(B.t, 2.9) : B.t, intro: S.mode === 'intro' ? S.intro : -1, title: S.mode === 'title' });
  if (B.clone && CLONE.sets.some((f) => f.alive)) { cloneMirror(); BS.coreLight.intensity = 0; }   // (its light would give it away)
  if (B.stagger > 0) { B.stagger -= dt; if (B.stagger <= 0) showSub('', 0.1); }
  // what it does
  B.t += dt;
  if (B.state === 'fight' || (B.state === 'attack' && B.t > B.attackDur)) {
    if (B.state === 'attack') { B.state = 'fight'; B.next = rnd(...BAL.gap[B.phase - 1]); }
    if (B.stagger <= 0 && !PLANE && S.dead < 0) { B.next -= dt; if (B.next <= 0) doAttack(chooseAttack()); }
  }
  if (B.state === 'transition') { if (B.t > (B.tsEnd || 3.4)) { B.state = 'fight'; B.next = 0.6; B.dragCD = 0; } }
  if (B.state === 'regen') regenTick(dt);
  if (B.state === 'mcharge') mchargeTick(dt);
  if (B.regenDue && B.state === 'fight' && B.stagger <= 0 && !PLANE && !S.trans && S.dead < 0) startRegen();
  if (B.state === 'dead') deathTick(dt);
}
// from KERNEL OVERFLOW until its clones are done its health is locked: no shooting past them (the user's call)
const cloneLock = () => B.phase === 3 && (!B.cloneUsed || !!B.clone) && !B.regenDone;
function hurtBoss(dmg, p, part) {
  if (B.state === 'dead' || B.state === 'dormant' || B.state === 'intro') return;
  if (B.state === 'transition' || B.state === 'mcharge' || cloneLock()) { SPK.emit(p, 6, 3); SND.ping(p, false); return; }   // (charging the mirror: its health is locked)
  if (part === 'core' && B.stagger > 0) dmg *= BAL.staggerCoreMul;
  if (window.SCF_DMG) dmg = SCF_DMG(dmg, B.hp);   // Admin settings: Damage (one-hit kill still stops at each plane's mark below)
  // a plane still owed cannot be skipped: its health holds just under that plane's mark until you have been through it
  const floor = B.planes < PLANE_ORDER.length ? BAL.bossHP * (PLANE_AT(B.planes) - 0.03) : 0;
  B.hp = Math.max(floor, B.hp - dmg); hitmark(part === 'core');
  if (part === 'core') { GORE.emit(p, 14, 4); SND.flesh(p, true); SPK.emit(p, 8, 4); } else { SPK.emit(p, 7, 3); SND.ping(p, false); }   // the shell rings; the core bleeds
  if (B.hp <= 0) { bossDie(); return; }
  if (B.phase === 1 && B.hp <= BAL.bossHP * BAL.phase2At) phase2();
  else if (B.phase === 2 && B.hp <= BAL.bossHP * BAL.phase3At && B.state !== 'transition') phase3();
}
// The moment you are back from the last plane (the pool), it mends itself for REGEN.dur s: no attacks, it only heals
// (never past the top of the third phase's share, and never back over a plane's mark: those are all done by then). Its eye becomes a
// clock. Start your time stop while it mends and it takes it from you (see useTimeStop). Shoot it meanwhile to undo what it gains.
const REGEN = { dur: 10, rate: 150 };   // about what nonstop fire on its core takes off (13.5 a round at up to 15 rounds a second, ~200 at best): you must keep on the core just to hold it
function startRegen() {
  blinkCancel(); B.regenDue = false; B.regenDone = true; B.state = 'regen'; B.t = 0; EV.length = 0; clearX(); clearFeathers();
  for (const te of WINGS) if (te.mode !== 'idle') { te.mode = 'recover'; te.t = 0; if (te.dec) { te.dec.kill = true; te.dec = null; } te.glow.visible = false; }
  SND.roar(headW(), false); showSub('It is mending itself. Do not stop time now.', REGEN.dur);
}
function regenTick(dt) {
  B.hp = Math.min(BAL.bossHP * BAL.phase3At, B.hp + REGEN.rate * dt);
  if (Math.random() < dt * 14) { const c = coreW(); SPK.emit(c.clone().add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(14)), 1, 1); }
  if (B.t >= REGEN.dur) { B.state = 'fight'; B.next = 1.2; showSub('', 0.1); }
}
// Mirror space (once in the first phase, the moment its health crosses 87.5%, before the first plane: the user's call): for 7 s the whole
// picture is turned left for right, so looking and stepping sideways go the 'wrong' way on screen. The green comes in on a
// ripple from the middle with a water-drop sound, and falls back into the middle the same way when it ends.
const MIRROR = { dur: 7, charge: 2.5, out: -1, flip: 0.3, crack: 0.45, at: 0.875, t: -1 };
// its countdown, top middle: the seconds left (one decimal), a bar running down under them
const MCOUNT = el('fbMirrorT', '<small>MIRROR SPACE</small><b>7.0</b><i></i>');
MCOUNT.style.cssText = 'top:7%;left:50%;transform:translateX(-50%);text-align:center;opacity:0;transition:opacity .15s;color:#d8ffe2;letter-spacing:.3em;z-index:7';
MCOUNT.querySelector('small').style.cssText = 'display:block;font-size:11px;opacity:.8';
MCOUNT.querySelector('b').style.cssText = 'display:block;font-size:34px;font-weight:300;letter-spacing:0;font-variant-numeric:tabular-nums';
MCOUNT.querySelector('i').style.cssText = 'display:block;height:2px;width:160px;margin:4px auto 0;background:#d8ffe2;transform-origin:left';
// first it charges (its health locked, its eye a question mark, light drawn into it), then the mirror
function startMCharge() {
  blinkCancel(); B.mirrorUsed = true; B.state = 'mcharge'; B.t = 0; EV.length = 0; clearX(); clearFeathers();
  for (const te of WINGS) if (te.mode !== 'idle') { te.mode = 'recover'; te.t = 0; if (te.dec) { te.dec.kill = true; te.dec = null; } te.glow.visible = false; }
  SND.roar(headW(), false); S.shake = Math.max(S.shake, 1.2); showSub('Something is about to turn.', MIRROR.charge);
}
function mchargeTick(dt) {
  const u = clamp(B.t / MIRROR.charge, 0, 1), c = coreW();
  B.flare = Math.max(B.flare, 0.5 + 1.8 * u); S.shake = Math.max(S.shake, 0.25 + 0.6 * u * u);
  for (let i = 0, n = Math.random() < dt * 40 ? 2 : 0; i < n; i++) SPK.emit(c.clone().add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(18 * (1 - u) + 3)), 1, 1);   // light drawn in to it, closer and closer
  if (B.t >= MIRROR.charge) { B.state = 'fight'; B.next = 1.5; B.flare = 2; showSub('', 0.1); startMirror(); }
}
// its sound: the time stop's own, in and out (the older water-drop tones below are no longer used)
function mirrorSnd(on) {
  if (on) SND.tsOn(); else SND.tsOff(); return;   // the same sound as the time stop going on and off (the user's call)
  if (!AU.running()) return; const a = AU.ac, t = a.currentTime;
  const tone = (type, f0, f1, dur, vol, dl) => { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + dl); o.frequency.exponentialRampToValueAtTime(f1, t + dl + dur); g.gain.setValueAtTime(0.0001, t + dl); g.gain.exponentialRampToValueAtTime(vol, t + dl + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dl + dur); o.connect(g); g.connect(AU.sfx); if (AU.verb) g.connect(AU.verb); o.start(t + dl); o.stop(t + dl + dur + 0.05); };
  if (on) { tone('sine', 1400, 160, 0.55, 0.22, 0); tone('sine', 700, 90, 0.9, 0.12, 0.02); tone('triangle', 2100, 1500, 1.2, 0.03, 0.05); tone('sine', 55, 40, 1.4, 0.18, 0); }
  else { tone('sine', 180, 1300, 0.45, 0.16, 0); tone('triangle', 1500, 2200, 0.6, 0.025, 0.05); }
}
function startMirror() { if (S.mode !== 'fight' || S.dead >= 0 || MIRROR.t >= 0) return; B.mirrorUsed = true; MIRROR.t = 0; showMsg('MIRROR SPACE', '', 2); mirrorSnd(true); S.shake = Math.max(S.shake, 1.0); }
function mirrorEnd(soft) { if (soft && MIRROR.t >= 0) { MIRROR.out = 0; mirrorSnd(false); } else { MIRROR.out = -1; grade.uniforms.uMG.value = 0; grade.uniforms.uMR.value = 0; } MIRROR.t = -1; canvas.style.transform = ''; HUD.white.style.opacity = '0'; MCOUNT.style.opacity = '0'; }
function mirrorTick(dt) {
  // it comes the moment its health crosses the line (once, in the first phase, before the first plane)
  if (MIRROR.t < 0 && !B.mirrorUsed && B.phase === 1 && B.planes === 0 && !PLANE && !S.trans && S.mode === 'fight' && S.dead < 0 && B.state !== 'dead' && B.state !== 'dormant' && B.state !== 'intro' && B.hp <= BAL.bossHP * MIRROR.at && B.state !== 'mcharge') startMCharge();
  if (MIRROR.out >= 0) {   // after it: the green falls back into the middle behind its ripple
    MIRROR.out += dt; const u = clamp(MIRROR.out / 0.55, 0, 1); grade.uniforms.uMR.value = 1.35 * Math.pow(1 - u, 1.6); if (u >= 1) { MIRROR.out = -1; grade.uniforms.uMG.value = 0; grade.uniforms.uMR.value = 0; } }
  if (MIRROR.t < 0) return;
  if (S.mode !== 'fight' || S.dead >= 0) { mirrorEnd(); return; }
  // no transition (the user's call): the picture is mirrored and tinted green from the first frame to the last
  MIRROR.t += dt;
  if (MIRROR.t >= MIRROR.dur) { mirrorEnd(true); return; }
  canvas.style.transform = 'scaleX(-1)';
  { const u = clamp(MIRROR.t / 0.6, 0, 1); grade.uniforms.uMG.value = 1; grade.uniforms.uMR.value = u >= 1 ? 9 : 1.35 * (1 - Math.pow(1 - u, 2)); }   // the green comes in on its ripple
  { const left = Math.max(0, MIRROR.dur - MIRROR.t); MCOUNT.style.opacity = '1'; MCOUNT.querySelector('b').textContent = left.toFixed(1); MCOUNT.querySelector('i').style.transform = 'scaleX(' + (left / MIRROR.dur).toFixed(3) + ')'; }
}
// the third phase: a roar and a short pause, then the clones (see startClones), then everything faster
function phase3() {
  blinkCancel();
  B.phase = 3; B.giantCD = Math.min(B.giantCD ?? 0, 4); B.state = 'transition'; B.t = 0; B.tsEnd = 2.6; EV.length = 0; clearX(); clearFeathers();
  for (const te of WINGS) if (te.mode !== 'idle') { te.mode = 'recover'; te.t = 0; if (te.dec) { te.dec.kill = true; te.dec = null; } te.glow.visible = false; }
  SND.roar(headW(), true); S.shake = 2.2; B.flare = 2;
  showMsg('KERNEL OVERFLOW', '', 2.8);
}
function phase2() {
  blinkCancel();
  B.phase = 2; B.state = 'transition'; B.t = 0; EV.length = 0; clearX(); clearFeathers();
  for (const te of WINGS) if (te.mode !== 'idle') { te.mode = 'recover'; te.t = 0; if (te.dec) { te.dec.kill = true; te.dec = null; } te.glow.visible = false; }
  SND.roar(headW(), true); S.shake = 2.2; AU.musicBattle(2);
  if (S.ts > 0) { S.ts = 0; S.tsCD = BAL.tsCD; S.tsWave = 0; AU.setMuffle(false); }   // yours ends: time is its now
  B.tsEnd = BAL.bossTsCue + BAL.bossTsDur + 0.9;   // it stays in its transition (no ordinary attacks) until its stop is over
  later(BAL.bossTsCue, bossTimeStop);
  showMsg('KERNEL PANIC', '', 3.2);
}
// At half health it stops time for itself: everything still moves except you (you cannot move, look, shoot or dodge). It uses the time:
// blades and a laser on you while you are held (full damage, no cap), and it lays what comes
// when time starts again: feathers marked round you and a shockwave from it, both clear to see while you wait.
function bossTimeStop() {
  if (B.state === 'dead' || S.dead >= 0) return;
  const D = BAL.bossTsDur;
  S.bossTS = D; S.bossDmg = 0; S.tickN = Math.ceil(D); S.tsWave = 0; SND.tsOn(); AU.setMuffle(true); PG.fireUp(); PG.aimUp(); keysClear();
  showSub('It has stopped time. You cannot move.', D);
  if (B.state === 'regen') return;   // (mending: it only holds you; no attacks)
  later(0.4, () => featherFall(3, 2.5, 0.3));                                              // on you, now
  later(1.6, () => makeX('spin', P.pos.clone().setY(0), 1.8, 0.6));                        // through you, now (gone before you are free)
  later(D - 0.3, () => featherFall(5, 6, 0.25));                                           // marked as you wait, they land just after you come free
  later(D + 0.35, () => { shockwave(new V3(0, 0, 0), ARENA.R + 2, 13, BAL.hitRoarWave, 0.7); SND.boom(new V3(0, 0, 0), true); });   // jump it
}
function keysClear() { for (const k in keys) keys[k] = false; }
function bossDie() {
  blinkCancel();
  B.state = 'dead'; B.t = 0; EV.length = 0; clearX(); clearFeathers(); S.end = 0;
  for (const te of WINGS) { te.mode = 'limp'; if (te.dec) { te.dec.kill = true; te.dec = null; } }
  for (const d of drones) if (d.dead < 0) killDrone(d);
  SND.roar(headW(), true); S.shake = 2;
}
// Its death: light breaks out of it in white shafts, more and longer, the cube comes apart and its pieces and the core rise slowly into
// the air, burning white; then a flash, and the pieces fall and lie on the floor, going dark. (Its shell is hidden and drawn here
// instead, from where its cubes were at that moment: js/cubeboss.js is left as it is.)
const DTH = (() => {
  const src = CLONE.src.shell, im = new THREE.InstancedMesh(src.geometry, src.material, src.count); im.frustumCulled = false; im.visible = false; scene.add(im);
  const cone = new THREE.ConeGeometry(1, 1, 5, 1, true); cone.rotateX(Math.PI); cone.translate(0, 0.5, 0);
  const shafts = []; const NS = 18;
  for (let i = 0; i < NS; i++) {
    const m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.35), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const u = Math.random() * 1.6 - 0.6, th = Math.random() * TAU, r = Math.sqrt(1 - u * u);   // (mostly sideways and up)
    m.userData = { dir: new V3(r * Math.cos(th), u, r * Math.sin(th)), w: rnd(0.5, 1.6), L: rnd(45, 90), at: (i / NS) * 4.2, sp: rnd(-0.25, 0.25) };
    m.frustumCulled = false; m.visible = false; scene.add(m); shafts.push(m);
  }
  return { im, shafts, cubes: [] };
})();
const _dm = new THREE.Matrix4(), _dq = new THREE.Quaternion(), _dq2 = new THREE.Quaternion(), _dv = new V3(), _ds = new V3(), _dup = new V3(0, 1, 0);
const D_RISE = 2.5, D_BURST = 6.5;   // when the pieces come loose, when it bursts
function deathClear() { DTH.im.visible = false; for (const m of DTH.shafts) m.visible = false; DTH.cubes = []; HUD.white.style.opacity = '0'; }
function deathTick(dt) {
  const t = B.t, flick = Math.random() < 0.5 ? 1 : 0.2;
  const c0 = coreW();
  // the light coming out of it
  const pre = t < D_BURST;
  for (const m of DTH.shafts) {
    const u = m.userData, k = pre ? clamp((t - u.at) / 1.2, 0, 1) : 0; m.visible = k > 0.001;
    if (!m.visible) continue;
    u.dir.applyAxisAngle(_dup, u.sp * dt); m.position.copy(c0); m.quaternion.setFromUnitVectors(_dup, u.dir);
    const grow = ease(k) * (0.6 + 0.4 * clamp((t - D_RISE) / (D_BURST - D_RISE), 0, 1)); m.scale.set(u.w * K * (0.5 + grow), u.L * K * grow, u.w * K * (0.5 + grow));
    m.material.opacity = (0.15 + 0.1 * Math.sin(WT * 23 + u.at * 7)) * grow;
  }
  if (t < D_BURST) { const w = 1 + 6 * clamp((t - D_RISE) / (D_BURST - D_RISE), 0, 1); const ck = (8 + w) * flick; BM.core.color.setRGB(ck, ck * (0.3 + 0.08 * w), ck * (0.1 + 0.1 * w)); BS.coreLight.intensity = 1200 * flick; if (Math.random() < dt * 8) S.shake = Math.max(S.shake, 0.35); }
  // loose: its cubes are taken over here and float up with the core
  if (t >= D_RISE && !B.loose) {
    B.loose = true; const sh = CLONE.src.shell; DTH.im.instanceMatrix.array.set(sh.instanceMatrix.array); DTH.im.instanceMatrix.needsUpdate = true; DTH.im.visible = true; BS.setVisible(false); DTH.cubes = [];
    for (let i = 0; i < sh.count; i++) { sh.getMatrixAt(i, _dm); const p = new V3(), q = new THREE.Quaternion(), sc = new V3(); _dm.decompose(p, q, sc);
      const out = p.clone().sub(c0).setY(0).normalize(); DTH.cubes.push({ p, q, sc, v: out.multiplyScalar(rnd(0.3, 1.2)).setY(rnd(2.2, 4.2)), w: new V3(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6)), rest: false }); }
    SND.roar(c0, true); SND.charge(c0);
  }
  if (B.loose && t < D_BURST) { BOSS.position.y += dt * 3.0 * ease((t - D_RISE) / 1.5); }   // the core rises with them
  // burst
  if (t >= D_BURST && !B.burst) {
    B.burst = true; SND.boom(c0, true); SND.boom(c0, true); SPK.emit(c0, 200, 14); BS.core.visible = false; coreHalo.visible = false; BS.coreLight.intensity = 0; S.shake = 2.5; AU.musicEnd(); B.flashT = 1;
    for (const c of DTH.cubes) { const o = c.p.clone().sub(c0).normalize(); c.v.copy(o.multiplyScalar(rnd(6, 14))).setY(rnd(2, 8)); c.w.multiplyScalar(5); }
  }
  B.flashT = Math.max(0, (B.flashT || 0) - dt * 1.4); HUD.white.style.opacity = (0.75 * B.flashT * B.flashT).toFixed(3);
  // the pieces
  if (B.loose) {
    const fx = CLONE.src.shell.geometry.getAttribute('aFx'), heat = t < D_BURST ? clamp((t - D_RISE) / (D_BURST - D_RISE), 0, 1) : Math.max(0, 1 - (t - D_BURST) * 1.5), pw = t < D_BURST ? 1.4 : Math.max(0, 1 - (t - D_BURST) * 0.35);
    DTH.cubes.forEach((c, i) => {
      if (!c.rest) {
        if (t < D_BURST) { c.v.multiplyScalar(Math.exp(-0.4 * dt)); }
        else c.v.y -= 22 * dt;
        c.p.addScaledVector(c.v, dt); c.q.multiply(_dq.setFromEuler(new THREE.Euler(c.w.x * dt, c.w.y * dt, c.w.z * dt)));
        const half = c.sc.y * 0.5; if (t >= D_BURST && c.p.y < half) { c.p.y = half; if (c.v.y < -6) { c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.5); SND.slam(c.p); DUST.emit(c.p, 8, 3); } else { c.rest = true; } }
      }
      _dm.compose(c.p, c.q, c.sc); DTH.im.setMatrixAt(i, _dm);
      if (fx) { fx.array[i * 3 + 1] = heat * (0.6 + 0.4 * Math.sin(WT * 9 + i)); fx.array[i * 3 + 2] = pw; }
    });
    DTH.im.instanceMatrix.needsUpdate = true; if (fx) fx.needsUpdate = true;
  }
  if (t > D_BURST + 1.5 && !B.said) { B.said = true; showMsg('PROCESS TERMINATED', '', 7); HUD.boss.style.opacity = '0'; S.mode = 'victory'; }
  if (t > D_BURST + 5 && !B.said2 && window.SCF_ENDING && !window.SCF_ENDING.off) { B.said2 = true; B.ending = true; window.SCF_ENDING.go(); }   // js/endingroute.js: on to Dawn (ending.html)
  if (t > D_BURST + 8 && !B.said2) { B.said2 = true; showSub('Press E to fight again', 999); }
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
function hurtDrone(d, p) { d.hp -= (window.SCF_DMG ? SCF_DMG(PHYREX.dmgMul, d.hp) : PHYREX.dmgMul); SPK.emit(p, 14, 4); SND.ping(p, false); hitmark(false); if (d.hp <= 0) killDrone(d); }

/* ================= the planes ================= */
// It drags you through into another place: a wing comes for your face, the picture tears, and you are there. Seven anchors hold
// the plane together; shoot them all and it tears again, back to the deck, with its core open. There is no time limit: the anchors are the only way out. The places themselves come from their own modules (see the contract in the header of this file's thread
// notes: buildPlane(T) -> { root, floorY 0, radius, canStand, spawn, background, fog, tick, enter, exit, dispose }).
const PLANES = { moon: null, hub: null, pool: null };
// Every plane is guaranteed, in this order, at a fixed share of the boss's health, never left to chance (the user's rule; keep it when
// adding planes): the moon station in the first half (75 %), the pool in the second (25 %). The boss's health cannot fall past a plane's
// mark until you have been through that plane, so none can be skipped. Add a plane by adding a row here.
const PLANE_PLAN = [['moon', 0.75], ['hub', 0.5], ['pool', 0.25]];   // (the hall, js/bossplane_hub.js: the sky cracks and goes red, the screen's lines turn to ERROR)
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
// (all of them are built, and their shaders and textures sent to the graphics card, behind the loading screen: warmPlanes at the end of this file)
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
// the anchors: small cubes of the boss's own stuff (js/cubeboss.js makeAnchor), a line of light up into the sky; shot, they flare white
const anchors = [];
const ANCHOR_SPOTS = [[-8, 3.2, -8, 1], [8, 4.2, -1, 1], [-3, 4.6, 9, 1], [12, 3.6, 10, 1], [-14, 24, -6, 1.6], [6, 32, -14, 1.9], [0, 42, 4, 2.2]];
function makeAnchors() {
  // seven in every plane: four low round you, three high in its sky (bigger, so they read from below): you have to look up to find
  // and shoot them, and see the sky of the place as you do  [x, y, z, size]
  for (const [x, y, z, k] of ANCHOR_SPOTS) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(k); scene.add(g);
    const ax = BS.makeAnchor(); g.add(ax.g);
    anchors.push({ g, ax, k, hp: BAL.anchorHP, dead: false, y0: y, ph: Math.random() * TAU });
  }
}
function clearAnchors() { for (const a of anchors) scene.remove(a.g); anchors.length = 0; }
function anchorTick(a, dt) {
  // a broken anchor shrinks away, but its light stays in the scene (at nothing) until you leave the plane: taking a light out changes
  // every shader in view, and the graphics card would stall to rebuild them all on each anchor you break
  if (a.dead) { if (!a.hid) { a.g.scale.multiplyScalar(Math.exp(-dt * 6)); if (a.g.scale.x < 0.02) { a.hid = true; a.g.traverse((o) => { if (o.isLight) o.intensity = 0; else if (o.isMesh || o.isLine || o.isSprite || o.isPoints) o.visible = false; }); } } return; }
  a.g.position.y = a.y0 + Math.sin(WT * 1.3 + a.ph) * 0.3; a.ax.tick(dt, WT, a.hp / BAL.anchorHP);
}
function hurtAnchor(a, p) {
  a.hp -= (window.SCF_DMG ? SCF_DMG(BAL.dmgBody * PHYREX.dmgMul, a.hp) : BAL.dmgBody * PHYREX.dmgMul); a.ax.hit(0.55); SPK.emit(p, 12, 4); SND.ping(p, false); hitmark(true);
  if (a.hp <= 0) { a.dead = true; S.xFreeze = XFREEZE; if (XL.length) SND.tsOn(); SND.boom(a.g.position, true); GORE.emit(a.g.position, 80, 7); SPK.emit(a.g.position, 60, 8); S.shake = 1;
    const left = anchors.filter((x) => !x.dead).length; anchorHud();
    if (PLANE && PLANE.patchBroken) { try { PLANE.patchBroken(left, anchors.length); } catch (e) {} }
    if (left === 0) { S.plane.done = true; later(0.8, () => startTrans('out')); } }
}
function anchorHud() { const left = anchors.filter((x) => !x.dead).length; HUD.anch.innerHTML = `ANCHORS ${anchors.length - left} / ${anchors.length}<br><span style="font-size:11px;opacity:.7">break the anchors to tear your way out</span>`; HUD.anch.style.opacity = PLANE ? '1' : '0'; }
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
  blinkCancel(); S.hist = []; rwCancel();
  clearHazards();
  for (const te of WINGS) { te.mode = 'idle'; te.t = 0; te.glow.visible = false; te.from = null; }
  arena.root.visible = false; bossVisible(false);
  // how far you may go: a plane whose spawn lies outside its flat radius (the pool's deck) keeps you in with its own canStand
  { const sd = Math.hypot(pl.spawn.x, pl.spawn.z); pl._hard = Math.max(PLANE_ROOM, sd + 10); pl._walk = PLANE_ROOM; }   // no walls in the air: room to get away (the user's call); the plane's own real walls still hold (the pool room, the hub's screen)
  scene.add(pl.root); PLANE = pl; S.plane = { name, t: 0, done: false, next: 2.5 };
  S.saved = { bg: scene.background, fog: scene.fog };
  scene.background = pl.background || new THREE.Color(0); scene.fog = pl.fog || null;
  P.pos.set(pl.spawn.x, 0, pl.spawn.z); P.yaw = pl.spawn.yaw || 0; P.pitch = 0.05; P.vel.set(0, 0, 0); P.ground = true;
  try { pl.enter && pl.enter(); } catch (e) { console.warn(e); }
  makeAnchors(); anchorHud();
  showMsg(name === 'moon' ? 'BLOOD MOON STATION' : name === 'hub' ? 'LEVEL SELECT' : 'THE BROKEN POOL', 'break the seven anchors · some are high above you', 3.5);
  B.planes++;
}
function exitPlane(won) {
  const pl = PLANE; if (!pl) return;
  S.hist = []; rwCancel();
  try { pl.exit && pl.exit(); } catch (e) { console.warn(e); }
  scene.remove(pl.root); PLANE = null; scene.background = S.saved.bg; scene.fog = S.saved.fog; camera.far = FAR0; camera.updateProjectionMatrix();
  clearHazards(); clearAnchors(); HUD.anch.style.opacity = '0';
  arena.root.visible = true; bossVisible(true);
  for (const te of WINGS) { te.mode = 'idle'; te.t = 0; te.glow.visible = false; te.from = null; idleTip(te, te.tipP); }
  const a = Math.atan2(P.pos.x, P.pos.z) || 0; P.pos.set(Math.sin(B.yaw) * 27, 0, Math.cos(B.yaw) * 27); P.yaw = B.yaw; P.vel.set(0, 0, 0);
  B.dragCD = BAL.dragCD; B.state = 'fight'; B.next = won ? BAL.staggerTime + 1 : 2;
  if (won && B.planes >= PLANE_ORDER.length && !B.regenDone) { startRegen(); return; }   // back from the last plane: it mends itself at once (no exposed core first: it could die before it mended)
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
    else { featherFall(3, 5, 0.45); st.next = 3; }   // (no drones here any more)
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
  if (!PLANE && BOSS.visible && !B.hidden) {
    const h = BS.ray(o, d, best); if (h) { best = h.t; hit = { kind: 'boss', part: h.part, idx: h.idx, dmg: h.part === 'core' ? BAL.dmgCore : BAL.dmgShell }; }   // shut, only the shell can be hit; apart, the core shows between the cubes
  }
  for (const f of CLONE.sets) if (f.alive && f.vis && f.dieT == null && B.clone && B.clone.leg === 'hold') { const t = raySphere(o, d, B.clone.slots[f.slot], 9); if (t >= 0 && t < best) { best = t; hit = { kind: 'clone', f }; } }
  for (const te of (BOSS.visible ? WINGS : [])) { if (!te.g.visible) continue; const t = BS.rayWing(te, o, d, best, K); if (t >= 0 && t < best) { best = t; hit = { kind: 'boss', part: 'tent', idx: te.c.i, dmg: te.low > 0.8 ? BAL.dmgTentDown : BAL.dmgTentAir }; } }
  for (const dr of drones) if (dr.dead < 0) { const t = raySphere(o, d, dr.g.position, 0.7); if (t >= 0 && t < best) { best = t; hit = { kind: 'drone', dr }; } }
  for (const a of anchors) if (!a.dead) { const t = raySphere(o, d, a.g.position, 1.3 * (a.k || 1)); if (t >= 0 && t < best) { best = t; hit = { kind: 'anchor', a }; } }
  const p = o.clone().addScaledVector(d, best);
  PG.tracer(p);
  if (hit && hit.kind === 'clone') { SPK.emit(p, 12, 5); SND.ping(p, false); hitmark(false); hit.f.kick = 1; hit.f.hitP = p.clone(); if (Math.random() < 0.35) { const h = glow(0xffc080, 3.5); h.position.copy(p); scene.add(h); setTimeout(() => scene.remove(h), 70); } hit.f.hp -= (window.SCF_DMG ? SCF_DMG(BAL.dmgBody * MUL, hit.f.hp) : BAL.dmgBody * MUL); if (hit.f.hp <= 0 && hit.f.dieT == null) { hit.f.dieT = 0; SND.roar(p, false); } }   // a false one breaks after a few rounds
  else if (hit && hit.kind === 'boss') { if (B.clone && B.clone.leg === 'hold') { B.clone.realHP -= (window.SCF_DMG ? SCF_DMG(BAL.dmgBody * MUL, B.clone.realHP) : BAL.dmgBody * MUL); if (B.clone.realHP <= 0) B.clone.found = true; hitmark(hit.part === 'core'); SPK.emit(p, 10, 4); SND.ping(p, false); } else hurtBoss(hit.dmg * MUL, p, hit.part);   /* (among its clones its own health is not touched: the user's call) */ if (hit.idx != null) BS.flash(hit.idx, 0.35); if (S.ts > 0 && hit.idx != null && hit.part !== 'core') litHit(hit.idx, p); }
  else if (hit && hit.kind === 'drone') hurtDrone(hit.dr, p);
  else if (hit && hit.kind === 'anchor') hurtAnchor(hit.a, p);
  else if (best < 299) { SPK.emit(p, 7, 3); SND.ricochet(p); }
}
function startReload() { if (S.dead >= 0) return; PG.reload(); }
function ejectShell() { if (!VM.ready) return; const m = new THREE.Mesh(shellGeo, shellMat); VM.cam.add(m); const port = VM.P.group.localToWorld(new V3(0.012, 0.012, -0.13)); VM.cam.worldToLocal(port); m.position.copy(port); VM.shells.push({ m, v: new V3(rnd(0.9, 1.3), rnd(1.1, 1.6), rnd(-0.1, 0.25)), w: new V3(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)), t: 0 }); }

/* ================= time stop ================= */
function useTimeStop() {
  if (!hasWatch()) { SND.deny(); return; }
  if (S.swap >= 0 || S.dead >= 0) return;
  if (S.ts > 0 || S.tsCD > 0) { SND.deny(); return; }
  // while it mends itself (after the last plane): it takes your stop from you as you start it (yours is spent, and time is its own: amber)
  if (B.state === 'regen' && !PLANE && !(S.bossTS > 0) && S.mode === 'fight') {
    S.tsCD = BAL.tsCD; S.tsWave = 0; showMsg('', 'it takes your time', 1.6); bossTimeStop(); return;
  }
  // held in its time stop, yours (if it is charged) takes it from it: its stop ends and yours begins, everything stands still but you
  // (what it had laid waits in the stopped world). Only this works while it holds you; nothing else does.
  if (S.bossTS > 0) { S.bossTS = 0; S.inv = Math.max(S.inv, 0.3); showSub('', 0.1); showMsg('', 'time is yours now', 1.6); }
  S.ts = BAL.tsDur; S.tsWave = 0; SND.tsOn(); AU.setMuffle(true); S.tickN = Math.ceil(BAL.tsDur);
}
function tsTick(rdt) {
  if (S.ts > 0) { S.ts -= rdt; if (Math.ceil(S.ts) < S.tickN) { S.tickN = Math.ceil(S.ts); if (S.tickN > 0) SND.tick(); } if (S.ts <= 0) { S.ts = 0; S.tsCD = BAL.tsCD; S.tsWave = 0; SND.tsOff(); AU.setMuffle(false); } }
  else if (S.tsCD > 0) S.tsCD = Math.max(0, S.tsCD - rdt);
  if (S.bossTS > 0) { S.bossTS -= rdt; if (Math.ceil(S.bossTS) < S.tickN) { S.tickN = Math.ceil(S.bossTS); if (S.tickN > 0) SND.tick(); } if (S.bossTS <= 0 || S.dead >= 0 || B.state === 'dead') { S.bossTS = 0; S.inv = Math.max(S.inv, 0.6); S.tsWave = 0;   /* a breath to move before anything can touch you */ SND.tsOff(); AU.setMuffle(false); showSub('', 0.1); } }
  S.stopK = lerp(S.stopK, S.ts > 0 || S.bossTS > 0 ? 1 : 0, 1 - Math.exp(-rdt * 10));
  S.stopY = lerp(S.stopY || 0, S.bossTS > 0 && !(S.ts > 0) ? 1 : S.ts > 0 ? 0 : S.stopY || 0, 1 - Math.exp(-rdt * 10)); grade.uniforms.uYel.value = S.stopY;
  S.tsWave += rdt * 1.6; grade.uniforms.uStop.value = S.stopK; grade.uniforms.uWave.value = S.tsWave;
}
function dodge() {
  if (S.mode !== 'fight' || S.dead >= 0 || S.dodge >= 0 || S.dodgeCD > 0 || S.heal >= 0 || !P.ground) return;
  let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); if (!fw && !st) fw = -1;   // no direction held: a step back
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw); S.dodgeDir.set(-sy * fw + cy * st, 0, -cy * fw - sy * st).normalize();
  S.dodge = 0; S.dodgeCD = DODGE.dur + DODGE.cd; S.inv = Math.max(S.inv, DODGE.inv); S.dodgeTilt = st; SND.dodge();
}
// F: you blink to the floor where you are looking (the crosshair's ray to the floor, at most BLINKP.range away; looking level or up,
// that far straight ahead). If the spot is not floor you can stand on (the pillar, past an edge, a wall in a plane) it comes back
// towards you until it is. Not while its time stop holds you.
function blinkTo() {
  if (S.mode !== 'fight' || S.dead >= 0 || S.bossTS > 0 || (S.blinkN ?? BLINKP.max) <= 0 || S.trans) { if (S.mode === 'fight' && (S.blinkN ?? BLINKP.max) <= 0) SND.deny(); return; }
  const cp = Math.cos(P.pitch), d = new V3(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp), eye = P.pos.y + EYE;
  let dist = BLINKP.range; if (d.y < -1e-3) dist = Math.min(dist, (eye / -d.y) * cp);   // how far along the floor
  const hx = -Math.sin(P.yaw), hz = -Math.cos(P.yaw); let x = P.pos.x, z = P.pos.z, ok = false;
  for (let k = dist; k >= 1; k -= 0.5) { const tx = P.pos.x + hx * k, tz = P.pos.z + hz * k; if (canStand(tx, tz)) { x = tx; z = tz; ok = true; break; } }
  if (!ok) { SND.deny(); return; }
  const from = P.pos.clone().setY(P.pos.y + 1);
  { const to = new V3(x, 1, z); for (let q = 0; q < 14; q++) BLK.emit(from.clone().lerp(to, q / 13).add(new V3(rnd(-0.2, 0.2), rnd(-0.5, 0.5), rnd(-0.2, 0.2))), 1, 0.4); BLK.emit(from, 8, 1.2); }   // a faint line of motes where you went, a few at either end
  P.pos.set(x, 0, z); P.vel.set(0, Math.min(P.vel.y, 0), 0); P.ground = true; S.dodge = -1;
  BLK.emit(P.pos.clone().setY(1), 10, 1.4); S.blinkN = (S.blinkN ?? BLINKP.max) - 1; if (!(S.blinkCD > 0)) S.blinkCD = BLINKP.cd; S.blinkFx = 1; S.inv = Math.max(S.inv, BLINKP.inv);
  SND.whoosh(null, true); HUD.flash.style.transition = 'none'; HUD.flash.style.opacity = '1'; void HUD.flash.offsetWidth; HUD.flash.style.transition = 'opacity .35s'; HUD.flash.style.opacity = '0';
}
// E: back along the way you came, to where you were RECALL.back seconds ago. Only where you stood comes back, not your health. You run
// back through it in RECALL.dur, as on a tape being rewound (REWIND on the screen, the picture torn in bands, the timecode running
// back, the deck's whine), and nothing can hurt you meanwhile. With no place that long ago yet (just started, just in or out of
// a plane) it only flashes where you are.
function recall() {
  if (!hasWatch()) { SND.deny(); return; }   // the rewind is the watch's too
  if (S.mode !== 'fight' || S.dead >= 0 || S.bossTS > 0 || S.trans || S.rw) return;
  const H = S.hist || []; if (S.recallCD > 0) { SND.deny(); return; }
  if (H.length < Math.round(RECALL.back / 0.05) + 1) {   // nothing that far back: a flash on the spot
    S.recallCD = RECALL.cd; S.inv = Math.max(S.inv, 0.3); S.blinkFx = 0.6; SND.whoosh(null, false); SPK.emit(chest(), 24, 4);
    HUD.flash.classList.add('rw'); HUD.flash.style.transition = 'none'; HUD.flash.style.opacity = '1'; void HUD.flash.offsetWidth; HUD.flash.style.transition = 'opacity .4s'; HUD.flash.style.opacity = '0'; setTimeout(() => HUD.flash.classList.remove('rw'), 420);
    return;
  }
  S.rw = { t: 0, path: H.slice().reverse() }; S.hist = []; S.recallCD = RECALL.cd; S.dodge = -1; S.inv = Math.max(S.inv, RECALL.dur + 0.2);
  tapeSound(RECALL.dur); HUD.vhs.classList.add('on');
}
// a tape rewinding: a high whine sliding up and wobbling, under a hiss, and the clunk of the deck at either end
function tapeSound(d) {
  if (!AU.running()) return; const a = AU.ac, t = a.currentTime;
  const o = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(2400, t + d * 0.8); o.frequency.exponentialRampToValueAtTime(900, t + d);
  lfo.frequency.value = 13; lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency);
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.08); g.gain.setValueAtTime(0.09, t + d - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
  o.connect(f); f.connect(g); g.connect(AU.sfx); o.start(t); lfo.start(t); o.stop(t + d + 0.1); lfo.stop(t + d + 0.1);
  for (const at of [0, d]) { const c = a.createOscillator(), cg = a.createGain(); c.type = 'square'; c.frequency.setValueAtTime(140, t + at); c.frequency.exponentialRampToValueAtTime(50, t + at + 0.06); cg.gain.setValueAtTime(0.08, t + at); cg.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.09); c.connect(cg); cg.connect(AU.sfx); c.start(t + at); c.stop(t + at + 0.1); }
  SND.whoosh(null, false);
}
function rewindTick(dt) {
  const R = S.rw; R.t += dt; const k = clamp(R.t / RECALL.dur, 0, 1), u = (1 - Math.pow(1 - k, 2)) * (R.path.length - 1), i = Math.floor(u), f = u - i;
  const a = R.path[i], b = R.path[Math.min(i + 1, R.path.length - 1)];
  P.pos.set(lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)); P.vel.set(0, 0, 0);
  // the tape: picture torn in bands (the grade's glitch), the timecode running back, the bob running backwards too
  grade.uniforms.uGlitch.value = Math.max(grade.uniforms.uGlitch.value, 0.55 + 0.35 * Math.sin(R.t * 37) * Math.sin(R.t * 11)); P.bob -= dt * 6;
  const tc = Math.max(0, RECALL.back * (1 - k)); HUD.vhsTc.textContent = 'TAPE -00:00:' + String(Math.ceil(tc)).padStart(2, '0') + '.' + String(Math.floor((tc % 1) * 30)).padStart(2, '0');
  if (k >= 1) { S.rw = null; P.ground = P.pos.y <= 0.02; if (P.ground) P.pos.y = 0; HUD.vhs.classList.remove('on'); if (!(PLANE && PLANE.glitch)) grade.uniforms.uGlitch.value = 0; S.inv = Math.max(S.inv, 0.25); }
}
// Healing: in your own time stop, shoot the cube's small cubes. Each face of a small cube you hit (on the outside of the big cube)
// stays lit (the glow it has when hit); light all nine of one side of the big cube and it gives you BAL.healAmt back, then that side
// goes dark again. When your stop ends whatever is lit goes out. (js/cubeboss.js is not touched: this only keeps its own hit glow up.)
const LIT = { on: new Map(), fade: 0, flashT: 0, face: '' };
const _rq = new THREE.Quaternion(), _ln = new V3(), _ax = new V3(), _pq = new THREE.Quaternion();
const AX = [['x', 0], ['y', 1], ['z', 2]];
// the big cube's sides as they stand now, from where its small cubes are: the normal of each axis and the spacing of the cubes
const FN = [new V3(), new V3(), new V3()], FSP = [2, 2, 2];
function litFrame() {
  for (let k = 0; k < 3; k++) { const pl = new V3(), mi = new V3(); let a = 0, b = 0; for (const c of BS.cubes) { const h = Math.round(c.home.getComponent(k)); if (h > 0) { pl.add(c.pos); a++; } else if (h < 0) { mi.add(c.pos); b++; } }
    if (a && b) { FN[k].copy(pl.divideScalar(a)).sub(mi.divideScalar(b)); FSP[k] = FN[k].length() / 2; FN[k].normalize(); } }
}
function litFaceOf(c, p) {   // which outside face of this small cube the point p is on: 'x+', 'y-', ...
  litFrame(); let best = '', bd = 0.25;
  for (const [a, k] of AX) { const h = Math.round(c.home.getComponent(k)); if (!h) continue; _ln.copy(FN[k]).multiplyScalar(h); const d = _ln.dot(_ax.copy(p).sub(c.pos).normalize()); if (d > bd) { bd = d; best = a + (h > 0 ? '+' : '-'); } }
  return best;
}
function litHit(idx, p) {
  const c = BS.cubes[idx]; if (!c || !c.pos) return; const f = litFaceOf(c, p); if (!f) return;
  const key = f + ':' + idx; if (LIT.on.has(key)) return; LIT.on.set(key, { idx, f, t: 0 }); SND.ping(p, false);
  const n = [...LIT.on.values()].filter((v) => v.f === f).length;
  if (n >= 9) {   // a whole side lit: health back
    S.hp = Math.min(BAL.playerHP, S.hp + BAL.healAmt); LIT.face = f; LIT.flashT = 1; SND.tsOff(); showSub('+' + BAL.healAmt, 1.2);
    setTimeout(() => { for (const [k, v] of LIT.on) if (v.f === f) LIT.on.delete(k); LIT.face = ''; }, 600);
  }
}
function litBest() { const cnt = {}; for (const v of LIT.on.values()) cnt[v.f] = (cnt[v.f] || 0) + 1; return Math.max(0, ...Object.values(cnt)); }
function litTick(dt) {
  if (!(S.ts > 0) && LIT.on.size) LIT.fade += dt * 2.5; else if (S.ts > 0) LIT.fade = 0;
  if (LIT.fade >= 1) { LIT.on.clear(); LIT.fade = 0; }
  LIT.flashT = Math.max(0, LIT.flashT - dt * 1.6);
  // a lit small cube keeps the glow it has when it is hit (the cube's own; nothing drawn over it), brighter as its side fills
  for (const v of LIT.on.values()) { const c = BS.cubes[v.idx]; if (!c) continue; v.t += dt; const big = LIT.face === v.f ? LIT.flashT : 0; c.heat = Math.max(c.heat, (0.55 + 0.45 * Math.max(0, 1 - v.t * 4) + big * 0.45) * (1 - LIT.fade)); }
  // the count while your stop runs
  const show = S.ts > 0 && !PLANE && S.mode === 'fight'; HUD.lit.style.opacity = show ? '1' : '0';
  if (show) { const t = `HEAL ${litBest()} / 9 <small>light one whole side of it</small>`; if (HUD.lit.innerHTML !== t) HUD.lit.innerHTML = t; }
}
function swapTo(slot) { if (slot === 1 && !hasWatch()) return; if (slot === S.slot && S.swap < 0) return; if (PG.reloading || S.heal >= 0) return; PG.fireUp(); PG.aimUp(); S.swapTo = slot; S.swap = 0; SND.swap(); }


// Q: a bubble of light around you that takes the next hit whole. A sphere around your body (seen whole from behind in third person,
// as a rim of light round the edges of the screen in first person), with motes drifting on it; it bursts when it is hit.
const SHB = (() => {
  const U = { uT: { value: 0 }, uK: { value: 0 }, uB: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN, vV, vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float uT, uK, uB; varying vec3 vN, vV, vP; void main(){
      #include <logdepthbuf_fragment>
      vec3 v = normalize(vV); float f = 1.0 - abs(dot(normalize(vN), v)); f = pow(f, 2.5);
      // a faint hexagonal weave, drifting
      vec2 q = vec2(atan(vP.z, vP.x) * 3.0, vP.y * 5.0) + vec2(uT * 0.15, 0.0); vec2 h = abs(fract(q * vec2(1.0, 0.577) + vec2(0.5 * floor(q.y * 0.577), 0.0)) - 0.5);
      float edge = smoothstep(0.42, 0.5, max(h.x, h.y));
      float a = uK * (0.05 + 0.55 * f + 0.10 * edge * (0.5 + f)) * (0.85 + 0.15 * sin(uT * 3.0 + vP.y * 4.0)) * (1.0 - uB);
      gl_FragColor = vec4(vec3(0.45, 0.75, 1.5) * a + vec3(1.2, 1.4, 1.8) * uB * (1.0 - uB) * 0.6 * f, a); }` });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat); ball.frustumCulled = false; ball.renderOrder = 5;
  const N = 160, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const u = Math.random() * 2 - 1, t = Math.random() * TAU, r = Math.sqrt(1 - u * u); pos[i * 3] = r * Math.cos(t); pos[i * 3 + 1] = u; pos[i * 3 + 2] = r * Math.sin(t); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(0.5, 0.8, 1.6), size: 0.035, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const g = new THREE.Group(); g.add(ball); g.add(motes); g.visible = false; scene.add(g);
  const rim = el('fbShieldRim');
  return { g, U, motes, rim };
})();
function raiseShield() {
  if (S.shield || (S.shieldCD || 0) > 0 || S.dead >= 0 || S.mode !== 'fight' || S.bossTS > 0) return;
  S.shield = true; S.shieldK = Math.max(S.shieldK || 0, 0.01); S.shieldBrk = 0; SND.ping(chest(), false); SPK.emit(chest(), 12, 2);
}
function breakShield() {
  S.shield = false; S.shieldCD = BAL.shieldCD; S.shieldBrk = 1; S.inv = Math.max(S.inv, 0.5); S.shake = Math.max(S.shake, 0.5);
  const c = chest(); SPK.emit(c, 40, 7); SND.ping(c, true); hitmark(true);
}
function fpShieldTick(dt, t) {
  S.shieldK = lerp(S.shieldK || 0, S.shield ? 1 : 0, 1 - Math.exp(-dt * (S.shield ? 10 : 20)));
  S.shieldBrk = Math.max(0, (S.shieldBrk || 0) - dt * 3);
  const k = S.shieldK, br = S.shieldBrk, on = k > 0.01 || br > 0;
  SHB.g.visible = on; SHB.rim.style.opacity = on ? ((S.shield ? k : 0) * 0.9 + br * 0.8) * (1 - TP.k) : 0;
  if (!on) return;
  SHB.g.position.set(P.pos.x, P.pos.y + 0.95, P.pos.z); SHB.g.scale.set(1.05, 1.2, 1.05).multiplyScalar((0.8 + 0.2 * k) * (1 + 0.5 * (1 - br) * (br > 0 ? 1 : 0)));
  SHB.g.rotation.y = t * 0.3;
  SHB.U.uT.value = t; SHB.U.uK.value = Math.max(k, br); SHB.U.uB.value = S.shield ? 0 : 1 - br;
  SHB.motes.material.opacity = 0.8 * k;
}

/* ================= third person (F) ================= */
// The fight is first person; F turns the view round to look at yourself from behind the shoulder (the user's one exception), and F again
// goes back. Your body is only drawn then: a dark armoured figure with the machine gun, walking, jumping and guarding as you do.
const TP = { on: false, dist: 5.5, side: 0.8, up: 0.8, k: 0 };   // (pulled further back: the user asked)
// Your body: plated armour over a dark suit (helmet with a visor slit and a fin, a power pack on the back with an aerial, a belt with
// pouches and cloth flaps, knee and elbow guards, boots that roll heel to toe), the machine gun held in both hands. It is all boxes.
const ME = (() => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const body = new THREE.Group(); g.add(body);   // the whole figure: it tips for a lean, the double jump's tuck or a fall, over where you stand
  const armor = new THREE.MeshStandardMaterial({ color: 0x6a6e78, metalness: 0.6, roughness: 0.4, envMap: env, envMapIntensity: 0.9 });
  const plate = new THREE.MeshStandardMaterial({ color: 0x50545d, metalness: 0.75, roughness: 0.32, envMap: env, envMapIntensity: 1.0 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x34363c, metalness: 0.1, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2024, metalness: 0.4, roughness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x3a1210, metalness: 0.5, roughness: 0.5, emissive: new THREE.Color(0.5, 0.06, 0.03), emissiveIntensity: 0.6 });
  const visor = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.12) });
  const gunM = new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: 0.85, roughness: 0.35, envMap: env, envMapIntensity: 0.7 });
  const box = (w, h, d, m, x, y, z, par, rx) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); if (rx) o.rotation.x = rx; o.castShadow = true; par.add(o); return o; };
  const pivot = (x, y, z, par) => { const o = new THREE.Group(); o.position.set(x, y, z); par.add(o); return o; };
  // pelvis: belt, buckle, pouches, a cloth flap before and behind (they swing)
  const hips = pivot(0, 0.95, 0, body);
  box(0.34, 0.17, 0.21, cloth, 0, 0, 0, hips); box(0.38, 0.06, 0.24, dark, 0, 0.06, 0, hips); box(0.07, 0.045, 0.02, trim, 0, 0.06, -0.125, hips);
  for (const s of [-1, 1]) { box(0.06, 0.1, 0.1, dark, s * 0.205, 0.0, 0.01, hips); box(0.08, 0.08, 0.05, cloth, s * 0.1, 0.0, 0.135, hips); }
  const flapF = pivot(0, 0.03, -0.112, hips), flapB = pivot(0, 0.03, 0.112, hips);
  box(0.15, 0.24, 0.02, cloth, 0, -0.12, 0, flapF); box(0.2, 0.26, 0.02, cloth, 0, -0.13, 0, flapB); box(0.15, 0.03, 0.025, trim, 0, -0.235, 0, flapF);
  // torso: suit, the stomach in three bands, the breastplate, collar, the pack and its aerial
  const chest = pivot(0, 0.08, 0, hips);
  box(0.34, 0.26, 0.21, cloth, 0, 0.13, 0, chest);
  for (let i = 0; i < 3; i++) box(0.24 - i * 0.02 + 0.04, 0.055, 0.03, armor, 0, 0.05 + i * 0.075, -0.112, chest, -0.08);
  box(0.46, 0.3, 0.27, armor, 0, 0.43, 0, chest); box(0.32, 0.15, 0.04, plate, 0, 0.47, -0.145, chest, 0.12); box(0.46, 0.05, 0.285, trim, 0, 0.285, 0, chest);
  box(0.3, 0.07, 0.24, dark, 0, 0.6, 0.01, chest);
  const pack = pivot(0, 0.42, 0.15, chest);
  box(0.32, 0.34, 0.12, dark, 0, 0, 0.05, pack); box(0.26, 0.06, 0.13, plate, 0, 0.15, 0.05, pack);
  for (const s of [-1, 1]) { box(0.04, 0.2, 0.015, trim, s * 0.08, -0.02, 0.115, pack); box(0.06, 0.06, 0.06, plate, s * 0.13, -0.16, 0.06, pack); }
  const aer = pivot(0.11, 0.17, 0.08, pack); box(0.014, 0.34, 0.014, dark, 0, 0.17, 0, aer); box(0.026, 0.026, 0.026, visor, 0, 0.34, 0, aer);
  // head: helmet, brow, visor slit, cheek guards, jaw, a fin
  const neck = pivot(0, 0.62, 0, chest);
  box(0.12, 0.08, 0.12, cloth, 0, 0.02, 0, neck);
  const head = pivot(0, 0.14, 0, neck);
  box(0.22, 0.24, 0.25, armor, 0, 0, 0, head); box(0.24, 0.075, 0.27, plate, 0, 0.1, -0.005, head);
  box(0.18, 0.035, 0.02, visor, 0, 0.02, -0.128, head); box(0.14, 0.06, 0.04, dark, 0, -0.085, -0.115, head);
  for (const s of [-1, 1]) box(0.03, 0.13, 0.13, plate, s * 0.122, -0.035, -0.05, head);
  box(0.03, 0.06, 0.2, trim, 0, 0.165, 0.02, head);
  // legs: thigh with a plate, knee guard, shin with a greave, a boot from the ankle (heel to toe)
  const leg = (x) => {
    const top = pivot(x, -0.04, 0, hips);
    box(0.15, 0.44, 0.15, cloth, 0, -0.22, 0, top); box(0.13, 0.22, 0.04, plate, 0, -0.18, -0.08, top);
    const mid = pivot(0, -0.44, 0, top);
    box(0.13, 0.12, 0.07, plate, 0, -0.01, -0.07, mid); box(0.13, 0.4, 0.13, armor, 0, -0.2, 0, mid); box(0.135, 0.2, 0.04, plate, 0, -0.17, -0.07, mid);
    const ank = pivot(0, -0.4, 0, mid);
    box(0.14, 0.09, 0.2, dark, 0, -0.035, -0.035, ank); box(0.13, 0.055, 0.08, dark, 0, -0.052, -0.17, ank); box(0.142, 0.02, 0.27, plate, 0, -0.07, -0.07, ank);
    return { top, mid, ank };
  };
  const legL = leg(-0.11), legR = leg(0.11);
  // arms: pauldron (rides with the arm part way), upper arm, elbow guard, gauntlet and cuff, a hand
  const arm = (s) => {
    const pau = pivot(s * 0.31, 0.54, 0, chest); box(0.17, 0.12, 0.22, armor, 0, 0, 0, pau); box(0.18, 0.03, 0.23, trim, 0, -0.06, 0, pau);
    const top = pivot(s * 0.3, 0.49, 0, chest);
    box(0.11, 0.29, 0.11, cloth, 0, -0.145, 0, top);
    const mid = pivot(0, -0.29, 0, top);
    box(0.09, 0.07, 0.07, plate, 0, 0, 0.055, mid); box(0.105, 0.27, 0.105, armor, 0, -0.14, 0, mid); box(0.12, 0.08, 0.12, plate, 0, -0.22, 0, mid); box(0.08, 0.09, 0.1, dark, 0, -0.31, 0, mid);
    return { top, mid, pau };
  };
  const armL = arm(-1), armR = arm(1);
  // the gun in the right hand (body, barrel and shroud, sight, magazine, stock, a red tip); kept pointing where you look
  const gun = pivot(0, -0.31, 0, armR.mid);
  const gunB = pivot(0, 0, 0, gun);
  box(0.09, 0.12, 0.6, gunM, 0, -0.01, -0.17, gunB); box(0.05, 0.05, 0.4, gunM, 0, 0.0, -0.66, gunB); box(0.075, 0.075, 0.22, plate, 0, 0.0, -0.55, gunB);
  box(0.04, 0.05, 0.1, gunM, 0, 0.09, -0.12, gunB); box(0.02, 0.02, 0.02, visor, 0, 0.12, -0.09, gunB);
  box(0.06, 0.16, 0.08, gunM, 0, -0.12, 0.02, gunB); box(0.055, 0.18, 0.1, dark, 0, -0.14, -0.26, gunB, 0.2); box(0.07, 0.1, 0.24, gunM, 0, -0.02, 0.22, gunB);
  box(0.03, 0.03, 0.03, visor, 0, 0.0, -0.87, gunB);
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.85, 1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  shield.rotation.x = Math.PI / 2; shield.position.set(0, 0.32, -0.45); chest.add(shield); shield.visible = false;
  return { g, body, hips, chest, neck, head, legL, legR, armL, armR, gun, gunB, pack, aer, flapF, flapB, shield,
    ph: 0, k: {}, air: 0, land: 0, wasG: true, vy: 0, djT: -1, dj: false, fireT: 0, vx: 0, vz: 0, ax: 0, az: 0, idle: 0, lastStep: 0 };
})();
// How you move, read off your speed and where you look: a walk becomes a run (longer strides, more knee, the body leaning in and bobbing
// twice a stride, the arms bringing the gun across the chest to run), strafing turns the hips and legs toward the way you go while the
// chest and gun keep facing your aim, going back runs the stride backwards; a jump tucks the legs, the double jump tucks them tighter (no roll),
// landing sinks you into the knees, firing kicks the arms, the dash leans you into it; standing still you breathe and shift your weight.
function meTick(dt) {
  const show = TP.k > 0.02 && S.mode !== 'intro' && S.mode !== 'title'; ME.g.visible = show; if (!show || dt <= 0) return;
  const M = ME, K = M.k, sm = (n, v, r) => (K[n] = K[n] == null ? v : K[n] + (v - K[n]) * (1 - Math.exp(-r * dt)));
  dt = Math.min(dt, 0.05);
  M.g.position.set(P.pos.x, P.pos.y, P.pos.z); M.g.rotation.y = P.yaw + (window.__meYaw || 0);
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), f = -sy * P.vel.x - cy * P.vel.z, s = cy * P.vel.x - sy * P.vel.z;
  const hs = Math.hypot(f, s), mv = clamp(hs / 1.2, 0, 1), run = clamp((hs - WALK) / (RUN - WALK), 0, 1), dead = S.dead >= 0;
  // acceleration (smoothed), for the lean and the things that swing
  const ax = (P.vel.x - M.vx) / dt, az = (P.vel.z - M.vz) / dt; M.vx = P.vel.x; M.vz = P.vel.z;
  M.ax += (clamp(ax, -40, 40) - M.ax) * (1 - Math.exp(-8 * dt)); M.az += (clamp(az, -40, 40) - M.az) * (1 - Math.exp(-8 * dt));
  const af = -sy * M.ax - cy * M.az, as = cy * M.ax - sy * M.az;
  // legs face the way you go (within 60 degrees of the aim); going backwards they face forward and step back
  let ang = hs > 0.4 ? Math.atan2(s, f) : 0, dir = 1; if (Math.abs(ang) > Math.PI / 2 + 0.2) { ang -= Math.PI * Math.sign(ang); dir = -1; }
  ang = sm('ang', clamp(ang, -1.05, 1.05) * mv, 8);
  // the stride: the phase goes on by distance (strides lengthen as you speed up)
  const stride = 1.15 + 0.85 * run;
  if (P.ground) M.ph += dir * hs * dt / stride * Math.PI; else M.ph += dt * 2 * dir * mv;
  const ph = M.ph, sw = sm('sw', mv * (0.32 + 0.42 * run), 6), w = sm('mv', mv, 6);
  // landing and air
  const ground = P.ground && !dead;
  if (!M.wasG && P.ground) { M.land = clamp(-M.vy / 9, 0.25, 1); if (M.vy < -4) DUST.emit(new V3(P.pos.x, 0.08, P.pos.z), 10, 2.2); }
  M.wasG = P.ground; M.vy = P.vel.y;
  M.land = Math.max(0, M.land - dt * 3.2);
  const air = sm('air', ground ? 0 : 1, ground ? 14 : 7), rise = clamp(P.vel.y / JUMP, -1, 1);
  if (S.dj && !M.dj) M.djT = 0; M.dj = !!S.dj;
  let flip = 0; if (M.djT >= 0) { M.djT += dt; const u = clamp(M.djT / 0.5, 0, 1); flip = 0;   /* no roll (the user's call): the double jump only tucks the legs */ if (u >= 1 || P.ground) M.djT = -1, flip = 0; }
  const tuck = M.djT >= 0 ? Math.sin(clamp(M.djT / 0.5, 0, 1) * Math.PI) : 0;
  // footfalls: a puff of dust where a foot comes down when you run
  const step = Math.floor((ph + Math.PI / 2) / Math.PI); if (ground && step !== M.lastStep && run > 0.4) { const side = (step & 1) ? -1 : 1; DUST.emit(new V3(P.pos.x + cy * 0.11 * side, 0.05, P.pos.z - sy * 0.11 * side), 3, 0.9); } M.lastStep = step;
  // ---- legs (each half a stride apart): the thigh swings, the knee folds as the leg comes through, the foot lands heel first and rolls off the toe
  const legPose = (L, p, side) => {
    const a = Math.sin(p) * sw, swing = Math.max(0, Math.cos(p) * dir);   // the leg is coming forward (in the air) while swing > 0
    let th = a, kn = -(0.08 + (0.45 + 0.95 * run) * swing * swing) * w - 0.05, an = 0;
    // feet flat under you on the ground, heel strike out front, toe off behind
    an = -(th + kn) * (1 - swing) * 0.9 + (a > 0 ? -0.15 : 0.35) * sw * (1 - swing) + 0.25 * swing * w;
    // in the air: knees up, one leg ahead, the double jump tucks both right in
    th = lerp(th, (side > 0 ? 0.55 : 0.15) + 0.35 * tuck, air) + rise * 0.1 * air; kn = lerp(kn, -(side > 0 ? 0.9 : 0.5) - 0.9 * tuck, air); an = lerp(an, 0.35, air);
    // landing: sink into both knees
    th += 0.6 * M.land; kn -= 1.1 * M.land; an += 0.5 * M.land;
    L.top.rotation.set(th, 0, side * (0.04 + 0.04 * w)); L.mid.rotation.x = kn; L.ank.rotation.x = an;
  };
  // ---- the body
  const bob = ground ? (-Math.cos(2 * ph) * (0.025 + 0.045 * run) - 0.02 * run) * w : 0;
  const breath = Math.sin(performance.now() * 0.0018), idle = 1 - w;
  const shift = Math.sin(performance.now() * 0.0004) * idle;   // standing: weight from one foot to the other now and then
  const dash = S.dodge >= 0 ? Math.sin(clamp(S.dodge / DODGE.dur, 0, 1) * Math.PI) : 0;
  const lean = sm('lean', clamp(af * 0.012, -0.25, 0.3) + 0.2 * run + 0.06 * w + 0.35 * dash, 7), side = sm('side', clamp(-as * 0.01, -0.2, 0.2) - 0.08 * clamp(s / RUN, -1, 1), 7);
  M.body.rotation.set(flip + (dead ? -1.25 * clamp(S.dead / 0.6, 0, 1) : 0), 0, side * 0.6);
  M.body.position.set(0, dead ? -0.45 * clamp(S.dead / 0.6, 0, 1) : 0, 0);
  M.hips.position.set(0.025 * shift, 0.95 + bob - 0.2 * M.land - 0.05 * tuck + 0.008 * breath * idle - 0.02 * Math.abs(shift), 0);
  M.hips.rotation.set(-lean * 0.35, -ang + Math.sin(ph) * 0.12 * sw * dir, Math.cos(ph) * 0.05 * w + 0.04 * shift);
  legPose(M.legL, ph, -1); legPose(M.legR, ph + Math.PI, 1);
  if (idle > 0.5 && ground) { M.legL.top.rotation.x += 0.06 * Math.max(0, shift); M.legL.mid.rotation.x -= 0.12 * Math.max(0, shift); M.legR.top.rotation.x += 0.06 * Math.max(0, -shift); M.legR.mid.rotation.x -= 0.12 * Math.max(0, -shift); }
  // chest: the counter-twist, lean, breathing, a flinch when hit, the kick of a shot
  M.fireT = Math.max(0, M.fireT - dt * 9); const kick = M.fireT, hurt = clamp(S.hurtT || 0, 0, 1);
  M.chest.rotation.set(-lean * 0.75 + 0.015 * breath * idle - 0.06 * kick + 0.25 * hurt * Math.sin((1 - hurt) * 9) * hurt - 0.25 * tuck, ang - Math.sin(ph) * 0.2 * sw * dir, -Math.cos(ph) * 0.06 * w - 0.03 * shift);
  // head: looks where you look, steadied against the bob and the lean
  const pt = clamp(P.pitch, -0.9, 0.9);
  M.neck.rotation.set(pt * 0.55 + lean * 0.8 - bob * 0.6, 0, -side * 0.4); M.head.rotation.set(pt * 0.25, 0, 0);
  // arms: the gun up at your look; running (you cannot fire then) it comes down across the chest and the arms pump with the stride
  const port = sm('port', run > 0.5 && P.ground && !(PG && PG.ads > 0.5) ? 1 : 0, 6), heal = S.heal >= 0 ? Math.sin(clamp(S.heal / BAL.healTime, 0, 1) * Math.PI) : 0;
  const pump = Math.sin(ph) * 0.12 * w;
  const aim = pt + 0.05;
  M.armR.top.rotation.set(lerp(0.72 + aim * 0.8, 0.35, port) + pump * (0.5 + port) - kick * 0.12 + 0.25 * tuck, lerp(0.3, 0.1, port), lerp(-0.08, -0.2, port));
  M.armR.mid.rotation.set(lerp(1.42, 1.5, port) + kick * 0.15, 0, 0);
  M.armL.top.rotation.set(lerp(lerp(1.1 + aim * 0.8, 0.6, port), 1.65, heal) - pump * (0.5 + port) - kick * 0.1 + 0.25 * tuck, lerp(lerp(-0.55, -0.7, port), 0.9, heal), lerp(lerp(0.0, 0.1, port), 0.2, heal));
  M.armL.mid.rotation.set(lerp(lerp(0.6, 1.3, port), 1.9, heal), 0, 0);
  M.armL.pau.rotation.x = M.armL.top.rotation.x * 0.28; M.armR.pau.rotation.x = M.armR.top.rotation.x * 0.28;
  // the gun's pitch: whatever the arm chain did, it points along your look (or across you when running), swaying a little behind
  const chain = M.body.rotation.x + M.hips.rotation.x + M.chest.rotation.x + M.armR.top.rotation.x + M.armR.mid.rotation.x;
  M.gun.rotation.set(sm('gp', lerp(aim + 0.06, -0.35, port) + kick * 0.18, 14) - chain + M.body.rotation.x, lerp(-0.05, 0.9, port), lerp(0, -0.5, port));
  M.gunB.position.z = kick * 0.05;
  // the things that hang and swing: the flaps and the aerial lag behind how you move
  const fl = sm('fl', clamp(af * 0.02, -0.5, 0.5) + 0.35 * run, 5), sv = sm('sv', clamp(P.vel.y * 0.05, -0.4, 0.4), 6);
  M.flapF.rotation.x = -Math.max(0, M.legL.top.rotation.x, M.legR.top.rotation.x) * 0.7 - 0.15 * fl - sv * 0.6;
  M.flapB.rotation.x = Math.max(0, -Math.min(M.legL.top.rotation.x, M.legR.top.rotation.x)) * 0.5 + 0.35 * fl + sv * 0.6;
  M.aer.rotation.set(sm('ax', 0.3 * fl + 0.12 * Math.cos(2 * ph) * w - sv, 9), 0, sm('az', -side * 1.2, 9));
  M.shield.visible = false;
}
function toggleTP() { if (S.mode === 'intro' || S.mode === 'title') return; TP.on = !TP.on; }

/* ================= being hurt, healing, dying ================= */
function damage(n, from, inv) {
  if (S.dead >= 0 || S.mode !== 'fight' || S.inv > 0 || S.rw) return;   // (nothing touches you while you rewind: E)
  if (window.SCF_INFHP && window.SCF_INFHP()) return;   // Admin settings: Unlimited health
  if (S.shield) { breakShield(); return; }   // Q: the shield takes this hit whole, from wherever it comes
  if (S.bossTS > 0) inv = 0.25;   // held in its time stop: every hit lands in full (no cap, the user's call)
  S.hp -= n; S.hurtT = 1; S.inv = inv == null ? 0.6 : inv; S.shake = Math.max(S.shake, 1.0); SND.hurt();
  if (S.hp <= 0) { S.hp = 0; S.dead = 0; S.mode = 'dead'; showMsg('<span style="color:#b8201a;letter-spacing:.5em">YOU DIED</span>', '', 3.2); }
}
function heal() { if (S.heals <= 0 || S.heal >= 0 || S.hp >= BAL.playerHP || S.dead >= 0 || S.reload >= 0 || S.swap >= 0) return; S.heal = 0; S.heals--; S.healed = false; }
// a rewind cut short (dragged into a plane, out of one, a restart): its tape effect goes with it
function rwCancel() { if (S.rw) { P.vel.set(0, 0, 0); } S.rw = null; HUD.vhs.classList.remove('on'); if (!(PLANE && PLANE.glitch)) grade.uniforms.uGlitch.value = 0; }
function resetFight() {
  deathClear(); mirrorEnd(); S.hist = []; rwCancel(); S.recallCD = 0; S.blinkCD = 0; S.blinkN = BLINKP.max; S.shield = false; S.shieldCD = 0; S.shieldK = 0; S.shieldBrk = 0; S.dj = false;
  clearHazards(); clearAnchors();
  if (PLANE) { try { PLANE.exit && PLANE.exit(); } catch (e) {} scene.remove(PLANE.root); PLANE = null; scene.background = S.saved.bg; scene.fog = S.saved.fog; camera.far = FAR0; camera.updateProjectionMatrix(); arena.root.visible = true; }
  bossVisible(true); BS.reset(); BS.core.visible = true; coreHalo.visible = true; HUD.anch.style.opacity = '0'; grade.uniforms.uTear.value = 0; grade.uniforms.uGlitch.value = 0; S.trans = null;
  blinkCancel(); Object.assign(B, { mirrorUsed: false, regenDue: false, regenDone: false, giantCD: 20, cloneUsed: false, hp: BAL.bossHP, hpShown: BAL.bossHP, phase: 1, state: 'fight', t: 0, next: 3.5, last: '', blinkCD: 14, droneCD: 12, dragCD: 0, planes: 0, stagger: 0, burst: false, loose: false, flashT: 0, said: false, said2: false, flare: 0 });
  BS.core.visible = true; coreHalo.visible = true;   // (again: blinkCancel above ran while it was still 'dead' and hid its core)
  for (const te of WINGS) { te.mode = 'idle'; te.t = 0; te.glow.visible = false; te.live = true; }
  Object.assign(S, { hp: BAL.playerHP, hpShown: BAL.playerHP, heals: BAL.heals, heal: -1, inv: 0, dead: -1, mode: 'fight', ts: 0, tsCD: 0, mag: MAG, reload: -1, slideLock: false, plane: null, end: -1, draw: 0, dodge: -1, dodgeCD: 0, bossTS: 0, bossDmg: 0 }); PG.reset();
  AU.setMuffle(false);
  P.pos.set(SPAWN.x, 0, SPAWN.z); P.yaw = 0; P.pitch = 0.05; P.vel.set(0, 0, 0); P.ground = true; B.yaw = 0;
  HUD.boss.style.opacity = '1'; showSub('', 0.1); SND.roar(headW(), false); AU.musicBattle(1);
}

/* ================= the entrance ================= */
// You stand before it; your eyes are drawn up to its head (closer, as if you lean in to look), it wakes eye by eye, the head lifts,
// the light runs down its neck to the core, which catches; the wings unfold; it roars. Then you are free.
// after a win, E: everything as new, and the entrance again (the close-up on it waking)
function rematch() {
  resetFight();
  B.state = 'dormant'; B.t = 0; B.next = 999; S.coreLit = false; S.roared = false; S.named = false; S.introAim = null; HUD.boss.style.opacity = '0'; showSub('', 0.1);
  startIntro();
}
function startIntro() {
  S.mode = 'intro'; S.intro = 0; TP.on = false; HUD.title.style.display = 'none'; AU.musicIntro();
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
  if (S.bossTS > 0) { if (e.button === 0 && S.slot === 1 && !paused()) useTimeStop(); return; }   // held in its time stop: only your own time stop (the watch in hand)
  if (e.button === 2) { if (!paused() && S.mode === 'fight') blinkTo(); return; }   // right button: the blink (no aiming down the sights in this fight)
  if (e.button !== 0 || paused() || !locked() || S.mode !== 'fight') return;
  if (S.slot === 0) PG.fireDown(); else useTimeStop();
});
HUD.title.addEventListener('mousedown', () => { start(); try { canvas.requestPointerLock(); } catch (e) {} });
addEventListener('mouseup', (e) => { dragging = false; if (e.button === 0) PG.fireUp(); if (e.button === 2) PG.aimUp(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (paused()) return;
  if (S.mode === 'intro' || S.mode === 'title') return; if (!locked() && !dragging) return;
  const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1) / PG.zoom;   // slower look while aiming
  if (S.bossTS > 0) return;
  const inv = MIRROR.t >= 0 ? -1 : 1;   // mirror space: the mouse turns the other way, both across and up and down
  P.yaw -= (e.movementX || 0) * sk * inv; P.pitch = clamp(P.pitch - (e.movementY || 0) * sk * inv, -1.5, 1.5);
});
let wheelT = 0;
addEventListener('wheel', (e) => { if (paused() || S.mode !== 'fight' || S.bossTS > 0 || Math.abs(e.deltaY) < 1) return; const now = performance.now(); if (now - wheelT < 180) return; wheelT = now; swapTo(1 - (S.swap >= 0 ? S.swapTo : S.slot)); }, { passive: true });
addEventListener('keydown', (e) => {
  keys[e.code] = true; AU.init(); if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { S.jumpBuf = 0.15; if (!P.ground && !(S.bossTS > 0)) S.djReq = true; } }
  if (paused() || e.repeat) return;
  if (S.mode === 'fight' && S.bossTS > 0 && e.code === 'KeyR' && !e.repeat) useTimeStop();   // the one thing you can do while it holds you
  if (S.mode === 'fight' && !(S.bossTS > 0)) { if (e.code === 'Digit1') swapTo(0); if (e.code === 'KeyR' && !e.repeat) useTimeStop(); if (e.code === 'KeyQ' && !e.repeat) raiseShield(); if (e.code === 'KeyE' && !e.repeat) recall(); if (e.code === 'KeyF' && !e.repeat) toggleTP(); }   // R: the time stop at once, the gun stays in your hands
  if (S.mode === 'victory' && e.code === 'KeyE' && B.said2 && !B.ending) { rematch(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; PG.fireUp(); PG.aimUp(); });
if (window.SCF_G) window.SCF_G.setPages(() => [{ t: 'The Kernel', html: '<p>A cube of red light in a black frame. It comes apart to strike, and what it keeps inside shows.</p><p><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to move, <kbd>Shift</kbd> to sprint, <kbd>Space</kbd> to jump (shockwaves and floor sweeps can be jumped).</p><p>Hold left click to fire the machine gun (it never runs dry). Shut, only its shell can be hit, for little. When it comes apart to attack, shoot the core between the cubes.</p><p><kbd>R</kbd>: time stop at once (even while its own time stop holds you: yours takes it over) (or switch to the watch with the mouse wheel and left click): everything but you stands still for 5 s; then 15 s to recharge, counted from when it ends.</p><p>Right click to blink to where you are looking on the floor (up to 20 m; up to 3 held, one back every 3 s). <kbd>E</kbd> to go back to where you were 3 s ago, untouchable on the way (every 7 s; your health stays as it is). <kbd>F</kbd> to look at yourself from behind (third person), <kbd>F</kbd> again for first person. <kbd>Q</kbd>: a shield around you that takes the next hit whole, from any side (it stays up until something hits it; then 8 s to raise it again). Press <kbd>Space</kbd> again in the air for a second jump. To heal: in your time stop, shoot the small cubes until one whole side of it is lit pale blue (+45).</p><p>Red X on the floor: two laser beams about to sweep; jump them or dodge through. Red rings: a cube or a spike about to land. A cube sweeping the floor drags a beam: jump it. Dragged into another plane: break the seven anchors to get back (look up: three float high in the sky), and its core is left open.</p>' }]);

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
    _rdtB = rdt; bossTick(wdt, rdt);
    for (const te of WINGS) if (te.g.visible) tentTick(te, wdt);
    S.xFreeze = Math.max(0, (S.xFreeze || 0) - wdt); for (const x of XL) { xTick(x, S.xFreeze > 0 ? 0 : wdt); x.arms.forEach((A) => A.core.material.color.setRGB(...(S.xFreeze > 0 ? [1.2, 1.6, 2.4] : [2.4, 0.6, 0.3]))); } for (let i = XL.length - 1; i >= 0; i--) if (XL[i].gone) XL.splice(i, 1);
    for (const f of feathers) featherTick(f, wdt); for (let i = feathers.length - 1; i >= 0; i--) if (feathers[i].gone) feathers.splice(i, 1);
    for (const d of decals) decalTick(d, wdt); for (let i = decals.length - 1; i >= 0; i--) if (decals[i].gone) decals.splice(i, 1);
    for (const w of waves) waveTick(w, wdt); for (let i = waves.length - 1; i >= 0; i--) if (waves[i].gone) waves.splice(i, 1);
    for (const d of drones) droneTick(d, wdt); for (let i = drones.length - 1; i >= 0; i--) if (drones[i].gone) drones.splice(i, 1);
    for (const b of bolts) boltTick(b, wdt); for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].gone) bolts.splice(i, 1);
    litTick(rdt); for (const a of anchors) anchorTick(a, wdt); for (let i = anchors.length - 1; i >= 0; i--) if (anchors[i].gone) anchors.splice(i, 1);
    SPK.tick(wdt); GORE.tick(wdt); DUST.tick(wdt); BLK.tick(rdt);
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
  // third person (F): the camera eased out behind your right shoulder, kept off the floor
  TP.k = lerp(TP.k, TP.on && S.mode !== 'intro' && S.mode !== 'title' ? 1 : 0, 1 - Math.exp(-rdt * 10));
  if (TP.k > 0.001) { camera.updateMatrixWorld(); const bk = new V3(0, 0, 1).applyQuaternion(camera.quaternion), rt = new V3(1, 0, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(bk, TP.dist * TP.k).addScaledVector(rt, TP.side * TP.k); camera.position.y = Math.max(0.3, camera.position.y + TP.up * TP.k); }
  if (VM.pass) VM.pass.enabled = TP.k < 0.5;   // your hands and gun up close only in first person
  mirrorTick(rdt); meTick(rdt); fpShieldTick(rdt, grade.uniforms.uTime.value); eyeTick(rdt);
  camera.updateMatrixWorld();
  if (!pz) vmTick(rdt, grade.uniforms.uTime.value);
  hudTick(rdt);
  composer.render();
}
requestAnimationFrame(frame);
// a handle for testing from the console
window.__bossPos = () => BOSS.position.toArray().map((v) => v.toFixed(1)).join(","); window.__R = renderer; window.__SC = scene; window.__boss = { CLONE, PG, P, S, B, anchors, litHit, LIT, canStand, BAL, BS, WINGS, camera, doAttack, startIntro, resetFight, damage, hurtBoss, enterPlane, exitPlane, startTrans, makeX, featherFall, phase2, TP, ME, MIRROR, get PLANE() { return PLANE; }, skip() { S.intro = INTRO_END - 0.01; } };

// Everything the planes need is made while the loading screen is still up, so being dragged into one mid-fight never stalls: each plane is
// built, then put in the scene for a moment with its own sky, fog and lights (and an anchor), opened (enter), everything in it shown, its
// shaders compiled, its textures uploaded and one frame drawn through the whole post chain; then it is closed (exit) and taken out again.
// The pool is also drawn torn open (its blocks and storm, and the shadows it turns on).
async function warmPlanes() {
  await Promise.all(PLANE_ORDER.map((n) => loadPlane(n)));
  const saved = { bg: scene.background, fog: scene.fog, far: camera.far, near: camera.near }, bossVis = BOSS.visible;
  const probe = new THREE.Group(); for (const [x, y, z] of ANCHOR_SPOTS) { const g = BS.makeAnchor().g; g.position.set(x, y, z); probe.add(g); }   // as many as a plane has: each one has a light, and the number of lights is part of every shader
  const upload = (o) => { for (const m of [].concat(o.material || [])) { for (const k in m) { const v = m[k]; if (v && v.isTexture) renderer.initTexture(v); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) renderer.initTexture(v); } } };
  for (const name of PLANE_ORDER) {
    const pl = PLANES[name]; if (!pl) continue;
    scene.add(pl.root); pl.root.add(probe);
    scene.background = pl.background || new THREE.Color(0); scene.fog = pl.fog || null;
    for (const at of name === 'pool' ? [0, 12] : [0]) {
      try { pl.enter && pl.enter({ at }); pl.tick && pl.tick(0, WT); } catch (e) { console.warn('warm ' + name, e); }
      // as in a real plane: the deck and the boss gone (their lights too, which changes every shader), the plane's lights left as they are
      const shown = []; scene.traverse((o) => { if (!o.visible && !o.isLight) { shown.push(o); o.visible = true; } });
      arena.root.visible = false; bossVisible(false);
      try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (e) { console.warn('warm ' + name, e); }
      try { scene.traverse(upload); composer.render(); } catch (e) { console.warn('warm ' + name, e); }
      for (const o of shown) o.visible = false;
      try { pl.exit && pl.exit(); } catch (e) { console.warn(e); }
      await new Promise((r) => requestAnimationFrame(r));
    }
    pl.root.remove(probe); scene.remove(pl.root);
  }
  arena.root.visible = true; bossVisible(bossVis);
  scene.background = saved.bg; scene.fog = saved.fog; camera.far = saved.far; camera.near = saved.near; camera.updateProjectionMatrix();
  window.SCF_FB_WARM = true;
}
{ const w = warmPlanes().catch((e) => console.warn('plane warm-up', e)); if (window.SCF_LOADING) SCF_LOADING.hold(w); }
