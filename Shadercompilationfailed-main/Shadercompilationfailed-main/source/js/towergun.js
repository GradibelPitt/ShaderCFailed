// The pistol you find in the Black Tower, and your two hands holding it (js/towercombat.js uses these).
// A full-size polymer-framed 9 mm service pistol, made to its real measures (in metres): slide 186 mm long, 25.4 mm wide; frame with its
// dust cover and rail, trigger guard, grip at its real angle with stippled panels, magazine and base plate; ejection port with the barrel's
// hood in it, the muzzle with its bore, steel sights with three green tritium dots, slide stop, takedown lever, the trigger with its safety
// blade. The fine detail (serrations, stippling, the stamping on the slide, the seams) is in normal maps drawn on canvases.
// The hands: a thumbs-forward two-handed grip, each finger built round the grip with room to spare, so nothing goes through anything.
// Gun space: x to the right, y up, z back toward you; the back of the slide at z = 0, the bore at y = 0.0035, the muzzle at z = -0.186.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;
export const GUN = { len: 0.186, boreY: 0.0035, slideW: 0.0254, muzzleZ: -0.188, trigZ: -0.080 };

/* ---------------- canvas maps ---------------- */
// a height map drawn on a canvas, turned into a normal map (and a roughness map from the same drawing)
function heightToNormal(cv, strength) {
  const w = cv.width, h = cv.height, src = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h; const oc = out.getContext('2d'), img = oc.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}
function tex(cv, srgb) { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; }
function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// The slide's sides: an extruded profile, so its side faces get UVs in metres (s forward from the back, y up). The map covers
// s 0..0.19, y -0.013..0.019 at 6000 px a metre.
const SM = { s0: 0, s1: 0.19, y0: -0.013, y1: 0.019, k: 6000 };
function slideMaps() {
  const w = Math.round((SM.s1 - SM.s0) * SM.k), h = Math.round((SM.y1 - SM.y0) * SM.k);
  const hc = document.createElement('canvas'); hc.width = w; hc.height = h; const g = hc.getContext('2d');
  const X = (s) => (s - SM.s0) * SM.k, Y = (y) => (SM.y1 - y) * SM.k;
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  // rear serrations: nine grooves, slanted a little; front serrations: six
  const grooves = (sa, sb, n) => { g.fillStyle = '#2a2a2a'; for (let i = 0; i < n; i++) { const s = sa + (sb - sa) * (i + 0.5) / n; g.save(); g.translate(X(s), Y(0.0025)); g.transform(1, 0, -0.12, 1, 0, 0); g.fillRect(-0.0011 * SM.k, -0.0105 * SM.k, 0.0011 * SM.k * 1.0, 0.021 * SM.k); g.restore(); } };
  grooves(0.006, 0.034, 9); grooves(0.148, 0.170, 6);
  // the stamping, small and shallow
  g.fillStyle = '#6a6a6a'; g.font = `bold ${0.0036 * SM.k}px Arial, Helvetica, sans-serif`; g.textBaseline = 'middle';
  g.fillText('9x19', X(0.118), Y(-0.004)); g.font = `${0.0026 * SM.k}px Arial, Helvetica, sans-serif`; g.fillText('79·1979', X(0.052), Y(-0.006));
  // the seam along the bottom edge
  g.fillStyle = '#505050'; g.fillRect(0, Y(-0.0102), w, 2);
  const n = heightToNormal(hc, 3.2);
  // roughness: the serrations' edges and the stamping worn a little shinier
  const rc = document.createElement('canvas'); rc.width = w; rc.height = h; const r = rc.getContext('2d'); r.fillStyle = '#7a7a7a'; r.fillRect(0, 0, w, h);
  const R = rng(5); for (let i = 0; i < 2500; i++) { r.fillStyle = `rgba(${R() < 0.5 ? 40 : 200},${R() < 0.5 ? 40 : 200},${R() < 0.5 ? 40 : 200},0.05)`; r.fillRect(R() * w, R() * h, 2 + R() * 30, 1 + R() * 3); }
  return { normal: n, rough: tex(rc), w, h };
}
// The frame's sides: s -0.04..0.19, y -0.14..0.0; stippling on the grip, a smooth thumb rest, the seam of the trigger pin and the slide stop.
const FM = { s0: -0.04, s1: 0.19, y0: -0.14, y1: 0.0, k: 4500 };
function frameMaps() {
  const w = Math.round((FM.s1 - FM.s0) * FM.k), h = Math.round((FM.y1 - FM.y0) * FM.k);
  const hc = document.createElement('canvas'); hc.width = w; hc.height = h; const g = hc.getContext('2d');
  const X = (s) => (s - FM.s0) * FM.k, Y = (y) => (FM.y1 - y) * FM.k;
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  // the stippled panel: a parallelogram along the grip, filled with tiny pyramids (dots of light and dark)
  g.save(); g.beginPath();
  g.moveTo(X(0.044), Y(-0.050)); g.lineTo(X(0.016), Y(-0.118)); g.lineTo(X(-0.022), Y(-0.116)); g.lineTo(X(-0.006), Y(-0.040)); g.closePath(); g.clip();
  const R = rng(17); g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26000; i++) { const x = R() * w, y = R() * h, v = R() < 0.5 ? 40 + R() * 40 : 170 + R() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2); }
  g.restore();
  // a smooth border round the panel (a shallow step)
  g.strokeStyle = '#6c6c6c'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(0.044), Y(-0.050)); g.lineTo(X(0.016), Y(-0.118)); g.lineTo(X(-0.022), Y(-0.116)); g.lineTo(X(-0.006), Y(-0.040)); g.closePath(); g.stroke();
  // pins: trigger pin, locking block pin
  g.fillStyle = '#4a4a4a'; for (const [s, y] of [[0.078, -0.020], [0.108, -0.016], [0.030, -0.022]]) { g.beginPath(); g.arc(X(s), Y(y), 0.0016 * FM.k, 0, 7); g.fill(); }
  // the rail's cross slot under the dust cover
  g.fillStyle = '#3a3a3a'; g.fillRect(X(0.158), Y(-0.013), 0.004 * FM.k, 0.011 * FM.k);
  const n = heightToNormal(hc, 2.6);
  const rc = document.createElement('canvas'); rc.width = w; rc.height = h; const r = rc.getContext('2d'); r.fillStyle = '#b8b8b8'; r.fillRect(0, 0, w, h);
  r.save(); r.beginPath(); r.moveTo(X(0.044), Y(-0.050)); r.lineTo(X(0.016), Y(-0.118)); r.lineTo(X(-0.022), Y(-0.116)); r.lineTo(X(-0.006), Y(-0.040)); r.closePath(); r.clip(); r.fillStyle = '#e8e8e8'; r.fillRect(0, 0, w, h); r.restore();
  return { normal: n, rough: tex(rc) };
}
// set a texture's transform so that an extruded cap's UVs (in metres) land on the map
function placeMap(t, M) { t.repeat.set(1 / (M.s1 - M.s0), 1 / (M.y1 - M.y0)); t.offset.set(-M.s0 / (M.s1 - M.s0), -M.y0 / (M.y1 - M.y0)); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }

