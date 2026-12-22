// The Dawn ending (ending.html): after THE KERNEL dies with all three breaches open (js/endingroute.js sends you here).
// You open your eyes in the link chair under the Spire's vault (the same vault as spire.html: js/spirevault.js), first person.
// The wide screen in the spire's foot types KERNEL: NO PROCESS; the big dial above it goes to snow, then dark. You look up: the round
// window's light stutters and dies, and with nothing behind the glass any more the cage is only glass: the night is out there, and the
// field of towers. Their little lights go out a column at a time. Your head turns to the racks: the Dr. Lin robots' single eyes go dark
// one by one, and for the first time there is colour: a low sun coming in through the cage. You get up and walk to the glass.
// If you once told the stair void "yes, I want to stay" (save key stayAnswer), your face shows in the glass, smiling. If "no", only the dawn.
// Then black, the game's name, and the achievement "Woke up". No words are spoken; nothing is explained.
// Test: ending.html?stay=yes / ?stay=no (overrides the save), ?t=30 (start the clock at 30 s), ?lite (weak graphics cards).
// ending.html?oldroom plays the first version instead (js/ending_v1.js: the rectangular control room).
import * as THREE from 'three';
import './lightcull.js';   // (each pixel skips the lamps that do not reach it: same picture, shorter shaders)
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { buildSpireVault, VolumetricPass, CZ as VCZ } from './spirevault.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(417);

const QS = location.search;
const qStay = /[?&]stay=(yes|no)\b/.exec(QS);
const STAY = qStay ? qStay[1] : (window.SCF_SAVE && window.SCF_SAVE.get('stayAnswer')) || '';
const qT = /[?&]t=(\d+(?:\.\d+)?)/.exec(QS);
if (window.SCF_SAVE) window.SCF_SAVE.set('ending', 'dawn');

/* ---------------- renderer (as in js/spire.js: the same room must look the same) ---------------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const LOW = !!(window.SCF_QUALITY && window.SCF_QUALITY.low), LITE = /[?&]lite\b/.test(QS) || LOW;   // LOW: a machine js/loading.js already found slow
const pickPR = () => LITE ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 1.75);
renderer.setPixelRatio(pickPR());
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   // nothing that throws a shadow moves: drawn once (needsUpdate)
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 7000); camera.rotation.order = 'YXZ';
const PR = renderer.getPixelRatio();
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.round(innerWidth * PR), Math.round(innerHeight * PR), { type: THREE.HalfFloatType, samples: LITE ? 0 : 4 }));
composer.setSize(innerWidth, innerHeight);   // (the target above is already in real pixels: without this every pass was made pixelRatio times too big)
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.62, 0.9); composer.addPass(bloomPass);
composer.addPass(new OutputPass());
// the print, as in js/spire.js; its push toward sea green (uTeal) lets go as the day comes
const GRADE = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uTeal: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uTeal; varying vec2 vUv;
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main(){
    vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 d = c * (0.0004 + r2 * 0.0035);
    vec3 col = vec3(texture2D(tDiffuse, vUv - d).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + d).b);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, col * vec3(0.90, 1.02, 1.0) + vec3(0.0, 0.004, 0.004), (1.0 - l) * 0.6 * uTeal);
    col = mix(vec3(l), col, 1.06);
    col *= 1.0 - 0.42 * smoothstep(0.12, 0.72, r2);
    col += (hash(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.022 * (1.0 - 0.6 * l);
    gl_FragColor = vec4(col, 1.0);
  }`,
});
composer.addPass(GRADE);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); });

/* ---------------- small helpers ---------------- */
const std = (o) => new THREE.MeshStandardMaterial(o);
const MONO = '"VT323","Courier New",monospace';
function fitText(g, s, x, y, px, maxW, face) { g.font = px + 'px ' + face; const w = g.measureText(s).width; if (w > maxW) g.font = Math.floor(px * maxW / w) + 'px ' + face; g.fillText(s, x, y); }
function cTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.g = g; return t; }
function addBox(parent, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
function bake(list) { return mergeGeometries(list.map(([g, m]) => { const c = g.index ? g.toNonIndexed() : g.clone(); c.applyMatrix4(m); return c; }), false); }
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));

/* ---------------- the measures (js/spire.js) ---------------- */
const RZ0 = 6;                              // the door
const CHZ = VCZ + 13.4;                     // the link chair, facing the spire
const CUZ = VCZ - 8.9;                      // the Kernel's housing, round the back
const CONX = 2.5, CONZ = VCZ + 10.5;        // the root terminal
const SEAT = new V3(0, 1.28, CHZ + 0.28), STAND = 1.62;
const ALT = 260;                            // how high the vault's floor is above the ground outside
const TH_W = 0.668;                         // where on the glass you end up (angle round the vault from the door): the middle of a pane
const SUN_AZ = 0.44, SUN_EL = 0.12;         // where the sun comes up (same angle), and how high the light that reaches in stands
const SUNH = new V3(Math.sin(SUN_AZ), 0, Math.cos(SUN_AZ));

/* ---------------- the vault ---------------- */
const MAT = {
  metal: std({ color: 0x2b2f35, roughness: 0.45, metalness: 0.8 }),
  dark: std({ color: 0x0d0f12, roughness: 0.5, metalness: 0.6 }),
  shell: new THREE.MeshPhysicalMaterial({ color: 0xe4e7ea, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  joint: std({ color: 0x23262c, roughness: 0.45, metalness: 0.7 }),
  lens: std({ color: 0x050607, roughness: 0.08, metalness: 0.9 }),
  ring: std({ color: 0x0a1414, roughness: 0.4 }),
  core: new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.12, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 }),
  seam: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  pink: new THREE.MeshBasicMaterial({ color: 0xff5fb4 }),
};
const LIST_TEX = cTex(1600, 600, () => {});   // the wide monitor in the spire's foot: here it carries the last line
const RACKS = [{ a: -Math.PI / 2, half: 0.62, r: 25.2 }, { a: Math.PI / 2, half: 0.62, r: 25.2 }];
const V = buildSpireVault({ scene, renderer, chairZ: CHZ, cubeZ: CUZ, console: { x: CONX, z: CONZ }, listTex: LIST_TEX, racks: RACKS, lite: LITE });
V.state.granted = true;
// here the glass can clear (uClear), and the round window with it; the iron of the cage throws shadows in the low sun
V.shell.material.transparent = true; V.shell.material.depthWrite = false; V.shell.renderOrder = -10;
V.oculus.material.transparent = true; V.oculus.material.depthWrite = false; V.oculus.renderOrder = -9;
for (const m of V.cage) m.castShadow = true;

