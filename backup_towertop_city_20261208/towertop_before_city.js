// The roof of the Black Tower, and the cable car to the Spire (towertop.html). Comes after The Deep: at the end of The Long Hangar the
// gantry is a freight lift, and it goes up, for a long time, through a square shaft in the dark. A hatch opens over your head and the rain
// comes in. Then you are on top of the tower, at night: on every side, as far as you can see, thousands of towers the same as this one, every
// one covered in small pink lights. All the flashes in the sky come from one place, straight ahead: a tower far taller than the rest, the
// Spire, with a red square of light pulsing at its top. A cable runs from the edge of this roof to it. The car is waiting.
// The ride takes about a minute, first person, the head free: machines walk between the towers far below with lights on the ground under
// them, and in the openings of the nearer towers the pods beat, pink. Nobody says anything. At the far end a deck on the side of the Spire
// and a big sealed door, LUCID CARE over it. E opens it, and the control room is another page (spire.html, built elsewhere).
// Always first person. No fighting here. English only on screen.
// Testing: towertop.html#roof (on the roof, lift done), #ride (in the car, leaving), #door (on the Spire deck). window.__top in the console.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// a run that speeds up, keeps going, and slows down: 0..1 over T seconds (ta to get going, td to stop)
function run01(t, T, ta, td) {
  t = clamp(t, 0, T); const v = 1 / (T - ta / 2 - td / 2);
  if (t < ta) return 0.5 * v * t * t / ta;
  if (t < T - td) return v * (ta / 2 + (t - ta));
  const u = T - t; return 1 - 0.5 * v * u * u / td;
}

/* ---------------- measures (metres) ---------------- */
const ROOF_R = 40.2, WALK_R = 38.9, EYE = 1.62;
const LIFT = { x: 0, z: 12, from: -150, T: 27, half: 1.8 };   // the shaft, where the lift comes up from, how long it takes
const CAR_A = new V3(0, 0, -46.5), CAR_B = new V3(0, 30, -1416), SAG = 70, RIDE_T = 64, HANG = 3.8;   // the car's floor at each end; the cable's sag
const SPIRE = { x: 0, z: -1500, r: 70, top: 900, cube: 960 };
const DECK_Y = 30, DOOR_Z = -1429;
const GROUND_Y = -320;
const carFloor = (s, out) => out.set(lerp(CAR_A.x, CAR_B.x, s), lerp(CAR_A.y, CAR_B.y, s) - SAG * 4 * s * (1 - s), lerp(CAR_A.z, CAR_B.z, s));

/* ---------------- renderer ---------------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const pickPR = () => Math.min(window.devicePixelRatio || 1, Math.sqrt(2.2e6 / Math.max(1, innerWidth * innerHeight)), 1.5);
renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070303);
scene.fog = new THREE.FogExp2(0x0b0707, 0.0016);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 14000); camera.rotation.order = 'YXZ';
scene.add(camera);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.75, 0.55, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
addEventListener('resize', () => { renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------------- shared shader pieces ---------------- */
const U = { uTime: { value: 0 }, uFlash: { value: 0 }, uPulse: { value: 0 }, uRing: { value: 0 }, uRingA: { value: 0 }, uInCar: { value: 0 },
  uSpire: { value: new V3(SPIRE.x, SPIRE.cube, SPIRE.z) }, uSpot: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, 0)) } };
const COMMON = `
uniform float uTime, uFlash, uPulse, uRing, uRingA, uInCar; uniform vec3 uSpire;
const float PI = 3.14159265, TAU = 6.2831853;
float hash1(float n){ return fract(sin(n) * 43758.5453); }
float hash2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0 + i.z * 113.0;
  return mix(mix(mix(hash1(n), hash1(n + 1.0), f.x), mix(hash1(n + 57.0), hash1(n + 58.0), f.x), f.y),
             mix(mix(hash1(n + 113.0), hash1(n + 114.0), f.x), mix(hash1(n + 170.0), hash1(n + 171.0), f.x), f.y), f.z); }
float beat(float x){ x = fract(x); return exp(-pow((x - 0.08) * 20.0, 2.0)) + 0.55 * exp(-pow((x - 0.25) * 18.0, 2.0)); }
float pulseAt(float y, float k){ return 0.78 + 0.22 * beat(uTime * 0.72 - y * 0.011 + k); }
// the air: dark red-brown low down (all the pods' glow under the rain), cold grey higher up
vec3 hazeCol(vec3 dir){ return mix(vec3(0.036, 0.012, 0.010), vec3(0.016, 0.017, 0.023), smoothstep(-0.35, 0.5, dir.y)) + vec3(0.35, 0.4, 0.6) * uFlash * 0.05; }
vec3 haze(vec3 col, vec3 p, float k){ vec3 d = p - cameraPosition; float l = length(d); return mix(col, hazeCol(d / max(l, 1e-4)), 1.0 - exp(-l * k)); }
`;
const VW = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

/* ---------------- the sky ---------------- */
// Low cloud lit from below by the lights of all the towers. Every flash comes from the Spire: brightest round it, and a ring of light that
// goes out across the cloud from there, the way a ripple goes out on water.
const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `varying vec3 vW;
  void main(){
    vec3 d = normalize(vW - cameraPosition), sd = normalize(uSpire - cameraPosition);
    float cl = vnoise(d * 6.0 + vec3(uTime * 0.012, 0.0, 0.0)) * 0.6 + vnoise(d * 15.0 + vec3(0.0, uTime * 0.02, 0.0)) * 0.3 + vnoise(d * 40.0) * 0.1;
    vec3 c = mix(vec3(0.034, 0.010, 0.009), vec3(0.012, 0.012, 0.016) * (0.5 + 1.0 * cl), smoothstep(-0.15, 0.35, d.y));
    float ad = acos(clamp(dot(d, sd), -1.0, 1.0)), near = exp(-ad * 2.4);
    float ring = exp(-pow((ad - uRing) * 7.0, 2.0)) * uRingA;
    float up = smoothstep(-0.2, 0.25, d.y);
    c += vec3(0.55, 0.62, 0.95) * (uFlash * (0.12 + 1.5 * near) * (0.3 + smoothstep(0.3, 0.85, cl)) + ring * 0.55 * (0.3 + cl)) * up;
    c += vec3(1.0, 0.1, 0.06) * (0.05 + 0.25 * uPulse) * near * near * up;   // the red of the cube, on the cloud right round it
    float az = atan(d.z, d.x), sheet = vnoise(vec3(az * 7.0 + uTime * 0.35, d.y * 2.0 + uTime * 1.8, 3.0)) * vnoise(vec3(az * 60.0, d.y * 9.0 + uTime * 14.0, 1.0));
    c += vec3(0.05, 0.05, 0.06) * sheet * (0.4 + 3.0 * uFlash);
    c = mix(c, hazeCol(d), smoothstep(0.1, 0.6, -d.y));
    gl_FragColor = vec4(c, 1.0);
  }` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

