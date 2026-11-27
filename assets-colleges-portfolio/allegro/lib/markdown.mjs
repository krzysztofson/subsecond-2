// Treść oferty (Markdown) → sekcje opisu Allegro (TEXT z HTML-em, IMAGE).
//
// Każda sekcja zaczyna się od <!-- section: text|image|text+image|image+text|image+image -->.
// Dozwolone: # i ##, akapity, listy "- " i "1. ", **pogrubienie** (w p i li), obrazy w osobnej linii.
// Wszystko od <!-- private --> do końca pliku jest pomijane, inne komentarze HTML też.

export const LAYOUTS = ['text', 'image', 'text+image', 'image+text', 'image+image'];
export const ALLOWED_TAGS = ['h1', 'h2', 'p', 'ul', 'ol', 'li', 'b'];
export const MAX_SECTIONS = 100;

// Emoji: piktogramy, flagi, selektor wariantu, keycap. ©, ® i ™ są dozwolone.
export const EMOJI_RE = /(?![©®™])\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0F}|\u{20E3}/u;

const IMAGE_LINE = /^\s*!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)\s*$/;
const IMAGE_PATH = /^\.\.\/grafiki\/out\/([A-Za-z0-9][A-Za-z0-9._-]*)\.(jpe?g|png)$/i;

/**
 * Escapowanie tekstu do opisu Allegro. Dokumentacja (tutorial „Jak jednym requestem wystawić
 * ofertę…”, sekcja „Opis oferty”) każe enkodować znaki specjalne, np. „/” jako &#8725;.
 * Uwaga: &#8725; to U+2215 DIVISION SLASH — wizualnie ukośnik, ale inny znak.
 */
export function escapeText(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\//g, '&#8725;');
}

/** Problemy niezależne od kontekstu w pojedynczej linii tekstu. */
function lineProblems(text) {
  const problems = [];
  if (/!\[[^\]]*\]\([^)]*\)/.test(text)) problems.push('obraz musi stać w osobnej linii: ![alt](../grafiki/out/<id>.jpg)');
  else if (/\[[^\]]*\]\([^)]*\)/.test(text)) problems.push('link [tekst](adres) jest niedozwolony');
  if (/`/.test(text)) problems.push('kod (`) jest niedozwolony');
  const tag = /<\/?[a-zA-Z][^>]*>/.exec(text);
  if (tag) problems.push(`surowy HTML jest niedozwolony: ${tag[0]}`);
  const entity = /&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/i.exec(text);
  if (entity) problems.push(`encja HTML ${entity[0]} — wpisz znak bezpośrednio`);
  const emoji = EMOJI_RE.exec(text);
  if (emoji) problems.push(`emoji są niedozwolone: ${emoji[0]}`);
  if (/(^|[^\p{L}\p{N}_])__\S/u.test(text)) problems.push('__pogrubienie__ — użyj **pogrubienie**');
  return problems;
}

/** Inline: **x** → <b>x</b>, reszta escapowana. Zwraca {html, plain, problems}. */
export function inlineToHtml(text, { allowBold = true } = {}) {
  const problems = [];
  const parts = text.split(/\*\*(.+?)\*\*/);
  if (parts.length > 1 && !allowBold) problems.push('pogrubienie w nagłówku jest niedozwolone (Allegro nie pozwala formatować h1/h2)');
  for (const part of parts) {
    if (part.includes('*')) {
      problems.push(/\*\*/.test(part) ? 'niezamknięte pogrubienie **' : 'kursywa *x* (albo pojedyncza gwiazdka) jest niedozwolona');
      break;
    }
  }
  if (/(^|[^\p{L}\p{N}_])_(?=\S)[^_]*?\S_(?![\p{L}\p{N}_])/u.test(text.replace(/__/g, ''))) {
    problems.push('kursywa _x_ jest niedozwolona');
  }
  const html = parts
    .map((part, i) => (i % 2 === 1 ? `<b>${escapeText(part)}</b>` : escapeText(part)))
    .join('');
  return { html, plain: parts.join(''), problems };
}

/**
 * Linie tekstu jednej sekcji → HTML Allegro.
 * @param {{text:string, line:number}[]} lines
 */
