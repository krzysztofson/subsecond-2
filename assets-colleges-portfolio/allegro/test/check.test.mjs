import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { checkOnline, findForbidden, runChecks } from '../lib/check.mjs';
import { createContext } from '../lib/context.mjs';
import { sniffImage } from '../lib/images.mjs';
import { createOcr } from '../lib/ocr.mjs';
import { loadProject } from '../lib/offers.mjs';
import { fakeJpeg, fakePng, FIXTURES, ROOT, tmpProject } from './helpers.mjs';

const project = (dir) => loadProject(createContext({ scriptDir: ROOT, dir }));
const codes = (issues) => issues.filter((i) => i.level === 'error').map((i) => i.code);

async function checkDir(dir, opts) {
  const p = project(dir);
  const r = await runChecks(p, p.offers, opts);
  return { p, r, issuesOf: (slug) => r.byOffer.get(p.offers.find((o) => o.slug === slug)) };
}

/** Projekt tymczasowy na bazie fixtures/good z podmienioną ofertą. */
function withOffer(md, { files = {}, library } = {}) {
  const dir = tmpProject('good');
  for (const f of fs.readdirSync(path.join(dir, 'oferty'))) if (!f.startsWith('_')) fs.rmSync(path.join(dir, 'oferty', f));
  fs.writeFileSync(path.join(dir, 'oferty', '01-test-oferta.md'), md);
  for (const [name, buf] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'grafiki', 'out', name), buf);
  if (library) {
    const lib = JSON.parse(fs.readFileSync(path.join(dir, 'grafiki', 'library.json'), 'utf8'));
    fs.writeFileSync(path.join(dir, 'grafiki', 'library.json'), JSON.stringify({ ...lib, ...library }));
  }
  return dir;
}

const offer = ({ title = 'Strona internetowa wizytówka dla firmy', gallery = ['thumb-strona'], body = '<!-- section: text -->\nOpis usługi.', extra = '' } = {}) => `---
slug: test-oferta
title: ${title}
category: 258980
billing: one-off
price_net: 100
vat: 23
price_gross: 123
gallery:
${gallery.map((g) => `  - ${g}`).join('\n')}
${extra}
---
${body}
`;

test('fixtures/good przechodzą bez błędów i ostrzeżeń', async () => {
  const { r } = await checkDir(path.join(FIXTURES, 'good'));
  assert.equal(r.errors, 0, JSON.stringify([...r.byOffer.values()].flat()));
  assert.equal(r.warnings, 0);
});

test('fixtures/broken: za długi tytuł, telefon, obraz spoza galerii, zły układ', async () => {
  const { r, issuesOf } = await checkDir(path.join(FIXTURES, 'broken'));
  const issues = issuesOf('zepsuta-oferta');
  const c = codes(issues);
  for (const code of ['title', 'phone', 'contact', 'description-image', 'description']) assert.ok(c.includes(code), `brak ${code}: ${c}`);
  assert.ok(issues.find((i) => i.code === 'phone').line > 0, 'błąd z numerem linii');
  assert.ok(r.errors >= 4);
});

test('wykrywanie zakazanych treści', () => {
  const hit = (s) => findForbidden(s, { includeBrand: true }).map((h) => h.code);
  assert.deepEqual(hit('Zapraszam na https://x.io'), ['url']);
  assert.deepEqual(hit('www.firma'), ['url']);
  assert.deepEqual(hit('Moja strona: subsecond.app'), ['url', 'brand']);
  assert.deepEqual(hit('Strona sklep-ąę.pl'), ['url']);
  assert.ok(hit('napisz: jan.kowalski@firma.pl').includes('email'));
  for (const phone of ['600 700 800', '+48 600-700-800', '600700800', '(22) 123 45 67', '22 123-45-67', '0048 600 700 800']) {
    assert.ok(hit(`tel. ${phone}`).includes('phone'), phone);
  }
  assert.deepEqual(hit('Instagram @subsecond_studio'), ['handle', 'brand']);
  for (const w of ['WhatsApp', 'Messenger', 'Zadzwoń', 'zadzwonić', 'poza Allegro', 'przelewem', 'BLIK']) assert.deepEqual(hit(`kontakt: ${w}`), ['contact'], w);
  for (const p of ['[Nazwa firmy]', 'XXX', 'TODO', 'Lorem ipsum', '{{cena}}', 'Cena???']) assert.deepEqual(hit(p), ['placeholder'], p);
  // bez fałszywych alarmów
  for (const ok of ['Cena 1 500 zł', 'Dostępność 24/7', 'Kod pocztowy 30-001', 'NIP 123-456-78-90', 'Rozmiar XXL', 'C# i .NET', 'Allegro Smart']) {
    assert.deepEqual(hit(ok), [], ok);
  }
});