/* ---------------- the field: towers, thousands of them ---------------- */
// The same towers as the one you came up through: black, studded all over with small pink lights (a pod behind each one), in bands that
// wind up the tower. Their roofs at different heights, a few red lamps blinking round each edge. About half have a column of openings down
// one side, like yours, and in those the pods themselves show: rows of pink, beating like a heart.
const TOWERS = [];
{
  const r = mulberry32(417);
  const near = (x, z, rad) => TOWERS.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + rad + 40);
  const clearOfCable = (x, z, rad, top) => {   // nothing in the way of the car (a tower under the cable is fine if its roof is well below)
    if (z > -10 || z < -1440) return true;
    const s = clamp((z - CAR_A.z) / (CAR_B.z - CAR_A.z), 0, 1), y = CAR_A.y + (CAR_B.y - CAR_A.y) * s - SAG * 4 * s * (1 - s);
    return Math.abs(x) > rad + 22 || top < y - 30;
  };
  TOWERS.push({ x: 0, z: 0, r: ROOF_R, top: -0.3, win: 1, wa: Math.PI * 0.5, self: true });   // this one
  TOWERS.push({ x: 0, z: -731, r: 34, top: -92, win: 1, wa: -0.4 });                             // the one under the cable's pylon
  // a few close to the line, so that the car goes right past their openings
  for (const [x, z, rad, top, wa] of [[-118, -260, 36, 46, 0.1], [126, -420, 40, 18, Math.PI], [-96, -560, 30, -20, 0.2], [150, -880, 44, 60, Math.PI + 0.3], [-140, -1020, 38, 34, -0.1], [104, -1180, 34, -4, Math.PI - 0.2], [-130, -1300, 42, 80, 0.3], [88, -150, 30, -40, Math.PI]])
    TOWERS.push({ x, z, r: rad, top, win: 1, wa });
  let guard = 0;
  while (TOWERS.length < 700 && guard++ < 40000) {
    const a = r() * TAU, d = 120 + Math.pow(r(), 0.75) * 4200, rad = 24 + r() * 34, x = Math.cos(a) * d, z = Math.sin(a) * d + (r() < 0.4 ? SPIRE.z * r() : 0);
    const top = -150 + r() * 210 + (r() < 0.12 ? 120 : 0);
    if (Math.hypot(x - SPIRE.x, z - SPIRE.z) < SPIRE.r + rad + 70) continue;
    if (Math.hypot(x, z) < ROOF_R + rad + 50) continue;
    if (!clearOfCable(x, z, rad, top) || near(x, z, rad)) continue;
    TOWERS.push({ x, z, r: rad, top, win: r() < 0.5 ? 1 : 0, wa: r() * TAU });
  }
  const BOT = -1600;
  const g = new THREE.CylinderGeometry(1, 1, 1, 64, 1, false); g.translate(0, 0.5, 0);
  const aWin = new Float32Array(TOWERS.length * 2); TOWERS.forEach((t, i) => { aWin[i * 2] = t.win; aWin[i * 2 + 1] = t.wa; });
  g.setAttribute('aWin', new THREE.InstancedBufferAttribute(aWin, 2));
  const mat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
    vertexShader: `attribute vec2 aWin; varying vec3 vW, vC; varying float vR, vTop, vCap; varying vec2 vWin;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vR = length(instanceMatrix[0].xyz); vTop = vC.y + length(instanceMatrix[1].xyz); vCap = normal.y; vWin = aWin; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + `varying vec3 vW, vC; varying float vR, vTop, vCap; varying vec2 vWin;
    void main(){
      vec2 rel = vW.xz - vC.xz; float an = atan(rel.y, rel.x), h = hash2(floor(vC.xz * 0.1));
      vec3 v = normalize(cameraPosition - vW); float d = length(vW - cameraPosition);
      vec3 c;
      if (vCap > 0.5) {   // the roof: wet black, red lamps blinking round the edge
        float rr = length(rel);
        c = vec3(0.010, 0.009, 0.010) * (0.6 + 0.4 * vnoise(vec3(vW.xz * 0.3, 1.0))) + vec3(0.5, 0.6, 0.95) * uFlash * 0.035;
        float seg = floor((an + PI) / TAU * 10.0), ba = fract((an + PI) / TAU * 10.0);
        float bd = length(vec2((ba - 0.5) * TAU * vR / 10.0, rr - vR + 1.2));
        float blink = step(0.55, fract(uTime * 0.45 + h * 7.0 + seg * 0.137));
        c += vec3(1.0, 0.1, 0.05) * smoothstep(0.7, 0.0, bd) * blink * 5.0;
      } else {
        vec2 cell = vec2(an * vR / 2.3, vW.y / 2.6); cell.x += 0.5 * mod(floor(cell.y), 2.0);
        vec2 id = floor(cell), f = fract(cell) - 0.5; float hh = hash2(id + vC.xz * 0.01);
        float dotv = smoothstep(0.26, 0.08, length(f * vec2(1.0, 0.75)));
        float fw = max(fwidth(cell.x), fwidth(cell.y)); dotv = mix(dotv, 0.06, smoothstep(0.08, 0.5, fw));
        float bandU = fract((vW.y + an * vR * 0.25) / 11.0), band = smoothstep(0.0, 0.04, bandU) * smoothstep(0.62, 0.58, bandU);
        float rib = smoothstep(0.0, 0.06, abs(fract(an * 12.0 / TAU) - 0.5) - 0.04);
        dotv *= band * mix(1.0, rib, 0.8);
        c = vec3(1.0, 0.18, 0.12) * dotv * step(0.05, hh) * pulseAt(vW.y, hh * 0.2) * 1.6;
        // the column of openings, and the pods in it
        float da = abs(mod(an - vWin.y + PI, TAU) - PI) * vR;
        float win = vWin.x * smoothstep(3.4, 2.8, da) * step(vW.y, vTop - 3.0);
        if (win > 0.0) {
          vec2 pc = vec2(da / 2.2, vW.y / 2.6); vec2 pf = fract(pc) - 0.5; vec2 pid = floor(pc);
          float pod = smoothstep(0.42, 0.18, length(pf * vec2(0.9, 1.25)));
          float b = 0.55 + 0.9 * beat(uTime * 0.8 - vW.y * 0.004 + hash2(pid + vC.xz) * 0.15);
          float pfw = max(fwidth(pc.x), fwidth(pc.y)); pod = mix(pod, 0.35, smoothstep(0.1, 0.6, pfw));
          vec3 pink = vec3(1.0, 0.28, 0.42) * pod * b * 2.6 + vec3(0.25, 0.04, 0.05) * 0.6;
          c = mix(c, pink, win);
        }
        vec3 n = normalize(vec3(rel.x, 0.0, rel.y)), toS = normalize(uSpire - vW);
        c += vec3(0.006, 0.005, 0.006) + vec3(0.5, 0.6, 0.95) * uFlash * (0.005 + 0.25 * pow(1.0 - abs(dot(n, v)), 4.0)) * (0.35 + 0.65 * max(dot(n, toS), 0.0));
      }
      gl_FragColor = vec4(haze(c, vW, 0.00105), 1.0);
    }` });
  const m = new THREE.InstancedMesh(g, mat, TOWERS.length); m.frustumCulled = false;
  const M = new THREE.Matrix4();
  TOWERS.forEach((t, i) => { M.makeScale(t.r, t.top - BOT, t.r); M.setPosition(t.x, BOT, t.z); m.setMatrixAt(i, M); });
  scene.add(m);
}

/* ---------------- the ground, far below ---------------- */
// Streets of dim orange light in a grid between the towers, mostly lost in the rain; and the pools of white the machines' lights throw.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `uniform vec4 uSpot[24]; varying vec3 vW;
  void main(){
    vec2 p = vW.xz; vec2 g = abs(fract(p / 90.0 + 0.5) - 0.5) * 90.0;
    float street = smoothstep(2.5, 0.5, min(g.x, g.y)) * (0.5 + 0.5 * vnoise(vec3(p * 0.02, 2.0)));
    vec3 c = vec3(0.012, 0.008, 0.008) + vec3(0.9, 0.36, 0.12) * street * 0.25;
    for (int i = 0; i < 24; i++) { vec4 s = uSpot[i]; if (s.w <= 0.0) continue; float k = length(p - s.xy) / s.z; c += vec3(0.85, 0.9, 1.0) * s.w * smoothstep(1.0, 0.2, k) * 0.9; }
    c += vec3(0.5, 0.6, 0.95) * uFlash * 0.02;
    gl_FragColor = vec4(haze(c, vW, 0.0016), 1.0);
  }` }));
ground.position.y = GROUND_Y; scene.add(ground);

/* ---------------- the Spire ---------------- */
// Twice as wide as the others and far taller: the only tower whose top you can see from here. Lines of white light run up its ribs all the
// time, and with every pulse a band of red goes up it into the cloud. At the top, hanging over it, a red square of light: just a light,
// far off (what is inside is somebody else's business).
const spireMat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `varying vec3 vW;
  void main(){
    vec2 rel = vW.xz - vec2(${SPIRE.x.toFixed(1)}, ${SPIRE.z.toFixed(1)}); float an = atan(rel.y, rel.x), rr = length(rel);
    vec3 n = normalize(vec3(rel.x, 0.0, rel.y)), v = normalize(cameraPosition - vW);
    float ribU = fract((an + PI) / TAU * 64.0), rib = smoothstep(0.06, 0.0, abs(ribU - 0.5) - 0.02), ribId = floor((an + PI) / TAU * 64.0);
    float panel = smoothstep(0.0, 0.03, abs(fract(vW.y / 4.0) - 0.5) - 0.47);
    vec3 c = vec3(0.012, 0.011, 0.013) * (0.7 + 0.3 * panel);
    float dash = smoothstep(0.75, 1.0, fract(vW.y * 0.012 - uTime * (0.25 + 0.3 * hash1(ribId)) + hash1(ribId * 3.1)));
    c += vec3(0.75, 0.82, 1.0) * rib * dash * 2.4;
    float bandY = vW.y / 1400.0 - (uTime - 0.0) * 0.0;
    float redBand = exp(-pow((fract(bandY - uRing * 0.35) - 0.5) * 8.0, 2.0)) * uRingA;
    c += vec3(1.0, 0.1, 0.06) * rib * (0.25 + redBand * 3.0);
    c += vec3(1.0, 0.12, 0.06) * smoothstep(${(SPIRE.top - 200).toFixed(1)}, ${SPIRE.top.toFixed(1)}, vW.y) * (0.15 + 0.6 * uPulse);
    c += vec3(0.5, 0.6, 0.95) * uFlash * (0.01 + 0.35 * pow(1.0 - abs(dot(n, v)), 3.0));
    gl_FragColor = vec4(haze(c, vW, 0.0006), 1.0);
  }` });
{
  const body = new THREE.Mesh(new THREE.CylinderGeometry(SPIRE.r, SPIRE.r, SPIRE.top + 1600, 128, 1, true), spireMat);
  body.position.set(SPIRE.x, (SPIRE.top - 1600) / 2, SPIRE.z); scene.add(body);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(SPIRE.r * 0.55, SPIRE.r, 60, 128, 1, false), spireMat);
  crown.position.set(SPIRE.x, SPIRE.top + 30, SPIRE.z); scene.add(crown);
}
const CUBE = new THREE.Mesh(new THREE.BoxGeometry(36, 36, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.15), toneMapped: false, fog: false }));
CUBE.position.set(SPIRE.x, SPIRE.cube, SPIRE.z); CUBE.rotation.set(0.6, 0.5, 0.2); scene.add(CUBE);
const CUBE_HALO = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uPulse; varying vec3 vN, vV; void main(){ float f = pow(max(dot(normalize(vN), normalize(vV)), 0.0), 3.0); gl_FragColor = vec4(vec3(1.0, 0.12, 0.05) * f * (0.25 + 1.2 * uPulse), 1.0); }` }));
CUBE_HALO.position.copy(CUBE.position); scene.add(CUBE_HALO);
// little lights going round and round the Spire, high up
const ORBIT = (() => {
  const n = 34, pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const r = mulberry32(9), P = Array.from({ length: n }, () => ({ a: r() * TAU, rad: SPIRE.r + 60 + r() * 400, y: 200 + r() * 750, w: (0.02 + r() * 0.05) * (r() < 0.5 ? -1 : 1) }));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(1.4, 1.25, 1.2), size: 1.6, sizeAttenuation: false, toneMapped: false, fog: false }));
  pts.frustumCulled = false; scene.add(pts);
  return { tick(t) { P.forEach((p, i) => { const a = p.a + p.w * t; pos[i * 3] = SPIRE.x + Math.cos(a) * p.rad; pos[i * 3 + 1] = p.y + Math.sin(t * 0.3 + i) * 6; pos[i * 3 + 2] = SPIRE.z + Math.sin(a) * p.rad; }); geo.attributes.position.needsUpdate = true; } };
})();