// the door you came in by, long shut; LUCID CARE over it
{
  const l = addBox(scene, 1.8, 3.6, 0.25, MAT.metal, -0.9, 1.8, RZ0 + 0.05), r = addBox(scene, 1.8, 3.6, 0.25, MAT.metal, 0.9, 1.8, RZ0 + 0.05);
  for (const d of [l, r]) addBox(d, 0.04, 3.2, 0.27, MAT.dark, 0, 0, 0);
  const t = cTex(2048, 360, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#e9eef5'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '300 210px "Segoe UI","Helvetica Neue",Arial,sans-serif'; if (g.letterSpacing !== undefined) g.letterSpacing = '40px'; g.fillText('LUCID CARE', w / 2, h * 0.42);
    g.font = '400 46px "Segoe UI",Arial,sans-serif'; if (g.letterSpacing !== undefined) g.letterSpacing = '18px'; g.fillStyle = '#8b96a6'; g.fillText('KERNEL HEALTH SYSTEMS  ·  SPIRE NODE 01', w / 2, h * 0.86);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4 * 360 / 2048), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0x4f7a72 }));
  sign.position.set(0, 4.62, RZ0 + 0.19); sign.rotation.y = Math.PI; scene.add(sign);
}

/* ---------------- the racks: Dr. Lin, many times (the model and the places are js/spire.js's) ---------------- */
// here each still has its one eye lit, on standby, until the end
function linParts() {
  const S = [], J = [], L = [], E = [], G = [];   // shell, joints, lens, eye ring, and the light in the eye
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
  put(G, new THREE.CircleGeometry(0.036, 18), 0, 0.12, 0.1545, head);
  for (const s of [-1, 1]) {   // arms hang straight down
    const p = new THREE.Object3D(); p.position.set(s * 0.25, 1.46, 0); p.rotation.set(0.04, 0, s * 0.05); body.add(p);
    put(J, sph(0.06), 0, 0, 0, p); put(S, cap(0.048, 0.22), 0, -0.17, 0, p); put(J, sph(0.042), 0, -0.33, 0, p);
    put(S, cap(0.04, 0.2), 0, -0.48, 0, p); put(J, new THREE.BoxGeometry(0.06, 0.1, 0.035), 0, -0.64, 0, p);
  }
  put(J, cyl(0.02, 0.02, 0.5), 0, 1.98, -0.02, body);   // the hook rod it hangs by, out of the back of the neck
  root.updateMatrixWorld(true);
  const b = (arr) => bake(arr.map(([g, o]) => [g, o.matrixWorld]));
  return { shell: b(S), joint: b(J), lens: b(L), eye: b(E), glow: b(G) };
}
const LIN = linParts();
const ROBOTS = [];          // { off }: when each eye goes out
const EYE_ON = new THREE.Color(0.64, 1.88, 1.76).multiplyScalar(2.2);   // Dr. Lin cyan 0x52f0e0, bright
const RACK = { eyes: null, leds: null, lights: [], ledCol: [] };
{
  const slots = [], RR = 27.0, DA = 1.7 / RR;
  for (const s of [-1, 1]) for (const tier of [0.25, 3.75]) for (let j = 0; j < 18; j++) { const a = s * Math.PI / 2 + s * (j - 8.5) * DA; slots.push([Math.sin(a) * RR, tier, VCZ + Math.cos(a) * RR, a, j, tier > 1 ? 1 : 0]); }
  const n = slots.length + 1;   // and the one by the chair
  const inst = (geo, mat, shadow) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = shadow; m.receiveShadow = shadow; scene.add(m); return m; };
  const iS = inst(LIN.shell, MAT.shell, true), iJ = inst(LIN.joint, MAT.joint, true), iL = inst(LIN.lens, MAT.lens, true), iE = inst(LIN.eye, MAT.ring, false);
  const iG = inst(LIN.glow, new THREE.MeshBasicMaterial({ color: 0xffffff }), false); iG.userData.noAO = true; RACK.eyes = iG;
  const m = new THREE.Matrix4();
  slots.forEach(([x, y, z, a, j, row], i) => {
    m.copy(M4(x, y, z, 0, a + Math.PI, 0)); for (const im of [iS, iJ, iL, iE, iG]) im.setMatrixAt(i, m); iG.setColorAt(i, EYE_ON);
    // they go out from the far end toward the door, the upper row a beat behind
    ROBOTS.push({ off: 27.2 + (17 - j) * 0.3 + row * 0.16 + rnd() * 0.15, on: true });
  });
  // the one hanging by the chair, whose eye came on when you sat down: the first to go
  m.copy(M4(-4.2, 0.2, CHZ - 2.6, 0, 0.75, 0)); for (const im of [iS, iJ, iL, iE, iG]) im.setMatrixAt(n - 1, m); iG.setColorAt(n - 1, EYE_ON); ROBOTS.push({ off: 26.6, on: true });
  addBox(scene, 0.08, 7, 0.08, MAT.metal, -4.2, 5.5, CHZ - 2.62).castShadow = true;
  // the racks: posts, the rail each one hangs from, the upper catwalk with its rail, and a standby lamp per slot
  const parts = [], arc = (w, h, d, r, y, a) => parts.push([new THREE.BoxGeometry(w, h, d), M4(Math.sin(a) * r, y, VCZ + Math.cos(a) * r, 0, a - Math.PI / 2, 0)]);
  for (const s of [-1, 1]) for (let j = 0; j <= 18; j++) {
    const a = s * Math.PI / 2 + (j - 9) * DA;
    if (j % 2 === 0) { arc(0.12, 7.2, 0.12, RR - 1.1, 3.6, a); arc(0.12, 7.2, 0.12, RR + 1.2, 3.6, a); }
    if (j === 18) break;
    const am = a + DA / 2, seg = 1.76;
    for (const tier of [0.25, 3.75]) arc(0.1, 0.1, seg, RR + 0.05, tier + 2.15, am);
    arc(2.6, 0.06, seg, RR + 0.05, 3.55, am);
    arc(0.05, 0.05, seg, RR - 1.2, 4.6, am); arc(0.05, 0.05, seg, RR - 1.2, 4.1, am);
    arc(2.6, 0.12, seg, RR + 0.05, 0.06, am);
  }
  { const rk = new THREE.Mesh(bake(parts), MAT.metal); rk.castShadow = true; rk.receiveShadow = true; scene.add(rk); }
  const led = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0xffffff }), slots.length), c = new THREE.Color();
  slots.forEach(([x, y, z, a], i) => { led.setMatrixAt(i, M4(Math.sin(a) * (RR - 1.08), y + 2.0, VCZ + Math.cos(a) * (RR - 1.08), 0, a, 0)); c.setHex(rnd() < 0.08 ? 0xff3030 : 0x2dff7a).multiplyScalar(0.8); led.setColorAt(i, c); RACK.ledCol.push(c.clone()); });
  led.userData.noAO = true; scene.add(led); RACK.leds = led;
  // the low work light before each rack: out with the last eye
  for (const s of [-1, 1]) { const L = new THREE.PointLight(0x86ffd2, 42, 24, 2); L.position.set(s * (RR - 5.2), 1.5, VCZ); scene.add(L); RACK.lights.push(L); }
}

