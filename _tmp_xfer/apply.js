// node apply.js <sourceDir> <edits.json> [--dry]
const fs = require('fs'), path = require('path');
const [dir, ef, dry] = process.argv.slice(2); const E = JSON.parse(fs.readFileSync(ef, 'utf8')); let bad = 0;
for (const [f, pairs] of Object.entries(E)) {
  const p = path.join(dir, f); let s = fs.readFileSync(p, 'utf8'); const crlf = s.includes('\r\n'); if (crlf) s = s.replace(/\r\n/g, '\n');
  for (const [o, n] of pairs) { const c = s.split(o).length - 1; if (c !== 1) { console.log('ANCHOR', c, f, JSON.stringify(o.slice(0, 100))); bad++; continue; } s = s.replace(o, () => n); }
  if (!dry && !bad) { fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s); console.log('wrote', f, crlf ? '(crlf)' : ''); }
}
console.log(bad ? 'FAILED ' + bad : 'ok');
