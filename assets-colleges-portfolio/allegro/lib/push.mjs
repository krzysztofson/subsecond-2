// push: zdjęcia → oferta (POST szkic INACTIVE albo PATCH różnic) → śledzenie operacji → stan.
import fs from 'node:fs';
import path from 'node:path';
import { imageInfo } from './images.mjs';
import { buildLogicalPayload, descriptionBytes, diffPayload, payloadHash, resolvePayload } from './payload.mjs';
import { retryAfterMs } from './api.mjs';
import {
  imageUsable, loadImageCache, loadParamsCache, loadSent, loadState, saveImageCache, saveParamsCache, saveSent, saveState,
} from './state.mjs';
import { color, humanBytes, plural, sleep, writeJson } from './util.mjs';

const PARAMS_TTL = 7 * 24 * 60 * 60 * 1000;

/** Definicje parametrów kategorii z cache (tydzień) albo z API. */
export async function categoryParameters(ctx, api, categoryId, { refresh = false } = {}) {
  const cache = loadParamsCache(ctx);
  const hit = cache[categoryId];
  if (!refresh && hit && Date.now() - Date.parse(hit.fetchedAt) < PARAMS_TTL) return hit.parameters;
  const r = await api.get(`/sale/categories/${categoryId}/parameters`);
  cache[categoryId] = { fetchedAt: new Date().toISOString(), parameters: r.data.parameters ?? [] };
  saveParamsCache(ctx, cache);
  return cache[categoryId].parameters;
}

/** Czeka na zakończenie operacji (Location z POST/PATCH). 202 = w toku, 303 = gotowe. */
export async function waitForOperation(api, location, firstDelayMs, { sleepImpl = sleep, log = () => {} } = {}) {
  if (!location) return null;
  let delay = firstDelayMs ?? 1000;
  for (let i = 0; i < 90; i++) {
    await sleepImpl(delay);
    const r = await api.request('GET', location, { redirect: 'manual' });
    if (r.status === 303) return r.headers.get('location');
    if (r.status !== 202) return null;
    if (i === 2) log('  … operacja w toku');
    delay = retryAfterMs(r.headers) ?? Math.min(Math.max(delay * 1.5, 1000), 10000);
  }
  throw new Error('operacja trwa zbyt długo — sprawdź później: node allegro.mjs status');
}

const offerIdFrom = (location) => /product-offers\/([^/?#]+)/.exec(location ?? '')?.[1] ?? null;

async function createOffer(api, payload, opts) {
  const res = await api.post('/sale/product-offers', { json: payload });
  let offerId = res.data?.id ?? null;
  if (res.status === 202) {
    const location = res.headers.get('location');
    offerId ??= offerIdFrom(location);
    const done = await waitForOperation(api, location, retryAfterMs(res.headers), opts);
    offerId ??= offerIdFrom(done);
  }
  if (!offerId) throw new Error(`POST /sale/product-offers: brak ID oferty w odpowiedzi (HTTP ${res.status})`);
  return offerId;
}

/** PATCH z ponawianiem przy 409 (poprzednia edycja jeszcze trwa). */
export async function patchOffer(api, offerId, body, { sleepImpl = sleep, log = () => {} } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await api.patch(`/sale/product-offers/${offerId}`, { json: body });
      if (res.status === 202) await waitForOperation(api, res.headers.get('location'), retryAfterMs(res.headers), { sleepImpl, log });
      return res;
    } catch (e) {
      if (e.status === 409 && attempt < 6) {
        const wait = 5000 * (attempt + 1);
        log(`  409 — poprzednia edycja oferty ${offerId} jeszcze trwa, ponawiam za ${wait / 1000} s`);
        await sleepImpl(wait);
        continue;
      }
      throw e;
    }
  }
}

function printValidation(log, validation) {
  const errors = validation?.errors ?? [];
  const warnings = validation?.warnings ?? [];
  if (!errors.length && !warnings.length) {
    log(`  ${color.green('✓')} walidacja Allegro: bez błędów`);
    return;
  }
  if (errors.length) log(`  ${color.red('✗')} walidacja Allegro: ${errors.length} błędów (szkic zapisany mimo to):`);
  for (const e of errors) log(`    ${color.red('•')} ${e.code ? `[${e.code}] ` : ''}${e.userMessage || e.message}${e.path ? color.gray(` (${e.path})`) : ''}`);
  for (const w of warnings) log(`    ${color.yellow('•')} ${w.userMessage || w.message}${w.path ? color.gray(` (${w.path})`) : ''}`);
}

