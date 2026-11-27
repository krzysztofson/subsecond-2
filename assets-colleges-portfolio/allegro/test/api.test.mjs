import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { main } from '../allegro.mjs';
import { ApiError, createApi } from '../lib/api.mjs';
import { deviceFlow, formatUserCode } from '../lib/auth.mjs';
import { createContext } from '../lib/context.mjs';
import { redact, registerSecret } from '../lib/secrets.mjs';
import { capture, mockFetch, noSleep, ROOT, TEST_ENV, tmpProject, writeFakeTokens } from './helpers.mjs';

const SB = 'https://api.allegro.pl.allegrosandbox.pl';
const json = (j, status = 200, headers = {}) => ({ status, json: j, headers });

test('device flow: authorization_pending, slow_down, zapis tokenów 0600 w katalogu 0700', async () => {
  const dir = tmpProject('good');
  const ctx = createContext({ scriptDir: ROOT, dir, env: 'sandbox' });
  let polls = 0;
  const { fetchImpl, calls } = mockFetch([
    { method: 'POST', path: '/auth/oauth/device', reply: json({ device_code: 'dev-code-123456', user_code: 'abc123def', interval: 5, expires_in: 3600, verification_uri_complete: 'https://allegro.pl.allegrosandbox.pl/skojarz-aplikacje?code=abc123def' }) },
    {
      method: 'POST',
      path: '/auth/oauth/token',
      reply: () => {
        polls++;
        if (polls === 1) return json({ error: 'authorization_pending' }, 400);
        if (polls === 2) return json({ error: 'slow_down' }, 400);
        return json({ access_token: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4In0.sig-access', refresh_token: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ5In0.sig-refresh', expires_in: 43199, token_type: 'bearer' });
      },
    },
  ]);
  const waits = [];
  const out = [];
  const opened = [];
  const tokens = await deviceFlow({ ctx, fetchImpl, env: TEST_ENV, log: (s) => out.push(s), sleepImpl: async (ms) => waits.push(ms), openUrl: (u) => opened.push(u) });

  assert.equal(calls[0].url.origin, 'https://allegro.pl.allegrosandbox.pl', 'sandboxowy serwer autoryzacji');
  assert.equal(calls[0].headers.Authorization, `Basic ${Buffer.from('test-client-id:test-client-secret-value').toString('base64')}`);
  assert.equal(calls[0].body, 'client_id=test-client-id');
  assert.match(calls[1].body, /grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code&device_code=dev-code-123456/);
  assert.equal(calls[0].headers['User-Agent'], 'subsecond-oferty-test/1.0');
  assert.deepEqual(waits, [5000, 5000, 10000], 'slow_down wydłuża interwał o 5 s');
  assert.equal(opened[0], 'https://allegro.pl.allegrosandbox.pl/skojarz-aplikacje?code=abc123def');
  assert.match(out.join('\n'), /kod: abc 123 def/);
  assert.ok(tokens.expires_at > Date.now() + 11 * 3600e3);

  const secretsDir = path.join(dir, '.secrets');
  assert.equal(fs.statSync(secretsDir).mode & 0o777, 0o700);
  const file = path.join(secretsDir, 'tokens.sandbox.json');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).refresh_token, tokens.refresh_token);
  assert.doesNotMatch(out.join('\n'), /sig-access|sig-refresh|dev-code-123456|test-client-secret-value/);
});

test('device flow: access_denied przerywa logowanie', async () => {
  const ctx = createContext({ scriptDir: ROOT, dir: tmpProject('good') });
  const { fetchImpl } = mockFetch([
    { method: 'POST', path: '/auth/oauth/device', reply: json({ device_code: 'dev-code-999999', user_code: 'xyz', interval: 1, expires_in: 60 }) },
    { method: 'POST', path: '/auth/oauth/token', reply: json({ error: 'access_denied' }, 400) },
  ]);
  await assert.rejects(deviceFlow({ ctx, fetchImpl, env: TEST_ENV, log: () => {}, sleepImpl: noSleep }), /odmówiono dostępu/);
  assert.equal(formatUserCode('cbt3zdu4g'), 'cbt 3zd u4g');
});