/* ---------------- light for what is close to you ---------------- */
const hemi = new THREE.HemisphereLight(0x7c7c9c, 0x5a221c, 1.1); scene.add(hemi);
const lampRoof = new THREE.PointLight(0xffd2a0, 260, 60, 1.6); lampRoof.position.set(26, 17.5, 14); scene.add(lampRoof);   // (a floodlight up the mast)
const flashLight = new THREE.DirectionalLight(0xb8c4ff, 0); scene.add(flashLight); scene.add(flashLight.target);
const lampLift = new THREE.PointLight(0xffd6a8, 0, 9, 2); scene.add(lampLift);
const lampStation = new THREE.PointLight(0xffc890, 30, 26, 2); lampStation.position.set(0, 4.2, -44); scene.add(lampStation);
const lampCar = new THREE.PointLight(0xfff0d8, 6, 6, 2); scene.add(lampCar);
const lampDeck = new THREE.PointLight(0xdfe6ff, 22, 40, 2); lampDeck.position.set(0, DECK_Y + 7, DOOR_Z + 8); scene.add(lampDeck);

const MAT = {
  roof: new THREE.MeshStandardMaterial({ color: 0x34302e, roughness: 0.28, metalness: 0.2 }),
  car: new THREE.MeshStandardMaterial({ color: 0x4a4c50, roughness: 0.5, metalness: 0.5 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.45, metalness: 0.75 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.55, metalness: 0.6 }),
  paint: new THREE.MeshStandardMaterial({ color: 0x6b1a14, roughness: 0.5, metalness: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x8090a0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  red: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.15), toneMapped: false }),
  warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 2.3), toneMapped: false }),
  cold: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.45, 1.7), toneMapped: false }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.9, metalness: 0.0 }),
};
const box = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); (parent || scene).add(m); return m; };
function textPlate(lines, w, h, opts) {   // a sign, drawn in code
  opts = opts || {}; const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w); const g = cv.getContext('2d');
  g.fillStyle = opts.bg || '#15161a'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = opts.fg || '#d8d4cc'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => { g.font = `${l.w || 600} ${l.s * cv.height}px "Segoe UI", Arial, sans-serif`; g.fillText(l.t, cv.width / 2, (l.y !== undefined ? l.y : (i + 0.5) / lines.length) * cv.height); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), opts.glow ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(opts.glow, opts.glow, opts.glow) }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: opts.emi || 0.25 }));
}

/* ---------------- the roof ---------------- */
const OBST = [];   // boxes you cannot walk through on the roof: [x, z, half x, half z]
{
  const sh = new THREE.Shape(); sh.absarc(0, 0, ROOF_R, 0, TAU, false);
  const hole = new THREE.Path(); const h = LIFT.half;
  hole.moveTo(LIFT.x - h, -(LIFT.z - h)); hole.lineTo(LIFT.x + h, -(LIFT.z - h)); hole.lineTo(LIFT.x + h, -(LIFT.z + h)); hole.lineTo(LIFT.x - h, -(LIFT.z + h)); hole.lineTo(LIFT.x - h, -(LIFT.z - h));
  sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh, 96); g.rotateX(-Math.PI / 2);
  const roof = new THREE.Mesh(g, MAT.roof); scene.add(roof);
  // the low wall round the edge, a gap where the cable car's deck goes out
  const N = 96;
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * TAU; const x = Math.cos(a) * (ROOF_R - 0.25), z = Math.sin(a) * (ROOF_R - 0.25);
    if (z < 0 && Math.abs(x) < 3.2) continue;
    const seg = box(TAU * ROOF_R / N + 0.05, 1.1, 0.5, MAT.concrete, x, 0.55, z); seg.rotation.y = -a + Math.PI / 2;
    if (i % 8 === 0) box(0.18, 0.12, 0.18, MAT.red, x, 1.16, z);
  }
  // vents, a mast, a cable drum, the frame of the lift
  for (const [x, z, w, hgt, d] of [[-14, 6, 3, 2.2, 4], [16, 2, 4, 1.6, 2.4], [-22, -12, 2.4, 2.8, 2.4], [20, -16, 5, 1.2, 3], [10, 24, 3, 2, 3], [-8, 26, 6, 1.4, 2]]) {
    const v = box(w, hgt, d, MAT.steel, x, hgt / 2, z); box(w * 0.8, 0.08, d * 0.8, MAT.dark, x, hgt + 0.04, z); OBST.push([x, z, w / 2 + 0.3, d / 2 + 0.3]); void v;
  }
  { const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 18, 8), MAT.steel); mast.position.set(26, 9, 14); scene.add(mast); box(0.4, 0.4, 0.4, MAT.red, 26, 18.1, 14).name = 'mastLamp'; box(1.6, 0.5, 1.6, MAT.dark, 26, 0.25, 14); OBST.push([26, 14, 1.1, 1.1]); }
  { const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.6, 24), MAT.paint); drum.rotation.z = Math.PI / 2; drum.position.set(-6, 1.3, -30); scene.add(drum); OBST.push([-6, -30, 1.1, 1.5]); }
}

