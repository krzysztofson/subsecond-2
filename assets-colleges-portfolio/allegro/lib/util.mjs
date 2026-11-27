// Wspólne narzędzia: hashe, pieniądze, zapis JSON, kolory, pytania do użytkownika.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** JSON z posortowanymi kluczami — stabilny wejściowy tekst do hashy. */
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function deepEqual(a, b) {
  return stableStringify(a) === stableStringify(b);
}

/** round2 dla liczb zmiennoprzecinkowych (tylko do prezentacji). */
export function round2(x) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

/**
 * Parsuje kwotę ("1500", "1500.5", "1 500,00") na grosze (liczba całkowita).
 * Zwraca null, gdy zapis jest niepoprawny albo ma więcej niż 2 miejsca po przecinku.
 */
export function parseMoney(input) {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[\s ]/g, '').replace(',', '.');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/**
 * Brutto z netto: round2(netto × (1 + vat/100)) liczone dokładnie na groszach
 * (zaokrąglenie połówek w górę), bez błędów zmiennoprzecinkowych.
 */
export function grossFromNetCents(netCents, vatPercent) {
  return Math.floor((netCents * (100 + vatPercent) + 50) / 100);
}

export const centsToAmount = (cents) => (cents / 100).toFixed(2);

export function formatPLN(cents) {
  const [int, dec] = centsToAmount(cents).split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${dec} zł`;
}

export function readJson(file, fallback) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${file}: niepoprawny JSON (${e.message})`);
  }
}

/** Atomowy zapis JSON (plik tymczasowy + rename). */
export function writeJson(file, data, { mode = 0o644 } = {}) {
  writeFileAtomic(file, `${JSON.stringify(data, null, 2)}\n`, { mode });
}

export function writeFileAtomic(file, content, { mode = 0o644 } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, { mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, file);
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const useColor = () => Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const wrap = (code) => (s) => (useColor() ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const color = {
  red: wrap('31'),
  green: wrap('32'),
  yellow: wrap('33'),
  blue: wrap('34'),
  gray: wrap('90'),
  bold: wrap('1'),
};

/** Pytanie tak/nie. Bez terminala (np. w CI) zwraca false. */
export async function confirmPrompt(question) {
  if (!process.stdin.isTTY) return false;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`${question} [t/N] `)).trim().toLowerCase();
    return ['t', 'tak', 'y', 'yes'].includes(answer);
  } finally {
    rl.close();
  }
}

/** Liczba znaków (code points), nie jednostek UTF-16. */
export const charLength = (s) => [...s].length;

export function plural(n, one, few, many) {
  if (n === 1) return `${n} ${one}`;
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}

export function humanBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} kB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
