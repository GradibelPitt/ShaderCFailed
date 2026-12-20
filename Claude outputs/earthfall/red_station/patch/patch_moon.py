import sys,re
# The red Moon Station after Earthfall: brings the blood look of js/bossplane_moon.js back into js/moonstation.js behind `#if BLOOD` / RED.
# python3 patch_moon.py <source dir>     (in place; only on the moonstation.js it was written against: checked by md5)
import hashlib,os
ROOT=sys.argv[1]; src=os.path.join(ROOT,'js/moonstation.js'); pl=os.path.join(ROOT,'js/bossplane_moon.js'); out=src
h=hashlib.md5(open(src,'rb').read()).hexdigest()
if 'const RED = ' in open(src,encoding='utf-8').read(): print('already patched'); sys.exit(0)
assert h=='5ad92b434401d1c991c9c18e116a4493',('moonstation.js is not the version this was written against',h)
assert hashlib.md5(open(pl,'rb').read()).hexdigest()=='1314c2a8e1e54dced7468d47d48d0d03','bossplane_moon.js changed'
M=open(src,encoding='utf-8',newline='').read(); assert '\r' not in M
P=open(pl,encoding='utf-8',newline='').read().replace('\r\n','\n')
m=M.split('\n'); p=P.split('\n')
ml=lambda a,b: m[a-1:b]; pln=lambda a,b: p[a-1:b]
# (moon_from, moon_to_inclusive or None for pure insert-after, plane_from, plane_to, mode)
H=[(66,None,75,79,'if'),(73,74,86,89,'if'),(76,76,91,91,'if'),(84,84,99,99,'if'),(91,91,106,106,'if'),
   (237,None,253,262,'if'),(246,None,272,279,'if'),(284,284,317,321,'if'),(370,None,408,424,'raw'),
   (657,None,720,740,'if'),(663,663,746,746,'if'),(698,698,781,783,'if'),(715,716,800,818,'if'),(728,728,830,830,'if')]
o=[]; i=1
for (a,b,c,d,mode) in H:
    if b is None:
        o+=ml(i,a); i=a+1
        if mode=='if': o+=['#if BLOOD']+pln(c,d)+['#endif']
        else: o+=pln(c,d)
    else:
        o+=ml(i,a-1); i=b+1
        o+=['#if BLOOD']+pln(c,d)+['#else']+ml(a,b)+['#endif']
o+=m[i-1:]
S='\n'.join(o)
def rep(a,b,n=1):
    global S
    assert S.count(a)==n,(S.count(a),a[:80]); S=S.replace(a,b)
