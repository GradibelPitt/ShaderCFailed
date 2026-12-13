// The trailer's score: an orchestra made of oscillators, noise and one reverb, written note by note here and played by the Web Audio API.
// No samples, no files. 128 beats a minute, 4/4, D minor, lifting a tone to E minor for the last stretch; 44 bars and a tail.
// Everything the picture cuts to comes from the same grid: at(bar, beat) below is the one clock for both.
//   A  bars  1- 8  the dream: a drone, a piano a long way off, a held choir
//   B  bars  9-16  it starts to move: short strings, timpani, the horns find the theme
//   C  bars 17-24  lift-off: the whole orchestra
//   D  bars 25-28  the pod: a heartbeat and thunder, then the run-up
//   E  bars 29-40  the tower and the Kernel: everything, twice as hard, up a tone at 33
//   F  bars 41-44  the name
export const BPM = 128, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = 44, TAIL = 4.5;
export const at = (bar, beat = 1) => (bar - 1) * BAR + (beat - 1) * BEAT;   // seconds; bars and beats count from 1
export const DURATION = at(BARS + 1) + TAIL;
export const HITS = [];   // { t, k }: every big drum the picture may want to answer (k: 1 a timpani stroke ... 3 the whole orchestra)

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
// chords, as semitones above the key note (D): one a bar
const CH = { i: [0, 3, 7], VI: [-4, 0, 3], III: [3, 7, 10], VII: [-2, 2, 5], iv: [5, 8, 12], V: [-5, -1, 2] };
const PH1 = ['i', 'VI', 'III', 'VII'], PH2 = ['i', 'VI', 'iv', 'V'];
const chordOf = (bar) => { const b = (bar - 1) % 8; return CH[(b < 4 ? PH1 : PH2)[b % 4]]; };
const keyOf = (bar) => (bar >= 33 ? 52 : 50);   // D3, then E3
// the theme: [beat, length in beats, semitones above the key note], two four-bar halves
const THEME = [
  [[1, 2, 7], [3, 2, 12]], [[1, 3, 15], [4, 1, 12]], [[1, 2, 10], [3, 2, 15]], [[1, 3, 14], [4, 1, 17]],
  [[1, 2, 19], [3, 2, 15]], [[1, 3, 12], [4, 1, 15]], [[1, 2, 17], [3, 2, 20]], [[1, 4, 19]],
];

