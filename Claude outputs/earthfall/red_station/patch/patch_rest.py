# Earthfall after RELAY 0417 + Admin card + Chinese lines. In-place, exact replacements; keeps each file's line endings. python3 patch_rest.py <source dir>
import sys,os,io
ROOT=sys.argv[1]
def patch(rel, reps):
    p=os.path.join(ROOT,rel); raw=open(p,'rb').read(); s=raw.decode('utf-8'); crlf='\r\n' in s
    if crlf: s=s.replace('\r\n','\n')
    for a,b in reps:
        if b in s: print('  (already there)',rel,a[:50].replace('\n',' ')); continue
        assert s.count(a)==1,(rel,s.count(a),a[:90]); s=s.replace(a,b)
    if crlf: s=s.replace('\n','\r\n')
    new=s.encode('utf-8')
    if new!=raw: open(p,'wb').write(new); print('patched',rel,len(raw),'->',len(new))
    else: print('unchanged',rel)

patch('js/satellite.js',[
("""function afterBoard() {
  if (window.SCF_SAT && typeof window.SCF_SAT.onBoard === 'function') { window.SCF_SAT.onBoard(); return; }
""","""// (user, 2026-12-17) The first time, the pod does not give you the stick: it goes on AUTOPILOT and Earthfall plays (js/earthfall.js, on its
// own page earthfall.html: seen from the pod's seat, the Earth is hit, space goes red, the station is broken open; it ends on the grass of
// the level-select hall, hub.html#wake). Kept in the save before the page is left: 'earthfall' = true (from then on the Moon Station is red
// and broken every time you come back, js/moonstation.js, and this does not play again: boarding here flies you back by hand as before),
// and 'scene' = 'hub' (so Continue does not bring you back into the relay). The breach and the fuses were saved when the last fuse came out.
// satellite.html?noearthfall (or moonstation.html?noearthfall) keeps the old hand flight, for testing.
function toEarthfall() {
  live = false; S.phase = 'gone'; S.went = true; keys.clear(); letGo(false); obj(null);
  HP.show(false); hud.style.opacity = '0'; pause.style.display = 'none'; try { window.Equip && window.Equip.prompt(null); } catch (e) {}
  SAVE.set('earthfall', true); SAVE.set('scene', 'hub');
  try { window.dispatchEvent(new CustomEvent('scf:earthfall')); } catch (e) {}
  setTimeout(() => { (window.scfGo ? window.scfGo('earthfall.html#relay', { bg: '#000' }) : (location.href = 'earthfall.html#relay')); }, 300);
}
function afterBoard() {
  if (window.SCF_SAT && typeof window.SCF_SAT.onBoard === 'function') { window.SCF_SAT.onBoard(); return; }
  if (!SAVE.get('earthfall') && !/[?&]noearthfall(&|=|$)/.test(location.search)) { toEarthfall(); return; }
"""),
("""// once you are in (user, 2026-12-14): the shutters open again out in space, halfway between the relay and the Moon Station, and you fly
""","""// once you are in (user, 2026-12-14; since 2026-12-17 only after Earthfall has played, see toEarthfall): the shutters open again out in space, halfway between the relay and the Moon Station, and you fly
"""),
])

patch('js/satellite.js',[
("""    const t = L.load('img/relay_sky/relay_' + names[i] + '.jpg'); t.colorSpace = THREE.SRGBColorSpace;
""","""    // (after Earthfall, save key 'earthfall', or with ?red: the same six views taken again from the red, broken station: img/relay_sky_red/)
    const t = L.load((SKY_RED ? 'img/relay_sky_red/relay_' : 'img/relay_sky/relay_') + names[i] + '.jpg'); t.colorSpace = THREE.SRGBColorSpace;
"""),
("""const sky = { box: new THREE.Group() };
""","""const SKY_RED = !/[?&]nored(&|=|$)/.test(location.search) && (/[?&]red(&|=|$)/.test(location.search) || !!SAVE.get('earthfall'));
const sky = { box: new THREE.Group() };
"""),
])

