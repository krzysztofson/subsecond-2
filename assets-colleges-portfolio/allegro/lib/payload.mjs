// Budowa payloadu POST /sale/product-offers, hash treści i różnice do PATCH.
import { centsToAmount, deepEqual, sha256, stableStringify } from './util.mjs';

/** Znacznik obrazu, który jeszcze nie ma adresu w Allegro (podmieniany przy push). */
export const LOCAL_IMAGE = 'local-image:';
const localImage = (id) => `${LOCAL_IMAGE}${id}`;
/** Typowa długość adresu https://a.allegroimg.com/original/… — do szacowania rozmiaru opisu. */
const URL_PLACEHOLDER = `https://a.allegroimg.com/original/${'0'.repeat(46)}`;

export const MAX_DESCRIPTION_BYTES = 40000;

function normalizeTaxRate(rate) {
  return /^\d+(\.\d+)?$/.test(rate ?? '') ? Number(rate).toFixed(2) : rate;
}

/**
 * Payload „logiczny”: parametry po nazwach, obrazy jako local-image:<id>.
 * Ten sam dla sandboksa i produkcji — z niego liczony jest payloadHash.
 */
export function buildLogicalPayload(offer, library = { entries: {} }) {
  const description = {
    sections: offer.sections.map((s) => ({
      items: s.items.map((it) => (it.type === 'TEXT' ? { type: 'TEXT', content: it.html } : { type: 'IMAGE', url: localImage(it.id) })),
    })),
  };
  const afterSalesServices = {
    impliedWarranty: { name: offer.impliedWarranty },
    returnPolicy: { name: offer.returnPolicy },
  };
  if (offer.warranty) afterSalesServices.warranty = { name: offer.warranty };
  const payload = {
    name: offer.title,
    category: { id: offer.category },
    parameters: Object.entries(offer.params).map(([name, values]) => ({ name, values })),
    images: offer.gallery.map(localImage),
    description,
    sellingMode: {
      format: 'BUY_NOW',
      price: { amount: offer.priceGrossCents === null ? null : centsToAmount(offer.priceGrossCents), currency: 'PLN' },
    },
    stock: { available: offer.stock, unit: 'UNIT' },
    delivery: { handlingTime: offer.handlingTime, shippingRates: { name: offer.shippingRate } },
    afterSalesServices,
    payments: { invoice: offer.invoice },
    taxSettings: { subject: offer.taxSubject, rates: [{ rate: normalizeTaxRate(offer.taxRate), countryCode: 'PL' }] },
    publication: { status: 'INACTIVE' },
    external: { id: offer.slug },
    language: offer.language,
    location: offer.location,
  };
  if (offer.messageToSeller) {
    // hint to wg API podpowiedź dla trybu REQUIRED — przy OPTIONAL/HIDDEN go nie wysyłamy (zostaje w pliku)
    const { mode, hint } = offer.messageToSeller;
    payload.messageToSellerSettings = mode === 'REQUIRED' && hint ? { mode, hint } : { mode };
  }
  const aiImages = offer.gallery.filter((id) => library.entries[id]?.ai === true);
  if (aiImages.length) payload.aiCoCreatedContent = { images: aiImages.map((id) => ({ url: localImage(id) })) };
  return payload;
}

/** Hash treści bez obrazów (adresy obrazów różnią się między sandboksem a produkcją). */
export function payloadHash(logical) {
  const p = structuredClone(logical);
  delete p.images;
  delete p.aiCoCreatedContent;
  for (const s of p.description?.sections ?? []) {
    for (const it of s.items) if (it.type === 'IMAGE') delete it.url;
  }
  return sha256(stableStringify(p));
}

/** Rozmiar opisu w bajtach (JSON sekcji, adresy obrazów oszacowane). */
export function descriptionBytes(description) {
  const json = JSON.stringify(description, (key, value) =>
    key === 'url' && typeof value === 'string' && value.startsWith(LOCAL_IMAGE) ? URL_PLACEHOLDER : value,
  );
  return Buffer.byteLength(json, 'utf8');
}

const norm = (s) => String(s).normalize('NFC').trim().toLowerCase();

function parseNumber(v) {
  const s = String(v).trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? s : null;
}

/**
 * Nazwy parametrów → ID według GET /sale/categories/{id}/parameters.
 * @param {Record<string,string[]>} params
 * @param {object[]} defs lista parameters z API
 */
