"""The close level's prints (20 Dec 2026, Kobina: "all bottles look alike and lack character"): a label of its own for every
drink and the two waters Kobina named
(20 Dec: "make only of the water brands: fire spring, royal belvik (bottled + sachet). only bottled water brand"), drawn at
four times their size. The soft drinks' names are invented for Chale City. Sizes in mm.

  uv run --no-project --with numpy --with pillow python tools/trade/hawkers/prints.py [sheet.png]
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

D = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/hawkers/src'
F = '/System/Library/Fonts/Supplemental/'
K = 10                                                  # pixels a mm as drawn
rng = np.random.default_rng(12)


def font(n, mm, index=0):
    for e in ('.ttf', '.ttc'):
        if Path(F + n + e).exists():
            return ImageFont.truetype(F + n + e, round(mm * K), index=index)
    raise FileNotFoundError(n)


def rgba(h, a=255):
    return (*(int(h[i:i + 2], 16) for i in (1, 3, 5)), a)


def blank(w, h, c=(0, 0, 0, 0)):
    return Image.new('RGBA', (round(w * K), round(h * K)), c)


def shade(w, h, stops, way='y'):
    """a ground running through colours, down it or across"""
    n = round((h if way == 'y' else w) * K)
    t = np.linspace(0, 1, n)
    c = np.stack([np.interp(t, [s for s, _ in stops], [rgba(q)[k] for _, q in stops]) for k in range(3)], -1)
    a = np.repeat(c[:, None], round(w * K), 1) if way == 'y' else np.repeat(c[None], round(h * K), 0)
    return Image.fromarray(np.dstack([a, np.full(a.shape[:2], 255.0)]).astype(np.uint8))


def disc(r, stops, squash=1.0):
    """a round thing shaded from its middle out"""
    n = round(2 * r * K)
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    d = np.hypot(x, y / squash)
    c = np.stack([np.interp(d, [s for s, _ in stops], [rgba(q)[k] for _, q in stops]) for k in range(3)], -1)
    return Image.fromarray(np.dstack([c, np.clip((1 - d) * n / 2, 0, 1) * 255]).astype(np.uint8))


def word(text, f, fill, edge=None, wide=0.0, slant=0.0, turn=0.0, squeeze=1.0, arc=0.0, under=None):
    """a word as a picture of its own: an edge round it, leant, turned, bent on an arc; `under` a second edge outside"""
    s = round(wide * K)
    s2 = s + (round(under[1] * K) if under else 0)
    x0, y0, x1, y1 = f.getbbox(text, stroke_width=s2)
    pad = round(2 * K)
    im = Image.new('RGBA', (x1 - x0 + 2 * pad, y1 - y0 + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    at = (pad - x0, pad - y0)
    if under:
        d.text(at, text, font=f, fill=under[0], stroke_width=s2, stroke_fill=under[0])
    if edge:
        d.text(at, text, font=f, fill=edge, stroke_width=s, stroke_fill=edge)
    if isinstance(fill, list):
        m = Image.new('L', im.size, 0)
        ImageDraw.Draw(m).text(at, text, font=f, fill=255)
        g = shade(im.width / K, im.height / K, fill).resize(im.size)
        im.paste(g, (0, 0), m)
    else:
        d.text(at, text, font=f, fill=fill)
    if squeeze != 1:
        im = im.resize((round(im.width * squeeze), im.height), Image.LANCZOS)
    if slant:
        w = round(im.height * abs(slant))
        im = im.transform((im.width + w, im.height), Image.AFFINE, (1, slant, -w if slant > 0 else 0, 0, 1, 0), Image.BICUBIC)
    if arc:
        a = np.asarray(im)
        x = np.linspace(-1, 1, a.shape[1])
        up = np.round(arc * K * (1 - x * x)).astype(int)
        h = int(abs(up).max())
        o = np.zeros((a.shape[0] + h, a.shape[1], 4), np.uint8)
        for i, u in enumerate(up):
            y = h - u if arc > 0 else -u
            o[y:y + a.shape[0], i] = a[:, i]
        im = Image.fromarray(o)
    return im.rotate(turn, Image.BICUBIC, True) if turn else im


def lay(im, part, x, y, w=None, alpha=1.0):
    """a part laid with its middle at (x, y) mm, `w` mm wide if told"""
    if w:
        part = part.resize((round(w * K), round(part.height * w * K / part.width)), Image.LANCZOS)
    if alpha < 1:
        part = part.copy()
        part.putalpha(part.getchannel('A').point(lambda v: round(v * alpha)))
    o = Image.new('RGBA', im.size, (0, 0, 0, 0))
    o.paste(part, (round(x * K - part.width / 2), round(y * K - part.height / 2)))
    im.alpha_composite(o)
    return part.width / K, part.height / K


def poly(im, pts, fill, blur=0.0):
    o = Image.new('RGBA', im.size, (*fill[:3], 0))
    ImageDraw.Draw(o).polygon([(x * K, y * K) for x, y in pts], fill=fill)
    im.alpha_composite(o.filter(ImageFilter.GaussianBlur(blur * K)) if blur else o)


def wave(w, y, amp, n, ph=0.0):
    return [(x, y + amp * math.sin(x / w * 2 * math.pi * n + ph) + amp * 0.35 * math.sin(x / w * 2 * math.pi * n * 2 + ph * 2)) for x in np.linspace(0, w, 160)]


def slice_(r):
    """an orange cut across: peel, pith, ten wet segments with their cells"""
    n = round(2 * r * K)
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    d, a = np.hypot(x, y), np.arctan2(y, x)
    k = (a / (2 * math.pi) * 10) % 1
    gap = np.minimum(k, 1 - k) * 2 * math.pi / 10 * d
    cell = np.asarray(Image.fromarray((rng.random((26, 120)) * 255).astype(np.uint8)).resize((1200, 260), Image.BICUBIC)) / 255.0
    q = cell[np.clip((d * 259).astype(int), 0, 259), ((a / (2 * math.pi)) % 1 * 1199).astype(int)]
    flesh = np.array([255, 150, 18]) * (0.80 + 0.34 * q[..., None]) + np.array([0, 45, 20]) * np.clip(d, 0, 1)[..., None]
    c = np.where((gap > 0.028)[..., None] & (d > 0.08)[..., None] & (d < 0.84)[..., None], flesh, np.array([255, 232, 176]))
    c = np.where((d > 0.91)[..., None], np.array([250, 128, 6]), c)
    return Image.fromarray(np.dstack([np.clip(c, 0, 255), np.clip((1 - d) * n / 2, 0, 1) * 255]).astype(np.uint8))


def bead(r, tone='#ffffff'):
    """a drop drawn on a label: a dark rim, a glint"""
    n = max(6, round(2 * r * K))
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    d = np.hypot(x, y)
    g = np.exp(-((x + 0.35) ** 2 + (y + 0.4) ** 2) * 14)
    v = np.clip(0.25 + 0.5 * (y + 1) / 2 + g, 0, 1)
    c = np.array(rgba(tone)[:3]) * v[..., None]
    return Image.fromarray(np.dstack([c, np.clip((1 - d) * 4, 0, 1) * (90 + 150 * np.clip(d * d + g, 0, 1))]).astype(np.uint8))


def beads(im, n, box, lo=0.4, hi=1.4, tone='#ffffff'):
    for _ in range(n):
        r = lo + (hi - lo) * rng.random() ** 3
        lay(im, bead(r, tone), rng.uniform(box[0], box[2]), rng.uniform(box[1], box[3]))


def splash(w, h, colour, lit, seed):
    """a throw of juice: blobs run together, lit along their upper edges"""
    g = np.random.default_rng(seed)
    nx, ny = round(w * K), round(h * K)
    y, x = np.mgrid[0:h:ny * 1j, 0:w:nx * 1j]
    f = np.zeros((ny, nx))
    for _ in range(46):
        t = g.random()
        px, py = w * t, h * (0.62 - 0.42 * math.sin(t * math.pi) * g.random() + 0.2 * g.normal() * 0.6)
        r = h * 0.20 * g.random() ** 1.6 + h * 0.03
        f += r * r / ((x - px) ** 2 + (y - py) ** 2 + r * r * 0.15)
    f *= np.clip(np.minimum(x, w - x) / (w * 0.16), 0, 1) ** 0.5
    m = np.clip((f - 2.2) * 2.2, 0, 1)
    gy, gx = np.gradient(np.minimum(f, 7))
    e = np.clip(gy * 9 + 0.15, 0, 1)
    c = np.array(rgba(colour)[:3]) * (1 - e[..., None]) + np.array(rgba(lit)[:3]) * e[..., None]
    return Image.fromarray(np.dstack([c, m * 255]).astype(np.uint8))


def flower(r):
    """a hibiscus from the front: five ruffled petals, a dark throat, its long stamen"""
    S = 3
    im = Image.new('RGBA', (round(2.3 * r * K * S),) * 2, (0, 0, 0, 0))
    c = im.width / 2
    for k in range(5):
        a0 = k * 2 * math.pi / 5 - 0.35
        for q in range(26, 0, -1):
            t = q / 26
            pts = []
            for e in np.linspace(0, 2 * math.pi, 60):
                u, v = math.cos(e), math.sin(e)
                rr = (0.52 + 0.50 * u) * r * t
                ww = 0.46 * r * v * t * (0.55 + 0.45 * u) * (1 + 0.07 * math.sin(9 * e + k))
                pts.append((c + (rr * math.cos(a0) - ww * math.sin(a0)) * K * S, c + (rr * math.sin(a0) + ww * math.cos(a0)) * K * S))
            col = tuple(int(x * (1 - t) + y * t) for x, y in zip((74, 4, 24), (232, 46, 84)))
            ImageDraw.Draw(im).polygon(pts, fill=(*col, 255))
        for s in (-0.22, -0.1, 0.02, 0.14, 0.24):
            ImageDraw.Draw(im).line([(c, c), (c + 0.86 * r * math.cos(a0 + s) * K * S, c + 0.86 * r * math.sin(a0 + s) * K * S)], fill=(150, 14, 46, 120), width=S * 2)
    d = ImageDraw.Draw(im)
    for q in range(40):
        x, y = c + 0.62 * r * K * S * q / 40 * 0.8, c - 0.62 * r * K * S * q / 40 * 0.75
        d.ellipse([x - 5 * S, y - 5 * S, x + 5 * S, y + 5 * S], fill=(250, 190, 90, 255))
    for _ in range(26):
        x, y = c + r * K * S * rng.uniform(0.3, 0.58), c - r * K * S * rng.uniform(0.28, 0.56)
        d.ellipse([x - 5 * S, y - 5 * S, x + 5 * S, y + 5 * S], fill=(255, 224, 70, 255))
    return im.resize((im.width // S, im.height // S), Image.LANCZOS)


def star(im, x, y, r, fill, turn=-math.pi / 2):
    poly(im, [(x + (r if k % 2 == 0 else r * 0.42) * math.cos(turn + k * math.pi / 5), y + (r if k % 2 == 0 else r * 0.42) * math.sin(turn + k * math.pi / 5)) for k in range(10)], fill)


def small(im, x, y, w, lines, ink, mm=1.5):
    """the small print: what is in it, its bars"""
    f = font('Arial', mm)
    d = ImageDraw.Draw(im)
    for k, t in enumerate(lines):
        d.text((x * K, (y + k * mm * 1.35) * K), t, font=f, fill=ink)
    yy = y + len(lines) * mm * 1.35 + 1
    d.rectangle([x * K, yy * K, (x + w) * K, (yy + 8) * K], fill=(255, 255, 255, 255))
    xx = x + 1
    while xx < x + w - 1:
        b = rng.choice([0.25, 0.4, 0.7])
        d.rectangle([xx * K, (yy + 0.7) * K, (xx + b) * K, (yy + 7) * K], fill=(0, 0, 0, 255))
        xx += b + rng.choice([0.3, 0.5, 0.8])


WHAT = ['Keep cool. Shake gently.', 'Best before: see cap', 'Made in Chale City, Ghana', 'Recycle this bottle']


def twice(w, h, ground, front, side):
    """a label round a bottle: its face on two sides, the small print between them"""
    im = ground
    for k in range(2):
        o = blank(w / 2, h)
        front(o, w / 4, h / 2)
        im.alpha_composite(o, (round(k * w / 2 * K), 0))
    side(im)
    return im


# ---- the labels: (round, high) in mm
def citro(w=204, h=50):
    g = shade(w, h, [(0, '#f7a21b'), (0.5, '#fdc23a'), (1, '#ee7410')])
    def front(o, x, y):
        lay(o, splash(84, 40, '#f58a0c', '#ffe9a0', 4), x + 4, y + 8)
        lay(o, slice_(15), x - 17, y + 9)
        lay(o, slice_(11), x + 26, y + 12)
        for a, s in ((-30, 1), (25, 0.8)):
            leaf = disc(8 * s, [(0, '#5fae2c'), (1, '#1f6b24')], 0.42).rotate(a, expand=True)
            lay(o, leaf, x - 30 + (a + 30) * 1.02, y - 3)
        lay(o, word('Citro', font('Brush Script', 33), [(0.2, '#2b3fae'), (0.8, '#14206e')], (255, 255, 255, 255), 1.0, turn=6, under=(rgba('#ee7410'), 0.5)), x, y - 6, 66)
        lay(o, word('ORANGE DRINK', font('Arial Black', 3.6), (255, 255, 255, 255), rgba('#14206e'), 0.35), x + 12, y + 20.5)
        beads(o, 26, (x - 40, y - 20, x + 40, y + 22))
    return twice(w, h, g, front, lambda im: [small(im, x, 10, 13, ['500 ml'] + WHAT[:2], rgba('#14206e'), 1.4) for x in (w / 2 + 0.8, 0.8)])


def kola(w=201, h=40):
    g = shade(w, h, [(0, '#a50d14'), (0.4, '#dc1a20'), (1, '#8e0910')])
    d = ImageDraw.Draw(g)
    for y in (1.2, h - 1.8):
        d.rectangle([0, y * K, w * K, (y + 0.6) * K], fill=(236, 236, 236, 255))
    def front(o, x, y):
        for k, (dy, a) in enumerate(((-12.5, 150), (13.5, 255))):
            pts = [(x - 38 + t * 76, y + dy + 2.6 * math.sin(t * math.pi * 1.6 + k)) for t in np.linspace(0, 1, 60)]
            poly(o, pts + [(p, q + 1.9 * math.sin(i / 59 * math.pi)) for i, (p, q) in list(enumerate(pts))[::-1]], (238, 238, 240, a))
        lay(o, word('Chale', font('Brush Script', 15), (255, 255, 255, 255), rgba('#3a0306'), 0.5, turn=5), x - 20, y - 6.5)
        lay(o, word('Kola', font('Brush Script', 27), [(0.2, '#ffffff'), (0.85, '#cfd3d8')], rgba('#3a0306'), 0.8, turn=5), x + 8, y + 0.5, 47)
        lay(o, word('THE ORIGINAL TASTE', font('Arial Bold', 2.4), (255, 255, 255, 255)), x + 14, y + 16.4)
    return twice(w, h, g, front, lambda im: [small(im, x, 8, 13, ['500 ml'] + WHAT[:2], (255, 255, 255, 255), 1.4) for x in (w / 2 + 0.8, 0.8)])


def sika(w=182, h=62):
    g = shade(w, h, [(0, '#0c0c0e'), (0.5, '#1c1c20'), (1, '#070708')])
    a = np.asarray(g).copy()
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    dots = (((x // 9 + y // 9) % 2 == 0) & ((x % 9 - 4) ** 2 + (y % 9 - 4) ** 2 < 9))
    fade = np.clip((y / a.shape[0] - 0.45) * 1.6, 0, 1) * np.clip(np.sin(x / a.shape[1] * 4 * math.pi + 1.0), 0, 1)
    a[..., 0] = np.where(dots, np.clip(a[..., 0] + 190 * fade, 0, 255), a[..., 0])
    g = Image.fromarray(a)
    d = ImageDraw.Draw(g)
    for q in (1.0, h - 2.0):
        d.rectangle([0, q * K, w * K, (q + 1.0) * K], fill=rgba('#e8b413'))
    gold = [(0.15, '#fff0a0'), (0.5, '#f2bb16'), (0.9, '#b57a08')]
    def front(o, x, y):
        for q in (-27, -22, 22, 27):
            star(o, x + q, y - 18, 1.9, rgba('#d8201c'))
        # (a crown over it, its points tipped with stones)
        poly(o, [(x - 13, y - 12.5), (x - 16, y - 21), (x - 8, y - 16.5), (x, y - 24), (x + 8, y - 16.5), (x + 16, y - 21), (x + 13, y - 12.5)], rgba('#f2bb16'))
        poly(o, [(x - 13, y - 11.5), (x + 13, y - 11.5), (x + 12.6, y - 9.6), (x - 12.6, y - 9.6)], rgba('#b57a08'))
        for q, h2 in ((-16, -21.6), (0, -24.8), (16, -21.6)):
            lay(o, disc(1.5, [(0, '#ff8a80'), (1, '#b01010')]), x + q, y + h2)
        lay(o, word('SIKA', font('Impact', 21), gold, rgba('#0a0a0a'), 1.1, slant=0.16, squeeze=1.12), x, y + 4, 58)
        lay(o, word('ENERGY DRINK', font('Arial Bold Italic', 3.4), (255, 255, 255, 255)), x + 10, y + 21.5)
        lay(o, word('330 ml', font('Arial Bold', 2.6), (255, 255, 255, 255)), x + 26, y + 27)
    return twice(w, h, g, front, lambda im: [small(im, x, 14, 11, ['High caffeine'] + WHAT[:1], (230, 230, 230, 255), 1.3) for x in (w / 2 + 0.8, 0.8)])


def asase(w=192, h=44):
    """the malt: a cream paper oval on brown, ears of grain, copper lines"""
    g = shade(w, h, [(0, '#3a1608'), (0.5, '#5b2410'), (1, '#2b0f05')])
    d = ImageDraw.Draw(g)
    for q in (1.4, 2.8, h - 1.9, h - 3.3):
        d.rectangle([0, q * K, w * K, (q + 0.5) * K], fill=rgba('#d79a3c'))
    def front(o, x, y):
        e = ImageDraw.Draw(o)
        for q, c in ((0, '#d79a3c'), (0.9, '#f7ecd0'), (1.9, '#8e1b16'), (2.4, '#f7ecd0')):
            e.ellipse([(x - 36 + q) * K, (y - 17 + q) * K, (x + 36 - q) * K, (y + 17 - q) * K], fill=rgba(c))
        for s in (-1, 1):
            for k in range(9):
                t = k / 8
                cx, cy = x + s * (29 - 11 * t ** 1.5), y + 9 - 20 * t
                for q in (-1, 1):
                    g2 = disc(2.0, [(0, '#f0c45a'), (1, '#9c5f12')], 0.45).rotate(s * (62 - 30 * t) + q * 32, expand=True)
                    lay(o, g2, cx + q * 1.1, cy)
        lay(o, word('Asase', font('Cochin', 15, 1), rgba('#8e1b16'), rgba('#f7ecd0'), 0.3), x, y - 4.5, 36)
        lay(o, word('MALT DRINK', font('Copperplate', 5), rgba('#3a1608')), x, y + 6)
        lay(o, word('NON ALCOHOLIC', font('Arial Bold', 2.1), rgba('#8e1b16')), x, y + 11)
    return twice(w, h, g, front, lambda im: [small(im, x, 10, 12, ['330 ml'] + WHAT[:2], rgba('#f0d9a0'), 1.3) for x in (w / 2 + 0.8, 0.8)])


def sobolo(w=195, h=62):
    """hibiscus drink with ginger: a pale paper label, the flower on it"""
    g = shade(w, h, [(0, '#fff6ea'), (0.6, '#ffe3d8'), (1, '#f3a9ac')])
    def front(o, x, y):
        lay(o, splash(90, 34, '#a30b34', '#ff8fa8', 9), x, y + 17)
        lay(o, flower(17), x + 18, y + 9)
        lay(o, flower(11), x - 25, y + 15)
        for q in (-18, 22):
            lay(o, disc(7, [(0, '#6cb04a'), (1, '#1c5a2b')], 0.4).rotate(q * 2, expand=True), x + q * 1.5, y + 23)
        lay(o, word('Sobolo', font('Cooper Black' if Path(F + 'Cooper Black.ttf').exists() else 'Arial Rounded Bold', 17), rgba('#8c0a2e'), (255, 255, 255, 255), 0.9, arc=3.5), x, y - 14, 62)
        lay(o, word('HIBISCUS & GINGER', font('Arial Bold', 3.5), rgba('#1c5a2b'), (255, 255, 255, 255), 0.3), x - 10, y - 2.5)
        beads(o, 18, (x - 40, y - 4, x + 40, y + 28), tone='#ffd5dd')
    return twice(w, h, g, front, lambda im: [small(im, x, 8, 13, ['350 ml'] + WHAT[:2], rgba('#8c0a2e'), 1.4) for x in (w / 2 + 0.8, 0.8)])


def crown(im, x, y, w, fill, edge=None, gems=None):
    """a royal crown, its middle at (x, y), `w` wide: five points with balls, a band, arches pressed in"""
    h = w * 0.62
    def body(g, c):
        pts = [(-0.5, -0.30), (-0.29, 0.06), (-0.22, -0.42), (-0.07, 0.02), (0, -0.52), (0.07, 0.02), (0.22, -0.42), (0.29, 0.06), (0.5, -0.30), (0.40, 0.36), (-0.40, 0.36)]
        q = [(x + u * w + (np.sign(u) * g if abs(u) > 0.35 else 0), y + v * h * 1.1 + (g if v > 0.2 else -g)) for u, v in pts]
        poly(im, q, c)
        for u, v in ((-0.5, -0.34), (-0.22, -0.46), (0, -0.57), (0.22, -0.46), (0.5, -0.34)):
            r = w * (0.052 if u else 0.066) + g
            o = blank(im.width / K, im.height / K)
            ImageDraw.Draw(o).ellipse([(x + u * w - r) * K, (y + v * h * 1.1 - r) * K, (x + u * w + r) * K, (y + v * h * 1.1 + r) * K], fill=c)
            im.alpha_composite(o)
        poly(im, [(x - 0.40 * w - g, y + 0.44 * h - g), (x + 0.40 * w + g, y + 0.44 * h - g), (x + 0.385 * w + g, y + 0.66 * h + g), (x - 0.385 * w - g, y + 0.66 * h + g)], c)
    if edge:
        body(w * 0.035, edge)
    body(0, fill)
    for k, u in enumerate((-0.26, -0.13, 0, 0.13, 0.26)):
        if gems:
            lay(im, disc(w * (0.034 if k % 2 else 0.044), [(0, '#ffffff'), (0.5, gems[k % 2]), (1, gems[k % 2])]), x + u * w, y + 0.55 * h)


def water(w=200, h=48):
    """ROYAL BELVIK, the city's one bottled water: a clear film, printed in part: a royal blue shield of a panel edged in
    gold, the crown over the name, white hills of water at its foot; between the faces bare film with a gold line"""
    g = blank(w, h)
    gold = [(0.1, '#fff2b8'), (0.5, '#e3b23c'), (0.9, '#a8741a')]
    def front(o, x, y):
        W = 39.5
        lay(o, shade(2 * W, h, [(0, '#0a1f6e'), (0.5, '#1746b8'), (1, '#2f8be0')]), x, y)
        for k, (dy, c) in enumerate(((10.5, '#8fd0f2'), (13.5, '#d5effb'), (17, '#ffffff'))):
            poly(o, [(x - W, h)] + [(x - W + p, q) for p, q in wave(2 * W, y + dy, 2.2 - 0.4 * k, 1.15, 0.6 + 1.9 * k)] + [(x + W, h)], rgba(c))
        for q in (-W, W):
            lay(o, shade(1.5, h, [(0, '#a8741a'), (0.5, '#ffe9a0'), (1, '#a8741a')]), x + q, y)
        crown(o, x, y - 15.2, 15, rgba('#f0c24a'), rgba('#0a1f6e'), ('#c0182a', '#1a5fd0'))
        lay(o, word('ROYAL', font('Copperplate', 6.4), gold, rgba('#0a1f6e'), 0.35), x, y - 5.2)
        lay(o, word('Belvik', font('Georgia Bold Italic', 19), (255, 255, 255, 255), rgba('#0a1f6e'), 0.9, turn=3), x, y + 5.0, 54)
        lay(o, word('NATURAL MINERAL WATER', font('Arial Bold', 2.9), rgba('#0a1f6e')), x, y + 18.4)
        lay(o, word('500 ml', font('Arial Bold', 2.5), rgba('#0a1f6e')), x + 32, y + 21.8)
    im = twice(w, h, g, front, lambda im: None)
    for x in (100, 0, 200):
        v = word('BELVIK', font('Georgia Bold', 6.5), rgba('#0a1f6e'), (255, 255, 255, 235), 0.5)
        lay(im, v.rotate(90, expand=True), x, h / 2)
    return im


# ---- the sachets: ink on clear film, nothing under most of it
def ink(w=135, h=150):
    return blank(w, h)


def frame_text(im, w, h, blue, side):
    """what every sachet says round its edges, half of it lost in the folds"""
    f = font('Arial Bold', 2.6)
    t = word(side, f, blue)
    lay(im, t.rotate(90, expand=True), 6, h / 2)
    lay(im, t.rotate(-90, expand=True), w - 6, h / 2)


def belvik(w=135, h=150):
    """ROYAL BELVIK: one royal blue on clear film: the crown, the name on a ribbon, a ring of small print"""
    im = ink()
    b, halo = rgba('#1330a0'), (240, 245, 250, 235)
    x, y = w / 2, h / 2
    S = blank(w, h)
    d = ImageDraw.Draw(S)
    for r, c in ((47, b), (45.2, (0, 0, 0, 0)), (43.6, b)):
        d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill=c)
    crown(S, x, y - 24, 30, halo)
    # (waves of water under the ribbon, left in the film)
    for dy, a in ((23, 25), (29.5, 20), (35.5, 12)):
        pts = [(x - a + t * 2 * a, y + dy + 2.6 * math.sin(t * math.pi * 3)) for t in np.linspace(0, 1, 80)]
        poly(S, pts + [(p, q + 3.4 * math.sin(i / 79 * math.pi)) for i, (p, q) in list(enumerate(pts))[::-1]], halo)
    for s in (-1, 1):
        poly(S, [(x + s * 44, y - 4), (x + s * 59, y - 4), (x + s * 54, y + 6.5), (x + s * 59, y + 17), (x + s * 44, y + 17)], b)
    poly(S, [(x - 52, y - 9), (x + 52, y - 9), (x + 52, y + 14), (x - 52, y + 14)], halo)
    poly(S, [(x - 51, y - 8), (x + 51, y - 8), (x + 51, y + 13), (x - 51, y + 13)], b)
    lay(S, word('ROYAL', font('Copperplate', 7.5), halo), x, y - 3.2)
    lay(S, word('Belvik', font('Georgia Bold Italic', 22), halo, turn=0), x, y + 5.4, 56)
    im.alpha_composite(S)
    lay(im, word('PURE DRINKING WATER', font('Arial Bold', 5.2), b), x, 22)
    lay(im, word('500 ml', font('Arial Black', 6), b), 25, h - 19)
    lay(im, word('Best served chilled', font('Georgia Bold Italic', 5), b), x + 16, h - 19)
    frame_text(im, w, h, b, 'Royal Belvik, Chale City    Store in a cool dry place')
    return im


def flame(im, x, y, r, fill, lean=0.0):
    """a tongue of fire: a drop's shape pulled up into a licking point"""
    pts = []
    for t in np.linspace(0, 1, 90):
        a = t * 2 * math.pi
        u = math.sin(a) * (0.62 + 0.10 * math.cos(a)) * (0.5 - 0.5 * math.cos(a)) ** 0.35
        v = -math.cos(a)
        pts.append((x + r * (u * 0.95 + (lean + 0.22 * math.sin(v * 2.6)) * max(0.0, -v) ** 1.4), y + r * (v * 1.15)))
    poly(im, [(p, 2 * y - q) if False else (p, q) for p, q in pts], fill)


