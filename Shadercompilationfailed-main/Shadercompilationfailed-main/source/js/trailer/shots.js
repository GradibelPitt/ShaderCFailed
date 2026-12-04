// The shot list: which of the game's places is on screen when, and where the camera is. Times are bars and beats of the score (128 bpm):
// add(bar, beat, lengthInBeats, shot). A shot names a stage (one of the game's pages, DEFS below) and gives a camera: a function of
// u (0 to 1 through the shot) returning eye, look-at, lens (vertical degrees) and roll; no camera means the game's own first-person view.
// EVENTS are things done to a level at a moment (an attack called, a shelf pushed over), usually a little before the cut that shows them.
import { at, BEAT, BAR, DURATION } from './music.js';

const L = (a, b, t) => a + (b - a) * t, L3 = (a, b, t) => [L(a[0], b[0], t), L(a[1], b[1], t), L(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t), out = (t) => 1 - (1 - t) * (1 - t);
// eye e0 -> e1, looking at a0 (-> a1); lens f0 -> f1; roll r0 -> r1
const dolly = (e0, e1, a0, a1, f0 = 65, f1 = f0, r0 = 0, r1 = r0, ez = (x) => x) => (u) => { const k = ez(u); return { e: L3(e0, e1, k), a: L3(a0, a1 || a0, k), f: L(f0, f1, k), r: L(r0, r1, k) }; };
const orbit = (c, R0, R1, h0, h1, a0, a1, look, f0, f1 = f0, r0 = 0, r1 = r0) => (u) => { const a = L(a0, a1, u), R = L(R0, R1, u); return { e: [c[0] + Math.cos(a) * R, L(h0, h1, u), c[2] + Math.sin(a) * R], a: look, f: L(f0, f1, u), r: L(r0, r1, u) }; };
// the stair void: you stand where the game puts you and turn (yaw and pitch as the game's own engine counts them)
const turn = (y0, y1, p0, p1, f0, f1, r0, r1) => (u) => { const y = L(y0, y1, u), p = L(p0, p1, u), e = [0, 1.3, 0]; return { e, a: [e[0] + Math.sin(y) * Math.cos(p) * 10, e[1] + Math.sin(p) * 10, e[2] + Math.cos(y) * Math.cos(p) * 10], f: L(f0, f1, u), r: L(r0, r1, u) }; };

/* ---------------- the stages: the game's pages, and what each needs before it can be filmed ---------------- */
const gl = (S) => S.w.document.getElementById('gl');
export const DEFS = [
  { id: 'playroom', label: '游乐室 PLAYROOM', url: 'playroom.html', ready: (w) => w.__pr, init(S) { S.hold(S.cams[0]); } },
  { id: 'maze', label: '棋格房间 CHECKERED ROOM', url: 'level1.html', ready: (w) => w.__cp && w.__cp.G.mode === 'play', canvas: gl, init(S) { S.holdEngine(); } },
  { id: 'void', label: '灰色楼梯 STAIR VOID', url: 'level2.html', ready: (w) => w.__cp && w.__cp.G.mode === 'void', canvas: gl, init(S) { S.holdEngine(); } },
  { id: 'hub', label: '选关大厅 LEVEL SELECT', url: 'hub.html', ready: (w) => w.__cp && w.__cp.G.mode === 'hub', canvas: gl, init(S) { S.holdEngine(); S.w.ttlOff(); S.skip(1.5); } },
  { id: 'store', label: '商店与影院 STORE', url: 'store.html', ready: (w) => w.__storeReady, init(S) { S.hold(S.w.__store.camera); S.skip(1); } },
  { id: 'bounce', label: '充气城堡 BOUNCE HOUSE', url: 'bounce.html', ready: (w) => w.__bounceReady, init(S) { S.hold(S.w.__bounce.camera); S.skip(1); } },
  { id: 'moon', label: '月球空间站 MOON STATION', url: 'moonstation.html', ready: (w) => w.__moon, init(S) { const m = S.w.__moon; S.hold(m.camera); m.skipFade(); S.skip(0.5); } },
  // the tower opens in the pod with your eyes shut: run it on to just before they open, and leave it there for the film
  { id: 'tower', label: '黑塔 BLACK TOWER', url: 'blacktower.html', ready: (w) => w.__tower, init(S) { const t = S.w.__tower; S.hold(t.camera); for (let i = 0; i < 400 && !(t.INTRO.phase !== 'wait' && t.INTRO.t >= 2.38); i++) S.skip(1 / 60, 1 / 60); } },
  { id: 'boss', label: '内核 THE KERNEL', url: 'finalboss.html', ready: (w) => w.__boss, init(S) { const b = S.w.__boss; S.hold(b.camera); b.startIntro(); S.skip(0.3); b.skip(); S.skip(2.5); S.vm = S.scenes.filter((s) => s !== S.w.__SC); for (const s of S.vm) s.visible = false; } },
];

export const SHOTS = [], EVENTS = [], CAPTIONS = [];
const add = (bar, beat, beats, d) => { const t0 = at(bar, beat); SHOTS.push(Object.assign({ t0, t1: t0 + beats * BEAT }, d)); };
const ev = (t, st, name, run, bg) => EVENTS.push({ t, st, name, run, bg });
const cap = (t0, t1, d) => CAPTIONS.push(Object.assign({ t0, t1 }, d));
const quiet = { grain: 0.075, sat: 0.92, vig: 0.75 };
const world = (n) => (S) => { S.w.__cp.P.w = n; };
const towerVM = (S, on) => { try { S.w.__tower.COMBAT.VM.scene.visible = on; } catch (e) {} };
const safe = (S) => { const b = S.w.__boss; b.S.inv = 9; b.S.hp = b.BAL.playerHP; };   // nobody dies in a trailer

/* ============ A  the dream (bars 1-8) ============ */
add(1, 1, 8, { st: 'playroom', cam: dolly([-4.7, 1.3, 7.7], [-3.3, 1.12, 5.3], [0.8, 1.25, -4], null, 64, 58), fx: quiet });
add(3, 1, 8, { st: 'maze', xin: 0.6, on: world(0), cam: dolly([17, 1.15, 10.4], [17, 1.15, 12.1], [17, 1.55, 22], null, 72, 66), fx: quiet });
add(5, 1, 8, { st: 'hub', xin: 0.6, cam: dolly([3.2, 1.15, 47], [1.4, 1.7, 33], [0, 3.3, 0], null, 56, 50), fx: quiet });
add(7, 1, 8, { st: 'void', xin: 0.6, cam: turn(3.14, 3.62, 0.0, 0.28, 76, 84, 0, 0.16), fx: (u) => ({ grain: 0.09, vig: 0.8, zoom: 1 + 0.05 * u * u }) });
cap(at(1, 3), at(3) - 0.2, { zh: '他只想去看看星星', en: 'HE ONLY WANTED TO SEE THE STARS', y: 0.5, size: 62, fin: 0.9, fout: 0.6 });
cap(at(5, 2), at(7) - 0.2, { zh: '现在，他醒不过来了', en: 'NOW HE CANNOT WAKE UP', y: 0.66, size: 62, fin: 0.9, fout: 0.6 });
cap(at(3, 2), at(5) - 0.4, { kind: 'tag', en: 'CHECKERED ROOM', zh: '棋格房间', fin: 0.4 });
cap(at(7, 2), at(9) - 0.3, { kind: 'tag', en: 'STAIR VOID', zh: '灰色楼梯', fin: 0.4 });

/* ============ B  it starts to move (bars 9-16): a cut on every bar line ============ */
add(9, 1, 4, { st: 'store', cam: dolly([7.95, 0.9, 0.25], [7.6, 0.9, 2.1], [5.0, 0.8, 10], null, 80, 74) });
ev(at(10) - 0.1, 'store', 'the shelf comes down', (S) => S.w.__store.startFall());
add(10, 1, 4, { st: 'store', cam: dolly([3.55, 0.8, 13.9], [3.5, 0.72, 13.2], [3.3, 0.6, 4], null, 74, 70, 0.05, -0.03) });
add(11, 1, 4, { st: 'bounce', cam: dolly([14.5, 0.74, 3.6], [12.3, 0.8, 3.6], [0, 0.9, 3.6], null, 92, 86, -0.05, 0.05) });
// the two worlds of the checkerboard, one a beat
add(12, 1, 4, { st: 'maze', cam: dolly([17, 1.15, 10.6], [17, 1.2, 12.6], [17, 1.6, 24], null, 82, 62, 0, 0.08, out), tick: (S, l) => { S.w.__cp.P.w = Math.floor(l / BEAT + 1e-4) % 2; }, fx: (u, l) => ({ flash: 0.5 * Math.exp(-((l / BEAT) % 1) * 9), ab: 0.006 }) });
add(13, 1, 4, { st: 'playroom', cam: dolly([0.2, 3.25, 6.4], [0.1, 2.5, 4.9], [0, 0, 3.0], null, 72, 62, 0, 0.55) });
ev(at(13), 'store', 'into the cinema', (S) => { S.w.__store.player.pos.set(-17, 0, -6); S.bgSpeed = 3; }, BAR);
add(14, 1, 4, { st: 'store', on: (S) => { S.w.__store.player.pos.set(-17, 0, -6); }, cam: dolly([-17.5, 3.4, -2.2], [-17.5, 2.3, -10.5], [-17.5, 8, -31], null, 66, 58) });
add(15, 1, 4, { st: 'void', cam: turn(3.6, 5.3, 0.3, -0.35, 84, 96, 0.16, -0.3), fx: { grain: 0.09, smear: 0.35 } });
add(16, 1, 4, { src: 'ext', time: (u, l) => 0.22 + l * 1.3, fx: (u) => ({ zoom: 1 + 0.06 * u }) });
cap(at(9, 1) + 0.1, at(11) - 0.2, { kind: 'tag', en: 'STORE', zh: '深夜商店', fin: 0.2 });
cap(at(11) + 0.1, at(12) - 0.1, { kind: 'tag', en: 'BOUNCE HOUSE', zh: '充气城堡', fin: 0.2 });
cap(at(14) + 0.1, at(15) - 0.1, { kind: 'tag', en: 'CINEMA', zh: '废弃影院', fin: 0.2 });

/* ============ C  lift-off (bars 17-24) ============ */
add(17, 1, 4, { src: 'ext', time: (u, l) => 2.73 + l * 1.47 });
add(18, 1, 4, { src: 'ext', time: (u, l) => 5.53 + l * 1.77 });
add(19, 1, 4, { src: 'fly', time: (u, l) => 8.2 + l * 3.5, fx: (u) => ({ flash: Math.pow(u, 6) * 0.9, smear: 0.4 * u }) });
add(20, 1, 8, { st: 'moon', cam: dolly([0, 2600, 1700], [0, 1850, -1500], [0, 300, -9000], null, 72, 62), fx: (u, l) => ({ flash: 1.2 * Math.exp(-l * 3.2) }) });
add(22, 1, 4, { st: 'moon', cam: dolly([640, 3.2, 2700], [470, 4.5, -900], [300, 240, -9000], null, 80, 86, 0.04, -0.04), fx: { smear: 0.9, ab: 0.004 } });
add(23, 1, 2, { st: 'moon', cam: dolly([0, 150, -8350], [0, 300, -8750], [0, -800, -20000], null, 62, 58) });
add(23, 3, 2, { st: 'moon', cam: dolly([-9250, 300, -9440], [-9480, 190, -9500], [-11000, -3000, -10500], null, 74, 70, 0.14, 0.06) });
add(24, 1, 3, { st: 'moon', cam: dolly([0, 780, -1900], [0, 920, -2500], [0, 5000, 6000], null, 84, 78, -0.12, 0.1) });
add(24, 4, 1, { src: 'black' });
cap(at(20, 3), at(22) - 0.2, { kind: 'tag', en: 'MOON STATION', zh: '月球空间站', fin: 0.3 });

/* ============ D  the pod (bars 25-28): the game's own opening, through your own eyes ============ */
// your eyes open
add(25, 1, 4, { st: 'tower', on: (S) => towerVM(S, true), speed: 1.82, fx: { vig: 0.85, grain: 0.08 } });
// black, and the level runs on unseen to where the lid is yours to push
ev(at(26), 'tower', 'on to the lid', (S) => { const t = S.w.__tower; S.bgSpeed = 4.2; S.bgTask = () => { if (t.INTRO.phase === 'push') S.bgUntil = -1; }; }, BAR - 0.03);
add(26, 1, 4, { src: 'black' });
cap(at(26), at(27) - 0.04, { zh: '醒来', en: 'WAKE UP', y: 0.5, size: 120, track: 0.5, fin: 0.03, fout: 0.12 });
// hands on the glass: a push on every quaver, and on the last one it gives
add(27, 1, 4, { st: 'tower', on: (S) => { S.bgTask = null; S.bgSpeed = 1; S.pushN = -1; }, tick: (S, l) => { const n = Math.floor(l / (BEAT / 2) + 1e-4); if (n !== S.pushN) { S.pushN = n; S.w.__tower.pushLid(); } },
  fx: (u, l) => ({ vig: 0.8, shake: [0, 0.006 * Math.exp(-((l / (BEAT / 2)) % 1) * 7)], zoom: 1 + 0.02 * Math.exp(-((l / (BEAT / 2)) % 1) * 7) }) });
// out of the pod, into the tower
add(28, 1, 4, { st: 'tower', speed: 2.5, tick: (S) => { const t = S.w.__tower; if (t.INTRO.phase === 'push') t.pushLid(); }, fx: (u) => ({ zoom: 1 + 0.06 * u * u, ab: 0.002 + 0.008 * u }) });
// from here the tower runs on unseen: the pistol picked up, the lift called, the wait; it is stopped the moment the drones' entrance begins, and kept for bar 33
ev(at(29), 'tower', 'the pistol, and the lift is called', (S) => { const t = S.w.__tower; for (let i = 0; i < 600 && t.INTRO.on; i++) { if (t.INTRO.phase === 'push') t.pushLid(); S.skip(1 / 30, 1 / 30); }
  t.skipFade(); t.COMBAT.take(); towerVM(S, false); t.put(0.3, 5.6, t.P.th, 0, 0); t.COMBAT.callLift(0); S.bgSpeed = 1.6; S.cine0 = -1; S.bgTask = () => { if (t.COMBAT.cine) { if (S.cine0 < 0) S.cine0 = t.U.uTime.value; if (t.U.uTime.value - S.cine0 >= 2.1) S.bgUntil = -1; } }; }, 4 * BAR - 0.1);

/* ============ E  the Kernel, then the tower (bars 29-36) ============ */
add(29, 1, 4, { st: 'boss', tick: safe, cam: orbit([0, 0, 0], 47, 40, 1.4, 4.5, 0.75, 1.15, [0, 19, 0], 72, 66, 0.04, -0.04) });
ev(at(30) - 1.15, 'boss', 'slam', (S) => S.w.__boss.doAttack('slam'));
add(30, 1, 4, { st: 'boss', tick: safe, cam: dolly([27, 2.6, -23], [24, 3.6, -20], [0, 13, 0], null, 82, 76, 0.16, 0.08) });
ev(at(31) - 1.7, 'boss', 'the crossed beams', (S) => S.w.__boss.doAttack('xspin'));
add(31, 1, 4, { st: 'boss', tick: safe, cam: orbit([0, 0, 0], 35, 31, 8.5, 6, 0.1, 0.5, [0, 7, 0], 76, 72, -0.1, 0.05) });
ev(at(32) - 2.7, 'boss', 'it grows', (S) => S.w.__boss.doAttack('giant'));
add(32, 1, 4, { st: 'boss', tick: safe, cam: dolly([-31, 2.6, 25], [-27, 3.4, 21], [0, 23, 0], [0, 27, 0], 88, 80, -0.12, 0.04) });
cap(at(29) + 0.05, at(30) + BEAT * 2, { zh: '直面内核', en: 'FACE THE KERNEL', y: 0.76, size: 58, fin: 0.05, fout: 0.25 });
// the tower: its drones are on their way down the shaft behind these three shots
const storm = (S, l) => { S.w.__tower.STORM.hold = (Math.floor(l / (BEAT / 4)) % 8 === 0) ? 1 : 0; };
add(33, 1, 4, { st: 'tower', on: (S) => { towerVM(S, false); S.bgTask = null; }, tick: storm, cam: orbit([0, 0, 0], 29, 26, 16.5, 13.5, 2.46, 2.95, [9, 11.5, -8], 64, 60, -0.06, 0.06) });
// the game's own close-up of the first drone, through your own eyes
add(34, 1, 4, { st: 'tower', on: (S) => { towerVM(S, true); S.w.__tower.STORM.hold = 0; }, fx: { vig: 0.7 } });
add(35, 1, 2, { st: 'tower', on: (S) => towerVM(S, false), tick: storm, cam: dolly([23.5, 13.0, -23.5], [24.9, 13.1, -21.8], [33.3, 14.3, -16.7], [33.8, 14.1, -15.5], 58, 56, 0.05, -0.03) });
add(35, 3, 2, { st: 'tower', tick: storm, cam: dolly([13.8, 17.6, -11.2], [12.6, 16.0, -10.3], [-8.3, -48, 6.7], null, 80, 94, 0.15, 0.85) });
// and it is yours again: the view finds the nearest of them, and a round goes off on every quaver
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
add(36, 1, 4, { st: 'tower', on: (S) => { towerVM(S, true); S.shotN = -1; S.w.__tower.STORM.hold = 0; },
  tick: (S, l, dt) => { const t = S.w.__tower, c = t.COMBAT, P = t.P; c.state.hp = 100;
    let best = null, bd = 1e9; for (const d of c.drones) { if (d.dead >= 0 || d.gone) continue; const p = d.g.position, dd = Math.hypot(p.x - P.pos.x, p.y - P.pos.y - 1.62, p.z - P.pos.z); if (dd < bd) { bd = dd; best = p; } }
    if (best && !c.cine) { const dx = best.x - P.pos.x, dy = best.y - (P.pos.y + 1.62), dz = best.z - P.pos.z, k = Math.min(1, dt * 9); P.yaw += wrap(Math.atan2(-dx, -dz) - P.yaw) * k; P.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - P.pitch) * k; }
    const n = Math.floor(l / (BEAT / 2) + 1e-4); if (n !== S.shotN) { S.shotN = n; c.state.mag = Math.max(c.state.mag, 3); c.state.cool = 0; c.fire(); } },
  fx: (u, l) => ({ flash: 0.16 * Math.exp(-((l / (BEAT / 2)) % 1) * 7), shake: [0, 0.004 * Math.exp(-((l / (BEAT / 2)) % 1) * 6)] }) });
