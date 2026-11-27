import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { createContext } from '../lib/context.mjs';
import { loadProject } from '../lib/offers.mjs';
import { buildLogicalPayload, diffPayload, LOCAL_IMAGE, payloadHash, resolveParameters, resolvePayload } from '../lib/payload.mjs';
import { grossFromNetCents, parseMoney } from '../lib/util.mjs';
import { FIXTURES, ROOT } from './helpers.mjs';

const project = loadProject(createContext({ scriptDir: ROOT, dir: path.join(FIXTURES, 'good') }));
const strona = project.offers.find((o) => o.slug === 'strona-wizytowka');
const social = project.offers.find((o) => o.slug === 'prowadzenie-social-media');

test('payload POST /sale/product-offers ze wszystkimi polami', () => {
  const p = buildLogicalPayload(strona, project.library);
  assert.equal(p.name, 'Strona internetowa wizytówka dla firmy – projekt i wdrożenie');
  assert.deepEqual(p.category, { id: '258980' });
  assert.deepEqual(p.sellingMode, { format: 'BUY_NOW', price: { amount: '1845.00', currency: 'PLN' } });
  assert.deepEqual(p.stock, { available: 10, unit: 'UNIT' }, 'stock z _defaults.md');
  assert.deepEqual(p.delivery, { handlingTime: 'P14D', shippingRates: { name: 'Usługi – bez wysyłki' } }, 'oferta nadpisuje handling_time');
  assert.deepEqual(p.afterSalesServices, { impliedWarranty: { name: 'Usługi – rękojmia' }, returnPolicy: { name: 'Usługi cyfrowe' } });
  assert.deepEqual(p.payments, { invoice: 'VAT' });
  assert.deepEqual(p.taxSettings, { subject: 'SERVICES', rates: [{ rate: '23.00', countryCode: 'PL' }] });
  assert.deepEqual(p.messageToSellerSettings, { mode: 'OPTIONAL' }, 'hint tylko przy REQUIRED');
  assert.deepEqual(buildLogicalPayload(social, project.library).messageToSellerSettings, { mode: 'REQUIRED', hint: 'Podaj nazwę profilu i branżę' });
  assert.deepEqual(p.publication, { status: 'INACTIVE' });
  assert.deepEqual(p.external, { id: 'strona-wizytowka' });
  assert.equal(p.language, 'pl-PL');
  assert.deepEqual(p.location, { city: 'Kraków', countryCode: 'PL', postCode: '30-001', province: 'MALOPOLSKIE' });
  assert.deepEqual(p.images, ['thumb-strona', 'portfolio-1', 'proces-1'].map((id) => LOCAL_IMAGE + id), 'kolejność galerii');
  assert.deepEqual(p.parameters, [
    { name: 'Rodzaj usługi', values: ['projektowanie stron internetowych'] },
    { name: 'Zakres', values: ['projekt graficzny', 'wdrożenie', 'optymalizacja'] },
  ]);
  assert.deepEqual(p.aiCoCreatedContent, { images: [{ url: `${LOCAL_IMAGE}proces-1` }] }, 'ai:true z library.json');
  assert.equal(p.description.sections.length, 3);
  assert.deepEqual(p.description.sections[1].items.map((i) => i.type), ['IMAGE', 'TEXT']);
  assert.match(p.description.sections[0].items[0].content, /24&#8725;7/);
  for (const key of Object.keys(p)) assert.ok(!key.startsWith('_') && key !== 'title_alt' && key !== 'titleAlt', `lokalny klucz w payloadzie: ${key}`);
  assert.ok(!JSON.stringify(p).includes('lokalna notatka'));
});

test('kwoty liczone na groszach', () => {
  assert.equal(parseMoney('1 500,5'), 150050);
  assert.equal(parseMoney('12.345'), null);
  assert.equal(grossFromNetCents(150000, 23), 184500);
  assert.equal(grossFromNetCents(1, 23), 1); // 0,0123 → 0,01
  assert.equal(grossFromNetCents(2, 23), 2); // 0,0246 → 0,02
  assert.equal(grossFromNetCents(65041, 23), 80000); // 650,41 × 1,23 = 799,9998 → 800,00
});

test('payloadHash pomija obrazy, ale łapie zmianę treści', () => {
  const p = buildLogicalPayload(strona, project.library);
  const h = payloadHash(p);
  const otherImages = structuredClone(p);
  otherImages.images = ['https://a.allegroimg.com/original/x'];
  otherImages.description.sections[1].items[0].url = 'https://a.allegroimg.com/original/y';
  delete otherImages.aiCoCreatedContent;
  assert.equal(payloadHash(otherImages), h);
  const pricier = structuredClone(p);
  pricier.sellingMode.price.amount = '1900.00';
  assert.notEqual(payloadHash(pricier), h);
});

test('resolvePayload: adresy obrazów i ID parametrów', () => {
  const p = buildLogicalPayload(strona, project.library);
  const defs = [
    { id: '11', name: 'Rodzaj usługi', type: 'dictionary', required: true, dictionary: [{ id: '11_1', value: 'Projektowanie stron internetowych' }] },
    { id: '12', name: 'Zakres', type: 'dictionary', restrictions: { multipleChoices: true }, dictionary: [{ id: '12_1', value: 'projekt graficzny' }, { id: '12_2', value: 'wdrożenie' }, { id: '12_3', value: 'optymalizacja' }] },
  ];
  const urls = { 'thumb-strona': 'https://img/1', 'portfolio-1': 'https://img/2' };
  const r = resolvePayload(p, { imageUrls: urls, paramDefs: defs });
  assert.deepEqual(r.payload.parameters, [
    { id: '11', valuesIds: ['11_1'] },
    { id: '12', valuesIds: ['12_1', '12_2', '12_3'] },
  ]);
  assert.deepEqual(r.payload.images.slice(0, 2), ['https://img/1', 'https://img/2']);
  assert.equal(r.payload.description.sections[1].items[0].url, 'https://img/2');
  assert.deepEqual(r.unresolvedImages, ['proces-1']);
  assert.deepEqual(r.paramErrors, []);
  assert.equal(p.images[0], `${LOCAL_IMAGE}thumb-strona`, 'payload logiczny bez zmian');
});

test('resolveParameters: słowniki, wartości własne, liczby, zakresy, wymagane', () => {
  const defs = [
    { id: 'd', name: 'Rodzaj', type: 'dictionary', required: true, dictionary: [{ id: 'd1', value: 'Audyt' }] },
    { id: 'c', name: 'Branża', type: 'dictionary', options: { customValuesEnabled: true, ambiguousValueId: 'c_inne' }, dictionary: [{ id: 'c1', value: 'IT' }] },
    { id: 'n', name: 'Liczba podstron', type: 'integer', restrictions: { min: 1, max: 50 } },
    { id: 'r', name: 'Czas realizacji', type: 'float', restrictions: { range: true } },
    { id: 's', name: 'Opis', type: 'string', restrictions: { allowedNumberOfValues: 1, maxLength: 10 } },
    { id: 'q', name: 'Wymagany', type: 'string', required: true },
  ];
  const r = resolveParameters({ rodzaj: ['audyt'], Branża: ['Gastronomia'], 'Liczba podstron': ['60'], 'Czas realizacji': ['3-5,5'], Opis: ['za długi opis', 'drugi'], Nieznany: ['x'] }, defs);
  assert.deepEqual(r.parameters.find((x) => x.id === 'd'), { id: 'd', valuesIds: ['d1'] }, 'dopasowanie bez wielkości liter');
  assert.deepEqual(r.parameters.find((x) => x.id === 'c'), { id: 'c', valuesIds: ['c_inne'], values: ['Gastronomia'] });
  assert.deepEqual(r.parameters.find((x) => x.id === 'r'), { id: 'r', rangeValue: { from: '3', to: '5.5' } });
  const errors = r.errors.join('\n');
  assert.match(errors, /60 > max 50/);
  assert.match(errors, /maks\. 1 wartości/);
  assert.match(errors, /dłuższa niż 10 znaków/);
  assert.match(errors, /„Nieznany” nie istnieje/);
  assert.match(errors, /brak wymaganego parametru „Wymagany”/);
  assert.match(r.warnings.join(), /spoza słownika/);
  const multi = resolveParameters({ Rodzaj: ['Audyt', 'Audyt'] }, defs.slice(0, 1));
  assert.match(multi.errors.join(), /jedną wartość/);
});

test('diffPayload: tylko zmienione pola, images i description razem, bez publication', () => {
  const prev = resolvePayload(buildLogicalPayload(social, project.library), { imageUrls: { 'thumb-social': 'u1', 'social-1': 'u2' } }).payload;
  assert.deepEqual(diffPayload(prev, structuredClone(prev)), {});

  const price = structuredClone(prev);
  price.sellingMode.price.amount = '1500.00';
  price.publication = { status: 'ACTIVE' };
  assert.deepEqual(Object.keys(diffPayload(prev, price)), ['sellingMode']);

  const desc = structuredClone(prev);
  desc.description.sections[0].items[0].content = '<p>Nowy</p>';
  assert.deepEqual(Object.keys(diffPayload(prev, desc)).sort(), ['description', 'images']);

  const imgs = structuredClone(prev);
  imgs.images = ['u2', 'u1'];
  assert.deepEqual(Object.keys(diffPayload(prev, imgs)).sort(), ['description', 'images']);

  const noMsg = structuredClone(prev);
  delete noMsg.messageToSellerSettings;
  assert.deepEqual(diffPayload(prev, noMsg), { messageToSellerSettings: { mode: 'OPTIONAL' } });
});

test('requiredIf: parametr wymagany tylko przy spełnionym warunku (np. „Rodzaj domeny” gdy Rodzaj = domeny)', () => {
  const defs = [
    { id: '11323', name: 'Stan', type: 'dictionary', required: true, dictionary: [{ id: '11323_2', value: 'Produkt cyfrowy' }] },
    { id: '250464', name: 'Rodzaj', type: 'dictionary', required: true, dictionary: [{ id: '250464_1923063', value: 'domeny' }, { id: '250464_1923068', value: 'serwisy internetowe' }] },
    {
      id: '221613',
      name: 'Rodzaj domeny',
      type: 'dictionary',
      required: true,
      requiredIf: { parametersWithValue: [{ id: '250464', oneOfValueIds: ['250464_1923063'] }], parametersWithoutValue: [] },
      dictionary: [{ id: '221613_1', value: 'krajowa' }],
    },
    { id: '244505', name: 'Nazwa', type: 'string', required: true, requiredIf: { parametersWithValue: [], parametersWithoutValue: [{ id: '999' }] } },
  ];
  const www = resolveParameters({ Stan: ['Produkt cyfrowy'], Rodzaj: ['serwisy internetowe'] }, defs);
  assert.deepEqual(www.errors, ['brak wymaganego parametru „Nazwa”'], 'warunek parametersWithoutValue spełniony (999 pusty)');
  const domeny = resolveParameters({ Stan: ['Produkt cyfrowy'], Rodzaj: ['domeny'], Nazwa: ['x'] }, defs);
  assert.match(domeny.errors.join(), /brak wymaganego parametru „Rodzaj domeny”/);
});

test('ID kategorii: liczba albo UUID', async () => {
  const { normalizeOffer } = await import('../lib/offers.mjs');
  const base = { slug: 'abc', category: '4bd97d96-f0ff-46cb-a52c-2992bd972bb1' };
  assert.ok(!normalizeOffer(base).issues.some((i) => i.code === 'category'));
  assert.ok(normalizeOffer({ ...base, category: 'zła kategoria' }).issues.some((i) => i.code === 'category'));
});
