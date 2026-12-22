// The machine abyss as an indoor playground (user 2026-12-22): one more look for the Render Console's X key in js/sewer.js.
// Nothing is moved or reshaped: every piece keeps the place and the form it has in the white model. What changes is the paint (each
// piece gets a second colour, kept beside its own), what it seems made of (glossy plastic tubes, padded posts and rails, riveted
// panels with bubble windows, foam mats, safety nets, brush strokes), the light and the air. With this look on, the pipes are hollow:
// the console's pipes and the halves of a cut long pipe can be gone into where they are open, and you slide down them.
// sewer.js calls: SP.paint (as each piece is made), SP.pipe (round the making of one pipe), SP.init (once all is built),
// SP.next / SP.label (the X key and its row), SP.step (walking), SP.cam (the view).
import * as THREE from 'three';

const V3 = THREE.Vector3;
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// the painting's colours: earthy, full, never pastel
const C = {
  red: lin(0xc24a34), yellow: lin(0xe6a62c), blue: lin(0x3f6fa8), green: lin(0x4d7f47), purple: lin(0x66509f), orange: lin(0xdc7226),
  teal: lin(0x2f8580), navy: lin(0x2f3a78), wall: lin(0xd39a36), mat: lin(0xa93a2c), rope: lin(0xdccb9c), white: [1, 1, 1],
};
const P7 = [C.blue, C.red, C.green, C.purple, C.orange, C.teal, C.yellow];
const TUBES = [C.yellow, C.red, C.blue, C.green, C.orange, C.purple, C.teal, C.red, C.yellow, C.blue, C.orange, C.green];
// the abyss's own colours (PAL and the close-up kit's in sewer.js), and what each may become
const KNOWN = [
  [[0.105, 0.115, 0.125], [C.blue, C.red, C.green, C.purple, C.orange, C.teal, C.yellow]],   // steel
  [[0.065, 0.07, 0.078], [C.purple, C.navy, C.red]],                              // iron
  [[0.17, 0.215, 0.26], [C.blue, C.teal, C.purple]],                              // blue
  [[0.40, 0.42, 0.42], [C.yellow, C.orange, C.red]],                              // pale
  [[0.17, 0.10, 0.065], [C.orange, C.red, C.yellow]],                             // rust
  [[0.33, 0.335, 0.325], [C.green, C.teal, C.blue]],                              // concrete
  [[0.52, 0.37, 0.09], [C.yellow]],                                               // ochre
  [[0.035, 0.04, 0.045], [C.navy, C.purple]],                                     // black
  [[0.135, 0.15, 0.165], [C.wall, C.teal, C.purple, C.orange]],                   // the walls
  [[0.52, 0.54, 0.55], [C.mat]],                                                  // the floors
  [[0.20, 0.23, 0.25], [C.blue]], [[0.50, 0.35, 0.05], [C.yellow]], [[0.34, 0.08, 0.06], [C.red]], [[0.13, 0.22, 0.18], [C.green]],
  [[0.11, 0.17, 0.26], [C.blue]], [[0.27, 0.28, 0.28], [C.purple]], [[0.07, 0.075, 0.08], [C.navy]],
  [[0.36, 0.2, 0.13], [C.yellow]], [[0.3, 0.25, 0.21], [C.orange]], [[1, 1, 1], [C.white]],
];
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const lum = (c) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
function nearest(col) {
  let best = KNOWN[0], bd = 1e9; const l = Math.max(1e-4, lum(col));
  for (const k of KNOWN) { const kl = Math.max(1e-4, lum(k[0])); let d = 0; for (let i = 0; i < 3; i++) { const e = col[i] / l - k[0][i] / kl; d += e * e; } d += Math.pow(Math.log(l / kl), 2) * 0.35; if (d < bd) { bd = d; best = k; } }
  return best;
}
const _bb = new THREE.Box3(), _v = new V3(), _w = new V3(), _u = new V3(), _t = new V3(), _c = new V3(), _ax = new V3();
const GROUPS = new Map(); let cur = null, nPipe = 0;
// Beside its second colour each corner of a piece carries three numbers: where it is on the piece (two), and what the piece is:
// 0 as painted; 0.5 a lid over a pipe's open end (never drawn in this look); 0.75 a great wall, floor or ceiling (net, mats); 0.85 the
// top of a box (mats in its own colour); 10 + r part of a pipe of bore r (seams, rivets, bubble windows; seen through from inside while
// you slide); 40 + R a panel with a row of bubble windows of radius R, 50 + R one with windows all over; 100 + t a padded bar t thick;
// 120 + d a padded round pole d across; 140 + d a rope; -0.95 the ball at a pipe's bend (seen only from inside while you slide);
// -1 and under the flat end of a drum on a pipe (under -1.5: over the bore, not drawn).
const F_LID = 0.5, F_WALL = 0.75, F_MAT = 0.85, F_BALL = -0.95, F_PIPE = 10, F_PANEL = 40, F_GRID = 50, F_PAD = 100, F_POLE = 120, F_ROPE = 140;
const q50 = (x) => Math.round(x * 50) / 50;
// where each corner of a tube is on it: metres along it, metres round it (null: not a tube). r: its radius (found, if not given)
function tubeUV(g, r) {
  const p = g.attributes.position, n = p.count, uv = new Float32Array(n * 2);
  if (g.type === 'CylinderGeometry') {
    const q = g.parameters, rs = q.radialSegments, row = rs + 1, rows = q.heightSegments + 1, rc = Math.max(q.radiusTop, q.radiusBottom);
    for (let j = 0; j < rows; j++) for (let i = 0; i < row; i++) { const k = j * row + i; if (k >= n) break; uv[k * 2] = q.height * j / (rows - 1); uv[k * 2 + 1] = i / rs * Math.PI * 2 * (r || rc); }   // (round a pipe: as if of the pipe's own bore, so that the pattern closes)
    uv.r = rc; return uv;
  }
  if (g.type !== 'BufferGeometry' || n < 8) return null;
  let seg = 0; _u.fromBufferAttribute(p, 0); for (let k = 3; k < Math.min(n, 40); k++) if (_t.fromBufferAttribute(p, k).distanceToSquared(_u) < 1e-8) { seg = k; break; }
  if (!seg || n % (seg + 1)) return null;
  const row = seg + 1, rows = n / row; let s = 0; _v.set(0, 0, 0);
  if (!r) { _w.set(0, 0, 0); for (let i = 0; i < seg; i++) _w.add(_t.fromBufferAttribute(p, i)); r = _w.multiplyScalar(1 / seg).distanceTo(_u); }
  for (let j = 0; j < rows; j++) { _w.set(0, 0, 0); for (let i = 0; i < seg; i++) _w.add(_t.fromBufferAttribute(p, j * row + i)); _w.multiplyScalar(1 / seg); if (j) s += _w.distanceTo(_v); _v.copy(_w);
    for (let i = 0; i < row; i++) { const k = j * row + i; uv[k * 2] = s; uv[k * 2 + 1] = i / seg * Math.PI * 2 * r; } }
  uv.r = r; return uv;
}
// a bar's padding. A box: metres along it, and across each of its long faces from -1 to 1. A round one: metres along, metres round.
function padUV(g, f) {
  const p = g.attributes.position, n = p.count;
  if (g.type === 'CylinderGeometry') { const q = g.parameters, uv = tubeUV(g), n0 = Math.min(n, (q.radialSegments + 1) * (q.heightSegments + 1)), fl = F_POLE + q50(2 * uv.r);
    for (let i = 0; i < n0; i++) { f[i * 3] = uv[i * 2]; f[i * 3 + 1] = uv[i * 2 + 1]; f[i * 3 + 2] = fl; } return true; }
  if (g.type !== 'BoxGeometry' || n !== 24) return false;
  let L = 0, th = 0; _c.set(0, 0, 0); for (let i = 0; i < 24; i++) _c.add(_t.fromBufferAttribute(p, i)); _c.multiplyScalar(1 / 24);
  for (let fc = 0; fc < 6; fc++) for (let e = 1; e < 3; e++) { _u.fromBufferAttribute(p, fc * 4); _t.fromBufferAttribute(p, fc * 4 + e).sub(_u); const l = _t.length(); if (l > L) { L = l; _ax.copy(_t).multiplyScalar(1 / l); } }
  for (let fc = 0; fc < 6; fc++) for (let e = 1; e < 3; e++) { _u.fromBufferAttribute(p, fc * 4); _t.fromBufferAttribute(p, fc * 4 + e).sub(_u); const l = _t.length(); if (Math.abs(_t.dot(_ax)) < 0.5 * l && l > th) th = l; }
  const fl = F_PAD + q50(th);
  for (let fc = 0; fc < 6; fc++) { const i0 = fc * 4; _u.fromBufferAttribute(p, i0);
    const a1 = Math.abs(_t.fromBufferAttribute(p, i0 + 1).sub(_u).normalize().dot(_ax)), a2 = Math.abs(_t.fromBufferAttribute(p, i0 + 2).sub(_u).normalize().dot(_ax));
    if (a1 < 0.9 && a2 < 0.9) continue;   // (an end: plain)
    for (let j = 0; j < 4; j++) { const i = i0 + j; f[i * 3] = _t.fromBufferAttribute(p, i).sub(_c).dot(_ax) + L / 2; f[i * 3 + 1] = a1 >= 0.9 ? (j < 2 ? -1 : 1) : (j & 1 ? 1 : -1); f[i * 3 + 2] = fl; } }
  return true;
}
// A box's standing faces and a drum's side as riveted panels with bubble windows: each corner's place in units of the window's radius R,
// the panels four of them square. The panels fit the long way (round a drum) exactly; across it there is one row of windows in the
// middle, or, where they fit that way too, windows all over. A box's top: mats.
function panelUV(g, f, rnd) {
  const p = g.attributes.position, n = p.count, jit = Math.floor(rnd * 8) / 1000;
  if (g.type === 'CylinderGeometry') {
    const q = g.parameters, rc = Math.max(q.radiusTop, q.radiusBottom), h = q.height, circ = Math.PI * 2 * rc; if (rc < 0.5 || h < 0.9) return false;
    const nw = Math.max(2, Math.ceil(circ / 8.8), Math.ceil(circ / (1.68 * h))), R = circ / (4 * nw); if (nw > 8 || R < 0.3) return false;
    const m = Math.round(h / (4 * R)), s = m ? h / (4 * m * R) : 0, all = m >= 1 && s > 0.84 && s < 1.19, Ry = all ? R * s : R;
    const rs = q.radialSegments, row = rs + 1, rows = q.heightSegments + 1, fl = (all ? F_GRID : F_PANEL) + Math.round(R * 100) / 100 + jit;
    for (let j = 0; j < rows; j++) for (let i = 0; i < row; i++) { const k = j * row + i; if (k >= n) break; const up = h * (0.5 - j / (rows - 1));
      f[k * 3] = i / rs * 4 * nw; f[k * 3 + 1] = all ? (up + h / 2) / Ry : up / Ry + 2; f[k * 3 + 2] = fl; }
    return true;
  }
  if (g.type !== 'BoxGeometry' || n !== 24) return false;
  const nr = g.attributes.normal; let any = false;
  for (let fc = 0; fc < 6; fc++) { const i0 = fc * 4; _u.fromBufferAttribute(p, i0);
    const L1 = _t.fromBufferAttribute(p, i0 + 1).distanceTo(_u), L2 = _t.fromBufferAttribute(p, i0 + 2).distanceTo(_u), sh = Math.min(L1, L2), lg = Math.max(L1, L2);
    if (sh < 1.3) continue;
    if (Math.abs(nr.getY(i0)) > 0.7) { if (sh >= 2) { for (let j = 0; j < 4; j++) f[(i0 + j) * 3 + 2] = F_MAT; any = true; } continue; }
    const m = Math.max(1, Math.ceil(lg / (4 * Math.min(0.45 * sh, 1.9)))), R = lg / (4 * m);
    const kq = Math.round(sh / (4 * R)), s = kq ? sh / (4 * kq * R) : 0, all = kq >= 1 && s > 0.84 && s < 1.19, Ry = all ? R * s : R, fl = (all ? F_GRID : F_PANEL) + Math.round(R * 100) / 100 + jit, wide = L1 >= L2;
    // (corner j is j & 1 along the face's first edge, j >> 1 along its second, which on a standing face runs down)
    for (let j = 0; j < 4; j++) { const i = i0 + j, u1 = (j & 1) * L1, u2 = (j >> 1) * L2;
      if (wide) { f[i * 3] = u1 / R; f[i * 3 + 1] = all ? (L2 - u2) / Ry : (L2 / 2 - u2) / Ry + 2; }
      else { f[i * 3] = u2 / R; f[i * 3 + 1] = all ? u1 / Ry : (u1 - L1 / 2) / Ry + 2; }
      f[i * 3 + 2] = fl; }
    any = true; }
  return any;
}

