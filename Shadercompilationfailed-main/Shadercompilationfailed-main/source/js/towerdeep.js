// The lift, and what is under the Black Tower (js/blacktower.js starts it: initDeep, after the fight: js/towercombat.js).
//  - The lift: once the first drones that came for a call are all down, the lift really comes. A light comes down the bundle of cables, the
//    rumble grows, the platform's doors slide open on a lit steel cage. Step in: the gates close and it drops. Through the cage's bars the
//    platforms flash up past you faster and faster, then the car shudders, the light dies, and for a moment there is only the wind.
//  - The Deep: the car comes down out of the ceiling of a hall under the tower, two hundred metres long and fifty high, its walls set from
//    floor to dark with thousands more pods. As you come down, the floodlights on its arches come on one pair at a time, all the way to
//    the far end. Red fluid runs in channels down the floor toward a great gate.
//  - The sleepers wake: down the hall, pods crack and burst, and what was asleep in them drops out, gets up, and runs at you. Three waves;
//    when the last is down the gate grinds open.
//  - The Shepherd: beyond the gate a round chamber with eight pillars, and in its dark dome something that drops down on three legs, twenty
//    metres tall. It sweeps the floor with a beam from its eye (get behind a pillar), stamps where you stand (move; jump its shockwave), and
//    calls more sleepers out of the walls. Its three knees burn: shoot them out and it comes down, its eye open. Shoot the eye.
//  - When it dies a round door in the far wall opens on white light.
// Always through your own eyes: where the view is taken (the car, its arrival), only your head is turned for you.
'use strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { initLevels } from './deeplevels.js';
import { initCrawlerSprites } from './crawlsprite.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const easeOut3 = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const rnd = (a, b) => a + Math.random() * (b - a);
const hash1 = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/* ---------------- measures (metres) ---------------- */
const HALL_W = 12, HALL_H = 48, ARCH0 = -6, ARCH_STEP = 12, N_ARCH = 16;   // half width, height, the first arch, the step, how many
const DEEP_WHITE = /[?&]whitelights\b/.test(location.search);   // the hall's white floodlights (user 2026-12-13: try it without them; ?whitelights = as before)
const GATE_Z = -192, ARENA = new V3(0, 0, -228), ARENA_R = 32, PILLAR_R = 18, PILLAR_W = 1.6, N_PILLAR = 8;
const CAR_Z = 2.0, CAR_TOP = 74;                                            // where the car lands in the hall, and how high it comes in
const archZ = (i) => ARCH0 - ARCH_STEP * i;
const pillarAt = (i) => { const a = (i + 0.5) / N_PILLAR * TAU; return new V3(ARENA.x + Math.cos(a) * PILLAR_R, 0, ARENA.z + Math.sin(a) * PILLAR_R); };
const PILLARS = Array.from({ length: N_PILLAR }, (_, i) => pillarAt(i));

