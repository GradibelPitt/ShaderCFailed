// The ejection pod: from the Moon Station out to RELAY 0417, flown by hand. Always first person, from the seat.
// The relay is the great tower with the broken ring that hangs high over the Earth beyond the open end of the hall (megas[0] in
// moonstation.js): it has a body, and the pod can hit it. On top of its top block stands a docking pad: a pylon, a lit pad with chasing
// green lamps round its rim, a beam of green light going up from it for kilometres, a blinking beacon you can see from the station, and
// above the pad a ring of light. Bring the pod into that ring and hold it still there: the pod clamps on, and the satellite takes over.
//
// Controls: mouse turns the pod (arrow keys too), Q / E roll, W / S thrust forward and back, A / D sideways, Space up, C down,
// Shift boost (forward, and only far from the relay), X brake (the flight computer kills your speed against the relay),
// T autopilot: flies round the relay's ring, over the pad and down into the ring by itself; any thrust key (or T) takes back control.
// When no thrust key is held the pod slowly settles to a stop against the relay on its own, so it is never lost tumbling.
//
// moonstation.js: `const POD = initPod({...})`; in its loop `POD.tick(dt)` while POD.active (instead of walking/driving), then
// `POD.place()` (instead of placeCamera). Start it with POD.start({ pos, dir }) (window.__moon.pod.start), or open moonstation.html?pod.
// When it docks: SAVE 'relayDocked' = true, window event 'scf:relay-docked', then window.SCF_SAT.enter(info) if the satellite interior
// is on this page, otherwise it goes to satellite.html. POD.onDock can be set to take over instead.
// No page change (user, 2026-12-14): while you fly, the relay's inside (js/satellite.js) is built quietly on a second canvas of this
// page (window.__SAT_EMBED, prepSat below). On the clamp the pod's blast shutters slide shut (js/podshutter.js); behind them the view
// changes over to the relay, where they slide open again in its airlock, and you walk in yourself. ?nosat: the old way (fade, satellite.html).
import * as THREE from 'three';
import { makeShutter } from './podshutter.js';
import './ctlpanel.js';   // the shared retro Controls window (window.SCF_CTL)

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// the pad, in the relay's own units (its group is scaled; SS turns them into metres)
const PAD_X = 40, PAD_Z = 0, TOP_Y = 2200, PAD_Y = 2620, PAD_R = 30, STOP_H = 20, RING_R = 26;
// the relay's body for knocking into, in its own units: the tower (a column, and the slimmer block at its top, which stands off to one
// side under the pad), the broken ring (a fat torus, open between its two ends: RING_G0 to one side of +x, RING_G1 to the other), the pad
const COL_R = 310, COL_Y0 = -2600, COL_Y1 = 1640, TOP_R = 200, RING_G0 = 0.535, RING_G1 = 0.625, RING_RR = 2000, RING_Y = 300, RING_A = 390, RING_B = 300;
// docking: how close to the middle of the ring (m), how slow against it (m/s), how long held (s)
const DOCK_D = 70, DOCK_V = 15, DOCK_HOLD = 0.5;   // (made wide on purpose, 2026-12-08: the user found the first, tight one too fiddly)
const ACC = 34, BRAKE = 140, BOOST_ACC = 420, CRUISE = 160, BOOST_MAX = 2600, ROT = 1.25, ROLL = 1.4;
// Far from the relay (user 2026-12-22: round the Moon in minutes, not half an hour): past FAR_D the top speed on boost climbs with the
// distance, FAR_K m/s for every metre farther out, up to FAR_MAX; the thrust and the brake grow with it, so the pod turns and stops as
// briskly as it does near home. Within FAR_D of the relay (the station, the gantry, the whole way to the dock) nothing is different.
const FAR_D = 200000, FAR_K = 0.03, FAR_MAX = 30000;

