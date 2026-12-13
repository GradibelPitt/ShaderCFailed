import json
E = {}
E['blacktower.html'] = [
 ['<script src="js/towerobj.js"></script>\n', '<script src="js/towerobj.js"></script>\n<script src="js/watch.js"></script>\n'],
]
E['js/blacktower.js'] = [
 ["/* ---------------- loop ---------------- */\ncanvas.style.display = 'block';",
  "/* ---------------- the pocket watch (js/watch.js): R holds the drones, the climbers, the deep and its shots still; X runs you back 3 s ---------------- */\n"
  "if (window.SCF_WATCH) window.SCF_WATCH.join({ stop: true,\n"
  "  snap: () => [P.pos.x, P.pos.y, P.pos.z, P.th, P.k],\n"
  "  load(a, end) { P.pos.set(a[0], a[1], a[2]); P.th = a[3]; P.k = Math.round(a[4]); P.vel.set(0, 0, 0); if (end) P.ground = false; },\n"
  "  canUse: () => !INTRO.on && !COMBAT.frozen && !DEEP.locked() && !DEEP.busy(),\n"
  "  anchor: () => COMBAT.ammoEl,\n"
  "});\n\n"
  "/* ---------------- loop ---------------- */\ncanvas.style.display = 'block';"],
 ["    if (!pz) DEEP.pre(dt);\n    if (!pz && !COMBAT.frozen && !DEEP.locked()) { if (DEEP.inDeep()) DEEP.step(dt); else step(dt); }",
  "    if (!pz) DEEP.pre(dt);\n    const rewound = !pz && !!window.SCF_WATCH && window.SCF_WATCH.frame(dt);   // (X: the watch carries you back; no walking meanwhile)\n    if (!pz && !rewound && !COMBAT.frozen && !DEEP.locked()) { if (DEEP.inDeep()) DEEP.step(dt); else step(dt); }"],
]
E['js/towercombat.js'] = [
 ["    if (!(HOOK.deep && HOOK.deep.on)) for (const ph of phages) phageTick(ph, dt, t); else",
  "    const FZ = !!(window.SCF_WATCH && window.SCF_WATCH.frozen()), fdt = FZ ? 0 : dt, ft = window.SCF_WATCH ? window.SCF_WATCH.ft(t) : t;   // the pocket watch's time stop (js/watch.js): climbers, drones, bolts hold still\n"
  "    if (!(HOOK.deep && HOOK.deep.on)) for (const ph of phages) phageTick(ph, fdt, ft); else"],
 ["      S.lift.t += dt; LAMP.visible", "      S.lift.t += fdt; LAMP.visible"],
 ["    for (const d of drones) droneTick(d, dt, t); for (let i = drones.length - 1; i >= 0; i--) if (drones[i].gone) drones.splice(i, 1);\n    for (const b of bolts) boltTick(b, dt);",
  "    for (const d of drones) droneTick(d, fdt, ft); for (let i = drones.length - 1; i >= 0; i--) if (drones[i].gone) drones.splice(i, 1);\n    for (const b of bolts) boltTick(b, fdt);"],
 ["    if (window.SCF_INFHP && window.SCF_INFHP()) return;   // Admin settings: Unlimited health\n    S.hp -= n; S.hurtT = 1;",
  "    if (window.SCF_INFHP && window.SCF_INFHP()) return;   // Admin settings: Unlimited health\n    if (window.SCF_WATCH && window.SCF_WATCH.inv()) return;   // rewinding (the pocket watch, X): nothing touches you\n    S.hp -= n; S.hurtT = 1;"],
 ["    state: S, phages, drones, fire, take, callLift, respawn, VM, damage, hook: HOOK, gunDmg: GUN_DMG,",
  "    state: S, phages, drones, fire, take, callLift, respawn, VM, damage, hook: HOOK, gunDmg: GUN_DMG, ammoEl: AMMO,"],
]
E['js/towerdeep.js'] = [
 ["    if (D.phase === 'levels') { LV.tick(dt, t); ptTick(dt); MOTES.uniforms.uCam.value.copy(camera.position); return; }\n    LV.foes.tick(dt, t);",
  "    const FZ = !!(window.SCF_WATCH && window.SCF_WATCH.frozen()), fdt = FZ ? 0 : dt, ft = window.SCF_WATCH ? window.SCF_WATCH.ft(t) : t;   // the pocket watch's time stop (js/watch.js): what fights you holds still\n"
  "    if (D.phase === 'levels') { LV.tick(dt, t); ptTick(dt); MOTES.uniforms.uCam.value.copy(camera.position); return; }\n    LV.foes.tick(fdt, ft);"],
 ["    if (D.phase === 'hall') hallTick(dt, t);\n    else if (D.phase === 'boss') bossPhaseTick(dt, t);",
  "    if (D.phase === 'hall') hallTick(dt, t, fdt, ft);\n    else if (D.phase === 'boss') bossPhaseTick(dt, t, fdt, ft);"],
 ["    for (const h of husks) if (!h.gone) { huskTick(h, dt, t); keepOff(h); }",
  "    for (const h of husks) if (!h.gone) { huskTick(h, fdt, ft); keepOff(h); }"],
 ["  function hallTick(dt, t) {", "  function hallTick(dt, t, fdt = dt, ft = t) {"],
 ["    bulkTick(dt, t); bulkHud();", "    bulkTick(fdt, ft); bulkHud();"],
 ["  function bossPhaseTick(dt, t) {", "  function bossPhaseTick(dt, t, fdt = dt, ft = t) {"],
 ["    bossTick(dt, t); shockTick(dt); bossBarSet();", "    bossTick(fdt, ft); shockTick(fdt); bossBarSet();"],
]
E['js/deeplevels.js'] = [
 ["    LV.W.flow(dt); trigTick(dt); doorsTick(dt); tickAll(dt, t); exitTick(dt); hud();",
  "    const FZ = !!(window.SCF_WATCH && window.SCF_WATCH.frozen());   // the pocket watch's time stop (js/watch.js): the soldiers and their shots hold still\n"
  "    LV.W.flow(dt); trigTick(dt); doorsTick(dt); tickAll(FZ ? 0 : dt, window.SCF_WATCH ? window.SCF_WATCH.ft(t) : t); exitTick(dt); hud();"],
 ["    P.pos.copy(LV.cp.p); P.yaw = LV.cp.yaw; P.vel.set(0, 0, 0); P.ground = true; COMBAT.damage(30, null); shake(0.6);",
  "    P.pos.copy(LV.cp.p); P.yaw = LV.cp.yaw; P.vel.set(0, 0, 0); P.ground = true; COMBAT.damage(30, null); shake(0.6); if (window.SCF_WATCH) window.SCF_WATCH.clear();"],
]
import os
base = os.path.expanduser('~/mnt/ShaderCFailed/Shadercompilationfailed-main/Shadercompilationfailed-main/source/')
os.makedirs(os.path.expanduser('~/tools/ej'), exist_ok=True)
for f, ed in E.items():
    p = os.path.expanduser('~/tools/ej/' + os.path.basename(f) + '.json'); json.dump(ed, open(p, 'w'))
    os.system('python3 ~/tools/rep.py "%s" "%s"' % (base + f, p))
