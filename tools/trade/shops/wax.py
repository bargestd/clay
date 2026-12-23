"""The printed cloths the shops sell (19 Dec 2026): wax prints drawn here (our own designs of the kinds sold in Accra: discs
and rings, birds, leaves, fans, checks, eyes, waves) in two or three dyes, with the wax's crackle veins and the dye's
unevenness; and Adam's own fabric pictures (CC0 ones only) in shop colours. Repeats are 0.36 m (a print's usual repeat), 1024 px.

  uv run --no-project --with numpy --with pillow python tools/trade/shops/wax.py      -> pipeline/cache/trade/shops/src/cloth/
"""
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'pipeline/cache/trade/shops/src/cloth'
OUT.mkdir(parents=True, exist_ok=True)
FAB = ROOT / 'public/data/v1/npc/fabrics'
S, Q = 1024, 2
N = S * Q


def h(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def noise(seed, cells, octaves=4):
    """noise that repeats with the picture, 0..1"""
    rng = np.random.default_rng(seed)
    out, amp, tot = np.zeros((S, S)), 1.0, 0.0
    for o in range(octaves):
        n = cells << o
        g = rng.random((n, n))
        t = np.arange(S) * n / S
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        a = g[np.ix_(i % n, i % n)] * (1 - f)[None] + g[np.ix_(i % n, (i + 1) % n)] * f[None]
        b = g[np.ix_((i + 1) % n, i % n)] * (1 - f)[None] + g[np.ix_((i + 1) % n, (i + 1) % n)] * f[None]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None])
        tot += amp
        amp *= 0.5
    return out / tot


class D:
    """drawing that wraps round the repeat's edges"""

    def __init__(self, ground):
        self.im = Image.new('RGB', (N, N), h(ground))
        self.d = ImageDraw.Draw(self.im)

    def _w(self, pts, f):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        for dx in (-N, 0, N):
            for dy in (-N, 0, N):
                if max(xs) + dx > 0 and min(xs) + dx < N and max(ys) + dy > 0 and min(ys) + dy < N:
                    f([(x + dx, y + dy) for x, y in pts])

    def poly(self, pts, c):
        self._w([(x * N, y * N) for x, y in pts], lambda q: self.d.polygon(q, fill=h(c)))

    def ell(self, x, y, r, c, ry=None):
        ry = ry or r
        self._w([((x - r) * N, (y - ry) * N), ((x + r) * N, (y + ry) * N)], lambda q: self.d.ellipse([*q[0], *q[1]], fill=h(c)))

    def line(self, pts, c, w):
        self._w([(x * N, y * N) for x, y in pts], lambda q: self.d.line(q, fill=h(c), width=max(1, int(w * N)), joint='curve'))

    def petal(self, x, y, a, l, w, c):
        u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        pts = [(x + u[0] * l * t + v[0] * w * math.sin(math.pi * t) ** 0.8, y + u[1] * l * t + v[1] * w * math.sin(math.pi * t) ** 0.8) for t in [k / 14 for k in range(15)]]
        pts += [(x + u[0] * l * t - v[0] * w * math.sin(math.pi * t) ** 0.8, y + u[1] * l * t - v[1] * w * math.sin(math.pi * t) ** 0.8) for t in [k / 14 for k in range(14, -1, -1)]]
        self.poly(pts, c)


def discs(c, r):
    d = D(c[0])
    for i in range(2):
        for j in range(2):
            x, y = 0.25 + 0.5 * i, 0.25 + 0.5 * j
            for k, q in enumerate((0.235, 0.2, 0.17, 0.13, 0.095, 0.05)):
                d.ell(x, y, q, c[1 + k % (len(c) - 1)] if k % 2 == 0 else c[0])
            for a in range(28):
                t = a * 2 * math.pi / 28
                d.ell(x + 0.215 * math.cos(t), y + 0.215 * math.sin(t), 0.009, c[-1])
    for i in range(2):
        for j in range(2):
            for a in range(8):
                d.petal(0.5 * i, 0.5 * j, a * math.pi / 4 + 0.2, 0.09, 0.016, c[2])
            d.ell(0.5 * i, 0.5 * j, 0.022, c[1])
    return d


def fans(c, r):
    d = D(c[0])
    for row in range(4):
        for k in range(3):
            x, y = (k + 0.5 * (row % 2)) / 3, (row + 0.9) / 4
            for q, cc in ((0.19, c[1]), (0.165, c[0]), (0.15, c[2]), (0.1, c[1]), (0.075, c[0]), (0.05, c[-1])):
                d.poly([(x, y)] + [(x + q * math.cos(a), y + q * math.sin(a)) for a in [math.pi + math.pi * t / 24 for t in range(25)]], cc)
            for a in range(13):
                t = math.pi + math.pi * a / 12
                d.line([(x + 0.05 * math.cos(t), y + 0.05 * math.sin(t)), (x + 0.19 * math.cos(t), y + 0.19 * math.sin(t))], c[0], 0.004)
    return d


