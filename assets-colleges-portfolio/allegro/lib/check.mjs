// Walidacja ofert: pola, tytuły, galeria, opis, zakazane treści, duplikaty, OCR, kontrola online.
import { issue } from './offers.mjs';
import { imageInfo, LIMITS } from './images.mjs';
import { EMOJI_RE, disallowedTags } from './markdown.mjs';
import { buildLogicalPayload, descriptionBytes, MAX_DESCRIPTION_BYTES, resolveParameters } from './payload.mjs';
import { charLength } from './util.mjs';

const B = '(?<![\\p{L}\\p{N}_])'; // początek słowa (Unicode)
const E = '(?![\\p{L}\\p{N}_])'; // koniec słowa (Unicode)

const PHONE = new RegExp(
  [
    // komórkowe i 9 cyfr: +48 600 700 800, 600-700-800, 600700800
    '(?<![\\d+])(?:(?:\\+|00)\\s?48[\\s.-]?)?\\d{3}[\\s.-]?\\d{3}[\\s.-]?\\d{3}(?!\\d)',
    // stacjonarne: (22) 123 45 67, 22 123 45 67, +48 22 123-45-67
    '(?<![\\d+])(?:(?:\\+|00)\\s?48[\\s.-]?)?\\(?\\d{2}\\)?[\\s.-]?\\d{3}[\\s.-]?\\d{2}[\\s.-]?\\d{2}(?!\\d)',
  ].join('|'),
);

