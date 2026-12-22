// Earthfall: what the ejection pod sees after RELAY 0417. A cutscene, always first person, from the pod's seat.
// It plays when you board the pod at the end of the relay (js/satellite.js toEarthfall(), the first time only; that sets the save's
// 'earthfall', and from then on the Moon Station itself stays red and broken, js/moonstation.js). Coming from there (earthfall.html#relay)
// the pod's blast shutters, shut as you sat down, slide open on it; opened any other way it comes up out of black.
// The pod flies itself (AUTOPILOT). It has dropped away from the relay nose down, the Moon's ground far below in the window; it levels
// out and the whole Earth comes into the window, with its ring round it:
// the same Earth as the Moon Station's sky (the shader below is a copy of the `sky` of js/moonstation.js, with the Earth's place made a
// uniform so it can stand far off, and uniforms added for what happens to it). A little of the Moon's ground stays along the bottom:
// the Moon Station's own ground (its heights, its craters, its regolith shader, its sun: copied from js/moonstation.js, see `moonG` below),
// and the picture goes through the Moon Station's own print (the same tone mapping, bloom, grain, fringes and corners), so that the Earth,
// the ring and the regolith look here as they do from the station (user, 2026-12-18).
// Then a missile comes in over your shoulder, very fast, and hits the Earth. The blast (user, 2026-12-18: real fire, a rising mushroom
// cloud) is worked out in the round, a march through it for every pixel it covers (see `blastAt` in the sky's shader): a white flash and
// its glare, a ball of fire that cools from white through yellow and orange to smoke lit by the sun, lifts off the ground on a stem and
// rolls over into a cap that climbs out of the air, some 3500 km high and seen side-on past the Earth's edge; streaks of burning rock thrown
// out ahead of it; on the ground the shock running out in a hard line, the white cloud that forms behind a blast wave following it, the
// weather behind that torn up and brown, the clouds round the wound lit orange from below; then the front of fire running out over the
// whole world; the ring breaks, length after length, and drifts apart. Red goes out through space as a wave. When the wave reaches the pod
// it is thrown round, and what it now faces is the station, as it is in the final boss's blood plane (js/bossplane_moon.js, built into this
// scene as it stands: the burning hall, the roof torn open, the broken satellites). The pod flies back into it; pieces of meteor come
// in, seen out of the window (the middle screen of the dashboard plots them as they come): one breaks through the roof ahead and goes
// off on the floor, two come down through the great tear overhead while the pod tips back to watch (one goes past close), one more
// breaks through nearer; the last one is coming straight at the pod. The glass breaks; black. You wake lying on the grass of the
// level-select hall (hub.html#wake, js/hub.js).
//
//   import { playEarthfall } from './earthfall.js';   playEarthfall({ canvas, startAt, hold, onEnd });      (also window.SCF_EARTHFALL.play)
//   canvas   the canvas to draw on (left out: one of its own is made, over the whole page)
//   startAt  seconds into it to start from; hold: stay at that moment (for looking at one picture of it)
//   onEnd    called when it is over instead of going to hub.html#wake
// The page earthfall.html plays it at once; earthfall.html#t=40 starts 40 s in, earthfall.html#t=40&hold stays there.
//   shutter  true: begin behind the pod's shut blast shutters (js/podshutter.js) and slide them open, instead of the fade up from black
// (The flight out from the Moon Station's gantry to RELAY 0417 is still by hand, js/podflight.js; this is the way back.)
// Three r160, through the page's importmap. No assets.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import './bloomguard.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildPlane } from './bossplane_moon.js';
import { makeShutter } from './podshutter.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const bump = (t, a, b, c, d) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));   // up between a and b, down between c and d
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------------- when things happen (seconds) ---------------- */
const T_MIS = 15.6, MIS_DUR = 1.9;        // the missile comes in; it takes this long to reach the Earth
const T_IMP = T_MIS + MIS_DUR;            // it hits
const T_WAVE = T_IMP + 6.0;               // the red wave sets out from the Earth
const T_HIT = T_IMP + 12.4;               // the wave reaches the pod: thrown round
const T_SWAP = T_HIT + 0.55;              // (in the white of it) the view is the station's from here on
const B_LEN = 24.5;                       // the flight back in, up to the last piece hitting the pod
const T_CRASH = T_SWAP + B_LEN;
const T_END = T_CRASH + 3.6;              // black, held; then the grass
const SHOT1 = 5.2, SHOT2 = 10.6, SHOT3 = 15.0, FINAL0 = 19.5;   // (seconds after T_SWAP) when each lot of pieces comes in at the roof; when the last one starts in

/* ---------------- the hall's measures (metres), as in js/bossplane_moon.js ---------------- */
const XL = -4300, XR = 4800, TOPY = 11800;
const SL = Math.hypot(XR - XL, TOPY), SD = [(XL - XR) / SL, TOPY / SL], SN = [-SD[1], SD[0]];
// a point of the roof's underside: u metres up the frames from the floor on the frame side, at z
const roofAt = (u, z, inset = 320) => new V3(XR + SD[0] * u + SN[0] * inset, SD[1] * u + SN[1] * inset, z);

