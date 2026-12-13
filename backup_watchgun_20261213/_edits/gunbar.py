import json, os
E = {}
E['js/equip.js'] = [
 # saved list vs what this page shows
 ["  function list() {\n    const s = S(); let v = s && s.get('items');",
  "  // A page can carry things of its own that are not kept in the save (Equip.scene, 2026-12-13: the Black Tower's pistol sits in the bar\n"
  "  // beside the pocket watch, the wheel or 1 2 3 switch them): scene.items() its own ids (first in the bar), scene.only the saved ids\n"
  "  // that show here (others stay in the save, unseen). Which one is in hand there is kept on the page, not in the save; no left hand.\n"
  "  let SC = null, scSel = 0;\n"
  "  function list() {\n    if (SC) { let own = []; try { own = (SC.items() || []).filter((id) => ITEMS[id]); } catch (e) {} return own.concat(saved().filter((id) => SC.only.includes(id) && !own.includes(id))); }\n    return saved();\n  }\n"
  "  function saved() {\n    const s = S(); let v = s && s.get('items');"],
 ["  function left() { const s = S(), id = s && s.get('itemL');", "  function left() { if (SC) return null; const s = S(), id = s && s.get('itemL');"],
 ["  const selIndex = () => { const n = rlist().length, s = S(), i = (s && s.get('itemSel')) | 0;",
  "  const selIndex = () => { const n = rlist().length, s = S(), i = SC ? scSel : (s && s.get('itemSel')) | 0;"],
 ["  function has(id) { return list().includes(id); }", "  function has(id) { return saved().includes(id); }"],
 ["  function pointAt(id) { const s = S(); if (!s) return;", "  function pointAt(id) { if (SC) { const j = rlist().indexOf(id); if (j >= 0) scSel = j; return; } const s = S(); if (!s) return;"],
 ["    if (!ITEMS[id]) return false; const l = list(); if (l.includes(id)) return false;", "    if (!ITEMS[id]) return false; const l = saved(); if (l.includes(id)) return false;"],
 ["    const l = list(), i = l.indexOf(id); if (i < 0) return false; const s = S(); if (!s) return false;", "    const l = saved(), i = l.indexOf(id); if (i < 0) return false; const s = S(); if (!s) return false;"],
 ["  function cycle(d) { const l = rlist(); if (l.length < 2) return; const s = S(); if (s) s.set('itemSel', (selIndex() + d + l.length) % l.length); refresh(); tick(); }",
  "  function cycle(d) { const l = rlist(); if (l.length < 2) return; const k = (selIndex() + d + l.length) % l.length; if (SC) scSel = k; else { const s = S(); if (s) s.set('itemSel', k); } refresh(); tick(); }\n"
  "  function scene(o) { SC = o ? { items: o.items || (() => []), only: o.only || [] } : null; scSel = 0; if (o && o.sel) { const j = rlist().indexOf(o.sel); if (j >= 0) scSel = j; } refresh(); }\n"
  "  addEventListener('keydown', (e) => {   // (a page's own bar: 1 2 3 take the slots)\n"
  "    if (!SC || e.repeat || !/^Digit[1-9]$/.test(e.code) || (window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen())) return;\n"
  "    const j = +e.code.slice(5) - 1, l = rlist(); if (j < l.length && j !== selIndex()) { scSel = j; refresh(); tick(); }\n"
  "  });"],
 ["  addEventListener('wheel', (e) => { if (e.ctrlKey || list().length < 2 ||", "  addEventListener('wheel', (e) => { if (e.ctrlKey || rlist().length < 2 ||"],
 ["  window.Equip = { ITEMS, define, list, has, add, remove, sel, left, holding, setLeft, setRight, cycle, say, prompt: showPrompt, refresh };",
  "  window.Equip = { ITEMS, define, list, has, add, remove, sel, left, holding, setLeft, setRight, cycle, scene, say, prompt: showPrompt, refresh };"],
]
E['blacktower.html'] = [
 ['<script src="js/inspect.js"></script>\n', '<script src="js/inspect.js"></script>\n<script src="js/equip.js"></script>\n'],
]
E['js/blacktower.js'] = [
 ["if (window.SCF_WATCH) window.SCF_WATCH.join({ stop: true, ownHand: true,", "if (window.SCF_WATCH) window.SCF_WATCH.join({ stop: true,   // (the watch and the pistol are both in the item bar, js/equip.js Equip.scene in js/towercombat.js)"],
 ["  anchor: () => COMBAT.ammoEl,\n});", "});"],
]
E['js/towercombat.js'] = [
 ["  /* ================= input ================= */\n  const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());",
  "  /* ================= input ================= */\n  const paused = () => !!(window.SCF_G && window.SCF_G.isOpen());\n"
  "  // the pistol is a slot in the item bar (2026-12-13, user: with the watch in hand left click was the time stop and the pistol could not\n"
  "  // fire): the wheel or 1 2 switch between it and the pocket watch; left click acts for whichever is in hand (js/equip.js Equip.scene)\n"
  "  const gunHeld = () => !window.Equip || !window.Equip.scene || window.Equip.sel() === 'pistol';\n"
  "  if (window.Equip && window.Equip.scene) {\n"
  "    window.Equip.define('pistol', { name: 'Pistol', icon: '<path d=\"M4 11h29v8H17l-2 3\"/><path d=\"M8 19l-3 14h7l3-11\"/><path d=\"M33 13h4\" opacity=\".6\"/><path d=\"M14 22c0 3 2 4 4 4\" opacity=\".6\"/>' });\n"
  "    window.Equip.scene({ items: () => (S.has ? ['pistol'] : []), only: ['watch'], sel: 'pistol' });\n"
  "  }\n"
  "  let heldPrev = true;"],
 ["document.pointerLockElement !== canvas) return; if (e.button === 0) { S.trig = true; fire(); } else if (e.button === 2) S.adsHeld = true; });",
  "document.pointerLockElement !== canvas || !gunHeld()) return; if (e.button === 0) { S.trig = true; fire(); } else if (e.button === 2) S.adsHeld = true; });"],
 ["    if (S.trig && window.SCF_WATCH && window.SCF_WATCH.held()) S.trig = false;   // (the pocket watch is in your hand, not the pistol)",
  "    { const gh = gunHeld(); if (!gh) { S.trig = false; S.adsHeld = false; S.queued = false; } else if (!heldPrev && S.has) S.draw = 0; heldPrev = gh; }   // (the watch in hand: the pistol is put away; back in hand: drawn again)"],
 ["    VM.rig.visible = S.has && VM.ready && !INTRO.on && !CINE.on && S.dead < 0.6;",
  "    VM.rig.visible = S.has && VM.ready && !INTRO.on && !CINE.on && S.dead < 0.6 && gunHeld();"],
 ["  function give() { S.has = true; GROUND.g.visible = false; S.draw = 0; S.mag = MAG; XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); }",
  "  function give() { S.has = true; GROUND.g.visible = false; S.draw = 0; S.mag = MAG; XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); if (window.Equip) window.Equip.refresh(); }"],
 ["    const done = () => { S.has = true; S.draw = 0; S.mag = MAG; XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); };",
  "    const done = () => { S.has = true; S.draw = 0; S.mag = MAG; XH.style.display = 'block'; AMMO.style.display = 'block'; showAmmo(); pages(); if (window.Equip) window.Equip.refresh(); };"],
 ["    window.SCF_INSPECT.held = () => (window.SCF_WATCH && window.SCF_WATCH.held && window.SCF_WATCH.held() ? 'watch' : S.has ? 'pistol' : null);",
  "    window.SCF_INSPECT.held = () => (window.Equip && window.Equip.scene ? window.Equip.sel() : S.has ? 'pistol' : null);"],
]
base = os.path.expanduser('~/mnt/ShaderCFailed/Shadercompilationfailed-main/Shadercompilationfailed-main/source/')
for f, ed in E.items():
    p = os.path.expanduser('~/tools/ej/' + os.path.basename(f) + '.json'); json.dump(ed, open(p, 'w'))
    os.system('python3 ~/tools/rep.py "%s" "%s"' % (base + f, p))
