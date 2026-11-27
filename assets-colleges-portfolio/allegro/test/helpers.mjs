// Wspólne narzędzia testów: kopie fixtures w katalogu tymczasowym, mock fetch, syntetyczne obrazy.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.dirname(TEST_DIR);
export const FIXTURES = path.join(TEST_DIR, 'fixtures');

/** Kopia fixtures/<name> w katalogu tymczasowym (bez state/ i build/). */
export function tmpProject(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `allegro-${name}-`));
  fs.cpSync(path.join(FIXTURES, name), dir, {
    recursive: true,
    filter: (src) => !/[/\\](state|build)([/\\]|$)/.test(path.relative(FIXTURES, src)),
  });
  return dir;
}

/** Zbiera wyjście CLI zamiast drukować. */
export function capture() {
  const out = [];
  const err = [];
  return { out, err, log: (s = '') => out.push(String(s)), error: (s = '') => err.push(String(s)), text: () => [...out, ...err].join('\n') };
}

/**
 * Mock fetch: lista tras {method, path (string|RegExp), reply (obiekt albo funkcja)}.
 * Trasa z `times` jest zużywana po tylu wywołaniach. Nieznane zapytanie → wyjątek.
 */
export function mockFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const call = { method, url: u, headers: init.headers ?? {}, body: init.body, redirect: init.redirect };
    calls.push(call);
    for (const r of routes) {
      if (r.method !== method) continue;
      const hit = typeof r.path === 'string' ? r.path === u.pathname : r.path.test(u.pathname);
      if (!hit) continue;
      if (r.times !== undefined) {
        if (r.times <= 0) continue;
        r.times--;
      }
      const out = typeof r.reply === 'function' ? await r.reply(call) : r.reply;
      const body = out.json === undefined ? (out.text ?? null) : JSON.stringify(out.json);
      return new Response(body, {
        status: out.status ?? 200,
        headers: { 'content-type': out.json === undefined ? 'text/plain' : 'application/vnd.allegro.public.v1+json', ...(out.headers ?? {}) },
      });
    }
    throw new Error(`mock: nieoczekiwane zapytanie ${method} ${u}`);
  };
  return { fetchImpl, calls };
}

/** Minimalny nagłówek JPEG (SOI + APP0 + SOF0) o zadanych wymiarach — wystarcza do sniffImage. */
export function fakeJpeg(width, height) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

/** Minimalny nagłówek PNG (sygnatura + IHDR). */
export function fakePng(width, height) {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

/** Testowe tokeny (fałszywe wartości) ważne przez godzinę. */
export function writeFakeTokens(dir, env = 'sandbox', overrides = {}) {
  const secrets = path.join(dir, '.secrets');
  fs.mkdirSync(secrets, { recursive: true, mode: 0o700 });
  fs.writeFileSync(
    path.join(secrets, `tokens.${env}.json`),
    JSON.stringify({ env, access_token: 'test-access-token-1', refresh_token: 'test-refresh-token-1', expires_at: Date.now() + 3600e3, ...overrides }),
    { mode: 0o600 },
  );
}

export const TEST_ENV = {
  ALLEGRO_SANDBOX_CLIENT_ID: 'test-client-id',
  ALLEGRO_SANDBOX_CLIENT_SECRET: 'test-client-secret-value',
  ALLEGRO_PROD_CLIENT_ID: 'test-prod-client-id',
  ALLEGRO_PROD_CLIENT_SECRET: 'test-prod-client-secret',
  ALLEGRO_USER_AGENT: 'subsecond-oferty-test/1.0',
};

export const noSleep = async () => {};
