"""Generuje obrazy testowe do test/fixtures (Pillow).

Uruchom: python3 -I test/fixtures/make-images.py
Tryb -I pomija katalog użytkownika z site-packages, więc dodajemy go jawnie (tam jest Pillow).
"""
import site
import sys

sys.path.insert(0, site.getusersitepackages())

from pathlib import Path  # noqa: E402

from PIL import Image, ImageDraw, ImageFont  # noqa: E402

HERE = Path(__file__).resolve().parent


def mock_page(w, h, bg, fg, accent, text=None):
    """Prosty „zrzut strony”: pasek, nagłówek, karta, kółko."""
    img = Image.new("RGB", (w, h), bg)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w, int(h * 0.08)], fill=fg)
    d.rectangle([int(w * 0.08), int(h * 0.18), int(w * 0.6), int(h * 0.27)], fill=accent)
    d.rectangle([int(w * 0.08), int(h * 0.34), int(w * 0.92), int(h * 0.88)], outline=fg, width=max(4, w // 200))
    d.ellipse([int(w * 0.68), int(h * 0.14), int(w * 0.9), int(h * 0.3)], fill=fg)
    if text:
        font = ImageFont.load_default(size=max(48, w // 18))
        y = int(h * 0.42)
        for line in text:
            d.text((int(w * 0.12), y), line, fill=fg, font=font)
            y += int(font.size * 1.5)
    return img


def save(img, *paths, **kw):
    for rel in paths:
        p = HERE / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        img.save(p, **kw)
        print(f"{rel}  {img.size[0]}x{img.size[1]}  {p.stat().st_size} B")


JPG = {"format": "JPEG", "quality": 72, "optimize": True}

# good: miniatury ze zwykłym tekstem (dozwolonym — to „zrzuty stron”), portfolio, proces, PNG
save(mock_page(1600, 1600, "#f4f1ea", "#1f2a44", "#ff6a2a", ["Nowa strona firmowa", "Szybka i czytelna"]), "good/grafiki/out/thumb-strona.jpg", **JPG)
save(mock_page(1600, 1600, "#eef6f2", "#14532d", "#22c55e"), "good/grafiki/out/thumb-social.jpg", **JPG)
save(mock_page(1600, 1600, "#f1f0fb", "#312e81", "#6366f1"), "good/grafiki/out/thumb-audyt.jpg", **JPG)
save(mock_page(2560, 1600, "#ffffff", "#111827", "#f59e0b"), "good/grafiki/out/portfolio-1.jpg", "broken/grafiki/out/portfolio-1.jpg", **JPG)
save(mock_page(1200, 800, "#fff7ed", "#7c2d12", "#fb923c"), "good/grafiki/out/proces-1.jpg", **JPG)
save(mock_page(1080, 1080, "#fdf2f8", "#831843", "#ec4899"), "good/grafiki/out/social-1.png", format="PNG", optimize=True)

# broken: miniatura OK, obraz z danymi kontaktowymi (wykrywa go dopiero --ocr)
save(mock_page(1600, 1600, "#f8fafc", "#0f172a", "#ef4444"), "broken/grafiki/out/thumb-zepsuta.jpg", **JPG)
save(mock_page(1600, 1600, "#ffffff", "#000000", "#e5e7eb", ["TEL 600 700 800", "www.przyklad.pl"]), "broken/grafiki/out/ocr-kontakt.jpg", **JPG)
