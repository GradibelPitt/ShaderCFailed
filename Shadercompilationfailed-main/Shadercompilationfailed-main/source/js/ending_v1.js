// The Dawn ending (ending.html): after THE KERNEL dies with all three breaches open (js/endingroute.js sends you here).
// You open your eyes in the chair in the Spire's control room, first person. The screen says KERNEL: NO PROCESS. Out of the window the
// towers' little lights go out a column at a time, the sky stops flashing, and for the first time there is colour on the horizon.
// Your head turns to the racks: the Dr. Lin robots' single eyes go dark one by one. You get up and walk to the glass.
// If you once told the stair void "yes, I want to stay" (save key stayAnswer), your face shows in the glass, smiling. If "no", only the dawn.
// Then black, the game's name, and the achievement "Woke up". No words are spoken; nothing is explained.
// Test: ending.html?stay=yes / ?stay=no (overrides the save), ?t=30 (start the clock at 30 s).
import * as THREE from 'three';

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

/* ---------------- renderer ---------------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 6000); camera.rotation.order = 'YXZ';
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------------- the measures ---------------- */
const GZ = -7;          // the window wall (glass at z = GZ)
const RXL = -9, RXR = 9, RH = 7.5, RZB = 6;
const SEAT = new V3(0, 1.15, 0), STAND = 1.62;
const ALT = 260;        // how high the control room is above the ground outside

/* ---------------- the room ---------------- */
const std = (o) => new THREE.MeshStandardMaterial(o);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function bx(x0, x1, y0, y1, z0, z1, mat, parent = scene) {
  const m = new THREE.Mesh(boxGeo, mat); m.scale.set(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); parent.add(m); return m;
}
function cTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.userData.g = g; return t; }

const M = {
  wall: std({ color: 0x23272d, roughness: 0.85, metalness: 0.1 }),
  floor: std({ color: 0x15171b, roughness: 0.55, metalness: 0.2 }),
  ceil: std({ color: 0x1b1e23, roughness: 0.9 }),
  frame: std({ color: 0x0e1013, roughness: 0.5, metalness: 0.6 }),
  desk: std({ color: 0x2a2e35, roughness: 0.6, metalness: 0.3 }),
  cube: std({ color: 0x050506, roughness: 0.18, metalness: 0.85 }),
  white: std({ color: 0xe4e7ea, roughness: 0.45, metalness: 0.05 }),
  visor: std({ color: 0x0b0d10, roughness: 0.15, metalness: 0.6 }),
  rail: std({ color: 0x3a3f47, roughness: 0.4, metalness: 0.8 }),
  pink: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.35, 0.9) }),
};
bx(RXL, RXR, -0.2, 0, GZ - 0.5, RZB, M.floor);
bx(RXL, RXR, RH, RH + 0.3, GZ - 0.5, RZB, M.ceil);
bx(RXL - 0.3, RXL, 0, RH, GZ - 0.5, RZB, M.wall);
bx(RXR, RXR + 0.3, 0, RH, GZ - 0.5, RZB, M.wall);
bx(RXL, RXR, 0, RH, RZB, RZB + 0.3, M.wall);
// the window wall: a sill, a header and mullions; the glass is one sheet
bx(RXL, RXR, 0, 0.55, GZ - 0.3, GZ + 0.15, M.frame);
bx(RXL, RXR, 6.7, RH, GZ - 0.3, GZ + 0.15, M.frame);
for (let i = 0; i <= 6; i++) { const x = RXL + i * (RXR - RXL) / 6; bx(x - 0.07, x + 0.07, 0.55, 6.7, GZ - 0.2, GZ + 0.1, M.frame); }
const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.045, depthWrite: false });
{ const g = new THREE.Mesh(new THREE.PlaneGeometry(RXR - RXL, 6.15), glassMat); g.position.set(0, 3.625, GZ); g.renderOrder = 5; scene.add(g); }
// a strip of ceiling light, nearly off
const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.27, 0.3) });
for (const x of [-4.5, 0, 4.5]) bx(x - 0.04, x + 0.04, RH - 0.02, RH, GZ + 1, RZB - 1, strip);

