// Wczytywanie ofert z oferty/*.md, scalanie z _defaults.md i normalizacja pól.
import fs from 'node:fs';
import path from 'node:path';
import { splitFrontMatter } from './frontmatter.mjs';
import { parseBody } from './markdown.mjs';
import { loadLibrary } from './images.mjs';
import { parseMoney, grossFromNetCents, centsToAmount } from './util.mjs';

export const STATUSES = ['draft', 'active', 'ended'];
export const BILLING = ['one-off', 'monthly'];
export const HANDLING_TIMES = ['PT0S', 'PT24H', 'P2D', 'P3D', 'P4D', 'P5D', 'P7D', 'P10D', 'P14D', 'P21D', 'P30D', 'P60D'];
export const INVOICES = ['VAT', 'VAT_MARGIN', 'WITHOUT_VAT', 'NO_INVOICE'];
export const MESSAGE_MODES = ['OPTIONAL', 'HIDDEN', 'REQUIRED'];
export const PROVINCES = [
  'DOLNOSLASKIE', 'KUJAWSKO_POMORSKIE', 'LUBELSKIE', 'LUBUSKIE', 'LODZKIE', 'MALOPOLSKIE', 'MAZOWIECKIE', 'OPOLSKIE',
  'PODKARPACKIE', 'PODLASKIE', 'POMORSKIE', 'SLASKIE', 'SWIETOKRZYSKIE', 'WARMINSKO_MAZURSKIE', 'WIELKOPOLSKIE', 'ZACHODNIOPOMORSKIE',
];
export const OFFER_KEYS = [
  'slug', 'status', 'title', 'title_alt', 'category', 'billing', 'price_net', 'vat', 'price_gross', 'stock',
  'handling_time', 'message_to_seller', 'params', 'gallery',
];
export const DEFAULT_KEYS = [
  'language', 'shipping_rate', 'return_policy', 'implied_warranty', 'warranty', 'invoice', 'tax_subject', 'tax_rate',
  'location_city', 'location_post_code', 'location_province', 'location_country', 'handling_time', 'stock', 'status',
  'responsible_producer', 'safety_information',
];
const SLUG_RE = /^[a-z0-9-]{3,100}$/;

/** Problem znaleziony w ofercie. level: 'error' | 'warning'. */
export function issue(level, code, message, line) {
  return { level, code, message, ...(line ? { line } : {}) };
}

const isScalar = (v) => typeof v === 'string';

/** Wczytuje oferty/_defaults.md (sam front matter). */
export function loadDefaults(offersDir) {
  const file = path.join(offersDir, '_defaults.md');
  if (!fs.existsSync(file)) return { file, data: {}, issues: [issue('warning', 'defaults', 'brak oferty/_defaults.md — wszystkie pola muszą być w ofertach')], lines: {} };
  const parsed = splitFrontMatter(fs.readFileSync(file, 'utf8'));
  const issues = parsed.errors.map((e) => issue('error', 'frontmatter', `_defaults.md:${e.line}: ${e.message}`));
  if (parsed.body.replace(/<!--[\s\S]*?-->/g, '').trim()) issues.push(issue('warning', 'defaults', '_defaults.md: treść pod front matter jest ignorowana', parsed.bodyLine));
  for (const key of Object.keys(parsed.data ?? {})) {
    if (!DEFAULT_KEYS.includes(key) && !OFFER_KEYS.includes(key) && !key.startsWith('_')) {
      issues.push(issue('warning', 'unknown-key', `_defaults.md: nieznany klucz „${key}”`, parsed.lines[key]));
    }
  }
  return { file, data: parsed.data ?? {}, issues, lines: parsed.lines };
}

/**
 * Normalizuje surowe dane (front matter oferty scalony z domyślnymi).
 * @param {Set<string>} [own] klucze z pliku oferty — pozostałe pochodzą z _defaults.md
 */
