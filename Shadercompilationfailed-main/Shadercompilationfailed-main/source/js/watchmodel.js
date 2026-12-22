// The watch you carry (window.SCF_WATCHMODEL): an electronic one, a dark puck with three fins, a grip under it and a ring of light round
// its face. The face shows what the time stop is doing: blue and turning = ready, white with the seconds left = time is stopped, red with
// the seconds to wait = recharging. It was made for the final fight; since 2026-12-22 (user) it is the watch in every scene, so this is
// its only model: the final fight (js/finalboss.js), the hand and the close look (js/inspect.js), the stand in Relay 0417 (js/satellite.js).
//
//   SCF_WATCHMODEL.build(THREE, { state, hand }) -> { g, tick(dt, t) }
//     g      a Group, real size in metres, the face toward +z, the middle of the face at the origin
//     state  () => ({ ts, dur, cd, wait }): seconds of stopped time left and in all, seconds of recharge left and in all
//            (default: the watch's own powers in this scene, js/watch.js)
//     glow   true = drawn without bloom (js/inspect.js has none): the ring keeps its blue and a soft halo is drawn round it
//     hand   true = the caller calls tick itself, every frame; else it runs by itself whenever it is drawn
//   tick returns how bright the ring is (about 1 when ready), for a light beside it.
// A plain script; a module can also just import it.
'use strict';
(function () {
  if (window.SCF_WATCHMODEL) return;
  const TAU = Math.PI * 2;
  function powers() {   // js/watch.js: 5 s stopped, 15 s to recharge
    const s = window.SCF_WATCH && window.SCF_WATCH.state;
    return { ts: s ? s.ts : 0, dur: 5, cd: s ? s.tsCD : 0, wait: 15 };
  }
  function build(T, o) {
    o = o || {};
    const state = o.state || powers, g = new T.Group();
    const metal = new T.MeshStandardMaterial({ color: 0x1c1f26, metalness: 0.9, roughness: 0.35 });
    const body = new T.Mesh(new T.CylinderGeometry(0.034, 0.038, 0.022, 32), metal); body.rotation.x = Math.PI / 2; g.add(body);
    const grip = new T.Mesh(new T.BoxGeometry(0.022, 0.06, 0.018), metal); grip.position.set(0.004, -0.04, 0.006); grip.rotation.z = -0.25; g.add(grip);
    const ringMat = new T.MeshBasicMaterial({ color: new T.Color(0.6, 2.4, 3.2) });
    const ring = new T.Mesh(new T.TorusGeometry(0.031, 0.0022, 8, 48), ringMat); ring.position.z = 0.0115; g.add(ring);
    const c = document.createElement('canvas'); c.width = c.height = 256; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const face = new T.Mesh(new T.CircleGeometry(0.028, 40), new T.MeshBasicMaterial({ map: tex, color: new T.Color(1.4, 1.4, 1.4) })); face.position.z = 0.0112; g.add(face);
    for (let i = 0; i < 3; i++) { const fin = new T.Mesh(new T.BoxGeometry(0.006, 0.014, 0.024), metal), a = i / 3 * TAU + 0.5; fin.position.set(Math.cos(a) * 0.039, Math.sin(a) * 0.039, 0); fin.rotation.z = a; g.add(fin); }
    const x = c.getContext('2d'); x.scale(2, 2);   // (drawn in 128 units)
    function draw(t, s) {
      x.clearRect(0, 0, 128, 128); x.fillStyle = '#02070c'; x.beginPath(); x.arc(64, 64, 64, 0, TAU); x.fill();
      const col = s.ts > 0 ? '#e8f8ff' : s.cd > 0 ? '#ff7060' : '#7cd8ff';
      x.strokeStyle = col; x.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.beginPath(); x.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); x.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); x.stroke(); }
      const k = s.ts > 0 ? s.ts / s.dur : s.cd > 0 ? 1 - s.cd / s.wait : 1; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 42, -Math.PI / 2, -Math.PI / 2 + k * TAU); x.stroke();
      const ha = s.ts > 0 ? -Math.PI / 2 : t * 2; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(ha) * 34, 64 + Math.sin(ha) * 34); x.stroke();
      x.fillStyle = col; x.font = 'bold 22px monospace'; x.textAlign = 'center'; x.fillText(s.ts > 0 ? s.ts.toFixed(1) : s.cd > 0 ? String(Math.ceil(s.cd)) : '', 64, 100);
      tex.needsUpdate = true;
    }
    let haloMat = null; const dim = o.glow ? 0.42 : 1;
    if (o.glow) {
      metal.emissive.set(0x0b2a36); metal.emissiveIntensity = 0.55;
      const hc = document.createElement('canvas'); hc.width = hc.height = 128; const q = hc.getContext('2d'), r = q.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [p, a] of [[0, 0.05], [0.4, 0.12], [0.6, 0.75], [0.66, 0.6], [0.8, 0.16], [1, 0]]) r.addColorStop(p, 'rgba(70,190,255,' + a + ')');
      q.fillStyle = r; q.fillRect(0, 0, 128, 128); const ht = new T.CanvasTexture(hc); ht.colorSpace = T.SRGBColorSpace;
      haloMat = new T.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      const halo = new T.Mesh(new T.PlaneGeometry(0.1, 0.1), haloMat); halo.position.z = 0.0145; g.add(halo);
    }
    let drawT = 0;
    function tick(dt, t) {
      const s = state(), wait = s.cd > 0 && s.ts <= 0;
      drawT -= dt; if (drawT <= 0) { drawT = 1 / 15; draw(t, s); }
      ring.rotation.z += dt * (s.ts > 0 ? 9 : 1);
      const k = s.ts > 0 ? 2.2 + Math.sin(t * 20) * 0.6 : wait ? 0.25 : 1;
      ringMat.color.setRGB((wait ? 2.5 : 0.6) * k * dim, (wait ? 0.3 : 2.4) * k * dim, (wait ? 0.2 : 3.2) * k * dim);
      if (haloMat) { if (wait) haloMat.color.setRGB(1.6, 0.12, 0.06); else haloMat.color.setScalar(Math.min(1.6, 0.8 * k)); }
      return k;
    }
    if (!o.hand) { let at = 0; body.onBeforeRender = () => { const now = performance.now() / 1000; if (now === at) return; tick(Math.min(0.1, now - (at || now)), now); at = now; }; }
    tick(0, 0);
    return { g, tick };
  }
  window.SCF_WATCHMODEL = { build };
})();
