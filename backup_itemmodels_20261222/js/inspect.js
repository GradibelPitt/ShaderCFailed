// Looking at the things you carry, up close (window.SCF_INSPECT). The hospital's way of picking things up (js/hospital.js), for every
// carried thing in the game (the user, 2026-12-09: "do it for all items"): what you pick up lifts out of the world, flies to your face and
// turns slowly, with its name and what it is under it; E takes it, and it drops into the item bar in the lower right. I looks at what is
// in your hand again (I or E puts it away). The mouse turns it. While it is up close the game hears no keys and no clicks.
// Also the left hand: a thing put in the left hand (js/equip.js Equip.setLeft, chosen in the G book) is drawn held low on the left.
//
// A plain script. js/equip.js loads it on every page that carries things; pages without the item bar load it themselves (blacktower.html).
// It draws on a canvas of its own, over the game's picture, with its own three.js renderer (three comes from the page's import map),
// so it works the same over the ray-marched levels and the three.js scenes, and the thing never goes into a wall.
//
//   SCF_INSPECT.pickup(id, opts)  pick a thing up: opts.from (the Object3D it was in the world) or opts.at ({x,y,z}, a point) with
//                                 opts.camera (the scene's camera) say where it flies from; opts.onTaken() runs once it is put away.
//   SCF_INSPECT.view(id)          look at a thing you already have (I does this for the thing in your hand)
//   SCF_INSPECT.busy()            true while a thing is up close (a scene that falls or fights holds still while this is true)
//   SCF_INSPECT.after(fn)         run fn once nothing is up close any more (now, if nothing is)
//   SCF_INSPECT.define(id, def)   a thing of the scene's own: { name, desc, d (how far from the eye), look ([x, y, z] turn), model(THREE) }
//   SCF_INSPECT.held = fn         what I looks at (default: the thing in your right hand, Equip.sel()); SCF_INSPECT.canLook = fn, false = I does nothing
'use strict';
(function () {
  if (window.SCF_INSPECT) return;
  const ITEMS = {
    grapple: { name: 'Cursor', desc: 'An arrow pointer you can hold, pixel by pixel. Its point bites into the taped edges.', d: 0.42, look: [1.25, 0.5, 0], model: grappleModel, held: true },
    watch: { name: 'Pocket watch', desc: 'Gold, still warm. It ticks, and its hands run on from 4:17.', d: 0.36, look: [0.2, -0.35, 0], model: watchModel },
    gun: { name: 'Size gun', desc: 'A toy ray gun, light as a straw.', d: 0.24, look: [0.2, 1.2, 0], model: sizeGunModel, held: true, hold: [0.12, 0.5, 0.06], hs: 1.4 },
    socket: { name: 'Power strip', desc: 'Four sockets and a long grey cable. The plug is worn, as if it was pulled out many times.', d: 0.62, look: [0.75, 0.35, 0.1], model: socketModel },
    pump: { name: 'Air pump', desc: 'A hand pump for beach toys and paddling pools. The hose still smells of new plastic.', d: 0.78, look: [0.12, 0.5, 0], model: pumpModel },
    rocket: { name: 'Inflatable rocket', desc: 'A blow-up toy rocket, taller than a child. It squeaks when you hold it.', d: 2.1, look: [0.12, 0.6, -0.3], model: rocketModel },
  };
  if (window.SCF_BOOK) for (const k in ITEMS) window.SCF_BOOK.bindItem(k, ITEMS[k]);   // names + descriptions: source/book/00_items/text.js (user 2026-12-16)
  const S = { mode: 'off', id: null, k: 0, dur: 0.6, rx: 0, ry: 0, lt: 0, from: null, to: null, taking: false, onTaken: null, after: [], down: new Map() };
  let T = null, R = null, SC = null, CAM = null, cv = null, veil = null, txt = null, loading = null, failed = false, lastDraw = false;
  const mdl = {}, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ---------------- the canvas, the words, the dark behind ---------------- */
  function dom() {
    if (cv || !document.body) return;
    const st = document.createElement('style');
    st.textContent = "#scfInspCv{position:fixed;inset:0;width:100vw;height:100vh;z-index:6;pointer-events:none;display:none}#scfInspCv.up{z-index:32}"
      + "#scfInspVeil{position:fixed;inset:0;z-index:31;background:#000;opacity:0;pointer-events:none;transition:opacity .35s}"
      + "#scfInsp{position:fixed;left:50%;bottom:6%;transform:translateX(-50%);z-index:33;width:min(520px,86vw);box-sizing:border-box;padding:3px;text-align:left;pointer-events:none;user-select:none;color:#000;opacity:0;transition:opacity .25s;background:#c0c0c0;border:2px solid;border-color:#dfdfdf #000 #000 #dfdfdf;box-shadow:inset -1px -1px #808080,inset 1px 1px #fff,0 10px 30px rgba(0,0,0,.5);font:400 15px/1.4 'SCF Pixel',Tahoma,Arial,sans-serif}"
      + "#scfInsp .n{padding:3px 6px 4px;color:#fff;background:linear-gradient(90deg,#000080,#1084d0);font:600 15px/1.1 'SCF Pixel',Tahoma,Arial,sans-serif}"
      + "#scfInsp .d{margin:3px 0 0;padding:8px 10px;background:#fff;border:2px solid;border-color:#808080 #fff #fff #808080}"
      + "#scfInsp .k{display:flex;gap:16px;justify-content:flex-start;padding:6px 4px 3px;font:400 13px/1 'SCF Pixel',Tahoma,Arial,sans-serif}"
      + "#scfInsp kbd{display:inline-block;margin-right:6px;padding:1px 5px;color:#000;background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080;font:600 11px/14px 'SCF Pixel',Tahoma,Arial,sans-serif}#scfInsp .m{opacity:.7}";
    document.head.appendChild(st);
    cv = document.createElement('canvas'); cv.id = 'scfInspCv'; document.body.appendChild(cv);
    veil = document.createElement('div'); veil.id = 'scfInspVeil'; document.body.appendChild(veil);
    txt = document.createElement('div'); txt.id = 'scfInsp'; document.body.appendChild(txt);
  }
  // this canvas covers the whole screen and is drawn every frame while a hand holds something: no more than about 1440 lines' worth of pixels
  const sharp = () => Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.7e6 / Math.max(1, innerWidth * innerHeight)));
  function load() {
    if (loading) return loading;
    loading = import('three').then(async (m) => {
      T = m; dom();
      R = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
      R.setPixelRatio(sharp()); R.setSize(innerWidth, innerHeight, false); R.setClearColor(0x000000, 0);
      R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
      SC = new T.Scene(); CAM = new T.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 20); CAM.userData.fovUser = false; CAM.updateProjectionMatrix();
      SC.add(new T.HemisphereLight(0xfff4e6, 0x505660, 1.6));
      const sun = new T.DirectionalLight(0xffffff, 2.6); sun.position.set(-0.7, 1.1, 0.9); SC.add(sun);
      const rim = new T.DirectionalLight(0xcfdcff, 1.2); rim.position.set(0.9, 0.3, -1); SC.add(rim);
      try { const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'); const pm = new T.PMREMGenerator(R); SC.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } catch (e) { /* plain lights are enough */ }
      addEventListener('resize', () => { if (!R) return; R.setPixelRatio(sharp()); R.setSize(innerWidth, innerHeight, false); CAM.aspect = innerWidth / innerHeight; CAM.updateProjectionMatrix(); });
      requestAnimationFrame(loop);
    }).catch((e) => { failed = true; console.warn('inspect: no three', e); });
    return loading;
  }
  function model(id) {
    if (mdl[id] && !(mdl[id].userData.old && window.SCF_PIXCURSOR)) return mdl[id];
    if (mdl[id]) { SC.remove(mdl[id]); delete mdl[id]; }   // (built before js/pixcursor.js had loaded: build it again)
    const it = ITEMS[id]; if (!it || !T) return null;
    let m = null; try { m = it.model ? it.model(T) : null; } catch (e) { console.warn('inspect model', id, e); }
    if (!m) m = iconModel(it);
    const g = new T.Group(); g.add(m); g.visible = false; SC.add(g);
    const bx = new T.Box3().setFromObject(m), c = bx.getCenter(new T.Vector3()), sz = bx.getSize(new T.Vector3()); m.position.sub(c);   // it turns about its middle
    g.userData.size = Math.max(0.05, sz.x, sz.y, sz.z); g.userData.tip = (m.userData.tip ? m.userData.tip.clone().add(m.position) : new T.Vector3());
    m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
    g.userData.old = !!m.userData.old; mdl[id] = g; return g;
  }

  /* ---------------- poses ---------------- */
  function lookPose(p, q) {
    const it = ITEMS[S.id]; p.set(0, it.d * 0.07, -it.d);   // (a little above the middle: the words are below)
    q.setFromEuler(new T.Euler(it.look[0] + S.rx, it.look[1] + S.ry + Math.sin(S.lt * 0.7) * 0.22, it.look[2]));
  }
  function leftPose(id, p, q, t) {   // held low on the left, a little in from the edge (the health bar has the corner)
    const it = ITEMS[id], d = 0.55, a = CAM.aspect, h = Math.tan(25 * Math.PI / 180) * d;
    p.set(-h * a * 0.6, -h * 0.52 + Math.sin(t * 1.3) * 0.003, -d);
    q.setFromEuler(new T.Euler(it.look[0] * 0.6, it.look[1] + 0.5, it.look[2] + 0.12));
  }
  let handOut = false, caughtAt = -1e9;
  // Every thing in a hand is drawn here, on this canvas over the page, whatever the scene is (user 2026-12-15: the size gun, the pump and the
  // power strip vanished from the hand in the level-select hall). A scene never draws carried things itself, except the ones listed in OWN,
  // which a scene draws with its own arms (the Black Tower's and the sewer's pistol). A new scene gets the hands by loading js/equip.js;
  // tools/check_hands.js lists any game page that does not.
  const OWN = { pistol: 1 };
  function known(id) {   // a thing js/equip.js knows but nobody gave a model here: its icon on a plate (iconModel), so a hand is never empty
    if (!id || id === 'none' || OWN[id]) return null;
    if (!ITEMS[id]) { const e = window.Equip && window.Equip.ITEMS && window.Equip.ITEMS[id]; if (!e) return null; ITEMS[id] = { name: e.name || id, desc: '', d: 0.4, look: [0.2, 0.5, 0] }; if (window.SCF_BOOK) window.SCF_BOOK.bindItem(id, ITEMS[id]); }
    return ITEMS[id].own ? null : ITEMS[id];
  }
  const handS = (id, g) => ITEMS[id].hs || (ITEMS[id].held ? HELD_S : Math.min(1, 0.2 / g.userData.size));   // (the left hand's size for things that are not pointed)
  function rightPlain(id, p, q, t) {   // a thing that does not point (no tip): held low on the right, the left hand's pose mirrored
    const it = ITEMS[id], d = 0.55, a = CAM.aspect, h = Math.tan(25 * Math.PI / 180) * d;
    p.set(h * a * 0.5, -h * 0.4 + Math.sin(t * 1.3 + 1) * 0.003, -d);   // (above the item bar, js/equip.js)
    q.setFromEuler(new T.Euler(it.look[0] * 0.6, it.look[1] - 0.5, it.look[2] - 0.12));
    API.tip = null;
  }
  const HELD_S = 0.5;   // the launcher in your hand is drawn at half its size, so it stays in the corner
  function rightPose(g, p, q, t, id) {   // held low on the right, point forward and up toward the middle; its point at SCF_INSPECT.tip on the screen
    const fired = Math.max(window.SCF_GRAPPLE && window.SCF_GRAPPLE.firedAt || 0, window.SCF_BALLGUN && window.SCF_BALLGUN.firedAt || 0);
    const rec = fired ? clamp(1 - (performance.now() - fired) / 260, 0, 1) : 0;
    const walk = window.SCF_GRAPPLE && window.SCF_GRAPPLE.busy && window.SCF_GRAPPLE.busy() ? 0 : 1;
    const hold = (id && ITEMS[id] && ITEMS[id].hold) || [0.95, 0.42, 0.18];   // (hold: a thing's own turn in the hand, ITEMS[id].hold; the launcher's is the default)
    q.setFromEuler(new T.Euler(hold[0] + rec * (id === 'ballgun' ? 0.12 : 0.35), hold[1] + Math.sin(t * 0.9) * 0.02 * walk, hold[2]));
    const tipAt = screenAt(innerWidth * 0.7, innerHeight * (0.68 + Math.sin(t * 1.7) * 0.004 * walk), 0.42);
    tipAt.z += rec * 0.05;
    p.copy(g.userData.tip).multiplyScalar((id && ITEMS[id] && ITEMS[id].hs) || HELD_S).applyQuaternion(q).negate().add(tipAt);
    API.tip = { x: innerWidth * 0.7, y: innerHeight * 0.68, at: performance.now() };
  }
  function screenAt(x, y, d) {   // a point on the screen (pixels) at a distance in front of the eye, in the overlay camera's space
    const h = Math.tan(CAM.fov * Math.PI / 360) * d;
    return new T.Vector3((x / innerWidth * 2 - 1) * h * CAM.aspect, (1 - y / innerHeight * 2) * h, -d);
  }
  function startFrom(opts) {   // where a thing just picked up starts: the spot on the screen where it lay, at about its distance
    const it = ITEMS[S.id];
    try {
      const cam = opts && opts.camera; let wp = null;
      if (opts && opts.from && opts.from.isObject3D) { opts.from.updateWorldMatrix(true, true); const b = new T.Box3().setFromObject(opts.from); wp = b.isEmpty() ? new T.Vector3().setFromMatrixPosition(opts.from.matrixWorld) : b.getCenter(new T.Vector3()); }
      else if (opts && opts.at) wp = new T.Vector3(opts.at.x, opts.at.y, opts.at.z);
      if (cam && wp) {
        cam.updateMatrixWorld(); const c = wp.applyMatrix4(cam.matrixWorldInverse);
        if (c.z < -0.05) {
          const th = Math.tan((cam.fovEff || cam.fov || 60) * Math.PI / 360), nx = c.x / (-c.z * th * (cam.aspect || CAM.aspect)), ny = c.y / (-c.z * th);
          const d = clamp(-c.z, 0.3, 3), p = screenAt((nx + 1) / 2 * innerWidth, (1 - ny) / 2 * innerHeight, d);
          const k = Math.tan(CAM.fov * Math.PI / 360) / th;
          return { p, s: clamp(k * d / -c.z, 0.15, 2), spin: 1.4 };
        }
      }
    } catch (e) { /* from below */ }
    return { p: new T.Vector3(0.05, -0.35, -0.7), s: 0.6, spin: 1.0 };
  }
  function barSpot() {   // the lower right, where the item bar is
    const b = document.getElementById('equip'), r = b && !b.hidden ? b.getBoundingClientRect() : null;
    return screenAt(r && r.width ? r.right - 26 : innerWidth - 54, r && r.height ? r.bottom - 26 : innerHeight - 50, 0.7);
  }

  /* ---------------- up close ---------------- */
  function begin(id, mode, from, onTaken) {
    S.id = id; S.mode = 'in'; S.taking = mode === 'take'; S.k = 0; S.dur = S.taking ? 0.6 : 0.35; S.rx = 0; S.ry = 0; S.lt = 0; S.from = from; S.onTaken = onTaken || null;
    for (const k in mdl) mdl[k].visible = false;
    if (!model(id)) { S.mode = 'off'; finish(); return; }
    letGo(); cv.classList.add('up'); veil.style.opacity = '0.6'; words(false); bar(false);
    sound(S.taking ? 'pick' : 'look');
  }
  function words(on) {
    if (!txt) return; if (!on) { txt.style.opacity = '0'; return; }
    const it = ITEMS[S.id];
    txt.innerHTML = '<div class="n">' + it.name + '</div><div class="d">' + (it.desc || '') + '</div><div class="k">'
      + (S.taking ? '<span><kbd>E</kbd>Take</span>' : '<span><kbd>I</kbd>Put away</span>') + '</div>';
    txt.style.opacity = '1';
  }
  function close() {   // E (taking it) or I (putting it away)
    if (S.mode !== 'look' && S.mode !== 'in') return;
    const p = new T.Vector3(), q = new T.Quaternion(); lookPose(p, q);
    S.from = { p, q, s: 1 }; S.to = S.taking ? { p: barSpot(), s: 0.12 } : { p: new T.Vector3(0.22, -0.42, -0.6), s: 0.35 };
    S.mode = 'out'; S.k = 0; S.dur = S.taking ? 0.45 : 0.32; words(false); veil.style.opacity = '0';
    sound(S.taking ? 'take' : 'away');
  }
  function finish() {
    S.mode = 'off'; if (cv) cv.classList.remove('up'); if (veil) veil.style.opacity = '0'; words(false); bar(true);
    const f = S.onTaken; S.onTaken = null; if (S.taking) { try { window.Equip && window.Equip.refresh(); } catch (e) {} }
    if (f) try { f(); } catch (e) { console.warn(e); }
    const a = S.after.splice(0); for (const fn of a) try { fn(); } catch (e) { console.warn(e); }
  }
  function bar(on) { const b = document.getElementById('equip'); if (b) { b.style.visibility = on ? '' : 'hidden'; if (on && S.taking) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } } }
  function letGo() {   // nobody keeps walking or firing: every scene lets go of held keys on blur (as when the G book opens)
    try { for (const [code, key] of S.down) document.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true })); } catch (e) {}
    S.down.clear(); try { window.dispatchEvent(new Event('blur')); } catch (e) {}
    try { document.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); document.dispatchEvent(new MouseEvent('mouseup', { button: 2, bubbles: true })); } catch (e) {}
  }

  /* ---------------- each frame ---------------- */
  const tmp = {};
  let prevT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - (prevT || now)) / 1000); prevT = now;
    if (!tmp.p) { tmp.p = new T.Vector3(); tmp.q = new T.Quaternion(); tmp.p2 = new T.Vector3(); tmp.q2 = new T.Quaternion(); }
    const gOpen = !!(window.SCF_G && window.SCF_G.isOpen());
    if (S.mode !== 'off' && gOpen) { if (S.mode === 'in' || S.mode === 'look') close(); S.k = 1; }   // the book opened over it: put it away at once
    for (const k in mdl) mdl[k].visible = false;
    let draw = false, keepCv = false;
    if (S.mode !== 'off') {
      S.lt += dt; S.k = Math.min(1, S.k + dt / S.dur);
      const g = mdl[S.id], e = ease(S.k); let s = 1;
      if (S.mode === 'in') {
        lookPose(tmp.p2, tmp.q2); const q0 = tmp.q2.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(0, S.from.spin || 1, 0.3)));
        tmp.p.copy(S.from.p).lerp(tmp.p2, e); tmp.q.copy(q0).slerp(tmp.q2, e); s = S.from.s + (1 - S.from.s) * e;
        if (S.taking) tmp.p.y += Math.sin(S.k * Math.PI) * 0.05;
        if (S.k >= 1) { S.mode = 'look'; words(true); }
      } else if (S.mode === 'look') { lookPose(tmp.p, tmp.q); }
      else {   // out
        tmp.p.copy(S.from.p).lerp(S.to.p, e); tmp.q.copy(S.from.q); s = 1 + (S.to.s - 1) * e;
        if (S.k >= 1) finish();
      }
      if (S.mode !== 'off') { g.visible = true; g.position.copy(tmp.p); g.quaternion.copy(tmp.q); g.scale.setScalar(Math.max(0.001, s)); draw = true; }
    }
    // the left hand
    const E = window.Equip, L = S.mode === 'off' && E && E.left ? E.left() : null;
    if (L && known(L) && !gOpen && !hidden() && !(API.leftBusy && API.leftBusy()) && !(window.SCF_LEFTBUSY && window.SCF_LEFTBUSY())) {   // (leftBusy / window.SCF_LEFTBUSY: the scene has put something of its own in that hand, a ball, the moon)
      const g = model(L); if (g) { leftPose(L, tmp.p, tmp.q, now / 1000); g.visible = true; g.position.copy(tmp.p); g.quaternion.copy(tmp.q); g.scale.setScalar(Math.min(1, 0.2 / g.userData.size)); draw = true; }
    }
    // the right hand: whatever is in it (pointed things, ITEMS[id].held, aim their tip at SCF_INSPECT.tip), while nothing is up close
    const Rh = S.mode === 'off' && E && E.sel ? E.sel() : null;
    if (Rh && known(Rh) && Rh !== L && !gOpen && !hidden() && !(API.hideRight && API.hideRight())) {
      const g = model(Rh);
      if (g) {   // while the pointer is out on its line (js/grapple.js, js/satellite.js) the hand is empty; caught again, it pops back in
        if (ITEMS[Rh].held) rightPose(g, tmp.p, tmp.q, now / 1000, Rh); else rightPlain(Rh, tmp.p, tmp.q, now / 1000);
        const out = !!(window.SCF_GRAPPLE && window.SCF_GRAPPLE.out && window.SCF_GRAPPLE.out());
        if (out) handOut = true; else if (handOut) { handOut = false; caughtAt = now; }
        const c = clamp((now - caughtAt) / 160, 0, 1), sc = handS(Rh, g) * (0.7 + 0.3 * c + Math.sin(c * Math.PI) * 0.08);   // (hs: a thing's own size in the hand)
        if (!out) { g.visible = true; g.position.copy(tmp.p); g.quaternion.copy(tmp.q); g.scale.setScalar(sc); draw = true; if (ITEMS[Rh].anim) try { ITEMS[Rh].anim(g, now); } catch (e) {} }   // (anim: a thing that moves in the hand, the ball launcher's gulp)
        else keepCv = true;   // (the hand is empty for a moment: the canvas stays up, empty, rather than being hidden and shown again each shot)
      }
    } else API.tip = null;
    if (draw || keepCv) { if (!lastDraw) cv.style.display = 'block'; R.render(SC, CAM); draw = true; }
    else if (lastDraw) { R.clear(); cv.style.display = 'none'; }
    lastDraw = draw;
  }
  function hidden() {   // the left hand is not drawn over screens that are not the world
    if (window.SCF_LOADING && window.SCF_LOADING.active) return true;
    const pc = document.getElementById('pcos'); if (pc && !pc.hidden) return true;
    return !!(window.SCF_INSPECT.hideLeft && window.SCF_INSPECT.hideLeft());
  }

  /* ---------------- keys and the mouse ---------------- */
  const active = () => S.mode !== 'off';
  const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
  function canLook() {
    if (window.SCF_G && window.SCF_G.isOpen()) return false;
    if (window.SCF_LOADING && window.SCF_LOADING.active) return false;
    if (!document.pointerLockElement) return false;
    const pc = document.getElementById('pcos'); if (pc && !pc.hidden) return false;
    return !(API.canLook && API.canLook() === false);
  }
  addEventListener('keydown', (e) => {
    if (!active()) {
      if (!typing(e)) S.down.set(e.code, e.key);
      if (e.code === 'KeyI' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e) && canLook()) {
        const h = API.held ? API.held() : (window.Equip ? window.Equip.sel() : null), id = h && (h.id || h);
        if (id && ITEMS[id]) { e.stopImmediatePropagation(); e.preventDefault(); view(id); }
      }
      return;
    }
    if (e.code === 'KeyG') return;   // the book still opens (and puts the thing away)
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.repeat) return;
    if (S.taking ? (e.code === 'KeyE' || e.code === 'KeyI' || e.code === 'Escape') : (e.code === 'KeyI' || e.code === 'KeyE' || e.code === 'Escape')) close();
    else if (e.code === 'KeyR' && ITEMS[S.id].read) ITEMS[S.id].read();
  }, true);
  addEventListener('keyup', (e) => { S.down.delete(e.code); }, true);
  addEventListener('blur', () => S.down.clear());
  addEventListener('mousemove', (e) => {
    if (!active()) return; e.stopImmediatePropagation();
    if (S.mode === 'look') { S.ry += (e.movementX || 0) * 0.006; S.rx = clamp(S.rx + (e.movementY || 0) * 0.006, -1.3, 1.3); }
  }, true);
  for (const ev of ['mousedown', 'click', 'dblclick', 'wheel', 'pointerdown']) addEventListener(ev, (e) => { if (active() && !(e.target && e.target.closest && e.target.closest('#gmenu'))) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  addEventListener('contextmenu', (e) => { if (active()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  /* ---------------- a little sound (a soft lift, a click into the bar) ---------------- */
  let ac = null;
  function sound(kind) {
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); } if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      const f = { pick: [520, 780, 0.2], look: [440, 560, 0.12], take: [880, 1320, 0.1], away: [600, 420, 0.1] }[kind] || [600, 600, 0.1];
      o.type = 'triangle'; o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + f[2]);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.04, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + f[2] + 0.12);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + f[2] + 0.15);
    } catch (e) { /* sound is optional */ }
  }

  /* ---------------- the API ---------------- */
  function pickup(id, opts) {
    opts = opts || {};
    if (!ITEMS[id] || failed) { if (opts.onTaken) opts.onTaken(); return; }
    const go = () => { if (!T) { if (opts.onTaken) opts.onTaken(); return; } if (active()) { S.after.push(() => pickup(id, Object.assign({}, opts, { from: null, at: null }))); return; } begin(id, 'take', startFrom(opts), opts.onTaken); };
    if (T) go(); else load().then(go);
  }
  function view(id) {
    if (!ITEMS[id] || active()) return;
    const go = () => { if (!T || active()) return; begin(id, 'view', { p: new T.Vector3(0.22, -0.42, -0.6), s: 0.35, spin: 0.6 }); };
    if (T) go(); else load().then(go);
  }
  const API = window.SCF_INSPECT = {
    ITEMS, pickup, view, busy: active, held: null, canLook: null, hideLeft: null, hideRight: null, leftBusy: null, tip: null,
    after(fn) { if (active()) S.after.push(fn); else fn(); },
    define(id, def) { if (!id || !def) return; ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (window.SCF_BOOK) window.SCF_BOOK.bindItem(id, ITEMS[id]); if (mdl[id] && def.model) { SC.remove(mdl[id]); delete mdl[id]; } },
    close() { if (active()) close(); },
    // The same model as in the hand, for a scene to put in its world (user 2026-12-15: the store's pump was red on the shelf and blue in the
    // hand; one model for each thing, wherever it is). world(id, THREE, { fit, base, ready }) gives a Group at once and fills it with the
    // model as soon as this file can build it (this file may load a moment after a module scene): fit = its largest side in metres,
    // base = stand it on y 0 (else it is centred), ready(group) once it is in. A thing with no model of its own here stays empty.
    world(id, THREE, o) {
      o = o || {}; const g = new THREE.Group(); g.userData.item = id;
      const fill = () => {
        const it = ITEMS[id]; if (!it || !it.model) return true; if (!T) T = THREE;
        let m = null; try { m = it.model(T); } catch (e) { console.warn('inspect world', id, e); return true; } if (!m) return true;
        const bx = new T.Box3().setFromObject(m), sz = bx.getSize(new T.Vector3()), c = bx.getCenter(new T.Vector3()), k = o.fit ? o.fit / Math.max(1e-4, sz.x, sz.y, sz.z) : 1;
        m.position.set(-c.x * k, o.base ? -bx.min.y * k : -c.y * k, -c.z * k); m.scale.setScalar(k); g.add(m);
        m.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
        if (o.ready) try { o.ready(g); } catch (e) { console.warn(e); }
        return true;
      };
      fill(); return g;
    },
    _state: S,
  };
  // load early, when the page is quiet, and build every model once, so the first pick-up does not stall on building shaders
  const warm = () => load().then(() => { if (!T) return; try { for (const id in ITEMS) { const g = model(id); if (g) g.visible = true; } R.compile(SC, CAM); for (const id in mdl) mdl[id].visible = false; } catch (e) {} });
  if (document.readyState === 'complete') setTimeout(warm, 1500); else addEventListener('load', () => setTimeout(warm, 1500));

  /* ================= the models (real sizes, in metres; forward is -z) ================= */
  function std(c, r, m, o) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o || {})); }
  function put(g, geo, mat, x, y, z, rx, ry, rz) { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; }
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  function iconModel(it) {   // a thing with no model of its own: its line icon, cut out of a thin plate
    const g = new T.Group(), tex = canvasTex(256, 256, (x, w) => { x.fillStyle = '#1b1a1c'; x.fillRect(0, 0, w, w); x.strokeStyle = '#e8dcd8'; x.lineWidth = 12; x.lineCap = 'round'; x.strokeRect(16, 16, w - 32, w - 32); x.fillStyle = '#e8dcd8'; x.font = "600 30px 'Segoe UI', sans-serif"; x.textAlign = 'center'; x.fillText(String(it.name || '').toUpperCase(), w / 2, w / 2 + 10); });
    put(g, new T.BoxGeometry(0.12, 0.12, 0.006), [std(0x1b1a1c, 0.5, 0.3), std(0x1b1a1c, 0.5, 0.3), std(0x1b1a1c, 0.5, 0.3), std(0x1b1a1c, 0.5, 0.3), std(0xffffff, 0.6, 0, { map: tex }), std(0x1b1a1c, 0.5, 0.3)]);
    return g;
  }
  function grappleModel() {   // the old desktop arrow pointer in 3D pixels (js/pixcursor.js); the older launcher below if that file is missing
    if (window.SCF_PIXCURSOR) return window.SCF_PIXCURSOR.build(T, { s: 0.011 });
    const g = new T.Group(), body = std(0x2b2d31, 0.45, 0.6), dark = std(0x141416, 0.7, 0.1), steel = std(0xb9bec4, 0.25, 1), tape = std(0xe0692a, 0.6, 0), wire = std(0x8b8f94, 0.35, 0.9);
    put(g, new T.BoxGeometry(0.05, 0.065, 0.22), body, 0, 0, 0);                                     // the body
    put(g, new T.BoxGeometry(0.036, 0.11, 0.045), dark, 0, -0.075, 0.06, 0.28);                       // the grip
    put(g, new T.TorusGeometry(0.026, 0.005, 8, 20, Math.PI), dark, 0, -0.04, 0.0, 0, Math.PI / 2, Math.PI);   // the trigger guard
    put(g, new T.CylinderGeometry(0.019, 0.022, 0.13, 20), steel, 0, 0.004, -0.16, Math.PI / 2);        // the barrel
    put(g, new T.CylinderGeometry(0.026, 0.026, 0.012, 20), tape, 0, 0.004, -0.11, Math.PI / 2);        // a band of orange tape
    put(g, new T.ConeGeometry(0.022, 0.05, 16), steel, 0, 0.004, -0.25, -Math.PI / 2);                  // the claw's head
    for (let i = 0; i < 3; i++) {                                                                        // three prongs, curled back
      const a = i / 3 * Math.PI * 2, arm = new T.Group(); arm.position.set(0, 0.004, -0.235); arm.rotation.z = a; g.add(arm);
      put(arm, new T.BoxGeometry(0.006, 0.006, 0.05), steel, 0, 0.022, -0.012, -0.6);
      put(arm, new T.BoxGeometry(0.006, 0.006, 0.026), steel, 0, 0.04, 0.008, 0.9);
    }
    put(g, new T.CylinderGeometry(0.032, 0.032, 0.03, 24), dark, 0.04, 0.0, 0.03, 0, 0, Math.PI / 2);    // the reel on its side
    put(g, new T.TorusGeometry(0.026, 0.006, 8, 28), wire, 0.04, 0.0, 0.03, 0, Math.PI / 2, 0);
    put(g, new T.BoxGeometry(0.008, 0.012, 0.09), steel, 0, 0.038, -0.03);                               // a sight rail
    g.userData.old = true; return g;
  }
  function watchHands(T, W, R, z) {   // real hands (user 2026-12-16): they run on from 4:17, the second hand ticking, and stand still while time is stopped (js/watch.js)
    const C = window.SCF_WCLK || (window.SCF_WCLK = { t: (4 * 60 + 17) * 60, at: 0, step() { const now = performance.now() / 1000; if (this.at && now > this.at && !(window.SCF_WATCH && window.SCF_WATCH.frozen && window.SCF_WATCH.frozen())) this.t += Math.min(0.1, now - this.at); this.at = now; return this.t; } });
    const ink = new T.MeshStandardMaterial({ color: 0x2a2318, roughness: 0.5, metalness: 0.2 }), red = new T.MeshStandardMaterial({ color: 0x9a1c12, roughness: 0.5 });
    const mk = (len, w, m, back) => { const p = new T.Group(); p.position.z = z; const h = new T.Mesh(new T.BoxGeometry(w, len + back, 0.0006), m); h.position.y = (len - back) / 2; p.add(h); W.add(p); return p; };
    const hr = mk(R * 0.41, R * 0.05, ink, R * 0.06), mn = mk(R * 0.64, R * 0.032, ink, R * 0.08), sc = mk(R * 0.78, R * 0.012, red, R * 0.16);
    const cap = new T.Mesh(new T.CylinderGeometry(R * 0.055, R * 0.055, 0.0014, 16), ink); cap.rotation.x = Math.PI / 2; cap.position.z = z + 0.0005; W.add(cap);
    cap.onBeforeRender = () => { const t = C.step(), TAU = Math.PI * 2; sc.rotation.z = -(Math.floor(t) % 60) / 60 * TAU; mn.rotation.z = -(t / 60 % 60) / 60 * TAU; hr.rotation.z = -(t / 3600 % 12) / 12 * TAU; };
  }
  function watchModel() {   // the same watch as on the stand in Relay 0417 (js/satellite.js), face toward +z
    const g = new T.Group(), R0 = 0.05, gold = std(0xd4a94e, 0.28, 1, { emissive: 0x3a2508, emissiveIntensity: 0.12 });
    put(g, new T.CylinderGeometry(R0, R0, 0.016, 48), gold, 0, 0, 0, Math.PI / 2);
    put(g, new T.TorusGeometry(R0 - 0.002, 0.0045, 10, 48), gold, 0, 0, 0.008); put(g, new T.TorusGeometry(R0 - 0.002, 0.0045, 10, 48), gold, 0, 0, -0.008);
    const dial = canvasTex(256, 256, (x) => {
      x.fillStyle = '#efe6cf'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.strokeStyle = '#2a2318'; x.lineWidth = 3; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke();
      for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r0 = i % 5 ? 104 : 96; x.lineWidth = i % 5 ? 1.5 : 4; x.beginPath(); x.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0); x.lineTo(128 + Math.sin(a) * 111, 128 - Math.cos(a) * 111); x.stroke(); }
      x.fillStyle = '#2a2318'; x.font = 'bold 28px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      [['XII', 0], ['III', 3], ['VI', 6], ['IX', 9]].forEach(([t, h]) => { const a = h / 12 * Math.PI * 2; x.fillText(t, 128 + Math.sin(a) * 76, 128 - Math.cos(a) * 76); });
      x.font = '11px Georgia,serif'; x.fillText('S-0417', 128, 168); x.beginPath(); x.arc(128, 92, 14, 0, 7); x.lineWidth = 1; x.stroke();
      const hand = (a, len, w) => { x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); x.stroke(); };
    });
    put(g, new T.CircleGeometry(R0 - 0.005, 48), std(0xffffff, 0.5, 0, { map: dial, emissive: 0x332c20, emissiveIntensity: 0.25 }), 0, 0, 0.0085);
    watchHands(T, g, R0 - 0.005, 0.0093);
    const glass = put(g, new T.SphereGeometry(R0 - 0.004, 32, 8, 0, Math.PI * 2, 0, 0.5), std(0xffffff, 0.02, 0.3, { transparent: true, opacity: 0.12, depthWrite: false }), 0, 0, 0.004, Math.PI / 2); glass.scale.set(1, 0.45, 1);
    put(g, new T.CylinderGeometry(0.006, 0.006, 0.014, 12), gold, 0, R0 + 0.006, 0); put(g, new T.CylinderGeometry(0.009, 0.009, 0.008, 16), gold, 0, R0 + 0.016, 0);
    put(g, new T.TorusGeometry(0.016, 0.0025, 8, 24), gold, 0, R0 + 0.034, 0);
    for (let i = 0; i < 5; i++) put(g, new T.TorusGeometry(0.006, 0.0016, 6, 12), gold, 0.006 * Math.sin(i * 0.5), R0 + 0.055 + i * 0.0095, -0.0002 * i * i, 0, i % 2 ? Math.PI / 2 : 0, 0);
    return g;
  }
  function sizeGunModel() {   // the toy ray gun that hung in the water in the playroom maze (js/playroom.js)
    const g = new T.Group(), M = (c, e) => std(c, 0.45, 0.05, e ? { emissive: c, emissiveIntensity: e } : null);
    put(g, new T.CapsuleGeometry(0.015, 0.06, 6, 16), M(0x4fc3b0), 0, 0.012, 0, Math.PI / 2);                 // body
    put(g, new T.BoxGeometry(0.022, 0.045, 0.026), M(0xe0692a), 0, -0.016, 0.026, 0.32);                       // grip
    put(g, new T.BoxGeometry(0.031, 0.008, 0.04), M(0xfff8dc), 0, 0.026, 0.004);                                // stripe on top
    put(g, new T.ConeGeometry(0.02, 0.03, 20, 1, true), std(0xd993c2, 0.4, 0.05, { side: T.DoubleSide }), 0, 0.012, -0.056, -Math.PI / 2);   // flared muzzle
    for (const z of [-0.022, -0.006]) put(g, new T.TorusGeometry(0.017, 0.0028, 8, 24), M(0xfff8dc), 0, 0.012, z);
    put(g, new T.SphereGeometry(0.008, 16, 12), M(0x9fffe4, 1.4), 0, 0.012, -0.07);                             // the tip, glowing
    g.userData.tip = new T.Vector3(0, 0.012, -0.078);   // (held like the ball launcher: its muzzle toward the middle, user 2026-12-16)
    return g;
  }
  function socketModel() {   // a power strip: four sockets, a red switch, the cable and its plug
    const g = new T.Group(), white = std(0xe9e6df, 0.55, 0), dark = std(0x1a1a1a, 0.6, 0), red = std(0xc0281c, 0.4, 0, { emissive: 0x801010, emissiveIntensity: 0.4 }), cable = std(0x8e9092, 0.6, 0), brass = std(0xc9a457, 0.3, 1);
    put(g, new T.BoxGeometry(0.3, 0.042, 0.062), white, 0, 0, 0);
    for (let i = 0; i < 4; i++) { const x = -0.09 + i * 0.055; put(g, new T.CylinderGeometry(0.019, 0.019, 0.004, 24), std(0xdcd8cf, 0.6, 0), x, 0.022, 0); put(g, new T.BoxGeometry(0.004, 0.003, 0.01), dark, x - 0.007, 0.0245, 0); put(g, new T.BoxGeometry(0.004, 0.003, 0.01), dark, x + 0.007, 0.0245, 0); }
    put(g, new T.BoxGeometry(0.022, 0.012, 0.03), red, 0.128, 0.026, 0);
    const pts = [new T.Vector3(-0.15, 0, 0), new T.Vector3(-0.22, -0.01, 0.03), new T.Vector3(-0.26, -0.03, 0.11), new T.Vector3(-0.2, -0.04, 0.17), new T.Vector3(-0.1, -0.03, 0.16)];
    put(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.005, 8), cable);
    const plug = new T.Group(); plug.position.set(-0.07, -0.03, 0.155); plug.rotation.y = -Math.PI / 2 + 0.2; g.add(plug);
    put(plug, new T.BoxGeometry(0.036, 0.026, 0.04), std(0x55575a, 0.5, 0), 0, 0, 0);
    for (const x of [-0.008, 0.008]) put(plug, new T.CylinderGeometry(0.0025, 0.0025, 0.018, 8), brass, x, 0, -0.028, Math.PI / 2);
    return g;
  }
  function pumpModel() {   // a hand air pump: the barrel on a foot plate, a T handle, a hose
    const g = new T.Group(), blue = std(0x2f6fc0, 0.45, 0.05), grey = std(0x2a2b2e, 0.6, 0.1), steel = std(0xc2c6cc, 0.25, 1), hose = std(0x1e1f22, 0.7, 0);
    put(g, new T.CylinderGeometry(0.028, 0.028, 0.34, 24), blue, 0, 0, 0);
    put(g, new T.CylinderGeometry(0.031, 0.031, 0.02, 24), grey, 0, 0.17, 0); put(g, new T.CylinderGeometry(0.031, 0.034, 0.03, 24), grey, 0, -0.165, 0);
    put(g, new T.CylinderGeometry(0.006, 0.006, 0.12, 12), steel, 0, 0.23, 0);                                  // the rod
    put(g, new T.CapsuleGeometry(0.012, 0.1, 4, 12), grey, 0, 0.295, 0, 0, 0, Math.PI / 2);                      // the handle
    put(g, new T.BoxGeometry(0.15, 0.012, 0.07), grey, 0, -0.186, 0);                                            // the foot plate
    const pts = [new T.Vector3(0.028, -0.15, 0), new T.Vector3(0.07, -0.16, 0.02), new T.Vector3(0.1, -0.1, 0.05), new T.Vector3(0.09, 0.02, 0.06), new T.Vector3(0.06, 0.08, 0.05)];
    put(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.006, 8), hose);
    put(g, new T.CylinderGeometry(0.008, 0.005, 0.025, 10), steel, 0.06, 0.09, 0.05);                            // the nozzle
    return g;
  }
  function rocketModel() {   // a blow-up toy rocket, shiny vinyl with puffy seams
    const g = new T.Group(), red = std(0xcf4424, 0.22, 0, { envMapIntensity: 1.3 }), white = std(0xe6dfcc, 0.22, 0, { envMapIntensity: 1.3 }), orange = std(0xdc621a, 0.22, 0, { envMapIntensity: 1.3 }), yellow = std(0xeec41c, 0.22, 0, { envMapIntensity: 1.3 }), navy = std(0x262243, 0.3, 0);   // (the bounce house's rocket colours, js/bounce.js, user 2026-12-15)
    const prof = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = t * 1.3, r = t < 0.7 ? 0.2 + Math.sin(t / 0.7 * Math.PI / 2) * 0.02 : 0.22 * Math.cos((t - 0.7) / 0.3 * Math.PI / 2); prof.push(new T.Vector2(Math.max(0.002, r * (1 + 0.03 * Math.sin(i * 1.7))), y)); }
    put(g, new T.LatheGeometry(prof, 40), white, 0, -0.65, 0);
    put(g, new T.SphereGeometry(0.205, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.38), red, 0, 0.32, 0).scale.set(1, 1.2, 1);   // the red nose
    put(g, new T.TorusGeometry(0.205, 0.018, 10, 40), orange, 0, -0.1, 0, Math.PI / 2);                           // an orange band
    for (let i = 0; i < 4; i++) { const w = new T.Group(); w.rotation.y = i * Math.PI / 2; g.add(w);                // four portholes: a yellow rim, pale glass
      put(w, new T.TorusGeometry(0.062, 0.016, 10, 30), yellow, 0, 0.1, 0.226);
      put(w, new T.CircleGeometry(0.052, 30), std(0x8ed0d6, 0.08, 0.2, { emissive: 0x204048, emissiveIntensity: 0.25 }), 0, 0.1, 0.234); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, f = new T.Group(); f.rotation.y = a; g.add(f); const fin = put(f, new T.CapsuleGeometry(0.035, 0.22, 4, 10), orange, 0, -0.5, 0.25, 0.5, 0, 0); fin.scale.set(0.45, 1, 1.3); }
    put(g, new T.CylinderGeometry(0.12, 0.16, 0.08, 24), navy, 0, -0.68, 0);                                       // the nozzle
    put(g, new T.CylinderGeometry(0.012, 0.012, 0.03, 10), white, 0.19, -0.3, 0.06, 0, 0, Math.PI / 2);           // the valve
    return g;
  }
})();