/* ---------------- the lift: up the shaft, through the hatch ---------------- */
const LIFTG = new THREE.Group(); scene.add(LIFTG);
const HATCH = [];
{
  // the shaft: four walls of wet concrete, a strip of cold light across every six metres
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#2a2826'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 255},${Math.random() < 0.5 ? 0 : 255},255,${Math.random() * 0.05})`; g.fillRect(Math.random() * 64, Math.random() * 256, 2, 4 + Math.random() * 30); }
  g.fillStyle = '#111'; g.fillRect(0, 118, 64, 20);
  const ecv = document.createElement('canvas'); ecv.width = 64; ecv.height = 256; const e = ecv.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, 64, 256); e.fillStyle = '#cfe0ff'; e.fillRect(8, 124, 48, 6);
  const tex = new THREE.CanvasTexture(cv), etex = new THREE.CanvasTexture(ecv); tex.colorSpace = THREE.SRGBColorSpace;
  for (const t of [tex, etex]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 180 / 6); }
  const wm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: etex, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.85, side: THREE.DoubleSide });
  const W = LIFT.half * 2, H = 180;
  for (const [x, z, ry] of [[-LIFT.half, 0, Math.PI / 2], [LIFT.half, 0, -Math.PI / 2], [0, -LIFT.half, 0], [0, LIFT.half, Math.PI]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wm); p.position.set(LIFT.x + x, -H / 2 - 0.05, LIFT.z + z); p.rotation.y = ry; scene.add(p);
  }
  // the hatch: two steel leaves over the top of the shaft, hinged at its sides
  for (const sgn of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(LIFT.x + sgn * LIFT.half, 0.06, LIFT.z); scene.add(pivot);
    const leaf = box(LIFT.half, 0.12, LIFT.half * 2 + 0.2, MAT.paint, -sgn * LIFT.half / 2, 0, 0, pivot);
    box(0.1, 0.14, LIFT.half * 2, MAT.dark, -sgn * LIFT.half * 0.95, 0.02, 0, pivot); void leaf;
    HATCH.push({ pivot, sgn });
  }
  // the car: a cage with a steel floor, open bars on three sides, a gate in front that goes up
  box(LIFT.half * 2 - 0.15, 0.16, LIFT.half * 2 - 0.15, MAT.steel, 0, -0.08, 0, LIFTG);
  for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) box(0.1, 2.6, 0.1, MAT.dark, x, 1.3, z, LIFTG);
  for (let i = 0; i < 9; i++) { const k = -1.5 + i * 0.375; box(0.03, 2.4, 0.03, MAT.dark, -1.6, 1.25, k, LIFTG); box(0.03, 2.4, 0.03, MAT.dark, 1.6, 1.25, k, LIFTG); box(0.03, 2.4, 0.03, MAT.dark, k, 1.25, 1.6, LIFTG); }
  for (const y of [1.05, 2.55]) { box(3.3, 0.06, 0.06, MAT.dark, 0, y, 1.6, LIFTG); box(0.06, 0.06, 3.3, MAT.dark, -1.6, y, 0, LIFTG); box(0.06, 0.06, 3.3, MAT.dark, 1.6, y, 0, LIFTG); box(3.3, 0.06, 0.06, MAT.dark, 0, y, -1.6, LIFTG); }
  const gate = new THREE.Group(); LIFTG.add(gate); gate.name = 'gate';
  for (let i = 0; i < 9; i++) box(0.03, 2.3, 0.03, MAT.paint, -1.5 + i * 0.375, 1.2, -1.6, gate);
  box(3.2, 0.08, 0.05, MAT.paint, 0, 0.1, -1.6, gate); box(3.2, 0.08, 0.05, MAT.paint, 0, 2.3, -1.6, gate);
  box(0.25, 0.08, 0.25, MAT.warm, 1.3, 2.62, 1.3, LIFTG);
  const panel = textPlate([{ t: 'FREIGHT 3', s: 0.32 }, { t: 'ROOF', s: 0.22, w: 400 }], 0.5, 0.36, { emi: 0.4 }); panel.position.set(1.55, 1.3, 1.2); panel.rotation.y = -Math.PI / 2; LIFTG.add(panel);
  LIFTG.position.set(LIFT.x, LIFT.from, LIFT.z);
}
const GATE = LIFTG.getObjectByName('gate');

/* ---------------- the station on the roof, the cable, the car ---------------- */
{
  box(5.2, 0.3, 6.6, MAT.steel, 0, -0.15, -41.6);                      // the deck, out over the edge (the car hangs past its end)
  for (const sx of [-2.6, 2.6]) { box(0.08, 1.1, 5.2, MAT.paint, sx, 0.55, -42.3); box(0.1, 0.1, 5.2, MAT.paint, sx, 1.1, -42.3); }
  box(5.2, 0.08, 0.1, MAT.paint, 0, 1.1, -44.85); for (const sx of [-1.8, 1.8]) box(1.6, 0.06, 0.06, MAT.paint, sx, 1.1, -44.85);
  for (const sx of [-2.4, 2.4]) { box(0.3, 6.4, 0.3, MAT.dark, sx, 3.2, -44.7); box(0.3, 6.4, 0.3, MAT.dark, sx, 3.2, -39.2); }
  box(5.4, 0.25, 11, MAT.dark, 0, 6.5, -45.5);                         // its roof, out over the car
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.14, 8, 32), MAT.steel); wheel.rotation.x = Math.PI / 2; wheel.position.set(0, HANG, -40.5); scene.add(wheel);
  box(0.6, 0.12, 0.3, MAT.warm, 0, 6.3, -44);
  const sign = textPlate([{ t: 'CABLE 07', s: 0.42 }, { t: 'SPIRE  1.4 KM', s: 0.26, w: 400 }], 2.4, 0.8, { emi: 0.5 }); sign.position.set(0, 5.4, -41.3); scene.add(sign);
  // the cable, sagging all the way to the Spire, and over the one pylon on the way
  const pts = []; const p = new V3();
  pts.push(new V3(0, HANG, -40.5));
  for (let i = 0; i <= 80; i++) { carFloor(i / 80, p); pts.push(new V3(p.x, p.y + HANG, p.z)); }
  pts.push(new V3(0, DECK_Y + 6.5, CAR_B.z - 5)); pts.push(new V3(0, DECK_Y + 9.6, DOOR_Z + 0.6));   // (up over the deck, over the door, into the wall)
  const curve = new THREE.CatmullRomCurve3(pts);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 600, 0.06, 6, false), MAT.dark));
  const c2 = new THREE.CatmullRomCurve3(pts.map((q) => q.clone().add(new V3(0.45, -0.05, 0))));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(c2, 600, 0.04, 6, false), MAT.dark));
  // the pylon, on the roof of the tower halfway
  carFloor(0.5, p); const py = p.y + HANG;
  for (const sx of [-6, 6]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, py + 92, 8), MAT.steel); leg.position.set(sx, (py - 92) / 2, p.z); leg.rotation.z = sx > 0 ? 0.12 : -0.12; scene.add(leg); }
  box(13, 0.8, 1.2, MAT.steel, 0, py + 0.6, p.z); box(0.4, 0.4, 0.4, MAT.red, 0, py + 1.3, p.z);
}
const CAR = new THREE.Group(); scene.add(CAR);
const DOORS = { rear: [], front: [] };
{
  const W = 2.3, L = 3.0, H = 2.3;
  box(W, 0.14, L, MAT.steel, 0, -0.07, 0, CAR);
  box(W + 0.1, 0.12, L + 0.1, MAT.car, 0, H + 0.06, 0, CAR);
  // the frame: posts at the corners and between the windows, a band under them
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.08, H, 0.08, MAT.car, sx * W / 2, H / 2, sz * L / 2, CAR);
  for (const sx of [-1, 1]) { box(0.06, 0.9, L, MAT.car, sx * W / 2, 0.45, 0, CAR); box(0.06, H - 1.0, 0.06, MAT.car, sx * W / 2, 1.0 + (H - 1.0) / 2, 0, CAR);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(L, H - 1.0), MAT.glass); g.position.set(sx * W / 2, 1.0 + (H - 1.0) / 2, 0); g.rotation.y = Math.PI / 2; CAR.add(g);
    box(0.4, 0.08, L - 0.4, MAT.dark, sx * (W / 2 - 0.25), 0.45, 0, CAR); }        // the benches
  for (const sz of [-1, 1]) {   // each end: a band under the glass, and a door of two sliding leaves
    for (const sx of [-1, 1]) { box(0.6, H, 0.06, MAT.car, sx * (W / 2 - 0.3), H / 2, sz * L / 2, CAR); }
    const set = sz < 0 ? DOORS.front : DOORS.rear;
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group(); leaf.position.set(sx * 0.275, 0, sz * (L / 2 - 0.04)); CAR.add(leaf);
      box(0.55, 0.9, 0.04, MAT.car, 0, 0.45, 0, leaf);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(0.55, H - 0.95), MAT.glass); g.position.set(0, 0.9 + (H - 0.95) / 2, 0); leaf.add(g);
      box(0.04, H, 0.05, MAT.dark, sx * 0.27, H / 2, 0, leaf);
      set.push({ leaf, sx, x0: sx * 0.275 });
    }
  }
  // the hanger up to the cable, and the grip
  box(0.14, HANG - H, 0.14, MAT.dark, 0, H + (HANG - H) / 2, 0, CAR);
  box(0.9, 0.3, 0.5, MAT.steel, 0, HANG - 0.05, 0, CAR);
  box(0.5, 0.06, 0.18, MAT.warm, 0, H - 0.05, 0, CAR);
  const plate = textPlate([{ t: 'LINE 07', s: 0.3 }, { t: 'TOWER 0417  >  SPIRE', s: 0.2, w: 400 }], 0.9, 0.3, { emi: 0.5 }); plate.position.set(-W / 2 + 0.05, 1.75, 0); plate.rotation.y = Math.PI / 2; CAR.add(plate);
}
function doorsSet(set, k) { for (const d of set) d.leaf.position.x = d.x0 + d.sx * 0.52 * k; }

