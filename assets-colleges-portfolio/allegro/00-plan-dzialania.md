# Plan działania: subsecond na Allegro

Cel: pozyskiwać klientów na strony internetowe, social media i opiekę „done for you” przez Allegro. Oferty są jednym kanałem sprzedaży i budowania zaufania (bezpieczne zakupy, oceny, faktura). Pokazują portfolio i konkretne pakiety ze stałą ceną.

**Założenia:**
- **Pomagamy firmom więcej zarabiać.** Każda oferta mówi językiem efektów: więcej rezerwacji, zapytań i konsultacji.
- **Done for you.** Klient opisuje potrzebę, a całą resztę robimy za niego.
- **Doświadczenie i piękne projekty.** Działamy od 2019 roku, mamy ponad 30 firm i portfolio z 7 branż.
- **Liczby.** Bierzemy je ze strony subsecond.app. Brakujące są oznaczone w tabeli „Do weryfikacji”.

---

## 1. Zestaw ofert: fala 1 (17 ofert)

Na Allegro podajemy cenę brutto, z VAT 23%. W opisach jest też kwota netto.

| # | Plik | Oferta | Netto | Brutto | Kategoria | Kampania |
|---|---|---|---|---|---|---|
| 01 | `oferty/01-strona-premium.md` | Strona premium dla firmy | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 02 | `oferty/02-landing-page.md` | Landing page | 2 000 | 2 460 | Usługi informatyczne | K1 |
| 03 | `oferty/03-nowa-strona-glowna.md` | Nowa strona główna (redesign) | 1 500 | 1 845 | Usługi informatyczne | K1 |
| 04 | `oferty/04-strona-klinika-gabinet.md` | Strona dla kliniki i gabinetu | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 05 | `oferty/05-strona-noclegi.md` | Strona dla apartamentów i noclegów | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 06 | `oferty/06-strona-deweloper.md` | Strona inwestycji deweloperskiej | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 07 | `oferty/07-strona-projektant-wnetrz.md` | Strona dla projektanta wnętrz | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 08 | `oferty/08-strona-fotowoltaika-oze.md` | Strona dla firmy fotowoltaicznej | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 09 | `oferty/09-strona-szkola-zajecia.md` | Strona dla szkoły i zajęć | 3 000 | 3 690 | Usługi informatyczne | K1 |
| 10 | `oferty/10-social-media.md` | Prowadzenie social media | 1 000 / mies. | 1 230 / mies. | Usługi dla firm | K2 |
| 11 | `oferty/11-social-media-klinika.md` | Social media dla kliniki | 1 000 / mies. | 1 230 / mies. | Usługi dla firm | K2 |
| 12 | `oferty/12-social-media-deweloper.md` | Social media dla dewelopera | 1 000 / mies. | 1 230 / mies. | Usługi dla firm | K2 |
| 13 | `oferty/13-audyt-strony.md` | Audyt strony na wideo | 200 | 246 | Usługi informatyczne | K3 |
| 14 | `oferty/14-opieka-nad-strona.md` | Opieka nad stroną | 600 / mies. | 738 / mies. | Usługi informatyczne | K3 |
| 15 | `oferty/15-przyspieszenie-strony.md` | Przyspieszenie strony | 900 | 1 107 | Usługi informatyczne | K3 |
| 16 | `oferty/16-asystent-ai.md` | Asystent AI 24/7 | 1 500 | 1 845 | Usługi informatyczne | K3 |
| 17 | `oferty/17-pakiet-strona-social.md` | Strona + 3 miesiące social media | 5 400 | 6 642 | Usługi informatyczne | K1 |

**Zasady zestawu:**
- **Bez duplikatów.** Każda oferta ma własny tytuł, własną miniaturę (`t01`–`t17`), własny zakres i własny opis. Według moderatorów duplikat to ta sama oferta pod względem tytułu, ceny, miniatury i parametrów.
- **Usługi miesięczne** (10–12 i 14): liczba sztuk oznacza liczbę miesięcy, bo Allegro nie ma płatności cyklicznych. Ustaw rabaty ilościowe w Sales Center:
  - social media: od 3 sztuk, np. −5%;
  - opieka: przy 12 sztukach, np. −10%.

  Dopiero gdy rabaty będą aktywne, możesz o nich wspomnieć w opisach.
