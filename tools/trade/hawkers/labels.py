"""The prints on the hawkers' goods (19 Dec 2026): invented names only, Chale City's own, for bake.py to wrap on the
models (the drinks' labels and the sachets' prints: prints.py). pipeline/cache/trade/hawkers/src/print_*.png

  uv run --no-project --with pillow python tools/trade/hawkers/labels.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

D = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/hawkers/src'
D.mkdir(parents=True, exist_ok=True)
F = '/System/Library/Fonts/Supplemental/'
font = lambda n, s: ImageFont.truetype(F + n + '.ttf', s)


def centre(d, w, y, text, f, fill):
    x0, y0, x1, y1 = d.textbbox((0, 0), text, font=f)
    d.text(((w - (x1 - x0)) / 2 - x0, y - y0), text, font=f, fill=fill)
    return y + y1 - y0


def chips():
    im = Image.new('RGBA', (384, 256), (250, 222, 60, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 384, 26], fill=(24, 110, 52, 255))
    d.rectangle([0, 230, 384, 256], fill=(24, 110, 52, 255))
    centre(d, 384, 48, 'PLANTAIN', font('Arial Black', 56), (24, 100, 46, 255))
    centre(d, 384, 110, 'CHIPS', font('Arial Black', 70), (186, 34, 30, 255))
    centre(d, 384, 188, 'Made in Ghana', font('Arial Bold Italic', 28), (24, 100, 46, 255))
    im.save(D / 'print_chips.png')


def bread():
    im = Image.new('RGBA', (1024, 256), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    red = (186, 30, 34, 255)
    d.rectangle([0, 16, 1024, 34], fill=red)
    d.rectangle([0, 222, 1024, 240], fill=red)
    centre(d, 1024, 60, 'SUGAR BREAD', font('Arial Black', 112), red)
    centre(d, 1024, 176, "Chale City Bakery", font('Arial Bold Italic', 38), (20, 60, 140, 255))
    im.save(D / 'print_bread.png')


def sack():
    im = Image.new('RGBA', (1024, 640), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    green, red = (22, 104, 58, 255), (190, 40, 36, 255)
    for x in (60, 92, 932, 964):
        d.rectangle([x, 0, x + (18 if x in (60, 964) else 8), 640], fill=red if x in (60, 964) else green)
    centre(d, 1024, 90, 'WHITE', font('Arial Black', 120), green)
    centre(d, 1024, 200, 'MAIZE', font('Arial Black', 190), green)
    d.ellipse([432, 372, 592, 532], outline=red, width=12)
    centre(d, 1024, 424, '50', font('Arial Black', 64), red)
    centre(d, 1024, 552, 'NET WEIGHT 50 KG', font('Arial Bold', 44), red)
    im.save(D / 'print_sack.png')


chips(), bread(), sack()
