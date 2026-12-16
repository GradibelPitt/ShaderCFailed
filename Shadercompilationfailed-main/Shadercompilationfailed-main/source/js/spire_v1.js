// The Spire. The real world, at the top of the central tower that every sky-flash over the tower field comes from.
// Reached from the tower roof by the cable car (towertop.html: its LUCID CARE door sends you here). One large, very quiet room:
//   - LUCID CARE on the far wall, and under it a screen that lists patients; yours: S-0417  RE-ADMIT SCHEDULED.
//   - Racks down both sides with dozens of Dr. Lin robots hanging switched off (the "doctor" in the hospital was a real machine).
//   - In the middle, a black sealed cube: the Kernel's housing. It cannot be opened from out here.
//   - At the far end, a chair under a cable, lit pink like the pods, and beside it a terminal: ROOT LOGIN. The password is the one won in
//     the dream (WAKEUP, from STAIRS.EXE). As root you choose to go back in.
// Sit down: the cable comes down behind your head, everything goes white, and you are back in the hub, but it has failed to compile:
// grey-box grass, a grid for a sky, the old computer only lines. Every line on the white screen is grey and dead except one, THE KERNEL.
// Choose it: the floor lets go, and the final boss (finalboss.html) begins. First person throughout; cutscenes only take the body, never the head.
// spire.html#hub starts in the broken hub. Debug: window.__spire.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c'), FADE = $('fade'), EP = $('ep'), HINT = $('hint'), TERM = $('term');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const SV = () => window.SCF_SAVE;
const PASSWORD = 'WAKEUP';
const EYE = 1.65;

/* ---------------- renderer ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 2000);
camera.rotation.order = 'YXZ';
const room = new THREE.Scene(), hub = new THREE.Scene();
const composer = new EffectComposer(renderer);
const rpass = new RenderPass(room, camera); composer.addPass(rpass);
const bloom = new THREE.Vector2(innerWidth, innerHeight);
const bloomPass = new UnrealBloomPass(bloom, 0.6, 0.45, 0.8); composer.addPass(bloomPass);
composer.addPass(new OutputPass());
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
});

/* ---------------- small helpers ---------------- */
// write text no wider than maxW (shrinks the font if the face the browser has is wider than expected)
function fitText(g, s, x, y, px, maxW, face) { g.font = px + 'px ' + face; const w = g.measureText(s).width; if (w > maxW) g.font = Math.floor(px * maxW / w) + 'px ' + face; g.fillText(s, x, y); }
const MONO = '"VT323","Courier New",monospace';
const std = (o) => new THREE.MeshStandardMaterial(o);
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.cv = c; t.userData.g = g; return t;
}
function addBox(parent, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
// bake a list of [geometry, matrix] into one geometry
function bake(list) { return mergeGeometries(list.map(([g, m]) => { const c = g.index ? g.toNonIndexed() : g.clone(); c.applyMatrix4(m); return c; }), false); }
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/* ---------------- player ---------------- */
const P = { pos: new THREE.Vector3(0, 0, 4.2), yaw: 0, pitch: 0, vy: 0, bob: 0 };
const keys = Object.create(null);
let cols = [];   // [x0, z0, x1, z1] boxes the player cannot walk into
const R = 0.3;
function blocked(x, z) { for (const c of cols) if (x > c[0] - R && x < c[2] + R && z > c[1] - R && z < c[3] + R) return true; return false; }
function walk(dt) {
  if (window.SCF_FLY && window.SCF_FLY(P.pos, P.yaw, P.pitch, dt, null, 3.4)) return;
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
  let dx = -Math.sin(P.yaw) * f + Math.cos(P.yaw) * s, dz = -Math.cos(P.yaw) * f - Math.sin(P.yaw) * s;
  const l = Math.hypot(dx, dz); if (l < 1e-4) { P.bob *= 0.9; return; }
  const sp = (keys.ShiftLeft || keys.ShiftRight ? 5.2 : 3.2) * dt / l; dx *= sp; dz *= sp;
  if (!blocked(P.pos.x + dx, P.pos.z)) P.pos.x += dx;
  if (!blocked(P.pos.x, P.pos.z + dz)) P.pos.z += dz;
  P.bob += l * dt * 9; P.pos.y = 0;
}

/* ---------------- input ---------------- */
let dragging = false;
const locked = () => document.pointerLockElement === canvas;
const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
canvas.addEventListener('mousedown', (e) => {
  initAudio();
  if (!locked()) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { dragging = true; }); } catch (err) { dragging = true; } return; }
  if (e.button === 0) click();
});
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', (e) => {
  if (!locked() && !dragging) return;
  if (T.open || paused()) return;
  const sk = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1);
  P.yaw -= (e.movementX || 0) * sk; P.pitch = clamp(P.pitch - (e.movementY || 0) * sk, -1.5, 1.5);
  if (SEAT.on) { P.yaw = clamp(P.yaw, -1.3, 1.3); P.pitch = clamp(P.pitch, -0.7, 0.9); }
});
addEventListener('keydown', (e) => {
  initAudio();
  if (T.open) return;   // the terminal's own input has the keys
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat) use();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; });
document.addEventListener('pointerlockchange', () => { if (!locked() && T.open) closeTerm(); });

/* ---------------- sound (no voices) ---------------- */
let AC = null;
const SND = {};
function noiseBuf(ac, sec) { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function loopNoise(freq, type, gain) {
  const s = AC.createBufferSource(); s.buffer = SND.nb; s.loop = true; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(AC.destination); s.start(); return g;
}
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try { AC = new A(); } catch (e) { return; }
  SND.nb = noiseBuf(AC, 2);
  // the room: mains hum and moving air
  SND.hum = AC.createGain(); SND.hum.gain.value = 0; SND.hum.connect(AC.destination);
  for (const [f, v] of [[50, 0.05], [100, 0.022], [150, 0.008]]) { const o = AC.createOscillator(); o.frequency.value = f; const g = AC.createGain(); g.gain.value = v; o.connect(g); g.connect(SND.hum); o.start(); }
  SND.air = loopNoise(500, 'lowpass', 0);
  SND.rain = loopNoise(1400, 'lowpass', 0);   // the storm outside, through the door and then through the glass
  SND.wind = loopNoise(260, 'lowpass', 0);    // the broken hub
  setAmb();
}
function setAmb() {
  if (!AC) return; const t = AC.currentTime, inRoom = MODE === 'room';
  SND.hum.gain.setTargetAtTime(inRoom ? 1 : 0, t, 0.6); SND.air.gain.setTargetAtTime(inRoom ? 0.025 : 0, t, 0.6);
  SND.rain.gain.setTargetAtTime(inRoom ? (DOOR.t < 1 ? 0.12 : 0.018) : 0, t, DOOR.t < 1 ? 0.05 : 0.5);
  SND.wind.gain.setTargetAtTime(inRoom ? 0 : 0.05, t, 1.2);
}
function blip(freq, dur, vol = 0.05, type = 'square', slide = 0) {
  if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
function thud(vol = 0.5) { blip(70, 0.5, vol, 'sine', 0.5); if (!AC) return; const s = AC.createBufferSource(); s.buffer = SND.nb; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const g = AC.createGain(); const t = AC.currentTime; g.gain.setValueAtTime(vol * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t); s.stop(t + 0.4); }
function swell(sec) {   // the link: a rising tone and a rush of noise, then cut
  if (!AC) return; const t = AC.currentTime;
  const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(1800, t + sec);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + sec * 0.9); g.gain.setValueAtTime(0, t + sec);
  o.connect(f); f.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + sec + 0.05);
  const s = AC.createBufferSource(); s.buffer = SND.nb; s.loop = true; const g2 = AC.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.12, t + sec * 0.95); g2.gain.setValueAtTime(0, t + sec);
  s.connect(g2); g2.connect(AC.destination); s.start(t); s.stop(t + sec + 0.05);
}

