"""The labels of the drinks (drinks.py), 22 Dec 2026: printed paper, foil and film, drawn here at twelve pixels a millimetre and
laid into two sheets of 2048 px that every bottle in the city reads:

  layer<n>_albedo.png    the ink, alpha where there is label at all
  layer<n>_print.png     its relief (normal x, y), its foil, its roughness
  labels.json            where each lies (sheet, u, v, width, height), and how large it is

The HappyBrother ones take their emblem, their black and gold and their Akan lattice from the city's own poster
(tools/ads/catalogue.json `happybrother`); every other name is invented. Nothing here is a real company's.

  uv run --no-project --with numpy --with pillow python tools/trade/bottles/labels.py [--sheet out.jpg]
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from drinks import D  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'pipeline/cache/trade/bottles'
POSTER = ROOT / 'pipeline/cache/ads/art/bbv_happybrother.jpeg'
OLD = ROOT / 'pipeline/cache/trade/hawkers/src'
FONTS = ['/System/Library/Fonts/Supplemental/', '/System/Library/Fonts/']
K = 12                                   # pixels a mm as drawn
SHEET = 2048                             # the sheets' size
FINE = {'': 6.0, '-back': 3.7, '-neck': 5.6, '-top': 4.6, '-press': 5.0}      # pixels a mm on them
rng = np.random.default_rng(22)

GOLD = [(0, '#fff3c0'), (0.22, '#f3cf62'), (0.5, '#c9921f'), (0.72, '#f6d978'), (1, '#a8740f')]
FLAT_GOLD = [(0, '#f2c749'), (1, '#dba625')]
SILVER = [(0, '#ffffff'), (0.3, '#d9dde1'), (0.55, '#9aa1a8'), (0.8, '#e6e9ec'), (1, '#868d94')]
COPPER = [(0, '#ffe1c4'), (0.3, '#e0a072'), (0.6, '#a9602f'), (1, '#e6b48c')]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def font(n, mm, index=0):
    for d in FONTS:
        for e in ('.ttf', '.ttc', '.otf'):
            if Path(d + n + e).exists():
                return ImageFont.truetype(d + n + e, max(4, round(mm * K)), index=index)
    raise FileNotFoundError(n)


def ramp(w, h, stops, way='y'):
    n = h if way == 'y' else w
    t = np.linspace(0, 1, n)
    c = np.stack([np.interp(t, [s for s, _ in stops], [rgb(q)[k] for _, q in stops]) for k in range(3)], -1)
    return np.repeat(c[:, None], w, 1) if way == 'y' else np.repeat(c[None], h, 0)


class Label:
    """a label being printed: colour, where it is, foil, relief (paper 0, ink that stands up 1), roughness"""

    def __init__(s, w, h, base='#f3ead6', rough=0.62):
        s.w, s.h = w, h
        s.W, s.H = round(w * K), round(h * K)
        s.c = np.zeros((s.H, s.W, 3), np.float32) + (np.array(rgb(base), np.float32) if isinstance(base, str) else ramp(s.W, s.H, base))
        s.a = np.ones((s.H, s.W), np.float32)
        s.foil = np.zeros((s.H, s.W), np.float32)
        s.up = np.zeros((s.H, s.W), np.float32)
        s.r = np.full((s.H, s.W), rough, np.float32)

    # ---- masks (0..1 at the label's size)
    def mask(s):
        return Image.new('L', (s.W, s.H), 0)

    def shape(s, pts, blur=0.0):
        S = 2
        m = Image.new('L', (s.W * S, s.H * S), 0)
        ImageDraw.Draw(m).polygon([(x * K * S, y * K * S) for x, y in pts], fill=255)
        return s.arr(m.resize((s.W, s.H), Image.LANCZOS), blur)

    def rect(s, x0, y0, x1, y1, r=0.0):
        S = 2
        m = Image.new('L', (s.W * S, s.H * S), 0)
        ImageDraw.Draw(m).rounded_rectangle([x0 * K * S, y0 * K * S, x1 * K * S, y1 * K * S], r * K * S, fill=255)
        return s.arr(m.resize((s.W, s.H), Image.LANCZOS))

    def oval(s, x, y, a, b=None):
        yy, xx = np.mgrid[0:s.H, 0:s.W]
        b = b or a
        q = np.hypot((xx / K - x) / a, (yy / K - y) / b)
        return np.clip((1 - q) * min(a, b) * K + 0.5, 0, 1).astype(np.float32)

    @staticmethod
    def arr(m, blur=0.0):
        if blur:
            m = m.filter(ImageFilter.GaussianBlur(blur * K))
        return np.asarray(m, np.float32) / 255

    @staticmethod
    def edge(m, mm):
        """a line `mm` wide just inside a mask's edge"""
        q = Image.fromarray((m * 255).astype(np.uint8))
        n = max(1, round(mm * K))
        for _ in range(n // 2 + (n % 2)):
            q = q.filter(ImageFilter.MinFilter(3))
        for _ in range(n // 2):
            q = q.filter(ImageFilter.MinFilter(3))
        return np.clip(m - np.asarray(q, np.float32) / 255, 0, 1)

    def words(s, text, f, x, y, track=0.0, squeeze=1.0, arc=None, slant=0.0, turn=0.0, stroke=0.0, anchor='m'):
        """a line of letters with its middle at (x, y) mm; `arc` (radius, +1 over a circle's top, -1 under its foot) round the
        middle at (x, y); `track` more room between the letters (mm)"""
        S = 2
        big = f.font_variant(size=f.size * S)
        sw = round(stroke * K * S)
        if arc:
            m = Image.new('L', (s.W * S, s.H * S), 0)
            rad, way = arc
            wid = [big.getlength(c) / K / S * squeeze + track for c in text]
            tot = sum(wid) - track
            at = -tot / 2
            up = big.getbbox('H')
            for c, w in zip(text, wid):
                mid = at + (w - track) / 2
                an = mid / rad
                g = Image.new('L', (int(big.getlength(c) + 8 * S * K * 0.3 + 40), int(f.size * S * 1.7)), 0)
                ImageDraw.Draw(g).text((g.width / 2, g.height / 2), c, font=big, fill=255, anchor='mm', stroke_width=sw, stroke_fill=255)
                if squeeze != 1:
                    g = g.resize((max(1, int(g.width * squeeze)), g.height), Image.LANCZOS)
                g = g.rotate(-math.degrees(an) if way > 0 else math.degrees(an), Image.BICUBIC, True)
                px, py = x + rad * math.sin(an), y - way * rad * math.cos(an)
                box = (int(px * K * S - g.width / 2), int(py * K * S - g.height / 2))
                m.paste(ImageChops.lighter(m.crop((*box, box[0] + g.width, box[1] + g.height)), g), box)
                at += w
            return s.arr(m.resize((s.W, s.H), Image.LANCZOS))
        wid = [big.getlength(c) + track * K * S for c in text]
        tot = max(8, int(sum(wid) + 60 + 2 * sw))
        g = Image.new('L', (tot, int(f.size * S * 1.9)), 0)
        d = ImageDraw.Draw(g)
        if track:
            at = 30 + sw
            for c, w in zip(text, wid):
                d.text((at, g.height / 2), c, font=big, fill=255, anchor='lm', stroke_width=sw, stroke_fill=255)
                at += w
            tot2 = at - track * K * S + 30
            g = g.crop((0, 0, int(tot2), g.height))
        else:
            d.text((g.width / 2, g.height / 2), text, font=big, fill=255, anchor='mm', stroke_width=sw, stroke_fill=255)
        if squeeze != 1:
            g = g.resize((max(1, int(g.width * squeeze)), g.height), Image.LANCZOS)
        if slant:
            w = round(g.height * abs(slant))
            g = g.transform((g.width + w, g.height), Image.AFFINE, (1, slant, -w if slant > 0 else 0, 0, 1, 0), Image.BICUBIC)
        if turn:
            g = g.rotate(turn, Image.BICUBIC, True)
        g = g.resize((max(1, g.width // S), max(1, g.height // S)), Image.LANCZOS)
        m = s.mask()
        ox = x * K - g.width / 2 if anchor == 'm' else x * K - 15 - sw / S if anchor == 'l' else x * K - g.width + 15
        m.paste(g, (round(ox), round(y * K - g.height / 2)))
        return s.arr(m)

    # ---- ink
    def ink(s, m, colour, foil=0.0, up=0.0, rough=None, alpha=1.0):
        """`colour` one, or stops of a ramp down the mask's own height"""
        if isinstance(m, tuple):
            m = s.rect(*m)
        m = m * alpha
        if isinstance(colour, str):
            col = np.array(rgb(colour), np.float32)
        elif isinstance(colour, np.ndarray):
            col = colour
        else:
            rows = np.flatnonzero(m.max(1) > 0.02)
            a, b = (rows[0], rows[-1] + 1) if len(rows) else (0, s.H)
            col = np.zeros((s.H, s.W, 3), np.float32)
            col[a:b] = ramp(s.W, b - a, colour)
        q = m[..., None]
        s.c = s.c * (1 - q) + col * q
        s.foil = s.foil * (1 - m) + foil * m
        s.up = s.up * (1 - m * 0.999) + up * m if up >= 0 else s.up + up * m
        s.r = s.r * (1 - m) + (rough if rough is not None else (0.26 if foil > 0.5 else 0.5)) * m
        return m

    def paste(s, im, x, y, w, foil=0.0, up=0.0):
        """a picture (RGBA) with its middle at (x, y), `w` mm wide"""
        im = im.resize((round(w * K), round(im.height * w * K / im.width)), Image.LANCZOS)
        o = Image.new('RGBA', (s.W, s.H), (0, 0, 0, 0))
        o.paste(im, (round(x * K - im.width / 2), round(y * K - im.height / 2)))
        a = np.asarray(o, np.float32)
        s.ink(a[..., 3] / 255, a[..., :3], foil, up)

    def cut(s, m):
        s.a = np.minimum(s.a, m)

    def lattice(s, m, dark, cell=9.0, line=0.42, foil=0.0, up=0.0, alpha=1.0):
        """the Akan lattice of the poster's label and the man's shirt: diamonds in diamonds, a zigzag between"""
        yy, xx = np.mgrid[0:s.H, 0:s.W]
        x, y = xx / K / cell, yy / K / cell
        u, v = np.abs((x % 1) - 0.5), np.abs((y % 1) - 0.5)
        d = u + v
        q = np.zeros_like(d)
        for r in (0.10, 0.22, 0.34, 0.46):
            q = np.maximum(q, np.clip((line / cell / 2 * 1.4 - np.abs(d - r)) * cell * K, 0, 1))
        q = np.maximum(q, np.clip((0.045 - d) * cell * K, 0, 1))
        e = np.abs(d - 0.60)
        q = np.maximum(q, np.clip((line / cell * 0.7 - e) * cell * K, 0, 1) * ((x * 6 % 1) > 0.32))
        return s.ink((q * m).astype(np.float32), dark, foil, up, alpha=alpha)

    def grain(s, k=0.03, size=0.10):
        """the paper's own fibre, and the ink's unevenness"""
        # (made coarse and laid over smoothly: a blur of floats is not something Pillow does)
        n = rng.normal(size=(max(4, round(s.h / size / 1.6)), max(4, round(s.w / size / 1.6)))).astype(np.float32)
        q = np.asarray(Image.fromarray(n).resize((s.W, s.H), Image.BICUBIC))
        q = q / (q.std() + 1e-6)
        s.c = np.clip(s.c * (1 + k * q[..., None] * (1 - 0.8 * s.foil[..., None])), 0, 255)
        s.up = s.up + 0.05 * q * (1 - s.foil)

    def bars(s, x, y, w=16, h=9, turn=False):
        s.ink(s.rect(x, y, x + w, y + h), '#ffffff')
        m = s.mask()
        d = ImageDraw.Draw(m)
        at = x + 1.2
        while at < x + w - 1.2:
            b = rng.choice([0.22, 0.38, 0.6])
            d.rectangle([at * K, (y + 0.8) * K, (at + b) * K, (y + h - 2.2) * K], fill=255)
            at += b + rng.choice([0.25, 0.45, 0.7])
        s.ink(s.arr(m), '#101010')
        s.ink(s.words('6 03 1207 55184 2', font('Arial', 1.5), x + w / 2, y + h - 1.1), '#101010')

    def lines(s, x, y, rows, f, colour, gap=1.35, anchor='m', **k):
        for i, t in enumerate(rows):
            s.ink(s.words(t, f, x, y + i * f.size / K * gap, anchor=anchor, **k), colour)

    def done(s, grain=0.018):
        s.grain(grain)
        return s


# ---------------------------------------------------------------- the parts they share
def emblem():
    """the two brothers in their ring, cut from the poster"""
    im = Image.open(POSTER).convert('RGB').crop((118, 210, 406, 492))
    S = 4
    m = Image.new('L', (im.width * S, im.height * S), 0)
    d = ImageDraw.Draw(m)
    cx, cy, r = (261.5 - 118) * S, (350.5 - 210) * S, 134.5 * S
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    m = m.resize(im.size, Image.LANCZOS)
    a = np.asarray(im.resize((im.width * 3, im.height * 3), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2.2, 90, 2)))
    q = Image.fromarray(a).convert('RGBA')
    q.putalpha(m.resize(q.size, Image.LANCZOS))
    return q


EMBLEM = emblem()


def distillers():
    """the ring with the makers on its ribbon in place of the bitters: for the gin and the rest of the range"""
    im = EMBLEM.copy()
    cx, cy, r = 143.5 * 3, 140.5 * 3, 134.5 * 3
    S = 2
    o = Image.new('RGBA', (im.width * S, im.height * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(o)
    arc = lambda q, a, b: [((cx + q * r * math.cos(math.radians(t))) * S, (cy + q * r * math.sin(math.radians(t))) * S) for t in np.linspace(a, b, 60)]
    d.polygon(arc(0.955, 148, 32) + arc(0.66, 32, 148), fill=(12, 11, 10, 255))
    d.polygon(arc(0.925, 145, 35) + arc(0.69, 35, 145), fill=(240, 190, 60, 255))
    d.polygon(arc(0.905, 143, 37) + arc(0.71, 37, 143), fill=(252, 214, 104, 255))
    f = font('DIN Condensed Bold', 7.0 * 12 / K).font_variant(size=int(0.215 * r * S))
    text, track = 'DISTILLERS', 0.045 * r * S
    wid = [f.getlength(c) + track for c in text]
    at = -(sum(wid) - track) / 2
    for c, w in zip(text, wid):
        a = -(at + (w - track) / 2) / (0.80 * r * S)
        g = Image.new('L', (int(f.size * 1.8), int(f.size * 1.8)), 0)
        ImageDraw.Draw(g).text((g.width / 2, g.height / 2), c, font=f, fill=255, anchor='mm')
        g = g.rotate(math.degrees(a), Image.BICUBIC)
        px, py = (cx - 0.805 * r * math.sin(a)) * S, (cy + 0.805 * r * math.cos(a)) * S
        o.paste(Image.new('RGBA', g.size, (20, 16, 12, 255)), (int(px - g.width / 2), int(py - g.height / 2)), g)
        at += w
    im.alpha_composite(o.resize(im.size, Image.LANCZOS))
    q = np.asarray(im).copy()
    q[..., 3] = np.asarray(EMBLEM)[..., 3]
    return Image.fromarray(q)


MAKERS = distillers()


def star(l, x, y, r, colour, foil=0.0, n=5, turn=-math.pi / 2, inner=0.42, up=0.0):
    l.ink(l.shape([(x + (r if k % 2 == 0 else r * inner) * math.cos(turn + k * math.pi / n), y + (r if k % 2 == 0 else r * inner) * math.sin(turn + k * math.pi / n)) for k in range(2 * n)]), colour, foil, up)


def seal(l, x, y, r, ground, line, lines_, foil=1.0):
    """a small round seal: a milled edge, a word round it"""
    e = l.shape([(x + (r + 0.35 * (k % 2)) * math.cos(k * math.pi / 45), y + (r + 0.35 * (k % 2)) * math.sin(k * math.pi / 45)) for k in range(90)])
    l.ink(e, ground, foil, 0.8)
    l.ink(l.edge(l.oval(x, y, r - 0.7), 0.3), line)
    for k, (t, mm) in enumerate(lines_):
        l.ink(l.words(t, font('DIN Condensed Bold', mm), x, y + (k - (len(lines_) - 1) / 2) * mm * 0.95), line)


FOOD = {'ketchup', 'mayo'}
SMALL = ['Produced and bottled by HappyBrother Distillers,', 'Ring Road Industrial Area, Chale City.', 'Drink responsibly. Not for sale to persons under 18.']


def back(name, title, body, ground, ink, vol, abv=None, accent=None, rows=SMALL, foil_edge=None):
    """the label behind: what it is, how much, the bars; seen through the drink from the front, so its own back is paper"""
    w, a, b = D[name]['back']
    l = Label(w, b - a, ground)
    h = b - a
    if foil_edge:
        l.ink(l.edge(l.rect(1.4, 1.4, w - 1.4, h - 1.4, 1.5), 0.5), foil_edge, 1, 0.6)
    l.ink(l.words(title, font('DIN Condensed Bold', 5.2), w / 2, 7.5, track=0.3), accent or ink)
    f = font('Arial', 1.75)
    l.lines(w / 2, 13.5, body, f, ink)
    y = 13.5 + len(body) * 1.75 * 1.35 + 2
    l.ink(l.rect(6, y, w - 6, y + 0.25), ink)
    l.lines(w / 2, y + 3, rows, font('Arial', 1.45), ink)
    y += 3 + len(rows) * 1.45 * 1.35
    room = h - 17 - y
    if room > 9:
        # the maker's ring, with a line of its own round it, and the three small signs every bottle has
        r = min(room * 0.36, w * 0.17)
        cy = y + room * 0.46
        if name.startswith('hb-'):
            g = EMBLEM.convert('LA').convert('RGBA') if name == 'hb-silver' else EMBLEM if name in ('hb-bitters', 'hb-flask') else MAKERS
            l.paste(g, w / 2, cy, 2 * r, 0.3, 0.5)
        else:
            l.ink(l.edge(l.oval(w / 2, cy, r), 0.35), accent or ink)
            l.ink(l.edge(l.oval(w / 2, cy, r * 0.86), 0.2), accent or ink)
            star(l, w / 2, cy, r * 0.62, accent or ink)
        for s in (-1, 1):
            sx = w / 2 + s * (r + (w / 2 - r) * 0.5)
            if s < 0:                                       # (bring it back: three arrows in a ring)
                for k in range(3):
                    a0 = k * 2.0944
                    pts = [(sx + q * math.cos(a), cy + q * math.sin(a)) for q, span in ((3.4, np.linspace(a0, a0 + 1.35, 12)), (2.6, np.linspace(a0 + 1.35, a0, 12))) for a in span]
                    l.ink(l.shape(pts), ink)
                    a = a0 + 1.35
                    l.ink(l.shape([(sx + 4.3 * math.cos(a), cy + 4.3 * math.sin(a)), (sx + 1.7 * math.cos(a), cy + 1.7 * math.sin(a)), (sx + 3.0 * math.cos(a + 0.5), cy + 3.0 * math.sin(a + 0.5))]), ink)
            elif name in FOOD:                              # (keep it cold: a flake)
                for k in range(6):
                    a = k * math.pi / 3
                    c, q = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
                    arm = lambda u, v: (sx + c[0] * u + q[0] * v, cy + c[1] * u + q[1] * v)
                    l.ink(l.shape([arm(0, -0.28), arm(3.7, -0.28), arm(3.7, 0.28), arm(0, 0.28)]), ink)
                    for t in (-1, 1):
                        l.ink(l.shape([arm(2.0, 0), arm(3.1, 1.1 * t), arm(3.4, 0.8 * t), arm(2.5, 0)]), ink)
            else:                                           # (18: not under it)
                l.ink(l.edge(l.oval(sx, cy, 3.6), 0.5), ink)
                l.ink(l.words('18+', font('Arial Bold', 2.7), sx, cy), ink)
    l.bars(6, h - 14.5, 19, 9.5)
    l.ink(l.words(f'L {rng.integers(1000, 9999)} {rng.integers(10, 99)}   12:{rng.integers(10, 59)}', font('Courier New Bold', 1.8), w - 14, h - 3.0), '#3a3a3a' if accent is None and isinstance(ground, str) and ground == '#14110e' else ink, alpha=0.75)
    l.ink(l.words(vol, font('DIN Condensed Bold', 6.5), w - 14, h - 12), ink)
    if abv:
        l.ink(l.words(abv, font('DIN Condensed Bold', 4.2), w - 14, h - 7), ink)
    l.cut(l.rect(0, 0, w, h, 1.2))
    return l.done()


L = {}


def label(f):
    L[f.__name__.replace('_', '-')] = f
    return f


def size(name, which='front'):
    w, a, b = D[name][which]
    return w, b - a


# ---------------------------------------------------------------- HappyBrother
@label
def hb_bitters():
    """the poster's bottle: gold with the lattice in it, a black band that runs down into a shield, the emblem over both"""
    w, h = size('hb-bitters')
    l = Label(w, h, [(0, '#f4c93c'), (0.5, '#eebb27'), (1, '#e2a81a')], 0.42)
    x = w / 2
    whole = l.rect(0, 0, w, h)
    l.foil[:] = 0.55
    l.lattice(whole, '#b77f0c', 9.4, 0.5, 0.75, 0.55, 0.62)
    band = l.rect(0, 52.5, w, 71)
    shield = l.shape([(x - 26, 60), (x + 26, 60), (x + 26, 82), (x + 25, 87), (x + 20, 92), (x, 98.5), (x - 20, 92), (x - 25, 87), (x - 26, 82)])
    top = l.shape([(x - 26, 60), (x - 26, 24), (x - 21, 17.5), (x + 21, 17.5), (x + 26, 24), (x + 26, 60)])
    body = np.maximum(np.maximum(band, shield), top)
    l.ink(body, '#0d0c0b', 0, 0.35, 0.34)
    q = Image.fromarray((body * 255).astype(np.uint8))
    for _ in range(7):
        q = q.filter(ImageFilter.MinFilter(3))
    l.ink(l.edge(np.asarray(q, np.float32) / 255, 0.55), GOLD, 1, 1.0)
    l.paste(EMBLEM, x, 28, 47, 0.35, 0.6)
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 13.6), x, 62.9, squeeze=0.95, track=0.12), GOLD, 1, 1.0)
    l.ink(l.words('HERBAL BITTERS', font('DIN Condensed Bold', 7.4), x, 76.4, track=0.4), '#fff4cf')
    l.ink(l.rect(x - 16, 80.3, x + 16, 80.6), GOLD, 1, 0.6)
    l.ink(l.words('100% NATURAL POWER TONIC', font('DIN Condensed Bold', 3.9), x, 84.0, track=0.2), '#f6d978')
    for k, r in ((-1, 1.35), (0, 1.9), (1, 1.35)):
        star(l, x + k * 5, 90.4 - (0.6 if k == 0 else 0), r, GOLD, 1, up=0.8)
    for s, t in ((-1, '750 ml'), (1, '42% vol')):
        l.ink(l.words(t, font('DIN Condensed Bold', 4.4), x + s * 40, 95.5), '#171310')
    for s, t in ((-1, 'MAXIMUM POWER'), (1, 'TOTAL VITALITY')):
        l.ink(l.words(t, font('DIN Condensed Bold', 2.9), x + s * 41.6, 62.2, track=0.1), '#f0c23c')
        for y in (58.6, 65.2):
            l.ink(l.rect(x + s * 41.6 - 8.6, y, x + s * 41.6 + 8.6, y + 0.3), GOLD, 1)
    l.ink(l.edge(l.rect(0.9, 0.9, w - 0.9, h - 0.9, 0.8), 0.45), '#17130f')
    l.cut(l.rect(0, 0, w, h, 1.0))
    return l.done(0.012)


@label
def hb_bitters_back():
    return back('hb-bitters', 'DRINK HAPPY. STAY STRONG.', ['Roots, barks and seeds of the forest, steeped', 'forty days and blended by the brothers for', 'your strength. Take one tot before a meal.', '', 'Shake well. The herbs may settle.'],
                [(0, '#f0c033'), (1, '#e0a71c')], '#15110d', '750 ml', '42% vol')


@label
def hb_silver():
    """the clear spirit: metal paper, brushed, black print, the ring of the emblem blind-pressed"""
    w, h = size('hb-silver')
    l = Label(w, h, [(0, '#e7eaed'), (0.5, '#cfd4d9'), (1, '#e3e6e9')], 0.30)
    l.foil[:] = 1
    yy, xx = np.mgrid[0:l.H, 0:l.W]
    l.up += 0.12 * np.asarray(Image.fromarray(rng.normal(size=(l.H, 8)).astype(np.float32)).resize((l.W, l.H), Image.BICUBIC))
    x = w / 2
    l.ink(l.rect(0, 0, w, 17), '#0f1012', 0, 0.3, 0.4)
    l.ink(l.rect(0, 17.6, w, 18.3), '#0f1012')
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 9.5), x, 9.5, track=0.6), SILVER, 1, 1)
    l.ink(l.oval(x, 45, 24.5), '#0f1012', 0, 0.4, 0.4)
    l.ink(l.edge(l.oval(x, 45, 23.4), 0.5), SILVER, 1, 1)
    g = EMBLEM.convert('LA').convert('RGBA')
    l.paste(g, x, 45.4, 42.5, 0.8, 0.7)
    l.ink(l.words('SILVER', font('Futura', 17.5, 2), x, 78.6, track=1.8), '#0f1012', 0, 0.5)
    l.ink(l.words('CLEAR HERBAL SPIRIT', font('DIN Condensed Bold', 5.4), x, 91.6, track=0.7), '#0f1012')
    l.ink(l.rect(x - 34, 95.6, x + 34, 95.9), '#0f1012')
    l.ink(l.words('THREE TIMES DISTILLED   40% vol   750 ml', font('DIN Condensed Bold', 3.7), x, 99.6, track=0.25), '#0f1012')
    l.ink(l.edge(l.rect(0.8, 0.8, w - 0.8, h - 0.8, 0.8), 0.35), '#0f1012')
    l.cut(l.rect(0, 0, w, h, 0.8))
    return l.done(0.008)