/* what is not in the game yet (js/trailer/future.js) */
add(37, 1, 3, { src: 'mars', time: (u, l) => 0.15 + l * 1.05 });
add(37, 4, 3, { src: 'orion', time: (u, l) => 0.2 + l * 1.3 });
add(38, 3, 2, { src: 'ward', time: (u, l) => 0.2 + l, k: (u, l) => 1 + 3 * Math.floor(l / (BEAT / 2) + 1e-4) });
cap(at(37) + 0.03, at(39) - 0.03, { kind: 'tag', en: 'CONCEPT // NOT IN THE GAME YET', zh: '未来章节 · 概念画面', fin: 0.05, fout: 0.05 });
cap(at(37) + 0.03, at(37, 4) - 0.03, { en: 'MARS', y: 0.2, size: 46, etrack: 1.2, fin: 0.05, fout: 0.05 });
cap(at(37, 4) + 0.03, at(38, 3) - 0.03, { en: 'ORION · 1979', y: 0.2, size: 46, etrack: 0.9, fin: 0.05, fout: 0.05 });
cap(at(38, 3) + 0.03, at(39) - 0.03, { en: 'WARD 7', y: 0.2, size: 46, etrack: 1.2, fin: 0.05, fout: 0.05 });
/* everything, faster and faster: a cut on every quaver, then on every semiquaver */
const M = {
  play: { st: 'playroom', cam: dolly([4, 1.2, 2], [3.8, 1.2, 1.8], [-4, 1, -6], null, 50, 50, 0.3, 0.34) },
  blue: { st: 'maze', on: world(0), cam: dolly([17, 0.6, 11], [17, 0.7, 11.6], [17, 2.2, 22], null, 84, 84, 0.2, 0.2) },
  red: { st: 'maze', on: world(1), cam: dolly([17, 1.2, 11.2], [17, 1.2, 11.8], [17, 1.6, 22], null, 78, 78, -0.15, -0.15) },
  store: { st: 'store', on: (S) => S.w.__store.player.pos.set(7.95, 0, 0.5), cam: dolly([7.9, 0.9, 0.4], [7.8, 0.9, 0.8], [5, 0.8, 10], null, 80, 80, 0.1, 0.1) },
  cinema: { st: 'store', on: (S) => S.w.__store.player.pos.set(-17, 0, -6), cam: dolly([-9, 1.3, -6], [-9.4, 1.3, -6.4], [-26, 10, -31], null, 80, 80, 0.12, 0.12) },
  bounce: { st: 'bounce', cam: dolly([13.6, 0.78, 3.6], [13.2, 0.78, 3.6], [0, 0.9, 3.6], null, 92, 92, 0.12, 0.12) },
  void: { st: 'void', cam: turn(4.2, 4.5, 0.4, 0.45, 92, 92, -0.2, -0.25) },
  hub: { st: 'hub', cam: dolly([8, 0.5, 22], [7.5, 0.5, 21], [0, 4, 0], null, 60, 60, 0.12, 0.12) },
  earth: { st: 'moon', cam: dolly([0, 220, -8600], [0, 240, -8650], [0, -800, -20000], null, 60, 60) },
  hall: { st: 'moon', cam: dolly([0, 2200, 0], [0, 2150, -150], [0, 300, -9000], null, 70, 70, 0.1, 0.1) },
  base: { st: 'moon', cam: dolly([-9400, 220, -9480], [-9420, 210, -9490], [-11000, -3000, -10500], null, 70, 70) },
  pods: { st: 'tower', on: (S) => towerVM(S, false), cam: dolly([25.6, 13.1, -20.9], [25.8, 13.1, -20.6], [33.3, 14.1, -16.7], null, 55, 55) },
  shaft: { st: 'tower', on: (S) => towerVM(S, false), cam: dolly([10, 13, 6], [10, 13.5, 6], [0, 90, 0], null, 84, 84, 0.3, 0.4) },
  storm: { st: 'tower', on: (S) => { towerVM(S, false); S.w.__tower.STORM.hold = 1; }, cam: dolly([-30, 7, 0], [-30.4, 7, 0], [-200, 25, 5], null, 75, 75) },
  cube: { st: 'boss', tick: safe, cam: dolly([30, 1.4, 30], [29, 1.6, 29], [0, 21, 0], null, 76, 76, -0.1, -0.1) },
  cube2: { st: 'boss', tick: safe, cam: dolly([-26, 8, -26], [-25, 8, -25], [0, 18, 0], null, 70, 70, 0.15, 0.15) },
  mars: { src: 'mars', time: (u, l) => 1.6 + l }, orion: { src: 'orion', time: (u, l) => 2.4 + l }, ward: { src: 'ward', time: (u, l) => 0.9 + l, k: () => 6 },
  rocket: { src: 'ext', time: (u, l) => 1.6 + l }, white: { src: 'black', fx: { flash: 1 } },
};
['play', 'red', 'store', 'bounce', 'void', 'earth', 'pods', 'cube'].forEach((k, i) => add(39, 1 + i * 0.5, 0.5, M[k]));
['mars', 'blue', 'hall', 'shaft', 'orion', 'cinema', 'red', 'cube2', 'rocket', 'base', 'hub', 'storm', 'ward', 'play', 'cube', 'white'].forEach((k, i) => add(40, 1 + i * 0.25, 0.25, M[k]));