// the desk and the screen in front of the chair
bx(-1.1, 1.1, 0.72, 0.78, -1.45, -0.75, M.desk);
bx(-1.05, -0.95, 0, 0.72, -1.4, -0.8, M.desk); bx(0.95, 1.05, 0, 0.72, -1.4, -0.8, M.desk);
const scr = { w: 1024, h: 600 };
const scrTex = cTex(scr.w, scr.h, () => {});
const scrMat = new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false });
const screen = new THREE.Group(); screen.position.set(0, 1.0, -1.18); screen.rotation.x = -0.12; scene.add(screen);
bx(-0.47, 0.47, -0.3, 0.3, -0.04, 0, M.frame, screen);
{ const s = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.515), scrMat); s.position.z = 0.002; screen.add(s); }
bx(-0.03, 0.03, -0.42, -0.3, -0.05, -0.02, M.frame, screen);
const scrLight = new THREE.PointLight(0x9ff0c8, 1.2, 4, 2); scrLight.position.set(0, 1.0, -0.9); scene.add(scrLight);
let scrShown = '';
function drawScreen(text, cursorOn, k) {
  const key = text + (cursorOn ? '_' : '') + k.toFixed(2); if (key === scrShown) return; scrShown = key;
  const g = scrTex.userData.g, w = scr.w, h = scr.h;
  g.fillStyle = '#020604'; g.fillRect(0, 0, w, h);
  g.globalAlpha = k;
  g.fillStyle = 'rgba(120,255,190,.06)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  g.font = '600 26px ui-monospace,Consolas,monospace'; g.fillStyle = '#2f6a52';
  g.fillText('LUCID CARE  /  ROOT', 40, 60); g.fillText('S-0417', w - 150, 60);
  g.fillRect(40, 78, w - 80, 2);
  g.font = '600 64px ui-monospace,Consolas,monospace'; g.fillStyle = '#9ff7cf';
  g.fillText(text + (cursorOn ? '█' : ''), 40, h / 2 + 22);
  g.globalAlpha = 1; scrTex.needsUpdate = true;
}

// the chair: two armrests at the bottom of your view, pink as the pods
const pinkStrip = [];
for (const s of [-1, 1]) {
  bx(s * 0.34 - 0.05, s * 0.34 + 0.05, 0.68, 0.74, -0.45, 0.25, M.frame);
  const st = bx(s * 0.34 + s * 0.05, s * 0.34 + s * 0.056, 0.69, 0.73, -0.43, 0.2, M.pink); pinkStrip.push(st);
}
const chairLight = new THREE.PointLight(0xff4fb0, 1.5, 3, 2); chairLight.position.set(0, 0.9, 0.1); scene.add(chairLight);
// the cable that was plugged into you, hanging slack from the ceiling now
{ const pts = []; for (let i = 0; i <= 20; i++) { const k = i / 20; pts.push(new V3(0.35 + 0.25 * k, RH - k * (RH - 1.35) + Math.sin(k * Math.PI) * -0.4, 0.45 - 0.1 * k)); }
  const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.025, 6), M.frame); scene.add(c); }

// the black sealed cube, dead in the middle of the room (bullets never marked it)
const cube = bx(-8.2, -5.0, 0, 3.2, -5.8, -2.6, M.cube);   // the Kernel's housing, as in js/spire.js (3.2 m), its red seams going out
const cubeEdge = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.6 }));
cubeEdge.scale.copy(cube.scale).multiplyScalar(1.002); cubeEdge.position.copy(cube.position); scene.add(cubeEdge);

// LUCID CARE on the right wall, above the racks
{ const t = cTex(2048, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = '300 170px "Segoe UI",Helvetica,Arial,sans-serif'; g.fillStyle = '#e9eef5'; g.textBaseline = 'middle';
    const s = 'L U C I D   C A R E'; const tw = g.measureText(s).width; g.fillText(s, (w - tw) / 2, h * 0.42);
    g.font = '400 44px "Segoe UI",Helvetica,Arial,sans-serif'; g.fillStyle = '#8b96a6'; const s2 = 'KERNEL HEALTH SYSTEMS  \u00b7  SPIRE NODE 01'; g.fillText(s2, (w - g.measureText(s2).width) / 2, h * 0.86); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 1), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6 }));
  m.position.set(RXR - 0.02, 6.1, -0.8); m.rotation.y = -Math.PI / 2; scene.add(m); }

