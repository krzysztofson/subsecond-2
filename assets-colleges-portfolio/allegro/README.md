# Allegro: oferty subsecond

Folder z ofertami usług subsecond na Allegro: treści, grafiki i narzędzia do publikacji przez API.
Zacznij od pliku **`00-plan-dzialania.md`**. Znajdziesz tam plan, checklistę startu, reklamy i szablony wiadomości.

## Struktura

```
00-plan-dzialania.md      plan działania, Allegro Ads, szablony wiadomości, „Do weryfikacji”
api-info-strona.md        treść strony wymaganej przez API Allegro (User-Agent)
oferty/                   17 ofert w Markdown + _defaults.md (wspólne ustawienia)
grafiki/out/              gotowe grafiki JPG 2560×2560 (sRGB) — do galerii i opisów
grafiki/podglad-grafik.jpg  wszystkie grafiki na jednym arkuszu
grafiki/library.json      metadane grafik (generowane z scripts/library.py)
grafiki/crops.json        kadry z portfolio + maski danych kontaktowych
grafiki/templates/        szablon HTML scen (compose.html)
grafiki/fonts/            Unbounded, Instrument Sans (licencja OFL)
scripts/                  crop.py, library.py, render.mjs, finalize.py
allegro.mjs, lib/         skrypt API (check, build, push…)
```

## Format pliku oferty

Front matter (YAML) + sekcje opisu:

```markdown
---
slug: strona-premium              # trafia do external.id
title: Strona internetowa dla firmy – ...   # 12–75 znaków, min. 3 słowa
title_alt: [...]                  # tytuły do testów A/B (lokalnie)
category: 258980                  # docelowo kategoria końcowa
billing: one-off | monthly        # monthly: liczba sztuk = liczba miesięcy
price_net / vat / price_gross     # brutto = netto × 1,23
gallery: [t01-..., p-..., ...]    # ID grafik z grafiki/out; pierwsza = miniatura
---
<!-- section: image+text -->      # text | image | text+image | image+text | image+image
![opis](../grafiki/out/t01-strona-premium.jpg)
# Nagłówek
Akapit z **pogrubieniem**.
- punkt listy

<!-- private -->
Notatki sprzedawcy — nie trafiają do Allegro.
```

**Zasady treści:**
- Dozwolone są: `#`, `##`, akapity, listy `-` i `1.` oraz `**pogrubienie**`. Wszystko inne (linki, `###`, tabele, emoji) jest niedozwolone.
- Nie wolno umieszczać linków, adresów stron, e-maili, telefonów ani @handle. Unikaj ukośnika `/` w opisach.
- Każde zdjęcie z opisu musi być na liście `gallery`. Galeria może mieć maksymalnie 16 zdjęć.

## Grafiki: jak je wygenerować ponownie

Wymagania: Python 3 z Pillow i Node 24. Do renderowania potrzebny jest Chrome z cache Playwrighta albo ścieżka w zmiennej `CHROME_BIN`. Polecenia uruchamiasz z katalogu `allegro/`:

```bash
python3 scripts/crop.py build
```

```bash
python3 scripts/library.py
```

```bash
node scripts/render.mjs
```

1. `crop.py build` wycina kadry z portfolio i nakłada maski z `grafiki/crops.json`. Wynik trafia do `grafiki/work`.
2. `library.py` zapisuje definicje scen do `grafiki/library.json`.
3. `render.mjs` renderuje sceny do `grafiki/out`. Przerysowuje tylko te, które się zmieniły (`--force` wymusza wszystkie), i tworzy arkusz podglądu.

**Narzędzia pomocnicze:**
- `python3 scripts/crop.py preview <źródło>` tworzy arkusze z linijką do wyznaczania kadrów.
- `python3 scripts/crop.py zoom <źródło> x y w h` pokazuje wycinek w pełnej rozdzielczości.
- `python3 scripts/crop.py review` rysuje obrysy masek do kontroli. Wynik trafia do `grafiki/review`.

**Typy grafik (ID):**
- **`t01`–`t17`** to miniatury: sam produkt, bez tekstu, ikon i logo, każda oferta ma inną.
- **`p-…`** to makiety portfolio stron.
- **`s-…`** to posty z prowadzonych kont.
- **`n-…`** to karty z liczbami i ikonami. Podpis do każdej liczby jest w opisie obok.
- **`r-…`** to schematy procesu i usług.

Na tym Macu zrzuty przez DevTools (`captureScreenshot`) zawieszały się, dlatego `render.mjs` używa trybu `--headless --screenshot`.

## Publikacja przez API

Pliki `.env.example` i `allegro.mjs` dostarcza skrypt API. Konfiguracja:
1. Skopiuj `.env.example` do `.env`.
2. Wpisz client ID i secret swojej aplikacji (najpierw sandbox).
3. Ustaw `ALLEGRO_USER_AGENT`.

Nazwy kluczy w `.env` muszą wyglądać dokładnie tak, bo sandbox i produkcja to osobne aplikacje:
- `ALLEGRO_SANDBOX_CLIENT_ID` i `ALLEGRO_SANDBOX_CLIENT_SECRET` dla aplikacji z sandboksa;
- `ALLEGRO_PROD_CLIENT_ID` i `ALLEGRO_PROD_CLIENT_SECRET` dla aplikacji produkcyjnej;
- `ALLEGRO_USER_AGENT=<nazwa-aplikacji>/1.0.0 (+https://subsecond.app/allegro-api)`. Nazwa musi pasować do aplikacji zarejestrowanej w Allegro, a link do strony z `api-info-strona.md`.

Typowa kolejność:

```bash
node allegro.mjs auth --env production
```

```bash
node allegro.mjs categories 258980 --env production
```

```bash
node allegro.mjs settings --env production
```

```bash
node allegro.mjs check --all --ocr --online --env production
```

```bash
node allegro.mjs build --all
```

```bash
node allegro.mjs push --all --env production
```

| Polecenie | Co robi |
|---|---|
| `auth` | logowanie przez przeglądarkę (device flow) |
| `categories 258980` | wybór kategorii końcowej |
| `settings` | sprawdzenie nazw cenników i polityk |
| `check --all --ocr --online` | walidacja ofert |
| `build --all` | podgląd HTML ofert w `build/preview/` |
| `push --all` | utworzenie nieaktywnych szkiców |

Twoja aplikacja jest produkcyjna (sprawdzone 5.11), więc polecenia mają `--env production`. Bez szkiców w sandboksie `push` na produkcję wymaga `--force`. Ta flaga pomija też błędy `check`, więc uruchamiaj ją dopiero po czystym `check`.

Na produkcję trafiają tylko nieaktywne szkice, a aktywacja wymaga polecenia `activate <slug> --env production --yes`.