/** Wzorce zakazane w tytule, tekście i na obrazach. */
export const FORBIDDEN = [
  { code: 'url', label: 'adres URL / domena', re: new RegExp(`https?://\\S*|www\\.\\S*|${B}[\\p{L}\\p{N}_-]+\\.(pl|com|app|eu|io|net|org)${E}`, 'iu') },
  { code: 'email', label: 'adres e-mail', re: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+/u },
  { code: 'phone', label: 'numer telefonu', re: PHONE },
  { code: 'handle', label: '@handle', re: /(?<![\p{L}\p{N}._%+@-])@[\p{L}\p{N}_.]{2,}/u },
  { code: 'contact', label: 'zakazane słowo', re: new RegExp(`${B}(whats\\s?app|messenger|zadzwo[nń]\\p{L}*|poza\\s+allegro|przelew\\p{L}*|blik)${E}`, 'iu') },
  { code: 'placeholder', label: 'placeholder', re: /\[[^\]]{1,30}\]|\bX{2,}\b|\bTODO\b|\{\{|\?\?\?/ },
  { code: 'placeholder', label: 'placeholder', re: /lorem/i },
];
const BRAND = { code: 'brand', label: 'słowo „subsecond”', re: /subsecond/i };

/** Wszystkie dopasowania zakazanych wzorców w tekście. */
export function findForbidden(text, { includeBrand = false } = {}) {
  const hits = [];
  for (const f of includeBrand ? [...FORBIDDEN, BRAND] : FORBIDDEN) {
    const m = f.re.exec(text);
    if (m) hits.push({ code: f.code, label: f.label, match: m[0] });
  }
  return hits;
}

const words = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

function checkTitle(title, field, line, out) {
  const len = charLength(title);
  if (len < 12 || len > 75) out.push(issue('error', 'title', `${field}: ${len} znaków — dozwolone 12–75: „${title}”`, line));
  if (words(title).length < 3) out.push(issue('error', 'title', `${field}: co najmniej 3 słowa: „${title}”`, line));
  const emoji = EMOJI_RE.exec(title);
  if (emoji) out.push(issue('error', 'emoji', `${field}: emoji są niedozwolone (${emoji[0]})`, line));
}

// Allegro odrzuca aktywację, gdy opis mówi o fakturze/dowodzie zakupu (faktura → parametr payments.invoice).
const INVOICE = new RegExp(`${B}(faktur\\p{L}*|paragon\\p{L}*|dow[oó]d\\p{L}*\\s+zakupu)`, 'iu');

function checkText(text, where, line, out) {
  for (const hit of findForbidden(text)) out.push(issue('error', hit.code, `${where}: ${hit.label} „${hit.match}”`, line));
  const inv = INVOICE.exec(text);
  if (inv) out.push(issue('error', 'invoice', `${where}: „${inv[0]}” — Allegro nie pozwala pisać o fakturze ani dowodzie zakupu w treści (faktura jest w ustawieniu invoice)`, line));
  if (BRAND.re.test(text)) out.push(issue('warning', 'brand', `${where}: słowo „subsecond” w treści`, line));
}

/** Kontrole jednej oferty bez sieci. */
export function checkOffer(offer, project) {
  const out = [...offer.issues];
  const { library, ctx } = project;

  if (offer.title) {
    checkTitle(offer.title, 'title', offer.lines.title, out);
    checkText(offer.title, 'title', offer.lines.title, out);
  }
  offer.titleAlt.forEach((t, i) => {
    checkTitle(t, `title_alt[${i + 1}]`, offer.lines.title_alt, out);
    checkText(t, `title_alt[${i + 1}]`, offer.lines.title_alt, out);
  });
  if (offer.messageToSeller?.hint) checkText(offer.messageToSeller.hint, 'message_to_seller.hint', offer.lines.message_to_seller, out);
  for (const [name, values] of Object.entries(offer.params)) {
    for (const v of values) checkText(v, `parametr „${name}”`, offer.lines[`params.${name}`] ?? offer.lines.params, out);
  }

  // Galeria
  const g = offer.gallery;
  const gl = offer.lines.gallery;
  if (g.length < 1 || g.length > LIMITS.maxGallery) out.push(issue('error', 'gallery', `galeria: ${g.length} zdjęć — dozwolone 1–${LIMITS.maxGallery}`, gl));
  const dupes = g.filter((id, i) => g.indexOf(id) !== i);
  if (dupes.length) out.push(issue('error', 'gallery', `galeria: powtórzone ID ${[...new Set(dupes)].join(', ')}`, gl));
  for (const [i, id] of g.entries()) {
    const info = imageInfo(ctx.grafikiDir, library, id);
    if (!info.meta) out.push(issue('error', 'library', `obraz „${id}” nie ma wpisu w grafiki/library.json`, gl));
    for (const e of library.entryErrors?.[id] ?? []) out.push(issue('error', 'library', `library.json[${id}]: ${e}`, gl));
    if (!info.exists) {
      out.push(issue('error', 'image', `brak pliku grafiki/${info.rel}`, gl));
      continue;
    }
    if (!info.format) {
      out.push(issue('error', 'image', `grafiki/${info.rel}: to nie jest JPEG ani PNG (pierwsze bajty pliku)`, gl));
      continue;
    }
    if (!info.width || !info.height) {
      out.push(issue('error', 'image', `grafiki/${info.rel}: nie udało się odczytać wymiarów`, gl));
      continue;
    }
    const long = Math.max(info.width, info.height);
    const dims = `${info.width}×${info.height}`;
    if (long < LIMITS.minLongSide) out.push(issue('error', 'image', `grafiki/${info.rel}: ${dims} — dłuższy bok musi mieć ≥${LIMITS.minLongSide} px`, gl));
    if (info.width > LIMITS.maxSide || info.height > LIMITS.maxSide) out.push(issue('error', 'image', `grafiki/${info.rel}: ${dims} — boki maks. ${LIMITS.maxSide} px`, gl));
    if ((info.width * info.height) / 1e6 > LIMITS.maxMegapixels) out.push(issue('error', 'image', `grafiki/${info.rel}: ${dims} — maks. ${LIMITS.maxMegapixels} Mpx`, gl));
    if (i === 0 && info.meta && info.meta.thumbSafe !== true) {
      out.push(issue('error', 'thumb', `miniatura „${id}” nie ma thumbSafe:true w library.json`, gl));
    }
  }

  // Opis
  const textItems = [];
  for (const section of offer.sections) {
    for (const it of section.items) {
      if (it.type === 'IMAGE' && it.id) {
        if (!g.includes(it.id)) out.push(issue('error', 'description-image', `obraz „${it.id}” z opisu nie jest w galerii (Allegro wymaga, by obrazy z opisu były w images)`, it.line));
        const info = imageInfo(ctx.grafikiDir, library, it.id);
        if (!info.exists && !g.includes(it.id)) out.push(issue('error', 'image', `brak pliku grafiki/${info.rel}`, it.line));
      }
      if (it.type === 'TEXT') {
        textItems.push(it);
        const bad = disallowedTags(it.html);
        if (bad.length) out.push(issue('error', 'html', `niedozwolone tagi HTML: ${bad.join(', ')}`, it.line));
        for (const l of it.source) checkText(l.text, 'opis', l.line, out);
      }
    }
  }
  if (offer.sections.length && !textItems.length) out.push(issue('warning', 'description', 'opis nie zawiera tekstu'));
  const bytes = descriptionBytes(buildLogicalPayload(offer, library).description);
  if (bytes > MAX_DESCRIPTION_BYTES) out.push(issue('error', 'description-size', `opis ma ${bytes} B — maks. ${MAX_DESCRIPTION_BYTES} B`));
  else if (bytes > MAX_DESCRIPTION_BYTES * 0.9) out.push(issue('warning', 'description-size', `opis ma ${bytes} B — blisko limitu ${MAX_DESCRIPTION_BYTES} B`));

  if (offer.billing === 'monthly') {
    const all = `${offer.title ?? ''} ${textItems.map((t) => t.plain).join(' ')}`;
    if (!/mies/i.test(all)) out.push(issue('warning', 'billing', 'billing: monthly, ale ani tytuł, ani opis nie mówi o rozliczeniu miesięcznym'));
  }
  if (offer.status === 'ended') out.push(issue('warning', 'status', 'status: ended — push pominie tę ofertę'));
  return out;
}

const jaccard = (a, b) => {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
};
const titleTokens = (s) => new Set(words((s ?? '').toLowerCase()).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => w.length > 1));
function shingles(text, n = 5) {
  const w = words(text.toLowerCase()).map((x) => x.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  const out = new Set();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' '));
  return out;
}
const plainText = (offer) => offer.sections.flatMap((s) => s.items.filter((i) => i.type === 'TEXT').map((i) => i.plain)).join('\n');