- **Audyt (13)** to oferta wejściowa: tanio, szybko i daje pierwsze oceny. Jeśli klient w ciągu 30 dni kupi stronę, zwróć mu kwotę audytu jako zwrot części płatności.
- **Stan magazynowy** to 2–3 sztuki dla projektów i do 12 dla usług miesięcznych. Uczciwie pokazuje, że pracuje jedna osoba.
- **Kategorie:** podałem kategorie nadrzędne (258980, 258981). Konkretną kategorię końcową ustalisz poleceniem `node allegro.mjs categories 258980` albo w formularzu Allegro.

---

## 2. Co jest gotowe

| Element | Gdzie |
|---|---|
| 17 ofert: tytuł i tytuły do testów, cena, galeria, opis w sekcjach, FAQ, notatki | `oferty/*.md` |
| Wspólne ustawienia ofert (dostawa, zwroty, VAT, lokalizacja) | `oferty/_defaults.md` |
| 48 grafik 2560×2560 (17 miniatur i 31 grafik do galerii i opisów) | `grafiki/out/*.jpg` |
| Podgląd wszystkich grafik na jednym arkuszu | `grafiki/podglad-grafik.jpg` |
| Źródła grafik (kadry, maski danych kontaktowych, sceny) | `grafiki/crops.json`, `scripts/library.py` |
| Treść strony wymaganej przez API Allegro | `api-info-strona.md` |
| Instrukcja generowania grafik i publikacji | `README.md` |

Grafiki są zgodne z zasadami Allegro:
- na miniaturach jest sam produkt (okna przeglądarki, urządzenia, posty), bez dopisanego tekstu, ikon i logo;
- w galerii są liczby i ikony, a podpisy do nich stoją w opisie obok;
- dane kontaktowe klientów (telefony, e-maile, adresy, @handle, domeny) zamaskowałem i sprawdziłem OCR-em;
- obrazy nie są generowane przez AI, więc nie trzeba ich tak oznaczać.

---

## 3. Twoje kroki przed startem (checklista)

- [ ] **Konto firmowe Allegro**: faktury VAT, 16 zdjęć w ofercie, dane firmy.
- [ ] **Cennik dostawy dla usług** o nazwie „Usługi elektroniczne”: dostawa elektroniczna, 0 zł. Nazwa musi pasować do `_defaults.md`.
- [ ] **Warunki zwrotów** i **warunki reklamacji** dla usług, obie o nazwie „Usługi”. Uwzględnij, że przy usługach prawo konsumenta do odstąpienia od umowy wygasa po pełnym wykonaniu usługi za jego zgodą. Treść warto skonsultować.
- [x] **Lokalizacja** w `oferty/_defaults.md`: województwo, miasto, kod (uzupełnione 5.11).
- [ ] **Prowizja**: sprawdź w kalkulatorze opłat Allegro dla kategorii usług i zdecyduj, czy wliczasz ją w cenę.
- [x] **Zgody klientów** na pokazanie projektów (Artisan Clinic, AMI Interior, Perfekt Invest, Kropla Ciszy, Salus Feminis, Bring the Kid, Giosan) — potwierdzone 5.11.
- [ ] **Allegro Ads**: aktywuj konto reklamowe i ustal sposób płatności.
- [x] **Aplikacja API:** zarejestrowana jest aplikacja **produkcyjna** (allegro.pl). Sprawdziłem to 5.11: device flow działa w produkcji, a sandbox odrzuca te dane. `.env` jest ustawiony na klucze `ALLEGRO_PROD_…`.
- [ ] **Strona z `api-info-strona.md`** pod adresem `https://subsecond.app/allegro-api`. Teraz pod tym adresem wyświetla się strona główna, więc treść trzeba opublikować jako osobną stronę. Nazwa w User-Agent (`subsecond`) musi być taka sama jak nazwa aplikacji w panelu Allegro.
- [ ] **Opcjonalnie sandbox do próby generalnej:** osobne konto firmowe i aplikacja w sandboksie Allegro (klucze `ALLEGRO_SANDBOX_…`). Bez tego szkice idą od razu do produkcji jako nieaktywne (punkt 4).
- [ ] **Do API (dalej):**
  - uzupełnienie `.env`: client ID i secret wpisujesz sam, nikomu ich nie przekazujesz. Nazwy kluczy to `ALLEGRO_SANDBOX_CLIENT_ID` / `ALLEGRO_SANDBOX_CLIENT_SECRET` dla sandboksa albo `ALLEGRO_PROD_…` dla produkcji, plus `ALLEGRO_USER_AGENT` (szczegóły w `README.md`).