export function normalizeOffer(data, lines = {}, own = null) {
  const issues = [];
  const where = (key) => {
    if (!own || !key || own.has(key) || data[key] === undefined) return '';
    return data[key] === '' || data[key] === null ? ' (puste w _defaults.md — uzupełnij)' : ' (wartość z _defaults.md)';
  };
  const err = (code, message, key) => issues.push(issue('error', code, message + where(key), lines[key]));
  const warn = (code, message, key) => issues.push(issue('warning', code, message + where(key), lines[key]));
  const str = (key, { required = true } = {}) => {
    const v = data[key];
    if (v === undefined || v === null || v === '') {
      if (required) err('missing', `brak wymaganego pola „${key}”`, key);
      return null;
    }
    if (!isScalar(v)) {
      err('type', `„${key}” musi być pojedynczą wartością`, key);
      return null;
    }
    return v.trim();
  };
  const oneOf = (key, allowed, opts) => {
    const v = str(key, opts);
    if (v !== null && !allowed.includes(v)) err('enum', `„${key}”: niedozwolona wartość „${v}” (dozwolone: ${allowed.join(', ')})`, key);
    return v;
  };
  const list = (key, { required = false } = {}) => {
    const v = data[key];
    if (v === undefined || v === null) {
      if (required) err('missing', `brak wymaganego pola „${key}”`, key);
      return [];
    }
    if (!Array.isArray(v)) {
      err('type', `„${key}” musi być listą (linie „  - wartość”)`, key);
      return [];
    }
    return v.map((x) => x.trim());
  };

  const offer = {};
  offer.slug = str('slug');
  if (offer.slug !== null && !SLUG_RE.test(offer.slug)) err('slug', `slug „${offer.slug}” musi pasować do ^[a-z0-9-]{3,100}$`, 'slug');
  offer.status = oneOf('status', STATUSES);
  offer.title = str('title');
  offer.titleAlt = list('title_alt');
  offer.category = str('category');
  // ID kategorii Allegro to liczby albo UUID (np. „Firma i usługi” = 4bd97d96-…).
  if (offer.category !== null && !/^[0-9A-Za-z-]{1,64}$/.test(offer.category)) err('category', `„category” musi być ID kategorii (liczba albo UUID), jest „${offer.category}”`, 'category');
  offer.billing = oneOf('billing', BILLING);

  const money = (key) => {
    const v = str(key);
    if (v === null) return null;
    const cents = parseMoney(v);
    if (cents === null) err('price', `„${key}”: niepoprawna kwota „${v}” (np. 1500 albo 1500.00)`, key);
    return cents;
  };
  offer.priceNetCents = money('price_net');
  offer.priceGrossCents = money('price_gross');
  const vatRaw = str('vat');
  offer.vat = null;
  if (vatRaw !== null) {
    if (/^\d{1,2}$/.test(vatRaw)) offer.vat = Number(vatRaw);
    else err('vat', `„vat” musi być liczbą całkowitą procent (np. 23), jest „${vatRaw}”`, 'vat');
  }
  if (offer.priceNetCents !== null && offer.vat !== null && offer.priceGrossCents !== null) {
    const expected = grossFromNetCents(offer.priceNetCents, offer.vat);
    if (expected !== offer.priceGrossCents) {
      err('price', `price_gross ${centsToAmount(offer.priceGrossCents)} ≠ round2(${centsToAmount(offer.priceNetCents)} × ${1 + offer.vat / 100}) = ${centsToAmount(expected)}`, 'price_gross');
    }
  }
  if (offer.priceGrossCents === 0) err('price', 'cena nie może wynosić 0', 'price_gross');

  const stockRaw = str('stock');
  offer.stock = null;
  if (stockRaw !== null) {
    if (/^\d+$/.test(stockRaw)) offer.stock = Number(stockRaw);
    else err('stock', `„stock” musi być liczbą całkowitą (jest „${stockRaw}”)`, 'stock');
    if (offer.stock === 0) warn('stock', 'stock = 0 — oferty nie da się aktywować', 'stock');
  }
  offer.handlingTime = oneOf('handling_time', HANDLING_TIMES);

  offer.messageToSeller = null;
  const mts = data.message_to_seller;
  if (mts !== undefined && mts !== null) {
    if (typeof mts !== 'object' || Array.isArray(mts)) err('type', '„message_to_seller” musi być mapą z polami mode i hint', 'message_to_seller');
    else {
      for (const k of Object.keys(mts)) if (!['mode', 'hint'].includes(k)) err('unknown-key', `message_to_seller: nieznane pole „${k}”`, 'message_to_seller');
      const mode = (mts.mode ?? '').trim();
      if (!MESSAGE_MODES.includes(mode)) err('enum', `message_to_seller.mode: „${mode}” (dozwolone: ${MESSAGE_MODES.join(', ')})`, 'message_to_seller');
      const hint = (mts.hint ?? '').trim();
      if (mode === 'REQUIRED' && !hint) err('missing', 'message_to_seller: tryb REQUIRED wymaga podpowiedzi „hint”', 'message_to_seller');
      offer.messageToSeller = { mode, ...(hint ? { hint } : {}) };
    }
  }

  offer.params = {};
  const params = data.params;
  if (params !== undefined && params !== null) {
    if (typeof params !== 'object' || Array.isArray(params)) err('type', '„params” musi być mapą nazwa → wartość', 'params');
    else {
      for (const [name, value] of Object.entries(params)) {
        const values = (Array.isArray(value) ? value : [value]).map((v) => v.trim());
        if (values.length === 0 || values.some((v) => v === '')) err('params', `parametr „${name}”: pusta wartość`, `params.${name}`);
        offer.params[name] = values;
      }
    }
  }

  offer.gallery = list('gallery', { required: true });

  // Pola z _defaults.md
  offer.language = str('language');
  if (offer.language !== null && !/^[a-z]{2}-[A-Z]{2}$/.test(offer.language)) err('language', `„language” w formacie BCP-47, np. pl-PL (jest „${offer.language}”)`, 'language');
  offer.shippingRate = str('shipping_rate');
  offer.returnPolicy = str('return_policy');
  offer.impliedWarranty = str('implied_warranty');
  offer.warranty = str('warranty', { required: false });
  offer.invoice = oneOf('invoice', INVOICES);
  offer.taxSubject = str('tax_subject');
  // GPSR: producent odpowiedzialny (nazwa z Sales Center) i informacja o bezpieczeństwie (NO_SAFETY_INFORMATION albo tekst)
  offer.responsibleProducer = str('responsible_producer', { required: false });
  offer.safetyInformation = str('safety_information', { required: false });
  offer.taxRate = str('tax_rate');
  if (offer.taxRate !== null && offer.vat !== null && /^\d+(\.\d+)?$/.test(offer.taxRate) && Number(offer.taxRate) !== offer.vat) {
    err('vat', `vat ${offer.vat} nie zgadza się ze stawką tax_rate ${offer.taxRate} z _defaults.md`, 'vat');
  }
  const country = str('location_country');
  offer.location = {
    city: str('location_city'),
    countryCode: country,
    postCode: str('location_post_code'),
    province: str('location_province'),
  };
  if (country !== null && !/^[A-Z]{2}$/.test(country)) err('location', `location_country: kod ISO, np. PL (jest „${country}”)`, 'location_country');
  if (country === 'PL') {
    if (offer.location.postCode !== null && !/^\d{2}-\d{3}$/.test(offer.location.postCode)) err('location', `location_post_code: format XX-XXX (jest „${offer.location.postCode}”)`, 'location_post_code');
    if (offer.location.province !== null && !PROVINCES.includes(offer.location.province)) err('location', `location_province: „${offer.location.province}” (dozwolone: ${PROVINCES.join(', ')})`, 'location_province');
  }

  offer.local = Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith('_')));
  for (const key of Object.keys(data)) {
    if (!OFFER_KEYS.includes(key) && !DEFAULT_KEYS.includes(key) && !key.startsWith('_')) {
      warn('unknown-key', `nieznany klucz „${key}” (literówka? klucze lokalne zaczynaj od „_”)`, key);
    }
  }
  return { offer, issues };
}

