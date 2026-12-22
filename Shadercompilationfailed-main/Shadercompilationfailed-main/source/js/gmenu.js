// The G book: press G at any time, in any scene, for a little instruction book.
// Its pages come from the scene (SCF_G.setPages(fn): fn() returns the pages for right now); every scene also gets a page of controls.
// Stuck on beside the book, in the places that have one, a Progress note (js/progress.js): how much of the place you are in you have found.
// Top left of the book: back to the main menu (index.html; click twice). Top middle: Level select, straight to the level-select hall (hub.html),
// always shown but locked until this save has been there once (SCF_SAVE hubSeen). Top right: settings (mouse sensitivity, volume), kept for all saves,
// and under them Admin settings, which act on the save being played only: Unlock all levels (SCF_SAVE allLevels), and Unlock all items:
// every thing there is to carry put in your hands (SCF_SAVE allItems; adminItems: the ones it gave, taken back again when it is turned off),
// Unlimited health (infHP), Noclip / Free fly (noclip), and Jump to: Hospital, Black Tower (blacktower.html#nointro, no opening),
// Tower top (towertop.html#roof, the lift already up), Spire, Final boss and Sewer (sewer.html).
// Admin settings open in a panel of their own, bigger than the book (#gmAdmin; root class 'adm' while it is up).
// While the book is open the game gets no keys and no clicks, and the pointer is let go so the buttons can be clicked.
// Also here: the settings themselves (window.SCF_SETTINGS), and the volume, applied to every sound the page makes by putting a gain
// between each audio context and its speakers (so every scene's own sound code works unchanged). Load this right after js/save.js.
'use strict';
(function () {
  /* ---------- settings ---------- */
  // normally made by js/settings.js (loaded first, also on the main menu); this copy only runs on a page that did not load it
  if (!window.SCF_SETTINGS) {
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
  }

  // the G key, wherever it is shown: in the handwriting it reads as a 6, so it gets a plain printed face of its own
  { const s = document.createElement('style'); s.textContent = "kbd.gk{font-family:Verdana,Tahoma,'Segoe UI',Arial,sans-serif!important;font-weight:600!important;font-style:normal!important;font-size:.82em!important;letter-spacing:0}"; (document.head || document.documentElement).appendChild(s); }
  /* ---------- the book ---------- */
  let pagesFn = () => [], pages = [], page = 0, open = false, view = 'pages', leaveArmed = 0;
  const hasGun = () => !!(window.SCF_SAVE && (SCF_SAVE.get('gun') || SCF_SAVE.get('allItems')));
  function controlsPage() {
    const li = (k, t) => '<li><kbd>' + k + '</kbd> ' + t + '</li>';
    const K = (id, d) => (window.SCF_KEYS ? SCF_KEYS.key(id) : d);   // the keys as set in Settings (js/settings.js)
    return { t: 'Controls', html: '<ul class="keys" data-realkeys>' + li([K('fwd', 'W'), K('left', 'A'), K('back', 'S'), K('right', 'D')].join(' '), 'walk') + li(K('run', 'Shift'), 'run') + li(K('jump', 'Space'), 'jump') + li(K('crouch', 'C'), 'crouch')
      + li(K('use', 'E'), 'pick up, use') + li('Mouse', 'look (click the picture first)') + (hasGun() ? li('Right click', 'size gun in hand: change size (big / small)') : '') + li('Wheel', 'switch what is in your right hand') + li(K('look', 'I'), 'look at what is in your hand, up close')
      + '<li><kbd class="gk">' + K('book', 'G') + '</kbd> this book, any time</li></ul>' };
  }
  // The look (2026-12-09, user: the book's own UI in the Windows style, one art for the whole game): the hub computer's Windows 95
  // windows (js/pcos.js): silver bevelled frames, a navy title bar, Tahoma, a white inset page, pressed-in buttons.
  const CSS = `@font-face{font-family:'SCF Pixel';src:url('css/fonts/Monocraft-400.woff2') format('woff2');font-weight:400;font-display:swap}@font-face{font-family:'SCF Pixel';src:url('css/fonts/Monocraft-600.woff2') format('woff2');font-weight:600;font-display:swap}
#gmenu{position:fixed;inset:0;z-index:30;display:flex;flex-wrap:wrap;gap:22px;align-items:center;justify-content:center;align-content:center;background:rgba(0,0,0,.42);font:15px/1.35 'SCF Pixel',Tahoma,Arial,sans-serif;color:#000;cursor:default}
#gmenu[hidden]{display:none}
#gmenu .win,#gmenu .book,#gmAdmin{background:#c0c0c0;border:2px solid;border-color:#dfdfdf #000 #000 #dfdfdf;box-shadow:inset -1px -1px #808080,inset 1px 1px #fff,0 18px 50px rgba(0,0,0,.55);padding:3px;box-sizing:border-box}
#gmenu .book{position:relative;width:min(580px,92vw);max-height:97vh;display:flex;flex-direction:column}
#gmenu .tt{height:22px;flex:none;display:flex;align-items:center;gap:5px;padding:0 3px 0 6px;color:#fff;font-weight:600;background:linear-gradient(90deg,#000080,#1084d0);user-select:none}
#gmenu .tt span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gmenu .tt i{width:13px;height:13px;flex:none;box-sizing:border-box;background:#fff;border:1px solid #000;color:#000080;font:600 12px/11px 'SCF Pixel',Tahoma,Arial,sans-serif;font-style:normal;text-align:center}#gmenu .tt i::before{content:'?'}
#gmenu button{font:inherit;color:#000;background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080,inset 1px 1px #dfdfdf;padding:2px 10px;min-height:24px;border-radius:0;cursor:default}
#gmenu button:active,#gmenu button.dn{border-color:#000 #fff #fff #000;box-shadow:inset 1px 1px #808080;padding:3px 9px 1px 11px}
#gmenu button:focus-visible{outline:1px dotted #000;outline-offset:-5px}
#gmenu .tt button{width:18px;height:16px;min-height:0;padding:0;font:600 14px/10px 'SCF Pixel',Tahoma,Arial,sans-serif}
#gmenu .top{display:flex;justify-content:space-between;gap:6px;padding:4px 2px}
#gmenu .top button.locked{color:#808080;text-shadow:1px 1px #fff}
#gmenu .top button.no{animation:gm_no .3s}@keyframes gm_no{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
#gmenu .top button.armed{background:#000080;color:#fff}
#gmenu .inset,#gmBody{border:2px solid;border-color:#808080 #fff #fff #808080;box-shadow:inset 1px 1px #000;background:#fff}
#gmBody{margin:0;padding:14px 18px 12px;max-height:78vh;overflow-y:auto;overscroll-behavior:contain;min-height:120px;flex:0 1 auto;scrollbar-color:#c0c0c0 #e8e8e8}
#gmenu h1{margin:0 0 8px;font:600 19px/1.2 'SCF Pixel',Tahoma,Arial,sans-serif;color:#000080;text-align:left}
#gmenu .pg p{margin:6px 0 0;line-height:1.45}
#gmenu .photo{position:relative;margin:2px 0 12px;padding:3px;background:#c0c0c0;border:2px solid;border-color:#808080 #fff #fff #808080}
#gmenu .photo img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:#000;image-rendering:auto}
#gmenu .photo figcaption{padding:4px 2px 1px;font-size:12px;color:#000}
#gmenu .photo .tape{display:none}
#gmenu ul.keys{list-style:none;margin:6px 0 0;padding:0}#gmenu ul.keys li{margin:6px 0;display:flex;align-items:center;gap:10px}
#gmenu kbd{display:inline-block;min-width:14px;padding:1px 6px;font:600 13px/16px 'SCF Pixel',Tahoma,Arial,sans-serif;text-align:center;color:#000;background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080;white-space:nowrap}
#gmenu .turn{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 2px 0}
#gmenu .turn .pgn{flex:1;text-align:center;font-size:12px}
#gmenu .close{margin:4px 4px 1px;text-align:left;font-size:13px;color:#000}
#gmenu .pane{position:relative;margin:10px 3px 3px;padding:12px 7px 7px;border:2px solid;border-color:#808080 #fff #fff #808080;box-shadow:inset 1px 1px #fff,1px 1px #808080 inset}
#gmenu .pane[hidden]{display:none}#gmenu .pane>.pl{position:absolute;top:-10px;left:8px;padding:0 4px;background:#c0c0c0;font-weight:600;line-height:18px}
#gmenu .book>.status{margin:4px 1px 0}#gmNav:empty{display:none}#gmNav{margin:7px 0 0}
#gmenu .status{display:flex;gap:2px;margin:3px 0 0}#gmenu .status div{flex:1;padding:1px 6px;border:1px solid;border-color:#808080 #fff #fff #808080;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gmenu .set label{display:block;margin:12px 0 2px}#gmenu .set input[type=range]{width:100%;accent-color:#000080}#gmenu .set label.ckl{display:flex;align-items:center;gap:6px}#gmenu .set label.ckl input{margin:0;accent-color:#000080}
#gmenu .set .v{float:right;color:#000080;font-weight:600}#gmenu .set .seg{display:flex;gap:3px;margin-top:2px}#gmenu .set .seg button{min-height:22px;padding:0 12px}#gmenu .set .seg button.on{border-color:#000 #fff #fff #000;box-shadow:inset 1px 1px #808080;background:#dfdfdf;font-weight:600}
#gmenu .adm{display:block;margin:16px 0 0}
#gmEq .hands{margin-top:2px}#gmenu fieldset{margin:6px 2px 2px;padding:6px 8px 8px;border:2px groove #fff;border-color:#808080 #fff #fff #808080}
#gmenu legend{padding:0 4px;font-weight:600}
#gmEq .hands{display:flex;gap:10px;margin:0 0 8px}
#gmEq .hand{flex:1;display:flex;align-items:center;gap:8px;padding:4px 6px;background:#fff;border:2px solid;border-color:#808080 #fff #fff #808080;min-width:0}
#gmEq .hand .sl{width:40px;height:40px;flex:none;display:flex;align-items:center;justify-content:center;background:#e8e8e8;border:1px solid #808080;color:#000}
#gmEq .hand small{display:block;font-size:11px;color:#808080}#gmEq .hand b{display:block;font-weight:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gmEq .grid{display:flex;flex-wrap:wrap;gap:6px;max-height:190px;overflow-y:auto}
#gmEq .it{width:86px;display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 2px 4px;text-align:center;border:1px solid transparent}
#gmEq .it svg{color:#000}#gmEq .it span{font-size:11px;line-height:1.2;padding:0 2px;min-height:26px}
#gmEq .it.r span,#gmEq .it.l span{background:#000080;color:#fff}
#gmEq .it .lr{display:flex;gap:3px}#gmEq .it .lr button{min-height:18px;padding:0 7px;font-size:11px;font-weight:600}
#gmEq .it .lr button:disabled{color:#808080;text-shadow:1px 1px #fff}
#gmEq .none{padding:8px 4px;color:#808080}
#gmEq .hint{margin:6px 0 0;font-size:11px;color:#000}
#gmenu.adm #gmInv{display:none!important}#gmInv[hidden]{display:none!important}
#gmenu #gmInv{position:relative;width:292px;max-height:94vh;display:flex;flex-direction:column}
#gmInv .tt i.bag::before{content:''}#gmInv .tt i.bag{background:#c0c0c0;border-radius:2px 2px 0 0;box-shadow:inset 0 3px #8b5a2b}
#gmInv fieldset{margin:8px 3px 2px;padding:6px 6px 7px}#gmInv fieldset.over{background:#d4d0c8;outline:1px dotted #000;outline-offset:-4px}
#gmInv .g{display:grid;grid-template-columns:repeat(4,58px);gap:6px;justify-content:center}#gmInv .pz .g{max-height:206px;overflow-y:auto;scrollbar-color:#c0c0c0 #e8e8e8}
#gmInv .sl{position:relative;width:58px;height:58px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#fff;border:2px solid;border-color:#808080 #fff #fff #808080;box-shadow:inset 1px 1px #000;color:#000}
#gmInv .sl.em{background:#d4d0c8}#gmInv .sl[data-id]:hover{background:#e8f0ff}#gmInv .sl.drag{opacity:.4}
#gmInv .sl.r{background:#000080;color:#fff}#gmInv .sl.l{background:#5a5a8c;color:#fff}
#gmInv .sl .bR{position:absolute;left:3px;bottom:2px;font:600 10px/1 'SCF Pixel',Tahoma,Arial,sans-serif}
#gmInv .sl button{position:absolute;top:1px;min-height:0;width:15px;height:14px;padding:0;font:600 8px/10px 'SCF Pixel',Tahoma,Arial,sans-serif;opacity:0;border-width:1px}#gmInv .sl:hover button,#gmInv .sl button.dn{opacity:1}
#gmInv .sl .cA{right:1px}#gmInv .sl .cL{left:1px}#gmInv .sl button.dn{background:#dfdfdf;color:#000}
#gmInv .ct{margin-left:4px;font-weight:600;color:#000080}#gmInv .sl.none{background:#e8e8e8}#gmInv .sl.none.r{background:#000080}#gmInv .sl.none:hover{background:#e8f0ff}#gmInv .ct.full{color:#800000}
#gmInv fieldset.no{animation:gm_no .3s}#gmInv .status{margin:4px 1px 0}#gmInvSt{min-height:17px}
#gmenu.adm .book,#gmenu.adm #gmProg{display:none!important}#gmenu:not(.adm) #gmAdmin{display:none}
#gmAdmin{position:relative;width:min(1040px,95vw);max-height:94vh;display:flex;flex-direction:column}
#gmAdmin .ahead{display:flex;align-items:center;gap:10px;padding:4px 2px}
#gmAdmin .ahead .sub{flex:1;text-align:right;font-size:12px}
#gmAdmin .abody{margin:2px;padding:6px 12px 10px;overflow-y:auto;overscroll-behavior:contain;background:#c0c0c0;border:2px solid;border-color:#808080 #fff #fff #808080}
#gmAdmin h2{margin:10px 0 6px;font:600 15px/1.2 'SCF Pixel',Tahoma,Arial,sans-serif;color:#000080;border-bottom:1px solid #808080;box-shadow:0 1px #fff;padding-bottom:3px}
#gmAdmin .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px}#gmAdmin{width:min(820px,95vw)!important}
#gmAdmin .card{display:block;margin:0;padding:6px 8px;background:#c0c0c0;border:1px solid;border-color:#fff #808080 #808080 #fff;text-align:left;font:inherit;color:inherit;min-height:0;box-shadow:none}
#gmAdmin .card:hover{background:#d4d0c8}
#gmAdmin button.card:active{border-color:#808080 #fff #fff #808080;padding:7px 7px 5px 9px}
#gmAdmin .card .t{display:flex;align-items:center;gap:8px;font-weight:600}
#gmAdmin .card input{width:13px;height:13px;accent-color:#000080;margin:0;flex:none}
#gmAdmin .card .d{display:none}
#gmAdmin .card.go .t::after{content:'\\25B6';margin-left:auto;color:#000080;font-size:10px}
#gmAdmin .card.go .d{margin-left:0}
#gmAdmin .seg{display:flex;gap:3px;margin:4px 0 0 0}#gmAdmin .seg button{min-height:20px;padding:0 8px;font-size:12px}#gmAdmin .seg button.on{border-color:#000 #fff #fff #000;box-shadow:inset 1px 1px #808080;background:#dfdfdf;font-weight:600}
#gmAdmin .close{margin:4px 4px 1px;font-size:11px}
#gmAdmin .posout{grid-column:1/-1;margin:0;padding:6px 8px;background:#fff;border:2px solid;border-color:#808080 #fff #fff #808080;font:12px/1.5 Consolas,'Courier New',monospace;white-space:pre-wrap;word-break:break-all;user-select:text;cursor:text}
#gmenu #gmProg{transform:none;border-radius:0;font-family:'SCF Pixel',Tahoma,Arial,sans-serif;background:#c0c0c0;color:#000;border:2px solid;border-color:#dfdfdf #000 #000 #dfdfdf;box-shadow:inset -1px -1px #808080,inset 1px 1px #fff,0 18px 50px rgba(0,0,0,.5);padding:28px 10px 10px}
#gmenu #gmProg::before{content:'Progress';position:absolute;left:3px;right:3px;top:3px;height:20px;padding:0 6px;color:#fff;font:600 15px/20px 'SCF Pixel',Tahoma,Arial,sans-serif;background:linear-gradient(90deg,#000080,#1084d0)}
#gmenu #gmProg .tape{display:none}#gmenu #gmProg .lab{color:#000;letter-spacing:0;font-size:11px}#gmenu #gmProg .nm{color:#000080;font-size:16px;font-weight:600}#gmenu #gmProg .ct{color:#000;font-size:18px}
#gmenu #gmProg .bar{border-radius:0;height:14px;background:#fff;border:2px solid;border-color:#808080 #fff #fff #808080;box-shadow:none}#gmenu #gmProg .bar i{background:repeating-linear-gradient(90deg,#000080 0 10px,transparent 10px 12px)}
#gmenu #gmProg li{font-size:12px}#gmenu #gmProg li .m{color:#000080}`;
  let root = null;
  function build() {
    if (root) return;
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    root = document.createElement('div'); root.id = 'gmenu'; root.hidden = true;
    root.innerHTML = '<div class="book" role="dialog" aria-label="Instruction book"><div class="tt"><i></i><span id="gmTitle">Help</span><button id="gmX" title="Close" aria-label="Close">&#x2715;</button></div><div class="top"><button id="gmMain">&larr; Main menu</button><button id="gmHub"></button><button id="gmSet">Settings</button></div><div class="pane" id="gmPane"><div class="pl" id="gmPl">Pages</div><div id="gmBody"></div><div id="gmNav"></div></div><div class="pane" id="gmEq" hidden></div><div class="status"><div id="gmSt"></div><div id="gmSt2" style="flex:none"></div></div></div><div class="win" id="gmInv" role="dialog" aria-label="Inventory" hidden></div><div id="gmAdmin" role="dialog" aria-label="Admin settings"></div><aside id="gmProg" hidden></aside>';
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
    root.querySelector('#gmX').onclick = () => setOpen(false);
    root.querySelector('#gmSet').onclick = () => { view = view === 'admin' ? 'settings' : view === 'settings' ? 'pages' : 'settings'; render(); };
    root.querySelector('#gmHub').onclick = () => {
      const b = root.querySelector('#gmHub');
      if (!hubSeen()) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; }
      if (typeof G !== 'undefined' && G.mode === 'hub') { setOpen(false); return; }   // already there
      if (window.SCF_RESUME) SCF_RESUME.note();   // where you are, so coming back here from the hall puts you back (js/resume.js)
      (window.scfGo?scfGo('hub.html'):(location.href='hub.html'));
    };
  }
  const hubSeen = () => !!(window.SCF_SAVE && (SCF_SAVE.get('hubSeen') || SCF_SAVE.get('pcPower') || SCF_SAVE.get('allLevels') || SCF_SAVE.get('rootBlocked')));   // (rootBlocked: the Spire has sent you back for the hooks still holding, so the way back must be open)
  function hubButton() {
    const b = root.querySelector('#gmHub'), ok = hubSeen();
    b.classList.toggle('locked', !ok); b.innerHTML = ok ? 'Level select' : 'Level select (locked)';
    b.title = ok ? 'Go straight to the level-select hall' : 'Locked: you have not found the level-select hall yet';
  }
  // Admin: every thing there is to carry, put in your hands; turned off, only what this gave is taken back (what you had found stays)
  function allItems(on) {
    const SV = window.SCF_SAVE, E = window.Equip; if (!SV) return;
    SV.set('allItems', !!on);   // (2026-12-13) only this flag: js/equip.js carries every thing on top of what you found, nothing in any scene is marked taken
    if (E) E.refresh(); if (window.SizeGun) try { window.SizeGun.refresh(); } catch (e) {}
  }
  // Equipment (2026-12-09, user: a proper equipment box in the G book, under the pages): what you carry, and which hand holds what.
  // R puts a thing in the right hand (the one the wheel switches), L in the left hand (only things you seldom use: Equip.ITEMS[id].left).
  // A double click looks at it up close (js/inspect.js).
  const svgOf = (it) => it.icon ? '<svg width="32" height="32" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + it.icon + '</svg>'
    : '<svg width="34" height="32" viewBox="' + (it.vb || '0 0 42 40') + '" aria-hidden="true">' + (it.svg || '') + '</svg>';
  // Admin > Return current position (user 2026-12-13, for debugging without the console): the page, this place's resume note
  // (js/resume.js), the player and the camera, shown in the panel and copied to the clipboard as one line of JSON.
  function posNow() {
    const r3 = (n) => Math.round(n * 1000) / 1000, out = { page: (location.pathname.split('/').pop() || 'index.html') + location.search + location.hash };
    const RS = window.SCF_RESUME, w = RS && RS.where ? RS.where() : null; if (w) { out.resume = {}; for (const k of Object.keys(w)) out.resume[k] = typeof w[k] === 'number' ? r3(w[k]) : w[k]; }
    const ang = (d) => ({ yaw: r3(Math.atan2(-d.x, -d.z)), pitch: r3(Math.asin(Math.max(-1, Math.min(1, d.y)))) });
    for (const k of ['__pr', '__bs', '__store', '__bounce', '__pool', '__sw', '__moon', '__tower', '__top', '__hosp', '__spire', '__boss', '__tv', '__sat']) {
      const h = window[k]; if (!h || h.on === false) continue;
      const pl = h.player || h.P;
      if (!out.player && pl && pl.pos && isFinite(pl.pos.x)) out.player = { from: k, x: r3(pl.pos.x), y: r3(pl.pos.y), z: r3(pl.pos.z), yaw: r3(+pl.yaw || 0), pitch: r3(+pl.pitch || 0) };
      const c = h.camera;
      if (!out.camera && c && c.getWorldPosition && c.getWorldDirection) { const p = c.getWorldPosition(new c.position.constructor()), d = c.getWorldDirection(new c.position.constructor()); out.camera = Object.assign({ x: r3(p.x), y: r3(p.y), z: r3(p.z) }, ang(d)); }
      if (out.player && out.camera) break;
    }
    const C = window.__cp;
    if (!out.player && C && C.P && isFinite(C.P.x)) out.player = { from: '__cp', mode: C.G && C.G.mode, x: r3(C.P.x), y: r3(+C.P.y || 0), z: r3(C.P.z), yaw: r3(+C.P.yaw || 0), pitch: r3(+C.P.pitch || 0) };
    return out;
  }
  function posShow(el) {
    const o = posNow(), f = (v) => v && typeof v === 'object' ? Object.keys(v).map((k) => k + ' ' + v[k]).join('   ') : String(v);
    const json = JSON.stringify(o);
    el.textContent = Object.keys(o).map((k) => k + ':  ' + f(o[k])).join('\n'); el.hidden = false;
    try { console.log('[position]', json); } catch (e) {}
    const done = () => { el.dataset.cp = '1'; };
    try { navigator.clipboard.writeText(json).then(done, () => {}); } catch (e) {
      try { const t = document.createElement('textarea'); t.value = json; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done(); } catch (e2) {}
    }
  }
  // Inventory (user 2026-12-13: its own window beside the book; choose what the hands hold, the rest waits in the backpack, at most
  // Equip.HANDS = 7 in the hands). Slots only, no words: a hand slot's corner buttons are L (left hand, seldom used things) and the
  // down arrow (into the backpack); a click puts it in the right hand. A backpack slot's up arrow, or a click, takes it out. Things can be
  // dragged between the two boxes too. Full hands shake. A double click looks at a thing up close (js/inspect.js).
  function eqRender(show) {
    const box = root.querySelector('#gmInv'), E = window.Equip; if (!box) return;
    if (!show || !E || !E.pack) { box.innerHTML = ''; box.hidden = true; return; }
    const H = E.list(), P = E.pack(), R = E.sel(), L = E.left ? E.left() : null, IT = E.ITEMS, N = E.HANDS || 7;
    const cell = (id, where) => !id ? '<div class="sl em"></div>'
      : '<div class="sl' + (id === R ? ' r' : '') + (id === L ? ' l' : '') + '" draggable="true" data-id="' + id + '" data-w="' + where + '" title="' + IT[id].name + '">' + svgOf(IT[id])
        + (where === 'h' ? (IT[id].left ? '<button class="cL' + (id === L ? ' dn' : '') + '" data-a="L" title="Left hand">L</button>' : '') + '<button class="cA" data-a="down" title="Backpack">&#9660;</button>'
          : '<button class="cA" data-a="up" title="Hands">&#9650;</button>')
        + (id === R ? '<b class="bR">R</b>' : '') + '</div>';
    const hs = []; for (let k = 0; k < N; k++) hs.push(cell(H[k], 'h'));
    const ps = P.map((id) => cell(id, 'p')); while (ps.length < 8 || ps.length % 4) ps.push(cell(null));
    const cur = (R && IT[R]) ? IT[R].name : (H.length && IT.none ? IT.none.name : '');
    box.hidden = false;
    box.innerHTML = '<div class="tt"><i class="bag"></i><span>Inventory</span></div>'
      + '<fieldset class="hz" data-z="h"><legend>Hands <span class="ct' + (H.length >= N ? ' full' : '') + '">' + H.length + '/' + N + '</span></legend><div class="g">' + hs.join('')
      + (IT.none ? '<div class="sl none' + (H.length && !R ? ' r' : '') + '" data-none="1" title="' + IT.none.name + '">' + svgOf(IT.none) + (H.length && !R ? '<b class="bR">R</b>' : '') + '</div>' : '') + '</div></fieldset>'
      + '<fieldset class="pz" data-z="p"><legend>Backpack</legend><div class="g">' + ps.join('') + '</div></fieldset>'
      + '<div class="status"><div id="gmInvSt">' + cur + '</div></div>';
    const st = box.querySelector('#gmInvSt'), shake = () => { const f = box.querySelector('.hz'); f.classList.remove('no'); void f.offsetWidth; f.classList.add('no'); };
    const take = (id) => { if (!E.draw(id)) shake(); eqRender(true); };
    box.querySelectorAll('.sl[data-id]').forEach((el) => {
      const id = el.dataset.id, w = el.dataset.w;
      el.onmouseenter = () => { st.textContent = IT[id].name; }; el.onmouseleave = () => { st.textContent = cur; };
      el.onclick = (e) => {
        const a = e.target.closest('button'), act = a && a.dataset.a;
        if (act === 'L') E.setLeft(E.left() === id ? null : id);
        else if (act === 'down') E.stow(id);
        else if (act === 'up' || w === 'p') { take(id); return; }
        else E.setRight(id);
        eqRender(true);
      };
      el.ondblclick = (e) => { if (e.target.closest('button')) return; if (window.SCF_INSPECT && window.SCF_INSPECT.ITEMS[id] && E.has(id)) { setOpen(false); window.SCF_INSPECT.view(id); } };
      el.ondragstart = (e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('drag'); };
      el.ondragend = () => el.classList.remove('drag');
    });
    const nz = box.querySelector('.sl[data-none]'); if (nz) { nz.onmouseenter = () => { st.textContent = IT.none.name; }; nz.onmouseleave = () => { st.textContent = cur; }; nz.onclick = () => { E.setRight('none'); eqRender(true); }; }   // empty right hand
    box.querySelectorAll('fieldset[data-z]').forEach((f) => {
      f.ondragover = (e) => { e.preventDefault(); f.classList.add('over'); }; f.ondragleave = () => f.classList.remove('over');
      f.ondrop = (e) => { e.preventDefault(); f.classList.remove('over'); const id = e.dataTransfer.getData('text/plain'); if (!id || !IT[id]) return;
        if (f.dataset.z === 'h') { if (E.pack().includes(id)) take(id); else { E.setRight(id); eqRender(true); } } else { E.stow(id); eqRender(true); } };
    });
  }
  // A page { book: 'place/thing' } is read from source/book/ (book/book.js), in the language being played. (2026-12-10 to 12-16 this
  // dropped every photo page's words and every line with a key in it; the user wanted the words back, 2026-12-16.)
  function terse(pg) {
    return (pg && pg.book && window.SCF_BOOK && window.SCF_BOOK.page(pg.book)) || pg;
  }
  function render() {
    const body = root.querySelector('#gmBody'); root.querySelector('#gmSet').innerHTML = view === 'admin' ? '&larr; Back to settings' : view === 'settings' ? '&larr; Back to the book' : 'Settings';
    root.classList.toggle('adm', view === 'admin'); root.querySelector('#gmSet').classList.toggle('dn', view !== 'pages');
    eqRender(view === 'pages');
    if (view === 'admin') {   // its own, bigger panel (the book has no room for all of it); acts on the save being played, not on every save
      const SV = window.SCF_SAVE, g = (k) => !!(SV && SV.get(k)), P = root.querySelector('#gmAdmin');
      const BR = (id) => !!(window.SCF_BREACH && SCF_BREACH.has(id));
      const tog = (id, on, t, d) => '<label class="card"><span class="t"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> ' + t + '</span><span class="d">' + d + '</span></label>';
      const go = (id, t, d) => '<button class="card go" id="' + id + '"><span class="t">' + t + '</span><span class="d">' + d + '</span></button>';
      P.innerHTML = '<div class="tt"><i></i><span>Admin settings</span><button id="gmAX" title="Close" aria-label="Close">&#x2715;</button></div>'
        + '<div class="ahead"><button id="gmABack">&larr; Back to settings</button><span class="sub">Everything here acts on this save only.</span></div><div class="abody">'
        + '<h2>Unlocks</h2><div class="agrid">'
        + tog('gmAll', g('allLevels'), 'Unlock all levels', 'The level-select hall shows every place, and Level select opens.')
        + tog('gmItems', g('allItems'), 'Unlock all items', 'The size gun, the power strip, the air pump, the inflatable rocket, the cursor and the pocket watch, all carried (scroll to switch). Turned off, it takes back only what it gave.')
        + '</div><h2>Breaches</h2><div class="agrid">'
        + tog('gmBrC', BR('pool'), 'Breach: Pool', 'As if the lever in the pool hall was pulled. The root login in the Spire needs all three breaches open.')
        + tog('gmBrS', BR('sat'), 'Breach: Satellite', 'As if relay 0417 above the moon station was broken.')
        + tog('gmBrH', BR('hub'), 'Breach: Hub (STAIRS.EXE)', 'As if the top of STAIRS.EXE on the hub computer was reached.')
        + tog('gmEF', g('earthfall'), 'Earthfall: red Moon Station', 'As if the Earthfall cutscene had played: the Moon Station is red and broken open, and the relay pod flies back by hand.')
        + '</div><h2>Cheats</h2><div class="agrid">'
        + tog('gmHP', g('infHP'), 'Unlimited health', 'Nothing hurts you in a fight and you cannot die.')
        + tog('gmFly', g('noclip'), 'Noclip / Free fly', 'Through walls, no gravity. <kbd>W A S D</kbd> fly where you look, <kbd>Space</kbd> up, <kbd>C</kbd> down, <kbd>Shift</kbd> faster.')
        + '<div class="card"><span class="t">Damage</span><span class="seg" id="gmDmg">' + [1, 2, 5, 10, 100].map((m) => '<button data-m="' + m + '"' + ((+(SV && SV.get('dmgMul')) || 1) === m ? ' class="on"' : '') + '>&times;' + m + '</button>').join('') + '</span><span class="d">How hard your shots hit, in every fight.</span></div>'
        + tog('gmOne', g('oneHit'), 'One-hit kill', 'Anything you hit goes down at once. The final boss still takes you through each of its planes.')
        + '</div><h2>Debug</h2><div class="agrid">' + go('gmPos', 'Return current position', '') + '<pre id="gmPosOut" class="posout" hidden></pre>'
        + '</div><h2>Scenes</h2><div class="agrid">' + go('gmScn0', 'Pool lever', '') + go('gmScn1', 'Pool flood', '') + go('gmScn2', 'Pool flooded', '') + go('gmScn3', 'Up from the pool', '') + go('gmScn4', 'Sewer drift', '') + go('gmScn5', 'Machine abyss', '') + go('gmScn6', 'Projection booth', '') + go('gmScn7', 'Spire vision', '') + go('gmScn8', 'Moon gantry', '') + go('gmScn9', 'Hospital twist', '') + go('gmScn10', 'Door 413', '') + go('gmScn11', 'Cable car', '') + go('gmScn12', 'Broken hub', '') + go('gmScn13', 'Dawn', '') + go('gmScn14', 'Earthfall', '')
        + '</div><h2>Jump to</h2><div class="agrid">'
        + go('gmTV', 'TV maze', '')
        + go('gmHosp', 'Hospital', 'Straight to the hospital, past its opening.')
        + go('gmBT', 'Black Tower', 'Straight into the Black Tower, past the opening (you are already out of the pod).')
        + go('gmDP', 'The Deep', '')
        + go('gmTT', 'Tower top', 'Straight onto the roof of the Black Tower, the lift already up: the city, and the cable car to the Spire.')
        + go('gmSP', 'Spire', 'Straight into the Spire control room (root login, the link chair, the broken hub).')
        + go('gmFB', 'Final boss', 'Straight to the final boss fight.')
        + go('gmSW', 'Sewer', 'Straight into the brick sewer tunnel.')
        + go('gmSWC', 'Control room', '')
        + '</div></div><p class="close"><kbd class="gk">G</kbd> or <kbd>Esc</kbd> close</p>';
      const used = () => { if (SV) SV.set('adminUsed', true); };   // (adminUsed stays: some achievements do not count after it)
      const goTo = (url) => { used(); (window.scfGo ? scfGo(url) : (location.href = url)); };
      P.querySelector('#gmABack').onclick = () => { view = 'settings'; render(); };
      P.querySelector('#gmAX').onclick = () => setOpen(false);
      P.querySelector('#gmAll').onchange = (e) => {
        if (SV) { SV.set('allLevels', !!e.target.checked); if (e.target.checked) used(); }
        hubButton(); if (typeof hubRows === 'function') hubRows();   // standing in the hall: the screen changes now
      };
      P.querySelector('#gmItems').onchange = (e) => allItems(!!e.target.checked);
      [['#gmBrC', 'pool'], ['#gmBrS', 'sat'], ['#gmBrH', 'hub']].forEach(([sel, id]) => { P.querySelector(sel).onchange = (e) => { if (window.SCF_BREACH) { SCF_BREACH.set(id, !!e.target.checked); if (e.target.checked) used(); } }; });
      P.querySelector('#gmEF').onchange = (e) => { if (SV) { SV.set('earthfall', !!e.target.checked); if (e.target.checked) SV.set('kernelDown', false); } };   // (user 2026-12-17; js/moonstation.js reads it when the station loads)
      P.querySelector('#gmHP').onchange = (e) => { if (SV) { SV.set('infHP', !!e.target.checked); if (e.target.checked) used(); } };
      P.querySelectorAll('#gmDmg button').forEach((b) => { b.onclick = () => { if (SV) { SV.set('dmgMul', +b.dataset.m); if (+b.dataset.m !== 1) used(); } P.querySelectorAll('#gmDmg button').forEach((x) => x.classList.toggle('on', x === b)); }; });
      P.querySelector('#gmOne').onchange = (e) => { if (SV) { SV.set('oneHit', !!e.target.checked); if (e.target.checked) used(); } };
      P.querySelector('#gmFly').onchange = (e) => { if (SV) { SV.set('noclip', !!e.target.checked); if (e.target.checked) used(); } };
      P.querySelector('#gmHosp').onclick = () => goTo('hospital.html#nointro');
      P.querySelector('#gmBT').onclick = () => goTo('blacktower.html#nointro');   // #nointro: no pod, no lid to push (js/blacktower.js INTRO)
      P.querySelector('#gmDP').onclick = () => goTo('blacktower.html?deep#nointro');   // (a ?query, so it loads afresh even from inside the tower) the lift setting down at the start of The Deep's hall (js/towerdeep.js)
      P.querySelector('#gmTV').onclick = () => goTo('tvmaze.html');   // the maze of old televisions out of the backstage's top door (js/tvmaze.js; ?deep = beside the hall's set)
      P.querySelector('#gmTT').onclick = () => goTo('towertop.html#roof');   // #roof: on the roof, the lift already up (js/towertop.js; #ride = in the car, #door = on the Spire's deck)
      P.querySelector('#gmSP').onclick = () => goTo('spire.html');   // the Spire control room (js/spire.js); spire.html#hub = the broken hub
      P.querySelector('#gmFB').onclick = () => goTo('finalboss.html');
      P.querySelector('#gmPos').onclick = () => posShow(P.querySelector('#gmPosOut'));
      // Scenes: straight into one moment, in a sandbox (js/save.js SCF_SAVE.sandbox): nothing it writes stays in this save once you leave it.
      // ?dbg=<time> makes the page load again even when only the # differs from where you are.
      [['playroom.html', '#lever'], ['playroom.html', '#flood'], ['playroom.html', '#floodfull'], ['sewer.html', '#frompool'], ['sewer.html', '#drift'], ['sewer.html', '#abyss'], ['store.html?booth', ''], ['backstage.html?vision', ''], ['moonstation.html?gantry', ''], ['hospital.html', '#twist'], ['hospital.html', '#deep'], ['towertop.html', '#ride'], ['spire.html', '#hub'], ['ending.html', ''], ['earthfall.html', '']].forEach(([u, h], i) => { P.querySelector('#gmScn' + i).onclick = () => { if (SV && SV.sandbox) SV.sandbox(u); const url = u + (u.includes('?') ? '&' : '?') + 'dbg=' + Date.now() + h; if (window.scfGo) scfGo(url); else location.href = url; }; });   // (no adminUsed: nothing of it stays)
      P.querySelector('#gmSWC').onclick = () => goTo('sewer.html?dbg=' + Date.now() + '#console');   // the sewer's control room, at the console (user 2026-12-16)
      P.querySelector('#gmSW').onclick = () => goTo('sewer.html');   // the brick sewer (js/sewer.js); sewer.html#fork, #bridge, #back, #branch = other places to start
      return;
    }
    if (view === 'settings') {
      root.querySelector('#gmTitle').textContent = 'Settings';
      body.innerHTML = '<h1>Settings</h1><div class="set">'
        + '<label>Mouse sensitivity <span class="v" id="gmSv"></span></label><input type="range" id="gmS" min="0.2" max="3" step="0.05">'
        + '<label>Field of view <span class="v" id="gmFv"></span></label><input type="range" id="gmF" min="60" max="130" step="1">'
        + '<label>Volume <span class="v" id="gmVv"></span></label><input type="range" id="gmV" min="0" max="1" step="0.01">'
        + '<label class="ckl"><input type="checkbox" id="gmH"> Auto-hide tips</label>'
        + '<label>Language</label><div class="seg" id="gmLang"><button data-l="en">English</button><button data-l="zh">中文</button></div></div>'
        + '<button class="adm" id="gmAdm">Admin settings...</button>';
      root.querySelector('#gmPl').textContent = 'Settings'; root.querySelector('#gmNav').innerHTML = '';
      root.querySelector('#gmSt').textContent = 'Kept for every save'; root.querySelector('#gmSt2').textContent = 'G: close';
      body.querySelector('#gmAdm').onclick = () => { view = 'admin'; render(); };
      const S = body.querySelector('#gmS'), V = body.querySelector('#gmV');
      const show = () => { body.querySelector('#gmSv').textContent = (+S.value).toFixed(2) + '×'; body.querySelector('#gmVv').textContent = Math.round(V.value * 100) + '%'; };
      S.value = SCF_SETTINGS.get('sens'); V.value = SCF_SETTINGS.get('vol'); show();
      const H = body.querySelector('#gmH'); H.checked = SCF_SETTINGS.get('autoHide') !== false; H.onchange = () => SCF_SETTINGS.set('autoHide', H.checked);
      const F = body.querySelector('#gmF'), showF = () => { body.querySelector('#gmFv').textContent = F.value + '°'; };
      F.value = SCF_SETTINGS.get('fov') || 90; showF(); F.oninput = () => { SCF_SETTINGS.set('fov', +F.value); showF(); };
      S.oninput = () => { SCF_SETTINGS.set('sens', +S.value); show(); }; V.oninput = () => { SCF_SETTINGS.set('vol', +V.value); show(); };
      const LG = body.querySelectorAll('#gmLang button'), lgPaint = () => LG.forEach((b) => b.classList.toggle('on', b.dataset.l === (window.SCF_LANG ? SCF_LANG() : 'en')));   // language (js/i18n.js): the page text switches at once, text painted into the scene on the next load
      lgPaint(); LG.forEach((b) => { b.onclick = () => { if (window.SCF_SETLANG) SCF_SETLANG(b.dataset.l); lgPaint(); }; });
      return;
    }
    const p = pages[page] || { t: '', html: '' };
    const inner = p.html != null ? '<h1>' + p.t + '</h1>' + p.html
      : '<figure class="photo" style="--r:' + [-4, 3, -2, 4, -3][page % 5] + 'deg"><i class="tape"></i><img src="' + p.img + '" alt="" draggable="false"><figcaption>' + p.cap + '</figcaption></figure><h1>' + p.t + '</h1><p>' + p.b + '</p>';
    root.querySelector('#gmTitle').textContent = 'Help' + (p.t ? ' - ' + String(p.t).replace(/<[^>]*>/g, '') : '');
    body.innerHTML = '<section class="pg">' + inner + '</section>'; body.scrollTop = 0;
    const nav = root.querySelector('#gmNav'); root.querySelector('#gmPl').textContent = 'Pages';
    nav.innerHTML = pages.length > 1 ? '<nav class="turn"><button id="gmL">&#9664; Back</button><span class="pgn">Page ' + (page + 1) + ' of ' + pages.length + '</span><button id="gmR">Next &#9654;</button></nav>' : '';
    root.querySelector('#gmSt').textContent = pages.length > 1 ? 'Arrow keys: turn the page' : 'Help'; root.querySelector('#gmSt2').textContent = 'G: close';
    const L = nav.querySelector('#gmL'), R = nav.querySelector('#gmR');
    if (L) L.onclick = () => turn(-1); if (R) R.onclick = () => turn(1);
  }
  function turn(d) { if (view !== 'pages' || pages.length < 2) return; page = (page + d + pages.length) % pages.length; render(); }
  function setOpen(on) {
    build(); if (on === open) return; open = on;
    if (on) {
      let own = []; try { own = pagesFn() || []; } catch (e) { own = []; }
      pages = own.map(terse).concat([controlsPage()]); if (page >= pages.length) page = 0; view = 'pages';
      if (window.SCF_SAVE && !SCF_SAVE.get('gOpened')) { SCF_SAVE.set('gOpened', true); page = pages.length - 1; }   // the first time in this save: the keys (always the last page)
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