/** Szuka oferty po external.id (slug). */
export async function findOfferBySlug(api, slug) {
  const r = await api.get('/sale/offers', { query: { 'external.id': slug } });
  const offers = (r.data?.offers ?? []).filter((o) => (o.external?.id ?? slug) === slug);
  if (offers.length > 1) throw new Error(`kilka ofert ma external.id „${slug}”: ${offers.map((o) => o.id).join(', ')} — usuń duplikaty w panelu Allegro`);
  return offers[0] ?? null;
}

/**
 * Wysyła oferty. Zwraca liczbę niepowodzeń.
 * @param {object} o
 * @param {Map} o.checkResult wynik runChecks (bramka produkcyjna)
 * @param {Function} o.confirm pytanie tak/nie (404 w sandboksie)
 */
export async function pushOffers({ ctx, project, offers, api, checkResult, dryRun = false, force = false, skipSandbox = false, reupload = false, confirm = async () => false, log = console.log, sleepImpl = sleep }) {
  const state = loadState(ctx);
  const sandbox = ctx.env === 'production' ? loadState(ctx, 'sandbox') : null;
  const imageCache = loadImageCache(ctx);
  const opts = { sleepImpl, log };
  const plan = (s) => log(`  ${color.blue('→')} ${s}`);
  let failures = 0;

  for (const offer of offers) {
    log(`\n${color.bold(`[${ctx.env}] ${offer.slug}`)} ${color.gray(offer.name)}${dryRun ? color.yellow(' (dry-run)') : ''}`);
    if (offer.status === 'ended') {
      log('  pomijam: status ended w pliku');
      continue;
    }
    if (!offer.slug || !offer.category || offer.priceGrossCents === null) {
      log(`  ${color.red('✗')} brak sluga, kategorii albo ceny — tej oferty nie da się wysłać`);
      failures++;
      continue;
    }
    const logical = buildLogicalPayload(offer, project.library);
    const hash = payloadHash(logical);
    const errors = (checkResult?.byOffer.get(offer) ?? []).filter((i) => i.level === 'error');
    if (errors.length && !force) {
      log(`  ${color.red('✗')} odmowa: check ma ${errors.length} błędów — popraw (node allegro.mjs check ${offer.slug}) albo użyj --force`);
      failures++;
      continue;
    }
    if (errors.length) log(`  ${color.yellow('!')} check: ${errors.length} błędów — wysyłam mimo to (--force)`);
    if (ctx.env === 'production' && skipSandbox && !force) log(`  ${color.yellow('!')} bez testu w sandboksie (--skip-sandbox) — powstanie szkic INACTIVE`);
    if (ctx.env === 'production' && !force && !skipSandbox) {
      const sb = sandbox[offer.slug];
      if (!sb || sb.payloadHash !== hash || sb.validationErrors !== 0) {
        const why = !sb ? 'nie było push do sandboksa' : sb.payloadHash !== hash ? 'treść zmieniła się od ostatniego push do sandboksa' : `szkic w sandboksie ma ${sb.validationErrors} błędów walidacji`;
        log(`  ${color.red('✗')} odmowa: brak bezbłędnego szkicu w sandboksie z tym samym payloadHash (${why}). Najpierw: node allegro.mjs push ${offer.slug} --env sandbox (albo --skip-sandbox, jeśli nie masz aplikacji sandboksowej)`);
        failures++;
        continue;
      }
    }
    try {
      await pushOne({ ctx, project, offer, api, logical, hash, state, imageCache, dryRun, reupload, confirm, log, plan, opts });
    } catch (e) {
      failures++;
      log(`  ${color.red('✗')} ${e.message}`);
    }
  }
  return { failures };
}

