/**
 * Informational cookie notice. Analytics and ad measurement load regardless;
 * this only tells visitors so, and remembers that they've seen it.
 */

import { t } from './i18n';

export const NOTICE_KEY = 'subsecond-notice-ok';

function dismissed(): boolean {
  try {
    return localStorage.getItem(NOTICE_KEY) !== null;
  } catch {
    return false;
  }
}

export function initNotice(): void {
  if (dismissed() || document.getElementById('cookie-notice')) return;

  const notice = document.createElement('div');
  notice.className = 'cookie-notice';
  notice.id = 'cookie-notice';
  notice.setAttribute('role', 'region');
  notice.setAttribute('aria-label', t({ en: 'Cookie notice', pl: 'Informacja o cookies' }));
  notice.innerHTML = `
    <p class="cookie-notice__text">${t({ en: 'We use cookies for analytics and ad measurement.', pl: 'Używamy plików cookie do statystyk i pomiaru reklam.' })}</p>
    <button type="button" class="cookie-notice__btn" data-cursor>OK</button>
  `;

  notice.querySelector('button')?.addEventListener('click', () => {
    try {
      localStorage.setItem(NOTICE_KEY, String(Date.now()));
    } catch {
      // Storage blocked — the notice just reappears next visit.
    }
    notice.remove();
  });

  document.body.appendChild(notice);
}