---

## 4. Wystawienie ofert

### Ścieżka A: skrypt API (zalecana)

Twoja aplikacja jest produkcyjna, więc polecenia wymagają `--env production`. `ALLEGRO_ENV` jest celowo nieustawione, żeby produkcji nie dało się użyć przypadkiem.

```bash
node allegro.mjs auth --env production
```
Logujesz się w przeglądarce kodem urządzenia.

```bash
node allegro.mjs categories 258980 --env production
```
Wybierasz kategorię końcową i wpisujesz ją w plikach ofert. Jeśli kategoria jest tylko na ogłoszenia, skrypt to pokaże i się zatrzymujemy.

```bash
node allegro.mjs settings --env production
```
Sprawdzasz nazwy cennika, zwrotów i reklamacji oraz stawki VAT.

```bash
node allegro.mjs check --all --ocr --online --env production
```
Musi przejść bez błędów.

```bash
node allegro.mjs push --all --env production --force
```
Tworzy 17 nieaktywnych szkiców, niewidocznych dla kupujących. `--force` jest potrzebne tylko dlatego, że nie ma szkiców w sandboksie. Ta flaga pomija też blokadę z `check`, więc wysyłaj dopiero po czystym `check`. Jeśli zarejestrujesz aplikację w sandboksie, najpierw `push --env sandbox`, a potem produkcja bez `--force`.

Potem:
1. Przegląd szkiców w Sales Center.
2. Aktywacja 2–3 ofert (`activate <slug> --env production --yes`).
3. Obserwacja moderacji przez 1–2 dni, potem aktywacja reszty.

### Ścieżka B: ręcznie w formularzu Allegro

Dla każdej oferty z pliku `.md`:
1. **Tytuł:** pole `title`.
2. **Kategoria:** Firma i usługi → Usługi → Usługi informatyczne albo Usługi dla firm. Wybierz najbliższą kategorię końcową.
3. **Zdjęcia:** pliki z `grafiki/out/` w kolejności z listy `gallery`. Pierwsze zdjęcie to miniatura.
4. **Opis:** każda sekcja `<!-- section: ... -->` to osobny wiersz edytora z tym samym układem (tekst, zdjęcie, tekst + zdjęcie, zdjęcie + tekst albo dwa zdjęcia). Nagłówek `#` to „Tytuł”, `##` to „Podtytuł”, `**tekst**` to pogrubienie. Notatek po `<!-- private -->` nie kopiujesz.
5. **Cena:** `price_gross`. **Faktura:** VAT 23%.
6. **Liczba sztuk:** `stock`. **Czas wysyłki:** 24 h. **Dostawa:** „Usługi elektroniczne”.
7. **Wiadomość do sprzedającego:** obowiązkowa, z podpowiedzią z pola `message_to_seller.hint`, jeśli kategoria na to pozwala.

---

## 5. Harmonogram

| Kiedy | Co |
|---|---|
| Tydzień 0 | Checklista z punktu 3, nieaktywne szkice (sandbox, jeśli powstanie, albo od razu produkcja), Twoja akceptacja treści i grafik |
| Tydzień 1, dni 1–2 | Aktywacja 3 ofert (01, 10, 13), obserwacja moderacji |
| Tydzień 1, dni 3–5 | Aktywacja pozostałych 14 ofert i start kampanii Ads |
| Tygodnie 1–2 | Test reklam (punkt 6), odpowiedzi na pytania w ciągu 1 h w godzinach pracy |
| Koniec tygodnia 2 | Pierwszy przegląd: zmiana miniatur lub tytułów tam, gdzie CTR jest niski |
| Tygodnie 3–4 | Optymalizacja budżetu i pierwsze oceny z audytów |
| Dzień 30 | Decyzja o fali 2 i o wyłączeniu ofert bez ruchu |

---

## 6. Reklama: Allegro Ads, 30 zł dziennie

**Format:** oferty sponsorowane, rozliczane za kliknięcie (CPC). Budżet dzienny to średnia, więc w pojedyncze dni wydatki mogą być wyższe lub niższe. Kategoria usług jest mała, dlatego budżet może nie schodzić w całości. To normalne.

| Kampania | Oferty | Budżet dzienny | Cel |
|---|---|---|---|
| K1 „Strony WWW” | 01–09, 17 | 20 zł | zapytania i sprzedaż stron |
| K2 „Social media” | 10–12 | 10 zł | sprzedaż miesięcy prowadzenia |
| K3 „Szybkie usługi” | 13–16 | — | bez reklamy (decyzja 6.11.2026: budżet przeniesiony do K1) |