@label
def hb_silver_back():
    return back('hb-silver', 'CLEAN. COLD. BROTHERLY.', ['The brothers\' herbs, distilled three times until', 'nothing is left of them but their warmth.', 'Serve from the ice, straight or with lime.'], [(0, '#e9ecef'), (1, '#d5dade')], '#121315', '750 ml', '40% vol')


@label
def hb_gin():
    """dry gin: a tall cream label, deep green, juniper drawn on it"""
    w, h = size('hb-gin')
    l = Label(w, h, '#f4eedd')
    x = w / 2
    l.ink(l.edge(l.rect(1.6, 1.6, w - 1.6, h - 1.6, 1.0), 0.7), '#0f4b32', 0, 0.4)
    l.ink(l.edge(l.rect(3.0, 3.0, w - 3.0, h - 3.0, 0.6), 0.25), GOLD, 1, 0.8)
    l.paste(MAKERS, x, 17.5, 23, 0.3, 0.5)
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 6.4), x, 33.6, track=0.6), '#0f4b32', 0, 0.4)
    l.ink(l.rect(0, 38.2, w, 65.5), '#0f4b32', 0, 0.3, 0.45)
    l.ink(l.rect(0, 39.3, w, 39.6), GOLD, 1, 0.7)
    l.ink(l.rect(0, 64.1, w, 64.4), GOLD, 1, 0.7)
    l.ink(l.words('DRY GIN', font('Bodoni 72', 14.6, 2), x, 50.4, squeeze=0.84, track=0.25), GOLD, 1, 1)
    l.ink(l.words('CHALE CITY', font('DIN Condensed Bold', 4.4), x, 60.6, track=1.6), '#f4eedd')
    # juniper: a sprig with its needles and berries
    for s in (-1, 1):
        for k in range(9):
            t = k / 8
            px, py = x + s * (4 + 17 * t), 81.5 - 6.5 * math.sin(t * 2.4)
            for q in (-1, 1):
                a = s * (0.5 + 0.2 * t) + q * 0.95
                l.ink(l.shape([(px, py), (px + 4.6 * math.sin(a) - 0.35, py - 4.6 * math.cos(a)), (px + 4.6 * math.sin(a) + 0.35, py - 4.6 * math.cos(a))]), '#2c6b46')
        for px, py, r in ((6, 83.4, 2.0), (12, 79.4, 2.3), (17.5, 77.4, 1.8)):
            l.ink(l.oval(x + s * px, py, r), [(0, '#5a6fae'), (1, '#1f2c5c')], 0, 0.5)
            l.ink(l.oval(x + s * px - 0.6, py - 0.7, 0.5), '#cdd6f2')
    l.ink(l.words('LIME LEAF, GRAINS OF PARADISE,', font('DIN Condensed Bold', 3.3), x, 89.2, track=0.2), '#0f4b32')
    l.ink(l.words('JUNIPER', font('DIN Condensed Bold', 3.3), x, 92.6, track=0.2), '#0f4b32')
    l.ink(l.words('750 ml  43% vol', font('DIN Condensed Bold', 3.2), x, 97.0, track=0.2), '#0f4b32')
    l.cut(l.rect(0, 0, w, h, 1.2))
    return l.done()