/* =====================================================================================
   THE CONTROL ROOM
   ===================================================================================== */
// x across (-13.4 .. 13.4), z along (+6 the door you came in by .. -30 the far wall), 9 m high
const RX = 13.4, RZ0 = 6, RZ1 = -30, RH = 9;
const MAT = {
  wall: std({ color: 0x1a1d22, roughness: 0.85, metalness: 0.1 }),
  floor: null,
  ceil: std({ color: 0x0c0d10, roughness: 0.9 }),
  metal: std({ color: 0x2b2f35, roughness: 0.45, metalness: 0.8 }),
  dark: std({ color: 0x0d0f12, roughness: 0.5, metalness: 0.6 }),
  strip: new THREE.MeshBasicMaterial({ color: 0xcfdcff }),
  shell: new THREE.MeshPhysicalMaterial({ color: 0xe4e7ea, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  joint: std({ color: 0x23262c, roughness: 0.45, metalness: 0.7 }),
  lens: std({ color: 0x050607, roughness: 0.08, metalness: 0.9 }),
  ringOff: std({ color: 0x0a1414, roughness: 0.4 }),
  core: new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.12, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 }),
  seam: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  pink: new THREE.MeshBasicMaterial({ color: 0xff5fb4 }),
  glass: new THREE.MeshBasicMaterial({ color: 0x9fb0c8, transparent: true, opacity: 0.05, depthWrite: false }),
};
{ // polished dark floor with a faint tile grid
  const t = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#16181c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#0a0b0d'; g.lineWidth = 4; g.strokeRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(RX * 2 / 1.2, (RZ0 - RZ1) / 1.2);
  MAT.floor = std({ map: t, roughness: 0.28, metalness: 0.35 });
}
room.background = new THREE.Color(0x000000);
room.fog = new THREE.Fog(0x05070b, 30, 90);
room.add(new THREE.HemisphereLight(0x3a4a66, 0x14161a, 0.9));
const RW = RX * 2, RL = RZ0 - RZ1, RCZ = (RZ0 + RZ1) / 2;
{
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(RW, RL), MAT.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, RCZ); room.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(RW, RL), MAT.ceil); ce.rotation.x = Math.PI / 2; ce.position.set(0, RH, RCZ); room.add(ce);
  // end walls
  addBox(room, RW, RH, 0.4, MAT.wall, 0, RH / 2, RZ1 - 0.2);
  addBox(room, RW / 2 - 1.8, RH, 0.4, MAT.wall, -(RW / 4 + 0.9), RH / 2, RZ0 + 0.2);
  addBox(room, RW / 2 - 1.8, RH, 0.4, MAT.wall, RW / 4 + 0.9, RH / 2, RZ0 + 0.2);
  addBox(room, 3.6, RH - 3.6, 0.4, MAT.wall, 0, 3.6 + (RH - 3.6) / 2, RZ0 + 0.2);
  // side walls: solid up to 5 m, then a band of tall windows to 8.4, then wall to the ceiling
  for (const s of [-1, 1]) {
    addBox(room, 0.4, 5, RL, MAT.wall, s * (RX + 0.2), 2.5, RCZ);
    addBox(room, 0.4, RH - 8.4, RL, MAT.wall, s * (RX + 0.2), 8.4 + (RH - 8.4) / 2, RCZ);
    for (let z = RZ0; z >= RZ1; z -= 4) addBox(room, 0.5, 3.4, 0.35, MAT.metal, s * (RX + 0.2), 6.7, z);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(RL, 3.4), MAT.glass); gl.rotation.y = -s * Math.PI / 2; gl.position.set(s * (RX + 0.05), 6.7, RCZ); room.add(gl);
  }
  // ceiling light strips (cold) and the few lamps that actually light the room
  for (const x of [-5, 5]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, RL - 4), MAT.strip); st.position.set(x, RH - 0.05, RCZ); room.add(st); }
  for (const z of [3, -6, -15, -24]) { const l = new THREE.PointLight(0xaabfff, 26, 20, 1.6); l.position.set(0, RH - 1.2, z); room.add(l); }
}
cols.push([-RX - 1, RZ0, RX + 1, RZ0 + 2], [-RX - 1, RZ1 - 2, RX + 1, RZ1 + 0.4], [-RX - 2, RZ1, -10.4, RZ0], [10.4, RZ1, RX + 2, RZ0]);

/* the door you came in by: two heavy leaves that slide shut behind you */
const DOOR = { t: 0, l: null, r: null, done: false };
{
  DOOR.l = addBox(room, 1.8, 3.6, 0.25, MAT.metal, -0.9, 1.8, RZ0 + 0.05); DOOR.r = addBox(room, 1.8, 3.6, 0.25, MAT.metal, 0.9, 1.8, RZ0 + 0.05);
  for (const d of [DOOR.l, DOOR.r]) addBox(d, 0.04, 3.2, 0.27, MAT.dark, 0, 0, 0);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: 0xff3a3a })); lamp.position.set(0, 3.85, RZ0 - 0.02); room.add(lamp); DOOR.lamp = lamp;
  // outside, behind the open leaves: wet black night, the bridge rail and the rain
  const night = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0x020306 })); night.position.set(0, 2, RZ0 + 1.2); night.rotation.y = Math.PI; room.add(night);
}