export function resolveParameters(params, defs) {
  const errors = [];
  const warnings = [];
  const parameters = [];
  const byName = new Map(defs.map((d) => [norm(d.name), d]));
  const given = new Set();
  for (const [name, values] of Object.entries(params)) {
    const def = byName.get(norm(name));
    if (!def) {
      const similar = defs.filter((d) => norm(d.name).includes(norm(name).slice(0, 4))).map((d) => d.name).slice(0, 5);
      errors.push(`parametr „${name}” nie istnieje w tej kategorii${similar.length ? ` (podobne: ${similar.join(', ')})` : ''}`);
      continue;
    }
    given.add(def.id);
    const r = def.restrictions ?? {};
    if (def.type === 'dictionary') {
      if (values.length > 1 && !r.multipleChoices) errors.push(`parametr „${def.name}” przyjmuje jedną wartość (podano ${values.length})`);
      const valuesIds = [];
      const custom = [];
      for (const v of values) {
        const hit = (def.dictionary ?? []).find((d) => norm(d.value) === norm(v));
        if (hit) valuesIds.push(hit.id);
        else if (def.options?.customValuesEnabled && def.options?.ambiguousValueId) {
          custom.push(v);
          warnings.push(`parametr „${def.name}”: „${v}” spoza słownika — zostanie wysłany jako wartość własna`);
        } else {
          const sample = (def.dictionary ?? []).slice(0, 12).map((d) => d.value).join(', ');
          errors.push(`parametr „${def.name}”: wartość „${v}” nie pasuje do słownika (np.: ${sample}${def.dictionary?.length > 12 ? ', …' : ''})`);
        }
      }
      if (custom.length) parameters.push({ id: def.id, valuesIds: [...valuesIds, def.options.ambiguousValueId], values: custom });
      else parameters.push({ id: def.id, valuesIds });
    } else if (def.type === 'integer' || def.type === 'float') {
      if (r.range) {
        const parts = values.length === 1 ? values[0].split(/\s*[-–]\s*/) : values;
        const [from, to] = parts.map(parseNumber);
        if (parts.length !== 2 || from === null || to === null) errors.push(`parametr „${def.name}” jest zakresem — podaj „od-do” albo [od, do]`);
        else parameters.push({ id: def.id, rangeValue: { from, to } });
        continue;
      }
      if (values.length > 1) errors.push(`parametr „${def.name}” przyjmuje jedną wartość`);
      const out = [];
      for (const v of values) {
        const n = parseNumber(v);
        if (n === null || (def.type === 'integer' && n.includes('.'))) errors.push(`parametr „${def.name}”: „${v}” nie jest liczbą${def.type === 'integer' ? ' całkowitą' : ''}`);
        else {
          if (r.min !== undefined && Number(n) < r.min) errors.push(`parametr „${def.name}”: ${n} < min ${r.min}`);
          if (r.max !== undefined && Number(n) > r.max) errors.push(`parametr „${def.name}”: ${n} > max ${r.max}`);
          out.push(n);
        }
      }
      parameters.push({ id: def.id, values: out });
    } else {
      const allowed = r.allowedNumberOfValues ?? 1;
      if (values.length > allowed) errors.push(`parametr „${def.name}” przyjmuje maks. ${allowed} wartości (podano ${values.length})`);
      for (const v of values) {
        if (r.maxLength && [...v].length > r.maxLength) errors.push(`parametr „${def.name}”: wartość dłuższa niż ${r.maxLength} znaków`);
      }
      parameters.push({ id: def.id, values });
    }
  }
  for (const def of defs) {
    if (def.required && !given.has(def.id) && requirementApplies(def, parameters)) {
      const hint = def.type === 'dictionary' ? ` (np.: ${(def.dictionary ?? []).slice(0, 8).map((d) => d.value).join(', ')})` : '';
      errors.push(`brak wymaganego parametru „${def.name}”${hint}`);
    }
  }
  return { parameters, errors, warnings };
}

/**
 * requiredIf (CategoryParameterRequirementConditions): parametr jest wymagany tylko, gdy spełnione są
 * wszystkie warunki — parametersWithValue (inny parametr ma jedną z oneOfValueIds) i parametersWithoutValue
 * (inny parametr nie ma żadnej wartości). Bez requiredIf decyduje sama flaga required.
 */
