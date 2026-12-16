// node apply.js <ShaderCFailed root>   (dry run: add --dry)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2], DRY = process.argv.includes('--dry');
const SRC = path.join(ROOT, 'Shadercompilationfailed-main/Shadercompilationfailed-main/source');
const STAGE = path.join(ROOT, '_tmp_gbook/book');
const BK = path.join(ROOT, 'backup_gbook_text_20261216');
const out = {}, read = (rel) => (out[rel] != null ? out[rel] : fs.readFileSync(path.join(SRC, rel), 'utf8'));
const E = (s, t) => (s.includes('\r\n') ? t.replace(/\r?\n/g, '\r\n') : t);   // the files use CRLF
function rep(rel, a, b) {
  const s = read(rel); a = E(s, a); b = E(s, b); const i = s.indexOf(a);
  if (i < 0) throw new Error(rel + ': not found: ' + a.slice(0, 80));
  if (s.indexOf(a, i + 1) >= 0) throw new Error(rel + ': not unique: ' + a.slice(0, 80));
  out[rel] = s.slice(0, i) + b + s.slice(i + a.length);
}
// images: img/help-X.jpg -> book/<folder>/<name>.jpg, and the page key the scenes now use
const IMG = {};   // basename -> [folder, file, key]
const put = (b, f, n, k) => { IMG[b] = [f, n + '.jpg', k]; };
['moons', 'window', 'stairs', 'wallstairs', 'bigmoon'].forEach((n) => put(n, '01_chessboard', n, 'level1/' + n));
['balls', 'slide', 'tube', 'pool'].forEach((n) => put('play-' + n, '02_playroom', n, 'playroom/' + n));
put('play-blocks', '_unused', 'play-blocks', null);
['bench', 'up', 'door'].forEach((n) => put('bs-' + n, '03_backstage', n, 'backstage/' + n));
['grass', 'hall'].forEach((n) => put('tv-' + n, '04_tvmaze', n, 'tvmaze/' + n));
['hall', 'tug', 'hut', 'wall', 'gantry'].forEach((n) => put('moon-' + n, '05_moonstation', n, 'moon/' + n));
['relay', 'ring'].forEach((n) => put('pod-' + n, '06_podflight', n, 'pod/' + n));
['lin', 'key', 'records', 'card', '413'].forEach((n) => put('hosp-' + n, '07_hospital', n, 'hospital/' + n));
put('bt-tower', '08_blacktower', 'tower', 'blacktower/tower'); put('bt-lift', '08_blacktower', 'lift', 'blacktower/lift');
['hall', 'shepherd'].forEach((n) => put('deep-' + n, '09_deep', n, 'deep/' + n));
for (let i = 0; i < 7; i++) put('lv-' + i, '10_deeplevels', 'lv-' + i, null);
['spire', 'car', 'door'].forEach((n) => put('top-' + n, '11_towertop', n, 'towertop/' + n));
const have = fs.readdirSync(path.join(SRC, 'img')).filter((f) => /^help-.*\.jpg$/.test(f)).map((f) => f.slice(5, -4));
const miss = have.filter((b) => !IMG[b]); if (miss.length) throw new Error('unmapped images: ' + miss);

// scene pages: every { img: 'img/help-X.jpg', ... } object -> { book: 'key' }
const SCENES = ['level1', 'playroom', 'backstage', 'tvmaze', 'moonstation', 'podflight', 'hospital', 'blacktower', 'towercombat', 'towerdeep', 'towertop'].map((n) => 'js/' + n + '.js');
const RX = /\{ ?img: ?'img\/help-([\w-]+)\.jpg'[^{}]*\}/g;
for (const rel of SCENES) {
  let n = 0;
  out[rel] = read(rel).replace(RX, (m, b) => { const e = IMG[b]; if (!e || !e[2]) throw new Error(rel + ': no key for ' + b); n++; return "{ book: '" + e[2] + "' }"; });
  if (!n) throw new Error(rel + ': no photo pages found');
  console.log(rel, n, 'pages');
}
rep('js/level1.js', '// One page per thing to know, each with a little photo taped on (img/help-*.jpg, taken in the game). The arrow keys turn the pages.',
  '// One page per thing to know, each with a little photo taped on. Words and photos: source/book/01_chessboard/ (text.js + jpg). The arrow keys turn the pages.');
rep('js/level1.js', "  // the last page is not for reading yet: every word of it has gone to question marks\n", '');
rep('js/hospital.js', "ps.push({ book: 'hospital/lin' });", "ps.push({ book: ST.hasFile ? 'hospital/lin-file' : 'hospital/lin' });");
rep('js/playroom.js', '// the G book\'s pages here (user 2026-12-10: pictures, not instructions): what there is to find in the room, one photo each',
  '// the G book\'s pages here: one photo each, with its words back (user 2026-12-16); photos + words in source/book/02_playroom/');
