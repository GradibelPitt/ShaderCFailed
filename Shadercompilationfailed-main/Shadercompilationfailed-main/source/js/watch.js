// The pocket watch's two powers, anywhere it is carried (window.SCF_WATCH). A plain script: js/equip.js loads it, pages without
// equip.js (blacktower.html) load it themselves. The final boss fight (js/finalboss.js) keeps its own copy of both powers; this one
// matches it: the same times (stop 5 s then 15 s to charge, rewind
// 3 s back over 1.2 s then 7 s to charge, health not given back), the same sounds, the same look (cold blue still world, the tape).
//
// Unlocked by the watch: save watch, items has 'watch', Admin allItems, or ?watch on the address. Without it nothing shows.
// Used like any carried thing (the user, 2026-12-08: only the final fight has hotkeys): turn the mouse wheel until the watch is in
// your hand, then left click stops time, right click rewinds. On pages with the item bar (js/equip.js) the watch is its 'watch' item;
// a scene without the bar (the Black Tower) passes ownHand: the wheel swaps between its gun and the watch, 1 takes the gun back.
//
// EVERY SCENE GETS IT ON ITS OWN (2026-12-14, user: the watch must work in every scene, now and later). js/save.js loads this file on
// every page, and it wraps the movement hooks every scene already calls at the top of its walking code:
//   window.SCF_FLY(pos, yaw, pitch, dt, vel, base)   (three.js scenes; Admin noclip)  and  window.SCF_PULL(S, pos, dt, vel, h)  (grapple)
//     While the rewind carries you they put pos back along your path, zero vel and return true, so the scene skips its own walking
//     exactly as it does for noclip / the grapple line. A scene that does not call them (a cutscene, a ride, a menu) has no watch.
//   window.SCF_FLYIN(base)   (raymarched scenes: hub, level1, level2) has no position: such a scene also calls
//     SCF_WATCH.pos(snap, load) just before it (snap() -> [x, y, z], load([x, y, z]) puts you there); while rewinding SCF_FLYIN returns
//     a zero input, so the noclip branch stops your speed and returns.
//   A NEW SCENE needs nothing more than the noclip check the project already asks of every scene (admin-settings: SCF_FLY first thing
//   in the movement function). Time stop: its look, sound and muffle work everywhere; to also hold foes / shots / machines still, the
//   scene reads SCF_WATCH.frozen() (dt 0 for them) and SCF_WATCH.ft(t) (a clock that stood still), and its damage() returns on
//   SCF_WATCH.inv() (rewinding). Teleports clear the path by themselves (a jump of more than 4 m between two samples).
//   Switched off: (SCF_WATCH_BLOCK = [...]).push(() => true while it must not work), e.g. the cinema booth's rhythm round; pages
//   listed in OFF below (the final fight has its own copy; the hospital, the ending, the tower roof and the Spire have no watch).
// A scene with more to put back than a position joins by hand instead, and then the hooks leave it alone:
//   SCF_WATCH.join({ stop, snap, load, canUse, anchor, onRewind })   then SCF_WATCH.frame(dt) once a frame while the game runs
//     snap()   numbers that say where you are (x, y, z, and anything else the scene needs back); load(arr, end) puts you there again
//     canUse() false in cutscenes, lifts, scripted moments, dying: both powers end at once and the clicks do nothing
//     anchor() the element the slots sit to the left of (default: the item bar #equip)
//     frame() returns true while the rewind is carrying you: skip your own walking that frame.  (Black Tower, Relay 0417 do this.)
// Pages without the item bar (js/equip.js): the wheel takes the watch out and puts it away (a slot of its own shows it).
// Also: frozen(), inv(), rewinding(), ft(t), held(), cancel() (end both, forget the path: death, respawn, teleport), clear() (the path only).
'use strict';
(function () {
  if (window.SCF_WATCH) return;
  const TS = { dur: 5, cd: 15 }, RW = { back: 3, cd: 7, dur: 1.2, every: 0.05 };
  const OFF = /(finalboss|hospital|ending|index|trailer|_test|preview|poolrift|spire|towertop)[^/]*\.html/i.test(location.pathname);   // (spire, towertop: no items at all there, user 2026-12-16)
  const st = { own: false, o: null, ex: null, exSeen: -1e9, au: null, fid: 0, seen: -1e9, ts: 0, tsCD: 0, rw: null, rwCD: 0, hist: [], histT: 0, lost: 0, tickN: 0, wave: 9, simple: null };
  const now = () => performance.now() / 1000;
  function has() {
    try { if (/[?&]watch\b/.test(location.search)) return true; const v = window.SCF_SAVE; if (!v) return false; const it = v.get('items'); return !!(v.get('watch') || v.get('allItems') || (Array.isArray(it) && it.includes('watch'))); } catch (e) { return false; }
  }
  const active = () => !!st.o && now() - st.seen < 1.0;
  const blocked = () => { const B = window.SCF_WATCH_BLOCK; if (!Array.isArray(B)) return false; for (const f of B) { try { if (f()) return true; } catch (e) {} } return false; };
  const usable = () => active() && has() && !(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) && !(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy()) && !blocked() && (!st.o.canUse || !!st.o.canUse());

  /* ---------------- sound (the boss fight's, js/fb_audio.js tsOn / tsOff / tick / deny, and its tape) ---------------- */
  let AC = null, OUT = null, NB = null;
  function ac() {
    try {
      if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createGain(); OUT.__scfOwn = true; OUT.connect(AC.destination); }
      if (AC.state === 'suspended') AC.resume();
      OUT.gain.value = window.SCF_SETTINGS && AC.destination instanceof AudioDestinationNode ? +window.SCF_SETTINGS.get('vol') : 1;   // (js/settings.js already puts the volume in front of the speakers; twice made these too quiet)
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
      + "#scfW.in .s{border-color:rgba(255,230,220,.6)}#scfW .it{color:#e8dcd8}#scfW .it svg{opacity:.45}#scfW .it.on svg{opacity:1}#scfW .rw{color:#f0d9a8}#scfW .rw .bar{position:absolute;left:4px;right:4px;bottom:4px;height:2px;background:#f0d9a8;transform-origin:left}"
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
    box.insertAdjacentHTML('beforeend', '<div class="s it"><b class="key">WHEEL</b><svg width="34" height="34" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="20" cy="19" r="12"/><circle cx="20" cy="19" r="8" opacity=".6"/><path d="M20 19l4-4"/><path d="M31 25l3 2M12 28l-2 3M18 7l-.5-3.5"/><path d="M18 31l-1 6h5l1-6"/></svg></div>');   // (no item bar here: the watch's own slot, lit while in hand)
    document.body.appendChild(box);
    const stop = document.createElement('div'); stop.id = 'scfStop'; stop.innerHTML = '<i></i>'; document.body.appendChild(stop);
    const vhs = document.createElement('div'); vhs.id = 'scfVHS'; vhs.innerHTML = '<div class="scan"></div><div class="trk"></div><div class="lbl"><span class="tri">&#9664;&#9664;</span> REWIND</div><div class="tc">TAPE -00:00:03.00</div>'; document.body.appendChild(vhs);
    const fl = document.createElement('div'); fl.id = 'scfFl'; document.body.appendChild(fl);
    H = { box, it: box.querySelector('.it'), ts: box.querySelector('.ts'), rw: box.querySelector('.rw'), stop, vhs, fl, tc: vhs.querySelector('.tc'), placeT: 0 };
  }
  const cdn = (el, v) => { const t = v > 0 ? String(Math.ceil(v)) : ''; const c = el.querySelector('.cdn'); if (c.textContent !== t) c.textContent = t; };
  function place() {
    let a = null; try { a = st.o && st.o.anchor ? st.o.anchor() : document.querySelector('#equip:not([hidden]) .row'); } catch (e) {}
    let right = 28; if (a && a.offsetParent !== null) { const r = a.getBoundingClientRect(); if (r.width > 0) right = Math.round(innerWidth - r.left + 8); }
    H.box.style.right = right + 'px';
  }
  function hud(dt) {
    if (!H) build(); if (!H) return;
    const own = ownHand(), show = active() && has() && (held() || own || st.ts > 0 || !!st.rw);
    H.box.style.display = show ? 'flex' : 'none'; H.box.classList.toggle('in', held());
    H.it.style.display = own ? '' : 'none'; H.it.classList.toggle('on', own && held()); H.ts.style.visibility = H.rw.style.visibility = (!own || held() || st.ts > 0 || st.rw) ? '' : 'hidden';
    H.ts.style.display = st.o && st.o.stop !== false ? '' : 'none';
    if (!show) { H.stop.classList.remove('on'); return; }
    if ((H.placeT -= dt) <= 0) { H.placeT = 0.5; place(); }
    const act = st.ts > 0, cool = !act && st.tsCD > 0, k = act ? st.ts / TS.dur : cool ? 1 - st.tsCD / TS.cd : 1;
    H.ts.classList.toggle('act', act); H.ts.classList.toggle('cool', cool);
    H.ts.querySelector('.prog').setAttribute('stroke-dasharray', (k * 100).toFixed(1) + ' 100');
    // its hand ticks round like a second hand, the same clock as the 3D watch's hands (js/inspect.js), and stands still while time is stopped
    { const C = window.SCF_WCLK || (window.SCF_WCLK = { t: (4 * 60 + 17) * 60, at: 0, step() { const now = performance.now() / 1000; if (this.at && now > this.at && !(window.SCF_WATCH && window.SCF_WATCH.frozen && window.SCF_WATCH.frozen())) this.t += Math.min(0.1, now - this.at); this.at = now; return this.t; } }); H.ts.querySelector('.hand').setAttribute('transform', 'rotate(' + (Math.floor(C.step()) % 60 * 6) + ' 19 24)'); }   // (the watch's own clock: stands still while time is stopped, user 2026-12-16)
    cdn(H.ts, act ? st.ts : cool ? st.tsCD : 0); cdn(H.rw, st.rwCD);
    const kr = 1 - st.rwCD / RW.cd; H.rw.classList.toggle('cool', kr < 1); H.rw.querySelector('.bar').style.transform = 'scaleX(' + kr.toFixed(3) + ')';
    H.stop.classList.toggle('on', act);
  }

  /* ---------------- the powers ---------------- */
  function endStop(quiet) { if (st.ts > 0) { st.ts = 0; st.tsCD = TS.cd; muffle(false); if (!quiet) SND.off(); } }
  function endRewind() { if (st.rw) { st.rw = null; if (H) H.vhs.classList.remove('on'); } }
  function useStop() {
    if (!st.o || st.o.stop === false) return;
    if (st.ts > 0 || st.tsCD > 0) { SND.deny(); return; }
    st.ts = TS.dur; st.tickN = Math.ceil(TS.dur); SND.on(); muffle(true);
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
    if (st.ts > 0) { st.ts -= dt; st.lost += dt; if (Math.ceil(st.ts) < st.tickN) { st.tickN = Math.ceil(st.ts); if (st.tickN > 0) SND.tick(); } if (st.ts <= 0) { st.ts = 0; st.tsCD = TS.cd; muffle(false); SND.off(); } }
    else if (st.tsCD > 0) st.tsCD = Math.max(0, st.tsCD - dt);
    if (!st.rw) st.rwCD = Math.max(0, st.rwCD - dt);
    hud(dt);
    if (st.rw) { rewindStep(dt); return true; }
    if (ok) { st.histT += dt; if (st.histT >= RW.every) { st.histT = 0; try { const v = st.o.snap().slice(), l = st.hist[st.hist.length - 1]; if (l && Math.hypot(v[0] - l[0], v[1] - l[1], v[2] - l[2]) > 4) st.hist = []; st.hist.push(v); } catch (e) {}   /* (a jump of more than 4 m: a teleport, a wrap, a respawn: the path before it is gone) */ const max = Math.round(RW.back / RW.every) + 1; if (st.hist.length > max) st.hist.splice(0, st.hist.length - max); } }
    return false;
  }
  function use(o) { if (st.o !== o) { endRewind(); st.hist = []; st.histT = 0; st.o = o; } build(); }
  function join(o) { st.ex = Object.assign({ stop: true }, o); st.exSeen = now(); use(st.ex); }
  function frameEx(dt) { if (!st.ex) return false; st.exSeen = now(); use(st.ex); return frame(dt); }
  // the hooks' side: one step a frame (a scene may call two hooks in one frame), and never over a scene that joined by hand
  let lastT = 0;
  function auto(key, snap, load, dt) {
    if (OFF) return false;
    if (st.ex && now() - st.exSeen < 1) return false;
    if (dt == null) { const t = now(); dt = lastT ? Math.min(0.05, t - lastT) : 0.016; }
    if (!st.au || st.au.key !== key) st.au = { key, stop: true, snap, load, fid: -1 }; else { st.au.snap = snap; st.au.load = load; }
    const A = st.au;
    if (A.fid === st.fid) { if (st.rw && A.last) { try { load(A.last); } catch (e) {} } return !!st.rw; }
    A.fid = st.fid; lastT = now(); use(A);
    A.load = (a, end) => { A.last = a; try { load(a, end); } catch (e) {} };
    return frame(dt);
  }
  const vset = (v, x, y, z) => { if (!v) return; v.x = x; v.y = y; v.z = z; };
  function walk(pos, vel, dt) { return auto(pos, () => [pos.x, pos.y, pos.z], (a) => { vset(pos, a[0], a[1], a[2]); vset(vel, 0, 0, 0); }, dt); }
  let FIN = null;
  function pos(snap, load) { if (!FIN) FIN = {}; FIN.snap = snap; FIN.load = load; }
  // wrapping the hooks, whichever script defines them first or later (save.js: SCF_FLY, SCF_FLYIN; grapple.js: SCF_PULL)
  function wrap(name, make) {
    let orig = window[name], wrapped = orig ? make(orig) : orig;
    try { Object.defineProperty(window, name, { configurable: true, get: () => wrapped, set: (f) => { orig = f; wrapped = f ? make(f) : f; } }); } catch (e) {}
  }
  wrap('SCF_FLY', (f) => function (p, yaw, pitch, dt, vel, base) { if (f.apply(this, arguments)) return true; return !!p && walk(p, vel, dt); });
  wrap('SCF_PULL', (f) => function (S, p, dt, vel, h) { if (p && !OFF && !(st.ex && now() - st.exSeen < 1) && walk(p, vel, dt)) return true; return f.apply(this, arguments); });
  wrap('SCF_FLYIN', (f) => function (base) { const r = f.apply(this, arguments); if (r || !FIN) return r; const F = FIN; return auto(F, F.snap, F.load, null) ? { f: 0, s: 0, u: 0, sp: 0 } : null; });
  // the scene stopped asking while you play on (a cutscene, a ride): after a second with no step the powers end and their picture goes too,
  // instead of the cold blue, the muffled sound and the slots staying over it. A pause (the G book, a thing up close, Esc) changes nothing.
  const away = () => !!document.pointerLockElement && now() - st.seen > 1 && !(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) && !(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy());
  let awayN = 0;
  (function count() {
    st.fid++;
    if (!H || !away()) awayN = 0;
    else if (++awayN === 5) { endStop(true); endRewind(); st.hist = []; H.box.style.display = 'none'; H.stop.classList.remove('on'); }
    requestAnimationFrame(count);
  })();

  /* ---------------- the boss fight's muffle (fb_audio.js setMuffle): while time stands still every sound of the page goes dull ---------------- */
  const MF = [];
  function muffle(on) { for (const m of MF) { try { m.f.frequency.setTargetAtTime(on ? 650 : 20000, m.ctx.currentTime, 0.08); } catch (e) {} } }
  try {
    const AN = window.AudioNode && AudioNode.prototype, oc = AN && AN.connect, od = AN && AN.disconnect;
    if (oc && window.AudioDestinationNode) {
      const mf = (ctx) => { let m = MF.find((q) => q.ctx === ctx); if (!m) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = st.ts > 0 ? 650 : 20000; f.Q.value = 0.7; f.__scfMf = true; oc.call(f, ctx.destination); m = { ctx, f }; MF.push(m); } return m; };
      AN.connect = function (dst) {
        if (dst instanceof AudioDestinationNode && !this.__scfMf && !this.__scfOwn) { try { const m = mf(dst.context); oc.call(this, m.f); return dst; } catch (e) {} }
        return oc.apply(this, arguments);
      };
      AN.disconnect = function (dst) {
        if (dst instanceof AudioDestinationNode && !this.__scfMf) { const m = MF.find((q) => q.ctx === dst.context); if (m) { try { return od.call(this, m.f); } catch (e) { return; } } }
        return od.apply(this, arguments);
      };
    }
  } catch (e) {}
  // in your hand: left click the time stop, right click the rewind. Caught on the way down, before the scene's own click.
  const ownHand = () => !!st.o && (st.o.ownHand || !window.Equip);
  const held = () => !!st.o && (ownHand() ? st.own : window.Equip.sel() === 'watch');
  addEventListener('mousedown', (e) => {
    if ((e.button !== 0 && e.button !== 2) || !active() || !has() || !held() || !document.pointerLockElement) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!usable() || st.rw) { SND.deny(); return; }
    if (e.button === 0) { if (st.o.stop !== false) useStop(); else SND.deny(); } else useRewind();
  }, true);
  addEventListener('contextmenu', (e) => { if (active() && held()) e.preventDefault(); }, true);
  let wheelAt = 0;
  addEventListener('wheel', (e) => {   // (no item bar: the wheel swaps the gun and the watch)
    if (!ownHand() || !active() || !has() || e.ctrlKey || Math.abs(e.deltaY) < 4) return;
    const t = performance.now(); if (t - wheelAt < 220) { wheelAt = t; return; } wheelAt = t; st.own = !st.own; tone(0.05, 'triangle', 900, 700, 0.06);
  }, { passive: true });
  addEventListener('keydown', (e) => { if (e.code === 'Digit1' && ownHand()) st.own = false; });
  window.SCF_WATCH = {
    has, join, frame: frameEx, walk, pos,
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
