// Moon Station, exploring (js/moonstation.js calls initExplore once, and asks it things every frame).
// The station hall stays as it was; this adds the way on, all of it to your own size, all first person:
//  1. The watchman's hut. Halfway along the hall, at the foot of the cliff on your left, a crack of warm light no taller than you.
//     Through it, a short passage in the rock and a small room: a bed, a desk with a green CRT (the orbit of RELAY 0417, and a line
//     that says it is broadcasting), a photo of the playroom pool taped over the bed, and a steel locker. In the locker: the EVA helmet
//     (carried thing 'helmet', js/equip.js; save key evaHelmet). Once taken it is worn: a visor frame round the view, breathing outside.
//  2. The light wall. Across the open end of the hall, where the floor meets the white platform, a thin sheet of light. Without the
//     helmet you cannot go through it: frost creeps over the view as you come near, and it pushes you back (the car too). With it you
//     walk out, and outside the gravity is the Moon's: you jump high and come down slowly.
//  3. The gantry. At the far left end of the platform, past the cliff, look down: a maintenance gantry hangs under the platform's end,
//     out over the Moon. A ladder goes down to it, frozen solid; the way down is the grapple launcher (js/grapple.js, which needs the
//     scene to call SCF_PULL: done here, from the walking code). Fall off and you come back where you last stood, nothing worse.
//  4. The pod. At the gantry's outer end, on a launch rail pointing out into space, a one-seat transfer pod. E boards it: this calls
//     window.__moon.pod.start({ pos, dir, group }) (the piloted flight, js/podflight.js) and sends the window event 'scf:moonpod'
//     ({ detail: { pos, dir, group } }) either way. window.__moon.mx = { pod: { pos, dir, group }, hasHelmet() } for other modules.
// Hooks used by moonstation.js: grav(pos), ground(pos), clamp(pos), pull(dt), e(), frame(dt), and window.__mxWall(pos, m) from walkClamp.
// Test: moonstation.html?hut (start at the crack), ?gantry (start at the platform's far end with helmet and grapple), ?podend (on the gantry).
export function initExplore(C) {
  const { THREE, scene, camera, P, CAR, SAVE, EYE, GRAV, XL, ZE, PZ1, XLP, cliffOut, cliffFace, walkClamp } = C;
  const V3 = THREE.Vector3;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const Q = new URLSearchParams(location.search);
  const LOWG = 1.62;   // the Moon's gravity, outside the light wall
  const hasHelmet = () => !!SAVE.get('evaHelmet');
  const podActive = () => !!(window.__moon && window.__moon.pod && window.__moon.pod.active);

  /* ---------- small helpers ---------- */
  function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
      L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
  }
  const fbm = (x, y, z) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
  function canvasTex(w, h, draw, rep) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    t.userData = { cv, g }; return t;
  }
  function speckle(g, w, h, base, n, spread, seed) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let k = 0; k < n; k++) { const v = Math.floor((r() - 0.5) * spread); g.fillStyle = 'rgba(' + (v > 0 ? '255,255,255,' : '0,0,0,') + (Math.abs(v) / 255).toFixed(3) + ')'; const sz = 1 + r() * 3; g.fillRect(r() * w, r() * h, sz, sz); }
  }
  const rockTex = canvasTex(256, 256, (g, w, h) => {
    speckle(g, w, h, '#6d6862', 9000, 120, 7);
    for (let k = 0; k < 26; k++) { g.strokeStyle = 'rgba(20,18,16,' + (0.18 + Math.random() * 0.25) + ')'; g.lineWidth = 0.6 + Math.random(); g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let q = 0; q < 6; q++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  }, [1, 1]);
  const ROCK = new THREE.MeshStandardMaterial({ map: rockTex, color: 0xa39a90, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const FLOORM = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w, h) => {
    speckle(g, w, h, '#57534d', 7000, 70, 11);
    g.strokeStyle = 'rgba(25,22,20,.55)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.strokeStyle = 'rgba(25,22,20,.35)'; g.lineWidth = 1; for (let y = 0; y <= h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, [2, 2]), roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide });
  const STEEL = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.45, metalness: 0.75 });
  const DARKSTEEL = new THREE.MeshStandardMaterial({ color: 0x3c4044, roughness: 0.6, metalness: 0.6 });
  const PAINT = new THREE.MeshStandardMaterial({ color: 0x5f6f62, roughness: 0.55, metalness: 0.35 });   // the locker's green-grey enamel
  const WOOD = new THREE.MeshStandardMaterial({ color: 0x6a4b33, roughness: 0.7, metalness: 0 });
  const CLOTH = new THREE.MeshStandardMaterial({ color: 0x5a6070, roughness: 1, metalness: 0 });
  const SHEET = new THREE.MeshStandardMaterial({ color: 0xd8d4ca, roughness: 1, metalness: 0 });
  const BEIGE = new THREE.MeshStandardMaterial({ color: 0xc9bfa6, roughness: 0.6, metalness: 0.05 });
  const box = (sx, sy, sz, x, y, z) => { const b = new THREE.BoxGeometry(sx, sy, sz); b.translate(x, y, z); return b; };
  // a sheet of rock (w x h, facing +z) with its face pushed in and out, flat along its edges so the pieces meet
  function rockSheet(w, h, amp, seed) {
    const g = new THREE.PlaneGeometry(w, h, Math.max(2, Math.round(w * 6)), Math.max(2, Math.round(h * 6))), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), e = Math.min(1, (w / 2 - Math.abs(x)) / 0.25) * Math.min(1, (h / 2 - Math.abs(y)) / 0.25);
      p.setZ(i, (fbm(x * 1.7 + seed, y * 1.7, seed * 0.37) - 0.5) * 2 * amp * Math.max(0, e));
      uv.setXY(i, (x + w / 2) / 1.6, (y + h / 2) / 1.6);
    }
    g.computeVertexNormals(); return g;
  }
  function boulder(r, seed) {
    const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i), n = v.clone().normalize(), k = 0.7 + 0.6 * fbm(n.x * 2 + seed, n.y * 2, n.z * 2); v.copy(n).multiplyScalar(r * k); p.setXYZ(i, v.x, v.y * 0.8, v.z); }
    g.computeVertexNormals(); return g;
  }
  const mesh = (geo, m, parent) => { const me = new THREE.Mesh(geo, m); (parent || scene).add(me); return me; };

  /* ---------- lights (only the new things use standard materials; the hall's own shaders ignore these) ---------- */
  const sun = new THREE.DirectionalLight(0xfff1e2, 2.4); sun.position.set(-0.45, 0.62, 0.62).multiplyScalar(1000); scene.add(sun);
  const earth = new THREE.DirectionalLight(0x9cbcff, 1.1); earth.position.set(0.079, -0.1186, -0.9898).multiplyScalar(1000); scene.add(earth);
  const hemi = new THREE.HemisphereLight(0x2a3a55, 0x6a6a66, 0.45); scene.add(hemi);
  const LIT = { sun: 2.4, earth: 1.1, hemi: 0.45 };

  /* ================= 1. the watchman's hut ================= */
  const ZH = 600;   // where along the hall (z) the crack is: some 2.4 km in from the door
  // where the rock face actually is here (the cliff is a coarse mesh: ask it, rather than the formula)
  const rc = new THREE.Raycaster(); cliffFace.updateMatrixWorld(true);
  function surfX(y, z) {
    rc.set(new V3(XL + 3000, y, z), new V3(-1, 0, 0)); rc.far = 6000;
    const h = rc.intersectObject(cliffFace, false); return h.length ? h[0].point.x : XL + cliffOut(y, z);
  }
  let x0 = -1e9; for (const y of [0.05, 1.2, 2.5, 3.3]) for (const dz of [-1.4, -0.7, 0, 0.7, 1.4]) x0 = Math.max(x0, surfX(y, ZH + dz));
  const xP = x0 + 0.55;                        // the outer face of the little outcrop the crack is in
  const SW = []; for (let w = -7; w <= 7; w++) SW.push(surfX(1.0, ZH + w));   // the rock face beside it, a metre apart, for walking up to it
  const surfAt = (w) => { const f = clamp(w + 7, 0, 14), i = Math.min(13, Math.floor(f)); return SW[i] + (SW[i + 1] - SW[i]) * (f - i); };
  const uC = (xP - x0) + 3.0, DEPTH = 4.2, uE = uC + DEPTH, RW = 2.2, CH = 2.35, RH = 2.6;   // passage end, room depth and end, half width, heights
  const hut = new THREE.Group(); hut.position.set(xP, 0, ZH); scene.add(hut);
  // in the hut's own frame: u metres in from the outcrop's face (along -x), w across (along +z)
  const at = (u, y, w) => new V3(-u, y, w);
  const place = (g, u, y, w) => { g.translate(-u, y, w); return g; };
  {
    // the passage: floor, roof and two walls, from the outcrop's face to the room
    const fl = new THREE.PlaneGeometry(uC + 0.02, 1.0); fl.rotateX(-Math.PI / 2); place(fl, uC / 2, 0.012, 0); mesh(fl, FLOORM, hut);
    const rf = rockSheet(uC, 1.0, 0.06, 3); rf.rotateX(Math.PI / 2); place(rf, uC / 2, CH, 0); mesh(rf, ROCK, hut);
    for (const s of [-1, 1]) { const g = rockSheet(uC, CH, 0.07, 5 + s); g.rotateY(s > 0 ? Math.PI : 0); place(g, uC / 2, CH / 2, 0.5 * s); mesh(g, ROCK, hut); }
    // the room
    const rfl = new THREE.PlaneGeometry(DEPTH, RW * 2); rfl.rotateX(-Math.PI / 2); place(rfl, uC + DEPTH / 2, 0.012, 0); mesh(rfl, FLOORM, hut);
    const rcl = rockSheet(DEPTH, RW * 2, 0.1, 9); rcl.rotateX(Math.PI / 2); place(rcl, uC + DEPTH / 2, RH, 0); mesh(rcl, ROCK, hut);
    for (const s of [-1, 1]) { const g = rockSheet(DEPTH, RH, 0.1, 12 + s); g.rotateY(s > 0 ? Math.PI : 0); place(g, uC + DEPTH / 2, RH / 2, RW * s); mesh(g, ROCK, hut); }
    const bw = rockSheet(RW * 2, RH, 0.1, 17); bw.rotateY(Math.PI / 2); place(bw, uE, RH / 2, 0); mesh(bw, ROCK, hut);
    for (const s of [-1, 1]) { const g = rockSheet(RW - 0.5, RH, 0.08, 21 + s); g.rotateY(-Math.PI / 2); place(g, uC, RH / 2, s * (0.5 + (RW - 0.5) / 2)); mesh(g, ROCK, hut); }
    const lt = rockSheet(1.0, RH - CH, 0.02, 25); lt.rotateY(-Math.PI / 2); place(lt, uC, (RH + CH) / 2, 0); mesh(lt, ROCK, hut);
    // the outcrop's face, the crack cut in it (a narrow split, wider at the foot), and its sides back into the cliff
    const crack = [[-0.45, 0], [0.45, 0], [0.43, 0.8], [0.37, 1.55], [0.27, 2.08], [0.1, 2.3], [-0.08, 2.24], [-0.27, 1.92], [-0.38, 1.25], [-0.44, 0.6]];
    const face = new THREE.Shape([[-1.45, 0], [1.45, 0], [1.38, 2.6], [0.9, 3.35], [-0.6, 3.45], [-1.4, 2.8]].map(([w, y]) => new THREE.Vector2(-w, y)));
    face.holes.push(new THREE.Path(crack.map(([w, y]) => new THREE.Vector2(-w, y))));
    const fg = new THREE.ShapeGeometry(face); fg.rotateY(Math.PI / 2);
    { const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.6); }
    mesh(fg, ROCK, hut);
    const back = xP - x0 + 1.4;
    for (const s of [-1, 1]) { const g = rockSheet(back, 3.0, 0.12, 31 + s); g.rotateY(s > 0 ? Math.PI : 0); place(g, back / 2, 1.5, 1.42 * s); mesh(g, ROCK, hut); }
    const top = rockSheet(back, 2.9, 0.12, 35); top.rotateX(Math.PI / 2); place(top, back / 2, 3.3, 0); mesh(top, ROCK, hut);
    // rough stones heaped round it, so it reads as broken rock and not a box
    const bs = [[0.1, 0.35, -1.45, 0.55], [0.2, 0.25, 1.5, 0.45], [-0.05, 1.3, -1.5, 0.5], [0.05, 1.5, 1.52, 0.55], [0.1, 2.6, -1.3, 0.6], [0.0, 2.8, 1.25, 0.55], [0.15, 3.4, 0.1, 0.7], [0.1, 3.3, -0.85, 0.5], [-0.2, 0.15, -2.0, 0.4], [-0.25, 0.12, 2.1, 0.35], [-0.6, 0.08, 0.95, 0.2]];
    bs.forEach(([u, y, w, r], k) => { mesh(place(boulder(r, k * 3.1), u, y, w), ROCK, hut); });
    // the hole in the rock face: drawn first, it marks where the crack is on the screen, and the cliff is not drawn there
    const mask = new THREE.ShapeGeometry(new THREE.Shape(crack.map(([w, y]) => new THREE.Vector2(-w, y)))); mask.rotateY(Math.PI / 2); mask.translate(0.012, 0, 0);
    const mm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilZFail: THREE.KeepStencilOp, stencilFail: THREE.KeepStencilOp });
    const mk = mesh(mask, mm, hut); mk.renderOrder = -100; mk.raycast = () => {};
    const cm = cliffFace.material; cm.stencilWrite = true; cm.stencilRef = 1; cm.stencilFunc = THREE.NotEqualStencilFunc; cm.stencilFail = cm.stencilZFail = cm.stencilZPass = THREE.KeepStencilOp; cm.stencilWriteMask = 0; cm.needsUpdate = true;
  }
  // light: a bare bulb in a cage under the roof, and its spill down the passage
  const bulbAt = at(uC + 2.1, RH - 0.32, 0.2);
  const hutLight = new THREE.PointLight(0xffc48a, 9, 0, 2); hutLight.position.copy(bulbAt); hut.add(hutLight);
  const passLight = new THREE.PointLight(0xffb070, 2.2, 0, 2); passLight.position.copy(at(uC - 0.6, 2.0, 0)); hut.add(passLight);
  {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 2) })); bulb.position.copy(bulbAt); hut.add(bulb);
    const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, wireframe: true })); cage.position.copy(bulbAt); hut.add(cage);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5), DARKSTEEL); cord.position.copy(bulbAt).add(new V3(0, 0.17, 0)); hut.add(cord);
  }
  // the bed: a steel frame, a thin mattress, a grey blanket thrown back, a pillow
  {
    const u0 = uC + 0.55, u1 = uC + 2.55, w0 = RW - 0.95, w1 = RW - 0.05, mu = (u0 + u1) / 2, mw = (w0 + w1) / 2;
    const fr = []; for (const uu of [u0 + 0.03, u1 - 0.03]) for (const ww of [w0 + 0.03, w1 - 0.03]) fr.push(place(box(0.04, 0.42, 0.04, 0, 0.21, 0), uu, 0, ww));
    fr.push(place(box(u1 - u0, 0.05, 0.04, 0, 0.36, 0), mu, 0, w0 + 0.03), place(box(u1 - u0, 0.05, 0.04, 0, 0.36, 0), mu, 0, w1 - 0.03));
    fr.push(place(box(0.04, 0.3, w1 - w0, 0, 0.55, 0), u1 - 0.03, 0, mw));   // headboard bar
    mesh(mergeAll(fr), DARKSTEEL, hut);
    mesh(place(new THREE.BoxGeometry(u1 - u0 - 0.06, 0.14, w1 - w0 - 0.06), mu, 0.45, mw), SHEET, hut);
    const bl = new THREE.BoxGeometry(1.25, 0.04, w1 - w0 - 0.02, 8, 1, 4); { const p = bl.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.03 * Math.sin(p.getX(i) * 7) * Math.cos(p.getZ(i) * 5)); } bl.computeVertexNormals();
    mesh(place(bl, u0 + 0.68, 0.54, mw), CLOTH, hut);
    mesh(place(new THREE.BoxGeometry(0.34, 0.1, 0.55, 3, 2, 3), u1 - 0.24, 0.57, mw), SHEET, hut);
  }
  function mergeAll(arr) { const pos = [], nor = [], idx = []; let off = 0; for (const g0 of arr) { const g = g0.index ? g0 : g0; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } const ix = g.index ? g.index.array : [...Array(p.count).keys()]; for (const k of ix) idx.push(k + off); off += p.count; } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setIndex(idx); return m; }
  // the photo over the bed: the playroom's pool (your own memory, used to furnish this place), a print taped to the rock
  {
    const ph = canvasTex(200, 240, (g, w, h) => {
      g.fillStyle = '#efeadd'; g.fillRect(0, 0, w, h);
      const x0p = 12, y0p = 12, pw = w - 24, phh = 176;
      const sky = g.createLinearGradient(0, y0p, 0, y0p + phh); sky.addColorStop(0, '#e9e2c9'); sky.addColorStop(0.45, '#d7d3c2'); sky.addColorStop(0.46, '#9fd3dc'); sky.addColorStop(1, '#3d8fb3'); g.fillStyle = sky; g.fillRect(x0p, y0p, pw, phh);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; for (let x = x0p; x < x0p + pw; x += 11) { g.beginPath(); g.moveTo(x, y0p); g.lineTo(x, y0p + phh * 0.45); g.stroke(); } for (let y = y0p; y < y0p + phh * 0.45; y += 11) { g.beginPath(); g.moveTo(x0p, y); g.lineTo(x0p + pw, y); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 40; k++) { const x = x0p + Math.random() * pw, y = y0p + phh * 0.5 + Math.random() * phh * 0.48; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 3, x + 12, y + 1); g.stroke(); }
      g.strokeStyle = '#c8ccd0'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0p + pw * 0.72, y0p + phh * 0.3); g.lineTo(x0p + pw * 0.72, y0p + phh * 0.62); g.moveTo(x0p + pw * 0.8, y0p + phh * 0.3); g.lineTo(x0p + pw * 0.8, y0p + phh * 0.62); g.stroke();
      g.fillStyle = '#e8463c'; g.beginPath(); g.arc(x0p + pw * 0.3, y0p + phh * 0.6, 5, 0, 7); g.fill(); g.fillStyle = '#f2c84b'; g.beginPath(); g.arc(x0p + pw * 0.4, y0p + phh * 0.66, 4, 0, 7); g.fill();
      g.fillStyle = 'rgba(160,120,60,.18)'; g.fillRect(x0p, y0p, pw, phh);   // faded
      g.fillStyle = 'rgba(60,50,40,.7)'; g.font = 'italic 13px Georgia, serif'; g.fillText('pool, before', 26, 220);
    });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.24), new THREE.MeshStandardMaterial({ map: ph, roughness: 0.7 }));
    pm.position.copy(at(uC + 1.7, 1.12, RW - 0.13)); pm.rotation.set(0, Math.PI, 0.05); hut.add(pm);
    const tape = new THREE.MeshStandardMaterial({ color: 0xe8e0c0, roughness: 0.8, transparent: true, opacity: 0.7 });
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.02), tape); t.position.copy(at(uC + 1.7 - s * 0.07, 1.235, RW - 0.135)); t.rotation.set(0, Math.PI, s * 0.4); hut.add(t); }
  }
  // the desk at the back, with the CRT on it
  const CRT = { tex: null, t: 0 };
  {
    const du = uE - 0.33, dw = -0.35;
    const parts = [place(box(0.62, 0.04, 1.3, 0, 0.74, 0), du, 0, dw)];
    for (const a of [-0.27, 0.27]) for (const b of [-0.6, 0.6]) parts.push(place(box(0.04, 0.72, 0.04, 0, 0.36, 0), du + a, 0, dw + b));
    mesh(mergeAll(parts), WOOD, hut);
    // the set: a beige box with a deep back, the screen in a dark bezel, two knobs
    const cu = du + 0.02, cw = dw + 0.15;
    mesh(place(box(0.38, 0.34, 0.42, 0, 0.76 + 0.17, 0), cu + 0.03, 0, cw), BEIGE, hut);
    mesh(place(box(0.2, 0.26, 0.3, 0, 0.76 + 0.15, 0), cu + 0.24, 0, cw), BEIGE, hut);
    mesh(place(box(0.01, 0.27, 0.34, 0, 0.76 + 0.18, 0), cu - 0.165, 0, cw), new THREE.MeshStandardMaterial({ color: 0x1a1a18, roughness: 0.5 }), hut);
    CRT.tex = canvasTex(320, 240, () => {});
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.225), new THREE.MeshBasicMaterial({ map: CRT.tex, color: new THREE.Color(1.6, 1.6, 1.6) }));
    scr.position.copy(at(cu - 0.172, 0.76 + 0.185, cw - 0.015)); scr.rotation.y = Math.PI / 2; hut.add(scr);
    for (const k of [0, 1]) { const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), DARKSTEEL); kn.rotation.z = Math.PI / 2; kn.position.copy(at(cu - 0.17, 0.82 + k * 0.05, cw + 0.15)); hut.add(kn); }
    const scrLight = new THREE.PointLight(0x58ff9a, 0.5, 0, 2); scrLight.position.copy(at(cu - 0.5, 0.95, cw)); hut.add(scrLight);
    // a stool, a mug, a flask
    mesh(mergeAll([place(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16), du - 0.65, 0.46, dw - 0.1), place(new THREE.CylinderGeometry(0.02, 0.025, 0.44, 6), du - 0.65, 0.22, dw - 0.1)]), DARKSTEEL, hut);
    mesh(place(new THREE.CylinderGeometry(0.035, 0.032, 0.09, 14), du - 0.05, 0.805, dw - 0.45), new THREE.MeshStandardMaterial({ color: 0xb8442f, roughness: 0.5 }), hut);
    mesh(place(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 14), du + 0.1, 0.89, dw - 0.55), STEEL, hut);
  }
  function drawCRT(t) {
    const { g } = CRT.tex.userData, w = 320, h = 240;
    g.fillStyle = '#021006'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2bd46a'; g.fillStyle = '#2bd46a'; g.lineWidth = 1.5; g.font = '12px "Lucida Console", Consolas, monospace';
    g.fillText('LUNAR WATCH  //  ORBIT TRACK', 12, 18);
    const cx = 120, cy = 128; g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.35; for (let k = -2; k <= 2; k++) { g.beginPath(); g.ellipse(cx, cy, 34, Math.abs(k) * 8 + 1, 0, 0, Math.PI * 2); g.stroke(); } g.globalAlpha = 1;
    g.setLineDash([3, 4]); g.beginPath(); g.ellipse(cx, cy, 92, 46, -0.35, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    const a = t * 0.25, sx = cx + Math.cos(a) * 92 * Math.cos(-0.35) - Math.sin(a) * 46 * Math.sin(-0.35), sy = cy + Math.cos(a) * 92 * Math.sin(-0.35) + Math.sin(a) * 46 * Math.cos(-0.35);
    if (Math.sin(t * 6) > -0.3) { g.fillRect(sx - 3, sy - 3, 6, 6); g.beginPath(); g.arc(sx, sy, 8 + 4 * ((t * 1.5) % 1), 0, Math.PI * 2); g.stroke(); }
    g.fillText('RELAY 0417', sx + 10, sy - 6);
    g.fillText('STATION', cx - 26, cy + 52);
    g.fillText('ALT 412 KM', 222, 60); g.fillText('PERIOD 92 MIN', 222, 76); g.fillText('SIGNAL  ' + (Math.sin(t * 2) > 0 ? '|||||' : '||||'), 222, 92);
    g.fillText('RELAY 0417 - BROADCASTING' + (Math.floor(t * 2) % 2 ? '_' : ''), 12, 226);
    g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    CRT.tex.needsUpdate = true;
  }
  drawCRT(0);
  // the locker: green-grey steel, a shelf, the door hinged on the passage side; the helmet on the shelf
  const LOCK = { open: false, a: 0, door: null, helmet: null };
  const LK = { u0: uC + 0.75, u1: uC + 1.4, w0: -RW + 0.02, w1: -RW + 0.58, h: 1.9 };
  {
    const mu = (LK.u0 + LK.u1) / 2, mw = (LK.w0 + LK.w1) / 2, du = LK.u1 - LK.u0, dw = LK.w1 - LK.w0;
    mesh(mergeAll([place(box(du, LK.h, 0.02, 0, LK.h / 2, 0), mu, 0, LK.w0 + 0.01), place(box(0.02, LK.h, dw, 0, LK.h / 2, 0), LK.u0 + 0.01, 0, mw), place(box(0.02, LK.h, dw, 0, LK.h / 2, 0), LK.u1 - 0.01, 0, mw),
      place(box(du, 0.02, dw, 0, LK.h - 0.01, 0), mu, 0, mw), place(box(du, 0.06, dw, 0, 0.03, 0), mu, 0, mw), place(box(du - 0.04, 0.015, dw - 0.03, 0, 1.18, 0), mu, 0, mw - 0.01)]), PAINT, hut);
    const door = new THREE.Group(); door.position.copy(at(LK.u0, 0, LK.w1)); hut.add(door);
    const dg = box(du, LK.h - 0.02, 0.02, 0, 0, 0); dg.translate(-du / 2, LK.h / 2, 0.01); door.add(new THREE.Mesh(dg, PAINT));
    for (let k = 0; k < 4; k++) { const s = box(du * 0.6, 0.012, 0.004, 0, 0, 0); s.translate(-du / 2, LK.h - 0.22 - k * 0.03, 0.022); door.add(new THREE.Mesh(s, DARKSTEEL)); }   // the vent slots
    const hd = box(0.02, 0.14, 0.03, 0, 0, 0); hd.translate(-du + 0.06, 1.05, 0.035); door.add(new THREE.Mesh(hd, STEEL));
    const label = canvasTex(128, 48, (g, w, h) => { g.fillStyle = '#e9e4d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a2a'; g.font = 'bold 18px Consolas, monospace'; g.fillText('EVA  01', 18, 31); });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.045), new THREE.MeshStandardMaterial({ map: label, roughness: 0.8 })); lb.position.set(-du / 2, 1.5, 0.022); door.add(lb);
    LOCK.door = door;
    // the helmet: a white shell, a gold visor, the neck ring
    const hm = new THREE.Group(); hm.position.copy(at(mu, 1.36, mw)); hut.add(hm);
    const shell = new THREE.SphereGeometry(0.16, 28, 20); shell.scale(1, 1.05, 1.08);
    hm.add(new THREE.Mesh(shell, new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.35, metalness: 0.05 })));
    const vis = new THREE.SphereGeometry(0.163, 28, 16, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.3, Math.PI * 0.32); vis.scale(1, 1.05, 1.08);
    const vm = new THREE.Mesh(vis, new THREE.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.12, metalness: 1, envMapIntensity: 1 })); vm.rotation.y = Math.PI / 2; hm.add(vm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 10, 28), STEEL); ring.rotation.x = Math.PI / 2; ring.position.y = -0.16; hm.add(ring);
    hm.rotation.y = 0.3; LOCK.helmet = hm;
  }
  if (hasHelmet()) { LOCK.open = true; LOCK.a = 1; LOCK.helmet.visible = false; }
  // what stands in the room, for walking (u0, u1, w0, w1), and the shape of the rooms
  const OBST = [[uC + 0.55, uC + 2.55, RW - 0.95, RW], [uE - 0.66, uE, -1.0, 0.3], [LK.u0, LK.u1, -RW, LK.w1]];
  const PR = 0.25;   // you, as a post this thick
  function hutOK(u, w) {
    const r1 = u >= -0.6 && u <= uC + 0.3 && Math.abs(w) <= 0.5 - PR;
    const r2 = u >= uC + PR && u <= uE - PR && Math.abs(w) <= RW - PR;
    if (!r1 && !r2) return false;
    for (const o of OBST) if (u > o[0] - PR && u < o[1] + PR && w > o[2] - PR && w < o[3] + PR) return false;
    return true;
  }
  // the warm point on the cliff that you can see from far off, and its glow on the floor in front
  {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([xP + 0.25, 1.3, ZH], 3));
    const pt = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(3.2, 2.0, 1.1), size: 3.2, sizeAttenuation: false, transparent: true, depthWrite: false })); pt.frustumCulled = false; scene.add(pt);
    const glow = canvasTex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,190,120,0.9)'); gr.addColorStop(0.35, 'rgba(255,160,90,0.3)'); gr.addColorStop(1, 'rgba(255,140,80,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    gp.rotation.x = -Math.PI / 2; gp.position.set(xP + 1.6, 0.02, ZH); gp.raycast = () => {}; scene.add(gp);
  }

  /* ================= 2. the light wall ================= */
  const lwMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uNear: { value: 0 }, uPass: { value: 0 } },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
