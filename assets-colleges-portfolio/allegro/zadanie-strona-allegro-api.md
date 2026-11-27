# Zadanie: strona https://subsecond.app/allegro-api

> Przed wysłaniem uzupełnij trzy pola oznaczone `«…»`: nazwę firmy, NIP i e-mail kontaktowy.

## Kontekst

subsecond korzysta z Allegro REST API: wystawia i aktualizuje własne oferty usług z poziomu skryptu. Regulamin API wymaga, żeby każde zapytanie miało nagłówek:

```
User-Agent: subsecond/1.0.0 (+https://subsecond.app/allegro-api)
```

Pod adresem z nagłówka musi być **publiczna strona opisująca aplikację**. Allegro sprawdza ją swoim walidatorem.

**Problem:** dziś `https://subsecond.app/allegro-api` zwraca status 200, ale wyświetla stronę główną (prawdopodobnie przez regułę „catch-all” w routingu). Trzeba dodać osobną stronę pod tym adresem.

## Co zrobić

Dodaj do serwisu subsecond.app jedną nową stronę pod adresem `/allegro-api` z treścią z sekcji „Treść strony”. Poza tym niczego nie zmieniaj.

## Wymagania techniczne

- **Adres:** dokładnie `https://subsecond.app/allegro-api`. Ma zwracać **HTTP 200 bez przekierowania**. Wariant ze ukośnikiem na końcu (`/allegro-api/`) może zwrócić 200 albo przekierować 301 na wersję bez ukośnika.
- **Treść w samym HTML,** bez potrzeby uruchamiania JavaScriptu. Walidator Allegro może nie wykonywać JS, więc jeśli strona jest renderowana po stronie klienta, użyj renderowania po stronie serwera, pliku statycznego albo prerenderu dla tej ścieżki.
- **Nagłówki i znaczniki:**
  - `Content-Type: text/html; charset=utf-8`;
  - `<html lang="pl">`;
  - własny `<title>`: `subsecond – aplikacja Allegro API`;
  - `<meta name="description">`;
  - canonical na ten adres.
- **Dostępność:**
  - bez logowania i bez blokowania botów (także w `robots.txt`);
  - jeśli jest baner cookies, nie może zasłaniać treści.
- **Menu i sitemap:** strona nie musi być w menu ani w sitemapie. Link w stopce jest opcjonalny.
- **Wygląd:** zgodny z resztą serwisu.
  - tło `#0B0B0C`, tekst `#F2F0EA`, akcent `#EBC970`;
  - nagłówki Unbounded, tekst Instrument Sans;
  - prosty, czytelny układ dokumentu z maks. szerokością tekstu ok. 720 px;
  - tabela uprawnień czytelna także na telefonie.
- **Bezpieczeństwo:** na stronie nie może być żadnych sekretów, tokenów ani client ID.

## Treść strony (wstaw 1:1, w HTML)

### subsecond: aplikacja do zarządzania ofertami na Allegro

**Właściciel:** «nazwa firmy», NIP «NIP»
**Kontakt w sprawie aplikacji:** «e-mail kontaktowy»
**Wersja:** 1.0.0
**Identyfikator w nagłówku User-Agent:** `subsecond/1.0.0 (+https://subsecond.app/allegro-api)`

#### Cel i funkcje

subsecond to wewnętrzne narzędzie wiersza poleceń. Służy wyłącznie do zarządzania ofertami jednego sprzedawcy, czyli właściciela aplikacji. Aplikacja:

- publikuje i aktualizuje oferty usług sprzedawcy na podstawie lokalnych plików (tytuł, opis, cena, zdjęcia, parametry);
- wgrywa zdjęcia ofert;
- tworzy oferty jako nieaktywne szkice, a na polecenie sprzedawcy je aktywuje lub kończy;
- odczytuje kategorie, wymagane parametry oraz ustawienia sprzedawcy (cenniki dostaw, warunki zwrotów i reklamacji, stawki VAT), żeby oferty były poprawne przed publikacją.

