// Which ending, once THE KERNEL is dead. A plain script, loaded in finalboss.html after save.js; js/finalboss.js calls SCF_ENDING.go()
// a few seconds after PROCESS TERMINATED.
//   all three breaches open (SCF_BREACH.count() === 3)  -> ending.html, Dawn (js/ending.js)
//   fewer                                              -> playroom.html#session10, the loop (js/session10.js): back in the playroom as if nothing happened
// The screen goes white first (the fight's own death flash carries on into it), and the next page opens out of the white.
// Test: finalboss.html?ending=dawn / ?ending=loop forces one; finalboss.html?rematch keeps the old "Press E to fight again" instead.
'use strict';
(function () {
  const Q = location.search;
  function count() {
    const B = window.SCF_BREACH;
    if (B && typeof B.count === 'function') return B.count();
    const S = window.SCF_SAVE; if (!S) return 0;
    return ['breachCinema', 'breachSat', 'breachHub'].filter((k) => !!S.get(k)).length;
  }
  function which() { const f = /[?&]ending=(dawn|loop)\b/.exec(Q); if (f) return f[1]; return count() >= 3 ? 'dawn' : 'loop'; }
  const URL = { dawn: 'ending.html', loop: 'playroom.html?noglitch#session10' };
  let going = false;
  window.SCF_ENDING = {
    count, which,
    off: /[?&]rematch\b/.test(Q),
    go() {
      if (this.off || going) return !this.off; going = true;
      const w = which(), url = URL[w];
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;transition:opacity 2.6s ease-in;z-index:2147482000;pointer-events:none';
      document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '1'; }));
      setTimeout(() => { if (window.scfGo) window.scfGo(url, { bg: '#fff' }); else location.href = url; }, 2900);
      return true;
    },
  };
})();
