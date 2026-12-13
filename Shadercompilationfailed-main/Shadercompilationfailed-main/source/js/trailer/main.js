// The trailer. Nothing here is a recording: every level is the game's own page, running live in a hidden frame (js/trailer/stage.js), filmed by
// a camera the director moves; the cutting room (js/trailer/fx.js) puts the pictures together; the score is synthesised (js/trailer/music.js).
// The cuts sit on the score's bars and beats (at(bar, beat)), and every drum the score plays shakes the picture.
import { Stage } from './stage.js';
import { FX } from './fx.js';
import { buildFuture } from './future.js';
import { buildAlley, alleyUniforms } from './alley.js';
import { BEAT, BAR, at, DURATION, HITS, buildScore, renderScore, wavOf } from './music.js';
import { SHOTS, CAPTIONS, DEFS, EVENTS, GLITCHES } from './shots.js';

const Q = new URLSearchParams(location.search);
const fit = Math.min(innerWidth, innerHeight * 16 / 9) * (window.devicePixelRatio || 1);
const FW = +Q.get('w') || Math.min(1920, Math.max(960, Math.round(fit / 16) * 16)), FH = Math.round(FW * 9 / 16);
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const master = $('film'); const fx = new FX(master); fx.size(FW, FH);
const text = document.createElement('canvas'); text.width = FW; text.height = FH; const tc = text.getContext('2d');
const host = $('stages'); host.style.width = FW + 'px'; host.style.height = FH + 'px';
// The levels are the game's own pages, but a copy of them kept for the trailer (trailer_scenes/, taken 2026-12-10): the game itself can be in
// the middle of being changed without the trailer breaking. To film the game as it is now instead, add ?live=1 to the address.
const SCENES = Q.get('live') ? '' : 'trailer_scenes/';
const stages = {}; let future = null, rk = null, alley = null;
const film = window.__film = { stages, fx, FW, FH, T: -1, shot: -1, ready: false, playing: false, log: [] };

/* ---------------- loading: every level, one after another ---------------- */
async function loadAll(onProgress) {
  future = buildFuture(fx); alley = buildAlley(fx); fx.scene('fut', alley, alleyUniforms(0, { e: [0, 1, 1], a: [3, 1, 0], f: 60 }), 0.1);
  let i = 0;
  const ONLY = Q.get('stages') ? Q.get('stages').split(',') : null, LIST = ONLY ? DEFS.filter((D) => ONLY.includes(D.id)) : DEFS;   // ?stages=hosp,hub: only these are built (for looking at a few shots; the others stay black)
  for (const D of LIST) {
    onProgress(i++, LIST.length, D.label);
    const S = stages[D.id] = new Stage(D.id, D.url, { base: SCENES, level: D.level, seed: 1979 + i * 7, hash: D.hash, search: D.search, lock: D.lock }); S.def = D; S.bgUntil = -1; S.clock = 0;
    await S.load(host);
    const t0 = performance.now(); let ok = false;
    while (performance.now() - t0 < 300000) {   // its own start-up: built, lit, and through its loading screen
      S.step(1 / 60); try { ok = !!D.ready(S.w); } catch (e) { ok = false; }
      if (ok && S.frames > 30 && !(S.w.SCF_LOADING && S.w.SCF_LOADING.active)) break;
      await new Promise((r) => setTimeout(r, S.frames % 4 ? 0 : 8));
    }
    if (!ok) throw new Error(D.label + ': did not start' + (S.errors.length ? ' (' + S.errors[0] + ')' : ''));
    S.unhash(); D.init(S); S.canvas = D.canvas ? D.canvas(S) : S.renderers[0].domElement;
    for (let k = 0; k < 6; k++) S.step(1 / 60);   // a few frames drawn, so its shaders are built before the film asks for them
    await new Promise((r) => setTimeout(r, 0));
  }
  // the rocket's film: the game's own two shaders (js/rocketlaunch.js keeps them on window.__rk), compiled here
  try { const R = (stages.hub || stages.maze).w.__rk; rk = { ext: fx.program(R.EXT), fly: fx.program(R.FLY) }; for (const p of [rk.ext, rk.fly]) fx.scene('rk', p, { uT: 0 }, 0.1); } catch (e) { film.log.push('rocket film: ' + e.message); rk = null; }
  for (const k in future) fx.scene('fut', future[k], { uT: 0, uK: 0 }, 0.1);
  onProgress(DEFS.length, DEFS.length, '');
  // (a browser tab keeps sixteen WebGL pictures alive at most: the levels' and the film's own are counted, so a seventeenth is noticed here and not as a black shot)
  film.pictures = 1 + Object.values(stages).reduce((n, X) => n + (X.glc ? X.glc.size : 0), 0); if (film.pictures > 15) film.log.push('WebGL pictures open: ' + film.pictures);
  film.ready = true;
}

