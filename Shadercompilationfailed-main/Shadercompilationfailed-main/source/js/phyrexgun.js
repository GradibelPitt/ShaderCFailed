// The Phyrexian machine gun (the final boss's weapon, js/finalboss.js): an original design, in the spirit of "compleated" flesh-machines.
// A gun that is half grown: plates of white glazed porcelain with chrome rims, laid over red, wet, living sinew that shows in every gap;
// a dorsal ridge of porcelain spines; three chrome barrels that spin inside a sheath of porcelain claws closing to a crown of teeth at the
// muzzle; a magazine like a curved vertebral column, tied to the receiver by strands of sinew that stretch and snap when you pull it, and
// grow back when you seat the new one; a row of blood-lit nodules down its left side that go dark as it empties (the ammo count); black
// iridescent oil in the joints. It breathes: the sinew pulses slowly at rest and hard while it fires.
// Fire: hold the trigger. Fully automatic, 10 rounds a second rising to 15 as the barrels spin up; infinite ammo, no reloading
// (PHYREX.infinite; set it false for a 75-round magazine and the reload); the spread opens
// as you hold it down and while you run; the recoil climbs (and settles back part of the way when you let go); muzzle flash, light,
// casings like bone teeth, its own sounds (all synthesized, no files).
// Everything here runs on real time (tick(dt) with your dt), so it works while time is stopped. Hit detection stays with the caller:
// each shot comes back as a world-space ray { origin, dir } from the main camera.
//
//   import { createPhyrexGun, PHYREX } from './phyrexgun.js';
//   const G = createPhyrexGun(THREE, { camera, vmScene: VM.scene, audio: () => ({ ac: AU.ac, out: AU.sfx, verb: AU.verb }) });
//   VM.cam.add(G.root)            // root is in view-camera space (x right, y up, -z forward), like the pistol's rig
//   mousedown: G.fireDown(); mouseup / blur / switching away: G.fireUp();  R: G.reload();  switching: G.hide() / G.show()
//   every frame: const shots = G.tick(dt, { moving, sprint, low, swayX, swayY, bob, canFire });
//                for (const s of shots) { raycast s.origin, s.dir ... ; G.tracer(hitPoint) }  // tracer optional (needs opts.worldScene)
//                P.pitch += G.recoil.pitch; P.yaw += G.recoil.yaw;   // this frame's recoil (already includes the settle back)
//   G.mag, G.magMax, G.reloading, G.reset(), G.dispose()
'use strict';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeIntroHand } from './towergun.js';

// The numbers. dmgMul: what each bullet does compared with one pistol shot (the pistol fires about 5-8 a second, mag 17).
export const PHYREX = {
  infinite: true,   // no reloading, ever: the magazine never runs dry (Boss's call, to make the player stronger)
  magMax: 75, rpsMin: 10, rpsMax: 15, spinUp: 0.7, spinDown: 1.2,
  reloadTime: 2.45, dmgMul: 0.45,
  spread0: 0.0035, spreadPerShot: 0.0011, spreadMax: 0.03, spreadRun: 2.0, spreadDecay: 0.06,
  kickPitch: 0.0042, kickYaw: 0.0028, settle: 0.55,
  adsTime: 0.16, adsZoom: 1.45, adsVmFov: 50, adsSpread: 0.3, adsKick: 0.7,
};

