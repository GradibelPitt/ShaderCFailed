# Swaps the final boss's body for the cube (js/cubeboss.js) in js/finalboss.js, by exact replacements; stops if any is not found once.
import sys, io
path = sys.argv[1]
s = io.open(path, encoding='utf-8', newline='').read()
nl = '\r\n' if '\r\n' in s else '\n'
s = s.replace('\r\n', '\n')
R = [
 ("import { buildBoss } from './fb_boss.js';",
  "import { buildBoss } from './cubeboss.js';   // the body: the red and black cube (js/fb_boss.js, the winged one, is no longer used here)"),
 ("// a towering winged Phyrexian, porcelain and chrome over sinew, six blade wings, a halo crown (an original design; no tentacles).",
  "// a towering winged Phyrexian, porcelain and chrome over sinew, six blade wings, a halo crown (an original design; no tentacles).\n"
  "// THE BODY IS NOW THE CUBE (js/cubeboss.js): a great red and black cube of 26 small cubes hanging over the floor. To attack it comes\n"
  "// apart; nine of the small cubes do what the wings did (they slam down, they sweep the floor on a beam, one comes for you); while it\n"
  "// is apart its core shows and can be shot (BAL.dmgCore); shut, only the shell can be hit (BAL.dmgShell). Where the notes below say\n"
  "// wing, head or eyes, read: a striking cube, the core. Drones now come down out of the sky."),
 ("dmgBody: 10, dmgHead: 16, dmgCore: 30,", "dmgBody: 10, dmgShell: 4, dmgHead: 16, dmgCore: 30,"),
 ("const headW = () => HEAD.localToWorld(new V3(0, 3.05, 0.9));",
  "const headW = () => BS.core.getWorldPosition(new V3());   // (the cube has no head: what came from its eyes comes from its core)"),
 ("function bossVisible(v) { BOSS.visible = v; for (const te of WINGS) te.g.visible = v; }",
  "function bossVisible(v) { BOSS.visible = v; BS.setVisible(v); for (const te of WINGS) te.g.visible = v; }"),
 ("  // under it: the tip and the last few metres of its body\n"
  "  if (S.dead < 0 && P.pos.y < 1.6) { const dir = new V3(te.base.x - p.x, 0, te.base.z - p.z).normalize(), q = new V3(P.pos.x - p.x, 0, P.pos.z - p.z), along = clamp(q.dot(dir), 0, 10), d = q.addScaledVector(dir, -along).length(); if (d < 2.2 + BODY) damage(BAL.hitSlam, p); }",
  "  // under it: the cube's own square on the floor\n"
  "  if (S.dead < 0 && P.pos.y < BS.CUBE.S * K) { const hs = BS.CUBE.S * K / 2 + BODY, q = new V3(P.pos.x - p.x, 0, P.pos.z - p.z).applyAxisAngle(new V3(0, 1, 0), -Math.atan2(p.x, p.z)); if (Math.abs(q.x) < hs && Math.abs(q.z) < hs) damage(BAL.hitSlam, p); }"),
 ("later(0.5 + i * 0.35, () => makeDrone(TORSO.localToWorld(new V3(rnd(-1.5, 1.5), 6, -2.4)), i, n));",
  "later(0.5 + i * 0.35, () => makeDrone(new V3(P.pos.x + rnd(-16, 16), 70 + rnd(0, 12), P.pos.z + rnd(-16, 16)), i, n));   /* they come down out of the sky, not out of it */"),
 ("  if (B.stagger > 0) { B.stagger -= dt; if (B.stagger <= 0) showSub('', 0.1); }\n  // what it does",
  "  // the cube: it comes apart to attack (and when staggered, and for as long as a laser of its is lit); its core shows while it is apart\n"
  "  BS.update(dt, WT, { open: B.state === 'attack' || B.state === 'transition' || B.stagger > 0 || XL.length > 0, p2, flare: B.flare, stagger: B.stagger > 0, state: B.state, deadT: B.t, intro: S.mode === 'intro' ? S.intro : -1, title: S.mode === 'title' });\n"
  "  if (B.stagger > 0) { B.stagger -= dt; if (B.stagger <= 0) showSub('', 0.1); }\n  // what it does"),
 ("  GORE.emit(p, part === 'core' ? 14 : 6, part === 'core' ? 4 : 2.5); SND.flesh(p, part === 'core'); if (part === 'core') SPK.emit(p, 8, 4);",
  "  if (part === 'core') { GORE.emit(p, 14, 4); SND.flesh(p, true); SPK.emit(p, 8, 4); } else { SPK.emit(p, 7, 3); SND.ping(p, false); }   // the shell rings; the core bleeds"),
 ("  showMsg('THE MOTHER AWAKENS', '', 3.2);", "  showMsg('KERNEL PANIC', '', 3.2);"),
 ("showMsg('MOTHER FELLED', '', 7);", "showMsg('PROCESS TERMINATED', '', 7);"),
 ("    const tp = rayCylOut(o, d, 3.0 * K); if (tp < best && o.y + d.y * tp < 7.5 * K) { best = tp; hit = { kind: 'boss', dmg: BAL.dmgBody * 0.5, part: 'body' }; }   // the gown and the cables under it: armoured, half damage\n"
  "    const parts = [['core', coreW(), 0.62 * K, BAL.dmgCore], ['head', headW(), 0.85 * K, BAL.dmgHead], ['body', TORSO.localToWorld(new V3(0, 4.6, 0)), 1.55 * K, BAL.dmgBody], ['body', TORSO.localToWorld(new V3(0, 2.2, 0)), 1.3 * K, BAL.dmgBody], ['body', TORSO.localToWorld(new V3(0, 6.0, -0.1)), 1.0 * K, BAL.dmgBody]];\n"
  "    for (const [part, c, r, dmg] of parts) { const t = raySphere(o, d, c, r); if (t >= 0 && t < best - (part === 'core' ? -1.2 : 0)) { best = t; hit = { kind: 'boss', part, dmg }; } }\n",
  "    const h = BS.ray(o, d, best); if (h) { best = h.t; hit = { kind: 'boss', part: h.part, idx: h.idx, dmg: h.part === 'core' ? BAL.dmgCore : BAL.dmgShell }; }   // shut, only the shell can be hit; apart, the core shows between the cubes\n"),
 ("hit = { kind: 'boss', part: 'tent', dmg: te.low > 0.8 ? BAL.dmgTentDown : BAL.dmgTentAir }; } }",
  "hit = { kind: 'boss', part: 'tent', idx: te.c.i, dmg: te.low > 0.8 ? BAL.dmgTentDown : BAL.dmgTentAir }; } }"),
 ("  if (hit && hit.kind === 'boss') hurtBoss(hit.dmg * MUL, p, hit.part);",
  "  if (hit && hit.kind === 'boss') { hurtBoss(hit.dmg * MUL, p, hit.part); if (hit.idx != null) BS.flash(hit.idx, 0.35); }"),
 ("  bossVisible(true); BS.core.visible = true; coreHalo.visible = true;", "  bossVisible(true); BS.reset(); BS.core.visible = true; coreHalo.visible = true;"),
 ("showMsg('THE GRAFTED MOTHER', '', 3.5);", "showMsg('THE KERNEL', '', 3.5);"),
 ("'<div class=\"nm\">THE GRAFTED MOTHER</div>", "'<div class=\"nm\">THE KERNEL</div>"),
 ("'<h1>THE GRAFTED MOTHER</h1>", "'<h1>THE KERNEL</h1>"),
 ("{ t: 'The Grafted Mother', html: '<p>It was grafted into the machine, and grafted the machine into itself.</p>", "{ t: 'The Kernel', html: '<p>A cube of red light in a black frame. It comes apart to strike, and what it keeps inside shows.</p>"),
 ("The core in its chest is the weak point.", "Shut, only its shell can be hit, for little. When it comes apart to attack, shoot the core between the cubes."),
 ("Red rings: a wing or a feather about to land.", "Red rings: a cube or a spike about to land. A cube sweeping the floor drags a beam: jump it."),
]
for old, new in R:
    n = s.count(old)
    if n != 1:
        sys.exit('NOT FOUND ONCE (%d): %s' % (n, old[:90]))
    s = s.replace(old, new)
io.open(path, 'w', encoding='utf-8', newline='').write(s.replace('\n', nl))
print('patched', path, len(R), 'places')
