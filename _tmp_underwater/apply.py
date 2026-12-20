import sys, io
root = sys.argv[1]
def rep(path, pairs):
    s = io.open(path, encoding='utf-8', newline='').read()
    crlf = '\r\n' in s
    if crlf: s = s.replace('\r\n', '\n')
    for a, b in pairs:
        n = s.count(a)
        if n != 1: raise SystemExit(f'{path}: expected 1 match, got {n}: {a[:70]!r}')
        s = s.replace(a, b)
    if crlf: s = s.replace('\n', '\r\n')
    io.open(path, 'w', encoding='utf-8', newline='').write(s)
    print('ok', path)

PF_OLD_MIX = """              if (${lit ? 'fp.y < L' : 'false'}) {   // caustics: brighter on what faces up, fading with depth
                vec3 nW = ${lit ? 'inverseTransformDirection(normal, viewMatrix)' : 'vec3(0.0, 1.0, 0.0)'};
                float dep = L - fp.y, c = caus((fp.xz + nW.xz * 0.2) * 0.55 + fp.y * 0.2, uWT * 0.55) + 0.6 * caus(fp.xz * 0.33 + 0.4, uWT * 0.4 + 1.3);
                float k = (0.35 + 0.65 * max(nW.y, 0.0)) * exp(-dep * 0.45) * smoothstep(0.0, 0.08, dep);
                gl_FragColor.rgb *= vec3(0.80, 0.95, 0.93) + vec3(0.6, 1.0, 0.9) * c * 0.75 * k;
              }
              // real water: red goes first, then green; the water's own glow is lit from above, darker the deeper the line of sight runs
              vec3 a = 1.0 - exp(-uWDen * path * vec3(1.0, 0.62, 0.55));
              float md = max(L - 0.5 * (min(fp.y, L) + min(cp.y, L)), 0.0);
              vec3 wc = uWCol * (0.5 + 0.6 * exp(-md * 0.32));
              gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - a) + wc * a;
            }`);"""
PF_NEW_MIX = """              // (user 2026-12-17: no more flat coat of teal) water as a medium, the way offline and game renderers do it:
              // light is absorbed per colour (pure water: red ~0.3/m, green ~0.06/m, blue ~0.03/m) and scattered a little,
              // so near things keep their own colours, far things sink into the water's glow, and deep things get less light
              if (${lit ? 'fp.y < L' : 'false'}) {   // caustics: bright moving light lines, on what faces up most, fading with depth
                vec3 nW = ${lit ? 'inverseTransformDirection(normal, viewMatrix)' : 'vec3(0.0, 1.0, 0.0)'};
                float dep = L - fp.y, c = caus((fp.xz + nW.xz * 0.2) * 0.55 + fp.y * 0.2, uWT * 0.55) + 0.6 * caus(fp.xz * 0.33 + 0.4, uWT * 0.4 + 1.3);
                float k = (0.3 + 0.7 * max(nW.y, 0.0)) * exp(-dep * 0.3) * smoothstep(0.0, 0.08, dep);
                gl_FragColor.rgb *= 0.9 + vec3(0.95, 1.0, 1.0) * c * 1.1 * k;
              }
              vec3 sA = PF_SA, sS = PF_SS, sT = sA + sS;
              // the light that lit this point came down through the water first (lamps and hole are above it)
              gl_FragColor.rgb *= exp(-sT * max(L - fp.y, 0.0) * 0.9);
              // and on the way to your eye: what is left of it, plus the light the water itself scatters toward you
              float t0 = 0.0, t1 = dd;
              if (cp.y < L) { if (fp.y >= L) t1 = dd * (L - cp.y) / max(fp.y - cp.y, 1e-4); }
              else t0 = dd * (cp.y - L) / max(cp.y - fp.y, 1e-4);
              t1 = max(t1, t0); path = t1 - t0;
              vec3 rd = (fp - cp) / max(dd, 1e-4);
              vec3 ins = vec3(0.0);
              float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
              float dt = path / 6.0;
              for (int i = 0; i < 6; i++) {
                float tt = t0 + (float(i) + jit) * dt; vec3 x = cp + rd * tt;
                float dpx = max(L - x.y, 0.0);
                // light shafts: the light coming down is broken up by the moving water above into slow vertical sheets
                float sh = 0.45 + 0.55 * (0.5 + 0.5 * sin(x.x * 4.7 + sin(x.z * 2.9 + uWT * 0.35) * 1.6)) * (0.5 + 0.5 * sin(x.z * 3.9 - uWT * 0.22 + sin(x.x * 2.3) * 1.3));
                vec3 e = vec3(PF_AMB) * (0.6 + 0.8 * sh) + PF_LAMPK * min(pfLit(x), 40.0) * sh;     // fill light from above + each lamp's own glow
                ins += e * exp(-sT * (dpx * 0.9 + (tt - t0))) * dt;
              }
              gl_FragColor.rgb = gl_FragColor.rgb * exp(-sT * path) + sS * ins;
            }`);"""

