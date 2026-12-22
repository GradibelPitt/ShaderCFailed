// Where THE KERNEL's death leads. A plain script, loaded in finalboss.html after save.js; js/finalboss.js calls SCF_ENDING.go()
// a few seconds after PROCESS TERMINATED. There is one ending, Dawn (ending.html, js/ending.js): the fight can only be reached with all three
// breaches open (the broken Hub checks that), so there is nothing to choose here. (A second, "Session 10" loop ending was dropped on the
// user's call, 2026-12-08; its file is in backup_endings_20261208/.)
// The screen goes white first (the fight's own death flash carries on into it), and the next page opens out of the white.
// Test: finalboss.html?rematch keeps the old "Press E to fight again" instead.
'use strict';
(function () {
  const Q = location.search;
  let going = false;
  window.SCF_ENDING = {
    off: /[?&]rematch\b/.test(Q),
    // THE KERNEL is beaten, kept the moment it falls (js/finalboss.js bossDie), not when its long death is over: close the page at any time from
    // here on and you never fight it again to see the ending (user 2026-12-22).
    // kernelDown lifts the red, broken world of after Earthfall (window.SCF_RUIN, js/save.js); scene: Continue plays the ending, again if you
    // quit before it is over (js/ending.js puts 'scene' back).
    won() { if (this.off) return; try { if (window.SCF_SAVE) { window.SCF_SAVE.set('kernelDown', true); window.SCF_SAVE.set('scene', 'ending'); } } catch (e) {} },
    go() {
      if (this.off || going) return !this.off; going = true;
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;transition:opacity 2.6s ease-in;z-index:2147482000;pointer-events:none';
      document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '1'; }));
      setTimeout(() => { if (window.scfGo) window.scfGo('ending.html', { bg: '#fff' }); else location.href = 'ending.html'; }, 2900);
      return true;
    },
  };
  // This page opened again (a reload, Back, a restored tab) while the ending is still owed: on to the ending, not into the fight. Coming here from
  // anywhere else to fight it again (Admin > Final boss) is left alone: every other place has put its own 'scene' in the save (user 2026-12-22)
  try { const SV = window.SCF_SAVE; if (!window.SCF_ENDING.off && SV && SV.get('scene') === 'ending' && SV.get('kernelDown')) location.replace('ending.html'); } catch (e) {}
})();