/* ---------------- the lettering ---------------- */
const ZH = '"Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Noto Sans SC",sans-serif', EN = 'Bahnschrift,"DIN Alternate","Segoe UI","Helvetica Neue",Arial,sans-serif', MONO = '"Cascadia Mono",Consolas,"Lucida Console",monospace';
let textOn = false;
function drawText(T) {
  const live = CAPTIONS.filter((c) => T >= c.t0 && T < c.t1);
  if (!live.length) { if (textOn) { tc.clearRect(0, 0, FW, FH); textOn = false; } return false; }
  tc.clearRect(0, 0, FW, FH); textOn = true; const u = FH / 1080;
  for (const c of live) {
    const fin = c.fin === undefined ? 0.3 : c.fin, fout = c.fout === undefined ? 0.3 : c.fout, a = Math.min(fin ? sm(0, fin, T - c.t0) : 1, fout ? sm(0, fout, c.t1 - T) : 1), grow = 1 + 0.035 * (T - c.t0) / (c.t1 - c.t0);
    tc.save(); tc.globalAlpha = a * (c.alpha || 1); tc.textBaseline = 'middle';
    if (c.kind === 'tag') {   // a small label, bottom left, like a line in a log
      tc.textAlign = 'left'; tc.font = `600 ${22 * u}px ${MONO}`; tc.letterSpacing = (3 * u) + 'px'; tc.fillStyle = 'rgba(235,240,255,0.92)'; tc.shadowColor = 'rgba(0,0,0,0.8)'; tc.shadowBlur = 8 * u;
      const x = 96 * u, y = FH * 0.812; tc.fillRect(x, y - 13 * u, 4 * u, 26 * u); tc.fillText(c.en, x + 18 * u, y); if (c.zh) { const w = tc.measureText(c.en).width; tc.font = `600 ${21 * u}px ${ZH}`; tc.fillStyle = 'rgba(235,240,255,0.7)'; tc.fillText(c.zh, x + 18 * u + w + 22 * u, y); }
    } else {
      const y = FH * (c.y || 0.5); tc.translate(FW / 2, y); tc.scale(grow, grow); tc.textAlign = 'center'; tc.shadowColor = 'rgba(0,0,0,0.9)'; tc.shadowBlur = 24 * u;
      const big = (c.size || 64) * u;
      if (c.zh) { tc.font = `700 ${big}px ${ZH}`; tc.letterSpacing = (big * (c.track === undefined ? 0.22 : c.track)) + 'px'; tc.fillStyle = c.color || '#f4f6fb'; tc.fillText(c.zh, big * 0.11, 0); }
      if (c.en) { const s = (c.esize ? c.esize * u : (c.zh ? big * 0.3 : big * 0.62)); tc.font = `600 ${s}px ${EN}`; tc.letterSpacing = (s * (c.etrack === undefined ? 0.42 : c.etrack)) + 'px'; tc.fillStyle = c.ecolor || 'rgba(214,222,240,0.82)'; tc.fillText(c.en, s * 0.2, c.zh ? big * 0.86 : 0); }
    }
    tc.restore();
  }
  return true;
}

