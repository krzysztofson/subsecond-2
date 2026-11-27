import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escapeText, parseBody, textToHtml, disallowedTags } from '../lib/markdown.mjs';

const lines = (src, start = 1) => src.split('\n').map((text, i) => ({ text, line: start + i }));
const html = (src) => {
  const r = textToHtml(lines(src));
  assert.deepEqual(r.errors, [], JSON.stringify(r.errors));
  return r.html;
};
const errorsOf = (body) => parseBody(body).errors.map((e) => e.message);

test('konwersja: nagłówki, akapity, listy, pogrubienie', () => {
  assert.equal(html('# Tytuł\n## Podtytuł'), '<h1>Tytuł</h1><h2>Podtytuł</h2>');
  assert.equal(html('Pierwsza linia\ndruga linia\n\nNowy akapit'), '<p>Pierwsza linia druga linia</p><p>Nowy akapit</p>');
  assert.equal(html('- jeden\n- **dwa**\n  ciąg dalszy'), '<ul><li>jeden</li><li><b>dwa</b> ciąg dalszy</li></ul>');
  assert.equal(html('1. raz\n2. dwa'), '<ol><li>raz</li><li>dwa</li></ol>');
  assert.equal(html('Tekst z **pogrubieniem** w środku.'), '<p>Tekst z <b>pogrubieniem</b> w środku.</p>');
  assert.equal(html('- a\n1. b'), '<ul><li>a</li></ul><ol><li>b</li></ol>');
  assert.equal(html('## Lista\n- punkt\nAkapit po liście'), '<h2>Lista</h2><ul><li>punkt</li></ul><p>Akapit po liście</p>');
});

test('escapowanie & < > / (/ jako &#8725; wg dokumentacji Allegro)', () => {
  assert.equal(escapeText('A & B <c> 24/7'), 'A &amp; B &lt;c&gt; 24&#8725;7');
  assert.equal(html('SEO & wydajność, czas < 1 s, 24/7'), '<p>SEO &amp; wydajność, czas &lt; 1 s, 24&#8725;7</p>');
  assert.equal(html('# Ceny netto/brutto'), '<h1>Ceny netto&#8725;brutto</h1>');
});

test('NFC i polskie znaki jako UTF-8', () => {
  const decomposed = 'Zółóść'; // ó jako o + U+0301
  const r = parseBody(`<!-- section: text -->\n${decomposed}`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.sections[0].items[0].html, '<p>Zółóść</p>'.normalize('NFC'));
  assert.ok(!r.sections[0].items[0].html.includes('&#'), 'polskie litery bez encji');
});

test('sekcje: układy, obrazy, scalanie bloków tekstu, komentarze i private', () => {
  const body = [
    '',
    '<!-- section: text -->',
    '# Nagłówek',
    '',
    'Akapit 1.',
    '<!-- komentarz w środku -->',
    'Akapit 2.',
    '<!-- section: image+text -->',
    '![Opis](../grafiki/out/portfolio-1.jpg)',
    'Tekst obok.',
    '<!-- section: image+image -->',
    '![A](../grafiki/out/a.jpg)',
    '![B](../grafiki/out/b.png)',
    '<!--',
    'wieloliniowy komentarz',
    '-->',
    '<!-- private -->',
    '<!-- section: text -->',
    'To nie trafi do opisu.',
  ].join('\n');
  const r = parseBody(body, { startLine: 20 });
  assert.deepEqual(r.errors, []);
  assert.equal(r.sections.length, 3);
  assert.deepEqual(r.sections.map((s) => s.actual), ['text', 'image+text', 'image+image']);
  assert.equal(r.sections[0].items.length, 1, 'kolejne bloki tekstu tworzą jeden element TEXT');
  assert.equal(r.sections[0].items[0].html, '<h1>Nagłówek</h1><p>Akapit 1.</p><p>Akapit 2.</p>');
  assert.equal(r.sections[0].line, 21);
  assert.deepEqual(r.sections[1].items[0], { type: 'IMAGE', id: 'portfolio-1', alt: 'Opis', src: '../grafiki/out/portfolio-1.jpg', line: 28 });
  assert.equal(r.sections[2].items[1].id, 'b');
  assert.ok(!JSON.stringify(r.sections).includes('nie trafi'));
});

test('błędy treści', () => {
  const cases = [
    ['### Za głęboko', /###/],
    ['Zobacz [stronę](https://x.pl)', /link/],
    ['Polecenie `npm i`', /kod/],
    ['```\nkod\n```', /blok kodu/],
    ['| a | b |\n|---|---|', /tabela/],
    ['Tekst <br> dalej', /surowy HTML/],
    ['Tekst &nbsp; dalej', /encja HTML/],
    ['- a\n  - zagnieżdżona', /zagnieżdżona lista/],
    ['Super oferta 🚀', /emoji/],
    ['To jest *kursywa*', /kursywa/],
    ['To jest _kursywa_', /kursywa/],
    ['# Tytuł **pogrubiony**', /pogrubienie w nagłówku/],
    ['* gwiazdka zamiast myślnika', /użyj „- ”/],
    ['1) nawias', /„1\. ”/],
    ['> cytat', /cytat/],
    ['---', /linia pozioma/],
    ['Tekst ![obraz](../grafiki/out/x.jpg) w akapicie', /osobnej linii/],
  ];
  for (const [src, re] of cases) {
    const msgs = errorsOf(`<!-- section: text -->\n${src}`);
    assert.ok(msgs.some((m) => re.test(m)), `oczekiwano ${re} dla „${src}”, są: ${msgs.join(' | ')}`);
  }
});

test('błędy struktury sekcji', () => {
  assert.match(errorsOf('Wstęp bez sekcji\n<!-- section: text -->\nTekst')[0], /przed pierwszym znacznikiem/);
  assert.match(errorsOf('<!-- section: text+image -->\n![a](../grafiki/out/a.jpg)\nTekst').join(), /„text\+image” nie zgadza się z zawartością „image\+text”/);
  assert.match(errorsOf('<!-- section: text -->\n![a](../grafiki/out/a.jpg)').join(), /„text” nie zgadza się z zawartością „image”/);
  assert.match(errorsOf('<!-- section: image+text -->\nA\n![a](../grafiki/out/a.jpg)\nB').join(), /3 elementy/);
  assert.match(errorsOf('<!-- section: text+text -->\nA').join(), /nieznany układ/);
  assert.match(errorsOf('<!-- section: image -->\n![a](https://example.com/a.jpg)').join(), /ścieżka obrazu/);
  assert.match(errorsOf('<!-- section: text -->').join(), /pusta sekcja/);
  assert.match(errorsOf('Tekst <!-- section: text -->').join(), /osobnej linii/);
  assert.match(errorsOf('<!-- section: text -->\nTekst <!-- bez końca').join(), /niezamknięty komentarz/);
  assert.match(errorsOf('').join(), /żadnej sekcji/);
  const many = Array.from({ length: 101 }, (_, i) => `<!-- section: text -->\nSekcja ${i}`).join('\n');
  assert.match(errorsOf(many).join(), /101 sekcji/);
});

test('wynik konwersji zawiera tylko dozwolone tagi', () => {
  const r = parseBody('<!-- section: text -->\n# A\n## B\nTekst **b**\n- x\n1. y');
  assert.deepEqual(disallowedTags(r.sections[0].items[0].html), []);
  assert.deepEqual(disallowedTags('<p>ok</p><div>nie</div><i>x</i>'), ['div', 'i']);
});