patch('js/earthfall.js',[
("""// Earthfall: what the ejection pod sees after the Moon Station. A cutscene, always first person, from the pod's seat.
// The pod flies itself (AUTOPILOT). It tips up from the Moon's ground and the whole Earth comes into the window, with its ring round it:
""","""// Earthfall: what the ejection pod sees after RELAY 0417. A cutscene, always first person, from the pod's seat.
// It plays when you board the pod at the end of the relay (js/satellite.js toEarthfall(), the first time only; that sets the save's
// 'earthfall', and from then on the Moon Station itself stays red and broken, js/moonstation.js). Coming from there (earthfall.html#relay)
// the pod's blast shutters, shut as you sat down, slide open on it; opened any other way it comes up out of black.
// The pod flies itself (AUTOPILOT). It has dropped away from the relay nose down, the Moon's ground far below in the window; it levels
// out and the whole Earth comes into the window, with its ring round it:
"""),
("""// Nothing else in the game calls this yet (the pod still flies by hand to RELAY 0417, js/podflight.js).
""","""//   shutter  true: begin behind the pod's shut blast shutters (js/podshutter.js) and slide them open, instead of the fade up from black
// (The flight out from the Moon Station's gantry to RELAY 0417 is still by hand, js/podflight.js; this is the way back.)
"""),
("""import { buildPlane } from './bossplane_moon.js';
""","""import { buildPlane } from './bossplane_moon.js';
import { makeShutter } from './podshutter.js';
"""),
("""  const HOLD = !!opts.hold;
""","""  const HOLD = !!opts.hold;
  const SHUT = opts.shutter ? makeShutter(THREE) : null;   // the pod's blast shutters, shut: they open on the first picture
  if (SHUT) { SHUT.set(1); if (ownCanvas && window.__scfShutter) window.__scfShutter.style.zIndex = '41'; }
"""),
("""    black.style.opacity = String(t >= T_CRASH + 0.16 ? 1 : crashed ? 0 : clamp(1 - (t - 0.2) / 2.2, 0, 1));
""","""    black.style.opacity = String(t >= T_CRASH + 0.16 ? 1 : crashed || SHUT ? 0 : clamp(1 - (t - 0.2) / 2.2, 0, 1));
    if (SHUT) SHUT.set(1 - smooth((t - 0.5) / 1.6));
"""),
("""    composer.dispose(); renderer.dispose(); hud.remove(); if (ownCanvas) canvas.remove();
""","""    composer.dispose(); renderer.dispose(); hud.remove(); if (ownCanvas) canvas.remove(); if (SHUT) SHUT.set(0);
"""),
("""    playEarthfall({ canvas: document.getElementById('c'), startAt: m ? parseFloat(m[1]) : 0, hold: /[#&]hold\\b/.test(h) });
""","""    playEarthfall({ canvas: document.getElementById('c'), startAt: m ? parseFloat(m[1]) : 0, hold: /[#&]hold\\b/.test(h), shutter: /[#&]relay\\b/.test(h) });   // (#relay: come from RELAY 0417's pod)
"""),
])

patch('earthfall.html',[
("""<!-- Earthfall: the cutscene seen from the ejection pod after the Moon Station (js/earthfall.js). A page of its own for now, to look at it:
     earthfall.html plays it from the start, earthfall.html#t=40 from 40 s in, earthfall.html#t=40&hold stays on that moment. It ends on the grass (hub.html#wake). -->""",
"""<!-- Earthfall: the cutscene seen from the ejection pod after RELAY 0417 (js/earthfall.js). The relay's exit pod brings you here
     (js/satellite.js, earthfall.html#relay: the pod's shutters open on it). To look at it: earthfall.html plays it from the start,
     earthfall.html#t=40 from 40 s in, earthfall.html#t=40&hold stays on that moment. It ends on the grass (hub.html#wake). -->"""),
])

patch('js/gmenu.js',[
("""        + tog('gmBrH', BR('hub'), 'Breach: Hub (STAIRS.EXE)', 'As if the top of STAIRS.EXE on the hub computer was reached.')
""","""        + tog('gmBrH', BR('hub'), 'Breach: Hub (STAIRS.EXE)', 'As if the top of STAIRS.EXE on the hub computer was reached.')
        + tog('gmEF', g('earthfall'), 'Earthfall: red Moon Station', 'As if the Earthfall cutscene had played: the Moon Station is red and broken open, and the relay pod flies back by hand.')
"""),
("""      P.querySelector('#gmHP').onchange = (e) => { if (SV) { SV.set('infHP', !!e.target.checked); if (e.target.checked) used(); } };
""","""      P.querySelector('#gmEF').onchange = (e) => { if (SV) SV.set('earthfall', !!e.target.checked); };   // (user 2026-12-17; js/moonstation.js reads it when the station loads)
      P.querySelector('#gmHP').onchange = (e) => { if (SV) { SV.set('infHP', !!e.target.checked); if (e.target.checked) used(); } };
"""),
(""" + go('gmScn13', 'Dawn', '')
""",""" + go('gmScn13', 'Dawn', '') + go('gmScn14', 'Earthfall', '')
"""),
("""['spire.html', '#hub'], ['ending.html', '']].forEach(""","""['spire.html', '#hub'], ['ending.html', ''], ['earthfall.html', '']].forEach("""),
])

patch('js/i18n_zh.js',[
("""    'Breach: Satellite': '裂口：中继站',""","""    'Earthfall: red Moon Station': '地球陨落：血色空间站', 'As if the Earthfall cutscene had played: the Moon Station is red and broken open, and the relay pod flies back by hand.': '当作“地球陨落”过场已经播过：月球空间站变成血红色、穹顶被撕开，中继站的逃生舱改为手动飞回。',
    'Breach: Satellite': '裂口：中继站',"""),
])