/** Duplikaty między ofertami: slug, miniatura (ID i treść pliku), podobne tytuły i opisy. */
export function checkDuplicates(offers, project) {
  const out = new Map(offers.map((o) => [o, []]));
  const add = (o, x) => out.get(o).push(x);
  for (let i = 0; i < offers.length; i++) {
    for (let j = i + 1; j < offers.length; j++) {
      const a = offers[i];
      const b = offers[j];
      if (a.slug && a.slug === b.slug) {
        add(a, issue('error', 'duplicate', `slug „${a.slug}” powtarza się w ${b.name}`));
        add(b, issue('error', 'duplicate', `slug „${b.slug}” powtarza się w ${a.name}`));
      }
      const ta = a.gallery[0];
      const tb = b.gallery[0];
      if (ta && tb) {
        if (ta === tb) {
          add(a, issue('error', 'duplicate-thumb', `ta sama miniatura „${ta}” co w ${b.name}`, a.lines.gallery));
          add(b, issue('error', 'duplicate-thumb', `ta sama miniatura „${tb}” co w ${a.name}`, b.lines.gallery));
        } else {
          const ia = imageInfo(project.ctx.grafikiDir, project.library, ta);
          const ib = imageInfo(project.ctx.grafikiDir, project.library, tb);
          if (ia.hash && ia.hash === ib.hash) {
            add(a, issue('error', 'duplicate-thumb', `miniatura „${ta}” to ten sam plik co „${tb}” w ${b.name}`, a.lines.gallery));
            add(b, issue('error', 'duplicate-thumb', `miniatura „${tb}” to ten sam plik co „${ta}” w ${a.name}`, b.lines.gallery));
          }
        }
      }
      const jt = jaccard(titleTokens(a.title), titleTokens(b.title));
      if (jt > 0.6) {
        add(a, issue('warning', 'similar-title', `tytuł podobny do ${b.name} (Jaccard ${jt.toFixed(2)})`, a.lines.title));
        add(b, issue('warning', 'similar-title', `tytuł podobny do ${a.name} (Jaccard ${jt.toFixed(2)})`, b.lines.title));
      }
      const jd = jaccard(shingles(plainText(a)), shingles(plainText(b)));
      if (jd > 0.5) {
        add(a, issue('warning', 'similar-description', `opis podobny do ${b.name} (5-gramy, Jaccard ${jd.toFixed(2)})`));
        add(b, issue('warning', 'similar-description', `opis podobny do ${a.name} (5-gramy, Jaccard ${jd.toFixed(2)})`));
      }
    }
  }
  return out;
}