/* ---------------- one frame of the film ---------------- */
// the game's own glitch (js/glitch.js), in the director's hands: how far the grey model reaches from the camera, how much of it is magenta
const NOG = [0, 0, 0, 0];
function setGB(X, v) { const g = X && X.w && X.w.SCF_GB; if (g) { g.r = v[0]; g.mag = v[1]; g.seed = v[2]; g.sky = v[3]; } }
const SUB = 1 / 60;   // the levels are always stepped in sixtieths (some of them watch their own frame time and draw smaller if it runs long)
function advance(S, dt, draw) { S.clock += dt; const n = Math.max(1, Math.round(dt / SUB - 1e-6)); for (let i = 0; i < n; i++) { const last = i === n - 1; if (!(draw && last)) S.blind(true); try { S.step(dt / n); } finally { S.blind(false); } } }
let prevTex = null, lastA = null, evI = 0;
function frame(T, dt, blind) {
  const T0 = film.T; film.T = T;
  // things set going ahead of the cut that shows them
  while (evI < EVENTS.length && EVENTS[evI].t <= T) { const E = EVENTS[evI++]; if (!stages[E.st]) continue; try { E.run(stages[E.st], stages, film); } catch (e) { film.log.push('event ' + E.name + ': ' + e.message); } if (E.bg) stages[E.st].bgUntil = Math.max(stages[E.st].bgUntil, E.t + E.bg); }
  let si = film.shot; if (si < 0 || T < SHOTS[si].t0 || T >= SHOTS[si].t1) { si = SHOTS.findIndex((s) => T >= s.t0 && T < s.t1); if (si < 0) si = SHOTS.length - 1; }
  const sh = SHOTS[si], cut = si !== film.shot; const S = sh.st ? stages[sh.st] || null : null;
  if (cut) { prevTex = lastA; film.shot = si; film.cutT = sh.t0; if (sh.on && (S || !sh.st)) { try { sh.on(S, stages, film); } catch (e) { film.log.push('shot ' + si + ': ' + e.message); } } }
  const local = T - sh.t0, u = clamp(local / (sh.t1 - sh.t0), 0, 1);
  // the levels: the one on screen is filmed; any other with something under way runs on unseen
  for (const id in stages) { const X = stages[id]; if (X === S) continue; if (T < X.bgUntil) { const k = X.bgSpeed || 1, n = Math.max(1, Math.ceil(dt * k / 0.05)); X.blind(true); try { for (let i = 0; i < n; i++) { if (X.bgTask) X.bgTask(X); X.step(dt * k / n); } } finally { X.blind(false); } } }
  let A = null;
  if (S) {
    if (sh.cam) { const c = sh.cam(u, local, S); if (c) S.shoot(c.e, c.a, c.f, c.r); else S.shoot(null); } else S.shoot(null);
    setGB(S, sh.g ? sh.g(u, local) : NOG);
    if (sh.tick) sh.tick(S, local, dt, u, film);
    const sp = typeof sh.speed === 'function' ? sh.speed(u, local) : (sh.speed === undefined ? 1 : sh.speed);
    if (sp > 0 || cut) advance(S, Math.max(dt * sp, cut && sp === 0 ? SUB : 0), !blind);
    if (!blind) A = fx.fromCanvas(S.name, sh.canvas ? sh.canvas(S) : S.canvas);
  } else if (!blind) {
    if (sh.src === 'ext' || sh.src === 'fly') { if (rk) A = fx.scene('rk', rk[sh.src], { uT: sh.time(u, local) }, sh.scale || 1); }
    else if (sh.src === 'alley') A = fx.scene('fut', alley, alleyUniforms(sh.time(u, local), sh.view(u, local)), sh.scale || 1);
    else if (future[sh.src]) A = fx.scene('fut', future[sh.src], { uT: sh.time ? sh.time(u, local) : local, uK: sh.k ? sh.k(u, local) : 0 }, sh.scale || 1);
    else if (sh.src === 'title' && stages.hub) { const w = stages.hub.w; w.ttlDraw(sh.time(u, local, T)); A = fx.fromCanvas('title', w.document.getElementById('ttl')); }
  }
  if (blind) return;
  lastA = A;
  /* the print */
  const f = { time: T, bars: 1, grain: 0.055, vig: 0.55, zoom: 1, ab: 0.0015, flash: 0, fade: 0, glitch: 0, shake: [0, 0], smear: 0, sat: 1, con: 1.04 };
  // every drum in the score lands on the picture
  let punch = 0; for (const h of HITS) { const d = T - h.t; if (d < -0.02) break; if (d < 0.7) punch = Math.max(punch, (h.k / 3) * Math.exp(-Math.max(d, 0) * (h.k > 2 ? 5.5 : 9))); }
  const loud = sm(at(9), at(17), T) * (1 - sm(at(24, 4), at(25), T)) + sm(at(28), at(29), T);   // how much the picture answers: nothing in the quiet, everything at the end
  const amp = punch * clamp(0.25 + loud, 0, 1.2);
  f.zoom = 1 + 0.045 * amp; f.ab += 0.012 * amp; f.flash = 0.10 * amp * amp; f.shake = [Math.sin(T * 91.7) * 0.006 * amp, Math.cos(T * 77.3) * 0.006 * amp];
  if (T >= at(29) && T < at(41) && T - film.cutT < 0.07) { f.flash += 0.22 * (1 - (T - film.cutT) / 0.07); f.glitch = 0.05; }   // the last stretch: every cut bites
  if (sh.fx) Object.assign(f, typeof sh.fx === 'function' ? sh.fx(u, local, f, T) : sh.fx);
  let B = null; if (sh.xin && local < sh.xin && prevTex && A) { B = A; A = prevTex; f.mix = sm(0, sh.xin, local); }
  f.fade = Math.max(f.fade, 1 - sm(0, 1.2, T), sm(DURATION - 2.2, DURATION - 0.3, T));
  f.text = drawText(T); if (f.text) fx.overlay(text);
  fx.present(A, B, f);
}
film.frame = frame;
// straight to a moment of the film, running everything before it unseen (for looking at single frames)
film.seek = (T, fps = 30) => { if (T < film.T) throw new Error('the film only runs forwards: reload'); let t = Math.max(film.T, -1 / fps); while (t + 1 / fps < T - 1e-6) { t += 1 / fps; frame(t, 1 / fps, true); } frame(T, Math.max(1e-3, T - t), false); return { shot: film.shot, log: film.log.slice(-5), errs: Object.values(stages).flatMap((s) => s.errors.slice(-2).map((e) => s.name + ': ' + e)) }; };

