#!/usr/bin/env python3
"""Definicje grafik (scen) -> grafiki/library.json.

Kazda grafika: id -> {file, alt, thumbSafe, ai, kind, bg, scene[]}.
thumbSafe=True tylko dla miniatur: sam produkt (okna, urzadzenia, posty), bez dopisanego tekstu, ikon i strzalek.
Uzycie (z katalogu allegro/): python3 scripts/library.py && node scripts/render.mjs
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
GRAF = os.path.join(os.path.dirname(HERE), 'grafiki')

L = {}


def add(id, kind, alt, scene, bg='dark', thumb=False):
    assert id not in L, id
    L[id] = {'file': f'out/{id}.jpg', 'alt': alt, 'thumbSafe': thumb, 'ai': False, 'kind': kind, 'bg': bg, 'scene': scene}


def win(img, x, y, w, h=None, **kw):
    d = {'type': 'win', 'x': x, 'y': y, 'w': w}
    if isinstance(img, list):
        d['imgs'] = img
    else:
        d['img'] = img
    if h:
        d['h'] = h
    d.update(kw)
    return d


def post(img, x, y, w, **kw):
    return dict({'type': 'post', 'img': img, 'x': x, 'y': y, 'w': w}, **kw)


def phone(x, y, w, **kw):
    return dict({'type': 'phone', 'x': x, 'y': y, 'w': w}, **kw)


def laptop(img, x, y, w, **kw):
    return dict({'type': 'laptop', 'img': img, 'x': x, 'y': y, 'w': w}, **kw)


def num(text, x, y, size, **kw):
    return dict({'type': 'num', 'text': text, 'x': x, 'y': y, 'size': size}, **kw)


def icon(name, x, y, size, **kw):
    return dict({'type': 'icon', 'name': name, 'x': x, 'y': y, 'size': size}, **kw)


def ring(x, y, r, icon=None, **kw):
    return dict({'type': 'ring', 'x': x, 'y': y, 'r': r, 'icon': icon}, **kw)


def glow(x, y, r, o=.22):
    return {'type': 'glow', 'x': x, 'y': y, 'r': r, 'o': o}


# =====================================================================
# MINIATURY (thumbSafe) — po jednej na oferte, kazda inna
# =====================================================================
add('t01-strona-premium', 'thumb', 'Trzy strony internetowe zaprojektowane dla klientów: klinika, osiedle domów, apartamenty w górach', [
    glow(1500, 900, 1100, .18),
    win('kropla-hero', 150, 200, 1480, z=1),
    win('perfekt-hero', 1000, 420, 1420, z=2),
    win('artisan-hero', 300, 1000, 1960, z=3),
], thumb=True)

add('t02-landing', 'thumb', 'Długa strona sprzedażowa (landing page) z ofertą dopasowaną do klienta', [
    glow(1700, 700, 1000, .2),
    win(['giosan-hero', 'giosan-cards'], 1290, 330, 1080, h=1900, z=1),
    win('ami12-long', 190, 200, 1180, h=2150, z=2),
], thumb=True)

add('t03-redesign', 'thumb', 'Trzy kierunki projektu nowej strony głównej tej samej marki', [
    glow(1280, 1000, 1200, .2),
    win('ami01-long', 120, 330, 760, h=2050, z=1),
    win('ami02-long', 900, 190, 760, h=2190, z=2),
    win('ami03-long', 1680, 330, 760, h=2050, z=1),
], thumb=True)

add('t04-klinika', 'thumb', 'Strona kliniki: widok główny i interaktywny cennik zabiegów', [
    glow(1400, 800, 1100, .2),
    win('artisan-hero', 140, 260, 1980, z=1),
    win('artisan-pricing', 1440, 1080, 980, h=1180, z=2),
], thumb=True)

add('t05-noclegi', 'thumb', 'Strona apartamentów w górach: widok główny i formularz rezerwacji z kalendarzem', [
    glow(1400, 800, 1100, .2),
    win('kropla-hero', 140, 240, 1980, z=1),
    win('kropla-apartments', 1380, 1150, 1040, h=1150, z=2),
], thumb=True)

add('t06-deweloper', 'thumb', 'Strona inwestycji deweloperskiej: widok główny i karty domów z cenami', [
    glow(1400, 800, 1100, .2),
    win('perfekt-hero', 140, 260, 1980, z=1),
    win('perfekt-houses', 1240, 1180, 1180, z=2),
], thumb=True)

add('t07-projektant', 'thumb', 'Strona projektantki wnętrz, oferta personalizowana i post z opinią klienta', [
    glow(1400, 800, 1100, .2),
    win('ami01-hero', 380, 240, 2040, z=1),
    win('ami12-hero', 1260, 1250, 1160, z=2),
    post('ami07', 140, 1050, 900, z=3),
], thumb=True)

add('t08-oze', 'thumb', 'Strona firmy fotowoltaicznej: widok główny i oferta w trzech kategoriach', [
    glow(1300, 700, 1100, .3),
    win('giosan-hero', 140, 300, 1980, z=1),
    win('giosan-cards', 1300, 1180, 1120, h=1150, z=2),
], bg='light', thumb=True)

add('t09-dzieci', 'thumb', 'Strona zajęć dla rodziców z dziećmi: widok główny, cennik i post z grafikiem', [
    glow(1400, 800, 1100, .2),
    win('btk-hero', 380, 240, 2040, z=1),
    win('btk-pricing', 1300, 1250, 1120, h=1100, z=2),
    post('btk07', 140, 1120, 860, z=3),
], thumb=True)

SOCIAL_COLS = [
    ['ac02', 'pi05', 'ami08', 'sf04'],
    ['ami04', 'btk07', 'ac06', 'pi01'],
    ['sf01', 'ac01', 'pi13', 'btk04'],
    ['pi07', 'ami09', 'sf-lista-badan', 'ac08'],
    ['btk05', 'sf-program-w-liczbach', 'ami05', 'pi11'],
]
add('t10-social', 'thumb', 'Posty z prowadzonych kont firmowych w spójnym stylu marek', [
    {'type': 'masonry', 'x': -380, 'y': -620, 'gap': 46, 'colw': 620, 'rot': -10, 'cols': SOCIAL_COLS, 'offsets': [180, -60, 260, 40, 320]},
], thumb=True)

add('t11-social-klinika', 'thumb', 'Relacje i posty prowadzone dla klinik w telefonach', [
    glow(1280, 1100, 1100, .22),
    phone(90, 560, 880, img='ac07', aspect=9 / 16, z=1, rot=-4),
    phone(1590, 560, 880, img='ac09', aspect=9 / 16, z=1, rot=4),
    phone(770, 330, 1020, img='sf09', aspect=9 / 16, z=2),
], thumb=True)

add('t12-social-deweloper', 'thumb', 'Profil dewelopera w telefonie, post z liczbami inwestycji i wpis firmowy', [
    glow(1300, 1000, 1100, .22),
    {'type': 'feed', 'img': 'pi10', 'x': 1180, 'y': 260, 'w': 1240, 'z': 1},
    post('pi05', 1440, 1120, 860, z=2),
    phone(240, 250, 860, img='pi17', z=3),
], thumb=True)

add('t13-audyt', 'thumb', 'Nagranie wideo z przeglądem strony internetowej', [
    glow(1280, 1200, 1200, .24),
    win('ami02-hero', 180, 520, 2200, z=1, video={'progress': .38}),
], thumb=True)

add('t14-opieka', 'thumb', 'Kolejne podstrony tej samej strony internetowej rozwijanej w ramach opieki', [
    glow(1300, 1000, 1100, .2),
    win('btk-why', 140, 160, 1640, h=1000, z=1),
    win('btk-pricing', 560, 620, 1640, h=1000, z=2),
    win('btk-hero', 920, 1180, 1500, z=3),
], thumb=True)

add('t15-szybkosc', 'thumb', 'Szybko działająca strona internetowa na laptopie', [
    glow(1280, 1200, 1200, .26),
    laptop('giosan-hero', 230, 640, 2100, z=1, fit='contain', screenBg='#0B0B0B'),
], thumb=True)

CHAT = {
    'title': 'Asystent rezerwacji', 'status': 'online · odpowiada od razu', 'day': 'Dziś, 21:04',
    'messages': [
        {'from': 'user', 'text': 'Dzień dobry, czy jest wolny termin na konsultację w tym tygodniu?', 'time': '21:04'},
        {'from': 'bot', 'text': 'Dzień dobry! Tak, mamy wolne terminy. Który pasuje najlepiej?', 'slots': ['czw 10:00', 'czw 16:30', 'pt 12:00'], 'on': 0, 'time': '21:04'},
        {'from': 'user', 'text': 'Czwartek 10:00 poproszę.', 'time': '21:05'},
        {'from': 'bot', 'text': 'Gotowe! Konsultacja: czwartek, 10:00. Przypomnienie wyślę dzień wcześniej.', 'ok': True, 'time': '21:05'},
    ]}
add('t16-asystent-ai', 'thumb', 'Asystent rezerwacji w telefonie odpowiada wieczorem i umawia wizytę', [
    glow(1500, 1100, 1100, .24),
    win('artisan-hero', 140, 420, 1760, z=1, dim=True),
    phone(1360, 230, 920, chat=CHAT, z=2),
], thumb=True)

add('t17-pakiet', 'thumb', 'Strona internetowa na laptopie i profil firmy w telefonie prowadzony w tym samym stylu', [
    glow(1300, 1100, 1200, .24),
    laptop('artisan-hero', 140, 860, 1820, z=1),
    phone(1720, 560, 700, grid={'imgs': ['ac01', 'ac02', 'ac05', 'ac06', 'ac04', 'ac08', 'ac02', 'ac01', 'ac06', 'ac08', 'ac05', 'ac04', 'ac06', 'ac02', 'ac01'], 'avatar': '#2B0F12'}, z=2),
], thumb=True)

# =====================================================================
# PORTFOLIO (galeria)
# =====================================================================
add('p-sciana', 'portfolio', 'Sześć pełnych stron zaprojektowanych dla klientów z różnych branż', [
    glow(1280, 900, 1300, .16),
    win('artisan-page', 110, 170, 340, bar=24),
    win('perfekt-page', 510, 380, 340, bar=24),
    win('kropla-page', 910, 120, 340, bar=24),
    win('ami01-page', 1310, 330, 340, bar=24),
    win('btk-page', 1710, 210, 340, bar=24),
    win('ami12-page', 2110, 420, 340, bar=24),
])

add('p-sekcje', 'portfolio', 'Wybrane sekcje stron: cennik zabiegów, apartamenty, domy z cenami, grafik zajęć', [
    glow(1280, 1280, 1300, .16),
    win('artisan-pricing', 140, 160, 1120, h=1060),
    win('kropla-apartments', 1300, 260, 1120, h=1060),
    win('perfekt-houses', 140, 1330, 1120, h=1000),
    win('btk-pricing', 1300, 1430, 1120, h=1000),
])

add('p-giosan', 'portfolio', 'Długa strona firmy fotowoltaicznej: widok główny, oferta, proces i baza wiedzy', [
    glow(1300, 600, 1100, .3),
    win(['giosan-hero', 'giosan-cards', 'giosan-steps', 'giosan-academy'], 560, 160, 1440),
], bg='light')

add('p-ami', 'portfolio', 'Strona projektantki wnętrz: poziomy współpracy i zakres usług', [
    glow(1300, 1000, 1200, .2),
    win('ami03-levels', 140, 200, 1500, z=1),
    win('ami01-scope', 900, 1400, 1520, z=2),
])

add('p-artisan', 'portfolio', 'Pełna strona kliniki chirurgii plastycznej i medycyny estetycznej', [
    glow(1300, 900, 1200, .2),
    win('artisan-page', 230, 160, 900, z=1),
    win('artisan-hero', 860, 520, 1560, z=2),
    win('artisan-pricing', 1180, 1340, 1240, h=1100, z=3),
])

add('p-kropla', 'portfolio', 'Strona apartamentów: lista apartamentów i kalendarz rezerwacji', [
    glow(1300, 900, 1200, .2),
    win('kropla-apartments', 140, 200, 1500, z=1),
    win('kropla-booking', 920, 1180, 1500, z=2),
])

add('p-perfekt', 'portfolio', 'Strona inwestycji deweloperskiej: pełny widok i karty domów', [
    glow(1300, 900, 1200, .2),
    win('perfekt-page', 220, 160, 820, z=1),
    win('perfekt-houses', 960, 640, 1460, z=2),
])

# =====================================================================
# SOCIAL MEDIA (galeria)
# =====================================================================
add('s-artisan', 'social', 'Posty prowadzone dla kliniki chirurgii plastycznej', [
    glow(1280, 1280, 1300, .16),
    {'type': 'grid', 'imgs': ['ac01', 'ac02', 'ac04', 'ac06', 'ac08', 'ac05'], 'x': 170, 'y': 370, 'w': 2220, 'cols': 3, 'gap': 60},
])
add('s-salus', 'social', 'Posty prowadzone dla programu zdrowia kobiet', [
    glow(1280, 1280, 1300, .16),
    {'type': 'grid', 'imgs': ['sf01', 'sf04', 'sf-zanim-cos-zaboli', 'sf-lista-badan', 'sf-program-w-liczbach', 'sf-szkolenie-dla-firm'], 'x': 170, 'y': 370, 'w': 2220, 'cols': 3, 'gap': 60},
])
add('s-ami', 'social', 'Posty prowadzone dla projektantki wnętrz: treści ze strony i porady', [
    glow(1280, 1280, 1300, .16),
    {'type': 'grid', 'imgs': ['ami04', 'ami05', 'ami06', 'ami07', 'ami08', 'ami09', 'ami10', 'ami11'], 'x': 140, 'y': 590, 'w': 2280, 'cols': 4, 'gap': 40},
])
add('s-perfekt', 'social', 'Posty prowadzone dla dewelopera: oferta, liczby, okolica', [
    glow(1280, 1280, 1300, .16),
    {'type': 'grid', 'imgs': ['pi01', 'pi04', 'pi05', 'pi07', 'pi11', 'pi13'], 'x': 170, 'y': 370, 'w': 2220, 'cols': 3, 'gap': 60},
])
add('s-btk', 'social', 'Posty prowadzone dla zajęć rodzinnych: grafik, cennik, prowadzący', [
    glow(1280, 1280, 1300, .16),
    {'type': 'grid', 'imgs': ['btk01', 'btk04', 'btk05', 'btk06', 'btk07', 'btk08'], 'x': 170, 'y': 370, 'w': 2220, 'cols': 3, 'gap': 60},
])
add('s-linkedin', 'social', 'Wpisy firmowe dewelopera na LinkedIn', [
    glow(1280, 1200, 1200, .2),
    {'type': 'feed', 'img': 'pi08', 'x': 140, 'y': 300, 'w': 1300, 'z': 1},
    {'type': 'feed', 'img': 'pi10', 'x': 140, 'y': 1340, 'w': 1300, 'z': 1},
    {'type': 'feed', 'img': 'pi09', 'x': 1520, 'y': 620, 'w': 900, 'z': 2},
])
add('s-profil', 'social', 'Profil firmy dewelopera w przeglądarce i w telefonie', [
    glow(1300, 900, 1200, .3),
    win('pi16', 140, 200, 1640, h=2200, z=1),
    phone(1640, 520, 760, img='pi17', z=2),
], bg='light')

# =====================================================================
# LICZBY (galeria; podpis w opisie obok)
# =====================================================================
def numcard(id, alt, icons, big, extra=(), big_size=560, y_big=980):
    sc = [glow(1280, 1150, 1100, .2)]
    n = len(icons)
    gap = 300
    x0 = 1280 - (n * 240 + (n - 1) * (gap - 240)) / 2
    for i, nm in enumerate(icons):
        sc.append(ring(x0 + i * gap + 120, 560, 120, nm))
        if i < n - 1:
            sc.append({'type': 'arrow', 'x1': x0 + i * gap + 262, 'y1': 560, 'x2': x0 + (i + 1) * gap - 22, 'y2': 560, 'sw': 7, 'head': 4})
    sc.append(num(big, 1280, y_big, big_size, align='center'))
    sc.extend(extra)
    add(id, 'number', alt, sc)


numcard('n-27', 'Wzrost liczby rezerwacji online', ['calendar-check'], '+27%', [
    {'type': 'spark', 'x': 560, 'y': 1720, 'w': 1440, 'h': 480, 'points': [.08, .12, .1, .2, .24, .22, .36, .42, .5, .58, .7, .86]}])
numcard('n-15s', 'Czas ładowania strony', ['stopwatch'], '<1,5 s', [
    {'type': 'bars', 'x': 700, 'y': 1720, 'w': 1160, 'h': 460, 'values': [100, 72, 46, 26], 'highlight': 3}])
numcard('n-18', 'Więcej zapytań z tego samego ruchu', ['split'], '+18%', [
    {'type': 'bars', 'x': 900, 'y': 1700, 'w': 760, 'h': 480, 'values': [100, 118], 'highlight': 1, 'gap': 120}])
numcard('n-2klik', 'Liczba kliknięć do rezerwacji', ['cursor', 'calendar-check'], '2', [
    {'type': 'dots', 'x': 1130, 'y': 1900, 'rows': 1, 'cols': 2, 'step': 300, 'r': 46, 'on': 2},
    {'type': 'arrow', 'x1': 1200, 'y1': 1900, 'x2': 1360, 'y2': 1900, 'sw': 8, 'head': 4}], big_size=760, y_big=900)
numcard('n-2dni', 'Czas wprowadzenia zmian na stronie', ['mail', 'calendar', 'browser-check'], '≤2', [], big_size=760, y_big=1000)
numcard('n-30', 'Liczba obsłużonych firm', ['briefcase'], '30+', [
    {'type': 'dots', 'x': 860, 'y': 1720, 'rows': 3, 'cols': 10, 'step': 92, 'r': 26, 'on': 30}])
numcard('n-240', 'Zasięgi i zaangażowanie w social media', ['eye', 'heart'], '+240%', [
    num('2,4×', 1280, 1700, 300, align='center', style='ink')])
numcard('n-35', 'Więcej wizyt na stronie z social media', ['smartphone', 'globe'], '+35%', [
    {'type': 'spark', 'x': 560, 'y': 1720, 'w': 1440, 'h': 480, 'points': [.1, .14, .2, .18, .3, .34, .4, .48, .56, .62, .72, .8]}])
numcard('n-58', 'Wzrost rezerwacji wizyt w klinice', ['calendar-check'], '+58%', [
    {'type': 'bars', 'x': 640, 'y': 1700, 'w': 1280, 'h': 500, 'values': [40, 44, 47, 52, 58, 63], 'highlight': 5}])
numcard('n-07s', 'Szybkość strony po optymalizacji', ['bolt'], '0,7 s', [
    {'type': 'gaugeRing', 'x': 1280, 'y': 1930, 'r': 250, 'sw': 34, 'value': .96},
    num('96', 1280, 1835, 200, align='center', style='ink')], y_big=930)
numcard('n-5min', 'Czas odpowiedzi na zapytanie', ['chat', 'clock'], '<5 min', [
    {'type': 'dots', 'x': 1030, 'y': 1860, 'rows': 1, 'cols': 6, 'step': 100, 'r': 30, 'on': 6}], big_size=500)

# =====================================================================
# PROCES I USLUGI (galeria)
# =====================================================================
add('r-kroki', 'process', 'Trzy kroki współpracy', [
    glow(1280, 1280, 1300, .2),
    {'type': 'arrow', 'x1': 800, 'y1': 1300, 'x2': 960, 'y2': 1300, 'sw': 11, 'head': 4, 'dash': '4 28'},
    {'type': 'arrow', 'x1': 1600, 'y1': 1300, 'x2': 1760, 'y2': 1300, 'sw': 11, 'head': 4, 'dash': '4 28'},
    ring(480, 1300, 290, 'search'), ring(1280, 1300, 290, 'layout'), ring(2080, 1300, 290, 'rocket'),
    {'type': 'badge', 'text': '1', 'x': 480, 'y': 930, 'r': 92},
    {'type': 'badge', 'text': '2', 'x': 1280, 'y': 930, 'r': 92},
    {'type': 'badge', 'text': '3', 'x': 2080, 'y': 930, 'r': 92},
])

add('r-cykl', 'process', 'Miesięczny cykl prowadzenia social media', [
    glow(1280, 1280, 1300, .2),
    {'type': 'svg', 'content': '<circle cx="1280" cy="1280" r="680" fill="none" stroke="rgba(235,201,112,.35)" stroke-width="8" stroke-dasharray="6 30" stroke-linecap="round"/>'},
    ring(1280, 600, 210, 'calendar'), ring(1960, 1280, 210, 'pen'), ring(1280, 1960, 210, 'send'), ring(600, 1280, 210, 'chart'),
    {'type': 'badge', 'text': '1', 'x': 1460, 'y': 450, 'r': 62}, {'type': 'badge', 'text': '2', 'x': 2140, 'y': 1130, 'r': 62},
    {'type': 'badge', 'text': '3', 'x': 1460, 'y': 1810, 'r': 62}, {'type': 'badge', 'text': '4', 'x': 780, 'y': 1130, 'r': 62},
    num('12', 1280, 1150, 300, align='center'),
])

add('r-audyt', 'process', 'Przegląd strony z zaznaczonymi trzema najważniejszymi poprawkami', [
    glow(1280, 1200, 1200, .22),
    win('kropla-hero', 180, 420, 2200, z=1, video={'progress': .52}),
    {'type': 'badge', 'text': '1', 'x': 2190, 'y': 560, 'r': 70},
    {'type': 'badge', 'text': '2', 'x': 1160, 'y': 1040, 'r': 70},
    {'type': 'badge', 'text': '3', 'x': 1040, 'y': 1640, 'r': 70},
    {'type': 'arrow', 'x1': 2190, 'y1': 650, 'x2': 2120, 'y2': 760, 'sw': 9, 'head': 4},
    {'type': 'svg', 'z': 4, 'content': '<rect x="1900" y="470" width="420" height="80" rx="40" fill="none" stroke="#EBC970" stroke-width="8" stroke-dasharray="20 14"/>'
     '<rect x="230" y="900" width="860" height="560" rx="28" fill="none" stroke="#EBC970" stroke-width="8" stroke-dasharray="20 14"/>'
     '<rect x="230" y="1600" width="900" height="110" rx="55" fill="none" stroke="#EBC970" stroke-width="8" stroke-dasharray="20 14"/>'},
])

add('r-opieka', 'process', 'Zgłoszenie zmiany mailem i publikacja na stronie w ciągu dwóch dni roboczych', [
    glow(1280, 1280, 1300, .2),
    ring(480, 1100, 290, 'mail'), ring(1280, 1100, 290, 'calendar'), ring(2080, 1100, 290, 'browser-check'),
    {'type': 'arrow', 'x1': 800, 'y1': 1100, 'x2': 960, 'y2': 1100, 'sw': 11, 'head': 4},
    {'type': 'arrow', 'x1': 1600, 'y1': 1100, 'x2': 1760, 'y2': 1100, 'sw': 11, 'head': 4},
    num('≤2', 1280, 1560, 480, align='center'),
])

add('r-raport', 'process', 'Miesięczny raport wyników strony i social media', [
    glow(1280, 1200, 1300, .2),
    {'type': 'panel', 'x': 180, 'y': 300, 'w': 2200, 'h': 1960},
    {'type': 'tile', 'x': 280, 'y': 400, 'w': 640, 'h': 420}, {'type': 'tile', 'x': 960, 'y': 400, 'w': 640, 'h': 420}, {'type': 'tile', 'x': 1640, 'y': 400, 'w': 640, 'h': 420},
    icon('calendar-check', 340, 450, 110), icon('split', 1020, 450, 110), icon('stopwatch', 1700, 450, 110),
    num('+27%', 340, 620, 150), num('+18%', 1020, 620, 150), num('1,2 s', 1700, 620, 150),
    {'type': 'tile', 'x': 280, 'y': 880, 'w': 1300, 'h': 1280},
    {'type': 'spark', 'x': 360, 'y': 1040, 'w': 1140, 'h': 980, 'points': [.12, .18, .16, .26, .3, .28, .42, .48, .55, .62, .74, .86], 'z': 4},
    {'type': 'tile', 'x': 1640, 'y': 880, 'w': 640, 'h': 1280},
    {'type': 'bars', 'x': 1720, 'y': 1100, 'w': 480, 'h': 960, 'values': [52, 60, 66, 81], 'highlight': 3, 'z': 4},
])

add('r-czat', 'process', 'Asystent odpowiada na pytanie o cenę i proponuje termin', [
    glow(1280, 1200, 1100, .24),
    phone(820, 160, 920, z=2, chat={
        'title': 'Asystent salonu', 'status': 'online · całą dobę', 'day': 'Sobota, 23:41',
        'messages': [
            {'from': 'user', 'text': 'Ile kosztuje zabieg i jak długo trwa?', 'time': '23:41'},
            {'from': 'bot', 'text': 'Zabieg kosztuje 450 zł i trwa ok. 60 minut. Mogę od razu zaproponować termin?', 'time': '23:41'},
            {'from': 'user', 'text': 'Tak, najlepiej w poniedziałek po 17.', 'time': '23:42'},
            {'from': 'bot', 'text': 'W poniedziałek mam wolne miejsca:', 'slots': ['17:30', '18:15', '19:00'], 'on': 1, 'time': '23:42'},
            {'from': 'bot', 'text': 'Zarezerwowano: poniedziałek, 18:15.', 'ok': True, 'time': '23:43'},
        ]}),
    icon('clock', 300, 900, 260, sw=1.2),
    num('24/7', 2080, 980, 220, align='center', style='ink'),
])

# --- dodatkowe kadry uzywane wyzej (sprawdzenie) ---
if __name__ == '__main__':
    with open(os.path.join(GRAF, 'library.json'), 'w', encoding='utf-8') as f:
        json.dump(L, f, ensure_ascii=False, indent=1)
    print(len(L), 'grafik,', sum(1 for v in L.values() if v['thumbSafe']), 'miniatur')
