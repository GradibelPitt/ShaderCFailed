// node apply.js <source folder>   Earthfall's mark is saved for good however the cutscene was opened (2026-12-22). Each replacement must match exactly once.
const fs = require('fs'), path = require('path'), root = process.argv[2];
const edits = [
  ['js/earthfall.js',
   "try { const SV = window.SCF_SAVE; if (SV && SV.get('scene') === 'earthfall') { SV.set('earthfall', true); SV.set('scene', 'hub'); } } catch (e) {}   // seen to the end (js/satellite.js toEarthfall)",
   "try { const SV = window.SCF_SAVE; if (SV) { const mark = (k, v) => (SV.keep ? SV.keep(k, v) : SV.set(k, v)); mark('earthfall', true); mark('kernelDown', false); if (SV.get('scene') === 'earthfall') SV.set('scene', 'hub'); } } catch (e) {}   // seen to the end: from here on the world is red and broken until THE KERNEL is beaten (js/save.js SCF_RUIN), however this page was opened, Admin > Scenes included (user 2026-12-22)"],
  ['js/save.js',
   "    SV.inSandbox = () => !!sb;\n",
   "    SV.inSandbox = () => !!sb;\n    SV.keep = (k, v) => { if (sb && sb.data) { sb.data[k] = v; keep(); } return SV.set(k, v); };   // a write that stays even when the scene runs in a sandbox (js/earthfall.js: its mark is for good, user 2026-12-22)\n"],
];
for (const [f, a, b] of edits) {
  const p = path.join(root, f); let s = fs.readFileSync(p, 'utf8'); const crlf = s.includes('\r\n');
  const A = crlf ? a.replace(/\n/g, '\r\n') : a, B = crlf ? b.replace(/\n/g, '\r\n') : b;
  const n = s.split(A).length - 1; if (n !== 1) { console.log('STOP', f, 'matches:', n); process.exit(1); }
  fs.writeFileSync(p, s.replace(A, () => B)); console.log('ok', f, crlf ? 'crlf' : 'lf');
}