/* ---------------- the sound ---------------- */
let AC = null, scoreBuf = null;
async function loadScore() {
  { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext; buildScore(new C(2, 2, 44100)); }   // (the beat sheet: where the drums fall)
  AC = new (window.AudioContext || window.webkitAudioContext)();
  if (!Q.get('synth')) { try { const r = await fetch('audio/trailer_score.ogg'); if (r.ok) scoreBuf = await AC.decodeAudioData(await r.arrayBuffer()); } catch (e) { scoreBuf = null; } }
  if (!scoreBuf) scoreBuf = await renderScore(AC.sampleRate);   // no rendered copy beside the page: play it from the notes (this takes a while)
  if (!Q.get('nozap')) zaps(scoreBuf);
}

// Each time the picture fails to compile, the game's own sound for it (js/glitch.js noise(): a burst of static and a thump going down)
// is laid over the score at that moment, written straight into the samples so the exported file carries it too.
function zaps(buf) {
  const sr = buf.sampleRate, n = buf.length, ch = [buf.getChannelData(0), buf.numberOfChannels > 1 ? buf.getChannelData(1) : null]; let seed = 4170417;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296 * 2 - 1; };
  for (const z of GLITCHES) {
    const k = Math.min(3, z.k || 1), g = 0.10 + 0.05 * k, o0 = Math.floor(z.t * sr), len = Math.floor(sr * (0.34 + 0.08 * k)), tl = Math.floor(sr * 0.62);
    // the static: noise through a band-pass at 1800 Hz, sharp at the front, crackling
    const w0 = 2 * Math.PI * 1800 / sr, al = Math.sin(w0) / (2 * 0.7), a0 = 1 + al, b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w0) / a0, a2 = (1 - al) / a0;
    for (let c = 0; c < 2; c++) { const d = ch[c]; if (!d) continue; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < len && o0 + i < n; i++) { const q = i / len, x = rnd() * (q < 0.08 ? 1 : (1 - q) * (1 - q)) * (rnd() > 0.96 ? 2.5 : 1), y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; if (o0 + i >= 0) d[o0 + i] += y * g * 1.6; } }
    // the thump: 110 Hz falling to 32
    let ph = 0; for (let i = 0; i < tl && o0 + i < n; i++) { const t = i / sr, f = 110 * Math.pow(32 / 110, Math.min(1, t / 0.5)); ph += 2 * Math.PI * f / sr; const v = Math.sin(ph) * (0.18 + 0.07 * k) * Math.pow(0.001 / 0.35, t / 0.6) * Math.min(1, i / (sr * 0.004));
      for (let c = 0; c < 2; c++) if (ch[c] && o0 + i >= 0) ch[c][o0 + i] += v; }
  }
  for (let c = 0; c < 2; c++) { const d = ch[c]; if (!d) continue; for (let i = 0; i < n; i++) { const x = d[i]; if (x > 0.9 || x < -0.9) d[i] = Math.sign(x) * (0.9 + 0.1 * Math.tanh((Math.abs(x) - 0.9) / 0.1)); } }
}