@label
def hb_gin_back():
    return back('hb-gin', 'A BROTHER TO TONIC', ['Lime leaf and grains of paradise', 'over juniper, distilled in copper.', 'Long, with ice.'], '#f4eedd', '#0f4b32', '750 ml', '43% vol')


@label
def hb_whisky():
    """OLD BROTHER: cream paper, copper and black, an old engraver's label"""
    w, h = size('hb-whisky')
    l = Label(w, h, [(0, '#efe3c6'), (0.5, '#f5ecd4'), (1, '#e9dab8')])
    x = w / 2
    l.ink(l.edge(l.rect(1.2, 1.2, w - 1.2, h - 1.2, 2.5), 1.0), '#1a1410')
    l.ink(l.edge(l.rect(2.9, 2.9, w - 2.9, h - 2.9, 1.8), 0.3), COPPER, 1, 0.8)
    l.ink(l.words('OLD', font('Bodoni 72', 10.5, 2), x, 10.8, track=2.4), '#1a1410', 0, 0.5)
    for s in (-1, 1):
        l.ink(l.rect(x + s * 22 - 6.5, 10.6, x + s * 22 + 6.5, 10.9), COPPER, 1, 0.6)
    l.ink(l.words('BROTHER', font('Bodoni 72', 15.5, 2), x, 24.6, track=0.5, squeeze=0.80), '#1a1410', 0, 0.6)
    l.ink(l.rect(0, 36, w, 48.5), '#1a1410', 0, 0.3, 0.42)
    l.ink(l.rect(0, 37, w, 37.35), COPPER, 1, 0.7)
    l.ink(l.rect(0, 47.2, w, 47.55), COPPER, 1, 0.7)
    l.ink(l.words('BLENDED WHISKY', font('Copperplate', 6.4, 1), x, 42.4, track=0.25), COPPER, 1, 1)
    l.ink(l.words('Aged in oak by the sea', font('Snell Roundhand' if False else 'SnellRoundhand', 6.6), x, 56), '#7a3414')
    for s in (-1, 1):
        for k in range(7):
            t = k / 6
            l.ink(l.oval(x + s * (12 + 15 * t), 67.5 - 4.2 * math.sin(t * 2.2), 1.7 - 0.6 * t, 0.85), COPPER, 1, 0.8)
    star(l, x, 66.5, 4.4, COPPER, 1, n=8, inner=0.6, up=1)
    l.ink(l.words('8', font('Bodoni 72', 6.0, 2), x, 66.3), '#1a1410')
    l.ink(l.words('750 ml', font('DIN Condensed Bold', 3.8), 12.5, 76.5), '#1a1410')
    l.ink(l.words('40% vol', font('DIN Condensed Bold', 3.8), w - 12.5, 76.5), '#1a1410')
    l.ink(l.words('HAPPYBROTHER DISTILLERS', font('DIN Condensed Bold', 3.1), x, 76.7, track=0.3), '#1a1410')
    l.cut(l.rect(0, 0, w, h, 3.2))
    return l.done()


@label
def hb_whisky_back():
    return back('hb-whisky', 'PATIENCE IS A BROTHER', ['Malt and grain, laid down in oak where the', 'sea air comes through the staves. Honey,', 'smoke and a little salt.'], '#f3e9cf', '#1a1410', '750 ml', '40% vol')


@label
def hb_tonic():
    """the tonic wine: cream and oxblood, a cluster of grapes, gold rules"""
    w, h = size('hb-tonic')
    l = Label(w, h, '#f5ecd8')
    x = w / 2
    l.ink(l.rect(0, 0, w, 22), [(0, '#5c0812'), (1, '#7d0d16')], 0, 0.3, 0.42)
    l.ink(l.rect(0, 21.6, w, 22.3), GOLD, 1, 0.8)
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 11), x, 11.6, track=0.6), GOLD, 1, 1)
    l.ink(l.words('Tonic', font('SnellRoundhand', 25, 2), x - 6, 37.5), '#7d0d16', 0, 0.5)
    l.ink(l.words('WINE', font('Bodoni 72', 9.6, 2), x + 22, 52.3, track=2.2), '#2a120e', 0, 0.5)
    l.ink(l.rect(x - 38, 58.8, x + 38, 59.1), GOLD, 1, 0.7)
    l.ink(l.words('RED  ·  SWEET  ·  STRENGTHENING', font('DIN Condensed Bold', 4.6), x, 63.8, track=0.5), '#2a120e')
    g = [(0, 0), (4.4, 0.2), (-4.4, 0.2), (2.2, 3.9), (-2.2, 3.9), (6.6, 3.7), (-6.6, 3.7), (0, 7.6), (4.4, 7.4), (-4.4, 7.4), (2.2, 11.2), (-2.2, 11.2), (0, 14.6)]
    for px, py in g:
        l.ink(l.oval(x + px, 76 + py, 2.6), [(0, '#8d1b3a'), (0.5, '#5a0d24'), (1, '#2c0612')], 0, 0.5)
        l.ink(l.oval(x + px - 0.8, 75.2 + py, 0.6), '#f0c6d2')
    for s in (-1, 1):
        l.ink(l.shape([(x, 75), (x + s * 6, 69.5), (x + s * 14, 71), (x + s * 17, 76), (x + s * 12, 80), (x + s * 8, 78), (x + s * 5, 79)]), [(0, '#4f8a3c'), (1, '#1f4a20')], 0, 0.4)
    for s, t in ((-1, '750 ml'), (1, '16% vol')):
        l.ink(l.words(t, font('DIN Condensed Bold', 4.6), x + s * 34, 101), '#2a120e')
    l.ink(l.edge(l.rect(1, 1, w - 1, h - 1, 0.6), 0.4), GOLD, 1, 0.7)
    l.cut(l.rect(0, 0, w, h, 0.8))
    return l.done()


@label
def hb_tonic_back():
    return back('hb-tonic', 'FOR AFTER THE HARVEST', ['Red wine with roots and iron in it, as our', 'mothers gave it. One small glass in the', 'evening. Keep cool once opened.'], '#f5ecd8', '#4a0a12', '750 ml', '16% vol')


@label
def hb_schnapps():
    """aromatic schnapps, for the pouring of drink: white and orange, a stool of the elders"""
    w, h = size('hb-schnapps')
    l = Label(w, h, '#fbf7ec')
    x = w / 2
    l.ink(l.rect(0, 0, w, 15.5), '#d9541a', 0, 0.3, 0.45)
    l.ink(l.rect(0, h - 11, w, h), '#d9541a', 0, 0.3, 0.45)
    l.ink(l.rect(0, 16.2, w, 16.8), '#14532f')
    l.ink(l.rect(0, h - 12.3, w, h - 11.7), '#14532f')
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 8.4), x, 8.6, track=0.4), '#fffaf0', 0, 0.5)
    l.ink(l.words('AROMATIC', font('Copperplate', 7.2, 1), x, 24, track=0.9), '#14532f')
    l.ink(l.words('SCHNAPPS', font('Rockwell', 11.6, 2), x, 34.5, squeeze=0.72), '#14532f', 0, 0.5)
    # the stool: a deep crescent of a seat, two bowed legs and a pierced pillar between them, on a flat foot
    y, T = 56, np.linspace(-1, 1, 40)
    l.ink(l.shape([(x + 17 * t, y - 4.9 - 7.4 * t * t) for t in T] + [(x + 17.6 * t, y - 0.9 - 7.0 * t * t * (1.4 - 0.4 * t * t)) for t in T[::-1]]), GOLD, 1, 0.9)
    for q in (-1, 1):
        bow = lambda t, w_: x + q * (6.6 + 3.4 * t * t + w_)
        l.ink(l.shape([(bow(t, -1.5), y + 2.9 + 5.2 * t) for t in T] + [(bow(t, 1.5), y + 2.9 + 5.2 * t) for t in T[::-1]]), GOLD, 1, 0.9)
    l.ink(l.rect(x - 2.9, y - 1.6, x + 2.9, y + 8), GOLD, 1, 0.9)
    for q in (0.9, 5.0):
        l.ink(l.oval(x, y + q, 1.25, 1.45), '#fbf7ec')
    l.ink(l.shape([(x - 13.4, y + 7.5), (x + 13.4, y + 7.5), (x + 14.2, y + 10.2), (x - 14.2, y + 10.2)]), GOLD, 1, 0.9)
    l.ink(l.words('For the elders, the ancestors and the feast', font('Georgia Italic', 3.0), x, y + 14.6), '#14532f')
    l.ink(l.words('750 ml     40% vol', font('DIN Condensed Bold', 5.0), x, h - 5.0, track=0.4), '#fffaf0')
    l.cut(l.rect(0, 0, w, h, 0.8))
    return l.done()


@label
def hb_schnapps_back():
    return back('hb-schnapps', 'POUR, THEN DRINK', ['Neutral spirit with aromatic herbs, for', 'naming days, weddings and funerals.', 'Pour to the ground first.'], '#fbf7ec', '#14532f', '750 ml', '40% vol')


