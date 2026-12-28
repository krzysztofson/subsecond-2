import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatCount, initScenes, parseSteps, sayAt } from './scenes';

describe('parseSteps', () => {
  it('should read step lengths and skip anything that is not a positive number', () => {
    expect(parseSteps('900 700  1200')).toEqual([900, 700, 1200]);
    expect(parseSteps('900 x 0 -5')).toEqual([900]);
    expect(parseSteps(undefined)).toEqual([]);
  });
});

describe('sayAt', () => {
  it('should return the text of the latest step that has started', () => {
    const say = '0:Do uzupełnienia: 2|2:Do uzupełnienia: 1|4:Dane kompletne';
    expect(sayAt(say, 0)).toBe('Do uzupełnienia: 2');
    expect(sayAt(say, 3)).toBe('Do uzupełnienia: 1');
    expect(sayAt(say, 9)).toBe('Dane kompletne');
  });
});

describe('formatCount', () => {
  it('should group thousands and use a decimal comma', () => {
    expect(formatCount(16737.61, 2)).toBe('16\u00a0737,61');
    expect(formatCount(45, 0)).toBe('45');
  });
});

describe('initScenes', () => {
  const figure = () => document.querySelector<HTMLElement>('[data-scene]')!;
  const on = (id: string) => document.getElementById(id)!.classList.contains('is-on');

  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.lang = 'pl';
    document.body.innerHTML = `
      <figure data-scene data-steps="100 100 500">
        <div class="nt-app">
          <span id="early" data-in="1" data-out="2"></span>
          <span id="late" data-in="2"></span>
          <span id="gap" data-at="1"></span>
          <b id="say" data-say="0:Brakuje 1|2:Komplet">Komplet</b>
        </div>
        <figcaption>Scena</figcaption>
      </figure>
    `;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should play the steps in order and loop back to the first one', () => {
    initScenes();
    expect(figure().dataset.step).toBe('0');
    expect(document.getElementById('say')!.textContent).toBe('Brakuje 1');

    vi.advanceTimersByTime(100);
    expect([on('early'), on('late'), on('gap')]).toEqual([true, false, true]);

    vi.advanceTimersByTime(100);
    expect([on('early'), on('late'), on('gap')]).toEqual([false, true, true]);
    expect(document.getElementById('say')!.textContent).toBe('Komplet');

    vi.advanceTimersByTime(500 + 320);
    expect(figure().dataset.step).toBe('0');
    expect(on('gap')).toBe(false);
  });

  it('should stop on pause and continue from the same step', () => {
    initScenes();
    vi.advanceTimersByTime(100);
    const button = document.querySelector('button')!;
    expect(button.textContent).toBe('Zatrzymaj');

    button.click();
    vi.advanceTimersByTime(5000);
    expect(figure().dataset.step).toBe('1');
    expect(button.textContent).toBe('Odtwórz');

    button.click();
    vi.advanceTimersByTime(100);
    expect(figure().dataset.step).toBe('2');
  });

  it('should not stay faded out when paused right before the loop', () => {
    initScenes();
    vi.advanceTimersByTime(700);
    expect(figure().classList.contains('nt-fading')).toBe(true);
    document.querySelector('button')!.click();
    expect(figure().classList.contains('nt-fading')).toBe(false);
  });

  it('should leave the finished screen alone with reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(initScenes()).toEqual([]);
    expect(figure().classList.contains('nt-live')).toBe(false);
    expect(document.getElementById('say')!.textContent).toBe('Komplet');
    expect(document.querySelector('button')).toBeNull();
  });
});
