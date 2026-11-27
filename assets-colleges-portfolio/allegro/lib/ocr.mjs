// OCR przez scripts/ocr.swift (Apple Vision), skompilowany raz do .bin/ocr; wyniki w cache po hashu obrazu.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { readJson, sha256, writeJson } from './util.mjs';

const run = promisify(execFile);
const BATCH = 16;

export async function ensureOcrBinary(ctx, log = () => {}) {
  if (process.platform !== 'darwin') throw new Error('--ocr wymaga macOS (Apple Vision)');
  const bin = path.join(ctx.binDir, 'ocr');
  const src = fs.statSync(ctx.ocrSource);
  const out = fs.statSync(bin, { throwIfNoEntry: false });
  if (!out || out.mtimeMs < src.mtimeMs) {
    log(`Kompiluję scripts/ocr.swift → .bin/ocr (swiftc -O, jednorazowo)…`);
    fs.mkdirSync(ctx.binDir, { recursive: true });
    try {
      await run('swiftc', ['-O', ctx.ocrSource, '-o', bin], { maxBuffer: 16 * 1024 * 1024 });
    } catch (e) {
      throw new Error(`kompilacja ocr.swift nie powiodła się: ${e.stderr || e.message}`);
    }
  }
  return bin;
}

/**
 * Zwraca funkcję ocr(infos) → Map(hash → {lines, error}).
 * infos: wynik imageInfo() (pola abs i hash).
 */
export function createOcr(ctx, { log = () => {} } = {}) {
  const cacheFile = path.join(ctx.stateDir, 'ocr.json');
  return async function ocr(infos) {
    const engine = sha256(fs.readFileSync(ctx.ocrSource)).slice(0, 16);
    let cache = readJson(cacheFile, null);
    if (!cache || cache.engine !== engine) cache = { engine, images: {} };
    const todo = [...new Map(infos.filter((i) => !cache.images[i.hash]).map((i) => [i.hash, i])).values()];
    if (todo.length) {
      const bin = await ensureOcrBinary(ctx, log);
      log(`OCR: ${todo.length} obraz(y) do rozpoznania…`);
      for (let i = 0; i < todo.length; i += BATCH) {
        const batch = todo.slice(i, i + BATCH);
        const { stdout } = await run(bin, batch.map((x) => x.abs), { maxBuffer: 64 * 1024 * 1024 });
        const byFile = new Map(
          stdout
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line))
            .map((r) => [r.file, r]),
        );
        for (const x of batch) {
          const r = byFile.get(x.abs);
          cache.images[x.hash] = r ? { lines: r.lines, error: r.error ?? null, at: new Date().toISOString() } : { lines: [], error: 'brak wyniku OCR' };
        }
        writeJson(cacheFile, cache);
      }
    }
    return new Map(infos.map((i) => [i.hash, cache.images[i.hash]]));
  };
}