/* ---------------- the far end: the deck on the side of the Spire, and the door ---------------- */
const DOOR = { leaves: [], seam: null, open: 0 };
{
  const DL = CAR_B.z - 1.6 - DOOR_Z;   // the deck, from the door out to where the car hangs
  box(12, 0.6, DL, MAT.steel, 0, DECK_Y - 0.3, DOOR_Z + DL / 2);
  for (const sx of [-6, 6]) { box(0.08, 1.1, DL, MAT.paint, sx, DECK_Y + 0.55, DOOR_Z + DL / 2); box(0.12, 0.12, DL, MAT.paint, sx, DECK_Y + 1.1, DOOR_Z + DL / 2); }
  for (const sx of [-3.5, 3.5]) box(5, 0.12, 0.12, MAT.paint, sx, DECK_Y + 1.1, DOOR_Z + DL);
  for (let i = 0; i < 5; i++) box(0.5, 0.06, 0.5, MAT.cold, (i % 2 ? -1 : 1) * 5.2, DECK_Y + 0.04, DOOR_Z + 1.5 + i * 2.2);
  // the facade: flat, black, set into the curve of the Spire
  box(26, 40, 8, MAT.dark, 0, DECK_Y + 14, DOOR_Z - 4);
  box(1.6, 1.0, 1.2, MAT.steel, 0, DECK_Y + 9.6, DOOR_Z + 0.4);              // where the cable goes in
  box(6.6, 8.6, 0.6, MAT.steel, 0, DECK_Y + 4.3, DOOR_Z + 0.1);              // the door's frame
  for (const sx of [-1, 1]) {
    const leaf = box(2.6, 7.4, 0.35, MAT.paint, sx * 1.3, DECK_Y + 3.7, DOOR_Z + 0.45);
    box(0.08, 7.4, 0.36, MAT.dark, sx * 0.05, 0, 0, leaf);
    DOOR.leaves.push({ leaf, sx, x0: sx * 1.3 });
  }
  DOOR.seam = box(0.05, 7.3, 0.4, MAT.cold, 0, DECK_Y + 3.7, DOOR_Z + 0.42); DOOR.seam.visible = false;
  DOOR.inside = box(5.1, 7.3, 0.1, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.6, 2.9), toneMapped: false }), 0, DECK_Y + 3.7, DOOR_Z + 0.25);
  for (const y of [0.2, 8.4]) box(6.2, 0.08, 0.1, MAT.cold, 0, DECK_Y + y, DOOR_Z + 0.45);
  for (const sx of [-3.05, 3.05]) box(0.08, 8.2, 0.1, MAT.cold, sx, DECK_Y + 4.3, DOOR_Z + 0.45);
  const sign = textPlate([{ t: 'LUCID CARE', s: 0.5, w: 300, y: 0.42 }, { t: 'SPIRE  ·  CONTROL', s: 0.17, w: 400, y: 0.83 }], 10, 2.2, { bg: '#000', fg: '#eef0f6', glow: 1.6 });
  sign.position.set(0, DECK_Y + 13, DOOR_Z + 0.05); scene.add(sign);
  box(0.9, 0.9, 0.2, MAT.red, 0, DECK_Y + 15.6, DOOR_Z + 0.1).rotation.z = Math.PI / 4;
}

/* ---------------- the machines, far below ---------------- */
// Walking on three long legs between the towers, slowly, each with a red eye and a cold light on the ground in front of it.
const WALKERS = [];
{
  const r = mulberry32(77), UP = new V3(0, 1, 0);
  const legGeo = new THREE.CylinderGeometry(0.9, 0.6, 1, 6), bodyGeo = new THREE.BoxGeometry(16, 6, 11), headGeo = new THREE.BoxGeometry(5, 4, 6);
  const coneGeo = new THREE.ConeGeometry(16, 1, 20, 1, true); coneGeo.translate(0, -0.5, 0);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0x9aa6c0, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.5, 0.2), toneMapped: false, fog: false });
  for (let i = 0; i < 20; i++) {
    const g = new THREE.Group(); scene.add(g);
    const body = new THREE.Mesh(bodyGeo, MAT.dark); g.add(body);
    const head = new THREE.Mesh(headGeo, MAT.dark); head.position.set(0, -1, -8); body.add(head);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), eyeMat); eye.position.set(0, 0, -3.1); head.add(eye);
    const cone = new THREE.Mesh(coneGeo, coneMat); scene.add(cone);
    const legs = [];
    for (let k = 0; k < 3; k++) { const a = new THREE.Mesh(legGeo, MAT.dark), b = new THREE.Mesh(legGeo, MAT.dark); scene.add(a); scene.add(b); legs.push({ a, b, plant: new V3(), from: new V3(), to: new V3(), sw: false }); }
    const w = { g, body, head, cone, legs, x: (r() - 0.5) * 1100, z: -100 - r() * 1300, dir: r() * TAU, spd: 3 + r() * 2.5, ph: r(), H: 46 + r() * 10, period: 3.4 + r() * 1.2, spot: U.uSpot.value[i] };
    w.dv = new V3(Math.sin(w.dir), 0, -Math.cos(w.dir));
    legs.forEach((L, k) => { L.plant.copy(footRest(w, k, 0)); });
    WALKERS.push(w);
  }
  function footRest(w, k, ahead) { const a = w.dir + k * TAU / 3 + Math.PI / 3; return new V3(w.x + Math.cos(a) * 22 + w.dv.x * ahead, GROUND_Y, w.z + Math.sin(a) * 22 + w.dv.z * ahead); }
  const tmp = new V3(), hip = new V3(), kn = new V3(), side = new V3();
  function bone(m, a, b) { tmp.subVectors(b, a); const L = tmp.length(); m.position.copy(a).addScaledVector(tmp, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, tmp.divideScalar(Math.max(L, 1e-3))); }
  WALKERS.tick = (dt, t) => {
    for (const w of WALKERS) {
      w.x += w.dv.x * w.spd * dt; w.z += w.dv.z * w.spd * dt;
      if (Math.abs(w.x) > 700 || w.z > 200 || w.z < -1500) { w.dir += Math.PI; w.dv.set(Math.sin(w.dir), 0, -Math.cos(w.dir)); w.x = clamp(w.x, -699, 699); w.z = clamp(w.z, -1499, 199); }
      const bob = Math.sin((t / w.period + w.ph) * TAU * 3) * 0.6, by = GROUND_Y + w.H + bob;
      w.g.position.set(w.x, by, w.z); w.g.rotation.y = -w.dir;
      w.legs.forEach((L, k) => {
        const u = ((t / w.period + w.ph) % 1 + 1) % 1, loc = ((u - k / 3) % 1 + 1) % 1;
        let foot;
        if (loc < 0.3) {
          if (!L.sw) { L.sw = true; L.from.copy(L.plant); L.to.copy(footRest(w, k, w.spd * w.period * 0.55)); }
          const q = loc / 0.3; foot = tmp.copy(L.from).lerp(L.to, q); foot.y += Math.sin(q * Math.PI) * 9;
        } else { if (L.sw) { L.sw = false; L.plant.copy(L.to); } foot = tmp.copy(L.plant); }
        const a = w.dir + k * TAU / 3 + Math.PI / 3; hip.set(w.x + Math.cos(a) * 6, by - 1, w.z + Math.sin(a) * 6);
        // the knee: up and out, with two bones of the same length
        const f = foot.clone(), d = f.clone().sub(hip), D = Math.min(d.length(), 2 * 36 - 0.1), hh = Math.sqrt(Math.max(0, 36 * 36 - D * D / 4));
        side.set(Math.cos(a), 0.9, Math.sin(a)); d.normalize(); side.addScaledVector(d, -side.dot(d)).normalize();
        kn.copy(hip).addScaledVector(d, D / 2).addScaledVector(side, hh);
        bone(L.a, hip, kn); bone(L.b, kn, f);
      });
      // the light it carries: a cone from the eye down to the ground ahead
      const eyeW = new V3(); w.head.getWorldPosition(eyeW);
      const gx = w.x + w.dv.x * 26, gz = w.z + w.dv.z * 26, hgt = eyeW.y - GROUND_Y;
      w.cone.position.copy(eyeW); tmp.set(gx - eyeW.x, -hgt, gz - eyeW.z); const len = tmp.length();
      w.cone.scale.set(1, len, 1); w.cone.quaternion.setFromUnitVectors(UP, tmp.divideScalar(-len));
      w.spot.set(gx, gz, 17, 0.55);
    }
  };
}

