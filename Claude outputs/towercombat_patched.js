// The Black Tower's fight (js/blacktower.js starts it: initCombat). The opening is as it was; after it:
//  - On the walkway by your pod lies a pistol (js/towergun.js). E picks it up: from then on it is in your hands, held in both, drawn in a
//    pass of its own over the picture (so it never goes into a rail or a wall). Left click fires, right click (held) aims down the
//    sights, R reloads (17 rounds a magazine, spare magazines without end). How it handles follows a modern shooter: the gun hangs on
//    springs (it lags and settles as you turn, sways with your steps, kicks and settles when it fires), the view kicks and recovers,
//    the crosshair opens as you move and fire, hits are marked. Its light is the light where you stand: the pods' red from the wall, the
//    nearest lamp's cold white, the storm, the muzzle. Each shot lights the tower round you for an instant.
//  - Black machines like bacteriophages, nine times the size of a pod, crawl slowly along the wall between the turns of the walkway.
//    They take no part in the fight.
//  - At the middle, by the doors in the bundle of cables, is the lift's call panel. E calls the lift; it does not come. Drones come
//    down out of the dark above instead and hunt you round the platform, firing bolts you can see coming. Each call brings more.
//    The first call is shown close up (cutTick): up the shaft at the first red eye coming down, then in close as it stops in front of you.
//  - You can be hurt (the edges go red; a mark shows where it came from), and killed: then you wake beside your pod again.
'use strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { buildPistol, buildHands, GUN } from './towergun.js';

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
    clunk() { tone(null, 0.26, 0.7, 'triangle', 95, 40, 0.6); tone(null, 0.12, 0.9, 'sine', 60, 32, 1.3, 0.12); },   // far off in the shaft: the lift, not coming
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
  const SPK = { n: 700, i: 0, pos: null, vel: null, life: null, max: null, geo: null };
  {
    const n = SPK.n; SPK.pos = new Float32Array(n * 3); SPK.vel = new Float32Array(n * 3); SPK.life = new Float32Array(n); SPK.max = new Float32Array(n).fill(1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(SPK.pos, 3)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(n), 1)); SPK.geo = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aL; varying float vL; void main(){ vL = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aL > 0.0 ? (6.0 + 10.0 * aL) / -mv.z * 3.0 : 0.0; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vL; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); vec3 col = mix(vec3(2.0, 0.25, 0.05), vec3(4.0, 2.4, 1.0), vL); gl_FragColor = vec4(col * a * vL, 1.0); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  }
  function sparks(p, n, speed, dir) {
    for (let k = 0; k < n; k++) {
      const i = SPK.i = (SPK.i + 1) % SPK.n; SPK.pos[i * 3] = p.x; SPK.pos[i * 3 + 1] = p.y; SPK.pos[i * 3 + 2] = p.z;
      const v = new V3(rnd(-1, 1), rnd(-0.5, 1.2), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1)); if (dir) v.addScaledVector(dir, speed * 0.6);
      SPK.vel[i * 3] = v.x; SPK.vel[i * 3 + 1] = v.y; SPK.vel[i * 3 + 2] = v.z; SPK.max[i] = rnd(0.25, 0.8); SPK.life[i] = SPK.max[i];
    }
  }
  function sparkTick(dt) {
    const L = SPK.geo.attributes.aL.array;
    for (let i = 0; i < SPK.n; i++) {
      if (SPK.life[i] <= 0) { L[i] = 0; continue; }
      SPK.life[i] -= dt; SPK.vel[i * 3 + 1] -= 9.8 * dt;
      for (let c = 0; c < 3; c++) SPK.pos[i * 3 + c] += SPK.vel[i * 3 + c] * dt;
      L[i] = Math.max(0, SPK.life[i] / SPK.max[i]);
    }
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
  const prompt = (txt) => { if (txt) { const h = '<b style="display:inline-block;min-width:26px;margin-right:10px;padding:6px 8px;text-align:center;border-radius:8px;background:rgba(255,236,230,.9);color:#3a0f0c;box-shadow:0 0 22px rgba(255,60,40,.45);font:700 18px/1 system-ui,sans-serif">E</b>' + txt; if (PROMPT.innerHTML !== h) PROMPT.innerHTML = h; PROMPT.style.display = 'block'; } else PROMPT.style.display = 'none'; };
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
  const AMMO = document.createElement('div'); AMMO.style.cssText = "position:fixed;right:28px;bottom:24px;pointer-events:none;z-index:5;display:none;font:300 22px/1 'Segoe UI Light','Segoe UI',Arial,sans-serif;color:rgba(240,215,210,.7);letter-spacing:.08em;text-shadow:0 0 8px rgba(0,0,0,.9)"; document.body.appendChild(AMMO);
  const showAmmo = () => { AMMO.innerHTML = S.reload >= 0 ? '<span style="font-size:14px">RELOADING</span>' : (S.mag > 0 ? S.mag : '<span style="font-size:14px;color:#ff9a8a">R &nbsp;reload</span>') + '<span style="font-size:13px;opacity:.6"> / &infin;</span>'; };

  /* ================= the pistol in your hands ================= */
  const VM = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 10), rig: new THREE.Group(), ready: false, P: null, H: null, flash: null, flashL: null, shells: [] };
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
  new GLTFLoader().loadAsync(T.modelPath + 'right.glb').then(async (gR) => {
    const gL = await new GLTFLoader().loadAsync(T.modelPath + 'left.glb');
    const B = buildPistol(true), H = buildHands(gR, gL);
    VM.P = B; VM.H = H;
    const gunRig = new THREE.Group(); gunRig.add(B.group); gunRig.add(H.group); VM.rig.add(gunRig); VM.gun = gunRig;
    B.group.add(VM.flash); VM.flash.position.set(0, GUN.boreY, -0.215); VM.flash.scale.setScalar(0.09);
    VM.ready = true;
  }).catch((e) => console.warn('hands', e));

  const _x = new V3(), _y = new V3(), _z = new V3(), _mm = new THREE.Matrix4();
  const chest = () => new V3(P.pos.x, P.pos.y + 1.25, P.pos.z);
  /* ================= the climbers ================= */
  // Black machines the shape of a bacteriophage, about nine times the size of a pod (some eighteen metres from the tail to the top of
  // the head, the legs reaching twenty-five across): an icosahedral head on a collar, a ringed tail sheath, a baseplate, and six long
  // jointed tail fibres for legs. They crawl along the wall over the pods, slowly, in the space between one turn of the walkway and the
  // next, and turn round now and then. They take no notice of you and cannot be hurt (a shot only strikes sparks off them).
  // Body space: x along the body (toward the head), y out from the wall, z up the wall. The body's middle is its origin.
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
  for (const [x, z] of [[12.5, 4.6], [5.5, 5.4], [-4.0, 4.4], [12.5, -4.6], [5.5, -5.4], [-4.0, -4.4]]) PREST.push(new V3(x - PH_MID, 0, z));
  const PGROUP = [0, 2, 4];   // these step together, then the others
  const phages = [];
  // where they are: [angle, which turn's band, heading (+1 along the turn, -1 back), how far either way they range]; all of them in
  // the band two turns down from the one you wake on (you look down on them over the rail), never in yours
  const PH_AT = [[-0.5, -2, 1, 0.55], [Math.PI + 0.35, -2, -1, 0.5], [0.55, -2, -1, 0.5]];
  function makePhage(i) {
    const [da, turn, dir, range] = PH_AT[i];
    const g = new THREE.Group(); g.add(new THREE.Mesh(PHAGE.body, metalMat)); const lights = new THREE.Mesh(PHAGE.lights, metalMat); g.add(lights); scene.add(g);
    const legs = []; for (let j = 0; j < 6; j++) { const segs = PSEG.map((geo) => { const m = new THREE.Mesh(geo, metalMat); scene.add(m); return m; }); legs.push({ segs, foot: new V3(), from: new V3(), to: new V3(), st: -1, dur: 1.6 }); }
    const a0 = (((EMPTY.a + da) % TAU) + TAU) % TAU;
    const ph = { i, g, legs, a0, a: a0, turn, dir, range, yaw: dir > 0 ? 0 : Math.PI, yawT: dir > 0 ? 0 : Math.PI, frame: new THREE.Matrix4(), pos: new V3(), up: new V3(), fwd: new V3(), side: new V3(), snd: null, t: Math.random() * 10, speed: 0.32 };
    placePhage(ph, 0); for (let j = 0; j < 6; j++) ph.legs[j].foot.copy(phHome(ph, j));
    phages.push(ph); return ph;
  }
  // the band between this turn of the walkway and the next, at angle a: its middle
  const bandY = (a, turn) => deckY(a + turn * TAU) + 6.6;
  function placePhage(ph, t) {
    const a = ph.a, n = new V3(-Math.cos(a), 0, -Math.sin(a)), tan = new V3(-Math.sin(a), 0, Math.cos(a)), upw = new V3(0, 1, 0);
    // its long axis along the wall, turned by its heading (and climbing with the walkway's slope as it goes)
    const slope = Math.atan(PITCH / (TAU * R_WALLF));
    const ax = tan.clone().multiplyScalar(Math.cos(ph.yaw)).addScaledVector(upw, Math.sin(ph.yaw) + Math.cos(ph.yaw) * Math.tan(slope)).normalize();
    const zz = new V3().crossVectors(ax, n).normalize().negate();   // up the wall, relative to the body
    ph.fwd.copy(ax); ph.up.copy(n); ph.side.copy(zz);
    const breathe = Math.sin(t * 0.4 + ph.i) * 0.12;
    ph.pos.set(Math.cos(a) * R_WALLF, bandY(a, ph.turn), Math.sin(a) * R_WALLF).addScaledVector(n, breathe);
    ph.frame.makeBasis(ax, n, new V3().crossVectors(ax, n)).setPosition(ph.pos);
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
    // creep along; at the end of its range it stops, turns slowly round on the wall, and goes back
    const off = wrapPi(ph.a - ph.a0);
    if (Math.abs(ph.yaw - ph.yawT) < 0.01) { if (off * ph.dir > ph.range) { ph.dir = -ph.dir; ph.yawT = ph.yawT + Math.PI; } }
    let v = 0;
    if (Math.abs(ph.yaw - ph.yawT) > 0.01) ph.yaw += Math.sign(ph.yawT - ph.yaw) * Math.min(Math.abs(ph.yawT - ph.yaw), dt * 0.16);   // the turn: about twenty seconds
    else v = ph.dir * ph.speed * (0.75 + 0.25 * Math.sin(ph.t * 0.7));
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
  const DRONE = (() => {
    const p = [], eye = [], rot = [];
    const add = (g, kk, list) => (list || p).push(kindGeom(g, kk));
    { const g = new THREE.BoxGeometry(0.44, 0.15, 0.6); add(g, 1); }
    { const g = new THREE.BoxGeometry(0.3, 0.09, 0.36); g.translate(0, 0.11, 0.02); add(g, 1); }
    { const g = new THREE.BoxGeometry(0.2, 0.12, 0.16); g.translate(0, -0.06, -0.3); add(g, 3); }
    { const g = new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8); g.rotateX(Math.PI / 2); g.translate(0, -0.11, -0.4); add(g, 3); }
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      { const g = new THREE.BoxGeometry(0.05, 0.04, 0.58); g.rotateY(Math.atan2(x, z)); g.translate(x * 0.21, 0.0, z * 0.21); add(g, 1); }
      { const g = new THREE.CylinderGeometry(0.05, 0.06, 0.1, 12); g.translate(x * 0.42, 0.02, z * 0.42); add(g, 3); }
      { const g = new THREE.TorusGeometry(0.25, 0.012, 6, 32); g.rotateX(Math.PI / 2); g.translate(x * 0.42, 0.06, z * 0.42); add(g, 1); }
    }
    { const g = new THREE.SphereGeometry(0.045, 12, 8); g.translate(0, -0.02, -0.31); add(g, 6, eye); }
    { const g = new THREE.BoxGeometry(0.46, 0.006, 0.035); add(g, 3, rot); }
    return { body: mergeGeometries(p), eye: mergeGeometries(eye), rotor: mergeGeometries(rot) };
  })();
  const discMat = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const drones = [], bolts = [];
  function makeDrone(k, slot, n) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(DRONE.body, metalMat)); const eye = new THREE.Mesh(DRONE.eye, metalMat); g.add(eye);
    const rotors = []; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const r = new THREE.Mesh(DRONE.rotor, metalMat); r.position.set(x * 0.42, 0.08, z * 0.42); g.add(r); rotors.push(r);
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), discMat); d.rotation.x = -Math.PI / 2; d.position.copy(r.position); g.add(d); }
    const halo = glow(0xff2a10, 0.6); halo.position.set(0, -0.02, -0.34); halo.material.opacity = 0.6; g.add(halo);
    const strobe = new THREE.Mesh(kindGeom(new THREE.BoxGeometry(0.03, 0.02, 0.03), 2), metalMat); strobe.position.set(0, 0.17, 0.2); g.add(strobe);
    const ang0 = slot / n * TAU + rnd(-0.3, 0.3), r0 = rnd(9, 20), y0 = P.pos.y + rnd(38, 56);
    g.position.set(Math.cos(ang0) * r0, y0, Math.sin(ang0) * r0); scene.add(g);
    const d = { g, eye, halo, strobe, rotors, hp: 3, slot, n, phase: rnd(0, TAU), vel: new V3(0, -12, 0), fire: rnd(2.2, 4.0), charge: -1, dead: -1, spin: rnd(-6, 6), snd: null, rad: rnd(7, 10.5), hgt: rnd(2.2, 4.8) };
    drones.push(d); return d;
  }
  // The first call is shown close up. The lift does not come: a clunk somewhere far off, and the view cuts away from you (black bars close
  // in, top and bottom) to look up the shaft from beside the doors, where a red eye is dropping out of the dark, and the view follows it
  // down; then in close on it as it falls into the frame, brakes, and hangs there in front of you, turns to you, and its eye fills with
  // light; then back to you, turned to face it (it holds its first shot a moment). Later calls just bring the drones.
  const CUT = { A: 1.5, B: 3.3, END: 6.1 };   // seconds after the call: up the shaft; the close-up; back to you
  const BARS = [0, 1].map((i) => { const b = document.createElement('div'); b.style.cssText = 'position:fixed;left:0;right:0;height:0;' + (i ? 'bottom:0;' : 'top:0;') + 'background:#000;z-index:6;pointer-events:none;transition:height .45s ease'; document.body.appendChild(b); return b; });
  const bars = (on) => { for (const b of BARS) b.style.height = on ? '11vh' : '0'; };
  function callLift(k) {
    if (S.lift) return; S.lift = { k, t: 0, spawned: false }; S.wave++; SND.call();
    LAMP.position.copy(btnAt(k)); LAMP.visible = true;
    if (S.wave === 1) { S.cut = { t: 0, lead: null, H: null }; S.adsHeld = false; }
  }
  const _cm = new THREE.Matrix4(), _up = new V3(0, 1, 0);
  function aimCam(pos, target, fov) {
    camera.position.copy(pos); _cm.lookAt(pos, target, _up); camera.quaternion.setFromRotationMatrix(_cm);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
  function cutTick(dt, t) {
    const C = S.cut; if (!C) return;
    C.t += dt; const ct = C.t;
    if (ct < CUT.A) return;   // (still your own view: the button, its lamp, and nothing coming)
    if (!C.bars) { C.bars = true; bars(true); SND.clunk(); }
    const me = chest();
    if (!C.lead) C.lead = drones.find((d) => d.dead < 0) || null;
    const L = C.lead;
    if (ct < CUT.B) {
      // up the shaft: low, beside the doors, looking up past the cables into the dark, following the first red eye down
      const u = (ct - CUT.A) / (CUT.B - CUT.A);
      if (!C.posA) { const out = new V3(P.pos.x, 0, P.pos.z).normalize(); C.posA = me.clone().addScaledVector(out, 0.5).add(new V3(0, -0.6, 0)); C.lookA = L ? L.g.position.clone() : me.clone().add(new V3(0, 30, 0)); }
      if (L) C.lookA.lerp(L.g.position, 1 - Math.exp(-5 * dt));
      aimCam(C.posA.clone().add(new V3(0, ease(u) * 0.2, 0)), C.lookA, lerp(66, 54, ease(u)));
      return;
    }
    if (ct < CUT.END && L && L.dead < 0) {
      // the close-up: it drops into the frame, brakes, hangs there in front of you, and its eye fills with light
      const u = (ct - CUT.B) / (CUT.END - CUT.B);
      if (!C.H) {
        const a = angOf(P.pos.x, P.pos.z) + 0.75, r = Math.max(Math.hypot(P.pos.x, P.pos.z) + 3.4, 8.5);
        C.H = new V3(Math.cos(a) * r, me.y + 1.0, Math.sin(a) * r);
        C.dir = me.clone().sub(C.H).normalize();   // from where it stops toward you
        L.scripted = true; L.vel.set(0, 0, 0); L.charge = -1;
      }
      const k = Math.min(1, u / 0.45), drop = 1 - ease(k);   // falling in, then braking to a stop
      L.g.position.copy(C.H).add(new V3(0, drop * drop * 7 + Math.sin(t * 2.3) * 0.04, 0));
      const side = new V3().crossVectors(C.dir, _up).normalize();
      const cam = C.H.clone().addScaledVector(C.dir, lerp(1.7, 0.95, ease(u))).add(new V3(0, -0.24, 0)).addScaledVector(side, 0.14);
      // facing the lens (and you, behind it), nose up as it brakes, then hanging there, swaying
      const look = cam.clone().sub(L.g.position);
      L.g.rotation.order = 'YXZ'; L.g.rotation.y = Math.atan2(-look.x, -look.z); L.g.rotation.x = 0.42 * Math.sin(Math.PI * k) + Math.sin(t * 1.3) * 0.02; L.g.rotation.z = Math.sin(t * 1.7) * 0.035;
      // its eye: charging over the last part
      const ch = clamp((u - 0.6) / 0.4, 0, 1);
      if (ch > 0 && !C.charged) { C.charged = true; SND.charge(L.g.position); }
      L.halo.scale.setScalar(0.6 + ch * ch * 3.4); L.halo.material.opacity = 0.6 + ch * 1.4;
      const sh = 0.003 + drop * 0.012;   // a hand-held camera, shaken by the rotors' wash as it comes in
      aimCam(cam.add(new V3(Math.sin(t * 13) * sh, Math.sin(t * 17 + 1) * sh, 0)), L.g.localToWorld(new V3(0, -0.02, -0.3)), lerp(46, 36, ease(u)));
      return;
    }
    endCut();
  }
  function endCut() {
    const C = S.cut; if (!C) return; S.cut = null; bars(false);
    const L = C.lead;
    if (L && L.dead < 0) {
      L.scripted = false; L.vel.set(0, 0, 0); L.halo.scale.setScalar(0.6); L.halo.material.opacity = 0.6; L.charge = -1; L.fire = 1.1;
      const e = new V3(P.pos.x, P.pos.y + 1.6, P.pos.z), d = L.g.position.clone().sub(e);   // back to you, turned to face it
      P.yaw = Math.atan2(-d.x, -d.z); P.pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.2, 1.2);
    }
    for (const d of drones) if (d !== L) d.fire = Math.max(d.fire, rnd(1.6, 2.8));
  }
  const _tmp = new V3();
  function droneTick(d, dt, t) {
    if (d.scripted) {   // in the close-up (cutTick moves it)
      for (const r of d.rotors) r.rotation.y += dt * 80; d.strobe.visible = ((t + d.phase) % 1.1) < 0.08;
      if (!d.snd && ac()) d.snd = loopSound('drone'); if (d.snd) d.snd.set(d.g.position, 0.14, 1.1); return;
    }
    if (d.dead >= 0) {
      d.dead += dt; d.vel.y -= 9.8 * dt; d.g.position.addScaledVector(d.vel, dt); d.g.rotation.y += d.spin * dt; d.g.rotation.x += d.spin * 0.3 * dt;
      if (Math.random() < dt * 20) sparks(d.g.position, 2, 2, null);
      if (d.dead > 6) { scene.remove(d.g); d.gone = true; }
      return;
    }
    // where it wants to be: round you, a few metres up, circling slowly; never in the cables or the wall
    const a = d.slot / d.n * TAU + t * 0.22 + Math.sin(t * 0.5 + d.phase) * 0.4, me = chest();
    const want = new V3(me.x + Math.cos(a) * d.rad, me.y + d.hgt + Math.sin(t * 0.9 + d.phase) * 0.8, me.z + Math.sin(a) * d.rad);
    const wr = Math.hypot(want.x, want.z); if (wr < 6.2) want.multiplyScalar(6.2 / Math.max(wr, 0.01)).setY(me.y + d.hgt); if (wr > 32) { want.x *= 32 / wr; want.z *= 32 / wr; }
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
    const near = d.g.position.distanceTo(me) < 30 && S.dead < 0 && !S.cut;
    if (d.charge < 0) { d.fire -= dt; if (d.fire <= 0 && near) { d.charge = 0; SND.charge(d.g.position); } }
    else {
      d.charge += dt; d.halo.scale.setScalar(0.6 + d.charge * 2.4); d.halo.material.opacity = 0.6 + d.charge;
      if (d.charge >= 0.45) {
        d.charge = -1; d.fire = rnd(1.8, 3.3); d.halo.scale.setScalar(0.6); d.halo.material.opacity = 0.6;
        const from = d.g.localToWorld(new V3(0, -0.11, -0.56)), aimAt = me.clone().addScaledVector(P.vel, 0.25 + Math.random() * 0.2);
        const v = aimAt.sub(from).normalize(); v.x += rnd(-0.03, 0.03); v.y += rnd(-0.03, 0.03); v.z += rnd(-0.03, 0.03); v.normalize().multiplyScalar(24);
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
    const p0 = b.m.position.clone(); b.m.position.addScaledVector(b.v, dt); b.life -= dt;
    // hit you: the closest it came on this step, to your chest
    const me = chest(), seg = b.m.position.clone().sub(p0), tt = clamp(me.clone().sub(p0).dot(seg) / Math.max(seg.lengthSq(), 1e-6), 0, 1), cp = p0.clone().addScaledVector(seg, tt);
    const dd = cp.distanceTo(me);
    if (dd < 0.5 && S.dead < 0) { damage(9, p0); b.life = 0; sparks(cp, 8, 3, null); }
    else if (dd < 2 && !b.whizz) { b.whizz = true; SND.whizz(cp); }
    const r = Math.hypot(b.m.position.x, b.m.position.z);
    if (r > 37.5 || r < 4.5) { sparks(b.m.position, 10, 3.5, null); b.life = 0; SND.ricochet(b.m.position); }
    if (b.life <= 0) { scene.remove(b.m); b.gone = true; }
  }
  function hurtDrone(d, p) {
    d.hp -= 1; sparks(p, 14, 4, null); SND.ping(p, false);
    if (d.hp <= 0) { d.dead = 0; d.eye.visible = false; d.halo.visible = false; d.strobe.visible = false; d.vel.multiplyScalar(0.3).add(new V3(rnd(-2, 2), 2, rnd(-2, 2))); sparks(d.g.position, 50, 6, null); SND.boom(d.g.position, false); if (d.snd) { d.snd.stop(); d.snd = null; } }
  }

  /* ================= firing ================= */
  const raySphere = (o, dir, c, r) => { const oc = o.clone().sub(c), b = oc.dot(dir), cc = oc.lengthSq() - r * r, h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : (-b + Math.sqrt(h) > 0 ? 0 : -1); };
  function rayCyl(o, d, R, inside) { const a = d.x * d.x + d.z * d.z, b = 2 * (o.x * d.x + o.z * d.z), c = o.x * o.x + o.z * o.z - R * R, h = b * b - 4 * a * c; if (h < 0 || a < 1e-9) return Infinity; const s = Math.sqrt(h); const t = inside ? (-b + s) / (2 * a) : (-b - s) / (2 * a); return t > 0 ? t : Infinity; }
  function fire() {
    if (!S.has || S.reload >= 0 || S.cool > 0 || S.dead >= 0 || S.draw >= 0) return;
    if (S.mag <= 0) { SND.dry(); S.cool = 0.25; startReload(); return; }
    S.mag--; S.cool = 0.15; S.slide = 1; S.shake = Math.max(S.shake, 0.14); S.bloom = Math.min(2.4, S.bloom + 0.75); showAmmo(); SND.shot();
    // the kick: the gun back and up on its springs, a little to one side; the view snaps up and climbs a little, and comes back
    const adsK = 1 - 0.45 * S.ads; KZ.hit(0.95 * adsK); KP.hit(4.2 * adsK); KY.hit(rnd(-0.7, 0.7)); KR.hit(rnd(-1.6, 1.6) * adsK);
    CP.hit(1.05 * rnd(0.9, 1.1)); CR.hit(rnd(-0.35, 0.35)); S.recP += 2.3 * DEG * 0.3 * rnd(0.85, 1.15); S.recY += rnd(-0.62, 0.62) * DEG * 0.4; S.fovKick = Math.min(3, S.fovKick + 1.2);
    VM.flash.visible = true; VM.flash.material.rotation = Math.random() * TAU; VM.flash.scale.setScalar(0.06 + Math.random() * 0.03); S.flashT = 0.04; S.flashF = 2;
    U.uMuz.value.set(camera.position.x, camera.position.y, camera.position.z, 9);
    ejectShell();
    // the shot: straight down the middle of the view
    const o = camera.getWorldPosition(new V3()), d = camera.getWorldDirection(new V3());
    { // spread: where the round goes inside the crosshair's circle (tight down the sights)
      const sp = spread() * DEG, ang = Math.random() * TAU, r = Math.sqrt(Math.random()) * sp, up = camera.up.clone().applyQuaternion(camera.quaternion), rt = new V3().crossVectors(d, up).normalize(); up.crossVectors(rt, d);
      d.addScaledVector(rt, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r).normalize(); }
    let best = Math.min(rayCyl(o, d, 37.6, true), rayCyl(o, d, 4.45, false), phageHit(o, d), 160), hit = null;
    for (const dr of drones) if (dr.dead < 0) { const t = raySphere(o, d, dr.g.position, 0.5); if (t >= 0 && t < best) { best = t; hit = { dr }; } }
    const p = o.clone().addScaledVector(d, best);
    if (hit && hit.dr) { const kill = hit.dr.hp <= 1; hurtDrone(hit.dr, p); marker(kill ? 'kill' : 'hit'); }
    else if (best < 159) { sparks(p, 7, 3, null); SND.ricochet(p); }
    if (S.mag === 0) S.slideLock = true;
  }
  function startReload() { if (!S.has || S.reload >= 0 || S.mag === MAG || S.dead >= 0) return; S.reload = 0; S.reloadEmpty = S.mag === 0; showAmmo(); }
  function ejectShell() {
    if (!VM.ready) return;
    const m = new THREE.Mesh(shellGeo, shellMat); VM.cam.add(m);
    const port = VM.P.group.localToWorld(new V3(0.012, 0.012, -0.13)); VM.cam.worldToLocal(port); m.position.copy(port);
    VM.shells.push({ m, v: new V3(rnd(0.9, 1.3), rnd(1.1, 1.6), rnd(-0.1, 0.25)), w: new V3(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)), t: 0 });
  }

  /* ================= being hurt ================= */
  function damage(n, from) {
    if (S.dead >= 0) return;
    S.hp -= n; S.hurtT = 1; S.lastHit = 0; S.shake = Math.max(S.shake, 0.9); SND.hurt(); if (from) { dmgFrom = from.clone(); dmgT = 1; } CP.hit(-0.6); CR.hit(rnd(-1, 1));
    if (S.hp <= 0) { S.hp = 0; S.dead = 0; prompt(null); }
  }
  function respawn() {
    S.dead = -1; S.hp = 100; S.hurtT = 0; S.cut = null; bars(false);
    T.respawn();
    for (const d of drones) { scene.remove(d.g); if (d.snd) d.snd.stop(); } drones.length = 0;
    for (const b of bolts) scene.remove(b.m); bolts.length = 0;
    S.lift = null; LAMP.visible = false; S.mag = MAG; S.reload = -1; S.slideLock = false; showAmmo();
  }

  /* ================= input ================= */
  const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());
  canvas.addEventListener('mousedown', (e) => { if (paused() || INTRO.on || S.cut || document.pointerLockElement !== canvas) return; if (e.button === 0) fire(); else if (e.button === 2) S.adsHeld = true; });
  addEventListener('mouseup', (e) => { if (e.button === 2) S.adsHeld = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', () => { S.adsHeld = false; });
  addEventListener('keydown', (e) => {
    if (paused() || INTRO.on || S.cut || e.repeat) return;
    if (e.code === 'KeyR') startReload();
    if (e.code === 'KeyE') { const w = what(); if (w === 'gun') take(); else if (w === 'lift') callLift(P.k); }
  });
  function take() { S.has = true; GROUND.g.visible = false; S.draw = 0; S.mag = MAG; SND.pickup(); XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); }
  // what E would do now
  function what() {
    if (S.dead >= 0) return null;
    const c = camera.position, f = camera.getWorldDirection(new V3());
    if (!S.has) { const d = GROUND.at.clone().sub(c); if (d.length() < 2.3 && d.normalize().dot(f) > 0.8) return 'gun'; }
    if (Math.hypot(P.pos.x, P.pos.z) < R_IN - 0.5) { const b = btnAt(P.k), d = b.clone().sub(c); if (d.length() < 1.7 && d.normalize().dot(f) > 0.85 && !S.lift) return 'lift'; }
    return null;
  }
  function pages() {
    if (!window.SCF_G) return;
    window.SCF_G.setPages(() => {
      const ps = [T.basePage];
      if (S.has) ps.push({ t: 'The pistol', html: '<p>Left click to fire; hold right click to aim down the sights. <kbd>R</kbd> to reload: seventeen rounds a magazine, and there is always another.</p><p>The lift is at the middle, on the platform past each bridge. <kbd>E</kbd> at its panel calls it.</p><p>The great black things on the wall pay you no attention.</p>' });
      else ps.push({ t: 'By the pod', html: '<p>Something is lying on the walkway, a few steps from the open pod.</p><p><kbd>E</kbd> to pick things up.</p>' });
      return ps;
    });
  }
  pages();

  /* ================= how it handles ================= */
  // (after the reference's pistol: sway springs arm 31 rad/s, damping .66, tip 48/.55, inertia 22/.56, the body's step and land springs
  // about 16.5/.53; recoil 2.3 degrees up, .62 to the side, recovering at 8 a second; aim in .13 s, 1.16 times closer)
  const ARMY = new Spring(31, 0.66), ARMP = new Spring(33.5, 0.66), TIPY = new Spring(48, 0.55), TIPP = new Spring(50, 0.55), INX = new Spring(22, 0.56), INZ = new Spring(20.7, 0.56);
  const SPX = new Spring(16.5, 0.53), SPY = new Spring(17.6, 0.53), SPZ = new Spring(16.5, 0.53), SRX = new Spring(16, 0.5), SRY = new Spring(16, 0.5), SRZ = new Spring(14.8, 0.5);
  const KZ = new Spring(30, 0.55), KP = new Spring(26, 0.5), KY = new Spring(24, 0.6), KR = new Spring(24, 0.6);   // the gun's kick
  const CP = new Spring(18, 0.45), CR = new Spring(16, 0.5);                                                     // the view's kick
  const ADS_POSE = { x: 0, y: -0.0217, z: -0.30, rx: 0, ry: 0 }, SHOULDER = new V3(0.02, -0.2, 0.12), ZOOM = 1.16, ADS_T = 0.13;
  const FOV0 = camera.fov;
  // how wide the shots go (degrees): from the hip, wider moving and just after firing; down the sights, tight
  function spread() { const mv = clamp(Math.hypot(P.vel.x, P.vel.z) / 4.6, 0, 1), hip = lerp(1.3, 3.6, mv) + S.bloom + (P.ground ? 0 : 2); return lerp(hip, 0.12 + S.bloom * 0.08, S.ads); }

  /* ================= every frame ================= */
  for (let i = 0; i < PH_AT.length; i++) makePhage(i);
  function tick(dt, t) {
    const live = !INTRO.on;
    // being dead: dark, then awake by the pod again
    if (S.dead >= 0) { S.dead += dt; T.grade.uniforms.uDead.value = ease(S.dead / 1.1); if (S.dead > 2.6) respawn(); }
    else T.grade.uniforms.uDead.value = Math.max(0, T.grade.uniforms.uDead.value - dt * 0.8);
    S.lastHit += dt; if (S.lastHit > 5 && S.hp < 100 && S.dead < 0) S.hp = Math.min(100, S.hp + 9 * dt);
    S.hurtT = Math.max(0, S.hurtT - dt * 1.6);
    T.grade.uniforms.uHurt.value = Math.max(S.hurtT * 0.9, (1 - S.hp / 100) * 0.75);
    // the climbers, the lift, the drones, the bolts, the sparks
    for (const ph of phages) phageTick(ph, dt, t);
    if (S.lift) {
      S.lift.t += dt; LAMP.visible = (S.lift.t % 0.8) < 0.45;
      if (!S.lift.spawned && S.lift.t > (S.cut ? 1.4 : 2.6)) { S.lift.spawned = true; const n = 3 + S.wave; for (let i = 0; i < n; i++) makeDrone(S.lift.k, i, n); }
      if (S.lift.spawned && drones.every((d) => d.dead >= 0)) { S.lift = null; LAMP.visible = false; }
    }
    for (const d of drones) droneTick(d, dt, t); for (let i = drones.length - 1; i >= 0; i--) if (drones[i].gone) drones.splice(i, 1);
    for (const b of bolts) boltTick(b, dt); for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].gone) bolts.splice(i, 1);
    sparkTick(dt);
    U.uMuz.value.w = Math.max(0, U.uMuz.value.w - dt * 160);
    // the prompt
    if (live && !paused() && !S.cut) { const w = what(); prompt(w === 'gun' ? 'Pick up' : w === 'lift' ? 'Call the lift' : null); } else prompt(null);
    // being knocked about: the view shakes
    // the view: its kick and climb coming back, a little roll as you strafe, breathing, the shake of being hit; aiming draws it in
    if (live) {
      S.ads += ((S.adsHeld && S.has && S.reload < 0 && S.dead < 0 && S.draw < 0 && (VM.run || 0) < 0.3 ? 1 : 0) - S.ads) * Math.min(1, dt / (ADS_T * 0.45));
      if (S.ads < 0.002) S.ads = 0;
      S.recP *= Math.exp(-8 * dt); S.recY *= Math.exp(-8 * dt); CP.step(dt); CR.step(dt); S.fovKick = Math.max(0, S.fovKick - dt * 3.2 * Math.max(1, S.fovKick));
      S.bloom = Math.max(0, S.bloom - dt * 3.2);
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
    if (S.has && live && S.dead < 0 && !S.cut) {
      XH.style.display = 'block'; XH.style.opacity = String(Math.max(0, 1 - S.ads * 2.2) * (VM.run > 0.5 ? 0.25 : 1));
      const gap = 3 + Math.tan(spread() * DEG) / Math.tan(camera.fov * DEG / 2) * innerHeight / 2;
      let foe = false; { const o = camera.getWorldPosition(new V3()), d = camera.getWorldDirection(new V3()); for (const dr of drones) if (dr.dead < 0 && raySphere(o, d, dr.g.position, 0.6) >= 0) foe = true; }
      crosshair(gap, foe);
    } else XH.style.display = 'none';
    if (dmgT > 0 && dmgFrom) { dmgT = Math.max(0, dmgT - dt * 0.9); const f = camera.getWorldDirection(new V3()).setY(0).normalize(), d = dmgFrom.clone().sub(camera.position).setY(0).normalize();
      const a = Math.atan2(f.x * d.z - f.z * d.x, f.dot(d)); DMGS.style.transform = `rotate(${a}rad)`; DMGS.style.opacity = String(dmgT); } else DMGS.style.opacity = '0';
    // the pistol in your hands
    S.cool = Math.max(0, S.cool - dt);
    if (S.flashT > 0 || S.flashF > 0) { S.flashT -= dt; S.flashF--; if (S.flashT <= 0 && S.flashF <= 0) VM.flash.visible = false; }
    vmTick(dt, t);
    cutTick(dt, t);   // the first call's close-up: it takes the view over last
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
  function vmTick(dt, t) {
    VM.cam.aspect = camera.aspect;
    { const f = lerp(70, 64, S.ads); if (Math.abs(VM.cam.fov - f) > 0.01) VM.cam.fov = f; VM.cam.updateProjectionMatrix(); }
    VM.rig.visible = S.has && VM.ready && !INTRO.on && S.dead < 0.6 && !S.cut;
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
    S.slide = Math.max(0, S.slide - dt * 16);
    const B = { x: lerp(BASE.x, ADS_POSE.x, ads), y: lerp(BASE.y, ADS_POSE.y, ads), z: lerp(BASE.z, ADS_POSE.z, ads), rx: lerp(BASE.rx, ADS_POSE.rx, ads), ry: lerp(BASE.ry, ADS_POSE.ry, ads) };
    let x = B.x + Math.sin(bob * 0.5) * 0.007 * bk + INX.x * sw + SPX.x, y = B.y - Math.abs(Math.cos(bob * 0.5)) * 0.007 * bk - VMrun * 0.05 + SPY.x + Math.sin(S.breath * 1.55) * 0.0012 * calm * hip, z = B.z + INZ.x * sw + SPZ.x + KZ.x * 0.038;
    let rx = B.rx - VMrun * 0.55 + SRX.x * 0.04 + KP.x * 0.04, ry = B.ry + VMrun * 0.3 + SRY.x * 0.04 + KY.x * 0.03, rz = VMrun * 0.25 + SRZ.x * 0.04 + KR.x * 0.03 + Math.sin(bob * 0.5) * 0.01 * bk;
    // drawing it: up from below
    if (S.draw >= 0) { S.draw += dt / 0.55; const k = ease(S.draw); y -= (1 - k) * 0.22; rx -= (1 - k) * 0.9; rz += (1 - k) * 0.3; if (S.draw >= 1) { S.draw = -1; SRX.hit(-0.6); SPY.hit(0.08); } }
    // reloading: tilt it, the magazine drops out, the left hand goes for another and puts it in, (if it was empty) the slide goes home
    const LH = VM.H.gL, mag = VM.P.mag; LH.position.set(0, 0, 0); mag.position.set(0, 0, 0); mag.visible = true;
    if (S.reload >= 0) {
      S.reload += dt; const r = S.reload, D = S.reloadEmpty ? 1.75 : 1.45;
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
    // spent cases: out of the port to the right, tumbling, gone
    for (let i = VM.shells.length - 1; i >= 0; i--) { const s = VM.shells[i]; s.t += dt; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt; if (s.t > 0.7) { VM.cam.remove(s.m); VM.shells.splice(i, 1); } }
  }
  return {
    tick,
    get frozen() { return S.dead >= 0 || !!S.cut; },
    state: S, phages, drones, fire, take, callLift, respawn, VM,
  };
}