/* ---------------- the Kernel's housing, the chair, the terminal (js/spire.js) ---------------- */
const CORE = {};
{
  const g = new THREE.Group(); g.position.set(0, 0, CUZ); scene.add(g);
  addBox(g, 4.6, 0.4, 4.6, MAT.dark, 0, 0.2, 0);
  const cube = addBox(g, 3.2, 3.2, 3.2, MAT.core, 0, 2.0, 0); cube.castShadow = true; cube.receiveShadow = true;
  const seams = [];
  for (const y of [1.0, 2.0, 3.0]) seams.push([new THREE.BoxGeometry(3.23, 0.02, 3.23), M4(0, y, 0)]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) seams.push([new THREE.BoxGeometry(0.025, 3.2, 0.025), M4(sx * 1.605, 2, sz * 1.605)]);
  g.add(new THREE.Mesh(bake(seams), MAT.seam));
  CORE.light = new THREE.PointLight(0xff2222, 4, 11, 1.8); CORE.light.position.set(0, 2, -3); g.add(CORE.light);
}
const CHAIR = {};
{
  const g = new THREE.Group(); g.position.set(0, 0, CHZ); scene.add(g);   // it faces the spire (-z)
  const pad = std({ color: 0x1b1c20, roughness: 0.7 });
  addBox(g, 0.5, 0.45, 0.5, MAT.metal, 0, 0.225, 0);
  addBox(g, 0.7, 0.14, 0.75, pad, 0, 0.55, -0.05);
  const back = addBox(g, 0.7, 1.05, 0.14, pad, 0, 1.05, 0.4); back.rotation.x = -0.32;
  const rest = addBox(g, 0.32, 0.22, 0.12, pad, 0, 1.62, 0.6); rest.rotation.x = -0.32;
  const leg = addBox(g, 0.66, 0.12, 0.62, pad, 0, 0.42, -0.62); leg.rotation.x = 0.5;
  for (const s of [-1, 1]) addBox(g, 0.1, 0.08, 0.6, MAT.metal, s * 0.42, 0.78, 0.0);
  // (the two pink strips up the sides of its back are left off here: they stand a hand's width from your eyes, and you turn your head)
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.22, 64), MAT.pink); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; g.add(ring);
  CHAIR.light = new THREE.PointLight(0xff4fa8, 5, 7, 1.6); CHAIR.light.position.set(0, 1.2, 0.2); g.add(CHAIR.light);
  g.traverse((o) => { if (o.isMesh && o.material !== MAT.pink) { o.castShadow = true; o.receiveShadow = true; } });
  // the link that was in your head, drawn back up under the boom
  addBox(scene, 0.3, 0.26, 0.3, MAT.metal, V.boomEnd.x, V.boomEnd.y, V.boomEnd.z);
  const plug = new THREE.Group(); plug.position.set(0, 3.4, CHZ - 0.2); scene.add(plug);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), MAT.dark); cable.geometry.translate(0, 0.5, 0); cable.scale.y = V.boomEnd.y - 3.4; plug.add(cable);
  addBox(plug, 0.12, 0.16, 0.12, MAT.metal, 0, 0, 0);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.012, 0.12, 10), MAT.pink); tip.position.y = -0.13; plug.add(tip);
}
const CONSOLE = {};
{
  const g = new THREE.Group(); g.position.set(CONX, 0, CONZ); g.rotation.y = -0.14; scene.add(g);
  addBox(g, 1.3, 0.9, 0.6, MAT.dark, 0, 0.45, 0);
  addBox(g, 1.4, 0.05, 0.9, MAT.metal, 0, 0.92, 0.06);
  const tex = cTex(512, 340, () => {}); CONSOLE.tex = tex;
  const tube = V.crt(0.82, 0.545, tex, { gain: 1.6, depth: 0.5 }); tube.position.set(0, 1.37, 0.06); tube.rotation.x = -0.1; g.add(tube); CONSOLE.glass = tube.userData.glass;
  addBox(g, 0.5, 0.1, 0.36, MAT.dark, 0, 0.995, -0.1);
  addBox(g, 0.62, 0.025, 0.2, MAT.joint, 0, 0.96, 0.33);
  CONSOLE.light = new THREE.PointLight(0x7dffb0, 1.6, 3.5, 2); CONSOLE.light.position.set(0, 1.4, 0.5); g.add(CONSOLE.light);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}
function paintConsole() {
  const g = CONSOLE.tex.userData.g, W = 512, H = 340; g.fillStyle = '#020604'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#7dffb0'; g.textBaseline = 'top';
  ['LUCID CARE // SPIRE NODE 01', '', 'ROOT SESSION OPEN', 'KERNEL: NO PROCESS'].forEach((s, i) => fitText(g, s, 26, 26 + i * 44, 30, W - 52, MONO));
  V.scan(g, W, H); CONSOLE.tex.needsUpdate = true;
}
// the wide screen: one line, typed
let scrShown = '';
function drawScreen(text, cursorOn, k) {
  const key = text + (cursorOn ? '_' : '') + k.toFixed(2); if (key === scrShown) return; scrShown = key;
  const g = LIST_TEX.userData.g, W = 1600, H = 600;
  g.fillStyle = '#030607'; g.fillRect(0, 0, W, H);
  g.globalAlpha = k; g.textBaseline = 'top';
  g.fillStyle = '#0d1416'; g.fillRect(0, 0, W, 56); g.fillStyle = '#9fb3bb';
  fitText(g, 'LUCID CARE  /  ROOT', 30, 10, 38, W - 400, MONO); g.textAlign = 'right'; fitText(g, 'S-0417', W - 30, 10, 38, 300, MONO); g.textAlign = 'left';
  g.fillStyle = '#9ff7cf'; fitText(g, text, 70, 210, 168, W - 240, MONO);
  if (cursorOn) { const w = g.measureText(text).width; g.fillRect(70 + w + 14, 222, 62, 132); }
  g.globalAlpha = 1; V.scan(g, W, H); LIST_TEX.needsUpdate = true;
}

/* ---------------- outside: the field of towers, all round and far below ---------------- */
const NT = 30, SP = 42, GND = -ALT - 50;
// the colour of the air at the horizon (the sky's lowest band and what distance turns everything into): the same in every shader out here
const HAZE_GLSL = `
    vec3 hazeCol(float toward, float dawn){
      vec3 warm = mix(vec3(0.9, 0.25, 0.18), vec3(1.0, 0.62, 0.35), dawn);
      return vec3(0.012, 0.014, 0.03) + warm * dawn * (0.22 + 1.1 * pow(toward, 8.0)) + vec3(0.16, 0.24, 0.42) * dawn * dawn * 0.6;
    }`;
