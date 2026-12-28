import { getLeadAttribution } from './attribution';
import { BOTPOISON_FIELD, getBotpoisonSolution, prepareBotpoison } from './botpoison';
import { trackEvent } from './tracking';
import { t } from './i18n';

/**
 * Normalise what people actually type into a "website address" field —
 * `yourclinic.com`, `www.clinic.pl/about`, `https://clinic.com` — into an
 * absolute http(s) URL. Returns null for anything that isn't a public host.
 */
export function normalizeSiteUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || /\s/.test(value)) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!/\.[a-z][a-z\d-]+$/i.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

const MESSAGES_BY_LANG = {
  en: {
    badUrl: 'Enter your website address, e.g. ',
    exampleUrl: 'yourclinic.com',
    sending: 'Sending…',
    sent: 'Thanks! Your video review is on its way. Expect it in your inbox within 3 business days.',
    error: 'That didn’t go through. Try again, or email hello@subsecond.app.',
  },
  pl: {
    badUrl: 'Wpisz adres swojej strony, np. ',
    exampleUrl: 'twojaklinika.pl',
    sending: 'Wysyłam…',
    sent: 'Dziękuję! Nagranie z analizą jest w drodze. Trafi na Twoją skrzynkę w ciągu 3 dni roboczych.',
    error: 'Nie udało się wysłać. Spróbuj ponownie albo napisz na hello@subsecond.app.',
  },
};

const messages = () => t(MESSAGES_BY_LANG);

type FormState = 'idle' | 'sending' | 'sent' | 'error';

function setState(form: HTMLFormElement, state: FormState): void {
  form.dataset.state = state;
  const status = form.querySelector<HTMLElement>('[data-form-status]');
  if (status) status.textContent = state === 'idle' ? '' : messages()[state];
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button) button.disabled = state === 'sending';
}

/**
 * Free video review forms (`form[data-review-form]`): website + email, sent
 * to Formspark as JSON with the session's attribution so the lead keeps its
 * source and a Botpoison solution so it passes spam protection.
 * Logs `video_review_submit` to GA4; not an OpenAI conversion — only a
 * completed booking is.
 */
export function initReviewForms(root: ParentNode = document): void {
  root.querySelectorAll<HTMLFormElement>('form[data-review-form]').forEach((form) => {
    const site = form.querySelector<HTMLInputElement>('input[name="site_url"]');
    site?.addEventListener('input', () => site.setCustomValidity(''));
    form.addEventListener('focusin', prepareBotpoison);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.dataset.state === 'sending' || form.dataset.state === 'sent') return;

      const siteUrl = site ? normalizeSiteUrl(site.value) : null;
      if (site && !siteUrl) {
        // The placeholder already shows an address that fits the page's audience.
        const example = site.placeholder.includes('.') ? site.placeholder : messages().exampleUrl;
        site.setCustomValidity(messages().badUrl + example);
        site.reportValidity();
        return;
      }

      const placement = form.dataset.reviewForm ?? 'unknown';
      const fields = Object.fromEntries(
        Array.from(new FormData(form).entries()).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      );
      const payload = {
        ...fields,
        ...(siteUrl ? { site_url: siteUrl } : {}),
        ...getLeadAttribution(),
        placement,
      };

      setState(form, 'sending');
      try {
        const solution = await getBotpoisonSolution();
        if (solution) Object.assign(payload, { [BOTPOISON_FIELD]: solution });
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`Form endpoint answered ${res.status}`);
        setState(form, 'sent');
        // Beacon transport: the hit survives the page being hidden or closed right after.
        trackEvent('video_review_submit', {
          placement,
          page_location: window.location.href,
          transport_type: 'beacon',
        });
      } catch {
        setState(form, 'error');
        trackEvent('video_review_error', { placement });
      }
    });
  });
}