/** OCR wszystkich obrazów galerii: kontakt, domeny, placeholdery i „subsecond” to błąd. Zwykły tekst — OK. */
export async function checkOcr(offers, project, ocr) {
  const out = new Map(offers.map((o) => [o, []]));
  const files = new Map();
  for (const o of offers) {
    for (const id of o.gallery) {
      const info = imageInfo(project.ctx.grafikiDir, project.library, id);
      if (info.exists && info.format) files.set(info.abs, info);
    }
  }
  const results = await ocr([...files.values()]);
  for (const o of offers) {
    for (const id of o.gallery) {
      const info = imageInfo(project.ctx.grafikiDir, project.library, id);
      const r = info.exists ? results.get(info.hash) : null;
      if (!r) continue;
      if (r.error) {
        out.get(o).push(issue('warning', 'ocr', `OCR „${id}”: ${r.error}`));
        continue;
      }
      const texts = [...r.lines.map((l) => l.text), r.lines.map((l) => l.text).join(' ')];
      const seen = new Set();
      for (const t of texts) {
        for (const hit of findForbidden(t, { includeBrand: true })) {
          const key = `${hit.code}:${hit.match}`;
          if (seen.has(key)) continue;
          seen.add(key);
          // Na obrazach błędem są dane kontaktowe, domeny, placeholdery i marka. Słowa w rodzaju
          // „Zadzwoń” to zwykle przyciski w makietach stron i profili — tylko ostrzeżenie.
          const level = hit.code === 'contact' ? 'warning' : 'error';
          out.get(o).push(issue(level, `ocr-${hit.code}`, `obraz „${id}” (OCR): ${hit.label} „${hit.match}”${level === 'warning' ? ' — sprawdź, czy to element makiety' : ''}`, o.lines.gallery));
        }
      }
    }
  }
  return out;
}

