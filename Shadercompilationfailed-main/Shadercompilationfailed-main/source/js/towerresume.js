// Back where you left off, in the Black Tower (blacktower.html: key 'tower') and on its roof (towertop.html: key 'towertop'). js/resume.js
// does the noting and the tickets; this file says where you are and checks the note on the way back in. A plain script, loaded after
// js/resume.js and before the page's module: it only reads the handles the pages already put out (window.__tower, __deep, __top).
// The tower: on the walkway, the bridges or a platform, you come back where you stood (the turn you were on, your facing). In the pod you
// are nowhere yet (no note); dead, you are by your pod. Going down in the lift counts as having arrived in The Deep. Nothing of the fight
// below is kept but which bulkheads are down: coming back, those stay down, and you are put behind the last one (or where the car sets
// down), unless you were standing somewhere quiet (no wave on, no bulkhead awake). From the Shepherd's chamber on, you come back behind
// the third bulkhead with the gate opening, and the Shepherd comes down again when you walk in.
// The roof: on the roof or the deck at the far end, where you stood. Still coming up in the freight lift: on the roof by the shaft.
// In the cable car: back at the station you were nearer to (the car never leaves with you in it).
'use strict';
(function () {
  const R = window.SCF_RESUME, SAVE = window.SCF_SAVE;
  const page = location.pathname.split('/').pop() || '';
  const KEY = page === 'blacktower.html' ? 'tower' : page === 'towertop.html' ? 'towertop' : null;
  if (!KEY) return;
  if (SAVE) SAVE.set('scene', KEY);   // (Continue opens this page)
  if (!R) return;
  const num = (v) => typeof v === 'number' && isFinite(v);
  const got = R.take([KEY]), rec = got && got.rec;
  const ok = !!(rec && num(rec.x) && num(rec.y) && num(rec.z));
  // coming back into the tower: not into the pod (its opening is for the story's arrival only); before the page's module reads the hash
  if (KEY === 'tower' && ok && !/nointro/.test(location.hash)) { try { history.replaceState(history.state, '', location.pathname + location.search + '#nointro'); } catch (e) { /* (then the pod, as before) */ } }
  function when(test, fn) {   // once the page's module has put its handles out
    let n = 0; const id = setInterval(() => { let r = false; try { r = test(); } catch (e) { r = false; } if (r) { clearInterval(id); fn(); } else if (++n > 600) clearInterval(id); }, 100);
  }

  /* ---------------- the tower and The Deep ---------------- */
  if (KEY === 'tower') when(() => window.__tower && window.__deep && window.__deep.BULKS, () => {
    const T = window.__tower, DP = window.__deep, P = T.P, D = DP.D, BULKS = DP.BULKS, C = T.COMBAT;
    const START = { x: P.pos.x, y: P.pos.y, z: P.pos.z, th: P.th, yaw: P.yaw, pitch: P.pitch };   // (by the pod: where the page puts you)
    const TAU = Math.PI * 2;
    const hallAt = (bo) => (bo > 0 ? BULKS[bo - 1].z - 3 : -2);   // behind the last bulkhead down, or just out of the car
    const hallMin = (bo) => (bo < BULKS.length ? BULKS[bo].z + 1.5 : -190);   // (this side of the next bulkhead still up, or of the gate)
    R.provide(() => {
      const ph = D.phase;
      if (ph === 'tower') {
        if (T.INTRO.on) return null;   // (still in the pod)
        if (C.state.dead >= 0) return { key: 'tower', deep: 0, x: START.x, y: START.y, z: START.z, yaw: START.yaw, pitch: START.pitch, th: START.th, k: 0 };
        const r = { key: 'tower', deep: 0, x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, th: P.th, k: P.k };
        if (!T.canStand(P.pos.x, P.pos.z) || (P.pos.x < 5.1 && Math.abs(P.pos.z) < 0.45 && Math.hypot(P.pos.x, P.pos.z) < 5.1)) { r.x = 5.6; r.z = 0; r.y = P.k * 13; r.th = P.k * TAU; r.yaw = Math.PI / 2; r.pitch = 0; }   // (in the lift's car: the platform before its doors)
        return r;
      }
      if (ph === 'ride' || ph === 'arrive') return { key: 'tower', deep: 1, bo: 0, x: 0, y: 0, z: hallAt(0), yaw: 0, pitch: 0 };   // (the lift's far stop)
      if (ph === 'hall') {
        const bo = BULKS.filter((b) => b.st === 'open').length;
        const busy = D.waves.some((w) => w.st === 'on') || BULKS.some((b) => b.st !== 'open' && b.st !== 'idle');
        if (!busy && P.pos.z <= 1 && P.pos.z >= hallMin(bo) && P.ground !== false) return { key: 'tower', deep: 1, bo, x: P.pos.x, y: 0, z: P.pos.z, yaw: P.yaw, pitch: P.pitch };
        return { key: 'tower', deep: 1, bo, x: 0, y: 0, z: hallAt(bo), yaw: 0, pitch: 0 };
      }
      if (ph === 'boss' || ph === 'after' || ph === 'end') return { key: 'tower', deep: 1, bo: BULKS.length, x: 0, y: 0, z: hallAt(BULKS.length), yaw: 0, pitch: 0 };
      return null;
    });
    if (!ok) return;
    const yaw = num(rec.yaw) ? rec.yaw : 0, pitch = num(rec.pitch) ? Math.max(-1.5, Math.min(1.5, rec.pitch)) : 0;
    if (!rec.deep) {
      if (/[?&]deep\b/.test(location.search) || D.phase !== 'tower') return;   // (the page was asked for The Deep)
      const th = num(rec.th) ? rec.th : START.th, k = num(rec.k) ? Math.round(rec.k) : 0;
      if (!T.canStand(rec.x, rec.z)) return;   // (not a floor: the usual start)
      P.th = th; P.k = k; P.pos.set(rec.x, rec.y, rec.z); P.yaw = yaw; P.pitch = pitch; P.vel.set(0, 0, 0); P.ground = false;   // (it settles onto the floor)
      return;
    }
    // into The Deep: the car's arrival run through at once, then the bulkheads that were down put down again
    const bo = Math.max(0, Math.min(BULKS.length, num(rec.bo) ? Math.round(rec.bo) : 0));
    let z = num(rec.z) ? rec.z : hallAt(bo), x = num(rec.x) ? Math.max(-9, Math.min(9, rec.x)) : 0, yw = yaw, pt = pitch;
    if (z > 1 || z < hallMin(bo)) { z = hallAt(bo); x = 0; yw = 0; pt = 0; }   // (never past a bulkhead still up)
    if (D.phase === 'tower') DP.toDeep();
    if (D.phase === 'arrive') { D.landed = true; D.t = Math.max(D.t, 14.3); }
    when(() => D.phase === 'hall', () => {
      for (let i = 0; i < bo; i++) { const b = BULKS[i]; b.st = 'open'; b.g.visible = false; for (const c of b.cores) c.dead = true; for (const f of b.turrets) { f.alive = false; if (f.g) f.g.visible = false; } }
      const zw = Math.min(z, hallAt(bo));
      for (const w of D.waves) if (w.st === 'wait' && (w.at > zw || bo === BULKS.length)) w.st = 'done';   // (the waves you had already walked past)
      P.pos.set(x, 0, z); P.yaw = yw; P.pitch = pt; P.vel.set(0, 0, 0); P.ground = true;
    });
  });

  /* ---------------- the roof, the cable car, the Spire's deck ---------------- */
  if (KEY === 'towertop') when(() => window.__top && window.__top.jump, () => {
    const TP = window.__top, S = TP.S, P = TP.P;
    const CAR_AZ = -46.5, CAR_BZ = -1416, DECK_Y = 30, DOOR_Z = -1429;
    const ROOF = { key: 'towertop', where: 'roof', x: 0, y: 0, z: 9, yaw: 0, pitch: 0 };                 // (out of the freight lift)
    const STATION = { key: 'towertop', where: 'roof', x: 0, y: 0, z: CAR_AZ + 3.2, yaw: 0, pitch: 0 };   // (on the station's deck, the car ahead)
    const DECK = { key: 'towertop', where: 'deck', x: 0, y: DECK_Y, z: CAR_BZ - 3, yaw: 0, pitch: 0 };    // (out of the car at the far end)
    R.provide(() => {
      const ph = S.phase;
      if (ph === 'lift') return Object.assign({}, ROOF);
      if (ph === 'ride') return Object.assign({}, (S.rideS || 0) < 0.5 ? STATION : DECK);
      if (ph === 'roof') {
        const r = { key: 'towertop', where: 'roof', x: P.pos.x, y: 0, z: P.pos.z, yaw: P.yaw, pitch: P.pitch };
        if (Math.abs(r.x) < 0.9 && r.z < CAR_AZ + 1.6) { r.x = 0; r.z = STATION.z; }   // (in the car: it would go; the deck before it)
        return r;
      }
      if (ph === 'deck') return { key: 'towertop', where: 'deck', x: P.pos.x, y: DECK_Y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch };
      return null;
    });
    if (!ok) return;
    const where = rec.where === 'deck' ? 'deck' : 'roof';
    let x = rec.x, z = rec.z;
    if (where === 'roof') {
      const onRoof = Math.hypot(x, z) <= 38.9, onStation = z < -38.6 && Math.abs(x) < 2.4 && z >= CAR_AZ - 1.3;
      if (!onRoof && !onStation) { x = ROOF.x; z = ROOF.z; }
      if (Math.abs(x) < 0.9 && z < CAR_AZ + 1.6) { x = 0; z = STATION.z; }
    } else if (!(Math.abs(x) <= 5.6 && z >= DOOR_Z + 0.95 && z <= CAR_BZ - 1.4)) { x = DECK.x; z = DECK.z; }   // (on the deck, out of the car)
    TP.jump(where === 'deck' ? 'door' : 'roof');
    P.pos.set(x, where === 'deck' ? DECK_Y : 0, z); P.vel.set(0, 0, 0);
    P.yaw = num(rec.yaw) ? rec.yaw : 0; P.pitch = num(rec.pitch) ? Math.max(-1.5, Math.min(1.5, rec.pitch)) : 0;
  });
})();