const towerGeo = new THREE.BoxGeometry(1, 1, 1); towerGeo.translate(0, 0.5, 0);
const towerMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uDawn: { value: 0 }, uSunUp: { value: 0 }, uHor: { value: new THREE.Color(1.0, 0.55, 0.32) }, uSun: { value: SUNH.clone() } },
  vertexShader: `
    attribute float aOff; attribute float aSeed;
    varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vS; varying float vOff; varying float vSeed;
    void main(){
      vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0);
      vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vOff = aOff; vSeed = aSeed;
      vL = position; vS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    uniform float uT; uniform float uDawn; uniform float uSunUp; uniform vec3 uHor; uniform vec3 uSun;
    varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vS; varying float vOff; varying float vSeed;
    float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    ${HAZE_GLSL}
    void main(){
      vec3 dir = vW - cameraPosition; float d = length(dir.xz);
      float side = step(0.5, 1.0 - abs(vN.y)), body = step(2.5, vS.x);        // the masts carry no windows
      float u = abs(vN.x) > 0.5 ? vW.z : vW.x;
      vec2 cell = vec2(u / 2.6, vW.y / 3.4);
      vec2 id = floor(cell), f = fract(cell);
      float fine = clamp(1.0 - max(fwidth(cell.x), fwidth(cell.y)) * 1.6, 0.0, 1.0);   // detail only where there are pixels for it
      // what they are made of: floors and mullions down the sides; on the roofs a parapet and the plant
      float wall = 1.0 - 0.45 * fine * body * (1.0 - smoothstep(0.1, 0.2, f.y) * smoothstep(0.06, 0.13, f.x));
      float edge = (0.5 - max(abs(vL.x), abs(vL.z))) * vS.x;
      vec2 rc = vW.xz / 3.6;
      float rfine = clamp(1.0 - max(fwidth(rc.x), fwidth(rc.y)) * 1.6, 0.0, 1.0);
      float roof = 1.0 + 0.5 * (1.0 - smoothstep(0.5, 0.9, edge)) - 0.5 * rfine * step(0.8, h21(floor(rc) + vSeed * 17.0)) * step(1.4, edge);
      vec3 alb = vec3(0.30, 0.29, 0.28) * (0.75 + 0.5 * vSeed) * mix(roof, wall, side);
      // light: next to none at night; then the sky's, cool from above and warm from the sun's side; then the sun itself on whatever stands above the rest
      vec3 sky = vec3(0.05, 0.07, 0.12) * uDawn * uDawn * (0.3 + 0.7 * clamp(vN.y, 0.0, 1.0)) + uHor * 0.07 * uDawn * (0.25 + 0.75 * clamp(dot(vN, uSun) * 0.5 + 0.5, 0.0, 1.0));
      float lit = clamp(dot(vN, uSun), 0.0, 1.0) * smoothstep(-70.0, -18.0, vW.y);
      vec3 col = vec3(0.012, 0.014, 0.018) + alb * (sky + uHor * 1.5 * uSunUp * lit);
      // the little lights: a grid on every side face, some lit
      float on = step(0.72, h21(id + vSeed * 31.7)) * side * body;
      float dot_ = smoothstep(0.32, 0.18, length(f - 0.5));
      float flick = 0.85 + 0.15 * sin(uT * (3.0 + h21(id) * 5.0) + vSeed * 40.0);
      float alive = 1.0 - smoothstep(vOff, vOff + 0.35, uT);
      vec3 lamp = mix(vec3(1.0, 0.2, 0.6), vec3(0.85, 0.9, 1.0), step(0.35, h21(id * 1.7)));
      col += lamp * on * dot_ * flick * alive * 4.5;
      // the air: thin up here, lying thick in the streets once there is light to see it by, bright where the sun is behind it
      float toward = clamp(dot(normalize(dir.xz), uSun.xz), 0.0, 1.0), low = smoothstep(-25.0, -210.0, vW.y);
      col = mix(col, hazeCol(toward, uDawn), 1.0 - exp(-d * (0.0008 + 0.0022 * low * uDawn)));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const T_DARK0 = 13.5, T_DARK1 = 25;   // the towers' lights go out between these, a column at a time
// the ground far below: only ever seen as the mist that lies on it
const groundMat = new THREE.ShaderMaterial({
  uniforms: { uDawn: towerMat.uniforms.uDawn, uSun: towerMat.uniforms.uSun },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform float uDawn; uniform vec3 uSun; varying vec3 vW;
    ${HAZE_GLSL}
    void main(){
      vec3 dir = vW - cameraPosition; float d = length(dir.xz), toward = clamp(dot(normalize(dir.xz), uSun.xz), 0.0, 1.0);
      vec3 col = mix(vec3(0.004, 0.004, 0.006), hazeCol(toward, uDawn), 1.0 - exp(-d * (0.0008 + 0.0022 * uDawn)));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
{
  const max = (2 * NT + 1) * (2 * NT + 1) * 3, towers = new THREE.InstancedMesh(towerGeo, towerMat, max);
  const aOff = new Float32Array(max), aSeed = new Float32Array(max), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let n = 0;
  const gx = Math.sin(TH_W) * 30.3, gz = VCZ + Math.cos(TH_W) * 30.3;   // about where you end up, at the glass
  const box = (x, z, w, top, off) => { m4.compose(new V3(x, GND, z), q, new V3(w, top - GND, w)); towers.setMatrixAt(n, m4); aOff[n] = off; aSeed[n] = rnd(); n++; };
  for (let ix = -NT; ix <= NT; ix++) for (let iz = -NT; iz <= NT; iz++) {
    const x = ix * SP + (rnd() - 0.5) * 30, z = VCZ + iz * SP + (rnd() - 0.5) * 30, d = Math.hypot(x, z - VCZ);
    if (d < 78) continue;   // the Spire's own foot
    // the near ones far below, the far ones a skyline just under the horizon
    const w = 11 + rnd() * 11; let top = -34 - 60 * Math.exp(-d / 260) - d * 0.012 + rnd() * 40;
    // a few of the far ones stand well above the rest (never across the sunrise as seen from the glass, never as high as this one)
    if (d > 320 && rnd() < 0.08 && Math.abs(Math.atan2(x - gx, z - gz) - SUN_AZ) > 0.09) top = Math.min(top + (18 + rnd() * 50) * Math.min(1, d / 700), d * 0.045);
    // a column at a time, across the field toward where the sun will come up; each column takes a breath down its length
    const off = T_DARK0 + ((iz + NT) / (2 * NT)) * (T_DARK1 - T_DARK0 - 1.2) + ((ix + NT) / (2 * NT)) * 0.6 + rnd() * 0.25;
    box(x, z, w, top, off);
    // a narrower stage on top of most, a mast on some
    if (rnd() < 0.6) { const w2 = w * (0.45 + rnd() * 0.3); top += 5 + rnd() * 16; box(x + (rnd() - 0.5) * (w - w2), z + (rnd() - 0.5) * (w - w2), w2, top, off); }
    if (rnd() < 0.22) box(x + (rnd() - 0.5) * w * 0.4, z + (rnd() - 0.5) * w * 0.4, 1.3, top + 10 + rnd() * 26, off);
  }
  towers.count = n;
  towerGeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(aOff, 1));
  towerGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
  towers.frustumCulled = false; towers.userData.noAO = true; scene.add(towers);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), groundMat); g.rotation.x = -Math.PI / 2; g.position.y = GND; g.userData.noAO = true; scene.add(g);
}

/* ---------------- the sky ---------------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uT: { value: 0 }, uDawn: { value: 0 }, uFlash: { value: 0 }, uSun: { value: SUNH.clone() }, uSunY: { value: -0.034 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `
    uniform float uT; uniform float uDawn; uniform float uFlash; uniform float uSunY; uniform vec3 uSun; varying vec3 vDir;
    float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){
      vec3 vD = normalize(vDir);   // per pixel: the sun is far too small for a direction interpolated across the sphere's faces
      float y = vD.y, toward = clamp(dot(normalize(vec3(vD.x, 0.0, vD.z) + 1e-5), uSun), 0.0, 1.0);
      vec3 night = mix(vec3(0.012, 0.014, 0.03), vec3(0.002, 0.003, 0.008), clamp(y * 2.0, 0.0, 1.0));
      // the flashes the Spire threw over everything: a pale sheet from overhead
      night += vec3(0.25, 0.08, 0.12) * uFlash * (0.4 + 0.6 * clamp(y, 0.0, 1.0));
      // stars, going as the light comes
      vec3 sp = floor(vD * 420.0); float s = step(0.9975, h31(sp)) * clamp(y * 3.0, 0.0, 1.0) * (1.0 - uDawn * 0.9);
      night += vec3(s) * 0.9;
      // dawn: a band low on the horizon where the sun will be, warm, then the whole lower sky lifts toward blue
      float band = exp(-max(y + 0.02, 0.0) * mix(14.0, 5.0, uDawn)) * (0.22 + 1.1 * pow(toward, 8.0));   // (the same as hazeCol in the towers' shader, so they fade into it)
      vec3 warm = mix(vec3(0.9, 0.25, 0.18), vec3(1.0, 0.62, 0.35), uDawn);
      vec3 col = night + warm * band * uDawn;
      col += vec3(0.16, 0.24, 0.42) * uDawn * uDawn * clamp(1.0 - y, 0.0, 1.0) * 0.6;
      // the sun itself: up over the edge of the world (which from this height lies a little under eye level), red at first
      vec3 sd = normalize(vec3(uSun.x, uSunY, uSun.z)); float sdot = max(dot(vD, sd), 0.0), over = smoothstep(-0.0115, -0.0085, vD.y), up = smoothstep(-0.03, -0.018, uSunY);
      vec3 sunc = mix(vec3(1.0, 0.26, 0.06), vec3(1.0, 0.56, 0.22), smoothstep(-0.02, 0.016, uSunY));
      col += sunc * (pow(sdot, 2500.0) * 2.5 + pow(sdot, 220.0) * 0.5) * up;
      col += sunc * 30.0 * smoothstep(0.99990, 0.99996, sdot) * over;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
{ const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), skyMat); sky.userData.noAO = true; sky.frustumCulled = false; scene.add(sky); }

