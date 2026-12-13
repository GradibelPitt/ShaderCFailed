// The cutting room: one WebGL canvas that everything ends up on.
// A level's own canvas (drawn by the level, in its frame) comes in as a texture; so do the trailer's own shader scenes (drawn here, into
// a target). The print shader then does what a trailer does to a picture: cross-fades, a punch-in and a shake on the drum, the colours
// pulling apart, slices of the picture slipping sideways, white flashes, the black bars, grain. Lettering comes in last from a 2D canvas.
const VS = '#version 300 es\nout vec2 v;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);v=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}';
const PRINT = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uA, uB, uO;
uniform float uMix, uFlash, uFade, uZoom, uAb, uGlitch, uBars, uGrain, uVig, uTime, uSat, uCon, uInv, uOn, uSmear, uRollY;
uniform vec2 uShake; uniform vec3 uFlashC, uTint;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 S(vec2 uv){ uv.y = fract(uv.y + uRollY); vec3 a = texture(uA, uv).rgb; if (uMix > 0.001) a = mix(a, texture(uB, uv).rgb, uMix); return a; }
void main(){
  vec2 uv = v; float fr = floor(uTime*30.0);
  // slices of the picture slip sideways (a bad cable)
  if (uGlitch > 0.001) { float band = floor(uv.y*(10.0+30.0*h1(fr))); float pick = step(0.55, h1(band*3.17+fr)); uv.x += (h1(band+fr*1.3)-0.5)*uGlitch*pick; }
  vec2 c = (uv-0.5)/uZoom + 0.5 + uShake;
  vec2 d = (c-0.5)*uAb + vec2(uGlitch*0.012, 0.0);
  vec3 col = vec3(S(c+d).r, S(c).g, S(c-d).b);
  if (uSmear > 0.001) { vec3 acc = col; for (int i = 1; i < 6; i++) acc += S(c + (c-0.5)*(-0.03*uSmear*float(i))); col = acc/6.0; }   // speed: smeared out from the middle
  col *= uOn;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat); col = (col-0.5)*uCon + 0.5; col *= uTint;
  col = mix(col, 1.0-col, uInv);
  float r = length((v-0.5)*vec2(1.0, 0.72)); col *= mix(1.0, smoothstep(0.86, 0.28, r), uVig);
  col += uFlashC*uFlash; col *= 1.0-uFade;
  // the bars: 2.39 : 1 inside 16 : 9
  float bar = 0.1276*uBars; col *= step(bar, v.y)*step(v.y, 1.0-bar);
  vec4 t = texture(uO, v); col = col*(1.0-t.a) + t.rgb;
  col += (h2(v*vec2(1920.0,1080.0)+fr*7.3)-0.5)*uGrain;
  o = vec4(max(col, 0.0), 1.0);
}`;

export class FX {
  constructor(canvas) {
    this.cv = canvas; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is needed');
    this.print = this.program(PRINT); this.tex = {}; this.targets = {}; this.black = this.mkTex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.clear = this.mkTex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.overlayTex = this.mkTex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  }
  mkTex() { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
  program(fs, vs = VS) {
    const gl = this.gl, sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').slice(0, 6).join('\n')); return s; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  size(w, h) { if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } }
  // a picture from a level's canvas (or any canvas), as a texture
  fromCanvas(key, cv) {
    const gl = this.gl; let t = this.tex[key]; if (!t) t = this.tex[key] = this.mkTex();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); } catch (e) { /* a canvas with nothing in it yet */ }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); return t;
  }
  overlay(cv) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.overlayTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
  target(key, w, h) {
    const gl = this.gl; let T = this.targets[key];
    if (!T || T.w !== w || T.h !== h) { if (T) { gl.deleteFramebuffer(T.fb); gl.deleteTexture(T.tex); }
      const tex = this.mkTex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      T = this.targets[key] = { fb, tex, w, h }; }
    return T;
  }
  // one of the trailer's own pictures (a whole-screen shader), drawn into a target; scale < 1 draws it smaller and lets the print enlarge it
  scene(key, prog, uniforms, scale = 1) {
    const gl = this.gl, w = Math.max(64, Math.round(this.cv.width * scale)), h = Math.max(36, Math.round(this.cv.height * scale)), T = this.target(key, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); gl.viewport(0, 0, w, h); gl.useProgram(prog.p);
    if (prog.u.uRes) gl.uniform2f(prog.u.uRes, w, h);
    for (const k in uniforms) { const loc = prog.u[k], x = uniforms[k]; if (!loc) continue; if (typeof x === 'number') gl.uniform1f(loc, x); else if (x.length === 2) gl.uniform2fv(loc, x); else if (x.length === 3) gl.uniform3fv(loc, x); else gl.uniform4fv(loc, x); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return T.tex;
  }
  present(A, B, f) {
    const gl = this.gl, P = this.print, u = P.u; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A || this.black); gl.uniform1i(u.uA, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B || this.black); gl.uniform1i(u.uB, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, f.text ? this.overlayTex : this.clear); gl.uniform1i(u.uO, 2); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.uMix, B ? f.mix || 0 : 0); gl.uniform1f(u.uFlash, f.flash || 0); gl.uniform3fv(u.uFlashC, f.flashC || [1, 1, 1]); gl.uniform1f(u.uFade, f.fade || 0);
    gl.uniform1f(u.uZoom, f.zoom || 1); gl.uniform1f(u.uAb, f.ab || 0); gl.uniform1f(u.uGlitch, f.glitch || 0); gl.uniform1f(u.uBars, f.bars === undefined ? 1 : f.bars);
    gl.uniform1f(u.uGrain, f.grain === undefined ? 0.05 : f.grain); gl.uniform1f(u.uVig, f.vig === undefined ? 0.6 : f.vig); gl.uniform1f(u.uTime, f.time || 0);
    gl.uniform1f(u.uSat, f.sat === undefined ? 1 : f.sat); gl.uniform1f(u.uCon, f.con === undefined ? 1 : f.con); gl.uniform1f(u.uInv, f.inv || 0); gl.uniform1f(u.uOn, A ? 1 : 0);
    gl.uniform1f(u.uSmear, f.smear || 0); gl.uniform1f(u.uRollY, f.rollY || 0); gl.uniform2fv(u.uShake, f.shake || [0, 0]); gl.uniform3fv(u.uTint, f.tint || [1, 1, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
