// Saves. Every page loads this first (a plain script, before the game's own), so window.SCF_SAVE is there for all of them.
// Everything lives in localStorage under one key (not cookies): any number of save slots, and which one is being played.
// The main menu (index.html) makes a new slot (New Game, existing ones are kept), picks the latest (Continue) or one from the list (Load Game),
// and deletes one from the list (after asking again). The list can also write saves out to a file and read them back in (exportSlots,
// importSlots): what comes in is always added as new slots, with new numbers, and never replaces a save that is already here.
// A game page opened directly, without the menu, plays the slot last chosen, or the latest one, or makes a first one if there are none.
// What a slot keeps:
//   scene      where to pick up: 'playroom' | 'level1' | 'level2' | 'hub' | 'moon' (each scene writes it when it starts)
//   li         which checkerboard maze (0 = the first) when scene is 'level1'
//   small      true while the player is shrunk (little stairs in the checkerboard rooms, or the size gun); every scene starts the player at this size
//   moons      how many moons have been picked up in the checkerboard rooms, all visits together
//   skyMoons   how many times the big moon has been pulled out of the sky
//   grate      true once the round mesh door low on the pool's deep-end wall has been opened (it stays open)
//   allLevels  true when Admin settings (G book > Settings > Admin settings) has unlocked every level for this save: the level-select hall's
//              screen then lists every place, and the G book's Level select button opens, visited or not
//   allItems   true when Admin settings has put every thing there is to carry in your hands; adminItems: the ids it gave (taken back when it is turned off)
//   ach        the achievements earned in this save (ids; js/achieve.js)
//   infHP      true while Admin settings' Unlimited health is on: no damage, no dying (ask window.SCF_INFHP())
//   noclip     true while Admin settings' Noclip / Free fly is on: through walls, no gravity (ask window.SCF_NOCLIP(); scenes move with SCF_FLY)
//   adminUsed  true once Admin settings has unlocked all levels in this save, even if it was turned off again
//   gun        true once the size gun (伸缩枪) at the end of the flooded passages behind the pool has been found (js/sizegun.js: right click flips big / small)
//   poolSlots  the slots behind the maze's small door filled with balls: bitmask 1 pink, 2 lime, 4 orange (js/poolflood.js); 7 = the lever is there
//   poolFlood  0 lever not pulled; 1 pulled (the hall filling); 2 full; 3 swum up the shaft to the sewer. Read it through window.SCF_POOL below
'use strict';
(function () {
  const KEY = 'scf.saves.v2', OLD = 'scf.save.v1', FORMAT = 'scf-saves';
  const FRESH = () => ({ scene: 'playroom', li: 0, small: false, moons: 0, skyMoons: 0, grate: false, gun: false, allLevels: false });
  // (2026-12-13: every place you can be left in, so Continue goes back there; js/resume.js then puts you where you were in it)
  const PAGES = { playroom: 'playroom.html', level1: 'level1.html', level2: 'level2.html', hub: 'hub.html', moon: 'moonstation.html',
    bounce: 'bounce.html', store: 'store.html', satellite: 'satellite.html', tower: 'blacktower.html', towertop: 'towertop.html',
    hospital: 'hospital.html', spire: 'spire.html', backstage: 'backstage.html', sewer: 'sewer.html', tvmaze: 'tvmaze.html',
    earthfall: 'earthfall.html', ending: 'ending.html' };   // (these two only while they play: quit in the middle and Continue plays them again)
  let db = null;
  // The scenes ask for something from the save many times a frame, so what is stored is only parsed again when its text has changed (another
  // tab, or a write from here). Nobody outside gets hold of db itself: get() hands out copies of lists and objects, set() keeps a copy.
  // MEM: the browser refused the last write (private mode, storage full): the save then lives on in this page.
  let RAW = null, MEM = false;
  function load() {
    if (MEM && db) return db;
    let txt = null; try { txt = localStorage.getItem(KEY); } catch (e) { txt = null; }
    if (db && txt !== null && txt === RAW) return db;
    let d = null; try { d = JSON.parse(txt || 'null'); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.slots)) d = { v: 2, next: 1, current: null, slots: [] };
    if (!d.slots.length && !d.migrated) {   // the single save from before there were slots becomes Save 1
      let old = null; try { old = JSON.parse(localStorage.getItem(OLD) || 'null'); } catch (e) { old = null; }
      d.migrated = true;
      if (old && old.v === 1) { const data = FRESH(); for (const k of Object.keys(data)) if (k in old) data[k] = old[k]; d.slots.push({ id: d.next++, created: old.t || Date.now(), updated: old.t || Date.now(), data }); d.current = d.slots[0].id; }
    }
    db = d; RAW = txt; return d;
  }
  function write() {
    RAW = null;   // (read back once after every write)
    let txt; try { txt = JSON.stringify(db); } catch (e) { return; }
    try { localStorage.setItem(KEY, txt); MEM = false; } catch (e) { MEM = true; }
  }
  const latest = () => db.slots.slice().sort((a, b) => b.updated - a.updated)[0] || null;
  // difficulty (user 2026-12-16): picked on the main menu's Settings page, written into a save when it is made and never changed after;
  // saves from before have none and play as 'normal'
  const newDiff = () => (window.SCF_SETTINGS && window.SCF_SETTINGS.get('diff') === 'story' ? 'story' : 'normal');
  function make() { const s = { id: db.next++, created: Date.now(), updated: Date.now(), data: Object.assign(FRESH(), { diff: newDiff() }) }; db.slots.push(s); db.current = s.id; write(); return s; }
  function cur() {   // the slot being played (made on first use, never just by opening the menu)
    load(); let s = db.slots.find((x) => x.id === db.current) || latest();
    if (!s) s = make(); else if (db.current !== s.id) { db.current = s.id; write(); }
    return s;
  }
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const flat = (v) => v === null || typeof v !== 'object';
  const out = (v) => (flat(v) ? v : Array.isArray(v) && v.every(flat) ? v.slice() : copy(v));
  // The main menu (index.html) runs the game's engine for its background, and the engine writes as it starts up (scene, size...).
  // There, nothing is written and nothing is made: the slot calls see defaults, and only the menu's own calls (newGame, select) touch the saves.
  const MENU = document.documentElement.dataset.level === 'menu';
  load();
  window.SCF_SAVE = {
    // the slot being played
    get: (k) => { if (MENU) return FRESH()[k]; const s = cur(); return k in s.data ? out(s.data[k]) : FRESH()[k]; },
    set(k, v) { if (MENU) return; const s = cur(); if (s.data[k] === v) return; if (!flat(v)) try { v = copy(v); } catch (e) { return; } s.data[k] = v; s.updated = Date.now(); write(); },
    add(k, n = 1) { if (MENU) return; const s = cur(); s.data[k] = (s.data[k] || 0) + n; s.updated = Date.now(); write(); },
    all: () => (MENU ? FRESH() : copy(cur().data)),
    reset() { if (MENU) return; const s = cur(); const df = s.data.diff; s.data = FRESH(); if (df) s.data.diff = df; s.updated = Date.now(); write(); },
    // the slots, for the menu (none of these makes a slot except newGame)
    slots: () => (load(), db.slots.slice().sort((a, b) => b.updated - a.updated).map(copy)),
    latest: () => (load(), latest() ? copy(latest()) : null),
    newGame() { load(); return copy(make()); },
    select(id) { load(); if (!db.slots.some((s) => s.id === id)) return false; db.current = id; write(); return true; },
    currentId: () => (load(), db.current),
    remove(id) { load(); const i = db.slots.findIndex((s) => s.id === id); if (i < 0) return false; db.slots.splice(i, 1); if (db.current === id) { const l = latest(); db.current = l ? l.id : null; } write(); return true; },   // for the menu's Delete (it asks first)
    pageFor: (slot) => PAGES[(slot && slot.data && slot.data.scene) || 'playroom'] || PAGES.playroom,
    // out to a file: one slot (by id) or, with no id, all of them; what is returned is plain data, ready for JSON.stringify
    exportSlots(id) { load(); const list = db.slots.filter((s) => id == null || s.id === id).map((s) => ({ id: s.id, created: s.created, updated: s.updated, data: copy(s.data) }));
      return { format: FORMAT, v: 1, exported: Date.now(), slots: list }; },
    // back in from a file (the parsed JSON): every save in it becomes a new slot here, the times it was made and last played kept.
    // Only plain values are taken: numbers, text, true/false, and lists and small objects of those, one in another too (resume, ballGone, sewerPipes).
    // Returns the new slots; throws if it is not a save file.
    importSlots(o) {
      if (!o || typeof o !== 'object' || o.format !== FORMAT || !Array.isArray(o.slots)) throw new Error('not a save file');
      const plain = (v) => v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && v.length <= 200);
      const tidy = (v, deep) => {   // a clean copy of a list or small object, or undefined when something in it is not plain
        if (plain(v)) return v; if (!v || typeof v !== 'object' || deep > 4) return undefined;
        if (Array.isArray(v)) { if (v.length > 5000) return undefined; const l = v.map((x) => tidy(x, deep + 1)); return l.includes(undefined) ? undefined : l; }
        const o2 = {}, ks = Object.keys(v); if (ks.length > 100) return undefined;
        for (const k of ks) { if (k.length > 40 || k === '__proto__') return undefined; const c = tidy(v[k], deep + 1); if (c === undefined) return undefined; o2[k] = c; }
        return o2;
      };
      const time = (t) => (typeof t === 'number' && isFinite(t) && t > 0 && t <= Date.now() ? t : Date.now());
      load(); const made = [];
      for (const s of o.slots.slice(0, 200)) {
        if (!s || typeof s !== 'object' || !s.data || typeof s.data !== 'object' || Array.isArray(s.data)) continue;
        const data = FRESH(); let n = 0;
        for (const k of Object.keys(s.data)) { if (n++ >= 400) break; if (k.length > 40 || k === '__proto__') continue; const v = s.data[k];
          const c = tidy(v, 0); if (c !== undefined) data[k] = c; }
        if (!(data.scene in PAGES)) data.scene = 'playroom';
        const slot = { id: db.next++, created: time(s.created), updated: time(s.updated), data }; db.slots.push(slot); made.push(copy(slot));
      }
      if (made.length) write(); return made;
    },
  };
  // Admin settings > Scenes (user 2026-12-13): a debug jump straight into one moment of a level (the pool flooding, the Dawn ending...)
  // runs in a sandbox. SCF_SAVE.sandbox(page) leaves a mark in sessionStorage; arriving on that page, the save being played is copied,
  // and whatever the page then writes (pool flooded, the ending seen, achievements, a pickup...) is put back to that copy as soon as you
  // leave the page (writes after that are dropped), and again on the next page or a reload. Leaving the page ends the sandbox.
  (function () {
    const KEY_SB = 'scfSandbox', here = location.pathname.split('/').pop() || 'index.html', SV = window.SCF_SAVE;
    let sb = null, frozen = false; try { sb = JSON.parse(sessionStorage.getItem(KEY_SB) || 'null'); } catch (e) { sb = null; }
    const keep = () => { try { if (sb) sessionStorage.setItem(KEY_SB, JSON.stringify(sb)); else sessionStorage.removeItem(KEY_SB); } catch (e) {} };
    function restore() { if (!sb || !sb.data) return; load(); const s = db.slots.find((x) => x.id === sb.id); if (s) { s.data = copy(sb.data); write(); } }
    if (sb && typeof sb === 'object') {
      if (sb.page !== here) { restore(); sb = null; keep(); }
      else if (sb.data) restore();
      else if (!MENU) { const s = cur(); sb.id = s.id; sb.data = copy(s.data); keep(); }
      else { sb = null; keep(); }
    } else sb = null;
    if (sb) {
      addEventListener('pagehide', () => { restore(); frozen = true; });
      addEventListener('pageshow', (e) => { if (e.persisted) frozen = false; });
      for (const k of ['set', 'add', 'reset']) { const f = SV[k]; SV[k] = function () { if (frozen) return; return f.apply(this, arguments); }; }
    }
    SV.sandbox = (page) => { try { sessionStorage.setItem(KEY_SB, JSON.stringify({ page: String(page).split(/[?#]/)[0], t: Date.now() })); return true; } catch (e) { return false; } };
    SV.inSandbox = () => !!sb;
    SV.keep = (k, v) => { if (sb && sb.data) { sb.data[k] = v; keep(); } return SV.set(k, v); };   // a write that stays even when the scene runs in a sandbox (js/earthfall.js: its mark is for good, user 2026-12-22)
  })();
  // Admin settings > Unlimited health (无限血量): true while this save takes no damage. Every combat scene asks this in its damage().
  window.SCF_INFHP = () => !!(window.SCF_SAVE && window.SCF_SAVE.get('infHP'));
  // (user 2026-12-18) After the Earthfall cutscene (save key 'earthfall', set by js/earthfall.js) the world stays as the final fight shows
  // it, red and broken (the Moon Station, the relay's windows, the level-select hall with the pod's wreck), until THE KERNEL is beaten
  // (save key 'kernelDown', set by js/endingroute.js). Every scene asks here. ?red forces it for a look, ?nored never.
  window.SCF_RUIN = () => {
    const q = location.search;
    if (/[?&]nored(&|=|$)/.test(q)) return false;
    if (/[?&]red(&|=|$)/.test(q)) return true;
    const s = window.SCF_SAVE; return !!(s && s.get('earthfall') && !s.get('kernelDown'));
  };
  // Story difficulty (this save's 'diff'): outside boss fights you are hardly hurt (each scene's damage() asks SCF_STORY()) and health comes
  // back by itself after a short pause (SCF_STORY_REGEN(hp, max, seconds since the last hit, dt)). THE KERNEL fight is the same in both.
  window.SCF_STORY = () => !!(window.SCF_SAVE && window.SCF_SAVE.get('diff') === 'story');
  window.SCF_STORY_REGEN = (hp, max, since, dt) => (since > 2.5 && hp > 0 && hp < max && window.SCF_STORY() ? Math.min(max, hp + 12 * dt) : hp);
  // Admin settings > Noclip / Free fly (穿模自由飞行): true while this save flies through everything. Every scene's walking code asks it first,
  // through SCF_FLY (three.js scenes: camera rotation order YXZ, yaw 0 looks down -Z) or SCF_FLYIN (the raymarched scenes, own axes).
  // Keys, read here so every page reads them the same way: WASD where you look, Space up, C down, Shift three times as fast.
  // Admin settings > Damage (伤害倍率 / 一击必杀): what your shots do. Every place you hurt something asks SCF_DMG(damage, its health now):
  // One-hit kill on: as much as it has left (at least 1e6 when its health is not given); else damage times dmgMul (1, 2, 5, 10, 100).
  window.SCF_DMG = (dmg, hp) => {
    const s = window.SCF_SAVE; if (!s) return dmg;
    if (s.get('oneHit')) return Math.max(dmg, hp > 0 ? hp + 1e-6 : 1e6);
    const m = +s.get('dmgMul'); return dmg * (m > 0 ? m : 1);
  };
  // The three breaches in the stamp (the story's way out): places where the machine hooked the "Alzheimer's" stamp onto his memory.
  //   pool    pull the lever in the playroom's pool hall: the hall floods (SCF_POOL.flooded(), js/poolflood.js)   save key breachPool (Admin; when never written: the flood)
  //   (user 2026-12-14: the pool's flood replaced the cinema booth as a breach. 'cinema' / breachCinema is still kept, and the booth and
  //    backstage still set it, but it no longer counts toward the three.)
  //   sat     break relay 0417 on the satellite past the moon station  save key breachSat
  //   hub     type the right root password (su) on the hub computer   save key breachHub (old saves: uploaded; user 2026-12-16)
  // All NEED (3) of them must be open for the root login in the Spire (js/spire.js; user 2026-12-14). The hub computer's su upload no longer checks them.
  // Stamp integrity (hidden; shown once, when the upload is blocked) drops with each: 100 / 71 / 43 / 14.
  // Admin settings can set each one. Read through this, never the raw keys: a key that was never written falls back to the old one.
  // A 'scf-breach' event (detail {id, on}) goes out on window when one changes.
  (function () {
    const KEYS = { pool: 'breachPool', cinema: 'breachCinema', sat: 'breachSat', hub: 'breachHub' }, OLD = { cinema: 'boothSync', hub: 'uploaded' };
    const IDS = ['pool', 'sat', 'hub'], STAMP = [100, 71, 43, 14];
    const S = () => window.SCF_SAVE;
    const B = {
      IDS, NEED: 3,
      has(id) { const s = S(); if (!s || !KEYS[id]) return false; const v = s.get(KEYS[id]); if (v === undefined || v === null) { if (id === 'pool') return !!(window.SCF_POOL && window.SCF_POOL.flooded()); return !!(OLD[id] && s.get(OLD[id])); } return !!v; },
      set(id, on) { const s = S(); if (!s || !KEYS[id]) return false; on = on === undefined ? true : !!on; const was = B.has(id); s.set(KEYS[id], on);
        if (was !== on) { try { window.dispatchEvent(new CustomEvent('scf-breach', { detail: { id, on } })); } catch (e) {} } return true; },
      list: () => IDS.filter((id) => B.has(id)),
      count: () => B.list().length,
      stamp: () => STAMP[Math.min(3, B.count())],
      canUpload: () => B.count() >= B.NEED,
    };
    window.SCF_BREACH = B; window.SCF_STAMP = B;
  })();
  // The pool's end as one game state (js/poolflood.js; user 2026-12-13): once the lever is pulled, the playroom's pool hall is full of water
  // and the lever is down for good, in this save, however you come back to it (level select, Continue / Load, the TV maze, a reload).
  //   slots()    the bitmask of slots filled (poolSlots)     lever()  true when the lever is on the wall (all three slots, or already pulled)
  //   flooded()  true once the lever has been pulled          stage()  0 nothing yet, 1 lever up, 2 flooded, 3 gone on up the shaft
  window.SCF_POOL = (function () {
    const S = () => window.SCF_SAVE, n = (k) => { const s = S(); return s ? (+s.get(k) | 0) : 0; };
    const P = {
      slots: () => n('poolSlots') & 7,
      flooded: () => n('poolFlood') >= 1,
      lever: () => P.slots() === 7 || P.flooded(),
      stage: () => (n('poolFlood') >= 3 ? 3 : P.flooded() ? 2 : P.slots() === 7 ? 1 : 0),
    };
    return P;
  })();
  window.SCF_NOCLIP = () => !!(window.SCF_SAVE && window.SCF_SAVE.get('noclip'));
  const FK = new Set();
  const atPC = () => !!(window.PCOS && window.PCOS.isOpen());   // sitting at the hub's computer: keys are typing, not flying
  const typing = (e) => { const t = e.target; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  addEventListener('keydown', (e) => { if (!typing(e) && !atPC()) FK.add(e.code); }, true);
  addEventListener('keyup', (e) => { FK.delete(e.code); }, true);
  addEventListener('blur', () => { FK.clear(); });
  // null when noclip is off; else f (forward), s (right), u (up), each -1..1, and the speed for base (the scene's own run speed)
  window.SCF_FLYIN = (base) => {
    if (!window.SCF_NOCLIP()) return null;
    const pc = atPC(), k = (c) => (!pc && FK.has(c) ? 1 : 0), fast = FK.has('ShiftLeft') || FK.has('ShiftRight');
    return { f: k('KeyW') - k('KeyS'), s: k('KeyD') - k('KeyA'), u: k('Space') - k('KeyC'), sp: (base || 4.6) * (fast ? 3 : 1) };
  };
  // moves pos (x, y, z: feet) along the view for one frame and stops vel; false (nothing done) when noclip is off
  window.SCF_FLY = (pos, yaw, pitch, dt, vel, base) => {
    const I = window.SCF_FLYIN(base); if (!I) return false;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    let x = -sy * cp * I.f + cy * I.s, y = sp * I.f + I.u, z = -cy * cp * I.f - sy * I.s; const l = Math.hypot(x, y, z); if (l > 1) { x /= l; y /= l; z /= l; }
    const d = I.sp * Math.min(dt, 0.1); pos.x += x * d; pos.y += y * d; pos.z += z * d;
    if (vel) { vel.x = 0; vel.y = 0; vel.z = 0; }
    return true;
  };
})();
// the pocket watch's time stop and rewind (js/watch.js) on every page: it wraps SCF_FLY / SCF_PULL / SCF_FLYIN above, so every scene
// that has the noclip check in its movement code has the watch too (nothing else to add for a new scene)
if (!window.SCF_WATCH && !document.querySelector('script[src*="js/watch.js"]')) { const w = document.createElement('script'); w.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/save\.js(\?.*)?$/, 'watch.js') : 'js/watch.js'); document.head.appendChild(w); }
