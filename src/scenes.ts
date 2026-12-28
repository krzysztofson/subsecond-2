/**
 * Product scenes on the notary landing page: app screens rebuilt in HTML and
 * CSS, played step by step. The engine only counts steps; every visual change
 * is a CSS transition on `.is-on`.
 *
 * Markup, inside `<figure data-scene data-steps="900 700 …">` (how long each
 * step stays on screen, in ms; the last one is the hold before the loop):
 * - `data-in="3"`   appears at step 3; with `data-out="5"` it leaves at step 5
 * - `data-at="3"`   gets `.is-on` at step 3, no default look (gaps, rows, chips)
 * - `data-say="0:Brakuje 2|3:Komplet"`  text that changes with the step
 * - `data-count="3"`  counts from 0 to its own number at step 3
 * - `data-tap="3"`  the pointer travels here and clicks during step 3
 * - `data-fly="3" data-to="#id"`  a copy of the value flies to #id at step 3;
 *   `data-fly-as` is the text it turns into on the way
 *
 * Without JS, and with `prefers-reduced-motion`, a scene shows its last step.
 */

import { t } from './i18n';

const EASE = 'cubic-bezier(.45,0,.15,1)';
const FLY_MS = 760;
const TRAVEL_MS = 520;

export function parseSteps(value: string | undefined): number[] {
  return (value ?? '')
    .split(/\s+/)
    .map(Number)
    .filter((ms) => Number.isFinite(ms) && ms > 0);
}

/** `0:A|3:B` → the text for the latest step that has started. */
export function sayAt(value: string, step: number): string {
  let text = '';
  for (const part of value.split('|')) {
    const cut = part.indexOf(':');
    if (Number(part.slice(0, cut)) <= step) text = part.slice(cut + 1);
  }
  return text;
}

/** `1 234,50` style, with as many decimals as the number in the markup has. */
export function formatCount(value: number, decimals: number): string {
  const [whole, rest] = value.toFixed(decimals).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  return rest ? `${grouped},${rest}` : grouped;
}

export class Scene {
  step = 0;
  private readonly app: HTMLElement;
  private readonly steps: number[];
  private readonly pointer: HTMLElement;
  private readonly button: HTMLButtonElement;
  private timers: number[] = [];
  private flying: HTMLElement[] = [];
  private visible = false;
  private paused = false;

  constructor(private readonly root: HTMLElement) {
    this.app = root.querySelector<HTMLElement>('.nt-app')!;
    this.steps = parseSteps(root.dataset.steps);

    this.pointer = document.createElement('span');
    this.pointer.className = 'nt-pointer';
    this.pointer.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M5 2.5v16.2l4.3-4 2.7 6.3 3-1.3-2.7-6.1h6z"/></svg>';
    this.app.append(this.pointer);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'nt-ctl';
    this.button.addEventListener('click', () => this.setPaused(!this.paused));
    root.querySelector('figcaption')?.append(this.button);
    this.labelButton();

    this.lockHeight();
    this.show(0);
  }