uniform float uTime, uNear, uPass; varying vec3 vW;
float h1(float x){ return fract(sin(x * 91.3) * 43758.5); }
void main(){
  #include <logdepthbuf_fragment>
  float y = vW.y, x = vW.x;
  float col = floor(x / 0.6), sh = 0.55 + 0.45 * sin(x * 0.9 + uTime * 0.7 + h1(col) * 6.0) * sin(y * 0.35 - uTime * 1.6 + h1(col + 3.0) * 6.0);
  float base = exp(-y / 18.0) * 0.6 + exp(-y / 2.5) * 0.5;
  float a = (0.10 + 0.9 * uNear) * base * sh + uPass * exp(-y / 6.0) * 0.8;
  gl_FragColor = vec4(vec3(0.75, 0.86, 1.0) * a, 1.0);
}`,
  });
  {
    const xa = XL - 100, xb = C.XR + 400;   // across the whole open end (the cliff and frames cover the ends)
    const g = new THREE.PlaneGeometry(xb - xa, 160, 1, 1); g.translate((xa + xb) / 2, 80, ZE); const lw = mesh(g, lwMat); lw.raycast = () => {}; lw.frustumCulled = false; lw.renderOrder = 5;
  }
  const LW = { frost: 0, bumpT: 0, passT: 0, sideIn: P.pos.z > ZE };
  // called from walkClamp (the car and you): without the helmet, the light wall is a wall
  window.__mxWall = (pos, m) => {
    if (hasHelmet() || pos.y < -4) return;
    const lim = ZE + 0.6 + (m || 0);
    if (pos.z < lim && pos.z > ZE - 40) { pos.z = lim; LW.bumpT = performance.now(); }
  };

  /* ================= 3. the gantry, the frozen ladder ================= */
  const ZG = (ZE + PZ1) / 2, DY = -30, DX0 = XLP + 5.6, DX1 = XLP - 32.2, DHW = 1.25;   // its line (z), deck top, how far it runs (x), half width
  {
    const grate = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#2b2e30'; g.fillRect(0, 0, w, h); g.fillStyle = '#5d6266'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 4, h); for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 3); }, [32, 2.5]);
    const DECK = new THREE.MeshStandardMaterial({ map: grate, color: 0xbfc4c8, roughness: 0.55, metalness: 0.7 });
    const L = DX0 - DX1, mx = (DX0 + DX1) / 2;
    mesh(box(L, 0.1, DHW * 2, mx, DY - 0.05, ZG), DECK);
    const fr = [];
    for (const s of [-1, 1]) {
      fr.push(box(L, 0.45, 0.14, mx, DY - 0.33, ZG + s * (DHW - 0.07)));                       // the side girders
      fr.push(box(L, 0.05, 0.05, mx, DY + 1.08, ZG + s * (DHW - 0.04)), box(L, 0.04, 0.04, mx, DY + 0.55, ZG + s * (DHW - 0.04)));   // hand rail, knee rail
      for (let x = DX1; x <= DX0 + 0.01; x += 2) fr.push(box(0.05, 1.1, 0.05, x, DY + 0.55, ZG + s * (DHW - 0.04)));
      for (let x = DX1; x < DX0 - 1; x += 2) { const d = new THREE.BoxGeometry(2.3, 0.05, 0.05); d.rotateZ(Math.atan2(0.4, 2)); d.translate(x + 1, DY - 0.33, ZG + s * (DHW - 0.07)); fr.push(d); }
    }
    for (let x = DX1; x <= DX0; x += 2) fr.push(box(0.1, 0.1, DHW * 2, x, DY - 0.5, ZG));
    // hangers up into the slab over its inner end, and stays from the platform's edge out to the far end
    for (const x of [XLP + 1.5, XLP + 4.8]) for (const s of [-1, 1]) fr.push(box(0.12, 6.2, 0.12, x, DY + 3.0, ZG + s * (DHW - 0.07)));
    mesh(mergeAll(fr), STEEL);
    for (const s of [-1, 1]) {
      const a = new V3(XLP + 0.1, -23.5, ZG + s * 1.6), b = new V3(DX1 + 1, DY + 1.1, ZG + s * (DHW - 0.04)), len = a.distanceTo(b);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), DARKSTEEL); c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); scene.add(c);
    }
    // hazard stripes at the outer end, and lamps along the edges so it reads in the dark from up on the platform
    const haz = canvasTex(128, 32, (g, w, h) => { g.fillStyle = '#e7b416'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; for (let x = -32; x < w + 32; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); } }, [1, 1]);
    const hz = new THREE.Mesh(new THREE.PlaneGeometry(0.6, DHW * 2), new THREE.MeshStandardMaterial({ map: haz, roughness: 0.6 })); hz.rotation.x = -Math.PI / 2; hz.rotation.z = Math.PI / 2; hz.position.set(DX1 + 0.4, DY + 0.006, ZG); scene.add(hz);
    const lp = []; for (let x = DX1 + 1; x < DX0; x += 4) for (const s of [-1, 1]) lp.push(x, DY + 0.08, ZG + s * (DHW - 0.15));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    const lps = new THREE.Points(lg, new THREE.PointsMaterial({ color: new THREE.Color(2.6, 1.8, 0.9), size: 2.4, sizeAttenuation: false, transparent: true, depthWrite: false })); lps.frustumCulled = false; scene.add(lps);
    // the ladder, down the end of the slab to the deck, cased in ice, icicles hanging off its rungs
    const LZ = ZG + 0.7, lx = XLP - 0.22, lad = [];
    for (const s of [-1, 1]) { lad.push(box(0.05, -DY + 1.1, 0.05, lx, (DY + 1.1) / 2, LZ + s * 0.22)); lad.push(box(0.05, 0.05, 1.2, lx + 0.5, 1.1, LZ + s * 0.22)); lad.push(box(0.6, 0.05, 0.05, lx + 0.25, 1.1, LZ + s * 0.22)); }
    for (let y = DY + 0.3; y < 0; y += 0.3) lad.push(box(0.04, 0.04, 0.44, lx, y, LZ));
    mesh(mergeAll(lad), STEEL);
    const ICE = new THREE.MeshStandardMaterial({ color: 0xd4ecff, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.55, emissive: 0x16222c });
    const ice = [box(0.2, -DY + 1.2, 0.62, lx, (DY + 1.2) / 2, LZ)];
    for (let k = 0; k < 60; k++) { const c = new THREE.ConeGeometry(0.02 + Math.random() * 0.03, 0.1 + Math.random() * 0.35, 5); c.rotateX(Math.PI); c.translate(lx + (Math.random() - 0.5) * 0.12, DY + 0.5 + Math.random() * 29, LZ + (Math.random() - 0.5) * 0.5); ice.push(c); }
    const im = mesh(mergeAll(ice), ICE); im.raycast = () => {};
  }

  /* ================= 4. the launch rail and the pod ================= */
  const POD = { pos: new V3(DX1 - 3.4, DY + 1.15, ZG), dir: new V3(-1, 0.12, 0).normalize(), group: new THREE.Group(), lamp: null };
  {
    const g = POD.group; g.position.copy(POD.pos); g.rotation.z = -Math.atan2(POD.dir.y, -POD.dir.x); scene.add(g);
    const WHITE = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.35, metalness: 0.15 });
    const ORANGE = new THREE.MeshStandardMaterial({ color: 0xd8641e, roughness: 0.5, metalness: 0.1 });
    const body = new THREE.CapsuleGeometry(0.95, 1.6, 10, 28); body.rotateZ(Math.PI / 2); g.add(new THREE.Mesh(body, WHITE));
    const band = new THREE.CylinderGeometry(0.965, 0.965, 0.22, 32, 1, true); band.rotateZ(Math.PI / 2); band.translate(0.25, 0, 0); g.add(new THREE.Mesh(band, ORANGE));
    // the round window in its nose, looking out along the rail
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshStandardMaterial({ color: 0x0b1420, roughness: 0.05, metalness: 0.9 })); win.position.set(-1.72, 0, 0); win.rotation.y = -Math.PI / 2; g.add(win);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 8, 32), STEEL); rim.position.set(-1.71, 0, 0); rim.rotation.y = Math.PI / 2; g.add(rim);
    // the open hatch in its back end, dark inside but for the seat and a dim panel; the hatch swung up over it
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 28), new THREE.MeshBasicMaterial({ color: 0x050607 })); hole.position.set(1.745, -0.05, 0); hole.rotation.y = Math.PI / 2; g.add(hole);
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 28), WHITE); hatch.rotation.z = Math.PI / 2; hatch.position.set(1.95, 0.75, 0); hatch.rotation.z = Math.PI / 2 - 1.25; g.add(hatch);   // swung up
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.55), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.9 })); seat.position.set(0.9, -0.25, 0); g.add(seat);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.9, 0.5) })); panel.position.set(1.0, 0.25, 0); panel.rotation.y = Math.PI / 2; g.add(panel);
    POD.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3, 0.8) })); POD.lamp.position.set(1.5, 0.85, 0.35); g.add(POD.lamp);
    // the cradle it sits in, the rail running out from under it into space, rings of field coils along the rail
    const rail = new THREE.Group(); rail.position.copy(POD.pos); rail.rotation.z = g.rotation.z; scene.add(rail);
    const rp = [box(3.2, 0.5, 2.6, 0.6, -1.15, 0)];
    for (const s of [-1, 1]) { rp.push(box(170, 0.22, 0.18, -83, -1.05, s * 0.7)); rp.push(box(0.4, 1.0, 0.18, 1.2, -0.75, s * 0.7), box(0.4, 1.0, 0.18, -0.6, -0.75, s * 0.7)); }
    rp.push(box(170, 0.5, 0.5, -83, -1.6, 0));
    for (let x = -4; x > -168; x -= 6) { const d = new THREE.BoxGeometry(0.08, 0.9, 0.08); d.translate(x, -1.35, 0); rp.push(d); }
    rail.add(new THREE.Mesh(mergeAll(rp), DARKSTEEL));
    const coilM = new THREE.MeshStandardMaterial({ color: 0x1a2a3a, emissive: new THREE.Color(0.25, 0.6, 1.4), roughness: 0.4, metalness: 0.6 });
    const coils = []; for (let x = -3; x > -168; x -= 8) { const t = new THREE.TorusGeometry(1.45, 0.07, 8, 32); t.rotateY(Math.PI / 2); t.translate(x, -0.1, 0); coils.push(t); }
    rail.add(new THREE.Mesh(mergeAll(coils), coilM));
    // a sign on the cradle
    const sg = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#d9d6cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d1d1d'; c.font = 'bold 26px Consolas, monospace'; c.fillText('RELAY 0417', 14, 30); c.font = '16px Consolas, monospace'; c.fillText('TRANSFER POD  /  RAIL 2', 14, 52); });
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.7 })); sm.position.set(2.21, -1.15, 0); sm.rotation.y = Math.PI / 2; rail.add(sm);
  }

  /* ---------- on-screen bits: the visor, the frost, the fade ---------- */
  const st = document.createElement('style');
  st.textContent = '#mxhelm{position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity 1.2s;'
    + 'background:radial-gradient(ellipse 74% 66% at 50% 50%,rgba(0,0,0,0) 64%,rgba(6,8,12,.5) 82%,rgba(3,4,6,.95) 100%)}'
    + '#mxhelm:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 40% 22% at 28% 12%,rgba(200,220,255,.09),transparent 70%),radial-gradient(ellipse 30% 10% at 70% 90%,rgba(255,220,160,.05),transparent 70%)}'
    + '#mxhelm:after{content:"";position:absolute;left:4%;right:4%;top:5%;bottom:5%;border-radius:50%/46%;box-shadow:inset 0 0 0 2px rgba(220,230,255,.06),inset 0 0 60px rgba(150,170,200,.05)}'
    + '#mxfrost{position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;background-size:cover;mix-blend-mode:screen}'
    + '#mxfade{position:fixed;inset:0;pointer-events:none;z-index:5;background:#000;opacity:0;transition:opacity .35s}';
  document.head.appendChild(st);
  const helmEl = document.createElement('div'); helmEl.id = 'mxhelm'; document.body.appendChild(helmEl);
  const frostEl = document.createElement('div'); frostEl.id = 'mxfrost'; document.body.appendChild(frostEl);
  const fadeEl = document.createElement('div'); fadeEl.id = 'mxfade'; document.body.appendChild(fadeEl);
  {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(256, 144, 60, 256, 144, 300); gr.addColorStop(0, 'rgba(200,225,255,0)'); gr.addColorStop(0.55, 'rgba(200,225,255,.25)'); gr.addColorStop(1, 'rgba(230,245,255,.85)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    g.strokeStyle = 'rgba(235,248,255,.55)'; g.lineWidth = 0.8;
    for (let k = 0; k < 160; k++) {   // feathers of frost growing in from the edges
      const a = Math.random() * Math.PI * 2, r0 = 200 + Math.random() * 120; let x = 256 + Math.cos(a) * r0 * 1.2, y = 144 + Math.sin(a) * r0 * 0.7, d = a + Math.PI + (Math.random() - 0.5);
      g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 6; q++) { const nx = x + Math.cos(d) * 12, ny = y + Math.sin(d) * 12; g.lineTo(nx, ny); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(d + 0.8) * 6, ny + Math.sin(d + 0.8) * 6); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(d - 0.8) * 6, ny + Math.sin(d - 0.8) * 6); g.moveTo(nx, ny); x = nx; y = ny; d += (Math.random() - 0.5) * 0.5; } g.stroke();
    }
    frostEl.style.backgroundImage = 'url(' + cv.toDataURL() + ')';
  }
  const say = (t, s) => { if (window.Equip) window.Equip.say(t, s || 3); };

  /* ---------- sound: breathing in the helmet, the locker, the light wall ---------- */
  let ac = null, breath = null, nextBreath = 0;
  function audio() {
    try {
      if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
      if (ac.state === 'suspended') ac.resume();
      if (!breath) {
        const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = 0.6;
        const gn = ac.createGain(); gn.gain.value = 0; s.connect(f); f.connect(gn); gn.connect(ac.destination); s.start(); breath = { gn, f };
      }
    } catch (e) { return null; }
    return ac;
  }
  addEventListener('keydown', () => audio(), { once: true }); addEventListener('mousedown', () => audio(), { once: true });
  function blip(kind) {
    const a = audio(); if (!a) return;
    try {
      const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination);
      if (kind === 'locker') { o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.linearRampToValueAtTime(140, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); o.start(t); o.stop(t + 0.62); }
      else if (kind === 'take') { o.type = 'triangle'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.12); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.start(t); o.stop(t + 0.32); }
      else if (kind === 'seal') { o.type = 'sine'; o.frequency.setValueAtTime(160, t); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.start(t); o.stop(t + 0.27); }
      else if (kind === 'wall') { o.type = 'sine'; o.frequency.setValueAtTime(1200, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.4); g.gain.setValueAtTime(0.025, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.start(t); o.stop(t + 0.47); }
      else { o.type = 'square'; o.frequency.value = 70; g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.start(t); o.stop(t + 0.2); }
    } catch (e) { /* sound is optional */ }
  }

  /* ---------- where you are ---------- */
  const outside = (p) => p.z < ZE || p.y < -4;                                  // past the light wall (the platform, the gantry)
  const onDeckXZ = (p) => p.x <= DX0 && p.x >= DX1 - 0.4 && Math.abs(p.z - ZG) <= DHW + 0.05;
  let lastOK = P.pos.clone(), safe = null, deckSeen = false, inHut = false;
  function grav(p) { return outside(p) ? LOWG : GRAV; }
  function ground(p) {
    if (p.y > -4) return 0;
    if (onDeckXZ(p) && p.y >= DY - 0.7) return DY;
    return -Infinity;
  }
  function clampPos(p) {
    if (p.y <= -4) {   // under the platform: the gantry, or nothing
      if (onDeckXZ(p) && p.y < DY + 1.15) { p.z = clamp(p.z, ZG - DHW + 0.3, ZG + DHW - 0.3); p.x = clamp(p.x, DX1 + 0.3, DX0 - 0.3); }
      if (p.x > XLP - 0.3 && p.y > -24 - 1.8 - 0.05 && p.y < -20) p.y = -24 - 1.85;   // your head on the slab's underside
      inHut = false; return;
    }
    const u = xP - p.x, w = p.z - ZH;
    if (u > 0 && Math.abs(w) < RW + 0.4 && u < uE + 1) {   // in the outcrop, the passage, the room
      if (hutOK(u, w)) lastOK.copy(p); else { const tx = p.x, tz = p.z; p.z = lastOK.z; if (hutOK(xP - tx, p.z - ZH)) p.x = tx; else { p.x = lastOK.x; p.z = tz; if (!hutOK(xP - p.x, p.z - ZH)) p.z = lastOK.z; } lastOK.copy(p); }
      inHut = true; return;
    }
    inHut = false;
    if (Math.abs(w) < 7 && p.z > ZE) {   // in the hall, close to the crack: up to the rock itself, and in at the crack
      let minX = surfAt(w) + 0.35;
      if (Math.abs(w) < 1.75) minX = Math.max(minX, xP + 0.3);
      if (Math.abs(w) < 0.5 - PR) minX = -Infinity;
      if (p.x < minX) p.x = minX;
      const keepX = p.x; walkClamp(p, 0); if (p.x !== keepX && keepX < XL + cliffOut(0, p.z) + 4) p.x = keepX;   // the rest of the hall's walls still hold
      lastOK.copy(p); return;
    }
    walkClamp(p, 0); lastOK.copy(p);
  }
  const GRS = { THREE, scene, camera };
  function pull(dt) { return !!(window.SCF_PULL && window.SCF_PULL(GRS, P.pos, dt, P.vel, EYE)); }

  /* ---------- E: what you are looking at, close by ---------- */
  const TGT = [
    { at: () => new V3().copy(at((LK.u0 + LK.u1) / 2, 1.1, LK.w1 + 0.02)).add(hut.position), r: 1.7, ok: () => !LOCK.open, act: () => { LOCK.open = true; blip('locker'); } },
    { at: () => LOCK.helmet.getWorldPosition(new V3()), r: 1.8, ok: () => LOCK.open && LOCK.a > 0.7 && !hasHelmet(), act: takeHelmet },
    { at: () => new V3(XLP + 0.3, 0.9, ZG + 0.7), r: 2.6, ok: () => true, act: () => { blip('no'); say(window.Equip && window.Equip.has('grapple') ? 'The ladder is frozen solid.' : 'The ladder is frozen solid. You need another way down.', 3); } },
    { at: () => POD.group.localToWorld(new V3(1.75, 0, 0)), r: 3.2, ok: () => !podActive(), act: boardPod },
  ];
  let aimT = null;
  const _v = new V3(), _d = new V3();
  function pick() {
    camera.getWorldDirection(_d); let best = null, bs = 0;
    for (const t of TGT) { if (!t.ok()) continue; const p = t.at(), dist = p.distanceTo(camera.position); if (dist > t.r) continue; _v.copy(p).sub(camera.position).normalize(); const s = _v.dot(_d); if (s > 0.8 && s > bs) { bs = s; best = t; best._p = p; } }
    return best;
  }
  function takeHelmet() {
    const E = window.Equip, prev = E ? E.sel() : null;
    SAVE.set('evaHelmet', true); LOCK.helmet.visible = false; blip('take'); setTimeout(() => blip('seal'), 450);
    if (E) { E.add('helmet'); if (prev && prev !== 'helmet') { const l = E.list(), i = l.indexOf(prev); if (i >= 0 && window.SCF_SAVE) { window.SCF_SAVE.set('itemSel', i); E.refresh(); } } }
    if (window.SCF_PROG) window.SCF_PROG.mark('moon.helmet');
    say('You put the helmet on.', 3);
  }
  function boardPod() {
    const detail = { pos: [POD.pos.x, POD.pos.y, POD.pos.z], dir: [POD.dir.x, POD.dir.y, POD.dir.z], group: POD.group };
    if (window.SCF_PROG) window.SCF_PROG.mark('moon.pod');
    let took = false;
    if (window.__moon && window.__moon.pod && typeof window.__moon.pod.start === 'function') { try { window.__moon.pod.start(detail); took = true; } catch (e) { console.warn(e); } }
    window.dispatchEvent(new CustomEvent('scf:moonpod', { detail }));
    if (!took) say('The pod is dark. Nothing answers yet.', 3);
    if (window.Equip) window.Equip.prompt(null);
  }
  function e() {
    if (podActive()) return true;           // in the pod, E is the pod's (it rolls it)
    if (CAR.on) return false;
    const t = pick(); if (!t) return false; t.act(); return true;
  }

  /* ---------- every frame ---------- */
  let t0 = 0, crtT = 0, wasOut = outside(P.pos);
  const api = { pod: { pos: POD.pos, dir: POD.dir, group: POD.group }, hasHelmet, zHut: ZH, deck: { y: DY, z: ZG, x0: DX0, x1: DX1 } };
  function frame(dt) {
    t0 += dt;
    if (window.__moon && !window.__moon.mx) window.__moon.mx = api;
    lwMat.uniforms.uTime.value = t0;
    // the CRT, a few times a second
    crtT += dt; if (crtT > 0.2 && camera.position.distanceTo(hut.position) < 40) { crtT = 0; drawCRT(t0); }
    // the locker door swings
    LOCK.a += ((LOCK.open ? 1 : 0) - LOCK.a) * Math.min(1, dt * 4); LOCK.door.rotation.y = -LOCK.a * 1.85;
    // inside the rock: the cliff's face would be in front of you in the passage, so it is not drawn; and the sun does not reach in
    const cu = xP - camera.position.x, cw = camera.position.z - ZH, inside = cu > -0.05 && Math.abs(cw) < RW + 0.5 && cu < uE + 1 && camera.position.y < 4;
    cliffFace.visible = !inside;
    const kSun = inside ? 0 : 1; sun.intensity = LIT.sun * kSun; earth.intensity = LIT.earth * kSun; hemi.intensity = inside ? 0.05 : LIT.hemi;
    // the light wall: frost as you come near it without the helmet; a shiver of light as you go through with it
    const dz = P.pos.z - ZE, near = !hasHelmet() && !CAR.on ? clamp(1 - dz / 10, 0, 1) * (dz > -1 ? 1 : 0) : 0;
    const carNear = !hasHelmet() && CAR.on ? clamp(1 - dz / 60, 0, 1) * 0.6 : 0;
    const bumped = performance.now() - LW.bumpT < 120;
    if (bumped) { if (LW.frost < 0.9) { blip('wall'); say('Too cold beyond the light. You cannot breathe out there.', 3); } LW.frost = 1; }
    LW.frost = Math.max(near * 0.85, carNear, LW.frost - dt * 0.6);
    frostEl.style.opacity = LW.frost.toFixed(3);
    lwMat.uniforms.uNear.value = clamp(1 - Math.abs(dz) / 30, 0, 1);
    const out = outside(P.pos);
    if (out !== wasOut) { wasOut = out; if (hasHelmet() && Math.abs(dz) < 3) { LW.passT = 1; blip('seal'); } }
    LW.passT = Math.max(0, LW.passT - dt * 1.5); lwMat.uniforms.uPass.value = LW.passT;
    // the helmet: the visor frame while you wear it, breathing past the light wall
    helmEl.style.opacity = hasHelmet() ? '1' : '0';
    if (breath && ac && hasHelmet() && (out || inHut) && ac.currentTime > nextBreath - 0.05) {
      const t = Math.max(ac.currentTime, nextBreath), g = breath.gn.gain, k = out ? 1 : 0.5;
      g.cancelScheduledValues(t); g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(0.035 * k, t + 1.0); g.linearRampToValueAtTime(0.0001, t + 1.5);
      g.linearRampToValueAtTime(0.045 * k, t + 2.3); g.linearRampToValueAtTime(0.0001, t + 3.4);
      breath.f.frequency.setValueAtTime(950, t); breath.f.frequency.linearRampToValueAtTime(700, t + 3.4);
      nextBreath = t + 4.6;
    }
    // the gantry: remember where you last stood; fall off and you are put back there
    if (P.ground && P.pos.y < -4 && onDeckXZ(P.pos)) { safe = P.pos.clone(); if (!deckSeen) { deckSeen = true; if (window.SCF_PROG) window.SCF_PROG.mark('moon.gantry'); } }
    if (P.pos.y < -160 && !podActive()) respawn();
    // the pod's lamp, ready
    POD.lamp.visible = Math.sin(t0 * 4) > -0.2;
    // the E over what you look at
    if (!CAR.on && !podActive() && !(window.SCF_G && window.SCF_G.isOpen())) {
      const t = pick();
      if (t && window.Equip) { const q = t._p.clone().project(camera); if (q.z < 1) window.Equip.prompt((q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight); else window.Equip.prompt(null); aimT = t; }
      else if (aimT && window.Equip) { window.Equip.prompt(null); aimT = null; }
    } else if (aimT && window.Equip) { window.Equip.prompt(null); aimT = null; }
  }
  let fading = false;
  function respawn() {
    if (fading) return; fading = true; fadeEl.style.opacity = '1';
    setTimeout(() => {
      if (safe) P.pos.copy(safe); else P.pos.set(XLP + 2, 0, ZG);
      if (window.SCF_GRAPPLE) window.SCF_GRAPPLE.drop(); P.vel.set(0, 0, 0);
      fadeEl.style.opacity = '0'; fading = false;
    }, 380);
  }

  /* ---------- test starts ---------- */
  if (Q.has('hut')) { P.pos.set(xP + 4, 0, ZH); P.yaw = Math.PI / 2; P.pitch = 0; }
  if (Q.has('gantry') || Q.has('podend')) {
    SAVE.set('evaHelmet', true);
    if (window.Equip) { if (!window.Equip.has('helmet')) window.Equip.add('helmet'); if (!window.Equip.has('grapple')) window.Equip.add('grapple'); }
    if (Q.has('podend')) { P.pos.set(DX1 + 2.5, DY, ZG); P.yaw = Math.PI / 2; P.pitch = -0.1; safe = P.pos.clone(); }
    else { P.pos.set(XLP + 1.2, 0, ZG); P.yaw = Math.PI / 2; P.pitch = -0.9; }
  }

  return { grav, ground, clamp: clampPos, pull, e, frame, api };
}
