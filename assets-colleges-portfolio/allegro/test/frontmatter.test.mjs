import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFrontMatter, splitFrontMatter, stripInlineComment } from '../lib/frontmatter.mjs';

test('skalary, cudzysłowy i komentarze', () => {
  const { data, errors } = parseFrontMatter(
    [
      '# komentarz na początku linii',
      'slug: strona-www',
      'title: "Strona: wizytówka # to nie komentarz"',
      "alt: 'It''s fine'",
      'category: 258980  # komentarz w środku linii',
      'hashtag: Prowadzenie #social',
      'price: 1500.00',
      'escaped: "cytat \\"w\\" środku"',
      '   # wcięty komentarz',
    ].join('\n'),
  );
  assert.deepEqual(errors, []);
  assert.equal(data.slug, 'strona-www');
  assert.equal(data.title, 'Strona: wizytówka # to nie komentarz');
  assert.equal(data.alt, "It's fine");
  assert.equal(data.category, '258980');
  assert.equal(data.hashtag, 'Prowadzenie #social');
  assert.equal(data.price, '1500.00', 'wartości zostają stringami');
  assert.equal(data.escaped, 'cytat "w" środku');
});

test('listy, mapy jednego poziomu i listy [a, b]', () => {
  const { data, errors, lines } = parseFrontMatter(
    [
      'gallery:',
      '  - thumb-a',
      '  - "portfolio-1"   # komentarz',
      'params:',
      '  Rodzaj usługi: audyt',
      '  Zakres: [projekt, "wdrożenie, testy", \'SEO\']',
      'message_to_seller:',
      '  mode: REQUIRED',
      '  hint: "Podaj adres: strony"',
      'empty:',
      'flow_empty: []',
    ].join('\n'),
    { startLine: 2 },
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(data.gallery, ['thumb-a', 'portfolio-1']);
  assert.deepEqual(data.params, { 'Rodzaj usługi': 'audyt', Zakres: ['projekt', 'wdrożenie, testy', 'SEO'] });
  assert.deepEqual(data.message_to_seller, { mode: 'REQUIRED', hint: 'Podaj adres: strony' });
  assert.equal(data.empty, null);
  assert.deepEqual(data.flow_empty, []);
  assert.equal(lines.gallery, 2);
  assert.equal(lines['params.Zakres'], 7);
});

test('błędy składni z numerami linii', () => {
  const cases = [
    ['a: 1\n\tb: 2', /tabulator/],
    ['a: 1\na: 2', /powtórzony klucz: a/],
    ['x:\n  - a\n  k: v', /mieszać listy i mapy/],
    ['t: "niezamknięty', /niezamknięty cudzysłów/],
    ['t: |', /wieloliniowe/],
    ['t: {a: 1}', /\{\.\.\.\}/],
    ['  - sierota', /bez klucza nadrzędnego/],
    ['x:\n  - Strona www: projekt', /cudzysłów/],
    ['x:\n  k:', /jeden poziom/],
    ['coś bez dwukropka', /niezrozumiała linia/],
    ['l: [a, [b]]', /zagnieżdżone/],
  ];
  for (const [src, re] of cases) {
    const { errors } = parseFrontMatter(src, { startLine: 10 });
    assert.ok(errors.length > 0, `brak błędu dla: ${src}`);
    assert.match(errors[0].message, re, src);
    assert.ok(errors[0].line >= 10, 'numer linii liczony od startLine');
  }
});

test('stripInlineComment respektuje cudzysłowy i #bez spacji', () => {
  assert.equal(stripInlineComment('a # b'), 'a');
  assert.equal(stripInlineComment('"a # b" # c'), '"a # b"');
  assert.equal(stripInlineComment('C# i F#'), 'C# i F#');
  assert.equal(stripInlineComment('wartość #'), 'wartość');
});

test('splitFrontMatter: BOM, linia startu treści, brak i niezamknięty front matter', () => {
  const r = splitFrontMatter('\uFEFF---\nslug: abc\n---\n\n<!-- section: text -->\nTekst');
  assert.deepEqual(r.errors, []);
  assert.equal(r.data.slug, 'abc');
  assert.equal(r.bodyLine, 4);
  assert.equal(r.body.split('\n')[1], '<!-- section: text -->');

  assert.match(splitFrontMatter('slug: abc').errors[0].message, /brak front matter/);
  assert.match(splitFrontMatter('---\nslug: abc\n').errors[0].message, /niezamknięty/);
});