/* ---------------- shapes ---------------- */
// an extrusion of a side profile (points [s, y], s forward), w wide, centred on x = xc; bevelled
function profile(pts, w, xc, bevel, holes) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
  for (const hp of holes || []) { const p = new THREE.Path(); p.moveTo(hp[0][0], hp[0][1]); for (let i = 1; i < hp.length; i++) p.lineTo(hp[i][0], hp[i][1]); p.closePath(); sh.holes.push(p); }
  const b = bevel || 0;
  const g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.9, bevelSegments: 3, curveSegments: 6 });
  // shape x = s (forward) -> -z; extrusion -> x
  g.rotateY(Math.PI / 2); g.translate(xc - (w - 2 * b) / 2, 0, 0);
  // (rotateY(+90deg) maps shape x to -z and the extrusion axis to +x: forward is -z as it should be)
  return g;
}
// a curve sampled into points ([s, y]) along a quadratic Bezier
function qb(a, c, b, n) { const out = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } return out; }

/* ---------------- the pistol ---------------- */
// Returns { group, slide (moves back when it fires), mag (drops out to reload), parts: [{ geo, mat: 'slide'|'frame'|'steel'|'dark'|'tritium' }] }.
// With lit = false, the materials are not made (the tower's own shading is put on the merged parts instead: js/towercombat.js).
export function buildPistol(lit) {
  const parts = { slide: [], frame: [], steel: [], dark: [], tritium: [], mag: [] };
  /* the slide: front face slanted back at the bottom, the top edges chamfered; the ejection port cut down into it on the right */
  const SY0 = -0.0108, SY1 = 0.0155;
  const slideProf = [[0.0, SY0], [0.1835, SY0], [0.1865, SY0 + 0.004], [0.1865, SY1 - 0.003], [0.1835, SY1], [0.003, SY1], [0.0, SY1 - 0.003]];
  // the slide is extruded with the port cut across its whole width, and the left of the cut filled in again (flush), so the port is a real
  // opening on the right with a clean wall on its left
  const PS0 = 0.107, PS1 = 0.152, PY = 0.0035;
  const W = GUN.slideW, wl = 0.0088;
  const cutProf = [[0.0, SY0], [0.1835, SY0], [0.1865, SY0 + 0.004], [0.1865, SY1 - 0.003], [0.1835, SY1], [PS1, SY1], [PS1, PY], [PS0, PY], [PS0, SY1], [0.003, SY1], [0.0, SY1 - 0.003]];
  parts.slide.push(profile(cutProf, W, 0, 0.0016));
  { const x0 = -W / 2 + 0.0002, x1 = W / 2 - wl, g = new THREE.BoxGeometry(x1 - x0, SY1 - PY + 0.0004, PS1 - PS0 + 0.0006); g.translate((x0 + x1) / 2, (SY1 + PY) / 2 - 0.0002, -(PS0 + PS1) / 2); parts.slide.push(g); }
  // the barrel's hood in the port: squared steel, its top a little below the slide's, the chamber's mouth at its back
  { const g = new THREE.BoxGeometry(0.0118, 0.0105, PS1 - PS0 - 0.003); g.translate(W / 2 - 0.0095, PY + 0.0072, -(PS0 + PS1) / 2); parts.steel.push(g); }
  { const g = new THREE.BoxGeometry(0.004, 0.006, 0.001); g.translate(W / 2 - 0.006, PY + 0.004, -PS0 - 0.0025); parts.dark.push(g); }   // shadow at the back of the port
  // the muzzle: the barrel's end standing a hair proud, and the bore
  { const g = new THREE.CylinderGeometry(0.0068, 0.0068, 0.004, 28); g.rotateX(Math.PI / 2); g.translate(0, GUN.boreY, -0.1858); parts.steel.push(g); }
  { const g = new THREE.CylinderGeometry(0.0046, 0.0046, 0.0042, 24); g.rotateX(Math.PI / 2); g.translate(0, GUN.boreY, -0.1862); parts.dark.push(g); }
  { const g = new THREE.CylinderGeometry(0.0038, 0.0046, 0.02, 20, 1, true); g.rotateX(Math.PI / 2); g.translate(0, GUN.boreY, -0.177); parts.dark.push(g); }
  // the rear sight: a steel block dovetailed across the slide, a U notch, two dots; the front sight: a post with one dot
  {
    const base = new THREE.BoxGeometry(0.019, 0.0055, 0.0075); base.translate(0, SY1 + 0.0026, -0.009); parts.steel.push(base);
    for (const sx of [-1, 1]) { const ear = new THREE.BoxGeometry(0.0062, 0.0026, 0.0062); ear.translate(sx * 0.0064, SY1 + 0.0066, -0.0092); parts.steel.push(ear); }
    const fr = new THREE.BoxGeometry(0.0034, 0.0062, 0.0058); fr.translate(0, SY1 + 0.0031, -0.1775); parts.steel.push(fr);
    for (const sx of [-1, 1]) { const d = new THREE.CircleGeometry(0.00105, 16); d.translate(sx * 0.0064, SY1 + 0.0062, -0.0060); parts.tritium.push(d); }
    { const d = new THREE.CircleGeometry(0.00105, 16); d.translate(0, SY1 + 0.0042, -0.1745); parts.tritium.push(d); }
  }
  /* the frame: dust cover with a rail, the trigger guard (squared at the front), the grip with its finger groove, the beavertail */
  {
    const F0 = SY0 - 0.0006;   // the frame's top, just under the slide
    const out = [];
    out.push([-0.004, F0], [0.1745, F0], [0.1745, -0.0265]);                  // top, along under the slide to the dust cover's front
    out.push([0.123, -0.0265]);                                                 // under the dust cover (the rail)
    out.push(...qb([0.123, -0.0265], [0.124, -0.036], [0.121, -0.052], 4));     // front of the guard, going down
    out.push(...qb([0.121, -0.052], [0.118, -0.0625], [0.106, -0.0625], 4));    // its squared front corner
    out.push([0.068, -0.0605]);                                                  // the guard's bottom, back to the grip
    out.push(...qb([0.068, -0.0605], [0.058, -0.058], [0.0535, -0.050], 4));     // into the front strap
    out.push(...qb([0.0535, -0.050], [0.047, -0.068], [0.038, -0.083], 4));      // front strap, a slight swell for the middle finger
    out.push(...qb([0.038, -0.083], [0.025, -0.106], [0.0165, -0.124], 4));      // and on down
    out.push([0.0125, -0.1292], [-0.0275, -0.1272]);                            // the bottom of the grip (the magazine's base plate is separate)
    out.push(...qb([-0.0275, -0.1272], [-0.022, -0.090], [-0.0125, -0.048], 5)); // the back strap, up
    out.push(...qb([-0.0125, -0.048], [-0.009, -0.033], [-0.015, -0.026], 4));   // into the beavertail
    out.push([-0.0195, -0.0215], [-0.0175, -0.0170], [-0.006, F0 - 0.0005]);     // the beavertail's tip, and up under the slide's back
    const hole = [[0.0605, -0.0285], [0.1125, -0.0285]];
    hole.push(...qb([0.1125, -0.0285], [0.1135, -0.045], [0.1105, -0.0525], 3));
    hole.push(...qb([0.1105, -0.0525], [0.107, -0.0555], [0.098, -0.0555], 3));
    hole.push([0.070, -0.0545]);
    hole.push(...qb([0.070, -0.0545], [0.062, -0.052], [0.0605, -0.0285], 4));
    parts.frame.push(profile(out, 0.0285, 0, 0.0022, [hole]));
    // the rail's slots: small dark steps under the dust cover
    for (let i = 0; i < 3; i++) { const g = new THREE.BoxGeometry(0.0222, 0.0016, 0.0034); g.translate(0, -0.0265, -(0.135 + i * 0.013)); parts.dark.push(g); }
  }
  // the trigger: a curved blade with the safety blade down its middle
  {
    const tb = [[0.0, 0.0]]; tb.push(...qb([0.0, 0.0], [0.0035, -0.010], [0.0005, -0.021], 5)); tb.push([-0.0045, -0.021]); tb.push(...qb([-0.0045, -0.021], [-0.0015, -0.010], [-0.006, 0.0], 5));
    const pts = tb.map(([s, y]) => [s + 0.081, y - 0.0285]);
    parts.dark.push(profile(pts, 0.0066, 0, 0.0008));
    const sb = [[0.0, 0.0]]; sb.push(...qb([0.0, 0.0], [0.0042, -0.010], [0.0012, -0.019], 4)); sb.push([-0.001, -0.019], [-0.002, 0.0]);
    parts.steel.push(profile(sb.map(([s, y]) => [s + 0.081, y - 0.0285]), 0.0022, 0, 0));
  }
  // slide stop (left side, over the trigger guard) and the takedown lever (both sides, in front of the guard's top)
  { const g = new THREE.BoxGeometry(0.0022, 0.0034, 0.013); g.translate(-0.0153, -0.0130, -0.064); parts.steel.push(g); }
  for (const sx of [-1, 1]) { const g = new THREE.BoxGeometry(0.0018, 0.0026, 0.007); g.translate(sx * 0.0150, -0.0150, -0.1085); parts.steel.push(g); }
  // the magazine: its base plate under the grip (the rest of it is in the grip; it shows only when it drops out)
  {
    const bp = profile([[0.0165, 0.0], [0.0185, -0.0062], [-0.0305, -0.0062], [-0.0290, 0.0]], 0.0300, 0, 0.0015);
    bp.translate(0, -0.1272, 0); parts.mag.push(bp);
    // the body: a steel box at the grip's angle, hidden inside the grip
    const body = new THREE.BoxGeometry(0.0225, 0.105, 0.032); body.rotateX(-0.36); body.translate(0, -0.076, 0.012); parts.mag.push(body);
  }
  const res = { parts };
  if (lit === false) return res;
  /* materials, for the hands-and-gun view */
  const sm = slideMaps(), fm = frameMaps();
  for (const t of [sm.normal, sm.rough]) placeMap(t, SM); for (const t of [fm.normal, fm.rough]) placeMap(t, FM);
  const M = {
    slide: new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.78, roughness: 0.46, normalMap: sm.normal, roughnessMap: sm.rough, normalScale: new THREE.Vector2(1, 1) }),
    frame: new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0.0, roughness: 0.72, normalMap: fm.normal, roughnessMap: fm.rough }),
    steel: new THREE.MeshStandardMaterial({ color: 0x2c2d30, metalness: 0.9, roughness: 0.32 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0.3, roughness: 0.6 }),
    tritium: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.2, 0.55) }),
    mag: new THREE.MeshStandardMaterial({ color: 0x18191b, metalness: 0.2, roughness: 0.6 }),
  };
  const group = new THREE.Group(), slide = new THREE.Group(), mag = new THREE.Group();
  group.add(slide); group.add(mag);
  const mk = (list, mat, parent) => { if (!list.length) return null; const m = new THREE.Mesh(mergeGeometries(list.map((g) => g.index ? g.toNonIndexed() : g)), mat); parent.add(m); return m; };
  // the slide carries: its own parts, the sights and their dots, the barrel's hood (it moves with the slide here; near enough for a pistol's short recoil)
  const sightsSteel = parts.steel.slice(0, 6);   // the barrel's hood, the muzzle, the rear sight's base and ears, the front sight
  const restSteel = parts.steel.filter((g) => !sightsSteel.includes(g));
  mk(parts.slide, M.slide, slide); mk(sightsSteel, M.steel, slide); mk(parts.tritium, M.tritium, slide);
  mk(parts.dark.slice(0, 3), M.dark, slide);   // the port's shadow, the bore
  mk(parts.frame, M.frame, group); mk(restSteel, M.steel, group); mk(parts.dark.slice(3), M.dark, group);
  mk(parts.mag, M.mag, mag);
  return Object.assign(res, { group, slide, mag, M });
}