test('tytuły, ceny, pola i słowo subsecond', async () => {
  const dir = withOffer(
    offer({
      title: 'Za krótki',
      extra: 'title_alt:\n  - Dwa słowa\n  - "Tytuł z emoji 🚀 dla sprawdzenia reguły"\nstock: 0\nhandling_time: P6D\nnieznany: x',
      body: '<!-- section: text -->\nStudio subsecond zaprasza.',
    }).replace('price_gross: 123', 'price_gross: 124'),
  );
  const { issuesOf } = await checkDir(dir);
  const issues = issuesOf('test-oferta');
  const msgs = issues.map((i) => `${i.level}:${i.code}:${i.message}`).join('\n');
  assert.match(msgs, /error:title:title: 9 znaków/);
  assert.match(msgs, /error:title:title_alt\[1\]: co najmniej 3 słowa/);
  assert.match(msgs, /error:emoji:title_alt\[2\]/);
  assert.match(msgs, /error:price:price_gross 124\.00 ≠ round2\(100\.00 × 1\.23\) = 123\.00/);
  assert.match(msgs, /error:enum:„handling_time”: niedozwolona wartość „P6D”/);
  assert.match(msgs, /warning:stock/);
  assert.match(msgs, /warning:unknown-key:nieznany klucz „nieznany”/);
  assert.match(msgs, /warning:brand:opis: słowo „subsecond”/);
});

test('galeria: plik, format, wymiary, thumbSafe, library.json, limit 16', async () => {
  const dir = withOffer(offer({ gallery: ['portfolio-1', 'maly', 'udawany', 'za-duzy', 'brak-pliku', 'bez-wpisu', 'png-ok', 'portfolio-1'] }), {
    files: {
      'maly.jpg': fakeJpeg(400, 300),
      'udawany.jpg': Buffer.from('to nie jest obraz'),
      'za-duzy.jpg': fakeJpeg(3000, 2000),
      'bez-wpisu.jpg': fakeJpeg(800, 800),
      'png-ok.png': fakePng(1200, 900),
    },
    library: Object.fromEntries(
      [['maly', 'jpg'], ['udawany', 'jpg'], ['za-duzy', 'jpg'], ['brak-pliku', 'jpg'], ['png-ok', 'png']].map(([id, ext]) => [
        id,
        { file: `out/${id}.${ext}`, alt: id, thumbSafe: false, ai: false, kind: 'portfolio' },
      ]),
    ),
  });
  const { issuesOf } = await checkDir(dir);
  const msgs = issuesOf('test-oferta').filter((i) => i.level === 'error').map((i) => i.message).join('\n');
  assert.match(msgs, /powtórzone ID portfolio-1/);
  assert.match(msgs, /maly\.jpg: 400×300 — dłuższy bok musi mieć ≥500/);
  assert.match(msgs, /udawany\.jpg: to nie jest JPEG ani PNG/);
  assert.match(msgs, /za-duzy\.jpg: 3000×2000 — boki maks\. 2560/);
  assert.match(msgs, /brak pliku grafiki\/out\/brak-pliku\.jpg/);
  assert.match(msgs, /„bez-wpisu” nie ma wpisu w grafiki\/library\.json/);
  assert.match(msgs, /miniatura „portfolio-1” nie ma thumbSafe:true/);
  assert.doesNotMatch(msgs, /png-ok/);

  const many = withOffer(offer({ gallery: Array.from({ length: 17 }, (_, i) => `g${i}`) }));
  const r2 = await checkDir(many);
  assert.match(r2.issuesOf('test-oferta').map((i) => i.message).join('\n'), /galeria: 17 zdjęć — dozwolone 1–16/);
});

test('sniffImage czyta wymiary z nagłówka JPEG i PNG', () => {
  assert.deepEqual(sniffImage(fakeJpeg(2560, 1600)), { format: 'jpeg', mime: 'image/jpeg', width: 2560, height: 1600 });
  assert.deepEqual(sniffImage(fakePng(1080, 1080)), { format: 'png', mime: 'image/png', width: 1080, height: 1080 });
  assert.equal(sniffImage(Buffer.from('GIF89a')).format, null);
  const real = sniffImage(fs.readFileSync(path.join(FIXTURES, 'good', 'grafiki', 'out', 'portfolio-1.jpg')));
  assert.deepEqual([real.width, real.height], [2560, 1600]);
});

