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
// The size gun is one of them too (it joins the list as soon as SCF_SAVE gun is set): its right click (flips big / small) work only while it is in your hand (js/sizegun.js).
// What one thing looks like (ITEMS[id], or Equip.define(id, {...}) from another script, which also redraws the bar):
//   name   the words over the slots, in spaced capitals ('Size gun')
//   icon   the picture: the inside of an <svg viewBox="0 0 40 40">, drawn as lines in currentColor (stroke 2, round ends, no fill unless
//          you give one), like the slots in the final boss fight. Only this is needed for a new thing.
//   hint   optional short line under the name (what the keys do with it)
//   svg    the old way (a coloured picture in a 42 x 40 box): still drawn, washed to grey so it sits with the rest
// The bar is always in the lower right corner (the health bar has the lower left). Its look comes from js/hudtheme.js (loaded from here).
// Picking a thing up (Equip.add) shows it up close first (js/inspect.js, loaded from here: it flies to your face and turns, E takes it);
// Equip.add(id, { from: obj3d or at: {x,y,z}, camera }) says where it flies from, { quiet: true } skips that (Admin, test starts).
// I looks at the thing in your hand again.
// The left hand (SCF_SAVE itemL, 2026-12-09): things that are seldom used (left: true below: the power strip, the air pump, the rocket,
// ) can be put in the left hand from the G book's Equipment box (js/gmenu.js). The wheel then switches only the right hand;
// sel() is the right hand, left() the left one, holding(id) either. Scenes that only need a thing to be in a hand ask holding(id).
'use strict';
(function () {
  const S = () => window.SCF_SAVE;
  const ITEMS = {
    grapple: { name: 'Grapple launcher', icon: '<g transform="translate(8.5 1.5) scale(1.95)" shape-rendering="crispEdges" stroke="none"><path fill="currentColor" d="M0 0h1v1h-1zM0 1h1v1h-1zM1 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM0 3h1v1h-1zM3 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM0 5h1v1h-1zM5 5h1v1h-1zM0 6h1v1h-1zM6 6h1v1h-1zM0 7h1v1h-1zM7 7h1v1h-1zM0 8h1v1h-1zM8 8h1v1h-1zM0 9h1v1h-1zM9 9h1v1h-1zM0 10h1v1h-1zM10 10h1v1h-1zM0 11h1v1h-1zM7 11h1v1h-1zM8 11h1v1h-1zM9 11h1v1h-1zM10 11h1v1h-1zM11 11h1v1h-1zM0 12h1v1h-1zM4 12h1v1h-1zM7 12h1v1h-1zM0 13h1v1h-1zM3 13h1v1h-1zM4 13h1v1h-1zM7 13h1v1h-1zM0 14h1v1h-1zM2 14h1v1h-1zM5 14h1v1h-1zM8 14h1v1h-1zM0 15h1v1h-1zM1 15h1v1h-1zM5 15h1v1h-1zM8 15h1v1h-1zM0 16h1v1h-1zM6 16h1v1h-1zM9 16h1v1h-1zM6 17h1v1h-1zM9 17h1v1h-1zM7 18h1v1h-1zM8 18h1v1h-1z"/><path fill="#fff" d="M1 2h1v1h-1zM1 3h1v1h-1zM2 3h1v1h-1zM1 4h1v1h-1zM2 4h1v1h-1zM3 4h1v1h-1zM1 5h1v1h-1zM2 5h1v1h-1zM3 5h1v1h-1zM4 5h1v1h-1zM1 6h1v1h-1zM2 6h1v1h-1zM3 6h1v1h-1zM4 6h1v1h-1zM5 6h1v1h-1zM1 7h1v1h-1zM2 7h1v1h-1zM3 7h1v1h-1zM4 7h1v1h-1zM5 7h1v1h-1zM6 7h1v1h-1zM1 8h1v1h-1zM2 8h1v1h-1zM3 8h1v1h-1zM4 8h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM1 9h1v1h-1zM2 9h1v1h-1zM3 9h1v1h-1zM4 9h1v1h-1zM5 9h1v1h-1zM6 9h1v1h-1zM7 9h1v1h-1zM8 9h1v1h-1zM1 10h1v1h-1zM2 10h1v1h-1zM3 10h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM8 10h1v1h-1zM9 10h1v1h-1zM1 11h1v1h-1zM2 11h1v1h-1zM3 11h1v1h-1zM4 11h1v1h-1zM5 11h1v1h-1zM6 11h1v1h-1zM1 12h1v1h-1zM2 12h1v1h-1zM3 12h1v1h-1zM5 12h1v1h-1zM6 12h1v1h-1zM1 13h1v1h-1zM2 13h1v1h-1zM5 13h1v1h-1zM6 13h1v1h-1zM1 14h1v1h-1zM6 14h1v1h-1zM7 14h1v1h-1zM6 15h1v1h-1zM7 15h1v1h-1zM7 16h1v1h-1zM8 16h1v1h-1zM7 17h1v1h-1zM8 17h1v1h-1z"/></g>' },   // the old desktop arrow pointer in pixels, like its 3D model (js/pixcursor.js)
    watch: { name: 'Pocket watch', icon: '<circle cx="20" cy="23" r="12"/><path d="M20 11V8M17 6h6"/><path d="M20 23v-7M20 23l5 3"/><path d="M20 13.5v1.5M29.5 23H28M20 32.5V31M10.5 23H12" opacity=".6"/>' },   // from the stand at the bottom of Relay 0417 (js/satellite.js); the final fight's time stop needs it (js/finalboss.js)
    gun: { name: 'Size gun', icon: '<rect x="4" y="14" width="22" height="9" rx="3"/><path d="M9 23l-2 10h6l2-10"/><path d="M26 15l6-4v16l-6-4"/><path d="M35 15a5 5 0 0 1 0 8"/><path d="M37.5 12a9 9 0 0 1 0 14" opacity=".55"/><path d="M9 18.5h9" opacity=".5"/>' },
    socket: { name: 'Power strip', left: true, icon: '<rect x="8" y="14" width="28" height="12" rx="2"/><g fill="currentColor" stroke="none"><rect x="12" y="18" width="3" height="4"/><rect x="18.5" y="18" width="3" height="4"/><rect x="25" y="18" width="3" height="4"/><rect x="31" y="17.5" width="2.5" height="5" opacity=".6"/></g><path d="M8 20C3 20 3 32 10 32h8"/><rect x="18" y="29.5" width="5" height="5" rx="1"/>' },
    pump: { name: 'Air pump', left: true, icon: '<path d="M12 6h16M20 6v6"/><rect x="16" y="12" width="8" height="20" rx="1.5"/><path d="M10 34h20M20 32v2"/><path d="M24 28c7 0 9-6 7-12"/><circle cx="20" cy="20" r="1.8" fill="currentColor" stroke="none" opacity=".6"/>' },
    ballgun: { name: 'Ball launcher', icon: '<path d="M4 8l12 6v8L4 28z"/><path d="M16 18h6c3 0 4 2 4 4v2"/><rect x="22" y="22" width="14" height="11" rx="2"/><path d="M25 22v-4h8v4"/><circle cx="31" cy="28" r="1.8" fill="currentColor" stroke="none" opacity=".6"/>' },   // (user 2026-12-14) a vacuum cleaner with a funnel head: sucks up pool balls, fires them (js/ballgun.js); on the deck of the PS2 mirror pool
    none: { name: 'Empty hand', icon: '<path d="M11 11l18 18M29 11L11 29" stroke-width="3"/>' },   // (user 2026-12-14) the right hand's last stop on the wheel: nothing in it. Never in items; sel() is null there
    rocket: { name: 'Inflatable rocket', left: true, icon: '<path d="M20 4c6 5 8 13 6 23H14C12 17 14 9 20 4z"/><circle cx="20" cy="17" r="3"/><path d="M14 22l-5 8 5-1M26 22l5 8-5-1"/><path d="M17 30l3 6 3-6" opacity=".55"/>' },
  };
  if (window.SCF_BOOK) for (const k in ITEMS) window.SCF_BOOK.bindItem(k, ITEMS[k]);   // names: source/book/00_items/text.js (user 2026-12-16)
  // A page can carry things of its own that are not kept in the save (Equip.scene, 2026-12-13: the Black Tower's pistol sits in the bar
  // beside the pocket watch, the wheel or 1 2 3 switch them): scene.items() its own ids (first in the bar), scene.only the saved ids
  // that show here (others stay in the save, unseen). Which one is in hand there is kept on the page, not in the save; no left hand.
  let SC = null, scSel = 0;
  function list() {
    if (SC) { let own = []; try { own = (SC.items() || []).filter((id) => ITEMS[id]); } catch (e) {} return own.concat(hands().filter((id) => SC.only.includes(id) && !own.includes(id))); }
    return hands();
  }
  function saved() {
    const s = S(); let v = s && s.get('items'); v = Array.isArray(v) ? v.filter((id) => ITEMS[id]) : [];
    if (s && s.get('gun') && !v.includes('gun')) { v.push('gun'); s.set('items', v.slice()); const L = s.get('itemL'); s.set('itemSel', v.filter((id) => id !== L).length - 1); }   // the size gun was just found (or found before there was a list): it is in your hand
    return v;
  }
  // Admin settings > Unlock all items (SCF_SAVE allItems, redone 2026-12-13, user: only put them in the hands, leave every scene as it was):
  // these are carried on top of items while it is on, never written into items or any other save key, so each scene still has its own
  // pickup where it lies (Equip.found), and the story, the objectives and the achievements do not move. Turned off, only these go.
  const ADMIN = ['gun', 'socket', 'pump', 'rocket', 'grapple', 'watch', 'ballgun'];
  function carried() { const v = saved(), s = S(); if (s && s.get('allItems')) for (const id of ADMIN) if (ITEMS[id] && !v.includes(id)) v.push(id); return v; }
  (function () { const s = S(), g = s && s.get('adminItems'); if (!Array.isArray(g) || !g.length) return; let v = s.get('items'); v = Array.isArray(v) ? v.filter((id) => !g.includes(id)) : []; s.set('items', v); if (g.includes('gun')) s.set('gun', false); s.set('adminItems', []); })();
  (function () { const s = S(); if (!s) return; const v = s.get('items'), p = s.get('itemPack'); if (Array.isArray(v) && v.includes('fuse')) s.set('items', v.filter((id) => id !== 'fuse')); if (Array.isArray(p) && p.includes('fuse')) s.set('itemPack', p.filter((id) => id !== 'fuse')); if (s.get('itemL') === 'fuse') s.set('itemL', null); })();   // the Relay fuse is no longer an item (user 2026-12-16): old saves drop it   // saves from the old Admin, which wrote what it gave into items (and gun): take those back out, the layer above carries them now
  // itemSel is an index into the things in the right hand's turn (all of them but the one in the left hand)
  function left() { if (SC) return null; const s = S(), id = s && s.get('itemL'); return id && ITEMS[id] && ITEMS[id].left && list().includes(id) ? id : null; }
  const rlist = () => { const L = left(), l = list().filter((id) => id !== L && id !== 'none'); return l.length ? l.concat(['none']) : l; };   // + the empty hand, last (old itemSel indices keep their thing)
  const selIndex = () => { const n = rlist().length, s = S(), i = SC ? scSel : (s && s.get('itemSel')) | 0; return n ? ((i % n) + n) % n : -1; };
  function sel() { const l = rlist(), i = selIndex(); return i < 0 || l[i] === 'none' ? null : l[i]; }
  // Hands and backpack (user 2026-12-13: an inventory beside the G book, choose what the hands hold, the rest in the backpack, at most 7 in
  // the hands): SCF_SAVE itemPack = the ids put in the backpack. list() / the bar / the wheel / holding() only see the hands; has() is
  // everything you own (backpack too), all() the same in order, pack() the backpack, stow(id) / draw(id) move one, HANDS the limit.
  const HANDS = 7;
  function packIds() { const s = S(), p = s && s.get('itemPack'); return Array.isArray(p) ? p : []; }
  function hands() { const p = packIds(); return carried().filter((id) => !p.includes(id)).slice(0, HANDS); }
  function pack() { const h = hands(); return carried().filter((id) => !h.includes(id)); }
  function stow(id) {
    if (SC || !hands().includes(id)) return false; const s = S(); if (!s) return false; const L = left(), cur = sel();
    s.set('itemPack', packIds().filter((x) => x !== id).concat([id])); if (L === id) s.set('itemL', null);
    if (cur && cur !== id) pointAt(cur); else s.set('itemSel', 0); refresh(); tick(); return true;
  }
  function draw(id) {
    if (SC || !pack().includes(id)) return false; if (hands().length >= HANDS) return false; const s = S(); if (!s) return false; const cur = sel();
    s.set('itemPack', packIds().filter((x) => x !== id)); if (cur) pointAt(cur); refresh(); tick(); return true;
  }
  function has(id) { return carried().includes(id); }   // yours (found, or from Admin), in a hand or in the backpack
  function found(id) { return saved().includes(id); }   // really picked up in the world: what a scene asks before it hides its own pickup
  function holding(id) { return sel() === id || left() === id; }
  function pointAt(id) { if (SC) { const j = rlist().indexOf(id); if (j >= 0) scSel = j; return; } const s = S(); if (!s) return; const i = rlist().indexOf(id); s.set('itemSel', Math.max(0, i)); }   // the right hand takes this one (or the first)
  function add(id, opts) {   // a new thing goes straight into your right hand (after a look at it, js/inspect.js)
    if (!ITEMS[id]) return false; const l = saved(); if (l.includes(id)) return false; const was = carried().includes(id), full = !was && hands().length >= HANDS; l.push(id); const s = S(); if (s) { s.set('items', l.slice()); const p = packIds(); if (full && !p.includes(id)) s.set('itemPack', p.concat([id])); else if (!was && p.includes(id)) s.set('itemPack', p.filter((x) => x !== id)); } if (hands().includes(id)) pointAt(id);   // hands full: into the backpack (one Admin already gave stays where you put it)
    const I = window.SCF_INSPECT; if (I && !(opts && opts.quiet) && I.ITEMS[id]) { I.pickup(id, Object.assign({}, opts, { onTaken: () => { refresh(); flash(); if (opts && opts.onTaken) opts.onTaken(); } })); refresh(); return true; }
    refresh(); flash(); return true;
  }
  function remove(id) {
    const l = saved(), i = l.indexOf(id); if (i < 0) return false; const s = S(); if (!s) return false;
    const L = left(), cur = sel(); l.splice(i, 1); s.set('items', l.slice()); if (L === id) s.set('itemL', null); if (packIds().includes(id)) s.set('itemPack', packIds().filter((x) => x !== id));
    if (cur && cur !== id) pointAt(cur); else { const n = rlist().length; s.set('itemSel', Math.max(0, Math.min(selIndex(), n - 1))); }
    refresh(); return true;
  }
  function cycle(d) { const l = rlist(); if (l.length < 2) return; const k = (selIndex() + d + l.length) % l.length; if (SC) scSel = k; else { const s = S(); if (s) s.set('itemSel', k); } refresh(); tick(); }
  function scene(o) { SC = o ? { items: o.items || (() => []), only: o.only || [] } : null; scSel = 0; if (o && o.sel) { const j = rlist().indexOf(o.sel); if (j >= 0) scSel = j; } refresh(); }
  addEventListener('keydown', (e) => {   // (a page's own bar: 1 2 3 take the slots)
    if (!SC || e.repeat || !/^Digit[1-9]$/.test(e.code) || (window.SCF_G && window.SCF_G.isOpen && window.SCF_G.isOpen())) return;
    const j = +e.code.slice(5) - 1, l = rlist(); if (j < l.length && j !== selIndex()) { scSel = j; refresh(); tick(); }
  });
  function setLeft(id) {   // put a thing in the left hand (null: empty it); what was in the right hand stays there if it can
    const s = S(); if (!s) return false; const cur = sel();
    if (id && (!ITEMS[id] || !ITEMS[id].left || !has(id))) return false; if (id && !hands().includes(id) && !draw(id)) return false;
    s.set('itemL', id || null); if (cur && cur !== id) pointAt(cur); else pointAt(rlist()[0]);
    refresh(); tick(); return true;
  }
  function setRight(id) { if (id === 'none' || !id) { if (SC || !rlist().length) return false; pointAt('none'); refresh(); tick(); return true; } if (!has(id)) return false; if (!hands().includes(id) && !draw(id)) return false; if (left() === id) { const s = S(); if (s) s.set('itemL', null); } pointAt(id); refresh(); tick(); return true; }

  // the little cards in the corner, a line of words, and the E above whatever you are looking at
  let hud = null, toast = null, prompt = null, toastT = 0;
  function build() {
    if (hud || !document.body) return;
    const st = document.createElement('style');
    st.textContent = "#equip{position:fixed;right:28px;bottom:24px;z-index:8;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none;user-select:none;font-family:'Segoe UI',system-ui,sans-serif;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9)}"
      + "#equip[hidden]{display:none}#equip .row{display:flex;gap:8px;align-items:flex-end}"
      + "#equip{transition:opacity .6s ease}#equip.idle{opacity:0!important;transition:opacity 1.2s ease}"
      + "#equip .it{position:relative;width:52px;height:52px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,230,220,.12);background:rgba(10,8,10,.35);color:#e8dcd8;transition:border-color .15s,box-shadow .15s}"
      + "#equip .it svg{display:block;overflow:visible;opacity:.45;transition:opacity .15s}#equip .it.on{border-color:rgba(255,230,220,.6)}#equip .it.on svg{opacity:1}"
      + "#equip .it.old svg{filter:grayscale(1) brightness(1.8) contrast(.8)}"
      + "#equip .lab .kb{float:right;margin:0 0 0 10px;font:600 10px/1 'Segoe UI',system-ui,sans-serif;padding:2px 4px;border:1px solid currentColor;opacity:.7}"
      + "#equip .it.lh{border-color:rgba(255,230,220,.35)}#equip .it.lh svg{opacity:.85}#equip .hk{position:absolute;left:3px;top:2px;font:600 10px/1 'Segoe UI',system-ui,sans-serif;opacity:.7}#equip .sep{display:block;width:1px;height:40px;margin:0 4px;background:rgba(255,230,220,.25)}"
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
    const all = list(), L = left(), l = rlist(), i = selIndex(); hud.hidden = !all.length; if (!all.length) { hud.innerHTML = ''; hud._h = ''; return; }
    // (2026-12-10, user: no piles of words) just the name, and a key cap for looking closer; the slots show the rest
    const it = l.length ? ITEMS[l[i]] : null, look = !!(window.SCF_INSPECT && it && window.SCF_INSPECT.ITEMS[l[i]]);
    const h = '<div class="lab">' + (it ? it.name : '-') + (look ? '<b class="kb" title="Look closer">I</b>' : '') + '</div><div class="row">'
      + (L ? '<div class="it lh' + (ITEMS[L].icon ? '' : ' old') + '"><b class="hk">L</b>' + iconSvg(ITEMS[L]) + '</div><i class="sep"></i>' : '')
      + l.map((id, k) => '<div class="it' + (k === i ? ' on' : '') + (ITEMS[id].icon ? '' : ' old') + '">' + iconSvg(ITEMS[id]) + '</div>').join('') + '</div>';
    if (hud._h !== h) { hud._h = h; hud.innerHTML = h; wake(); }
  }
  function iconSvg(it) {
    if (it.icon) return '<svg width="34" height="34" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + it.icon + '</svg>';
    return '<svg width="40" height="38" viewBox="' + (it.vb || '0 0 42 40') + '" aria-hidden="true">' + (it.svg || '') + '</svg>';
  }
  function define(id, def) { if (!id || !def) return; ITEMS[id] = Object.assign(ITEMS[id] || {}, def); if (!ITEMS[id].name) ITEMS[id].name = id; if (window.SCF_BOOK) window.SCF_BOOK.bindItem(id, ITEMS[id]); refresh(); }
  function flash() { if (!hud) return; wake(); hud.classList.remove('pop'); void hud.offsetWidth; hud.classList.add('pop'); }
  // (user 2026-12-14) the bar fades away after IDLE seconds with nothing done with the things you carry, and comes back on the wheel,
  // on using one (E, a mouse button), on picking one up or switching hands. Only the bar: the watch's slots and the hint tags stay as they are.
  const IDLE = 4;
  function wake() { if (!hud) return; hud.classList.remove('idle'); clearTimeout(wake.t); wake.t = setTimeout(() => { if (hud) hud.classList.add('idle'); }, IDLE * 1000); }
  addEventListener('mousedown', (e) => { if (e.button === 0 || e.button === 2) wake(); }, true);
  addEventListener('keydown', (e) => { if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyI')) wake(); }, true);
  let ac = null;
  function tick() { try { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); } if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 660; g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.08); } catch (e) { /* sound is optional */ } flash(); }
  function say(text, sec) {
    if (text && window.SCF_INSPECT && window.SCF_INSPECT.busy()) { window.SCF_INSPECT.after(() => say(text, sec)); return; }   // after the look at a thing just picked up
    build(); if (!toast) return; toast.textContent = text; toast.style.opacity = text ? '1' : '0'; toastT = text ? (sec || 3) : 0;
    clearTimeout(say.t); if (text) say.t = setTimeout(() => { toast.style.opacity = '0'; }, toastT * 1000);
  }
  function showPrompt(x, y) { build(); if (!prompt) return; if (x === null || x === undefined) { prompt.style.display = 'none'; return; } prompt.style.display = 'block'; prompt.style.left = x + 'px'; prompt.style.top = y + 'px'; }

  let wheelAt = 0;   // a trackpad sends a stream of small wheel events: one step per flick
  addEventListener('wheel', (e) => { if (e.ctrlKey || rlist().length < 2 || Math.abs(e.deltaY) < 4) return; const t = performance.now(); if (t - wheelAt < 220) { wheelAt = t; return; } wheelAt = t; cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  window.Equip = { ITEMS, define, list, all: carried, pack, stow, draw, HANDS, has, found, add, remove, sel, left, holding, setLeft, setRight, cycle, scene, say, prompt: showPrompt, refresh };
  // the aiming dot (user 2026-12-14): no crosshair outside combat, except a small dot in the middle while the grapple or the size gun is in a hand
  // and the view is captured. Combat pages (Black Tower, sewer, final boss) keep their own crosshairs and get none of this.
  if (!/(blacktower|sewer|finalboss)\.html/i.test(location.pathname)) {
    let aimEl = null;
    setInterval(() => {
      const on = !!document.pointerLockElement && (holding('grapple') || holding('gun'));
      if (!aimEl) { if (!on || !document.body) return; aimEl = document.createElement('div'); aimEl.id = 'scfAim'; aimEl.style.cssText = 'position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,235,230,.6);box-shadow:0 0 3px rgba(0,0,0,.8);pointer-events:none;z-index:6;display:none'; document.body.appendChild(aimEl); }
      aimEl.style.display = on ? 'block' : 'none';
    }, 100);
  }
  // the grapple launcher's look, a 3D pixel arrow pointer (js/pixcursor.js), beside this file too: inspect, grapple and the scenes build it
  if (!window.SCF_PIXCURSOR && !document.querySelector('script[src*="js/pixcursor.js"]')) { const c = document.createElement('script'); c.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'pixcursor.js') : 'js/pixcursor.js'); document.head.appendChild(c); }
  // the grapple launcher's own script, beside this one (every page that carries things loads this file)
  if (!document.querySelector('script[src$="js/grapple.js"]')) { const g = document.createElement('script'); g.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'grapple.js') : 'js/grapple.js'); document.head.appendChild(g); }
  // the ball launcher's own script (js/ballgun.js), beside this one
  if (!window.SCF_BALLGUN && !document.querySelector('script[src*="js/ballgun.js"]')) { const b = document.createElement('script'); b.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'ballgun.js') : 'js/ballgun.js'); document.head.appendChild(b); }
  // the pocket watch's time stop and rewind (js/watch.js), beside this file too: scenes that join it show its two slots
  if (!window.SCF_WATCH && !document.querySelector('script[src*="js/watch.js"]')) { const w = document.createElement('script'); w.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'watch.js') : 'js/watch.js'); document.head.appendChild(w); }
  // looking at things up close, and the left hand (js/inspect.js), beside this file too
  if (!window.SCF_INSPECT && !document.querySelector('script[src*="js/inspect.js"]')) { const n = document.createElement('script'); n.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'inspect.js') : 'js/inspect.js'); document.head.appendChild(n); }
  // the shared look of every level's on-screen bits (js/hudtheme.js), beside this file too
  if (!document.querySelector('script[src*="js/hudtheme.js"]')) { const h = document.createElement('script'); h.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/equip\.js(\?.*)?$/, 'hudtheme.js') : 'js/hudtheme.js'); document.head.appendChild(h); }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', refresh); else refresh();
})();