/* ---------------- hands ---------------- */
// A finger (or a thumb, or a forearm): a smooth tube through its joints, its section a slightly flattened ellipse, the radius going from
// one joint to the next, closed at both ends with rounded caps. pts: [x, y, z] in gun space; rad: one radius per point; flat: how much
// flatter it is top to bottom (relative to up).
function limb(pts, rad, up, flat, segs) {
  const P = pts.map((p) => new V3(p[0], p[1], p[2])), curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const N = segs || 24, M = 14, pos = [], nor = [], uv = [], idx = [];
  const fr = [], tmp = new V3(), U0 = new V3(up[0], up[1], up[2]).normalize();
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = curve.getPointAt(t), T = curve.getTangentAt(t).normalize();
    const B = new V3().crossVectors(T, U0); if (B.lengthSq() < 1e-6) B.set(1, 0, 0); B.normalize(); const Nn = new V3().crossVectors(B, T).normalize();
    // radius along: interpolate the joints' radii by how far along the curve each joint is
    const f = t * (P.length - 1), k = Math.min(P.length - 2, Math.floor(f)), r = rad[k] + (rad[k + 1] - rad[k]) * (f - k);
    // round the two ends in: the last bit of each end shrinks like a fingertip / a capped tube
    const e0 = Math.min(1, t * N / 2.2), e1 = Math.min(1, (1 - t) * N / 2.2);
    const cap = Math.sqrt(Math.max(0.0, 1 - Math.pow(1 - Math.min(e0, e1), 2)));
    fr.push({ c, T, B, Nn, r: r * (0.25 + 0.75 * cap) });
  }
  for (let i = 0; i <= N; i++) {
    const { c, B, Nn, r } = fr[i];
    for (let j = 0; j <= M; j++) {
      const a = j / M * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      tmp.copy(B).multiplyScalar(ca * r).addScaledVector(Nn, sa * r * (1 - flat));
      pos.push(c.x + tmp.x, c.y + tmp.y, c.z + tmp.z);
      const n = new V3().copy(B).multiplyScalar(ca * (1 - flat)).addScaledVector(Nn, sa).normalize(); nor.push(n.x, n.y, n.z); uv.push(j / M, i / N);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  // the end faces (tiny, the radius there is near zero)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
function skinMaps() {
  // fine creases and pores: a little noise normal map; roughness a little uneven (the hands are still wet from the pod)
  const w = 256, c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d'), R = rng(3);
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 9000; i++) { const v = 100 + R() * 60; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(R() * w, R() * w, 1.5, 1.5); }
  g.strokeStyle = 'rgba(90,90,90,0.35)'; for (let i = 0; i < 120; i++) { g.beginPath(); const y = R() * w; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + R() * 6 - 3, w * 0.6, y + R() * 6 - 3, w, y + R() * 4 - 2); g.stroke(); }
  const n = heightToNormal(c, 1.5); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(3, 6);
  return { normal: n };
}
// Hands: the WebXR generic hand meshes (left.glb, right.glb in models/: Amazon, MIT licence), one joint per bone, posed here round the grip.
// Their joints: -Z along each bone toward the fingertip, +Y out of the back of the hand. Each palm is put in place as one rigid piece
// (wrist and metacarpals) from where its knuckles should be; each finger is then laid, bone by bone at the mesh's own bone lengths,
// along a path kept off the grip's own section (wrapPath), its back facing outward. No forearms: each hand fades out at its wrist
// (only the hands holding the gun are shown).
const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'], PH = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
// the grip's half width, and its front and back straps at height y (gun space)
const GHW = 0.0143, zFront = (y) => -0.0535 + (-0.050 - y) * 0.5;
// a path round the grip at height y, o off its surface: from far back on side sx (+1 right, -1 left), forward, round the front, and back
// along the other side; as a list of points
function wrapPts(y, o, sx, slope) {
  const zf = zFront(y), cr = 0.0045, R = cr + o, hx = GHW - cr, pts = [];
  const P = (x, z) => pts.push(new V3(x * sx, y, z));
  for (let z = zf + 0.07; z > zf + cr; z -= 0.002) P(GHW + o, z);
  for (let a = 0; a <= Math.PI / 2 + 1e-6; a += Math.PI / 32) P(hx + Math.cos(a) * R, zf + cr - Math.sin(a) * R);
  for (let x = hx; x > -hx; x -= 0.002) P(x, zf - o);
  for (let a = Math.PI / 2; a <= Math.PI + 1e-6; a += Math.PI / 32) P(-hx + Math.cos(a) * R, zf + cr - Math.sin(a) * R);
  for (let z = zf + cr; z < zf + 0.07; z += 0.002) P(-GHW - o, z);
  if (slope) { const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + pts[i].distanceTo(pts[i - 1])); for (let i = 1; i < pts.length; i++) pts[i].y += slope * acc[i]; }
  return pts;
}
// from p, the next point along the polyline pts (starting the search at segment i0) that is exactly len away; returns [point, segment]
function marchOn(pts, i0, p, len) {
  for (let i = Math.max(1, i0); i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (b.distanceTo(p) >= len) {   // the crossing is on this segment: solve |a + t(b-a) - p| = len
      const d = b.clone().sub(a), f = a.clone().sub(p), A = d.dot(d), B = 2 * f.dot(d), C = f.dot(f) - len * len, disc = Math.max(0, B * B - 4 * A * C);
      const t = Math.max(0, Math.min(1, (-B + Math.sqrt(disc)) / (2 * A))); return [a.clone().addScaledVector(d, t), i];
    }
  }
  const a = pts[pts.length - 2], b = pts[pts.length - 1]; return [p.clone().add(b.clone().sub(a).setLength(len)), pts.length - 1];
}
const nearestSeg = (pts, p) => { let bi = 1, bd = 1e9; for (let i = 0; i < pts.length; i++) { const d = pts[i].distanceToSquared(p); if (d < bd) { bd = d; bi = i; } } return Math.max(1, bi); };
// a rotation for a bone pointing along f (its -Z) with its back (+Y) toward up
function boneQuat(f, up) {
  const Z = f.clone().normalize().negate(), Y = up.clone().addScaledVector(Z, -up.dot(Z)).normalize(), X = new V3().crossVectors(Y, Z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}
// the rigid move that takes points A (rest) onto points B (wanted), best fit (Kabsch, by a few rounds of the polar decomposition)
function fitRigid(A, B) {
  const ca = new V3(), cb = new V3(); A.forEach((p) => ca.add(p)); B.forEach((p) => cb.add(p)); ca.divideScalar(A.length); cb.divideScalar(B.length);
  const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 0; k < A.length; k++) { const a = A[k].clone().sub(ca).toArray(), b = B[k].clone().sub(cb).toArray(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) H[i][j] += b[i] * a[j]; }
  // polar decomposition of H by iteration: R = lim (R + R^-T) / 2
  let R = new THREE.Matrix3().set(H[0][0], H[0][1], H[0][2], H[1][0], H[1][1], H[1][2], H[2][0], H[2][1], H[2][2]);
  for (let it = 0; it < 40; it++) { const inv = R.clone().invert().transpose(); const e = R.elements, f = inv.elements; for (let q = 0; q < 9; q++) e[q] = (e[q] + f[q]) * 0.5; }
  const m4 = new THREE.Matrix4().setFromMatrix3(R); const t = cb.clone().sub(ca.clone().applyMatrix4(m4)); m4.setPosition(t); return m4;
}
// gltf: the loaded hand; side: +1 right, -1 left; spec: where its knuckles go, and how each finger is laid
function poseHand(gltf, side, spec, skinMat) {
  const root = gltf.scene, J = {};
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isBone) J[o.name] = o; if (o.isSkinnedMesh) { o.material = skinMat; o.frustumCulled = false; o.castShadow = false; } });
  const restP = (n) => J[n].getWorldPosition(new V3()), restQ = (n) => J[n].getWorldQuaternion(new THREE.Quaternion());
  const want = {};   // name -> { p, q } in gun space (root sits at the gun group's origin, unrotated)
  // the palm: rigid, turned so that its knuckle line (index to little finger) runs along spec.X and the hand points along spec.F, its
  // middle knuckle at spec.mid
  const iM = restP('index-finger-phalanx-proximal'), kM = restP('pinky-finger-phalanx-proximal'), mM = restP('middle-finger-phalanx-proximal'), wM = restP('wrist');
  const frame = (X, F) => { X = X.clone().normalize(); F = F.clone().addScaledVector(X, -F.dot(X)).normalize(); return new THREE.Matrix4().makeBasis(X, F, new V3().crossVectors(X, F)); };
  const Rr = frame(kM.clone().sub(iM), mM.clone().sub(wM)), Rt = frame(new V3(...spec.X), new V3(...spec.F));
  const T = Rt.clone().multiply(Rr.clone().transpose()); const mid = mM.clone().applyMatrix4(T); T.setPosition(new V3(...spec.mid).sub(mid));
  const Tq = new THREE.Quaternion().setFromRotationMatrix(T);
  const rigid = (n) => { want[n] = { p: restP(n).applyMatrix4(T), q: Tq.clone().multiply(restQ(n)) }; };
  rigid('wrist'); rigid('thumb-metacarpal'); for (const f of FINGERS) { rigid(f + '-metacarpal'); rigid(f + '-phalanx-proximal'); }
  // cupping: each metacarpal (with its knuckle) turned a little about the hand's long axis through the wrist, the outer ones more
  if (spec.cup) for (let k = 0; k < 4; k++) { const ang = spec.cup[k]; if (!ang) continue; const ax = new V3(...spec.F).normalize(), w0 = want.wrist.p, qq = new THREE.Quaternion().setFromAxisAngle(ax, ang);
    for (const n of [FINGERS[k] + '-metacarpal', FINGERS[k] + '-phalanx-proximal']) { want[n].p.sub(w0).applyQuaternion(qq).add(w0); want[n].q.premultiply(qq); } }
  const lenOf = (a, b) => restP(a).distanceTo(restP(b));
  // a chain of joints laid along pts from the first joint's (already placed) position
  const lay = (chain, pts, upFn) => {
    let p = want[chain[0]].p.clone(), seg = nearestSeg(pts, p); const P = [p];
    for (let i = 1; i < chain.length; i++) { const [q, s] = marchOn(pts, seg, p, lenOf(chain[i - 1], chain[i])); P.push(q); p = q; seg = s; }
    for (let i = 0; i < chain.length; i++) { const f = i < chain.length - 1 ? P[i + 1].clone().sub(P[i]) : P[i].clone().sub(P[i - 1]); want[chain[i]] = { p: P[i], q: boneQuat(f, upFn(P[i])) }; }
    return P;
  };
  const outward = (p) => new V3(p.x, 0, p.z - spec.gripC).normalize();   // the back of a finger faces away from the grip's middle
  for (let k = 0; k < 4; k++) {
    const f = FINGERS[k], chain = [f + '-phalanx-proximal'].concat(PH.slice(1).map((h) => f + '-' + h));
    const pts = spec.finger[k](want[chain[0]].p);
    lay(chain, pts, spec.fingerUp && spec.fingerUp[k] ? spec.fingerUp[k] : outward);
  }
  // the thumb: from its metacarpal (placed with the palm, then turned to aim at the path)
  { const chain = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
    const pts = [want['thumb-metacarpal'].p.clone()].concat(spec.thumb.map((a) => new V3(...a)));
    lay(chain, pts, () => new V3(...spec.thumbUp)); }
  // write the poses into the bones (each bone's parent is the armature: local = parent^-1 * wanted)
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), one = new V3(1, 1, 1);
  for (const n in want) {
    const b = J[n]; b.parent.updateMatrixWorld(true); inv.copy(b.parent.matrixWorld).invert();
    m.compose(want[n].p, want[n].q, one).premultiply(inv); m.decompose(b.position, b.quaternion, b.scale);
  }
  root.updateMatrixWorld(true);
  return { root, J, want };
}
// the pistol as one closed solid, for the pressing (built from the same parts, in gun space; its magazine in place)
export function pistolSolid() {
  const P = buildPistol(false), list = [].concat(P.parts.slide, P.parts.frame, P.parts.steel, P.parts.dark.filter((g) => g.attributes.position.count > 36), P.parts.mag.slice(0, 1));
  const m = new THREE.Mesh(mergeGeometries(list.map((g) => { g = g.index ? g.toNonIndexed() : g; const h = new THREE.BufferGeometry(); h.setAttribute('position', g.attributes.position); return h; })), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.geometry.computeBoundingBox(); m.updateMatrixWorld(true); return m;
}
// is p inside the solid? (rays three ways; inside if most cross its surface an odd number of times)
// (only the triangles whose box the ray's own box meets are looked at closely: there are thousands of rays, and most of the pistol is
// nowhere near any one of them)
const _ray = new THREE.Ray(), _ta = new V3(), _tb = new V3(), _tc = new V3(), _at = new V3();
function triBoxes(m) {
  if (m.userData.boxes) return m.userData.boxes;
  const P = m.geometry.attributes.position, n = P.count / 3, B = new Float32Array(n * 6);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const a = P.getComponent(t * 3, k), b = P.getComponent(t * 3 + 1, k), c = P.getComponent(t * 3 + 2, k); B[t * 6 + k] = Math.min(a, b, c); B[t * 6 + k + 3] = Math.max(a, b, c); }
  return (m.userData.boxes = B);
}
// the distances at which the ray from p along d (not further than far) goes through m's surface
function crossings(m, p, d, far) {
  const B = triBoxes(m), P = m.geometry.attributes.position, out = [], E = 1e-5, L = Math.min(far, 10);
  const x = p.x + d.x * L, y = p.y + d.y * L, z = p.z + d.z * L;
  const x0 = Math.min(p.x, x) - E, x1 = Math.max(p.x, x) + E, y0 = Math.min(p.y, y) - E, y1 = Math.max(p.y, y) + E, z0 = Math.min(p.z, z) - E, z1 = Math.max(p.z, z) + E;
  _ray.set(p, d);
  for (let i = 0; i < B.length; i += 6) {
    if (B[i] > x1 || B[i + 3] < x0 || B[i + 1] > y1 || B[i + 4] < y0 || B[i + 2] > z1 || B[i + 5] < z0) continue;
    const v = i / 2; _ta.fromBufferAttribute(P, v); _tb.fromBufferAttribute(P, v + 1); _tc.fromBufferAttribute(P, v + 2);
    if (_ray.intersectTriangle(_ta, _tb, _tc, false, _at)) { const s = p.distanceTo(_at); if (s <= far) out.push(s); }
  }
  return out;
}
const DIRS = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
export function insideSolid(m, p) { if (!m.geometry.boundingBox.containsPoint(p)) return false; let odd = 0; for (const d of DIRS) if (crossings(m, p, d, Infinity).length % 2) odd++; return odd >= 2; }
// move every vertex of g that is inside m out to just past m's surface, by the shortest of a few ways out (straight back into the hand along
// minus its normal, or along an axis); returns the indices moved
function pressOut(g, m) {
  const P = g.attributes.position, N = g.attributes.normal, p = new V3(), n = new V3(), moved = [];
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); if (!insideSolid(m, p)) continue;
    n.fromBufferAttribute(N, i).normalize().negate();
    let best = null, bd = null;
    for (const d of [n, DIRS[0], DIRS[2], DIRS[0].clone().negate(), DIRS[1].clone().negate(), DIRS[2].clone().negate()]) {   // (never up: skin is not pushed out onto a top face)
      const at = crossings(m, p, d, 0.06), x = at.length ? { distance: Math.min(...at) } : null; const w = d === n ? 0.8 : 1.0;   // (a slight preference for straight back into the hand)
      if (x && (!best || x.distance * w < best.distance * (bd === n ? 0.8 : 1.0))) { best = x; bd = d.clone(); } }
    if (best) { p.addScaledVector(bd, best.distance + 0.0007); P.setXYZ(i, p.x, p.y, p.z); moved.push(i); }
  }
  P.needsUpdate = true; return moved;
}
// smooth the skin round the pressed places (each point toward the middle of its neighbours), so a pressed patch has soft edges, not spikes
function relax(g, around, rounds) {
  const P = g.attributes.position, idx = g.index.array, nb = g.userData.nb || (g.userData.nb = (() => { const a = Array.from({ length: P.count }, () => new Set()); for (let t = 0; t < idx.length; t += 3) { const [x, y, z] = [idx[t], idx[t + 1], idx[t + 2]]; a[x].add(y).add(z); a[y].add(x).add(z); a[z].add(x).add(y); } return a; })());
  let set = new Set(around); for (let r = 0; r < 2; r++) { const s2 = new Set(set); for (const i of set) for (const j of nb[i]) s2.add(j); set = s2; }
  const p = new V3(), c = new V3(), q = new V3();
  for (let k = 0; k < rounds; k++) for (const i of set) { c.set(0, 0, 0); for (const j of nb[i]) c.add(q.fromBufferAttribute(P, j)); c.divideScalar(nb[i].size); p.fromBufferAttribute(P, i).lerp(c, 0.5); P.setXYZ(i, p.x, p.y, p.z); }
  P.needsUpdate = true;
}
export function buildHands(gltfR, gltfL) {
  const sk = skinMaps();
  const skin = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: 0xb88470, roughness: 0.5, metalness: 0, normalMap: sk.normal, normalScale: new THREE.Vector2(0.3, 0.3), sheen: 0.12, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.8, 0.45, 0.4), clearcoat: 0.3, clearcoatRoughness: 0.35 });
  const group = new THREE.Group();
  const H = window.__hp || {};
  /* the right hand: palm on the right panel, index on the trigger, three fingers round the front strap, tips on the left panel */
  const R = poseHand(gltfR, 1, {
    mid: [+(H.mx ?? 0.0340), -0.0665, zFront(-0.0665) + +(H.mz ?? 0.0170)], X: [0, -1, 0.42], F: [+(H.fx ?? 0.25), 0.34, -1], cup: [0, 0, +(H.c2 ?? 0.10), +(H.c3 ?? 0.22)],
    gripC: -0.02,
    finger: [
      (p) => [p, new V3(0.0248, p.y + 0.002, -0.058), new V3(0.0185, -0.0425, -0.0785), new V3(0.0050, -0.0420, -0.0938), new V3(-0.0050, -0.0420, -0.0942), new V3(-0.02, -0.042, -0.094)],
      (p) => wrapPts(p.y, 0.0102, 1, -0.05), (p) => wrapPts(p.y, 0.0098, 1, -0.05), (p) => wrapPts(p.y, 0.0088, 1, -0.05),
    ],
    fingerUp: [() => new V3(0.4, 1, 0)],
    thumb: [[-0.0040, -0.0400, 0.0330], [-0.0215, -0.0350, 0.0175], [-0.0258, -0.0170, -0.0080], [-0.0258, -0.0100, -0.0400], [-0.0255, -0.0092, -0.0900]], thumbUp: [-0.45, 1, 0],
  }, skin);
  /* the left hand: palm outside the right fingertips, fingers round the front over the right hand's, thumb along the frame forward */
  const oL = (y) => (y > -0.113 ? 0.0102 + 0.0088 + 0.0086 + 0.0012 : 0.0102);
  const L = poseHand(gltfL, -1, {
    mid: [+(H.lmx ?? -0.0420), +(H.lmy ?? -0.088), zFront(+(H.lmy ?? -0.088)) + +(H.lmz ?? 0.0020)], X: [0, -1, +(H.lxz ?? 0.8)], F: [+(H.lfx ?? 0.18), +(H.lfy ?? 0.26), -1], cup: [0, 0, -0.06, -0.12],
    gripC: -0.02,
    finger: [0, 1, 2, 3].map((k) => (p) => wrapPts(p.y, oL(p.y), -1, +(H.lsl ?? -0.15))),
    thumb: [[-0.0330, -0.0360, -0.0300], [-0.0285, -0.0320, -0.0600], [-0.0270, -0.0315, -0.0900], [-0.0265, -0.0315, -0.1200]], thumbUp: [-0.5, 1, 0],
  }, skin);
  // Bake each posed hand into a plain mesh (the pose never changes), then press it against the pistol: any skin that is inside it is moved
  // back out to its surface along the skin's own normal, a hair clear, the way a palm flattens on a grip. Nothing is left inside.
  const solid = pistolSolid();
  const bake = (H) => { let sk; H.root.traverse((o) => { if (o.isSkinnedMesh) sk = o; }); sk.skeleton.update(); sk.updateMatrixWorld(true);
    const g0 = sk.geometry, n = g0.attributes.position.count, pos = new Float32Array(n * 3), v = new V3();
    for (let i = 0; i < n; i++) { sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (g0.index) g.setIndex(g0.index.clone());
    if (g0.attributes.uv) g.setAttribute('uv', g0.attributes.uv.clone()); g.computeVertexNormals();
    H.pressed = 0; for (let k = 0; k < 6; k++) { const mv = pressOut(g, solid); H.pressed += mv.length; g.computeVertexNormals(); if (!mv.length) break; if (k < 4) { relax(g, mv, 3); g.computeVertexNormals(); } } return new THREE.Mesh(g, skin); };
  const meshR = bake(R), meshL = bake(L); R.mesh = meshR; L.mesh = meshL;
  const gR = new THREE.Group(), gL = new THREE.Group(); group.add(gR, gL); gR.add(meshR); gL.add(meshL);   // (the left hand leaves the gun to reload)
  // No arms: just the two hands on the gun, kept close to it. Each fades out at its own wrist (dithered alpha, so nothing to sort), so
  // no stump and no sleeve shows where the hand ends.
  const fadeSkin = (w) => {
    const m = skin.clone(); m.alphaHash = true;
    const W = w.p.clone(), B = new V3(0, 0, 1).applyQuaternion(w.q).normalize();   // the wrist, and the way back from it (away from the fingers)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uW = { value: W }; sh.uniforms.uB = { value: B };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP; uniform vec3 uW, uB;')
        .replace('#include <alphahash_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(-0.014, 0.01, dot(vGP - uW, uB));\n#include <alphahash_fragment>');
    };
    m.customProgramCacheKey = () => 'hand-wrist-fade'; return m;
  };
  meshR.material = fadeSkin(R.want.wrist); meshL.material = fadeSkin(L.want.wrist);
  return { group, gR, gL, right: R, left: L, skin };
}