@label
def hb_cream():
    """SWEET SISTER: strawberries and cream, a script in wine red on blush"""
    w, h = size('hb-cream')
    l = Label(w, h, [(0, '#fff4f0'), (1, '#f9d3d0')])
    x = w / 2
    m = l.oval(x, h / 2, 44, 38.5)
    l.ink(l.edge(m, 0.9), GOLD, 1, 0.9)
    l.ink(l.edge(l.oval(x, h / 2, 42, 36.6), 0.3), '#8f1a3c')
    l.ink(l.words('Sweet', font('SnellRoundhand', 20, 2), x - 11, 24), '#8f1a3c', 0, 0.6)
    l.ink(l.words('Sister', font('SnellRoundhand', 24, 2), x + 6, 38.5), '#8f1a3c', 0, 0.6)
    l.ink(l.words('STRAWBERRY CREAM LIQUEUR', font('DIN Condensed Bold', 4.8), x, 52.6, track=0.4), '#5d1026')
    for px, py, r in ((-10, 61.6, 4.8), (0, 63.2, 5.4), (10.5, 61.7, 4.7)):
        l.ink(l.shape([(x + px + r * 0.92 * math.sin(a) * (1 - 0.18 * math.cos(a)), py - r * 0.95 * math.cos(a) + (r * 0.25 if math.cos(a) < 0 else 0)) for a in np.linspace(0, 2 * math.pi, 40)]), [(0, '#f0505c'), (1, '#a80f28')], 0, 0.5)
        for q in range(12):
            a, d = q * 2.4, r * 0.72 * math.sqrt((q + 0.5) / 12)
            l.ink(l.oval(x + px + d * math.sin(a), py + 0.4 + d * math.cos(a), 0.3, 0.5), '#ffe59a')
        for a in (-0.9, -0.3, 0.3, 0.9):
            l.ink(l.shape([(x + px, py - r * 0.75), (x + px + 3.2 * math.sin(a) - 0.6, py - r * 0.95 - 2.0 * math.cos(a)), (x + px + 3.2 * math.sin(a) + 0.6, py - r * 0.8 - 1.6 * math.cos(a))]), '#3d7a34')
    l.ink(l.words('750 ml   17% vol', font('DIN Condensed Bold', 2.9), x, 72.0, track=0.15), '#5d1026')
    l.cut(m)
    return l.done()


@label
def hb_ginger():
    """SMALL BROTHER: ginger and honey, black with a comb of gold"""
    w, h = size('hb-ginger')
    l = Label(w, h, '#14110e', 0.42)
    x = w / 2
    yy, xx = np.mgrid[0:l.H, 0:l.W]
    c = 5.2 * K
    r3 = math.sqrt(3)
    best = np.full((l.H, l.W), 1e9)
    for ox, oy in ((0, 0), (0.5, r3 / 2)):
        px, py = (xx / c - ox) % 1, (yy / c - oy) % r3
        for qx in (0, 1):
            for qy in (0, r3):
                dx, dy = np.abs(px - qx), np.abs(py - qy)
                best = np.minimum(best, np.maximum(dx, dx * 0.5 + dy * r3 / 2))
    comb = np.clip((best - 0.455) * c * 0.9, 0, 1) * np.clip((yy / K - 44) / 16, 0, 1)
    l.ink(comb.astype(np.float32), GOLD, 1, 0.8)
    l.ink(l.words('SMALL', font('DIN Condensed Bold', 10), x, 11, track=0.8), GOLD, 1, 1)
    l.ink(l.words('BROTHER', font('DIN Condensed Bold', 17.5), x, 24, track=0.3), GOLD, 1, 1)
    l.ink(l.rect(8, 34, w - 8, 34.35), GOLD, 1, 0.8)
    l.ink(l.words('GINGER & HONEY', font('DIN Condensed Bold', 6.6), x, 39.6, track=0.5), '#fff0c4')
    l.ink(l.words('LIQUEUR', font('DIN Condensed Bold', 4.4), x, 45.6, track=1.4), '#fff0c4')
    l.ink(l.rect(x - 17, 62.5, x + 17, 70), '#14110e', 0, 0.2)
    l.ink(l.words('350 ml   30% vol', font('DIN Condensed Bold', 4.2), x, 66.4, track=0.3), '#fff0c4')
    l.ink(l.edge(l.rect(1.0, 1.0, w - 1.0, h - 1.0, 2.0), 0.45), GOLD, 1, 0.9)
    l.cut(l.rect(0, 0, w, h, 2.4))
    return l.done()


@label
def hb_ginger_back():
    return back('hb-ginger', 'IT BITES BACK', ['Fresh ginger and wild honey.', 'Neat, or in tea for a cold.'], '#14110e', '#f1d58a', '350 ml', '30% vol')


@label
def hb_flask():
    """the pocket flask: the big bottle's label on glossy film, plainer"""
    w, h = size('hb-flask')
    l = Label(w, h, [(0, '#f4c93c'), (1, '#e2a81a')], 0.24)
    x = w / 2
    l.lattice(l.rect(0, 0, w, h), '#c08a14', 8.0, 0.45, 0.2, 0.0, 0.7)
    l.ink(l.rect(0, 33, w, 60.5), '#0d0c0b', 0, 0.0, 0.2)
    l.ink(l.rect(0, 33.9, w, 34.4), '#f0c23c')
    l.ink(l.rect(0, 59.1, w, 59.6), '#f0c23c')
    l.paste(EMBLEM, x, 19.5, 33)
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 12), x, 42.8, squeeze=0.92), [(0, '#ffe27a'), (1, '#e6a91c')])
    l.ink(l.words('HERBAL BITTERS', font('DIN Condensed Bold', 6.4), x, 51.4, track=0.4), '#fff4cf')
    l.ink(l.words('100% NATURAL POWER TONIC', font('DIN Condensed Bold', 3.1), x, 56.4, track=0.2), '#f0c23c')
    l.ink(l.words('200 ml     42% vol', font('DIN Condensed Bold', 4.4), x, 66.8, track=0.3), '#17130f')
    l.cut(l.rect(0, 0, w, h, 1.0))
    return l.done(0.004)


@label
def hb_flask_back():
    return back('hb-flask', 'DRINK HAPPY', ['Take one tot before a meal.', 'Shake well.'], [(0, '#f0c033'), (1, '#e0a71c')], '#15110d', '200 ml', '42% vol', rows=SMALL[2:])


# ---------------------------------------------------------------- beers
@label
def chale_lager():
    """CHALE LAGER: a red and gold oval on cream, two palms, a rising sun"""
    w, h = size('chale-lager')
    l = Label(w, h, [(0, '#c8951c'), (0.5, '#e0b13a'), (1, '#b98312')], 0.4)
    l.foil[:] = 0.8
    x, y = w / 2, h / 2
    l.ink(l.oval(x, y, 47, 40.5), '#f8efd9', 0, 0.3)
    l.ink(l.oval(x, y, 45.4, 38.9), '#8e1119', 0, 0.3, 0.45)
    l.ink(l.oval(x, y, 43.6, 37.1), GOLD, 1, 0.6)
    l.ink(l.oval(x, y, 42.6, 36.1), '#f8efd9', 0, 0.3)
    for k in range(24):
        a = math.pi + k * math.pi / 23
        l.ink(l.shape([(x, 38), (x + 27 * math.cos(a - 0.045), 38 + 27 * math.sin(a - 0.045)), (x + 27 * math.cos(a + 0.045), 38 + 27 * math.sin(a + 0.045))]), '#f2c14e', 0.6)
    l.ink(l.oval(x, 38, 12) * l.rect(0, 0, w, 38), [(0, '#f6a821'), (1, '#e2571b')])
    for s in (-1, 1):
        px = x + s * 24.5
        l.ink(l.shape([(px - 0.7, 39), (px + s * 1.8 - 0.4, 22), (px + s * 1.8 + 0.5, 22), (px + 0.9, 39)]), '#3b2413')
        for a in np.linspace(-2.5, 0.6, 7):
            l.ink(l.shape([(px + s * 1.8, 22), (px + s * 1.8 + 7.5 * math.cos(a) , 22 + 7.5 * math.sin(a) + 2.0), (px + s * 1.8 + 5 * math.cos(a), 22 + 5 * math.sin(a) - 0.4)]), '#1f5a2c')
    l.ink(l.shape([(x - 47, 37), (x + 47, 37), (x + 45, 60), (x - 45, 60)]), '#8e1119', 0, 0.4, 0.42)
    l.ink(l.rect(0, 38.0, w, 38.6) * l.oval(x, y, 47, 40.5), GOLD, 1, 0.8)
    l.ink(l.rect(0, 58.4, w, 59.0) * l.oval(x, y, 47, 40.5), GOLD, 1, 0.8)
    l.ink(l.words('CHALE', font('Phosphate' if False else 'Impact', 21), x, 48.4, squeeze=1.18, track=0.7), '#fff6e0', 0, 0.8)
    l.ink(l.words('LAGER BEER', font('Copperplate', 6.8, 1), x, 65.5, track=0.6), '#8e1119')
    l.ink(l.words('BREWED IN CHALE CITY', font('DIN Condensed Bold', 3.4), x, 71.6, track=0.4), '#3b2413')
    l.ink(l.words('625 ml  5% vol', font('DIN Condensed Bold', 3.0), x, 75.4, track=0.3), '#3b2413')
    l.cut(l.oval(x, y, 48.6, 42))
    return l.done()


@label
def chale_lager_neck():
    w, h = size('chale-lager', 'neck')
    l = Label(w, h, [(0, '#c8951c'), (0.5, '#e0b13a'), (1, '#b98312')], 0.36)
    l.foil[:] = 0.8
    x = w / 2
    l.ink(l.rect(0, 9, w, 21), '#8e1119', 0, 0.4, 0.42)
    l.ink(l.words('CHALE', font('Impact', 8.6), x, 15, squeeze=1.15, track=0.4), '#fff6e0', 0, 0.7)
    star(l, x, 5, 2.6, '#8e1119')
    l.ink(l.words('LAGER', font('DIN Condensed Bold', 5), x, 25.4, track=0.8), '#8e1119')
    l.cut(l.rect(0, 0, w, h))
    return l.done()


@label
def chale_lager_back():
    return back('chale-lager', 'CHALE, WE DEY.', ['Barley malt, maize, hops and the', 'water under the city. Serve cold.', 'Return this bottle.'], '#f8efd9', '#8e1119', '625 ml', '5% vol', rows=['Chale Breweries, Spintex, Chale City.', 'Not for sale to persons under 18.'])


@label
def osu_stout():
    """OSU STOUT: black, a castle of cream lines, a gold arch"""
    w, h = size('osu-stout')
    l = Label(w, h, '#12100e', 0.45)
    x = w / 2
    l.ink(l.edge(l.rect(1.2, 1.2, w - 1.2, h - 1.2, 3.6), 0.7), GOLD, 1, 0.9)
    l.ink(l.words('EXTRA STRONG', font('DIN Condensed Bold', 5), x, 9.5, track=1.0), '#e9d9b0')
    f = '#e9d9b0'
    # the castle over the sea
    y = 32
    for q, u, t in ((-22, 7, 9), (-11, 9, 6), (0, 11, 13), (11, 9, 6), (22, 7, 9)):
        l.ink(l.rect(x + q - u / 2, y - t, x + q + u / 2, y), f)
        for k in range(4):
            l.ink(l.rect(x + q - u / 2 + k * u / 3.6, y - t - 1.5, x + q - u / 2 + k * u / 3.6 + u / 7, y - t + 0.1), f)
        l.ink(l.rect(x + q - 0.8, y - t * 0.6, x + q + 0.8, y - t * 0.6 + 2.2), '#12100e')
    for k in range(3):
        l.ink(l.shape([(x - 31 + 62 * t, y + 2 + k * 1.7 + 0.5 * math.sin(t * 25 + k)) for t in np.linspace(0, 1, 60)] + [(x - 31 + 62 * t, y + 2.7 + k * 1.7 + 0.5 * math.sin(t * 25 + k)) for t in np.linspace(1, 0, 60)]), GOLD, 1)
    l.ink(l.words('OSU', font('Rockwell', 21, 2), x, 49, track=1.2), GOLD, 1, 1)
    l.ink(l.words('STOUT', font('DIN Condensed Bold', 10.5), x, 61.4, track=3.0), '#f3e7c8')
    l.ink(l.words('330 ml  7.5% vol', font('DIN Condensed Bold', 3.6), x, 69, track=0.3), f)
    l.cut(l.rect(0, 0, w, h, 4.2))
    return l.done()


@label
def osu_stout_neck():
    w, h = size('osu-stout', 'neck')
    l = Label(w, h, '#12100e', 0.45)
    l.ink(l.rect(0, 1.2, w, 1.8), GOLD, 1, 0.8)
    l.ink(l.rect(0, h - 1.8, w, h - 1.2), GOLD, 1, 0.8)
    l.ink(l.words('OSU STOUT', font('DIN Condensed Bold', 8), w / 2, h / 2 + 0.4, track=0.6), GOLD, 1, 0.9)
    return l.done()


