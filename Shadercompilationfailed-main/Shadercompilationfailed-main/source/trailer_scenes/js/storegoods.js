// The stock on the store's shelves (js/store.js). Seven kinds of thing, each its own model, each printed in a handful of designs:
// cartons (cereal, home, hardware, candy, outdoor, pool, soda 12-packs), cans (soda; aerosols), PET bottles, foil chip bags, laundry
// and pool-chlorine jugs, bagged loaves, and the price tags on the shelf edge. All of it instanced: one InstancedMesh per kind, the
// design picked per instance from that kind's atlas by an instanced cell offset (aCell), so the whole store is a dozen draw calls.
// Sizes are the real ones at the store's scale (about 3/4: its shelving is 1.22 m high). Fronts face +x in a kind's own geometry.
// Brand names are made up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function makeGoods(renderer, rand) {
  const V3 = THREE.Vector3, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pick = (a) => a[Math.floor(rand() * a.length)];

  /* ---------------------------------------------------------------- */
  /* drawing helpers                                                   */
  /* ---------------------------------------------------------------- */
  const FONT = '"Trebuchet MS", "Arial Black", Arial, Helvetica, sans-serif';
  function T(g, s, x, y, px, col, o = {}) {
    g.save(); g.font = `${o.w || 'bold'} ${px}px ${o.f || FONT}`; g.textAlign = o.a || 'center'; g.textBaseline = 'middle';
    const m = g.measureText(s).width; if (o.max && m > o.max) { g.translate(x, y); g.scale(o.max / m, 1); x = 0; y = 0; }
    if (o.rot) { g.translate(x, y); g.rotate(o.rot); x = 0; y = 0; }
    if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.sw || px * 0.16; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
    if (o.shadow) { g.shadowColor = o.shadow; g.shadowOffsetY = px * 0.06; g.shadowBlur = px * 0.08; }
    g.fillStyle = col; g.fillText(s, x, y); g.restore();
  }
  function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
  function rad(g, x, y, r0, r1, stops) { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function ell(g, x, y, rx, ry, fill, stroke, lw) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.lineWidth = lw || 2; g.strokeStyle = stroke; g.stroke(); } }
  function barcode(g, x, y, w, h) {
    g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.fillStyle = '#111'; let u = x + w * 0.06; const r = Math.sin(x * 13.1 + y * 7.7);
    for (let i = 0; u < x + w * 0.94; i++) { const bw = (1 + ((i * 7 + Math.floor(r * 50)) % 3)) * w / 90; if (i % 2 === 0) g.fillRect(u, y + h * 0.08, bw, h * 0.72); u += bw; }
    g.font = `${Math.max(6, h * 0.16)}px monospace`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText('0 12345 67890 5', x + w / 2, y + h);
  }
  function lines(g, x, y, w, h, n, col) { g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(x, y + i * h / n, w * (0.55 + 0.45 * Math.abs(Math.sin(i * 2.7 + x))), Math.max(1, h / n * 0.45)); }
  function nutrition(g, x, y, w, h) {
    g.fillStyle = '#fbfaf5'; g.fillRect(x, y, w, h); g.strokeStyle = '#111'; g.lineWidth = Math.max(1, w * 0.012); g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    T(g, 'Nutrition Facts', x + w / 2, y + h * 0.08, w * 0.13, '#111', { max: w * 0.9 });
    g.fillStyle = '#111'; g.fillRect(x + w * 0.05, y + h * 0.15, w * 0.9, h * 0.025); g.fillRect(x + w * 0.05, y + h * 0.3, w * 0.9, h * 0.012);
    for (let i = 0; i < 9; i++) { const yy = y + h * (0.34 + i * 0.07); g.fillRect(x + w * 0.05, yy + h * 0.05, w * 0.9, 1); g.fillRect(x + w * 0.07, yy + h * 0.015, w * (0.3 + 0.25 * Math.abs(Math.sin(i * 1.9))), h * 0.022); g.fillRect(x + w * 0.8, yy + h * 0.015, w * 0.12, h * 0.022); }
  }
  // a front drawn at its real size (K px per metre) then stretched into its place in the atlas, so it maps back undistorted
  const K = 2600;
  function art(wm, hm, draw) { const cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(wm * K)); cv.height = Math.max(8, Math.round(hm * K)); draw(cv.getContext('2d'), cv.width, cv.height); return cv; }
  // an atlas: one cell per design, row by row; each design gets its cell's offset (cu, cv) in uv
  const textures = [];
  function atlas(designs, cols, cw, ch, paint) {
    const rows = Math.ceil(designs.length / cols), cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = rows * ch; const g = cv.getContext('2d');
    designs.forEach((d, i) => { const c = i % cols, r = Math.floor(i / cols); g.save(); g.translate(c * cw, r * ch); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); paint(g, d, cw, ch); g.restore(); d.cu = c / cols; d.cv = 1 - (r + 1) / rows; });
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; textures.push(t);
    return { tex: t, cs: new THREE.Vector2(1 / cols, 1 / rows) };
  }
  // the material reads its design's cell: uv (inset a little against bleeding at the cell's edge) scaled into the cell, plus the cell's offset
  function cellMat(o, cs) {
    const m = new THREE.MeshStandardMaterial(o);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uCellS = { value: cs };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nuniform vec2 uCellS;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = (vMapUv * 0.985 + 0.0075) * uCellS + aCell;\n#endif');
    };
    m.customProgramCacheKey = () => 'scfCell';
    return m;
  }
  // uv by the face a vertex is on (box-like geometry, before any bending): front/back (+-x), ends (+-z), top/bottom (+-y), each into a region [u0, v0, u1, v1]
  function faceUV(geo, R, dims = [1, 1, 1]) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / dims[0], y = p.getY(i) / dims[1], z = p.getZ(i) / dims[2], nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      let u, v, r;
      if (ax >= ay && ax >= az) { u = nx > 0 ? 0.5 - z : 0.5 + z; v = y + 0.5; r = R.front; }
      else if (az >= ay) { u = nz > 0 ? x + 0.5 : 0.5 - x; v = y + 0.5; r = R.side; }
      else { u = 0.5 - z; v = x + 0.5; r = R.top; }
      u = Math.min(1, Math.max(0, u)); v = Math.min(1, Math.max(0, v));
      uv.setXY(i, r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1]));
    }
  }
  const constUV = (geo, u, v) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v); return geo; };
  // centre a geometry and scale it into the unit box; returns its size before
  function unit(geo) { geo.computeBoundingBox(); const b = geo.boundingBox, s = b.getSize(new V3()), c = b.getCenter(new V3()); geo.translate(-c.x, -c.y, -c.z); geo.scale(1 / s.x, 1 / s.y, 1 / s.z); geo.computeBoundingBox(); geo.computeBoundingSphere(); return s; }
  const strip = (geo) => { for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); return geo.index ? geo.toNonIndexed() : geo; };

  /* ---------------------------------------------------------------- */
  /* cartons                                                           */
  /* ---------------------------------------------------------------- */
  // size: [depth (x), height, width (z)] in metres. front art fills the front; side: the side panels
  const piece = {
    rings(g, x, y, r, c) { ell(g, x, y, r, r * 0.8, null, c, r * 0.55); ell(g, x - r * 0.2, y - r * 0.25, r * 0.5, r * 0.25, null, 'rgba(255,255,255,0.25)', r * 0.12); },
    puffs(g, x, y, r, c) { ell(g, x, y, r, r, rad(g, x - r * 0.3, y - r * 0.3, r * 0.1, r * 1.1, ['#7a4a2a', c, '#2a1408'])); },
    flakes(g, x, y, r, c) { g.save(); g.translate(x, y); g.rotate(x * 0.37); g.beginPath(); g.moveTo(-r * 1.3, 0); g.quadraticCurveTo(-r * 0.4, -r * 1.1, r * 1.2, -r * 0.3); g.quadraticCurveTo(r * 0.6, r * 0.9, -r * 1.3, 0); g.fillStyle = lin(g, -r, -r, r, r, ['#f2c46a', c, '#a0661e']); g.fill(); g.restore(); },
    stars(g, x, y, r, c) { g.save(); g.translate(x, y); g.rotate(y * 0.21); g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r * 1.1; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = r * 0.15; g.stroke(); g.restore(); },
    oats(g, x, y, r, c) { ell(g, x, y, r * 1.2, r * 0.7, lin(g, x - r, y - r, x + r, y + r, ['#f6e3b0', c, '#c79a52'])); },
    berries(g, x, y, r, c) { ell(g, x, y, r, r, rad(g, x - r * 0.35, y - r * 0.35, r * 0.1, r, ['#ff9ab0', c, '#4a0618'])); ell(g, x - r * 0.3, y - r * 0.35, r * 0.18, r * 0.12, 'rgba(255,255,255,0.7)'); },
  };
  function bowl(g, w, h, kind, col) {
    const cx = w * 0.5, cy = h * 0.7, R = w * 0.42;
    ell(g, cx, cy + R * 0.62, R * 0.95, R * 0.16, 'rgba(0,0,0,0.25)');
    g.beginPath(); g.ellipse(cx, cy, R, R * 0.3, 0, 0, Math.PI); g.lineTo(cx - R, cy); g.closePath(); g.fillStyle = '#f7f7f4'; g.fill();
    g.beginPath(); g.moveTo(cx - R, cy); g.bezierCurveTo(cx - R * 0.95, cy + R * 0.75, cx + R * 0.95, cy + R * 0.75, cx + R, cy); g.fillStyle = lin(g, cx - R, cy, cx + R, cy, ['#d8d8d4', '#ffffff', '#c4c4c0']); g.fill();
    ell(g, cx, cy, R, R * 0.3, '#f4f1e6'); ell(g, cx, cy, R * 0.92, R * 0.25, '#fbfbf7');
    let s = 17; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 38; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()); piece[kind](g, cx + Math.cos(a) * R * 0.85 * d, cy - R * 0.06 + Math.sin(a) * R * 0.22 * d - (1 - d) * R * 0.18, w * 0.04, col); }
    // the spoon
    g.save(); g.translate(cx + R * 0.45, cy - R * 0.25); g.rotate(-0.7); g.fillStyle = lin(g, 0, -4, 0, 4, ['#f4f4f4', '#9a9a9a', '#e8e8e8']); g.fillRect(0, -w * 0.012, R * 0.9, w * 0.024); ell(g, 0, 0, w * 0.06, w * 0.04, '#cfcfcf'); g.restore();
  }
  const icon = {
    bulb(g, w, h) { const cx = w / 2, cy = h * 0.55, r = w * 0.24; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.strokeStyle = 'rgba(255,230,120,0.8)'; g.lineWidth = w * 0.02; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 1.25); g.lineTo(cx + Math.cos(a) * r * 1.6, cy + Math.sin(a) * r * 1.6); g.stroke(); }
      ell(g, cx, cy, r, r, rad(g, cx - r * 0.3, cy - r * 0.3, 2, r, ['#ffffff', '#fff6c8', '#f0d060'])); g.fillStyle = '#9a9a96'; g.fillRect(cx - r * 0.4, cy + r * 0.85, r * 0.8, r * 0.6); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#6a6a66' : '#c4c4c0'; g.fillRect(cx - r * 0.42, cy + r * (0.95 + i * 0.13), r * 0.84, r * 0.07); } },
    battery(g, w, h) { for (let i = 0; i < 4; i++) { const x = w * (0.16 + i * 0.18), y = h * 0.42, bw = w * 0.14, bh = h * 0.36; g.fillStyle = lin(g, x, 0, x + bw, 0, ['#1a1a1a', '#5a5a5a', '#1a1a1a']); g.fillRect(x, y, bw, bh); g.fillStyle = lin(g, x, 0, x + bw, 0, ['#a87a10', '#ffd24a', '#a87a10']); g.fillRect(x, y, bw, bh * 0.35); g.fillStyle = '#c8c8c8'; g.fillRect(x + bw * 0.3, y - bh * 0.05, bw * 0.4, bh * 0.05); T(g, 'AA', x + bw / 2, y + bh * 0.68, bw * 0.45, '#fff'); } },
    glue(g, w, h) { g.fillStyle = lin(g, w * 0.3, 0, w * 0.7, 0, ['#c0c0c0', '#ffffff', '#909090']); rrect(g, w * 0.3, h * 0.35, w * 0.4, h * 0.42, w * 0.05); g.fill(); g.fillStyle = '#d42020'; g.fillRect(w * 0.42, h * 0.22, w * 0.16, h * 0.14); T(g, 'GLUE', w / 2, h * 0.56, w * 0.13, '#222'); },
    hooks(g, w, h) { g.strokeStyle = '#c8c8c4'; g.lineWidth = w * 0.035; for (let i = 0; i < 3; i++) { const x = w * (0.28 + i * 0.22), y = h * 0.42; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h * 0.14); g.arc(x - w * 0.05, y + h * 0.14, w * 0.05, 0, Math.PI); g.stroke(); } },
    tabs(g, w, h) { for (let i = 0; i < 5; i++) { const x = w * (0.12 + (i % 3) * 0.26), y = h * (0.5 + Math.floor(i / 3) * 0.2); g.fillStyle = '#f4f8fc'; g.fillRect(x, y, w * 0.22, h * 0.16); g.fillStyle = '#2a7ad8'; g.fillRect(x, y + h * 0.08, w * 0.22, h * 0.08); ell(g, x + w * 0.11, y + h * 0.08, w * 0.04, w * 0.04, '#d82a3a'); } },
    bags(g, w, h) { g.fillStyle = '#1c1c1c'; g.beginPath(); g.moveTo(w * 0.3, h * 0.4); g.lineTo(w * 0.7, h * 0.4); g.lineTo(w * 0.78, h * 0.88); g.lineTo(w * 0.22, h * 0.88); g.closePath(); g.fill(); g.fillStyle = '#3a3a3a'; g.beginPath(); g.moveTo(w * 0.42, h * 0.4); g.lineTo(w * 0.5, h * 0.3); g.lineTo(w * 0.58, h * 0.4); g.fill(); g.strokeStyle = '#ffd400'; g.lineWidth = h * 0.02; g.beginPath(); g.moveTo(w * 0.3, h * 0.46); g.lineTo(w * 0.7, h * 0.46); g.stroke(); },
    foil(g, w, h) { g.fillStyle = lin(g, 0, h * 0.3, 0, h * 0.9, ['#f4f4f4', '#9a9aa0', '#e8e8ea', '#7a7a80']); g.fillRect(w * 0.55, h * 0.3, w * 0.4, h * 0.6); },
    tissue(g, w, h) { for (let i = 0; i < 9; i++) { const x = w * (0.1 + (i * 0.37) % 0.85), y = h * (0.25 + ((i * 0.53) % 0.7)); for (let k = 0; k < 5; k++) { const a = k * Math.PI * 0.4; ell(g, x + Math.cos(a) * h * 0.06, y + Math.sin(a) * h * 0.06, h * 0.05, h * 0.05, 'rgba(255,255,255,0.75)'); } ell(g, x, y, h * 0.035, h * 0.035, '#ffd84a'); } },
    choc(g, w, h) { const x0 = w * 0.12, y0 = h * 0.42, cw = w * 0.76, ch = h * 0.42; g.fillStyle = '#3a1c0c'; g.fillRect(x0, y0, cw, ch); g.strokeStyle = '#1e0c04'; g.lineWidth = w * 0.01; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x0 + cw * i / 4, y0); g.lineTo(x0 + cw * i / 4, y0 + ch); g.stroke(); } g.beginPath(); g.moveTo(x0, y0 + ch / 2); g.lineTo(x0 + cw, y0 + ch / 2); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x0, y0, cw, ch * 0.12); },
    gummy(g, w, h) { const cs = ['#ff3a3a', '#ffd23a', '#3ad84a', '#ff8a2a', '#e84ad8']; for (let i = 0; i < 7; i++) { const x = w * (0.18 + (i % 4) * 0.21), y = h * (0.5 + Math.floor(i / 4) * 0.22), r = w * 0.07, c = cs[i % 5]; ell(g, x, y + r * 0.6, r, r * 1.1, c); ell(g, x, y - r * 0.6, r * 0.75, r * 0.7, c); ell(g, x - r * 0.6, y - r * 1.1, r * 0.3, r * 0.3, c); ell(g, x + r * 0.6, y - r * 1.1, r * 0.3, r * 0.3, c); ell(g, x - r * 0.3, y, r * 0.2, r * 0.4, 'rgba(255,255,255,0.35)'); } },
    mints(g, w, h) { for (let i = 0; i < 6; i++) { const x = w * (0.22 + (i % 3) * 0.28), y = h * (0.5 + Math.floor(i / 3) * 0.24), r = w * 0.1; ell(g, x, y, r, r, rad(g, x - r * 0.3, y - r * 0.3, 1, r, ['#ffffff', '#e8f4f0', '#a8c8c0'])); } },
    flame(g, w, h) { g.fillStyle = lin(g, 0, h * 0.25, 0, h * 0.6, ['#fff4a0', '#ffa020', '#e83a10']); g.beginPath(); g.moveTo(w * 0.5, h * 0.22); g.bezierCurveTo(w * 0.8, h * 0.4, w * 0.75, h * 0.6, w * 0.5, h * 0.62); g.bezierCurveTo(w * 0.25, h * 0.6, w * 0.2, h * 0.4, w * 0.5, h * 0.22); g.fill(); g.fillStyle = '#222'; g.fillRect(w * 0.4, h * 0.64, w * 0.2, h * 0.3); g.fillStyle = '#d82a1a'; g.fillRect(w * 0.4, h * 0.74, w * 0.2, h * 0.2); },
    candle(g, w, h) { g.fillStyle = 'rgba(220,240,200,0.6)'; g.fillRect(w * 0.25, h * 0.45, w * 0.5, h * 0.45); g.fillStyle = '#f4e8a0'; g.fillRect(w * 0.28, h * 0.5, w * 0.44, h * 0.38); ell(g, w * 0.5, h * 0.38, w * 0.05, h * 0.07, rad(g, w * 0.5, h * 0.38, 1, h * 0.07, ['#ffffff', '#ffd040', 'rgba(255,120,0,0)'])); },
    cubes(g, w, h) { for (let i = 0; i < 6; i++) { const x = w * (0.15 + (i % 3) * 0.25), y = h * (0.5 + Math.floor(i / 3) * 0.2); g.fillStyle = '#f0ece0'; g.fillRect(x, y, w * 0.2, h * 0.15); g.fillStyle = '#d4cdb8'; g.fillRect(x, y + h * 0.11, w * 0.2, h * 0.04); } icon.flame(g, w * 0.5, h * 0.6); },
    float(g, w, h) { g.fillStyle = lin(g, 0, h * 0.55, 0, h, ['#7ad4ec', '#1a8ab8']); g.fillRect(0, h * 0.62, w, h * 0.38); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = h * 0.012; for (let i = 0; i < 4; i++) { g.beginPath(); for (let x = 0; x <= w; x += w / 20) g.lineTo(x, h * (0.68 + i * 0.08) + Math.sin(x / w * 12 + i) * h * 0.01); g.stroke(); }
      const cx = w * 0.5, cy = h * 0.6, R = h * 0.22; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(cx, cy, R, R * 0.55, 0, i * Math.PI / 4, (i + 1) * Math.PI / 4); g.strokeStyle = i % 2 ? '#ffffff' : '#ff4a3a'; g.lineWidth = R * 0.5; g.stroke(); } },
    goggles(g, w, h) { g.strokeStyle = '#1a1a1a'; g.lineWidth = h * 0.02; g.beginPath(); g.moveTo(w * 0.1, h * 0.55); g.bezierCurveTo(w * 0.1, h * 0.35, w * 0.9, h * 0.35, w * 0.9, h * 0.55); g.stroke(); for (const x of [0.32, 0.68]) ell(g, w * x, h * 0.58, w * 0.17, h * 0.09, rad(g, w * x - w * 0.05, h * 0.55, 1, w * 0.17, ['#c8f0ff', '#2a9ad8', '#0a4a7a']), '#111', h * 0.015); },
    ball(g, w, h) { const cx = w / 2, cy = h * 0.6, r = Math.min(w, h) * 0.28; const cs = ['#ff3a3a', '#ffffff', '#2a7ad8', '#ffffff', '#ffd23a', '#ffffff']; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, i * Math.PI / 3, (i + 1) * Math.PI / 3); g.closePath(); g.fillStyle = cs[i]; g.fill(); } ell(g, cx, cy, r * 0.2, r * 0.2, '#fff'); ell(g, cx - r * 0.35, cy - r * 0.4, r * 0.25, r * 0.15, 'rgba(255,255,255,0.5)'); },
    cans12(g, w, h) { for (let i = 0; i < 6; i++) { const x = w * (0.08 + i * 0.145), y = h * 0.38, cw = w * 0.12, ch = h * 0.5; g.fillStyle = lin(g, x, 0, x + cw, 0, ['#7a0a0a', '#e82a2a', '#ff8a7a', '#b81a1a', '#6a0808']); g.fillRect(x, y, cw, ch); g.fillStyle = lin(g, x, 0, x + cw, 0, ['#8a8a8a', '#f0f0f0', '#9a9a9a']); g.fillRect(x, y - ch * 0.06, cw, ch * 0.08); T(g, 'FIZZ', x + cw / 2, y + ch * 0.5, cw * 0.32, '#fff', { rot: -Math.PI / 2 }); } },
  };
  const C = (o) => o;
  const CARTON = [
    // cereal
    C({ set: 'cereal', size: [0.052, 0.215, 0.145], brand: 'SUNNY', sub: 'OATS', bg: ['#ffd84a', '#f0a018'], txt: '#c8321e', st: '#fff', piece: 'oats', pc: '#e8c47a', badge: 'WHOLE GRAIN' }),
    C({ set: 'cereal', size: [0.055, 0.225, 0.15], brand: 'CHOCO', sub: 'PUFFS', bg: ['#7a3a1a', '#3a1608'], txt: '#ffd23a', st: '#2a0c02', piece: 'puffs', pc: '#5a2c12', badge: 'NEW!' }),
    C({ set: 'cereal', size: [0.05, 0.21, 0.14], brand: 'BRAN', sub: 'FLAKES', bg: ['#e8dcb8', '#9ab868'], txt: '#2a5a1e', st: '#fff', piece: 'flakes', pc: '#c8862e', badge: 'HIGH FIBER' }),
    C({ set: 'cereal', size: [0.052, 0.215, 0.145], brand: 'FROSTY', sub: 'STARS', bg: ['#4a8ae8', '#1a3a9a'], txt: '#ffffff', st: '#0a1a5a', piece: 'stars', pc: '#ffe25a', badge: 'MARSHMALLOW' }),
    C({ set: 'cereal', size: [0.055, 0.22, 0.15], brand: 'HONEY', sub: 'RINGS', bg: ['#ffb02a', '#e86a10'], txt: '#5a2a06', st: '#ffe8a0', piece: 'rings', pc: '#e8a23a', badge: 'REAL HONEY' }),
    C({ set: 'cereal', size: [0.05, 0.205, 0.14], brand: 'BERRY', sub: 'CRISP', bg: ['#c83a6a', '#5a1440'], txt: '#ffffff', st: '#3a0420', piece: 'berries', pc: '#c81a3a', badge: '25% LESS SUGAR' }),
    // home
    C({ set: 'home', size: [0.08, 0.1, 0.12], brand: 'SPARKLE', sub: 'DISH TABS 40', bg: ['#e8f2ff', '#2a6ad8'], txt: '#0a2a7a', st: '#fff', icon: 'tabs' }),
    C({ set: 'home', size: [0.07, 0.13, 0.12], brand: 'TUFF', sub: 'TRASH BAGS 30 CT', bg: ['#2a2a2a', '#0a0a0a'], txt: '#ffd400', st: '#000', icon: 'bags' }),
    C({ set: 'home', size: [0.045, 0.045, 0.23], brand: 'KITCHEN FOIL', sub: '75 SQ FT', bg: ['#e8eef4', '#4a6a9a'], txt: '#0a2a5a', st: '#fff', icon: 'foil' }),
    C({ set: 'home', size: [0.09, 0.07, 0.18], brand: 'SOFTIES', sub: 'FACIAL TISSUE', bg: ['#a8d8f0', '#5aa8d8'], txt: '#fff', st: '#2a6aa0', icon: 'tissue' }),
    // hardware
    C({ set: 'hardware', size: [0.06, 0.09, 0.06], brand: 'BRIGHTLINE', sub: 'LED 60W', bg: ['#ffffff', '#2a8a4a'], txt: '#1a5a2a', st: '#fff', icon: 'bulb' }),
    C({ set: 'hardware', size: [0.022, 0.12, 0.085], brand: 'VOLTRA', sub: 'AA · 8 PACK', bg: ['#1a1a1a', '#3a3a3a'], txt: '#ffd24a', st: '#000', icon: 'battery' }),
    C({ set: 'hardware', size: [0.016, 0.09, 0.05], brand: 'GRIPFAST', sub: 'SUPER GLUE', bg: ['#ffe24a', '#e8a010'], txt: '#c81a1a', st: '#fff', icon: 'glue' }),
    C({ set: 'hardware', size: [0.016, 0.1, 0.07], brand: 'HANG-IT', sub: 'PICTURE HOOKS', bg: ['#e8e4d8', '#c84a2a'], txt: '#7a1a0a', st: '#fff', icon: 'hooks' }),
    // candy
    C({ set: 'candy', size: [0.1, 0.045, 0.16], brand: 'COCOA', sub: 'MILK CHOCOLATE', bg: ['#6a2a12', '#2a0c04'], txt: '#f4d080', st: '#1a0602', icon: 'choc' }),
    C({ set: 'candy', size: [0.04, 0.12, 0.085], brand: 'GUMMIES', sub: 'FRUIT BEARS', bg: ['#ff6aa8', '#c81a6a'], txt: '#fff', st: '#7a0a3a', icon: 'gummy' }),
    C({ set: 'candy', size: [0.02, 0.08, 0.06], brand: 'POLAR', sub: 'MINTS', bg: ['#e8fbf4', '#2ab890'], txt: '#0a5a4a', st: '#fff', icon: 'mints' }),
    // outdoor
    C({ set: 'outdoor', size: [0.026, 0.2, 0.05], brand: 'FLAMEX', sub: 'BBQ LIGHTER', bg: ['#ffd23a', '#e82a10'], txt: '#1a1a1a', st: '#fff', icon: 'flame' }),
    C({ set: 'outdoor', size: [0.09, 0.11, 0.09], brand: 'CITRO', sub: 'GARDEN CANDLE', bg: ['#e8f4c8', '#6aa83a'], txt: '#2a4a0a', st: '#fff', icon: 'candle' }),
    C({ set: 'outdoor', size: [0.05, 0.08, 0.12], brand: 'QUICKFIRE', sub: 'FIRE STARTERS', bg: ['#3a2a1a', '#c84a1a'], txt: '#ffd23a', st: '#000', icon: 'cubes' }),
    // pool
    C({ set: 'pool', size: [0.17, 0.24, 0.3], brand: 'SPLASH!', sub: 'SWIM RING 36"', bg: ['#5ad0e8', '#1a7ab8'], txt: '#fff6c2', st: '#0a3a6a', icon: 'float' }),
    C({ set: 'pool', size: [0.03, 0.15, 0.1], brand: 'AQUA', sub: 'SWIM GOGGLES', bg: ['#ffffff', '#2ab8e8'], txt: '#0a4a8a', st: '#fff', icon: 'goggles' }),
    C({ set: 'pool', size: [0.14, 0.14, 0.14], brand: 'SPLASH!', sub: 'BEACH BALL', bg: ['#fff4b0', '#ffb02a'], txt: '#e8321a', st: '#fff', icon: 'ball' }),
    C({ set: 'pool', size: [0.05, 0.18, 0.14], brand: 'DIVE', sub: 'DIVE STICKS 6', bg: ['#a8f0ff', '#e84a8a'], txt: '#fff', st: '#7a0a3a', icon: 'battery' }),
    // a 12-pack of soda (the end caps)
    C({ set: 'soda12', size: [0.2, 0.1, 0.3], brand: 'FIZZ', sub: 'COLA · 12 CANS', bg: ['#e8241e', '#8a0808'], txt: '#fff', st: '#5a0404', icon: 'cans12' }),
  ];
  function cartonFront(d) {
    const [, hm, wm] = d.size;
    return art(wm, hm, (g, w, h) => {
      g.fillStyle = lin(g, 0, 0, w * 0.3, h, d.bg); g.fillRect(0, 0, w, h);
      g.fillStyle = rad(g, w * 0.5, h * 0.35, 1, Math.max(w, h) * 0.7, ['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']); g.fillRect(0, 0, w, h);
      const tall = h > w * 1.15, wide = w > h * 1.6;
      if (d.piece) bowl(g, w, h, d.piece, d.pc);
      else if (d.icon) { g.save(); if (wide) { g.translate(w * 0.38, 0); icon[d.icon](g, w * 0.62, h); } else icon[d.icon](g, w, h); g.restore(); }
      const by = tall ? h * 0.16 : h * 0.2, bx = wide ? w * 0.22 : w * 0.5;
      const bp = Math.min(wide ? h * 0.32 : w * 0.24, h * 0.22);
      T(g, d.brand, bx, by, bp, d.txt, { stroke: d.st, sw: bp * 0.18, max: (wide ? w * 0.4 : w * 0.9), shadow: 'rgba(0,0,0,0.35)' });
      if (d.sub) T(g, d.sub, bx, by + bp * (tall ? 0.95 : 0.85), bp * (tall && d.piece ? 0.95 : 0.42), d.piece ? d.txt : d.txt, { stroke: d.piece ? d.st : null, sw: bp * 0.12, max: (wide ? w * 0.4 : w * 0.88) });
      if (d.badge) { const r = w * 0.13; ell(g, w * 0.8, h * 0.44, r, r, '#ffffff', d.txt, w * 0.012); T(g, d.badge.split(' ')[0], w * 0.8, h * 0.43, r * 0.42, d.txt, { max: r * 1.6 }); if (d.badge.includes(' ')) T(g, d.badge.split(' ').slice(1).join(' '), w * 0.8, h * 0.47, r * 0.28, d.txt, { max: r * 1.6 }); }
      T(g, d.set === 'cereal' ? 'NET WT 12 OZ (340g)' : d.set === 'soda12' ? '12 x 12 FL OZ' : 'MADE IN USA', wide ? w * 0.22 : w * 0.5, h * 0.95, Math.min(w, h) * 0.045, d.st === '#fff' ? '#333' : '#fff', { w: 'normal', max: w * 0.9 });
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);   // the fold at each edge, catching less light
    });
  }
  function cartonSide(d) {
    const [dm, hm] = d.size;
    return art(Math.max(dm, 0.03), hm, (g, w, h) => {
      g.fillStyle = lin(g, 0, 0, 0, h, [d.bg[1], d.bg[0]]); g.fillRect(0, 0, w, h);
      T(g, d.brand, w / 2, h * 0.08, w * 0.22, d.txt, { stroke: d.st, sw: w * 0.03, max: w * 0.9 });
      if (d.set === 'cereal' || d.set === 'candy') nutrition(g, w * 0.08, h * 0.16, w * 0.84, h * 0.58);
      else { g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(w * 0.08, h * 0.16, w * 0.84, h * 0.5); lines(g, w * 0.12, h * 0.19, w * 0.76, h * 0.44, 10, '#333'); }
      barcode(g, w * 0.15, h * 0.78, w * 0.7, h * 0.15);
    });
  }
  const cartonAt = atlas(CARTON, 5, 400, 400, (g, d, w, h) => {
    g.fillStyle = d.bg[1]; g.fillRect(0, 0, w, h);
    g.drawImage(cartonFront(d), 0, 0, w * 0.62, h);
    g.drawImage(cartonSide(d), w * 0.64, 0, w * 0.36, h * 0.8);
    g.fillStyle = d.bg[0]; g.fillRect(w * 0.64, h * 0.82, w * 0.36, h * 0.18); T(g, d.brand, w * 0.82, h * 0.91, h * 0.05, d.txt, { max: w * 0.3 });
  });
  const cartonGeo = (() => { const g = new THREE.BoxGeometry(1, 1, 1); faceUV(g, { front: [0, 0, 0.62, 1], side: [0.64, 0.2, 1, 1], top: [0.64, 0, 1, 0.18] }); return g; })();
  const cartonMat = cellMat({ map: cartonAt.tex, roughness: 0.62, metalness: 0 }, cartonAt.cs);

  /* ---------------------------------------------------------------- */
  /* cans (soda; aerosols, taller)                                     */
  /* ---------------------------------------------------------------- */
  const CAN = [
    { set: 'cans', brand: 'FIZZ', sub: 'COLA', bg: ['#b8100e', '#ff3a2a', '#8a0606'], txt: '#fff', acc: '#fff' },
    { set: 'cans', brand: 'FIZZ', sub: 'ZERO', bg: ['#141414', '#3a3a3a', '#0a0a0a'], txt: '#ff2a1a', acc: '#ff2a1a' },
    { set: 'cans', brand: 'ZING', sub: 'LEMON-LIME', bg: ['#1a8a2a', '#5ad84a', '#0a5a1a'], txt: '#ffee3a', acc: '#fff' },
    { set: 'cans', brand: 'SUNPOP', sub: 'ORANGE', bg: ['#e8640a', '#ffb02a', '#a84004'], txt: '#fff', acc: '#1a5aa8' },
    { set: 'cans', brand: 'OLD MILL', sub: 'ROOT BEER', bg: ['#4a2010', '#8a4a2a', '#2a0e06'], txt: '#f4d8a0', acc: '#f4d8a0' },
    { set: 'cans', brand: 'GLACIER', sub: 'GINGER ALE', bg: ['#d8e8d0', '#ffffff', '#a8c0a0'], txt: '#1a6a3a', acc: '#c8a02a' },
    { set: 'aerosol', brand: 'BUG-AWAY', sub: 'INSECT SPRAY', bg: ['#2a5a1a', '#6ab83a', '#1a3a0a'], txt: '#ffee3a', acc: '#fff', tall: true },
    { set: 'aerosol', brand: 'BREEZE', sub: 'AIR FRESHENER', bg: ['#6a4ac8', '#c8a8ff', '#3a2a8a'], txt: '#fff', acc: '#ffe8f8', tall: true },
    { set: 'sunAerosol', brand: 'SOLAR', sub: 'SPF 50 SPRAY', bg: ['#ffb02a', '#fff0a0', '#e8700a'], txt: '#e8321a', acc: '#1a7ab8', tall: true },
  ];
  const canAt = atlas(CAN, 3, 512, 256, (g, d, w, h) => {
    g.fillStyle = lin(g, 0, 0, 0, h, d.bg); g.fillRect(0, 0, w, h);
    // a swoosh band round the can
    g.fillStyle = d.acc; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(0, h * 0.62); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.62 + Math.sin(x / w * Math.PI * 4) * h * 0.06); for (let x = w; x >= 0; x -= 8) g.lineTo(x, h * 0.7 + Math.sin(x / w * Math.PI * 4 + 0.6) * h * 0.06); g.closePath(); g.fill(); g.globalAlpha = 1;
    for (const u of [0.25, 0.75]) {   // the front (u 0.25 faces +x) and the back
      const x = u * w, bp = h * (d.tall ? 0.16 : 0.24);
      T(g, d.brand, x, h * (d.tall ? 0.34 : 0.38), bp, d.txt, { stroke: 'rgba(0,0,0,0.45)', sw: bp * 0.14, max: w * 0.4, shadow: 'rgba(0,0,0,0.4)' });
      T(g, d.sub, x, h * (d.tall ? 0.48 : 0.56), bp * 0.4, d.txt, { max: w * 0.38 });
      T(g, d.tall ? 'NET WT 6 OZ (170g)' : '12 FL OZ (355 mL)', x, h * 0.88, h * 0.05, d.txt, { w: 'normal', max: w * 0.3 });
    }
    for (const u of [0.0, 0.5]) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(u * w + w * 0.04, h * 0.2, w * 0.1, h * 0.55); lines(g, u * w + w * 0.05, h * 0.24, w * 0.08, h * 0.32, 8, '#333'); barcode(g, u * w + w * 0.045, h * 0.58, w * 0.09, h * 0.15); }
  });
  const canGeo = (() => {
    const r = 0.0333, hb = 0.1, seg = 16;
    const body = new THREE.CylinderGeometry(r, r, hb, seg, 1, true);
    const top = new THREE.LatheGeometry([new THREE.Vector2(r, hb / 2), new THREE.Vector2(r * 0.9, hb / 2 + 0.008), new THREE.Vector2(r * 0.85, hb / 2 + 0.0125), new THREE.Vector2(r * 0.8, hb / 2 + 0.009), new THREE.Vector2(0.001, hb / 2 + 0.0085)], seg);
    const bot = new THREE.LatheGeometry([new THREE.Vector2(0.001, -hb / 2 - 0.004), new THREE.Vector2(r * 0.6, -hb / 2 - 0.007), new THREE.Vector2(r * 0.8, -hb / 2 - 0.011), new THREE.Vector2(r, -hb / 2)], seg);
    const tab = new THREE.BoxGeometry(0.004, 0.0012, 0.016); tab.translate(0, hb / 2 + 0.0098, -r * 0.3);
    const ends = mergeGeometries([top, bot, tab].map(strip));
    const g = mergeGeometries([strip(body), ends], true); return g;
  })();
  const canSize = unit(canGeo);
  const canMats = [cellMat({ map: canAt.tex, roughness: 0.28, metalness: 0.55 }, canAt.cs), new THREE.MeshStandardMaterial({ color: 0xd4d6d8, roughness: 0.25, metalness: 1 })];

  /* ---------------------------------------------------------------- */
  /* PET bottles (2 L; 1 L the same, slimmer)                          */
  /* ---------------------------------------------------------------- */
  const BOT = [
    { set: 'bottles2L', brand: 'FIZZ', sub: 'COLA', liq: ['#1a0804', '#3a1608'], lab: ['#d81a12', '#ff3a2a'], txt: '#fff', cap: '#c81a12' },
    { set: 'bottles2L', brand: 'SUNPOP', sub: 'ORANGE', liq: ['#e8640a', '#ffa02a'], lab: ['#1a5aa8', '#3a8ae8'], txt: '#ffb02a', cap: '#1a5aa8' },
    { set: 'bottles2L', brand: 'ZING', sub: 'LEMON-LIME', liq: ['#c8e8a0', '#eaffd0'], lab: ['#1a8a2a', '#5ad84a'], txt: '#ffee3a', cap: '#1a8a2a' },
    { set: 'bottles1L', brand: 'CLEARSPRING', sub: 'SPRING WATER', liq: ['#a8d0e8', '#e8f6ff'], lab: ['#1a6ac8', '#5ab0f0'], txt: '#fff', cap: '#2a7ad8' },
    { set: 'bottles1L', brand: 'VOLT', sub: 'SPORTS DRINK', liq: ['#2a6ae8', '#6ac8ff'], lab: ['#f4f4f4', '#d8d8d8'], txt: '#1a3aa8', cap: '#e8e8e8' },
    { set: 'bottles1L', brand: 'FIZZ', sub: 'ZERO', liq: ['#1a0804', '#3a1608'], lab: ['#141414', '#3a3a3a'], txt: '#ff2a1a', cap: '#141414' },
  ];
  const BH = 0.25, botAt = atlas(BOT, 6, 256, 512, (g, d, w, h) => {
    const vy = (v) => h * (1 - v);   // v (0 bottom .. 1 top) to the canvas
    g.fillStyle = lin(g, 0, 0, w, 0, [d.liq[0], d.liq[1], d.liq[0], d.liq[1], d.liq[0]]); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 26; i++) ell(g, (i * 37) % w, vy(0.05 + ((i * 0.137) % 0.8)), 2, 2);   // bubbles
    g.fillStyle = 'rgba(230,240,245,0.75)'; g.fillRect(0, vy(0.935), w, h * 0.055);   // the clear neck above the drink
    g.fillStyle = lin(g, 0, 0, 0, h * 0.065, [d.cap, '#ffffff', d.cap]); g.fillRect(0, 0, w, vy(0.935)); for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 2, vy(0.94)); }   // the cap, ridged
    const l0 = vy(0.62), l1 = vy(0.31); g.fillStyle = lin(g, 0, l0, 0, l1, [d.lab[1], d.lab[0]]); g.fillRect(0, l0, w, l1 - l0);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, l0 + 3, w, 3); g.fillRect(0, l1 - 6, w, 3);
    for (const u of [0.25, 0.75]) { const x = u * w; T(g, d.brand, x, l0 + (l1 - l0) * 0.42, (l1 - l0) * 0.26, d.txt, { stroke: 'rgba(0,0,0,0.3)', sw: 4, max: w * 0.46, shadow: 'rgba(0,0,0,0.35)' }); T(g, d.sub, x, l0 + (l1 - l0) * 0.7, (l1 - l0) * 0.11, d.txt, { max: w * 0.44 }); }
    for (const u of [0.0, 0.5]) { barcode(g, u * w + w * 0.02, l0 + (l1 - l0) * 0.55, w * 0.1, (l1 - l0) * 0.3); }
    T(g, d.set === 'bottles2L' ? '2 LITERS' : '1 LITER', w * 0.25, l1 - (l1 - l0) * 0.08, (l1 - l0) * 0.07, d.txt, { w: 'normal' });
  });
  const botGeo = (() => {
    const P = [[0.0, 0.004], [0.022, 0.0], [0.036, 0.008], [0.0415, 0.03], [0.0415, 0.07], [0.0395, 0.08], [0.0415, 0.09], [0.0415, 0.16], [0.037, 0.19], [0.026, 0.21], [0.0135, 0.226], [0.0165, 0.2295], [0.0165, 0.2325], [0.0148, 0.2338], [0.0148, 0.249], [0.0, 0.25]];
    const g = new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), 14);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, p.getY(i) / BH);
    return strip(g);
  })();
  const botSize = unit(botGeo);
  const botMat = cellMat({ map: botAt.tex, roughness: 0.1, metalness: 0, envMapIntensity: 1.3 }, botAt.cs);

  /* ---------------------------------------------------------------- */
  /* foil chip bags                                                    */
  /* ---------------------------------------------------------------- */
  const CHIP = [
    { brand: 'CRUNCHERS', sub: 'ORIGINAL', bg: ['#ffe24a', '#f0a010'], txt: '#c81a12', band: '#c81a12', chip: '#f4c85a' },
    { brand: 'CRUNCHERS', sub: 'BARBECUE', bg: ['#8a2a10', '#3a0c04'], txt: '#ffd23a', band: '#ffd23a', chip: '#c8701a' },
    { brand: 'CRUNCHERS', sub: 'SOUR CREAM & ONION', bg: ['#3ab84a', '#0a5a1a'], txt: '#fff', band: '#fff', chip: '#f0d070' },
    { brand: 'PUFFOS', sub: 'CHEESE PUFFS', bg: ['#ff8a1a', '#c84a04'], txt: '#fff', band: '#1a3aa8', chip: '#ff9a2a', puff: true },
    { brand: 'TWISTY', sub: 'PRETZELS', bg: ['#2a5ac8', '#0a1a6a'], txt: '#ffd23a', band: '#ffd23a', chip: '#a85a1a', pretzel: true },
  ];
  const chipAt = atlas(CHIP, 3, 480, 480, (g, d, w, h) => {
    const fw = Math.round(w * 0.94);
    g.fillStyle = d.bg[1]; g.fillRect(0, 0, w, h);
    g.drawImage(art(0.15, 0.21, (c, W, H) => {
      c.fillStyle = lin(c, 0, 0, W * 0.4, H, d.bg); c.fillRect(0, 0, W, H);
      c.fillStyle = rad(c, W * 0.5, H * 0.45, 1, W * 0.8, ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']); c.fillRect(0, 0, W, H);
      c.fillStyle = d.band; c.fillRect(0, H * 0.06, W, H * 0.035); c.fillRect(0, H * 0.905, W, H * 0.035);   // the crimp bands
      // a heap of what is inside
      for (let i = 0; i < 30; i++) { const a = i * 2.39996, rr = Math.sqrt(i / 30) * W * 0.34, x = W * 0.5 + Math.cos(a) * rr, y = H * 0.66 + Math.sin(a) * rr * 0.55, s = W * 0.085;
        if (d.puff) { c.save(); c.translate(x, y); c.rotate(a); ell(c, 0, 0, s * 1.3, s * 0.5, rad(c, -s * 0.3, -s * 0.2, 1, s * 1.3, ['#ffd08a', d.chip, '#a8400a'])); c.restore(); }
        else if (d.pretzel) { c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = d.chip; c.lineWidth = s * 0.32; c.beginPath(); c.arc(-s * 0.35, 0, s * 0.45, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(s * 0.35, 0, s * 0.45, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#fff'; for (let k = 0; k < 4; k++) c.fillRect(-s * 0.6 + k * s * 0.4, -s * 0.1, 2, 2); c.restore(); }
        else { c.save(); c.translate(x, y); c.rotate(a); ell(c, 0, 0, s * 1.2, s * 0.85, rad(c, -s * 0.4, -s * 0.3, 1, s * 1.2, ['#fff2b8', d.chip, '#b8701a'])); for (let k = 0; k < 3; k++) ell(c, (k - 1) * s * 0.4, s * 0.1 * k, s * 0.08, s * 0.06, 'rgba(120,60,10,0.5)'); c.restore(); } }
      const bp = W * 0.2; T(c, d.brand, W * 0.5, H * 0.22, bp, d.txt, { stroke: 'rgba(0,0,0,0.55)', sw: bp * 0.18, max: W * 0.88, shadow: 'rgba(0,0,0,0.4)' });
      c.fillStyle = d.band; rrect(c, W * 0.12, H * 0.31, W * 0.76, H * 0.07, H * 0.02); c.fill(); T(c, d.sub, W * 0.5, H * 0.345, H * 0.04, d.bg[1], { max: W * 0.72 });
      T(c, 'NET WT 8 OZ (226.8g)', W * 0.5, H * 0.87, H * 0.022, d.txt, { w: 'normal' });
    }), 0, 0, fw, h);
  });
  const chipGeo = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 10, 8); faceUV(g, { front: [0, 0, 0.94, 1], side: [0.95, 0.45, 1, 0.55], top: [0.95, 0.45, 1, 0.55] });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ay = Math.abs(2 * y), az = Math.abs(2 * z);
      let f = ay > 0.86 ? 0.06 : Math.pow(Math.max(0, 1 - Math.pow(ay / 0.86, 2.2)), 0.6) * Math.pow(Math.max(0, 1 - Math.pow(az, 3)), 0.5);
      f = Math.max(0.06, f) + (ay < 0.86 ? (Math.sin(y * 41 + z * 23) * Math.sin(z * 37 - y * 13)) * 0.06 * f : 0);
      p.setXYZ(i, x * f, y, z * (1 - 0.11 * Math.max(0, 1 - ay * ay)));   // filled, the sides pull in at the middle
    }
    g.computeVertexNormals(); return strip(g);
  })();
  unit(chipGeo);
  // crinkled foil: a normal map of creases, its own tiling
  const crinkle = (() => {
    const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S), r = rand;
    const lines_ = []; for (let i = 0; i < 60; i++) lines_.push([r() * S, r() * S, r() * Math.PI, 0.3 + r()]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const [lx, ly, a, s] of lines_) { const dd = Math.abs((x - lx) * Math.sin(a) - (y - ly) * Math.cos(a)); h += Math.max(0, 1 - dd / 3) * s; } H[y * S + x] = h; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const hx = H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S], hy = H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]; const nx = -hx * 0.6, ny = -hy * 0.6, l = Math.hypot(nx, ny, 1), o = (y * S + x) * 4; d[o] = (nx / l * 0.5 + 0.5) * 255; d[o + 1] = (ny / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255; }
    const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; textures.push(t); return t;
  })();
  const chipMat = cellMat({ map: chipAt.tex, roughness: 0.32, metalness: 0.45, normalMap: crinkle, normalScale: new THREE.Vector2(0.5, 0.5) }, chipAt.cs);

  /* ---------------------------------------------------------------- */
  /* jugs (laundry; pool chlorine)                                     */
  /* ---------------------------------------------------------------- */
  const JUG = [
    { set: 'jugs', brand: 'BRIGHT', sub: 'LAUNDRY DETERGENT', body: '#f07a10', body2: '#ffb050', lab: '#1a3aa8', txt: '#fff', cap: '#1a3aa8' },
    { set: 'jugs', brand: 'OCEAN', sub: 'FRESH SCENT', body: '#1a6ad8', body2: '#5ab0ff', lab: '#ffffff', txt: '#0a3a8a', cap: '#ffffff' },
    { set: 'jugs', brand: 'CLOUD', sub: 'FABRIC SOFTENER', body: '#b88ae8', body2: '#e8d0ff', lab: '#ffffff', txt: '#6a3aa8', cap: '#e84a8a' },
    { set: 'poolJugs', brand: 'POOLPRO', sub: 'LIQUID CHLORINE', body: '#f4f4f0', body2: '#ffffff', lab: '#1a7ab8', txt: '#fff', cap: '#1a7ab8' },
    { set: 'poolJugs', brand: 'POOLPRO', sub: 'CLARIFIER', body: '#e8f4ff', body2: '#ffffff', lab: '#2ab890', txt: '#fff', cap: '#e8c21a' },
  ];
  const jugAt = atlas(JUG, 5, 256, 384, (g, d, w, h) => {
    const fw = w * 0.84;
    g.fillStyle = lin(g, 0, 0, fw, 0, [d.body, d.body2, d.body]); g.fillRect(0, 0, w, h);
    g.fillStyle = d.cap; g.fillRect(w * 0.86, 0, w * 0.14, h * 0.45);   // the cap's patch
    g.fillStyle = d.body; g.fillRect(w * 0.86, h * 0.55, w * 0.14, h * 0.45);   // the handle's patch
    // the label, front and back alike
    g.fillStyle = d.lab; rrect(g, fw * 0.1, h * 0.3, fw * 0.8, h * 0.52, fw * 0.08); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(fw * 0.5, h * 0.62, fw * 0.3, h * 0.08, -0.3, 0, Math.PI * 2); g.fill();
    T(g, d.brand, fw * 0.5, h * 0.42, fw * 0.17, d.txt, { stroke: 'rgba(0,0,0,0.3)', sw: 5, max: fw * 0.72, shadow: 'rgba(0,0,0,0.3)' });
    T(g, d.sub, fw * 0.5, h * 0.52, fw * 0.065, d.txt, { max: fw * 0.72 });
    T(g, d.set === 'jugs' ? '50 FL OZ · 32 LOADS' : '1 GALLON', fw * 0.5, h * 0.76, fw * 0.045, d.txt, { w: 'normal' });
  });
  const jugGeo = (() => {
    const D = 0.075, Hh = 0.165, Wd = 0.13;
    const body = new RoundedBoxGeometry(D, Hh, Wd, 2, 0.016); faceUV(body, { front: [0, 0, 0.84, 1], side: [0.87, 0.05, 0.99, 0.4], top: [0.87, 0.05, 0.99, 0.4] }, [D, Hh, Wd]); body.translate(0, Hh / 2, 0);
    const sh = new THREE.CylinderGeometry(0.018, D * 0.45, 0.028, 10, 1, true); constUV(sh, 0.93, 0.2); sh.translate(0, Hh + 0.012, -Wd * 0.26);   // the shoulder to the spout
    const cap = new THREE.CylinderGeometry(0.019, 0.019, 0.022, 10); constUV(cap, 0.93, 0.85); cap.translate(0, Hh + 0.035, -Wd * 0.26);
    const hd = new THREE.TorusGeometry(0.03, 0.009, 6, 10, Math.PI); constUV(hd, 0.93, 0.2); hd.rotateY(Math.PI / 2); hd.translate(0, Hh - 0.01, Wd * 0.22);   // the handle, an arch over the far end
    const g = mergeGeometries([body, sh, cap, hd].map(strip)); return g;
  })();
  const jugSize = unit(jugGeo);
  const jugMat = cellMat({ map: jugAt.tex, roughness: 0.3, metalness: 0 }, jugAt.cs);

  /* ---------------------------------------------------------------- */
  /* bagged loaves                                                     */
  /* ---------------------------------------------------------------- */
  const BREAD = [
    { brand: 'GOLDEN', sub: 'WHITE BREAD', crust: ['#e8b060', '#a86020'], band: '#d81a1a', dots: ['#d81a1a', '#ffd23a', '#1a5ad8'], txt: '#fff' },
    { brand: 'HEARTH', sub: '100% WHOLE WHEAT', crust: ['#a86a30', '#5a3010'], band: '#2a6a1a', dots: ['#e8c47a'], txt: '#fff' },
    { brand: 'GOLDEN', sub: 'HONEY OAT', crust: ['#d89a4a', '#8a4a18'], band: '#e8900a', dots: ['#fff4c8'], txt: '#5a2a06' },
  ];
  const breadAt = atlas(BREAD, 3, 512, 256, (g, d, w, h) => {
    const fw = w * 0.8;
    g.fillStyle = lin(g, 0, 0, 0, h, d.crust); g.fillRect(0, 0, w, h);   // the crust, through the clear bag
    g.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 40; i++) ell(g, (i * 53) % fw, (i * 31) % h, 6, 3);
    g.fillStyle = 'rgba(255,255,255,0.86)'; g.fillRect(0, h * 0.62, fw, h * 0.38);   // the printed lower half
    for (let i = 0; i < 22; i++) ell(g, (i * 0.137 % 1) * fw, h * (0.66 + (i * 0.29 % 1) * 0.3), h * 0.035, h * 0.035, d.dots[i % d.dots.length]);
    g.fillStyle = d.band; rrect(g, fw * 0.22, h * 0.42, fw * 0.56, h * 0.36, h * 0.08); g.fill();
    T(g, d.brand, fw * 0.5, h * 0.54, h * 0.15, d.txt, { stroke: 'rgba(0,0,0,0.3)', sw: 4, max: fw * 0.5 });
    T(g, d.sub, fw * 0.5, h * 0.69, h * 0.06, d.txt, { max: fw * 0.5 });
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, h * 0.08, fw, h * 0.04);   // a glint on the plastic
    g.fillStyle = lin(g, 0, 0, 0, h * 0.5, [d.crust[0], d.crust[1]]); g.fillRect(w * 0.82, 0, w * 0.18, h * 0.5);   // the top (v 0.5..1): crust
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(w * 0.82, h * 0.18, w * 0.18, h * 0.05);
    g.fillStyle = d.crust[1]; g.fillRect(w * 0.82, h * 0.5, w * 0.18, h * 0.5); ell(g, w * 0.91, h * 0.76, w * 0.075, h * 0.21, '#f3e6c8', d.crust[1], 5);   // the ends (v 0..0.5): the heel
  });
  const breadGeo = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 8); faceUV(g, { front: [0, 0, 0.8, 1], side: [0.82, 0, 1, 0.5], top: [0.82, 0.52, 1, 1] });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const ax = Math.abs(2 * x), az = Math.abs(2 * z);
      if (y > 0) y -= 0.32 * Math.pow(ax, 2.4) * (y + 0.5) * 0.9;   // the domed top
      const e = Math.max(0, (az - 0.8) / 0.2); x *= 1 - 0.12 * e * e; y = y * (1 - 0.1 * e * e) - 0.03 * e * e;   // the ends tucked in
      x *= 1 - 0.06 * Math.max(0, -2 * y) ** 3;                    // a softer bottom edge
      p.setXYZ(i, x, y, z * (1 + 0.04 * (z > 0 ? 1 : 0) * e));
    }
    g.computeVertexNormals();
    const tie = new THREE.CylinderGeometry(0.03, 0.12, 0.12, 7, 1, true); constUV(tie, 0.9, 0.9); tie.rotateX(-Math.PI / 2); tie.translate(0, 0.02, 0.55);   // the bag gathered and tied
    return mergeGeometries([strip(g), strip(tie)]);
  })();
  unit(breadGeo);
  const breadMat = cellMat({ map: breadAt.tex, roughness: 0.35, metalness: 0 }, breadAt.cs);

  /* ---------------------------------------------------------------- */
  /* shelf-edge price tags                                             */
  /* ---------------------------------------------------------------- */
  const TAGS = []; for (let i = 0; i < 16; i++) TAGS.push({ p: ['0.99', '1.29', '1.49', '1.99', '2.29', '2.49', '2.99', '3.49', '3.79', '3.99', '4.49', '4.99', '5.49', '5.99', '6.99', '8.99'][i], y: i % 5 === 3 });
  const tagAt = atlas(TAGS, 4, 256, 128, (g, d, w, h) => {
    g.fillStyle = d.y ? '#ffe02a' : '#fbfaf2'; g.fillRect(0, 0, w, h); if (d.y) T(g, 'SALE', w * 0.2, h * 0.2, h * 0.16, '#c81a12');
    T(g, '$' + d.p, w * 0.6, h * 0.48, h * 0.42, '#111'); lines(g, w * 0.06, h * 0.36, w * 0.24, h * 0.3, 4, '#555'); barcode(g, w * 0.05, h * 0.72, w * 0.4, h * 0.24);
    T(g, 'per each', w * 0.75, h * 0.84, h * 0.1, '#444', { w: 'normal' });
  });
  const tagGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateY(Math.PI / 2); return g; })();
  const tagMat = cellMat({ map: tagAt.tex, roughness: 0.5, metalness: 0 }, tagAt.cs);

  /* ---------------------------------------------------------------- */
  /* the kinds, the designs by shelf set                               */
  /* ---------------------------------------------------------------- */
  const KINDS = {
    carton: { geo: cartonGeo, mat: cartonMat },
    can: { geo: canGeo, mat: canMats },
    bottle: { geo: botGeo, mat: botMat },
    chips: { geo: chipGeo, mat: chipMat },
    jug: { geo: jugGeo, mat: jugMat },
    bread: { geo: breadGeo, mat: breadMat },
    tag: { geo: tagGeo, mat: tagMat },
  };
  const SETS = {};
  const add = (set, k, d, size, o = {}) => (SETS[set] ||= []).push(Object.assign({ k, cu: d.cu, cv: d.cv, size }, o));
  for (const d of CARTON) add(d.set, 'carton', d, d.size, { cereal: d.set === 'cereal' });
  for (const d of CAN) add(d.set, 'can', d, d.tall ? [canSize.x * 0.75, canSize.y * 0.75 * 1.55, canSize.z * 0.75] : [canSize.x * 0.75, canSize.y * 0.75, canSize.z * 0.75], { stack: !d.tall, round: true });
  for (const d of BOT) add(d.set, 'bottle', d, d.set === 'bottles2L' ? [botSize.x, botSize.y, botSize.z] : [botSize.x * 0.76, botSize.y * 0.82, botSize.z * 0.76], { round: true });
  for (const d of CHIP) add('chips', 'chips', d, [0.065, 0.2, 0.145], { bag: true });
  for (const d of JUG) add(d.set, 'jug', d, d.set === 'jugs' ? [jugSize.x, jugSize.y, jugSize.z] : [jugSize.x * 1.15, jugSize.y * 1.12, jugSize.z * 1.08]);
  for (const d of BREAD) add('bread', 'bread', d, [0.1, 0.095, 0.215]);

  // fill one shelf with a set's designs: runs of the same thing side by side, rows of it going back, the odd one missing or pulled forward.
  // front: x of the shelf's front edge; side +1: the products face +x, -1: -x; y: the shelf top; keep: [z0, z1] left clear
  const tint = () => { const k = 0.9 + rand() * 0.1; return new THREE.Color(k, k, k); };
  function stock(out, set, front, side, y, z0, z1, depth, maxH, keep, tagY) {
    const L = SETS[set]; if (!L) return; const yaw0 = side > 0 ? 0 : Math.PI;
    let z = z0 + 0.02, prev = null;
    while (z < z1 - 0.06) {
      const fits = L.filter((d) => d.size[1] <= maxH && d !== prev); const d = fits.length ? pick(fits) : L.filter((q) => q.size[1] <= maxH)[0]; if (!d) return; prev = d;
      const [sd, sh, sw] = d.size, gapZ = d.round ? 0.003 : d.bag ? -0.01 : 0.002;
      const run = Math.max(sw * 2, 0.22 + rand() * 0.55), end = Math.min(z1 - 0.03, z + run), soldOut = rand() < 0.07;
      if (tagY !== undefined && !(keep && z + 0.06 > keep[0] && z < keep[1])) { const t = TAGS[Math.floor(rand() * TAGS.length)]; out.push({ k: 'tag', cu: t.cu, cv: t.cv, x: front + side * 0.0068, y: tagY, z: z + 0.035, sx: 1, sy: 0.034, sz: 0.054, yaw: side > 0 ? 0 : Math.PI, lean: 0, tilt: 0, c: new THREE.Color(1, 1, 1), row: -1 }); }
      const rows = Math.max(1, Math.min(d.k === 'carton' ? (sd < 0.03 ? 4 : 3) : 2, Math.floor((depth - 0.015) / (sd + 0.004))));
      for (; z + sw < end; z += sw + gapZ + (rand() < 0.06 ? 0.02 : 0)) {
        if (keep && z + sw > keep[0] && z < keep[1]) continue;
        const pull = rand() < 0.12 ? -0.03 - rand() * 0.04 : 0;   // a few pushed back
        for (let r = 0; r < rows; r++) {
          if (soldOut && (r < rows - 1 || rand() < 0.6)) continue;   // sold out: a straggler or two at the back
          if (r === 0 && rand() < 0.1) continue;                     // one taken from the front: the next one behind it shows
          const x = front - side * (0.012 + sd / 2 + r * (sd + 0.004) - (r === 0 ? pull : 0));
          const knock = rand() < 0.025, tilt = d.bag ? side * (0.08 + rand() * 0.1) : knock ? (rand() - 0.5) * 0.3 : 0, lean = knock ? (rand() - 0.5) * 0.25 : (rand() - 0.5) * 0.015;
          const yaw = yaw0 + (d.round ? rand() * 6.283 * 0.15 - 0.47 : (rand() - 0.5) * 0.05);
          out.push({ k: d.k, cu: d.cu, cv: d.cv, x, y: y + sh / 2 + 0.001, z: z + sw / 2, sx: sd, sy: sh, sz: sw, yaw, lean, tilt, c: tint(), row: r });
          if (d.stack && sh * 2 + 0.004 < maxH && rand() < 0.85) out.push({ k: d.k, cu: d.cu, cv: d.cv, x, y: y + sh * 1.5 + 0.003, z: z + sw / 2, sx: sd, sy: sh, sz: sw, yaw: yaw + rand(), lean: 0, tilt: 0, c: tint(), row: r + 10 });
        }
      }
      z = end + 0.015;
    }
  }
  // one design's item, anywhere (the end caps, the candy behind the glass)
  function item(set, i, x, y, z, yaw, o = {}) { const d = SETS[set][i % SETS[set].length]; return Object.assign({ k: d.k, cu: d.cu, cv: d.cv, x, y: y + d.size[1] / 2, z, sx: d.size[0], sy: d.size[1], sz: d.size[2], yaw, lean: 0, tilt: 0, c: tint(), row: 0 }, o); }
  const sizeOf = (set, i = 0) => SETS[set][i % SETS[set].length].size;

  // the instanced meshes for a list of items, one per kind (into parent, shifted by -dx in x). Each item learns its index (idx) in its mesh.
  const _o = new THREE.Object3D(); _o.rotation.order = 'ZXY';
  function place(im, b, i, dx = 0) { _o.position.set(b.x - dx, b.y, b.z); _o.rotation.set(b.lean || 0, b.yaw || 0, b.tilt || 0, 'ZXY'); _o.scale.set(b.sx, b.sy, b.sz); _o.updateMatrix(); im.setMatrixAt(i, _o.matrix); }
  const stats = { meshes: 0, instances: 0, tris: 0 }; window.__storeGoods = stats;
  function meshes(list, parent, dx = 0, dynamic = false) {
    const by = {}, out = {}; for (const b of list) (by[b.k] ||= []).push(b);
    for (const k of Object.keys(by)) {
      const Kd = KINDS[k], L = by[k], g = new THREE.BufferGeometry();
      for (const n of Object.keys(Kd.geo.attributes)) g.setAttribute(n, Kd.geo.attributes[n]); if (Kd.geo.index) g.setIndex(Kd.geo.index); for (const gr of Kd.geo.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
      const cell = new Float32Array(L.length * 2); L.forEach((b, i) => { cell[i * 2] = b.cu; cell[i * 2 + 1] = b.cv; }); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
      g.boundingBox = Kd.geo.boundingBox; g.boundingSphere = Kd.geo.boundingSphere;
      const im = new THREE.InstancedMesh(g, Kd.mat, L.length); L.forEach((b, i) => { b.idx = i; place(im, b, i, dx); im.setColorAt(i, b.c); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      if (dynamic) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; }
      im.receiveShadow = true; parent.add(im); out[k] = im;
      stats.meshes++; stats.instances += L.length; (stats[k] = (stats[k] || 0) + L.length); stats.tris += L.length * (Kd.geo.index ? Kd.geo.index.count : Kd.geo.attributes.position.count) / 3;
    }
    return out;
  }
  // textures up to the GPU now (behind the loading screen), not when each shelf first comes into view
  function prewarm() { for (const t of textures) try { renderer.initTexture(t); } catch (e) { /* older three: drawn on first render */ } }
  return { SETS, stock, item, sizeOf, meshes, place, prewarm, KINDS };
}