test('klient API: nagłówki, odświeżenie wygasłego tokena (nowy refresh zapisany), 401, 429 z Retry-After', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir, 'sandbox', { expires_at: Date.now() - 1000 });
  const ctx = createContext({ scriptDir: ROOT, dir });
  let meCalls = 0;
  let refreshes = 0;
  const { fetchImpl, calls } = mockFetch([
    {
      method: 'POST',
      path: '/auth/oauth/token',
      reply: (c) => {
        refreshes++;
        assert.match(c.body, new RegExp(`grant_type=refresh_token&refresh_token=test-refresh-token-${refreshes}`));
        return json({ access_token: `test-access-token-${refreshes + 1}`, refresh_token: `test-refresh-token-${refreshes + 1}`, expires_in: 43199 });
      },
    },
    {
      method: 'GET',
      path: '/me',
      reply: (c) => {
        meCalls++;
        if (meCalls === 1) return json({ errors: [{ message: 'expired' }] }, 401);
        if (meCalls === 2) return json({ errors: [{ message: 'Too many' }] }, 429, { 'Retry-After': '7' });
        assert.equal(c.headers.Authorization, 'Bearer test-access-token-3');
        return json({ id: '42', login: 'subsecond_test' });
      },
    },
  ]);
  const waits = [];
  const api = createApi({ ctx, fetchImpl, env: TEST_ENV, sleepImpl: async (ms) => waits.push(ms) });
  const me = await api.get('/me');
  assert.equal(me.data.login, 'subsecond_test');
  assert.equal(refreshes, 2, 'odświeżenie przed zapytaniem (wygasły) i po 401');
  assert.deepEqual(waits, [7000]);
  const meCall = calls.find((c) => c.url.pathname === '/me');
  assert.equal(meCall.headers.Accept, 'application/vnd.allegro.public.v1+json');
  assert.equal(meCall.headers['User-Agent'], 'subsecond-oferty-test/1.0');
  const saved = JSON.parse(fs.readFileSync(path.join(dir, '.secrets', 'tokens.sandbox.json'), 'utf8'));
  assert.equal(saved.refresh_token, 'test-refresh-token-3', 'nowy refresh token zapisany od razu');
});

test('błędy API bez sekretów; redact()', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir);
  const ctx = createContext({ scriptDir: ROOT, dir });
  const { fetchImpl } = mockFetch([
    { method: 'GET', path: '/sale/offers', reply: json({ errors: [{ code: 'VALIDATION_ERROR', userMessage: 'Zły token test-access-token-1', path: 'external.id' }] }, 422) },
  ]);
  const api = createApi({ ctx, fetchImpl, env: TEST_ENV, sleepImpl: noSleep });
  const err = await api.get('/sale/offers', { query: { 'external.id': 'x' } }).catch((e) => e);
  assert.ok(err instanceof ApiError);
  assert.equal(err.status, 422);
  assert.match(err.message, /HTTP 422/);
  assert.match(err.message, /\[VALIDATION_ERROR\] Zły token \*\*\* \(external\.id\)/);

  registerSecret('super-tajny-sekret');
  assert.equal(redact('secret=super-tajny-sekret'), 'secret=***');
  assert.equal(redact('Authorization: Bearer abc.def-ghi'), 'Authorization: Bearer ***');
  assert.equal(redact('{"refresh_token":"xyz"}'), '{"refresh_token":"***"}');
  assert.equal(redact('token eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl'), 'token ***');
});