# --- the switch, and the holes (before the shaders)
rep("""/* ---------------- renderer ---------------- */
const canvas""","""/* ---------------- after Earthfall: the station gone red (user, 2026-12-17) ---------------- */
// Once the Earthfall cutscene (js/earthfall.js) has played in this save (save key 'earthfall'), the station stays as that cutscene left it,
// every time you come back: the Earth below on fire, space red, the ring round the Earth broken, the roof torn open with its edges still
// glowing, wrecked satellites burning out past the holes, plates of the roof hanging in the air, embers coming down. It is the look of the
// final boss's blood plane (js/bossplane_moon.js, which was made from this file's shaders): its changes are brought back in here behind
// `#if BLOOD` in the shaders and `if (RED)` below, with the same holes in the same places. Nothing else about the level changes.
// moonstation.html?red shows it without the save; moonstation.html?nored shows the station as it was, whatever the save says.
const RED = !/[?&]nored(&|=|$)/.test(location.search) && (/[?&]red(&|=|$)/.test(location.search) || !!SAVE.get('earthfall'));
const BDEF = '\\n#ifndef BLOOD\\n#define BLOOD ' + (RED ? 1 : 0) + '\\n#endif\\n';
// where the roof is torn open, in the roof's own measures: a (along the frames, up toward the cliff top, 0 at the middle of the hall) and z;
// ra, rz how big. H0 is the spot in the middle of the hall the blood plane's arena stands on: the holes are placed round it, as there
const H0 = new V3(400, 0, -800);
const _M = [(XR + XL) / 2, TOPY / 2];
const roofPt = (a, b = -150) => new V3(_M[0] + SD[0] * a + SN[0] * b, _M[1] + SD[1] * a + SN[1] * b, 0);
const aOver = (() => { let best = 0, bd = 1e9; for (let a = -8000; a < 8000; a += 10) { const d = Math.abs(roofPt(a).x - H0.x); if (d < bd) { bd = d; best = a; } } return best; })();
const HOLES = [
  { a: aOver - 200, z: H0.z + 300, ra: 3900, rz: 3300 },     // over the middle of the hall: most of the roof above it is gone
  { a: aOver - 3600, z: H0.z + 4200, ra: 2400, rz: 2200 },   // to the right, over the door
  { a: aOver + 3400, z: H0.z - 3600, ra: 3200, rz: 2800 },   // up and ahead, toward the cliff top
  { a: aOver - 3300, z: H0.z - 5200, ra: 2000, rz: 3000 },   // low on the right, ahead
  { a: aOver + 600, z: H0.z - 8400, ra: 3400, rz: 2400 },    // far ahead, over the open end
  { a: aOver + 4600, z: H0.z + 4600, ra: 2000, rz: 1900 },   // high, behind
];
const HOLES_GLSL = HOLES.map((h) => `{ vec2 d = (vec2(a, z) - vec2(${h.a.toFixed(1)}, ${h.z.toFixed(1)})) / vec2(${h.ra.toFixed(1)}, ${h.rz.toFixed(1)}); m = max(m, 1.28 - length(d) + (n - 0.55) * 1.1); }`).join('\\n  ');
const holeJS = (a, z) => { let m = -1; for (const h of HOLES) m = Math.max(m, 1.05 - Math.hypot((a - h.a) / h.ra, (z - h.z) / h.rz)); return m - 0.5 + 0.22; };   // > 0: (perhaps) in a hole

/* ---------------- renderer ---------------- */
const canvas""")
rep("const NOISE = `\n","const NOISE = BDEF + `\n")
rep("const LIGHT = `\n","const LIGHT = BDEF + `\n")
# the red lamps on the frames: none where the frame is gone
rep("for (let u = 900; u < SL; u += 1700) { const x = XR + SD[0] * u + SN[0] * 290, y = SD[1] * u + SN[1] * 290; red.push(x, y, z - 58); }",
    "for (let u = 900; u < SL; u += 1700) { if (RED && holeJS((XR - (XR + XL) / 2) * SD[0] - TOPY / 2 * SD[1] + u, z) > 0.0) continue; const x = XR + SD[0] * u + SN[0] * 290, y = SD[1] * u + SN[1] * 290; red.push(x, y, z - 58); }")
rep("pts(white, new THREE.Color(2.2, 2.3, 2.5), 2.0);","pts(white, RED ? new THREE.Color(2.2, 1.4, 1.2) : new THREE.Color(2.2, 2.3, 2.5), 2.0);")
open(out,'w',encoding='utf-8',newline='').write(S)
print('ok',len(M),len(S))

