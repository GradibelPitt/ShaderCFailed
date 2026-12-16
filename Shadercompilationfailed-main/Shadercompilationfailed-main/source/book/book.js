// The G book's words and pictures, and the names of the things you carry, kept here in source/book/ so they can be changed by hand
// (user 2026-12-16). One folder per place, in the order you meet them; in each: its photos (.jpg) and text.js (its pages, English + Chinese).
// 00_items/text.js holds every carried thing's name and description. See README.txt (in Chinese) for how to edit.
//
// Every game page loads this right after js/i18n_zh.js. It loads each folder's text.js below, in order (a new folder: add it to FOLDERS).
//   SCF_BOOK.add('place', { thing: { img, cap, title, text } })   (in a text.js) a place's pages; img is a file in the same folder
//   SCF_BOOK.items({ id: { name, desc } })                          (in 00_items/text.js) the carried things
//   SCF_BOOK.page('place/thing')   a G book page in the language being played (js/gmenu.js reads { book: 'place/thing' } pages with it)
//   SCF_BOOK.bindItem(id, obj)     obj.name / obj.desc read from here from now on (js/equip.js, js/inspect.js)
// Each text is { en: ..., zh: ... }; a text can be one string or a list of paragraphs. A missing zh falls back to en.
'use strict';
(function () {
  if (window.SCF_BOOK) return;
  const FOLDERS = ['00_items', '01_chessboard', '02_playroom', '03_backstage', '04_tvmaze', '05_moonstation', '06_podflight',
    '07_hospital', '08_blacktower', '09_deep', '10_deeplevels', '11_towertop', '12_finalboss'];
  const BASE = (() => { const s = document.currentScript && document.currentScript.getAttribute('src'); return s ? s.replace(/book\.js(\?.*)?$/, '') : 'book/'; })();
  const P = {}, IT = {}, BAD = [];
  addEventListener('error', (e) => { const m = e && e.filename && String(e.filename).match(/book\/([^/]+\/text\.js)/); if (m && !BAD.includes('book/' + m[1])) { BAD.push('book/' + m[1]); console.error('[book] ' + m[1] + ': ' + e.message + ' (line ' + e.lineno + ')'); } });
  const zh = () => !!(window.SCF_LANG && window.SCF_LANG() === 'zh');
  function pick(v, fb) {
    if (v == null) return fb;
    if (typeof v === 'string' || Array.isArray(v)) return v;
    const z = zh() && v.zh != null && v.zh !== '' && !(Array.isArray(v.zh) && !v.zh.length) ? v.zh : null;
    return z != null ? z : (v.en != null ? v.en : fb);
  }
  const paras = (t) => (Array.isArray(t) ? t : (t ? [t] : [])).filter((s) => s !== '' && s != null);
  window.SCF_BOOK = {
    add(place, pages) {
      const s = document.currentScript && document.currentScript.getAttribute('src');
      const dir = s ? s.replace(/[^/]*$/, '') : BASE;
      for (const k in pages) P[place + '/' + k] = Object.assign({ dir }, pages[k]);
    },
    items(map) { for (const k in map) IT[k] = map[k]; },
    page(key) {
      const p = P[key];
      if (!p) {   // a text.js that did not load (a missing quote or comma, a stray character): say which, instead of a page of 'undefined'
        const f = key.split('/')[0], bad = BAD.length ? BAD.join(', ') : 'book/*/text.js';
        return { t: zh() ? '这一页读不出来' : 'This page could not be read', html: '<p>' + (zh() ? '找不到页面 ' : 'No page ') + '<b>' + key + '</b>.</p><p>'
          + (zh() ? '检查这个文件里有没有少了引号、逗号，或者多了字符：' : 'Check this file for a missing quote or comma, or a stray character: ') + '<b>' + bad + '</b></p>' };
      }
      const t = pick(p.title, ''), ps = paras(pick(p.text, ''));
      if (p.img) return { img: p.dir + p.img, cap: pick(p.cap, ''), t, b: ps.join('</p><p>') };
      return { t, html: ps.map((x) => '<p>' + x + '</p>').join('') };
    },
    item(id, field, fb) { const e = IT[id]; return pick(e && e[field], fb); },
    bindItem(id, o) {
      if (!o || o.__book) return o;
      const fb = { name: o.name, desc: o.desc };
      Object.defineProperty(o, '__book', { value: true });
      ['name', 'desc'].forEach((k) => Object.defineProperty(o, k, { configurable: true, enumerable: true,
        get() { const v = window.SCF_BOOK.item(id, k, fb[k]); return Array.isArray(v) ? v.join(' ') : v; },
        set(v) { fb[k] = v; } }));
      return o;
    },
  };
  for (const f of FOLDERS) document.write('<script src="' + BASE + f + '/text.js"><\/script>');
})();
