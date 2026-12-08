/* Objectives for the older levels, in the shared box (js/objective.js). Reads each scene's own state a few times a second and
   changes nothing in it. Only where the player would not know what to do; the box goes once the step is done.
   - Store (js/store.js, window.__store): "Check the shelves" until you take one of the things on them.
   - Chessboard maze (level1, window.__cp with G.mode 'play'): "Find a way out" until you go down the ladder into the water. */
(function () {
  'use strict';
  if (!window.SCF_OBJ) return;
  const O = window.SCF_OBJ;
  const has = (id) => !!(window.Equip && window.Equip.has && window.Equip.has(id));
  function pick() {
    const S = window.__store;
    if (S && S.on) return has('socket') || has('pump') ? 'done' : ['Check the shelves', 'Grab something useful'];
    const C = window.__cp;
    if (C && C.G && C.G.mode === 'play') {
      return C.G.deep || C.G.gone ? 'done' : ['Find a way out'];
    }
    return null;
  }
  let last = '';
  setInterval(() => {
    let r; try { r = pick(); } catch (e) { r = null; }
    const k = r === 'done' ? 'done' : r ? r.join('|') : '';
    if (k === last) return;
    const prev = last; last = k;
    if (r === 'done') { if (prev) O.done(); else O(null); return; }   // ticked off if it was showing
    O(r ? r[0] : null, r ? r[1] : '');
  }, 250);
})();