/* ---------------- the low sun: the only warm light this place has ever had ---------------- */
const dawnLight = new THREE.DirectionalLight(0xffb27a, 0);
{
  const tgt = new V3(0, 26, VCZ), dir = new V3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), Math.cos(SUN_AZ) * Math.cos(SUN_EL));
  dawnLight.position.copy(tgt).addScaledVector(dir, 150); dawnLight.target.position.copy(tgt); scene.add(dawnLight); scene.add(dawnLight.target);
  dawnLight.castShadow = true; const sz = LITE ? 2048 : 4096; dawnLight.shadow.mapSize.set(sz, sz);
  const c = dawnLight.shadow.camera; c.left = -48; c.right = 48; c.top = 52; c.bottom = -34; c.near = 90; c.far = 215; c.updateProjectionMatrix();
  dawnLight.shadow.bias = -0.0004; dawnLight.shadow.normalBias = 0.05; dawnLight.shadow.radius = 2.5;
}

/* ---------------- the air (js/spire.js), with the low sun in it ---------------- */
let GTAO = null;
if (!LITE) {
  GTAO = new GTAOPass(scene, camera, Math.round(innerWidth * PR), Math.round(innerHeight * PR));
  GTAO.output = GTAOPass.OUTPUT.Default; GTAO.blendIntensity = 0.95;
  GTAO.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.3, thickness: 1.2, scale: 1.0, samples: 16, distanceFallOff: 1.0 });
  GTAO.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
  const ov = GTAO.overrideVisibility.bind(GTAO);
  GTAO.overrideVisibility = function () { ov(); scene.traverse((o) => { if (o.userData.noAO || (o.isMesh && o.material && o.material.transparent)) o.visible = false; }); };
  composer.insertPass(GTAO, 1);
}
const VOL = new VolumetricPass({ camera, scene, spot: V.lights.spot, cookie: V.rose, points: V.points, sun: dawnLight, depth: GTAO ? () => GTAO.depthTexture : null });
VOL.sunK = 0.034;
composer.insertPass(VOL, GTAO ? 2 : 1);

/* ---------------- your face in the glass ---------------- */
// only for whoever said yes to staying: faint, smiling. Drawn where a reflection would be (as far behind the glass as you are in front).
let face = null;
if (STAY === 'yes') {
  // light only (a reflection adds, it never darkens): black is nothing. Head and shoulders, the low sun on the right of it.
  const t = cTex(512, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(5px)';
    let gr = g.createLinearGradient(40, 0, 472, 0); gr.addColorStop(0, '#141518'); gr.addColorStop(0.7, '#6b5a50'); gr.addColorStop(1, '#4a3d37');
    g.fillStyle = gr; g.beginPath(); g.moveTo(34, 530); g.bezierCurveTo(40, 404, 130, 374, 214, 354); g.lineTo(298, 354); g.bezierCurveTo(382, 374, 472, 404, 478, 530); g.closePath(); g.fill();
    gr = g.createLinearGradient(222, 0, 290, 0); gr.addColorStop(0, '#211815'); gr.addColorStop(0.75, '#7a5a4a'); gr.addColorStop(1, '#58413a');
    g.fillStyle = gr; g.fillRect(222, 286, 68, 84);
    gr = g.createRadialGradient(274, 200, 8, 260, 206, 124); gr.addColorStop(0, '#c89c82'); gr.addColorStop(0.6, '#94705c'); gr.addColorStop(1, '#3a2a24');
    g.fillStyle = gr; g.beginPath(); g.ellipse(256, 212, 78, 104, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#090706'; g.beginPath(); g.ellipse(256, 152, 86, 64, 0, Math.PI, Math.PI * 2); g.fill();                                     // hair
    g.filter = 'blur(3px)';
    g.fillStyle = '#2a1c18'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(256 + s * 32, 206, 15, 7, 0, 0, Math.PI * 2); g.fill(); }        // eyes
    g.strokeStyle = '#3a2822'; g.lineCap = 'round'; g.lineWidth = 4;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * 17, 190); g.quadraticCurveTo(256 + s * 34, 183, 256 + s * 50, 191); g.stroke(); }   // brows
    g.strokeStyle = '#5a4036'; g.lineWidth = 5; g.beginPath(); g.moveTo(249, 222); g.quadraticCurveTo(246, 244, 258, 247); g.stroke();              // the shadow beside the nose
    g.strokeStyle = '#33221d'; g.lineWidth = 4; g.beginPath(); g.moveTo(230, 266); g.quadraticCurveTo(256, 281, 282, 266); g.stroke();              // the mouth, its corners just lifted
    g.filter = 'none';
    // nothing at the edges
    const m = g.createRadialGradient(256, 250, 150, 256, 250, 262); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
  });
  face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  face.renderOrder = 4; face.userData.noAO = true; scene.add(face);
}

/* ---------------- overlays ---------------- */
const white = document.getElementById('white'), black = document.getElementById('black'), title = document.getElementById('title'), back = document.getElementById('back');