export function initDeep(T) {
  const { scene: towerScene, camera, U, metalMat, kindGeom, P, keys, canvas, COMBAT, grade } = T;
  const { PITCH, TURNS } = T.C;
  const HOOK = COMBAT.hook;
  const S = COMBAT.state;

  /* ================= sound ================= */
  const ac = () => { const a = T.ac(); return a && a.state === 'running' ? a : null; };
  const _cr = new V3(), _cf = new V3();
  function at(pos, vol, verbK) {
    const A = ac(); if (!A) return null;
    const g = A.createGain(); let k = 1, pan = 0;
    if (pos) { const d = pos.distanceTo(camera.position); k = 1 / (1 + d * d * 0.0025); camera.getWorldDirection(_cf); _cr.crossVectors(_cf, camera.up).normalize(); pan = clamp(_cr.dot(_cf.copy(pos).sub(camera.position).normalize()), -1, 1) * 0.8; }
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
  function tone(pos, vol, verbK, type, f0, f1, dur, delay, attack) {
    const A = ac(); if (!A) return; const t = A.currentTime + (delay || 0), g = at(pos, 1, verbK); if (!g) return;
    const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const e = A.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.006)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  // a sound that runs (a rumble, a hum): set(level, pitch, pos) each frame, stop() when done
  function loop(kind) {
    const A = ac(); if (!A) return null;
    const g = A.createGain(); g.gain.value = 0; const pn = A.createStereoPanner ? A.createStereoPanner() : null;
    if (pn) { g.connect(pn); pn.connect(T.out()); } else g.connect(T.out());
    const w = A.createGain(); w.gain.value = 0.5; g.connect(w); w.connect(T.verb());
    const nodes = [], tun = [];
    if (kind === 'rumble') {   // the car in its shaft: a roar of air and steel, its pitch with the speed
      const n = A.createBufferSource(); n.buffer = noiseBuf(3); n.loop = true; const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180; f.Q.value = 0.9; n.connect(f); f.connect(g); n.start(); nodes.push(n); tun.push([f.frequency, 180]);
      const n2 = A.createBufferSource(); n2.buffer = noiseBuf(2); n2.loop = true; const f2 = A.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 900; f2.Q.value = 3; const g2 = A.createGain(); g2.gain.value = 0.25; n2.connect(f2); f2.connect(g2); g2.connect(g); n2.start(); nodes.push(n2); tun.push([f2.frequency, 900]);
      const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 38; const of = A.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 120; const og = A.createGain(); og.gain.value = 0.4; o.connect(of); of.connect(og); og.connect(g); o.start(); nodes.push(o); tun.push([o.frequency, 38]);
    } else if (kind === 'drone') {   // the hall: a low chord, slowly beating
      for (const [f, v] of [[41.2, 0.5], [41.9, 0.5], [61.7, 0.3], [82.4, 0.18], [123.5, 0.06]]) { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lf = A.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 260; const og = A.createGain(); og.gain.value = v; o.connect(lf); lf.connect(og); og.connect(g); o.start(); nodes.push(o); }
    } else if (kind === 'beam') {   // the Shepherd's beam: a tearing buzz
      for (const [f, v] of [[92, 0.4], [93.5, 0.4], [184, 0.25]]) { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = A.createGain(); og.gain.value = v; o.connect(og); og.connect(g); o.start(); nodes.push(o); tun.push([o.frequency, f]); }
      const n = A.createBufferSource(); n.buffer = noiseBuf(2); n.loop = true; const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.8; n.connect(f); f.connect(g); n.start(); nodes.push(n);
    } else if (kind === 'servo') {   // the Shepherd's body: a deep grinding hum
      const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 33; const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; o.connect(f); f.connect(g); o.start(); nodes.push(o); tun.push([o.frequency, 33]);
      const n = A.createBufferSource(); n.buffer = noiseBuf(2); n.loop = true; const nf = A.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 600; nf.Q.value = 2; const ng = A.createGain(); ng.gain.value = 0.3; n.connect(nf); nf.connect(ng); ng.connect(g); n.start(); nodes.push(n);
    }
    return {
      set(level, pitch, pos) {
        let k = 1; if (pos) { const d = pos.distanceTo(camera.position); k = 1 / (1 + d * d * 0.002); if (pn) { camera.getWorldDirection(_cf); _cr.crossVectors(_cf, camera.up).normalize(); pn.pan.value = clamp(_cr.dot(_cf.copy(pos).sub(camera.position).normalize()), -1, 1) * 0.7; } }
        g.gain.setTargetAtTime(level * k, A.currentTime, 0.08);
        if (pitch) for (const [p, base] of tun) p.setTargetAtTime(base * pitch, A.currentTime, 0.1);
      },
      stop() { g.gain.setTargetAtTime(0, A.currentTime, 0.15); setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch (e) {} } g.disconnect(); }, 900); },
    };
  }
  const SND = {
    chunk(pos, delay) { burst(pos, 0.9, 1.6, 0.5, 'lowpass', 500, 0.8, delay, 0.7); tone(pos, 0.7, 1.2, 'sine', 70, 38, 0.45, delay); burst(pos, 0.25, 0.8, 0.06, 'highpass', 2500, 0.7, delay); },
    hum(pos, delay) { tone(pos, 0.05, 0.5, 'sawtooth', 100, 100, 1.4, (delay || 0) + 0.05, 0.3); },
    clunk(pos) { burst(pos, 1.0, 1.0, 0.35, 'lowpass', 300, 0.7); tone(pos, 0.8, 0.8, 'sine', 55, 30, 0.5); burst(pos, 0.4, 0.5, 0.1, 'bandpass', 1400, 1.5); },
    gate(pos) { burst(pos, 0.5, 0.6, 0.2, 'bandpass', 1800, 2); burst(pos, 0.4, 0.4, 0.25, 'bandpass', 900, 2, 0.12); },
    screech(pos) { tone(pos, 0.25, 0.8, 'sawtooth', 2200, 600, 0.9, 0, 0.05); burst(pos, 0.5, 0.9, 0.9, 'bandpass', 3000, 5, 0, 0.9); },
    groan(pos) { tone(pos, 0.4, 1.4, 'sawtooth', 60, 42, 2.2, 0, 0.4); burst(pos, 0.3, 1.2, 2.0, 'bandpass', 380, 4, 0, 0.9); },
    crack(pos) { burst(pos, 0.35, 0.5, 0.05, 'highpass', 3500, 1); burst(pos, 0.25, 0.4, 0.04, 'highpass', 5000, 1, 0.09); tone(pos, 0.06, 0.3, 'sine', 5200, 4100, 0.12, 0.05); },
    shatter(pos) { burst(pos, 0.9, 0.9, 0.5, 'highpass', 2600, 0.7, 0, 0.7); for (let i = 0; i < 6; i++) tone(pos, 0.05, 0.5, 'sine', rnd(3000, 7000), rnd(2000, 4000), 0.25, rnd(0.02, 0.5)); burst(pos, 0.5, 0.6, 0.8, 'lowpass', 500, 0.5, 0.05, 0.8); },
    shriek(pos) { const f = rnd(800, 1300); tone(pos, 0.3, 0.9, 'sawtooth', f, f * 0.45, 0.8, 0, 0.03); tone(pos, 0.2, 0.9, 'square', f * 1.5, f * 0.6, 0.6, 0.02, 0.03); burst(pos, 0.35, 0.7, 0.7, 'bandpass', 2600, 3); },
    thud(pos, k) { burst(pos, 0.25 * k, 0.3, 0.07, 'lowpass', 700, 0.8); },
    swish(pos) { burst(pos, 0.3, 0.2, 0.18, 'bandpass', 1600, 1.2); },
    slash(pos) { burst(pos, 0.5, 0.3, 0.2, 'bandpass', 900, 1); tone(pos, 0.3, 0.2, 'square', 200, 70, 0.2); },
    flesh(pos) { burst(pos, 0.4, 0.2, 0.1, 'lowpass', 900, 1); burst(pos, 0.2, 0.2, 0.06, 'bandpass', 2000, 2, 0.02); },
    gurgle(pos) { tone(pos, 0.18, 0.5, 'sawtooth', 300, 90, 0.7); burst(pos, 0.25, 0.4, 0.6, 'bandpass', 500, 5, 0.05); },
    ping(pos) { tone(pos, 0.3, 0.4, 'sine', 2600 + Math.random() * 1200, 1500, 0.15); burst(pos, 0.4, 0.3, 0.06, 'bandpass', 3200, 1.5); },
    ricochet(pos) { burst(pos, 0.25, 0.4, 0.05, 'bandpass', 2400, 2); tone(pos, 0.06, 0.2, 'sine', 3200, 1800, 0.18, 0.01); },
    // the Shepherd
    horn(pos) { for (const [f, v] of [[46, 0.6], [55, 0.5], [69, 0.35], [92, 0.25], [110, 0.15]]) tone(pos, v, 1.6, 'sawtooth', f * 1.02, f * 0.92, 3.2, 0, 0.25); burst(pos, 0.5, 1.6, 3.0, 'lowpass', 300, 0.5, 0, 0.9); },
    scream(pos) { tone(pos, 0.45, 1.6, 'sawtooth', 900, 240, 2.4, 0, 0.1); tone(pos, 0.35, 1.6, 'sawtooth', 620, 160, 2.6, 0.05, 0.1); burst(pos, 0.6, 1.6, 2.4, 'bandpass', 1400, 2, 0, 0.9); this.horn(pos); },
    step(pos) { burst(pos, 1.2, 1.4, 0.6, 'lowpass', 220, 0.7, 0, 0.8); tone(pos, 0.9, 1.0, 'sine', 48, 26, 0.6); burst(pos, 0.3, 0.6, 0.15, 'bandpass', 900, 1.2); },
    impact(pos) { burst(pos, 1.5, 1.8, 1.8, 'lowpass', 260, 0.6, 0, 0.9); tone(pos, 1.2, 1.4, 'sine', 40, 22, 1.4); burst(pos, 0.6, 1.0, 0.3, 'highpass', 1500, 0.7); for (let i = 0; i < 5; i++) burst(pos, 0.3, 0.8, 0.12, 'bandpass', rnd(600, 2400), 2, rnd(0.1, 0.9)); },
    charge(pos) { tone(pos, 0.25, 0.8, 'sawtooth', 120, 900, 1.5, 0, 0.6); tone(pos, 0.18, 0.8, 'sine', 400, 2600, 1.5, 0, 0.6); },
    boom(pos, big) { burst(pos, big ? 1.6 : 1.0, 1.8, big ? 2.6 : 1.0, 'lowpass', 500, 0.6, 0, 0.9); tone(pos, big ? 1.2 : 0.7, 1.2, 'sine', 70, 24, big ? 1.8 : 0.7); burst(pos, 0.6, 0.8, 0.15, 'highpass', 1800, 0.7); },
    whine(pos) { tone(pos, 0.4, 1.2, 'sawtooth', 200, 2400, 2.4, 0, 2.0); tone(pos, 0.3, 1.2, 'sine', 600, 4800, 2.4, 0, 2.0); },
    glass(pos) { tone(pos, 0.12, 0.6, 'sine', 1900, 1900, 0.8); },
  };

  /* ================= the deep's light ================= */
  // All of it worked out in one shader, as in the tower: the twelve nearest lit lamps (floodlights on the arches, the chamber's ring, the
  // car's lamp, the Shepherd's eye and beam, explosions), the red of the pods from the walls and of the channels in the floor, the muzzle
  // flash, the haze. Lamps' faces and the beams of light under them know from where they stand which arch they belong to (uArch).
  const NL = 12;
  const DU = {
    uTime: U.uTime, uMuz: U.uMuz, uRed: { value: 0 }, uExit: { value: 0 }, uDim: { value: 1 }, uWhite: { value: DEEP_WHITE ? 1 : 0 },
    uArch: { value: new Float32Array(N_ARCH + 2) },   // each arch's lamps (0..1), then the chamber's ring, then the passage's
    uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4()) },
    uLD: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -1, 0, -2)) },
    uLC: { value: Array.from({ length: NL }, () => new THREE.Color()) },
    // past the Shepherd (js/deeplevels.js): another place each level, its own colour, its own air (uZone 1)
    uZone: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) }, uFogC: { value: new THREE.Color(0.01, 0.0035, 0.004) }, uFogK: { value: 1 }, uFall: { value: 0.012 },
  };
  const GLSL_COMMON = `
  uniform float uTime, uRed, uExit, uDim, uWhite; uniform vec4 uMuz; uniform float uArch[${N_ARCH + 2}];
  uniform float uZone, uFogK, uFall; uniform vec3 uTint, uAmb, uFogC;
  float hash2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float hash3(vec3 p){ return hash2(p.xy + p.z * 17.13); }
  float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // which lamps a place belongs to: an arch of the hall, the chamber's ring, the passage
  float archLit(vec3 w){
    if (uZone > 0.5) return 1.0;
    if (w.z < ${(GATE_Z - 6).toFixed(1)}) return uArch[${N_ARCH}];
    if (w.z < ${(GATE_Z + 0.5).toFixed(1)}) return uArch[${N_ARCH + 1}];
    float i = floor((${(-ARCH0).toFixed(1)} - w.z) / ${ARCH_STEP.toFixed(1)} + 0.5); i = clamp(i, 0.0, ${(N_ARCH - 1).toFixed(1)});
    return uArch[int(i)];
  }`;
  const deepMat = new THREE.ShaderMaterial({
    uniforms: DU,
    vertexShader: `
    attribute float aKind; varying vec3 vW, vN, vL, vIC; varying float vK;
    void main(){
      vec4 lp = vec4(position, 1.0); vec3 nn = normal;
      #ifdef USE_INSTANCING
        lp = instanceMatrix * lp; nn = mat3(instanceMatrix) * nn;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vIC = instanceColor;
      #else
        vIC = vec3(0.0);
      #endif
      vL = position; vK = aKind;
      vec4 w = modelMatrix * lp; vN = normalize(mat3(modelMatrix) * nn); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    fragmentShader: GLSL_COMMON + `
    uniform vec4 uLP[${NL}]; uniform vec4 uLD[${NL}]; uniform vec3 uLC[${NL}];
    varying vec3 vW, vN, vL, vIC; varying float vK;
    float beat(vec3 w){ return 0.72 + 0.28 * sin(uTime * 4.5 - w.z * 0.09 + w.y * 0.05); }
    vec3 lightAt(vec3 p, vec3 n, vec3 alb, float shine){
      vec3 v = normalize(cameraPosition - p);
      vec3 c = uZone > 0.5 ? alb * uAmb * (0.55 + 0.45 * n.y) : alb * vec3(0.012, 0.009, 0.010);
      for (int i = 0; i < ${NL}; i++) {
        vec4 L = uLP[i]; if (L.w <= 0.0) continue;
        vec3 d = L.xyz - p; float dd = dot(d, d); vec3 l = d * inversesqrt(dd);
        float att = L.w / (1.0 + dd * (uZone > 0.5 ? uFall : 0.012));
        vec4 S = uLD[i]; float spot = S.w > -1.5 ? smoothstep(S.w, S.w + 0.1, dot(-l, S.xyz)) * 0.92 + 0.08 : 1.0;
        float nl = max(dot(n, l), 0.0); vec3 h = normalize(l + v); float sp = pow(max(dot(n, h), 0.0), 48.0) * shine;
        c += uLC[i] * att * spot * (alb * nl + sp * 0.3);
      }
      // the pods' red, from whichever wall is near; the channels' red, low over the floor
      if (uZone < 0.5) {
      float dw = p.z > ${(GATE_Z - 6).toFixed(1)} ? ${HALL_W.toFixed(1)} - abs(p.x) : ${ARENA_R.toFixed(1)} - length(p.xz - vec2(${ARENA.x.toFixed(1)}, ${ARENA.z.toFixed(1)}));
      vec3 red = vec3(1.0, 0.1, 0.06) * (1.0 + uRed * 0.9 * (0.5 + 0.5 * sin(uTime * 7.0)));
      c += alb * red * 0.4 * exp(-max(dw, 0.0) * 0.32) * beat(p) * (0.4 + 0.6 * max(dot(n, normalize(vec3(-sign(p.x), 0.2, 0.0))), 0.25)) * uDim * mix(0.12, 1.0, archLit(p));
      if (p.z > ${GATE_Z.toFixed(1)}) { float ch = exp(-abs(abs(p.x) - 3.2) * 1.6) * exp(-max(p.y, 0.0) * 0.8); c += alb * vec3(1.0, 0.12, 0.07) * ch * 0.5; }
      }
      // the muzzle flash
      if (uMuz.w > 0.0) { vec3 d = uMuz.xyz - p; float dd = dot(d, d); c += alb * vec3(1.0, 0.75, 0.45) * uMuz.w * 0.12 / (1.0 + dd * 0.5) * max(dot(n, normalize(d)), 0.0); }
      return c;
    }
    vec3 haze(vec3 col, vec3 w, float k){
      float d = length(w - cameraPosition), f = 1.0 - exp(-d * 0.0135 * k * (uZone > 0.5 ? uFogK : 1.0));
      return mix(col, uZone > 0.5 ? uFogC : vec3(0.010, 0.0035, 0.004), f);
    }
    void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float k = floor(vK + 0.5);
      float grime = vnoise(vW * 1.3) * 0.6 + vnoise(vW * 6.1) * 0.4;
      vec3 alb = vec3(0.07) * (0.6 + 0.6 * grime); float shine = 0.6;
      // what gives its own light
      if (k == 2.0) { float on = archLit(vW), wh = vW.z > ${(GATE_Z + 0.5).toFixed(1)} ? uWhite : 1.0;   // (the hall's floodlights: white, or only a dull red ember in them)
        gl_FragColor = vec4(haze(vec3(5.0, 5.2, 5.6) * on * wh + vec3(0.9, 0.06, 0.03) * on * (1.0 - wh) + vec3(0.03), vW, 0.6), 1.0); return; }
      if (k == 5.0) { float bl = step(0.5, fract(uTime * 0.6 + hash2(floor(vW.xz * 2.0)))); gl_FragColor = vec4(haze(vec3(3.0, 0.15, 0.08) * (0.2 + 0.8 * bl), vW, 0.6), 1.0); return; }
      if (k == 6.0) { gl_FragColor = vec4(haze(vec3(5.0, 0.35, 0.12), vW, 0.6), 1.0); return; }
      if (k == 9.0) {   // the channels: red fluid running toward the gate
        float fl = vnoise(vec3(vW.x * 3.0, 0.0, vW.z * 0.8 + uTime * 2.2)) * 0.6 + vnoise(vec3(vW.x * 9.0, 1.0, vW.z * 3.0 + uTime * 5.0)) * 0.4;
        vec3 c = vec3(1.6, 0.16, 0.08) * (0.55 + 0.9 * fl) * (1.0 + uRed); gl_FragColor = vec4(haze(c, vW, 0.6), 1.0); return; }
      if (k == 10.0) { gl_FragColor = vec4(vec3(4.0, 3.2, 2.4), 1.0); return; }
      if (k == 11.0) { gl_FragColor = vec4(vec3(6.0, 6.0, 6.4) * uExit + vec3(0.01), 1.0); return; }
      if (k == 13.0) {   // a screen: cold light, scan lines, now and then a jump
        float sl = 0.7 + 0.3 * sin(vW.y * 80.0 - uTime * 3.0), fl = 0.8 + 0.2 * step(0.3, hash2(vec2(floor(uTime * 9.0), floor(vW.x + vW.z * 3.0))));
        gl_FragColor = vec4(haze(vec3(0.3, 1.5, 1.8) * sl * fl, vW, 0.6), 1.0); return; }
      if (k == 16.0) { gl_FragColor = vec4(haze(vec3(5.0, 3.3, 1.5), vW, 0.6), 1.0); return; }   // a warm lamp's face
      if (k == 7.0) {   // a pod: glass full of red, somebody curled up in it; brighter (and flickering) when it is about to break
        vec2 q = vL.xy; float fig = 1.0;
        fig = min(fig, length((q - vec2(0.05, 0.45)) / vec2(0.15, 0.17)) - 1.0);
        fig = min(fig, length((q - vec2(0.0, -0.05)) / vec2(0.24, 0.42)) - 1.0);
        fig = min(fig, length((q - vec2(0.12, -0.55)) / vec2(0.2, 0.3)) - 1.0);
        float body = smoothstep(0.15, -0.1, fig);
        float b = beat(vW) * (1.0 + uRed * 0.5 * (0.5 + 0.5 * sin(uTime * 7.0)));
        float crack = vIC.x; b *= 1.0 + crack * (1.5 + 1.5 * step(0.5, hash2(vec2(floor(uTime * 24.0), vW.z))));
        vec3 c = vec3(0.34, 0.028, 0.018) * (0.3 + 0.7 * smoothstep(-1.2, 1.0, q.y)) * b * (1.0 - 0.88 * body) * uDim * mix(0.1, 1.0, archLit(vW));
        float fr = pow(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 3.0); c += vec3(0.5, 0.16, 0.14) * fr * 0.25;
        gl_FragColor = vec4(haze(c, vW, 0.8), 1.0); return; }
      // what is lit
      if (k == 0.0) {   // grating, wet
        float u = vW.x / 0.05, w = fwidth(u); float slot = smoothstep(0.35, 0.45, abs(fract(u) - 0.5)); slot = mix(slot, 0.4, clamp(w * 3.0 - 0.2, 0.0, 1.0));
        alb = mix(vec3(0.075), vec3(0.008), 1.0 - slot) * (0.6 + 0.4 * grime); shine = 1.8;
      } else if (k == 1.0) { alb = vec3(0.065, 0.064, 0.068) * (0.55 + 0.7 * grime); shine = 0.8; }
      else if (k == 3.0) { alb = vec3(0.03, 0.028, 0.03) * (0.8 + 0.4 * grime); shine = 0.5; }
      else if (k == 4.0) {   // concrete: stained, wet streaks down the walls, a grid of slabs on the floor
        alb = vec3(0.062, 0.058, 0.056) * (0.45 + 0.8 * grime); shine = 0.3;
        if (n.y > 0.5) { vec2 g = abs(fract(vW.xz / 3.0) - 0.5); float seam = smoothstep(0.485, 0.5, max(g.x, g.y)); alb *= 1.0 - 0.6 * seam; shine = 1.2 * (0.4 + 0.6 * smoothstep(0.4, 0.7, vnoise(vW * 0.35))); }
        else { float st = smoothstep(0.55, 0.9, vnoise(vec3(vW.x * 3.0 + vW.z * 3.0, vW.y * 0.15, 0.0))); alb *= 1.0 - 0.45 * st; shine += st * 0.8; }
      } else if (k == 8.0) {   // skin: grey, thin, wet, streaked with the red fluid it slept in
        float st = smoothstep(0.5, 0.78, vnoise(vec3(vL.x * 9.0, vL.y * 2.5, vL.z * 9.0)) * 0.7 + vnoise(vL * 23.0) * 0.3);
        alb = mix(vec3(0.115, 0.095, 0.092) * (0.7 + 0.5 * grime), vec3(0.16, 0.012, 0.008), st) * (uZone > 0.5 ? 0.5 : 1.0); shine = (1.5 + st) * (uZone > 0.5 ? 0.3 : 1.0); }
      else if (k == 12.0) {   // hazard stripes, black and yellow, worn
        float sx = step(0.5, fract((vW.x + vW.y + vW.z) * 1.6)); alb = mix(vec3(0.012, 0.011, 0.01), vec3(0.24, 0.17, 0.02), sx) * (0.55 + 0.6 * grime); shine = 0.7; }
      else if (k == 14.0) {   // tiles, with their seams
        vec2 tq = n.y > 0.5 || n.y < -0.5 ? vW.xz : (abs(n.x) > 0.5 ? vW.zy : vW.xy); vec2 g = abs(fract(tq / 0.6) - 0.5); float seam = smoothstep(0.45, 0.5, max(g.x, g.y));
        alb = vec3(0.085, 0.088, 0.092) * (0.8 + 0.35 * grime) * (1.0 - 0.6 * seam); shine = 1.1; }
      else if (k == 15.0) {   // wood: planks, grain
        float gr = vnoise(vec3(vW.x * 0.7 + vW.z * 0.7, vW.y * 16.0, (vW.x - vW.z) * 0.4)); float pl = smoothstep(0.42, 0.5, abs(fract(vW.y / 0.3) - 0.5));
        alb = vec3(0.14, 0.08, 0.042) * (0.6 + 0.6 * gr) * (0.8 + 0.3 * grime) * (1.0 - 0.5 * pl); shine = 0.35; }
      if (uZone > 0.5) alb *= uTint;
      vec3 col = lightAt(vW, n, alb, shine);
      gl_FragColor = vec4(haze(col, vW, 1.0), 1.0);
    }`,
  });
  deepMat.extensions.derivatives = true;
  // the sleepers are drawings now (js/crawlsprite.js: twelve poses, always facing you, with a body behind); ?oldhusk: the old bodies
  const CRAWL = /[?&]oldhusk\b/.test(location.search) ? null : initCrawlerSprites(deepMat, DU);
  // light that hangs in the air under each lamp (merged cones, each knowing its lamp: aIdx)
  const rayMat = new THREE.ShaderMaterial({
    uniforms: DU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `
    uniform float uArch[${N_ARCH + 2}]; attribute float aIdx, aT; varying float vOn, vT; varying vec3 vW, vN;
    void main(){ vOn = aIdx < -0.5 ? 1.0 : uArch[int(aIdx + 0.5)]; vT = aT; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
    uniform float uTime; varying float vOn, vT; varying vec3 vW, vN;
    float hash2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      if (vOn <= 0.0) discard;
      vec3 v = normalize(cameraPosition - vW); float edge = pow(abs(dot(normalize(vN), v)), 1.6);
      float a = edge * (1.0 - vT) * (0.35 + 0.65 * smoothstep(0.0, 0.08, vT)) * vOn;
      float d = length(vW - cameraPosition); a *= smoothstep(1.5, 8.0, d) * exp(-d * 0.006);
      a *= 0.85 + 0.15 * sin(vW.y * 1.7 + uTime * 0.7 + vW.x);
      gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * a * 0.034, 1.0);
    }`,
  });

  /* ================= a little geometry kit ================= */
  class Kit {
    constructor() { this.P = []; this.N = []; this.K = []; }
    tri(a, b, c, k) { const e1 = new V3().subVectors(b, a), e2 = new V3().subVectors(c, a), n = new V3().crossVectors(e1, e2).normalize(); for (const v of [a, b, c]) { this.P.push(v.x, v.y, v.z); this.N.push(n.x, n.y, n.z); this.K.push(k); } }
    quad(a, b, c, d, hint, k) { const n = new V3().crossVectors(new V3().subVectors(b, a), new V3().subVectors(d, a)); if (n.dot(hint) < 0) { this.tri(a, d, c, k); this.tri(a, c, b, k); } else { this.tri(a, b, c, k); this.tri(a, c, d, k); } }
    box(c, ax, ay, hx, hy, hz, k) {
      const az = new V3().crossVectors(ax, ay).normalize(), X = ax.clone().multiplyScalar(hx), Y = ay.clone().multiplyScalar(hy), Z = az.clone().multiplyScalar(hz);
      const Pp = (sx, sy, sz) => c.clone().addScaledVector(X, sx).addScaledVector(Y, sy).addScaledVector(Z, sz);
      for (const [N, s] of [[ax, 0], [ay, 1], [az, 2]]) for (const sg of [1, -1]) {
        const pts = []; for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(s === 0 ? Pp(sg, u, w) : s === 1 ? Pp(u, sg, w) : Pp(u, w, sg));
        this.quad(pts[0], pts[1], pts[2], pts[3], N.clone().multiplyScalar(sg), k);
      }
    }
    abox(x0, y0, z0, x1, y1, z1, k) { this.box(new V3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), new V3(1, 0, 0), new V3(0, 1, 0), Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2, k); }
    beam(p0, p1, w, h, k) { const ax = new V3().subVectors(p1, p0), L = ax.length(); ax.divideScalar(L); const up = Math.abs(ax.y) > 0.95 ? new V3(1, 0, 0) : new V3(0, 1, 0); const ay = up.addScaledVector(ax, -ax.dot(up)).normalize(); this.box(p0.clone().add(p1).multiplyScalar(0.5), ax, ay, L / 2, h / 2, w / 2, k); }
    geo(g, k) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { this.P.push(p.getX(i), p.getY(i), p.getZ(i)); this.N.push(n.getX(i), n.getY(i), n.getZ(i)); this.K.push(k); } }
    take() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.K, 1)); this.P = []; this.N = []; this.K = []; return g; }
  }
  const UPV = new V3(0, 1, 0), XV = new V3(1, 0, 0), ZV = new V3(0, 0, 1);

  /* ================= the deep: its scene ================= */
  const deep = new THREE.Scene(); deep.background = new THREE.Color(0x020101);
  const LAMPS = [];   // { p, dir, cos, col, I, idx (which uArch), flick }
  const RAYS = { P: [], N: [], I: [], T: [] };
  function lamp(p, target, idx, I, cos, col) {
    if (!DEEP_WHITE && idx < N_ARCH) { LAMPS.push({ p, dir: null, cos: -2, col: new THREE.Color(1.0, 0.16, 0.10), I: I * 0.30, idx }); return; }   // (no white floodlights in the hall: a weak red glow from each, no beam in the air)
    const dir = target ? target.clone().sub(p).normalize() : null;
    LAMPS.push({ p, dir, cos: cos || 0.86, col: col || new THREE.Color(1.0, 0.9, 0.78), I, idx });
    if (target) {   // its beam of light in the air
      const L = p.distanceTo(target) * 0.97, g = new THREE.CylinderGeometry(0.35, Math.tan(Math.acos(cos || 0.86)) * L * 0.62, L, 20, 6, true);
      g.translate(0, -L / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), dir); g.applyQuaternion(q); g.translate(p.x, p.y, p.z);
      const ng = g.toNonIndexed(), pp = ng.attributes.position, nn = ng.attributes.normal;
      for (let i = 0; i < pp.count; i++) { const v = new V3(pp.getX(i), pp.getY(i), pp.getZ(i)); RAYS.P.push(v.x, v.y, v.z); RAYS.N.push(nn.getX(i), nn.getY(i), nn.getZ(i)); RAYS.I.push(idx); RAYS.T.push(clamp(v.distanceTo(p) / L, 0, 1)); }
    }
  }
  const K = new Kit();
  /* the hall */
  {
    const z0 = 6, z1 = GATE_Z;
    // the floor: concrete slabs, a walkway of grating down the middle, a channel of red fluid down each side of it
    K.quad(new V3(-HALL_W, 0, z0), new V3(HALL_W, 0, z0), new V3(HALL_W, 0, z1), new V3(-HALL_W, 0, z1), UPV, 4);
    K.quad(new V3(-2.2, 0.03, z0 - 4), new V3(2.2, 0.03, z0 - 4), new V3(2.2, 0.03, z1), new V3(-2.2, 0.03, z1), UPV, 0);
    for (const s of [-1, 1]) { K.beam(new V3(s * 2.25, 0.03, z0 - 4), new V3(s * 2.25, 0.03, z1), 0.1, 0.07, 1);
      K.quad(new V3(s * 2.95, 0.01, z0 - 4), new V3(s * 3.45, 0.01, z0 - 4), new V3(s * 3.45, 0.01, z1), new V3(s * 2.95, 0.01, z1), UPV, 9);
      for (const x of [2.92, 3.48]) K.beam(new V3(s * x, 0.04, z0 - 4), new V3(s * x, 0.04, z1), 0.07, 0.08, 1); }
    // the walls (the pods stand in front of them), the ceiling, the end behind the car (with the hole the car comes down through)
    for (const s of [-1, 1]) K.quad(new V3(s * HALL_W, 0, z0), new V3(s * HALL_W, HALL_H, z0), new V3(s * HALL_W, HALL_H, z1), new V3(s * HALL_W, 0, z1), new V3(-s, 0, 0), 4);
    K.quad(new V3(-HALL_W, HALL_H, z0), new V3(-1.3, HALL_H, z0), new V3(-1.3, HALL_H, z1), new V3(-HALL_W, HALL_H, z1), new V3(0, -1, 0), 4);
    K.quad(new V3(1.3, HALL_H, z0), new V3(HALL_W, HALL_H, z0), new V3(HALL_W, HALL_H, z1), new V3(1.3, HALL_H, z1), new V3(0, -1, 0), 4);
    K.quad(new V3(-1.3, HALL_H, 0.4), new V3(1.3, HALL_H, 0.4), new V3(1.3, HALL_H, z1), new V3(-1.3, HALL_H, z1), new V3(0, -1, 0), 4);
    K.quad(new V3(-1.3, HALL_H, z0), new V3(1.3, HALL_H, z0), new V3(1.3, HALL_H, 3.8), new V3(-1.3, HALL_H, 3.8), new V3(0, -1, 0), 4);
    K.quad(new V3(-HALL_W, 0, z0), new V3(HALL_W, 0, z0), new V3(HALL_W, HALL_H, z0), new V3(-HALL_W, HALL_H, z0), new V3(0, 0, -1), 4);
    // the shaft above the hole, and the car's guide: a steel lattice tower from the floor up into it
    for (const [x0, z0b, x1, z1b] of [[-1.3, 0.4, 1.3, 0.4], [-1.3, 3.8, 1.3, 3.8], [-1.3, 0.4, -1.3, 3.8], [1.3, 0.4, 1.3, 3.8]]) {
      const a = new V3(x0, HALL_H, z0b), b = new V3(x1, HALL_H, z1b), c = new V3(x1, CAR_TOP + 6, z1b), d = new V3(x0, CAR_TOP + 6, z0b); K.quad(a, b, c, d, new V3((x0 + x1) / 2 === 0 ? 0 : -Math.sign(x0), 0, z0b === z1b ? (z0b < 2 ? 1 : -1) : 0), 4); }
    for (const x of [-0.95, 0.95]) for (const z of [3.05, 3.65]) K.beam(new V3(x, 0, z), new V3(x, CAR_TOP + 6, z), 0.16, 0.16, 1);
    for (let y = 1.5; y < CAR_TOP; y += 3) { K.beam(new V3(-0.95, y, 3.05), new V3(0.95, y + 1.5, 3.05), 0.07, 0.07, 1); K.beam(new V3(0.95, y + 1.5, 3.05), new V3(-0.95, y + 3, 3.05), 0.07, 0.07, 1); K.beam(new V3(-0.95, y, 3.65), new V3(-0.95, y + 1.5, 3.05), 0.06, 0.06, 1); K.beam(new V3(0.95, y, 3.65), new V3(0.95, y + 1.5, 3.05), 0.06, 0.06, 1); }
    for (const x of [-0.78, 0.78]) K.beam(new V3(x, 0, 2.86), new V3(x, CAR_TOP + 6, 2.86), 0.09, 0.12, 1);   // the rails
    K.abox(-1.6, 0, 1.0, 1.6, 0.12, 3.9, 1);   // the pit the car sets down in
    // the arches: a pair of great columns, and over them a pointed arch of steel, lost in the dark at the top
    for (let i = 0; i < N_ARCH; i++) {
      const z = archZ(i);
      for (const s of [-1, 1]) {
        K.abox(s * 10.2, 0, z - 1.2, s * HALL_W, 33, z + 1.2, 4); K.abox(s * 9.9, 0, z - 1.4, s * 10.5, 1.2, z + 1.4, 4);
        K.abox(s * 9.8, 32.6, z - 1.5, s * HALL_W, 34.2, z + 1.5, 1);
        for (let y = 4; y < 32; y += 7) K.abox(s * 10.05, y, z - 1.3, s * 10.25, y + 0.35, z + 1.3, 1);
        const p0 = new V3(s * 11.0, 34, z), p1 = new V3(s * 10.4, 44.5, z), p2 = new V3(0, 47.6, z); let prev = p0;
        for (let j = 1; j <= 9; j++) { const u = j / 9, a = p0.clone().multiplyScalar((1 - u) * (1 - u)).addScaledVector(p1, 2 * u * (1 - u)).addScaledVector(p2, u * u); K.beam(prev, a, 1.6, 1.3, 1); prev = a; }
        // the floodlight on the column: a heavy housing, its face aimed down across the hall
        const lp = new V3(s * 9.7, 23.6, z), tgt = new V3(-s * 2.5, 0, z - 2.5);
        K.abox(s * 9.75, 23.1, z - 0.7, s * 10.25, 24.3, z + 0.7, 1);
        { const g = new THREE.BoxGeometry(0.1, 0.9, 1.2); g.rotateZ(s * 0.75); g.translate(lp.x, lp.y, lp.z); K.geo(g, 2); }
        lamp(lp, tgt, i, 6.5, 0.88);
        // small red lights up the column
        for (let y = 2.5; y < 32; y += 6) K.abox(s * 10.12, y, z + 1.22, s * 10.22, y + 0.1, z + 1.3, 5);
      }
      // a catwalk across at every other arch, high up
      if (i % 2 === 1) { K.abox(-10.2, 29.6, z - 1.1, 10.2, 29.8, z + 1.1, 0); for (const sz of [-1, 1]) { K.beam(new V3(-10.2, 30.9, z + sz * 1.05), new V3(10.2, 30.9, z + sz * 1.05), 0.06, 0.06, 1); for (let x = -9; x <= 9; x += 3) K.beam(new V3(x, 29.8, z + sz * 1.05), new V3(x, 30.9, z + sz * 1.05), 0.05, 0.05, 1); } K.beam(new V3(-10.2, 29.3, z), new V3(10.2, 29.3, z), 0.25, 0.4, 1); }
      // cables slung between the arches, sagging
      for (let c = 0; c < 3; c++) { const zz = z - 2 - c * 3.3, x0 = -9 + c * 2, x1 = 9 - c * 3, sag = 5 + c * 2;
        const cv = new THREE.CatmullRomCurve3([new V3(x0, 45, zz), new V3((x0 + x1) / 2 - 2, 45 - sag, zz - 1), new V3(x1, 44, zz - 2)]); K.geo(new THREE.TubeGeometry(cv, 16, 0.12, 5), 3); }
    }
    // the gate's wall, its frame and machinery; the passage behind it
    K.quad(new V3(-HALL_W, 0, z1), new V3(-5.2, 0, z1), new V3(-5.2, HALL_H, z1), new V3(-HALL_W, HALL_H, z1), new V3(0, 0, 1), 4);
    K.quad(new V3(5.2, 0, z1), new V3(HALL_W, 0, z1), new V3(HALL_W, HALL_H, z1), new V3(5.2, HALL_H, z1), new V3(0, 0, 1), 4);
    K.quad(new V3(-5.2, 17, z1), new V3(5.2, 17, z1), new V3(5.2, HALL_H, z1), new V3(-5.2, HALL_H, z1), new V3(0, 0, 1), 4);
    for (const s of [-1, 1]) { K.abox(s * 5.2, 0, z1 - 0.2, s * 6.6, 18.4, z1 + 1.2, 1); for (let y = 2; y < 18; y += 2.2) K.abox(s * 6.5, y, z1 + 0.3, s * 7.4, y + 0.9, z1 + 1.0, 1); }
    K.abox(-6.6, 17, z1 - 0.2, 6.6, 19.4, z1 + 1.4, 1); for (let x = -5.5; x <= 5.5; x += 1.1) K.abox(x - 0.18, 19.4, z1 + 0.2, x + 0.18, 21.5, z1 + 0.9, 3);
    for (const s of [-1, 1]) { K.quad(new V3(s * 5.2, 0, z1), new V3(s * 5.2, 17, z1), new V3(s * 5.2, 17, z1 - 6.5), new V3(s * 5.2, 0, z1 - 6.5), new V3(-s, 0, 0), 4); }
    K.quad(new V3(-5.2, 17, z1), new V3(5.2, 17, z1), new V3(5.2, 17, z1 - 6.5), new V3(-5.2, 17, z1 - 6.5), new V3(0, -1, 0), 4);
    K.quad(new V3(-5.2, 0, z1), new V3(5.2, 0, z1), new V3(5.2, 0, z1 - 6.5), new V3(-5.2, 0, z1 - 6.5), UPV, 0);
    for (const s of [-1, 1]) { lamp(new V3(s * 4.9, 14, z1 - 3), new V3(0, 0, z1 - 3.5), N_ARCH + 1, 4, 0.8); K.abox(s * 4.75, 13.6, z1 - 3.5, s * 5.2, 14.4, z1 - 2.5, 1); { const g = new THREE.BoxGeometry(0.06, 0.6, 0.8); g.rotateZ(s * 0.8); g.translate(s * 4.8, 13.9, z1 - 3); K.geo(g, 2); } }
  }
  /* the chamber */
  {
    const C = ARENA, R = ARENA_R, NS = 120, aIn = Math.PI / 2, aOut = -Math.PI / 2;
    const inDoor = (a, y) => (Math.abs(wrapPi(a - aIn)) < 0.165 && y < 17) || (Math.abs(wrapPi(a - aOut)) < 0.235 && y < 17.2);
    for (let i = 0; i < NS; i++) {
      const a0 = i / NS * TAU, a1 = (i + 1) / NS * TAU, p = (a, r, y) => new V3(C.x + Math.cos(a) * r, y, C.z + Math.sin(a) * r);
      // the floor: concrete, two rings of grating, the hatch in the middle
      for (const [r0, r1, k] of [[5.5, 13, 4], [13, 15.5, 0], [15.5, 26, 4], [26, 27.5, 0], [27.5, R, 4]]) K.quad(p(a0, r0, 0), p(a0, r1, 0), p(a1, r1, 0), p(a1, r0, 0), UPV, k);
      K.quad(p(a0, 0, 0.05), p(a0, 5.5, 0.05), p(a1, 5.5, 0.05), p(a1, 0, 0.05), UPV, 1);
      if (i % 10 === 0) K.beam(p(a0, 0.6, 0.08), p(a0, 5.4, 0.08), 0.12, 0.06, 3);
      // the wall, in bands, open at the two doors; the dome over it
      for (let y = 0; y < 60; y += 4) { const amid = (a0 + a1) / 2; if (inDoor(amid, y + 2)) continue; K.quad(p(a0, R, y), p(a1, R, y), p(a1, R, y + 4), p(a0, R, y + 4), new V3(-Math.cos(amid), 0, -Math.sin(amid)), 4); }
      for (let j = 0; j < 8; j++) { const t0 = j / 8 * Math.PI / 2, t1 = (j + 1) / 8 * Math.PI / 2, r0 = Math.cos(t0) * R, r1 = Math.cos(t1) * R, y0 = 60 + Math.sin(t0) * R * 0.6, y1 = 60 + Math.sin(t1) * R * 0.6;
        K.quad(p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1), new V3(-Math.cos(a0), -1, -Math.sin(a0)), 4); }
      if (i % 5 === 0) K.beam(p(a0, R - 0.4, 0), p(a0, R - 0.4, 60), 0.5, 0.6, 1);
      if (i % 20 === 10) for (let y = 3; y < 58; y += 5) K.abox(C.x + Math.cos(a0) * (R - 0.75) - 0.06, y, C.z + Math.sin(a0) * (R - 0.75) - 0.06, C.x + Math.cos(a0) * (R - 0.75) + 0.06, y + 0.1, C.z + Math.sin(a0) * (R - 0.75) + 0.06, 5);
    }
    // the door you come in by: a deep frame; the round door out: a great ring
    { const g = new THREE.TorusGeometry(8.4, 0.9, 10, 64); g.translate(C.x, 8.6, C.z - R + 0.4); K.geo(g, 1); }
    { const g = new THREE.TorusGeometry(9.6, 0.4, 8, 64); g.translate(C.x, 8.6, C.z - R + 0.2); K.geo(g, 1); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.box(new V3(C.x + Math.cos(a) * 9.2, 8.6 + Math.sin(a) * 9.2, C.z - R + 0.1), new V3(Math.cos(a), Math.sin(a), 0), ZV, 0.9, 0.35, 0.5, 1); }
    // the pillars, banded in steel
    for (const pc of PILLARS) {
      { const g = new THREE.CylinderGeometry(PILLAR_W, PILLAR_W * 1.05, 58, 20, 1, true); g.translate(pc.x, 29, pc.z); K.geo(g, 4); }
      K.abox(pc.x - 2.1, 0, pc.z - 2.1, pc.x + 2.1, 1.4, pc.z + 2.1, 4);
      for (const y of [1.6, 7, 15, 26, 40]) { const g = new THREE.TorusGeometry(PILLAR_W + 0.05, 0.16, 6, 24); g.rotateX(Math.PI / 2); g.translate(pc.x, y, pc.z); K.geo(g, 1); }
      K.abox(pc.x - 0.05, 2.5, pc.z - 0.05, pc.x + 0.05, 52, pc.z + 0.05, 3);
    }
    // the ring of lamps round the chamber's wall, aimed at the middle
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU + 0.2; if (Math.abs(wrapPi(a - aIn)) < 0.3 || Math.abs(wrapPi(a - aOut)) < 0.3) continue;
      const lp = new V3(C.x + Math.cos(a) * (R - 1.2), 14, C.z + Math.sin(a) * (R - 1.2)); lamp(lp, new V3(C.x + Math.cos(a) * 6, 0, C.z + Math.sin(a) * 6), N_ARCH, 10, 0.86);
      K.box(new V3(C.x + Math.cos(a) * (R - 0.8), 14, C.z + Math.sin(a) * (R - 0.8)), new V3(Math.cos(a), 0, Math.sin(a)), UPV, 0.6, 0.7, 0.8, 1);
      { const g = new THREE.BoxGeometry(0.1, 0.9, 1.3); g.rotateZ(-0.7); g.rotateY(-a); g.translate(lp.x, lp.y, lp.z); K.geo(g, 2); } }
    // the light beyond the round door (white when it opens)
    { const g = new THREE.CircleGeometry(8.2, 48); g.translate(C.x, 8.6, C.z - R - 0.5); K.geo(g, 11); }
  }
  const staticMesh = new THREE.Mesh(K.take(), deepMat); staticMesh.frustumCulled = false; deep.add(staticMesh);
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(RAYS.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(RAYS.N, 3)); g.setAttribute('aIdx', new THREE.Float32BufferAttribute(RAYS.I, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(RAYS.T, 1));
    const m = new THREE.Mesh(g, rayMat); m.frustumCulled = false; m.renderOrder = 5; deep.add(m); }

  /* the pods: thousands of them up the walls, in two instanced meshes (the glass, which can break; the steel round it, which stays) */
  const POD = (() => {
    const glass = new THREE.CapsuleGeometry(0.52, 1.15, 3, 10); const gk = kindGeom(glass, 7);
    const fk = new Kit();
    for (const y of [-1.12, 1.12]) { const g = new THREE.TorusGeometry(0.56, 0.07, 6, 14); g.rotateX(Math.PI / 2); g.translate(0, y, 0); fk.geo(g, 1); }
    fk.abox(-0.7, -1.45, -0.72, 0.7, 1.45, -0.55, 1); fk.abox(-0.7, -1.45, -0.6, 0.7, -1.2, 0.2, 1); fk.abox(-0.7, 1.2, -0.6, 0.7, 1.45, 0.2, 1);
    { const g = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6); g.rotateX(Math.PI / 2); g.translate(0.35, 1.3, -0.1); fk.geo(g, 3); }
    { const g = new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6); g.rotateX(Math.PI / 2); g.translate(-0.3, -1.3, -0.1); fk.geo(g, 3); }
    return { glass: gk, frame: fk.take() };
  })();
  const PODS = [];   // { p, n (out into the room), row, broken, glass, gi (which block draws its glass, and where in it) }
  {
    const add = (p, n, row) => PODS.push({ p, n, row, broken: false, glass: null, gi: 0 });
    for (const s of [-1, 1]) for (let z = 3.6; z > GATE_Z + 1.5; z -= 1.55) {
      if (Array.from({ length: N_ARCH }, (_, i) => archZ(i)).some((az) => Math.abs(z - az) < 1.75)) continue;
      for (let r = 0; r < 14; r++) add(new V3(s * 11.3, 1.55 + r * 3.1, z), new V3(-s, 0, 0), r);
    }
    const C = ARENA;
    for (let a = 0; a < TAU; a += 1.6 / 31.2) {
      const ain = Math.abs(wrapPi(a - Math.PI / 2)), aout = Math.abs(wrapPi(a + Math.PI / 2));
      if (ain < 0.24) continue;
      for (let r = 0; r < 17; r++) { const y = 1.55 + r * 3.1; if (aout < 0.31 && y < 19.5) continue; add(new V3(C.x + Math.cos(a) * 31.2, y, C.z + Math.sin(a) * 31.2), new V3(-Math.cos(a), 0, -Math.sin(a)), r); }
    }
  }
  // drawn in blocks (a side of the hall between a few arches, a slice of the chamber's wall), so that the ones behind you cost nothing:
  // pd.glass is the block a pod's glass is in, pd.gi its place there
  {
    const blocks = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new V3(1, 1, 1), off = new THREE.Color(0, 0, 0);
    for (const pd of PODS) {
      const key = pd.p.z > GATE_Z ? (pd.p.x < 0 ? 'L' : 'R') + Math.floor(-pd.p.z / 24) : 'C' + Math.floor((wrapPi(Math.atan2(pd.p.z - ARENA.z, pd.p.x - ARENA.x)) + Math.PI) / TAU * 11.999);
      if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(pd);
    }
    for (const list of blocks.values()) {
      const glass = new THREE.InstancedMesh(POD.glass, deepMat, list.length), frame = new THREE.InstancedMesh(POD.frame, deepMat, list.length);
      list.forEach((pd, i) => { pd.glass = glass; pd.gi = i; q.setFromUnitVectors(ZV, pd.n); m.compose(pd.p, q, one); glass.setMatrixAt(i, m); frame.setMatrixAt(i, m); glass.setColorAt(i, off); });
      glass.computeBoundingSphere(); frame.computeBoundingSphere(); deep.add(glass); deep.add(frame);
    }
  }
  const _zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  function podCrack(pd, k) { pd.glass.setColorAt(pd.gi, new THREE.Color(k, 0, 0)); pd.glass.instanceColor.needsUpdate = true; }
  function podBreak(pd) { if (pd.broken) return; pd.broken = true; pd.glass.setMatrixAt(pd.gi, _zeroM); pd.glass.instanceMatrix.needsUpdate = true;
    const c = pd.p.clone().addScaledVector(pd.n, 0.4); SND.shatter(c);
    for (let i = 0; i < 45; i++) spark(c.clone().add(new V3(rnd(-0.5, 0.5), rnd(-1.1, 1.1), rnd(-0.5, 0.5))), pd.n.clone().multiplyScalar(rnd(2, 6)).add(new V3(rnd(-2, 2), rnd(-1, 3), rnd(-2, 2))), [0.5, 0.42, 0.45], rnd(0.5, 1.2), 9.8, 0.3);   // glass
    for (let i = 0; i < 110; i++) spark(c.clone().add(new V3(rnd(-0.3, 0.3), rnd(-0.9, 0.6), rnd(-0.3, 0.3))), pd.n.clone().multiplyScalar(rnd(1, 3.5)).add(new V3(rnd(-0.6, 0.6), rnd(-0.5, 1.5), rnd(-0.6, 0.6))), [0.9, 0.05, 0.025], rnd(0.8, 1.8), 9.8, 1.1);   // the fluid
  }

  /* particles: sparks, glass, fluid, dust (one system: each with its own colour, size, weight) */
  const FXPTS = [];   // (the particles and the motes: the levels take them along into their own scenes)
  const PN = 2600, PT = { i: 0, on: false, pos: new Float32Array(PN * 3), vel: new Float32Array(PN * 3), col: new Float32Array(PN * 3), life: new Float32Array(PN), max: new Float32Array(PN).fill(1), grav: new Float32Array(PN), size: new Float32Array(PN) };
  const ptGeo = new THREE.BufferGeometry(); ptGeo.setAttribute('position', new THREE.BufferAttribute(PT.pos, 3)); ptGeo.setAttribute('aC', new THREE.BufferAttribute(PT.col, 3)); ptGeo.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(PN), 1)); ptGeo.setAttribute('aS', new THREE.BufferAttribute(PT.size, 1));
  { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aC; attribute float aL, aS; varying vec3 vC; varying float vL; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float z = -mv.z; vC = aC * smoothstep(0.4, 2.5, z); vL = aL; gl_PointSize = aL > 0.0 ? min(aS * (0.6 + 0.6 * aL) / z * 300.0, 90.0) : 0.0; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; varying float vL; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(vC * a * min(1.0, vL * 2.0), 1.0); }' });
    const pts = new THREE.Points(ptGeo, m); pts.frustumCulled = false; pts.renderOrder = 6; deep.add(pts); FXPTS.push(pts); }
  function spark(p, v, col, life, grav, size) {
    PT.on = true; const i = PT.i = (PT.i + 1) % PN; PT.pos.set([p.x, p.y, p.z], i * 3); PT.vel.set([v.x, v.y, v.z], i * 3); PT.col.set(col, i * 3); PT.life[i] = PT.max[i] = life; PT.grav[i] = grav; PT.size[i] = size || 0.6;
  }
  function sparks(p, n, speed, dir, hot) { for (let k = 0; k < n; k++) { const v = new V3(rnd(-1, 1), rnd(-0.5, 1.2), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1)); if (dir) v.addScaledVector(dir, speed * 0.6); spark(p, v, hot === false ? [1.2, 0.5, 0.25] : [4, 2.2, 0.9], rnd(0.25, 0.8), 9.8, 0.35); } }
  function dust(p, n, r) { for (let k = 0; k < n; k++) { const a = rnd(0, TAU), rr = rnd(0, r); spark(p.clone().add(new V3(Math.cos(a) * rr, rnd(0, 0.6), Math.sin(a) * rr)), new V3(Math.cos(a) * rnd(1, 4), rnd(0.5, 2.5), Math.sin(a) * rnd(1, 4)), [0.09, 0.075, 0.07], rnd(1.5, 3.5), -0.25, rnd(2.5, 5)); } }
  function ptTick(dt) {
    if (!PT.on) return;   // (none in the air: nothing to move, nothing to send to the card)
    const L = ptGeo.attributes.aL.array; let on = false;
    for (let i = 0; i < PN; i++) {
      if (PT.life[i] <= 0) { L[i] = 0; continue; }
      PT.life[i] -= dt; PT.vel[i * 3 + 1] -= PT.grav[i] * dt; const dr = PT.grav[i] < 0 ? Math.exp(-1.6 * dt) : 1; PT.vel[i * 3] *= dr; PT.vel[i * 3 + 2] *= dr;
      for (let c = 0; c < 3; c++) PT.pos[i * 3 + c] += PT.vel[i * 3 + c] * dt;
      if (PT.pos[i * 3 + 1] < 0.02 && PT.grav[i] > 0) { PT.pos[i * 3 + 1] = 0.02; PT.vel[i * 3 + 1] *= -0.25; PT.vel[i * 3] *= 0.5; PT.vel[i * 3 + 2] *= 0.5; }
      L[i] = Math.max(0, PT.life[i] / PT.max[i]); if (PT.life[i] > 0) on = true;
    }
    PT.on = on;
    ptGeo.attributes.position.needsUpdate = true; ptGeo.attributes.aL.needsUpdate = true; ptGeo.attributes.aC.needsUpdate = true; ptGeo.attributes.aS.needsUpdate = true;
  }
  // motes in the air, drifting, all round you
  const MOTES = (() => {
    const n = 900, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-18, 18); pos[i * 3 + 1] = rnd(0, 26); pos[i * 3 + 2] = rnd(-18, 18); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uCam: { value: new V3() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uTime; uniform vec3 uCam; varying float vA; void main(){ vec3 p = position + vec3(sin(uTime * 0.13 + position.y) * 0.6, -uTime * 0.12, cos(uTime * 0.11 + position.x) * 0.6); p = mod(p - uCam + vec3(18.0, 26.0, 18.0), vec3(36.0, 26.0, 36.0)) - vec3(18.0, 4.0, 18.0) + uCam; vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = smoothstep(18.0, 2.0, length(mv.xyz)) * smoothstep(0.6, 2.0, length(mv.xyz)); gl_PointSize = 30.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)) * vA; gl_FragColor = vec4(vec3(0.9, 0.6, 0.5) * a * 0.22, 1.0); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; deep.add(pts); FXPTS.push(pts); return m;
  })();

  /* the gate: two great leaves, red light in their seams */
  const GATE = (() => {
    const leaves = [];
    for (const s of [-1, 1]) {
      const k = new Kit(); k.abox(0, 0, -0.5, 5.2, 17, 0.5, 1);
      for (let y = 1.5; y < 17; y += 3) k.abox(0.3, y, 0.5, 4.9, y + 1.2, 0.75, 1);
      for (let y = 1.2; y < 17; y += 0.9) k.abox(s > 0 ? 0.0 : 5.05, y, 0.5, s > 0 ? 0.15 : 5.2, y + 0.4, 0.62, 3);
      const g = k.take(); if (s < 0) g.translate(-5.2, 0, 0);
      const m = new THREE.Mesh(g, deepMat); m.position.set(0, 0, GATE_Z - 0.7); deep.add(m); leaves.push(m);
    }
    const seamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.2), fog: false });
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 16.6, 0.1), seamMat); seam.position.set(0, 8.4, GATE_Z - 0.1); deep.add(seam);
    return { leaves, seam, seamMat, open: 0, target: 0 };
  })();
  /* the round door out: an iris of eight blades */
  const IRIS = (() => {
    const blades = [], g0 = new THREE.Group(); g0.position.set(ARENA.x, 8.6, ARENA.z - ARENA_R + 0.6); deep.add(g0);
    for (let i = 0; i < 8; i++) {
      const k = new Kit(); const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(9.0, -1.0); sh.lineTo(8.6, 4.2); sh.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false }); k.geo(g, 1); const piv = new THREE.Group(); piv.rotation.z = i / 8 * TAU; g0.add(piv);
      const m = new THREE.Mesh(k.take(), deepMat); piv.add(m); blades.push(m);
    }
    return { g: g0, blades, open: 0 };
  })();
  function irisSet(k) { IRIS.open = k; for (const b of IRIS.blades) { b.position.set(k * 6.5, 0, 0); b.rotation.z = -k * 0.5; } }
  irisSet(0);

  /* ================= the lift ================= */
  // The car: a steel cage with a lamp in its roof (a real light: it lights you, and the hall as you come down into it), a gate of bars that
  // slides apart, a crosshead over it. One car, moved from the tower to the deep when you get there. Car space: floor at y 0, its front
  // (the gate) toward +x.
  const CAR = (() => {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x2d2f33, roughness: 0.5, metalness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.7, metalness: 0.3 });
    const box = (sx, sy, sz, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || steel); b.position.set(x, y, z); g.add(b); return b; };
    box(1.46, 0.08, 1.44, 0, -0.04, 0, dark); for (let x = -0.6; x <= 0.61; x += 0.15) box(0.02, 0.012, 1.4, x, 0.006, 0, steel);
    box(0.05, 2.5, 1.44, -0.72, 1.25, 0, dark); box(1.46, 0.08, 1.44, 0, 2.54, 0, dark);
    for (const s of [-1, 1]) { box(1.46, 2.5, 0.04, 0, 1.25, s * 0.71, dark); for (let y = 0.3; y < 2.4; y += 0.42) box(1.3, 0.05, 0.03, 0, y, s * 0.68, steel); box(0.04, 1.0, 0.03, -0.2, 1.05, s * 0.685, steel); }
    for (const [x, z] of [[0.7, 0.68], [0.7, -0.68], [-0.7, 0.68], [-0.7, -0.68]]) box(0.07, 2.6, 0.07, x, 1.27, z, steel);
    box(0.05, 0.05, 1.0, -0.5, 1.0, 0, steel);   // a rail to hold on to
    // the crosshead and the sheave the cables go round
    box(1.6, 0.18, 0.24, 0, 2.7, 0, steel); box(0.24, 0.6, 0.24, 0, 2.95, 0, steel);
    { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20), steel); w.rotation.x = Math.PI / 2; w.position.set(0, 3.3, 0); g.add(w); }
    for (const x of [-0.06, 0.06]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 60, 6), dark); c.position.set(x, 33.3, 0); g.add(c); }
    // the lamp: a caged panel in the roof, and its light
    const lampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.3, 2.5) })); lampMesh.position.set(0, 2.48, 0); g.add(lampMesh);
    for (let x = -0.24; x <= 0.25; x += 0.08) box(0.012, 0.03, 0.34, x, 2.45, 0, steel);
    const light = new THREE.PointLight(0xffd0a0, 3.2, 7, 1.6); light.position.set(0, 2.25, 0); g.add(light);
    // the gate: two leaves of bars (verticals and a cross of flats) that slide apart behind the side posts
    const gate = [];
    for (const s of [-1, 1]) {
      const leaf = new THREE.Group(); g.add(leaf); leaf.position.set(0.74, 0, s * 0.35);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.36, 0.025), steel); b.position.set(0, 1.22, -0.3 + i * 0.15); leaf.add(b); }
      for (const y of [0.08, 1.2, 2.36]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.68), steel); b.position.set(0.01, y, 0); leaf.add(b); }
      for (const sg of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 1.45), steel); b.position.set(0.02, 1.22 + sg * 0.6, 0); b.rotation.x = sg * 1.05; leaf.add(b); }
      gate.push(leaf);
    }
    return { g, gate, light, lampMesh, open: 0 };
  })();
  function carGate(k) { CAR.open = k; CAR.gate[0].position.z = -0.35 - k * 0.66; CAR.gate[1].position.z = 0.35 + k * 0.66; }
  carGate(1);
  // the platform's doors, one pair on every turn drawn (they move with the tower), as the tower used to have them
  const DOORS = (() => {
    const grp = new THREE.Group(); towerScene.add(grp); const pairs = [];
    const leafGeo = kindGeom(new THREE.BoxGeometry(0.05, 2.4, 0.64), 4);
    for (let j = -TURNS; j <= TURNS; j++) { const pr = []; for (const s of [-1, 1]) { const m = new THREE.Mesh(leafGeo, metalMat); m.position.set(4.47, j * PITCH + 1.22, s * 0.33); grp.add(m); pr.push(m); } pairs.push(pr); }
    const seam = new THREE.Mesh(kindGeom(new THREE.BoxGeometry(0.012, 2.4, 0.06), 3), metalMat); grp.add(seam);
    return { grp, pairs, seam };
  })();
  function doorsSet(k) {   // open the pair at the lift's turn by k (the rest stay shut)
    const kc = Math.round(T.tower.position.y / PITCH); DOORS.grp.position.y = T.tower.position.y;
    for (let j = 0; j < DOORS.pairs.length; j++) { const turn = kc + j - TURNS, open = (L.k !== null && turn === L.k) ? k : 0; DOORS.pairs[j][0].position.z = -0.33 - open * 0.64; DOORS.pairs[j][1].position.z = 0.33 + open * 0.64; }
    DOORS.seam.position.set(4.48, 1.22 + (kc + 0) * 0, 0); DOORS.seam.visible = false;
  }
  const CAR_X = 3.69;   // the car's middle, in the tower
  const L = { st: 'idle', t: 0, k: null, y: 0, v: 0, doors: 0, off: new V3(), snd: null, inside: 0 };   // the lift's state, in the tower
  towerScene.add(CAR.g); CAR.g.visible = false;

  /* ================= the game: where you are in it ================= */
  const D = {
    phase: 'tower',   // tower, ride (falling in the tower), arrive (coming down into the hall), hall, arena, boss, after, end
    t: 0, lit: new Float32Array(N_ARCH + 2), litAt: new Float32Array(N_ARCH + 2).fill(-1), fade: 0, lock: false,
    look: null,       // a place your head is turned toward, for a moment: { p: () => V3, rate, until }
    wave: -1, waves: [], spawnQ: [], red: 0, title: null, drone: null, checkpoint: 'hall',
  };
  const inDeep = () => D.phase !== 'tower' && D.phase !== 'ride';

  /* ================= the sleepers ================= */
  // Long, thin, pale, slick with the red fluid, torn tubes hanging off their backs, red points for eyes. They fall out of their pods, get
  // up (badly), and run at you, hunched over; close enough, they rear and strike. Head: one shot. Body: three.
  const HUSK_EYE = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.15) });
  const makeHG = (SK) => {   // (SK: what the body is made of: skin (8) for the sleepers, steel (1) for the armoured ones below)
    const cap = (r, len, k, up) => { const g = new THREE.CapsuleGeometry(r, len, 3, 7); g.translate(0, up ? len / 2 + r : -(len / 2 + r), 0); return kindGeom(g, k); };
    const ell = (sx, sy, sz, x, y, z, k) => { const g = new THREE.SphereGeometry(1, 12, 9); g.scale(sx, sy, sz); g.translate(x, y, z); return kindGeom(g, k); };
    const tubes = (() => { const p = []; for (const [x, z0, z1] of [[-0.06, -0.12, -0.35], [0.08, -0.1, -0.28]]) { const c = new THREE.CatmullRomCurve3([new V3(x, 0.2, z0), new V3(x * 2, -0.1, z0 - 0.15), new V3(x * 1.5, -0.55, z1)]); p.push(kindGeom(new THREE.TubeGeometry(c, 8, 0.025, 5), 3)); } return mergeGeometries(p); })();
    return {
      pelvis: ell(0.16, 0.11, 0.1, 0, 0, 0, SK), spine: cap(0.06, 0.3, SK, true), chest: mergeGeometries([ell(0.19, 0.22, 0.13, 0, 0.08, 0, SK), ell(0.07, 0.06, 0.05, 0, 0.0, -0.11, SK), tubes]),
      neck: cap(0.035, 0.09, SK, true), head: mergeGeometries([ell(0.1, 0.13, 0.12, 0, 0.09, 0.01, SK), ell(0.065, 0.05, 0.07, 0, 0.0, 0.05, SK)]),
      uarm: cap(0.035, 0.29, SK), farm: cap(0.028, 0.3, SK), hand: (() => { const p = []; for (let i = -1; i <= 1; i++) { const g = new THREE.ConeGeometry(0.012, 0.16, 5); g.rotateX(Math.PI); g.translate(i * 0.022, -0.08, 0.01); p.push(kindGeom(g, SK)); } return mergeGeometries(p); })(),
      thigh: cap(0.05, 0.37, SK), shin: cap(0.038, 0.38, SK), foot: (() => { const g = new THREE.BoxGeometry(0.07, 0.04, 0.2); g.translate(0, -0.02, 0.05); return kindGeom(g, SK); })(),
      eye: new THREE.SphereGeometry(0.017, 6, 5),
    };
  };
  const HG = makeHG(8), HG_ARMOR = makeHG(1);
  const husks = [];
  // a body: its joints, built of one of the sets of parts above (G), its eyes of eyeMat
  function huskRig(parent, G, eyeMat) {
    const root = new THREE.Group(); root.rotation.order = 'YXZ'; parent.add(root);
    const J = (par, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
    const drawn = CRAWL && G === HG;   // (a sleeper: its drawing stands in for these parts, which still move but are not drawn)
    const M = (geo, par, mat) => { const m = new THREE.Mesh(geo, mat || deepMat); m.visible = !drawn; par.add(m); return m; };
    M(G.pelvis, root);
    const spine = J(root, 0, 0.05, 0); M(G.spine, spine);
    const chest = J(spine, 0, 0.4, 0); M(G.chest, chest);
    const neck = J(chest, 0, 0.24, 0.02); M(G.neck, neck);
    const head = J(neck, 0, 0.14, 0); M(G.head, head);
    for (const s of [-1, 1]) { const e = M(G.eye, head, eyeMat || HUSK_EYE); e.position.set(s * 0.038, 0.1, 0.11); }
    const arm = (s) => { const sh = J(chest, s * 0.21, 0.17, 0); const ua = J(sh, 0, 0, 0); M(G.uarm, ua); const fa = J(ua, 0, -0.36, 0); M(G.farm, fa); const hd = J(fa, 0, -0.36, 0); M(G.hand, hd); return { ua, fa }; };
    const leg = (s) => { const th = J(root, s * 0.1, -0.04, 0); M(G.thigh, th); const sh = J(th, 0, -0.47, 0); M(G.shin, sh); const ft = J(sh, 0, -0.46, 0); M(G.foot, ft); return { th, sh }; };
    const rig = { root, spine, chest, neck, head, aL: arm(-1), aR: arm(1), lL: leg(-1), lR: leg(1) };
    if (drawn) CRAWL.attach(rig);
    return rig;
  }
  function makeHusk(pod, delay) {
    const h = Object.assign(huskRig(deep, HG), { pod, st: 'pod', t: -delay, hp: 3, pos: pod.p.clone().addScaledVector(pod.n, 0.1).setY(0), yaw: Math.atan2(pod.n.x, pod.n.z), ph: rnd(0, TAU), speed: rnd(3.3, 4.3), cool: 0, hit: false, tw: 0, gone: false, step: 0, dead: -1, twitch: new V3() });
    h.pos.y = 0; h.root.visible = false;
    husks.push(h); return h;
  }
  // a pose: rotations of the joints, and the hips' height; set straight onto the husk
  function pose(h, Q) {
    h.root.position.set(h.pos.x, (h.pos.y || 0) + Q.y * (h.sc || 1), h.pos.z); h.root.rotation.set(Q.rx || 0, h.yaw, Q.rz || 0);
    h.spine.rotation.set(Q.sp || 0, 0, Q.spz || 0); h.chest.rotation.set(Q.ch || 0, 0, 0); h.neck.rotation.set(Q.nk || 0, 0, 0); h.head.rotation.set(Q.hx || 0, Q.hy || 0, Q.hz || 0);
    h.aL.ua.rotation.set(Q.uaL || 0, 0, -(Q.uazL || 0.15)); h.aL.fa.rotation.set(Q.faL || 0, 0, 0); h.aR.ua.rotation.set(Q.uaR || 0, 0, (Q.uazR || 0.15)); h.aR.fa.rotation.set(Q.faR || 0, 0, 0);
    h.lL.th.rotation.set(Q.thL || 0, 0, -0.04); h.lL.sh.rotation.set(Q.shL || 0, 0, 0); h.lR.th.rotation.set(Q.thR || 0, 0, 0.04); h.lR.sh.rotation.set(Q.shR || 0, 0, 0);
  }
  const mix = (A, B, k) => { const o = {}; for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) o[key] = lerp(A[key] || 0, B[key] || 0, k); return o; };
  const LIE = { y: 0.2, rx: 1.48, uaL: -2.6, uaR: -2.4, faL: -0.2, faR: -0.3, thL: 0.05, thR: -0.1, shL: 0.3, shR: 0.1, nk: -0.6 };
  const KNEEL = { y: 0.52, rx: 0.55, sp: 0.4, uaL: -0.9, uaR: -0.7, faL: -0.4, faR: -0.5, thL: -1.7, thR: -1.4, shL: 2.3, shR: 2.1, nk: -0.5 };
  const STAND = { y: 0.95, rx: 0.28, sp: 0.4, ch: 0.12, nk: -0.25, uaL: 0.1, uaR: 0.15, faL: -0.4, faR: -0.5, thL: -0.1, thR: -0.15, shL: 0.25, shR: 0.3 };
  function runPose(h, sp) {
    const p = h.ph, s = Math.sin(p), c = Math.cos(p), k = clamp(sp / 4, 0.3, 1);
    return { y: 0.9 + Math.abs(c) * 0.07 * k, rx: 0.36 * k, sp: 0.42 * k + 0.12, ch: 0.2, nk: -0.85, hx: Math.sin(p * 2) * 0.06 + h.twitch.x, hz: h.twitch.z, hy: h.twitch.y,
      thL: -s * 0.95 * k, thR: s * 0.95 * k, shL: Math.max(0, Math.sin(p - 1.3)) * 1.6 * k + 0.15, shR: Math.max(0, Math.sin(p + Math.PI - 1.3)) * 1.6 * k + 0.15,
      uaL: s * 1.0 * k - 0.2, uaR: -s * 1.0 * k - 0.2, faL: -0.9, faR: -0.9, uazL: 0.35, uazR: 0.35, spz: c * 0.06 };
  }
  function huskSpheres(h) { if (h.spr) return CRAWL.spheres(h); h.root.updateMatrixWorld(true); const k = h.sc || 1; return [[h.head.localToWorld(new V3(0, 0.09, 0.02)), 0.17 * k, 3], [h.chest.localToWorld(new V3(0, 0.06, 0)), 0.27 * k, 1], [h.root.localToWorld(new V3(0, 0, 0)), 0.24 * k, 1]]; }
  const alive = () => husks.filter((h) => h.st !== 'dead' && !h.gone);
  function huskTick(h, dt, t) {
    h.t += dt; h.cool = Math.max(0, h.cool - dt);
    const me = P.pos, toMe = new V3(me.x - h.pos.x, 0, me.z - h.pos.z), dist = toMe.length();
    if (Math.random() < dt * 1.2) h.twitch.set(rnd(-0.35, 0.35), rnd(-0.5, 0.5), rnd(-0.5, 0.5)); h.twitch.multiplyScalar(Math.exp(-dt * 5));
    switch (h.st) {
      case 'pod': {   // inside, about to come out: the glass flickers and cracks, then bursts
        if (h.t < -0.9) return;
        if (!h.pod.broken) { if (!h.cracked) { h.cracked = true; podCrack(h.pod, 1); SND.crack(h.pod.p); } if (h.t >= 0) { podBreak(h.pod); h.st = 'fall'; h.t = 0; h.root.visible = true; SND.shriek(h.pod.p); } }
        else if (h.t >= 0) { h.st = 'fall'; h.t = 0; h.root.visible = true; }
        if (h.st !== 'fall') return;
      }
      // falls through
      case 'fall': {   // pitched out of the pod onto the floor, face down
        const k = clamp(h.t / 0.6, 0, 1), e = k * k;
        const from = h.pod.p.clone().addScaledVector(h.pod.n, -0.1), to = h.pod.p.clone().addScaledVector(h.pod.n, 1.6);
        h.pos.set(lerp(from.x, to.x, k), 0, lerp(from.z, to.z, k));
        const Q = mix(mix(STAND, { y: h.pod.p.y - 0.15 }, 1), LIE, e); Q.y = lerp(h.pod.p.y - 0.25, 0.2, e); pose(h, Q);
        if (k >= 1) { h.st = 'rise'; h.t = 0; SND.thud(h.root.position, 2.5); for (let i = 0; i < 30; i++) spark(h.root.position.clone().setY(0.1), new V3(rnd(-2, 2), rnd(0.5, 2), rnd(-2, 2)), [1.4, 0.1, 0.05], rnd(0.5, 1.2), 9.8, 1.2); }
        return;
      }
      case 'rise': {   // up onto its knees, then up, jerkily, turning to you
        const k = h.t / 1.5, tw = Math.sin(h.t * 31) * 0.08 * (1 - k);
        const Q = k < 0.5 ? mix(LIE, KNEEL, ease(k / 0.5)) : mix(KNEEL, STAND, ease((k - 0.5) / 0.5)); Q.hz = tw * 3; Q.uaL += tw * 4; Q.hx = (Q.hx || 0) + tw * 2;
        h.yaw += wrapPi(Math.atan2(toMe.x, toMe.z) - h.yaw) * Math.min(1, dt * 2.5 * k);
        pose(h, Q);
        if (k >= 1) { h.st = 'run'; h.t = 0; SND.shriek(h.root.position); }
        return;
      }
      case 'run': {
        const want = toMe.clone().normalize();
        for (const o of husks) if (o !== h && o.st !== 'dead' && !o.gone) { const d = new V3(h.pos.x - o.pos.x, 0, h.pos.z - o.pos.z), l = d.length(); if (l < 1.1 && l > 1e-3) want.addScaledVector(d.divideScalar(l), (1.1 - l) * 2.5); }
        const wy = Math.atan2(want.x, want.z); h.yaw += clamp(wrapPi(wy - h.yaw), -dt * 7, dt * 7);
        const sp = dist > 2 ? h.speed : h.speed * 0.4, fw = new V3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
        const np = walk(h.pos.x + fw.x * sp * dt, h.pos.z + fw.z * sp * dt, 0.35, 0, true); h.pos.x = np[0]; h.pos.z = np[1];
        const p0 = h.ph; h.ph += dt * sp * 2.3; if (Math.floor(p0 / Math.PI) !== Math.floor(h.ph / Math.PI)) SND.thud(h.root.position, 0.8);
        pose(h, runPose(h, sp));
        if (dist < 1.75 && h.cool <= 0) { h.st = 'atk'; h.t = 0; h.hit = false; SND.shriek(h.root.position); }
        if (Math.random() < dt * 0.15) SND.shriek(h.root.position);
        return;
      }
      case 'atk': {   // it rears, arms up, and slashes down, lunging
        const a = h.t; h.yaw += clamp(wrapPi(Math.atan2(toMe.x, toMe.z) - h.yaw), -dt * 4, dt * 4);
        const up = a < 0.32 ? ease(a / 0.32) : 1 - ease((a - 0.32) / 0.2);
        const Q = mix(STAND, { y: 1.02, rx: -0.15, sp: -0.25, ch: -0.15, nk: -0.1, hx: -0.3, uaL: -2.9, uaR: -2.9, faL: -0.6, faR: -0.6, uazL: 0.6, uazR: 0.6, thL: -0.3, thR: 0.2, shL: 0.4, shR: 0.3 }, up);
        if (a > 0.32 && a < 0.55) { const s = (a - 0.32) / 0.23; Q.uaL = lerp(-2.9, 0.6, s); Q.uaR = lerp(-2.9, 0.6, s); Q.sp = lerp(-0.25, 0.8, s); Q.rx = lerp(-0.15, 0.35, s); const fw = new V3(Math.sin(h.yaw), 0, Math.cos(h.yaw)); const np = walk(h.pos.x + fw.x * 3.5 * dt, h.pos.z + fw.z * 3.5 * dt, 0.35, 0, true); h.pos.x = np[0]; h.pos.z = np[1]; }
        pose(h, Q);
        if (a > 0.32 && !h.sw) { h.sw = true; SND.swish(h.root.position); }
        if (a > 0.42 && !h.hit) { h.hit = true; if (dist < 2.0 && P.pos.y < 1.2) { SND.slash(h.root.position); COMBAT.damage(13, h.root.position.clone().setY(1.2)); P.vel.addScaledVector(toMe.clone().normalize(), 3.0); } }
        if (a > 0.85) { h.st = 'run'; h.t = 0; h.cool = 0.7; h.sw = false; }
        return;
      }
      case 'stag': { const k = h.t / 0.28; const Q = runPose(h, 0.5); Q.sp = 0.5 - Math.sin(k * Math.PI) * 0.9; Q.hx = -Math.sin(k * Math.PI) * 0.6; pose(h, Q); if (k >= 1) { h.st = 'run'; h.t = 0; } return; }
      case 'dead': {   // it goes over backwards, buckling, and lies there
        const k = clamp(h.t / 0.9, 0, 1), e = k * k;
        const Q = mix(h.deadFrom || STAND, { y: 0.16, rx: -1.5, sp: -0.3, nk: 0.4, hx: 0.5, uaL: -2.2, uaR: -1.6, faL: -0.3, faR: -1.2, thL: -0.9, thR: -0.3, shL: 1.2, shR: 0.6 }, e);
        pose(h, Q); if (k >= 1 && !h.landed) { h.landed = true; SND.thud(h.root.position, 2); }
        if (h.t > 25) { h.gone = true; deep.remove(h.root); }
        return;
      }
    }
  }
  function keepOff(h) {   // (never into you: at arm's length it stops)
    const dx = h.pos.x - P.pos.x, dz = h.pos.z - P.pos.z, l = Math.hypot(dx, dz), m = 0.95;
    if (l < m && h.st !== 'dead' && h.st !== 'pod' && h.st !== 'fall') { const k = m / Math.max(l, 1e-3); h.pos.x = P.pos.x + dx * k; h.pos.z = P.pos.z + dz * k; h.root.position.x = h.pos.x; h.root.position.z = h.pos.z; }
  }
  const GD = () => COMBAT.gunDmg || 1;   // (the pistol's damage per round: towercombat GUN_DMG)
  function hurtHusk(h, dmg, p) {
    h.hp -= (window.SCF_DMG ? SCF_DMG(dmg, h.hp) : dmg); SND.flesh(p);   // (Admin settings: Damage)
    if (h.spr) CRAWL.bits(h, p, false); else for (let i = 0; i < 14; i++) spark(p, new V3(rnd(-2, 2), rnd(-0.5, 2.5), rnd(-2, 2)), [1.3, 0.08, 0.04], rnd(0.4, 0.9), 9.8, 0.5);   // (a drawn sleeper: chunky pixel bits, js/crawlsprite.js)
    if (h.hp <= 0) { h.deadFrom = h.st === 'run' ? runPose(h, h.speed) : STAND; h.st = 'dead'; h.t = 0; SND.gurgle(p); if (h.spr) CRAWL.bits(h, p, true); else for (let i = 0; i < 40; i++) spark(p, new V3(rnd(-3, 3), rnd(0, 3.5), rnd(-3, 3)), [1.4, 0.1, 0.05], rnd(0.5, 1.4), 9.8, 0.8); return 'kill'; }
    if (h.st === 'run') { h.st = 'stag'; h.t = 0; }
    return 'hit';
  }

  /* ================= the Shepherd ================= */
  // Twenty metres of black steel on three legs: a body like a beetle's shell with a single great eye in front (shut behind an iris of plates
  // until it falls), tubes and cables hanging under it, three long legs with burning knees. Body space: z forward, y up.
  const SH = (() => {
    const k = new Kit();
    { const g = new THREE.SphereGeometry(1, 28, 18); g.scale(4.6, 2.2, 5.4); k.geo(g, 1); }
    { const g = new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2); g.scale(4.9, 1.6, 5.7); g.translate(0, 0.5, -0.2); k.geo(g, 1); }
    for (let i = 0; i < 7; i++) { const z = -4 + i * 1.3; k.box(new V3(0, 2.3 - Math.abs(z) * 0.08, z), XV, UPV, 0.25, 0.35, 0.5, 1); }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -3 + i * 1.6; k.box(new V3(s * 3.9, 0.9, z), new V3(Math.cos(s * 0.5), Math.sin(s * 0.5) * s, 0).normalize(), UPV, 0.9, 0.18, 0.7, 1); }
    // the face: a deep ring round the eye, and the iris's frame
    { const g = new THREE.TorusGeometry(1.75, 0.45, 10, 28); g.translate(0, 0.1, 5.15); k.geo(g, 1); }
    { const g = new THREE.CylinderGeometry(1.6, 1.9, 1.2, 24, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0.1, 4.7); k.geo(g, 3); }
    for (const s of [-1, 1]) { k.box(new V3(s * 2.6, -0.2, 4.6), XV, UPV, 0.5, 0.4, 0.8, 1); const g = new THREE.SphereGeometry(0.28, 10, 8); g.translate(s * 2.6, 0.05, 5.4); k.geo(g, 6); }
    // underneath: a ring of vents (lit red), the hips, hanging tubes
    { const g = new THREE.TorusGeometry(2.4, 0.3, 8, 24); g.rotateX(Math.PI / 2); g.translate(0, -1.9, 0); k.geo(g, 1); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; k.box(new V3(Math.cos(a) * 2.4, -2.15, Math.sin(a) * 2.4), new V3(Math.cos(a), 0, Math.sin(a)), UPV, 0.25, 0.05, 0.12, 6); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, r = 1.2 + (i % 3) * 0.6; const c = new THREE.CatmullRomCurve3([new V3(Math.cos(a) * r, -1.8, Math.sin(a) * r), new V3(Math.cos(a) * r * 1.3, -3.5 - (i % 4) * 0.6, Math.sin(a) * r * 1.3), new V3(Math.cos(a + 0.8) * r, -2.0, Math.sin(a + 0.8) * r)]); k.geo(new THREE.TubeGeometry(c, 12, 0.13, 6), 3); }
    // spines up its back
    for (let i = 0; i < 6; i++) { const g = new THREE.ConeGeometry(0.22, 2.2 - i * 0.2, 6); g.rotateX(-0.4); g.translate((i % 2 ? 1 : -1) * 0.8, 2.6, -2.5 + i * 0.9); k.geo(g, 1); }
    return { body: k.take() };
  })();
  const L1 = 10.5, L2 = 12.5;
  const LEG = (() => {
    const th = new Kit(), sh = new Kit();
    { const g = new THREE.CylinderGeometry(0.75, 1.0, L1, 6); g.rotateX(Math.PI / 2); g.translate(0, 0, L1 / 2); th.geo(g, 1); }
    { const g = new THREE.CylinderGeometry(0.22, 0.22, L1 * 0.75, 8); g.rotateX(Math.PI / 2); g.translate(0, 0.95, L1 * 0.45); th.geo(g, 1); }
    { const g = new THREE.CylinderGeometry(0.32, 0.32, L1 * 0.35, 8); g.rotateX(Math.PI / 2); g.translate(0, 0.95, L1 * 0.18); th.geo(g, 3); }
    for (let i = 0; i < 4; i++) th.box(new V3(0, 0, 1.6 + i * 2.2), XV, UPV, 0.95, 0.9, 0.5, 1);
    { const g = new THREE.SphereGeometry(1.3, 16, 12); g.translate(0, 0, 0); th.geo(g, 1); }
    { const g = new THREE.SphereGeometry(1.15, 16, 12); g.translate(0, 0, L1); th.geo(g, 1); }
    { const g = new THREE.CylinderGeometry(0.62, 0.22, L2 * 0.92, 6); g.rotateX(Math.PI / 2); g.translate(0, 0, L2 * 0.46); sh.geo(g, 1); }
    for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(0.2, 1.1, 5); g.rotateX(-Math.PI / 2 - 0.4); g.translate(0, 0.55, 1.5 + i * 1.9); sh.geo(g, 1); }
    for (let i = 0; i < 3; i++) { const g = new THREE.ConeGeometry(0.24, 1.8, 6); const a = i / 3 * TAU; g.rotateX(Math.PI / 2); g.rotateY(Math.cos(a) * 0.35); g.rotateX(Math.sin(a) * 0.35); g.translate(0, 0, L2 * 0.92 + 0.8); sh.geo(g, 1); }
    return { th: th.take(), sh: sh.take() };
  })();
  const KNEE_HP = 5, EYE_HP = 12;   // (shots: each knee, then the eye)
  const KNEE_ON = new THREE.Color(7, 1.6, 0.35), KNEE_OFF = new THREE.Color(0.05, 0.02, 0.02);
  const BOSS = (() => {
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; deep.add(g); g.visible = false;
    const body = new THREE.Mesh(SH.body, deepMat); g.add(body);
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.6, 0.15) });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), eyeMat); eye.position.set(0, 0.1, 4.9); g.add(eye);
    const iris = []; for (let i = 0; i < 6; i++) { const piv = new THREE.Group(); piv.position.set(0, 0.1, 5.35); piv.rotation.z = i / 6 * TAU; g.add(piv); const b = new THREE.Mesh(kindGeom(new THREE.BoxGeometry(1.0, 1.9, 0.18), 1), deepMat); b.position.set(0.55, 0.55, 0); b.rotation.z = 0.5; piv.add(b); iris.push(b); }
    const legs = [];
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + Math.PI / 3, thigh = new THREE.Mesh(LEG.th, deepMat), shin = new THREE.Mesh(LEG.sh, deepMat); deep.add(thigh); deep.add(shin); thigh.visible = shin.visible = false;
      const coreMat = new THREE.MeshBasicMaterial({ color: KNEE_ON.clone() }); const core = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), coreMat); deep.add(core); core.visible = false;
      legs.push({ a, hip: new V3(Math.sin(a) * 3.0, -1.4, Math.cos(a) * 3.0), thigh, shin, core, coreMat, foot: new V3(), from: new V3(), to: new V3(), st: -1, dur: 1, hp: KNEE_HP, dead: false, knee: new V3(), hurtT: 0 });
    }
    return { g, body, eye, eyeMat, iris, legs, pos: new V3(), yaw: 0, h: 13, hT: 13, st: 'none', t: 0, hp: EYE_HP, hpMax: EYE_HP, act: null, actT: 0, cd: { sweep: 4, stomp: 3, call: 18, pulse: 6 }, down: false, dead: false, snd: null, irisK: 0, beam: null, look: new V3(), tilt: 0, calls: 0, flash: 0, beamHit: false, ring: null, ringR: -1, ringHit: false, mark: null };
  })();
  // the beam (user 2026-12-16: pixel style, like the sewer): one tube drawn in flat steps of colour across it, a white-hot core, yellow,
  // orange, red, and a ragged dark-red rim, all broken into square blocks along its length that flicker at a stepped rate
  const BEAM_R = 0.62;
  const beamMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uLen: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vN, vV; varying float vZ; uniform float uLen; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vZ = position.z * uLen; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; varying vec3 vN, vV; varying float vZ;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float c = abs(dot(normalize(vN), vV)); c = 1.0 - sqrt(max(1.0 - c * c, 0.0));   // 1 in the middle of the tube as you see it, 0 at its rim (even steps across)
        float fr = floor(uTime * 18.0), blk = floor(vZ / 0.3), j = h1(vec2(blk, fr));
        float q = floor(c * 5.0 + j * 0.9 + 0.45);                         // five steps, their edges jagged block by block
        if (q < 0.0) discard;
        vec3 col = q >= 4.0 ? vec3(1.3, 1.2, 0.95) : q >= 3.0 ? vec3(1.0, 0.6, 0.12) : q >= 2.0 ? vec3(0.75, 0.22, 0.04) : q >= 1.0 ? vec3(0.45, 0.05, 0.02) : vec3(0.2, 0.015, 0.015);   // (kept low: the bloom would melt the steps)
        if (q < 1.0 && h1(vec2(blk * 1.7, fr + 3.0)) < 0.45) discard;      // the rim: only some of its blocks
        gl_FragColor = vec4(col, 1.0);
      }` });
  const BEAM = (() => { const g = new THREE.Group(); deep.add(g); g.visible = false; const core = new THREE.Mesh(new THREE.CylinderGeometry(BEAM_R, BEAM_R, 1, 8, 1, true), beamMat); core.geometry.translate(0, 0.5, 0); core.geometry.rotateX(Math.PI / 2); core.frustumCulled = false; g.add(core); return { g, core }; })();
  const BEAM_BITS = [[1.1, 0.55, 0.1], [1.3, 1.0, 0.4], [0.06, 0.05, 0.05], [0.13, 0.12, 0.12], [0.9, 0.2, 0.04]];   // the beam's end: hot squares and soot
  const beamBits = (end, n) => { if (CRAWL) CRAWL.bits({ root: deep, pos: { y: 0 } }, end, false, { n, sp: 4.5, cols: BEAM_BITS, em: 0.25, T: 0.8, sz: 1.8 }); };
  const aimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.1), transparent: true, opacity: 0.8 });
  const AIM = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), aimMat); AIM.visible = false; AIM.frustumCulled = false; deep.add(AIM);   // (a rod, not a one-pixel line: seen as it swings over you)
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.8, 0.25), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const SHOCK = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 64), ringMat); SHOCK.rotation.x = -Math.PI / 2; SHOCK.visible = false; deep.add(SHOCK);
  const markMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.05), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const MARK = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 48), markMat); MARK.rotation.x = -Math.PI / 2; MARK.visible = false; deep.add(MARK);   // (its outer edge is where the stamp stops hurting: actTick)
  // where the beam is about to go: dashes along the floor, laid from its start to its end while it charges, taken up again as it passes
  const PATH_N = 32, pathMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.05), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const PATH = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 0.6).rotateX(-Math.PI / 2), pathMat, PATH_N); PATH.visible = false; PATH.frustumCulled = false; deep.add(PATH);
  function pathSet(from, to, eye) {   // (none where a pillar or the wall keeps the beam off the floor)
    const M = new THREE.Matrix4(), q = new V3(), d = new V3(), one = new V3(1, 1, 1), none = new V3(0, 0, 0), turn = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(to.x - from.x, to.z - from.z));
    for (let i = 0; i < PATH_N; i++) { q.lerpVectors(from, to, (i + 0.5) / PATH_N).setY(0.05); const L = d.subVectors(q, eye).length(); PATH.setMatrixAt(i, M.compose(q, turn, rayWorld(eye, d.divideScalar(L)) > L - 0.3 ? one : none)); }
    PATH.instanceMatrix.needsUpdate = true;
  }

  const _x = new V3(), _y = new V3(), _z = new V3(), _mm = new THREE.Matrix4();
  function placeSeg(mesh, from, to, up) { _z.subVectors(to, from).normalize(); _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); _mm.makeBasis(_x, _y, _z); mesh.quaternion.setFromRotationMatrix(_mm); mesh.position.copy(from); }
  const bossBody = () => new V3(BOSS.pos.x, BOSS.h, BOSS.pos.z);
  function footRest(lg, lead) { const a = BOSS.yaw + lg.a, r = BOSS.down ? 13 : 10.5; const p = new V3(BOSS.pos.x + Math.sin(a) * r, 0, BOSS.pos.z + Math.cos(a) * r); if (lead) p.add(lead);
    for (const pc of PILLARS) { const d = new V3(p.x - pc.x, 0, p.z - pc.z), l = d.length(); if (l < 2.6) p.addScaledVector(d.normalize(), 2.6 - l); }
    const rc = new V3(p.x - ARENA.x, 0, p.z - ARENA.z), rl = rc.length(); if (rl > ARENA_R - 2) p.addScaledVector(rc.normalize(), (ARENA_R - 2) - rl); return p; }
  function legIK(lg) {
    BOSS.g.updateMatrixWorld(true); const hip = BOSS.g.localToWorld(lg.hip.clone());
    const d0 = lg.foot.clone().sub(hip); let d = d0.length(); const dn = d0.divideScalar(Math.max(d, 1e-4)); d = clamp(d, Math.abs(L1 - L2) + 0.2, (L1 + L2) * 0.995);
    const xk = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hk = Math.sqrt(Math.max(0, L1 * L1 - xk * xk));
    const out = hip.clone().sub(bossBody()).setY(0).normalize(); const pole = new V3(0, 1, 0).addScaledVector(out, 0.9); pole.addScaledVector(dn, -pole.dot(dn)).normalize();
    lg.knee.copy(hip).addScaledVector(dn, xk).addScaledVector(pole, hk); const ank = hip.clone().addScaledVector(dn, d);
    placeSeg(lg.thigh, hip, lg.knee, UPV); placeSeg(lg.shin, lg.knee, ank, UPV); lg.core.position.copy(lg.knee).addScaledVector(out, 0.9);
  }
  function bossShow(on) { BOSS.g.visible = on; for (const lg of BOSS.legs) lg.thigh.visible = lg.shin.visible = lg.core.visible = on; }
  function bossReset(drop) {
    BOSS.pos.set(ARENA.x, 0, ARENA.z - 4); BOSS.yaw = 0; BOSS.down = false; BOSS.dead = false; BOSS.hp = BOSS.hpMax; BOSS.irisK = 0; BOSS.calls = 0; BOSS.act = null; BOSS.actT = 0; BOSS.beamHit = false; BOSS.landed2 = false; BOSS.flash = 0; BOSS.blown = false; BOSS.eye.visible = true;   // (landed2: its last fall, heard and felt again in every fight)
    BOSS.cd = { sweep: 3.5, stomp: 2, call: 22, pulse: 6 }; BOSS.h = drop ? 70 : 13; BOSS.hT = 13; BOSS.st = drop ? 'drop' : 'idle'; BOSS.t = 0;
    for (const lg of BOSS.legs) { lg.hp = KNEE_HP; lg.dead = false; lg.st = -1; lg.coreMat.color.copy(KNEE_ON); lg.foot.copy(footRest(lg)); if (drop) lg.foot.y = 60; }
    BEAM.g.visible = false; AIM.visible = false; PATH.visible = false; SHOCK.visible = false; MARK.visible = false; BOSS.ringR = -1; BOSS.eyeMat.color.setRGB(2, 0.15, 0.05);
    bossShow(true); BOSS.g.position.copy(bossBody());
  }
  // the beam: from the eye to where it strikes (a pillar, the wall, the floor), and whether it went through you
  function rayPillars(o, d, maxT) {
    let best = maxT;
    for (const pc of PILLARS) { const ox = o.x - pc.x, oz = o.z - pc.z, a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - PILLAR_W * PILLAR_W, h = b * b - 4 * a * c; if (h < 0 || a < 1e-9) continue; const t = (-b - Math.sqrt(h)) / (2 * a); if (t > 0 && t < best) best = t; }
    return best;
  }
  function rayWorld(o, d) {   // the nearest of: floor, walls, ceiling, pillars, the gate (shut)
    let best = 400;
    if (d.y < -1e-4) best = Math.min(best, -o.y / d.y);
    if (d.y > 1e-4) best = Math.min(best, ((o.z > GATE_Z - 6 ? HALL_H : 70) - o.y) / d.y);
    if (o.z > GATE_Z - 0.2) { for (const s of [-1, 1]) { const dx = d.x * s; if (dx > 1e-4) best = Math.min(best, (HALL_W - 0.7 - o.x * s) / dx); } if (d.z < -1e-4 && GATE.open < 0.9) best = Math.min(best, (GATE_Z - 0.2 - o.z) / d.z); if (d.z > 1e-4) best = Math.min(best, (5.9 - o.z) / d.z);
      for (const b of BULKS) { if (b.st === 'open') continue; let t = -1; if (d.z < -1e-4 && o.z > b.z + SLAB_T) t = (b.z + SLAB_T - o.z) / d.z; else if (d.z > 1e-4 && o.z < b.z - SLAB_T) t = (b.z - SLAB_T - o.z) / d.z; if (t > 0 && t < best) { const y = o.y + d.y * t; if (y < b.y + SLAB_H && y > b.y - 0.1) best = t; } }
      best = rayCover(o, d, best); }   // (the cover before the bulkheads)
    else { const ox = o.x - ARENA.x, oz = o.z - ARENA.z, a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - (ARENA_R - 0.8) ** 2, h = b * b - 4 * a * c; if (h >= 0 && a > 1e-9) { const t = (-b + Math.sqrt(h)) / (2 * a); if (t > 0) best = Math.min(best, t); } best = rayPillars(o, d, best); }
    return best;
  }
  const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  function bossTick(dt, t) {
    if (BOSS.st === 'none') return;
    if (BOSS.st === 'wait') return;   // (still up in the dome: it used to sink a little here, then jump back up and drop again; user 2026-12-16)
    const B = BOSS, me = new V3(P.pos.x, 0, P.pos.z), toMe = me.clone().sub(new V3(B.pos.x, 0, B.pos.z)), dist = toMe.length();
    B.t += dt; for (const k in B.cd) B.cd[k] -= dt;
    let lead = null;
    // its height: coming down out of the dome, standing, lower for each knee gone, on the ground when they are all gone
    if (B.st === 'drop') {
      const k = clamp(B.t / 2.4, 0, 1); B.h = lerp(70, 13, k * k);
      for (const lg of B.legs) { lg.foot.lerp(footRest(lg), clamp((B.t - 1.6) / 0.8, 0, 1)); if (B.t < 1.6) lg.foot.copy(bossBody()).add(new V3(Math.sin(B.yaw + lg.a) * 4, -6, Math.cos(B.yaw + lg.a) * 4)); }
      if (k >= 1 && !B.landed) { B.landed = true; SND.impact(bossBody().setY(0)); dust(new V3(B.pos.x, 0, B.pos.z), 160, 12); for (const lg of B.legs) dust(lg.foot, 40, 2); shake(1.6); }
      if (B.t > 3.2 && !B.screamed) { B.screamed = true; SND.scream(bossBody()); B.flash = 1; shake(0.8); }
      if (B.t > 5.6) { B.st = 'idle'; B.t = 0; bossBar(true); legTip(); }
    } else if (B.st === 'collapse') {
      const k = clamp(B.t / 1.3, 0, 1); B.h = lerp(B.hFrom, 2.6, k * k);
      if (k >= 1 && !B.landed2) { B.landed2 = true; SND.impact(bossBody().setY(0)); dust(new V3(B.pos.x, 0, B.pos.z), 220, 14); shake(1.8); for (const lg of B.legs) { lg.st = -1; } }
      if (B.t > 2.2) { B.st = 'down'; B.t = 0; B.down = true; SND.scream(bossBody()); B.flash = 1; B.cd.sweep = 2.5; B.cd.pulse = 6; B.cd.call = 10; }
      for (const lg of B.legs) lg.foot.lerp(footRest(lg), Math.min(1, dt * 2));
    } else if (B.st === 'dying') {
      const k = B.t / 3.2; if (Math.random() < dt * 30) sparks(bossBody().add(new V3(rnd(-3, 3), rnd(-1, 2), rnd(-3, 3))), 10, 8);
      if (B.t > 3.2 && !B.blown) { B.blown = true; SND.boom(bossBody(), true); SND.impact(bossBody()); B.flash = 4; shake(2.2); B.eye.visible = false; for (let i = 0; i < 6; i++) sparks(bossBody(), 80, 18); dust(new V3(B.pos.x, 0, B.pos.z), 200, 14); for (const lg of B.legs) lg.coreMat.color.copy(KNEE_OFF); bossBar(false); felled(); }
      if (B.t > 4) { B.st = 'dead'; B.t = 0; }
    } else if (B.st !== 'dead') {
      B.hT = B.down ? 2.6 : 13 - B.legs.filter((l) => l.dead).length * 1.8;
      B.h += (B.hT - B.h) * Math.min(1, dt * 1.5);
    }
    // turning to you, walking at you (keeping its distance), never out of the middle of the room
    if (B.st === 'idle' || B.st === 'walk' || B.st === 'down') {
      const wantYaw = Math.atan2(toMe.x, toMe.z), rate = B.down ? 0.3 : (B.act && B.act.kind === 'sweep' ? 0 : 0.7);
      B.yaw += clamp(wrapPi(wantYaw - B.yaw), -dt * rate, dt * rate);
      if (!B.down && !B.act) {
        let mv = new V3(); if (dist > 13) mv.copy(toMe).normalize(); else if (dist < 8) mv.copy(toMe).normalize().negate().multiplyScalar(0.6);
        const np = new V3(B.pos.x, 0, B.pos.z).addScaledVector(mv, dt * 1.7), rc = np.clone().sub(ARENA), rl = rc.length(); if (rl > 17) np.copy(ARENA).addScaledVector(rc.normalize(), 17);
        lead = np.clone().sub(B.pos).multiplyScalar(1.4 / Math.max(dt, 1e-3)); B.pos.copy(np);
      }
      // what it does next
      if (!B.act && B.st !== 'dead' && S.dead < 0) {
        const huskN = alive().length;
        if (false && B.cd.call <= 0 && huskN < 3) startAct('call');   // (it no longer calls sleepers out of the pods: no small foes in its chamber; user 2026-12-16)
        else if (!B.down && dist < 9 && B.cd.stomp <= 0) startAct('stomp');
        else if (B.down && B.cd.pulse <= 0) startAct('pulse');
        else if (B.cd.sweep <= 0) startAct('sweep');
      }
    }
    // the legs: a foot that has fallen behind lifts and comes down again, one at a time; in a stamp, the nearest foot comes down on you
    const moving = B.legs.some((l) => l.st >= 0);
    for (const lg of B.legs) {
      if (B.st === 'drop' || B.st === 'collapse') { legIK(lg); continue; }
      if (lg.st >= 0) {
        lg.st += dt / lg.dur; const k = Math.min(1, lg.st), e = ease(k);
        lg.foot.copy(lg.from).lerp(lg.to, e); lg.foot.y = Math.sin(k * Math.PI) * (lg.lift || 3.0);
        if (k >= 1) { lg.st = -1; lg.foot.y = 0; if (!lg.stamp) { SND.step(lg.foot); dust(lg.foot, 26, 2); shake(0.35 * clamp(1 - lg.foot.distanceTo(P.pos) / 40, 0, 1)); } }
      } else if (!B.down && B.st !== 'dead' && B.st !== 'dying' && !(B.act && B.act.kind === 'stomp')) {
        const h = footRest(lg, lead ? lead.clone().multiplyScalar(0.6) : null);
        if (lg.foot.distanceTo(h) > 3.4 && !moving) { lg.st = 0; lg.dur = lg.dead ? 1.5 : 1.05; lg.from.copy(lg.foot); lg.to.copy(h); lg.lift = 3.0; lg.stamp = false; }
      }
      if (lg.dead && Math.random() < dt * 12) sparks(lg.knee, 4, 6);
      lg.hurtT = Math.max(0, lg.hurtT - dt); if (!lg.dead) lg.coreMat.color.copy(KNEE_ON).multiplyScalar(0.8 + 0.25 * Math.sin(t * 6 + lg.a) + lg.hurtT * 3);
      legIK(lg);
    }
    // its action
    if (B.act) actTick(dt, t, me, dist);
    // the body: bobbing a little as it goes, leaning toward the stepping leg
    const bob = B.down ? 0 : Math.sin(t * 1.3) * 0.25;
    B.g.position.set(B.pos.x, B.h + bob, B.pos.z); B.g.rotation.set(B.down ? 0.12 : 0.05, B.yaw, Math.sin(t * 0.9) * 0.03);
    // the iris: shut while it stands, open when it is down
    B.irisK += ((B.down && !B.dead ? 1 : 0) - B.irisK) * Math.min(1, dt * 2); for (const b of B.iris) { b.position.set(0.55 + B.irisK * 1.3, 0.55 + B.irisK * 0.6, 0); }
    if (B.st === 'dying') {   // dying: its eye burns up to white, and it shakes harder and harder, until it bursts
      const k = clamp(B.t / 3.2, 0, 1); B.eyeMat.color.setRGB(8 + k * 30, 2 + k * 30, 1 + k * 30);
      if (dt > 0 && !B.blown) { B.g.position.x += rnd(-1, 1) * 0.12 * k; B.g.position.y += rnd(-1, 1) * 0.05 * k; B.g.position.z += rnd(-1, 1) * 0.12 * k; }
    } else if (!B.blown) { const charge = B.act && (B.act.kind === 'sweep' || B.act.kind === 'pulse') && B.act.ph === 0 ? B.act.t / B.act.cT : 0; const k = 1.2 + charge * 4 + B.flash * 3 + (B.down ? 2.5 + Math.sin(t * 5) * 0.8 : 0); B.eyeMat.color.setRGB(2.0 * k, 0.15 * k, 0.05 * k); }
    B.flash = Math.max(0, B.flash - dt * 1.5);
    if (!B.snd && ac()) B.snd = loop('servo'); if (B.snd) B.snd.set(B.st === 'dead' ? 0 : 0.35, B.down ? 0.8 : 1, bossBody());
  }
  function startAct(kind) {
    const B = BOSS; B.act = { kind, t: 0, ph: 0 };
    if (kind === 'sweep') {
      B.cd.sweep = B.down ? rnd(5.5, 7.5) : rnd(7, 9.5); B.act.cT = B.down ? 1.1 : 1.5; B.beamHit = false;
      // a line across the floor through where you stand, square to the way it looks at you; it sweeps from one end to the other
      const me = new V3(P.pos.x, 0, P.pos.z), fw = me.clone().sub(new V3(B.pos.x, 0, B.pos.z)).normalize(), side = new V3(-fw.z, 0, fw.x), s = Math.random() < 0.5 ? 1 : -1;
      B.act.a = me.clone().addScaledVector(side, -15 * s).addScaledVector(fw, 2); B.act.b = me.clone().addScaledVector(side, 15 * s).addScaledVector(fw, 2);
      SND.charge(bossBody());
    } else if (kind === 'stomp') {
      B.cd.stomp = rnd(5, 7); const me = new V3(P.pos.x, 0, P.pos.z); let best = null, bd = 1e9; for (const lg of B.legs) { const d = lg.foot.distanceTo(me); if (d < bd) { bd = d; best = lg; } }
      B.act.leg = best; B.act.at = me.clone(); best.st = -1; best.from.copy(best.foot); MARK.position.set(me.x, 0.06, me.z); MARK.visible = true; SND.groan(best.knee);
    } else if (kind === 'call') {
      B.cd.call = rnd(24, 30); B.calls++; SND.horn(bossBody()); D.red = 1; B.flash = 1;
      const near = PODS.filter((p) => p.p.z < GATE_Z - 6 && p.row === 0 && !p.broken).sort((a, b) => a.p.distanceTo(P.pos) - b.p.distanceTo(P.pos));
      const pick = near.slice(4, 14).sort(() => Math.random() - 0.5).slice(0, B.down ? 3 : 2); pick.forEach((pd, i) => makeHusk(pd, 0.8 + i * 0.7));
    } else if (kind === 'pulse') { B.cd.pulse = rnd(9, 12); B.act.cT = 1.3; SND.charge(bossBody()); }
  }
  function actTick(dt, t, me, dist) {
    const B = BOSS, A = B.act; A.t += dt;
    if (A.kind === 'sweep') {
      const eyeP = B.eye.getWorldPosition(new V3());
      if (A.ph === 0) {   // charging: a thin red line from the eye runs along the way it will sweep, then waits where it will start
        const run = clamp(A.t / (A.cT * 0.7), 0, 1), k = ease(run); if (!PATH.visible) { pathSet(A.a, A.b, eyeP); PATH.visible = true; }
        PATH.count = Math.ceil(k * PATH_N); pathMat.opacity = 0.75;
        const tip = run < 1 ? A.a.clone().lerp(A.b, k) : A.a; AIM.visible = true; AIM.position.copy(eyeP); AIM.lookAt(tip); AIM.scale.z = eyeP.distanceTo(tip); aimMat.opacity = 0.3 + 0.6 * Math.abs(Math.sin(A.t * 20));
        if (A.t >= A.cT) { A.ph = 1; A.t = 0; AIM.visible = false; pathSet(A.b, A.a, eyeP); BEAM.g.visible = true; if (!B.beamSnd && ac()) B.beamSnd = loop('beam'); shake(0.3); }
      } else {
        const dur = B.down ? 1.9 : 2.2, k = clamp(A.t / dur, 0, 1), q = A.a.clone().lerp(A.b, ease(k)); PATH.count = Math.floor((1 - ease(k)) * PATH_N);
        const d = q.clone().sub(eyeP).normalize(), tEnd = rayWorld(eyeP, d), end = eyeP.clone().addScaledVector(d, tEnd);
        BEAM.g.position.copy(eyeP); BEAM.g.lookAt(end); const len = tEnd; const wob = 1 + 0.12 * Math.floor(Math.random() * 3); BEAM.core.scale.set(wob, wob, len); beamMat.uniforms.uLen.value = len;
        B.beamEnd = end; if (CRAWL) { if (!A.bitsOn) { A.bitsOn = true; beamBits(end, 30); } beamBits(end, Math.random() < 0.5 ? 3 : 2); } else { sparks(end, 6, 7, new V3(0, 1, 0)); if (Math.random() < 0.5) spark(end, new V3(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), [3, 0.6, 0.2], rnd(1, 2.5), 2, 0.9); }   // (where it strikes: a burst of square bits, then a steady spray)
        if (B.beamSnd) B.beamSnd.set(0.5, 1 + Math.sin(t * 30) * 0.03, end);
        // you: anywhere from your feet to your head near the beam
        if (!B.beamHit && S.dead < 0) { const feet = P.pos.clone().setY(P.pos.y + 0.2), headP = P.pos.clone().setY(P.pos.y + 1.6);   // (a point counts only if no pillar stands between it and the eye, user 2026-12-16)
          const open = (q) => { const v = q.clone().sub(eyeP), L = v.length(); return rayPillars(eyeP, v.divideScalar(L), L) >= L - 0.02; };
          const hitAt = (q) => segDist(q, eyeP, end) < 0.65 && open(q);
          if (hitAt(feet) || hitAt(headP) || hitAt(feet.clone().lerp(headP, 0.5))) { B.beamHit = true; COMBAT.damage(B.down ? 28 : 32, end); P.vel.addScaledVector(d.clone().setY(0).normalize(), 5); } }
        if (k >= 1) { BEAM.g.visible = false; PATH.visible = false; B.act = null; if (B.beamSnd) { B.beamSnd.stop(); B.beamSnd = null; } }
      }
    } else if (A.kind === 'stomp') {
      const lg = A.leg; markMat.opacity = 0.5 + 0.5 * Math.abs(Math.sin(A.t * 12));
      if (A.t < 1.05) { const k = ease(A.t / 1.05); lg.foot.copy(lg.from).lerp(A.at.clone().setY(9), k); }
      else if (A.t < 1.22) { const k = (A.t - 1.05) / 0.17; lg.foot.copy(A.at).setY(9 * (1 - k * k)); }
      else if (!A.slam) { A.slam = true; lg.foot.copy(A.at).setY(0); MARK.visible = false; SND.impact(A.at); dust(A.at, 120, 4); sparks(A.at, 50, 10); shake(1.4 * clamp(1 - A.at.distanceTo(P.pos) / 30, 0.3, 1));
        if (A.at.distanceTo(new V3(P.pos.x, 0, P.pos.z)) < 2.6 && S.dead < 0) COMBAT.damage(30, A.at.clone().setY(1));
        B.ringR = 0; B.ringAt = A.at.clone(); B.ringHit = false; SHOCK.visible = true; }
      else if (A.t > 2.1) { B.act = null; }
    } else if (A.kind === 'call') { if (A.t > 2.2) B.act = null; }
    else if (A.kind === 'pulse') {
      if (A.ph === 0 && A.t > A.cT) { A.ph = 1; SND.impact(bossBody().setY(0)); B.ringR = 0; B.ringAt = new V3(B.pos.x, 0, B.pos.z); B.ringHit = false; SHOCK.visible = true; B.flash = 2; shake(0.9); }
      if (A.ph === 1 && A.t > A.cT + 1.2) B.act = null;
    }
  }
  function shockTick(dt) {   // the ring that runs out over the floor from a stamp or a pulse: jump it
    const B = BOSS; if (B.ringR < 0) return;
    B.ringR += dt * (B.down ? 13 : 15); const R = B.ringR, max = B.down ? 30 : 13;
    SHOCK.position.set(B.ringAt.x, 0.15, B.ringAt.z); SHOCK.scale.set(R, R, 1); ringMat.opacity = clamp(1 - R / max, 0, 1);
    if (Math.random() < 0.8) { const a = rnd(0, TAU); spark(new V3(B.ringAt.x + Math.cos(a) * R, 0.1, B.ringAt.z + Math.sin(a) * R), new V3(Math.cos(a) * 2, rnd(1, 3), Math.sin(a) * 2), [3, 0.7, 0.2], 0.5, 9.8, 0.6); }
    const d = new V3(P.pos.x - B.ringAt.x, 0, P.pos.z - B.ringAt.z).length();
    if (!B.ringHit && Math.abs(d - R) < 0.7 && P.pos.y < 0.45 && R > 2.7 && S.dead < 0) { B.ringHit = true; COMBAT.damage(B.down ? 18 : 14, B.ringAt.clone().setY(0.5)); P.vel.y = 2.5; }
    if (R > max) { B.ringR = -1; SHOCK.visible = false; }
  }
  function hurtBoss(part, p) {
    const B = BOSS;
    if (D.phase === 'back') return null;
    if (part.leg) { const lg = part.leg; if (lg.dead) return null; lg.hp -= (window.SCF_DMG ? SCF_DMG(GD(), lg.hp) : GD()); lg.hurtT = 0.12; sparks(p, 16, 6); SND.ping(p);
      if (lg.hp <= 0) { lg.dead = true; lg.coreMat.color.copy(KNEE_OFF); SND.boom(lg.knee, false); sparks(lg.knee, 120, 12); B.flash = 1.5; shake(0.8); SND.scream(bossBody());
        if (B.legs.every((l) => l.dead)) { B.st = 'collapse'; B.t = 0; B.hFrom = B.h; B.act = null; BEAM.g.visible = false; AIM.visible = false; PATH.visible = false; MARK.visible = false; if (B.beamSnd) { B.beamSnd.stop(); B.beamSnd = null; } }
        return 'kill'; }
      return 'hit'; }
    if (part.eye) { if (!B.down || B.dead) { sparks(p, 10, 5); SND.ping(p); return null; } B.hp -= (window.SCF_DMG ? SCF_DMG(GD(), B.hp) : GD()); B.flash = Math.max(B.flash, 0.6); sparks(p, 20, 7); SND.ping(p);
      if (B.hp <= 0) { B.dead = true; B.st = 'dying'; B.t = 0; B.act = null; BEAM.g.visible = false; AIM.visible = false; PATH.visible = false; SHOCK.visible = false; B.ringR = -1; if (B.beamSnd) { B.beamSnd.stop(); B.beamSnd = null; } SND.whine(bossBody()); for (const h of alive()) { h.hp = 0; hurtHusk(h, 1, h.root.position.clone().setY(1)); } return 'kill'; }
      return 'hit'; }
    sparks(p, 8, 4); SND.ping(p); return null;   // armour
  }

  /* ================= on screen ================= */
  const css = document.createElement('style'); css.textContent = `
    .dp-title{position:fixed;left:0;right:0;top:38%;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity 2.2s ease;font:400 46px/1 'Times New Roman',Georgia,serif;letter-spacing:.5em;color:#e9dcd6;text-shadow:0 0 30px rgba(255,60,30,.35),0 2px 8px #000}
    .dp-title small{display:block;margin-top:16px;font-size:13px;letter-spacing:.6em;opacity:.6}
    .dp-boss{position:fixed;left:50%;bottom:58px;transform:translateX(-50%);width:min(52vw,720px);pointer-events:none;z-index:6;opacity:0;transition:opacity .8s;font:400 15px/1 'Times New Roman',Georgia,serif;letter-spacing:.32em;color:#efe4de;text-shadow:0 1px 4px #000}
    .dp-boss .bar{position:relative;height:8px;margin-top:8px;background:rgba(10,6,6,.6);box-shadow:0 0 0 1px rgba(255,230,220,.18)}
    .dp-boss .bar i{position:absolute;inset:0;transform-origin:left;background:linear-gradient(90deg,#7a0d0a,#d32a1c);transition:transform .25s}
    .dp-boss .bar b{position:absolute;inset:0;transform-origin:left;background:#f0d8c8;opacity:.6;transition:transform .9s .35s}
    .dp-felled{position:fixed;left:0;right:0;top:41%;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity 1.6s;font:400 54px/1 'Times New Roman',Georgia,serif;letter-spacing:.24em;color:#e3c27a;text-shadow:0 0 40px rgba(255,190,90,.45),0 2px 10px #000}
    .dp-felled:before{content:'';position:absolute;left:0;right:0;top:50%;height:90px;margin-top:-45px;background:linear-gradient(90deg,transparent,rgba(0,0,0,.55) 30%,rgba(0,0,0,.55) 70%,transparent);z-index:-1}
    .dp-white{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:8;transition:opacity 3s}
    .dp-end{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;z-index:9;opacity:0;transition:opacity 2.5s;font:400 40px/1.3 'Times New Roman',Georgia,serif;letter-spacing:.42em;color:#2a1a16}
    .dp-sub{position:fixed;left:0;right:0;bottom:22%;padding:10px 0;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity .45s;font:400 20px/1.4 'Segoe UI',sans-serif;letter-spacing:.06em;color:#e8dcd8;text-shadow:0 0 6px #000;background:linear-gradient(90deg,transparent,rgba(10,8,10,.55) 30%,rgba(10,8,10,.55) 70%,transparent)}
    .dp-end small{font-size:14px;letter-spacing:.5em;margin-top:22px;opacity:.7}`;
  document.head.appendChild(css);
  const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
  const TITLE = el('dp-title', 'THE DEEP<small>UNDER THE BLACK TOWER</small>');
  const BBAR = el('dp-boss', 'THE SHEPHERD<div class="bar"><b></b><i></i></div>'); const BB_I = BBAR.querySelector('i'), BB_B = BBAR.querySelector('b');
  const FELLED = el('dp-felled', 'SHEPHERD FELLED');
  const SUB = el('dp-sub', '');
  const WHITE = el('dp-white', ''); const END = el('dp-end', 'END OF THE DEEP<small>TO BE CONTINUED</small>');
  function bossBar(on) { BBAR.style.opacity = on ? '1' : '0'; }
  function bossBarSet() { const B = BOSS, tot = B.legs.reduce((s, l) => s + Math.max(0, l.hp), 0) + Math.max(0, B.hp), max = KNEE_HP * 3 + B.hpMax, k = tot / max; BB_I.style.transform = `scaleX(${k})`; BB_B.style.transform = `scaleX(${k})`; }
  // whether the Shepherd is down is kept in the save (user 2026-12-16): once felled it never stands in the chamber again
  // as the fight begins: a Tips box (js/objective.js), where to shoot first (user 2026-12-16)
  function legTip() { if (window.SCF_OBJ && window.SCF_OBJ.tip) window.SCF_OBJ.tip('Tips', ['Hit the joints on its legs first to bring the Shepherd down faster.'], 9000); }
  const shepDown = () => !!(window.SCF_SAVE && window.SCF_SAVE.get('shepherdDown'));
  function felled() { if (window.SCF_SAVE) window.SCF_SAVE.set('shepherdDown', true); setTimeout(() => { FELLED.style.opacity = '1'; tone(null, 0.25, 1.4, 'sine', 220, 220, 3.5, 0, 0.6); tone(null, 0.18, 1.4, 'sine', 330, 330, 3.5, 0.15, 0.6); tone(null, 0.12, 1.4, 'sine', 440, 440, 3.2, 0.3, 0.6); }, 1800); setTimeout(() => { FELLED.style.opacity = '0'; }, 6800); }
  function shake(k) { S.shake = Math.max(S.shake, k); }

  /* ================= where you can go, down there ================= */
  // the hall (between its pods), the passage through the gate when it is open, the chamber (round, about its pillars); the car while you are in it
  function walk(x, z, rad, y, ai) {   // (y, ai: only for the cover in the hall; see coverPush)
    rad = rad || 0.3;
    if (D.phase === 'arrive' || (D.phase === 'hall' && z > 1.15 && Math.abs(x) < 0.75)) { if (D.phase === 'arrive') return [clamp(x, -0.55, 0.55), clamp(z, CAR_Z - 0.5, CAR_Z + 0.5)]; }
    const inArena = z < GATE_Z - 4.5 || new V3(x - ARENA.x, 0, z - ARENA.z).length() < ARENA_R - 1.5;
    if (z > GATE_Z - 0.4 && !inArena) {   // the hall
      x = clamp(x, -(HALL_W - 1.3 - rad), HALL_W - 1.3 - rad); z = Math.min(z, CAR_Z + 0.4);
      if (z > CAR_Z - 0.85) x = clamp(x, -0.55, 0.55);   // (in the car: between its walls)
      if (GATE.open < 0.75) z = Math.max(z, GATE_Z + 0.4 + rad);
      for (let i = 0; i < N_ARCH; i++) { const az = archZ(i); if (Math.abs(z - az) < 1.45 + rad) x = clamp(x, -(9.9 - rad), 9.9 - rad); }
      for (const b of BULKS) if (b.st !== 'open') { const lo = b.z - SLAB_T - rad - 0.15, hi = b.z + SLAB_T + rad + 0.15; if (z < hi && z > lo) z = z > b.z ? hi : lo; }   // (a bulkhead still up)
      { const r = coverPush(x, z, rad, y, ai); x = clamp(r[0], -(HALL_W - 1.3 - rad), HALL_W - 1.3 - rad); z = r[1]; }   // (and the cover before them)
      return [x, z];
    }
    if (!inArena) {   // the passage
      x = clamp(x, -(4.9 - rad), 4.9 - rad); if (D.phase === 'boss' || D.phase === 'after' || D.phase === 'end' || D.phase === 'back') z = Math.min(z, GATE_Z - 6.6); return [x, z];
    }
    const r = new V3(x - ARENA.x, 0, z - ARENA.z); let rl = r.length();
    const exitOpen = (IRIS.open > 0.6 || (D.phase === 'back' && D.back !== 'startle')) && D.back !== 'startle' && Math.abs(x - ARENA.x) < 6.5 && z < ARENA.z - 20;
    if (rl > ARENA_R - 1.4 - rad && !(z > ARENA.z + 20 && Math.abs(x - ARENA.x) < 4.9) && !exitOpen) { r.multiplyScalar((ARENA_R - 1.4 - rad) / rl); x = ARENA.x + r.x; z = ARENA.z + r.z; }
    if (D.phase === 'boss' || D.phase === 'after' || D.phase === 'back') z = Math.min(z, GATE_Z - 6.6);
    if (D.phase === 'back') z = Math.max(z, ARENA.z - ARENA_R - 1.2);
    for (const pc of PILLARS) { const d = new V3(x - pc.x, 0, z - pc.z), l = d.length(), m = PILLAR_W + 0.55 + rad; if (l < m) { d.multiplyScalar(m / Math.max(l, 1e-3)); x = pc.x + d.x; z = pc.z + d.z; } }
    return [x, z];
  }
  const WALK = 1.55, RUN = 4.6, GRAV = 9.8, JUMP = 3.6;
  function step(dt) {
    if (D.phase === 'levels') { LV.step(dt); return; }   // (past the Shepherd, the levels have their own floors)
    if (!D.lock) if (window.SCF_FLY && SCF_FLY(P.pos, P.yaw, P.pitch, dt, P.vel, RUN)) { P.ground = false; return; }   // Admin settings: Noclip / Free fly
    if (D.lock) { P.vel.set(0, P.vel.y, 0); }
    else {
      if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
      if (keys.ArrowUp) P.pitch = Math.min(1.5, P.pitch + 1.3 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.5, P.pitch - 1.3 * dt);
      let fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const il = Math.hypot(fw, st); if (il > 1) { fw /= il; st /= il; }
      const spd = keys.ShiftLeft || keys.ShiftRight ? RUN : WALK, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
      const wx = (-sy * fw + cy * st) * spd, wz = (-cy * fw - sy * st) * spd, k = 1 - Math.exp(-(P.ground ? 10 : 2) * dt);
      P.vel.x += (wx - P.vel.x) * k; P.vel.z += (wz - P.vel.z) * k;
      if (keys.Space && P.ground) { P.vel.y = JUMP; P.ground = false; }
    }
    const np = walk(P.pos.x + P.vel.x * dt, P.pos.z + P.vel.z * dt, 0.3, P.pos.y);
    if (Math.abs(np[0] - (P.pos.x + P.vel.x * dt)) > 1e-4) P.vel.x *= 0.5; if (Math.abs(np[1] - (P.pos.z + P.vel.z * dt)) > 1e-4) P.vel.z *= 0.5;
    P.pos.x = np[0]; P.pos.z = np[1];
    if (P.ground) { P.pos.y = 0; P.vel.y = 0; } else { P.vel.y -= GRAV * dt; P.pos.y += P.vel.y * dt; if (P.pos.y <= 0) { if (P.vel.y < -2.5) T.footstep(1.4); P.pos.y = 0; P.vel.y = 0; P.ground = true; } }
    const hs = Math.hypot(P.vel.x, P.vel.z);
    if (P.ground && hs > 0.3) { const b0 = P.bob; P.bob += hs * dt; if (false && Math.floor(b0 / 0.72) !== Math.floor(P.bob / 0.72)) T.footstep(hs > 3 ? 1.0 : 0.6); }
  }

  /* ================= the lift's run ================= */
  function liftStand(x, z) {   // (the tower's own idea of where you can stand, widened into the car while its doors are open)
    if (L.k === null || L.doors < 0.6) return false;
    if (Math.abs(P.k - L.k) > 0 || Math.hypot(P.pos.x, P.pos.z) > 8) return false;
    return x > CAR_X - 0.42 && x < 5.05 && Math.abs(z) < 0.42;
  }
  T.setStand(liftStand);
  function liftCome(k) {
    if (L.st !== 'idle') return; L.st = 'coming'; L.t = 0; L.k = k; L.y = k * PITCH + 90; CAR.g.visible = true; CAR.g.position.set(CAR_X, L.y, 0); carGate(1);
    COMBAT.lamp(true, k);
    tone(null, 0.2, 0.8, 'sine', 523, 523, 0.5); tone(null, 0.2, 0.8, 'sine', 784, 784, 0.9, 0.35);
  }
  function liftTick(dt, t) {
    if (L.st === 'idle') { doorsSet(0); return; }
    L.t += dt; const base = L.k * PITCH;
    if (L.st === 'coming') {   // down the bundle, slowing
      const k = clamp(L.t / 7, 0, 1); L.y = base + 90 * (1 - easeOut3(k)); CAR.g.position.set(CAR_X, L.y, 0);
      if (!L.snd && ac()) L.snd = loop('rumble'); if (L.snd) L.snd.set(0.5 * (1 - k * 0.7) * clamp(L.t, 0, 1), 0.6 + (1 - k) * 0.8, new V3(4, L.y, 0));
      if (k >= 1) { L.st = 'opening'; L.t = 0; SND.clunk(new V3(4.4, base + 1, 0)); if (L.snd) L.snd.set(0, 1); }
    } else if (L.st === 'opening') {
      L.doors = ease(L.t / 1.6); if (L.t < 0.05) SND.gate(new V3(4.4, base + 1, 0)); if (L.t > 1.6) { L.st = 'open'; L.t = 0; }
    } else if (L.st === 'open') {
      const inCar = P.k === L.k && P.pos.x < CAR_X + 0.5 && Math.abs(P.pos.z) < 0.5 && Math.hypot(P.pos.x, P.pos.z) < 6 && P.ground;
      L.inside = inCar ? L.inside + dt : 0;
      if (L.inside > 0.6) { L.st = 'closing'; L.t = 0; D.phase = 'ride'; D.lock = true; L.off.set(clamp(P.pos.x - CAR_X, -0.45, 0.45), 0, clamp(P.pos.z, -0.45, 0.45)); SND.gate(new V3(4.4, base + 1, 0)); COMBAT.lamp(false); }
    } else if (L.st === 'closing') {
      const k = ease(L.t / 1.5); carGate(1 - k); L.doors = 1 - k; L.off.x += (clamp(L.off.x, -0.45, 0.3) - L.off.x) * Math.min(1, dt * 3);
      if (L.t > 1.6) { L.st = 'falling'; L.t = 0; L.v = 0; SND.clunk(CAR.g.position.clone().add(new V3(0, 3, 0))); }
    } else if (L.st === 'falling') {   // faster and faster, the platforms flashing up past the bars
      const tt = L.t, acc = tt < 1.5 ? 1.2 : tt < 6 ? 9 : 0; L.v = Math.min(44, L.v + acc * dt); L.y -= L.v * dt; CAR.g.position.set(CAR_X + (Math.random() - 0.5) * 0.004 * L.v, L.y, (Math.random() - 0.5) * 0.004 * L.v);
      if (!L.snd && ac()) L.snd = loop('rumble'); if (L.snd) L.snd.set(0.25 + L.v / 44 * 0.85, 0.55 + L.v / 44 * 1.1, CAR.g.position);
      shake(0.08 + L.v / 44 * 0.3);
      // each platform going by: a whoosh
      const kc = Math.floor((L.y + 1.5) / PITCH); if (L.lastK !== undefined && kc !== L.lastK) burst(null, 0.3 * L.v / 44, 0.4, 0.3, 'bandpass', 700, 1.5);
      L.lastK = kc;
      if (tt > 9.6 && tt < 10.6) CAR.light.intensity = Math.random() < 0.5 ? 0.3 : 3.2;
      if (tt > 10.4 && !L.jolt) { L.jolt = true; SND.impact(null); shake(1.6); for (let i = 0; i < 3; i++) burst(null, 0.6, 0.5, 0.5, 'highpass', 3000, 0.7, i * 0.15); }
      if (tt > 10.6) { D.fade = clamp((tt - 10.6) / 0.35, 0, 1); CAR.light.intensity = 0; CAR.lampMesh.visible = false; }
      if (tt > 11.6) toDeep();
    }
    CAR.g.updateMatrixWorld(true);
    doorsSet(L.doors);
    if (D.phase === 'ride') { const p = CAR.g.localToWorld(L.off.clone()); P.pos.set(p.x, p.y, p.z); P.vel.set(0, 0, 0); P.ground = true; }
  }

  /* ================= into the deep ================= */
  const GROUND_DEEP = new V3(0, 0, CAR_Z);
  // user 2026-12-16: if you carry the ball launcher, once you are down in The Deep a tip says its right button takes their shots (js/objective.js)
  function ballTip() { const E = window.Equip; if (!E || !E.has || !E.has('ballgun') || !window.SCF_OBJ || !window.SCF_OBJ.tip) return; window.SCF_OBJ.tip('Tips', ['With the ball launcher equipped, hold RMB to absorb incoming bullets.'], 9000); }
  function toDeep() {
    if (L.snd) { L.snd.stop(); L.snd = null; }
    D.phase = 'arrive'; D.t = 0; L.st = 'gone';
    deep.add(CAR.g); CAR.g.rotation.y = Math.PI / 2; CAR.g.position.set(0, CAR_TOP, CAR_Z); carGate(0); CAR.light.intensity = 0; CAR.lampMesh.visible = false;
    P.yaw += Math.PI / 2; D.lit.fill(0); D.litAt.fill(-1); GATE.open = 0; gateSet(0); D.fade = 1;
    if (!D.drone && ac()) D.drone = loop('drone');
    pagesDeep();
  }
  function gateSet(k) { GATE.open = k; GATE.leaves[0].position.x = -k * 5.4; GATE.leaves[1].position.x = k * 5.4; GATE.seam.visible = k < 0.02; }
  function arriveTick(dt, t) {
    D.t += dt; const tt = D.t;
    // the fall slows; the car comes down out of the ceiling and sets down
    const k = clamp(tt / 13, 0, 1), y = CAR_TOP * (1 - easeOut3(k)); CAR.g.position.set(0, y, CAR_Z); CAR.g.updateMatrixWorld(true);
    D.fade = tt < 0.8 ? 1 : clamp(1 - (tt - 0.8) / 1.4, 0, 1);
    if (tt > 0.9 && tt < 2.4) { const on = Math.random() < 0.55; CAR.light.color.setRGB(1, 0.25, 0.15); CAR.light.intensity = on ? 2.5 : 0.2; CAR.lampMesh.visible = on; CAR.lampMesh.material.color.setRGB(4, 0.6, 0.3); }
    if (tt >= 2.4 && tt < 2.6) { CAR.light.color.setRGB(1, 0.82, 0.62); CAR.light.intensity = 3.2; CAR.lampMesh.visible = true; CAR.lampMesh.material.color.setRGB(4, 3.3, 2.5); }
    if (tt > 1.0 && !D.windOn) { D.windOn = true; SND.groan(null); }
    // the floodlights, one arch at a time, down the hall
    for (let i = 0; i < N_ARCH; i++) { const at0 = 3.6 + i * 0.55; if (tt > at0 && D.litAt[i] < 0) { D.litAt[i] = t; SND.chunk(new V3(0, 24, archZ(i)), 0); } }
    if (D.drone) D.drone.set(clamp((tt - 2) / 6, 0, 1) * 0.3, 1);
    if (!D.lookSet) { D.lookSet = true; D.look = { p: () => new V3(0, lerp(-2, 6, clamp((tt - 1) / 8, 0, 1)), -60), rate: 1.2, until: 12.5 }; }
    if (k >= 1 && !D.landed) { D.landed = true; SND.clunk(CAR.g.position.clone()); shake(0.6); dust(new V3(0, 0, CAR_Z), 40, 2); }
    if (tt > 13.6 && CAR.open < 1) { if (CAR.open === 0) SND.gate(CAR.g.position.clone().add(new V3(0, 1, -0.7))); carGate(Math.min(1, CAR.open + dt / 1.4)); }
    if (tt > 14.4) { D.phase = 'hall'; D.lock = false; D.look = null; D.checkpoint = 'hall'; TITLE.style.opacity = '1'; setTimeout(() => { TITLE.style.opacity = '0'; }, 5200); setTimeout(ballTip, 6200); }
    const p = CAR.g.localToWorld(L.off.clone()); P.pos.set(p.x, Math.max(0, p.y), p.z); P.vel.set(0, 0, 0); P.ground = true;
  }
  /* ================= past the Shepherd, and the soldiers of the deep (js/deeplevels.js) ================= */
  const LV = initLevels({ deepMat, rayMat, DU, Kit, SND, tone, burst, spark, sparks, dust, shake, COMBAT, P, camera, keys, footstep: T.footstep, huskRig, HG, HG_ARMOR, pose, runPose, mix, KNEEL, STAND, huskSpheres, raySphere, crawlBits: CRAWL && CRAWL.bits,
    attachFx(sc) { for (const p of FXPTS) sc.add(p); },
    finish() { D.fin = true; WHITE.style.opacity = '1'; tone(null, 0.2, 1.6, 'sine', 110, 110, 6, 0, 2);   // the gantry is a freight lift: up, to the roof (towertop.html); ?noroof keeps the old end card
      if (/noroof/.test(location.search)) { setTimeout(() => { END.style.opacity = '1'; }, 3200); return; }
      setTimeout(() => { if (window.scfGo) window.scfGo('towertop.html', { bg: '#fff' }); else location.href = 'towertop.html'; }, 3400); },
  });
  LV.attach(deep);
  // the hall, as they see it: its walls and the bulkheads (rayWorld), its floor (walk), straight at you
  const HALLW = {
    ray: (o, d, max) => Math.min(rayWorld(o, d), max === undefined ? 400 : max),
    move(f, nx, nz, rad) { const r = walk(nx, nz, rad, f.pos.y, true); f.pos.x = r[0]; f.pos.z = r[1]; f.pos.y = 0; return true; },
    steer(f) { const v = new V3(P.pos.x - f.pos.x, 0, P.pos.z - f.pos.z), l = v.length(); return l > 1e-3 ? v.divideScalar(l) : v; },
    groundAt() { return 0; },
  };

  /* ================= the bulkheads: three walls across the hall, one after another ================= */
  // Each a slab of steel sixteen metres high from wall to wall, turrets on its face, a burning core (or two) set in it. Break the cores and
  // the wall goes up in a chain of blasts and sinks into the floor. The second keeps its core behind shutters that open for a moment at a
  // time; the third has two cores, and hatches at its foot that let crawlers out.
  const BULK_DEF = [
    { z: -60, cores: [[0, 3.4]], hp: 10, turrets: [[-7.6, 9.6], [7.6, 9.6]], label: 'DESTROY THE CORE' },
    { z: -108, cores: [[0, 3.4]], hp: 12, shutter: true, turrets: [[-7.6, 6.2], [7.6, 6.2], [0, 11.6]], label: 'HIT THE CORE WHILE THE SHUTTERS ARE OPEN' },
    { z: -156, cores: [[-4.5, 3.4], [4.5, 3.4]], hp: 7, hatches: [-8.6, 8.6], turrets: [[-7.6, 7.4], [7.6, 7.4], [-3.6, 12], [3.6, 12]], label: 'DESTROY BOTH CORES' },
  ];
  const SLAB_W = 10.6, SLAB_H = 16, SLAB_T = 0.6;
  const coreGeo = new THREE.SphereGeometry(0.62, 18, 14);
  const BULKS = BULK_DEF.map((B, bi) => {
    // the frame, which stays: posts against the walls, a beam over, a slot across the floor
    const fk = new Kit();
    for (const s of [-1, 1]) {
      fk.abox(s * SLAB_W, 0, B.z - 1.1, s * (HALL_W + 0.1), SLAB_H + 2.6, B.z + 1.1, 1); fk.abox(s * (SLAB_W + 0.02), 0.6, B.z + 1.1, s * (SLAB_W + 0.6), SLAB_H, B.z + 1.18, 12);
      for (let y = 1; y < SLAB_H; y += 2.5) fk.abox(s * (SLAB_W - 0.22), y, B.z - 0.9, s * SLAB_W, y + 0.5, B.z + 0.9, 3);
      fk.abox(s * (SLAB_W + 0.3), SLAB_H + 0.3, B.z + 1.1, s * (SLAB_W + 0.6), SLAB_H + 0.55, B.z + 1.3, 5);
    }
    fk.abox(-HALL_W, SLAB_H, B.z - 1.3, HALL_W, SLAB_H + 2.6, B.z + 1.3, 1); for (let x = -10; x <= 10.01; x += 2.5) fk.abox(x - 0.3, SLAB_H + 0.4, B.z + 1.3, x + 0.3, SLAB_H + 2.2, B.z + 1.5, 3);
    fk.abox(-SLAB_W, 0.0, B.z - 0.9, SLAB_W, 0.025, B.z + 0.9, 12);
    const frame = new THREE.Mesh(fk.take(), deepMat); frame.frustumCulled = false; deep.add(frame);
    // the slab, which goes: ribbed, posts up its face, stripes at its foot and head, the cores' housings, the hatches
    const g = new THREE.Group(); g.position.set(0, 0, B.z); deep.add(g);
    const sk = new Kit(), F = SLAB_T;
    sk.abox(-SLAB_W, 0, -F, SLAB_W, SLAB_H, F, 1);
    for (let y = 1.6; y < SLAB_H - 0.8; y += 2.4) { sk.abox(-SLAB_W, y, F, SLAB_W, y + 0.3, F + 0.16, 3); sk.abox(-SLAB_W, y, -F - 0.16, SLAB_W, y + 0.3, -F, 3); }
    for (const x of [-7.6, -3.6, 3.6, 7.6]) sk.abox(x - 0.35, 0, F, x + 0.35, SLAB_H, F + 0.3, 1);
    sk.abox(-SLAB_W, 0, F, SLAB_W, 1.1, F + 0.12, 12); sk.abox(-SLAB_W, SLAB_H - 0.6, F, SLAB_W, SLAB_H, F + 0.12, 12);
    for (const x of [-9.2, -5.6, 5.6, 9.2]) sk.abox(x - 0.18, SLAB_H - 1.4, F + 0.1, x + 0.18, SLAB_H - 1.1, F + 0.34, 5);
    for (const [cx, cy] of B.cores) {
      sk.abox(cx - 1.75, cy - 1.75, F, cx + 1.75, cy + 1.75, F + 0.14, 12); sk.abox(cx - 1.45, cy - 1.45, F + 0.1, cx + 1.45, cy + 1.45, F + 0.18, 3);
      { const tg = new THREE.TorusGeometry(1.05, 0.2, 8, 28); tg.translate(cx, cy, F + 0.3); sk.geo(tg, 1); }
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) sk.abox(cx + dx * 1.2 - 0.18, cy + dy * 1.2 - 0.18, F + 0.1, cx + dx * 1.2 + 0.18, cy + dy * 1.2 + 0.18, F + 0.5, 1);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; sk.beam(new V3(cx + Math.cos(a) * 0.3, cy + Math.sin(a) * 0.3, F + 0.95), new V3(cx + Math.cos(a) * 1.05, cy + Math.sin(a) * 1.05, F + 0.32), 0.06, 0.06, 3); }
    }
    for (const hx of B.hatches || []) { sk.abox(hx - 0.85, 0, F + 0.05, hx + 0.85, 1.3, F + 0.1, 3); sk.abox(hx - 1.0, 1.3, F, hx + 1.0, 1.5, F + 0.32, 1); sk.abox(hx - 0.3, 1.55, F + 0.1, hx + 0.3, 1.72, F + 0.26, 6); }
    const slab = new THREE.Mesh(sk.take(), deepMat); slab.frustumCulled = false; g.add(slab);
    const cores = B.cores.map(([cx, cy]) => { const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.15) }); const m = new THREE.Mesh(coreGeo, mat); m.position.set(cx, cy, F + 0.3); g.add(m); return { m, mat, hp: B.hp, max: B.hp, dead: false, flash: 0 }; });
    // the shutters: two plates that slide apart in front of the core, and back
    const sh = B.shutter ? [-1, 1].map((s) => { const k = new Kit(); k.abox(-0.7, -1.45, -0.08, 0.7, 1.45, 0.08, 1); for (let y = -1.25; y < 1.3; y += 0.42) k.abox(-0.62, y, 0.08, 0.62, y + 0.12, 0.14, 3); k.abox(s > 0 ? -0.7 : 0.62, -1.45, 0.08, s > 0 ? -0.62 : 0.7, 1.45, 0.16, 12);
      const m = new THREE.Mesh(k.take(), deepMat); m.position.set(B.cores[0][0] + s * 0.7, B.cores[0][1], F + 1.02); g.add(m); return m; }) : null;
    const turrets = B.turrets.map(([x, y]) => LV.foes.spawn('turret', new V3(x, y, B.z + F + 0.3), { n: new V3(0, 0, 1), dormant: true, tag: 'B' + bi, range: 46 }, HALLW));
    return { B, bi, z: B.z, g, slab, cores, sh, shOpen: 0, cyc: 0, turrets, st: 'idle', t: 0, y: 0, nb: 0, hatchT: 2, hatchI: 0, snd: null };
  });
  const BULK_Z = BULKS.map((b) => b.z);

  /* ================= cover on the way to each bulkhead (2026-12-07, user: no fighting out in the open) ================= */
  // Seven pieces before each bulkhead, staggered left and right so you can work forward from one to the next and lean out to shoot
  // (at the shutters of #2 too). Tall enough to hide you from the turrets up on the slab's face. They stop you, the sleepers and the
  // soldiers (walk), and they stop rounds both ways (rayWorld: your shots, their bolts, their line of sight).
  // [type, x0, x1, dz0, dz1, height]: dz is measured from the bulkhead's z toward you (+z).
  const COVER_PLAN = [
    ['wall', -8.2, -4.4, 33.6, 34.4, 2.7], ['crates', 4.4, 6.8, 33.0, 35.0, 2.6],
    ['block', -1.3, 1.3, 24.4, 25.6, 3.4],
    ['wall', 3.6, 7.6, 16.6, 17.4, 2.9], ['crates', -7.4, -5.0, 16.0, 18.0, 2.6],
    ['pillar', -5.8, -4.4, 8.3, 9.7, 4.2], ['pillar', 4.4, 5.8, 8.3, 9.7, 4.2],
  ];
  // the last stretch, from the third bulkhead to the gate: dz from the gate (clear of where the two big ones drop in, and of the way through)
  const COVER_LAST = [
    ['wall', -8.2, -4.4, 25.6, 26.4, 2.7], ['crates', 4.4, 6.8, 25.0, 27.0, 2.6],
    ['block', -1.3, 1.3, 18.4, 19.6, 3.4],
    ['pillar', -5.8, -4.4, 10.3, 11.7, 4.2], ['pillar', 4.4, 5.8, 10.3, 11.7, 4.2],
  ];
  const COVER = [];
  { const ck = new Kit();
    for (const [bz, plan] of [...BULK_DEF.map((B) => [B.z, COVER_PLAN]), [GATE_Z, COVER_LAST]]) for (const [type, x0, x1, d0, d1, h] of plan) {
      const z0 = bz + d0, z1 = bz + d1; COVER.push({ x0, x1, z0, z1, h });
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (type === 'wall') {   // a concrete barrier: a footing, the panel, a steel cap, stripes at its foot, ribs down both faces
        ck.abox(x0 - 0.12, 0, z0 - 0.12, x1 + 0.12, 0.35, z1 + 0.12, 4); ck.abox(x0, 0.35, z0, x1, h - 0.12, z1, 4); ck.abox(x0 - 0.05, h - 0.12, z0 - 0.05, x1 + 0.05, h, z1 + 0.05, 1);
        for (const zz of [z0, z1]) { const s = zz === z0 ? -1 : 1; ck.abox(x0, 0.35, zz, x1, 0.75, zz + s * 0.03, 12); for (let x = x0 + 0.5; x < x1 - 0.2; x += 1.1) ck.abox(x - 0.07, 0.75, zz, x + 0.07, h - 0.12, zz + s * 0.05, 3); }
      } else if (type === 'crates') {   // two crates side by side, a third on top, steel at their edges
        const hh = h / 2, w = (x1 - x0) / 2;
        const crate = (ax0, ay0, az0, ax1, ay1, az1) => { ck.abox(ax0 + 0.04, ay0, az0 + 0.04, ax1 - 0.04, ay1 - 0.04, az1 - 0.04, 15);
          for (const [ex, ez] of [[ax0, az0], [ax1, az0], [ax0, az1], [ax1, az1]]) ck.abox(ex - 0.05, ay0, ez - 0.05, ex + 0.05, ay1, ez + 0.05, 1);
          ck.abox(ax0, ay1 - 0.06, az0, ax1, ay1, az1, 1); ck.abox(ax0, ay0, az0, ax1, ay0 + 0.06, az1, 1); };
        crate(x0, 0, z0, x0 + w - 0.02, hh, z1); crate(x0 + w + 0.02, 0, z0 + 0.1, x1, hh, z1 - 0.1); crate(x0 + 0.15, hh, z0 + 0.12, x1 - 0.2, h, z1 - 0.15);
      } else if (type === 'block') {   // a squat concrete block, chamfered by its cap, a stripe round it
        ck.abox(x0, 0, z0, x1, h, z1, 4); ck.abox(x0 - 0.04, 1.0, z0 - 0.04, x1 + 0.04, 1.35, z1 + 0.04, 12); ck.abox(x0 + 0.15, h, z0 + 0.15, x1 - 0.15, h + 0.12, z1 - 0.15, 1);
      } else {   // a steel pillar: stripes at its foot, a red lamp at its head
        ck.abox(x0 - 0.1, 0, z0 - 0.1, x1 + 0.1, 0.3, z1 + 0.1, 3); ck.abox(x0, 0.3, z0, x1, h, z1, 1); ck.abox(x0 - 0.02, 0.3, z0 - 0.02, x1 + 0.02, 1.1, z1 + 0.02, 12);
        for (let y = 1.6; y < h - 0.3; y += 0.9) ck.abox(x0 - 0.04, y, z0 - 0.04, x1 + 0.04, y + 0.1, z1 + 0.04, 3);
        ck.abox(cx - 0.12, h, cz - 0.12, cx + 0.12, h + 0.14, cz + 0.12, 6);
      }
    }
    const m = new THREE.Mesh(ck.take(), deepMat); m.frustumCulled = false; deep.add(m); }
  function coverPush(x, z, rad, y, ai) {   // (out of any cover you would be inside; the soldiers and sleepers also slide toward its nearer end)
    if ((y || 0) > 2.5) return [x, z];   // (up on the catwalks: above it all)
    for (const c of COVER) {
      if ((y || 0) > c.h) continue;
      const qx = clamp(x, c.x0, c.x1), qz = clamp(z, c.z0, c.z1), dx = x - qx, dz = z - qz, l2 = dx * dx + dz * dz;
      if (l2 >= rad * rad) continue;
      if (l2 > 1e-8) { const k = rad / Math.sqrt(l2); x = qx + dx * k; z = qz + dz * k; }
      else { const L = [x - c.x0, c.x1 - x, z - c.z0, c.z1 - z], mn = Math.min(L[0], L[1], L[2], L[3]);
        if (mn === L[0]) x = c.x0 - rad; else if (mn === L[1]) x = c.x1 + rad; else if (mn === L[2]) z = c.z0 - rad; else z = c.z1 + rad; }
      if (ai && Math.abs(dz) >= Math.abs(dx)) x += (x < (c.x0 + c.x1) / 2 ? -1 : 1) * 0.05;
    }
    return [x, z];
  }
  function rayCover(o, d, best) {   // (the nearest cover a ray strikes, if nearer than best)
    for (const c of COVER) {
      let t0 = 0, t1 = best, miss = false;
      for (let a = 0; a < 3; a++) {
        const oo = a === 0 ? o.x : a === 1 ? o.y : o.z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z, lo = a === 0 ? c.x0 : a === 1 ? 0 : c.z0, hi = a === 0 ? c.x1 : a === 1 ? c.h : c.z1;
        if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { miss = true; break; } continue; }
        let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) { miss = true; break; }
      }
      if (!miss && t0 > 1e-4 && t0 < best) best = t0;
    }
    return best;
  }
  function bulkTick(dt, t) {
    for (const b of BULKS) {
      b.t += dt;
      if (b.st === 'idle') { if (D.phase === 'hall' && P.pos.z < b.z + 44) { b.st = 'on'; b.t = 0; for (const f of b.turrets) f.dormant = false; SND.horn(new V3(0, 12, b.z)); SND.groan(new V3(0, 8, b.z)); D.red = Math.max(D.red, 0.6); } }
      else if (b.st === 'on') {
        if (b.sh) {   // shut 3.4 s, open 2.4
          b.cyc += dt; const ph = b.cyc % 5.8, open = ph > 3.4, o0 = b.shOpen; b.shOpen = clamp(b.shOpen + (open ? dt / 0.25 : -dt / 0.3), 0, 1);
          const cp = new V3(b.B.cores[0][0], b.y + b.B.cores[0][1], b.z + 1.2);
          if ((o0 === 0 && b.shOpen > 0) || (o0 === 1 && b.shOpen < 1)) SND.gate(cp);
          if (ph > 2.9 && ph - dt <= 2.9) { tone(cp, 0.14, 0.4, 'square', 880, 880, 0.1); tone(cp, 0.14, 0.4, 'square', 880, 880, 0.1, 0.2); }
        }
        if (b.B.hatches) {   // crawlers out of the hatches at its foot, never more than four about
          b.hatchT -= dt;
          if (b.hatchT <= 0) { b.hatchT = 6.0; if (LV.foes.alive((f) => f.tag === 'H' + b.bi).length < 3) { const hx = b.B.hatches[b.hatchI++ % b.B.hatches.length]; LV.foes.spawn('crawler', new V3(hx, 0, b.z + SLAB_T + 0.7), { how: 'run', tag: 'H' + b.bi }, HALLW); SND.gate(new V3(hx, 0.8, b.z + 1)); } }   // (user 2026-12-16: too many; was every 3.6 s, up to four)
        }
        if (b.cores.every((c) => c.dead)) { b.st = 'blast'; b.t = 0; b.nb = 0; clearSmall(); }
      } else if (b.st === 'blast') {   // a chain of blasts across its face; the turrets go with it
        if (b.t > b.nb * 0.12 && b.t < 1.7) { b.nb++; LV.boom(new V3(rnd(-9.5, 9.5), rnd(1, SLAB_H - 1), b.z + SLAB_T + 0.3), 0.01, 0, HALLW, b.nb % 4 === 1, 0.12); if (b.nb === 2) for (const f of b.turrets) if (f.alive) LV.foes.kill(f, f.pos.clone()); }
        if (b.t > 1.9) { b.st = 'down'; b.t = 0; SND.impact(new V3(0, 4, b.z)); SND.groan(new V3(0, 6, b.z)); if (ac()) b.snd = loop('rumble'); }
      } else if (b.st === 'down') {   // and down into the floor
        const k = clamp(b.t / 2.6, 0, 1); b.y = -(SLAB_H + 1.2) * k * k; b.g.position.y = b.y; b.g.position.x = (Math.random() - 0.5) * 0.1 * (1 - k);
        for (const f of b.turrets) if (f.g) f.g.position.y = b.y;
        shake(0.22 * (1 - k) + 0.05); if (Math.random() < dt * 16) dust(new V3(rnd(-10, 10), 0, b.z + rnd(-1.2, 1.2)), 6, 1.4); if (Math.random() < dt * 10) sparks(new V3(rnd(-10, 10), 0.1, b.z + SLAB_T + 0.1), 8, 5);
        if (b.snd) b.snd.set(0.7 * (1 - k * 0.6), 0.45 + 0.3 * (1 - k), new V3(0, 4, b.z));
        if (k >= 1) { b.st = 'open'; b.g.visible = false; for (const f of b.turrets) if (f.g) f.g.visible = false; if (b.snd) { b.snd.stop(); b.snd = null; } SND.clunk(new V3(0, 0, b.z)); shake(0.6); }
      }
      // the cores burn (brighter when it wakes, a flash when struck); the shutters
      for (const c of b.cores) {
        c.flash = Math.max(0, c.flash - dt * 6);
        if (c.dead) { c.mat.color.setRGB(0.06, 0.02, 0.015); if (b.st === 'on' && Math.random() < dt * 4) sparks(c.m.getWorldPosition(new V3()), 3, 2); continue; }
        const pu = 0.75 + 0.25 * Math.sin(t * 6 + b.bi), on = b.st === 'idle' ? 0.35 : 1; c.mat.color.setRGB((5 * pu + c.flash * 6) * on, (0.45 * pu + c.flash * 6) * on, (0.12 + c.flash * 6) * on);
      }
      if (b.sh) { const cx = b.B.cores[0][0]; b.sh[0].position.x = cx - 0.7 - b.shOpen * 1.5; b.sh[1].position.x = cx + 0.7 + b.shOpen * 1.5; }
    }
  }
  // a bulkhead down takes the small fry with it (user 2026-12-16): the sleepers and the soldiers of the waves fall, the hatch crawlers just
  // go (no blast of their own); the bulkheads' turrets stay
  function clearSmall() {
    for (const h of husks) if (h.st !== 'dead' && h.st !== 'pod' && !h.gone) { h.hp = Math.min(h.hp, 1e-6); hurtHusk(h, 1, h.root.position.clone().setY(h.pos.y + 0.8)); }
    LV.foes.clear((f) => f.alive && f.type === 'crawler' && f.tag && f.tag[0] === 'H');
    for (const f of LV.foes.alive((f) => f.tag && (f.tag[0] === 'W' || f.tag[0] === 'H') && f.type !== 'crawler')) LV.foes.kill(f, f.pos.clone());
  }
  function hurtCore(b, c, p) {
    if (b.st !== 'on' || (b.sh && b.shOpen < 0.6)) { sparks(p, 10, 5); SND.ping(p); return null; }   // (asleep, or behind its shutters)
    c.hp -= (window.SCF_DMG ? SCF_DMG(GD(), c.hp) : GD()); c.flash = 1; sparks(p, 16, 6); SND.ping(p); burst(p, 0.4, 0.5, 0.1, 'bandpass', 600, 1.5);   // (Admin settings: Damage)
    if (c.hp <= 0) { c.dead = true; LV.boom(p.clone().setZ(p.z + 0.6), 0.01, 0, HALLW, true, 0.3); return 'kill'; }
    return 'hit';
  }
  const BKBAR = el('dp-boss', '<span>BULKHEAD</span><div class="bar"><b></b><i></i></div>'); const BK_T = BKBAR.querySelector('span'), BK_I = BKBAR.querySelector('i'), BK_B = BKBAR.querySelector('b');
  function bulkHud() {
    const b = D.phase === 'hall' ? BULKS.find((x) => x.st === 'on' && P.pos.z < x.z + 50 && P.pos.z > x.z) : null;
    BKBAR.style.opacity = b ? '1' : '0'; if (!b) return;
    const tot = b.cores.reduce((s, c) => s + Math.max(0, c.hp), 0), max = b.cores.reduce((s, c) => s + c.max, 0), k = tot / max;
    const txt = `BULKHEAD ${b.bi + 1} OF ${BULKS.length}<small style="display:block;font-size:11px;letter-spacing:.3em;opacity:.65;margin-top:7px">${b.B.label}</small>`;
    if (BK_T._h !== txt) { BK_T.innerHTML = txt; BK_T._h = txt; }
    BK_I.style.transform = `scaleX(${k})`; BK_B.style.transform = `scaleX(${k})`;
  }
  function toRoof() {   // through the round door, into the light, and up: the roof of the tower (towertop.html). ?noroof keeps the old end card.
    D.fin = true; bossBar(false); BKBAR.style.opacity = '0';
    if (IRIS.snd) { IRIS.snd.stop(); IRIS.snd = null; } if (BOSS.beamSnd) { BOSS.beamSnd.stop(); BOSS.beamSnd = null; }
    if (/noroof/.test(location.search)) { END.style.opacity = '1'; return; }
    // (user 2026-12-14: the light gate now leads to the machine abyss under the sewer, js/sewer.js; towertop.html is no longer reached from here)
    try { sessionStorage.setItem('scfFrom', 'shepherd'); sessionStorage.setItem('scfGun', S.has ? '1' : '0'); } catch (e) { /* fine */ }
    if (window.scfGo) window.scfGo('sewer.html#fromshepherd', { bg: '#fff' }); else location.href = 'sewer.html#fromshepherd';
  }
  function enterLevels(i) {   // (the seven levels past the Shepherd, js/deeplevels.js: no longer reached, user 2026-12-13; kept for the console only)
    D.phase = 'levels'; D.lock = false; D.look = null; bossBar(false); BKBAR.style.opacity = '0';
    if (IRIS.snd) { IRIS.snd.stop(); IRIS.snd = null; } if (BOSS.beamSnd) { BOSS.beamSnd.stop(); BOSS.beamSnd = null; }
    if (D.drone) D.drone.set(0.12, 0.85);
    LV.start(i || 0); setTimeout(() => { WHITE.style.opacity = '0'; }, 150);
  }

  // the waves: pods that break in turn down the hall
  function podsIn(z0, z1, n, side) {
    const c = PODS.filter((p) => p.row === 0 && p.p.z < z0 && p.p.z > z1 && p.p.z > GATE_Z && (side === undefined || Math.sign(p.p.x) === side) && !p.used);
    const out = []; for (let i = 0; i < n && c.length; i++) { const j = Math.floor(hash1(i * 7.7 + z0) * c.length); out.push(c[j]); c[j].used = true; c.splice(j, 1); } return out;
  }
  for (const pd of PODS) if (BULK_Z.some((z) => Math.abs(pd.p.z - z) < 1.8)) pd.used = true;   // (none out of the pods behind the bulkheads' frames)
  const CW = 29.8;   // the catwalks' floor: gunners come up onto them
  D.waves = [
    { at: -14, pods: [...podsIn(-26, -56, 3, -1), ...podsIn(-30, -56, 3, 1)], foes: [['gunner', 5, -42, { how: 'rise', y: CW, hold: true, delay: 2.5 }]] },
    { at: -66, pods: [...podsIn(-72, -104, 4, -1), ...podsIn(-74, -104, 3, 1), ...podsIn(-28, -50, 1, 1)], foes: [['gunner', -5, -90, { how: 'rise', y: CW, hold: true, delay: 1.5 }], ['brute', 0, -98, { how: 'drop', dropH: 16, delay: 6 }]] },
    { at: -114, pods: [...podsIn(-118, -152, 4, -1), ...podsIn(-120, -152, 4, 1), ...podsIn(-70, -100, 2)], foes: [['gunner', -6, -138, { how: 'rise', y: CW, hold: true, delay: 1 }], ['gunner', 6, -138, { how: 'rise', y: CW, hold: true, delay: 2.2 }], ['brute', -2, -146, { how: 'drop', dropH: 16, delay: 8 }]] },
    { at: -160, pods: [...podsIn(-164, -190, 4, -1), ...podsIn(-164, -190, 4, 1), ...podsIn(-118, -150, 2)], foes: [['gunner', -7, -162, { how: 'rise', y: CW, hold: true, delay: 1.5 }], ['gunner', 7, -162, { how: 'rise', y: CW, hold: true, delay: 2.5 }], ['marksman', 0, -186, { how: 'rise', y: CW, hold: true, delay: 3 }], ['brute', -3, -178, { how: 'drop', dropH: 16, delay: 4 }], ['brute', 3, -184, { how: 'drop', dropH: 16, delay: 8 }]] },
  ];
  for (const w of D.waves) { w.st = 'wait'; w.husks = []; }
  function hallTick(dt, t, fdt = dt, ft = t) {
    // the waves: each when you come far enough down the hall, or when the one before it is down
    for (let i = 0; i < D.waves.length; i++) {
      const w = D.waves[i], prev = D.waves[i - 1];
      if (w.st === 'wait' && P.pos.z < w.at && (!prev || prev.st !== 'wait')) {
        w.st = 'on'; D.red = 1; SND.groan(new V3(0, 10, P.pos.z - 20));
        w.pods.forEach((pd, j) => { w.husks.push(makeHusk(pd, 1.2 + j * rnd(0.45, 0.8))); });
        for (const [type, x, z, o] of w.foes || []) LV.foes.spawn(type, new V3(x, o.y || 0, z), Object.assign({ tag: 'W' + i }, o), HALLW);
      }
      if (w.st === 'on' && w.husks.every((h) => h.st === 'dead') && LV.foes.alive((f) => f.tag === 'W' + i).length === 0) w.st = 'done';
    }
    bulkTick(fdt, ft); bulkHud();
    // when they are all down: the gate
    if (BULKS.every((b) => b.st === 'open') && GATE.target === 0) { GATE.target = 1; GATE.t = 0; SND.horn(new V3(0, 10, GATE_Z)); SND.groan(new V3(0, 8, GATE_Z)); }   // (2026-12-08, user: the gate opens once the three bulkheads are down; the hall need not be cleared)
    if (GATE.target === 1 && GATE.open < 1) { GATE.t += dt; const k = clamp((GATE.t - 1.5) / 8, 0, 1); gateSet(ease(k)); if (k > 0 && k < 1) { shake(0.12); if (Math.random() < dt * 6) dust(new V3(rnd(-1, 1) * 5 * k, 0, GATE_Z), 4, 1); if (!GATE.snd && ac()) GATE.snd = loop('rumble'); if (GATE.snd) GATE.snd.set(0.5, 0.5, new V3(0, 6, GATE_Z)); } if (k >= 1 && GATE.snd) { GATE.snd.stop(); GATE.snd = null; SND.clunk(new V3(0, 3, GATE_Z)); } D.litAt[N_ARCH + 1] = D.litAt[N_ARCH + 1] < 0 && k > 0.2 ? t : D.litAt[N_ARCH + 1]; }
    // into the chamber
    if (P.pos.z < ARENA.z + 22 && GATE.open > 0.9) startArena();
  }
  function startArena() {
    if (GATE.snd) { GATE.snd.stop(); GATE.snd = null; }   // (in before the leaves had quite stopped)
    if (window.SCF_WATCH) window.SCF_WATCH.clear();        // (the gate shuts behind you: the watch does not carry you back through it)
    if (shepDown()) {   // (felled before, in this save: the chamber is empty and its round door opens)
      D.phase = 'after'; D.t = 5.5; D.checkpoint = 'arena'; D.look = null; for (const h of husks) if (!h.gone && h.st !== 'dead') { h.gone = true; deep.remove(h.root); }
      LV.foes.clear((f) => f.alive && f.tag && (f.tag[0] === 'W' || f.tag[0] === 'H')); for (const w of D.waves) w.st = 'done';
      bossShow(false); BOSS.st = 'dead'; BOSS.dead = true; bossBar(false); return;
    }
    D.phase = 'boss'; D.t = 0; D.checkpoint = 'arena';
    // whatever of the hall is still about stays behind the gate as it shuts: gone, and its waves counted done
    for (const h of husks) if (!h.gone && h.st !== 'dead') { h.gone = true; deep.remove(h.root); }
    LV.foes.clear((f) => f.alive && f.tag && (f.tag[0] === 'W' || f.tag[0] === 'H')); for (const w of D.waves) w.st = 'done';
    GATE.target = 0; GATE.closing = 0; SND.groan(new V3(0, 8, GATE_Z));
    for (let i = 0; i < 4; i++) setTimeout(() => SND.chunk(new V3(ARENA.x + Math.cos(i * 1.6) * 30, 14, ARENA.z + Math.sin(i * 1.6) * 30), 0), 900 + i * 380);
    setTimeout(() => { D.litAt[N_ARCH] = U.uTime.value; }, 900);
    bossReset(true); BOSS.st = 'wait';
    D.look = null;
  }
  function bossPhaseTick(dt, t, fdt = dt, ft = t) {
    D.t += dt;
    if (GATE.open > 0) { gateSet(Math.max(0, GATE.open - dt / 1.2)); if (GATE.open === 0) { SND.impact(new V3(0, 4, GATE_Z)); shake(0.6); } }
    if (BOSS.st === 'wait' && D.t > 2.2) { BOSS.st = 'drop'; BOSS.t = 0; BOSS.landed = BOSS.screamed = false; SND.horn(new V3(ARENA.x, 50, ARENA.z)); D.lock = true; D.look = { p: () => bossBody().add(new V3(0, 1.5, 0)), rate: 3.5, until: 99 }; }
    if (BOSS.st === 'idle' && D.lock && !D.lockOff) { D.lockOff = true; D.lock = false; D.look = null; }
    bossTick(fdt, ft); shockTick(fdt); bossBarSet();
    if (BOSS.st === 'dead' && D.phase === 'boss') { D.phase = 'after'; D.t = 0; }
  }
  // Back from the sewer's side of the round door (js/sewer.js, user 2026-12-16): you stand in the light behind it and it opens on the
  // chamber. The Shepherd felled (the save says): the chamber is empty and the door stays open. Not yet felled: it stands there with its
  // back to you; a few steps in it starts, a line says you are early, the door shuts behind you and the fight is on. Felled, the door opens
  // again as ever.
  function fromSewer() {
    if (L.snd) { L.snd.stop(); L.snd = null; }
    D.phase = 'back'; D.t = 0; D.bt = 0; L.st = 'gone'; D.lit.fill(0); D.litAt.fill(-1); GATE.open = 0; gateSet(0); D.fade = 0; D.checkpoint = 'arena';
    for (const w of D.waves) w.st = 'done';
    P.pos.set(ARENA.x, 0, ARENA.z - ARENA_R - 1.0); P.yaw = Math.PI; P.pitch = 0.1; P.vel.set(0, 0, 0); P.ground = true; D.lock = true; D.look = null;
    irisSet(0); DU.uExit.value = 0; WHITE.style.transition = 'none'; WHITE.style.opacity = '1'; setTimeout(() => { WHITE.style.transition = 'opacity 3.2s'; WHITE.style.opacity = '0'; }, 700); setTimeout(() => { WHITE.style.transition = ''; }, 4200);
    if (shepDown()) { D.back = 'gone'; bossShow(false); BOSS.st = 'dead'; BOSS.dead = true; }
    else { D.back = 'early'; bossReset(false); BOSS.cd = { sweep: 99, stomp: 99, call: 99, pulse: 99 }; D.lit[N_ARCH] = 1; D.litAt[N_ARCH] = 0; }
    if (!D.drone && ac()) D.drone = loop('drone');
    pagesDeep();
  }
  function backTick(dt, t) {
    D.t += dt; const door = new V3(ARENA.x, 9, ARENA.z - ARENA_R), inZ = P.pos.z - (ARENA.z - ARENA_R);
    // the door opens on the chamber
    if (D.back !== 'startle' && D.t > 0.9 && IRIS.open < 1) {
      if (!IRIS.snd && ac()) { IRIS.snd = loop('rumble'); SND.horn(door); } if (IRIS.snd) IRIS.snd.set(0.4, 0.4, door);
      irisSet(Math.min(1, IRIS.open + dt / 3.4)); DU.uExit.value = IRIS.open; shake(0.1);
      if (IRIS.open >= 1 && IRIS.snd) { IRIS.snd.stop(); IRIS.snd = null; SND.clunk(new V3(ARENA.x, 4, ARENA.z - ARENA_R)); }
    }
    if (D.lock && D.back !== 'startle' && IRIS.open > 0.8) D.lock = false;
    if (D.back === 'gone') { if (inZ > 3 && IRIS.open >= 1) { D.phase = 'after'; D.t = 10; } return; }
    if (D.back === 'early' && inZ > 7) {   // it had not looked for you from this side
      D.back = 'startle'; D.bt = 0; if (IRIS.snd) { IRIS.snd.stop(); IRIS.snd = null; }
      SND.scream(bossBody()); BOSS.flash = 1; shake(0.9); D.look = { p: () => bossBody().add(new V3(0, 1.5, 0)), rate: 3.5, until: 99 };
      SUB.textContent = window.SCF_T ? window.SCF_T("You're here too early.") : "You're here too early."; SUB.style.opacity = '1'; setTimeout(() => { SUB.style.opacity = '0'; }, 4200);
    }
    if (D.back === 'startle') {
      D.bt += dt; const B = BOSS, want = Math.atan2(P.pos.x - B.pos.x, P.pos.z - B.pos.z);
      B.yaw += wrapPi(want - B.yaw) * Math.min(1, dt * 7); B.h = 13 + 3.2 * Math.sin(clamp(D.bt / 0.8, 0, 1) * Math.PI);   // (it whips round and rears)
      if (D.bt > 1.0 && IRIS.open > 0) { irisSet(Math.max(0, IRIS.open - dt / 1.5)); DU.uExit.value = IRIS.open; if (IRIS.open === 0) { SND.impact(door); shake(0.6); } }   // (the door shuts behind you)
      if (D.bt > 3.4 && IRIS.open === 0) { D.phase = 'boss'; D.t = 3; D.back = null; D.look = null; D.lock = false; D.lockOff = true; B.st = 'idle'; B.t = 0; B.h = 13; B.cd = { sweep: 3.5, stomp: 2, call: 22, pulse: 6 }; bossBar(true); legTip(); return; }
    }
    bossTick(0, t);
  }
  function afterTick(dt, t) {
    D.t += dt; bossTick(dt, t);
    if (D.t > 2 && D.t < 5) { const k = (D.t - 2) / 3; D.lit[N_ARCH] = 1 - k; }
    if (D.t > 5.5 && IRIS.open < 1) { if (!IRIS.snd && ac()) { IRIS.snd = loop('rumble'); SND.horn(new V3(ARENA.x, 9, ARENA.z - ARENA_R)); } if (IRIS.snd) IRIS.snd.set(0.4, 0.4, new V3(ARENA.x, 9, ARENA.z - ARENA_R)); irisSet(Math.min(1, IRIS.open + dt / 6)); DU.uExit.value = IRIS.open; shake(0.1); if (IRIS.open >= 1 && IRIS.snd) { IRIS.snd.stop(); IRIS.snd = null; SND.clunk(new V3(ARENA.x, 4, ARENA.z - ARENA_R)); } }
    // into the light
    if (IRIS.open > 0.6 && P.pos.z < ARENA.z - ARENA_R + 0.5 && D.phase !== 'end') { D.phase = 'end'; D.lock = true; D.endT = 0; WHITE.style.opacity = '1'; tone(null, 0.2, 1.6, 'sine', 110, 110, 6, 0, 2); }
    if (D.phase === 'end') { D.endT += dt; if (D.endT > 3.6 && !D.fin) toRoof(); }   // (and on: the light is the freight lift, up to the roof)
  }

  /* ================= every frame ================= */
  // the lamps: which are on (and flickering as they come on), and the twelve to light the world with now
  const _lv = new V3();
  function lampsTick(t, carLight) {
    for (let i = 0; i < N_ARCH + 2; i++) {
      if (D.litAt[i] < 0) { if (i < N_ARCH || D.phase !== 'after') D.lit[i] = Math.max(0, D.lit[i] - 0.02); continue; }
      const a = t - D.litAt[i]; D.lit[i] = a > 0.45 ? 1 : (hash1(Math.floor(t * 28) + i * 13.1) > 0.45 ? 1 : 0.08);
      if (D.phase === 'after' && i === N_ARCH) D.lit[i] = Math.max(0, 1 - (D.t - 2) / 3);
    }
    DU.uArch.value.set(D.lit);
    const cand = [];
    for (const l of LAMPS) { const on = D.lit[l.idx]; if (on <= 0) continue; const d2 = l.p.distanceToSquared(camera.position); cand.push([l.I * on / (1 + d2 * 0.004), l, l.I * on]); }
    // what else gives light: the car, the Shepherd's eye, its beam where it strikes, the round door when it opens
    if (CAR.g.parent === deep && CAR.light.intensity > 0) { const p = CAR.g.localToWorld(new V3(0, 2.25, 0)); cand.push([99, { p, dir: null, cos: -2, col: CAR.light.color }, CAR.light.intensity * 0.9]); }
    if (BOSS.g.visible && !BOSS.blown) { const p = BOSS.eye.getWorldPosition(new V3()); const k = BOSS.eyeMat.color.r / 2; cand.push([98, { p, dir: null, cos: -2, col: new THREE.Color(1, 0.12, 0.05) }, Math.min(30, k * 2.2)]); }
    if (BEAM.g.visible && BOSS.beamEnd) cand.push([97, { p: BOSS.beamEnd.clone().setY(BOSS.beamEnd.y + 0.6), dir: null, cos: -2, col: new THREE.Color(1, 0.3, 0.1) }, 14]);
    if (BOSS.flash > 0.05) cand.push([96, { p: bossBody(), dir: null, cos: -2, col: new THREE.Color(1, 0.4, 0.2) }, BOSS.flash * 40]);
    for (const b of BULKS) {   // the cores' glow, the warning lamps on a bulkhead that is awake
      if (b.st === 'open' || Math.abs(camera.position.z - b.z) > 90) continue;
      for (const c of b.cores) if (!c.dead) { const p = c.m.getWorldPosition(new V3()); p.z += 1.3; const I = (b.st === 'idle' ? 1.0 : 3.0) * (0.8 + 0.2 * Math.sin(t * 6)) + c.flash * 6, d2 = p.distanceToSquared(camera.position); cand.push([I * 2 / (1 + d2 * 0.004), { p, dir: null, cos: -2, col: new THREE.Color(1, 0.22, 0.08) }, I]); }
      if (b.st !== 'idle') { const bl = Math.sin(t * 5 + b.bi) > 0 ? 1 : 0.15; for (const s of [-1, 1]) { const p = new V3(s * 8.5, b.y + SLAB_H - 1.3, b.z + 2), d2 = p.distanceToSquared(camera.position); cand.push([3 * bl / (1 + d2 * 0.004), { p, dir: null, cos: -2, col: new THREE.Color(1, 0.1, 0.04) }, 3.5 * bl]); } }
    }
    for (const l of LV.FX.lights) cand.push([99 + l.I, { p: l.p, dir: null, cos: -2, col: l.col }, l.I * (l.life / l.max)]);
    if (DU.uExit.value > 0) cand.push([95, { p: new V3(ARENA.x, 8.6, ARENA.z - ARENA_R - 3), dir: new V3(0, -0.12, 1).normalize(), cos: 0.62, col: new THREE.Color(1, 0.97, 0.92) }, DU.uExit.value * 20]);
    cand.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < NL; i++) {
      const c = cand[i];
      if (!c) { DU.uLP.value[i].w = 0; continue; }
      const l = c[1]; DU.uLP.value[i].set(l.p.x, l.p.y, l.p.z, c[2]); if (l.dir) DU.uLD.value[i].set(l.dir.x, l.dir.y, l.dir.z, l.cos); else DU.uLD.value[i].set(0, -1, 0, -2); DU.uLC.value[i].copy(l.col);
    }
  }
  function pre(dt) {
    // before the view is placed: the lift (and you in it); the car in the hall; your head turned toward something
    if (D.phase === 'tower' || D.phase === 'ride') liftTick(dt, U.uTime.value);
    if (D.phase === 'arrive') arriveTick(dt, U.uTime.value);
    if (D.look && D.phase !== 'end') {
      const p = D.look.p(), eye = new V3(P.pos.x, P.pos.y + 1.62, P.pos.z), d = p.sub(eye);
      const yaw = Math.atan2(-d.x, -d.z), pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.2, 1.35), k = Math.min(1, dt * D.look.rate);
      P.yaw += wrapPi(yaw - P.yaw) * k; P.pitch += (pitch - P.pitch) * k;
    }
  }
  function tick(dt, t) {
    if (!inDeep()) return;
    const FZ = !!(window.SCF_WATCH && window.SCF_WATCH.frozen()), fdt = FZ ? 0 : dt, ft = window.SCF_WATCH ? window.SCF_WATCH.ft(t) : t;   // the pocket watch's time stop (js/watch.js): what fights you holds still
    if (D.phase === 'levels') { LV.tick(dt, t); ptTick(dt); MOTES.uniforms.uCam.value.copy(camera.position); return; }
    if (D.phase === 'hall' && CAR.open < 1) carGate(Math.min(1, CAR.open + dt / 1.4));   // (you can walk before the car's gate has finished opening)
    LV.foes.tick(fdt, ft);   // (the soldiers of the deep: in the hall, on its catwalks and bulkheads)
    if (D.phase === 'hall') hallTick(dt, t, fdt, ft);
    else if (D.phase === 'boss') bossPhaseTick(dt, t, fdt, ft);
    else if (D.phase === 'after' || D.phase === 'end') afterTick(dt, t);
    else if (D.phase === 'back') backTick(dt, t);
    for (const h of husks) if (!h.gone) { huskTick(h, fdt, ft); keepOff(h); }
    if (husks.length > 30) { const dead = husks.filter((h) => h.gone); for (const h of dead) husks.splice(husks.indexOf(h), 1); }
    D.red = Math.max(0, D.red - dt * 0.25); DU.uRed.value = D.red;
    ptTick(dt); MOTES.uniforms.uCam.value.copy(camera.position);
    lampsTick(t);
  }

  /* ================= what the fight asks of the deep (js/towercombat.js) ================= */
  const api = {
    deepScene: deep,   // (for the warm-up, js/blacktower.js)
    warmOne() {   // a sleeper, and the lift's car with its lamp, as when you arrive
      const h = makeHusk(PODS[0], 99), was = CAR.g.parent, vis = CAR.g.visible; husks.splice(husks.indexOf(h), 1); deep.add(CAR.g); CAR.g.visible = true;
      return () => { h.gone = true; deep.remove(h.root); CAR.g.visible = vis; if (was) was.add(CAR.g); else deep.remove(CAR.g); };
    },
    get on() { return inDeep(); },
    get scene() { return D.phase === 'levels' && LV.scene() ? LV.scene() : deep; },
    mode() { return D.phase === 'tower' ? 'tower' : D.phase === 'ride' ? 'ride' : 'deep'; },
    locked() { if (D.phase === 'levels') return LV.locked() || !!D.fin; return D.lock || D.phase === 'ride' || D.phase === 'arrive'; },
    busy() { return L.st !== 'idle'; },
    fade() { return D.phase === 'levels' ? Math.max(D.fade, LV.fade()) : D.fade; },
    under() { return inDeep() ? 1 : D.phase === 'ride' && L.st === 'falling' ? clamp(L.t / 10, 0, 1) * 0.85 : 0; },
    waveCleared(k) { if (L.st === 'idle') liftCome(k); },
    prompt() { if (!inDeep()) return undefined; return null; },
    // a shot down there: what it strikes first
    shot(o, d) {
      if (D.phase === 'levels') return LV.shot(o, d);
      let best = rayWorld(o, d), hit = null;
      for (const h of husks) { if (h.st === 'dead' || h.st === 'pod' || h.gone) continue; for (const [c, r, dmg] of huskSpheres(h)) { const tt = raySphere(o, d, c, r); if (tt >= 0 && tt < best) { best = tt; hit = { h, dmg }; } } }
      { const lh = LV.foes.pick(o, d, best); if (lh) { best = lh.t; hit = { lf: lh }; } }
      for (const b of BULKS) { if (b.st === 'open') continue; for (const c of b.cores) { if (c.dead) continue; const tt = raySphere(o, d, c.m.getWorldPosition(new V3()), 0.72); if (tt >= 0 && tt < best) { best = tt; hit = { core: c, b }; } } }
      if (BOSS.g.visible && BOSS.st !== 'dead') {
        for (const lg of BOSS.legs) { const tt = raySphere(o, d, lg.core.position, 1.05); if (tt >= 0 && tt < best) { best = tt; hit = { boss: { leg: lg } }; } }
        const ep = BOSS.eye.getWorldPosition(new V3()); { const tt = raySphere(o, d, ep, 1.35); if (tt >= 0 && tt < best) { best = tt; hit = { boss: { eye: true } }; } }
        { const tt = raySphere(o, d, bossBody(), 4.2); if (tt >= 0 && tt < best - 0.01 && !(hit && hit.boss)) { best = tt; hit = { boss: {} }; } }
        for (const lg of BOSS.legs) for (const seg of [[lg.thigh.position, lg.knee], [lg.knee, lg.foot]]) { const a = seg[0], b = seg[1]; for (let s = 0.15; s < 1; s += 0.17) { const c = a.clone().lerp(b, s), tt = raySphere(o, d, c, 0.85); if (tt >= 0 && tt < best) { best = tt; hit = { boss: {} }; } } }
      }
      const p = o.clone().addScaledVector(d, best);
      if (hit && hit.h) return hurtHusk(hit.h, hit.dmg * GD(), p);
      if (hit && hit.lf) return LV.foes.hurt(hit.lf.f, hit.lf.m * GD(), p);
      if (hit && hit.core) return hurtCore(hit.b, hit.core, p);
      if (hit && hit.boss) return hurtBoss(hit.boss, p);
      if (best < 399) { sparks(p, 7, 3, null); SND.ricochet(p); }
      return null;
    },
    // the ball launcher (js/ballgun.js, user 2026-12-14): what a ball on its way from o along d (within len) strikes first. Everything but
    // the Shepherd dies of one ball; the Shepherd, and a bulkhead's cores (machines, not foes), take a pistol round's hit.
    ball(o, d, len) {
      if (D.phase === 'levels') return null;
      let best = Math.min(rayWorld(o, d), len + 1), hit = null;
      for (const h of husks) { if (h.st === 'dead' || h.st === 'pod' || h.gone) continue; for (const [c, r] of huskSpheres(h)) { const tt = raySphere(o, d, c, r); if (tt >= 0 && tt < best) { best = tt; hit = { h }; } } }
      { const lh = LV.foes.pick(o, d, best); if (lh) { best = lh.t; hit = { lf: lh }; } }
      for (const b of BULKS) { if (b.st === 'open') continue; for (const c of b.cores) { if (c.dead) continue; const tt = raySphere(o, d, c.m.getWorldPosition(new V3()), 0.72); if (tt >= 0 && tt < best) { best = tt; hit = { core: c, b }; } } }
      if (BOSS.g.visible && BOSS.st !== 'dead') {
        for (const lg of BOSS.legs) { const tt = raySphere(o, d, lg.core.position, 1.05); if (tt >= 0 && tt < best) { best = tt; hit = { boss: { leg: lg } }; } }
        const ep = BOSS.eye.getWorldPosition(new V3()); { const tt = raySphere(o, d, ep, 1.35); if (tt >= 0 && tt < best) { best = tt; hit = { boss: { eye: true } }; } }
        { const tt = raySphere(o, d, bossBody(), 4.2); if (tt >= 0 && tt < best - 0.01 && !(hit && hit.boss)) { best = tt; hit = { boss: {} }; } }
      }
      if (best > len) return null;
      if (!hit) return { t: best, wall: true };
      return { t: best, boss: !!(hit.boss || hit.core), hit(p) {
        if (hit.h) { hit.h.hp = Math.min(hit.h.hp, 1e-6); hurtHusk(hit.h, GD(), p); }
        else if (hit.lf) { hit.lf.f.hp = Math.min(hit.lf.f.hp, 1e-6); LV.foes.hurt(hit.lf.f, GD(), p); }
        else if (hit.core) hurtCore(hit.b, hit.core, p);
        else hurtBoss(hit.boss, p);
      } };
    },
    foe(o, d) {
      if (D.phase === 'levels') return LV.foe(o, d);
      if (LV.foes.foe(o, d)) return true;
      for (const b of BULKS) if (b.st === 'on') for (const c of b.cores) if (!c.dead && raySphere(o, d, c.m.getWorldPosition(new V3()), 0.9) >= 0) return true;
      for (const h of husks) { if (h.st === 'dead' || h.st === 'pod' || h.gone) continue; for (const [c, r] of huskSpheres(h)) if (raySphere(o, d, c, r * 1.3) >= 0) return true; }
      if (BOSS.g.visible && BOSS.st !== 'dead') { for (const lg of BOSS.legs) if (!lg.dead && raySphere(o, d, lg.core.position, 1.2) >= 0) return true; if (BOSS.down && raySphere(o, d, BOSS.eye.getWorldPosition(new V3()), 1.5) >= 0) return true; }
      return false;
    },
    // dead down there: awake again at the last place you came to (the hall, or the chamber's door), what was fighting you put back
    respawn() {
      if (D.phase === 'levels') { LV.respawn(); return; }
      for (const b of LV.FX.bolts) LV.FX.scene.remove(b.g); LV.FX.bolts.length = 0;
      for (const h of husks) if (!h.gone && h.st !== 'dead') { h.gone = true; deep.remove(h.root); }
      P.vel.set(0, 0, 0); P.ground = true; P.pitch = 0; D.lock = false; D.look = null;
      if (D.checkpoint === 'arena') {
        P.pos.set(0, 0, GATE_Z - 8.5); P.yaw = 0; bossReset(false); BOSS.st = 'idle'; bossBar(true); legTip(); BOSS.cd.sweep = 4; BOSS.cd.stomp = 3; BOSS.cd.call = 20; D.lit[N_ARCH] = 1; D.litAt[N_ARCH] = 0;
        if (BOSS.beamSnd) { BOSS.beamSnd.stop(); BOSS.beamSnd = null; }
      } else {
        const ob = BULKS.filter((b) => b.st === 'open').pop();   // (past the last bulkhead you brought down)
        P.pos.set(0, 0, ob ? ob.z - 3 : -2); P.yaw = 0;
        D.waves.forEach((w, i) => { if (w.st === 'on') { w.st = 'wait'; w.husks = []; LV.foes.clear((f) => f.tag === 'W' + i); } });
        LV.foes.clear((f) => f.alive && f.tag && f.tag[0] === 'H');
      }
    },
  };
  function raySphere(o, dir, c, r) { const oc = o.clone().sub(c), b = oc.dot(dir), cc = oc.lengthSq() - r * r, h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : (-b + Math.sqrt(h) > 0 ? 0 : -1); }
  function pagesDeep() {
    if (!window.SCF_G) return;
    window.SCF_G.setPages(() => [
      { book: 'deep/hall' },
      { book: 'deep/shepherd' },
    ]);
  }
  HOOK.deep = api;
  // a handle for testing from the console
  window.__deep = { D, L, BOSS, husks, GATE, IRIS, PODS, api, liftCome, toDeep, fromSewer, startArena, bossReset, CAR, act: startAct, hurt: hurtBoss,
    skipHall() { for (const w of D.waves) { w.st = 'done'; } for (const h of husks) { h.hp = 0; if (h.st !== 'dead') { h.st = 'dead'; h.t = 0; } } LV.foes.clear((f) => f.alive && f.tag && f.tag[0] !== 'B'); for (const b of BULKS) { b.st = 'open'; b.g.visible = false; for (const f of b.turrets) { f.alive = false; if (f.g) f.g.visible = false; } } },
    lv: LV, BULKS, HALLW, toRoof, hurtCore,
    roof() { toRoof(); },
    bulkOut(i) { const b = BULKS[i]; b.st = 'on'; b.shOpen = 1; for (const c of b.cores) { c.hp = 1; hurtCore(b, c, c.m.getWorldPosition(new V3())); } },
    kneesOut() { for (const lg of BOSS.legs) { lg.hp = 1; hurtBoss({ leg: lg }, lg.knee.clone()); } },
    put(x, z, yaw) { P.pos.set(x, 0, z); P.yaw = yaw || 0; P.vel.set(0, 0, 0); } };
  if (/[?&]fromsewer\b/.test(location.search)) setTimeout(() => { if (D.phase === 'tower') fromSewer(); }, 0);   // blacktower.html?fromsewer#nointro: back through the round door from the sewer's side (js/sewer.js)
  else if (/[?&]deep\b/.test(location.search)) setTimeout(() => { if (D.phase === 'tower') toDeep(); }, 0);   // blacktower.html?deep#nointro: straight down, the lift setting down in The Deep (Admin > Jump to)
  return Object.assign(api, { pre, step, tick, inDeep });
}