/* ---------------- the racks: Dr. Lin, many times ---------------- */
// white medical robots hung on rails along the right wall, facing into the room, each with one eye (lit on standby until the end)
const ROBOTS = [];
const cap3 = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 12), mat);
function robot(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -Math.PI / 2; scene.add(g);   // faces -x
  const b = cap3(0.2, 0.46, M.white); b.position.y = 0.95; b.scale.set(1, 1, 0.72); g.add(b);
  const p = cap3(0.15, 0.14, M.white); p.position.y = 0.5; g.add(p);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), M.white); h.position.y = 1.5; h.scale.set(0.95, 1.1, 0.95); g.add(h);
  const v = new THREE.Mesh(new THREE.SphereGeometry(0.152, 20, 12, Math.PI / 2 - 0.9, 1.8, 1.05, 0.85), M.visor); v.position.set(0, 1.5, 0); v.scale.set(0.95, 1.1, 0.95); g.add(v);
  const em = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.64, 1.88, 1.76), toneMapped: false });   // Dr. Lin cyan 0x52f0e0, bright
  const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), em); e.position.set(0, 1.51, 0.162); g.add(e);
  for (const s of [-1, 1]) { const a = cap3(0.055, 0.5, M.white); a.position.set(s * 0.27, 0.86, 0); a.rotation.z = s * 0.05; g.add(a); }
  const hook = bx(-0.015, 0.015, 1.66, 2.0, -0.015, 0.015, M.rail, g);
  ROBOTS.push({ g, em, e, off: 0 });
  return g;
}
for (const [ry, base] of [[2.1, 0.05], [4.55, 2.5]]) {
  bx(RXR - 0.9, RXR - 0.6, ry - 0.04, ry + 0.04, GZ + 0.6, RZB - 0.6, M.rail);
  for (let i = 0; i < 10; i++) { const z = GZ + 1.2 + i * 1.05; robot(RXR - 0.75, base, z); }
}
// the eyes go out from the far end toward you, the upper rack a beat behind
ROBOTS.forEach((r, i) => { const row = i < 10 ? 0 : 1, k = i % 10; r.off = 25.2 + k * 0.42 + row * 0.21 + rnd() * 0.15; });