/* ---------------- the timeline ---------------- */
// 0-3 the white thins (eyes open)  3-7 the wide screen types; the dial above it goes to snow, then dark  7-10 eyes up to the round window
// 10-13 its light stutters and dies; the glass clears, the night is out there  13-18 head down and round to the racks and the glass behind them
// 13.5-25 the towers go dark, a column at a time  15-51 the dawn comes  27-33 the robots' eyes go out  33-36 back to the dead spire, the sun on it
// 36-48 stand, turn, walk to the glass  48-54 the dawn (and the face, if yes)  54 black  56 the name  57 the achievement  61 "E" back to the menu
const T_END = 54;
const LOOK = [   // [time, yaw, pitch]
  [0, 0, 0.30], [3, 0, 0.33], [6.8, 0, 0.36], [9.8, 0, 1.0], [13.4, 0.02, 0.96], [18, -1.5, 0.06], [26, -1.5, 0.05], [32.6, -1.42, 0.09],
  [35.6, -0.12, 0.3], [36.6, -0.12, 0.27], [39.6, -2.17, 0.03], [46, -2.17, 0.0], [48.4, -Math.PI + TH_W, 0.03], [T_END, -Math.PI + TH_W, 0.02],
];
function lookAt(t) {
  let i = 0; while (i < LOOK.length - 2 && t > LOOK[i + 1][0]) i++;
  const [t0, y0, p0] = LOOK[i], [t1, y1, p1] = LOOK[i + 1], k = sstep(t0, t1, t);
  return [lerp(y0, y1, k), lerp(p0, p1, k)];
}
const R_GLASS = V.domeR(STAND) - 0.52;   // where you stop: close enough to the glass to see yourself in it
const GLASS = new V3(Math.sin(TH_W) * R_GLASS, STAND, VCZ + Math.cos(TH_W) * R_GLASS);
const WALK = [SEAT.clone(), new V3(0.05, STAND - 0.06, CHZ - 0.25), new V3(0.75, STAND, CHZ - 0.95), new V3(2.2, STAND, CHZ - 0.5), new V3(4.6, STAND, CHZ + 1.2), GLASS.clone().lerp(new V3(4.6, STAND, CHZ + 1.2), 0.45), GLASS];
const walkCurve = new THREE.CatmullRomCurve3(WALK, false, 'centripetal'), WALK_LEN = walkCurve.getLength();
const T_UP = 36.4, T_AT = 48;
function bodyAt(t, out) {
  if (t < T_UP) return out.copy(SEAT);
  // off the mark gently, then a steady walk, then slowing to the glass
  const u = clamp((t - T_UP) / (T_AT - T_UP), 0, 1), k = u < 0.14 ? u * u / 0.28 * (1 / 0.86) : u > 0.86 ? 1 - (1 - u) * (1 - u) / 0.28 * (1 / 0.86) : (u - 0.07) / 0.86;
  walkCurve.getPointAt(clamp(k, 0, 1), out);
  out.y += Math.sin(k * WALK_LEN / 0.72 * Math.PI) * 0.022 * Math.sin(Math.min(1, k * 8) * Math.PI / 2) * sstep(1, 0.93, k);   // the steps
  return out;
}
// while the Spire still has hold, the round window's light jumps and sags
const flashes = []; { let t = 0.4; while (t < 12.2) { flashes.push(t); t += 0.6 + rnd() * 1.6; } }
function flashAt(t) { let f = 0; for (const s of flashes) { const d = t - s; if (d >= 0 && d < 0.6) f = Math.max(f, Math.exp(-d * 7) * (d < 0.04 ? d / 0.04 : 1)); } return f; }

// the small screens in the spire go out one after another; the big dial first
const DIAL0 = 4.6, DIAL1 = 7.4;
const SCREENS = V.screens.filter((s) => s !== V.main).map((s) => ({ s, mat: s.mon.userData.glass.material, gain: s.mon.userData.glass.material.emissiveIntensity, lamp: s.mon.children.find((c) => c.isPointLight) || null, die: 9 + rnd() * 15 }));
for (const e of SCREENS) if (e.lamp) e.lampI = e.lamp.intensity;
const MAIN = { mat: V.main.mon.userData.glass.material, gain: V.main.mon.userData.glass.material.emissiveIntensity, lightI: V.lights.main.intensity };
const LISTM = { mat: V.list.userData.glass.material, gain: V.list.userData.glass.material.emissiveIntensity, lightI: V.lights.list.intensity };
// the haze's own little glows belong to those screens: each to the nearest
{ const p = new V3(); scene.updateMatrixWorld(true);
  for (const pt of V.points) { if (pt === V.sparkPoint) continue; let best = null, bd = 1e9; const all = [{ k: 'main', o: V.main.mon }, { k: 'list', o: V.list }].concat(SCREENS.map((e) => ({ k: e, o: e.s.mon })));
    for (const c of all) { const d = c.o.getWorldPosition(p).distanceTo(pt.pos); if (d < bd) { bd = d; best = c.k; } } pt.owner = best; } }
const LEDS = V.leds.material.color;
// what the surfaces mirror: the vault as it was (teal) until its light is gone, then the vault in the low sun
const ENV = { a: null, b: null, mats: [] };
const HEMI = V.lights.hemi, AMB = VOL.march.uniforms.uAmb.value;
const C_TEAL = new THREE.Color(0x1c4a44), C_TEALG = new THREE.Color(0x020403);
const CON_GAIN = CONSOLE.glass.material.emissiveIntensity;

