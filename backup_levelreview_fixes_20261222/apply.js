// anchored edits; each old text must occur exactly once. usage: node apply.js <js dir>
const fs = require('fs'), path = require('path'); const dir = process.argv[2]; let bad = 0; const out = {};
function ed(file, pairs) {
  const p = path.join(dir, file), raw = fs.readFileSync(p, 'utf8'), crlf = raw.includes('\r\n'); let s = crlf ? raw.replace(/\r\n/g, '\n') : raw;
  if (crlf && raw.replace(/\r\n/g, '').includes('\n')) { console.log('MIXED EOL', file); bad++; }
  for (const [a, b] of pairs) { const n = s.split(a).length - 1; if (n !== 1) { console.log('ANCHOR', n, file, a.slice(0, 80)); bad++; continue; } s = s.replace(a, () => b); }
  out[p] = crlf ? s.replace(/\n/g, '\r\n') : s;
}
ed('gmenu.js', [["SCF_SAVE.get('pcPower') || SCF_SAVE.get('allLevels')));", "SCF_SAVE.get('pcPower') || SCF_SAVE.get('allLevels') || SCF_SAVE.get('rootBlocked')));   // (rootBlocked: the Spire has sent you back for the hooks still holding, so the way back must be open)"]]);
ed('levelobj.js', [
  ["   - Hub (after su was blocked for too few breaches, save key uploadBlocked; js/pcos.js): \"Break another hook in the stamp\" with hints\n     for the hooks still holding, then \"Go back to the computer\" once SCF_BREACH.canUpload() (all three). */",
   "   - Hub (after the Spire's root login was refused for too few breaches, save key rootBlocked; js/spire.js): \"Break another hook in the\n     stamp\" with hints for the hooks still holding, until SCF_BREACH.canUpload() (all three). */"],
  ["SV.get('uploadBlocked') && !SV.get('uploaded')) {\n      if (B.canUpload()) return ['Go back to the computer', 'Try su again'];", "SV.get('rootBlocked')) {\n      if (B.canUpload()) return 'done';"]]);
ed('podflight.js', [
  ["// the relay's body for knocking into, in its own units: the tower (a column), the broken ring (a fat torus), the pad\n", "// the relay's body for knocking into, in its own units: the tower (a column, and the slimmer block at its top, which stands off to one\n// side under the pad), the broken ring (a fat torus, open between its two ends: RING_G0 to one side of +x, RING_G1 to the other), the pad\n"],
  ["const COL_R = 310, COL_Y0 = -2600, RING_RR = 2000,", "const COL_R = 310, COL_Y0 = -2600, COL_Y1 = 1640, TOP_R = 200, RING_G0 = 0.535, RING_G1 = 0.625, RING_RR = 2000,"],
  [`    if (p.y > COL_Y0 - R && p.y < TOP_Y + R) {
      const d = Math.hypot(p.x, p.z);
      if (d < COL_R + R) {
        const pr = COL_R + R - d, pt = TOP_Y + R - p.y, pb = p.y - (COL_Y0 - R);
        if (pt < pr && pt < pb) { n = _r.set(0, 1, 0); pen = pt; } else if (pb < pr) { n = _r.set(0, -1, 0); pen = pb; } else { n = _r.set(p.x / (d || 1), 0, p.z / (d || 1)); pen = pr; }
      }
    }`,
  `    for (const [cx, cr, y0, y1] of [[PAD_X, TOP_R, COL_Y1, TOP_Y], [0, COL_R, COL_Y0, COL_Y1]]) {
      if (n || p.y <= y0 - R || p.y >= y1 + R) continue;
      const dx = p.x - cx, d = Math.hypot(dx, p.z);
      if (d < cr + R) {
        const pr = cr + R - d, pt = y1 + R - p.y, pb = y0 === COL_Y0 ? p.y - (y0 - R) : 1e9;
        if (pt < pr && pt < pb) { n = _r.set(0, 1, 0); pen = pt; } else if (pb < pr) { n = _r.set(0, -1, 0); pen = pb; } else { n = _r.set(dx / (d || 1), 0, p.z / (d || 1)); pen = pr; }
      }
    }`],
  [`      if (e < 1) { const gx`, `      const a = Math.atan2(p.z, p.x), pg = (a > 0 ? a - RING_G0 : -a - RING_G1) * rad + R;   // how far past the nearer end of it, along the ring (below 0: in the gap)
      if (e < 1 && pg > 0) { const gx`],
  [`pen = (1 - e) * Math.min(A, B); }`, `pen = (1 - e) * Math.min(A, B);
        if (pg < pen) { const k = a > 0 ? 1 : -1; n = _r.set(k * Math.sin(a), 0, -k * Math.cos(a)); pen = pg; } }   // (at an end: out into the gap)`]]);