export function createPhyrexGun(THREE, opts = {}) {
  const V3 = THREE.Vector3, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const win = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const camera = opts.camera;
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  /* ---------------- maps drawn on canvases ---------------- */
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function texOf(c, srgb, rep) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; return keep(t); }
  function heightToNormal(src, strength) {
    const w = src.width, h = src.height, s = src.getContext('2d').getImageData(0, 0, w, h).data, out = canvas(w, h), oc = out.getContext('2d'), img = oc.createImageData(w, h), d = img.data;
    const H = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
    oc.putImageData(img, 0, 0); return out;
  }
  // porcelain: a warm white glaze with hairline crazing, a blush of red seeping in along a few cracks
  const porcelainMaps = (() => {
    const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#efebe3'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${200 + Math.random() * 40},${190 + Math.random() * 40},${180 + Math.random() * 40},0.06)`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 30, 0, TAU); g.fill(); }
    const h = canvas(512, 512), hg = h.getContext('2d'); hg.fillStyle = '#808080'; hg.fillRect(0, 0, 512, 512);
    const crack = (ctxs, x, y, n, red) => { for (const [cx, col, wd] of ctxs) { cx.strokeStyle = col; cx.lineWidth = wd; cx.beginPath(); cx.moveTo(x, y); let a = Math.random() * TAU, px = x, py = y; for (let k = 0; k < n; k++) { a += rnd(-0.9, 0.9); px += Math.cos(a) * rnd(6, 22); py += Math.sin(a) * rnd(6, 22); cx.lineTo(px, py); } cx.stroke(); } };
    for (let i = 0; i < 70; i++) { const x = Math.random() * 512, y = Math.random() * 512, red = Math.random() < 0.18; crack([[hg, '#5a5a5a', 1.2], [g, red ? 'rgba(150,20,20,0.55)' : 'rgba(120,110,100,0.35)', red ? 1.6 : 0.8]], x, y, 4 + (Math.random() * 8 | 0), red); }
    return { map: texOf(c, true, [1, 1]), normal: texOf(heightToNormal(h, 2.5), false, [1, 1]) };
  })();
  // sinew: long muscle fibres, striated, darker in the grooves
  const sinewMaps = (() => {
    const c = canvas(256, 256), g = c.getContext('2d'), h = canvas(256, 256), hg = h.getContext('2d');
    g.fillStyle = '#8a1416'; g.fillRect(0, 0, 256, 256); hg.fillStyle = '#909090'; hg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { const y = Math.random() * 256, w = 1 + Math.random() * 3, wob = rnd(-6, 6); for (const [cx, col] of [[g, `rgba(${30 + Math.random() * 40},0,${Math.random() * 10},0.5)`], [hg, 'rgba(30,30,30,0.6)']]) { cx.strokeStyle = col; cx.lineWidth = w; cx.beginPath(); cx.moveTo(0, y); cx.bezierCurveTo(85, y + wob, 170, y - wob, 256, y); cx.stroke(); } }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${80 + Math.random() * 60},${70 + Math.random() * 40},0.18)`; g.fillRect(0, Math.random() * 256, 256, 1); }
    return { map: texOf(c, true, [3, 1]), normal: texOf(heightToNormal(h, 3.5), false, [3, 1]) };
  })();

  /* ---------------- materials ---------------- */
  const M = {
    porc: keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: porcelainMaps.map, normalMap: porcelainMaps.normal, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.3, sheenColor: new THREE.Color(1, 0.92, 0.86), sheenRoughness: 0.4, emissive: new THREE.Color(1, 0.96, 0.9), emissiveIntensity: 0.035 })),
    porcDark: keep(new THREE.MeshPhysicalMaterial({ color: 0xc9c2b6, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
    chrome: keep(new THREE.MeshStandardMaterial({ color: 0xe2e6ea, metalness: 1, roughness: 0.1 })),
    steel: keep(new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.95, roughness: 0.32 })),
    sinew: keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: sinewMaps.map, normalMap: sinewMaps.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.12, emissive: new THREE.Color(0.55, 0.03, 0.03), emissiveIntensity: 0.08, sheen: 0.5, sheenColor: new THREE.Color(1, 0.3, 0.3) })),
    sinewDeep: keep(new THREE.MeshStandardMaterial({ color: 0x3a0406, roughness: 0.5, emissive: new THREE.Color(0.4, 0.01, 0.01), emissiveIntensity: 0.4 })),
    oil: keep(new THREE.MeshPhysicalMaterial({ color: 0x050407, metalness: 0.3, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 600] })),
    node: keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.25, 0.15) })),
    nodeOff: keep(new THREE.MeshStandardMaterial({ color: 0x2a0a0a, roughness: 0.2, metalness: 0.2 })),
    bone: keep(new THREE.MeshPhysicalMaterial({ color: 0xe8e0d0, roughness: 0.35, clearcoat: 0.6 })),
    heat: keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })),
  };
  const G = (geo) => keep(geo);

  /* ---------------- shapes ---------------- */
  // a porcelain plate: an elongated half shell (part of a squashed sphere) along -z, with a chrome rim round its edge
  function shell(len, w, h, phi = Math.PI, rim = true) {
    const g = new THREE.Group();
    const geo = G(new THREE.SphereGeometry(1, 28, 14, Math.PI / 2 - phi / 2 + Math.PI, phi, 0, Math.PI)); // the upper half (around +y), pole along z
    geo.rotateX(Math.PI / 2); // poles along z
    const m = new THREE.Mesh(geo, M.porc); m.scale.set(w, h, len / 2); g.add(m);
    if (rim) { const r = new THREE.Mesh(G(new THREE.TorusGeometry(1, 0.012, 6, 40, phi)), M.chrome); r.rotation.z = Math.PI / 2 - phi / 2; r.scale.set(w * 1.01, h * 1.01, 1); r.rotation.x = 0; r.position.z = 0; g.add(r); r.visible = false; }
    return g;
  }
  // a band of porcelain round the gun (a rib), with a thin chrome edge front and back
  function rib(r, width, arc = TAU * 0.7, sx = 1, sy = 1) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(G(new THREE.CylinderGeometry(r, r, width, 30, 1, true, Math.PI + (TAU - arc) / 2 - Math.PI, arc)), M.porc); b.rotation.x = Math.PI / 2; b.scale.set(sx, 1, sy); g.add(b);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(G(new THREE.TorusGeometry(r, 0.0016, 5, 30, arc)), M.chrome); e.rotation.z = -Math.PI / 2 - arc / 2 + Math.PI; e.position.z = s * width / 2; e.scale.set(sx, sy, 1); g.add(e); }
    return g;
  }
  // a strand of sinew along a curve of points (gun space), thicker in the middle
  function strand(pts, r0, r1, mat = M.sinew, seg = 24) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)));
    const geo = G(new THREE.TubeGeometry(curve, seg, 1, 8, false));
    // taper: scale each ring about the curve
    const P = geo.attributes.position, n = 9, rings = seg + 1, c = new V3(), p = new V3();
    for (let i = 0; i < rings; i++) { const u = i / seg, rr = lerp(r0, r1, Math.sin(u * Math.PI)); curve.getPointAt(u, c); for (let j = 0; j < n; j++) { const k = i * n + j; p.fromBufferAttribute(P, k).sub(c).multiplyScalar(rr).add(c); P.setXYZ(k, p.x, p.y, p.z); } }
    P.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); const ctr = geo.boundingBox.getCenter(new V3()); geo.translate(-ctr.x, -ctr.y, -ctr.z);
    const m = new THREE.Mesh(geo, mat); m.position.copy(ctr); return m;
  }
  // a tooth / claw: a cone bent a little
  function tooth(len, r, bend = 0.25, mat = M.porc) {
    const geo = G(new THREE.ConeGeometry(r, len, 10, 6)); geo.translate(0, len / 2, 0);
    const P = geo.attributes.position, p = new V3(); for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const u = p.y / len; p.z += bend * len * u * u; P.setXYZ(i, p.x, p.y, p.z); } geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(G(new THREE.BoxGeometry(w, h, d)), mat); m.position.set(x, y, z); return m; };
  const cyl = (r0, r1, len, mat, seg = 16) => { const geo = G(new THREE.CylinderGeometry(r0, r1, len, seg)); geo.rotateX(Math.PI / 2); return new THREE.Mesh(geo, mat); };
  const ball = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(G(new THREE.SphereGeometry(r, 16, 12)), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };

  /* ---------------- the gun ----------------
     Gun space: x right, y up, -z forward; origin at the top of the grip, the bore at y = 0.022.
     Grip down from z ~ +0.02; trigger z ~ -0.02; magazine well z ~ -0.075; handguard z -0.16 .. -0.34; muzzle crown to z ~ -0.56. */
  const BORE_Y = 0.022, MUZZLE_Z = -0.505, SIGHT_Y = 0.083;
  const gun = new THREE.Group();
  const pulseList = [];   // sinew that throbs (meshes, with their base scale)
  const addPulse = (m, k = 1) => { pulseList.push({ m, s: m.scale.clone(), k, ph: Math.random() * TAU }); return m; };

  // the receiver's core: dark steel spine (seen only in the gaps), wrapped in sinew
  gun.add(box(0.03, 0.03, 0.30, M.steel, 0, 0.018, -0.04));
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; gun.add(addPulse(strand([[Math.cos(a) * 0.016, 0.018 + Math.sin(a) * 0.016, 0.10], [Math.cos(a + 0.5) * 0.021, 0.018 + Math.sin(a + 0.5) * 0.021, 0.0], [Math.cos(a + 1.0) * 0.021, 0.018 + Math.sin(a + 1.0) * 0.021, -0.10], [Math.cos(a + 1.4) * 0.016, 0.018 + Math.sin(a + 1.4) * 0.016, -0.19]], 0.004, 0.0075))); }
  // the dorsal carapace: four overlapping porcelain plates, each tipped forward a little, gaps of sinew between
  const plates = [];
  for (let i = 0; i < 4; i++) {
    const z = 0.075 - i * 0.068, p = shell(0.088, 0.034 - i * 0.0018, 0.03, Math.PI * 1.2, false); p.position.set(0, 0.02, z); p.rotation.x = -0.06; gun.add(p); plates.push({ g: p, rx: -0.06 });
    // a chrome rib at each plate's front edge
    const r = rib(0.033 - i * 0.0014, 0.006, Math.PI * 1.2, 1.04, 0.9); r.position.set(0, 0.02, z - 0.04); gun.add(r);
  }
  // the dorsal ridge: porcelain spines raking back, the front ones shorter
  for (let i = 0; i < 7; i++) { const s = tooth(0.015 + Math.sin(i / 6 * Math.PI) * 0.011, 0.0035, -0.5); s.position.set(0, 0.048, 0.09 - i * 0.042); s.rotation.x = -0.55; gun.add(s); }
  // the sights (for aiming down them): a chrome ring on a porcelain stalk at the back, a blood-red bead on a claw at the front; the line
  // between them runs at y = SIGHT_Y, above the spines
  { const ring = new THREE.Mesh(G(new THREE.TorusGeometry(0.0085, 0.0018, 8, 28)), M.chrome); ring.position.set(0, SIGHT_Y, 0.03); gun.add(ring);
    const rs = tooth(0.034, 0.0032, 0, M.porc); rs.position.set(0, 0.04, 0.03); rs.scale.set(1, 1, 1); gun.add(rs); rs.rotation.x = 0; rs.scale.y = (SIGHT_Y - 0.0085 - 0.04) / 0.034;
    for (const sx of [-1, 1]) { const w = tooth(0.012, 0.0016, 0.3, M.porc); w.position.set(sx * 0.008, SIGHT_Y, 0.03); w.rotation.z = -sx * Math.PI / 2; gun.add(w); }
    const fs = tooth(SIGHT_Y - BORE_Y - 0.012, 0.0028, -0.15, M.porc); fs.position.set(0, BORE_Y + 0.012, -0.4); gun.add(fs);
    const bead = ball(0.0024, M.node, 0, SIGHT_Y, -0.4); gun.add(bead); }
  // the side plates: long porcelain flanks low on each side of the receiver, cut away to show sinew and the oil in the joints
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(G(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI, 0, Math.PI)), M.porc); f.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2; f.scale.set(0.12, 0.022, 0.014); f.position.set(sx * 0.016, 0.004, -0.03); gun.add(f);
    gun.add(ball(0.006, M.oil, sx * 0.022, 0.012, 0.075, 1, 1, 1.6), ball(0.005, M.oil, sx * 0.022, 0.004, -0.13, 1, 1, 1.8));
  }
  // the ammo nodules: down the left flank, blood-lit, going dark as it empties
  const nodes = [];
  for (let i = 0; i < 10; i++) { const n = ball(0.0028, M.node, -0.026, 0.024, 0.055 - i * 0.017); gun.add(n); nodes.push(n); const sock = new THREE.Mesh(G(new THREE.TorusGeometry(0.0034, 0.001, 5, 14)), M.chrome); sock.position.copy(n.position); sock.position.x -= 0.0012; sock.rotation.y = Math.PI / 2; gun.add(sock); }
  // the charging lever: a porcelain rib-hook on the left; at the end of the reload the gun's own sinew yanks it back
  const lever = new THREE.Group(); lever.position.set(-0.028, 0.03, 0.025); gun.add(lever);
  { const t = tooth(0.03, 0.004, 0.6); t.rotation.set(Math.PI / 2, 0, 0.3); lever.add(t); lever.add(ball(0.005, M.chrome, 0, 0, 0)); }
  // the ejection port: a wound on the right flank lined with chrome teeth
  { const port = ball(0.011, M.sinewDeep, 0.019, 0.024, -0.005, 0.5, 0.7, 1.4); gun.add(port); for (let i = 0; i < 5; i++) { const t = tooth(0.008, 0.0016, 0.2, M.chrome); t.position.set(0.021, 0.024 + (i % 2 ? 0.006 : -0.006), -0.017 + i * 0.006); t.rotation.z = i % 2 ? Math.PI : 0; gun.add(t); } }

  // the grip: porcelain over a sinew core, raked back; a bone claw for a trigger in a guard of curved rib
  const grip = new THREE.Group(); grip.position.set(0, 0.0, 0.025); grip.rotation.x = -0.32; gun.add(grip);
  { const core = cyl(0.014, 0.016, 0.1, M.sinew, 14); core.rotation.x = 0; core.rotation.set(Math.PI / 2, 0, 0); core.position.y = -0.055; core.scale.set(1, 1, 1.25); grip.add(addPulse(core, 0.6));
    for (const sx of [-1, 1]) { const pl = new THREE.Mesh(G(new THREE.SphereGeometry(1, 18, 12, 0, Math.PI, 0, Math.PI)), M.porc); pl.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2; pl.scale.set(0.02, 0.05, 0.008); pl.position.set(sx * 0.009, -0.055, 0.002); grip.add(pl); }
    const back = ball(0.012, M.porc, 0, -0.05, 0.012, 0.9, 4.6, 0.8); grip.add(back);
    const cap = ball(0.017, M.porc, 0, -0.108, 0.002, 1, 0.45, 1.3); grip.add(cap); grip.add(ball(0.004, M.oil, 0, -0.114, 0.018)); }
  const trig = tooth(0.024, 0.0032, 0.9, M.bone); trig.position.set(0, -0.004, -0.02); trig.rotation.set(Math.PI, 0, 0); gun.add(trig);
  { const guard = new THREE.Mesh(G(new THREE.TorusGeometry(0.02, 0.0028, 6, 20, Math.PI * 1.1)), M.porcDark); guard.rotation.set(0, Math.PI / 2, Math.PI * 0.95); guard.position.set(0, -0.006, -0.02); gun.add(guard); }

  // the magazine: a curved vertebral column under the receiver, tied in by strands of sinew
  const magG = new THREE.Group(); magG.position.set(0, 0.0, -0.078); gun.add(magG);
  const magBody = new THREE.Group(); magG.add(magBody);
  { const N = 9; for (let i = 0; i < N; i++) { const u = i / (N - 1), y = -0.008 - u * 0.12, z = -u * u * 0.05;
      const v = new THREE.Mesh(G(new THREE.CylinderGeometry(0.017, 0.0185, 0.009, 18)), M.porc); v.scale.set(0.95, 1, 1.25); v.position.set(0, y, z); v.rotation.x = -u * 0.8; magBody.add(v);
      const spn = tooth(0.012, 0.0028, -0.3); spn.position.set(0, y, z + 0.02); spn.rotation.x = Math.PI / 2 - u * 0.8; magBody.add(spn);
      if (i < N - 1) { const d = new THREE.Mesh(G(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 14)), M.sinew); d.position.set(0, y - 0.0075, z - 0.003 - u * 0.005); d.rotation.x = -u * 0.8; magBody.add(d); } }
    magBody.add(ball(0.016, M.oil, 0, -0.132, -0.055, 1, 0.5, 1.2));
    magBody.add(strand([[0, -0.01, 0.012], [0, -0.06, 0.016], [0, -0.115, -0.02]], 0.003, 0.006)); }
  // the strands from the receiver to the magazine (they stretch and snap in the reload, and grow back)
  const tethers = [];
  for (const [ax, az] of [[-0.012, 0.012], [0.012, 0.012], [-0.014, -0.012], [0.013, -0.014]]) {
    const geo = G(new THREE.CylinderGeometry(1, 1, 1, 7, 1)); geo.translate(0, 0.5, 0);
    const m = new THREE.Mesh(geo, M.sinew); gun.add(m); tethers.push({ m, a: new V3(ax, 0.004, -0.078 + az), b: new V3(ax * 0.9, -0.03, az * 1.1), grow: 1 });
  }

  // the barrels: three chrome barrels round the bore, spinning
  const spinG = new THREE.Group(); spinG.position.set(0, BORE_Y, 0); gun.add(spinG);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, b = cyl(0.0048, 0.0048, 0.31, M.chrome, 12); b.position.set(Math.cos(a) * 0.0085, Math.sin(a) * 0.0085, -0.325); spinG.add(b);
    const bore = cyl(0.0025, 0.0025, 0.002, M.steel, 10); bore.material = M.sinewDeep; bore.position.set(Math.cos(a) * 0.0085, Math.sin(a) * 0.0085, -0.481); spinG.add(bore); }
  for (const z of [-0.2, -0.32, -0.43]) { const c = cyl(0.0155, 0.0155, 0.006, M.steel, 18); c.position.z = z; spinG.add(c); }
  // the heat: barrels glow red when you hold it down
  const heatGlow = cyl(0.014, 0.014, 0.16, M.heat, 18); heatGlow.position.set(0, BORE_Y, -0.39); heatGlow.scale.set(1, 1, 1); gun.add(heatGlow);
  // the handguard: porcelain ribs round a fleshy sleeve over the barrels' back half
  { const sleeve = cyl(0.023, 0.026, 0.19, M.sinew, 18); sleeve.position.set(0, BORE_Y - 0.002, -0.245); gun.add(addPulse(sleeve, 0.5));
    for (let i = 0; i < 5; i++) { const r = rib(0.029 - i * 0.001, 0.026, Math.PI * 1.55, 1, 1.05); r.position.set(0, BORE_Y - 0.002, -0.165 - i * 0.04); r.rotation.z = Math.PI; gun.add(r); }
    // a foregrip claw under it (the left hand holds it)
    const fg = tooth(0.035, 0.009, -0.5, M.porc); fg.position.set(0, BORE_Y - 0.026, -0.325); fg.rotation.x = Math.PI; gun.add(fg); }
  // the claws: four long porcelain fingers from the handguard forward along the barrels, closing to the crown
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i / 4 * TAU, cl = new THREE.Group(); cl.position.set(Math.cos(a) * 0.026, BORE_Y + Math.sin(a) * 0.026, -0.32); cl.rotation.z = a - Math.PI / 2; gun.add(cl);
    const t = tooth(0.17, 0.0085, 0.0); t.rotation.x = -Math.PI / 2; t.position.set(0, 0, 0); t.scale.set(1, 1, 0.6); cl.add(t);
    // bend it in toward the muzzle
    const P = t.geometry.attributes.position, p = new V3(); for (let k = 0; k < P.count; k++) { p.fromBufferAttribute(P, k); const u = p.y / 0.17; p.x += 0; p.z += -0.014 * u * u; P.setXYZ(k, p.x, p.y, p.z); } t.geometry.computeVertexNormals();
    cl.add(addPulse(strand([[0, -0.005, 0.0], [0, -0.009, -0.07], [0, -0.012, -0.13]], 0.0018, 0.0034), 0.4));
  }
  // the crown at the muzzle: a ring of chrome with teeth of porcelain flaring forward
  { const ring = new THREE.Mesh(G(new THREE.TorusGeometry(0.0165, 0.0045, 8, 24)), M.chrome); ring.position.set(0, BORE_Y, -0.48); gun.add(ring);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, t = tooth(0.028 + (i % 2) * 0.01, 0.0038, -0.45); t.position.set(Math.cos(a) * 0.017, BORE_Y + Math.sin(a) * 0.017, -0.48); t.rotation.set(-Math.PI / 2, 0, 0); t.rotateOnWorldAxis(new V3(0, 0, 1), a - Math.PI / 2); const holder = new THREE.Group(); holder.add(t); gun.add(holder); } }
  // the stock: two curved porcelain ribs and a strand of sinew back toward your shoulder
  for (const sx of [-1, 1]) { const s = strand([[sx * 0.008, 0.03, 0.1], [sx * 0.011, 0.02, 0.15], [sx * 0.008, -0.005, 0.19]], 0.005, 0.006, M.porc, 12); gun.add(s); }
  gun.add(addPulse(strand([[0, 0.0, 0.1], [0, -0.02, 0.15], [0, -0.035, 0.19]], 0.005, 0.008), 0.8));

  // the muzzle flash: a crimson-white star, the light of it, and a ring of sparks
  const flashTex = (() => { const c = canvas(128, 128), g = c.getContext('2d'); g.translate(64, 64);
    for (let i = 0; i < 6; i++) { g.rotate(TAU / 6 + rnd(-0.15, 0.15)); const r = g.createLinearGradient(0, 0, 62, 0); r.addColorStop(0, 'rgba(255,250,245,1)'); r.addColorStop(0.35, 'rgba(255,120,110,0.9)'); r.addColorStop(1, 'rgba(160,0,10,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, -6); g.lineTo(60 * rnd(0.65, 1), 0); g.lineTo(0, 6); g.fill(); }
    const r2 = g.createRadialGradient(0, 0, 0, 0, 0, 30); r2.addColorStop(0, 'rgba(255,255,255,1)'); r2.addColorStop(0.5, 'rgba(255,150,140,0.7)'); r2.addColorStop(1, 'rgba(200,20,20,0)'); g.fillStyle = r2; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); return keep(new THREE.CanvasTexture(c)); })();
  const flashMat = keep(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(1.6, 1.1, 1.0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const flash = new THREE.Sprite(flashMat); flash.position.set(0, BORE_Y, MUZZLE_Z - 0.01); flash.visible = false; gun.add(flash);
  // the flash from the side: a cone of fire forward
  const coneMat = keep(new THREE.MeshBasicMaterial({ map: flashTex, color: new THREE.Color(1.2, 0.7, 0.65), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const cone = new THREE.Group(); cone.position.set(0, BORE_Y, MUZZLE_Z); gun.add(cone);
  for (let i = 0; i < 2; i++) { const q = new THREE.Mesh(G(new THREE.PlaneGeometry(0.06, 0.16)), coneMat); q.rotation.set(-Math.PI / 2, 0, i * Math.PI / 2); q.rotateX(0); q.position.z = -0.07; cone.add(q); q.rotation.order = 'ZXY'; q.rotation.set(Math.PI / 2, 0, i * Math.PI / 2); }
  cone.visible = false;
  const muzLight = new THREE.PointLight(0xff6a5a, 0, 1.4, 2); muzLight.position.set(0, BORE_Y, MUZZLE_Z - 0.03); gun.add(muzLight);
  const glowLight = new THREE.PointLight(0xff2020, 0.05, 0.35, 2); glowLight.position.set(0, 0.0, -0.08); gun.add(glowLight);

  /* ---------------- the hands (the realistic hands of the tower, models/right.glb, posed on this gun) ---------------- */
  const skin = keep(new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: 0xb88470, roughness: 0.5, metalness: 0, sheen: 0.12, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.8, 0.45, 0.4), clearcoat: 0.3, clearcoatRoughness: 0.35 }));
  const sleeveMat = keep(new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.85, metalness: 0.05 }));
  const HP = Object.assign({
    // right hand: position (gun space), rotation (euler XYZ), curl
    rx: 0.02, ry: -0.008, rz: 0.118, rex: -0.32, rey: 0.0, rez: -1.5708, rc: 0.82,
    // left hand: under the foregrip
    lx: -0.033, ly: -0.04, lz: -0.233, lf: [0.65, 0.2, -0.73], lb: [0, -1, 0], lc: 0.75,
  }, window.__pgh || {});
  const hands = { R: null, L: null, ready: false };
  function sleeve() { const g = new THREE.Group(); g.name = 'sleeve'; const c = cyl(0.033, 0.041, 0.36, sleeveMat, 16); c.position.z = 0.24; g.add(c); const cuff = cyl(0.034, 0.034, 0.03, sleeveMat, 16); cuff.position.z = 0.07; g.add(cuff); return g; }
  async function attachHands(url = opts.handsURL || 'models/right.glb') {
    const ld = new GLTFLoader(); const [a, b] = await Promise.all([ld.loadAsync(url), ld.loadAsync(url)]);
    const R = makeIntroHand(a, skin, true), L = makeIntroHand(b, skin, true);
    R.curl(HP.rc, 0.4); L.curl(HP.lc, 1.0);
    const rg = new THREE.Group(); rg.add(R.holder); R.holder.add(sleeve()); gun.add(rg);
    const lm = new THREE.Group(); lm.scale.x = -1; lm.add(L.holder); L.holder.add(sleeve());    // the left hand: the right one, mirrored
    const lg = new THREE.Group(); lg.add(lm); gun.add(lg);
    R.holder.traverse((o) => { o.frustumCulled = false; }); L.holder.traverse((o) => { o.frustumCulled = false; });
    hands.R = { g: rg, h: R }; hands.L = { g: lg, h: L }; hands.ready = true; poseHands(0, 0);
  }
  const LQ = { grip: new THREE.Quaternion(), mag: new THREE.Quaternion() }, LP = { grip: new V3(), mag: new V3(), down: new V3() };
  // the left hand's turn from the way its fingers point and the way the back of the hand faces (in the mirrored hand: thumb +x)
  function basisQ(q, fing, back) { const Z = new V3(...fing).normalize().negate(), Y = new V3(...back), X = new V3(); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z); return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); }
  const MAGF = [0.6, 0.3, -0.5];
  function setPoses() {
    LP.grip.set(HP.lx, HP.ly, HP.lz); basisQ(LQ.grip, HP.lf, HP.lb);
    LP.mag.set(-0.05, -0.08, -0.1); basisQ(LQ.mag, MAGF, [-0.6, -0.7, 0.2]);
    LP.down.set(-0.06, -0.3, -0.05);
  }
  setPoses();
  function poseHands(rt, rEmpty) {
    if (!hands.ready) return; setPoses();
    hands.R.g.position.set(HP.rx, HP.ry, HP.rz); hands.R.g.rotation.set(HP.rex, HP.rey, HP.rez);
    const L = hands.L.g; let p = LP.grip.clone(), q = LQ.grip.clone();
    if (rt >= 0) {   // the reload: to the magazine, down with it, back up with the new one, back to the grip
      const kA = ease(win(rt, 0.15, 0.5));
      p.lerp(LP.mag, kA); q.slerp(LQ.mag, kA);
      const magNow = magG.position.clone().add(new V3(0, -0.06, -0.02)).addScaledVector(new V3(...MAGF).normalize(), -0.075); if (kA >= 1 && rt < 1.75) p.copy(magNow);
      // the new one seated, the hand goes back to the foregrip; the gun charges itself (its sinew pulls the lever back: see tick)
      if (rt > 1.7) { const k = ease(win(rt, 1.7, 2.15)); p.copy(magG.position).add(new V3(0, -0.06, -0.02)).addScaledVector(new V3(...MAGF).normalize(), -0.075).lerp(LP.grip, k); q.copy(LQ.mag).slerp(LQ.grip, k); }
    }
    L.position.copy(p); L.quaternion.copy(q);
  }

  /* ---------------- casings: bone teeth with a red tip ---------------- */
  const caseGeo = G(new THREE.CylinderGeometry(0.0035, 0.0028, 0.016, 8)); caseGeo.rotateZ(Math.PI / 2);
  const caseMat = M.bone, casings = [];
  const root = new THREE.Group(); root.add(gun); root.name = 'phyrexgun';
  // a cold soft light from above-left on the gun alone (the view scene holds only what is in your hands), so the porcelain reads white
  const fill = new THREE.DirectionalLight(0xe4ecff, opts.fill ?? 1.6); fill.position.set(-0.6, 1, 0.4); root.add(fill); root.add(fill.target); fill.target.position.set(0.1, -0.1, -0.4);
  function eject() {
    if (!root.parent) return;
    const m = new THREE.Mesh(caseGeo, caseMat); const p = gun.localToWorld(new V3(0.024, 0.026, -0.005)); root.parent.add(m); root.parent.worldToLocal(p); m.position.copy(p);
    casings.push({ m, v: new V3(rnd(0.7, 1.1), rnd(0.9, 1.4), rnd(0.0, 0.3)), w: new V3(rnd(-25, 25), rnd(-25, 25), rnd(-25, 25)), t: 0 });
    if (casings.length > 40) { const c = casings.shift(); c.m.parent && c.m.parent.remove(c.m); }
  }

  /* ---------------- world tracers (optional: opts.worldScene) ---------------- */
  const tracers = [];
  const trMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.38, 0.3), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  const trGeo = G(new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true)); trGeo.translate(0, 0.5, 0); trGeo.rotateX(Math.PI / 2);
  function muzzleWorld() {
    // the muzzle in view-camera space is where it shows on screen; the same offset from the main camera, in the world
    gun.updateWorldMatrix(true, false); const p = gun.localToWorld(new V3(0, BORE_Y, MUZZLE_Z));
    if (root.parent) root.parent.worldToLocal(p); return camera ? camera.localToWorld(p) : p;
  }
  function killTracer(T) { T.m.parent && T.m.parent.remove(T.m); T.m.material.dispose(); }
  function tracer(to) {
    if (!opts.worldScene || !camera || !to) return;
    const from = muzzleWorld(), d = to.clone().sub(from), L = d.length(); if (L < 0.5) return;
    const m = new THREE.Mesh(trGeo, trMat.clone()); m.position.copy(from); m.lookAt(to); const seg = Math.min(L, rnd(3, 6)); m.scale.set(1, 1, seg);
    opts.worldScene.add(m); tracers.push({ m, from, dir: d.divideScalar(L), L, s: 0, age: 0, seg, speed: 300 });
    while (tracers.length > 24) killTracer(tracers.shift());
  }

  /* ---------------- sound (synthesized) ---------------- */
  const AUD = typeof opts.audio === 'function' ? opts.audio : () => opts.audio || {};
  let nb = null;
  function ctx() { const a = AUD() || {}; const ac = a.ac; if (!ac || ac.state !== 'running' || !a.out) return null; return a; }
  function noise(ac) { if (nb && nb.sampleRate === ac.sampleRate) return nb; const n = ac.sampleRate * 1, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (nb = b); }
  function nz(a, vol, dur, type, f, q, delay = 0, f1 = 0, verb = 0) {
    const ac = a.ac, t = ac.currentTime + delay, s = ac.createBufferSource(); s.buffer = noise(ac); const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q;
    const e = ac.createGain(); e.gain.setValueAtTime(vol, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(e); e.connect(a.out); if (verb && a.verb) { const w = ac.createGain(); w.gain.value = verb; e.connect(w); w.connect(a.verb); }
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function tn(a, vol, dur, type, f0, f1, delay = 0, verb = 0) {
    const ac = a.ac, t = ac.currentTime + delay, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(e); e.connect(a.out); if (verb && a.verb) { const w = ac.createGain(); w.gain.value = verb; e.connect(w); w.connect(a.verb); }
    o.start(t); o.stop(t + dur + 0.02);
  }
  const SFX = {
    shot(k) { const a = ctx(); if (!a) return; const v = rnd(0.88, 1.08);
      tn(a, 0.55 * v, 0.11, 'sine', rnd(150, 175), 42, 0, 0.25);                    // the thump
      nz(a, 0.55 * v, 0.035, 'highpass', 2600, 0.7, 0, 0, 0.15);                   // the crack
      nz(a, 0.5 * v, 0.09, 'bandpass', rnd(800, 1000), 0.9, 0, 300, 0.35);          // the body of it
      nz(a, 0.12, 0.07, 'bandpass', 380, 5, 0.004, 1100);                           // wet: the sinew pulling (a rising squelch)
      tn(a, 0.03, 0.05, 'triangle', rnd(2300, 2600), 1900, 0.002);                 // the chrome rings
      if (k > 0.6) nz(a, 0.05, 0.03, 'bandpass', 4200, 4, 0.03);                   // the action cycling, at speed
    },
    tail() { const a = ctx(); if (!a) return; nz(a, 0.08, 0.7, 'highpass', 3000, 0.5, 0.02, 7000, 0.3); tn(a, 0.08, 0.45, 'sine', 70, 40, 0, 0.4); nz(a, 0.06, 0.35, 'bandpass', 600, 3, 0.05, 250); },
    dry() { const a = ctx(); if (!a) return; nz(a, 0.25, 0.02, 'bandpass', 2900, 5); nz(a, 0.06, 0.12, 'bandpass', 500, 4, 0.01, 260); },
    magOut() { const a = ctx(); if (!a) return; nz(a, 0.22, 0.32, 'bandpass', 1300, 4, 0, 280); nz(a, 0.18, 0.16, 'lowpass', 500, 1, 0.05); },
    snap() { const a = ctx(); if (!a) return; nz(a, 0.35, 0.025, 'bandpass', 3200, 3); tn(a, 0.18, 0.14, 'triangle', 340, 90); nz(a, 0.1, 0.2, 'bandpass', 700, 5, 0.02, 300); },
    magIn() { const a = ctx(); if (!a) return; nz(a, 0.4, 0.03, 'bandpass', 2400, 5); tn(a, 0.08, 0.12, 'triangle', 1700, 1500); nz(a, 0.16, 0.25, 'bandpass', 380, 4, 0.03, 1000); },
    grow() { const a = ctx(); if (!a) return; nz(a, 0.12, 0.35, 'bandpass', 300, 6, 0, 900); },
    bolt() { const a = ctx(); if (!a) return; for (let i = 0; i < 3; i++) nz(a, 0.18, 0.018, 'bandpass', 2200 + i * 300, 6, i * 0.035); nz(a, 0.4, 0.05, 'bandpass', 1500, 2, 0.16); tn(a, 0.2, 0.12, 'sine', 160, 60, 0.16); },
    draw() { const a = ctx(); if (!a) return; nz(a, 0.12, 0.25, 'bandpass', 500, 4, 0, 1200); nz(a, 0.12, 0.03, 'bandpass', 2600, 5, 0.12); },
  };
  // the spin: a whine that rises with the barrels, and a low pulse while it fires
  const loop = { on: false, o: null, g: null, f: null, lfo: null };
  function loopTick(spin, firing) {
    const a = ctx(); if (!a) return;
    if (!loop.on) { const ac = a.ac; loop.o = ac.createOscillator(); loop.o.type = 'sawtooth'; loop.f = ac.createBiquadFilter(); loop.f.type = 'bandpass'; loop.f.Q.value = 6; loop.g = ac.createGain(); loop.g.gain.value = 0; loop.o.connect(loop.f); loop.f.connect(loop.g); loop.g.connect(a.out); loop.o.start(); loop.on = true; loop.ac = ac; }
    const t = loop.ac.currentTime; loop.o.frequency.setTargetAtTime(60 + spin * 160, t, 0.05); loop.f.frequency.setTargetAtTime(500 + spin * 1600, t, 0.05); loop.g.gain.setTargetAtTime(spin * (firing ? 0.035 : 0.02), t, 0.05);
  }

  /* ---------------- state ---------------- */
  const st = { mag: PHYREX.magMax, reload: -1, reloadEmpty: false, trig: false, cool: 0, spin: 0, bloom: 0, kick: 0, flashT: 0, heat: 0, held: 0, recoilAcc: 0, recoilYawAcc: 0, settleT: 0, shown: true, lowered: 0, beat: 0, flags: {}, t: 0, tetherK: 1, fired: 0 };
  // the gun alone, as it stands (no hands, flash, heat or tethers), for a copy of it held somewhere else (js/finalboss.js: you, seen from behind)
  const parts = () => { const T = new Set(tethers.map((q) => q.m)), out = []; gun.updateMatrixWorld(true); const inv = gun.matrixWorld.clone().invert();
    (function walk(o) { if (!o.visible || o === cone || o === heatGlow || T.has(o) || (hands.R && (o === hands.R.g || o === hands.L.g))) return; if (o.isMesh) out.push({ geo: o.geometry, mat: o.material, m: inv.clone().multiply(o.matrixWorld) }); for (const c of o.children) walk(c); })(gun);
    return { list: out, M }; };
  const api = { root, parts, recoil: { pitch: 0, yaw: 0 }, stats: PHYREX, tracer, muzzleWorld, attachHands, hands, HP };
  function startReload() { if (PHYREX.infinite || st.reload >= 0 || st.mag === PHYREX.magMax) return false; st.reload = 0; st.reloadEmpty = st.mag === 0; st.flags = {}; return true; }
  api.fireDown = () => { st.trig = true; };
  api.aimDown = () => { st.aimHeld = true; };
  api.aimUp = () => { st.aimHeld = false; };
  api.fireUp = () => { if (st.trig && st.held > 0.15) SFX.tail(); st.trig = false; st.held = 0; };
  api.reload = startReload;
  api.show = () => { if (!st.shown) SFX.draw(); st.shown = true; };
  api.hide = () => { st.shown = false; api.fireUp(); };
  api.reset = () => { Object.assign(st, { mag: PHYREX.magMax, reload: -1, trig: false, cool: 0, spin: 0, bloom: 0, kick: 0, heat: 0, held: 0, recoilAcc: 0, recoilYawAcc: 0 }); magG.position.set(0, 0, -0.078); magG.visible = true; for (const T of tracers) killTracer(T); tracers.length = 0; };
  Object.defineProperties(api, { infinite: { get: () => !!PHYREX.infinite }, ads: { get: () => st.ads }, zoom: { get: () => lerp(1, PHYREX.adsZoom, ease(st.ads)) }, vmFov: { get: () => lerp(70, PHYREX.adsVmFov, ease(st.ads)) }, mag: { get: () => st.mag }, magMax: { get: () => PHYREX.magMax }, reloading: { get: () => st.reload >= 0 }, firing: { get: () => st.trig && st.cool >= 0 && st.reload < 0 }, spin: { get: () => st.spin } });

  const _o = new V3(), _d = new V3(), _r = new V3(), _u = new V3();
  function shoot(ctxIn) {
    if (!PHYREX.infinite) st.mag--; st.kick = 1; st.flashT = 0.035; st.bloom = Math.min(PHYREX.spreadMax, st.bloom + PHYREX.spreadPerShot); st.heat = Math.min(1, st.heat + 0.012); st.fired++;
    flash.visible = cone.visible = true; flashMat.rotation = Math.random() * TAU; flash.scale.setScalar(rnd(0.045, 0.075)); cone.rotation.z = Math.random() * TAU; cone.scale.setScalar(rnd(0.45, 0.75));
    for (const p of plates) p.g.rotation.x = p.rx + rnd(-0.03, 0.03);
    eject(); SFX.shot(st.spin);
    // recoil: up, and a little to either side (drifting right the longer you hold it)
    const ak = lerp(1, PHYREX.adsKick, st.ads), kp = PHYREX.kickPitch * rnd(0.8, 1.2) * ak, ky = PHYREX.kickYaw * (rnd(-1, 1) + 0.25 * Math.sin(st.fired * 0.7)) * ak;
    api.recoil.pitch += kp; api.recoil.yaw += ky; st.recoilAcc += kp; st.recoilYawAcc += ky; st.settleT = 0;
    // the ray
    if (!camera) return null;
    camera.getWorldPosition(_o); camera.getWorldDirection(_d); _r.set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); _u.crossVectors(_r, _d).normalize();
    const sp = (PHYREX.spread0 + st.bloom) * (ctxIn.sprint ? PHYREX.spreadRun : ctxIn.moving ? 1.3 : 1) * lerp(1, PHYREX.adsSpread, st.ads), a = Math.random() * TAU, r = Math.sqrt(Math.random()) * sp;
    const dir = _d.clone().addScaledVector(_r, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r).normalize();
    return { origin: _o.clone(), dir, dmgMul: PHYREX.dmgMul };
  }

  // the pose in view-camera space (where the pistol sat at 0.07, -0.06, -0.19; this is longer, so lower, further right, pointing in)
  const BASE = Object.assign({ x: 0.12, y: -0.135, z: -0.27, rx: -0.04, ry: 0.02, rz: 0.0 }, window.__pgb || {});
  api.BASE = BASE;
  const ADS = { x: 0, y: -SIGHT_Y, z: -0.13 }; api.ADS = ADS;
  const RT = { rz: -0.9, rx: 0.4, ry: 0.3, y: 0.07, x: -0.05, z: 0.05 }; api.RT = RT;   // the reload: how the gun is turned to show its magazine

  api.tick = function (dt, c = {}) {
    const shots = []; st.t += dt;
    api.recoil.pitch = 0; api.recoil.yaw = 0;
    const canFire = c.canFire !== false && st.shown && st.reload < 0 && st.lowered < 0.2;
    // the trigger
    if (st.trig && canFire) {
      st.held += dt; st.spin = Math.min(1, st.spin + dt / PHYREX.spinUp);
      st.cool -= dt;
      let n = 0;
      while (st.cool <= 0 && n < 3) {
        if (st.mag <= 0) { SFX.dry(); st.cool = 0.3; st.trig = false; startReload(); break; }
        const s = shoot(c); if (s) { shots.push(s); if (opts.onShot) opts.onShot(s.origin, s.dir, s); }
        st.cool += 1 / lerp(PHYREX.rpsMin, PHYREX.rpsMax, st.spin); n++;
      }
    } else {
      st.cool = Math.max(0, st.cool - dt); st.spin = Math.max(0, st.spin - dt / PHYREX.spinDown); st.held = 0;
      // the recoil settles back part of the way
      st.settleT += dt;
      if (st.recoilAcc > 0 && st.settleT > 0.06) { const k = 1 - Math.exp(-dt * 7), back = st.recoilAcc * k * PHYREX.settle; api.recoil.pitch -= back; st.recoilAcc -= st.recoilAcc * k; if (st.recoilAcc < 1e-4) st.recoilAcc = 0;
        const by = st.recoilYawAcc * k * PHYREX.settle; api.recoil.yaw -= by; st.recoilYawAcc -= st.recoilYawAcc * k; }
    }
    if (st.trig && st.cool > 0 && st.reload < 0) { /* between shots */ }
    st.bloom = Math.max(0, st.bloom - dt * PHYREX.spreadDecay * (st.trig ? 0.15 : 1));
    st.heat = Math.max(0, st.heat - dt * (st.trig ? 0.02 : 0.12));
    loopTick(st.spin, st.trig && canFire);

    // the reload
    if (st.reload >= 0) {
      st.reload += dt; const r = st.reload, F = st.flags;
      if (r > 0.5 && !F.a) { F.a = 1; SFX.magOut(); }
      if (r > 0.78 && !F.b) { F.b = 1; SFX.snap(); }
      if (r > 1.62 && !F.c) { F.c = 1; SFX.magIn(); }
      if (r > 1.72 && !F.d) { F.d = 1; SFX.grow(); }
      if (r > 2.0 && !F.e) { F.e = 1; SFX.bolt(); }
      if (r >= PHYREX.reloadTime) { st.reload = -1; st.mag = PHYREX.magMax; }
    }
    // the magazine and its strands
    const r = st.reload;
    let my = 0, mz = 0, mVis = true, tk = 1;
    if (r >= 0) {
      const pull = ease(win(r, 0.5, 0.78)) * 0.025;                                     // pulled: the strands stretch
      const drop = win(r, 0.78, 1.1); const away = ease(win(r, 1.1, 1.35));              // they snap; it falls away
      const back = 1 - ease(win(r, 1.25, 1.62));                                         // the new one comes up and seats
      if (r < 0.78) { my = -pull; } else if (r < 1.25) { my = -0.025 - drop * drop * 0.2 - away * 0.2; mz = drop * 0.03; } else { my = -back * 0.22; mz = back * 0.04; }
      mVis = !(r > 1.12 && r < 1.27);
      tk = r < 0.78 ? 1 : r < 1.72 ? 0 : ease(win(r, 1.72, 1.95));
    }
    magG.position.set(0, my, -0.078 + mz); magG.visible = mVis;
    for (const T of tethers) {
      const a = T.a, b = magG.position.clone().add(new V3(T.b.x, T.b.y + 0.004, T.b.z + 0.078 - 0.078)).add(new V3(0, 0, 0)); b.z = magG.position.z + (T.a.z + 0.078) * 1.0; b.x = T.b.x;
      b.y = magG.position.y - 0.03;
      const d = b.clone().sub(a), L = d.length() * tk; const th = 0.0022 * (r >= 0 && r < 0.78 ? 1 - ease(win(r, 0.5, 0.78)) * 0.6 : 1) * (0.7 + 0.3 * tk);
      T.m.visible = tk > 0.02; T.m.position.copy(a); T.m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); T.m.scale.set(th, Math.max(1e-4, L), th);
    }
    // the nodules: the ammo
    const lit = st.reload >= 0 ? ease(win(st.reload, 1.7, 2.3)) * nodes.length : Math.ceil(st.mag / PHYREX.magMax * nodes.length);
    nodes.forEach((n, i) => { n.material = i < lit ? M.node : M.nodeOff; });
    M.node.color.setRGB(0.75 + (st.trig ? 0.3 : 0.1) * (0.5 + 0.5 * Math.sin(st.t * (st.trig ? 30 : 4))), 0.06, 0.04);
    // breathing: the sinew throbs (slow at rest, hard while firing)
    st.beat += dt * (st.trig && canFire ? 9 : 1.2 + st.spin * 3);
    const beat = Math.pow(0.5 + 0.5 * Math.sin(st.beat * TAU * 0.5), 6);
    M.sinew.emissiveIntensity = 0.03 + beat * 0.1 + st.heat * 0.25;
    for (const p of pulseList) { const k = 1 + beat * 0.07 * p.k; p.m.scale.set(p.s.x * k, p.s.y * k, p.s.z); }
    for (const p of plates) p.g.rotation.x = lerp(p.g.rotation.x, p.rx, 1 - Math.exp(-dt * 25));
    glowLight.intensity = 0.03 + beat * 0.08;
    // the barrels spin; they glow with heat
    spinG.rotation.z -= dt * st.spin * 55;
    M.heat.color.setRGB(st.heat * 0.9, st.heat * 0.1, st.heat * 0.03);
    // the flash
    if (st.flashT > 0) { st.flashT -= dt; muzLight.intensity = 1.2; if (st.flashT <= 0) { flash.visible = cone.visible = false; muzLight.intensity = 0; } }
    // the pose: sway, bob, kick, running, lowered (switching / healing / reload tilt)
    const tgtLow = st.shown ? (c.low || 0) : 1; st.lowered = lerp(st.lowered, tgtLow, 1 - Math.exp(-dt * 14)); if (!st.shown && st.lowered > 0.97) st.lowered = 1;
    st.kick = Math.max(0, st.kick - dt * 18);
    const sx = c.swayX || 0, sy = c.swayY || 0, bob = c.bob || 0, bk = c.moving ? 1 : 0, run = c.sprint ? 1 : 0;
    st.run = lerp(st.run || 0, run, Math.min(1, dt * 6));
    // aiming down the sights: right up to the eye, the sight line on the middle of the view (the hands then sit low, the arms out of the picture)
    st.ads = clamp((st.ads || 0) + ((st.aimHeld && st.shown && st.reload < 0 && !c.sprint && st.lowered < 0.2 && c.canFire !== false) ? 1 : -1) * dt / PHYREX.adsTime, 0, 1);
    const A = ease(st.ads), hipK = 1 - A;
    const jit = st.kick * 0.0016 * (1 - 0.6 * A);
    const sw = 1 - 0.8 * A, B0 = { x: lerp(BASE.x, ADS.x, A), y: lerp(BASE.y, ADS.y, A), z: lerp(BASE.z, ADS.z, A), rx: lerp(BASE.rx, 0, A), ry: lerp(BASE.ry, 0, A), rz: lerp(BASE.rz, 0, A) };
    let x = B0.x + (sx * 0.6 + Math.sin(bob * 0.5) * 0.007 * bk) * sw + rnd(-jit, jit), y = B0.y + (-sy * 0.4 - Math.abs(Math.cos(bob * 0.5)) * 0.007 * bk) * sw - st.run * 0.04 + rnd(-jit, jit), z = B0.z + st.kick * lerp(0.022, 0.012, A);
    let rx = B0.rx + st.kick * lerp(0.045, 0.02, A) - st.run * 0.5, ry = B0.ry + sx * 1.4 * sw + st.run * 0.45, rz = B0.rz - sx * 1.1 * sw + st.run * 0.3;
    if (r >= 0) { const tilt = ease(r / 0.3) * (1 - ease((r - 1.7) / 0.5)); rz += tilt * RT.rz; rx += tilt * RT.rx; ry += tilt * RT.ry; y += tilt * RT.y; x += tilt * RT.x; z += tilt * RT.z;
      lever.position.z = 0.025 + Math.sin(win(r, 2.0, 2.2) * Math.PI) * 0.035; } else lever.position.z = 0.025;
    y -= st.lowered * 0.26; rx -= st.lowered * 0.9;
    gun.position.set(x, y, z); gun.rotation.set(rx, ry, rz);
    root.visible = st.lowered < 0.995;
    poseHands(r, st.reloadEmpty);
    // casings, tracers
    for (let i = casings.length - 1; i >= 0; i--) { const s = casings[i]; s.t += dt; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt; if (s.t > 0.8) { s.m.parent && s.m.parent.remove(s.m); casings.splice(i, 1); } }
    // (the head runs on to the hit, the tail follows it in; once the tail reaches the hit, or after 0.4 s whatever happens, it is gone)
    for (let i = tracers.length - 1; i >= 0; i--) { const T = tracers[i]; T.s += T.speed * dt; T.age += dt; const head = Math.min(T.L, T.s), tail = Math.min(T.L, Math.max(0, T.s - T.seg));
      if (tail >= T.L - 1e-3 || T.age > 0.4) { killTracer(T); tracers.splice(i, 1); continue; }
      T.m.position.copy(T.from).addScaledVector(T.dir, tail); T.m.scale.set(1, 1, Math.max(0.01, head - tail)); T.m.material.opacity = 0.55 * (1 - T.age / 0.4); }
    return shots;
  };

  api.dispose = function () {
    if (loop.on) { try { loop.o.stop(); loop.g.disconnect(); } catch (e) {} loop.on = false; }
    for (const s of casings) s.m.parent && s.m.parent.remove(s.m); casings.length = 0;
    for (const T of tracers) killTracer(T); tracers.length = 0;
    root.parent && root.parent.remove(root);
    for (const d of disposables) d.dispose && d.dispose();
  };

  if (opts.hands !== false) attachHands().catch((e) => console.warn('phyrexgun hands', e));
  return api;
}