export function initPod(ctx) {
  const { scene, camera, canvas, megas } = ctx;
  const keys = ctx.keys || {};
  const SAVE = window.SCF_SAVE || { get: () => undefined, set() {} };
  const sat = megas[0].g, SS = sat.scale.x;
  const POD = { active: false, phase: 'off', onDock: null };
  const farMax = (d) => ctx.planet ? Math.min(FAR_MAX, BOOST_MAX + Math.max(0, d - FAR_D) * FAR_K) : BOOST_MAX;   // top speed at d metres from the relay (only with the whole Moon to fly round)

  /* ---------------- the docking pad on the relay ---------------- */
  const padG = new THREE.Group(); sat.add(padG);
  const lit = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.55, metalness: 0.6 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.7, metalness: 0.5 });
  const GREEN = new THREE.Color(0.35, 1.0, 0.6);
  const glowM = (k, op) => new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(k), transparent: op !== undefined, opacity: op === undefined ? 1 : op, depthWrite: op === undefined, blending: op === undefined ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.frustumCulled = false; padG.add(me); return me; };
  mesh(new THREE.CylinderGeometry(7, 11, PAD_Y - TOP_Y, 12), darkM, PAD_X, (PAD_Y + TOP_Y) / 2, PAD_Z);                 // the pylon
  for (let k = 0; k < 3; k++) { const a = k * 2.094; const b = mesh(new THREE.CylinderGeometry(2, 2, 330, 6), darkM, PAD_X + Math.cos(a) * 18, TOP_Y + 150, PAD_Z + Math.sin(a) * 18); b.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); }   // its struts
  mesh(new THREE.CylinderGeometry(PAD_R, PAD_R * 0.8, 4, 32), lit, PAD_X, PAD_Y - 2, PAD_Z);                               // the pad
  const ringMarks = [];
  for (const [r0, r1] of [[PAD_R * 0.86, PAD_R * 0.94], [PAD_R * 0.36, PAD_R * 0.42]]) {
    const g = new THREE.RingGeometry(r0, r1, 48); g.rotateX(-Math.PI / 2); ringMarks.push(mesh(g, glowM(2.6), PAD_X, PAD_Y + 0.06, PAD_Z));
  }
  { const g = new THREE.PlaneGeometry(PAD_R * 1.1, 1.0); g.rotateX(-Math.PI / 2); mesh(g, glowM(2.2), PAD_X, PAD_Y + 0.07, PAD_Z); const g2 = g.clone(); g2.rotateY(Math.PI / 2); mesh(g2, glowM(2.2), PAD_X, PAD_Y + 0.07, PAD_Z); }   // the cross
  const rimLamps = [];
  for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; rimLamps.push(mesh(new THREE.BoxGeometry(2.2, 1.4, 2.2), glowM(1), PAD_X + Math.cos(a) * PAD_R * 1.0, PAD_Y + 0.4, PAD_Z + Math.sin(a) * PAD_R * 1.0)); }
  // the ring of light to stop in, and its cross-hair
  const holo = new THREE.Group(); holo.position.set(PAD_X, PAD_Y + STOP_H, PAD_Z); padG.add(holo);
  const holoM = glowM(1.6, 0.55);
  { const t = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.7, 8, 96), holoM); t.rotation.x = Math.PI / 2; t.frustumCulled = false; holo.add(t);
    for (let k = 0; k < 4; k++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 0.6), holoM); const a = k * Math.PI / 2; tk.position.set(Math.cos(a) * (RING_R - 3.5), 0, Math.sin(a) * (RING_R - 3.5)); tk.rotation.y = -a; tk.frustumCulled = false; holo.add(tk); } }
  // the beam: up from the pad for kilometres, fading
  { const h = 2600, g = new THREE.CylinderGeometry(3.5, 6, h, 16, 8, true); g.translate(0, h / 2, 0);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const f = Math.pow(1 - pos.getY(i) / h, 1.6) * 0.9; col[i * 3] = GREEN.r * f; col[i * 3 + 1] = GREEN.g * f; col[i * 3 + 2] = GREEN.b * f; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), PAD_X, PAD_Y, PAD_Z); }
  // the beacon: a point that stays a few pixels across however far away it is, blinking twice and then a pause
  const beaconM = new THREE.PointsMaterial({ color: new THREE.Color(1.2, 3.2, 1.9), size: 12, sizeAttenuation: false, transparent: true, depthWrite: false, depthTest: false });   // seen through the relay's own body too: it is what you steer by
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([PAD_X, PAD_Y + STOP_H, PAD_Z, PAD_X, PAD_Y + 900, PAD_Z], 3)); const p = new THREE.Points(g, beaconM); p.frustumCulled = false; padG.add(p); }
  const dockLocal = new V3(PAD_X, PAD_Y + STOP_H, PAD_Z);
  const dockW = new V3(), dockPrev = new V3(), dockVel = new V3(), padUp = new V3();
  function dockWorld() { sat.updateMatrixWorld(true); dockW.copy(dockLocal).applyMatrix4(sat.matrixWorld); padUp.set(0, 1, 0).transformDirection(sat.matrixWorld); return dockW; }
  // lights for the pad and the pod's own inside (nothing else in the station is lit by three's lights: it all lights itself)
  const sunL = new THREE.DirectionalLight(0xfff4e8, 2.2); sunL.position.copy(ctx.sun || new V3(-0.45, 0.62, 0.62)).multiplyScalar(1000); scene.add(sunL); scene.add(sunL.target);
  const fillL = new THREE.HemisphereLight(0x8fb4e8, 0x1a1c22, 0.6); scene.add(fillL);

  /* ---------------- the pod: its inside, round your head ---------------- */
  const cock = POD.cock = new THREE.Group(); cock.visible = false; scene.add(cock);
  // the pod from outside, for the third-person view (user 2026-12-15: F toggles it, or hold the right mouse button; pod flight only).
  // Same look as the pod on the gantry (js/moonexplore.js): white capsule, orange band, dark round window in the nose; nose along -Z.
  const ext = new THREE.Group(); ext.visible = false; scene.add(ext);
  {
    const W = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.35, metalness: 0.15 });
    const O = new THREE.MeshStandardMaterial({ color: 0xd8641e, roughness: 0.5, metalness: 0.1 });
    const D = new THREE.MeshStandardMaterial({ color: 0x0b1420, roughness: 0.05, metalness: 0.9 });
    const M = new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.4, metalness: 0.8 });
    const add = (g, m, x, y, z, rx = 0, ry = 0) => { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.rotation.set(rx, ry, 0); me.frustumCulled = false; ext.add(me); return me; };
    add(new THREE.CapsuleGeometry(0.95, 1.6, 10, 28), W, 0, 0, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.965, 0.965, 0.22, 32, 1, true), O, 0, 0, 0.25, Math.PI / 2);
    add(new THREE.CircleGeometry(0.42, 32), D, 0, 0, -1.72, 0, Math.PI);
    add(new THREE.TorusGeometry(0.44, 0.04, 8, 32), M, 0, 0, -1.71);
    add(new THREE.CylinderGeometry(0.32, 0.45, 0.35, 20), M, 0, 0, 1.78, Math.PI / 2);
    add(new THREE.CircleGeometry(0.22, 20), new THREE.MeshBasicMaterial({ color: 0xff9a4a, toneMapped: false }), 0, 0, 1.96);   // the motor's glow
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.5, 0.9), M, sx * 0.97, 0, 0.5);
  }
  const shell = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.8, metalness: 0.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.6, metalness: 0.6 });
  const pad2 = new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.95 });
  const cbox = (sx, sy, sz, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.frustumCulled = false; cock.add(me); return me; };
  const bar = (a, b, t, m) => { const A = new V3(...a), B = new V3(...b), L = A.distanceTo(B); const me = new THREE.Mesh(new THREE.BoxGeometry(t, t, L), m); me.position.copy(A).add(B).multiplyScalar(0.5); me.lookAt(B); me.frustumCulled = false; cock.add(me); return me; };
  // the canopy frame: a hoop round the front window, two pillars, a thin bar across the top, side window frames
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.05, 8, 48, Math.PI), trim); hoop.position.set(0, -0.12, -0.95); hoop.frustumCulled = false; cock.add(hoop);
  bar([-0.98, -0.12, -0.95], [-0.95, -0.55, -0.85], 0.09, trim); bar([0.98, -0.12, -0.95], [0.95, -0.55, -0.85], 0.09, trim);
  bar([-0.7, 0.58, -0.6], [-0.85, 0.5, 0.4], 0.06, trim); bar([0.7, 0.58, -0.6], [0.85, 0.5, 0.4], 0.06, trim);
  bar([0, 0.86, -0.95], [0, 0.78, 0.4], 0.05, trim);
  bar([-1.0, -0.12, -0.95], [-1.05, -0.1, 0.3], 0.06, trim); bar([1.0, -0.12, -0.95], [1.05, -0.1, 0.3], 0.06, trim);
  // walls below the windows, the seat's sides, the floor
  cbox(0.12, 0.6, 1.5, shell, -1.05, -0.45, -0.2); cbox(0.12, 0.6, 1.5, shell, 1.05, -0.45, -0.2);
  cbox(2.2, 0.08, 1.6, shell, 0, -0.85, -0.2);
  cbox(0.1, 0.5, 0.5, pad2, -0.42, -0.55, 0.15); cbox(0.1, 0.5, 0.5, pad2, 0.42, -0.55, 0.15);
  // the dashboard, tipped toward you, with three screens on it and a strip of small lamps
  const dash = new THREE.Group(); dash.position.set(0, -0.58, -0.84); dash.rotation.x = 0.75; dash.scale.setScalar(0.9); cock.add(dash);
  { const d = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.5), shell); d.frustumCulled = false; dash.add(d);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 0.05), trim); lip.position.set(0, 0.02, -0.25); lip.frustumCulled = false; dash.add(lip); }
  const screens = [];
  for (const [x, w] of [[-0.52, 0.42], [0, 0.5], [0.52, 0.42]]) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(w, w * 0.625); g.rotateX(-Math.PI / 2);
    const s = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); s.position.set(x, 0.045, 0); s.frustumCulled = false; dash.add(s);
    screens.push({ cv, c2: cv.getContext('2d'), tx });
  }
  const leds = [];
  for (let k = 0; k < 9; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x223322 })); l.position.set(-0.6 + k * 0.15, 0.05, 0.21); l.frustumCulled = false; dash.add(l); leds.push(l); }
  // the stick between your knees
  { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.32, 10), trim); st.position.set(0, -0.68, -0.42); st.rotation.x = -0.25; st.frustumCulled = false; cock.add(st);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), pad2); kn.position.set(0, -0.53, -0.46); kn.frustumCulled = false; cock.add(kn); }
  const SHUT = makeShutter(THREE); cock.add(SHUT.g);   // the blast shutters (shut on docking, see the dock below)
  const inL = new THREE.PointLight(0xffd7a8, 0.6, 3, 2); inL.position.set(0, 0.5, 0.2); cock.add(inL);
  const dashL = new THREE.PointLight(0x7dffb4, 0.35, 1.6, 2); dashL.position.set(0, -0.3, -0.6); cock.add(dashL);

  /* ---------------- on the screen ---------------- */
  const hud = document.createElement('div');
  hud.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:6;display:none;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)";
  hud.innerHTML = '<div id="podMk" style="position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border:2px solid #5dff9e;box-shadow:0 0 12px rgba(93,255,158,.6),inset 0 0 8px rgba(93,255,158,.35)">'
    + '<div id="podMkT" style="position:absolute;left:54px;top:-4px;white-space:nowrap;font-size:13px;letter-spacing:.14em;color:#c9ffe0"></div></div>'
    + '<div id="podArr" style="position:absolute;width:0;height:0;border-left:13px solid transparent;border-right:13px solid transparent;border-bottom:24px solid #5dff9e;margin:-12px 0 0 -13px;filter:drop-shadow(0 0 6px rgba(93,255,158,.8))"></div>'
    + '<div id="podPro" style="position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border:2px solid rgba(232,220,216,.85);border-radius:50%"><div style="position:absolute;left:5px;top:-9px;width:2px;height:7px;background:rgba(232,220,216,.85)"></div><div style="position:absolute;left:-9px;top:5px;width:7px;height:2px;background:rgba(232,220,216,.85)"></div><div style="position:absolute;right:-9px;top:5px;width:7px;height:2px;background:rgba(232,220,216,.85)"></div></div>'
    + '<div style="position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border:1px solid rgba(232,220,216,.6)"></div>'
    + '<div id="podCap" style="position:absolute;left:0;right:0;top:max(22px,env(safe-area-inset-top));text-align:center;font-size:clamp(14px,1.25vw,19px);letter-spacing:.3em;transition:opacity .6s"></div>'
    + '<div id="podBar" style="position:absolute;left:50%;top:60%;width:240px;margin-left:-120px;height:8px;border:1px solid rgba(93,255,158,.8);background:rgba(10,8,10,.5);display:none"><div id="podBarF" style="height:100%;width:0;background:#5dff9e"></div></div>'
    + '<div id="podFade" style="position:absolute;inset:0;background:#000;opacity:0"></div>';
  document.body.appendChild(hud);
  const $ = (id) => hud.querySelector('#' + id);
  const mk = $('podMk'), mkT = $('podMkT'), arr = $('podArr'), pro = $('podPro'), cap = $('podCap'), barEl = $('podBar'), barF = $('podBarF'), fade = $('podFade');
  // (user 2026-12-10: no key-by-key instructions on screen; the green ring, the marker and the hold bar show what to do)
  // (user 2026-12-14: the controls live in the shared retro Controls window, js/ctlpanel.js; 'T Auto' reads 'T Autopilot')
  const CTL = window.SCF_CTL.panel('pod', { title: 'Pod Controls', pos: 'tr', rows: [
    { k: 'Mouse', t: 'Turn' }, { k: 'Q E', t: 'Roll' }, { k: 'W S', t: 'Thrust' }, { k: 'A D', t: 'Strafe' },
    { k: 'Space C', t: 'Up / Down' }, { k: 'Shift', t: 'Boost' }, { k: 'X', t: 'Brake' }, { sep: true }, { k: 'T', t: 'Autopilot', led: true }, { k: 'F MouseR', t: 'Third person', led: true }] });
  function setCap(t) { if (cap.textContent !== t) cap.textContent = t; }
  function fmtD(d) { return d >= 1000 ? (d / 1000).toFixed(d >= 10000 ? 1 : 2) + ' km' : Math.round(d) + ' m'; }

  /* ---------------- sound ---------------- */
  let AC = null, thrN = null, thrG = null, thrF = null, humG = null;
  function audio() {
    if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; AC = new C();
      const n = AC.sampleRate * 2, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      thrN = AC.createBufferSource(); thrN.buffer = b; thrN.loop = true; thrF = AC.createBiquadFilter(); thrF.type = 'bandpass'; thrF.frequency.value = 900; thrF.Q.value = 0.6;
      thrG = AC.createGain(); thrG.gain.value = 0; thrN.connect(thrF); thrF.connect(thrG); thrG.connect(AC.destination); thrN.start();
      const o = AC.createOscillator(); o.frequency.value = 52; humG = AC.createGain(); humG.gain.value = 0; o.connect(humG); humG.connect(AC.destination); o.start();
    } catch (e) { AC = null; }
  }
  function blip(f, len, g, type = 'sine') {
    if (!AC || AC.state !== 'running') return;
    const t = AC.currentTime, o = AC.createOscillator(), gg = AC.createGain(); o.type = type; o.frequency.value = f; gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(gg); gg.connect(AC.destination); o.start(t); o.stop(t + len + 0.05);
  }
  function thud(k) {
    if (!AC || AC.state !== 'running') return;
    const t = AC.currentTime, len = Math.floor(AC.sampleRate * 0.5), b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const s = AC.createBufferSource(); s.buffer = b; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; const g = AC.createGain(); g.gain.value = 0.9 * k;
    s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t); blip(48, 0.6, 0.5 * k);
  }

  /* ---------------- flying ---------------- */
  const S = { pos: new V3(), vel: new V3(), q: new Q4(), t: 0, dockT: 0, shake: 0, hitT: 0, launchDir: new V3(), dk: null, endT: 0, beepT: 0, fov: 72, thr: 0, lastIn: 0 };
  const _v = new V3(), _w = new V3(), _r = new V3(), _q = new Q4(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
  const locked = () => document.pointerLockElement === canvas;
  let mdx = 0, mdy = 0;
  addEventListener('mousemove', (e) => { if (!POD.active || !locked()) return; mdx += e.movementX || 0; mdy += e.movementY || 0; });
  addEventListener('keydown', (e) => { if (!POD.active || e.repeat) return;
    if (e.code === 'KeyT' && (POD.phase === 'launch' || POD.phase === 'fly')) { S.auto = !S.auto; S.apStage = -1; blip(S.auto ? 990 : 520, 0.15, 0.07); }
    else if (e.code === 'KeyF') { TP.on = !TP.on; blip(TP.on ? 700 : 600, 0.08, 0.05); } });
  // third person: F toggles it, the right mouse button held shows it for as long as it is held. (Caught before js/watch.js,
  // whose rewind is also on the right button: in the pod the right button is the view.)
  const TP = { on: false, rmb: false, k: 0 };
  addEventListener('mousedown', (e) => { if (!POD.active || e.button !== 2) return; TP.rmb = true; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  addEventListener('mouseup', (e) => { if (e.button !== 2) return; TP.rmb = false; if (POD.active) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('contextmenu', (e) => { if (POD.active) e.preventDefault(); }, true);
  addEventListener('blur', () => { TP.rmb = false; });

  POD.start = function (o = {}) {
    const p = o.pos ? (o.pos.isVector3 ? o.pos.clone() : new V3(...o.pos)) : new V3(-5800, -80, -9750);
    S.pos.copy(p); dockWorld(); dockPrev.copy(dockW);
    S.launchDir.copy(o.dir ? (o.dir.isVector3 ? o.dir : new V3(...o.dir)) : _v.copy(dockW).sub(p)).normalize();
    _m.lookAt(S.pos, _w.copy(S.pos).add(S.launchDir), AY); S.q.setFromRotationMatrix(_m);
    S.vel.set(0, 0, 0); S.t = 0; S.dockT = 0; S.shake = 0; S.endT = 0; S.dk = null; S.auto = false; S.apStage = -1; mdx = mdy = 0;
    // the pod model on the gantry leaves with you (you are inside it now), and the walking HUD goes: item bar, grapple hint, helmet visor
    POD.group = o.group || null; if (POD.group) POD.group.visible = false; hideWalkHud(true);
    POD.active = true; POD.phase = o.fly ? 'fly' : 'launch'; cock.visible = true; TP.on = TP.rmb = false; TP.k = 0; ext.visible = false;
    if (o.fly) { S.t = 4; S.shutK = 1.3; SHUT.set(1); } else S.shutK = 0;   // (out of the relay: already flying, the shutters open on space)
    hud.style.display = 'block'; fade.style.opacity = '0';
    if (window.SCF_PROG) window.SCF_PROG.mark('moon.pod');
    if (!o.fly) SHUT.set(0); setTimeout(prepSat, 0);   // (building the relay's inside costs a moment: at once, in the cut from the gantry to the seat, where it does not show; it used to come 2.5 s later, as a stop in the middle of the launch)
    if (window.SCF_G && window.SCF_G.setPages) window.SCF_G.setPages(() => [{ book: 'pod/relay' }, { book: 'pod/ring' }]);
    audio(); thud(0.6);
    return POD;
  };

  const WALK_HUD = ['equip', 'grapple', 'mxhelm'], hudWas = {};
  function hideWalkHud(h) { for (const id of WALK_HUD) { const el = document.getElementById(id); if (!el) continue; if (h) { hudWas[id] = el.style.display; el.style.display = 'none'; } else if (id in hudWas) el.style.display = hudWas[id]; } }
  function relVel(out) { return out.copy(S.vel).sub(dockVel); }

  function collide() {
    sat.updateMatrixWorld(true); _inv.copy(sat.matrixWorld).invert();
    const p = _v.copy(S.pos).applyMatrix4(_inv), R = 2.2 / SS;
    let n = null, pen = 0;
    // the tower
    for (const [cx, cr, y0, y1] of [[PAD_X, TOP_R, COL_Y1, TOP_Y], [0, COL_R, COL_Y0, COL_Y1]]) {
      if (n || p.y <= y0 - R || p.y >= y1 + R) continue;
      const dx = p.x - cx, d = Math.hypot(dx, p.z);
      if (d < cr + R) {
        const pr = cr + R - d, pt = y1 + R - p.y, pb = y0 === COL_Y0 ? p.y - (y0 - R) : 1e9;
        if (pt < pr && pt < pb) { n = _r.set(0, 1, 0); pen = pt; } else if (pb < pr) { n = _r.set(0, -1, 0); pen = pb; } else { n = _r.set(dx / (d || 1), 0, p.z / (d || 1)); pen = pr; }
      }
    }
    // the ring
    if (!n) {
      const rad = Math.hypot(p.x, p.z), dr = rad - RING_RR, dy = p.y - RING_Y, A = RING_A + R, B = RING_B + R, e = Math.hypot(dr / A, dy / B);
      const a = Math.atan2(p.z, p.x), pg = (a > 0 ? a - RING_G0 : -a - RING_G1) * rad + R;   // how far past the nearer end of it, along the ring (below 0: in the gap)
      if (e < 1 && pg > 0) { const gx = dr / (A * A), gy = dy / (B * B), gl = Math.hypot(gx, gy) || 1; n = _r.set(p.x / (rad || 1) * gx / gl, gy / gl, p.z / (rad || 1) * gx / gl); pen = (1 - e) * Math.min(A, B);
        if (pg < pen) { const k = a > 0 ? 1 : -1; n = _r.set(k * Math.sin(a), 0, -k * Math.cos(a)); pen = pg; } }   // (at an end: out into the gap)
    }
    // the pad and its pylon
    if (!n) {
      const dx = p.x - PAD_X, dz = p.z - PAD_Z, d = Math.hypot(dx, dz);
      if (d < PAD_R + R && p.y > PAD_Y - 4 - R && p.y < PAD_Y + R) {
        const up = PAD_Y + R - p.y, dn = p.y - (PAD_Y - 4 - R);
        if (up < dn) { n = _r.set(0, 1, 0); pen = up; } else { n = _r.set(0, -1, 0); pen = dn; }
      } else if (d < 11 + R && p.y > TOP_Y && p.y < PAD_Y) { n = _r.set(dx / (d || 1), 0, dz / (d || 1)); pen = 11 + R - d; }
    }
    if (!n) return;
    n.transformDirection(sat.matrixWorld);
    S.pos.addScaledVector(n, pen * SS + 0.01);
    const rv = relVel(_w), vn = rv.dot(n);
    if (vn < 0) {
      S.vel.addScaledVector(n, -1.35 * vn);
      const tang = rv.addScaledVector(n, -vn); S.vel.addScaledVector(tang, -0.25);
      if (-vn > 3 && S.hitT <= 0) { thud(clamp(-vn / 40, 0.25, 1)); S.shake = Math.max(S.shake, clamp(-vn / 30, 0.2, 1.2)); S.hitT = 0.4; blip(880, 0.15, 0.05, 'square'); }
    }
  }

  POD.tick = function (dt) {
    if (!POD.active) return;
    S.ticked = true; S.t += dt; S.hitT -= dt; S.shake = Math.max(0, S.shake - dt * 1.5);
    if (S.shutK > 0) { S.shutK = Math.max(0, S.shutK - dt); SHUT.set(smooth(S.shutK)); }
    dockWorld(); dockVel.copy(dockW).sub(dockPrev).divideScalar(Math.max(dt, 1e-4)); dockPrev.copy(dockW);
    if (dockVel.length() > 400) dockVel.set(0, 0, 0);   // (the first frame, or a jump)
    const sens = 0.0022 * (window.SCF_SETTINGS ? window.SCF_SETTINGS.get('sens') : 1);
    const free = POD.phase === 'fly' && !S.auto;
    // turning: the mouse directly, about the pod's own axes; the arrow keys and Q / E at a steady rate
    if (free) {
      let yaw = -mdx * sens, pit = -mdy * sens, rol = 0;
      if (keys.ArrowLeft) yaw += ROT * dt; if (keys.ArrowRight) yaw -= ROT * dt; if (keys.ArrowUp) pit += ROT * 0.8 * dt; if (keys.ArrowDown) pit -= ROT * 0.8 * dt;
      if (keys.KeyQ) rol += ROLL * dt; if (keys.KeyE) rol -= ROLL * dt;
      S.q.multiply(_q.setFromAxisAngle(AY, yaw)).multiply(_q.setFromAxisAngle(AX, pit)).multiply(_q.setFromAxisAngle(AZ, rol)).normalize();
    }
    mdx = mdy = 0;
    const dist = S.pos.distanceTo(dockW);
    if (POD.phase === 'launch') {
      // down the rail: shoved hard along it for three seconds, then it is yours
      const k = clamp(S.t / 3.2, 0, 1);
      S.vel.copy(S.launchDir).multiplyScalar(30 + 200 * smooth(k)); S.shake = Math.max(S.shake, 0.5 * (1 - k));
      if (thrG) thrG.gain.setTargetAtTime(0.25 * (1 - k * 0.6), AC.currentTime, 0.1);
      if (S.t > 3.2) { POD.phase = 'fly'; blip(660, 0.12, 0.08); setTimeout(() => blip(990, 0.18, 0.08), 140); }
    } else if (POD.phase === 'fly') {
      const fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), sd = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), up = (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0);
      const boost = (keys.ShiftLeft || keys.ShiftRight) && fw > 0, brake = !!keys.KeyX;
      if (S.auto && (fw || sd || up || brake)) { S.auto = false; blip(520, 0.15, 0.07); }   // a thrust key takes the controls back
      if (S.auto) autopilot(dt);
      else {
      const rv = relVel(_w), rs = rv.length();
      const top = farMax(dist), farK = top / BOOST_MAX;   // (farK: 1 anywhere near home)
      const boostCap = clamp(dist * 0.12, 60, top), canBoost = boostCap > CRUISE * 1.05;
      _v.set(sd * ACC, up * ACC, -fw * (boost && canBoost ? BOOST_ACC * farK : ACC)).applyQuaternion(S.q);
      S.vel.addScaledVector(_v, dt);
      const anyIn = fw || sd || up;
      if (brake && rs > 0.01) S.vel.addScaledVector(rv, -Math.min(1, BRAKE * farK * dt / rs));
      else if (!anyIn) S.vel.addScaledVector(rv, -(1 - Math.exp(-0.22 * dt)));   // the flight computer settles you against the relay, from any speed (user 2026-12-22: it only did below cruise, so letting go never stopped you)
      // a top speed against the relay: cruise without boost; with it, more the farther out you are (it closes down as you come in,
      // so you cannot ram the relay at full speed). Let go of boost and the pod eases back down toward cruise.
      relVel(_w); const rs2 = _w.length(), lim = boost && canBoost ? boostCap : Math.max(CRUISE, Math.min(rs2, boostCap));
      if (rs2 > lim) S.vel.addScaledVector(_w, -(1 - lim / rs2) * Math.min(1, dt * (rs2 > boostCap ? 2.5 : 0.8)));
      S.thr += ((boost && canBoost ? 1 : anyIn ? 0.45 : 0) + (brake ? 0.35 : 0) - S.thr) * Math.min(1, dt * 6);
      if (thrG) { thrG.gain.setTargetAtTime(0.16 * S.thr, AC.currentTime, 0.06); thrF.frequency.setTargetAtTime(600 + 900 * S.thr, AC.currentTime, 0.1); }
      if (boost && canBoost) S.shake = Math.max(S.shake, 0.12);
      }
      // the dock
      const inZone = dist < DOCK_D, slow = relVel(_w).length() < DOCK_V;
      if (inZone && slow) S.dockT += dt; else S.dockT = Math.max(0, S.dockT - dt * 2);
      if (S.dockT >= DOCK_HOLD) startDock();
      S.beepT -= dt;
      if (dist < 400 && S.beepT <= 0) { blip(inZone ? (slow ? 1320 : 990) : 760, 0.06, 0.04); S.beepT = inZone ? 0.18 : clamp(dist / 400, 0.25, 1.0); }
    } else if (POD.phase === 'dock') {
      const D = S.dk; D.t += dt; const k = smooth(D.t / 2.4);
      S.pos.lerpVectors(D.p0, dockW, k); S.q.slerpQuaternions(D.q0, D.q1(), k); S.vel.copy(dockVel);
      if (thrG) thrG.gain.setTargetAtTime(0.05 * (1 - k), AC.currentTime, 0.1);
      if (D.t > 2.4 && !D.clamped) { D.clamped = true; thud(1); S.shake = 0.9; setCap('DOCKED · RELAY 0417'); SAVE.set('relayDocked', true); if (window.SCF_PROG) window.SCF_PROG.mark('moon.relay'); }
      if (D.clamped && window.__SAT_EMBED && S.endT < 12) {   // the relay's inside is on this page: shutters, then it takes over
        S.endT += dt; SHUT.set(smooth((S.endT - 0.8) / 0.7));
        if (S.endT > 0.8 && !D.shutSnd) { D.shutSnd = true; blip(180, 0.5, 0.06); }
        if (S.endT > 1.5 && !D.shut) { D.shut = true; thud(0.7); S.shake = 0.5; }
        if (S.endT > 1.75 && !D.handed && window.SCF_SAT && window.SCF_SAT.ready) { D.handed = true; handOver(); }
      } else if (D.clamped) { S.endT += dt; fade.style.opacity = String(clamp((S.endT - 1.2) / 1.6, 0, 1)); if (S.endT > 3.0 && !D.handed) { D.handed = true; if (S.endT >= 12) window.SCF_SAT = null; handOver(); } }
    }
    const y0 = S.pos.y;
    if (POD.phase === 'launch' || POD.phase === 'fly') S.pos.addScaledVector(S.vel, dt);
    if (POD.phase === 'fly') {
      collide();
      // the station's own floor and platform, from below or above: you bounce off
      const B = ctx.bounds;
      if (B && S.pos.x > B.x0 && S.pos.x < B.x1 && S.pos.z > B.z0 && S.pos.z < B.z1 && ((S.pos.y < 3 && S.pos.y > -26) || (y0 >= 3 && S.pos.y <= -26) || (y0 <= -26 && S.pos.y >= 3))) {   // (y0: on boost one frame can carry you clean through it)
        const upSide = y0 >= 3 || (y0 > -26 && S.pos.y > -12); S.pos.y = upSide ? 3 : -26; if ((upSide && S.vel.y < 0) || (!upSide && S.vel.y > 0)) { if (Math.abs(S.vel.y) > 3) thud(0.4); S.vel.y *= -0.3; }
      }
      // the Moon's ground (user 2026-12-15: it has a collision volume): pushed back up, a bounce and a knock, sliding on
      // (2026-12-22: the Moon is a whole sphere now, js/moonplanet.js: away from the old ground under the station it stops the pod, on any side)
      const pk = ctx.planet ? ctx.planet.hit(S.pos, S.vel, 2.4) : -1;
      if (pk > 3 && S.hitT <= 0) { thud(clamp(pk / 40, 0.25, 1)); S.shake = Math.max(S.shake, clamp(pk / 30, 0.2, 1.2)); S.hitT = 0.4; blip(880, 0.15, 0.05, 'square'); }
      if (pk < 0 && ctx.ground) {
        const gy = ctx.ground(S.pos.x, S.pos.z) + 2.4;
        if (S.pos.y < gy) {
          S.pos.y = gy;
          if (S.vel.y < 0) {
            if (-S.vel.y > 3 && S.hitT <= 0) { thud(clamp(-S.vel.y / 40, 0.25, 1)); S.shake = Math.max(S.shake, clamp(-S.vel.y / 30, 0.2, 1.2)); S.hitT = 0.4; blip(880, 0.15, 0.05, 'square'); }
            S.vel.y *= -0.3; S.vel.x *= 0.85; S.vel.z *= 0.85;
          }
        }
      }
      // too far out: gently turned back (not any more with the whole Moon there to fly round)
      if (dist > 160000 && !ctx.planet) S.vel.addScaledVector(_v.copy(dockW).sub(S.pos).normalize(), 60 * dt);
    }
  };
  // The autopilot. It works in the relay's own frame (it turns, so the way round turns with it): first out and up beside the relay,
  // clear of its broken ring, to above the height of the pad; then across to over the pad; then straight down into the green ring,
  // slowing to a crawl. It turns the pod to face where it is going, so you see the whole approach through the window.
  const apL = new V3(), apW = new V3(), apD = new V3(), apUp = new V3();
  function autopilot(dt) {
    sat.updateMatrixWorld(true); _inv.copy(sat.matrixWorld).invert();
    const p = apL.copy(S.pos).applyMatrix4(_inv), rad = Math.hypot(p.x, p.z), hPad = Math.hypot(p.x - PAD_X, p.z - PAD_Z);
    if (S.apStage < 0) S.apStage = p.y > PAD_Y + 150 ? (hPad < 60 ? 2 : 1) : 0;
    if (S.apStage === 0 && p.y > PAD_Y + 150) S.apStage = 1;
    if (S.apStage === 1 && hPad < 60) S.apStage = 2;
    const ox = rad > 1 ? p.x / rad : 1, oz = rad > 1 ? p.z / rad : 0;
    if (S.apStage === 0) apW.set(ox * 3400, PAD_Y + 450, oz * 3400);
    else if (S.apStage === 1) apW.set(PAD_X, PAD_Y + 350, PAD_Z);
    else apW.copy(dockLocal);
    apW.applyMatrix4(sat.matrixWorld);
    apD.copy(apW).sub(S.pos); const L = apD.length(); if (L > 1e-3) apD.divideScalar(L);
    if (ctx.planet) ctx.planet.around(S.pos, apW, apD);   // (from the Moon's far side: over its edge, not through it)
    const top = farMax(S.pos.distanceTo(dockW)), farK = top / BOOST_MAX;   // (far out it flies as fast as you may, and turns and slows in step)
    const vDes = S.apStage === 0 ? Math.min(top, Math.max(150, Math.sqrt(2 * 90 * farK * L)))
      : S.apStage === 1 ? Math.min(900, Math.sqrt(2 * 35 * L)) : Math.min(60, Math.sqrt(2 * 8 * L), L * 0.8);
    const rv = relVel(_w); _r.copy(apD).multiplyScalar(vDes).sub(rv);   // the change of speed wanted
    const need = _r.length(), aMax = S.apStage === 0 ? 260 * farK : 90;
    if (need > 1e-4) S.vel.addScaledVector(_r, Math.min(1, aMax * dt / need));
    // face the way it goes (keeping the pod's own up, so it never flips over)
    if (L > 5) { apUp.set(0, 1, 0).applyQuaternion(S.q); if (Math.abs(apUp.dot(apD)) > 0.98) apUp.set(0, 0, 1).applyQuaternion(S.q);
      _m.lookAt(_v.set(0, 0, 0), apD, apUp); _q.setFromRotationMatrix(_m); S.q.slerp(_q, Math.min(1, dt * 1.6)).normalize(); }
    S.thr += (clamp(need / 60, 0.15, 1) - S.thr) * Math.min(1, dt * 6);
    if (thrG) { thrG.gain.setTargetAtTime(0.13 * S.thr, AC.currentTime, 0.06); thrF.frequency.setTargetAtTime(600 + 900 * S.thr, AC.currentTime, 0.1); }
  }
  function startDock() {
    POD.phase = 'dock'; blip(1320, 0.3, 0.08); setCap('DOCKING');
    const q0 = S.q.clone();
    S.dk = { t: 0, p0: S.pos.clone(), q0, clamped: false, handed: false,
      // end level with the pad, still facing the way you came in
      q1: () => { const f = _v.set(0, 0, -1).applyQuaternion(q0); f.addScaledVector(padUp, -f.dot(padUp)); if (f.lengthSq() < 1e-4) f.set(1, 0, 0).addScaledVector(padUp, -padUp.x); f.normalize();
        _m.lookAt(_r.set(0, 0, 0), f, padUp); return _q.setFromRotationMatrix(_m); } };
  }
  function handOver() {
    const info = { relay: 'RELAY 0417', from: 'moon' };
    try { window.dispatchEvent(new CustomEvent('scf:relay-docked', { detail: info })); } catch (e) {}
    if (typeof POD.onDock === 'function') { POD.onDock(info); return; }
    if (window.SCF_SAT && typeof window.SCF_SAT.enter === 'function') { POD.stop(); SHUT.set(0); window.SCF_SAT.enter(info); return; }
    location.href = 'satellite.html';   // the interior is a page of its own (js/satellite.js)
  }
  // the relay's inside, built on its own canvas under this one while you fly (js/satellite.js reads window.__SAT_EMBED)
  function prepSat() {
    if (!POD.active || window.__SAT_EMBED || /[?&]nosat\b/.test(location.search) || typeof POD.onDock === 'function') return;
    const cv = document.createElement('canvas'); cv.id = 'satc'; cv.tabIndex = 0;
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;outline:none;cursor:pointer;background:#000';
    document.body.insertBefore(cv, canvas.nextSibling);
    window.__SAT_EMBED = { canvas: cv, moonCanvas: canvas };
    import('./satellite.js').catch((e) => { console.warn('relay inside not built', e); window.__SAT_EMBED = null; cv.remove(); });
  }
  POD.stop = function () { POD.active = false; POD.phase = 'off'; cock.visible = false; ext.visible = false; TP.on = TP.rmb = false; TP.k = 0; hud.style.display = 'none'; CTL.hide(); hideWalkHud(false); if (thrG) thrG.gain.value = 0; };

  /* ---------------- the view, the screens, the marks ---------------- */
  let scrT = 0;
  POD.place = function () {
    if (!POD.active) return;
    dockWorld();
    if (!S.ticked) dockPrev.copy(dockW);   // held still (the G book is open) while the relay goes on turning: its way meanwhile is not taken for speed
    S.ticked = false;
    cock.position.copy(S.pos); cock.quaternion.copy(S.q); cock.updateMatrixWorld(true);
    const sh = S.shake * S.shake;
    camera.position.copy(S.pos).add(_v.set((Math.random() - 0.5) * 0.03 * sh, 0.0 + (Math.random() - 0.5) * 0.03 * sh, 0).applyQuaternion(S.q));
    camera.quaternion.copy(S.q).multiply(_q.setFromAxisAngle(AZ, (Math.random() - 0.5) * 0.01 * sh));
    // third person (only while flying; the docking, with its shutters, is always seen from the seat)
    const tpWant = (TP.on || TP.rmb) && (POD.phase === 'launch' || POD.phase === 'fly');
    const now = performance.now(), tdt = Math.min(0.1, (now - (TP.last || now)) / 1000); TP.last = now;
    TP.k = clamp(TP.k + (tpWant ? 1 : -1) * tdt / 0.25, 0, 1);
    const tk = TP.k * TP.k * (3 - 2 * TP.k);
    if (tk > 0) {
      camera.position.add(_v.set(0, 1.9 * tk, 8.5 * tk).applyQuaternion(S.q));
      camera.quaternion.multiply(_q.setFromAxisAngle(AX, -0.1 * tk));
      if (ctx.planet && ctx.planet.lift(camera.position, 1.2)) {} else if (ctx.ground) camera.position.y = Math.max(camera.position.y, ctx.ground(camera.position.x, camera.position.z) + 1.2);   // (never under the ground)
    }
    cock.visible = tk < 0.35; ext.visible = tk >= 0.35;
    if (ext.visible) { ext.position.copy(S.pos); ext.quaternion.copy(S.q); }
    camera.updateMatrixWorld(true);
    const rs = relVel(_w).length(), dist = S.pos.distanceTo(dockW);
    const f = 72 + 10 * clamp(rs / BOOST_MAX, 0, 1); if (Math.abs(f - S.fov) > 0.05) { S.fov = f; camera.fov = f; camera.updateProjectionMatrix(); }
    // the beacon and the lamps
    const tt = performance.now() / 1000;
    const bl = (tt % 1.6), on = bl < 0.12 || (bl > 0.28 && bl < 0.40);
    beaconM.opacity = on ? 1 : 0.35; beaconM.size = dist > 3000 ? 12 : 7;
    for (let k = 0; k < rimLamps.length; k++) { const ph = ((tt * 1.6 - k / rimLamps.length) % 1 + 1) % 1; rimLamps[k].material.color.copy(GREEN).multiplyScalar(ph < 0.15 ? 5 : 0.4); }
    const inZone = dist < DOCK_D;
    holoM.opacity = 0.35 + 0.3 * Math.sin(tt * 4) * 0.5 + (inZone ? 0.3 : 0);
    holo.rotation.y = tt * 0.4;
    for (let k = 0; k < leds.length; k++) leds[k].material.color.setHex(((tt * 3 + k * 0.37) % 1) < (0.3 + 0.5 * S.thr) ? 0x66ff99 : 0x1a2a1e);
    // the mark on the relay
    const w = innerWidth, h = innerHeight;
    _r.copy(dockW).project(camera);
    const ahead = _v.copy(dockW).sub(camera.position).dot(_w.set(0, 0, -1).applyQuaternion(camera.quaternion)) > 0;
    const sx = (_r.x * 0.5 + 0.5) * w, sy = (-_r.y * 0.5 + 0.5) * h, onScr = ahead && sx > 30 && sx < w - 30 && sy > 30 && sy < h - 30;
    if (POD.phase === 'dock' || POD.phase === 'off') { mk.style.display = 'none'; arr.style.display = 'none'; }
    else if (onScr) {
      mk.style.display = 'block'; arr.style.display = 'none'; mk.style.left = sx + 'px'; mk.style.top = sy + 'px';
      const sz = clamp(46 + (dist < 600 ? (600 - dist) / 6 : 0), 46, 140); mk.style.width = mk.style.height = sz + 'px'; mk.style.margin = (-sz / 2) + 'px 0 0 ' + (-sz / 2) + 'px';
      mk.style.borderColor = inZone ? '#ffffff' : '#5dff9e';
      mkT.style.left = (sz + 8) + 'px';
      const txt = 'RELAY 0417<br>' + fmtD(dist) + (dist < 3000 ? '<br>' + rs.toFixed(1) + ' m/s' : ''); if (mkT._t !== txt) { mkT._t = txt; mkT.innerHTML = txt; }   // (only when it reads differently: js/i18n.js looks at every change of the page)
    } else {
      mk.style.display = 'none'; arr.style.display = 'block';
      let dx = _r.x, dy = -_r.y; if (!ahead) { dx = -dx; dy = -dy; } const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const ex = w / 2 + dx * (w / 2 - 50), ey = h / 2 + dy * (h / 2 - 50);
      arr.style.left = ex + 'px'; arr.style.top = ey + 'px'; arr.style.transform = 'rotate(' + (Math.atan2(dy, dx) + Math.PI / 2) + 'rad)';
    }
    // where you are drifting (against the relay)
    if (rs > 1 && POD.phase === 'fly') {
      _r.copy(camera.position).addScaledVector(relVel(_w).normalize(), 1000).project(camera);
      const fwd = _w.dot(_v.set(0, 0, -1).applyQuaternion(camera.quaternion)) > 0;
      const px = (_r.x * 0.5 + 0.5) * w, py = (-_r.y * 0.5 + 0.5) * h;
      if (fwd && px > 0 && px < w && py > 0 && py < h) { pro.style.display = 'block'; pro.style.left = px + 'px'; pro.style.top = py + 'px'; } else pro.style.display = 'none';
    } else pro.style.display = 'none';
    // the words
    if (POD.phase === 'launch') setCap('LAUNCH');
    else if (POD.phase === 'fly') setCap(inZone ? (rs < DOCK_V ? 'HOLD STILL' : 'TOO FAST') : S.auto ? 'AUTOPILOT' : 'RELAY 0417');
    barEl.style.display = POD.phase === 'fly' && inZone ? 'block' : 'none'; barF.style.width = (100 * clamp(S.dockT / DOCK_HOLD, 0, 1)) + '%';
    if (POD.phase === 'fly' || POD.phase === 'launch') { CTL.show(); CTL.led('T', S.auto); CTL.led('F MouseR', TP.on || TP.rmb); } else CTL.hide();
    // the screens on the dash, ten times a second
    scrT -= tdt; if (scrT <= 0) { scrT = 0.1; drawScreens(dist, rs); }
  };

  function drawScreens(dist, rs) {
    const G = '#7dffb4', DIM = 'rgba(125,255,180,.35)';
    // left: where the relay is, seen from the pod (a dot on a round scope; hollow when it is behind you)
    { const { c2: c, tx } = screens[0]; c.fillStyle = '#04110a'; c.fillRect(0, 0, 256, 160); c.strokeStyle = DIM; c.lineWidth = 2;
      c.beginPath(); c.arc(128, 84, 62, 0, 7); c.stroke(); c.beginPath(); c.arc(128, 84, 30, 0, 7); c.stroke(); c.beginPath(); c.moveTo(60, 84); c.lineTo(196, 84); c.moveTo(128, 18); c.lineTo(128, 150); c.stroke();
      _v.copy(dockW).sub(S.pos).applyQuaternion(_q.copy(S.q).invert()).normalize();
      const ang = Math.acos(clamp(-_v.z, -1, 1)), r = ang / Math.PI * 62, a2 = Math.atan2(-_v.y, _v.x);
      c.fillStyle = G; c.strokeStyle = G; c.beginPath(); c.arc(128 + Math.cos(a2) * r, 84 + Math.sin(a2) * r, 6, 0, 7); if (_v.z < 0) c.fill(); else c.stroke();
      c.font = '600 16px Consolas,monospace'; c.fillText('NAV', 10, 22); tx.needsUpdate = true; }
    // middle: distance and speed
    { const { c2: c, tx } = screens[1]; c.fillStyle = '#04110a'; c.fillRect(0, 0, 256, 160); c.fillStyle = G;
      c.font = '600 15px Consolas,monospace'; c.fillText('RELAY 0417', 12, 24); if (S.auto) { c.fillRect(186, 8, 60, 22); c.fillStyle = '#04110a'; c.fillText('AUTO', 196, 24); c.fillStyle = G; } c.fillText('DIST', 12, 64); c.fillText('REL V', 12, 120);
      c.font = '700 34px Consolas,monospace'; c.fillText(fmtD(dist), 80, 72); c.fillText(rs.toFixed(rs < 100 ? 1 : 0), 80, 128);
      c.font = '600 14px Consolas,monospace'; c.fillText('m/s', 210, 128); tx.needsUpdate = true; }
    // right: the dock's two conditions
    { const { c2: c, tx } = screens[2]; c.fillStyle = '#04110a'; c.fillRect(0, 0, 256, 160); c.font = '600 16px Consolas,monospace';
      const row = (y, t, ok) => { c.fillStyle = ok ? G : DIM; c.fillRect(14, y - 14, 16, 16); c.fillText(t, 42, y); };
      c.fillStyle = G; c.fillText('DOCK', 14, 24);
      row(64, 'IN RING   ' + (dist < DOCK_D ? 'YES' : fmtD(Math.max(0, dist - DOCK_D))), dist < DOCK_D);
      row(96, 'SPEED < ' + DOCK_V + '  ' + (rs < DOCK_V ? 'YES' : 'NO'), rs < DOCK_V);
      c.strokeStyle = G; c.strokeRect(14, 120, 228, 18); c.fillStyle = G; c.fillRect(16, 122, 224 * clamp(S.dockT / DOCK_HOLD, 0, 1), 14);
      tx.needsUpdate = true; }
  }

  POD.debug = { S, keys, dockWorld: () => dockWorld().clone(), dockNow() { dockWorld(); S.pos.copy(dockW); S.vel.copy(dockVel); }, near(d = 300) { dockWorld(); S.pos.copy(dockW).addScaledVector(padUp, d * 0.4).add(_v.set(d * 0.9, 0, 0)); S.vel.copy(dockVel); _m.lookAt(S.pos, dockW, AY); S.q.setFromRotationMatrix(_m); } };
  return POD;
}
