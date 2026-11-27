// Podgląd HTML oferty w układzie zbliżonym do strony oferty Allegro.
import path from 'node:path';
import { imageInfo } from './images.mjs';
import { formatPLN } from './util.mjs';
import { descriptionBytes } from './payload.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function humanHandlingTime(v) {
  if (v === 'PT0S') return 'natychmiast';
  if (v === 'PT24H') return '24 godziny';
  const m = /^P(\d+)D$/.exec(v ?? '');
  return m ? `${m[1]} dni` : v ?? '—';
}

const STATUS_LABEL = { draft: 'szkic', active: 'aktywna', ended: 'zakończona' };
const MODE_LABEL = { OPTIONAL: 'opcjonalna', HIDDEN: 'ukryta', REQUIRED: 'wymagana' };

function imgSrc(fromDir, project, id) {
  const info = imageInfo(project.ctx.grafikiDir, project.library, id);
  if (!info.exists) return null;
  return path.relative(fromDir, info.abs).split(path.sep).map(encodeURIComponent).join('/');
}

const CSS = `
:root{--accent:#ff5a00;--ink:#222;--muted:#656565;--line:#e3e3e3;--bg:#f2f2f2;--card:#fff;--err:#c4161c;--warn:#a15c00}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
.wrap{max-width:1200px;margin:0 auto;padding:0 16px}
.bar{background:#fff;border-bottom:1px solid var(--line)}
.bar .wrap{display:flex;gap:16px;align-items:center;justify-content:space-between;height:52px}
.bar a{color:var(--ink);text-decoration:none;font-weight:600}
.env{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.env b{color:var(--accent)}
.card{background:var(--card);border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.08);margin:16px 0;padding:24px}
.issues{padding:16px 24px}
.issues h2{font-size:16px;margin:0 0 8px}
.issues li{margin:2px 0}
.issues .error{color:var(--err)}
.issues .warning{color:var(--warn)}
.top{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:32px}
.main-img{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;background:#fafafa;border:1px solid var(--line)}
.main-img img{max-width:100%;max-height:100%;object-fit:contain}
.strip{display:flex;gap:8px;margin-top:12px;overflow-x:auto;padding-bottom:4px}
.strip button{flex:0 0 72px;height:72px;padding:0;border:2px solid transparent;background:#fafafa;cursor:pointer}
.strip button[aria-current=true]{border-color:var(--accent)}
.strip img{width:100%;height:100%;object-fit:cover;display:block}
.missing{display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:var(--err);font-size:12px;text-align:center}
h1.title{font-size:22px;line-height:1.3;font-weight:600;margin:0 0 8px}
.meta{color:var(--muted);font-size:13px;margin-bottom:16px}
.badge{display:inline-block;padding:1px 8px;border-radius:10px;background:#eee;font-size:12px}
.price{font-size:32px;font-weight:600;line-height:1.2}
.price .per{font-size:18px;font-weight:400;color:var(--muted)}
.net{color:var(--muted);font-size:13px;margin:4px 0 16px}
.facts{margin:0 0 16px;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:14px}
.facts dt{color:var(--muted)}
.facts dd{margin:0}
.cta{width:100%;height:48px;border:0;border-radius:4px;background:var(--accent);color:#fff;font-size:16px;font-weight:600;opacity:.85}
.alts{margin-top:16px;font-size:13px;color:var(--muted)}
.alts ul{margin:4px 0 0;padding-left:18px}
h2.h{font-size:18px;margin:0 0 16px}
table.params{border-collapse:collapse;width:100%;max-width:720px}
table.params td{padding:8px 0;border-bottom:1px solid var(--line);vertical-align:top}
table.params td:first-child{color:var(--muted);width:40%;padding-right:16px}
.desc-meta{color:var(--muted);font-size:12px;margin:-8px 0 16px}
.d-section{display:grid;grid-template-columns:1fr;gap:32px;align-items:center;margin:0 0 40px}
.d-section.cols-2{grid-template-columns:1fr 1fr}
.d-text h1{font-size:24px;line-height:1.3;margin:0 0 12px}
.d-text h2{font-size:19px;line-height:1.35;margin:20px 0 10px}
.d-text h1+h2{margin-top:0}
.d-text p{margin:0 0 12px}
.d-text ul,.d-text ol{margin:0 0 12px;padding-left:22px}
.d-text li{margin:4px 0}
.d-image img{width:100%;height:auto;display:block}
.after dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0}
.after dt{color:var(--muted)}
.after dd{margin:0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px;margin:16px 0}
.tile{background:#fff;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.08);text-decoration:none;color:var(--ink);display:flex;flex-direction:column}
.tile .ph{aspect-ratio:1/1;background:#fafafa;display:flex;align-items:center;justify-content:center;overflow:hidden}
.tile img{width:100%;height:100%;object-fit:cover}
.tile .t{padding:12px;font-size:14px;line-height:1.35;flex:1}
.tile .p{padding:0 12px 12px;font-weight:600;font-size:18px}
.tile .c{padding:0 12px 12px;font-size:12px}
.tile .c .e{color:var(--err)}
.tile .c .w{color:var(--warn)}
@media (max-width:760px){.top,.d-section.cols-2{grid-template-columns:1fr}.card{padding:16px}}
`;

