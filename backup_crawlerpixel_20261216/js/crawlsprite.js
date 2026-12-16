// The sleepers of The Deep, drawn: a pale crawling thing on all fours, tubes on its back, twelve drawings of it (img/crawler/), played one
// after another as it comes. Each is a flat picture that always turns to face you, yet it has a body: a stack of cards behind the drawing,
// darker the deeper they go, spread along its sides, so from in front or behind it shows a width, and from the side a dark rim; and the
// drawing is lit by the deep's own lamps, through a relief worked out from its outline (img/crawler/crawler_nrm.png).
// js/towerdeep.js puts one on every sleeper (huskRig with the skin parts), the hall's and the levels' runners and brutes alike; the
// rig under it still moves (and nothing of it is drawn). ?oldhusk: the old bodies.
'use strict';
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const COLS = 4, ROWS = 3, NF = COLS * ROWS;
const CW = 352, CH = 256, BASE = 6;   // a cell of the atlas in pixels; its ground line, up from the bottom
const PX = 0.0062;                    // metres to a pixel: the thing is some two metres long
const SW = CW * PX, SH = CH * PX, G0 = BASE / CH;
const LAYERS = 12, THICK = 0.022;     // the drawing, a dark rim, then ten cards behind, close enough to read as one body
// each drawing: its head (x from the middle of the cell, y up from the ground line) and the middle of its body, in pixels; every head
// was turned to the right when the atlas was cut
const META = [[40, 173, -0.2, 114.0], [32, 143, -11.9, 94.5], [52, 98, -4.7, 72.4], [56, 132, 0.0, 88.3], [51, 130, -0.4, 100.6], [62, 94, -0.1, 69.2],
  [59, 128, -0.4, 81.8], [57, 108, 0.3, 72.3], [62, 99, 0.1, 74.4], [48, 109, -9.7, 79.9], [63, 92, 0.5, 69.4], [68, 99, 0.3, 74.7]];
const REAR = 4, SLASH = 9;            // reared up, arm raised: the strike

