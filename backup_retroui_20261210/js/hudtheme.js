// One look for the on-screen bits of every level, taken from the final boss fight (js/finalboss.js #fbSlots, js/hpbar.js):
// Segoe UI, warm off-white #e8dcd8 with a soft black shadow, thin 1px frames on a dark see-through ground, square corners,
// names in spaced capitals (Times New Roman), keys in small framed boxes.
// js/equip.js loads this file on every page that carries things (the same way it loads js/grapple.js), so the html pages need no edits.
// It restyles the bits the pages build themselves: the dot in the middle (#dot), the E over things (#ep), the line at the top (#cap, css/game.css)
// and the help line (#helpk). Left alone on purpose: the objective box (js/objective.js), the achievement popup and the level-select balloon
// (old-desktop looks the user asked for), the falling questions (#q), STOP MOVING FORWARD (#stopfwd) and the G book.
// window.SCF_HUD.key('E') gives the markup of one framed key, for any new prompt.
'use strict';
(function () {
  if (window.SCF_HUD) return;
  const CSS = "html body #dot{width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,235,230,.6);box-shadow:0 0 3px rgba(0,0,0,.8)}"
    + "html body #ep{font:600 15px/1 'Segoe UI',system-ui,sans-serif}"
    + "html body #ep b,.scf-key{display:inline-block;min-width:16px;padding:6px 8px;text-align:center;border:1px solid rgba(255,230,220,.6);border-radius:0;background:rgba(10,8,10,.55);color:#fff;"
    + "box-shadow:0 0 12px rgba(255,235,230,.18);text-shadow:0 0 4px #000;font:600 15px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:0;animation:scfKey 1.4s ease-in-out infinite}"
    + "html body #ep b{display:block}"
    + "@keyframes scfKey{50%{border-color:rgba(255,240,235,.95);box-shadow:0 0 16px rgba(255,235,230,.35)}}"
    + "html body #cap{font-family:'Segoe UI',system-ui,sans-serif;font-size:clamp(14px,1.25vw,19px);font-weight:400;line-height:1.3;letter-spacing:.12em;color:#e8dcd8;"
    + "text-shadow:0 0 6px rgba(0,0,0,.9),0 1px 2px #000;-webkit-font-smoothing:auto;text-rendering:auto;top:max(22px,env(safe-area-inset-top))}"
    + "html body #helpk{font-family:'Segoe UI',system-ui,sans-serif;font-size:clamp(13px,1.1vw,16px);line-height:1.4;letter-spacing:.12em;color:#e8dcd8;text-shadow:0 0 6px rgba(0,0,0,.9);-webkit-font-smoothing:auto}"
    + "html body #helpk kbd{display:inline-block;min-width:12px;padding:3px 6px;margin:0 .25em;text-align:center;border:1px solid rgba(255,230,220,.55);border-radius:0;background:rgba(10,8,10,.5);color:#fff;font:600 12px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:0}";
  function put() { if (document.getElementById('scfHudTheme') || !document.head) return; const s = document.createElement('style'); s.id = 'scfHudTheme'; s.textContent = CSS; document.head.appendChild(s); }
  window.SCF_HUD = { key: (k) => '<b class="scf-key">' + String(k).replace(/[&<>]/g, '') + '</b>' };
  if (document.head) put(); else addEventListener('DOMContentLoaded', put);
})();