  /** The last step is the tallest: keep its height so the page never jumps. */
  lockHeight(): void {
    this.root.classList.add('nt-jump');
    this.root.classList.remove('nt-live');
    this.app.style.minHeight = '';
    const height = this.app.offsetHeight;
    this.root.classList.add('nt-live');
    if (height) this.app.style.minHeight = `${height}px`;
    void this.app.offsetWidth;
    this.root.classList.remove('nt-jump');
  }

  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.run();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.labelButton();
    this.run();
  }

  private labelButton(): void {
    this.button.textContent = this.paused
      ? t({ en: 'Play', pl: 'Odtwórz' })
      : t({ en: 'Pause', pl: 'Zatrzymaj' });
  }

  /** (Re)start the clock of the current step, or stop it. */
  private run(): void {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
    this.root.classList.remove('nt-fading');
    if (!this.visible || this.paused) return;
    this.later(() => this.advance(), this.steps[this.step] ?? 0);
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private advance(): void {
    const next = this.step + 1;
    if (next < this.steps.length) {
      this.show(next);
      this.run();
      this.act(next);
      return;
    }
    // Loop: fade out, jump back to the first step without transitions, fade in.
    this.root.classList.add('nt-fading');
    this.later(() => {
      this.root.classList.add('nt-jump');
      this.show(0);
      void this.app.offsetWidth;
      this.root.classList.remove('nt-jump');
      this.run();
    }, 320);
  }

  /** Put every element in the state it has at `step`. */
  private show(step: number): void {
    this.step = step;
    this.root.dataset.step = String(step);
    this.each('[data-in],[data-at]', (el) => {
      const from = Number(el.dataset.in ?? el.dataset.at);
      const until = Number(el.dataset.out ?? Infinity);
      el.classList.toggle('is-on', step >= from && step < until);
    });
    this.each('[data-say]', (el) => {
      el.textContent = sayAt(el.dataset.say!, step);
    });
    this.pointer.classList.remove('is-tap');
    this.each('.is-pressed', (el) => el.classList.remove('is-pressed'));
    if (step === 0) {
      this.flying.forEach((el) => el.remove());
      this.flying = [];
      this.pointer.classList.remove('is-on');
    }
  }

  /** One-off motion that starts with `step`: flights, counters, clicks. */
  private act(step: number): void {
    this.each(`[data-fly="${step}"]`, (el) => this.fly(el));
    this.each(`[data-count="${step}"]`, (el) => this.count(el));
    const target = this.app.querySelector<HTMLElement>(`[data-tap="${step}"]`);
    if (target) this.tap(target);
    else this.pointer.classList.remove('is-on');
  }

  private fly(source: HTMLElement): void {
    const target = this.app.querySelector<HTMLElement>(source.dataset.to ?? '');
    if (!target || !source.animate) return;
    const base = this.app.getBoundingClientRect();
    const a = source.getClientRects()[0];
    const b = target.getClientRects()[0];
    if (!a || !b) return;

    const chip = document.createElement('span');
    chip.className = 'nt-chip';
    const own = document.createElement('span');
    own.textContent = source.textContent;
    chip.append(own);
    if (source.dataset.flyAs) {
      const token = document.createElement('span');
      token.className = 'nt-token';
      token.textContent = source.dataset.flyAs;
      chip.append(token);
    }
    this.app.append(chip);
    this.flying.push(chip);

    const x = [a.left - base.left, b.left - base.left];
    // The chip is a full line high, the values are not: centre one on the other.
    const y = [a, b].map((box) => box.top - base.top + (box.height - chip.offsetHeight) / 2);
    const lift = Math.min(46, 14 + Math.abs(x[1] - x[0]) * 0.08);
    const at = (px: number, py: number, scale: number) => `translate(${px}px,${py}px) scale(${scale})`;
    chip
      .animate(
        [
          { transform: at(x[0], y[0], 1), opacity: 1 },
          { transform: at((x[0] + x[1]) / 2, (y[0] + y[1]) / 2 - lift, 1.06), opacity: 1, offset: 0.5 },
          { transform: at(x[1], y[1], 1), opacity: 1, offset: 0.92 },
          { transform: at(x[1], y[1], 1), opacity: 0 },
        ],
        { duration: FLY_MS, easing: EASE, fill: 'both' },
      )
      .finished.then(() => chip.remove(), () => {});
  }

  private count(el: HTMLElement): void {
    const final = (el.dataset.final ??= el.textContent!.trim());
    const decimals = final.split(',')[1]?.length ?? 0;
    const value = Number(final.replace(/\s/g, '').replace(',', '.'));
    const start = performance.now();
    const frame = (now: number) => {
      const p = Math.min(1, (now - start) / 620);
      el.textContent = p < 1 ? formatCount(value * (1 - (1 - p) ** 3), decimals) : final;
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private tap(target: HTMLElement): void {
    const base = this.app.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const x = box.left - base.left + box.width * 0.62;
    const y = box.top - base.top + box.height * 0.6;
    this.pointer.style.transform = `translate(${x}px,${y}px)`;
    this.pointer.classList.add('is-on');
    this.later(() => {
      this.pointer.classList.add('is-tap');
      target.classList.add('is-pressed');
    }, TRAVEL_MS);
    this.later(() => {
      this.pointer.classList.remove('is-tap');
      target.classList.remove('is-pressed');
    }, TRAVEL_MS + 240);
  }

  private each(selector: string, fn: (el: HTMLElement) => void): void {
    this.app.querySelectorAll<HTMLElement>(selector).forEach(fn);
  }
}

export function initScenes(root: ParentNode = document): Scene[] {
  const figures = root.querySelectorAll<HTMLElement>('[data-scene]');
  if (!figures.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return [];

  const scenes = new Map<Element, Scene>();
  figures.forEach((figure) => scenes.set(figure, new Scene(figure)));
  const all = [...scenes.values()];

  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => scenes.get(e.target)?.setVisible(e.isIntersecting)),
      { rootMargin: '-22% 0px -22% 0px' },
    );
    figures.forEach((figure) => seen.observe(figure));
  } else {
    all.forEach((scene) => scene.setVisible(true));
  }

  // Heights follow the width of the page and the web fonts.
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    all.forEach((scene) => scene.lockHeight());
  });
  void document.fonts?.ready.then(() => all.forEach((scene) => scene.lockHeight()));

  return all;
}
