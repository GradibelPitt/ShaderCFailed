# Hooks js/i18n.js + js/i18n_zh.js into the game (source/ folder given as argv[1]); backs up every file it changes into argv[2] (optional).
import sys, os, shutil, re
src = sys.argv[1]; bak = sys.argv[2] if len(sys.argv) > 2 else None
top = os.path.dirname(src)
changed = []
def rd(p): return open(p, encoding='utf-8', newline='').read()
def wr(p, s, old):
    if s == old: return
    if bak:
        rel = os.path.relpath(p, top); d = os.path.join(bak, rel); os.makedirs(os.path.dirname(d), exist_ok=True)
        if not os.path.exists(d): shutil.copy2(p, d)
    open(p, 'w', encoding='utf-8', newline='').write(s); changed.append(os.path.relpath(p, top))
def rep(s, a, b, name):
    if s.count(a) != 1: raise SystemExit('ANCHOR %s x%d' % (name, s.count(a)))
    return s.replace(a, b)
TAG = '<script src="js/i18n.js"></script><script src="js/i18n_zh.js"></script>'
for f in sorted(os.listdir(src)):
    if not f.endswith('.html') or f.startswith('trailer') or f.endswith('_test.html'): continue
    p = os.path.join(src, f); s = rd(p)
    if 'js/i18n.js' in s: continue
    nl = '\r\n' if '\r\n' in s else '\n'
    m = re.search(r'<meta charset="utf-8">', s)
    s2 = s[:m.end()] + nl + TAG + s[m.end():]
    wr(p, s2, s)
# main menu: a language button
p = os.path.join(src, 'js', 'menu.js'); s = rd(p)
if 'mLang' not in s:
    s2 = rep(s, '<button class="xp" id="mAch">Achievements</button>',
             '<button class="xp" id="mAch">Achievements</button>\n      <button class="xp" id="mLang"><span data-l="en">English</span>/<span data-l="zh">中文</span></button><style>#mLang{justify-content:center;gap:12px}#mLang span{opacity:.45}#mLang span.on{opacity:1;font-weight:700}</style>', 'menu-btn')
    s2 = rep(s2, "$m('mAch').onclick=()=>showAch(true);",
             "$m('mAch').onclick=()=>showAch(true);\n    // language (js/i18n.js): English / 中文, switches the menu at once, kept for every save\n    const paintLang=()=>{for(const sp of document.querySelectorAll('#mLang span'))sp.classList.toggle('on',sp.dataset.l===(window.SCF_LANG?SCF_LANG():'en'));};paintLang();\n    $m('mLang').onclick=()=>{if(window.SCF_SETLANG)SCF_SETLANG(SCF_LANG()==='zh'?'en':'zh');paintLang();blip(660,0.04);};", 'menu-js')
    s2 = s2.replace('\r\n', '\n').replace('\n', '\r\n') if '\r\n' in s else s2
    wr(p, s2, s)
# G book settings: English / 中文
p = os.path.join(src, 'js', 'gmenu.js'); s = rd(p)
if 'gmLang' not in s:
    s2 = rep(s, """<input type="range" id="gmV" min="0" max="1" step="0.01"></div>'""",
             """<input type="range" id="gmV" min="0" max="1" step="0.01">'\n        + '<label>Language</label><div class="seg" id="gmLang"><button data-l="en">English</button><button data-l="zh">中文</button></div></div>'""", 'gm-html')
    s2 = rep(s2, "V.oninput = () => { SCF_SETTINGS.set('vol', +V.value); show(); };",
             "V.oninput = () => { SCF_SETTINGS.set('vol', +V.value); show(); };\n      const LG = body.querySelectorAll('#gmLang button'), lgPaint = () => LG.forEach((b) => b.classList.toggle('on', b.dataset.l === (window.SCF_LANG ? SCF_LANG() : 'en')));   // language (js/i18n.js): the page text switches at once, text painted into the scene on the next load\n      lgPaint(); LG.forEach((b) => { b.onclick = () => { if (window.SCF_SETLANG) SCF_SETLANG(b.dataset.l); lgPaint(); }; });", 'gm-js')
    s2 = rep(s2, "#gmenu .set .v{float:right;color:#000080;font-weight:600}",
             "#gmenu .set .v{float:right;color:#000080;font-weight:600}#gmenu .set .seg{display:flex;gap:3px;margin-top:2px}#gmenu .set .seg button{min-height:22px;padding:0 12px}#gmenu .set .seg button.on{border-color:#000 #fff #fff #000;box-shadow:inset 1px 1px #808080;background:#dfdfdf;font-weight:600}", 'gm-css')
    s2 = s2.replace('\r\n', '\n').replace('\n', '\r\n') if '\r\n' in s else s2
    wr(p, s2, s)
