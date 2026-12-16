// The preview page for js/bossarena.js (bossarena_test.html): the arena on its own, set up the way js/finalboss.js sets up its renderer
// (log depth, ACES, bloom), with a free first-person camera. The old boss (js/fb_boss.js, scaled up by ARENA.K) stands in for scale.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildArena, makeEnv, ARENA } from './bossarena.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = ARENA.POST.exposure;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 9000); camera.rotation.order = 'YXZ';
const env = makeEnv(renderer);
const arena = buildArena(scene, env);
let boss = null;
import('./fb_boss.js').then(({ buildBoss }) => {
  const B = buildBoss(scene, env); boss = B.BOSS; boss.scale.setScalar(ARENA.K); if (q.get('noboss')) boss.visible = false;
  boss.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  try { B.M.flesh.emissiveIntensity = 0.9; } catch (e) {}
}).catch((e) => console.warn('no boss', e));

const composer = new EffectComposer(renderer); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), ARENA.POST.bloom.strength, ARENA.POST.bloom.radius, ARENA.POST.bloom.threshold); composer.addPass(bloom);
composer.addPass(new OutputPass());
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// fixed views: [x, y, z, yaw, pitch] (yaw 0 looks along -z)
const VIEWS = [
  [0, 1.62, 27, 0, 0.14],          // 1 where you start: the boss, and the black hole behind it
  [0, 1.62, 27, 0, 0.45],          // 2 looking up past the boss
  [-30, 1.62, 20, -0.5, 0.12],     // 3 off to one side
  [0, 1.62, 27, 0, -0.25],         // 4 down: the mirror
  [260, 1.62, 140, -0.9, 0.1],     // 5 far out: no edge anywhere
  [0, 1.62, 27, 2.6, 0.15],        // 6 turned round: the stars and the stations
  [0, 1.62, 27, 0, 0.14],
  [0, 1.62, 27, 0, 0.14],
];
const P = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 };
function view(i) { const v = VIEWS[i]; P.pos.set(v[0], v[1], v[2]); P.yaw = v[3]; P.pitch = v[4]; }
const q = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
view(+(q.get('v') || 1) - 1);
if (q.get('c')) { const c = q.get('c').split(',').map(Number); P.pos.set(c[0], c[1], c[2]); P.yaw = c[3]; P.pitch = c[4]; }
if (q.get('fov')) { camera.fov = +q.get('fov'); camera.updateProjectionMatrix(); }
let T = +(q.get('t') || 12);
let stage = +(q.get('stage') || 0);

const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (/^Digit[1-8]$/.test(e.code)) view(+e.code.slice(5) - 1);
  if (e.code === 'KeyP') stage = stage ? 0 : 1;
  if (e.code === 'KeyB' && boss) boss.visible = !boss.visible;
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('click', () => canvas.requestPointerLock && canvas.requestPointerLock());
addEventListener('mousemove', (e) => { if (document.pointerLockElement !== canvas) return; P.yaw -= e.movementX * 0.0022; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - e.movementY * 0.0022)); });

let last = performance.now(), frames = 0;
const still = q.get('still');   // (screenshots: time held where it is)
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!still) T += dt;
  const sp = (keys.ShiftLeft ? 30 : 6) * dt, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
  if (keys.KeyW) P.pos.addScaledVector(f, sp); if (keys.KeyS) P.pos.addScaledVector(f, -sp); if (keys.KeyD) P.pos.addScaledVector(r, sp); if (keys.KeyA) P.pos.addScaledVector(r, -sp);
  if (keys.Space) P.pos.y += sp; if (keys.KeyC) P.pos.y -= sp;
  camera.position.copy(P.pos); camera.rotation.set(P.pitch, P.yaw, 0);
  arena.tick(still ? (frames < 2 ? 0.016 : 0) : dt, T, stage);
  composer.render(); frames++; window.__frames = frames;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
