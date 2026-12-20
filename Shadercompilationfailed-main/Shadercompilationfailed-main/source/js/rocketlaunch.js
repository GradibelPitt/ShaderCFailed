// The rocket in the stair void: how you get to the Moon Station (moonstation.html).
// Carry the inflatable rocket (from the bounce house, js/bounce.js) into the grey stair void (js/level2.js) and press E with it in your hand:
// you set it down on the landing in front of you and it swells up, far bigger than it ever was, until it stands over you. E on it and you
// are inside, looking out of its round window: the stairs fall away past the glass, faster and faster, then break up and tumble away,
// colour seeps back in, the grey turns blue, white air tears past the glass... and you are there.
// Before you are inside, three shots from outside (letterboxed): the burn catching at its foot, smoke rolling over the landing; alongside it,
// climbing with it; and from high up the stairwell, looking down, its fire coming up at you as the stairs break up below it, until it is on you.
// Kept in the save (window.SCF_SAVE):
//   rocketAt        [x, y, z, yaw] where the rocket stands in the void (one block of it, repeated like everything there), or nothing
//   rocketLaunched  true once it has taken you up
//   rocketFlat      [x, y, z, yaw] where it took off from: after the flight it lies there, empty of air, for good (the story map, 2026-12-08)
// A plain script, loaded after js/level2.js on every page that has the void; level2.js calls rocketTick and rocketDraw, level1.js's interact calls rocketE.
'use strict';
(function () {
  // (user 2026-12-18) the rocket counts as coming back: the station puts you where you last were in it, in the car if you were driving (js/resume.js)
  function rkTicket() { try { sessionStorage.setItem('scfResume', JSON.stringify({ k: 'moon', to: 'moonstation.html', t: Date.now() })); } catch (e) {} }
  const S = () => window.SCF_SAVE, EQ = () => window.Equip;
  const RH = 7.2;           // how tall it stands once it has filled with air, in metres
  const RK = { at: null, grow: 1, prog: null, vao: null, n: 0, VP: null, busy: false, covered: false, told: false, aimed: false };
  { const a = S() && S().get('rocketAt'); if (Array.isArray(a) && a.length === 4) RK.at = a.slice(); }
  { const a = S() && S().get('rocketFlat'); if (Array.isArray(a) && a.length === 4 && S().get('rocketLaunched')) RK.flat = a.slice(); }

  /* ---------------- the rocket itself ---------------- */
  // turned on a lathe and sewn from eight gores (each one bulging a little, like anything blown up), a red nose, four fins, a round window
  function build() {
    const P = [], N = [], C = [];
    const tri = (a, b, c, col) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      for (const p of [a, b, c]) { P.push(...p); N.push(...n); C.push(...col); }
    };
    // the body: profile of (radius, height), from the stand up to the tip
    const prof = [[1.05, 0], [1.1, 0.35], [1.18, 0.55], [1.32, 1.4], [1.38, 2.6], [1.34, 3.8], [1.22, 4.7], [1.12, 5.2], [0.95, 5.7], [0.7, 6.2], [0.4, 6.7], [0.12, 7.05], [0.0, RH]];
    const NA = 64, cream = [0.93, 0.90, 0.82], red = [0.82, 0.27, 0.16], band = [0.86, 0.80, 0.68];
    const at = (k, j) => { const th = (j / NA) * Math.PI * 2, pil = 1 + 0.045 * Math.pow(Math.abs(Math.sin(th * 4)), 0.6), r = prof[k][0] * pil; return [Math.cos(th) * r, prof[k][1], Math.sin(th) * r]; };
    for (let k = 0; k < prof.length - 1; k++) for (let j = 0; j < NA; j++) {
      const y = prof[k][1], col = y >= 5.2 ? red : y < 0.5 ? band : cream;
      const a = at(k, j), b = at(k, j + 1), c = at(k + 1, j + 1), d = at(k + 1, j);
      tri(a, c, b, col); tri(a, d, c, col);
    }
    // fins
    const fin = [0.86, 0.38, 0.10];
    for (let f = 0; f < 4; f++) {
      const th = Math.PI / 4 + f * Math.PI / 2, cx = Math.cos(th), sz = Math.sin(th), px = -sz, pz = cx, w = 0.09;
      const pt = (r, y, s) => [cx * r + px * s, y, sz * r + pz * s];
      const A = [1.25, 0.15], B = [2.35, 0.0], Cc = [2.2, 0.9], D = [1.3, 2.6];
      for (const s of [-w, w]) { tri(pt(A[0], A[1], s), pt(B[0], B[1], s), pt(Cc[0], Cc[1], s), fin); tri(pt(A[0], A[1], s), pt(Cc[0], Cc[1], s), pt(D[0], D[1], s), fin); }
      const rim = [A, B, Cc, D]; for (let i = 0; i < 3; i++) { const p = rim[i], q = rim[i + 1]; tri(pt(p[0], p[1], -w), pt(q[0], q[1], -w), pt(q[0], q[1], w), fin); tri(pt(p[0], p[1], -w), pt(q[0], q[1], w), pt(p[0], p[1], w), fin); }
    }
    // the window, on the side that faces you when you set it down (-z), with its yellow rim
    const wy = 3.9, wr = 0.5, glass = [0.55, 0.80, 0.84], ring = [0.88, 0.72, 0.10], z0 = -1.4;
    for (let j = 0; j < 32; j++) {
      const a0 = j / 32 * Math.PI * 2, a1 = (j + 1) / 32 * Math.PI * 2;
      tri([0, wy, z0 - 0.02], [Math.cos(a1) * wr, wy + Math.sin(a1) * wr, z0 - 0.02], [Math.cos(a0) * wr, wy + Math.sin(a0) * wr, z0 - 0.02], glass);
      const R0 = wr, R1 = wr + 0.16;
      const p = (a, r, dz) => [Math.cos(a) * r, wy + Math.sin(a) * r, z0 - dz];
      tri(p(a0, R0, 0.06), p(a1, R1, 0.03), p(a1, R0, 0.06), ring); tri(p(a0, R0, 0.06), p(a0, R1, 0.03), p(a1, R1, 0.03), ring);
    }
    const data = new Float32Array(P.length / 3 * 9);
    for (let i = 0; i < P.length / 3; i++) { data.set(P.slice(i * 3, i * 3 + 3), i * 9); data.set(N.slice(i * 3, i * 3 + 3), i * 9 + 3); data.set(C.slice(i * 3, i * 3 + 3), i * 9 + 6); }
    const vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [i, o] of [[0, 0], [1, 12], [2, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, o); }
    gl.bindVertexArray(null);
    RK.vao = vao; RK.n = P.length / 3;
    RK.prog = compile(`#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;
      uniform mat4 uVP, uM; out vec3 vW; out vec3 vN; out vec3 vC;
      void main(){ vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; vN = mat3(uM) * aN; vC = aC; gl_Position = uVP * w; }`,
    `#version 300 es
      precision highp float;
      in vec3 vW; in vec3 vN; in vec3 vC; uniform vec3 uCam; uniform vec3 uFwd; out vec4 o;
      void main(){
        vec3 n = normalize(vN), V = normalize(uCam - vW); if (dot(n, V) < 0.0) n = -n;
        float d = distance(uCam, vW);
        // the void's own light: almost none, and what there is comes from where you stand (the same flash the concrete gets)
        float fc = pow(max(dot(-V, uFwd), 0.0), 3.0), flash = (0.10 + 0.32 * fc) / (1.0 + d * d * 0.02);
        float l = 0.16 + 0.22 * max(dot(n, normalize(vec3(0.3, 0.9, 0.2))), 0.0) + flash * max(dot(n, V), 0.0) * 1.6;
        vec3 col = vC * l + vec3(0.25) * pow(max(dot(reflect(-V, n), V), 0.0), 30.0) * flash;
        o = vec4(mix(vec3(0.085), col, exp(-d * 0.0075)), 1.0);
      }`);
  }

  // the model matrix: stood at (x, y, z), turned yaw, scaled s (with a wobble while it fills)
  function model(x, y, z, yaw, s, sy) { const c = Math.cos(yaw), n = Math.sin(yaw); return new Float32Array([c * s, 0, -n * s, 0, 0, sy, 0, 0, n * s, 0, c * s, 0, x, y, z, 1]); }

  // drawn from js/level2.js, after the void, into the same picture and depth: once for every copy of the block near enough to see
  window.rocketDraw = function (C, VP) {
    RK.VP = VP; if (!RK.at && !RK.flat) return;
    if (!RK.prog) build();
    const p = RK.prog; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform3fv(p.u.uCam, C.eye); gl.uniform3fv(p.u.uFwd, C.F);
    gl.bindVertexArray(RK.vao);
    const g = RK.grow, e = g < 1 ? 1 - Math.pow(1 - g, 3) : 1, wob = g < 1 ? Math.sin(g * 26) * 0.06 * (1 - g) : 0, s = 0.18 + 0.82 * e;
    const flat = !RK.at, [x, y, z, yaw] = RK.at || RK.flat;
    for (let b = -3; b <= 3; b++) for (let c = -2; c <= 2; c++) for (let a = -2; a <= 2; a++) {
      const ox = x + a * VPX, oy = y + b * VPY, oz = z + c * VPZ, dx = ox - C.eye[0], dy = oy - C.eye[1], dz = oz - C.eye[2];
      if (dx * dx + dy * dy + dz * dz > 380 * 380) continue;
      gl.uniformMatrix4fv(p.u.uM, false, flat ? model(ox, oy + 0.01, oz, yaw, 1.12, 0.055) : model(ox, oy, oz, yaw, s * (1 - wob * 0.5), s * (1 + wob)));
      gl.drawArrays(gl.TRIANGLES, 0, RK.n);
    }
  };

  /* ---------------- E ---------------- */
  const fwd = () => [Math.sin(P.yaw), Math.cos(P.yaw)];
  // the copy of the rocket nearest you, as an offset from your feet
  function near() { if (!RK.at) return null; return [wd(RK.at[0] - V.x, VPX), wd(RK.at[1] - V.y, VPY), wd(RK.at[2] - V.z, VPZ)]; }
  function aimed() {
    const d = near(); if (!d || RK.grow < 1) return false;
    const h = Math.hypot(d[0], d[2]); if (h > 6 || d[1] > 1 || d[1] < -RH) return false;
    const f = fwd(); return (d[0] * f[0] + d[2] * f[1]) / (h || 1) > 0.55;
  }
  function place() {
    const f = fwd(), dist = 3.4, x = V.x + f[0] * dist, z = V.z + f[1] * dist;
    const g = vGround(x, z, V.y);
    let ok = V.on && Math.abs(g - V.y) < 0.3 && !vBlocked(x, z, V.y);
    for (let k = 0; k < 6 && ok; k++) { const a = k / 6 * Math.PI * 2, px = x + Math.cos(a) * 1.4, pz = z + Math.sin(a) * 1.4; if (Math.abs(vGround(px, pz, V.y) - V.y) > 0.3 || vBlocked(px, pz, V.y)) ok = false; }
    if (!ok) { EQ() && EQ().say('There is no room to set it down here.', 2.5); return; }
    // the window turned to face you
    RK.at = [x, V.y, z, Math.atan2(f[0], f[1])]; RK.grow = 0;
    S() && S().set('rocketAt', RK.at.slice()); EQ() && EQ().remove('rocket');
    EQ() && EQ().say('It fills with air... and keeps on filling.', 3);
    hiss();
  }
  window.rocketE = function () {
    if (RK.busy || G.mode !== 'void' || Qs.i >= 0) return;
    if (aimed()) { launch(); return; }
    if (EQ() && (EQ().holding ? EQ().holding('rocket') : EQ().sel() === 'rocket')) place();
  };

  /* ---------------- every frame in the void ---------------- */
  window.rocketTick = function (dt) {
    const E = EQ();
    if (G.mode !== 'void') { if (RK.aimed && E) { E.prompt(null); RK.aimed = false; } return; }
    if (RK.busy) { keys.clear(); P.vx = P.vz = 0; return RK.covered; }   // true once the film covers the screen: the void stops drawing under it
    if (RK.grow < 1) RK.grow = Math.min(1, RK.grow + dt / 2.6);
    if (!RK.told && E && (E.holding ? E.holding('rocket') : E.sel() === 'rocket') && V.on && Qs.i < 0) { RK.told = true; E.say('Press E to set the rocket down.', 3.5); }
    const a = aimed() && Qs.i < 0;
    if (a && RK.VP && E) {
      const d = near(), M = RK.VP, wx = V.x + d[0], wy = V.y + d[1] + 3.0, wz = V.z + d[2];
      const cx = M[0] * wx + M[4] * wy + M[8] * wz + M[12], cy = M[1] * wx + M[5] * wy + M[9] * wz + M[13], cw = M[3] * wx + M[7] * wy + M[11] * wz + M[15];
      if (cw > 0) E.prompt((cx / cw * 0.5 + 0.5) * innerWidth, (0.5 - cy / cw * 0.5) * innerHeight); else E.prompt(null);
    } else if (RK.aimed && E) E.prompt(null);
    RK.aimed = a;
  };

  /* ---------------- sound ---------------- */
  let AC = null;
  const ac = () => { try { if (!AC) { const Cx = window.AudioContext || window.webkitAudioContext; if (!Cx) return null; AC = new Cx(); } if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; } };
  function noiseSrc(c, sec) { const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let br = 0; for (let i = 0; i < n; i++) { br = (br + 0.03 * (Math.random() * 2 - 1)) / 1.03; d[i] = br * 3; } const s = c.createBufferSource(); s.buffer = b; return s; }
  function hiss() {
    const c = ac(); if (!c) return; const t = c.currentTime, s = noiseSrc(c, 3), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 1800; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.7);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t); s.stop(t + 3);
  }

  /* ---------------- the launch: three shots from outside, then the flight, inside, looking out of the window ---------------- */
  const T_END = 14.8;   // the flight seen from inside
  const T_PRE = 8.9;    // before it, three shots from outside (EXT, below): the burn catching, alongside it, and from high up the well
  function launch() {
    RK.busy = true; if (EQ()) EQ().prompt(null);
    try { if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    const sv = S(); if (sv) { sv.set('rocketFlat', RK.at ? RK.at.slice() : null); sv.set('rocketAt', null); sv.set('rocketLaunched', true); }
    filmVideo();
  }
  // The film comes from a recording of itself (video/rocketlaunch.mp4, 1920x1080, 60 fps, made from the two pictures below and the sound
  // of outsideSound + rumble, 2026-12-14) so the computer does not have to work it out every time. If the video cannot play, the film
  // is worked out live as it always was (liveFilm).
  const FILM_SRC = 'video/rocketlaunch.mp4';
  function filmVideo() {
    const vd = document.createElement('video'); vd.id = 'rkfly';
    vd.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;background:#000;object-fit:contain;opacity:0;transition:opacity .7s';
    vd.preload = 'auto'; vd.playsInline = true; vd.controls = false; vd.disablePictureInPicture = true;
    { const v = window.SCF_SETTINGS && SCF_SETTINGS.get('vol'); vd.volume = Math.max(0, Math.min(1, typeof v === 'number' ? v : 1)); }
    let gone = false, out = false;
    const toLive = (e) => { if (gone || out) return; gone = true; console.warn('rocket: the film video did not play, working it out live', e); document.removeEventListener('visibilitychange', vis); try { vd.pause(); } catch (er) {} vd.remove(); liveFilm(); };
    const vis = () => { if (gone || out) return; if (document.hidden) vd.pause(); else vd.play().catch(() => {}); };
    document.addEventListener('visibilitychange', vis);
    vd.addEventListener('error', toLive);
    vd.addEventListener('ended', () => { if (gone || out) return; out = true; document.removeEventListener('visibilitychange', vis);
      (rkTicket(), window.scfGo ? scfGo('moonstation.html', { bg: '#fff' }) : (location.href = 'moonstation.html')); });   // it ends in white: so does the wait for the Moon
    vd.src = FILM_SRC; document.body.appendChild(vd); requestAnimationFrame(() => { vd.style.opacity = '1'; });
    setTimeout(() => { if (!gone) RK.covered = true; }, 750);   // faded in over the void: from now on only the film is shown
    const pl = vd.play(); if (pl && pl.catch) pl.catch((e) => { if (e && e.name !== 'AbortError') toLive(e); });
  }
  function liveFilm() {
    const cv = document.createElement('canvas'); cv.id = 'rkfly';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;background:#000;opacity:0;transition:opacity .7s';
    document.body.appendChild(cv); requestAnimationFrame(() => { cv.style.opacity = '1'; });
    setTimeout(() => { RK.covered = true; }, 750);   // faded in over the void: from now on only the film is drawn (two pictures at once halved the frame rate)
    const g2 = cv.getContext('webgl2', { antialias: false });
    if (!g2) { setTimeout(() => { (rkTicket(), window.scfGo?scfGo('moonstation.html'):(location.href='moonstation.html')); }, 1500); return; }
    const sh = (ty, src) => { const s = g2.createShader(ty); g2.shaderSource(s, src); g2.compileShader(s); if (!g2.getShaderParameter(s, g2.COMPILE_STATUS)) throw new Error(g2.getShaderInfoLog(s)); return s; };
    const VS = '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
    const prog = (fs) => { const pr = g2.createProgram(); g2.attachShader(pr, sh(g2.VERTEX_SHADER, VS)); g2.attachShader(pr, sh(g2.FRAGMENT_SHADER, fs)); g2.linkProgram(pr);
      if (!g2.getProgramParameter(pr, g2.LINK_STATUS)) throw new Error(g2.getProgramInfoLog(pr)); return { pr, uRes: g2.getUniformLocation(pr, 'uRes'), uT: g2.getUniformLocation(pr, 'uT') }; };
    const draw = (P, t, sc) => { const w = Math.max(64, Math.round(innerWidth * sc)), h = Math.max(36, Math.round(innerHeight * sc));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      g2.viewport(0, 0, w, h); g2.useProgram(P.pr); g2.uniform2f(P.uRes, w, h); g2.uniform1f(P.uT, t); g2.drawArrays(g2.TRIANGLES, 0, 3); };
    // build both pictures and draw each once (both come out black at time 0) so the driver has really built them, and only then start the
    // clock and the sound: the first draw of a big shader can stall for a second or more, and that must not eat the first shot
    let fly = null, ext = null;
    const build = () => {
      fly = prog(FLY); ext = null; try { ext = prog(EXT); } catch (e) { console.warn('rocket: outside shots failed, going straight in', e); }
      if (ext) draw(ext, 0, 0.25); draw(fly, 0, 0.25); g2.finish();
    };
    build();
    const pre = ext ? T_PRE : 0;
    // if the graphics driver drops this picture (it can, with the game's own still alive beneath), wait for it back and carry on where it was
    let lost = false;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; try { if (AC && AC.state === 'running') AC.suspend(); } catch (er) {} }, false);
    cv.addEventListener('webglcontextrestored', () => { try { build(); } catch (e) { console.error('rocket: could not rebuild the film', e); } lost = false; try { if (AC) AC.resume(); } catch (er) {} }, false);
    // the film runs on its own clock, made of frames: a frame that comes late (the tab in the background, the driver busy, the pointer-lock
    // notice popping up) holds the film still for that moment instead of jumping ahead, so no shot can be skipped. The sound waits with it
    // while the page is hidden.
    const vis = () => { try { if (!AC) return; if (document.hidden) AC.suspend(); else if (!lost) AC.resume(); } catch (e) {} };
    document.addEventListener('visibilitychange', vis);
    let t = -1, q = 1, last = 0, out = false;
    const step = (now) => {
      if (out) return;
      if (t < 0) { t = 0; last = now; if (ext) outsideSound(); rumble(pre); }
      const fdt = now - last; last = now;
      if (lost || !fdt) { requestAnimationFrame(step); return; }
      t += Math.min(fdt, 200) / 1000;   // a slow computer still plays it in real time; only a real stall (a fifth of a second or more) holds it
      // keep it moving: if frames come slowly, draw smaller (and a little larger again once they come quickly)
      if (fdt > 45) q = Math.max(0.4, q * 0.85); else if (fdt < 24) q = Math.min(1, q * 1.03);
      // the shots from outside are the heavier picture: drawn a little smaller to start with
      const sc = q * Math.min(1, Math.sqrt((t < pre ? 1.1e6 : 1.6e6) / (innerWidth * innerHeight)));
      draw(t < pre ? ext : fly, t < pre ? t : t - pre, sc);
      if (t < pre + T_END) requestAnimationFrame(step);
      else { out = true; document.removeEventListener('visibilitychange', vis); (rkTicket(), window.scfGo?scfGo('moonstation.html', { bg: '#fff' }):(location.href='moonstation.html')); }   // it ends in white: so does the wait for the Moon
    };
    requestAnimationFrame(step);
  }
  // the sound of the shots from outside: the burn catching (a crack, a thump, a splutter), its roar close to; alongside, the roar and the
  // landings rushing by; from up the well, far off at first and swelling as it comes, and the stairs giving way below it, slam after slam
  function outsideSound() {
    const c = ac(); if (!c) return; const t = c.currentTime + 0.05;
    const burst = (at, dur, type, f, gain) => { const b = noiseSrc(c, dur + 0.1), fl = c.createBiquadFilter(), g = c.createGain(); fl.type = type; fl.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(gain, t + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); b.connect(fl); fl.connect(g); g.connect(c.destination); b.start(t + at); b.stop(t + at + dur + 0.1); };
    for (const at of [0.32, 0.45, 0.61, 0.74, 0.86]) burst(at, 0.12, 'bandpass', 900 + Math.random() * 600, 0.25);   // the splutter
    burst(0.95, 0.5, 'highpass', 1500, 0.3);                                                                     // and it catches
    { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(70, t + 0.95); o.frequency.exponentialRampToValueAtTime(28, t + 1.6); g.gain.setValueAtTime(0.0001, t + 0.95); g.gain.exponentialRampToValueAtTime(0.5, t + 0.98); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7); o.connect(g); g.connect(c.destination); o.start(t + 0.95); o.stop(t + 1.8); }
    // the roar: loud and low by it, louder alongside, then far down the well and swelling, cut dead on the white
    const s = noiseSrc(c, 4); s.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; const g = c.createGain();
    lp.frequency.setValueAtTime(150, t + 0.9); lp.frequency.linearRampToValueAtTime(520, t + 2.7); lp.frequency.setValueAtTime(900, t + 2.7); lp.frequency.setValueAtTime(260, t + 5.5); lp.frequency.exponentialRampToValueAtTime(1400, t + T_PRE - 0.1);
    g.gain.setValueAtTime(0.0001, t + 0.9); g.gain.exponentialRampToValueAtTime(0.5, t + 1.5); g.gain.setValueAtTime(0.5, t + 2.7); g.gain.setValueAtTime(0.6, t + 2.71);
    g.gain.setValueAtTime(0.6, t + 5.49); g.gain.setValueAtTime(0.06, t + 5.5); g.gain.exponentialRampToValueAtTime(0.7, t + T_PRE - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + T_PRE + 0.05);
    s.connect(lp); lp.connect(g); g.connect(c.destination); s.start(t + 0.9); s.stop(t + T_PRE + 0.2);
    for (let k = 0; k < 7; k++) burst(2.8 + k * 0.38, 0.3, 'bandpass', 500 + k * 40, 0.12);                    // landings going by
    for (let k = 0; k < 8; k++) burst(5.8 + k * 0.36 + Math.random() * 0.12, 0.7, 'lowpass', 220 + Math.random() * 260, 0.08 + 0.05 * k);   // the stairs giving way
  }
  function rumble(off) {
    const c = ac(); if (!c) return; const t = c.currentTime + (off || 0);
    // the burn: a roar that keeps on building all the way, lower and rougher at first, brighter as it goes
    const s = noiseSrc(c, 4); s.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(140, t); lp.frequency.linearRampToValueAtTime(900, t + T_END - 1);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 1.2); g.gain.setValueAtTime(0.45, t + T_END - 1.5); g.gain.exponentialRampToValueAtTime(0.0001, t + T_END);
    s.connect(lp); lp.connect(g); g.connect(c.destination); s.start(t); s.stop(t + T_END + 0.1);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(30, t); o.frequency.linearRampToValueAtTime(62, t + T_END); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.22, t + 1); og.gain.exponentialRampToValueAtTime(0.0001, t + T_END);
    o.connect(og); og.connect(c.destination); o.start(t); o.stop(t + T_END + 0.1);
    // the stairs giving way: deep cracks and slams, one after another
    for (let k = 0; k < 9; k++) { const d = 4.6 + k * 0.42 + Math.random() * 0.2, b = noiseSrc(c, 0.9), f = c.createBiquadFilter(), bg = c.createGain(); f.type = 'lowpass'; f.frequency.value = 260 + Math.random() * 300;
      bg.gain.setValueAtTime(0.0001, t + d); bg.gain.exponentialRampToValueAtTime(0.5, t + d + 0.01); bg.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.8); b.connect(f); f.connect(bg); bg.connect(c.destination); b.start(t + d); b.stop(t + d + 0.9); }
    // air: a rising rush that takes over once you are out into the blue
    const a = noiseSrc(c, 4); a.loop = true; const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.setValueAtTime(600, t + 6); hp.frequency.linearRampToValueAtTime(2400, t + T_END); hp.Q.value = 0.6;
    const ag = c.createGain(); ag.gain.setValueAtTime(0.0001, t + 6); ag.gain.exponentialRampToValueAtTime(0.35, t + 11); ag.gain.setValueAtTime(0.35, t + T_END - 1); ag.gain.exponentialRampToValueAtTime(0.0001, t + T_END);
    a.connect(hp); hp.connect(ag); ag.connect(c.destination); a.start(t + 6); a.stop(t + T_END + 0.1);
  }

  // The whole flight is one picture worked out per pixel: the inside of the rocket (blown-up vinyl in gores, lit by the window), its round
  // window with a fat yellow rim, and through it: the stair void falling past, faster and faster (grey, like the void itself); then the stairs
  // break up, the blocks coming apart and tumbling away below you; colour seeps in, the grey turns to blue, and white air rushes past the glass.
  const FLY = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform float uT; out vec4 o;
  float hash1(float n){ return fract(sin(n) * 43758.5453); }
  float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
  float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // the stair void, simplified: a landing in every cell, a slanted flight in most, columns at the corners running all the way up
  float vbase(vec3 p){
    vec3 c = vec3(44.0, 16.0, 44.0), id = floor(p / c), q = p - (id + 0.5) * c; float h = hash3(id);
    float d = sdBox(q - vec3(0.0, -7.0, 0.0), vec3(7.0, 0.7 + 3.5 * step(0.6, h), 7.0));
    if (h > 0.3) d = min(d, sdBox(vec3(q.x, q.y - q.z * 0.36 + 0.5, q.z), vec3(1.5 + 3.5 * hash3(id + 3.0), 0.5, 14.0)));
    vec3 k = vec3(abs(q.x) - 22.0, q.y, abs(q.z) - 22.0);
    d = min(d, sdBox(k, vec3(2.6, 9.0, 2.6)));
    if (hash3(id + 7.0) > 0.5) d = min(d, sdBox(q - vec3(0.0, 5.0, 22.0), vec3(22.0, 1.1, 1.6)));
    return d;
  }
  // the same, coming apart: cut into chunks, each one shoved, turned and dropped away on its own (k: 0 whole, 1 gone)
  float vmap(vec3 p, float k){
    if (k <= 0.0) return vbase(p);
    const float CS = 7.0; vec3 cid = floor(p / CS), cc = (cid + 0.5) * CS;
    float h = hash3(cid), h2 = hash3(cid + 11.0), h3 = hash3(cid + 23.0);
    float kk = clamp(k * (0.6 + 0.8 * h), 0.0, 1.5);
    vec3 off = vec3((h2 - 0.5) * 9.0 * kk, -(2.0 + 16.0 * h) * kk * kk, (h3 - 0.5) * 9.0 * kk);
    vec3 lp = p - cc - off; lp.xz *= rot(kk * (h - 0.5) * 2.5); lp.xy *= rot(kk * (h2 - 0.5) * 2.0);
    float d = max(vbase(cc + lp), sdBox(lp, vec3(CS * 0.5 * (1.0 - 0.45 * kk))));
    return d + max(kk - 0.5, 0.0) * 6.0 * step(0.7, h);   // some chunks are simply gone
  }
  vec3 voidView(vec3 ro, vec3 rd, float k, vec3 fogc){
    float t = 0.5; float hit = 0.0;
    for (int i = 0; i < 72; i++){ float d = vmap(ro + rd * t, k); if (d < 0.02 * t){ hit = 1.0; break; } t += clamp(d * 0.75, 0.05, k > 0.0 ? 2.5 : 8.0); if (t > 320.0) break; }
    vec3 col = fogc;
    if (hit > 0.5){
      vec3 p = ro + rd * t; vec2 e = vec2(0.06, 0.0);
      vec3 n = normalize(vec3(vmap(p + e.xyy, k) - vmap(p - e.xyy, k), vmap(p + e.yxy, k) - vmap(p - e.yxy, k), vmap(p + e.yyx, k) - vmap(p - e.yyx, k)));
      float sh = 0.62 + 0.38 * max(dot(n, normalize(vec3(0.3, 0.9, 0.2))), 0.0);
      vec3 c = vec3(0.46) * sh * (0.85 + 0.25 * noise3(p * 0.7));
      col = mix(fogc, c, exp(-t * mix(0.0075, 0.02, clamp(k, 0.0, 1.0))));
    }
    return col;
  }
  void main(){
    vec2 fc = gl_FragCoord.xy, uv = (fc - 0.5 * uRes) / uRes.y;
    float T = uT;
    // the shaking: it only gets worse
    float sk = smoothstep(0.0, 0.8, T) * (0.55 + 0.45 * smoothstep(0.0, 9.0, T)) * (1.0 - smoothstep(13.6, 14.4, T));
    vec2 jit = vec2(hash1(floor(T * 40.0)) - 0.5, hash1(floor(T * 40.0) + 7.0) - 0.5) * 0.012 * sk;
    uv += jit;
    float WR = 0.33, r = length(uv);
    float brk = smoothstep(4.4, 9.4, T);          // the stairs coming apart
    float hue = smoothstep(6.2, 10.0, T);         // colour seeping in
    float blue = smoothstep(8.0, 12.5, T);        // and turning to blue
    float air = smoothstep(8.2, 11.5, T);         // the white air rushing past
    vec3 col, winLight;
    {
      vec2 w = uv / WR;
      vec3 rd = normalize(vec3(1.0, w.y * 0.75 - 0.05, w.x * 0.75));
      // what the empty space out there is: void grey, warming as colour comes, then sky (deeper blue higher up)
      vec3 sky = mix(vec3(0.42, 0.62, 0.88), vec3(0.10, 0.30, 0.72), smoothstep(-0.3, 0.6, rd.y));
      vec3 fogc = mix(vec3(0.085), mix(vec3(0.20, 0.18, 0.16), sky, blue), hue);
      // climbing: slow at first, then faster and faster
      float y = 2.0 + 4.0 * T + 2.6 * T * T + 0.9 * T * T * T * step(6.0, T) * (T - 6.0) / max(T, 1.0);
      vec3 ro = vec3(7.0, y, 22.0);
      vec3 out1 = fogc;
      if (brk < 0.999){
        out1 = voidView(ro, rd, brk, fogc);
        if (T > 2.5) out1 = mix(out1, voidView(ro - vec3(0.0, 0.05 * (6.0 + 5.0 * T), 0.0), rd, brk, fogc), 0.5);   // a little smear the faster it climbs
        out1 = mix(out1, fogc, smoothstep(0.82, 1.0, brk));
      }
      // air: long white streaks tearing down past the glass, and torn wisps of cloud
      float az = atan(rd.z, rd.x), spd = 6.0 + 9.0 * air;
      float lane = floor(az * 26.0), lf = fract(az * 26.0);
      float sy = fract(rd.y * (0.5 + hash1(lane) * 0.8) + T * spd * 0.25 * (0.6 + hash1(lane + 3.0)) + hash1(lane + 9.0));
      float wd = 0.08 + 0.3 * hash1(lane + 5.0);
      float streak = smoothstep(wd, 0.0, abs(lf - 0.5)) * smoothstep(0.0, 0.15, sy) * smoothstep(0.85, 0.2, sy) * step(0.72, hash1(lane + 17.0));
      // and the air itself, torn into long white wisps streaming down past you
      float wisp = smoothstep(0.48, 0.82, fbm(vec3(rd.z * 2.6 + 1.3, rd.y * 0.32 + T * spd * 0.22, T * 0.25)));
      float wisp2 = smoothstep(0.55, 0.9, fbm(vec3(rd.z * 6.0, rd.y * 0.6 + T * spd * 0.45, 4.0)));
      out1 = mix(out1, vec3(1.0), clamp(streak * 0.45 + wisp * 0.75 + wisp2 * 0.5, 0.0, 1.0) * air);
      winLight = mix(vec3(0.30), mix(vec3(0.28, 0.26, 0.22), vec3(0.34, 0.50, 0.75), blue), hue) * (0.8 + 0.2 * air);
      float refl = smoothstep(0.25, 0.0, abs(w.x + w.y * 0.6 - 0.35)) * 0.025;
      col = out1 + refl;
    }
    // the rim and the inside of the rocket
    if (r > WR){
      float rr = (r - WR) / 0.07;
      float gx = uv.x * 2.2, gore = abs(fract(gx / (1.0 + uv.y * uv.y * 0.3) * 1.6) - 0.5);
      float pil = 0.75 + 0.25 * smoothstep(0.5, 0.15, gore), seam = smoothstep(0.03, 0.0, 0.5 - gore);
      vec3 vinyl = vec3(0.86, 0.82, 0.72) * pil * (1.0 - 0.35 * seam);
      float wl = 0.9 / (1.0 + pow(max(r - WR, 0.0) * 4.0, 2.0));
      vec3 light = vec3(0.06, 0.045, 0.035) * (0.6 + 0.6 * smoothstep(0.5, -0.5, uv.y)) + winLight * wl * 0.6 + vec3(0.02, 0.012, 0.01) * sk * hash1(floor(T * 24.0));
      vec3 inside = vinyl * light;
      inside += vec3(1.0, 0.15, 0.08) * smoothstep(0.012, 0.0, length(uv - vec2(0.42, 0.24))) * step(0.5, fract(T * 0.9)) * 2.0;
      float ring = smoothstep(1.0, 0.85, rr), bevel = sin(clamp(rr, 0.0, 1.0) * 3.14159);
      vec3 rim = vec3(0.88, 0.70, 0.10) * (0.12 + 0.5 * bevel * (0.5 + 0.5 * dot(normalize(uv), normalize(vec2(-0.4, 0.8))))) + winLight * 0.25 * bevel;
      col = mix(inside, rim, ring);
    }
    // colourless while you are still in the void, as everything there is; colour comes back as it falls apart
    col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, hue);
    col *= 1.0 - smoothstep(0.35, 1.1, length(uv)) * 0.6;
    col *= smoothstep(0.0, 0.8, T);
    col = mix(col, vec3(1.0), smoothstep(13.4, 14.6, T));
    col = col / (1.0 + col * 0.35);
    o = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
  }`;
  // The three shots before you are inside, one picture worked out per pixel like the flight: (1) close by the foot of the rocket in the dark
  // void, the burn catching, smoke rolling out over the landing at you; (2) alongside it, climbing with it, the stairs streaming down behind;
  // (3) from high up, straight down the stairwell it goes up: its fire coming up out of the dark at you, the stairs breaking up and falling
  // away below it, one after another, until it is on you. The void keeps its grey; only the rocket and its fire have colour.
  const EXT = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform float uT; out vec4 o;
  float hash1(float n){ return fract(sin(n) * 43758.5453); }
  float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
  float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
  float sdBox2(vec2 p, vec2 b){ vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // the stair void (the same as seen from inside: a landing in every cell, a slanted flight in most, columns at the corners)
  float vbase(vec3 p){
    vec3 c = vec3(44.0, 16.0, 44.0), id = floor(p / c), q = p - (id + 0.5) * c; float h = hash3(id);
    float d = sdBox(q - vec3(0.0, -7.0, 0.0), vec3(7.0, 0.7 + 3.5 * step(0.6, h), 7.0));
    if (h > 0.3) d = min(d, sdBox(vec3(q.x, q.y - q.z * 0.36 + 0.5, q.z), vec3(1.5 + 3.5 * hash3(id + 3.0), 0.5, 14.0)));
    vec3 k = vec3(abs(q.x) - 22.0, q.y, abs(q.z) - 22.0);
    d = min(d, sdBox(k, vec3(2.6, 9.0, 2.6)));
    if (hash3(id + 7.0) > 0.5) d = min(d, sdBox(q - vec3(0.0, 5.0, 22.0), vec3(22.0, 1.1, 1.6)));
    return d;
  }
  const float TA = 2.7, TB = 5.5, TC = ${T_PRE.toFixed(2)};   // where each shot ends
  float rkY(float t){ float s = max(t - 1.75, 0.0); return 2.0 * s * s + 1.6 * s * s * s; }   // the height of its foot
  float gT, gY, gIgn; vec3 gRk;
  // the rocket as it is in the void: a lathe-turned body (radius at height y), bulging a little in its eight gores, four fins, the window
  float rkR(float y){ float r = 1.05 + 0.33 * sin(clamp(y / 2.6, 0.0, 1.0) * 1.5708) - 0.16 * smoothstep(2.6, 4.7, y); float u = clamp((y - 4.7) / 2.5, 0.0, 1.0); return r * sqrt(max(1.0 - u * u, 0.0)); }
  float sdRocket(vec3 p, out float mid){
    float th = atan(p.z, p.x), y = clamp(p.y, 0.0, 7.2);
    float r = rkR(y) * (1.0 + 0.045 * pow(abs(sin(th * 4.0)), 0.6));
    float d = max((length(p.xz) - r) * 0.8, max(-p.y, p.y - 7.2));
    mid = p.y >= 5.2 ? 1.0 : (p.y < 0.5 ? 2.0 : 0.0);
    vec2 q = abs(rot(0.785398) * p.xz); vec2 fq = vec2(max(q.x, q.y), min(q.x, q.y));   // the fins, folded into one
    float f2 = max(sdBox2(vec2(fq.x - 1.75, p.y - 1.3), vec2(0.6, 1.3)), dot(vec2(fq.x, p.y) - vec2(2.2, 0.9), vec2(0.884, 0.468)));
    float df = max(f2, fq.y - 0.09);
    if (df < d){ d = df; mid = 3.0; }
    return d;
  }
  // the stairs, and, once the rocket has gone up past them, coming apart: cut into chunks, each shoved out from the well, turned and dropped
  float stairs(vec3 p){
    const float CS = 7.0; vec3 cid = floor(p / CS), cc = (cid + 0.5) * CS;
    float h = hash3(cid), h2 = hash3(cid + 11.0), h3 = hash3(cid + 23.0);
    float lead = 46.0 * smoothstep(TA, TB + 0.5, gT);   // from alongside on, the stairs start to go a little before it reaches them
    float kk = clamp((gY - cc.y - 6.0 + lead - 18.0 * h) / 24.0, 0.0, 1.4), d;
    if (kk <= 0.0) d = vbase(p);
    else {
      vec2 ou = cc.xz / max(length(cc.xz), 1.0);
      vec3 off = vec3((ou.x * 5.0 + (h2 - 0.5) * 5.0) * kk, -(2.0 + 20.0 * h) * kk * kk, (ou.y * 5.0 + (h3 - 0.5) * 5.0) * kk);
      vec3 lp = p - cc - off; lp.xz *= rot(kk * (h - 0.5) * 2.5); lp.xy *= rot(kk * (h2 - 0.5) * 2.0);
      d = max(vbase(cc + lp), sdBox(lp, vec3(CS * 0.5 * (1.0 - 0.45 * kk))));
      d += max(kk - 0.55, 0.0) * 8.0 * step(0.6, h);   // some are simply gone
    }
    d = max(d, 9.0 - length(p.xz));                                          // the well it goes up
    return min(d, sdBox(p - vec3(0.0, -0.6, 0.0), vec3(8.0, 0.6, 8.0)));     // the landing it stands on
  }
  float gM;
  float map(vec3 p){ float mid, dr = sdRocket(p - gRk, mid), ds = stairs(p); if (dr < ds){ gM = 10.0 + mid; return dr; } gM = 0.0; return ds; }
  float flick(){ return 0.86 + 0.14 * sin(gT * 53.0) * sin(gT * 31.0 + 1.0) + 0.12 * (hash1(floor(gT * 30.0)) - 0.5); }
  vec3 FL = vec3(1.0, 0.56, 0.26);
  vec3 fLight(vec3 p){ vec3 L = gRk + vec3(0.0, -1.3, 0.0) - p; float d2 = dot(L, L); return FL * gIgn * flick() * 4.0 / (1.0 + d2 * 0.35); }
  bool cyl(vec3 ro, vec3 rd, float R, float y0, float y1, out float t0, out float t1){
    vec2 oc = ro.xz - gRk.xz, dz = rd.xz; float a = dot(dz, dz), b = dot(oc, dz), c = dot(oc, oc) - R * R;
    t0 = -1e9; t1 = 1e9;
    if (a < 1e-7){ if (c > 0.0) return false; }
    else { float h = b * b - a * c; if (h < 0.0) return false; h = sqrt(h); t0 = (-b - h) / a; t1 = (-b + h) / a; }
    if (abs(rd.y) > 1e-6){ float ta = (y0 - ro.y) / rd.y, tb = (y1 - ro.y) / rd.y; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); }
    else if (ro.y < y0 || ro.y > y1) return false;
    return t1 > t0;
  }
  // smoke: rolling out over the landing from under it, and a trail left up the well behind it
  float smokeD(vec3 p){
    vec3 q = p - vec3(gRk.x, 0.0, gRk.z); float rad = length(q.xz), age = max(gT - 0.35, 0.0);
    float sp = 1.5 + 8.0 * (1.0 - exp(-age * 0.8));
    float pad = smoothstep(sp, sp - 3.5, rad) * smoothstep(0.8 + 1.8 * smoothstep(0.0, 3.0, age), 0.0, q.y) * smoothstep(-0.1, 0.3, q.y);
    float tr = min(1.1 + 0.4 * sqrt(max(gY - q.y, 0.0)), 7.0);
    float trail = smoothstep(tr, tr * 0.25, rad) * step(0.4, q.y) * step(q.y, gY - 0.3) * 0.6 * exp(-max(gY - q.y, 0.0) / 150.0);
    float m = max(pad, trail); if (m < 0.002) return 0.0;
    vec3 fl = q * 0.42 + vec3(0.0, -gT * 0.7, 0.0) - vec3(q.x, 0.0, q.z) / max(rad, 0.5) * age * 0.9;
    return m * smoothstep(0.38, 0.75, fbm(fl) + 0.15 * m) * gIgn * 0.55;
  }
  vec4 smoke(vec3 ro, vec3 rd, float tmax){
    float t0, t1; if (!cyl(ro, rd, 13.0, -0.2, max(gY, 5.0), t0, t1)) return vec4(0.0, 0.0, 0.0, 1.0);
    t0 = max(t0, 0.0); t1 = min(t1, tmax); if (t1 <= t0) return vec4(0.0, 0.0, 0.0, 1.0);
    float dt = (t1 - t0) / 36.0, t = t0 + dt * hash1(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + gT), tr = 1.0; vec3 acc = vec3(0.0);
    for (int i = 0; i < 36; i++){
      vec3 p = ro + rd * t; float d = smokeD(p);
      if (d > 0.002){ float a = 1.0 - exp(-d * dt * 0.8); acc += tr * a * (vec3(0.025) + fLight(p) * 0.28); tr *= 1.0 - a; if (tr < 0.02) break; }
      t += dt;
    }
    return vec4(acc, tr);
  }
  // the fire: a white core, yellow, then orange going ragged and thin
  vec3 flame(vec3 ro, vec3 rd, float tmax){
    if (gIgn <= 0.0) return vec3(0.0);
    float L = mix(0.8, 6.0, gIgn) + 9.0 * smoothstep(2.0, 7.0, gT);
    float t0, t1; if (!cyl(ro, rd, 2.0, gY - L, gY + 0.1, t0, t1)) return vec3(0.0);
    t0 = max(t0, 0.0); t1 = min(t1, tmax); if (t1 <= t0) return vec3(0.0);
    float dt = (t1 - t0) / 28.0, t = t0 + dt * hash1(dot(gl_FragCoord.xy, vec2(7.13, 3.71)) + gT * 3.0); vec3 e = vec3(0.0);
    for (int i = 0; i < 28; i++){
      vec3 q = ro + rd * t - gRk; float u = clamp(-q.y / L, 0.0, 1.0), rad = length(q.xz), R = 0.8 + 0.65 * u;
      float nz = noise3(vec3(q.x * 1.7, q.y * 0.9 + gT * 38.0, q.z * 1.7));
      float dens = exp(-pow(rad / R, 2.0) * (2.2 + 2.0 * nz)) * pow(1.0 - u, 1.4) * (0.45 + 0.9 * nz);
      float core = exp(-pow(rad / (R * 0.42), 2.0) * 3.0) * pow(1.0 - u, 3.0);
      e += (mix(vec3(1.0, 0.40, 0.09), vec3(1.0, 0.76, 0.36), 1.0 - u) * dens * 2.3 + vec3(1.0, 0.95, 0.86) * core * 5.0) * dt;
      t += dt;
    }
    return e * gIgn * flick();
  }
  vec3 render(vec2 uv, float t){
    gT = t; gY = rkY(t);
    const float HC = 420.0;   // shot 3: the camera's height up the well; the rocket comes up from 170 m below it to the lens
    if (t >= TB){ float u = clamp((t - TB) / (TC - 0.15 - TB), 0.0, 1.0); gY = HC - 7.2 - 2.0 - 170.0 * (1.0 - pow(u, 1.7)); }
    gIgn = smoothstep(0.30, 1.30, t) * mix(step(0.4, hash1(floor(t * 22.0))), 1.0, smoothstep(0.55, 1.0, t));   // it splutters, then catches
    float shk = gIgn * (t < TA ? 0.05 * (1.0 - smoothstep(1.8, 2.6, t)) : 0.0);
    gRk = vec3((noise3(vec3(t * 23.0, 1.0, 0.0)) - 0.5) * shk, gY, (noise3(vec3(t * 23.0, 7.0, 0.0)) - 0.5) * shk);
    vec3 ro, ta, up = vec3(0.0, 1.0, 0.0); float fl, roll = 0.0;
    if (t < TA){          // 1: by its foot, low, looking up a little
      float s = t / TA; ro = vec3(-6.4, 0.9, -7.2) + vec3(0.5, 0.1, 0.5) * s; ta = vec3(gRk.x, 0.6 + gY * 0.9, gRk.z); fl = 1.6;
    } else if (t < TB){   // 2: alongside, climbing with it
      float s = t - TA, a = -1.95 + 0.10 * s; ro = gRk + vec3(cos(a) * 8.6, 1.3 + 0.25 * s, sin(a) * 8.6); ta = gRk + vec3(0.0, 3.6, 0.0); fl = 1.15; roll = 0.05 * sin(s * 1.2 + 0.4);
    } else {              // 3: high up the well, looking straight down it
      ro = vec3(3.0, HC, 2.3); ta = vec3(0.7, HC - 60.0, 0.5); up = vec3(0.0, 0.0, 1.0); fl = 1.25;
    }
    vec3 cw = normalize(ta - ro), cu = normalize(cross(cw, up)), cv = cross(cu, cw);
    uv = rot(roll) * uv;
    vec3 rd = normalize(uv.x * cu + uv.y * cv + fl * cw);
    float tt = 0.05; bool hit = false;
    for (int i = 0; i < 120; i++){ float d = map(ro + rd * tt); if (d < 0.0012 * tt){ hit = true; break; } tt += clamp(d * 0.75, 0.01, 7.0); if (tt > 900.0) break; }
    vec3 fogc = vec3(0.004), col = fogc;
    if (hit){
      vec3 p = ro + rd * tt; float m = gM; vec2 e = vec2(0.002 + 0.001 * tt, 0.0);
      vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
      vec3 L = normalize(gRk + vec3(0.0, -1.3, 0.0) - p), V = -rd;
      vec3 amb = vec3(0.05) * (0.4 + 0.6 * max(dot(n, normalize(vec3(0.3, 0.9, 0.2))), 0.0));
      vec3 lit = amb + fLight(p) * max(dot(n, L), 0.0);
      if (m < 5.0){
        col = vec3(0.46) * (0.85 + 0.25 * noise3(p * 0.7)) * lit;
      } else {
        float mid = m - 10.0; vec3 lp = p - gRk;
        vec3 alb = mid == 1.0 ? vec3(0.82, 0.27, 0.16) : (mid == 2.0 ? vec3(0.86, 0.80, 0.68) : (mid == 3.0 ? vec3(0.86, 0.38, 0.10) : vec3(0.93, 0.90, 0.82)));
        float wd = length(vec2(lp.x, lp.y - 3.9));
        if (lp.z < -0.6 && wd < 0.66){ alb = wd < 0.5 ? vec3(0.20, 0.30, 0.32) : vec3(0.88, 0.72, 0.10); }
        float sp = pow(max(dot(reflect(-L, n), V), 0.0), 24.0) * 0.35;
        col = alb * (lit + vec3(0.035) * max(dot(n, V), 0.0)) + (FL * gIgn * 0.4 + vec3(0.03)) * sp;   // and a little light from where we stand, so it never goes black
      }
      col = mix(fogc, col, exp(-tt * (t < TB ? 0.012 : 0.0055)));
    }
    // the glow of the fire in the air round it
    { vec3 Lp = gRk + vec3(0.0, -1.5, 0.0); float tc = clamp(dot(Lp - ro, rd), 0.0, tt); float dd = length(ro + rd * tc - Lp);
      col += FL * gIgn * flick() * 0.16 / (1.0 + dd * dd * 0.45) * exp(-tc * 0.002); }
    vec4 sm = smoke(ro, rd, tt); col = col * sm.a + sm.rgb;
    col += flame(ro, rd, tt) * (0.35 + 0.65 * sm.a) * exp(-tt * 0.0015);
    return col;
  }
  void main(){
    vec2 fc = gl_FragCoord.xy, uv = (fc - 0.5 * uRes) / uRes.y;
    float T = uT;
    // the camera shakes with the burn: hard close to it, a tremor alongside, and up the well more and more as it comes at you
    float sk = T < TA ? smoothstep(0.3, 1.2, T) * 0.010 : (T < TB ? 0.004 : 0.0015 + 0.014 * smoothstep(TC - 1.3, TC, T));
    uv += (vec2(hash1(floor(T * 40.0)), hash1(floor(T * 40.0) + 7.0)) - 0.5) * sk;
    vec3 col = render(uv, T);
    if (T >= TA && T < TB) col = 0.5 * (col + render(uv, T - 0.022));   // a little shutter: the stairs smear past, the rocket stays sharp
    // a print of it: wide, darker at the corners, grain
    float bar = 0.5 * min(1.0, uRes.x / uRes.y / 2.35);
    col *= 1.0 - smoothstep(0.35, 1.1, length(uv)) * 0.55;
    col *= smoothstep(0.0, 0.25, T);
    col = mix(col, vec3(1.0, 0.96, 0.9), smoothstep(TC - 0.35, TC - 0.05, T));   // it is on you: white
    col = col / (1.0 + col * 0.35);
    col += (hash1(dot(fc, vec2(12.9898, 78.233)) + fract(T * 7.31) * 61.0) - 0.5) * 0.02;
    col *= step(abs(uv.y), bar);
    o = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
  }`;

  window.__rk = { RK, launch, liveFilm, FLY, EXT, T_PRE };   // a handle for testing from the console
})();