/* ---------------- playing it ---------------- */
async function play() {
  if (film.playing) return; film.playing = true; $('ui').classList.add('gone'); document.body.classList.add('playing');
  await AC.resume(); const src = AC.createBufferSource(); src.buffer = scoreBuf; src.connect(AC.destination); const t0 = AC.currentTime + 0.25; src.start(t0);
  let last = -1;
  const loop = () => {
    const T = AC.currentTime - t0;
    if (T >= 0) { const dt = last < 0 ? 1 / 60 : clamp(T - last, 1 / 240, 0.1); last = T; frame(T, dt, false); }
    if (T < DURATION) requestAnimationFrame(loop); else { film.done = true; $('ui').classList.remove('gone'); $('again').hidden = false; $('go').hidden = true; document.body.classList.remove('playing'); }
  };
  requestAnimationFrame(loop);
}

/* ---------------- writing it out as a video file (in this browser, frame by frame, never in a hurry) ---------------- */
async function exportVideo(fps = 60) {
  const st = $('status');
  try {
    if (!window.VideoEncoder) throw new Error('这个浏览器不支持 WebCodecs，请用新版 Chrome / Edge');
    const { Muxer, ArrayBufferTarget } = await import('https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/+esm');
    $('go').disabled = $('exp').disabled = true; film.playing = true;
    const target = new ArrayBufferTarget(), sr = scoreBuf.sampleRate;
    // what this browser can write: H.264 and AAC where it has them (Chrome and Edge on Windows and macOS do), else VP9 and Opus
    const pick = async (E, list, base) => { for (const c of list) { try { const r = await E.isConfigSupported(Object.assign({}, base, { codec: c[0] })); if (r && r.supported) return c; } catch (e) {} } return null; };
    const vcfg = { width: FW, height: FH, bitrate: FW >= 1920 ? 16e6 : 9e6, framerate: fps };
    const vc = await pick(VideoEncoder, [['avc1.640033', 'avc'], ['avc1.4d0033', 'avc'], ['avc1.42003e', 'avc'], ['vp09.00.40.08', 'vp9'], ['av01.0.08M.08', 'av1']], vcfg);
    if (!vc) throw new Error('这个浏览器没有可用的视频编码器 no video encoder here');
    const acfg = { sampleRate: sr, numberOfChannels: 2, bitrate: 192000 };
    const ac = window.AudioEncoder ? await pick(AudioEncoder, [['mp4a.40.2', 'aac'], ['opus', 'opus']], acfg) : null;
    const mux = new Muxer({ target, fastStart: 'in-memory', video: { codec: vc[1], width: FW, height: FH, frameRate: fps }, audio: ac ? { codec: ac[1], sampleRate: sr, numberOfChannels: 2 } : undefined });
    let err = null; const ve = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => { err = e; } });
    ve.configure(Object.assign({ codec: vc[0] }, vcfg));
    const N = Math.ceil((+Q.get('secs') || DURATION) * fps);
    for (let i = 0; i < N; i++) {
      if (err) throw err;
      frame(i / fps, 1 / fps, false);
      const vf = new VideoFrame(master, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); ve.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close();
      if (i % 6 === 0) { st.textContent = `正在导出 ${Math.round(i / N * 100)}%  ·  exporting frame ${i} / ${N}`; await new Promise((r) => setTimeout(r, 0)); while (ve.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4)); }
    }
    await ve.flush();
    if (ac) {
      const ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: (e) => { err = e; } }); ae.configure(Object.assign({ codec: ac[0] }, acfg));
      const L = scoreBuf.getChannelData(0), R = scoreBuf.getChannelData(1), CH = 4096;
      const end = Math.min(L.length, Math.ceil(N / fps * sr));
      for (let o = 0; o < end; o += CH) { const n = Math.min(CH, end - o), d = new Float32Array(n * 2); d.set(L.subarray(o, o + n), 0); d.set(R.subarray(o, o + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o / sr * 1e6), data: d }); ae.encode(ad); ad.close(); }
      await ae.flush();
    }
    mux.finalize(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([target.buffer], { type: 'video/mp4' })); a.download = `ShaderCompilationFailed_trailer_${FH}p${fps}.mp4`; a.click();
    st.textContent = `导出完成（${vc[1].toUpperCase()}${ac ? ' + ' + ac[1].toUpperCase() : '，无声 no audio'}），文件已下载。刷新页面可以再播放。  Done: the file has been downloaded.`;
  } catch (e) { st.textContent = '导出失败 Export failed: ' + (e && e.message || e); }
}

