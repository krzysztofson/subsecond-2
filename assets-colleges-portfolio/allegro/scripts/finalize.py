#!/usr/bin/env python3
"""PNG z grafiki/render/ -> JPG do grafiki/out/ (q88, 4:4:4, sRGB, bez EXIF, < 3 MB)
oraz arkusz podgladu grafiki/podglad-grafik.jpg.

Uzycie (z katalogu allegro/):
  python3 scripts/finalize.py [id ...]   # bez argumentow: wszystkie PNG z render/
  python3 scripts/finalize.py --sheet    # tylko arkusz podgladu
"""
import json
import os
import sys

from PIL import Image, ImageCms, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ALLEGRO = os.path.dirname(HERE)
GRAF = os.path.join(ALLEGRO, 'grafiki')
RENDER = os.path.join(GRAF, 'render')
OUT = os.path.join(GRAF, 'out')
MAX_BYTES = 3 * 1024 * 1024
SRGB_ICC = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()


def finalize(ids):
    os.makedirs(OUT, exist_ok=True)
    for i in ids:
        src = os.path.join(RENDER, f'{i}.png')
        dst = os.path.join(OUT, f'{i}.jpg')
        im = Image.open(src).convert('RGB')
        for q in (88, 84, 80, 76):
            im.save(dst, 'JPEG', quality=q, subsampling=0, optimize=True, progressive=True, icc_profile=SRGB_ICC)
            if os.path.getsize(dst) <= MAX_BYTES:
                break
        print(f'jpg {i}  {im.size[0]}x{im.size[1]}  {os.path.getsize(dst) // 1024} KB  q{q}')


def sheet():
    lib = json.load(open(os.path.join(GRAF, 'library.json'), encoding='utf-8'))
    ids = [k for k in lib if not k.startswith('_') and os.path.exists(os.path.join(OUT, f'{k}.jpg'))]
    if not ids:
        return
    tw, pad, label = 420, 16, 34
    cols = 6
    rows = (len(ids) + cols - 1) // cols
    img = Image.new('RGB', (cols * (tw + pad) + pad, rows * (tw + label + pad) + pad), (22, 22, 24))
    d = ImageDraw.Draw(img)
    try:
        f = ImageFont.truetype(os.path.join(GRAF, 'fonts', 'InstrumentSans.ttf'), 20)
    except Exception:
        f = ImageFont.load_default()
    for n, k in enumerate(ids):
        t = Image.open(os.path.join(OUT, f'{k}.jpg'))
        t.thumbnail((tw, tw))
        x = pad + (n % cols) * (tw + pad)
        y = pad + (n // cols) * (tw + label + pad)
        img.paste(t, (x, y + label))
        mark = ' [miniatura]' if lib[k].get('thumbSafe') else ''
        d.text((x, y + 6), k + mark, fill=(235, 201, 112) if mark else (220, 216, 208), font=f)
    out = os.path.join(GRAF, 'podglad-grafik.jpg')
    img.save(out, quality=86)
    print('arkusz:', out)


if __name__ == '__main__':
    args = sys.argv[1:]
    if args != ['--sheet']:
        ids = [a for a in args if not a.startswith('--')] or [f[:-4] for f in sorted(os.listdir(RENDER)) if f.endswith('.png')]
        finalize(ids)
    sheet()
