// The final boss's arena (js/finalboss.js builds it: buildArena). A round steel deck, 48 m across, standing high up among the megastructures:
// all round it black towers and slanted blocks, kilometres of them, covered in thin slits of light, sunk in a blue haze, and in one direction
// a pale gap where some far light gets through. Round the deck's edge stand pylons hung with screens (code, vitals, warnings, static) and
// cables, cables everywhere: slung between the pylons, run across the floor, and the heavy ones that hang the boss from the dark overhead.
'use strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// log depth: the planes are kilometres across, so the renderer may use a logarithmic depth buffer; these shaders then write it too
export function ld(m) {
  m.vertexShader = '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + m.vertexShader.replace(/}\s*$/, '\n#include <logdepthbuf_vertex>\n}');
  m.fragmentShader = '#include <logdepthbuf_pars_fragment>\n' + m.fragmentShader.replace(/}\s*$/, '\n#include <logdepthbuf_fragment>\n}');
  return m;
}
const SM = (o) => ld(new THREE.ShaderMaterial(o));

export const ARENA = { R: 24, RAIL: 24.6, PILLAR: 3.4, SUN: new V3(-0.25, 0.1, -1).normalize() };

// the haze colour looking in a direction (the sky, and what the far towers fade into)
const SKY_GLSL = `
uniform vec3 uSun;
vec3 skyCol(vec3 d){
  float h = d.y;
  vec3 col = mix(vec3(0.012, 0.016, 0.026), vec3(0.030, 0.042, 0.066), smoothstep(-0.25, 0.6, h));
  float s = max(dot(d, uSun), 0.0);
  col += vec3(0.20, 0.27, 0.38) * pow(s, 5.0) * 0.8 + vec3(0.55, 0.65, 0.8) * pow(s, 60.0) * 0.9;
  col += vec3(0.035, 0.045, 0.07) * smoothstep(0.05, -0.5, h);   // the glow of the city below
  return col;
}`;

export function makeEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#2a3550'); gr.addColorStop(0.45, '#0e1420'); gr.addColorStop(0.55, '#0a0d14'); gr.addColorStop(1, '#1c1210');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  es.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  const tex = pm.fromScene(es, 0.02).texture; pm.dispose(); return tex;
}

