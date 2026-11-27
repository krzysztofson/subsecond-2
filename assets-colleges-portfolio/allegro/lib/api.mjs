// Klient REST Allegro: nagłówki, odświeżanie tokena, 429 z wycofaniem, błędy bez sekretów.
import { credentialsFor, loadTokens, redact, requireCredentials, saveTokens, tokenRecord } from './secrets.mjs';
import { sleep } from './util.mjs';

export const MEDIA = 'application/vnd.allegro.public.v1+json';
export const DEFAULT_USER_AGENT = 'subsecond-oferty/1.0.0 (+https://subsecond.app/allegro-api)';

export class ApiError extends Error {
  constructor({ method, url, status, data }) {
    super(redact(`${method} ${shortUrl(url)} → HTTP ${status}${formatErrors(data)}`));
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function shortUrl(url) {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

/** Błędy Allegro {errors:[{code, message, userMessage, path}]} → czytelne linie. */
export function formatErrors(data) {
  const list = data?.errors;
  if (Array.isArray(list) && list.length) {
    return list.map((e) => `\n  • ${e.code ? `[${e.code}] ` : ''}${e.userMessage || e.message || ''}${e.path ? ` (${e.path})` : ''}`).join('');
  }
  if (data?.error) return `: ${data.error}${data.error_description ? ` — ${data.error_description}` : ''}`;
  if (typeof data === 'string' && data.trim()) return `: ${data.trim().slice(0, 300)}`;
  return '';
}

/** Retry-After w ms (sekundy albo data HTTP). */
export function retryAfterMs(headers) {
  const v = headers?.get?.('retry-after');
  if (!v) return null;
  if (/^\d+$/.test(v.trim())) return Number(v) * 1000;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : Math.max(0, t - Date.now());
}

async function readBody(res) {
  const text = await res.text();
  if (!text) return null;
  const type = res.headers.get('content-type') ?? '';
  if (type.includes('json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function buildUrl(hosts, pathOrUrl, host, query) {
  const url = new URL(/^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${hosts[host]}${pathOrUrl}`);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v === undefined || v === null) continue;
    for (const item of Array.isArray(v) ? v : [v]) url.searchParams.append(k, String(item));
  }
  return url.toString();
}

/**
 * @param {object} opts
 * @param {object} opts.ctx kontekst (env, hosts, secretsDir)
 * @param {Function} [opts.fetchImpl] fetch (w testach mock)
 * @param {object} [opts.env] źródło zmiennych środowiskowych
 */
export function createApi({ ctx, fetchImpl = globalThis.fetch, env = process.env, log = () => {}, verbose = false, sleepImpl = sleep, now = () => Date.now() }) {
  const userAgent = env.ALLEGRO_USER_AGENT?.trim() || DEFAULT_USER_AGENT;
  const credentials = credentialsFor(ctx.env, env);
  let tokens = null;

  const loginHint = `uruchom: node allegro.mjs auth --env ${ctx.env}`;

  async function refresh() {
    tokens ??= loadTokens(ctx);
    if (!tokens?.refresh_token) throw new Error(`brak tokenów dla ${ctx.env} — ${loginHint}`);
    const authorization = requireCredentials(credentials);
    const res = await fetchImpl(`${ctx.hosts.auth}/auth/oauth/token`, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': userAgent },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token }).toString(),
    });
    const data = await readBody(res);
    if (!res.ok) throw new Error(redact(`odświeżenie tokena nie powiodło się (HTTP ${res.status}${formatErrors(data)}) — ${loginHint}`));
    tokens = tokenRecord(data, ctx.env, now());
    saveTokens(ctx, tokens); // nowy refresh token zapisany od razu — stary przestaje działać
    if (verbose) log('token odświeżony');
  }

  async function accessToken() {
    tokens ??= loadTokens(ctx);
    if (!tokens) throw new Error(`brak tokenów dla ${ctx.env} — ${loginHint}`);
    if (tokens.expires_at - now() < 5 * 60 * 1000) await refresh();
    return tokens.access_token;
  }

  /**
   * @param {string} method
   * @param {string} pathOrUrl ścieżka (np. /sale/offers) albo pełny URL
   * @param {{query?:object, json?:any, body?:any, contentType?:string, host?:'api'|'upload', redirect?:string}} [o]
   */
  async function request(method, pathOrUrl, { query, json, body, contentType, host = 'api', redirect = 'follow' } = {}) {
    const url = buildUrl(ctx.hosts, pathOrUrl, host, query);
    let attempt = 0;
    let refreshed = false;
    for (;;) {
      const headers = { Accept: MEDIA, 'Accept-Language': 'pl-PL', 'User-Agent': userAgent, Authorization: `Bearer ${await accessToken()}` };
      let payload;
      if (json !== undefined) {
        headers['Content-Type'] = MEDIA;
        payload = JSON.stringify(json);
      } else if (body !== undefined) {
        headers['Content-Type'] = contentType;
        payload = body;
      }
      const started = now();
      const res = await fetchImpl(url, { method, headers, body: payload, redirect });
      if (verbose) log(redact(`${method} ${url} → ${res.status} (${now() - started} ms)`));
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        await res.text().catch(() => {});
        await refresh();
        continue;
      }
      if (res.status === 429 && attempt < 6) {
        const wait = retryAfterMs(res.headers) ?? Math.min(60, 2 ** attempt) * 1000;
        log(`HTTP 429 (limit zapytań) — ponawiam za ${Math.ceil(wait / 1000)} s`);
        attempt++;
        await res.text().catch(() => {});
        await sleepImpl(wait);
        continue;
      }
      if (method === 'GET' && [502, 503, 504].includes(res.status) && attempt < 3) {
        attempt++;
        await res.text().catch(() => {});
        await sleepImpl(1000 * 2 ** attempt);
        continue;
      }
      const data = await readBody(res);
      if (res.status >= 400) throw new ApiError({ method, url, status: res.status, data });
      return { status: res.status, headers: res.headers, data, url };
    }
  }

  return {
    env: ctx.env,
    hosts: ctx.hosts,
    userAgent,
    request,
    get: (p, o) => request('GET', p, o),
    post: (p, o) => request('POST', p, o),
    patch: (p, o) => request('PATCH', p, o),
    refresh,
    hasTokens: () => Boolean(tokens ?? loadTokens(ctx)),
  };
}