/* ---------------- the hand in the pod (the wake-up) ---------------- */
// The same realistic hand, for the opening: in the frame the old hands used (fingers along -Z from z = -0.094, the back of the hand +Y,
// the thumb to -X, the forearm along +Z), so the wake-up's keyframes, its plug and its effects work on it unchanged. curl(c, spread)
// bends every finger from open (0) to a fist (1), the thumb a little less, as before. A left hand is this one mirrored by its parent.
// mat: the material to wear (the tower's own skin shading, which must do skinning).
export function makeIntroHand(gltf, mat, withArm = true) {
  const root = gltf.scene, J = {}; let sk = null;
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isBone) J[o.name] = o; if (o.isSkinnedMesh) { sk = o; o.material = mat; o.frustumCulled = false; } });
  // rest -> hand frame: rest x -> +Y (back of hand), rest y -> +Z (rest fingers point -y, so they now point -Z), rest z -> +X (rest thumb at -z: now -X)
  const R = new THREE.Matrix4().makeBasis(new V3(0, 1, 0), new V3(0, 0, 1), new V3(1, 0, 0));
  const restM = (n) => J[n].matrixWorld.clone();
  const mcp = new V3().setFromMatrixPosition(restM('middle-finger-phalanx-proximal')).applyMatrix4(R);
  const M = R.clone().premultiply(new THREE.Matrix4().makeTranslation(-mcp.x, -mcp.y, -0.094 - mcp.z));
  const open = {}; for (const n in J) { const m = restM(n).premultiply(M); const p = new V3(), q = new THREE.Quaternion(), s = new V3(); m.decompose(p, q, s); open[n] = { p, q }; }
  const holder = new THREE.Group(); holder.add(root);
  if (withArm) holder.add(new THREE.Mesh(forearm(), mat));   // (from the wrist back along +Z; the wake-up draws its own, to an elbow out of sight)
  const inv = new THREE.Matrix4(), mm = new THREE.Matrix4(), one = new V3(1, 1, 1), X = new V3(1, 0, 0), Y = new V3(0, 1, 0);
  const chains = FINGERS.map((f) => [f + '-phalanx-proximal', f + '-phalanx-intermediate', f + '-phalanx-distal', f + '-tip']);
  const thumb = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
  // (each bone's parent, in the hand's own space, taken now while the hand is still at the origin: later it rides on the camera)
  const parentInv = {}; for (const n in J) parentInv[n] = J[n].parent.matrixWorld.clone().invert();
  const set = (n, p, q) => { const b = J[n]; mm.compose(p, q, one).premultiply(parentInv[n]); mm.decompose(b.position, b.quaternion, b.scale); };
  function bend(chain, angs, axisFn, spreadQ) {
    let acc = new THREE.Quaternion(); if (spreadQ) acc.copy(spreadQ);
    let pPrev = open[chain[0]].p.clone();
    for (let j = 0; j < chain.length; j++) {
      const n = chain[j];
      if (j > 0) { const v = open[n].p.clone().sub(open[chain[j - 1]].p).applyQuaternion(acc); pPrev = pPrev.add(v); }
      if (j < angs.length) acc = new THREE.Quaternion().setFromAxisAngle(axisFn(n), angs[j]).multiply(acc);
      set(n, pPrev.clone(), acc.clone().multiply(open[n].q));
    }
  }
  // the palm and metacarpals stay as they are (open); the fingers and thumb bend
  for (const n of ['wrist', 'thumb-metacarpal'].concat(FINGERS.map((f) => f + '-metacarpal'))) set(n, open[n].p, open[n].q);
  const thumbAxis = (() => { const a = open['thumb-phalanx-proximal'].p.clone().sub(open['thumb-metacarpal'].p); return a.cross(Y).normalize(); })();
  function curl(c, spread) {
    for (let k = 0; k < 4; k++) bend(chains[k], [-c * 1.15, -c * 1.4, -c * 0.85], () => X, new THREE.Quaternion().setFromAxisAngle(Y, (k - 1.5) * 0.035 * (spread || 0)));
    bend(thumb, [0, -c * 0.6, -c * 0.9], () => thumbAxis);
    root.updateMatrixWorld(true);
  }
  curl(0, 0);
  return { holder, curl, sk };
}
// a forearm from the wrist (at the origin) back along +Z, a little wider toward the elbow
export function forearm() { return limb([[0, 0.002, -0.012], [0, 0.0, 0.04], [0, -0.004, 0.16], [0, -0.008, 0.34]], [0.0235, 0.026, 0.030, 0.034], [0, 1, 0], 0.22, 20); }
