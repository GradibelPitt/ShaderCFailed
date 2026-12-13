import json, os
E = {}
E['js/equip.js'] = [
 ["  // the shared look of every level's on-screen bits (js/hudtheme.js), beside this file too\n",
  "  // the pocket watch's time stop and rewind (js/watch.js), beside this file too: scenes that join it show its two slots\n"
  "  if (!window.SCF_WATCH && !document.querySelector('script[src*=\"js/watch.js\"]')) { const w = document.createElement('script'); w.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'watch.js') : 'js/watch.js'); document.head.appendChild(w); }\n"
  "  // the shared look of every level's on-screen bits (js/hudtheme.js), beside this file too\n"],
]
E['satellite.html'] = [
 ['<script src="js/equip.js"></script>\n', '<script src="js/watch.js"></script>\n<script src="js/equip.js"></script>\n'],
]
E['js/satellite.js'] = [
 ["function damage(d, n) {\n  if (S.inv > 0 || S.dead > 0) return;",
  "function damage(d, n) {\n  if (S.inv > 0 || S.dead > 0) return;\n  if (window.SCF_WATCH && window.SCF_WATCH.inv()) return;   // rewinding (the pocket watch, X): nothing touches you"],
 ["let last = -1, clock = 0, prevPhase = '';\nfunction step(dt) {\n  clock += dt; S.t += dt;\n  for (const ob of OBS) if (ob.tick) ob.tick(clock);\n  for (const L of LASERS) L.tick(clock);",
  "let last = -1, clock = 0, prevPhase = '', obClock = 0;   // obClock: the obstacles' own time, which the pocket watch can stop\n"
  "// the pocket watch (js/watch.js): R stops the rotors, pistons, spinning plates and laser grids where they are (a grid that is on stays on);\n"
  "// X runs you back up the shaft to where you were 3 s ago (the rope lets go). Not while looking at the watch, dead, or on the way out.\n"
  "if (window.SCF_WATCH) window.SCF_WATCH.join({ stop: true,\n"
  "  snap: () => [S.p.x, S.p.y, S.p.z],\n"
  "  load(a) { S.p.set(a[0], a[1], a[2]); S.v.set(0, 0, 0); },\n"
  "  onRewind() { letGo(false); },\n"
  "  canUse: () => started && !watch.insp && !(S.dead > 0) && !S.turn && S.phase !== 'gone',\n"
  "});\n"
  "function step(dt) {\n  clock += dt; S.t += dt;\n"
  "  if (!(window.SCF_WATCH && window.SCF_WATCH.frozen())) obClock += dt;\n"
  "  for (const ob of OBS) if (ob.tick) ob.tick(obClock);\n  for (const L of LASERS) L.tick(obClock);"],
 ["  watchTick(dt);\n  if (S.turn) {",
  "  watchTick(dt);\n  if (window.SCF_WATCH && window.SCF_WATCH.frame(dt)) return;   // (being carried back by the watch: no walking, no falling)\n  if (S.turn) {"],
]
base = os.path.expanduser('~/mnt/ShaderCFailed/Shadercompilationfailed-main/Shadercompilationfailed-main/source/')
for f, ed in E.items():
    p = os.path.expanduser('~/tools/ej/' + os.path.basename(f) + '.json'); json.dump(ed, open(p, 'w'))
    os.system('python3 ~/tools/rep.py "%s" "%s"' % (base + f, p))
