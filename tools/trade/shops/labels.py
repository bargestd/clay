"""The goods' labels, drawn (stock.py says whose): an elevation of each product, what is seen square on from its foot to its
top, its cap, rim and label in one picture at 2 px a millimetre. Round goods: the whole way round, the front in the middle.
Alpha: 255 printed paper, card or plastic; 0 bare metal.

  uv run --no-project --with numpy --with pillow python tools/trade/shops/labels.py      -> pipeline/cache/trade/shops/src/labels/
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stock  # noqa: E402

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/shops/src/labels'
OUT.mkdir(parents=True, exist_ok=True)
F = '/System/Library/Fonts/Supplemental/'
FONTS = [F + n for n in ('Arial Black.ttf', 'Impact.ttf', 'Arial Rounded Bold.ttf', 'Rockwell.ttc', 'Cochin.ttc', 'Trebuchet MS Bold Italic.ttf',
                         'Futura.ttc', 'Brush Script.ttf', 'Georgia Bold Italic.ttf', 'DIN Condensed Bold.ttf')]
SMALL = F + 'Arial Bold.ttf'
PX, SS = 2.0, 2                 # px a millimetre, oversampling
ROUND = {'tin', 'drum', 'jar', 'oil', 'can', 'bottle'}


def col(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(c, str) else tuple(c)


def mix(a, b, t):
    a, b = col(a), col(b)
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


def dark(c):
    r, g, b = col(c)
    return 0.3 * r + 0.59 * g + 0.11 * b < 120


class Pic:
    def __init__(self, w, h, ground):
        self.w, self.h = w, h
        self.k = PX * SS
        self.im = Image.new('RGBA', (max(2, round(w * self.k)), max(2, round(h * self.k))), col(ground) + (255,))
        self.d = ImageDraw.Draw(self.im)

    def rect(self, x0, y0, x1, y1, c, metal=False, r=0):
        b = [v * self.k for v in (x0, y0, x1, y1)]
        if b[2] <= b[0] or b[3] <= b[1]:
            return
        f = col(c) + (0 if metal else 255,)
        self.d.rounded_rectangle(b, r * self.k, fill=f) if r else self.d.rectangle(b, fill=f)

    def ell(self, cx, cy, rx, ry, c):
        self.d.ellipse([(cx - rx) * self.k, (cy - ry) * self.k, (cx + rx) * self.k, (cy + ry) * self.k], fill=col(c) + (255,))

    def poly(self, pts, c):
        self.d.polygon([(x * self.k, y * self.k) for x, y in pts], fill=col(c) + (255,))

    def line(self, pts, c, w):
        self.d.line([(x * self.k, y * self.k) for x, y in pts], fill=col(c) + (255,), width=max(1, round(w * self.k)), joint='curve')

    def grad(self, x0, y0, x1, y1, a, b):
        n = max(2, round((y1 - y0) * self.k))
        for i in range(n):
            y = y0 * self.k + i
            self.d.rectangle([x0 * self.k, y, x1 * self.k, y + 1], fill=mix(a, b, i / n) + (255,))

    def text(self, s, cx, cy, w, h, c, font, edge=None, turn=0):
        """a line of lettering fitted into w x h about its middle"""
        size = 200
        f = ImageFont.truetype(font, size)
        x0, y0, x1, y1 = f.getbbox(s)
        k = min(w * self.k / max(1, x1 - x0), h * self.k / max(1, y1 - y0))
        f = ImageFont.truetype(font, max(4, int(size * k)))
        x0, y0, x1, y1 = f.getbbox(s)
        e = max(1, round(0.07 * (y1 - y0))) if edge else 0
        t = Image.new('RGBA', (x1 - x0 + 4 * e + 4, y1 - y0 + 4 * e + 4), (0, 0, 0, 0))
        ImageDraw.Draw(t).text((2 * e + 2 - x0, 2 * e + 2 - y0), s, font=f, fill=col(c) + (255,), stroke_width=e, stroke_fill=col(edge) + (255,) if edge else None)
        if turn:
            t = t.rotate(turn, expand=True, resample=Image.BICUBIC)
        self.im.paste(t, (round(cx * self.k - t.width / 2), round(cy * self.k - t.height / 2)), t)

    def done(self):
        a = np.asarray(self.im)
        rgb = Image.fromarray(a[..., :3]).resize((self.im.width // SS, self.im.height // SS), Image.LANCZOS)
        al = Image.fromarray(a[..., 3]).resize(rgb.size, Image.BILINEAR)
        rgb.putalpha(al)
        return rgb


def motif(p, what, cx, cy, r, rnd):
    """a small drawing of what is inside"""
    w = what.replace('toilet', '').replace('corned', '')
    if 'tomato' in w or 'ketchup' in w:
        for dx, s in ((-0.45, 0.62), (0.4, 0.7)):
            p.ell(cx + dx * r, cy, s * r, s * r * 0.92, '#d42a1c')
            p.ell(cx + dx * r - 0.2 * r, cy - 0.22 * r, 0.14 * r, 0.1 * r, '#f58a70')
            for a in range(5):
                t = a * 1.256
                p.line([(cx + dx * r, cy - 0.5 * r), (cx + dx * r + 0.28 * r * math.cos(t), cy - 0.5 * r + 0.16 * r * math.sin(t))], '#2f7a2c', 0.09 * r)
    elif 'sardine' in w or 'mackerel' in w:
        p.ell(cx, cy, r, 0.36 * r, '#b9c7d4')
        p.ell(cx, cy - 0.12 * r, 0.96 * r, 0.22 * r, '#4b6f93')
        p.poly([(cx - 0.9 * r, cy), (cx - 1.4 * r, cy - 0.4 * r), (cx - 1.25 * r, cy), (cx - 1.4 * r, cy + 0.4 * r)], '#4b6f93')
        p.ell(cx + 0.7 * r, cy - 0.06 * r, 0.07 * r, 0.07 * r, '#101418')
    elif 'milk' in w or 'cream' in w or 'mayo' in w or 'lotion' in w:
        p.poly([(cx - 0.42 * r, cy - 0.7 * r), (cx + 0.42 * r, cy - 0.7 * r), (cx + 0.32 * r, cy + 0.75 * r), (cx - 0.32 * r, cy + 0.75 * r)], '#dfeaf4')
        p.poly([(cx - 0.39 * r, cy - 0.4 * r), (cx + 0.39 * r, cy - 0.4 * r), (cx + 0.32 * r, cy + 0.72 * r), (cx - 0.32 * r, cy + 0.72 * r)], '#ffffff')
        p.ell(cx, cy - 0.4 * r, 0.39 * r, 0.1 * r, '#f4f8fb')
    elif 'choco' in w or 'cocoa' in w or 'malt' in w:
        p.ell(cx, cy + 0.1 * r, 0.8 * r, 0.5 * r, '#3a1a0b')
        p.ell(cx, cy - 0.06 * r, 0.72 * r, 0.3 * r, '#7a431f')
        p.ell(cx + 0.1 * r, cy - 0.1 * r, 0.34 * r, 0.12 * r, '#c08a55')
    elif 'oil' in w:
        p.poly([(cx, cy - r), (cx + 0.55 * r, cy + 0.25 * r), (cx - 0.55 * r, cy + 0.25 * r)], '#f0a91c')
        p.ell(cx, cy + 0.32 * r, 0.57 * r, 0.55 * r, '#f0a91c')
        p.ell(cx - 0.2 * r, cy + 0.4 * r, 0.12 * r, 0.22 * r, '#fbe08a')
    elif 'noodle' in w or 'spaghetti' in w:
        p.ell(cx, cy + 0.1 * r, r, 0.62 * r, '#b3261c')
        p.ell(cx, cy - 0.06 * r, 0.9 * r, 0.42 * r, '#f3d27a')
        for a in range(9):
            t = rnd.random() * 6.3
            p.line([(cx + 0.7 * r * math.cos(t + s * 0.3) * (0.4 + 0.07 * s), cy - 0.06 * r + 0.34 * r * math.sin(t + s * 0.3) * (0.4 + 0.07 * s)) for s in range(8)], '#c98f2d', 0.05 * r)
    elif 'corn' in w or 'custard' in w or 'chips' in w or 'crisps' in w or 'biscuit' in w or 'digest' in w or 'cabin' in w or 'oats' in w:
        for a in range(9):
            x, y = cx + (rnd.random() * 1.7 - 0.85) * r, cy + (rnd.random() - 0.5) * r
            p.ell(x, y, 0.32 * r, 0.22 * r, '#b97a1e')
            p.ell(x - 0.03 * r, y - 0.04 * r, 0.27 * r, 0.17 * r, '#f2c14b')
    elif 'orange' in w or 'turmeric' in w:
        p.ell(cx, cy, 0.8 * r, 0.8 * r, '#f08a1d')
        p.ell(cx, cy, 0.66 * r, 0.66 * r, '#ffd08a')
        for a in range(8):
            t = a * math.pi / 4
            p.line([(cx, cy), (cx + 0.66 * r * math.cos(t), cy + 0.66 * r * math.sin(t))], '#f08a1d', 0.07 * r)
    elif 'tea' in w or 'herbal' in w or 'olive' in w or 'medicated' in w or 'shampoo' in w or 'shea' in w:
        for s in (-1, 1):
            p.poly([(cx, cy + 0.8 * r), (cx + s * 0.75 * r, cy + 0.1 * r), (cx + s * 0.85 * r, cy - 0.75 * r), (cx + s * 0.2 * r, cy - 0.2 * r)], '#3f9a3a')
            p.line([(cx, cy + 0.8 * r), (cx + s * 0.7 * r, cy - 0.5 * r)], '#cfe8b0', 0.06 * r)
    elif 'match' in w or 'pepper' in w or 'hot' in w or 'candle' in w:
        p.poly([(cx, cy - r), (cx + 0.62 * r, cy + 0.2 * r), (cx + 0.3 * r, cy + 0.85 * r), (cx - 0.3 * r, cy + 0.85 * r), (cx - 0.62 * r, cy + 0.2 * r)], '#e2401b')
        p.poly([(cx + 0.05 * r, cy - 0.35 * r), (cx + 0.32 * r, cy + 0.3 * r), (cx, cy + 0.8 * r), (cx - 0.32 * r, cy + 0.35 * r)], '#f9c32c')
    elif 'beef' in w:
        p.rect(cx - 0.9 * r, cy - 0.5 * r, cx + 0.9 * r, cy + 0.55 * r, '#8c3327', r=0.15 * r)
        for a in range(14):
            p.ell(cx + (rnd.random() * 1.6 - 0.8) * r, cy + (rnd.random() * 0.9 - 0.4) * r, 0.09 * r, 0.06 * r, '#e0a596')
    elif 'sugar' in w:
        for dx, dy in ((-0.5, 0.2), (0.25, 0.25), (-0.1, -0.35)):
            p.rect(cx + dx * r - 0.32 * r, cy + dy * r - 0.3 * r, cx + dx * r + 0.32 * r, cy + dy * r + 0.3 * r, '#ffffff', r=0.06 * r)
            p.rect(cx + dx * r + 0.18 * r, cy + dy * r - 0.3 * r, cx + dx * r + 0.32 * r, cy + dy * r + 0.3 * r, '#cfd9e4')
    else:
        for a in range(6):
            x, y, s = cx + (rnd.random() * 1.8 - 0.9) * r, cy + (rnd.random() * 1.2 - 0.6) * r, (0.14 + 0.2 * rnd.random()) * r
            p.ell(x, y, s, s, '#ffffff')
            p.ell(x + 0.12 * s, y + 0.12 * s, 0.78 * s, 0.78 * s, '#bfe2f2')


def face(p, x0, y0, x1, y1, brand, what, c, rnd, font):
    """a printed front in a rectangle (a picture of its own, so nothing runs over its edge)"""
    q = Pic(x1 - x0, y1 - y0, c[0])
    front(q, 0, 0, x1 - x0, y1 - y0, brand, what, c, rnd, font)
    p.im.paste(q.im, (round(x0 * p.k), round(y0 * p.k)))


def front(p, x0, y0, x1, y1, brand, what, c, rnd, font):
    """a printed front in a rectangle: a ground, a shape across it, the name, what it is, its drawing, the small print"""
    w, h = x1 - x0, y1 - y0
    a, b, e = c
    cx = (x0 + x1) / 2
    lay = rnd.randrange(5)
    wide = w > h * 1.25
    if lay == 0:
        p.grad(x0, y0, x1, y1, mix(a, '#ffffff', 0.12), mix(a, '#000000', 0.2))
        p.poly([(x0, y0 + 0.62 * h), (x1, y0 + 0.5 * h), (x1, y1), (x0, y1)], b)
        p.poly([(x0, y0 + 0.58 * h), (x1, y0 + 0.46 * h), (x1, y0 + 0.5 * h), (x0, y0 + 0.62 * h)], e)
    elif lay == 1:
        p.rect(x0, y0, x1, y1, a)
        p.ell(cx, y0 + 0.32 * h, 0.47 * w, 0.26 * h, b)
        p.ell(cx, y0 + 0.32 * h, 0.44 * w, 0.235 * h, mix(a, '#000000', 0.15))
        p.rect(x0, y0 + 0.9 * h, x1, y1, b)
    elif lay == 2:
        p.rect(x0, y0, x1, y1, e)
        p.rect(x0, y0, x1, y0 + 0.46 * h, a)
        p.rect(x0, y0 + 0.46 * h, x1, y0 + 0.5 * h, b)
        p.rect(x0, y0 + 0.93 * h, x1, y1, a)
    elif lay == 3:
        p.rect(x0, y0, x1, y1, a)
        for t in range(22):
            q = t / 22 * 2 * math.pi
            R = 1.1 * max(w, h)
            o = (cx, y0 + 0.6 * h)
            p.poly([o, (o[0] + R * math.cos(q), o[1] + R * math.sin(q)), (o[0] + R * math.cos(q + 0.14), o[1] + R * math.sin(q + 0.14))], mix(a, '#ffffff', 0.16))
        p.rect(x0, y0 + 0.14 * h, x1, y0 + 0.46 * h, mix(b, a, 0.0))
    else:
        p.grad(x0, y0, x1, y1, a, mix(a, b, 0.65))
        p.rect(x0, y0 + 0.03 * h, x1, y0 + 0.06 * h, e)
        p.rect(x0, y0 + 0.94 * h, x1, y0 + 0.97 * h, e)
    under = {0: a, 1: a, 2: a, 3: b, 4: a}[lay]
    ink = e if dark(under) != dark(e) else ('#ffffff' if dark(under) else '#1a1a1a')
    edge = '#101010' if not dark(ink) and rnd.random() < 0.6 else None
    if wide:
        p.text(brand, x0 + 0.36 * w, y0 + 0.34 * h, 0.62 * w, 0.36 * h, ink, font, edge)
        motif(p, what, x0 + 0.83 * w, y0 + 0.5 * h, 0.3 * h if w > 1.6 * h else 0.22 * h, rnd)
        low = {0: b, 1: a, 2: e, 3: a, 4: mix(a, b, 0.5)}[lay]
        p.text(what, x0 + 0.34 * w, y0 + 0.73 * h, 0.52 * w, 0.13 * h, '#ffffff' if dark(low) else '#1a1a1a', SMALL)
    else:
        p.text(brand, cx, y0 + 0.3 * h, 0.84 * w, 0.2 * h, ink, font, edge)
        motif(p, what, cx, y0 + 0.66 * h, min(0.3 * w, 0.17 * h), rnd)
        low = {0: b, 1: b, 2: a, 3: a, 4: mix(a, b, 0.65)}[lay]
        p.text(what, cx, y0 + 0.9 * h if lay != 2 else y0 + 0.88 * h, 0.8 * w, 0.05 * h, '#ffffff' if dark(low if lay != 2 else e) else '#1a1a1a', SMALL)
    # the weight and the flash in a corner
    if rnd.random() < 0.5:
        p.ell(x0 + 0.86 * w, y0 + 0.1 * h, 0.1 * min(w, h), 0.1 * min(w, h), b)
        p.ell(x0 + 0.86 * w, y0 + 0.1 * h, 0.08 * min(w, h), 0.08 * min(w, h), '#fff7c8')


def back(p, x0, y0, x1, y1, c):
    """the side of a label: its small print and bar code"""
    w, h = x1 - x0, y1 - y0
    ink = '#ffffff' if dark(c[0]) else '#222222'
    p.rect(x0, y0, x1, y1, c[0])
    for k in range(7):
        p.rect(x0 + 0.15 * w, y0 + (0.18 + 0.055 * k) * h, x0 + (0.6 + 0.25 * ((k * 37) % 5) / 5) * w, y0 + (0.2 + 0.055 * k) * h, ink)
    p.rect(x0 + 0.2 * w, y0 + 0.66 * h, x0 + 0.8 * w, y0 + 0.86 * h, '#ffffff')
    for k in range(18):
        if (k * 7) % 5 < 3:
            p.rect(x0 + (0.24 + 0.03 * k) * w, y0 + 0.68 * h, x0 + (0.255 + 0.03 * k) * w, y0 + 0.84 * h, '#111111')


def round_label(p, y0, y1, brand, what, c, rnd, font, reps=2):
    """a label the whole way round: the front at the middle (and again at the back), the small print between"""
    w = p.w
    f = w / reps * 0.62
    back(p, 0, y0, w, y1, c)
    st = rnd.getstate()
    for k in range(reps + 1):
        rnd.setstate(st)
        cx = w / 2 + (k - reps / 2) * w / reps if reps % 2 == 0 else w * (k + 0.5) / reps
        face(p, cx - f / 2, y0, cx + f / 2, y1, brand, what, c, rnd, font)


def make(pid, size, style, brand, what, c, seed):
    rnd = random.Random(seed)
    font = FONTS[sum(map(ord, brand)) % len(FONTS)]
    w, h, d = (v * 1000 for v in size)
    a, b, e = c
    if style in ROUND:
        p = Pic(math.pi * w, h, a)
        if style == 'tin':
            rim = max(1.6, 0.03 * h)
            round_label(p, rim, h - rim, brand, what, c, rnd, font)
            p.rect(0, 0, p.w, rim, '#b9bcc0', True)
            p.rect(0, h - rim, p.w, h, '#a9acb0', True)
        elif style == 'can':
            p.rect(0, 0, p.w, h, '#c3c6ca', True)
            round_label(p, 0.075 * h, 0.94 * h, brand, what, c, rnd, font)
        elif style == 'drum':
            round_label(p, 0.16 * h, h, brand, what, c, rnd, font)
            p.rect(0, 0, p.w, 0.16 * h, b if rnd.random() < 0.5 else '#d8d9da')
            p.rect(0, 0.145 * h, p.w, 0.16 * h, mix(b, '#000000', 0.4))
        elif style == 'jar':
            p.rect(0, 0, p.w, h, '#f3ecd2' if 'mayo' in what else '#efe0a6')
            round_label(p, 0.4 * h, 0.82 * h, brand, what, c, rnd, font)
            p.rect(0, 0, p.w, 0.17 * h, b)
            for k in range(60):
                p.rect(p.w * k / 60, 0.02 * h, p.w * (k + 0.35) / 60, 0.15 * h, mix(b, '#000000', 0.18))
        elif style == 'oil':
            p.grad(0, 0, p.w, h, mix(a, '#ffffff', 0.15), mix(a, '#5a2a00', 0.25))
            round_label(p, 0.42 * h, 0.8 * h, brand, what, (b, a, e), rnd, font)
            p.rect(0, 0, p.w, 0.1 * h, b)
        else:                                                     # a plastic or glass bottle
            body = a if not ('sauce' in what or 'vinegar' in what) else {'soy sauce': '#20100a', 'vinegar': '#d9d7c4'}.get(what, '#8c2410' if 'hot' in what else '#2b1208')
            p.rect(0, 0, p.w, h, body)
            round_label(p, 0.4 * h, 0.86 * h, brand, what, c, rnd, font)
            p.rect(0, 0, p.w, 0.14 * h, b)
        return p.done()
    p = Pic(w, h, a)
    if style == 'flat':                                           # a sardine tin seen end on: its wrapped side
        face(p, 0, 0, w, h, brand, what, c, rnd, SMALL)
        p.rect(0, 0, w, 0.1 * h, '#c3c6ca', True)
        p.rect(0, 0.9 * h, w, h, '#a9acb0', True)
    elif style == 'window':                                       # a clear pack: the goods seen through, a printed band
        if 'spaghetti' in what:
            p.rect(0, 0, w, h, '#e2bd62')
            for k in range(int(w * 1.2)):
                p.rect(k / 1.2, 0, k / 1.2 + 0.3, h, mix('#b98a35', '#f0d48a', rnd.random()))
            face(p, 0, 0.1 * h, w, 0.42 * h, brand, what, c, rnd, font)
            p.rect(0, 0, w, 0.06 * h, a)
            p.rect(0, 0.94 * h, w, h, a)
        else:
            p.rect(0, 0, w, h, '#f2f3f4')
            for k in (0.25, 0.75):
                for q in (0.25, 0.75):
                    p.ell(k * w, q * h, 0.235 * w, 0.235 * h, '#ffffff')
                    p.ell(k * w, q * h, 0.08 * w, 0.08 * h, '#b79c78')
                    p.ell(k * w, q * h, 0.065 * w, 0.065 * h, '#6e5a42')
            face(p, 0.08 * w, 0.34 * h, 0.92 * w, 0.68 * h, brand, what, (b, e, a), rnd, font)
    elif style in ('pouch', 'flatpouch'):
        face(p, 0, 0, w, h, brand, what, c, rnd, font)
        s = 0.045 * h if style == 'pouch' else 0.0
        p.rect(0, 0, w, s, mix(a, '#ffffff', 0.35))
        p.rect(0, h - s, w, h, mix(a, '#ffffff', 0.35))
    elif style == 'roll':
        face(p, 0.07 * w, 0, 0.93 * w, h, brand, what, c, rnd, font)
        for x in (0, 0.93 * w):
            p.rect(x, 0, x + 0.07 * w, h, mix(a, '#000000', 0.25))
    elif style == 'hair':
        hair = rnd.choice(['#120d0b', '#1d120d', '#3c2012', '#5b1a1a', '#161318'])
        p.rect(0, 0, w, h, hair)
        for k in range(240):                                      # strands, waved
            x = rnd.random() * w
            q = rnd.random() * 6
            p.line([(x + 1.6 * math.sin(q + s * 0.9), s * h / 14) for s in range(15)], mix(hair, rnd.choice(['#000000', '#8a6a52', '#4b372c']), 0.25 + 0.3 * rnd.random()), 0.35)
        face(p, 0, 0, w, 0.3 * h, brand, what, c, rnd, font)
        p.ell(0.5 * w, 0.035 * h, 0.06 * w, 0.018 * h, '#2a2a2a')
        p.rect(0, 0.95 * h, w, h, a)
    elif style in ('case', 'charger', 'cable', 'earphones', 'guard'):
        p.grad(0, 0, w, h, mix(a, '#ffffff', 0.1), mix(a, '#000000', 0.1))
        p.poly([(0, 0.82 * h), (w, 0.7 * h), (w, h), (0, h)], b)
        ink = '#ffffff' if dark(a) else '#161616'
        p.rect(0.36 * w, 0.02 * h, 0.64 * w, 0.045 * h, '#3b3b3b', r=1)
        p.text(brand, 0.5 * w, 0.11 * h, 0.8 * w, 0.075 * h, ink if style != 'guard' else e, font)
        p.text(what, 0.5 * w, 0.91 * h, 0.8 * w, 0.04 * h, '#ffffff' if dark(b) else '#161616', SMALL)
    elif style in ('headset', 'phone'):
        p.grad(0, 0, w, h, mix(a, '#ffffff', 0.1), mix(a, b, 0.35))
        p.text(brand, 0.5 * w, 0.12 * h, 0.7 * w, 0.1 * h, e if dark(a) != dark(e) else b, font)
        if style == 'phone':
            p.rect(0.27 * w, 0.24 * h, 0.73 * w, 0.84 * h, '#17181b', r=4)
            p.grad(0.31 * w, 0.29 * h, 0.69 * w, 0.79 * h, b, mix(b, e, 0.6))
            p.ell(0.5 * w, 0.52 * h, 0.13 * w, 0.07 * h, mix(e, '#ffffff', 0.3))
        else:
            p.d.arc([0.24 * w * p.k, 0.26 * h * p.k, 0.76 * w * p.k, 0.86 * h * p.k], 180, 360, fill=col(b) + (255,), width=int(0.07 * w * p.k))
            for x in (0.27, 0.73):
                p.ell(x * w, 0.6 * h, 0.1 * w, 0.14 * h, b)
                p.ell(x * w, 0.6 * h, 0.06 * w, 0.09 * h, mix(b, '#ffffff', 0.25))
        p.text(what, 0.5 * w, 0.92 * h, 0.7 * w, 0.05 * h, '#ffffff' if dark(mix(a, b, 0.35)) else '#161616', SMALL)
    else:
        face(p, 0, 0, w, h, brand, what, c, rnd, font)
    return p.done()


if __name__ == '__main__':
    n, sheet = 0, []
    for fam in (stock.PROVISIONS, stock.COSMETICS, stock.PHONES):
        for pid, shape, size, style, stand, variants in fam:
            for k, (brand, what, c) in enumerate(variants):
                im = make(pid, size, style, brand, what, c, sum(map(ord, pid)) * 31 + k * 977)
                im.save(OUT / f'{pid}_{k}.png')
                sheet.append(im.convert('RGB'))
                n += 1
    W, x, y, row = 2400, 8, 8, 0
    S = Image.new('RGB', (W, 12000), '#777777')
    for im in sheet:
        if x + im.width + 8 > W:
            x, y, row = 8, y + row + 8, 0
        S.paste(im, (x, y))
        x, row = x + im.width + 8, max(row, im.height)
    S.crop((0, 0, W, y + row + 8)).resize((W // 3, (y + row + 8) // 3)).save(OUT.parent / 'labels-sheet.png')
    print(n, 'labels')