ed('pcos.js', [["if (/\\.txt$/i.test(f.name) ||", "if (/\\.(txt|log)$/i.test(f.name) ||"]]);
ed('riverhall.js', [["    doorNear(cam, dir) { if (door.open) return false; _dd.copy(doorAt).sub(cam); const d = _dd.length(); return d < 1.6 && (d < 0.5 || _dd.dot(dir) / d > 0.6); },",
  "    doorNear(cam, dir) {   // (looked for at the height of your eyes, big or small, so it also answers with your nose against the door)\n      if (door.open) return false; doorAt.y = O.y + DC.y + Math.max(0.35, Math.min(1.9, cam.y - O.y - DC.y));\n      _dd.copy(doorAt).sub(cam); const d = _dd.length(); return d < 1.6 && (d < 0.5 || _dd.dot(dir) / d > 0.6);\n    },"]]);
ed('backstage.js', [["(Admin's launcher leaves it lying here)\n", "(Admin's launcher leaves it lying here)\nif (hasGrapple) grapple.visible = false;   // (coming back: it is with you, not on the bench)\n"]]);
ed('satellite.js', [
  ["the level-select hall, hub.html#wake). Kept in the save before the page is left: 'earthfall' = true (from then on the Moon Station is red\n// and broken every time you come back, js/moonstation.js, and this does not play again: boarding here flies you back by hand as before),\n// and 'scene' = 'hub' (so Continue does not bring you back into the relay).",
   "the level-select hall, hub.html#wake). Kept in the save before the page is left: 'scene' = 'earthfall' (so Continue plays it again if you\n// quit in the middle). When it has played, js/earthfall.js saves 'earthfall' = true (from then on the Moon Station is red and broken every\n// time you come back, js/moonstation.js, and this does not play again: boarding here flies you back by hand as before) and 'scene' = 'hub'."],
  ["  SAVE.set('earthfall', true); SAVE.set('scene', 'hub');\n", "  SAVE.set('scene', 'earthfall');\n"],
  ["// counts only once the door is open (else you are put just inside). Coming back", "// counts only once the door is open (else you are put just inside). Falling past a ring of light without landing on anything since: that\n// ring, as after dying. Coming back"],
  ["z: FOOT.z, yaw: S.yaw, pitch: S.pitch };", "z: FOOT.z, yaw: S.yaw, pitch: S.pitch, check: S.check.collar ? 0 : S.check.y };"],
  ["  if (p.y > -1) { p.y = 0; if (!walkable", "  const ring = num(r.check) && CHECKS.find((c) => Math.abs(c.y - r.check) < 1);\n  if (ring && p.y > ring.y - 1) {   // the ring you last fell through is further down than anything you stood on\n    if (!S.hatchOpen) openHatch(true);\n    for (const c of CHECKS) if (c.y >= ring.y) c.passed = true;\n    S.check = { y: ring.y, collar: false }; S.p.set(0, ring.y - 3, 0); S.v.set(0, 0, 0); S.ground = false; letGo(false); S.okX = S.okZ = 0; S.pitch = -0.9;\n    if (num(r.yaw)) S.yaw = r.yaw;\n    return;\n  }\n  if (p.y > -1) { p.y = 0; if (!walkable"],
  ["S.check = { y: 0, collar: true }; S.phase = S.hatchOpen ?", "S.check = { y: 0, collar: true }; for (const c of CHECKS) c.passed = false; S.phase = S.hatchOpen ?"]]);
ed('earthfall.js', [["    cancelAnimationFrame(raf);   // (the black stays up", "    try { const SV = window.SCF_SAVE; if (SV && SV.get('scene') === 'earthfall') { SV.set('earthfall', true); SV.set('scene', 'hub'); } } catch (e) {}   // seen to the end (js/satellite.js toEarthfall)\n    cancelAnimationFrame(raf);   // (the black stays up"]]);
ed('save.js', [["sewer: 'sewer.html', tvmaze: 'tvmaze.html' };", "sewer: 'sewer.html', tvmaze: 'tvmaze.html',\n    earthfall: 'earthfall.html', ending: 'ending.html' };   // (these two only while they play: quit in the middle and Continue plays them again)"],
  ["(save key 'earthfall', set by js/satellite.js)", "(save key 'earthfall', set by js/earthfall.js)"]]);
ed('menu.js', [["tvmaze:'The TV maze'})[d.scene]", "tvmaze:'The TV maze',earthfall:'Relay 0417',ending:'The Spire'})[d.scene]"]]);
ed('endingroute.js', [["window.SCF_SAVE.set('kernelDown', true); }", "{ window.SCF_SAVE.set('kernelDown', true); window.SCF_SAVE.set('scene', 'ending'); } }"],
  ["(window.SCF_RUIN, js/save.js)", "(window.SCF_RUIN, js/save.js); and Continue plays the ending again if you quit before it is over (js/ending.js puts 'scene' back)"]]);
