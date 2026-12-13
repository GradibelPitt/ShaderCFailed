import io, sys, os
p = os.path.join(sys.argv[1], 'js/podflight.js')
s = io.open(p, encoding='utf-8', newline='').read()
def cut(s, a, b, new):
    if s.count(a) != 1: raise SystemExit('ANCHOR %d %r' % (s.count(a), a[:60]))
    i = s.index(a); j = s.index(b, i) + len(b); return s[:i] + new + s[j:]
s = cut(s, "  const HELP_FULL = 'MOUSE '", "TO TAKE THE CONTROLS';",
  "  // (user 2026-12-10: no key-by-key instructions on screen; the green ring, the marker and the hold bar show what to do)\n"
  "  const HELP_FULL = K('T') + ' AUTO';\n"
  "  const HELP_AUTO = '<span style=\"color:#5dff9e\">AUTO</span>';")
s = cut(s, "    if (POD.phase === 'launch') setCap(S.auto ? 'LAUNCH · AUTOPILOT ON'", "'MANUAL CONTROL · T AUTOPILOT');",
  "    if (POD.phase === 'launch') setCap('LAUNCH');\n"
  "    else if (POD.phase === 'fly') setCap(inZone ? (rs < DOCK_V ? 'HOLD STILL' : 'TOO FAST') : S.auto ? 'AUTOPILOT' : 'RELAY 0417');")
s = cut(s, "    if (POD.phase === 'fly' || POD.phase === 'launch') { help.innerHTML = S.auto ? HELP_AUTO", "'0.55'; }",
  "    if (POD.phase === 'fly' || POD.phase === 'launch') { help.innerHTML = S.auto ? HELP_AUTO : HELP_FULL; help.style.opacity = S.auto ? '1' : '0.6'; }")
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('ok')