/* the view through the windows: the tower field at night, far below, every tower covered in small lights, rain on everything */
const OUT = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 vD; uniform float uTime;
  float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec3 d = normalize(vD); float a = atan(d.x, d.z) / 6.2831853 + 0.5, e = d.y;
    vec3 col = mix(vec3(0.012, 0.016, 0.03), vec3(0.004, 0.006, 0.014), smoothstep(0.3, 0.9, e));
    float fl = pow(max(0.0, sin(uTime * 0.7) * sin(uTime * 2.3 + 1.0)), 12.0);   // the sky flashes (they come from here)
    col += vec3(0.25, 0.28, 0.4) * fl * smoothstep(-0.1, 0.5, e);
    for (int k = 0; k < 4; k++) {
      float fk = float(k), N = 70.0 * (fk + 1.0) * (fk + 1.0) * 0.7 + 50.0;
      float u = a * N, c = floor(u), fx = fract(u);
      float top = 0.52 - fk * 0.11 - h1(c + fk * 31.0) * 0.16, w = 0.55 + h1(c * 3.1 + fk) * 0.35;
      if (e < top && abs(fx - 0.5) < w * 0.5) {
        float shade = 0.012 + 0.01 * (3.0 - fk) / 3.0;
        vec3 tc = vec3(shade * 0.8, shade * 0.85, shade * 1.1);
        vec2 g = vec2(fx * 6.0, (top - e) * (180.0 / (fk + 1.0)));
        vec2 gi = floor(g), gf = fract(g);
        float lit = step(0.62, h2(gi + c * 7.0 + fk)) * smoothstep(0.35, 0.0, length(gf - 0.5));
        float blink = 0.6 + 0.4 * sin(uTime * (1.0 + h2(gi + c) * 3.0) + h2(gi * 1.3 + c) * 6.0);
        vec3 lc = mix(vec3(1.0, 0.75, 0.45), vec3(0.6, 0.85, 1.0), h2(gi + c * 0.7));
        tc += lc * lit * blink * (0.9 / (1.0 + fk * 0.6));
        float pink = step(0.995, h2(gi * 0.37 + c * 1.9 + fk)) * smoothstep(0.45, 0.0, length(gf - 0.5));   // a pod, beating
        tc += vec3(1.0, 0.3, 0.65) * pink * (0.5 + 0.5 * sin(uTime * 3.0 + c));
        col = mix(col, tc, 1.0 - fk * 0.12);
      }
    }
    col = mix(col, vec3(0.03, 0.035, 0.05), smoothstep(0.0, -0.4, e) * 0.6);   // haze down in the gaps
    float r = h2(vec2(floor(a * 900.0), floor(e * 30.0 + uTime * 9.0 + h1(floor(a * 900.0)) * 30.0)));
    col += vec3(0.5, 0.55, 0.65) * step(0.985, r) * 0.08;   // rain
    gl_FragColor = vec4(col, 1.0);
  }`,
});
{ const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), OUT); sky.position.set(0, 0, RCZ); room.add(sky); }

/* Dr. Lin, switched off: one robot baked to three merged geometries, then hung by the dozen on the racks (instanced) */
function linParts() {
  const S = [], J = [], L = [], E = [];   // shell, joints, lens, eye ring
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 10), sph = (r) => new THREE.SphereGeometry(r, 14, 10), cyl = (r0, r1, h) => new THREE.CylinderGeometry(r0, r1, h, 14);
  const root = new THREE.Object3D(), body = new THREE.Object3D(); root.add(body);
  const put = (arr, geo, x, y, z, parent, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); parent.add(o); arr.push([geo, o]); return o; };
  for (const s of [-1, 1]) {
    const leg = new THREE.Object3D(); leg.position.set(s * 0.1, 0.9, 0); leg.rotation.x = 0.05; body.add(leg);
    put(S, cap(0.065, 0.3), 0, -0.18, 0, leg); put(J, sph(0.055), 0, -0.4, 0.005, leg); put(S, cap(0.05, 0.3), 0, -0.63, 0, leg);
    put(J, new THREE.BoxGeometry(0.1, 0.06, 0.2), 0, -0.86, 0.04, leg, 0.35);
  }
  put(J, cyl(0.15, 0.13, 0.12), 0, 0.93, 0, body); put(J, cyl(0.1, 0.12, 0.16), 0, 1.06, 0, body);
  put(S, sph(0.2), 0, 1.3, 0, body, 0, 0, 0, 1.05, 1.15, 0.72); put(J, new THREE.BoxGeometry(0.02, 0.26, 0.01), 0, 1.3, 0.146, body);
  put(J, cyl(0.035, 0.045, 0.1), 0, 1.55, 0, body);
  const head = new THREE.Object3D(); head.position.set(0, 1.6, 0); head.rotation.set(0.55, 0, 0.12); body.add(head);   // hanging: the head has dropped forward
  put(S, sph(0.13), 0, 0.11, 0, head); put(J, new THREE.TorusGeometry(0.131, 0.006, 6, 30), 0, 0.11, 0, head, Math.PI / 2);
  put(J, cyl(0.052, 0.058, 0.07), 0, 0.12, 0.11, head, Math.PI / 2); put(L, cyl(0.038, 0.038, 0.01), 0, 0.12, 0.148, head, Math.PI / 2);
  put(E, new THREE.TorusGeometry(0.042, 0.005, 6, 24), 0, 0.12, 0.149, head);
  for (const s of [-1, 1]) {   // arms hang straight down
    const p = new THREE.Object3D(); p.position.set(s * 0.25, 1.46, 0); p.rotation.set(0.04, 0, s * 0.05); body.add(p);
    put(J, sph(0.06), 0, 0, 0, p); put(S, cap(0.048, 0.22), 0, -0.17, 0, p); put(J, sph(0.042), 0, -0.33, 0, p);
    put(S, cap(0.04, 0.2), 0, -0.48, 0, p); put(J, new THREE.BoxGeometry(0.06, 0.1, 0.035), 0, -0.64, 0, p);
  }
  put(J, cyl(0.02, 0.02, 0.5), 0, 1.98, -0.02, body);   // the hook rod it hangs by, out of the back of the neck
  root.updateMatrixWorld(true);
  const b = (arr) => bake(arr.map(([g, o]) => [g, o.matrixWorld]));
  return { shell: b(S), joint: b(J), lens: b(L), eye: b(E) };
}
const LIN = linParts();
const RACK = { mats: [], eyeMat: null };
{
  const slots = [];
  for (const s of [-1, 1]) for (const tier of [0.25, 3.75]) for (let z = 3.4; z >= -27.2; z -= 1.7) slots.push([s * 11.7, tier, z, s]);
  const n = slots.length;
  const inst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, n); room.add(m); return m; };
  const iS = inst(LIN.shell, MAT.shell), iJ = inst(LIN.joint, MAT.joint), iL = inst(LIN.lens, MAT.lens), iE = inst(LIN.eye, MAT.ringOff);
  const m = new THREE.Matrix4();
  slots.forEach(([x, y, z, s], i) => { m.copy(M4(x, y, z, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0)); for (const im of [iS, iJ, iL, iE]) im.setMatrixAt(i, m); });
  // the racks: posts, the rail each one hangs from, the upper catwalk with its rail, and a standby lamp per slot
  const parts = [], box = (w, h, d, x, y, z) => parts.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z)]);
  for (const s of [-1, 1]) {
    for (let z = 4.25; z >= -28.2; z -= 1.7 * 2) { box(0.12, 7.2, 0.12, s * 10.6, 3.6, z); box(0.12, 7.2, 0.12, s * 12.9, 3.6, z); }
    for (const tier of [0.25, 3.75]) { box(0.1, 0.1, 32.6, s * 11.75, tier + 2.15, -11.9); box(2.4, 0.08, 0.08, s * 11.75, tier + 2.15, 4.25); }
    box(2.6, 0.06, 32.6, s * 11.75, 3.55, -11.9);   // catwalk floor
    box(0.05, 0.05, 32.6, s * 10.5, 4.6, -11.9); box(0.05, 0.05, 32.6, s * 10.5, 4.1, -11.9);   // its rail
    box(2.6, 0.12, 32.6, s * 11.75, 0.06, -11.9);   // floor plinth
  }
  room.add(new THREE.Mesh(bake(parts), MAT.metal));
  const led = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0xffffff }), n), c = new THREE.Color();
  slots.forEach(([x, y, z, s], i) => { led.setMatrixAt(i, M4(s * 10.62, y + 2.0, z, 0, 0, 0)); led.setColorAt(i, c.setHex(Math.random() < 0.08 ? 0xff3030 : 0x2dff7a).multiplyScalar(0.8)); });
  room.add(led);
}
// one more, by itself, hanging by the chair: the one whose eye comes on when you go in
const LIN1 = new THREE.Group();
{
  const eyeMat = std({ color: 0x0a1414, emissive: 0x52f0e0, emissiveIntensity: 0, roughness: 0.4 });
  LIN1.add(new THREE.Mesh(LIN.shell, MAT.shell), new THREE.Mesh(LIN.joint, MAT.joint), new THREE.Mesh(LIN.lens, MAT.lens), new THREE.Mesh(LIN.eye, eyeMat));
  LIN1.position.set(-4.2, 0.2, -25.6); LIN1.rotation.y = 0.75; room.add(LIN1); LIN1.userData.eye = eyeMat;
  addBox(room, 0.08, 7, 0.08, MAT.metal, -4.2, 5.5, -25.62);
  cols.push([-4.55, -25.95, -3.85, -25.25]);
}

/* the Kernel's housing: a black sealed cube on a low plinth, red seams, cables up into the ceiling. Nothing here opens it. */
const CORE = { g: new THREE.Group(), light: null };
{
  const g = CORE.g; g.position.set(0, 0, -12); room.add(g);
  addBox(g, 4.6, 0.4, 4.6, MAT.dark, 0, 0.2, 0);
  const cube = addBox(g, 3.2, 3.2, 3.2, MAT.core, 0, 2.0, 0);
  const seams = [];
  for (const y of [1.0, 2.0, 3.0]) seams.push([new THREE.BoxGeometry(3.23, 0.02, 3.23), M4(0, y, 0)]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) seams.push([new THREE.BoxGeometry(0.025, 3.2, 0.025), M4(sx * 1.605, 2, sz * 1.605)]);
  CORE.seam = new THREE.Mesh(bake(seams), MAT.seam); g.add(CORE.seam);
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, RH - 3.6, 10), MAT.dark); c.position.set(x, 3.6 + (RH - 3.6) / 2, z); g.add(c); }
  CORE.light = new THREE.PointLight(0xff2222, 4, 9, 1.8); CORE.light.position.set(0, 2, 3); g.add(CORE.light);
  cube.userData.act = { label: 'Kernel housing', run: () => say('Sealed. No seam gives. It does not answer from out here.') };
  CORE.hit = cube;
}
cols.push([-2.4, -14.4, 2.4, -9.6]);

/* the far wall: LUCID CARE, and the patient screen under it */
const WALL = {};
{
  const t = canvasTex(2048, 360, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#e9eef5'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '300 210px "Segoe UI","Helvetica Neue",Arial,sans-serif'; if (g.letterSpacing !== undefined) g.letterSpacing = '40px'; g.fillText('LUCID CARE', w / 2, h * 0.42);
    g.font = '400 46px "Segoe UI",Arial,sans-serif'; if (g.letterSpacing !== undefined) g.letterSpacing = '18px'; g.fillStyle = '#8b96a6'; g.fillText('KERNEL HEALTH SYSTEMS  ·  SPIRE NODE 01', w / 2, h * 0.86);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 12 * 360 / 2048), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, color: 0xbfc6d0 }));
  sign.position.set(0, 7.75, RZ1 + 0.02); room.add(sign);
  const scr = canvasTex(1600, 600, () => {}); WALL.tex = scr;
  const frame = addBox(room, 9.4, 3.6, 0.2, MAT.dark, 0, 4.4, RZ1 + 0.1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.375), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false })); m.position.set(0, 4.4, RZ1 + 0.21); room.add(m);
  m.userData.act = { label: 'Patient list', run: () => say(T.granted ? 'S-0417. ROOT SESSION. LINK CHAIR READY.' : 'S-0417. RE-ADMIT SCHEDULED.') }; WALL.hit = m; frame.userData.act = m.userData.act;
  WALL.ids = []; for (let i = 0; i < 400; i++) WALL.ids.push('S-' + String(1000 + Math.floor(Math.random() * 8999)).padStart(4, '0'));
}
function paintWall(time) {
  const g = WALL.tex.userData.g, W = 1600, H = 600; g.fillStyle = '#030607'; g.fillRect(0, 0, W, H);
  g.font = '34px "VT323","Courier New",monospace'; g.textBaseline = 'top';
  const off = (time * 22) % 40, cols = 3;
  g.fillStyle = 'rgba(120,200,170,0.42)';
  for (let c = 0; c < cols; c++) for (let r = -1; r < 15; r++) {
    const i = (Math.floor(time * 22 / 40) + r + c * 37) % WALL.ids.length, y = r * 40 - off + 70;
    if (y < 64 || y > H - 120) continue;
    fitText(g, WALL.ids[i] + '  CONNECTED  ' + (60 + (i * 7) % 40) + '%', 40 + c * 520, y, 34, 480, MONO);
  }
  g.fillStyle = '#0d1416'; g.fillRect(0, 0, W, 56); g.fillStyle = '#9fb3bb';
  fitText(g, 'LUCID CARE  /  SUBJECTS IN SESSION: 1,048,576', 30, 10, 38, W - 60, MONO);
  g.fillStyle = '#1a0606'; g.fillRect(0, H - 110, W, 110);
  const red = T.granted ? '#ff7ac0' : '#ff3b3b', on = Math.sin(time * 4) > -0.4;
  g.fillStyle = red;
  fitText(g, T.granted ? 'S-0417   ROOT SESSION - LINK CHAIR READY' : 'S-0417   DISCONNECTED   RE-ADMIT SCHEDULED', 30, H - 96, 74, W - 120, MONO);
  if (on) { g.fillRect(W - 60, H - 84, 26, 56); }
  WALL.tex.needsUpdate = true;
}

/* the chair under the cable, lit pink like the pods, and the terminal beside it */
const CHAIR = { g: new THREE.Group(), plug: null, light: null };
{
  const g = CHAIR.g; g.position.set(0, 0, -23); room.add(g);   // it faces the far wall (-z)
  const pad = std({ color: 0x1b1c20, roughness: 0.7 });
  addBox(g, 0.5, 0.45, 0.5, MAT.metal, 0, 0.225, 0);
  const seat = addBox(g, 0.7, 0.14, 0.75, pad, 0, 0.55, -0.05);
  const back = addBox(g, 0.7, 1.05, 0.14, pad, 0, 1.05, 0.4); back.rotation.x = -0.32;
  const rest = addBox(g, 0.32, 0.22, 0.12, pad, 0, 1.62, 0.6); rest.rotation.x = -0.32;
  const leg = addBox(g, 0.66, 0.12, 0.62, pad, 0, 0.42, -0.62); leg.rotation.x = 0.5;
  for (const s of [-1, 1]) addBox(g, 0.1, 0.08, 0.6, MAT.metal, s * 0.42, 0.78, 0.0);
  for (const s of [-1, 1]) { const st = addBox(g, 0.025, 1.0, 0.03, MAT.pink, s * 0.36, 1.05, 0.48); st.rotation.x = -0.32; }
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.22, 64), MAT.pink); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; g.add(ring);
  CHAIR.light = new THREE.PointLight(0xff4fa8, 5, 7, 1.6); CHAIR.light.position.set(0, 1.2, 0.2); g.add(CHAIR.light);
  // the cable: down from the ceiling on a boom, ending in the link that goes in behind the head
  const boom = addBox(room, 0.16, 0.16, 2.4, MAT.metal, 0, RH - 2.4, -22.1);
  addBox(room, 0.16, 2.3, 0.16, MAT.metal, 0, RH - 1.2, -20.9);
  const plug = new THREE.Group(); plug.position.set(0, 3.4, -23.2); room.add(plug); CHAIR.plug = plug;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), MAT.dark); cable.geometry.translate(0, 0.5, 0); plug.add(cable); CHAIR.cable = cable;
  addBox(plug, 0.12, 0.16, 0.12, MAT.metal, 0, 0, 0);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.012, 0.12, 10), MAT.pink); tip.position.y = -0.13; plug.add(tip);
  CHAIR.boomEnd = new THREE.Vector3(0, RH - 2.4, -23.2); boom.visible = true;
  seat.userData.act = back.userData.act = leg.userData.act = { label: () => (T.granted ? 'Sit down' : 'Link chair'), run: () => (T.granted ? sitDown() : say('It will not take you without root.')) };
  CHAIR.hits = [seat, back, leg];
}
cols.push([-0.6, -24.0, 0.6, -22.45]);
const CONSOLE = {};
{
  const g = new THREE.Group(); g.position.set(2.3, 0, -21.6); room.add(g);
  addBox(g, 1.3, 0.9, 0.6, MAT.dark, 0, 0.45, 0);
  const desk = addBox(g, 1.4, 0.05, 0.7, MAT.metal, 0, 0.92, 0.02);
  const mon = addBox(g, 0.9, 0.62, 0.08, MAT.dark, 0, 1.36, -0.12); mon.rotation.x = -0.12;
  addBox(g, 0.08, 0.3, 0.08, MAT.metal, 0, 1.06, -0.15);
  const kb = addBox(g, 0.62, 0.025, 0.2, MAT.joint, 0, 0.96, 0.15);
  const tex = canvasTex(512, 340, () => {}); CONSOLE.tex = tex;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.545), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); face.position.set(0, 1.36, -0.075); face.rotation.x = -0.12; g.add(face);
  const l = new THREE.PointLight(0x7dffb0, 0.8, 2.5, 2); l.position.set(0, 1.4, 0.3); g.add(l);
  const act = { label: () => (T.granted ? 'Root terminal' : 'Use terminal'), run: openTerm };
  for (const m of [desk, mon, kb, face]) m.userData.act = act;
  CONSOLE.hits = [desk, mon, kb, face];
}
cols.push([1.6, -21.95, 3.0, -21.25]);
function paintConsole(time) {
  const g = CONSOLE.tex.userData.g, W = 512, H = 340; g.fillStyle = '#020604'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#7dffb0'; g.textBaseline = 'top';
  const lines = T.granted ? ['LUCID CARE // SPIRE NODE 01', '', 'ROOT SESSION OPEN', 'KERNEL: NEURAL LINK ONLY', '', 'LINK CHAIR READY'] : ['LUCID CARE // SPIRE NODE 01', '', 'SUBJECT  S-0417', 'ACTION   RE-ADMIT', '', 'ROOT LOGIN: ' + (Math.sin(time * 5) > 0 ? '_' : '')];
  lines.forEach((s, i) => fitText(g, s, 26, 26 + i * 44, 30, W - 52, MONO));
  CONSOLE.tex.needsUpdate = true;
}

/* ---------------- the terminal (close up, typed into) ---------------- */
const T = { open: false, granted: false, fails: 0, buf: '', log: [], input: null };
T.input = document.createElement('input'); T.input.type = 'text'; T.input.autocomplete = 'off'; T.input.spellcheck = false;
T.input.style.cssText = 'position:fixed;left:-200px;top:0;width:10px;opacity:0;z-index:-1'; document.body.appendChild(T.input);
T.input.addEventListener('input', () => { T.buf = T.input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14); T.input.value = T.buf; blip(1400, 0.03, 0.02); drawTerm(); });
T.input.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); submit(); }
  else if (e.code === 'Escape') { e.preventDefault(); closeTerm(); }
});
const HEAD = ['LUCID CARE // KERNEL HEALTH SYSTEMS', 'SPIRE NODE 01 - CONTROL', '----------------------------------------', 'SUBJECT    S-0417', 'STATUS     DISCONNECTED (00:11:42)', 'ACTION     RE-ADMIT SCHEDULED', 'KERNEL     RUNNING - SEALED - LOCAL ACCESS REFUSED', '----------------------------------------', ''];
function drawTerm() {
  const pre = TERM.querySelector('pre'), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let h = HEAD.map((s) => '<span class="dim">' + esc(s) + '</span>').join('\n') + '\n';
  h += T.log.map(([s, c]) => (c ? '<span class="' + c + '">' + esc(s) + '</span>' : esc(s))).join('\n');
  if (!T.granted) h += (T.log.length ? '\n' : '') + 'ROOT LOGIN: ' + esc('*'.repeat(T.buf.length)) + '<span class="cur">_</span>';
  else h += '\n\n<span class="dim">[Esc] close</span>';
  pre.innerHTML = h;
}
function openTerm() {
  if (T.open) return; T.open = true; window.SCF_SPIRE_TYPING = true; for (const k in keys) keys[k] = false;
  TERM.style.display = 'block'; EP.style.display = 'none'; try { window.SCF_OBJ && window.SCF_OBJ.hold(true); } catch (e) {} T.buf = ''; T.input.value = ''; drawTerm();
  setTimeout(() => { try { T.input.focus({ preventScroll: true }); } catch (e) { T.input.focus(); } }, 0);
  blip(220, 0.08, 0.04, 'sine');
}
function closeTerm() { if (!T.open) return; T.open = false; window.SCF_SPIRE_TYPING = false; TERM.style.display = 'none'; T.input.blur(); try { window.SCF_OBJ && window.SCF_OBJ.hold(false); } catch (e) {} canvas.focus({ preventScroll: true }); }
function submit() {
  if (T.granted) { closeTerm(); return; }
  const v = T.buf; T.buf = ''; T.input.value = '';
  if (!v) { drawTerm(); return; }
  if (v === PASSWORD) { grant(); return; }
  T.fails++; T.log.push(['ROOT LOGIN: ' + '*'.repeat(v.length), ''], ['ACCESS DENIED', 'red']);
  if (T.fails >= 3) T.log.push(['ROOT PASSWORD LAST SET BY: S-0417 (STAIRS.EXE)', 'dim']);
  while (T.log.length > 7) T.log.shift();
  blip(140, 0.25, 0.05, 'square'); drawTerm();
}
function grant() {
  T.granted = true; T.log = [['ROOT LOGIN: ******', ''], ['ACCESS GRANTED', ''], ['', ''], ['> kernel attach --local', ''], ['  REFUSED: HOUSING SEALED. NEURAL LINK ONLY.', 'red'], ['> re-admit S-0417 --as root', ''], ['  OK. LINK CHAIR READY. THE SESSION WILL BE YOURS.', '']];
  drawTerm(); blip(660, 0.12, 0.05, 'sine'); setTimeout(() => blip(990, 0.2, 0.05, 'sine'), 130);
  try { SV() && SV().set('rootLogin', true); } catch (e) {}
  objective('Sit in the link chair');
}

/* ---------------- looking at things, using them ---------------- */
const ray = new THREE.Raycaster(); ray.far = 3.2;
const ACTS = () => [CORE.hit, WALL.hit, ...CHAIR.hits, ...CONSOLE.hits];
let aimed = null;
function aim() {
  aimed = null;
  if (MODE !== 'room' || SEAT.on || T.open) { EP.style.display = 'none'; return; }
  ray.setFromCamera(new THREE.Vector2(0, 0), camera); ray.far = 3.2;
  const hit = ray.intersectObjects(ACTS(), false)[0];
  if (hit && hit.object.userData.act) aimed = hit.object.userData.act;
  if (aimed && WALL.hit === hit?.object && hit.distance > 3.2) aimed = null;
  if (aimed) { const l = aimed.label; EP.querySelector('span').textContent = typeof l === 'function' ? l() : l; EP.style.display = 'block'; } else EP.style.display = 'none';
}
function use() { if (paused()) return; if (MODE === 'room') { if (aimed) aimed.run(); } else if (MODE === 'hub') choose(); }
function click() { if (paused()) return; if (MODE === 'hub') choose(); else if (aimed) aimed.run(); }
let sayT = 0;
function say(s) { HINT.textContent = s; HINT.style.opacity = '1'; sayT = 3.2; }
function objective(s) { try { if (window.SCF_OBJ) window.SCF_OBJ(s); } catch (e) {} }

/* ---------------- sitting down: the link ---------------- */
const SEAT = { on: false, t: 0, from: null, fromYaw: 0, fromPitch: 0, done: false };
const SEAT_POS = new THREE.Vector3(0, 1.28, -22.72);
function sitDown() {
  if (SEAT.on) return; SEAT.on = true; SEAT.t = 0; SEAT.from = camera.position.clone(); SEAT.fromYaw = P.yaw; SEAT.fromPitch = P.pitch;
  EP.style.display = 'none'; objective(null);
  thud(0.15);
}
function seatTick(dt) {
  SEAT.t += dt; const t = SEAT.t;
  // 0-1.6 s: the body sits (the head is still yours); 2.2-4.2 s the link comes down in front of you and goes in behind your head
  const k = ease(t / 1.6);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  camera.position.lerpVectors(SEAT.from, SEAT_POS, k);
  if (t < 1.6) { P.yaw = SEAT.fromYaw + wrap(0 - SEAT.fromYaw) * k; P.pitch = SEAT.fromPitch + (0.18 - SEAT.fromPitch) * k; }
  const pl = CHAIR.plug;
  if (t > 2.0 && t < 3.6) { const u = ease((t - 2.0) / 1.6); pl.position.set(0, 3.4 - u * 1.9, -23.2); }   // down in front of your eyes
  else if (t >= 3.6 && t < 4.3) { const u = ease((t - 3.6) / 0.7); pl.position.set(0, 1.5 + Math.sin(u * Math.PI) * 0.35 - u * 0.08, -23.2 + u * 0.66); }   // over, and in behind your head
  CHAIR.cable.scale.y = Math.max(0.01, CHAIR.boomEnd.y - pl.position.y);
  if (t >= 4.3 && !SEAT.click) { SEAT.click = true; thud(0.4); blip(80, 0.6, 0.12, 'sine', 0.4); swell(3.2); }
  if (t > 4.3) {
    CHAIR.light.intensity = 5 + (t - 4.3) * 30; MAT.pink.color.setHex(0xff5fb4).multiplyScalar(1 + (t - 4.3) * 2);
    LIN1.userData.eye.emissiveIntensity = Math.min(2.4, (t - 4.6) * 2);   // across the room, one of them looks up
    const w = clamp((t - 4.6) / 2.6, 0, 1); FADE.style.background = '#fff'; FADE.style.opacity = String(w * w);
  }
  if (t > 7.7 && !SEAT.done) { SEAT.done = true; toHub(true); }
}

/* =====================================================================================
   THE BROKEN HUB: the white screen hall, failed to compile
   ===================================================================================== */
const SW = 8, SH = 9, ST = 0.2, HUB_Z = 14;
hub.background = new THREE.Color(0x8d9094);
hub.fog = new THREE.Fog(0x8d9094, 40, 260);
hub.add(new THREE.HemisphereLight(0xf2f4f8, 0x6a6c70, 1.4));
{ const d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(-20, 30, 12); hub.add(d); }
const GRIDV = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const HGROUND = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShaderMaterial({
  uniforms: { uFog: { value: new THREE.Color(0x8d9094) } },
  vertexShader: GRIDV,
  fragmentShader: `varying vec3 vW; uniform vec3 uFog;
  float line(vec2 p, float w){ vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p); return 1.0 - min(min(g.x, g.y) / w, 1.0); }
  void main(){
    vec3 c = vec3(0.30, 0.305, 0.31);
    c = mix(c, vec3(0.19, 0.195, 0.2), line(vW.xz, 1.0) * 0.8);
    c = mix(c, vec3(0.09, 0.093, 0.097), line(vW.xz / 8.0, 1.5));
    float d = length(vW.xz - cameraPosition.xz); c = mix(c, uFog, smoothstep(40.0, 260.0, d));
    gl_FragColor = vec4(c, 1.0);
  }`,
}));
HGROUND.rotation.x = -Math.PI / 2; hub.add(HGROUND);
const HSKY = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 vD; uniform float uTime;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec3 d = normalize(vD); vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5);
    vec2 g = uv * vec2(72.0, 36.0); vec2 f = abs(fract(g) - 0.5); float ln = 1.0 - smoothstep(0.0, 0.035, min(f.x, f.y) * 0.5 / max(fwidth(g.x) * 6.0, 0.02));
    vec3 c = mix(vec3(0.36, 0.37, 0.385), vec3(0.17, 0.175, 0.185), ln * 0.85);
    vec2 cell = floor(uv * vec2(36.0, 18.0));                                   // here and there a missing texture: magenta and black
    if (h2(cell) > 0.965 && d.y > 0.12) { vec2 q = floor(uv * vec2(288.0, 144.0)); c = mod(q.x + q.y, 2.0) < 1.0 ? vec3(0.75, 0.0, 0.7) : vec3(0.01); }
    c = mix(c, vec3(0.266, 0.279, 0.292), smoothstep(0.25, -0.02, d.y));
    gl_FragColor = vec4(c, 1.0);
  }`,
}));
hub.add(HSKY);
// the grass, as the bare model it was built on: little grey blocks
{
  const n = 1400, geo = new THREE.BoxGeometry(0.2, 0.12, 0.2), mat = new THREE.MeshLambertMaterial({ color: 0x9a9c9f });
  const im = new THREE.InstancedMesh(geo, mat, n); let k = 0;
  while (k < n) { const r = 4 + Math.random() * 70, a = Math.random() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < SW + 1 && z > -2 && z < 1.5) continue;
    im.setMatrixAt(k++, M4(x, 0.085, z, 0, Math.random() * 3, 0, 0.5 + Math.random() * 0.8, 0.5 + Math.random(), 0.5 + Math.random() * 0.8)); }
  hub.add(im);
}
// the screen: grey box, its face the list
const HSCR = {};
{
  const g = new THREE.Group(); hub.add(g);
  const grey = new THREE.MeshLambertMaterial({ color: 0xb4b6b9 });
  addBox(g, SW * 2, SH, ST * 2, grey, 0, SH / 2, 0);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(SW * 2, SH, ST * 2)), new THREE.LineBasicMaterial({ color: 0x55575a })); edges.position.set(0, SH / 2, 0); g.add(edges);
  HSCR.tex = canvasTex(2048, 1152, () => {});
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SW * 2 - 0.2, SH - 0.2), new THREE.MeshBasicMaterial({ map: HSCR.tex, toneMapped: false, fog: false }));
  face.position.set(0, SH / 2, ST + 0.005); g.add(face); HSCR.face = face;
}
const HUB_COLS = [[-SW - 0.1, -ST - 0.1, SW + 0.1, ST + 0.1], [1.6, -5.0, 4.6, -3.6]];
// behind the screen, where it always was: the old computer, now only its lines
{
  const wire = new THREE.LineBasicMaterial({ color: 0xf4f4f4 });
  const add = (w, h, d, x, y, z) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), wire); l.position.set(x, y, z); hub.add(l); };
  add(3, 0.06, 1.3, 3.1, 0.76, -4.3); for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(0.06, 0.73, 0.06, 3.1 + sx * 1.4, 0.365, -4.3 + sz * 0.58);
  add(0.9, 0.7, 0.75, 2.9, 1.15, -4.5); add(0.7, 0.52, 0.02, 2.9, 1.17, -4.12); add(0.6, 0.04, 0.22, 2.9, 0.8, -3.85);
  add(0.25, 0.55, 0.6, 4.2, 1.07, -4.4); add(0.6, 0.9, 0.6, 3.0, 0.45, -2.7);
}
const HUB_ROWS = ['POOL', 'CHECKERED ROOM', 'LADDER', 'BOUNCE HOUSE', 'STORE', 'CINEMA', 'RIVER', 'MOON STATION', 'MIRROR POOL', 'BLACK TOWER', 'THE KERNEL'];
const KROW = HUB_ROWS.length - 1;
const H = { hover: false, pick: false, pickT: 0, fall: false, fallT: 0, gone: false, glitch: 0 };
const ROW_U0 = 0.07, ROW_U1 = 0.93, ROW_GAP = 0.84 / HUB_ROWS.length;
const rowY = (i) => 0.5 + (i - (HUB_ROWS.length - 1) / 2) * ROW_GAP;
function paintHub(time) {
  const g = HSCR.tex.userData.g, W = 2048, Ht = 1152; g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, W, Ht);
  const face = 'px "VT323","Courier New",ui-monospace,monospace';
  g.font = Math.round(Ht * ROW_GAP * 0.85) + face; g.textAlign = 'center'; g.textBaseline = 'middle';
  const sh = Math.sin(time * 13.0) > 0.96;   // now and then the dead lines slip sideways
  HUB_ROWS.forEach((label, i) => {
    const y = rowY(i) * Ht;
    if (i === KROW) {
      const on = H.pick ? Math.floor(H.pickT * 8) % 2 === 0 : H.hover;
      if (on) { g.fillStyle = '#000'; g.fillRect(ROW_U0 * W, y - ROW_GAP * Ht * 0.42, (ROW_U1 - ROW_U0) * W, ROW_GAP * Ht * 0.84); }
      g.fillStyle = on ? '#fff' : '#000'; g.fillText(label, W / 2, y + Ht * 0.006); return;
    }
    let s = label; if (sh && (i * 7 + Math.floor(time * 3)) % 4 === 0) s = s.replace(/[AEIOU]/g, '#');
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillText(s, W / 2 + (sh ? (i % 2 ? 14 : -10) : 0), y + Ht * 0.006);
  });
  HSCR.tex.needsUpdate = true;
}
function hubAim() {
  H.hover = false; if (H.pick) return;
  ray.setFromCamera(new THREE.Vector2(0, 0), camera); ray.far = 200;
  const hit = ray.intersectObject(HSCR.face, false)[0]; if (!hit || !hit.uv) return;
  const u = hit.uv.x, v = 1 - hit.uv.y, y = rowY(KROW);
  H.hover = u > ROW_U0 && u < ROW_U1 && Math.abs(v - y) < ROW_GAP * 0.5;
}
function choose() {
  if (MODE !== 'hub' || H.pick || !H.hover) return;
  H.pick = true; H.pickT = 0; blip(880, 0.08, 0.05); setTimeout(() => blip(440, 0.4, 0.05, 'square', 0.3), 120);
  try { SV() && SV().set('spireKernel', true); } catch (e) {}
}
function hubTick(dt) {
  if (H.pick) {
    H.pickT += dt;
    if (H.pickT > 1.1 && !H.fall) { H.fall = true; H.fallT = 0; HGROUND.visible = false; thud(0.3); }
  }
  if (H.fall) {   // the floor lets go: you drop into the dark under the model, and the Kernel's arena is down there
    H.fallT += dt; P.vy -= 14 * dt; P.pos.y += P.vy * dt;
    FADE.style.background = '#000'; FADE.style.opacity = String(clamp((H.fallT - 0.5) / 1.2, 0, 1));
    if (H.fallT > 1.9 && !H.gone) { H.gone = true; try { sessionStorage.setItem('scfFrom', 'spire'); } catch (e) {} (window.scfGo ? window.scfGo('finalboss.html', { bg: '#000' }) : (location.href = 'finalboss.html')); }
  }
}

