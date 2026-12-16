// The Spire's vault (2026-12-08): what the control room at the top of the central tower really is.
// A tall cage of glass and iron ribs gone green, lit from one round window at its crown. In the middle a spire of black cable climbs to a
// hooded shape just under the window; dozens of thick lines arch from it to the ribs, and more run over the floor like roots.
// Old monitors are sunk into its foot: a link dial, a list of names, blank ones that only glow. Sparks, and motes hanging in the haze.
// This module builds the place and its light (js/spire.js keeps the game: the door, the robots, the terminal, the chair, the Kernel's housing):
//   buildSpireVault({ scene, renderer, chairZ, cubeZ, listTex })  ->  V   (geometry, materials, lights, screens, V.tick, V.clamp, V.crt ...)
//   VolumetricPass                                                       the haze and the shafts of light from the round window
// Everything is procedural: no files are loaded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------------- measures ---------------- */
export const CZ = -24;            // the spire's axis stands at (0, CZ); the door you came in by is at z = +6
export const RV = 30;             // the floor's radius
const RD = 31, DH = 78, DP = 2.4; // the cage: radius at the floor, height at the crown, how square its shoulders are
const OCR = 9.6;                  // the round window's radius
const domeR = (y) => RD * Math.pow(Math.max(0, 1 - Math.pow(clamp(y / DH, 0, 1), DP)), 1 / DP);
const domeY = (r) => DH * Math.pow(Math.max(0, 1 - Math.pow(clamp(r / RD, 0, 1), DP)), 1 / DP);
const OCY = domeY(OCR);
const LIGHT_Y = OCY + 22;         // the light stands this far above the window, so its shafts pass through the panes
// the spire's own outline: a wide mound of cable at the floor, a trunk, thinning toward the shoulders of the shape at the top
export const coreR = (y) => (2.2 + 2.2 * Math.exp(-y / 2.2) + 5.0 * Math.exp(-y / 22)) * (1 - 0.3 * sstep(36, 54, y));
const lump = (th, y) => (0.32 * Math.sin(th * 3 + y * 0.31 + 1.3) + 0.22 * Math.sin(th * 7 - y * 0.53 + 4.1) + 0.14 * Math.sin(th * 13 + y * 0.9)) * clamp(y / 6, 0.25, 1);
const surfR = (th, y) => coreR(y) + lump(th, y);
const P3 = (th, r, y) => new THREE.Vector3(Math.sin(th) * r, y, CZ + Math.cos(th) * r);   // th = 0 points at the door

/* ---------------- textures made here ---------------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (draw) draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.g = g; return t;
}
// a tiling normal map from a height function h(u, v) in 0..1
function normalTex(size, height, strength) {
  const w = size, h = size, H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height(x / w, y / h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = H[y * w + (x + w - 1) % w], r = H[y * w + (x + 1) % w], u = H[((y + h - 1) % h) * w + x], dn = H[((y + 1) % h) * w + x];
    const nx = (l - r) * strength, ny = (dn - u) * strength, k = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    d[i] = (nx * k * 0.5 + 0.5) * 255; d[i + 1] = (ny * k * 0.5 + 0.5) * 255; d[i + 2] = (k * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function greyTex(size, value) {   // a tiling grey map (roughness in green)
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size), d = im.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = clamp(value(x / size, y / size), 0, 1) * 255, i = (y * size + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/* =====================================================================================
   the haze: a pass that marches the air between the eye and what it sees, lit by the round window's light
   (its own shadow map and its pattern of panes), the glow of the cage, and the nearer screens
   ===================================================================================== */
const NPL = 6;
const VOL_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const VOL_MARCH = `
#define STEPS 30
varying vec2 vUv;
uniform sampler2D tDepth, tShadow, tCookie, tSun;
uniform mat4 uProjInv, uViewInv, uShadowM, uSunM;
uniform vec3 uSunCol, uSunDir; uniform float uSunOn;
uniform vec3 uCam, uLPos, uLCol, uAmb;
uniform float uTime, uDensity, uHasShadow, uFloorR;
uniform vec3 uAxis;
uniform vec4 uPL[${NPL}]; uniform vec3 uPLC[${NPL}];
float unpackD(vec4 v){ return dot(v, vec4(255.0 / 256.0 / 16777216.0, 255.0 / 256.0 / 65536.0, 255.0 / 256.0 / 256.0, 255.0 / 256.0)); }
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  float d = texture2D(tDepth, vUv).x;
  vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); v /= v.w;
  vec3 wp = (uViewInv * v).xyz, ro = uCam, rd = wp - ro; float tm = length(rd); rd /= tm; tm = min(tm, 150.0);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float dt = tm / float(STEPS), T = 1.0; vec3 acc = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * (float(i) + jit) * dt;
    float n = vn(p * 0.085 + vec3(0.0, -uTime * 0.035, uTime * 0.02)) * 0.7 + vn(p * 0.27 + vec3(uTime * 0.03, 0.0, 0.0)) * 0.3;
    float dens = uDensity * (0.35 + 1.1 * n) * (0.7 + 1.1 * exp(-max(p.y, 0.0) / 3.5));
    dens *= 1.0 - smoothstep(uFloorR + 0.5, uFloorR + 4.0, length(p.xz - uAxis.xz));     // nothing out past the glass
    vec3 Li = uAmb * (0.16 + 0.85 * smoothstep(0.0, 64.0, p.y));
    vec4 sc = uShadowM * vec4(p, 1.0);
    if (sc.w > 0.0) { vec3 s = sc.xyz / sc.w;
      if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) {
        float ck = texture2D(tCookie, s.xy).g;
        float sh = (uHasShadow > 0.5 && s.z < 1.0) ? step(s.z - 0.0007, unpackD(texture2D(tShadow, s.xy))) : 1.0;
        vec3 l = p - uLPos; float dl = length(l); l /= dl;
        float cs = dot(l, -rd), g = 0.3, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.25;
        Li += uLCol * ck * sh * (ph + 0.10) * min(6400.0 / (dl * dl), 1.5);
      } }
    if (uSunOn > 0.5) {   // a low sun through the cage (js/ending.js): its own shadow map, brightest looking toward it
      vec4 sq = uSunM * vec4(p, 1.0); vec3 s2 = sq.xyz / sq.w;
      float sh2 = (s2.x > 0.0 && s2.x < 1.0 && s2.y > 0.0 && s2.y < 1.0 && s2.z < 1.0) ? step(s2.z - 0.0015, unpackD(texture2D(tSun, s2.xy))) : 1.0;
      float c2 = dot(uSunDir, rd), g2 = 0.5, p2 = (1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * c2, 1.5) * 0.25;
      Li += uSunCol * sh2 * (p2 + 0.07); }
    for (int k = 0; k < ${NPL}; k++) { vec3 q = uPL[k].xyz - p; Li += uPLC[k] / (dot(q, q) + uPL[k].w); }
    float a = exp(-dens * dt); acc += T * Li * (1.0 - a); T *= a;
  }
  gl_FragColor = vec4(acc, T);
}`;
const VOL_COMP = `
varying vec2 vUv;
uniform sampler2D tDiffuse, tVol, tDepth; uniform vec2 uLow; uniform float uNear, uFar;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
void main(){
  vec3 col = texture2D(tDiffuse, vUv).rgb; float z0 = lin(texture2D(tDepth, vUv).x);
  // nine of the haze's coarse samples round this pixel, each counted by how near it is and how like its depth is (the march is dithered: this is what smooths it)
  vec2 p = vUv * uLow - 0.5, c0 = floor(p + 0.5); vec4 acc = vec4(0.0); float ws = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 q = c0 + vec2(float(i), float(j)), uv = (q + 0.5) / uLow, dd = abs(q - p);
    float w = max(0.0, 1.0 - dd.x / 1.6) * max(0.0, 1.0 - dd.y / 1.6), z = lin(texture2D(tDepth, uv).x);
    w = (w + 0.01) / (0.03 + abs(z - z0) / max(z0, 0.2) * 6.0);
    acc += texture2D(tVol, uv) * w; ws += w; }
  acc /= max(ws, 1e-5);
  gl_FragColor = vec4(col * acc.a + acc.rgb, 1.0);
}`;
export class VolumetricPass extends Pass {
  // o: { camera, spot, cookie, depth: () => DepthTexture, axis: Vector3, points: [{ pos, color, soft }] }
  constructor(o) {
    super(); this.o = o; this.needsSwap = true; this.time = 0;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; this.white = white;
    this.march = new THREE.ShaderMaterial({ vertexShader: VOL_VS, fragmentShader: VOL_MARCH, depthTest: false, depthWrite: false, uniforms: {
      tDepth: { value: null }, tShadow: { value: white }, tCookie: { value: o.cookie || white }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
      uShadowM: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uLPos: { value: new THREE.Vector3() }, uLCol: { value: new THREE.Color(0.3, 1, 0.82) },
      uAmb: { value: new THREE.Color(0.026, 0.115, 0.098) }, uTime: { value: 0 }, uDensity: { value: 0.011 }, uHasShadow: { value: 0 }, uFloorR: { value: RD }, uAxis: { value: (o.axis || new THREE.Vector3(0, 0, CZ)).clone() },
      tSun: { value: white }, uSunM: { value: new THREE.Matrix4() }, uSunCol: { value: new THREE.Color(0, 0, 0) }, uSunDir: { value: new THREE.Vector3(0, 0, 1) }, uSunOn: { value: 0 },
      uPL: { value: Array.from({ length: NPL }, () => new THREE.Vector4(0, -999, 0, 1)) }, uPLC: { value: Array.from({ length: NPL }, () => new THREE.Vector3()) } } });
    this.comp = new THREE.ShaderMaterial({ vertexShader: VOL_VS, fragmentShader: VOL_COMP, depthTest: false, depthWrite: false, uniforms: {
      tDiffuse: { value: null }, tVol: { value: this.rt.texture }, tDepth: { value: null }, uLow: { value: new THREE.Vector2(4, 4) }, uNear: { value: 0.05 }, uFar: { value: 2000 } } });
    this.q1 = new FullScreenQuad(this.march); this.q2 = new FullScreenQuad(this.comp);
    this.strength = 1;   // the window's light in the haze (js/spire.js turns it up when the link goes in)
    this.sunK = 0.05;    // how much of o.sun (a DirectionalLight with a shadow, if given) the haze carries
    if (!o.depth) {   // nobody else has the scene's depth to lend: keep one here
      this.drt = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4) }); this.dmat = new THREE.MeshBasicMaterial({ colorWrite: false }); this.hid = [];
    }
  }
  ownDepth(renderer) {
    const sc = this.o.scene, hid = this.hid; hid.length = 0;
    sc.traverse((ob) => { if (ob.visible && (ob.isPoints || ob.isLine || ob.userData.noAO || (ob.isMesh && ob.material && ob.material.transparent))) { ob.visible = false; hid.push(ob); } });
    const om = sc.overrideMaterial, bg = sc.background; sc.overrideMaterial = this.dmat; sc.background = null;
    renderer.setRenderTarget(this.drt); renderer.clear(); renderer.render(sc, this.o.camera);
    sc.overrideMaterial = om; sc.background = bg; for (const ob of hid) ob.visible = true;
    return this.drt.depthTexture;
  }
  setSize(w, h) { const lw = Math.max(2, Math.ceil(w / 2)), lh = Math.max(2, Math.ceil(h / 2)); this.rt.setSize(lw, lh); this.comp.uniforms.uLow.value.set(lw, lh); if (this.drt) this.drt.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h))); }
  render(renderer, writeBuffer, readBuffer, dt) {
    const u = this.march.uniforms, o = this.o, cam = o.camera, sp = o.spot, depth = o.depth ? o.depth() : this.ownDepth(renderer);
    this.time += dt || 0.016;
    u.tDepth.value = depth; u.uProjInv.value.copy(cam.projectionMatrixInverse); u.uViewInv.value.copy(cam.matrixWorld); u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    const sm = sp.shadow && sp.shadow.map; u.tShadow.value = sm ? sm.texture : this.white; u.uHasShadow.value = sm ? 1 : 0; u.uShadowM.value.copy(sp.shadow.matrix);
    u.uLPos.value.setFromMatrixPosition(sp.matrixWorld); u.uTime.value = this.time;
    u.uLCol.value.copy(sp.color).multiplyScalar(sp.intensity / 62000 * 1.05 * this.strength);
    const sun = o.sun, sunMap = sun && sun.shadow && sun.shadow.map;
    if (sun && sunMap && sun.intensity > 0.001) { u.uSunOn.value = 1; u.tSun.value = sunMap.texture; u.uSunM.value.copy(sun.shadow.matrix); u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * this.sunK);
      u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize(); } else u.uSunOn.value = 0;
    const pts = o.points || [];
    for (let i = 0; i < NPL; i++) { const p = pts[i]; if (p && p.on !== false) { u.uPL.value[i].set(p.pos.x, p.pos.y, p.pos.z, p.soft || 3); u.uPLC.value[i].set(p.color.r, p.color.g, p.color.b).multiplyScalar(p.k === undefined ? 1 : p.k); } else u.uPLC.value[i].set(0, 0, 0); }
    renderer.setRenderTarget(this.rt); this.q1.render(renderer);
    const c = this.comp.uniforms; c.tDiffuse.value = readBuffer.texture; c.tDepth.value = depth; c.uNear.value = cam.near; c.uFar.value = cam.far;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.q2.render(renderer);
  }
  dispose() { this.rt.dispose(); this.march.dispose(); this.comp.dispose(); this.q1.dispose(); this.q2.dispose(); }
}

