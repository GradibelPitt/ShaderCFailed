// Language (English / Chinese) for every page: load this first, in <head>, before any other script (the dictionary js/i18n_zh.js right after it).
// One game, two languages: the code keeps writing its English text; this file swaps it for the chosen language where it lands on screen
// (text in the page, title / aria-label / placeholder / alt attributes, text drawn into canvases, alert / confirm), by exact match of the
// whole text (or line by line for text with line breaks), then by the patterns in the dictionary. Text with no entry stays as it is,
// on purpose: code-like labels (S-0417, PATIENT_S0417_ROOM, file names, shader errors, brand names) are left out of the dictionary.
// The choice: ?lang=zh or ?lang=en in the address (remembered), else the one picked in Settings (main menu, G book), else the computer's
// language (navigator.language zh* = Chinese, anything else = English). Kept in localStorage 'scf.lang', outside the save slots.
// API: SCF_T(text) = the text in the current language; SCF_LANG() = 'en' | 'zh'; SCF_SETLANG('en' | 'zh') switches (the page text at once,
// text painted into textures on the next load); SCF_I18N.add(lang, {english: translation}) / SCF_I18N.rx(lang, [[RegExp, replacement]]).
(function () {
  'use strict';
  var KEY = 'scf.lang';
  function sysLang() { var l = ''; try { l = (navigator.languages && navigator.languages[0]) || navigator.language || ''; } catch (e) { l = ''; } return /^zh/i.test(l) ? 'zh' : 'en'; }
  var q = null; try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { q = null; }
  if (q === 'zh' || q === 'en') { try { localStorage.setItem(KEY, q); } catch (e) { } }
  var stored = null; try { stored = localStorage.getItem(KEY); } catch (e) { stored = null; }
  var lang = (q === 'zh' || q === 'en') ? q : (stored === 'zh' || stored === 'en') ? stored : sysLang();

  var DICT = { en: new Map(), zh: new Map() }, RX = { en: [], zh: [] }, cache = new Map();
  function add(l, o) { var m = DICT[l]; if (!m) return; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) m.set(k, o[k]); cache.clear(); }
  function rx(l, list) { if (!RX[l]) return; for (var i = 0; i < list.length; i++) RX[l].push(list[i]); cache.clear(); }

  function look(core) {
    var v = DICT[lang].get(core); if (v != null) return v;
    var R = RX[lang];
    for (var i = 0; i < R.length; i++) { var r = R[i][0]; r.lastIndex = 0; var m = r.exec(core); if (m) { var f = R[i][1]; return typeof f === 'function' ? f(m, T) : core.replace(r, f); } }
    return null;
  }
  // several sentences in one string (an objective body made of hints): translate each one, all or nothing
  // (no lookbehind in the pattern: Safari before 16.4 cannot read it and would drop this whole file)
  function sents(core) {
    if (lang !== 'zh') return null;
    var ps = core.replace(/([.?!])\s+(?=\S)/g, '$1\u0000').split('\u0000'); if (ps.length < 2) return null;
    for (var i = 0; i < ps.length; i++) { var v = look(ps[i]); if (v == null) return null; ps[i] = v; }
    return ps.join('');
  }
  function look2(core) { var v = look(core); return v != null ? v : sents(core); }
  function line(l) { var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(l); if (!m[2]) return l; var v = look2(m[2]); return v == null ? l : m[1] + v + m[3]; }
  function T(s) {
    if (typeof s !== 'string' || !s || (!DICT[lang].size && !RX[lang].length)) return s;
    var c = cache.get(s); if (c !== undefined) return c;
    var r = s, m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (m[2] && /[A-Za-z㐀-鿿]/.test(m[2])) {
      var v = look2(m[2]);
      if (v != null) r = m[1] + v + m[3];
      else if (m[2].indexOf('\n') >= 0) { var ls = m[2].split('\n'), ch = false; for (var i = 0; i < ls.length; i++) { var t = line(ls[i]); if (t !== ls[i]) { ch = true; ls[i] = t; } } if (ch) r = m[1] + ls.join('\n') + m[3]; }
    }
    if (cache.size > 6000) cache.clear(); cache.set(s, r); return r;
  }

  // ---- the page: text nodes and a few attributes, as they are written (a MutationObserver sees them before the next paint)
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, CODE: 0 };
  var ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  var ORIG = new WeakMap(), MINE = new WeakMap(), AORIG = new WeakMap();
  // ---- keys changed in Settings (js/settings.js SCF_KEYS): the scenes go on writing the default key (E, C, Space ...) in their hints and the
  // key that really does it is shown. Key caps (kbd, b.key, b.kb, b.scf-key, a lone <b>E</b>), 'W A S D' and 'Press E ...' sentences.
  // Something that already writes the real key itself (SCF_KEYS.key) goes inside an element with data-realkeys.
  var KDEF = { W: 'fwd', S: 'back', A: 'left', D: 'right', SHIFT: 'run', SPACE: 'jump', C: 'crouch', E: 'use', I: 'look', G: 'book' };
  function real(k) { var id = KDEF[k.toUpperCase()]; return id ? window.SCF_KEYS.key(id) : k; }
  function keyed(p, t) {
    if (!window.SCF_KEYS || !window.SCF_KEYS.changed()) return t;
    var core = t.trim();
    if (core.length < 16 && (p.nodeName === 'KBD' || (p.nodeName === 'B' && (core === 'E' || /(^|\s)(key|kb|scf-key)(\s|$)/.test(p.className))))) {
      if (p.closest('[data-realkeys]')) return t;
      return t.replace(/[^\s]+/g, real);
    }
    if (!/(Press|press|Try|按|试试) ?[EG](?![A-Za-z])/.test(t) || p.closest('[data-realkeys]')) return t;
    return t.replace(/(Press |press |Try |按 ?|试试 ?)([EG])(?![A-Za-z])/g, function (m, a, k) { return a + real(k); });
  }
  function doText(n) {
    var p = n.parentNode; if (!p || SKIP[p.nodeName] || (p.isContentEditable)) return;
    var cur = n.data; if (MINE.get(n) === cur) return;
    ORIG.set(n, cur); var t = keyed(p, T(cur));
    if (t !== cur) { MINE.set(n, t); n.data = t; } else MINE.delete(n);
  }
  function doAttr(el, a) {
    var cur = el.getAttribute(a); if (cur == null) return;
    var o = AORIG.get(el); if (!o) { o = {}; AORIG.set(el, o); }
    var rec = o[a]; if (rec && rec.mine === cur) return;
    var t = T(cur); o[a] = { orig: cur, mine: t }; if (t !== cur) el.setAttribute(a, t);
  }
  function doEl(el) { for (var i = 0; i < ATTRS.length; i++) if (el.hasAttribute && el.hasAttribute(ATTRS[i])) doAttr(el, ATTRS[i]); }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (SKIP[root.nodeName]) return; doEl(root); }
    var w = document.createTreeWalker(root, 5, null), n;   // elements + text
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else if (!SKIP[n.nodeName]) doEl(n); }
  }
  var mo = new MutationObserver(function (recs) {
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttr(r.target, r.attributeName);
      else for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]);
    }
  });
  function watch() { try { mo.observe(document.documentElement || document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); } catch (e) { } }
  watch();
  document.addEventListener('DOMContentLoaded', function () { walk(document.body); });

  // ---- canvases: text drawn with fillText / strokeText (and measured with measureText, so fitted text fits)
  function wrap2d(P) {
    if (!P || P.__scfT) return; P.__scfT = true;
    ['fillText', 'strokeText', 'measureText'].forEach(function (k) {
      var o = P[k]; if (typeof o !== 'function') return;
      P[k] = function (t) { if (typeof t === 'string' && t) { var a = Array.prototype.slice.call(arguments); a[0] = T(t); return o.apply(this, a); } return o.apply(this, arguments); };
    });
  }
  try { wrap2d(window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype); } catch (e) { }
  try { wrap2d(window.OffscreenCanvasRenderingContext2D && OffscreenCanvasRenderingContext2D.prototype); } catch (e) { }
  ['alert', 'confirm', 'prompt'].forEach(function (k) { var o = window[k]; if (typeof o !== 'function') return; window[k] = function (m) { var a = Array.prototype.slice.call(arguments); if (typeof m === 'string') a[0] = T(m); return o.apply(window, a); }; });

  function setLangAttr() { try { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; document.documentElement.setAttribute('data-lang', lang); } catch (e) { } }
  setLangAttr();

  // ---- switching: every text node and attribute goes back to what the code wrote, then into the new language
  function setLang(l) {
    if (l !== 'en' && l !== 'zh') return; try { localStorage.setItem(KEY, l); } catch (e) { }
    if (l === lang) return; lang = l; cache.clear(); setLangAttr();
    again();
    try { window.dispatchEvent(new CustomEvent('scf-lang', { detail: lang })); } catch (e) { }
  }
  function again() {
    mo.disconnect();
    try {
      var w = document.createTreeWalker(document.documentElement, 5, null), n;
      while ((n = w.nextNode())) {
        if (n.nodeType === 3) { var o = ORIG.get(n); if (o != null && MINE.get(n) === n.data) n.data = o; MINE.delete(n); ORIG.delete(n); doText(n); }
        else {
          var ao = AORIG.get(n); if (ao) { for (var a in ao) { if (ao[a].mine === n.getAttribute(a)) n.setAttribute(a, ao[a].orig); } AORIG.delete(n); }
          doEl(n);
        }
      }
    } catch (e) { }
    watch();
  }
  window.addEventListener('scf-settings', function (e) { if (e.detail && e.detail.k === 'keys') again(); });

  window.SCF_I18N = { add: add, rx: rx, T: T };
  window.SCF_T = T;
  window.SCF_LANG = function () { return lang; };
  window.SCF_SYSLANG = sysLang;
  window.SCF_SETLANG = setLang;
})();