/* ---------------- moving between the two ---------------- */
let MODE = 'room';
function toHub(fromSeat) {
  MODE = 'hub'; rpass.scene = hub; cols = HUB_COLS; SEAT.on = false;
  P.pos.set(0, 0, HUB_Z); P.yaw = 0; P.pitch = 0.08; P.vy = 0;
  bloomPass.enabled = false;   // the white screen would bloom over its own black line
  EP.style.display = 'none'; closeTerm(); objective(null);
  try { SV() && SV().set('spireHub', true); } catch (e) {}
  FADE.style.background = '#fff'; FADE.style.opacity = '1'; HUB.fadeIn = fromSeat ? 2.4 : 1.2; HUB.fadeT = 0;
  setAmb();
}
const HUB = { fadeIn: 0, fadeT: 0 };

/* ---------------- the loop ---------------- */
let last = performance.now(), time = 0, wallT = 0, started = false, intro = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const loading = window.SCF_LOADING && window.SCF_LOADING.active;
  time += dt;
  if (!loading && !started) { started = true; FADE.style.transition = 'none'; if (MODE === 'room') { intro = 0; objectiveLater(); } }
  if (!paused()) {
    if (MODE === 'room') {
      if (started) {
        intro += dt;
        if (intro < 1.6) { FADE.style.background = '#000'; FADE.style.opacity = String(1 - ease(intro / 1.6)); }
        else if (!SEAT.on) FADE.style.opacity = '0';
        // the door slides shut behind you
        if (intro > 0.8 && DOOR.t < 1) { DOOR.t = Math.min(1, DOOR.t + dt / 1.8); const k = ease(DOOR.t); DOOR.l.position.x = -0.9 - (1 - k) * 1.7; DOOR.r.position.x = 0.9 + (1 - k) * 1.7; if (DOOR.t >= 1 && !DOOR.done) { DOOR.done = true; thud(0.45); setAmb(); } }
        else if (intro <= 0.8) { DOOR.l.position.x = -2.6; DOOR.r.position.x = 2.6; }
      }
      if (SEAT.on) seatTick(dt);
      else if (!T.open) walk(dt);
      if (!SEAT.on) camera.position.set(P.pos.x, P.pos.y + EYE + Math.sin(P.bob) * 0.025, P.pos.z);
      OUT.uniforms.uTime.value = time;
      const pulse = 0.55 + 0.45 * Math.sin(time * 1.3);
      MAT.seam.color.setRGB(1.0 * pulse + 0.2, 0.1 * pulse, 0.1 * pulse); CORE.light.intensity = 2 + pulse * 3;
      wallT -= dt; if (wallT <= 0) { wallT = 0.12; paintWall(time); paintConsole(time); }
      if (sayT > 0) { sayT -= dt; if (sayT <= 0) HINT.style.opacity = '0'; }
    } else {
      if (HUB.fadeIn > 0) { HUB.fadeT += dt; const k = clamp(HUB.fadeT / HUB.fadeIn, 0, 1); if (!H.fall) { FADE.style.background = '#fff'; FADE.style.opacity = String(1 - ease(k)); } if (k >= 1) HUB.fadeIn = 0; }
      if (!H.fall) { walk(dt); camera.position.set(P.pos.x, P.pos.y + EYE + Math.sin(P.bob) * 0.025, P.pos.z); }
      else camera.position.set(P.pos.x, P.pos.y + EYE, P.pos.z);
      hubAim(); hubTick(dt); HSKY.material.uniforms.uTime.value = time;
      wallT -= dt; if (wallT <= 0) { wallT = 0.06; paintHub(time); }
    }
  }
  camera.rotation.set(P.pitch, P.yaw, 0);
  aim();
  composer.render(dt);
}
function objectiveLater() { setTimeout(() => { if (MODE === 'room' && !T.granted && !SEAT.on) objective('Log in at the root terminal'); }, 5000); }

// start: inside the door (from the cable car) or, with #hub, straight into the broken hub
try { sessionStorage.removeItem('scfFrom'); } catch (e) {}
paintWall(0); paintConsole(0); paintHub(0);
if (/^#hub\b/.test(location.hash)) toHub(false);
document.fonts && document.fonts.load && document.fonts.load('40px "VT323"').then(() => { paintWall(time); paintHub(time); }).catch(() => {});
// compile both scenes behind the loading screen, so going in does not stutter
try { renderer.compile(room, camera); renderer.compile(hub, camera); } catch (e) {}
requestAnimationFrame(frame);

window.__spire = { P, T, SEAT, H, camera, room, hub, grant, sitDown, toHub, openTerm, get mode() { return MODE; } };
