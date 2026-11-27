#!/usr/bin/env python3
"""Kadry i maski z portfolio -> grafiki/work/*.png

Uzycie (z katalogu allegro/):
  python3 scripts/crop.py preview <src> [--width 1000] [--tile 2200]
      Skalowane arkusze z linijka we wspolrzednych zrodla -> grafiki/review/preview-<src>-NN.jpg
  python3 scripts/crop.py zoom <src> x y w h [--width 1600]
      Wycinek w pelnej rozdzielczosci (z linijka) -> grafiki/review/zoom-<src>-x-y.jpg
  python3 scripts/crop.py build [id ...]
      Kadry wg grafiki/crops.json -> grafiki/work/<id>.png (sRGB, maski, skalowanie)
  python3 scripts/crop.py review [id ...]
      Kadry z obrysem masek -> grafiki/review/mask-<id>.jpg
  python3 scripts/crop.py list
      Lista zrodel i kadrow

crops.json:
  {"sources": {"<src>": "<sciezka wzgledem katalogu projektu>"},
   "crops": [{"id": "...", "src": "...", "rect": [x, y, w, h], "width": 2400,
              "masks": [{"rect": [x, y, w, h], "fill": "auto|#hex|blur:24", "why": "..."}],
              "patches": [{"rect": [x, y, w, h], "from": [x, y], "why": "..."}],
              "texts": [{"xy": [x, y], "text": "12,4", "size": 40, "color": "#hex",
                         "font": "Unbounded|InstrumentSans", "weight": 500, "fill": "#bg", "box": [x, y, w, h]}]}]}
  Wspolrzedne masek/patchy/tekstow sa w pikselach ZRODLA (nie kadru).
"""
import io
import json
import os
import sys

from PIL import Image, ImageCms, ImageDraw, ImageFilter, ImageFont

Image.MAX_IMAGE_PIXELS = None

HERE = os.path.dirname(os.path.abspath(__file__))
ALLEGRO = os.path.dirname(HERE)
PROJECT = os.path.dirname(ALLEGRO)
GRAF = os.path.join(ALLEGRO, 'grafiki')
WORK = os.path.join(GRAF, 'work')
REVIEW = os.path.join(GRAF, 'review')
FONTS = os.path.join(GRAF, 'fonts')
CONFIG = os.path.join(GRAF, 'crops.json')

SRGB = ImageCms.createProfile('sRGB')


def load_config():
    with open(CONFIG, encoding='utf-8') as f:
        return json.load(f)


def src_path(cfg, src):
    rel = cfg['sources'][src]
    return os.path.join(PROJECT, rel)


def open_rgb(path, bg=(255, 255, 255)):
    im = Image.open(path)
    icc = im.info.get('icc_profile')
    if icc:
        try:
            prof = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            desc = ImageCms.getProfileDescription(prof).strip().lower()
            if 'srgb' not in desc:
                mode = 'RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB'
                im = im.convert(mode)
                im = ImageCms.profileToProfile(im, prof, SRGB, outputMode=mode)
        except Exception as e:  # profil uszkodzony -> traktuj jak sRGB
            print('  ! profil ICC pominiety:', e)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        base = Image.new('RGB', im.size, bg)
        base.paste(im, mask=im.split()[3])
        return base
    return im.convert('RGB')


