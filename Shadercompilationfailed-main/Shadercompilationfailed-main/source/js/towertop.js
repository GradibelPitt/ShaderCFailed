// The roof of the Black Tower, and the cable car to the Spire (towertop.html). Comes after The Deep: through the Shepherd's iris door the
// gantry is a freight lift, and it goes up, for a long time, through a square shaft in the dark. A hatch opens over your head and the rain
// comes in. Then you are on top of the tower, at night, in a storm, and there is a city.
// On every side, to the end of sight, towers the same as this one: black, every one covered in small red lights, the far ones taller and
// taller until they are only shapes with their heads in the cloud. Between their feet, deep in red mist, what the city was: high-rises
// with their windows lit and nobody at them, neon up their corners, signs, walls of screens still running, lines of small machines
// in the air, searchlights, three black hulls going slowly overhead, pictures as tall as towers thrown up into the rain. LUCID CARE,
// the signs say. SLEEP. YOU ARE SAFE. There are no streets under it any more and nothing drives: the towers stand in a sea of blood,
// and where the ground comes out of the blood it is flesh, like the outside of a heart, with vessels as wide as the streets were
// lying over it and up the feet of the towers, beating.
// And not all of it was built: among the towers stand others of ribbed iron that lean and twist and curl over at the top like horns,
// their mouths lit inside, or end in a hand of claws; the same thing has started on the towers' own roofs. Between everything, at every
// height, bridges: walkways of lit glass, open trusses, pipes, ribbed tubes that sag. Some go over the cable, some under it.
// All the flashes in the sky come from one place, straight ahead: a tower far taller than the rest, the Spire, LUCID CARE down the side
// of it in letters forty metres high, the whole storm turning round its top and a red square of light pulsing there. A cable runs from
// the edge of this roof to it. The car is waiting.
// The ride takes about a minute, first person, the head free: rain running down the glass, the car going down into the top of the mist
// and up again, signs going past the windows, machines walking between the towers far below with lights on the ground under them, and
// in the openings of the nearer towers the pods beat, pink. Nobody says anything. At the far end a deck on the side of the Spire and a
// big sealed door, LUCID CARE over it. E opens it, and the control room is another page (spire.html, built elsewhere).
// Always first person. No fighting here. English only on screen.
// How it is drawn: every far thing works out its own light and its own haze (one piece of shader, COMMON, shared by all of them and put
// into three's own materials as well); the wet roof and the drops on the car's glass look into six pictures taken round you as you go.
// Testing: towertop.html#roof (on the roof, lift done), #ride (in the car, leaving), #door (on the Spire deck). window.__top in the console.
// towertop.html?q=lock stops the picture being drawn smaller when the frames are slow.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { warmShaders } from './shaderwarm.js';
import './bloomguard.js';   // (a NaN pixel in the picture can no longer bloom into a black square over the view)
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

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
const LIFT = { x: 0, z: 12, from: -77, T: 16, half: 1.8 };   // the shaft, where the lift comes up from, how long it takes
const CAR_A = new V3(0, 0, -46.5), CAR_B = new V3(0, 30, -1416), HANG = 3.8;   // the car's floor at each end
const SPIRE = { x: 0, z: -1500, r: 70, top: 900, cube: 1010 };
const DECK_Y = 30, DOOR_Z = -1429;
const GROUND_Y = -320;
// The line does not go straight there. It swings out to one side and back to the other between the towers, close enough to their walls
// to see into the pods, runs through the gaps between high-rises taller than it, drops to just over the top of the mist and climbs again,
// and rides over a pylon on a tower's roof at each bend. These are where the car's floor goes (x, y, z), from the roof's station to the
// Spire's; it only ever goes one way in z (lineAtZ depends on that), and it leaves and arrives straight, along -z.
const LINE_PTS = [[0, 0, -46.5], [0, -3, -95], [50, -24, -205], [74, -58, -330], [14, -42, -470], [-66, -8, -598], [-94, 42, -728],
  [-36, 20, -858], [56, -32, -985], [80, -54, -1098], [26, -6, -1222], [0, 22, -1330], [0, 30, -1416]];
const LINE = new THREE.CatmullRomCurve3(LINE_PTS.map((p) => new V3(p[0], p[1], p[2])), false, 'centripetal');
const LINE_LEN = LINE.getLength(), RIDE_T = Math.round(LINE_LEN / 21);   // (the car's speed as before; the way is longer)
const LS = LINE.getSpacedPoints(800), LS_N = LS.length - 1, lineTmp = new V3();
const carFloor = (s, out) => out.copy(LINE.getPointAt(clamp(s, 0, 1)));
const lineHead = (s) => { const t = LINE.getTangentAt(clamp(s, 0.0005, 0.9995)); return Math.atan2(-t.x, -t.z); };   // which way the car faces (0: along -z)
const lineS = (p) => { let bi = 0, bd = 1e9; LS.forEach((q, i) => { const d = (q.x - p[0]) ** 2 + (q.y - p[1]) ** 2 + (q.z - p[2]) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi / LS_N; };
// the line where it crosses a given z (past its ends: its ends)
function lineAtZ(z) {
  if (z >= LS[0].z) return lineTmp.copy(LS[0]); if (z <= LS[LS_N].z) return lineTmp.copy(LS[LS_N]);
  let lo = 0, hi = LS_N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (LS[m].z > z) lo = m; else hi = m; }
  return lineTmp.copy(LS[lo]).lerp(LS[hi], (LS[lo].z - z) / Math.max(1e-6, LS[lo].z - LS[hi].z));
}
const cableX = (z) => lineAtZ(z).x;
// the pylons: on the roof of a tower under each bend (the bump as the car goes over: s)
const PYLONS = [2, 4, 6, 8, 10].map((i) => { const [x, y, z] = LINE_PTS[i]; return { x, y, z, s: lineS(LINE_PTS[i]), top: y - 44, head: 0 }; });
PYLONS.forEach((p) => { p.head = lineHead(p.s); });

/* ---------------- renderer ---------------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// If the frames come slowly the picture is drawn smaller, a step at a time (never under 55%), and bigger again when there is room.
// towertop.html?q=lock keeps it as it is.
const Q = { scale: 1, lock: /[?&]q=lock/.test(location.search), acc: 0, n: 0, cool: 5 };
const pickPR = () => Math.min(window.devicePixelRatio || 1, Math.sqrt(2.2e6 / Math.max(1, innerWidth * innerHeight)), 1.5) * Q.scale;
renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x040101);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 40000); camera.rotation.order = 'YXZ';
scene.add(camera);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.72, 0.62, 0.88); composer.addPass(bloom);
composer.addPass(new OutputPass());
// the last thing the picture goes through: the colours pulled apart a little toward the corners, the corners darker, and grain
const LENS = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv;
  float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main(){
    vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 o = c * r2 * 0.014;
    vec3 col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
    float lu = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lu), col, 0.78);                                                              // a little of the colour out of it
    col *= mix(vec3(1.14, 0.74, 0.72), vec3(1.0, 0.86, 0.82), smoothstep(0.05, 0.70, lu));     // every tone pulled toward dark red, the shadows most
    col += vec3(0.010, 0.0, 0.0) * (1.0 - lu);                                                   // and the blacks a breath of red
    col *= 1.0 - 0.40 * smoothstep(0.10, 0.60, r2);
    col += (h2(gl_FragCoord.xy + fract(uT) * 91.7) - 0.5) * 0.026;
    gl_FragColor = vec4(col, 1.0);
  }` });
composer.addPass(LENS);
function resize() { renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

/* ---------------- shared shader pieces ---------------- */
const U = { uTime: { value: 0 }, uFlash: { value: 0 }, uPulse: { value: 0 }, uRing: { value: 0 }, uRingA: { value: 0 }, uInCar: { value: 0 },
  uSpire: { value: new V3(SPIRE.x, SPIRE.cube, SPIRE.z) }, uSpot: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uRainVel: { value: new V3(5.5, -25, 2.2) }, uWind: { value: new V3() }, uCamVel: { value: new V3() }, uBolt: { value: 0 }, uEnv: { value: null }, uCarInv: { value: new THREE.Matrix4() } };   // (uEnv: the six pictures round you, once they are taken: see the wet)
// (the names here keep clear of three's own: this piece also goes into its materials, for the air: see fogify)
const COMMON = `
uniform float uTime, uFlash, uPulse, uRing, uRingA, uInCar; uniform vec3 uSpire;
const float kPI = 3.14159265, kTAU = 6.2831853;
float hash1(float n){ return fract(sin(n) * 43758.5453); }
float hash2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0 + i.z * 113.0;
  return mix(mix(mix(hash1(n), hash1(n + 1.0), f.x), mix(hash1(n + 57.0), hash1(n + 58.0), f.x), f.y),
             mix(mix(hash1(n + 113.0), hash1(n + 114.0), f.x), mix(hash1(n + 170.0), hash1(n + 171.0), f.x), f.y), f.z); }
float vnoise2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm4(vec2 p){ float s = 0.5 * vnoise2(p); p = p * 2.03 + vec2(17.1, 9.2); s += 0.25 * vnoise2(p); p = p * 2.01 + vec2(3.7, 21.4);
  s += 0.125 * vnoise2(p); p = p * 2.02 + vec2(11.3, 5.9); s += 0.0625 * vnoise2(p); return s / 0.9375; }
float beat(float x){ x = fract(x); return exp(-pow((x - 0.08) * 20.0, 2.0)) + 0.55 * exp(-pow((x - 0.25) * 18.0, 2.0)); }
float pulseAt(float y, float k){ return 0.78 + 0.22 * beat(uTime * 0.72 - y * 0.011 + k); }
// a thin line of light, d from its middle and w wide: it does not flicker away when it is thinner than a pixel
#ifndef NO_DERIV
float ln(float d, float w){ float a = fwidth(d) + 1e-5; return smoothstep(w + a, max(w - a, 0.0), abs(d)) * min(1.0, 0.9 * w / a + 0.035); }
#endif
vec3 neon(float i){ return i < 0.5 ? vec3(1.0, 0.10, 0.07) : i < 1.5 ? vec3(1.0, 0.12, 0.55) : i < 2.5 ? vec3(0.10, 0.85, 1.0) : i < 3.5 ? vec3(1.0, 0.55, 0.12) : vec3(0.55, 0.30, 1.0); }
// The air. Rain-haze everywhere, thin; and under it a sea of mist that thickens all the way down to the blood and holds the city's light:
// red, mostly (every pod in every tower), and here and there the colour of whatever signs burn underneath. Higher up it is only the storm.
const float FOG_Y0 = ${GROUND_Y.toFixed(1)}, FOG_H = 118.0, FOG_K0 = 0.0042, FOG_KU = 0.00020;
vec3 hazeCol(vec3 dir, vec3 p){
  float n = vnoise2(p.xz * 0.0011 + 3.0), m = vnoise2(p.xz * 0.0017 + 40.0);
  vec3 low = mix(vec3(0.085, 0.010, 0.009), vec3(0.062, 0.008, 0.014), smoothstep(0.45, 0.80, n));   // dark blood-red mist, all one family
  low *= 0.80 + 0.35 * smoothstep(0.55, 0.90, m);
  vec3 c = mix(low, vec3(0.048, 0.008, 0.008), smoothstep(-0.30, 0.03, dir.y));
  c = mix(c, vec3(0.016, 0.004, 0.005), smoothstep(0.0, 0.34, dir.y));
  float sd = max(dot(dir, normalize(uSpire - cameraPosition)), 0.0), s2 = sd * sd, s4 = s2 * s2;
  c += vec3(1.0, 0.10, 0.05) * (0.035 + 0.16 * uPulse) * s4 * s2;            // the red of the cube, in the air round it
  c += vec3(0.95, 0.55, 0.50) * uFlash * (0.018 + 0.30 * s4);                 // and the white of each flash
  return c;
}
float fogAmount(vec3 p){
  vec3 d = p - cameraPosition; float l = length(d);
  float a = (cameraPosition.y - FOG_Y0) / FOG_H, b = d.y / FOG_H;
  float eb = abs(b) < 0.02 ? 1.0 - 0.5 * b : (1.0 - exp(-b)) / b;
  return 1.0 - exp(-l * (FOG_KU + FOG_K0 * exp(-a) * eb));
}
vec3 haze(vec3 col, vec3 p){ return mix(col, hazeCol(normalize(p - cameraPosition), p), fogAmount(p)); }
`;
const COMMON_V = '#define NO_DERIV\n' + COMMON;   // (for a vertex shader: no fwidth there)
const VW = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FAR = [];   // everything that is scenery: what the first picture of the surroundings is taken of (see the mirror, further down)
const far = (o) => { FAR.push(o); scene.add(o); return o; };

/* ---------------- the sky ---------------- */
// One low deck of cloud over everything, lit red from under by the city, and the whole storm turning slowly round the Spire's top like
// water round a drain. Every flash comes from there: brightest in the eye of it, and a ring of light that goes out across the cloud the
// way a ripple goes out on water. The cloud is put in the world, not round your head: under way in the car it slides over you.
const sky = new THREE.Mesh(new THREE.SphereGeometry(22000, 48, 24), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `varying vec3 vW;
  float fbmS(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise2(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s / 0.96875; }
  void main(){
    vec3 d = normalize(vW - cameraPosition); float up = d.y;
    vec3 hz = hazeCol(d, cameraPosition + d * 7000.0);
    if (up < 0.0) { gl_FragColor = vec4(hz, 1.0); return; }
    const float CH = 1180.0;
    vec2 q = cameraPosition.xz + d.xz / (up + 0.05) * (CH - cameraPosition.y);
    vec2 rel = q - uSpire.xz; float r = length(rel);
    float sw = 2.4 * exp(-r / 2400.0) + uTime * 0.016 * exp(-r / 4500.0), cs = cos(sw), sn = sin(sw);
    vec2 rq = vec2(cs * rel.x - sn * rel.y, sn * rel.x + cs * rel.y);
    vec2 w = rq * 0.00042 + vec2(uTime * 0.0045, uTime * 0.0016);
    float n1 = fbmS(w), n2 = fbmS(w * 3.3 + vec2(n1 * 1.9, -uTime * 0.008));
    float cl = n1 * 0.62 + n2 * 0.38;
    float arms = 0.5 + 0.5 * sin(atan(rq.y, rq.x) * 3.0 + log(r + 80.0) * 3.4 - uTime * 0.03);
    cl = mix(cl, cl * (0.45 + 0.9 * arms), exp(-r / 3200.0));
    float belly = smoothstep(0.30, 0.78, cl);
    float farK = smoothstep(0.60, 0.04, up);
    vec3 c = mix(vec3(0.018, 0.004, 0.005), vec3(0.060, 0.010, 0.010), farK) * (0.22 + 1.7 * belly * belly);
    float eye = exp(-r * r / (300.0 * 300.0)), halo = exp(-r / 1500.0);
    c += vec3(1.0, 0.10, 0.05) * (eye * (0.5 + 1.6 * uPulse) + halo * (0.03 + 0.13 * uPulse) * (0.35 + belly));
    float ring = exp(-pow((r - uRing * 2600.0) / 420.0, 2.0)) * uRingA;
    c += vec3(0.55, 0.64, 1.0) * (uFlash * (0.035 + 1.5 * halo * halo + 0.7 * eye) * (0.2 + 1.4 * belly) + ring * 0.45 * (0.25 + belly));
    float az = atan(d.z, d.x), sheet = vnoise(vec3(az * 7.0 + uTime * 0.35, up * 2.0 + uTime * 1.8, 3.0)) * vnoise(vec3(az * 60.0, up * 9.0 + uTime * 14.0, 1.0));
    c += vec3(0.055, 0.020, 0.020) * sheet * (0.4 + 3.0 * uFlash);
    gl_FragColor = vec4(mix(c, hz, smoothstep(0.20, 0.0, up)), 1.0);
  }` }));
sky.renderOrder = 6; sky.frustumCulled = false; far(sky);