rep('js/deeplevels.js', "      { img: 'img/help-lv-' + LV.i + '.jpg', cap: LV.def.name.toLowerCase(), t: LV.def.name.charAt(0) + LV.def.name.slice(1).toLowerCase(), b: '' },",
  "      { book: 'deeplevels/lv-' + LV.i }, { book: 'deeplevels/fights' },   // words + photos: source/book/10_deeplevels/");
{ // the final boss page: its words move to source/book/12_finalboss/text.js
  const rel = 'js/finalboss.js', s = read(rel), a = "if (window.SCF_G) window.SCF_G.setPages(() => [{ t: 'The Kernel', html: '", i = s.indexOf(a);
  if (i < 0 || s.indexOf(a, i + 1) >= 0) throw new Error('finalboss page');
  const j = s.indexOf("' }]);", i); if (j < 0) throw new Error('finalboss end');
  out[rel] = s.slice(0, i) + "if (window.SCF_G) window.SCF_G.setPages(() => [{ book: 'finalboss/kernel' }]);   // words: source/book/12_finalboss/text.js" + s.slice(j + 6);
}
// gmenu.js: the 2026-12-10 terse() (which blanked every photo page's words and dropped every line with a key in it) now only looks a
// { book } page up in source/book/
{
  const rel = 'js/gmenu.js', s = read(rel);
  const a = '  // (user 2026-12-10: guidance comes from what you see, not from piles of words)', i = s.indexOf(a);
  const z = E(s, "    return Object.assign({}, pg, { html: d.innerHTML });\n  }\n"), j = s.indexOf(z, i);
  if (i < 0 || j < 0 || s.indexOf(a, i + 1) >= 0) throw new Error('gmenu terse');
  out[rel] = s.slice(0, i) + E(s, "  // A page { book: 'place/thing' } is read from source/book/ (book/book.js), in the language being played. (2026-12-10 to 12-16 this\n"
    + "  // dropped every photo page's words and every line with a key in it; the user wanted the words back, 2026-12-16.)\n"
    + "  function terse(pg) {\n    return (pg && pg.book && window.SCF_BOOK && window.SCF_BOOK.page(pg.book)) || pg;\n  }\n") + s.slice(j + z.length);
}
// item names + descriptions from source/book/00_items/text.js
rep('js/equip.js', "  function define(id, def) { if (!id || !def) return; ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (!ITEMS[id].name) ITEMS[id].name = id; refresh(); }",
  "  function define(id, def) { if (!id || !def) return; ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (!ITEMS[id].name) ITEMS[id].name = id; if (window.SCF_BOOK) window.SCF_BOOK.bindItem(id, ITEMS[id]); refresh(); }");
{
  const rel = 'js/equip.js', s = read(rel), a = '  const ITEMS = {', i = s.indexOf(a), END = E(s, '\n  };\n'), j = s.indexOf(END, i);
  if (i < 0 || j < 0) throw new Error('equip ITEMS');
  out[rel] = s.slice(0, j + END.length) + E(s, "  if (window.SCF_BOOK) for (const k in ITEMS) window.SCF_BOOK.bindItem(k, ITEMS[k]);   // names: source/book/00_items/text.js (user 2026-12-16)\n") + s.slice(j + END.length);
}
{
  const rel = 'js/inspect.js', s = read(rel), a = '  const ITEMS = {', i = s.indexOf(a), END = E(s, '\n  };\n'), j = s.indexOf(END, i);
  if (i < 0 || j < 0) throw new Error('inspect ITEMS');
  out[rel] = s.slice(0, j + END.length) + E(s, "  if (window.SCF_BOOK) for (const k in ITEMS) window.SCF_BOOK.bindItem(k, ITEMS[k]);   // names + descriptions: source/book/00_items/text.js (user 2026-12-16)\n") + s.slice(j + END.length);
}
rep('js/inspect.js', "ITEMS[id] = { name: e.name || id, desc: '', d: 0.4, look: [0.2, 0.5, 0] }; }",
  "ITEMS[id] = { name: e.name || id, desc: '', d: 0.4, look: [0.2, 0.5, 0] }; if (window.SCF_BOOK) window.SCF_BOOK.bindItem(id, ITEMS[id]); }");
rep('js/inspect.js', "ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (mdl[id]",
  "ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (window.SCF_BOOK) window.SCF_BOOK.bindItem(id, ITEMS[id]); if (mdl[id]");
// every game page: book/book.js right after js/i18n_zh.js
const TAG = '<script src="js/i18n_zh.js"></script>';
for (const f of fs.readdirSync(SRC).filter((f) => f.endsWith('.html'))) {
  const s = read(f); if (!s.includes(TAG) || s.includes('book/book.js')) continue;
  if (s.split(TAG).length !== 2) throw new Error(f + ' i18n tag twice');
  out[f] = s.replace(TAG, TAG + '<script src="book/book.js"></script>');
}
// leftover check: no photo page still points at img/help-
for (const rel of Object.keys(out)) if (/img\/help-/.test(out[rel]) && rel.endsWith('.js')) console.log('NOTE still mentions img/help-:', rel);
console.log('files to write:', Object.keys(out).join(' '));
if (DRY) process.exit(0);

// backup, then write
const cp = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
for (const rel of Object.keys(out)) cp(path.join(SRC, rel), path.join(BK, 'source', rel));
for (const b of have) cp(path.join(SRC, 'img', 'help-' + b + '.jpg'), path.join(BK, 'source/img', 'help-' + b + '.jpg'));
fs.writeFileSync(path.join(BK, 'README.txt'), 'Before the G book words/photos moved to source/book/ (2026-12-16). Same paths as in source/.\n');
const walk = (d, r = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), r + e.name + '/') : [r + e.name]));
for (const f of walk(STAGE)) cp(path.join(STAGE, f), path.join(SRC, 'book', f));
for (const b of have) { const [fo, n] = IMG[b]; fs.mkdirSync(path.join(SRC, 'book', fo), { recursive: true }); fs.renameSync(path.join(SRC, 'img', 'help-' + b + '.jpg'), path.join(SRC, 'book', fo, n)); }
for (const rel of Object.keys(out)) fs.writeFileSync(path.join(SRC, rel), out[rel]);
console.log('written; backup in', BK);