test('duplikaty: ta sama miniatura to błąd, podobne tytuły i opisy to ostrzeżenia', async () => {
  const dir = tmpProject('good');
  const body = '<!-- section: text -->\nProjektuję szybkie strony internetowe dla małych firm z całej Polski, od projektu po wdrożenie i opiekę.';
  const md = (slug, title) => offer({ title, body }).replace('slug: test-oferta', `slug: ${slug}`);
  fs.writeFileSync(path.join(dir, 'oferty', '10-a.md'), md('kopia-a', 'Strona internetowa wizytówka dla firmy z Krakowa'));
  fs.writeFileSync(path.join(dir, 'oferty', '11-b.md'), md('kopia-b', 'Strona internetowa wizytówka dla firmy z Poznania'));
  const { issuesOf } = await checkDir(dir);
  const a = issuesOf('kopia-a');
  assert.ok(a.some((i) => i.level === 'error' && i.code === 'duplicate-thumb' && /11-b\.md/.test(i.message)));
  assert.ok(a.some((i) => i.level === 'warning' && i.code === 'similar-title'));
  assert.ok(a.some((i) => i.level === 'warning' && i.code === 'similar-description'));
  // oferta 01 z fixtures ma tę samą miniaturę thumb-strona
  assert.ok(issuesOf('strona-wizytowka').some((i) => i.code === 'duplicate-thumb'));
});

test('limit 40 000 bajtów opisu', async () => {
  const para = 'Bardzo długi akapit opisu usługi, który powtarza się wiele razy, żeby przekroczyć limit. ';
  const body = Array.from({ length: 60 }, (_, i) => `<!-- section: text -->\n${para.repeat(8)} ${i}`).join('\n');
  const { issuesOf } = await checkDir(withOffer(offer({ body })));
  assert.ok(issuesOf('test-oferta').some((i) => i.code === 'description-size' && i.level === 'error'));
});

test('billing monthly bez wzmianki o miesiącu → ostrzeżenie', async () => {
  const dir = withOffer(offer({ title: 'Opieka techniczna nad stroną firmową', body: '<!-- section: text -->\nAktualizacje i kopie zapasowe.' }).replace('billing: one-off', 'billing: monthly'));
  const { issuesOf } = await checkDir(dir);
  assert.ok(issuesOf('test-oferta').some((i) => i.code === 'billing'));
});

test('OCR (podstawiony): kontakt na obrazie to błąd, zwykły tekst nie', async () => {
  const p = project(path.join(FIXTURES, 'good'));
  const fakeOcr = async (infos) =>
    new Map(infos.map((i) => [i.hash, { lines: i.abs.includes('thumb-social') ? [{ text: 'Napisz: biuro@firma.pl' }, { text: 'subsecond' }] : [{ text: 'Nowa strona firmowa' }] }]));
  const r = await runChecks(p, p.offers, { ocr: fakeOcr });
  const social = r.byOffer.get(p.offers.find((o) => o.slug === 'prowadzenie-social-media'));
  assert.deepEqual([...new Set(codes(social))].sort(), ['ocr-brand', 'ocr-email', 'ocr-url'].sort());
  const strona = r.byOffer.get(p.offers.find((o) => o.slug === 'strona-wizytowka'));
  assert.deepEqual(codes(strona), []);
});

test('OCR Apple Vision na prawdziwym obrazie (macOS)', { skip: process.platform !== 'darwin' }, async () => {
  const dir = tmpProject('broken');
  const ctx = createContext({ scriptDir: ROOT, dir });
  const p = loadProject(ctx);
  const r = await runChecks(p, p.offers, { ocr: createOcr(ctx) });
  const c = codes(r.byOffer.get(p.offers[0]));
  assert.ok(c.includes('ocr-phone'), c.join());
  assert.ok(c.includes('ocr-url'), c.join());
  assert.ok(fs.existsSync(path.join(dir, 'state', 'ocr.json')), 'cache OCR po hashu obrazu');
});