/* ---------------- outside: the field of towers ---------------- */
const NX = 61, NZ = 40, SP = 42;
const towerGeo = new THREE.BoxGeometry(1, 1, 1); towerGeo.translate(0, 0.5, 0);
const towerMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uDawn: { value: 0 }, uFog: { value: new THREE.Color(0.02, 0.025, 0.04) }, uHor: { value: new THREE.Color(1.0, 0.55, 0.32) } },
  vertexShader: `
    attribute float aOff; attribute float aSeed;
    varying vec3 vW; varying vec3 vN; varying float vOff; varying float vSeed;
    void main(){
      vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0);
      vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vOff = aOff; vSeed = aSeed;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    uniform float uT; uniform float uDawn; uniform vec3 uFog; uniform vec3 uHor;
    varying vec3 vW; varying vec3 vN; varying float vOff; varying float vSeed;
    float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec3 base = vec3(0.012, 0.014, 0.018);
      // dawn light: the faces toward the horizon (-z) catch it first, then the tops
      float face = clamp(-vN.z, 0.0, 1.0) * 0.9 + clamp(vN.y, 0.0, 1.0) * 0.35 + 0.08;
      vec3 col = base + uHor * 0.035 * uDawn * face;
      // the little lights: a grid on every side face, some lit
      float u = abs(vN.x) > 0.5 ? vW.z : vW.x;
      vec2 cell = vec2(u / 2.6, vW.y / 3.4);
      vec2 id = floor(cell), f = fract(cell);
      float on = step(0.72, h21(id + vSeed * 31.7)) * step(0.5, 1.0 - abs(vN.y));
      float dot_ = smoothstep(0.32, 0.18, length(f - 0.5));
      float flick = 0.85 + 0.15 * sin(uT * (3.0 + h21(id) * 5.0) + vSeed * 40.0);
      float alive = 1.0 - smoothstep(vOff, vOff + 0.35, uT);
      vec3 lamp = mix(vec3(1.0, 0.2, 0.6), vec3(0.85, 0.9, 1.0), step(0.35, h21(id * 1.7)));
      col += lamp * on * dot_ * flick * alive * 2.2;
      // haze toward the horizon
      float d = length(vW.xz - cameraPosition.xz);
      vec3 fogc = mix(uFog, uHor * 0.16, uDawn * clamp(-normalize(vW - cameraPosition).z, 0.0, 1.0));
      col = mix(col, fogc, 1.0 - exp(-d * 0.0008));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const towers = new THREE.InstancedMesh(towerGeo, towerMat, NX * NZ);
{
  const aOff = new Float32Array(NX * NZ), aSeed = new Float32Array(NX * NZ), m4 = new THREE.Matrix4(); let n = 0;
  for (let ix = 0; ix < NX; ix++) for (let iz = 0; iz < NZ; iz++) {
    const x = (ix - (NX - 1) / 2) * SP + (rnd() - 0.5) * 14, z = -60 - iz * SP + (rnd() - 0.5) * 8;
    if (Math.abs(x) < 30 && z > -90) continue;   // the Spire's own foot
    const w = 12 + rnd() * 8, top = -34 + rnd() * 46 - iz * 0.9;
    m4.compose(new V3(x, -ALT - 50, z), new THREE.Quaternion(), new V3(w, top + ALT + 50, w)); towers.setMatrixAt(n, m4);
    // a column at a time, left to right; each column takes a breath down its length
    aOff[n] = 9 + (ix / (NX - 1)) * 12 + (iz / NZ) * 0.6 + rnd() * 0.25; aSeed[n] = rnd(); n++;
  }
  towers.count = n;
  towerGeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(aOff, 1));
  towerGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
  towers.frustumCulled = false; scene.add(towers);
}
// the ground far below
{ const g = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshBasicMaterial({ color: 0x010102 })); g.rotation.x = -Math.PI / 2; g.position.y = -ALT - 50; scene.add(g); }

/* ---------------- the sky ---------------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uT: { value: 0 }, uDawn: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `
    uniform float uT; uniform float uDawn; uniform float uFlash; varying vec3 vD;
    float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){
      float y = vD.y, toward = clamp(-vD.z, 0.0, 1.0);
      vec3 night = mix(vec3(0.012, 0.014, 0.03), vec3(0.002, 0.003, 0.008), clamp(y * 2.0, 0.0, 1.0));
      // the flashes the Spire threw over everything: a pale sheet from overhead
      night += vec3(0.25, 0.08, 0.12) * uFlash * (0.4 + 0.6 * clamp(y, 0.0, 1.0));
      // stars, going as the light comes
      vec3 sp = floor(vD * 420.0); float s = step(0.9975, h31(sp)) * clamp(y * 3.0, 0.0, 1.0) * (1.0 - uDawn * 0.9);
      night += vec3(s) * 0.9;
      // dawn: a band low on the horizon ahead, warm, then the whole lower sky lifts toward blue
      float band = exp(-max(y + 0.02, 0.0) * mix(14.0, 5.0, uDawn)) * (0.35 + 0.65 * toward * toward);
      vec3 warm = mix(vec3(0.9, 0.25, 0.18), vec3(1.0, 0.62, 0.35), uDawn);
      vec3 col = night + warm * band * uDawn * 1.3;
      col += vec3(0.16, 0.24, 0.42) * uDawn * uDawn * clamp(1.0 - y, 0.0, 1.0) * 0.6;
      // the first edge of the sun, only at the very end
      vec3 sd = normalize(vec3(0.42, -0.005, -1.0)); float sun = smoothstep(0.9993, 0.9998, dot(vD, sd)) * smoothstep(0.82, 1.0, uDawn);
      col += vec3(3.0, 1.6, 0.8) * sun;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), skyMat); scene.add(sky);

