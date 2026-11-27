#!/usr/bin/env node
// CLI ofert Allegro: walidacja Markdown → payload → publikacja przez REST API (sandbox, potem produkcja).
// Node 24, bez zależności. Pomoc: node allegro.mjs --help
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { createApi } from './lib/api.mjs';
import { deviceFlow } from './lib/auth.mjs';
import { runChecks } from './lib/check.mjs';
import { createContext, ENVS } from './lib/context.mjs';
import { imageInfo } from './lib/images.mjs';
import { createOcr } from './lib/ocr.mjs';
import { loadProject, selectOffers } from './lib/offers.mjs';
import { buildLogicalPayload, payloadHash, resolvePayload } from './lib/payload.mjs';
import { renderIndex, renderPreview } from './lib/preview.mjs';
import { categoryParameters, pushOffers, setPublication } from './lib/push.mjs';
import { redact } from './lib/secrets.mjs';
import { imageUsable, loadImageCache, loadParamsCache, loadState } from './lib/state.mjs';
import { color, confirmPrompt, formatPLN, plural, sleep, writeFileAtomic, writeJson } from './lib/util.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const HELP = `Oferty Allegro z plików Markdown (oferty/*.md) — walidacja, podgląd, publikacja.

Użycie: node allegro.mjs <polecenie> [argumenty] [--env sandbox|production]

Polecenia:
  auth                        logowanie (device flow) — kod zatwierdzasz w przeglądarce;
                              tokeny trafiają do .secrets/tokens.<env>.json
  whoami                      konto, na które jesteś zalogowany (GET /me)
  categories [parentId]       drzewo kategorii z flagami: liść, ogłoszenia   [--depth N, domyślnie 3]
  params <leafId>             parametry kategorii (wymagane oznaczone *)   [--full]
  settings                    cenniki dostaw, zwroty, reklamacje, gwarancje, stawki VAT
                              [--category ID]  (domyślnie kategorie z ofert)
  check [slugi|--all]         walidacja ofert (kod wyjścia 1 przy błędach)  [--ocr] [--online]
  build [slugi|--all]         payloady build/<env>/<slug>.json i podgląd build/preview/<slug>.html
  push <slugi|--all>          wysyła szkice (INACTIVE): zdjęcia, POST albo PATCH różnic
                              [--dry-run] tylko wypisz planowane zapytania
                              [--skip-sandbox] produkcja bez wcześniejszego szkicu w sandboksie
                                          (błędy check nadal blokują)
                              [--force]   pomiń wszystkie blokady: błędy check i wymóg sandboksa
                              [--reupload] wgraj zdjęcia ponownie
  status                      stan ofert: plik ↔ state/<env>.json ↔ Allegro   [--local]
  activate <slug>             publikuje ofertę (na produkcji wymaga --yes)
  end <slug>                  kończy ofertę (na produkcji pyta albo --yes)

Opcje:
  --env sandbox|production    środowisko (domyślnie ALLEGRO_ENV z .env, inaczej sandbox)
  --dir <katalog>             katalog projektu (oferty/, grafiki/, build/, state/, .env);
                              domyślnie katalog skryptu
  -y, --yes                   potwierdź bez pytania
  -v, --verbose               loguj zapytania HTTP (bez tokenów)
  -h, --help                  ta pomoc

Przykłady:
  node allegro.mjs check --all --ocr
  node allegro.mjs categories 258980
  node allegro.mjs push --all --dry-run
  node allegro.mjs push strona-wizytowka --env sandbox
  node allegro.mjs push strona-wizytowka --env production
  node allegro.mjs activate strona-wizytowka --env production --yes
