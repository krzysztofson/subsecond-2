import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { main } from '../allegro.mjs';
import { capture, ROOT, TEST_ENV, tmpProject } from './helpers.mjs';

const failingFetch = async (url) => {
  throw new Error(`dry-run/offline nie może wołać sieci: ${url}`);
};
const run = async (argv, extra = {}) => {
  const io = capture();
  const code = await main(argv, { ...io, env: { ...TEST_ENV }, fetchImpl: failingFetch, ...extra });
  return { code, text: io.text(), io };
};

test('node allegro.mjs --help (osobny proces)', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'allegro.mjs'), '--help'], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Użycie: node allegro\.mjs <polecenie>/);
  for (const cmd of ['auth', 'whoami', 'categories', 'params', 'settings', 'check', 'build', 'push', 'status', 'activate', 'end']) {
    assert.match(r.stdout, new RegExp(`\\n  ${cmd}\\b`), cmd);
  }
});

test('nieznane polecenie, nieznana flaga i złe --env → kod 2', async () => {
  assert.equal((await run(['bzdura'])).code, 2);
  assert.equal((await run(['check', '--nieznana'])).code, 2);
  assert.equal((await run(['check', '--env', 'staging'])).code, 2);
});

test('check: fixtures/good → 0, fixtures/broken → 1', async () => {
  const good = await run(['check', '--all', '--dir', tmpProject('good')]);
  assert.equal(good.code, 0, good.text);
  assert.match(good.text, /3 oferty · 0 błędów · 0 ostrzeżeń/);
  const one = await run(['check', 'audyt-strony', '--dir', tmpProject('good')]);
  assert.match(one.text, /1 oferta/);
  const broken = await run(['check', '--dir', tmpProject('broken')]);
  assert.equal(broken.code, 1);
  assert.match(broken.text, /title: 93 znaków — dozwolone 12–75/);
  assert.match(broken.text, /oferty\/01-zepsuta-oferta\.md:17 opis: numer telefonu „600 700 800”/);
  assert.match(broken.text, /obraz „portfolio-1” z opisu nie jest w galerii/);
  assert.match(broken.text, /układ sekcji „text\+image” nie zgadza się z zawartością „image\+text”/);
  const missing = await run(['check', 'nie-ma-takiej', '--dir', tmpProject('good')]);
  assert.equal(missing.code, 1);
  assert.match(missing.text, /nie ma oferty „nie-ma-takiej”/);
});

test('build: payloady build/<env>/ i podgląd build/preview/', async () => {
  const dir = tmpProject('good');
  const r = await run(['build', '--all', '--dir', dir]);
  assert.equal(r.code, 0, r.text);
  for (const slug of ['strona-wizytowka', 'prowadzenie-social-media', 'audyt-strony']) {
    const payload = JSON.parse(fs.readFileSync(path.join(dir, 'build', 'sandbox', `${slug}.json`), 'utf8'));
    assert.equal(payload.external.id, slug);
    assert.equal(payload.publication.status, 'INACTIVE');
    const html = fs.readFileSync(path.join(dir, 'build', 'preview', `${slug}.html`), 'utf8');
    assert.match(html, /<title>.+ · podgląd<\/title>/);
    assert.match(html, /class="strip"/, 'pasek galerii');
    assert.match(html, /\.\.\/\.\.\/grafiki\/out\//, 'względne ścieżki do grafik');
  }
  const html = fs.readFileSync(path.join(dir, 'build', 'preview', 'strona-wizytowka.html'), 'utf8');
  assert.match(html, /1 845,00 zł/);
  assert.match(html, /d-section cols-2/, 'sekcje dwukolumnowe');
  assert.match(fs.readFileSync(path.join(dir, 'build', 'preview', 'prowadzenie-social-media.html'), 'utf8'), /\/ mies\./);
  assert.ok(fs.existsSync(path.join(dir, 'build', 'preview', 'index.html')));

  const prod = await run(['build', 'audyt-strony', '--env', 'production', '--dir', dir]);
  assert.equal(prod.code, 0);
  assert.ok(fs.existsSync(path.join(dir, 'build', 'production', 'audyt-strony.json')));
});

test('build na zepsutej ofercie zapisuje pliki, ale kończy się kodem 1', async () => {
  const dir = tmpProject('broken');
  const r = await run(['build', '--dir', dir]);
  assert.equal(r.code, 1);
  assert.match(fs.readFileSync(path.join(dir, 'build', 'preview', 'zepsuta-oferta.html'), 'utf8'), /check: 5 błędów/);
});

test('push --dry-run wypisuje planowane zapytania i nie dotyka sieci', async () => {
  const dir = tmpProject('good');
  const r = await run(['push', '--all', '--dry-run', '--dir', dir]);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /POST https:\/\/upload\.allegro\.pl\.allegrosandbox\.pl\/sale\/images\?isAiCoCreated=true ← grafiki\/out\/proces-1\.jpg/);
  assert.match(r.text, /GET https:\/\/api\.allegro\.pl\.allegrosandbox\.pl\/sale\/offers\?external\.id=strona-wizytowka/);
  assert.match(r.text, /POST https:\/\/api\.allegro\.pl\.allegrosandbox\.pl\/sale\/product-offers — nowy szkic INACTIVE/);
  assert.match(r.text, /dry-run — nic nie wysłano/);
  assert.ok(!fs.existsSync(path.join(dir, 'state', 'sandbox.json')), 'dry-run nie zapisuje stanu');

  const noSel = await run(['push', '--dir', dir]);
  assert.equal(noSel.code, 1);
  assert.match(noSel.text, /podaj slugi ofert albo --all/);

  const prod = await run(['push', 'audyt-strony', '--dry-run', '--env', 'production', '--dir', dir]);
  assert.equal(prod.code, 1);
  assert.match(prod.text, /odmowa: brak bezbłędnego szkicu w sandboksie/);
});

test('push bez tokenów i activate na produkcji bez --yes', async () => {
  const dir = tmpProject('good');
  const push = await run(['push', 'audyt-strony', '--dir', dir]);
  assert.equal(push.code, 1);
  assert.match(push.text, /brak tokenów dla sandbox — uruchom: node allegro\.mjs auth --env sandbox/);
  const act = await run(['activate', 'audyt-strony', '--env', 'production', '--dir', dir]);
  assert.equal(act.code, 1);
  assert.match(act.text, /aktywacja na produkcji wymaga --yes/);
});

test('auth bez danych aplikacji podpowiada nazwy kluczy z .env', async () => {
  const dir = tmpProject('good');
  const io = capture();
  const code = await main(['auth', '--dir', dir], { ...io, env: { 'ALLEGRO-API-CLIENT-ID': 'x', 'ALLEGRO-API-CLIENT-SECRET': 'tajne-wartosc-123' }, fetchImpl: failingFetch });
  assert.equal(code, 1);
  assert.match(io.text(), /brak ALLEGRO_SANDBOX_CLIENT_ID/);
  assert.match(io.text(), /ALLEGRO-API-CLIENT-ID, ALLEGRO-API-CLIENT-SECRET/);
  assert.doesNotMatch(io.text(), /tajne-wartosc-123/);
});

test('status lokalny bez tokenów', async () => {
  const r = await run(['status', '--local', '--dir', tmpProject('good')]);
  assert.equal(r.code, 0);
  assert.match(r.text, /strona-wizytowka .*nie wysłano/);
});