// everything in the room that depends on the time, set for time t (the loop calls it every frame; the warm-up calls it for two moments)
function applyState(t, dt) {
  const flash = flashAt(t);
  // the round window: its light sags with every flash, stutters from 10 s, is gone by 12.6
  const stut = t > 10 && t < 12.6 ? (Math.sin(t * 47) > 0.2 ? 1 : 0.25) : 1;
  const power = (1 - sstep(10.2, 12.6, t)) * (1 - 0.45 * flash) * stut;
  const a = 1 - sstep(10.2, 12.6, t);                 // how much of the old teal is left in the air
  const clear = sstep(10.8, 14.6, t), dawn = sstep(15, 51, t);
  V.state.power = power; V.state.dead = t > 9; V.state.off = t < DIAL0 ? 0 : t < DIAL1 ? 0.5 : 1;
  V.shell.material.uniforms.uClear.value = clear; V.oculus.material.opacity = 1 - 0.95 * clear;
  // the screens
  MAIN.mat.emissiveIntensity = MAIN.gain * (t < DIAL1 ? 1 : 1 - 0.85 * sstep(DIAL1, DIAL1 + 14, t)); V.lights.main.intensity = MAIN.lightI * (t < DIAL0 ? 1 : t < DIAL1 ? 0.75 : 0.02);
  const lk = sstep(2.6, 3.2, t) * (1 - 0.6 * sstep(33, 46, t)); LISTM.mat.emissiveIntensity = LISTM.gain; V.lights.list.intensity = LISTM.lightI * lk * 0.7;
  for (const e of SCREENS) { const k = t < e.die ? 1 : t < e.die + 0.45 ? (Math.sin(t * 70 + e.die * 9) > 0 ? 0.9 : 0.15) : 0; e.k = k; e.mat.emissiveIntensity = e.gain * k; if (e.lamp) e.lamp.intensity = e.lampI * k; }
  for (const pt of V.points) { if (pt === V.sparkPoint) continue; pt.k = pt.owner === 'main' ? (t < DIAL0 ? 1 : t < DIAL1 ? 0.75 : 0.02) : pt.owner === 'list' ? lk * 0.7 : pt.owner.k; }
  CONSOLE.glass.material.emissiveIntensity = CON_GAIN * (1 - 0.5 * sstep(33, 46, t)); CONSOLE.light.intensity = 1.6 * (1 - 0.5 * sstep(33, 46, t));
  LEDS.setScalar(1 - 0.9 * sstep(10, 26, t));
  // the chair lets go of its pink; the housing's seams go out
  const pk = 1 - sstep(4, 20, t); MAT.pink.color.setRGB(0.06 + 0.94 * pk, 0.03 + 0.34 * pk, 0.05 + 0.66 * pk); CHAIR.light.intensity = 5 * pk;
  const ck = 1 - sstep(2, 10, t); MAT.seam.color.setRGB(0.03 + 0.97 * ck, 0.165 * ck, 0.165 * ck); CORE.light.intensity = 4 * ck;
  // the eyes on the racks
  let dirty = false;
  ROBOTS.forEach((r, i) => {
    const k = 1 - sstep(r.off, r.off + 0.5, t), fl = t > r.off && t < r.off + 0.5 ? (Math.sin(t * 60 + r.off) > 0 ? 1 : 0.4) : 1, v = k * fl;
    if (r.v !== v) { r.v = v; dirty = true; _c.copy(EYE_ON).multiplyScalar(v).addScalar(0.004); RACK.eyes.setColorAt(i, _c); if (i < RACK.ledCol.length) { _c.copy(RACK.ledCol[i]).multiplyScalar(0.08 + 0.92 * v); RACK.leds.setColorAt(i, _c); } }
  });
  if (dirty) { RACK.eyes.instanceColor.needsUpdate = true; RACK.leds.instanceColor.needsUpdate = true; }
  const rk = 1 - sstep(27.5, 33.2, t); for (const L of RACK.lights) L.intensity = 42 * rk;
  // outside
  const sunY = -0.034 + 0.052 * sstep(22, T_END, t), sunUp = sstep(-0.0235, 0.003, sunY);   // the sun's height (its top edge shows at -0.0235), and how much of it is over the edge
  towerMat.uniforms.uT.value = t; towerMat.uniforms.uDawn.value = dawn; towerMat.uniforms.uSunUp.value = sunUp; skyMat.uniforms.uSunY.value = sunY;
  skyMat.uniforms.uT.value = t; skyMat.uniforms.uDawn.value = dawn; skyMat.uniforms.uFlash.value = flash;
  dawnLight.intensity = 5.2 * sunUp;
  // the air and the fill: teal while the window burns, almost nothing in the night, then the day's own colours
  const n = (1 - a) * (1 - dawn);
  HEMI.color.setRGB(C_TEAL.r * a + 0.012 * n + 0.42 * dawn, C_TEAL.g * a + 0.015 * n + 0.36 * dawn, C_TEAL.b * a + 0.026 * n + 0.42 * dawn);
  HEMI.groundColor.setRGB(C_TEALG.r * a + 0.13 * dawn, C_TEALG.g * a + 0.075 * dawn, C_TEALG.b * a + 0.05 * dawn);
  HEMI.intensity = 0.55 + 0.5 * dawn;
  AMB.setRGB(0.026 * a + 0.002 * n + 0.085 * dawn, 0.115 * a + 0.003 * n + 0.058 * dawn, 0.098 * a + 0.005 * n + 0.05 * dawn);
  GRADE.uniforms.uTeal.value = a + (1 - a) * (1 - dawn) * 0.5;
  // reflections
  if (ENV.a) { const wantB = t >= 13.6, env = wantB ? ENV.b : ENV.a; if (scene.environment !== env) scene.environment = env; const ek = wantB ? dawn * (0.3 + 0.7 * dawn) : a * (0.75 + 0.25 * power); for (const m of ENV.mats) m[0].envMapIntensity = m[1] * ek; }
  // the screen
  const typed = 'KERNEL: NO PROCESS'.slice(0, Math.floor(clamp((t - 3.4) / 1.6, 0, 1) * 18));
  drawScreen(typed, Math.floor(t * 2) % 2 === 0, lk);
}
const _c = new THREE.Color();

// a little freedom for the eyes: the mouse looks around a bit, never away from what the scene shows
let mx = 0, my = 0, lx = 0, ly = 0, moved = false;
addEventListener('mousemove', (e) => { moved = true; mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; });

/* ---------------- sound ---------------- */
// Made as in js/spire.js, the same room: its mains hum and moving air, for as long as the Spire is alive. The hum stops dead with the dial, the
// round window dies with one dull knock, the small screens and the eyes on the racks go with a faint click each; then nothing. The dawn brings
// a light wind and one long chord, held over the black. The volume setting is js/settings.js's.
const AU = { ac: null, nb: null, g: {}, at: 0, last: -9 };
function audioOn() {
  if (AU.ac) { if (AU.ac.state === 'suspended') AU.ac.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try { AU.ac = new A(); } catch (e) { return; }
  const ac = AU.ac; AU.nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); { const d = AU.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const bus = () => { const g = ac.createGain(); g.gain.value = 0; g.connect(ac.destination); return g; };
  AU.g.hum = bus(); for (const [f, v] of [[50, 0.05], [100, 0.022], [150, 0.008]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(AU.g.hum); o.start(); }
  for (const [k, type, f] of [['air', 'lowpass', 500], ['snow', 'bandpass', 3200], ['wind', 'lowpass', 340]]) {
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(); s.buffer = AU.nb; s.loop = true; fl.type = type; fl.frequency.value = f; AU.g[k] = bus(); s.connect(fl); fl.connect(AU.g[k]); s.start();
    if (k === 'wind') { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 0.11; g.gain.value = 120; o.connect(g); g.connect(fl.frequency); o.start(); }   // (it comes and goes)
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, audioOn);   // (a browser may hold sound back until you touch something)
function hit(f0, f1, dur, vol, type, noise) {   // one short sound: a falling tone, and the knock of it
  const ac = AU.ac, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  if (!noise) return;
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), n = ac.createGain(); s.buffer = AU.nb; fl.type = 'lowpass'; fl.frequency.value = noise; n.gain.setValueAtTime(vol * 0.5, t); n.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.8);
  s.connect(fl); fl.connect(n); n.connect(ac.destination); s.start(t); s.stop(t + dur);
}
function chord() {   // the fight's D minor, in major at last: low strings first, the upper notes one after another; 24 s, over the black and the name
  const ac = AU.ac, t = ac.currentTime, lp = ac.createBiquadFilter(), out = ac.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(1500, t + 11); lp.connect(out); out.connect(ac.destination);
  out.gain.setValueAtTime(1, t); out.gain.setValueAtTime(1, t + 15); out.gain.linearRampToValueAtTime(0.0001, t + 24);
  [[38, 0, 0.02], [45, 0.8, 0.015], [50, 1.8, 0.014], [54, 3.6, 0.011], [57, 5.0, 0.01], [64, 7.5, 0.006], [66, 9.5, 0.005]].forEach(([n, d, v]) => {
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(v, t + d + 5); g.connect(lp);
    for (const c of [-5, 4]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12); o.detune.value = c; o.connect(g); o.start(t); o.stop(t + 24.1); }
  });
}
function soundTick(t0, t) {   // t0: the moment of the last frame
  const ac = AU.ac; if (!ac || ac.state !== 'running') return; const now = ac.currentTime, by = (T) => t0 < T && t >= T;
  if (now - AU.at > 0.08) {
    AU.at = now; const set = (k, v, tc) => AU.g[k].gain.setTargetAtTime(v, now, tc);
    set('hum', t < DIAL1 ? sstep(0, 2.5, t) * (t < DIAL0 ? 1 : 0.8 + 0.2 * Math.sin(t * 31)) : 0, t < DIAL1 ? 0.12 : 0.012);
    set('snow', t > DIAL0 && t < DIAL1 ? 0.02 : 0, 0.03); set('air', t < 12.6 ? 0.025 * sstep(0, 3, t) : 0, t < 12.6 ? 0.4 : 0.2);
    set('wind', 0.055 * sstep(34, 50, t) * (1 - 0.6 * sstep(T_END, T_END + 6, t)), 0.5);
  }
  if (by(DIAL1)) hit(130, 34, 0.35, 0.12, 'sine', 500);
  if (by(12.6)) hit(66, 30, 0.9, 0.4, 'sine', 260);
  if (now - AU.last > 0.07 && (SCREENS.some((e) => by(e.die + 0.45)) || ROBOTS.some((r) => by(r.off + 0.5)))) { AU.last = now; hit(1900 + 500 * Math.random(), 900, 0.035, 0.012, 'square'); }
  if (by(43)) chord();
}