test('--online: liść, ogłoszenia, parametry, ustawienia sprzedawcy, VAT, REQUIRED', async () => {
  const p = project(path.join(FIXTURES, 'good'));
  const responses = {
    '/sale/categories/258980': { id: '258980', name: 'Usługi IT', leaf: false, options: { advertisement: false } },
    '/sale/categories/258981': { id: '258981', name: 'Usługi graficzne', leaf: true, options: { advertisement: true, sellerCanRequirePurchaseComments: false } },
    '/sale/categories/258981/parameters': {
      parameters: [
        { id: '1', name: 'Rodzaj usługi', type: 'dictionary', required: true, dictionary: [{ id: '1_1', value: 'Projekt' }], restrictions: { multipleChoices: false } },
        { id: '2', name: 'Stan', type: 'dictionary', required: true, dictionary: [{ id: '2_1', value: 'Nowy' }] },
      ],
    },
    '/sale/tax-settings': { subjects: [{ value: 'GOODS' }, { value: 'SERVICES' }], rates: [{ countryCode: 'PL', values: [{ value: '8.00' }, { value: '23.00' }] }] },
    '/sale/shipping-rates': { shippingRates: [{ id: 's1', name: 'Usługi – bez wysyłki' }] },
    '/after-sales-service-conditions/return-policies': { returnPolicies: [{ id: 'r1', name: 'usługi cyfrowe' }] },
    '/after-sales-service-conditions/implied-warranties': { impliedWarranties: [{ id: 'i1', name: 'Usługi – rękojmia' }] },
    '/after-sales-service-conditions/warranties': { warranties: [] },
  };
  const api = { get: async (url) => ({ data: responses[url] }) };
  const r = await checkOnline(p.offers, api);
  const msgs = (slug) => r.get(p.offers.find((o) => o.slug === slug)).map((i) => i.message).join('\n');
  assert.match(msgs('strona-wizytowka'), /nie jest liściem/);
  assert.match(msgs('strona-wizytowka'), /return_policy „Usługi cyfrowe” nie istnieje.*czy chodziło o „usługi cyfrowe”/);
  const social = msgs('prowadzenie-social-media');
  assert.match(social, /kategoria tylko na ogłoszenia — stop/);
  assert.match(social, /„Rodzaj usługi”: wartość „prowadzenie profili” nie pasuje do słownika/);
  assert.match(social, /brak wymaganego parametru „Stan”/);
  assert.match(social, /nie pozwala na wymagany komentarz kupującego \(REQUIRED\)/);
  assert.doesNotMatch(social, /tax_/, 'SERVICES i 23.00 są dozwolone');
});

test('OCR: słowa kontaktowe na obrazie (np. przycisk „Zadzwoń” w makiecie) to tylko ostrzeżenie', async () => {
  const p = project(path.join(FIXTURES, 'good'));
  const fakeOcr = async (infos) => new Map(infos.map((i) => [i.hash, { lines: [{ text: 'Obserwuj' }, { text: 'Wiadomość' }, { text: 'Zadzwoń' }] }]));
  const r = await runChecks(p, p.offers, { ocr: fakeOcr });
  assert.equal(r.errors, 0);
  assert.ok([...r.byOffer.values()].flat().some((i) => i.level === 'warning' && i.code === 'ocr-contact'));
});

test('błędne wartości z _defaults.md są tak opisane', async () => {
  const dir = tmpProject('good');
  const f = path.join(dir, 'oferty', '_defaults.md');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('invoice: VAT', 'invoice: FAKTURA').replace('location_post_code: 30-001', 'location_post_code: 30001'));
  const { issuesOf } = await checkDir(dir);
  const msgs = issuesOf('audyt-strony').map((i) => i.message).join('\n');
  assert.match(msgs, /„invoice”: niedozwolona wartość „FAKTURA”.* \(wartość z _defaults\.md\)/);
  assert.match(msgs, /location_post_code: format XX-XXX.* \(wartość z _defaults\.md\)/);
});

test('--online: brakujące nazwy z _defaults.md zgłaszane raz, globalnie', async () => {
  const p = project(path.join(FIXTURES, 'good'));
  const data = {
    '/sale/shipping-rates': { shippingRates: [{ name: 'Strony' }] },
    '/after-sales-service-conditions/return-policies': { returnPolicies: [{ name: 'Usługi cyfrowe' }] },
    '/after-sales-service-conditions/implied-warranties': { impliedWarranties: [{ name: 'Usługi – rękojmia' }] },
    '/after-sales-service-conditions/warranties': { warranties: [] },
  };
  const api = {
    get: async (url) => {
      if (data[url]) return { data: data[url] };
      throw Object.assign(new Error('Category not found'), { status: 404 });
    },
  };
  const r = await runChecks(p, p.offers, { api });
  const global = r.global.filter((i) => i.code === 'settings');
  assert.equal(global.length, 1);
  assert.match(global[0].message, /^_defaults\.md: shipping_rate „Usługi – bez wysyłki” nie istnieje.*Strony/);
  for (const issues of r.byOffer.values()) {
    assert.ok(!issues.some((i) => i.code === 'settings'));
    assert.ok(issues.some((i) => i.code === 'category' && /nie istnieje/.test(i.message)));
  }
});

test('wzmianka o fakturze w treści to błąd (Allegro odrzuca aktywację)', async () => {
  const dir = withOffer(offer({ body: '<!-- section: text -->\nWystawiam fakturę VAT 23%.' }));
  const { issuesOf } = await checkDir(dir);
  assert.ok(issuesOf('test-oferta').some((i) => i.code === 'invoice'));
});
