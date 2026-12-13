// The shot list (third cut, 2026-12-10): which of the game's places is on screen when, and where the camera is.
// This cut is about the game's name. A perfect dream (the pool, the hospital, the field), and on the first drum it fails to compile: the
// hospital drops to its grey model with the compiler's error hanging in the room, and after it every place in the dream loses its
// materials, one a bar (the game's own glitch, js/glitch.js: the director sets window.SCF_GB, the levels' own shaders do the rest).
// Then the way out (the rocket, the Moon, the relay), the door that opens on nothing, the pod, and the real world, which never glitches:
// the field of towers, the drones, the Kernel, the Spire. No lettering is added anywhere: the only words are the game's own.
// Times are bars and beats of the score (128 bpm): add(bar, beat, lengthInBeats, shot). A shot names a stage (one of the game's pages,
// DEFS below) and gives a camera: a function of u (0 to 1 through the shot) returning eye, look-at, lens (vertical degrees) and roll;
// no camera means the game's own first-person view. g(u, l) gives the glitch for the shot: [metres of grey model round the camera,
// share of it in missing-texture magenta, seed, grey sky]. EVENTS are things done to a level at a moment (a shelf pushed over, a door
// opened), usually a little before the cut that shows them. GLITCHES are the moments the game's own static-and-thump is laid over the score.
import { at, BEAT, BAR, DURATION } from './music.js';
import { heroAt } from './alley.js';

