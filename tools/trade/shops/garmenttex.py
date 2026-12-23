"""The hung clothes' pictures in their patterns' own space (patterns.py): the cloth at its true size, seams, hems, collars,
plackets, buttons, pockets, waistbands and the prints.

  uv run --no-project --with numpy --with pillow python tools/trade/shops/garmenttex.py
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from patterns import GARMENTS, X0, X1, Z0, Z1  # noqa: E402

SRC = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/shops/src'
OUT = SRC / 'garments'
OUT.mkdir(exist_ok=True)
K = 1400                                        # px a metre
W, H = round((X1 - X0) * K), round((Z1 - Z0) * K)
px = lambda x, z: ((x - X0) * K, (Z1 - z) * K)
FONT = '/System/Library/Fonts/Supplemental/'
for name, (line, hang, cloth, t) in GARMENTS.items():
    rep = 0.36 if cloth.startswith('wax') else 0.3
    tile = Image.open(SRC / f'cloth/{cloth}.png').resize((round(rep * K),) * 2, Image.LANCZOS)
    im = Image.new('RGB', (W, H))
    for y in range(0, H, tile.height):
        for x in range(-tile.width // 2, W, tile.width):
            im.paste(tile, (x, y))
    d = ImageDraw.Draw(im, 'RGBA')
    pts = [p for p, _ in line]
    full = pts + [(-x, z) for x, z in reversed(pts)]
    lo = min(z for _, z in pts)
    if 'stripes' in t:
        for k in range(30):
            if name == 'jersey':
                d.rectangle([*px(-0.46 + k * 0.07, 0.05), *px(-0.425 + k * 0.07, -1.1)], fill=t['stripes'])
            else:
                d.rectangle([*px(-0.5, -0.06 - k * 0.08), *px(0.5, -0.085 - k * 0.08)], fill=t['stripes'])
    if 'strips' in t:                           # a northern smock's woven strips, 9 cm wide
        for k in range(12):
            x = -0.54 + k * 0.09
            for q, c in enumerate(t['strips'] * 3):
                d.rectangle([*px(x + 0.004 + q * 0.0095, 0.05), *px(x + 0.004 + q * 0.0095 + (0.006 if q % 2 else 0.003), -1.1)], fill=c + 'd0')
            d.line([px(x, 0.05), px(x, -1.1)], fill=(20, 20, 20, 120), width=2)
    # seams and hems: a pressed line and its stitching
    for s in (1, -1):
        for k in range(len(line) - 1):
            a, b = pts[k], pts[k + 1]
            kind = line[k][1]
            if kind == 'x':
                continue
            n = (-(b[1] - a[1]), b[0] - a[0])
            q = math.hypot(*n) or 1
            n = (n[0] / q, n[1] / q)
            for off, al, wd in ((0.0, 90, 5), (0.022 if kind == 'o' else 0.008, 70, 2)):
                d.line([px(s * (a[0] + n[0] * off), a[1] + n[1] * off), px(s * (b[0] + n[0] * off), b[1] + n[1] * off)], fill=(0, 0, 0, al), width=wd)
    if 'collar' in t:
        for s in (1, -1):
            d.polygon([px(0, pts[0][1] - 0.01), px(s * 0.052, pts[1][1] + 0.01), px(s * 0.09, 0.02), px(s * 0.135, -0.035), px(s * 0.075, -0.125), px(s * 0.01, pts[0][1] - 0.02)], fill=t['collar'], outline=(0, 0, 0, 130))
    elif hang == 'hanger' and 'waist' not in t:
        d.line([px(s * x, z) for s, seq in ((1, pts[2::-1]), (-1, pts[:3])) for x, z in seq], fill=(0, 0, 0, 60), width=26, joint='curve')
    if 'placket' in t:
        z0 = pts[0][1] - 0.01
        d.rectangle([*px(-0.018, z0), *px(0.018, max(z0 - t['placket'], lo))], fill=(0, 0, 0, 22), outline=(0, 0, 0, 100))
        for k in range(int(t['placket'] / 0.085) + 1):
            x, y = px(0, z0 - 0.03 - 0.085 * k)
            d.ellipse([x - 8, y - 8, x + 8, y + 8], fill='#f1ede2', outline=(0, 0, 0, 160))
    if t.get('pocket'):
        d.rectangle([*px(0.06, -0.2), *px(0.17, -0.325)], outline=(0, 0, 0, 130), fill=(0, 0, 0, 14), width=3)
    if 'waist' in t:
        z = {'dress': -0.42, 'kaba': -0.4, 'kids': -0.26}[name.split('-')[0].rstrip('2')]
        d.rectangle([*px(-0.5, z + 0.018), *px(0.5, z - 0.018)], fill=t['waist'])
        d.line([px(-pts[1][0], pts[1][1]), px(0, pts[0][1]), px(*pts[1])], fill=t['waist'], width=30, joint='curve')
    if 'band' in t:
        d.rectangle([*px(-0.5, 0.05), *px(0.5, -0.042)], fill=t['band'])
        for x in (-0.15, -0.07, 0.07, 0.15):
            d.rectangle([*px(x - 0.006, 0), *px(x + 0.006, -0.05)], fill=(0, 0, 0, 90))
    if t.get('fly'):
        d.line([px(0, -0.04), px(0, -0.2), px(0.028, -0.17), px(0.03, -0.045)], fill=(0, 0, 0, 120), width=4)
        x, y = px(0.006, -0.021)
        d.ellipse([x - 11, y - 11, x + 11, y + 11], fill='#b08a4a')
        for s in (1, -1):
            d.arc([*px(s * 0.2 - 0.09, 0.02), *px(s * 0.2 + 0.09, -0.16)], 20 if s < 0 else 70, 110 if s < 0 else 160, fill=(0, 0, 0, 150), width=5)
    if t.get('fly') and cloth.startswith('own'):              # worn pale down the thighs
        z, x = np.mgrid[0:H, 0:W]
        x, z = x / K + X0, Z1 - z / K
        f = np.exp(-((np.abs(x) - 0.13) / 0.045) ** 2) * np.exp(-((z + 0.42) / 0.3) ** 2) * 0.3
        a = np.asarray(im, np.float64)
        im = Image.fromarray((a + (np.array([176, 198, 220]) - a) * f[..., None]).clip(0, 255).astype(np.uint8))
        d = ImageDraw.Draw(im, 'RGBA')
    if 'print' in t or 'num' in t:
        f = ImageFont.truetype(FONT + ('Impact.ttf' if 'num' in t else 'Arial Black.ttf'), 60)
        s = t.get('num') or t['print']
        x0, y0, x1, y1 = f.getbbox(s)
        k = min(0.24 * K / (x1 - x0), (0.2 if 'num' in t else 0.1) * K / (y1 - y0))
        f = ImageFont.truetype(f.path, int(60 * k))
        x0, y0, x1, y1 = f.getbbox(s)
        x, y = px(0, -0.27)
        if 'num' in t:
            d.ellipse([x - 150, y - 150, x + 150, y + 150], fill='#f6f2e8')
        d.text((x - (x0 + x1) / 2, y - (y0 + y1) / 2), s, font=f, fill=t['ink'])
    im.save(OUT / f'{name}.png')
print(len(GARMENTS), 'garments')
