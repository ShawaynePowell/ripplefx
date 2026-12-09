// Tiny static dev server: public/ at /, design/ at /design/, tests/mock/ at /mock/.
// Usage: node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || 5180);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  // /design/ → design mockups, /mock/ → local Deriv stand-in (dev and tests only), everything else → public/
  // /sandbox/ mirrors the GitHub Pages sandbox site so its separate storage and sign-in can be tested
  const mount = [['/design/', 'design'], ['/mock/', 'tests/mock'], ['/sandbox/', 'public']].find(([p]) => path.startsWith(p));
  const base = mount ? join(root, mount[1]) : join(root, 'public');
  const rel = mount ? path.slice(mount[0].length - 1) : path;
  let file = normalize(join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}).listen(port, () => console.log(`RippleFX dev server on http://localhost:${port}`));