export function initCrawlerSprites(deepMat, DU, base) {
  base = base || 'img/crawler/';
  const tl = new THREE.TextureLoader();
  const map = tl.load(base + 'crawler_atlas.png'); map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4;
  const nrm = tl.load(base + 'crawler_nrm.png'); nrm.colorSpace = THREE.NoColorSpace;

  // one quad per layer; position.xy the corner (0..1), aLayer which card
  const geo = (() => {
    const P = [], L = [], I = [];
    for (let l = 0; l < LAYERS; l++) { const o = l * 4; P.push(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0); L.push(l, l, l, l); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aLayer', new THREE.Float32BufferAttribute(L, 1)); g.setIndex(I);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
  })();

  // the deep's lighting, its fog and its lamps, taken from its own shader: its main() renamed, ours after it
  const frag = deepMat.fragmentShader.replace('void main(){', 'void deepMain(){') + `
    uniform sampler2D uMap, uNrm; uniform float uFlip, uHurt, uDark, uAlb;
    varying vec2 vUv; varying float vLayer; varying vec3 vR, vU, vF;
    void main(){
      vec4 tc = texture2D(uMap, vUv), tn = texture2D(uNrm, vUv);
      float li = floor(vLayer + 0.5);
      float a = li == 1.0 ? tn.a : tc.a;
      if (a < 0.5) discard;
      vec3 q = tn.xyz * 2.0 - 1.0; q.x *= uFlip;
      vec3 n = normalize(vR * q.x + vU * q.y + vF * max(q.z, 0.2));
      vec3 alb = pow(tc.rgb, vec3(2.2)) * uAlb; float shine = 0.9;
      if (li == 1.0) { alb = vec3(0.012, 0.007, 0.007); shine = 0.2; }
      else if (li > 1.5) { float d = (li - 2.0) / ${(LAYERS - 3).toFixed(1)}; alb = vec3(0.30, 0.22, 0.20) * uAlb * mix(0.75, 0.4, d) * (0.85 + 0.15 * q.y); n = normalize(mix(n, vF, 0.4)); shine = 0.4; }
      if (uZone > 0.5) alb *= uTint;
      vec3 col = lightAt(vW, n, alb, shine);
      col += vec3(1.2, 0.08, 0.04) * uHurt * (li < 1.5 ? 1.0 : 0.4);
      gl_FragColor = vec4(haze(col * uDark, vW, 1.0), 1.0);
    }`;
  const vert = `
    attribute float aLayer;
    uniform vec3 uFoot, uSide; uniform vec4 uBody; uniform float uFrame, uFlip, uSc, uSquash, uRoll;
    varying vec3 vW, vN, vL, vIC; varying float vK;
    varying vec2 vUv; varying float vLayer; varying vec3 vR, vU, vF;
    void main(){
      vec3 toC = cameraPosition - uFoot; vec3 hz = normalize(vec3(toC.x, 0.0, toC.z) + vec3(1e-5, 0.0, 0.0));
      vec3 F = normalize(mix(hz, normalize(toC), 0.45));
      vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), F)), U = cross(F, R);
      float li = aLayer, deep = max(li - 1.0, 0.0);
      vec2 c = (position.xy - vec2(0.5, ${G0.toFixed(5)})) * vec2(${SW.toFixed(4)}, ${SH.toFixed(4)});
      vec2 cen = uBody.xy;                                    // (the cards behind shrink toward the middle of the body: rounder)
      c = cen + (c - cen) * (1.0 - 0.018 * deep);
      c.x *= uFlip; c.y *= uSquash;
      float cr = cos(uRoll), sr = sin(uRoll); c = vec2(c.x * cr - c.y * sr, c.x * sr + c.y * cr);
      c *= uSc;
      vec3 w = uFoot + R * c.x + U * c.y + uSide * (deep * ${THICK.toFixed(3)} * uSc) - F * (li * 0.004);
      float col = mod(uFrame, ${COLS.toFixed(1)}), row = floor(uFrame / ${COLS.toFixed(1)});
      vUv = vec2((col + position.x) / ${COLS.toFixed(1)}, 1.0 - (row + 1.0 - position.y) / ${ROWS.toFixed(1)});
      vUv.x = clamp(vUv.x, (col + 0.004) / ${COLS.toFixed(1)}, (col + 0.996) / ${COLS.toFixed(1)});
      vLayer = li; vR = R; vU = U; vF = F;
      vW = w; vN = F; vL = vec3(c, 0.0); vIC = vec3(0.0); vK = 8.0;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`;

  const _toC = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3(), _F = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
  function axes(foot, camPos) {   // as the vertex shader has them
    _toC.subVectors(camPos, foot); const hz = new THREE.Vector3(_toC.x + 1e-5, 0, _toC.z).normalize();
    _F.copy(hz).lerp(_toC.clone().normalize(), 0.45).normalize(); _R.crossVectors(UPV, _F).normalize(); _U.crossVectors(_F, _R);
  }

  // what it is doing, from its state: which drawing, which way it faces, how far down it is
  function look(h, now) {
    const s = h.spr, st = h.st, sc = h.sc || 1;
    let fr = s.frame, squash = 1, roll = 0, dark = 1;
    if (st === 'run' || st === 'stag') fr = Math.floor(((h.ph || 0) / TAU) * NF);
    else if (st === 'atk') { const a = (h.t || 0) / (sc > 1.2 ? 1.55 : 1); fr = a < 0.32 ? REAR : a < 0.6 ? SLASH : 1; squash = a < 0.32 ? 1 + 0.12 * a / 0.32 : 1; }
    else if (st === 'dead' || st === 'fallD') {   // it goes down flat, over on its side, and stays there, darkening
      if (s.deadF === undefined) s.deadF = s.frame;
      fr = s.deadF; const k = st === 'fallD' ? 0.2 : clamp((h.t || 0) / 0.7, 0, 1), e = k * k;
      squash = 1 - 0.62 * e; roll = -0.2 * e * s.flip; dark = 1 - 0.45 * clamp((h.t || 0) / 6, 0, 1);
    } else if (st === 'fall' || st === 'drop') { fr = Math.floor(now * 8) ; squash = 0.85; }
    else if (st === 'rise') { fr = Math.floor(now * 10); squash = 0.55 + 0.45 * clamp((h.t || 0) / 1.1, 0, 1); }
    else fr = Math.floor(now * 7);
    if (st === 'stag') { roll = 0.08 * Math.sin((h.t || 0) * 40) * s.flip; }
    s.frame = ((fr % NF) + NF) % NF; s.squash = squash; s.roll = roll; s.dark = dark;
  }

  function attach(h) {
    const u = {
      uMap: { value: map }, uNrm: { value: nrm }, uFoot: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3(1, 0, 0) }, uBody: { value: new THREE.Vector4() },
      uFrame: { value: 0 }, uFlip: { value: 1 }, uSc: { value: 1 }, uSquash: { value: 1 }, uRoll: { value: 0 }, uHurt: { value: 0 }, uDark: { value: 1 }, uAlb: { value: 0.3 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: Object.assign({}, DU, u), vertexShader: vert, fragmentShader: frag });
    mat.extensions.derivatives = true;
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 1;
    h.spr = { owner: h, mesh, u, frame: Math.floor(Math.random() * NF), flip: 1, squash: 1, roll: 0, dark: 1, foot: new THREE.Vector3(), R: new THREE.Vector3(1, 0, 0), U: new THREE.Vector3(0, 1, 0), hurt: 0 };
    h.root.add(mesh); mesh.userData.spr = h.spr;   // (whoever takes the rig's parts over, as js/deeplevels.js does, sets spr.owner to itself)
    mesh.onBeforeRender = (renderer, scene, cam) => {
      const s = mesh.userData.spr, h = s.owner, sc = h.sc || 1, now = performance.now() / 1000;
      // where its feet are: the ground under it, or (out of a pod) somewhere on the way down
      let fy = (h.pos.y || 0) + (h.yOff || 0);
      if (h.st === 'fall') fy = Math.max(fy, h.root.position.y - 0.25);
      s.foot.set(h.pos.x, fy, h.pos.z);
      look(h, now);
      // which way it is going, across your view: its head goes first
      axes(s.foot, cam.position); s.R.copy(_R); s.U.copy(_U);
      const fw = new THREE.Vector3(Math.sin(h.yaw || 0), 0, Math.cos(h.yaw || 0)), side = fw.dot(_R);
      if (side > 0.15) s.flip = 1; else if (side < -0.15) s.flip = -1;
      // its body goes back along its flanks, away from you: a width when it comes at you, a rim when you see it from the side
      const lat = new THREE.Vector3(fw.z, 0, -fw.x); if (lat.dot(_F) > 0) lat.negate();
      s.hurt = Math.max(s.hurt * 0.85, (h.hurtT || 0) > 0 ? 1 : 0);
      const m = META[s.frame];
      u.uFoot.value.copy(s.foot); u.uSide.value.copy(lat); u.uBody.value.set(m[2] * PX, m[3] * PX, 0, 0);
      u.uFrame.value = s.frame; u.uFlip.value = s.flip; u.uSc.value = sc; u.uSquash.value = s.squash; u.uRoll.value = s.roll; u.uDark.value = s.dark;
      u.uHurt.value = s.hurt * 0.6; u.uAlb.value = DU.uZone.value > 0.5 ? 0.6 : 0.9;
    };
    return mesh;
  }

  // where shots find it: the head (a head shot), the middle of the body, its back end; all where the drawing is, as you see it
  function spheres(h) {
    const s = h.spr, sc = h.sc || 1, m = META[s.frame], k = PX * sc, f = s.flip, q = s.squash;
    const at = (x, y) => s.foot.clone().addScaledVector(s.R, x * k * f).addScaledVector(s.U, y * k * q);
    if (s.foot.lengthSq() === 0) s.foot.set(h.pos.x, h.pos.y || 0, h.pos.z);
    return [[at(m[0], m[1]), 0.2 * sc, 3], [at(m[2], m[3]), 0.42 * sc, 1], [at(m[2] - 70, m[3] * 0.6), 0.34 * sc, 1], [at((m[0] + m[2]) / 2, (m[1] + m[3]) / 2), 0.3 * sc, 1]];
  }

  return { attach, spheres };
}