/* =====================================================================================
   the vault
   ===================================================================================== */
export function buildSpireVault(o) {
  const scene = o.scene, renderer = o.renderer, rng = mulberry(417);
  const CHZ = o.chairZ === undefined ? CZ + 13.4 : o.chairZ, CUZ = o.cubeZ === undefined ? CZ - 8.9 : o.cubeZ;
  const V = { CZ, RV, RD, DH, OCY, coreR, domeR, P3, screens: [], lights: {}, points: [], cols: [] };
  RectAreaLightUniformsLib.init();
  const add = (m) => { scene.add(m); return m; };

  /* ---------- materials ---------- */
  const NM_CORR = normalTex(128, (u) => Math.pow(0.5 + 0.5 * Math.cos(u * TAU * 8), 0.6), 2.2);
  const NM_BRAID = normalTex(256, (u, v) => Math.max(Math.abs(Math.sin((u * 12 + v * 4) * Math.PI)), Math.abs(Math.sin((u * 12 - v * 4) * Math.PI))), 1.6);
  const strips = []; { let x = 0; const r2 = mulberry(9); while (x < 1) { const w = 0.012 + r2() * 0.035; strips.push([x, Math.min(1, x + w), r2()]); x += w; } }
  const NM_BUNDLE = normalTex(512, (u, v) => { const uu = (u + 0.012 * Math.sin(v * TAU * 2 + u * 40)) % 1; for (const s of strips) if (uu >= s[0] && uu < s[1]) { const k = ((uu - s[0]) / (s[1] - s[0])) * 2 - 1; return Math.sqrt(Math.max(0, 1 - k * k)) * (0.5 + 0.5 * s[2]); } return 0; }, 5.0);
  const plateH = (u, v) => { const gx = Math.abs(((u * 2) % 1) - 0.5), gy = Math.abs(((v * 2 + (Math.floor(u * 2) % 2) * 0.5) % 1) - 0.5); const seam = Math.max(sstep(0.47, 0.495, gx), sstep(0.47, 0.495, gy));
    const bx = ((u * 2) % 1), by = ((v * 2 + (Math.floor(u * 2) % 2) * 0.5) % 1), bolt = Math.max(0, 1 - Math.hypot(Math.min(bx, 1 - bx) - 0.06, Math.min(by, 1 - by) - 0.06) / 0.022);
    return 0.6 - 0.6 * seam + 0.5 * sstep(0, 1, bolt) + 0.03 * Math.sin(u * 190) * Math.sin(v * 173); };
  const NM_PLATE = normalTex(512, plateH, 3.0);
  const RG_PLATE = greyTex(512, (u, v) => { const gx = Math.abs(((u * 2) % 1) - 0.5), gy = Math.abs(((v * 2 + (Math.floor(u * 2) % 2) * 0.5) % 1) - 0.5); const seam = Math.max(sstep(0.46, 0.495, gx), sstep(0.46, 0.495, gy));
    return 0.34 + 0.4 * seam + 0.10 * Math.sin(u * 37 + Math.sin(v * 21) * 2) * Math.sin(v * 29) + 0.06 * Math.sin(u * 311) * Math.sin(v * 277); });
  const NM_PANEL = normalTex(256, (u, v) => { const a = Math.max(sstep(0.46, 0.5, Math.abs(((u * 3) % 1) - 0.5)), sstep(0.46, 0.5, Math.abs(((v * 2) % 1) - 0.5))); const vent = (u > 0.4 && u < 0.62 && v > 0.1 && v < 0.4) ? 0.5 + 0.5 * Math.sin(v * TAU * 40) : 1; return (1 - a) * vent; }, 2.4);
  const M = V.mat = {
    conduit: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.42, normalMap: NM_CORR, normalScale: new THREE.Vector2(0.75, 0.75), envMapIntensity: 0.4 }),
    rubber: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, clearcoat: 0.34, clearcoatRoughness: 0.3, envMapIntensity: 0.45 }),
    braid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.9, normalMap: NM_BRAID, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 0.5 }),
    core: new THREE.MeshStandardMaterial({ color: 0x060808, roughness: 0.62, metalness: 0.1, normalMap: NM_BUNDLE, normalScale: new THREE.Vector2(1.3, 1.3), envMapIntensity: 0.4 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x040505, roughness: 0.86, metalness: 0, normalMap: NM_BUNDLE, normalScale: new THREE.Vector2(0.7, 0.7), side: THREE.DoubleSide }),
    iron: new THREE.MeshStandardMaterial({ color: 0x0c1412, roughness: 0.58, metalness: 0.65 }),
    box: new THREE.MeshStandardMaterial({ color: 0x0e1111, roughness: 0.5, metalness: 0.7, normalMap: NM_PANEL, normalScale: new THREE.Vector2(0.9, 0.9) }),
    bezel: new THREE.MeshStandardMaterial({ color: 0x1a1c1a, roughness: 0.55, metalness: 0.05 }),
    bezelDark: new THREE.MeshStandardMaterial({ color: 0x070808, roughness: 0.4, metalness: 0.2 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x3a4040, roughness: 0.34, metalness: 0.95 }),
    void: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
  NM_BUNDLE.repeat.set(5, 7);

  /* ---------- the floor: dark wet steel plate ---------- */
  {
    NM_PLATE.repeat.set(26, 26); RG_PLATE.repeat.set(26, 26);
    const fm = new THREE.MeshStandardMaterial({ color: 0x1b2020, metalness: 0.82, roughness: 1, roughnessMap: RG_PLATE, normalMap: NM_PLATE, normalScale: new THREE.Vector2(0.8, 0.8) });
    // standing water: broad patches where the plate is a mirror
    fm.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFW;
float fh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
float fwet;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
fwet = smoothstep(0.50, 0.66, fvn(vFW.xz * 0.16) * 0.65 + fvn(vFW.xz * 0.47 + 9.0) * 0.35);
roughnessFactor = mix(roughnessFactor, 0.045, fwet);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(mix(normal, normalize(vNormal), fwet * 0.92));`)
        .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= mix(1.0, 0.55, fwet);`);
    };
    const fl = new THREE.Mesh(new THREE.CircleGeometry(RD + 0.5, 96), fm); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, CZ); fl.receiveShadow = true; add(fl); V.floor = fl;
  }

  /* ---------- the cage: ribs, hoops, glass ---------- */
  {
    const prof = []; for (let y = 0; y <= OCY + 0.01; y += 2) prof.push(new THREE.Vector3(domeR(y) - 0.14, y, 0)); prof.push(new THREE.Vector3(OCR + 0.3, OCY, 0));
    const curve = new THREE.CatmullRomCurve3(prof);
    const ribG = new THREE.TubeGeometry(curve, 56, 0.12, 4, false), ribH = new THREE.TubeGeometry(curve, 56, 0.3, 6, false);
    const NR = 40, m4 = new THREE.Matrix4(), tr = new THREE.Matrix4().makeTranslation(0, 0, CZ);
    const light = new THREE.InstancedMesh(ribG, M.iron, NR - 8), heavy = new THREE.InstancedMesh(ribH, M.iron, 8); let a = 0, b = 0;
    for (let i = 0; i < NR; i++) { m4.makeRotationY((i + 0.5) / NR * TAU).premultiply(tr); if (i % 5 === 2) heavy.setMatrixAt(b++, m4); else light.setMatrixAt(a++, m4); }
    add(light); add(heavy); V.cage = [light, heavy];
    const hoops = [];
    for (let k = 1; k <= 15; k++) { const y = k * OCY / 16, t = new THREE.TorusGeometry(domeR(y) - 0.14, k % 4 === 0 ? 0.2 : 0.1, 4, 96); t.rotateX(Math.PI / 2); t.translate(0, y, CZ); hoops.push(t); }
    { const t = new THREE.TorusGeometry(RD - 0.2, 0.42, 6, 96); t.rotateX(Math.PI / 2); t.translate(0, 0.1, CZ); hoops.push(t); }
    { const t = new THREE.TorusGeometry(OCR + 0.25, 0.6, 8, 72); t.rotateX(Math.PI / 2); t.translate(0, OCY - 0.1, CZ); hoops.push(t); }
    { const hm = new THREE.Mesh(mergeGeometries(hoops, false), M.iron); add(hm); V.cage.push(hm); }
    // the glass between: old, dirty, lit from behind by whatever is out there, brightest up by the window. Low down, the tower field shows through.
    const pts = []; for (let y = 0; y <= OCY + 0.01; y += 1.5) pts.push(new THREE.Vector2(domeR(y), y)); pts.push(new THREE.Vector2(OCR - 0.2, OCY + 0.3));
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 120), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uTime: { value: 0 }, uGlow: { value: 1 }, uClear: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vP; uniform float uTime, uGlow, uClear;   // uClear (js/ending.js, with the material made transparent): the panes let the world outside through
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float e = clamp(vP.y / ${OCY.toFixed(2)}, 0.0, 1.0), az = atan(vP.x, vP.z) / 6.2831853 + 0.5;
        float u = az * 80.0, v = vP.y / ${(OCY / 16).toFixed(4)} * 2.0;                                  // every other upright is one of the iron ribs, every other course one of the hoops
        vec2 cell = floor(vec2(u, v)); float lu = floor(u + 0.5), lv = floor(v + 0.5);
        bool ribU = mod(lu, 2.0) > 0.5, hoopV = mod(lv, 2.0) < 0.5;
        float wu = ribU ? 0.022 : mix(0.022, 0.011, uClear), wv = hoopV ? 0.02 : mix(0.02, 0.009, uClear);   // lit from behind the glazing bars between the ribs are a soft shadow; with clear glass they are thin and solid
        float bu = smoothstep(0.5 - fwidth(u) * 1.5 - wu, 0.5 - wu, abs(fract(u) - 0.5)), bv = smoothstep(0.5 - fwidth(v) * 1.5 - wv, 0.5 - wv, abs(fract(v) - 0.5));
        float bar = max(bu * (ribU ? 1.0 : mix(0.62, 1.0, uClear)), bv * (hoopV ? mix(0.9, 1.0, uClear) : mix(0.5, 1.0, uClear)));
        float dirt = 0.55 + 0.45 * vn(vec2(az * 260.0, vP.y * 0.9)) * (0.6 + 0.8 * vn(vec2(az * 40.0, vP.y * 0.16)));
        dirt *= 0.82 + 0.36 * h2(cell);
        dirt *= 1.0 - 0.35 * smoothstep(0.25, 0.5, abs(fract(v) - 0.5)) * vn(vec2(u * 3.0, v));         // grime gathered along the bars
        float mist = 0.6 + 0.8 * vn(vec2(az * 9.0 + uTime * 0.004, vP.y * 0.035));                        // what is out there is not even
        float glow = (0.05 + 0.78 * pow(e, 1.7)) * mist + 1.1 * exp(-pow((1.0 - e) / 0.09, 2.0));
        vec3 c = mix(vec3(0.035, 0.20, 0.165), vec3(0.22, 0.95, 0.80), pow(e, 1.25)) * glow * dirt * uGlow;
        // the tower field, far below and all round: the tops of the other towers stand dark against the mist, a lamp here and there
        if (vP.y < 15.0) { float sx = az * 420.0, si = floor(sx), sf = fract(sx);
          float top = (0.6 + 9.5 * pow(h2(vec2(si, 3.0)), 3.0) + 2.4 * h2(vec2(floor(sx * 0.21), 5.0))) * step(0.34, h2(vec2(si, 8.0)));
          float mast = step(0.9, h2(vec2(si, 21.0))) * step(abs(sf - 0.5), 0.07) * 3.5;
          float sil = smoothstep(0.25, -0.05, vP.y - top - mast * step(0.1, top)) * step(0.06, sf) * step(sf, 0.94);
          c *= 1.0 - 0.8 * sil * (1.0 - uClear);
          vec2 lg = vec2(sx * 3.0, vP.y * 1.9), gi = floor(lg), gf = fract(lg);
          float lit = step(0.955, h2(gi)) * smoothstep(0.34, 0.0, length((gf - 0.5) * vec2(1.0, 1.5))) * (0.55 + 0.45 * sin(uTime * (0.6 + 2.0 * h2(gi + 7.0)) + 40.0 * h2(gi + 3.0)));
          c += mix(vec3(1.0, 0.62, 0.34), vec3(0.5, 0.9, 1.0), step(0.6, h2(gi + 11.0))) * lit * sil * 0.2 * dirt * (1.0 - uClear); }
        c = mix(c, vec3(0.0015, 0.005, 0.0045), bar * 0.92);
        float pane = mix(0.07, 0.5, clamp(1.2 - dirt, 0.0, 1.0));                                         // how much its dirt still hides, once nothing lights it from behind
        gl_FragColor = vec4(c, mix(1.0, max(bar, pane), uClear));
      }` }));
    shell.position.set(0, 0, CZ); add(shell); V.shell = shell;
  }

  /* ---------- the round window, and the light behind it ---------- */
  {
    // its panes, painted once: this one picture is the glass you see and the pattern the light carries
    const rose = canvasTex(1024, 1024, (g, w) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); const R = w / 2;
      const pane = (r0, r1, a0, a1, round) => { g.beginPath(); g.arc(0, 0, r1, a0, a1); g.arc(0, 0, r0, a1, a0, true); g.closePath(); g.lineJoin = 'round'; g.lineWidth = round * 2; g.stroke(); g.fill(); };
      const ring = (r0, r1, n, off, lum) => { for (let i = 0; i < n; i++) { const a0 = (i + off) / n * TAU, a1 = (i + off + 1) / n * TAU, gap = 0.028 * R / ((r0 + r1) / 2) , k = 0.86 + 0.14 * Math.sin(i * 2.4 + r0);
        const c = `rgb(${Math.round(205 * lum * k)},${Math.round(255 * lum * k)},${Math.round(238 * lum * k)})`; g.fillStyle = c; g.strokeStyle = c; pane(r0 + 9, r1 - 9, a0 + gap, a1 - gap, 7); } };
      ring(0.17 * R, 0.40 * R, 8, 0, 1.0); ring(0.44 * R, 0.68 * R, 16, 0.5, 0.94); ring(0.72 * R, 0.955 * R, 24, 0, 0.84);
      g.fillStyle = '#eafffa'; g.beginPath(); g.arc(0, 0, 0.125 * R, 0, TAU); g.fill();
    });
    rose.wrapS = rose.wrapT = THREE.ClampToEdgeWrapping; V.rose = rose;
    const glassM = new THREE.MeshBasicMaterial({ map: rose, color: new THREE.Color(2.3, 3.6, 3.2) });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(OCR, 72), glassM); disc.rotation.x = Math.PI / 2; disc.position.set(0, OCY + 0.05, CZ); add(disc); V.oculus = disc;
    // real bars in front of it, for depth
    const bars = []; const bx = (w, h, d, x, y, z, ry) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateY(ry || 0); b.translate(x, y, z); bars.push(b); };
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; bx(0.22, 0.5, OCR * 0.83, Math.sin(a) * OCR * 0.585, OCY - 0.3, CZ + Math.cos(a) * OCR * 0.585, a); }
    for (const r of [0.15, 0.42, 0.70]) { const t = new THREE.TorusGeometry(OCR * r, 0.16, 4, 64); t.rotateX(Math.PI / 2); t.translate(0, OCY - 0.3, CZ); bars.push(t); }
    add(new THREE.Mesh(mergeGeometries(bars.map((b) => b.index ? b.toNonIndexed() : b), false), M.iron));
    // the light itself
    const spot = new THREE.SpotLight(0x58ffd6, 62000, 0, Math.atan(OCR / 22) * 1.03, 0.06, 2);
    spot.position.set(0, LIGHT_Y, CZ); spot.target.position.set(0, 0, CZ); add(spot); add(spot.target);
    spot.map = rose; spot.castShadow = true; spot.shadow.mapSize.set(o.lite ? 2048 : 4096, o.lite ? 2048 : 4096); spot.shadow.camera.near = 20; spot.shadow.camera.far = LIGHT_Y + 4; spot.shadow.bias = -0.0002; spot.shadow.normalBias = 0.06; spot.shadow.radius = 2.5;
    V.lights.spot = spot; V.spotBase = spot.intensity;
    V.lights.hemi = add(new THREE.HemisphereLight(0x1c4a44, 0x020403, 0.55));
  }

  /* ---------- cables ---------- */
  const cables = { conduit: [], rubber: [], braid: [] };
  const tint = (kind, shade) => kind === 'braid' ? [0.16 * shade, 0.19 * shade, 0.18 * shade] : kind === 'conduit' ? [0.020 * shade, 0.024 * shade, 0.023 * shade] : [0.014 * shade, 0.018 * shade, 0.017 * shade];
  function tube(pts, rad, kind, radial) {
    kind = kind || (rad > 0.13 ? 'conduit' : 'rubber');
    // nothing runs through the link chair's foot: where a line on the floor would pass through it, the points either side are moved off sideways
    if (pts.some((p) => p.y < 0.6 && Math.abs(p.x) < 4 && Math.abs(p.z - CHZ) < 4)) {
      const hw = 0.25 + rad + 0.05;
      for (let it = 0; it < 4; it++) {
        const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5); let hit = -1;
        for (let i = 0; i <= 120; i++) { const q = cv.getPoint(i / 120); if (q.y < 0.5 + rad && Math.abs(q.x) < hw && Math.abs(q.z - CHZ) < hw) { hit = i / 120; break; } }
        if (hit < 0) break;
        const q = cv.getPoint(hit), tg = cv.getTangent(hit), n = new THREE.Vector3(-tg.z, 0, tg.x).normalize();
        if (q.x * n.x + (q.z - CHZ) * n.z < 0) n.negate();
        const k = hit * (pts.length - 1);
        for (const j of new Set([Math.floor(k), Math.ceil(k)])) { const p = pts[j]; if (p.y >= 0.6) continue; const d = p.x * n.x + (p.z - CHZ) * n.z, need = hw * 1.6 + 0.1; if (d < need) p.addScaledVector(n, need - d); }
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5), len = curve.getLength();
    const segs = clamp(Math.round(len / Math.max(0.32, rad * 2.6)), 6, 240);
    const nr = radial || (rad > 0.13 ? 10 : rad > 0.06 ? 6 : 5), g = new THREE.TubeGeometry(curve, segs, rad, nr, false);
    { const tg = new Float32Array(g.attributes.position.count * 4); for (let i = 0; i <= segs; i++) { const t = g.tangents[i]; for (let j = 0; j <= nr; j++) tg.set([t.x, t.y, t.z, 1], (i * (nr + 1) + j) * 4); } g.setAttribute('tangent', new THREE.BufferAttribute(tg, 4)); }
    const uv = g.attributes.uv, k = len / (rad * (kind === 'conduit' ? 3.2 : 9)); for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = tint(kind, 0.65 + rng() * 0.8); for (let i = 0; i < n; i++) col.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); cables[kind].push(g); return curve;
  }
  V.tube = tube;
  // which way the mound's foot may be walked up to (see V.clamp): nearest in front, by the terminal
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const rIn = (th) => { const f = 1 - sstep(0.42, 0.75, Math.abs(wrap(th))), b = 1 - sstep(0.34, 0.6, Math.abs(wrap(th - Math.PI))); return 12.9 - 3.0 * f - 1.7 * b; };
  // thick lines keep off the way from the door to the chair
  const clearX = (th, r, rad) => { if (rad < 0.085 || Math.cos(th) < 0.2) return th; const x = Math.sin(th) * r, lim = 1.55 + rad; if (Math.abs(x) >= lim) return th; return Math.asin(clamp((x < 0 ? -lim : lim) / r, -1, 1)); };
  const R0 = coreR(0);
  // 1. the strands the spire is made of: each comes in over the floor like a root, climbs the mound and winds up the trunk
  {
    const NS = 92;
    for (let i = 0; i < NS; i++) {
      const th0 = (i + rng() * 0.8) / NS * TAU, thick = rng() < 0.3, rad = thick ? 0.15 + rng() * 0.17 : 0.05 + rng() * 0.085;
      const top = 9 + Math.pow(rng(), 0.7) * 38, tw = (rng() - 0.5) * 0.04, lay = (thick ? 0.2 : 0) + rng() * 0.42, ph = rng() * TAU, ph2 = rng() * TAU, a1 = 0.10 + rng() * 0.22;
      const rEnd = rng() < 0.82 ? 14 + rng() * 16 : 0, kind = rng() < 0.12 ? 'braid' : undefined;
      const mean = (r) => a1 * Math.sin(r * 0.21 + ph) * clamp((r - R0) / 9, 0, 1) + 0.05 * Math.sin(r * 0.6 + ph2) * clamp((r - R0) / 3, 0, 1);
      const pts = [];
      if (rEnd) for (let r = rEnd; r > R0 + 0.7; r -= 1.45) pts.push(P3(clearX(th0 + mean(r), r, rad), r, rad * 0.9));
      const sw = 0.2 * Math.sin(ph);
      for (let y = 0.3; y < top; y += 1.2) { const th = th0 + tw * y + 0.2 * Math.sin(y * 0.23 + ph) - sw; pts.push(P3(th, surfR(th, y) + lay * clamp(y / 3 + 0.4, 0, 1) + rad * 0.5, y)); }
      { const th = th0 + tw * top + 0.2 * Math.sin(top * 0.23 + ph) - sw; pts.push(P3(th, coreR(top) - 0.7, top + 0.8)); }
      tube(pts, rad, kind);
    }
    // thin ones that only run out over the floor
    for (let i = 0; i < 60; i++) {
      const th0 = rng() * TAU, rad = 0.03 + rng() * 0.05, ph = rng() * TAU, a1 = 0.12 + rng() * 0.3, rEnd = 12 + rng() * 18, y0 = 0.6 + rng() * 2.2, pts = [];
      pts.push(P3(th0, coreR(y0) - 0.3, y0 + 0.4)); pts.push(P3(th0, surfR(th0, y0) + 0.25, y0)); pts.push(P3(th0, surfR(th0, 0.3) + 0.3, 0.3));
      for (let r = R0 + 1.2; r < rEnd; r += 1.3) pts.push(P3(th0 + a1 * Math.sin(r * 0.27 + ph) * clamp((r - R0) / 8, 0, 1), r, rad * 0.9));
      tube(pts, rad, 'rubber');
    }
  }
  // 2. the lines that arch from the trunk to the ribs
  const ARCH = [];
  {
    const NA = 50;
    for (let i = 0; i < NA; i++) {
      const th = (i + 0.2 + rng() * 0.6) / NA * TAU, y0 = 47.5 - 39 * Math.pow(rng(), 1.5), r0 = coreR(y0) - 0.5;
      let yw = y0 > 40 ? 26 + rng() * 34 : 2.6 + Math.pow(rng(), 1.25) * 44; if (Math.abs(wrap(th)) < 0.3) yw = Math.max(yw, 9);
      const rw = domeR(yw) - 0.2, A = 2 + rng() * 8 + 0.1 * (rw - r0), swirl = (rng() - 0.5) * 0.7, ph = rng() * TAU, rad = 0.12 + rng() * 0.2, pts = [];
      for (let k = 0; k <= 14; k++) { const s = k / 14, r = k < 14 ? r0 + (rw - r0) * Math.pow(s, 0.85) : domeR(yw) + 0.4; let y = y0 + (yw - y0) * s + A * Math.sin(Math.PI * Math.pow(s, 0.75)); if (k < 14) y = Math.min(y, domeY(Math.min(r + 1.2, RD - 0.01)) - 0.3);   // (the last point is not held in: there the line goes into the glass, its cut end out of sight)
        pts.push(P3(th + swirl * s + 0.05 * Math.sin(s * 7 + ph), r, y)); }
      const c = tube(pts, rad, rng() < 0.15 ? 'braid' : 'conduit'); ARCH.push({ c, rad });
    }
    // some come down to the floor close in, like the props of a banyan (inside where you can walk to: see rIn)
    for (let i = 0; i < 14; i++) {
      let th; do { th = rng() * TAU; } while (Math.abs(wrap(th)) < 0.85 || Math.abs(wrap(th - Math.PI)) < 0.7);
      const y0 = 6 + rng() * 12, r0 = coreR(y0) - 0.4, rw = 10.2 + rng() * 2.0, A = 1.5 + rng() * 3, rad = 0.13 + rng() * 0.16, sw = (rng() - 0.5) * 0.5, pts = [];
      for (let k = 0; k <= 10; k++) { const s = k / 10; pts.push(P3(th + sw * s, r0 + (rw - r0) * Math.pow(s, 0.7), Math.max(rad * 0.8, y0 * (1 - Math.pow(s, 1.7)) + A * Math.sin(Math.PI * s) * (1 - s)))); }
      pts.push(P3(th + sw, rw + 1.6, rad * 0.8)); tube(pts, rad, 'conduit');
    }
    // thin wires slung between them, and loose ends hanging
    for (let i = 0; i < 44; i++) {
      const a = ARCH[Math.floor(rng() * ARCH.length)], b = ARCH[Math.floor(rng() * ARCH.length)]; if (a === b) continue;
      const pa = a.c.getPoint(0.15 + rng() * 0.6), pb = b.c.getPoint(0.15 + rng() * 0.6); if (pa.distanceTo(pb) > 22) continue;
      const sag = 1 + rng() * 4, pts = []; for (let k = 0; k <= 6; k++) { const s = k / 6, p = pa.clone().lerp(pb, s); p.y -= sag * Math.sin(Math.PI * s); if (p.y < 3.4) p.y = 3.4; pts.push(p); }
      tube(pts, 0.025 + rng() * 0.03, 'rubber', 5);
    }
    for (let i = 0; i < 30; i++) {
      const a = ARCH[Math.floor(rng() * ARCH.length)], p = a.c.getPoint(0.2 + rng() * 0.7), len = 2 + rng() * 12, end = Math.max(3.6 + rng() * 2, p.y - len); if (p.y - end < 1.5) continue;
      const dx = (rng() - 0.5) * 0.8, dz = (rng() - 0.5) * 0.8, pts = [p.clone().add(new THREE.Vector3(0, a.rad * 0.5, 0))];
      for (let k = 1; k <= 4; k++) { const s = k / 4; pts.push(new THREE.Vector3(p.x + dx * s * s, p.y + (end - p.y) * s, p.z + dz * s * s)); }
      tube(pts, 0.022 + rng() * 0.028, 'rubber', 5);
    }
  }
  // 3. the boom over the chair: one heavy line out of the trunk, ending above your head (the link hangs from it: js/spire.js)
  V.boomEnd = new THREE.Vector3(0, 6.6, CHZ - 0.2);
  { const pts = [P3(0.02, coreR(17) - 0.6, 17), P3(0.02, coreR(16) + 0.8, 16.6), new THREE.Vector3(0.05, 14.5, CZ + 8.5), new THREE.Vector3(0, 9.2, CHZ - 1.0), new THREE.Vector3(0, 7.1, CHZ - 0.3), V.boomEnd.clone()];
    tube(pts, 0.11, 'conduit'); tube(pts.map((p, i) => p.clone().add(new THREE.Vector3(0.16, i === pts.length - 1 ? 0 : 0.1, 0.05))), 0.045, 'rubber'); }
  // 4. the Kernel's housing (js/spire.js builds the cube): heavy lines from its top up into the trunk
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.44 + (rng() - 0.5) * 0.2, z = CUZ + (rng() - 0.5) * 2.2, th = Math.PI + (i - 3) * 0.09, yt = 9 + rng() * 9;
    tube([new THREE.Vector3(x, 3.5, z), new THREE.Vector3(x * 1.1, 5.2 + rng(), z + 0.6), P3(th, coreR(yt * 0.6) + 1.2, yt * 0.6 + 1.5), P3(th, coreR(yt) + 0.3, yt), P3(th, coreR(yt) - 0.8, yt + 1)], 0.13 + rng() * 0.1, 'conduit'); }

  // 5. the root terminal's own leads (js/spire.js builds the terminal at o.console), over the floor into the mound's foot
  if (o.console) for (let i = 0; i < 4; i++) { const c = o.console, th = Math.atan2(c.x, c.z - CZ) + (i - 1.5) * 0.06, x = c.x + (i - 1.5) * 0.28;
    tube([new THREE.Vector3(x, 0.55, c.z - 0.25), new THREE.Vector3(x, 0.06, c.z - 0.6), P3(th, R0 + 0.2, 0.07), P3(th, surfR(th, 0.9) + 0.25, 0.9), P3(th, coreR(2.4) - 0.5, 2.6)], 0.035 + rng() * 0.03, 'rubber'); }

  /* ---------- the spire's body under the strands, and the machinery caught in it ---------- */
  {
    const pts = []; for (let y = 0; y <= 47; y += 0.5) pts.push(new THREE.Vector2(coreR(y), y));
    const g = new THREE.LatheGeometry(pts, 96), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1, th = Math.atan2(x, z), k = (r + lump(th, y)) / r; p.setXYZ(i, x * k, y, z * k); }
    g.computeVertexNormals(); const core = new THREE.Mesh(g, M.core); core.position.set(0, 0, CZ); core.castShadow = true; core.receiveShadow = true; add(core);
    // blocks of old hardware, half swallowed
    const N = 198, im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.box, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    const leds = [];
    for (let i = 0; i < N; i++) {
      const big = i >= 170; let th, y; do { th = rng() * TAU; y = big ? 15 + rng() * 30 : 1.2 + Math.pow(rng(), 0.8) * 45; } while (Math.abs(wrap(th)) < 1.0 && y < 21);
      const w = big ? 1.2 + rng() * 1.5 : 0.5 + rng() * 1.9, h = big ? 1.6 + rng() * 2.4 : 0.4 + rng() * 2.3, d = big ? 1.3 + rng() * 1.1 : 0.6 + rng() * 1.1, pos = P3(th, surfR(th, y) + d * (big ? 0.2 : 0.12), y);
      e.set((rng() - 0.5) * 0.5, th + (rng() - 0.5) * 0.7, (rng() - 0.5) * 0.6, 'YXZ'); q.setFromEuler(e); s.set(w, h, d); m.compose(pos, q, s); im.setMatrixAt(i, m);
      if (rng() < 0.6) leds.push([P3(th, surfR(th, y) + d * 0.62 + 0.03, y + (rng() - 0.5) * h * 0.5), rng()]);
    }
    im.castShadow = true; im.receiveShadow = true; add(im);
    const lm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.045, 0.07), new THREE.MeshBasicMaterial({ color: 0xffffff }), leds.length), c = new THREE.Color();
    leds.forEach(([pos, k], i) => { m.makeTranslation(pos.x, pos.y, pos.z); lm.setMatrixAt(i, m); lm.setColorAt(i, k < 0.1 ? c.setRGB(2.2, 0.25, 0.2) : k < 0.25 ? c.setRGB(2.0, 1.3, 0.3) : c.setRGB(0.4, 2.2, 0.9)); });
    lm.userData.noAO = true; add(lm); V.leds = lm;
    // collars round the trunk
    const cols = []; for (const y of [21, 29.5, 36, 42]) { const t = new THREE.TorusGeometry(coreR(y) + 0.55, 0.16, 6, 48); t.rotateX(Math.PI / 2); t.translate(0, y, CZ); cols.push(t); }
    const cm = new THREE.Mesh(mergeGeometries(cols, false), M.steel); cm.castShadow = true; add(cm);
  }

  /* ---------- the shape at the top ---------- */
  {
    const G = new THREE.Group(); G.position.set(0, 0, CZ); add(G); V.figure = G;
    // shoulders and the fall of the cloak, in folds
    const sp = []; const prof = [[43, coreR(43) + 0.4], [45.5, 2.45], [48, 2.8], [49.7, 3.3], [50.7, 3.05], [51.5, 2.2], [52.3, 1.45], [53.1, 1.2]];
    for (const [y, r] of prof) sp.push(new THREE.Vector2(r, y));
    const cg = new THREE.LatheGeometry(new THREE.SplineCurve(sp).getPoints(40), 72), p = cg.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.atan2(x, z), f = 1 + (0.07 * Math.sin(th * 15 + y * 0.6) + 0.04 * Math.sin(th * 31)) * sstep(53, 47, y), w = sstep(44, 50, y); p.setXYZ(i, x * f * (1 + 0.3 * w), y, z * f * (1 - 0.12 * w) + 1.1 * sstep(45, 52.5, y)); }
    cg.computeVertexNormals(); const cloak = new THREE.Mesh(cg, M.cloth); cloak.castShadow = true; G.add(cloak);
    // the hood: bowed forward, looking down at whoever comes in
    const H = new THREE.Group(); H.position.set(0, 54.0, 1.75); H.rotation.x = 0.92; H.scale.setScalar(1.28); G.add(H); V.hood = H;
    const hg = new THREE.SphereGeometry(1, 48, 32), hp = hg.attributes.position;
    for (let i = 0; i < hp.count; i++) { let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
      if (y > 0.2) { const k = y - 0.2; z -= 0.5 * k * k; y += 0.22 * k; }                       // the cowl peaks up and back
      const front = sstep(0.25, 0.8, z) * (1 - sstep(0.55, 0.95, Math.abs(y - 0.05)));             // the opening, drawn in
      z -= front * 0.5; const th = Math.atan2(x, z); const f = 1 + 0.035 * Math.sin(th * 11 + y * 5);
      hp.setXYZ(i, x * 1.8 * f, y * 2.35, z * 2.05 * f); }
    hg.computeVertexNormals(); const hood = new THREE.Mesh(hg, M.cloth); hood.castShadow = true; H.add(hood);
    const hollow = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), M.void); hollow.scale.set(1.12, 1.5, 0.6); hollow.position.set(0, 0.0, 1.02); H.add(hollow);   // (nothing inside the hood: only dark)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.2, 8, 40), M.cloth); lip.scale.set(1.0, 1.32, 0.9); lip.position.set(0, 0.02, 1.2); lip.castShadow = true; H.add(lip);
    // what hangs from it
    for (let i = 0; i < 20; i++) { const a = Math.PI + (rng() - 0.5) * 4.2, r1 = 1.6 + rng() * 0.5, y1 = 55.5 - rng() * 2, drop = 5 + rng() * 12, out = 1.5 + rng() * 2.5, pts = [];
      pts.push(P3(a, r1 * 0.8, y1 + 0.5)); pts.push(P3(a, r1 + 0.3, y1 - 0.8)); pts.push(P3(a + (rng() - 0.5) * 0.3, r1 + out, y1 - drop * 0.5)); pts.push(P3(a + (rng() - 0.5) * 0.4, coreR(y1 - drop) + 0.4, y1 - drop)); pts.push(P3(a, coreR(y1 - drop) - 0.6, y1 - drop - 1));
      tube(pts, 0.05 + rng() * 0.07, 'rubber'); }
  }

  /* ---------- screens ---------- */
  const SCAN = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 4; const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(0, 2, 4, 2); return c; })();
  function scan(g, w, h) { const p = g.createPattern(SCAN, 'repeat'); g.fillStyle = p; g.fillRect(0, 0, w, h); const v = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, Math.hypot(w, h) * 0.56); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h); }
  // an old tube monitor: w x h is the glass; it faces +z of the group it returns
  function crt(w, h, tex, opt) {
    opt = opt || {}; const g = new THREE.Group(), b = Math.max(0.05, Math.min(w, h) * 0.09), dp = opt.depth || Math.max(0.35, Math.min(w, h) * 0.55);
    const body = new THREE.Mesh(new RoundedBoxGeometry(w + b * 2, h + b * 2, dp * 0.5, 3, b * 0.45), M.bezel); body.position.z = -dp * 0.25; g.add(body);
    const bg = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 0.52, 1, 4, 1); bg.rotateY(Math.PI / 4);
    const back = new THREE.Mesh(bg, M.bezel); back.rotation.x = Math.PI / 2; back.scale.set(w + b * 1.4, dp * 0.7, h + b * 1.4); back.position.z = -dp * 0.5 - dp * 0.35; g.add(back);
    const lipG = []; const lb = (ww, hh, x, y) => { const q = new THREE.BoxGeometry(ww, hh, 0.05 + b * 0.25); q.translate(x, y, 0.02); lipG.push(q); };
    lb(w + b * 0.5, b * 0.25, 0, h / 2 + b * 0.12); lb(w + b * 0.5, b * 0.25, 0, -h / 2 - b * 0.12); lb(b * 0.25, h, -w / 2 - b * 0.12, 0); lb(b * 0.25, h, w / 2 + b * 0.12, 0);
    g.add(new THREE.Mesh(mergeGeometries(lipG, false), M.bezelDark));
    const sg = new THREE.PlaneGeometry(w, h, 14, 10), sp = sg.attributes.position, bulge = Math.min(w, h) * 0.045;
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) / (w / 2), y = sp.getY(i) / (h / 2); sp.setZ(i, bulge * (1 - x * x) * (1 - y * y)); } sg.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: opt.gain || 1.5, roughness: 0.16, metalness: 0 });
    const glass = new THREE.Mesh(sg, mat); glass.position.z = 0.012; g.add(glass);
    for (const m of [body, back]) { m.castShadow = true; m.receiveShadow = true; }
    g.userData.glass = glass; g.userData.body = body; g.userData.depth = dp; return g;
  }
  V.crt = crt; V.scan = scan;
  // where a monitor sits on the mound: angle round it, height, how far proud, then its own turn, tilt (top toward you) and roll
  function mount(mon, th, y, out, yaw, tilt, roll) {
    const p = P3(th, surfR(th, y) + out, y); mon.position.copy(p); mon.rotation.set(tilt || 0, th + (yaw || 0), roll || 0, 'YXZ'); add(mon);
    // its leads, back into the pile
    const dp = mon.userData.depth; mon.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) { const a = new THREE.Vector3((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.4, -dp * 1.1).applyMatrix4(mon.matrixWorld), th2 = th + (rng() - 0.5) * 0.5, y2 = Math.max(0.6, y - 1 - rng() * 3);
      tube([a, a.clone().add(new THREE.Vector3(0, -0.5 - rng(), 0)).lerp(P3(th2, surfR(th2, y2) + 0.8, y2), 0.5), P3(th2, surfR(th2, y2) + 0.3, y2), P3(th2, coreR(y2) - 0.6, y2 - 0.6)], 0.04 + rng() * 0.05, 'rubber'); }
    return mon;
  }
  const PH = '#7dffb0';
  const LOG = ['LUCID CARE  NODE 01', 'SUBJECT  S-0417', 'LINK  NONE', 'RENDER  ........  OK', 'STAMP  FAILED', 'HOOKS  0 / 3', 'RE-ADMIT  QUEUED', 'KERNEL  RUNNING', '> wait', '> wait', 'SESSIONS  1048576', '> ...'];
  const PAINT = {
    // the big screen: the link dial. Broken rings turn and hunt while nothing is plugged in; when the link goes in they close and the middle fills with light.
    dial(g, w, h, t, S) {
      if (S.off >= 1) { g.fillStyle = '#010302'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(125,255,176,0.16)'; g.font = '22px "VT323","Courier New",monospace'; g.textBaseline = 'top'; g.fillText('NO SIGNAL', 18, 14); scan(g, w, h); return; }
      if (S.off > 0) { PAINT.noise(g, w, h, t); return; }
      const cx = w / 2, cy = h * 0.53, L = clamp(S.link, 0, 1), jx = Math.sin(t * 31) > 0.985 ? 6 : 0;
      g.fillStyle = '#020b06'; g.fillRect(0, 0, w, h);
      g.save(); g.translate(cx + jx, cy);
      // the fixed scale round it
      g.strokeStyle = 'rgba(110,255,170,0.5)'; g.lineWidth = 2; g.lineCap = 'butt';
      for (let k = 0; k < 72; k++) { const a = k / 72 * TAU, r1 = k % 6 ? 196 : 206; g.beginPath(); g.moveTo(Math.cos(a) * 186, Math.sin(a) * 186); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke(); }
      // three broken rings, each at its own pace
      const ring = (r, lw, n, gap, sp, al) => { g.lineWidth = lw; g.strokeStyle = `rgba(${Math.round(140 + 95 * L)},255,${Math.round(190 + 55 * L)},${al + (1 - al) * L})`; const gp = gap * (1 - L), a0 = t * sp * (1 - L);
        for (let i = 0; i < n; i++) { g.beginPath(); g.arc(0, 0, r, a0 + (i + gp / 2) / n * TAU, a0 + (i + 1 - gp / 2) / n * TAU); g.stroke(); } };
      ring(166, 10, 3, 0.34, 0.26, 0.55); ring(134, 5, 5, 0.5, -0.43, 0.4); ring(104, 15, 2, 0.42, 0.61, 0.7);
      // the hand that hunts for a line (still once there is one)
      if (L < 1) { const a = t * 1.15; g.strokeStyle = `rgba(180,255,210,${0.55 * (1 - L)})`; g.lineWidth = 2; g.beginPath(); g.moveTo(Math.cos(a) * 58, Math.sin(a) * 58); g.lineTo(Math.cos(a) * 182, Math.sin(a) * 182); g.stroke(); }
      // the middle
      g.strokeStyle = 'rgba(182,255,208,0.9)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke();
      const beat = S.granted ? 0.5 + 0.5 * Math.sin(t * 3.2) : 0; g.fillStyle = `rgba(190,255,215,${0.25 + 0.55 * beat})`; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
      if (L > 0) { const gr = g.createRadialGradient(0, 0, 4, 0, 0, 50 + 160 * L); gr.addColorStop(0, `rgba(240,255,248,${L})`); gr.addColorStop(0.55, `rgba(200,255,225,${0.8 * L})`); gr.addColorStop(1, 'rgba(160,255,200,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 50 + 160 * L, 0, TAU); g.fill(); }
      g.restore();
      // either side: levels that never settle, and figures
      g.fillStyle = 'rgba(110,255,170,0.55)';
      for (let i = 0; i < 9; i++) { const v = 0.25 + 0.75 * Math.abs(Math.sin(t * (0.7 + i * 0.23) + i * 1.9)), y = 132 + i * 30; g.fillRect(20, y, 64 * v, 9); g.fillRect(w - 20 - 64 * Math.abs(Math.sin(t * (0.5 + i * 0.31) + i)), y, 64 * Math.abs(Math.sin(t * (0.5 + i * 0.31) + i)), 9); }
      g.fillStyle = PH; g.font = '22px "VT323","Courier New",monospace'; g.textBaseline = 'top'; g.textAlign = 'left';
      g.fillText('SUBJECT S-0417', 18, 14); g.fillText(S.granted ? 'ROOT' : 'DISCONNECTED', 18, 38); g.textAlign = 'right'; g.fillText('LUCID CARE', w - 18, 14); g.fillText(((Math.floor(t * 7) * 7919) % 100000).toString().padStart(5, '0'), w - 18, 38);
      g.textAlign = 'center'; g.fillText(L >= 1 ? 'LINK  OPEN' : L > 0 ? 'LINK  ...' : S.granted ? (Math.floor(t * 2) % 2 ? 'LINK  READY' : '') : 'LINK  NONE', cx, h - 34); g.textAlign = 'left';
      const y = (t * 46) % (h + 80) - 40; g.fillStyle = 'rgba(160,255,200,0.10)'; g.fillRect(0, y, w, 26);
      if (Math.sin(t * 2.7) > 0.93) { const yy = Math.floor((Math.sin(t * 91) * 0.5 + 0.5) * (h - 30)); g.drawImage(g.canvas, 0, yy, w, 14, 14, yy, w, 14); }
      scan(g, w, h);
    },
    bars(g, w, h, t, S, k) { g.fillStyle = '#020b06'; g.fillRect(0, 0, w, h); g.fillStyle = PH; g.font = '18px "VT323","Courier New",monospace'; g.textBaseline = 'top'; g.fillText('NODE 01   LOAD', 10, 8);
      for (let i = 0; i < 12; i++) { const v = 0.15 + 0.85 * Math.abs(Math.sin(t * (0.9 + i * 0.37) + i * 2.1 + k)), bh = (h - 56) * v; g.fillStyle = v > 0.86 ? '#eafff2' : 'rgba(125,255,176,0.8)'; g.fillRect(12 + i * (w - 24) / 12, h - 16 - bh, (w - 24) / 12 - 5, bh); }
      const y = (t * 30) % (h + 40) - 20; g.fillStyle = 'rgba(160,255,200,0.14)'; g.fillRect(0, y, w, 12); scan(g, w, h); },
    glow(g, w, h, t, S, k) { const f = 0.86 + 0.1 * Math.sin(t * 1.7 + k * 2) + (Math.sin(t * 23 + k) > 0.97 ? -0.3 : 0); g.fillStyle = `rgb(${Math.round(170 * f)},${Math.round(255 * f)},${Math.round(205 * f)})`; g.fillRect(0, 0, w, h);
      const y = (t * 22 + k * 40) % (h + 60) - 30; g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y, w, 18); scan(g, w, h); },
    text(g, w, h, t, S, k) { g.fillStyle = '#020b06'; g.fillRect(0, 0, w, h); g.fillStyle = PH; g.font = '17px "VT323","Courier New",monospace'; g.textBaseline = 'top';
      const o2 = Math.floor(t * 1.5 + k * 3); for (let i = 0; i < 10; i++) g.fillText(LOG[(o2 + i) % LOG.length], 10, 8 + i * 18); if (Math.floor(t * 2) % 2) g.fillRect(10, 8 + 10 * 18, 9, 14); scan(g, w, h); },
    wave(g, w, h, t, S, k) { g.fillStyle = '#020b06'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,220,140,0.3)'; g.lineWidth = 1; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.strokeStyle = '#b4ffd0'; g.lineWidth = 2.5; g.beginPath(); for (let x = 0; x <= w; x += 3) { const y = h / 2 + Math.sin(x * 0.06 + t * 3 + k) * h * 0.2 * Math.sin(t * 0.7 + x * 0.011) + Math.sin(x * 0.31 + t * 9) * 5; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); scan(g, w, h); },
    pulse(g, w, h, t) { g.fillStyle = '#020b06'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b4ffd0'; g.lineWidth = 3; g.beginPath(); const off = (t * 90) % w;
      for (let x = 0; x <= w; x += 2) { const u = ((x + off) % 128) / 128; let y = h * 0.58; if (u > 0.40 && u < 0.44) y -= (u - 0.40) * h * 8; else if (u >= 0.44 && u < 0.48) y += -h * 0.32 + (u - 0.44) * h * 14; else if (u >= 0.48 && u < 0.52) y += h * 0.24 - (u - 0.48) * h * 6; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      g.fillStyle = PH; g.font = '18px "VT323","Courier New",monospace'; g.fillText('S-0417   NO SIGNAL', 10, 22); scan(g, w, h); },
    noise(g, w, h, t) { const im = g.createImageData(w / 2, h / 2), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 190; d[i] = v * 0.5; d[i + 1] = v; d[i + 2] = v * 0.62; d[i + 3] = 255; } g.putImageData(im, 0, 0); g.drawImage(g.canvas, 0, 0, w / 2, h / 2, 0, 0, w, h); scan(g, w, h); },
  };
  const STATE = V.state = { granted: false, link: 0, off: 0, power: 1, dead: false };   // off: the big screen losing its picture (0 on, between: snow, 1 dark); power: the round window's light; dead: no more sparks
  function screen(kind, w, h, px, th, y, out, yaw, tilt, roll, gain, k) {
    const tex = canvasTex(px, Math.round(px * h / w)), mon = crt(w, h, tex, { gain: gain || 1.5 }); mount(mon, th, y, out, yaw, tilt, roll);
    const s = { kind, tex, mon, k: k || 0, w: px, h: Math.round(px * h / w), every: kind === 'dial' ? 0.07 : kind === 'noise' ? 0.09 : kind === 'glow' ? 0.12 : 0.16, t: rng() * 0.2 };
    PAINT[kind](tex.userData.g, s.w, s.h, 0, STATE, s.k); tex.needsUpdate = true; V.screens.push(s); return s;
  }
  const S_MAIN = screen('dial', 4.6, 3.45, 640, 0.07, 7.6, 1.5, 0, 0.24, 0, 1.25); V.main = S_MAIN;
  // the list of names (js/spire.js paints it and makes it something you can look at)
  { const mon = crt(4.2, 1.575, o.listTex, { gain: 1.35, depth: 1.0 }); mount(mon, -0.03, 3.35, 1.25, 0, 0.16, 0); mon.userData.glass.material.roughness = 0.42; V.list = mon; }   // (duller glass: the chair's lamp must not glare over the names)
  screen('bars', 1.7, 1.3, 256, -0.66, 2.7, 1.0, 0.22, 0.10, 0.07, 1.2, 1);
  screen('text', 1.5, 1.15, 256, 0.64, 3.9, 1.0, -0.18, 0.2, -0.2, 1.3, 2);
  const S_G1 = screen('glow', 1.5, 1.4, 128, -0.74, 7.6, 0.9, 0.1, 0.12, -0.1, 1.5, 3);
  const S_G2 = screen('glow', 1.7, 1.55, 128, 0.66, 12.6, 0.9, -0.1, 0.2, 0.12, 1.5, 4);
  const S_G3 = screen('glow', 1.5, 1.4, 128, -0.36, 17.2, 0.8, 0.05, 0.25, 0.05, 1.5, 5);
  screen('wave', 1.4, 1.05, 256, 1.12, 5.6, 0.9, -0.1, 0.12, 0.1, 1.3, 6);
  screen('pulse', 1.6, 1.2, 256, 2.25, 4.8, 0.9, 0, 0.1, -0.08, 1.3, 7);
  screen('noise', 1.3, 1.0, 128, -2.45, 6.8, 0.9, 0, 0.15, 0.1, 1.0, 8);
  const S_G4 = screen('glow', 1.6, 1.4, 128, 2.95, 10.5, 0.9, 0, 0.2, 0, 1.5, 9);
  screen('text', 1.4, 1.05, 256, -1.55, 3.4, 0.9, 0.1, 0.1, 0.06, 1.3, 10);
  screen('wave', 1.3, 1.0, 256, 1.8, 10.2, 0.9, 0, 0.2, -0.1, 1.3, 11);
  // the strip of circuit up the spire's face: traces that carry a slow pulse upward
  {
    const tex = canvasTex(256, 1024, (g, w, h) => { g.fillStyle = '#010503'; g.fillRect(0, 0, w, h); const r3 = mulberry(77); g.strokeStyle = '#9dffc4'; g.fillStyle = '#c8ffe0'; g.lineCap = 'round';
      for (let i = 0; i < 9; i++) { let x = 28 + i * 25, y = h; g.lineWidth = i % 3 ? 4 : 7; g.beginPath(); g.moveTo(x, y); while (y > 20) { const s = 30 + r3() * 120; y -= s; g.lineTo(x, y); if (r3() < 0.45 && y > 60) { const nx = clamp(x + (r3() < 0.5 ? -25 : 25), 16, w - 16); y -= Math.abs(nx - x); g.lineTo(nx, y); x = nx; } if (r3() < 0.2) break; } g.stroke(); g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); }
      for (let i = 0; i < 40; i++) { g.fillRect(12 + r3() * (w - 24), r3() * h, 5, 5); } });
    const hgt = 5.4, wdt = 1.35, y0 = 13.2, g = new THREE.PlaneGeometry(wdt, hgt, 1, 12), slope = Math.atan((coreR(y0 - hgt / 2) - coreR(y0 + hgt / 2)) / hgt);
    const mat = new THREE.MeshStandardMaterial({ color: 0x020403, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0.4 });
    const strip = new THREE.Mesh(g, mat); strip.position.copy(P3(0.05, surfR(0.05, y0) + 1.0, y0)); strip.rotation.set(-slope, 0.05, 0, 'YXZ'); add(strip); V.strip = strip;
    const back = new THREE.Mesh(new THREE.BoxGeometry(wdt + 0.3, hgt + 0.3, 0.5), M.box); back.position.set(0, 0, -0.27); strip.add(back); back.castShadow = true;
  }
  // their light: the two big ones as glowing rectangles, the blank ones as small lamps
  {
    const ph = new THREE.Color(0.36, 1.0, 0.52);
    const ra = (mon, w, h, k) => { const L = new THREE.RectAreaLight(ph, k, w, h); mon.add(L); L.position.set(0, 0, 0.12); L.rotation.y = Math.PI; return L; };
    V.lights.main = ra(S_MAIN.mon, 4.6, 3.45, 4.2); V.lights.list = ra(V.list, 4.2, 1.575, 3.2);
    const lamp = (s, k) => { const L = new THREE.PointLight(ph, k, 22, 2); s.mon.add(L); L.position.set(0, 0, 0.9); return L; };
    V.lights.glow = [lamp(S_G1, 30), lamp(S_G2, 36), lamp(S_G3, 30), lamp(S_G4, 30)];
    const wp = (obj, z) => obj.localToWorld(new THREE.Vector3(0, 0, z));
    scene.updateMatrixWorld(true);
    V.points.push({ pos: wp(S_MAIN.mon, 1.2), color: new THREE.Color(0.10, 0.30, 0.16), soft: 5 }, { pos: wp(V.list, 0.9), color: new THREE.Color(0.06, 0.17, 0.10), soft: 4 },
      { pos: wp(S_G1.mon, 0.7), color: new THREE.Color(0.03, 0.09, 0.05), soft: 2 }, { pos: wp(S_G2.mon, 0.7), color: new THREE.Color(0.035, 0.10, 0.055), soft: 2 }, { pos: wp(S_G3.mon, 0.7), color: new THREE.Color(0.03, 0.09, 0.05), soft: 2 });
    V.sparkPoint = { pos: new THREE.Vector3(0, -999, 0), color: new THREE.Color(0.10, 0.19, 0.24), soft: 1.6, k: 0 }; V.points.push(V.sparkPoint);
  }

  /* ---------- finish the cables ---------- */
  for (const kind of ['conduit', 'rubber', 'braid']) { if (!cables[kind].length) continue; const m = new THREE.Mesh(mergeGeometries(cables[kind], false), M[kind]); m.castShadow = true; m.receiveShadow = true; add(m); V['cab_' + kind] = m; for (const g of cables[kind]) g.dispose(); }

  /* ---------- the door's bulkhead: iron set into the cage where you came in ---------- */
  {
    const parts = []; const bx = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); parts.push(b); };
    bx(3.2, 5.4, 0.5, -3.4, 2.7, 6.45); bx(3.2, 5.4, 0.5, 3.4, 2.7, 6.45); bx(3.6, 1.8, 0.5, 0, 4.5, 6.45);           // either side and over the opening (3.6 x 3.6)
    bx(0.3, 3.9, 0.7, -1.95, 1.95, 6.3); bx(0.3, 3.9, 0.7, 1.95, 1.95, 6.3); bx(4.2, 0.3, 0.7, 0, 3.75, 6.3);          // the frame
    bx(10.4, 0.35, 0.9, 0, 5.55, 6.45); for (const s of [-1, 1]) bx(0.4, 5.6, 0.9, s * 5.1, 2.8, 6.5);                 // a cap and two posts
    const m = new THREE.Mesh(mergeGeometries(parts, false), M.box); m.receiveShadow = true; add(m);
  }

  /* ---------- motes in the air ---------- */
  {
    const N = 1100, pos = new Float32Array(N * 3), seed = new Float32Array(N * 4); let i = 0;
    const clusters = []; for (let k = 0; k < 12; k++) { const a = rng() * TAU, y = 30 + rng() * 30, r = Math.min(domeR(y) - 3, 12 + rng() * 14); clusters.push(P3(a, r, y)); }
    const gauss = () => (rng() + rng() + rng() - 1.5) * 1.3;
    for (; i < N; i++) {
      let p, kind;
      if (i < N * 0.55) { const c = clusters[Math.floor(rng() * clusters.length)]; p = new THREE.Vector3(c.x + gauss() * 2.2, c.y + gauss() * 3.4, c.z + gauss() * 2.2); kind = 0; }
      else { const a = rng() * TAU, r = Math.sqrt(rng()) * 28; p = P3(a, r, rng() * 46); kind = 1; }
      pos.set([p.x, p.y, p.z], i * 3); seed.set([rng(), rng(), rng(), kind], i * 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: 600 } },
      vertexShader: `attribute vec4 seed; uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position;
        if (seed.w > 0.5) p.y = mod(p.y + uTime * (0.10 + seed.x * 0.22), 46.0);
        p.x += sin(uTime * (0.15 + seed.y * 0.2) + seed.z * 40.0) * 0.5; p.z += cos(uTime * (0.13 + seed.x * 0.2) + seed.y * 40.0) * 0.5; p.y += sin(uTime * 0.21 + seed.x * 30.0) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float sz = (seed.w > 0.5 ? 0.035 : 0.10) + (seed.w > 0.5 ? 0.07 : 0.14) * seed.x * seed.x; gl_PointSize = max(1.0, uPx * sz / max(0.3, -mv.z));
        vA = (0.45 + 0.55 * sin(uTime * (0.8 + seed.y * 2.6) + seed.z * 50.0)) * (seed.w > 0.5 ? 0.5 : 1.0) * smoothstep(0.4, 2.5, -mv.z) * min(1.0, uPx * sz / max(0.3, -mv.z)); }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(0.95, 1.0, 0.72) * a * a * vA * 2.4, 1.0); }` });
    const pm = new THREE.Points(g, mat); pm.frustumCulled = false; pm.userData.noAO = true; add(pm); V.motes = pm;
  }

  /* ---------- sparks ---------- */
  const SP = { sites: [], lights: [] };
  {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 5.2, 6.4) });
    const site = (pos, reach) => {
      const s = { pos, on: 0, wait: 1 + rng() * 7, flick: 0, cur: -1, v: [] };
      for (let k = 0; k < 5; k++) { const pts = [pos.clone()], n = 5 + Math.floor(rng() * 4), dir = new THREE.Vector3(rng() - 0.5, rng() - 0.3, rng() - 0.5).normalize().multiplyScalar(reach / n); let p = pos.clone();
        for (let j = 0; j < n; j++) { p = p.clone().add(dir).add(new THREE.Vector3((rng() - 0.5), (rng() - 0.5), (rng() - 0.5)).multiplyScalar(reach * 0.22)); pts.push(p); }
        const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), n * 3, 0.016 + reach * 0.004, 4, false), mat); m.visible = false; m.userData.noAO = true; add(m); s.v.push(m); }
      SP.sites.push(s);
    };
    scene.updateMatrixWorld(true);
    for (const s of V.screens) if (s.kind !== 'dial' && rng() < 0.75) site(s.mon.localToWorld(new THREE.Vector3((rng() < 0.5 ? -1 : 1) * 0.9, (rng() - 0.5) * 0.8, -0.3)), 1.2 + rng() * 1.2);
    site(S_MAIN.mon.localToWorld(new THREE.Vector3(-2.7, -1.2, -0.4)), 2.2); site(S_MAIN.mon.localToWorld(new THREE.Vector3(2.7, 1.0, -0.4)), 2.0);
    for (let i = 0; i < 5; i++) { const a = ARCH[Math.floor(rng() * ARCH.length)]; site(a.c.getPoint(0.25 + rng() * 0.5), 2.5 + rng() * 2.5); }
    for (let i = 0; i < 2; i++) { const L = new THREE.PointLight(0xbfe6ff, 0, 30, 2); add(L); SP.lights.push(L); }
    V.sparks = SP;
  }

  /* ---------- where you can walk ---------- */
  // the mound's foot, the glass, and (o.racks) the stretches of wall the robots hang along
  V.clamp = function (pos) {
    const dx = pos.x, dz = pos.z - CZ, r = Math.hypot(dx, dz) || 1e-3, th = Math.atan2(dx, dz);
    let rmax = RV - 1.4; for (const k of (o.racks || [])) rmax -= (rmax - k.r) * (1 - sstep(k.half, k.half + 0.07, Math.abs(wrap(th - k.a))));
    const rmin = rIn(th), rr = clamp(r, rmin, rmax);
    if (rr !== r) { pos.x = dx / r * rr; pos.z = CZ + dz / r * rr; }
  };
  V.rIn = rIn;

  /* ---------- every frame ---------- */
  let rr = 0;
  V.tick = function (dt, time, camera) {
    V.shell.material.uniforms.uTime.value = time;
    // the screens repaint in turn, a few a frame
    for (let n = 0; n < 2; n++) { const s = V.screens[rr = (rr + 1) % V.screens.length]; if (time - s.t >= s.every) { s.t = time; PAINT[s.kind](s.tex.userData.g, s.w, s.h, time, STATE, s.k); s.tex.needsUpdate = true; } }
    if (time - S_MAIN.t >= S_MAIN.every) { S_MAIN.t = time; PAINT.dial(S_MAIN.tex.userData.g, S_MAIN.w, S_MAIN.h, time, STATE, 0); S_MAIN.tex.needsUpdate = true; }
    V.strip.material.emissiveIntensity = (1.0 + 0.35 * Math.sin(time * 2.1)) * STATE.power;
    V.motes.material.uniforms.uTime.value = time;
    { const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); V.motes.material.uniforms.uPx.value = sz.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fovEff || camera.fov) / 2)); }
    // the window breathes, very slightly
    const breathe = 0.95 + 0.05 * Math.sin(time * 0.6) + 0.02 * Math.sin(time * 2.3);
    const pw = STATE.power;
    V.lights.spot.intensity = V.spotBase * breathe * (1 + STATE.link * 1.6) * pw; V.oculus.material.color.setRGB(2.3, 3.6, 3.2).multiplyScalar(breathe * (1 + STATE.link * 1.2) * pw); V.shell.material.uniforms.uGlow.value = breathe * (1 + STATE.link * 0.6) * pw;
    // sparks
    let li = 0; V.sparkPoint.k = 0;
    for (const s of SP.sites) {
      if (s.on > 0) {
        s.on -= dt; s.flick -= dt;
        if (s.flick <= 0) { s.flick = 0.03 + Math.random() * 0.04; if (s.cur >= 0) s.v[s.cur].visible = false; s.cur = Math.random() < 0.8 ? Math.floor(Math.random() * s.v.length) : -1; if (s.cur >= 0) s.v[s.cur].visible = true; }
        if (s.cur >= 0 && li < SP.lights.length) { const L = SP.lights[li++]; L.position.copy(s.pos); L.intensity = 50 + Math.random() * 70; V.sparkPoint.pos.copy(s.pos); V.sparkPoint.k = 1; }
        if (s.on <= 0) { if (s.cur >= 0) s.v[s.cur].visible = false; s.cur = -1; s.wait = 2 + Math.random() * 9; }
      } else if (!STATE.dead) { s.wait -= dt; if (s.wait <= 0) { s.on = 0.08 + Math.random() * 0.3; s.flick = 0; if (V.onSpark) V.onSpark(s.pos); } }
    }
    for (; li < SP.lights.length; li++) SP.lights[li].intensity = 0;
  };
  // (for the warm-up: everything that will ever be drawn, shown once)
  V.showAll = function (on) { for (const s of SP.sites) for (const m of s.v) m.visible = on; if (!on) for (const s of SP.sites) s.cur = -1; };
  return V;
}
