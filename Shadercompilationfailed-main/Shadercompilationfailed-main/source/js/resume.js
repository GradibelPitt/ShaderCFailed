// Picking up where you left off. Coming back to a place through the level-select hall (or Continue / Load Game on the main menu, or a reload),
// you are put back where you last were in it, not at its start: the Moon Station by the light wall or on the gantry, the pool where you swam.
// Cheap on purpose: nothing is written while you play. The place is noted once, as you leave the page (G book > Level select, Main menu,
// closing or reloading the tab: 'pagehide'), into the save being played (SCF_SAVE 'resume': { <key>: {x, y, z, yaw, pitch, ...}, last: <key> }).
// A page that can do this loads this file right after js/save.js and then, once its world is built:
//   SCF_RESUME.provide(fn)   fn() returns where you are now, as { key, x, y, z, yaw, pitch, ... }, or null when this is no place to come back to
//                            (in a cutscene, falling, in another page's world): then the last good one is kept
//   SCF_RESUME.take(keys)    on arrival: { key, rec } when this arrival should put you back and there is a note for one of keys, else null.
//                            The page checks the note against what is true now (a gate you cannot pass any more...) before it uses it.
// Who asks for it: hub.js (a line on the white screen) and menu.js (Continue / Load Game) leave a ticket in sessionStorage 'scfResume',
// { k: <key, or '*' for the place noted last>, to: <page>, t: <time> }; it is good for that page only, for a short while, and used once.
// Arriving any other way (the story taking you there, a #test start) starts the place the usual way.
'use strict';
(function () {
  const FLAG = 'scfResume', MAXAGE = 60000;
  let arrive = null;
  try {
    const raw = sessionStorage.getItem(FLAG); sessionStorage.removeItem(FLAG);
    const t = raw ? JSON.parse(raw) : null, page = location.pathname.split('/').pop() || 'index.html';
    if (t && typeof t.k === 'string' && t.to === page && Date.now() - (+t.t || 0) < MAXAGE) arrive = t.k;
  } catch (e) { arrive = null; }
  try { const n = performance.getEntriesByType('navigation')[0]; if (!arrive && n && n.type === 'reload') arrive = '*'; } catch (e) {}
  const S = () => window.SCF_SAVE;
  const all = () => { const r = S() && S().get('resume'); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; };
  let getFn = null, lastNote = -1e9;
  function note() {
    if (!getFn || !S()) return;
    const now = performance.now(); if (now - lastNote < 400) return;   // (the Level select button and the page going away both ask)
    let rec = null; try { rec = getFn(); } catch (e) { rec = null; }
    if (!rec || typeof rec.key !== 'string') return;
    for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) if (!isFinite(rec[k])) return;
    lastNote = now;
    const key = rec.key, r = Object.assign({}, all()), o = {};
    for (const k of Object.keys(rec)) if (k !== 'key') o[k] = typeof rec[k] === 'number' ? Math.round(rec[k] * 1000) / 1000 : rec[k];
    o.t = Date.now(); r[key] = o; r.last = key; S().set('resume', r);
  }
  window.SCF_RESUME = {
    arrival: () => arrive,
    // for a page with several places in it (hub.html: the hall, the checkered rooms, the ladder...): going to one of them without leaving
    // the page counts as an arrival there too. Call arrive(k) just before take([k]); note() first, to keep where you were in the one you left.
    arrive(k) { arrive = typeof k === 'string' ? k : null; lastNote = -1e9; },
    provide(fn) { getFn = typeof fn === 'function' ? fn : null; },
    where() { try { return getFn ? getFn() : null; } catch (e) { return null; } },   // what would be noted right now (Admin > Return current position, js/gmenu.js)
    take(keys) {
      if (!arrive) return null;
      const r = all(), k = arrive === '*' ? r.last : arrive;
      if (!k || !keys.includes(k) || !r[k] || typeof r[k] !== 'object') return null;
      return { key: k, rec: Object.assign({}, r[k]) };
    },
    note,
    forget(k) { const r = Object.assign({}, all()); if (!(k in r)) return; delete r[k]; if (r.last === k) delete r.last; if (S()) S().set('resume', r); },
    // for hub.js and menu.js: ask the next page to put you back (k: a key, or '*' for the place noted last)
    ticket(k, to) { try { sessionStorage.setItem(FLAG, JSON.stringify({ k, to, t: Date.now() })); } catch (e) {} },
  };
  addEventListener('pagehide', note);
  // (user 2026-12-18) closing the whole browser does not always get to 'pagehide': note as the page is hidden too (still only on leaving)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') note(); });
})();
