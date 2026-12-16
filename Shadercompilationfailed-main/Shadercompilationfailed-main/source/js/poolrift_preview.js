// Preview of the boss's pool plane (js/bossplane_pool.js) on a page of its own (poolrift.html), for building and testing it without the boss.
// It plays the part of the boss page: its own renderer, a first-person walker that keeps to the plane's canStand(), bloom and a screen
// glitch driven by the plane's glitch(). The real fight (js/finalboss.js) does all of this itself.
//   poolrift.html          the plane from the start: the playroom pool, then the vortex takes it
//   poolrift.html#t=14     start 14 s in (already open)
//   R                      start the timeline over
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildPlane } from './bossplane_pool.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const pickPR = () => Math.min(window.devicePixelRatio || 1, Math.sqrt(2.4e6 / Math.max(1, innerWidth * innerHeight)), 1.5);
renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
canvas.style.display = 'block';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 500);
scene.add(camera);
scene.add(new THREE.HemisphereLight(0x8090a0, 0x101010, 0.15));   // the boss page's own weak light

const plane = buildPlane({ THREE, scene, camera, renderer, time: () => performance.now() / 1000, onEvent: (n) => console.log('[pool plane]', n) });
scene.add(plane.root); scene.background = plane.background; scene.fog = plane.fog;
window.__poolPlane = plane; window.__walker = null;

/* the walker */
const P = { pos: new THREE.Vector3(plane.spawn.x, plane.floorY, plane.spawn.z), vy: 0, yaw: plane.spawn.yaw, pitch: 0, ground: true };
const EYE = 1.62, R = 0.3;
window.__walker = P;   // for testing from the console
const keys = Object.create(null);
addEventListener('keydown', (e) => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); keys[e.code] = true; if (e.code === 'KeyR' && !e.repeat) restart(0); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
canvas.addEventListener('mousedown', () => { canvas.focus(); if (document.pointerLockElement !== canvas) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* no lock */ } } });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1);
  P.yaw -= (e.movementX || 0) * sk; P.pitch = clamp(P.pitch - (e.movementY || 0) * sk, -1.5, 1.5);
});
function step(dt) {
  if (window.SCF_FLY && SCF_FLY(P.pos, P.yaw, P.pitch, dt, null, 9)) { P.vy = 0; P.ground = false; camera.position.set(P.pos.x, P.pos.y + EYE, P.pos.z); camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ'); return; }   // Admin settings: Noclip / Free fly
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const sp = keys.ShiftLeft || keys.ShiftRight ? 9 : 4.2;
  const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
  let dx = (-sn * f + cs * s), dz = (-cs * f - sn * s); const l = Math.hypot(dx, dz); if (l > 0) { dx *= sp * dt / l; dz *= sp * dt / l; }
  // keep to where the plane lets you stand (each axis on its own, so you slide along a wall)
  const ok = (x, z) => plane.canStand(x, z) && plane.canStand(x + R, z) && plane.canStand(x - R, z) && plane.canStand(x, z + R) && plane.canStand(x, z - R);
  if (ok(P.pos.x + dx, P.pos.z)) P.pos.x += dx;
  if (ok(P.pos.x, P.pos.z + dz)) P.pos.z += dz;
  if (P.ground && keys.Space) { P.vy = 4.6; P.ground = false; }
  P.vy -= 13 * dt; P.pos.y += P.vy * dt;
  if (P.pos.y <= plane.floorY) { P.pos.y = plane.floorY; P.vy = 0; P.ground = true; }
  camera.position.set(P.pos.x, P.pos.y + EYE, P.pos.z);
  // a shake while it comes apart
  const g = plane.glitch();
  camera.position.x += (Math.random() - 0.5) * 0.03 * g; camera.position.y += (Math.random() - 0.5) * 0.03 * g;
  camera.rotation.set(P.pitch, P.yaw, (Math.random() - 0.5) * 0.01 * g, 'YXZ');
}

/* the picture: bloom, and a screen glitch from the plane's glitch() */
const pr0 = renderer.getPixelRatio();
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.round(innerWidth * pr0), Math.round(innerHeight * pr0), { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.6, 0.85));
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uG: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uG; varying vec2 vUv;
    float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv; float tt = floor(uTime * 14.0);
      float row = floor(uv.y * 40.0);
      uv.x += step(1.0 - uG * 0.35, h(vec2(row, tt))) * (h(vec2(row, tt + 3.1)) - 0.5) * 0.1 * uG;
      float ca = 0.0008 + 0.006 * uG;
      vec3 c = vec3(texture2D(tDiffuse, uv + vec2(ca, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(ca, 0.0)).b);
      vec2 bc = floor(vUv * vec2(26.0, 15.0));
      float b = step(1.0 - uG * 0.08, h(bc + tt));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, vec3(step(0.1, l) * 0.9), b);
      vec2 q = vUv - 0.5; c *= 1.0 - smoothstep(0.1, 0.65, dot(q, q)) * 0.55;
      c += (h(gl_FragCoord.xy + fract(uTime * 7.3) * 613.0) - 0.5) * 0.035;
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
});
composer.addPass(grade);
addEventListener('resize', () => {
  const pr = pickPR(); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

function restart(at) { P.pos.set(plane.spawn.x, plane.floorY, plane.spawn.z); P.yaw = plane.spawn.yaw; P.pitch = 0; plane.exit(); plane.enter({ at }); }
const m = /t=([\d.]+)/.exec(location.hash);
let started = false;
const go = () => { if (!started) { started = true; restart(m ? parseFloat(m[1]) : 0); } };
if (window.SCF_LOADING && window.SCF_LOADING.whenDone) window.SCF_LOADING.whenDone(go); else go();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!started) plane.tick(0); else plane.tick(dt);
  step(dt);
  grade.uniforms.uTime.value = now / 1000; grade.uniforms.uG.value = plane.glitch();
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