@label
def osu_stout_back():
    return back('osu-stout', 'DARK AS THE NIGHT MARKET', ['Roasted barley and patience.', 'Serve cool, not cold.'], '#12100e', '#e9d9b0', '330 ml', '7.5% vol', rows=['Chale Breweries, Spintex, Chale City.', 'Not for sale to persons under 18.'])


@label
def labadi_gold():
    """LABADI GOLD: green and white on metal paper, a wave under a gold star"""
    w, h = size('labadi-gold')
    l = Label(w, h, [(0, '#dfe5e2'), (1, '#f2f5f3')], 0.3)
    l.foil[:] = 0.9
    x = w / 2
    m = l.rect(0, 0, w, h)
    l.ink(l.rect(0, 0, w, 25), '#0d5a2f', 0, 0.3, 0.42)
    star(l, x, 12.6, 8.6, GOLD, 1, up=1.0)
    for s in (-1, 1):
        l.ink(l.words('EST. ON THE BEACH' if s > 0 else 'PREMIUM EXPORT', font('DIN Condensed Bold', 3.1), x + s * 25, 12.8, track=0.2), '#eaf3ec')
    l.ink(l.words('Labadi', font('SnellRoundhand', 21.5, 2), x + 0.5, 36.8, squeeze=0.94), '#0d5a2f', 0, 0.7)
    l.ink(l.words('GOLD', font('Futura', 9.6, 4), x, 50.5, track=2.6), [(0, '#c8951c'), (1, '#8d6410')], 1, 0.8)
    for k, c in enumerate(('#0d5a2f', '#2f9f8f', '#c7e7e2')):
        pts = [(w * t, 57.5 + 2.8 * k + 1.5 * math.sin(t * 9.4 + k * 1.3)) for t in np.linspace(0, 1, 90)]
        l.ink(l.shape(pts + [(w, h), (0, h)]), c, 0, 0.3)
    l.ink(l.words('330 ml   5.2% vol', font('DIN Condensed Bold', 3.6), x, h - 3.4, track=0.3), '#0d5a2f')
    l.cut(l.rect(0, 0, w, h, 0.8))
    return l.done(0.008)


@label
def labadi_gold_neck():
    w, h = size('labadi-gold', 'neck')
    l = Label(w, h, '#0d5a2f', 0.36)
    star(l, w / 2, 9, 5.6, GOLD, 1, up=1)
    l.ink(l.words('LABADI GOLD', font('DIN Condensed Bold', 5.2), w / 2, 20, track=0.4), '#eaf3ec')
    l.ink(l.rect(0, h - 1.4, w, h - 0.8), GOLD, 1, 0.8)
    return l.done()


@label
def labadi_gold_back():
    return back('labadi-gold', 'ONE FOR THE SHORE', ['All malt, brewed long and cold.', 'Serve on ice by the sea.'], '#f0f4f1', '#0d5a2f', '330 ml', '5.2% vol', rows=['Chale Breweries, Spintex, Chale City.', 'Not for sale to persons under 18.'])


@label
def harmattan_cider():
    """HARMATTAN: a dry orange sky, a red sun, thin birds"""
    w, h = size('harmattan-cider')
    l = Label(w, h, [(0, '#f7c98a'), (0.45, '#f09a55'), (0.8, '#c95a2c'), (1, '#7d2f1b')])
    x = w / 2
    l.ink(l.oval(x, 26, 14.5), [(0, '#fff2cf'), (1, '#f8c56e')])
    for k, (c, y0) in enumerate((('#a9472a', 40), ('#7d2f1b', 45), ('#4a1a12', 50))):
        r2 = np.random.default_rng(k)
        ph = r2.random(4) * 6
        l.ink(l.shape([(w * t, y0 + 2.4 * math.sin(t * 7 + ph[0]) + 1.2 * math.sin(t * 17 + ph[1])) for t in np.linspace(0, 1, 90)] + [(w, h), (0, h)]), c)
    for px, py, s in ((-20, 13, 1), (-14, 17, 0.7), (18, 11, 0.9), (24, 16, 0.6)):
        for q in (-1, 1):
            l.ink(l.shape([(x + px, py), (x + px + q * 3.4 * s, py - 1.7 * s), (x + px + q * 4.2 * s, py - 1.1 * s), (x + px + q * 3.2 * s, py - 1.0 * s)]), '#4a1a12')
    l.ink(l.words('HARMATTAN', font('Futura', 9.4, 4), x, 34.5, track=0.5, squeeze=0.9), '#fffaf0', 0, 0.7)
    l.ink(l.words('APPLE & GINGER CIDER', font('DIN Condensed Bold', 5), x, 54.6, track=0.6), '#ffe6b0')
    l.ink(l.words('330 ml   4.5% vol', font('DIN Condensed Bold', 3.5), x, 60, track=0.3), '#ffe6b0')
    l.cut(l.rect(0, 0, w, h, 1.6))
    return l.done()


@label
def harmattan_cider_neck():
    w, h = size('harmattan-cider', 'neck')
    l = Label(w, h, [(0, '#f7c98a'), (1, '#c95a2c')])
    l.ink(l.oval(w / 2, 10, 6), '#fff2cf')
    l.ink(l.words('HARMATTAN', font('Futura', 3.6, 4), w / 2, 17.8, track=0.4), '#fffaf0')
    return l.done()


@label
def harmattan_cider_back():
    return back('harmattan-cider', 'WHEN THE DUST COMES', ['Pressed apple with fresh ginger.', 'Serve over ice.'], '#fbe7cb', '#7d2f1b', '330 ml', '4.5% vol', rows=['Chale Breweries, Spintex, Chale City.', 'Not for sale to persons under 18.'])


@label
def malt_glass():
    w, h = size('malt-glass')
    old = Image.open(OLD / 'close_asase.png').convert('RGBA').crop((130, 25, 860, 415))
    l = Label(w, h, '#4a1c0b', 0.45)
    a = Image.open(OLD / 'close_asase.png').convert('RGB').crop((0, 0, 960, 440)).resize((l.W, l.H), Image.LANCZOS)
    x = w / 2
    l.ink(l.rect(0, 1.2, w, 1.7), GOLD, 1, 0.8)
    l.ink(l.rect(0, h - 1.7, w, h - 1.2), GOLD, 1, 0.8)
    q = old.resize((old.width * 2, old.height * 2), Image.LANCZOS)
    m = Image.new('L', q.size, 0)
    ImageDraw.Draw(m).ellipse([4, 4, q.width - 4, q.height - 4], fill=255)
    q.putalpha(m)
    l.paste(q, x, h / 2 - 3, 78)
    l.ink(l.words('330 ml', font('DIN Condensed Bold', 4.4), x, h - 5.2, track=0.4), '#f1cf87')
    return l.done()


@label
def malt_glass_neck():
    w, h = size('malt-glass', 'neck')
    l = Label(w, h, '#8e1b16', 0.45)
    l.ink(l.rect(0, 1.2, w, 1.7), GOLD, 1, 0.8)
    l.ink(l.rect(0, h - 1.7, w, h - 1.2), GOLD, 1, 0.8)
    l.ink(l.words('Asase', font('Cochin', 9.5, 1), w / 2, h / 2 - 0.4), '#f7ecd0', 0, 0.5)
    return l.done()


# ---------------------------------------------------------------- printed on the glass itself: one or two baked colours, no paper
def baked(name):
    w, h = size(name)
    l = Label(w, h, '#ffffff', 0.34)
    l.a[:] = 0
    return l


def fired(l, m, c):
    l.ink(m, c, 0, 0.8, 0.34)
    l.a = np.maximum(l.a, m)


@label
def kola_glass():
    l = baked('kola-glass')
    x = l.w / 2
    fired(l, l.words('Chale', font('Brush Script', 13), x - 16, 9.5, turn=5), '#fbfbf8')
    fired(l, l.words('Kola', font('Brush Script', 25), x + 6, 17, turn=5), '#fbfbf8')
    fired(l, l.shape([(x - 32 + 64 * t, 30 + 1.8 * math.sin(t * 5)) for t in np.linspace(0, 1, 60)] + [(x - 32 + 64 * t, 30.6 + 1.8 * math.sin(t * 5) + 1.6 * math.sin(t * math.pi)) for t in np.linspace(1, 0, 60)]), '#fbfbf8')
    fired(l, l.words('300 ml', font('Arial Bold', 2.4), x + 20, 35.5), '#fbfbf8')
    return l.done(0.02)


@label
def citro_glass():
    l = baked('citro-glass')
    x = l.w / 2
    fired(l, l.oval(x, 24, 27, 19), '#fbfbf8')
    fired(l, l.oval(x, 24, 25.4, 17.4), '#1c2f8e')
    fired(l, l.words('Citro', font('Brush Script', 23), x, 23.5, turn=6), '#fbfbf8')
    fired(l, l.words('ORANGE', font('Arial Black', 5.0), x, 50, track=1.0), '#fbfbf8')
    fired(l, l.words('Return this bottle   300 ml', font('Arial Bold', 2.4), x, 57), '#fbfbf8')
    return l.done(0.02)


@label
def lemon_glass():
    l = baked('lemon-glass')
    x = l.w / 2
    fired(l, l.shape([(x, 2), (x + 26, 24), (x, 46), (x - 26, 24)]), '#fbfbf8')
    fired(l, l.shape([(x, 5), (x + 22.5, 24), (x, 43), (x - 22.5, 24)]), '#e7d21a')
    fired(l, l.words('Citro', font('Brush Script', 17), x, 21, turn=6), '#14642c')
    fired(l, l.words('LEMON', font('Arial Black', 4.4), x, 30.5, track=0.4), '#14642c')
    fired(l, l.words('Return this bottle   300 ml', font('Arial Bold', 2.4), x, 54), '#fbfbf8')
    return l.done(0.02)


# ---------------------------------------------------------------- film round plastic: half of it, laid on twice
def film(name, old, w2):
    w, h = size(name)
    im = Image.open(OLD / f'close_{old}.png').convert('RGBA')
    im = im.crop((0, 0, im.width // 2, im.height))
    l = Label(w / 2, h, '#ffffff', 0.2)
    q = im.resize((l.W, l.H), Image.LANCZOS)
    a = np.asarray(q, np.float32)
    l.c, l.a = a[..., :3].copy(), a[..., 3] / 255
    if name == 'water-1500':
        l.ink(l.rect(l.w * 0.70, l.h * 0.90, l.w * 0.86, l.h * 0.985), '#ffffff')
        l.ink(l.words('1.5 litre', font('Arial Bold', 4.0), l.w * 0.79, l.h * 0.935), '#1c2f8e')
    return l.done(0.0)


for _n, _o in (('water-500', 'water'), ('water-1500', 'water'), ('citro-500', 'citro'), ('kola-500', 'kola'), ('sika-330', 'sika')):
    L[_n] = (lambda n, o: lambda: film(n, o, 0))(_n, _o)


@label
def sobolo():
    w, h = size('sobolo')
    im = Image.open(OLD / 'close_sobolo.png').convert('RGB').crop((150, 60, 930, 420))
    l = Label(w, h, '#fff6ea', 0.3)
    q = Image.fromarray(np.asarray(im)).convert('RGBA')
    l.paste(q, w / 2, h / 2, w)
    l.cut(l.rect(0, 0, w, h, 0.6))
    return l.done(0.006)


@label
def ginger():
    """a slip from the copy shop: a computer's lettering on white, cut with scissors"""
    w, h = size('ginger')
    l = Label(w, h, '#fdfdf6', 0.6)
    x = w / 2
    l.ink(l.edge(l.rect(1.5, 1.5, w - 1.5, h - 1.5), 0.6), '#2f7d3a')
    l.ink(l.words('GINGER', font('Arial Black', 9), x - 4, 11), [(0, '#e08a1a'), (1, '#c05a10')])
    l.ink(l.words('DRINK', font('Arial Black', 6.4), x - 4, 19.5), '#2f7d3a')
    l.ink(l.words('Auntie Akos  024 555 0177', font('Comic Sans MS Bold', 3.6), x, 26.5), '#1b2a7a')
    l.ink(l.oval(w - 11, 14, 6.5, 4.4), [(0, '#e9c98a'), (1, '#b98444')])
    l.ink(l.oval(w - 6.5, 10.5, 3.4, 2.6), [(0, '#e9c98a'), (1, '#b98444')])
    a = l.shape([(0.3, 0.6), (w - 0.5, 0), (w, h - 0.8), (0, h)])
    l.cut(a)
    return l.done()


# ---------------------------------------------------------------- the rest of the range
@label
def hb_gin_pet():
    """the gin in the pocket: juniper blue and white on film"""
    w, h = size('hb-gin-pet')
    l = Label(w, h, [(0, '#1f63b8'), (0.55, '#174f97'), (1, '#0e356b')], 0.22)
    x = w / 2
    l.lattice(l.rect(0, 0, w, h), '#3f83d4', 8.0, 0.35, 0, 0, 0.55)
    l.ink(l.oval(x, 21, 18.6), '#ffffff')
    l.paste(MAKERS, x, 21, 34)
    l.ink(l.shape([(0, 40), (w, 36), (w, 59), (0, 63)]), '#ffffff')
    l.ink(l.shape([(0, 41.2), (w, 37.2), (w, 37.9), (0, 41.9)]), '#d5262b')
    l.ink(l.shape([(0, 61.1), (w, 57.1), (w, 57.8), (0, 61.8)]), '#d5262b')
    l.ink(l.words('DRY GIN', font('DIN Condensed Bold', 17), x, 50.2, turn=3.9, squeeze=0.95), '#143f7c')
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 4.6), x, 65.2, track=0.6), '#ffffff')
    l.ink(l.words('200 ml     40% vol', font('DIN Condensed Bold', 4.0), x, 70.2, track=0.3), '#ffffff')
    l.cut(l.rect(0, 0, w, h, 1.0))
    return l.done(0.004)


