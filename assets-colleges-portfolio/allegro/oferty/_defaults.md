---
# Wspólne ustawienia scalane pod każdą ofertą (oferta może je nadpisać).
# Nazwy cenników i polityk muszą istnieć w ustawieniach sprzedawcy (Sales Center) — w sandboksie i w produkcji pod tymi samymi nazwami.
# Sprawdzisz je poleceniem: node allegro.mjs settings --env sandbox
language: pl-PL
status: draft
stock: 3                             # 1 osoba = ograniczona liczba miejsc w miesiącu
handling_time: PT24H                 # „wysyłka” = pierwszy kontakt z briefem w ciągu 24 h
shipping_rate: Strony                # cennik z konta (sprawdzone: node allegro.mjs settings --env production)
return_policy: subsecond             # warunki zwrotów utworzone 5.11.2026
implied_warranty: subsecond          # DO UTWORZENIA w Sales Center pod tą nazwą (na koncie jest tylko „1”)
invoice: VAT
tax_subject: SERVICE                 # wartość z /sale/tax-settings dla 15821 (GOODS albo SERVICE)
tax_rate: "23.00"
responsible_producer: Krzysztof Dąbrowski  # GPSR: producent odpowiedzialny z Sales Center
safety_information: "Usługa cyfrowa realizowana zdalnie, bez produktu fizycznego. Nie wiąże się z zagrożeniami dla zdrowia ani bezpieczeństwa i nie wymaga ostrzeżeń ani instrukcji bezpieczeństwa."  # GPSR (NO_SAFETY_INFORMATION jest w 15821 niedozwolone)
location_country: PL
location_province: "MAZOWIECKIE"                # uzupełnij: województwo (np. MAZOWIECKIE)
location_city: "WARSZAWA"                    # uzupełnij: miasto
location_post_code: "01-931"               # uzupełnij: kod pocztowy
---
<!-- Ten plik nie jest ofertą (nazwa zaczyna się od „_”). -->
