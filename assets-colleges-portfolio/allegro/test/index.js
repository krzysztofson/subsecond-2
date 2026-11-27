// Wejście dla `node --test test/`: Node 24 traktuje „test/” jako ścieżkę modułu katalogu
// (→ test/index.js), więc tu ładujemy wszystkie pliki *.test.mjs z tego katalogu.
import fs from 'node:fs';

const dir = new URL('./', import.meta.url);
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort()) {
  await import(new URL(file, dir));
}
