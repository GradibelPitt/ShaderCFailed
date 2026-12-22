// The projection booth behind the back wall of the cinema's big hall (js/store.js builds the hall and calls buildBooth).
// From the service corridor behind the exit door at the top of the hall, a side door marked PROJECTION leads along a short passage
// into the booth: two projectors on their stands aimed through the ports, a long window over the seats and the screen, and two
// things you can use: the CHANNEL console (E: the next reel on the big screen) and an unmarked red button (E: a low roar, the same
// voice as the one in the pool hall's tunnels, every time).
// After the fourth reel the whole window, not the screen, goes to static. Then, through the same glass, from the same height,
// the pool hall seen from above: a man at the far side of the ball pit, throwing balls up at you, one after another.
// Press the button in time with his throws. One round of six steady throws (user 2026-12-19); two mistakes allowed.
// Lose the beat: the view tears back to static, the hall returns, the console offers a retry (from the round you lost).
// Keep it: he stops, looks up at you, and the pool hall drops to bare grey boxes (the simulation failing to compile) before the hall
// comes back (save key boothSync; the cinema's breach, SCF_BREACH 'cinema'). Then, on the big screen's grey still, he climbs out of the
// pit and walks out under the bottom of the frame; the screen goes black and tears open down the middle, the hall going grey row by row,
// and grey steps lead up onto the stage: walk into the light to reach the backstage (backstage.html, js/backstage.js). It stays open.
// How the view works: the pool hall is a small separate scene rendered each frame from a camera that mirrors yours through the window
// (same rotation; position mapped window-to-window and scaled), so the glass is a real window onto it. Its near side is clipped away.
// Debug: ?booth starts in the booth (store.html); window.__booth.go() / .skip() (straight to the rhythm) / .win() / .leave() (the walk-out
// and the tear) / .open() / .enter() (onto the stage by the tear) / .reset().
import * as THREE from 'three';
import { buildPoolView } from './poolview.js';
import { buildBoothRoom } from './boothroom.js';
import { warmShaders, idle } from './shaderwarm.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Where everything goes, in the store scene's coordinates. store.js needs this before it builds the hall's back wall (the window gap)
// and the service corridor's east wall (the door gap), and for the ceilings.
export function boothLayout(HALL, YD, DCOR) {
  const SX = (HALL.x0 + HALL.x1) / 2, ZF = HALL.z0 - 0.075;               // the screen's centre line; the booth side of the hall's back wall
  // Up where the projectors always were: the ports in the back wall are 3.6 m over the top row (store.js), so the booth's floor is
  // 2.6 m over it and the lenses look out a metre above that floor, through the glass. A stair climbs to it from the service corridor.
  const PY = YD + 3.6, BF = PY - 1.0;
  const BOOTH = { x0: SX - 6, x1: SX + 6, z0: ZF - 4.6, z1: ZF, c: BF + 3.2 };
  const WIN = { x0: SX - 4, x1: SX + 4, y0: BF + 0.62, y1: BF + 1.95 };     // at a grown-up's eye (you are full size in the cinema: js/store.js); the ports' height is inside it
  const DOOR = { z0: HALL.z0 - 3.0, z1: HALL.z0 - 1.8, y1: YD + 2.4 };      // in the service corridor's east wall, 2 m in from the exit door
  const PASS = { x0: DCOR.x1, x1: BOOTH.x0, z0: DOOR.z0, z1: DOOR.z1, c: BF + 2.6 };   // the stair up
  return { SX, ZF, BOOTH, WIN, DOOR, PASS, YD, PY, BF, rects: [BOOTH, PASS] };
}

