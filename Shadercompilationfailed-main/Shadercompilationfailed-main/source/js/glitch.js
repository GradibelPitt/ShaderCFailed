// The story's glitch: "shader compilation failed". Now and then the simulation slips. A frame or two of somewhere else flashes up
// (the real place: the black tower, the pods), then everything near you loses its materials and shows the bare grey model under them,
// the way the grey stairwell always looks, with here and there a surface in missing-texture magenta. A voice (his doctor, so he is told)
// talks him down, and the world "recompiles" and comes back. Later in the game it happens more often and lasts longer.
// The black tower never glitches: this file is not loaded there (nor in the final fight). On the main menu it only flickers grey.
// A plain script, loaded after js/save.js. It does not draw anything itself: it keeps window.SCF_GB = {r, mag, seed, sky} up to date and each
// renderer reads that: the engine's shaders (js/shaders.js FS_MAIN uGBox/uGMag/uGSeed, js/hub.js FS_HUB uGBox/uGMag/uGSky), and for the
// three.js scenes js/glitch3.js, which this file imports when a three.js scene is on screen. No new shader programs on the engine side:
// three uniforms in the existing ones; on the three.js side two shared plain materials.
// URL switches: ?glitch (first one after 4 s, then every 25 s, for testing), ?noglitch (never). Console: SCF_GLITCH.trigger().
'use strict';
(function () {
  const Q = location.search;
  const TEST = /[?&]glitch\b/.test(Q);
  const BASE = (document.currentScript && document.currentScript.src) || location.href;
  const EARLY = ["It's happening again. Breathe.", "That isn't real. Look at the floor.", "Count the tiles with me. One. Two. Three.", "You've seen this before. It always passes.", "Stay with my voice. You're safe here."];
  const LATE = ["There is no tower.", "Whatever you saw, it was not real.", "Don't go looking for it.", "Stay. Please stay.", "We have talked about this. The pods are not real."];
  const DESP = ["Stay. Please stay.", "Don't open any more of them.", "You were happy here. Remember?", "Nobody has to know you saw it.", "Whatever is out there, it is worse than this."];
  // how many breaches the save has opened (js/save.js SCF_BREACH, part of the story map): the doctor gets more urgent with each one
  function breaches() { try { if (window.SCF_BREACH) return SCF_BREACH.count(); const d = window.SCF_SAVE && SCF_SAVE.all(); return d ? (d.breachCinema ? 1 : 0) + (d.breachSat ? 1 : 0) + (d.breachHub ? 1 : 0) : 0; } catch (e) { return 0; } }
  function doctorLine(st) { const b = breaches(); if (b >= 3) return pick(Math.random() < 0.7 ? DESP : LATE); if (b === 2) return pick(Math.random() < 0.75 ? LATE : DESP); if (b === 1 || st >= 5) return pick(Math.random() < 0.6 ? LATE : EARLY); return pick(EARLY); }
  const VOIDL = ["You're on the stairs again. Come back up.", "There's nothing down there. Nothing at all.", "This is where it is thinnest. Don't stay long."];
  const ERRS = ['WARN  texture cache miss (sector 5)', 'WARN  material fallback: default_grey', 'ERROR shader compilation failed', 'ERROR subject memory mismatch', 'INFO  recompiling environment...'];

  // how far into the story this save is (0..10): it decides how often it happens, and how many case notes the computer shows (js/pcos.js)
  function stage() {
    const S = window.SCF_SAVE; let d = null; try { d = S && S.all(); } catch (e) { d = null; } if (!d) return 0;
    const v = Array.isArray(d.visited) ? d.visited : []; let n = 0;
    if (d.hubSeen) n++; if (d.pcPower) n++; if (d.gun) n++; if (d.cinemaDoor) n++; if ((d.skyMoons || 0) > 0) n++;
    for (const k of ['bounce', 'store', 'river', 'moon', 'mirror']) if (v.includes(k)) n++;
    return Math.min(10, n);
  }
  const GB = window.SCF_GB = { r: 0, mag: 0, seed: 0, sky: 0 };
  if (/[?&]noglitch\b/.test(Q)) { window.SCF_GB = { r: 0, mag: 0, seed: 0, sky: 0 }; window.SCF_GLITCH = { stage, trigger: () => false, active: () => false }; return; }
  // what is on screen: 'menu', 'engine' (the checkerboard rooms, the hall), 'void' (the stairs: already bare), 'three' (a three.js scene), or null
  function ctx() {
    if (document.documentElement.dataset.level === 'menu') return 'menu';
    try { if (typeof G !== 'undefined' && G && G.mode) { const m = G.mode; return m === 'void' ? 'void' : (m === 'play' || m === 'hub') ? 'engine' : m === 'pool' ? 'three' : null; } } catch (e) {}
    return 'three';
  }
  function busy() {
    if (document.hidden) return true;
    if (window.SCF_LOADING && SCF_LOADING.active) return true;
    if (window.PCOS && PCOS.isOpen()) return true;
    if (window.SCF_G && SCF_G.isOpen()) return true;
    try { if (typeof Qs !== 'undefined' && Qs.i >= 0) return true; } catch (e) {}
    try { if (typeof flip !== 'undefined' && flip) return true; } catch (e) {}
    try { if (typeof HB !== 'undefined' && G.mode === 'hub' && (HB.title >= 0 || HB.pick >= 0 || G.fade > 0.5)) return true; } catch (e) {}   // the hall: the name of the game showing, or on the way out
    try { if (typeof xing !== 'undefined' && xing) return true; } catch (e) {}
    try { if (window.__rk && window.__rk.RK.busy) return true; } catch (e) {}   // the rocket's film has the screen (js/rocketlaunch.js)
    return false;
  }
  let three = null;   // js/glitch3.js, once imported: {live()} says a three.js scene drew in the last moment
  function needThree() { if (three === null) { three = false; import(new URL('glitch3.js', BASE).href).then((m) => { three = m; }).catch(() => { three = false; }); } }
  if (ctx() === 'three') needThree();
  // the opening loading screen (js/loading.js) stays up until js/glitch3.js has built the glitch's shaders for this scene: no stutter later
  addEventListener('DOMContentLoaded', () => {
    if (ctx() !== 'three' || !window.SCF_LOADING) return; needThree();
    const t = performance.now();
    SCF_LOADING.hold(() => three === false || (three && (!three.ready || three.ready())) || performance.now() - t > 9000);
  });

  // ---------------------------------------------------------------- what goes over the picture
  let ui = null;
  function build() {
    if (ui) return ui;
    const st = document.createElement('style');
    st.textContent = '#gfl{position:fixed;inset:0;z-index:60;pointer-events:none;display:none;background:#000}'
      + '#gfl canvas{width:100%;height:100%;display:block}'
      + '#gfl:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.35) 0 2px,transparent 2px 4px)}'
      + '#gsub{position:fixed;left:50%;bottom:12vh;z-index:61;transform:translateX(-50%);max-width:80vw;text-align:center;pointer-events:none;opacity:0;transition:opacity .5s;'
      + 'font:italic 21px/1.35 Georgia,"Times New Roman",serif;color:#eef2f3;text-shadow:0 0 4px #000,0 0 12px rgba(0,0,0,.9);letter-spacing:.3px;padding:6px 18px 8px;border-radius:6px;background:rgba(0,0,0,.38)}'
      + '#gsub i{display:block;margin-top:4px;font:bold 16px/1.3 ui-monospace,Consolas,monospace;font-style:normal;letter-spacing:7px;color:#ff4d4d;opacity:0;transition:opacity .08s}#gsub i.on{opacity:.9}'
      + '#gsub.on{opacity:1}#gsub b{display:block;font:11px/1.6 ui-monospace,Consolas,monospace;font-style:normal;letter-spacing:3px;color:#9fb3ba;opacity:.75}'
      + '#gerr{position:fixed;left:14px;top:12px;z-index:61;pointer-events:none;font:12px/1.45 ui-monospace,Consolas,Menlo,monospace;color:#ff6b6b;text-shadow:0 0 4px #000;white-space:pre;opacity:.85}';
    document.head.appendChild(st);
    const fl = document.createElement('div'); fl.id = 'gfl'; const im = document.createElement('canvas'); fl.appendChild(im);
    const sub = document.createElement('div'); sub.id = 'gsub';
    const er = document.createElement('div'); er.id = 'gerr';
    document.body.appendChild(fl); document.body.appendChild(sub); document.body.appendChild(er);
    return (ui = { fl, im, sub, er });
  }
  // ---------------------------------------------------------------- the flash: the real place, as he half remembers it
  // 0: the hall of pods, people asleep in them; 1: the black tower from outside, under a red sky; 2: looking up its shaft
  function memory(cv, which) {
    const w = cv.width = Math.min(960, innerWidth), h = cv.height = Math.round(w * innerHeight / innerWidth), x = cv.getContext('2d'), R = (a, b) => a + Math.random() * (b - a);
    x.fillStyle = '#040303'; x.fillRect(0, 0, w, h);
    const vx = w / 2, vy = h * 0.47;
    if (which === 0) {
      let g = x.createLinearGradient(0, vy, 0, h); g.addColorStop(0, '#1a1414'); g.addColorStop(1, '#070505'); x.fillStyle = g; x.fillRect(0, vy, w, h - vy);
      x.strokeStyle = 'rgba(255,120,40,.8)'; x.lineWidth = 3; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(vx + s * w * 0.18, h); x.lineTo(vx + s * 6, vy); x.stroke(); }
      for (let i = 16; i >= 0; i--) {
        const k = 1 / (1 + i * 0.55), pw = w * 0.11 * k, ph = pw * 1.5;
        for (const s of [-1, 1]) for (let r = 0; r < 7; r++) {
          const px = vx + s * (w * 0.5 * k + pw * 0.15) - (s < 0 ? pw : 0), py = vy - ph * (r - 1.6) * 1.15 - ph * 0.5;
          const pg = x.createRadialGradient(px + pw / 2, py + ph / 2, 1, px + pw / 2, py + ph / 2, ph * 0.7);
          pg.addColorStop(0, 'rgba(255,110,60,' + (0.95 * (0.4 + 0.6 * k)) + ')'); pg.addColorStop(1, 'rgba(90,10,6,' + (0.9 * k) + ')');
          x.fillStyle = pg; x.beginPath(); x.roundRect ? x.roundRect(px, py, pw, ph, pw * 0.3) : x.rect(px, py, pw, ph); x.fill();
          x.fillStyle = 'rgba(10,0,0,.85)'; x.beginPath(); x.ellipse(px + pw / 2, py + ph * 0.32, pw * 0.14, pw * 0.17, 0, 0, 7); x.fill();
          x.beginPath(); x.ellipse(px + pw / 2, py + ph * 0.68, pw * 0.26, ph * 0.28, 0, 0, 7); x.fill();
        }
        x.fillStyle = 'rgba(255,250,235,' + (0.5 + 0.5 * k) + ')'; for (const s of [-1, 1]) { x.beginPath(); x.arc(vx + s * w * 0.22 * k, vy - h * 0.42 * k, 2 + 5 * k, 0, 7); x.fill(); }
      }
      g = x.createRadialGradient(vx, vy, 0, vx, vy, w * 0.12); g.addColorStop(0, 'rgba(220,220,220,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    } else if (which === 1) {
      let g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#120203'); g.addColorStop(0.65, '#5a0d08'); g.addColorStop(0.72, '#1a0504'); g.addColorStop(1, '#020101'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const tw = w * 0.13, gy = h * 0.7; x.fillStyle = '#010101'; x.beginPath(); x.moveTo(vx - tw / 2, gy); x.lineTo(vx - tw * 0.4, -10); x.lineTo(vx + tw * 0.4, -10); x.lineTo(vx + tw / 2, gy); x.fill();
      x.fillRect(0, gy, w, h - gy);
      for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(255,40,30,' + R(0.3, 0.9) + ')'; x.fillRect(vx + R(-tw * 0.4, tw * 0.4), R(0, gy), 2, 2); }
      x.fillStyle = 'rgba(255,60,40,.95)'; for (let y = gy - 20; y > 0; y -= h * 0.09) x.fillRect(vx - 1.5, y, 3, 3);
      for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(0,0,0,.9)'; const bx = R(0, w), bw = R(w * 0.02, w * 0.07); x.fillRect(bx, gy - R(h * 0.03, h * 0.16), bw, h); }
    } else {
      for (let i = 18; i >= 0; i--) {
        const rr = w * 0.9 / (1 + i * 0.45); x.strokeStyle = 'rgba(40,30,30,' + (0.4 + 0.6 / (1 + i * 0.3)) + ')'; x.lineWidth = 10 / (1 + i * 0.3); x.beginPath(); x.arc(vx, vy, rr, 0, 7); x.stroke();
        const n = Math.round(40 / (1 + i * 0.1)); for (let j = 0; j < n; j++) { const a = j / n * 6.283 + i * 0.3; x.fillStyle = 'rgba(255,70,40,' + (0.25 + 0.6 / (1 + i * 0.25)) + ')'; x.fillRect(vx + Math.cos(a) * rr * 0.93, vy + Math.sin(a) * rr * 0.93, 3, 4); }
      }
      x.strokeStyle = 'rgba(0,0,0,.9)'; x.lineWidth = w * 0.05; x.beginPath(); x.moveTo(vx - w * 0.2, h); x.lineTo(vx - 4, vy); x.stroke();
      const g = x.createRadialGradient(vx, vy, 0, vx, vy, w * 0.07); g.addColorStop(0, 'rgba(255,240,230,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    // grain, a tear, the colour bled out of it
    const id = x.getImageData(0, 0, w, h), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 46; d[i] += n; d[i + 1] += n * 0.8; d[i + 2] += n * 0.8; }
    x.putImageData(id, 0, 0);
    for (let i = 0; i < 3; i++) { const y = R(0, h), hh = R(4, 22); x.drawImage(cv, 0, y, w, hh, R(-30, 30), y, w, hh); }
  }
  // the three flash pictures, drawn ahead in quiet moments (the grain pass alone is a long frame), one redrawn after each use for variety
  const PRE = [null, null, null];
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  function prep(i) { idle(() => { const c = document.createElement('canvas'); try { memory(c, i); PRE[i] = c; } catch (e) {} }, { timeout: 4000 }); }
  function flashInto(cv, i) {
    const p = PRE[i];
    if (!p) { memory(cv, i); return; }
    cv.width = p.width; cv.height = p.height; cv.getContext('2d').drawImage(p, 0, 0); PRE[i] = null; setTimeout(() => prep(i), 6000);
  }
  let ac = null, NB = null;
  function audioUp() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
  addEventListener('pointerdown', audioUp, { once: true, capture: true }); addEventListener('keydown', audioUp, { once: true, capture: true });
  function noise(strong) {   // a thump and a burst of static, made on the spot
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, len = 0.45;
      if (!NB || NB.sampleRate !== ac.sampleRate) { const b = NB = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) { const k = i / d.length; d[i] = (Math.random() * 2 - 1) * (k < 0.08 ? 1 : Math.pow(1 - k, 2)) * (Math.random() < 0.02 ? 2.5 : 1); } }
      const b = NB;
      const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
      const g = ac.createGain(); g.gain.value = strong ? 0.22 : 0.12; s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t);
      const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.5);
      og.gain.setValueAtTime(strong ? 0.35 : 0.2, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(og); og.connect(ac.destination); o.start(t); o.stop(t + 0.65);
    } catch (e) {}
  }
  // from the middle of the game on, under the doctor's line another voice flickers through: the root password (js/pcos.js)
  function under(u) {
    const el = u.sub.querySelector('i'); if (!el) return; let n = 0;
    const tick = () => { if (++n > 26 || !el.isConnected) { el.classList.remove('on'); return; } el.classList.toggle('on', Math.random() < 0.8);
      el.textContent = 'WAKE UP'.split('').map((ch) => (Math.random() < 0.18 ? '#%@&01'[Math.random() * 6 | 0] : ch) + '\u0337').join(''); setTimeout(tick, 70 + Math.random() * 90); };
    setTimeout(tick, 1100);
  }
  function say(line, wake) {
    const u = build(); u.sub.innerHTML = '<b>&middot; &middot; &middot;</b>' + line.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) + (wake ? '<i></i>' : '');
    if (wake) under(u);
    u.sub.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => u.sub.classList.remove('on'), 3600);
  }
  let lineI = Math.floor(Math.random() * 5);
  const pick = (arr) => arr[(lineI++) % arr.length];

  // ---------------------------------------------------------------- one episode
  let run = null;   // {t0, kind, st, rmax, hold, flashImg}
  const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  function trigger(kind) {
    if (run) return false;
    kind = kind || ctx(); if (!kind || kind === 'menu') return false;
    if (kind === 'three') { needThree(); if (!three || !three.live()) return false; }
    const st = stage(), u = build();
    run = { t0: performance.now(), kind, st, rmax: kind === 'engine' && typeof G !== 'undefined' && G.mode === 'hub' ? 45 : 14 + st * 0.8,
      hold: 3.6 + st * 0.2, said: false, errs: 0 };
    flashInto(u.im, (memory.n = ((memory.n === undefined ? Math.random() * 3 | 0 : memory.n + 1)) % 3)); GB.seed = Math.floor(Math.random() * 977); noise(true);   // the static and thump stay; no voice (the user's call, 2026-12-07)
    requestAnimationFrame(step); return true;
  }
  function step() {
    if (!run) return;
    const R = run, t = (performance.now() - R.t0) / 1000, u = ui;
    // the flash: two frames of somewhere else
    u.fl.style.display = (t < 0.07 || (t > 0.12 && t < 0.24)) ? 'block' : 'none';
    if (t > 0.12 && t < 0.24) u.im.style.transform = 'translateX(' + (Math.random() * 14 - 7) + 'px) scale(1.03)';
    if (!R.said && t > 0.6) { R.said = true; say(R.kind === 'void' ? pick(VOIDL) : doctorLine(R.st), R.st >= 2 || breaches() > 0); }
    if (R.kind === 'void') { if (t > 4.2) return end(); requestAnimationFrame(step); return; }
    // the grey: it spreads out from you, holds, then the world recompiles in a few stutters
    const end1 = 0.25 + 1.05 + R.hold, k = t < 0.25 ? 0 : t < 1.3 ? ease((t - 0.25) / 1.05) : 1;
    let r = R.rmax * k;
    if (t > end1) { const q = t - end1; if (q > 0.8) return end(); r = (Math.floor(q / 0.11) % 2 === 0) ? R.rmax * (1 - q / 0.8) : 0; if (Math.floor(q / 0.11) !== R.lastQ) { R.lastQ = Math.floor(q / 0.11); GB.seed = (GB.seed + 131) % 977; } }
    GB.r = r;
    // now and then whole surfaces fail outright: missing-texture magenta
    const slot = Math.floor(t / 0.35); if (slot !== R.slot) { R.slot = slot; GB.mag = Math.random() < 0.3 + R.st * 0.03 ? 0.10 + 0.025 * R.st : 0; }
    // later on the error log shows through as well
    if (R.st >= 4 && t > 0.9 && t < end1) { const n = Math.min(ERRS.length, 1 + Math.floor((t - 0.9) / 0.5)); if (n !== R.errs) { R.errs = n; u.er.textContent = ERRS.slice(0, R.st >= 6 ? n : Math.min(n, 2)).join('\n'); } }
    else if (t >= end1) u.er.textContent = '';
    requestAnimationFrame(step);
  }
  function end() { GB.r = 0; GB.mag = 0; GB.sky = 0; if (ui) { ui.fl.style.display = 'none'; ui.er.textContent = ''; } run = null; plan(); }

  // ---------------------------------------------------------------- when
  let next = 0;
  function plan(first) {
    const st = stage(), gap = TEST ? 25 : Math.max(70, 270 - 19 * st), j = 0.7 + Math.random() * 0.6;
    next = performance.now() + (TEST && first ? 4 : first ? gap * 0.55 * j : gap * j) * 1000;
  }
  function menuFlicker() {   // the main menu: a blink of grey model behind the window, no more
    const n = Math.random() < 0.35 ? 2 : 1; let i = 0;
    const blink = () => { GB.r = 1e5; GB.sky = 1; GB.mag = Math.random() < 0.4 ? 0.2 : 0; GB.seed = Math.floor(Math.random() * 977);
      setTimeout(() => { GB.r = 0; GB.sky = 0; GB.mag = 0; if (++i < n) setTimeout(blink, 90 + Math.random() * 120); }, 70 + Math.random() * 230); };
    blink();
  }
  plan(true);
  // build the overlay and the flash pictures once the page is up, behind the loading screen, not on the first glitch
  addEventListener('load', () => { if (ctx() === 'menu') return; try { build(); } catch (e) {} for (let i = 0; i < 3; i++) prep(i); });
  setInterval(() => {
    const now = performance.now(); if (run || now < next) return;
    const c = ctx(); if (c === 'three') needThree();
    if (c === 'menu') { if (!document.hidden) menuFlicker(); next = now + (TEST ? 6 : 14 + Math.random() * 22) * 1000; return; }
    if (!c || busy() || !trigger(c)) next = now + 4000;   // not now: try again in a moment
  }, 500);

  window.SCF_GLITCH = { stage, trigger: (k) => trigger(k), active: () => !!run };
})();