def leaf(l, x, y, a, n, wide, colour):
    """a leaf from its foot at (x, y), `a` its way (rad, up is 0), `n` long"""
    c, q = (math.sin(a), -math.cos(a)), (math.cos(a), math.sin(a))
    pts = [(x + c[0] * n * t + q[0] * wide * math.sin(math.pi * t ** 0.8) * s, y + c[1] * n * t + q[1] * wide * math.sin(math.pi * t ** 0.8) * s) for s, ts in ((1, np.linspace(0, 1, 24)), (-1, np.linspace(1, 0, 24))) for t in ts]
    l.ink(l.shape(pts), colour)


@label
def hb_lime():
    """lime cordial: a cut lime over a green field"""
    w, h = size('hb-lime')
    l = Label(w, h, [(0, '#fbfdee'), (1, '#e6f2b8')], 0.5)
    x = w / 2
    l.ink(l.shape([(0, 60), (x, 54), (w, 60), (w, h), (0, h)]), [(0, '#2b8a3a'), (1, '#0f5a26')])
    l.ink(l.shape([(0, 58.6), (x, 52.6), (w, 58.6), (w, 60), (x, 54), (0, 60)]), GOLD, 1, 0.8)
    for a, n in ((-1.15, 25), (1.15, 25), (-0.75, 22), (0.75, 22)):
        leaf(l, x, 32, a, n, 5.4, [(0, '#3f9a3c'), (1, '#1d6a2c')])
    l.ink(l.oval(x, 31, 17), [(0, '#8fc63a'), (1, '#4f9a26')], 0, 0.5)
    l.ink(l.oval(x, 31, 15.2), '#f7fbdc')
    for k in range(10):
        a0, a1 = k * math.pi / 5 + 0.07, (k + 1) * math.pi / 5 - 0.07
        l.ink(l.shape([(x + 1.6 * math.cos((a0 + a1) / 2), 31 + 1.6 * math.sin((a0 + a1) / 2)), *((x + 14 * math.cos(a), 31 + 14 * math.sin(a)) for a in np.linspace(a0, a1, 14))]), [(0, '#cfe45a'), (1, '#9cc42f')], 0, 0.4)
    l.ink(l.words('LIME', font('Futura', 21, 4), x, 69.5, track=1.2), '#ffffff', 0, 0.8)
    l.ink(l.words('CORDIAL', font('DIN Condensed Bold', 8.4), x, 82.4, track=1.6), '#f4e25a')
    l.ink(l.words('HAPPYBROTHER', font('DIN Condensed Bold', 5.2), x, 8.4, track=0.8), '#15110d')
    l.ink(l.words('MIX ONE PART WITH FOUR OF WATER', font('DIN Condensed Bold', 3.0), x, 89.6, track=0.4), '#e6f2b8')
    l.ink(l.words('700 ml   no alcohol', font('DIN Condensed Bold', 3.6), x, 95.2, track=0.3), '#ffffff')
    l.cut(l.rect(0, 0, w, h, 1.4))
    return l.done()


@label
def hb_cocoa():
    """KOOKOO: cocoa liqueur; copper on nearly black, a pod cut open"""
    w, h = size('hb-cocoa')
    l = Label(w, h, '#1a100b', 0.5)
    x = w / 2
    l.lattice(l.rect(0, 0, w, h), '#3a2418', 7.4, 0.3, 0.3, 0.4, 0.8)
    l.ink(l.rect(x - 30, 4, x + 30, h - 4, 2), '#1a100b')
    l.ink(l.edge(l.rect(x - 30, 4, x + 30, h - 4, 2), 0.5), COPPER, 1, 1)
    l.ink(l.edge(l.rect(x - 28.4, 5.6, x + 28.4, h - 5.6, 1.2), 0.22), COPPER, 1, 0.8)
    pod = lambda s, d=0.0: [(x + 17.5 * math.cos(a) * s, 18.5 + (7.8 * s) * math.sin(a) * (1 - 0.16 * math.cos(a)) + d) for a in np.linspace(0, 2 * math.pi, 70)]
    l.ink(l.shape(pod(1.0)), COPPER, 1, 1)
    l.ink(l.shape(pod(0.86)), '#2a170d')
    for k in range(7):
        l.ink(l.oval(x - 11.4 + 3.8 * k, 18.5 + (1.6 if k % 2 else -1.6) * (1 - abs(k - 3) / 5), 2.35, 3.1), COPPER, 1, 0.9)
    l.ink(l.words('KOOKOO', font('Didot', 12.4, 2), x, 36.8, track=0.5, squeeze=0.80), COPPER, 1, 1)
    l.ink(l.words('GHANA COCOA LIQUEUR', font('DIN Condensed Bold', 4.6), x, 46.2, track=0.7), '#f0d3b6')
    l.ink(l.words('HAPPYBROTHER   500 ml   20% vol', font('DIN Condensed Bold', 3.1), x, 53.2, track=0.35), '#c99f7c')
    l.cut(l.rect(0, 0, w, h, 1.0))
    return l.done()


@label
def brukina():
    """millet and milk from a dairy in Ashaiman: cream film, a head of millet"""
    w, h = size('brukina')
    l = Label(w / 2, h, [(0, '#fdf6e3'), (1, '#f3dfb4')], 0.22)
    x = l.w / 2
    l.ink(l.rect(0, 0, l.w, 9), '#7a3e12')
    l.ink(l.rect(0, h - 9, l.w, h), '#1f6b3a')
    l.ink(l.words('FRESH FROM THE DAIRY', font('DIN Condensed Bold', 4.6), x, 4.8, track=0.6), '#fdf0cf')
    for px, s in ((13, 1), (l.w - 13, -1)):
        l.ink(l.shape([(px - 0.5, 50), (px + 0.5, 50), (px + 0.3 + s, 15), (px - 0.3 + s, 15)]), '#8a6a24')
        for k in range(38):
            t = k / 37
            r = 3.6 * math.sin(math.pi * (0.12 + 0.86 * t)) ** 0.7
            for q in (-1, -0.45, 0.1, 0.6, 1):
                l.ink(l.oval(px + s * t + q * r, 36 - 22 * t + 0.5 * q, 0.62), '#c98a2a' if (k + int(q * 5)) % 3 else '#e7b64e')
        leaf(l, px, 48, -0.7 * s, 17, 1.7, '#3d8a3e')
    l.ink(l.words("Hajia's", font('SnellRoundhand', 11, 2), x - 6, 18.5), '#1f6b3a', 0, 0.4)
    l.ink(l.words('BRUKINA', font('Futura', 14.5, 4), x, 31.5, squeeze=0.86), '#7a3e12', 0, 0.4)
    l.ink(l.words('MILLET & MILK', font('DIN Condensed Bold', 5.8), x, 43, track=0.8), '#1f6b3a')
    l.ink(l.words('Shake well    330 ml    Keep cold', font('DIN Condensed Bold', 4.2), x, h - 4.4, track=0.4), '#ffffff')
    return l.done(0.0)


@label
def yoghurt():
    """NKWA: a strawberry drinking yoghurt"""
    w, h = size('yoghurt')
    l = Label(w / 2, h, [(0, '#ffffff'), (0.45, '#fff2f5'), (1, '#ffc6d6')], 0.2)
    x = l.w / 2
    l.ink(l.shape([(0, 40)] + [(l.w * t, 40 + 5 * math.sin(t * 6.3 + 0.6)) for t in np.linspace(0, 1, 60)] + [(l.w, h), (0, h)]), [(0, '#e8336f'), (1, '#b3124b')])
    l.ink(l.shape([(l.w * t, 39 + 5 * math.sin(t * 6.3 + 0.6)) for t in np.linspace(0, 1, 60)] + [(l.w * t, 41 + 5 * math.sin(t * 6.3 + 0.6)) for t in np.linspace(1, 0, 60)]), '#ffffff')
    for px, py, r, tilt in ((l.w - 16, 30, 8.6, 0.25), (l.w - 5, 38, 6.4, -0.3), (12, 47, 6.0, -0.2)):
        c, q = math.cos(tilt), math.sin(tilt)
        turn_ = lambda u, v: (px + c * u - q * v, py + q * u + c * v)
        l.ink(l.shape([turn_(r * 0.92 * math.sin(a) * (1 - 0.18 * math.cos(a)), -r * 0.95 * math.cos(a) + (r * 0.25 if math.cos(a) < 0 else 0)) for a in np.linspace(0, 2 * math.pi, 40)]), [(0, '#ff4d5e'), (1, '#b50f2a')])
        for k in range(16):
            a, d = k * 2.4, r * 0.74 * math.sqrt((k + 0.5) / 16)
            l.ink(l.oval(*turn_(d * math.sin(a), 0.5 + d * math.cos(a)), 0.34, 0.55), '#ffe59a')
        for a in (-1.1, -0.55, 0, 0.55, 1.1):
            l.ink(l.shape([turn_(0, -r * 0.62), turn_(0.52 * r * math.sin(a) - 0.09 * r, -r * 0.95 - 0.34 * r * math.cos(a)), turn_(0.52 * r * math.sin(a) + 0.09 * r, -r * 0.80 - 0.26 * r * math.cos(a))]), '#3f9a3c')
    l.ink(l.words('Nkwa', font('Brush Script', 22), x - 13, 17.5, turn=4), '#1c4fa0', 0, 0.4)
    l.ink(l.words('YOGHURT DRINK', font('Futura', 5.4, 4), x - 12, 30.6, track=0.3, squeeze=0.9), '#1c4fa0')
    l.ink(l.words('Strawberry', font('Brush Script', 9), x + 6, 50.4, turn=3), '#ffffff')
    l.ink(l.words('330 ml   Serve chilled', font('DIN Condensed Bold', 3.6), x + 4, 57.4, track=0.3), '#ffffff')
    return l.done(0.0)


# ---------------------------------------------------------------- what stands by the food (the shops' own names: tools/trade/shops/stock.py)
def tomato(l, x, y, r):
    l.ink(l.oval(x, y, r, r * 0.90), [(0, '#ff5a3a'), (0.4, '#d8231c'), (1, '#8f0d0f')], 0, 0.4)
    l.ink(l.oval(x - r * 0.36, y - r * 0.36, r * 0.22, r * 0.13), '#ffd9cc', alpha=0.8)
    for k in range(5):
        leaf(l, x, y - r * 0.72, -1.9 + 0.95 * k, r * 0.62, r * 0.13, '#2f7d3a')


@label
def ketchup():
    """ADOMILA tomato ketchup: white and green on red film"""
    w, h = size('ketchup')
    l = Label(w, h, [(0, '#d92a1f'), (1, '#a5110f')], 0.24)
    x = w / 2
    l.ink(l.shape([(0, 27)] + [(w * t, 27 - 9 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 50)] + [(w, 27)] + [(w * t, 46 + 6 * math.sin(math.pi * t)) for t in np.linspace(1, 0, 50)]), '#ffffff', 0, 0.3)
    l.ink(l.words('Adomila', font('Brush Script', 20), x, 32.5, turn=3), '#1d7a3c', 0, 0.5)
    l.ink(l.words('TOMATO', font('Futura', 9.6, 4), x, 8.8, track=0.8), '#ffffff', 0, 0.4)
    l.ink(l.words('KETCHUP', font('Futura', 9.6, 4), x, 56.2, track=0.5), '#ffe9a8', 0, 0.4)
    for px, r in ((x - 13, 5.6), (x + 12.6, 6.0), (x, 6.6)):
        tomato(l, px, 71.6, r)
    l.ink(l.words('340 g', font('DIN Condensed Bold', 4.4), w - 9, h - 3.6), '#ffffff')
    l.cut(l.rect(0, 0, w, h, 2.0))
    return l.done(0.004)


@label
def ketchup_back():
    return back('ketchup', 'TOMATO KETCHUP', ['Tomato paste, water, sugar, vinegar, salt,', 'starch, spices. Shake before use.', 'Keep cold once opened.'], '#b81a16', '#ffffff', '340 g', rows=['Packed by Adomila Foods, Spintex Road, Chale City.', 'Best before: see the cap.'])