const L = (a, b, t) => a + (b - a) * t, L3 = (a, b, t) => [L(a[0], b[0], t), L(a[1], b[1], t), L(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t), out = (t) => 1 - (1 - t) * (1 - t), clamp01 = (x) => Math.max(0, Math.min(1, x));
// eye e0 -> e1, looking at a0 (-> a1); lens f0 -> f1; roll r0 -> r1
const dolly = (e0, e1, a0, a1, f0 = 65, f1 = f0, r0 = 0, r1 = r0, ez = (x) => x) => (u) => { const k = ez(u); return { e: L3(e0, e1, k), a: L3(a0, a1 || a0, k), f: L(f0, f1, k), r: L(r0, r1, k) }; };
const orbit = (c, R0, R1, h0, h1, a0, a1, look, f0, f1 = f0, r0 = 0, r1 = r0) => (u) => { const a = L(a0, a1, u), R = L(R0, R1, u); return { e: [c[0] + Math.cos(a) * R, L(h0, h1, u), c[2] + Math.sin(a) * R], a: look, f: L(f0, f1, u), r: L(r0, r1, u) }; };

/* ---------------- the stages: the game's pages, and what each needs before it can be filmed ---------------- */
const gl = (S) => S.w.document.getElementById('gl');
export const DEFS = [
  { id: 'playroom', label: '游乐室 PLAYROOM', url: 'playroom.html', ready: (w) => w.__pr, init(S) { S.hold(S.cams[0]); } },
  // the hospital: out of bed, and the compiler's error window found (it is in the room from the start, not shown until it all breaks)
  { id: 'hosp', label: '医院 HOSPITAL', url: 'hospital.html', ready: (w) => w.__hosp, init(S) { const h = S.w.__hosp; S.hold(h.camera); h.skipIntro(); S.skip(0.6, 1 / 60);
    h.scene.traverse((o) => { const i = o.isMesh && o.material && o.material.map && o.material.map.image; if (i && i.width === 1024 && i.height === 400 && !S.err) S.err = o.parent; }); } },
  { id: 'maze', label: '棋格房间 CHECKERED ROOM', url: 'level1.html', ready: (w) => w.__cp && w.__cp.G.mode === 'play', canvas: gl, init(S) { S.holdEngine(); } },
  { id: 'hub', label: '选关大厅 LEVEL SELECT', url: 'hub.html', ready: (w) => w.__cp && w.__cp.G.mode === 'hub', canvas: gl, init(S) { S.holdEngine(); S.w.ttlOff(); S.skip(1.5); } },
  { id: 'store', label: '商店与影院 STORE AND CINEMA', url: 'store.html', ready: (w) => w.__storeReady, init(S) { S.hold(S.w.__store.camera); S.skip(1); } },
  { id: 'stagey', label: '后台 BACKSTAGE', url: 'backstage.html', ready: (w) => w.__bs, init(S) { S.hold(S.w.__bs.camera); S.skip(0.5); } },
  { id: 'moon', label: '月球空间站 MOON STATION', url: 'moonstation.html', ready: (w) => w.__moon, init(S) { const m = S.w.__moon; S.hold(m.camera); m.skipFade(); S.skip(0.5); } },
  // the relay: it stands still unless the mouse is its own (lock), and it opens with a fade
  { id: 'sat', label: '中继卫星 RELAY 0417', url: 'satellite.html', lock: true, ready: (w) => w.__sat, init(S) { S.hold(S.cams[0]); S.skip(1.6, 1 / 60); } },
  // the tower opens in the pod with your eyes shut: run it on to just before they open, and leave it there for the film
  { id: 'tower', label: '黑塔 BLACK TOWER', url: 'blacktower.html', ready: (w) => w.__tower, init(S) { const t = S.w.__tower; S.hold(t.camera); for (let i = 0; i < 400 && !(t.INTRO.phase !== 'wait' && t.INTRO.t >= 2.38); i++) S.skip(1 / 60, 1 / 60); } },
  { id: 'top', label: '塔顶与缆车 THE FIELD', url: 'towertop.html', ready: (w) => w.__top, init(S) { const t = S.w.__top; S.hold(t.camera); t.jump('roof'); S.skip(1.2, 1 / 60); } },
  { id: 'spire', label: '尖塔 THE SPIRE', url: 'spire.html', ready: (w) => w.__spire, init(S) { S.hold(S.w.__spire.camera); S.skip(1, 1 / 60); } },
  { id: 'boss', label: '内核 THE KERNEL', url: 'finalboss.html', ready: (w) => w.__boss, init(S) { const b = S.w.__boss; S.hold(b.camera); b.startIntro(); S.skip(0.3); b.skip(); S.skip(2.5); S.vm = S.scenes.filter((s) => s !== S.w.__SC); for (const s of S.vm) s.visible = false; } },
];

export const SHOTS = [], EVENTS = [], CAPTIONS = [], GLITCHES = [];
const add = (bar, beat, beats, d) => { const t0 = at(bar, beat); SHOTS.push(Object.assign({ t0, t1: t0 + beats * BEAT }, d)); };
const ev = (t, st, name, run, bg) => EVENTS.push({ t, st, name, run, bg });
const zap = (t, k = 1) => GLITCHES.push({ t, k });
const quiet = { grain: 0.075, sat: 0.92, vig: 0.75 };
const world = (n) => (S) => { S.w.__cp.P.w = n; };
const towerVM = (S, on) => { try { S.w.__tower.COMBAT.VM.scene.visible = on; } catch (e) {} };
const safe = (S) => { const b = S.w.__boss; b.S.inv = 9; b.S.hp = b.BAL.playerHP; };   // nobody dies in a trailer
// the grey spreading out from the camera over a shot, to R metres; now and then a whole surface in magenta
const spread = (R, mag = 0.12, d = 0.75, r0 = 0) => (u, l) => [L(r0, R, ease(clamp01(u / d))), Math.floor(l / 0.32) % 3 === 1 ? mag : 0, 17 + Math.floor(l / 0.32) * 131, 0];
const GREY = () => [1e5, 0, 7, 1], GREYM = (u, l) => [1e5, 0.16, 7 + Math.floor(l / 0.1) * 131, 1];
// the moment a shot loses its materials: the picture slips, the colour goes for an instant
const snapFx = (l, k = 1) => { const e = Math.exp(-l * 9); return { glitch: 0.09 * k * e, flash: 0.35 * k * e, ab: 0.0015 + 0.012 * k * e }; };

/* the hospital. Clean until bar 9; from the first drum on it is the grey model, the compiler's window hanging in Dr. Lin's office. */
const hospBreak = (S) => { if (S.grey) return; S.grey = true; const h = S.w.__hosp; h.goGrey(); const G = S.err;
  if (G) { G.visible = true; G.children[0].material.opacity = 0.97; G.position.set(37.5, 1.78, -4.75); G.quaternion.set(0, 0, 0, 1); G.scale.setScalar(1.55); } };
const OFFICE0 = [35.55, 1.62, -1.95], OFFICE1 = [36.25, 1.6, -2.55], OFFICE2 = [37.15, 1.7, -3.15];

/* ============ A  the dream (bars 1-8): everything is perfect ============ */
add(1, 1, 8, { st: 'playroom', cam: dolly([-4.7, 1.3, 7.7], [-3.3, 1.12, 5.3], [0.8, 1.25, -4], null, 64, 58), fx: quiet });
add(3, 1, 8, { st: 'hosp', xin: 0.6, cam: dolly([3.2, 1.5, 0.15], [9.5, 1.5, -0.1], [40, 1.42, 0], null, 60, 54), fx: { grain: 0.06, sat: 0.96, vig: 0.7 } });
add(5, 1, 8, { st: 'hub', xin: 0.6, cam: dolly([3.2, 1.15, 47], [1.4, 1.7, 33], [0, 3.3, 0], null, 56, 50), fx: quiet });
// "You are cured. Look at that sun." The picture warms and whitens; on the last beat it sticks.
add(7, 1, 8, { st: 'hosp', xin: 0.6, cam: dolly(OFFICE0, OFFICE1, [38.0, 1.5, -5.6], [37.9, 1.55, -5.6], 62, 55),
  speed: (u, l) => (l > 7 * BEAT ? 0 : 1),
  fx: (u, l) => { const k = ease(clamp01((l - 2 * BEAT) / (5 * BEAT))), st = l > 7 * BEAT ? 1 : 0, j = st ? Math.floor(l / 0.045) : 0;
    return { grain: 0.06, vig: 0.7 - 0.25 * k, tint: [1 + 0.07 * k, 1 + 0.02 * k, 1 - 0.07 * k], flash: 0.2 * k, flashC: [1, 0.96, 0.86],
      glitch: st ? 0.02 + 0.05 * ((j * 7) % 3) / 2 : 0, shake: st ? [((j * 13) % 5 - 2) * 0.004, 0] : [0, 0], ab: 0.0015 + st * 0.012, rollY: st && j % 4 === 3 ? 0.012 : 0 }; } });

/* ============ B  shader compilation failed (bars 9-16): a place a bar, each losing its materials ============ */
// the same room, the same frame: no textures, no lights, and the error where the sun was
zap(at(9), 3);
add(9, 1, 4, { st: 'hosp', on: hospBreak, cam: dolly(OFFICE1, OFFICE2, [37.9, 1.55, -5.6], [37.5, 1.76, -4.75], 55, 44, 0, 0, out), fx: (u, l) => Object.assign({ vig: 0.5, grain: 0.07, sat: 1.05 }, snapFx(l, 1.6)) });
ev(at(10) - 0.1, 'store', 'the shelf comes down', (S) => S.w.__store.startFall());
zap(at(10) + 0.35);
add(10, 1, 4, { st: 'store', cam: dolly([3.55, 0.8, 13.9], [3.5, 0.72, 13.2], [3.3, 0.6, 4], null, 74, 70, 0.05, -0.03), g: (u, l) => (l < 0.35 ? [0, 0, 0, 0] : [L(0, 11, ease(clamp01((l - 0.35) / 1.2))), Math.floor(l / 0.16) % 2 ? 0.34 : 0.12, 17 + Math.floor(l / 0.16) * 131, 0]), fx: (u, l) => (l > 0.35 ? snapFx(l - 0.35) : {}) });
// the two worlds of the checkerboard, one a beat, and the grey coming through both
zap(at(11) + BEAT);
add(11, 1, 4, { st: 'maze', cam: dolly([17, 1.15, 10.6], [17, 1.2, 12.6], [17, 1.6, 24], null, 82, 62, 0, 0.08, out), tick: (S, l) => { S.w.__cp.P.w = Math.floor(l / BEAT + 1e-4) % 2; },
  g: (u, l) => (l < BEAT ? [0, 0, 0, 0] : spread(22, 0.2, 0.7)(clamp01((l - BEAT) / (3 * BEAT)), l)), fx: (u, l) => ({ flash: 0.5 * Math.exp(-((l / BEAT) % 1) * 9), ab: 0.006, glitch: l > BEAT ? 0.07 * Math.exp(-(l - BEAT) * 9) : 0 }) });
zap(at(12) + 0.3);
add(12, 1, 4, { st: 'playroom', cam: dolly([0.2, 3.25, 6.4], [0.1, 2.5, 4.9], [0, 0, 3.0], null, 72, 62, 0, 0.55), g: (u, l) => (l < 0.3 ? [0, 0, 0, 0] : spread(16, 0.12, 0.7)(clamp01((l - 0.3) / (BAR - 0.3)), l)), fx: (u, l) => (l > 0.3 ? snapFx(l - 0.3) : {}) });
// the cinema: the game's own failure (js/booth.js): the big screen black and torn down the middle, the seats going grey row by row
ev(at(11), 'store', 'the cinema breaks', (S) => { const b = S.w.__booth; b.leave(); S.bgSpeed = 3.2; S.bgTask = () => { if (b.G.state === 'tear') { S.bgUntil = -1; S.bgTask = null; S.bgSpeed = 1; } }; }, 2 * BAR - 0.05);
zap(at(13), 2);
add(13, 1, 4, { st: 'store', on: (S) => { S.bgTask = null; S.bgSpeed = 1; S.w.__store.player.pos.set(-17.5, 3, -20); }, speed: 2.6, cam: dolly([-13.6, 9.4, -27.5], [-15.0, 8.6, -23.5], [-17.5, 5.6, -1.2], null, 66, 60, 0.04, 0), fx: (u, l) => Object.assign({ tint: [1.5, 1.5, 1.55], vig: 0.45 }, snapFx(l)) });
// behind the screen: the fly tower, all of it bare model, the scenery of everywhere you have been hanging in it
zap(at(14) + 0.02);
add(14, 1, 4, { st: 'stagey', cam: dolly([0.5, 1.5, 6.2], [-6.6, 12.5, 7.0], [0, 14, -2], [4, 6.5, -6], 86, 76, 0.05, -0.03, ease), fx: (u, l) => Object.assign({ vig: 0.5 }, snapFx(l, 0.7)) });
// the field: the grass, then the sky, then the white screen itself
zap(at(15) + 0.25, 2);
add(15, 1, 4, { st: 'hub', cam: dolly([6.5, 0.9, 30], [4.6, 1.5, 21], [0, 4.2, 0], null, 62, 56, 0.05, 0), g: (u, l) => (l < 0.25 ? [0, 0, 0, 0] : [L(0, 90, ease(clamp01((l - 0.25) / 0.9))), l > 2.6 * BEAT ? 0.2 : 0, 7, ease(clamp01((l - 0.8) / 0.6))]),
  fx: (u, l) => Object.assign(l > 0.25 ? snapFx(l - 0.25, 1.3) : {}, l > 2.6 * BEAT ? { glitch: 0.06 * Math.exp(-(l - 2.6 * BEAT) * 8) } : {}) });
// the way out: the rocket he always wanted
add(16, 1, 4, { src: 'ext', time: (u, l) => 0.22 + l * 1.3, fx: (u) => ({ zoom: 1 + 0.06 * u }) });

/* ============ C  lift-off (bars 17-24) ============ */
add(17, 1, 4, { src: 'ext', time: (u, l) => 2.73 + l * 1.47 });
add(18, 1, 4, { src: 'ext', time: (u, l) => 5.53 + l * 1.77 });
add(19, 1, 4, { src: 'fly', time: (u, l) => 8.2 + l * 3.5, fx: (u) => ({ flash: Math.pow(u, 6) * 0.9, smear: 0.4 * u }) });
add(20, 1, 8, { st: 'moon', cam: dolly([0, 2600, 1700], [0, 1850, -1500], [0, 300, -9000], null, 72, 62), fx: (u, l) => ({ flash: 1.2 * Math.exp(-l * 3.2) }) });
add(22, 1, 4, { st: 'moon', cam: dolly([640, 3.2, 2700], [470, 4.5, -900], [300, 240, -9000], null, 80, 86, 0.04, -0.04), fx: { smear: 0.9, ab: 0.004 } });
add(23, 1, 2, { st: 'moon', cam: dolly([0, 150, -8350], [0, 300, -8750], [0, -800, -20000], null, 62, 58) });
add(23, 3, 2, { st: 'moon', cam: dolly([-9250, 300, -9440], [-9480, 190, -9500], [-11000, -3000, -10500], null, 74, 70, 0.14, 0.06) });
// down the relay's shaft, a kilometre and a half of it, through your own eyes
ev(at(23), 'sat', 'into the shaft', (S) => { const s = S.w.__sat; s.go(290); s.look(0.6, -1.5); }, BAR + 0.05);   // (290 m down: clear air below, and the first grid of red light)
add(24, 1, 3, { st: 'sat', tick: (S, l) => { S.w.__sat.look(0.6 + l * 0.45, -1.5 + 0.05 * Math.sin(l * 2)); }, fx: (u) => ({ smear: 0.25 + 0.3 * u, ab: 0.004 }) });
add(24, 4, 1, { src: 'black' });

/* ============ D  the door, and the pod (bars 25-28) ============ */
// Ward 413: Dr. Lin's card, and behind the door there is no room
ev(at(24, 2), 'hosp', 'door 413', (S) => { hospBreak(S); const h = S.w.__hosp; h.tp(30, 0, 0, 0); h.open413(); }, 3 * BEAT);
add(25, 1, 4, { st: 'hosp', on: hospBreak, cam: dolly([30.5, 1.5, 0.25], [36.6, 1.55, 0.05], [41, 1.25, 0], null, 58, 50), fx: { vig: 0.85, grain: 0.085, sat: 0.9 } });
add(26, 1, 4, { st: 'hosp', on: (S) => S.w.__hosp.tp(60, 0, 0, 0), cam: dolly([46, 1.62, 0.1], [69, 1.5, 0], [80, 1.0, 0], null, 62, 48), fx: (u, l) => ({ vig: 0.85, grain: 0.085, zoom: 1 + 0.02 * Math.exp(-((l / (2 * BEAT)) % 1) * 5) }) });
// (meanwhile, unseen: the tower runs on from his shut eyes to where the lid is his to push)
ev(at(25), 'tower', 'on to the lid', (S) => { const t = S.w.__tower; S.bgSpeed = 4.2; S.bgTask = () => { if (t.INTRO.phase === 'push') S.bgUntil = -1; }; }, 2 * BAR - 0.03);
// hands on the glass: a push on every quaver, and on the last one it gives
add(27, 1, 4, { st: 'tower', on: (S) => { towerVM(S, true); S.bgTask = null; S.bgSpeed = 1; S.pushN = -1; }, tick: (S, l) => { const n = Math.floor(l / (BEAT / 2) + 1e-4); if (n !== S.pushN) { S.pushN = n; S.w.__tower.pushLid(); } },
  fx: (u, l) => ({ vig: 0.8, shake: [0, 0.006 * Math.exp(-((l / (BEAT / 2)) % 1) * 7)], zoom: 1 + 0.02 * Math.exp(-((l / (BEAT / 2)) % 1) * 7) }) });
// out of the pod, into the tower
add(28, 1, 4, { st: 'tower', speed: 2.5, tick: (S) => { const t = S.w.__tower; if (t.INTRO.phase === 'push') t.pushLid(); }, fx: (u) => ({ zoom: 1 + 0.06 * u * u, ab: 0.002 + 0.008 * u }) });
// from here the tower runs on unseen and fast: the pistol picked up, the lift called, the drones' entrance nearly through; it is stopped there and kept for bar 31
ev(at(29), 'tower', 'the pistol, and the lift is called', (S) => { const t = S.w.__tower; for (let i = 0; i < 600 && t.INTRO.on; i++) { if (t.INTRO.phase === 'push') t.pushLid(); S.skip(1 / 30, 1 / 30); }
  t.skipFade(); t.COMBAT.take(); towerVM(S, false); t.put(0.3, 5.6, t.P.th, 0, 0); t.COMBAT.callLift(0); S.bgSpeed = 3.4; S.cine0 = -1; S.bgTask = () => { if (t.COMBAT.cine) { if (S.cine0 < 0) S.cine0 = t.U.uTime.value; if (t.U.uTime.value - S.cine0 >= 5.0) S.bgUntil = -1; } }; }, 2 * BAR - 0.05);

/* ============ E  the real world (bars 29-40): it never glitches ============ */
// the roof of the tower, at night, in a storm, and there is a city; then over the edge, down to what the city stands in
add(29, 1, 4, { st: 'top', cam: dolly([13, 1.0, 27], [8.5, 7.5, 13], [0, 62, -1416], [0, 96, -1416], 80, 70, 0.05, 0, out) });
add(30, 1, 4, { st: 'top', cam: dolly([-46, 84, -230], [-24, 14, -440], [0, -70, -760], [14, -150, -900], 68, 64, -0.07, 0.05), fx: { smear: 0.2, ab: 0.004 } });
// the tower: the drones settle round you (the game's own view), and it is yours: the view finds the nearest, a round on every quaver
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
add(31, 1, 4, { st: 'tower', on: (S) => { towerVM(S, true); S.bgTask = null; S.w.__tower.STORM.hold = 0; }, fx: { vig: 0.7 } });
add(32, 1, 3, { st: 'tower', on: (S) => { towerVM(S, true); S.shotN = -1; },
  tick: (S, l, dt) => { const t = S.w.__tower, c = t.COMBAT, P = t.P; c.state.hp = 100;
    let best = null, bd = 1e9; for (const d of c.drones) { if (d.dead >= 0 || d.gone) continue; const p = d.g.position, dd = Math.hypot(p.x - P.pos.x, p.y - P.pos.y - 1.62, p.z - P.pos.z); if (dd < bd) { bd = dd; best = p; } }
    if (best && !c.cine) { const dx = best.x - P.pos.x, dy = best.y - (P.pos.y + 1.62), dz = best.z - P.pos.z, k = Math.min(1, dt * 9); P.yaw += wrap(Math.atan2(-dx, -dz) - P.yaw) * k; P.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - P.pitch) * k; }
    const n = Math.floor(l / (BEAT / 2) + 1e-4); if (n !== S.shotN) { S.shotN = n; c.state.mag = Math.max(c.state.mag, 3); c.state.cool = 0; c.fire(); } },
  fx: (u, l) => ({ flash: 0.16 * Math.exp(-((l / (BEAT / 2)) % 1) * 7), shake: [0, 0.004 * Math.exp(-((l / (BEAT / 2)) % 1) * 6)] }) });
