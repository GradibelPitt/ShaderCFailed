// DRIVE.EXE: a little game on the hub computer (Lucid 95, js/pcos.js), user 2026-12-16.
// An endless three-lane drive, all pixels: the camera sits close behind the car and the road runs away over the curve of the world
// (a 3D road shown the 2D way: every screen row is solved for its distance on a bent ground, z^2/2R below the flat), out over the
// level-select field, with red fences on both sides. Left / right (or A / D) change lanes. Coins lie in lines on the road; logs come
// rolling down a lane at you, hay bales and wooden barriers stand in others: change to a clear lane. Hit something and the run ends;
// Space or a click drives again. There is no end and no top speed change: you just keep going and keep collecting.
// The car is the Moon Station's airport tug (moonstation.js, "the car"), seen from behind: white body, blue side stripe, orange bonnet,
// black tyres, red tail lamps, tow hitch, open seat, amber beacon on its mast, mirrors on arms. (A hint for later: user, not explained.)
// Nothing here is text but the name on the title and the numbers: keys are shown as pictures of keys (user rule 2026-12-10).
// pcos.js calls window.SCF_PCDRIVE(W8, canvas) from its desktop icon; W8 is the Lucid 95 window (onKey / onKeyUp / onClose).
(function () {
  const W = 320, H = 240;                       // the game's own pixels; the canvas is blown up by a whole number, crisp
  const F = 230, CH = 3.4, CB = 6.5, RC = 180;  // focal length (px), camera height and distance behind the car (m), radius of the world's bend (m)
  const HY = 40;                                // where the horizon would be if the ground were flat
  const ZH = Math.sqrt(2 * RC * CH);            // the farthest ground you can see before it bends away
  const YH = HY + F * (CH / ZH + ZH / (2 * RC)); // and where that is on the screen
  const LANE = 2.2, ROAD = LANE * 1.5, FENCE = ROAD + 1.15;
  const SPEED = 20, ROLL = 10, ROW = 18;        // m/s forward; how fast a log rolls at you; metres between rows of things
  const PPM = 35;                               // the sprites are drawn at this many pixels a metre (the car, at its distance, is about 1:1)

  const pal = {
    sky: ['#2b6fb3', '#3a7ec0', '#4a8dc9', '#5f9fd1', '#76b2d8', '#8fc3dc', '#a6d2df'],
    haze: [166, 210, 223],
    g1: [74, 142, 34], g2: [92, 160, 44], tuft: [58, 118, 26],
    road1: [104, 104, 110], road2: [96, 96, 102], shoulder: [150, 132, 96], line: [236, 236, 228],
    fence: '#c4262b', fenceD: '#8a181c', fenceL: '#e8565a',
  };
  const mix = (a, b, t) => 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  const hash = (n) => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };

  // ------------------------------------------------------------------ sprites, drawn once in metres (x from the middle, y up from the ground)
  function sprite(wm, hm, draw, ppm) {
    ppm = ppm || PPM;
    const c = document.createElement('canvas'); c.width = Math.ceil(wm * ppm); c.height = Math.ceil(hm * ppm);
    const x = c.getContext('2d');
    const R = (x0, y0, x1, y1, col) => { x.fillStyle = col; const a = Math.round((x0 + wm / 2) * ppm), b = Math.round((hm - y1) * ppm), cc = Math.round((x1 + wm / 2) * ppm), d = Math.round((hm - y0) * ppm); x.fillRect(a, b, Math.max(1, cc - a), Math.max(1, d - b)); };
    const P = (px, py, col) => { x.fillStyle = col; x.fillRect(px, py, 1, 1); };   // one pixel, in pixels
    draw(R, P, x, c.width, c.height);
    return c;
  }
  // the tug from behind; f = 0..3 tyre tread frame, b = beacon lit
  function carSprite(f, b) {
    return sprite(1.96, 2.06, (R, P, x, cw, chh) => {
      // tyres (rear pair, the outer edges show past the body) and the treads, which roll
      for (const s of [-1, 1]) {
        R(s * 0.66 - 0.13, 0, s * 0.66 + 0.13, 0.72, '#151515');
        R(s * 0.66 - 0.13, 0, s * 0.66 + 0.13, 0.04, '#0a0a0a');
        for (let k = 0; k < 6; k++) { const y = ((k * 0.12 + f * 0.03) % 0.72); R(s * 0.66 - 0.12, y, s * 0.66 + 0.12, y + 0.035, '#2e2e2e'); }
        R(s * 0.66 + (s > 0 ? 0.08 : -0.13), 0.06, s * 0.66 + (s > 0 ? 0.13 : -0.08), 0.66, '#262626');   // the tyre's rounded outer wall
      }
      // the frame under the body
      R(-0.6, 0.24, 0.6, 0.43, '#4a4a4e'); R(-0.6, 0.24, 0.6, 0.28, '#333337');
      // black fenders over the tyres
      for (const s of [-1, 1]) { R(s * 0.66 - 0.17, 0.72, s * 0.66 + 0.17, 0.8, '#1d1d1f'); R(s * 0.66 - 0.17, 0.79, s * 0.66 + 0.17, 0.81, '#3a3a3d'); }
      // body: white steel, rounded at the corners, a little darker at the bottom
      R(-0.71, 0.43, 0.71, 0.93, '#d6d8da'); R(-0.71, 0.43, 0.71, 0.49, '#a9abae'); R(-0.69, 0.89, 0.69, 0.93, '#f0f2f4');
      R(-0.71, 0.88, -0.66, 0.93, '#00000000');
      // the blue stripe along both sides, just showing round the back corners
      R(-0.72, 0.56, -0.64, 0.64, '#1d3f9e'); R(0.64, 0.56, 0.72, 0.64, '#1d3f9e');
      R(-0.64, 0.56, -0.6, 0.64, '#5a74c0'); R(0.6, 0.56, 0.64, 0.64, '#5a74c0');
      // tail lamps in chrome rims
      for (const s of [-1, 1]) { R(s * 0.5 - 0.11, 0.8, s * 0.5 + 0.11, 0.94, '#8c8c90'); R(s * 0.5 - 0.085, 0.825, s * 0.5 + 0.085, 0.915, '#d11d1d'); R(s * 0.5 - 0.05, 0.85, s * 0.5 + 0.03, 0.89, '#ff7a6a'); }
      // reflectors low on the back, the tow hitch and its ball
      for (const s of [-1, 1]) R(s * 0.5 - 0.06, 0.5, s * 0.5 + 0.06, 0.55, '#ff9a20');
      R(-0.13, 0.42, 0.13, 0.57, '#6a6a70'); R(-0.13, 0.54, 0.13, 0.57, '#8e8e94'); R(-0.05, 0.36, 0.05, 0.44, '#9c9ca2');
      // the deck the seat stands on
      R(-0.72, 0.93, 0.72, 1.04, '#bfc1c4'); R(-0.72, 1.02, 0.72, 1.04, '#e6e8ea');
      // the orange bonnet, seen over the back panel (the camera is a little above), its dark lip and the dash
      R(-0.69, 1.3, 0.69, 1.54, '#d8661a'); R(-0.69, 1.5, 0.69, 1.54, '#f08a3a'); R(-0.42, 1.44, 0.42, 1.47, '#b85412'); R(-0.69, 1.3, 0.69, 1.32, '#9e4610');
      R(-0.45, 1.33, 0.45, 1.39, '#26262a');
      // mirrors on their arms at the front corners
      for (const s of [-1, 1]) { R(s * 0.66, 1.4, s * 0.88, 1.42, '#1e1e20'); R(s * 0.86, 1.36, s * 0.97, 1.56, '#1e1e20'); R(s * 0.875, 1.39, s * 0.955, 1.53, '#5d7a8e'); }
      // the back panel (white, a dark edge)
      R(-0.7, 1.04, 0.7, 1.34, '#9a9c9f'); R(-0.68, 1.06, 0.68, 1.32, '#dcdee0'); R(-0.68, 1.29, 0.68, 1.32, '#f4f5f6');
      // the seat back and headrest, dark, standing up behind the panel
      R(-0.28, 1.3, 0.28, 1.78, '#1f1f23'); R(-0.24, 1.34, 0.24, 1.74, '#34343a'); R(-0.24, 1.7, 0.24, 1.74, '#4a4a52');
      R(-0.16, 1.8, 0.16, 1.96, '#1f1f23'); R(-0.13, 1.82, 0.13, 1.93, '#3a3a40');
      // the beacon mast on the right and its amber lamp
      R(0.565, 1.34, 0.6, 1.86, '#555559');
      R(0.52, 1.85, 0.65, 2.0, b ? '#ffb11e' : '#c26a08'); R(0.55, 1.88, 0.6, 1.95, b ? '#fff0b0' : '#e08a20'); R(0.51, 1.84, 0.66, 1.86, '#333');
    });
  }
  // a log lying across a lane, bark lines that roll down towards you (frames 0..3)
  function logSprite(f) {
    return sprite(2.3, 0.72, (R) => {
      R(-1.1, 0.02, 1.1, 0.68, '#6b3f1d');
      for (let k = 0; k < 5; k++) { const y = 0.04 + ((k * 0.13 + 0.13 - f * 0.0325) % 0.65); R(-1.1, y, 1.1, y + 0.03, '#4a2a12'); }
      R(-1.1, 0.58, 1.1, 0.68, '#7f4e26'); R(-1.1, 0.02, 1.1, 0.08, '#3e230f');
      // the cut ends, pale, with their rings
      for (const s of [-1, 1]) { R(s * 1.1 - 0.06, 0.06, s * 1.1 + 0.06, 0.64, '#c99a5e'); R(s * 1.1 - 0.03, 0.18, s * 1.1 + 0.03, 0.52, '#a87a42'); R(s * 1.1 - 0.015, 0.3, s * 1.1 + 0.015, 0.4, '#8a5c2a'); }
    });
  }
  const SPR = {};
  function buildSprites() {
    if (SPR.car) return;
    SPR.car = [0, 1, 2, 3].map((f) => carSprite(f, false)); SPR.carB = [0, 1, 2, 3].map((f) => carSprite(f, true));
    SPR.log = [0, 1, 2, 3].map(logSprite);
    SPR.hay = sprite(1.7, 1.0, (R) => {
      R(-0.8, 0, 0.8, 0.96, '#c9a43a'); R(-0.8, 0.9, 0.8, 0.96, '#e8c75a'); R(-0.8, 0, 0.8, 0.06, '#8e7020');
      for (let k = 0; k < 9; k++) { const x = -0.74 + k * 0.18 + hash(k) * 0.06; R(x, 0.1, x + 0.03, 0.86, '#a9862a'); }
      for (const x of [-0.42, 0.42]) R(x - 0.025, 0, x + 0.025, 0.96, '#6b4a1a');
    });
    SPR.bar = sprite(2.1, 1.2, (R) => {
      for (const x of [-0.85, 0.85]) { R(x - 0.05, 0, x + 0.05, 1.1, '#7a5228'); R(x - 0.2, 0, x + 0.2, 0.06, '#5d3d1c'); }
      R(-1.0, 0.62, 1.0, 1.02, '#f2efe6');
      for (let k = 0; k < 7; k++) { const x = -1.0 + k * 0.3; for (let j = 0; j < 4; j++) { const y = 0.62 + j * 0.1; R(x + j * 0.06, y, x + j * 0.06 + 0.14, y + 0.1, '#c42a2a'); } }
      R(-1.0, 0.6, 1.0, 0.64, '#5d3d1c'); R(-1.0, 1.0, 1.0, 1.04, '#5d3d1c');
    });
    // a coin turning: full face, then thinner, edge on
    SPR.coin = [1, 0.75, 0.4, 0.12, 0.4, 0.75].map((wk) => sprite(0.62, 0.62, (R) => {
      const w = 0.28 * wk;
      R(-w, 0.04, w, 0.58, '#b8860b'); R(-w + 0.04 * wk, 0.0, w - 0.04 * wk, 0.62, '#b8860b');
      R(-w + 0.04 * wk, 0.06, w - 0.04 * wk, 0.56, '#ffd23a'); if (wk > 0.3) { R(-w * 0.35, 0.16, w * 0.35, 0.46, '#e9a81a'); R(-w + 0.06 * wk, 0.42, -w + 0.12 * wk, 0.52, '#fff6c0'); }
    }));
    SPR.coinUI = sprite(0.62, 0.62, (R) => { R(-0.28, 0.04, 0.28, 0.58, '#b8860b'); R(-0.24, 0, 0.24, 0.62, '#b8860b'); R(-0.24, 0.06, 0.24, 0.56, '#ffd23a'); R(-0.1, 0.16, 0.1, 0.46, '#e9a81a'); R(-0.2, 0.42, -0.14, 0.52, '#fff6c0'); }, 18);
  }

  // ------------------------------------------------------------------ pixel letters (only digits and the name)
  const FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'], '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'], 'x': ['000', '101', '010', '101', '000'],
  };
  const BIG = {
    D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], V: ['10001', '10001', '10001', '10001', '01010', '01010', '00100'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  };
  function glyphs(x, s, X, Y, sc, col, map, gw) {
    for (const ch of s) { const g = map[ch]; if (g) for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') { x.fillStyle = col; x.fillRect(X + c * sc, Y + r * sc, sc, sc); } X += (gw + 1) * sc; }
  }
  const textW = (s, sc, gw) => s.length * (gw + 1) * sc - sc;
  // a key cap: arrow left / right, or the long space bar
  function keycap(x, X, Y, w, kind, down) {
    const h = 15; Y += down ? 1 : 0;
    x.fillStyle = '#2a2a2e'; x.fillRect(X, Y + 2, w, h);
    x.fillStyle = down ? '#bfbfc4' : '#e2e2e6'; x.fillRect(X, Y, w, h - 1);
    x.fillStyle = '#ffffff'; x.fillRect(X + 1, Y + 1, w - 2, 1);
    x.fillStyle = '#9a9aa0'; x.fillRect(X + 1, Y + h - 3, w - 2, 1);
    x.fillStyle = '#2a2a2e'; const cx = X + (w >> 1), cy = Y + 6;
    if (kind === 'L' || kind === 'R') { const d = kind === 'L' ? -1 : 1; for (let i = 0; i < 4; i++) x.fillRect(cx - d * 2 + d * i, cy - (3 - i), 1, (3 - i) * 2 + 1); x.fillRect(cx - d * 4 - (d < 0 ? 0 : 0), cy, 3, 1); }
    if (kind === 'S') x.fillRect(X + 5, cy + 2, w - 10, 2);
  }

  // ------------------------------------------------------------------ the game
  window.SCF_PCDRIVE = function (W8, cv) {
    buildSprites();
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
    let mode = 'title', raf = 0, last = 0, T = 0;
    let G = null;
    const clouds = []; for (let i = 0; i < 9; i++) clouds.push({ a: hash(i * 3.1) * 6.283, y: 10 + hash(i * 7.7) * (YH - 40), w: 18 + hash(i * 1.9) * 34, h: 5 + hash(i * 5.3) * 7 });

    function newRun() {
      G = { dist: 0, lane: 1, cx: 0, tilt: 0, objs: [], gen: 50, coins: 0, reserve: [0, 0, 0], hitT: 0, shake: 0, beacon: 0 };
    }
    newRun();
    const carZ = () => G.dist + CB;
    const laneX = (l) => (l - 1) * LANE;
    // rows of things, laid out ahead; every row leaves at least one lane clear
    function genRow(R) {
      const free = [0, 1, 2].filter((l) => G.reserve[l] < R);   // lanes a rolling log will pass along before this row: nothing may stand in them
      let block = [];
      if (R > 60 && Math.random() < 0.78) block = free.sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.45 ? 2 : 1);   // one or two lanes shut, never all three
      for (const l of block) {
        const t = Math.random();
        if (t < 0.38 && G.reserve[l] < R) {
          G.objs.push({ k: 'log', l, R, z: R }); G.reserve[l] = R + ROLL / SPEED * 130;   // it rolls down this lane from far beyond: keep the lane empty behind it
        } else G.objs.push({ k: t < 0.69 ? 'hay' : 'bar', l, z: R });
      }
      // a line of coins in one of the open lanes, now and then
      const open = [0, 1, 2].filter((l) => block.indexOf(l) < 0 && G.reserve[l] < R);
      if (open.length && Math.random() < 0.7) { const l = open[(Math.random() * open.length) | 0]; for (let i = 0; i < 5; i++) G.objs.push({ k: 'coin', l, z: R + 3 + i * 2.6 }); }
    }
    function fill() { while (G.gen < carZ() + 130) { genRow(G.gen); G.gen += ROW + Math.random() * 6; } }
    fill();

    // where a point on the bent ground is on the screen: X across, Zr ahead of the camera, h above the ground
    const camX = () => G.cx * 0.55;
    function proj(X, Zr, h) { const s = F / Zr; return { x: W / 2 + (X - camX()) * s, y: HY + (CH + Zr * Zr / (2 * RC) - (h || 0)) * s, s }; }
    const objZ = (o) => o.k === 'log' ? o.R + (ROLL / SPEED) * (o.R - carZ()) : o.z;   // a log reaches its row just as you do

    function step(dt) {
      T += dt; G.beacon += dt;
      if (mode === 'play') {
        G.dist += SPEED * dt;
        const tx = laneX(G.lane), ox = G.cx; G.cx += (tx - G.cx) * Math.min(1, dt * 13);
        G.tilt += (((G.cx - ox) / Math.max(dt, 1e-3)) * 0.012 - G.tilt) * Math.min(1, dt * 12);
        fill();
        const cz = carZ();
        for (const o of G.objs) {
          if (o.gone) continue;
          const dz = objZ(o) - cz, dx = Math.abs(laneX(o.l) - G.cx);
          if (o.k === 'coin') { if (Math.abs(dz) < 1.5 && dx < 1.0) { o.gone = true; G.coins++; G.pop = 0.25; } continue; }
          const hl = o.k === 'hay' ? 0.6 : o.k === 'log' ? 0.35 : 0.25;
          if (Math.abs(dz) < hl + 1.4 && dx < 1.25) { mode = 'crash'; G.hitT = 0; G.shake = 0.35; G.flash = 0.18; return; }
        }
        G.objs = G.objs.filter((o) => !o.gone && objZ(o) > G.dist - 2);
        if (G.pop > 0) G.pop -= dt;
      } else if (mode === 'crash') { G.hitT += dt; if (G.shake > 0) G.shake -= dt; if (G.flash > 0) G.flash -= dt; G.tilt *= 0.9; }
      else if (mode === 'title') { G.dist += 6 * dt; fill(); G.objs = G.objs.filter((o) => objZ(o) > G.dist - 2); }
    }

    // ---- drawing
    function drawSky() {
      const n = pal.sky.length;
      for (let i = 0; i < n; i++) { const y0 = Math.floor(i * YH / n), y1 = Math.floor((i + 1) * YH / n); x.fillStyle = pal.sky[i]; x.fillRect(0, y0, W, y1 - y0 + 1);
        if (i < n - 1) { x.fillStyle = pal.sky[i + 1]; for (let xx = (y1 & 1); xx < W; xx += 2) x.fillRect(xx, y1 - 1, 1, 1); } }   // a dithered row between bands
      // clouds, pixel blobs drifting slowly, turning a little as the car turns
      for (const c of clouds) {
        let cx = ((c.a * 60 + T * 1.5 - camX() * 3) % (W + 80) + (W + 80)) % (W + 80) - 40;
        const k = 1 - c.y / YH * 0.4;
        x.fillStyle = '#f4f8fa'; x.fillRect(cx, c.y, c.w * k, c.h * k);
        x.fillRect(cx + c.w * 0.2 * k, c.y - c.h * 0.5 * k, c.w * 0.45 * k, c.h * 0.6 * k);
        x.fillStyle = '#cfdde6'; x.fillRect(cx, c.y + c.h * k - 1, c.w * k, 2);
      }
    }
    function drawGround() {
      const cxs = camX();
      for (let y = Math.floor(YH); y < H; y++) {
        const k = (y + 0.5 - HY) / F, d = k * k - 2 * CH / RC;
        const z = d >= 0 ? RC * (k - Math.sqrt(d)) : ZH;    // this row's distance, solved on the bent ground
        const s = F / z, wz = G.dist + z, far = Math.min(1, Math.pow(z / ZH, 1.6));
        const fog = far * 0.75, hz = pal.haze;
        const st = (Math.floor(wz / 5) & 1);
        x.fillStyle = mix(st ? pal.g1 : pal.g2, hz, fog); x.fillRect(0, y, W, 1);
        const X = (m) => W / 2 + (m - cxs) * s;
        // tufts in the grass, a few dark pixels that come past with the ground
        if (z < 30) { const row = Math.floor(wz * 2); x.fillStyle = mix(pal.tuft, hz, fog);
          for (let i = 0; i < 6; i++) { const m = (hash(row * 13.7 + i) - 0.5) * 60; if (Math.abs(m) > FENCE - 0.3) { const px = X(m); if (px > -2 && px < W + 2) x.fillRect(px, y, Math.max(1, 0.12 * s), 1); } } }
        // shoulder, then the road
        x.fillStyle = mix(pal.shoulder, hz, fog); x.fillRect(X(-ROAD - 0.45), y, (2 * ROAD + 0.9) * s, 1);
        x.fillStyle = mix(st ? pal.road1 : pal.road2, hz, fog); x.fillRect(X(-ROAD), y, 2 * ROAD * s, 1);
        x.fillStyle = mix(pal.line, hz, fog);
        const lw = Math.max(1, 0.14 * s);
        x.fillRect(X(-ROAD + 0.1) - lw / 2, y, lw, 1); x.fillRect(X(ROAD - 0.1) - lw / 2, y, lw, 1);
        if ((Math.floor(wz / 3) & 1) === 0) { x.fillRect(X(-LANE / 2) - lw / 2, y, lw, 1); x.fillRect(X(LANE / 2) - lw / 2, y, lw, 1); }
      }
    }
    // the red fences: posts every 2.5 m and two rails, both sides, far to near
    function drawFences() {
      const z0 = 1.2, z1 = Math.min(ZH, 60);
      for (const side of [-1, 1]) {
        const X = side * FENCE;
        // rails
        for (const h of [0.5, 0.95]) {
          let pz = null;
          for (let z = z1; z > z0; z -= Math.max(0.04, z * 0.012)) {
            const p = proj(X, z, h), th = Math.max(1, 0.1 * p.s);
            const fog = Math.min(1, Math.pow(z / ZH, 1.6)) * 0.75;
            x.fillStyle = fog > 0.05 ? mix([196, 38, 43], pal.haze, fog) : pal.fence;
            const w = pz ? Math.max(1, Math.abs(p.x - pz.x) + 1) : 1;
            x.fillRect(Math.min(p.x, pz ? pz.x : p.x), p.y - th, w, th);
            if (th > 2) { x.fillStyle = pal.fenceL; x.fillRect(Math.min(p.x, pz ? pz.x : p.x), p.y - th, w, 1); }
            pz = p;
          }
        }
        // posts
        const first = Math.ceil((G.dist + z1) / 2.5) * 2.5;
        for (let wz = first; wz > G.dist + z0; wz -= 2.5) {
          const z = wz - G.dist, b = proj(X, z, 0), t = proj(X, z, 1.15), w = Math.max(1, 0.13 * b.s);
          const fog = Math.min(1, Math.pow(z / ZH, 1.6)) * 0.75;
          x.fillStyle = mix([196, 38, 43], pal.haze, fog); x.fillRect(b.x - w / 2, t.y, w, b.y - t.y);
          if (w > 2) { x.fillStyle = mix([138, 24, 28], pal.haze, fog); x.fillRect(b.x + (side < 0 ? w / 2 - Math.max(1, w * 0.35) : -w / 2), t.y, Math.max(1, w * 0.35), b.y - t.y); x.fillStyle = pal.fenceL; x.fillRect(b.x - w / 2, t.y, w, 1); }
        }
      }
    }
    // a sprite standing at (X, Zr), its foot on the ground, scaled for its distance; past the bend only the part above the horizon shows
    function drawAt(img, X, Zr, h, clipHorizon) {
      const p = proj(X, Zr, h || 0), sc = p.s / PPM, w = img.width * sc, hh = img.height * sc;
      if (w < 0.6) return;
      if (clipHorizon) { x.save(); x.beginPath(); x.rect(0, 0, W, YH); x.clip(); }
      x.drawImage(img, Math.round(p.x - w / 2), Math.round(p.y - hh), Math.max(1, Math.round(w)), Math.max(1, Math.round(hh)));
      if (clipHorizon) x.restore();
    }
    function drawObjs(near) {   // the things beyond the car first, then (near) the ones already past it, nearer the camera
      const list = G.objs.filter((o) => !o.gone).map((o) => ({ o, z: objZ(o) - G.dist })).filter((e) => (near ? e.z > 2.2 && e.z <= CB : e.z > CB && e.z < ZH + 25)).sort((a, b) => b.z - a.z);
      const fr = (T * 10) | 0;
      for (const { o, z } of list) {
        const X = laneX(o.l), past = z > ZH;
        if (o.k === 'coin') { const sh = proj(X, z, 0); if (!past) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(sh.x - 0.2 * sh.s, sh.y - 0.05 * sh.s, 0.4 * sh.s, Math.max(1, 0.07 * sh.s)); }
          drawAt(SPR.coin[(fr + o.l * 2 + Math.floor(o.z)) % 6], X, z, 0.35 + Math.sin(T * 5 + o.z) * 0.07, past); }
        else if (o.k === 'log') { const ph = mode === 'play' || mode === 'title' ? Math.floor(G.dist * 1.5 + T * 6) & 3 : 0; drawAt(SPR.log[ph], X, z, Math.abs(Math.sin(T * 9 + o.R)) * 0.06, past); }
        else drawAt(SPR[o.k], X, z, 0, past);
      }
    }
    function drawCar() {
      const p = proj(G.cx, CB, 0), img = (Math.floor(G.beacon * 3) & 1 ? SPR.carB : SPR.car)[mode === 'crash' ? 0 : Math.floor(G.dist * 2) & 3];
      const sc = p.s / PPM, w = Math.round(img.width * sc), hh = Math.round(img.height * sc);
      const bump = mode === 'play' && (Math.floor(G.dist / 3.7) % 5 === 0) ? 1 : 0;
      // its shadow on the road
      x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(Math.round(p.x - 0.8 * p.s), Math.round(p.y - 2), Math.round(1.6 * p.s), 4);
      x.save(); x.translate(Math.round(p.x), Math.round(p.y - bump));
      x.transform(1, 0, -Math.max(-0.12, Math.min(0.12, G.tilt)), 1, 0, 0);   // leans a little into a lane change
      x.drawImage(img, -Math.round(w / 2), -hh, w, hh); x.restore();
    }
    function hud() {
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(4, 4, 18 + textW(String(G.coins), 2, 3) + 6, 16);
      x.drawImage(SPR.coinUI, 7, 6, 11, 11);
      glyphs(x, String(G.coins), 22, 7, 2, G.pop > 0 ? '#fff6a0' : '#ffd23a', FONT, 3);
    }
    function title() {
      const tw = textW('DRIVE', 4, 5);
      glyphs(x, 'DRIVE', (W - tw) / 2 + 2, 30, 4, '#123a6e', BIG, 5); glyphs(x, 'DRIVE', (W - tw) / 2, 28, 4, '#fff', BIG, 5);
      const blink = (Date.now() / 450 | 0) % 2;
      keycap(x, W / 2 - 92, 128, 22, 'L', blink && (Date.now() / 900 | 0) % 2 === 0); keycap(x, W / 2 + 70, 128, 22, 'R', blink && (Date.now() / 900 | 0) % 2 === 1);
      keycap(x, W / 2 - 36, 206, 72, 'S', !blink);
    }
    function over() {
      x.fillStyle = 'rgba(10,14,24,.55)'; x.fillRect(0, 0, W, H);
      const s = String(G.coins), tw = textW(s, 4, 3), X0 = (W - (tw + 34)) / 2;
      x.fillStyle = '#c0c0c0'; x.fillRect(X0 - 12, 30, tw + 58, 40); x.fillStyle = '#fff'; x.fillRect(X0 - 12, 30, tw + 58, 1); x.fillRect(X0 - 12, 30, 1, 40);
      x.fillStyle = '#000'; x.fillRect(X0 - 12, 69, tw + 58, 1); x.fillRect(X0 + tw + 45, 30, 1, 40);
      x.drawImage(SPR.coinUI, X0, 38, 24, 24); glyphs(x, s, X0 + 32, 40, 4, '#202020', FONT, 3);
      if (G.hitT > 0.6) keycap(x, W / 2 - 36, 206, 72, 'S', (Date.now() / 450 | 0) % 2 === 0);
    }
    function draw() {
      x.setTransform(1, 0, 0, 1, 0, 0);
      if (G.shake > 0) x.translate(Math.round((Math.random() - 0.5) * 6), Math.round((Math.random() - 0.5) * 4));
      drawSky(); drawGround(); drawFences(); drawObjs(false); drawCar(); drawObjs(true);
      x.setTransform(1, 0, 0, 1, 0, 0);
      if (mode === 'title') title(); else hud();
      if (G.flash > 0) { x.fillStyle = 'rgba(255,255,255,' + (G.flash / 0.18 * 0.8) + ')'; x.fillRect(0, 0, W, H); }
      if (mode === 'crash') over();
    }
    // the canvas fills the window body at a whole-number size, crisp
    function fit() {
      const b = cv.parentElement; if (!b) return; const bw = b.clientWidth - 4, bh = b.clientHeight - 4;
      let k = Math.min(bw / W, bh / H); k = k >= 1 ? Math.floor(k) : k;
      const w = Math.max(1, Math.floor(W * k)), h = Math.max(1, Math.floor(H * k));
      if (cv.style.width !== w + 'px') { cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    }
    function loop(ms) { const dt = Math.min(0.033, last ? (ms - last) / 1000 : 0.016); last = ms; step(dt); fit(); draw(); raf = requestAnimationFrame(loop); }
    function go() {
      if (mode === 'title') { newRun(); mode = 'play'; }
      else if (mode === 'crash' && G.hitT > 0.6) { newRun(); mode = 'play'; }
    }
    function move(d) { if (mode !== 'play') return; G.lane = Math.max(0, Math.min(2, G.lane + d)); }
    W8.onKey = (e) => {
      if (e.repeat) return;
      const k = e.key, c = e.code;
      if (k === 'ArrowLeft' || c === 'KeyA') move(-1);
      else if (k === 'ArrowRight' || c === 'KeyD') move(1);
      else if (k === ' ' || k === 'Enter') go();
    };
    W8.onKeyUp = () => {};
    cv.addEventListener('mousedown', go);
    W8.onClose = () => cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    return { state: () => ({ mode, coins: G.coins, dist: G.dist, lane: G.lane, objs: G.objs.length }), _G: () => G, _go: go, _move: move };
  };
})();