PF = root + '/js/poolflood.js'
rep(PF, [
    (PF_OLD_MIX, PF_NEW_MIX),
    ("""sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\\nvarying vec3 vPfWP; uniform float uWLevel, uWDen, uWT; uniform vec3 uWCol; uniform vec4 uWBox; uniform vec4 uWWet[2];\\nbool pfIn(vec4 b, vec3 p) { return p.x > b.x && p.x < b.y && p.z > b.z && p.z < b.w; }\\n${CAUSTIC}`)""",
     """sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\\nvarying vec3 vPfWP; uniform float uWLevel, uWDen, uWT; uniform vec3 uWCol; uniform vec4 uWBox; uniform vec4 uWWet[2];\\nbool pfIn(vec4 b, vec3 p) { return p.x > b.x && p.x < b.y && p.z > b.z && p.z < b.w; }\\n${CAUSTIC}\\n${LIT}\\n${MEDIUM}`)"""),
    ("mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|pfw2';", "mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|pfw3';"),
    ("""  const patched = new Set();
  function patchMaterials(root) {""",
     """  // the water's optical constants (absorption, scattering per metre; ambient light; lamp glow strength), shared by everything under it
  const MEDIUM = `#define PF_SA vec3(0.32, 0.075, 0.045)
#define PF_SS vec3(0.030, 0.050, 0.070)
#define PF_AMB 0.2
#define PF_LAMPK 0.14`;
  const patched = new Set();
  function patchMaterials(root) {"""),
    # Snell window underside: its mirror is the water's own glow now, not dark teal
    ("vec3 mirror = vec3(0.02, 0.16, 0.16) * (0.35 + 0.5 * lit) + vec3(0.3, 0.6, 0.55) * c * 0.12;",
     "vec3 mirror = vec3(0.035, 0.15, 0.2) * (0.35 + 0.5 * lit) + vec3(0.3, 0.6, 0.6) * c * 0.1;"),
    ("uWCol: { value: new THREE.Color(0.02, 0.16, 0.15) }", "uWCol: { value: new THREE.Color(0.04, 0.15, 0.2) }"),
])

PR = root + '/js/playroom.js'
rep(PR, [
    ("uv += uUnder * 0.0024 * vec2(sin(uv.y * 17.0 + uTime * 1.6), cos(uv.x * 14.0 + uTime * 1.3));",
     "uv += uUnder * 0.0014 * vec2(sin(uv.y * 17.0 + uTime * 1.6), cos(uv.x * 14.0 + uTime * 1.3));"),
    ("col = mix(col, (col * 2.0 + s) / 10.0, 0.85 * uUnder);", "col = mix(col, (col * 2.0 + s) / 10.0, 0.6 * uUnder);"),
    ("    col = mix(col, col * vec3(0.55, 0.98, 1.02) + vec3(0.0, 0.025, 0.035), uUnder);\n",
     "    // (user 2026-12-17: the flat teal layer over the whole screen is gone: the water's colour comes from the water itself, js/poolflood.js;\n    //  under water only a camera-like grade: a little less saturation, the room's green cast taken back out)\n    col = mix(col, mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 0.8) * vec3(1.05, 0.96, 1.06), uUnder);\n"),
])

