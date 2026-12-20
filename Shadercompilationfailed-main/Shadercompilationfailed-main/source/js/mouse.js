// Mouse look, made the same on every computer. Loaded first on every game page, before any scene adds its own listeners.
// Two things browsers get wrong with a locked pointer, worst on wide, high-resolution or scaled (125%, 150%) screens and on fast mice:
//  1. Acceleration: unless asked otherwise, the browser passes on the operating system's pointer acceleration, so how far the view turns
//     depends on how fast you move and on that computer's settings. Every pointer lock here asks for raw movement (unadjustedMovement),
//     falling back to the plain lock where the browser does not offer it (Firefox, Safari).
//  2. Jumps: now and then (most often right after the lock is taken, or when the pointer would have crossed the edge of a wide screen)
//     the browser reports one huge movement that never happened, and the view snaps round. Those are thrown away here, before any scene sees them.
'use strict';
(function () {
  // 1. raw movement, for every scene's requestPointerLock()
  // 0. one lock per page. Several scenes share a page, each with its own canvas (level 1, the inverted pool, the bounce house, the store...),
  //    and each takes the pointer for its own canvas when it gets the screen. Taking it again for another element makes the browser show its
  //    "Press Esc to show your cursor" notice again, every time, and drops a frame or two while it does. So while the pointer is already
  //    locked on this page it stays with the element that has it, and the scene that asked is simply told it has it: document.pointerLockElement
  //    answers with the element that asked last, and a pointerlockchange goes round as if it had moved. Mouse movement comes to window either way.
  const proto = Element.prototype, plain = proto.requestPointerLock;
  const shown = (el) => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const pleDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement');
  let virt = null;   // the element the game thinks has the pointer, when that is not the one that really has it
  if (plain && pleDesc && pleDesc.get) {
    const real = () => pleDesc.get.call(document);
    try {
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, enumerable: true,
        get() { const r = real(); if (!r) { virt = null; return null; } return virt && virt.isConnected ? virt : r; } });
    } catch (e) { /* this browser will not have it: every scene simply takes the lock itself, as before */ }
    document.addEventListener('pointerlockchange', (e) => { if (e.isTrusted) virt = null; }, true);   // a real change (taken, or let go): no stand-in
    Object.defineProperty(proto, '__scfHandOver', { configurable: true, value: function () {
      const r = real(); if (!r || !this.isConnected) return false;
      if (!shown(this) && shown(document.pointerLockElement)) return true;   // a scene that is off screen asking (its canvas hidden): the one on screen keeps it
      const was = virt || r, now = this === r ? null : this;
      if ((now || r) !== was) { virt = now; document.dispatchEvent(new Event('pointerlockchange')); }
      return true;
    } });
  }
  // 3. after a change of scene on the same page the pointer can stay with the canvas that just went off screen (the scene before, or one
  //    that took it after an Esc): every mouse event then goes to that hidden canvas, the scene now on screen never hears that it has the
  //    pointer, and the view will not turn, nor does clicking help (the click goes to the hidden canvas too). So when the element holding it
  //    is no longer shown, the pointer is handed to the canvas on screen (the first canvas under the middle of the screen), and a click
  //    that lands on the hidden one is passed on to that canvas.
  if (pleDesc && pleDesc.get && Element.prototype.__scfHandOver) {
    const real = () => pleDesc.get.call(document);
    const follow = () => {
      const cur = document.pointerLockElement; if (!cur || shown(cur)) return;
      let to = null; try { to = document.elementsFromPoint(innerWidth / 2, innerHeight / 2).find((el) => el.tagName === 'CANVAS' && el !== cur && shown(el)); } catch (e) {}
      if (to) to.__scfHandOver();
    };
    addEventListener('mousemove', follow, true);
    for (const t of ['mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu']) addEventListener(t, (e) => {
      if (!e.isTrusted) return;
      const r = real(); if (!r || e.target !== r || shown(r)) return;
      follow();
      const cur = document.pointerLockElement; if (!cur || cur === r || !shown(cur)) return;
      e.stopImmediatePropagation();
      if (!cur.dispatchEvent(new MouseEvent(t, e))) e.preventDefault();
    }, true);
  }
  if (plain) {
    let raw = true;   // becomes false once the browser has said it cannot
    proto.requestPointerLock = function (opts) {
      const el = this;
      if (el.__scfHandOver && el.__scfHandOver()) return Promise.resolve();   // already locked on this page: hand it over, no new lock
      if (opts !== undefined || !raw) return plain.call(el, opts);
      let p;
      try { p = plain.call(el, { unadjustedMovement: true }); } catch (e) { raw = false; return plain.call(el); }
      if (p && typeof p.catch === 'function') return p.catch((err) => { if (err && err.name === 'NotSupportedError') { raw = false; return plain.call(el); } throw err; });
      return p;
    };
  }
  // 2. the jumps
  let skip = 0, avg = 0, dropped = false;
  document.addEventListener('pointerlockchange', () => { skip = 3; avg = 0; dropped = false; });   // the first few movements after taking the lock are the usual culprits
  addEventListener('mousemove', (e) => {
    if (!document.pointerLockElement) return;
    const m = Math.hypot(e.movementX || 0, e.movementY || 0);
    if (skip > 0) { skip--; if (m > 50) { e.stopImmediatePropagation(); return; } }
    // one event far bigger than a hand moves between two events, and far bigger than it has just been moving: not real.
    // A real fast flick goes on for several events: the second big one in a row is let through (and so is everything after it).
    if (m > 160 && m > avg * 6 + 60 && !dropped) { dropped = true; avg = avg * 0.5 + m * 0.5; e.stopImmediatePropagation(); return; }
    dropped = false; avg = avg * 0.8 + m * 0.2;
  }, true);
})();