export function buildArena(scene, env) {
  const R1 = mulberry32(2077), rr = (a, b) => a + R1() * (b - a);
  const root = new THREE.Group(); scene.add(root);
  const U = { uTime: { value: 0 }, uSun: { value: ARENA.SUN } };

  /* ---------- the sky ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), SM({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SKY_GLSL + 'varying vec3 vD; void main(){ gl_FragColor = vec4(skyCol(normalize(vD)), 1.0); }',
  }));
  sky.renderOrder = -10; root.add(sky);

  /* ---------- the megastructures ---------- */
  // boxes and square slanted blocks, instanced; their windows are thin horizontal slits (lit at random, in patches), worked out in the shader
  const cityMat = SM({
    uniforms: U, fog: false,
    vertexShader: `attribute vec2 aInfo; varying vec3 vW, vN; varying vec2 vI;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vI = aInfo;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY_GLSL + `uniform float uTime; varying vec3 vW, vN; varying vec2 vI;
      float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec3 n = normalize(vN); vec2 uv; float side = 1.0;
        if (abs(n.y) > 0.75) { uv = vW.xz; side = 0.0; } else { vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n)); uv = vec2(dot(vW, t), vW.y); }
        float sc = vI.y;
        vec3 col = vec3(0.016, 0.019, 0.027) * (0.6 + 0.8 * h2(floor(uv / vec2(18.0, 40.0) / sc) + vI.x));
        vec2 cell = uv / (vec2(2.2, 1.3) * sc); vec2 id = floor(cell), f = fract(cell);
        float pch = step(0.3, h2(floor(uv / (vec2(26.0, 14.0) * sc)) + vI.x * 7.0));
        float on = step(0.62, h2(id + vI.x * 13.1)) * pch;
        float slit = step(0.08, f.x) * step(f.x, 0.92) * step(0.40, f.y) * step(f.y, 0.62);
        float px = max(fwidth(cell.x), fwidth(cell.y));
        float lit = mix(on * slit, 0.38 * 0.84 * 0.22 * 0.7, smoothstep(0.35, 0.9, px));
        float warm = step(0.94, h2(id * 1.7 + 2.0));
        vec3 wc = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.78, 0.5), warm) * (0.5 + 0.9 * h2(id + 3.1));
        col += wc * lit * side * 1.6;
        col += vec3(0.04, 0.055, 0.08) * max(dot(n, uSun), 0.0);
        // red aircraft-warning lamps on the tops
        vec3 d = vW - cameraPosition; float l = length(d); vec3 dir = d / l;
        float fog = 1.0 - exp(-l * 0.0021 - max(0.0, -vW.y - 200.0) * 0.002);
        col = mix(col, skyCol(dir), clamp(fog, 0.0, 0.97));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const boxG = new THREE.BoxGeometry(1, 1, 1); boxG.translate(0, 0.5, 0);
  const frG = new THREE.CylinderGeometry(0.18 * Math.SQRT2 / 2 * 2, Math.SQRT2 / 2, 1, 4, 1); frG.rotateY(Math.PI / 4); frG.translate(0, 0.5, 0);
  const slabs = [], pyrs = [];
  for (let i = 0; i < 300; i++) {
    const a = R1() * TAU, d = 90 + Math.pow(R1(), 0.8) * 1100;
    const toward = Math.cos(a - Math.atan2(ARENA.SUN.z, ARENA.SUN.x));
    let top = rr(-80, 260) + (R1() < 0.15 ? rr(150, 420) : 0); if (toward > 0.985 && d > 300) top = Math.min(top, -40);   // keep the gap open
    if (d < 160) top = Math.min(top, rr(-60, -14));   // the near ones: below the deck, so you look down onto them
    const w = rr(28, 120) * (0.6 + d / 900), dd = rr(28, 120) * (0.6 + d / 900), base = -700, h = top - base;
    const pyr = R1() < 0.22;
    const m = new THREE.Matrix4().compose(new V3(Math.cos(a) * d, base, Math.sin(a) * d), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), R1() * TAU),
      pyr ? new V3(w * 2.4, h * 0.8, w * 2.4) : new V3(w, h, dd));
    (pyr ? pyrs : slabs).push([m, R1() * 100, 1.2 + d / 260]);
  }
  for (const [geo, list] of [[boxG, slabs], [frG, pyrs]]) {
    const g = geo.clone(), info = new Float32Array(list.length * 2);
    const im = new THREE.InstancedMesh(g, cityMat, list.length);
    list.forEach(([m, s, sc], i) => { im.setMatrixAt(i, m); info[i * 2] = s; info[i * 2 + 1] = sc; });
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2)); im.frustumCulled = false; root.add(im);
  }
  // things flying far off between the towers: specks of light drifting along
  {
    const n = 420, pos = new Float32Array(n * 3), sp = new Float32Array(n), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = R1() * TAU, d = rr(120, 900); pos.set([Math.cos(a) * d, rr(-150, 260), Math.sin(a) * d], i * 3); sp[i] = rr(-30, 30); const red = R1() < 0.2; col.set(red ? [1.6, 0.25, 0.15] : [1.2, 1.35, 1.6], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(sp, 1)); g.setAttribute('aC', new THREE.BufferAttribute(col, 3));
    const m = SM({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; attribute float aS; attribute vec3 aC; varying vec3 vC; void main(){ vec3 p = position; p.x = mod(p.x + uTime * aS + 1000.0, 2000.0) - 1000.0;
        vC = aC * (0.55 + 0.45 * step(0.5, fract(uTime * 0.7 + aS))); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(1400.0 / -mv.z, 1.5, 5.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying vec3 vC; void main(){ float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * a, 1.0); }' });
    const p = new THREE.Points(g, m); p.frustumCulled = false; root.add(p);
  }
  // motes in the air round the deck
  {
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = R1() * TAU, d = Math.sqrt(R1()) * 34; pos.set([Math.cos(a) * d, rr(0, 22), Math.sin(a) * d], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = SM({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; void main(){ vec3 p = position; float k = position.x * 0.37 + position.z * 0.21; p += vec3(sin(uTime * 0.13 + k), mod(uTime * 0.25 + k * 3.0, 22.0) - position.y * 0.0, cos(uTime * 0.11 + k)) ; p.y = mod(p.y, 22.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(60.0 / -mv.z, 1.0, 4.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vec3(0.35, 0.45, 0.6) * a * 0.5, 1.0); }' });
    const p = new THREE.Points(g, m); p.frustumCulled = false; root.add(p);
  }

  /* ---------- materials for the near things ---------- */
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: 0.85, roughness: 0.42, envMap: env, envMapIntensity: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x101216, metalness: 0.7, roughness: 0.55, envMap: env, envMapIntensity: 0.4 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x07080a, metalness: 0.1, roughness: 0.55, envMap: env, envMapIntensity: 0.5 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.7, 1.0) });
  const redGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.3, 0.2) });

  /* ---------- the deck ---------- */
  {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.fillStyle = '#26282d'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R1() < 0.5 ? '0,0,0' : '90,95,105'},${R1() * 0.08})`; g.fillRect(R1() * S, R1() * S, R1() * 30, R1() * 30); }
    const P = 64; g.strokeStyle = '#0d0e10'; g.lineWidth = 3;
    for (let x = 0; x <= S; x += P) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(S, x); g.stroke(); }
    g.fillStyle = '#4a4d55'; for (let x = 0; x < S; x += P) for (let y = 0; y < S; y += P) for (const [a, b] of [[6, 6], [P - 6, 6], [6, P - 6], [P - 6, P - 6]]) { g.beginPath(); g.arc(x + a, y + b, 2, 0, TAU); g.fill(); }
    // grating panels here and there
    for (let k = 0; k < 40; k++) { const x = Math.floor(R1() * 16) * P, y = Math.floor(R1() * 16) * P; g.fillStyle = '#141518'; g.fillRect(x + 8, y + 8, P - 16, P - 16); g.strokeStyle = '#33363c'; g.lineWidth = 2; for (let i = x + 12; i < x + P - 8; i += 6) { g.beginPath(); g.moveTo(i, y + 10); g.lineTo(i, y + P - 10); g.stroke(); } }
    // the scorched, stained middle where the thing grew out of the floor
    const rg = g.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, 300); rg.addColorStop(0, 'rgba(40,6,4,0.9)'); rg.addColorStop(1, 'rgba(20,4,3,0)'); g.fillStyle = rg; g.fillRect(0, 0, S, S);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    // light in the seams: a ring of cyan lines, and the hazard ring by the rail
    const e = document.createElement('canvas'); e.width = e.height = S; const eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
    eg.strokeStyle = '#3ad8ff'; eg.lineWidth = 3; for (const r of [S * 0.49, S * 0.47]) { eg.beginPath(); eg.arc(S / 2, S / 2, r, 0, TAU); eg.stroke(); }
    eg.lineWidth = 2; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; eg.beginPath(); eg.moveTo(S / 2 + Math.cos(a) * S * 0.2, S / 2 + Math.sin(a) * S * 0.2); eg.lineTo(S / 2 + Math.cos(a) * S * 0.46, S / 2 + Math.sin(a) * S * 0.46); eg.globalAlpha = 0.25; eg.stroke(); eg.globalAlpha = 1; }
    const em = new THREE.CanvasTexture(e); em.colorSpace = THREE.SRGBColorSpace;
    const deckMat = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: new THREE.Color(0.1, 0.4, 0.6), metalness: 0.75, roughness: 0.5, envMap: env, envMapIntensity: 0.5 });
    const top = new THREE.Mesh(new THREE.CircleGeometry(ARENA.RAIL + 0.9, 128), deckMat); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; root.add(top);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(ARENA.RAIL + 0.9, ARENA.RAIL - 2, 3.5, 128, 1, true), dark); rim.position.y = -1.75; root.add(rim);
    // the underside: girders going down into the dark
    const parts = [];
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; const g2 = new THREE.BoxGeometry(0.8, 60, 0.8); g2.translate(0, -32, 0); g2.rotateZ(0.12); g2.rotateY(-a); g2.translate(Math.cos(a) * 18, 0, Math.sin(a) * 18); parts.push(g2); }
    root.add(new THREE.Mesh(mergeGeometries(parts), dark));
  }
  // the rail: a top tube and posts
  {
    const parts = [], R = ARENA.RAIL;
    { const g = new THREE.TorusGeometry(R, 0.05, 6, 160); g.rotateX(Math.PI / 2); g.translate(0, 1.05, 0); parts.push(g); }
    { const g = new THREE.TorusGeometry(R, 0.035, 6, 160); g.rotateX(Math.PI / 2); g.translate(0, 0.55, 0); parts.push(g); }
    for (let k = 0; k < 96; k++) { const a = k / 96 * TAU, g = new THREE.CylinderGeometry(0.035, 0.04, 1.05, 6); g.translate(Math.cos(a) * R, 0.525, Math.sin(a) * R); parts.push(g); }
    root.add(new THREE.Mesh(mergeGeometries(parts), steel));
    const lamps = []; for (let k = 0; k < 48; k++) { const a = k / 48 * TAU, g = new THREE.BoxGeometry(0.12, 0.04, 0.12); g.translate(Math.cos(a) * (R + 0.4), 0.02, Math.sin(a) * (R + 0.4)); lamps.push(g); }
    root.add(new THREE.Mesh(mergeGeometries(lamps), cyanGlow));
  }

  /* ---------- cables ---------- */
  const cableGeos = { rubber: [], steel: [], cyan: [], red: [] };
  function sag(a, b, s, n = 14) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= s * 4 * t * (1 - t); pts.push(p); } return new THREE.CatmullRomCurve3(pts); }
  function cable(curve, r, kind, seg) { cableGeos[kind].push(new THREE.TubeGeometry(curve, seg || 40, r, 6, false)); }

  /* ---------- the pylons and their screens ---------- */
  const screens = [];
  const PYL = 10, PR = ARENA.RAIL + 2.2, tops = [];
  for (let i = 0; i < PYL; i++) {
    const a = (i + 0.5) / PYL * TAU, x = Math.cos(a) * PR, z = Math.sin(a) * PR, h = rr(13, 18);
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -a - Math.PI / 2; root.add(g);   // its front (+z) faces the middle
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, h + 70, 1.4), dark); body.position.y = (h - 70) / 2; g.add(body);
    for (const sx of [-0.72, 0.72]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.06), cyanGlow); s.position.set(sx, h / 2, 0.7); g.add(s); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), redGlow); lamp.position.y = h + 0.3; g.add(lamp);
    tops.push(new V3(x, h - 0.4, z));
    // two or three screens on arms, tilted down at the deck
    const n = 2 + (R1() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const w = rr(2.2, 4.2), hh = w * rr(0.55, 0.65), y = 2.6 + k * (h - 4) / n + rr(0, 1.2);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.2), steel); arm.position.set(0, y, 1.1); g.add(arm);
      const scr = new THREE.Group(); scr.position.set(rr(-0.6, 0.6), y, 1.75); scr.rotation.set(-0.12 - k * 0.04, rr(-0.25, 0.25), rr(-0.04, 0.04)); g.add(scr);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, hh + 0.18, 0.22), dark); frame.position.z = -0.12; scr.add(frame);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), mat); scr.add(face);
      screens.push({ mat, ch: Math.floor(R1() * 5), fl: R1() * 10, broken: R1() < 0.12 });
    }
    // a bundle of cables down its front, into the deck
    for (let k = 0; k < 4; k++) { const off = new V3(rr(-0.5, 0.5), 0, 0.8).applyAxisAngle(new V3(0, 1, 0), g.rotation.y); const top = new V3(x, h - 1, z).add(off), bot = new V3(x * 0.93, 0.06, z * 0.93).add(off);
      cable(new THREE.CatmullRomCurve3([top, top.clone().lerp(bot, 0.5).add(new V3(0, 0, 0)).multiplyScalar(1.0), bot.clone().add(new V3(0, 0.0, 0)), bot.clone().multiplyScalar(0.94)]), rr(0.05, 0.1), k === 0 ? 'red' : 'rubber', 24); }
  }
  // slung between the pylons: three or four each, sagging
  for (let i = 0; i < PYL; i++) { const a = tops[i], b = tops[(i + 1) % PYL]; for (let k = 0; k < 4; k++) cable(sag(a.clone().add(new V3(0, -k * 0.5, 0)), b.clone().add(new V3(0, -k * 0.6, 0)), rr(2, 6)), rr(0.04, 0.09), k === 3 ? 'cyan' : 'rubber'); }
  // from the pylons up to the dark thing overhead (the hub the boss hangs from), long and heavy
  const HUB = new V3(0, 34, 0);
  for (let i = 0; i < PYL; i++) for (let k = 0; k < 2; k++) { const a = tops[i].clone(), b = HUB.clone().add(new V3(rr(-4, 4), rr(-1, 1), rr(-4, 4))); cable(sag(a, b, rr(6, 10), 18), rr(0.08, 0.16), k ? 'steel' : 'rubber', 50); }
  // across the floor: from the middle out to the edge, lying in loose curves
  for (let k = 0; k < 26; k++) {
    const a = R1() * TAU, r0 = rr(3.6, 5), r1 = rr(14, 25), pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, r = r0 + (r1 - r0) * t, aa = a + Math.sin(t * 5 + k) * 0.12; pts.push(new V3(Math.cos(aa) * r, 0.06 + (i === 0 ? 0.6 : 0), Math.sin(aa) * r)); }
    cable(new THREE.CatmullRomCurve3(pts), rr(0.05, 0.13), R1() < 0.25 ? 'red' : 'rubber', 40);
  }
  // hanging down from overhead, ending in the air over the deck, swinging (static here; the hub is too far up to see them move)
  for (let k = 0; k < 18; k++) { const a = R1() * TAU, r = rr(8, 23), top = new V3(Math.cos(a) * r * 0.6, 40, Math.sin(a) * r * 0.6), end = new V3(Math.cos(a) * r, rr(5, 14), Math.sin(a) * r);
    cable(new THREE.CatmullRomCurve3([top, top.clone().lerp(end, 0.5).add(new V3(0, -2, 0)), end]), rr(0.03, 0.08), R1() < 0.08 ? 'cyan' : 'rubber', 30); }
  const cyanCable = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.3, 0.45) }), redCable = new THREE.MeshStandardMaterial({ color: 0x3a0a08, emissive: 0x5a0805, roughness: 0.5, metalness: 0.2 });
  for (const [k, m] of [['rubber', rubber], ['steel', steel], ['cyan', cyanCable], ['red', redCable]]) if (cableGeos[k].length) root.add(new THREE.Mesh(mergeGeometries(cableGeos[k]), m));
  // the hub overhead: a black ring of girders in the haze
  {
    const parts = [];
    { const g = new THREE.TorusGeometry(9, 1.4, 8, 40); g.rotateX(Math.PI / 2); g.translate(0, 36, 0); parts.push(g); }
    { const g = new THREE.CylinderGeometry(5, 7, 8, 16); g.translate(0, 40, 0); parts.push(g); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, g = new THREE.BoxGeometry(1.2, 1.2, 60); g.translate(0, 0, 30); g.rotateY(-a); g.translate(0, 38 + (k % 2) * 3, 0); parts.push(g); }
    root.add(new THREE.Mesh(mergeGeometries(parts), dark));
  }

  /* ---------- the screens' pictures: five channels, drawn into canvases, shared ---------- */
  const CH = [];
  const W = 256, H = 160;
  for (let i = 0; i < 5; i++) { const c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; CH.push({ c, g: c.getContext('2d'), t, lines: [], ecg: [] }); }
  const HEX = '0123456789ABCDEF', WORDS = ['同化', '嫁接', '母体', 'SYNC', 'GRAFT', '核心', 'ERR', '血肉', 'NULL', '回收', '>>>', '覆写'];
  const tex = () => { let s = ''; for (let i = 0; i < 4; i++) s += HEX[Math.floor(Math.random() * 16)]; return s; };
  let sync = 61.3;
  function drawCh(k, t, stage) {
    const C = CH[k], g = C.g;
    if (k === 0) {   // code scrolling: cyan
      g.fillStyle = '#020a0e'; g.fillRect(0, 0, W, H); if (Math.random() < 0.6) C.lines.push((Math.random() < 0.2 ? WORDS[Math.floor(Math.random() * WORDS.length)] + ' ' : '') + tex() + ' ' + tex() + ' ' + tex() + ' ' + tex()); if (C.lines.length > 12) C.lines.shift();
      g.font = '12px monospace'; C.lines.forEach((l, i) => { g.fillStyle = i === C.lines.length - 1 ? '#bff' : '#2ab8d0'; g.fillText(l, 8, 16 + i * 12); });
    } else if (k === 1) {   // vitals: a heartbeat in red, the sync rising
      g.fillStyle = '#0c0202'; g.fillRect(0, 0, W, H); const ph = (t * (1.1 + stage * 0.5)) % 1; C.ecg.push(ph < 0.06 ? -40 : ph < 0.1 ? 30 : ph < 0.14 ? -10 : (Math.random() - 0.5) * 3); if (C.ecg.length > 64) C.ecg.shift();
      g.strokeStyle = '#ff3a2a'; g.lineWidth = 2; g.beginPath(); C.ecg.forEach((v, i) => { const x = i * 4, y = 70 + v; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      sync = Math.min(99.9, sync + 0.01 + stage * 0.03); g.fillStyle = '#ff6a50'; g.font = 'bold 18px monospace'; g.fillText('母体同步率 ' + sync.toFixed(1) + '%', 10, 134); g.font = '11px monospace'; g.fillText('MOTHER // GRAFT SYNC', 10, 150);
    } else if (k === 2) {   // warning: amber, flashing
      const on = Math.floor(t * 2.5) % 2 === 0; g.fillStyle = on ? '#3a2200' : '#120a00'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffb020'; for (let x = -40; x < W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, 0); g.lineTo(x + 14 - 20, 22); g.lineTo(x - 20, 22); g.fill(); g.beginPath(); g.moveTo(x, H - 22); g.lineTo(x + 14, H - 22); g.lineTo(x - 6, H); g.lineTo(x - 20, H); g.fill(); }
      g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillStyle = on ? '#ffd060' : '#a86a10'; g.fillText('警 告', W / 2, 78); g.font = 'bold 15px monospace'; g.fillText('同化进行中 / ASSIMILATING', W / 2, 108); g.textAlign = 'left';
    } else if (k === 3) {   // an eye: rings and ticks turning, blue
      g.fillStyle = '#01040c'; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.strokeStyle = '#4a9cff'; g.lineWidth = 2;
      for (let r = 20; r < 80; r += 18) { g.beginPath(); g.arc(0, 0, r, t * (r % 36 ? 1 : -1) * 0.8, t * 0.8 + 4.5); g.stroke(); }
      for (let i = 0; i < 24; i++) { g.rotate(TAU / 24); g.fillStyle = i % 6 ? '#1a4a90' : '#9cd0ff'; g.fillRect(64, -1, 10, 2); }
      g.fillStyle = stage ? '#ff3020' : '#8ac8ff'; g.beginPath(); g.ellipse(0, 0, 9, 22 + Math.sin(t * 3) * 3, 0, 0, TAU); g.fill(); g.restore();
    } else {   // static, with bars of something showing through
      const id = g.createImageData(W / 4, H / 4); for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 120; id.data[i] = v * 0.8; id.data[i + 1] = v * 0.9; id.data[i + 2] = v; id.data[i + 3] = 255; }
      g.putImageData(id, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(g.canvas, 0, 0, W / 4, H / 4, 0, 0, W, H);
      if (Math.random() < 0.3) { g.fillStyle = 'rgba(255,40,30,0.7)'; g.fillRect(0, Math.random() * H, W, 6 + Math.random() * 14); g.fillStyle = '#fff'; g.font = 'bold 22px monospace'; g.fillText('NO SIGNAL', 60, 90); }
    }
    C.t.needsUpdate = true;
  }
  for (const s of screens) s.mat.map = CH[s.ch].t;
  for (let k = 0; k < 5; k++) drawCh(k, 0, 0);
  let chT = 0, chK = 0;

  // lights: a cold light from the bright gap, a weak cold fill; the boss's own red comes from js/finalboss.js
  const hemi = new THREE.HemisphereLight(0x2a3850, 0x0a0606, 0.4); root.add(hemi);
  const moon = new THREE.DirectionalLight(0x9fb8e0, 0.8); moon.position.copy(ARENA.SUN).multiplyScalar(50).setY(30); root.add(moon);
  const fill = new THREE.DirectionalLight(0x40ccff, 0.25); fill.position.set(20, 10, 20); root.add(fill);

  return {
    root, U, screens,
    tick(dt, t, stage) {
      U.uTime.value = t;
      chT += dt; if (chT > 0.07) { chT = 0; chK = (chK + 1) % 5; drawCh(chK, t, stage); }
      for (const s of screens) { const f = s.broken ? (Math.sin(t * 37 + s.fl) > 0.2 ? 1 : 0.1) : 0.9 + 0.1 * Math.sin(t * 13 + s.fl); const k = 1.1 * f * (stage ? 1.15 : 1); s.mat.color.setRGB(k * (stage && s.ch !== 0 ? 1.4 : 1), k, k); }
    },
  };
}