/* ---------------- start ---------------- */
(async () => {
  const st = $('status'), bar = $('bar');
  try {
    st.textContent = '正在准备配乐…  preparing the score';
    await loadScore();
    await loadAll((i, n, label) => { bar.style.width = (i / n * 100) + '%'; st.textContent = i < n ? `正在搭建真实场景 ${i + 1} / ${n}  ·  ${label}` : ''; });
    frame(0, 1 / 60, false);
    $('load').hidden = true; $('go').hidden = false; $('exp').hidden = false; st.textContent = `${FW} × ${FH}  ·  F 全屏 fullscreen` + (film.pictures > 15 ? `  ·  注意：WebGL 画面 ${film.pictures} 个，超过浏览器上限，个别镜头可能变黑` : '');
    $('go').onclick = play; $('again').onclick = () => location.reload(); $('exp').onclick = () => exportVideo(+Q.get('fps') || 60);
    addEventListener('keydown', (e) => { if (e.code === 'KeyF') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } if ((e.code === 'Space' || e.code === 'Enter') && !film.playing) { e.preventDefault(); play(); } });
    film.wav = async () => { const b = wavOf(scoreBuf); return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); }); };
  } catch (e) { st.textContent = '出错了 Error: ' + (e && e.message || e); film.error = String(e && e.stack || e); }
})();
