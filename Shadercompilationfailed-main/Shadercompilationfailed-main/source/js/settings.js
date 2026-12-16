// Settings kept for every save (localStorage 'scf.settings'): mouse sensitivity, volume, and the keys.
// Loaded on every page before anything makes a sound or listens for keys (index.html before js/save.js; game pages before js/mouse.js).
//  - window.SCF_SETTINGS.get(k) / set(k, v): sens (scenes multiply mouse look by it), vol (0..1), fov (field of view, horizontal degrees
//    on a 16:9 screen; 90 default; window.SCF_FOVK() = how much wider/narrower than the scenes were made, used by js/three_fov.js and js/engine.js), keys, autoHide (tips and objectives
//    hide themselves after a while; default on). Every change fires a window 'scf-settings' event, detail {k, v}.
//  - Volume: every audio context the page makes gets a gain between it and the speakers (so every scene's own sound code works unchanged).
//  - Keys: window.SCF_KEYS. The scenes all read KeyboardEvent.code and keep asking for the old defaults (KeyW, Space, KeyE ...).
//    So a rebound key is handed to them under the default's name: with Jump on F, pressing F reads as 'Space', and Space itself
//    (now free) reads as 'Unbound'. Only real key presses are changed, and never while typing in a text box. e.key is left alone
//    (typing at the Lucid 95 prompt and the keypads uses it).
'use strict';
(function () {
  if (window.SCF_SETTINGS) return;
  const SKEY = 'scf.settings', SDEF = { sens: 1, vol: 1, fov: 90, keys: {}, autoHide: true, diff: 'normal' };   // diff: the difficulty a NEW save starts with (js/save.js keeps it per save)
  const st = Object.assign({}, SDEF); try { Object.assign(st, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { /* defaults */ }
  if (!st.keys || typeof st.keys !== 'object') st.keys = {};
  const vols = [];
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(st)); } catch (e) { } };
  window.SCF_SETTINGS = {
    get: (k) => st[k],
    set(k, v) { st[k] = v; save(); if (k === 'vol') for (const g of vols) g.gain.value = v; if (k === 'keys') build();
      try { window.dispatchEvent(new CustomEvent('scf-settings', { detail: { k, v } })); } catch (e) { } },
  };
  // field of view: the scenes were made at about 72 degrees up and down (105 across on 16:9). k scales tan(fov/2) of every scene camera.
  window.SCF_FOVK = () => { const h = Math.max(50, Math.min(140, +st.fov || 90)); return Math.tan(h * Math.PI / 360) / (16 / 9) / Math.tan(36 * Math.PI / 180); };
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

  /* ---------- keys ---------- */
  // id, name (English; i18n_zh.js has the Chinese), default code. Run also answers to the right Shift while it is on its default.
  const LIST = [
    ['fwd', 'Forward', 'KeyW'], ['back', 'Backward', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'],
    ['run', 'Run', 'ShiftLeft'], ['jump', 'Jump', 'Space'], ['crouch', 'Crouch', 'KeyC'],
    ['use', 'Use', 'KeyE'], ['look', 'Inspect', 'KeyI'], ['book', 'Book', 'KeyG'],
  ].map(([id, name, def]) => ({ id, name, def }));
  const DEF = {}; LIST.forEach((a) => { DEF[a.id] = a.def; });
  let map = null;   // real code -> the code the game is told; null = nothing rebound
  const bound = (id) => st.keys[id] || DEF[id];
  function build() {
    const m = {}; let any = false;
    for (const a of LIST) { const b = bound(a.id); if (b !== a.def) { m[b] = a.def; any = true; } }
    if (!any) { map = null; return; }
    for (const a of LIST) {   // a default left free by its action reads as nothing (unless another action now sits on it)
      const used = LIST.some((o) => bound(o.id) === a.def);
      if (!used && !(a.def in m)) m[a.def] = 'Unbound';
      if (a.id === 'run' && bound('run') !== 'ShiftLeft' && !LIST.some((o) => bound(o.id) === 'ShiftRight') && !('ShiftRight' in m)) m.ShiftRight = 'Unbound';
    }
    map = m;
  }
  build();
  const codeDesc = Object.getOwnPropertyDescriptor(KeyboardEvent.prototype, 'code');
  if (codeDesc && codeDesc.get) {
    const realCode = codeDesc.get;
    const typing = (t) => t && t.nodeType === 1 && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    Object.defineProperty(KeyboardEvent.prototype, 'code', { configurable: true, enumerable: true, get() {
      const c = realCode.call(this);
      if (!map || !this.isTrusted || !(c in map) || typing(this.target) || window.SCF_KEYS_RAW) return c;
      return map[c];
    } });
    window.SCF_REALCODE = (e) => realCode.call(e);
  } else window.SCF_REALCODE = (e) => e.code;
  const NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', CapsLock: 'Caps', Tab: 'Tab', Enter: 'Enter', Backspace: 'Bksp' };
  const name = (c) => NAMES[c] || (/^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^Numpad/.test(c) ? 'Num ' + c.slice(6) : c);
  window.SCF_KEYS = {
    LIST,
    get: bound,
    key: (id) => name(bound(id)),   // what to show for an action: 'W', 'Space', 'Shift' ...
    name,
    // bind an action to a real key; an action already on that key swaps onto this one's old key
    set(id, code) {
      if (!(id in DEF) || !code || code === 'Escape') return;
      const old = bound(id), k = Object.assign({}, st.keys);
      for (const a of LIST) if (a.id !== id && bound(a.id) === code) k[a.id] = old;
      k[id] = code;
      for (const a of LIST) if (k[a.id] === DEF[a.id]) delete k[a.id];
      SCF_SETTINGS.set('keys', k);
    },
    reset() { SCF_SETTINGS.set('keys', {}); },
    changed: () => Object.keys(st.keys).length > 0,
  };
})();
