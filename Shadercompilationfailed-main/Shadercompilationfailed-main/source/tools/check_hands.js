// Checks that every game page can show what is in your hands (run: node tools/check_hands.js, from the source folder).
// Carried things are drawn in the hands by js/inspect.js, which js/equip.js loads. A page that loads js/save.js is a game page:
// it must load js/equip.js, or be listed below with the reason it has no carried things (its own hands or no hands at all).
// Exit code 1 and a list when a page is missing it, so a new map cannot ship without hands.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const NO_HANDS = {   // pages that knowingly do not show the carried things
  'index.html': 'main menu',
  'finalboss.html': 'final boss: its own gun, watch and ball launcher in its own arms (js/finalboss.js)',
  'hospital.html': 'hospital: its own held items (js/hospital.js)',
  'ending.html': 'ending: no control of the hands',
  'poolrift.html': 'preview page for a boss plane, not part of the game',
  'towertop.html': 'Black Tower roof: carries nothing yet',
  'spire.html': 'Spire control room: carries nothing yet',
};
const bad = [], ok = [], skip = [];
for (const f of fs.readdirSync(root).filter((n) => n.endsWith('.html')).sort()) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');
  if (!/js\/save\.js/.test(html)) continue;   // not a game page (tests, trailers)
  if (/js\/equip\.js/.test(html)) { ok.push(f); continue; }
  if (NO_HANDS[f]) { skip.push(f + '  (' + NO_HANDS[f] + ')'); continue; }
  bad.push(f);
}
// every thing js/equip.js knows should have a model in js/inspect.js (or one defined by a scene with SCF_INSPECT.define);
// without one it is still drawn, as its icon on a plate
const eq = fs.readFileSync(path.join(root, 'js/equip.js'), 'utf8'), insp = fs.readFileSync(path.join(root, 'js/inspect.js'), 'utf8');
const eqIds = [...(eq.match(/const ITEMS = \{([\s\S]*?)\n  \};/) || ['', ''])[1].matchAll(/^\s{4}(\w+): \{/gm)].map((m) => m[1]);
const defined = new Set([...insp.matchAll(/^\s{4}(\w+): \{ name:/gm)].map((m) => m[1]));
for (const f of fs.readdirSync(path.join(root, 'js')).filter((n) => n.endsWith('.js'))) { const t = fs.readFileSync(path.join(root, 'js', f), 'utf8'); for (const m of t.matchAll(/SCF_INSPECT\.define\('(\w+)'/g)) defined.add(m[1]); }
const plain = eqIds.filter((id) => id !== 'none' && !defined.has(id));
console.log('hands shown on: ' + ok.join(', '));
console.log('no hands, on purpose:\n  ' + skip.join('\n  '));
if (plain.length) console.log('drawn as an icon plate (no 3D model yet): ' + plain.join(', '));
if (bad.length) { console.log('\nMISSING HANDS (load js/equip.js, or add the page to NO_HANDS with a reason):\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('\nall game pages OK');
