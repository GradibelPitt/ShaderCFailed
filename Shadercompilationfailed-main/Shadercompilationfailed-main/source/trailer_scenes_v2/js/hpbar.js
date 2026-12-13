// The player's health bar, shared by every fight (js/towercombat.js, js/finalboss.js; any new fight should use it too).
// Always in the lower left corner, slim and low so it never covers the view: a number, a thin slanted bar marked in tenths,
// a pale "chip" that shows what the last hit took and drains a moment later (as in the Souls games), a red pulse when low,
// and "∞" while Admin settings' Unlimited health is on (window.SCF_INFHP()).
//   const HP = createHPBar({ heals: true });   // heals: show a row of pips (the final boss's Q heals)
//   every frame: HP.update(dt, hp, max);  HP.setHeals(left, total);  HP.show(bool);  HP.dim(bool) (in a first-person cutscene)
'use strict';
const CSS = `
.scf-hp{position:fixed;left:32px;bottom:28px;width:clamp(210px,21vw,300px);pointer-events:none;z-index:6;
  font-family:'Segoe UI',system-ui,sans-serif;color:#efe7e2;text-shadow:0 1px 3px rgba(0,0,0,.85);transition:opacity .35s;user-select:none}
.scf-hp.dim{opacity:.35}.scf-hp.off{opacity:0}
.scf-hp .row{display:flex;align-items:flex-end;gap:10px;margin:0 0 6px 2px}
.scf-hp .ic{width:13px;height:13px;margin-bottom:3px;flex:none;position:relative}
.scf-hp .ic:before,.scf-hp .ic:after{content:'';position:absolute;background:currentColor;border-radius:1px}
.scf-hp .ic:before{left:5px;top:0;width:3px;height:13px}.scf-hp .ic:after{left:0;top:5px;width:13px;height:3px}
.scf-hp .num{font:600 22px/1 'Segoe UI Semibold','Segoe UI',system-ui,sans-serif;letter-spacing:.02em;font-variant-numeric:tabular-nums;min-width:2.2ch}
.scf-hp .max{font-size:12px;opacity:.5;margin-bottom:2px;letter-spacing:.06em}
.scf-hp .heals{margin-left:auto;margin-bottom:2px;display:flex;gap:4px;align-items:center;font-size:11px;letter-spacing:.12em;opacity:.85}
.scf-hp .heals b{width:7px;height:12px;border-radius:2px;background:#e2ab4c;box-shadow:0 0 6px rgba(255,170,60,.55)}
.scf-hp .heals b.no{background:rgba(150,120,90,.3);box-shadow:none}
.scf-hp .bar{position:relative;height:7px;transform:skewX(-20deg);background:rgba(12,8,10,.55);
  box-shadow:0 0 0 1px rgba(255,240,235,.16),0 2px 10px rgba(0,0,0,.45);overflow:hidden;backdrop-filter:blur(3px)}
.scf-hp .bar i{position:absolute;inset:0;transform-origin:left;transform:scaleX(1)}
.scf-hp .chip{background:#fff3e8;opacity:.75}
.scf-hp .fill{background:linear-gradient(90deg,#d9d2cc,#f6f0ea);transition:background .3s}
.scf-hp .tick{background:repeating-linear-gradient(90deg,transparent 0,transparent calc(10% - 1px),rgba(0,0,0,.55) calc(10% - 1px),rgba(0,0,0,.55) 10%)}
.scf-hp .flash{background:#fff;opacity:0}
.scf-hp.mid .fill{background:linear-gradient(90deg,#d88a3a,#f2b86a)}
.scf-hp.low .fill{background:linear-gradient(90deg,#b01e18,#ff4a36)}
.scf-hp.low .num{color:#ff6a58;animation:scfHpPulse 1s ease-in-out infinite}
.scf-hp.low .bar{animation:scfHpGlow 1s ease-in-out infinite}
.scf-hp.inf .fill{background:linear-gradient(90deg,#7fc8e8,#cdefff)}
.scf-hp.inf .num{color:#bfe8ff}
@keyframes scfHpPulse{50%{opacity:.55}}
@keyframes scfHpGlow{50%{box-shadow:0 0 0 1px rgba(255,80,60,.7),0 0 14px rgba(255,40,20,.55)}}
`;
export function createHPBar(opt = {}) {
  if (!document.getElementById('scfHpCss')) { const s = document.createElement('style'); s.id = 'scfHpCss'; s.textContent = CSS; document.head.appendChild(s); }
  const el = document.createElement('div'); el.className = 'scf-hp off';
  el.innerHTML = '<div class="row"><span class="ic"></span><span class="num">100</span><span class="max">/ 100</span>' + (opt.heals ? '<span class="heals"></span>' : '') + '</div>' +
    '<div class="bar"><i class="chip"></i><i class="fill"></i><i class="flash"></i><i class="tick"></i></div>';
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s), NUM = q('.num'), MAX = q('.max'), CHIP = q('.chip'), FILL = q('.fill'), FL = q('.flash'), BAR = q('.bar'), HE = q('.heals');
  let shown = -1, chip = -1, hold = 0, flash = 0, shake = 0, last = -1, txt = '', cls = '';
  return {
    el,
    update(dt, hp, max) {
      max = max || 100; const f = Math.max(0, Math.min(1, hp / max));
      if (shown < 0) shown = chip = f;
      if (f < shown - 1e-4) { if (chip < shown) chip = Math.max(chip, shown); hold = 0.55; flash = 1; shake = Math.min(1, shake + (shown - f) * 6); shown = f; }
      else shown += (f - shown) * Math.min(1, dt * 10);   // rising (regen, a heal): it fills smoothly
      if (hold > 0) hold -= dt; else chip = Math.max(shown, chip - dt * 0.6);
      if (chip < shown) chip = shown;
      flash = Math.max(0, flash - dt * 5); shake = Math.max(0, shake - dt * 4);
      FILL.style.transform = `scaleX(${shown})`; CHIP.style.transform = `scaleX(${chip})`; FL.style.transform = `scaleX(${shown})`; FL.style.opacity = String(flash * 0.6);
      BAR.style.translate = shake > 0 ? `${(Math.random() - 0.5) * shake * 5}px ${(Math.random() - 0.5) * shake * 3}px` : '';
      const inf = !!(window.SCF_INFHP && window.SCF_INFHP());
      const t = inf ? '∞' : String(Math.ceil(hp)); if (t !== txt) { txt = t; NUM.textContent = t; }
      if (max !== last) { last = max; MAX.textContent = '/ ' + max; }
      const c = inf ? 'inf' : f <= 0.25 ? 'low' : f <= 0.5 ? 'mid' : '';
      if (c !== cls) { if (cls) el.classList.remove(cls); if (c) el.classList.add(c); cls = c; }
    },
    setHeals(left, total) { if (!HE) return; let h = 'Q'; for (let i = 0; i < total; i++) h += `<b class="${i < left ? '' : 'no'}"></b>`; if (HE.innerHTML !== h) HE.innerHTML = h; },
    show(on) { el.classList.toggle('off', !on); },
    dim(on) { el.classList.toggle('dim', !!on); },
  };
}