ed('ending.js', [["if (window.SCF_ACH) window.SCF_ACH.unlock('dawn'); }", "if (window.SCF_ACH) window.SCF_ACH.unlock('dawn'); const SV = window.SCF_SAVE; if (SV && SV.get('scene') === 'ending') SV.set('scene', 'spire'); }   // (seen to the end: Continue goes to the Spire again, js/endingroute.js)"]]);
ed('store.js', [
  ["for (const P of pickups) P.g.visible = !got(P.id); const SV = window.SCF_SAVE;\n", "const SV = window.SCF_SAVE;\n  for (const P of pickups) P.g.visible = !(got(P.id) || (P.id === 'socket' && SV && SV.get('pcPower')));   // (the strip leaves your hands once it is plugged in at the computer: it is not back on the shelf)\n"],
  ["let cineSmall = false;\n", "// (a ladder has your outside size: getting on one while cineSmall keeps you small, ladSmall, or you would grow on the way up and not fit the\n// duct. In the duct that is your real size from then on, as you came down it; back on the floor it is forgotten.)\nlet cineSmall = false, ladSmall = false;\n"],
  ["  { const p = player.pos; if (cineSmall && (p.x", "  if (ladSmall && player.mode === 'walk') { ladSmall = false; if (inDuctY(player.pos.y)) { if (window.SCF_SAVE) window.SCF_SAVE.set('small', true); } else small = false; }\n  { const p = player.pos; if (cineSmall && (p.x"],
  ["function mountLadder(H, y) {\n", "function mountLadder(H, y) {\n  if (cineSmall && !small && inCinema()) small = ladSmall = true;\n"]]);
ed('spire.js', [
  [`  let h = HEAD.map((s) => '<span class="dim">' + esc(s) + '</span>').join('\\n') + '\\n';
  h += T.log.map(([s, c]) => (c ? '<span class="' + c + '">' + esc(s) + '</span>' : esc(s))).join('\\n');
  if (!T.granted) h += (T.log.length ? '\\n' : '') + 'ROOT LOGIN: ' + esc('*'.repeat(T.buf.length)) + '<span class="cur">_</span>';
  else h += '\\n\\n<span class="dim">[Esc] close</span>';
  pre.innerHTML = h;`,
  `  const all = [...HEAD.map((s) => [s, 'dim']), ...T.log].map(([s, c]) => (c ? '<span class="' + c + '">' + esc(s) + '</span>' : esc(s)));
  const end = !T.granted ? 'ROOT LOGIN: ' + esc('*'.repeat(T.buf.length)) + '<span class="cur">_</span>' : '\\n<span class="dim">[Esc] close</span>';
  for (let k = 0; k <= all.length; k++) {   // (as a terminal scrolls: the oldest lines go when it is full, so the line you type on is always in sight)
    pre.innerHTML = all.slice(k).concat(end).join('\\n'); if (TERM.scrollHeight <= TERM.clientHeight) break;
  }`],
  ["function grant() {\n  T.granted = true; T.log = [[", "function grantedLog() {\n  T.granted = true; T.log = [["],
  ["THE SESSION WILL BE YOURS.', '']];\n  drawTerm();", "THE SESSION WILL BE YOURS.', '']];\n}\nfunction grant() {\n  grantedLog(); drawTerm();"],
  ["if (MODE !== 'room' || T.granted || SEAT.on) return; let was", "if (MODE !== 'room' || SEAT.on) return; if (T.granted) { objective('Sit in the link chair'); return; } let was"],
  ["// start: inside the door (from the cable car) or, with #hub, straight into the broken hub\n", "// start: inside the door (from the cable car) or, with #hub, straight into the broken hub\ntry { if (SV() && SV().get('rootLogin') && hooksAll()) grantedLog(); } catch (e) {}   // (you logged in here before: the terminal still knows you)\n"]]);
ed('i18n_zh.js', [["'OPEN': '已打开'", "'OPEN': '打开'"],
  ["[/^BULKHEAD (\\d+) \\/ (\\d+)$/, '隔离门 $1 / $2'],", "[/^BULKHEAD (\\d+) \\/ (\\d+)$/, '隔离门 $1 / $2'], [/^BULKHEAD (\\d+) OF (\\d+)$/, '隔离门 $1 / $2'], [/^(\\d+) \\/ (\\d+) down$/, '已破 $1 / $2'],"]]);
if (bad) { console.log('nothing written'); process.exit(1); }
for (const p in out) fs.writeFileSync(p, out[p]); console.log('wrote', Object.keys(out).length);