/* ---------------- light ---------------- */
const amb = new THREE.HemisphereLight(0x2a3240, 0x050506, 0.35); scene.add(amb);
const dawnLight = new THREE.DirectionalLight(0xffb27a, 0); dawnLight.position.set(1.5, 0.6, -10); scene.add(dawnLight);
const roomFill = new THREE.PointLight(0x6c7a90, 0.6, 18, 1.5); roomFill.position.set(0, 5.5, -2); scene.add(roomFill);
const rackLight = new THREE.PointLight(0xa8c4d8, 6, 14, 1.6); rackLight.position.set(5.6, 4.2, -1); scene.add(rackLight);   // the racks' own standby light, out with the last eye

/* ---------------- your face in the glass ---------------- */
// only for whoever said yes to staying: faint, smiling. Drawn where a reflection would be (as far behind the glass as you are in front).
let face = null;
if (STAY === 'yes') {
  const t = cTex(256, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const sk = g.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.52, w * 0.46);
    sk.addColorStop(0, 'rgba(150,128,115,.85)'); sk.addColorStop(0.75, 'rgba(95,78,70,.5)'); sk.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = 'rgba(25,18,15,.85)'; g.beginPath(); g.ellipse(w / 2, h * 0.44, w * 0.4, h * 0.4, 0, 0, Math.PI * 2); g.fill();   // hair, behind
    g.fillStyle = sk; g.beginPath(); g.ellipse(w / 2, h * 0.56, w * 0.34, h * 0.39, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(20,14,12,.8)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + s * w * 0.13, h * 0.47, 12, 6, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(40,20,18,.75)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.arc(w / 2, h * 0.6, w * 0.13, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  });
  face = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.275), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, blending: THREE.NormalBlending }));
  face.renderOrder = 4; scene.add(face);
}

/* ---------------- overlays ---------------- */
const white = document.getElementById('white'), black = document.getElementById('black'), title = document.getElementById('title'), back = document.getElementById('back');

/* ---------------- the timeline ---------------- */
// 0-3 the white thins (eyes open)  3-7 the screen  7-9 eyes up to the window  9-21 the towers go dark, a column at a time
// 12 the sky stops flashing  13-36 the dawn comes  23-31 head turns to the racks, the eyes go out  31-35 back to the window
// 35-41 stand and walk to the glass  41-46 the dawn (and the face, if yes)  46 black  48 the name  49 the achievement  53 "E" back to the menu
const T_END = 46;
const LOOK = [   // [time, yaw, pitch]
  [0, 0, -0.32], [3, 0, -0.3], [6.6, 0, -0.3], [9, 0.04, 0.09], [22.5, 0.1, 0.07], [25, -1.25, 0.12], [30.5, -1.32, 0.18], [33.5, -0.2, 0.03], [35, 0, 0.02],
  [46, 0, 0.0],
];
function lookAt(t) {
  let i = 0; while (i < LOOK.length - 2 && t > LOOK[i + 1][0]) i++;
  const [t0, y0, p0] = LOOK[i], [t1, y1, p1] = LOOK[i + 1], k = sstep(t0, t1, t);
  return [lerp(y0, y1, k), lerp(p0, p1, k)];
}
const WALK = [new V3(0, 1.15, 0), new V3(0, STAND, 0.25), new V3(1.5, STAND, -0.4), new V3(1.5, STAND, -4.2), new V3(0.6, STAND, GZ + 0.7)];
const walkCurve = new THREE.CatmullRomCurve3(WALK);
function bodyAt(t, out) {
  if (t < 35) return out.copy(SEAT);
  const k = sstep(35, 41.5, t); walkCurve.getPoint(k, out);
  out.y += Math.sin(k * 26) * 0.02 * Math.sin(k * Math.PI);   // the steps
  return out;
}
// flashes until the Spire lets go
const flashes = []; { let t = 0.4; while (t < 12) { flashes.push(t); t += 0.6 + rnd() * 1.6; } }
function flashAt(t) { let f = 0; for (const s of flashes) { const d = t - s; if (d >= 0 && d < 0.6) f = Math.max(f, Math.exp(-d * 7) * (d < 0.04 ? d / 0.04 : 1)); } return f; }

