# subsecond.app

One-page site for the subsecond boutique web agency. Design B ("Prism"): glass
surfaces, CSS-only animation, Pearl (light) and Onyx (dark) themes, EN copy.

## Stack

- [Vite](https://vitejs.dev/) + vanilla TypeScript (no framework)
- [Vitest](https://vitest.dev/) + jsdom — unit tests

## Commands

```bash
npm install      # install dependencies
npm run dev      # dev server at http://localhost:5173
npm run build    # typecheck + production build to dist/
npm run preview  # preview the production build
npm test         # run unit tests
```

## Structure

- `index.html` + `src/styles/b.css` — homepage (EN only, CSS-only animation)
- `social-media/index.html`, `clinic-websites/index.html` — EN versions of the two landing pages (`/social-media/`, `/clinic-websites/`); the EN homepage links to them from cards under Services and from the footer
- `pl/index.html` — Polish homepage (`/pl/`), a translation of `index.html` plus cards linking to the two PL landing pages; the EN/PL switch in each nav links the two homepages (`hreflang` alternates in both heads)
- `pl/social-media/index.html` — PL landing page for social media (`/pl/social-media/`), built around the plastic surgery clinic case study (before/after table, best post, ROI)
- `pl/strony-dla-klinik/index.html` — PL landing page for clinic websites (`/pl/strony-dla-klinik/`). Each landing page's EN/PL switch and `hreflang` tags point to its counterpart in the other language
- `pl/dla-notariuszy/index.html` — PL landing page for notaries (`/pl/dla-notariuszy/`), PL only, so no `hreflang` or EN/PL switch. Its scenes rebuild screens of the notary app demo (repo `lawyer-notary`) with that demo's data. The before/after numbers are an estimate for an example office and the page says so in three places; drop that wording only once they come from a real client
- `src/scenes.ts` + `src/styles/notary.css` — step-by-step player for those scenes: markup says what happens at which step (`data-steps`, `data-in`, `data-at`, `data-tap`, `data-fly`…, documented at the top of the file), CSS does the motion. Scenes play only while on screen, each has a pause button, and with reduced motion or no JS they show the last step
- `src/i18n.ts` — script-generated text (form and calendar status, cookie notice, theme toggle label) follows `<html lang>`
- `src/site.ts` — entry for the homepages and PL landing pages: attribution, GA4/pixel page view, booking modal, before/after sliders, video review form
- `src/forms.ts` — free video review form: JSON post to Formspark with UTMs, first referrer, first landing page and `submitted_page`; inline success/error, `video_review_submit` GA4 event (beacon transport)
- `src/botpoison.ts` — Botpoison spam protection for both Formspark forms; solving starts when a visitor focuses a form
- `src/styles/widgets.css` — booking modal, Calendly loading state, cookie notice and slider, themed via `--w-*` properties
- `src/theme.ts` — Pearl / Onyx switch; an inline script in each page applies the stored or system theme before first paint
- `designs/` — the B mockup the pages were built from (reference only, not deployed)
- `revenue-review.html` + `src/revenue-review.ts` — EN-only paid landing page at `/revenue-review` (OpenAI Ads destination; `noindex`), same design B styles plus its own section at the end of `b.css`
- `allegro-api.html` — static PL page at `/allegro-api` describing the Allegro REST API app (the URL in its `User-Agent` header; `noindex`); no JS needed, inline styles; `public/_redirects` sends `/allegro-api/` to it with a 301 and `public/_headers` adds `charset=utf-8` to its Content-Type (Cloudflare serves bare `text/html`)
- `src/booking.ts` — Calendly: lazy embeds, booking modal, funnel + conversion tracking from Calendly's postMessage events
- `src/attribution.ts` — keeps UTMs and `oppref` in `sessionStorage` for the session and passes UTMs to Calendly
- `src/tracking.ts` — `oaiq` (OpenAI pixel) and `gtag` (GA4) wrappers; GA4 events queue in `dataLayer` until gtag.js loads (the stub and gtag.js are injected at the top of `<head>`; `?ga_debug=1` turns on DebugView)
- `src/notice.ts` — informational cookie notice (tracking does not depend on it)

## Notes

- Theme choice persists in `localStorage` (`subsecond-b-theme`); with none stored, pages follow the system setting.
- `prefers-reduced-motion` turns off every animation and transition on the design B pages.
- Do not add CSS `scroll-behavior: smooth`.

## Spam protection

- Both forms post to the same Formspark form with a `_botpoison` solution. Copy `.env.example` to `.env` and set `VITE_BOTPOISON_PUBLIC_KEY` (`pk_…`) before building; it is read at build time, so a build without it sends no solution and Formspark rejects every submission once Botpoison is on.
- The secret key (`sk_…`) belongs in Formspark's form settings, never in this repo or the bundle. `.env` is gitignored.

## Tracking

- The OpenAI Measurement Pixel (`OPENAI_PIXEL_ID`) and GA4 (`GA_ID`) from `src/config.ts` are injected into every HTML page by the `injectTracking()` plugin in `vite.config.ts`. Pixel debug logging is on for `localhost` or with `?oaiq_debug=1`.
- **Primary conversion:** `lead_created` fires once per successful Calendly booking (`calendly.event_scheduled`), with the Calendly invitee UUID as `event_id`. Opening Calendly or clicking a CTA never counts as a lead.
- GA4 funnel events: `openai_lp_view`, `revenue_review_cta_click`, `booking_cta_click`, `calendly_opened`, `calendly_date_selected`, `calendly_booking_completed`, `video_review_cta_click`, `video_review_submit`, `video_review_error`, `fallback_form_submit`.
- Never strip the query string on the way in: the pixel reads `oppref` from the landing URL. `/revenue-review` is served without a redirect.
- Bookings made on calendly.com directly (the "open in a new tab" fallback) carry UTMs but don't fire the pixel conversion.
- Ad destination: `https://subsecond.app/revenue-review?utm_source=openai&utm_medium=paid&utm_campaign=revenue_review&utm_content=<creative>`
