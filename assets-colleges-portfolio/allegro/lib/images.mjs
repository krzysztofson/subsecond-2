// Grafiki: metadane z grafiki/library.json, rozpoznawanie formatu i wymiarów z nagłówka pliku.
import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './util.mjs';

export const IMAGE_KINDS = ['thumb', 'portfolio', 'social', 'number', 'process'];
export const LIMITS = { minLongSide: 500, maxSide: 2560, maxMegapixels: 26, maxGallery: 16 };

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Format i wymiary z nagłówka JPEG/PNG. Zwraca {format, width, height} albo {format:null}. */
export function sniffImage(buf) {
  if (buf.length >= 24 && buf.subarray(0, 8).equals(PNG_SIG) && buf.toString('ascii', 12, 16) === 'IHDR') {
    return { format: 'png', mime: 'image/png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let pos = 2;
    while (pos + 4 <= buf.length) {
      if (buf[pos] !== 0xff) {
        pos++;
        continue;
      }
      let marker = buf[pos + 1];
      while (marker === 0xff && pos + 2 < buf.length) {
        pos++;
        marker = buf[pos + 1];
      }
      pos += 2;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (marker === 0xd9 || marker === 0xda) break;
      if (pos + 2 > buf.length) break;
      const len = buf.readUInt16BE(pos);
      const isSOF = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSOF && pos + 7 <= buf.length) {
        return { format: 'jpeg', mime: 'image/jpeg', height: buf.readUInt16BE(pos + 3), width: buf.readUInt16BE(pos + 5) };
      }
      pos += len;
    }
    return { format: 'jpeg', mime: 'image/jpeg', width: null, height: null };
  }
  return { format: null };
}

/**
 * Ładuje i waliduje grafiki/library.json.
 * errors — problemy całego pliku; entryErrors[id] — problemy pojedynczych wpisów
 * (zgłaszane przy ofertach, które używają danej grafiki).
 */
export function loadLibrary(grafikiDir) {
  const file = path.join(grafikiDir, 'library.json');
  const errors = [];
  const entryErrors = {};
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(e.code === 'ENOENT' ? 'brak pliku grafiki/library.json' : `grafiki/library.json: ${e.message}`);
    return { file, entries: {}, errors, entryErrors };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push('grafiki/library.json: oczekiwano obiektu { "<id>": {...} }');
    return { file, entries: {}, errors, entryErrors };
  }
  for (const [id, e] of Object.entries(raw)) {
    const list = [];
    if (!e || typeof e !== 'object') list.push('wpis musi być obiektem');
    else {
      if (typeof e.file !== 'string' || !e.file) list.push('brak pola "file"');
      else if (e.file !== `out/${id}.jpg` && e.file !== `out/${id}.png`) list.push(`"file" powinno być out/${id}.jpg (jest ${e.file})`);
      if (typeof e.alt !== 'string' || !e.alt.trim()) list.push('brak opisu "alt"');
      if (typeof e.thumbSafe !== 'boolean') list.push('"thumbSafe" musi być true albo false');
      if (typeof e.ai !== 'boolean') list.push('"ai" musi być true albo false');
      if (!IMAGE_KINDS.includes(e.kind)) list.push(`"kind" musi być jednym z: ${IMAGE_KINDS.join(', ')}`);
    }
    if (list.length) entryErrors[id] = list;
  }
  return { file, entries: raw, errors, entryErrors };
}

const infoCache = new Map();

/** Informacje o pliku grafiki: ścieżka, format, wymiary, hash, rozmiar. */
export function imageInfo(grafikiDir, library, id) {
  const meta = library.entries[id] ?? null;
  const rel = meta?.file ?? `out/${id}.jpg`;
  const abs = path.join(grafikiDir, rel);
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return { id, meta, rel, abs, exists: false };
  }
  const key = `${abs}:${stat.size}:${stat.mtimeMs}`;
  if (!infoCache.has(key)) {
    const buf = fs.readFileSync(abs);
    infoCache.set(key, { ...sniffImage(buf), hash: sha256(buf), size: buf.length });
  }
  return { id, meta, rel, abs, exists: true, ...infoCache.get(key) };
}