- **Stawka startowa:** sugerowana CPC z panelu. Nie schodź poniżej minimum kategorii.
- **Harmonogram:**
  - test przez 14 dni (ok. 420 zł);
  - potem 14 dni optymalizacji;
  - przegląd co tydzień, np. w poniedziałek.

**Reguły decyzyjne** (po co najmniej 7 dniach i 100 kliknięciach w kampanii):

| Sygnał | Decyzja |
|---|---|
| CTR oferty < 0,5% | Zmień miniaturę albo tytuł na alternatywny z pliku oferty (`title_alt`) |
| ~100 kliknięć, 0 pytań, 0 sprzedaży | Popraw pierwszą sekcję opisu lub cenę albo wyłącz ofertę z kampanii |
| Oferta z pytaniami lub sprzedażą | Przesuń do niej budżet z najsłabszej kampanii |
| Budżet nie schodzi | Dodaj oferty do kampanii albo podnieś stawki o 10–20% |
| Po 30 dniach | Zostaw najlepsze oferty, przygotuj falę 2 |

**Arkusz wyników** (wypełniaj co tydzień, np. w arkuszu Google):

| Tydzień | Oferta | Wyświetlenia | Kliknięcia | CTR | Śr. CPC | Koszt | Pytania | Obserwujący | Sprzedaż | Koszt pytania | Decyzja |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 01 | | | | | | | | | | |
| 1 | 13 | | | | | | | | | | |

---

## 7. Obsługa po zakupie: szablony wiadomości

Wszystko odbywa się w Centrum Wiadomości Allegro. Allegro może blokować linki i dane kontaktowe w wiadomościach. Przed startem sprawdź, jak przekazywać link do spotkania online i plików (np. nagrania audytu), żeby nie łamać zasad.

**1. Powitanie i brief (w ciągu 24 h od zakupu)**

> Dzień dobry, dziękuję za zakup! Jestem Krzysztof i osobiście zajmę się Twoim projektem. Żeby dobrze zacząć, odpowiedz proszę na kilka pytań:
> 1. Czym zajmuje się Twoja firma i co ją wyróżnia?
> 2. Kim są Twoi najlepsi klienci?
> 3. Co ma zrobić odwiedzający: zadzwonić, zarezerwować, wysłać zapytanie?
> 4. Jakie strony lub marki Ci się podobają i dlaczego?
> 5. Jakie masz materiały: logo, zdjęcia, teksty?
> 6. Na kiedy potrzebujesz efektu?
>
> Zaproponuj też 2–3 terminy na 30-minutową rozmowę online w tym tygodniu.

**2. Harmonogram (po rozmowie)**

> Dziękuję za rozmowę! Plan: projekt do akceptacji do [data], poprawki do [data], start do [data]. Na każdym etapie dam znać tutaj w wiadomościach.

**3. Projekt do akceptacji**

> Projekt jest gotowy do akceptacji. Opisz uwagi w punktach. Poprawki są bez limitu, więc śmiało pisz wszystko, co przychodzi Ci do głowy.

**4. Przekazanie i prośba o ocenę**

> Gotowe, strona jest online! Przez 30 dni poprawiam wszystko, co trzeba. Jeśli jesteś zadowolony, będę wdzięczny za ocenę na Allegro. Jako jednoosobowej firmie bardzo mi to pomaga.

**5. Usługi miesięczne: przypomnienie o przedłużeniu (7 dni przed końcem)**

> Za tydzień kończy się opłacony miesiąc. Jeśli chcesz kontynuować, kup kolejny miesiąc w tej samej ofercie. Plan na następny miesiąc jest już gotowy do akceptacji.

---

## 8. Do weryfikacji

### Liczby ze strony subsecond.app

Są spójne ze stroną. Upewnij się tylko, że możesz je obronić.

