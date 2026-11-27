// Parser podzbioru YAML używanego w front matter ofert.
//
// Obsługiwane:
//   klucz: wartość
//   klucz:            ← lista albo mapa jednego poziomu w kolejnych, wciętych liniach
//     - element
//     podklucz: wartość
//   klucz: [a, "b, c"]  ← lista w jednej linii (np. parametr z wieloma wartościami)
//   # komentarz na początku linii, wartość # komentarz w środku linii
//   wartości opcjonalnie w cudzysłowach "..." albo '...'
//
// Wszystkie wartości skalarne zwracane są jako stringi — typy nadaje dopiero
// normalizacja oferty (lib/offers.mjs), która wie, które pola są liczbami.

/** Usuwa komentarz ` # ...` (poza cudzysłowami). */
export function stripInlineComment(s) {
  let quote = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === '\\' && quote === '"') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      // cudzysłów otwiera wartość tylko na początku tokenu
      const prev = s[i - 1];
      if (i === 0 || prev === ' ' || prev === '[' || prev === ',' || prev === ':') quote = ch;
      continue;
    }
    if (ch === '#' && i > 0 && /\s/.test(s[i - 1]) && (i + 1 === s.length || /\s/.test(s[i + 1]))) {
      return s.slice(0, i).trimEnd();
    }
  }
  return s;
}

