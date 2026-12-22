// Baked falling water (user 2026-12-17/18: "a written loop that looks like a real fluid simulation but isn't simulated live").
// The streams were simulated once in Blender (Mantaflow, bake_fluid/bake_stream.py) and each frame of the liquid's surface was
// sampled into a fixed grid: for every ring down the stream its centre and its radius all round. Here that grid is played back on a
// plain tube: models/fluid/<name>_r.bin (radius, angle x ring x frame) and <name>_c.bin (centre, ring x frame), looping seamlessly.
import * as THREE from 'three';

const cache = {};
export function loadStreamVAT(name, base = 'models/fluid/') {
  if (cache[name]) return cache[name];
  const get = (f, t) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return t === 'json' ? r.json() : r.arrayBuffer(); });
  cache[name] = Promise.all([get(name + '.json', 'json'), get(name + '_r.bin'), get(name + '_c.bin')]).then(([m, rb, cb]) => {
    if (rb.byteLength !== m.ns * m.nr * m.nf || cb.byteLength !== m.nr * m.nf * 2) throw new Error(name + ': wrong size');   // (a cut-off or stand-in file: the caller keeps its own shader)
    const tr = new THREE.Data3DTexture(new Uint8Array(rb), m.ns, m.nr, m.nf);
    tr.format = THREE.RedFormat; tr.type = THREE.UnsignedByteType; tr.minFilter = tr.magFilter = THREE.LinearFilter;
    tr.wrapS = THREE.RepeatWrapping; tr.wrapT = THREE.ClampToEdgeWrapping; tr.wrapR = THREE.RepeatWrapping; tr.unpackAlignment = 1; tr.needsUpdate = true;
    const tc = new THREE.DataTexture(new Uint8Array(cb), m.nr, m.nf, THREE.RGFormat, THREE.UnsignedByteType);
    tc.minFilter = tc.magFilter = THREE.LinearFilter; tc.wrapS = THREE.ClampToEdgeWrapping; tc.wrapT = THREE.RepeatWrapping; tc.unpackAlignment = 1; tc.needsUpdate = true;
    return { meta: m, texR: tr, texC: tc, geo: tubeGeo(Math.max(m.ns, 16), m.nr) };
  });
  return cache[name];
}

function tubeGeo(ns, nr) { const g = new THREE.CylinderGeometry(1, 1, 1, ns, nr - 1, true); g.translate(0, -0.5, 0); return g; }

export function vatUniforms(v, k, tOff, rot) {
  const m = v.meta;
  return { uVR: { value: v.texR }, uVC: { value: v.texC }, uRmax: { value: m.rmax }, uCmax: { value: m.cmax }, uNF: { value: m.nf }, uNR: { value: m.nr },
    uFps: { value: m.fps }, uBL: { value: m.L }, uK: { value: k }, uTOff: { value: tOff }, uRot: { value: rot } };
}

// the vertex shader: the same uniforms and varyings as js/poolflood.js streamMat0, plus the baked grid (vR: the radius here, for the fragment)
export const VAT_VERT = `uniform float uT, uLen, uR0, uR1, uOn, uSeed, uTurb;
uniform highp sampler3D uVR; uniform sampler2D uVC; uniform float uRmax, uCmax, uNF, uNR, uFps, uBL, uK, uTOff, uRot;
varying float vS, vTau; varying vec3 vW, vN; varying float vA; varying float vR;
float vF;
float vatR(float a, float d){ float ri = clamp(d / uBL, 0.0, 1.0) * (uNR - 1.0); return texture(uVR, vec3((a + uRot) / 6.2831853, (ri + 0.5) / uNR, vF)).r * uRmax * uK; }
vec2 vatC(float d){ float ri = clamp(d / uBL, 0.0, 1.0) * (uNR - 1.0); vec2 c = (texture(uVC, vec2((ri + 0.5) / uNR, vF)).rg * 2.0 - 1.0) * uCmax * uK;
  float cs = cos(uRot), sn = sin(uRot); return vec2(c.x * cs + c.y * sn, -c.x * sn + c.y * cs); }
vec3 vatP(float a, float d){ float r = vatR(a, d) * uOn; vec2 c = vatC(d); return vec3(c.x + r * cos(a), -d, c.y + r * sin(a)); }
void main(){
  float s = -position.y, d = s * uLen, ang = atan(position.z, position.x);
  vF = (uT * uFps + uTOff + 0.5) / uNF;
  vec3 p = vatP(ang, d);
  float ea = 0.08, ed = max(uBL / uNR, 0.004);
  vec3 dA = vatP(ang + ea, d) - vatP(ang - ea, d), dD = vatP(ang, d + ed) - vatP(ang, max(d - ed, 0.0));
  vec3 nrm = cross(dA, dD); vec3 rad = vec3(cos(ang), 0.0, sin(ang));
  nrm = length(nrm) > 1e-9 ? normalize(nrm) : rad; if (dot(nrm, rad) < 0.0) nrm = -nrm;
  float v0 = mix(0.45, 1.6, uTurb), vv = sqrt(v0 * v0 + 19.6 * d);
  vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * nrm); vS = s; vA = ang; vTau = (vv - v0) / 9.8; vR = vatR(ang, d) * uOn;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