/** Prosty „serwer Allegro” w pamięci dla push. */
function allegroMock({ validationErrors = [], patchStatuses = [] } = {}) {
  const offers = new Map();
  let nextOffer = 7700001;
  let nextImage = 1;
  const pending = new Map();
  const routes = [
    {
      method: 'POST',
      path: '/sale/images',
      reply: (c) => {
        assert.match(c.headers['Content-Type'], /^image\/(jpeg|png)$/);
        assert.ok(Buffer.isBuffer(c.body));
        return json({ location: `https://a.allegroimg.com/original/test/${nextImage++}`, expiresAt: new Date(Date.now() + 86400e3).toISOString() }, 201);
      },
    },
    { method: 'GET', path: '/sale/offers', reply: (c) => json({ offers: [...offers.values()].filter((o) => o.external.id === c.url.searchParams.get('external.id')).map((o) => ({ id: o.id, external: o.external })) }) },
    {
      method: 'GET',
      path: /^\/sale\/categories\/\d+\/parameters$/,
      reply: json({ parameters: [{ id: '11', name: 'Rodzaj usługi', type: 'string', required: true, restrictions: { allowedNumberOfValues: 1 } }, { id: '12', name: 'Zakres', type: 'string', restrictions: { allowedNumberOfValues: 5 } }] }),
    },
    {
      method: 'POST',
      path: '/sale/product-offers',
      reply: (c) => {
        const body = JSON.parse(c.body);
        const id = String(nextOffer++);
        offers.set(id, { ...body, id, publication: { status: 'INACTIVE' } });
        pending.set(id, 1);
        return json({ id, publication: { status: 'INACTIVE' } }, 202, { Location: `${c.url.origin}/sale/product-offers/${id}/operations/op-${id}`, 'Retry-After': '1' });
      },
    },
    {
      method: 'GET',
      path: /^\/sale\/product-offers\/\d+\/operations\/.+$/,
      reply: (c) => {
        assert.equal(c.redirect, 'manual');
        const id = c.url.pathname.split('/')[3];
        if (pending.get(id) > 0) {
          pending.set(id, pending.get(id) - 1);
          return json({ operation: { status: 'IN_PROGRESS' } }, 202, { 'Retry-After': '1' });
        }
        return { status: 303, headers: { Location: `/sale/product-offers/${id}` } };
      },
    },
    {
      method: 'PATCH',
      path: /^\/sale\/product-offers\/\d+$/,
      reply: (c) => {
        const id = c.url.pathname.split('/').pop();
        const forced = patchStatuses.shift();
        if (forced) return json({ errors: [{ message: `forced ${forced}` }] }, forced);
        if (!offers.has(id)) return json({ errors: [{ message: 'Not found' }] }, 404);
        const body = JSON.parse(c.body);
        Object.assign(offers.get(id), body);
        return json({ id, ...offers.get(id) });
      },
    },
    {
      method: 'GET',
      path: /^\/sale\/product-offers\/\d+$/,
      reply: (c) => {
        const o = offers.get(c.url.pathname.split('/').pop());
        return o ? json({ ...o, validation: { errors: validationErrors, warnings: [] } }) : json({ errors: [{ message: 'Not found' }] }, 404);
      },
    },
  ];
  return { routes, offers };
}

const pushRun = async (dir, argv, fetchImpl, extra = {}) => {
  const io = capture();
  const code = await main([...argv, '--dir', dir], { ...io, env: { ...TEST_ENV }, fetchImpl, sleepImpl: noSleep, confirm: async () => true, ...extra });
  return { code, text: io.text() };
};