/* ---------------- the field: the city ---------------- */
// The same towers as the one you came up through, black, studded all over with small red lights (a pod behind each one), to the end of
// sight: further off they are taller, and the furthest are only shapes in the haze with their heads in the cloud. Between them, lower
// down, what is left of a city: blocks of high-rises with their windows lit and nobody at them, neon up their corners, signs, walls of
// screens still running. It stands on a grid, 250 m from one old street to the next; every tower and every block has a square of it.
const CELL = 250, key = (i, j) => i + ',' + j;
const lineD = (x, z) => { if (z > 0) return Math.hypot(x, z); if (z < -1500) return Math.hypot(x, z + 1500); return Math.abs(x - cableX(clamp(z, -1416, -46.5))); };   // how far from the line you ride along
const cableY = (z) => lineAtZ(z).y;   // (the car's floor where the line crosses z; the cable is HANG over it)
const TOWERS = [], BLOCKS = [], SIGNS = [], RISERS = [], FREE = [], BESIDE = [], GATES = [];   // (GATES: the two places the line goes between bridges, left then right)
const lineGap = (x, z) => { let m = 1e18; for (const p of LS) { const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (d < m) m = d; } return Math.sqrt(m); };   // (from the line itself, the nearest point of it)
const boxGapLS = (x, z, hx, hz) => { let m = 1e9; for (const p of LS) m = Math.min(m, Math.hypot(Math.max(0, Math.abs(p.x - x) - hx), Math.max(0, Math.abs(p.z - z) - hz))); return m; };   // (FREE: the gaps nothing was built in: see what has grown)
const NEON = [[1.0, 0.10, 0.07], [1.0, 0.12, 0.55], [0.10, 0.85, 1.0], [1.0, 0.55, 0.12], [0.55, 0.30, 1.0]];
{
  const r = mulberry32(417), rb = mulberry32(2049);
  TOWERS.push({ x: 0, z: 0, r: ROOF_R, top: -0.3, win: 1, wa: Math.PI * 0.5, self: true });   // this one
  for (const p of PYLONS) TOWERS.push({ x: p.x, z: p.z, r: 26, top: p.top, win: 1, wa: p.head + Math.PI / 2, pylon: true });   // the ones under the pylons
  // beside the line, one side then the other (s, side: 1 right / -1 left, how far the wall is from the car, radius, roof over the car):
  // close enough that the car goes right past their openings, the pods beating a few metres from the glass
  const along = (s, side, gap, size) => { const p = LINE.getPointAt(s), t = LINE.getTangentAt(s), n = new V3(-t.z, 0, t.x).normalize();
    return { x: p.x + n.x * side * (gap + size), z: p.z + n.z * side * (gap + size), y: p.y, px: p.x, pz: p.z }; };
  const shipWay = (z, size) => Math.abs(z + 490) < size + 52;   // (where the big machine comes over the line, everything stays low)
  for (const s of [0.44, 0.54, 0.75, 0.81]) {   // first the left swing, then the right: a tower each side, the bridges strung between them (see the bridges)
    const pair = []; for (const side of [1, -1]) { const a = along(s, side, 15, 34);
      const t = { x: a.x, z: a.z, r: 34, top: a.y + (side < 0 ? 300 : s < 0.6 ? 165 : 390), win: 1, wa: Math.atan2(a.pz - a.z, a.px - a.x), side, gate: true }; TOWERS.push(t); BESIDE.push(t); pair.push(t); }
    GATES.push({ s, pair });
  }
  for (const [s, side, gap, rad, over] of [[0.085, 1, 20, 28, 40], [0.16, -1, 24, 36, -18], [0.255, 1, 18, 30, 22], [0.37, -1, 22, 34, 70], [0.45, 1, 26, 40, 36],
    [0.56, -1, 18, 30, 48], [0.645, 1, 22, 38, 76], [0.735, -1, 20, 32, 30], [0.83, 1, 24, 36, 58], [0.9, -1, 26, 34, 44]]) {
    const rr = rad * 1.5, a = along(s, side, gap, rr); if (TOWERS.some((t) => Math.hypot(t.x - a.x, t.z - a.z) < t.r + rr + 10)) continue;
    let top = a.y + 150 + over * 3.2; if (shipWay(a.z, rr)) top = Math.min(top, -12);
    const t = { x: a.x, z: a.z, r: rr, top, win: 1, wa: Math.atan2(a.pz - a.z, a.px - a.x), side };
    TOWERS.push(t); BESIDE.push(t);
  }
  const HAND = TOWERS.slice(), HERO = [];
  const hitsHand = (x, z, rad) => HAND.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + rad + 14) || HERO.some((h) => Math.hypot(h.x - x, h.z - z) < Math.hypot(h.hx, h.hz) + rad + 10)
    || Math.hypot(x - SPIRE.x, z - SPIRE.z) < 215 + rad;
  const taken = new Set(HAND.map((t) => key(Math.round(t.x / CELL), Math.round(t.z / CELL)))); taken.add(key(0, -6));
  const pickCol = (q) => (q < 0.36 ? 0 : q < 0.56 ? 1 : q < 0.76 ? 2 : q < 0.90 ? 3 : 4);
  // a high-rise: up to three blocks, each smaller than the one under it, and now and then a mast with a lamp
  const riser = (x, z, hx, hz, top, hero) => {
    const seed = rb() * 100, col = pickCol(rb()), style = Math.floor(rb() * 3), tiers = hero ? 1 : top > -200 ? 1 + Math.floor(rb() * 2.6) : 1 + Math.floor(rb() * 1.5);
    const bot = GROUND_Y - 8, H = top - bot, cuts = tiers === 1 ? [1] : tiers === 2 ? [0.72, 1] : [0.58, 0.84, 1];
    let y0 = bot, k = 1, mast = false; const lv = [];
    cuts.forEach((c, i) => { const y1 = bot + H * c; BLOCKS.push({ x, z, hx: hx * k, hz: hz * k, y0, y1, seed: seed + i * 0.37, col, style, flag: hero || 0 }); lv.push([y1, k]); y0 = y1; k *= 0.70; });
    if (rb() < 0.36) { const mh = 16 + rb() * 40; BLOCKS.push({ x: x + (rb() - 0.5) * hx * k, z: z + (rb() - 0.5) * hz * k, hx: 0.7, hz: 0.7, y0: top, y1: top + mh, seed, col, style: 0, flag: 1 }); mast = true; }
    return { x, z, hx, hz, top, col, seed, tk: k / 0.70, lv, mast };
  };
  // high-rises right beside the line, higher than the car: in pairs where the line goes through between them, their signs going past the
  // windows on both sides (s, side, gap from the car to the wall, half its width, half its depth, roof over the car)
  for (const [s, side, gap, hx, hz, over] of [[0.04, -1, 16, 18, 18, 30], [0.125, -1, 16, 20, 22, 46], [0.125, 1, 18, 18, 20, 30], [0.21, -1, 14, 22, 20, 52],
    [0.3, 1, 16, 22, 22, 40], [0.3, -1, 18, 20, 20, 62], [0.41, -1, 18, 20, 22, 34], [0.5, -1, 16, 22, 22, 44], [0.5, 1, 16, 20, 22, 58], [0.6, 1, 14, 22, 20, 34],
    [0.69, -1, 16, 22, 22, 56], [0.78, 1, 16, 20, 22, 40], [0.78, -1, 18, 22, 20, 30], [0.87, -1, 14, 20, 22, 50], [0.94, 1, 18, 20, 20, 36]].map(([s, side, gap, hx, hz, over]) => [s, side, gap, hx * 1.5, hz * 1.5, 150 + over * 3])) {
    // (out from the line until the nearest corner is far enough off for the sign down its side to clear the car)
    let a = along(s, side, gap, Math.max(hx, hz)), g2 = gap; const sz = Math.hypot(hx, hz);
    const boxGap = (q) => { let m = 1e9; for (const p of LS) m = Math.min(m, Math.hypot(Math.max(0, Math.abs(p.x - q.x) - hx), Math.max(0, Math.abs(p.z - q.z) - hz))); return m; };
    for (let k = 0; k < 20 && boxGap(a) < 17; k++) { g2 += 2; a = along(s, side, g2, Math.max(hx, hz)); }
    if (HAND.some((t) => Math.hypot(t.x - a.x, t.z - a.z) < t.r + sz + 8) || HERO.some((h) => Math.hypot(h.x - a.x, h.z - a.z) < Math.hypot(h.hx, h.hz) + sz + 6)) continue;
    let top = a.y + over; if (shipWay(a.z, sz)) top = Math.min(top, -14);
    const h = Object.assign(riser(a.x, a.z, hx, hz, top, side > 0 ? 3 : 2), { hero: true, side: a.x > a.px ? 1 : -1 }); RISERS.push(h); HERO.push(h);
  }
  const NI = 31;
  for (let i = -NI; i <= NI; i++) for (let j = -NI - 3; j <= NI - 3; j++) {
    const cx = i * CELL, cz = j * CELL, dMid = Math.hypot(cx, cz + 750), dRoof = Math.hypot(cx, cz);
    if (dMid > 7600 || taken.has(key(i, j))) continue;
    const corridor = cz <= 60 && cz >= -1520 && Math.abs(cx - cableX(cz)) < 175, q = r();
    if (!corridor && q < 0.56) {
      let rad = 40 + r() * 48, top = 150 + r() * 470 + (r() < 0.15 ? 300 : 0);
      const q2 = r(), off = Math.abs(Math.atan2(cx, -cz));          // how far round from the way to the Spire, seen from the roof
      if (dRoof > 3400 && q2 < 0.085 && off > 0.32) { rad = 100 + r() * 24; top = 1000 + r() * 160; }       // a giant: its head in the cloud
      else if (dRoof > 1500 && q2 < 0.20) { rad = 70 + r() * 28; top = 600 + r() * 480; }
      else if (dRoof > 700) top += Math.min(380, (dRoof - 700) * 0.16) * r() * r();
      const jit = Math.max(0, Math.min(40, CELL / 2 - rad - 16)), x = cx + (r() * 2 - 1) * jit, z = cz + (r() * 2 - 1) * jit;
      if (hitsHand(x, z, rad)) continue;
      if (Math.hypot(x - SPIRE.x, z - SPIRE.z) < 800) top = Math.min(top, 640);                 // (nothing near the Spire comes anywhere near as high as it)
      if (Math.abs(z + 490) < rad + 44 && Math.abs(x) < 860) top = Math.min(top, -24);        // (the way the big machine comes over the line is kept clear)
      if (z < 80 && z > -1500) { const gp = lineGap(x, z); if (gp < rad + 22) { if (gp - 22 >= 26) rad = gp - 22; else top = Math.min(top, cableY(z) - 40); } }   // (nothing in the car's way: a wall beside it, or under it)
      TOWERS.push({ x, z, r: rad, top, win: r() < 0.5 ? 1 : 0, wa: r() * TAU });
    } else if (dMid < 4400 && q < 0.93) {
      const n = 1 + Math.floor(rb() * 3.3), slots = [[-62, -62], [62, -62], [-62, 62], [62, 62]].sort(() => rb() - 0.5);
      for (let k = 0; k < n; k++) {
        const one = n === 1; let hx = one ? 46 + rb() * 40 : 24 + rb() * 26, hz = one ? 46 + rb() * 40 : 24 + rb() * 26;
        const x = cx + (one ? 0 : slots[k][0] + (rb() - 0.5) * 14), z = cz + (one ? 0 : slots[k][1] + (rb() - 0.5) * 14);
        let top = 60 + 560 * Math.pow(rb(), 1.3);
        const q7 = !corridor && Math.abs(i) > 1 ? rb() : 1;                                      // more than a few come up past your roof
        if (q7 < 0.075) top = 500 + rb() * 400; else if (q7 < 0.15) top = 300 + (q7 - 0.075) / 0.075 * 300;
        if (z < 60 && z > -1480 && Math.abs(x - cableX(z)) < Math.max(hx, hz) * 1.5 + 40) { let g = boxGapLS(x, z, hx, hz);   // nothing in the car's way: narrower, or else low under it
          for (let k = 0; k < 8 && g < 18 && hx > 14; k++) { hx *= 0.85; hz *= 0.85; g = boxGapLS(x, z, hx, hz); } if (g < 18) top = Math.min(top, cableY(z) - 46); }
        if (Math.abs(z + 490) < hz + 50 && Math.abs(x) < 860) top = Math.min(top, -34);
        if (hitsHand(x, z, Math.max(hx, hz) * 1.2) || RISERS.some((h) => h.hero && Math.abs(h.x - x) < h.hx + hx + 8 && Math.abs(h.z - z) < h.hz + hz + 8)) continue;
        RISERS.push(riser(x, z, hx, hz, top, 0));
      }
      if (n > 1) for (let k = n; k < 4; k++) FREE.push({ x: cx + slots[k][0], z: cz + slots[k][1] });
    } else if (!corridor) FREE.push({ x: cx, z: cz, big: true });
  }
  // drawn nearest first (nearest to the line you ride along), so that what is hidden behind is not worked out
  TOWERS.sort((a, b) => lineD(a.x, a.z) - a.r - (lineD(b.x, b.z) - b.r)); BLOCKS.sort((a, b) => lineD(a.x, a.z) - lineD(b.x, b.z));

  /* -- the towers -- */
  const BOT = -1600;
  const g = new THREE.CylinderGeometry(1, 1, 1, 36, 1, false); g.translate(0, 0.5, 0);
  const aWin = new Float32Array(TOWERS.length * 3); TOWERS.forEach((t, i) => { aWin[i * 3] = t.win; aWin[i * 3 + 1] = t.wa; aWin[i * 3 + 2] = (t.seed = r()); });
  g.setAttribute('aWin', new THREE.InstancedBufferAttribute(aWin, 3));
  const mat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
    vertexShader: `attribute vec3 aWin; varying vec3 vW, vC; varying float vR, vTop, vCap; varying vec3 vWin;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vR = length(instanceMatrix[0].xyz); vTop = vC.y + length(instanceMatrix[1].xyz); vCap = normal.y; vWin = aWin; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + `varying vec3 vW, vC; varying float vR, vTop, vCap; varying vec3 vWin;
    void main(){
      vec2 rel = vW.xz - vC.xz; float an = atan(rel.y, rel.x), h = vWin.z;
      vec3 v = normalize(cameraPosition - vW);
      vec3 c;
      if (vCap > 0.5) {   // the roof: wet black, a ring of red round the inside of its edge, lamps blinking on the edge itself
        float rr = length(rel);
        c = vec3(0.010, 0.009, 0.010) * (0.6 + 0.4 * vnoise(vec3(vW.xz * 0.3, 1.0))) + hazeCol(vec3(0.0, 1.0, 0.0), vW) * 0.35;
        float seg = floor((an + kPI) / kTAU * 10.0), ba = fract((an + kPI) / kTAU * 10.0);
        float bd = length(vec2((ba - 0.5) * kTAU * vR / 10.0, rr - vR + 1.2));
        float blink = step(0.55, fract(uTime * 0.45 + h * 7.0 + seg * 0.137));
        c += vec3(1.0, 0.1, 0.05) * smoothstep(0.7, 0.0, bd) * blink * 5.0;
        c += vec3(1.0, 0.12, 0.07) * ln(rr - vR + 3.4, 0.22) * 1.5 * step(0.35, h);
      } else {
        vec2 cell = vec2(an * vR / 2.3, vW.y / 2.6); cell.x += 0.5 * mod(floor(cell.y), 2.0);
        vec2 id = floor(cell), f = fract(cell) - 0.5; float hh = hash2(id + vC.xz * 0.01);
        float dotv = smoothstep(0.26, 0.08, length(f * vec2(1.0, 0.75)));
        float fw = max(fwidth(cell.x), fwidth(cell.y)); dotv = mix(dotv, 0.15, smoothstep(0.08, 0.5, fw));
        float bandU = fract((vW.y + an * vR * 0.25) / 11.0), band = smoothstep(0.0, 0.04, bandU) * smoothstep(0.62, 0.58, bandU);
        float rib = smoothstep(0.0, 0.06, abs(fract(an * 12.0 / kTAU) - 0.5) - 0.04);
        dotv *= band * mix(1.0, rib, 0.8);
        c = vec3(1.0, 0.17, 0.11) * dotv * step(0.05, hh) * pulseAt(vW.y, hh * 0.2) * 1.7;
        // a collar every eighty metres or so, a line of light under it
        float cf = (fract(vW.y / 84.0 + h * 5.0) - 0.5) * 84.0;
        c *= 1.0 - smoothstep(2.6, 2.0, abs(cf));
        c += vec3(1.0, 0.15, 0.09) * ln(cf + 2.4, 0.24) * 1.7;
        // three lines of red up the whole tower, and something going up them
        float sd = (fract((an + kPI) / kTAU * 3.0 + h) - 0.5) * kTAU / 3.0 * vR;
        float run = 0.5 + 0.5 * smoothstep(0.72, 1.0, fract(vW.y * 0.005 - uTime * 0.21 + h * 3.0));
        c *= 1.0 - smoothstep(1.7, 1.2, abs(sd));
        c += vec3(1.0, 0.09, 0.05) * ln(sd, 0.32) * 2.4 * run;
        // the column of openings, and the pods in it
        float da = abs(mod(an - vWin.y + kPI, kTAU) - kPI) * vR;
        float win = vWin.x * smoothstep(3.4, 2.8, da) * step(vW.y, vTop - 3.0);
        if (win > 0.0) {
          vec2 pc = vec2(da / 2.2, vW.y / 2.6); vec2 pf = fract(pc) - 0.5; vec2 pid = floor(pc);
          float pod = smoothstep(0.42, 0.18, length(pf * vec2(0.9, 1.25)));
          float b = 0.55 + 0.9 * beat(uTime * 0.8 - vW.y * 0.004 + hash2(pid + vC.xz) * 0.15);
          float pfw = max(fwidth(pc.x), fwidth(pc.y)); pod = mix(pod, 0.35, smoothstep(0.1, 0.6, pfw));
          vec3 pink = vec3(1.0, 0.28, 0.42) * pod * b * 2.6 + vec3(0.25, 0.04, 0.05) * 0.6;
          c = mix(c, pink, win);
        }
        // wet: along its edges it holds the sky, and each flash
        vec3 n = normalize(vec3(rel.x, 0.0, rel.y)), toS = normalize(uSpire - vW); float fr = pow(1.0 - abs(dot(n, v)), 4.0);
        c += vec3(0.006, 0.005, 0.006) + vec3(0.11, 0.022, 0.020) * fr + vec3(0.5, 0.6, 0.95) * uFlash * (0.005 + 0.3 * fr) * (0.35 + 0.65 * max(dot(n, toS), 0.0));
      }
      gl_FragColor = vec4(haze(c, vW), 1.0);
    }` });
  const m = new THREE.InstancedMesh(g, mat, TOWERS.length); m.frustumCulled = false;
  const M = new THREE.Matrix4();
  TOWERS.forEach((t, i) => { M.makeScale(t.r, t.top - BOT, t.r); M.setPosition(t.x, BOT, t.z); m.setMatrixAt(i, M); });
  far(m);

  /* -- the high-rises -- */
  const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(0, 0.5, 0);
  const aInfo = new Float32Array(BLOCKS.length * 4); BLOCKS.forEach((b, i) => aInfo.set([b.seed, b.col, b.style, b.flag], i * 4));
  bg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
  const bmat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
    vertexShader: `attribute vec4 aInfo; varying vec3 vW, vL, vN, vHalf; varying vec4 vInfo;
      void main(){ vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * sc; vN = normal; vHalf = sc * 0.5; vInfo = aInfo;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + `varying vec3 vW, vL, vN, vHalf; varying vec4 vInfo;
    void main(){
      float seed = vInfo.x, style = vInfo.z, flag = vInfo.w; vec3 acc = neon(vInfo.y);
      vec3 v = normalize(cameraPosition - vW); vec3 c;
      float buzz = 0.86 + 0.14 * sin(uTime * 37.0 + seed * 90.0);
      float top = vHalf.y * 2.0 - vL.y;                 // metres under this block's top
      if (flag > 0.5 && flag < 1.5) {                   // a mast: a red lamp at its tip, on and off
        c = vec3(0.008) + vec3(1.0, 0.08, 0.05) * smoothstep(3.0, 0.6, top) * 6.0 * step(0.5, fract(uTime * 0.6 + seed * 7.0));
      } else if (vN.y > 0.5) {                          // the roof
        vec2 e = vHalf.xz - abs(vL.xz); float ed = min(e.x, e.y);
        c = vec3(0.010, 0.010, 0.012) * (0.6 + 0.5 * vnoise(vec3(vW.xz * 0.2, seed))) + hazeCol(vec3(0.0, 1.0, 0.0), vW) * 0.3;
        c += acc * ln(ed - 1.2, 0.24) * 2.0 * step(0.42, hash1(seed * 3.3)) * buzz;
        c += vec3(0.020, 0.018, 0.018) * step(0.8, hash2(floor(vW.xz / 6.0) + seed));
      } else {
        bool xf = abs(vN.x) > 0.5;
        float u = xf ? vL.z : vL.x, hw = xf ? vHalf.z : vHalf.x, face = xf ? (vN.x > 0.0 ? 0.0 : 1.0) : (vN.z > 0.0 ? 2.0 : 3.0);
        float y = vW.y;
        vec2 g = vec2(u / 3.2 + 100.0, y / 3.8 + 200.0); vec2 id = floor(g), f = fract(g);
        float h = hash2(id + vec2(seed * 17.0, face * 31.0)), fl = hash2(vec2(id.y, seed * 91.0 + face)), cl = hash2(vec2(id.x, seed * 7.0 + face));
        float lit = style < 0.5 ? step(0.70, h) : (style < 1.5 ? step(0.52, fl) * step(0.22, h) : step(0.58, cl) * step(0.25, h));
        float win = smoothstep(0.08, 0.15, f.x) * smoothstep(0.92, 0.85, f.x) * smoothstep(0.14, 0.22, f.y) * smoothstep(0.80, 0.70, f.y);
        float fw = max(fwidth(g.x), fwidth(g.y)), blur = smoothstep(0.2, 0.9, fw);
        vec3 wc = h > 0.93 ? vec3(1.0, 0.25, 0.35) : (fract(h * 7.0 + seed) > 0.78 ? vec3(0.55, 0.85, 1.0) : vec3(1.0, 0.62, 0.30));
        wc = mix(wc, vec3(0.95, 0.60, 0.42), blur);
        c = vec3(0.007, 0.007, 0.009) + wc * mix(win * lit, 0.13, blur) * (0.5 + 0.9 * fract(h * 13.0)) * 1.25;
        // neon: up the corners, round the top, and a band round every few floors
        c += acc * ln(hw - abs(u) - 0.6, 0.28) * 2.4 * buzz * step(0.55, hash1(seed * 5.1 + face));
        float by = y / 34.0 + seed * 3.0; c += acc * ln((fract(by) - 0.5) * 34.0, 0.3) * 1.8 * step(0.72, hash1(floor(by) * 3.7 + seed));
        c += acc * ln(top - 1.0, 0.36) * 2.2 * step(0.4, hash1(seed * 9.7));
        // a wall of screens on one face, still running
        float heroFace = flag > 2.5 ? 1.0 : 0.0;
        float on = flag > 1.5 ? step(abs(face - heroFace), 0.1) : step(0.74, hash1(seed * 2.3 + face * 0.37));
        vec2 vs = vec2(min(hw * 0.62, 14.0), 20.0 + 22.0 * hash1(seed * 6.3 + face));
        vec2 q = vec2(u - (hash1(seed * 4.1 + face) - 0.5) * hw * 0.5, top - 8.0 - vs.y);
        float qf = fwidth(q.x) + fwidth(q.y);
        if (on > 0.5 && abs(q.x) < vs.x && abs(q.y) < vs.y) {
          vec2 px = floor(q / 1.6); float tt = floor(uTime * (1.0 + 2.0 * hash1(seed)) + hash2(px * 0.37) * 2.0);
          float blk = hash2(px + tt * 7.3 + seed), bars = step(0.5, fract(q.y / (vs.y * 0.5) + uTime * 0.11 + seed));
          vec3 sc = mix(acc, vec3(1.0), 0.25 * blk) * (0.25 + 0.9 * blk * blk) * (0.55 + 0.45 * bars) * (0.78 + 0.22 * sin(q.y * 9.0));
          c = mix(sc, acc * 0.5, smoothstep(0.5, 2.5, qf)) * 1.55 * buzz;
        }
        c += vec3(0.5, 0.6, 0.95) * uFlash * 0.12 * pow(1.0 - abs(dot(vN, v)), 3.0) + vec3(0.07, 0.014, 0.013) * pow(1.0 - abs(dot(vN, v)), 4.0);
      }
      gl_FragColor = vec4(haze(c, vW), 1.0);
    }` });
  const bm = new THREE.InstancedMesh(bg, bmat, BLOCKS.length); bm.frustumCulled = false;
  BLOCKS.forEach((b, i) => { M.makeScale(b.hx * 2, b.y1 - b.y0, b.hz * 2); M.setPosition(b.x, b.y0, b.z); bm.setMatrixAt(i, M); });
  far(bm);

  /* -- where the signs hang -- */
  // kind: 0 a blade, hung down the side of something (letters one under another); 1 a board on a roof; 2 a mark
  const sign = (x, y, z, ry, w, h, kind, col, big) => SIGNS.push({ x, y, z, ry, w, h, kind, col, big: !!big });
  const rs = mulberry32(88);
  for (const b of RISERS) {
    const d = lineD(b.x, b.z); if (d > 3400 || (!b.hero && b.top < -215)) continue;
    const toLine = b.x > cableX(clamp(b.z, -1416, -46.5)) ? -1 : 1;   // which way the line is (the side its best sign faces)
    if (b.hero || rs() < 0.42) {                  // a blade down one corner, sticking out over the drop
      const w = b.hero ? 7 : 4.5 + rs() * 4, h = w * 4, sx = b.hero ? toLine : (rs() < 0.5 ? -1 : 1), sz = rs() < 0.5 ? -1 : 1;
      const sy = b.hero ? Math.min(b.top - h / 2 - 3, cableY(clamp(b.z, -1416, -46.5)) + 12 + rs() * 60) : b.top - h / 2 - 3 - rs() * 10;
      sign(b.x + sx * (b.hx * b.tk + w / 2 + 0.8), sy, b.z + sz * (b.hz * b.tk - 1.2), 0, w, h, 0, b.hero ? pickCol(rs()) : b.col);
    }
    if (b.hero || (b.top > -170 && rs() < 0.30)) {   // a board on the roof, facing the line
      const w = b.hero ? 34 : Math.min(2 * b.hx * b.tk, 26 + rs() * 22), h = w / 4;
      sign(b.x, b.top + h / 2 + 3.5, b.z, toLine * Math.PI / 2 + (b.hero ? 0 : (rs() - 0.5) * 1.2), w, h, 1, pickCol(rs())); b.board = true;
    }
    if (!b.hero && d < 1500 && rs() < 0.16) {      // the mark, on a frame on the roof
      const w = 12 + rs() * 10; sign(b.x, b.top + w / 2 + 2.5, b.z, rs() * TAU, w, w, 2, pickCol(rs())); b.board = true;
    }
  }
  for (const t of TOWERS) {                         // and down the sides of the towers, some of them, big enough to read a long way off
    const d = lineD(t.x, t.z); if (t.self || d > 4200 || t.top < -110 || rs() > (d < 400 ? 0.9 : 0.34)) continue;
    const big = t.r > 44, w = big ? 15 + rs() * 12 : 8 + rs() * 5, h = w * 4, a = t.side ? t.wa + (rs() < 0.5 ? 1 : -1) * (Math.PI / 2 + 0.2) : d < 400 ? (t.x > cableX(clamp(t.z, -1416, -46.5)) ? Math.PI : 0) + (rs() - 0.5) * 1.6 : rs() * TAU;
    const ty = d < 400 && t.top > 120 ? Math.min(t.top - h / 2 - 6, cableY(clamp(t.z, -1416, -46.5)) + 14 + rs() * 90) : t.top - h / 2 - 6 - rs() * 30;
    sign(t.x + Math.cos(a) * (t.r + w / 2 + 1.2), ty, t.z + Math.sin(a) * (t.r + w / 2 + 1.2), -a, w, h, 0, rs() < 0.6 ? 0 : pickCol(rs()), big);
  }
}

/* ---------------- the signs ---------------- */
// All drawn here, white on black, on one sheet; each sign takes its piece of the sheet and its own colour. What they say is all that is
// left of whoever put them up. A few of them buzz.
const ATLAS = (() => {
  const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round'; g.lineJoin = 'round';
  const font = (px) => `900 ${px}px "Arial Black", "Segoe UI Black", Impact, "Segoe UI", Arial, sans-serif`;
  const rect = (x, y, w, h) => [x / S, 1 - (y + h) / S, w / S, h / S];
  const V = [], H = [], Q4 = [];
  ['LUCID', 'CARE', 'SLEEP', 'REST', 'DREAM', 'QUIET', '0417', 'STAY'].forEach((w, i) => {
    const x = i * 256, ch = 960 / w.length; g.font = font(Math.min(186, ch * 0.9));
    for (let k = 0; k < w.length; k++) g.fillText(w[k], x + 128, 32 + ch * (k + 0.5), 196);
    V.push(rect(x + 6, 6, 244, 1012));
  });
  ['LUCID CARE', 'SLEEP IS CARE', 'YOU ARE SAFE', 'SECTOR 07'].forEach((w, i) => {
    const x = (i % 2) * 1024, y = 1024 + Math.floor(i / 2) * 256; g.font = font(150); g.fillText(w, x + 512, y + 136, 950);
    H.push(rect(x + 6, y + 6, 1012, 244));
  });
  const at = (i, draw) => { const x = (i % 4) * 512, y = 1536; g.save(); g.translate(x + 256, y + 256); g.lineWidth = 26; draw(); g.restore(); Q4.push(rect(x + 6, y + 6, 500, 500)); };
  at(0, () => {   // the closed eye (LUCID CARE's own mark)
    g.beginPath(); g.arc(0, 0, 205, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(-140, -20); g.quadraticCurveTo(0, 110, 140, -20); g.stroke();
    for (let k = -2; k <= 2; k++) { const a = Math.PI / 2 + k * 0.38; g.beginPath(); g.moveTo(Math.cos(a) * 92 * 1.2, 26 + Math.sin(a) * 40); g.lineTo(Math.cos(a) * 150, 40 + Math.sin(a) * 96); g.stroke(); }
  });
  at(1, () => {   // a pod, somebody in it
    g.beginPath(); g.roundRect(-100, -205, 200, 410, 100); g.stroke();
    g.beginPath(); g.arc(8, -70, 42, 0, TAU); g.fill();
    g.lineWidth = 44; g.beginPath(); g.moveTo(-10, -10); g.quadraticCurveTo(-60, 70, 20, 110); g.stroke();
  });
  at(2, () => {   // the moon
    g.beginPath(); g.arc(0, 0, 180, 0, TAU); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(78, -40, 160, 0, TAU); g.fill(); g.fillStyle = '#fff';
  });
  at(3, () => {   // a cross in a ring
    g.beginPath(); g.arc(0, 0, 205, 0, TAU); g.stroke(); g.fillRect(-38, -130, 76, 260); g.fillRect(-130, -38, 260, 76);
  });
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8;
  return { tex, V, H, Q4 };
})();
{
  const rs = mulberry32(5), n = SIGNS.length, geo = new THREE.PlaneGeometry(1, 1);
  const aRect = new Float32Array(n * 4), aCol = new Float32Array(n * 4);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), UPV = new V3(0, 1, 0), sc = new V3(), pv = new V3();
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: { ...U, uAtlas: { value: ATLAS.tex } }, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec4 aRect, aCol; varying vec2 vUv, vSize; varying vec4 vRect, vCol; varying vec3 vW;
      void main(){ vUv = uv; vRect = aRect; vCol = aCol; vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + `uniform sampler2D uAtlas; varying vec2 vUv, vSize; varying vec4 vRect, vCol; varying vec3 vW;
    void main(){
      vec2 uv = vUv; if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
      float t = texture2D(uAtlas, vRect.xy + uv * vRect.zw).r;
      vec2 e = min(vUv, 1.0 - vUv) * vSize; float ed = min(e.x, e.y);
      float seed = vCol.a, fl = 1.0;
      if (seed > 0.72) fl = 1.0 - 0.75 * step(0.86, hash1(floor(uTime * 13.0) * 1.31 + seed * 50.0));       // these buzz
      if (seed < 0.07) fl = 0.25 + 0.75 * step(0.5, fract(uTime * 0.35 + seed * 9.0));                      // and a few go on and off
      vec3 c = vCol.rgb * (t * 3.4 + ln(ed - 0.45, 0.16) * 1.8) * fl * (0.92 + 0.08 * sin(uTime * 120.0 + seed * 40.0)) + vec3(0.004);
      gl_FragColor = vec4(haze(c, vW), 1.0);
    }` }), n);
  SIGNS.forEach((s, i) => {
    q.setFromAxisAngle(UPV, s.ry); M.compose(pv.set(s.x, s.y, s.z), q, sc.set(s.w, s.h, 1)); mesh.setMatrixAt(i, M);
    const list = s.kind === 0 ? ATLAS.V : s.kind === 1 ? ATLAS.H : ATLAS.Q4;
    aRect.set(list[s.kind === 0 && s.big && rs() < 0.6 ? Math.floor(rs() * 2) : Math.floor(rs() * list.length)], i * 4);
    const c = NEON[s.col]; aCol.set([c[0], c[1], c[2], rs()], i * 4);
  });
  geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(aRect, 4)); geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 4));
  mesh.frustumCulled = false; far(mesh);
}

