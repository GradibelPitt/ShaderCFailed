// Progress: for the places that need it (not every one does: the checkered rooms have their moons, the grey stairs only go down), how much
// of the place you are in you have found. While the G book is open, a note stuck on beside it shows that place's count (found / all) and
// nothing more: no list, no hints. Each time that count goes up, a little note says so at the bottom of the screen.
// A plain script, loaded right after js/save.js on every game page, so window.SCF_PROG is there for all of them.
// Most things count from what the save already keeps (the size gun, the store's vent, the rocket...), so older saves show their progress too;
// the rest are kept here, in SCF_SAVE found (a list of ids), set by SCF_PROG.mark(id) where they happen. Being in a place marks '<place>.here'.
// Which place you are in: each scene says, with SCF_PROG.where(fn) (fn returns a place id, or null when it is not on screen); the scene
// that said so last and is on screen wins, so a scene loaded on top of another (the store inside the inverted pool) takes over while it runs.
// A new thing to find: add it to its place's list below, with how to tell it has been found; if the save does not keep it yet, call mark.
'use strict';
(function () {
  const S = () => window.SCF_SAVE;
  // d: the save's data; f(id): marked; vis(id): in SCF_SAVE visited; has(id): carried and not handed out by Admin settings
  const PLACES = [
    { id: 'pool', name: 'The Pool', items: [
      { id: 'grate', t: 'The round door', h: 'Low on a wall, under the water.', ok: (c) => !!c.d.grate },
      { id: 'gun', t: 'The size gun', h: 'Past the round door.', ok: (c) => !!c.d.gun && !c.gave('gun') },
      { id: 'chair', t: 'The sun lounger', h: 'Somewhere to sit, in a far corner.', ok: (c) => c.ach('chair') },
      { id: 'mirror', t: 'Through the glass', h: 'A black glass at the end of a pink tube. Look into it, or walk into it.', ok: (c) => c.vis('mirror') },
      { id: 'river', t: 'Up the shaft', h: 'Water that rises, over where the size gun was.', ok: (c) => c.vis('river') },
      { id: 'end', t: 'Where the balls go', h: 'Throw balls into the holes behind the slides.', ok: (c) => c.f('pool.end') },
    ] },
    { id: 'river', name: 'The River', items: [
      { id: 'here', t: 'The river hall', h: 'Up the shaft from the pool.', ok: (c) => c.vis('river') || c.f('river.here') },
      { id: 'door', t: 'The white door', h: 'Try E on the white door.', ok: (c) => !!c.d.riverDoor },
      { id: 'through', t: 'Where the corridor goes', h: 'Keep walking, behind the white door.', ok: (c) => !!c.d.cinemaDoor },
    ] },
    { id: 'inverted', name: 'The Inverted Pool', items: [
      { id: 'here', t: 'The inverted pool', h: 'Down the ladder in the checkered rooms.', ok: (c) => c.f('inverted.here') },
      { id: 'bounce', t: 'The hole straight ahead', h: 'ENTER, straight ahead from the ladder.', ok: (c) => c.vis('bounce') },
      { id: 'store', t: 'The other hole', h: 'There is another ENTER.', ok: (c) => c.vis('store') },
    ] },
    { id: 'bounce', name: 'The Bounce House', items: [
      { id: 'here', t: 'The bounce house', h: 'Through an ENTER in the inverted pool.', ok: (c) => c.vis('bounce') },
      { id: 'rocket', t: 'The inflatable rocket', h: 'It needs air.', ok: (c) => !!c.d.rocketTaken || !!c.d.rocketLaunched },
      { id: 'out', t: 'A way out', h: 'There is more than one tube.', ok: (c) => c.f('bounce.out') },
    ] },
    { id: 'store', name: 'The Store', items: [
      { id: 'pump', t: 'The air pump', h: 'On the shelves.', ok: (c) => c.has('pump') || !!c.d.rocketTaken || !!c.d.rocketLaunched },
      { id: 'socket', t: 'The power strip', h: 'On the shelves, somewhere else.', ok: (c) => c.has('socket') || !!c.d.pcPower || !!c.d.shelfDown },
      { id: 'vent', t: 'The vent', h: 'In the ceiling, in the corner by the EXIT.', ok: (c) => !!c.d.storeVent },
    ] },
    { id: 'cinema', name: 'The Cinema', items: [
      { id: 'here', t: 'The box office', h: 'At the end of the vent, if you fit.', ok: (c) => c.f('cinema.here') || !!c.d.cinemaVent },
      { id: 'hall', t: 'The giant screen', h: 'Through the foyer, past the ticket check.', ok: (c) => c.f('cinema.hall') },
      { id: 'door', t: 'The exit door', h: 'The hall has a way out.', ok: (c) => !!c.d.cinemaDoor },
    ] },
    { id: 'hall', name: 'The Level-Select Hall', items: [
      { id: 'here', t: 'The hall', h: 'At the bottom of the grey stairs.', ok: (c) => !!c.d.hubSeen },
      { id: 'power', t: 'Power for the computer', h: 'It says there is no power supply.', ok: (c) => !!c.d.pcPower },
      { id: 'root', t: 'The password', h: 'It is somewhere in his files.', ok: (c) => !!c.d.uploaded },
    ] },
    { id: 'moon', name: 'Moon Station', items: [
      { id: 'here', t: 'The station', h: 'Something that flies, launched from the grey stairs.', ok: (c) => c.vis('moon') },
      { id: 'tug', t: 'The tug', h: 'Something to drive, by the door.', ok: (c) => c.f('moon.tug') },
      { id: 'edge', t: 'The far end of the platform', h: 'Past the end of the hall, go left, then look down.', ok: (c) => c.f('moon.pod') || !!c.d.relayDocked },   // only once you have been in the pod: from the platform's end it said 'All found' with the pod still ahead
    ] },
  ];
  const byId = Object.fromEntries(PLACES.map((p) => [p.id, p]));
  let foundCache = null;
  const found = () => { if (!foundCache) { const v = S() && S().get('found'); foundCache = new Set(Array.isArray(v) ? v : []); } return foundCache; };
  function ctx() {
    const d = (S() && S().all()) || {}, f = found(), vis = Array.isArray(d.visited) ? d.visited : [], items = Array.isArray(d.items) ? d.items : [], gaveL = Array.isArray(d.adminItems) ? d.adminItems : [];
    return { d, f: (id) => f.has(id), vis: (id) => vis.includes(id), gave: (id) => gaveL.includes(id), has: (id) => items.includes(id) && !gaveL.includes(id), ach: (id) => Array.isArray(d.ach) && d.ach.includes(id) };
  }
  function count(p, c) { c = c || ctx(); let n = 0; for (const it of p.items) if (it.ok(c)) n++; return n; }
  function mark(id) {
    const f = found(); if (f.has(id) || !S()) return false;
    f.add(id); S().set('found', [...f]); return true;
  }
  const wheres = [];
  function here() { for (let i = wheres.length - 1; i >= 0; i--) { let v = null; try { v = wheres[i](); } catch (e) { v = null; } if (v && byId[v]) return v; } return null; }

  // the note at the bottom of the screen
  let box = null, tm = 0;
  function note(p, n) {
    // user 2026-12-14: the count goes up as a Tips box (js/objective.js), where the page has one: 'The Pool  3 / 6'
    if (window.SCF_OBJ && SCF_OBJ.tip) { SCF_OBJ.tip('Tips', [[null, p.name, n + ' / ' + p.items.length]].concat(n >= p.items.length ? ['All found'] : []), 4000); return; }
    if (!box) {
      const st = document.createElement('style');
      st.textContent = "#prognote{position:fixed;left:50%;bottom:15%;z-index:90;transform:translate(-50%,10px);opacity:0;transition:opacity .4s,transform .4s;pointer-events:none;padding:10px 56px;background:linear-gradient(90deg,transparent,rgba(0,0,0,.38) 25%,rgba(0,0,0,.38) 75%,transparent);color:#e8dcd8;font:400 15px/1.4 'Segoe UI',system-ui,sans-serif;letter-spacing:.12em;text-shadow:0 0 6px rgba(0,0,0,.9);white-space:nowrap}"
        + "#prognote.on{opacity:1;transform:translate(-50%,0)}#prognote b{color:#fff;font-weight:600}#prognote kbd{display:inline-block;min-width:12px;padding:3px 6px;margin:0 4px;text-align:center;border:1px solid rgba(255,230,220,.6);background:rgba(10,8,10,.55);color:#fff;font:600 12px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:0}";
      document.head.appendChild(st); box = document.createElement('div'); box.id = 'prognote'; document.body.appendChild(box);
    }
    box.innerHTML = p.name + ' &middot; <b>' + n + ' / ' + p.items.length + '</b>' + (n >= p.items.length ? ' &middot; All found' : ' &middot; <kbd>G</kbd> to see');
    requestAnimationFrame(() => box.classList.add('on')); clearTimeout(tm); tm = setTimeout(() => box.classList.remove('on'), 3400);
  }
  // every half second: mark the place you are in, and say so when its count goes up
  const lastN = {};
  setInterval(() => {
    if (!S() || document.documentElement.dataset.level === 'menu') return;
    const h = here(); if (!h) return;
    mark(h + '.here');
    const p = byId[h], n = count(p);
    if (lastN[h] !== undefined && n > lastN[h] && document.body && !(window.SCF_G && SCF_G.isOpen())) note(p, n);
    lastN[h] = n;
  }, 500);

  // the note stuck on beside the G book (js/gmenu.js puts it there): the place you are in, or nothing where there is no progress to show
  const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  const CSS = "#gmProg{position:relative;width:min(250px,80vw);box-sizing:border-box;align-self:center;max-height:90vh;overflow:auto;transform:rotate(3deg);padding:20px 16px 12px;border-radius:4px 4px 10px 4px;"
    + "background:linear-gradient(#f3fbe4,#e4f4cf);color:#35424a;font:17px/1.25 'Gochi Hand','Comic Sans MS','Segoe Print',cursive;box-shadow:0 14px 40px rgba(0,0,0,.5),inset 0 -14px 20px -16px rgba(60,110,40,.35)}"
    + "#gmProg[hidden]{display:none}#gmProg .tape{position:absolute;top:-12px;left:50%;width:92px;height:26px;transform:translateX(-50%) rotate(-3deg);background:rgba(255,234,150,.75);box-shadow:0 1px 2px rgba(0,0,0,.18)}"
    + "#gmProg .lab{font-size:15px;letter-spacing:2px;color:#6f8a62;text-align:center}#gmProg .nm{margin:2px 0 0;font-size:22px;line-height:1.1;text-align:center;color:#2f5a3a}"
    + "#gmProg .ct{margin:4px 0 0;text-align:center;font-size:26px;color:#e0692a}#gmProg .bar{height:10px;margin:4px 6px 0;border-radius:5px;background:#d3e6bd;box-shadow:inset 0 1px 2px rgba(0,0,0,.15);overflow:hidden}#gmProg .bar i{display:block;height:100%;background:#4fbf7d}"
    + "#gmProg ul{list-style:none;margin:10px 0 0;padding:0}#gmProg li{margin:4px 0;display:flex;gap:8px;align-items:baseline}#gmProg li .m{flex:none;width:16px;text-align:center;color:#3fae72}"
    + "#gmProg li.no{color:#9aa394}#gmProg li.no .m{color:#b9c4ad}#gmProg .hint{display:block;font-size:13.5px;line-height:1.15;color:#7f8a79}#gmProg .all{margin:10px 0 0;text-align:center;color:#3fae72}";
  let styled = false;
  function sticker() {
    const h = here(), p = h && byId[h]; if (!p) return '';
    if (!styled && document.head) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); styled = true; }
    const c = ctx(), n = count(p, c), m = p.items.length;
    let html = '<i class="tape"></i><div class="lab">PROGRESS</div><div class="nm">' + esc(p.name) + '</div><div class="ct">' + n + ' / ' + m + '</div>'
      + '<div class="bar"><i style="width:' + Math.round(n / m * 100) + '%"></i></div>';
    return html + (n >= m ? '<p class="all">All found!</p>' : '');   // only the count: what is left to find, and where, is not said (the items' t and h stay unused, for now)
  }

  window.SCF_PROG = {
    PLACES, mark, here, sticker, count: (id) => (byId[id] ? count(byId[id]) : 0),
    where(fn) { wheres.push(fn); },
  };
})();