function issuesBlock(issues) {
  if (!issues?.length) return '';
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  const li = (i) => `<li class="${i.level}">${i.line ? `linia ${i.line}: ` : ''}${esc(i.message)}</li>`;
  return `<section class="card issues"><h2>check: ${errors.length} błędów, ${warnings.length} ostrzeżeń</h2><ul>${[...errors, ...warnings].map(li).join('')}</ul></section>`;
}

/** Strona podglądu jednej oferty. */
export function renderPreview(offer, project, { env, issues = [], previewDir, logical }) {
  const imgs = offer.gallery.map((id) => ({ id, src: imgSrc(previewDir, project, id), alt: project.library.entries[id]?.alt ?? id }));
  const main = imgs[0];
  const thumb = (im, i) =>
    `<button type="button" data-src="${esc(im.src ?? '')}" data-alt="${esc(im.alt)}" aria-current="${i === 0}" title="${esc(im.id)}">${
      im.src ? `<img src="${esc(im.src)}" alt="${esc(im.alt)}">` : `<span class="missing">brak ${esc(im.id)}</span>`
    }</button>`;
  const sections = offer.sections
    .map((s) => {
      const items = s.items
        .map((it) => {
          if (it.type === 'TEXT') return `<div class="d-item d-text">${it.html}</div>`;
          const src = it.id ? imgSrc(previewDir, project, it.id) : null;
          return `<div class="d-item d-image">${src ? `<img src="${esc(src)}" alt="${esc(it.alt)}">` : `<span class="missing">brak obrazu ${esc(it.id)}</span>`}</div>`;
        })
        .join('');
      return `<div class="d-section${s.items.length === 2 ? ' cols-2' : ''}">${items}</div>`;
    })
    .join('\n');
  const params = Object.entries(offer.params)
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v.join(', '))}</td></tr>`)
    .join('');
  const per = offer.billing === 'monthly' ? '<span class="per"> / mies.</span>' : '';
  const mts = offer.messageToSeller;
  const bytes = logical ? descriptionBytes(logical.description) : null;
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(offer.title)} · podgląd</title>
<style>${CSS}</style>
</head>
<body>
<header class="bar"><div class="wrap"><span class="env">podgląd oferty · <b>${esc(env)}</b> · ${esc(offer.name)}</span><a href="index.html">wszystkie oferty →</a></div></header>
<main class="wrap">
${issuesBlock(issues)}
<section class="card top">
  <div class="gallery">
    <div class="main-img">${main?.src ? `<img id="main" src="${esc(main.src)}" alt="${esc(main.alt)}">` : '<span class="missing">brak miniatury</span>'}</div>
    <div class="strip">${imgs.map(thumb).join('')}</div>
  </div>
  <div class="buy">
    <h1 class="title">${esc(offer.title)}</h1>
    <div class="meta"><span class="badge">${esc(STATUS_LABEL[offer.status] ?? offer.status)}</span> · kategoria ${esc(offer.category)} · ${esc(offer.slug)}</div>
    <div class="price">${offer.priceGrossCents === null ? '—' : esc(formatPLN(offer.priceGrossCents))}${per}</div>
    <div class="net">${offer.priceNetCents === null ? '' : `netto ${esc(formatPLN(offer.priceNetCents))} + ${esc(offer.vat)}% VAT`}</div>
    <dl class="facts">
      <dt>Realizacja</dt><dd>${esc(humanHandlingTime(offer.handlingTime))}</dd>
      <dt>Dostępność</dt><dd>${esc(offer.stock)} szt.</dd>
      <dt>Faktura</dt><dd>${esc(offer.invoice)}</dd>
      <dt>Wiadomość</dt><dd>${mts ? `${esc(MODE_LABEL[mts.mode] ?? mts.mode)}${mts.hint && mts.mode === 'REQUIRED' ? ` — „${esc(mts.hint)}”` : ''}` : 'domyślna'}</dd>
    </dl>
    <button class="cta" type="button" disabled>Kup teraz</button>
    ${offer.titleAlt.length ? `<div class="alts">Alternatywne tytuły (lokalne):<ul>${offer.titleAlt.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
  </div>
</section>
${params ? `<section class="card"><h2 class="h">Parametry</h2><table class="params">${params}</table></section>` : ''}
<section class="card"><h2 class="h">Opis</h2><div class="desc-meta">${offer.sections.length} sekcji${bytes === null ? '' : ` · ok. ${bytes} B z 40 000`}</div>
${sections}
</section>
<section class="card after"><h2 class="h">Dostawa i po zakupie</h2><dl>
  <dt>Cennik dostawy</dt><dd>${esc(offer.shippingRate ?? '—')}</dd>
  <dt>Zwroty</dt><dd>${esc(offer.returnPolicy ?? '—')}</dd>
  <dt>Reklamacje</dt><dd>${esc(offer.impliedWarranty ?? '—')}</dd>
  <dt>Gwarancja</dt><dd>${esc(offer.warranty ?? 'brak')}</dd>
  <dt>Lokalizacja</dt><dd>${esc([offer.location.postCode, offer.location.city].filter(Boolean).join(' '))}</dd>
</dl></section>
</main>
<script>
for (const b of document.querySelectorAll('.strip button')) {
  b.addEventListener('click', () => {
    const main = document.getElementById('main');
    if (main && b.dataset.src) { main.src = b.dataset.src; main.alt = b.dataset.alt; }
    for (const x of document.querySelectorAll('.strip button')) x.setAttribute('aria-current', String(x === b));
  });
}
</script>
</body>
</html>
`;
}

/** Strona z listą wszystkich podglądów. */
export function renderIndex(entries, project, { env, previewDir }) {
  const tiles = entries
    .map(({ offer, issues, file }) => {
      const src = offer.gallery[0] ? imgSrc(previewDir, project, offer.gallery[0]) : null;
      const e = issues.filter((i) => i.level === 'error').length;
      const w = issues.filter((i) => i.level === 'warning').length;
      return `<a class="tile" href="${esc(encodeURIComponent(file))}"><div class="ph">${src ? `<img src="${esc(src)}" alt="">` : '<span class="missing">brak miniatury</span>'}</div>
<div class="t">${esc(offer.title)}</div><div class="p">${offer.priceGrossCents === null ? '—' : esc(formatPLN(offer.priceGrossCents))}${offer.billing === 'monthly' ? ' / mies.' : ''}</div>
<div class="c">${e ? `<span class="e">${e} błędów</span> ` : ''}${w ? `<span class="w">${w} ostrzeżeń</span>` : ''}${!e && !w ? 'check OK' : ''}</div></a>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="pl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Oferty · podgląd</title><style>${CSS}</style></head>
<body>
<header class="bar"><div class="wrap"><span class="env">podgląd ofert · <b>${esc(env)}</b> · ${entries.length}</span></div></header>
<main class="wrap"><div class="grid">${tiles}</div></main>
</body>
</html>
`;
}