/* ---------------- pictures in the air ---------------- */
// Three of them, each as tall as a tower, thrown up into the rain from a roof: the closed eye, the pod, the moon. They turn slowly.
const HOLO = [];
{
  const mk = (x, y, z, size, rect, col, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ uniforms: { ...U, uAtlas: { value: ATLAS.tex }, uRect: { value: new THREE.Vector4(...rect) }, uCol: { value: new V3(...col) } },
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `uniform sampler2D uAtlas; uniform vec4 uRect; uniform vec3 uCol; varying vec2 vUv; varying vec3 vW;
      void main(){
        vec2 uv = vUv; if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
        float tear = step(0.985, hash1(floor(uTime * 9.0) + floor(uv.y * 24.0) * 3.1)) * 0.03;          // a line of it jumps sideways now and then
        float t = texture2D(uAtlas, uRect.xy + clamp(uv + vec2(tear, 0.0), 0.0, 1.0) * uRect.zw).r;
        float scan = 0.62 + 0.38 * sin(vW.y * 1.9 - uTime * 5.0), flick = 0.82 + 0.18 * sin(uTime * 31.0) * sin(uTime * 7.3);
        float body = smoothstep(0.5, 0.2, length(uv - 0.5));                                             // the light it is made of
        vec3 c = uCol * (t * 1.25 + body * 0.05) * scan * flick;
        gl_FragColor = vec4(c * (1.0 - fogAmount(vW)), 1.0);
      }` }));
    m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 16; far(m);
    // the light that throws it, up from under
    const cone = new THREE.Mesh(new THREE.ConeGeometry(size * 0.42, size * 0.75, 24, 1, true), new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: new V3(...col) } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec3 vN, vV, vW; varying float vT; void main(){ vT = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: COMMON + `uniform vec3 uCol; varying vec3 vN, vV, vW; varying float vT;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uCol * f * vT * vT * 0.10 * (1.0 - fogAmount(vW)), 1.0); }` }));
    cone.rotation.x = Math.PI; cone.position.set(x, y - size * 0.5 - size * 0.375, z); cone.renderOrder = 15; far(cone);
    HOLO.push({ m, w: 0.05 + HOLO.length * 0.017 });
  };
  mk(-470, 96, -640, 230, ATLAS.Q4[0], [1.0, 0.16, 0.50], 1.1);
  mk(560, 60, -1130, 190, ATLAS.Q4[1], [1.0, 0.20, 0.14], -0.9);
  mk(-820, 150, -1820, 260, ATLAS.Q4[2], [0.20, 0.80, 1.0], 0.5);
}

/* ---------------- the ground, far below ---------------- */
// There are no streets any more and nothing drives. What the towers stand in is blood: a sea of it, dark, with the lights of the towers
// lying in it; and where the ground comes up out of the blood it is flesh, like the outside of a heart: wet muscle with its grain running
// one way, fat laid along the vessels, and the vessels themselves, three sizes of them, winding over everything. With each beat a wave
// goes out across all of it from under the Spire. (The biggest vessels, the ones as wide as the old streets, are real things lying on
// this: see the vessels, further down.) And the pools of white the walking machines' lights throw.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `uniform vec4 uSpot[24]; uniform samplerCube uEnv; varying vec3 vW;
  void main(){
    vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW);
    float fw = max(fwidth(p.x), fwidth(p.y)), nearK = smoothstep(3.0, 0.4, fw), midK = smoothstep(14.0, 3.0, fw);
    float bt = beat(uTime * 0.72 - length(p - uSpire.xz) * 0.0011);
    vec2 q = p + (vec2(vnoise2(p * 0.018), vnoise2(p * 0.018 + 7.0)) - 0.5) * 46.0;
    float hgt = vnoise2(q * 0.0042 + 11.0) * 0.62 + vnoise2(q * 0.013 + 3.0) * 0.28 + vnoise2(q * 0.05) * 0.10 * midK + 0.012 * bt;
    float land = smoothstep(0.485, 0.525, hgt);                          // 0 where the blood stands, 1 where the flesh is out of it
    float d1 = abs(vnoise2(q * 0.0062 + 20.0) - 0.5), d2 = abs(vnoise2(q * 0.021 + 5.0) - 0.5), d3 = abs(vnoise2(q * 0.085 + 9.0) - 0.5);
    float v1 = smoothstep(0.050, 0.0, d1), v2 = smoothstep(0.040, 0.0, d2) * midK, v3 = smoothstep(0.040, 0.0, d3) * nearK;
    float ves = max(v1, max(v2 * 0.85, v3 * 0.6));
    // the flesh
    float fibre = mix(0.5, vnoise2(vec2(q.x * 0.55 + q.y * 0.16, q.y * 0.045 - q.x * 0.012)), nearK) * 0.6 + mix(0.5, vnoise2(vec2(q.x * 0.09 + q.y * 0.03, q.y * 0.012)), midK) * 0.4;
    float fat = smoothstep(0.085, 0.03, d1) * smoothstep(0.42, 0.70, vnoise2(q * 0.03 + 30.0));
    vec3 flesh = mix(vec3(0.165, 0.020, 0.018) * (0.40 + 1.2 * fibre), vec3(0.27, 0.165, 0.060), fat * 0.7);
    vec3 vcol = mix(vec3(0.035, 0.010, 0.040), vec3(0.17, 0.006, 0.008), step(0.5, vnoise2(q * 0.004 + 50.0)));       // veins here, arteries there
    flesh = mix(flesh, vcol * (0.5 + 0.9 * ves), smoothstep(0.0, 0.5, ves)) + vec3(1.0, 0.06, 0.03) * ves * bt * 0.30;
    // how it lies: the vessels stand proud of the muscle, the muscle is ridged along its grain; the blood only moves a little
    vec3 P3 = vec3(p.x, (ves * 2.2 + fibre * 0.5 + hgt * 45.0) * land, p.y), Nf = normalize(cross(dFdy(P3), dFdx(P3))); if (Nf.y < 0.0) Nf = -Nf;
    vec2 rp = (vec2(vnoise(vec3(p * 0.33, uTime * 0.5)), vnoise(vec3(p * 0.33 + 9.0, uTime * 0.45))) - 0.5) * 0.14 * midK;
    vec3 N = normalize(mix(vec3(rp.x, 1.0, rp.y), Nf, land));
    vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.003; R = normalize(R);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 env = textureCube(uEnv, R, mix(1.0, 4.0, land)).rgb + hazeCol(R, vW) * 0.6;
    // the blood: nearly black, red where it is thin at the edge of the flesh, and every light there is lies in it
    vec3 blood = vec3(0.016, 0.0, 0.002) + vec3(0.065, 0.002, 0.004) * smoothstep(0.38, 0.485, hgt) + vec3(0.40, 0.01, 0.01) * bt * 0.05 + ves * vec3(0.05, 0.0, 0.004);
    vec3 c = mix(blood + env * fres, flesh * (0.9 + 0.3 * bt) + env * fres * 0.6, land);
    c *= 1.0 - 0.45 * smoothstep(0.0, 0.5, land) * smoothstep(1.0, 0.5, land);                                         // where it has dried, round the edge
    for (int i = 0; i < 24; i++) { vec4 s = uSpot[i]; if (s.w <= 0.0) continue; float k = length(p - s.xy) / s.z; c += mix(vec3(0.45, 0.05, 0.05), vec3(0.60, 0.42, 0.40), land) * s.w * smoothstep(1.0, 0.2, k) * 0.9; }
    c += vec3(0.5, 0.6, 0.95) * uFlash * (0.01 + 0.25 * fres);
    gl_FragColor = vec4(haze(c, vW), 1.0);
  }` }));
ground.position.y = GROUND_Y; ground.renderOrder = 5; far(ground);

/* ---------------- mist, in layers ---------------- */
// Three of them between the ground and your feet, each a bank of mist that drifts: looked down through, thin; looked along, a sea, and
// the towers stand out of it. The car's lowest point is just over the top one. And two more over your head: low cloud going by under
// the storm, and the tall towers go up through it.
const MIST = [];
for (const [y, dens, ox, oz] of [[-236, 0.34, 0, 0], [-152, 0.30, 31.7, 12.3], [-74, 0.24, 7.9, 55.1], [170, 0.085, 3.3, 71.9], [370, 0.13, 61.2, 23.4]]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(52000, 52000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U, uOff: { value: new THREE.Vector2(ox, oz) }, uDens: { value: dens } },
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: VW,
    fragmentShader: COMMON + `uniform vec2 uOff; uniform float uDens; varying vec3 vW;
    void main(){
      vec3 d = vW - cameraPosition; float l = length(d); vec3 dir = d / l;
      float sp = vW.y > 0.0 ? 3.0 : 1.0;
      float n = fbm4(vW.xz * 0.0013 + uOff + vec2(uTime * 0.007, uTime * 0.0025) * sp); n = smoothstep(0.36, 0.78, n);
      float a = 1.0 - exp(-n * uDens / max(abs(dir.y), 0.05));
      a *= smoothstep(2.0, 26.0, abs(cameraPosition.y - vW.y)) * smoothstep(60.0, 260.0, l);
      gl_FragColor = vec4(hazeCol(dir, vW) * 1.12, a);
    }` }));
  m.position.y = y; m.renderOrder = 10 + MIST.length; m.frustumCulled = false; far(m); MIST.push(m);
}

/* ---------------- lights going by, in lines ---------------- */
// Over where the streets were, at a few heights, lines of small machines going to and fro between the towers and under the cable, each
// with a red eye (paler from in front). All worked out on the card: nothing here is moved by hand.
{
  const r = mulberry32(31), A = [], D = [], Pp = [];
  const clear = (x0, z0, dx, dz, len, y) => !TOWERS.some((t) => { if (t.top < y - 12) return false; const px = t.x - x0, pz = t.z - z0, s = clamp(px * dx + pz * dz, -len / 2, len / 2); return Math.hypot(px - dx * s, pz - dz * s) < t.r + 12; })
    && !BLOCKS.some((b) => { if (b.y1 < y - 8 || b.flag === 1) return false; return dx ? Math.abs(b.z - z0) < b.hz + 9 && Math.abs(b.x - x0) < len / 2 : Math.abs(b.x - x0) < b.hx + 9 && Math.abs(b.z - z0) < len / 2; });
  const lane = (x0, y, z0, dx, dz, len) => {
    const n = Math.floor(len / (70 + r() * 60)), spd = 38 + r() * 46;
    for (const dir of [1, -1]) for (let i = 0; i < n; i++) {
      const ph = r(), lat = dir * 5 + (r() - 0.5) * 3, yy = y + (r() - 0.5) * 3;
      for (const end of [0, 1]) { A.push(x0 + dz * lat, yy, z0 + dx * lat); D.push(dx * dir, 0, dz * dir); Pp.push(len, ph, spd * (0.85 + 0.3 * r()), end); }
    }
  };
  const HS = [-214, -168, -122, -78, -34, 18, 64, 124, 196, 280];
  for (let i = -13; i <= 12; i++) { const x = 125 + i * CELL; if (Math.abs(x) < 200) continue; for (const y of HS) if (r() < 0.24 && clear(x, -750, 0, 1, 6800, y)) lane(x, y, -750, 0, 1, 6800); }
  for (let j = -16; j <= 9; j++) { const z = 125 + j * CELL; for (const y of HS) if (r() < (z < 0 && z > -1500 ? 0.4 : 0.2) && (z > 60 || z < -1480 || y < cableY(z) - 22 || y > cableY(z) + 40) && clear(0, z, 1, 0, 6800, y)) lane(0, y, z, 1, 0, 6800); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); geo.setAttribute('aDir', new THREE.Float32BufferAttribute(D, 3)); geo.setAttribute('aP', new THREE.Float32BufferAttribute(Pp, 4));
  const m = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: COMMON_V + `attribute vec3 aDir; attribute vec4 aP; varying vec4 vC;
      void main(){
        float s = fract(aP.y + uTime * aP.z / aP.x) * aP.x - aP.x * 0.5;
        vec3 p = position + aDir * (s - aP.w * 18.0);
        float coming = step(0.0, dot(aDir, cameraPosition - p));
        vec3 col = mix(vec3(1.0, 0.07, 0.04), vec3(1.0, 0.36, 0.24), coming);
        float edge = smoothstep(aP.x * 0.5, aP.x * 0.5 - 500.0, abs(s));
        vC = vec4(col * 1.7 * (1.0 - aP.w) * edge * (1.0 - fogAmount(p)), 1.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec4 vC; void main(){ gl_FragColor = vC; }` }));
  m.frustumCulled = false; m.renderOrder = 17; far(m);
}

/* ---------------- searchlights ---------------- */
// From some of the roofs, up into the cloud, going slowly to and fro. Looking for something, or only left on.
const BEAMS = [];
{
  const r = mulberry32(64), g = new THREE.ConeGeometry(1, 1, 20, 1, true); g.translate(0, -0.5, 0); g.rotateX(Math.PI);   // from its point, up
  const picks = TOWERS.filter((t) => !t.self && t.top > -60 && t.top < 1000 && Math.hypot(t.x, t.z + 750) > 420 && Math.hypot(t.x, t.z + 750) < 3200 && Math.abs(t.x) > 300);
  for (let i = 0; i < 11 && picks.length; i++) {
    const t = picks.splice(Math.floor(r() * picks.length), 1)[0], red = i % 4 === 3;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: red ? new V3(1.0, 0.12, 0.08) : new V3(0.62, 0.72, 1.0) } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec3 vN, vV, vW; varying float vT; void main(){ vT = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: COMMON + `uniform vec3 uCol; varying vec3 vN, vV, vW; varying float vT;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.8), k = 1.0 - vT;
        gl_FragColor = vec4(uCol * f * k * k * 0.085 * (0.7 + 0.3 * vnoise(vec3(vW * 0.01 + uTime * 0.2))) * (1.0 - 0.6 * fogAmount(vW)), 1.0); }` }));
    m.position.set(t.x, t.top + 1, t.z); m.scale.set(46, 1500, 46); m.renderOrder = 15; m.frustumCulled = false; far(m);
    BEAMS.push({ m, az: r() * TAU, w: (0.05 + r() * 0.07) * (r() < 0.5 ? -1 : 1), tilt: 0.35 + r() * 0.5, ph: r() * 9 });
  }
}

/* ---------------- the Spire ---------------- */
// Twice as wide as the others and far taller: its top is in the cloud, where the storm turns. The same small red lights as every tower,
// row over row, all the way up it; lines of white running up its ribs all the time; and down the side that faces the field, in letters
// forty metres high, whose it is. With every pulse a band of red goes up it. Over the top, held between four claws, a red square of
// light and a beam from it straight up into the eye of the storm: just a light, far off (what is inside is somebody else's business).
const SPIRE_G = new THREE.Group(); far(SPIRE_G);
const LETTERS = (() => {
  const txt = 'LUCID CARE', cv = document.createElement('canvas'); cv.width = 256; cv.height = 256 * txt.length; const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 214px "Arial Black", "Segoe UI Black", Impact, "Segoe UI", Arial, sans-serif';
  for (let i = 0; i < txt.length; i++) g.fillText(txt[i], 128, 256 * i + 138, 236);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t;
})();
const spireMat = new THREE.ShaderMaterial({ uniforms: { ...U, uLetters: { value: LETTERS } }, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `uniform sampler2D uLetters; varying vec3 vW;
  void main(){
    vec2 rel = vW.xz - uSpire.xz; float an = atan(rel.y, rel.x), rr = length(rel);
    vec3 n = normalize(vec3(rel.x, 0.0, rel.y)), v = normalize(cameraPosition - vW);
    float ribU = fract((an + kPI) / kTAU * 64.0), ribId = floor((an + kPI) / kTAU * 64.0);
    float ribD = (ribU - 0.5) * kTAU / 64.0 * rr, rib = ln(ribD, 0.34), groove = smoothstep(1.5, 1.0, abs(ribD));
    float panel = smoothstep(0.0, 0.03, abs(fract(vW.y / 4.0) - 0.5) - 0.47);
    vec3 c = vec3(0.012, 0.011, 0.013) * (0.7 + 0.3 * panel);
    vec2 cell = vec2(an * rr / 2.3, vW.y / 2.6); cell.x += 0.5 * mod(floor(cell.y), 2.0);
    vec2 f = fract(cell) - 0.5; float hh = hash2(floor(cell));
    float dotv = smoothstep(0.26, 0.08, length(f * vec2(1.0, 0.75))), fw = max(fwidth(cell.x), fwidth(cell.y)); dotv = mix(dotv, 0.085, smoothstep(0.08, 0.5, fw));
    float bandU = fract(vW.y / 26.0);
    c += vec3(1.0, 0.16, 0.10) * dotv * smoothstep(0.0, 0.05, bandU) * smoothstep(0.70, 0.65, bandU) * step(0.08, hh) * pulseAt(vW.y, hh * 0.2) * 1.5 * (1.0 - groove);
    float dash = smoothstep(0.75, 1.0, fract(vW.y * 0.012 - uTime * (0.25 + 0.3 * hash1(ribId)) + hash1(ribId * 3.1)));
    c += vec3(0.75, 0.82, 1.0) * rib * dash * 2.6;
    float redBand = exp(-pow((fract(vW.y / 1400.0 - uRing * 0.35) - 0.5) * 8.0, 2.0)) * uRingA;
    c += vec3(1.0, 0.1, 0.06) * rib * (0.3 + redBand * 3.2) + vec3(1.0, 0.1, 0.06) * redBand * 0.10;
    c += vec3(1.0, 0.12, 0.06) * smoothstep(${(SPIRE.top - 220).toFixed(1)}, ${SPIRE.top.toFixed(1)}, vW.y) * (0.15 + 0.6 * uPulse);
    // LUCID CARE
    float la = an - kPI * 0.5; la = atan(sin(la), cos(la));
    vec2 lu = vec2(0.5 - la * rr / 46.0, (836.0 - vW.y) / 450.0);
    float lt = texture2D(uLetters, vec2(clamp(lu.x, 0.0, 1.0), 1.0 - clamp(lu.y, 0.0, 1.0))).r;
    if (rr < 72.0 && lu.x > -0.12 && lu.x < 1.12 && lu.y > -0.012 && lu.y < 1.012) {
      c *= 0.12;
      if (lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 1.0) {
        float t = lt, li = floor(lu.y * 10.0);
        float fl = li == 7.0 ? 0.3 + 0.7 * step(0.22, hash1(floor(uTime * 17.0) * 0.731)) * step(0.1, fract(uTime * 0.13)) : 1.0;     // the A is going
        c += vec3(0.86, 0.93, 1.0) * t * 3.6 * fl;
      }
      c += vec3(0.86, 0.93, 1.0) * (ln(lu.x * 46.0 + 3.6, 0.3) + ln((1.0 - lu.x) * 46.0 + 3.6, 0.3)) * 1.4;
    }
    // the floors where something works: slits of cold light
    float sl = vW.y / 60.0, sid = floor(sl); c += vec3(0.7, 0.85, 1.0) * ln((fract(sl) - 0.5) * 60.0, 0.5) * step(0.62, hash1(sid * 1.7)) * step(0.3, fract(an * 3.0 + sid * 0.37)) * 1.5 * step(rr, 72.0);
    float fr = pow(1.0 - abs(dot(n, v)), 3.0);
    c += vec3(0.5, 0.6, 0.95) * uFlash * (0.012 + 0.4 * fr) + vec3(0.12, 0.02, 0.018) * fr;
    gl_FragColor = vec4(haze(c, vW), 1.0);
  }` });
const finMat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
  vertexShader: `varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: COMMON + `varying vec3 vW, vN;
  void main(){
    vec3 v = normalize(cameraPosition - vW); float rr = length(vW.xz - uSpire.xz), fr = pow(1.0 - abs(dot(vN, v)), 3.0);
    vec2 rd = normalize(vW.xz - uSpire.xz); float flat_ = 1.0 - smoothstep(0.3, 0.6, abs(dot(vN.xz, rd)));      // its two big faces
    vec3 c = vec3(0.012, 0.011, 0.013) * (0.6 + 0.4 * smoothstep(0.0, 0.03, abs(fract(vW.y / 6.0) - 0.5) - 0.46)) * (0.7 + 0.3 * smoothstep(0.0, 0.04, abs(fract(rr / 8.5) - 0.5) - 0.46));
    vec2 cell = vec2(rr / 2.3, vW.y / 2.6); cell.x += 0.5 * mod(floor(cell.y), 2.0);
    float dotv = smoothstep(0.26, 0.08, length((fract(cell) - 0.5) * vec2(1.0, 0.75))), fw = max(fwidth(cell.x), fwidth(cell.y)); dotv = mix(dotv, 0.12, smoothstep(0.08, 0.5, fw));
    float bandU = fract(vW.y / 26.0 + 0.4);
    c += vec3(1.0, 0.16, 0.10) * dotv * smoothstep(0.0, 0.05, bandU) * smoothstep(0.45, 0.40, bandU) * step(0.3, hash2(floor(cell))) * pulseAt(vW.y, 0.1) * 1.3 * flat_;
    c += vec3(1.0, 0.10, 0.06) * ln((fract(vW.y / 78.0) - 0.5) * 78.0, 0.22) * 1.6 * flat_;
    float lampY = fract(vW.y / 44.0);
    c += vec3(1.0, 0.10, 0.06) * smoothstep(0.04, 0.0, abs(lampY - 0.5)) * smoothstep(2.5, 0.0, abs(rr - 100.0)) * 3.0 * (0.6 + 0.4 * sin(uTime * 2.0 - vW.y * 0.02));
    c += vec3(0.5, 0.6, 0.95) * uFlash * (0.012 + 0.4 * fr) + vec3(0.12, 0.02, 0.018) * fr;
    gl_FragColor = vec4(haze(c, vW), 1.0);
  }` });
