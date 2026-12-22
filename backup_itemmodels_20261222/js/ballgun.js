// The ball launcher (沙滩球发射器, user 2026-12-14): one of the things you carry (js/equip.js, id 'ballgun'). It lies on the deck of the
// mirror pool, the PS2 reflection behind the glass in the playroom (js/playroom.js, only on that side of the glass).
// It looks like a vacuum cleaner with a cone for a head: a funnel, its narrow end on a ribbed hose, the hose on a box with a handle.
// In your hand, with the mouse locked to the game:
//   right button held   it sucks in the balls in front of the funnel, one after another, from any ball pit (the playroom, its PS2
//                       reflection, the inverted pool). Each ball taken is gone from that room for good (the scene keeps the list).
//   left click          one ball out, fast, where the middle of the view is. Anything that is not a boss dies of it at once; a boss
//                       takes an ordinary hit (the scene decides what that is).
// What you have in it is kept in the save (SCF_SAVE ballAmmo). The count shows beside a ball, low on the right, while it is in your hand.
//
// How a scene takes part (all optional; a scene that gives nothing still lets you fire, the ball just hits the walls):
//   the scenes that call the grapple's hook, SCF_PULL(GR_SCENE, ...), are found through it (js/grapple.js SCF_GRAPPLE.scene()); others
//   call SCF_BALLGUN.here(W) once a frame. W is { THREE, scene, camera } plus:
//     balls  { near(o, d, maxD, cosA, skip) -> index or -1 (the nearest free ball in that cone, o / d in world space, not in the Set skip),
//              at(i) -> [x, y, z] (world), colour(i) -> 0xrrggbb, take(i) (gone from the room, for good),
//              spare(busy) -> index of a gone ball (not in the Set busy) or -1, land(i, [x,y,z], [vx,vy,vz]) (back in the room, moving):
//              with these a fired ball is that room's own ball again where it lands, to be sucked up again (the pit rooms only) }
//     foes() -> [{ x, y, z, r, boss, hit(point) }]   what a ball can hit; hit() is the scene's: kill it, or for a boss its usual damage
//     ray(o, d, far) -> distance or Infinity          the scene's own walls (default: a ray into the scene's visible meshes)
//     strike(o, d, len) -> null | { t, wall } | { t, boss, hit(point) }   instead of foes + ray: what the ball meets first on this stretch
//     fx     a Group in the scene for the flying balls (default: one is made); flip() true while the picture is mirrored
//     busy() true while firing must not work (a cutscene)
//     drinks true: the right button sucks here even with no balls (bolts and lasers); the scene asks SCF_BALLGUN.drink(p, colour, far)
//            for each bolt (at p) or laser shot (from p, reaching far) that would come at you: true = it went into the funnel, drop it
//            (it counts as one ball more)
'use strict';
(function () {
  if (window.SCF_BALLGUN) return;
  const SUCK_R = 4.5, SUCK_COS = Math.cos(0.36), SUCK_GAP = 0.11, IN_T = 0.22;   // reach (m), cone, one ball every ..s, flight into the funnel
  const SPEED = 46, GRAV = 5, LIFE = 3, BR = 0.086, GAP = 0.2, MAXN = 6;         // the shot: m/s, m/s², s, radius, s between shots, at most in the air
  const S = () => window.SCF_SAVE;
  // in your right hand: the item bar's choice (js/equip.js), or on a page with its own slots (the final fight) what it says in SCF_BALLGUN.hand()
  const inHand = () => (window.SCF_BALLGUN && window.SCF_BALLGUN.hand ? !!window.SCF_BALLGUN.hand() : !!window.Equip && window.Equip.sel() === 'ballgun');
  let here = null, hereAt = -1e9;
  function world() {
    const now = performance.now();
    if (here && now - hereAt < 2500) return here;
    const g = window.SCF_GRAPPLE && window.SCF_GRAPPLE.scene ? window.SCF_GRAPPLE.scene() : null;
    return g || null;
  }
  function ammo() { const s = S(), n = s && s.get('ballAmmo'); return typeof n === 'number' && n > 0 ? n | 0 : 0; }
  function setAmmo(n) { const s = S(); if (s) s.set('ballAmmo', Math.max(0, n | 0)); hudSet(); }

  /* ---------- sound ---------- */
  let ac = null, hum = null;
  function actx() { try { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); } if (ac.state === 'suspended') ac.resume(); return ac; } catch (e) { return null; } }
  function vol() { return window.SCF_SETTINGS && ac && ac.destination instanceof AudioDestinationNode ? +window.SCF_SETTINGS.get('vol') : 1; }   // (js/settings.js already puts the volume in front of the speakers; twice made these too quiet)
  function snd(kind) {
    const a = actx(); if (!a) return;
    try {
      const t = a.currentTime, o = a.createOscillator(), g = a.createGain(), v = vol(); o.connect(g); g.connect(a.destination);
      if (kind === 'in') { o.type = 'sine'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.07); g.gain.setValueAtTime(0.07 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.start(t); o.stop(t + 0.12); }
      else if (kind === 'fire') { o.type = 'sine'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.14); g.gain.setValueAtTime(0.16 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.start(t); o.stop(t + 0.2); noise(0.08, 1800, 0.07 * v); }
      else if (kind === 'hit') { o.type = 'triangle'; o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.09); g.gain.setValueAtTime(0.09 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.start(t); o.stop(t + 0.14); noise(0.05, 2600, 0.06 * v); }
      else if (kind === 'zap') { o.type = 'sawtooth'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.1); g.gain.setValueAtTime(0.05 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13); o.start(t); o.stop(t + 0.15); }   // a bolt swallowed
      else if (kind === 'bounce') { o.type = 'sine'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(240, t + 0.06); g.gain.setValueAtTime(0.05 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); o.start(t); o.stop(t + 0.1); }
      else { o.type = 'square'; o.frequency.value = 110; g.gain.setValueAtTime(0.03 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.start(t); o.stop(t + 0.1); }   // empty
    } catch (e) { /* sound is optional */ }
  }
  function noise(dur, f, gain) {
    const a = actx(); if (!a) return;
    try { const n = Math.ceil(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 0.8; g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(a.destination); s.start(); } catch (e) {}
  }
  function humSet(on) {   // the motor, while the right button is held
    const a = on ? actx() : ac; if (!a) return;
    try {
      if (!hum) {
        const n = a.sampleRate * 2, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = l * 3; }
        const s = a.createBufferSource(); s.buffer = b; s.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = a.createGain(); g.gain.value = 0;
        const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 118; const og = a.createGain(); og.gain.value = 0.18; o.connect(og); og.connect(f);
        s.connect(f); f.connect(g); g.connect(a.destination); s.start(); o.start(); hum = { g, f };
      }
      hum.g.gain.setTargetAtTime(on ? 0.11 * vol() : 0, a.currentTime, on ? 0.06 : 0.1);
      hum.f.frequency.setTargetAtTime(on ? 1500 : 600, a.currentTime, 0.2);
    } catch (e) {}
  }

  /* ---------- the count, low on the right, while it is in your hand ---------- */
  let hud = null;
  function hudBuild() {
    if (hud || !document.body) return;
    const st = document.createElement('style');
    // (user 2026-12-16) key hints like the size gun's and the grapple's: the same yellow tips in the same place, over the item bar
    // (bottom = --scf-tipb from js/hudtheme.js), always there while it is in your hand; the ammo count is the lowest tip
    st.textContent = "#ballgun{position:fixed;right:28px;bottom:var(--scf-tipb,150px);z-index:8;display:flex;flex-direction:column;align-items:flex-end;gap:3px;pointer-events:none;user-select:none;color:#fff;text-shadow:0 0 2px #000,1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000;font:400 13px/1 'SCF Pixel',Tahoma,Arial,sans-serif}"
      + "#ballgun[hidden]{display:none}#ballgun>span{display:inline-flex;align-items:center;padding:3px 0}"
      + "#ballgun kbd{display:inline-block;min-width:12px;margin:0 6px 0 0;padding:1px 5px;text-align:center;color:#000;text-shadow:none;background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080;font:600 11px/14px 'SCF Pixel',Tahoma,Arial,sans-serif}"
      + "#ballgun .am{gap:7px;padding:3px 0;font-weight:600;font-size:15px}#ballgun i{display:block;width:14px;height:14px;border-radius:50%;border:1px solid #000;background:conic-gradient(#d993c2 0 25%,#c4d232 0 50%,#7fe3a8 0 75%,#e8742e 0)}"
      + "#ballgun.zero .am{color:#8a8a8a}#ballgun.zero i{opacity:.35}"
      + "#ballgun .am.pop{animation:bg_pop .22s}@keyframes bg_pop{50%{transform:scale(1.18)}}";
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'ballgun'; hud.hidden = true;
    hud.innerHTML = '<span><kbd>LMB</kbd>Fire</span><span><kbd>RMB</kbd>Suck</span><span class="am"><i></i><b>0</b></span>'; document.body.appendChild(hud);
  }
  function hudSet(pop) {
    hudBuild(); if (!hud) return; const n = ammo();
    hud.hidden = !inHand() || !!window.SCF_BALLGUN.noBadge || !!(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy()); hud.querySelector('b').textContent = String(n); hud.classList.toggle('zero', n === 0);
    if (pop) { const a = hud.querySelector('.am'); a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); }
  }

  /* ---------- the balls in the air (flying in, flying out, the bits of a burst) ---------- */
  const mats = new Map(), geos = new Map(), fxs = new Map();
  function fxOf(W) {
    if (W.fx) return W.fx; let g = fxs.get(W.scene);
    if (!g) { g = new W.THREE.Group(); g.userData.scf = 'ballgun-fx'; W.scene.add(g); fxs.set(W.scene, g); }
    return g;
  }
  function geoOf(T) { let geo = geos.get(T); if (!geo) { geo = new T.SphereGeometry(1, 18, 12); geos.set(T, geo); } return geo; }
  function ballMesh(W, col, r) {
    const T = W.THREE; let m = mats.get(T); if (!m) { m = new Map(); mats.set(T, m); }
    let mat = m.get(col); if (!mat) { mat = new T.MeshStandardMaterial({ color: col, roughness: 0.32 }); m.set(col, mat); }
    const b = new T.Mesh(geoOf(T), mat); b.scale.setScalar(r); b.raycast = () => {}; b.castShadow = false; b.frustumCulled = false; return b;
  }
  const PAL = [0xd993c2, 0xc4d232, 0x7fe3a8, 0xe8742e, 0xe8eee8];
  let shots = [], ins = [], bits = [];
  function clearAll() { for (const a of [shots, ins, bits]) for (const s of a) if (s.m.parent) s.m.parent.remove(s.m); shots = []; ins = []; bits = []; }

  // the funnel's mouth in the world: low on the right of the view (where js/inspect.js draws it), a little ahead
  function muzzle(W, out) {
    const c = W.camera, T = W.THREE; c.updateMatrixWorld();
    const d = 0.5, th = Math.tan((c.fovEff || c.fov || 70) * Math.PI / 360), fl = W.flip && W.flip() ? -1 : 1;
    const p = new T.Vector3(0.4 * th * (c.aspect || 1.7) * d * fl, -0.36 * th * d, -d).applyMatrix4(c.matrixWorld);
    if (out) out.copy(p); return p;
  }

  /* ---------- sucking in ---------- */
  let suck = false, suckT = 0, fireT = 0;
  function suckStep(W, dt) {
    if (!W || !W.balls) return;
    suckT -= dt; if (suckT > 0) return;
    const T = W.THREE, c = W.camera, o = c.getWorldPosition(new T.Vector3()), d = c.getWorldDirection(new T.Vector3());
    // the nearest ball in the cone that the funnel can see (not through a wall: the scene's ray, or its meshes)
    let i = -1; const skip = new Set();
    for (let k = 0; k < 6; k++) {
      try { i = W.balls.near([o.x, o.y, o.z], [d.x, d.y, d.z], SUCK_R, SUCK_COS, skip); } catch (e) { i = -1; }
      if (i < 0) return;
      const a = W.balls.at(i), v = new T.Vector3(a[0] - o.x, a[1] - o.y, a[2] - o.z), L = v.length(); v.divideScalar(L || 1);
      let w = Infinity; try { w = rayWorld(W, o, v, L); } catch (e) {}
      if (w >= L - BR * 2) break;
      skip.add(i); i = -1;
    }
    if (i < 0) return;
    suckT = SUCK_GAP;
    let at = null, col = PAL[0]; try { at = W.balls.at(i); col = W.balls.colour(i); W.balls.take(i); } catch (e) { return; }
    const m = ballMesh(W, col, BR); m.position.set(at[0], at[1], at[2]); fxOf(W).add(m);
    ins.push({ m, W, t: 0, from: m.position.clone(), r: BR, col });
  }
  function insStep(dt) {
    for (const s of ins) {
      s.t += dt; const k = Math.min(1, s.t / IN_T), e = k * k, to = muzzle(s.W);
      s.m.position.copy(s.from).lerp(to, e); s.m.scale.setScalar(s.r * (1 - 0.7 * e));
      if (k >= 1) { s.done = true; if (s.m.parent) s.m.parent.remove(s.m); setAmmo(ammo() + 1); hudSet(true); snd(s.zap ? 'zap' : 'in'); kick = Math.max(kick, 0.35); gulp(s.col); }
    }
    ins = ins.filter((s) => !s.done);
  }

  /* ---------- firing ---------- */
  let kick = 0;
  function fire(W) {
    if (fireT > 0) return;
    if (ammo() <= 0) { snd('empty'); fireT = 0.25; return; }
    if (shots.length >= MAXN) { const o = shots.shift(); settle(o, o.m.position, o.v); if (o.m.parent) o.m.parent.remove(o.m); }
    const T = W.THREE, c = W.camera, o = c.getWorldPosition(new T.Vector3()), d = c.getWorldDirection(new T.Vector3()), p = muzzle(W);
    let far = 25; try { const r = W.strike ? W.strike(o, d, 60) : null, w = r ? r.t : W.strike ? Infinity : rayWorld(W, o, d, 60); if (w < far) far = Math.max(1.2, w); } catch (e) {}
    if (!W.strike && W.foes) try { for (const f of W.foes() || []) { const t = f ? segSphere(o, d, far, f, f.r || 0.5) : -1; if (t >= 0 && t < far) far = Math.max(1.2, t); } } catch (e) {}   // (it meets the middle of the view on what you aim at)
    const aim = o.clone().addScaledVector(d, far), v = aim.sub(p).normalize().multiplyScalar(SPEED);
    setAmmo(ammo() - 1); fireT = GAP; kick = 1; snd('fire');
    window.SCF_BALLGUN.firedAt = performance.now();
    // in a ball pit's room (user 2026-12-16) the ball is one of the room's own that was sucked up: it lands there again and can be taken again
    let spare = -1; if (W.balls && W.balls.spare && W.balls.land) { try { const busy = new Set(); for (const s of shots) if (s.spare >= 0) busy.add(s.spare); spare = W.balls.spare(busy); } catch (e) { spare = -1; } }
    let col = PAL[(Math.random() * PAL.length) | 0]; if (spare >= 0) try { col = W.balls.colour(spare); } catch (e) {}
    const m = ballMesh(W, col, BR); m.position.copy(p); fxOf(W).add(m);
    shots.push({ m, W, v, t: 0, col, hits: 0, spare });
  }
  function settle(s, p, v) {   // a pit room's ball, back among the others (bouncing off what it hit); true if it went back
    if (!(s.spare >= 0) || !s.W.balls || !s.W.balls.land) return false;
    try { s.W.balls.land(s.spare, [p.x, p.y, p.z], [v.x, v.y, v.z]); } catch (e) { return false; }
    s.spare = -1; return true;
  }
  const _rc = { r: null };
  function rayWorld(W, o, d, far) {
    if (W.ray) { const r = W.ray(o, d, far); return typeof r === 'number' ? r : Infinity; }
    const T = W.THREE; if (!_rc.r || _rc.T !== T) { _rc.r = new T.Raycaster(); _rc.T = T; }
    const rc = _rc.r; rc.set(o, d); rc.near = 0; rc.far = far; rc.camera = W.camera;   // (sprites need it)
    const fx = fxOf(W), hits = rc.intersectObjects(W.scene.children, true);
    for (const h of hits) {
      const ob = h.object; if (!ob.isMesh || ob.userData.noBall) continue;
      let vis = true, mine = false; for (let p = ob; p; p = p.parent) { if (!p.visible) { vis = false; break; } if (p === fx) { mine = true; break; } }
      if (!vis || mine) continue;
      const mt = Array.isArray(ob.material) ? ob.material[0] : ob.material; if (mt && (mt.visible === false || (mt.transparent && mt.opacity < 0.15))) continue;
      return h.distance;
    }
    return Infinity;
  }
  function segSphere(o, d, len, c, r) {   // where along o + d t (0..len) it first comes within r of c, or -1
    const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z, b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r;
    if (cc <= 0) return 0; const h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t >= 0 && t <= len ? t : -1;
  }
  function burst(W, p, col, n) {
    for (let k = 0; k < n; k++) {
      const m = ballMesh(W, col, BR * 0.32); m.position.copy(p); fxOf(W).add(m);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = 2 + Math.random() * 3, q = Math.sqrt(1 - u * u);
      bits.push({ m, v: new W.THREE.Vector3(Math.cos(a) * q * s, u * s + 1.5, Math.sin(a) * q * s), t: 0 });
    }
  }
  function shotsStep(dt) {
    for (const s of shots) {
      const W = s.W, T = W.THREE; s.t += dt; s.v.y -= GRAV * dt;
      const p = s.m.position, len = s.v.length() * dt; if (len < 1e-6) continue; const d = s.v.clone().normalize();
      let best = len, hit = null;
      if (W.strike) {   // the scene says what the ball meets on this stretch (its walls and its foes), all at once
        let r = null; try { r = W.strike(p, d, len + BR); } catch (e) { r = null; }
        if (r) { best = Math.max(0, Math.min(len, r.t - (r.wall ? BR : 0))); hit = r.wall ? 'wall' : r; }
      } else {
        let foes = []; try { foes = W.foes ? W.foes() || [] : []; } catch (e) { foes = []; }
        for (const f of foes) { if (!f) continue; const t = segSphere(p, d, len, f, (f.r || 0.5) + BR); if (t >= 0 && t <= best) { best = t; hit = f; } }
        let wall = Infinity; try { wall = rayWorld(W, p, d, len + BR); } catch (e) {}
        if (wall - BR < best) { best = Math.max(0, wall - BR); hit = 'wall'; }
      }
      if (hit) {
        p.addScaledVector(d, best);
        const back = s.v.clone().multiplyScalar(-0.22); back.y = Math.abs(back.y) + 0.8;   // it drops back off what it hit
        if (hit === 'wall') { if (!settle(s, p.clone().addScaledVector(d, -0.02), back)) burst(W, p, s.col, 6); snd('bounce'); }
        else { try { hit.hit(p.clone()); } catch (e) { console.warn('ballgun hit', e); } if (!settle(s, p.clone().addScaledVector(d, -0.05), back)) burst(W, p, s.col, 10); else burst(W, p, s.col, 4); snd('hit'); marker(!!hit.boss); }
        s.done = true; if (s.m.parent) s.m.parent.remove(s.m); continue;
      }
      p.addScaledVector(d, len); s.m.rotation.x += dt * 9;
      if (s.t > LIFE) { s.done = true; settle(s, p, s.v); if (s.m.parent) s.m.parent.remove(s.m); }
    }
    shots = shots.filter((s) => !s.done);
    for (const b of bits) { b.t += dt; b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); b.m.scale.setScalar(BR * 0.32 * Math.max(0.01, 1 - b.t / 0.45)); if (b.t > 0.45) { b.done = true; if (b.m.parent) b.m.parent.remove(b.m); } }
    bits = bits.filter((b) => !b.done);
  }
  let mk = null;
  function marker(boss) {   // the hit cross in the middle of the view, a moment
    if (!document.body) return;
    if (!mk) { mk = document.createElement('div'); mk.style.cssText = 'position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:9;pointer-events:none;opacity:0;transition:opacity .25s'; mk.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 3l5 5M19 3l-5 5M3 19l5-5M19 19l-5-5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>'; document.body.appendChild(mk); }
    mk.firstChild.firstChild.setAttribute('stroke', boss ? '#ffffff' : '#ff4a3a'); mk.style.transition = 'none'; mk.style.opacity = '1'; void mk.offsetWidth; mk.style.transition = 'opacity .3s'; mk.style.opacity = '0';
  }

  /* ---------- each frame ---------- */
  let last = 0, wasIn = false;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const hand = inHand(); if (hand !== wasIn) { wasIn = hand; hudSet(); if (!hand) { suck = false; humSet(false); } }
    const W = world();
    const quiet = !W || (window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) || (window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy()) || !document.pointerLockElement || (W && W.busy && W.busy());
    const frozen = window.SCF_WATCH && window.SCF_WATCH.frozen && window.SCF_WATCH.frozen();
    if (suck && (!hand || quiet)) { suck = false; humSet(false); }
    fireT = Math.max(0, fireT - dt); kick = Math.max(0, kick - dt * 5);
    if (suck && W) suckStep(W, dt);
    insStep(dt);
    if (!frozen) shotsStep(dt);
    for (const s of shots) if (s.W !== W) { s.done = true; if (s.m.parent) s.m.parent.remove(s.m); }   // (another scene now: they are gone)
    shots = shots.filter((s) => !s.done);
  }
  requestAnimationFrame(loop);

  // in your hand: left click fires, the right button held sucks. Caught on the way down (capture), before any scene's own click.
  addEventListener('mousedown', (e) => {
    if (!inHand() || !document.pointerLockElement || (e.button !== 0 && e.button !== 2)) return;
    if ((window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) || (window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy())) return;
    const W = world();
    if (e.button === 2 && W && !W.balls && !W.drinks) return;   // nothing to suck up here (the final fight): the right button stays the scene's own (the blink)
    e.preventDefault(); e.stopImmediatePropagation();
    if (!W || (W.busy && W.busy())) return;
    if (e.button === 0) fire(W); else { suck = true; suckT = 0; humSet(true); }
  }, true);
  addEventListener('mouseup', (e) => { if (e.button === 2 && suck) { suck = false; humSet(false); } }, true);
  addEventListener('contextmenu', (e) => { if (inHand()) e.preventDefault(); }, true);
  addEventListener('blur', () => { if (suck) { suck = false; humSet(false); } });
  addEventListener('wheel', () => setTimeout(() => hudSet(), 0), { passive: true });
  setInterval(() => { const h = inHand() && !window.SCF_BALLGUN.noBadge && !(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy()); if (hud && hud.hidden === h) hudSet(); }, 250);

  /* ---------- its look: a vacuum cleaner with a funnel for a head (forward is -z, real size in metres) ---------- */
  function model(T) {
    const g = new T.Group();
    const plastic = (c, r) => new T.MeshStandardMaterial({ color: c, roughness: r === undefined ? 0.42 : r, metalness: 0.02 });
    const body = plastic(0xe6e1d6, 0.38), trim = plastic(0x3a6fb4, 0.35), dark = plastic(0x2a2b2e, 0.6), hoseM = plastic(0x5f6f7a, 0.5);
    const funnelM = new T.MeshStandardMaterial({ color: 0xff7a2a, roughness: 0.3, metalness: 0.02, side: T.DoubleSide });
    // the funnel: wide mouth ahead, narrow end back on the hose. Its group turns about the narrow end, so a gulp flares the mouth.
    const fz0 = -0.44, fz1 = -0.24;
    const head = new T.Group(); head.position.z = fz1; g.add(head);
    const f = new T.Mesh(new T.CylinderGeometry(0.115, 0.03, fz1 - fz0, 36, 1, true), funnelM); f.rotation.x = -Math.PI / 2; f.position.z = (fz0 + fz1) / 2 - fz1; head.add(f);
    const lip = new T.Mesh(new T.TorusGeometry(0.115, 0.007, 8, 40), funnelM); lip.position.z = fz0 - fz1; head.add(lip);
    const throat = new T.Mesh(new T.CylinderGeometry(0.034, 0.034, 0.03, 20), dark); throat.rotation.x = Math.PI / 2; throat.position.z = 0.012; head.add(throat);
    // the hose: ribbed, a gentle bend down into the box
    const curve = new T.CatmullRomCurve3([new T.Vector3(0, 0, fz1 + 0.02), new T.Vector3(0.0, -0.01, -0.13), new T.Vector3(0.0, -0.035, -0.04), new T.Vector3(0, -0.05, 0.02)]);
    g.add(new T.Mesh(new T.TubeGeometry(curve, 40, 0.024, 12, false), hoseM));
    const ribs = [];
    for (let k = 1; k < 14; k++) { const t = k / 14, p = curve.getPointAt(t), tg = curve.getTangentAt(t); const r = new T.Mesh(new T.TorusGeometry(0.025, 0.0045, 6, 16), hoseM); r.position.copy(p); r.lookAt(p.clone().add(tg)); r.userData.t = t; g.add(r); ribs.push(r); }
    // the lump that runs down the hose into the box after each gulp
    const bulge = new T.Mesh(new T.SphereGeometry(0.037, 14, 10), hoseM); bulge.visible = false; g.add(bulge);
    // the box, with a handle on top and a ball window on the side (in a group about its middle, so it can give a little bump)
    const box = new T.Group(); box.position.set(0, -0.06, 0.11); g.add(box);
    const put = (m, x, y, z) => { m.position.set(x, y + 0.06, z - 0.11); box.add(m); return m; };
    put(new T.Mesh(new T.BoxGeometry(0.13, 0.12, 0.2), body), 0, -0.06, 0.11);
    put(new T.Mesh(new T.BoxGeometry(0.134, 0.03, 0.204), trim), 0, -0.085, 0.11);
    const cap = put(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.02, 20), trim), 0, -0.05, 0.005); cap.rotation.x = Math.PI / 2;
    for (const z of [0.05, 0.17]) put(new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.05, 10), dark), 0, 0.02, z);
    const hd = put(new T.Mesh(new T.CylinderGeometry(0.013, 0.013, 0.15, 12), dark), 0, 0.045, 0.11); hd.rotation.x = Math.PI / 2;
    const win = put(new T.Mesh(new T.CircleGeometry(0.034, 24), new T.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 })), 0.0655, -0.055, 0.12); win.rotation.y = Math.PI / 2;
    const inBox = PAL.slice(0, 3).map((c, k) => { const b = put(new T.Mesh(new T.SphereGeometry(0.012, 12, 8), plastic(c, 0.3)), 0.058, -0.065 + (k % 2) * 0.016, 0.105 + k * 0.014); b.userData.p0 = b.position.clone(); return b; });
    put(new T.Mesh(new T.BoxGeometry(0.016, 0.03, 0.012), trim), 0, 0.03, 0.065);   // the trigger, under the handle
    g.userData.tip = new T.Vector3(0, 0, fz0);
    g.userData.bg = { head, glow: funnelM, curve, bulge, ribs, box, inBox };
    return g;
  }

  /* ---------- the gulp: what the one in your hand does as something goes in ---------- */
  let gulpAt = -1e9, gulpCol = 0xffffff;
  function gulp(col) { gulpAt = performance.now(); gulpCol = col; }
  const GULP = 420;   // ms: the mouth flares, a light in it, the lump down the hose, the box bumps and the balls in its window jump
  function anim(g, now) {
    const u = g && (g.userData.bg || (g.children[0] && g.children[0].userData.bg)); if (!u) return;
    now = now || performance.now();
    const k = (now - gulpAt) / GULP, on = k >= 0 && k < 1;
    // the mouth: a quick flare open, then it settles (and, while the motor runs, a small shiver)
    const fl = on ? Math.sin(Math.min(1, k / 0.45) * Math.PI) * 0.24 : 0, sh = suck ? 0.012 : 0;
    u.head.scale.set(1 + fl + Math.sin(now * 0.11) * sh, 1 + fl + Math.cos(now * 0.13) * sh, 1 - fl * 0.35);
    u.head.rotation.z = suck ? Math.sin(now * 0.07) * 0.03 : 0;
    // the funnel lights up a moment in the colour of what went in (a ball's, or a bolt's red)
    const gk = on ? Math.max(0, 1 - k / 0.4) : 0; u.glow.emissive.setHex(gulpCol).multiplyScalar(gk * 0.55);
    // the lump down the hose, and the ribs it passes swell
    const ht = on ? (k - 0.12) / 0.5 : -1;
    if (ht > 0 && ht < 1) { u.bulge.visible = true; u.bulge.position.copy(u.curve.getPointAt(ht)); } else u.bulge.visible = false;
    for (const r of u.ribs) { const d = ht > 0 && ht < 1 ? Math.max(0, 1 - Math.abs(r.userData.t - ht) / 0.12) : 0; r.scale.setScalar(1 + d * 0.3); }
    // the box: a bump as it lands, the balls in the window hop
    const bk = on && k > 0.6 ? Math.sin((k - 0.6) / 0.4 * Math.PI) : 0;
    u.box.scale.set(1 + bk * 0.07, 1 - bk * 0.05, 1 + bk * 0.07);
    u.inBox.forEach((b, i) => { b.position.copy(b.userData.p0); b.position.y += bk * 0.012 * (1 + (i % 2) * 0.6); });
  }

  /* ---------- bolts and lasers: held in front of the funnel while it sucks, they go in (each one is a ball more to fire, user 2026-12-16) ---------- */
  const SHOT_R = 7, SHOT_COS = Math.cos(0.55);
  let shotMat = null;
  function drink(p, col, far) {   // a scene asks, for a bolt at p (or a laser from p, far = how far it reaches): does the funnel take it?
    if (!suck || !inHand() || !p) return false;
    const W = world(); if (!W || !W.drinks || (W.busy && W.busy())) return false;
    const T = W.THREE, c = W.camera, o = c.getWorldPosition(new T.Vector3()), d = c.getWorldDirection(new T.Vector3());
    const v = new T.Vector3(p.x - o.x, p.y - o.y, p.z - o.z), L = v.length(); if (L > (far || SHOT_R) || L < 1e-4) return false;
    if (v.dot(d) / L < SHOT_COS) return false;
    col = col || 0xff4a20;
    if (!shotMat || shotMat.T !== T) { shotMat = new T.MeshBasicMaterial({ color: new T.Color(6, 1.2, 0.35), transparent: true, blending: T.AdditiveBlending, depthWrite: false }); shotMat.T = T; }
    const m = new T.Mesh(geoOf(T), shotMat); m.raycast = () => {}; m.frustumCulled = false; m.scale.setScalar(0.07);
    m.position.copy(L > SHOT_R ? o.clone().addScaledVector(v, SHOT_R / L) : v.add(o)); fxOf(W).add(m);
    ins.push({ m, W, t: 0, from: m.position.clone(), r: 0.07, col, zap: true });
    return true;
  }
  window.SCF_BALLGUN = {
    here(W) { if (W && W.scene && W.camera) { here = W; hereAt = performance.now(); } },
    ammo, give(n) { setAmmo(ammo() + (n | 0)); }, model, anim, drink, sucking: () => suck && inHand(), world, hand: null, noBadge: false, firedAt: 0, kick: () => kick, clear: clearAll,
  };
  if (window.Equip) window.Equip.define('ballgun', {});
  function defineInspect() {
    if (!window.SCF_INSPECT) return false;
    window.SCF_INSPECT.define('ballgun', { name: 'Ball launcher', desc: 'This thing is way better than a gun.', d: 0.95, look: [0.35, 0.9, 0], model, held: true, hold: [0.1, 0.3, 0.05], hs: 0.3, anim });
    return true;
  }
  if (!defineInspect()) { const iv = setInterval(() => { if (defineInspect()) clearInterval(iv); }, 200); setTimeout(() => clearInterval(iv), 20000); }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => hudSet()); else hudSet();
})();