Aplikacja nie jest udostępniana innym sprzedawcom. Nie przetwarza danych kupujących, nie czyta wiadomości ani zamówień.

#### Autoryzacja (OAuth 2.0)

Aplikacja korzysta z przepływu **Device Flow**:

1. Aplikacja pobiera kod urządzenia.
2. Sprzedawca otwiera adres weryfikacyjny Allegro we własnej przeglądarce, loguje się i zatwierdza dostęp.
3. Aplikacja otrzymuje token dostępu i token odświeżania.

Aplikacja nigdy nie widzi ani nie przechowuje loginu i hasła do konta Allegro.

#### Zakresy uprawnień

| Zakres | Po co |
|---|---|
| `allegro:api:sale:offers:write` | tworzenie i aktualizacja ofert sprzedawcy, wgrywanie zdjęć, aktywacja i zakończenie ofert |
| `allegro:api:sale:offers:read` | odczyt stanu własnych ofert i wyników operacji publikacji |
| `allegro:api:sale:settings:read` | odczyt cenników dostaw, warunków zwrotów i reklamacji oraz stawek VAT |
| `allegro:api:profile:read` | potwierdzenie, na jakim koncie sprzedawcy działa aplikacja |

#### Bezpieczeństwo tokenów

- Tokeny są zapisywane wyłącznie lokalnie, na komputerze sprzedawcy, w pliku dostępnym tylko dla jego konta systemowego.
- Tokeny nie są wysyłane nigdzie poza serwery Allegro, nie trafiają do logów ani do repozytorium kodu.
- Token odświeżania jest wymieniany przy każdym użyciu, zgodnie z zasadami Allegro.
- Identyfikator i sekret aplikacji są przechowywane lokalnie w pliku konfiguracyjnym wyłączonym z kontroli wersji.
- Dostęp można w każdej chwili cofnąć w ustawieniach konta Allegro (powiązane aplikacje).

#### Kontakt

Pytania dotyczące aplikacji: «e-mail kontaktowy»

#### English summary (opcjonalnie, na dole strony)

*subsecond is an internal command-line tool used only by its owner to publish and update their own Allegro service offers from local files. It uses the OAuth 2.0 Device Flow, requests only offer, sales-settings and profile permissions, never processes buyer data, and stores tokens locally with restricted file permissions. Contact: «e-mail kontaktowy».*

## Kryteria akceptacji

1. Poniższe polecenie zwraca `200`:

   ```bash
   curl -s -o /dev/null -w "%{http_code}" https://subsecond.app/allegro-api
   ```

2. Poniższe polecenie zwraca liczbę większą od zera, czyli treść jest w HTML bez JavaScriptu:

   ```bash
   curl -s https://subsecond.app/allegro-api | grep -c "Device Flow"
   ```

   W HTML są też: `allegro:api:sale:offers:write`, nazwa firmy i e-mail kontaktowy.
3. `<title>` strony różni się od tytułu strony głównej.
4. Strona wygląda poprawnie na telefonie i komputerze i pasuje stylem do subsecond.app.
5. Po wdrożeniu Krzysztof sprawdza nagłówek w walidatorze User-Agent w panelu deweloperskim Allegro (wymaga zalogowania).

## Uwagi

- **Nazwa aplikacji:** `subsecond` musi być identyczna jak nazwa aplikacji w panelu deweloperskim Allegro. Jeśli w panelu jest inna nazwa, zmień ją na stronie i w nagłówku (Krzysztof poprawi wtedy swój `.env`).
- **Lista uprawnień:** musi odpowiadać uprawnieniom zaznaczonym przy rejestracji aplikacji. Jeśli zaznaczono więcej, Krzysztof odznacza zbędne w panelu albo dopisujemy je tu z uzasadnieniem.