const NOISE = `
float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++){ s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float fbm8(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 8; i++){ s += a * noise3(p); p = p * 2.02 + vec3(5.3, 2.9, 8.1); a *= 0.5; } return s; }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a * noise3(p); p = p * 2.07 + vec3(4.1, 1.3, 7.7); a *= 0.5; } return s; }
`;
// the sky: the Moon Station's (js/moonstation.js), copied. Changed: where the Earth is (uC, kilometres from the eye); and added, all of it
// doing nothing until its uniform says so: the hit (uBoom seconds since, uHit where), the red (uRed, uShock), the missile (uMis*)
const SKY_FRAG = `#include <logdepthbuf_pars_fragment>
  ${NOISE}
  uniform float uTime, uSun, uBoom, uRed, uShock, uMisI, uMisW; uniform vec3 uC, uHit, uMisH, uMisT; varying vec3 vD;
  const float R = 6371.0;
  // ---- (the cutscene) the blast, in the round. It starts as a ball of fire on the wound; the ball lifts on a stem and rolls over into a
  // ring with a dome on it (the cap), which climbs and widens. All of it is one field: how thick the cloud is at a point, and how hot.
  // Lengths in kilometres. gYc: how high the middle of the cap is; gRt: the ring's radius; gA: how thick the ring is; gRs: the stem's
  // radius; gTc: how hot the inside is by now; gSpin: how far the ring has rolled over; gRise: how far the stem's smoke has climbed.
  float gYc, gRt, gA, gRs, gTc, gSpin, gRise, gCol, gYoung; vec3 gN;
  vec3 fireRamp(float T){
    vec3 c = vec3(0.40, 0.025, 0.0) * smoothstep(0.02, 0.22, T);
    c = mix(c, vec3(1.0, 0.20, 0.025), smoothstep(0.18, 0.45, T));
    c = mix(c, vec3(1.7, 0.85, 0.18), smoothstep(0.42, 0.72, T));
    return mix(c, vec3(3.6, 3.1, 2.3), smoothstep(0.70, 1.05, T));
  }
  float billow(vec3 p, int oct){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ if (i >= oct) break; s += a * abs(noise3(p) * 2.0 - 1.0); p = p * 2.11 + vec3(3.7, 1.9, 6.3); a *= 0.5; } return s; }
  // q: the point, from the place of the hit; alt: its height over the ground. Gives (thickness 0..1, heat 0..about 1.5, how open to the light)
  vec3 blastAt(vec3 q, float alt, int oct){
    if (alt < -30.0) return vec3(0.0);
    float y = dot(q, gN); vec3 rv = q - gN * y; float rho = length(rv); vec3 ur = rv / max(rho, 1e-3);
    vec2 tc = vec2(rho - gRt, y - gYc);
    float sCap = max(1.0 - length(tc) / gA, 0.92 - length(vec2(rho / (gRt + 0.5 * gA), (y - gYc - 0.20 * gA) / (1.25 * gA))));
    float fl = 1.0 + 1.7 * exp(-max(alt, 0.0) / (50.0 + 0.09 * gYc)) + 0.6 * smoothstep(gYc - 1.3 * gA, gYc - 0.3 * gA, y);
    float sStem = y < gYc ? 1.0 - rho / (gRs * fl) : -1.0;
    float sHot = max(sCap, sStem);
    // and a thin ring of cloud that forms round the stem half way up, for a while
    float s = max(sHot, mix(-1.0, 0.55 - length(vec2(rho - 2.3 * gRs, (y - 0.45 * gYc) * 1.6)) / (0.9 * gRs), gCol));
    if (s < -0.5) return vec3(0.0);
    // the cloud's lumps are carried with it: round the ring's core in the cap (up the inside, out over the top, down the outside), up the stem
    float cs = cos(gSpin), sn = sin(gSpin);
    vec3 pc = ur * (gRt + cs * tc.x - sn * tc.y) + gN * (sn * tc.x + cs * tc.y);
    vec3 pn = mix(q - gN * gRise, pc, smoothstep(-0.15, 0.15, sCap - sStem)) / 470.0;
    float b1 = abs(noise3(pn + 7.0) * 2.0 - 1.0), bl = 0.5 * b1 + (oct > 1 ? 0.5 * billow(pn * 2.11 + vec3(10.7, 8.9, 13.3), oct - 1) : 0.12);
    float se = s + (bl - 0.30) * 0.62;
    // hot inside, cold at the skin: the fire shows down in the creases between the lumps (and all over it while it is young)
    float cr = smoothstep(0.24, 0.04, b1);
    float T = gTc * (0.08 + 0.90 * cr + 0.8 * smoothstep(0.05, 0.55, sHot)) * (0.70 + 0.6 * noise3(pn * 2.3 + 11.0)) * step(-0.4, sHot) + gYoung;
    T += gTc * (0.22 + 0.5 * exp(-max(alt, 0.0) / 140.0)) * step(sCap, sStem);
    return vec3(clamp(se * 3.5, 0.0, 1.0), T, 0.30 + 0.70 * smoothstep(0.04, 0.32, b1));
  }
    float galaxy(vec3 rd, vec3 dir, float size, float incl, float pa, float arms){
    if (dot(rd, dir) < 0.99) return 0.0;
    vec3 ex = normalize(cross(dir, vec3(0.0, 1.0, 0.0))), ey = cross(ex, dir);
    vec2 p = vec2(dot(rd, ex), dot(rd, ey)) / size; float c = cos(pa), s = sin(pa); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.y /= cos(incl);
    float r = length(p); if (r > 3.5) return 0.0;
    float th = atan(p.y, p.x), sp = 0.5 + 0.5 * cos(2.0 * (th - 2.4 * log(r + 0.06)));
    float knots = fbm(vec3(p * 7.0, size * 300.0));
    float disk = exp(-r * 2.0) * mix(1.0, sp * (0.4 + 1.0 * knots), arms);
    float lane = arms > 0.0 ? 1.0 - 0.5 * smoothstep(0.35, 0.65, knots) * exp(-r * 1.5) * (1.0 - sp) : 1.0;
    return disk * lane + exp(-r * r * 30.0) * 1.4;
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 rd = normalize(vD);
    vec3 C = uC, Ce = normalize(C); float boom = uBoom;
    float sa0 = acos(clamp(dot(rd, Ce), -1.0, 1.0));
    float red = max(uRed, uShock > 0.0 ? smoothstep(uShock, uShock - 0.35, sa0) : 0.0);   // how red space has gone, this way
    vec3 S = normalize(vec3(-0.45, 0.62, 0.62));
    vec3 col = vec3(0.0);
    // stars
    vec3 q = rd * 420.0, id = floor(q); float h = hash3(id);
    if (h > 0.9975) { vec3 c = id + 0.5 + (vec3(hash3(id + 1.3), hash3(id + 2.7), hash3(id + 5.1)) - 0.5) * 0.6; float d = length(q - c); col += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.30, 0.22), red) * smoothstep(0.16, 0.0, d) * (0.4 + 2.2 * fract(h * 931.7)); }
    // Behind the station (only that half of the sky: what lies ahead, out of the open end, is left as it was): our own galaxy, a great band
    // of star clouds across it with lanes and rifts of dark dust, its core a warm glow low down, dense faint stars along it, red and grey-blue
    // gas here and there; and other galaxies far off. All of it faint: it is only seen, it lights nothing.
    float back = smoothstep(-0.05, 0.40, rd.z);
    if (back > 0.0) {
      vec3 Gc = normalize(vec3(0.02, 0.10, 1.0)), Ng = normalize(cross(Gc, normalize(vec3(-0.62, 0.78, 0.0)))), Gb = cross(Ng, Gc);
      float gb = dot(rd, Ng), gl = atan(dot(rd, Gb), dot(rd, Gc));
      float wv = 0.06 + 0.11 * exp(-gl * gl / 0.30);                                  // the band thickens toward the core
      float wav = gb - 0.022 * sin(gl * 2.3 + 1.0) - 0.008 * sin(gl * 6.1);
      float band = exp(-pow(wav / wv, 2.0));
      float clouds = fbm(rd * 9.0) * 0.55 + fbm(rd * 33.0) * 0.45;
      float dust = smoothstep(0.42, 0.70, fbm(rd * 14.0 + 3.0)) * exp(-pow((wav + 0.012) / (wv * 0.5), 2.0));
      float rift = exp(-pow((wav - 0.006 * sin(gl * 7.0)) / (wv * 0.16), 2.0)) * smoothstep(0.30, 0.60, fbm(rd * 6.0 + 9.0));
      float core = exp(-(gl * gl + pow(gb * 1.7, 2.0)) / 0.045);
      vec3 mw = mix(vec3(0.40, 0.47, 0.62), vec3(0.95, 0.76, 0.52), clamp(core * 1.4 + exp(-gl * gl / 0.5) * 0.35, 0.0, 1.0));
      float I = (band * (0.30 + 1.0 * smoothstep(0.32, 0.78, clouds)) + core * 1.3) * (1.0 - 0.88 * clamp(dust + rift, 0.0, 1.0));
      vec3 gcol = mw * I * 0.075;
      // the faint stars thick in the band (and a few out of it)
      vec3 q2 = rd * 560.0, id2 = floor(q2); float h2 = hash3(id2 + 0.37);
      if (h2 > 0.992 - 0.10 * band * (1.0 - dust)) { vec3 c2 = id2 + 0.5 + (vec3(hash3(id2 + 1.7), hash3(id2 + 3.1), hash3(id2 + 4.9)) - 0.5) * 0.5;
        gcol += mix(vec3(0.78, 0.85, 1.0), vec3(1.0, 0.84, 0.66), hash3(id2 + 8.0)) * smoothstep(0.30, 0.0, length(q2 - c2)) * (0.12 + 0.55 * fract(h2 * 517.3)); }
      // glowing gas along it
      float neb = smoothstep(0.56, 0.80, fbm(rd * 7.0 + 21.0)) * exp(-pow(wav / (wv * 1.5), 2.0));
      gcol += mix(vec3(0.70, 0.16, 0.26), vec3(0.22, 0.40, 0.58), smoothstep(0.42, 0.60, fbm(rd * 4.0 + 5.0))) * neb * 0.045 * (0.5 + fbm(rd * 40.0));
      // other galaxies: a big spiral at a slant, a thin one edge-on, a round one; and faint specks of more, far beyond
      gcol += vec3(0.80, 0.84, 1.0) * galaxy(rd, normalize(vec3(-0.34, 0.30, 0.89)), 0.034, 1.05, 0.7, 1.0) * 0.11;
      gcol += vec3(0.95, 0.90, 0.82) * galaxy(rd, normalize(vec3(0.10, 0.36, 0.93)), 0.020, 1.50, -0.5, 0.0) * 0.10;
      gcol += vec3(1.0, 0.88, 0.72) * galaxy(rd, normalize(vec3(-0.30, 0.13, 0.95)), 0.008, 0.55, 0.3, 0.0) * 0.12;
      { vec3 q3 = rd * 70.0, id3 = floor(q3); float h3 = hash3(id3 + 2.9);
        if (h3 > 0.93) { vec3 c3 = id3 + 0.5 + (vec3(hash3(id3 + 4.1), hash3(id3 + 6.3), hash3(id3 + 7.7)) - 0.5) * 0.6, dv = q3 - c3;
          vec3 ax = normalize(vec3(hash3(id3 + 9.1), hash3(id3 + 1.9), hash3(id3 + 3.3)) - 0.5); float al = dot(dv, ax);
          float d3 = length(dv - ax * al * 0.65);   // stretched along its own axis
          gcol += vec3(0.85, 0.85, 0.95) * exp(-d3 * d3 / 0.0045) * 0.05 * (0.4 + fract(h3 * 77.0)); } }
      col += gcol * back;
    }
    // the Earth
    float b = dot(rd, C); vec3 pcv = C - rd * b; float disc = R * R - dot(pcv, pcv), tE = 1e9;
    if (disc > 0.0 && b > 0.0) {
      tE = b - sqrt(disc);
      vec3 P = rd * tE, N = (P - C) / R;
      // the ground: continents with ragged coasts (the sphere a little warped first, so nothing comes out round), shallow seas
      // round them, green and dry country, mountains, ice toward the poles
      vec3 Nw = N + (vec3(fbm(N * 4.0 + 1.0), fbm(N * 4.0 + 7.0), fbm(N * 4.0 + 13.0)) - 0.5) * 0.09;
      float cont = fbm8(Nw * 3.2 + 3.0), land = smoothstep(0.515, 0.53, cont), shelf = smoothstep(0.47, 0.515, cont) * (1.0 - land);
      float mtn = fbm8(Nw * 22.0 + 5.0), dry = smoothstep(0.42, 0.62, fbm(Nw * 7.0 + 2.0));
      vec3 lc = mix(vec3(0.045, 0.085, 0.035), vec3(0.34, 0.25, 0.15), dry) * (0.7 + 0.6 * mtn);
      lc = mix(lc, vec3(0.55, 0.52, 0.48), smoothstep(0.62, 0.72, mtn) * 0.6);                              // bare rock on the high ground
      float lat = abs(dot(N, normalize(vec3(0.15, 1.0, 0.25))));
      lc = mix(lc, vec3(0.86, 0.89, 0.92), smoothstep(0.80, 0.86, lat + 0.06 * fbm(Nw * 9.0)));             // ice
      vec3 sea = mix(vec3(0.004, 0.028, 0.085), vec3(0.02, 0.13, 0.19), shelf);
      vec3 surf = mix(sea, lc, land);
      // the clouds: big swirling systems, streets of small ones, thin veils, and where they are thick a bluer grey underneath
      // (the whole of the weather is carried slowly over the ground, the same clouds, turning about an axis chosen so that from the station they go up and to the left)
      vec3 ax = vec3(0.845, 0.300, -0.443); float ca = cos(uTime * 0.0012), sa = sin(uTime * 0.0012);
      vec3 Nc = Nw * ca + cross(ax, Nw) * sa + ax * dot(ax, Nw) * (1.0 - ca);
      vec3 cw = Nc + (vec3(fbm(Nc * 10.0 + 4.0), fbm(Nc * 10.0 + 9.0), fbm(Nc * 10.0 + 2.0)) - 0.5) * 0.06;
      float c1 = fbm8(cw * vec3(7.0, 12.0, 7.0) + vec3(0.0, 0.0, uTime * 0.0006)), c2 = fbm8(cw * 34.0 + 3.0);
      float cl = smoothstep(0.42, 0.68, c1 * 0.75 + c2 * 0.35 - 0.05), veil = smoothstep(0.40, 0.58, c1) * 0.3;
      cl = max(cl, veil);
      vec3 cloud = mix(vec3(0.70, 0.74, 0.80), vec3(0.97, 0.97, 0.98), smoothstep(0.4, 0.75, c2));
      float lit = max(dot(N, S), 0.0), soft = smoothstep(-0.08, 0.25, dot(N, S));
      float mu = max(dot(N, -rd), 0.0);
      // the cloud shadows on the ground, and the sun caught on open water
      float shadow = smoothstep(0.46, 0.76, fbm8((cw + S * 0.004) * vec3(7.0, 12.0, 7.0) + vec3(0.0, 0.0, uTime * 0.0006)) * 0.82 + c2 * 0.32 - 0.04);
      vec3 hh = normalize(S - rd); float glint = pow(max(dot(N, hh), 0.0), 220.0) * (1.0 - land) * (1.0 - cl);
      vec3 c = mix(surf * (1.0 - 0.45 * shadow), cloud, cl);
      col = c * (0.012 + 0.85 * lit * soft) + vec3(1.0, 0.95, 0.85) * glint * 1.6 * soft;
      // the air over it: bluer and thicker toward the edge, warm along the line between day and night
      float haze = pow(1.0 - mu, 7.0), term = smoothstep(0.0, 0.12, lit) * (1.0 - smoothstep(0.12, 0.35, lit));
      col = mix(col, vec3(0.20, 0.42, 0.92) * (0.06 + 0.8 * soft), haze * 0.8) + vec3(0.015, 0.035, 0.08) * (1.0 - mu) * soft;
      col += vec3(0.45, 0.16, 0.05) * term * haze * 0.5;
      if (boom > 0.0) {
        // (the cutscene) it has been hit: from the wound a front of fire runs out over the whole world, and behind the front it is the burning Earth
        float a0 = acos(clamp(dot(N, uHit), -1.0, 1.0)), ang = a0 + (fbm(Nw * 5.0 + 2.0) - 0.5) * 0.30;
        float rs = 0.03 + boom * 0.20 + boom * boom * 0.012;
        float burn = smoothstep(rs, rs - 0.16, ang);
        // the light of the fire on the clouds and the ground round it
        vec3 fireL = vec3(1.0, 0.45, 0.12) * (1.7 * exp(-boom / 3.0) + 0.6) * exp(-a0 / (0.10 + 0.035 * min(boom, 8.0)));
        col += c * fireL * 0.6;
        // ahead of the fire the shock runs out over the ground: a hard bright line; behind the line the air gone white (the cloud that
        // forms in the thin air behind a blast wave), widest at first and thinning as it goes; behind that the weather torn up, brown with dust
        float rk = 0.05 + 0.50 * boom, ak2 = a0 + (fbm(Nw * 9.0 + 5.0) - 0.5) * 0.05;
        if (rk < 3.7) {
          float fadeS = exp(-rk * 0.55);
          float wil = smoothstep(rk - 0.06 - 0.16 * fadeS, rk - 0.015, ak2) * step(ak2, rk);
          wil *= smoothstep(0.30, 0.62, fbm(Nw * 26.0 + vec3(0.0, boom * 0.3, 0.0)) + 0.25 * wil) * smoothstep(0.12, 0.5, boom) * exp(-boom / 3.4);
          col = mix(col, vec3(0.93, 0.95, 1.0) * (0.02 + 0.95 * lit * soft) + vec3(0.9) * fireL * 0.25, clamp(wil, 0.0, 0.80));
          col += vec3(0.85, 0.92, 1.0) * (0.20 + 1.7 * fadeS) * exp(-pow((ak2 - rk) / 0.007, 2.0)) * (0.12 + soft);
        }
        float dust = smoothstep(rk - 0.12, rk - 0.45, ak2) * smoothstep(0.3, 1.5, boom);
        col = mix(col, col * vec3(0.62, 0.50, 0.40) + vec3(0.030, 0.018, 0.010) * soft, 0.7 * dust);
          if (burn > 0.0) {
          // the burning world: the ground charred black, the seas gone the dark of old blood, fire fronts running over the land in long
          // burning lines, whole countries alight, cities burning as points, smoke over all of it lit red from below, and the air round it red
          float flk = 0.85 + 0.15 * sin(uTime * 2.3 + N.x * 40.0) * sin(uTime * 1.1 + N.z * 30.0);
          vec3 ground = mix(vec3(0.018, 0.004, 0.003), vec3(0.055, 0.016, 0.010), mtn);
          vec3 bsea = mix(vec3(0.045, 0.002, 0.004), vec3(0.15, 0.010, 0.012), clamp(shelf + 0.3 * fbm(Nw * 20.0), 0.0, 1.0));
          float fr1 = fbm8(Nw * 9.0 + vec3(0.0, uTime * 0.0015, 0.0));
          float front = exp(-pow((fr1 - 0.5) / 0.016, 2.0)) + 0.5 * exp(-pow((fr1 - 0.58) / 0.010, 2.0));
          float zone = smoothstep(0.50, 0.70, fbm(Nw * 5.0 + 11.0));
          float spots = smoothstep(0.80, 0.95, fbm(Nw * 60.0 + 3.0));
          vec3 fireC = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.60, 0.20), fbm(Nw * 80.0 + uTime * 0.02));
          vec3 gg = mix(bsea, ground, land);
          gg += fireC * land * (front * 2.4 + zone * (0.30 + 0.6 * fbm(Nw * 40.0 + uTime * 0.01)) + spots * 2.0) * flk;
          gg += vec3(0.6, 0.03, 0.02) * (1.0 - land) * (front * 0.5 + 0.06);   // the sea boiling where the fire comes down to it
          float smo = smoothstep(0.38, 0.70, c1 * 0.75 + c2 * 0.35 - 0.02);
          vec3 smk = mix(vec3(0.05, 0.010, 0.007), vec3(0.22, 0.045, 0.025), c2) * (0.5 + 0.9 * zone);
          gg = mix(gg, smk, smo * 0.80);
          vec3 bcol = gg * (0.40 + 0.60 * soft);   // the fire lights its own night side
          float hz = pow(1.0 - mu, 5.0);
          bcol = mix(bcol, vec3(0.70, 0.05, 0.025), hz * 0.85) + vec3(0.12, 0.008, 0.004) * (1.0 - mu);
          col = mix(col, bcol, burn);
        }
        col += vec3(1.0, 0.50, 0.14) * 3.5 * exp(-pow((ang - rs) / 0.022, 2.0)) * smoothstep(3.3, 2.6, rs);
        col += mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.30, 0.06), smoothstep(0.0, 5.0, boom)) * (5.0 * exp(-boom * 0.5) + 1.2) * exp(-a0 * a0 / (0.004 + 0.005 * min(boom, 4.0)));
      }
    } else if (b > 0.0) {
      // past the edge: a thin blazing line of air, then blue going to black
      float alt = length(pcv) - R;
      vec3 Nl = normalize(rd * b - C); float lit = smoothstep(-0.25, 0.4, dot(Nl, S));
      // past the edge: a hair-thin white-blue line, a band of blue, then a faint violet going off into black
      float rl = smoothstep(1.0, 9.0, boom);
      col += mix((vec3(0.55, 0.80, 1.0) * exp(-alt / 6.0) * 2.4 + vec3(0.18, 0.50, 1.0) * exp(-alt / 22.0) * 0.9 + vec3(0.10, 0.12, 0.40) * exp(-alt / 80.0) * 0.22) * lit,
        (vec3(1.0, 0.35, 0.18) * exp(-alt / 6.0) * 2.6 + vec3(0.90, 0.05, 0.03) * exp(-alt / 22.0) * 1.1 + vec3(0.35, 0.02, 0.04) * exp(-alt / 80.0) * 0.35) * (0.45 + 0.55 * lit), rl);
      // (the blast) the air along the edge nearest the wound lit up by it
      if (boom > 0.0) col += vec3(1.0, 0.52, 0.18) * (exp(-alt / 9.0) * 2.2 + exp(-alt / 45.0) * 0.7) * exp(-acos(clamp(dot(Nl, uHit), -1.0, 1.0)) / 0.42) * (2.0 * exp(-boom / 2.5) + 0.6) * (1.0 - rl);
    }
    // the ring: a band of grey structure round the Earth, its inner edge lit orange
    vec3 Nr = normalize(vec3(-0.30, 0.42, 0.86));
    float dn = dot(rd, Nr);
    if (abs(dn) > 1e-4) {
      float t = dot(C, Nr) / dn;
      if (t > 0.0 && t < tE) {
        float r = length(rd * t - C), Rr = 9300.0;
        float d = r - Rr;
        // the band's face is built, not blank: concentric tracks with dark gaps between them, each track laid in plates of its own
        // shade, finer plates inside those, a few lamps; whatever is too small for a pixel from here is left out, so it reads as far off
        vec3 e1 = normalize(cross(Nr, vec3(0.0, 1.0, 0.0))), e2 = cross(Nr, e1), vv = rd * t - C;
        float th = atan(dot(vv, e2), dot(vv, e1));
        // (the cutscene) the ring breaks: from the point nearest the blast, round both ways, one length of it after another comes loose,
        // drifts off on its own way, turns over, and goes dark. Before the blast (age 0) nothing here changes anything.
        const float SW = 0.0981748;
        float seg = floor(th / SW), hs = hash3(vec3(seg, 11.0, 3.0)), hs2 = hash3(vec3(seg, 5.0, 17.0)), hs3 = hash3(vec3(seg, 23.0, 7.0));
        vec3 hv = uHit - Nr * dot(uHit, Nr); float thI = atan(dot(hv, e2), dot(hv, e1));
        float dth = abs(mod((seg + 0.5) * SW - thI + 3.14159265, 6.2831853) - 3.14159265);
        float age = max(boom - (2.2 + dth * 1.45 + hs * 0.5), 0.0), ak = min(age, 1.0);
        float d0 = d; d -= (hs2 - 0.38) * 430.0 * age + (hs3 - 0.5) * 30.0 * age * age;
        float line = exp(-abs(d) / 9.0) * 3.2 + exp(-abs(d) / 120.0) * 0.35;
        float wd = clamp(fwidth(d0) * 0.9, 3.0, 40.0), wa = fwidth(th);
        float tex = 1.0, lamp = 0.0;
        {
          float k1 = 1.0 - smoothstep(0.12, 0.45, wd / 130.0), k2 = 1.0 - smoothstep(0.12, 0.45, wd / 32.5), k3 = 1.0 - smoothstep(0.12, 0.45, wd / 8.0);
          float i1 = floor(d / 130.0), i2 = floor(d / 32.5), i3 = floor(d / 8.0), f1 = fract(d / 130.0) * 130.0, f2 = fract(d / 32.5) * 32.5;
          tex *= 1.0 + (hash3(vec3(i1, 1.0, 4.0)) - 0.5) * 0.55 * k1; tex *= 1.0 + (hash3(vec3(i2, 2.0, 4.0)) - 0.5) * 0.40 * k2; tex *= 1.0 + (hash3(vec3(i3, 3.0, 4.0)) - 0.5) * 0.30 * k3;
          float g1 = max(7.0, wd), g2 = max(1.6, wd);
          tex *= 1.0 - 0.75 * k1 * min(1.0, 7.0 / g1) * (1.0 - smoothstep(g1 * 0.5, g1, min(f1, 130.0 - f1)));          // the gaps between the great tracks
          tex *= 1.0 - 0.50 * k2 * min(1.0, 1.6 / g2) * (1.0 - smoothstep(g2 * 0.5, g2, min(f2, 32.5 - f2)));
          // plates along each track: long ones, and short ones inside them (each track's joints fall in a different place)
          float A1 = 0.021, A2 = 0.0042, a1 = th / A1 + hash3(vec3(i1, 5.0, 1.0)) * 7.0, a2 = th / A2 + hash3(vec3(i2, 6.0, 1.0)) * 7.0;
          float q1 = (1.0 - smoothstep(0.12, 0.45, wa / A1)) * k1, q2 = (1.0 - smoothstep(0.12, 0.45, wa / A2)) * k2;
          tex *= 1.0 + (hash3(vec3(floor(a1), i1, 7.0)) - 0.5) * 0.60 * q1; tex *= 1.0 + (hash3(vec3(floor(a2), i2, 8.0)) - 0.5) * 0.45 * q2;
          float s1 = max(0.03, wa / A1), s2 = max(0.05, wa / A2);
          tex *= 1.0 - 0.6 * q1 * min(1.0, 0.03 / s1) * (1.0 - smoothstep(s1 * 0.5, s1, min(fract(a1), 1.0 - fract(a1))));
          tex *= 1.0 - 0.4 * q2 * min(1.0, 0.05 / s2) * (1.0 - smoothstep(s2 * 0.5, s2, min(fract(a2), 1.0 - fract(a2))));
          float lh = hash3(vec3(floor(a2), i2, 9.0)); lamp = step(0.965, lh) * q2 * smoothstep(0.22, 0.08, abs(fract(a2) - 0.5)) * smoothstep(0.22, 0.08, abs(f2 / 32.5 - 0.5));
        }
        float hw = 260.0 * mix(1.0, 0.12 + 0.88 * abs(cos(age * (0.25 + hs3 * 0.8) + hs * 6.2831853)), ak);
        float su = fract(th / SW), gap = min(0.44, age * 0.035 * (0.4 + hs2)) + (noise3(vec3(d * 0.03, seg, 2.0)) - 0.5) * 0.10 * ak;
        float ins = age > 0.0 ? step(gap, su) * step(su, 1.0 - gap) : 1.0;
        float inband = step(abs(d - 260.0), hw) * ins;
        col = mix(col, vec3(0.055, 0.058, 0.064) * tex * (0.4 + 0.6 * max(dot(Nr, S), 0.0)) * mix(vec3(1.0), vec3(1.9, 0.40, 0.28), red), inband * 0.92);
        col += mix(vec3(1.0, 0.75, 0.45), vec3(0.6, 0.8, 1.0), step(0.5, fract(hash3(vec3(floor(th / 0.0042), 3.0, 2.0))))) * lamp * 0.4 * inband * (1.0 - ak);
        col += vec3(1.0, 0.36, 0.10) * line * ins * (1.0 - smoothstep(0.0, 2.5, age));
        if (age > 0.0) {
          float ed = min(su - gap, 1.0 - gap - su);
          col += vec3(1.0, 0.42, 0.10) * 2.5 * exp(-max(ed, 0.0) / 0.03) * inband * exp(-age / 5.0);        // its torn ends, glowing
          col += vec3(1.0, 0.85, 0.60) * 5.0 * exp(-age * 2.5) * step(abs(d0 - 260.0), 300.0);              // the flash as it lets go
          // and the small pieces, a glitter of them spreading out from where the ring was
          vec2 pc = vec2(dot(vv, e1), dot(vv, e2)) / 160.0, ic = floor(pc); float hg = hash3(vec3(ic, 3.0));
          if (hg > 0.86 && abs(d0 - 260.0) < 300.0 + 260.0 * age) {
            vec2 fc = fract(pc) - 0.5 - (vec2(hash3(vec3(ic, 5.0)), hash3(vec3(ic, 9.0))) - 0.5) * 0.5;
            col += mix(vec3(1.0, 0.55, 0.20), vec3(0.55, 0.56, 0.60), smoothstep(0.0, 6.0, age)) * 1.5 * smoothstep(0.24, 0.0, length(fc)) * (0.3 + fract(hg * 77.0)) * (0.55 + 0.45 * sin(uTime * (2.0 + 6.0 * fract(hg * 31.0)) + hg * 50.0)) * ak;
          }
        }
      }
    }
    // small cruisers going round with the ring, a little off it, each with a bright engine and a long faint wake
    {
      vec3 e1 = normalize(cross(Nr, vec3(0.0, 1.0, 0.0))), e2 = cross(Nr, e1);
      for (int k = 0; k < 9; k++){
        if (boom > 1.5) break;
        float fk = float(k), w = (0.010 + 0.012 * fract(fk * 0.618)) * (mod(fk, 3.0) < 1.0 ? -1.0 : 1.0);
        float th = fk * 2.17 + uTime * w;
        vec3 Pp = C + (9300.0 + (fract(fk * 0.37) - 0.35) * 900.0) * (cos(th) * e1 + sin(th) * e2) + Nr * (fract(fk * 0.71) - 0.5) * 400.0;
        float dist = length(Pp); vec3 u = Pp / dist;
        if (dot(rd, u) < 0.999) continue;
        float bb = dot(u, C), dd = bb * bb - (dot(C, C) - R * R); if (bb > 0.0 && dd > 0.0 && bb - sqrt(dd) < dist) continue;   // behind the Earth
        vec3 T = normalize((-sin(th) * e1 + cos(th) * e2) * sign(w)); T = normalize(T - u * dot(T, u)); vec3 Np = cross(u, T);
        vec3 dv = rd - u; float x = dot(dv, T), y = dot(dv, Np);
        float hull = smoothstep(1.0, 0.4, (x * x) / (0.0026 * 0.0026) + (y * y) / (0.0007 * 0.0007));
        col = mix(col, vec3(0.78, 0.80, 0.84) * (0.4 + 0.6 * smoothstep(-0.0007, 0.0007, y)), hull);
        col += vec3(0.6, 0.85, 1.6) * 3.0 * exp(-(pow(x + 0.0026, 2.0) + y * y) / (0.0006 * 0.0006));
        if (x < -0.0026) col += vec3(0.45, 0.7, 1.0) * 0.7 * exp((x + 0.0026) / 0.014) * exp(-y * y / (0.00035 * 0.00035));
      }
    }
    // (the cutscene) the blast: the flash and its glare, rock thrown out burning, and the cloud of fire and smoke itself, marched through
    if (boom > 0.0) {
      vec3 Pi = C + uHit * R, PiD = normalize(Pi); gN = uHit;
      float grow = 1.0 - exp(-boom / 0.45), kk = 1.0 - exp(-max(boom - 0.5, 0.0) / 5.0);
      gYc = 230.0 * grow + 2800.0 * kk; gRt = 60.0 * grow + 1900.0 * kk; gA = 470.0 * grow + 400.0 * kk; gRs = 150.0 * grow + 260.0 * kk;
      gTc = 1.30 * exp(-boom / 2.5) + 0.75 * exp(-boom / 12.0); gYoung = 1.3 * exp(-boom / 1.3); gSpin = 0.55 * boom; gRise = 240.0 * boom;
      gCol = smoothstep(2.0, 4.0, boom) * (1.0 - smoothstep(9.0, 13.0, boom));
      float tc0 = dot(rd, Pi); vec3 pv = rd * tc0 - Pi; float dp = length(pv);
      // rock thrown out of the wound, burning: each a bright head on a long arc, a tail of fire behind it and a thread of smoke
      if (dot(rd, PiD) > 0.93 && boom < 16.0) {
        vec3 e1 = normalize(cross(gN, vec3(0.0, 1.0, 0.0))), e2 = cross(gN, e1); float px = length(fwidth(rd));
        for (int k = 0; k < 8; k++) {
          float fk = float(k), h1 = fract(fk * 0.618 + 0.13), h2 = fract(fk * 0.377 + 0.71), h3 = fract(fk * 0.853 + 0.29);
          float th = 0.45 + 0.85 * h2, ph = fk * 2.399 + 0.6, v = 420.0 + 520.0 * h1, tau = 4.5 + 3.0 * h3, tb = boom * (0.35 + 0.2 * h3);
          vec3 dk = normalize(gN * cos(th) + (e1 * cos(ph) + e2 * sin(ph)) * sin(th));
          vec3 Hd = normalize(Pi + dk * (v * tau * (1.0 - exp(-boom / tau))) - gN * (2.0 * boom * boom));
          vec3 Td = normalize(Pi + dk * (v * tau * (1.0 - exp(-tb / tau))) - gN * (2.0 * tb * tb));
          vec3 ab = Hd - Td; float ms = clamp(dot(rd - Td, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
          float dm = length(rd - normalize(Td + ab * ms)), w = max(0.0007 + 0.0009 * h2, px * 1.0);
          float I = exp(-boom / (3.0 + 3.0 * h1)) * smoothstep(0.0, 0.4, boom);
          col = mix(col, vec3(0.09, 0.075, 0.07), 0.45 * exp(-dm * dm / (w * w * 3.0)) * (1.0 - ms * 0.6) * smoothstep(1.0, 4.0, boom) * (1.0 - smoothstep(9.0, 15.0, boom)));
          col += mix(vec3(1.0, 0.30, 0.06), vec3(1.0, 0.80, 0.45), ms * ms) * I * 2.2 * exp(-dm * dm / (w * w)) * (0.15 + 0.85 * ms * ms);
          vec3 dh = rd - Hd; col += vec3(1.0, 0.90, 0.70) * I * 3.0 * exp(-dot(dh, dh) / (w * w * 0.7));
        }
      }
      // the cloud
      float hb = 0.5 * (gYc + 1.2 * gA), Rb = max(hb * 1.08, 1.05 * length(vec2(gRt + 1.3 * gA, gYc - hb)));
      vec3 Bc = Pi + gN * hb; float bq = dot(rd, Bc), dq = Rb * Rb - (dot(Bc, Bc) - bq * bq);
      if (dq > 0.0) {
        float sq = sqrt(dq), t0 = bq - sq, t1 = min(bq + sq, tE);
        if (t1 > t0) {
          const int NS = 52; float ds = (t1 - t0) / float(NS);
          float jit = hash3(vec3(gl_FragCoord.xy, 1.0));   // (each pixel starts its march a little differently: no bands)
          float kAbs = mix(0.0012, 0.0075, smoothstep(0.2, 3.5, boom));
          vec3 alb = mix(vec3(0.30, 0.27, 0.25), vec3(0.075, 0.064, 0.060), smoothstep(1.0, 8.0, boom));   // the smoke darkens as it cools
          vec3 under = vec3(1.0, 0.36, 0.09) * 0.9 * gTc;                                                            // the fire lights the cap from underneath
          vec3 acc = vec3(0.0); float tr = 1.0;
          for (int i = 0; i < NS; i++) {
            vec3 p = rd * (t0 + (float(i) + jit) * ds); float alt = length(p - C) - R;
            vec3 f = blastAt(p - Pi, alt, 4);
            if (f.x > 0.004) {
              float al = 1.0 - exp(-f.x * kAbs * ds);
              vec3 pl = p + S * (0.30 * gA);
              float sh = exp(-blastAt(pl - Pi, length(pl - C) - R, 2).x * kAbs * 0.9 * gA);   // its own shadow, one step toward the sun
              float yy = dot(p - Pi, gN);
              vec3 lit = alb * ((vec3(1.0, 0.97, 0.92) * 1.25 * sh + vec3(0.035, 0.045, 0.065)) * f.z + under * smoothstep(gYc + 0.1 * gA, gYc - 0.9 * gA, yy));
              acc += tr * al * (lit + fireRamp(f.y)); tr *= 1.0 - al;
              if (tr < 0.02) break;
            }
          }
          col = col * tr + acc;
        }
      }
      // the flash: white over the place, a halo of glare round it, and a streak across the glass
      col += vec3(1.0, 0.95, 0.90) * 40.0 * exp(-boom * 3.0) * exp(-dp * dp / (2500.0 * 2500.0));
      col += vec3(1.0, 0.86, 0.70) * 1.6 * exp(-boom * 1.8) / (1.0 + dp * dp / (600.0 * 600.0));
      { vec3 hx = normalize(cross(PiD, vec3(0.0, 1.0, 0.0))), dv = rd - PiD; float su = dot(dv, hx), sv = length(dv - hx * su);
        col += vec3(0.75, 0.85, 1.0) * 5.0 * exp(-boom * 2.6) * exp(-sv / 0.0035) * exp(-abs(su) / 0.30); }
    }
    // space itself goes red, smoke drifting across the stars; the red comes as a wave, out from the Earth
    if (red > 0.0) col += (vec3(0.11, 0.008, 0.005) * fbm(rd * 3.0 + uTime * 0.002) + vec3(0.06, 0.004, 0.003) * smoothstep(0.5, 0.8, fbm(rd * 9.0))) * red * 1.6;
    if (uShock > 0.0) col += vec3(1.0, 0.22, 0.10) * 1.8 * exp(-pow((sa0 - uShock) / (0.03 + uShock * 0.05), 2.0)) * (0.6 + 0.8 * fbm(rd * 14.0 + uTime * 0.05));
    // pieces of the satellites falling to the Earth and burning up on the way: a bright head, a long tail behind it
    if (red > 0.5) {
      float rk = smoothstep(0.5, 1.0, red);
      for (int k = 0; k < 18; k++){
        float fk = float(k), ph = fract(uTime * (0.010 + 0.012 * fract(fk * 0.73)) + fract(fk * 0.618));
        vec3 D0 = normalize(vec3(fract(fk * 0.37) * 2.0 - 1.0, 0.15 + fract(fk * 0.53) * 0.9, 0.6 - fract(fk * 0.29) * 1.6));
        vec3 hd = normalize(mix(D0, Ce, ph * 0.85));
        if (dot(rd, hd) < 0.96) continue;
        vec3 Tg = normalize(Ce - hd * dot(Ce, hd)), Bn = cross(hd, Tg); vec3 dv = rd - hd; float x = dot(dv, Tg), y = dot(dv, Bn);
        float fade = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.8, 1.0, ph));
        float w = 0.0012 + 0.0008 * fract(fk * 0.91);
        col += vec3(1.0, 0.62, 0.30) * 2.0 * exp(-(x * x + y * y) / (w * w)) * fade * rk;
        if (x < 0.0) col += vec3(1.0, 0.22, 0.05) * 1.2 * exp(x / 0.05) * exp(-y * y / pow(w * (0.6 - x * 6.0), 2.0)) * fade * rk;
      }
    }
    // the missile: a head of light and the fire behind it, in from over your shoulder and away to the Earth
    if (uMisI > 0.0) {
      vec3 ab = uMisH - uMisT; float ms = clamp(dot(rd - uMisT, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
      float dm = length(rd - normalize(uMisT + ab * ms)), mw = uMisW * (0.35 + 0.65 * ms);
      col += vec3(1.0, 0.62, 0.30) * uMisI * 1.5 * exp(-dm * dm / (mw * mw)) * ms * ms;
      float dh = length(rd - uMisH);
      col += vec3(1.0, 0.95, 0.88) * uMisI * (6.0 * exp(-dh * dh / (uMisW * uMisW * 1.5)) + 0.5 * exp(-dh / (uMisW * 6.0)));
    }
    // the sun, behind the station: seen through the open top of the back wall from the middle of the hall. Only a white disc, its edge
    // darkening, and a thin uneven corona round it; kept dim enough that it lights nothing and hardly blooms (and the floor's mirror leaves it out)
    {
      vec3 SU = normalize(vec3(-0.15, 0.45, 0.88)); float sa = length(rd - SU), R0 = 0.0105;
      float limb = sqrt(max(1.0 - (sa / R0) * (sa / R0), 0.0));
      float disc = 1.0 - smoothstep(R0 * 0.94, R0, sa);
      vec3 ex = normalize(cross(SU, vec3(0.0, 1.0, 0.0))), ey = cross(ex, SU); float ang = atan(dot(rd, ey), dot(rd, ex));
      float rays = 0.65 + 0.7 * noise3(vec3(cos(ang) * 3.0, sin(ang) * 3.0, 1.0)) * noise3(vec3(cos(ang) * 9.0, sin(ang) * 9.0, 4.0)) * 2.0;
      float cor = (0.16 * exp(-max(sa - R0, 0.0) / 0.006) * rays + 0.035 * exp(-max(sa - R0, 0.0) / 0.05)) * step(R0 * 0.94, sa);
      col = mix(col, mix(vec3(1.0, 0.97, 0.92), vec3(1.0, 0.55, 0.42), red) * (0.85 + 0.45 * limb), disc * uSun) + mix(vec3(1.0, 0.90, 0.76), vec3(1.0, 0.45, 0.30), red) * cor * uSun;
    }
    gl_FragColor = vec4(col, 1.0);
  }`;