test('push: zdjęcia → POST 202 → operacja 202/303 → stan; potem PATCH różnic, 409, 404 w sandboksie', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir);
  const server = allegroMock();
  const { fetchImpl, calls } = mockFetch(server.routes);

  const first = await pushRun(dir, ['push', 'strona-wizytowka'], fetchImpl);
  assert.equal(first.code, 0, first.text);
  assert.match(first.text, /utworzono szkic 7700001/);
  assert.match(first.text, /walidacja Allegro: bez błędów/);
  const uploads = calls.filter((c) => c.url.pathname === '/sale/images');
  assert.equal(uploads.length, 3);
  assert.equal(uploads[0].url.origin, 'https://upload.allegro.pl.allegrosandbox.pl');
  assert.equal(uploads[2].url.searchParams.get('isAiCoCreated'), 'true', 'proces-1 ma ai:true');
  const post = JSON.parse(calls.find((c) => c.method === 'POST' && c.url.pathname === '/sale/product-offers').body);
  assert.deepEqual(post.images, ['https://a.allegroimg.com/original/test/1', 'https://a.allegroimg.com/original/test/2', 'https://a.allegroimg.com/original/test/3']);
  assert.deepEqual(post.parameters, [{ id: '11', values: ['projektowanie stron internetowych'] }, { id: '12', values: ['projekt graficzny', 'wdrożenie', 'optymalizacja'] }]);
  assert.equal(post.publication.status, 'INACTIVE');
  assert.equal(post.description.sections[1].items[0].url, 'https://a.allegroimg.com/original/test/2');
  assert.ok(!('productSet' in post));
  assert.equal(calls.filter((c) => /operations/.test(c.url.pathname)).length, 2, '202 w toku, potem 303');

  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'sandbox.json'), 'utf8'));
  assert.equal(state['strona-wizytowka'].offerId, '7700001');
  assert.equal(state['strona-wizytowka'].validationErrors, 0);
  assert.match(state['strona-wizytowka'].payloadHash, /^[0-9a-f]{64}$/);
  const images = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'images.sandbox.json'), 'utf8'));
  assert.equal(Object.keys(images).length, 3);
  assert.deepEqual(Object.values(images)[0].usedBy, ['strona-wizytowka']);

  // bez zmian → bez PATCH i bez ponownego uploadu
  calls.length = 0;
  const same = await pushRun(dir, ['push', 'strona-wizytowka'], fetchImpl);
  assert.equal(same.code, 0, same.text);
  assert.match(same.text, /bez zmian w treści/);
  assert.ok(!calls.some((c) => c.method === 'PATCH' || c.url.pathname === '/sale/images'));

  // zmiana ceny → PATCH tylko sellingMode; najpierw 409 (edycja w toku), potem OK
  const file = path.join(dir, 'oferty', '01-strona-wizytowka.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('price_net: 1500', 'price_net: 1600').replace('price_gross: "1845.00"', 'price_gross: 1968'));
  server.routes.find((r) => r.method === 'PATCH').reply = ((orig) => {
    let first409 = true;
    return (c) => {
      if (first409) {
        first409 = false;
        return json({ errors: [{ message: 'edycja w toku' }] }, 409);
      }
      return orig(c);
    };
  })(server.routes.find((r) => r.method === 'PATCH').reply);
  calls.length = 0;
  const price = await pushRun(dir, ['push', 'strona-wizytowka'], fetchImpl);
  assert.equal(price.code, 0, price.text);
  assert.match(price.text, /409 — poprzednia edycja oferty 7700001 jeszcze trwa/);
  const patches = calls.filter((c) => c.method === 'PATCH');
  assert.equal(patches.length, 2);
  assert.deepEqual(JSON.parse(patches[1].body), { sellingMode: { format: 'BUY_NOW', price: { amount: '1968.00', currency: 'PLN' } } });

  // zmiana opisu → PATCH z images i description razem
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Strona działa 24/7', 'Strona działa całą dobę'));
  calls.length = 0;
  const desc = await pushRun(dir, ['push', 'strona-wizytowka'], fetchImpl);
  assert.equal(desc.code, 0, desc.text);
  assert.deepEqual(Object.keys(JSON.parse(calls.find((c) => c.method === 'PATCH').body)).sort(), ['aiCoCreatedContent', 'description', 'images']);

  // sandbox wyczyszczony (404) → pytanie i odtworzenie oferty ze świeżymi zdjęciami
  server.offers.clear();
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('całą dobę', 'cały czas'));
  calls.length = 0;
  const asked = [];
  const recreated = await pushRun(dir, ['push', 'strona-wizytowka'], fetchImpl, { confirm: async (q) => (asked.push(q), true) });
  assert.equal(recreated.code, 0, recreated.text);
  assert.match(asked[0], /nie istnieje w sandboksie/);
  assert.match(recreated.text, /utworzono ponownie szkic 7700002/);
  assert.equal(calls.filter((c) => c.url.pathname === '/sale/images').length, 3);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'state', 'sandbox.json'), 'utf8'))['strona-wizytowka'].offerId, '7700002');

  // odmowa odtworzenia → błąd, stan bez zmian
  server.offers.clear();
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('cały czas', 'zawsze'));
  const refused = await pushRun(dir, ['push', 'strona-wizytowka'], fetchImpl, { confirm: async () => false });
  assert.equal(refused.code, 1);
  assert.match(refused.text, /nie istnieje w sandboksie — pominięto/);
});