@label
def mayo():
    """ESIWAA mayonnaise: blue on cream paper, an egg"""
    w, h = size('mayo')
    l = Label(w, h, [(0, '#fffdf2'), (1, '#f6ecc4')], 0.45)
    x = w / 2
    l.ink(l.rect(0, 0, w, 7), '#1f4fa3')
    l.ink(l.rect(0, h - 9, w, h), '#1f4fa3')
    l.ink(l.rect(0, 7, w, 7.8), GOLD, 1, 0.5)
    l.ink(l.rect(0, h - 9.8, w, h - 9), GOLD, 1, 0.5)
    l.ink(l.oval(x, 31, 40, 19), '#1f4fa3', 0, 0.4)
    l.ink(l.edge(l.oval(x, 31, 38.4, 17.6), 0.5), '#f2c749')
    l.ink(l.words('Esiwaa', font('Brush Script', 23), x, 29.6, turn=3), '#ffffff', 0, 0.6)
    l.ink(l.words('MAYONNAISE', font('Futura', 7.6, 4), x, 54.4, track=1.0), '#1f4fa3', 0, 0.4)
    for s in (-1, 1):
        l.ink(l.oval(x + s * 47, 36, 5.4, 7.2), [(0, '#fff8ea'), (1, '#e3b98a')], 0, 0.3)
        leaf(l, x + s * 43, 46, -s * 1.0, 11, 1.8, '#4f9a3c')
    l.ink(l.words('REAL EGG    500 ml', font('DIN Condensed Bold', 4.6), x, h - 4.4, track=0.6), '#ffffff')
    l.cut(l.rect(0, 0, w, h, 0.8))
    return l.done()


@label
def mayo_back():
    return back('mayo', 'MAYONNAISE', ['Vegetable oil, egg, water, vinegar,', 'sugar, salt, mustard.'], '#fbf4da', '#1f4fa3', '500 ml', rows=['Esiwaa Kitchens, Kaneshie, Chale City.', 'Keep cold once opened.'])


@label
def shito():
    """a strip of paper taped on, a marker's hand"""
    w, h = size('shito')
    l = Label(w, h, '#fbfaf2', 0.6)
    x = w / 2
    for k in range(5):
        l.ink(l.rect(0, 5.6 + 6.2 * k, w, 5.85 + 6.2 * k), '#a9c3dd', alpha=0.7)
    l.ink(l.words('SHITO', font('Bradley Hand Bold', 15), x - 2, 12.2, turn=3, stroke=0.35), '#1a1f52')
    l.ink(l.words('hot!!  Maame Efe', font('Bradley Hand Bold', 6.2), x + 1, 25.4, turn=-2, stroke=0.12), '#a3141a')
    l.cut(l.shape([(0.4, 0), (w - 0.2, 0.8), (w - 0.8, h), (0, h - 0.6)]))
    return l.done()


@label
def hot_sauce():
    """KUKRANA: a red chilli on yellow"""
    w, h = size('hot-sauce')
    l = Label(w, h, [(0, '#ffd23a'), (1, '#f39a12')], 0.5)
    x = w / 2
    l.ink(l.edge(l.rect(1.6, 1.6, w - 1.6, h - 1.6, 1.6), 0.7), '#b3161d')
    l.ink(l.words('KUKRANA', font('DIN Condensed Bold', 13.5), x, 11.5, track=0.6), '#1b1a1c', 0, 0.5)
    spine = [(x - 19 + 38 * t, 31 + 9 * math.sin(2.6 * t - 0.5)) for t in np.linspace(0, 1, 40)]
    wide = [5.4 * (1 - t) ** 0.65 * min(1, t * 9 + 0.35) for t in np.linspace(0, 1, 40)]
    l.ink(l.shape([(a, b - q) for (a, b), q in zip(spine, wide)] + [(a, b + q) for (a, b), q in list(zip(spine, wide))[::-1]]), [(0, '#f04a2c'), (0.5, '#c5161a'), (1, '#7d0a10')], 0, 0.6)
    l.ink(l.shape([(x - 26, 24), (x - 24.4, 22.6), (x - 17.4, 27), (x - 17, 32), (x - 20.4, 31.6)]), '#2f7d3a', 0, 0.4)
    l.ink(l.words('HOT PEPPER', font('Futura', 7.4, 4), x, 51.5, track=0.4), '#b3161d', 0, 0.4)
    l.ink(l.words('SAUCE', font('Futura', 7.4, 4), x, 59, track=1.2), '#b3161d', 0, 0.4)
    l.ink(l.words('150 ml   Shake well', font('DIN Condensed Bold', 3.4), x, 65.4, track=0.3), '#1b1a1c')
    l.cut(l.rect(0, 0, w, h, 1.4))
    return l.done()


@label
def veg_oil():
    """VOLORA cooking oil: green and white film on gold, a drop"""
    w, h = size('veg-oil')
    l = Label(w / 2, h, [(0, '#1d7a3c'), (1, '#0f5227')], 0.22)
    x = l.w / 2
    l.ink(l.shape([(l.w * t, 21 + 5 * math.cos(t * 2 * math.pi)) for t in np.linspace(0, 1, 60)] + [(l.w * t, 58 + 5 * math.cos(t * 2 * math.pi)) for t in np.linspace(1, 0, 60)]), '#fffbe6', 0, 0.2)
    l.ink(l.shape([(l.w * t, 19 + 5 * math.cos(t * 2 * math.pi)) for t in np.linspace(0, 1, 60)] + [(l.w * t, 21 + 5 * math.cos(t * 2 * math.pi)) for t in np.linspace(1, 0, 60)]), [(0, '#ffe07a'), (1, '#e0a51c')], 0, 0.3)
    l.ink(l.shape([(l.w * t, 58 + 5 * math.cos(t * 2 * math.pi)) for t in np.linspace(0, 1, 60)] + [(l.w * t, 60 + 5 * math.cos(t * 2 * math.pi)) for t in np.linspace(1, 0, 60)]), [(0, '#ffe07a'), (1, '#e0a51c')], 0, 0.3)
    drop = lambda s: [(x - 42 + s * 9.5 * math.sin(a) * (1 - math.cos(a)) * 0.62, 38 - s * 11 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 60)]
    l.ink(l.shape(drop(1.0)), [(0, '#ffe98a'), (1, '#e39a10')], 0, 0.5)
    l.ink(l.oval(x - 45.2, 42, 1.6, 3.2), '#fffbe0')
    l.ink(l.words('Volora', font('Brush Script', 27), x + 8, 34, turn=3), '#0f5a2c', 0, 0.5)
    l.ink(l.words('VEGETABLE OIL', font('Futura', 7.8, 4), x + 9, 50.4, track=0.5), '#b3161d', 0, 0.3)
    l.ink(l.words('PURE  &  LIGHT', font('DIN Condensed Bold', 6.0), x, 7.0, track=1.0), '#fff3c4')
    l.ink(l.words('1 litre    for frying, stews and salads', font('DIN Condensed Bold', 4.8), x, h - 6.4, track=0.4), '#ffffff')
    return l.done(0.0)


def tin(name, base):
    """a can's print: ink on bright metal, half of it round and laid on twice; `foil` is how much of the metal shows through"""
    w, h = size(name)
    l = Label(w / 2, h, base, 0.24)
    l.foil[:] = 0.52
    return l


def on_metal(l, m, c, foil=0.70):
    l.ink(m, c, foil, 0, 0.24)


@label
def kola_can():
    l = tin('kola-can', [(0, '#d3141c'), (0.6, '#c00f18'), (1, '#8f0a12')])
    w, h = l.w, l.h
    x = w / 2
    # (one sweep under the name, clear of its letters, pointed at both ends)
    for a, b in ((70.5, 6.4), (78.5, 1.7)):
        under = lambda t: a - 17 * t + 3.2 * math.sin(t * math.pi * 2)
        l.ink(l.shape([(w * t, under(t)) for t in np.linspace(0.02, 0.98, 80)] + [(w * t, under(t) + b * math.sin((t - 0.02) / 0.96 * math.pi) ** 0.8) for t in np.linspace(0.98, 0.02, 80)]), '#ffffff', 0.2, 0, 0.24)
    l.ink(l.words('Chale', font('Brush Script', 19), x - 22, 22, turn=9), '#ffffff', 0.1, 0, 0.24)
    l.ink(l.words('Kola', font('Brush Script', 45), x + 8, 38, turn=9), '#ffffff', 0.1, 0, 0.24)
    l.ink(l.words('THE ORIGINAL TASTE', font('DIN Condensed Bold', 4.6), x - 12, 87.6, track=0.7), '#ffffff', 0.1)
    l.ink(l.words('330 ml', font('DIN Condensed Bold', 5.6), x + 30, 87.4), '#ffffff', 0.1)
    for y in (2.0, h - 2.6):
        on_metal(l, l.rect(0, y, w, y + 0.6), '#f0f0f0', 1)
    return l.done(0.0)


@label
def malt_can():
    l = tin('malt-can', [(0, '#5a1e0a'), (0.5, '#7a2c10'), (1, '#3a1206')])
    w, h = l.w, l.h
    x = w / 2
    for y, t in ((0, 7), (h - 7, 7)):
        on_metal(l, l.rect(0, y, w, y + t), GOLD, 0.72)
    for k in range(44):
        a = k * math.pi / 22
        on_metal(l, l.shape([(x + 27 * math.cos(a - 0.03), 43 + 27 * math.sin(a - 0.03)), (x + 36 * math.cos(a), 43 + 36 * math.sin(a)), (x + 27 * math.cos(a + 0.03), 43 + 27 * math.sin(a + 0.03))]), GOLD, 0.72)
    on_metal(l, l.oval(x, 43, 27), GOLD, 0.72)
    l.ink(l.oval(x, 43, 25.4), [(0, '#a51f17'), (1, '#6f100c')], 0.45, 0, 0.24)
    l.ink(l.words('Asase', font('Cochin', 19, 1), x, 38), '#fbeecb', 0.15, 0, 0.24)
    l.ink(l.words('MALT', font('DIN Condensed Bold', 12.5), x, 52, track=2.0), '#f3cf62', 0.7, 0, 0.24)
    l.ink(l.words('BARLEY, MAIZE & VITAMINS', font('DIN Condensed Bold', 4.4), x, 81, track=0.6), '#fbeecb', 0.1)
    l.ink(l.words('330 ml   no alcohol', font('DIN Condensed Bold', 3.8), x, 86.4, track=0.4), '#fbeecb', 0.1)
    return l.done(0.0)


@label
def lager_can():
    """the tall one: the lager's sun on bright gold"""
    l = tin('lager-can', [(0, '#f1d27a'), (0.5, '#e2b341'), (1, '#c08a22')])
    w, h = l.w, l.h
    x = w / 2
    l.ink(l.rect(0, 0, w, 14), '#7c1016', 0.6, 0, 0.24)
    l.ink(l.rect(0, h - 16, w, h), '#7c1016', 0.6, 0, 0.24)
    m = l.oval(x, 66, 41, 43)
    l.ink(m, '#fbf6ea', 0.1, 0, 0.26)
    l.ink(l.edge(m, 1.5), '#7c1016', 0.6)
    ray = np.zeros_like(l.a)
    for k in range(25):
        a = -math.pi + k * math.pi / 24
        ray = np.maximum(ray, l.shape([(x + 14 * math.cos(a - 0.012), 66 + 14 * math.sin(a - 0.012)), (x + 35 * math.cos(a - 0.035), 66 + 35 * math.sin(a - 0.035)), (x + 35 * math.cos(a + 0.035), 66 + 35 * math.sin(a + 0.035)), (x + 14 * math.cos(a + 0.012), 66 + 14 * math.sin(a + 0.012))]))
    on_metal(l, ray * m * l.rect(0, 0, w, 65), GOLD, 0.72)
    on_metal(l, l.oval(x, 66, 12.5) * l.rect(0, 0, w, 65), [(0, '#f7a63a'), (1, '#e5681f')], 0.5)
    l.ink(l.rect(0, 64, w, 92), '#7c1016', 0.6, 0, 0.24)
    on_metal(l, l.rect(0, 65.2, w, 66), GOLD, 0.8)
    on_metal(l, l.rect(0, 90, w, 90.8), GOLD, 0.8)
    l.ink(l.words('CHALE', font('DIN Condensed Bold', 31), x, 79.2, track=1.2), '#ffffff', 0.05, 0, 0.24)
    l.ink(l.words('PREMIUM LAGER', font('DIN Condensed Bold', 6.2), x, 97.2, track=0.5), '#7c1016', 0.3)
    l.ink(l.words('BREWED IN CHALE CITY', font('DIN Condensed Bold', 5.0), x, 7.2, track=1.0), '#f6d978', 0.7)
    l.ink(l.words('500 ml     5% vol', font('DIN Condensed Bold', 6.2), x, h - 8.4, track=0.6), '#f6d978', 0.7)
    l.ink(l.words('Sun, sea and a cold one', font('SnellRoundhand', 7.6, 2), x, 119), '#5a0c10', 0.2)
    return l.done(0.0)


