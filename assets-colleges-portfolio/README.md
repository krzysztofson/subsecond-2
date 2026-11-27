# Portfolio subsecond: spis treści

Materiały z realizacji (strony WWW i social media) do używania na stronie, w ofertach i w propozycjach dla klientów.
Na końcu: które pliki są już wyeksportowane do strony (`public/portfolio/`) i gdzie zostały użyte.

> Uwaga: folder `allegro/` zawiera `.env` i `.secrets/` (tokeny API). Nie commituj go ani nie wysyłaj nikomu w całości.

## 1. Prezentacje social media (mockupy na jasnym tle)

Gotowe ujęcia „kilka postów na jednym obrazku”. Najlepsze na hero, karty usług i galerie.

| Plik | Rozmiar | Co pokazuje |
| --- | --- | --- |
| `social-media-clinic.png` | 2400×1400 | Klinika chirurgii plastycznej (Artisan Clinic): 10 postów i relacji z prawdziwymi lekarzami, bordo + krem. Najmocniejszy materiał „social media dla klinik”. |
| `social-media-health.png` | 1960×1560 | Salus Feminis, program zdrowia kobiet: przypominajka o badaniach, mit czy fakt, słowo lekarki, moduł programu, pytanie tygodnia, webinar. Róż + śliwka. |
| `social-media-developer.png` | 2840×1580 | Perfekt Invest, deweloper (Łomianki): ogłoszenie osiedla, ceny domów, porównanie typów, liczby, historia okolicy. Granat + beż. |
| `social-media-wedding.png` | 1960×1400 | DECE, dekoracje ślubne: realizacje sal, nowości w sklepie, poradnik o świetle, promocje, lista zakupów. Krem + bordo. |

## 2. Tablice robocze z postami (ciemne tło, z podpisami)

Zrzuty z narzędzia projektowego: siatka postów z nazwami plików nad każdym. Dobre do wycinania pojedynczych postów albo jako „zaplecze” w prezentacji; na stronę lepiej brać mockupy z sekcji 1.

| Plik | Rozmiar | Co pokazuje |
| --- | --- | --- |
| `ac-posty.png` | 3986×2630 | Artisan Clinic, szablony social media (wersja z placeholderami `[Imię Nazwisko]`, `[Data]`). |
| `sf-posty.png` | 4266×2622 | Salus Feminis: formaty pionowe 4:5 i story 9:16 oraz kwadrat/poziome 1:1, 16:9, 1.91:1. |
| `ami-posty.png` | 3580×2648 | AMI Interior, projektantka wnętrz: posty z treści strony (manifest, o mnie, oferta, opinia) i porady projektantki (światło, 60/30/10, zasłony, odległości). |

## 3. Strony WWW (pełne zrzuty, bardzo wysokie)

Całe strony od góry do dołu. Do pokazania trzeba je przyciąć do 1–3 sekcji.

| Plik | Rozmiar | Co pokazuje |
| --- | --- | --- |
| `artisan.png` | 2758×17006 | Artisan Clinic, cała strona kliniki: hero „Sztuka piękna. Precyzja leczenia.”, liczby (11 specjalistów, 70+ zabiegów), obszary zabiegowe z cenami, zespół 11 lekarzy z biogramami, ścieżka „Od rozmowy do rezultatu”, CTA konsultacji, 2 adresy, opinie. |
| `kroplaciszy.png` | 2758×23704 | Obiekt noclegowy w górach: apartamenty z galeriami, cytat na tle zdjęcia z drona, oceny gości 9,2/10 i opinie. |
| `bringthekid.png` | 2758×28800 | Bring the Kid, zajęcia rodzinne/dla dzieci: strona studia z ofertą, grafikiem i zapisami. |
| `ami-www.png` | 1440×7600 | AMI Interior, strona projektantki wnętrz. |
| `ami-oferta.png` | 1440×6700 | AMI Interior, landing page z personalizowaną ofertą. |

## 4. `Portfolio – eksport/`: pojedyncze pliki z projektów (JPG, pełna rozdzielczość)

Posty 2160×2700 (4:5), 2160×2160 (1:1), relacje 2160×3840 (9:16).

