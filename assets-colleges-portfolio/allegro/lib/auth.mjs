// Logowanie OAuth device flow (https://developer.allegro.pl/tutorials/uwierzytelnianie-i-autoryzacja-zlq9e75GdIR).
import { credentialsFor, redact, registerSecret, requireCredentials, saveTokens, tokenRecord } from './secrets.mjs';
import { DEFAULT_USER_AGENT, formatErrors } from './api.mjs';
import { sleep } from './util.mjs';

const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

async function json(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

/** XXX XXX XXX — tak Allegro zaleca pokazywać user_code. */
export const formatUserCode = (code) => String(code).replace(/(.{3})(?=.)/g, '$1 ');

/**
 * Device flow: kod dla użytkownika, potwierdzenie w przeglądarce, odpytywanie o token.
 * @returns {Promise<object>} zapisany rekord tokenów
 */
export async function deviceFlow({ ctx, fetchImpl = globalThis.fetch, env = process.env, log = console.log, sleepImpl = sleep, openUrl = () => {}, now = () => Date.now() }) {
  const creds = credentialsFor(ctx.env, env);
  const authorization = requireCredentials(creds);
  const userAgent = env.ALLEGRO_USER_AGENT?.trim() || DEFAULT_USER_AGENT;
  const headers = { Authorization: authorization, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': userAgent };

  const res = await fetchImpl(`${ctx.hosts.auth}/auth/oauth/device`, {
    method: 'POST',
    headers,
    body: new URLSearchParams({ client_id: creds.clientId }).toString(),
  });
  const device = await json(res);
  if (!res.ok || !device?.device_code) throw new Error(redact(`POST /auth/oauth/device → HTTP ${res.status}${formatErrors(device)}`));
  registerSecret(device.device_code);

  const url = device.verification_uri_complete ?? device.verification_uri;
  log(`\nZaloguj się na koncie ${ctx.env === 'sandbox' ? 'SANDBOX' : 'PRODUKCYJNYM'} i zatwierdź dostęp aplikacji:`);
  log(`  ${url}`);
  log(`  kod: ${formatUserCode(device.user_code)}\n`);
  openUrl(url);

  let interval = Math.max(1, Number(device.interval) || 5);
  const deadline = now() + (Number(device.expires_in) || 3600) * 1000;
  log('Czekam na potwierdzenie w przeglądarce…');
  while (now() < deadline) {
    await sleepImpl(interval * 1000);
    const r = await fetchImpl(`${ctx.hosts.auth}/auth/oauth/token`, {
      method: 'POST',
      headers,
      body: new URLSearchParams({ grant_type: DEVICE_GRANT, device_code: device.device_code }).toString(),
    });
    const body = await json(r);
    if (r.ok) {
      const tokens = tokenRecord(body, ctx.env, now());
      saveTokens(ctx, tokens);
      return tokens;
    }
    const error = body?.error;
    if (error === 'authorization_pending') continue;
    if (error === 'slow_down') {
      interval += 5;
      continue;
    }
    if (error === 'access_denied') throw new Error('odmówiono dostępu w przeglądarce — logowanie przerwane');
    throw new Error(redact(`logowanie nie powiodło się (HTTP ${r.status}${formatErrors(body)}) — kod mógł wygasnąć, uruchom auth ponownie`));
  }
  throw new Error('kod logowania wygasł — uruchom auth ponownie');
}
