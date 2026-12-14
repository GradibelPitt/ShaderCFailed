// The pocket watch's two powers, anywhere it is carried (window.SCF_WATCH). A plain script: js/equip.js loads it, pages without
// equip.js (blacktower.html) load it themselves. The final boss fight (js/finalboss.js) keeps its own copy of both powers; this one
// matches it: the same times (stop 5 s then 15 s to charge, rewind
// 3 s back over 1.2 s then 7 s to charge, health not given back), the same sounds, the same look (cold blue still world, the tape).
//
// Unlocked by the watch: save watch, items has 'watch', Admin allItems, or ?watch on the address. Without it nothing shows.
// Used like any carried thing (the user, 2026-12-08: only the final fight has hotkeys): turn the mouse wheel until the watch is in
// your hand, then left click stops time, right click rewinds. On pages with the item bar (js/equip.js) the watch is its 'watch' item;
// (ownHand: a scene without an item bar swaps its gun and the watch with the wheel. Unused since 2026-12-13: the Black Tower now puts
// its pistol in the item bar through Equip.scene, js/towercombat.js.)
//
// A scene joins in one of two ways, and only scenes that join show the two slots:
//   SCF_WATCH.join({ stop, snap, load, canUse, anchor })   then SCF_WATCH.frame(dt) once a frame while the game runs
//     stop     true if the time stop does something here (the scene reads SCF_WATCH.frozen() and holds its foes, shots, obstacles)
//     snap()   numbers that say where you are (x, y, z, and anything else the scene needs back); load(arr) puts you there again
//     canUse() false in cutscenes, lifts, scripted moments, menus, dying: both powers end at once and the keys do nothing
//     anchor() the element the slots sit to the left of (default: the item bar #equip)
//     ownHand  true where there is no item bar: the wheel puts the watch in your hand and back (SCF_WATCH.held() says which)
//     frame() returns true while the rewind is carrying you: skip your own walking that frame.
//   SCF_WATCH.walk(pos, vel, dt)   for a scene that only walks: called at the top of its walking code (beside SCF_PULL), rewind only.
//     Returns true while rewinding (return from the walking code). Not called = not in your hands (a cutscene): nothing works.
// Also: frozen() (time stop on), inv() (rewinding: take no damage), ft(t) (a clock that stood still during stops), cancel() (end
// both, forget the path: on death, respawn, teleport), clear() (forget the path only).
'use strict';
(function () {
  if (window.SCF_WATCH) return;
  const TS = { dur: 5, cd: 15 }, RW = { back: 3, cd: 7, dur: 1.2, every: 0.05 };
  const st = { own: false, o: null, seen: -1e9, ts: 0, tsCD: 0, rw: null, rwCD: 0, hist: [], histT: 0, lost: 0, tickN: 0, wave: 9, simple: null };
  const now = () => performance.now() / 1000;
  function has() {
    try { if (/[?&]watch\b/.test(location.search)) return true; const v = window.SCF_SAVE; if (!v) return false; const it = v.get('items'); return !!(v.get('watch') || v.get('allItems') || (Array.isArray(it) && it.includes('watch'))); } catch (e) { return false; }
  }
  const active = () => !!st.o && now() - st.seen < 1.0;
  const usable = () => active() && has() && !(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) && (!st.o.canUse || !!st.o.canUse());

  /* ---------------- sound (the boss fight's, js/fb_audio.js tsOn / tsOff / tick / deny, and its tape) ---------------- */
  let AC = null, OUT = null, NB = null;
  function ac() {
    try {
      if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createGain(); OUT.connect(AC.destination); }
      if (AC.state === 'suspended') AC.resume();
      OUT.gain.value = window.SCF_SETTINGS ? +window.SCF_SETTINGS.get('vol') : 1;
      return AC.state === 'running' ? AC : null;
    } catch (e) { return null; }
  }
  function noise() { if (NB) return NB; const n = AC.sampleRate * 1.2; NB = AC.createBuffer(1, n, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return NB; }
  function tone(vol, type, f0, f1, dur, delay) {
    const a = ac(); if (!a) return; const t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(OUT); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(vol, dur, type, f, q) {
    const a = ac(); if (!a) return; const t = a.currentTime, s = a.createBufferSource(); s.buffer = noise(); const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(OUT); s.start(t); s.stop(t + dur + 0.05);
  }
  function whoosh(up) {
    const a = ac(); if (!a) return; const t = a.currentTime, s = a.createBufferSource(); s.buffer = noise(); const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(up ? 300 : 1500, t); f.frequency.exponentialRampToValueAtTime(up ? 1600 : 250, t + 0.8);
    const e = a.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.5, t + 0.35); e.gain.exponentialRampToValueAtTime(0.0001, t + 1.0); s.connect(f); f.connect(e); e.connect(OUT); s.start(t); s.stop(t + 1.1);
  }
  const SND = {
    on() { tone(0.5, 'sine', 1800, 60, 1.4); tone(0.25, 'triangle', 900, 45, 1.6); burst(0.6, 0.9, 'bandpass', 2000, 0.8); tone(0.2, 'sine', 1318, 1318, 2.5, 0.05); },
    off() { tone(0.35, 'sine', 60, 1400, 0.7); whoosh(true); },
    tick() { tone(0.12, 'square', 2200, 2100, 0.03); },
    deny() { tone(0.12, 'square', 220, 200, 0.12); tone(0.1, 'square', 180, 170, 0.14, 0.13); },
    tape(d) {
      const a = ac(); if (!a) return; const t = a.currentTime;
      const o = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(2400, t + d * 0.8); o.frequency.exponentialRampToValueAtTime(900, t + d);
      lfo.frequency.value = 13; lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency);
      const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.08); g.gain.setValueAtTime(0.09, t + d - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
      o.connect(f); f.connect(g); g.connect(OUT); o.start(t); lfo.start(t); o.stop(t + d + 0.1); lfo.stop(t + d + 0.1);
      for (const at of [0, d]) { const c = a.createOscillator(), cg = a.createGain(); c.type = 'square'; c.frequency.setValueAtTime(140, t + at); c.frequency.exponentialRampToValueAtTime(50, t + at + 0.06); cg.gain.setValueAtTime(0.08, t + at); cg.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.09); c.connect(cg); cg.connect(OUT); c.start(t + at); c.stop(t + at + 0.1); }
      whoosh(false);
    },
  };

  /* ---------------- on the screen: the two slots (the boss fight's #fbSlots .ts and .rw), the stopped world, the tape ---------------- */
  let H = null;
  function build() {
    if (H || !document.body) return;
    const css = document.createElement('style');
    css.textContent = "#scfW{position:fixed;right:28px;bottom:24px;z-index:8;display:none;gap:8px;align-items:flex-end;pointer-events:none;user-select:none;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)}"
      + "#scfW .s{position:relative;width:52px;height:52px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,230,220,.12);background:rgba(10,8,10,.35);transition:border-color .15s}"
      + "#scfW svg{display:block;overflow:visible}#scfW .key{position:absolute;left:3px;top:2px;font:600 10px/1 'Segoe UI',system-ui,sans-serif;color:#e8dcd8;opacity:.75}"
      + "#scfW .cdn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 17px/1 'Segoe UI',system-ui,sans-serif;color:#fff;text-shadow:0 0 4px #000,0 0 2px #000}"
      + "#scfW .ts{color:#9fe0ff}#scfW .ts.cool{color:#c08a80}#scfW .ts.cool svg,#scfW .rw.cool svg{opacity:.3}#scfW .ts.act{color:#d8f4ff;border-color:rgba(160,220,255,.8);box-shadow:0 0 12px rgba(120,200,255,.35)}"
      + "#scfW.in .s{border-color:rgba(255,230,220,.6)}#scfW .rw{color:#f0d9a8}#scfW .rw .bar{position:absolute;left:4px;right:4px;bottom:4px;height:2px;background:#f0d9a8;transform-origin:left}"
      + "#scfStop{position:fixed;inset:0;z-index:4;pointer-events:none;opacity:0;transition:opacity .25s;backdrop-filter:grayscale(.88) contrast(1.06) brightness(1.04);-webkit-backdrop-filter:grayscale(.88) contrast(1.06) brightness(1.04);background:radial-gradient(ellipse at center,rgba(60,130,190,.10) 30%,rgba(20,60,110,.42) 100%)}"
      + "#scfStop.on{opacity:1}#scfStop i{position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;border:2px solid rgba(190,235,255,.55);opacity:0}"
      + "#scfStop.go i{animation:scfRing 1.1s ease-out forwards}@keyframes scfRing{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(260)}}"
      + "#scfVHS{position:fixed;inset:0;z-index:9;pointer-events:none;opacity:0;transition:opacity .12s;font-family:'VCR OSD Mono','Courier New',ui-monospace,monospace;color:#f4f4f4;text-shadow:2px 0 rgba(255,40,60,.75),-2px 0 rgba(40,200,255,.75);backdrop-filter:contrast(1.25) saturate(1.5);-webkit-backdrop-filter:contrast(1.25) saturate(1.5)}"
      + "#scfVHS.on{opacity:1}#scfVHS .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 2px,rgba(255,255,255,.03) 2px 4px);mix-blend-mode:multiply}"
      + "#scfVHS .trk{position:absolute;left:0;right:0;height:9vh;top:-10vh;background:linear-gradient(transparent,rgba(255,255,255,.16) 40%,rgba(255,255,255,.08) 60%,transparent);filter:blur(1px)}"
      + "#scfVHS.on .trk{animation:scfTrk .55s linear infinite}@keyframes scfTrk{from{top:105vh}to{top:-10vh}}"
      + "#scfVHS .lbl{position:absolute;left:5vw;top:7vh;font-size:clamp(24px,3vw,44px);letter-spacing:.12em}#scfVHS.on .tri{animation:scfBl .3s steps(1) infinite}@keyframes scfBl{50%{opacity:0}}"
      + "#scfVHS .tc{position:absolute;right:5vw;top:7vh;font-size:clamp(16px,1.6vw,24px);letter-spacing:.08em}"
      + "#scfFl{position:fixed;inset:0;z-index:9;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(255,220,150,0) 25%,rgba(255,215,140,.4) 100%)}";
    document.head.appendChild(css);
    const box = document.createElement('div'); box.id = 'scfW';
    box.innerHTML = '<div class="s ts"><b class="key">LMB</b><b class="cdn"></b><svg width="38" height="42" viewBox="0 0 38 42"><circle cx="19" cy="3.2" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="17.2" y="5.4" width="3.6" height="3.4" rx=".6" fill="currentColor"/><circle cx="19" cy="24" r="14.5" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2.2"/><circle class="prog" cx="19" cy="24" r="14.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 19 24)"/><g stroke="currentColor" stroke-width="1.2" opacity=".7"><line x1="19" y1="12.5" x2="19" y2="14.6"/><line x1="30.5" y1="24" x2="28.4" y2="24"/><line x1="19" y1="35.5" x2="19" y2="33.4"/><line x1="7.5" y1="24" x2="9.6" y2="24"/></g><line class="hand" x1="19" y1="24" x2="19" y2="15.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><line x1="19" y1="24" x2="24" y2="26.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="19" cy="24" r="1.4" fill="currentColor"/></svg></div>'
      + '<div class="s rw"><b class="key">RMB</b><b class="cdn"></b><svg width="34" height="34" viewBox="0 0 34 34"><path d="M8.2 11.5A11 11 0 1 1 6 18.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M8.8 4.8v7.2h7.2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 12.5l8 5-8 5z" fill="currentColor"/></svg><i class="bar"></i></div>';
    document.body.appendChild(box);
    const stop = document.createElement('div'); stop.id = 'scfStop'; stop.innerHTML = '<i></i>'; document.body.appendChild(stop);
    const vhs = document.createElement('div'); vhs.id = 'scfVHS'; vhs.innerHTML = '<div class="scan"></div><div class="trk"></div><div class="lbl"><span class="tri">&#9664;&#9664;</span> REWIND</div><div class="tc">TAPE -00:00:03.00</div>'; document.body.appendChild(vhs);
    const fl = document.createElement('div'); fl.id = 'scfFl'; document.body.appendChild(fl);
    H = { box, ts: box.querySelector('.ts'), rw: box.querySelector('.rw'), stop, vhs, fl, tc: vhs.querySelector('.tc'), placeT: 0 };
  }
  const cdn = (el, v) => { const t = v > 0 ? String(Math.ceil(v)) : ''; const c = el.querySelector('.cdn'); if (c.textContent !== t) c.textContent = t; };
  function place() {
    let a = null; try { a = st.o && st.o.anchor ? st.o.anchor() : document.querySelector('#equip:not([hidden]) .row'); } catch (e) {}
    let right = 28; if (a && a.offsetParent !== null) { const r = a.getBoundingClientRect(); if (r.width > 0) right = Math.round(innerWidth - r.left + 8); }
    H.box.style.right = right + 'px';
  }
  function hud(dt) {
    if (!H) build(); if (!H) return;
    const show = active() && has() && (held() || st.ts > 0 || !!st.rw);
    H.box.style.display = show ? 'flex' : 'none'; H.box.classList.toggle('in', held());
    H.ts.style.display = st.o && st.o.stop ? '' : 'none';
    if (!show) { H.stop.classList.remove('on'); return; }
    if ((H.placeT -= dt) <= 0) { H.placeT = 0.5; place(); }
    const act = st.ts > 0, cool = !act && st.tsCD > 0, k = act ? st.ts / TS.dur : cool ? 1 - st.tsCD / TS.cd : 1;
    H.ts.classList.toggle('act', act); H.ts.classList.toggle('cool', cool);
    H.ts.querySelector('.prog').setAttribute('stroke-dasharray', (k * 100).toFixed(1) + ' 100');
    cdn(H.ts, act ? st.ts : cool ? st.tsCD : 0); cdn(H.rw, st.rwCD);
    const kr = 1 - st.rwCD / RW.cd; H.rw.classList.toggle('cool', kr < 1); H.rw.querySelector('.bar').style.transform = 'scaleX(' + kr.toFixed(3) + ')';
    H.stop.classList.toggle('on', act);
  }

  /* ---------------- the powers ---------------- */
  function endStop(quiet) { if (st.ts > 0) { st.ts = 0; st.tsCD = TS.cd; if (!quiet) SND.off(); } }
  function endRewind() { if (st.rw) { st.rw = null; if (H) H.vhs.classList.remove('on'); } }
  function useStop() {
    if (!st.o || !st.o.stop) return;
    if (st.ts > 0 || st.tsCD > 0) { SND.deny(); return; }
    st.ts = TS.dur; st.tickN = Math.ceil(TS.dur); SND.on();
    if (H) { H.stop.classList.remove('go'); void H.stop.offsetWidth; H.stop.classList.add('go'); }
  }
  function useRewind() {
    if (st.rw) return; if (st.rwCD > 0) { SND.deny(); return; }
    st.rwCD = RW.cd;
    if (st.hist.length < Math.round(RW.back / RW.every) + 1) {   // nothing that far back yet: a flash where you are
      whoosh(false); if (H) { const f = H.fl; f.style.transition = 'none'; f.style.opacity = '1'; void f.offsetWidth; f.style.transition = 'opacity .4s'; f.style.opacity = '0'; }
      return;
    }
    st.rw = { t: 0, path: st.hist.slice().reverse() }; st.hist = []; SND.tape(RW.dur); if (H) H.vhs.classList.add('on');
    try { if (window.SCF_GRAPPLE) window.SCF_GRAPPLE.drop(); } catch (e) {}   // a grapple line lets go
    try { st.o.onRewind && st.o.onRewind(); } catch (e) {}
  }
  function rewindStep(dt) {
    const R = st.rw; R.t += dt; const k = Math.min(1, R.t / RW.dur), u = (1 - Math.pow(1 - k, 2)) * (R.path.length - 1), i = Math.floor(u), f = u - i;
    const a = R.path[i], b = R.path[Math.min(i + 1, R.path.length - 1)], out = a.map((v, j) => v + (b[j] - v) * f);
    try { st.o.load(out, k >= 1); } catch (e) {}
    if (H) { const tc = Math.max(0, RW.back * (1 - k)); H.tc.textContent = 'TAPE -00:00:' + String(Math.ceil(tc)).padStart(2, '0') + '.' + String(Math.floor((tc % 1) * 30)).padStart(2, '0'); }
    if (k >= 1) endRewind();
  }
  function frame(dt) {
    if (!st.o) return false; st.seen = now(); dt = Math.min(dt || 0, 0.1);
    const ok = usable();
    if (!ok) { endStop(false); endRewind(); st.hist = []; }
    if (st.ts > 0) { st.ts -= dt; st.lost += dt; if (Math.ceil(st.ts) < st.tickN) { st.tickN = Math.ceil(st.ts); if (st.tickN > 0) SND.tick(); } if (st.ts <= 0) { st.ts = 0; st.tsCD = TS.cd; SND.off(); } }
    else if (st.tsCD > 0) st.tsCD = Math.max(0, st.tsCD - dt);
    if (!st.rw) st.rwCD = Math.max(0, st.rwCD - dt);
    hud(dt);
    if (st.rw) { rewindStep(dt); return true; }
    if (ok) { st.histT += dt; if (st.histT >= RW.every) { st.histT = 0; try { st.hist.push(st.o.snap().slice()); } catch (e) {} const max = Math.round(RW.back / RW.every) + 1; if (st.hist.length > max) st.hist.splice(0, st.hist.length - max); } }
    return false;
  }
  function join(o) { st.o = Object.assign({ stop: false }, o); st.simple = null; build(); }
  function walk(pos, vel, dt, o) {
    if (!st.simple || st.o !== st.simple.o) {
      const sm = { pos, vel, o: null };
      join(Object.assign({ stop: false, snap: () => [sm.pos.x, sm.pos.y, sm.pos.z], load: (a) => { sm.pos.set(a[0], a[1], a[2]); if (sm.vel) sm.vel.set(0, 0, 0); } }, o || {}));
      sm.o = st.o; st.simple = sm;
    }
    st.simple.pos = pos; st.simple.vel = vel;
    return frame(dt);
  }
  // in your hand: left click the time stop, right click the rewind. Caught on the way down, before the scene's own click.
  const held = () => !!st.o && (st.o.ownHand ? st.own : !!window.Equip && window.Equip.sel() === 'watch');
  addEventListener('mousedown', (e) => {
    if ((e.button !== 0 && e.button !== 2) || !active() || !has() || !held() || !document.pointerLockElement) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!usable() || st.rw) { SND.deny(); return; }
    if (e.button === 0) { if (st.o.stop) useStop(); else SND.deny(); } else useRewind();
  }, true);
  addEventListener('contextmenu', (e) => { if (active() && held()) e.preventDefault(); }, true);
  let wheelAt = 0;
  addEventListener('wheel', (e) => {   // (no item bar: the wheel swaps the gun and the watch)
    if (!st.o || !st.o.ownHand || !active() || !has() || e.ctrlKey || Math.abs(e.deltaY) < 4) return;
    const t = performance.now(); if (t - wheelAt < 220) { wheelAt = t; return; } wheelAt = t; st.own = !st.own; tone(0.05, 'triangle', 900, 700, 0.06);
  }, { passive: true });
  addEventListener('keydown', (e) => { if (e.code === 'Digit1' && st.o && st.o.ownHand) st.own = false; });
  window.SCF_WATCH = {
    has, join, frame, walk,
    held: () => active() && has() && held(),
    frozen: () => st.ts > 0 && active(),
    rewinding: () => !!st.rw,
    inv: () => !!st.rw,
    ft: (t) => t - st.lost,
    clear() { st.hist = []; },
    cancel() { endStop(true); endRewind(); st.hist = []; },
    get state() { return st; },
  };
})();