/* ============ F  the name (bars 41 on): the game's own title card, drawn by the game's own code ============ */
// it comes up whole on the stroke, its three blocks going round; at bar 43 the window hangs, the way it does in the game, and stays hung
add(41, 1, 400, { src: 'title', time: (u, l) => (l < 2 * BAR ? 1.95 + l * (2.0 / (2 * BAR)) : Math.min(5.04, 4.4 + (l - 2 * BAR) * 0.9)), fx: (u, l) => ({ bars: 1, vig: 0.4, grain: 0.06, glitch: l > 2 * BAR && l < 2 * BAR + 0.5 ? 0.03 : 0 }) });
SHOTS[SHOTS.length - 1].t1 = DURATION + 5;
cap(at(42), at(43) - 0.05, { zh: '棋格幻境', en: 'CHECKERED PARADOX', y: 0.842, size: 40, track: 0.6, etrack: 0.62, fin: 0.7, fout: 0.08 });
cap(at(43) + BEAT * 2, DURATION, { en: '棋格幻境  ·  CHECKERED PARADOX', y: 0.936, esize: 26, etrack: 0.5, ecolor: 'rgba(232,238,250,0.92)', fin: 0.6, fout: 1.5 });
cap(at(44), DURATION, { en: '全片由游戏代码实时渲染  ·  RENDERED LIVE BY THE GAME\'S OWN CODE', y: 0.064, esize: 16, etrack: 0.28, ecolor: 'rgba(200,210,235,0.55)', fin: 0.8, fout: 1.5 });

SHOTS.sort((a, b) => a.t0 - b.t0); EVENTS.sort((a, b) => a.t - b.t);