def fire(w=135, h=150):
    """FIRE SPRING: a red and orange fire burning up out of a blue spring, the name across in heavy leaning letters"""
    im = ink()
    b, o, red, halo = rgba('#123a9e'), rgba('#f58a12'), rgba('#d9261c'), (244, 246, 248, 235)
    x = w / 2
    for dx, r, lean in ((-15, 17, -0.55), (15, 18, 0.55), (0, 27, 0.12)):
        flame(im, x + dx, 46 - (27 - r) * -0.35, r, red, lean)
    for dx, r, lean in ((-12, 9.5, -0.4), (12, 10, 0.45), (0, 17, 0.1)):
        flame(im, x + dx, 53 - (17 - r) * -0.3, r, o, lean)
    flame(im, x, 59, 8.5, halo, 0.05)
    # the spring it rises from: three rings of water, broken where the light is
    for k, (q, rw) in enumerate(((73, 47), (77.5, 37), (81.5, 25))):
        pts = [(x - rw + t * 2 * rw, q + 2.4 * math.sin(t * math.pi * 4 + k)) for t in np.linspace(0, 1, 100)]
        poly(im, pts + [(p, v + 4.4 * math.sin(i / 99 * math.pi)) for i, (p, v) in list(enumerate(pts))[::-1]], b)
    lay(im, word('FIRE', font('Impact', 25), red, halo, 1.0, slant=0.16, squeeze=1.15, under=(b, 0.9)), x - 14, 97, 56)
    lay(im, word('SPRING', font('Impact', 20), b, halo, 1.0, slant=0.16, squeeze=1.15), x + 10, 117, 74)
    lay(im, word('SACHET WATER', font('Arial Bold', 5), b), x, 131.5)
    lay(im, word('500 ml', font('Arial Black', 5.5), b), 24, 22)
    lay(im, word('Serve cold', font('Arial Bold Italic', 4.4), red), w - 27, 22)
    frame_text(im, w, h, b, 'Fire Spring Water, Chale City    Purified and sealed by machine')
    return im


LABELS = {'citro': citro, 'kola': kola, 'sika': sika, 'asase': asase, 'sobolo': sobolo, 'water': water}
SACHETS = {'belvik': belvik, 'fire': fire}

if __name__ == '__main__':
    D.mkdir(parents=True, exist_ok=True)
    done = {}
    for n, f in {**LABELS, **SACHETS}.items():
        done[n] = f()
        done[n].save(D / f'close_{n}.png')
    if len(sys.argv) > 1:
        W = 1500
        s = Image.new('RGB', (W, 1330), (128, 134, 138))
        for k, n in enumerate(LABELS):
            q = done[n].resize((740, round(done[n].height * 740 / done[n].width)), Image.LANCZOS)
            s.paste(q, (5 + 750 * (k % 2), 5 + 250 * (k // 2)), q)
        for k, n in enumerate(SACHETS):
            q = done[n].resize((490, round(done[n].height * 490 / done[n].width)), Image.LANCZOS)
            s.paste(q, (5 + 500 * k, 770), q)
        s.save(sys.argv[1])