export function textToHtml(lines) {
  const errors = [];
  const blocks = [];
  let para = null;
  let list = null;
  const close = () => {
    para = null;
    list = null;
  };
  for (const { text: raw, line } of lines) {
    const t = raw.replace(/\s+$/, '');
    const err = (message) => errors.push({ line, message });
    if (t.trim() === '') {
      close();
      continue;
    }
    for (const p of lineProblems(t)) err(p);
    if (/^\s*(```|~~~)/.test(t)) {
      err('blok kodu jest niedozwolony');
      close();
      continue;
    }
    if (/^\s*#{3,}(\s|$)/.test(t)) {
      err('nagłówek ### jest niedozwolony — dozwolone są tylko # i ##');
      close();
      continue;
    }
    const h = /^(#{1,2})\s+(.*?)(\s+#+)?\s*$/.exec(t);
    if (h) {
      close();
      blocks.push({ type: h[1].length === 1 ? 'h1' : 'h2', text: h[2], line });
      continue;
    }
    if (/^\s*>/.test(t)) {
      err('cytat (>) jest niedozwolony');
      close();
      continue;
    }
    if (/^\s*\|/.test(t) || /\|\s*:?-{3,}:?\s*(\||$)/.test(t)) {
      err('tabela jest niedozwolona');
      close();
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(t)) {
      err('linia pozioma jest niedozwolona');
      close();
      continue;
    }
    const li = /^(\s*)([-*+]|\d{1,9}[.)])(?:\s+(.*))?$/.exec(t);
    if (li) {
      const [, indent, marker, content = ''] = li;
      if (indent.length > 0) {
        err(list ? 'zagnieżdżona lista jest niedozwolona' : 'wcięty element listy — usuń wcięcie');
        continue;
      }
      if (marker === '*' || marker === '+') err(`lista punktowana: użyj „- ” zamiast „${marker} ”`);
      if (marker.endsWith(')')) err(`lista numerowana: użyj „1. ” zamiast „${marker} ”`);
      if (content.trim() === '') {
        err('pusty element listy');
        continue;
      }
      const type = /^\d/.test(marker) ? 'ol' : 'ul';
      para = null;
      if (!list || list.type !== type) {
        list = { type, items: [], line };
        blocks.push(list);
      }
      list.items.push({ text: content.trim(), line });
      continue;
    }
    if (list && /^\s{2,}\S/.test(t)) {
      const last = list.items.at(-1);
      last.text += ` ${t.trim()}`;
      continue;
    }
    if (!para && /^\s{4,}\S/.test(t)) {
      err('wcięty blok (kod) jest niedozwolony — usuń wcięcie');
      continue;
    }
    list = null;
    if (!para) {
      para = { type: 'p', parts: [], line };
      blocks.push(para);
    }
    para.parts.push(t.trim());
  }

  const html = [];
  const plain = [];
  const inline = (text, line, opts) => {
    const r = inlineToHtml(text, opts);
    for (const message of r.problems) errors.push({ line, message });
    plain.push(r.plain);
    return r.html;
  };
  for (const b of blocks) {
    if (b.type === 'h1' || b.type === 'h2') html.push(`<${b.type}>${inline(b.text, b.line, { allowBold: false })}</${b.type}>`);
    else if (b.type === 'p') html.push(`<p>${inline(b.parts.join(' '), b.line)}</p>`);
    else html.push(`<${b.type}>${b.items.map((it) => `<li>${inline(it.text, it.line)}</li>`).join('')}</${b.type}>`);
  }
  return { html: html.join(''), plain: plain.join('\n'), errors };
}

const countNewlines = (s) => (s.match(/\n/g) ?? []).length;

/**
 * Parsuje treść oferty (część po front matter).
 * @returns {{sections: object[], errors: {line:number, message:string}[]}}
 */
export function parseBody(body, { startLine = 1 } = {}) {
  const errors = [];
  let src = body.normalize('NFC');
  const priv = /<!--\s*private\s*-->/i.exec(src);
  if (priv) src = src.slice(0, priv.index);

  // Komentarze: znaczniki sekcji → wartownik \0, pozostałe znikają (zostają tylko ich \n).
  const markers = new Map();
  let rebuilt = '';
  let pos = 0;
  const commentRe = /<!--([\s\S]*?)-->/g;
  for (let m; (m = commentRe.exec(src)); ) {
    rebuilt += src.slice(pos, m.index);
    const lineIdx = countNewlines(src.slice(0, m.index));
    const sm = /^section\s*:\s*([\s\S]*)$/i.exec(m[1].trim());
    if (sm) {
      const lineStart = src.lastIndexOf('\n', m.index - 1) + 1;
      const nl = src.indexOf('\n', m.index + m[0].length);
      const lineEnd = nl === -1 ? src.length : nl;
      if (src.slice(lineStart, m.index).trim() || src.slice(m.index + m[0].length, lineEnd).trim()) {
        errors.push({ line: startLine + lineIdx, message: 'znacznik sekcji musi stać w osobnej linii' });
      }
      markers.set(lineIdx, sm[1].replace(/\s+/g, '').toLowerCase());
      rebuilt += '\u0000';
    }
    rebuilt += '\n'.repeat(countNewlines(m[0]));
    pos = m.index + m[0].length;
  }
  let rest = src.slice(pos);
  const open = rest.indexOf('<!--');
  if (open !== -1) {
    errors.push({ line: startLine + countNewlines(src.slice(0, pos + open)), message: 'niezamknięty komentarz <!--' });
    rest = rest.slice(0, open);
  }
  rebuilt += rest;

  const sections = [];
  let current = null;
  let reportedPreamble = false;
  rebuilt.split('\n').forEach((raw, idx) => {
    const line = startLine + idx;
    if (raw.includes('\u0000')) {
      const layout = markers.get(idx);
      if (!LAYOUTS.includes(layout)) errors.push({ line, message: `nieznany układ sekcji „${layout}” (dozwolone: ${LAYOUTS.join(', ')})` });
      current = { layout, line, rawLines: [] };
      sections.push(current);
      return;
    }
    if (!current) {
      if (raw.trim() !== '' && !reportedPreamble) {
        errors.push({ line, message: 'treść przed pierwszym znacznikiem <!-- section: ... -->' });
        reportedPreamble = true;
      }
      return;
    }
    current.rawLines.push({ text: raw, line });
  });

  for (const section of sections) {
    const items = [];
    let buffer = [];
    const flush = () => {
      if (buffer.some((l) => l.text.trim() !== '')) {
        const firstLine = buffer.find((l) => l.text.trim() !== '').line;
        const r = textToHtml(buffer);
        errors.push(...r.errors);
        items.push({ type: 'TEXT', html: r.html, plain: r.plain, source: buffer.filter((l) => l.text.trim() !== ''), line: firstLine });
      }
      buffer = [];
    };
    for (const l of section.rawLines) {
      const img = IMAGE_LINE.exec(l.text);
      if (!img) {
        buffer.push(l);
        continue;
      }
      flush();
      const pm = IMAGE_PATH.exec(img[2]);
      if (!pm) errors.push({ line: l.line, message: `ścieżka obrazu musi mieć postać ../grafiki/out/<id>.jpg (jest: ${img[2]})` });
      items.push({ type: 'IMAGE', id: pm ? pm[1] : null, alt: img[1].trim(), src: img[2], line: l.line });
    }
    flush();
    delete section.rawLines;
    section.items = items;
    section.actual = items.map((it) => (it.type === 'TEXT' ? 'text' : 'image')).join('+');
    if (items.length === 0) errors.push({ line: section.line, message: 'pusta sekcja' });
    else if (items.length > 2) errors.push({ line: section.line, message: `sekcja ma ${items.length} elementy (${section.actual}) — maks. 2 kolumny; podziel ją na kilka sekcji` });
    else if (LAYOUTS.includes(section.layout) && section.layout !== section.actual) {
      errors.push({ line: section.line, message: `układ sekcji „${section.layout}” nie zgadza się z zawartością „${section.actual}”` });
    }
  }
  if (sections.length === 0) errors.push({ line: startLine, message: 'opis nie ma żadnej sekcji <!-- section: ... -->' });
  if (sections.length > MAX_SECTIONS) errors.push({ line: startLine, message: `opis ma ${sections.length} sekcji (maks. ${MAX_SECTIONS})` });
  return { sections, errors };
}

/** HTML użyty w opisie zawiera wyłącznie dozwolone tagi (kontrola bezpieczeństwa wyniku konwersji). */
export function disallowedTags(html) {
  const bad = new Set();
  for (const m of html.matchAll(/<\/?([a-zA-Z0-9]+)[^>]*>/g)) {
    if (!ALLOWED_TAGS.includes(m[1])) bad.add(m[1]);
  }
  return [...bad];
}
