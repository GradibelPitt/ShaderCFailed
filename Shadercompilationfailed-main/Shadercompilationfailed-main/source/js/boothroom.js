// The projection booth's room, built to look like a real one (js/booth.js runs the game in it; js/store.js owns the hall).
// A multiplex-era 35 mm booth: painted block walls (the port wall matte black), a sealed concrete floor with rubber mats, a bare
// concrete ceiling with the lamphouse exhaust ducts going up through it, two fluorescent fittings. Two projectors on pedestals, each fed
// by a three-deck platter behind it, film threaded between them; a 19" equipment rack; a rewind bench with a work lamp; steel shelving with
// film cans; the electrical panel; fire shutters over the window; acoustic panels; the usual signs. Then the two things you use: the
// CHANNEL selector (a sloped control desk with a small monitor) and the red button on its yellow post.
// Every surface is a procedural tileable PBR set (colour, normal from a height field, roughness + cavity AO), made here at load.
// Measures: x from the screen's centre line SX, z from the booth side of the port wall ZF (negative = into the booth), y from the booth floor F.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildBoothRoom(C) {
  const { stage, renderer, L, YC } = C;
  let turnXf = null;   // turned(): while a thing is built turned about the vertical, its solids are the boxes round the turned footprint
  const solid = (x0, x1, z0, z1, y0, y1) => {
    if (turnXf) { const xs = [], zs = []; for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { const q = turnXf(x, z); xs.push(q[0]); zs.push(q[1]); } x0 = Math.min(...xs); x1 = Math.max(...xs); z0 = Math.min(...zs); z1 = Math.max(...zs); }
    C.solid(x0, x1, z0, z1, y0, y1);
  };
  const { SX, ZF, BOOTH, WIN, PASS, PY, BF } = L;
  const F = BF, CEIL = BOOTH.c, V3 = THREE.Vector3;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const X = (u) => SX + u, Y = (v) => F + v, Z = (w) => ZF + w;
  const U0 = BOOTH.x0 - SX, U1 = BOOTH.x1 - SX, W0 = BOOTH.z0 - ZF, HC = CEIL - F;   // the room in local measures: u U0..U1, w W0..0, v 0..HC
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rnd = mulberry32(35001);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------------------------------------------------------------- */
  /* procedural PBR textures                                           */
  /* ---------------------------------------------------------------- */
  function h2(i, j, s) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y, px, py, s) {   // tileable value noise, period px by py lattice cells
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
    const a = h2(x0, y0, s), b = h2(x1, y0, s), c = h2(x0, y1, s), d = h2(x1, y1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(u, v, base, oct, s, ay = 1) { let a = 0.5, t = 0, n = 0, f = base; for (let o = 0; o < oct; o++) { t += a * vn(u * f, v * f * ay, f, f * ay, s + o * 31); n += a; a *= 0.5; f *= 2; } return t / n; }
  // fn(u, v, o) fills o = [r, g, b, height, rough, ao] (0..1); out: colour, normal, rough(G)+ao(R) textures
  function pbr(S, fn, ns) {
    const col = new Uint8Array(S * S * 4), hgt = new Float32Array(S * S), ra = new Uint8Array(S * S * 4), o = [0, 0, 0, 0, 0, 1];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      o[5] = 1; fn(x / S, y / S, o); const i = y * S + x, k = i * 4;
      col[k] = clamp(o[0], 0, 1) * 255; col[k + 1] = clamp(o[1], 0, 1) * 255; col[k + 2] = clamp(o[2], 0, 1) * 255; col[k + 3] = 255;
      hgt[i] = o[3]; ra[k] = clamp(o[5], 0, 1) * 255; ra[k + 1] = clamp(o[4], 0, 1) * 255; ra[k + 2] = 0; ra[k + 3] = 255;
    }
    const nrm = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const xl = (x + S - 1) % S, xr = (x + 1) % S, yd = (y + S - 1) % S, yu = (y + 1) % S;
      const dx = (hgt[y * S + xr] - hgt[y * S + xl]) * ns, dy = (hgt[yu * S + x] - hgt[yd * S + x]) * ns, l = Math.hypot(dx, dy, 1), k = (y * S + x) * 4;
      nrm[k] = (-dx / l * 0.5 + 0.5) * 255; nrm[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[k + 3] = 255;
    }
    const mk = (d, srgb) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    return { map: mk(col, true), normalMap: mk(nrm), rough: mk(ra) };
  }
  const T = {};
  // painted concrete block, 390 x 190 mm in running bond, 10 mm joints; the tile is 1.2 m square (3 x 6 blocks)
  T.block = pbr(512, (u, v, o) => {
    const row = Math.floor(v * 6), bu = ((u * 3 + (row % 2 ? 0.5 : 0)) % 1), bv = (v * 6) % 1;
    const e = Math.min(Math.min(bu, 1 - bu) * 0.4, Math.min(bv, 1 - bv) * 0.2), face = sst(0.003, 0.0075, e);
    const id = h2(Math.floor(u * 3 + (row % 2 ? 0.5 : 0)) % 3, row, 9), pits = fbm(u, v, 24, 3, 3), peel = fbm(u, v, 128, 2, 5);
    const pit = sst(0.72, 0.8, fbm(u, v, 48, 2, 7));
    const h = face * (0.75 + 0.08 * id) + pits * 0.18 + peel * 0.05 - pit * 0.12;
    const c = 0.86 + (fbm(u, v, 4, 3, 11) - 0.5) * 0.07 + (id - 0.5) * 0.025 - (1 - face) * 0.1 - pit * 0.08;
    o[0] = c; o[1] = c * 0.995; o[2] = c * 0.985; o[3] = h; o[4] = 0.78 + (peel - 0.5) * 0.12 + (1 - face) * 0.1; o[5] = 0.55 + 0.45 * face - pit * 0.2;
  }, 6);
  // sealed concrete floor, 2 m tile, saw-cut joints on its edges, mottled, aggregate specks, a few old stains and tyre marks
  T.floor = pbr(1024, (u, v, o) => {
    const mott = fbm(u, v, 3, 5, 21), fine = fbm(u, v, 64, 2, 23), sp = vn(u * 420, v * 420, 420, 420, 25), stain = sst(0.6, 0.78, fbm(u, v, 2, 4, 27)), oil = sst(0.7, 0.82, fbm(u, v, 5, 3, 29));
    const joint = Math.min(u, 1 - u, v, 1 - v) < 0.0016 ? 1 : 0, swirl = 0.5 + 0.5 * Math.sin((u * 6 + fbm(u, v, 3, 2, 31) * 3) * Math.PI * 2);
    let c = 0.5 + (mott - 0.5) * 0.2 - stain * 0.1 - oil * 0.12 + (sp > 0.82 ? 0.08 : sp < 0.15 ? -0.07 : 0) + (swirl - 0.5) * 0.015 - joint * 0.25;
    o[0] = c * 1.02; o[1] = c; o[2] = c * 0.97; o[3] = fine * 0.25 + (sp > 0.82 ? 0.1 : 0) - joint * 0.6; o[4] = 0.62 + (mott - 0.5) * 0.3 + stain * 0.15 - oil * 0.2 + swirl * 0.06; o[5] = 1 - joint * 0.5;
  }, 3);
  // bare concrete ceiling slab, board-formed, rougher and darker
  T.ceil = pbr(512, (u, v, o) => {
    const b = (v * 8) % 1, board = sst(0, 0.03, Math.min(b, 1 - b)), g = fbm(u, v, 6, 4, 41), grain = fbm(u, v, 2, 3, 43, 16);
    const c = 0.46 + (g - 0.5) * 0.14 + (grain - 0.5) * 0.06 - (1 - board) * 0.06; o[0] = c; o[1] = c; o[2] = c * 0.98; o[3] = g * 0.4 + grain * 0.2 + board * 0.2; o[4] = 0.9; o[5] = 0.7 + 0.3 * board;
  }, 4);
  // ribbed / coin-top rubber matting, 0.25 m tile
  T.rubber = pbr(256, (u, v, o) => {
    const cu = (u * 8) % 1 - 0.5, cv = (v * 8) % 1 - 0.5, d = Math.hypot(cu, cv), coin = sst(0.34, 0.29, d), wear = fbm(u, v, 4, 3, 51);
    const c = 0.055 + coin * 0.02 + wear * 0.03; o[0] = c; o[1] = c; o[2] = c * 1.05; o[3] = coin * 0.6 + fbm(u, v, 64, 1, 53) * 0.05; o[4] = 0.86 - coin * 0.18 - wear * 0.1; o[5] = 0.7 + 0.3 * coin;
  }, 5);
  // hammertone enamel, the classic projector finish, 0.3 m tile
  T.hammer = pbr(256, (u, v, o) => {
    const r = 1 - Math.abs(fbm(u, v, 10, 3, 61) * 2 - 1), sp = fbm(u, v, 40, 2, 63);
    const c = 0.6 + (r - 0.5) * 0.12 + (sp - 0.5) * 0.06; o[0] = c; o[1] = c; o[2] = c; o[3] = r * 0.8 + sp * 0.2; o[4] = 0.4 + (sp - 0.5) * 0.15; o[5] = 0.8 + 0.2 * r;
  }, 5);
  // brushed aluminium, 0.5 m tile (streaks along u)
  T.brushed = pbr(256, (u, v, o) => {
    const s = vn(u * 3, v * 220, 3, 220, 71) * 0.6 + vn(u * 9, v * 640, 9, 640, 73) * 0.4, b = fbm(u, v, 3, 3, 75);
    const c = 0.7 + (s - 0.5) * 0.18 + (b - 0.5) * 0.05; o[0] = c; o[1] = c; o[2] = c * 1.01; o[3] = s * 0.15; o[4] = 0.26 + (s - 0.5) * 0.16 + (b - 0.5) * 0.1; o[5] = 1;
  }, 2);
  // galvanised steel, spangled, 0.8 m tile
  T.galv = pbr(256, (u, v, o) => {
    const cell = Math.floor(vn(u * 14, v * 14, 14, 14, 81) * 7) / 7, fl = fbm(u, v, 40, 2, 83), w = sst(0.65, 0.8, fbm(u, v, 3, 3, 85));
    const c = 0.6 + cell * 0.16 + (fl - 0.5) * 0.06 - w * 0.12; o[0] = c; o[1] = c * 1.01; o[2] = c * 1.03; o[3] = cell * 0.2 + fl * 0.1; o[4] = 0.3 + cell * 0.25 + w * 0.25; o[5] = 1;
  }, 2);
  // woven fabric for the acoustic panels, 0.12 m tile
  T.fabric = pbr(256, (u, v, o) => {
    const n = 48, iu = Math.floor(u * n), iv = Math.floor(v * n), fu = (u * n) % 1, fv = (v * n) % 1, over = (iu + iv) % 2;
    const thread = over ? Math.sin(fu * Math.PI) : Math.sin(fv * Math.PI), fib = fbm(u, v, 32, 2, 91);
    const c = 0.5 + (thread - 0.5) * 0.25 + (fib - 0.5) * 0.15; o[0] = c; o[1] = c; o[2] = c; o[3] = thread * 0.7 + fib * 0.2; o[4] = 0.97; o[5] = 0.6 + 0.4 * thread;
  }, 4);
  // varnished plywood bench top, 1 m tile
  T.wood = pbr(512, (u, v, o) => {
    const ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 24 + fbm(u, v, 2, 3, 101) * 3 + fbm(u, v, 8, 2, 103) * 0.4)), fine = vn(u * 6, v * 300, 6, 300, 105), wear = fbm(u, v, 3, 3, 107);
    const k = ring * ring; o[0] = 0.42 + k * 0.2 + fine * 0.05 - wear * 0.06; o[1] = 0.27 + k * 0.13 + fine * 0.03 - wear * 0.04; o[2] = 0.15 + k * 0.07 + fine * 0.02; o[3] = fine * 0.2 + ring * 0.1; o[4] = 0.38 + wear * 0.25; o[5] = 1;
  }, 2);
  // smooth stoved enamel (cabinets, fittings, the rack), faint orange peel, 0.5 m tile
  T.enamel = pbr(256, (u, v, o) => {
    const p = fbm(u, v, 48, 2, 111), d = fbm(u, v, 3, 3, 113); const c = 0.8 + (d - 0.5) * 0.06; o[0] = c; o[1] = c; o[2] = c; o[3] = p * 0.12; o[4] = 0.32 + (d - 0.5) * 0.12; o[5] = 1;
  }, 2);
  // cardboard, 0.4 m tile
  T.card = pbr(256, (u, v, o) => {
    const f = fbm(u, v, 24, 3, 121), fl = vn(u * 4, v * 160, 4, 160, 123); o[0] = 0.62 + (f - 0.5) * 0.08; o[1] = 0.47 + (f - 0.5) * 0.06; o[2] = 0.3 + (f - 0.5) * 0.04; o[3] = fl * 0.2; o[4] = 0.9; o[5] = 1;
  }, 2);

  const M = {};
  const mat = (name, t, o, uvS, ns = 1) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: t.map, normalMap: t.normalMap, roughnessMap: t.rough, aoMap: t.rough, aoMapIntensity: 1, roughness: 1, normalScale: new THREE.Vector2(ns, ns) }, o)); m.userData.uvS = uvS; M[name] = m; return m; };
  mat('wall', T.block, { color: 0xcdc6b4 }, 1.2);
  mat('wallDark', T.block, { color: 0x2b2c2f }, 1.2);
  mat('floor', T.floor, { color: 0xb4b0a8 }, 2.0);
  mat('stair', T.floor, { color: 0x9a978f }, 2.0);
  mat('ceil', T.ceil, { color: 0x8a8884 }, 2.4);
  mat('mat', T.rubber, { color: 0xffffff }, 0.25);
  mat('proj', T.hammer, { color: 0x627068, metalness: 0.35 }, 0.3, 0.18);
  mat('projDark', T.hammer, { color: 0x2c312f, metalness: 0.4 }, 0.3, 0.18);
  mat('alu', T.brushed, { color: 0xe2e5e5, metalness: 1 }, 0.5);
  mat('galv', T.galv, { color: 0xd4d8da, metalness: 0.85 }, 0.8);
  mat('fabric', T.fabric, { color: 0x555b66 }, 0.12, 0.8);
  mat('fabric2', T.fabric, { color: 0x6a4a40 }, 0.12, 0.8);
  mat('wood', T.wood, { color: 0xffffff }, 1.0);
  mat('enamel', T.enamel, { color: 0xd8d4c8, metalness: 0.15 }, 0.5);
  mat('grey', T.enamel, { color: 0x8d9290, metalness: 0.2 }, 0.5);
  mat('black', T.enamel, { color: 0x18191a, metalness: 0.3 }, 0.5);
  mat('yellow', T.enamel, { color: 0xe0ac16, metalness: 0.1 }, 0.5);
  mat('redPaint', T.enamel, { color: 0xa81c14, metalness: 0.1 }, 0.5);
  mat('card', T.card, { color: 0xffffff }, 0.4);
  M.chrome = new THREE.MeshStandardMaterial({ color: 0xe8eaea, metalness: 1, roughness: 0.12 });
  M.rubberB = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.7 });
  M.film = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.3, metalness: 0.15 });
  M.filmEdge = new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: 0.45, metalness: 0.1 });
  M.lens = new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.04, metalness: 0.9, emissive: 0x6c86b8, emissiveIntensity: 0.35 });
  M.bakelite = new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.28 });
  M.vinyl = new THREE.MeshStandardMaterial({ color: 0x1a1414, roughness: 0.45 });
  M.cable = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.55 });
  M.glow = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffe6c4, emissiveIntensity: 2.4 });   // xenon light through the lamphouse vents
  M.diffuser = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf2f6ff, emissiveIntensity: 2.2 });
  M.lightbox = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffaf0, emissiveIntensity: 1.1 });
  M.red = new THREE.MeshStandardMaterial({ color: 0xb0140c, roughness: 0.3, emissive: 0x500404, emissiveIntensity: 0.5 });

  /* ---------------------------------------------------------------- */
  /* geometry: merged per material, UVs in metres                      */
  /* ---------------------------------------------------------------- */
  const bins = new Map();
  const put = (m, g) => { if (!bins.has(m)) bins.set(m, []); const ng = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k); bins.get(m).push(ng); return ng; };
  const uvS = (m) => (m.userData && m.userData.uvS) || 1;
  // a box in local measures (u, v, w), world UVs; coll: also a solid
  function B(u0, u1, v0, v1, w0, w1, m, coll) {
    const a = Math.min(u0, u1), b = Math.max(u0, u1), c = Math.min(v0, v1), d = Math.max(v0, v1), e = Math.min(w0, w1), f = Math.max(w0, w1);
    const w = b - a, h = d - c, dd = f - e; if (w < 1e-4 || h < 1e-4 || dd < 1e-4) return;
    const g = new THREE.BoxGeometry(w, h, dd), s = uvS(m), uv = g.attributes.uv, dims = [[dd, h], [dd, h], [w, dd], [w, dd], [w, h], [w, h]];
    for (let fc = 0; fc < 6; fc++) for (let j = 0; j < 4; j++) { const i = fc * 4 + j; uv.setXY(i, uv.getX(i) * dims[fc][0] / s, uv.getY(i) * dims[fc][1] / s); }
    g.translate(X((a + b) / 2), Y((c + d) / 2), Z((e + f) / 2)); put(m, g); if (coll) solid(X(a), X(b), Z(e), Z(f), Y(c), Y(d));
  }
  // a geometry placed in local measures, with optional rotation; its UVs scaled to metres by sx, sy
  function G(g, m, u, v, w, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1) {
    if (sx !== 1 || sy !== 1) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); }
    const e = new THREE.Euler(rx, ry, rz, 'YXZ'); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e)); g.translate(X(u), Y(v), Z(w)); return put(m, g);
  }
  // a cylinder between two local points
  function cyl(a, b, r, m, seg = 16, r2) {
    const A = new V3(X(a[0]), Y(a[1]), Z(a[2])), Bv = new V3(X(b[0]), Y(b[1]), Z(b[2])), d = Bv.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg, 1), s = uvS(m), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r / s, uv.getY(i) * len / s);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2); return put(m, g);
  }
  // a vertical disc (cylinder) at local point, axis along 'x' | 'y' | 'z'
  function disc(u, v, w, r, t, m, axis = 'y', seg = 48) {
    const g = new THREE.CylinderGeometry(r, r, t, seg, 1), s = uvS(m), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r / s, uv.getY(i) * t / s);
    if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(X(u), Y(v), Z(w)); return put(m, g);
  }
  // a thin strip of film between two local points (width across x)
  function strip(a, b, wd = 0.035) {
    const A = new V3(X(a[0]), Y(a[1]), Z(a[2])), Bv = new V3(X(b[0]), Y(b[1]), Z(b[2])), d = Bv.clone().sub(A), len = d.length();
    const g = new THREE.BoxGeometry(wd, len, 0.0015); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2); put(M.film, g);
  }
  function flush() {
    for (const [m, gs] of bins) { const mg = mergeGeometries(gs); const mesh = new THREE.Mesh(mg, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); stage.add(mesh); gs.forEach((g) => g.dispose()); }
    bins.clear();
  }
  // build(): one thing built as usual, then turned by ang about the vertical through local (pu, pw): merged pieces, meshes, solids
  function turned(pu, pw, ang, build) {
    const px = X(pu), pz = Z(pw), c = Math.cos(ang), sn = Math.sin(ang), q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ang);
    const rot = (x, z) => { const dx = x - px, dz = z - pz; return [px + dx * c + dz * sn, pz - dx * sn + dz * c]; };
    const n0 = new Map(); for (const [m, gs] of bins) n0.set(m, gs.length); const k0 = stage.children.length;
    turnXf = rot; try { build(); } finally { turnXf = null; }
    const M4 = new THREE.Matrix4().makeTranslation(px, 0, pz).multiply(new THREE.Matrix4().makeRotationY(ang)).multiply(new THREE.Matrix4().makeTranslation(-px, 0, -pz));
    for (const [m, gs] of bins) for (let i = n0.get(m) || 0; i < gs.length; i++) gs[i].applyMatrix4(M4);
    for (const o of stage.children.slice(k0)) { const r = rot(o.position.x, o.position.z); o.position.x = r[0]; o.position.z = r[1]; o.quaternion.premultiply(q); }
    return (v) => { const r = rot(v.x, v.z); v.x = r[0]; v.z = r[1]; return v; };
  }
  // the angle that turns a thing at local (u, w) whose face looks along local (nu, nw) to look at local (tu, tw)
  const faceTo = (u, w, nu, nw, tu, tw) => Math.atan2(-(tw - w), tu - u) - Math.atan2(-nw, nu);
  const single = (geo, m, u, v, w) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(X(u), Y(v), Z(w)); mesh.castShadow = true; mesh.receiveShadow = true; stage.add(mesh); return mesh; };
  // canvas-drawn decals (signs, labels, faceplates), on a plane facing +w (into the room is -w), +u, -u ...
  function canvasTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.userData.g = g; return t; }
  function decal(tex, wd, ht, u, v, w, face, o = {}) {   // face: the way it looks: '-w' (into the room from the port wall), '+w', '+u', '-u', '+v'
    const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex, roughness: 0.55, transparent: !!o.alpha, alphaTest: o.alpha ? 0.02 : 0, polygonOffset: true, polygonOffsetFactor: -2 }, o.mat || {}));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), m); mesh.position.set(X(u), Y(v), Z(w));
    mesh.rotation.order = 'YXZ'; mesh.rotation.y = { '-w': Math.PI, '+w': 0, '+u': Math.PI / 2, '-u': -Math.PI / 2, '+v': 0 }[face]; if (face === '+v') mesh.rotation.x = -Math.PI / 2; if (o.tilt) mesh.rotation.x = o.tilt;
    mesh.receiveShadow = true; stage.add(mesh); return mesh;
  }
  function signTex(lines, { bg = '#f2efe6', fg = '#111', w = 512, h = 256, border = '#111', icon } = {}) {
    return canvasTex(w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = border; g.lineWidth = Math.max(4, w / 80); g.strokeRect(g.lineWidth, g.lineWidth, w - 2 * g.lineWidth, h - 2 * g.lineWidth);
      let x0 = 0; if (icon) { icon(g, h * 0.55, h / 2, h * 0.32); x0 = h * 0.5; }
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach(([t, s, wt], i) => { g.font = `${wt || 'bold'} ${s}px "Arial Narrow", Arial, Helvetica, sans-serif`; g.fillText(t, (w + x0) / 2, h * (i + 1) / (lines.length + 1)); });
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(80,70,50,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 20, 1 + Math.random() * 4); }   // a little grime
    });
  }
  // a soft contact shadow on the floor (no SSAO here, so the feet get a dark blot)
  const blobTex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const blobM = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  function blob(u, w, su, sw, k = 1, v = 0.002) { const m = new THREE.Mesh(new THREE.PlaneGeometry(su, sw), k === 1 ? blobM : Object.assign(blobM.clone(), { opacity: k })); m.rotation.x = -Math.PI / 2; m.position.set(X(u), Y(v), Z(w)); m.renderOrder = 1; stage.add(m); }

  /* ---------------------------------------------------------------- */
  /* the shell                                                         */
  /* ---------------------------------------------------------------- */
  const TH = 0.15, DZ0 = PASS.z0 - ZF, DZ1 = PASS.z1 - ZF;   // the door in the west wall
  B(U0 - TH, U1 + TH, -0.25, 0, W0 - TH, 0, M.floor, true);
  B(U0 - TH, U1 + TH, HC, HC + 0.2, W0 - TH, 0, M.ceil);
  B(U0 - TH, U1 + TH, 0, HC, W0 - TH, W0, M.wall, true);                                   // back wall
  B(U1, U1 + TH, 0, HC, W0, 0, M.wall, true);                                              // east
  B(U0 - TH, U0, 0, HC, W0, DZ0, M.wall, true); B(U0 - TH, U0, 0, HC, DZ1, 0, M.wall, true); B(U0 - TH, U0, 2.2, HC, DZ0, DZ1, M.wall);   // west, with the door
  // the port wall, booth side: matte black block round the window (the hall's own wall is behind it and does the stopping)
  const wu0 = WIN.x0 - SX, wu1 = WIN.x1 - SX, wv0 = WIN.y0 - F, wv1 = WIN.y1 - F;
  B(U0, U1, 0, wv0, -0.02, 0, M.wallDark); B(U0, U1, wv1, HC, -0.02, 0, M.wallDark); B(U0, wu0, wv0, wv1, -0.02, 0, M.wallDark); B(wu1, U1, wv0, wv1, -0.02, 0, M.wallDark);
  // a black skirting all round, a painted floor margin
  B(U0, U1, 0, 0.1, W0, W0 + 0.012, M.black); B(U1 - 0.012, U1, 0, 0.1, W0, -0.02, M.black); B(U0, U0 + 0.012, 0, 0.1, W0, DZ0, M.black); B(U0, U0 + 0.012, 0, 0.1, DZ1, -0.02, M.black);
  // the window: a steel channel frame, two mullions, a rubber gasket line, a deep sill
  { const fr = 0.05, d = 0.07;
    B(wu0 - fr, wu1 + fr, wv0 - 0.035, wv0, -0.16, 0, M.projDark, true); B(wu0 - fr, wu1 + fr, wv1, wv1 + fr, -d, -0.02, M.projDark);
    for (const u of [wu0 - fr, wu1, -1.33 - fr / 2, 1.33 - fr / 2]) B(u, u + fr, wv0, wv1, -d, -0.02, M.projDark);
    B(wu0, wu1, wv0, wv0 + 0.006, -0.03, -0.022, M.rubberB); B(wu0, wu1, wv1 - 0.006, wv1, -0.03, -0.022, M.rubberB); }
  // the doorway: a steel frame, the door itself standing open against the wall inside
  { const fu = U0 + 0.012; B(fu - 0.02, fu + 0.03, 0, 2.2, DZ0 - 0.05, DZ0, M.grey); B(fu - 0.02, fu + 0.03, 0, 2.2, DZ1, DZ1 + 0.05, M.grey); B(fu - 0.02, fu + 0.03, 2.15, 2.2, DZ0, DZ1, M.grey);
    const dw = DZ1 - DZ0 - 0.02; B(fu, fu + dw, 0.01, 2.13, DZ0 - 0.1, DZ0 - 0.055, M.grey); cyl([fu + dw - 0.12, 1.0, DZ0 - 0.1], [fu + dw - 0.12, 1.0, DZ0 - 0.15], 0.012, M.chrome, 10);
    B(fu + 0.1, fu + dw - 0.1, 1.9, 2.0, DZ0 - 0.105, DZ0 - 0.1, M.black);   // its closer arm, roughly
  }

  /* ---------------------------------------------------------------- */
  /* floor: mats, painted lines                                        */
  /* ---------------------------------------------------------------- */
  B(-1.7, 1.7, 0, 0.012, -1.55, -0.18, M.mat);            // where you stand at the window
  for (const s of [-1, 1]) B(s * 2.4 - 0.75, s * 2.4 + 0.75, 0, 0.012, -1.6, -1.3, M.mat);
  const PLAT = [-2.4, 2.4].map((u) => ({ u, w: -2.45 }));
  for (const P of PLAT) { const r = 0.82; for (const [a, b, c, d] of [[P.u - r, P.u + r, P.w - r, P.w - r + 0.05], [P.u - r, P.u + r, P.w + r - 0.05, P.w + r], [P.u - r, P.u - r + 0.05, P.w - r, P.w + r], [P.u + r - 0.05, P.u + r, P.w - r, P.w + r]]) B(a, b, 0, 0.002, c, d, M.yellow); }

  /* ---------------------------------------------------------------- */
  /* the projectors                                                    */
  /* ---------------------------------------------------------------- */
  const LENS_V = PY - F;   // lens height above this floor (the ports' height in the hall)
  const lampVents = [];
  for (const [n, pu] of [[1, -2.4], [2, 2.4]]) {
    const wc = -0.85, op = -Math.sign(pu);   // op: the operator's side (toward the middle)
    // pedestal on levelling feet
    for (const [a, b] of [[-0.2, -0.36], [0.2, -0.36], [-0.2, 0.36], [0.2, 0.36]]) { cyl([pu + a, 0, wc + b], [pu + a, 0.02, wc + b], 0.035, M.rubberB, 12); cyl([pu + a, 0.02, wc + b], [pu + a, 0.06, wc + b], 0.012, M.chrome, 10); }
    B(pu - 0.25, pu + 0.25, 0.06, 0.66, wc - 0.43, wc + 0.43, M.proj, true);
    B(pu - 0.26, pu + 0.26, 0.06, 0.1, wc - 0.44, wc + 0.44, M.projDark);                             // plinth band
    B(pu + op * 0.251, pu + op * 0.255, 0.16, 0.6, wc - 0.36, wc + 0.3, M.projDark);                 // access door outline
    B(pu + op * 0.252, pu + op * 0.258, 0.15, 0.61, wc - 0.37, wc + 0.31, M.proj);
    cyl([pu + op * 0.258, 0.45, wc + 0.24], [pu + op * 0.28, 0.45, wc + 0.24], 0.012, M.chrome, 10);      // handle
    for (let i = 0; i < 7; i++) B(pu - op * 0.256, pu - op * 0.262, 0.2 + i * 0.05, 0.215 + i * 0.05, wc - 0.25, wc + 0.25, M.projDark);   // louvres, the far side
    B(pu - 0.28, pu + 0.28, 0.66, 0.7, wc - 0.46, wc + 0.47, M.projDark);                             // deck
    // lamphouse, behind the head on the optical axis
    B(pu - 0.21, pu + 0.21, 0.7, 1.24, wc - 0.46, wc + 0.02, M.proj);
    B(pu - 0.215, pu + 0.215, 1.24, 1.27, wc - 0.47, wc + 0.03, M.projDark);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const v = 0.82 + i * 0.06; B(pu + s * 0.211, pu + s * 0.216, v, v + 0.022, wc - 0.38, wc - 0.06, i < 2 ? M.glow : M.projDark); }   // vents (the low ones lit from inside)
    { const g = new THREE.CircleGeometry(0.03, 20); G(g, M.glow, pu + op * 0.2125, 1.06, wc - 0.3, 0, op > 0 ? Math.PI / 2 : -Math.PI / 2, 0); disc(pu + op * 0.212, 1.06, wc - 0.3, 0.04, 0.012, M.chrome, 'x', 20); }   // the arc viewing port
    disc(pu, 1.31, wc - 0.22, 0.1, 0.08, M.galv, 'y', 24);                                            // exhaust collar
    cyl([pu, 1.35, wc - 0.22], [pu, HC, wc - 0.22], 0.105, M.galv, 24);                               // and the duct up through the slab
    disc(pu, 1.9, wc - 0.22, 0.118, 0.035, M.galv, 'y', 24); disc(pu, HC - 0.05, wc - 0.22, 0.16, 0.02, M.galv, 'y', 24);   // a damper band, the ceiling collar
    // the head: mechanism case, film door on the operator's side, soundhead below, lens turret in front
    B(pu - 0.15, pu + 0.15, 0.78, LENS_V + 0.16, wc + 0.02, wc + 0.36, M.projDark);
    B(pu + op * 0.151, pu + op * 0.156, 0.82, LENS_V + 0.12, wc + 0.05, wc + 0.33, M.proj);
    disc(pu + op * 0.16, LENS_V + 0.03, wc + 0.19, 0.035, 0.012, M.alu, 'x', 20);                      // the intermittent sprocket's cover
    for (const [v, w] of [[LENS_V + 0.13, wc + 0.08], [LENS_V - 0.12, wc + 0.08], [0.88, wc + 0.25]]) disc(pu + op * 0.17, v, w, 0.025, 0.03, M.alu, 'x', 16);   // rollers
    B(pu - 0.13, pu + 0.13, 0.7, 0.78, wc + 0.04, wc + 0.34, M.proj);                                 // soundhead
    B(pu - 0.1, pu + 0.1, LENS_V - 0.09, LENS_V + 0.09, wc + 0.36, wc + 0.4, M.projDark);             // turret plate
    cyl([pu, LENS_V, wc + 0.4], [pu, LENS_V, wc + 0.62], 0.05, M.black, 24); cyl([pu, LENS_V, wc + 0.47], [pu, LENS_V, wc + 0.5], 0.056, M.alu, 24);
    { const g = new THREE.CircleGeometry(0.045, 24); G(g, M.lens, pu, LENS_V, wc + 0.621); }
    disc(pu - 0.06, LENS_V + 0.03, wc + 0.44, 0.03, 0.12, M.black, 'z', 16);                            // the second lens on the turret
    // a lamp-hours meter and switches on the deck front, a label plate
    B(pu - 0.18, pu + 0.18, 0.6, 0.66, wc + 0.432, wc + 0.436, M.alu);
    decal(signTex([['PROJECTOR ' + n, 64]], { bg: '#c9cbc8', fg: '#1a1a1a', w: 256, h: 64, border: '#444' }), 0.16, 0.04, pu, 0.4, wc + 0.432, '+w', { mat: { metalness: 0.6, roughness: 0.35 } });
    lampVents.push(pu);
    // film: from the platter's brain up over the roller tree, across, down into the head; out of the soundhead back to the platter
    const P = PLAT[n - 1], fu = pu + op * 0.17;
    strip([fu, 1.42, P.w + 0.25], [fu, 1.72, P.w + 0.55]); strip([fu, 1.72, P.w + 0.55], [fu, LENS_V + 0.13, wc + 0.08]); strip([fu, LENS_V + 0.13, wc + 0.08], [fu, LENS_V + 0.03, wc + 0.16]);
    strip([fu, LENS_V + 0.03, wc + 0.22], [fu, LENS_V - 0.12, wc + 0.08]); strip([fu, LENS_V - 0.12, wc + 0.08], [fu, 0.88, wc + 0.25]); strip([fu, 0.88, wc + 0.25], [fu, 0.69, wc - 0.5]); strip([fu, 0.69, wc - 0.5], [fu, 0.98, P.w + 0.45]);
    blob(pu, wc, 0.9, 1.25, 0.9);
    // the platter: three decks on a column, film on two of them, the payout "brain" on the top one, a roller tree, a small control box
    { const pw = P.w; B(pu - 0.28, pu + 0.28, 0, 0.1, pw - 0.28, pw + 0.28, M.projDark, true); cyl([pu, 0.1, pw], [pu, 1.62, pw], 0.06, M.proj, 20);
      for (const [v, film, fr] of [[0.5, false, 0], [0.92, true, 0.4], [1.34, true, 0.6]]) {
        disc(pu, v, pw, 0.66, 0.014, M.alu, 'y', 72); disc(pu, v + 0.012, pw, 0.1, 0.03, M.projDark, 'y', 24);
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; B(pu + Math.cos(a) * 0.12 - 0.004, pu + Math.cos(a) * 0.6 + 0.004, v - 0.026, v - 0.008, pw - 0.012, pw + 0.012, M.proj); }
        if (film) { const ro = fr, g = new THREE.CylinderGeometry(ro, ro, 0.036, 72, 1, true); G(g, M.filmEdge, pu, v + 0.026, pw); const rg = new THREE.RingGeometry(0.11, ro, 72, 1); G(rg, M.film, pu, v + 0.045, pw, -Math.PI / 2); }
      }
      cyl([pu, 1.36, pw], [pu, 1.46, pw], 0.09, M.projDark, 20); B(pu - 0.05, pu + 0.05, 1.44, 1.5, pw + 0.05, pw + 0.28, M.projDark); disc(pu, 1.42, pw + 0.27, 0.025, 0.04, M.alu, 'x', 16);   // brain
      cyl([pu + op * 0.17, 0.1, pw + 0.55], [pu + op * 0.17, 1.76, pw + 0.55], 0.018, M.chrome, 12); B(pu + op * 0.17 - 0.06, pu + op * 0.17 + 0.06, 0, 0.03, pw + 0.49, pw + 0.61, M.projDark);
      for (const v of [0.98, 1.72]) disc(pu + op * 0.17, v, pw + 0.55, 0.03, 0.045, M.alu, 'x', 16);
      B(pu + op * 0.07, pu + op * 0.07 + op * 0.12, 0.62, 0.8, pw - 0.06, pw + 0.06, M.grey); B(pu + op * 0.19 - 0.003, pu + op * 0.19 + 0.003, 0.65, 0.77, pw - 0.04, pw + 0.04, M.black);
      solid(X(pu - 0.66), X(pu + 0.66), Z(pw - 0.66), Z(pw + 0.66), Y(0.44), Y(1.4));   // the decks: you would walk into the lowest one
      blob(pu, pw, 0.9, 0.9, 0.8); blob(pu, pw, 1.5, 1.5, 0.25); }
  }

  /* ---------------------------------------------------------------- */
  /* fire shutters over the window, one per projector                  */
  /* ---------------------------------------------------------------- */
  const shutT = signTex([['FIRE SHUTTER', 44], ['DO NOT OBSTRUCT', 30, 'normal']], { bg: '#c7231b', fg: '#fff', w: 512, h: 160, border: '#fff' });
  for (const pu of [-2.4, 2.4]) {
    const v0 = wv1 + 0.08; B(pu - 0.34, pu + 0.34, v0, v0 + 0.5, -0.06, -0.035, M.grey); for (const s of [-1, 1]) B(pu + s * 0.36 - 0.02, pu + s * 0.36 + 0.02, wv1 + 0.06, v0 + 0.62, -0.07, -0.02, M.projDark);
    decal(shutT, 0.32, 0.1, pu, v0 + 0.3, -0.064, '-w');
    cyl([pu, v0 + 0.5, -0.05], [pu, HC - 0.1, -0.08], 0.004, M.chrome, 6); B(pu - 0.02, pu + 0.02, v0 + 1.0, v0 + 1.04, -0.09, -0.07, M.yellow);   // chain, fusible link
  }
  decal(signTex([['KEEP PORT GLASS CLEAN', 40]], { w: 512, h: 96 }), 0.36, 0.068, wu1 + 0.35, 0.95, -0.021, '-w');

  /* ---------------------------------------------------------------- */
  /* the equipment rack (east wall)                                    */
  /* ---------------------------------------------------------------- */
  const blinkers = [];
  { const r0 = U1 - 0.72, r1 = U1 - 0.04, w0 = -2.3, w1 = -1.68, ht = 1.92, fu = r0;   // faces -u
    B(r0, r1, 0, ht, w0, w1, M.black, true); B(r0 - 0.01, r0, 0, ht, w0, w0 + 0.03, M.black); B(r0 - 0.01, r0, 0, ht, w1 - 0.03, w1, M.black);
    let v = 0.12; const units = [['SOUND PROCESSOR', 0.18, 'proc'], ['', 0.045, 'blank'], ['AMP 1  L C R', 0.13, 'amp'], ['AMP 2  LS RS SUB', 0.13, 'amp'], ['', 0.09, 'vent'], ['AUTOMATION', 0.13, 'auto'], ['', 0.045, 'blank'], ['NON-SYNC', 0.09, 'cd'], ['', 0.09, 'vent'], ['PATCH', 0.045, 'patch'], ['MONITOR', 0.09, 'mon'], ['', 0.4, 'empty']];
    for (const [name, h, kind] of units) {
      const top = v + h; if (kind === 'empty') { v = top; continue; }
      const face = kind === 'vent' || kind === 'blank' ? M.black : M.alu; B(fu - 0.008, fu, v + 0.003, top - 0.003, w0 + 0.03, w1 - 0.03, face);
      if (kind === 'vent') for (let i = 0; i < 6; i++) B(fu - 0.009, fu - 0.008, v + 0.012 + i * 0.012, v + 0.018 + i * 0.012, w0 + 0.08, w1 - 0.08, M.projDark);
      if (name) { const t = canvasTex(512, 64, (g) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 512, 64); g.fillStyle = '#1a1a1a'; g.font = 'bold 34px Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(name, 14, 32); });
        decal(t, 0.3, 0.0375, fu - 0.0085, top - 0.025, (w0 + w1) / 2 + 0.08, '-u', { alpha: true }); }
      if (kind === 'proc' || kind === 'amp' || kind === 'auto' || kind === 'mon') {   // LEDs, a few blink
        const n = kind === 'proc' ? 8 : 4; for (let i = 0; i < n; i++) { const c = i === 0 ? 0x30ff60 : (kind === 'amp' ? (i < 3 ? 0x30ff60 : 0xffb020) : 0xffb020);
          const m = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: c, emissiveIntensity: 2 }); const led = single(new THREE.SphereGeometry(0.0045, 8, 6), m, fu - 0.009, v + 0.035, w1 - 0.06 - i * 0.018); led.castShadow = false;
          if (i > 0 && rnd() < 0.55) blinkers.push({ m, base: 2, rate: 0.6 + rnd() * 5, ph: rnd() * 6 }); }
        for (let i = 0; i < (kind === 'amp' ? 2 : 3); i++) disc(fu - 0.018, v + h * 0.55, w0 + 0.08 + i * 0.07, 0.014, 0.02, M.bakelite, 'x', 16); }
      if (kind === 'proc') { const vu = canvasTex(256, 96, (g) => { g.fillStyle = '#0c1a10'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#5aff7a'; g.font = 'bold 30px monospace'; g.fillText('FMT 05', 18, 40); g.fillStyle = '#3ad060'; g.fillText('-20dB  A', 18, 78); });
        decal(vu, 0.1, 0.0375, fu - 0.0085, v + 0.09, (w0 + w1) / 2, '-u', { mat: { emissive: 0xffffff, emissiveMap: vu, emissiveIntensity: 0.9 } }); }
      if (kind === 'cd') B(fu - 0.01, fu - 0.008, v + 0.035, v + 0.05, w0 + 0.1, w0 + 0.32, M.black);
      if (kind === 'patch') for (let i = 0; i < 12; i++) disc(fu - 0.01, v + 0.022, w0 + 0.06 + i * 0.042, 0.006, 0.006, M.bakelite, 'x', 10);
      v = top;
    }
    for (let i = 0; i < 6; i++) { const a = [r1 - 0.1, 1.3 + i * 0.05, w0 + 0.1 + i * 0.07]; cyl(a, [a[0] + 0.02, HC, a[2] + 0.05], 0.009, M.cable, 8); }   // cables up to the tray
    blob((r0 + r1) / 2, (w0 + w1) / 2, 0.95, 0.85, 0.85); }
  // the cable tray across the ceiling, conduit, a sprinkler, a smoke detector
  { const tv = HC - 0.25; B(-3.2, U1 - 0.1, tv, tv + 0.012, -2.1, -1.8, M.galv); B(-3.2, U1 - 0.1, tv, tv + 0.07, -2.1, -2.095, M.galv); B(-3.2, U1 - 0.1, tv, tv + 0.07, -1.805, -1.8, M.galv);
    for (let u = -3.0; u < U1 - 0.2; u += 0.9) cyl([u, tv + 0.012, -1.95], [u, HC, -1.95], 0.006, M.galv, 6);
    for (let i = 0; i < 5; i++) cyl([-3.1, tv + 0.03, -2.05 + i * 0.05], [U1 - 0.15, tv + 0.03, -2.05 + i * 0.05], 0.008, M.cable, 6);
    for (const [u, w] of [[-1.5, -3.2], [1.5, -3.2], [0, -1.2]]) { disc(u, HC - 0.02, w, 0.035, 0.02, M.chrome, 'y', 16); cyl([u, HC - 0.03, w], [u, HC - 0.07, w], 0.007, M.chrome, 8); disc(u, HC - 0.075, w, 0.022, 0.006, M.chrome, 'y', 12); }
    disc(0.6, HC - 0.02, -2.6, 0.06, 0.04, M.enamel, 'y', 24); const sd = single(new THREE.SphereGeometry(0.005, 6, 4), new THREE.MeshStandardMaterial({ color: 0x100000, emissive: 0xff2010, emissiveIntensity: 2 }), 0.62, HC - 0.045, -2.6); blinkers.push({ m: sd.material, base: 2, rate: 0.5, ph: 0, blink: true }); }

  /* ---------------------------------------------------------------- */
  /* the rewind bench (back wall, west), shelving (back wall, east)     */
  /* ---------------------------------------------------------------- */
  let lampAt = null;
  { const b0 = U0 + 0.25, b1 = U0 + 2.6, wb = W0 + 0.02, wf = W0 + 0.78, top = 0.9;
    B(b0, b1, top - 0.045, top, wb, wf, M.wood, true); B(b0, b1, top - 0.08, top - 0.045, wf - 0.03, wf, M.grey);
    for (const u of [b0 + 0.03, b1 - 0.07]) for (const w of [wb + 0.03, wf - 0.07]) B(u, u + 0.04, 0, top - 0.045, w, w + 0.04, M.grey, true);
    B(b0 + 0.03, b1 - 0.03, 0.2, 0.225, wb + 0.03, wf - 0.03, M.grey);                                   // lower shelf
    // rewinds at each end, a reel on each, the light box and splicer between, cans on the shelf below
    const reelT = canvasTex(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.fillStyle = '#d8dcdc'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.ellipse(128 + Math.cos(a) * 72, 128 + Math.sin(a) * 72, 34, 22, a, 0, 7); g.fill(); } g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill(); });
    const reelM = new THREE.MeshStandardMaterial({ map: reelT, alphaTest: 0.5, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide });
    for (const [u, fr] of [[b0 + 0.35, 0.2], [b1 - 0.4, 0.12]]) {
      B(u - 0.05, u + 0.05, top, top + 0.04, wf - 0.4, wf - 0.2, M.proj); cyl([u, top + 0.04, wf - 0.3], [u, top + 0.24, wf - 0.3], 0.018, M.proj, 12);
      cyl([u - 0.04, top + 0.24, wf - 0.3], [u + 0.1, top + 0.24, wf - 0.3], 0.008, M.chrome, 8); cyl([u - 0.05, top + 0.24, wf - 0.3], [u - 0.12, top + 0.24, wf - 0.3], 0.005, M.chrome, 6);
      for (const s of [0.035, 0.075]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.19, 48), reelM); m.position.set(X(u + s), Y(top + 0.24), Z(wf - 0.3)); m.rotation.y = Math.PI / 2; m.castShadow = true; stage.add(m); }
      disc(u + 0.055, top + 0.24, wf - 0.3, fr, 0.034, M.film, 'x', 48);
    }
    B(b0 + 0.85, b1 - 0.95, top, top + 0.025, wf - 0.45, wf - 0.15, M.black); B(b0 + 0.87, b1 - 0.97, top + 0.025, top + 0.027, wf - 0.43, wf - 0.17, M.lightbox);   // light box
    B(b0 + 1.1, b0 + 1.3, top + 0.027, top + 0.06, wf - 0.36, wf - 0.24, M.grey); B(b0 + 1.12, b0 + 1.28, top + 0.06, top + 0.08, wf - 0.33, wf - 0.27, M.alu);   // splicer
    cyl([b0 + 1.45, top, wf - 0.2], [b0 + 1.45, top + 0.03, wf - 0.2], 0.035, M.yellow, 20);                // tape roll
    strip([b0 + 0.39, top + 0.42, wf - 0.3], [b0 + 1.0, top + 0.03, wf - 0.3]); strip([b0 + 1.0, top + 0.03, wf - 0.3], [b1 - 0.36, top + 0.36, wf - 0.3]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2 + (i % 2); j++) disc(b0 + 0.3 + i * 0.5, 0.245 + j * 0.035, wb + 0.35, 0.2, 0.033, i % 2 ? M.galv : M.grey, 'y', 40);
    // the work lamp, clamped to the back edge
    const lb = [b0 + 1.9, top, wb + 0.08]; cyl(lb, [lb[0], top + 0.45, lb[2] + 0.1], 0.008, M.black, 8); cyl([lb[0], top + 0.45, lb[2] + 0.1], [lb[0] - 0.25, top + 0.55, lb[2] + 0.35], 0.008, M.black, 8);
    cyl([lb[0] - 0.25, top + 0.58, lb[2] + 0.35], [lb[0] - 0.3, top + 0.46, lb[2] + 0.42], 0.07, M.black, 20, 0.03); lampAt = [lb[0] - 0.29, top + 0.48, lb[2] + 0.41];
    { const m = single(new THREE.CircleGeometry(0.06, 20), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xfff0d0, emissiveIntensity: 2.5 }), lampAt[0], lampAt[1] - 0.01, lampAt[2]); m.rotation.x = Math.PI / 2 - 0.4; m.castShadow = false; }
    // a stool, a bin of trims
    const su = b0 + 1.2, sw = wf + 0.35; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; cyl([su + Math.cos(a) * 0.17, 0, sw + Math.sin(a) * 0.17], [su + Math.cos(a) * 0.1, 0.6, sw + Math.sin(a) * 0.1], 0.011, M.chrome, 8); }
    disc(su, 0.32, sw, 0.15, 0.008, M.chrome, 'y', 24); disc(su, 0.62, sw, 0.17, 0.05, M.vinyl, 'y', 32); solid(X(su - 0.18), X(su + 0.18), Z(sw - 0.18), Z(sw + 0.18), Y(0), Y(0.66)); blob(su, sw, 0.5, 0.5, 0.6);
    { const g = new THREE.CylinderGeometry(0.15, 0.13, 0.36, 28, 1, true); G(g, M.galv, b1 + 0.25, 0.18, wf + 0.05, 0, 0, 0, 0.94 / 0.8, 0.36 / 0.8); disc(b1 + 0.25, 0.005, wf + 0.05, 0.13, 0.01, M.galv, 'y', 28);
      solid(X(b1 + 0.1), X(b1 + 0.4), Z(wf - 0.1), Z(wf + 0.2), Y(0), Y(0.36));
      for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = rnd() * 0.1; strip([b1 + 0.25 + Math.cos(a) * r, 0.36, wf + 0.05 + Math.sin(a) * r], [b1 + 0.25 + Math.cos(a + 1) * (r + 0.06), 0.42 + rnd() * 0.1, wf + 0.05 + Math.sin(a + 1) * 0.08]); }
      blob(b1 + 0.25, wf + 0.05, 0.42, 0.42, 0.7); }
    blob((b0 + b1) / 2, (wb + wf) / 2, b1 - b0 + 0.3, 1.0, 0.7);
    // above the bench: a wall shelf of cans, the changeover log, a NO SMOKING sign
    B(b0, b1, 1.55, 1.575, wb, wb + 0.32, M.grey); for (const u of [b0 + 0.2, b1 - 0.2]) B(u - 0.01, u + 0.01, 1.4, 1.55, wb, wb + 0.28, M.grey);
    for (let i = 0; i < 7; i++) { const n = 1 + (i * 3) % 4; for (let j = 0; j < n; j++) disc(b0 + 0.22 + i * 0.32, 1.59 + j * 0.034, wb + 0.17, 0.15, 0.032, [M.galv, M.grey, M.redPaint, M.galv][(i + j) % 4], 'y', 36); }
    decal(signTex([['NO SMOKING', 46], ['NITRATE OR NOT', 26, 'normal']], { w: 512, h: 200, icon: (g, x, y, r) => { g.strokeStyle = '#c4161c'; g.lineWidth = r * 0.22; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); g.stroke(); } }), 0.36, 0.14, b0 + 0.6, 1.95, W0 + 0.002, '+w');
  }
  { const s0 = 2.55, s1 = 4.35, wb = W0 + 0.02, wf = W0 + 0.5;   // steel shelving
    for (const u of [s0, s1 - 0.035]) for (const w of [wb, wf - 0.035]) B(u, u + 0.035, 0, 1.85, w, w + 0.035, M.grey, true);
    for (const v of [0.08, 0.5, 0.92, 1.34, 1.76]) B(s0, s1, v, v + 0.025, wb, wf, M.grey);
    const r = mulberry32(77);
    for (const v of [0.105, 0.525, 0.945, 1.365]) { let u = s0 + 0.05; while (u < s1 - 0.35) { const k = r();
      if (k < 0.45) { const n = 1 + Math.floor(r() * 5); for (let j = 0; j < n; j++) disc(u + 0.17, v + 0.017 + j * 0.034, (wb + wf) / 2, 0.16, 0.032, [M.galv, M.grey, M.redPaint][Math.floor(r() * 3)], 'y', 36); u += 0.36; }
      else if (k < 0.8) { const w = 0.25 + r() * 0.15, h = 0.15 + r() * 0.2; B(u, u + w, v + 0.025, v + 0.025 + h, wb + 0.04, wf - 0.04, M.card); B(u, u + w, v + 0.025 + h * 0.48, v + 0.025 + h * 0.52, wf - 0.041, wf - 0.04, M.yellow); u += w + 0.04; }
      else { B(u, u + 0.3, v + 0.025, v + 0.18, wb + 0.08, wf - 0.08, M.redPaint); B(u + 0.08, u + 0.22, v + 0.18, v + 0.2, (wb + wf) / 2 - 0.01, (wb + wf) / 2 + 0.01, M.black); u += 0.36; }   // a toolbox
    } }
    B(s0 + 0.1, s1 - 0.1, 1.785, 1.95, wb + 0.06, wf - 0.06, M.card);   // spare lamp, in its crate
    decal(signTex([['XENON LAMP 4 kW', 40], ['HANDLE WITH FACE SHIELD', 28, 'normal']], { bg: '#e8dcc0', w: 512, h: 128 }), 0.3, 0.075, (s0 + s1) / 2, 1.87, wf - 0.059, '-w', {});
    blob((s0 + s1) / 2, (wb + wf) / 2, s1 - s0 + 0.2, 0.75, 0.75); }
  // the electrical panel, its conduits
  { const pu = -0.9, v0 = 1.05, v1 = 1.85; B(pu - 0.28, pu + 0.28, v0, v1, W0, W0 + 0.12, M.grey); B(pu - 0.26, pu + 0.26, v0 + 0.02, v1 - 0.02, W0 + 0.12, W0 + 0.125, M.grey);
    cyl([pu + 0.2, v1 - 0.4, W0 + 0.128], [pu + 0.2, v1 - 0.3, W0 + 0.128], 0.008, M.chrome, 8);
    for (const du of [-0.18, -0.06, 0.06, 0.18]) cyl([pu + du, v1, W0 + 0.06], [pu + du, HC, W0 + 0.06], 0.016, M.galv, 10);
    decal(signTex([['PANEL P-2', 44], ['480 V  3 PH', 30, 'normal']], { w: 384, h: 160 }), 0.2, 0.083, pu, v1 - 0.12, W0 + 0.127, '+w');
    decal(signTex([['DANGER', 52], ['HIGH VOLTAGE', 34]], { bg: '#f2c018', w: 384, h: 192 }), 0.16, 0.08, pu, v0 + 0.2, W0 + 0.127, '+w'); }
  // the door side: PROJECTION ROOM sign, an exit sign over the door, a fire extinguisher, the wall phone
  decal(signTex([['PROJECTION ROOM', 48], ['AUTHORIZED PERSONNEL ONLY', 30, 'normal']], { w: 512, h: 160 }), 0.42, 0.13, U0 + 0.002, 1.55, DZ1 + 0.45, '+u');
  { const t = canvasTex(256, 96, (g) => { g.fillStyle = '#1a0303'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ff3a2e'; g.font = 'bold 66px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', 128, 52); });
    decal(t, 0.3, 0.11, U0 + 0.04, 2.35, (DZ0 + DZ1) / 2, '+u', { mat: { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.6 } }); B(U0, U0 + 0.035, 2.28, 2.42, (DZ0 + DZ1) / 2 - 0.17, (DZ0 + DZ1) / 2 + 0.17, M.enamel); }
  { const eu = U0 + 0.13, ew = DZ0 - 0.35; cyl([eu, 0.12, ew], [eu, 0.62, ew], 0.075, M.redPaint, 24); cyl([eu, 0.62, ew], [eu, 0.7, ew], 0.03, M.black, 12); B(eu - 0.01, eu + 0.07, 0.69, 0.71, ew - 0.012, ew + 0.012, M.black);
    cyl([eu, 0.6, ew + 0.06], [eu + 0.02, 0.3, ew + 0.1], 0.008, M.black, 6); B(U0, U0 + 0.012, 0.75, 0.85, ew - 0.04, ew + 0.04, M.grey); solid(X(eu - 0.08), X(eu + 0.08), Z(ew - 0.08), Z(ew + 0.08), Y(0), Y(0.7)); blob(eu, ew, 0.28, 0.28, 0.7);
    decal(signTex([['FIRE', 60], ['EXTINGUISHER', 34]], { bg: '#c7231b', fg: '#fff', border: '#fff', w: 256, h: 192 }), 0.14, 0.105, U0 + 0.002, 1.05, ew, '+u'); }
  { const pu = U0 + 0.02, pw = DZ1 + 1.1; B(pu, pu + 0.07, 1.2, 1.42, pw - 0.07, pw + 0.07, M.enamel); B(pu + 0.07, pu + 0.11, 1.24, 1.4, pw - 0.03, pw + 0.03, M.enamel); cyl([pu + 0.09, 1.25, pw + 0.02], [pu + 0.03, 0.95, pw + 0.04], 0.004, M.cable, 6);
    decal(signTex([['BOX OFFICE  201', 36], ['MANAGER  205', 36]], { w: 384, h: 160 }), 0.12, 0.05, pu + 0.002, 1.5, pw, '+u');
    const t = canvasTex(256, 320, (g) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#222'; g.font = 'bold 22px Arial'; g.fillText('CHANGEOVER LOG', 22, 34); g.font = '15px monospace'; for (let i = 0; i < 12; i++) { g.fillStyle = '#9ab'; g.fillRect(16, 60 + i * 21, 224, 1); g.fillStyle = '#334'; if (i < 7) g.fillText(['SCR1 R1  19:02 OK', 'SCR1 R2  19:21 OK', 'SCR1 R3  19:40 OK', 'SCR1 R4  20:01 --', 'SCR1 R4  20:01 --', 'SCR1 R4  20:01 --', 'S-0417'][i], 20, 56 + i * 21); } });
    B(pu, pu + 0.008, 1.04, 1.36, pw + 0.22, pw + 0.47, M.wood); decal(t, 0.22, 0.28, pu + 0.009, 1.19, pw + 0.345, '+u'); B(pu + 0.008, pu + 0.016, 1.32, 1.35, pw + 0.3, pw + 0.39, M.chrome); }
  // acoustic panels: side walls and the back wall's upper half (fabric over mineral board, reveals between)
  { const panel = (u0, u1, v0, v1, w0, w1, alt) => B(u0, u1, v0, v1, w0, w1, alt ? M.fabric2 : M.fabric);
    for (let w = -0.35; w > W0 + 0.6; w -= 1.22) for (let v = 1.15; v < HC - 0.3; v += 0.62) { const a = w - 1.18, alt = ((w * 10 | 0) + (v * 10 | 0)) % 3 === 0;
      if (!(a < -1.55 && w > -2.35 && v < 2.0)) panel(U1 - 0.05, U1, v, v + 0.6, a, w, alt);   // (not behind the rack)
      if (w < DZ1 - 0.1 || a > DZ1 + 0.1) { if (!(v < 2.3 && a < DZ1 + 0.2 && w > DZ0 - 0.2)) panel(U0, U0 + 0.05, v, v + 0.6, Math.max(a, W0 + 0.05), w, !alt); } }
    for (let u = U0 + 0.3; u < U1 - 1.2; u += 1.22) for (const v of [2.05, 2.67]) panel(u, u + 1.2, v, v + 0.6, W0, W0 + 0.05, ((u * 10 | 0) + (v * 10 | 0)) % 4 === 0); }
  // cables across the floor: projector pedestals to a floor box, the rack to the wall
  { const tube = (pts, r = 0.012) => { const c = new THREE.CatmullRomCurve3(pts.map(([u, v, w]) => new V3(X(u), Y(v), Z(w)))); put(M.cable, new THREE.TubeGeometry(c, 48, r, 8, false)); };
    tube([[-2.4, 0.15, -0.42], [-2.2, 0.012, -0.3], [-1.0, 0.012, -0.12], [0, 0.012, -0.1], [1.0, 0.012, -0.14], [2.2, 0.012, -0.3], [2.4, 0.15, -0.42]]);
    tube([[2.65, 0.1, -1.0], [3.2, 0.012, -1.2], [4.8, 0.012, -1.5], [U1 - 0.6, 0.02, -1.75]]); tube([[-2.15, 0.2, -1.1], [-1.6, 0.012, -1.7], [-1.0, 0.012, W0 + 0.15], [-0.85, 0.15, W0 + 0.05]], 0.009);
    B(-0.12, 0.12, 0, 0.018, -0.2, -0.04, M.grey); }

  /* ---------------------------------------------------------------- */
  /* the two things you use                                            */
  /* ---------------------------------------------------------------- */
  // CHANNEL: a sloped control desk on the left of where you stand; built facing the middle (+u), then turned to face where you stand (user 2026-12-16)
  const CU = -1.35, CW = -0.8, FACE_U = -0.1, FACE_W = -2.4;   // FACE: the spot in the booth both things turn to
  let KNOB_P, monTex, knob, knobSpin;
  const deskTurn = turned(CU, CW, faceTo(CU, CW, 1, 0, FACE_U, FACE_W), () => {
  { const sh = new THREE.Shape(); sh.moveTo(-0.25, 0); sh.lineTo(0.2, 0); sh.lineTo(0.2, 0.62); sh.lineTo(-0.1, 0.95); sh.lineTo(-0.25, 0.95); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.52, bevelEnabled: false }); g.translate(0, 0, -0.26);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.5, uv.getY(i) / 0.5);
    G(g, M.grey, CU, 0, CW); solid(X(CU - 0.25), X(CU + 0.2), Z(CW - 0.26), Z(CW + 0.26), Y(0), Y(0.95));
    B(CU - 0.26, CU + 0.21, 0, 0.05, CW - 0.27, CW + 0.27, M.projDark); blob(CU, CW, 0.75, 0.8, 0.85);
    // the faceplate on the slope
    const ang = Math.atan2(0.3, 0.33);   // the slope's tilt from vertical
    const fp = canvasTex(512, 512, (c) => {
      c.fillStyle = '#c3c6c4'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; c.fillRect(0, Math.random() * 512, 512, 1); }
      c.fillStyle = '#1b1b1b'; c.font = 'bold 40px "Arial Narrow", Arial'; c.textAlign = 'center'; c.fillText('CHANNEL SELECT', 256, 62);
      c.font = 'bold 34px Arial'; const cx = 256, cy = 290; ['0', '1', '2', '3', '4'].forEach((t, i) => { const a = -Math.PI / 2 - 1.2 + i * 0.6; c.fillText(t, cx + Math.cos(a) * 150, cy + Math.sin(a) * 150 + 12); c.fillRect(cx + Math.cos(a) * 112 - 3, cy + Math.sin(a) * 112 - 3, 6, 6); });
      c.font = '24px Arial'; c.fillText('REEL', cx, cy + 165); c.textAlign = 'left'; c.font = 'bold 22px Arial'; c.fillText('POWER', 30, 470); c.fillText('LAMP', 390, 470);
      c.strokeStyle = '#555'; c.lineWidth = 3; c.strokeRect(8, 8, 496, 496); for (const [x, y] of [[20, 20], [492, 20], [20, 492], [492, 492]]) { c.fillStyle = '#888'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); }
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: fp, metalness: 0.7, roughness: 0.35 }));
    const mid = new V3(X(CU + 0.05), Y(0.785), Z(CW)); plate.position.copy(mid); plate.rotation.order = 'YXZ'; plate.rotation.y = Math.PI / 2; plate.rotation.x = -ang; plate.translateZ(0.003); stage.add(plate); plate.receiveShadow = true;
    var knobBase = plate.clone(false); knobBase.geometry = undefined;
    var faceQ = plate.quaternion.clone(), faceN = new V3(0, 0, 1).applyQuaternion(faceQ), faceUp = new V3(0, 1, 0).applyQuaternion(faceQ);
    var knobAt = mid.clone().addScaledVector(faceUp, -0.02).addScaledVector(faceN, 0.004);
    // toggles and lamps under the knob
    for (const s of [-1, 1]) { const p = mid.clone().addScaledVector(faceUp, -0.165).addScaledVector(new V3(1, 0, 0).applyQuaternion(faceQ), s * 0.13).addScaledVector(faceN, 0.01);
      const lm = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshStandardMaterial({ color: 0x100800, emissive: s < 0 ? 0x40ff60 : 0xffa020, emissiveIntensity: 1.6 })); lm.position.copy(p); stage.add(lm); }
    // the monitor: a small CRT on the desk's back shelf, tilted down at you
    B(CU - 0.25, CU - 0.06, 0.95, 1.14, CW - 0.12, CW + 0.12, M.enamel); B(CU - 0.24, CU - 0.07, 0.93, 0.95, CW - 0.1, CW + 0.1, M.projDark);
  }
  monTex = canvasTex(256, 160, () => {}); monTex.minFilter = THREE.LinearFilter; monTex.anisotropy = 1;
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.115), new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false })); m.position.set(X(CU - 0.055), Y(1.045), Z(CW)); m.rotation.order = 'YXZ'; m.rotation.y = Math.PI / 2; m.rotation.x = -0.28; stage.add(m);
    B(CU - 0.064, CU - 0.058, 0.97, 1.12, CW - 0.115, CW - 0.09, M.projDark); B(CU - 0.064, CU - 0.058, 0.97, 1.12, CW + 0.09, CW + 0.115, M.projDark); }
  // the knob (a bakelite pointer knob on the slope); turning it turns knobSpin about the face's normal
  knob = new THREE.Group(); knob.position.copy(knobAt); knob.quaternion.copy(faceQ); stage.add(knob);
  knobSpin = new THREE.Group(); knob.add(knobSpin);
  { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.035, 32), M.bakelite); k.rotation.x = Math.PI / 2; k.position.z = 0.018; k.castShadow = true; knobSpin.add(k);
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.064, 0.008, 32), M.alu); sk.rotation.x = Math.PI / 2; sk.position.z = 0.004; knobSpin.add(sk);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.022), M.bakelite); p.position.set(0, 0.012, 0.037); knobSpin.add(p);
    const ln = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.04, 0.002), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 })); ln.position.set(0, 0.03, 0.049); knobSpin.add(ln); }
  KNOB_P = knobAt.clone().addScaledVector(faceN, 0.03);
  });
  deskTurn(KNOB_P);

  // the red button: a yellow steel post on the right of where you stand, its lamps on the face toward you (built facing -u, then turned like the desk)
  const BU = 1.15, BW = -0.8;
  let syncLamp, rowLamps, BTN_P, CAP_Y, cap, capStem;
  const postTurn = turned(BU, BW, faceTo(BU, BW, -1, 0, FACE_U, FACE_W), () => {
  B(BU - 0.09, BU + 0.09, 0, 0.6, BW - 0.09, BW + 0.09, M.yellow, true); B(BU - 0.13, BU + 0.13, 0, 0.03, BW - 0.13, BW + 0.13, M.projDark); blob(BU, BW, 0.45, 0.45, 0.8);
  B(BU - 0.105, BU + 0.105, 0.6, 0.64, BW - 0.105, BW + 0.105, M.yellow);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) disc(BU + a * 0.08, 0.642, BW + b * 0.08, 0.008, 0.006, M.chrome, 'y', 8);
  disc(BU, 0.648, BW, 0.068, 0.016, M.chrome, 'y', 32);
  cap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.red); cap.scale.y = 0.55; cap.position.set(X(BU), Y(0.656), Z(BW)); cap.castShadow = true; stage.add(cap);
  capStem = single(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 32), M.red, BU, 0.656, BW);
  const lampM = (c) => new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: c, emissiveIntensity: 0 });
  syncLamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 10, 0, Math.PI), lampM(0xffffff)); syncLamp.rotation.y = -Math.PI / 2; syncLamp.position.set(X(BU - 0.09), Y(0.5), Z(BW)); stage.add(syncLamp);
  disc(BU - 0.091, 0.5, BW, 0.028, 0.006, M.chrome, 'x', 20);
  rowLamps = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 6), lampM(0xffffff)); m.position.set(X(BU - 0.092), Y(0.4), Z(BW + 0.064 - i * 0.016)); stage.add(m); rowLamps.push(m); disc(BU - 0.0905, 0.4, BW + 0.064 - i * 0.016, 0.0095, 0.002, M.black, 'x', 10); }
  decal(signTex([['SYNC', 40]], { bg: '#1b1b1b', fg: '#e0ac16', border: '#e0ac16', w: 256, h: 96 }), 0.07, 0.026, BU - 0.0905, 0.44, BW, '-u');
  BTN_P = new V3(X(BU), Y(0.68), Z(BW));
  CAP_Y = Y(0.656);
  });
  postTurn(BTN_P);

  /* ---------------------------------------------------------------- */
  /* light                                                             */
  /* ---------------------------------------------------------------- */
  // two fluorescent fittings (area lights), a work lamp over the bench (a spot, the one shadow caster), the window's own glow
  const tubes = [];
  for (const [u, w] of [[-1.2, -1.9], [1.6, -2.9], [0.3, -0.85]]) {
    const v = HC - 0.32; B(u - 0.64, u + 0.64, v, v + 0.07, w - 0.11, w + 0.11, M.enamel);
    for (const s of [-1, 1]) cyl([u + s * 0.55, v + 0.07, w], [u + s * 0.55, HC, w], 0.004, M.chrome, 6);
    const dm = M.diffuser.clone(); const d = single(new THREE.PlaneGeometry(1.24, 0.18), dm, u, v - 0.001, w); d.rotation.x = Math.PI / 2; d.castShadow = false;
    const ra = new THREE.RectAreaLight(0xeef3ff, 24, 1.24, 0.18); ra.position.set(X(u), Y(v - 0.01), Z(w)); ra.lookAt(X(u), Y(0), Z(w)); stage.add(ra);
    tubes.push({ ra, dm, base: 24 });
  }
  const spot = new THREE.SpotLight(0xffdcae, 3.2, 3.2, 0.75, 0.6, 2); spot.position.set(X(lampAt[0]), Y(lampAt[1]), Z(lampAt[2])); spot.target.position.set(X(lampAt[0] - 0.05), Y(0.9), Z(lampAt[2] + 0.3));
  spot.castShadow = true; { const s = window.SCF_QUALITY && window.SCF_QUALITY.low ? 512 : 1024; spot.shadow.mapSize.set(s, s); } spot.shadow.camera.near = 0.05; spot.shadow.camera.far = 3.5; spot.shadow.bias = -0.0008; spot.shadow.normalBias = 0.02;
  stage.add(spot); stage.add(spot.target);
  const fill = new THREE.PointLight(0xd8dce0, 3.0, 8, 1.4); fill.position.set(X(0), Y(HC - 0.6), Z(-2.3)); stage.add(fill);   // the light the walls and floor throw back up (lights the ceiling, softens the shadows)
  const winL = new THREE.PointLight(0xb8c8e0, 0, 7, 1.2); winL.position.set(SX, F + 0.9, ZF - 0.6); stage.add(winL);
  // the stair up: concrete steps, yellow nosings, a galvanised rail on brackets, a caged bulb at the top
  { const N = Math.ceil((F - YC) / 0.12), rise = (F - YC) / N, xa = PASS.x0 + 0.9, xb = PASS.x1 - 0.5, tread = (xb - xa) / N, wz0 = PASS.z0 - ZF, wz1 = PASS.z1 - ZF, uS = (x) => x - SX, yL = (y) => y - F;
    B(uS(PASS.x0), uS(xa), yL(YC) - 0.2, yL(YC), wz0 - TH, wz1 + TH, M.stair, true);
    for (let i = 1; i <= N; i++) { const x0 = xa + (i - 1) * tread; B(uS(x0), uS(x0 + tread + (i === N ? 0 : 0.002)), yL(YC) - 0.2, yL(YC + i * rise), wz0, wz1, M.stair, true);
      B(uS(x0), uS(x0 + 0.03), yL(YC + i * rise) - 0.006, yL(YC + i * rise) + 0.001, wz0 + 0.04, wz1 - 0.04, M.yellow); }
    B(uS(xb), uS(PASS.x1), -0.2, 0, wz0 - TH, wz1 + TH, M.stair, true);
    B(uS(PASS.x0), uS(PASS.x1), yL(PASS.c), yL(PASS.c) + 0.15, wz0 - TH, wz1 + TH, M.ceil);
    B(uS(PASS.x0 + TH), uS(PASS.x1 - TH), yL(YC) - 0.2, yL(PASS.c), wz0 - TH, wz0, M.wall, true); B(uS(PASS.x0 + TH), uS(PASS.x1 - TH), yL(YC) - 0.2, yL(PASS.c), wz1, wz1 + TH, M.wall, true);
    B(uS(PASS.x0 - 0.05), uS(PASS.x0 + TH), yL(YC + 2.4), yL(PASS.c), wz0, wz1, M.wall);
    const a = [uS(xa), yL(YC) + 0.75, wz1 - 0.06], b = [uS(xb), 0.75, wz1 - 0.06]; cyl(a, b, 0.019, M.galv, 12);
    for (let k = 0; k <= 4; k++) { const f = k / 4, p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2]]; cyl([p[0], p[1] - 0.005, p[2]], [p[0], p[1] - 0.005, wz1 - 0.005], 0.008, M.galv, 8); }
    const bv = yL(PASS.c) - 0.15, bu = uS(xb) - 0.4, bw = (wz0 + wz1) / 2;
    single(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd8a8, emissiveIntensity: 1.6 }), bu, bv, bw).castShadow = false;
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, wireframe: true })); cage.position.set(X(bu), Y(bv), Z(bw)); stage.add(cage);
    const pl = new THREE.PointLight(0xffd8a8, 1.6, 7, 1.2); pl.position.set(X(bu), Y(bv - 0.2), Z(bw)); stage.add(pl);
    // PROJECTION, over the corridor-side door
    const t = signTex([['PROJECTION', 60]], { bg: '#121310', fg: '#d8d2b8', border: '#8a8a7a', w: 512, h: 96 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.16), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 })); m.position.set(PASS.x0 - 0.005, YC + 2.52, (PASS.z0 + PASS.z1) / 2); m.rotation.y = -Math.PI / 2; stage.add(m); }

  flush();

  // a picture of the booth itself for its shiny things to reflect (instead of the shop's), taken once the rest of the store is lit
  function captureEnv() {
    try {
      const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.05, 30, rt); cc.position.set(SX, F + 1.4, ZF - 2.0); stage.add(cc); cc.update(renderer, stage); stage.remove(cc);
      const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose();
      for (const m of Object.values(M)) { m.envMap = env; m.envMapIntensity = 0.8; }
      M.alu.envMapIntensity = M.chrome.envMapIntensity = M.galv.envMapIntensity = 1.1;
    } catch (e) { console.warn('booth env', e); }
  }
  // per frame: the rack's LEDs; the fluorescents (k = 0..1, flicker with the static)
  function tick(t, flick) {
    for (const b of blinkers) b.m.emissiveIntensity = b.blink ? (Math.sin(t * Math.PI * 2 * b.rate) > 0.97 ? b.base : 0.05) : (Math.sin(t * b.rate + b.ph) > -0.2 ? b.base : 0.15);
    let kk = 1; for (const tb of tubes) { const k = flick > 0.5 ? (Math.random() < 0.3 ? 0.15 : 1) : 1; kk = Math.min(kk, k); tb.ra.intensity = tb.base * k; tb.dm.emissiveIntensity = 2.2 * k; } fill.intensity = 3.0 * kk;
  }
  return { KNOB_P, BTN_P, monTex, syncLamp, rowLamps, winL, captureEnv, tick,
    setKnob(a) { knobSpin.rotation.z = a; },
    setCap(press, glow) { cap.position.y = CAP_Y - press * 0.012; capStem.position.y = CAP_Y - press * 0.012; M.red.emissiveIntensity = 0.5 + glow; } };
}