# ---- the streams: a gravity jet instead of a widening tube (2026-12-17) ----
OLD_SV = """    vertexShader: `uniform float uT, uLen, uR0, uR1, uOn, uSeed, uTurb; varying float vS; varying vec3 vW, vN; varying float vA; ${NOISE}
    void main(){
      float s = -position.y, d = s * uLen, ang = atan(position.z, position.x);
      float r = mix(uR0, uR1, pow(s, 0.55)) * uOn;
      vec2 ca = vec2(cos(ang), sin(ang)) * 1.3;   // (noise round the stream without a seam)
      float lump = pfN(ca + vec2(d * 5.0 - uT * 9.0 + uSeed, uSeed)) - 0.5, lump2 = pfN(ca * 2.2 + vec2(d * 11.0 - uT * 16.0, uSeed * 3.0)) - 0.5;
      r *= 1.0 + (0.08 + s * (0.35 + 0.5 * uTurb)) * lump + s * (0.2 + 0.3 * uTurb) * lump2;
      vec3 p = vec3(position.x * r, -d, position.z * r);
      float sway = s * s * (0.02 + uTurb * 0.04);
      p.x += sin(uT * 6.3 + d * 2.9 + uSeed) * sway; p.z += cos(uT * 5.1 + d * 2.3 + uSeed * 1.7) * sway;
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(vec3(position.x, 0.0, position.z)); vS = s; vA = ang;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    fragmentShader: `uniform float uT, uLen, uOn, uSeed, uTurb; varying float vS; varying vec3 vW, vN; varying float vA; ${NOISE} ${LIT}
    void main(){
      float d = vS * uLen;
      float st = pfF(vec2(vA * 2.2 + uSeed, d * 2.4 - uT * 7.5));
      float st2 = pfN(vec2(vA * 6.0 - uSeed, d * 7.0 - uT * 13.0));
      if (vS > 0.6 && pfN(vec2(vA * 4.0 + uSeed, d * 10.0 - uT * 15.0)) < (vS - 0.6) * (1.4 - uTurb * 0.8)) discard;   // breaking up into drops near the bottom"""
NEW_SV = """    // (user 2026-12-17: falling water like a fluid simulation) a free-falling jet: the water speeds up under gravity, v = sqrt(v0^2 + 2gd),
    // so by continuity a thin leak narrows (r ~ sqrt(v0 / v)) and its ripples grow until it pinches off into drops (Plateau-Rayleigh);
    // the big torrent takes in air and spreads white. Every surface feature is carried with the water (looked up at the time it left
    // the ceiling, t - tau(d)), so it stretches as it falls instead of sliding down a fixed tube.
    vertexShader: `uniform float uT, uLen, uR0, uR1, uOn, uSeed, uTurb; varying float vS, vTau; varying vec3 vW, vN; varying float vA; ${NOISE}
    void main(){
      float s = -position.y, d = s * uLen, ang = atan(position.z, position.x);
      float v0 = mix(0.45, 1.6, uTurb), v = sqrt(v0 * v0 + 19.6 * d), tau = (v - v0) / 9.8;
      float rJet = uR0 * max(sqrt(v0 / v), 0.45);
      float rAir = mix(uR0, uR1 * 1.2, sqrt(s));
      float r = mix(rJet, rAir, smoothstep(0.35, 0.9, uTurb)) * uOn;
      vec2 ca = vec2(cos(ang), sin(ang)) * 1.3;   // (noise round the stream without a seam)
      float ph = uT - tau;                          // when this bit of water left the ceiling
      float grow = min(exp(tau * 6.0) * 0.03, 0.9); // ripples grow on the way down
      float lump = pfN(ca * 0.6 + vec2(ph * 9.0 + uSeed, uSeed)) - 0.5, lump2 = pfN(ca * 2.2 + vec2(ph * 23.0, uSeed * 3.0)) - 0.5;
      float neck = sin(ph * 38.0 + uSeed * 5.0);    // varicose necking of the thin jets
      r *= 1.0 + (0.1 + grow * (1.0 - 0.75 * uTurb)) * lump * 1.4 + grow * (1.0 - uTurb) * 0.8 * neck + s * 0.45 * uTurb * lump2;
      vec3 p = vec3(position.x * r, -d, position.z * r);
      float sway = tau * tau * (0.05 + uTurb * 0.12);
      p.x += sin(ph * 2.1 + uSeed) * sway; p.z += cos(ph * 1.7 + uSeed * 1.7) * sway;
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(vec3(position.x, 0.0, position.z)); vS = s; vA = ang; vTau = tau;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    fragmentShader: `uniform float uT, uLen, uOn, uSeed, uTurb; varying float vS, vTau; varying vec3 vW, vN; varying float vA; ${NOISE} ${LIT}
    void main(){
      float d = vS * uLen, ph = uT - vTau;
      float st = pfF(vec2(vA * 2.2 + uSeed, ph * 9.0));
      float st2 = pfN(vec2(vA * 6.0 - uSeed, ph * 24.0));
      float grow = min(exp(vTau * 6.0) * 0.03, 1.0);
      if (grow > 0.25 && pfN(vec2(vA * 3.0 + uSeed, ph * 30.0)) < (grow - 0.25) * (1.2 - uTurb * 0.9)) discard;   // pinching off into drops"""
