#!/usr/bin/env node
// Render scen z grafiki/library.json do PNG 2560x2560 (grafiki/render/), potem finalize.py -> JPG (grafiki/out/).
// Uzycie (z katalogu allegro/): node scripts/render.mjs [id ...] [--all] [--force] [--no-finalize] [-j 4]
// Bez zaleznosci: lokalny serwer HTTP + Chrome w trybie --headless --screenshot (jeden proces na grafike).
// Uwaga: tryb DevTools (captureScreenshot) zawieszal sie na tym Macu (CVDisplayLink), dlatego CLI.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GRAF = path.join(ROOT, 'grafiki');
const WORK = path.join(GRAF, 'work');
const RENDER = path.join(GRAF, 'render');
const OUT = path.join(GRAF, 'out');
const MANIFEST = path.join(OUT, 'manifest.json');
const SIZE = 2560;

try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}
const DEFAULT_BIN = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const BIN = process.env.CHROME_BIN || DEFAULT_BIN;
if (!fs.existsSync(BIN)) { console.error('Nie znaleziono Chrome:', BIN, '\nUstaw CHROME_BIN w .env.'); process.exit(1); }

const args = process.argv.slice(2);
const force = args.includes('--force');
const noFinalize = args.includes('--no-finalize');
const jIdx = args.indexOf('-j');
const JOBS = jIdx >= 0 ? Number(args[jIdx + 1]) : 4;
const lib = JSON.parse(fs.readFileSync(path.join(GRAF, 'library.json'), 'utf8'));
let ids = args.filter((a, i) => !a.startsWith('-') && args[i - 1] !== '-j');
if (!ids.length || args.includes('--all')) ids = Object.keys(lib).filter(k => !k.startsWith('_'));
for (const id of ids) if (!lib[id]) { console.error('Brak w library.json:', id); process.exit(1); }

function refs(job) {
  const out = new Set();
  JSON.stringify(job.scene, (k, v) => {
    if (k === 'img' && typeof v === 'string') out.add(v);
    if (k === 'imgs' && Array.isArray(v)) v.forEach(x => out.add(typeof x === 'string' ? x : x.img));
    if (k === 'cols' && Array.isArray(v) && Array.isArray(v[0])) v.flat().forEach(x => out.add(typeof x === 'string' ? x : x.img));
    return v;
  });
  return [...out].sort();
}
const tpl = fs.readFileSync(path.join(GRAF, 'templates', 'compose.html'));
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
function jobHash(id) {
  const h = crypto.createHash('sha256').update(tpl).update(JSON.stringify(lib[id]));
  for (const r of refs(lib[id])) {
    const p = path.join(WORK, r + '.png');
    const st = fs.existsSync(p) ? fs.statSync(p) : null;
    h.update(r + ':' + (st ? st.size + ':' + Math.round(st.mtimeMs) : 'missing'));
  }
  return h.digest('hex').slice(0, 16);
}
let missing = 0;
for (const id of ids) for (const r of refs(lib[id])) if (!fs.existsSync(path.join(WORK, r + '.png'))) { console.error(`ERR ${id}: brak kadru work/${r}.png (python3 scripts/crop.py build ${r})`); missing++; }
if (missing) process.exit(1);

const todo = ids.filter(id => force || manifest[id] !== jobHash(id) || !fs.existsSync(path.join(OUT, id + '.jpg')));
if (!todo.length) { console.log('Wszystko aktualne.'); process.exit(0); }
fs.mkdirSync(RENDER, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const p = path.normalize(path.join(GRAF, u));
  if (!p.startsWith(GRAF)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(d);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

function renderOne(id) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'allegro-render-'));
    const out = path.join(RENDER, id + '.png');
    try { fs.rmSync(out, { force: true }); } catch {}
    const url = `http://127.0.0.1:${port}/templates/compose.html?id=${encodeURIComponent(id)}`;
    const p = spawn(BIN, ['--headless', `--screenshot=${out}`, `--window-size=${SIZE},${SIZE}`, '--hide-scrollbars', '--force-color-profile=srgb',
      '--disable-lcd-text', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--virtual-time-budget=12000',
      '--run-all-compositor-stages-before-draw', `--user-data-dir=${prof}`, url], { stdio: ['ignore', 'ignore', 'ignore'] });
    const timer = setTimeout(() => p.kill('SIGKILL'), 90000);
    p.on('exit', () => {
      clearTimeout(timer);
      fs.rmSync(prof, { recursive: true, force: true });
      const ok = fs.existsSync(out) && fs.statSync(out).size > 10000;
      console.log(`${ok ? 'ok ' : 'ERR'} ${id}  (${Date.now() - t0} ms)`);
      resolve(ok ? id : null);
    });
  });
}

const queue = [...todo];
const rendered = [];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  while (queue.length) { const id = queue.shift(); const r = await renderOne(id); if (r) rendered.push(r); }
}));
server.close();
const failed = todo.length - rendered.length;

if (rendered.length && !noFinalize) {
  const r = spawnSync('python3', [path.join(ROOT, 'scripts', 'finalize.py'), ...rendered], { stdio: 'inherit' });
  if (r.status === 0) {
    for (const id of rendered) manifest[id] = jobHash(id);
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));
  }
}
console.log(`Gotowe: ${rendered.length}/${todo.length}` + (failed ? `, bledy: ${failed}` : ''));
process.exit(failed ? 1 : 0);