function unquote(raw, fail) {
  const s = raw.trim();
  if (s.startsWith('"')) {
    if (s.length < 2 || !s.endsWith('"') || s.endsWith('\\"') && !s.endsWith('\\\\"')) fail(`niezamknięty cudzysłów: ${s}`);
    return s.slice(1, -1).replace(/\\(["\\])/g, '$1');
  }
  if (s.startsWith("'")) {
    if (s.length < 2 || !s.endsWith("'")) fail(`niezamknięty cudzysłów: ${s}`);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function splitFlowList(inner, fail) {
  const items = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      cur += ch;
      if (ch === '\\' && quote === '"' && i + 1 < inner.length) cur += inner[++i];
      else if (ch === quote) quote = null;
      continue;
    }
    if ((ch === '"' || ch === "'") && cur.trim() === '') {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === ',') {
      items.push(cur);
      cur = '';
      continue;
    }
    if (ch === '[' || ch === ']') fail('zagnieżdżone listy [...] nie są obsługiwane');
    cur += ch;
  }
  if (quote) fail('niezamknięty cudzysłów w liście [...]');
  items.push(cur);
  if (items.length === 1 && items[0].trim() === '') return [];
  return items.map((item) => {
    if (item.trim() === '') fail('pusty element listy [...]');
    return unquote(item, fail);
  });
}

/** Wartość po dwukropku: skalar albo lista [a, b]. */
export function parseValue(raw, fail) {
  const s = raw.trim();
  if (s === '|' || s === '>' || s === '|-' || s === '>-') fail('bloki wieloliniowe (| i >) nie są obsługiwane');
  if (s.startsWith('[')) {
    if (!s.endsWith(']')) fail(`niezamknięta lista: ${s}`);
    return splitFlowList(s.slice(1, -1), fail);
  }
  if (s.startsWith('{')) fail('mapy w jednej linii {...} nie są obsługiwane — użyj wciętych linii');
  return unquote(s, fail);
}

const KEY_LINE = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s"'#:\-[{][^:]*?)\s*:(?:\s+(.*))?$/;

function parseKeyLine(content, fail) {
  const m = KEY_LINE.exec(content);
  if (!m) return null;
  let key = m[1];
  if (key.startsWith('"') || key.startsWith("'")) key = unquote(key, fail);
  return { key: key.trim(), rest: m[2] === undefined ? '' : m[2] };
}

/**
 * Parsuje tekst front matter (bez linii ---).
 * @returns {{data: Record<string, any>, errors: {line:number, message:string}[], lines: Record<string, number>}}
 */
export function parseFrontMatter(src, { startLine = 1 } = {}) {
  const data = {};
  const lines = {}; // klucz → numer linii (do komunikatów)
  const errors = [];
  let parent = null; // { key, kind: null|'list'|'map' }
  const rows = src.split(/\r?\n/);
  rows.forEach((row, idx) => {
    const lineNo = startLine + idx;
    const fail = (message) => {
      throw Object.assign(new Error(message), { lineNo });
    };
    try {
      if (/^\s*$/.test(row) || /^\s*#/.test(row)) return;
      const lead = /^[ \t]*/.exec(row)[0];
      if (lead.includes('\t')) fail('tabulator we wcięciu — użyj spacji');
      const content = stripInlineComment(row.slice(lead.length)).trimEnd();
      if (content === '') return;
      if (lead.length === 0) {
        const kv = parseKeyLine(content, fail);
        if (!kv) fail(`niezrozumiała linia: ${content}`);
        if (Object.hasOwn(data, kv.key)) fail(`powtórzony klucz: ${kv.key}`);
        lines[kv.key] = lineNo;
        if (kv.rest.trim() === '') {
          data[kv.key] = null;
          parent = { key: kv.key, kind: null };
        } else {
          data[kv.key] = parseValue(kv.rest, fail);
          parent = null;
        }
        return;
      }
      if (!parent) fail(`wcięta linia bez klucza nadrzędnego: ${content}`);
      if (content === '-' || content.startsWith('- ')) {
        if (parent.kind === 'map') fail(`klucz ${parent.key}: nie można mieszać listy i mapy`);
        parent.kind = 'list';
        if (data[parent.key] === null) data[parent.key] = [];
        const item = content.slice(1).trim();
        if (item === '') fail(`pusty element listy w kluczu ${parent.key}`);
        if (item.startsWith('[')) fail('lista w elemencie listy nie jest obsługiwana');
        if (!/^["']/.test(item) && /:(\s|$)/.test(item)) {
          fail(`element listy zawiera „: ” („${item}”) — ujmij go w cudzysłów`);
        }
        data[parent.key].push(parseValue(item, fail));
        return;
      }
      const kv = parseKeyLine(content, fail);
      if (!kv) fail(`niezrozumiała linia: ${content}`);
      if (parent.kind === 'list') fail(`klucz ${parent.key}: nie można mieszać listy i mapy`);
      parent.kind = 'map';
      if (data[parent.key] === null) data[parent.key] = {};
      if (Object.hasOwn(data[parent.key], kv.key)) fail(`powtórzony klucz: ${parent.key}.${kv.key}`);
      if (kv.rest.trim() === '') fail(`${parent.key}.${kv.key}: brak wartości (obsługiwany jest jeden poziom zagnieżdżenia)`);
      data[parent.key][kv.key] = parseValue(kv.rest, fail);
      lines[`${parent.key}.${kv.key}`] = lineNo;
    } catch (e) {
      if (e.lineNo === undefined) throw e;
      errors.push({ line: e.lineNo, message: e.message });
    }
  });
  return { data, errors, lines };
}

/**
 * Dzieli plik Markdown na front matter i treść.
 * @returns {{data: object|null, body: string, bodyLine: number, errors: {line:number, message:string}[], lines: object}}
 */
export function splitFrontMatter(text) {
  const src = text.replace(/^\uFEFF/, '');
  const rows = src.split(/\r?\n/);
  if (rows[0]?.trim() !== '---') {
    return { data: null, body: src, bodyLine: 1, lines: {}, errors: [{ line: 1, message: 'brak front matter (plik musi zaczynać się od linii ---)' }] };
  }
  const end = rows.findIndex((row, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(row));
  if (end === -1) {
    return { data: null, body: '', bodyLine: rows.length + 1, lines: {}, errors: [{ line: 1, message: 'niezamknięty front matter (brak drugiej linii ---)' }] };
  }
  const parsed = parseFrontMatter(rows.slice(1, end).join('\n'), { startLine: 2 });
  return {
    data: parsed.data,
    lines: parsed.lines,
    errors: parsed.errors,
    body: rows.slice(end + 1).join('\n'),
    bodyLine: end + 2,
  };
}
