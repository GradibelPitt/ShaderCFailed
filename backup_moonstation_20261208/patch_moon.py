import sys, io
S = sys.argv[1]
p = S + '/js/moonstation.js'; s = io.open(p, encoding='utf-8').read()
def rep(a, b, s):
    if s.count(a) != 1: raise SystemExit('anchor count %d: %s' % (s.count(a), a[:70]))
    return s.replace(a, b)
if 'moonexplore.js' not in s:
    s = rep("import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';\n",
            "import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';\nimport { initExplore } from './moonexplore.js';   // the hut and the EVA helmet, the light wall, the grapple, the gantry and the pod\n", s)
    s = rep("const CZ1 = ZE - 1700;", "let CLIFF_FACE = null;   // the cliff's face (js/moonexplore.js cuts the hut's crack into it, on the screen)\nconst CZ1 = ZE - 1700;", s)
    s = rep("  add(g, new THREE.ShaderMaterial({ uniforms: { uCam, uTime, uMirrorVP, uBase: { value: new V3() } }, defines: { KIND: 2 }, side",
            "  CLIFF_FACE = add(g, new THREE.ShaderMaterial({ uniforms: { uCam, uTime, uMirrorVP, uBase: { value: new V3() } }, defines: { KIND: 2 }, side", s)
    s = rep("{ type: THREE.HalfFloatType, samples: 4 }", "{ type: THREE.HalfFloatType, samples: 4, stencilBuffer: true }", s)
    s = rep("  P.vel.y -= GRAV * dt; P.pos.addScaledVector(P.vel, dt);\n  if (P.pos.y <= 0) { if (!P.ground && P.vel.y < -3) footstep(1.4); P.pos.y = 0; P.vel.y = 0; P.ground = true; }\n",
            "  P.vel.y -= MX.grav(P.pos) * dt; P.pos.addScaledVector(P.vel, dt);   // (the Moon's gravity past the light wall)\n  { const gy = MX.ground(P.pos); if (P.pos.y <= gy) { if (!P.ground && P.vel.y < -3) footstep(1.4); P.pos.y = gy; P.vel.y = 0; P.ground = true; } else P.ground = false; }\n", s)
    s = rep("  walkClamp(P.pos, 0);\n", "  MX.clamp(P.pos);   // (the hall's walls, and the hut and the gantry: js/moonexplore.js)\n", s)
    i = s.index('  if (window.SCF_FLY && SCF_FLY(P.pos, P.yaw, P.pitch'); j = s.index('\n', i) + 1
    s = s[:j] + "  if (MX.pull(dt)) { P.ground = false; return; }   // the grapple launcher's line has you (js/grapple.js)\n" + s[j:]
    s = rep("  pos.z = Math.min(pos.z, ZB - 0.5 - m);\n}", "  pos.z = Math.min(pos.z, ZB - 0.5 - m);\n  if (window.__mxWall) window.__mxWall(pos, m);   // the light wall at the open end, without the EVA helmet (js/moonexplore.js)\n}", s)
    s = rep("  if (e.code === 'KeyE') carE(); else if", "  if (e.code === 'KeyE') { if (!MX.e()) carE(); } else if", s)
    s = rep("  carFrame(dt); megaFrame(uTime.value);", "  carFrame(dt); megaFrame(uTime.value); MX.frame(dt);", s)
    s = rep("/* ---------------- loop ---------------- */\n",
            "// exploring the station (js/moonexplore.js): the watchman's hut and the EVA helmet, the light wall, the grapple, the gantry, the pod\nconst MX = initExplore({ THREE, scene, camera, P, keys, CAR, SAVE, EYE, GRAV, XL, XR, ZE, PZ1, XLP, cliffOut, cliffFace: CLIFF_FACE, walkClamp });\n\n/* ---------------- loop ---------------- */\n", s)
    io.open(p, 'w', encoding='utf-8', newline='').write(s); print('moonstation.js patched')
else: print('moonstation.js already has it')
p = S + '/moonstation.html'; h = io.open(p, encoding='utf-8').read()
if 'js/equip.js' not in h:
    h = rep('<script src="js/gmenu.js"></script>\n', '<script src="js/gmenu.js"></script>\n<script src="js/equip.js"></script>\n', h)
    io.open(p, 'w', encoding='utf-8', newline='').write(h); print('html patched')
p = S + '/js/equip.js'; q = io.open(p, encoding='utf-8').read()
if "helmet:" not in q:
    q = rep("    gun: { name: 'Size gun',", "    helmet: { name: 'EVA helmet', hint: 'Worn', icon: '<path d=\"M8 27a12 12 0 1 1 24 0v3H8z\"/><path d=\"M12.5 22.5a7.5 6 0 0 1 15 0v2.5h-15z\"/><path d=\"M6 30h28v4H6z\"/><path d=\"M15 15.5l2.5-2\" opacity=\".55\"/>' },   // the moon station's watchman hut (js/moonexplore.js), save key evaHelmet\n    gun: { name: 'Size gun',", q)
    io.open(p, 'w', encoding='utf-8', newline='').write(q); print('equip patched')