rep(PF, [(OLD_SV, NEW_SV)])

# underside of the surface: darker wavy mirror (total internal reflection), bright Snell window
rep(PF, [("vec3 mirror = vec3(0.035, 0.15, 0.2) * (0.35 + 0.5 * lit) + vec3(0.3, 0.6, 0.6) * c * 0.1;",
          "vec3 mirror = vec3(0.02, 0.075, 0.1) * (0.35 + 0.5 * lit) + vec3(0.35, 0.6, 0.65) * (pow(caus(vW.xz * 1.1 + n.xz * 3.0, uT * 0.6), 0.5) * 0.22 + c * 0.08) * (0.4 + 0.4 * min(lit, 2.0));")])

SW = root + '/js/sewer.js'
rep(SW, [
    ("import './ctlpanel.js';\n",
     """import './ctlpanel.js';
// (user 2026-12-17: under water like a real renderer, not a sheet of green over the screen) fog with a negative density is water:
// each colour is absorbed at its own rate (red first, then green; blue goes furthest) and the murk's own colour takes its place
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
  `#ifdef FOG_EXP2
  if (fogDensity < 0.0) { vec3 swT = exp(fogDensity * vFogDepth * vec3(1.0, 0.42, 0.34)); gl_FragColor.rgb = gl_FragColor.rgb * swT * mix(vec3(0.75, 0.92, 1.0), vec3(1.0), swT) + fogColor * (1.0 - swT); } else
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
"""),
    ("const UFOG = new THREE.Color(0x05221c);", "const UFOG = new THREE.Color(0x0d3640);"),
    ("const PFOG = new THREE.Color(0x0a2a30);", "const PFOG = new THREE.Color(0x0e3a46);"),
    ("if (zone.under) { scene.fog.color.copy(UFOG); scene.fog.density = 0.3; } else if (zone.pit) { scene.fog.color.copy(PFOG); scene.fog.density = 0.05; }",
     "if (zone.under) { scene.fog.color.copy(UFOG); scene.fog.density = -0.55; } else if (zone.pit) { scene.fog.color.copy(PFOG); scene.fog.density = -0.12; }"),
    ("PTINT.el.style.cssText = 'position:fixed;inset:0;background:rgba(8,62,74,.34);opacity:0;",
     "PTINT.el.style.cssText = 'position:fixed;inset:0;background:radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0) 45%, rgba(0,8,12,.55) 100%);opacity:0;"),
    ("g.addColorStop(0, 'rgba(40,110,90,0.10)'); g.addColorStop(0.55, 'rgba(10,60,50,0.45)'); g.addColorStop(1, 'rgba(0,18,16,0.92)');",
     "g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,6,10,0.18)'); g.addColorStop(1, 'rgba(0,6,10,0.7)');   // (just the dark rim a mask or camera gives; the water's colour is in the picture itself)"),
    ("canvas.style.filter = 'blur(' + (1.6 + Math.sin((a ? a.t : time) * 1.7) * 0.5).toFixed(2) + 'px)';",
     "canvas.style.filter = 'blur(' + (0.9 + Math.sin((a ? a.t : time) * 1.7) * 0.3).toFixed(2) + 'px)';"),
])
