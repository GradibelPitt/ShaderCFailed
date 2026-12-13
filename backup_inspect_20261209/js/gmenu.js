// The G book: press G at any time, in any scene, for a little instruction book.
// Its pages come from the scene (SCF_G.setPages(fn): fn() returns the pages for right now); every scene also gets a page of controls.
// Stuck on beside the book, in the places that have one, a Progress note (js/progress.js): how much of the place you are in you have found.
// Top left of the book: back to the main menu (index.html; click twice). Top middle: Level select, straight to the level-select hall (hub.html),
// always shown but locked until this save has been there once (SCF_SAVE hubSeen). Top right: settings (mouse sensitivity, volume), kept for all saves,
// and under them Admin settings, which act on the save being played only: Unlock all levels (SCF_SAVE allLevels), and Unlock all items:
// every thing there is to carry put in your hands (SCF_SAVE allItems; adminItems: the ones it gave, taken back again when it is turned off),
// Unlimited health (infHP), Noclip / Free fly (noclip), and Jump to: Hospital, Black Tower (blacktower.html#nointro, no opening),
// Tower top (towertop.html#roof, the lift already up), Spire and Final boss.
// Admin settings open in a panel of their own, bigger than the book (#gmAdmin; root class 'adm' while it is up).
// While the book is open the game gets no keys and no clicks, and the pointer is let go so the buttons can be clicked.
// Also here: the settings themselves (window.SCF_SETTINGS), and the volume, applied to every sound the page makes by putting a gain
// between each audio context and its speakers (so every scene's own sound code works unchanged). Load this right after js/save.js.
'use strict';
(function () {
  /* ---------- settings ---------- */
  const SKEY = 'scf.settings', SDEF = { sens: 1, vol: 1 };
  let st = Object.assign({}, SDEF); try { Object.assign(st, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { /* defaults */ }
  const vols = [];
  window.SCF_SETTINGS = {
    get: (k) => st[k],
    set(k, v) { st[k] = v; try { localStorage.setItem(SKEY, JSON.stringify(st)); } catch (e) {} if (k === 'vol') for (const g of vols) g.gain.value = v; },
  };
  const Base = window.AudioContext || window.webkitAudioContext;
  if (Base) {
    const realDest = Object.getOwnPropertyDescriptor(window.BaseAudioContext ? BaseAudioContext.prototype : Base.prototype, 'destination');
    if (realDest && realDest.get) {
      class VolumeContext extends Base {
        constructor(...a) {
          super(...a); const out = realDest.get.call(this), g = this.createGain(); g.gain.value = st.vol; g.connect(out); vols.push(g);
          Object.defineProperty(this, 'destination', { get: () => g, configurable: true });
        }
      }
      window.AudioContext = VolumeContext; if (window.webkitAudioContext) window.webkitAudioContext = VolumeContext;
    }
  }

  // the G key, wherever it is shown: in the handwriting it reads as a 6, so it gets a plain printed face of its own
  { const s = document.createElement('style'); s.textContent = "kbd.gk{font-family:Verdana,Tahoma,'Segoe UI',Arial,sans-serif!important;font-weight:bold!important;font-style:normal!important;font-size:.82em!important;letter-spacing:0}"; (document.head || document.documentElement).appendChild(s); }
  /* ---------- the book ---------- */
  let pagesFn = () => [], pages = [], page = 0, open = false, view = 'pages', leaveArmed = 0;
  const hasGun = () => !!(window.SCF_SAVE && SCF_SAVE.get('gun'));
  function controlsPage() {
    const li = (k, t) => '<li><kbd>' + k + '</kbd> ' + t + '</li>';
    return { t: 'Controls', html: '<ul class="keys">' + li('W A S D', 'walk') + li('Shift', 'run') + li('Space', 'jump') + li('C', 'crouch')
      + li('E', 'pick up, use') + li('Mouse', 'look (click the picture first)') + (hasGun() ? li('Left click', 'size gun in hand: smaller') + li('Right click', 'size gun in hand: bigger') : '') + li('Wheel', 'switch what is in your hand')
      + '<li><kbd class="gk">G</kbd> this book, any time</li></ul>' };
  }
  const CSS = `#gmenu{position:fixed;inset:0;z-index:30;display:flex;flex-wrap:wrap;gap:26px;align-items:center;justify-content:center;align-content:center;background:rgba(0,0,0,.35)}
#gmenu[hidden]{display:none}
#gmenu .book{position:relative;width:min(480px,86vw);max-height:92vh;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#e0b84a transparent;box-sizing:border-box;transform:rotate(-2deg);padding:52px 30px 20px;border-radius:10px;
  background:#fff8dc;color:#35424a;font:21px/1.35 'Gochi Hand','Comic Sans MS','Segoe Print',cursive;box-shadow:0 18px 60px rgba(0,0,0,.55),inset 0 0 0 6px #ffd84a;text-wrap:pretty}
#gmenu .top{position:absolute;left:18px;right:18px;top:14px;display:flex;justify-content:space-between;gap:10px}
#gmenu .top button{font:inherit;font-size:18px;line-height:1.1;padding:4px 12px 5px;border:0;border-radius:9px;cursor:pointer;background:#ffe9a8;color:#5a4318;box-shadow:0 3px 0 #d8b24a}
#gmenu .top button:hover{background:#ffdf86}#gmenu .top button.locked{background:#e6e0cc;color:#9a9480;box-shadow:0 3px 0 #c4bca4;cursor:not-allowed}
#gmenu .top button.no{animation:gm_no .3s}@keyframes gm_no{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}#gmenu .top button.armed{background:#e0692a;color:#fff;box-shadow:0 3px 0 #9b3a12}
#gmenu h1{margin:0 0 4px;font-size:34px;line-height:1;font-weight:400;color:#e0692a;text-align:center}
#gmenu .pg p{margin:6px 0 0;text-align:center}
#gmenu .photo{position:relative;width:min(300px,64vw);margin:6px auto 14px;padding:10px 10px 34px;background:#fff;box-shadow:0 6px 16px rgba(0,0,0,.28),0 1px 3px rgba(0,0,0,.2);transform:rotate(var(--r,-3deg))}
#gmenu .photo img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:#222}
#gmenu .photo figcaption{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:19px;color:#5b6269}
#gmenu .photo .tape{position:absolute;top:-13px;left:50%;width:96px;height:28px;transform:translateX(-50%) rotate(-4deg);background:rgba(255,234,150,.72);box-shadow:0 1px 2px rgba(0,0,0,.18);z-index:1}
#gmenu ul.keys{list-style:none;margin:10px 0 0;padding:0}#gmenu ul.keys li{margin:7px 0;display:flex;align-items:center;gap:10px}
#gmenu kbd{font:inherit;padding:0 8px;border-radius:7px;background:#74e3a0;color:#17402b;box-shadow:0 3px 0 #3fae72;white-space:nowrap}
#gmenu .turn{display:flex;align-items:center;justify-content:center;gap:16px;margin:14px 0 0}
#gmenu .arr{cursor:pointer;color:#e0692a;font-size:22px;line-height:1;user-select:none}
#gmenu .dots{display:flex;gap:8px}#gmenu .dots i{display:block;width:11px;height:11px;border-radius:50%;background:#e2d7b3}#gmenu .dots i.on{background:#e0692a}
#gmenu .close{margin:14px 0 0;text-align:right;font-size:17px;color:#7a8a8f}
#gmenu .set label{display:block;margin:14px 0 2px}#gmenu .set input[type=range]{width:100%;accent-color:#e0692a}
#gmenu .set .v{float:right;color:#e0692a}
#gmenu .adm{display:block;margin:20px 0 0;padding:6px 12px;font:inherit;font-size:19px;border:2px dashed #c9b98a;border-radius:9px;background:none;color:#35424a;cursor:pointer}
#gmenu .adm:hover{border-color:#e0692a;color:#e0692a}
#gmenu .tog{display:flex;align-items:center;gap:12px;margin:16px 0 2px;cursor:pointer}
#gmenu .tog input{width:22px;height:22px;accent-color:#e0692a;cursor:pointer;flex:none}
#gmenu .note{margin:2px 0 0 34px;font-size:16px;color:#7a8a8f}
#gmenu.adm .book,#gmenu.adm #gmProg{display:none!important}#gmenu:not(.adm) #gmAdmin{display:none}
#gmAdmin{position:relative;width:min(1040px,94vw);max-height:92vh;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#e0b84a transparent;box-sizing:border-box;padding:22px 30px 18px;border-radius:12px;
  background:#fff8dc;color:#35424a;font:20px/1.3 'Gochi Hand','Comic Sans MS','Segoe Print',cursive;box-shadow:0 18px 60px rgba(0,0,0,.6),inset 0 0 0 6px #ffd84a}
#gmAdmin .ahead{display:flex;align-items:center;gap:16px;margin:0 0 6px}
#gmAdmin .ahead h1{flex:1;margin:0;text-align:center}
#gmAdmin .ahead button,#gmAdmin .ahead .sp{min-width:170px}
#gmAdmin .ahead button{font:inherit;font-size:18px;padding:4px 12px 5px;border:0;border-radius:9px;cursor:pointer;background:#ffe9a8;color:#5a4318;box-shadow:0 3px 0 #d8b24a;text-align:left}
#gmAdmin .ahead button:hover{background:#ffdf86}
#gmAdmin .sub{margin:0 0 10px;text-align:center;font-size:16px;color:#7a8a8f}
#gmAdmin h2{margin:16px 0 8px;font-size:22px;font-weight:400;color:#b8572a;border-bottom:2px dashed #e6d6a6;padding-bottom:2px}
#gmAdmin .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}
#gmAdmin .card{display:block;margin:0;padding:12px 14px;border-radius:10px;background:#fffdf0;box-shadow:0 2px 0 #e6d6a6,inset 0 0 0 2px #f0e3b8;cursor:pointer;text-align:left;font:inherit;color:inherit;border:0}
#gmAdmin .card:hover{box-shadow:0 2px 0 #e0692a,inset 0 0 0 2px #e0692a}
#gmAdmin .card .t{display:flex;align-items:center;gap:10px;font-size:21px}
#gmAdmin .card input{width:22px;height:22px;accent-color:#e0692a;cursor:pointer;flex:none;margin:0}
#gmAdmin .card .d{display:block;margin:4px 0 0;font-size:15.5px;line-height:1.3;color:#7a8a8f}
#gmAdmin .card.go .t::after{content:'\\203A';margin-left:auto;color:#e0692a;font-size:26px;line-height:1}
#gmAdmin .card.go{background:#fff3df}
#gmAdmin .seg{display:flex;gap:6px;margin:8px 0 0}#gmAdmin .seg button{font:inherit;font-size:18px;padding:2px 10px 3px;border:0;border-radius:8px;cursor:pointer;background:#f3e6bf;color:#5a4318;box-shadow:0 2px 0 #d8c48a}#gmAdmin .seg button.on{background:#e0692a;color:#fff;box-shadow:0 2px 0 #9b3a12}
#gmAdmin .close{margin:16px 0 0;text-align:right;font-size:17px;color:#7a8a8f}`;
  let root = null;
  function build() {
    if (root) return;
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    // the book's handwriting (Gochi Hand), fetched here too for pages that do not already load it (bounce.html)
    if (![...document.querySelectorAll('link[href*="fonts.googleapis.com"]')].some((l) => l.href.includes('Gochi'))) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Gochi+Hand&display=swap'; document.head.appendChild(l);
    }
    root = document.createElement('div'); root.id = 'gmenu'; root.hidden = true;
    root.innerHTML = '<div class="book" role="dialog" aria-label="Instruction book"><div class="top"><button id="gmMain">&larr; Main menu</button><button id="gmHub"></button><button id="gmSet">Settings &#9881;</button></div><div id="gmBody"></div></div><div id="gmAdmin" role="dialog" aria-label="Admin settings"></div><aside id="gmProg" hidden></aside>';
    document.body.appendChild(root);
    root.addEventListener('mousedown', (e) => { e.stopPropagation(); if (e.target === root) setOpen(false); });
    root.addEventListener('click', (e) => e.stopPropagation());
    root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });   // the wheel scrolls the book when it does not fit, and does not switch what is in your hand
    root.querySelector('#gmMain').onclick = () => {
      const b = root.querySelector('#gmMain');
      if (performance.now() - leaveArmed < 3000) { (window.scfGo?scfGo('index.html'):(location.href='index.html')); return; }
      leaveArmed = performance.now(); b.classList.add('armed'); b.textContent = 'Click again to leave';
      setTimeout(() => { if (performance.now() - leaveArmed >= 2900) { b.classList.remove('armed'); b.innerHTML = '&larr; Main menu'; } }, 3000);
    };
    root.querySelector('#gmSet').onclick = () => { view = view === 'admin' ? 'settings' : view === 'settings' ? 'pages' : 'settings'; render(); };
    root.querySelector('#gmHub').onclick = () => {
      const b = root.querySelector('#gmHub');
      if (!hubSeen()) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; }
      if (typeof G !== 'undefined' && G.mode === 'hub') { setOpen(false); return; }   // already there
      if (window.SCF_RESUME) SCF_RESUME.note();   // where you are, so coming back here from the hall puts you back (js/resume.js)
      (window.scfGo?scfGo('hub.html'):(location.href='hub.html'));
    };
  }
  const hubSeen = () => !!(window.SCF_SAVE && (SCF_SAVE.get('hubSeen') || SCF_SAVE.get('pcPower') || SCF_SAVE.get('allLevels')));
  function hubButton() {
    const b = root.querySelector('#gmHub'), ok = hubSeen();
    b.classList.toggle('locked', !ok); b.innerHTML = ok ? 'Level select' : '&#x1F512; Level select';
    b.title = ok ? 'Go straight to the level-select hall' : 'Locked: you have not found the level-select hall yet';
  }
  // Admin: every thing there is to carry, put in your hands; turned off, only what this gave is taken back (what you had found stays)
  function allItems(on) {
    const SV = window.SCF_SAVE, E = window.Equip; if (!SV || !E) return;
    if (on) {
      const gave = [];
      if (!SV.get('gun')) { SV.set('gun', true); gave.push('gun'); }   // the size gun is carried once the save says it has been found
      for (const id of ['socket', 'pump', 'rocket', 'grapple', 'watch']) if (E.add(id)) gave.push(id);
      E.list(); SV.set('adminItems', gave); SV.set('allItems', true);
    } else {
      const gave = Array.isArray(SV.get('adminItems')) ? SV.get('adminItems') : [];
      for (const id of gave) { if (id === 'gun') SV.set('gun', false); E.remove(id); }
      SV.set('adminItems', []); SV.set('allItems', false);
    }
    E.refresh(); if (window.SizeGun) try { window.SizeGun.refresh(); } catch (e) {}
  }
  function render() {
    const body = root.querySelector('#gmBody'); root.querySelector('#gmSet').innerHTML = view === 'admin' ? '&larr; Back to settings' : view === 'settings' ? '&larr; Back to the book' : 'Settings &#9881;';
    root.classList.toggle('adm', view === 'admin');
    if (view === 'admin') {   // its own, bigger panel (the book has no room for all of it); acts on the save being played, not on every save
      const SV = window.SCF_SAVE, g = (k) => !!(SV && SV.get(k)), P = root.querySelector('#gmAdmin');
      const BR = (id) => !!(window.SCF_BREACH && SCF_BREACH.has(id));
      const tog = (id, on, t, d) => '<label class="card"><span class="t"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> ' + t + '</span><span class="d">' + d + '</span></label>';
      const go = (id, t, d) => '<button class="card go" id="' + id + '"><span class="t">' + t + '</span><span class="d">' + d + '</span></button>';
      P.innerHTML = '<div class="ahead"><button id="gmABack">&larr; Back to settings</button><h1>Admin settings</h1><span class="sp"></span></div>'
        + '<p class="sub">Everything here acts on this save only.</p>'
        + '<h2>Unlocks</h2><div class="agrid">'
        + tog('gmAll', g('allLevels'), 'Unlock all levels', 'The level-select hall shows every place, and Level select opens.')
        + tog('gmItems', g('allItems'), 'Unlock all items', 'The size gun, the power strip, the air pump and the inflatable rocket, all in your hands (scroll to switch). Turned off, it takes back only what it gave.')
        + '</div><h2>Breaches</h2><div class="agrid">'
        + tog('gmBrC', BR('cinema'), 'Breach: Cinema', 'As if the projection booth was won. The hub computer uploads only with all three breaches open.')
        + tog('gmBrS', BR('sat'), 'Breach: Satellite', 'As if relay 0417 above the moon station was broken.')
        + tog('gmBrH', BR('hub'), 'Breach: Hub (STAIRS.EXE)', 'As if the top of STAIRS.EXE on the hub computer was reached.')
        + '</div><h2>Cheats</h2><div class="agrid">'
        + tog('gmHP', g('infHP'), 'Unlimited health', 'Nothing hurts you in a fight and you cannot die.')
        + tog('gmFly', g('noclip'), 'Noclip / Free fly', 'Through walls, no gravity. <kbd>W A S D</kbd> fly where you look, <kbd>Space</kbd> up, <kbd>C</kbd> down, <kbd>Shift</kbd> faster.')
        + '<div class="card"><span class="t">Damage</span><span class="seg" id="gmDmg">' + [1, 2, 5, 10, 100].map((m) => '<button data-m="' + m + '"' + ((+(SV && SV.get('dmgMul')) || 1) === m ? ' class="on"' : '') + '>&times;' + m + '</button>').join('') + '</span><span class="d">How hard your shots hit, in every fight.</span></div>'
        + tog('gmOne', g('oneHit'), 'One-hit kill', 'Anything you hit goes down at once. The final boss still takes you through each of its planes.')
        + '</div><h2>Jump to</h2><div class="agrid">'
        + go('gmHosp', 'Hospital', 'Straight to the hospital, past its opening.')
        + go('gmBT', 'Black Tower', 'Straight into the Black Tower, past the opening (you are already out of the pod).')
        + go('gmTT', 'Tower top', 'Straight onto the roof of the Black Tower, the lift already up: the city, and the cable car to the Spire.')
        + go('gmSP', 'Spire', 'Straight into the Spire control room (root login, the link chair, the broken hub).')
        + go('gmFB', 'Final boss', 'Straight to the final boss fight.')
        + '</div><p class="close"><kbd class="gk">G</kbd> close &middot; <kbd>Esc</kbd> close</p>';
      const used = () => { if (SV) SV.set('adminUsed', true); };   // (adminUsed stays: some achievements do not count after it)
      const goTo = (url) => { used(); (window.scfGo ? scfGo(url) : (location.href = url)); };
      P.querySelector('#gmABack').onclick = () => { view = 'settings'; render(); };
      P.querySelector('#gmAll').onchange = (e) => {
        if (SV) { SV.set('allLevels', !!e.target.checked); if (e.target.checked) used(); }
        hubButton(); if (typeof hubRows === 'function') hubRows();   // standing in the hall: the screen changes now
      };
      P.querySelector('#gmItems').onchange = (e) => allItems(!!e.target.checked);
      [['#gmBrC', 'cinema'], ['#gmBrS', 'sat'], ['#gmBrH', 'hub']].forEach(([sel, id]) => { P.querySelector(sel).onchange = (e) => { if (window.SCF_BREACH) { SCF_BREACH.set(id, !!e.target.checked); if (e.target.checked) used(); } }; });
      P.querySelector('#gmHP').onchange = (e) => { if (SV) { SV.set('infHP', !!e.target.checked); if (e.target.checked) used(); } };
      P.querySelectorAll('#gmDmg button').forEach((b) => { b.onclick = () => { if (SV) { SV.set('dmgMul', +b.dataset.m); if (+b.dataset.m !== 1) used(); } P.querySelectorAll('#gmDmg button').forEach((x) => x.classList.toggle('on', x === b)); }; });
      P.querySelector('#gmOne').onchange = (e) => { if (SV) { SV.set('oneHit', !!e.target.checked); if (e.target.checked) used(); } };
      P.querySelector('#gmFly').onchange = (e) => { if (SV) { SV.set('noclip', !!e.target.checked); if (e.target.checked) used(); } };
      P.querySelector('#gmHosp').onclick = () => goTo('hospital.html#nointro');
      P.querySelector('#gmBT').onclick = () => goTo('blacktower.html#nointro');   // #nointro: no pod, no lid to push (js/blacktower.js INTRO)
      P.querySelector('#gmTT').onclick = () => goTo('towertop.html#roof');   // #roof: on the roof, the lift already up (js/towertop.js; #ride = in the car, #door = on the Spire's deck)
      P.querySelector('#gmSP').onclick = () => goTo('spire.html');   // the Spire control room (js/spire.js); spire.html#hub = the broken hub
      P.querySelector('#gmFB').onclick = () => goTo('finalboss.html');
      return;
    }
    if (view === 'settings') {
      body.innerHTML = '<h1>Settings</h1><div class="set">'
        + '<label>Mouse sensitivity <span class="v" id="gmSv"></span></label><input type="range" id="gmS" min="0.2" max="3" step="0.05">'
        + '<label>Volume <span class="v" id="gmVv"></span></label><input type="range" id="gmV" min="0" max="1" step="0.01"></div>'
        + '<button class="adm" id="gmAdm">Admin settings &rsaquo;</button>'
        + '<p class="close">Kept for every save &middot; <kbd class="gk">G</kbd> close</p>';
      body.querySelector('#gmAdm').onclick = () => { view = 'admin'; render(); };
      const S = body.querySelector('#gmS'), V = body.querySelector('#gmV');
      const show = () => { body.querySelector('#gmSv').textContent = (+S.value).toFixed(2) + '×'; body.querySelector('#gmVv').textContent = Math.round(V.value * 100) + '%'; };
      S.value = st.sens; V.value = st.vol; show();
      S.oninput = () => { SCF_SETTINGS.set('sens', +S.value); show(); }; V.oninput = () => { SCF_SETTINGS.set('vol', +V.value); show(); };
      return;
    }
    const p = pages[page] || { t: '', html: '' };
    const inner = p.html != null ? '<h1>' + p.t + '</h1>' + p.html
      : '<figure class="photo" style="--r:' + [-4, 3, -2, 4, -3][page % 5] + 'deg"><i class="tape"></i><img src="' + p.img + '" alt="" draggable="false"><figcaption>' + p.cap + '</figcaption></figure><h1>' + p.t + '</h1><p>' + p.b + '</p>';
    body.innerHTML = '<section class="pg">' + inner + '</section>'
      + (pages.length > 1 ? '<nav class="turn"><span class="arr" id="gmL">&#9664;</span><span class="dots">' + pages.map((_, i) => '<i' + (i === page ? ' class="on"' : '') + '></i>').join('') + '</span><span class="arr" id="gmR">&#9654;</span></nav>' : '')
      + '<p class="close">' + (pages.length > 1 ? '<kbd>&larr;</kbd> <kbd>&rarr;</kbd> turn the page &middot; ' : '') + '<kbd class="gk">G</kbd> close</p>';
    const L = body.querySelector('#gmL'), R = body.querySelector('#gmR');
    if (L) L.onclick = () => turn(-1); if (R) R.onclick = () => turn(1);
  }
  function turn(d) { if (view !== 'pages' || pages.length < 2) return; page = (page + d + pages.length) % pages.length; render(); }
  function setOpen(on) {
    build(); if (on === open) return; open = on;
    if (on) {
      let own = []; try { own = pagesFn() || []; } catch (e) { own = []; }
      pages = own.concat([controlsPage()]); if (page >= pages.length) page = 0; view = 'pages';
      try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
      window.dispatchEvent(new Event('blur'));   // every scene lets go of held keys on blur: nobody keeps walking while the book is open
      hubButton(); render();
      const sk = root.querySelector('#gmProg'), sh = window.SCF_PROG ? SCF_PROG.sticker() : ''; sk.innerHTML = sh; sk.hidden = !sh;   // stuck on beside the book: this place's progress (js/progress.js)
    }
    root.hidden = !on;
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyG') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) setOpen(!open); return; }
    if (!open) return;
    e.stopImmediatePropagation();   // the game hears nothing while the book is open
    if (e.code === 'Escape') setOpen(false);
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); if (!e.repeat) turn(e.code === 'ArrowRight' ? 1 : -1); }
  }, true);
  window.addEventListener('keyup', (e) => { if (open) e.stopImmediatePropagation(); }, true);
  window.SCF_G = { setPages(fn) { pagesFn = fn; }, isOpen: () => open, open: () => setOpen(true), close: () => setOpen(false) };
})();
