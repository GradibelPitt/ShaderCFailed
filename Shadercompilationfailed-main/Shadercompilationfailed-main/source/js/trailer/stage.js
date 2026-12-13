// A stage: one of the game's real pages, running inside the trailer.
// The page is fetched, and written into an <iframe> exactly as it is, with two things done first (in the frame, never in the game's files):
//   1. its clock belongs to the trailer: requestAnimationFrame, performance.now, Date.now, setTimeout and setInterval all run on a time
//      the director steps (so a shot can run slow, stand still, or be filmed frame by frame and come out the same every time);
//   2. its three.js import goes through js/trailer/three-cine.js, which hands the level's camera to the director.
// The level's saves are not touched (it gets a storage of its own, in memory), it makes no sound, and it cannot leave for another page.
// The camera: the director freezes it. While a stage's camera is "held", whatever the level writes to camera.position / quaternion / fov is
// kept aside and what everything reads is the director's pose, so reflections, fog and shader uniforms all follow the film camera.

const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
// camera basis from eye, target and roll (three.js convention: the camera looks down its own -Z, +Y up)
export function basis(eye, at, roll = 0, up = [0, 1, 0]) {
  const f = V.norm(V.sub(at, eye)); let r = V.cross(f, up); if (V.len(r) < 1e-5) r = [1, 0, 0]; r = V.norm(r); let u = V.cross(r, f);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll); const r2 = V.add(V.mul(r, c), V.mul(u, s)); u = V.add(V.mul(u, c), V.mul(r, -s)); r = r2; }
  return { f, r, u };
}
export function quatFromBasis(r, u, f) { // columns: right, up, -forward
  const m00 = r[0], m10 = r[1], m20 = r[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = -f[0], m12 = -f[1], m22 = -f[2];
  const tr = m00 + m11 + m22; let x, y, z, w;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s; }
  return [x, y, z, w];
}
export { V };