export function requirementApplies(def, parameters) {
  const cond = def.requiredIf;
  if (!cond) return true;
  const byId = new Map(parameters.map((p) => [p.id, p]));
  const withValue = (cond.parametersWithValue ?? []).every((c) => (byId.get(c.id)?.valuesIds ?? []).some((v) => (c.oneOfValueIds ?? []).includes(v)));
  const withoutValue = (cond.parametersWithoutValue ?? []).every((c) => {
    const p = byId.get(c.id);
    return !p || (!p.values?.length && !p.valuesIds?.length && !p.rangeValue);
  });
  return withValue && withoutValue;
}

/**
 * Payload gotowy do API: adresy obrazów i ID parametrów.
 * @param {object} logical
 * @param {{imageUrls: Map<string,string>|Record<string,string>, paramDefs?: object[]|null}} opts
 */
export function resolvePayload(logical, { imageUrls, paramDefs = null, gpsr = null }) {
  const urls = imageUrls instanceof Map ? imageUrls : new Map(Object.entries(imageUrls ?? {}));
  const unresolved = new Set();
  const swap = (u) => {
    if (typeof u !== 'string' || !u.startsWith(LOCAL_IMAGE)) return u;
    const id = u.slice(LOCAL_IMAGE.length);
    if (urls.has(id)) return urls.get(id);
    unresolved.add(id);
    return u;
  };
  const p = structuredClone(logical);
  p.images = p.images.map(swap);
  for (const s of p.description.sections) for (const it of s.items) if (it.type === 'IMAGE') it.url = swap(it.url);
  if (p.aiCoCreatedContent) p.aiCoCreatedContent.images = p.aiCoCreatedContent.images.map((x) => ({ url: swap(x.url) }));
  let paramResult = { errors: [], warnings: [] };
  if (paramDefs) {
    paramResult = resolveParameters(Object.fromEntries(logical.parameters.map((x) => [x.name, x.values])), paramDefs);
    // Parametry opisujące produkt (options.describesProduct) Allegro przyjmuje tylko w productSet[].product
    // (błąd ParameterCategoryException „nie powinien być wskazany w sekcji offer”).
    const describes = new Set(paramDefs.filter((d) => d.options?.describesProduct).map((d) => d.id));
    const productParams = paramResult.parameters.filter((x) => describes.has(x.id));
    p.parameters = paramResult.parameters.filter((x) => !describes.has(x.id));
    if (productParams.length) {
      const nazwa = paramDefs.find((d) => d.name === 'Nazwa' && describes.has(d.id));
      const name = productParams.find((x) => x.id === nazwa?.id)?.values?.[0] ?? p.name;
      p.productSet = [{ product: { name, category: { id: p.category.id }, parameters: productParams, images: p.images } }];
      if (gpsr?.producerId) p.productSet[0].responsibleProducer = { type: 'ID', id: gpsr.producerId };
      if (gpsr?.safety) p.productSet[0].safetyInformation = gpsr.safety === 'NO_SAFETY_INFORMATION' ? { type: 'NO_SAFETY_INFORMATION' } : { type: 'TEXT', description: gpsr.safety };
    }
  }
  return { payload: p, unresolvedImages: [...unresolved], paramErrors: paramResult.errors, paramWarnings: paramResult.warnings };
}

/**
 * Różnice do PATCH: tylko zmienione pola najwyższego poziomu; images i description zawsze razem.
 * Pole publication nie jest nigdy wysyłane przez push (status zmieniają activate/end).
 */
export function diffPayload(prev, next) {
  const patch = {};
  const keys = new Set([...Object.keys(prev ?? {}), ...Object.keys(next)]);
  for (const key of keys) {
    if (key === 'publication') continue;
    if (deepEqual(prev?.[key], next[key])) continue;
    if (next[key] !== undefined) patch[key] = next[key];
    else if (key === 'messageToSellerSettings') patch[key] = { mode: 'OPTIONAL' }; // usunięte z pliku → domyślne
    else patch[key] = null; // verify in sandbox: czy API przyjmuje null jako „usuń”
  }
  if ('images' in patch || 'description' in patch || 'aiCoCreatedContent' in patch) {
    patch.images = next.images;
    patch.description = next.description;
    if (next.aiCoCreatedContent) patch.aiCoCreatedContent = next.aiCoCreatedContent;
  }
  return patch;
}