test('push: istniejąca oferta po external.id, błędy walidacji szkicu, blokada i zgoda na produkcję, activate', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir, 'sandbox');
  writeFakeTokens(dir, 'production');
  const sandbox = allegroMock({ validationErrors: [{ code: 'X', userMessage: 'Brak parametru Stan', path: 'parameters' }] });
  sandbox.offers.set('5500001', { id: '5500001', external: { id: 'audyt-strony' } });
  const sb = mockFetch(sandbox.routes);

  const r1 = await pushRun(dir, ['push', 'audyt-strony'], sb.fetchImpl);
  assert.equal(r1.code, 0, r1.text);
  assert.match(r1.text, /znaleziono istniejącą ofertę 5500001 po external\.id/);
  assert.match(r1.text, /walidacja Allegro: 1 błędów \(szkic zapisany mimo to\)/);
  assert.match(r1.text, /\[X\] Brak parametru Stan \(parameters\)/);
  assert.ok(!sb.calls.some((c) => c.method === 'POST' && c.url.pathname === '/sale/product-offers'), 'PATCH zamiast nowego szkicu');

  const prod = allegroMock();
  const pf = mockFetch(prod.routes);
  const blocked = await pushRun(dir, ['push', 'audyt-strony', '--env', 'production'], pf.fetchImpl);
  assert.equal(blocked.code, 1);
  assert.match(blocked.text, /szkic w sandboksie ma 1 błędów walidacji/);
  assert.equal(pf.calls.length, 0, 'zablokowany push nie wysyła nic');

  // poprawiony szkic w sandboksie → produkcja dozwolona
  sandbox.routes.find((r) => r.method === 'GET' && String(r.path) === String(/^\/sale\/product-offers\/\d+$/)).reply = (c) =>
    json({ id: c.url.pathname.split('/').pop(), publication: { status: 'INACTIVE' }, validation: { errors: [] } });
  const fix = await pushRun(dir, ['push', 'audyt-strony'], sb.fetchImpl);
  assert.equal(fix.code, 0, fix.text);
  const ok = await pushRun(dir, ['push', 'audyt-strony', '--env', 'production'], pf.fetchImpl);
  assert.equal(ok.code, 0, ok.text);
  assert.ok(pf.calls.every((c) => c.url.hostname.endsWith('allegro.pl') && !c.url.hostname.includes('sandbox')), 'produkcja woła tylko hosty produkcyjne');
  assert.equal(pf.calls.find((c) => c.url.pathname === '/sale/images').url.origin, 'https://upload.allegro.pl');

  // zmiana pliku po teście w sandboksie → produkcja znów zablokowana (chyba że --force)
  const file = path.join(dir, 'oferty', '03-audyt-strony.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('w pierwszej kolejności', 'najpierw'));
  const changed = await pushRun(dir, ['push', 'audyt-strony', '--env', 'production'], pf.fetchImpl);
  assert.equal(changed.code, 1);
  assert.match(changed.text, /treść zmieniła się od ostatniego push do sandboksa/);
  const forced = await pushRun(dir, ['push', 'audyt-strony', '--env', 'production', '--force'], pf.fetchImpl);
  assert.equal(forced.code, 0, forced.text);

  // activate w sandboksie: PATCH publication.status = ACTIVE
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('najpierw', 'w pierwszej kolejności'));
  await pushRun(dir, ['push', 'audyt-strony'], sb.fetchImpl);
  sandbox.routes.find((r) => r.method === 'GET' && String(r.path) === String(/^\/sale\/product-offers\/\d+$/)).reply = (c) =>
    json({ id: c.url.pathname.split('/').pop(), publication: { status: 'ACTIVE' }, validation: { errors: [] } });
  sb.calls.length = 0;
  const act = await pushRun(dir, ['activate', 'audyt-strony'], sb.fetchImpl);
  assert.equal(act.code, 0, act.text);
  assert.deepEqual(JSON.parse(sb.calls.find((c) => c.method === 'PATCH').body), { publication: { status: 'ACTIVE' } });
  assert.match(act.text, /audyt-strony \(5500001\): ACTIVE/);

  // end na produkcji pyta o potwierdzenie
  const declined = await pushRun(dir, ['end', 'audyt-strony', '--env', 'production'], pf.fetchImpl, { confirm: async () => false });
  assert.equal(declined.code, 1);
  assert.match(declined.text, /przerwano/);
});

