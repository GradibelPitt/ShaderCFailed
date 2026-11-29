const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
// the game itself (every page and its js / css / img / audio) lives in source/; URLs stay the same as before (/playroom.html, /js/...)
const ROOT = path.join(__dirname, 'source');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.glsl': 'text/plain',
  '.vert': 'text/plain',
  '.frag': 'text/plain'
};

http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('404 Not Found: ' + urlPath);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache, no-store, must-revalidate' });   // always the files as they are now: no old copies after an update
  fs.createReadStream(filePath).pipe(res);
}).on('error', (e) => {
  // another program already has the port (start_game.bat stops an earlier game server first, so this is something else)
  if (e.code === 'EADDRINUSE') { console.log(`Port ${PORT} is already in use by another program. Close it and start the game again.`); process.exit(1); }
  throw e;
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Server running at http://127.0.0.1:${PORT}`);
});