# ---------------- second part: what hangs in the red station (fire, wrecks, plates, embers), and the light outside ----------------
S=open(out,encoding='utf-8',newline='').read()
RED_BLOCK = r"""/* ---------------- the red station's own things (only after Earthfall: RED) ---------------- */
// As in js/bossplane_moon.js: fire and smoke as instanced billboards (each born at its place, drifting off down the wind as it ages),
// the broken satellites burning out past the holes in the roof, plates of the roof stopped in the air where they were falling, embers.
// None of it can be touched or walked into; it changes nothing of the level.
const REDFX = { wrecks: [], debris: [], near: null };
if (RED) {
  const FIRE_V = `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime; uniform vec3 uWind, uEye; uniform float uJit, uGrow, uWrap;
attribute vec3 aE; attribute vec4 aS;   // where it is born; seed, size, how fast it ages, (unused)
varying vec2 vQ; varying float vAge, vSeed;
void main(){
  float age = fract(uTime * aS.z + aS.x);
  vec3 jit = vec3(fract(aS.x * 13.1), fract(aS.x * 29.7), fract(aS.x * 7.3)) - 0.5;
  vec3 c = aE + (uWind + jit * uJit) * age;
  if (uWrap > 0.0) c.xz = uEye.xz + mod(c.xz - uEye.xz + uWrap, 2.0 * uWrap) - uWrap;   // the ones close by: always round you, wherever you walk
  float sz = aS.y * (0.4 + uGrow * age);
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  float ro = aS.x * 40.0 + uTime * (fract(aS.x * 3.7) - 0.5); vec2 q = mat2(cos(ro), sin(ro), -sin(ro), cos(ro)) * position.xy;
  mv.xy += q * sz;
  gl_Position = projectionMatrix * mv; vQ = position.xy; vAge = age; vSeed = aS.x;
  #include <logdepthbuf_vertex>
}`;
  const FIRE_F = `#include <logdepthbuf_pars_fragment>
${NOISE}
uniform float uTime, uSmoke, uBright; varying vec2 vQ; varying float vAge, vSeed;
void main(){
  #include <logdepthbuf_fragment>
  float r = length(vQ) * 2.0, nz = noise3(vec3(vQ * 4.0, vSeed * 50.0 + uTime * 1.5));
  float a = smoothstep(1.0, 0.15, r + (nz - 0.5) * 0.7) * smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
  if (uSmoke > 0.5) {
    vec3 c = mix(vec3(0.20, 0.05, 0.03), vec3(0.05, 0.02, 0.02), vAge);
    gl_FragColor = vec4(c, a * 0.55);
  } else {
    vec3 c = mix(vec3(1.0, 0.52, 0.18) * 1.5, vec3(1.0, 0.16, 0.03) * 1.0, smoothstep(0.0, 0.40, vAge));
    c = mix(c, vec3(0.30, 0.03, 0.01), smoothstep(0.40, 1.0, vAge));
    gl_FragColor = vec4(c * a * min(uBright, 1.0) * 0.55, 1.0);
  }
}`;
  const quad = new THREE.PlaneGeometry(1, 1);
  const fx = (parent, E, S, o) => {   // E: births (x, y, z, ...), S: (seed, size, rate, 0, ...)
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    g.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(E), 3)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4));
    g.instanceCount = E.length / 3;
    const m = new THREE.ShaderMaterial({ uniforms: { uTime, uEye: uCam, uWind: { value: o.wind.clone() }, uJit: { value: o.jit }, uGrow: { value: o.grow }, uWrap: { value: o.wrap || 0 }, uSmoke: { value: o.smoke ? 1 : 0 }, uBright: { value: o.bright || 1 } },
      vertexShader: FIRE_V, fragmentShader: FIRE_F, transparent: true, depthWrite: false,
      blending: o.smoke ? THREE.NormalBlending : THREE.AdditiveBlending });
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = o.smoke ? 2 : 3; parent.add(me); return me;
  };
  // the satellites: a body with a band round it, wings of solar panel (one snapped and hanging), a dish, a bent boom; each a long way out
  // past one of the holes, on the line from the middle of the hall through the hole
  const R = mulberry32(1337);
  const EYEH = new V3(H0.x, 1.7, H0.z);
  const wreck = (at, s, seed) => {
    const g = new THREE.Group(); g.position.copy(at); scene.add(g);
    const body = [], pan = [];
    const bx = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, list = body) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateX(rx); b.rotateY(ry); b.rotateZ(rz); b.translate(x, y, z); list.push(b); };
    bx(s, s * 0.8, s * 1.3, 0, 0, 0);
    bx(s * 1.08, s * 0.12, s * 1.38, 0, s * 0.15, 0);
    bx(s * 0.08, s * 0.08, s * 1.9, s * 0.1, -s * 0.2, -s * 1.3, 0.2, 0, 0);
    bx(s * 0.4, s * 0.25, s * 0.4, s * 0.1, -s * 0.25, -s * 2.2, 0.5, 0.3, 0);
    const cone = new THREE.CylinderGeometry(s * 0.75, s * 0.06, s * 0.28, 24, 1, true); cone.rotateZ(Math.PI / 2 + 0.5); cone.rotateY(0.4); cone.translate(-s * 0.2, s * 0.75, s * 0.3); body.push(cone);
    bx(s * 3.4, s * 0.03, s * 0.95, s * 2.3, 0, 0, 0, 0, 0.04, pan);
    bx(s * 1.6, s * 0.03, s * 0.95, -s * 1.35, 0, 0, 0, 0, 0, pan);
    bx(s * 1.8, s * 0.03, s * 0.95, -s * 2.35, -s * 0.85, s * 0.2, 0.3, 0.2, 1.05, pan);
    bx(s * 0.6, s * 0.03, s * 0.5, -s * 3.4, -s * 2.0, s * 0.9, 1.2, 0.5, 0.7, pan);
    const ok = (arr) => mergeGeometries(arr.map((q) => q.index ? q.toNonIndexed() : q));
    const mb = new THREE.Mesh(ok(body), mat(12, [seed, seed * 1.7, seed * 2.3], 'w' + (seed % 4))); mb.frustumCulled = false; g.add(mb);
    const mp = new THREE.Mesh(ok(pan), mat(13, [seed, 0, 0], 'p' + (seed % 3))); mp.frustumCulled = false; g.add(mp);
    g.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28);
    const E = [], S = [], E2 = [], S2 = [];
    const spots = [[0, 0, 0], [-s * 1.35, 0, 0], [s * 0.1, -s * 0.25, -s * 2.2], [s * 0.3, s * 0.4, s * 0.5]];
    for (let k = 0; k < spots.length; k++) {
      const sp = spots[k], n = k === 0 ? 70 : 40;
      for (let i = 0; i < n; i++) { E.push(sp[0] + (R() - 0.5) * s * 0.5, sp[1] + (R() - 0.5) * s * 0.4, sp[2] + (R() - 0.5) * s * 0.5); S.push(R(), s * (0.55 + R() * 0.6), 0.25 + R() * 0.3, 0); }
      if (k < 2) for (let i = 0; i < 26; i++) { E2.push(sp[0], sp[1], sp[2]); S2.push(R(), s * (0.6 + R() * 0.6), 0.05 + R() * 0.04, 0); }
    }
    // the fire is in the wreck's own frame; the wind is in the world's, so it is turned into the wreck's frame
    const wind = new V3(-0.2, 1.0, 0.5).normalize(); const inv = new THREE.Quaternion().setFromEuler(g.rotation).invert();
    const wl = wind.clone().applyQuaternion(inv);
    fx(g, E, S, { wind: wl.clone().multiplyScalar(s * 1.3), jit: s * 0.9, grow: 1.6, bright: 1.6 });
    fx(g, E2, S2, { wind: wl.clone().multiplyScalar(s * 6.0), jit: s * 2.5, grow: 3.0, smoke: true });
    REDFX.wrecks.push({ g, spin: new V3((R() - 0.5) * 0.004, (R() - 0.5) * 0.004, (R() - 0.5) * 0.004), drift: new V3((R() - 0.5), (R() - 0.5), (R() - 0.5)).multiplyScalar(s * 0.004) });
    return g;
  };
  HOLES.forEach((h, i) => {
    const rp = roofPt(h.a); rp.z = h.z;
    const dir = rp.clone().sub(EYEH);
    for (let j = 0; j < (i < 3 ? 2 : 1); j++) {
      const k = 1.25 + R() * 0.7 + j * 0.5, at = EYEH.clone().addScaledVector(dir, k);
      at.x += (R() - 0.5) * h.ra * 0.5; at.z += (R() - 0.5) * h.rz * 0.5;
      wreck(at, at.distanceTo(EYEH) * (0.036 + R() * 0.022), i * 3 + j + 1);
    }
  });
  // and two out past the open end, over the burning Earth
  wreck(new V3(-1800, 2600, -17000), 460, 21);
  wreck(new V3(2900, 5200, -14500), 330, 22);
  // plates torn off the roof, stopped where they were falling, turning slowly: most of them high up under the holes, a few low down in the
  // middle of the hall (none lower than 18 m: you pass under them)
  {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const place = (p, w, h, d, seed) => {
      const m = new THREE.Mesh(geo, mat(12, [seed * 0.37, seed * 0.11, 3.0], 'd' + (seed % 4))); m.scale.set(w, h, d); m.position.copy(p); m.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28); m.frustumCulled = false; scene.add(m);
      REDFX.debris.push({ m, w: new V3((R() - 0.5) * 0.05, (R() - 0.5) * 0.05, (R() - 0.5) * 0.05), y0: p.y, ph: R() * 6.28, amp: Math.min(30, h * 2 + w * 0.05) });
    };
    let seed = 1;
    for (const h of HOLES) {
      const rp = roofPt(h.a); rp.z = h.z;
      for (let i = 0; i < 9; i++) {
        const t = 300 + R() * Math.min(5000, rp.y * 0.8), p = rp.clone(); p.x += SN[0] * t; p.y += SN[1] * t; p.z += (R() - 0.5) * h.rz;
        p.x += (R() - 0.5) * 900; if (p.y < 200) p.y = 200 + R() * 400;
        const w = 60 + R() * 380; place(p, w, 6 + R() * 22, w * (0.3 + R() * 0.7), seed++);
      }
    }
    for (let i = 0; i < 12; i++) {
      const an = R() * Math.PI * 2, d = 45 + R() * 420, p = new V3(H0.x + Math.cos(an) * d, 18 + R() * 160 + d * 0.15, H0.z + Math.sin(an) * d);
      const w = 3 + R() * 26; place(p, w, 0.4 + R() * 1.6, w * (0.3 + R() * 0.7), seed++);
    }
  }
  // embers: coming down through the holes, kilometres of them; and small ones close by, falling past you wherever you are in the hall
  {
    const E = [], S = [];
    for (const h of HOLES) { for (let i = 0; i < 260; i++) { const a = h.a + (R() - 0.5) * h.ra * 1.4, z = h.z + (R() - 0.5) * h.rz * 1.4, p = roofPt(a, -100); E.push(p.x, p.y, z); S.push(R(), 4 + R() * 9, 0.006 + R() * 0.006, 0); } }
    fx(scene, E, S, { wind: new V3(SN[0] * 600, -4800, 300), jit: 900, grow: 0.2, bright: 2.2 });
    const E2 = [], S2 = [];
    for (let i = 0; i < 420; i++) { E2.push((R() - 0.5) * 180, 26 + R() * 30, (R() - 0.5) * 180); S2.push(R(), 0.05 + R() * 0.12, 0.05 + R() * 0.05, 0); }
    REDFX.near = fx(scene, E2, S2, { wind: new V3(6, -46, 3), jit: 14, grow: 0.2, bright: 2.5, wrap: 90 });
  }
}
function redFrame(dt) {
  if (!RED) return;
  for (const w of REDFX.wrecks) { w.g.rotation.x += w.spin.x * dt; w.g.rotation.y += w.spin.y * dt; w.g.rotation.z += w.spin.z * dt; w.g.position.addScaledVector(w.drift, dt); }
  for (const d of REDFX.debris) { d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt; d.m.position.y = d.y0 + Math.sin(uTime.value * 0.15 + d.ph) * d.amp; }
  if (REDFX.near) REDFX.near.visible = !POD.active;   // (not through the pod's cabin)
}

/* ---------------- the floor's mirror ---------------- */
"""
rep("/* ---------------- the floor's mirror ---------------- */\n", RED_BLOCK)
rep("carFrame(dt); megaFrame(uTime.value); MX.frame(dt);","carFrame(dt); megaFrame(uTime.value); redFrame(dt); MX.frame(dt);")
# outside the hall: the platform's things and the Moon below (outMat), the great structures in space (megaMat): the light on them goes red
rep("""    col = mix(col, vec3(0.03, 0.045, 0.07), fogK * (1.0 - glow * 0.7));
    gl_FragColor = vec4(col, 1.0);""","""  #if BLOOD
    col = col * mix(vec3(1.0, 0.44, 0.36), vec3(1.0, 0.62, 0.56), glow) + vec3(0.016, 0.002, 0.0015) * (1.0 - glow);   // the Moon under a burning Earth, and space gone red
    col = mix(col, vec3(0.075, 0.012, 0.008), fogK * (1.0 - glow * 0.7));
  #else
    col = mix(col, vec3(0.03, 0.045, 0.07), fogK * (1.0 - glow * 0.7));
  #endif
    gl_FragColor = vec4(col, 1.0);""")