test('status: lokalne zmiany i stan z Allegro', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir);
  const server = allegroMock();
  const { fetchImpl } = mockFetch(server.routes);
  await pushRun(dir, ['push', 'audyt-strony'], fetchImpl);
  server.routes.unshift({ method: 'GET', path: '/sale/offers', reply: (c) => json({ offers: c.url.searchParams.getAll('offer.id').map((id) => ({ id, publication: { status: 'INACTIVE' } })) }) });
  const r = await pushRun(dir, ['status'], fetchImpl);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /audyt-strony .*oferta 7700001: INACTIVE .*aktualna/);
  assert.match(r.text, /strona-wizytowka .*nie wysłano/);
});

test('polecenia odczytu: whoami, categories, params, settings', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir);
  const { fetchImpl, calls } = mockFetch([
    { method: 'GET', path: '/me', reply: json({ id: '42', login: 'subsecond_test', baseMarketplace: { id: 'allegro-pl' } }) },
    { method: 'GET', path: '/sale/categories/258980', reply: json({ id: '258980', name: 'Usługi IT', leaf: false, options: { advertisement: false } }) },
    { method: 'GET', path: '/sale/categories/300001', reply: json({ id: '300001', name: 'Strony www', leaf: true, options: {} }) },
    {
      method: 'GET',
      path: '/sale/categories',
      reply: (c) => {
        const parent = c.url.searchParams.get('parent.id');
        if (parent === '258980') return json({ categories: [{ id: '300001', name: 'Strony www', leaf: true, options: { advertisement: false } }, { id: '300002', name: 'Grafika', leaf: false, options: {} }] });
        if (parent === '300002') return json({ categories: [{ id: '300003', name: 'Logo', leaf: true, options: { advertisement: true } }] });
        return json({ categories: [{ id: '1', name: 'Główna', leaf: false, options: {} }] });
      },
    },
    {
      method: 'GET',
      path: '/sale/categories/300001/parameters',
      reply: json({ parameters: [{ id: '11', name: 'Rodzaj usługi', type: 'dictionary', required: true, dictionary: [{ id: '11_1', value: 'Projekt' }, { id: '11_2', value: 'Wdrożenie' }] }, { id: '12', name: 'Liczba podstron', type: 'integer', restrictions: { min: 1, max: 99 } }] }),
    },
    { method: 'GET', path: '/sale/shipping-rates', reply: json({ shippingRates: [{ id: 's1', name: 'Usługi – bez wysyłki' }] }) },
    { method: 'GET', path: '/after-sales-service-conditions/return-policies', reply: json({ returnPolicies: [{ id: 'r1', name: 'Usługi cyfrowe' }] }) },
    { method: 'GET', path: '/after-sales-service-conditions/implied-warranties', reply: json({ impliedWarranties: [{ id: 'i1', name: 'Inna' }] }) },
    { method: 'GET', path: '/after-sales-service-conditions/warranties', reply: json({ warranties: [] }) },
    { method: 'GET', path: '/sale/tax-settings', reply: json({ subjects: [{ value: 'SERVICES', label: 'Usługi' }], rates: [{ countryCode: 'PL', values: [{ value: '23.00' }, { value: 'zw', exemptionRequired: true }] }] }) },
  ]);
  const who = await pushRun(dir, ['whoami'], fetchImpl);
  assert.match(who.text, /sandbox: subsecond_test \(id 42\), rynek allegro-pl/);

  const cats = await pushRun(dir, ['categories', '258980'], fetchImpl);
  assert.equal(cats.code, 0, cats.text);
  assert.match(cats.text, /258980 {2}Usługi IT {2}rodzic/);
  assert.match(cats.text, /\n {2}300001 {2}Strony www {2}liść/);
  assert.match(cats.text, /\n {4}300003 {2}Logo {2}liść · TYLKO OGŁOSZENIA/);
  calls.length = 0;
  await pushRun(dir, ['categories'], fetchImpl);
  assert.equal(calls.length, 1, 'bez rodzica tylko kategorie główne');

  const params = await pushRun(dir, ['params', '300001'], fetchImpl);
  assert.equal(params.code, 0, params.text);
  assert.match(params.text, /\* 11 {2}Rodzaj usługi {2}\(dictionary\)\n {6}Projekt \| Wdrożenie/);
  assert.match(params.text, /params:\n {2}Rodzaj usługi: Projekt/);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'state', 'params.sandbox.json'), 'utf8'))['300001'].parameters.length === 2, 'cache parametrów dla build');

  const settings = await pushRun(dir, ['settings', '--category', '300001'], fetchImpl);
  assert.equal(settings.code, 0, settings.text);
  assert.match(settings.text, /Usługi – bez wysyłki {2}s1 ✓ \(w _defaults\.md\)/);
  assert.match(settings.text, /✗ „Usługi – rękojmia” z _defaults\.md nie istnieje/);
  assert.match(settings.text, /stawki PL: 23\.00, zw \[wymaga zwolnienia\]/);
});