export const SP = {
  on: false, ctx: null, swaps: [], uni: null, slide: { on: false },
  // round the making of one pipe: all it is made of takes one colour. key: something of the pipe's own that lasts (its darker colour)
  // r: its bore; dark: pieces duller than this are its rings and joints
  pipe(key, r, dark) {
    if (!key) { cur = null; return; }
    if (!GROUPS.has(key)) GROUPS.set(key, { col: TUBES[nPipe++ % TUBES.length], r: r || 1, dark: dark || lum(key) * 1.15 });
    cur = GROUPS.get(key);
  },
  // a piece's second colour, and what it is. key: which of the close-up kit's lists it goes in (none: the abyss's one mesh)
  paint(g, col, key) {
    const p = g.attributes.position, n = p.count, a = new Uint8Array(n * 4), f = new Float32Array(n * 3);
    let c = C.blue, k = 1, flag = 0, caps = null, uv = null, own = false;
    if (cur) {
      const rq = Math.max(0.05, Math.round(cur.r * 20) / 20);   // (the bore the pattern is drawn for: a round number)
      c = cur.col; k = lum(col) < cur.dark ? 0.8 : 1; flag = F_PIPE + rq;
      if (col[0] === 0.78 && col[1] === 0.76) flag = F_LID;
      // a drum on the pipe (the pipe itself, a ring, a collar): its flat ends are open over the bore, so that the pipe is hollow
      const q = g.type === 'CylinderGeometry' ? g.parameters : null;
      if (q && !q.openEnded) { const rc = Math.max(q.radiusTop, q.radiusBottom), bore = cur.r * 0.985;
        if (rc <= cur.r * 1.02) caps = [(q.radialSegments + 1) * (q.heightSegments + 1), 0, -3];
        else if (rc <= cur.r * 1.25 && q.height <= cur.r * 0.6) caps = [(q.radialSegments + 1) * (q.heightSegments + 1), q.radialSegments, -1 - 1 / (2 * (1 - bore / rc))]; }
      if (k === 1 && flag >= F_PIPE) uv = tubeUV(g, rq);
      if (!uv && flag >= F_PIPE) flag = g.type === 'SphereGeometry' ? F_BALL : -1;   // (a ring, a ball, a plate: the pipe's colour, none of its pattern)
    } else if (col[0] > 1.5) { c = col; }
    else {
      g.computeBoundingBox(); _bb.copy(g.boundingBox); _bb.getCenter(_v); _bb.getSize(_w);
      const K = nearest(col), dims = [_w.x, _w.y, _w.z], big = Math.max(_w.x, _w.y, _w.z), srt = dims.slice().sort((x, y) => x - y), solid = !key || key === 'paint';
      const h = hash3(Math.round(_v.x / 3), Math.round(_v.y / 3), Math.round(_v.z / 3)), h2 = hash3(_v.x * 1.37, _v.y * 0.91, _v.z * 1.13);
      let bar = srt[1] < srt[2] / 6 && srt[1] < 4 && srt[2] > 1.2, up = _w.y === big, askew = false;
      if (!bar && n === 24 && g.type === 'BoxGeometry') {   // (a bar lying askew: measured along its own edges)
        const e1 = _u.fromBufferAttribute(p, 0).distanceTo(_t.fromBufferAttribute(p, 1)), e2 = _u.distanceTo(_t.fromBufferAttribute(p, 2));
        _u.set(0, 0, 0); _t.set(0, 0, 0); for (let i = 0; i < 4; i++) { _u.add(_c.fromBufferAttribute(p, i)); _t.add(_c.fromBufferAttribute(p, i + 4)); }
        const e = [e1, e2, _u.distanceTo(_t) / 4].sort((x, y) => x - y); bar = askew = e[1] < e[2] / 6 && e[1] < 4 && e[2] > 1.2;
      }
      if (g.type === 'CylinderGeometry') { const q = g.parameters, rc = Math.max(q.radiusTop, q.radiusBottom);
        if (!bar && rc < 1.2 && q.height > 6 * rc && q.height > 1.2) bar = true;
        if (bar) { up = _w.y > 0.9 * q.height; askew = !up && _w.y > 2.2 * rc + 0.15 * q.height; } }
      const rope = g.type === 'BufferGeometry' ? tubeUV(g) : null;
      // a cable: a coloured rope. The frame: posts red, rails yellow, braces blue, all padded. The rest: all that stands on one spot one
      // colour (a tank, its bands, its valve), its round caps another
      if (rope) { uv = rope; if (rope.r < 0.3) { c = [C.red, C.blue, C.yellow][Math.floor(h * 3) % 3]; flag = F_ROPE + q50(2 * rope.r); } else { c = P7[Math.floor(h * 7) % 7]; flag = F_POLE + q50(2 * rope.r); } }
      else if (bar && solid) { c = askew ? C.blue : up ? C.red : C.yellow; own = padUV(g, f); }
      else if (big > 70) { c = K[1][0] === C.mat ? C.mat : C.wall; if (!key) flag = F_WALL; }
      else { const i7 = Math.floor(hash3(Math.round(_v.x / 4), 7, Math.round(_v.z / 4)) * 7) % 7;
        c = K[1].length > 1 ? P7[g.type === 'SphereGeometry' ? (i7 + 3) % 7 : i7] : K[1][0]; if (c === C.white) c = C.yellow; if (solid) own = panelUV(g, f, h2); }
      k = bar || rope ? 1 : lum(col) < 0.085 ? 0.8 : 1;
    }
    const b0 = Math.round(Math.sqrt(Math.min(1, c[0] * k)) * 255), b1 = Math.round(Math.sqrt(Math.min(1, c[1] * k)) * 255), b2 = Math.round(Math.sqrt(Math.min(1, c[2] * k)) * 255);
    for (let i = 0; i < n; i++) { a[i * 4] = b0; a[i * 4 + 1] = b1; a[i * 4 + 2] = b2; a[i * 4 + 3] = 255; }
    if (!own) for (let i = 0; i < n; i++) { f[i * 3 + 2] = flag; if (uv) { f[i * 3] = uv[i * 2]; f[i * 3 + 1] = uv[i * 2 + 1]; } }
    if (caps) { const [n0, rs, mid] = caps; for (let i = n0; i < n; i++) { const j = (i - n0) % (2 * rs + 1); f[i * 3 + 2] = rs && j >= rs ? -1 : mid; } }
    g.setAttribute('pcol', new THREE.BufferAttribute(a, 4, true));   // (the square roots of the colour, a byte each)
    g.setAttribute('puv', new THREE.BufferAttribute(f, 3));          // (where on the piece, twice; what it is)
  },
  init(ctx) { SP.ctx = ctx; build(ctx); },
  // the X key: 0 the white model, 1 the sewer as it is, 2 the playground
  next(v) { const n = ((v === true ? 1 : v | 0) + 1) % 3; SP.set(n === 2); return n; },
  label(v) { return v === 2 ? 'Playground' : 'Textures'; },
  set(on) {
    on = !!on; if (on === SP.on || !SP.ctx) return; SP.on = on;
    const map = new Map(SP.swaps.map(([a, b]) => (on ? [a, b] : [b, a])));
    SP.ctx.scene.traverse((o) => { if (o.material && map.has(o.material)) o.material = map.get(o.material); });
    if (!on) slideEnd();
  },
  step(dt) { return slideStep(dt); },
  cam(camera) { slideCam(camera); },
};

