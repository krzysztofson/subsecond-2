# Treść strony informacyjnej dla aplikacji Allegro API

Regulamin Allegro REST API wymaga, żeby każde zapytanie miało nagłówek `User-Agent` w formacie `NazwaAplikacji/wersja (+adres strony)`. Pod adresem z nagłówka musi być publiczna strona, która opisuje aplikację. Poniżej gotowa treść. Opublikuj ją pod adresem użytym w `.env` (domyślnie `https://subsecond.app/allegro-api`), uzupełnij pola w nawiasach kwadratowych i sprawdź nagłówek walidatorem w panelu deweloperskim Allegro (zakładka User-Agent).

Nagłówek w `.env`:

```
ALLEGRO_USER_AGENT=subsecond/1.0.0 (+https://subsecond.app/allegro-api)
```

Nazwa w nagłówku (`subsecond`) musi być identyczna jak nazwa aplikacji zarejestrowanej w Allegro. Jeśli w panelu aplikacja nazywa się inaczej, zmień nazwę w `.env` i na tej stronie.

**Uwaga (5.11.2026):** pod adresem `https://subsecond.app/allegro-api` serwer zwraca na razie stronę główną. Poniższą treść trzeba opublikować jako osobną stronę pod tym adresem.

---

## subsecond: aplikacja do zarządzania ofertami na Allegro

**Właściciel:** [nazwa firmy, NIP]
**Kontakt w sprawie aplikacji:** [adres e-mail]
**Wersja:** 1.0.0

### Cel i funkcje

Aplikacja subsecond to wewnętrzne narzędzie wiersza poleceń. Służy wyłącznie do zarządzania ofertami jednego sprzedawcy, czyli właściciela aplikacji. Aplikacja:

- publikuje i aktualizuje oferty usług sprzedawcy na podstawie lokalnych plików (tytuł, opis, cena, zdjęcia, parametry);
- wgrywa zdjęcia ofert;
- tworzy oferty jako nieaktywne szkice, a na polecenie sprzedawcy je aktywuje lub kończy;
- odczytuje kategorie, wymagane parametry oraz ustawienia sprzedawcy (cenniki dostaw, warunki zwrotów i reklamacji, stawki VAT), żeby oferty były poprawne przed publikacją.

Aplikacja nie jest udostępniana innym sprzedawcom. Nie przetwarza danych kupujących, nie czyta wiadomości ani zamówień.

### Autoryzacja (OAuth 2.0)

Aplikacja korzysta z przepływu **Device Flow**. Sprawdza się on w aplikacji bez przeglądarki uruchamianej na komputerze sprzedawcy:

1. Aplikacja pobiera kod urządzenia.
2. Sprzedawca otwiera adres weryfikacyjny Allegro we własnej przeglądarce, loguje się i zatwierdza dostęp.
3. Aplikacja otrzymuje token dostępu i token odświeżania.

Aplikacja nigdy nie widzi ani nie przechowuje loginu i hasła do konta Allegro.

### Zakresy uprawnień (scopes)

| Zakres | Po co |
|---|---|
| `allegro:api:sale:offers:write` | tworzenie i aktualizacja ofert sprzedawcy, wgrywanie zdjęć, aktywacja i zakończenie ofert |
| `allegro:api:sale:offers:read` | odczyt stanu własnych ofert i wyników operacji publikacji |
| `allegro:api:sale:settings:read` | odczyt cenników dostaw, warunków zwrotów i reklamacji oraz stawek VAT |
| `allegro:api:profile:read` | potwierdzenie, na jakim koncie sprzedawcy działa aplikacja |

### Bezpieczeństwo tokenów

- Tokeny są zapisywane wyłącznie lokalnie, na komputerze sprzedawcy, w pliku dostępnym tylko dla jego konta systemowego (uprawnienia 0600).
- Tokeny nie są wysyłane nigdzie poza serwery Allegro, nie trafiają do logów ani do repozytorium kodu.
- Token odświeżania jest wymieniany przy każdym użyciu, zgodnie z zasadami Allegro.
- Identyfikator i sekret aplikacji są przechowywane lokalnie w pliku konfiguracyjnym wyłączonym z kontroli wersji.
- Dostęp można w każdej chwili cofnąć w ustawieniach konta Allegro (powiązane aplikacje).

### Kontakt

Pytania dotyczące aplikacji: [adres e-mail]