rep("""    vec3 col = alb * (vec3(1.0, 0.97, 0.92) * 1.55 * sl + vec3(0.25, 0.42, 0.7) * 0.32 * fill + vec3(0.025, 0.03, 0.045));
""","""  #if BLOOD
    vec3 col = alb * (vec3(1.0, 0.60, 0.48) * 1.35 * sl + vec3(1.0, 0.17, 0.07) * 0.55 * fill + vec3(0.05, 0.008, 0.006));   // the Earth below is fire now
  #else
    vec3 col = alb * (vec3(1.0, 0.97, 0.92) * 1.55 * sl + vec3(0.25, 0.42, 0.7) * 0.32 * fill + vec3(0.025, 0.03, 0.045));
  #endif
""")
rep("""    col = mix(col, vec3(0.03, 0.045, 0.07), (1.0 - exp(-d / 220000.0)));
    gl_FragColor = vec4(col, 1.0);""","""  #if BLOOD
    col = mix(col, vec3(0.075, 0.012, 0.008), (1.0 - exp(-d / 220000.0)));
  #else
    col = mix(col, vec3(0.03, 0.045, 0.07), (1.0 - exp(-d / 220000.0)));
  #endif
    gl_FragColor = vec4(col, 1.0);""")
# the lights the hut, the gantry and the pod are lit by (js/moonexplore.js, js/podflight.js; standard materials): the Earth's light and the sky's go red
rep("""
/* ---------------- back where you left off (js/resume.js) ---------------- */""","""// after Earthfall: the lamps those two modules light their own things by (the hut, the gantry, the pod) take the fire's colour:
// the light that comes up from the Earth, and the light of the sky
if (RED) scene.traverse((o) => {
  if (o.isDirectionalLight && o.position.z < 0) { o.color.setRGB(1.0, 0.20, 0.08); o.intensity *= 1.15; }
  else if (o.isDirectionalLight) o.color.setRGB(1.0, 0.66, 0.54);
  else if (o.isHemisphereLight) { const c = o.color, r = c.r; c.r = Math.max(c.r, c.b); c.g *= 0.45; c.b = r * 0.5; }
});

/* ---------------- back where you left off (js/resume.js) ---------------- */""")
rep("window.__moon = { P, camera, CAR, carE, pod: POD, groundAt, skipFade() { fadeT = 99; } };","window.__moon = { P, camera, CAR, carE, pod: POD, groundAt, red: RED, skipFade() { fadeT = 99; } };")
open(out,'w',encoding='utf-8',newline='').write(S)
print('ok2',len(S))