- **Artisan Clinic / Social Media** (10): marka, zabieg (plastyka powiek), krok po kroku, poznaj lekarza, cytat, mit czy fakt, pytania pacjentów (story), poradnik „5 zasad po zabiegu” (najlepszy post z case study: 180 zapisów, 42 udostępnienia, 11 DM), umów konsultację (story), dwa adresy.
- **Salus Feminis**: `Szablony social media/` (10 formatów: zapowiedź szkolenia, słowo lekarki, przypominajka, mit czy fakt, okładka karuzeli, webinar LinkedIn, post z linkiem, moduł programu, pytanie tygodnia, trzy filary) oraz pojedyncze posty: „Zanim coś zaboli”, „Lista badań”, „Porozmawiajmy”, „Szkolenie dla firm”, „Program w liczbach”, „Cytat z motylem”.
- **AMI Interior / redesign** (12): trzy kierunki strony (A Editorial Light, B Dark Cinematic, C Soft Arches), 8 postów IG (manifest, o mnie, oferta, opinia, 4 porady), landing „Oferta personalizowana”.
- **Perfekt Invest / redesign** (17): kierunek strony „Jasny edytorial”, posty IG (ogłoszenie, dom z garażem / bez, porównanie, w liczbach, układ domu, Łomianki, Kampinos, dom z dwoma lokalami, kalendarium), story „Umów spotkanie”, 3 posty LinkedIn, widok profilu desktop i telefon.
- **Bring the Kid / Szablony Instagram** (10): manifest marki, zajęcia, grafik tygodnia, cennik i pakiety, poznaj prowadzącą, FAQ rodziców, cytat założycielki, dlaczego warto, zapowiedź zajęć (ciemna), zapisy online.
- **Giosan / nowa strona główna**: wersja 2 „Solar Noir” (fotowoltaika / OZE).

## 5. `allegro/`: oferty usług na Allegro

Narzędzie i treści do publikacji ofert przez API (szczegóły w `allegro/README.md` i `allegro/00-plan-dzialania.md`).

- `oferty/*.md`: 17 ofert z gotowym copy po polsku. Najważniejsze źródła tekstów na stronę: `04-strona-klinika-gabinet.md`, `10-social-media.md`, `11-social-media-klinika.md`, `17-pakiet-strona-social.md`.
- `grafiki/out/`: gotowe grafiki 2560×2560 do galerii ofert (`t*` okładki ofert, `p-*` strony, `s-*` social media, `n-*` liczby, `r-*` procesy). Podgląd wszystkich: `grafiki/podglad-grafik.jpg`.

## 6. Case study: klinika chirurgii plastycznej (Artisan Clinic)

Liczby z 90 dni współpracy (social media + strona). Na stronie: `/pl/social-media/` (pełna tabela) i `/pl/strony-dla-klinik/` (część dotycząca strony).

- Publikacje: ~0,5 → 4 tygodniowo; 7 w 15 tyg. → 52 w 13 tyg.; najdłuższa przerwa 6 tyg. → 3 dni.
- Instagram: zasięg tygodniowy ×2, zapisy ×3, obserwujący +8%.
- Strona: wejścia z IG ok. 40 → 140 / tydz. (×3,5), SEO +45%, podstrony zabiegowe +62%, czas 55 s → 2 min 15 s, odrzucenia 68% → 44%.
- Kontakt: DM o konsultację +40%, formularze +35%, telefon/mapa +50%, konsultacje z IG +25%.
- ROI: konsultacja 400–500 zł, zabieg od 6 500 zł; 2 zabiegi pokryły kwartał komunikacji.
- Cytat: „Wcześniej próbowaliśmy prowadzić profil sami, ale przy 11 lekarzach…” (manager zarządzający kliniką).

## 7. Wyeksportowane do strony (`public/portfolio/`, WebP)

| Plik na stronie | Źródło | Gdzie użyty |
| --- | --- | --- |
| `social-media-clinic.webp` | `social-media-clinic.png` | `/pl/social-media/` hero i galeria |
| `social-media-health.webp` | `social-media-health.png` | `/pl/social-media/` tematy i galeria |
| `social-media-developer.webp` | `social-media-developer.png` | `/pl/social-media/` galeria |
| `social-media-wedding.webp` | `social-media-wedding.png` | `/pl/social-media/` galeria |
| `social-media-interior.webp` | `ami-posty.png` (górny rząd, przycięty) | `/pl/social-media/` galeria |
| `clinic-post-guide.webp`, `-myth`, `-doctor`, `-steps`, `-treatment`, `-brand` | `Portfolio – eksport/Artisan Clinic/Social Media/` | `/pl/social-media/` case study (`treatment` i `brand` w zapasie) |
| `artisan-hero.webp` | `artisan.png`, y 0–1750 | `/pl/strony-dla-klinik/` hero |
| `artisan-pricing.webp` | `artisan.png`, y 5669–7900 | `/pl/strony-dla-klinik/` realizacja |
| `artisan-team.webp` | `artisan.png`, y 7896–10700 | `/pl/strony-dla-klinik/` realizacja |
| `artisan-process.webp` | `artisan.png`, y 11550–12900 | `/pl/strony-dla-klinik/` realizacja |

Niewykorzystane jeszcze na stronie: Bring the Kid, Kropla Ciszy, AMI (strona i oferta), Perfekt Invest (strona), Giosan.
