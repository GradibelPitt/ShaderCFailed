import sys, re, os
root = sys.argv[1]
def edit(path, pairs):
    p = os.path.join(root, path); s = open(p, encoding='utf-8', newline='').read()
    crlf = '\r\n' in s
    for old, new in pairs:
        if crlf: old = old.replace('\r\n', '\n').replace('\n', '\r\n'); new = new.replace('\r\n', '\n').replace('\n', '\r\n')
        n = s.count(old)
        if n != 1: sys.exit('%s: %d matches for %r' % (path, n, old[:70]))
        s = s.replace(old, new)
    open(p, 'w', encoding='utf-8', newline='').write(s); print('ok', path)
def line_with(path, needle):
    s = open(os.path.join(root, path), encoding='utf-8', newline='').read()
    m = [l for l in s.splitlines(True) if needle in l]
    if len(m) != 1: sys.exit('%s: %d lines with %r' % (path, len(m), needle))
    return m[0]

# equip.js
fl = line_with('js/equip.js', "    fuse: { name: 'Relay fuse'")
edit('js/equip.js', [
  (fl, ''),
  ("'rocket', 'grapple', 'watch', 'fuse', 'ballgun'];", "'rocket', 'grapple', 'watch', 'ballgun'];"),
  ("// the fuse) can be put in the left hand", "// ) can be put in the left hand"),
  ("s.set('adminItems', []); })();", "s.set('adminItems', []); })();\n  (function () { const s = S(); if (!s) return; const v = s.get('items'), p = s.get('itemPack'); if (Array.isArray(v) && v.includes('fuse')) s.set('items', v.filter((id) => id !== 'fuse')); if (Array.isArray(p) && p.includes('fuse')) s.set('itemPack', p.filter((id) => id !== 'fuse')); if (s.get('itemL') === 'fuse') s.set('itemL', null); })();   // the Relay fuse is no longer an item (user 2026-12-16): old saves drop it"),
])
# inspect.js
il = line_with('js/inspect.js', "    fuse: { name: 'Relay fuse'")
s = open(os.path.join(root, 'js/inspect.js'), encoding='utf-8', newline='').read()
a = s.index('  function fuseModel() {'); b = s.index('  function sizeGunModel() {')
fm = s[a:b]
edit('js/inspect.js', [(il, ''), (fm, '')])
# satellite.js
edit('js/satellite.js', [
  ("const FUSE_ICON = '<rect x=\"13\" y=\"9\" width=\"14\" height=\"22\" rx=\"3\"/><path d=\"M15 9V5h10v4M15 31v4h10v-4\"/><path d=\"M21 13l-3 7h5l-3 7\"/>';\nif (window.Equip) window.Equip.define('fuse', { name: 'Relay fuse', icon: FUSE_ICON });\n", ''),
  ("  if (window.Equip) { window.Equip.define('fuse', { name: 'Relay fuse', icon: FUSE_ICON }); window.Equip.add('fuse', { from: f.fuse, camera }); }\n", ''),
  ("/* ---------------- the fuse you keep ---------------- */\n", ''),
  ("the door opens; the fuse stays in your hand", "the door opens (the fuse is not an item any more, user 2026-12-16)"),
  ("// The last fuse stays in your hand (item 'fuse', Relay fuse).", "// The last fuse is pulled (it is not kept as an item: user 2026-12-16)."),
])
# sewer.js (two only: lists)
p = os.path.join(root, 'js/sewer.js'); s = open(p, encoding='utf-8', newline='').read()
old = "'pump', 'rocket', 'fuse', 'ballgun']"
if s.count(old) != 2: sys.exit('sewer count %d' % s.count(old))
open(p, 'w', encoding='utf-8', newline='').write(s.replace(old, "'pump', 'rocket', 'ballgun']")); print('ok sewer')
# i18n_zh.js
edit('js/i18n_zh.js', [
  (" 'Relay fuse': '中继保险丝',", ''),
  (line_with('js/i18n_zh.js', "'The last broadcast fuse out of Relay 0417."), ''),
])
# book/00_items/text.js
s = open(os.path.join(root, 'book/00_items/text.js'), encoding='utf-8', newline='').read()
a = s.index('  fuse: {'); b = s.index('  gun: {')
edit('book/00_items/text.js', [(s[a:b], '')])