// (one beat outside: the tower in the storm, the sky going white behind it)
add(32, 4, 1, { st: 'tower', on: (S) => { towerVM(S, false); S.w.__tower.STORM.hold = 1; }, cam: dolly([-30, 7, 0], [-31.5, 7.3, 0], [-200, 25, 5], null, 75, 72), fx: (u, l) => ({ flash: 0.5 * Math.exp(-l * 10) }) });
// the Kernel
ev(at(33) + 0.25, 'boss', 'slam', (S) => S.w.__boss.doAttack('slam'));
add(33, 1, 4, { st: 'boss', tick: safe, cam: orbit([0, 0, 0], 46, 30, 1.6, 3.4, 0.75, 1.2, [0, 16, 0], 74, 78, 0.06, 0.14) });
ev(at(34) - 1.3, 'boss', 'it grows', (S) => S.w.__boss.doAttack('giant'));
add(34, 1, 4, { st: 'boss', tick: safe, cam: dolly([-31, 2.6, 25], [-27, 3.4, 21], [0, 23, 0], [0, 27, 0], 88, 80, -0.12, 0.04) });
/* the alley (js/trailer/alley.js): a fight made for the trailer. The world stops on the bar line; four views of him going through it, cut on each blow */
const V = (e0, e1, a0, a1, f0, f1 = f0, r0 = 0, r1 = r0) => (u) => ({ e: L3(e0, e1, u), a: L3(a0, a1 || a0, u), f: L(f0, f1, u), r: L(r0, r1, u) });
const cold = () => ({ sat: 0.92, ab: 0.005, vig: 0.7 });
const T7 = (l0) => (u, l) => 5.0 + (l0 + l) * 0.7493;
add(35, 1, 2, { src: 'alley', time: T7(0), view: (u, l) => { const h = heroAt(T7(0)(u, l)); return { e: [8.6, 1.15, 1.25], a: [h.x, 1.1, h.z], f: 58, r: 0.05 }; }, fx: (u, l) => Object.assign(cold(), { flash: 0.9 * Math.exp(-l * 7) }) });
add(35, 3, 2, { src: 'alley', time: T7(2 * BEAT), view: (u, l) => { const h = heroAt(T7(2 * BEAT)(u, l)); return { e: [h.x - 1.3, 1.0, Math.min(h.z + 1.9, 2.0)], a: [h.x + 1.5, 1.1, h.z], f: 80, r: -0.04 }; }, fx: cold });
add(36, 1, 2, { src: 'alley', time: T7(4 * BEAT), view: V([9.4, 2.7, -1.6], [10.4, 2.3, -1.5], [13.2, 0.9, 0], null, 72, 66, 0.1, 0.04), fx: cold });
add(36, 3, 2, { src: 'alley', time: T7(6 * BEAT), view: V([17.9, 0.9, 0.85], [17.7, 0.95, 0.8], [12, 1.2, 0], null, 56, 52), fx: cold });
// the Spire: what the control room at the top of the central tower really is
add(37, 1, 4, { st: 'spire', cam: dolly([13.5, 1.1, -5], [9, 2.2, -9], [0, 15, -24], [0, 30, -24], 74, 84, 0.08, 0, out) });
// and the field again, the way he finds it from the link chair: the same place, and it has failed to compile
add(38, 1, 2, { st: 'hub', cam: dolly([3.0, 1.3, 15.5], [2.7, 1.35, 14.6], [0, 4.4, 0], null, 60, 59) });
zap(at(38, 3), 3);
add(38, 3, 2, { st: 'spire', on: (S) => { if (!S.broken) { S.broken = true; S.w.__spire.toHub(false); } }, cam: dolly([3.5, 1.35, 19.4], [3.1, 1.4, 18.2], [0, 5.2, 0], null, 59, 58), fx: (u, l) => snapFx(l, 1.6) });