@label
def energy_can():
    """TROTRO: an energy drink for the last bus home"""
    l = tin('energy-can', [(0, '#121417'), (0.6, '#191c20'), (1, '#08090a')])
    w, h = l.w, l.h
    x = w / 2
    l.foil[:] = 0.55
    # (three steps a turn: each line runs on into the next one round the can)
    for k in range(-1, 13):
        y = 8 + k * 10
        l.ink(l.shape([(0, y + 16), (w, y - 14), (w, y - 14 + max(0.4 + 0.18 * (k - 3), 0.3)), (0, y + 16 + max(0.4 + 0.18 * k, 0.3))]), '#2f3a2c', 0.8, 0, 0.24)
    bolt = [(x + 10, 6), (x - 20, 54), (x - 3, 54), (x - 13, 100), (x + 22, 42), (x + 5, 42), (x + 20, 6)]
    on_metal(l, l.shape(bolt), [(0, '#e8ff3c'), (1, '#5bd01c')], 0.75)
    l.ink(l.edge(l.shape([(px + (px - x) * 0.05, py + (py - 53) * 0.02) for px, py in bolt]), 0.6), '#ffffff', 0.4)
    # (a plate, its ends cut along the bolt and clear of the next one's)
    band = l.shape([(8.5, 57.2), (w - 1.5, 50.4), (w - 8.5, 72.8), (1.5, 79.6)])
    l.ink(band, '#e01f2a', 0.6, 0, 0.24)
    l.ink(l.words('TROTRO', font('Impact', 19), x, 65.4, turn=5.5, track=0.3), '#ffffff', 0.05, 0, 0.24)
    l.ink(l.words('ENERGY DRINK', font('DIN Condensed Bold', 7.2), x, 90, track=0.8), '#ffffff', 0.05)
    l.ink(l.words('LAST BUS HOME', font('DIN Condensed Bold', 4.4), x, 98, track=1.0), '#c8f03a', 0.4)
    l.ink(l.words('250 ml', font('DIN Condensed Bold', 5.2), x, 107.6, track=0.4), '#ffffff', 0.05)
    return l.done(0.0)


# ---------------------------------------------------------------- pressed into the glass: relief, no ink
WORDS = {'hb-bitters': 'HAPPYBROTHER', 'hb-gin': 'HAPPYBROTHER', 'hb-whisky': 'OLD BROTHER', 'chale-lager': 'CHALE BREWERIES  *  RETURN  *', 'osu-stout': 'OSU  *  RETURN  *', 'labadi-gold': 'LABADI  *  RETURN  *',
         'citro-glass': 'RETURN THIS BOTTLE  *', 'lemon-glass': 'RETURN THIS BOTTLE  *', 'malt-glass': 'ASASE  *  RETURN  *'}


def press(name):
    w, h = size(name, 'press')
    l = Label(w, h, '#808080', 0.05)
    l.a[:] = 0
    m = np.zeros((l.H, l.W), np.float32)
    add = lambda q: np.maximum(m, q, out=m)
    if name in ('hb-silver', 'hb-schnapps'):
        r = min(w, h) / 2 - 1.2
        add(l.edge(l.oval(w / 2, h / 2, r), 0.9))
        add(l.words('HB', font('DIN Condensed Bold', r * 1.25), w / 2, h / 2 + r * 0.06))
        if name == 'hb-schnapps':
            for s in (-1, 1):
                add(l.words('*', font('Arial Bold', 9), w / 2 + s * (r + 6), h / 2 + 1.8))
    else:
        t, f = WORDS[name], font('DIN Condensed Bold', h * 0.98)
        have = f.getlength(t) / K
        track = max(0.0, min(3.0, (w * (0.96 if D[name].get('press_times', 1) == 1 else 1.0) - have) / len(t)))
        add(l.words(t, f, w / 2 + track / 2, h / 2 + h * 0.05, track=track, squeeze=min(1.0, w * 0.96 / have)))
    q = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.22 * K))
    l.up = np.asarray(q, np.float32) / 255 * 2.6
    return l


# ---------------------------------------------------------------- the closures' tops
TOPS = {'hb-bitters': ('#e3a90f', '#15110d', 'HB'), 'hb-silver': ('#c9ced2', '#15161a', 'HB'), 'hb-gin': ('#0f4b32', '#e9c45a', 'HB'), 'hb-whisky': ('#151413', '#caa042', 'OB'), 'hb-tonic': ('#7d0d16', '#d6a93c', 'HB'),
        'hb-schnapps': ('#b01c1c', '#e8c35a', 'HB'), 'hb-cream': ('#6d1230', '#e7c0a0', 'SS'), 'hb-ginger': ('#191512', '#d9a437', 'SB'), 'hb-flask': ('#e3a90f', '#15110d', 'HB'),
        'chale-lager': ('#c8951c', '#8e1119', 'CHALE'), 'osu-stout': ('#111113', '#e0b84a', 'OSU'), 'labadi-gold': ('#0d5a2f', '#f0d070', '*'), 'harmattan-cider': ('#d0532a', '#ffe6b0', 'H'),
        'kola-glass': ('#c1121c', '#ffffff', 'Kola'), 'citro-glass': ('#e8780f', '#1c2f8e', 'Citro'), 'lemon-glass': ('#e7d21a', '#14642c', 'Citro'), 'malt-glass': ('#6d3417', '#f1cf87', 'Asase'),
        'hb-gin-pet': ('#1c58a8', '#ffffff', 'HB'), 'hb-lime': ('#1f7a35', '#f4e25a', 'HB'), 'can': ('#d6d8da', '#9a9da0', 'can')}


def top(name):
    ground, ink, word = TOPS[name]
    if name == 'can':
        return lid()
    r = D[name]['cap'][2]
    l = Label(2 * r, 2 * r, ground, 0.35)
    if word == '*':
        star(l, r, r, r * 0.72, ink)
    else:
        l.ink(l.edge(l.oval(r, r, r * 0.80), 0.5), ink)
        script = word in ('Kola', 'Citro', 'Asase')
        f = font('Brush Script' if script else 'DIN Condensed Bold', 30 / max(2.2, len(word)) * (0.95 if script else 1.0))
        l.ink(l.words(word, f, r, r + (0 if script else 0.8)), ink, 0, 0.5)
    return l.done(0.0)


def lid():
    """a can's end: the score round its mouth, the tab and its rivet, all in the metal"""
    r = D['kola-can']['cap'][2]
    l = Label(2 * r, 2 * r, '#d4d6d8', 0.30)
    l.foil[:] = 1
    y0 = r
    # (the mouth's score: an egg towards the drinker; the ring pressed round the panel)
    mouth = l.shape([(r + 8.6 * math.sin(a), y0 + 11.2 + 8.0 * math.cos(a) * (1 + 0.10 * math.cos(a))) for a in np.linspace(0, 2 * math.pi, 60)])
    l.ink(l.edge(mouth, 0.5), '#8d9092', 1, -1.2)
    l.ink(l.edge(l.oval(r, r, r * 0.93), 0.9), '#dcdee0', 1, 1.2)
    # the tab: a ring to pull by, its nose over the mouth
    tab = l.shape([(r + 7.6 * math.sin(a) * (1 - 0.12 * math.cos(a)), y0 - 4.6 - 11.0 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 60)])
    hole = l.shape([(r + 5.0 * math.sin(a), y0 - 9.6 - 4.4 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 60)])
    shade = np.asarray(Image.fromarray((tab * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8 * K)), np.float32) / 255
    l.ink(np.clip(shade - tab, 0, 1), '#5c5e60', 1, 0, alpha=0.8)
    l.ink(tab, '#e2e4e6', 1, 2.0)
    l.ink(l.edge(tab, 1.3), '#f2f3f4', 1, 2.8)
    l.ink(hole * tab, '#a4a7aa', 1, 0.2)
    l.ink(l.oval(r, y0 + 0.4, 2.6), '#c9cccf', 1, 3.0)
    l.ink(l.edge(l.oval(r, y0 + 0.4, 2.6), 0.4), '#8d9092', 1, 2.0)
    l.ink(l.words('PULL', font('DIN Condensed Bold', 2.2), r, y0 - 3.4), '#b4b7ba', 1, 1.4)
    q = Image.fromarray(np.clip(l.up * 40 + 60, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.25 * K))
    l.up = (np.asarray(q, np.float32) - 60) / 40
    return l


# ---------------------------------------------------------------- laid on the sheets
def small(l, fine):
    """a label at the sheets' size: ink, and its relief, foil and roughness"""
    w, h = max(8, round(l.w * fine)), max(8, round(l.h * fine))
    R = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.LANCZOS))
    al = np.clip(R(l.a), 0, 1)
    c = np.stack([R(l.c[..., k] * (0.02 + l.a)) / np.maximum(R(0.02 + l.a), 1e-3) for k in range(3)], -1)
    up = R(l.up)
    gy, gx = np.gradient(up)
    k = 0.75
    n = np.stack([-gx * k, gy * k], -1)
    n /= np.maximum(1, np.linalg.norm(n, axis=-1, keepdims=True) / 0.8)
    p = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.clip(R(l.foil), 0, 1), np.clip(R(l.r), 0, 1)])
    return np.dstack([np.clip(c, 0, 255), al * 255]).astype(np.uint8), (np.clip(p, 0, 1) * 255).round().astype(np.uint8)


def make(n):
    global rng
    rng = np.random.default_rng(sum(ord(c) * 31 ** (i % 7) for i, c in enumerate(n)) + 22)
    l = top(n[:-4]) if n.endswith('-top') else press(n[:-6]) if n.endswith('-press') else L[n]()
    fine = next((v for k, v in FINE.items() if k and n.endswith(k)), FINE[''])
    return n, l.w, l.h, small(l, fine), small(l, 5.0)[0] if '--sheet' in sys.argv else None


if __name__ == '__main__':
    from multiprocessing import get_context
    with get_context('fork').Pool(6) as pool:
        made = pool.map(make, [*L, *(f'{n}-top' for n in TOPS), *(f'{n}-press' for n in D if D[n].get('press') and not D[n].get('same'))], chunksize=2)
    if '--sheet' in sys.argv:
        out = sys.argv[sys.argv.index('--sheet') + 1]
        W, x, y, row = 2400, 10, 10, 0
        s = Image.new('RGB', (W, 4200), (120, 124, 128))
        for *_, c in made:
            im = Image.fromarray(c)
            if x + im.width + 10 > W:
                x, y, row = 10, y + row + 10, 0
            s.paste(im, (x, y), im)
            x, row = x + im.width + 10, max(row, im.height)
        s.crop((0, 0, W, y + row + 10)).save(out, quality=92)
        print('sheet', out)
    # shelves of like height, highest first; each with an edge of its own ink round it
    E = 6
    items = sorted(((n, *cp, (w, h)) for n, w, h, cp, _ in made), key=lambda t: -t[1].shape[0])
    where, k, x, y, row = {}, 0, 0, 0, 0
    A, P = [np.zeros((SHEET, SHEET, 4), np.uint8)], [np.zeros((SHEET, SHEET, 4), np.uint8) + np.array([128, 128, 0, 128], np.uint8)]
    for n, c, p, l in items:
        h, w = c.shape[:2]
        if x + w + 2 * E > SHEET:
            x, y, row = 0, y + row, 0
        if y + h + 2 * E > SHEET:
            k, x, y, row = k + 1, 0, 0, 0
            A.append(np.zeros((SHEET, SHEET, 4), np.uint8))
            P.append(np.zeros((SHEET, SHEET, 4), np.uint8) + np.array([128, 128, 0, 128], np.uint8))
        A[k][y:y + h + 2 * E, x:x + w + 2 * E] = np.pad(c, ((E, E), (E, E), (0, 0)), 'edge')
        P[k][y:y + h + 2 * E, x:x + w + 2 * E] = np.pad(p, ((E, E), (E, E), (0, 0)), 'edge')
        where[n] = dict(layer=k, uv=[(x + E) / SHEET, (y + E) / SHEET, w / SHEET, h / SHEET], mm=list(l), mean=[int(round(255 * v ** (1 / 2.2))) for v in np.average((c[..., :3].reshape(-1, 3) / 255) ** 2.2, axis=0, weights=c[..., 3].reshape(-1) / 255 + 1e-6)],
                        cover=round(float(c[..., 3].mean()) / 255, 3))    # (from far off: the mean of its light, and how much of its box it fills)
        x, row = x + w + 2 * E, max(row, h + 2 * E)
    OUT.mkdir(parents=True, exist_ok=True)
    for q in range(len(A)):
        Image.fromarray(A[q]).save(OUT / f'layer{q}_albedo.png')
        Image.fromarray(P[q]).save(OUT / f'layer{q}_print.png')
    (OUT / 'labels.json').write_text(json.dumps(where, indent=1))
    print(f'{len(where)} labels on {len(A)} sheets, the last filled to {y + row} of {SHEET}')
