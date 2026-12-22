/* Objectives for the older levels, in the shared box (js/objective.js). Reads each scene's own state a few times a second and
   changes nothing in it. Only where the player would not know what to do; the box goes once the step is done.
   - Store (js/store.js, window.__store): "Check the shelves" until you have taken both things on them (the power strip is used up at the computer: pcPower).
   - Playroom: "Look around and find a way out of the pool" once the G book has been opened in the pool hall (user 2026-12-17),
     then "Pull the lever in the pool hall" once the three balls are in their slots, until it is pulled.
   - PS2 mirror pool (user 2026-12-16): "Break the boards sealing the slide holes" once the ball launcher is picked up, until all 6 planks
     (SCF_SAVE ps2Boards) are broken; only shown while you are in the mirror (__pr.mirror).
   - Chessboard maze (level1, window.__cp with G.mode 'play'): "Find a way out" until you go down the ladder into the water.
   - Sewer (js/sewer.js, window.__sw; user 2026-12-22): one line for each way in, then "Get to the bottom of the pit" from the pit's rim on,
     until the lift behind the small door down there starts. Nothing while you are at the console.
   - Hub (after the Spire's root login was refused for too few breaches, save key rootBlocked; js/spire.js): "Break another hook in the
     stamp" with hints for the hooks still holding, until SCF_BREACH.canUpload() (all three). */
(function () {
  'use strict';
  if (!window.SCF_OBJ) return;
  const O = window.SCF_OBJ;
  const has = (id) => !!(window.Equip && (window.Equip.found || window.Equip.has) && (window.Equip.found || window.Equip.has)(id));   // really picked up (Admin's do not move the hints)
  const KEEP = {};   // pick() result: leave the box as it is
  let atPit = false;
  function pick() {
    const S = window.__store;
    if (S && S.on) {
      // the cinema (hall, corridor, booth) shares the store's scene, all of it west of the shop (x < 0): no store hint there
      const p = S.player && S.player.pos, inShop = !p || (p.x > -0.3 && p.y < 2.4);
      if (!inShop) return null;
      return has('pump') && (has('socket') || (window.SCF_SAVE && SCF_SAVE.get('pcPower'))) ? 'done' : ['Check the shelves', 'Grab something useful'];
    }
    const B = window.SCF_BREACH, SV = window.SCF_SAVE;
    if (B && SV && document.documentElement.dataset.level === 'hub' && SV.get('rootBlocked')) {
      if (B.canUpload()) return 'done';
      const left = [];
      if (!B.has('pool')) left.push('The pool hall is still dry.');
      if (!B.has('sat')) left.push('Something above the moon is still broadcasting.');
      if (!B.has('hub')) left.push('There is still a top to the stairs.');
      return ['Break another hook in the stamp', left.join(' ')];
    }
    // the playroom (js/playroom.js + js/poolflood.js): all three balls in their slots behind the small door, the lever is on the pool wall,
    // not pulled yet (SCF_POOL.stage() 1): go back and pull it. Ticked off once it is pulled.
    const PR = window.__pr, PL = window.SCF_POOL;
    if (PR && PR.mirror && has('ballgun')) { const bd = window.SCF_SAVE && window.SCF_SAVE.get('ps2Boards'); return Array.isArray(bd) && bd.length >= 6 ? 'done' : ['Break the boards sealing the slide holes']; }
    // user 2026-12-17: once the G book has been opened in the pool hall (gRead) and closed again, "Look around..." until the three balls
    // are in their slots (stage 1), where the lever line takes over. Only while you are in the pool hall itself (__pr.pool).
    if (PR && PR.pf && PL) {
      const st = PL.stage(); if (st === 1) return ['Pull the lever in the pool hall']; if (st >= 2) return 'done';
      const gOpen = window.SCF_G && window.SCF_G.isOpen();
      if (st === 0 && PR.gRead && PR.pool && !gOpen) return ['Look around and find a way out of the pool'];
      if (st === 0 && PR.gRead) return gOpen ? KEEP : null;
    }
    const W = window.__sw;
    if (W && W.PITW && W.ENTRY && W.player) {
      const p = W.player.pos, P = W.PIT, x = p.x - W.MOUTH.x, z = p.z - W.MOUTH.z;
      if (W.PITW.ride >= 0) return 'done';
      if (W.CON && W.CON.on) return null;
      if (W.LIFE && W.LIFE.dead >= 0) return KEEP;
      if (W.ABY.on && p.y < -140 && x > P.x0 - 14 && x < P.x1 + 14 && z > P.z0 - 14 && z < P.z1 + 14) atPit = true; else if (!W.ABY.on || p.y > -100) atPit = false;
      return atPit ? ['Get to the bottom of the pit'] : [W.ENTRY.mode === 'shepherd' ? 'Build a way down from the control room' : 'Find a way down'];
    }
    const C = window.__cp;
    if (C && C.G && C.G.mode === 'play') {
      return C.G.deep || C.G.gone ? 'done' : ['Find a way out'];
    }
    return null;
  }
  let last = '';
  setInterval(() => {
    let r; try { r = pick(); } catch (e) { r = null; }
    if (r === KEEP) return;
    const k = r === 'done' ? 'done' : r ? r.join('|') : '';
    if (k === last) return;
    const prev = last; last = k;
    if (r === 'done') { if (prev) O.done(); else O(null); return; }   // ticked off if it was showing
    O(r ? r[0] : null, r ? r[1] : '');
  }, 250);
})();