export function buildBooth(C) {
  const { stage, renderer, camera, solid, inR, HALL, L, player, scr, audio, save } = C;
  const YC = C.YD, YD = L.BF;   // YC: the service corridor's floor (the top row's height); YD here: the booth's floor, up by the ports
  const { SX, ZF, BOOTH, WIN, PASS } = L;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function bx(x0, x1, y0, y1, z0, z1, mat, coll, parent = stage) {
    const m = new THREE.Mesh(boxGeo, mat); m.scale.set(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    parent.add(m); if (coll) solid(x0, x1, z0, z1, y0, y1); return m;
  }
  function cTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.userData.g = g; t.userData.cv = cv; return t; }

  /* ---------------------------------------------------------------- */
  /* the room (js/boothroom.js: the walls, the machines, the desk, the button, the lights)  */
  /* ---------------------------------------------------------------- */
  const R = buildBoothRoom({ stage, renderer, solid, L, YC });
  const { monTex, syncLamp, rowLamps, winL } = R;
  solid(WIN.x0, WIN.x1, HALL.z0 - 0.04, HALL.z0 + 0.04, WIN.y0, WIN.y1);   // the glass stops you

  /* ---------------------------------------------------------------- */
  /* the pool hall, as seen from up here (its own little scene)        */
  /* ---------------------------------------------------------------- */
  // in the playroom's own measures (js/playroom.js): room x -7.2..7.2, z -5..25, 3.6 high; pool x -4.2..4.2, z 10..22; pit x -1.1..1.9, z 0.7..3.3
  const S = 0.4, WB = new V3(SX, (WIN.y0 + WIN.y1) / 2, HALL.z0), WP = new V3(0.4, 3.28, -4.4);   // window centre here, and there (high, so you look down over the slide by the wall at him); scale there/here
  const clipPlane = new THREE.Plane(new V3(0, 0, 1), -WP.z);
  // the room itself is the playroom's own, built by the same code (js/poolview.js, copied from js/playroom.js)
  const PVB = buildPoolView(renderer), PV = PVB.scene, PIT = { ...PVB.PIT, h: PVB.PIT.rimH, t: PVB.PIT.rimT };
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   // its lamps cast shadows; drawn only for it
  const PM = {
    ball: std({ color: 0xffffff, roughness: 0.32 }),
    shirt: std({ color: 0x4d5763, roughness: 0.85 }),
    trousers: std({ color: 0x272a30, roughness: 0.85 }),
    skin: std({ color: 0xc4a08a, roughness: 0.7 }),
    hair: std({ color: 0x1b1714, roughness: 0.9 }),
  };
  const BALLC = [0xd993c2, 0xc4d232, 0x7fe3a8, 0xe8742e, 0xe8eee8].map((c) => new THREE.Color(c));   // the playroom's ball colours

  // the man at the far side of the pit, facing you
  const man = new THREE.Group(); man.position.set(0.4, 0, PIT.z1 + PIT.t + 0.32); PV.add(man);
  const cap3 = (r, len, mat) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat); m.castShadow = true; return m; };
  const legs = []; for (const s of [-1, 1]) { const leg = cap3(0.075, 0.72, PM.trousers); leg.position.set(s * 0.1, 0.45, 0); man.add(leg); legs.push(leg); }
  const hips = new THREE.Group(); hips.position.y = 0.9; man.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  { const b = cap3(0.17, 0.42, PM.shirt); b.position.y = 0.3; b.scale.set(1, 1, 0.7); torso.add(b); }
  const neck = new THREE.Group(); neck.position.y = 0.62; torso.add(neck);
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), PM.skin); h.position.y = 0.12; h.scale.set(0.92, 1.08, 1); neck.add(h);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), PM.hair); hr.position.y = 0.135; hr.rotation.x = 0.35; neck.add(hr); }
  const arm = (s) => { const sh = new THREE.Group(); sh.position.set(s * 0.21, 0.52, 0); torso.add(sh); const up = cap3(0.05, 0.22, PM.shirt); up.position.y = -0.15; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el); const fo = cap3(0.042, 0.2, PM.skin); fo.position.y = -0.13; el.add(fo);
    const hand = new THREE.Object3D(); hand.position.set(0, -0.29, -0.02); el.add(hand); return { sh, el, hand }; };
  const AR = arm(-1), AL = arm(1);   // he faces -z, so his right hand is at -x
  AL.sh.rotation.z = 0.08; AR.sh.rotation.z = -0.08;

  // the balls he throws
  const flying = [];
  const flyM = new THREE.Mesh(new THREE.SphereGeometry(0.086, 22, 16), PM.ball); flyM.castShadow = true;
  const ballMs = BALLC.map((c) => { const m = PM.ball.clone(); m.color.copy(c); return m; });   // one material a colour, shared by every ball he throws
  function newBall(i) { const m = flyM.clone(); m.material = ballMs[i % ballMs.length]; PV.add(m); return m; }
  let heldBall = null;

  // grey boxes: what the place is made of, underneath
  const greyTex = cTex(128, 128, (g, w) => { g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, w, w); g.strokeStyle = '#6e6e6e'; g.lineWidth = 2; for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } });
  greyTex.wrapS = greyTex.wrapT = THREE.RepeatWrapping;
  const greyM = std({ map: greyTex, roughness: 0.9 });
  const greyPlain = std({ color: 0x9a9a9a, roughness: 0.9 });
  let grey = false;
  function goGrey() {
    if (grey) return; grey = true;
    PV.traverse((o) => { if (!o.isMesh) return; if (o.isInstancedMesh) { o.instanceColor = null; o.material = greyPlain; } else o.material = o.geometry.type === 'PlaneGeometry' ? greyM : greyPlain; });
    PV.background = new THREE.Color(0x5a5a5a);
    for (const L of PVB.lamps) { for (const l of [L.ra, L.sp, L.bounce]) l.color.set(0xffffff); }
  }

  // the portal: a camera that mirrors yours through the window
  const vcam = new THREE.PerspectiveCamera(80, 1, 0.01, 80); vcam.rotation.order = 'YXZ';
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const _sz = new THREE.Vector2();
  function renderPortal() {
    renderer.getDrawingBufferSize(_sz);
    const w = Math.max(4, Math.round(_sz.x * 0.75)), h = Math.max(4, Math.round(_sz.y * 0.75));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    glassMat.uniforms.uRes.value.copy(_sz);
    vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.near = Math.max(0.004, camera.near * S); vcam.updateProjectionMatrix();
    vcam.position.copy(camera.position).sub(WB).multiplyScalar(S).add(WP); vcam.quaternion.copy(camera.quaternion); vcam.updateMatrixWorld();
    PVB.captureEnv(); PVB.wUni.uCam.value.copy(vcam.position); renderer.shadowMap.needsUpdate = true;
    const prevT = renderer.getRenderTarget(), prevC = renderer.clippingPlanes;
    renderer.clippingPlanes = [clipPlane]; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(PV, vcam);
    renderer.setRenderTarget(prevT); renderer.clippingPlanes = prevC;
  }
  // the still the big screen keeps afterwards: the grey pool from up here, him looking up
  let stillRT = null;
  // Everything the switch to the pool will need, done once while the store is still behind its loading screen, so nothing stalls
  // the first time the glass turns: the pool's environment map, every shader it draws with (with the window's clip plane and the
  // lamps' shadows, as it is drawn), its textures on the card, the thrown balls, the grey-box materials, the still for the big screen.
  async function prewarm() {
    try {
      vcam.fov = camera.fov; vcam.aspect = camera.aspect || 1; vcam.near = 0.008; vcam.updateProjectionMatrix();
      vcam.position.set(WP.x, WP.y - 0.15, WP.z - 0.6); vcam.rotation.set(-0.35, Math.PI, 0); vcam.updateMatrixWorld();
      await warmShaders(renderer, PV, vcam);   // a few at a time, so the pictures below do not stall the page
      PVB.captureEnv(); await idle();
      R.captureEnv(); await idle();
      vcam.fov = camera.fov; vcam.aspect = camera.aspect || 1; vcam.near = 0.008; vcam.updateProjectionMatrix();
      vcam.position.set(WP.x, WP.y - 0.15, WP.z - 0.6); vcam.rotation.set(-0.35, Math.PI, 0); vcam.updateMatrixWorld();
      // stand-ins for what is only made later: a thrown ball, and one of everything in grey (instanced too, without colours)
      const tmp = [newBall(0), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), greyM), new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), greyPlain), new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), greyPlain, 1)];
      tmp.forEach((m, i) => { m.position.set(0.4 + i * 0.3, 1.5, -3.8); PV.add(m); });
      if (!stillRT) stillRT = new THREE.WebGLRenderTarget(512, 352, { type: THREE.HalfFloatType });
      if (rt.width < 16) rt.setSize(256, 160);
      await warmShaders(renderer, PV, vcam);   // again, with the reflections and the stand-ins
      const prevT = renderer.getRenderTarget(), prevC = renderer.clippingPlanes;
      renderer.clippingPlanes = [clipPlane];
      renderer.compile(PV, vcam);
      renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(PV, vcam);
      renderer.setRenderTarget(stillRT); renderer.clear(); renderer.render(PV, vcam);
      renderer.setRenderTarget(prevT); renderer.clippingPlanes = prevC;
      for (const m of tmp) { PV.remove(m); if (m !== tmp[0]) m.geometry.dispose(); }
    } catch (e) { console.warn('booth prewarm', e); }
  }
  // the still is drawn from the pool view, which can leave a bad texel (NaN or Inf) in it: the screen reads such a texel as plain grey and caps blown-out ones
  // (bloomed, one bad texel turns into a black square over the whole view)
  function safeMap(m) {
    if (m.userData.scfSafeMap) return; m.userData.scfSafeMap = true;
    const line = 'vec4 sampledDiffuseColor = texture2D( map, vMapUv );';
    if (THREE.ShaderChunk.map_fragment.indexOf(line) < 0) return;
    const chunk = THREE.ShaderChunk.map_fragment.replace(line, line + ' sampledDiffuseColor = min( mix( sampledDiffuseColor, vec4( 0.3, 0.3, 0.3, 1.0 ), vec4( any( equal( floatBitsToUint( sampledDiffuseColor ) & uvec4( 0x7f800000u ), uvec4( 0x7f800000u ) ) ) ) ), vec4( 4.0 ) );');
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', chunk); };
    m.customProgramCacheKey = () => 'scfSafeMap'; m.needsUpdate = true;
  }
  const stillCam = new THREE.PerspectiveCamera(46, 512 / 352, 0.05, 60); stillCam.userData.fovUser = false; stillCam.updateProjectionMatrix(); stillCam.position.set(0.4, 3.1, -4.3); stillCam.lookAt(0.4, 0.6, 3.6);
  function makeStill(again) {   // again: once more, as the frame moves on (he walks out of it): the environment as it was
    if (!stillRT) stillRT = new THREE.WebGLRenderTarget(512, 352, { type: THREE.HalfFloatType });
    if (!again) PVB.captureEnv(); PVB.wUni.uCam.value.copy(stillCam.position); renderer.shadowMap.needsUpdate = true;
    const prevT = renderer.getRenderTarget(), prevC = renderer.clippingPlanes;
    renderer.clippingPlanes = [clipPlane]; renderer.setRenderTarget(stillRT); renderer.clear(); renderer.render(PV, stillCam); renderer.setRenderTarget(prevT); renderer.clippingPlanes = prevC;
    if (scr.mesh) { const m = scr.mesh.material; safeMap(m); if (m.map !== stillRT.texture) { m.map = stillRT.texture; m.needsUpdate = true; } m.color.set(0xb0b4b8); }
  }

  /* ---------------------------------------------------------------- */
  /* the glass                                                         */
  /* ---------------------------------------------------------------- */
  const glassMat = new THREE.ShaderMaterial({
    uniforms: { tPortal: { value: rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uStatic: { value: 0 }, uPortal: { value: 0 }, uTear: { value: 0 }, uHit: { value: new THREE.Vector2(0, 0) }, uHitT: { value: 99 }, uCatch: { value: 0 } },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tPortal; uniform vec2 uRes, uHit; uniform float uTime, uStatic, uPortal, uTear, uHitT, uCatch; varying vec3 vW;
      float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec2 suv = gl_FragCoord.xy / uRes;
        float d = distance(vW.xy, uHit), rip = uHitT < 3.0 ? sin(d * 26.0 - uHitT * 30.0) * exp(-uHitT * 3.5) * exp(-d * 1.6) : 0.0;
        float tear = uTear * (hash(vec2(floor(gl_FragCoord.y / 6.0), floor(uTime * 24.0))) - 0.5) * 0.08;
        vec3 portal = uPortal > 0.0 ? texture2D(tPortal, suv + vec2(rip * 0.006 + tear, rip * 0.004)).rgb * 1.18 : vec3(0.0);
        portal = min(mix(portal, vec3(0.3), vec3(any(equal(floatBitsToUint(portal) & uvec3(0x7f800000u), uvec3(0x7f800000u))))), vec3(4.0));   // (a bad texel of the pool view, NaN or Inf, would black out the whole view once the bloom spreads it)   // (the playroom is drawn at exposure 1.0, the store at 0.85)
        float n = hash(floor(gl_FragCoord.xy / 2.0) + fract(uTime * 61.0) * vec2(193.0, 71.0));
        float roll = 0.75 + 0.25 * smoothstep(0.0, 0.08, abs(fract(suv.y * 0.6 - uTime * 0.35) - 0.5));
        vec3 st = vec3(n * n * 1.25 * roll) * vec3(0.92, 0.97, 1.0) * (0.85 + 0.15 * sin(gl_FragCoord.y * 1.7));
        float hi = 0.04 * smoothstep(0.6, 1.0, sin(vW.x * 0.9 + vW.y * 1.7)) + 0.015;   // a little dust and a streak of reflection
        vec3 col = mix(vec3(hi), portal, uPortal);
        col = mix(col, st, uStatic);
        col += vec3(0.6, 0.7, 0.8) * max(rip, 0.0) * 0.12 * uPortal;
        col += vec3(0.62, 0.86, 1.0) * uCatch * uPortal * (0.5 * exp(-d * 1.5) + 0.07 + 0.55 * smoothstep(0.07, 0.0, abs(d - (1.0 - uCatch) * 1.7)) * uCatch);   // caught: the pane lights up from where it struck, a ring running out
        float a = mix(0.16 + hi, 1.0, max(uPortal, uStatic));
        gl_FragColor = vec4(col, a);
      }`,
  });
  { const w = WIN.x1 - WIN.x0, h = WIN.y1 - WIN.y0;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); g.position.set(SX, (WIN.y0 + WIN.y1) / 2, HALL.z0 - 0.01); g.rotation.y = Math.PI; g.renderOrder = 2; stage.add(g);   // faces the booth
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: 0x0b0f14, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false })); o.position.set(SX, (WIN.y0 + WIN.y1) / 2, HALL.z0 + 0.01); stage.add(o); }   // and the hall
  // this round's balls, marked on the glass where you look (user 2026-12-17): a tick for each one caught, a cross for each one missed, a dim ring for the ones still to come.
  // The console's green/red lamps stay as they are; this repeats them big on the glass, only while a round runs.
  // Pixel art (user 2026-12-17): each mark is a 12x12 sprite drawn cell by cell on a tiny canvas and shown with nearest filtering, so the pixels stay square.
  const PX = {
    tick: ['............','..........##','.........###','........###.','.......###..','##....###...','###..###....','.#####......','..####......','...##.......','............','............'],
    cross: ['............','.##......##.','.###....###.','..###..###..','...######...','....####....','....####....','...######...','..###..###..','.###....###.','.##......##.','............'],
    ring: ['............','............','....####....','...#....#...','..#......#..','..#......#..','..#......#..','..#......#..','...#....#...','....####....','............','............'],
  };
  const MK = { cell: 16, sig: '' };
  MK.cw = MK.cell * 6; MK.ch = MK.cell;
  MK.tex = cTex(MK.cw, MK.ch, () => {});
  MK.tex.magFilter = THREE.NearestFilter; MK.tex.minFilter = THREE.NearestFilter; MK.tex.generateMipmaps = false;
  MK.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96 * MK.ch / MK.cw), new THREE.MeshBasicMaterial({ map: MK.tex, transparent: true, depthWrite: false, toneMapped: false }));
  MK.mesh.position.set(SX, WIN.y1 - 0.14, HALL.z0 - 0.03); MK.mesh.rotation.y = Math.PI; MK.mesh.renderOrder = 3; MK.mesh.visible = false; stage.add(MK.mesh);
  function paintMarks(list) {   // list: 0 to come, 1 caught, 2 missed
    const g = MK.tex.userData.g, C = MK.cell, n = list.length, x0 = Math.round((MK.cw - n * C) / 2);
    g.clearRect(0, 0, MK.cw, MK.ch);
    list.forEach((k, i) => {
      const art = k === 1 ? PX.tick : k === 2 ? PX.cross : PX.ring, col = k === 1 ? '#3aff6a' : k === 2 ? '#ff2a1a' : '#4a4638', ox = x0 + i * C + 2, oy = 2;
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (art[y][x] === '#') {   // a dark one-pixel outline, then the colour
        g.fillStyle = 'rgba(0,0,0,0.8)'; g.fillRect(ox + x - 1, oy + y - 1, 3, 3); }
      g.fillStyle = col;
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (art[y][x] === '#') g.fillRect(ox + x, oy + y, 1, 1);
    });
    MK.tex.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- */
  /* sound                                                             */
  /* ---------------------------------------------------------------- */
  const AH = [[620, 5, 1], [1050, 7, 0.5], [2500, 8, 0.06]], OO = [[320, 6, 1], [800, 8, 0.45], [2400, 8, 0.05]];
  let SA = null;   // { AC, out, noise, rev, stat, hum }
  function snd() {
    const a = audio(); if (!a) return null;
    if (SA && SA.AC === a.AC) return SA;
    const AC = a.AC, len = Math.floor(AC.sampleRate * 4), ir = AC.createBuffer(2, len, AC.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4) - lp) * 0.14; d[i] = lp * 1.6; } }
    const rev = AC.createConvolver(); rev.buffer = ir; rev.connect(a.out);
    const ns = AC.createBufferSource(); ns.buffer = a.noise; ns.loop = true; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.45; const stat = AC.createGain(); stat.gain.value = 0; ns.connect(bp); bp.connect(stat); stat.connect(a.out); ns.start();
    const blen = AC.sampleRate * 4, bb = AC.createBuffer(1, blen, AC.sampleRate), bd = bb.getChannelData(0); let b = 0; for (let i = 0; i < blen; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = b * 3.5; }
    const hs = AC.createBufferSource(); hs.buffer = bb; hs.loop = true; const hl = AC.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 170; const hum = AC.createGain(); hum.gain.value = 0;
    const ho = AC.createOscillator(); ho.frequency.value = 49; const hog = AC.createGain(); hog.gain.value = 0.18; ho.connect(hog); hog.connect(hum); hs.connect(hl); hl.connect(hum); hum.connect(a.out); hs.start(); ho.start();
    SA = { AC, out: a.out, noise: a.noise, rev, stat, hum }; return SA;
  }
  function voice(A, dst, t, dur, f0, f1, peak, vowel, rough = 0) {   // as in the pool hall's tunnels (js/playroom.js, js/poolflip.js)
    const AC = A.AC, o = AC.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.94, t); o.frequency.linearRampToValueAtTime(f0, t + dur * 0.2); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const vib = AC.createOscillator(), vg = AC.createGain(); vib.frequency.value = 4.6 + Math.random() * 1.4 + rough * 3;
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f0 * (0.022 + rough * 0.03), t + dur * 0.5); vib.connect(vg); vg.connect(o.frequency);
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.5, dur * 0.25)); g.gain.setValueAtTime(peak, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, q, a] of vowel) { const bf = AC.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f; bf.Q.value = q; const ga = AC.createGain(); ga.gain.value = a; o.connect(bf); bf.connect(ga); ga.connect(g); }
    if (rough > 0) { const am = AC.createGain(); am.gain.value = 1 - rough * 0.5; const l = AC.createOscillator(); l.type = 'sawtooth'; l.frequency.value = 24 + Math.random() * 20;
      const lg = AC.createGain(); lg.gain.value = rough * 0.5; l.connect(lg); lg.connect(am.gain); g.connect(am); am.connect(dst); l.start(t); l.stop(t + dur + 0.05); }
    else g.connect(dst);
    o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }
  // the low roar: the pool hall's "one that is not crying at all" (84 -> 46 Hz and 59 -> 33 Hz, fully rough) with the deep sine
  // under it, cut to 1.4 s so it can be pressed in time
  function roar() {
    const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime + 0.01, dur = 1.4;
    const bus = AC.createGain(); bus.gain.value = 1.15; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2980; lp.Q.value = 0.3; bus.connect(lp);
    lp.connect(A.rev); const dry = AC.createGain(); dry.gain.value = 0.58; lp.connect(dry); dry.connect(A.out);
    voice(A, bus, t, dur, 84, 46, 0.6, AH, 1); voice(A, bus, t + 0.01, dur, 59, 33, 0.45, OO, 1);
    const o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(46, t); o.frequency.linearRampToValueAtTime(34, t + dur);
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur + 0.35);
  }
  function blip(f, dur, type, peak, at = 0) { const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime + at, o = AC.createOscillator(); o.type = type; o.frequency.value = f; const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur + 0.02); }
  function noiseHit(f, q, dur, peak) { const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime, s = AC.createBufferSource(); s.buffer = A.noise; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = AC.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(bp); bp.connect(g); g.connect(A.out); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  function clunk() { blip(170, 0.12, 'square', 0.05); noiseHit(2600, 1.2, 0.05, 0.25); blip(90, 0.18, 'sine', 0.2); }
  function thump() { const A = snd(); if (!A) return; const AC = A.AC, t = AC.currentTime, o = AC.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18); const g = AC.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + 0.3); noiseHit(700, 1, 0.08, 0.18); }
  function ting() { blip(2093, 0.55, 'sine', 0.06); blip(3322, 0.36, 'sine', 0.035); blip(5588, 0.16, 'sine', 0.018); blip(640, 0.07, 'triangle', 0.08); noiseHit(4200, 1.6, 0.035, 0.16); }   // caught: struck glass, clear and high, and the ball's hard little bounce
  function errBeep() { blip(196, 0.5, 'square', 0.035); blip(147, 0.9, 'square', 0.035, 0.42); }

  /* ---------------------------------------------------------------- */
  /* the big screen's reels                                            */
  /* ---------------------------------------------------------------- */
  const sg = scr.g, SW = 256, SH = 160;
  function film(t) {   // flicker, dust, a scratch
    const k = 0.85 + Math.random() * 0.2; sg.fillStyle = `rgba(0,0,0,${1 - k})`; sg.fillRect(0, 0, SW, SH);
    for (let i = 0; i < 6; i++) { sg.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,240,0.5)'; sg.fillRect(Math.random() * SW, Math.random() * SH, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    if (Math.random() < 0.4) { sg.fillStyle = 'rgba(255,255,240,0.25)'; sg.fillRect((Math.sin(t * 0.7) * 0.5 + 0.5) * SW, 0, 1, SH); }
    const id = sg.getImageData(0, 0, SW, SH), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; } sg.putImageData(id, 0, 0);
  }
  const REELS = ['NO SIGNAL', 'TEST', 'LEADER', 'REEL 04', 'REEL ??'];
  function paintReel(ch, t) {
    sg.save();
    if (ch === 1) {   // colour bars
      const C7 = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'], bw = SW / 7;
      C7.forEach((c, i) => { sg.fillStyle = c; sg.fillRect(i * bw, 0, bw + 1, SH * 0.67); });
      C7.slice().reverse().forEach((c, i) => { sg.fillStyle = i % 2 ? '#111' : c; sg.fillRect(i * bw, SH * 0.67, bw + 1, SH * 0.08); });
      ['#00214c', '#ffffff', '#32006a', '#131313'].forEach((c, i) => { sg.fillStyle = c; sg.fillRect(i * SW / 4, SH * 0.75, SW / 4 + 1, SH * 0.25); });
      sg.fillStyle = '#000'; sg.fillRect(SW / 2 - 46, 8, 92, 16); sg.fillStyle = '#ddd'; sg.font = 'bold 11px monospace'; sg.textAlign = 'center'; sg.fillText('SCREEN 1 TEST', SW / 2, 20);
    } else if (ch === 2) {   // the countdown leader, over and over
      const n = 8 - (Math.floor(t) % 6), f = t % 1;
      sg.fillStyle = '#8a8a86'; sg.fillRect(0, 0, SW, SH);
      sg.fillStyle = '#5a5a56'; sg.beginPath(); sg.moveTo(SW / 2, SH / 2); sg.arc(SW / 2, SH / 2, 140, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); sg.closePath(); sg.fill();
      sg.strokeStyle = '#eee'; sg.lineWidth = 2; for (const r of [52, 62]) { sg.beginPath(); sg.arc(SW / 2, SH / 2, r, 0, 7); sg.stroke(); }
      sg.beginPath(); sg.moveTo(0, SH / 2); sg.lineTo(SW, SH / 2); sg.moveTo(SW / 2, 0); sg.lineTo(SW / 2, SH); sg.stroke();
      sg.fillStyle = '#111'; sg.font = 'bold 84px Georgia, serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText(String(n), SW / 2, SH / 2 + 4);
    } else if (ch === 3) {   // a title card
      sg.fillStyle = '#060606'; sg.fillRect(0, 0, SW, SH); sg.textAlign = 'center'; sg.textBaseline = 'middle';
      sg.fillStyle = '#e8e4d8'; sg.font = 'bold 26px Georgia, serif'; sg.fillText('LUCID CARE', SW / 2, 56);
      sg.font = '11px Georgia, serif'; sg.fillStyle = '#b8b4a8'; sg.fillText('MEMORY TRAINING', SW / 2, 84); sg.fillText('SESSION 04  ·  PATIENT S-0417', SW / 2, 102);
      sg.fillStyle = '#6a6860'; sg.font = '9px monospace'; sg.fillText('PLEASE REMAIN SEATED', SW / 2, 136);
    } else if (ch === 4) {   // the ball pit from above, wrong colours, rolling
      sg.fillStyle = '#d8d0c0'; sg.fillRect(0, 0, SW, SH);
      sg.fillStyle = '#5ab4d0'; sg.fillRect(SW * 0.2, SH * 0.62, SW * 0.6, SH * 0.5);
      const r = mulberry32(7); sg.fillStyle = '#2e64c8'; sg.fillRect(SW * 0.36, SH * 0.2, SW * 0.28, SH * 0.3);
      for (let i = 0; i < 240; i++) { sg.fillStyle = ['#c83228', '#e8b828', '#2f6fd0', '#3a9a44', '#d860a0'][Math.floor(r() * 5)]; sg.beginPath(); sg.arc(SW * 0.38 + r() * SW * 0.24, SH * 0.22 + r() * SH * 0.26, 2.2, 0, 7); sg.fill(); }
      sg.fillStyle = '#1a1c20'; sg.beginPath(); sg.arc(SW * 0.53, SH * 0.12, 6, 0, 7); sg.fill(); sg.fillRect(SW * 0.53 - 7, SH * 0.12, 14, 4);
      const y = ((t * 40) % (SH + 30)) - 15; sg.fillStyle = 'rgba(255,255,255,0.18)'; sg.fillRect(0, y, SW, 10);
    }
    sg.restore(); film(t); scr.tex.needsUpdate = true;
  }
  function paintMon(lines, col = '#9fe8a8') {
    const g = monTex.userData.g; g.fillStyle = '#061008'; g.fillRect(0, 0, 256, 160); g.fillStyle = col; g.font = 'bold 22px monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    lines.forEach((l, i) => g.fillText(l, 14, 16 + i * 30)); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 160; y += 3) g.fillRect(0, y, 256, 1); monTex.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- */
  /* the game                                                          */
  /* ---------------------------------------------------------------- */
  const ROUNDS = [Array(6).fill(1.6)];   // one round of 6 balls and it is won (user 2026-12-19; was three rounds of 6, 18 in all)
  // Forgiving (the user: roughly in time is enough): a press anywhere from WINDOW before he lets go to WINDOW after the ball hits the glass
  // takes the earliest throw still open; a press far from any throw (STRAY) is a mistake; more than ALLOW mistakes in a round and it is lost.
  const WINDOW = 0.45, ALLOW = 2, IMP = 0.78, STRAY = 0.9;   // IMP: flight time, release to the glass
  const G = { state: 'idle', ch: 0, t0: 0, round: 0, throws: [], miss: 0, hitN: 0, stat: 0, portal: 0, tear: 0, flash: 0, flashC: new THREE.Color(), freeze: -1, look: 0 };
  let time = 0, perf0 = performance.now();
  const nowT = () => time + Math.min(0.05, (performance.now() - perf0) / 1000);
  const done = !!(save && save.get('boothSync'));
  if (done) { G.state = 'open'; G.round = ROUNDS.length; }   // won before: the screen is already torn open
  function setState(s) { G.state = s; G.t0 = time; }
  // first time in the booth (passage from the PROJECTION door or the room): a tip that the CHANNEL knob changes the big screen; once per save (user 2026-12-17)
  let tipShown = done || !!(save && save.get('tipBooth'));
  function boothTip() {
    tipShown = true; if (save) save.set('tipBooth', 1);
    const k = 'E';   // (js/i18n.js shows the player's own key)
    if (window.SCF_OBJ && window.SCF_OBJ.tip) window.SCF_OBJ.tip('Tips', [[k, 'Turn the CHANNEL knob to change the screen']], 9000);
  }
  function startRound() {
    const iv = ROUNDS[G.round]; let t = time + (G.round === 0 ? 2.6 : 2.4); G.throws = [];
    const r = mulberry32(1000 + G.round);
    for (let i = 0; i < iv.length; i++) { if (i) t += iv[i]; G.throws.push({ t, s: Math.min(1, (i ? iv[i] : 1.9) / 1.9), hit: false, judged: false, thrown: false, tx: WP.x + (r() - 0.5) * 2.4, ty: WP.y + (r() - 0.5) * 0.5 }); }
    G.miss = 0; G.hitN = 0; G.freeze = -1; setState('play');
    // every time the throwing starts (user 2026-12-19): a tip on when to press
    const k = 'E';   // (js/i18n.js shows the player's own key)
    if (window.SCF_OBJ && window.SCF_OBJ.tip) window.SCF_OBJ.tip('Tips', [[k, 'Press the button just as the ball hits the glass']], 8000);
  }
  const inside = (p) => (inR(BOOTH, p.x, p.z) && p.y > YD - 0.5 && p.y < BOOTH.c) || (inR(PASS, p.x, p.z) && p.y > YC - 0.5 && p.y < PASS.c);
  const inBooth = (p) => inR(BOOTH, p.x, p.z) && p.y > YD - 0.5 && p.y < BOOTH.c;
  function judgeMiss(ball) { G.miss++; G.flash = 1; G.flashC.set(0xff2a1a); if (!ball) blip(110, 0.2, 'square', 0.03); }   // (a ball missed has had its thud and torn the picture: stepBalls)
  function press() {
    roar(); capT = 0.18;
    if (G.state !== 'play') return;
    const t = nowT(); let best = null, bd = 1e9;
    for (const th of G.throws) { if (th.judged) continue; const d = t < th.t ? th.t - t : t > th.t + IMP ? t - th.t - IMP : 0; if (d <= WINDOW) { best = th; break; } bd = Math.min(bd, d); }
    if (best) { best.judged = true; best.hit = true; G.hitN++; G.flash = 1; G.flashC.set(0x3aff6a); const b = flying.find((x) => x.th === best && x.hit); if (b) caught(b); }
    else if (bd > STRAY) judgeMiss();   // nowhere near a throw; just early or late for one, it is let go
  }
  function fail() { setState('fail'); G.freeze = time; }
  function win() { setState('win'); G.freeze = time; }
  function abort() { G.stat = 0; G.portal = 0; G.tear = 0; G.look = 0; G.freeze = -1; clearFlying(); setState('retry'); }
  function clearFlying() { for (const b of flying) PV.remove(b.m); flying.length = 0; if (heldBall) { PV.remove(heldBall); heldBall = null; } }
  function useConsole() {
    clunk(); knobT = 0.25;
    if (G.state === 'idle') { G.ch = Math.min(4, G.ch + 1); G.chT = time; if (G.ch === 4) G.t0 = time; }
    else if (G.state === 'retry') { setState('static'); G.stat = 1; noiseHit(3000, 0.4, 0.4, 0.5); }
  }

  // his throw, as a function of time from the release (u) and how hurried it is (s: 1 = unhurried)
  const KEYS = { torso: [[-1.0, 0], [-0.75, 0.55], [-0.5, 0.1], [-0.12, -0.15], [0.15, 0.25], [0.6, 0]], sh: [[-1.0, 0.15], [-0.75, 0.75], [-0.5, 1.5], [-0.12, 3.6], [0.1, 1.4], [0.4, 0.6], [0.9, 0.15]], el: [[-1, 0.1], [-0.75, 0.2], [-0.12, 1.4], [0.08, 0.15], [0.9, 0.1]] };
  const key = (K, u) => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u <= K[i][0]) { const a = K[i - 1], b = K[i], f = (u - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f * f * (3 - 2 * f); } return K[K.length - 1][1]; };
  const _h = new V3();
  function animateMan(t) {
    let u = 9, s = 1, th = null;
    if (G.state === 'play' || G.freeze >= 0) {
      const tt = G.freeze >= 0 ? G.freeze : t;
      // the next throw he has not let go yet, and the last one he has: he winds up for the next once it is near, else finishes the last
      let nx = null, pv = null; for (const x of G.throws) { if (x.thrown) pv = x; else { nx = x; break; } }
      th = nx && (tt - nx.t) / nx.s > -1 ? nx : pv && (tt - pv.t) / pv.s < 0.9 ? pv : nx;
      if (th) { s = th.s; u = (tt - th.t) / s; }
    }
    const inK = u > -1 && u < 0.9;
    torso.rotation.x = -(inK ? key(KEYS.torso, u) : 0) + Math.sin(t * 0.9) * 0.015;
    AR.sh.rotation.x = inK ? key(KEYS.sh, u) : 0.15 + Math.sin(t * 1.1) * 0.03;
    AR.el.rotation.x = inK ? key(KEYS.el, u) : 0.1;
    AL.sh.rotation.x = inK ? 0.2 + 0.25 * Math.max(0, -key(KEYS.torso, u)) + (u > -0.12 && u < 0.4 ? 0.5 : 0) : 0.12; AL.el.rotation.x = 0.25;
    neck.rotation.x = G.look * 0.75 + (inK ? 0.15 * key(KEYS.torso, u) : 0);
    man.updateMatrixWorld(true);
    // the ball in his hand: picked up at the bottom of the bend, let go at u = 0
    // every throw that counts is a ball he really throws, in order, each on its own time; one he is late for (a slow frame) leaves at once and still hits the glass on time
    if (G.state === 'play') {
      AR.hand.getWorldPosition(_h);
      for (let i = 0; i < G.throws.length; i++) {
        const x = G.throws[i]; if (x.thrown) continue;
        const ux = (t - x.t) / x.s; if (ux <= -0.62) break;
        if (!heldBall) heldBall = newBall(i + G.round * 3);
        heldBall.position.copy(_h);
        if (ux < 0) break;
        x.thrown = true; const Tf = Math.max(0.3, IMP - (t - x.t)), p0 = heldBall.position.clone(), tgt = new V3(x.tx, x.ty, WP.z + 0.05);
        const v = tgt.clone().sub(p0).addScaledVector(new V3(0, -9.8, 0), -0.5 * Tf * Tf).divideScalar(Tf);
        flying.push({ m: heldBall, v, hit: false, age: 0, th: x }); heldBall = null;
      }
    }
  }
  // caught (pressed by the time it strikes, or a moment after): the glass lights, it rings, the ball springs back to his hand's side
  let catchK = 0, missK = 0;
  function caught(b) {
    const T = 0.8, p = b.m.position; missK = 0; catchK = 1;
    b.v.set((man.position.x + 0.45 - p.x) / T, (0.75 - p.y) / T + 4.9 * T, (man.position.z - 0.35 - p.z) / T);
    ting(); C.shake && C.shake(0.08);
  }
  function stepBalls(dt) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const b = flying[i]; b.age += dt; b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt);
      if (!b.hit && b.m.position.z <= WP.z + 0.07) {   // against the glass
        b.hit = true; b.m.position.z = WP.z + 0.07; b.v.set(b.v.x * 0.2, Math.min(0, b.v.y) * 0.3, -b.v.z * 0.25);
        glassMat.uniforms.uHit.value.set(WB.x + (b.m.position.x - WP.x) / S, WB.y + (b.m.position.y - WP.y) / S); glassMat.uniforms.uHitT.value = 0;
        if (b.th.hit) caught(b); else { missK = 1; thump(); C.shake && C.shake(0.25); }   // not caught: a dull thud, the ball drops, the picture tears (made good if the press comes a moment later)
      }
      if (b.m.position.y < 0.062) { b.m.position.y = 0.062; b.v.y = Math.abs(b.v.y) * 0.45; b.v.x *= 0.8; b.v.z *= 0.8; }
      if (b.age > 4) { PV.remove(b.m); flying.splice(i, 1); }
    }
  }

  let capT = 0, knobT = 0, lastMon = '';
  const _d = new V3(), _v = new V3();
  const { KNOB_P, BTN_P } = R;
  function aim(P) { if (!inBooth(player.pos)) return false; camera.getWorldDirection(_d); _v.copy(P).sub(camera.position); const d = _v.length(); return d < 1.1 && _v.dot(_d) / d > 0.8; }

  /* ---------------------------------------------------------------- */
  /* after the win: he leaves the frame, the screen goes dark and tears open down the middle, the hall drops to grey boxes   */
  /* row by row from the screen back, and the light in the tear is the way through to the backstage (backstage.html)           */
  /* ---------------------------------------------------------------- */
  // leave: on the big screen's grey still he climbs out of the ball pit and walks toward you, out under the bottom of the frame.
  // dark: the screen goes black. tear: a vertical slit of light opens from the bottom up; seats and tiers go grey, nearest first.
  // open: stays so (also on every later visit). A few grey steps have appeared up onto the stage; walk into the light.
  const AFTER = new Set(['leave', 'dark', 'tear', 'open']);
  const hallGrey = std({ color: 0x8e8e8e, roughness: 0.92 });
  const SZ = scr.mesh ? scr.mesh.position.z + scr.mesh.geometry.parameters.radiusTop : HALL.z1 - 0.325;   // the screen's middle (it curves toward the seats)
  const SY1 = scr.mesh ? scr.mesh.position.y + scr.mesh.geometry.parameters.height / 2 : 16.45;           // its top
  const STG = 0.9, LIP = -2.75;                                                                             // the stage under it (js/store.js): its top, its front edge
  const slitL = new THREE.PointLight(0xfff0dc, 0, 40, 1.4); slitL.position.set(SX, 3.2, SZ - 1.8); stage.add(slitL);   // made now, so no shader changes when it comes on
  const slitM = new THREE.ShaderMaterial({
    uniforms: { uOpen: { value: 0 }, uW: { value: 0 }, uT: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uOpen, uW, uT; varying vec2 vU;
      float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      void main(){
        float y = vU.y, x = (vU.x - 0.5) * 2.0;
        float tip = smoothstep(uOpen + 0.002, uOpen - 0.03, y);
        float j = (h1(floor(y * 90.0)) - 0.5) * 0.05 + (h1(floor(y * 23.0) + 7.0) - 0.5) * 0.08;
        float w = 0.012 + uW * 0.22 * (1.15 - 0.6 * y);
        float d = abs(x - j * (0.4 + uW));
        float core = smoothstep(w, w * 0.35, d) * tip;
        float glow = exp(-d / (w * 2.5 + 0.04)) * 0.55 * tip + exp(-abs(y - uOpen) * 40.0) * exp(-d * 12.0) * step(y, uOpen + 0.02) * 0.8 * (1.0 - step(0.999, uOpen));
        float fl = 0.93 + 0.07 * sin(uT * 37.0 + y * 20.0);
        gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * (core * 1.7 + glow) * fl, 1.0);
      }`,
  });
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(4.0, SY1 - STG), slitM); slit.position.set(SX, (STG + SY1) / 2, SZ - 0.03); slit.visible = false; slit.renderOrder = 3; stage.add(slit);
  // hidden, never drawn: one of each thing the ending shows for the first time (grey, grey instanced, the black screen, the screen with the still), so
  // js/store.js warmShaders(stage) has their shaders ready and nothing stalls as the screen tears open
  { const still = new THREE.MeshBasicMaterial({ map: greyTex, side: THREE.DoubleSide }); safeMap(still);
    for (const m of [new THREE.Mesh(boxGeo, hallGrey), new THREE.InstancedMesh(boxGeo, hallGrey, 1), new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), new THREE.Mesh(boxGeo, still)]) { m.visible = false; m.userData.standIn = true; stage.add(m); } }
  const manZ0 = man.position.z, manZ1 = -3.4;
  let steps = false, greyList = null, opened = false, gone = false, crackT = 0;
  const _m4 = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0), _pw = new V3();
  function blackScreen() { if (!scr.mesh) return; const m = scr.mesh.material; if (m.map) { m.map = null; m.needsUpdate = true; } m.color.set(0x000000); scr.light.intensity = 0; }
  function addSteps() {   // grey steps up onto the stage in front of the tear (the stage is 0.9 m: too high for you)
    if (steps) return; steps = true;
    for (let k = 1; k <= 7; k++) bx(SX - 0.9, SX + 0.9, 0, STG * k / 8, LIP - (8 - k) * 0.24, LIP, hallGrey, true);
    bx(SX - 0.9, SX + 0.9, 0, STG, LIP, LIP + 0.3, hallGrey, true);
  }
  function collectGrey() {   // everything in the hall that turns grey, and how far from the screen it is
    greyList = [];
    const inHall = (v) => v.x > HALL.x0 + 0.4 && v.x < HALL.x1 - 0.4 && v.z > HALL.z0 + 0.3 && v.z < HALL.z1 - 0.15 && v.y < 12;
    const meshes = []; stage.traverse((o) => { if (o.isMesh && o !== slit && o !== scr.mesh && o.material !== hallGrey && !o.userData.standIn) meshes.push(o); });
    for (const o of meshes) {
      if (o.isInstancedMesh) {
        if (o.count < 8) continue;
        o.updateMatrixWorld(); const items = [];
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m4); _pw.setFromMatrixPosition(_m4).applyMatrix4(o.matrixWorld); if (inHall(_pw)) items.push({ z: _pw.z, i }); }
        if (!items.length) continue;
        const g = new THREE.InstancedMesh(o.geometry, hallGrey, o.count); g.count = 0; g.frustumCulled = false;
        g.position.copy(o.position); g.quaternion.copy(o.quaternion); g.scale.copy(o.scale); (o.parent || stage).add(g);
        items.sort((a, b) => b.z - a.z); greyList.push({ inst: o, g, items, n: 0 });
      } else { o.getWorldPosition(_pw); if (inHall(_pw)) greyList.push({ mesh: o, z: _pw.z }); }
    }
  }
  function greyTo(zt) {   // everything nearer the screen than zt is grey now
    if (!greyList) collectGrey();
    for (const q of greyList) {
      if (q.mesh) { if (!q.done && q.z > zt) { q.done = true; q.mesh.material = hallGrey; } continue; }
      let ch = false;
      while (q.n < q.items.length && q.items[q.n].z > zt) { const it = q.items[q.n++]; q.inst.getMatrixAt(it.i, _m4); const k = q.g.count; q.g.setMatrixAt(k, _m4); q.g.count = k + 1; q.inst.setMatrixAt(it.i, _zero); ch = true; }
      if (ch) { q.inst.instanceMatrix.needsUpdate = true; q.g.instanceMatrix.needsUpdate = true;
        if (q.n === q.items.length) { q.g.computeBoundingSphere(); q.g.frustumCulled = true; if (q.n === q.inst.count) q.inst.visible = false; } }   // all of it grey: skipped when out of view, and nothing of the first one left to draw
    }
  }
  function goBackstage() {   // into the light: white, then the backstage page
    gone = true; blip(220, 1.4, 'sine', 0.05); blip(330, 1.4, 'sine', 0.035, 0.25); noiseHit(5000, 0.5, 1.2, 0.2);
    const w = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;z-index:50;background:#fff;opacity:0;transition:opacity .9s ease-in;pointer-events:none';
    document.body.appendChild(w); void w.offsetWidth; w.style.opacity = '1';
    setTimeout(() => { if (window.scfGo) window.scfGo('backstage.html', { bg: '#fff' }); else location.href = 'backstage.html'; }, 950);
  }
  function stepAfter(dt, e, p) {
    slitM.uniforms.uT.value = time;
    if (G.state === 'leave') {
      G.look = 1 - sstep(0.3, 1.2, e);
      const u = clamp((e - 1.2) / 6.0, 0, 1), z = manZ0 + (manZ1 - manZ0) * u;
      const up = sstep(PIT.z1 + PIT.t + 0.2, PIT.z1 + PIT.t - 0.15, z) * (1 - sstep(PIT.z0 - PIT.t + 0.15, PIT.z0 - PIT.t - 0.2, z));   // over the rim and across the balls
      man.position.set(0.4, up * PIT.h, z);
      const sw = u > 0 && u < 1 ? Math.sin(e * 6.5) * 0.45 : 0; legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      animateMan(time); AR.sh.rotation.x += -sw * 0.6; AL.sh.rotation.x += sw * 0.6; man.updateMatrixWorld(true);
      makeStill(true);
      if (e > 7.6) { setState('dark'); blackScreen(); man.visible = false; noiseHit(900, 0.6, 0.4, 0.3); }
      return;
    }
    if (G.state === 'dark') { blackScreen(); if (e > 1.6) { setState('tear'); slit.visible = true; addSteps(); collectGrey(); errBeep(); noiseHit(1400, 0.8, 0.6, 0.45); } return; }
    if (G.state === 'tear') {
      const o = sstep(0, 2.6, e), w = sstep(2.0, 5.5, e);
      slitM.uniforms.uOpen.value = o; slitM.uniforms.uW.value = w; slitL.intensity = (2 * o + 10 * w) * (0.9 + Math.random() * 0.1);
      greyTo(SZ - 1 - sstep(0.8, 6.0, e) * 34);
      if ((crackT -= dt) < 0) { crackT = 0.08 + Math.random() * 0.25; noiseHit(1500 + Math.random() * 2500, 2.5, 0.07, 0.12 + o * 0.15); }
      if (e > 6.5) setState('open');
      return;
    }
    // open
    if (!opened) { opened = true; blackScreen(); man.visible = false; slit.visible = true; addSteps(); greyTo(-1e9); }
    slitM.uniforms.uOpen.value = 1; slitM.uniforms.uW.value = 1; slitL.intensity = 12 * (0.94 + Math.random() * 0.06);
    if (!gone && Math.abs(p.x - SX) < 1.1 && p.z > SZ - 0.9 && p.y > STG - 0.25 && p.y < STG + 2.5) goBackstage();
  }

  function update(dt, t) {
    time = t; perf0 = performance.now();
    const p = player.pos, here = inside(p);
    if (here && !tipShown && G.state === 'idle') boothTip();
    if (!inBooth(p) && ['tostatic', 'static', 'reveal', 'play', 'fail'].includes(G.state)) abort();   // (not 'win': once won it plays out wherever you are, there is no round left to go back to)
    const e = time - G.t0;
    switch (G.state) {
      case 'idle': if (G.ch === 4 && e > 2.4) { setState('tostatic'); G.stat = 1; noiseHit(3000, 0.4, 0.5, 0.6); } break;
      case 'tostatic': if (e > 2.2) setState('reveal'); break;
      case 'static': if (e > 1.2) setState('reveal'); break;
      case 'reveal': G.portal = sstep(0, 1.2, e); G.stat = 1 - sstep(0.2, 1.4, e); G.tear = 1 - sstep(0.6, 1.6, e); if (e > 1.6) { G.stat = 0; G.tear = 0; startRound(); } break;
      case 'play': {
        G.portal = 1;
        for (const th of G.throws) if (!th.judged && time > th.t + IMP + WINDOW) { th.judged = true; judgeMiss(true); }
        if (G.miss > ALLOW) { fail(); break; }
        const lastT = G.throws[G.throws.length - 1].t;
        if (G.throws.every((x) => x.judged) && time > lastT + IMP + 1.0) { G.round++; if (G.round >= ROUNDS.length) win(); else startRound(); }
        break; }
      case 'fail': G.tear = sstep(0.3, 0.8, e); if (e > 0.7 && G.stat < 1) { if (G.stat === 0) noiseHit(3000, 0.4, 0.6, 0.7); G.stat = 1; } if (e > 2.4) { G.portal = 0; G.stat = 0; G.tear = 0; clearFlying(); G.freeze = -1; setState('retry'); } break;
      case 'win':
        G.look = sstep(0.9, 2.2, e);
        if (e > 3.0 && !grey) { goGrey(); errBeep(); }
        if (e > 7.0 && G.stat === 0) { G.stat = 1; noiseHit(3000, 0.4, 0.5, 0.5); }
        if (e > 8.0) { makeStill(); G.stat = 0; G.portal = 0; clearFlying(); G.ch = 0; if (save) save.set('boothSync', true); if (window.SCF_BREACH) window.SCF_BREACH.set('cinema'); G.freeze = -1; setState('leave'); }
        break;
      case 'leave': case 'dark': case 'tear': case 'open': stepAfter(dt, e, p); break;
    }
    // what the console says
    let mon;
    if (G.state === 'idle') mon = ['CH ' + G.ch + '/4', REELS[G.ch], G.ch === 0 ? 'TURN KNOB' : ''];
    else if (G.state === 'tostatic' || G.state === 'static' || G.state === 'reveal') mon = ['CH ?', '-- -- --', 'NO CARRIER'];
    else if (G.state === 'play') mon = ['ROUND ' + (G.round + 1) + '/' + ROUNDS.length, 'SYNC ' + G.hitN + '/' + G.throws.length, 'ERR ' + G.miss + '/' + ALLOW];
    else if (G.state === 'fail') mon = ['SYNC LOST', '', ''];
    else if (G.state === 'retry') mon = ['SIGNAL LOST', 'ROUND ' + (G.round + 1) + '/' + ROUNDS.length, 'TURN TO RETRY'];
    else if (G.state === 'win') mon = ['SYNC 100%', 'COMPILING...', grey ? 'FAILED' : ''];
    else if (G.state === 'leave' || G.state === 'dark' || G.state === 'tear') mon = ['SESSION 04', 'SUBJECT', 'NOT IN FRAME'];
    else mon = ['SESSION 04', 'COMPLETE', ''];
    const ms = mon.join('|'); if (ms !== lastMon) { lastMon = ms; paintMon(mon, G.state === 'retry' || G.state === 'fail' || (G.state === 'win' && grey) ? '#ff7a5a' : '#9fe8a8'); }
    // the big screen
    if (G.state === 'idle' && G.ch > 0) { if ((update.st = (update.st || 0) + dt) > 0.08) { update.st = 0; paintReel(G.ch, time - (G.chT || 0)); scr.light.intensity = scr.I * (0.75 + Math.random() * 0.25); } }
    // the man, the balls, the glass
    const looking = G.portal > 0.001 && here;
    if (looking || G.state === 'play') { animateMan(t); stepBalls(dt); }
    renderer.getDrawingBufferSize(_sz); glassMat.uniforms.uRes.value.copy(_sz);
    glassMat.uniforms.uTime.value = t; glassMat.uniforms.uStatic.value = G.stat; glassMat.uniforms.uPortal.value = G.portal; glassMat.uniforms.uTear.value = Math.max(G.tear, Math.min(1, missK * 1.6)); glassMat.uniforms.uCatch.value = catchK; catchK = Math.max(0, catchK - dt * 2.2); missK = Math.max(0, missK - dt * 2.4); glassMat.uniforms.uHitT.value += dt;
    PVB.wUni.uTime.value = t;
    if (looking) renderPortal();
    // lamps, button, knob, light
    G.flash = Math.max(0, G.flash - dt * 3.2); syncLamp.material.emissive.copy(G.flashC); syncLamp.material.emissiveIntensity = G.flash * 3;
    rowLamps.forEach((m, i) => { const th = G.state === 'play' ? G.throws[i] : null; m.visible = !!(G.state === 'play' ? th : i < 6); if (!th) { m.material.emissiveIntensity = 0; return; } m.material.emissive.set(th.judged ? (th.hit ? 0x3aff6a : 0xff2a1a) : 0x806040); m.material.emissiveIntensity = th.judged ? 2.2 : 0.4; });
    { const on = (G.state === 'play' || G.state === 'fail') && G.throws.length > 0;
      MK.mesh.visible = on;
      if (on) { const list = G.throws.map((th) => th.judged ? (th.hit ? 1 : 2) : 0), sig = list.join(''); if (sig !== MK.sig) { MK.sig = sig; paintMarks(list); } } else MK.sig = ''; }
    capT = Math.max(0, capT - dt); R.setCap(capT > 0 ? 1 : 0, capT * 8);
    knobT = Math.max(0, knobT - dt); R.setKnob(-(G.ch / 4) * 2.4 - (knobT > 0 ? 0.15 : 0));
    const glow = G.stat * (0.7 + Math.random() * 0.6) + G.portal * 0.8;
    winL.intensity = glow * 2.2; R.tick(t, G.stat);
    // sound beds
    const A = here ? snd() : null;
    if (SA) { SA.stat.gain.value += ((A ? G.stat * 0.22 : 0) - SA.stat.gain.value) * Math.min(1, dt * 20); SA.hum.gain.value += ((A && !grey ? G.portal * 0.3 : 0) - SA.hum.gain.value) * Math.min(1, dt * 4); }
  }
  function interact() {
    if (G.state === 'play' && inBooth(player.pos)) { press(); return true; }   // while he throws, any press in the booth is the button
    if (aim(BTN_P)) { press(); return true; }
    if (aim(KNOB_P)) { useConsole(); return true; }
    return false;
  }
  function promptPoint() { if (G.state === 'play') return null; if (aim(BTN_P)) return BTN_P; if (aim(KNOB_P)) return KNOB_P; return null; }
  const ownsScreen = () => (G.state === 'idle' && G.ch > 0) || AFTER.has(G.state);
  function go() { player.pos.set(SX + 0.3, YD + 0.01, ZF - 0.9); player.vel.set(0, 0, 0); player.yaw = Math.PI; player.pitch = -0.05; }
  window.__booth = { G, R, go, skip() { go(); G.ch = 4; G.stat = 0; setState('reveal'); }, win() { go(); G.round = ROUNDS.length - 1; startRound(); G.round = ROUNDS.length; win(); }, leave() { go(); G.ch = 0; G.freeze = -1; G.look = 1; goGrey(); makeStill(); setState('leave'); }, open() { setState('open'); }, enter() { player.pos.set(SX, 0.95, SZ - 0.6); }, reset() { if (save) save.set('boothSync', false); location.reload(); }, roar };
  (window.SCF_WATCH_BLOCK = window.SCF_WATCH_BLOCK || []).push(() => G.state === 'static' || G.state === 'play' || G.state === 'win' || G.state === 'fail');   // the pocket watch is off while a round runs (it keeps time with the throws: js/watch.js)
  return { update, interact, promptPoint, ownsScreen, inside, go, prewarm, debugStart: /[?&]booth\b/.test(location.search) };
}