// a little freedom for the eyes: the mouse looks around a bit, never away from what the scene shows
let mx = 0, my = 0, lx = 0, ly = 0, moved = false;
addEventListener('mousemove', (e) => { moved = true; mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; });

let clock = qT ? parseFloat(qT[1]) : 0, last = -1, ended = false, achDone = false, backOn = false;
const _p = new V3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000); last = now;
  if (!(window.SCF_LOADING && window.SCF_LOADING.active)) clock += dt;
  const t = clock;

  // eyes open out of the white the fight ended in
  white.style.opacity = (1 - sstep(0.2, 3.2, t)).toFixed(3);

  // the screen
  const typed = 'KERNEL: NO PROCESS'.slice(0, Math.floor(clamp((t - 3.4) / 1.6, 0, 1) * 18));
  drawScreen(typed, Math.floor(t * 2) % 2 === 0, sstep(2.6, 3.2, t) * (1 - 0.6 * sstep(30, 40, t)));

  // outside
  const dawn = sstep(13, 44, t);
  towerMat.uniforms.uT.value = t; towerMat.uniforms.uDawn.value = dawn;
  skyMat.uniforms.uT.value = t; skyMat.uniforms.uDawn.value = dawn; skyMat.uniforms.uFlash.value = flashAt(t);
  dawnLight.intensity = 2.2 * dawn * dawn;
  amb.intensity = 0.35 + 0.5 * dawn; amb.color.setRGB(0.16 + 0.35 * dawn, 0.19 + 0.25 * dawn, 0.25 + 0.15 * dawn);
  roomFill.intensity = 0.6 * (1 - dawn) + 0.4 * flashAt(t);
  rackLight.intensity = 6 * (1 - sstep(25.5, 30, t));
  // the chair lets go of its pink
  const pk = 1 - sstep(4, 20, t);
  M.pink.color.setRGB(0.1 + 1.5 * pk, 0.05 + 0.3 * pk, 0.08 + 0.82 * pk); chairLight.intensity = 1.5 * pk;
  cubeEdge.material.opacity = 0.6 * (1 - sstep(2, 10, t));

  // the eyes on the racks
  for (const r of ROBOTS) { const k = 1 - sstep(r.off, r.off + 0.5, t), fl = t > r.off && t < r.off + 0.5 ? (Math.sin(t * 60 + r.off) > 0 ? 1 : 0.4) : 1; r.em.color.setRGB(0.64 * k * fl + 0.02, 1.88 * k * fl + 0.03, 1.76 * k * fl + 0.03); }

  // you
  bodyAt(t, _p); camera.position.copy(_p);
  let [yaw, pitch] = lookAt(t);
  if (t > 41.5 && t < T_END) { yaw = lerp(yaw, -0.08, sstep(41.5, 43, t)); }
  const free = moved && t > 3 && t < T_END ? 1 : 0;
  lx += (mx * free - lx) * Math.min(1, dt * 3); ly += (my * free - ly) * Math.min(1, dt * 3);
  camera.rotation.set(pitch - ly * 0.18, yaw - lx * 0.35, 0);

  // the face in the glass: where your reflection would be
  if (face) {
    face.position.set(camera.position.x, camera.position.y - 0.02, GZ - (camera.position.z - GZ) - 0.02);
    face.rotation.y = 0;
    face.material.opacity = 0.42 * sstep(41.5, 44, t) * (1 - sstep(45.4, 46, t));
  }

  renderer.render(scene, camera);

  // the end: black, the name, the achievement, then a way out
  if (t > T_END && !ended) { ended = true; black.classList.add('on'); }
  if (t > T_END + 2.2) title.classList.add('on');
  if (t > T_END + 3.2 && !achDone) { achDone = true; if (window.SCF_ACH) window.SCF_ACH.unlock('dawn'); }
  if (t > T_END + 7 && !backOn) { backOn = true; back.classList.add('on'); }
}
requestAnimationFrame(frame);
addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && backOn) { if (window.scfGo) window.scfGo('index.html'); else location.href = 'index.html'; }
});
window.__end = { get t() { return clock; }, set t(v) { clock = v; }, STAY };