/* ---------------- rain ---------------- */
const RAIN = (() => {
  const n = 7000, pos = new Float32Array(n * 2 * 3), end = new Float32Array(n * 2), r = mulberry32(3);
  for (let i = 0; i < n; i++) { const x = r() * 60, y = r() * 40, z = r() * 60; for (let k = 0; k < 2; k++) { pos.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `uniform float uTime; attribute float aEnd; varying vec3 vW; varying float vA;
      void main(){ vec3 vel = vec3(2.5, -19.0, 1.0); vec3 size = vec3(60.0, 40.0, 60.0);
        vec3 p = mod(position + vel * uTime - cameraPosition + size * 0.5, size) - size * 0.5 + cameraPosition;
        p -= vel * 0.035 * aEnd; vW = p; vA = 1.0 - aEnd * 0.7; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uFlash, uInCar; varying vec3 vW; varying float vA;
      void main(){ vec3 d = vW - cameraPosition; if (uInCar > 0.5 && abs(d.x) < 1.3 && abs(d.z) < 1.65 && d.y > -1.8 && d.y < 1.0) discard;
        float l = length(d); float a = vA * 0.22 * smoothstep(30.0, 4.0, l) * smoothstep(0.2, 1.2, l);
        gl_FragColor = vec4(vec3(0.55, 0.6, 0.7) * (1.0 + 4.0 * uFlash), a); }` });
  const m = new THREE.LineSegments(geo, mat); m.frustumCulled = false; scene.add(m);
  return m;
})();

