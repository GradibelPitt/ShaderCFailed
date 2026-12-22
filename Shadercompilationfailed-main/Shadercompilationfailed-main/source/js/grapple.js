// The grapple launcher (爪钩发射器): one of the things you carry (js/equip.js, id 'grapple'). How you come by it is not decided yet;
// for now Admin settings > Unlock all items puts it in your hands (js/gmenu.js).
// In your hand, with the mouse locked to the game: left click fires the hook straight ahead (where the middle of the view is). If it bites
// into something within reach, the line goes taut and reels you in to that point, through the air, ignoring gravity; at the end a little
// lift, so a ledge you hooked can be climbed onto. Right click or Space lets go early (you keep some of the speed). First person only: all
// you see is the launcher in your hand and the line, from it to the hook. The launcher IS the old desktop arrow pointer, made of 3D pixels
// (js/pixcursor.js, drawn held by js/inspect.js; user 2026-12-13), and the hook is the same pointer, flying point first, into the scene.
// Each three.js scene takes part from its own walking code, every frame, the same place it asks about Noclip (js/save.js SCF_FLY):
//   if (window.SCF_PULL && SCF_PULL(GRAPPLE_SCENE, pos, dt, vel, height)) { ...on no floor...; return; }
// where GRAPPLE_SCENE = { THREE, scene, camera } (that scene's own). Calling it is also how this knows which scene you are in right now,
// so pages with several scenes in them (the playroom, the inverted pool, the bounce house, the store) need nothing more.
// Scenes that do not call it (the raymarched maze, the void, the level-select hall) have nothing to hook onto yet.
'use strict';
(function () {
  const REACH = 70, SHOOT = 120, PULL_MAX = 26, PULL_ACC = 70, TIMEOUT = 6;   // metres, m/s (the hook's flight), m/s, m/s², s (reach raised from 40, 2026-12-08)
  const ASSIST = [0.025, 0.05, 0.08];   // aim help: if the middle of the view hits nothing, rings of rays this far out (radians) are tried, nearest ring first
  const inHand = () => !!window.Equip && window.Equip.sel() === 'grapple';
  let cur = null, curAt = -1;   // the scene that last asked (and when)
  let G = null;                 // the shot: { phase 'fly' | 'pull', hit, n, goal, len, out, v, t, scene }
  let rc = null, v2 = null, vA = null;

  /* ---------- sound ---------- */
  let ac = null;
  function snd(kind) {
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); }
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(ac.destination);
      if (kind === 'fire') { o.type = 'sawtooth'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.18); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.start(t); o.stop(t + 0.22); }
      else if (kind === 'bite') { o.type = 'square'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.08); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.start(t); o.stop(t + 0.14); }
      else if (kind === 'reel') { o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(420, t + 0.6); g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65); o.start(t); o.stop(t + 0.7); }
      else { o.type = 'square'; o.frequency.value = 95; g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.start(t); o.stop(t + 0.22); }
    } catch (e) { /* sound is optional */ }
  }

  /* ---------- the card in the corner, and the line ---------- */
  let hud = null, line = null, hook = null, svg = null;
  function build() {
    if (hud || !document.body) return;
    const st = document.createElement('style');
    // a quiet line over the carried-things bar (js/equip.js), lower right, in the final boss fight's look (js/hudtheme.js)
    st.textContent = "#grapple{position:fixed;right:28px;bottom:128px;z-index:8;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;user-select:none;font:400 12px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:.1em;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9);transition:transform .12s}"
      + "#grapple[hidden]{display:none}#grapple svg{display:none}#grapple .rows{display:flex;flex-direction:column;align-items:flex-end;gap:6px}"
      + "#grapple kbd{display:inline-block;min-width:12px;margin:0 6px 0 0;padding:3px 5px;text-align:center;border:1px solid rgba(255,230,220,.45);background:rgba(10,8,10,.45);color:#fff;font:600 10px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:0}"
      + "#grapple.no{animation:gr_no .3s}@keyframes gr_no{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}"
      + "#grline{position:fixed;inset:0;width:100vw;height:100vh;z-index:6;pointer-events:none}#grline[hidden]{display:none}";
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'grapple'; hud.hidden = true;
    hud.innerHTML = '<svg width="46" height="40" viewBox="0 0 42 40" aria-hidden="true">' + '' + '</svg>'
      + '<div class="rows"><span><kbd>LMB</kbd>Fire</span><span><kbd>RMB</kbd><kbd>Space</kbd>Release</span></div>';
    document.body.appendChild(hud);
    const NS = 'http://www.w3.org/2000/svg';
    svg = document.createElementNS(NS, 'svg'); svg.id = 'grline'; svg.setAttribute('hidden', '');
    line = document.createElementNS(NS, 'line'); line.setAttribute('stroke', '#2a2622'); line.setAttribute('stroke-width', '3'); line.setAttribute('stroke-linecap', 'round');
    const hi = document.createElementNS(NS, 'line'); hi.setAttribute('stroke', '#c9bfa6'); hi.setAttribute('stroke-width', '1'); hi.setAttribute('stroke-dasharray', '3 5'); line._hi = hi;
    // the tip: the old desktop arrow pointer, pixel for pixel (12 x 19, black outline, white inside), its point on the hook's spot
    hook = document.createElementNS(NS, 'g'); hook.setAttribute('shape-rendering', 'crispEdges');
    hook.innerHTML = '<path d="M0 0h1v1h-1zM0 1h2v1h-2zM0 2h1v1h-1zM2 2h1v1h-1zM0 3h1v1h-1zM3 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM0 5h1v1h-1zM5 5h1v1h-1zM0 6h1v1h-1zM6 6h1v1h-1zM0 7h1v1h-1zM7 7h1v1h-1zM0 8h1v1h-1zM8 8h1v1h-1zM0 9h1v1h-1zM9 9h1v1h-1zM0 10h1v1h-1zM10 10h1v1h-1zM0 11h1v1h-1zM7 11h5v1h-5zM0 12h1v1h-1zM4 12h1v1h-1zM7 12h1v1h-1zM0 13h1v1h-1zM3 13h2v1h-2zM7 13h1v1h-1zM0 14h1v1h-1zM2 14h1v1h-1zM5 14h1v1h-1zM8 14h1v1h-1zM0 15h2v1h-2zM5 15h1v1h-1zM8 15h1v1h-1zM0 16h1v1h-1zM6 16h1v1h-1zM9 16h1v1h-1zM6 17h1v1h-1zM9 17h1v1h-1zM7 18h2v1h-2z" fill="#000"/><path d="M1 2h1v1h-1zM1 3h2v1h-2zM1 4h3v1h-3zM1 5h4v1h-4zM1 6h5v1h-5zM1 7h6v1h-6zM1 8h7v1h-7zM1 9h8v1h-8zM1 10h9v1h-9zM1 11h6v1h-6zM1 12h3v1h-3zM5 12h2v1h-2zM1 13h2v1h-2zM5 13h2v1h-2zM1 14h1v1h-1zM6 14h2v1h-2zM6 15h2v1h-2zM7 16h2v1h-2zM7 17h2v1h-2z" fill="#fff"/>';
    svg.appendChild(line); svg.appendChild(hi); svg.appendChild(hook); document.body.appendChild(svg);
  }
  function refresh() { build(); if (hud) hud.hidden = !inHand(); if (!inHand() && G) drop(false); }

  /* ---------- the hook in the scene: a 3D pixel arrow pointer (js/pixcursor.js), one per scene, never hit by any ray ---------- */
  const hooks = new Map();
  function hook3d(S) {
    if (!window.SCF_PIXCURSOR) return null;
    let h = hooks.get(S.scene); if (h) return h;
    h = window.SCF_PIXCURSOR.build(S.THREE, { s: 0.02, glow: 0x555555 });
    h.traverse((o) => { if (o.isMesh) { o.raycast = () => {}; o.frustumCulled = false; o.castShadow = false; } });
    h.visible = false; h.userData.scf = 'grapple-hook'; h.userData.warm = 3; S.scene.add(h); hooks.set(S.scene, h); return h;
  }
  // (2026-12-14, the hitch on firing) the scene's renderer builds the hook's shaders the first time it is drawn: so it is drawn, too small to
  // see and at your eye, for the first few frames the scene asks (SCF_PULL), long before the first shot
  function warmHook(S) {
    const h = hook3d(S); if (!h || !(h.userData.warm > 0) || (G && G.scene === S)) return;
    S.camera.getWorldPosition(h.position); h.scale.setScalar(1e-4); h.visible = true;
    if (--h.userData.warm === 0) h.visible = false;
  }
  function hideHooks() { for (const h of hooks.values()) h.visible = false; }
  // where the launcher's point is in your hand, in the scene (js/inspect.js draws it there and says where on the screen: SCF_INSPECT.tip)
  function handWorld(S) {
    const T = S.THREE, cam = S.camera, tp = window.SCF_INSPECT && window.SCF_INSPECT.tip, W = innerWidth, H = innerHeight;
    const sx = tp ? tp.x : W * 0.7, sy = tp ? tp.y : H * 0.68;
    cam.updateMatrixWorld(); const eye = cam.getWorldPosition(new T.Vector3());
    const d = new T.Vector3(sx / W * 2 - 1, 1 - sy / H * 2, 0.5).unproject(cam).sub(eye).normalize();
    return eye.addScaledVector(d, 0.45);
  }
  const BACK = 0.24;   // s: the pointer flying back into your hand
  // it leaves your hand from still, speeding up evenly to full speed over LEAVE seconds (you see it go, user 2026-12-14), and the speed never jumps
  // (a slow start that then jumped to full speed read as a hitch)
  const LEAVE = 0.12;
  const flown = (x) => x < LEAVE ? 0.5 * SHOOT * x * x / LEAVE : 0.5 * SHOOT * LEAVE + SHOOT * (x - LEAVE);   // metres out after x seconds
  function launch(G, dt) { return G.out + flown(G.t) - flown(Math.max(0, G.t - dt)); }
  function kick() { if (!hud) return; hud.classList.remove('no'); void hud.offsetWidth; hud.classList.add('no'); }

  /* ---------- fast rays into big meshes (user 2026-12-16: firing stuttered in the sewer, the machine abyss and on the moon) ----------
     A ray into the whole scene tested every triangle of every mesh it passes near: the abyss alone is one mesh of 440,000 triangles, and a
     shot that hits nothing tries 30 more rays (the aim help), so one click could cost a third of a second. Each mesh of BIG or more
     triangles now gets a grid of its triangles, built a little each frame while the scene runs (a few ms), and a ray walks only the
     cells it crosses. Until a mesh's grid is ready the old way is used. Nothing about where the hook bites changes. */
  const BIG = 1500, BUDGET = 3;   // triangles (meshes from this size up get a grid), ms of building per frame
  const grids = new WeakMap(), queue = [];
  let scanAt = 0, scanScene = null;
  const triCount = (g) => { const p = g && g.attributes && g.attributes.position; return p ? ((g.index ? g.index.count : p.count) / 3) | 0 : 0; };
  const verOf = (g) => g.attributes.position.version + ':' + (g.index ? g.index.version : -1);
  // (a mesh that takes no rays, o.raycast its own, or that only draws a part of its triangles stays with the raycaster, which knows about both)
  const plainRay = (o) => !Object.prototype.hasOwnProperty.call(o, 'raycast') && o.geometry.drawRange.start === 0 && o.geometry.drawRange.count === Infinity;
  function gridable(o) { return o.isMesh && plainRay(o) && !o.isInstancedMesh && !o.isSkinnedMesh && !(o.morphTargetInfluences && o.morphTargetInfluences.length) && triCount(o.geometry) >= BIG; }
  function gridOf(g) { const gr = grids.get(g); return gr && gr.ready && gr.ver === verOf(g) ? gr : null; }
  function want(g) {
    const old = grids.get(g); if (old && (old.dyn || old.ver === verOf(g))) return;
    const changes = old ? (old.changes || 0) + 1 : 0; if (changes >= 2) { grids.set(g, { dyn: true }); return; }   // (a mesh that keeps changing shape stays on the old way)
    const pa = g.attributes.position; if (pa.isInterleavedBufferAttribute || pa.itemSize !== 3 || !pa.array) { grids.set(g, { ver: verOf(g), ready: false, bad: true }); return; }
    g.computeBoundingBox(); const b = g.boundingBox, n = triCount(g);
    const sx = Math.max(1e-3, b.max.x - b.min.x), sy = Math.max(1e-3, b.max.y - b.min.y), sz = Math.max(1e-3, b.max.z - b.min.z);
    const cell = Math.cbrt(sx * sy * sz / Math.min(110000, Math.max(512, n / 6)));
    const nx = Math.min(64, Math.max(1, Math.ceil(sx / cell))), ny = Math.min(64, Math.max(1, Math.ceil(sy / cell))), nz = Math.min(64, Math.max(1, Math.ceil(sz / cell)));
    const gr = { g, ver: verOf(g), ready: false, n, P: pa.array, I: g.index ? g.index.array : null, mn: b.min.clone(), nx, ny, nz,
      cx: sx / nx, cy: sy / ny, cz: sz / nz, cnt: new Uint32Array(nx * ny * nz + 1), list: null, huge: [], phase: 0, i: 0, changes };
    grids.set(g, gr); queue.push(gr);
  }
  function cellRange(gr, i, out) {   // the cells a triangle's box covers
    const P = gr.P, I = gr.I, a = I ? I[i * 3] : i * 3, b = I ? I[i * 3 + 1] : i * 3 + 1, c = I ? I[i * 3 + 2] : i * 3 + 2;
    const x0 = Math.min(P[a * 3], P[b * 3], P[c * 3]), x1 = Math.max(P[a * 3], P[b * 3], P[c * 3]);
    const y0 = Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]), y1 = Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]);
    const z0 = Math.min(P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]), z1 = Math.max(P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]);
    const cl = (v, m) => (v < 0 ? 0 : v > m - 1 ? m - 1 : v);
    out[0] = cl(Math.floor((x0 - gr.mn.x) / gr.cx), gr.nx); out[1] = cl(Math.floor((x1 - gr.mn.x) / gr.cx), gr.nx);
    out[2] = cl(Math.floor((y0 - gr.mn.y) / gr.cy), gr.ny); out[3] = cl(Math.floor((y1 - gr.mn.y) / gr.cy), gr.ny);
    out[4] = cl(Math.floor((z0 - gr.mn.z) / gr.cz), gr.nz); out[5] = cl(Math.floor((z1 - gr.mn.z) / gr.cz), gr.nz);
    return (out[1] - out[0] + 1) * (out[3] - out[2] + 1) * (out[5] - out[4] + 1);
  }
  const _r = new Int32Array(6);
  function buildStep(gr, until) {   // count the triangles per cell, then sum, then fill: each a slice at a time
    const nxy = gr.nx * gr.ny;
    while (performance.now() < until) {
      if (gr.phase === 0 || gr.phase === 2) {
        const end = Math.min(gr.n, gr.i + 4000);
        for (let i = gr.i; i < end; i++) {
          const k = cellRange(gr, i, _r);
          if (k > 512) { if (gr.phase === 2) gr.huge.push(i); continue; }   // (a very big triangle is tried by every ray)
          for (let z = _r[4]; z <= _r[5]; z++) for (let y = _r[2]; y <= _r[3]; y++) for (let x = _r[0]; x <= _r[1]; x++) {
            const c = x + y * gr.nx + z * nxy; if (gr.phase === 0) gr.cnt[c + 1]++; else gr.list[gr.fill[c]++] = i;
          }
        }
        gr.i = end;
        if (gr.i >= gr.n) {
          if (gr.phase === 0) { const C = gr.cnt; for (let c = 1; c < C.length; c++) C[c] += C[c - 1]; gr.list = new Uint32Array(C[C.length - 1]); gr.fill = C.slice(0, C.length - 1); gr.phase = 2; gr.i = 0; }
          else { gr.fill = null; gr.ready = true; return true; }
        }
      }
    }
    return false;
  }
  function gridWork(S) {   // called every frame the scene asks: look for big meshes now and then, and build a little
    const now = performance.now();
    if (S.scene !== scanScene || now - scanAt > 2000) {
      scanScene = S.scene; scanAt = now;
      S.scene.traverse((o) => { if (o.userData.scf !== 'grapple-hook' && gridable(o)) want(o.geometry); });
    }
    const until = now + (DBG.budget || BUDGET);
    while (queue.length && performance.now() < until) { const gr = queue[0]; if (grids.get(gr.g) !== gr || buildStep(gr, until)) queue.shift(); }
  }
  // a ray (world: origin o, unit direction d) into one mesh by its grid; the nearest hit as the raycaster gives it, or null
  const _m = { inv: null, o: null, d: null, e: null };
  function gridRay(mesh, gr, o, d, near, far, T) {
    if (!_m.inv) { _m.inv = new T.Matrix4(); _m.o = new T.Vector3(); _m.d = new T.Vector3(); _m.e = new T.Vector3(); }
    _m.inv.copy(mesh.matrixWorld).invert(); const lo = _m.o.copy(o).applyMatrix4(_m.inv), le = _m.e.copy(o).add(d).applyMatrix4(_m.inv), ld = _m.d.copy(le).sub(lo);   // (t stays in world metres)
    const side = Array.isArray(mesh.material) ? 2 : (mesh.material && mesh.material.side) || 0;
    let t0 = near, t1 = far; const mn = gr.mn, mx = [mn.x + gr.cx * gr.nx, mn.y + gr.cy * gr.ny, mn.z + gr.cz * gr.nz], O = [lo.x, lo.y, lo.z], D = [ld.x, ld.y, ld.z], M0 = [mn.x, mn.y, mn.z];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(D[a]) < 1e-12) { if (O[a] < M0[a] || O[a] > mx[a]) return null; continue; }
      let ta = (M0[a] - O[a]) / D[a], tb = (mx[a] - O[a]) / D[a]; if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return null;
    }
    const P = gr.P, I = gr.I; let best = Infinity, bi = -1;
    const tri = (i) => {
      const a = I ? I[i * 3] : i * 3, b = I ? I[i * 3 + 1] : i * 3 + 1, c = I ? I[i * 3 + 2] : i * 3 + 2;
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const e1x = P[b * 3] - ax, e1y = P[b * 3 + 1] - ay, e1z = P[b * 3 + 2] - az, e2x = P[c * 3] - ax, e2y = P[c * 3 + 1] - ay, e2z = P[c * 3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, dn = D[0] * nx + D[1] * ny + D[2] * nz;
      if (dn === 0 || (side === 0 && dn > 0) || (side === 1 && dn < 0)) return;   // FrontSide / BackSide as three.js has them
      const sg = dn > 0 ? 1 : -1, dd = dn * sg, qx = O[0] - ax, qy = O[1] - ay, qz = O[2] - az;
      const u = sg * (D[0] * (qy * e2z - qz * e2y) + D[1] * (qz * e2x - qx * e2z) + D[2] * (qx * e2y - qy * e2x)); if (u < 0) return;
      const v = sg * (D[0] * (e1y * qz - e1z * qy) + D[1] * (e1z * qx - e1x * qz) + D[2] * (e1x * qy - e1y * qx)); if (v < 0 || u + v > dd) return;
      const t = -sg * (qx * nx + qy * ny + qz * nz) / dd; if (t < near || t > far || t >= best) return;
      best = t; bi = i;
    };
    for (const i of gr.huge) tri(i);
    // walk the cells along the ray (Amanatides & Woo)
    const C = [gr.cx, gr.cy, gr.cz], N = [gr.nx, gr.ny, gr.nz], cel = [0, 0, 0], step = [0, 0, 0], tmax = [0, 0, 0], tdel = [0, 0, 0], te = t0 + 1e-7;
    for (let a = 0; a < 3; a++) {
      const p = O[a] + D[a] * te; cel[a] = Math.min(N[a] - 1, Math.max(0, Math.floor((p - M0[a]) / C[a])));
      if (D[a] > 0) { step[a] = 1; tmax[a] = (M0[a] + (cel[a] + 1) * C[a] - O[a]) / D[a]; tdel[a] = C[a] / D[a]; }
      else if (D[a] < 0) { step[a] = -1; tmax[a] = (M0[a] + cel[a] * C[a] - O[a]) / D[a]; tdel[a] = -C[a] / D[a]; }
      else { step[a] = 0; tmax[a] = Infinity; tdel[a] = Infinity; }
    }
    const nxy = gr.nx * gr.ny, L = gr.list, S0 = gr.cnt;
    for (let guard = 0; guard < 4096; guard++) {
      const c = cel[0] + cel[1] * gr.nx + cel[2] * nxy;
      for (let k = S0[c], e = S0[c + 1]; k < e; k++) tri(L[k]);
      const a = tmax[0] < tmax[1] ? (tmax[0] < tmax[2] ? 0 : 2) : (tmax[1] < tmax[2] ? 1 : 2), tExit = tmax[a];
      if (best <= tExit || tExit > t1) break;
      cel[a] += step[a]; if (cel[a] < 0 || cel[a] >= N[a]) break; tmax[a] += tdel[a];
    }
    if (bi < 0) return null;
    const a = I ? I[bi * 3] : bi * 3, b = I ? I[bi * 3 + 1] : bi * 3 + 1, c = I ? I[bi * 3 + 2] : bi * 3 + 2;
    const pa = new T.Vector3(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]), nrm = new T.Vector3(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]).sub(pa).cross(new T.Vector3(P[b * 3], P[b * 3 + 1], P[b * 3 + 2]).sub(pa)).negate().normalize();
    let mi = 0; for (const gp of gr.g.groups || []) if (bi * 3 >= gp.start && bi * 3 < gp.start + gp.count) { mi = gp.materialIndex || 0; break; }
    return { object: mesh, distance: best, point: o.clone().addScaledVector(d, best), face: { normal: nrm, materialIndex: mi } };
  }

  /* ---------- aiming: a ray from the middle of the view, into that scene's own meshes ---------- */
  const AIM = { small: [], big: [] }, DBG = { noGrid: false, budget: 0, pending: () => queue.length };   // (DBG: for testing, SCF_GRAPPLE._dbg)
  function seen(o, cam) { for (let p = o; p; p = p.parent) { if (!p.visible || p === cam) return false; } return true; }
  function aim(S) {
    const T = S.THREE; if (!rc || rc._T !== T) { rc = new T.Raycaster(); rc._T = T; v2 = new T.Vector2(0, 0); vA = new T.Vector3(); }
    S.camera.updateMatrixWorld();
    // what the rays can meet, found once per shot: small meshes go to the raycaster, big ones with a ready grid are walked by gridRay
    AIM.small.length = 0; AIM.big.length = 0;
    (function walk(o) {
      if (!o.visible || o === S.camera || o.userData.scf === 'grapple-hook') return;
      if (o.isMesh || o.isInstancedMesh) { const gr = !DBG.noGrid && o.layers.test(rc.layers) && gridable(o) ? gridOf(o.geometry) : null; if (gr) AIM.big.push([o, gr]); else AIM.small.push(o); }
      for (const k of o.children) walk(k);
    })(S.scene);
    const c = S.camera, ty = Math.tan((c.fovEff || c.fov || 70) * Math.PI / 360), tx = ty * (c.aspect || 1);
    let h = aimAt(S, 0, 0); if (h) return h;
    for (const a of ASSIST) {   // a little help: the nearest thing just off the middle of the view
      let best = null; const t = Math.tan(a);
      for (let k = 0; k < 10; k++) { const q = k / 10 * Math.PI * 2, r = aimAt(S, Math.cos(q) * t / tx, Math.sin(q) * t / ty); if (r && (!best || r.d < best.d)) best = r; }
      if (best) return best;
    }
    return null;
  }
  function aimAt(S, nx, ny) {
    v2.set(nx, ny); rc.setFromCamera(v2, S.camera); rc.near = 0.05; rc.far = REACH;
    let hits = []; try { hits = rc.intersectObjects(AIM.small, false); } catch (e) { hits = []; }
    if (AIM.big.length) {
      for (const [m, gr] of AIM.big) { const h = gridRay(m, gr, rc.ray.origin, rc.ray.direction, rc.near, rc.far, S.THREE); if (h) hits.push(h); }
      hits.sort((a, b) => a.distance - b.distance);
    }
    for (const h of hits) {
      const o = h.object; if (!o.isMesh || !h.face || !seen(o, S.camera)) continue;
      const m = Array.isArray(o.material) ? o.material[h.face.materialIndex || 0] : o.material;
      if (!m || m.visible === false || (m.transparent && m.opacity < 0.25) || m.colorWrite === false || m.depthWrite === false && m.transparent) continue;
      const n = h.face.normal.clone().transformDirection(o.matrixWorld);
      if (n.dot(rc.ray.direction) > 0) n.negate();   // (a face seen from its back)
      return { p: h.point.clone(), n, d: h.distance };
    }
    return null;
  }
  // where your feet end up: on a floor, on it; under a ceiling, hanging below it; on a wall, with your eyes at the hook
  function goalFor(hit, h) {
    const p = hit.p, n = hit.n, g = { x: p.x + n.x * 0.35, y: p.y + n.y * 0.35, z: p.z + n.z * 0.35 };
    if (n.y > 0.55) g.y = p.y + 0.02;
    else if (n.y < -0.55) g.y = p.y - h - 0.12;
    else g.y = p.y - h * 0.85;
    return g;
  }

  function fire() {
    const S = cur && performance.now() - curAt < 400 ? cur : null;
    if (!S) { snd('no'); kick(); window.Equip && window.Equip.say('Nothing to hook onto here.', 2); return; }
    const hit = aim(S); snd('fire'); window.SCF_GRAPPLE.firedAt = performance.now();
    if (!hit) { G = { phase: 'miss', scene: S, out: 0, len: REACH, t: 0, p: null, dir: S.camera.getWorldDirection(new S.THREE.Vector3()) }; return; }
    G = { phase: 'fly', scene: S, hit, out: 0, len: hit.d, v: 0, t: 0, goal: null };
  }
  // let go: keep = you keep some speed; home = the pointer flies back into your hand (else it is simply back, as when you switch items)
  function drop(keep, home) {
    if (G && G.phase === 'pull' && keep && G.vel && G.dir) { G.vel.x = G.dir.x * G.v * 0.6; G.vel.y = G.dir.y * G.v * 0.6 + 1; G.vel.z = G.dir.z * G.v * 0.6; }
    if (home && G && G.phase !== 'back' && G.end && inHand()) { G = { phase: 'back', scene: G.scene, p: G.end.clone(), t: 0 }; return; }
    G = null; if (svg) svg.setAttribute('hidden', ''); hideHooks();
  }

  // the line, drawn over the picture: from the launcher's point in your hand (js/inspect.js SCF_INSPECT.tip) to where the hook is now
  function draw() {
    if (!G || !svg) return; const S = G.scene, T = S.THREE, cam = S.camera, W = innerWidth, H = innerHeight;
    const tp = window.SCF_INSPECT && window.SCF_INSPECT.tip, fresh = tp && performance.now() - tp.at < 400;
    const hx = fresh ? tp.x : W * 0.72, hy = fresh ? tp.y : H * 1.02;
    let end;
    const hand = handWorld(S);
    if (G.phase === 'miss') {   // flies out and falls
      const k = Math.min(1, G.out / REACH); end = hand.clone().addScaledVector(G.dir, G.out); end.y -= 3 * k * k;
    } else if (G.phase === 'back') {   // home again, into your hand
      const k = Math.min(1, G.t / BACK); end = G.p.clone().lerp(hand, k * k * (3 - 2 * k));
    } else {
      end = G.hit.p.clone();
      if (G.phase === 'fly') end = hand.clone().lerp(G.hit.p, Math.min(1, G.out / G.len));   // out of your hand, to the spot
    }
    G.end = end;
    const q = end.clone().project(cam); if (q.z > 1) { svg.setAttribute('hidden', ''); hideHooks(); return; }
    const x = (q.x * 0.5 + 0.5) * W, y = (-q.y * 0.5 + 0.5) * H;
    svg.removeAttribute('hidden');
    for (const l of [line, line._hi]) { l.setAttribute('x1', hx); l.setAttribute('y1', hy); l.setAttribute('x2', x); l.setAttribute('y2', y); }
    const h3 = hook3d(S);
    if (h3) {   // the 3D pointer: its face toward you, its point leading along the line as you see it, a little turned so its depth shows
      hook.setAttribute('visibility', 'hidden');
      const eye = cam.getWorldPosition(new T.Vector3()), n = eye.clone().sub(end), dist = n.length(); n.normalize();
      const rt = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      let sx = x - hx, sy = y - hy; const sl = Math.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
      const u = rt.multiplyScalar(sx).addScaledVector(up, -sy); u.addScaledVector(n, -u.dot(n)).normalize();
      const zA = u.clone().negate(), xA = new T.Vector3().crossVectors(n, zA).normalize(), yA = new T.Vector3().crossVectors(zA, xA);
      h3.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xA, yA, zA)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.35));
      h3.position.copy(end); h3.scale.setScalar(Math.max(0.25, Math.min(12, dist / 4))); h3.visible = true;
    } else {   // (js/pixcursor.js missing: the flat one)
      hook.removeAttribute('visibility');
      const ang = Math.atan2(y - hy, x - hx) - Math.atan2(-9, -4);
      hook.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + (ang * 180 / Math.PI) + ') scale(2.2) translate(-0.5 -0.5)');
    }
  }

  // called by the scene's walking code every frame (see the top). true: the line has you, do nothing else this frame.
  window.SCF_PULL = function (S, pos, dt, vel, h) {
    if (S) { cur = S; curAt = performance.now(); if (window.SCF_PIXCURSOR) warmHook(S); if (inHand() || (window.Equip && window.Equip.has && window.Equip.has('grapple'))) gridWork(S); }
    if (!G) return false;
    if (G.scene !== S) { drop(false); return false; }
    dt = Math.min(dt, 0.05); G.t += dt;
    if (G.phase === 'back') { if (G.t >= BACK) drop(false); else draw(); return false; }
    if (G.phase === 'miss') { G.out = launch(G, dt); draw(); if (G.out >= REACH) { snd('no'); drop(false, true); } return false; }
    if (G.phase === 'fly') {
      G.out = Math.min(G.len, launch(G, dt)); draw();
      if (G.out < G.len) return false;
      G.phase = 'pull'; G.t = 0; G.v = 2; G.goal = goalFor(G.hit, h || 1.7); snd('bite'); snd('reel');
    }
    // reeling in
    G.vel = vel; const g = G.goal, dx = g.x - pos.x, dy = g.y - pos.y, dz = g.z - pos.z, d = Math.hypot(dx, dy, dz);
    G.dir = d > 1e-4 ? { x: dx / d, y: dy / d, z: dz / d } : { x: 0, y: 1, z: 0 };
    G.v = Math.min(PULL_MAX, G.v + PULL_ACC * dt); const step = G.v * dt;
    if (d <= step || G.t > TIMEOUT) {
      if (d <= step) { pos.x = g.x; pos.y = g.y; pos.z = g.z; }
      if (vel) { const n = G.hit.n; vel.x = -n.x * 1.2; vel.z = -n.z * 1.2; vel.y = G.hit.n.y > 0.55 ? 0 : 3.2; }   // the little lift at the end: onto the ledge
      drop(false, true); return true;
    }
    pos.x += G.dir.x * step; pos.y += G.dir.y * step; pos.z += G.dir.z * step;
    if (vel) { vel.x = 0; vel.y = 0; vel.z = 0; }
    draw(); return true;
  };
  // out: the pointer is out of your hand (js/inspect.js then draws the hand empty); a scene with a rope of its own (js/satellite.js) sets ext
  window.SCF_GRAPPLE = { scene: () => (cur && performance.now() - curAt < 1000 ? cur : null),   // the scene that last asked (js/ballgun.js finds the scene you are in this way)
    busy: () => !!(G && G.phase === 'pull'), drop: () => drop(true), refresh, out: () => !!G || !!(window.SCF_GRAPPLE.ext && window.SCF_GRAPPLE.ext()), ext: null, _dbg: Object.assign(DBG, { aim: (S) => aim(S), cur: () => cur }) };

  // in your hand: left click fires, right click lets go. Caught on the way down (capture), before any scene's own click.
  addEventListener('mousedown', (e) => {
    if (!inHand() || !document.pointerLockElement || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.button === 0) { if (!G) fire(); } else if (G) drop(true, true);
  }, true);
  addEventListener('contextmenu', (e) => { if (inHand()) e.preventDefault(); }, true);
  addEventListener('keydown', (e) => { if (e.code === 'Space' && G && G.phase === 'pull') drop(true, true); }, true);
  addEventListener('wheel', () => setTimeout(refresh, 0), { passive: true });   // (what is in your hand may have changed)
  // the scene stopped asking while the line is out (it pulled you into a cutscene): let go, or the line would stay drawn over it and the hand
  // empty. Checked again two frames on, so coming back to a tab does not count; a pause (the G book, a thing up close, Esc) keeps the line.
  const left = () => !!G && !document.hidden && !!document.pointerLockElement && performance.now() - curAt > 1000 && !(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) && !(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy());
  setInterval(() => { refresh(); if (left()) requestAnimationFrame(() => requestAnimationFrame(() => { if (left()) drop(false); })); }, 500);
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', refresh); else refresh();
})();
