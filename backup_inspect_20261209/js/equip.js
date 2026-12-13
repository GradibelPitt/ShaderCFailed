// Things you carry (装备). A plain script every game page loads after js/save.js, like js/sizegun.js.
// What you have is kept in the save slot (window.SCF_SAVE):
//   items        the ids you are carrying, in the order they were picked up: 'gun' (the size gun), 'socket' (power strip), 'pump' (air pump), 'rocket',
//                'grapple' (the grapple launcher: js/grapple.js, loaded from here; no way to find it yet, Admin settings > Unlock all items gives it)
//   itemSel      which of them is in your hand (an index into items)
//   pcPower      true once the power strip is plugged into the computer behind the level-select screen (js/hubpc.js)
//   castleFixed  (no longer used: the air pump does not stop the bounce house coming down any more; it only takes the rocket)
//   rocketTaken  true once the inflatable rocket has been carried out of the bounce house (js/bounce.js)
// With more than one thing, the mouse wheel changes which one is in your hand. Each scene decides what E does with it:
// the scene asks window.Equip.sel() and calls Equip.remove / Equip.say.
// The size gun is one of them too (it joins the list as soon as SCF_SAVE gun is set): its clicks (left smaller, right bigger) work only while it is in your hand (js/sizegun.js).
// What one thing looks like (ITEMS[id], or Equip.define(id, {...}) from another script, which also redraws the bar):
//   name   the words over the slots, in spaced capitals ('Size gun')
//   icon   the picture: the inside of an <svg viewBox="0 0 40 40">, drawn as lines in currentColor (stroke 2, round ends, no fill unless
//          you give one), like the slots in the final boss fight. Only this is needed for a new thing.
//   hint   optional short line under the name (what the keys do with it)
//   svg    the old way (a coloured picture in a 42 x 40 box): still drawn, washed to grey so it sits with the rest
// The bar is always in the lower right corner (the health bar has the lower left). Its look comes from js/hudtheme.js (loaded from here).
'use strict';
(function () {
  const S = () => window.SCF_SAVE;
  const ITEMS = {
    grapple: { name: 'Grapple launcher', icon: '<rect x="4" y="17" width="18" height="8" rx="2"/><path d="M8 25l-2 9h5l2-9"/><path d="M22 21h6"/><path d="M28 21c3 0 5-2 5-5M28 21c3 0 5 2 5 5M28 21h8"/><path d="M13 17c2-7 10-11 19-9" stroke-dasharray="2 3" opacity=".55"/>' },
    watch: { name: 'Pocket watch', icon: '<circle cx="20" cy="23" r="12"/><path d="M20 11V8M17 6h6"/><path d="M20 23v-7M20 23l5 3"/><path d="M20 13.5v1.5M29.5 23H28M20 32.5V31M10.5 23H12" opacity=".6"/>' },   // from the stand at the bottom of Relay 0417 (js/satellite.js); the final fight's time stop needs it (js/finalboss.js)
    fuse: { name: 'Relay fuse', icon: '<rect x="13" y="9" width="14" height="22" rx="3"/><path d="M15 9V5h10v4M15 31v4h10v-4"/><path d="M21 13l-3 7h5l-3 7"/>' },   // the last broadcast fuse out of Relay 0417 (js/satellite.js)
    gun: { name: 'Size gun', icon: '<rect x="4" y="14" width="22" height="9" rx="3"/><path d="M9 23l-2 10h6l2-10"/><path d="M26 15l6-4v16l-6-4"/><path d="M35 15a5 5 0 0 1 0 8"/><path d="M37.5 12a9 9 0 0 1 0 14" opacity=".55"/><path d="M9 18.5h9" opacity=".5"/>' },
    socket: { name: 'Power strip', icon: '<rect x="8" y="14" width="28" height="12" rx="2"/><g fill="currentColor" stroke="none"><rect x="12" y="18" width="3" height="4"/><rect x="18.5" y="18" width="3" height="4"/><rect x="25" y="18" width="3" height="4"/><rect x="31" y="17.5" width="2.5" height="5" opacity=".6"/></g><path d="M8 20C3 20 3 32 10 32h8"/><rect x="18" y="29.5" width="5" height="5" rx="1"/>' },
    pump: { name: 'Air pump', icon: '<path d="M12 6h16M20 6v6"/><rect x="16" y="12" width="8" height="20" rx="1.5"/><path d="M10 34h20M20 32v2"/><path d="M24 28c7 0 9-6 7-12"/><circle cx="20" cy="20" r="1.8" fill="currentColor" stroke="none" opacity=".6"/>' },
    rocket: { name: 'Inflatable rocket', icon: '<path d="M20 4c6 5 8 13 6 23H14C12 17 14 9 20 4z"/><circle cx="20" cy="17" r="3"/><path d="M14 22l-5 8 5-1M26 22l5 8-5-1"/><path d="M17 30l3 6 3-6" opacity=".55"/>' },
  };
  function list() {
    const s = S(); let v = s && s.get('items'); v = Array.isArray(v) ? v.filter((id) => ITEMS[id]) : [];
    if (s && s.get('gun') && !v.includes('gun')) { v.push('gun'); s.set('items', v.slice()); s.set('itemSel', v.length - 1); }   // the size gun was just found (or found before there was a list): it is in your hand
    return v;
  }
  const save = (items, sel) => { const s = S(); if (!s) return; s.set('items', items.slice()); s.set('itemSel', sel); };
  const selIndex = () => { const n = list().length, s = S(), i = (s && s.get('itemSel')) | 0; return n ? ((i % n) + n) % n : -1; };
  function sel() { const l = list(), i = selIndex(); return i < 0 ? null : l[i]; }
  function has(id) { return list().includes(id); }
  function add(id) { if (!ITEMS[id]) return false; const l = list(); if (l.includes(id)) return false; l.push(id); save(l, l.length - 1); refresh(); flash(); return true; }   // a new thing goes straight into your hand
  function remove(id) { const l = list(), i = l.indexOf(id); if (i < 0) return false; const cur = selIndex(); l.splice(i, 1); save(l, Math.max(0, Math.min(cur > i ? cur - 1 : cur, l.length - 1))); refresh(); return true; }
  function cycle(d) { const l = list(); if (l.length < 2) return; save(l, (selIndex() + d + l.length) % l.length); refresh(); tick(); }

  // the little cards in the corner, a line of words, and the E above whatever you are looking at
  let hud = null, toast = null, prompt = null, toastT = 0;
  function build() {
    if (hud || !document.body) return;
    const st = document.createElement('style');
    st.textContent = "#equip{position:fixed;right:28px;bottom:24px;z-index:8;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none;user-select:none;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)}"
      + "#equip[hidden]{display:none}#equip .row{display:flex;gap:8px;align-items:flex-end}"
      + "#equip .it{position:relative;width:52px;height:52px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,230,220,.12);background:rgba(10,8,10,.35);color:#e8dcd8;transition:border-color .15s,box-shadow .15s}"
      + "#equip .it svg{display:block;overflow:visible;opacity:.45;transition:opacity .15s}#equip .it.on{border-color:rgba(255,230,220,.6)}#equip .it.on svg{opacity:1}"
      + "#equip .it.old svg{filter:grayscale(1) brightness(1.8) contrast(.8)}"
      + "#equip .lab{text-align:right;font:400 15px/1 'Times New Roman',Georgia,serif;letter-spacing:.22em;text-transform:uppercase;white-space:nowrap}"
      + "#equip .lab small{display:block;margin-top:6px;font:400 11px/1.2 'Segoe UI',system-ui,sans-serif;letter-spacing:.14em;text-transform:none;opacity:.6}"
      + "#equip.pop .it.on{animation:eq_pop .4s ease-out}@keyframes eq_pop{0%{border-color:#fff;box-shadow:0 0 16px rgba(255,235,230,.55)}100%{box-shadow:0 0 0 rgba(255,235,230,0)}}"
      + "#eqsay{position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:9;max-width:80vw;padding:10px 56px;background:linear-gradient(90deg,transparent,rgba(0,0,0,.38) 25%,rgba(0,0,0,.38) 75%,transparent);color:#e8dcd8;font:400 15px/1.4 'Segoe UI',system-ui,sans-serif;letter-spacing:.12em;text-align:center;text-shadow:0 0 6px rgba(0,0,0,.9);pointer-events:none;opacity:0;transition:opacity .3s}"
      + "#eqp{position:fixed;left:0;top:0;z-index:8;display:none;pointer-events:none;transform:translate(-50%,-140%);font:600 15px/1 'Segoe UI',system-ui,sans-serif}"
      + "#eqp b{display:block;min-width:16px;padding:6px 8px;text-align:center;border:1px solid rgba(255,230,220,.6);background:rgba(10,8,10,.55);color:#fff;text-shadow:0 0 4px #000;box-shadow:0 0 12px rgba(255,235,230,.18);animation:eq_key 1.4s ease-in-out infinite}"
      + "@keyframes eq_key{50%{border-color:rgba(255,240,235,.95);box-shadow:0 0 16px rgba(255,235,230,.35)}}";
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'equip'; hud.hidden = true; document.body.appendChild(hud);
    toast = document.createElement('div'); toast.id = 'eqsay'; document.body.appendChild(toast);
    prompt = document.createElement('div'); prompt.id = 'eqp'; prompt.innerHTML = '<b>E</b>'; document.body.appendChild(prompt);
  }
  function refresh() {
    build(); if (window.SizeGun && !refresh.inner) { refresh.inner = true; try { window.SizeGun.refresh(); } catch (e) {} refresh.inner = false; } if (!hud) return;
    const l = list(), i = selIndex(); hud.hidden = !l.length; if (!l.length) { hud.innerHTML = ''; hud._h = ''; return; }
    const it = ITEMS[l[i]], sub = [it.hint, l.length > 1 ? 'Scroll to switch' : ''].filter(Boolean).join(' \u00b7 ');
    const h = '<div class="lab">' + it.name + (sub ? '<small>' + sub + '</small>' : '') + '</div><div class="row">' + l.map((id, k) => '<div class="it' + (k === i ? ' on' : '') + (ITEMS[id].icon ? '' : ' old') + '">' + iconSvg(ITEMS[id]) + '</div>').join('') + '</div>';
    if (hud._h !== h) { hud._h = h; hud.innerHTML = h; }
  }
  function iconSvg(it) {
    if (it.icon) return '<svg width="34" height="34" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + it.icon + '</svg>';
    return '<svg width="40" height="38" viewBox="' + (it.vb || '0 0 42 40') + '" aria-hidden="true">' + (it.svg || '') + '</svg>';
  }
  function define(id, def) { if (!id || !def) return; ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (!ITEMS[id].name) ITEMS[id].name = id; refresh(); }
  function flash() { if (!hud) return; hud.classList.remove('pop'); void hud.offsetWidth; hud.classList.add('pop'); }
  let ac = null;
  function tick() { try { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); } if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 660; g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.08); } catch (e) { /* sound is optional */ } flash(); }
  function say(text, sec) {
    build(); if (!toast) return; toast.textContent = text; toast.style.opacity = text ? '1' : '0'; toastT = text ? (sec || 3) : 0;
    clearTimeout(say.t); if (text) say.t = setTimeout(() => { toast.style.opacity = '0'; }, toastT * 1000);
  }
  function showPrompt(x, y) { build(); if (!prompt) return; if (x === null || x === undefined) { prompt.style.display = 'none'; return; } prompt.style.display = 'block'; prompt.style.left = x + 'px'; prompt.style.top = y + 'px'; }

  let wheelAt = 0;   // a trackpad sends a stream of small wheel events: one step per flick
  addEventListener('wheel', (e) => { if (e.ctrlKey || list().length < 2 || Math.abs(e.deltaY) < 4) return; const t = performance.now(); if (t - wheelAt < 220) { wheelAt = t; return; } wheelAt = t; cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  window.Equip = { ITEMS, define, list, has, add, remove, sel, cycle, say, prompt: showPrompt, refresh };
  // the grapple launcher's own script, beside this one (every page that carries things loads this file)
  if (!document.querySelector('script[src$="js/grapple.js"]')) { const g = document.createElement('script'); g.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'grapple.js') : 'js/grapple.js'); document.head.appendChild(g); }
  // the pocket watch's time stop and rewind (js/watch.js), beside this file too: scenes that join it show its two slots
  if (!window.SCF_WATCH && !document.querySelector('script[src*="js/watch.js"]')) { const w = document.createElement('script'); w.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'watch.js') : 'js/watch.js'); document.head.appendChild(w); }
  // the shared look of every level's on-screen bits (js/hudtheme.js), beside this file too
  if (!document.querySelector('script[src*="js/hudtheme.js"]')) { const h = document.createElement('script'); h.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'hudtheme.js') : 'js/hudtheme.js'); document.head.appendChild(h); }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', refresh); else refresh();
})();