/* ---------------- sound ---------------- */
let AC = null, OUT = null; const SND = {};
function initAudio() {
  if (AC) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  AC = new C(); OUT = AC.createGain(); OUT.gain.value = 0.9; OUT.connect(AC.destination);
  const nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), ch = nb.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  SND.nb = nb;
  const noise = () => { const s = AC.createBufferSource(); s.buffer = nb; s.loop = true; s.start(); return s; };
  const chain = (src, nodes, vol) => { let a = src; for (const n of nodes) { a.connect(n); a = n; } const g = AC.createGain(); g.gain.value = vol; a.connect(g); g.connect(OUT); return g; };
  const filt = (type, f, q) => { const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; };
  SND.rainF = filt('lowpass', 6000); SND.rain = chain(noise(), [filt('bandpass', 2600, 0.5), SND.rainF], 0);
  SND.roarF = filt('lowpass', 500); SND.roar = chain(noise(), [SND.roarF], 0);
  SND.wind = chain(noise(), [filt('lowpass', 320)], 0);
  { const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(SND.wind.gain); lfo.start(); }
  SND.rumble = chain(noise(), [filt('lowpass', 95)], 0);
  { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 41; SND.motor = chain(o, [filt('lowpass', 140)], 0); o.start(); SND.motorO = o; }
  { const o = AC.createOscillator(); o.frequency.value = 96; const o2 = AC.createOscillator(); o2.frequency.value = 193; SND.hum = AC.createGain(); SND.hum.gain.value = 0; o.connect(SND.hum); o2.connect(SND.hum); SND.hum.connect(OUT); o.start(); o2.start(); }
  // far off, the sirens: two of them, out of step
  SND.sirens = [];
  for (const [det, lvl] of [[1, 0.05], [0.94, 0.035]]) {
    const g = AC.createGain(); g.gain.value = lvl; const lp = filt('lowpass', 900); lp.connect(g); g.connect(OUT);
    const os = [1, 1.19].map((rt) => { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 140 * rt * det; o.connect(lp); o.start(); return [o, rt]; });
    SND.sirens.push({ os, det, at: AC.currentTime + (det < 1 ? 7 : 0.5) });
  }
}
function sirenTick() {
  if (!AC) return;
  for (const S of SND.sirens) {
    if (AC.currentTime < S.at - 3) continue;
    const t = S.at, R = 5.5 + Math.random() * 1.5, Hd = 4 + Math.random() * 4, F = 8 + Math.random() * 3, lo = 140 * S.det, hi = (395 + Math.random() * 30) * S.det;
    for (const [o, r] of S.os) { o.frequency.setValueAtTime(lo * r, t); o.frequency.exponentialRampToValueAtTime(hi * r, t + R); o.frequency.linearRampToValueAtTime(hi * r * 0.985, t + R + Hd); o.frequency.exponentialRampToValueAtTime(lo * r, t + R + Hd + F); }
    S.at = t + R + Hd + F;
  }
}
function burst(vol, dur, type, freq, q, delay) {
  if (!AC) return; const t = AC.currentTime + (delay || 0), s = AC.createBufferSource(); s.buffer = SND.nb; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(OUT); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(vol, dur, f0, f1, type, delay) {
  if (!AC) return; const t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(OUT); o.start(t); o.stop(t + dur + 0.05);
}
const clunk = (v) => { burst(0.5 * (v || 1), 0.35, 'lowpass', 320, 1); tone(0.35 * (v || 1), 0.4, 90, 40, 'sine'); burst(0.15 * (v || 1), 0.12, 'bandpass', 2400, 3, 0.02); };
function setG(node, v, dt, rate) { if (node) node.gain.value += (v - node.gain.value) * Math.min(1, dt * (rate || 2)); }

/* ---------------- on screen ---------------- */
const css = document.createElement('style'); css.textContent = `
  .tt-fade{position:fixed;inset:0;pointer-events:none;z-index:8;opacity:1}
  .tt-title{position:fixed;left:0;right:0;top:38%;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity 2.4s ease;font:400 44px/1 'Times New Roman',Georgia,serif;letter-spacing:.5em;text-indent:.5em;color:#e9dcd6;text-shadow:0 0 30px rgba(255,60,30,.35),0 2px 8px #000}
  .tt-title small{display:block;margin-top:16px;font-size:13px;letter-spacing:.6em;opacity:.6}
  .tt-dot{position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,255,255,.55);pointer-events:none;z-index:6}
  .tt-hint{position:fixed;left:50%;top:58%;transform:translateX(-50%);pointer-events:none;z-index:6;opacity:0;transition:opacity .3s;font:500 14px/1 'Segoe UI',Arial,sans-serif;letter-spacing:.2em;color:#eee;text-shadow:0 1px 4px #000}
  .tt-hint b{display:inline-block;min-width:22px;padding:4px 6px;margin-right:10px;border:1px solid rgba(255,255,255,.6);border-radius:3px;text-align:center}
  .tt-click{position:fixed;left:50%;bottom:9%;transform:translateX(-50%);pointer-events:none;z-index:6;font:400 13px/1 'Segoe UI',Arial,sans-serif;letter-spacing:.25em;color:rgba(255,255,255,.55);transition:opacity .6s}`;
document.head.appendChild(css);
const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
const FADE = el('tt-fade', ''); FADE.style.background = '#fff';
const TITLE = el('tt-title', 'THE FIELD<small>ON TOP OF THE BLACK TOWER</small>');
const TITLE2 = el('tt-title', 'THE SPIRE');
el('tt-dot', '');
const HINT = el('tt-hint', '<b>E</b>OPEN');
const CLICK = el('tt-click', 'CLICK TO LOOK AROUND');
const pages = () => [{ t: 'The Roof', html: '<p>The top of the Black Tower. Towers on every side, as far as you can see.</p><p>All the light in the sky comes from one of them.</p><p><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk, hold <kbd>Shift</kbd> to run. <kbd>E</kbd> to open.</p>' }];
if (window.SCF_G) window.SCF_G.setPages(pages);
const OBJ = (t) => { if (window.SCF_OBJ) { if (t === null) window.SCF_OBJ(null); else if (t === 'done') window.SCF_OBJ.done && window.SCF_OBJ.done(); else window.SCF_OBJ(t); } };

/* ---------------- you ---------------- */
const P = { pos: new V3(LIFT.x, LIFT.from, LIFT.z + 0.4), vel: new V3(), yaw: 0, pitch: 0.05, bob: 0 };
const keys = {};
const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
addEventListener('keydown', (e) => { keys[e.code] = true; initAudio(); if (e.code === 'KeyE' && !paused()) interact(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
canvas.addEventListener('click', () => { initAudio(); if (AC && AC.state === 'suspended') AC.resume(); if (document.pointerLockElement !== canvas && !paused()) canvas.requestPointerLock(); });
const locked = () => document.pointerLockElement === canvas;
document.addEventListener('pointerlockchange', () => { CLICK.style.opacity = locked() ? '0' : '1'; });
addEventListener('mousemove', (e) => {
  if (!locked() || paused()) return;
  const sk = 0.0022 * (window.SCF_SETTINGS && window.SCF_SETTINGS.get ? (window.SCF_SETTINGS.get('sens') || 1) : 1);
  P.yaw -= e.movementX * sk; P.pitch = clamp(P.pitch - e.movementY * sk, -1.5, 1.5);
});

// where you can stand: the roof (round, inside its wall, round the vents), the station's deck and into the car; at the far end, the car and the deck
function walk(x, z) {
  if (S.phase === 'deck') {
    if (z > CAR_B.z - 1.45) return [clamp(x, -0.85, 0.85), clamp(z, CAR_B.z - 1.45, CAR_B.z + 1.3)];   // still in the car
    if (Math.abs(x) > 0.85 && z > CAR_B.z - 1.75) z = CAR_B.z - 1.75;
    return [clamp(x, -5.6, 5.6), clamp(z, DOOR_Z + 0.95, CAR_B.z - 1.45 + 0.01)];
  }
  if (z < -38.6 && Math.abs(x) < 2.4) {   // the deck, and the car
    x = clamp(x, -2.2, 2.2);
    if (z < CAR_A.z + 1.55) x = clamp(x, -0.85, 0.85);
    else if (z < CAR_A.z + 1.75 && Math.abs(x) > 0.85) z = CAR_A.z + 1.75;
    return [x, Math.max(z, CAR_A.z - 1.3)];
  }
  const r = Math.hypot(x, z); if (r > WALK_R) { x *= WALK_R / r; z *= WALK_R / r; }
  for (const [ox, oz, hx, hz] of OBST) {
    const dx = x - ox, dz = z - oz;
    if (Math.abs(dx) < hx && Math.abs(dz) < hz) { if (hx - Math.abs(dx) < hz - Math.abs(dz)) x = ox + Math.sign(dx || 1) * hx; else z = oz + Math.sign(dz || 1) * hz; }
  }
  if (HATCH.open > 0.5) for (const sx of [-1, 1]) { const hx = LIFT.x + sx * (LIFT.half + 0.15); if (Math.abs(z - LIFT.z) < LIFT.half + 0.3 && Math.abs(x - hx) < 0.35) x = hx + Math.sign(x - hx || sx) * 0.35; }
  return [x, z];
}
function step(dt) {
  if (window.SCF_FLY && window.SCF_FLY(P.pos, P.yaw, P.pitch, dt, P.vel, 4.6)) return;   // Admin settings: Noclip / Free fly
  let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const il = Math.hypot(fw, st); if (il > 1) { fw /= il; st /= il; }
  if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
  const spd = keys.ShiftLeft || keys.ShiftRight ? 4.2 : 1.6, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const wx = (-sy * fw + cy * st) * spd, wz = (-cy * fw - sy * st) * spd, k = 1 - Math.exp(-10 * dt);
  P.vel.x += (wx - P.vel.x) * k; P.vel.z += (wz - P.vel.z) * k;
  const np = walk(P.pos.x + P.vel.x * dt, P.pos.z + P.vel.z * dt); P.pos.x = np[0]; P.pos.z = np[1];
  P.pos.y = S.phase === 'deck' ? DECK_Y : 0;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (Math.floor(b0 / 0.72) !== Math.floor(P.bob / 0.72)) burst(0.05 + hs * 0.012, 0.14, 'lowpass', 900 + Math.random() * 400, 0.8); }
}

/* ---------------- the story of this page ---------------- */
// lift: up the shaft (the clock waits for the loading screen) / roof: walk about; walk into the car and it goes / ride / deck: the door / gone
const S = { phase: 'lift', t: 0, clock: 0, ride: 0, rideS: 0, door: -1, objT: 0, titled: false, pylon: false };
const PULSE = { next: 2.5, t: -1, seq: [], ringT: 9, flick: 0, fk: 0 };
HATCH.open = 0;
function hatchSet(k) { HATCH.open = k; for (const h of HATCH) h.pivot.rotation.z = h.sgn * -k * 1.75; }
function interact() {
  if (S.phase === 'deck' && S.door < 0 && nearDoor()) { S.door = 0; HINT.style.opacity = '0'; OBJ(null); clunk(1.2); burst(0.2, 2.2, 'highpass', 1800, 0.5, 0.3); tone(0.12, 3, 55, 50, 'sine', 0.2); }
}
function nearDoor() {
  const dx = P.pos.x, dz = P.pos.z - DOOR_Z; if (Math.hypot(dx, dz) > 4.2) return false;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); return (fx * -dx + fz * -dz) / Math.max(1e-3, Math.hypot(dx, dz)) > 0.5;
}
function goSpire() {
  if (S.gone) return; S.gone = true;
  try { sessionStorage.setItem('scfFrom', 'towertop'); } catch (e) { /* private mode */ }
  const url = 'spire.html', go = () => (window.scfGo ? window.scfGo(url, { bg: '#000' }) : (location.href = url));
  setTimeout(go, 1400);   // (the control room is its own page, js/spire.js)
}

const startAt = (location.hash || '').replace('#', '');
function jump(to) {
  hatchSet(1); GATE.position.y = 2.4; LIFTG.position.y = 0;
  if (to === 'roof') { S.phase = 'roof'; S.t = 0; P.pos.set(0, 0, 9); P.yaw = 0; }
  if (to === 'ride') { S.phase = 'ride'; S.t = 0; S.ride = 0; P.pos.set(0, 0, CAR_A.z); P.yaw = 0; }
  if (to === 'door') { S.phase = 'deck'; S.t = 0; P.pos.set(0, DECK_Y, CAR_B.z - 3); P.yaw = 0; doorsSet(DOORS.front, 1); doorsSet(DOORS.rear, 0); }
  FADE.style.background = '#000';
}
if (/^(roof|ride|door)$/.test(startAt)) jump(startAt);

function pulseTick(dt, time) {
  if (time > PULSE.next && PULSE.t < 0) {
    PULSE.t = 0; PULSE.seq = []; let at = 0; const n = 2 + Math.floor(Math.random() * 3), big = Math.random() < 0.5;
    for (let i = 0; i < n; i++) { PULSE.seq.push([at, 0.05 + Math.random() * 0.12, (big ? 0.7 : 0.35) + Math.random() * 0.35]); at += 0.07 + Math.random() * 0.2; }
    PULSE.ringT = 0; PULSE.next = time + 3 + Math.random() * 4.5;
    const dist = camera.position.distanceTo(U.uSpire.value), delay = clamp(dist / 1300, 0.15, 1.4), k = big ? 1 : 0.6;
    tone(0.32 * k, 2.4, 52, 34, 'sine', delay); burst(0.25 * k, 2.6, 'lowpass', 160, 0.7, delay); burst(0.06 * k, 1.2, 'bandpass', 700, 0.6, delay + 0.05);
  }
  let f = 0;
  if (PULSE.t >= 0) { PULSE.t += dt; let any = false; for (const [s, d, i] of PULSE.seq) { if (PULSE.t < s + d + 0.4) any = true; if (PULSE.t >= s && PULSE.t < s + d) f = Math.max(f, i); else if (PULSE.t >= s + d) f = Math.max(f, i * Math.exp(-(PULSE.t - s - d) * 8) * 0.5); } if (!any) PULSE.t = -1; }
  if ((PULSE.flick -= dt) < 0) { PULSE.flick = 0.3 + Math.random() * 1.4; PULSE.fk = 0.05 + Math.random() * 0.1; }
  PULSE.fk *= Math.exp(-dt * 14);
  U.uFlash.value = Math.max(f, PULSE.fk);
  PULSE.ringT += dt; U.uRing.value = PULSE.ringT * 0.75; U.uRingA.value = Math.exp(-PULSE.ringT * 0.9) * (PULSE.ringT < 4 ? 1 : 0);
  U.uPulse.value = Math.max(U.uPulse.value * Math.exp(-dt * 2.2), f > 0.3 ? 1 : 0, 0.35 + 0.15 * Math.sin(time * 2.1));
  const pk = U.uPulse.value; CUBE.material.color.setRGB(2 + 5 * pk, 0.15 + 0.3 * pk, 0.08 + 0.1 * pk);
  CUBE.rotation.y += dt * 0.05;
  flashLight.intensity = U.uFlash.value * 2.6;
}

/* ---------------- the loop ---------------- */
canvas.style.display = 'block';
const carPos = new V3(), tmpV = new V3();
let last = -1;
function frame(now) {
  requestAnimationFrame(frame);
  if (last < 0) last = now; const dt = clamp((now - last) / 1000, 0, 1 / 20); last = now;
  const loading = !!(window.SCF_LOADING && window.SCF_LOADING.active), pz = paused();
  if (!pz) U.uTime.value += dt;
  const time = U.uTime.value;
  if (!loading && !pz) { S.t += dt; S.clock += dt; }
  if (!pz) { pulseTick(dt, time); WALKERS.tick(dt, time); ORBIT.tick(time); }
  sirenTick();

  // the white (out of The Deep) goes, slowly, at the start
  FADE.style.opacity = String(S.gone ? Math.min(1, (+FADE.style.opacity || 0) + dt * 0.7) : clamp(1 - (S.clock - 0.3) / 3.5, 0, 1));
  if (S.gone) FADE.style.background = '#000';

  let inCar = false;
  if (S.phase === 'lift') {
    const k = run01(S.t, LIFT.T, 3, 6);
    LIFTG.position.y = LIFT.from * (1 - k);
    P.pos.set(LIFT.x + clamp(P.pos.x - LIFT.x, -1.2, 1.2), LIFTG.position.y, LIFT.z + 0.4);
    lampLift.position.set(LIFT.x + 1.3, LIFTG.position.y + 2.4, LIFT.z + 1.3); lampLift.intensity = 14 * (0.92 + 0.08 * Math.sin(time * 40));
    hatchSet(smooth(LIFT.T - 8, LIFT.T - 4, S.t));
    if (S.t > LIFT.T - 8 && !S.hatchSnd) { S.hatchSnd = true; clunk(0.8); burst(0.18, 1.8, 'bandpass', 500, 0.4, 0.1); }
    const sp = Math.abs(run01(S.t + 0.05, LIFT.T, 3, 6) - k) / 0.05;   // how fast, 0..1-ish
    if (AC) { setG(SND.rumble, 0.6 * clamp(sp * 6, 0, 1), dt); setG(SND.motor, 0.09 * clamp(sp * 6, 0, 1), dt); SND.motorO.frequency.value = 30 + 25 * clamp(sp * 6, 0, 1); }
    const lev = Math.floor(LIFTG.position.y / 6); if (S.lev !== undefined && lev !== S.lev) burst(0.08, 0.2, 'bandpass', 1600, 2);
    S.lev = lev;
    if (S.t >= LIFT.T && !S.stopped) { S.stopped = true; clunk(1.2); }
    if (S.t > LIFT.T + 0.6) { GATE.position.y = 2.4 * smooth(LIFT.T + 0.6, LIFT.T + 2.4, S.t); if (!S.gateSnd) { S.gateSnd = true; burst(0.2, 1.6, 'bandpass', 900, 1.5); } }
    if (S.t > LIFT.T + 2.4) { S.phase = 'roof'; S.t = 0; lampLift.intensity = 9; }
  } else if (S.phase === 'roof') {
    if (!pz && !loading) step(dt);
    if (!S.titled && S.t > 1.2) { S.titled = true; TITLE.style.opacity = '1'; setTimeout(() => { TITLE.style.opacity = '0'; }, 6500); }
    if (S.t > 40 && !S.obj) { S.obj = true; OBJ('Take the cable car'); }
    // in the car for a moment, and it goes
    const inside = Math.abs(P.pos.x) < 0.9 && P.pos.z < CAR_A.z + 1.3 && P.pos.z > CAR_A.z - 1.4;
    S.inside = inside ? (S.inside || 0) + dt : 0;
    if (S.inside > 0.8) { S.phase = 'ride'; S.t = 0; S.ride = 0; S.off = new V3(clamp(P.pos.x, -0.6, 0.6), 0, clamp(P.pos.z - CAR_A.z, -0.9, 0.9)); if (S.obj) OBJ('done'); clunk(0.6); }
  }
  if (S.phase === 'ride') {
    inCar = true;
    if (!S.off) S.off = new V3(0, 0, 0);
    const shut = smooth(0, 1.4, S.t); doorsSet(DOORS.rear, 1 - shut); if (S.t < 0.05 && !S.doorSnd) { S.doorSnd = true; burst(0.15, 1.2, 'bandpass', 1200, 1); }
    const rt = Math.max(0, S.t - 2.2); S.rideS = run01(rt, RIDE_T, 7, 9);
    carFloor(S.rideS, carPos);
    if (S.rideS > 0.49 && S.rideS < 0.51 && !S.pylon) { S.pylon = true; clunk(0.9); burst(0.3, 0.9, 'bandpass', 600, 1.2, 0.05); S.jolt = 1; }
    S.jolt = (S.jolt || 0) * Math.exp(-dt * 2.5);
    const v = (run01(rt + 0.1, RIDE_T, 7, 9) - S.rideS) * 10 * RIDE_T * 0.001;   // (a rough speed, for the sway and the hum)
    CAR.rotation.set(Math.sin(time * 0.7) * 0.012 + S.jolt * 0.04 * Math.sin(time * 9), 0, Math.sin(time * 0.45) * 0.018 + S.jolt * 0.03 * Math.sin(time * 7));
    if (rt >= RIDE_T) { const o = smooth(RIDE_T + 2.2 + 0.4, RIDE_T + 2.2 + 1.8, S.t); doorsSet(DOORS.front, o); if (!S.arrSnd) { S.arrSnd = true; clunk(1); setTimeout(() => burst(0.15, 1.2, 'bandpass', 1200, 1), 400); } if (o >= 1) { S.phase = 'deck'; S.t = 0; TITLE2.style.opacity = '1'; setTimeout(() => { TITLE2.style.opacity = '0'; }, 5000); } }
    if (AC) { setG(SND.hum, 0.02 + 0.05 * clamp(v * 30, 0, 1), dt); }
    if (S.phase === 'ride') { CAR.position.copy(carPos); CAR.updateMatrixWorld(true); tmpV.copy(S.off); CAR.localToWorld(tmpV); P.pos.copy(tmpV); }
  } else if (S.phase !== 'deck') {
    CAR.position.copy(CAR_A); CAR.rotation.set(0, 0, 0);
    if (S.phase !== 'ride') doorsSet(DOORS.rear, 1);
  }
  if (S.phase === 'deck') {
    CAR.position.copy(CAR_B); CAR.rotation.set(0, 0, 0);
    if (S.door < 0) { if (!pz) step(dt); const nd = nearDoor(); HINT.style.opacity = nd ? '1' : '0'; if (S.t > 30 && !S.obj2) { S.obj2 = true; OBJ('Open the door'); } }
    else {
      S.door += dt; const k = smooth(0.4, 2.6, S.door); DOOR.seam.visible = S.door > 0.1;
      for (const d of DOOR.leaves) d.leaf.position.x = d.x0 + d.sx * 0.5 * k;
      lampDeck.intensity = 22 + 120 * k;
      if (S.door > 2.4) goSpire();
    }
  }
  U.uInCar.value = inCar ? 1 : 0;
  lampCar.position.copy(CAR.position).add(tmpV.set(0, 2.1, 0)); lampCar.intensity = inCar || S.phase === 'deck' || S.phase === 'roof' ? 5 : 0;

  // sound: rain and wind everywhere outside, muffled in the shaft and in the car
  if (AC) {
    const outside = S.phase === 'lift' ? smooth(-25, -2, LIFTG.position.y) * HATCH.open : 1, muff = S.phase === 'lift' ? 1 - outside : inCar ? 1 : 0;
    setG(SND.rain, 0.03 + 0.14 * outside * (1 - 0.55 * muff), dt); SND.rainF.frequency.value = muff > 0.5 ? 1400 : 6000;
    setG(SND.roar, 0.05 + 0.12 * outside, dt); setG(SND.wind, (0.04 + 0.22 * outside) * (inCar ? 0.6 : 1), dt);
    if (S.phase !== 'lift') { setG(SND.rumble, 0, dt); setG(SND.motor, 0, dt); }
    if (!inCar) setG(SND.hum, 0, dt);
  }

  // the camera: your eyes
  camera.position.set(P.pos.x, P.pos.y + EYE + (S.phase === 'roof' || S.phase === 'deck' ? Math.sin(P.bob * Math.PI / 0.72 * 2) * 0.025 : 0), P.pos.z);
  camera.rotation.set(P.pitch + (inCar ? CAR.rotation.x : 0), P.yaw, inCar ? CAR.rotation.z * 0.6 : 0);
  sky.position.copy(camera.position);
  flashLight.position.copy(camera.position).add(tmpV.set(0, 200, -400)); flashLight.target.position.copy(camera.position);
  composer.render();
}
requestAnimationFrame(frame);
// a handle for testing from the console
window.__top = { S, P, U, camera, CAR, LIFTG, jump, PULSE, WALKERS, TOWERS, renderer, goSpire, skip(sec) { S.t += sec; } };
