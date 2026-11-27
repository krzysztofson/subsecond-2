/**
 * The site ships in English (`/`) and Polish (`/pl/…`). Script-generated
 * text (form status, calendar status, cookie notice, theme toggle) picks
 * its language from `<html lang>`, so each page only needs the right attribute.
 */

export type Lang = 'en' | 'pl';

export function pageLang(): Lang {
  return document.documentElement.lang.toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

/** Pick the string for the current page language. */
export function t<T>(copy: Record<Lang, T>): T {
  return copy[pageLang()];
}
