// The glitch (js/glitch.js) in the three.js scenes: while window.SCF_GB.r is above 0, the meshes within that many metres of the camera
// lose their materials for a plain grey one with a grid on it (the bare model), a few for missing-texture magenta; then they get them back.
// It hooks every scene's onBeforeRender (called by WebGLRenderer.render) and works on the biggest scene drawn with a perspective camera, so the scenes need no change.
// Two shared materials (each in a one-sided and a two-sided copy): cheap to compile, once. Put userData.noGlitch on a mesh to keep it out.
import * as THREE from 'three';
let G1 = null, G2 = null, M1 = null, M2 = null;
function mats() {
  if (G1) return;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#7d7d7d';
  for (let i = 0; i < 128; i += 32) { x.fillRect(i, 0, 2, 128); x.fillRect(0, i, 128, 2); }
  x.fillStyle = '#6a6a6a'; x.fillRect(0, 0, 128, 3); x.fillRect(0, 0, 3, 128);
  const gt = new THREE.CanvasTexture(c); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 4;
  const k = document.createElement('canvas'); k.width = k.height = 16; const y = k.getContext('2d');
  y.fillStyle = '#000'; y.fillRect(0, 0, 16, 16); y.fillStyle = '#ff00ff'; y.fillRect(0, 0, 8, 8); y.fillRect(8, 8, 8, 8);
  const kt = new THREE.CanvasTexture(k); kt.wrapS = kt.wrapT = THREE.RepeatWrapping; kt.magFilter = THREE.NearestFilter; kt.minFilter = THREE.NearestFilter; kt.repeat.set(4, 4); kt.colorSpace = THREE.SRGBColorSpace;
  G1 = new THREE.MeshLambertMaterial({ color: 0xffffff, map: gt, emissive: 0x2a2a2a }); G2 = G1.clone(); G2.side = THREE.DoubleSide;
  // Lambert like the grey (lit only by its own emissive map), so a scene that sets .emissive or .color on what it thinks is its own material does not throw
  M1 = new THREE.MeshLambertMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kt }); M2 = M1.clone(); M2.side = THREE.DoubleSide;
}
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
let cand = null, list = null;
const orig = new Map();   // mesh -> its own material(s)
const V = new THREE.Vector3(), CP = new THREE.Vector3();
function usable(o) {
  if (!o.isMesh || !o.visible || o.userData.noGlitch || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return false;
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  for (const m of ms) { if (!m || m.visible === false || m.isShadowMaterial || m.isShaderMaterial || (m.transparent && m.opacity < 0.08) || m.colorWrite === false) return false; }
  return true;
}
function collect(scene) {
  const out = [];
  scene.traverseVisible((o) => {
    if (!usable(o)) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere; if (!bs || !isFinite(bs.radius)) return;
    const c = bs.center.clone().applyMatrix4(o.matrixWorld), sc = o.matrixWorld.getMaxScaleOnAxis();
    out.push({ o, c, rad: bs.radius * sc, h: hash(o.id, 1.7), s: 0 });
  });
  out.scene = scene; return out;
}
function put(e, s) {
  const o = e.o;
  if (s === 0) { if (orig.has(o)) { o.material = orig.get(o); orig.delete(o); } }
  else {
    if (!orig.has(o)) orig.set(o, o.material);
    // each mesh gets its own copy: scene code that changes "its" material (a screen's map, a lamp's glow) must not repaint every grey surface
    const src = orig.get(o), pick = (m, i) => { const two = m && m.side !== THREE.FrontSide, key = (s === 2 ? 'm' : 'g') + (two ? 2 : 1) + '_' + (i || 0);
      e.mc = e.mc || {}; return e.mc[key] || (e.mc[key] = (s === 2 ? (two ? M2 : M1) : (two ? G2 : G1)).clone()); };
    o.material = Array.isArray(src) ? src.map(pick) : pick(src, 0);
  }
  e.s = s;
}
function restoreAll() { for (const [o, m] of orig) o.material = m; orig.clear(); if (list) for (const e of list) { e.s = 0; if (e.mc) { for (const k in e.mc) e.mc[k].dispose(); e.mc = null; } } }
// put everything back even if the scene stopped drawing (if its own code threw mid-frame, onBeforeRender would never come round to do it)
setInterval(() => { const gb = window.SCF_GB; if (!(gb && gb.r > 0) && orig.size) { try { restoreAll(); } catch (e) {} list = null; } }, 200);
function apply(scene, camera) {
  const gb = window.SCF_GB, r = gb ? gb.r : 0;
  if (!(r > 0)) { if (orig.size) restoreAll(); list = null; return; }
  mats();
  if (!list || list.scene !== scene) { restoreAll(); list = collect(scene); }
  CP.setFromMatrixPosition(camera.matrixWorld);
  for (const e of list) {
    const d = Math.max(0, V.copy(e.c).distanceTo(CP) - e.rad * 0.9), k = hash(e.h * 977 + gb.seed, 3.1);
    const want = d < r * (0.7 + 0.6 * k) ? (e.rad < 6 && hash(e.h * 31 + gb.seed, 5.3) < gb.mag * 1.6 ? 2 : 1) : 0;   // only smaller things go magenta: a whole floor of it is too much
    if (want !== e.s) put(e, want);
  }
}
// WebGLRenderer keeps render() on each instance, so the hook is the scene's onBeforeRender, which render() calls before it sorts anything
const P = THREE.Object3D.prototype, before0 = P.onBeforeRender;
P.onBeforeRender = function (renderer, scene, camera, target) {
  if (this.isScene && camera && camera.isPerspectiveCamera) {
    const now = performance.now(), n = this.children.length;
    if (!cand || now - cand.t > 150 || this === cand.scene || n > cand.n) cand = { scene: this, camera, n, t: now };
    if (this === cand.scene) { try { apply(this, camera); } catch (e) { restoreAll(); } }
  }
  return before0.call(this, renderer, scene, camera, target);
};
export function live() { return !!cand && performance.now() - cand.t < 400; }