# start scripts: an English and a Chinese entry (?lang=en / ?lang=zh, remembered by the game)
p = os.path.join(top, 'start_game.bat'); s = rd(p)
if 'SCF_Q' not in s:
    s2 = rep(s, 'start "" "http://127.0.0.1:%PORT%"', 'start "" "http://127.0.0.1:%PORT%/%SCF_Q%"', 'bat-start')
    s2 = rep(s2, '-File "%~dp0server.ps1" -Port %PORT%', '-File "%~dp0server.ps1" -Port %PORT% -Query "%SCF_Q%"', 'bat-ps')
    wr(p, s2, s)
p = os.path.join(top, 'server.ps1'); s = rd(p)
if '$Query' not in s:
    s2 = rep(s, 'param([int]$Port = 8080)', "param([int]$Port = 8080, [string]$Query = '')", 'ps-param')
    s2 = rep(s2, 'Start-Process "http://127.0.0.1:$Port/"', 'Start-Process "http://127.0.0.1:$Port/$Query"', 'ps-open')
    wr(p, s2, s)
p = os.path.join(top, 'start_game.command'); s = rd(p)
if 'SCF_Q' not in s:
    s2 = rep(s, 'URL="http://127.0.0.1:$PORT"', 'URL="http://127.0.0.1:$PORT/${SCF_Q:-}"', 'cmd-url')
    wr(p, s2, s)
for lang, name in (('en', 'English'), ('zh', 'Chinese')):
    p = os.path.join(top, 'start_game_%s.bat' % lang)
    if not os.path.exists(p):
        open(p, 'w', newline='').write('@echo off\r\nrem Shader Compilation Failed in %s: the same game, opened with ?lang=%s (the game remembers it; Settings can change it any time).\r\nset "SCF_Q=?lang=%s"\r\ncall "%%~dp0start_game.bat"\r\n' % (name, lang, lang)); changed.append(os.path.basename(p))
    p = os.path.join(top, 'start_game_%s.command' % lang)
    if not os.path.exists(p):
        open(p, 'w', newline='').write('#!/bin/bash\n# Shader Compilation Failed in %s: the same game, opened with ?lang=%s (the game remembers it; Settings can change it any time).\nexport SCF_Q="?lang=%s"\nexec bash "$(dirname "$0")/start_game.command"\n' % (name, lang, lang)); os.chmod(p, 0o755); changed.append(os.path.basename(p))
print('\n'.join(changed))
# loading screen: its word is drawn from a 5x7 grid (Latin only); in Chinese it is written with a font instead
p = os.path.join(src, 'js', 'loading.js'); s = rd(p)
if 'SCF_LANG' not in s:
    a = "    wctx.fillStyle = light(bg) ? '#3a3f46' : '#d8dbe0';\n"
    if a not in s: a = a.replace('\n', '\r\n')
    b = a + "    if (window.SCF_LANG && SCF_LANG() === 'zh') { wctx.font = 'bold 22px \"Microsoft YaHei\", \"PingFang SC\", \"Noto Sans SC\", sans-serif'; wctx.textBaseline = 'middle'; wctx.fillText('加载中' + '.'.repeat(dots), 8 * 4, word.height / 2 + 1); return; }   // Chinese (js/i18n.js): no 5x7 glyphs for it\n"
    if '\r\n' in a: b = b.replace('\n', '\r\n').replace('\r\r\n', '\r\n')
    s2 = rep(s, a, b, 'loading')
    wr(p, s2, s)
    print('js/loading.js')
