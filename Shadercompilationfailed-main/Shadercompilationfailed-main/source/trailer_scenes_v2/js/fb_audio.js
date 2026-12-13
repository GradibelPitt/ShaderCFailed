// The final boss's sound (js/finalboss.js): every sound made in code, as in the tower (no files). The effects (the pistol as in
// js/towercombat.js, and the boss's: its roar, the lasers, the slams), and an orchestra, synthesized: low brass, strings, a choir, timpani
// and great drums, an anvil. The entrance (a score timed to the boss waking, head first) and the fight (an ostinato in D phrygian that
// gets faster and denser in the second phase). Everything goes through a low-pass (muffled while time is stopped) and a long reverb.
'use strict';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);   // midi note to Hz

export function createAudio(camera, THREE) {
  const A = { ac: null, out: null, verb: null, muffle: null, music: null, sfx: null };
  const V3 = THREE.Vector3, _cr = new V3(), _cf = new V3(), _d = new V3();
  A.init = function () {
    if (A.ac) { if (A.ac.state === 'suspended') A.ac.resume().catch(() => {}); return; }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return; const ac = A.ac = new Ctx();
      A.muffle = ac.createBiquadFilter(); A.muffle.type = 'lowpass'; A.muffle.frequency.value = 20000; A.muffle.Q.value = 0.6;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
      A.muffle.connect(comp); comp.connect(ac.destination);
      A.out = ac.createGain(); A.out.gain.value = 0; A.out.connect(A.muffle); A.out.gain.setTargetAtTime(1, ac.currentTime, 0.5);
      A.verb = ac.createConvolver(); const len = ac.sampleRate * 4.5, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.2; d[i] = lp * Math.pow(1 - i / len, 2.2); } }
      A.verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = 0.7; A.verb.connect(vg); vg.connect(A.out);
      A.music = ac.createGain(); A.music.gain.value = 0.55; A.music.connect(A.out); const mv = ac.createGain(); mv.gain.value = 0.55; A.music.connect(mv); mv.connect(A.verb);
      A.sfx = ac.createGain(); A.sfx.gain.value = 1; A.sfx.connect(A.out);
      // the place: a deep hum, wind at height, the buzz of the screens
      for (const [f, g0] of [[36.7, 0.05], [37.0, 0.05], [55, 0.012]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = g0; o.connect(g); g.connect(A.out); o.start(); }
      const n = ac.sampleRate * 4, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; A.wind = ac.createGain(); A.wind.gain.value = 0.18; src.connect(lp); lp.connect(A.wind); A.wind.connect(A.out); A.wind.connect(A.verb); src.start();
      { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 120; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 8; A.buzz = ac.createGain(); A.buzz.gain.value = 0.006; o.connect(f); f.connect(A.buzz); A.buzz.connect(A.out); o.start(); }
    } catch (e) { A.ac = null; }
  };
  const ac = () => (A.ac && A.ac.state === 'running' ? A.ac : null);
  A.running = () => !!ac();
  A.setMuffle = (k) => { if (A.muffle && A.ac) A.muffle.frequency.setTargetAtTime(k ? 650 : 20000, A.ac.currentTime, 0.08); };

  /* ---------------- effects ---------------- */
  function at(pos, vol, verbK) {
    const a = ac(); if (!a) return null; const g = a.createGain(); let k = 1, pan = 0;
    if (pos) { const d = pos.distanceTo(camera.position); k = 1 / (1 + d * d * 0.002); camera.getWorldDirection(_cf); _cr.crossVectors(_cf, camera.up).normalize(); pan = clamp(_cr.dot(_d.copy(pos).sub(camera.position).normalize()), -1, 1) * 0.8; }
    g.gain.value = vol * k;
    const pn = a.createStereoPanner ? a.createStereoPanner() : null; if (pn) { pn.pan.value = pan; g.connect(pn); pn.connect(A.sfx); } else g.connect(A.sfx);
    if (verbK) { const w = a.createGain(); w.gain.value = verbK; g.connect(w); w.connect(A.verb); }
    return g;
  }
  const noiseBufs = {};
  function noiseBuf(sec) { const a = ac(); const key = sec.toFixed(2); if (noiseBufs[key]) return noiseBufs[key]; const n = Math.floor(a.sampleRate * sec), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (noiseBufs[key] = b); }
  function burst(pos, vol, verbK, dur, type, f, q, delay, decay) {
    const a = ac(); if (!a) return; const t = a.currentTime + (delay || 0), g = at(pos, 1, verbK); if (!g) return;
    const s = a.createBufferSource(); s.buffer = noiseBuf(dur); const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const e = a.createGain(); e.gain.setValueAtTime(vol, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur * (decay || 1));
    s.connect(fl); fl.connect(e); e.connect(g); s.start(t); s.stop(t + dur);
  }
  function tone(pos, vol, verbK, type, f0, f1, dur, delay) {
    const a = ac(); if (!a) return; const t = a.currentTime + (delay || 0), g = at(pos, 1, verbK); if (!g) return;
    const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const e = a.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  let lastWarn = 0, lastFire = 0;
  A.S = {
    shot() { burst(null, 1.0, 0.7, 0.09, 'highpass', 1400, 0.7); burst(null, 0.85, 1.0, 0.35, 'lowpass', 1100, 0.6, 0, 0.8); tone(null, 0.7, 0.5, 'sine', 110, 38, 0.22); burst(null, 0.18, 0, 0.025, 'bandpass', 3800, 3, 0.045); },
    dry() { burst(null, 0.25, 0.1, 0.02, 'bandpass', 2600, 4); },
    magOut() { burst(null, 0.2, 0.1, 0.03, 'bandpass', 2200, 3); burst(null, 0.12, 0.05, 0.18, 'bandpass', 900, 2, 0.05); },
    magIn() { burst(null, 0.35, 0.15, 0.04, 'bandpass', 1500, 2.5); tone(null, 0.06, 0.1, 'triangle', 900, 700, 0.06); },
    slideRel() { burst(null, 0.4, 0.2, 0.05, 'bandpass', 2000, 2); burst(null, 0.2, 0.1, 0.03, 'highpass', 4000, 1, 0.03); },
    ricochet(pos) { burst(pos, 0.3, 0.4, 0.05, 'bandpass', 2400, 2); tone(pos, 0.08, 0.2, 'sine', 3200, 1800, 0.18, 0.01); },
    ping(pos, big) { tone(pos, big ? 0.35 : 0.22, 0.3, 'sine', 2200 + Math.random() * 1600, 1400, 0.12); burst(pos, big ? 0.5 : 0.3, 0.3, 0.06, 'bandpass', 3000, 1.5); },
    flesh(pos, core) { burst(pos, core ? 0.9 : 0.5, 0.3, core ? 0.18 : 0.1, 'lowpass', core ? 700 : 1100, 1.2); if (core) tone(pos, 0.4, 0.4, 'sine', 180, 60, 0.25); },
    hitmark(core) { tone(null, core ? 0.14 : 0.07, 0, 'triangle', core ? 2600 : 3400, core ? 2000 : 3000, 0.05); },
    hurt() { tone(null, 0.5, 0.2, 'sine', 70, 40, 0.3); burst(null, 0.4, 0.1, 0.2, 'lowpass', 300, 0.7); },
    boom(pos, big) { burst(pos, big ? 1.4 : 0.9, 1.2, big ? 1.6 : 0.9, 'lowpass', 500, 0.6, 0, 0.9); tone(pos, big ? 1.0 : 0.6, 0.8, 'sine', 70, 26, 0.8); burst(pos, 0.6, 0.6, 0.15, 'highpass', 1500, 0.7); },
    slam(pos) { A.S.boom(pos, true); burst(pos, 0.8, 0.9, 0.5, 'bandpass', 380, 1.2); tone(pos, 0.5, 0.6, 'triangle', 160, 90, 0.4); },
    whoosh(pos, up) { const a = ac(); if (!a) return; const g = at(pos, 1, 0.4); if (!g) return; const t = a.currentTime, s = a.createBufferSource(); s.buffer = noiseBuf(1.2); const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(up ? 300 : 1500, t); f.frequency.exponentialRampToValueAtTime(up ? 1600 : 250, t + 0.8); const e = a.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.7, t + 0.35); e.gain.exponentialRampToValueAtTime(0.0001, t + 1.0); s.connect(f); f.connect(e); e.connect(g); s.start(t); s.stop(t + 1.2); },
    laserWarn(pos) { const a = ac(); if (!a || a.currentTime - lastWarn < 0.09) return; lastWarn = a.currentTime; tone(pos, 0.07, 0.2, 'sine', 1500, 1900, 0.35); },
    laserFire(pos) { const a = ac(); if (!a || a.currentTime - lastFire < 0.05) return; lastFire = a.currentTime; tone(pos, 0.3, 0.5, 'sawtooth', 2400, 300, 0.22); burst(pos, 0.45, 0.4, 0.16, 'bandpass', 3200, 1.2); },
    charge(pos) { tone(pos, 0.12, 0.3, 'sine', 500, 1900, 0.42); },
    zap(pos) { tone(pos, 0.3, 0.6, 'sawtooth', 1600, 260, 0.18); burst(pos, 0.3, 0.5, 0.12, 'bandpass', 1800, 1.4); },
    whizz(pos) { tone(pos, 0.25, 0.1, 'sawtooth', 900, 300, 0.25); burst(pos, 0.2, 0.1, 0.2, 'bandpass', 2600, 4); },
    roar(pos, big) {   // many throats: saws low and grinding, swept open and shut, a scream of noise over them
      const a = ac(); if (!a) return; const g = at(pos, 1, 0.9); if (!g) return; const t = a.currentTime, D = big ? 3.2 : 2.0;
      const f = a.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(1600, t + D * 0.3); f.frequency.exponentialRampToValueAtTime(260, t + D);
      const e = a.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(big ? 0.55 : 0.4, t + 0.25); e.gain.setValueAtTime(big ? 0.55 : 0.4, t + D * 0.6); e.gain.exponentialRampToValueAtTime(0.0001, t + D);
      f.connect(e); e.connect(g);
      for (const fr of [55, 58.3, 82.4, 110.5, 164]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(fr, t); o.frequency.linearRampToValueAtTime(fr * 0.8, t + D); const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = rnd(6, 11); lg.gain.value = fr * 0.06; l.connect(lg); lg.connect(o.frequency); o.connect(f); o.start(t); o.stop(t + D); l.start(t); l.stop(t + D); }
      burst(pos, 0.35, 0.9, D, 'bandpass', 900, 0.8, 0, 0.9);
    },
    tsOn() { const a = ac(); if (!a) return; tone(null, 0.5, 0.9, 'sine', 1800, 60, 1.4); tone(null, 0.25, 0.9, 'triangle', 900, 45, 1.6); burst(null, 0.6, 0.8, 0.9, 'bandpass', 2000, 0.8, 0, 0.9); tone(null, 0.2, 1.4, 'sine', 1318, 1318, 2.5, 0.05); },
    tsOff() { tone(null, 0.35, 0.8, 'sine', 60, 1400, 0.7); A.S.whoosh(null, true); },
    tick() { tone(null, 0.12, 0.6, 'square', 2200, 2100, 0.03); },
    deny() { tone(null, 0.12, 0, 'square', 220, 200, 0.12); tone(null, 0.1, 0, 'square', 180, 170, 0.14, 0.13); },
    dodge() { burst(null, 0.32, 0.02, 0.3, 'bandpass', 900, 1.6); tone(null, 0.12, 0.3, 'sine', 180, 90, 0.25); burst(null, 0.1, 0.0, 0.08, 'highpass', 2500, 1); },
    swap() { burst(null, 0.18, 0.05, 0.06, 'bandpass', 1400, 2); },
    heal() { tone(null, 0.15, 0.5, 'sine', 520, 1040, 0.5); burst(null, 0.2, 0.2, 0.3, 'highpass', 3000, 0.6); },
    rift(pos) { tone(pos, 0.4, 0.9, 'sawtooth', 80, 40, 1.2); burst(pos, 0.5, 0.8, 1.0, 'lowpass', 300, 1.0); },
    tear() { A.S.boom(null, true); A.S.roar(null, false); tone(null, 0.6, 1.2, 'sawtooth', 300, 30, 1.6); },
  };
  A.loop = function (kind) {   // a running sound (a drone's rotors): set(pos, level, pitch), stop()
    const a = ac(); if (!a) return null; const g = a.createGain(); g.gain.value = 0; const pn = a.createStereoPanner ? a.createStereoPanner() : null;
    if (pn) { g.connect(pn); pn.connect(A.sfx); } else g.connect(A.sfx); const w = a.createGain(); w.gain.value = 0.3; g.connect(w); w.connect(A.verb);
    const nodes = [];
    for (const [f, v] of [[168, 0.5], [171, 0.5], [336, 0.25]]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f + rnd(-4, 4); const og = a.createGain(); og.gain.value = v; o.connect(og); og.connect(g); o.start(); nodes.push(o); }
    const n = a.createBufferSource(); n.buffer = noiseBuf(2); n.loop = true; const nf = a.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1700; nf.Q.value = 1.2; n.connect(nf); nf.connect(g); n.start(); nodes.push(n);
    return {
      set(pos, level, pitch) { const d = pos.distanceTo(camera.position), k = 1 / (1 + d * d * 0.006); g.gain.setTargetAtTime(level * k, a.currentTime, 0.08);
        if (pn) { camera.getWorldDirection(_cf); _cr.crossVectors(_cf, camera.up).normalize(); pn.pan.value = clamp(_cr.dot(_d.copy(pos).sub(camera.position).normalize()), -1, 1) * 0.8; }
        if (pitch) nodes[0].frequency.setTargetAtTime(168 * pitch, a.currentTime, 0.1); },
      stop() { g.gain.setTargetAtTime(0, a.currentTime, 0.1); setTimeout(() => { for (const x of nodes) { try { x.stop(); } catch (e) {} } g.disconnect(); }, 600); },
    };
  };

  /* ---------------- the orchestra ---------------- */
  function env(g, t, a, d, v, rel) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - rel)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); }
  const I = {
    brass(n, t, d, v) {   // three saws a little apart, the filter opening as it swells (the "blat" of low brass)
      const a = A.ac, f = NOTE(n), lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.exponentialRampToValueAtTime(Math.min(9000, f * 7), t + Math.min(0.35, d * 0.4)); lp.frequency.exponentialRampToValueAtTime(f * 2.5, t + d);
      const g = a.createGain(); env(g, t, Math.min(0.12, d * 0.3), d, v, Math.min(0.4, d * 0.4)); lp.connect(g); g.connect(A.music);
      for (const c of [-8, 0, 7]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(lp); o.start(t); o.stop(t + d + 0.05); }
    },
    strings(n, t, d, v, stac) {
      const a = A.ac, f = NOTE(n), lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 6); lp.Q.value = 0.5;
      const g = a.createGain(); env(g, t, stac ? 0.015 : 0.3, d, v, stac ? d * 0.6 : 0.4); lp.connect(g); g.connect(A.music);
      const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = 5.3; vg.gain.value = stac ? 0 : 6; vib.connect(vg); vib.start(t); vib.stop(t + d + 0.05);
      for (const c of [-11, -4, 4, 12]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; vg.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + d + 0.05); }
    },
    choir(n, t, d, v) {   // saws through the formants of "ah"
      const a = A.ac, f = NOTE(n), g = a.createGain(); env(g, t, Math.min(0.8, d * 0.35), d, v, Math.min(1.2, d * 0.4)); g.connect(A.music);
      const mix = a.createGain(); mix.gain.value = 1;
      for (const [ff, q, k] of [[780, 7, 1], [1150, 9, 0.6], [2600, 10, 0.25]]) { const b = a.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; const bg = a.createGain(); bg.gain.value = k * 3.2; mix.connect(b); b.connect(bg); bg.connect(g); }
      const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = 4.6; vg.gain.value = 9; vib.connect(vg); vib.start(t); vib.stop(t + d + 0.05);
      for (const c of [-9, 0, 10]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; vg.connect(o.detune); o.connect(mix); o.start(t); o.stop(t + d + 0.05); }
    },
    timp(n, t, v) {
      const a = A.ac, f = NOTE(n), o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4); o.connect(g); g.connect(A.music); o.start(t); o.stop(t + 1.5);
      const s = a.createBufferSource(); s.buffer = noiseBuf(0.3); const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const ng = a.createGain(); ng.gain.setValueAtTime(v * 0.6, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); s.connect(lp); lp.connect(ng); ng.connect(A.music); s.start(t);
    },
    boom(t, v) {   // the great drum
      const a = A.ac, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2); o.connect(g); g.connect(A.music); o.start(t); o.stop(t + 2.3);
      const s = a.createBufferSource(); s.buffer = noiseBuf(0.6); const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; const ng = a.createGain(); ng.gain.setValueAtTime(v * 0.9, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); s.connect(lp); lp.connect(ng); ng.connect(A.music); s.start(t);
    },
    anvil(t, v) { const a = A.ac; for (const f of [1250, 1790, 2410, 3330]) { const o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(v * 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; o.connect(hp); hp.connect(g); g.connect(A.music); o.start(t); o.stop(t + 0.5); } },
    snare(t, v) { const a = A.ac, s = a.createBufferSource(); s.buffer = noiseBuf(0.25); const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7; const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); s.connect(bp); bp.connect(g); g.connect(A.music); s.start(t); },
  };
  // D phrygian: D Eb F G A Bb C. midi: D1 26, D2 38, D3 50, D4 62
  const MUS = { mode: 'none', next: 0, step: 0, phase: 1, t0: 0 };
  A.musicIntro = function () {   // timed to the boss waking (js/finalboss.js: about 10 s, eyes from 0.8 s, core at 5.6 s, roar at 8 s)
    if (!ac()) return; const a = A.ac, t = a.currentTime + 0.05; MUS.mode = 'intro'; MUS.t0 = t;
    I.strings(26, t, 9.5, 0.10); I.strings(38, t, 9.5, 0.10); I.choir(50, t + 1.0, 7.5, 0.05);
    for (let i = 0; i < 40; i++) { const tt = t + i * 0.075; I.timp(38, tt, 0.05 + 0.25 * (i / 40)); }
    const eyeN = [50, 51, 53, 57, 58, 62, 63];
    eyeN.forEach((n, i) => { const tt = t + 0.8 + i * 0.35; I.brass(n - 12, tt, 0.6, 0.06); I.choir(n, tt, 4.5 - i * 0.35, 0.03); if (i % 2 === 0) I.anvil(tt, 0.05); });
    I.boom(t + 3.2, 0.7); for (const n of [38, 45, 50, 53]) I.brass(n, t + 3.2, 2.4, 0.07);
    I.boom(t + 5.6, 0.9); I.timp(38, t + 5.6, 0.5); for (const n of [34, 41, 46, 50]) I.brass(n, t + 5.6, 2.3, 0.09); for (const n of [62, 65, 69]) I.choir(n, t + 5.6, 2.8, 0.05);
    I.boom(t + 8.0, 1.0); I.boom(t + 8.35, 0.8); for (const n of [38, 39, 45, 50, 51]) I.brass(n, t + 8.0, 1.6, 0.085); for (const n of [62, 63, 69]) I.choir(n, t + 8.0, 1.8, 0.05);
    for (let i = 0; i < 6; i++) I.timp(i % 2 ? 45 : 38, t + 8.0 + i * 0.18, 0.35);
    MUS.next = t + 9.6; MUS.step = 0; MUS.queued = 'battle';
  };
  A.musicBattle = function (phase) { if (!ac()) return; MUS.phase = phase; if (MUS.mode !== 'battle' && MUS.mode !== 'intro') { MUS.mode = 'battle'; MUS.next = A.ac.currentTime + 0.1; MUS.step = 0; } };
  A.musicStop = function (fade) { if (MUS.mode === 'none') return; MUS.mode = 'none'; if (A.music && A.ac) { const g = A.music.gain, t = A.ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.0001, t + (fade || 1.5)); g.setValueAtTime(0.0001, t + (fade || 1.5) + 0.05); g.linearRampToValueAtTime(0.55, t + (fade || 1.5) + 0.3); } };
  A.musicEnd = function () {   // the end: one long chord, low
    if (!ac()) return; MUS.mode = 'none'; const t = A.ac.currentTime + 0.1;
    I.boom(t, 0.9); for (const n of [26, 38, 45, 50]) I.strings(n, t, 8, 0.09); for (const n of [50, 54, 57, 62]) I.choir(n, t + 0.5, 7.5, 0.04); for (const n of [38, 45, 50]) I.brass(n, t, 3, 0.06);
  };
  // the fight: 16 steps a bar (sixteenths), four bars round: Dm | Eb | Dm | C. Low strings in eighths, brass swelling on the bars, timpani,
  // the great drum every four bars, the choir held over it; in the second phase faster, the strings in tremolo high up, a snare, the anvil
  const PROG = [[38, 50, 53, 57], [39, 51, 55, 58], [38, 50, 53, 57], [36, 48, 52, 55]];
  const OST = [0, 0, 12, 0, 0, 1, 0, 7];
  A.musicTick = function () {
    if (!ac()) return; const a = A.ac;
    if (MUS.mode === 'intro' && a.currentTime > MUS.next - 0.2) MUS.mode = 'battle';
    if (MUS.mode !== 'battle') return;
    const p2 = MUS.phase >= 2, bpm = p2 ? 104 : 88, st = 60 / bpm / 4;
    while (MUS.next < a.currentTime + 0.3) {
      const s = MUS.step, t = MUS.next, bar = Math.floor(s / 16) % 4, ins = s % 16, ch = PROG[bar], root = ch[0];
      if (ins % 2 === 0) { const o = OST[(ins / 2) % 8]; I.strings(root - 12 + o, t, st * 1.7, 0.075, true); if (p2) I.strings(root + o, t, st * 1.6, 0.035, true); }
      if (ins === 0) { const v = bar % 2 === 0 ? 0.07 : 0.05; for (const n of ch) I.brass(n - (n > 50 ? 12 : 0), t, st * 7, v); for (const n of ch.slice(1)) I.choir(n + (p2 ? 12 : 0), t, st * 16, 0.028); I.timp(root, t, 0.32); if (bar === 0) I.boom(t, 0.6); }
      if (ins === 8) I.timp(root + 7, t, 0.22);
      if (ins === 14 && (p2 || bar % 2 === 1)) I.anvil(t, 0.06);
      if (p2) { if (ins % 4 === 2) I.snare(t, 0.08); if (ins === 0 && bar === 2) I.boom(t, 0.5); if (ins % 4 === 0) I.strings(root + 24 + (ins % 8 ? 1 : 0), t, st * 3.6, 0.018, true); }
      if (ins === 12 && bar === 3) { I.timp(root, t, 0.2); I.timp(root, t + st, 0.25); I.timp(root + 7, t + st * 2, 0.3); }
      MUS.step++; MUS.next += st;
    }
  };
  return A;
}
