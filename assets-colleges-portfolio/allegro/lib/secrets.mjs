// Tokeny w .secrets/tokens.<env>.json (katalog 0700, plik 0600) i czyszczenie sekretów z komunikatów.
import fs from 'node:fs';
import path from 'node:path';
import { writeJson } from './util.mjs';

const registered = new Set();

/** Zapamiętuje wartość, która nigdy nie może trafić do logów ani komunikatów błędów. */
export function registerSecret(value) {
  if (typeof value === 'string' && value.length >= 6) registered.add(value);
}

/** Usuwa tokeny i sekrety z tekstu (komunikaty błędów, logi zapytań). */
export function redact(input) {
  let s = String(input);
  for (const secret of [...registered].sort((a, b) => b.length - a.length)) s = s.split(secret).join('***');
  s = s.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 ***');
  s = s.replace(/("?(?:access_token|refresh_token|device_code|client_secret|id_token)"?\s*[:=]\s*"?)[^"&\s,}]+/gi, '$1***');
  s = s.replace(/eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+/g, '***');
  return s;
}

export const tokenFile = (ctx, env = ctx.env) => path.join(ctx.secretsDir, `tokens.${env}.json`);

export function ensureSecretsDir(ctx) {
  fs.mkdirSync(ctx.secretsDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(ctx.secretsDir, 0o700);
}

export function loadTokens(ctx, env = ctx.env) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(tokenFile(ctx, env), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new Error(`${path.relative(ctx.root, tokenFile(ctx, env))}: ${e.message}`);
  }
  registerSecret(data.access_token);
  registerSecret(data.refresh_token);
  return data;
}

/** Zapis tokenów od razu po otrzymaniu (refresh token jest jednorazowy). */
export function saveTokens(ctx, tokens, env = ctx.env) {
  registerSecret(tokens.access_token);
  registerSecret(tokens.refresh_token);
  ensureSecretsDir(ctx);
  writeJson(tokenFile(ctx, env), tokens, { mode: 0o600 });
}

/** Odpowiedź /auth/oauth/token → rekord do zapisu. */
export function tokenRecord(data, env, now = Date.now()) {
  if (!data?.access_token || !data?.refresh_token) throw new Error('odpowiedź serwera autoryzacji nie zawiera tokenów');
  return {
    env,
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    token_type: data.token_type ?? 'bearer',
    scope: data.scope ?? null,
    expires_at: now + (Number(data.expires_in) || 43199) * 1000,
    obtained_at: new Date(now).toISOString(),
  };
}

export function credentialsFor(env, source = process.env) {
  const prefix = env === 'production' ? 'ALLEGRO_PROD' : 'ALLEGRO_SANDBOX';
  const clientId = source[`${prefix}_CLIENT_ID`]?.trim() || null;
  const clientSecret = source[`${prefix}_CLIENT_SECRET`]?.trim() || null;
  // Każdą wartość „sekretną” ze środowiska czyścimy z komunikatów, także pod innymi nazwami kluczy.
  for (const [k, v] of Object.entries(source)) if (/SECRET|TOKEN|PASSWORD/i.test(k)) registerSecret(v);
  // Klucze o innych nazwach (np. ALLEGRO-API-CLIENT-ID) — tylko do podpowiedzi, nigdy nie zgadujemy środowiska.
  const otherKeys = Object.keys(source).filter((k) => /ALLEGRO/i.test(k) && /CLIENT[-_]?(ID|SECRET)/i.test(k) && !k.startsWith(`${prefix}_`));
  return { clientId, clientSecret, prefix, otherKeys };
}

export function requireCredentials(creds) {
  if (!creds.clientId || !creds.clientSecret) {
    const other = creds.otherKeys?.length
      ? ` W .env są klucze ${creds.otherKeys.join(', ')} — zmień ich nazwy na ${creds.prefix}_CLIENT_ID i ${creds.prefix}_CLIENT_SECRET, jeśli to dane aplikacji z tego środowiska (sandbox i produkcja mają osobne rejestracje).`
      : '';
    throw new Error(`brak ${creds.prefix}_CLIENT_ID / ${creds.prefix}_CLIENT_SECRET w .env (wzór: .env.example).${other}`);
  }
  const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64');
  registerSecret(basic);
  return `Basic ${basic}`;
}