/* everything, faster and faster: a cut on every quaver, then on every semiquaver; the dream comes up with and without its materials */
const M = {
  play: { st: 'playroom', cam: dolly([4, 1.2, 2], [3.8, 1.2, 1.8], [-4, 1, -6], null, 50, 50, 0.3, 0.34) },
  playG: { st: 'playroom', g: (u, l) => [7.5, 0.2, 7 + Math.floor(l / 0.1) * 131, 0], cam: dolly([3.8, 1.2, 1.8], [3.6, 1.2, 1.6], [-4, 1, -6], null, 50, 50, 0.3, 0.34) },
  red: { st: 'maze', on: world(1), cam: dolly([17, 1.2, 11.2], [17, 1.2, 11.8], [17, 1.6, 22], null, 78, 78, -0.15, -0.15) },
  redG: { st: 'maze', on: world(1), g: GREYM, cam: dolly([17, 1.2, 11.8], [17, 1.2, 12.4], [17, 1.6, 22], null, 78, 78, -0.15, -0.15) },
  blueG: { st: 'maze', on: world(0), g: GREYM, cam: dolly([17, 0.6, 11], [17, 0.7, 11.6], [17, 2.2, 22], null, 84, 84, 0.2, 0.2) },
  store: { st: 'store', on: (S) => S.w.__store.player.pos.set(7.95, 0, 0.5), cam: dolly([7.9, 0.9, 0.4], [7.8, 0.9, 0.8], [5, 0.8, 10], null, 80, 80, 0.1, 0.1) },
  storeG: { st: 'store', on: (S) => S.w.__store.player.pos.set(7.95, 0, 0.5), g: GREYM, cam: dolly([7.8, 0.9, 0.8], [7.7, 0.9, 1.2], [5, 0.8, 10], null, 80, 80, 0.1, 0.1) },
  cinema: { st: 'store', on: (S) => S.w.__store.player.pos.set(-17.5, 3, -20), cam: dolly([-9, 5.3, -22], [-9.4, 5.3, -21.6], [-22, 8, -1.2], null, 74, 74, 0.12, 0.12) },
  hubG: { st: 'hub', g: () => [1e5, 0.2, 7, 1], cam: dolly([8, 0.5, 22], [7.5, 0.5, 21], [0, 4, 0], null, 60, 60, 0.12, 0.12) },
  bhub: { st: 'spire', on: (S) => { if (!S.broken) { S.broken = true; S.w.__spire.toHub(false); } }, cam: dolly([-7.5, 0.6, 4.5], [-7.2, 0.6, 4.1], [0, 5.5, -22], null, 70, 70, 0.1, 0.1) },
  stagey: { st: 'stagey', cam: dolly([8, 20, -6], [7.6, 20.4, -5.6], [-6, 26, 6], null, 70, 70, -0.1, -0.1) },
  errwin: { st: 'hosp', on: hospBreak, cam: dolly([37.45, 1.72, -2.9], [37.5, 1.74, -3.3], [37.5, 1.76, -4.75], null, 44, 44) },
  ward: { st: 'hosp', on: hospBreak, cam: dolly([72, 1.5, 0.4], [72.6, 1.5, 0.4], [80, 1.0, 0], null, 52, 52, 0.06, 0.06) },
  earth: { st: 'moon', cam: dolly([0, 220, -8600], [0, 240, -8650], [0, -800, -20000], null, 60, 60) },
  hall: { st: 'moon', cam: dolly([0, 2200, 0], [0, 2150, -150], [0, 300, -9000], null, 70, 70, 0.1, 0.1) },
  base: { st: 'moon', cam: dolly([-9400, 220, -9480], [-9420, 210, -9490], [-11000, -3000, -10500], null, 70, 70) },
  shaft: { st: 'sat', tick: (S, l) => S.w.__sat.look(2.2 + l, -1.5), fx: { smear: 0.3 } },
  pods: { st: 'tower', on: (S) => towerVM(S, false), cam: dolly([25.6, 13.1, -20.9], [25.8, 13.1, -20.6], [33.3, 14.1, -16.7], null, 55, 55) },
  well: { st: 'tower', on: (S) => towerVM(S, false), cam: dolly([10, 13, 6], [10, 13.5, 6], [0, 90, 0], null, 84, 84, 0.3, 0.4) },
  storm: { st: 'tower', on: (S) => { towerVM(S, false); S.w.__tower.STORM.hold = 1; }, cam: dolly([-30, 7, 0], [-30.4, 7, 0], [-200, 25, 5], null, 75, 75) },
  city: { st: 'top', cam: dolly([30, 6, 30], [29, 6.4, 28], [0, 44, -1416], null, 55, 55, -0.06, -0.06) },
  city2: { st: 'top', cam: dolly([-36, 1.5, 0], [-36, 2.2, -1.5], [-600, 120, -300], null, 70, 70, 0.1, 0.1) },
  deepsea: { st: 'top', cam: dolly([60, -150, -200], [62, -156, -212], [200, -260, -600], null, 70, 70, -0.1, -0.1) },
  cube: { st: 'boss', tick: safe, cam: dolly([30, 1.4, 30], [29, 1.6, 29], [0, 21, 0], null, 76, 76, -0.1, -0.1) },
  cube2: { st: 'boss', tick: safe, cam: dolly([-26, 8, -26], [-25, 8, -25], [0, 18, 0], null, 70, 70, 0.15, 0.15) },
  resume: { src: 'alley', time: (u, l) => 7.81 + l, view: V([17.7, 0.95, 0.8], [17.6, 0.95, 0.8], [12, 1.2, 0], null, 52) },
  giant: { src: 'alley', time: (u, l) => 3.62 + l * 0.5, view: V([3.2, 0.28, 1.6], [3.2, 0.28, 1.6], [5.3, 1.9, 0], null, 82) },
  dash: { src: 'alley', time: (u, l) => 5.66 + l * 0.5, view: (u, l) => { const h = heroAt(5.66 + l * 0.5); return { e: [h.x - 1.3, 1.0, Math.min(h.z + 1.9, 2.0)], a: [h.x + 1.5, 1.1, h.z], f: 80 }; } },
  rocket: { src: 'ext', time: (u, l) => 1.6 + l }, white: { src: 'black', fx: { flash: 1 } },
};
ev(at(39, 3), 'sat', 'falling again', (S) => { S.w.__sat.go(1575); }, BAR);
['resume', 'play', 'playG', 'city', 'red', 'redG', 'pods', 'errwin'].forEach((k, i) => add(39, 1 + i * 0.5, 0.5, M[k]));
['cube', 'storeG', 'giant', 'well', 'bhub', 'shaft', 'dash', 'cube2', 'rocket', 'hubG', 'city2', 'storm', 'stagey', 'blueG', 'cube', 'white'].forEach((k, i) => add(40, 1 + i * 0.25, 0.25, M[k]));
for (let i = 0; i < 4; i++) zap(at(39, 1 + i) + BEAT, 0.6);

/* ============ F  the name (bars 41 on): the game's own title card, drawn by the game's own code ============ */
// it comes up whole on the stroke, its three blocks going round; at bar 43 the window hangs, the way it does in the game, and stays hung
add(41, 1, 400, { src: 'title', time: (u, l) => (l < 2 * BAR ? 1.95 + l * (2.0 / (2 * BAR)) : Math.min(5.04, 4.4 + (l - 2 * BAR) * 0.9)), fx: (u, l) => ({ bars: 1, vig: 0.4, grain: 0.06, glitch: l > 2 * BAR && l < 2 * BAR + 0.5 ? 0.03 : 0 }) });
SHOTS[SHOTS.length - 1].t1 = DURATION + 5;
zap(at(43), 2);

SHOTS.sort((a, b) => a.t0 - b.t0); EVENTS.sort((a, b) => a.t - b.t); GLITCHES.sort((a, b) => a.t - b.t);