export function buildScore(ctx) {
  HITS.length = 0;
  const sr = ctx.sampleRate;
  /* ---- the room ---- */
  const master = ctx.createGain(); master.gain.value = 0.42;
  { const g = master.gain; g.setValueAtTime(0.42, 0); g.linearRampToValueAtTime(0.5, at(8)); g.linearRampToValueAtTime(0.62, at(9)); g.linearRampToValueAtTime(0.76, at(13)); g.linearRampToValueAtTime(0.9, at(17));   // the long climb
    g.setValueAtTime(0.9, at(24, 4)); g.linearRampToValueAtTime(0.6, at(25, 2)); g.setValueAtTime(0.6, at(27)); g.linearRampToValueAtTime(0.98, at(29)); g.setValueAtTime(0.98, at(40, 4)); g.linearRampToValueAtTime(1.05, at(41)); }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
  const clip = ctx.createWaveShaper(); { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.6; c[i] = Math.tanh(x) / Math.tanh(1.6); } clip.curve = c; }
  const out = ctx.createGain(); out.gain.value = 0.82;
  const hp0 = ctx.createBiquadFilter(); hp0.type = 'highpass'; hp0.frequency.value = 32; hp0.Q.value = 0.6;
  master.connect(hp0); hp0.connect(comp); comp.connect(clip); clip.connect(out); out.connect(ctx.destination);
  const verb = ctx.createConvolver(); {
    const len = Math.floor(sr * 3.4), b = ctx.createBuffer(2, len, sr); let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296 * 2 - 1; };
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len, e = Math.pow(1 - t, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); const k = 0.55 - 0.45 * t; lp += (rnd() - lp) * k; d[i] = lp * e; } }
    verb.buffer = b;
  }
  const wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(master);
  const bus = (dry, send, pan = 0) => { const g = ctx.createGain(); g.gain.value = dry; const s = ctx.createGain(); s.gain.value = send; let o = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); o = p; } o.connect(master); g.connect(s); s.connect(verb); return g; };
  const B = { strHi: bus(0.78, 0.34, 0.25), strLo: bus(0.8, 0.22, -0.2), pad: bus(0.44, 0.5), brass: bus(0.85, 0.45, 0.1), choir: bus(0.7, 0.75), piano: bus(0.9, 0.9, -0.1), drums: bus(0.62, 0.3), fx: bus(0.6, 0.5), sub: bus(0.42, 0.02) };
  const noiseBuf = (() => { const b = ctx.createBuffer(1, sr * 2, sr), d = b.getChannelData(0); let s = 99; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) | 0; d[i] = ((s >>> 8) & 0xffff) / 32768 - 1; } return b; })();
  const noise = (t, dur) => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(t, (t * 0.731) % 1.7); n.stop(t + dur + 0.05); return n; };
  const osc = (type, f, t, dur, cents = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.start(t); o.stop(t + dur + 0.05); return o; };
  const adsr = (t, a, peak, d, sus, hold, r) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.linearRampToValueAtTime(peak * sus, t + a + d); g.gain.setValueAtTime(peak * sus, t + Math.max(a + d, hold)); g.gain.linearRampToValueAtTime(0, t + Math.max(a + d, hold) + r); return g; };

  /* ---- the players ---- */
  // short strings, off the string: the engine of the thing
  function spic(t, m, vel, dst, len = 0.13) {
    const f = mtof(m), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(900 + vel * 5200, t); lp.frequency.exponentialRampToValueAtTime(500 + vel * 700, t + len);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.5, t + 0.007); g.gain.exponentialRampToValueAtTime(0.0006, t + len + 0.06);
    for (const c of [-8, 7]) osc('sawtooth', f, t, len + 0.08, c).connect(lp); lp.connect(g); g.connect(dst);
  }
  // long strings and the pad under everything
  function longStr(t, m, dur, vel, dst, bright = 1900) {
    const f = mtof(m), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = bright; lp.Q.value = 0.5;
    const g = adsr(t, Math.min(0.35, dur * 0.4), vel * 0.22, 0.1, 0.9, dur, 0.45);
    const lfo = osc('sine', 5.3, t, dur + 0.6), ld = ctx.createGain(); ld.gain.value = 6; lfo.connect(ld);
    for (const c of [-10, 0, 9]) { const o = osc('sawtooth', f, t, dur + 0.5, c); ld.connect(o.detune); o.connect(lp); } lp.connect(g); g.connect(dst);
  }
  // horns and trombones: the filter opens with the breath
  function brass(t, m, dur, vel, dst) {
    const f = mtof(m), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(700 + vel * 3000, t + 0.09); lp.frequency.linearRampToValueAtTime(500 + vel * 1700, t + Math.max(0.2, dur));
    const g = adsr(t, 0.05, vel * 0.34, 0.12, 0.8, dur, 0.16);
    const lfo = osc('sine', 5, t + 0.25, dur + 0.2), ld = ctx.createGain(); ld.gain.value = 5; lfo.connect(ld);
    for (const c of [-5, 4]) { const o = osc('sawtooth', f, t, dur + 0.25, c); ld.connect(o.detune); o.connect(lp); }
    const sq = osc('square', f, t, dur + 0.25, 2), sg = ctx.createGain(); sg.gain.value = 0.25; sq.connect(sg); sg.connect(lp); lp.connect(g); g.connect(dst);
  }
  // voices: a buzz through the three resonances of "ah"
  function voice(t, m, dur, vel, dst, att = 0.28) {
    const f = mtof(m), g = adsr(t, att, vel * 0.5, 0.1, 0.85, dur, 0.5), pre = ctx.createGain(); pre.gain.value = 1;
    const lfo = osc('sine', 5.6, t, dur + 0.7), ld = ctx.createGain(); ld.gain.value = 9; lfo.connect(ld);
    for (const c of [-12, 3, 11]) { const o = osc('sawtooth', f, t, dur + 0.6, c); ld.connect(o.detune); o.connect(pre); }
    for (const [ff, q, gg] of [[720, 5, 1], [1150, 7, 0.55], [2700, 9, 0.22]]) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; const fg = ctx.createGain(); fg.gain.value = gg; pre.connect(bp); bp.connect(fg); fg.connect(g); }
    g.connect(dst);
  }
  function piano(t, m, vel) {
    const f = mtof(m);
    [[1, 1, 2.6], [2.003, 0.42, 1.7], [3.01, 0.2, 1.1], [4.03, 0.1, 0.7], [5.06, 0.05, 0.5]].forEach(([k, a, d]) => {
      const o = osc('sine', f * k, t, d + 0.1), g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * a * 0.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(g); g.connect(B.piano); });
  }
  function timp(t, m, vel, k = 1) {
    const f = mtof(m), o = ctx.createOscillator(); o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); o.start(t); o.stop(t + 1.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + 1.3); o.connect(g); g.connect(B.drums);
    const n = noise(t, 0.12), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const ng = ctx.createGain(); ng.gain.setValueAtTime(vel * 0.8, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.11); n.connect(lp); lp.connect(ng); ng.connect(B.drums);
    HITS.push({ t, k });
  }
  function taiko(t, vel, pitch = 1) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(150 * pitch, t); o.frequency.exponentialRampToValueAtTime(52 * pitch, t + 0.12); o.start(t); o.stop(t + 0.6);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45); o.connect(g); g.connect(B.drums);
    const n = noise(t, 0.09), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520 * pitch; bp.Q.value = 0.7; const ng = ctx.createGain(); ng.gain.setValueAtTime(vel * 0.7, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.08); n.connect(bp); bp.connect(ng); ng.connect(B.drums);
  }
  function snare(t, vel) {
    const n = noise(t, 0.14), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 0.6; const g = ctx.createGain(); g.gain.setValueAtTime(vel * 0.55, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.12); n.connect(bp); bp.connect(g); g.connect(B.drums);
    const o = osc('triangle', 190, t, 0.1), og = ctx.createGain(); og.gain.setValueAtTime(vel * 0.3, t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.08); o.connect(og); og.connect(B.drums);
  }
  function crash(t, vel, dur = 2.2) {
    const n = noise(t, dur), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.42, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); n.connect(hp); hp.connect(g); g.connect(B.fx);
  }
  function sub(t, vel, dur = 2.4, f0 = 62) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.5, t + dur * 0.7); o.start(t); o.stop(t + dur + 0.1);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(g); g.connect(B.sub);
  }
  // the horn of the trailer houses: a stack of saws pushed into a shaper, the filter leaning open
  function braam(t, m, dur, vel) {
    const f = mtof(m), sh = ctx.createWaveShaper(); { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 3; c[i] = Math.tanh(x); } sh.curve = c; }
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4; lp.frequency.setValueAtTime(240, t); lp.frequency.exponentialRampToValueAtTime(2300, t + dur * 0.35); lp.frequency.exponentialRampToValueAtTime(420, t + dur);
    const pre = ctx.createGain(); pre.gain.value = 0.5; const g = adsr(t, 0.07, vel * 0.3, 0.2, 0.85, dur * 0.8, dur * 0.35);
    for (const [k, c] of [[1, -14], [1, 0], [1, 13], [2, -6], [2, 7], [0.5, 0], [3, 0]]) osc('sawtooth', f * k, t, dur * 1.2 + 0.2, c).connect(pre);
    pre.connect(sh); sh.connect(lp); lp.connect(g); g.connect(B.brass);
  }
  function riser(t, dur, vel) {
    const n = noise(t, dur), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(vel * 0.5, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.03); n.connect(bp); bp.connect(g); g.connect(B.fx);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur); o.start(t); o.stop(t + dur + 0.05);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; const og = ctx.createGain(); og.gain.setValueAtTime(0.0005, t); og.gain.exponentialRampToValueAtTime(vel * 0.12, t + dur); og.gain.linearRampToValueAtTime(0, t + dur + 0.03); o.connect(lp); lp.connect(og); og.connect(B.fx);
  }
  function swell(t, dur, vel) {   // a cymbal rolled up into the bar line
    const n = noise(t, dur), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200; const g = ctx.createGain(); g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(vel * 0.4, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.04); n.connect(hp); hp.connect(g); g.connect(B.fx);
  }
  function thunder(t, vel) {
    const n = noise(t, 3), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(140, t + 2.4);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.01); g.gain.exponentialRampToValueAtTime(vel * 0.3, t + 0.3); g.gain.linearRampToValueAtTime(vel * 0.42, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0005, t + 2.9); n.connect(lp); lp.connect(g); g.connect(B.fx);
    sub(t, vel * 0.7, 1.8, 48); HITS.push({ t, k: 2 });
  }
  function heart(t, vel) { for (const [d, v] of [[0, 1], [0.21, 0.7]]) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(74, t + d); o.frequency.exponentialRampToValueAtTime(40, t + d + 0.12); o.start(t + d); o.stop(t + d + 0.3);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(vel * v, t + d + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + d + 0.22); o.connect(g); g.connect(B.sub); } }
  // the whole orchestra on one stroke
  function hit(t, key, vel = 1) { timp(t, key - 12, vel); taiko(t, vel, 0.8); taiko(t + 0.012, vel * 0.8, 1.25); sub(t, vel * 0.9); crash(t, vel); HITS[HITS.length - 1].k = 3; }

  /* ---- A: the dream (1-8) ---- */
  { const t0 = at(1);
    for (const [m, c] of [[26, 0], [38, 4], [38, -5], [45, 2]]) { const o = osc(m < 30 ? 'sine' : 'sawtooth', mtof(m), t0, at(9) - t0 + 1, c), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(180, t0); lp.frequency.linearRampToValueAtTime(520, at(9));
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(m < 30 ? 0.1 : 0.05, t0 + 3); g.gain.setValueAtTime(m < 30 ? 0.1 : 0.05, at(8, 3)); g.gain.linearRampToValueAtTime(0, at(9) + 0.6); o.connect(lp); lp.connect(g); g.connect(B.pad); }
    sub(t0 + 0.02, 0.35, 3.5, 55); HITS.push({ t: t0, k: 1 });
    // the piano: the theme's first notes, one at a time, with room between them
    const P = [[1, 1, 69], [1, 3, 74], [2, 1, 77], [2, 4, 74], [3, 1, 72], [3, 3, 77], [4, 1, 76], [5, 1, 81], [5, 3, 77], [6, 1, 74], [6, 4, 77], [7, 1, 79], [7, 3, 82], [8, 1, 81]];
    for (const [b, bt, m] of P) { piano(at(b, bt), m, 0.5); if (b >= 5) piano(at(b, bt), m - 12, 0.3); }
    for (let b = 5; b <= 8; b++) { const c = chordOf(b); for (const s of c) voice(at(b), 62 + s, BAR * 0.95, 0.045 + 0.012 * (b - 5), B.choir, 0.7); }
    for (let b = 5; b <= 8; b++) { const c = chordOf(b); longStr(at(b), 50 + c[0] - 12, BAR, 0.3, B.pad, 700); longStr(at(b), 50 + c[2], BAR, 0.2, B.pad, 1200); }
    sub(at(5), 0.35, 3, 55); HITS.push({ t: at(5), k: 1 });
    swell(at(8, 3), BEAT * 2, 0.5); riser(at(8, 1), BAR, 0.35);
  }
  /* ---- the ostinato, B to E: eight (then sixteen) to the bar on the chord ---- */
  const OST = [0, 0, 2, 0, 1, 0, 2, 0];   // which chord note: root, root, fifth, root, third...
  for (let bar = 9; bar <= 40; bar++) {
    if (bar >= 25 && bar <= 28) continue;
    const key = keyOf(bar), c = chordOf(bar), sec = bar < 17 ? 'B' : bar < 25 ? 'C' : 'E';
    const grow = sec === 'B' ? 0.42 + 0.05 * (bar - 9) : sec === 'C' ? 0.85 : 0.95;
    for (let i = 0; i < 8; i++) {
      const t = at(bar) + i * BEAT / 2, acc = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.8 : 0.62;
      spic(t, key + c[0] - 12 + (i % 4 === 3 ? 12 : 0), grow * acc, B.strLo, 0.15);          // celli and basses
      spic(t, key + 12 + c[OST[i]], grow * acc * (sec === 'B' && bar < 11 ? 0.55 : 0.8), B.strHi);   // violas
      if (sec === 'E') { spic(t, key + 24 + c[OST[(i + 2) % 8]], grow * acc * 0.6, B.strHi, 0.09); spic(t + BEAT / 4, key + 24 + c[OST[(i + 5) % 8]], grow * 0.42, B.strHi, 0.08); spic(t + BEAT / 4, key + 12 + c[0], grow * 0.4, B.strLo, 0.09); }
      else if (sec === 'C') spic(t, key + 24 + c[OST[(i + 2) % 8]], grow * acc * 0.5, B.strHi, 0.1);
    }
    // the harmony held underneath
    const pv = sec === 'B' ? 0.3 + 0.03 * (bar - 9) : 0.6;
    longStr(at(bar), key + c[0] - 12, BAR, pv, B.pad, 900); longStr(at(bar), key + c[1], BAR, pv * 0.8, B.pad, 1700); longStr(at(bar), key + c[2], BAR, pv * 0.8, B.pad, 1700); if (sec !== 'B') longStr(at(bar), key + 12 + c[0], BAR, pv * 0.7, B.pad, 2600);
  }
  /* ---- B: it starts to move (9-16) ---- */
  for (let bar = 9; bar <= 16; bar++) {
    const key = keyOf(bar), c = chordOf(bar);
    timp(at(bar), key + c[0] - 12, bar < 13 ? 0.6 : 0.8); if (bar >= 13) { timp(at(bar, 3), key + c[0] - 12, 0.55); taiko(at(bar, 2.5), 0.4); taiko(at(bar, 4), 0.5); taiko(at(bar, 4.5), 0.6, 1.2); }
    if (bar >= 11) { taiko(at(bar, 1), 0.5, 0.9); taiko(at(bar, 3), 0.42); }
    if (bar >= 13) for (const [bt, len, s] of THEME[bar - 13]) { brass(at(bar, bt), key + s, len * BEAT * 0.94, 0.5, B.brass); brass(at(bar, bt), key + s - 12, len * BEAT * 0.94, 0.42, B.brass); }
  }
  for (let i = 0; i < 16; i++) snare(at(16) + i * BEAT / 4, 0.12 + 0.045 * i);
  riser(at(15, 3), BEAT * 6, 0.7); swell(at(16, 2), BEAT * 3, 0.8); for (const s of CH.V) voice(at(16), 62 + s, BAR * 0.96, 0.1, B.choir, 1.2);
  /* ---- C: lift-off (17-24) ---- */
  hit(at(17), 50, 1); braam(at(17), 38, BAR * 1.6, 0.8);
  for (let bar = 17; bar <= 24; bar++) {
    const key = keyOf(bar), c = chordOf(bar), last = bar === 24;
    for (const [bt, len, s] of THEME[bar - 17]) { for (const o of [0, -12, 12]) brass(at(bar, bt), key + s + o, len * BEAT * 0.95, o === 12 ? 0.42 : 0.72, B.brass); }
    for (const s of c) { voice(at(bar), 62 + s, BAR * 0.97, 0.13, B.choir, 0.12); voice(at(bar), 50 + s, BAR * 0.97, 0.1, B.choir, 0.12); }
    brass(at(bar), key + c[0] - 12, BAR * 0.96, 0.55, B.brass); brass(at(bar), key + c[2] - 12, BAR * 0.96, 0.4, B.brass);
    if (bar > 17) timp(at(bar), key + c[0] - 12, 0.9); if (bar === 21) { hit(at(21), 50, 0.9); }
    if (!last) { for (const [bt, v, p] of [[1, 0.85, 0.8], [2.5, 0.6, 1], [3, 0.8, 0.85], [4, 0.55, 1.1], [4.5, 0.7, 1.25]]) taiko(at(bar, bt), v, p); if (bar % 2 === 0) for (let i = 0; i < 4; i++) taiko(at(bar, 4) + i * BEAT / 4, 0.4 + 0.12 * i, 1.3 - 0.1 * i); }
    else { for (const bt of [1, 2, 3]) { taiko(at(bar, bt), 0.9, 0.8); timp(at(bar, bt), key + c[0] - 12, 0.85); } }
  }
  /* ---- D: the pod (25-28) ---- */
  { hit(at(25), 45, 0.5); HITS[HITS.length - 1].k = 2;
    for (let bar = 25; bar <= 28; bar++) for (const bt of [1, 3]) heart(at(bar, bt), bar < 28 ? 0.55 : 0.35);
    for (const [m, c] of [[33, 0], [45, 5], [45, -6]]) { const t0 = at(25), o = osc(m < 40 ? 'sine' : 'sawtooth', mtof(m), t0, BAR * 4 + 0.5, c), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(200, t0); lp.frequency.exponentialRampToValueAtTime(1400, at(29));
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(m < 40 ? 0.1 : 0.04, t0 + 1); g.gain.linearRampToValueAtTime(m < 40 ? 0.16 : 0.16, at(28, 4)); g.gain.linearRampToValueAtTime(0, at(29) + 0.1); o.connect(lp); lp.connect(g); g.connect(B.pad); }
    // high strings, a cluster that will not settle
    for (const m of [81, 82, 88]) longStr(at(25, 2), m, BAR * 2.6, 0.12, B.strHi, 5000);
    piano(at(25, 3), 69, 0.45); piano(at(26, 1), 74, 0.45); piano(at(26, 3), 77, 0.5);
    thunder(at(27), 0.7); thunder(at(27, 3), 0.5);
    for (const s of CH.V) { voice(at(27), 62 + s, BAR * 1.98, 0.16, B.choir, 2.6); voice(at(27), 74 + s, BAR * 1.98, 0.1, B.choir, 2.8); brass(at(28), 50 + s - 12, BAR * 0.97, 0.5, B.brass); }
    for (let i = 0; i < 16; i++) { snare(at(28) + i * BEAT / 4, 0.14 + 0.055 * i); if (i >= 8) taiko(at(28) + i * BEAT / 4, 0.25 + 0.07 * (i - 8), 1.1); }
    riser(at(27, 1), BAR * 2, 0.95); swell(at(28, 1), BAR, 0.9);
  }
  /* ---- E: the tower and the Kernel (29-40) ---- */
  for (let bar = 29; bar <= 40; bar++) {
    const key = keyOf(bar), c = chordOf(bar), run = bar >= 39;
    if (bar === 29 || bar === 33 || bar === 37) { hit(at(bar), key, 1); braam(at(bar), key - 12, BAR * 1.5, 0.85); } else timp(at(bar), key + c[0] - 12, 1);
    if (!run) {
      for (const [bt, len, s] of THEME[(bar - 29) % 8]) { for (const o of [0, -12, 12]) brass(at(bar, bt), key + s + o, len * BEAT * 0.95, o === 12 ? 0.5 : 0.8, B.brass); }
      // the choir on the beat, hard: four strokes a bar
      for (let bt = 1; bt <= 4; bt++) for (const s of c) { voice(at(bar, bt), 62 + (key - 50) + s, BEAT * 0.62, 0.16, B.choir, 0.03); voice(at(bar, bt), 50 + (key - 50) + s, BEAT * 0.62, 0.12, B.choir, 0.03); }
      for (const [bt, v, p] of [[1, 1, 0.75], [1.75, 0.5, 1.1], [2, 0.75, 0.9], [2.5, 0.55, 1.2], [3, 0.95, 0.75], [3.5, 0.5, 1.1], [4, 0.8, 0.9], [4.5, 0.65, 1.25]]) taiko(at(bar, bt), v, p);
      for (const bt of [2, 4]) snare(at(bar, bt), 0.55);
      if (bar % 2 === 0) for (let i = 0; i < 6; i++) taiko(at(bar, 3.5) + i * BEAT / 4, 0.45 + 0.1 * i, 1.4 - 0.1 * i);
      timp(at(bar, 3), key + c[0] - 12, 0.7); brass(at(bar), key + c[0] - 12, BAR * 0.96, 0.6, B.brass); brass(at(bar), key + c[2] - 12, BAR * 0.96, 0.45, B.brass);
    } else {
      // the last two bars: the dominant, hammered: quavers, then semiquavers
      const V = CH.V, n = bar === 39 ? 8 : 16, step = BAR / n;
      for (let i = 0; i < n; i++) { const t = at(bar) + i * step, v = 0.7 + 0.3 * (i / n) + (bar === 40 ? 0.1 : 0); taiko(t, Math.min(1, v), i % 2 ? 1.15 : 0.8); snare(t, 0.3 + 0.3 * i / n);
        if (bar === 39 || i % 2 === 0) { for (const s of V) { brass(t, key + s, step * (bar === 39 ? 0.7 : 1.4), 0.75, B.brass); voice(t, 62 + (key - 50) + s, step * (bar === 39 ? 0.7 : 1.4), 0.15, B.choir, 0.02); } brass(t, key + V[0] - 12, step * 0.8, 0.8, B.brass); timp(t, key + V[0] - 12, 0.75); } }
    }
  }
  crash(at(31), 0.6); crash(at(35), 0.7); swell(at(32, 3), BEAT * 2, 0.7); swell(at(36, 3), BEAT * 2, 0.8); riser(at(39), BAR * 2, 1); swell(at(40), BAR, 1);
  /* ---- F: the name (41-44) ---- */
  { const t = at(41), key = 52;
    hit(t, key - 12, 1); hit(t + 0.02, key, 0.8); braam(t, key - 24, BAR * 3.2, 1); braam(t, key - 12, BAR * 2.6, 0.7); sub(t, 1, 5, 58);
    for (const s of [0, 7, 12, 15, 19]) { voice(t, 52 + s, BAR * 3, 0.14, B.choir, 0.05); longStr(t, key + s, BAR * 3.2, 0.5, B.pad, 2400); }
    brass(t, key, BAR * 2.8, 0.8, B.brass); brass(t, key + 7, BAR * 2.8, 0.7, B.brass); brass(t, key - 12, BAR * 2.8, 0.8, B.brass);
    // the window hangs: one more stroke, where the picture smears
    hit(at(43), key - 12, 0.7); HITS[HITS.length - 1].k = 2;
    piano(at(43, 3), 71, 0.5); piano(at(44, 1), 76, 0.5); piano(at(44, 3), 79, 0.5); piano(at(45, 1), 76, 0.45); piano(at(45, 1), 64, 0.4);
  }
  HITS.sort((a, b) => a.t - b.t);
  return { duration: DURATION };
}

// the whole score, played into a buffer (it takes a few seconds), so the film can start it on the exact sample
export async function renderScore(sampleRate = 44100) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(2, Math.ceil(DURATION * sampleRate), sampleRate); buildScore(ctx);
  return ctx.startRendering();
}
export function wavOf(buf) {
  const n = buf.length, ch = buf.numberOfChannels, sr = buf.sampleRate, ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); ws(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const d = []; for (let c = 0; c < ch; c++) d.push(buf.getChannelData(c)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const x = Math.max(-1, Math.min(1, d[c][i])); v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}