/* ---- the look ---- */
const GLSL_COMMON = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + 1.0), f.x), f.y); }
  float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0)), f.x), f.y), f.z); }
  vec3 airCol(vec3 rd) {
    vec3 c = mix(vec3(0.105, 0.070, 0.040), vec3(0.42, 0.25, 0.060), smoothstep(-0.15, 0.75, rd.y));
    return mix(c, vec3(0.016, 0.026, 0.060), 1.0 - smoothstep(-0.9, -0.1, rd.y));
  }
  float airT(float d) { return exp(-d * 0.0011); }`;
const VS = `
  attribute vec4 pcol; attribute vec3 puv; varying vec3 vWp; varying vec3 vN; varying vec3 vCol; varying vec4 vP; varying vec2 vUv; varying vec2 vT;
  void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vCol = color; vP = vec4(pcol.rgb * pcol.rgb, puv.z); vT = puv.xy;
    #ifdef DET
      vUv = uv;
    #else
      vUv = vec2(0.0);
    #endif
    gl_Position = projectionMatrix * viewMatrix * wp; }`;
const fs = (NLA) => `
  uniform vec4 uLampP[${NLA}]; uniform vec3 uLampC[${NLA}]; uniform vec4 uK; uniform vec3 uSlide; uniform float uTime;
  varying vec3 vWp; varying vec3 vN; varying vec3 vCol; varying vec4 vP; varying vec2 vUv; varying vec2 vT;
  ${GLSL_COMMON}
  vec3 mats(float h) { return h < 0.3 ? vec3(0.50, 0.050, 0.030) : h < 0.5 ? vec3(0.030, 0.12, 0.40) : h < 0.75 ? vec3(0.76, 0.37, 0.028) : vec3(0.075, 0.21, 0.060); }
  // six of the painting's colours; each is three places from the one least like it
  vec3 pal6(float h) { return h < 0.167 ? vec3(0.045, 0.16, 0.42) : h < 0.333 ? vec3(0.085, 0.24, 0.075) : h < 0.5 ? vec3(0.80, 0.40, 0.030) : h < 0.667 ? vec3(0.55, 0.070, 0.036) : h < 0.833 ? vec3(0.15, 0.085, 0.38) : vec3(0.030, 0.24, 0.23); }
  // a bubble window's colour, on something of colour b: never near its own
  vec3 domeCol(float h, vec3 b) { vec3 c = pal6(h), e = normalize(c + 0.02) - normalize(b + 0.02); return dot(e, e) < 0.14 ? pal6(fract(h + 0.5)) : c; }
  // a bubble window over 'under'. w: from its middle, in units of its radius. A raised ring, then a dome of coloured glass, lit from up and left
  vec3 bubble(vec2 w, vec3 dc, vec3 under, float show, out float glass) {
    float wd = length(w); glass = 0.0; if (wd >= 1.0) return under;
    vec2 dir = w / max(wd, 0.001);
    float g = 1.0 - smoothstep(0.74, 0.80, wd), hz = sqrt(max(0.0, 1.0 - wd * wd / 0.61));
    float sh = clamp(dot(normalize(vec3(w / 0.78, hz + 0.3)), vec3(-0.40, 0.47, 0.79)), 0.0, 1.0);
    vec3 gl = dc * (0.5 + 1.1 * sh) + dc * 0.6 * smoothstep(0.35, 0.78, wd) * max(0.0, dot(dir, vec2(0.64, -0.77)))
      + vec3(0.92, 0.94, 0.84) * 0.8 * (1.0 - smoothstep(0.09, 0.2, length(w - vec2(-0.27, 0.31))));
    vec3 rim = under * mix(0.42, 1.3, smoothstep(-0.6, 0.9, dot(dir, vec2(-0.64, 0.77))) * smoothstep(0.80, 0.90, wd)) * (1.0 - 0.3 * smoothstep(0.93, 1.0, wd));
    glass = g * show; return mix(under, mix(rim, gl, g), show);
  }
  void main() {
    vec3 V = cameraPosition - vWp; float d = length(V); V /= d;
    #ifdef GLOWING
      vec3 gcol = mix(airCol(-V), vCol / max(vCol.r, max(vCol.g, max(vCol.b, 0.001))) * vec3(0.95, 0.60, 0.22), pow(airT(d), 0.35));
      gl_FragColor = vec4(gcol, 1.0);
    #else
    float flag = vP.a;
    if ((flag > 0.4 && flag < 0.6) || flag < -1.5) discard;
    #ifdef M_DECAL
      discard;
    #endif
    vec3 ng = normalize(vN); bool back = !gl_FrontFacing; if (back) ng = -ng;
    bool ball = flag > -0.97 && flag < -0.93, tube = flag > 9.5 && flag < 39.5, pan = flag > 39.5 && flag < 59.5, pad = flag > 99.5 && flag < 119.5, pole = flag > 119.5 && flag < 139.5, rope = flag > 139.5, ofpipe = tube || flag < -0.9;
    float pr = max(flag - 10.0, 0.3), pq = floor(pr * 20.0 + 0.5);
    if (uSlide.x > 0.5 && !back && (ball || (ofpipe && d < uSlide.y))) discard;   // (inside a pipe: not its near side, nor the ball at a bend from outside)
    vec3 base = vP.rgb;
    if (vP.r + vP.g + vP.b < 0.0001) { float w = clamp((vCol.r - vCol.b) * 9.0 + 0.3, 0.0, 1.0); base = mix(vec3(0.050, 0.16, 0.39), vec3(0.72, 0.16, 0.020), w) * clamp(dot(vCol, vec3(2.4)) + 0.55, 0.6, 1.1); }
    float al = 1.0, gloss = 0.45, win = 0.0, wg = 0.0, halo = 0.0, fwp = length(fwidth(vWp));
    vec3 an = abs(ng);
    #ifdef M_PLATE
      { vec2 tu = vUv * 0.5, id = floor(tu), f = fract(tu); float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        vec3 tile = mats(h21(floor(vWp.xz / 26.0) + 3.7)) * mix(0.78, 1.0, mod(id.x + id.y, 2.0));
        float px = max(length(dFdx(tu)), length(dFdy(tu)));
        tile *= mix(1.0, mix(0.55, 1.0, smoothstep(0.0, 0.035, e)), 1.0 - smoothstep(0.25, 0.7, px));
        base = dot(base, vec3(0.333)) > 0.9 ? tile : mix(tile, base, 0.2); gloss = 0.22; }
    #endif
    #ifdef M_GRATE
      { vec2 g = vUv * 7.0, f = fract(g), id = floor(g); float px = max(length(dFdx(g)), length(dFdy(g)));
        float ex = abs(f.x - 0.5), ey = abs(f.y - 0.5), sx = 1.0 - smoothstep(0.27, 0.31, ex), sy = 1.0 - smoothstep(0.27, 0.31, ey);
        if (px < 0.7 && sx + sy < 0.5) discard;
        float over = mod(id.x + id.y, 2.0), top = sx * sy > 0.5 ? over : sx;
        vec3 strap = mix(vec3(0.13, 0.075, 0.36), vec3(0.20, 0.12, 0.46), top) * (0.72 + 0.28 * (1.0 - smoothstep(0.1, 0.3, mix(ey, ex, top))));
        base = mix(strap, vec3(0.12, 0.070, 0.31), smoothstep(0.45, 0.9, px)); gloss = 0.12; }
    #endif
    #ifdef M_HAZ
      { float s = smoothstep(0.45, 0.55, abs(fract((vUv.x + vUv.y) * 1.5) - 0.5) * 2.0); base = mix(vec3(0.78, 0.38, 0.025), vec3(0.50, 0.068, 0.034), s); gloss = 0.3; }
    #endif
    if (flag > 0.7 && flag < 0.9) {
      float hgt = smoothstep(-270.0, 210.0, vWp.y);
      if (an.y < 0.6 && flag < 0.8) {   // the great walls stand back: sea-dark below, violet higher, a golden glow at the top; the shapes of far tubes, soft; a black safety net; a red post, a yellow rail, far apart
        vec2 q = an.x > an.z ? vWp.zy : vWp.xy; float dim = mix(0.5, 1.0, hgt), aw = fwidth(q.x) + fwidth(q.y);
        vec3 wb = mix(vec3(0.012, 0.034, 0.060), vec3(0.040, 0.052, 0.115), smoothstep(0.0, 0.5, hgt)); wb = mix(wb, vec3(0.080, 0.050, 0.15), smoothstep(0.45, 0.85, hgt)); wb = mix(wb, vec3(0.40, 0.23, 0.050), smoothstep(0.95, 1.0, hgt) * 0.6);
        { float ci = floor(q.x / 94.0), cx = (ci + 0.5) * 94.0 + 16.0 * sin(q.y * 0.013 + ci * 1.9), w = 7.0 + 3.0 * h21(vec2(ci, 2.0)), nx = (q.x - cx) / w;   // (standing tubes, behind)
          if (abs(nx) < 1.0) { float sh = 0.5 + 0.45 * sqrt(1.0 - nx * nx) - 0.14 * nx; vec3 tc = pal6(h21(vec2(ci, 7.0)));
            wb = mix(wb, tc * sh * dim * 0.55 + wb * 0.5, 0.6 * (1.0 - smoothstep(0.55, 1.0, abs(nx)))); } }
        { float y1 = q.y + 12.0 * sin(q.x * 0.013), bi = floor(y1 / 62.0), yc = (bi + 0.5) * 62.0 + 9.0 * sin(q.x * 0.031 + bi * 2.1), w = 9.0 + 4.0 * h21(vec2(bi, 5.0)), ny = (y1 - yc) / w;   // (lying tubes, before them)
          if (abs(ny) < 1.0) { float sh = 0.5 + 0.42 * sqrt(1.0 - ny * ny) + 0.22 * ny; vec3 tc = pal6(h21(vec2(bi, 11.0)));
            wb = mix(wb, tc * sh * dim * 0.8 + wb * 0.4, 0.8 * (1.0 - smoothstep(0.6, 1.0, abs(ny)))); } }
        base = wb;
        vec2 g2 = q / 0.9, f2 = abs(fract(g2) - 0.5); float w2 = max(length(dFdx(g2)), length(dFdy(g2))), ln = 1.0 - smoothstep(0.03 + w2 * 0.5, 0.045 + w2 * 1.3, 0.5 - max(f2.x, f2.y)), fade = 1.0 - smoothstep(0.05, 0.16, w2);
        base *= 1.0 - ln * fade * 0.55;
        vec2 g3 = q / 2.7, f3 = abs(fract(g3) - 0.5); float w3 = max(length(dFdx(g3)), length(dFdy(g3))), l3 = 1.0 - smoothstep(0.010 + w3 * 0.5, 0.018 + w3 * 1.3, 0.5 - max(f3.x, f3.y)), fade3 = 1.0 - smoothstep(0.06, 0.2, w3);
        base *= 1.0 - (l3 * fade3 * 0.8 + (1.0 - fade3) * 0.07);
        { float dr = (0.5 - abs(fract(q.y / 32.4) - 0.5)) * 32.4, dp = (0.5 - abs(fract(q.x / 43.2) - 0.5)) * 43.2, seen = 1.0 - smoothstep(0.6, 2.4, aw);   // (the frame)
          float rail = 1.0 - smoothstep(0.42, 0.42 + aw, dr), post = 1.0 - smoothstep(0.55, 0.55 + aw, dp);
          float sr = 1.0 - 0.3 * (1.0 - smoothstep(0.03, 0.09, abs(fract(q.x / 2.2) - 0.5) * 2.2)), sp = 1.0 - 0.3 * (1.0 - smoothstep(0.03, 0.09, abs(fract(q.y / 2.8) - 0.5) * 2.8));   // (the seams of their padding)
          base = mix(base, vec3(0.70, 0.34, 0.026) * (0.5 + 0.55 * sqrt(max(0.0, 1.0 - dr * dr / 0.19))) * sr * dim, rail * seen * 0.95);
          base = mix(base, vec3(0.48, 0.066, 0.034) * (0.5 + 0.55 * sqrt(max(0.0, 1.0 - dp * dp / 0.32))) * sp * dim, post * seen * 0.95); }
        gloss = 0.06;
      } else {            // the great floors and ceilings, the tops of boxes: big foam mats, their edges toothed into one another
        vec2 g0 = vWp.xz / 4.0; float w2 = max(length(dFdx(g0)), length(dFdy(g0))), tooth = 0.03 * (1.0 - smoothstep(0.015, 0.06, w2));
        vec2 g2 = g0 + tooth * vec2(sign(sin(g0.y * 50.27)), sign(sin(g0.x * 50.27))), id2 = floor(g2), f2 = abs(fract(g2) - 0.5);
        float ln = 1.0 - smoothstep(0.004 + w2 * 0.5, 0.012 + w2 * 1.3, 0.5 - max(f2.x, f2.y)), fade = 1.0 - smoothstep(0.1, 0.35, w2), hm = h21(id2 + 0.5);
        if (flag < 0.8 && ng.y > 0.0) { float hz = h21(floor(id2 / 4.0) + 3.5); vec3 zc = hz < 0.7 ? base : hz < 0.86 ? vec3(0.040, 0.14, 0.38) : vec3(0.72, 0.36, 0.030);   // (laid in patches of a colour, a mat here and there of another)
          base = hm > 0.955 ? vec3(0.72, 0.36, 0.030) : hm < 0.035 ? vec3(0.040, 0.14, 0.38) : zc; }
        base *= 1.0 - fade * (0.38 * ln + 0.14 * (h21(id2 + 7.5) - 0.5)); gloss = 0.18;
        if (ng.y < 0.0 && flag < 0.8) base = mix(base, vec3(0.34, 0.19, 0.045), 0.75);
      }
    }
    // brush strokes, three sizes: along a pipe's length; elsewhere up the standing faces and across the lying ones. Warm where light, cool where dark
    float k1 = 1.0 - smoothstep(0.012, 0.06, fwp), k2 = 1.0 - smoothstep(0.1, 0.5, fwp), k3 = 1.0 - smoothstep(0.8, 3.0, fwp), b1, b2, b3;
    if (tube) { float th = vT.y / pr; vec2 cs = vec2(cos(th), sin(th)) * pr;
      b1 = vn3(vec3(vT.x * 0.8, cs * 6.0)); b2 = vn3(vec3(vT.x * 0.1, cs * 0.9) + 7.0); b3 = vn3(vec3(vT.x * 0.02, cs * 0.2) + 3.0); }
    else { float lay = smoothstep(0.5, 0.75, an.y);
      b1 = mix(vn3(vWp * vec3(6.0, 0.8, 6.0)), vn3(vWp * vec3(0.8, 6.0, 6.0)), lay); b2 = mix(vn3(vWp * vec3(0.8, 0.11, 0.8) + 5.0), vn3(vWp * vec3(0.11, 0.8, 0.8) + 5.0), lay);
      b3 = mix(vn3(vWp * vec3(0.16, 0.022, 0.16) + 9.0), vn3(vWp * vec3(0.022, 0.16, 0.16) + 9.0), lay); }
    float br = (smoothstep(0.25, 0.75, b1) - 0.5) * 0.36 * k1 + (b2 - 0.5) * 0.46 * k2 + (b3 - 0.5) * 0.36 * k3;
    if (back) br *= 0.4;
    base *= 1.0 + br; base = mix(base, base * vec3(1.14, 1.0, 0.80), clamp(br * 2.2, 0.0, 1.0)); base = mix(base, base * vec3(0.80, 0.92, 1.16), clamp(-br * 2.2, 0.0, 1.0));
    if (tube) {   // a tube slide: lengths with a seam between, a row of rivets each side of it, on many a bubble window
      float L = clamp(pr * 1.5, 1.0, 6.0), sc = vT.x / L, sg = floor(sc), ds = (0.5 - abs(fract(sc) - 0.5)) * L, px = fwidth(vT.x) + 1e-5, show = 1.0 - smoothstep(0.1, 0.3, px / L);
      float sw = 0.014 * pr + 0.010, seam = 1.0 - smoothstep(sw * 0.5 + px * 0.5, sw + px * 1.5, ds);
      base *= 1.0 + show * (0.2 * (h21(vec2(sg, pq)) - 0.5) - 0.34 * seam);
      float cell = 6.2832 * pr / 14.0, rf = (abs(fract(vT.y / cell) - 0.5)) * cell, rd = length(vec2(ds - 0.17 * pr, rf)), rr = 0.045 * pr;
      base *= 1.0 - (back ? 0.3 : 0.5) * (1.0 - smoothstep(rr * 0.8, rr, rd)) * (1.0 - smoothstep(0.15, 0.5, px / rr));
      if (h21(vec2(sg, 3.0 + pq)) > 0.55) { float circ = 6.2832 * pr, ca = (0.1 + 0.8 * h21(vec2(sg, 9.0 + pq))) * circ, da = vT.y - ca; da -= circ * floor(da / circ + 0.5);
        vec2 wv = vec2(vT.x - (sg + 0.5) * L, da) / (0.36 * min(L, 2.2 * pr));
        base = bubble(wv, domeCol(h21(vec2(sg, 5.0 + pq)), vP.rgb), base, show, win); wg = smoothstep(-0.9, 0.9, wv.x + wv.y); halo = exp(-dot(wv, wv) * 0.16) * show;
        if (back && win > 0.5) discard; }   // (from inside, a window is a window: you see out)
      gloss = 1.0;
    } else if (pan) {   // riveted panels, four window-radii square, with bubble windows
      bool every = flag > 49.5; float R = every ? flag - 50.0 : flag - 40.0, rq = floor(R * 1000.0 + 0.5);
      vec2 cu = vT / 4.0, id = floor(cu), fc = (fract(cu) - 0.5) * 4.0; float pxu = max(fwidth(vT.x), fwidth(vT.y)) + 1e-5, show = 1.0 - smoothstep(0.25, 0.8, pxu);
      float de = 2.0 - max(abs(fc.x), abs(fc.y)), seam = 1.0 - smoothstep(0.02 + pxu * 0.5, 0.05 + pxu * 1.5, de);
      base *= 1.0 + show * (0.10 * (h21(id + rq * 0.37) - 0.5) - 0.36 * seam);
      float rd = length(vec2(de - 0.24, (fract((abs(fc.x) > abs(fc.y) ? fc.y : fc.x) * 2.0) - 0.5) * 0.5));
      base *= 1.0 - 0.36 * (1.0 - smoothstep(0.035, 0.065, rd)) * (1.0 - smoothstep(0.025, 0.07, pxu));
      if ((every || abs(id.y) < 0.5) && h21(id * 1.7 + rq * 0.13 + 5.0) > (every ? 0.56 : 0.34)) base = bubble(fc, domeCol(h21(id + rq * 0.71 + 9.0), vP.rgb), base, show, win);
      gloss = 0.75;
    } else if (pad || pole) {   // a padded post or rail: lengths of foam, a seam between, each swelling a little; every third seam a dark strap
      float t = max(pad ? flag - 100.0 : flag - 120.0, 0.06), Ls = max(2.6 * t, 0.45), sc = vT.x / Ls, sg = floor(sc + 0.5), ds = abs(sc - sg) * Ls, px = fwidth(vT.x) + 1e-5, show = 1.0 - smoothstep(0.12, 0.4, px / Ls);
      float seam = 1.0 - smoothstep(0.012 + 0.02 * t + px * 0.5, 0.02 + 0.05 * t + px * 1.5, ds), strap = mod(sg, 3.0) < 0.5 ? 1.0 - smoothstep(0.13 * t, 0.16 * t + px, ds) : 0.0;
      base *= 1.0 + show * (-0.15 * exp(-ds * ds / (0.06 * t * t + 0.0001)) - 0.4 * seam + 0.12 * (h21(vec2(sg, floor(t * 50.0 + 0.5))) - 0.5));
      base = mix(base, base * 0.22 + vec3(0.012, 0.014, 0.030), strap * show * 0.9);
      if (pad) base *= mix(0.6, 1.07, sqrt(max(0.0, 1.0 - vT.y * vT.y * 0.9)));
      gloss = 0.35;
    } else if (rope) {   // a rope: its strands wound round it
      float rr = max((flag - 140.0) * 0.5, 0.02), px = fwidth(vT.x) + 1e-5, tw = abs(fract(vT.x / (rr * 7.0) + vT.y / (6.2832 * rr) * 2.0) - 0.5) * 2.0;
      base *= 1.0 - 0.4 * smoothstep(0.55, 0.95, tw) * (1.0 - smoothstep(0.2, 0.6, px / (rr * 7.0))); gloss = 0.1;
    }
    vec3 n = ng, L = normalize(vec3(0.38, 0.86, -0.34));
    float ndl = dot(n, L), wrap = clamp((ndl + 0.3) / 1.3, 0.0, 1.0), lit = smoothstep(0.12, 0.9, wrap), ndv = max(dot(n, V), 0.0);
    if (flag > 0.7 && flag < 0.8 && an.y < 0.6) lit = max(lit, 0.42);   // (the painted walls are never quite in the dark)
    if (flag < -0.9) lit = max(lit, 0.5);                               // (nor the rings on a pipe)
    float deep = smoothstep(-300.0, 170.0, vWp.y);
    vec3 col = base * (vec3(1.30, 1.05, 0.72) * lit * mix(0.72, 1.0, deep) + mix(vec3(0.048, 0.062, 0.135), vec3(0.066, 0.068, 0.14), deep) * (1.0 - 0.45 * max(-n.y, 0.0)) + vec3(0.06, 0.045, 0.02) * max(n.y, 0.0));
    vec3 ld = vec3(0.0);
    for (int i = 0; i < ${NLA}; i++) { vec3 Lp = uLampP[i].xyz - vWp; float d2 = dot(Lp, Lp), dd = sqrt(d2); Lp /= dd; float qq = dd / uLampP[i].w, a = clamp(1.0 - qq * qq, 0.0, 1.0); a = a * a / (1.0 + d2 * 0.09); ld += uLampC[i] * a * max(dot(n, Lp), 0.0); }
    col += base * min(ld, vec3(1.5)) * 0.3;
    vec3 Hh = normalize(L + V); float ndh = max(dot(n, Hh), 0.0);
    if (back) {   // inside a pipe: the light comes through the plastic, most where the sun is on it; pools of it round the windows; darker the further in
      col = base * (vec3(0.56, 0.50, 0.46) + vec3(0.66, 0.54, 0.34) * clamp(0.5 - 0.5 * dot(n, L), 0.0, 1.0)) * mix(0.7, 1.0, deep);
      col += base * vec3(0.9, 0.78, 0.5) * halo * 0.5 * (1.0 - win);
            col *= mix(1.0, 0.55, smoothstep(5.0, 60.0, d));
      col += vec3(1.0, 0.93, 0.76) * pow(max(dot(n, normalize(V + vec3(0.0, 0.6, 0.0))), 0.0), 26.0) * 0.3 * gloss;
    } else {
      col += vec3(1.0, 0.93, 0.76) * (pow(ndh, 60.0) * (tube ? 0.4 : 0.1) + pow(ndh, 9.0) * 0.1) * gloss * lit;
      // (a painted streak of light along what is round and shiny)
      col += vec3(1.0, 0.95, 0.80) * smoothstep(0.78, 0.965, dot(n, vec3(0.61, 0.547, -0.574))) * 0.32 * gloss * (0.45 + b1) * (1.0 - win * 0.6);
    }
    col *= mix(0.55, 1.0, smoothstep(0.0, 0.5, ndv));
    float T = airT(d);
    col = mix(airCol(-V), col, T);
    col = mix(col, col * col * (3.0 - 2.0 * min(col, vec3(1.0))), 0.22);   // (a little more between the lights and the darks)
    float mx = max(col.r, max(col.g, col.b)); if (mx > 0.8) col *= (0.8 + (mx - 0.8) / (1.0 + (mx - 0.8) * 2.5)) / mx;
    #ifdef FADE
      al = 1.0 - smoothstep(uK.w * 0.55, uK.w, d);
    #endif
    gl_FragColor = vec4(col, al);
    #endif
    #include <colorspace_fragment>
  }`;

function build(ctx) {
  const NLA = ctx.abyssU.uLampP.value.length, FS = fs(NLA);
  SP.uni = { uSlide: { value: new V3(0, 0, 0) } };
  const mk = (orig, defs, uK) => {
    const m = new THREE.ShaderMaterial({ uniforms: { uLampP: ctx.abyssU.uLampP, uLampC: ctx.abyssU.uLampC, uTime: ctx.abyssU.uTime, uSlide: SP.uni.uSlide, uK: uK || { value: new THREE.Vector4(1, 0, 0, 100) } },
      vertexShader: VS, fragmentShader: FS, vertexColors: true, defines: defs, toneMapped: false, side: THREE.DoubleSide,
      transparent: orig.transparent, depthWrite: orig.depthWrite, polygonOffset: orig.polygonOffset, polygonOffsetFactor: orig.polygonOffsetFactor, polygonOffsetUnits: orig.polygonOffsetUnits });
    SP.swaps.push([orig, m]); return m;
  };
  mk(ctx.abyssMat, {}); mk(ctx.abyssMat2, {}); mk(ctx.glowMat, { GLOWING: 1 });
  const D = ctx.DM, det = (k, defs) => mk(D[k], Object.assign({ DET: 1 }, defs), D[k].uniforms.uK);
  det('plate', { M_PLATE: 1 }); det('paint', {}); det('grate', { M_GRATE: 1 }); det('haz', { M_HAZ: 1 });
  det('oconc', { M_DECAL: 1 }); det('oplate', { M_DECAL: 1 }); det('ohaz', { M_DECAL: 1 }); det('decal', { M_DECAL: 1 });   // (the wet and worn patches and the hazard stripes laid over the floors: not in this look)
  const dm = ctx.dome.material;
  SP.swaps.push([dm, new THREE.ShaderMaterial({ side: dm.side, depthWrite: false, depthTest: false, toneMapped: false, vertexShader: dm.vertexShader,
    fragmentShader: `varying vec3 vD; ${GLSL_COMMON}
      void main() { gl_FragColor = vec4(airCol(normalize(vD)), 1.0);
        #include <colorspace_fragment>
      }` })]);
  // the motes in the air: fewer to be seen, and warm (dust in lamplight)
  if (ctx.dust) { const o = ctx.dust.material;
    SP.swaps.push([o, new THREE.ShaderMaterial({ uniforms: o.uniforms, transparent: true, depthWrite: false, vertexShader: o.vertexShader,
      fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.95, 0.66, 0.26), (1.0 - smoothstep(0.3, 1.0, r)) * vA * 0.22); }' })]); }
  // the lamps' glows: warm, and all but gone
  if (ctx.lightMat) { const o = ctx.lightMat;
    SP.swaps.push([o, new THREE.ShaderMaterial({ uniforms: o.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: o.vertexShader,
      fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.1, 0.8, r)); gl_FragColor = vec4(vC * vec3(1.0, 0.72, 0.36) * a * a * 0.12, 1.0); }' })]); }
  // the new shaders are built now, with the abyss's own behind the loading screen, so that the first press of X does not stall
  if (ctx.renderer) try { const tmp = new THREE.Scene(), map = new Map(SP.swaps);
    ctx.scene.traverse((o) => { const m = o.material && map.get(o.material); if (m) { map.delete(o.material); tmp.add(new o.constructor(o.geometry, m)); } });
    ctx.renderer.compile(tmp, ctx.camera, ctx.scene); } catch (e) { console.warn('sewerplay: shaders not built ahead', e); }
  // which pipe each cut belongs to, and where along it
  SP.cuts = ctx.CUTS.map((Cc) => {
    for (const P of ctx.APIPES) { if (Math.abs(P.r - Cc.r) > 1e-6) continue;
      for (let i = 1; i < P.S.length; i++) if (onSeg(Cc.a, P.S[i - 1], P.S[i]) && onSeg(Cc.b, P.S[i - 1], P.S[i])) return { P, i }; }
    return null; });
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#1a1030;opacity:0;pointer-events:none;z-index:4'; document.body.appendChild(veil); SP.veil = veil;
}
function onSeg(p, a, b) { _u.subVectors(b, a); const l2 = _u.lengthSq(); if (l2 < 1e-9) return false; const t = _t.subVectors(p, a).dot(_u) / l2; if (t < -1e-3 || t > 1 + 1e-3) return false; return _t.copy(a).addScaledVector(_u, t).distanceTo(p) < 0.03; }

/* ---- the slides ---- */
// A way through a pipe is a row of points down its middle, from the open end you go in at to where you come out. You go in only where
// the way leads down to a way out: the console's pipes from pad to open end (either way), a cut pipe's half from its open end, round its
// joint and on along the rest of the pipe to the floor it stands on. Nothing in here hurts; you come out standing, or drop from the open end.
const S = SP.slide; S.pts = []; S.len = []; S.s = 0; S.v = 0; S.r = 1; S.exit = null; S.eye = new V3(); S.put = new V3(); S.t = 0; S.up = new V3(0, 1, 0); S.veilT = -1; S.cool = 0;
const FLOORS = new Map();
function floorBy(ctx, key, T, r) {   // somewhere to stand by a pipe's closed end (abyss coordinates); kept
  if (FLOORS.has(key)) return FLOORS.get(key);
  let best = null, bd = 1e9;
  for (const k of [r + 0.9, r + 1.8, r + 3]) { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = T.x + Math.cos(a) * k, z = T.z + Math.sin(a) * k, y = ctx.abFloor(x, T.y + 2.5, z);
      if (y === null || y < T.y - r - 6 || ctx.abInside(x, y + 1, z)) continue;
      { const ox = ctx.AG.position.x, oz = ctx.AG.position.z; if (!ctx.abHas(x + ox - 1, z + oz - 1) || !ctx.abHas(x + ox + 1, z + oz + 1)) continue; } const dd = Math.abs(y - T.y) + k * 0.2; if (dd < bd) { bd = dd; best = new V3(x, y, z); } }
    if (best) break; }
  FLOORS.set(key, best); return best;
}
// the open ends there are now: { p: its middle, d: the way in, r, small, pad, way(): [points, exit] } (world)
function mouths(ctx) {
  const out = [], M = ctx.AG.matrixWorld, W = (node, x, y, z) => new V3(x, y, z).applyMatrix4(node.matrixWorld);
  for (const a of ctx.ARMS) {
    if (a.kind === 'pipe') {
      a.g.updateWorldMatrix(true, true); const hy = a.t.position.y, far = W(a.t, 0, 0, -(a.len + a.ext)), joint = W(a.t, 0, 0, 0), stub = W(a.g, 0, hy, -0.3), pad = W(a.g, 0, 0, 0);
      const r = a.ext > 0.05 ? 0.58 : 0.7;
      out.push({ p: far, d: joint.clone().sub(far).normalize(), r, small: true, way: () => [[far, joint, stub], { kind: 'pad', at: pad }] });
      out.push({ p: joint, d: far.clone().sub(joint).normalize(), r: 0.7, small: true, pad: true, way: () => [[stub, joint, far], { kind: 'open' }] });
    } else if (a.kind === 'cut' && a.cp && a.cp.cut) {
      const rec = SP.cuts[a.cp.n]; if (!rec) continue; a.g.updateWorldMatrix(true, true);
      const far = W(a.t, 0, 0, -(a.len + a.ext)), joint = W(a.t, 0, 0, 0), Sx = rec.P.S, rest = a.half ? Sx.slice(rec.i) : Sx.slice(0, rec.i).reverse();
      out.push({ p: far, d: joint.clone().sub(far).normalize(), r: a.cp.r, small: false, way: () => {
        const pts = [far, joint]; for (const q of rest) { const w = q.clone().applyMatrix4(M); if (w.distanceTo(pts[pts.length - 1]) > 0.05) pts.push(w); }
        const T = rest.length ? rest[rest.length - 1] : (a.half ? ctx.CUTS[a.cp.n].b : ctx.CUTS[a.cp.n].a), f = floorBy(ctx, a.cp.n + '/' + a.half, T, a.cp.r);
        return [pts, f ? { kind: 'floor', at: f.clone().applyMatrix4(M) } : null]; } });
    }
  }
  return out;
}
function slideEnd() { S.on = false; if (SP.uni) SP.uni.uSlide.value.x = 0; }
function slideStart(ctx, pts, exit, r, v0) {
  S.pts = pts; S.len = [0]; for (let i = 1; i < pts.length; i++) S.len.push(S.len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  S.on = true; S.s = 0; S.v = Math.max(3, v0); S.r = r; S.exit = exit; S.t = 0; S.up.set(0, 1, 0); S.eye.copy(ctx.camera.position);
  SP.uni.uSlide.value.set(1, Math.max(7, r * 2.6), 0);
  if (window.SCF_WATCH && window.SCF_WATCH.cancel) window.SCF_WATCH.cancel();
}
function at(s, out, tan) { const L = S.len, n = L.length; let i = 1; while (i < n - 1 && L[i] < s) i++; const a = S.pts[i - 1], b = S.pts[i], k = Math.min(1, Math.max(0, (s - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]))); out.lerpVectors(a, b, k); if (tan) tan.subVectors(b, a).normalize(); }
function slideStep(dt) {
  const ctx = SP.ctx; if (!ctx) return false; const P = ctx.player, p = P.pos;
  if (S.veilT >= 0) { S.veilT += dt; const k = S.veilT / 0.42; SP.veil.style.opacity = (k >= 1 ? 0 : Math.sin(Math.min(1, k) * Math.PI) * 0.85).toFixed(3); if (k >= 1) S.veilT = -1; }
  S.cool = Math.max(0, S.cool - dt);
  if (S.on && (!SP.on || p.distanceToSquared(S.put) > 0.01)) slideEnd();   // (moved by something else: let go)
  if (!S.on) {
    if (!SP.on || !ctx.ABY.on || S.cool > 0) return false;
    const K = ctx.keys, f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), s = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), wx = -sy * f + cy * s, wz = -cy * f - sy * s;
    for (const m of mouths(ctx)) {
      let go = false;
      if (m.small) {
        const top = m.pad ? m.p.y + 0.56 : m.p.y + m.r, hd = Math.hypot(p.x - m.p.x, p.z - m.p.z), dl = Math.hypot(m.d.x, m.d.z);
        go = hd < (m.pad ? 1.0 : 1.25) && Math.abs(p.y - top) < 1.0 && (dl < 0.2 ? f > 0 : (wx * m.d.x + wz * m.d.z) / dl > 0.45);
      } else {
        _v.set(p.x - m.p.x, p.y + 0.9 - m.p.y, p.z - m.p.z); const ax = _v.dot(m.d), rad = _v.addScaledVector(m.d, -ax).length();
        go = ax > -1.2 && ax < 1.0 && rad < m.r - 0.15 && (!P.onGround || wx * m.d.x + wz * m.d.z > 0.2);
      }
      if (!go) continue;
      const [pts, exit] = m.way(); if (!exit) continue;
      const end = exit.at || pts[pts.length - 1]; if (end.y > pts[0].y - 1) continue;   // (only down)
      slideStart(ctx, pts, exit, m.r, Math.hypot(P.vel.x, P.vel.z)); break;
    }
    if (!S.on) return false;
  }
  // along the way: the slope pulls, the plastic drags a little, and you never quite stop
  S.t += dt; const total = S.len[S.len.length - 1]; at(S.s, _v, _t);
  S.v += (-9.8 * _t.y - 0.3 - 0.007 * S.v * S.v) * dt; S.v = Math.min(30, Math.max(3.5, S.v)); S.s += S.v * dt;
  if (S.s >= total) {
    const e = S.exit, A = ctx.ABY; at(total, _v, _t); slideEnd(); S.cool = 0.8;
    if (e.kind === 'open') {   // out of the open end: onto the floor it reaches, if it reaches one; else you drop from it
      const ox = ctx.AG.position.x, oz = ctx.AG.position.z, hl = Math.hypot(_t.x, _t.z) || 1; let fy = null, fx = 0, fz = 0;
      for (const k of [0.7, 1.3, 0.2, -0.4, -1.0, 2.0]) { fx = _v.x + _t.x / hl * k; fz = _v.z + _t.z / hl * k; const y = ctx.abFloor(fx - ox, _v.y + 1.3, fz - oz); if (y !== null && y > _v.y - 1.7 && !ctx.abInside(fx - ox, y + 1, fz - oz)) { fy = y; break; } }
      if (fy !== null) { p.set(fx, fy, fz); P.vel.set(0, 0, 0); P.onGround = true; }
      else { p.set(_v.x + _t.x * 0.95, _v.y - 0.9 + _t.y * 0.95, _v.z + _t.z * 0.95); P.vel.set(_t.x, _t.y, _t.z).multiplyScalar(Math.min(S.v, 5)); P.onGround = false; }
    }
    else { p.copy(e.at); P.vel.set(0, 0, 0); P.onGround = true; S.veilT = 0.2; }
    P.eyeY = p.y; A.fallTop = p.y; A.lad = A.auto = null; A.chk = false; A.slideT = 0;
    if (window.SCF_WATCH && window.SCF_WATCH.cancel) window.SCF_WATCH.cancel();
    return true;
  }
  if (S.exit.kind !== 'open' && total - S.s < S.v * 0.2 && S.veilT < 0) S.veilT = 0;
  at(S.s, _v, _t);
  // you ride low in a wide pipe, in the middle of a narrow one
  _u.set(0, 1, 0).addScaledVector(_t, -_t.y); if (_u.lengthSq() > 0.02) S.up.lerp(_u.normalize(), 1 - Math.exp(-dt * 6)).normalize();
  const low = Math.max(0, S.r - 1.25); _w.copy(_v).addScaledVector(S.up, -low);
  S.eye.lerp(_w, S.t < 0.35 ? 1 - Math.exp(-dt * 9) : 1 - Math.exp(-dt * 22));
  p.set(_v.x, _v.y - 0.9, _v.z); S.put.copy(p); P.vel.set(0, 0, 0); P.onGround = false; P.eyeY = p.y; ctx.ABY.fallTop = p.y; ctx.ABY.lad = ctx.ABY.auto = null;
  return true;
}
function slideCam(camera) {
  const ctx = SP.ctx; if (!S.on || !ctx || ctx.player.pos.distanceToSquared(S.put) > 0.01) return;
  camera.position.copy(S.eye); camera.rotation.z = Math.sin(S.t * 2.1) * 0.02 * Math.min(1, S.v / 12);
}
