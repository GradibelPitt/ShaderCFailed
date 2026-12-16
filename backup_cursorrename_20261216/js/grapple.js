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
      + '<div class="rows"><span><kbd>LMB</kbd>Fire the hook</span><span><kbd>RMB</kbd><kbd>Space</kbd>Let go</span></div>';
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

  /* ---------- aiming: a ray from the middle of the view, into that scene's own meshes ---------- */
  function seen(o, cam) { for (let p = o; p; p = p.parent) { if (!p.visible || p === cam) return false; } return true; }
  function aim(S) {
    const T = S.THREE; if (!rc || rc._T !== T) { rc = new T.Raycaster(); rc._T = T; v2 = new T.Vector2(0, 0); vA = new T.Vector3(); }
    S.camera.updateMatrixWorld();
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
    let hits = []; try { hits = rc.intersectObject(S.scene, true); } catch (e) { hits = []; }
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
    if (S) { cur = S; curAt = performance.now(); if (window.SCF_PIXCURSOR) warmHook(S); }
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
    busy: () => !!(G && G.phase === 'pull'), drop: () => drop(true), refresh, out: () => !!G || !!(window.SCF_GRAPPLE.ext && window.SCF_GRAPPLE.ext()), ext: null };

  // in your hand: left click fires, right click lets go. Caught on the way down (capture), before any scene's own click.
  addEventListener('mousedown', (e) => {
    if (!inHand() || !document.pointerLockElement || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.button === 0) { if (!G) fire(); } else if (G) drop(true, true);
  }, true);
  addEventListener('contextmenu', (e) => { if (inHand()) e.preventDefault(); }, true);
  addEventListener('keydown', (e) => { if (e.code === 'Space' && G && G.phase === 'pull') drop(true, true); }, true);
  addEventListener('wheel', () => setTimeout(refresh, 0), { passive: true });   // (what is in your hand may have changed)
  setInterval(refresh, 500);
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', refresh); else refresh();
})();