def font(name='InstrumentSans', size=24):
    path = os.path.join(FONTS, f'{name}.ttf')
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def ruler(img, scale, ox=0, oy=0, step=None):
    """Rysuje linijke we wspolrzednych zrodla. scale = px podgladu / px zrodla."""
    d = ImageDraw.Draw(img)
    f = font(size=14)
    w, h = img.size
    if step is None:
        step = 100 if scale >= 0.8 else (250 if scale >= 0.3 else 500)
    # poziome linie (y)
    y0 = (oy // step) * step
    y = y0
    while (y - oy) * scale <= h:
        py = int((y - oy) * scale)
        if py >= 0:
            d.line([(0, py), (w, py)], fill=(255, 0, 80), width=1)
            d.rectangle([0, py, 64, py + 16], fill=(255, 0, 80))
            d.text((3, py + 1), str(y), fill='white', font=f)
        y += step
    x = (ox // step) * step
    while (x - ox) * scale <= w:
        px = int((x - ox) * scale)
        if px >= 0:
            d.line([(px, 0), (px, 10)], fill=(0, 160, 255), width=2)
            d.text((px + 2, 12), str(x), fill=(0, 120, 255), font=f)
        x += step
    return img


def cmd_preview(cfg, args):
    src = args[0]
    width = int(opt(args, '--width', 1000))
    tile = int(opt(args, '--tile', 2200))
    im = open_rgb(src_path(cfg, src))
    W, H = im.size
    scale = width / W
    small = im.resize((width, max(1, int(H * scale))), Image.LANCZOS)
    os.makedirs(REVIEW, exist_ok=True)
    n = 0
    for top in range(0, small.size[1], tile):
        part = small.crop((0, top, width, min(small.size[1], top + tile))).copy()
        ruler(part, scale, 0, int(top / scale))
        n += 1
        out = os.path.join(REVIEW, f'preview-{src}-{n:02d}.jpg')
        part.save(out, quality=82)
        print(out)
    print(f'{src}: {W}x{H}, skala {scale:.3f}, {n} arkuszy')


def cmd_zoom(cfg, args):
    src = args[0]
    x, y, w, h = map(int, args[1:5])
    width = int(opt(args, '--width', 1600))
    im = open_rgb(src_path(cfg, src))
    part = im.crop((x, y, x + w, y + h))
    scale = min(1.0, width / w) if w > width else width / w if w < width / 2 else 1.0
    if scale != 1.0:
        part = part.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
    ruler(part, scale, x, y, step=50 if scale >= 1 else 100)
    os.makedirs(REVIEW, exist_ok=True)
    out = os.path.join(REVIEW, f'zoom-{src}-{x}-{y}.jpg')
    part.save(out, quality=88)
    print(out)


def median_ring(im, rect, ring=6):
    x, y, w, h = rect
    W, H = im.size
    px = []
    box = (max(0, x - ring), max(0, y - ring), min(W, x + w + ring), min(H, y + h + ring))
    region = im.crop(box)
    rw, rh = region.size
    data = region.load()
    ix0, iy0 = x - box[0], y - box[1]
    for yy in range(rh):
        for xx in range(rw):
            if ix0 <= xx < ix0 + w and iy0 <= yy < iy0 + h:
                continue
            px.append(data[xx, yy])
    if not px:
        return (255, 255, 255)
    rs = sorted(p[0] for p in px)
    gs = sorted(p[1] for p in px)
    bs = sorted(p[2] for p in px)
    m = len(px) // 2
    return (rs[m], gs[m], bs[m])


def hex_rgb(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def apply_edits(im, crop):
    """Maski/patche/teksty we wspolrzednych zrodla -> na obrazie zrodla (kopii)."""
    d = ImageDraw.Draw(im)
    for p in crop.get('patches', []):
        x, y, w, h = p['rect']
        fx, fy = p['from']
        piece = im.crop((fx, fy, fx + w, fy + h))
        feather = int(p.get('feather', 0))
        if feather:
            m = Image.new('L', (w, h), 0)
            ImageDraw.Draw(m).rectangle([feather, feather, w - feather - 1, h - feather - 1], fill=255)
            m = m.filter(ImageFilter.GaussianBlur(feather / 2))
            im.paste(piece, (x, y), m)
        else:
            im.paste(piece, (x, y))
    for m in crop.get('masks', []):
        x, y, w, h = m['rect']
        fill = m.get('fill', 'auto')
        if fill.startswith('blur'):
            r = int(fill.split(':')[1]) if ':' in fill else 24
            region = im.crop((x, y, x + w, y + h)).filter(ImageFilter.GaussianBlur(r))
            im.paste(region, (x, y))
        else:
            color = median_ring(im, m['rect']) if fill == 'auto' else hex_rgb(fill)
            d.rectangle([x, y, x + w - 1, y + h - 1], fill=color)
    for t in crop.get('texts', []):
        if 'box' in t:
            bx, by, bw, bh = t['box']
            color = hex_rgb(t['fill']) if 'fill' in t else median_ring(im, t['box'])
            d.rectangle([bx, by, bx + bw - 1, by + bh - 1], fill=color)
        f = font(t.get('font', 'InstrumentSans'), int(t.get('size', 32)))
        try:
            f.set_variation_by_axes([int(t.get('weight', 500))] if t.get('font') == 'Unbounded' else [100, int(t.get('weight', 500))])
        except Exception:
            pass
        d.text(tuple(t['xy']), t['text'], fill=hex_rgb(t.get('color', '#000000')), font=f, anchor=t.get('anchor', 'la'))
    return im


def cmd_build(cfg, ids):
    os.makedirs(WORK, exist_ok=True)
    cache = {}
    crops = [c for c in cfg['crops'] if not ids or c['id'] in ids]
    for c in crops:
        path = src_path(cfg, c['src'])
        if path not in cache:
            cache.clear()
            cache[path] = open_rgb(path)
        src = cache[path]
        x, y, w, h = c['rect']
        # edycje w ukladzie zrodla -> pracujemy na wycinku z offsetem
        region = src.crop((x, y, x + w, y + h)).copy()
        shifted = dict(c)
        for key in ('masks', 'patches', 'texts'):
            items = []
            for it in c.get(key, []):
                it = dict(it)
                if 'rect' in it:
                    rx, ry, rw, rh = it['rect']
                    it['rect'] = [rx - x, ry - y, rw, rh]
                if 'from' in it:
                    it['from'] = [it['from'][0] - x, it['from'][1] - y]
                if 'xy' in it:
                    it['xy'] = [it['xy'][0] - x, it['xy'][1] - y]
                if 'box' in it:
                    bx, by, bw, bh = it['box']
                    it['box'] = [bx - x, by - y, bw, bh]
                items.append(it)
            shifted[key] = items
        region = apply_edits(region, shifted)
        tw = c.get('width')
        if tw and tw != w:
            region = region.resize((tw, round(h * tw / w)), Image.LANCZOS)
        out = os.path.join(WORK, f"{c['id']}.png")
        region.save(out, optimize=False)
        print(f"{c['id']}: {region.size[0]}x{region.size[1]}  ({len(c.get('masks', []))} masek)")


def cmd_review(cfg, ids):
    os.makedirs(REVIEW, exist_ok=True)
    cache = {}
    for c in cfg['crops']:
        if ids and c['id'] not in ids:
            continue
        if not c.get('masks') and not c.get('texts') and not c.get('patches'):
            continue
        path = src_path(cfg, c['src'])
        if path not in cache:
            cache.clear()
            cache[path] = open_rgb(path)
        x, y, w, h = c['rect']
        region = cache[path].crop((x, y, x + w, y + h)).copy()
        d = ImageDraw.Draw(region)
        for key, col in (('masks', (255, 0, 0)), ('patches', (0, 160, 255)), ('texts', (0, 200, 0))):
            for it in c.get(key, []):
                r = it.get('rect') or it.get('box')
                if not r:
                    continue
                rx, ry, rw, rh = r
                d.rectangle([rx - x, ry - y, rx - x + rw, ry - y + rh], outline=col, width=max(3, w // 600))
        scale = min(1.0, 1600 / w)
        region = region.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
        out = os.path.join(REVIEW, f"mask-{c['id']}.jpg")
        region.save(out, quality=85)
        print(out)


def opt(args, name, default):
    if name in args:
        i = args.index(name)
        return args[i + 1]
    return default


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return
    cmd, args = sys.argv[1], sys.argv[2:]
    cfg = load_config()
    if cmd == 'preview':
        cmd_preview(cfg, args)
    elif cmd == 'zoom':
        cmd_zoom(cfg, args)
    elif cmd == 'build':
        cmd_build(cfg, [a for a in args if not a.startswith('--')])
    elif cmd == 'review':
        cmd_review(cfg, [a for a in args if not a.startswith('--')])
    elif cmd == 'list':
        for k, v in cfg['sources'].items():
            print(f'{k:24s} {v}')
        print()
        for c in cfg['crops']:
            print(c['id'], c['src'], c['rect'])
    else:
        print(__doc__)


if __name__ == '__main__':
    main()