test('push odmawia przy błędach check (także w sandboksie) bez --force', async () => {
  const dir = tmpProject('broken');
  writeFakeTokens(dir);
  const { fetchImpl, calls } = mockFetch([]);
  const r = await pushRun(dir, ['push', '--all'], fetchImpl);
  assert.equal(r.code, 1);
  assert.match(r.text, /odmowa: check ma 5 błędów/);
  assert.equal(calls.length, 0);
});

test('--skip-sandbox: produkcja bez szkicu w sandboksie, ale błędy check nadal blokują', async () => {
  const dir = tmpProject('good');
  writeFakeTokens(dir, 'production');
  const prod = allegroMock();
  const { fetchImpl, calls } = mockFetch(prod.routes);
  const ok = await pushRun(dir, ['push', 'audyt-strony', '--env', 'production', '--skip-sandbox'], fetchImpl);
  assert.equal(ok.code, 0, ok.text);
  assert.match(ok.text, /bez testu w sandboksie \(--skip-sandbox\)/);
  assert.match(ok.text, /utworzono szkic 7700001/);
  assert.equal(JSON.parse(calls.find((c) => c.method === 'POST' && c.url.pathname === '/sale/product-offers').body).publication.status, 'INACTIVE');

  const broken = tmpProject('broken');
  writeFakeTokens(broken, 'production');
  const b = mockFetch([]);
  const refused = await pushRun(broken, ['push', '--all', '--env', 'production', '--skip-sandbox'], b.fetchImpl);
  assert.equal(refused.code, 1);
  assert.match(refused.text, /odmowa: check ma 5 błędów/);
  assert.equal(b.calls.length, 0);
});
