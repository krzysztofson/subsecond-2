// Stan wysyłek: state/<env>.json, ostatnio wysłane payloady, cache zdjęć i parametrów kategorii.
import path from 'node:path';
import { readJson, writeJson } from './util.mjs';

export const statePath = (ctx, env = ctx.env) => path.join(ctx.stateDir, `${env}.json`);
/** state/<env>.json: { "<slug>": { offerId, payloadHash, status, validationErrors, validation, pushedAt } } */
export const loadState = (ctx, env = ctx.env) => readJson(statePath(ctx, env), {});
export const saveState = (ctx, state, env = ctx.env) => writeJson(statePath(ctx, env), state);

/** Ostatni wysłany payload (do liczenia różnic przy PATCH). */
export const sentPath = (ctx, slug, env = ctx.env) => path.join(ctx.stateDir, `sent.${env}`, `${slug}.json`);
export const loadSent = (ctx, slug, env = ctx.env) => readJson(sentPath(ctx, slug, env), null);
export const saveSent = (ctx, slug, payload, env = ctx.env) => writeJson(sentPath(ctx, slug, env), payload);

/** state/images.<env>.json: { "<sha256 pliku>": { url, expiresAt, usedBy: [slug], file, uploadedAt } } */
export const imageCachePath = (ctx, env = ctx.env) => path.join(ctx.stateDir, `images.${env}.json`);
export const loadImageCache = (ctx, env = ctx.env) => readJson(imageCachePath(ctx, env), {});
export const saveImageCache = (ctx, cache, env = ctx.env) => writeJson(imageCachePath(ctx, env), cache);

/** Zdjęcie użyte w ofercie nie wygasa; nieużyte — gdy do expiresAt zostało mniej niż godzina. */
export function imageUsable(entry, now = Date.now()) {
  if (!entry?.url) return false;
  if (entry.usedBy?.length) return true;
  const exp = Date.parse(entry.expiresAt ?? '');
  return Number.isFinite(exp) && exp - now > 60 * 60 * 1000;
}

/** state/params.<env>.json: { "<categoryId>": { fetchedAt, parameters: [...] } } — pozwala budować ID offline. */
export const paramsCachePath = (ctx, env = ctx.env) => path.join(ctx.stateDir, `params.${env}.json`);
export const loadParamsCache = (ctx, env = ctx.env) => readJson(paramsCachePath(ctx, env), {});
export const saveParamsCache = (ctx, cache, env = ctx.env) => writeJson(paramsCachePath(ctx, env), cache);