let clock = qT ? parseFloat(qT[1]) : 0, last = -1, ended = false, achDone = false, backOn = false, time = 0, HOLD = null, blackAt = Infinity;
const _p = new V3(), _n = new V3();
function drawVault(t, dt) {
  applyState(t, dt);

  // you
  bodyAt(t, _p); camera.position.copy(_p);
  let [yaw, pitch] = lookAt(t);
  const free = moved && t > 3 && t < T_END ? 1 : 0;
  lx += (mx * free - lx) * Math.min(1, dt * 3); ly += (my * free - ly) * Math.min(1, dt * 3);
  if (HOLD) { camera.position.set(HOLD.x, HOLD.y, HOLD.z); yaw = HOLD.yaw; pitch = HOLD.pitch; lx = ly = 0; }
  camera.rotation.set(pitch - ly * 0.18, yaw - lx * 0.35, 0);
  V.tick(dt, time, camera); GRADE.uniforms.uTime.value = time;

  // the face in the glass: where your reflection would be (as far outside the glass as you stand inside it, straight out from the vault's middle)
  if (face) {
    _n.set(camera.position.x, 0, camera.position.z - VCZ); const r = _n.length() || 1; _n.multiplyScalar(1 / r);
    const out = Math.max(0.2, V.domeR(camera.position.y) - r);
    face.position.copy(camera.position).addScaledVector(_n, 2 * out + 0.02); face.position.y -= 0.05;
    face.rotation.set(0, Math.atan2(-_n.x, -_n.z), 0);
    face.material.opacity = 0.5 * sstep(T_AT + 0.6, T_AT + 3, t) * (1 - sstep(T_END - 0.6, T_END, t));
  }

  composer.render(dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  const t0 = clock;
  if (!(window.SCF_LOADING && window.SCF_LOADING.active)) { if (!AU.ac) audioOn(); clock += dt; }
  const t = clock; soundTick(t0, t);

  // eyes open out of the white the fight ended in
  white.style.opacity = (1 - sstep(0.2, 3.2, t)).toFixed(3);

  const out = time - blackAt > 2;   // the black has closed over everything (1.6 s, ending.html): no need to go on drawing the vault behind it
  if (!out) drawVault(t, dt);

  // the end: black, the name, the achievement, then a way out
  if (t > T_END && !ended) { ended = true; blackAt = time; black.classList.add('on'); }
  if (t > T_END + 2.2) title.classList.add('on');
  if (t > T_END + 3.2 && !achDone) { achDone = true; if (window.SCF_ACH) window.SCF_ACH.unlock('dawn'); const SV = window.SCF_SAVE; if (SV && SV.get('scene') === 'ending') SV.set('scene', 'spire'); }   // (seen to the end: Continue goes to the Spire again, js/endingroute.js)
  if (t > T_END + 7 && !backOn) { backOn = true; back.classList.add('on'); }
}

/* ---------------- before the first frame: reflections, shadows, every shader built behind the loading screen ---------------- */
paintConsole(); drawScreen('', false, 0);
document.fonts && document.fonts.load && document.fonts.load('40px "VT323"').then(() => { paintConsole(); scrShown = ''; }).catch(() => {});
scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m.isMeshStandardMaterial && !ENV.mats.some((e) => e[0] === m)) ENV.mats.push([m, m.envMapIntensity]); });
function captureEnv() {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 6500, rt); cc.position.set(0, 2.2, CHZ + 3); scene.add(cc);
  renderer.shadowMap.needsUpdate = true; cc.update(renderer, scene); scene.remove(cc);
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose(); renderer.setRenderTarget(null); return tex;
}
try {
  camera.position.copy(SEAT); camera.updateMatrixWorld();
  applyState(T_END - 1, 0); V.tick(0, 0, camera); const b = captureEnv();     // the vault in the low sun
  applyState(0, 0); V.tick(0, 0, camera); const a = captureEnv();             // the vault as you left it
  ENV.a = a; ENV.b = b; scene.environment = a;
} catch (e) { console.error('[ending] env', e && e.message); }
renderer.shadowMap.needsUpdate = true;
{
  const jobs = [], target = renderer.getRenderTarget(); V.showAll(true);
  try { renderer.setRenderTarget(composer.readBuffer); jobs.push(renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera))); } catch (e) {} finally { renderer.setRenderTarget(target); }
  const warm = Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 15000))]).catch(() => {}).then(() => {
    V.showAll(false); camera.position.copy(SEAT); camera.rotation.set(0.3, 0, 0); camera.updateMatrixWorld();
    try { applyState(T_END - 1, 0); V.tick(0.016, 0, camera); composer.render(0.016); applyState(clock, 0); V.tick(0.016, 0, camera); composer.render(0.016); } catch (e) { console.error('[ending] warm', e && e.message); }
  });
  if (window.SCF_LOADING && window.SCF_LOADING.hold) window.SCF_LOADING.hold(warm); window.__warm = warm;
}
requestAnimationFrame(frame);
addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && backOn) { if (window.scfGo) window.scfGo('index.html'); else location.href = 'index.html'; }
});
window.__end = { AU, get t() { return clock; }, set t(v) { clock = v; }, STAY, V, VOL, camera, scene, renderer, T_END,
  view(x, y, z, yaw, pitch) { HOLD = x === undefined ? null : { x, y, z, yaw: yaw || 0, pitch: pitch || 0 }; } };   // view(): hold the camera somewhere (testing); view() lets go