async function uploadImages({ ctx, project, offer, api, imageCache, dryRun, reupload, log, plan }) {
  const urls = new Map();
  for (const id of offer.gallery) {
    const info = imageInfo(ctx.grafikiDir, project.library, id);
    if (!info.exists || !info.format) throw new Error(`brak poprawnego pliku grafiki „${id}” (${info.rel})`);
    const cached = imageCache[info.hash];
    if (!reupload && imageUsable(cached)) {
      urls.set(id, cached.url);
      continue;
    }
    const ai = info.meta?.ai === true;
    if (dryRun) {
      plan(`POST ${api.hosts.upload}/sale/images${ai ? '?isAiCoCreated=true' : ''} ← grafiki/${info.rel} (${info.mime}, ${humanBytes(info.size)})${cached ? ' [wygasło / ponownie]' : ''}`);
      continue;
    }
    const res = await api.request('POST', '/sale/images', {
      host: 'upload',
      body: fs.readFileSync(info.abs),
      contentType: info.mime,
      query: ai ? { isAiCoCreated: 'true' } : undefined,
    });
    if (!res.data?.location) throw new Error(`upload ${info.rel}: brak „location” w odpowiedzi`);
    imageCache[info.hash] = { url: res.data.location, expiresAt: res.data.expiresAt ?? null, usedBy: [], file: info.rel, uploadedAt: new Date().toISOString() };
    saveImageCache(ctx, imageCache);
    log(`  ${color.green('↑')} ${info.rel}`);
    urls.set(id, res.data.location);
  }
  return urls;
}

