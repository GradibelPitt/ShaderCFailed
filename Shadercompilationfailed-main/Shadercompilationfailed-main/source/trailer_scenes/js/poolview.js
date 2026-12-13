// The pool hall, exactly as js/playroom.js builds it (copied from there, 2026-12-08), as a scene of its own: what the projection booth's
// window shows once it stops showing the cinema (js/booth.js). Only the room is here: no player, no collisions in use, no ball physics
// (the balls are laid in the pit as the playroom lays them before they settle), no grate maze, no mirror pool, no sound.
// If the playroom's look changes, copy the same sections again: constants, procedural textures .. the far corner (lounger, blocks),
// and the first lines of the balls section.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function buildPoolView(renderer) {
  const V3 = THREE.Vector3;
  const H = 3.6, RX = 7.2, Z0 = -5, Z1 = 7, Z2 = 25, TILE = 0.12;
  const WATER_Y = -0.12, PX = 4.2, PZ0 = 10, PZ1 = 22, PSTEP = 11.6, PDEEP = -2.6, PSHALLOW = -1.25, PBOT = -2.64;
  const G = 13;
  const PIT = { x0: -1.1, x1: 1.9, z0: 0.7, z1: 3.3, rimH: 0.5, rimT: 0.32 };
  const LAMP1 = [-0.3, -1.1], LAMP2 = [-0.3, 13.9], LAMP3 = [-0.3, 20.5];

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rand = mulberry32(20261125);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  /* procedural textures                                                 */
  /* ------------------------------------------------------------------ */
  function gridTex(cols, rows, fn) {
    const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
    const ctx = cv.getContext('2d'); const img = ctx.createImageData(cols, rows); const d = img.data;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const c = fn(i, j); const o = ((rows - 1 - j) * cols + i) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = maxAniso;
    return t;
  }
  // one repeating block of set x set tiles: bevel + per-tile tilt as a normal map, grout/tile roughness
  function makeDetail({ set = 8, px = 64, grout = 0.04, bevel = 0.07, hb = 0.012, tilt = 0.012, rTile = 0.14, rVar = 0.08, rGrout = 0.85, seed = 7 }) {
    const S = set * px, r = mulberry32(seed);
    const tx = [], ty = [], tr = [];
    for (let k = 0; k < set * set; k++) { tx.push((r() - 0.5) * 2 * tilt); ty.push((r() - 0.5) * 2 * tilt); tr.push((r() - 0.5) * 2 * rVar); }
    const hgt = new Float32Array(S * S);
    const cvR = document.createElement('canvas'); cvR.width = cvR.height = S; const cR = cvR.getContext('2d'); const iR = cR.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const ti = (x / px) | 0, tj = (y / px) | 0, k = tj * set + ti;
      const u = (x % px + 0.5) / px, v = (y % px + 0.5) / px;
      const e = Math.min(u, 1 - u, v, 1 - v);
      const m = sstep(grout, grout + bevel, e);
      hgt[y * S + x] = m * (hb + tx[k] * (u - 0.5) + ty[k] * (v - 0.5));
      const rough = rGrout + (clamp(rTile + tr[k], 0.03, 1) - rGrout) * sstep(grout * 0.6, grout * 1.3, e);
      const o = (y * S + x) * 4, b = Math.round(rough * 255);
      iR.data[o] = b; iR.data[o + 1] = b; iR.data[o + 2] = b; iR.data[o + 3] = 255;
    }
    cR.putImageData(iR, 0, 0);
    const cvN = document.createElement('canvas'); cvN.width = cvN.height = S; const cN = cvN.getContext('2d'); const iN = cN.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const xl = (x + S - 1) % S, xr = (x + 1) % S, yu = (y + S - 1) % S, yd = (y + 1) % S;
      const dx = (hgt[y * S + xr] - hgt[y * S + xl]) * px * 0.5;
      const dy = (hgt[yd * S + x] - hgt[yu * S + x]) * px * 0.5;
      let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (y * S + x) * 4;
      iN.data[o] = Math.round((nx * 0.5 + 0.5) * 255); iN.data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255); iN.data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255); iN.data[o + 3] = 255;
    }
    cN.putImageData(iN, 0, 0);
    const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t; };
    return { normal: mk(cvN), rough: mk(cvR), set };
  }
  function tileMat({ cols, rows, fn, detail, groutW = 0.04, groutC = 0x66706a, env = 0.7, nScale = 1 }) {
    const map = gridTex(cols, rows, fn);
    const nm = detail.normal.clone(); nm.repeat.set(cols / detail.set, rows / detail.set); nm.needsUpdate = true;
    const rm = detail.rough.clone(); rm.repeat.set(cols / detail.set, rows / detail.set); rm.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: nm, roughnessMap: rm, roughness: 1, metalness: 0, envMapIntensity: env, normalScale: new THREE.Vector2(nScale, nScale) });
    const gc = new THREE.Color(groutC);
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTileN = { value: new THREE.Vector2(cols, rows) };
      sh.uniforms.uGroutW = { value: groutW };
      sh.uniforms.uGroutC = { value: gc };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uTileN;\nuniform float uGroutW;\nuniform vec3 uGroutC;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 tuv = vMapUv * uTileN;
          vec2 fw = fwidth(tuv) * 0.75 + 1e-4;
          vec2 e = abs(fract(tuv) - 0.5);
          float gx = smoothstep(0.5 - uGroutW - fw.x, 0.5 - uGroutW + fw.x, e.x);
          float gy = smoothstep(0.5 - uGroutW - fw.y, 0.5 - uGroutW + fw.y, e.y);
          float fade = clamp(1.0 - max(fw.x, fw.y) * 2.2, 0.0, 1.0);
          float gm = mix(4.0 * uGroutW, max(gx, gy), fade);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGroutC, gm);
        }`);
    };
    mat.customProgramCacheKey = () => 'grout-v1';
    return mat;
  }
  function wallPattern(cols, rows, seed, pal) {
    const r = mulberry32(seed), out = new Array(cols * rows);
    const bh = []; let b = pal.band, dir = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < cols; i++) {
      if (r() < 0.12) dir = -dir;
      if (r() < 0.3) b += dir;
      b = clamp(b, pal.band - 3, pal.band + 4); bh.push(b);
    }
    const pick = (a) => a[(r() * a.length) | 0];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const t = j - bh[i]; let c;
      if (t < -1.5) c = r() < 0.025 ? pick(pal.bandAccent) : pal.bandCol;
      else if (t < 2.5) c = r() < 0.55 - t * 0.2 ? pal.bandCol : pal.base;
      else c = r() < pal.accentP ? pick(pal.accent) : pal.base;
      const v = (r() - 0.5) * pal.vary;
      out[j * cols + i] = [clamp(c[0] + v, 0, 255), clamp(c[1] + v, 0, 255), clamp(c[2] + v, 0, 255)];
    }
    return (i, j) => out[j * cols + i];
  }
  function ceilingTex(cols, rows) {
    const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'); const r = mulberry32(99);
    c.fillStyle = '#8f988f'; c.fillRect(0, 0, S, S);
    for (let k = 0; k < 16000; k++) { c.fillStyle = `rgba(${30 + r() * 30 | 0},${40 + r() * 30 | 0},${34 + r() * 30 | 0},${0.12 + r() * 0.3})`; const s = 1 + r() * 1.6; c.fillRect(r() * S, r() * S, s, s); }
    for (let k = 0; k < 2500; k++) { c.fillStyle = `rgba(220,235,225,${0.05 + r() * 0.12})`; c.fillRect(r() * S, r() * S, 1.5, 1.5); }
    for (let k = 0; k < 2; k++) {
      const p = k * 256;
      c.fillStyle = '#39413b'; c.fillRect(p - 4, 0, 8, S); c.fillRect(0, p - 4, S, 8); c.fillRect(S - 4, 0, 4, S); c.fillRect(0, S - 4, S, 4);
      c.fillStyle = '#6d766f'; c.fillRect(p - 1.5, 0, 3, S); c.fillRect(0, p - 1.5, S, 3);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(cols / 2, rows / 2); t.anisotropy = maxAniso;
    return t;
  }

  /* ------------------------------------------------------------------ */
  /* materials                                                           */
  /* ------------------------------------------------------------------ */
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    yg: std({ color: 0xb9c82a, roughness: 0.42 }),
    ygPad: std({ color: 0xc3cf3a, roughness: 0.5 }),
    pink: std({ color: 0xe08fca, roughness: 0.4 }),
    pinkDeep: std({ color: 0xc472ab, roughness: 0.42 }),
    orange: std({ color: 0xe06a2a, roughness: 0.5 }),
    mint: new THREE.MeshPhysicalMaterial({ color: 0x74e3a0, roughness: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.18, side: THREE.DoubleSide }),
    mintPod: std({ color: 0x7fe5aa, roughness: 0.3 }),
    mintPad: std({ color: 0x86dba6, roughness: 0.5 }),
    mintPale: std({ color: 0xcfeedd, roughness: 0.45 }),
    chrome: std({ color: 0xd3dbd6, metalness: 1, roughness: 0.17 }),
    glass: std({ color: 0x050908, roughness: 0.05, metalness: 0.25, envMapIntensity: 1.7 }),
    rim: std({ color: 0x9a6a92, roughness: 0.55 }),
    white: std({ color: 0xe6ece6, roughness: 0.45 }),
    red: std({ color: 0xc8302a, roughness: 0.3, metalness: 0.3 }),
    trim: std({ color: 0xdfe8e1, roughness: 0.5 }),
    step: std({ color: 0xbfe6de, roughness: 0.3 }),
    frameDark: new THREE.MeshBasicMaterial({ color: 0x1b201d }),
  };
  const C = { white: [228, 234, 226], mint: [78, 198, 140], orange: [226, 112, 48], red: [206, 62, 44], green: [62, 168, 84], lime: [172, 202, 60], aqua: [84, 192, 186], teal: [40, 142, 150], paleAqua: [176, 228, 220] };
  const detWall = makeDetail({ set: 8, px: 64, seed: 11 });
  const detFloor = makeDetail({ set: 4, px: 128, grout: 0.012, bevel: 0.02, hb: 0.004, tilt: 0.004, rTile: 0.1, rVar: 0.06, rGrout: 0.7, seed: 5 });
  const detPool = makeDetail({ set: 8, px: 64, grout: 0.045, bevel: 0.08, hb: 0.014, tilt: 0.015, rTile: 0.12, rVar: 0.08, seed: 23 });
  const palPlay = { band: 10, bandCol: C.mint, bandAccent: [C.white, C.green, C.lime], base: C.white, accent: [C.orange, C.red, C.green, C.mint, C.lime], accentP: 0.035, vary: 12 };
  const palPool = { band: 13, bandCol: C.aqua, bandAccent: [C.white, C.teal], base: [230, 238, 234], accent: [C.aqua, C.teal, C.mint], accentP: 0.03, vary: 10 };

  /* ------------------------------------------------------------------ */
  /* build helpers + collider collection                                 */
  /* ------------------------------------------------------------------ */
  const colParts = []; let colVerts = 0;
  const ceilMeshes = [], wallGroups = [];   // the room shell, swapped for black-and-white blocks when the playroom caves in
  const _v = new V3();
  function addCollider(geom, mw) {
    const g = geom.index ? geom.toNonIndexed() : geom; const src = g.attributes.position; const out = new Float32Array(src.count * 3);
    for (let i = 0; i < src.count; i++) { _v.fromBufferAttribute(src, i); if (mw) _v.applyMatrix4(mw); out[i * 3] = _v.x; out[i * 3 + 1] = _v.y; out[i * 3 + 2] = _v.z; }
    colParts.push(out); colVerts += src.count;
  }
  function solid(mesh, cg) { mesh.updateWorldMatrix(true, false); addCollider(cg || mesh.geometry, mesh.matrixWorld); return mesh; }
  function add(geom, mat, x = 0, y = 0, z = 0, o = {}) {
    const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.cast !== false; m.receiveShadow = o.recv !== false;
    (o.parent || scene).add(m);
    if (o.col) solid(m, o.col === true ? null : o.col);
    return m;
  }
  function rbox(w, h, d, r, mat, x, y, z, o = {}) {
    const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    return add(new RoundedBoxGeometry(w, h, d, 4, rr), mat, x, y, z, Object.assign({}, o, { col: o.col === false ? false : new THREE.BoxGeometry(w, h, d) }));
  }
  const UP = new V3(0, 1, 0);
  function tube(a, b, r, mat, o = {}) {
    const A = new V3(a[0], a[1], a[2]), B = new V3(b[0], b[1], b[2]); const d = B.clone().sub(A); const len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, o.seg || 28, 1, !!o.open), mat);
    m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    m.castShadow = o.cast !== false; m.receiveShadow = true; scene.add(m);
    if (o.col) solid(m, new THREE.CylinderGeometry(r, r, len, 10, 1));
    return m;
  }
  function ring(x, y, z, R, r, mat, axis) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 12, 40), mat); m.position.set(x, y, z);
    m.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3(axis[0], axis[1], axis[2]).normalize()); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  }
  // padded post: chrome core, foam sleeves between pink ball joints
  function post(x, z, y0, joints, o = {}) {
    const top = joints[joints.length - 1];
    let prev = y0;
    for (const j of joints) {
      const span = (j - 0.085) - (prev + (prev === y0 ? 0.0 : 0.085));
      const start = prev + (prev === y0 ? 0.0 : 0.085);
      if (span > 0.2) add(new THREE.CapsuleGeometry(0.083, span - 0.166, 8, 20), o.mat || M.yg, x, start + span / 2, z);
      add(new THREE.SphereGeometry(0.108, 24, 16), M.pink, x, j, z);
      prev = j;
    }
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.19, top - y0, 0.19)); c.position.set(x, (top + y0) / 2, z); solid(c);
  }
  function bar(a, b, o = {}) { return tube(a, b, 0.022, M.chrome, { seg: 12, col: o.col !== false }); }
  function quadGeo(a, b, c, d) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], 2));
    g.computeVertexNormals(); return g;
  }
  // tiled wall as a group of rectangles sharing one UV space; optional single hole [u0,v0,u1,v1] in wall-local coords
  function wall({ x, z, y0 = 0, ry, W, Hh = H, mat, hole }) {
    const g = new THREE.Group(); g.position.set(x, y0, z); g.rotation.y = ry; scene.add(g);
    const piece = (a0, b0, a1, b1) => {
      if (a1 - a0 < 1e-4 || b1 - b0 < 1e-4) return;
      const geo = new THREE.PlaneGeometry(a1 - a0, b1 - b0); const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (a0 + uv.getX(k) * (a1 - a0) + W / 2) / W, (b0 + uv.getY(k) * (b1 - b0)) / Hh);
      const m = new THREE.Mesh(geo, mat); m.position.set((a0 + a1) / 2, (b0 + b1) / 2, 0); m.receiveShadow = true; g.add(m); solid(m);
    };
    wallGroups.push(g);
    if (!hole) piece(-W / 2, 0, W / 2, Hh);
    else { const [u0, v0, u1, v1] = hole; piece(-W / 2, 0, u0, Hh); piece(u1, 0, W / 2, Hh); piece(u0, 0, u1, v0); piece(u0, v1, u1, Hh); }
    return g;
  }
  function floorPiece(x0, z0, x1, z1, y, mat, reg, col = true) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (pos.getX(k) + cx - reg.x0) / reg.w, (pos.getZ(k) + cz - reg.z0) / reg.d);
    return add(geo, mat, cx, y, cz, { cast: false, col });
  }

  /* ------------------------------------------------------------------ */
  /* room shell                                                          */
  /* ------------------------------------------------------------------ */
  const wallCols = Math.round(2 * RX / TILE), wallRows = Math.round(H / TILE);
  const matBack = tileMat({ cols: wallCols, rows: wallRows, fn: wallPattern(wallCols, wallRows, 3, palPlay), detail: detWall });
  const sideCols = Math.round((Z1 - Z0) / TILE);
  const matSideL = tileMat({ cols: sideCols, rows: wallRows, fn: wallPattern(sideCols, wallRows, 4, palPlay), detail: detWall });
  const matSideR = tileMat({ cols: sideCols, rows: wallRows, fn: wallPattern(sideCols, wallRows, 5, palPlay), detail: detWall });
  const poolCols = Math.round((Z2 - Z1) / TILE);
  const matPoolL = tileMat({ cols: poolCols, rows: wallRows, fn: wallPattern(poolCols, wallRows, 6, palPool), detail: detWall });
  const matPoolR = tileMat({ cols: poolCols, rows: wallRows, fn: wallPattern(poolCols, wallRows, 7, palPool), detail: detWall });
  const matPoolF = tileMat({ cols: wallCols, rows: wallRows, fn: wallPattern(wallCols, wallRows, 8, palPool), detail: detWall });

  const HOLE1 = { x: -1.5, y0: 1.94, y1: 2.95, hw: 0.5 };            // slide hole in the back wall
  const HOLE2 = { z: 15, y0: 1.94, y1: 2.95, hw: 0.5 };              // exit hole above the pool
  wall({ x: 0, z: Z0, ry: 0, W: 2 * RX, mat: matBack, hole: [HOLE1.x - HOLE1.hw, HOLE1.y0, HOLE1.x + HOLE1.hw, HOLE1.y1] });
  wall({ x: -RX, z: (Z0 + Z1) / 2, ry: Math.PI / 2, W: Z1 - Z0, mat: matSideL });
  wall({ x: RX, z: (Z0 + Z1) / 2, ry: -Math.PI / 2, W: Z1 - Z0, mat: matSideR });
  wall({ x: -RX, z: (Z1 + Z2) / 2, ry: Math.PI / 2, W: Z2 - Z1, mat: matPoolL });
  { const zc = (Z1 + Z2) / 2; wall({ x: RX, z: zc, ry: -Math.PI / 2, W: Z2 - Z1, mat: matPoolR, hole: [HOLE2.z - zc - HOLE2.hw, HOLE2.y0, HOLE2.z - zc + HOLE2.hw, HOLE2.y1] }); }
  wall({ x: 0, z: Z2, ry: Math.PI, W: 2 * RX, mat: matPoolF });

  // floors
  const fCols = Math.round(2 * RX / 0.4), fRows = Math.round((Z1 - Z0) / 0.4);
  const frnd = mulberry32(41);
  const matFloor = tileMat({ cols: fCols, rows: fRows, detail: detFloor, groutW: 0.012, groutC: 0x2a2f2c, env: 1.0,
    fn: (i, j) => { const v = (frnd() - 0.5) * 10; return (i + j) % 2 ? [232 + v, 237 + v, 229 + v] : [17 + v * 0.4, 21 + v * 0.4, 19 + v * 0.4]; } });
  floorPiece(-RX, Z0, RX, Z1, 0, matFloor, { x0: -RX, z0: Z0, w: 2 * RX, d: Z1 - Z0 });
  const dCols = Math.round(2 * RX / 0.2), dRows = Math.round((Z2 - Z1) / 0.2);
  const drnd = mulberry32(42);
  const matDeck = tileMat({ cols: dCols, rows: dRows, detail: detFloor, groutW: 0.03, groutC: 0x7d8a84, env: 0.9,
    fn: () => { const v = (drnd() - 0.5) * 9; const c = drnd() < 0.06 ? [150, 212, 190] : [212, 224, 218]; return [c[0] + v, c[1] + v, c[2] + v]; } });
  const deckReg = { x0: -RX, z0: Z1, w: 2 * RX, d: Z2 - Z1 };
  floorPiece(-RX, Z1, RX, PZ0, 0, matDeck, deckReg);
  floorPiece(-RX, PZ1, RX, Z2, 0, matDeck, deckReg);
  floorPiece(-RX, PZ0, -PX, PZ1, 0, matDeck, deckReg);
  floorPiece(PX, PZ0, RX, PZ1, 0, matDeck, deckReg);

  // ceilings
  function ceiling(z0, z1) {
    const cols = Math.round(2 * RX / 0.6), rows = Math.round((z1 - z0) / 0.6);
    const mat = std({ map: ceilingTex(cols, rows), roughness: 0.96, color: 0xa9b3ab });
    const geo = new THREE.PlaneGeometry(2 * RX, z1 - z0); geo.rotateX(Math.PI / 2);
    ceilMeshes.push(add(geo, mat, 0, H, (z0 + z1) / 2, { cast: false, col: true }));
  }
  ceiling(Z0, Z1); ceiling(Z1, Z2);
  // portal between the two halls
  rbox(0.5, H, 0.5, 0.06, M.trim, -RX + 0.25, H / 2, Z1);
  rbox(0.5, H, 0.5, 0.06, M.trim, RX - 0.25, H / 2, Z1);
  rbox(2 * RX, 0.34, 0.5, 0.05, M.trim, 0, H - 0.17, Z1, { col: false });

  /* ------------------------------------------------------------------ */
  /* lights                                                              */
  /* ------------------------------------------------------------------ */
  scene.add(new THREE.HemisphereLight(0x22362b, 0x1b2a22, 0.3));
  const panels = [];
  const lamps = [];
  function lamp(x, z, { shadow = 2048, power = 1 } = {}) {
    const col = 0xf1fff3;
    const ra = new THREE.RectAreaLight(col, 40 * power, 0.58, 0.58); ra.position.set(x, H - 0.02, z); ra.rotation.x = -Math.PI / 2; scene.add(ra);
    const sp = new THREE.SpotLight(col, 46 * power, 24, 1.25, 1.0, 2); sp.position.set(x, H - 0.06, z); sp.target.position.set(x, 0, z); scene.add(sp); scene.add(sp.target);
    if (shadow) { sp.castShadow = true; sp.shadow.mapSize.set(shadow, shadow); sp.shadow.camera.near = 0.25; sp.shadow.camera.far = 22; sp.shadow.bias = -0.0006; sp.shadow.normalBias = 0.03; }
    const bounce = new THREE.PointLight(0xc4efd0, 6 * power, 0, 2); bounce.position.set(x, -2.5, z); scene.add(bounce);
    const fg = new THREE.PlaneGeometry(0.6, 0.6); fg.rotateX(Math.PI / 2); ceilMeshes.push(add(fg, M.frameDark, x, H - 0.003, z, { cast: false, recv: false }));
    const pg = new THREE.PlaneGeometry(0.55, 0.55); pg.rotateX(Math.PI / 2);
    const p = add(pg, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6 * power, 3.0 * power, 2.7 * power) }), x, H - 0.006, z, { cast: false, recv: false });
    ceilMeshes.push(p); panels.push(p); lamps.push({ ra, sp, bounce, p, b: [ra.intensity, sp.intensity, bounce.intensity], c: p.material.color.clone(), f: 1, next: 0 });
  }
  lamp(LAMP1[0], LAMP1[1]);
  lamp(LAMP2[0], LAMP2[1], { shadow: 1024 });
  lamp(LAMP3[0], LAMP3[1], { shadow: 0, power: 0.8 });

  /* ------------------------------------------------------------------ */
  /* slides                                                              */
  /* ------------------------------------------------------------------ */
  const slides = [];
  function buildSlide(ctrl, { w = 0.42, h = 0.26, r = 0.14, t = 0.045, seg = 96, rideStart = 0.35, legsAt = [] }) {
    const curve = new THREE.CatmullRomCurve3(ctrl.map((p) => new V3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
    curve.arcLengthDivisions = 400;
    const L = curve.getLength();
    const inner = [[-w, h]];
    for (let a = 0; a <= 6; a++) { const ang = Math.PI + (Math.PI / 2) * (a / 6); inner.push([-w + r + r * Math.cos(ang), r + r * Math.sin(ang)]); }
    inner.push([0, 0]);
    for (let a = 0; a <= 6; a++) { const ang = 1.5 * Math.PI + (Math.PI / 2) * (a / 6); inner.push([w - r + r * Math.cos(ang), r + r * Math.sin(ang)]); }
    inner.push([w, h]);
    const K = inner.length, outer = [];
    for (let k = 0; k < K; k++) {
      const a = inner[Math.max(0, k - 1)], b = inner[Math.min(K - 1, k + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty); tx /= l; ty /= l;
      outer.push([inner[k][0] + ty * t, inner[k][1] - tx * t]);
    }
    const VPF = 2 * K + 4, pos = [], idx = [];
    const P = new V3(), T = new V3(), R = new V3(), N = new V3();
    const frame = (u) => { curve.getPointAt(u, P); curve.getTangentAt(u, T); R.crossVectors(T, UP).normalize(); N.crossVectors(R, T).normalize(); };
    const put = (p) => { pos.push(P.x + R.x * p[0] + N.x * p[1], P.y + R.y * p[0] + N.y * p[1], P.z + R.z * p[0] + N.z * p[1]); };
    for (let i = 0; i <= seg; i++) {
      frame(i / seg);
      for (let k = 0; k < K; k++) put(inner[k]);
      for (let k = 0; k < K; k++) put(outer[k]);
      put(inner[0]); put(outer[0]); put(inner[K - 1]); put(outer[K - 1]);
    }
    for (let i = 0; i < seg; i++) {
      const a0 = i * VPF, a1 = (i + 1) * VPF;
      for (let k = 0; k < K - 1; k++) {
        idx.push(a0 + k, a1 + k, a1 + k + 1, a0 + k, a1 + k + 1, a0 + k + 1);
        idx.push(a0 + K + k, a1 + K + k + 1, a1 + K + k, a0 + K + k, a0 + K + k + 1, a1 + K + k + 1);
      }
      idx.push(a0 + 2 * K, a0 + 2 * K + 1, a1 + 2 * K + 1, a0 + 2 * K, a1 + 2 * K + 1, a1 + 2 * K);
      idx.push(a0 + 2 * K + 2, a1 + 2 * K + 3, a0 + 2 * K + 3, a0 + 2 * K + 2, a1 + 2 * K + 2, a1 + 2 * K + 3);
    }
    for (const u of [0, 1]) { // end caps
      frame(u); const base = pos.length / 3;
      for (let k = 0; k < K; k++) { put(inner[k]); put(outer[k]); }
      for (let k = 0; k < K - 1; k++) { const a = base + 2 * k; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = add(geo, M.mint, 0, 0, 0);
    // collider: flat-bottom trough
    const cp = [], cs = 48, prof = [[-w, h], [-w, 0], [w, 0], [w, h]]; let prevRow = null, skirtOn = false;
    for (let i = 0; i <= cs; i++) {
      frame(i / cs); const row = prof.map((p) => [P.x + R.x * p[0] + N.x * p[1], P.y + R.y * p[0] + N.y * p[1], P.z + R.z * p[0] + N.z * p[1]]);
      if (prevRow) for (let k = 0; k < 3; k++) cp.push(...prevRow[k], ...row[k], ...row[k + 1], ...prevRow[k], ...row[k + 1], ...prevRow[k + 1]);
      const low = Math.min(row[1][1], row[2][1]) < 1.8, dn = (q) => [q[0], 0, q[2]];
      const vq = (a, b) => cp.push(...a, ...b, ...dn(b), ...a, ...dn(b), ...dn(a));
      if (low) { if (prevRow) { vq(prevRow[1], row[1]); vq(prevRow[2], row[2]); } if (!skirtOn || i === cs) vq(row[1], row[2]); skirtOn = true; }
      prevRow = row;
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); addCollider(cg, null);
    // ride samples
    const NS = 180, samples = [];
    for (let i = 0; i <= NS; i++) { frame(i / NS); samples.push({ x: P.x, y: P.y, z: P.z, tx: T.x, ty: T.y, tz: T.z, s: L * i / NS }); }
    for (const u of legsAt) {
      frame(u);
      for (const sgn of [-1, 1]) { const lx = P.x + R.x * sgn * (w + 0.1), lz = P.z + R.z * sgn * (w + 0.1); tube([lx, 0, lz], [lx, P.y + 0.12, lz], 0.03, M.chrome, { seg: 14, col: true }); add(new THREE.SphereGeometry(0.06, 16, 12), M.pink, lx, P.y + 0.14, lz); }
      tube([P.x - R.x * (w + 0.1), P.y - 0.09, P.z - R.z * (w + 0.1)], [P.x + R.x * (w + 0.1), P.y - 0.09, P.z + R.z * (w + 0.1)], 0.025, M.chrome, { seg: 12 });
    }
    const sl = { curve, L, mesh, samples, rideStart }; slides.push(sl); return sl;
  }
  const slide1 = buildSlide([
    [-1.5, 2.0, -5.02], [-1.5, 2.0, -4.6], [-1.42, 1.84, -4.15], [-1.15, 1.42, -3.55], [-0.78, 1.18, -2.95],
    [-0.36, 0.76, -2.3], [0.02, 0.42, -1.75], [0.33, 0.2, -1.3], [0.62, 0.1, -0.8],
  ], { rideStart: 0.45, legsAt: [0.36, 0.6] });
  const slide2 = buildSlide([
    [7.22, 2.0, 15], [6.8, 2.0, 15], [6.3, 1.8, 15], [5.7, 1.27, 15], [5.1, 0.74, 15], [4.6, 0.44, 15], [4.12, 0.34, 15],
  ], { rideStart: 0.3, legsAt: [0.42, 0.72] });

  // frames around the two holes
  function holeFrame(cx, cy0, cy1, hw, at, axis) {
    const t = 0.13, d = 0.12, hh = cy1 - cy0;
    const mk = (w, h, ox, oy) => {
      if (axis === 'z') rbox(w, h, d, 0.04, M.mintPod, cx + ox, oy, at + d / 2 - 0.02, { col: false });
      else rbox(d, h, w, 0.04, M.mintPod, at - d / 2 + 0.02, oy, cx + ox, { col: false });
    };
    mk(t, hh + 2 * t, -hw - t / 2, (cy0 + cy1) / 2); mk(t, hh + 2 * t, hw + t / 2, (cy0 + cy1) / 2);
    mk(2 * hw, t, 0, cy1 + t / 2); mk(2 * hw, t, 0, cy0 - t / 2);
  }
  holeFrame(HOLE1.x, HOLE1.y0, HOLE1.y1, HOLE1.hw, Z0, 'z');
  holeFrame(HOLE2.z, HOLE2.y0, HOLE2.y1, HOLE2.hw, RX, 'x');

  /* ------------------------------------------------------------------ */
  /* two pitch-black tunnels, one behind each slide, folded together     */
  /* ------------------------------------------------------------------ */
  // Walk PORTAL_D metres into either one and you are, without a seam, the same distance inside the other one facing its mouth.
  const TLEN = 14, PORTAL_D = 9, BALL_D = 5.5;
  const TUN = [{ mx: -1.5, mz: Z0, ix: 0, iz: -1 }, { mx: RX, mz: 15, ix: 1, iz: 0 }];
  for (const t of TUN) t.yawIn = Math.atan2(-t.ix, -t.iz);
  function tunnelOf(x, y, z) { if (y < 1.9 || y > 3.05) return -1; if (z < Z0 && Math.abs(x + 1.5) < 0.6) return 0; if (x > RX && Math.abs(z - 15) < 0.6) return 1; return -1; }
  for (const T of TUN) {
    const y0 = 2.0, hh = 0.95, hw = 0.5;
    const raw = [[T.mx, T.mz], [T.mx + T.ix * TLEN, T.mz + T.iz * TLEN]];
    const pts = [];
    for (let s = 0; s < raw.length - 1; s++) {
      const a = raw[s], b = raw[s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 0.8);
      for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    pts.push(raw[raw.length - 1]);
    const n = pts.length, Ls = [], Rs = [];
    const dirOf = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
    for (let k = 0; k < n; k++) {
      const dp = k > 0 ? dirOf(pts[k - 1], pts[k]) : dirOf(pts[0], pts[1]);
      const dn = k < n - 1 ? dirOf(pts[k], pts[k + 1]) : dp;
      const np = [dp[1], -dp[0]], nn = [dn[1], -dn[0]];
      let mx = np[0] + nn[0], mz = np[1] + nn[1]; const ml = Math.hypot(mx, mz); mx /= ml; mz /= ml;
      const len = hw / (mx * np[0] + mz * np[1]);
      Ls.push([pts[k][0] + mx * len, pts[k][1] + mz * len]); Rs.push([pts[k][0] - mx * len, pts[k][1] - mz * len]);
    }
    const pos = [], colr = [], idx = [];
    const e1 = [-1.5, y0 + 0.45, Z0], e2 = [RX, y0 + 0.45, 15];
    const glow = (x, y, z) => 0.05 * Math.exp(-Math.hypot(x - e1[0], y - e1[1], z - e1[2]) / 1.0) + 0.05 * Math.exp(-Math.hypot(x - e2[0], y - e2[1], z - e2[2]) / 1.0);
    for (let k = 0; k < n; k++) for (const [p, y] of [[Ls[k], y0], [Ls[k], y0 + hh], [Rs[k], y0], [Rs[k], y0 + hh]]) {
      pos.push(p[0], y, p[1]); const g = glow(p[0], y, p[1]); colr.push(g * 0.72, g, g * 0.82);
    }
    for (let k = 0; k < n - 1; k++) {
      const a = k * 4, b = a + 4;
      idx.push(a, a + 2, b + 2, a, b + 2, b);             // floor
      idx.push(a + 1, b + 1, b + 3, a + 1, b + 3, a + 3); // ceiling
      idx.push(a, b, b + 1, a, b + 1, a + 1);             // left
      idx.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2); // right
    }
    { const a = (n - 1) * 4; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }   // dead end, never reached
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); scene.add(m); solid(m);
  }

  /* ------------------------------------------------------------------ */
  /* ball pit                                                            */
  /* ------------------------------------------------------------------ */
  (function buildPit() {
    const { x0, x1, z0, z1, rimH: h, rimT: t } = PIT; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    rbox(w + 2 * t, h, t, 0.13, M.rim, cx, h / 2, z0 - t / 2);
    rbox(w + 2 * t, h, t, 0.13, M.rim, cx, h / 2, z1 + t / 2);
    rbox(t, h, d + 2 * t, 0.13, M.rim, x0 - t / 2, h / 2, cz);
    rbox(t, h, d + 2 * t, 0.13, M.rim, x1 + t / 2, h / 2, cz);
    const mats = [M.mintPad, M.ygPad, M.ygPad, M.mintPad]; let k = 0;
    for (const a of [0, 1]) for (const b of [0, 1]) rbox(w / 2 - 0.015, 0.07, d / 2 - 0.015, 0.03, mats[k++], x0 + w / 2 * (a + 0.5), 0.035, z0 + d / 2 * (b + 0.5), { col: false });
    const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d)); c.position.set(cx, 0.035, cz); solid(c);
    // foam wedges to walk in and out
    const wedge = (len, hh, wid, mat, x, z, ry) => {
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(len, 0); sh.lineTo(len, hh); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: wid, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3 });
      add(g, mat, x, 0, z, { ry, col: new THREE.ExtrudeGeometry(sh, { depth: wid, bevelEnabled: false }) });
    };
    wedge(1.1, h, 1.0, M.ygPad, x0 + 0.05, z1 + t + 1.1, Math.PI / 2);
    wedge(1.0, h, 1.0, M.mintPad, x0 + 1.05, z1 - 1.0, -Math.PI / 2);
  })();

  /* ------------------------------------------------------------------ */
  /* play structures                                                     */
  /* ------------------------------------------------------------------ */
  function pod(x, y, z, r, mat, wdir, wr, woff, ringMat) {
    add(new THREE.SphereGeometry(r, 56, 36), mat, x, y, z, { col: new THREE.IcosahedronGeometry(r, 1) });
    const d = new V3(wdir[0], wdir[1], wdir[2]).normalize();
    add(new THREE.SphereGeometry(wr, 48, 32), M.glass, x + d.x * woff, y + d.y * woff, z + d.z * woff);
    const a = (r * r - wr * wr + woff * woff) / (2 * woff), rr = Math.sqrt(Math.max(0.0001, r * r - a * a));
    ring(x + d.x * a, y + d.y * a, z + d.z * a, rr, 0.03, ringMat || mat, [d.x, d.y, d.z]);
  }
  function pinkTube(a, b, r = 0.42) {
    tube(a, b, r, M.pink, { seg: 40, col: true });
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    for (const f of [0.02, 0.5, 0.98]) ring(a[0] + d[0] * f, a[1] + d[1] * f, a[2] + d[2] * f, r + 0.005, 0.035, M.pinkDeep, d);
  }
  function panel(w, h, x, y, z, ry = 0) { return rbox(w, h, 0.045, 0.02, M.orange, x, y, z, { ry }); }

  // mint dome behind the slide
  (function () {
    const xs = [0.25, 1.45], zs = [-4.3, -3.1];
    for (const x of xs) for (const z of zs) post(x, z, 0, [1.3]);
    for (const z of zs) bar([xs[0], 1.12, z], [xs[1], 1.12, z]);
    for (const x of xs) bar([x, 1.12, zs[0]], [x, 1.12, zs[1]]);
    rbox(1.34, 0.09, 1.34, 0.04, M.mintPod, 0.85, 1.12, -3.7);
    panel(1.0, 0.82, 0.85, 0.6, -3.1);
    panel(1.0, 0.82, 1.45, 0.6, -3.7, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.52, 0.56, 0.3, 48), M.mintPod, 0.85, 1.31, -3.7, { col: new THREE.CylinderGeometry(0.54, 0.54, 0.3, 12) });
    pod(0.85, 1.86, -3.7, 0.6, M.mintPod, [0.1, 0.5, 0.86], 0.44, 0.3);
  })();

  // right-hand frame with the big yellow junction sphere
  (function () {
    const xs = [3.0, 4.6, 6.2], zs = [-4.4, -2.8, -1.2];
    for (const x of xs) for (const z of zs) post(x, z, 0, [1.35, 2.75]);
    for (const y of [1.35, 2.75]) {
      for (const z of zs) for (let i = 0; i < 2; i++) bar([xs[i], y, z], [xs[i + 1], y, z]);
      for (const x of xs) for (let i = 0; i < 2; i++) bar([x, y, zs[i]], [x, y, zs[i + 1]]);
    }
    panel(1.38, 1.0, 3.8, 0.72, -1.2);
    panel(1.38, 1.05, 5.4, 2.05, -1.2);
    panel(1.38, 1.0, 5.4, 0.72, -4.4);
    panel(1.38, 1.0, 3.0, 0.72, -3.6, Math.PI / 2);
    panel(1.38, 1.05, 6.2, 2.05, -3.6, Math.PI / 2);
    pinkTube([3.6, 2.05, -2.0], [RX, 2.05, -2.0]);
    pinkTube([4.2, 0.62, -2.0], [RX, 0.62, -2.0]);
    ring(4.2, 0.62, -2.0, 0.36, 0.07, M.pinkDeep, [1, 0, 0]);
    add(new THREE.CircleGeometry(0.36, 40), M.glass, 4.195, 0.62, -2.0, { ry: -Math.PI / 2, cast: false });
    pod(3.3, 2.05, -2.0, 0.64, M.yg, [-0.35, -0.12, 0.93], 0.47, 0.3);
    tube([3.3, 2.5, -2.0], [3.3, H, -2.0], 0.4, M.pink, { seg: 40, col: true });
    ring(3.3, 2.62, -2.0, 0.405, 0.035, M.pinkDeep, [0, 1, 0]);
    rbox(1.5, 0.08, 1.5, 0.03, M.mintPale, 5.4, 1.35, -3.6);
  })();

  // left: tall ladder posts, a foam roller, loose bits
  (function () {
    post(-5.7, -1.7, 0, [1.2, 2.4, 3.42]); post(-4.7, -1.7, 0, [1.2, 2.4, 3.42]); post(-5.7, 0.3, 0, [1.2, 2.4, 3.42]);
    for (let y = 2.62; y < 3.3; y += 0.22) bar([-5.7, y, -1.7], [-4.7, y, -1.7], { col: false });
    bar([-5.7, 1.2, -1.7], [-4.7, 1.2, -1.7]); bar([-5.7, 2.4, -1.7], [-4.7, 2.4, -1.7]);
    bar([-5.7, 1.2, -1.7], [-5.7, 1.2, 0.3]); bar([-5.7, 2.4, -1.7], [-5.7, 2.4, 0.3]);
    bar([-5.7, 1.2, 0.3], [-RX, 1.2, 0.3]); bar([-5.7, 2.4, 0.3], [-RX, 2.4, 0.3]);
    const rg = new THREE.CapsuleGeometry(0.52, 0.5, 10, 40); rg.rotateX(Math.PI / 2);
    add(rg, M.mintPale, -5.5, 0.52, 2.4, { col: new THREE.CylinderGeometry(0.52, 0.52, 1.3, 12).rotateX(Math.PI / 2) });
    rbox(1.7, 0.06, 1.05, 0.025, M.orange, -1.25, 0.03, -0.35, { ry: 0.12 });
    rbox(0.22, 0.16, 0.3, 0.06, M.red, -4.3, 0.08, 0.9, { ry: 0.5 });
    rbox(0.9, 0.42, 0.9, 0.1, M.pink, -5.9, 0.21, 5.2, { ry: 0.3 });
    rbox(0.8, 0.4, 0.8, 0.1, M.ygPad, 6.1, 0.2, 4.4, { ry: -0.2 });
    // cups, a can, a plate
    const cup = new THREE.CylinderGeometry(0.04, 0.03, 0.095, 20);
    add(cup, M.white, 1.25, PIT.rimH + 0.047, PIT.z0 - 0.16);
    add(cup, M.white, 2.75, 0.04, 1.9, { rz: Math.PI / 2, ry: 0.7 });
    add(cup, M.white, 2.55, 0.047, 2.3);
    add(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 20), M.red, -0.9, 0.094, -0.2, { rz: Math.PI / 2, ry: 0.4 });
    add(new THREE.CylinderGeometry(0.11, 0.08, 0.016, 28), M.white, 2.9, 0.008, 2.5);
  })();

  /* ------------------------------------------------------------------ */
  /* pool                                                                */
  /* ------------------------------------------------------------------ */
  const CAUSTIC = `
  float caus(vec2 p, float t){
    const float TAU = 6.28318530718;
    vec2 pp = mod(p * TAU, TAU) - 250.0;
    vec2 i = pp; float c = 1.0; const float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1.0 - (3.5 / float(n + 1)));
      i = pp + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(pp.x / (sin(i.x + tt) / inten), pp.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.0; c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 8.0);
  }
  float lampLit(vec3 w, vec3 l){ vec3 d = l - w; float r2 = dot(d, d); return max(d.y, 0.0) / sqrt(r2) * 14.0 / r2; }
  `;
  const WVERT = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const wUni = { uTime: { value: 0 }, uCam: { value: new V3() }, uL1: { value: new V3(LAMP2[0], H, LAMP2[1]) }, uL2: { value: new V3(LAMP3[0], H, LAMP3[1]) } };
  const waterTop = new THREE.ShaderMaterial({
    uniforms: wUni, vertexShader: WVERT,
    fragmentShader: `uniform float uTime; uniform vec3 uCam, uL1, uL2; varying vec3 vW; ${CAUSTIC}
    float panel(vec3 r, vec3 l){ if (r.y < 0.02) return 0.0; float t = (l.y - vW.y) / r.y; vec2 q = vW.xz + r.xz * t - l.xz; float d = max(abs(q.x), abs(q.y)); return smoothstep(0.62, 0.22, d); }
    void main(){
      vec2 p = vW.xz;
      float c1 = caus(p * 0.36, uTime * 0.42);
      float c2 = caus(p * 0.21 + 0.37, uTime * 0.3 + 1.7);
      vec2 g = vec2(sin(p.x * 2.1 + uTime * 0.9) + 0.6 * sin(p.y * 3.3 - uTime * 0.7 + p.x), cos(p.y * 1.9 + uTime * 0.8) + 0.6 * cos(p.x * 2.9 + uTime * 0.6 - p.y)) * 0.03;
      g += (c1 - 0.2) * 0.02;
      vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
      vec3 v = normalize(uCam - vW);
      vec3 r = reflect(-v, n);
      float lit = 0.1 + lampLit(vW, uL1) + 0.8 * lampLit(vW, uL2);
      float fres = pow(1.0 - max(dot(v, n), 0.0), 3.0);
      vec3 base = mix(vec3(0.03, 0.34, 0.33), vec3(0.10, 0.55, 0.48), clamp(c2 * 1.4 + 0.25, 0.0, 1.0));
      vec3 col = base * lit + vec3(0.72, 1.0, 0.88) * c1 * 0.5 * lit;
      col += vec3(0.10, 0.16, 0.13) * fres;
      col += vec3(2.4, 2.8, 2.5) * (panel(r, uL1) + 0.8 * panel(r, uL2)) * (0.25 + 0.75 * fres);
      gl_FragColor = vec4(col, 1.0);
    }`,
  });
  const waterUnder = new THREE.ShaderMaterial({
    uniforms: wUni, vertexShader: WVERT, transparent: true, depthWrite: false,
    fragmentShader: `uniform float uTime; uniform vec3 uCam, uL1, uL2; varying vec3 vW; ${CAUSTIC}
    void main(){
      vec2 p = vW.xz; float c1 = caus(p * 0.36, uTime * 0.42);
      vec3 v = normalize(vW - uCam);
      float cone = smoothstep(0.60, 0.74, v.y + (c1 - 0.2) * 0.05);   // Snell's window
      float lit = 0.15 + lampLit(vW, uL1) + 0.8 * lampLit(vW, uL2);
      vec3 mirror = vec3(0.05, 0.36, 0.36) * (0.5 + 0.5 * lit) + vec3(0.6, 1.0, 0.9) * c1 * 0.25;
      vec3 win = vec3(0.75, 1.0, 0.92) * (0.25 + c1 * 0.9);
      gl_FragColor = vec4(mix(mirror, win, cone), mix(0.92, 0.16 + 0.3 * c1, cone));
    }`,
  });
  const causticMat = new THREE.ShaderMaterial({
    uniforms: wUni, vertexShader: WVERT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform float uTime; uniform vec3 uL1, uL2; varying vec3 vW; ${CAUSTIC}
    void main(){
      vec2 p = vW.xz + vW.y * 0.35;
      float c = caus(p * 0.5, uTime * 0.5) + 0.5 * caus(p * 0.31 + 0.5, uTime * 0.37 + 2.0);
      float lit = 0.12 + lampLit(vW, uL1) + 0.8 * lampLit(vW, uL2);
      gl_FragColor = vec4(vec3(0.55, 1.0, 0.85) * c * 0.42 * min(lit, 1.6), 1.0);
    }`,
  });
  // What carries over between scenes (js/save.js). Shrunk on the little stairs in the checkerboard rooms, you come here shrunk too.
  // (left out here) const SAVE = window.SCF_SAVE || { get: () => undefined, set(
  // (left out here) SAVE.set('scene', 'playroom');
  // (left out here) if (window.SCF_PROG) window.SCF_PROG.where(() => (RH.k > 0.5
  // (left out here) let small = !!SAVE.get('small');   // changes with the size 
  // Behind the pool: a round mesh door hanging open low on the deep-end wall, and behind it a pipe and a small flooded maze under the deck.
  // The way in is a circle GR.r across: someone your usual size (taller than it is wide) does not fit; shrunk, you swim straight in.
  const GR = { x: 2.0, y: -2.2, r: 0.24 };
  const MZ = { C: 0.7, NX: 7, NZ: 8, IN: 3, y0: -2.5, y1: -1.95, z0: PZ1 + 0.5 };
  MZ.x0 = GR.x - (MZ.IN + 0.5) * MZ.C; MZ.x1 = MZ.x0 + MZ.NX * MZ.C; MZ.z1 = MZ.z0 + MZ.NZ * MZ.C;
  const inMaze = (x, z) => z > PZ1 - 0.02 && z < MZ.z1 + 0.05 && x > MZ.x0 - 0.05 && x < MZ.x1 + 0.05;
  let lifebuoy;
  (function buildPool() {
    const rows = Math.round(-PBOT / TILE), lenCols = Math.round((PZ1 - PZ0) / TILE), widCols = Math.round(2 * PX / TILE);
    const brnd = mulberry32(77);
    const bfn = () => { const v = (brnd() - 0.5) * 16; const c = brnd() < 0.12 ? [118, 204, 198] : C.paleAqua; return [c[0] + v, c[1] + v, c[2] + v]; };
    const mk = (cols, rws) => tileMat({ cols, rows: rws, fn: bfn, detail: detPool, groutW: 0.045, groutC: 0x8fb5ae, env: 0.5 });
    wall({ x: -PX, z: (PZ0 + PZ1) / 2, y0: PBOT, ry: Math.PI / 2, W: PZ1 - PZ0, Hh: -PBOT, mat: mk(lenCols, rows) });
    wall({ x: PX, z: (PZ0 + PZ1) / 2, y0: PBOT, ry: -Math.PI / 2, W: PZ1 - PZ0, Hh: -PBOT, mat: mk(lenCols, rows) });
    wall({ x: 0, z: PZ1, y0: PBOT, ry: Math.PI, W: 2 * PX, Hh: -PBOT, mat: mk(widCols, rows), hole: [-(GR.x + GR.r + 0.06), GR.y - GR.r - 0.06 - PBOT, -(GR.x - GR.r - 0.06), GR.y + GR.r + 0.06 - PBOT] });   // the hole for the round door (see below)
    const fl = [[-PX, PSHALLOW, PSTEP], [-PX, PDEEP, PZ1], [PX, PDEEP, PZ1], [PX, PSHALLOW, PSTEP]];
    const fcols = widCols, frows = Math.round((PZ1 - PSTEP) / TILE);
    const lane = (i, j) => { const c = (i % 18 === 8 || i % 18 === 9) && j > 4 && j < frows - 5 ? [34, 120, 132] : bfn(); return c; };
    const fgeo = quadGeo(...fl); { const uv = fgeo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k)); }
    add(fgeo, tileMat({ cols: frows, rows: fcols, fn: (i, j) => lane(j, i), detail: detPool, groutW: 0.045, groutC: 0x8fb5ae, env: 0.5 }), 0, 0, 0, { cast: false, col: true });
    add(quadGeo(...fl.map((p) => [p[0], p[1] + 0.012, p[2]])), causticMat, 0, 0, 0, { cast: false, recv: false });
    // steps (visual) + one smooth ramp (collision)
    const n = 5, tread = (PSTEP - PZ0) / n, rise = -PSHALLOW / n;
    for (let k = 0; k < n; k++) { const top = -rise * (k + 1); rbox(2 * PX, top - PBOT, tread, 0.02, M.step, 0, (top + PBOT) / 2, PZ0 + tread * (k + 0.5), { col: false, cast: false }); }
    addCollider(quadGeo([-PX, 0, PZ0], [-PX, PSHALLOW, PSTEP], [PX, PSHALLOW, PSTEP], [PX, 0, PZ0]), null);
    // coping
    rbox(0.32, 0.09, PZ1 - PZ0 + 0.6, 0.04, M.mintPod, -PX - 0.15, 0.0, (PZ0 + PZ1) / 2, { col: false });
    rbox(0.32, 0.09, PZ1 - PZ0 + 0.6, 0.04, M.mintPod, PX + 0.15, 0.0, (PZ0 + PZ1) / 2, { col: false });
    rbox(2 * PX + 0.6, 0.09, 0.32, 0.04, M.mintPod, 0, 0.0, PZ1 + 0.15, { col: false });
    // water
    const tg = new THREE.PlaneGeometry(2 * PX, PZ1 - PZ0); tg.rotateX(-Math.PI / 2); add(tg, waterTop, 0, WATER_Y, (PZ0 + PZ1) / 2, { cast: false, recv: false });
    const ug = new THREE.PlaneGeometry(2 * PX, PZ1 - PZ0); ug.rotateX(Math.PI / 2); add(ug, waterUnder, 0, WATER_Y - 0.002, (PZ0 + PZ1) / 2, { cast: false, recv: false });
    // handrails
    for (const x of [-2.1, 2.1]) {
      const c = new THREE.CatmullRomCurve3([new V3(x, 0, 9.35), new V3(x, 0.75, 9.4), new V3(x, 0.95, 9.75), new V3(x, 0.7, 10.3), new V3(x, -0.1, 11.2), new V3(x, -0.9, 11.55), new V3(x, -1.25, 11.6)]);
      add(new THREE.TubeGeometry(c, 60, 0.028, 12), M.chrome);
    }
    lifebuoy = add(new THREE.TorusGeometry(0.36, 0.11, 18, 44), M.orange, -2.3, WATER_Y + 0.03, 17.6, { rx: Math.PI / 2 });
    const rg = new THREE.CapsuleGeometry(0.2, 1.1, 8, 28); rg.rotateZ(Math.PI / 2);
    add(rg, M.pink, -5.9, 0.2, 13.2, { ry: 0.25 }); add(rg, M.ygPad, -5.75, 0.2, 13.75, { ry: 0.12 });
    rbox(0.5, 0.045, 0.32, 0.02, M.mintPad, 5.6, 0.023, 19.4, { ry: 0.4, col: false });
    rbox(0.5, 0.045, 0.32, 0.02, M.orange, 5.3, 0.023, 19.9, { ry: -0.3, col: false });
  })();

  /* ------------------------------------------------------------------ */
  /* the far corner: a white sun lounger, and alphabet blocks           */
  /* ------------------------------------------------------------------ */
  // On the deck in the far left corner, past the deep end and away from the slides: a white plastic sun lounger, its back toward the wall
  // (E sits you down on it, E or a step gets you up), and around it alphabet blocks, some stacked into little staircases like the ones in the
  // checkerboard rooms. Crouch against one of those and your size changes, as it does there. Nothing says so.
  const LOUNGER = { x: -5.55, z0: 22.6, z1: 24.5, seatY: 0.34, seatZ: 23.2 };
  const ABC_STAIRS = [];   // { x, z, r }: where the little staircases stand (for the crouch)
  {
    const L = LOUNGER, W = 0.66, white = std({ color: 0xf2f2ee, roughness: 0.35 }), x0 = L.x - W / 2, x1 = L.x + W / 2, zh = 23.85;
    for (const x of [x0 + 0.04, x1 - 0.04]) { add(new THREE.BoxGeometry(0.04, 0.05, zh - L.z0), white, x, L.seatY - 0.03, (L.z0 + zh) / 2); for (const z of [L.z0 + 0.06, zh - 0.05]) add(new THREE.BoxGeometry(0.05, L.seatY - 0.04, 0.05), white, x, (L.seatY - 0.04) / 2, z); }   // rails and legs
    for (let z = L.z0 + 0.04; z < zh - 0.02; z += 0.085) add(new THREE.BoxGeometry(W - 0.06, 0.018, 0.062), white, L.x, L.seatY, z + 0.031, { col: false });   // the seat's slats
    { const back = new THREE.Group(); back.position.set(L.x, L.seatY, zh); back.rotation.x = -0.9; scene.add(back);   // the back, raised
      for (let d = 0.03; d < 0.78; d += 0.085) add(new THREE.BoxGeometry(W - 0.06, 0.018, 0.062), white, 0, 0, d + 0.031, { parent: back, col: false });
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.04, 0.8), white, sx * (W / 2 - 0.04), -0.02, 0.4, { parent: back, col: false });
      add(new THREE.BoxGeometry(W, 0.02, 0.8), white, 0, -0.012, 0.4, { parent: back, cast: false, col: true }).visible = false;   // (its collider)
    }
    add(new THREE.BoxGeometry(W, L.seatY + 0.01, zh - L.z0), white, L.x, (L.seatY + 0.01) / 2, (L.z0 + zh) / 2, { cast: false, col: true }).visible = false;   // the seat, solid
    // a folded towel at the foot
    add(new RoundedBoxGeometry(0.4, 0.05, 0.26, 3, 0.02), std({ color: 0x6fc8d8, roughness: 0.9 }), L.x + 0.04, L.seatY + 0.035, L.z0 + 0.25, { ry: 0.12, col: false });
    // the alphabet blocks: one letter on every face, a colour each
    const B = 0.1, cols = ['#e2453a', '#f1b62e', '#3f8fd8', '#4bb06a', '#e07a2e', '#9a5ac8'], letters = 'ABCDEF';
    const blockMat = letters.split('').map((ch, i) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.fillStyle = cols[i]; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4; g.strokeRect(5, 5, 54, 54);
      g.fillStyle = '#fffaf0'; g.font = 'bold 44px "Trebuchet MS", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 32, 35);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return std({ map: t, roughness: 0.55 }); });
    const blockG = new RoundedBoxGeometry(B, B, B, 2, 0.008);
    let n = 0; const pickM = () => blockMat[(n++ * 5 + 3) % 6];
    const stair = (x, z, ry) => {   // three columns, one, two and three blocks high, one behind the other
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
      for (let i = 0; i < 3; i++) { for (let j = 0; j <= i; j++) add(blockG, pickM(), (i - 1) * B, B / 2 + j * B, 0, { parent: g, col: false });
        add(new THREE.BoxGeometry(B, (i + 1) * B, B), blockMat[0], (i - 1) * B, (i + 1) * B / 2, 0, { parent: g, cast: false, col: true }).visible = false; }
      ABC_STAIRS.push({ x, z, r: 0.28 });
    };
    stair(-6.45, 22.75, 0.5); stair(-4.75, 24.35, -2.3);
    for (const [x, y, z, rx, ry, rz] of [[-6.1, B / 2, 23.5, 0, 0.6, 0], [-6.25, B / 2, 23.62, 0, 1.3, 0], [-6.18, B * 1.5, 23.56, 0, 0.2, 0], [-4.9, B / 2, 22.85, 0, 0.9, 0], [-4.62, B * 0.62, 23.25, 0.5, 0.3, 0.9], [-6.7, B / 2, 24.2, 0, 2.1, 0], [-5.2, B / 2, 22.35, 0, 0.35, 0]])
      add(blockG, pickM(), x, y, z, { rx, ry, rz, col: new THREE.BoxGeometry(B, B, B) });
  }

  /* ------------------------------------------------------------------ */
  const NB = 440, BR = 0.086, BD = BR * 2, BD2 = BD * BD;
  const bp = new Float32Array(NB * 3), bq = new Float32Array(NB * 3), bv = new Float32Array(NB * 3), bb = new Float32Array(NB * 3);
  const bsleep = new Uint8Array(NB), bcalm = new Uint16Array(NB), bspd = new Float32Array(NB), bhit = new Uint8Array(NB);
  const HS = 4096, hHead = new Int32Array(HS), hNext = new Int32Array(NB), CELL = 1 / (BD * 1.05);
  const hsh = (ix, iy, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & (HS - 1);
  const ballGeo = new THREE.SphereGeometry(BR, 22, 16);
  const ballMesh = new THREE.InstancedMesh(ballGeo, std({ color: 0xffffff, roughness: 0.32 }), NB);
  ballMesh.castShadow = true; ballMesh.receiveShadow = true; ballMesh.frustumCulled = false; scene.add(ballMesh);
  {
    const pal = [0xd993c2, 0xc4d232, 0x7fe3a8, 0xe8742e, 0xe8eee8, 0xd993c2, 0xc4d232, 0x7fe3a8];
    const col = new THREE.Color(), m4 = new THREE.Matrix4(); let n = 0;
    for (let layer = 0; n < NB; layer++) { const off = (layer % 2) * BD * 0.52; for (let z = PIT.z0 + BR + 0.02 + off; z < PIT.z1 - BR - 0.01 && n < NB; z += BD * 1.04) for (let x = PIT.x0 + BR + 0.02 + off; x < PIT.x1 - BR - 0.01 && n < NB; x += BD * 1.04) {
      bp[n * 3] = x + (rand() - 0.5) * 0.012; bp[n * 3 + 1] = 0.075 + BR + layer * BD * 0.76; bp[n * 3 + 2] = z + (rand() - 0.5) * 0.012;
      col.setHex(pal[(rand() * pal.length) | 0]); ballMesh.setColorAt(n, col); m4.makeTranslation(bp[n * 3], bp[n * 3 + 1], bp[n * 3 + 2]); ballMesh.setMatrixAt(n, m4); n++;
    } }
    ballMesh.instanceColor.needsUpdate = true;
  }
  let ballsAwake = NB, ballMaxV2 = 0, thrown = -1, thrownT = 0;
  const BG = 8, THROW = 15;   // light plastic balls, strong throw: reaches the slide hole from anywhere in the pit
  function wake(i) { bsleep[i] = 0; bcalm[i] = 0; }

  // the room as its own environment map, as the playroom does once its balls have settled (call once a frame can be spared)
  let envDone = false;
  function captureEnv() {
    if (envDone) return; envDone = true;
    const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(0.1, 60, cubeRT); cubeCam.position.set(0.4, 1.6, -0.2); scene.add(cubeCam);
    for (const p of panels) p.visible = false;
    wUni.uCam.value.copy(cubeCam.position);
    renderer.shadowMap.needsUpdate = true;
    cubeCam.update(renderer, scene);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(cubeRT.texture).texture; pm.dispose();
    for (const p of panels) p.visible = true;
    scene.remove(cubeCam);
  }
  return { scene, wUni, panels, lamps, ballMesh, PIT, H, captureEnv };
}