def leaves(c, r):
    d = D(c[0])
    for k in range(11):
        x, y, a = (k * 0.381966) % 1, (k / 11) % 1, r.random() * 6.28
        l = 0.2
        pts = [(x + l * t * math.cos(a + 0.7 * t), y + l * t * math.sin(a + 0.7 * t)) for t in [i / 10 for i in range(11)]]
        for i, (px, py) in enumerate(pts[1:], 1):
            for s in (-1, 1):
                d.petal(px, py, a + 0.7 * i / 10 + s * 1.0, 0.075 * (1.1 - 0.6 * i / 10), 0.014, c[1 + i % 2])
        d.line(pts, c[-1], 0.006)
    for k in range(90):
        d.ell(r.random(), r.random(), 0.004 + 0.004 * r.random(), c[-1])
    return d


def eyes(c, r):
    d = D(c[0])
    for i in range(4):
        for j in range(4):
            x, y = (i + 0.5 * (j % 2)) / 4, (j + 0.5) / 4
            for w, hh, cc in ((0.125, 0.1, c[1]), (0.108, 0.083, c[0]), (0.09, 0.066, c[2])):
                d.poly([(x - w, y)] + [(x - w + 2 * w * t / 16, y - hh * math.sin(math.pi * t / 16)) for t in range(17)] + [(x + w - 2 * w * t / 16, y + hh * math.sin(math.pi * t / 16)) for t in range(17)], cc)
            d.ell(x, y, 0.045, c[0])
            d.ell(x, y, 0.032, c[-1])
            d.ell(x, y, 0.014, c[0])
    return d


def waves(c, r):
    d = D(c[0])
    for k in range(24):
        y = k / 24
        cc = c[1 + k % (len(c) - 1)] if k % 2 == 0 else c[0]
        top = [(t / 64 * 1.2 - 0.1, y + 0.035 * math.sin(2 * math.pi * 3 * (t / 64 * 1.2 - 0.1))) for t in range(65)]
        d.poly(top + [(x, yy + 0.03) for x, yy in reversed(top)], cc)
    for k in range(3):
        for j in range(4):
            d.ell((k + 0.25 + 0.5 * (j % 2)) / 3, (j + 0.45) / 4, 0.036, c[-1])
            d.ell((k + 0.25 + 0.5 * (j % 2)) / 3, (j + 0.45) / 4, 0.022, c[0])
    return d


def birds(c, r):
    d = D(c[0])
    for k in range(46):
        x, y = r.random(), r.random()
        for a in range(5):
            d.petal(x, y, a * 1.2566, 0.02, 0.006, c[-1])
    for i in range(3):
        for j in range(3):
            x, y, s = (i + 0.5 * (j % 2) + 0.3) / 3, (j + 0.5) / 3, -1 if j % 2 else 1
            d.petal(x - s * 0.09, y + 0.03, 0 if s > 0 else math.pi, 0.17, 0.035, c[1])
            d.petal(x, y + 0.01, (-2.2 if s > 0 else -0.94), 0.13, 0.034, c[2])
            d.petal(x - s * 0.07, y + 0.03, (math.pi - 0.35 if s > 0 else 0.35), 0.09, 0.02, c[1])
            d.ell(x + s * 0.075, y + 0.01, 0.024, c[1])
            d.ell(x + s * 0.08, y + 0.005, 0.006, c[0])
            d.poly([(x + s * 0.095, y), (x + s * 0.125, y + 0.012), (x + s * 0.095, y + 0.02)], c[-1])
    return d


def blocks(c, r):
    """strips of woven-looking blocks (the kente kind of print)"""
    d = D(c[0])
    for i in range(6):
        for j in range(12):
            x, y = i / 6, j / 12
            k = (i * 5 + j * 3) % 4
            if k == 0:
                for s in range(6):
                    d.poly([(x, y + s / 72), (x + 1 / 6, y + s / 72), (x + 1 / 6, y + (s + 0.5) / 72), (x, y + (s + 0.5) / 72)], c[1 + s % (len(c) - 1)])
            elif k == 1:
                d.poly([(x, y), (x + 1 / 6, y), (x + 1 / 6, y + 1 / 12), (x, y + 1 / 12)], c[1])
                for s in range(4):
                    w = (4 - s) / 4 / 12
                    d.poly([(x + 1 / 12 - w, y + s / 48), (x + 1 / 12 + w, y + s / 48), (x + 1 / 12 + w, y + (s + 1) / 48), (x + 1 / 12 - w, y + (s + 1) / 48)], c[2])
            elif k == 2:
                d.poly([(x, y), (x + 1 / 6, y), (x + 1 / 6, y + 1 / 12), (x, y + 1 / 12)], c[-1])
                for s in range(5):
                    for q in range(2):
                        d.poly([(x + (s + 0.5 * q) / 30, y + q / 24), (x + (s + 0.5 + 0.5 * q) / 30, y + q / 24), (x + (s + 0.5 + 0.5 * q) / 30, y + (q + 1) / 24), (x + (s + 0.5 * q) / 30, y + (q + 1) / 24)], c[0])
        d.poly([(i / 6 - 0.004, 0), (i / 6 + 0.004, 0), (i / 6 + 0.004, 1), (i / 6 - 0.004, 1)], c[0])
    return d