| Liczba | Gdzie użyta |
|---|---|
| +27% rezerwacji online w 90 dni (średnio) | strony 01–09, 17 |
| poniżej 1,5 s ładowania, 2 kliknięcia do rezerwacji | strony, audyt |
| +18% zapytań z tego samego ruchu | 02, 08, 13, 14 |
| poniżej 5 min odpowiedzi, co 5. rezerwacja poza godzinami | 16 |
| ≤2 dni robocze na zmianę, 9 na 10 klientów przedłuża | 01, 14, 17 |
| 30+ firm, od 2019 roku | wszystkie |
| klinika: +58% rezerwacji, +41% czasu, −34% odrzuceń | 04 |
| klinika urody: +44%, z 5 do 1 kliknięcia, 120+ cen | 04, 13 |
| social media w klinice: +240%, 2,4×, +35% wizyt z IG, +20% konsultacji | 10, 11, 17 |
| szybkość (B2B): −69%, 0,7 s, 0 ms, wynik 96, +34% konwersji | 02, 15 |

### Twoje decyzje (5.11.2026)

- **Terminy:** wszystkie realizacje projektów trwają 1–2 tygodnie (strony, landing, nowa strona główna, pakiet). Krótsze terminy zostały bez zmian: audyt 3 dni robocze, opieka do 2 dni roboczych, przyspieszenie 5–7 dni roboczych.
- **Poprawki:** bez limitu, w ramach zakresu oferty.
- **Zgody klientów** na pokazanie projektów: potwierdzone.

### Założenia dopisane przeze mnie (do potwierdzenia lub zmiany)

| Założenie | Oferta |
|---|---|
| Landing: do 8 sekcji, 14 dni wsparcia | 02 |
| Nowa strona główna: 2 kierunki graficzne w cenie | 03 |
| Strona do 6 podstron, 30 dni wsparcia, „prosty panel do edycji” (jaka technologia?) | 01, 04–09, 17 |
| Integracje: systemy rezerwacji (np. Booksy, ZnanyLekarz), channel manager, płatności za zapisy | 04, 05, 09 |
| Portfolio do 12 projektów na start, szablon oferty personalizowanej w cenie | 07 |
| Audyt: nagranie ok. 15 min, zwrot kosztu przy zakupie strony w 30 dni | 13 |
| Opieka: do 5 zgłoszeń w miesiącu, 1 usprawnienie konwersji w miesiącu | 14 |
| Przyspieszenie: 5–7 dni roboczych, cel 90+ (bez gwarancji) | 15 |
| Asystent AI: kanały (strona + social media), koszty od 2. miesiąca, umowa o danych | 16 |
| Social media: plan w 7 dni roboczych, zdjęcia z banków, zakres LinkedIn | 10–12 |
| „Kilkanaście procent” prowizji portali rezerwacyjnych | 05 |
| Rabaty ilościowe: wspomnieć dopiero po ustawieniu w Sales Center | 10–12, 14 |

Liczb z innych firm nie przypisywałem nazwanym klientom. W ofertach branżowych bez własnego case study (05–09, 12) są tylko średnie ogólne.

---

## 9. Fala 2 (po 2–4 tygodniach danych)

- interaktywny cennik usług (moduł na stronę, ok. 900 zł netto), dobre dla klinik i salonów
- oferta handlowa jako strona www (ok. 1 200 zł netto), bazująca na projekcie AMI
- prowadzenie LinkedIn dla firmy lub eksperta (1 000 zł netto za miesiąc)
- social media dla projektanta wnętrz
- testy A/B konwersji jako abonament (ok. 800 zł netto za miesiąc)
- pakiet startowy profilu w social media (bio, wyróżnione relacje, 9 pierwszych postów)
- automatyzacja przez API: wiadomość z briefem po zakupie, przypomnienia o przedłużeniu, statystyki ofert

---

## 10. Zasady i ryzyka (ściąga)

- **Zero kontaktu poza Allegro przed zakupem.** W opisach i na zdjęciach nie ma telefonów, e-maili, linków ani nazwy domeny. Pytania tylko przez „Zapytaj sprzedającego”.
- **Zdjęcia:**
  - na miniaturze nie może być tekstu, logo ani ikon;
  - w galerii nie może być dopisanego tekstu ani Twojego logo, ale liczby i ikony są dozwolone.
- **Kategoria tylko na ogłoszenia.** Jeśli kategoria końcowa okaże się wyłącznie ogłoszeniowa (płatna), skrypt to wykryje. Wtedy zatrzymujemy się i zmieniamy model.
- **Duplikaty.** Nie kopiuj ofert 1:1. Nowa oferta zawsze dostaje nowy tytuł, miniaturę i zakres.
- **Moderacja.** Aktywuj oferty stopniowo. Jeśli Allegro usunie zdjęcie, w powiadomieniu będzie powód. Podmienimy grafikę i opublikujemy ponownie.
