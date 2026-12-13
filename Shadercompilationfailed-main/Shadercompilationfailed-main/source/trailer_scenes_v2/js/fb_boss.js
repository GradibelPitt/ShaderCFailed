// The final boss (js/finalboss.js drives it): the Grafted Mother. A towering angelic figure grown out of the machine: a column of cables
// rises from the deck and opens into a gown of long white-metal blades; above it a slender body of red wet sinew under plates of white
// chrome (polished like porcelain), a breastplate split down the front over a burning core, high pauldrons, long arms ending in blade
// claws, a long neck, a tall faceless helm with a vertical slit of eyes, horns swept back, a halo of blades behind the head, and three
// pairs of wings made of blade-feathers (white metal, an inner rank of sinew), which it strikes and sweeps with. ~44 m tall at K = 2.3.
// Boss space: +z is its front (it turns to face you), y up from the deck.
'use strict';
import * as THREE from 'three';
import { mergeGeometries as mergeRaw } from 'three/addons/utils/BufferGeometryUtils.js';
// merging shapes made different ways (extruded, swept, primitive): bring them all to the same plain form first
// degenerate triangles (a tube narrowed to a point) give zero normals, and a zero normal lit gives NaN, which bloom smears into black squares
function fixNormals(g) { const n = g.attributes.normal; if (!n) return g; for (let i = 0; i < n.count; i++) { const x = n.getX(i), y = n.getY(i), z = n.getZ(i), l = Math.hypot(x, y, z); if (!(l > 1e-6)) n.setXYZ(i, 0, 1, 0); else n.setXYZ(i, x / l, y / l, z / l); } return g; }
function mergeGeometries(list) {
  return mergeRaw(list.map((g) => { let h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') h.deleteAttribute(k);
    if (!h.attributes.uv) { const p = h.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getZ(i)) * 0.37; uv[i * 2 + 1] = p.getY(i) * 0.37 + p.getX(i) * 0.11; } h.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); } if (!h.attributes.normal) h.computeVertexNormals(); fixNormals(h); h.morphAttributes = {}; return h; }));
}
import { normalFromHeight } from './bossarena.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// lumps: push each vertex in or out along its direction from the middle, by a smooth wobble
function lumpy(g, amp, freq, seed) {
  const p = g.attributes.position, v = new V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * freq + seed) * Math.sin(v.y * freq * 1.3 + seed * 2.1) * Math.sin(v.z * freq * 0.9 + seed * 3.7) + 0.5 * Math.sin(v.y * freq * 3.1 + seed); v.multiplyScalar(1 + amp * n); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
function tube(pts, r, seg = 24, rs = 8) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rs, false); }

function fleshTextures() {
  const R = mulberry32(31), S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#4a120e'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, r = 10 + R() * 60, rg = g.createRadialGradient(x, y, 0, x, y, r); const dk = R() < 0.5; rg.addColorStop(0, dk ? 'rgba(20,3,3,0.5)' : 'rgba(140,40,32,0.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.strokeStyle = 'rgba(200,120,100,0.12)'; for (let i = 0; i < 120; i++) { g.lineWidth = 1 + R() * 2; g.beginPath(); const x = R() * S, y = R() * S; g.moveTo(x, y); g.bezierCurveTo(x + R() * 60 - 30, y + 40, x + R() * 60 - 30, y + 80, x + R() * 40 - 20, y + 120); g.stroke(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  // veins: branching lines, glowing
  const e = document.createElement('canvas'); e.width = e.height = S; const eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  const branch = (x, y, a, w, n) => { for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9; eg.lineWidth = w; eg.beginPath(); eg.moveTo(x, y); eg.lineTo(nx, ny); eg.stroke(); x = nx; y = ny; a += (R() - 0.5) * 0.7; w *= 0.97; if (R() < 0.08 && w > 0.8) branch(x, y, a + (R() < 0.5 ? 0.8 : -0.8), w * 0.7, n - i); } };
  eg.strokeStyle = '#ff6040'; eg.shadowColor = '#ff2000'; eg.shadowBlur = 6; eg.lineCap = 'round';
  for (let k = 0; k < 26; k++) branch(R() * S, R() * S, R() * TAU, 2 + R() * 3, 30 + Math.floor(R() * 40));
  const em = new THREE.CanvasTexture(e); em.colorSpace = THREE.SRGBColorSpace; em.wrapS = em.wrapT = THREE.RepeatWrapping;
  // the surface: lumps, folds and the veins standing up out of it, for the normal map (wet: the clearcoat does the rest)
  const h = document.createElement('canvas'); h.width = h.height = S; const hg = h.getContext('2d'); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) { const x = R() * S, y = R() * S, r = 4 + R() * 40, rg = hg.createRadialGradient(x, y, 0, x, y, r); const up = R() < 0.6; rg.addColorStop(0, up ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)'); rg.addColorStop(1, 'rgba(128,128,128,0)'); hg.fillStyle = rg; hg.fillRect(x - r, y - r, r * 2, r * 2); }
  hg.strokeStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 160; i++) { hg.lineWidth = 1 + R() * 3; hg.beginPath(); const x = R() * S, y = R() * S; hg.moveTo(x, y); hg.bezierCurveTo(x + R() * 80 - 40, y + 30, x + R() * 80 - 40, y + 70, x + R() * 60 - 30, y + 110); hg.stroke(); }
  hg.filter = 'blur(1.5px) grayscale(1) brightness(1.6)'; hg.globalCompositeOperation = 'lighter'; hg.drawImage(e, 0, 0); hg.filter = 'none'; hg.globalCompositeOperation = 'source-over';
  const nm = normalFromHeight(h, 5);
  for (const t of [map, em, nm]) t.repeat.set(3, 3);
  return { map, em, nm };
}

