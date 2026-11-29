// The final boss's fight music (js/finalboss.js): a recorded track, audio/finalboss_bgm.ogg, looped without a seam for the whole
// fight. The file is 1:08.26 to 2:58.02 of the user's chosen track (the loop end moved from 3:00 to the nearest matching beat, with a
// 0.1 s crossfade baked into its head), so an AudioBufferSourceNode with loop = true runs on forever with no gap or click.
// installBGM(AU) takes over AU.musicIntro / musicBattle / musicStop / musicEnd / musicTick of js/fb_audio.js:
//  - the entrance keeps the synthesized score timed to the boss waking (js/fb_audio.js); the track starts as the fight begins.
//  - dying no longer cuts the music: it dips while you are dead and comes back up when you start again, without restarting.
//  - only the boss's death really stops it (a slow fade), before the closing chord.
//  - if the file can't be loaded, the old synthesized orchestra plays instead.
// Everything still runs through the master low-pass, so the music is muffled while time is stopped, like everything else.
'use strict';
const URL_BGM = 'audio/finalboss_bgm.ogg';
const VOL = 0.42, DUCK = 0.12;   // the track is mastered loud; this leaves room for the guns and the boss

export function installBGM(AU) {
  const old = { intro: AU.musicIntro, battle: AU.musicBattle, stop: AU.musicStop, end: AU.musicEnd, tick: AU.musicTick };
  const M = { bytes: null, buf: null, failed: false, src: null, gain: null, want: false, decoding: false, introUntil: 0 };
  fetch(URL_BGM).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((b) => { M.bytes = b; decode(); })
    .catch((e) => { M.failed = true; console.warn('boss music not found, using the synthesized orchestra', e); });

  function decode() {
    const ac = AU.ac; if (!ac || !M.bytes || M.buf || M.decoding) return; M.decoding = true;
    ac.decodeAudioData(M.bytes.slice(0)).then((b) => { M.buf = b; M.bytes = null; if (M.want) start(); })
      .catch((e) => { M.failed = true; console.warn('boss music could not be decoded', e); });
  }
  const ready = () => !!(M.buf && AU.ac && AU.ac.state === 'running');
  const fade = (v, tc) => { if (M.gain) { const t = AU.ac.currentTime, g = M.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(v, t, tc); } };
  function start() {
    if (!ready()) return; const ac = AU.ac;
    if (M.src) { fade(VOL, 0.6); return; }   // already running: just bring it back up
    old.stop.call(AU, 1.0);                  // hand over from the synthesized orchestra, if it was playing
    M.gain = ac.createGain(); M.gain.gain.value = 0.0001; M.gain.connect(AU.out);
    const s = M.src = ac.createBufferSource(); s.buffer = M.buf; s.loop = true; s.loopStart = 0; s.loopEnd = M.buf.duration;
    s.connect(M.gain); s.start(ac.currentTime + 0.05); fade(VOL, 0.8);
  }
  function kill(sec) {
    if (!M.src) return; const s = M.src, g = M.gain; M.src = null; M.gain = null;
    const t = AU.ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + sec);
    setTimeout(() => { try { s.stop(); } catch (e) {} g.disconnect(); }, sec * 1000 + 200);
  }
  const bossDead = () => { const b = window.__boss; return !!(b && b.B && b.B.state === 'dead'); };

  AU.musicIntro = function () {   // the entrance stays the synthesized score timed to the waking; the track follows it
    decode(); M.want = false; kill(0.5);
    old.intro.call(AU); M.introUntil = AU.ac ? AU.ac.currentTime + 9.4 : 0; M.want = true;
  };
  AU.musicBattle = function (phase) {
    decode(); M.want = true;
    if (M.failed || !M.buf) return old.battle.call(AU, phase);
    if (AU.ac && AU.ac.currentTime < M.introUntil) return;   // the tick starts it when the entrance is over
    start();
  };
  AU.musicStop = function (sec) {
    if (bossDead()) { M.want = false; kill(Math.max(sec || 0, 3.5)); return old.stop.call(AU, sec); }
    if (M.src) { fade(DUCK, 0.35); return; }   // you died (or the fight is resetting): dip, don't cut
    return old.stop.call(AU, sec);
  };
  AU.musicEnd = function () { M.want = false; kill(2.5); return old.end.call(AU); };
  AU.musicTick = function () {
    decode();
    if (M.want && !M.src && ready() && AU.ac.currentTime >= M.introUntil) start();
    if (!M.src) old.tick.call(AU);   // the synthesized orchestra runs until the track takes over (and the entrance's own score)
  };
  AU.bgm = M;
  return AU;
}