const SPIN = [];
{
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(SPIRE.x + x, y, SPIRE.z + z); m.frustumCulled = false; SPIRE_G.add(m); return m; };
  add(new THREE.CylinderGeometry(SPIRE.r, SPIRE.r, SPIRE.top + 1600, 128, 1, true), spireMat, 0, (SPIRE.top - 1600) / 2, 0);
  add(new THREE.CylinderGeometry(SPIRE.r * 0.55, SPIRE.r, 60, 128, 1, false), spireMat, 0, SPIRE.top + 30, 0);
  for (const y of [150, 330, 510, 690, 870]) add(new THREE.CylinderGeometry(SPIRE.r + 13, SPIRE.r + 13, 11, 96, 1, false), spireMat, 0, y, 0);
  add(new THREE.CylinderGeometry(SPIRE.r, SPIRE.r + 150, 300, 96, 1, true), spireMat, 0, GROUND_Y + 150, 0);          // it spreads, down in the mist
  for (let i = 0; i < 8; i++) {   // fins, the whole height of it (none on the face with the door and the letters)
    const a = (i + 0.5) / 8 * TAU, fin = add(new THREE.BoxGeometry(34, 1260, 7), finMat, Math.cos(a) * (SPIRE.r + 15), 270, Math.sin(a) * (SPIRE.r + 15)); fin.rotation.y = -a;
  }
  for (let i = 0; i < 4; i++) {   // the claws
    const a = (i + 0.5) / 4 * TAU, claw = add(new THREE.BoxGeometry(7, 96, 9), finMat, Math.cos(a) * 44, SPIRE.top + 100, Math.sin(a) * 44); claw.rotation.y = -a; claw.rotation.z = -0.16;
  }
  // the beam
  const beam = add(new THREE.CylinderGeometry(20, 7, 520, 20, 1, true), new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec3 vN, vV, vW; varying float vT; void main(){ vT = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: COMMON + `varying vec3 vN, vV, vW; varying float vT;
    void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
      float go = 0.7 + 0.3 * sin(vW.y * 0.05 - uTime * 9.0);
      gl_FragColor = vec4((vec3(1.0, 0.13, 0.07) * (0.55 + 1.5 * uPulse) + vec3(0.7, 0.8, 1.0) * uFlash * 2.0) * f * go * (1.0 - 0.75 * vT) * (1.0 - 0.7 * fogAmount(vW)), 1.0); }` }), 0, SPIRE.cube + 260, 0);
  beam.renderOrder = 15;
  // rings round the square, turning
  for (const [rad, tx, tz, w] of [[58, 0.5, 0.2, 0.23], [76, -0.3, 0.6, -0.16], [98, 1.2, -0.25, 0.09]]) {
    const ring = add(new THREE.TorusGeometry(rad, 0.9, 6, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.4, 0.2), toneMapped: false, fog: false }), 0, SPIRE.cube, 0);
    ring.rotation.set(tx, 0, tz); SPIN.push({ ring, w });
  }
}
const CUBE = new THREE.Mesh(new THREE.BoxGeometry(36, 36, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.15), toneMapped: false, fog: false }));
CUBE.position.set(SPIRE.x, SPIRE.cube, SPIRE.z); CUBE.rotation.set(0.6, 0.5, 0.2); far(CUBE);
const CUBE_HALO = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uPulse, uFlash; varying vec3 vN, vV; void main(){ float f = pow(max(dot(normalize(vN), normalize(vV)), 0.0), 3.0); gl_FragColor = vec4((vec3(1.0, 0.12, 0.05) * (0.25 + 1.2 * uPulse) + vec3(0.6, 0.7, 1.0) * uFlash * 0.8) * f, 1.0); }` }));
CUBE_HALO.position.copy(CUBE.position); CUBE_HALO.renderOrder = 15; far(CUBE_HALO);
// little lights going round and round the Spire, high up
const ORBIT = (() => {
  const n = 110, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const r = mulberry32(9), P = Array.from({ length: n }, () => ({ a: r() * TAU, rad: SPIRE.r + 50 + r() * 460, y: 120 + r() * 860, w: (0.02 + r() * 0.05) * (r() < 0.5 ? -1 : 1) }));
  P.forEach((p, i) => { const red = r() < 0.4; col.set(red ? [2.6, 0.2, 0.1] : [1.4, 1.25, 1.2], i * 3); });
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 1.7, sizeAttenuation: false, toneMapped: false, fog: false }));
  pts.frustumCulled = false; far(pts);
  return { tick(t) { P.forEach((p, i) => { const a = p.a + p.w * t; pos[i * 3] = SPIRE.x + Math.cos(a) * p.rad; pos[i * 3 + 1] = p.y + Math.sin(t * 0.3 + i) * 6; pos[i * 3 + 2] = SPIRE.z + Math.sin(a) * p.rad; }); geo.attributes.position.needsUpdate = true; } };
})();
// with each flash, lightning: from the square up into the cloud, and out along the under-side of it
const BOLTS = (() => {
  const NB = 6, SEG = 40, DUP = 3, pos = new Float32Array(NB * DUP * SEG * 2 * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uBolt; void main(){ gl_FragColor = vec4(vec3(0.75, 0.84, 1.0) * uBolt * 3.2, 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = 18; far(m);
  const pts = [], a = new V3(), b = new V3();
  function fire() {
    let o = 0;
    for (let k = 0; k < NB; k++) {
      const ang = Math.random() * TAU, out = k < 2 ? 60 + Math.random() * 120 : 300 + Math.random() * 900;
      a.set(SPIRE.x, SPIRE.cube + 12, SPIRE.z); b.set(SPIRE.x + Math.cos(ang) * out, k < 2 ? 1180 : 1130 + Math.random() * 60, SPIRE.z + Math.sin(ang) * out);
      pts.length = 0;
      for (let i = 0; i <= SEG; i++) { const t = i / SEG, bend = Math.sin(t * Math.PI), rise = k < 2 ? t : Math.pow(t, 0.45);
        pts.push(new V3(lerp(a.x, b.x, t) + (Math.random() - 0.5) * 46 * bend, lerp(a.y, b.y, rise) + (Math.random() - 0.5) * 30 * bend, lerp(a.z, b.z, t) + (Math.random() - 0.5) * 46 * bend)); }
      for (let d = 0; d < DUP; d++) for (let i = 0; i < SEG; i++) for (const p of [pts[i], pts[i + 1]]) { pos[o++] = p.x + (d - 1) * 1.6; pos[o++] = p.y + (d - 1) * 1.1; pos[o++] = p.z; }
    }
    geo.attributes.position.needsUpdate = true;
  }
  return { fire };
})();

/* ---------------- what has grown, and the bridges ---------------- */
// Not everything out there was built. Among the towers stand others, of ribbed dark iron with their windows lit orange, that lean, and
// twist as they go up, and curl over at the top like horns, some with the mouth of the horn open and lit inside; some end in a hand of
// claws. They stand in the gaps between the high-rises, the biggest far out where the city thins, bent over it. And the same thing has
// started on the roofs of the towers themselves: horns, crowns of claws, twisted spires, bent chimneys.
// Between everything, at every height, bridges: closed walkways with a strip of lit glass down each side, open trusses, pipes, struts
// under them, and ribbed tubes that sag or arch from one tower to the next. Some go over the cable, some under it.
// And under everything, where the streets were, the vessels: as wide as a street, lying half in the blood, beating, and smaller ones
// out of them up the foot of every tower.
// Nothing is taken away: it is all added to what was there, and it keeps clear of the cable, of the way the big machine comes over,
// and of your own roof.
const GROWN = (() => {
  const rg = mulberry32(6061);
  /* -- who stands where: for finding neighbours and keeping clear of them -- */
  const GRID = new Map(), NODES = [];
  const bucket = (x, z) => { const k = key(Math.round(x / CELL), Math.round(z / CELL)); if (!GRID.has(k)) GRID.set(k, []); return GRID.get(k); };
  const node = (n) => { n.id = NODES.length; NODES.push(n); bucket(n.x, n.z).push(n); return n; };
  TOWERS.forEach((t) => node({ x: t.x, z: t.z, r: t.r, top: t.top, self: !!t.self, pylon: !!t.pylon }));
  RISERS.forEach((b) => node({ x: b.x, z: b.z, hx: b.hx, hz: b.hz, top: b.top, lv: b.lv, tk: b.tk, busy: !!(b.hero || b.mast || b.board) }));
  node({ x: SPIRE.x, z: SPIRE.z, r: SPIRE.r, top: SPIRE.top, spire: true });
  const around = (x, z, fn) => { const i0 = Math.round(x / CELL), j0 = Math.round(z / CELL);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const g = GRID.get(key(i, j)); if (g) for (const n of g) if (fn(n)) return true; }
    return false; };
  // is there something at this point (a ball rr across) other than a and b?
  const hit = (x, y, z, rr, a, b) => around(x, z, (n) => {
    if (n === a || n === b) return false;
    if (n.ball) return n.own !== a && n.own !== b && Math.hypot(n.x - x, n.y - y, n.z - z) < n.r + rr;
    if (y - rr > n.top + 2) return false;
    return n.r ? Math.hypot(n.x - x, n.z - z) < n.r + rr : Math.abs(n.x - x) < n.hx + rr && Math.abs(n.z - z) < n.hz + rr;
  });
  // and is it somewhere that has to stay empty: the cable and the view down it, the big machine's way over, your roof, the Spire
  const kept = (x, y, z, rr) => (z < 60 && z > -1480 && Math.abs(x - cableX(z)) < rr + 40 && y + rr > cableY(z) - 30)
    || (Math.abs(z + 490) < rr + 46 && Math.abs(x) < 900 && y + rr > 0 && y - rr < 50)
    || (Math.hypot(x, z) < ROOF_R + rr + 30 && y + rr > -60)
    || Math.hypot(x - SPIRE.x, z - SPIRE.z) < (y > -150 ? 135 : 230) + rr;

  /* -- a skin drawn along a bent spine -- */
  // pts: the spine, in metres from its foot. rad(t): how thick, t from 0 at the foot to 1. tw: how far the cross-section turns on the
  // way up. sq: how square that section is (2 round .. 6 square). kind: 0 a body with windows, 1 a bare claw. cap: the far end closed
  // with a face (the mouth of a horn). cols: how many windows go round it. vein: a vessel (it keeps its thickness instead, to swell by).
  const tC = new V3(), tT = new V3(), tN = new V3(), tB = new V3(), tP = new V3();
  function sweep(out, o) {
    const kind = o.kind || 0, NS = Math.max(kind ? 5 : 6, Math.round(o.segs * out.q)), NR = Math.max(kind ? 4 : 8, Math.round(o.sides * out.q));
    const curve = new THREE.CatmullRomCurve3(o.pts.map((p) => new V3(p[0], p[1], p[2])), false, 'centripetal');
    curve.getTangentAt(0, tT); tN.set(Math.abs(tT.x) > 0.9 ? 0 : 1, 0, Math.abs(tT.x) > 0.9 ? 1 : 0); tN.addScaledVector(tT, -tN.dot(tT)).normalize();
    const base = out.pos.length / 3, cols = o.cols || 0, p = o.sq || 2; let len = 0, R = 0;
    for (let i = 0; i <= NS; i++) {
      const t = i / NS; curve.getPointAt(t, tC); curve.getTangentAt(t, tT);
      if (i > 0) len += tC.distanceTo(tP); tP.copy(tC);
      tN.addScaledVector(tT, -tN.dot(tT)).normalize(); tB.crossVectors(tT, tN);
      R = o.rad(t); const a0 = (o.tw || 0) * t + (o.a0 || 0), c2 = Math.cos(a0), s2 = Math.sin(a0);
      for (let j = 0; j <= NR; j++) {
        const f = j / NR, a = f * TAU, ca = Math.cos(a), sa = Math.sin(a), rho = 1 / Math.pow(Math.pow(Math.abs(ca), p) + Math.pow(Math.abs(sa), p), 1 / p);
        const lx = (ca * c2 - sa * s2) * rho * R, lz = (ca * s2 + sa * c2) * rho * R;
        out.pos.push(tC.x + tN.x * lx + tB.x * lz, tC.y + tN.y * lx + tB.y * lz, tC.z + tN.z * lx + tB.z * lz);
        out.uv.push(o.vein ? f : f * cols, len); out.k.push(t, kind, o.vein ? R : cols); if (out.inst) out.inst.push(o.seed || 0, o.col || 0);
      }
      if (i % 3 === 0 || i === NS) out.spine.push([tC.x, tC.y, tC.z, R]);
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = base + i * (NR + 1) + j, b = a + NR + 1; out.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    out.seams.push([base, NS, NR]);
    const end = { C: tC.clone(), T: tT.clone(), N: tN.clone(), B: tB.clone(), R };
    if (o.cap) {   // the mouth: a shallow funnel, its own face to draw on
      const c0 = out.pos.length / 3, deep = R * 0.5, a0 = (o.tw || 0) + (o.a0 || 0);
      out.pos.push(tC.x - tT.x * deep, tC.y - tT.y * deep, tC.z - tT.z * deep); out.uv.push(0, 0); out.k.push(1, 2, R); if (out.inst) out.inst.push(o.seed || 0, o.col || 0);
      for (let j = 0; j <= NR; j++) { const a = j / NR * TAU + a0, ca = Math.cos(a), sa = Math.sin(a), rho = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a - a0)), p) + Math.pow(Math.abs(Math.sin(a - a0)), p), 1 / p);
        const lx = ca * rho * R, lz = sa * rho * R;
        out.pos.push(tC.x + tN.x * lx + tB.x * lz, tC.y + tN.y * lx + tB.y * lz, tC.z + tN.z * lx + tB.z * lz); out.uv.push(lx, lz); out.k.push(1, 2, R); if (out.inst) out.inst.push(o.seed || 0, o.col || 0); }
      for (let j = 0; j < NR; j++) out.idx.push(c0, c0 + 1 + j, c0 + 2 + j);
    }
    return end;
  }
  // a claw: up, out, and curling over at the end like a finger
  function claw(out, p0, up, ov, len, r0, curl) {
    const P = (u, o) => [p0.x + (up.x * u + ov.x * o * curl) * len, p0.y + (up.y * u + ov.y * o * curl) * len, p0.z + (up.z * u + ov.z * o * curl) * len];
    sweep(out, { pts: [P(-0.05, 0), P(0.34, 0.10), P(0.68, 0.36), P(0.90, 0.70), P(0.86, 0.98), P(0.70, 1.06)], rad: (t) => r0 * Math.pow(1 - t, 0.85) + 0.22, sides: 5, segs: 9, kind: 1 });
  }
  function crown(out, e, n, len, r0, curl, r) {
    for (let i = 0; i < n; i++) { const a = (i + 0.6 * r()) / n * TAU, ov = e.N.clone().multiplyScalar(Math.cos(a)).addScaledVector(e.B, Math.sin(a));
      claw(out, e.C.clone().addScaledVector(ov, e.R * 0.9), e.T, ov, len * (0.55 + 0.45 * r()), r0, curl * (0.7 + 0.5 * r())); }
  }
  function finish(out) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); geo.setAttribute('aK', new THREE.Float32BufferAttribute(out.k, 3));
    if (out.inst) geo.setAttribute('aI', new THREE.Float32BufferAttribute(out.inst, 2));
    geo.setIndex(out.idx); geo.computeVertexNormals();
    const nr = geo.attributes.normal;   // where the skin meets itself there are two of each vertex: give them one normal between them
    for (const [base, NS, NR] of out.seams) for (let i = 0; i <= NS; i++) { const a = base + i * (NR + 1), b = a + NR;
      tP.set(nr.getX(a) + nr.getX(b), nr.getY(a) + nr.getY(b), nr.getZ(a) + nr.getZ(b)).normalize(); nr.setXYZ(a, tP.x, tP.y, tP.z); nr.setXYZ(b, tP.x, tP.y, tP.z); }
    return geo;
  }

  /* -- the kinds of thing -- */
  // Each is made twice, once in full and once coarsely for those far off. The first seven stand on the ground (three hundred metres
  // and more before they are scaled); the last four are made to sit on a roof thirty metres across.
  const ARCH = {};
  const arch = (name, build) => {
    const mk = (q) => { const out = { q, pos: [], uv: [], k: [], idx: [], spine: [], seams: [] }; build(out, mulberry32(name.length * 131 + name.charCodeAt(1))); return out; };
    const hi = mk(1), lo = mk(0.5); let reach = 0, top = 0;
    for (const [x, y, z, r] of hi.spine) { reach = Math.max(reach, Math.hypot(x, z) + r); top = Math.max(top, y + r); }
    ARCH[name] = { hi: finish(hi), lo: finish(lo), spine: hi.spine, reach, top, list: [[], []] };
  };
  arch('lean', (o, r) => { const e = sweep(o, { pts: [[0, 0, 0], [3, 90, 0], [20, 180, 4], [52, 255, 8], [66, 300, 4]], rad: (t) => lerp(27, 21, smooth(0, 0.6, t)) + 9 * smooth(0.72, 1, t), tw: 0.7, sq: 4, sides: 18, segs: 40, cols: 22 }); crown(o, e, 11, 74, 3.6, 0.5, r); });
  arch('twist', (o) => { const e = sweep(o, { pts: [[0, 0, 0], [-14, 95, 8], [12, 200, -10], [-8, 300, 6], [6, 380, 0]], rad: (t) => 25 - 13 * t + 2.5 * Math.sin(t * 14), tw: 2.6, sq: 5, sides: 18, segs: 50, cols: 20 }); claw(o, e.C, e.T, e.N, 70, 5, 0.25); });
  arch('horn', (o) => { sweep(o, { pts: [[0, 0, 0], [0, 110, 0], [8, 210, 0], [44, 292, 0], [104, 326, 0], [150, 300, 0], [166, 250, 0], [150, 212, 0], [124, 214, 0]], rad: (t) => lerp(30, 19, smooth(0, 0.75, t)) + 17 * smooth(0.82, 1, t), tw: 0.5, sq: 2.6, sides: 20, segs: 60, cols: 24, cap: true }); });
  arch('hook', (o) => { sweep(o, { pts: [[0, 0, 0], [6, 130, -4], [0, 260, 6], [18, 350, 0], [60, 392, 0], [98, 372, 0], [104, 336, 0]], rad: (t) => lerp(18, 9, smooth(0, 0.8, t)) + 6 * smooth(0.85, 1, t), tw: 1.2, sq: 3, sides: 16, segs: 52, cols: 16, cap: true }); });
  arch('bulb', (o, r) => { const e = sweep(o, { pts: [[0, 0, 0], [-6, 100, 4], [8, 200, -6], [2, 290, 0]], rad: (t) => 17 + 19 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.12)), 2) - 5 * t + 8 * smooth(0.86, 1, t), tw: 1.0, sq: 3, sides: 18, segs: 40, cols: 24 }); crown(o, e, 9, 86, 3.4, 0.42, r); });
  arch('helix', (o) => { for (const s of [0, Math.PI]) { const pts = []; for (let k = 0; k <= 8; k++) { const a = s + k * 0.56; pts.push([Math.cos(a) * 15, k * 44, Math.sin(a) * 15]); }
    const e = sweep(o, { pts, rad: (t) => 11.5 - 4.5 * t, tw: 0, sq: 3.5, sides: 12, segs: 44, cols: 10 }); claw(o, e.C, e.T, e.N, 56, 3.4, 0.5); } });
  arch('fan', (o) => { sweep(o, { pts: [[0, 0, 0], [0, 156, 0]], rad: (t) => 26 - 4 * t, tw: 0.4, sq: 4, sides: 16, segs: 14, cols: 22 });
    for (const [az, k] of [[0.2, 1], [2.4, 0.82], [4.4, 0.66]]) { const c = Math.cos(az), s = Math.sin(az), P = (d, y) => [c * d * k, 140 + (y - 140) * k, s * d * k];
      sweep(o, { pts: [P(0, 128), P(16, 204), P(54, 268), P(92, 322), P(92, 366), P(66, 378)], rad: (t) => (lerp(15, 8, smooth(0, 0.75, t)) + 7 * smooth(0.84, 1, t)) * k, tw: 0.8, sq: 2.6, sides: 12, segs: 30, cols: 10, cap: true }); } });
  arch('rHorn', (o) => { sweep(o, { pts: [[0, -6, 0], [0, 36, 0], [12, 84, 0], [46, 116, 0], [82, 104, 0], [92, 70, 0], [74, 50, 0]], rad: (t) => lerp(28, 15, smooth(0, 0.7, t)) + 12 * smooth(0.8, 1, t), tw: 0.4, sq: 2.4, sides: 20, segs: 46, cols: 22, cap: true }); });
  arch('rCrown', (o, r) => { const e = sweep(o, { pts: [[0, -6, 0], [0, 26, 0]], rad: (t) => 29.5 + 1.5 * t, tw: 0, sq: 2, sides: 20, segs: 4, cols: 22 }); crown(o, e, 12, 96, 4.2, 0.44, r); });
  arch('rSpire', (o) => { sweep(o, { pts: [[0, -6, 0], [4, 60, 0], [-3, 120, 2], [8, 184, 0]], rad: (t) => lerp(26, 2.4, Math.pow(t, 0.8)), tw: 3.2, sq: 5, sides: 14, segs: 34, cols: 18 }); });
  arch('rTrio', (o) => { for (const [az, k] of [[0.3, 1], [2.5, 0.76], [4.5, 0.58]]) { const c = Math.cos(az), s = Math.sin(az), P = (d, y) => [c * (13 + d * k), y * k, s * (13 + d * k)];
    sweep(o, { pts: [[c * 13, -6, s * 13], P(4, 50), P(22, 100), P(42, 130)], rad: (t) => (lerp(11, 6, smooth(0, 0.8, t)) + 4.5 * smooth(0.85, 1, t)) * (0.6 + 0.4 * k), tw: 0.6, sq: 2.4, sides: 12, segs: 22, cols: 10, cap: true }); } });

  /* -- putting them down -- */
  const pickC = (q) => (q < 0.5 ? 0 : q < 0.72 ? 3 : q < 0.9 ? 1 : 2);
  let count = 0; const TW = [];   // every one that was put down: where, and the balls it fills
  // does it stand clear, turned that way? then it is put down (and is in the way of whatever comes after)
  function place(name, x, y0, z, s, dirA, host) {
    const A = ARCH[name], c = Math.cos(dirA), sn = Math.sin(dirA), balls = [];
    for (const [lx, ly, lz, lr] of A.spine) {
      const wx = x + (lx * c - lz * sn) * s, wz = z + (lx * sn + lz * c) * s, wy = y0 + ly * s, rr = lr * s;
      if (kept(wx, wy, wz, rr) || hit(wx, wy, wz, rr * 0.85, host, null)) return false;
      balls.push({ ball: true, x: wx, y: wy, z: wz, r: rr });
    }
    const T = { x, z, roof: !!host, balls }; TW.push(T);
    for (const b of balls) { b.own = T; bucket(b.x, b.z).push(b); }
    A.list[lineD(x, z) > 1700 ? 1 : 0].push({ x, y: y0, z, s, dirA, seed: rg() * 100, col: pickC(rg()) }); count++;
    return true;
  }
  const turned = (name, x, y0, z, s, host, tries, dir0) => { for (let k = 0; k < tries; k++) if (place(name, x, y0, z, s, dir0 === undefined ? rg() * TAU : dir0 + (k ? (rg() - 0.5) * 1.4 : 0), host)) return true; return false; };
  // on the roofs of the towers next to the line, by hand: which thing, and which way it leans (away from the cable)
  const BY_HAND = BESIDE.map((t, i) => [t.x, t.z, ['rHorn', 'rHorn', 'rSpire', 'rTrio', 'rHorn', 'rSpire', 'rHorn', 'rCrown'][i % 8], t.wa + Math.PI + (i % 2 ? 0.3 : -0.3)]);
  const ROOFS = ['rHorn', 'rCrown', 'rSpire', 'rTrio'], GROUND = ['lean', 'twist', 'horn', 'hook', 'bulb', 'helix', 'fan'];
  for (const n of NODES.slice()) {
    if (n.self || n.pylon || n.spire) continue;
    const d = lineD(n.x, n.z), hand = n.r && BY_HAND.find((h) => h[0] === n.x && h[1] === n.z);
    if (hand) { if (!turned(hand[2], n.x, n.top, n.z, n.r / 30, n, 8, hand[3])) turned('rSpire', n.x, n.top, n.z, n.r / 30, n, 2); continue; }
    if (n.r) { if (d > 4600 || rg() > (n.top > 120 ? 0.6 : 0.24)) continue; turned(ROOFS[Math.floor(rg() * 4)], n.x, n.top, n.z, n.r / 30, n, 5); }
    else { const s = Math.min(n.hx, n.hz) * n.tk * 0.92 / 30; if (n.busy || s < 0.38 || n.top < -235 || d > 3000 || rg() > 0.15) continue;
      turned(rg() < 0.5 ? 'rSpire' : rg() < 0.5 ? 'rCrown' : 'rTrio', n.x, n.top, n.z, s, n, 4); }
  }
  for (const f of FREE) {
    const d = lineD(f.x, f.z); if (rg() > (f.big ? (d < 4400 ? 0.92 : 0.17) : 0.74)) continue;
    const s = f.big ? (d < 4400 ? 1.6 + rg() * 1.0 : 2.3 + rg() * 1.4) : 0.95 + rg() * 0.5, name = GROUND[Math.floor(rg() * GROUND.length)], A = ARCH[name];
    let y0 = GROUND_Y - 8;
    // near the line nothing stands as high as the car: such a one is sunk into the mist until it does not
    if (Math.abs(f.x - cableX(clamp(f.z, -1416, -46.5))) < 130 + A.reach * s && f.z < 60 + A.reach * s && f.z > -1480 - A.reach * s) { const cap = cableY(f.z) - 44; if (y0 + A.top * s > cap) y0 = cap - A.top * s; if (y0 < GROUND_Y - 200) continue; }
    turned(name, f.x, y0, f.z, s, null, 6);
  }

  /* -- the stuff they are made of -- */
  const mat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
    vertexShader: `attribute vec3 aK; attribute vec2 aI; varying vec3 vW, vN, vK; varying vec2 vUv, vI; varying float vS;
      void main(){
        #ifdef USE_INSTANCING
          mat4 im = instanceMatrix;
        #else
          mat4 im = mat4(1.0);
        #endif
        vS = length(im[0].xyz); vUv = uv * vS; vK = aK; vI = aI;
        vec4 w = modelMatrix * im * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(im) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + `varying vec3 vW, vN, vK; varying vec2 vUv, vI; varying float vS;
    void main(){
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float seed = vI.x; vec3 acc = neon(vI.y);
      float fr = pow(1.0 - abs(dot(n, v)), 3.0);
      // what light there is on it: the city's red from under, the storm's grey from over
      vec3 lightC = mix(vec3(0.17, 0.030, 0.024), vec3(0.040, 0.046, 0.070), smoothstep(-0.35, 0.6, n.y));
      vec3 c;
      if (vK.y > 1.5) {            // the mouth of a horn: rings of lit cells round a dark throat
        float r = length(vUv), R = vK.z * vS, ri = floor(r / 4.2), cells = 6.0 + ri * 5.0;
        vec2 g = vec2(r / 4.2, (atan(vUv.y, vUv.x) / kTAU + 0.5) * cells), f = fract(g); float h = hash2(vec2(ri, floor(g.y)) + seed);
        float cell = smoothstep(0.08, 0.16, f.x) * smoothstep(0.92, 0.84, f.x) * smoothstep(0.06, 0.12, f.y) * smoothstep(0.94, 0.88, f.y);
        float fw = max(fwidth(g.x), fwidth(g.y)), throat = smoothstep(0.30, 0.38, r / R);
        c = vec3(1.0, 0.24, 0.07) * mix(cell * step(0.36, h) * (0.4 + 0.8 * fract(h * 7.0)), 0.34, smoothstep(0.2, 0.9, fw)) * 0.85 * throat
          + vec3(0.10, 0.020, 0.015) * throat + vec3(1.0, 0.22, 0.07) * ln(r - R * 0.34, 0.35) * 1.2;
      } else if (vK.y > 0.5) {     // a claw: bare, ringed, a red light at the very tip
        c = lightC * 0.34 * (0.7 + 0.3 * step(0.5, fract(vUv.y / 2.6))) + vec3(1.0, 0.10, 0.05) * smoothstep(0.94, 1.0, vK.x) * 2.2 * (0.6 + 0.4 * sin(uTime * 2.0 + seed * 20.0));
      } else {
        vec2 g = vec2(vUv.x, vUv.y / 3.8); vec2 id = floor(g), f = fract(g); float h = hash2(id + seed * 13.0);
        float ru = fract(vUv.x / 3.0) * 3.0, rib = smoothstep(0.13, 0.07, min(ru, 3.0 - ru)), ring = smoothstep(0.10, 0.07, fract(vUv.y / 15.2));
        float iron = max(ring, rib);                                                   // a band round it every four floors, a rib up it every three windows
        float win = smoothstep(0.14, 0.22, f.x) * smoothstep(0.86, 0.78, f.x) * smoothstep(0.16, 0.24, f.y) * smoothstep(0.84, 0.76, f.y) * (1.0 - 0.8 * smoothstep(0.035, 0.0, abs(f.x - 0.5)));
        float fw = max(fwidth(g.x), fwidth(g.y)), blur = smoothstep(0.2, 0.9, fw);
        vec3 wc = h > 0.95 ? vec3(1.0, 0.66, 0.28) : (h > 0.78 ? vec3(1.0, 0.13, 0.07) : vec3(1.0, 0.33, 0.09));
        c = lightC * (0.26 + 0.55 * iron) * (0.7 + 0.3 * vnoise2(vUv * vec2(0.7, 0.2) + seed));
        c += mix(wc * win * step(0.62, h), vec3(1.0, 0.30, 0.10) * 0.13, blur) * (1.0 - iron) * (0.35 + 0.75 * fract(h * 11.0)) * 0.78;
        float tot = vK.z * vS; c += acc * ln(min(vUv.x, tot - vUv.x), 0.10) * 2.2;       // one line of neon the whole way up it, where its skin closes: it shows the twist
        float ny = vUv.y / 60.8; c += acc * ln((fract(ny) - 0.5) * 60.8, 0.3) * 1.3 * step(0.5, hash1(floor(ny) * 1.7 + seed));
      }
      c += vec3(0.5, 0.6, 0.95) * uFlash * (0.01 + 0.35 * fr) + lightC * fr * 0.6;
      gl_FragColor = vec4(haze(c, vW), 1.0);
    }` });
  {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UPV = new V3(0, 1, 0), P = new V3(), S = new V3();
    for (const name in ARCH) ARCH[name].list.forEach((list, lod) => {
      if (!list.length) return;
      const geo = lod ? ARCH[name].lo : ARCH[name].hi, m = new THREE.InstancedMesh(geo, mat, list.length), ai = new Float32Array(list.length * 2);
      list.forEach((it, i) => { Q.setFromAxisAngle(UPV, -it.dirA); M.compose(P.set(it.x, it.y, it.z), Q, S.set(it.s, it.s, it.s)); m.setMatrixAt(i, M); ai[i * 2] = it.seed; ai[i * 2 + 1] = it.col; });
      geo.setAttribute('aI', new THREE.InstancedBufferAttribute(ai, 2)); m.frustumCulled = false; far(m);
    });
  }

  /* -- the bridges -- */
  // Between any two things that stand near each other, at the heights the lanes of small machines leave free. Close to the line there
  // are more of them, two and three one over another. kind: 0 a closed walkway, 1 an open truss, 2 pipes, 3 a strut.
  const rb = mulberry32(733), BR = [], BHS = [-191, -145, -99, -55, -11, 41, 87, 133, 180, 228, 276, 324, 372, 430, 500, 580, 670, 770], va = new V3(), vb = new V3();
  const kAt = (n, y) => { for (const [yt, k] of n.lv) if (y <= yt) return k; return 0; };
  const ext = (n, dx, dz, y) => { if (n.r) return n.r; const k = kAt(n, y); return k ? Math.min(n.hx * k / Math.max(Math.abs(dx), 1e-3), n.hz * k / Math.max(Math.abs(dz), 1e-3)) : 0; };
  // may something go from a to b? not through anything, not where the car goes or just over or under it, not across your view of
  // the Spire from the roof (over the cable they keep low), not through the cable's pylon, not where the big machine comes
  const freeWay = (a, b, A, B, rr) => {
    { const fa = a.x - cableX(a.z), fb = b.x - cableX(b.z);   // (across the line: well over the cable or well under the car)
      if (fa * fb < 0) { const k = fa / (fa - fb), zc = lerp(a.z, b.z, k), yc = lerp(a.y, b.y, k); if (zc < 40 && zc > -1470) { const cy = cableY(zc); if ((yc < cy + 16 + rr && yc > cy - 12 - rr) || (zc > -260 && yc + rr > -4 - 0.03 * zc)) return false; } } }
    for (let i = 0; i <= 40; i++) { const k = i / 40, x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k), z = lerp(a.z, b.z, k);   // (near the line at a bend, without crossing it)
      if (z < 40 && z > -1470 && Math.abs(x - cableX(z)) < rr + 10) { const cy = cableY(z); if (y < cy + 16 + rr && y > cy - 12 - rr) return false; } }
    for (let i = 1; i < 8; i++) { const k = i / 8, x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k), z = lerp(a.z, b.z, k);
      if (Math.abs(z + 490) < 46 && Math.abs(x) < 900 && y + rr > 0 && y - rr < 50) return false;
      if (Math.hypot(x, z) < ROOF_R + 4 && !(A.self || B.self)) return false;
      if (PYLONS.some((p) => Math.hypot(x - p.x, z - p.z) < 16 + rr && y > p.top - 4 && y < p.y + 12)) return false;
      if (hit(x, y, z, rr + 2, A, B)) return false; }
    return true;
  };
  const span = (a, b, w, h, kind, seed, col) => BR.push({ a: a.clone(), b: b.clone(), w, h, kind, seed, col });
  const TUBES = { q: 1, pos: [], uv: [], k: [], idx: [], spine: [], seams: [], inst: [] };
  for (const A of NODES) {
    if (A.ball) continue;
    const i0 = Math.round(A.x / CELL), j0 = Math.round(A.z / CELL);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const B of GRID.get(key(i, j)) || []) {
      if (B.ball || B.id <= A.id) continue;
      const d = Math.hypot(B.x - A.x, B.z - A.z); if (d < 60 || d > 380) continue;
      const dx = (B.x - A.x) / d, dz = (B.z - A.z) / d, line = Math.min(lineD(A.x, A.z), lineD(B.x, B.z));
      if ((A.spire && dz > 0.7) || (B.spire && dz < -0.7)) continue;                         // (not out of the Spire's face)
      const most = line < 1200 ? 6 : 3; if ((A.deg || 0) >= most || (B.deg || 0) >= most) continue;        // (so many from one thing and no more)
      if (rb() > (line < 700 ? 0.9 : line < 1600 ? 0.62 : line < 3000 ? 0.32 : 0.12) * (d < 190 ? 1 : line < 1200 ? 0.6 : 0.4)) continue;
      const low = Math.min(A.top, B.top) - 12, hs = BHS.filter((h) => h < low && h > GROUND_Y + 70); if (!hs.length) continue;
      const many = 1 + Math.floor(rb() * (line < 1200 ? 3.3 : 1.9));
      let at = hs.length - 1;
      for (let m = 0; m < many && at >= 0; m++, at -= 1 + Math.floor(rb() * 2)) {
        const ya = hs[at] + (rb() - 0.5) * 8, yb = Math.min(ya + (rb() < 0.3 ? (rb() - 0.5) * 30 : 0), B.top - 8);
        const ea = ext(A, dx, dz, ya), eb = ext(B, -dx, -dz, yb); if (!ea || !eb) continue;
        va.set(A.x + dx * (ea - 2), ya, A.z + dz * (ea - 2)); vb.set(B.x - dx * (eb - 2), yb, B.z - dz * (eb - 2));
        const L = va.distanceTo(vb); if (L < 16) continue;
        const q = rb(), kind = q < 0.48 ? 0 : q < 0.78 ? 1 : 2, w = kind === 2 ? 2.2 + rb() * 1.4 : 6 + rb() * 4.5, h = kind === 2 ? 2.2 + rb() * 1.2 : kind ? 6 + rb() * 2.5 : 5 + rb() * 1.6;
        if (!freeWay(va, vb, A, B, h / 2)) continue;
        span(va, vb, w, h, kind, rb() * 100, pickC(rb())); if (m === 0) { A.deg = (A.deg || 0) + 1; B.deg = (B.deg || 0) + 1; }
        // under the longer ones a strut at each end, down to the wall
        if (kind < 2 && L > 80 && rb() < 0.75) for (const [N, sx, sz, p0, p1] of [[A, dx, dz, va, vb], [B, -dx, -dz, vb, va]]) {
          const drop = 16 + rb() * 20, e2 = ext(N, sx, sz, p0.y - drop); if (!e2 || p0.y - drop < GROUND_Y + 30) continue;
          const from = new V3().lerpVectors(p0, p1, Math.min(0.3, 34 / L)); from.y -= h / 2;
          span(from, new V3(N.x + sx * (e2 - 1), p0.y - drop, N.z + sz * (e2 - 1)), 1.7, 1.7, 3, rb() * 100, 0);
        }
        // and now and then, beside it, a ribbed tube that sags or arches
        if (line < 2400 && d < 300 && rb() < 0.42) {
          const yt = ya + 11 + rb() * 6, bend = (rb() < 0.6 ? -1 : 1) * (8 + rb() * 22), side = (rb() < 0.5 ? -1 : 1) * (6 + rb() * 8);
          const ta = new V3(A.x + dx * (ea - 2) - dz * side, yt, A.z + dz * (ea - 2) + dx * side), tb = new V3(B.x - dx * (eb - 2) - dz * side, yt + (rb() - 0.5) * 14, B.z - dx * 0 - dz * (eb - 2) + dx * side);
          if (yt < low + 6 && tb.y < B.top - 6 && freeWay(ta, tb, A, B, 6 + Math.abs(bend) * 0.5)) {
            const mid = (k) => [lerp(ta.x, tb.x, k), lerp(ta.y, tb.y, k) + bend * Math.sin(k * Math.PI), lerp(ta.z, tb.z, k)], rad = 3.2 + rb() * 2.2;
            sweep(TUBES, { pts: [mid(0), mid(0.25), mid(0.5), mid(0.75), mid(1)], rad: () => rad, sides: 8, segs: Math.max(10, Math.round(L / 9)), cols: 4, sq: 2, seed: rb() * 100, col: pickC(rb()) });
          }
        }
      }
    }
  }
  // and from the grown things themselves, out to whatever stands near them or to one another: these are the high ones
  const LANES = [-214, -168, -122, -78, -34, 18, 64];
  for (const T of TW) {
    if (lineD(T.x, T.z) > 2800) continue; let made = 0;
    for (const b of T.balls) {
      if (made >= (T.roof ? 2 : 4) || b.r < 6.5 || b.y < -150 || rb() > 0.6 || LANES.some((h) => Math.abs(b.y - h) < 9)) continue;
      let best = null, bd = 1e9;
      around(b.x, b.z, (n) => { const d = Math.hypot(n.x - b.x, n.z - b.z); if (d < 64 || d > 330 || d >= bd || n.self) return false;
        if (n.ball ? n.own !== T && n.r >= 6.5 && Math.abs(n.y - b.y) < 22 : n.top > b.y + 14) { bd = d; best = n; } return false; });
      if (!best) continue;
      const dx = (best.x - b.x) / bd, dz = (best.z - b.z) / bd; va.set(b.x + dx * b.r * 0.5, b.y, b.z + dz * b.r * 0.5);
      if (best.ball) vb.set(best.x - dx * best.r * 0.5, best.y, best.z - dz * best.r * 0.5);
      else { const yb = Math.min(b.y + (rb() - 0.5) * 16, best.top - 8), e = ext(best, -dx, -dz, yb); if (!e) continue; vb.set(best.x - dx * (e - 2), yb, best.z - dz * (e - 2)); }
      const q = rb(), kind = q < 0.5 ? 0 : q < 0.8 ? 1 : 2, w = kind === 2 ? 2.2 + rb() * 1.4 : 6 + rb() * 4.5, h = kind === 2 ? 2.2 + rb() * 1.2 : kind ? 6 + rb() * 2.5 : 5 + rb() * 1.6;
      if (va.distanceTo(vb) < 20 || !freeWay(va, vb, T, best.ball ? best.own : best, h / 2)) continue;
      span(va, vb, w, h, kind, rb() * 100, pickC(rb())); made++;
    }
  }
  for (const g of GATES) {   // the line goes between these: one under the car, the next over the cable, and more up and down from them
    const [A, B] = g.pair, cy = LINE.getPointAt(g.s).y, d = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / d, dz = (B.z - A.z) / d;
    for (const [off, kind, h, w] of [[-13, 0, 5.6, 8], [17.5, 1, 7, 9], [46, 0, 5.6, 8], [78, 1, 7, 9], [116, 0, 5.6, 10], [-46, 1, 7, 9], [-86, 0, 5.6, 8]]) {
      va.set(A.x + dx * (A.r - 2), cy + off, A.z + dz * (A.r - 2)); vb.set(B.x - dx * (B.r - 2), cy + off, B.z - dz * (B.r - 2));
      span(va, vb, w, h, kind, rb() * 100, pickC(rb()));
    }
  }
  {
    const geo = new THREE.BoxGeometry(1, 1, 1), n = BR.length, aB = new Float32Array(n * 4), M = new THREE.Matrix4(), X = new V3(), Y = new V3(), Z = new V3(), UPV = new V3(0, 1, 0);
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: U, fog: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aB; varying vec3 vW, vL, vN, vH, vNw; varying vec4 vB;
        void main(){ vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vL = position * sc; vN = normal; vH = sc * 0.5; vB = aB; vNw = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `varying vec3 vW, vL, vN, vH, vNw; varying vec4 vB;
      void main(){
        float kind = vB.x, seed = vB.y; vec3 acc = neon(vB.z), v = normalize(cameraPosition - vW);
        bool side = abs(vN.z) > 0.5; float yy = vL.y / vH.y, fwx = fwidth(vL.x);
        vec3 c = vec3(0.011, 0.011, 0.013) * (0.7 + 0.3 * step(0.5, fract(vL.x / 5.2)));
        if (kind < 0.5) {            // closed: a strip of lit glass down each side, a line of neon under it, lamps along its belly
          if (side) {
            float u = vL.x / 2.6, pane = smoothstep(0.05, 0.12, fract(u)) * smoothstep(0.95, 0.88, fract(u)), band = smoothstep(-0.20, -0.10, yy) * smoothstep(0.62, 0.52, yy);
            float lit = step(0.22, hash2(vec2(floor(u / 5.0), seed * 9.0)));
            vec3 wc = fract(seed * 7.3) < 0.55 ? vec3(0.72, 0.88, 1.0) : (fract(seed * 3.1) < 0.6 ? vec3(1.0, 0.60, 0.26) : vec3(0.30, 1.0, 0.85));
            c += wc * band * mix(pane * lit, 0.62, smoothstep(0.6, 2.6, fwx)) * 0.95;
            c += acc * ln((yy + 0.62) * vH.y, 0.14) * 1.5 * step(0.5, fract(seed * 5.7));
          } else if (vN.y < -0.5) c += vec3(1.0, 0.12, 0.06) * smoothstep(0.55, 0.0, length(vec2((fract(vL.x / 16.0) - 0.5) * 16.0, vL.z))) * 2.5;
        } else if (kind < 1.5) {     // open ironwork: two diagonals in every bay, and you see through it
          vec2 q = side ? vec2(vL.x, vL.y) : vec2(vL.x, vL.z); float hh = (side ? vH.y : vH.z) * 2.0;
          float fx = fract(q.x / hh), fy = q.y / hh + 0.5, fw = fwidth(q.x / hh);
          float bar = min(min(abs(fx - fy), abs(fx - 1.0 + fy)), min(min(fx, 1.0 - fx), min(fy, 1.0 - fy)));
          if (abs(vN.x) < 0.5 && bar > 0.085 + fw * 1.2) discard;
          if (side) c += acc * ln(fy * hh - 0.4, 0.15) * 1.4 + vec3(1.0, 0.12, 0.06) * smoothstep(0.12, 0.0, length(vec2(min(fx, 1.0 - fx), 1.0 - fy))) * 1.8 * step(0.5, fract(floor(q.x / hh) * 0.5 + 0.25));
        } else c *= 0.75 + 0.25 * step(0.5, fract(vL.x / 3.0));
        float fr = pow(1.0 - abs(dot(normalize(vNw), v)), 3.0);
        c += vec3(0.5, 0.6, 0.95) * uFlash * 0.22 * fr + vec3(0.10, 0.02, 0.016) * fr;
        gl_FragColor = vec4(haze(c, vW), 1.0);
      }` }), n);
    BR.forEach((b, i) => {
      X.subVectors(b.b, b.a); const L = X.length(); X.divideScalar(L); Z.crossVectors(X, UPV); if (Z.lengthSq() < 1e-6) Z.set(1, 0, 0); Z.normalize(); Y.crossVectors(Z, X);
      M.makeBasis(X.multiplyScalar(L), Y.multiplyScalar(b.h), Z.multiplyScalar(b.w)); M.setPosition((b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2, (b.a.z + b.b.z) / 2);
      m.setMatrixAt(i, M); aB.set([b.kind, b.seed, b.col, L], i * 4);
    });
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4)); m.frustumCulled = false; far(m);
    if (TUBES.pos.length) { const t = new THREE.Mesh(finish(TUBES), mat); t.frustumCulled = false; far(t); }
  }

  /* -- the vessels -- */
  // Where the streets were, lying half in the blood: vessels as wide as a street, some twice that, from one crossing to the next, a knot
  // of them at every crossing; and out of them smaller ones that go to the foot of every tower and up it, turning, a long way up some.
  // Up the Spire the biggest of all (not up its face). Each beat comes along them as a swelling, out from under the Spire.
  const VEINS = { q: 1, pos: [], uv: [], k: [], idx: [], spine: [], seams: [], inst: [] }, rv = mulberry32(4242), G0 = GROUND_Y;
  for (let i = -11; i <= 10; i++) for (let j = -17; j <= 9; j++) {          // the crossing at (125 + 250 i, 125 + 250 j), and the two ways on from it
    const x0 = 125 + i * CELL, z0 = 125 + j * CELL;
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      if (lineD(x0 + dx * 125, z0 + dz * 125) > 2300 || rv() > 0.88) continue;
      const trunk = dx ? ((j % 3) + 3) % 3 === 0 : Math.abs(x0) < 130 || ((i % 3) + 3) % 3 === 1, R = trunk ? 13 + rv() * 7 : 6 + rv() * 5, pts = [];
      for (let k = 0; k <= 4; k++) { const t = k / 4, e = k === 0 || k === 4 ? 0 : 1; pts.push([x0 + dx * 250 * t + dz * (rv() - 0.5) * 16 * e, e ? G0 + R * 0.3 + (rv() - 0.5) * 3 : G0 - R * 0.95, z0 + dz * 250 * t + dx * (rv() - 0.5) * 16 * e]); }   // (each end goes down into the flesh: none is ever seen cut off)
      const off = lineD(x0 + dx * 125, z0 + dz * 125) > 1200;                                   // (far from the line you ride along: fewer sides to it)
      sweep(VEINS, { pts, rad: (t) => R * (1 + 0.12 * Math.sin(t * 9 + R)), sides: off ? 8 : 12, segs: off ? 14 : 22, vein: true, seed: rv() * 100 });
    }
    if (lineD(x0, z0) < 2300 && rv() < 0.8) { const R = 15 + rv() * 9; sweep(VEINS, { pts: [[x0, G0 - 2, z0], [x0, G0 + R * 0.75, z0]], rad: (t) => R * Math.sqrt(Math.max(0.02, 1 - t * t)), sides: 16, segs: 10, vein: true, seed: rv() * 100 }); }
  }
  for (const n of NODES) {
    if (!n.r || (!n.spire && lineD(n.x, n.z) > 1900)) continue;
    const many = n.spire ? 12 : 2 + Math.floor(rv() * 3);
    const wall = (y) => (n.spire ? (y < -20 ? lerp(SPIRE.r + 150, SPIRE.r, (y - G0) / (-20 - G0)) : SPIRE.r) : n.r);
    for (let k = 0; k < many; k++) {
      const a0 = n.spire ? (k + 0.5) / many * TAU : rv() * TAU, R0 = n.spire ? 7 + rv() * 5 : 2.6 + rv() * 2.8, turn = (rv() - 0.5) * (n.spire ? 1.0 : 2.6);
      const H = n.spire ? 280 + rv() * 440 : Math.min(n.top - G0 - 12, 70 + rv() * rv() * 340), out0 = wall(G0) + 30 + rv() * 40;
      if (H < 40 || (n.spire && Math.abs(Math.atan2(Math.sin(a0 - Math.PI / 2), Math.cos(a0 - Math.PI / 2))) < 0.8)) continue;
      const pts = [[n.x + Math.cos(a0) * out0, G0 - R0 * 1.3, n.z + Math.sin(a0) * out0], [n.x + Math.cos(a0) * (wall(G0) + R0 * 2.5), G0 + R0 * 0.5, n.z + Math.sin(a0) * (wall(G0) + R0 * 2.5)]];
      for (let s = 1; s <= 6; s++) { const t = s / 6, y = G0 + 6 + H * t, a = a0 + turn * t + Math.sin(t * 5 + k) * 0.12, rr = wall(y) + R0 * (1 - 0.7 * t) * 0.45; pts.push([n.x + Math.cos(a) * rr, y, n.z + Math.sin(a) * rr]); }
      sweep(VEINS, { pts, rad: (t) => R0 * (1 - 0.78 * smooth(0.15, 1, t)) + 0.25, sides: n.spire ? 10 : lineD(n.x, n.z) > 1000 ? 6 : 8, segs: n.spire ? 40 : lineD(n.x, n.z) > 1000 ? 16 : 26, vein: true, seed: rv() * 100 });
    }
  }
  {
    const vm = new THREE.Mesh(finish(VEINS), new THREE.ShaderMaterial({ uniforms: U, fog: false,
      vertexShader: COMMON_V + `attribute vec3 aK; attribute vec2 aI; varying vec3 vW, vN; varying vec2 vUv, vI; varying float vB;
        void main(){
          vB = beat(uTime * 0.72 - length(position.xz - uSpire.xz) * 0.0011 - (position.y - ${G0.toFixed(1)}) * 0.004);
          vec3 p = position + normal * aK.z * (0.11 * vB + 0.03 * sin(uv.y * 0.4 + aI.x * 9.0));
          vUv = uv; vI = aI; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `varying vec3 vW, vN; varying vec2 vUv, vI; varying float vB;
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float seed = vI.x, art = step(0.45, fract(seed * 7.7));          // an artery, or a vein
        float grain = vnoise2(vec2(vUv.x * 14.0 + seed, vUv.y * 0.05)) * 0.6 + vnoise2(vec2(vUv.x * 40.0, vUv.y * 0.4 + seed)) * 0.4;   // it runs along
        float own = smoothstep(0.045, 0.010, abs(vnoise2(vec2(vUv.x * 9.0, vUv.y * 0.12) + seed) - 0.5));                              // the vessels' own vessels
        vec3 c = mix(vec3(0.034, 0.009, 0.034), vec3(0.095, 0.006, 0.008), art) * (0.35 + 1.25 * grain);
        c = mix(c, mix(vec3(0.16, 0.0, 0.008), vec3(0.012, 0.004, 0.030), art), own * 0.7);                                           // (red ones on a vein, dark ones on an artery)
        c *= (0.30 + 0.95 * smoothstep(-0.75, 0.9, n.y)) * (0.35 + 0.65 * smoothstep(0.0, 9.0, vW.y - ${G0.toFixed(1)}));         // round; and dark down where it lies
        float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 rl = reflect(-v, n); c += hazeCol(rl, vW) * (0.10 + 1.0 * fr) + vec3(0.85, 0.22, 0.18) * pow(max(dot(rl, normalize(vec3(0.25, 1.0, 0.15))), 0.0), 36.0) * 0.5;   // wet: a line of light along the top of it
        c += vec3(1.0, 0.07, 0.03) * vB * (0.10 + 0.22 * art) * (0.6 + 0.4 * grain);                                                  // the blood going through, each beat
        c += vec3(0.5, 0.6, 0.95) * uFlash * (0.02 + 0.3 * fr);
        gl_FragColor = vec4(haze(c, vW), 1.0);
      }` }));
    vm.frustumCulled = false; far(vm); VEINS.mesh = vm;
  }
  return { count, bridges: BR.length, tubes: TUBES.seams.length, vessels: VEINS.seams.length, veins: VEINS.mesh, tris: VEINS.idx.length / 3, ARCH, BR, TW, tubeSpine: TUBES.spine };
})();

/* ---------------- light for what is close to you ---------------- */
const hemi = new THREE.HemisphereLight(0x7a4a4c, 0x4a1410, 1.1); scene.add(hemi);
const lampRoof = new THREE.PointLight(0xff9a80, 240, 60, 1.6); lampRoof.position.set(26, 17.5, 14); scene.add(lampRoof);   // (a floodlight up the mast)
const flashLight = new THREE.DirectionalLight(0xffc4b8, 0); scene.add(flashLight); scene.add(flashLight.target);
const lampLift = new THREE.PointLight(0xffd6a8, 0, 9, 2); scene.add(lampLift);
const lampStation = new THREE.PointLight(0xffa268, 48, 26, 2); lampStation.position.set(0, 4.2, -44); scene.add(lampStation);
const lampCar = new THREE.PointLight(0xffb0a0, 2.4, 4.5, 2); scene.add(lampCar);
const lampDeck = new THREE.PointLight(0xffc8bc, 22, 40, 2); lampDeck.position.set(0, DECK_Y + 7, DOOR_Z + 8); scene.add(lampDeck);

const MAT = {
  roof: new THREE.MeshStandardMaterial({ color: 0x34302e, roughness: 0.28, metalness: 0.2 }),
  car: new THREE.MeshStandardMaterial({ color: 0x4a4c50, roughness: 0.5, metalness: 0.5 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.45, metalness: 0.75 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.55, metalness: 0.6 }),
  paint: new THREE.MeshStandardMaterial({ color: 0x6b1a14, roughness: 0.5, metalness: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x8090a0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  red: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.15), toneMapped: false }),
  warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 2.3), toneMapped: false }),
  amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.7, 0.7), toneMapped: false }),
  cold: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.78, 0.68), toneMapped: false }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.9, metalness: 0.0 }),
};
// steel tread plate for the walkways: raised lozenges in rows, worn bright on their tops, dirt between (top face only; the sides stay plain)
const TREAD = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#3a3c40'; g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(417); for (let i = 0; i < 1400; i++) { const v = 40 + rnd() * 40 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 6},0.35)`; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 3); }
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const cx = x * 32 + 16 + (y % 2) * 16, cy = y * 32 + 16, a = (x + y) % 2 ? 0.7854 : -0.7854;
    g.save(); g.translate(cx % 256, cy); g.rotate(a); const gr = g.createLinearGradient(-11, -3, 11, 3); gr.addColorStop(0, '#2c2e31'); gr.addColorStop(0.5, '#8a8d92'); gr.addColorStop(1, '#2c2e31');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 12, 3.2, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
// the parapet's concrete: speckled, a seam where the forms met, darker streaks where the rain runs down it from the top
{ const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d'), rnd = mulberry32(73);
  g.fillStyle = '#2a2826'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 2600; i++) { const v = rnd(); g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.10 + v * 0.2})` : `rgba(120,112,104,${(v - 0.5) * 0.22})`; g.fillRect(rnd() * 256, rnd() * 128, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (let i = 0; i < 26; i++) { const x = rnd() * 256, w = 2 + rnd() * 7, l = 20 + rnd() * 90, gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, 'rgba(8,6,6,0.42)'); gr.addColorStop(1, 'rgba(8,6,6,0)'); g.fillStyle = gr; g.fillRect(x, 0, w, l); }
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, 256, 7); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 70, 256, 2); g.fillStyle = 'rgba(140,130,120,0.12)'; g.fillRect(0, 72, 256, 1);
  for (const x of [0, 255]) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, 0, 1, 128); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  Object.assign(MAT.concrete, { map: t, bumpMap: t, bumpScale: 1.5 }); MAT.concrete.color.set(0xffffff); }
function treadBox(w, h, d, x, y, z, parent) {
  const t = TREAD.clone(); t.needsUpdate = true; t.repeat.set(w / 0.9, d / 0.9);
  const top = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 3, color: 0x8a8c90, roughness: 0.42, metalness: 0.7 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [MAT.steel, MAT.steel, top, MAT.steel, MAT.steel, MAT.steel]); m.position.set(x, y, z); (parent || scene).add(m); return m;
}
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
  const roof = new THREE.Mesh(g, MAT.roof); roof.name = 'roofSlab'; scene.add(roof);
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
    for (const z of [-1.3, -0.45, 0.45, 1.3]) box(LIFT.half * 0.86, 0.07, 0.07, MAT.dark, -sgn * LIFT.half * 0.5, -0.095, z, pivot);   // ribs under it,
    box(0.08, 0.07, LIFT.half * 2 - 0.2, MAT.dark, -sgn * LIFT.half * 0.5, -0.095, 0, pivot);                                       // a spine along them,
    for (const z of [-1.2, 1.2]) box(0.16, 0.16, 0.34, MAT.steel, -sgn * 0.08, 0.0, z, pivot);                                       // and its hinges
    HATCH.push({ pivot, sgn });
  }
  // the car: a cage with a steel floor, open bars on three sides, a gate in front that goes up
  treadBox(LIFT.half * 2 - 0.15, 0.16, LIFT.half * 2 - 0.15, 0, -0.08, 0, LIFTG);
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
  treadBox(5.2, 0.3, 6.6, 0, -0.16, -41.6);                              // the deck, out over the edge (the car hangs past its end; a centimetre under the roof where the two overlap, so they never fight)
  for (const sx of [-2.6, 2.6]) { box(0.08, 1.1, 5.2, MAT.paint, sx, 0.55, -42.3); box(0.1, 0.1, 5.2, MAT.paint, sx, 1.1, -42.3); }
  for (const sx of [-1.8, 1.8]) { box(1.6, 0.1, 0.1, MAT.paint, sx, 1.1, -44.85); box(1.6, 1.1, 0.08, MAT.paint, sx, 0.55, -44.85); }   // the end, either side of the way into the car
  for (const sx of [-2.4, 2.4]) { box(0.3, 6.4, 0.3, MAT.dark, sx, 3.2, -44.7); box(0.3, 6.4, 0.3, MAT.dark, sx, 3.2, -39.2); }
  box(5.4, 0.25, 12.2, MAT.dark, 0, 6.5, -45.0);                       // its roof, out over the car (and over the near posts)
  { const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.14, 8, 32), MAT.steel); wheel.rotation.x = Math.PI / 2; wheel.position.set(0, HANG, -40.5); scene.add(wheel);
    for (let i = 0; i < 6; i++) { const sp = box(3.1, 0.08, 0.12, MAT.steel, 0, HANG, -40.5); sp.rotation.y = i * Math.PI / 6; }   // its spokes,
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 16), MAT.dark); hub.position.set(0, HANG, -40.5); scene.add(hub);   // its hub,
    box(0.18, 6.375 - HANG, 0.18, MAT.dark, 0, (6.375 + HANG) / 2, -40.5); box(0.7, 0.12, 0.7, MAT.dark, 0, 6.32, -40.5); }   // the shaft it turns on, down from the roof
  box(0.6, 0.12, 0.3, MAT.warm, 0, 6.3, -44);
  for (const sx of [-2.4, 2.4]) box(0.24, 0.5, 0.1, MAT.amber, sx, 5.35, -39.0);   // a lamp on each near post, to be seen from the lift
  const sign = textPlate([{ t: 'CABLE 07', s: 0.42 }, { t: 'SPIRE  1.4 KM', s: 0.26, w: 400 }], 2.4, 0.8, { emi: 0.5 }); sign.position.set(0, 5.4, -39.75); scene.add(sign);
  box(2.5, 0.9, 0.05, MAT.dark, 0, 5.4, -39.81);                         // its back,
  for (const sx of [-0.9, 0.9]) box(0.04, 0.6, 0.04, MAT.steel, sx, 6.075, -39.81);   // and the rods it hangs from
  // the cable, all the way to the Spire, the way the car goes, and over the pylons on the way
  const pts = []; const p = new V3();
  pts.push(new V3(0, HANG, -40.5));
  for (let i = 0; i <= 200; i++) { carFloor(i / 200, p); pts.push(new V3(p.x, p.y + HANG, p.z)); }
  pts.push(new V3(0, DECK_Y + 6.5, CAR_B.z - 5)); pts.push(new V3(0, DECK_Y + 9.6, DOOR_Z + 0.6));   // (up over the deck, over the door, into the wall)
  const curve = new THREE.CatmullRomCurve3(pts);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 1400, 0.06, 6, false), MAT.dark));
  const c2 = new THREE.CatmullRomCurve3(pts.map((q, i) => { const s = clamp((i - 1) / 200, 0, 1), h = lineHead(s); return q.clone().add(new V3(Math.cos(h) * 0.45, -0.05, -Math.sin(h) * 0.45)); }));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(c2, 1400, 0.04, 6, false), MAT.dark));
  // the pylons, one on the roof of each tower under a bend: two legs from the roof up past the cable, a beam across, its wheels, a lamp
  for (const pl of PYLONS) {
    const g = new THREE.Group(); g.position.set(pl.x, 0, pl.z); g.rotation.y = pl.head; scene.add(g);
    const py = pl.y + HANG, hgt = py + 2 - pl.top;
    for (const sx of [-6, 6]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, hgt, 8), MAT.steel); leg.position.set(sx, pl.top + hgt / 2, 0); leg.rotation.z = sx > 0 ? 0.1 : -0.1; g.add(leg); }
    box(13, 0.8, 1.2, MAT.steel, 0, py + 0.6, 0, g); box(0.4, 0.4, 0.4, MAT.red, 0, py + 1.3, 0, g);
    for (const dz of [-1.6, 0, 1.6]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 14), MAT.dark); wh.rotation.z = Math.PI / 2; wh.position.set(0, py + 0.05, dz); g.add(wh); }
    for (let k = 0; k < 4; k++) box(9.5, 0.25, 0.25, MAT.steel, 0, pl.top + hgt * (0.2 + k * 0.2), 0, g);
  }
}
const CAR = new THREE.Group(); scene.add(CAR);
const DOORS = { rear: [], front: [] };
const STRAPS = [];   // the hand straps hanging from the rails: they hang plumb whatever the car does (see the loop)
{
  const W = 2.3, L = 3.0, H = 2.3;
  const std = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const CM = { paint: std(0x26282c, 0.32, 0.6), stripe: std(0x7a1512, 0.38, 0.35), alu: std(0x9aa0a6, 0.28, 0.9), rubber: std(0x0b0b0c, 0.92, 0.0),
    seat: std(0x3b1517, 0.88, 0.0), lining: std(0x55585d, 0.55, 0.25), ceil: std(0x6f7276, 0.7, 0.1), dark: MAT.dark, steel: MAT.steel };
  const led = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
  const cyl = (r, h, mat, x, y, z, ax, parent, seg) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 12), mat); m.position.set(x, y, z); if (ax === 'x') m.rotation.z = Math.PI / 2; else if (ax === 'z') m.rotation.x = Math.PI / 2; (parent || CAR).add(m); return m; };
  // a floor of ribbed rubber, drawn once
  const floorMat = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
    g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cx = x * 32 + 16 + (y % 2) * 16, cy = y * 32 + 16; const gr = g.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 10); gr.addColorStop(0, '#4a4c50'); gr.addColorStop(1, '#1b1c1e'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 10, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 6.5); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2.5, roughness: 0.8, metalness: 0.05 }); })();

  /* -- the shell, outside -- */
  box(W, 0.14, L, CM.steel, 0, -0.07, 0, CAR);                                                          // the floor
  box(W - 0.12, 0.14, L - 0.12, CM.dark, 0, -0.2, 0, CAR); box(W - 0.6, 0.16, L - 0.7, CM.dark, 0, -0.34, 0, CAR);   // the belly, stepped in under it
  box(0.7, 0.14, 0.5, CM.steel, 0.35, -0.48, -0.4, CAR); box(0.5, 0.1, 0.4, CM.steel, -0.4, -0.46, 0.5, CAR);       // things bolted under it
  for (const sz of [-1, 1]) box(W + 0.04, 0.12, 0.08, CM.rubber, 0, -0.06, sz * (L / 2 + 0.04), CAR);                // bumpers at the ends
  box(W + 0.1, 0.12, L + 0.1, CM.paint, 0, H + 0.06, 0, CAR);                                           // the roof
  for (const sx of [-1, 1]) cyl(0.07, L + 0.1, CM.paint, sx * (W / 2 + 0.05), H + 0.06, 0, 'z');        // its edges, rounded
  for (const sz of [-1, 1]) cyl(0.07, W + 0.1, CM.paint, 0, H + 0.06, sz * (L / 2 + 0.05), 'x');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cyl(0.055, H, CM.paint, sx * (W / 2), H / 2, sz * (L / 2), null, CAR, 10);                          // the corner posts, round
    box(0.07, 0.07, 0.07, MAT.red, sx * (W / 2 - 0.05), H + 0.15, sz * (L / 2 - 0.05), CAR);              // marker lamps on the roof's corners
  }
  // on the roof: a fairing, the machine for the air, a hatch, an aerial
  box(W - 0.5, 0.1, L - 0.4, CM.alu, 0, H + 0.17, 0, CAR);
  box(1.0, 0.3, 0.8, CM.paint, 0, H + 0.37, -0.75, CAR);
  for (let i = 0; i < 7; i++) box(0.9, 0.012, 0.02, CM.dark, 0, H + 0.523, -1.07 + i * 0.1, CAR);
  cyl(0.16, 0.04, CM.dark, 0.25, H + 0.54, -0.75, null, CAR, 16); cyl(0.16, 0.04, CM.dark, -0.25, H + 0.54, -0.75, null, CAR, 16);
  box(0.6, 0.05, 0.6, CM.paint, 0, H + 0.245, 0.85, CAR); for (const [w, d, x, z] of [[0.62, 0.03, 0, 0.55], [0.62, 0.03, 0, 1.15], [0.03, 0.62, -0.3, 0.85], [0.03, 0.62, 0.3, 0.85]]) box(w, 0.03, d, CM.rubber, x, H + 0.27, z, CAR);
  cyl(0.008, 0.55, CM.alu, -0.85, H + 0.45, 1.25, null, CAR, 6); cyl(0.025, 0.04, CM.dark, -0.85, H + 0.2, 1.25, null, CAR, 8);
  // the sides: the panel under the glass, a red band, a chrome line at the foot; the glass in rubber
  for (const sx of [-1, 1]) {
    const x = sx * W / 2;
    box(0.05, 0.96, L - 0.06, CM.paint, x, 0.48, 0, CAR);
    box(0.06, 0.075, L - 0.04, CM.stripe, x, 0.91, 0, CAR); box(0.06, 0.02, L - 0.04, CM.alu, x, 0.05, 0, CAR);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(L, H - 1.0), MAT.glass); g.position.set(x, 1.0 + (H - 1.0) / 2, 0); g.rotation.y = Math.PI / 2; CAR.add(g);
    for (const y of [1.0, H - 0.03]) box(0.07, 0.045, L - 0.06, CM.rubber, x, y, 0, CAR);
    box(0.07, H - 1.0, 0.07, CM.paint, x, 1.0 + (H - 1.0) / 2, 0, CAR);                                 // the post between the panes
    for (const z of [-L / 4, L / 4]) box(0.06, 0.03, L / 2 - 0.12, CM.alu, x, H - 0.36, z, CAR);       // the line of the small window that tips open, high in each pane
    const num = textPlate([{ t: '07', s: 0.7 }], 0.36, 0.22, { emi: 0.15, bg: '#26282c', fg: '#c9c4bd' }); num.position.set(x + sx * 0.03, 0.55, sx * 0.95); num.rotation.y = sx * Math.PI / 2; CAR.add(num);
  }
  // each end: glass over a panel beside the door, the door of two sliding leaves, its rail; lamps, a number
  for (const sz of [-1, 1]) {
    const z = sz * L / 2;
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 0.3);
      box(0.6, 1.0, 0.06, CM.paint, x, 0.5, z, CAR); box(0.6, 0.075, 0.07, CM.stripe, x, 0.91, z, CAR);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(0.5, H - 1.05), MAT.glass); g.position.set(x + sx * 0.02, 1.0 + (H - 1.05) / 2, z); CAR.add(g);
      box(0.06, H, 0.07, CM.paint, sx * 0.56, H / 2, z, CAR);                                            // the jamb
      box(0.6, 0.045, 0.07, CM.rubber, x, H - 0.03, z, CAR); box(0.6, 0.045, 0.07, CM.rubber, x, 1.02, z, CAR);
      box(0.12, 0.07, 0.03, sz < 0 ? MAT.warm : MAT.red, sx * 0.86, 0.62, z + sz * 0.035, CAR);          // lamps: white at the front, red at the back
    }
    const set = sz < 0 ? DOORS.front : DOORS.rear;
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group(); leaf.position.set(sx * 0.275, 0, sz * (L / 2 - 0.04)); CAR.add(leaf);
      box(0.55, 0.9, 0.04, CM.paint, 0, 0.45, 0, leaf); box(0.55, 0.06, 0.045, CM.stripe, 0, 0.91, 0, leaf);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(0.55, H - 0.95), MAT.glass); g.position.set(0, 0.9 + (H - 0.95) / 2, 0); leaf.add(g);
      box(0.04, H, 0.05, CM.rubber, sx * 0.27, H / 2, 0, leaf);                                          // the rubber where the two meet
      box(0.55, 0.04, 0.05, CM.rubber, 0, H - 0.02, 0, leaf);
      cyl(0.012, 0.4, CM.alu, -sx * 0.18, 1.15, -sz * 0.04, null, leaf, 8);                              // a pull bar, inside
      set.push({ leaf, sx, x0: sx * 0.275 });
    }
    box(1.3, 0.1, 0.1, CM.alu, 0, H - 0.08, z - sz * 0.13, CAR);                                         // the rail the leaves hang from, inside
    const nr = textPlate([{ t: '07', s: 0.75 }], 0.26, 0.16, { emi: 0.2, bg: '#26282c', fg: '#d8d2ca' }); nr.position.set(0.86, H - 0.14, z + sz * 0.04); nr.rotation.y = sz < 0 ? Math.PI : 0; CAR.add(nr);
  }

  /* -- inside -- */
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, L - 0.12), floorMat); f.rotation.x = -Math.PI / 2; f.position.y = 0.003; CAR.add(f); }
  for (const sz of [-1, 1]) box(1.12, 0.012, 0.1, CM.alu, 0, 0.007, sz * (L / 2 - 0.1), CAR);           // the sills at the doors
  box(W - 0.12, 0.03, L - 0.12, CM.ceil, 0, H - 0.015, 0, CAR);                                         // the ceiling
  for (const sx of [-1, 1]) {
    const xi = sx * (W / 2 - 0.05);
    box(0.03, 0.94, L - 0.16, CM.lining, xi, 0.47, 0, CAR);                                              // the lining under the glass
    cyl(0.017, L - 0.4, CM.alu, sx * (W / 2 - 0.11), 1.06, 0, 'z');                                      // a rail along it
    for (const z of [-1.1, 0, 1.1]) box(0.06, 0.02, 0.02, CM.alu, sx * (W / 2 - 0.08), 1.06, z, CAR);
    // the seats: a plinth, the cushions (three a side), the backs
    box(0.36, 0.4, L - 0.5, CM.lining, sx * (W / 2 - 0.26), 0.2, 0, CAR);
    for (const z of [-0.84, 0, 0.84]) {
      box(0.42, 0.075, 0.8, CM.seat, sx * (W / 2 - 0.3), 0.44, z, CAR);
      cyl(0.04, 0.8, CM.seat, sx * (W / 2 - 0.5), 0.44, z, 'z');
      const back = box(0.07, 0.44, 0.8, CM.seat, sx * (W / 2 - 0.12), 0.74, z, CAR); back.rotation.z = -sx * 0.09;
    }
    for (const z of [-0.42, 0.42]) box(0.4, 0.09, 0.025, CM.alu, sx * (W / 2 - 0.3), 0.49, z, CAR);       // the arms between them
    // the light: a long diffuser over each side, lit along its middle
    box(0.14, 0.035, L - 0.5, CM.alu, sx * 0.55, H - 0.045, 0, CAR);
    box(0.06, 0.012, L - 0.6, led(0.95, 0.84, 0.8), sx * 0.55, H - 0.066, 0, CAR);
    // a rail to hold on to, over each side, and its straps
    cyl(0.016, L - 0.5, CM.alu, sx * 0.42, H - 0.24, 0, 'z');
    for (const z of [-1.1, 0, 1.1]) cyl(0.008, 0.21, CM.alu, sx * 0.42, H - 0.135, z, null, CAR, 6);
    for (const z of [-0.85, -0.3, 0.3, 0.85]) {
      const pv = new THREE.Group(); pv.position.set(sx * 0.42, H - 0.24, z + sx * 0.06); CAR.add(pv);
      box(0.03, 0.17, 0.008, CM.rubber, 0, -0.1, 0, pv);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 6, 18), CM.rubber); h.position.set(0, -0.23, 0); pv.add(h);
      pv.userData.ph = z * 3.1 + sx; STRAPS.push(pv);
    }
  }
  for (const [x, z] of [[0.62, -1.3], [-0.62, -1.3], [0.62, 1.3], [-0.62, 1.3]]) { cyl(0.02, H - 0.03, CM.alu, x, (H - 0.03) / 2, z, null, CAR, 10); cyl(0.035, 0.03, CM.alu, x, 0.015, z, null, CAR, 12); cyl(0.035, 0.03, CM.alu, x, H - 0.045, z, null, CAR, 12); }   // poles by the doors, floor to ceiling
  box(0.5, 0.008, 0.3, CM.dark, 0, H - 0.032, 0.25, CAR); for (let i = 0; i < 6; i++) box(0.46, 0.004, 0.012, CM.alu, 0, H - 0.037, 0.14 + i * 0.044, CAR);   // the air comes in here
  cyl(0.07, 0.01, CM.dark, 0, H - 0.035, 1.0, null, CAR, 16);                                            // a speaker
  for (const [w, d, x, z] of [[0.62, 0.02, 0, 0.55], [0.62, 0.02, 0, 1.15], [0.02, 0.62, -0.3, 0.85], [0.02, 0.62, 0.3, 0.85]]) box(w, 0.012, d, CM.rubber, x, H - 0.034, z, CAR);   // the hatch, from under
  // the front end, inside: the panel for whoever rides with it, a sign over the door
  { const z = -L / 2 + 0.1;
    const con = box(0.42, 0.3, 0.12, CM.lining, 0.82, 1.1, z, CAR); con.rotation.x = -0.25;
    const lights = [[0.12, 0.85, 0.25], [0.95, 0.75, 0.15], [0.9, 0.1, 0.06], [0.12, 0.85, 0.25], [0.3, 0.6, 0.95]];
    lights.forEach(([r, g, b], i) => box(0.035, 0.035, 0.02, led(r * 2, g * 2, b * 2), 0.68 + i * 0.07, 1.2, z + 0.07, CAR));
    for (let i = 0; i < 3; i++) cyl(0.025, 0.02, CM.dark, 0.72 + i * 0.1, 1.06, z + 0.07, 'z', CAR, 12);
    cyl(0.03, 0.02, MAT.red, 0.92, 1.06, z + 0.075, 'z', CAR, 12);                                      // the red one
    for (let i = 0; i < 5; i++) box(0.12, 0.006, 0.01, CM.dark, 0.82, 0.98 - i * 0.012, z + 0.07, CAR);  // the grille of its speaker
    const plate = textPlate([{ t: 'LINE 07', s: 0.3 }, { t: 'TOWER 0417  >  SPIRE', s: 0.2, w: 400 }], 0.9, 0.3, { emi: 0.5 }); plate.position.set(0, H - 0.3, z - 0.02); plate.scale.setScalar(0.72); CAR.add(plate);
  }
  // the back end, inside: a fire extinguisher, the notices
  { const z = L / 2 - 0.1;
    const ext = cyl(0.06, 0.38, MAT.paint, -0.85, 0.27, z - 0.04, null, CAR, 14); void ext;
    cyl(0.03, 0.06, CM.dark, -0.85, 0.49, z - 0.04, null, CAR, 10); box(0.16, 0.03, 0.03, CM.dark, -0.85, 0.12, z - 0.02, CAR); box(0.16, 0.03, 0.03, CM.dark, -0.85, 0.4, z - 0.02, CAR);
    const max = textPlate([{ t: 'MAX 12', s: 0.42 }, { t: '960 KG', s: 0.3, w: 400 }], 0.22, 0.16, { emi: 0.2, bg: '#d8d2c6', fg: '#1a1a1a' }); max.position.set(0.85, 1.35, z - 0.035); max.rotation.y = Math.PI; CAR.add(max);
    const map = textPlate([{ t: 'TOWER 0417  ──●──●──●──  SPIRE', s: 0.34 }], 0.9, 0.12, { emi: 0.35 }); map.position.set(0, H - 0.3, z + 0.02); map.rotation.y = Math.PI; CAR.add(map);
  }

  /* -- the hanger, up to the cable, and the carriage that runs on it -- */
  const HC = HANG;   // (the track rope is here, over the middle of the floor; the rope that hauls it is 0.45 to its right and a little lower)
  box(0.5, 0.06, 0.5, CM.steel, 0, H + 0.25, 0, CAR);                                                   // the foot of the hanger, on the roof
  for (const sz of [-1, 1]) { const gs = box(0.04, 0.26, 0.34, CM.steel, 0, H + 0.38, sz * 0.14, CAR); gs.rotation.x = sz * 0.5; }
  box(0.16, HC - H - 0.7, 0.12, CM.dark, 0, H + 0.28 + (HC - H - 0.7) / 2, 0, CAR);                   // the arm
  cyl(0.09, 0.22, CM.steel, 0, HC - 0.42, 0, 'x');                                                      // the pin it swings from
  box(0.3, 0.1, 1.9, CM.steel, 0, HC - 0.36, 0, CAR);                                                   // the carriage: a beam along the cable,
  for (const sx of [-1, 1]) box(0.025, 0.5, 1.8, CM.steel, sx * 0.1, HC - 0.06, 0, CAR);                // its cheeks either side of the rope,
  for (const z of [-0.7, -0.24, 0.24, 0.7]) { cyl(0.16, 0.07, CM.dark, 0, HC + 0.22, z, 'x', CAR, 18); cyl(0.04, 0.22, CM.alu, 0, HC + 0.22, z, 'x', CAR, 8); }   // and the wheels on top of it
  box(0.38, 0.06, 0.16, CM.steel, 0.28, HC - 0.22, 0, CAR); box(0.16, 0.18, 0.3, CM.dark, 0.45, HC - 0.06, 0, CAR);   // the grip on the haul rope
  box(0.12, 0.08, 0.06, MAT.red, 0, HC + 0.36, 0.96, CAR);                                              // a lamp at its back
}
const PIN = new V3(0, HANG - 0.42, 0), PIN2 = new V3();   // (the car swings from the pin at the top of its hanger, not from its floor)
function doorsSet(set, k) { for (const d of set) d.leaf.position.x = d.x0 + d.sx * 0.52 * k; }

/* ---------------- the far end: the deck on the side of the Spire, and the door ---------------- */
const DOOR = { leaves: [], seam: null, open: 0 };
{
  const DL = CAR_B.z - 1.6 - DOOR_Z;   // the deck, from the door out to where the car hangs
  treadBox(12, 0.6, DL, 0, DECK_Y - 0.3, DOOR_Z + DL / 2);
  for (const sx of [-6, 6]) { box(0.08, 1.1, DL, MAT.paint, sx, DECK_Y + 0.55, DOOR_Z + DL / 2); box(0.12, 0.12, DL, MAT.paint, sx, DECK_Y + 1.1, DOOR_Z + DL / 2); }
  for (const sx of [-3.5, 3.5]) { box(5, 0.12, 0.12, MAT.paint, sx, DECK_Y + 1.1, DOOR_Z + DL); box(5, 1.1, 0.08, MAT.paint, sx, DECK_Y + 0.55, DOOR_Z + DL); }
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
// Heavy, all the time. Close to you, streaks: two depths of them, slanted by the wind and, in the car, by how fast you are going.
// Further off, veils of it all round that come and go with the gusts. And on the roof and the deck, a fleck where each drop lands.
const RAIN = (() => {
  const parts = [];
  const streaks = (n, sx, sy, sz, alpha, expo, seed) => {
    const pos = new Float32Array(n * 2 * 3), end = new Float32Array(n * 2), r = mulberry32(seed);
    for (let i = 0; i < n; i++) { const x = r() * sx, y = r() * sy, z = r() * sz; for (let k = 0; k < 2; k++) { pos.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `uniform vec3 uWind, uRainVel, uCamVel; attribute float aEnd; varying vec3 vW; varying float vA;
        void main(){ vec3 size = vec3(${sx.toFixed(1)}, ${sy.toFixed(1)}, ${sz.toFixed(1)});
          vec3 p = mod(position + uWind - cameraPosition + size * 0.5, size) - size * 0.5 + cameraPosition;
          p -= (uRainVel - uCamVel) * ${expo.toFixed(4)} * aEnd; vW = p; vA = 1.0 - aEnd * 0.75; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uFlash; uniform mat4 uCarInv; varying vec3 vW; varying float vA;
        void main(){ vec3 d = vW - cameraPosition;
          vec3 cl = (uCarInv * vec4(vW, 1.0)).xyz; if (abs(cl.x) < 1.2 && abs(cl.z) < 1.56 && cl.y > -0.2 && cl.y < 2.45) discard;   // (nothing falls inside the car, wherever you stand in it)
          vec3 e = d / vec3(${(sx * 0.5).toFixed(1)}, ${(sy * 0.5).toFixed(1)}, ${(sz * 0.5).toFixed(1)}); float l = length(d);
          float a = vA * ${alpha.toFixed(3)} * smoothstep(1.0, 0.25, length(e)) * smoothstep(0.2, 1.2, l) * mix(1.0, 0.4, smoothstep(0.45, 0.95, abs(d.y) / max(l, 1e-3)));   // (thinner straight overhead and straight down, where they all point at you)   // (gone before the edge of its box on every side: no flat cut overhead)
          gl_FragColor = vec4(vec3(0.66, 0.44, 0.44) * (1.0 + 2.2 * uFlash), a); }` });
    const m = new THREE.LineSegments(geo, mat); m.frustumCulled = false; m.renderOrder = 25; scene.add(m); parts.push(m);
  };
  streaks(9000, 60, 40, 60, 0.15, 0.033, 3);
  streaks(7000, 120, 72, 120, 0.08, 0.045, 4);
  const veils = [];
  const veil = (R, cols, alpha, seed) => {
    const freq = 1 / (R * 0.12);
    const mat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec3 vL, vW; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `uniform vec3 uCamVel; varying vec3 vL, vW;
        void main(){
          float a = atan(vL.z, vL.x), u = a / kTAU * ${cols.toFixed(1)} + vL.y * ${(0.22 * cols / (TAU * R)).toFixed(5)};   // leaning with the wind
          float ci = floor(u), cf = fract(u) - 0.5, h = hash1(ci * 1.37 + ${seed.toFixed(1)});
          float v = vW.y * ${freq.toFixed(5)} + uTime * ${(25 * freq).toFixed(3)} * (0.7 + 0.6 * h) + h * 31.0;
          float st = vnoise2(vec2(ci * 3.1, v)); st = st * st * st;
          float gust = 0.25 + 0.75 * vnoise(vec3(a * 2.5 + uTime * 0.17, vW.y * 0.012 - uTime * 0.5, ${seed.toFixed(1)}));
          float al = st * smoothstep(0.32, 0.06, abs(cf)) * gust * ${alpha.toFixed(3)} * smoothstep(130.0, 60.0, abs(vL.y)) * mix(1.0, ${(R < 100 ? 0.15 : 0.6).toFixed(2)}, smoothstep(2.0, 12.0, length(uCamVel)));   // (it goes along with you: under way, the near sheets give way to the drops)
          gl_FragColor = vec4((vec3(0.42, 0.28, 0.28) + hazeCol(normalize(vW - cameraPosition), vW) * 1.2) * al * (1.0 + 2.5 * uFlash), 1.0);
        }` });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 260, 72, 1, true), mat); m.frustumCulled = false; m.renderOrder = 22 - veils.length; scene.add(m); parts.push(m); veils.push(m);
  };
  veil(28, 900, 0.060, 1); veil(90, 1100, 0.055, 2); veil(260, 1300, 0.050, 3);
  // where the drops land
  const sn = 800, spos = new Float32Array(sn * 3), sa = new Float32Array(sn * 4), sr = mulberry32(12);
  for (let i = 0; i < sn; i++) sa.set([sr(), sr(), sr(), sr()], i * 4);
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3)); sgeo.setAttribute('aS', new THREE.BufferAttribute(sa, 4));
  const FLOOR = { value: new THREE.Vector4(0, 0, 0, ROOF_R - 1.2) };
  const splash = new THREE.Points(sgeo, new THREE.ShaderMaterial({ uniforms: { ...U, uFloor: FLOOR }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: COMMON_V + `uniform vec4 uFloor; attribute vec4 aS; varying float vA;
      void main(){
        float cyc = uTime * (3.0 + 3.0 * aS.w) + aS.z * 17.0, ci = floor(cyc), cf = fract(cyc);
        vec2 q = hash22(vec2(ci * 0.731, aS.z * 57.0) + aS.xy * 31.0) * 30.0;
        vec2 xz = mod(q - cameraPosition.xz + 15.0, 30.0) - 15.0 + cameraPosition.xz;
        float inside = uFloor.w > 0.0 ? step(length(xz - uFloor.xz), uFloor.w) : step(abs(xz.x - uFloor.x), 5.8) * step(abs(xz.y - uFloor.z), 5.6);
        vec4 mv = viewMatrix * vec4(xz.x, uFloor.y + 0.03 + cf * 0.10, xz.y, 1.0);
        gl_PointSize = clamp(90.0 / max(-mv.z, 0.1), 1.0, 3.5) * (1.0 - 0.5 * cf);
        vA = (1.0 - cf) * inside * smoothstep(15.0, 9.0, length(xz - cameraPosition.xz));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uFlash; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5);
      gl_FragColor = vec4(vec3(0.62, 0.42, 0.42) * (1.0 + 4.0 * uFlash) * vA * smoothstep(0.5, 0.15, d) * 0.42, 1.0); }` }));
  splash.frustumCulled = false; splash.renderOrder = 24; scene.add(splash); parts.push(splash);
  return { parts,
    tick(phase) {
      const shut = phase === 'lift' && HATCH.open < 0.02;             // (no rain in the shaft until the hatch lets it in)
      for (const p of parts) p.visible = !shut;
      for (const v of veils) v.position.copy(camera.position);
      splash.visible = !shut && (phase === 'roof' || phase === 'deck' || phase === 'lift');
      if (phase === 'deck') FLOOR.value.set(0, DECK_Y, (DOOR_Z + CAR_B.z - 1.6) / 2, -1); else FLOOR.value.set(0, 0, 0, ROOF_R - 1.2);
    } };
})();

/* ---------------- the big machines overhead ---------------- */
// Three long black hulls, lamps along their bellies, each with a light it sweeps about under itself. Two go round the edge of what you
// can see. The third waits off to the left of the line, and when the car is under way it comes across, right over you.
const SHIPS = [];
{
  const hull = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.45, metalness: 0.75 });
  const cg = new THREE.ConeGeometry(1, 1, 20, 1, true); cg.translate(0, -0.5, 0);   // from its point, down
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); scene.add(g);
    box(124, 11, 24, hull, 0, 0, 0, g); box(72, 7, 15, hull, -10, 9, 0, g); box(30, 5, 34, hull, -34, -1, 0, g); box(20, 17, 3, hull, -54, 13, 0, g);
    for (const z of [-8, 8]) box(3, 3.4, 5, MAT.cold, -62.6, 0.5, z, g);                 // what pushes it
    for (let k = 0; k < 6; k++) box(1.2, 0.5, 1.2, MAT.red, -50 + k * 20, -5.9, k % 2 ? 9 : -9, g);
    box(2.2, 1.2, 9, MAT.cold, 62.2, 0, 0, g);
    const lamp = box(1.6, 1.6, 1.6, MAT.red, 10, 13.4, 0, g);
    const beam = new THREE.Mesh(cg, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec3 vN, vV, vW; varying float vT; void main(){ vT = -position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: COMMON + `varying vec3 vN, vV, vW; varying float vT;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.7), k = 1.0 - vT; gl_FragColor = vec4(vec3(0.70, 0.80, 1.0) * f * k * 0.22 * (1.0 - 0.5 * fogAmount(vW)), 1.0); }` }));
    beam.position.set(28, -5.5, 0); beam.scale.set(60, 330, 60); beam.renderOrder = 15; beam.frustumCulled = false; g.add(beam);
    SHIPS.push({ g, beam, lamp, a: i * 2.3, rad: i === 1 ? 1900 : 2500, y: i === 1 ? 800 : 880, w: i === 1 ? 0.012 : -0.009, ph: i * 1.7 });
  }
}

/* ---------------- the wet: the mirror, the roof, the glass, the air on everything ---------------- */
// Six pictures of everything round one point, taken again and again: the wet roof looks into them for what it reflects (taken from as
// far under the roof as your eyes are over it, which is exactly where a mirror lying there would show the world from), and in the car
// each drop on the glass is a small lens with the whole city upside down in it. The first set is also softened once and given to every
// steel thing, so that it shines a little red.
// two of them: one is looked into while the next is being taken, one side a frame (see ENV)
const cubeRT = () => new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
const CUBE_RT = cubeRT(), CUBE_RT2 = cubeRT();
const cubeCam = new THREE.CubeCamera(0.3, 40000, CUBE_RT);
U.uEnv.value = CUBE_RT.texture;   // (the blood far below looks into them too: so the ground is never drawn into them)
const pmrem = new THREE.PMREMGenerator(renderer);

// the air, on three's own materials too (steel, concrete, the machines' legs far below): the same haze as everything else
const STD = [];
function fogify(m) {
  m.onBeforeCompile = (sh) => {
    for (const k of ['uTime', 'uFlash', 'uPulse', 'uRing', 'uRingA', 'uInCar', 'uSpire']) sh.uniforms[k] = U[k];
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, transpose(mat3(viewMatrix)) * (-vViewPosition) + cameraPosition);');
  };
  m.needsUpdate = true; STD.push(m);
}

// the roof: plates of something dark with seams between them, water standing in the low places, rings where the drops land
const ROOF_SLAB = scene.getObjectByName('roofSlab');
ROOF_SLAB.material = new THREE.ShaderMaterial({ uniforms: { ...U,
  uLamp: { value: [new THREE.Vector4(26, 17.5, 14, 1.0), new THREE.Vector4(0, 4.2, -44, 1.0), new THREE.Vector4(LIFT.x + 1.3, 2.4, LIFT.z + 1.3, 0.16)] } }, fog: false,
  vertexShader: VW,
  fragmentShader: COMMON + `uniform samplerCube uEnv; uniform vec4 uLamp[3]; varying vec3 vW;
  vec2 rings(vec2 p, float t){
    vec2 acc = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      float fk = float(k); vec2 q = p * (1.3 + fk * 0.9) + fk * 17.3; vec2 id = floor(q), f = fract(q);
      float h = hash2(id + fk * 5.0), tt = t * (0.9 + 0.5 * h) + h * 7.0, ci = floor(tt), cf = fract(tt);
      vec2 d = f - (0.2 + 0.6 * hash22(id + ci * 3.7 + fk)); float r = length(d) + 1e-4, rad = cf * 0.36;
      acc += d / r * sin((r - rad) * 90.0) * smoothstep(0.055, 0.0, abs(r - rad)) * (1.0 - cf);
    }
    return acc;
  }
  void main(){
    vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
    vec2 pl = abs(fract(p / 3.6) - 0.5) * 3.6; float seam = smoothstep(0.06, 0.02, min(pl.x, pl.y));
    float wear = vnoise(vec3(p * 0.7, 2.0)) * 0.6 + vnoise(vec3(p * 3.1, 5.0)) * 0.4;
    vec3 alb = vec3(0.040, 0.037, 0.038) * (0.65 + 0.7 * wear) * (1.0 - 0.6 * seam);
    // paint: a red line round the lift's hatch, two pale ones from it to the cable car, one round the edge
    float worn = smoothstep(0.25, 0.6, wear);
    float lift = ln(length(p - vec2(${LIFT.x.toFixed(1)}, ${LIFT.z.toFixed(1)})) - 4.6, 0.11);
    alb = mix(alb, vec3(0.34, 0.035, 0.028), lift * 0.85 * worn);
    float way = ln(abs(p.x) - 1.5, 0.07) * step(p.y, 6.6) * step(-38.4, p.y) * step(0.35, fract(p.y / 2.4));
    alb = mix(alb, vec3(0.24, 0.22, 0.17), way * 0.8 * worn);
    alb = mix(alb, vec3(0.34, 0.035, 0.028), ln(length(p) - 37.4, 0.12) * 0.8 * worn);
    float low = vnoise(vec3(p * 0.13, 9.0)) * 0.62 + vnoise(vec3(p * 0.37, 4.0)) * 0.38 + seam * 0.07;
    float pud = smoothstep(0.50, 0.60, low);
    vec2 dn = rings(p, uTime) * (0.04 + 0.20 * pud) * smoothstep(45.0, 6.0, dist);
    dn += (vec2(vnoise(vec3(p * 11.0, 1.0)), vnoise(vec3(p * 11.0, 7.0))) - 0.5) * 0.11 * (1.0 - pud);
    dn += (vec2(vnoise(vec3(p * 2.3 + uTime * 0.8, uTime * 0.6)), vnoise(vec3(p * 2.3 - uTime * 0.7, uTime * 0.5 + 9.0))) - 0.5) * 0.03 * pud;
    vec3 N = normalize(vec3(dn.x, 1.0, dn.y));
    vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.003; R = normalize(R);
    float fres = mix(0.03, 0.06, pud) + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 env = textureCube(uEnv, R, mix(4.0, 0.0, pud)).rgb;
    vec3 lit = vec3(0.045, 0.030, 0.034), glint = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      vec3 L = uLamp[i].xyz - vW; float d2 = dot(L, L); L /= sqrt(d2);
      float I = uLamp[i].w * 260.0 / (d2 + 30.0);
      lit += vec3(1.0, 0.80, 0.58) * I * max(dot(N, L), 0.0);
      glint += vec3(1.0, 0.82, 0.62) * I * pow(max(dot(R, L), 0.0), mix(50.0, 700.0, pud)) * mix(1.5, 9.0, pud);
    }
    vec3 c = alb * lit + (env * mix(0.50, 1.0, pud) + glint) * fres;
    gl_FragColor = vec4(haze(c, vW), 1.0);
  }` });

// the car's glass: rain on it
const GLASS = [];
{
  const mk = (seed) => new THREE.ShaderMaterial({ uniforms: { ...U, uSeed: { value: seed } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec2 vP; varying vec3 vW, vT, vB; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vT = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0)); vB = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + `uniform samplerCube uEnv; uniform float uSeed; varying vec2 vP; varying vec3 vW, vT, vB;
    void main(){
      vec2 p = vP + uSeed * 3.71; float t = uTime; vec2 nrm = vec2(0.0); float m = 0.0;
      // small drops that sit where they landed until they are gone, and others land
      for (int k = 0; k < 2; k++) {
        float fk = float(k), s = 0.022 + 0.014 * fk; vec2 g = p / s + fk * 9.7, id = floor(g), f = fract(g);
        float h = hash2(id + uSeed), cyc = h * 7.0 + t * (0.05 + 0.09 * hash2(id + 3.3)), life = fract(cyc);
        vec2 d = (f - (0.28 + 0.44 * hash22(id + floor(cyc) * 1.7))) / (0.10 + 0.17 * hash2(id + 8.1)); float l = length(d);
        float mk = smoothstep(1.0, 0.72, l) * step(0.80, h) * smoothstep(0.0, 0.03, life) * smoothstep(1.0, 0.75, life);
        nrm += d * mk; m = max(m, mk);
      }
      // and the ones heavy enough to run: down the pane in fits, a thin wet line behind each
      float cx = p.x / 0.075, ci = floor(cx), h = hash1(ci * 1.37 + uSeed * 13.0);
      float yy = p.y / 0.55 + t * (0.10 + 0.42 * h) * (0.6 + 0.4 * sin(t * (0.7 + h) + h * 40.0)) + t * 0.12 + h * 10.0, yi = floor(yy), yf = fract(yy);
      float on = step(0.80, hash1(ci * 1.7 + yi * 5.1 + uSeed));
      vec2 dd = vec2((fract(cx) - 0.5 - (hash1(ci * 7.1 + yi * 3.3) - 0.5) * 0.5 - sin(yy * 9.0 + h * 6.0) * 0.07) * 0.075, (yf - 0.22) * 0.55);
      vec2 hd = dd / vec2(0.011, 0.015); float hl = length(hd), head = smoothstep(1.0, 0.7, hl) * on;
      float trail = smoothstep(0.0035, 0.0008, abs(dd.x)) * smoothstep(0.0, 0.03, dd.y) * smoothstep(0.34, 0.03, dd.y) * on;
      nrm += hd * head + vec2(dd.x / 0.0035, 0.0) * trail * 0.6; m = max(m, max(head, trail * 0.55));
      vec3 V = normalize(vW - cameraPosition);
      vec3 rd = normalize(V - (vT * nrm.x + vB * nrm.y) * 0.55);
      float nl = min(length(nrm), 1.0), rim = smoothstep(0.55, 1.0, nl);
      vec3 c = textureCube(uEnv, rd, 0.5 + 2.5 * (1.0 - m)).rgb * (1.25 - 0.3 * rim * m);
      c += (vec3(1.0, 0.92, 0.85) * 0.10 + textureCube(uEnv, vec3(V.x, 0.25, V.z), 5.0).rgb * 1.5) * m * smoothstep(0.42, 0.0, length(nrm - vec2(-0.3, -0.5)));
      float smear = vnoise(vec3(p.x * 70.0, p.y * 7.0 + t * 0.7, uSeed));
      gl_FragColor = vec4(c, clamp(m * 0.80 + 0.03 + 0.04 * smear * smear, 0.0, 1.0));
    }` });
  CAR.traverse((o) => { if (o.isMesh && o.material === MAT.glass) { o.material = mk(GLASS.length * 1.37 + 0.5); o.renderOrder = 30; GLASS.push(o); } });
}

scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m.isMeshStandardMaterial && !STD.includes(m)) fogify(m); });

// what is under the roof's surface (the shaft, the floors of the lift and of the station): not for the mirror
const UNDER = [ROOF_SLAB];
{
  const bb = new THREE.Box3(), c = new V3();
  scene.updateMatrixWorld(true);
  for (const o of scene.children) if (o.isMesh && !o.isInstancedMesh && !FAR.includes(o) && o !== ROOF_SLAB && o.geometry && [].concat(o.material)[0].isMeshStandardMaterial) {
    o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bb.getCenter(c);
    if (bb.max.y <= 0.03 && bb.min.y > -400 && Math.hypot(c.x, c.z) < 60) UNDER.push(o);
  }
  for (const o of LIFTG.children) if (o.isMesh) { o.geometry.computeBoundingBox(); if (o.position.y + o.geometry.boundingBox.max.y <= 0.03) UNDER.push(o); }
}

// the first set: only the scenery, from just over the roof (and behind it, every shader of the scenery is built)
{
  const vis = scene.children.map((o) => o.visible);
  scene.children.forEach((o) => { o.visible = FAR.includes(o) && o !== ground && o !== GROWN.veins; });
  cubeCam.position.set(0, 6, -10); sky.position.copy(cubeCam.position); cubeCam.update(renderer, scene);
  renderer.setRenderTarget(CUBE_RT2, 3); renderer.render(scene, cubeCam.children[3]); renderer.setRenderTarget(null);   // (the side straight down, which the mirror's sets leave out)
  scene.children.forEach((o, i) => { o.visible = vis[i]; });
}
const ENV_RT = pmrem.fromCubemap(CUBE_RT.texture);
scene.environment = ENV_RT.texture;

const ENV = (() => {
  const prevCam = new V3(), tv = new V3(), UPV = new V3(0, 1, 0), hidden = [];
  let frameNo = 0, envK = -1, prevFlash = 0, first = true, shipSnd = false;
  const LOW = [ground, MIST[0], MIST[1], MIST[2]], SIDES_UP = [0, 1, 4, 5, 2], SIDES = [0, 1, 2, 3, 4, 5];
  const set = { i: 0, key: '', pos: new V3(), flash: 0, bolt: 0, rt: CUBE_RT2, shown: CUBE_RT };   // the set of pictures being taken
  // mirror: for the roof. A mirror lying flat only ever shows what is above it, so the picture straight down is not taken, and
  // nothing that lies wholly under the roof (the ground, the mist) is drawn into the others.
  // One side a time, so that every frame costs about the same (a whole set in one frame made that frame three times as long as the next):
  // all from the place, and in the light, of its first side, and shown once it is whole.
  function shoot(pos, alsoHide, mirror) {
    const sides = mirror ? SIDES_UP : SIDES, key = (mirror ? 'm' : 's') + (alsoHide ? alsoHide.length : 0);
    if (set.key !== key) { set.key = key; set.i = 0; }
    if (set.i === 0) { set.pos.copy(pos); set.flash = U.uFlash.value; set.bolt = U.uBolt.value; }
    hidden.length = 0;
    const hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } };
    UNDER.forEach(hide); RAIN.parts.forEach(hide); GLASS.forEach(hide); hide(ground); hide(GROWN.veins);   // (the ground looks into these pictures itself: it must not be in them; and with no ground, no vessels)
    if (alsoHide) alsoHide.forEach(hide);
    if (mirror) LOW.forEach(hide);
    cubeCam.position.copy(set.pos); sky.position.copy(set.pos);
    cubeCam.updateMatrixWorld(true);
    const rt0 = renderer.getRenderTarget(), flash = U.uFlash.value, bolt = U.uBolt.value, f = sides[set.i], last = set.i === sides.length - 1;
    U.uFlash.value = set.flash; U.uBolt.value = set.bolt; set.rt.texture.generateMipmaps = last;
    renderer.setRenderTarget(set.rt, f); renderer.render(scene, cubeCam.children[f]); renderer.setRenderTarget(rt0);
    U.uFlash.value = flash; U.uBolt.value = bolt;
    for (const o of hidden) o.visible = true;
    if (last) { const rt = set.shown; set.shown = set.rt; set.rt = rt; U.uEnv.value = set.shown.texture; set.i = 0; } else set.i++;
  }
  return {
    // things that go on by themselves
    tick(dt, time) {
      const rv = U.uRainVel.value, w = U.uWind.value;
      rv.set(5.5 + 3.2 * Math.sin(time * 0.23) + 1.6 * Math.sin(time * 0.71 + 1), -25 - 2 * Math.sin(time * 0.31), 2.2 + 2.2 * Math.sin(time * 0.17 + 2));
      w.addScaledVector(rv, dt); w.set(w.x % 3600, w.y % 3600, w.z % 3600);
      for (const h of HOLO) h.m.rotation.y += h.w * dt;
      for (const b of BEAMS) { const az = b.az + Math.sin(time * b.w + b.ph) * 1.3, tl = b.tilt + 0.2 * Math.sin(time * b.w * 1.7 + b.ph * 2);
        b.m.quaternion.setFromUnitVectors(UPV, tv.set(Math.sin(tl) * Math.cos(az), Math.cos(tl), Math.sin(tl) * Math.sin(az))); }
      for (const s of SPIN) s.ring.rotation.y += s.w * dt;
      const f = U.uFlash.value; if (f > 0.3 && prevFlash <= 0.3) BOLTS.fire(); prevFlash = f;
      U.uBolt.value = f > 0.3 ? f : U.uBolt.value * Math.exp(-dt * 16);
      SHIPS.forEach((s, i) => {
        if (i === 0) {   // the one that comes over the car
          const k = S.phase === 'ride' ? smooth(0.13, 0.46, S.rideS) : S.phase === 'deck' ? 1 : 0;
          s.g.position.set(-620 + 1300 * k, 24 + Math.sin(time * 0.4) * 1.5, -470 - 40 * k); s.g.rotation.set(Math.sin(time * 0.31) * 0.02, 0.03, 0);
          if (k > 0.2 && !shipSnd) { shipSnd = true; tone(0.20, 9, 47, 39, 'sawtooth'); tone(0.12, 9, 71, 58, 'sine', 0.4); burst(0.16, 8, 'lowpass', 120, 0.7, 0.2); }
        } else { const a = s.a + time * s.w; s.g.position.set(Math.cos(a) * s.rad, s.y, -750 + Math.sin(a) * s.rad); s.g.rotation.y = -a - Math.sign(s.w) * Math.PI / 2; }
        s.beam.rotation.set(0.5 * Math.sin(time * 0.37 + s.ph), 0, 0.6 * Math.sin(time * 0.23 + s.ph * 2));
        s.lamp.visible = (time * 1.1 + s.ph) % 1 < 0.5;
      });
    },
    // just before each picture is drawn
    pre(dt, time, loading, pz) {
      const cv = U.uCamVel.value;
      if (first) { prevCam.copy(camera.position); first = false; }
      tv.copy(camera.position).sub(prevCam).divideScalar(Math.max(dt, 1e-3)); if (tv.length() > 60 || dt <= 0) tv.set(0, 0, 0);
      cv.lerp(tv, 1 - Math.exp(-dt * 6)); prevCam.copy(camera.position);
      RAIN.tick(S.phase); LENS.uniforms.uT.value = time;
      // the steel takes the outside's light only once the hatch is open
      const k = S.phase === 'lift' ? HATCH.open : 1; if (k !== envK) { envK = k; for (const m of STD) m.envMapIntensity = 0.35 * k; }
      frameNo++;
      const slow = Q.scale < 0.8 ? 2 : 1;
      if (S.phase === 'lift' || S.phase === 'roof') {
        if (camera.position.y > -3 && frameNo % slow === 0) {
          const liftDown = LIFTG.position.y < -0.05;
          shoot(tv.set(camera.position.x, -Math.max(camera.position.y, 0.25), camera.position.z), liftDown ? [LIFTG] : null, true);
        }
      } else if (frameNo % ((S.phase === 'ride' ? 1 : 2) * slow) === 0) {
        shoot(camera.position, [CAR]);
      }
      // slow frames: a smaller picture
      if (Q.lock || loading || pz) { Q.acc = Q.n = 0; Q.cool = Math.max(Q.cool, 1.5); }
      else if ((Q.cool -= dt) <= 0) { Q.acc += dt; Q.n++;
        if (Q.n >= 60) { const ms = Q.acc / Q.n * 1000; Q.acc = Q.n = 0;
          if (ms > 33 && Q.scale > 0.56) { Q.scale = Math.max(0.55, Q.scale * 0.85); resize(); Q.cool = 1.5; }
          else if (ms < 12 && Q.scale < 1) { Q.scale = Math.min(1, Q.scale * 1.1); resize(); Q.cool = 3; } } }
    } };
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
    const t = Math.max(S.at, AC.currentTime), R = 5.5 + Math.random() * 1.5, Hd = 4 + Math.random() * 4, F = 8 + Math.random() * 3, lo = 140 * S.det, hi = (395 + Math.random() * 30) * S.det;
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
  .tt-dot{display:none!important;position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,255,255,.55);pointer-events:none;z-index:6}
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
const pages = () => [
  { book: 'towertop/spire' },
  { book: 'towertop/car' },
  { book: 'towertop/door' },
];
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
  if (hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (false && Math.floor(b0 / 0.72) !== Math.floor(P.bob / 0.72)) burst(0.05 + hs * 0.012, 0.14, 'lowpass', 900 + Math.random() * 400, 0.8); }
}

/* ---------------- the story of this page ---------------- */
// lift: up the shaft (the clock waits for the loading screen) / roof: walk about; walk into the car and it goes / ride / deck: the door / gone
const S = { phase: 'lift', t: 0, clock: 0, ride: 0, rideS: 0, door: -1, objT: 0, titled: false, pyl: 0, head: null, roll: 0 };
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
  if (!pz) { pulseTick(dt, time); WALKERS.tick(dt, time); ORBIT.tick(time); ENV.tick(dt, time); }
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
    const sp = Math.abs(run01(S.t + 0.05, LIFT.T, 3, 6) - k) / 0.05 * -LIFT.from / 150;   // how fast, 0..1-ish (by the metre: the motor sounds the same however long the shaft)
    if (AC) { setG(SND.rumble, 0.6 * clamp(sp * 6, 0, 1), dt); setG(SND.motor, 0.09 * clamp(sp * 6, 0, 1), dt); SND.motorO.frequency.value = 30 + 25 * clamp(sp * 6, 0, 1); }
    const lev = Math.floor(LIFTG.position.y / 6); if (S.lev !== undefined && lev !== S.lev) burst(0.08, 0.2, 'bandpass', 1600, 2);
    S.lev = lev;
    if (S.t >= LIFT.T && !S.stopped) { S.stopped = true; clunk(1.2); }
    if (S.t > LIFT.T + 0.6) { GATE.position.y = 2.4 * smooth(LIFT.T + 0.6, LIFT.T + 2.4, S.t); if (!S.gateSnd) { S.gateSnd = true; burst(0.2, 1.6, 'bandpass', 900, 1.5); } }
    if (S.t > LIFT.T + 2.4) { S.phase = 'roof'; S.t = 0; lampLift.intensity = 9; }
  } else if (S.phase === 'roof') {
    if (!pz && !loading) step(dt);
    if (!S.titled && S.t > 1.2) { S.titled = true; TITLE.style.opacity = '1'; setTimeout(() => { TITLE.style.opacity = '0'; }, 6500); }
    if (S.t > 9 && !S.obj) { S.obj = true; OBJ('Take the cable car'); }
    // in the car for a moment, and it goes
    const inside = Math.abs(P.pos.x) < 0.9 && P.pos.z < CAR_A.z + 1.3 && P.pos.z > CAR_A.z - 1.4;
    S.inside = inside ? (S.inside || 0) + (pz ? 0 : dt) : 0;
    if (S.inside > 0.8) { S.phase = 'ride'; S.t = 0; S.ride = 0; S.off = new V3(clamp(P.pos.x, -0.6, 0.6), 0, clamp(P.pos.z - CAR_A.z, -0.9, 0.9)); if (S.obj) OBJ('done'); clunk(0.6); }
  }
  if (S.phase === 'ride') {
    inCar = true;
    if (!S.off) S.off = new V3(0, 0, 0);
    const shut = smooth(0, 1.4, S.t); doorsSet(DOORS.rear, 1 - shut); if (S.t < 0.05 && !S.doorSnd) { S.doorSnd = true; burst(0.15, 1.2, 'bandpass', 1200, 1); }
    const rt = Math.max(0, S.t - 2.2); S.rideS = run01(rt, RIDE_T, 7, 9);
    carFloor(S.rideS, carPos);
    while (S.pyl < PYLONS.length && S.rideS >= PYLONS[S.pyl].s) { if (S.rideS - PYLONS[S.pyl].s < 0.01) { clunk(0.9); burst(0.3, 0.9, 'bandpass', 600, 1.2, 0.05); S.jolt = 1; } S.pyl++; }
    S.jolt = (S.jolt || 0) * Math.exp(-dt * 2.5);
    const spd = (run01(rt + 0.1, RIDE_T, 7, 9) - S.rideS) * 10 * LINE_LEN, v = spd / 1000;   // (metres a second; v: a rough figure for the hum)
    const head = lineHead(S.rideS); if (S.head === null) S.head = head;
    let dh = head - S.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); S.head = head; P.yaw += dh;   // (you turn with the car)
    S.roll += (clamp(-(dh / Math.max(dt, 1e-3)) * spd * 0.012, -0.07, 0.07) - S.roll) * Math.min(1, dt * 1.5);   // (leaning out of the bends, on its hanger)
    CAR.rotation.order = 'YXZ';
    CAR.rotation.set(Math.sin(time * 0.7) * 0.012 + S.jolt * 0.04 * Math.sin(time * 9), head, S.roll + Math.sin(time * 0.45) * 0.018 + S.jolt * 0.03 * Math.sin(time * 7));
    if (rt >= RIDE_T) { const o = smooth(RIDE_T + 2.2 + 0.4, RIDE_T + 2.2 + 1.8, S.t); doorsSet(DOORS.front, o); if (!S.arrSnd) { S.arrSnd = true; clunk(1); setTimeout(() => burst(0.15, 1.2, 'bandpass', 1200, 1), 400); } if (o >= 1) { S.phase = 'deck'; S.t = 0; TITLE2.style.opacity = '1'; setTimeout(() => { TITLE2.style.opacity = '0'; }, 5000); } }
    if (AC) { setG(SND.hum, 0.02 + 0.05 * clamp(v * 30, 0, 1), dt); }
    if (S.phase === 'ride') { CAR.position.copy(carPos).add(PIN).sub(PIN2.copy(PIN).applyEuler(CAR.rotation)); CAR.updateMatrixWorld(true); tmpV.copy(S.off); CAR.localToWorld(tmpV); P.pos.copy(tmpV); }
  } else if (S.phase !== 'deck') {
    CAR.position.copy(CAR_A); CAR.rotation.set(0, 0, 0); S.head = null; S.pyl = 0;
    if (S.phase !== 'ride') doorsSet(DOORS.rear, 1);
  }
  if (S.phase === 'deck') {
    CAR.position.copy(CAR_B); CAR.rotation.set(0, 0, 0);
    if (S.door < 0) { if (!pz) step(dt); const nd = nearDoor(); HINT.style.opacity = nd ? '1' : '0'; if (S.t > 30 && !S.obj2) { S.obj2 = true; OBJ('Open the door'); } }
    else {
      if (!pz) S.door += dt; const k = smooth(0.4, 2.6, S.door); DOOR.seam.visible = S.door > 0.1;
      for (const d of DOOR.leaves) d.leaf.position.x = d.x0 + d.sx * 0.5 * k;
      lampDeck.intensity = 22 + 120 * k;
      if (S.door > 2.4) goSpire();
    }
  }
  for (const st of STRAPS) { const ph = st.userData.ph; st.rotation.x = -CAR.rotation.x * 0.9 + Math.sin(time * 1.3 + ph) * 0.02; st.rotation.z = -CAR.rotation.z * 0.9 + Math.sin(time * 1.7 + ph) * (inCar ? 0.035 : 0.01); }   // (hanging plumb, swinging a little)
  U.uInCar.value = inCar ? 1 : 0; CAR.updateMatrixWorld(); U.uCarInv.value.copy(CAR.matrixWorld).invert();
  lampCar.position.copy(CAR.position).add(tmpV.set(0, 1.45, 0)); lampCar.intensity = S.phase === 'roof' ? 4.5 : S.phase === 'ride' ? lerp(4.5, 2.4, smooth(0, 3, S.t)) : inCar || S.phase === 'deck' ? 2.4 : 0;   // (brighter while it waits for you)

  // sound: rain and wind everywhere outside, muffled in the shaft and in the car
  if (AC) {
    const outside = S.phase === 'lift' ? smooth(-25, -2, LIFTG.position.y) * HATCH.open : 1, muff = S.phase === 'lift' ? 1 - outside : inCar ? 1 : 0;
    setG(SND.rain, 0.03 + 0.19 * outside * (1 - 0.55 * muff), dt); SND.rainF.frequency.value = muff > 0.5 ? 1400 : 6000;
    setG(SND.roar, 0.05 + 0.16 * outside, dt); setG(SND.wind, (0.04 + 0.22 * outside) * (inCar ? 0.6 : 1), dt);
    if (S.phase !== 'lift') { setG(SND.rumble, 0, dt); setG(SND.motor, 0, dt); }
    if (!inCar) setG(SND.hum, 0, dt);
  }

  // the camera: your eyes
  camera.position.set(P.pos.x, P.pos.y + EYE + (S.phase === 'roof' || S.phase === 'deck' ? Math.sin(P.bob * Math.PI / 0.72 * 2) * 0.025 : 0), P.pos.z);
  camera.rotation.set(P.pitch + (inCar ? CAR.rotation.x : 0), P.yaw, inCar ? CAR.rotation.z * 0.6 : 0);
  ENV.pre(pz ? 0 : dt, time, loading, pz);
  sky.position.copy(camera.position);
  flashLight.position.copy(camera.position).add(tmpV.set(0, 200, -400)); flashLight.target.position.copy(camera.position);
  composer.render();
}
requestAnimationFrame(frame);
// a handle for testing from the console
// Before the loading screen goes: the roof, the city and the cable car are built on the graphics card, and drawn once into a picture of
// one pixel, so that opening the hatch does not stand still. Never waited for longer than twelve seconds.
{
  const drawAll = () => {
    const was = [], rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), t0 = renderer.getRenderTarget();
    scene.traverse((o) => { if (!o.isLight) { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } });
    try { renderer.setRenderTarget(rt); renderer.render(scene, camera); } catch (e) { /* built when first seen, as before */ }
    renderer.setRenderTarget(t0); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } rt.dispose();
  };
  const warm = warmShaders(renderer, scene, camera).then(drawAll).catch(() => {});
  if (window.SCF_LOADING) window.SCF_LOADING.hold(Promise.race([warm, new Promise((r) => setTimeout(r, 12000))]));
}
window.__top = { S, P, U, Q, camera, scene, CAR, LIFTG, LINE, PYLONS, lineHead, jump, PULSE, WALKERS, TOWERS, BLOCKS, SIGNS, SHIPS, GROWN, ENV, renderer, goSpire, skip(sec) { S.t += sec; } };