export function buildBoss(scene, env) {
  const R1 = mulberry32(666), rr = (a, b) => a + R1() * (b - a);
  const FT = fleshTextures();
  // the white metal's seams and scratches
  const PT = (() => { const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#303030'; g.lineWidth = 3; for (let i = 0; i < 14; i++) { g.beginPath(); const y = R1() * S; g.moveTo(0, y); for (let x = 0; x <= S; x += 64) g.lineTo(x, y + (R1() - 0.5) * 30); g.stroke(); }
    for (let i = 0; i < 10; i++) { g.beginPath(); const x = R1() * S; g.moveTo(x, 0); g.lineTo(x + (R1() - 0.5) * 60, S); g.stroke(); }
    g.strokeStyle = 'rgba(200,200,200,0.5)'; g.lineWidth = 1; for (let i = 0; i < 400; i++) { g.beginPath(); const x = R1() * S, y = R1() * S, a = R1() * 6.28, l = 4 + R1() * 30; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    const r = document.createElement('canvas'); r.width = r.height = S; const rg = r.getContext('2d'); rg.fillStyle = 'rgb(0,90,0)'; rg.fillRect(0, 0, S, S); rg.globalAlpha = 0.5; rg.filter = 'blur(6px)'; rg.drawImage(c, 0, 0);
    const rm = new THREE.CanvasTexture(r); rm.wrapS = rm.wrapT = THREE.RepeatWrapping;
    const nm = normalFromHeight(c, 4); nm.repeat.set(2, 2); rm.repeat.set(2, 2); return { nm, rm }; })();
  const M = {
    // wet muscle: a clear wet coat over it, a red sheen at the edges (light through the skin), veins that glow
    flesh: new THREE.MeshPhysicalMaterial({ map: FT.map, emissiveMap: FT.em, emissive: new THREE.Color(1.0, 0.12, 0.06), emissiveIntensity: 0, roughness: 0.5, metalness: 0.0,
      normalMap: FT.nm, normalScale: new THREE.Vector2(1.2, 1.2), clearcoat: 1, clearcoatRoughness: 0.08, clearcoatNormalMap: FT.nm, clearcoatNormalScale: new THREE.Vector2(0.5, 0.5),
      sheen: 1, sheenColor: new THREE.Color(0.9, 0.15, 0.08), sheenRoughness: 0.4, envMap: env, envMapIntensity: 1.0 }),
    // the white metal: polished like porcelain over chrome, seams and fine scratches in it
    porc: new THREE.MeshPhysicalMaterial({ color: 0xe8e2d8, metalness: 0.92, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, normalMap: PT.nm, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: PT.rm, envMap: env, envMapIntensity: 1.4 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.95, roughness: 0.32, normalMap: PT.nm, normalScale: new THREE.Vector2(0.4, 0.4), envMap: env, envMapIntensity: 0.9 }),
    eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }),
    core: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.01, 0.0) }),
    crownGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }),
  };
  const BOSS = new THREE.Group(); scene.add(BOSS);
  const TORSO = new THREE.Group(); TORSO.position.set(0, 7, 0); BOSS.add(TORSO);   // pivots at the waist of the gown (breathes, leans)
  const add = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; (parent || TORSO).add(m); return m; };
  const T = (g, x, y, z) => { g.translate(x, y - 7, z); return g; };   // torso space: heights given from the deck
  // a tube that narrows along its length
  function taper(pts, r0, r1, seg = 24, rs = 8) {
    const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, seg, 1, rs, false), p = g.attributes.position, v = new V3(), c = new V3();
    for (let i = 0; i <= seg; i++) { const t = i / seg, r = r0 + (r1 - r0) * t; curve.getPointAt(t, c); for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
    g.computeVertexNormals(); fixNormals(g); return g;
  }
  // a blade: a long flat diamond, a little thick, along +y from 0 to 1
  const BLADE = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.07, 0); sh.lineTo(-0.15, 0.28); sh.lineTo(-0.02, 0.96); sh.lineTo(0, 1); sh.lineTo(0.11, 0.34); sh.lineTo(0.06, 0); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 }); g.translate(0, 0, -0.0175); g.computeVertexNormals(); return g; })();

  /* the column of cables out of the deck, flesh among them */
  {
    const rub = [], fl = [];
    for (let k = 0; k < 34; k++) {
      const a0 = k / 34 * TAU, r0 = rr(1.8, 3.3), tw = rr(0.5, 1.2) * (k % 2 ? 1 : -1), pts = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10, r = r0 * (1 - t * 0.5) + Math.sin(t * 9 + k) * 0.12 + (i === 0 ? 0.9 : 0), a = a0 + tw * t; pts.push(new V3(Math.cos(a) * r, -0.3 + t * 7.4, Math.sin(a) * r)); }
      (k % 4 === 0 ? fl : rub).push(tube(pts, rr(0.12, 0.26), 30, 7));
    }
    add(mergeGeometries(rub), M.iron, BOSS); add(mergeGeometries(fl), M.flesh, BOSS);
    const creep = []; for (let k = 0; k < 44; k++) { const a = R1() * TAU, r = rr(2.6, 4.2), s = rr(0.3, 0.9); const g = new THREE.SphereGeometry(1, 12, 8); g.scale(s * 1.6, s * 0.35, s); g.rotateY(-a); g.translate(Math.cos(a) * r, 0, Math.sin(a) * r); creep.push(g); }
    add(mergeGeometries(creep), M.flesh, BOSS);
  }
  /* the gown: long blades flaring out from the waist down over the cables; sinew under them */
  {
    add(T(lumpy(new THREE.CylinderGeometry(0.8, 2.3, 4.2, 32, 6, true), 0.05, 3, 2), 0, 8.1, 0), M.flesh);
    const pl = [];
    for (let k = 0; k < 30; k++) { const a = k / 30 * TAU + (k % 2) * 0.05, len = 4.6 + (k % 3) * 0.7 + (Math.abs(Math.sin(a)) < 0.3 ? 0 : 0.4); const g = BLADE.clone(); g.rotateZ(Math.PI); g.scale(3.2, len, 1.3);
      g.rotateX(-0.42); g.translate(0, 0, 0.95); g.rotateY(-a + Math.PI / 2); g.translate(0, 10.0 - 7, 0); pl.push(g); }
    for (let k = 0; k < 3; k++) { const g = new THREE.TorusGeometry(0.85 + k * 0.08, 0.1, 6, 40); g.rotateX(Math.PI / 2); T(g, 0, 9.6 + k * 0.28, 0); pl.push(g); }
    add(mergeGeometries(pl), M.porc);
  }
  /* the body: a narrow waist of sinew, a split breastplate over the core, plates down the belly, a spine of blades behind */
  const CORE_L = new V3(0, 11.5 - 7, 0.78);
  {
    add(T(lumpy((() => { const g = new THREE.SphereGeometry(1, 32, 24); g.scale(0.95, 1.9, 0.75); return g; })(), 0.05, 3.5, 1), 0, 11.2, 0), M.flesh);
    const gap = 0.42, bp = new THREE.SphereGeometry(1, 40, 24, Math.PI / 2 + gap, TAU - gap * 2, 0.15, Math.PI * 0.62); bp.scale(1.3, 1.65, 1.0); T(bp, 0, 11.9, 0.05);
    const parts = [bp];
    for (let k = 0; k < 4; k++) { const g = new THREE.SphereGeometry(1, 28, 6, Math.PI / 2 + 0.25, TAU - 0.5, Math.PI * 0.45, Math.PI * 0.1); g.scale(0.95 - k * 0.04, 1.0, 0.78); T(g, 0, 10.3 - k * 0.32, 0.02); parts.push(g); }
    for (let i = 0; i < 9; i++) { const g = BLADE.clone(); g.scale(2.4, 1.4 + Math.sin(i / 8 * Math.PI) * 0.8, 1.5); g.rotateX(-2.3); T(g, 0, 9.8 + i * 0.6, -0.72); parts.push(g); }
    // pauldrons, high, with blades swept up
    for (const sx of [-1, 1]) {
      const g = new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI * 0.5); g.scale(0.95, 0.6, 0.85); g.rotateZ(-sx * 0.45); T(g, sx * 1.45, 13.15, -0.05); parts.push(g);
      for (let i = 0; i < 4; i++) { const b = BLADE.clone(); b.scale(2.2, 2.4 - i * 0.35, 1.5); b.rotateZ(-sx * (0.25 + i * 0.28)); b.rotateX(-0.25); T(b, sx * (1.55 + i * 0.18), 13.35 - i * 0.08, -0.2 - i * 0.12); parts.push(b); }
    }
    add(mergeGeometries(parts), M.porc);
  }
  const core = add(new THREE.SphereGeometry(0.5, 24, 16), M.core); core.position.copy(CORE_L); core.castShadow = false;
  const coreLight = new THREE.PointLight(0xff3a18, 0, 26, 1.6); coreLight.position.copy(CORE_L).add(new V3(0, 0, 1.0)); TORSO.add(coreLight);
  /* the arms: long, sinew under white plates, three blade claws at each hand; they hang a little forward */
  const ARMS = [];
  for (const sx of [-1, 1]) {
    const A = new THREE.Group(); A.position.set(sx * 1.75, 13.0 - 7, 0); TORSO.add(A); ARMS.push(A);
    const sh = new V3(0, 0, 0), el = new V3(sx * 0.75, -2.9, 0.35), wr = new V3(sx * 0.35, -5.6, 1.45);
    add(taper([sh, sh.clone().lerp(el, 0.5).add(new V3(sx * 0.1, 0, 0)), el], 0.34, 0.26, 16, 10), M.flesh, A);
    add(taper([el, el.clone().lerp(wr, 0.5), wr], 0.26, 0.17, 16, 10), M.flesh, A);
    const pl = [];
    { const g = new THREE.CylinderGeometry(0.36, 0.3, 2.0, 16, 1, true, -0.5, 4.2); g.translate(0, -1.0, 0); const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), el.clone().normalize()); g.applyQuaternion(q); pl.push(g); }
    { const g = new THREE.CylinderGeometry(0.29, 0.2, 2.2, 16, 1, true, -0.5, 4.4); g.translate(0, -1.1, 0); const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), wr.clone().sub(el).normalize()); g.applyQuaternion(q); g.translate(el.x, el.y, el.z); pl.push(g); }
    { const g = new THREE.SphereGeometry(0.33, 16, 10); g.translate(el.x, el.y, el.z); pl.push(g); }
    for (let i = 0; i < 3; i++) { const b = BLADE.clone(); b.rotateZ(Math.PI); b.scale(1.8, 2.2 - Math.abs(i - 1) * 0.4, 1.4); b.rotateX(0.35); b.rotateZ(sx * (i - 1) * 0.22); b.translate(wr.x + sx * (i - 1) * 0.12, wr.y, wr.z + 0.05); pl.push(b); }
    add(mergeGeometries(pl), M.porc, A);
  }
  /* the head on a long neck: a tall faceless helm, a slit of eyes down its front, horns swept back, a crest, and the halo behind */
  const HEAD = new THREE.Group(); HEAD.position.set(0, 13.7 - 7, -0.05); TORSO.add(HEAD);   // pivots at the base of the neck
  const EYES = [];
  {
    const neck = []; for (let i = 0; i < 7; i++) { const g = new THREE.TorusGeometry(0.34 - i * 0.012, 0.07, 8, 20); g.rotateX(Math.PI / 2 + 0.2); g.translate(0, 0.25 + i * 0.27, i * 0.05); neck.push(g); }
    add(mergeGeometries(neck), M.porc, HEAD);
    add((() => { const g = new THREE.CylinderGeometry(0.24, 0.32, 2.1, 14); g.rotateX(0.2); g.translate(0, 1.0, 0.18); return g; })(), M.flesh, HEAD);
    const helm = (() => { const g = new THREE.SphereGeometry(1, 40, 30); g.scale(0.52, 1.25, 0.72); const p = g.attributes.position, v = new V3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.z > 0) v.x *= 1 - 0.35 * (v.z / 0.72); if (v.y > 0.4) v.z -= (v.y - 0.4) * 0.35; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); g.translate(0, 3.05, 0.45); return g; })();
    const ridge = new THREE.BoxGeometry(0.06, 1.9, 0.08); ridge.rotateX(0.12); ridge.translate(0, 3.3, 1.12);
    const parts = [helm, ridge];
    for (const sx of [-1, 1]) {
      parts.push(taper([new V3(sx * 0.32, 3.6, 0.3), new V3(sx * 0.62, 4.3, -0.3), new V3(sx * 0.82, 5.2, -1.2), new V3(sx * 0.7, 6.3, -1.9), new V3(sx * 0.45, 7.0, -2.2)], 0.17, 0.02, 30, 8));
      parts.push(taper([new V3(sx * 0.4, 2.7, 0.2), new V3(sx * 0.8, 2.9, -0.4), new V3(sx * 1.25, 3.6, -1.0), new V3(sx * 1.4, 4.3, -1.3)], 0.1, 0.015, 20, 6));
    }
    for (let i = 0; i < 5; i++) { const b = BLADE.clone(); b.scale(1.6, 1.6 + (2 - Math.abs(i - 2)) * 0.5, 1.2); b.rotateX(-0.5); b.rotateZ((i - 2) * 0.22); b.translate((i - 2) * 0.1, 4.0, 0.25); parts.push(b); }
    add(mergeGeometries(parts), M.porc, HEAD);
    // the eyes: a vertical slit of them in a strip of sinew down the front of the helm
    add((() => { const g = new THREE.CapsuleGeometry(0.1, 0.9, 4, 10); g.scale(1, 1, 0.5); g.rotateX(0.12); g.translate(0, 3.05, 1.1); return g; })(), M.flesh, HEAD);
    const eg = new THREE.SphereGeometry(0.06, 10, 8);
    [[0, 3.5], [0, 3.36], [0, 3.22], [0, 3.06], [0, 2.9], [0, 2.76], [0, 2.62]].forEach(([x, y], i) => { const m = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) })); m.position.set(x, y, 1.15 + (y - 3.05) * 0.12); m.scale.set(i === 3 ? 1.6 : 1.1, i === 3 ? 1.3 : 0.8, 1); HEAD.add(m); EYES.push(m); });
    // the halo: a great thin ring behind the head with blades on its rim, and a ring of light inside it
    const H = []; { const g = new THREE.TorusGeometry(2.7, 0.07, 8, 96); H.push(g); const g2 = new THREE.TorusGeometry(2.45, 0.03, 6, 96); H.push(g2);
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, b = BLADE.clone(); b.scale(1.3, 0.7 + (i % 2) * 0.55, 1); b.translate(0, 2.72, 0); b.rotateZ(a); H.push(b); } }
    const halo = new THREE.Group(); halo.position.set(0, 3.3, -1.5); halo.rotation.x = -0.22; HEAD.add(halo);
    add(mergeGeometries(H), M.porc, halo);
    add(new THREE.TorusGeometry(2.58, 0.022, 6, 128), M.crownGlow, halo).castShadow = false;
  }
  /* cables from its back up into the hub overhead: it hangs from them */
  {
    const g = []; for (let k = 0; k < 5; k++) { const sx = (k - 2) * 0.4, top = new V3(sx * 4 + rr(-1, 1), 36, -4 + rr(-2, 2)); g.push(tube([new V3(sx, 12.5, -0.9), new V3(sx * 1.4, 16, -2.6), new V3(sx * 2.2, 24, -3.6), top], rr(0.1, 0.18), 40, 8)); }
    const m = new THREE.Mesh(mergeGeometries(g), M.iron); m.castShadow = true; BOSS.add(m);
  }

  /* ---------- the wings ---------- */
  // Three pairs from the shoulder blades. Each is a spine (a curve from its root to its tip, laid as segments) carrying blade-feathers that
  // hang off it, longest toward the tip; the outer ranks white metal, the inner rank sinew. js/finalboss.js moves the tip (spread and
  // beating, folded round the body as a cloak, striking down, sweeping the floor); `low` says how much the wing comes down to the tip.
  const NSEG = 14, NF = 3;
  const SPG = (() => { const g = new THREE.CylinderGeometry(0.85, 1, 1, 10, 1, false); g.translate(0, 0.5, 0); return g; })();
  const TIPG = (() => { const g = BLADE.clone(); g.scale(2.2, 1, 2.2); return g; })();
  const ROOTS = [];
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, tier = Math.floor(i / 2); ROOTS.push({ p: new V3(s * (0.9 - tier * 0.05), [13.1, 12.3, 11.4][tier] - 7, -0.85), s, tier }); }
  const _a = new V3(), _b = new V3(), _d = new V3(), _t = new V3(), _h = new V3(), _z = new V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sc = new V3(), Y = new V3(0, 1, 0);
  function makeWing(i, rootFn) {
    const g = new THREE.Group(); scene.add(g);
    const spine = new THREE.InstancedMesh(SPG, M.porc, NSEG); spine.castShadow = true; spine.frustumCulled = false; g.add(spine);
    const fw = new THREE.InstancedMesh(BLADE, M.porc, NSEG * 2), ff = new THREE.InstancedMesh(BLADE, M.iron, NSEG); for (const m of [fw, ff]) { m.castShadow = true; m.frustumCulled = false; g.add(m); }
    const tip = new THREE.Mesh(TIPG, M.porc); tip.castShadow = true; tip.frustumCulled = false; g.add(tip);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.3, 0.1) })); glow.visible = false; g.add(glow);
    const R = ROOTS[i % 6];
    return { i, g, spine, fw, ff, tip, glow, rootFn, s: R ? R.s : 1, tier: R ? R.tier : 0, base: new V3(), out: new V3(1, 0, 0), back: new V3(0, 0, -1), tipP: new V3(), c1: new V3(), c2: new V3(), pts: [], r0: 0.34, r1: 0.08, flen: [2.2, 1.9, 1.4][R ? R.tier : 0], low: 0, mode: 'idle', t: 0, live: true };
  }
  const bez = (p0, p1, p2, p3, t, out) => { const u = 1 - t; return out.set(0, 0, 0).addScaledVector(p0, u * u * u).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(p3, t * t * t); };
  // lay a wing along its curve. low 0: arched up from the root (the "elbow" high), down to the tip; 1: driven down to the tip
  function layWing(w, time, K) {
    const B = w.base, Tp = w.tipP, L = B.distanceTo(Tp);
    _d.subVectors(Tp, B).setY(0); const hz = _d.length(); if (hz > 1e-3) _d.multiplyScalar(1 / hz); else _d.copy(w.out);
    w.c1.copy(B).addScaledVector(_d, L * 0.3).addScaledVector(Y, L * (0.42 - 0.2 * w.low));
    w.c2.copy(Tp).addScaledVector(_d, -L * 0.18 * (1 - w.low)).addScaledVector(Y, L * (0.28 * (1 - w.low) + 0.35 * w.low));
    const pts = w.pts; pts.length = NSEG + 1;
    for (let k = 0; k <= NSEG; k++) { const t = k / NSEG; pts[k] = bez(B, w.c1, w.c2, Tp, t, pts[k] || new V3()); pts[k].y += Math.sin(time * 1.3 - t * 3 + w.i) * 0.25 * t * K * (1 - w.low); }
    for (let k = 0; k < NSEG; k++) {
      const a = pts[k], b = pts[k + 1], t = k / NSEG; _t.subVectors(b, a); const len = _t.length(); _t.multiplyScalar(1 / Math.max(len, 1e-4));
      const r = (w.r0 + (w.r1 - w.r0) * t) * K; _q.setFromUnitVectors(Y, _t); _m.compose(a, _q, _sc.set(r, len * 1.04, r)); w.spine.setMatrixAt(k, _m);
      // which way the feathers hang: down and back, square to the spine, swept out toward the tip
      _h.set(0, -1, 0).addScaledVector(w.back, 0.55); _h.addScaledVector(_t, -_h.dot(_t)); if (_h.lengthSq() < 1e-4) _h.copy(w.back); _h.normalize();
      _h.multiplyScalar(Math.cos(0.45 * t)).addScaledVector(_t, Math.sin(0.45 * t)).normalize();
      for (let j = 0; j < NF; j++) {
        const fl = (1.4 + 7.5 * Math.pow(t, 1.25)) * K * w.flen / 2.2 * [1, 0.78, 0.55][j], wd = (1.6 + t * 1.8) * K * 0.55;
        _b.copy(_h).applyAxisAngle(_t, (j - 1) * 0.22 * w.s); _z.crossVectors(_t, _b).normalize(); const xx = _a.crossVectors(_b, _z).normalize();
        _m.makeBasis(xx, _b, _z); _m.scale(_sc.set(wd, fl, wd * 0.6)); _m.setPosition(a.x + _t.x * len * 0.5 * j / 2, a.y + _t.y * len * 0.5 * j / 2, a.z + _t.z * len * 0.5 * j / 2);
        if (j < 2) w.fw.setMatrixAt(k * 2 + j, _m); else w.ff.setMatrixAt(k, _m);
      }
    }
    w.spine.instanceMatrix.needsUpdate = true; w.fw.instanceMatrix.needsUpdate = true; w.ff.instanceMatrix.needsUpdate = true;
    _t.subVectors(pts[NSEG], pts[NSEG - 1]).normalize(); w.tip.quaternion.setFromUnitVectors(Y, _t); w.tip.position.copy(pts[NSEG]); w.tip.scale.setScalar(K * 1.6);
    w.glow.position.copy(pts[NSEG]).addScaledVector(_t, K * 1.2);
  }
  // shots against a wing: the spine and the feathers round it, as spheres along it (bigger toward the tip, where the feathers are long)
  function rayWing(w, o, dir, maxT, K) {
    let best = maxT, hit = -1;
    for (let k = 2; k <= NSEG; k += 2) { const t = k / NSEG, c = w.pts[k], r = (0.6 + 2.6 * t) * K * w.flen / 2.2;
      _a.subVectors(o, c); const b = _a.dot(dir), cc = _a.lengthSq() - r * r, h = b * b - cc; if (h < 0) continue; const tt = -b - Math.sqrt(h); if (tt > 0 && tt < best) { best = tt; hit = k; } }
    return hit >= 0 ? best : -1;
  }
  const wings = [];
  for (let i = 0; i < 6; i++) { const R = ROOTS[i]; wings.push(makeWing(i, (w) => { w.base.copy(R.p); TORSO.localToWorld(w.base); w.out.set(R.s, 0, 0).applyQuaternion(BOSS.quaternion); w.back.set(0, 0, -1).applyQuaternion(BOSS.quaternion); })); }
  // where a wing's tip is: spread (beating slowly), or folded round the body like a cloak; in boss space, then to the world
  function wingPose(w, time, folded, out) {
    const s = w.s, j = w.tier;
    if (folded) out.set(s * (2.2 + j * 0.4), 2.2 + j * 1.2, -2.2 + j * 0.3);
    else { const beat = Math.sin(time * 0.8 + j * 0.7); out.set(s * ([9.5, 10.8, 8.2][j] + beat * 0.4), [21, 14.2, 8.6][j] + beat * [1.4, 1.0, 0.7][j], [-3.6, -4.4, -3.8][j] + beat * 0.5); }
    return BOSS.localToWorld(out);
  }
  // a single great blade-feather, thrown down (js/finalboss.js: "feather fall")
  function makeFeather() { const m = new THREE.Mesh(BLADE, M.porc); m.castShadow = true; scene.add(m); return m; }

  // small red lamps on the column (work lights left on the machine it grew into): tiny next to it
  const LAMPS = []; { const lg = new THREE.SphereGeometry(0.07, 6, 4); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.1) })); const a = R1() * TAU, y = rr(0.5, 7); m.position.set(Math.cos(a) * (2.9 - y * 0.18), y, Math.sin(a) * (2.9 - y * 0.18)); BOSS.add(m); LAMPS.push([m, R1() * 3]); } }
  return { LAMPS, BOSS, TORSO, HEAD, ARMS, EYES, M, core, coreLight, CORE_L, wings, makeWing, layWing, rayWing, wingPose, makeFeather, BLADE, NSEG };
}