function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function memStorage(seed) {
  const m = new Map(Object.entries(seed || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: (i) => [...m.keys()][i] || null, get length() { return m.size; } };
}

export class Stage {
  constructor(name, url, opts = {}) {
    this.name = name; this.url = url; this.opts = opts; this.now = 1000; this.raf = new Map(); this.rafId = 1; this.timers = new Map(); this.timerId = 1;
    this.cams = []; this.renderers = []; this.scenes = []; this.errors = []; this.cam = null; this.pose = null; this.ready = false; this.frames = 0;
    this.pre = null;   // called before each of the level's frames (the adapter moves the player, sets things off)
  }
  async load(host) {
    let html = await (await fetch((this.opts.base || '') + this.url, { cache: 'no-store' })).text();
    const f = this.frame = document.createElement('iframe'); f.className = 'stage'; f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true'); host.appendChild(f);
    const w = this.w = f.contentWindow; w.__stage = this;
    // the level's three.js goes through the trailer's wrapper; its fonts are not needed
    html = html.replace(/"three"\s*:\s*"[^"]+"/, '"three":"' + new URL('js/trailer/three-cine.js', location.href).href + '"');
    html = html.replace(/<link[^>]+fonts\.googleapis[^>]*>/g, '');
    if (this.opts.level) html = html.replace(/data-level="[^"]*"/, 'data-level="' + this.opts.level + '"');
    const boot = '<script>parent.__cineInstall(window)</' + 'script><style>' + (this.opts.css || '') + '</style>';
    // the page's own files (js/, css/, img/, models/) come from the same folder the page did: the trailer's copy of the game, not the game being worked on
    const base = this.opts.base ? '<base href="' + new URL(this.opts.base, location.href).href + '">' : '';
    html = html.replace(/<head>/i, '<head>' + base + boot);
    window.__cineInstall = (win) => this.install(win);
    if (this.opts.hash || this.opts.search) { this._url = location.href; history.replaceState(null, '', location.pathname + (this.opts.search ? (location.search ? location.search + '&' : '?') + this.opts.search : location.search) + (this.opts.hash || '')); }   // some pages read the address for a way in (#nointro, #collapse); put back by unhash() once the level is up
    const d = w.document; d.open(); d.write(html); d.close();
    f.addEventListener('load', () => { if (this.w.__stage !== this) this.errors.push('the page left for ' + (() => { try { return this.frame.contentWindow.location.href; } catch (e) { return '?'; } })()); });
    return this;
  }
  install(w) {
    if (w.__cine) return; const S = this;
    w.__cine = { cams: this.cams, renderers: this.renderers, scenes: this.scenes, stage: this };
    w.requestAnimationFrame = (cb) => { const id = S.rafId++; S.raf.set(id, cb); return id; };
    w.cancelAnimationFrame = (id) => { S.raf.delete(id); };
    try { w.performance.now = () => S.now; } catch (e) {}
    const D0 = 1796000000000; w.Date.now = () => D0 + S.now;
    w.setTimeout = (fn, ms, ...a) => { const id = S.timerId++; S.timers.set(id, { t: S.now + Math.max(0, +ms || 0), fn, a }); return id; };
    // (js/glitch.js decides for itself when the world fails to compile, on a timer: not in the film. The director sets window.SCF_GB.)
    w.setInterval = (fn, ms, ...a) => { const id = S.timerId++; if (typeof fn === 'function' && /menuFlicker/.test(String(fn))) return id; S.timers.set(id, { t: S.now + Math.max(1, +ms || 0), fn, a, every: Math.max(1, +ms || 0) }); return id; };
    w.clearTimeout = w.clearInterval = (id) => { S.timers.delete(id); };
    w.Math.random = mulberry(this.opts.seed || 20261203);
    const def = (o, k, v) => { try { Object.defineProperty(o, k, { configurable: true, get: () => v }); } catch (e) {} };
    def(w, 'localStorage', memStorage(this.opts.storage)); def(w, 'sessionStorage', memStorage());
    def(w, 'devicePixelRatio', 1);   // one level pixel for one film pixel: the frame is made the size of the film
    // silent: the trailer has its own score. Every AudioContext a level opens stays suspended; media elements never start.
    for (const k of ['AudioContext', 'webkitAudioContext']) { const R = w[k]; if (!R) continue;
      w[k] = class extends R { constructor(o) { super(o); try { super.suspend(); } catch (e) {} } resume() { return Promise.resolve(); } get state() { return S.opts.audioState || 'suspended'; } }; }
    try { w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); }; } catch (e) {}
    try { w.Element.prototype.requestPointerLock = function () { return Promise.resolve(); }; } catch (e) {}
    // some pages pause while the mouse is not theirs (opts.lock: they are told it is, by their own main canvas; set on the prototype, where js/mouse.js reads it)
    if (this.opts.lock) { try { Object.defineProperty(w.Document.prototype, 'pointerLockElement', { configurable: true, get: () => w.document.getElementById(S.opts.lock === true ? 'c' : S.opts.lock) || w.document.querySelector('canvas') }); } catch (e) {} }
    // every WebGL canvas the page opens is counted (a browser keeps only so many alive at once: see tidy())
    { const g0 = w.HTMLCanvasElement.prototype.getContext; S.glc = new Set(); w.HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (this.id === 'scfInspCv' && /webgl/.test(String(t))) return null;   // (js/inspect.js, the thing held up to your face: not in the film, so it gets no picture of its own and steps aside, and what is picked up is simply taken)
      const c = g0.call(this, t, ...r); if (c && /webgl/.test(String(t))) S.glc.add(this); return c; }; }
    // js/inspect.js again: with it out of the film nothing may wait on it. What a level picks up is taken at once, and nothing is ever "held up close".
    { let insp; try { Object.defineProperty(w, 'SCF_INSPECT', { configurable: true, get: () => insp, set: (v) => { if (v) { v.pickup = (id, o) => { if (o && o.onTaken) o.onTaken(); }; v.view = () => {}; v.busy = () => false; v.after = (fn) => { fn(); }; } insp = v; } }); } catch (e) {} }
    w.addEventListener('error', (e) => { S.errors.push(String(e.message || (e.target && e.target.src) || 'error')); }, true);
    w.addEventListener('unhandledrejection', (e) => { S.errors.push(String(e.reason && e.reason.message || e.reason)); });
    // (the copy carries no sound files: nothing is heard from the levels anyway; anything that asks for one gets the game's)
    { const f0 = w.fetch.bind(w), B = this.opts.base; if (B) w.fetch = (u, o) => { try { const a = new URL(typeof u === 'string' ? u : u.url, w.document.baseURI).href; if (a.includes('/' + B + 'audio/')) return f0(a.replace('/' + B + 'audio/', '/audio/'), o); } catch (e) {} return f0(u, o); }; }
    w.open = () => null; w.alert = w.confirm = w.prompt = () => false;
    if (this.opts.onInstall) this.opts.onInstall(w, this);
  }
  unhash() { if (this._url) { history.replaceState(null, '', this._url); this._url = null; } }
  // Chrome keeps sixteen WebGL pictures alive in one tab and drops the oldest when a seventeenth opens. The film needs one each for a dozen
  // levels and one for itself, so anything a level opened only to ask a question (a canvas that never went into its page) is closed again.
  tidy() { let n = 0; for (const c of this.glc || []) { if (c.isConnected) { n++; continue; } try { const g = c.getContext('webgl2') || c.getContext('webgl'); const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {} this.glc.delete(c); } return n; }
  // the level is finished with: its pictures are given back
  close() { for (const c of this.glc || []) { try { const g = c.getContext('webgl2') || c.getContext('webgl'); const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {} } this.raf.clear(); this.timers.clear(); try { this.frame.remove(); } catch (e) {} this.closed = true; }
  // one frame of the level, dt seconds on
  step(dt) {
    this.now += dt * 1000; const w = this.w;
    for (let guard = 0; guard < 200; guard++) {   // timers that have come due, in order
      let best = null, bid = 0; for (const [id, T] of this.timers) if (T.t <= this.now && (!best || T.t < best.t)) { best = T; bid = id; }
      if (!best) break;
      if (best.every) best.t += best.every; else this.timers.delete(bid);
      try { typeof best.fn === 'function' ? best.fn.apply(w, best.a) : w.eval(String(best.fn)); } catch (e) { this.errors.push('timer: ' + (e && e.message)); }
    }
    if (this.pre) { try { this.pre(dt, this); } catch (e) { this.errors.push('pre: ' + (e && e.message)); } }
    const cbs = this.raf; this.raf = new Map();
    for (const cb of cbs.values()) { try { cb(this.now); } catch (e) { this.errors.push('frame: ' + (e && e.stack || e)); } }
    this.frames++;
  }
  // run the level on without drawing it (to get past an opening, or to where something happens)
  blind(on) { for (const r of this.renderers) { if (on && !r.__render) { r.__render = r.render; r.render = function () {}; } else if (!on && r.__render) { r.render = r.__render; r.__render = null; } }
    const w = this.w; if (this.pose && this.pose.engine) { if (on && !w.__render) { w.__render = w.render; w.render = function () {}; } else if (!on && w.__render) { w.render = w.__render; w.__render = null; } } }
  skip(seconds, dt = 1 / 30) { this.blind(true); try { for (let t = 0; t < seconds; t += dt) this.step(dt); } finally { this.blind(false); } }
  /* ---- the film camera ---- */
  hold(cam) {   // take a three.js camera away from the level
    if (!cam || cam.__held) { this.cam = cam || this.cam; return; }
    const pose = this.pose = { on: false, p: [0, 0, 0], q: [0, 0, 0, 1], fov: cam.fov, g: { x: cam.position.x, y: cam.position.y, z: cam.position.z, _x: cam.quaternion._x, _y: cam.quaternion._y, _z: cam.quaternion._z, _w: cam.quaternion._w, fov: cam.fov } };
    ['x', 'y', 'z'].forEach((k, i) => Object.defineProperty(cam.position, k, { configurable: true, enumerable: true, get: () => (pose.on ? pose.p[i] : pose.g[k]), set: (v) => { pose.g[k] = v; } }));
    ['_x', '_y', '_z', '_w'].forEach((k, i) => Object.defineProperty(cam.quaternion, k, { configurable: true, enumerable: true, get: () => (pose.on ? pose.q[i] : pose.g[k]), set: (v) => { pose.g[k] = v; } }));
    Object.defineProperty(cam, 'fov', { configurable: true, enumerable: true, get: () => (pose.on ? pose.fov : pose.g.fov), set: (v) => { pose.g.fov = v; } });
    cam.__held = true; this.cam = cam;
  }
  // the checkerboard rooms, the stair void and the field are drawn by the game's own small engine (js/engine.js), not three.js: there the
  // camera is a function, camera(), giving eye / forward / up, and the lens is persp(). Both are wrapped (in the frame only).
  holdEngine() {
    const w = this.w; if (this.pose) return; const pose = this.pose = { on: false, engine: true, p: [0, 0, 0], fov: 70 };
    const cam0 = w.camera, persp0 = w.persp;
    w.camera = function () { const C = cam0(); if (pose.on) { C.eye = pose.p; C.F = pose.b.f; C.U = pose.b.u; } return C; };
    w.persp = function (fovy, asp, n, f) { return persp0(pose.on ? pose.fov * Math.PI / 180 : fovy, asp, n, f); };
  }
  // eye, at: [x,y,z]; fov in degrees (vertical); roll in radians. null lets the level have its camera back.
  shoot(eye, at, fov, roll) {
    const pose = this.pose; if (!pose) return;
    if (pose.engine) { if (!eye) { pose.on = false; return; } pose.b = basis(eye, at, roll || 0); pose.p = eye; pose.fov = fov || 70; pose.on = true; return; }
    if (!eye) { if (pose.on) { pose.on = false; this.cam.updateProjectionMatrix(); } return; }
    const b = basis(eye, at, roll || 0); pose.p = eye; pose.q = quatFromBasis(b.r, b.u, b.f); pose.b = b;
    const f = fov || pose.g.fov, ch = !pose.on || f !== pose.fov; pose.fov = f; pose.on = true; if (ch) this.cam.updateProjectionMatrix();
  }
  show(v, z) { this.frame.style.visibility = v ? 'visible' : 'hidden'; if (z !== undefined) this.frame.style.zIndex = z; }
}
