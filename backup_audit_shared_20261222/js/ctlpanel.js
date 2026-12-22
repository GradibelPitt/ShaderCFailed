// Shared "Controls" window for anything you sit in and operate (the ejection pod, the moon tug, the sewer console ...).
// One retro look for all of them, the same as the G book / Lucid 95 / objective box: #c0c0c0 face, bevelled frame,
// navy-to-blue title bar, 'SCF Pixel' font, keys drawn as raised key caps, toggles with a small LED.
// No real Windows marks (user rule 2026-12-10): the title icon is our own little lever glyph.
// Text is written in English; js/i18n.js swaps it on screen (dictionary lines in i18n_zh.js).
//
// window.SCF_CTL
//   const p = SCF_CTL.panel('pod', { title: 'Pod Controls', pos: 'tr' | 'tl' | 'tc' | 'bl' | 'br',
//              rows: [ { k: 'W S', t: 'Thrust' }, { k: 'T', t: 'Autopilot', led: true }, { sep: true }, ... ],
//              reads: [ { id: 'spd', t: 'Speed' } ] });          // sunken read-outs under the rows
//   p.show(); p.hide(); p.led('T', true); p.read('spd', '120 km/h'); p.el
//   SCF_CTL.key('E')  -> html of one key cap, for prompts
//   SCF_CTL.prompt(id, html) -> a small bevelled prompt box bottom-centre: { show(html), hide() }
// Keys in k: separated by spaces ('A D', 'Space C'); 'Mouse' draws a small mouse glyph, 'MouseR' one with the right button lit.
(function () {
  if (window.SCF_CTL) return;
  const CSS = `@font-face{font-family:'SCF Pixel';src:url('css/fonts/Monocraft-400.woff2') format('woff2');font-weight:400;font-display:swap}@font-face{font-family:'SCF Pixel';src:url('css/fonts/Monocraft-600.woff2') format('woff2');font-weight:600;font-display:swap}
.scf-ctl{position:fixed;z-index:9;pointer-events:none;min-width:190px;max-width:260px;font:13px/1.25 'SCF Pixel',Tahoma,Arial,sans-serif;color:#000;background:#c0c0c0;border:2px solid;border-color:#dfdfdf #000 #000 #dfdfdf;box-shadow:inset -1px -1px #808080,inset 1px 1px #fff,0 10px 28px rgba(0,0,0,.45);padding:3px;box-sizing:border-box;opacity:0;transform:translateY(-6px);transition:opacity .25s,transform .25s;user-select:none}
.scf-ctl.on{opacity:1;transform:none}
.scf-ctl.tl{left:18px;top:18px}.scf-ctl.tr{right:18px;top:18px}.scf-ctl.tc{left:50%;top:18px;margin-left:-110px}.scf-ctl.bl{left:18px;bottom:18px}.scf-ctl.br{right:18px;bottom:150px}
.scf-ctl .tt{height:20px;display:flex;align-items:center;gap:5px;padding:0 3px 0 4px;color:#fff;font-weight:600;background:linear-gradient(90deg,#000080,#1084d0);white-space:nowrap}
.scf-ctl .tt b{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis}
.scf-ctl .tt i{width:14px;height:14px;flex:none;box-sizing:border-box;background:#c0c0c0;border:1px solid;border-color:#fff #000 #000 #fff;position:relative}
.scf-ctl .tt i::before{content:'';position:absolute;left:5px;top:2px;width:2px;height:6px;background:#000080}.scf-ctl .tt i::after{content:'';position:absolute;left:2px;top:8px;width:8px;height:2px;background:#000}
.scf-ctl .tt s{width:16px;height:14px;flex:none;box-sizing:border-box;background:#c0c0c0;border:1px solid;border-color:#fff #000 #000 #fff;color:#000;font:600 11px/11px 'SCF Pixel',Tahoma,Arial,sans-serif;text-decoration:none;text-align:center}
.scf-ctl .bd{margin:4px 1px 1px;padding:6px 8px 7px;border:2px solid;border-color:#808080 #fff #fff #808080;display:grid;grid-template-columns:auto 1fr auto;column-gap:9px;row-gap:5px;align-items:center}
.scf-ctl .ks{display:flex;gap:3px;justify-content:flex-end}
.scf-ctl kbd,.scf-ctlp kbd,.scf-kbd{display:inline-block;min-width:13px;padding:0 4px;font:600 12px/16px 'SCF Pixel',Tahoma,Arial,sans-serif;text-align:center;color:#000;background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080;white-space:nowrap}
.scf-ctl kbd.ms{width:12px;min-width:0;padding:0 3px;position:relative;height:16px}
.scf-ctl kbd.ms::before{content:'';position:absolute;left:4px;top:2px;width:8px;height:11px;box-sizing:border-box;border:1px solid #000;border-radius:4px 4px 5px 5px;background:#fff}
.scf-ctl kbd.ms.r::before{background:linear-gradient(90deg,#fff 0 50%,#000080 50%) top/100% 45% no-repeat,#fff}
.scf-ctl kbd.ms::after{content:'';position:absolute;left:8px;top:2px;width:1px;height:5px;background:#000}
.scf-ctl .lb{white-space:nowrap}
.scf-ctl .ld{width:9px;height:9px;box-sizing:border-box;border:1px solid;border-color:#808080 #fff #fff #808080;background:#203820}
.scf-ctl .ld.on{background:#3dff7a;box-shadow:0 0 5px #3dff7a}
.scf-ctl .row.on .lb{color:#000080;font-weight:600}
.scf-ctl hr{grid-column:1/-1;width:100%;margin:1px 0;border:0;border-top:1px solid #808080;border-bottom:1px solid #fff}
.scf-ctl .rd{grid-column:1/-1;display:flex;align-items:center;gap:8px}
.scf-ctl .rd span{white-space:nowrap}
.scf-ctl .rd em{flex:1;font:600 13px/18px 'SCF Pixel',Consolas,monospace;font-style:normal;text-align:right;padding:0 6px;color:#3dff7a;background:#0a140c;border:2px solid;border-color:#808080 #fff #fff #808080}
.scf-ctlp{position:fixed;left:50%;bottom:9%;transform:translateX(-50%);z-index:9;pointer-events:none;display:flex;align-items:center;gap:8px;padding:4px 10px 4px 6px;font:600 13px/1.2 'SCF Pixel',Tahoma,Arial,sans-serif;color:#000;background:#c0c0c0;border:2px solid;border-color:#dfdfdf #000 #000 #dfdfdf;box-shadow:inset -1px -1px #808080,inset 1px 1px #fff,0 6px 18px rgba(0,0,0,.4);opacity:0;transition:opacity .25s;white-space:nowrap}
.scf-ctlp.on{opacity:1}`;
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const st = document.createElement('style'); st.id = 'scfCtlCss'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function key(k) { return k === 'Mouse' ? '<kbd class="ms" title="Mouse"></kbd>' : k === 'MouseR' ? '<kbd class="ms r" title="Right mouse button"></kbd>' : '<kbd>' + esc(k) + '</kbd>'; }
  function keys(k) { return String(k).split(/\s+/).filter(Boolean).map(key).join(''); }
  const panels = {};

  function panel(id, o) {
    style();
    if (panels[id]) { panels[id].el.remove(); delete panels[id]; }
    const el = document.createElement('div');
    el.className = 'scf-ctl ' + (o.pos || 'tr'); el.id = 'scfCtl_' + id;
    let h = '<div class="tt"><i></i><b>' + esc(o.title || 'Controls') + '</b><s>x</s></div><div class="bd">';
    const rowEls = {};
    (o.rows || []).forEach((r, i) => {
      if (r.sep) { h += '<hr>'; return; }
      h += '<div class="ks" data-r="' + i + '">' + keys(r.k) + '</div><div class="lb" data-r="' + i + '">' + esc(r.t) + '</div>'
        + (r.led ? '<div class="ld" data-r="' + i + '"></div>' : '<div></div>');
    });
    (o.reads || []).forEach((r) => { h += '<div class="rd"><span>' + esc(r.t) + '</span><em data-rd="' + esc(r.id) + '">' + esc(r.v || '') + '</em></div>'; });
    h += '</div>';
    el.innerHTML = h;
    (document.body || document.documentElement).appendChild(el);
    (o.rows || []).forEach((r, i) => { if (!r.sep) rowEls[r.k] = rowEls[i] = { lb: el.querySelector('.lb[data-r="' + i + '"]'), ld: el.querySelector('.ld[data-r="' + i + '"]') }; });
    const reads = {}; el.querySelectorAll('em[data-rd]').forEach((e) => { reads[e.dataset.rd] = e; });
    const leds = {};
    const P = {
      el,
      shown: false,
      show() { if (!P.shown) { P.shown = true; el.classList.add('on'); } return P; },
      hide() { if (P.shown) { P.shown = false; el.classList.remove('on'); } return P; },
      led(k, on) { on = !!on; if (leds[k] === on) return P; leds[k] = on; const r = rowEls[k]; if (r && r.ld) { r.ld.classList.toggle('on', on); r.lb.style.color = on ? '#000080' : ''; r.lb.style.fontWeight = on ? '600' : ''; } return P; },
      read(rid, txt) { const e = reads[rid]; if (e && e.textContent !== txt) e.textContent = txt; return P; },
      remove() { el.remove(); delete panels[id]; }
    };
    panels[id] = P;
    return P;
  }

  function prompt(id) {
    style();
    const el = document.createElement('div'); el.className = 'scf-ctlp'; el.id = 'scfCtlP_' + id;
    (document.body || document.documentElement).appendChild(el);
    let last = null;
    return {
      el,
      show(k, t) { const s = k + '|' + t; if (s !== last) { last = s; el.innerHTML = keys(k) + '<span>' + esc(t) + '</span>'; } el.classList.add('on'); },
      hide() { el.classList.remove('on'); }
    };
  }

  window.SCF_CTL = { panel, prompt, key: (k) => (style(), keys(k)), get: (id) => panels[id] };
})();
