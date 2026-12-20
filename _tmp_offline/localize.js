// Point every page at the local copies in vendor/ and css/fonts/ instead of cdn.jsdelivr.net / fonts.googleapis.com.
// Usage: node localize.js <source dir> [--dry]
const fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]); const dry = process.argv.includes('--dry');
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name);
  if (e.isDirectory()) { if (!['vendor', 'audio', 'video', 'img', 'models'].includes(e.name)) walk(p); }
  else if (/\.(html|js)$/.test(e.name)) files.push(p); } })(root);
const changed = [];
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8'); const o = s;
  if (!/cdn\.jsdelivr\.net\/npm\/three|fonts\.googleapis|fonts\.gstatic/.test(s)) continue;
  const dir = path.dirname(f);
  // from an html page, URLs resolve against the page; from a module, against the module file: both are relative to the file's own folder here
  let up = path.relative(dir, root).split(path.sep).join('/'); up = up ? up + '/' : './';
  s = s.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.160\.0\//g, up + 'vendor/three/');
  s = s.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three-mesh-bvh@0\.7(\.8)?\/build\/index\.module\.js/g, up + 'vendor/three-mesh-bvh/index.module.js');
  s = s.replace(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com"><link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\r?\n?/g, '');
  s = s.replace(/href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*"/g, 'href="' + up + 'css/fonts/fonts.css"');
  // bossplane_hub.js: fetched the VT323 css from Google by hand; now the local stylesheet
  s = s.replace("fetch('https://fonts.googleapis.com/css2?family=VT323&display=swap').then((r) => r.ok ? r.text() : Promise.reject()).then((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); })",
    "new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('" + up + "css/fonts/fonts.css', import.meta.url).href; l.onload = ok; l.onerror = no; document.head.appendChild(l); })");
  if (s !== o) { changed.push(path.relative(root, f)); if (!dry) fs.writeFileSync(f, s); }
  const left = s.match(/https:\/\/(cdn\.jsdelivr|fonts\.g)[^'"\s)]*/g); if (left) console.log('LEFT', path.relative(root, f), [...new Set(left)].join(' '));
}
console.log(changed.length + ' files' + (dry ? ' (dry)' : '') + ':\n' + changed.join('\n'));