PRINTS = [
    (discs, ('#14284f', '#e8a21c', '#f4ead0')), (discs, ('#5a1020', '#e8711c', '#f6dfa0', '#1d1a1a')), (discs, ('#f0c419', '#8a1538', '#1a1a1a')),
    (fans, ('#0f5f4a', '#f2c21a', '#f7efd8')), (fans, ('#1f2f7a', '#e84f1c', '#f4ead0')), (leaves, ('#f4ead0', '#1d7a3c', '#e8731c', '#5c2f16')),
    (leaves, ('#b3201c', '#f2c21a', '#1b1a1c', '#f6f2e8')), (leaves, ('#123a6a', '#6fb7e0', '#f6f2e8')), (eyes, ('#1b1a1c', '#e8731c', '#f2c21a', '#f6f2e8')),
    (eyes, ('#0f7f84', '#f6e6b4', '#b3201c')), (waves, ('#5b2a86', '#f2c21a', '#e5699a')), (waves, ('#1b4f2c', '#e8731c', '#f7e3b0')),
    (birds, ('#1f4fa3', '#f2c21a', '#f6f2e8')), (birds, ('#f0d9a0', '#8a1538', '#14284f', '#1d7a3c')), (blocks, ('#1b1a1c', '#f2b21a', '#1d7a3c', '#c3201f')),
    (blocks, ('#14284f', '#f2b21a', '#c3201f', '#f6f2e8')),
]
for k, (f, c) in enumerate(PRINTS):
    a = np.asarray(f(c, random.Random(k)).im.resize((S, S), Image.LANCZOS), np.float64) / 255
    # the wax: hairline veins where it cracked and the dye ran in, uneven dye, a little bleed at the edges
    n1, n2 = noise(k * 7 + 1, 5), noise(k * 7 + 2, 9)
    vein = np.minimum(np.abs(n1 - 0.5), np.abs(n2 - 0.5) * 1.3)
    vein = np.clip(1 - vein / 0.006, 0, 1) * (noise(k * 7 + 3, 6) > 0.45)
    g = np.array(h(c[0])) / 255
    a = a * (1 - 0.6 * vein[..., None]) + g * 0.6 * vein[..., None]
    a *= (0.9 + 0.16 * noise(k * 7 + 4, 12))[..., None]
    b = np.asarray(Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)))
    Image.fromarray(b).save(OUT / f'wax{k}.png')
# Adam's CC0 fabrics in shop colours (their own weave's light and dark kept)
PLAIN = [('jersey_melange', '#c9ccd0'), ('cotton_jersey', '#f4f2ec'), ('cotton_jersey', '#1c1c1f'), ('cotton_jersey', '#b3201c'), ('cotton_jersey', '#1f4fa3'),
         ('cotton_jersey', '#f2c21a'), ('cotton_jersey', '#e58ab0'), ('waffle_pique_cotton', '#0f7f84'), ('waffle_pique_cotton', '#e8731c'), ('crepe_satin', '#8a1538'),
         ('crepe_georgette', '#5b2a86'), ('stretch_poplin', '#a9cbe6'), ('rough_linen', '#cdbb95'), ('poly_wool_herringbone', '#3c4048')]
for k, (name, c) in enumerate(PLAIN):
    a = np.asarray(Image.open(FAB / name / 'diff.jpg').convert('RGB').resize((S, S), Image.LANCZOS), np.float64).mean(-1)
    a = a / a.mean()
    Image.fromarray((np.array(h(c))[None, None] * (0.35 + 0.65 * a[..., None])).clip(0, 255).astype(np.uint8)).save(OUT / f'plain{k}.png')
OWN = ['denim_fabric', 'denim_fabric_03', 'denim_fabric_04', 'denim_fabric_05', 'denim_fabric_06', 'denmin_fabric_02', 'gingham_check', 'fabric_pattern_05', 'floral_jacquard', 'camo_ripstop',
       'quatrefoil_jacquard_fabric', 'Fabric048', 'Fabric049', 'Fabric061', 'Fabric062', 'Fabric065', 'Fabric066', 'Fabric078', 'Fabric084', 'Fabric085']
for k, name in enumerate(OWN):
    d = FAB / (name + '.colour')
    if not (d / 'diff.jpg').exists():
        d = FAB / name
    Image.open(d / 'diff.jpg').convert('RGB').resize((S, S), Image.LANCZOS).save(OUT / f'own{k}.png')
fs = sorted(OUT.glob('*.png'), key=lambda p: (p.stem.rstrip('0123456789'), int(''.join(x for x in p.stem if x.isdigit()))))
sheet = Image.new('RGB', (10 * 200, (len(fs) + 9) // 10 * 200))
for i, p in enumerate(fs):
    sheet.paste(Image.open(p).resize((196, 196)), (i % 10 * 200, i // 10 * 200))
sheet.save(OUT.parent / 'cloth-sheet.png')
print([p.stem for p in fs])