`;

const OPTIONS = {
  env: { type: 'string' },
  dir: { type: 'string' },
  all: { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  ocr: { type: 'boolean' },
  online: { type: 'boolean' },
  yes: { type: 'boolean', short: 'y' },
  force: { type: 'boolean' },
  'skip-sandbox': { type: 'boolean' },
  reupload: { type: 'boolean' },
  local: { type: 'boolean' },
  depth: { type: 'string' },
  full: { type: 'boolean' },
  category: { type: 'string' },
  verbose: { type: 'boolean', short: 'v' },
  help: { type: 'boolean', short: 'h' },
};

class UsageError extends Error {}

function openInBrowser(env, url) {
  if (!process.stdout.isTTY) return;
  const [cmd, args] = env.CHROME_BIN ? [env.CHROME_BIN, [url]] : process.platform === 'darwin' ? ['open', [url]] : [null, []];
  if (!cmd) return;
  try {
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  } catch {
    // brak przeglądarki — adres jest wypisany w terminalu
  }
}

function printIssues(result, ctx, log, { summaryOnly = false } = {}) {
  const tag = (i) => (i.level === 'error' ? color.red('błąd ') : color.yellow('uwaga'));
  for (const i of result.global) log(`${tag(i)} ${i.message} ${color.gray(`[${i.code}]`)}`);
  for (const [offer, issues] of result.byOffer) {
    const errors = issues.filter((i) => i.level === 'error');
    const warnings = issues.filter((i) => i.level === 'warning');
    const mark = errors.length ? color.red('✗') : warnings.length ? color.yellow('!') : color.green('✓');
    const counts = [errors.length && color.red(plural(errors.length, 'błąd', 'błędy', 'błędów')), warnings.length && color.yellow(plural(warnings.length, 'ostrzeżenie', 'ostrzeżenia', 'ostrzeżeń'))].filter(Boolean).join(', ');
    log(`${mark} ${ctx.rel(offer.file)}${offer.slug ? color.gray(`  ${offer.slug}`) : ''}${counts ? `  ${counts}` : ''}`);
    if (summaryOnly) continue;
    const sorted = [...errors, ...warnings].sort((a, b) => (a.level === b.level ? (a.line ?? 0) - (b.line ?? 0) : a.level === 'error' ? -1 : 1));
    for (const i of sorted) {
      const where = i.line ? `${ctx.rel(offer.file)}:${i.line} ` : '';
      log(`    ${tag(i)} ${where}${i.message} ${color.gray(`[${i.code}]`)}`);
    }
  }
  log(`\n${plural(result.byOffer.size, 'oferta', 'oferty', 'ofert')} · ${plural(result.errors, 'błąd', 'błędy', 'błędów')} · ${plural(result.warnings, 'ostrzeżenie', 'ostrzeżenia', 'ostrzeżeń')}`);
}

/**
 * Punkt wejścia (testy wołają go bezpośrednio z podmienionym fetch/confirm/sleep).
 * @returns {Promise<number>} kod wyjścia
 */
export async function main(argv = process.argv.slice(2), io = {}) {
  const log = io.log ?? ((s = '') => console.log(s));
  const errorLog = io.error ?? ((s) => console.error(s));
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (e) {
    errorLog(`${e.message}\nPomoc: node allegro.mjs --help`);
    return 2;
  }
  const { values: o, positionals } = parsed;
  if (o.help || positionals.length === 0) {
    log(HELP);
    return 0;
  }
  const [command, ...args] = positionals;
  const root = path.resolve(o.dir ?? SCRIPT_DIR);
  let env = io.env;
  if (!env) {
    const envFile = path.join(root, '.env');
    if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
    env = process.env;
  }
  const envName = o.env ?? env.ALLEGRO_ENV ?? 'sandbox';
  if (!ENVS.includes(envName)) {
    errorLog(`nieznane środowisko „${envName}” (sandbox albo production)`);
    return 2;
  }
  const ctx = createContext({ scriptDir: SCRIPT_DIR, dir: o.dir, env: envName });
  const sleepImpl = io.sleepImpl ?? sleep;
  const confirm = io.confirm ?? ((q) => (o.yes ? Promise.resolve(true) : confirmPrompt(q)));
  const makeApi = () => createApi({ ctx, fetchImpl: io.fetchImpl ?? globalThis.fetch, env, log: (s) => errorLog(color.gray(s)), verbose: o.verbose, sleepImpl });

  try {
    switch (command) {
      case 'auth':
        return await cmdAuth();
      case 'whoami':
        return await cmdWhoami();
      case 'categories':
        return await cmdCategories();
      case 'params':
        return await cmdParams();
      case 'settings':
        return await cmdSettings();
      case 'check':
        return await cmdCheck();
      case 'build':
        return await cmdBuild();
      case 'push':
        return await cmdPush();
      case 'status':
        return await cmdStatus();
      case 'activate':
        return await cmdPublication('ACTIVE');
      case 'end':
        return await cmdPublication('ENDED');
      default:
        throw new UsageError(`nieznane polecenie „${command}”`);
    }
  } catch (e) {
    if (e instanceof UsageError) {
      errorLog(`${e.message}\nPomoc: node allegro.mjs --help`);
      return 2;
    }
    errorLog(color.red(`✗ ${redact(e.message)}`));
    if (o.verbose && e.stack) errorLog(color.gray(redact(e.stack)));
    return 1;
  }

  async function cmdAuth() {
    const tokens = await deviceFlow({ ctx, fetchImpl: io.fetchImpl ?? globalThis.fetch, env, log, sleepImpl, openUrl: io.openUrl ?? ((url) => openInBrowser(env, url)) });
    log(`${color.green('✓')} Zalogowano (${envName}). Tokeny: ${ctx.rel(path.join(ctx.secretsDir, `tokens.${envName}.json`))} (0600), dostęp ważny do ${new Date(tokens.expires_at).toLocaleString('pl-PL')}`);
    const me = await makeApi().get('/me');
    log(`Konto: ${me.data.login} (id ${me.data.id})`);
    return 0;
  }

  async function cmdWhoami() {
    const me = (await makeApi().get('/me')).data;
    log(`${envName}: ${me.login} (id ${me.id})${me.baseMarketplace?.id ? `, rynek ${me.baseMarketplace.id}` : ''}`);
    return 0;
  }

  async function cmdCategories() {
    const api = makeApi();
    const parent = args[0] ?? null;
    // Bez rodzica tylko kategorie główne — całe drzewo Allegro to tysiące zapytań.
    const depth = Number(o.depth ?? (parent ? 3 : 1));
    if (!Number.isInteger(depth) || depth < 1) throw new UsageError('--depth musi być liczbą ≥ 1');
    const flags = (c) =>
      [c.leaf ? color.green('liść') : color.gray('rodzic'), c.options?.advertisement ? color.red('TYLKO OGŁOSZENIA') : '', c.options?.sellerCanRequirePurchaseComments ? color.gray('komentarz REQUIRED dozwolony') : '']
        .filter(Boolean)
        .join(' · ');
    if (parent) {
      const c = (await api.get(`/sale/categories/${parent}`)).data;
      log(`${c.id}  ${color.bold(c.name)}  ${flags(c)}`);
    }
    const walk = async (id, level, indent) => {
      const r = await api.get('/sale/categories', { query: id ? { 'parent.id': id } : {} });
      for (const c of r.data.categories ?? []) {
        log(`${indent}${c.id}  ${c.name}  ${flags(c)}`);
        if (!c.leaf && level > 1) await walk(c.id, level - 1, `${indent}  `);
      }
    };
    await walk(parent, depth, parent ? '  ' : '');
    return 0;
  }

  async function cmdParams() {
    const id = args[0];
    if (!id) throw new UsageError('podaj ID kategorii: node allegro.mjs params <leafId>');
    const api = makeApi();
    const c = (await api.get(`/sale/categories/${id}`)).data;
    log(`${c.id}  ${color.bold(c.name)}  ${c.leaf ? color.green('liść') : color.red('NIE jest liściem — parametry ofert są definiowane w liściach')}`);
    const params = await categoryParameters(ctx, api, id, { refresh: true });
    for (const p of params) {
      const r = p.restrictions ?? {};
      const extra = [
        p.unit && `jedn. ${p.unit}`,
        r.multipleChoices && 'wiele wartości',
        r.allowedNumberOfValues > 1 && `maks. ${r.allowedNumberOfValues} wartości`,
        r.range && 'zakres od-do',
        r.min !== undefined && `min ${r.min}`,
        r.max !== undefined && `max ${r.max}`,
        r.maxLength && `maks. ${r.maxLength} znaków`,
        p.options?.customValuesEnabled && 'wartości własne',
        p.requiredIf && 'wymagany warunkowo',
      ].filter(Boolean);
      log(`${p.required ? color.red('*') : ' '} ${p.id}  ${color.bold(p.name)}  ${color.gray(`(${p.type}${extra.length ? `; ${extra.join(', ')}` : ''})`)}`);
      if (p.type === 'dictionary') {
        const values = (p.dictionary ?? []).map((d) => d.value);
        const shown = o.full ? values : values.slice(0, 20);
        log(`      ${shown.join(' | ')}${values.length > shown.length ? color.gray(` … (+${values.length - shown.length}, --full)`) : ''}`);
      }
    }
    const required = params.filter((p) => p.required);
    if (required.length) {
      log(`\nWymagane parametry do front matter:\nparams:`);
      for (const p of required) {
        const example = `${p.name}: ${p.type === 'dictionary' ? (p.dictionary?.[0]?.value ?? '') : ''}`;
        if (!p.requiredIf) {
          log(`  ${example}`);
          continue;
        }
        // wymagany warunkowo — jako komentarz z warunkiem
        const conds = (p.requiredIf.parametersWithValue ?? []).map((c) => {
          const other = params.find((x) => x.id === c.id);
          const values = (other?.dictionary ?? []).filter((d) => c.oneOfValueIds.includes(d.id)).map((d) => d.value);
          return `${other?.name ?? c.id} = ${values.join(' / ') || c.oneOfValueIds.join(' / ')}`;
        });
        log(`  # ${example}   ← tylko gdy ${conds.join(' i ') || 'spełnione warunki requiredIf'}`);
      }
    }
    log(color.gray(`\nZapisano w ${ctx.rel(path.join(ctx.stateDir, `params.${envName}.json`))} (build użyje ID offline)`));
    return 0;
  }

  async function cmdSettings() {
    const api = makeApi();
    let defaults = {};
    let categories = o.category ? [o.category] : [];
    try {
      const project = loadProject(ctx);
      defaults = project.defaults.data;
      if (!categories.length) categories = [...new Set(project.offers.map((x) => x.category).filter(Boolean))];
    } catch {
      // brak ofert — pokazujemy same ustawienia konta
    }
    const mark = (name, key) => (defaults[key] === name ? color.green(' ✓ (w _defaults.md)') : '');
    const groups = [
      ['Cenniki dostaw', '/sale/shipping-rates', 'shippingRates', 'shipping_rate'],
      ['Warunki zwrotów', '/after-sales-service-conditions/return-policies', 'returnPolicies', 'return_policy'],
      ['Reklamacje (rękojmia)', '/after-sales-service-conditions/implied-warranties', 'impliedWarranties', 'implied_warranty'],
      ['Gwarancje', '/after-sales-service-conditions/warranties', 'warranties', 'warranty'],
    ];
    for (const [title, url, field, key] of groups) {
      const list = (await api.get(url)).data?.[field] ?? [];
      log(`\n${color.bold(title)} ${color.gray(`(${key})`)}`);
      if (!list.length) log('  (brak — utwórz w ustawieniach sprzedawcy Allegro)');
      for (const x of list) log(`  ${x.name}  ${color.gray(x.id)}${mark(x.name, key)}`);
      if (defaults[key] && !list.some((x) => x.name === defaults[key])) log(color.red(`  ✗ „${defaults[key]}” z _defaults.md nie istnieje`));
    }
    for (const cat of categories) {
      log(`\n${color.bold(`VAT dla kategorii ${cat}`)} ${color.gray('(tax_subject, tax_rate)')}`);
      try {
        const t = (await api.get('/sale/tax-settings', { query: { 'category.id': cat, countryCode: 'PL' } })).data;
        log(`  podmiot: ${(t.subjects ?? []).map((s) => `${s.value}${s.label ? ` (${s.label})` : ''}`).join(', ') || '—'}`);
        for (const r of t.rates ?? []) log(`  stawki ${r.countryCode}: ${(r.values ?? []).map((v) => `${v.value}${v.exemptionRequired ? ' [wymaga zwolnienia]' : ''}`).join(', ')}`);
        if (t.exemptions?.length) log(`  zwolnienia: ${t.exemptions.map((x) => x.value).join(', ')}`);
      } catch (e) {
        log(color.red(`  ✗ ${e.message}`));
      }
    }
    return 0;
  }

  async function prepare({ defaultAll }) {
    const project = loadProject(ctx);
    const selected = selectOffers(project, args, { all: o.all, defaultAll });
    if (!selected.length) throw new Error(`brak ofert w ${ctx.rel(ctx.offersDir)}/`);
    return { project, selected };
  }

  async function cmdCheck() {
    const { project, selected } = await prepare({ defaultAll: true });
    const ocr = o.ocr ? createOcr(ctx, { log: (s) => errorLog(color.gray(s)) }) : null;
    const api = o.online ? makeApi() : null;
    if (api && !api.hasTokens()) throw new Error(`--online wymaga zalogowania: node allegro.mjs auth --env ${envName}`);
    const result = await runChecks(project, selected, { ocr, api });
    printIssues(result, ctx, log);
    if (!o.ocr || !o.online) log(color.gray(`(bez ${[!o.ocr && '--ocr', !o.online && '--online'].filter(Boolean).join(' i ')})`));
    return result.errors ? 1 : 0;
  }

  async function cmdBuild() {
    const { project, selected } = await prepare({ defaultAll: true });
    const result = await runChecks(project, selected);
    const imageCache = loadImageCache(ctx);
    const paramsCache = loadParamsCache(ctx);
    const previewDir = path.join(ctx.buildDir, 'preview');
    const entries = [];
    let unresolvedImages = 0;
    let unresolvedParams = 0;
    for (const offer of selected) {
      const logical = buildLogicalPayload(offer, project.library);
      const imageUrls = new Map();
      for (const id of offer.gallery) {
        const info = imageInfo(ctx.grafikiDir, project.library, id);
        const cached = info.hash ? imageCache[info.hash] : null;
        if (imageUsable(cached)) imageUrls.set(id, cached.url);
      }
      const paramDefs = paramsCache[offer.category]?.parameters ?? null;
      const resolved = resolvePayload(logical, { imageUrls, paramDefs });
      unresolvedImages += resolved.unresolvedImages.length;
      if (!paramDefs && logical.parameters.length) unresolvedParams++;
      const slug = offer.slug ?? path.basename(offer.name, '.md');
      writeJson(path.join(ctx.buildDir, envName, `${slug}.json`), resolved.payload);
      const issues = result.byOffer.get(offer);
      const file = `${slug}.html`;
      writeFileAtomic(path.join(previewDir, file), renderPreview(offer, project, { env: envName, issues, previewDir, logical }));
      entries.push({ offer, issues, file });
    }
    writeFileAtomic(path.join(previewDir, 'index.html'), renderIndex(entries, project, { env: envName, previewDir }));
    printIssues(result, ctx, log, { summaryOnly: true });
    log(`\nPayloady: ${ctx.rel(path.join(ctx.buildDir, envName))}/<slug>.json`);
    log(`Podgląd:  ${ctx.rel(path.join(previewDir, 'index.html'))}`);
    if (unresolvedImages) log(color.gray(`Zdjęcia bez adresu w ${envName}: ${unresolvedImages} (local-image:<id> — wgra je push)`));
    if (unresolvedParams) log(color.gray(`Parametry po nazwach w ${unresolvedParams} ofertach (ID po: node allegro.mjs params <kategoria> albo push)`));
    return result.errors ? 1 : 0;
  }

  async function cmdPush() {
    const { project, selected } = await prepare({ defaultAll: false });
    const dryRun = Boolean(o['dry-run']);
    const result = await runChecks(project, selected);
    printIssues(result, ctx, log, { summaryOnly: true });
    const api = makeApi();
    if (!dryRun && !api.hasTokens()) throw new Error(`brak tokenów dla ${envName} — uruchom: node allegro.mjs auth --env ${envName}`);
    const { failures } = await pushOffers({ ctx, project, offers: selected, api, checkResult: result, dryRun, force: o.force, skipSandbox: o['skip-sandbox'], reupload: o.reupload, confirm, log, sleepImpl });
    log(failures ? color.red(`\n✗ ${plural(failures, 'oferta nie przeszła', 'oferty nie przeszły', 'ofert nie przeszło')}`) : color.green(`\n✓ gotowe${dryRun ? ' (dry-run — nic nie wysłano)' : ''}`));
    return failures ? 1 : 0;
  }

  async function cmdStatus() {
    const project = loadProject(ctx);
    const state = loadState(ctx);
    const sandbox = envName === 'production' ? loadState(ctx, 'sandbox') : null;
    let remote = new Map();
    const api = makeApi();
    if (!o.local && api.hasTokens()) {
      const ids = Object.values(state).map((r) => r.offerId).filter(Boolean);
      for (let i = 0; i < ids.length; i += 50) {
        const r = await api.get('/sale/offers', { query: { 'offer.id': ids.slice(i, i + 50), limit: 50 } });
        for (const x of r.data.offers ?? []) remote.set(x.id, x);
      }
    } else if (!o.local) log(color.gray(`(brak tokenów ${envName} — tylko stan lokalny; zaloguj: node allegro.mjs auth --env ${envName})`));
    log(`${color.bold(`Środowisko: ${envName}`)}  ${color.gray(ctx.rel(path.join(ctx.stateDir, `${envName}.json`)))}\n`);
    for (const offer of project.offers) {
      const rec = state[offer.slug];
      const hash = payloadHash(buildLogicalPayload(offer, project.library));
      const parts = [`${color.bold(offer.slug)}`, `plik: ${offer.status}`, formatPLN(offer.priceGrossCents ?? 0)];
      if (!rec?.offerId) parts.push(color.gray('nie wysłano'));
      else {
        const r = remote.get(rec.offerId);
        parts.push(`oferta ${rec.offerId}: ${r?.publication?.status ?? rec.status ?? '?'}${r ? '' : color.gray(o.local ? '' : ' (stan z ostatniego push)')}`);
        parts.push(rec.payloadHash === hash ? color.green('aktualna') : color.yellow('zmiany lokalne — push'));
        if (rec.validationErrors) parts.push(color.red(`${rec.validationErrors} błędów walidacji`));
      }
      if (sandbox) {
        const sb = sandbox[offer.slug];
        parts.push(sb?.payloadHash === hash && sb.validationErrors === 0 ? color.green('sandbox OK') : color.yellow('sandbox: brak bezbłędnego szkicu tej wersji'));
      }
      log(parts.join('  ·  '));
    }
    const orphans = Object.keys(state).filter((slug) => !project.offers.some((x) => x.slug === slug));
    for (const slug of orphans) log(color.gray(`${slug}  ·  w state, ale bez pliku w oferty/ (oferta ${state[slug].offerId})`));
    return 0;
  }

  async function cmdPublication(status) {
    const verb = status === 'ACTIVE' ? 'activate' : 'end';
    if (args.length !== 1) throw new UsageError(`podaj jeden slug: node allegro.mjs ${verb} <slug>`);
    const project = loadProject(ctx);
    const [offer] = selectOffers(project, args);
    if (status === 'ACTIVE') {
      if (envName === 'production' && !o.yes) {
        errorLog(color.red('✗ aktywacja na produkcji wymaga --yes (oferta stanie się widoczna dla kupujących)'));
        return 1;
      }
      const result = await runChecks(project, [offer]);
      const rec = loadState(ctx)[offer.slug];
      const hash = payloadHash(buildLogicalPayload(offer, project.library));
      const blockers = [];
      if (result.errors) blockers.push(`check ma ${result.errors} błędów`);
      if (rec?.offerId && rec.payloadHash !== hash) blockers.push('plik zmienił się od ostatniego push — najpierw push');
      if (rec?.validationErrors) blockers.push(`Allegro zgłosiło ${rec.validationErrors} błędów walidacji`);
      if (blockers.length && !o.force) {
        errorLog(color.red(`✗ nie aktywuję ${offer.slug}: ${blockers.join('; ')} (--force, by pominąć)`));
        return 1;
      }
    } else if (envName === 'production' && !(await confirm(`Zakończyć ofertę ${offer.slug} na produkcji?`))) {
      errorLog('przerwano (potwierdź albo użyj --yes)');
      return 1;
    }
    const r = await setPublication({ ctx, api: makeApi(), slug: offer.slug, status, log, sleepImpl });
    const errors = r.validation?.errors ?? [];
    log(`${color.green('✓')} ${offer.slug} (${r.offerId}): ${r.status}`);
    for (const e of errors) log(`  ${color.red('•')} ${e.userMessage || e.message}`);
    if (status === 'ACTIVE' && r.status !== 'ACTIVE' && r.status !== 'ACTIVATING') return 1;
    return 0;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await main();
}
