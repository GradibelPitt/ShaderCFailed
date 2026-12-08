/* Black Tower objectives: reads the tower's own state (window.__tower / __deep) a few times a second
   and puts the next step in the objective box (js/objective.js). Changes nothing in the level. */
(function () {
  'use strict';
  if (!window.SCF_OBJ) return;
  const O = window.SCF_OBJ;
  function pick() {
    const T = window.__tower; if (!T) return [null];
    const I = T.INTRO, C = T.COMBAT, Dp = window.__deep;
    if (I && I.on) return [null];                                   // still in the pod
    if (!C || !Dp) return ['Go to the elevator'];
    const S = C.state, D = Dp.D, L = Dp.L;
    if (S.dead >= 0 || C.cine) return ['hold'];
    switch (D.phase) {
      case 'tower': {
        if (S.lift) {
          const live = C.drones.filter((d) => d.dead < 0).length;
          if (!S.lift.spawned) return ['Hold your ground'];
          return ['Destroy the drones', live === 1 ? '1 left' : live + ' left'];
        }
        if (L.st === 'coming' || L.st === 'opening') return ['Wait for the elevator'];
        if (L.st === 'open') return ['Get in the elevator'];
        return ['Go to the elevator', 'Press E at the call button'];
      }
      case 'ride': case 'arrive': case 'end': return [null];
      case 'hall': {
        const B = Dp.BULKS || [], down = B.filter((b) => b.st === 'open' || b.st === 'down').length;
        if (down < B.length) return ['Break through the bulkheads', down + ' / ' + B.length + ' down'];
        const left = D.waves.filter((w) => w.st !== 'done').length;
        if (left > 0) return ['Clear the hall'];
        return [Dp.GATE && Dp.GATE.open > 0.3 ? 'Go through the gate' : 'Wait for the gate'];
      }
      case 'arena': case 'boss': return ['Bring down the Shepherd'];
      case 'after': return ['Go through the open door'];
      default: return [null];                                        // the levels have their own goal line
    }
  }
  let last = '';
  setInterval(() => {
    let r; try { r = pick(); } catch (e) { r = [null]; }
    if (r[0] === 'hold') { O.hold(true); return; }
    O.hold(!!(window.__deep && window.__deep.D && window.__deep.D.fade > 0.5));
    const k = r[0] + '|' + (r[1] || ''); if (k === last) return; last = k;
    O(r[0], r[1]);
  }, 200);
})();
