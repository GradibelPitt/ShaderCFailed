// The loop ending, Session 10 (playroom.html#session10): THE KERNEL died, but a breach was still closed, so it was simply compiled again.
// You open your eyes in the playroom, full colour, sunlight, as if nothing ever happened (glitch is off: the page is opened with ?noglitch).
// The man sits in the ball pit with his back to you and never moves. For about a second a small line shows in the bottom-right corner:
// SESSION 10 - PATIENT S-0417 - STAMP 100%. Nothing else; the room plays as it always does (so it all starts again from here).
// js/playroom.js imports this only for #session10 and hands over what it needs.
const MSG = 'SESSION 10 - PATIENT S-0417 - STAMP 100%';

export function run({ THREE, scene, player, placeCamera, PIT }) {
  if (window.SCF_SAVE) window.SCF_SAVE.set('ending', 'loop');

  // you: by the pink cushion where the game began, looking across at the pit
  const cx = (PIT.x0 + PIT.x1) / 2, cz = (PIT.z0 + PIT.z1) / 2;
  player.pos.set(-3.4, player.pos.y, 6.6); player.vel.set(0, 0, 0);   // a few steps out from the pink cushion, open floor
  player.yaw = Math.atan2(-(cx - player.pos.x), -(cz - player.pos.z)); player.pitch = 0.04;
  placeCamera(0);

  // the man, sitting in the balls, his back to you (the same man as in the cinema booth's picture: js/booth.js)
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const PM = { shirt: std({ color: 0x4d5763, roughness: 0.85 }), trousers: std({ color: 0x272a30, roughness: 0.85 }), skin: std({ color: 0xc4a08a, roughness: 0.7 }), hair: std({ color: 0x1b1714, roughness: 0.9 }) };
  const cap3 = (r, len, mat) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat); m.castShadow = true; m.receiveShadow = true; return m; };
  const man = new THREE.Group(); man.position.set(cx + 0.15, 0, cz - 0.15); man.rotation.y = 0.12; scene.add(man);   // he faces -z, away from you
  const hips = new THREE.Group(); hips.position.y = 0.36; man.add(hips);   // sitting up on the balls
  for (const s of [-1, 1]) {   // legs out in front of him, under the balls
    const th = cap3(0.08, 0.36, PM.trousers); th.rotation.x = Math.PI / 2; th.position.set(s * 0.11, 0.02, -0.22); hips.add(th);
    const sh = cap3(0.07, 0.36, PM.trousers); sh.rotation.x = Math.PI / 2 - 0.25; sh.position.set(s * 0.11, -0.05, -0.62); hips.add(sh);
  }
  const torso = new THREE.Group(); torso.rotation.x = -0.12; hips.add(torso);   // a little slumped forward
  { const b = cap3(0.17, 0.42, PM.shirt); b.position.y = 0.32; b.scale.set(1, 1, 0.7); torso.add(b); }
  const neck = new THREE.Group(); neck.position.y = 0.64; neck.rotation.x = -0.28; torso.add(neck);   // head down
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), PM.skin); h.position.y = 0.12; h.scale.set(0.92, 1.08, 1); h.castShadow = true; neck.add(h);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), PM.hair); hr.position.y = 0.135; hr.rotation.x = -0.25; neck.add(hr); }
  for (const s of [-1, 1]) {   // arms hanging, hands in his lap
    const sh = new THREE.Group(); sh.position.set(s * 0.21, 0.54, 0); sh.rotation.x = -0.5; torso.add(sh);
    const up = cap3(0.05, 0.22, PM.shirt); up.position.y = -0.15; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.3; el.rotation.x = -0.7; sh.add(el);
    const fo = cap3(0.042, 0.2, PM.skin); fo.position.y = -0.13; el.add(fo);
  }

  // the line in the corner: there and gone
  const el = document.createElement('div');
  el.textContent = MSG;
  el.style.cssText = 'position:fixed;right:18px;bottom:14px;z-index:60;pointer-events:none;font:11px/1 ui-monospace,Consolas,monospace;letter-spacing:.12em;color:rgba(255,255,255,.78);text-shadow:0 0 4px rgba(0,0,0,.6);opacity:0';
  document.body.appendChild(el);
  const t0 = performance.now();
  let shown = false, ach = false;
  function tick(now) {
    if (window.SCF_LOADING && window.SCF_LOADING.active) { requestAnimationFrame(tick); return; }
    const t = (now - (tick.s || (tick.s = now))) / 1000;
    if (t > 7.5 && t < 8.7) { el.style.opacity = ((Math.floor(t * 30) % 7 === 0) ? 0.2 : 1).toString(); shown = true; }
    else el.style.opacity = '0';
    if (shown && t > 10 && !ach) { ach = true; if (window.SCF_ACH) window.SCF_ACH.unlock('loop'); }
    if (t < 11) requestAnimationFrame(tick); else el.remove();
  }
  requestAnimationFrame(tick);
  return { man, t0 };
}