/** Kontrola z API Allegro (wymaga zalogowania). */
export async function checkOnline(offers, api, { defaults = {} } = {}) {
  const out = new Map(offers.map((o) => [o, []]));
  // Problemy z wartościami z _defaults.md (wspólne dla ofert) zgłaszamy raz, globalnie.
  out.global = [];
  const reportedGlobal = new Set();
  const memo = new Map();
  const get = (url, query) => {
    const key = `${url}?${JSON.stringify(query ?? {})}`;
    if (!memo.has(key)) memo.set(key, api.get(url, { query }).then((r) => ({ ok: true, data: r.data }), (error) => ({ ok: false, error })));
    return memo.get(key);
  };
  const names = async (url, field) => {
    const r = await get(url);
    if (!r.ok) throw r.error;
    return (r.data[field] ?? []).map((x) => x.name);
  };

  async function checkCategory(o, c, add) {
    if (c.options?.advertisement === true) add('error', 'category', `kategoria tylko na ogłoszenia — stop (${c.id} „${c.name}”: tu nie da się wystawić oferty Kup Teraz)`);
    if (!c.leaf) {
      add('error', 'category', `kategoria ${c.id} „${c.name}” nie jest liściem — wybierz podkategorię: node allegro.mjs categories ${c.id}`);
    } else {
      const params = await get(`/sale/categories/${o.category}/parameters`);
      if (!params.ok) add('error', 'params', `parametry kategorii: ${params.error.message}`);
      else {
        const r = resolveParameters(o.params, params.data.parameters ?? []);
        for (const e of r.errors) add('error', 'params', e);
        for (const w of r.warnings) add('warning', 'params', w);
      }
      const tax = await get('/sale/tax-settings', { 'category.id': o.category, countryCode: 'PL' });
      if (!tax.ok) add('error', 'tax', `ustawienia VAT: ${tax.error.message}`);
      else {
        const subjects = (tax.data.subjects ?? []).map((s) => s.value).filter(Boolean);
        if (o.taxSubject && !subjects.includes(o.taxSubject)) add('error', 'tax', `tax_subject „${o.taxSubject}” niedozwolony w tej kategorii (dozwolone: ${subjects.join(', ') || 'brak'})`);
        const rates = (tax.data.rates ?? []).filter((r) => r.countryCode === 'PL').flatMap((r) => r.values ?? []).filter((r) => r.value);
        const same = (a, b) => a === b || (/^\d+(\.\d+)?$/.test(a) && /^\d+(\.\d+)?$/.test(b) && Number(a) === Number(b));
        const rate = rates.find((r) => o.taxRate && same(r.value, o.taxRate));
        if (o.taxRate && !rate) add('error', 'tax', `tax_rate „${o.taxRate}” niedozwolona (dozwolone: ${rates.map((r) => r.value).join(', ') || 'brak'})`);
        if (rate?.exemptionRequired) add('warning', 'tax', `stawka ${rate.value} wymaga podania zwolnienia (exemption) — narzędzie go nie wysyła`);
      }
    }
    if (o.messageToSeller?.mode === 'REQUIRED' && c.options?.sellerCanRequirePurchaseComments !== true) {
      add('error', 'message', `kategoria ${c.id} nie pozwala na wymagany komentarz kupującego (REQUIRED) — użyj OPTIONAL`);
    }
  }

  async function checkSettings(o, add) {
    const addSetting = (key, value, msg) => {
      if (defaults[key] !== value) return add('error', 'settings', msg);
      if (reportedGlobal.has(key)) return;
      reportedGlobal.add(key);
      out.global.push(issue('error', 'settings', `_defaults.md: ${msg}`));
    };
    const settings = [
      ['shipping_rate', o.shippingRate, '/sale/shipping-rates', 'shippingRates'],
      ['return_policy', o.returnPolicy, '/after-sales-service-conditions/return-policies', 'returnPolicies'],
      ['implied_warranty', o.impliedWarranty, '/after-sales-service-conditions/implied-warranties', 'impliedWarranties'],
      ['warranty', o.warranty, '/after-sales-service-conditions/warranties', 'warranties'],
    ];
    if (o.responsibleProducer) settings.push(['responsible_producer', o.responsibleProducer, '/sale/responsible-producers', 'responsibleProducers']);
    for (const [key, value, url, field] of settings) {
      if (!value) continue;
      try {
        const list = await names(url, field);
        if (!list.includes(value)) {
          const near = list.find((n) => n.toLowerCase() === value.toLowerCase());
          addSetting(key, value, `${key} „${value}” nie istnieje w ustawieniach sprzedawcy${near ? ` (czy chodziło o „${near}”?)` : ` (są: ${list.join(', ') || 'brak'})`}`);
        }
      } catch (e) {
        addSetting(key, value, `${key}: ${e.message}`);
      }
    }
  }

  for (const o of offers) {
    const add = (level, code, msg) => out.get(o).push(issue(level, code, msg));
    const cat = o.category ? await get(`/sale/categories/${o.category}`) : null;
    if (cat && !cat.ok) {
      add('error', 'category', cat.error.status === 404 ? `kategoria ${o.category} nie istnieje (liście znajdziesz: node allegro.mjs categories)` : `kategoria ${o.category}: ${cat.error.message}`);
    }
    if (cat?.ok) await checkCategory(o, cat.data, add);
    await checkSettings(o, add); // nazwy cennika i polityk sprawdzamy zawsze, także przy złej kategorii
  }
  return out;
}

/**
 * Pełny check wybranych ofert.
 * @returns {{byOffer: Map<object, object[]>, global: object[], errors: number, warnings: number}}
 */
export async function runChecks(project, selected, { ocr = null, api = null } = {}) {
  const global = [
    ...project.defaults.issues,
    ...project.library.errors.map((m) => issue('error', 'library', m)),
  ];
  const byOffer = new Map(selected.map((o) => [o, checkOffer(o, project)]));
  const dupes = checkDuplicates(project.offers, project);
  for (const o of selected) byOffer.get(o).push(...dupes.get(o));
  if (ocr) {
    const r = await checkOcr(selected, project, ocr);
    for (const o of selected) byOffer.get(o).push(...r.get(o));
  }
  if (api) {
    const r = await checkOnline(selected, api, { defaults: project.defaults.data });
    global.push(...r.global);
    for (const o of selected) byOffer.get(o).push(...r.get(o));
  }
  const all = [...global, ...[...byOffer.values()].flat()];
  return {
    byOffer,
    global,
    errors: all.filter((x) => x.level === 'error').length,
    warnings: all.filter((x) => x.level === 'warning').length,
  };
}