const LOGV = `#include <common>
#include <logdepthbuf_pars_vertex>
`;

let live = null;
export function playEarthfall(opts = {}) {
  if (live) return live;
  const ownCanvas = !opts.canvas;
  const canvas = opts.canvas || document.createElement('canvas');
  if (ownCanvas) { canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:40;background:#000;outline:none'; document.body.appendChild(canvas); }
  canvas.style.display = 'block';
  const HOLD = !!opts.hold;
  const SHUT = opts.shutter ? makeShutter(THREE) : null;   // the pod's blast shutters, shut: they open on the first picture
  if (SHUT) { SHUT.set(1); if (ownCanvas && window.__scfShutter) window.__scfShutter.style.zIndex = '41'; }
  let t = Math.max(0, +opts.startAt || 0), prevT = t - 1e-3;

  /* ---------------- renderer ---------------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  const pickPR = () => Math.min(window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, innerWidth * innerHeight)), 1.5);
  renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0);
  // (55.1: this camera was made at 68 and marked to keep clear of the Settings' field of view only after its first projection, so at the default
  // setting, 90 across, it has always in fact shown 55.1; a resized window jumped to 68. It is 55.1 always now, as the pictures were composed.)
  const camera = new THREE.PerspectiveCamera(55.1, innerWidth / innerHeight, 0.05, 2.6e6); camera.rotation.order = 'YXZ';
  camera.userData.fovUser = false; camera.updateProjectionMatrix();   // (the pictures of this are composed: the Earth whole in the window, the Moon's ground just over the dashboard, whatever the field of view in Settings)
  camera.layers.enable(1);   // layer 1: the pod's own inside (the hall floor's mirror does not draw it)
  scene.add(camera);
  const uTime = { value: 0 };

  /* ---------------- the sky of the first part ---------------- */
  const SU = {
    uTime, uSun: { value: 1 }, uBoom: { value: -1 }, uRed: { value: 0 }, uShock: { value: 0 }, uMisI: { value: 0 }, uMisW: { value: 0.01 },
    uC: { value: new V3() }, uHit: { value: new V3() }, uMisH: { value: new V3(0, 0, -1) }, uMisT: { value: new V3(0, 0, -1) },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(30000, 48, 24), new THREE.ShaderMaterial({
    uniforms: SU, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: LOGV + `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
    }`,
    fragmentShader: SKY_FRAG,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  sky.onBeforeRender = (r, s, cam) => { cam.getWorldPosition(sky.position); sky.updateMatrixWorld(); };
  // the Earth: far enough off that all of it, and all of its ring, is in the window; a little above level
  const E_EL = 0.24, E_AZ = 0.03, E_DIR = new V3(Math.sin(E_AZ) * Math.cos(E_EL), Math.sin(E_EL), -Math.cos(E_AZ) * Math.cos(E_EL));
  const earthC = (tt) => SU.uC.value.copy(E_DIR).multiplyScalar(24800 + 55 * Math.min(tt, T_SWAP));
  earthC(0);
  // where it is hit: on the lit face, up and to the right as you see it
  SU.uHit.value.copy(E_DIR).multiplyScalar(-0.62).add(new V3(0.55, 0.50, 0)).normalize();
  const MIS_A = new V3(0.94, 0.34, -0.06).normalize(), MIS_B = new V3();
  const misDir = (e, out) => out.copy(MIS_A).lerp(MIS_B, e).normalize();


  /* ---------------- the Moon's ground under the pod: the Moon Station's own ---------------- */
  // (user, 2026-12-18: the regolith here must be the station's.) So this is the ground of js/moonstation.js, copied whole: the same heights
  // (groundH: the same hills, the same 700 craters from the same seed, the settlement's crater among them), the same grid of it and the same
  // sphere past the grid (the Moon's true curve, 1737 km), and the same regolith shader (that file's `outMat(0)`: craters at every size bent
  // into the light, lumps, grain, rocks, the far dark and light patches), under the same sun, with the same far haze. Everything in metres,
  // in the station's own measures; the pod is at podMS() in them, and the whole ground is moved so that that spot is the eye (the shader gets
  // the station's measures back through uShift, so every crater and grain falls where it does there).
  // Added to the shader, all nothing until asked for: uRed/uShock (as the red wave passes over it the ground goes as the station's is after
  // Earthfall, that file's `#if BLOOD`), uBlast (the light of the blast on it, from the Earth's side).
  const OUT = { y: -700, sx: -10500, sz: -11000, cr: 1700 }, MOON_R = 1737000;
  function n2(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
  function rfbm(x, y) { let a = 0.5, s = 0; for (let k = 0; k < 6; k++) { const r = 1 - Math.abs(n2(x, y) * 2 - 1); s += a * r * r; x = x * 2.02 + 3.1; y = y * 2.02 + 7.3; a *= 0.5; } return s; }
  const craters = [];
  {
    const r = mulberry32(919);
    craters.push([OUT.sx, OUT.sz, OUT.cr, 0.09, 1]);
    for (let k = 0; k < 700; k++) { const R = 25 * Math.pow(400, r()), a = r() * Math.PI * 2, dist = 300 + r() * 90000; if (dist < 3800 + R) continue; craters.push([OUT.sx + Math.cos(a) * dist, OUT.sz + Math.sin(a) * dist * 0.9 - 6000, R, 0.12 + 0.12 * r()]); }
  }
  function groundH(x, z) {
    const ds = Math.hypot(x - OUT.sx, z - OUT.sz), calm = 0.25 + 0.75 * clamp((ds - 2600) / 4000, 0, 1);   // the ground round the settlement is gentler
    let h = (260 * rfbm(x / 9000, z / 9000) + 60 * rfbm(x / 1500 + 5, z / 1500)) * calm;
    for (const [cx, cz, R, dp, flat] of craters) {
      const dx = x - cx, dz = z - cz; if (Math.abs(dx) > R * 1.8 || Math.abs(dz) > R * 1.8) continue;
      const d = Math.hypot(dx, dz) / R;
      if (d < 1) h += R * dp * ((flat ? d * d * d * d : d * d) - 1) * 0.9; h += R * dp * 0.28 * Math.exp(-Math.pow((d - 1) * 3.2, 2));
    }
    const dd = Math.hypot(x - OUT.sx, z - OUT.sz);
    return OUT.y + clamp(h, -2600, 380) - dd * dd / (2 * 1737000);   // and the ground curves away: the Moon is small
  }
  const GU = { uCam: { value: new V3() }, uShift: { value: new V3() }, uSun: { value: new V3(-0.45, 0.62, 0.62).normalize() }, uCe: { value: new V3(0, 0, -1) }, uRed: SU.uRed, uShock: SU.uShock, uBlast: { value: 0 } };
  const groundMat = new THREE.ShaderMaterial({
    uniforms: GU, side: THREE.DoubleSide,
    vertexShader: LOGV + `uniform vec3 uShift; varying vec3 vW; varying vec3 vN;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz + uShift; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
  ${NOISE}
  uniform vec3 uCam, uSun, uCe; uniform float uRed, uShock, uBlast; varying vec3 vW; varying vec3 vN;
  void main(){
    #include <logdepthbuf_fragment>
    // (the one line not as the station has it: there the normal is turned to face the eye, and along the far edge of a ridge, where the
    // smoothed normal leans just past edge-on, that turns it into the ground and leaves a dark dashed line. Here the ground is only ever
    // seen from above, so it is turned to face up.)
    vec3 n = normalize(vN); if (n.y < 0.0) n = -n;
    float d = distance(uCam, vW);
    vec3 col;
    // regolith: grey-white dust, pocked with craters at every size down to a few metres, lumpy, with rocks strewn about;
    // the small craters are drawn by bending the light (each one a bowl with a raised rim), so they stay sharp however close you get
    vec2 xz = vW.xz; vec2 grad = vec2(0.0); float rocks = 0.0, cav = 0.0;
    for (int sc = 0; sc < 4; sc++){
      float S = sc == 0 ? 220.0 : sc == 1 ? 70.0 : sc == 2 ? 22.0 : 7.0;
      float fade = clamp(1.0 - d / (S * 160.0), 0.0, 1.0); if (fade <= 0.0) continue;
      vec2 cell = floor(xz / S);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
        vec2 id = cell + vec2(float(i), float(j));
        float h = hash3(vec3(id, float(sc) * 7.3)); if (h < 0.35) continue;
        vec2 c = (id + 0.15 + 0.7 * vec2(hash3(vec3(id, 3.1 + float(sc))), hash3(vec3(id, 5.7 + float(sc))))) * S;
        float R = S * (0.15 + 0.35 * hash3(vec3(id, 9.1 + float(sc))));
        vec2 dv = xz - c; float r = length(dv) / R; if (r > 1.6) continue;
        // slope of the profile: down into the bowl, up over the rim, gently down outside
        float sl = r < 1.0 ? 2.2 * r : -3.0 * (r - 1.0) * exp(-pow((r - 1.0) * 3.0, 2.0)) * 2.0;
        sl -= 1.6 * exp(-pow((r - 1.0) * 4.0, 2.0)) * (r - 1.0) * 4.0 * 0.5;
        grad += normalize(dv + 1e-4) * sl * 0.22 * fade;
        cav += (r < 1.0 ? (1.0 - r * r) : 0.0) * fade * 0.18;
      }
    }
    // lumps and ripples of dust, then grain
    float f1 = clamp(1.0 - d / 2500.0, 0.0, 1.0), f2 = clamp(1.0 - d / 600.0, 0.0, 1.0);
    grad += (vec2(noise3(vec3(xz * 0.06, 1.0)), noise3(vec3(xz * 0.06, 7.0))) - 0.5) * 0.5 * f1;
    grad += (vec2(noise3(vec3(xz * 0.5, 2.0)), noise3(vec3(xz * 0.5, 4.0))) - 0.5) * 0.45 * f2;
    grad += (vec2(noise3(vec3(xz * 3.0, 3.0)), noise3(vec3(xz * 3.0, 6.0))) - 0.5) * 0.35 * clamp(1.0 - d / 90.0, 0.0, 1.0);
    // rocks: small dark-and-bright specks, densest near the craters' rims
    float rk = step(0.985, hash3(vec3(floor(xz / 2.5), 2.0))) * clamp(1.0 - d / 700.0, 0.0, 1.0);
    vec3 pn = normalize(n + vec3(-grad.x, 0.0, -grad.y));
    float g = noise3(vec3(xz * 0.004, 0.0)) * 0.55 + noise3(vec3(xz * 0.03, 9.0)) * 0.3 + noise3(vec3(xz * 0.2, 5.0)) * 0.15 * f1;
    vec3 alb = mix(vec3(0.40, 0.42, 0.46), vec3(0.76, 0.79, 0.84), g) * (1.0 - 0.25 * cav) + rk * 0.15;
    alb *= mix(1.0, 0.6 + 0.55 * fbm3(vec3(xz / 70000.0, 2.0)), smoothstep(20000.0, 120000.0, d));   // far off, the great dark and light patches you only see from high up
    float sl = max(dot(pn, uSun), 0.0);
    col = alb * (vec3(1.0, 0.98, 0.95) * 1.15 * sl + vec3(0.025, 0.035, 0.06));
    // (the cutscene) the light of the blast, low over the ground from the Earth's side
    col += alb * vec3(1.0, 0.66, 0.34) * uBlast * max(dot(pn, uCe), 0.0);
    // a very little blue in the distance, nothing like air: just enough that far things sit back
    float fogK = 1.0 - exp(-d / 60000.0);
    fogK = min(fogK, 0.4);   // the ground: no air on the Moon, so even its far edge stays grey (from high up you see hundreds of kilometres of it)
    // (the cutscene) the red comes over it with the wave: from then on it is the station's ground after Earthfall (its BLOOD)
    float sa0 = acos(clamp(dot(normalize(vW - uCam), uCe), -1.0, 1.0));
    float red = max(uRed, uShock > 0.0 ? smoothstep(uShock, uShock - 0.35, sa0) : 0.0);
    vec3 cb = col * vec3(1.0, 0.44, 0.36) + vec3(0.016, 0.002, 0.0015);   // the Moon under a burning Earth, and space gone red
    cb = mix(cb, vec3(0.075, 0.012, 0.008), fogK);
    col = mix(mix(col, vec3(0.03, 0.045, 0.07), fogK), cb, red);
    gl_FragColor = vec4(col, 1.0);
  }`,
  });
  const moonG = new THREE.Group(); scene.add(moonG);
  {
    // the ground: craters on craters; the grid is fine under the settlement and coarse far off (it reaches some 60 km every way)
    const N = 340, L = 115000, P = [], I = [];
    const at = (q) => Math.sign(q) * q * q * L;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = OUT.sx + at(i / N * 2 - 1), z = OUT.sz + at(j / N * 2 - 1), dd = Math.hypot(x - OUT.sx, z - OUT.sz), gh = groundH(x, z);
      // out toward the grid's edge the ground eases onto the Moon's true sphere, where the sphere below takes over (no ragged edge)
      P.push(x, gh + (OUT.y - (MOON_R - Math.sqrt(MOON_R * MOON_R - dd * dd)) - gh) * clamp((dd - 80000) / 20000, 0, 1), z); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; I.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, groundMat); m.frustumCulled = false; moonG.add(m);
    // and past the grid, the rest of the Moon: the true sphere (radius 1737 km), from 100 km out to well past the horizon,
    // a little under the grid so the two never fight where they overlap
    const sg = new THREE.SphereGeometry(MOON_R - 40, 512, 96, 0, Math.PI * 2, 100000 / MOON_R, 0.75);
    const ms = new THREE.Mesh(sg, groundMat); ms.position.set(OUT.sx, OUT.y - MOON_R, OUT.sz); ms.frustumCulled = false; moonG.add(ms);
  }
  // where the pod is over it (the station's measures): 8 km up, the settlement's crater and the thick of the craters round it ahead, drifting on toward them
  const podMS = (tt, out) => out.set(-3000 + 40 * tt, 7500, -10500 - 340 * tt);

  /* ---------------- the station, as the blood plane has it ---------------- */
  const plane = buildPlane({ THREE, scene, camera, renderer, time: () => t }, { mirror: true });
  const H0 = plane._debug.H0;
  scene.add(plane.root); plane.root.visible = false;
  const hallG = new THREE.Group(); hallG.position.copy(plane.root.position); scene.add(hallG); hallG.visible = false;   // my own things in the hall, in the hall's own measures
  /* ---------------- the pod's way ---------------- */
  // first part: it hangs over the Moon, nose toward the Earth. Second part (hall measures): in at the open end, down the hall.
  const POD_A = new V3(0, 0, 0);
  const podHall = (tb, out) => { const s = smooth(tb / B_LEN); return out.set(400 + 60 * Math.sin(tb * 0.2), lerp(520, 150, s), lerp(-9400, -1500, s)); };
  const FIN_DIR = new V3(0.12, 0.42, 1).normalize();   // the last piece comes down this line, out of the hole over the middle of the hall

  /* ---------------- pieces of meteor ---------------- */
  const hotMat = () => new THREE.ShaderMaterial({
    uniforms: { uTime, uHeat: { value: 1 }, uDir: { value: new V3(0, -1, 0) } },
    vertexShader: LOGV + `varying vec3 vP; varying vec3 vN; varying vec3 vW;
    void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
    ${NOISE}
    uniform float uTime, uHeat; uniform vec3 uDir; varying vec3 vP; varying vec3 vN; varying vec3 vW;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW); if (dot(n, v) < 0.0) n = -n;
      float cr = fbm3(vP * 5.0), crack = smoothstep(0.07, 0.0, abs(cr - 0.5)) + 0.6 * smoothstep(0.04, 0.0, abs(fbm3(vP * 13.0 + 4.0) - 0.5));
      float lead = pow(max(dot(normalize(vN), uDir), 0.0), 1.5), rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      vec3 col = vec3(0.030, 0.022, 0.020) * (0.5 + cr) + vec3(0.16, 0.02, 0.01) * (0.3 + 0.7 * max(dot(n, vec3(0.08, -0.12, -0.99)), 0.0));
      float fl = 0.8 + 0.2 * sin(uTime * 23.0 + vP.x * 9.0);
      col += vec3(1.0, 0.34, 0.07) * (crack * 1.8 + rim * 0.6 + lead * 1.6) * uHeat * fl + vec3(1.0, 0.85, 0.6) * lead * lead * 0.7 * uHeat;
      gl_FragColor = vec4(col, 1.0);
    }`, side: THREE.DoubleSide,
  });
  const tailMat = () => new THREE.ShaderMaterial({
    uniforms: { uTime, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: LOGV + `varying vec2 vU; varying vec3 vN; varying vec3 vW;
    void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
    ${NOISE}
    uniform float uTime, uK; varying vec2 vU; varying vec3 vN; varying vec3 vW;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 v = normalize(cameraPosition - vW); float face = pow(abs(dot(normalize(vN), v)), 1.6);
      float a = vU.y, n = fbm3(vec3(vU.x * 12.566, a * 7.0 + uTime * 5.0, 1.0));
      float I = pow(a, 2.2) * (0.35 + 1.3 * n) * face * uK;
      gl_FragColor = vec4(mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.72, 0.36), a * a) * I * 1.3, 1.0);
    }`,
  });
  const addM = (color, op = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // a ball of light with no edge to it: brightest in the middle, gone at the rim
  const softM = (color, op = 1, pw = 2.5) => new THREE.ShaderMaterial({
    uniforms: { uCol: { value: color }, uOp: { value: op }, uPow: { value: pw } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: LOGV + `varying vec3 vN; varying vec3 vW;
    void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
    uniform vec3 uCol; uniform float uOp, uPow; varying vec3 vN; varying vec3 vW;
    void main(){
      #include <logdepthbuf_fragment>
      gl_FragColor = vec4(uCol * uOp * pow(max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0), uPow), 1.0);
    }`,
  });
  // a slice of rock: a slab with every corner knocked out of true
  function shardGeo(seed) {
    const r = mulberry32(seed), g = new THREE.BoxGeometry(1, 0.2, 0.62, 5, 2, 4), p = g.attributes.position;
    const key = (x, y, z) => Math.round(x * 50) + ',' + Math.round(y * 50) + ',' + Math.round(z * 50), moved = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = key(p.getX(i), p.getY(i), p.getZ(i)); let o = moved.get(k);
      if (!o) { const x = p.getX(i), z = p.getZ(i), taper = 1 - 0.55 * Math.max(0, x + 0.1) * (0.6 + r()); o = [x + (r() - 0.5) * 0.13, p.getY(i) * taper + (r() - 0.5) * 0.07, z * (0.75 + 0.5 * r()) * taper + (r() - 0.5) * 0.08]; moved.set(k, o); }
      p.setXYZ(i, o[0], o[1], o[2]);
    }
    g.computeVertexNormals(); return g;
  }
  const tailGeo = (() => { const g = new THREE.CylinderGeometry(0.5, 0.06, 1, 20, 10, true); g.translate(0, -0.5, 0); g.rotateX(-Math.PI / 2); return g; })();   // its wide end at the piece (uv.y 1), the rest trailing off along +z (placePiece turns +z to point back the way it came)
  const _a = new V3(), _b = new V3(), _c = new V3(), _q = new Q4(), AZ = new V3(0, 0, 1);
  const SN3 = new V3(SN[0], SN[1], 0);
  const rnd = mulberry32(417);
  function makePiece(size, seed) {
    const g = new THREE.Group(); g.visible = false; hallG.add(g);
    const body = new THREE.Mesh(shardGeo(seed), hotMat()); body.scale.setScalar(size); body.frustumCulled = false; g.add(body);
    const tail = new THREE.Mesh(tailGeo, tailMat()); tail.frustumCulled = false; tail.renderOrder = 4; g.add(tail);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), softM(new THREE.Color(1.5, 0.5, 0.14), 1, 2.0)); glow.scale.setScalar(size * 0.85); glow.frustumCulled = false; glow.renderOrder = 4; g.add(glow);
    return { g, body, tail, glow, size, spin: new V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.6), rot0: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6) };
  }
  // put a piece at p (hall measures), going along dir; age turns it
  function placePiece(P, p, dir, age, tailLen = 7) {
    P.g.visible = true; P.g.position.copy(p);
    P.body.rotation.set(P.rot0.x + P.spin.x * age, P.rot0.y + P.spin.y * age, P.rot0.z + P.spin.z * age);
    P.body.material.uniforms.uDir.value.copy(dir);
    P.tail.quaternion.setFromUnitVectors(AZ, _c.copy(dir).negate()); P.tail.scale.set(P.size * 1.15, P.size * 1.15, P.size * tailLen);
  }
  // one that comes in through the roof at the spot (u up the frames, z), on toward G; if G is on the floor it goes off there.
  // punch: it breaks through plate that was whole, and leaves a hole with a burning edge and a burst of sparks. (Whole plate is only
  // certain low on the frames' side, u under 2400: bossplane_moon.js keeps that part of the roof, the rest it has torn open already.)
  // Not punch: it comes down through the great tear over the middle of the hall.
  const shots = [];
  function makeShot(t0, u, z, G, speed, size, seed, punch) {
    const land = G.y === 0, E = roofAt(u, z), dir = G.clone().sub(E).normalize(), v = dir.clone().multiplyScalar(speed);
    const P = makePiece(size, seed);
    // the hole: a ragged dark disc just under the roof with a ragged burning edge
    const r = mulberry32(seed * 7 + 1), N = 44, hole = new THREE.Group(); hole.position.copy(roofAt(u, z, 345)); hole.quaternion.setFromUnitVectors(AZ, SN3); hole.visible = false; hallG.add(hole);
    const rad = [], ph = r() * 6.28; for (let i = 0; i < N; i++) rad.push(size * (1.05 + 0.2 * Math.sin(i / N * 6.2832 * 2 + ph) + 0.12 * Math.sin(i / N * 6.2832 * 5 + ph * 2) + 0.2 * r()));
    const disc = [], rim = [];
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, a0 = i / N * Math.PI * 2, a1 = j / N * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      disc.push(0, 0, 0, c0 * rad[i], s0 * rad[i], 0, c1 * rad[j], s1 * rad[j], 0);
      const k0 = 1.09 + 0.1 * r(), k1 = 1.09 + 0.1 * r();
      rim.push(c0 * rad[i], s0 * rad[i], -2, c1 * rad[j], s1 * rad[j], -2, c1 * rad[j] * k1, s1 * rad[j] * k1, -2, c0 * rad[i], s0 * rad[i], -2, c1 * rad[j] * k1, s1 * rad[j] * k1, -2, c0 * rad[i] * k0, s0 * rad[i] * k0, -2); }
    const mk = (arr, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const me = new THREE.Mesh(g, m); me.frustumCulled = false; hole.add(me); return me; };
    mk(disc, new THREE.MeshBasicMaterial({ color: 0x0c0303, side: THREE.DoubleSide }));
    const rimM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.55, 0.14), side: THREE.DoubleSide }); mk(rim, rimM);
    // the burst as it comes through, and the sparks
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), softM(new THREE.Color(2.4, 1.2, 0.5), 1, 2.2)); flash.position.copy(E); flash.visible = false; flash.frustumCulled = false; flash.renderOrder = 5; hallG.add(flash);
    const NS = 150, sp0 = new Float32Array(NS * 3), sv = new Float32Array(NS * 3);
    for (let i = 0; i < NS; i++) { _a.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.55 + r()).addScaledVector(dir, 0.9 + r() * 1.3).multiplyScalar(speed * 0.33); sv[i * 3] = _a.x; sv[i * 3 + 1] = _a.y; sv[i * 3 + 2] = _a.z; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp0, 3));
    const sparkM = new THREE.PointsMaterial({ color: new THREE.Color(3.0, 1.2, 0.4), size: 3, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = new THREE.Points(sg, sparkM); sparks.frustumCulled = false; sparks.visible = false; hallG.add(sparks);
    // where it lands: a ball of fire, a ring running out over the floor
    let tLand = Infinity, L = null, lf = null, ring = null;
    if (land) {
      tLand = t0 + E.y / -v.y; L = E.clone().addScaledVector(v, tLand - t0); L.y = 0;
      lf = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), softM(new THREE.Color(2.6, 1.0, 0.35), 1, 1.6)); lf.position.copy(L); lf.visible = false; lf.frustumCulled = false; lf.renderOrder = 5; hallG.add(lf);
      const rg = new THREE.RingGeometry(0.9, 1, 72); rg.rotateX(-Math.PI / 2); ring = new THREE.Mesh(rg, addM(new THREE.Color(1.8, 0.55, 0.2), 1)); ring.position.copy(L).setY(4); ring.visible = false; ring.frustumCulled = false; ring.renderOrder = 5; hallG.add(ring);
    }
    const S = { t0, E, v, dir, P, hole, rimM, flash, sparks, sv, sp0, sg, sparkM, tLand, L, lf, ring, size, speed, punch };
    shots.push(S); return S;
  }
  {
    const p = new V3();
    // 1: ahead and to the left, through the roof where it comes down to the floor; it lands in the pod's way, a long way ahead
    podHall(SHOT1 + 2.4, p); makeShot(SHOT1, 2300, podHall(SHOT1, _a).z + 5200, new V3(p.x - 420, 0, p.z + 2500), 1500, 430, 11, true);
    // 2: two, down through the great tear overhead; the pod tips back to watch. The second goes past close
    podHall(SHOT2, p); makeShot(SHOT2, 7600, p.z + 4500, new V3(p.x - 900, 0, p.z + 3300), 1550, 380, 23, false);
    podHall(SHOT2 + 5.0, p); makeShot(SHOT2 + 0.7, 6800, podHall(SHOT2, _a).z + 5600, new V3(p.x - 190, p.y + 70, p.z), 1500, 150, 37, false);
    // 3: through the roof again, nearer: a long slice, down close ahead
    podHall(SHOT3 + 2.3, p); makeShot(SHOT3, 2000, podHall(SHOT3, _a).z + 3800, new V3(p.x + 330, 0, p.z + 1100), 1450, 520, 51, true);
  }
  const fin = makePiece(85, 77); fin.glow.scale.setScalar(85 * 0.6); fin.glow.material.uniforms.uOp.value = 0.5; fin.tail.material.uniforms.uK.value = 0.45;

  /* ---------------- the pod: its inside, round your head (as js/podflight.js builds it) ---------------- */
  const cock = new THREE.Group(); scene.add(cock);
  const shell = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.8, metalness: 0.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.6, metalness: 0.6 });
  const pad2 = new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.95 });
  const cbox = (sx, sy, sz, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); cock.add(me); return me; };
  const bar = (a, b, th, m) => { const A = new V3(...a), B = new V3(...b), L = A.distanceTo(B); const me = new THREE.Mesh(new THREE.BoxGeometry(th, th, L), m); me.position.copy(A).add(B).multiplyScalar(0.5); me.lookAt(B); cock.add(me); return me; };
  { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.05, 8, 48, Math.PI), trim); hoop.position.set(0, -0.12, -0.95); cock.add(hoop); }
  bar([-0.98, -0.12, -0.95], [-0.95, -0.55, -0.85], 0.09, trim); bar([0.98, -0.12, -0.95], [0.95, -0.55, -0.85], 0.09, trim);
  bar([-0.7, 0.58, -0.6], [-0.85, 0.5, 0.4], 0.06, trim); bar([0.7, 0.58, -0.6], [0.85, 0.5, 0.4], 0.06, trim);
  bar([0, 0.86, -0.95], [0, 0.78, 0.4], 0.05, trim);
  bar([-1.0, -0.12, -0.95], [-1.05, -0.1, 0.3], 0.06, trim); bar([1.0, -0.12, -0.95], [1.05, -0.1, 0.3], 0.06, trim);
  cbox(0.12, 0.6, 1.5, shell, -1.05, -0.45, -0.2); cbox(0.12, 0.6, 1.5, shell, 1.05, -0.45, -0.2);
  cbox(2.2, 0.08, 1.6, shell, 0, -0.85, -0.2);
  cbox(0.1, 0.5, 0.5, pad2, -0.42, -0.55, 0.15); cbox(0.1, 0.5, 0.5, pad2, 0.42, -0.55, 0.15);
  const dash = new THREE.Group(); dash.position.set(0, -0.58, -0.84); dash.rotation.x = 0.75; dash.scale.setScalar(0.9); cock.add(dash);
  { const d = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.5), shell); dash.add(d);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 0.05), trim); lip.position.set(0, 0.02, -0.25); dash.add(lip); }
  const screens = [];
  for (const [x, w] of [[-0.52, 0.42], [0, 0.5], [0.52, 0.42]]) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(w, w * 0.625); g.rotateX(-Math.PI / 2);
    const s = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); s.position.set(x, 0.045, 0); dash.add(s);
    screens.push({ cv, c2: cv.getContext('2d'), tx });
  }
  const leds = [];
  for (let k = 0; k < 9; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x223322 })); l.position.set(-0.6 + k * 0.15, 0.05, 0.21); dash.add(l); leds.push(l); }
  { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.32, 10), trim); st.position.set(0, -0.68, -0.42); st.rotation.x = -0.25; cock.add(st);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), pad2); kn.position.set(0, -0.53, -0.46); cock.add(kn); }
  const inL = new THREE.PointLight(0xffd7a8, 0.6, 3, 2); inL.position.set(0, 0.5, 0.2); cock.add(inL);
  const dashL = new THREE.PointLight(0x7dffb4, 0.35, 1.6, 2); dashL.position.set(0, -0.3, -0.6); cock.add(dashL);
  cock.traverse((o) => { if (o.isMesh) { o.layers.set(1); o.frustumCulled = false; } });
  // light for the pod's inside: the sun from behind, the dark of space; both go red with everything else
  const sunL = new THREE.DirectionalLight(0xfff4e8, 2.2); sunL.position.set(-450, 620, 620); scene.add(sunL);   // (2.2: as js/podflight.js has it)
  const blastL = new THREE.DirectionalLight(0xffc48a, 0); blastL.position.copy(E_DIR).multiplyScalar(1000); scene.add(blastL);   // the blast, in at the window
  const fillL = new THREE.HemisphereLight(0x8fb4e8, 0x1a1c22, 0.6); scene.add(fillL);
  const C_SUN0 = new THREE.Color(0xfff4e8), C_SUN1 = new THREE.Color(1.0, 0.22, 0.12), C_F0 = new THREE.Color(0x8fb4e8), C_F1 = new THREE.Color(0.55, 0.08, 0.05), C_IN0 = new THREE.Color(0xffd7a8), C_IN1 = new THREE.Color(1.0, 0.10, 0.06), C_D0 = new THREE.Color(0x7dffb4), C_D1 = new THREE.Color(1.0, 0.25, 0.15);

  /* ---------------- over the picture: one small word, the broken glass, the black ---------------- */
  const hud = document.createElement('div');
  hud.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:45;font-family:'Segoe UI',system-ui,sans-serif;color:#c9ffe0;text-shadow:0 0 6px rgba(0,0,0,.9)";
  hud.innerHTML = '<div id="efCap" style="position:absolute;left:0;right:0;top:max(22px,env(safe-area-inset-top));text-align:center;font-size:clamp(14px,1.25vw,19px);letter-spacing:.3em;opacity:0;transition:opacity .5s"></div>'
    + '<canvas id="efCrack" style="position:absolute;inset:0;width:100%;height:100%;display:none"></canvas>'
    + '<div id="efBlack" style="position:absolute;inset:0;background:#000;opacity:1"></div>';
  document.body.appendChild(hud);
  const cap = hud.querySelector('#efCap'), crackEl = hud.querySelector('#efCrack'), black = hud.querySelector('#efBlack');
  cap.textContent = 'AUTOPILOT';
  function drawCrack() {
    const w = crackEl.width = innerWidth, h = crackEl.height = innerHeight, x = crackEl.getContext('2d'), r = mulberry32(99), cx = w * 0.5, cy = h * 0.46;
    x.fillStyle = 'rgba(255,240,225,.16)'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineCap = 'round'; x.shadowColor = 'rgba(255,200,170,.9)'; x.shadowBlur = 6;
    const ray = (px, py, an, len, wd, depth) => {
      x.lineWidth = wd; x.beginPath(); x.moveTo(px, py); let d = 0;
      while (d < len) { const st = 14 + r() * 40; an += (r() - 0.5) * 0.5; px += Math.cos(an) * st; py += Math.sin(an) * st; d += st; x.lineTo(px, py);
        if (depth < 2 && r() < 0.22) { x.stroke(); ray(px, py, an + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.7), len * (0.25 + r() * 0.3), wd * 0.6, depth + 1); x.lineWidth = wd; x.beginPath(); x.moveTo(px, py); } }
      x.stroke();
    };
    for (let k = 0; k < 17; k++) ray(cx, cy, k / 17 * Math.PI * 2 + (r() - 0.5) * 0.3, Math.max(w, h) * (0.35 + r() * 0.6), 1.2 + r() * 2.4, 0);
    x.lineWidth = 1.2; for (const rr of [0.05, 0.11, 0.19]) { x.beginPath(); for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI * 2, q = Math.min(w, h) * rr * (0.8 + r() * 0.4); x[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.stroke(); }
  }

  /* ---------------- the dashboard's three screens: pictures, no words ---------------- */
  function drawScreens(tb, redK, pitch, roll) {
    const G = redK > 0.5 ? '#ff5a3c' : '#5dff9e', D = redK > 0.5 ? '#2a0806' : '#06180e', bl = Math.floor(t * 4) % 2;
    // left: the horizon
    { const s = screens[0], x = s.c2; x.fillStyle = D; x.fillRect(0, 0, 256, 160); x.save(); x.translate(128, 80); x.rotate(-roll); x.translate(0, pitch * 110);
      x.strokeStyle = G; x.lineWidth = 3; x.beginPath(); x.moveTo(-200, 0); x.lineTo(200, 0); x.stroke(); x.lineWidth = 1.5;
      for (let k = -4; k <= 4; k++) if (k) { x.beginPath(); x.moveTo(-18 - (k % 2 ? 0 : 14), k * 26); x.lineTo(18 + (k % 2 ? 0 : 14), k * 26); x.stroke(); }
      x.restore(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(98, 80); x.lineTo(118, 80); x.lineTo(128, 90); x.lineTo(138, 80); x.lineTo(158, 80); x.stroke(); s.tx.needsUpdate = true; }
    // middle: the Earth and its ring, then (in the hall) the hall across, the pod, and what is coming down through the roof
    { const s = screens[1], x = s.c2; x.fillStyle = D; x.fillRect(0, 0, 256, 160);
      if (tb < 0) {
        const boom = t - T_IMP; x.strokeStyle = G; x.lineWidth = 2; x.beginPath(); x.arc(128, 80, 34, 0, 7); x.stroke();
        const segs = 28; for (let k = 0; k < segs; k++) { const a0 = k / segs * Math.PI * 2, age = boom - 2.2 - Math.min(k, segs - k) * 0.33; if (age > 0 && (k * 7 % 5) < 3) continue; const off = age > 0 ? age * 2.5 * ((k * 13 % 7) / 7 - 0.3) : 0;
          x.strokeStyle = age > 0 ? '#ff5a3c' : G; x.beginPath(); x.ellipse(128, 80, 58 + off, 50 + off, -0.3, a0 + 0.02, a0 + Math.PI * 2 / segs - 0.02); x.stroke(); }
        if (boom > 0) { x.fillStyle = bl ? '#ff5a3c' : '#ffd0a0'; x.beginPath(); x.arc(147, 62, 4 + Math.min(boom, 10) * 1.6, 0, 7); x.fill(); }
        else if (t > T_MIS) { const k = (t - T_MIS) / MIS_DUR; x.strokeStyle = '#ffd0a0'; x.lineWidth = 2; x.beginPath(); x.moveTo(250, 6); x.lineTo(lerp(250, 147, k), lerp(6, 62, k)); x.stroke(); }
      } else {
        const sx = (hx) => 128 - (hx - 250) * 0.022, sy = (hy) => 150 - hy * 0.022;
        x.strokeStyle = G; x.lineWidth = 2; x.beginPath(); x.moveTo(sx(XL), sy(TOPY * 0.55)); x.lineTo(sx(XL), sy(0)); x.lineTo(sx(XR), sy(0)); x.lineTo(sx(XR + SD[0] * SL * 0.55), sy(SD[1] * SL * 0.55)); x.stroke();
        podHall(tb, _a); x.fillStyle = '#fff'; x.fillRect(sx(_a.x) - 3, sy(_a.y) - 3, 6, 6);
        for (const S of shots) { const a = tb - S.t0; if (a < -1.2 || tb > S.tLand + 0.3 || a > 6) continue; _b.copy(S.E).addScaledVector(S.v, a); if (!bl && a < 0) continue; x.fillStyle = '#ffb060'; x.beginPath(); x.arc(sx(_b.x), sy(_b.y), 5, 0, 7); x.fill(); }
        if (tb > FINAL0) { const k = clamp((tb - FINAL0) / (B_LEN - FINAL0), 0, 1), d = 6000 * Math.pow(1 - k, 1.5) * 0.022; if (Math.floor(t * (4 + 14 * k)) % 2) { x.fillStyle = '#ff3020'; x.beginPath(); x.arc(sx(_a.x) - FIN_DIR.x * d, sy(_a.y) - FIN_DIR.y * d * 2.2, 6, 0, 7); x.fill(); x.strokeStyle = '#ff3020'; x.strokeRect(sx(_a.x) - 9, sy(_a.y) - 9, 18, 18); } }
      }
      s.tx.needsUpdate = true; }
    // right: bars, and a warning sign once there is something to warn of
    { const s = screens[2], x = s.c2; x.fillStyle = D; x.fillRect(0, 0, 256, 160); x.fillStyle = G;
      for (let k = 0; k < 6; k++) { const hgt = 20 + 90 * (0.5 + 0.5 * Math.sin(t * (0.7 + k * 0.23) + k * 1.7)) * (redK > 0.5 ? 0.4 + 0.6 * ((Math.floor(t * 9 + k * 3) % 5) / 4) : 1); x.fillRect(18 + k * 20, 140 - hgt, 12, hgt); }
      if (redK > 0.5 && bl) { x.strokeStyle = '#ff5a3c'; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); x.moveTo(196, 40); x.lineTo(236, 112); x.lineTo(156, 112); x.closePath(); x.stroke(); x.fillStyle = '#ff5a3c'; x.fillRect(193, 62, 6, 28); x.fillRect(193, 96, 6, 7); }
      s.tx.needsUpdate = true; }
  }

  /* ---------------- sound: all of it made here ---------------- */
  let AC = null, noiseBuf = null, humG = null, rumG = null;
  function audio() {
    if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; AC = new C();
      const n = AC.sampleRate * 2; noiseBuf = AC.createBuffer(1, n, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const o = AC.createOscillator(); o.frequency.value = 52; humG = AC.createGain(); humG.gain.value = 0.05; o.connect(humG); humG.connect(AC.destination); o.start();
      const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140; rumG = AC.createGain(); rumG.gain.value = 0; s.connect(f); f.connect(rumG); rumG.connect(AC.destination); s.start();
    } catch (e) { AC = null; }
  }
  const sndOn = () => AC && AC.state === 'running';
  function blip(f, len, g, type = 'sine') { if (!sndOn()) return; const t0 = AC.currentTime, o = AC.createOscillator(), gg = AC.createGain(); o.type = type; o.frequency.value = f; gg.gain.setValueAtTime(g, t0); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + len); o.connect(gg); gg.connect(AC.destination); o.start(t0); o.stop(t0 + len + 0.05); }
  function burst(len, f0, f1, g, type = 'lowpass') {
    if (!sndOn()) return; const t0 = AC.currentTime, s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = AC.createBiquadFilter(); f.type = type; f.Q.value = 0.8; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + len);
    const gg = AC.createGain(); gg.gain.setValueAtTime(0.0001, t0); gg.gain.exponentialRampToValueAtTime(g, t0 + Math.min(0.08, len * 0.3)); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + len); s.connect(f); f.connect(gg); gg.connect(AC.destination); s.start(t0); s.stop(t0 + len + 0.05);
  }
  const thud = (k) => { burst(1.4, 260, 40, 0.9 * k); blip(44, 1.2, 0.5 * k); };
  const wakeAudio = () => audio();
  addEventListener('pointerdown', wakeAudio); addEventListener('keydown', wakeAudio);
  audio();

  /* ---------------- looking about: the head turns a little with the mouse ---------------- */
  const look = { x: 0, y: 0, ex: 0, ey: 0 };
  const onMove = (e) => { if (document.pointerLockElement) { look.x = clamp(look.x + (e.movementX || 0) / 600, -1, 1); look.y = clamp(look.y + (e.movementY || 0) / 600, -1, 1); } else { look.x = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); look.y = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); } };
  addEventListener('mousemove', onMove);

  /* ---------------- post ---------------- */
  const pr0 = renderer.getPixelRatio();
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.round(innerWidth * pr0), Math.round(innerHeight * pr0), { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.55, 0.9); composer.addPass(bloom);   // (0.4, 0.55, 0.9: the Moon Station's)
  composer.addPass(new OutputPass());
  // the print. Out in space it is the Moon Station's own (js/moonstation.js `grade`: the cool cast, its corners, its grain, its fringes), so
  // the Earth, the ring and the regolith come out as they do there; in the hall (uHall 1) it is as this cutscene has always had it.
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFlash: { value: 0 }, uRed: { value: 0 }, uKick: { value: 0 }, uHall: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uFlash, uRed, uKick, uHall; varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 d = c * (0.0008 + r2 * 0.006) * (1.0 + uKick * 3.0);
      vec3 col = vec3(texture2D(tDiffuse, vUv - d).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + d).b);
      vec3 ms = (col * vec3(0.97, 1.0, 1.04) + vec3(0.006, 0.008, 0.012)) * (1.0 - smoothstep(0.10, 0.75, r2) * 0.55);
      col = mix(ms, col * (1.0 - r2 * 0.85), uHall);
      col = mix(col, col * vec3(1.10, 0.88, 0.84), uRed * 0.6);
      col += (hash(gl_FragCoord.xy + fract(uTime * 7.31) * vec2(613.0, 271.0)) - 0.5) * mix(0.045, 0.028, uHall);
      col = mix(col, vec3(1.0, 0.96, 0.90), clamp(uFlash, 0.0, 1.0));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
  });
  composer.addPass(grade);
  const onResize = () => { renderer.setPixelRatio(pickPR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', onResize);

  /* ---------------- every frame: the whole of it worked out from the time ---------------- */
  const podPos = new V3(), podQ = new Q4(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), podH = new V3(), finP = new V3();
  let inHall = false, shakeNow = 0, done = false, crackOn = false, scrT = 0, raf = 0, last = -1, ended = false;
  const once = (T) => prevT < T && t >= T;
  // how hard the pod is shaking at time tt: each knock dies away
  const T_RUM = T_IMP + 1.7;   // the blast is felt in the pod a little after it is seen
  const KNOCKS = [[T_MIS + 0.25, 0.25, 3], [T_IMP + 0.05, 0.12, 1.2], [T_RUM, 0.30, 0.5], [T_HIT, 1.5, 1.1]];
  for (const S of shots) { if (S.punch) KNOCKS.push([T_SWAP + S.t0 + 0.9, 0.35, 1.6]); if (S.tLand < 1e9) KNOCKS.push([T_SWAP + S.tLand + 1.0, 0.7, 1.3]); }
  KNOCKS.push([T_SWAP + SHOT2 + 0.7 + 4.9, 1.1, 1.4]);
  const shakeAt = (tt) => { let s = 0; for (const k of KNOCKS) if (tt >= k[0]) s += k[1] * Math.exp(-(tt - k[0]) * k[2]); return s; };

  function update(dt) {
    uTime.value += dt; grade.uniforms.uTime.value = uTime.value;
    const tb = t - T_SWAP, boom = t - T_IMP;
    /* ----- which world ----- */
    const hall = tb >= 0;
    if (hall !== inHall) { inHall = hall; sky.visible = !hall; plane.root.visible = hall; hallG.visible = hall; moonG.visible = !hall; if (hall) plane.enter(); else plane.exit(); camera.far = hall ? 3e5 : 2.6e6; camera.updateProjectionMatrix(); }
    /* ----- the pod: where, and which way it points ----- */
    let yaw = 0.025 * Math.sin(t * 0.17), pitch = lerp(-0.42, 0.07, smooth((t - 1.2) / 8.6)) + 0.012 * Math.sin(t * 0.31), roll = 0.03 * Math.sin(t * 0.23 + 1);
    if (t >= T_HIT) { const k = clamp((t - T_HIT) / 3.4, 0, 1), e = 1 - Math.pow(1 - k, 4); yaw += Math.PI * e; roll += 0.8 * (1 - k) * (1 - k) * Math.sin(k * 9); pitch -= 0.22 * Math.sin(k * Math.PI) * (1 - k); }
    if (hall) {
      podHall(tb, podH); podPos.copy(podH).sub(H0);
      pitch += -0.05 * smooth(tb / 4) + 0.52 * bump(tb, SHOT2 - 2.0, SHOT2 - 0.4, SHOT2 + 2.6, SHOT2 + 4.2) + 0.12 * bump(tb, SHOT3 - 1.5, SHOT3 - 0.3, SHOT3 + 1.2, SHOT3 + 2.6);
      yaw += 0.2 * bump(tb, SHOT1 - 1.8, SHOT1 - 0.3, SHOT1 + 1.2, SHOT1 + 3.2) + 0.3 * bump(tb, SHOT3 - 1.8, SHOT3 - 0.3, SHOT3 + 0.8, SHOT3 + 2.6);
      const k = smooth((tb - FINAL0 - 0.3) / 1.8);   // and it turns to face the last one
      yaw = lerp(yaw, Math.PI + Math.atan2(FIN_DIR.x, FIN_DIR.z), k); pitch = lerp(pitch, Math.asin(FIN_DIR.y), k); roll *= 1 - k;
    } else podPos.copy(POD_A);
    eul.set(pitch, yaw, roll); podQ.setFromEuler(eul);
    cock.position.copy(podPos); cock.quaternion.copy(podQ);
    // the head: a little way round with the mouse, and knocked about
    look.ex += (look.x - look.ex) * Math.min(1, dt * 5 + (HOLD ? 1 : 0)); look.ey += (look.y - look.ey) * Math.min(1, dt * 5 + (HOLD ? 1 : 0));
    shakeNow = shakeAt(t);
    const sh = shakeNow * 0.035, st = t * 41;
    eul.set(-look.ey * 0.3 + sh * Math.sin(st * 1.3 + 1), -look.ex * 0.5 + sh * Math.sin(st), sh * 0.7 * Math.sin(st * 0.8 + 2)); _q.setFromEuler(eul);
    camera.position.copy(podPos); camera.quaternion.copy(podQ).multiply(_q);
    /* ----- the first part's sky, and the Moon's ground under it ----- */
    earthC(t);
    if (!hall) {
      podMS(Math.min(t, T_SWAP), GU.uShift.value); moonG.position.copy(GU.uShift.value).negate(); GU.uCam.value.copy(camera.position).add(GU.uShift.value);
      GU.uCe.value.copy(SU.uC.value).addScaledVector(SU.uHit.value, 6371).normalize();
    }
    // the light of the blast: a white moment, then the fire's glow dying down; on the ground and in at the window
    const blastK = boom > 0 ? 3.2 * Math.exp(-boom * 2.6) + 0.55 * Math.exp(-boom / 3.5) * smooth(boom / 0.3) : 0;
    GU.uBlast.value = hall ? 0 : blastK * 0.5; blastL.intensity = hall ? 0 : blastK * 1.6; blastL.color.setRGB(1, lerp(0.86, 0.55, smooth(boom / 2)), lerp(0.70, 0.25, smooth(boom / 2)));
    SU.uBoom.value = boom > 0 ? boom : -1;
    SU.uRed.value = smooth((boom - 9) / 4);
    SU.uShock.value = t > T_WAVE ? 0.25 + Math.pow((t - T_WAVE) / (T_HIT - T_WAVE), 2.2) * 3.2 : 0;
    { const k = (t - T_MIS) / MIS_DUR;
      if (k > 0 && k < 1.04) { MIS_B.copy(SU.uC.value).addScaledVector(SU.uHit.value, 6371).normalize(); const e = 1 - Math.pow(1 - Math.min(k, 1), 2.6), e0 = 1 - Math.pow(1 - clamp(k - 0.17, 0, 1), 2.6);
        misDir(e, SU.uMisH.value); misDir(e0, SU.uMisT.value); SU.uMisW.value = lerp(0.02, 0.0013, Math.pow(e, 0.7)); SU.uMisI.value = k < 1 ? 1 : 0; } else SU.uMisI.value = 0; }
    /* ----- red: light, lamps, the picture ----- */
    const redK = hall ? 1 : Math.max(SU.uRed.value, smooth((t - T_HIT + 1.2) / 1.2));
    const alarm = boom > 0.4 ? 0.5 + 0.5 * Math.sin(t * (hall && tb > FINAL0 ? 16 : 7)) : 0;
    sunL.color.copy(C_SUN0).lerp(C_SUN1, redK); sunL.intensity = hall ? 0.5 : 2.2; fillL.color.copy(C_F0).lerp(C_F1, redK); fillL.intensity = hall ? 0.25 : 0.6;
    inL.color.copy(C_IN0).lerp(C_IN1, Math.max(redK, boom > 0.4 ? 1 : 0)); inL.intensity = boom > 0.4 ? 0.35 + 1.1 * alarm : 0.6;
    dashL.color.copy(C_D0).lerp(C_D1, redK);
    for (let k = 0; k < leds.length; k++) leds[k].material.color.setHex(boom > 0.4 ? ((Math.floor(t * 6) + k) % 3 === 0 ? 0xff3a22 : 0x331008) : ((Math.floor(t * 2) + k) % 4 === 0 ? 0x5dff9e : 0x224428));
    grade.uniforms.uRed.value = redK;
    // the flash of the hit, far off; the white of the wave reaching the pod (the view changes worlds inside it)
    const f1 = boom > 0 ? 0.8 * Math.exp(-boom * 2.4) : 0, f2 = bump(t, T_HIT - 0.12, T_HIT + 0.2, T_SWAP + 0.15, T_SWAP + 1.25);
    grade.uniforms.uFlash.value = Math.max(f1, f2); grade.uniforms.uKick.value = Math.min(1, shakeNow); grade.uniforms.uHall.value = hall ? 1 : 0;
    bloom.strength = (hall ? 0.55 : 0.4) + 0.5 * f1;
    /* ----- the pieces coming through the roof ----- */
    if (hall) {
      for (const S of shots) {
        const a = tb - S.t0, P = S.P;
        if (a > -1.6 && tb < S.tLand && a < 9) { _a.copy(S.E).addScaledVector(S.v, a); placePiece(P, _a, S.dir, a); P.tail.material.uniforms.uK.value = smooth((a + 0.25) / 0.5); P.body.material.uniforms.uHeat.value = 0.5 + 0.8 * smooth((a + 0.3) / 0.6); } else P.g.visible = false;
        S.hole.visible = S.punch && a > -0.03;
        if (S.hole.visible) S.rimM.color.setRGB(2.0, 0.55, 0.14).multiplyScalar(0.35 + 0.65 * Math.exp(-Math.max(a, 0) / 3) + 0.1 * Math.sin(t * 9 + S.t0));
        const fa = a + 0.05; S.flash.visible = S.punch && fa > 0 && fa < 1.3; if (S.flash.visible) { S.flash.scale.setScalar(S.size * (0.8 + 2.6 * fa)); S.flash.material.uniforms.uOp.value = Math.pow(1 - fa / 1.3, 2); }
        S.sparks.visible = S.punch && a > 0 && a < 4.5;
        if (S.sparks.visible) { const p = S.sp0, v = S.sv; for (let i = 0; i < p.length; i += 3) { const sl = 1 - 0.12 * a; p[i] = S.E.x + v[i] * a * sl; p[i + 1] = S.E.y + v[i + 1] * a * sl - 30 * a * a; p[i + 2] = S.E.z + v[i + 2] * a * sl; } S.sg.attributes.position.needsUpdate = true; S.sparkM.opacity = clamp(1.2 - a / 3.6, 0, 1); }
        if (S.lf) { const la = tb - S.tLand; S.lf.visible = la > 0 && la < 2.2; S.ring.visible = la > 0 && la < 4.5;
          if (S.lf.visible) { const lr = Math.min(S.size * (1 + 2.2 * la), podH.distanceTo(S.L) * 0.6);   // (never so big that the pod is inside it)
            S.lf.scale.set(lr, lr * 1.2, lr); S.lf.material.uniforms.uOp.value = Math.pow(1 - la / 2.2, 2); }
          if (S.ring.visible) { const rr = S.size * 0.8 + 900 * la * (1 - la * 0.07); S.ring.scale.set(rr, 1, rr); S.ring.material.opacity = Math.pow(1 - la / 4.5, 1.5); } }
      }
      // the last one: straight down the line to the pod, growing in the window
      if (tb > FINAL0) { const k = clamp((tb - FINAL0) / (B_LEN - FINAL0), 0, 1), d = 6000 * Math.pow(1 - k, 1.5) + 22; finP.copy(podH).addScaledVector(FIN_DIR, d); placePiece(fin, finP, _b.copy(FIN_DIR).negate(), tb - FINAL0, 5); fin.body.material.uniforms.uHeat.value = 1.2; } else fin.g.visible = false;
      plane.tick(HOLD ? 0 : dt, t);
    }
    /* ----- the dashboard, the word, the glass, the black ----- */
    scrT -= dt; if (scrT <= 0 || HOLD) { scrT = 0.09; drawScreens(hall ? tb : -1, redK, pitch, roll); }
    cap.style.opacity = (t > 1.5 && t < T_HIT - 0.3) || (hall && tb > 3.4 && tb < FINAL0) ? (hall ? String(0.55 + 0.45 * (Math.floor(t * 3) % 2)) : '1') : '0';
    cap.style.color = redK > 0.5 ? '#ffb4a0' : '#c9ffe0';
    const crashed = t >= T_CRASH, cr = crashed && t < T_CRASH + 0.16;
    if (cr !== crackOn) { crackOn = cr; if (cr) drawCrack(); crackEl.style.display = cr ? 'block' : 'none'; }
    black.style.opacity = String(t >= T_CRASH + 0.16 ? 1 : crashed || SHUT ? 0 : clamp(1 - (t - 0.2) / 2.2, 0, 1));
    if (SHUT) SHUT.set(1 - smooth((t - 0.5) / 1.6));
    /* ----- sound ----- */
    if (sndOn()) {
      const ct = AC.currentTime; humG.gain.setTargetAtTime(crashed ? 0 : 0.05, ct, 0.1);
      rumG.gain.setTargetAtTime(crashed ? 0 : Math.min(0.5, 0.02 + shakeNow * 0.5 + (hall ? 0.08 : 0)), ct, 0.08);
      if (once(T_MIS + 0.1)) burst(1.6, 2600, 240, 0.35, 'bandpass');
      if (once(T_IMP + 0.6)) blip(1320, 0.18, 0.05, 'square');
      if (once(T_RUM)) {   // the blast, late and deep: a long low roar dying away, and a note under it sinking
        burst(7.0, 150, 26, 0.85); burst(2.2, 420, 60, 0.3);
        const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(46, ct); o.frequency.exponentialRampToValueAtTime(23, ct + 6.5);
        g.gain.setValueAtTime(0.0001, ct); g.gain.exponentialRampToValueAtTime(0.5, ct + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, ct + 7.0); o.connect(g); g.connect(AC.destination); o.start(ct); o.stop(ct + 7.1);
      }
      if (once(T_HIT)) thud(1);
      for (const S of shots) { if (S.punch && once(T_SWAP + S.t0 + 0.9)) thud(0.45); if (S.tLand < 1e9 && once(T_SWAP + S.tLand + 1.0)) thud(0.8); }
      if (once(T_SWAP + SHOT2 + 0.7 + 4.8)) burst(0.9, 1800, 200, 0.5, 'bandpass');
      if (boom > 0.4 && !crashed && Math.floor(t * (hall && tb > FINAL0 ? 5 : 1.6)) !== Math.floor(prevT * (hall && tb > FINAL0 ? 5 : 1.6))) blip(redK > 0.5 ? 740 : 880, 0.12, 0.035, 'square');
      if (once(T_CRASH)) { burst(0.7, 5000, 300, 0.9, 'highpass'); thud(1.2); const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = 3100; g.gain.setValueAtTime(0.05, ct + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, ct + 3.4); o.connect(g); g.connect(AC.destination); o.start(ct + 0.2); o.stop(ct + 3.5); }
    }
  }

  function finish() {
    if (ended) return; ended = true;
    if (opts.onEnd) { stop(); opts.onEnd(); return; }
    cancelAnimationFrame(raf);   // (the black stays up over the page until the hall has taken its place)
    if (typeof window.scfGo === 'function') window.scfGo('hub.html#wake', { bg: '#000' }); else location.href = 'hub.html#wake';
  }
  function stop() {
    cancelAnimationFrame(raf); done = true; live = null;
    removeEventListener('resize', onResize); removeEventListener('mousemove', onMove); removeEventListener('pointerdown', wakeAudio); removeEventListener('keydown', wakeAudio);
    try { if (AC) AC.close(); } catch (e) {}
    try { plane.exit(); plane.dispose(); } catch (e) {}
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    composer.dispose(); renderer.dispose(); hud.remove(); if (ownCanvas) canvas.remove(); if (SHUT) SHUT.set(0);
  }
  function frame(now) {
    if (done) return; raf = requestAnimationFrame(frame);
    if (last < 0) last = now; const dt = clamp((now - last) / 1000, 0, 1 / 20); last = now;
    const waiting = window.SCF_LOADING && window.SCF_LOADING.active;
    prevT = t; if (!HOLD && !waiting) t += dt;
    update(HOLD ? 1 / 60 : dt);
    composer.render();
    if (t >= T_END && !HOLD) finish();
  }
  // every shader built before the first picture: both worlds drawn once behind the loading screen
  try { podMS(0, GU.uShift.value); moonG.position.copy(GU.uShift.value).negate(); plane.root.visible = true; hallG.visible = true; for (const S of shots) { S.P.g.visible = true; } fin.g.visible = true; renderer.compile(scene, camera); } catch (e) { console.warn('earthfall: warm-up', e); }
  plane.root.visible = false; hallG.visible = false;
  raf = requestAnimationFrame(frame);
  live = { stop, get t() { return t; }, set t(v) { t = +v || 0; prevT = t - 1e-3; }, T: { T_MIS, T_IMP, T_WAVE, T_HIT, T_SWAP, T_CRASH, T_END }, _debug: { scene, camera, plane, shots, SU, GU, moonG, renderer } };
  return live;
}

if (typeof window !== 'undefined') {
  window.SCF_EARTHFALL = { play: playEarthfall };
  // the page of its own (earthfall.html): plays at once; #t=40 starts there, &hold stays there
  if (document.documentElement.dataset.level === 'earthfall') {
    const h = location.hash || '', m = /[#&]t=([\d.]+)/.exec(h);
    playEarthfall({ canvas: document.getElementById('c'), startAt: m ? parseFloat(m[1]) : 0, hold: /[#&]hold\b/.test(h), shutter: /[#&]relay\b/.test(h) });   // (#relay: come from RELAY 0417's pod)
  }
}
