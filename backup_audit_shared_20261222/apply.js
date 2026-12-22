// node apply.js <source/js dir> [--write]   anchored edits: every anchor must be found exactly once, else nothing is written
const fs = require('fs'), dir = process.argv[2], WRITE = process.argv.includes('--write');
const E = {
'save.js': [
[`  let db = null;
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }`,
`  let db = null;
  // The scenes ask for something from the save many times a frame, so what is stored is only parsed again when its text has changed (another
  // tab, or a write from here). Nobody outside gets hold of db itself: get() hands out copies of lists and objects, set() keeps a copy.
  // MEM: the browser refused the last write (private mode, storage full): the save then lives on in this page.
  let RAW = null, MEM = false;
  function load() {
    if (MEM && db) return db;
    let txt = null; try { txt = localStorage.getItem(KEY); } catch (e) { txt = null; }
    if (db && txt !== null && txt === RAW) return db;
    let d = null; try { d = JSON.parse(txt || 'null'); } catch (e) { d = null; }`],
[`    db = d; return d;
  }
  function write() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private mode: the save lasts as long as the page */ } }`,
`    db = d; RAW = txt; return d;
  }
  function write() {
    RAW = null;   // (read back once after every write)
    let txt; try { txt = JSON.stringify(db); } catch (e) { return; }
    try { localStorage.setItem(KEY, txt); MEM = false; } catch (e) { MEM = true; }
  }`],
[`  const copy = (o) => JSON.parse(JSON.stringify(o));
`,
`  const copy = (o) => JSON.parse(JSON.stringify(o));
  const flat = (v) => v === null || typeof v !== 'object';
  const out = (v) => (flat(v) ? v : Array.isArray(v) && v.every(flat) ? v.slice() : copy(v));
`],
[`const s = cur(); return k in s.data ? s.data[k] : FRESH()[k]; },`, `const s = cur(); return k in s.data ? out(s.data[k]) : FRESH()[k]; },`],
[`const s = cur(); if (s.data[k] === v) return; s.data[k] = v; s.updated`, `const s = cur(); if (s.data[k] === v) return; if (!flat(v)) try { v = copy(v); } catch (e) { return; } s.data[k] = v; s.updated`],
[`    // Only plain values are taken (numbers, text, true/false, and short lists of those). Returns the new slots; throws if it is not a save file.`,
`    // Only plain values are taken (numbers, text, true/false, short lists of those, and small objects of them such as resume and ballGone).
    // Returns the new slots; throws if it is not a save file.`],
[`      const time = (t) =>`,
`      const tidy = (v, deep) => {   // a clean copy of a small object, or undefined when something in it is not plain
        if (plain(v)) return v; if (!v || typeof v !== 'object' || deep > 3) return undefined;
        if (Array.isArray(v)) { if (v.length > 5000 || !v.every(plain)) return undefined; return v.slice(); }
        const o2 = {}, ks = Object.keys(v); if (ks.length > 100) return undefined;
        for (const k of ks) { if (k.length > 40 || k === '__proto__') return undefined; const c = tidy(v[k], deep + 1); if (c === undefined) return undefined; o2[k] = c; }
        return o2;
      };
      const time = (t) =>`],
[`if (n++ >= 100 || k.length > 40 || k === '__proto__') break; const v = s.data[k];`, `if (n++ >= 400) break; if (k.length > 40 || k === '__proto__') continue; const v = s.data[k];`],
[`v.every(plain)) data[k] = v.slice(); }`, `v.every(plain)) data[k] = v.slice(); else if (v && typeof v === 'object' && !Array.isArray(v)) { const c = tidy(v, 0); if (c !== undefined) data[k] = c; } }`],
],
'watch.js': [
[`      OUT.gain.value = window.SCF_SETTINGS ? +window.SCF_SETTINGS.get('vol') : 1;`,
`      OUT.gain.value = window.SCF_SETTINGS && AC.destination instanceof AudioDestinationNode ? +window.SCF_SETTINGS.get('vol') : 1;   // (js/settings.js already puts the volume in front of the speakers; twice made these too quiet)`],
[`  (function count() { st.fid++; requestAnimationFrame(count); })();`,
`  // the scene stopped asking while you play on (a cutscene, a ride): after a second with no step the powers end and their picture goes too,
  // instead of the cold blue, the muffled sound and the slots staying over it. A pause (the G book, a thing up close, Esc) changes nothing.
  const away = () => !!document.pointerLockElement && now() - st.seen > 1 && !(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) && !(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy());
  let awayN = 0;
  (function count() {
    st.fid++;
    if (!H || !away()) awayN = 0;
    else if (++awayN === 5) { endStop(true); endRewind(); st.hist = []; H.box.style.display = 'none'; H.stop.classList.remove('on'); }
    requestAnimationFrame(count);
  })();`],
],
'ballgun.js': [
[`  function vol() { return window.SCF_SETTINGS ? +window.SCF_SETTINGS.get('vol') : 1; }`,
`  function vol() { return window.SCF_SETTINGS && ac && ac.destination instanceof AudioDestinationNode ? +window.SCF_SETTINGS.get('vol') : 1; }   // (js/settings.js already puts the volume in front of the speakers; twice made these too quiet)`],
],
'grapple.js': [
[`  function gridable(o) { return o.isMesh && !o.isInstancedMesh`,
`  // (a mesh that takes no rays, o.raycast its own, or that only draws a part of its triangles stays with the raycaster, which knows about both)
  const plainRay = (o) => !Object.prototype.hasOwnProperty.call(o, 'raycast') && o.geometry.drawRange.start === 0 && o.geometry.drawRange.count === Infinity;
  function gridable(o) { return o.isMesh && plainRay(o) && !o.isInstancedMesh`],
[`const gr = !DBG.noGrid && gridable(o)`, `const gr = !DBG.noGrid && o.layers.test(rc.layers) && gridable(o)`],
[`  setInterval(refresh, 500);`,
`  // the scene stopped asking while the line is out (it pulled you into a cutscene): let go, or the line would stay drawn over it and the hand
  // empty. Checked again two frames on, so coming back to a tab does not count; a pause (the G book, a thing up close, Esc) keeps the line.
  const left = () => !!G && !document.hidden && !!document.pointerLockElement && performance.now() - curAt > 1000 && !(window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen()) && !(window.SCF_INSPECT && window.SCF_INSPECT.busy && window.SCF_INSPECT.busy());
  setInterval(() => { refresh(); if (left()) requestAnimationFrame(() => requestAnimationFrame(() => { if (left()) drop(false); })); }, 500);`],
],
'i18n.js': [
[`core.split(/(?<=[.?!])\\s+(?=\\S)/)`, `core.replace(/([.?!])\\s+(?=\\S)/g, '$1\\u0000').split('\\u0000')`],
[`  // several sentences in one string (an objective body made of hints): translate each one, all or nothing`,
`  // several sentences in one string (an objective body made of hints): translate each one, all or nothing
  // (no lookbehind in the pattern: Safari before 16.4 cannot read it and would drop this whole file)`],
],
'equip.js': [
[`  // Hands and backpack (user 2026-12-13:`, `  const inR = () => { const i = selIndex(); return i < 0 ? null : rlist()[i]; };   // sel(), but 'none' for the empty hand: so moving other things about does not fill it
  // Hands and backpack (user 2026-12-13:`],
[`const s = S(); if (!s) return false; const L = left(), cur = sel();
    s.set('itemPack', packIds().filter((x) => x !== id).concat([id]));`, `const s = S(); if (!s) return false; const L = left(), cur = inR();
    s.set('itemPack', packIds().filter((x) => x !== id).concat([id]));`],
[`if (hands().length >= HANDS) return false; const s = S(); if (!s) return false; const cur = sel();`, `if (hands().length >= HANDS) return false; const s = S(); if (!s) return false; const cur = inR();`],
[`    const s = S(); if (!s) return false; const cur = sel();
    if (id && (!ITEMS[id]`, `    const s = S(); if (!s) return false; const cur = inR();
    if (id && (!ITEMS[id]`],
[`  // the grapple launcher's look, a 3D pixel arrow pointer (js/pixcursor.js), beside this file too: inspect, grapple and the scenes build it
  if (!window.SCF_PIXCURSOR && !document.querySelector('script[src*="js/pixcursor.js"]')) { const c = document.createElement('script'); c.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'pixcursor.js') : 'js/pixcursor.js'); document.head.appendChild(c); }`,
`  // the scripts that belong to the things you carry, loaded from beside this file unless the page has them already
  const me = document.currentScript && document.currentScript.src;
  const beside = (file, there) => {
    if (there || document.querySelector('script[src*="js/' + file + '"]')) return;
    const c = document.createElement('script'); c.src = me ? me.replace(/equip\\.js(\\?.*)?$/, file) : 'js/' + file; document.head.appendChild(c);
  };
  // the grapple launcher's look, a 3D pixel arrow pointer: inspect, grapple and the scenes build it
  beside('pixcursor.js', window.SCF_PIXCURSOR);`],
[`  // the grapple launcher's own script, beside this one (every page that carries things loads this file)
  if (!document.querySelector('script[src$="js/grapple.js"]')) { const g = document.createElement('script'); g.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'grapple.js') : 'js/grapple.js'); document.head.appendChild(g); }
  // the ball launcher's own script (js/ballgun.js), beside this one
  if (!window.SCF_BALLGUN && !document.querySelector('script[src*="js/ballgun.js"]')) { const b = document.createElement('script'); b.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'ballgun.js') : 'js/ballgun.js'); document.head.appendChild(b); }
  // the pocket watch's time stop and rewind (js/watch.js), beside this file too: scenes that join it show its two slots
  if (!window.SCF_WATCH && !document.querySelector('script[src*="js/watch.js"]')) { const w = document.createElement('script'); w.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'watch.js') : 'js/watch.js'); document.head.appendChild(w); }
  // looking at things up close, and the left hand (js/inspect.js), beside this file too
  if (!window.SCF_INSPECT && !document.querySelector('script[src*="js/inspect.js"]')) { const n = document.createElement('script'); n.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'inspect.js') : 'js/inspect.js'); document.head.appendChild(n); }
  // the shared look of every level's on-screen bits (js/hudtheme.js), beside this file too
  if (!document.querySelector('script[src*="js/hudtheme.js"]')) { const h = document.createElement('script'); h.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\\.js(\\?.*)?$/, 'hudtheme.js') : 'js/hudtheme.js'); document.head.appendChild(h); }`,
`  beside('grapple.js');                       // the grapple launcher
  beside('ballgun.js', window.SCF_BALLGUN);   // the ball launcher
  beside('watch.js', window.SCF_WATCH);       // the pocket watch's time stop and rewind: scenes that join it show its two slots
  beside('inspect.js', window.SCF_INSPECT);   // looking at things up close, and the left hand
  beside('hudtheme.js');                      // the shared look of every level's on-screen bits`],
],
};
const done = {}; let bad = 0;
for (const f in E) {
  let s = fs.readFileSync(dir + '/' + f, 'utf8'); const crlf = s.includes('\r\n'); if (crlf) s = s.replace(/\r\n/g, '\n');
  E[f].forEach(([a, b], i) => { const n = s.split(a).length - 1; if (n !== 1) { console.log('ANCHOR', f, i, 'found', n); bad++; return; } s = s.replace(a, () => b); });
  done[f] = crlf ? s.replace(/\n/g, '\r\n') : s;
}
if (bad) process.exit(1);
for (const f in done) if (WRITE) fs.writeFileSync(dir + '/' + f, done[f]);
console.log(WRITE ? 'written' : 'ok (dry)', Object.keys(done).join(' '));