async function pushOne({ ctx, project, offer, api, logical, hash, state, imageCache, dryRun, reupload, confirm, log, plan, opts }) {
  let imageUrls = await uploadImages({ ctx, project, offer, api, imageCache, dryRun, reupload, log, plan });

  let offerId = state[offer.slug]?.offerId ?? null;
  if (!offerId) {
    if (dryRun) plan(`GET ${api.hosts.api}/sale/offers?external.id=${offer.slug} (brak offerId w state/${ctx.env}.json)`);
    else {
      const found = await findOfferBySlug(api, offer.slug);
      if (found) {
        offerId = found.id;
        log(`  znaleziono istniejącą ofertę ${offerId} po external.id`);
      }
    }
  }

  let paramDefs = null;
  if (dryRun) {
    const cached = loadParamsCache(ctx)[offer.category]?.parameters;
    if (cached) paramDefs = cached;
    else plan(`GET ${api.hosts.api}/sale/categories/${offer.category}/parameters (nazwy parametrów → ID)`);
  } else {
    paramDefs = await categoryParameters(ctx, api, offer.category);
  }
  let gpsr = null;
  if (!dryRun && (offer.responsibleProducer || offer.safetyInformation)) {
    gpsr = { safety: offer.safetyInformation };
    if (offer.responsibleProducer) {
      const list = (await api.get('/sale/responsible-producers')).data?.responsibleProducers ?? [];
      const hit = list.find((x) => x.name === offer.responsibleProducer);
      if (!hit) throw new Error(`producent odpowiedzialny „${offer.responsibleProducer}” nie istnieje (są: ${list.map((x) => x.name).join(', ') || 'brak'})`);
      gpsr.producerId = hit.id;
    }
  }
  let resolved = resolvePayload(logical, { imageUrls, paramDefs, gpsr });
  for (const w of resolved.paramWarnings) log(`  ${color.yellow('!')} ${w}`);
  if (resolved.paramErrors.length) {
    const msg = `parametry: ${resolved.paramErrors.join('; ')}`;
    if (!dryRun) throw new Error(msg);
    log(`  ${color.red('✗')} ${msg}`);
  }
  const buildFile = path.join(ctx.buildDir, ctx.env, `${offer.slug}.json`);
  writeJson(buildFile, resolved.payload);
  const size = `${humanBytes(Buffer.byteLength(JSON.stringify(resolved.payload)))}, opis ${descriptionBytes(resolved.payload.description)} B, ${plural(resolved.payload.images.length, 'zdjęcie', 'zdjęcia', 'zdjęć')}`;

  if (dryRun) {
    if (!offerId) {
      plan(`POST ${api.hosts.api}/sale/product-offers — nowy szkic INACTIVE, external.id=${offer.slug} (${size}; payload: ${ctx.rel(buildFile)})`);
      plan('GET <Location operacji> z redirect: manual — 202 w toku, 303 gotowe');
    } else {
      const prev = loadSent(ctx, offer.slug);
      const patch = prev ? diffPayload(prev, resolved.payload) : withoutPublication(resolved.payload);
      if (!Object.keys(patch).length) plan(`bez zmian względem ostatniego push (oferta ${offerId})`);
      else plan(`PATCH ${api.hosts.api}/sale/product-offers/${offerId} — pola: ${Object.keys(patch).join(', ')}`);
    }
    plan(`GET ${api.hosts.api}/sale/product-offers/{id} — status i validation.errors`);
    return;
  }

  let created = false;
  if (!offerId) {
    offerId = await createOffer(api, resolved.payload, opts);
    created = true;
    log(`  ${color.green('+')} utworzono szkic ${offerId}`);
  } else {
    const prev = loadSent(ctx, offer.slug);
    const patch = prev ? diffPayload(prev, resolved.payload) : withoutPublication(resolved.payload);
    if (!Object.keys(patch).length) log('  bez zmian w treści — tylko odświeżam status');
    else {
      try {
        await patchOffer(api, offerId, patch, opts);
        log(`  ${color.green('~')} zaktualizowano ${offerId}: ${Object.keys(patch).join(', ')}`);
      } catch (e) {
        if (e.status !== 404) throw e;
        if (ctx.env !== 'sandbox') {
          throw new Error(`oferta ${offerId} nie istnieje na produkcji (404) — sprawdź w panelu Allegro; aby utworzyć nową, usuń wpis „${offer.slug}” ze state/production.json`);
        }
        const ok = await confirm(`  Oferta ${offerId} nie istnieje w sandboksie (oferty są tam czyszczone co kwartał). Utworzyć ją od nowa?`);
        if (!ok) throw new Error(`oferta ${offerId} nie istnieje w sandboksie — pominięto (odpowiedź „nie” albo brak terminala; użyj --yes)`);
        for (const id of offer.gallery) {
          const info = imageInfo(ctx.grafikiDir, project.library, id);
          if (imageCache[info.hash]) imageCache[info.hash].usedBy = [];
        }
        imageUrls = await uploadImages({ ctx, project, offer, api, imageCache, dryRun, reupload: true, log, plan });
        resolved = resolvePayload(logical, { imageUrls, paramDefs, gpsr });
        offerId = await createOffer(api, resolved.payload, opts);
        created = true;
        log(`  ${color.green('+')} utworzono ponownie szkic ${offerId}`);
      }
    }
  }

  const current = (await api.get(`/sale/product-offers/${offerId}`)).data ?? {};
  printValidation(log, current.validation);
  const errors = current.validation?.errors ?? [];
  state[offer.slug] = {
    offerId,
    payloadHash: hash,
    status: current.publication?.status ?? (created ? 'INACTIVE' : state[offer.slug]?.status ?? null),
    validationErrors: errors.length,
    validation: errors.map((e) => e.userMessage || e.message),
    pushedAt: new Date().toISOString(),
  };
  saveState(ctx, state);
  saveSent(ctx, offer.slug, resolved.payload);
  for (const id of offer.gallery) {
    const info = imageInfo(ctx.grafikiDir, project.library, id);
    const entry = imageCache[info.hash];
    if (entry && !entry.usedBy.includes(offer.slug)) entry.usedBy.push(offer.slug);
  }
  saveImageCache(ctx, imageCache);
  if (offer.status === 'active' && state[offer.slug].status !== 'ACTIVE') {
    log(`  ${color.yellow('!')} w pliku status: active — publikacja: node allegro.mjs activate ${offer.slug} --env ${ctx.env}`);
  }
}

function withoutPublication(payload) {
  const { publication, ...rest } = payload;
  return rest;
}

/** Zmiana statusu publikacji (ACTIVE / ENDED) przez PATCH /sale/product-offers/{id}. */
export async function setPublication({ ctx, api, slug, status, log = console.log, sleepImpl = sleep }) {
  const state = loadState(ctx);
  let offerId = state[slug]?.offerId;
  if (!offerId) {
    const found = await findOfferBySlug(api, slug);
    if (!found) throw new Error(`oferta „${slug}” nie została jeszcze wysłana do ${ctx.env} — najpierw push`);
    offerId = found.id;
  }
  await patchOffer(api, offerId, { publication: { status } }, { sleepImpl, log });
  const current = (await api.get(`/sale/product-offers/${offerId}`)).data ?? {};
  const now = current.publication?.status ?? status;
  state[slug] = { ...(state[slug] ?? {}), offerId, status: now };
  saveState(ctx, state);
  return { offerId, status: now, validation: current.validation };
}
