// The Black Tower's fight (js/blacktower.js starts it: initCombat). The opening is as it was; after it:
//  - On the walkway by your pod lies a pistol (js/towergun.js). E picks it up: from then on it is in your hands, held in both, drawn in a
//    pass of its own over the picture (so it never goes into a rail or a wall). Left click fires, right click (held) aims down the
//    sights; it is fully automatic (hold to fire) and never reloads (2026-12-07; R does nothing now). How it handles follows a modern shooter: the gun hangs on
//    springs (it lags and settles as you turn, sways with your steps, kicks and settles when it fires), the view kicks and recovers,
//    the crosshair opens as you move and fire, hits are marked. Its light is the light where you stand: the pods' red from the wall, the
//    nearest lamp's cold white, the storm, the muzzle. Each shot lights the tower round you for an instant.
//  - Black machines like bacteriophages, nine times the size of a pod, stand out from the wall between the turns of the walkway (each
//    in a band of its own, none in yours), and crawl slowly along it.
//    They take no part in the fight.
//  - At the middle, by the doors in the bundle of cables, is the lift's call panel. E calls the lift; it does not come. Drones come
//    down out of the dark above instead (seen through your own eyes, the view taken from you for a few seconds: CINE) and hunt you
//    round the platform, firing bolts you can see coming. Each call brings more.
//  - You can be hurt (the edges go red; a mark shows where it came from), and killed: then you wake beside your pod again.
'use strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { buildPistol, buildHands, GUN } from './towergun.js';
import { createHPBar } from './hpbar.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const angOf = (x, z) => { const a = Math.atan2(z, x); return a < 0 ? a + TAU : a; };
const rnd = (a, b) => a + Math.random() * (b - a);
const DEG = Math.PI / 180;
// a damped spring (its rest at 0): set by its frequency (rad/s) and damping ratio; hit() gives it a push, add() a nudge, held back as it
// nears max (so a fast turn cannot fling it past a limit)
class Spring {
  constructor(f, z) { this.x = 0; this.v = 0; this.set(f, z); }
  set(f, z) { this.k = f * f; this.c = 2 * z * f; return this; }
  step(dt) { const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
  hit(v) { this.v += v; }
  add(d, max) { if (d * this.x > 0) { const q = this.x / max; d *= Math.max(0, 1 - q * q); } this.x += d; }
  reset() { this.x = this.v = 0; }
}

export function initCombat(T) {
  const { scene, camera, composer, U, metalMat, kindGeom, P, keys, canvas, INTRO, EMPTY } = T;
  const { PITCH, R_IN, R_OUT, R_PLAT0, R_PLAT1, BR_W } = T.C;
  const R_WALLF = 37.86;   // the fronts of the pods: what the spiders' feet hold on to
  const deckY = (th) => th / TAU * PITCH;
  const S = { has: false, mag: 17, cool: 0, reload: -1, slide: 0, kick: 0, draw: -1, hp: 100, hurtT: 0, lastHit: 99, dead: -1, lift: null, wave: 0, shake: 0, ads: 0, adsHeld: false, bloom: 0, recP: 0, recY: 0, fovKick: 0, breath: 0, roll: 0, flashT: 0 };
  const MAG = 17;
  const FIRE_GAP = 0.1, RELOAD_SPD = 1.3, DRAW_T = 0.4;   // (time between shots, s; reload played this much faster; drawing it, s)
  // 2026-12-07 (user): full auto (hold left click), no reloading at all (no magazine limit), more damage per round.
  // GUN_DMG multiplies every hit (drones here; the Deep, its bulkheads and the levels read COMBAT.gunDmg), before Admin's SCF_DMG.
  // AUTO_KICK scales the view climb per shot (so a held burst stays on target).
  const GUN_DMG = 2, AUTO_KICK = 0.6;

  /* ================= sound ================= */
  const ac = () => { const a = T.ac(); return a && a.state === 'running' ? a : null; };
  const _cr = new V3(), _cf = new V3();
  // a gain at a place in the tower: quieter far off, panned left/right, with some of it to the reverb
  function at(pos, vol, verbK) {
    const A = ac(); if (!A) return null;
    const g = A.createGain(); let k = 1, pan = 0;
    if (pos) { const d = pos.distanceTo(camera.position); k = 1 / (1 + d * d * 0.0035); camera.getWorldDirection(_cf); _cr.crossVectors(_cf, camera.up).normalize(); pan = clamp(_cr.dot(_cf.copy(pos).sub(camera.position).normalize()), -1, 1) * 0.8; }
    g.gain.value = vol * k;
    const pn = A.createStereoPanner ? A.createStereoPanner() : null; if (pn) { pn.pan.value = pan; g.connect(pn); pn.connect(T.out()); } else g.connect(T.out());
    if (verbK) { const w = A.createGain(); w.gain.value = verbK; g.connect(w); w.connect(T.verb()); }
    return g;
  }
  const noiseBufs = {};
  function noiseBuf(sec) { const A = ac(); const key = sec.toFixed(2); if (noiseBufs[key]) return noiseBufs[key]; const n = Math.floor(A.sampleRate * sec), b = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (noiseBufs[key] = b); }
  function burst(pos, vol, verbK, dur, type, f, q, delay, decay) {
    const A = ac(); if (!A) return; const t = A.currentTime + (delay || 0), g = at(pos, 1, verbK); if (!g) return;
    const s = A.createBufferSource(); s.buffer = noiseBuf(dur); const fl = A.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const e = A.createGain(); e.gain.setValueAtTime(vol, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur * (decay || 1));
    s.connect(fl); fl.connect(e); e.connect(g); s.start(t); s.stop(t + dur);
  }
  function tone(pos, vol, verbK, type, f0, f1, dur, delay) {
    const A = ac(); if (!A) return; const t = A.currentTime + (delay || 0), g = at(pos, 1, verbK); if (!g) return;
    const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const e = A.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  const SND = {
    // a 9 mm in a shaft eighty metres across: the crack, the body of it, the thump in the chest, and a very long tail
    shot() { burst(null, 1.0, 0.9, 0.09, 'highpass', 1400, 0.7); burst(null, 0.85, 1.4, 0.35, 'lowpass', 1100, 0.6, 0, 0.8); tone(null, 0.7, 0.6, 'sine', 110, 38, 0.22); burst(null, 0.18, 0, 0.025, 'bandpass', 3800, 3, 0.045); },
    dry() { burst(null, 0.25, 0.1, 0.02, 'bandpass', 2600, 4); },
    magOut() { burst(null, 0.2, 0.1, 0.03, 'bandpass', 2200, 3); burst(null, 0.12, 0.05, 0.18, 'bandpass', 900, 2, 0.05); },
    magIn() { burst(null, 0.35, 0.15, 0.04, 'bandpass', 1500, 2.5); tone(null, 0.06, 0.1, 'triangle', 900, 700, 0.06); },
    slideRel() { burst(null, 0.4, 0.2, 0.05, 'bandpass', 2000, 2); burst(null, 0.2, 0.1, 0.03, 'highpass', 4000, 1, 0.03); },
    pickup() { burst(null, 0.25, 0.1, 0.05, 'bandpass', 1800, 2); burst(null, 0.18, 0.1, 0.04, 'bandpass', 2600, 3, 0.18); },
    ping(pos, big) { tone(pos, big ? 0.35 : 0.22, 0.3, 'sine', 2200 + Math.random() * 1600, 1400, 0.12); burst(pos, big ? 0.5 : 0.3, 0.3, 0.06, 'bandpass', 3000, 1.5); },
    ricochet(pos) { burst(pos, 0.3, 0.4, 0.05, 'bandpass', 2400, 2); tone(pos, 0.08, 0.2, 'sine', 3200, 1800, 0.18, 0.01); },
    clank(pos, k) { burst(pos, 0.5 * k, 0.4, 0.09, 'bandpass', 500 + Math.random() * 300, 1.2); tone(pos, 0.18 * k, 0.3, 'triangle', 170 + Math.random() * 40, 120, 0.18); },
    screech(pos) { const A = ac(); if (!A) return; for (const [f0, f1, v] of [[1500, 420, 0.22], [1100, 300, 0.16]]) tone(pos, v, 0.8, 'sawtooth', f0, f1, 1.1); burst(pos, 0.35, 0.8, 1.0, 'bandpass', 2400, 6, 0, 0.9); },
    strike(pos) { burst(pos, 0.6, 0.4, 0.25, 'bandpass', 1200, 0.8); tone(pos, 0.3, 0.3, 'square', 240, 80, 0.2); },
    hurt() { tone(null, 0.5, 0.2, 'sine', 70, 40, 0.3); burst(null, 0.4, 0.1, 0.2, 'lowpass', 300, 0.7); },
    boom(pos, big) { burst(pos, big ? 1.2 : 0.9, 1.4, big ? 1.4 : 0.9, 'lowpass', 600, 0.6, 0, 0.9); tone(pos, big ? 0.9 : 0.6, 0.8, 'sine', 80, 30, 0.6); burst(pos, 0.5, 0.6, 0.12, 'highpass', 1800, 0.7); },
    charge(pos) { tone(pos, 0.12, 0.3, 'sine', 500, 1900, 0.42); },
    zap(pos) { tone(pos, 0.3, 0.6, 'sawtooth', 1600, 260, 0.18); burst(pos, 0.3, 0.5, 0.12, 'bandpass', 1800, 1.4); },
    whizz(pos) { tone(pos, 0.25, 0.1, 'sawtooth', 900, 300, 0.25); burst(pos, 0.2, 0.1, 0.2, 'bandpass', 2600, 4); },
    thud(pos) { tone(pos, 0.55, 1.2, 'sine', 52, 28, 1.0); burst(pos, 0.5, 1.0, 0.5, 'lowpass', 260, 0.7); burst(pos, 0.12, 0.6, 0.08, 'bandpass', 900, 1.2, 0.02); },
    call() { tone(null, 0.15, 0.4, 'sine', 880, 880, 0.35); tone(null, 0.12, 0.4, 'sine', 660, 660, 0.5, 0.32); },
  };
  // a running sound: a loop that lives with a thing (a spider's servos, a drone's rotors); set(pos, level) each frame, stop() when done
  function loopSound(kind) {
    const A = ac(); if (!A) return null;
    const g = A.createGain(); g.gain.value = 0; const pn = A.createStereoPanner ? A.createStereoPanner() : null;
    if (pn) { g.connect(pn); pn.connect(T.out()); } else g.connect(T.out());
    const w = A.createGain(); w.gain.value = 0.35; g.connect(w); w.connect(T.verb());
    const nodes = [];
    if (kind === 'servo') {
      const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 95; const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 3; o.connect(f); f.connect(g); o.start(); nodes.push(o, f);
      const n = A.createBufferSource(); n.buffer = noiseBuf(2); n.loop = true; const nf = A.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2400; nf.Q.value = 2; const ng = A.createGain(); ng.gain.value = 0.3; n.connect(nf); nf.connect(ng); ng.connect(g); n.start(); nodes.push(n, nf);
    } else {
      for (const [f, v] of [[168, 0.5], [171, 0.5], [336, 0.25]]) { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f + rnd(-4, 4); const og = A.createGain(); og.gain.value = v; o.connect(og); og.connect(g); o.start(); nodes.push(o); }
      const n = A.createBufferSource(); n.buffer = noiseBuf(2); n.loop = true; const nf = A.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1700; nf.Q.value = 1.2; n.connect(nf); nf.connect(g); n.start(); nodes.push(n, nf);
    }
    return {
      set(pos, level, pitch) {
        const d = pos.distanceTo(camera.position), k = 1 / (1 + d * d * 0.006);
        g.gain.setTargetAtTime(level * k, A.currentTime, 0.08);
        if (pn) { camera.getWorldDirection(_cf); _cr.crossVectors(_cf, camera.up).normalize(); pn.pan.value = clamp(_cr.dot(_cf.copy(pos).sub(camera.position).normalize()), -1, 1) * 0.8; }
        if (pitch && nodes[0].frequency) nodes[0].frequency.setTargetAtTime((kind === 'servo' ? 95 : 168) * pitch, A.currentTime, 0.1);
      },
      stop() { g.gain.setTargetAtTime(0, A.currentTime, 0.1); setTimeout(() => { for (const n of nodes) { try { n.stop && n.stop(); } catch (e) {} } g.disconnect(); }, 600); },
    };
  }

  /* ================= effects in the world ================= */
  // sparks: hot points flying out and falling, fading from white-orange to red
  const SPK = { n: 700, i: 0, on: false, pos: null, vel: null, life: null, max: null, geo: null };
  {
    const n = SPK.n; SPK.pos = new Float32Array(n * 3); SPK.vel = new Float32Array(n * 3); SPK.life = new Float32Array(n); SPK.max = new Float32Array(n).fill(1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(SPK.pos, 3)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(n), 1)); SPK.geo = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aL; varying float vL; void main(){ vL = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aL > 0.0 ? (6.0 + 10.0 * aL) / -mv.z * 3.0 : 0.0; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vL; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); vec3 col = mix(vec3(2.0, 0.25, 0.05), vec3(4.0, 2.4, 1.0), vL); gl_FragColor = vec4(col * a * vL, 1.0); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  }
  function sparks(p, n, speed, dir) {
    SPK.on = true;
    for (let k = 0; k < n; k++) {
      const i = SPK.i = (SPK.i + 1) % SPK.n; SPK.pos[i * 3] = p.x; SPK.pos[i * 3 + 1] = p.y; SPK.pos[i * 3 + 2] = p.z;
      const v = new V3(rnd(-1, 1), rnd(-0.5, 1.2), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1)); if (dir) v.addScaledVector(dir, speed * 0.6);
      SPK.vel[i * 3] = v.x; SPK.vel[i * 3 + 1] = v.y; SPK.vel[i * 3 + 2] = v.z; SPK.max[i] = rnd(0.25, 0.8); SPK.life[i] = SPK.max[i];
    }
  }
  function sparkTick(dt) {
    if (!SPK.on) return;   // (none flying: nothing to move, nothing to send to the card)
    const L = SPK.geo.attributes.aL.array; let on = false;
    for (let i = 0; i < SPK.n; i++) {
      if (SPK.life[i] <= 0) { L[i] = 0; continue; }
      SPK.life[i] -= dt; SPK.vel[i * 3 + 1] -= 9.8 * dt;
      for (let c = 0; c < 3; c++) SPK.pos[i * 3 + c] += SPK.vel[i * 3 + c] * dt;
      L[i] = Math.max(0, SPK.life[i] / SPK.max[i]); if (SPK.life[i] > 0) on = true;
    }
    SPK.on = on;
    SPK.geo.attributes.position.needsUpdate = true; SPK.geo.attributes.aL.needsUpdate = true;
  }
  // a glow (for eyes, the bolts' heads, the muzzle in the world)
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const glow = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; };

  /* ================= the pistol on the walkway ================= */
  const GROUND = (() => {
    const B = buildPistol(false), list = [];
    const add = (arr, k) => { for (const g of arr) list.push(kindGeom(g.clone(), k)); };
    add(B.parts.slide, 1); add(B.parts.frame, 3); add(B.parts.steel, 1); add(B.parts.dark, 3); add(B.parts.mag.slice(0, 1), 3); add(B.parts.tritium, 2);
    const m = new THREE.Mesh(mergeGeometries(list), metalMat);
    const a = EMPTY.a + 0.072, r = 35.25, y = deckY(a) + 0.0148;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * r, y, Math.sin(a) * r); scene.add(g);
    // lying on its left side, pointing a little across the walkway
    m.rotation.set(0, 0, Math.PI / 2); const holder = new THREE.Group(); holder.add(m); holder.rotation.y = -a + 0.9; g.add(holder);
    return { g, a, at: g.position.clone().add(new V3(0, 0.03, 0)) };
  })();

  /* ================= on screen: prompt, crosshair, rounds ================= */
  const PROMPT = document.createElement('div');
  PROMPT.style.cssText = "position:fixed;left:50%;bottom:17%;transform:translateX(-50%);display:none;pointer-events:none;z-index:6;font:600 15px/1 'Segoe UI',system-ui,sans-serif;color:#f1dcd8;letter-spacing:.06em;text-shadow:0 0 10px rgba(0,0,0,.8);white-space:nowrap";
  document.body.appendChild(PROMPT);
  const prompt = (txt) => { if (txt) { const h = '<b style="display:inline-block;min-width:16px;margin-right:10px;padding:6px 8px;text-align:center;border:1px solid rgba(255,230,220,.6);background:rgba(10,8,10,.55);color:#fff;text-shadow:0 0 4px #000;box-shadow:0 0 12px rgba(255,235,230,.18);font:600 15px/1 Segoe UI,system-ui,sans-serif">E</b>' + txt; if (PROMPT.innerHTML !== h) PROMPT.innerHTML = h; PROMPT.style.display = 'block'; } else PROMPT.style.display = 'none'; };
  // the crosshair: four short ticks round the middle, apart by how wide the shots go; red over a drone; gone down the sights
  const XH = document.createElement('div'); XH.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:5;display:none;transition:opacity .08s';
  XH.innerHTML = ['t', 'b', 'l', 'r'].map((k) => `<i data-k="${k}" style="position:absolute;background:var(--xc,rgba(255,240,235,.85));box-shadow:0 0 0 1px rgba(0,0,0,.55);${k === 't' || k === 'b' ? 'width:2px;height:7px;left:-1px' : 'height:2px;width:7px;top:-1px'}"></i>`).join('') + '<u style="position:absolute;left:-1px;top:-1px;width:2px;height:2px;background:var(--xc,rgba(255,240,235,.85));box-shadow:0 0 0 1px rgba(0,0,0,.55)"></u>';
  document.body.appendChild(XH); const XT = [...XH.querySelectorAll('i')];
  function crosshair(gapPx, foe) { XH.style.setProperty('--xc', foe ? '#ff4a2e' : 'rgba(255,240,235,.85)'); for (const el of XT) { const k = el.dataset.k; el.style.transform = k === 't' ? `translateY(${-gapPx - 7}px)` : k === 'b' ? `translateY(${gapPx}px)` : k === 'l' ? `translateX(${-gapPx - 7}px)` : `translateX(${gapPx}px)`; } }
  // a hit: a small white X round the crosshair, a red one for a kill
  const HM = document.createElement('div'); HM.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6;opacity:0';
  HM.innerHTML = [45, -45, 135, -135].map((r) => `<i style="position:absolute;left:-1px;top:-6px;width:2px;height:9px;background:var(--hc,#fff);box-shadow:0 0 0 1px rgba(0,0,0,.5),0 0 6px var(--hg,transparent);transform:rotate(${r}deg) translateY(-11px)"></i>`).join(''); document.body.appendChild(HM);
  function marker(kind) { HM.style.setProperty('--hc', kind === 'kill' ? '#ff4326' : '#fff'); HM.style.setProperty('--hg', kind === 'kill' ? 'rgba(255,60,30,.9)' : 'transparent');
    HM.animate([{ opacity: 1, transform: `scale(${kind === 'kill' ? 1.5 : 1.25})` }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 0, transform: 'scale(1)' }], { duration: kind === 'kill' ? 520 : 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  // where a hit came from: a red arc on that side of the middle of the screen, fading
  const DMG = document.createElement('div'); DMG.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:5';
  DMG.innerHTML = '<svg viewBox="-100 -100 200 200" style="position:absolute;left:-23vmin;top:-23vmin;width:46vmin;height:46vmin;overflow:visible;opacity:0;filter:drop-shadow(0 0 6px rgba(255,50,20,.8))"><path d="M -30 -92 A 97 97 0 0 1 30 -92" fill="none" stroke="#ff3a1e" stroke-width="7" stroke-linecap="round"/></svg>'; document.body.appendChild(DMG);
  const DMGS = DMG.firstChild; let dmgFrom = null, dmgT = 0;
  const HPB = createHPBar();   // your health: the shared bar, lower left, always there (js/hpbar.js)
  const AMMO = document.createElement('div'); AMMO.style.cssText = "position:fixed;right:28px;bottom:24px;pointer-events:none;z-index:5;display:none;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)";   // one slot in the final boss fight's look (js/finalboss.js #fbSlots), lower right document.body.appendChild(AMMO);
  const showAmmo = () => { AMMO.innerHTML = '<div style="position:relative;width:52px;height:52px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,230,220,.6);background:rgba(10,8,10,.35)">'
    + '<b style="position:absolute;left:3px;top:2px;font:600 10px/1 Segoe UI,system-ui,sans-serif;opacity:.75">1</b><b style="position:absolute;right:4px;bottom:3px;font:400 13px/1 Segoe UI,system-ui,sans-serif;opacity:.8">&infin;</b>'
    + '<svg width="36" height="30" viewBox="0 0 40 34" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" style="display:block;overflow:visible"><path d="M4 8h29v8H17l-2 3"/><path d="M8 16l-3 14h7l3-11"/><path d="M33 10h4" opacity=".6"/><path d="M14 19c0 3 2 4 4 4" opacity=".6"/></svg></div>'; };   // (no magazine: it never runs dry)

  /* ================= the pistol in your hands ================= */
  const VM = { scene: new THREE.Scene(), cam: (() => { const c = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 10); c.userData.fovUser = false; return c; })(), rig: new THREE.Group(), ready: false, P: null, H: null, flash: null, flashL: null, shells: [] };
  VM.scene.add(VM.cam); VM.cam.add(VM.rig); VM.rig.visible = false;
  // light, as it falls in the tower: red from the pods (from the wall, wherever that is as you turn), a little cold from above, flashes
  const L = { hemi: new THREE.HemisphereLight(0x1c2232, 0x2a0503, 0.35), pods: new THREE.DirectionalLight(0xff3d28, 1.6), sky: new THREE.DirectionalLight(0x9fb4ff, 0.12), lamp: new THREE.PointLight(0xbfd6ff, 0, 0, 0), rim: new THREE.DirectionalLight(0x8fb0ff, 0.3), flash: new THREE.DirectionalLight(0xb8c8ff, 0), muz: new THREE.PointLight(0xffb070, 0, 1.6, 2) };
  for (const k in L) VM.scene.add(L[k]); L.muz.position.set(0.0, 0.0, -0.45); VM.cam.add(L.muz); L.rim.position.set(-1.2, 0.8, 1.0);
  {
    const pm = new THREE.PMREMGenerator(T.renderer), es = new THREE.Scene(), c = document.createElement('canvas'); c.width = 4; c.height = 64;
    const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#20263a'); gr.addColorStop(0.5, '#1a0706'); gr.addColorStop(1, '#5a1006'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; es.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
    VM.scene.environment = pm.fromScene(es, 0.02).texture; VM.scene.environmentIntensity = 0.3;
  }
  const vmPass = new RenderPass(VM.scene, VM.cam); vmPass.clear = false; vmPass.clearDepth = true; composer.insertPass(vmPass, 1);
  const BASE = { x: 0.070, y: -0.060, z: -0.190, rx: 0.04, ry: 0.06 };
  // the muzzle flash: a star of light at the muzzle, turned at random each shot
  const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64);
    for (let i = 0; i < 7; i++) { g.rotate(TAU / 7 + Math.random() * 0.3); const r = g.createLinearGradient(0, 0, 60, 0); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, -5); g.lineTo(58 * (0.6 + Math.random() * 0.4), 0); g.lineTo(0, 5); g.fill(); }
    const r2 = g.createRadialGradient(0, 0, 0, 0, 0, 30); r2.addColorStop(0, 'rgba(255,250,230,1)'); r2.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r2; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); return new THREE.CanvasTexture(c); })();
  VM.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(1.9, 1.35, 0.85), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); VM.flash.visible = false;
  const shellGeo = (() => { const g = new THREE.CylinderGeometry(0.0049, 0.0049, 0.019, 14); g.rotateZ(Math.PI / 2); return g; })(), shellMat = new THREE.MeshStandardMaterial({ color: 0xb08a3a, metalness: 1, roughness: 0.3 });
  VM.built = Promise.all(['right.glb', 'left.glb'].map((f) => new GLTFLoader().loadAsync(T.modelPath + f))).then(([gR, gL]) => {   // (built: for the warm-up, js/blacktower.js)
    const B = buildPistol(true), H = buildHands(gR, gL);
    VM.P = B; VM.H = H;
    const gunRig = new THREE.Group(); gunRig.add(B.group); VM.rig.add(gunRig); VM.gun = gunRig;   // (no hands: the pistol alone, as in the sewer, one look everywhere; user 2026-12-16. H is still built for the reload's timing)
    B.group.add(VM.flash); VM.flash.position.set(0, GUN.boreY, -0.215); VM.flash.scale.setScalar(0.09);
    VM.ready = true;
  }).catch((e) => console.warn('hands', e));

  const _x = new V3(), _y = new V3(), _z = new V3(), _mm = new THREE.Matrix4();
  const chest = () => new V3(P.pos.x, P.pos.y + 1.25, P.pos.z);
  /* ================= the climbers ================= */
  // Black machines the shape of a bacteriophage, about nine times the size of a pod (some eighteen metres from the tail to the top of
  // the head, the legs reaching twenty-five across): an icosahedral head on a collar, a ringed tail sheath, a baseplate, and six long
  // jointed tail fibres for legs. Each stands on the wall the way a phage stands on a cell: the baseplate against the pods, the legs
  // spread round it gripping the wall, the tail and the head standing straight out from the wall toward the middle of the tower (out
  // between one turn of the walkway and the next). They crawl slowly sideways along the wall, stop, and go back, turning slowly about
  // their own axis. They take no notice of you and cannot be hurt (a shot only strikes sparks off them).
  // Body space (as built): x along the body (toward the head), y and z across it, its axis at y = PH_Y. The body's middle is its origin.
  // In the world: x is straight out of the wall (toward the tower's middle), y up (turned about x by its slow spin), z along the wall.
  const PH_LEN = 18.2, PH_MID = 9.0, PH_Y = 3.4;   // length, where its middle is (from the baseplate), how far its axis stands off the wall
  const PHAGE = (() => {
    const k = kindGeom, P = [], LIGHTS = [];
    const X = (g) => { g.rotateZ(-Math.PI / 2); return g; };   // a cylinder's axis from y onto x
    const at = (g, x, y, z) => { g.translate(x - PH_MID, y, z); return g; };
    // the baseplate: a heavy hexagonal plate with six pins
    P.push(k(at(X(new THREE.CylinderGeometry(1.75, 1.75, 0.7, 6)), 0, PH_Y, 0), 3));
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; P.push(k(at(X(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 8)), -0.4, PH_Y + Math.cos(a) * 1.45, Math.sin(a) * 1.45), 1)); }
    // the tail: a sheath of rings round a core
    P.push(k(at(X(new THREE.CylinderGeometry(0.62, 0.62, 9.6, 16)), 4.9, PH_Y, 0), 3));
    for (let x = 0.7; x < 9.4; x += 0.42) { const g = new THREE.TorusGeometry(0.9, 0.16, 6, 20); g.rotateY(Math.PI / 2); P.push(k(at(g, x, PH_Y, 0), (Math.round(x / 0.42) % 4 === 0) ? 1 : 3)); }
    // the collar and its whiskers
    P.push(k(at(X(new THREE.CylinderGeometry(1.8, 1.6, 0.55, 18)), 9.9, PH_Y, 0), 1));
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5, c = new THREE.CatmullRomCurve3([new V3(9.9 - PH_MID, PH_Y + Math.cos(a) * 1.6, Math.sin(a) * 1.6), new V3(8.6 - PH_MID, PH_Y + Math.cos(a) * 3.0, Math.sin(a) * 3.0), new V3(6.8 - PH_MID, PH_Y + Math.cos(a) * 3.4, Math.sin(a) * 3.4)]); P.push(k(new THREE.TubeGeometry(c, 8, 0.07, 5), 1)); }
    P.push(k(at(X(new THREE.CylinderGeometry(0.85, 0.85, 0.7, 14)), 10.5, PH_Y, 0), 3));
    // the head: an icosahedron, a little drawn out along the body, its faces black and its edges ribbed in steel
    { const r = 3.0, sx = 1.22, cx = 14.6;
      const ico = new THREE.IcosahedronGeometry(r, 0); ico.scale(sx, 1, 1); P.push(k(at(ico, cx, PH_Y, 0), 3));
      const pos = new THREE.IcosahedronGeometry(r, 0).attributes.position, verts = [];
      for (let i = 0; i < pos.count; i++) { const v = new V3().fromBufferAttribute(pos, i); v.x *= sx; if (!verts.some((w) => w.distanceTo(v) < 1e-3)) verts.push(v); }
      const edge = r * 1.05146 * 1.0;   // an icosahedron's edge, for its circumradius
      for (let i = 0; i < verts.length; i++) for (let j = i + 1; j < verts.length; j++) {
        const a = verts[i], b = verts[j], d = a.clone().setX(a.x / sx).distanceTo(b.clone().setX(b.x / sx)); if (Math.abs(d - edge) > 0.2) continue;
        const A = a.clone().add(new V3(cx - PH_MID, PH_Y, 0)), B = b.clone().add(new V3(cx - PH_MID, PH_Y, 0)), m = A.clone().add(B).multiplyScalar(0.5), L = A.distanceTo(B);
        const g = new THREE.CylinderGeometry(0.11, 0.11, L, 6); g.lookAt ? 0 : 0; const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize()); g.applyQuaternion(q); g.translate(m.x, m.y, m.z); P.push(k(g, 1));
      }
      for (const v of verts) { const g = new THREE.SphereGeometry(0.13, 8, 6); g.translate(v.x + cx - PH_MID, v.y + PH_Y, v.z); LIGHTS.push(k(g, 5)); }
    }
    return { body: mergeGeometries(P), lights: mergeGeometries(LIGHTS) };
  })();
  // a leg: three segments, each built along +Z at its length (a tapered strut with a joint drum at its root)
  const PL = [6.0, 7.0, 1.6];
  const segGeo = (L, r0, r1) => { const p = []; { const g = new THREE.CylinderGeometry(r1, r0, L, 8); g.rotateX(Math.PI / 2); g.translate(0, 0, L / 2); p.push(kindGeom(g, 3)); }
    { const g = new THREE.SphereGeometry(r0 * 1.5, 10, 8); p.push(kindGeom(g, 1)); } { const g = new THREE.BoxGeometry(r0 * 0.5, r0 * 2.2, L * 0.7); g.translate(0, r0 * 1.1, L * 0.4); p.push(kindGeom(g, 3)); } return mergeGeometries(p); };
  const PSEG = [segGeo(PL[0], 0.32, 0.22), segGeo(PL[1], 0.24, 0.14), (() => { const g = new THREE.ConeGeometry(0.16, PL[2], 8); g.rotateX(Math.PI / 2); g.translate(0, 0, PL[2] / 2); return kindGeom(g, 1); })()];
  // where each leg comes out of the baseplate, and where its foot rests on the wall (body space)
  const PHIP = [], PREST = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; PHIP.push(new V3(-0.4 - PH_MID, PH_Y + Math.cos(a) * 1.45, Math.sin(a) * 1.45)); }
  // the feet: in a ring round the baseplate on the wall, wider along the wall than up it (to keep off the walkways above and below)
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; PREST.push(new V3(-PH_MID - 0.6, PH_Y + Math.sin(a) * 4.6, Math.cos(a) * 8.6)); }
  const PGROUP = [0, 2, 4];   // these step together, then the others
  const phages = [];
  // where they are: [angle, which turn's band, heading (+1 along the turn, -1 back), how far either way they range]. Each in a band of
  // its own, and none in the band you wake in (two and four turns down, three up: you see them over the rail, and up the shaft)
  const PH_AT = [[-0.5, -2, 1, 0.55], [Math.PI + 0.35, -4, -1, 0.5], [0.55, 3, -1, 0.5]];
  function makePhage(i) {
    const [da, turn, dir, range] = PH_AT[i];
    const g = new THREE.Group(); g.add(new THREE.Mesh(PHAGE.body, metalMat)); const lights = new THREE.Mesh(PHAGE.lights, metalMat); g.add(lights); scene.add(g);
    const legs = []; for (let j = 0; j < 6; j++) { const segs = PSEG.map((geo) => { const m = new THREE.Mesh(geo, metalMat); scene.add(m); return m; }); legs.push({ segs, foot: new V3(), from: new V3(), to: new V3(), st: -1, dur: 1.6 }); }
    const a0 = (((EMPTY.a + da) % TAU) + TAU) % TAU;
    const ph = { i, g, legs, a0, a: a0, turn: turn + youBand(), dir, range, yaw: rnd(0, TAU), pause: 0, frame: new THREE.Matrix4(), pos: new V3(), up: new V3(), fwd: new V3(), side: new V3(), snd: null, t: Math.random() * 10, speed: 0.32 };
    placePhage(ph, 0); for (let j = 0; j < 6; j++) ph.legs[j].foot.copy(phHome(ph, j));
    phages.push(ph); return ph;
  }
  // the band between this turn of the walkway and the next, at angle a: its middle
  const bandY = (a, turn) => deckY(a + turn * TAU) + 6.6;
  // which band you are in (counted as the bands are, at your angle)
  function youBand() { const a = angOf(P.pos.x, P.pos.z); return Math.floor((P.pos.y - deckY(a)) / PITCH); }
  function placePhage(ph, t) {
    const a = ph.a, n = new V3(-Math.cos(a), 0, -Math.sin(a)), tan = new V3(-Math.sin(a), 0, Math.cos(a)), upw = new V3(0, 1, 0);
    // its axis straight out of the wall toward the middle of the tower; across it, up and along the wall, turned slowly about the axis
    const c = Math.cos(ph.yaw), sn = Math.sin(ph.yaw), yy = upw.clone().multiplyScalar(c).addScaledVector(tan, sn), zz = new V3().crossVectors(n, yy);
    ph.fwd.copy(tan); ph.up.copy(n); ph.side.copy(zz);
    const breathe = Math.sin(t * 0.4 + ph.i) * 0.12;
    // the baseplate against the pods: the axis meets the wall at the band's middle
    ph.pos.set(Math.cos(a) * R_WALLF, bandY(a, ph.turn), Math.sin(a) * R_WALLF).addScaledVector(n, PH_MID + 0.75 + breathe).addScaledVector(yy, -PH_Y);
    ph.frame.makeBasis(n, yy, zz).setPosition(ph.pos);
    ph.g.matrixAutoUpdate = false; ph.g.matrix.copy(ph.frame); ph.g.matrixWorldNeedsUpdate = true;
  }
  function phHome(ph, j, lead) {
    const p = PREST[j].clone().applyMatrix4(ph.frame); if (lead) p.addScaledVector(ph.fwd, lead);
    const a = angOf(p.x, p.z); return new V3(Math.cos(a) * R_WALLF, p.y, Math.sin(a) * R_WALLF);
  }
  const _a = new V3(), _b = new V3(), _c = new V3();
  function placeSeg(mesh, from, to, up) { _z.subVectors(to, from).normalize(); _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); _mm.makeBasis(_x, _y, _z); mesh.quaternion.setFromRotationMatrix(_mm); mesh.position.copy(from); }
  function phLeg(ph, j) {
    const L = ph.legs[j], hip = _a.copy(PHIP[j]).applyMatrix4(ph.frame);
    const wallN = new V3(-L.foot.x, 0, -L.foot.z).normalize();   // out of the wall, at the foot
    const ankle = _b.copy(L.foot).addScaledVector(wallN, PL[2]);  // the claw goes straight into the wall
    const d0 = ankle.clone().sub(hip); let d = d0.length(); const dn = d0.divideScalar(Math.max(d, 1e-4)); d = clamp(d, Math.abs(PL[0] - PL[1]) + 0.1, (PL[0] + PL[1]) * 0.995);
    const xk = (PL[0] * PL[0] - PL[1] * PL[1] + d * d) / (2 * d), hk = Math.sqrt(Math.max(0, PL[0] * PL[0] - xk * xk));
    // the knee: away from the wall, and a little out to the leg's own side
    const pole = ph.up.clone().multiplyScalar(1).addScaledVector(hip.clone().sub(ph.pos).normalize(), 0.4); pole.addScaledVector(dn, -pole.dot(dn)).normalize();
    const knee = _c.copy(hip).addScaledVector(dn, xk).addScaledVector(pole, hk), ank = hip.clone().addScaledVector(dn, d);
    placeSeg(L.segs[0], hip, knee, ph.up); placeSeg(L.segs[1], knee, ank, ph.up); placeSeg(L.segs[2], ank, L.foot, ph.up);
  }
  function phageTick(ph, dt, t) {
    ph.t += dt;
    // creep sideways along the wall; at the end of its range it stops a while, then goes back. All the time it turns slowly about its axis
    const off = wrapPi(ph.a - ph.a0);
    if (ph.pause <= 0 && off * ph.dir > ph.range) { ph.dir = -ph.dir; ph.pause = rnd(5, 9); }
    let v = 0;
    if (ph.pause > 0) ph.pause -= dt;
    else v = ph.dir * ph.speed * (0.75 + 0.25 * Math.sin(ph.t * 0.7));
    ph.yaw += dt * 0.025 * ph.dir;
    ph.a += v * dt / R_WALLF;
    placePhage(ph, t);
    // the legs: a foot that has fallen behind lifts off, swings, and is set down, three at a time
    const moving = ph.legs.map((l) => l.st >= 0); const aMoving = PGROUP.some((j) => moving[j]), bMoving = [1, 3, 5].some((j) => moving[j]);
    for (let j = 0; j < 6; j++) {
      const L = ph.legs[j];
      if (L.st >= 0) {
        L.st += dt / L.dur; const kk = Math.min(1, L.st), e = ease(kk);
        L.foot.copy(L.from).lerp(L.to, e).addScaledVector(new V3(-L.from.x, 0, -L.from.z).normalize(), Math.sin(kk * Math.PI) * 1.4);
        if (kk >= 1) { L.st = -1; L.foot.copy(L.to); SND.thud(L.foot); }
      } else {
        const h = phHome(ph, j), inA = PGROUP.includes(j);
        if (L.foot.distanceTo(h) > 8) L.foot.copy(h);
        else if (L.foot.distanceTo(h) > 2.0 && (inA ? !bMoving : !aMoving)) { L.st = 0; L.dur = rnd(1.4, 1.9); L.from.copy(L.foot); L.to.copy(phHome(ph, j, Math.sign(v || ph.dir) * 1.6)); }
      }
      phLeg(ph, j);
    }
    if (!ph.snd && ac()) ph.snd = loopSound('servo');
    if (ph.snd) ph.snd.set(ph.pos, 0.09, 0.32);
  }
  // a shot at one: where it strikes it, if it does (spheres along the head, the tail and the baseplate)
  function phageHit(o, d) {
    let best = Infinity;
    for (const ph of phages) {
      for (const [x, r] of [[14.6, 3.3], [10.2, 1.9], [8.0, 1.0], [5.5, 1.0], [3.0, 1.0], [0.4, 1.8]]) {
        const c = new V3(x - PH_MID, PH_Y, 0).applyMatrix4(ph.frame), t = raySphere(o, d, c, r); if (t >= 0 && t < best) best = t;
      }
    }
    return best;
  }

  /* ================= the lift, and the drones ================= */
  // the call panel on the doors' right in the bundle of cables, on every platform; the lamp over its button shows a call
  const btnAt = (k) => new V3(4.63, k * PITCH + 1.18, 0.92);
  const LAMP = new THREE.Mesh(kindGeom(new THREE.BoxGeometry(0.03, 0.045, 0.045), 2), metalMat); LAMP.visible = false; scene.add(LAMP);
  // A drone: a flat armoured hull with a domed spine, a ball turret under its nose (the red eye, two small side sensors, twin barrels
  // under it), four braced arms out to ducted rotors (motor, cooling fins, two rims on posts, spokes), skids, a power pack behind, an
  // antenna with the strobe on it, and pilot lights on the ducts. Built at the old size and scaled up by DSC.
  const DSC = 1.3;
  const DRONE = (() => {
    const p = [], eye = [], rot = [];
    const add = (g, kk, list) => (list || p).push(kindGeom(g, kk));
    const bx = (sx, sy, sz, x, y, z, kk, rx, ry, rz, list) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.rotateX(rx || 0); g.rotateY(ry || 0); g.rotateZ(rz || 0); g.translate(x, y, z); add(g, kk, list); };
    const cy = (r0, r1, h, x, y, z, kk, seg, rx, list) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg || 12); g.rotateX(rx || 0); g.translate(x, y, z); add(g, kk, list); };
    const sp = (sx, sy, sz, x, y, z, kk, list, seg) => { const g = new THREE.SphereGeometry(1, seg || 16, 10); g.scale(sx, sy, sz); g.translate(x, y, z); add(g, kk, list); };
    const tor = (R, r, x, y, z, kk, flat) => { const g = new THREE.TorusGeometry(R, r, 6, 36); if (flat) g.rotateX(Math.PI / 2); g.translate(x, y, z); add(g, kk); };
    // the hull, its spine, bevelled plates down the sides with a dark seam under each, seams across the top
    bx(0.38, 0.13, 0.56, 0, 0, 0, 1);
    sp(0.17, 0.075, 0.25, 0, 0.065, 0.03, 1, null, 20);
    for (const s of [-1, 1]) { bx(0.05, 0.11, 0.5, s * 0.205, 0.005, 0, 1, 0, 0, s * -0.32); bx(0.012, 0.02, 0.46, s * 0.232, -0.045, 0, 3); }
    for (const z of [-0.2, 0.2]) bx(0.385, 0.005, 0.01, 0, 0.066, z, 3);
    // vents along the spine
    for (let i = 0; i < 5; i++) { const z = 0.13 - i * 0.045, y = 0.065 + 0.075 * Math.sqrt(Math.max(0, 1 - ((z - 0.03) / 0.25) ** 2)); bx(0.13, 0.012, 0.016, 0, y, z, 3); }
    // the power pack behind, two exhausts out of it
    bx(0.22, 0.09, 0.12, 0, 0.0, 0.32, 3); bx(0.24, 0.02, 0.13, 0, 0.055, 0.32, 1);
    for (const s of [-1, 1]) cy(0.026, 0.032, 0.06, s * 0.06, 0.0, 0.405, 3, 10, Math.PI / 2);
    // the belly, the skids and their legs
    bx(0.24, 0.05, 0.3, 0, -0.09, 0.04, 3);
    for (const s of [-1, 1]) { bx(0.018, 0.018, 0.44, s * 0.13, -0.2, 0.0, 1); for (const z of [-0.14, 0.14]) bx(0.014, 0.1, 0.014, s * 0.12, -0.15, z, 1, 0, 0, s * -0.2); }
    // the nose: a sloped plate, and under it the turret with the eye, a collar round it, two small sensors beside it
    bx(0.3, 0.05, 0.14, 0, 0.025, -0.3, 1, 0.3);
    sp(0.095, 0.085, 0.095, 0, -0.06, -0.3, 1);
    tor(0.05, 0.011, 0, -0.06, -0.383, 3);
    sp(0.04, 0.04, 0.04, 0, -0.06, -0.38, 6, eye, 12);
    for (const s of [-1, 1]) sp(0.014, 0.014, 0.014, s * 0.065, -0.02, -0.37, 6, eye, 8);
    // the gun: a mount, twin barrels in shrouds, a muzzle on each
    bx(0.14, 0.04, 0.12, 0, -0.125, -0.26, 3);
    for (const s of [-1, 1]) { cy(0.014, 0.014, 0.27, s * 0.045, -0.145, -0.39, 3, 8, Math.PI / 2); cy(0.03, 0.03, 0.09, s * 0.045, -0.145, -0.29, 1, 10, Math.PI / 2); cy(0.021, 0.021, 0.025, s * 0.045, -0.145, -0.52, 1, 8, Math.PI / 2); }
    // the antenna
    cy(0.005, 0.006, 0.2, -0.1, 0.17, 0.16, 3, 6); cy(0.014, 0.014, 0.015, -0.1, 0.07, 0.16, 1, 8);
    // the arms out to the rotors: an arm, a brace under it, a fairing where it joins; at its end the motor (housing, cap, fins) in its duct
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const bxp = x * 0.15, bzp = z * 0.2, mx = x * 0.42, mz = z * 0.42, dx = mx - bxp, dz = mz - bzp, L = Math.hypot(dx, dz), ay = Math.atan2(dx, dz);
      bx(0.055, 0.045, L, (bxp + mx) / 2, 0.0, (bzp + mz) / 2, 1, 0, ay);
      bx(0.02, 0.02, L * 0.8, (bxp + mx) / 2, -0.045, (bzp + mz) / 2, 3, 0, ay);
      sp(0.055, 0.045, 0.055, bxp, 0.0, bzp, 1);
      cy(0.055, 0.065, 0.09, mx, 0.02, mz, 3, 14); cy(0.04, 0.056, 0.03, mx, 0.08, mz, 1, 14);
      for (let f = 0; f < 8; f++) { const fa = f / 8 * TAU; bx(0.03, 0.07, 0.01, mx + Math.cos(fa) * 0.066, 0.02, mz + Math.sin(fa) * 0.066, 1, 0, -fa); }
      tor(0.265, 0.013, mx, 0.105, mz, 1, true); tor(0.265, 0.011, mx, 0.03, mz, 1, true);
      for (let f = 0; f < 10; f++) { const fa = f / 10 * TAU; bx(0.012, 0.075, 0.012, mx + Math.cos(fa) * 0.265, 0.067, mz + Math.sin(fa) * 0.265, 1); }
      for (let f = 0; f < 3; f++) { const fa = f / 3 * TAU + 0.5; bx(0.01, 0.012, 0.2, mx + Math.cos(fa) * 0.16, 0.03, mz + Math.sin(fa) * 0.16, 1, 0, Math.atan2(Math.cos(fa), Math.sin(fa))); }
      { const ox = x * 0.7071, oz = z * 0.7071; sp(0.011, 0.011, 0.011, mx + ox * 0.28, 0.067, mz + oz * 0.28, 5, null, 8); }   // pilot light on the duct
    }
    // a rotor: a hub and two twisted blades
    cy(0.026, 0.026, 0.03, 0, 0, 0, 1, 10, 0, rot);
    for (const s of [-1, 1]) bx(0.22, 0.005, 0.042, s * 0.125, 0, 0, 3, s * 0.18, 0, 0, rot);
    const out = { body: mergeGeometries(p), eye: mergeGeometries(eye), rotor: mergeGeometries(rot) };
    for (const k in out) out[k].scale(DSC, DSC, DSC);
    return out;
  })();
  const discMat = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const drones = [], bolts = [];
  // cine: true when they come in during the close-up (js below, CINE): each then comes down the shaft on a path of its own (d.arr)
  const DRONE_DISC = new THREE.CircleGeometry(0.245 * DSC, 28), DRONE_STROBE = kindGeom(new THREE.BoxGeometry(0.025, 0.02, 0.025), 2);   // (the same for all of them)
  function makeDrone(k, slot, n, cine) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(DRONE.body, metalMat)); const eye = new THREE.Mesh(DRONE.eye, metalMat); g.add(eye);
    const rotors = []; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const r = new THREE.Mesh(DRONE.rotor, metalMat); r.position.set(x * 0.42 * DSC, 0.067 * DSC, z * 0.42 * DSC); r.rotation.y = rnd(0, TAU); g.add(r); rotors.push(r);
      const d = new THREE.Mesh(DRONE_DISC, discMat); d.rotation.x = -Math.PI / 2; d.position.copy(r.position); g.add(d); }
    const halo = glow(0xff2a10, 0.6 * DSC); halo.position.set(0, -0.06 * DSC, -0.41 * DSC); halo.material.opacity = 0.6; g.add(halo);
    const strobe = new THREE.Mesh(DRONE_STROBE, metalMat); strobe.position.set(-0.1 * DSC, 0.28 * DSC, 0.16 * DSC); g.add(strobe);
    const ang0 = slot / n * TAU + rnd(-0.3, 0.3), r0 = rnd(9, 20), y0 = P.pos.y + rnd(38, 56);
    g.position.set(Math.cos(ang0) * r0, y0, Math.sin(ang0) * r0); g.rotation.order = 'YXZ'; scene.add(g);
    const d = { g, eye, halo, strobe, rotors, hp: 3, slot, n, phase: rnd(0, TAU), vel: new V3(0, -12, 0), fire: rnd(2.2, 4.0), charge: -1, dead: -1, spin: rnd(-6, 6), snd: null, rad: rnd(7, 10.5), hgt: rnd(2.2, 4.8), arr: null };
    if (cine) {
      // its way in: from high up the shaft, spiralling down round the cables, slowing, to its place round you
      const hero = slot === 0;
      d.arr = { t: 0, s: hero ? 0.2 : 0.35 + slot * 0.2 + rnd(0, 0.15), D: hero ? 5.0 : rnd(4.4, 5.4), spin: (hero ? 0.7 : rnd(1.0, 2.2)) * (Math.random() < 0.5 ? -1 : 1), rS: hero ? 14 : rnd(10, 24), yS: rnd(46, 62) };
      g.position.y = P.pos.y + d.arr.yS;
    }
    drones.push(d); return d;
  }
  const HOOK = { deep: null };   // (js/towerdeep.js: the lift, and what is under the tower, sets HOOK.deep)
  function callLift(k) {
    if (S.lift) return; S.lift = { k, t: 0, spawned: false }; S.wave++; SND.call();
    LAMP.position.copy(btnAt(k)).add(new V3(0.0, 0.0, 0.0)); LAMP.visible = true;
  }
  const _tmp = new V3();
  // where a drone wants to be: round you, a few metres up, circling slowly; never in the cables or the wall
  function slotWant(d, t) {
    const a = d.slot / d.n * TAU + t * 0.22 + Math.sin(t * 0.5 + d.phase) * 0.4, me = chest();
    const want = new V3(me.x + Math.cos(a) * d.rad, me.y + d.hgt + Math.sin(t * 0.9 + d.phase) * 0.8, me.z + Math.sin(a) * d.rad);
    const wr = Math.hypot(want.x, want.z); if (wr < 6.2) want.multiplyScalar(6.2 / Math.max(wr, 0.01)).setY(me.y + d.hgt); if (wr > 32) { want.x *= 32 / wr; want.z *= 32 / wr; }
    return want;
  }
  const lerpAng = (a, b, k) => a + wrapPi(b - a) * k;
  function arriveTick(d, dt, t) {
    const A = d.arr; A.t += dt;
    const u = clamp((A.t - A.s) / A.D, 0, 1), e = 1 - Math.pow(1 - u, 3);
    const w = slotWant(d, t), rE = Math.max(6.2, Math.hypot(w.x, w.z)), aE = Math.atan2(w.z, w.x);
    const a = aE - A.spin * (1 - e), r = lerp(A.rS, rE, ease(u)), y = lerp(P.pos.y + 1.25 + A.yS, w.y, e);
    const p = new V3(Math.cos(a) * r, y, Math.sin(a) * r);
    d.vel.copy(p).sub(d.g.position).divideScalar(Math.max(dt, 1e-3)); d.g.position.copy(p);
    // nose along the way it goes round, tipped down while it falls; turning to you as it comes in
    const look = chest().sub(p), faceYaw = Math.atan2(-look.x, -look.z), moveYaw = Math.atan2(Math.sin(a) * Math.sign(A.spin), -Math.cos(a) * Math.sign(A.spin));
    d.g.rotation.y = lerpAng(moveYaw, faceYaw, ease((u - 0.55) / 0.45)); d.g.rotation.x = -0.32 * (1 - e); d.g.rotation.z = Math.sin(t * 1.7 + d.phase) * 0.06 * (1 - e);
    for (const rr of d.rotors) rr.rotation.y += dt * 80;
    d.strobe.visible = ((t + d.phase) % 1.1) < 0.08;
    if (u >= 1) { d.arr = null; d.vel.set(0, 0, 0); d.fire = 1.5 + d.slot * 0.7 + rnd(0, 1); }   // (they open fire one after another, not all at once)
    if (!d.snd && ac()) d.snd = loopSound('drone');
    if (d.snd) d.snd.set(d.g.position, 0.13, 1 + Math.min(1.5, d.vel.length() * 0.015));
  }
  function droneTick(d, dt, t) {
    if (d.dead >= 0) {
      d.dead += dt; d.vel.y -= 9.8 * dt; d.g.position.addScaledVector(d.vel, dt); d.g.rotation.y += d.spin * dt; d.g.rotation.x += d.spin * 0.3 * dt;
      if (Math.random() < dt * 20) sparks(d.g.position, 2, 2, null);
      if (d.dead > 6) { scene.remove(d.g); d.gone = true; }
      return;
    }
    if (d.arr) { arriveTick(d, dt, t); return; }
    const me = chest(), want = slotWant(d, t);
    _tmp.subVectors(want, d.g.position); const acc = _tmp.multiplyScalar(2.2).addScaledVector(d.vel, -1.6);
    d.vel.addScaledVector(acc, dt); if (d.vel.length() > 13) d.vel.setLength(13);
    d.g.position.addScaledVector(d.vel, dt);
    // keep out of the cables
    { const r = Math.hypot(d.g.position.x, d.g.position.z); if (r < 5.4) { d.g.position.x *= 5.4 / r; d.g.position.z *= 5.4 / r; } }
    // face you, leaning into the way it moves
    const look = me.clone().sub(d.g.position); d.g.rotation.order = 'YXZ'; d.g.rotation.y = Math.atan2(-look.x, -look.z);
    d.g.rotation.x = clamp(-d.vel.dot(new V3(-Math.sin(d.g.rotation.y), 0, -Math.cos(d.g.rotation.y))) * 0.04, -0.4, 0.4); d.g.rotation.z = clamp(d.vel.dot(new V3(Math.cos(d.g.rotation.y), 0, -Math.sin(d.g.rotation.y))) * 0.04, -0.4, 0.4);
    for (const r of d.rotors) r.rotation.y += dt * 80;
    d.strobe.visible = ((t + d.phase) % 1.1) < 0.08;
    // fire: its eye charges, then a bolt
    const near = d.g.position.distanceTo(me) < 30 && S.dead < 0;
    if (d.charge < 0) { d.fire -= dt; if (d.fire <= 0 && near && drones.filter((o) => o.charge >= 0).length < 2) { d.charge = 0; SND.charge(d.g.position); } }
    else {
      d.charge += dt; d.halo.scale.setScalar((0.6 + d.charge * 2.4) * DSC); d.halo.material.opacity = 0.6 + d.charge;
      if (d.charge >= 0.45) {
        d.charge = -1; d.fire = rnd(3.0, 5.0); d.halo.scale.setScalar(0.6 * DSC); d.halo.material.opacity = 0.6;
        const from = d.g.localToWorld(new V3(0, -0.145 * DSC, -0.55 * DSC)), aimAt = me.clone().addScaledVector(P.vel, 0.25 + Math.random() * 0.2);
        const v = aimAt.sub(from).normalize(); v.x += rnd(-0.06, 0.06); v.y += rnd(-0.06, 0.06); v.z += rnd(-0.06, 0.06); v.normalize().multiplyScalar(19);
        shootBolt(from, v); SND.zap(from);
      }
    }
    if (!d.snd && ac()) d.snd = loopSound('drone');
    if (d.snd) d.snd.set(d.g.position, 0.11, 1 + d.vel.length() * 0.01);
  }
  const boltGeo = (() => { const g = new THREE.CylinderGeometry(0.025, 0.012, 0.9, 6); g.rotateX(Math.PI / 2); return g; })();
  const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.9, 0.35), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  function shootBolt(p, v) {
    const m = new THREE.Mesh(boltGeo, boltMat); m.position.copy(p); m.lookAt(p.clone().add(v)); scene.add(m);
    const h = glow(0xff4a20, 0.7); m.add(h); h.position.z = 0.4;
    bolts.push({ m, v, life: 3, whizz: false });
  }
  function boltTick(b, dt) {
    if (window.SCF_BALLGUN && window.SCF_BALLGUN.drink(b.m.position)) { scene.remove(b.m); b.gone = true; return; }   // into the ball launcher's funnel
    const p0 = b.m.position.clone(); b.m.position.addScaledVector(b.v, dt); b.life -= dt;
    // hit you: the closest it came on this step, to your chest
    const me = chest(), seg = b.m.position.clone().sub(p0), tt = clamp(me.clone().sub(p0).dot(seg) / Math.max(seg.lengthSq(), 1e-6), 0, 1), cp = p0.clone().addScaledVector(seg, tt);
    const dd = cp.distanceTo(me);
    if (dd < 0.5 && S.dead < 0) { damage(5, p0); b.life = 0; sparks(cp, 8, 3, null); }
    else if (dd < 2 && !b.whizz) { b.whizz = true; SND.whizz(cp); }
    const r = Math.hypot(b.m.position.x, b.m.position.z);
    if (r > 37.5 || r < 4.5) { sparks(b.m.position, 10, 3.5, null); b.life = 0; SND.ricochet(b.m.position); }
    if (b.life <= 0) { scene.remove(b.m); b.gone = true; }
  }
  function hurtDrone(d, p) {
    d.hp -= (window.SCF_DMG ? SCF_DMG(GUN_DMG, d.hp) : GUN_DMG); sparks(p, 14, 4, null); SND.ping(p, false);   // (Admin settings: Damage)
    if (d.hp <= 0) { d.dead = 0; d.eye.visible = false; d.halo.visible = false; d.strobe.visible = false; d.vel.multiplyScalar(0.3).add(new V3(rnd(-2, 2), 2, rnd(-2, 2))); sparks(d.g.position, 50, 6, null); SND.boom(d.g.position, false); if (d.snd) { d.snd.stop(); d.snd = null; } }
  }

  /* ================= the close-up: the drones come down into the tower ================= */
  // After the call, the view is taken from you for a few seconds (you cannot move, look, fire or be hurt):
  //  always through your own eyes (the camera never leaves your head; your head is turned for you):
  //  1. you look up the shaft: their red eyes far up in the dark, coming down, spiralling round the cables
  //  2. the first of them comes down close in front of you, slowing; you follow it and stare (the view narrows on it)
  //  3. you take them all in as they settle round you. Then it is yours again, looking where you were looking.
  const CINE = { on: false, t: 0, D: 7.0, hero: null, list: null, fov0: camera.fov, look: new V3(), cut: false };
  const BARS = [0, 1].map((i) => { const b = document.createElement('div'); b.style.cssText = 'position:fixed;left:0;right:0;' + (i ? 'bottom' : 'top') + ':0;height:0;background:#000;pointer-events:none;z-index:4;transition:height .6s ease'; document.body.appendChild(b); return b; });
  const bars = (on) => { for (const b of BARS) b.style.height = on ? '7vh' : '0'; };
  function startCine(k) {
    const n = Math.min(3 + S.wave, 6), list = []; for (let i = 0; i < n; i++) list.push(makeDrone(k, i, n, true));   // (more each call, up to six)
    Object.assign(CINE, { on: true, t: 0, hero: list[0], list, fov0: camera.fov, cut: false });
    list[0].rad = 3.6; list[0].hgt = 1.4;   // the first one comes in close in front of you
    CINE.D = Math.max(7.0, Math.max(...list.map((d) => d.arr.s + d.arr.D)) - 1.2);   // (a bigger wave takes a little longer to come in)
    CINE.look.copy(camera.position).add(camera.getWorldDirection(new V3()).multiplyScalar(5));
    P.vel.set(0, 0, 0); bars(true);   // (thin black bars top and bottom: it still is your own view)
    XH.style.display = 'none'; AMMO.style.display = 'none'; prompt(null);
    tone(null, 0.35, 1.2, 'sine', 55, 38, 2.6); burst(null, 0.25, 1.4, 2.4, 'lowpass', 400, 0.7, 0, 0.9);   // a low swell, the shaft filling with them
  }
  function endCine() {
    if (!CINE.on) return; CINE.on = false; bars(false);
    if (S.has) { XH.style.display = 'block'; AMMO.style.display = 'block'; }
    camera.fov = CINE.fov0; camera.updateProjectionMatrix();
  }
  // always through your own eyes: the camera stays in your head; only where you look (and how hard you stare: the field of view) is taken
  function cineTick(dt) {
    const C = CINE; C.t += dt; const t = C.t;
    const eye = new V3(P.pos.x, P.pos.y + 1.62, P.pos.z), H = C.hero.g.position;
    const live = C.list.filter((d) => d.dead < 0 && !d.gone), cen = new V3(); for (const d of live) cen.add(d.g.position); if (live.length) cen.divideScalar(live.length); else cen.copy(H);
    let tgt, fov = C.fov0, rate = 2.5;
    if (t < 3.0) {
      // 1. your head goes back: up the shaft, at their eyes coming down out of the dark
      tgt = cen; fov = lerp(C.fov0, 56, ease(t / 1.5)); rate = 1.2 + 1.5 * ease(t / 1.2);
    } else if (t < 5.4) {
      // 2. the first of them comes down close in front of you: you follow it, staring (the view narrows on it)
      if (!C.cut) { C.cut = true; SND.whizz(H); }
      tgt = H; fov = lerp(56, 34, ease((t - 3.0) / 1.2)); rate = 4.0;
    } else {
      // 3. you take them all in, as they settle round you
      const near = live.filter((d) => d.g.position.y < eye.y + 7); tgt = H.clone(); if (near.length) { const c = new V3(); for (const d of near) c.add(d.g.position); tgt.lerp(c.divideScalar(near.length), 0.6); }
      tgt.y = Math.min(tgt.y, eye.y + 0.45 * eye.distanceTo(tgt));   // (not staring straight up when it is yours again)
      fov = lerp(34, C.fov0, ease((t - 5.4) / (C.D - 5.4))); rate = 2.2;
    }
    C.look.lerp(tgt, Math.min(1, dt * rate));
    const dir = C.look.clone().sub(eye), yaw = Math.atan2(-dir.x, -dir.z), pitch = clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -1.4, 1.4);
    P.yaw = yaw; P.pitch = pitch; P.vel.set(0, 0, 0);   // (so when it ends you are looking where you were looking)
    camera.position.copy(eye); camera.position.y += Math.sin(t * 1.9) * 0.008;   // breathing
    camera.rotation.set(pitch, yaw, Math.sin(t * 0.8) * 0.006);
    camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (t >= C.D) endCine();
  }

  /* ================= firing ================= */
  const raySphere = (o, dir, c, r) => { const oc = o.clone().sub(c), b = oc.dot(dir), cc = oc.lengthSq() - r * r, h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : (-b + Math.sqrt(h) > 0 ? 0 : -1); };
  function rayCyl(o, d, R, inside) { const a = d.x * d.x + d.z * d.z, b = 2 * (o.x * d.x + o.z * d.z), c = o.x * o.x + o.z * o.z - R * R, h = b * b - 4 * a * c; if (h < 0 || a < 1e-9) return Infinity; const s = Math.sqrt(h); const t = inside ? (-b + s) / (2 * a) : (-b - s) / (2 * a); return t > 0 ? t : Infinity; }
  function fire() {
    if (S.has && S.cool > 0 && S.cool < 0.09 && S.reload < 0 && S.dead < 0) { S.queued = true; return; }   // (a click just before it is ready is kept, not lost)
    if (!S.has || S.reload >= 0 || S.cool > 0 || S.dead >= 0 || S.draw >= 0) return;
    S.queued = false;
    S.cool = FIRE_GAP; S.slide = 1; S.shake = Math.max(S.shake, 0.14); S.bloom = Math.min(2.4, S.bloom + 0.75); showAmmo(); SND.shot();
    // the kick: the gun back and up on its springs, a little to one side; the view snaps up and climbs a little, and comes back
    const adsK = 1 - 0.45 * S.ads; KZ.hit(0.85 * adsK); KP.hit(3.6 * adsK); KY.hit(rnd(-0.6, 0.6)); KR.hit(rnd(-1.3, 1.3) * adsK);
    CP.hit(0.9 * rnd(0.9, 1.1)); CR.hit(rnd(-0.3, 0.3)); S.recP += 2.0 * DEG * 0.3 * AUTO_KICK * rnd(0.85, 1.15); S.recY += rnd(-0.55, 0.55) * DEG * 0.4 * AUTO_KICK; S.fovKick = Math.min(2.4, S.fovKick + 0.9);
    VM.flash.visible = true; VM.flash.material.rotation = Math.random() * TAU; VM.flash.scale.setScalar(0.06 + Math.random() * 0.03); S.flashT = 0.04; S.flashF = 2;
    U.uMuz.value.set(camera.position.x, camera.position.y, camera.position.z, 9);
    ejectShell();
    // the shot: straight down the middle of the view
    const o = camera.getWorldPosition(new V3()), d = camera.getWorldDirection(new V3());
    { // spread: where the round goes inside the crosshair's circle (tight down the sights)
      const sp = spread() * DEG, ang = Math.random() * TAU, r = Math.sqrt(Math.random()) * sp, up = camera.up.clone().applyQuaternion(camera.quaternion), rt = new V3().crossVectors(d, up).normalize(); up.crossVectors(rt, d);
      d.addScaledVector(rt, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r).normalize(); }
    if (HOOK.deep && HOOK.deep.on) { const h = HOOK.deep.shot(o, d); if (h) marker(h); return; }   // (down there, what you hit is the deep's)
    let best = Math.min(rayCyl(o, d, 37.6, true), rayCyl(o, d, 4.45, false), phageHit(o, d), 160), hit = null;
    for (const dr of drones) if (dr.dead < 0) { const t = raySphere(o, d, dr.g.position, 0.5 * DSC); if (t >= 0 && t < best) { best = t; hit = { dr }; } }
    const p = o.clone().addScaledVector(d, best);
    if (hit && hit.dr) { const kill = hit.dr.hp <= (window.SCF_DMG ? SCF_DMG(GUN_DMG, hit.dr.hp) : GUN_DMG); hurtDrone(hit.dr, p); marker(kill ? 'kill' : 'hit'); }
    else if (best < 159) { sparks(p, 7, 3, null); SND.ricochet(p); }
  }
  function startReload() { return; S.queued = false; if (!S.has || S.reload >= 0 || S.mag === MAG || S.dead >= 0) return; S.reload = 0; S.reloadEmpty = S.mag === 0; showAmmo(); }
  function ejectShell() {
    if (!VM.ready) return;
    const m = new THREE.Mesh(shellGeo, shellMat); VM.cam.add(m);
    const port = VM.P.group.localToWorld(new V3(0.012, 0.012, -0.13)); VM.cam.worldToLocal(port); m.position.copy(port);
    VM.shells.push({ m, v: new V3(rnd(0.9, 1.3), rnd(1.1, 1.6), rnd(-0.1, 0.25)), w: new V3(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)), t: 0 });
  }

  /* ================= being hurt ================= */
  function damage(n, from) {
    if (S.dead >= 0 || CINE.on || (HOOK.deep && HOOK.deep.locked())) return;
    if (window.SCF_INFHP && window.SCF_INFHP()) return;   // Admin settings: Unlimited health
    if (window.SCF_WATCH && window.SCF_WATCH.inv()) return;   // rewinding (the pocket watch): nothing touches you
    if (window.SCF_STORY && window.SCF_STORY()) n = shepherdFight() ? 5 : 1;   // Story difficulty: the Black Tower and The Deep take 1 a hit, the Shepherd fight 5 (user 2026-12-16)
    S.hp -= n; S.hurtT = 1; S.lastHit = 0; S.shake = Math.max(S.shake, 0.9); SND.hurt(); if (from) { dmgFrom = from.clone(); dmgT = 1; } CP.hit(-0.6); CR.hit(rnd(-1, 1));
    if (S.hp <= 0) { S.hp = 0; S.dead = 0; prompt(null); }
  }
  function shepherdFight() { return !!(HOOK.deep && HOOK.deep.on && window.__deep && window.__deep.D && window.__deep.D.phase === 'boss'); }
  function respawn() {
    if (HOOK.deep && HOOK.deep.on) { S.dead = -1; S.hp = 100; S.hurtT = 0; S.mag = MAG; S.reload = -1; S.slideLock = false; showAmmo(); HOOK.deep.respawn(); return; }   // (down there: at the last place you came to)
    endCine(); S.dead = -1; S.hp = 100; S.hurtT = 0;
    T.respawn();
    for (const d of drones) { scene.remove(d.g); if (d.snd) d.snd.stop(); } drones.length = 0;
    for (const b of bolts) scene.remove(b.m); bolts.length = 0;
    S.lift = null; S.wave = 0; LAMP.visible = false; S.mag = MAG; S.reload = -1; S.slideLock = false; showAmmo();   // (wave: dying does not make the next try a bigger one)
  }

  /* ================= input ================= */
  const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
  // the pistol is a slot in the item bar (2026-12-13, user: with the watch in hand left click was the time stop and the pistol could not
  // fire): the wheel or 1 2 switch between it and the pocket watch; left click acts for whichever is in hand (js/equip.js Equip.scene)
  const gunHeld = () => !window.Equip || !window.Equip.scene || window.Equip.sel() === 'pistol';
  if (window.Equip && window.Equip.scene) {
    window.Equip.define('pistol', { name: 'Pistol', icon: '<path d="M4 11h29v8H17l-2 3"/><path d="M8 19l-3 14h7l3-11"/><path d="M33 13h4" opacity=".6"/><path d="M14 22c0 3 2 4 4 4" opacity=".6"/>' });
    window.Equip.scene({ items: () => (S.has ? ['pistol'] : []), only: ['watch', 'ballgun'], sel: 'pistol' });   // (+ the ball launcher, js/ballgun.js, if you carry it)
  }
  let heldPrev = true;
  canvas.addEventListener('mousedown', (e) => { if (paused() || INTRO.on || CINE.on || (HOOK.deep && HOOK.deep.locked()) || document.pointerLockElement !== canvas || !gunHeld()) return; if (e.button === 0) { S.trig = true; fire(); } else if (e.button === 2) S.adsHeld = true; });
  addEventListener('mouseup', (e) => { if (e.button === 0) S.trig = false; if (e.button === 2) S.adsHeld = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', () => { S.adsHeld = false; S.trig = false; });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) S.trig = false; });
  addEventListener('keydown', (e) => {
    if (paused() || INTRO.on || CINE.on || (HOOK.deep && HOOK.deep.locked()) || e.repeat) return;
    if (e.code === 'KeyE') { const w = what(); if (w === 'gun') take(); else if (w === 'lift') callLift(P.k); }
  });
  function give() { S.has = true; GROUND.g.visible = false; S.draw = 0; S.mag = MAG; XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); if (window.Equip) window.Equip.refresh(); }
  // the first time you hold it (once per save): which button does what; waits for the loading screen
  function gunTip() {
    if (HOOK.deep && HOOK.deep.on) { S.tipped = true; return; }
    if (window.SCF_LOADING && window.SCF_LOADING.active) return;
    S.tipped = true; const V = window.SCF_SAVE; if (!window.SCF_OBJ || !window.SCF_OBJ.tip || (V && V.get('tipGun'))) return;
    if (V) V.set('tipGun', 1); window.SCF_OBJ.tip('Tips', [['LMB', 'Shoot'], ['RMB', 'Aim']], 8000);
  }
  function take() {
    const done = () => { S.has = true; S.draw = 0; S.mag = MAG; XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); if (window.Equip) window.Equip.refresh(); };
    SND.pickup(); if (window.SCF_INSPECT) { S.lifting = true; window.SCF_INSPECT.pickup('pistol', { from: GROUND.g, camera, onTaken: () => { S.lifting = false; done(); } }); GROUND.g.visible = false; } else { GROUND.g.visible = false; done(); }   // up close first (js/inspect.js), then into your hands
  }
  // looking at things up close (js/inspect.js): the pistol is one of them; I looks at what is in your hands
  if (window.SCF_INSPECT) {
    window.SCF_INSPECT.define('pistol', { name: 'Pistol', desc: 'A 9 mm service pistol, cold and heavier than it looks. Three green dots glow on the sights. No serial number.', d: 0.36, look: [0.15, 1.45, 0], model: () => buildPistol(true).group });
    window.SCF_INSPECT.held = () => (window.Equip && window.Equip.scene ? window.Equip.sel() : S.has ? 'pistol' : null);
    window.SCF_INSPECT.canLook = () => !paused() && !INTRO.on && !CINE.on && S.dead < 0 && !(HOOK.deep && HOOK.deep.locked());   // (the tower stands still while you look: js/blacktower.js)
  }
  // what E would do now
  function what() {
    if (S.dead >= 0 || (HOOK.deep && HOOK.deep.on)) return null;
    const c = camera.position, f = camera.getWorldDirection(new V3());
    if (!S.has && !S.lifting) { const d = GROUND.at.clone().sub(c); if (d.length() < 2.3 && d.normalize().dot(f) > 0.8) return 'gun'; }
    if (Math.hypot(P.pos.x, P.pos.z) < R_IN - 0.5) { const b = btnAt(P.k), d = b.clone().sub(c); if (d.length() < 1.7 && d.normalize().dot(f) > 0.85 && !S.lift && !(HOOK.deep && HOOK.deep.busy())) return 'lift'; }
    return null;
  }
  function pages() {
    if (!window.SCF_G) return;
    window.SCF_G.setPages(() => {
      const ps = [T.basePage];
      ps.push({ book: 'blacktower/lift' });
      return ps;
    });
  }
  pages();

  /* ================= how it handles ================= */
  // (after the reference's pistol: sway springs arm 31 rad/s, damping .66, tip 48/.55, inertia 22/.56, the body's step and land springs
  // about 16.5/.53; recoil 2.3 degrees up, .62 to the side, recovering at 8 a second; aim in .13 s, 1.16 times closer)
  const ARMY = new Spring(31, 0.66), ARMP = new Spring(33.5, 0.66), TIPY = new Spring(48, 0.55), TIPP = new Spring(50, 0.55), INX = new Spring(22, 0.56), INZ = new Spring(20.7, 0.56);
  const SPX = new Spring(16.5, 0.53), SPY = new Spring(17.6, 0.53), SPZ = new Spring(16.5, 0.53), SRX = new Spring(16, 0.5), SRY = new Spring(16, 0.5), SRZ = new Spring(14.8, 0.5);
  const KZ = new Spring(34, 0.68), KP = new Spring(30, 0.64), KY = new Spring(27, 0.7), KR = new Spring(27, 0.7);   // the gun's kick (quicker back, less wobble)
  const CP = new Spring(21, 0.6), CR = new Spring(18, 0.62);                                                     // the view's kick
  const ADS_POSE = { x: 0, y: -0.0217, z: -0.125, rx: 0, ry: 0 }, SHOULDER = new V3(0.02, -0.2, 0.12), ZOOM = 1.6, ADS_T = 0.13;   // (the gun drawn right up to the eye and the view pushed in, so the hands sit low and the wrists are out of the picture)
  const FOV0 = camera.fov;
  // how wide the shots go (degrees): from the hip, wider moving and just after firing; down the sights, tight
  function spread() { const mv = clamp(Math.hypot(P.vel.x, P.vel.z) / 4.6, 0, 1), hip = lerp(1.3, 3.6, mv) + S.bloom + (P.ground ? 0 : 2); return lerp(hip, 0.12 + S.bloom * 0.08, S.ads); }

  /* ================= every frame ================= */
  for (let i = 0; i < PH_AT.length; i++) makePhage(i);
  // The ball launcher (js/ballgun.js, user 2026-12-14): this page does not call the grapple's hook, so it says where you are every frame.
  // strike(o, d, len): what a ball on its way strikes first. A drone dies of one ball; down in the deep, the deep says (towerdeep.js ball()).
  const BALLW = { THREE, camera, drinks: true,   // (drinks: held to the funnel while it sucks, a drone's bolt goes in, js/ballgun.js drink)
    get scene() { return HOOK.deep && HOOK.deep.on ? HOOK.deep.scene : scene; },
    busy: () => INTRO.on || CINE.on || S.dead >= 0 || !!(HOOK.deep && HOOK.deep.locked()),
    strike(o, d, len) {
      if (HOOK.deep && HOOK.deep.on) return HOOK.deep.ball ? HOOK.deep.ball(o, d, len) : null;
      let best = Math.min(rayCyl(o, d, 37.6, true), rayCyl(o, d, 4.45, false), phageHit(o, d), len + 1), hit = null;
      for (const dr of drones) if (dr.dead < 0) { const tt = raySphere(o, d, dr.g.position, 0.5 * DSC); if (tt >= 0 && tt < best) { best = tt; hit = dr; } }
      if (best > len) return null;
      if (!hit) return { t: best, wall: true };
      return { t: best, boss: false, hit(p) { hit.hp = Math.min(hit.hp, 1e-6); hurtDrone(hit, p); } };
    } };
  function tick(dt, t) {
    if (window.SCF_BALLGUN) window.SCF_BALLGUN.here(BALLW);
    const live = !INTRO.on;
    // out of the pod: the pistol is already in your hand (nothing to pick up)
    if (live && !S.has) give();
    if (live && S.has && !S.tipped) gunTip();
    // being dead: dark, then awake by the pod again
    if (S.dead >= 0) { S.dead += dt; T.grade.uniforms.uDead.value = ease(S.dead / 1.1); if (S.dead > 2.6) respawn(); }
    else T.grade.uniforms.uDead.value = Math.max(0, T.grade.uniforms.uDead.value - dt * 0.8);
    S.lastHit += dt; if (S.lastHit > 5 && S.hp < 100 && S.dead < 0) S.hp = Math.min(100, S.hp + 9 * dt);
    if (S.dead < 0 && window.SCF_STORY_REGEN && !shepherdFight()) S.hp = window.SCF_STORY_REGEN(S.hp, 100, S.lastHit, dt);   // Story difficulty: back sooner (not in the Shepherd fight)
    S.hurtT = Math.max(0, S.hurtT - dt * 1.6);
    T.grade.uniforms.uHurt.value = Math.max(S.hurtT * 0.9, (1 - S.hp / 100) * 0.75);
    HPB.update(dt, S.hp, 100); HPB.show(true); HPB.dim(INTRO.on || CINE.on);
    // the climbers, the lift, the drones, the bolts, the sparks
    const FZ = !!(window.SCF_WATCH && window.SCF_WATCH.frozen()), fdt = FZ ? 0 : dt, ft = window.SCF_WATCH ? window.SCF_WATCH.ft(t) : t;   // the pocket watch's time stop (js/watch.js): climbers, drones, bolts hold still
    if (!(HOOK.deep && HOOK.deep.on)) for (const ph of phages) phageTick(ph, fdt, ft); else for (const ph of phages) if (ph.snd) ph.snd.set(ph.pos, 0, 0.32);
    if (S.lift) {
      S.lift.t += fdt; LAMP.visible = (S.lift.t % 0.8) < 0.45;
      if (!S.lift.spawned && S.lift.t > 0.9 && S.dead < 0) { S.lift.spawned = true; startCine(S.lift.k); }
      if (S.lift.spawned && drones.every((d) => d.dead >= 0)) { const k = S.lift.k; S.lift = null; LAMP.visible = false; if (HOOK.deep) HOOK.deep.waveCleared(k); }   // (and now the lift really comes)
    }
    for (const d of drones) droneTick(d, fdt, ft); for (let i = drones.length - 1; i >= 0; i--) if (drones[i].gone) drones.splice(i, 1);
    for (const b of bolts) boltTick(b, fdt); for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].gone) bolts.splice(i, 1);
    sparkTick(dt);
    U.uMuz.value.w = Math.max(0, U.uMuz.value.w - dt * 160);
    // the prompt
    if (live && !paused() && !CINE.on) { const dp = HOOK.deep ? HOOK.deep.prompt() : undefined; if (dp !== undefined) prompt(dp); else { const w = what(); prompt(w === 'gun' ? 'Pick up' : w === 'lift' ? 'Call the lift' : null); } } else prompt(null);
    // being knocked about: the view shakes
    if (CINE.on) cineTick(dt);   // (the view is not yours for these few seconds: js above, CINE)
    // the view: its kick and climb coming back, a little roll as you strafe, breathing, the shake of being hit; aiming draws it in
    if (live && !CINE.on) {
      S.ads += ((S.adsHeld && S.has && S.reload < 0 && S.dead < 0 && S.draw < 0 && (VM.run || 0) < 0.3 ? 1 : 0) - S.ads) * Math.min(1, dt / (ADS_T * 0.45));
      if (S.ads < 0.002) S.ads = 0;
      S.recP *= Math.exp(-10 * dt); S.recY *= Math.exp(-10 * dt); CP.step(dt); CR.step(dt); S.fovKick = Math.max(0, S.fovKick - dt * 3.2 * Math.max(1, S.fovKick));
      S.bloom = Math.max(0, S.bloom - dt * 4);
      const right = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), vr = P.vel.dot(right);
      S.roll += (-clamp(vr / 4.6, -1, 1) * 0.024 * (S.has ? 1 : 0.5) - S.roll) * Math.min(1, dt * 10);
      const hs = Math.hypot(P.vel.x, P.vel.z); S.breath += dt * (1 + Math.min(1, hs / 2) * 0.6);
      const calm = S.has ? 1 - Math.min(1, hs / 2) : 0, br = Math.sin(S.breath * 1.55) * 0.0028 * calm * (1 - 0.6 * S.ads), by = Math.sin(S.breath * 1.55 + 1.1) * 0.0017 * calm * (1 - 0.6 * S.ads);
      S.shake = Math.max(0, S.shake - dt * 1.7); const sk = S.shake * S.shake, tt = t * 37;
      camera.rotateX(S.recP + CP.x * 0.035 + br + (Math.sin(tt * 1.7 + 2) + Math.sin(tt * 3.1)) * 0.012 * sk);
      camera.rotateY(S.recY + by + (Math.sin(tt * 1.3) + Math.sin(tt * 2.7)) * 0.012 * sk);
      camera.rotateZ(S.roll + CR.x * 0.03 + Math.sin(tt * 2.1 + 1) * 0.02 * sk);
      const fov = 2 * Math.atan(Math.tan((FOV0 + S.fovKick) * DEG / 2) / lerp(1, ZOOM, S.ads)) / DEG;
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    }
    // the crosshair, and where a hit came from
    if (S.has && live && !CINE.on && S.dead < 0) {
      XH.style.display = 'block'; XH.style.opacity = String(Math.max(0, 1 - S.ads * 2.2) * (VM.run > 0.5 ? 0.25 : 1));
      const gap = 3 + Math.tan(spread() * DEG) / Math.tan((camera.fovEff || camera.fov) * DEG / 2) * innerHeight / 2;
      let foe = false; { const o = camera.getWorldPosition(new V3()), d = camera.getWorldDirection(new V3()); for (const dr of drones) if (dr.dead < 0 && raySphere(o, d, dr.g.position, 0.6 * DSC) >= 0) foe = true; if ((HOOK.deep && HOOK.deep.on) && HOOK.deep.foe(o, d)) foe = true; }
      crosshair(gap, foe);
    } else XH.style.display = 'none';
    if (dmgT > 0 && dmgFrom) { dmgT = Math.max(0, dmgT - dt * 0.9); const f = camera.getWorldDirection(new V3()).setY(0).normalize(), d = dmgFrom.clone().sub(camera.position).setY(0).normalize();
      const a = Math.atan2(f.x * d.z - f.z * d.x, f.dot(d)); DMGS.style.transform = `rotate(${a}rad)`; DMGS.style.opacity = String(dmgT); } else DMGS.style.opacity = '0';
    // the pistol in your hands
    S.cool = Math.max(0, S.cool - dt);
    if (S.queued && S.cool <= 0) { S.queued = false; if (live && !CINE.on && !paused()) fire(); }
    { const gh = gunHeld(); if (!gh) { S.trig = false; S.adsHeld = false; S.queued = false; } else if (!heldPrev && S.has) S.draw = 0; heldPrev = gh; }   // (the watch in hand: the pistol is put away; back in hand: drawn again)
    if (S.trig && S.cool <= 0 && live && !CINE.on && !paused() && !(HOOK.deep && HOOK.deep.locked()) && document.pointerLockElement === canvas) fire();   // (held: full auto)
    if (S.flashT > 0 || S.flashF > 0) { S.flashT -= dt; S.flashF--; if (S.flashT <= 0 && S.flashF <= 0) VM.flash.visible = false; }
    vmTick(dt, t);
  }
  let yawP = P.yaw, pitchP = P.pitch, vrS = 0, vfS = 0, stepN = 0, wasGround = true, airVy = 0, runPrev = 0, VMrun = 0;
  const _o = new V3(), lampP = new V3();
  // the brightest lamp near you (on the rail, along the bridge, round the platform), for the light on the gun
  function nearestLamp(p) {
    let best = null, bd = 1e9; const a = angOf(p.x, p.z), LS = TAU / 16, al0 = Math.round(a / LS) * LS;
    for (let k = -1; k <= 1; k++) { const al = al0 + k * LS, th = nearTh(al, p.y - 0.95), q = new V3(Math.cos(al) * (R_IN + 0.12), deckY(th) + 0.95, Math.sin(al) * (R_IN + 0.12)); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
    const yk = Math.round((p.y - 1) / PITCH) * PITCH + 0.95;
    if (p.x > 4 && Math.abs(p.z) < 5) for (const sz of [-0.72, 0.72]) { const q = new V3(clamp(Math.round((p.x - 9) / 6) * 6 + 9, 9, 33), yk, sz); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
    if (Math.hypot(p.x, p.z) < 14) { const L8 = TAU / 8, al = Math.round((a - L8 / 2) / L8) * L8 + L8 / 2, q = new V3(Math.cos(al) * 6.6, yk, Math.sin(al) * 6.6); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
    return [best, Math.sqrt(bd)];
  }
  function nearTh(a, y) { a = ((a % TAU) + TAU) % TAU; return a + Math.round((y - deckY(a)) / PITCH) * TAU; }
  // spent cases: out of the port to the right, tumbling, gone (in the view, not on the gun: they fall on when the gun is put away)
  function shellTick(dt) {
    for (let i = VM.shells.length - 1; i >= 0; i--) { const s = VM.shells[i]; s.t += dt; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt; if (s.t > 0.7) { VM.cam.remove(s.m); VM.shells.splice(i, 1); } }
  }
  function vmTick(dt, t) {
    VM.cam.aspect = camera.aspect;
    { const f = lerp(70, 56, S.ads); if (Math.abs(VM.cam.fov - f) > 0.01) VM.cam.fov = f; VM.cam.updateProjectionMatrix(); }
    VM.rig.visible = S.has && VM.ready && !INTRO.on && !CINE.on && S.dead < 0.6 && gunHeld();
    shellTick(dt);
    if (!VM.rig.visible) return;
    const ads = S.ads, hip = 1 - ads;
    /* light, as it is where you stand */
    const inv = camera.quaternion.clone().invert();
    const out = new V3(P.pos.x, 0, P.pos.z).normalize(), nearWall = clamp((Math.hypot(P.pos.x, P.pos.z) - 8) / 28, 0.12, 1), beat = 0.85 + 0.15 * Math.sin(t * 4.5);
    L.pods.position.copy(out).applyQuaternion(inv).add(new V3(0, -0.25, 0)); L.pods.intensity = (0.35 + 1.4 * nearWall) * beat;
    L.hemi.intensity = 0.18 + 0.25 * nearWall; L.sky.position.copy(new V3(0, 1, 0).applyQuaternion(inv));
    L.flash.position.copy(new V3(-1, 0.45, 0).applyQuaternion(inv)); L.flash.intensity = U.uFlash.value * 2.5;
    { const [lp, ld] = nearestLamp(camera.position); lampP.copy(lp).sub(camera.position).applyQuaternion(inv).setLength(1.4); L.lamp.position.lerp(lampP, 1 - Math.exp(-8 * dt)); L.lamp.intensity = Math.min(1.4, 2.2 / (1 + ld * ld * 0.5) * 1.3); }
    L.rim.intensity = 0.15 + 0.35 * nearWall;
    L.muz.intensity = VM.flash.visible ? 3.2 : 0;
    /* the springs */
    const dyaw = wrapPi(P.yaw - yawP), dpit = P.pitch - pitchP; yawP = P.yaw; pitchP = P.pitch;
    const sw = 1 - 0.7 * ads;
    ARMY.add(-dyaw * 0.15, 2.4 * DEG); ARMP.add(-dpit * 0.15, 1.8 * DEG); TIPY.add(dyaw * 0.12, 1.8 * DEG); TIPP.add(dpit * 0.12, 1.35 * DEG);
    const right = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), fwd = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), vr = P.vel.dot(right), vf = P.vel.dot(fwd);
    { const k = 1 - Math.exp(-dt / 0.035), d1 = (vr - vrS) * k, d2 = (vf - vfS) * k; vrS += d1; vfS += d2; if (Math.abs(d1) < 3 && Math.abs(d2) < 3) { INX.add(-d1 * 0.0018, 0.01); INZ.add(d2 * 0.0018, 0.01); } }
    for (const s of [ARMY, ARMP, TIPY, TIPP, INX, INZ, SPX, SPY, SPZ, SRX, SRY, SRZ, KZ, KP, KY, KR]) s.step(dt);
    // the body's steps, jumps, landings, and starting and stopping a run, felt in the gun
    const hs = Math.hypot(P.vel.x, P.vel.z), adsDamp = lerp(1, 0.22, ads);
    { const n = Math.floor(P.bob / 0.72); if (n !== stepN && P.ground && hs > 0.3) { stepN = n; const side = n % 2 ? 1 : -1, str = clamp(hs / 3, 0.35, 1.2); SPY.hit(-0.13 * str * adsDamp); SRZ.hit(side * 0.34 * str * adsDamp); SRX.hit(0.2 * str * adsDamp); SPX.hit(side * 0.035 * str * adsDamp); SRY.hit(side * 0.1 * str * adsDamp); } }
    if (!P.ground) airVy = Math.min(airVy, P.vel.y); if (P.ground !== wasGround) { if (!P.ground) { SPY.hit(-0.32 * adsDamp); SRX.hit(-0.7 * adsDamp); } else { const r = 0.25 + clamp(-airVy / 6, 0, 1.2); SPY.hit(-0.62 * r * adsDamp); SRX.hit(1.25 * r * adsDamp); SRZ.hit(rnd(-0.6, 0.6) * r); SPZ.hit(0.12 * r * adsDamp); airVy = 0; } wasGround = P.ground; }
    const run = (keys.ShiftLeft || keys.ShiftRight) && hs > 2.5 && ads < 0.5 ? 1 : 0;
    if (run !== runPrev) { if (run) { SRX.hit(0.9); SPY.hit(0.12); SRZ.hit(0.5); } else { SRX.hit(-0.7); SRZ.hit(-0.4); SPY.hit(-0.1); } runPrev = run; }
    VMrun += (run - VMrun) * Math.min(1, dt * (run ? 8 : 15)); VM.run = VMrun;
    /* the pose: hip or down the sights, walking, running, breathing */
    const bob = P.bob * Math.PI * 2 / 1.44, bk = clamp(hs / 2, 0, 1) * (1 - 0.75 * ads), calm = 1 - Math.min(1, hs / 2);
    S.slide = Math.max(0, S.slide - dt * 22);
    const B = { x: lerp(BASE.x, ADS_POSE.x, ads), y: lerp(BASE.y, ADS_POSE.y, ads), z: lerp(BASE.z, ADS_POSE.z, ads), rx: lerp(BASE.rx, ADS_POSE.rx, ads), ry: lerp(BASE.ry, ADS_POSE.ry, ads) };
    let x = B.x + Math.sin(bob * 0.5) * 0.007 * bk + INX.x * sw + SPX.x, y = B.y - Math.abs(Math.cos(bob * 0.5)) * 0.007 * bk - VMrun * 0.05 + SPY.x + Math.sin(S.breath * 1.55) * 0.0012 * calm * hip, z = B.z + INZ.x * sw + SPZ.x + KZ.x * 0.038;
    let rx = B.rx - VMrun * 0.55 + SRX.x * 0.04 + KP.x * 0.04, ry = B.ry + VMrun * 0.3 + SRY.x * 0.04 + KY.x * 0.03, rz = VMrun * 0.25 + SRZ.x * 0.04 + KR.x * 0.03 + Math.sin(bob * 0.5) * 0.01 * bk;
    // drawing it: up from below
    if (S.draw >= 0) { S.draw += dt / DRAW_T; const k = ease(S.draw); y -= (1 - k) * 0.22; rx -= (1 - k) * 0.9; rz += (1 - k) * 0.3; if (S.draw >= 1) { S.draw = -1; SRX.hit(-0.6); SPY.hit(0.08); } }
    // reloading: tilt it, the magazine drops out, the left hand goes for another and puts it in, (if it was empty) the slide goes home
    const LH = VM.H.gL, mag = VM.P.mag; LH.position.set(0, 0, 0); mag.position.set(0, 0, 0); mag.visible = true;
    if (S.reload >= 0) {
      S.reload += dt * RELOAD_SPD; const r = S.reload, D = S.reloadEmpty ? 1.75 : 1.45;
      const tilt = ease(r / 0.25) * (1 - ease((r - D + 0.3) / 0.3)); rz += tilt * 0.45; rx += tilt * 0.18; y += tilt * 0.015;
      if (r > 0.2 && !S.r1) { S.r1 = true; SND.magOut(); SPY.hit(0.06); SRZ.hit(0.4); }
      if (r > 0.2 && r < 0.9) { mag.position.y = -ease((r - 0.2) / 0.25) * 0.2; mag.visible = r < 0.5; }
      const away = ease((r - 0.15) / 0.3) * (1 - ease((r - 0.75) / 0.3)); LH.position.set(-0.04 * away, -0.16 * away, 0.05 * away);
      if (r > 0.6 && r < 1.05) { mag.visible = true; mag.position.y = -(1 - ease((r - 0.6) / 0.45)) * 0.16; }
      if (r > 1.05 && !S.r2) { S.r2 = true; SND.magIn(); SPY.hit(0.1); SRX.hit(-0.5); }
      if (S.reloadEmpty && r > D - 0.4 && !S.r3) { S.r3 = true; SND.slideRel(); S.slideLock = false; SRX.hit(0.6); SPZ.hit(0.05); }
      if (r >= D) { S.reload = -1; S.r1 = S.r2 = S.r3 = false; S.mag = MAG; S.slideLock = false; showAmmo(); }
    }
    // hung from the shoulder: the arm's lag turns the whole of it about there; the tip's lead turns the gun on its own
    VM.rig.position.copy(SHOULDER); VM.rig.rotation.set(ARMP.x * sw, ARMY.x * sw, TIPY.x * 1.8 * sw, 'YXZ');
    VM.gun.position.set(x - SHOULDER.x, y - SHOULDER.y, z - SHOULDER.z); VM.gun.rotation.set(rx + TIPP.x * sw, ry + TIPY.x * sw, rz, 'YXZ');
    VM.P.slide.position.z = Math.max(S.slide, S.slideLock ? 0.85 : 0) * 0.026;
  }
  return {
    tick,
    get frozen() { return S.dead >= 0 || CINE.on; },
    get cine() { return CINE.on; },
    warmOne() { const d = makeDrone(0, 0, 1); drones.splice(drones.indexOf(d), 1); return () => scene.remove(d.g); },   // (for the warm-up, js/blacktower.js)
    state: S, phages, drones, shootBolt, fire, take, callLift, respawn, VM, damage, hook: HOOK, gunDmg: GUN_DMG, ammoEl: AMMO,
    lamp(on, k) { LAMP.visible = on; if (on) LAMP.position.copy(btnAt(k)); },
  };
}
