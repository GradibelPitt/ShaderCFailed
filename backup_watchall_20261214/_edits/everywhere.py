import json, os
E = {}
E['js/save.js'] = [
 ["    if (vel) { vel.x = 0; vel.y = 0; vel.z = 0; }\n    return true;\n  };\n})();\n",
  "    if (vel) { vel.x = 0; vel.y = 0; vel.z = 0; }\n    return true;\n  };\n})();\n"
  "// the pocket watch's time stop and rewind (js/watch.js) on every page: it wraps SCF_FLY / SCF_PULL / SCF_FLYIN above, so every scene\n"
  "// that has the noclip check in its movement code has the watch too (nothing else to add for a new scene)\n"
  "if (!window.SCF_WATCH && !document.querySelector('script[src*=\"js/watch.js\"]')) { const w = document.createElement('script'); w.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/save\\.js(\\?.*)?$/, 'watch.js') : 'js/watch.js'); document.head.appendChild(w); }\n"],
]
E['js/booth.js'] = [
 ["  return { update, interact, promptPoint, ownsScreen, inside, go, prewarm, debugStart: /[?&]booth\\b/.test(location.search) };",
  "  (window.SCF_WATCH_BLOCK = window.SCF_WATCH_BLOCK || []).push(() => G.state === 'static' || G.state === 'play' || G.state === 'win' || G.state === 'fail');   // the pocket watch is off while a round runs (it keeps time with the throws: js/watch.js)\n"
  "  return { update, interact, promptPoint, ownsScreen, inside, go, prewarm, debugStart: /[?&]booth\\b/.test(location.search) };"],
]
E['js/hub.js'] = [
 ["  {const I=!busy&&window.SCF_FLYIN&&SCF_FLYIN(4.6);if(I){ // Admin settings: Noclip / Free fly: through the screen and the computer, never under the grass",
  "  if(window.SCF_WATCH)SCF_WATCH.pos(()=>[HB.x,HB.y,HB.z],a=>{HB.x=a[0];HB.y=Math.max(0,a[1]);HB.z=a[2];}); // the pocket watch's rewind (js/watch.js): where you stand, through SCF_FLYIN below\n"
  "  {const I=!busy&&window.SCF_FLYIN&&SCF_FLYIN(4.6);if(I){ // Admin settings: Noclip / Free fly: through the screen and the computer, never under the grass"],
]
E['js/level1.js'] = [
 ["  {const I=window.SCF_FLYIN&&SCF_FLYIN(4.6*(0.4+0.6*P.size));if(I){ // Admin settings: Noclip / Free fly: through the maze's walls, between its floor and its ceiling",
  "  if(window.SCF_WATCH)SCF_WATCH.pos(()=>[P.x,P.jy,P.z,P.g],a=>{if(a[3]!==P.g)return;P.x=a[0];P.jy=Math.max(0,a[1]);P.z=a[2];}); // the pocket watch's rewind (js/watch.js), never back across a gravity flip\n"
  "  {const I=window.SCF_FLYIN&&SCF_FLYIN(4.6*(0.4+0.6*P.size));if(I){ // Admin settings: Noclip / Free fly: through the maze's walls, between its floor and its ceiling"],
]
E['js/level2.js'] = [
 ["  {const I=!asking&&window.SCF_FLYIN&&SCF_FLYIN(4.6);if(I){ // Admin settings: Noclip / Free fly",
  "  if(window.SCF_WATCH)SCF_WATCH.pos(()=>[V.x,V.y,V.z],a=>{V.x=a[0];V.y=a[1];V.z=a[2];V.vy=0;}); // the pocket watch's rewind (js/watch.js), through SCF_FLYIN below\n"
  "  {const I=!asking&&window.SCF_FLYIN&&SCF_FLYIN(4.6);if(I){ // Admin settings: Noclip / Free fly"],
]
base = os.path.expanduser('~/mnt/ShaderCFailed/Shadercompilationfailed-main/Shadercompilationfailed-main/source/')
for f, ed in E.items():
    p = os.path.expanduser('~/tools/ej/' + os.path.basename(f) + '.json'); json.dump(ed, open(p, 'w'))
    os.system('python3 ~/tools/rep.py "%s" "%s"' % (base + f, p))
