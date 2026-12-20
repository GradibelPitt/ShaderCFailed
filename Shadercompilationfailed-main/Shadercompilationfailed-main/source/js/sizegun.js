// The size gun (伸缩枪): found at the end of the flooded passages behind the pool's round grate (js/playroom.js).
// Once you have it (SCF_SAVE gun), it goes with you everywhere: right click changes your size: big turns small, small turns big (left click does nothing on it).
// turnSmall() does nothing if you are already small, turnBig() nothing if you are already big (or there is no room to grow);
// both return whether they worked. It is one of the things you carry (js/equip.js): the clicks work only while it is the one in your hand
// (and only once the mouse is locked to the game, so the first click still just takes the mouse); in your hand, the clicks are the gun's alone.
// and this little card only shows then. The size itself is SCF_SAVE small, the same one the little stairs in the checkerboard rooms change.
// Each scene says whether a change is allowed right now and carries it out, through window.__sizeGunScene = { can(toSmall), apply(toSmall) }.
'use strict';
(function () {
  const S = () => window.SCF_SAVE;
  const has = () => !!(S() && (S().get('gun') || S().get('allItems')));   // found in the playroom, or from Admin (js/equip.js)
  const inHand = () => has() && (!window.Equip || window.Equip.sel() === 'gun');
  const isSmall = () => !!(S() && S().get('small'));
  // in the cinema (js/store.js) the gun has a size of its own there, apart from the saved one: that scene is asked first, wherever it is shown from
  const cine = () => { const c = window.__storeSize; return c && c.local && c.local() ? c : null; };
  const curSmall = () => { const c = cine(); return c ? !!c.small() : isSmall(); };
  let ac = null;
  function beep(ok, toSmall) {
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); }
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(ac.destination);
      if (ok) { o.type = 'triangle'; o.frequency.setValueAtTime(toSmall ? 900 : 220, t); o.frequency.exponentialRampToValueAtTime(toSmall ? 1800 : 110, t + 0.35); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.start(t); o.stop(t + 0.5); }
      else { o.type = 'square'; o.frequency.value = 95; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.start(t); o.stop(t + 0.25); }
    } catch (e) { /* sound is optional */ }
  }
  // the little picture of it in the corner, and what the keys do
  let hud = null;
  function build() {
    if (hud || !document.body) return;
    const st = document.createElement('style');
    // a quiet line over the carried-things bar (js/equip.js), lower right, in the final boss fight's look (js/hudtheme.js)
    st.textContent = "#sizegun{position:fixed;right:28px;bottom:128px;z-index:8;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;user-select:none;font:400 12px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:.1em;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9);transition:transform .12s}"
      + "#sizegun[hidden]{display:none}#sizegun svg{display:none}#sizegun .rows{display:flex;flex-direction:column;align-items:flex-end;gap:6px}"
      + "#sizegun kbd{display:inline-block;min-width:12px;margin:0 6px 0 0;padding:3px 5px;text-align:center;border:1px solid rgba(255,230,220,.45);background:rgba(10,8,10,.45);color:#fff;font:600 10px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:0}"
      + "#sizegun .off{opacity:.38}#sizegun.zap{animation:sg_zp .45s ease-out}@keyframes sg_zp{0%{color:#7fffd4}100%{color:#e8dcd8}}"
      + "#sizegun.zap svg .ring{animation:sg_zap .45s ease-out}@keyframes sg_zap{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(2.4)}}"
      + "#sizegun.no{animation:sg_no .3s}@keyframes sg_no{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}"
      + "#sizeflash{position:fixed;inset:0;pointer-events:none;z-index:7;opacity:0;transition:opacity .35s;background:radial-gradient(circle at 50% 55%,rgba(120,255,220,.0) 30%,rgba(120,255,220,.45) 100%)}";
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'sizegun'; hud.hidden = true;
    hud.innerHTML = '<svg width="58" height="40" viewBox="0 0 58 40" aria-hidden="true">'
      + '<path d="M14 22 L10 37 L19 37 L23 24 Z" fill="#e0692a" stroke="#8a3a12" stroke-width="1.5"/>'
      + '<rect x="6" y="10" width="34" height="14" rx="6" fill="#4fc3b0" stroke="#1f6e63" stroke-width="1.5"/>'
      + '<rect x="12" y="13" width="14" height="4" rx="2" fill="#fff8dc" opacity=".8"/>'
      + '<path d="M40 11 L50 7 L50 27 L40 23 Z" fill="#d993c2" stroke="#7d3f68" stroke-width="1.5"/>'
      + '<circle class="ring" cx="52" cy="17" r="5" fill="none" stroke="#7fffd4" stroke-width="2" style="transform-origin:52px 17px;opacity:0"/>'
      + '<circle cx="51" cy="17" r="2.6" fill="#7fffd4"/></svg>'
      + '<div class="rows"><span class="t"><kbd>RMB</kbd><b class="w" style="font-weight:400">Smaller</b></span></div>';
    document.body.appendChild(hud);
    const fl = document.createElement('div'); fl.id = 'sizeflash'; document.body.appendChild(fl);
  }
  function refresh() {
    build(); if (window.Equip && !refresh.inner) { refresh.inner = true; try { window.Equip.refresh(); } catch (e) {} refresh.inner = false; } if (!hud) return;
    hud.hidden = !inHand();
    hud.querySelector('.w').textContent = curSmall() ? 'Bigger' : 'Smaller';
  }
  function kick(cls) { if (!hud) return; hud.classList.remove(cls); void hud.offsetWidth; hud.classList.add(cls); }
  function change(toSmall) {
    if (!inHand()) return false;
    const c = cine(), sc = c || window.__sizeGunScene;
    if (curSmall() === toSmall || !sc || !sc.can(toSmall)) { beep(false); kick('no'); return false; }
    sc.apply(toSmall); if (!c) S().set('small', toSmall); beep(true, toSmall); kick('zap');
    const fl = document.getElementById('sizeflash'); if (fl) { fl.style.opacity = '1'; setTimeout(() => { fl.style.opacity = '0'; }, 160); }
    refresh(); return true;
  }
  const turnSmall = () => change(true);   // already small: false
  const turnBig = () => change(false);    // already big: false
  const toggle = () => change(!curSmall()); // big becomes small, small becomes big
  window.SizeGun = { turnSmall, turnBig, toggle, refresh, has, isSmall };
  // in your hand: right click flips your size; left click is swallowed and does nothing. Caught on the way down (capture), before any scene's own click (throwing, picking).
  addEventListener('mousedown', (e) => {
    if (!inHand() || !document.pointerLockElement || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.button === 2) toggle();
  }, true);
  addEventListener('contextmenu', (e) => { if (inHand()) e.preventDefault(); }, true);
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', refresh); else refresh();
})();