/** Wczytuje jeden plik oferty. */
export function loadOffer(file, defaults = { data: {} }) {
  const text = fs.readFileSync(file, 'utf8');
  const fm = splitFrontMatter(text);
  const issues = fm.errors.map((e) => issue('error', 'frontmatter', e.message, e.line));
  const data = { ...defaults.data, ...(fm.data ?? {}) };
  const { offer, issues: fieldIssues } = normalizeOffer(data, fm.lines, new Set(Object.keys(fm.data ?? {})));
  issues.push(...fieldIssues);
  const body = parseBody(fm.body, { startLine: fm.bodyLine });
  issues.push(...body.errors.map((e) => issue('error', 'description', e.message, e.line)));
  const name = path.basename(file);
  const fileSlug = /^\d+-(.+)\.md$/.exec(name)?.[1];
  if (!/^\d+-/.test(name)) issues.push(issue('warning', 'filename', `nazwa pliku powinna mieć postać NN-slug.md (jest ${name})`));
  else if (offer.slug && fileSlug !== offer.slug) issues.push(issue('warning', 'filename', `nazwa pliku (${fileSlug}) różni się od sluga (${offer.slug})`));
  return { ...offer, file, name, lines: fm.lines, sections: body.sections, issues, raw: data };
}

/** Wczytuje cały projekt: domyślne, oferty, bibliotekę grafik. */
export function loadProject(ctx) {
  if (!fs.existsSync(ctx.offersDir)) throw new Error(`brak katalogu ${ctx.offersDir}`);
  const defaults = loadDefaults(ctx.offersDir);
  const offers = fs
    .readdirSync(ctx.offersDir)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_') && !f.startsWith('.'))
    .sort()
    .map((f) => loadOffer(path.join(ctx.offersDir, f), defaults));
  const library = loadLibrary(ctx.grafikiDir);
  return { ctx, defaults, offers, library };
}

/** Wybór ofert po slugach (albo nazwach plików); pusta lista + all → wszystkie. */
export function selectOffers(project, slugs, { all = false, defaultAll = false } = {}) {
  if (slugs.length === 0) {
    if (all || defaultAll) return project.offers;
    throw new Error('podaj slugi ofert albo --all');
  }
  if (all) throw new Error('podaj slugi albo --all, nie jedno i drugie');
  return slugs.map((s) => {
    const found = project.offers.find((o) => o.slug === s || o.name === s || o.name === `${s}.md`);
    if (!found) throw new Error(`nie ma oferty „${s}” (dostępne: ${project.offers.map((o) => o.slug).join(', ') || 'brak'})`);
    return found;
  });
}
