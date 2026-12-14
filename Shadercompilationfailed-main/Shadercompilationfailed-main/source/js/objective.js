/* Objective hint: a small old-school warning dialog on the left that says what to do next.
   Shared by any page that wants it (plain script, load it before the scene script).
     SCF_OBJ('Go to the elevator')            show / change the objective
     SCF_OBJ('Destroy the drones', '3 left')   with a second, smaller line
     SCF_OBJ(null)                             hide it (forgets the text)
     SCF_OBJ.hold(true|false)                  hide for a moment (cutscenes, death) and bring it back
     SCF_OBJ.done()                            tick it off, then it closes
     SCF_OBJ.tip('Tips', [['C', 'Dive']], 5000) a one-off tip in the same place: a key cap and one word per line, then it fades (the objective steps aside meanwhile)
                                               (a row can also be a plain string: one short line, no key cap). Tips show a small lightbulb, the objective its triangle.
   A new text "re-opens" the dialog and plays a short soft beep. English only. */
(function () {
  'use strict';
  if (window.SCF_OBJ) return;
  const css = document.createElement('style');
  css.textContent = `
.scf-obj{position:fixed;left:24px;top:30%;width:clamp(220px,19vw,290px);pointer-events:none;z-index:8;
  background:#c0c0c0;color:#000;padding:2px;box-sizing:border-box;
  border:2px solid;border-color:#fff #404040 #404040 #fff;box-shadow:inset -1px -1px #808080,inset 1px 1px #dfdfdf,3px 4px 0 rgba(0,0,0,.35);
  font:12px/1.35 Tahoma,Verdana,'Segoe UI',sans-serif;-webkit-font-smoothing:none;font-smooth:never;
  transform-origin:0 0;opacity:0;transform:scale(.92);transition:opacity .12s steps(3),transform .12s steps(3)}
.scf-obj.on{opacity:1;transform:none}
.scf-obj .t{display:flex;align-items:center;height:18px;padding:0 3px 0 5px;background:linear-gradient(90deg,#0a1f6e,#3d6fc4);color:#fff;font-weight:700;letter-spacing:.02em}
.scf-obj.idle .t{background:linear-gradient(90deg,#7b7b7b,#b4b4b4);color:#dcdcdc}
.scf-obj .t i{flex:1;font-style:normal}
.scf-obj .t s{display:block;width:12px;height:10px;background:#c0c0c0;border:1px solid;border-color:#fff #404040 #404040 #fff;
  color:#000;font:700 9px/9px Tahoma,sans-serif;text-align:center;text-decoration:none}
.scf-obj .b{display:flex;gap:10px;align-items:flex-start;padding:10px 10px 11px 8px}
.scf-obj svg{flex:none;width:32px;height:32px;shape-rendering:crispEdges;image-rendering:pixelated}
.scf-obj .m{padding-top:2px;min-width:0;overflow-wrap:break-word}
.scf-obj .m b{display:block;font-weight:700}
.scf-obj .m u{display:block;text-decoration:none;color:#333;margin-top:3px}
.scf-obj.ok .m b{text-decoration:line-through;color:#555}
.scf-tip{z-index:9;transition:opacity .5s,transform .12s steps(3)}
.scf-tip .m{display:flex;flex-direction:column;gap:6px;padding-top:4px}
.scf-tip .m span{display:flex;align-items:center;gap:9px;font-weight:700}
.scf-tip kbd{display:inline-block;min-width:22px;height:20px;padding:0 4px;box-sizing:border-box;text-align:center;font:700 12px/16px Tahoma,Verdana,sans-serif;
  background:#dfdfdf;border:2px solid;border-color:#fff #404040 #404040 #fff;box-shadow:1px 1px 0 #000}
.scf-obj.tipaside{visibility:hidden}
`;
  document.head.appendChild(css);
  // the yellow triangle, drawn in pixels (generic, no system icon)
  const ICON = '<svg viewBox="0 0 32 32" aria-hidden="true">' +
    '<polygon points="16,1 31,29 30,31 2,31 1,29" fill="#000"/>' +
    '<polygon points="16,4 28,28 4,28" fill="#ffd400"/>' +
    '<polygon points="16,4 17,6 6,27 4,28" fill="#fff36b"/>' +
    '<rect x="14" y="10" width="4" height="10" fill="#000"/><rect x="15" y="20" width="2" height="1" fill="#000"/>' +
    '<rect x="14" y="23" width="4" height="3" fill="#000"/></svg>';
  // the Tips box's lightbulb, in the same pixels (user, 2026-12-14: tips get a bulb, the objective keeps its triangle)
  const BULB = '<svg viewBox="0 0 32 32" aria-hidden="true">' +
    '<path d="M12 2h8v2h3v2h2v3h1v8h-1v2h-2v2h-2v3h-10v-3h-2v-2h-2v-2h-1v-8h1v-3h2v-2h3z" fill="#000"/>' +
    '<path d="M12 4h8v2h3v3h1v8h-1v2h-2v2h-2v3h-6v-3h-2v-2h-2v-2h-1v-8h1v-3h3z" fill="#fff36b"/>' +
    '<path d="M11 7h3v2h-2v5h-2v-5h1z" fill="#fff"/>' +
    '<path d="M14 12h1v1h2v-1h1v6h-1v-4h-2v4h-1z" fill="#c79a00"/>' +
    '<rect x="11" y="24" width="10" height="2" fill="#808080"/><rect x="11" y="26" width="10" height="1" fill="#000"/>' +
    '<rect x="12" y="27" width="8" height="2" fill="#a0a0a0"/><rect x="12" y="29" width="8" height="1" fill="#000"/><rect x="14" y="30" width="4" height="2" fill="#000"/></svg>';
  const el = document.createElement('div');
  el.className = 'scf-obj';
  el.setAttribute('role', 'status');
  el.innerHTML = '<div class="t"><i>Objective</i><s>x</s></div><div class="b">' + ICON + '<div class="m"><b></b><u></u></div></div>';
  const mainL = el.querySelector('.m b'), subL = el.querySelector('.m u');
  const mount = () => { if (!el.isConnected) document.body.appendChild(el); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  let text = null, sub = '', held = false, swapT = 0, idleT = 0;
  let AC = null;
  function beep() {   // two short square blips, quiet
    try {
      if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; AC = new C(); }
      if (AC.state !== 'running') { AC.resume(); if (AC.state !== 'running') return; }
      const t0 = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
      [[880, 0], [660, 0.09]].forEach(([f, d]) => {
        const o = AC.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(g);
        o.start(t0 + d); o.stop(t0 + d + 0.07);
      });
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.01); g.gain.setValueAtTime(0.035, t0 + 0.15); g.gain.linearRampToValueAtTime(0.0001, t0 + 0.18);
    } catch (e) { /* no sound is fine */ }
  }
  function paint() {
    mount();
    const show = !!text && !held;
    el.classList.toggle('on', show);
    // after 14 s on the same text the title bar greys, like an unfocused window
    clearTimeout(idleT); el.classList.remove('idle');
    if (show) idleT = setTimeout(() => el.classList.add('idle'), 14000);
  }
  function set(t, s) {
    t = t == null || t === '' ? null : String(t); s = s == null ? '' : String(s);
    if (t === text) { if (s !== sub) { sub = s; subL.textContent = s; } return; }   // same objective: only the small line changes
    const was = !!text && el.classList.contains('on');
    text = t; sub = s; el.classList.remove('ok');
    clearTimeout(swapT);
    if (!t) { paint(); return; }
    const put = () => { mainL.textContent = text; subL.textContent = sub; paint(); if (!held) beep(); };
    if (was) { el.classList.remove('on'); swapT = setTimeout(put, 160); }   // close, then a new dialog
    else put();
  }
  window.SCF_OBJ = set;
  set.hold = (h) => { h = !!h; if (h === held) return; held = h; paint(); };
  set.done = () => { if (!text) return; el.classList.add('ok'); clearTimeout(swapT); swapT = setTimeout(() => { text = null; paint(); }, 900); };
  set.get = () => text;
  set.el = el;
  // a short tip, once, in the objective's place
  let tipEl = null, tipT = 0;
  set.tip = (title, rows, ms) => {
    mount();
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'scf-obj scf-tip'; tipEl.setAttribute('role', 'status'); document.body.appendChild(tipEl); }
    tipEl.innerHTML = '<div class="t"><i></i><s>x</s></div><div class="b">' + BULB + '<div class="m"></div></div>';
    tipEl.querySelector('.t i').textContent = title || 'Tips';
    const m = tipEl.querySelector('.m');
    for (const row of rows || []) {
      if (typeof row === 'string') { const r = document.createElement('span'); r.textContent = row; m.appendChild(r); continue; }
      const [k, w] = row; const r = document.createElement('span'), kb = document.createElement('kbd'); kb.textContent = k; r.appendChild(kb); r.appendChild(document.createTextNode(w)); m.appendChild(r); }
    clearTimeout(tipT); el.classList.add('tipaside'); beep();
    requestAnimationFrame(() => tipEl.classList.add('on'));
    tipT = setTimeout(() => { tipEl.classList.remove('on'); tipT = setTimeout(() => el.classList.remove('tipaside'), 600); }, ms || 5000);
  };
  // a page can opt out with ?noobj
  if (/[?&#]noobj\b/.test(location.search + location.hash)) { set.hold(true); set.hold = () => {}; }
})();
