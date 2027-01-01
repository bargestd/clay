"""The booths' four layers (atlas.py says what lies where), from scans and our own drawings (docs/worklog/markets-booths.md),
19 Dec 2026. Scans: ambientCG, CC0 (PaintedMetal006, Metal041B, PaintedWood007A, Planks023A, Concrete034). Food: food.py.

Painted parts are kept as a grey, linear 0.214 for "as bright as round it", alpha 255; rust, dust, bare wood, ink and
pictures keep their own colour, alpha 0. Wear as the research's table has it: rust from the foot and from the screws, dust to
0.3 m, boards bare at the bottom 0.2 m.

  uv run --no-project --with numpy --with pillow --with opencv-python-headless python tools/trade/booths/tex.py"""
import math
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import AT, S, overlaps  # noqa: E402
import brand  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
D = ROOT / 'pipeline/cache/trade/booths'
SCAN = ROOT / 'pipeline/cache/textures/ambientcg'
FONT = ROOT / 'pipeline/cache/fonts'
GREY = 0.214
assert not overlaps(), overlaps()

toLin = lambda a: np.where(a <= 0.04045, a / 12.92, ((np.maximum(a, 0) + 0.055) / 1.055) ** 2.4)
toS = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
hexl = lambda c: toLin(np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
lum = lambda a: a @ np.array([0.3, 0.59, 0.11])
G = 8


def scan(name, w, h, at=(0, 0), span=(1024, 1024), turn=0, what='Color'):
    """a window of a scan (its pixels `span` from `at`, wrapping) at w x h, linear; `turn` quarters"""
    f = SCAN / name / f'{name}_1K-JPG_{what}.jpg'
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255
    a = np.rot90(a, turn)
    ys, xs = (np.arange(int(span[1])) + at[1]) % a.shape[0], (np.arange(int(span[0])) + at[0]) % a.shape[1]
    a = cv2.resize(np.ascontiguousarray(a[ys][:, xs]), (w, h), interpolation=cv2.INTER_AREA if span[0] > w else cv2.INTER_CUBIC)
    return toLin(np.clip(a, 0, 1)) if what == 'Color' else a


def noise(w, h, cell, seed, octaves=4, stretch=(1, 1)):
    """0..1, its first octave `cell` pixels across"""
    r = np.random.default_rng(seed)
    out, amp, tot = np.zeros((h, w), np.float32), 1.0, 0
    for o in range(octaves):
        cx, cy = max(1.5, cell * stretch[0] / 2 ** o), max(1.5, cell * stretch[1] / 2 ** o)
        g = r.random((int(h / cy) + 4, int(w / cx) + 4)).astype(np.float32)
        out += amp * cv2.resize(g, (int(g.shape[1] * cx), int(g.shape[0] * cy)), interpolation=cv2.INTER_CUBIC)[:h, :w]
        tot += amp
        amp *= 0.5
    out /= tot
    return np.clip((out - 0.5) * 1.7 + 0.5, 0, 1)


class Chart:
    """a chart being painted, its gutter with it: linear colour, paint mask, height in metres (for the normals), occlusion,
    roughness, metal; `m` the metres it shows"""
    def __init__(self, k, m):
        _, _, _, self.w0, self.h0 = AT[k]
        self.k, self.w, self.h = k, self.w0 + 2 * G, self.h0 + 2 * G
        self.m = m
        self.px = self.w0 / m[0]
        y, x = np.mgrid[0:self.h, 0:self.w].astype(np.float32)
        self.x, self.y = (x - G + 0.5) / self.w0 * m[0], (y - G + 0.5) / self.h0 * m[1]      # metres from the left and the top
        self.up = m[1] - self.y
        z = np.zeros((self.h, self.w), np.float32)
        self.c = np.full((self.h, self.w, 3), GREY, np.float32)
        self.a, self.ht, self.occ, self.ro, self.me = z + 1, z.copy(), z + 1, z + 0.6, z.copy()
        self.B, self.nrm = None, None

    def mix(self, t, colour, rough=None, metal=None, a=0.0):
        """colour laid over by t"""
        col = hexl(colour) if isinstance(colour, str) else colour
        self.c = self.c * (1 - t[..., None]) + col * t[..., None]
        self.a = self.a * (1 - t) + a * t
        if rough is not None:
            self.ro = self.ro * (1 - t) + rough * t
        if metal is not None:
            self.me = self.me * (1 - t) + metal * t
        return self


def rust_of(w, h, at, span):
    """a window of the rusted paint scan: its rust's field (0 paint to 1 rust, soft by distance), colour, and the paint's grain"""
    s = scan('PaintedMetal006', w, h, at, span)
    r = ss(-0.02, 0.05, s[..., 0] - s[..., 1] * 0.8)
    near = np.maximum(r, blur(r, 14) * 0.9)
    p = 1 - ss(0.1, 0.5, blur(r, 2))
    g = lum(s)
    base = blur(g * p, 30) / np.maximum(blur(p, 30), 0.05)
    grain = np.where(p > 0.5, g / np.maximum(base, 1e-4), 1)
    red = s[..., :3]
    mean = (red * r[..., None]).sum((0, 1)) / max(r.sum(), 1)
    col = np.where((r > 0.5)[..., None], red, mean)
    return r, near, col, np.clip(blur(grain, 0.6), 0.6, 1.4)


DUST = '#a8795a'


def steel(c, at, rust_foot=0.28, rust_all=0.02, dust=0.55, seed=1, span=None, fade=0.10):
    """painted sheet steel's wear, over whatever form `ht` already has"""
    w, h = c.w, c.h
    span = span or (min(1024, int(w * 1024 / 1.7 / c.px)), min(1024, int(h * 1024 / 1.7 / c.px)))
    r, near, col, grain = rust_of(w, h, at, span)
    n = noise(w, h, c.px * 0.25, seed)
    n2 = noise(w, h, c.px * 0.6, seed + 1, 3)
    fine = noise(w, h, 3, seed + 2, 2)
    streak = noise(w, h, c.px * 0.05, seed + 3, 3, (1, 14))
    c.c *= ((1 + 0.55 * (grain - 1)) * (1 + fade * (n2 - 0.5)) * (1 - 0.12 * ss(0.55, 0.95, streak)) * (1 + 0.04 * (fine - 0.5)))[..., None]
    c.ro += 0.14 * (n - 0.5) + 0.06 * (fine - 0.5)
    # rust: the scan's own flakes, let in near the foot and here and there
    zone = rust_foot * np.exp(-np.maximum(c.up, 0) / 0.16) * (0.55 + 0.9 * n) * 2.2 + rust_all * (0.5 + n2)
    t = np.clip(ss(0.96 - zone, 1.06 - zone, near) * ss(0.02, 0.08, zone), 0, 1)
    edge = np.clip(ss(0.80 - zone, 0.98 - zone, near) * ss(0.02, 0.08, zone) - t, 0, 1)
    c.c *= (1 - 0.35 * edge)[..., None]
    c.mix(t, col * (0.8 + 0.5 * fine[..., None]), 0.88, 0.1)
    c.ht = c.ht - 0.0004 * t
    # dust and splashed laterite up to 0.3 m, the finest of it higher
    d = dust * np.clip(np.exp(-np.maximum(c.up, 0) / 0.13) * (0.5 + 0.9 * n) + 0.10 * ss(0.5, 1, n2), 0, 0.75)
    c.mix(d, hexl(DUST) * (0.8 + 0.4 * fine[..., None]), 0.95, 0)
    return c


def screws(c, xs, ys, size=0.006, weep=0.10, seed=3):
    """screw heads, each with a rust ring and a weep below"""
    r = np.random.default_rng(seed)
    wob = noise(c.w, c.h, 6, seed, 2)
    for x in xs:
        for y in ys:
            e = np.hypot(c.x - x, c.y - y)
            c.ht += 0.0015 * (1 - ss(size * 0.7, size, e))
            q = r.random()
            c.mix((1 - ss(size * 0.9, size * 1.8, e)) * (0.35 + 0.5 * q), '#5d3018', 0.8, 0.2)
            L = weep * (0.3 + q)
            run = (c.y > y) * np.exp(-((c.x - x) / (size * 0.7)) ** 2) * np.clip(1 - (c.y - y) / max(L, 1e-3), 0, 1) * wob * 1.2 * q
            c.mix(np.clip(run, 0, 0.7), '#7a4a32', 0.8, 0)


def line(c, v, at, w, deep=0.002, dark=0.5):
    """a groove at `at` of field v, w metres wide"""
    g = np.exp(-((v - at) / (w / 2)) ** 2)
    c.ht -= deep * g
    c.c *= (1 - dark * g)[..., None]
    c.occ *= 1 - 0.5 * g


# ------------------------------------------------------------------ print: drawn at three times the size
K = 3


def ttf(name, px):
    f = {'anton': 'Anton-Regular.ttf', 'archivo': 'ArchivoBlack-Regular.ttf', 'alfa': 'AlfaSlabOne-Regular.ttf', 'bebas': 'BebasNeue-Regular.ttf', 'bangers': 'Bangers-Regular.ttf',
         'caveat': 'CaveatBrush-Regular.ttf', 'kalam': 'Kalam-Bold.ttf', 'marker': 'PermanentMarker-Regular.ttf', 'sans': 'PlusJakartaSans-VariableFont_wght.ttf'}[name]
    t = ImageFont.truetype(str(FONT / f), max(4, round(px)))
    if name == 'sans':
        t.set_variation_by_axes([800])
    return t


class Print:
    """a sheet in the chart's pixels; what is drawn with ground=True wears the stand's paint, the rest is ink"""
    def __init__(self, k, ground=None):
        _, _, _, self.w, self.h = AT[k]
        self.k = k
        size = ((self.w + 2 * G) * K, (self.h + 2 * G) * K)
        self.im = Image.new('RGB', size, ground or (128, 128, 128))
        self.ma = Image.new('L', size, 0 if ground else 255)
        self.d, self.e = ImageDraw.Draw(self.im), ImageDraw.Draw(self.ma)

    def q(self, pts):
        return [((x + G) * K, (y + G) * K) for x, y in pts]

    def rect(self, x0, y0, x1, y1, fill=None, r=0, line=None, w=1):
        b = [v for p in self.q([(x0, y0), (x1, y1)]) for v in p]
        self.d.rounded_rectangle(b, r * K, fill=fill or (128, 128, 128) if not line else fill, outline=line, width=round(w * K))
        if not line or fill:
            self.e.rounded_rectangle(b, r * K, fill=0 if fill else 255)
        else:
            self.e.rounded_rectangle(b, r * K, outline=0, width=round(w * K))

    def ell(self, cx, cy, rx, ry, fill):
        b = [v for p in self.q([(cx - rx, cy - ry), (cx + rx, cy + ry)]) for v in p]
        self.d.ellipse(b, fill=fill)
        self.e.ellipse(b, fill=0)

    def poly(self, pts, fill):
        self.d.polygon(self.q(pts), fill=fill)
        self.e.polygon(self.q(pts), fill=0)

    def text(self, s, x, y, px, fill, font='anton', fit=None, anchor='lm', stroke=0, edge=None, shadow=None):
        """at x, y (the letters' middle); `fit` the widest it may be"""
        t = ttf(font, px * K)
        wd = t.getlength(s) / K
        if fit and wd > fit:
            t = ttf(font, px * K * fit / wd)
        p = self.q([(x, y)])[0]
        for d, v in ((self.d, fill), (self.e, 0)):
            if shadow:
                d.text((p[0] + shadow[0] * K, p[1] + shadow[1] * K), s, font=t, fill=shadow[2] if d is self.d else 0, anchor=anchor, stroke_width=round(stroke * K))
            if stroke:
                d.text(p, s, font=t, fill=edge if d is self.d else 0, anchor=anchor, stroke_width=round(stroke * K), stroke_fill=edge if d is self.d else 0)
            d.text(p, s, font=t, fill=v, anchor=anchor)

    def shapes(self, sh, x, y, h, fill, ground):
        """the brand's outlines; a hole shows `ground` (None: the stand's paint)"""
        for d, f, g in ((self.d, fill, ground or (128, 128, 128)), (self.e, 0, 0 if ground else 255)):
            for ring, holes in sh:
                d.polygon(self.q([(x + a * h, y - b * h) for a, b in ring]), fill=f)
                for q in holes:
                    d.polygon(self.q([(x + a * h, y - b * h) for a, b in q]), fill=g)

    def logo(self, x, y, h, word, mark, ground):
        parts, w = brand.logo()
        self.shapes(parts[0][0], x, y, h, mark, ground)
        self.shapes(parts[1][0], x, y, h, word, ground)
        return w * h

    def paste(self, img, x, y, w, h):
        """a photograph (RGBA), w x h chart pixels"""
        im = img.resize((round(w * K), round(h * K)), Image.LANCZOS)
        p = self.q([(x, y)])[0]
        p = (round(p[0]), round(p[1]))
        self.im.paste(im, p, im.getchannel('A'))
        self.ma.paste(0, p, im.getchannel('A'))

    def chart(self, m, rough=0.45, worn=0.5, seed=1, dust=0.15):
        c = Chart(self.k, m)
        z = (c.w, c.h)
        # (halved in light, not in code, so thin dark letters keep their weight)
        big = toLin(np.asarray(self.im).astype(np.float32) / 255)
        c.c = np.stack([cv2.resize(big[..., i], z, interpolation=cv2.INTER_AREA) for i in range(3)], -1)
        c.a = cv2.resize(np.asarray(self.ma).astype(np.float32) / 255, z, interpolation=cv2.INTER_AREA)
        c.ro[:] = rough
        n, n2, f = noise(c.w, c.h, 60, seed), noise(c.w, c.h, 22, seed + 9), noise(c.w, c.h, 2.5, seed + 4, 2)
        streak = noise(c.w, c.h, 12, seed + 5, 3, (1, 10))
        c.c *= (1 - worn * (0.16 * ss(0.4, 0.95, n) + 0.14 * ss(0.5, 0.95, streak) + 0.05 * (f - 0.5)))[..., None]
        # sun-bleached: everything a little towards a pale grey
        c.c = c.c * (1 - 0.07 * worn) + 0.07 * worn * (GREY * c.a + 0.45 * (1 - c.a))[..., None]
        # scuffed corners and edges, where it peels
        e = np.minimum(np.minimum(c.x, c.m[0] - c.x), np.minimum(c.y, c.m[1] - c.y)) * c.px
        c.mix(np.clip(dust * (0.6 * ss(0.5, 0.9, n2) + 0.9 * np.exp(-np.maximum(e, 0) / 7) * n), 0, 0.8), DUST, 0.9)
        c.ro += 0.2 * (n - 0.5)
        return c


def photo(name):
    return Image.open(D / 'src' / f'{name}.png').convert('RGBA')


INK, RED, YEL, WHITE, TEAL, CREAM, CORAL = '#16302f', '#c4201c', '#f5c51d', '#f6f2e8', brand.TEAL, brand.CREAM, brand.CORAL
out = {}


def done(c):
    out[c.k] = c


# ================================================================== 0: metal
c = Chart('cont', (6.06, 2.59))
pitch = 0.2755                                # a container's wall: flats and valleys 36 mm deep, its pitch 0.28 m
p = np.abs(((c.x + 0.04) / pitch) % 1 - 0.5) * 2
body = ss(0.10, 0.16, c.up) * (1 - ss(2.47, 2.51, c.up)) * ss(0.11, 0.14, c.x) * (1 - ss(5.92, 5.95, c.x))
c.ht = (0.030 * ss(0.28, 0.62, p) - 0.030) * body
valley = (1 - ss(0.28, 0.62, p)) * body
c.c *= (1 - 0.17 * valley - 0.05 * np.abs(np.gradient(p, axis=1)) * 3 * body)[..., None]
c.occ *= 1 - 0.35 * valley
dent = noise(c.w, c.h, 90, 4, 2)
c.ht += 0.006 * (dent - 0.5)
steel(c, (300, 180), 0.34, 0.16, 0.55, 5, (1024, 440))
# what runs down from the top rail
run = noise(c.w, c.h, 14, 8, 3, (1, 12)) * np.exp(-np.maximum(2.5 - c.up, 0) / 0.5)
c.mix(0.5 * ss(0.45, 0.8, run), '#6b3d24', 0.85)
done(c)

c = Chart('steel', (1.65, 2.2))
c.ro[:] = 0.42
c.ht += 0.002 * noise(c.w, c.h, 160, 11, 2)
steel(c, (560, 420), 0.34, 0.012, 0.5, 12)
done(c)

c = Chart('clad', (2.4, 1.2))                 # tongue and groove: a steel sheet pressed in strips 0.1 m wide
c.ro[:] = 0.5
u = (c.x / 0.1) % 1
g = np.exp(-((np.minimum(u, 1 - u) * 0.1) / 0.006) ** 2)
c.ht -= 0.007 * g
c.c *= (1 - 0.55 * g)[..., None]
c.occ *= 1 - 0.5 * g
strip = np.random.default_rng(3).random(30)[np.clip((c.x / 0.1).astype(int) + 1, 0, 29)]
c.c *= (0.95 + 0.1 * strip)[..., None]
steel(c, (500, 60), 0.30, 0.0, 0.6, 21)
screws(c, np.arange(0.15, 2.4, 0.4), (0.06, 0.62, 1.12), 0.005, 0.10)
done(c)

c = Chart('roof', (2.6, 1.4))                 # zinc sheets, waves 76 mm, nailed at the laps
c.a[:] = 0
z = scan('Metal041B', c.w, c.h, (40, 60), (1000, 540))
rs = ss(0.02, 0.10, z[..., 0] - z[..., 2])
g = lum(z)
c.c = np.clip(g / np.maximum(blur(g, 40), 0.05), 0.7, 1.3)[..., None] * hexl('#a6abac') * (1 + 0.15 * (noise(c.w, c.h, 70, 31)[..., None] - 0.5))
c.ro[:], c.me[:] = 0.5, 0.5
lap = np.minimum(c.x % 0.684, 0.684 - c.x % 0.684)
zone = 0.30 + 0.5 * np.exp(-(lap / 0.06) ** 2) + 0.5 * np.exp(-np.maximum(c.up, 0) / 0.12) + 0.25 * noise(c.w, c.h, 50, 33)
c.mix(np.clip(rs * ss(0.25, 0.75, zone) * 1.15, 0, 1), np.where((z[..., 0] > z[..., 2] * 1.3)[..., None], z, hexl('#7a4a32')), 0.9, 0.1)
c.ht = 0.009 * np.sin(2 * np.pi * c.x / 0.076)
c.c *= (0.90 + 0.10 * np.sin(2 * np.pi * c.x / 0.076))[..., None]
c.ht += 0.003 * (c.x % 0.684 < 0.02)
c.c *= (1 - 0.4 * np.exp(-((c.x % 0.684 - 0.024) / 0.006) ** 2))[..., None]
screws(c, np.arange(0.057, 2.6, 0.228), (0.09, 0.72, 1.3), 0.007, 0.12)
done(c)

# ================================================================== 1: wood and block
def boards(k, painted, at, seed):
    """upright wawa boards about 0.3 m wide, sawn rough, nailed to two rails"""
    c = Chart(k, (2.4, 2.17))
    s = scan('PaintedWood007A', c.w, c.h, at, (1024, 930), turn=1)
    r = np.random.default_rng(seed)
    edges = np.cumsum(r.uniform(0.24, 0.33, 12))
    edges = np.concatenate([[-0.1], edges - 0.06])
    i = np.clip(np.searchsorted(edges, c.x) - 1, 0, len(edges) - 2)
    d = np.minimum(c.x - edges[i], edges[i + 1] - c.x)
    tone, warm, drop, lean = (r.random(len(edges))[i] for _ in range(4))
    g = lum(s) ** 0.8
    g = g / np.maximum(blur(g, 26), 1e-4)
    # (each board its own piece of the scan: shifted up or down by a board's own amount)
    for b in range(len(edges) - 1):
        m = i == b
        g = np.where(m, np.roll(g, int(37 * b * 1.7) % c.h, 0), g)
    g = np.clip(g, 0.45, 1.6)
    fine = noise(c.w, c.h, 3, seed, 3, (1, 16))
    blot = noise(c.w, c.h, 60, seed + 1, 4)
    grey, wawa = hexl('#8c857a'), hexl('#b3945f')
    wood = grey * (1 - 0.55 * warm[..., None] * blot[..., None]) + wawa * (0.55 * warm[..., None] * blot[..., None])
    wood = wood * (0.72 + 0.5 * tone[..., None]) * (g[..., None] ** 1.35) * (0.75 + 0.5 * fine[..., None])
    damp = np.exp(-np.maximum(c.up, 0) / 0.10) * (0.5 + noise(c.w, c.h, 40, seed + 2))
    wood *= (1 - 0.45 * np.clip(damp, 0, 1))[..., None]
    c.c, c.a[:], c.ro[:] = wood.astype(np.float32), 0, 0.88
    if painted:
        blue = s[..., 2] - s[..., 0]
        b = blue / np.maximum(blur(blue, 30), 1e-4)
        # paint stays in the grain, goes first at the foot, at the boards' edges and where hands and rain go
        keep = 1.02 - 1.1 * np.exp(-np.maximum(c.up, 0) / 0.18) * (0.6 + 0.8 * blot) - 0.45 * np.exp(-d / 0.012) - 0.40 * ss(0.62, 0.95, blot) + 0.1 * (tone - 0.5)
        t = np.clip(ss(0.35, 0.75, keep + 0.28 * (b - 1) + 0.22 * (fine - 0.5)), 0, 1)
        old = GREY * np.clip(0.55 + 0.5 * g, 0.6, 1.3) * (0.94 + 0.16 * tone) * (1 + 0.16 * (blot - 0.5))
        c.mix(t, old[..., None] * np.ones(3), 0.72, 0, a=1)
        c.ht += 0.0008 * t
    c.ht += 0.0022 * (g - 1) + 0.004 * lean * np.sin(d * 9) + 0.006 * drop + 0.0012 * fine
    gap = 1 - ss(0.002, 0.007, d)
    c.ht -= 0.014 * gap
    c.mix(gap * 0.93, '#14100c', 1, 0)
    c.occ *= 1 - 0.7 * np.exp(-(d / 0.012) ** 2)
    for y in (0.22, 1.18, 1.98):
        for b in range(len(edges) - 1):
            for x in (edges[b] + 0.05, edges[b + 1] - 0.05):
                y1 = y + r.uniform(-.015, .015)
                e = np.hypot(c.x - x, c.y - y1)
                c.mix((1 - ss(0.004, 0.007, e)) * 0.9, '#2b1c14', 0.8)
                c.mix(np.clip((c.y > y1) * np.exp(-((c.x - x) / 0.006) ** 2) * np.clip(1 - (c.y - y1) / r.uniform(0.04, 0.2), 0, 1) * 0.55, 0, 1), '#3a2a22', 0.9)
    dust = 0.5 * np.exp(-np.maximum(c.up, 0) / 0.12) * blot
    c.mix(np.clip(dust, 0, .6), DUST, 0.95)
    done(c)


boards('boards', False, (90, 50), 41)
boards('pboards', True, (400, 10), 57)


def planked(k, m, pitch, gap, tones, seed, rough, gapc='#120b07', gloss=0.0, vary=0.2):
    """horizontal boards, each its own strip of the planks' scan, stained"""
    c = Chart(k, m)
    r = np.random.default_rng(seed)
    src = scan('Planks023A', 1024, 1024)
    g = lum(src)
    g = g / np.maximum(blur(g, 60), 1e-4)
    n = int(m[1] / pitch) + 3
    c.a[:] = 0
    for b in range(-1, n):
        y0 = b * pitch
        ys = np.where((c.y[:, 0] >= y0) & (c.y[:, 0] < y0 + pitch))[0]
        if not len(ys):
            continue
        row = int(r.integers(0, 12)) * 85 + 12
        off, fl = int(r.integers(0, 1024)), r.random() < 0.5
        strip = g[np.arange(row, row + 60) % 1024][:, (np.arange(1024) + off) % 1024]
        strip = cv2.resize(strip, (c.w, len(ys)), interpolation=cv2.INTER_AREA)
        strip = strip[:, ::-1] if fl else strip
        q = r.random()
        base = hexl(tones[0]) * (1 - q) + hexl(tones[1]) * q
        edge = np.abs((c.y[ys, 0] - y0) / pitch - 0.5) * 2
        c.c[ys] = (base * (1 + vary * (r.random() - 0.5)) * np.clip(strip, 0.35, 1.7)[..., None] ** 1.9)
        c.ht[ys] = (0.004 * (1 - edge ** 6))[:, None] + 0.0012 * (strip - 1) + r.uniform(0, 0.002)
        for _ in range(int(r.integers(0, 3))):                                            # knots
            kx, ky, kr = r.uniform(0, m[0]), y0 + pitch * r.uniform(0.3, 0.7), r.uniform(0.006, 0.014)
            e = np.hypot((c.x[ys] - kx) * 0.6, c.y[ys] - ky)
            c.c[ys] *= (1 - 0.65 * (1 - ss(kr * 0.5, kr * 1.5, e)) - 0.15 * np.exp(-((e - kr * 2) / (kr * 0.4)) ** 2))[..., None]
    v = np.minimum(c.y % pitch, pitch - c.y % pitch)
    c.ro[:] = rough
    if gap:
        t = 1 - ss(gap * 0.35, gap * 0.65, v)
        c.mix(t * 0.95, gapc, 1)
        c.ht -= 0.012 * t
        c.occ *= 1 - 0.6 * np.exp(-(v / gap) ** 2)
    n1 = noise(c.w, c.h, 50, seed + 1)
    c.c *= (0.9 + 0.2 * n1)[..., None]
    c.ro += 0.15 * (n1 - 0.5)
    return c


c = planked('slats', (2.6, 2.5), 0.0962, 0.014, ('#86512c', '#bb8450'), 61, 0.46)
screws(c, (0.06, 0.9, 1.7, 2.54), np.arange(0.048, 2.5, 0.0962), 0.004, 0.0, 5)
d = 0.35 * np.exp(-np.maximum(c.up, 0) / 0.12) * (0.4 + noise(c.w, c.h, 40, 66))
c.mix(np.clip(d, 0, 0.6), DUST, 0.9)
done(c)
c = planked('plank', (2.4, 0.36), 0.18, 0.006, ('#8f7f69', '#a98f68'), 71, 0.85)
c.mix(0.35 * ss(0.5, 0.9, noise(c.w, c.h, 30, 72)), '#4a3d30', 0.8)
done(c)
c = planked('planks', (2.6, 0.6), 0.15, 0.004, ('#9c6535', '#bd8652'), 81, 0.34)
done(c)
c = Chart('ply', (1.22, 1.22))
g = lum(scan('Planks023A', c.w, c.h, (200, 95), (760, 64)))
g = blur(g / blur(g, 50), 2.2)
c.a[:] = 0
c.c = (hexl('#b98f58') * np.clip(g, 0.5, 1.5)[..., None] ** 1.2 * (0.86 + 0.28 * noise(c.w, c.h, 90, 91)[..., None])).astype(np.float32)
c.ro[:] = 0.75
done(c)
c = Chart('block', (0.46, 0.32))              # a sandcrete block: 18 inch by 9, grey, sandy, its edges crumbled
c.a[:] = 0
s = lum(scan('Concrete034', c.w, c.h, (120, 60), (300, 230)))
f, n = noise(c.w, c.h, 2.2, 95, 2), noise(c.w, c.h, 30, 96)
c.c = (hexl('#8d877c') * (0.65 + 0.35 * s / s.mean())[..., None] * (0.7 + 0.6 * f[..., None]) * (0.8 + 0.4 * n[..., None])).astype(np.float32)
c.ht = 0.003 * f
c.ro[:] = 0.96
c.mix(0.5 * np.exp(-np.maximum(c.up, 0) / 0.08) * n, DUST, 0.95)
done(c)
c = Chart('rusty', (2.4, 0.267))              # old angle iron and bars, primer worn off
c.a[:] = 0
z = scan('Metal041B', c.w, c.h, (330, 90), (640, 75))
c.c = (z * 0.55 * np.array([1.0, 0.82, 0.7])).astype(np.float32)
c.ro[:], c.me[:] = 0.82, 0.15
done(c)
c = Chart('alu', (1.6, 0.213))                # cooking pots: spun aluminium, scoured, dented, soot licking up from the foot
c.a[:] = 0
z = lum(scan('Metal041B', c.w, c.h, (40, 500), (900, 120)))
n = noise(c.w, c.h, 26, 611, stretch=(3, 1))
c.c = (np.float32(0.50) * (0.72 + 0.56 * np.clip(z / z.mean(), 0.5, 1.5) * 0.5 + 0.22 * (n - 0.5))[..., None] * np.array([1.0, 0.99, 0.96])).astype(np.float32)
c.ht += 0.0016 * blur(noise(c.w, c.h, 22, 612), 2)
c.ro[:], c.me[:] = 0.42, 0.55
c.mix(0.80 * np.exp(-np.maximum(c.up, 0) / 0.045) * (0.45 + 0.75 * noise(c.w, c.h, 18, 613)).clip(0, 1), '#1a1512', 0.85, 0.1)
done(c)
c = Chart('leaves', (0.28, 0.35))             # the waakye leaves it is wrapped in: long, folded over each other
pr = Print('leaves', '#2c3a16')
r = np.random.default_rng(99)
h = np.zeros((c.h, c.w), np.float32)
for k in range(46):
    x, y, a = r.uniform(-10, 146), r.uniform(-10, 178), r.uniform(-0.5, 0.5) + math.pi / 2
    L, W = r.uniform(80, 130), r.uniform(9, 15)
    cs, sn = math.cos(a), math.sin(a)
    side = lambda t, s: (x + cs * L * (t - .5) - sn * s * W * math.sin(math.pi * t) ** 0.8, y + sn * L * (t - .5) + cs * s * W * math.sin(math.pi * t) ** 0.8)
    T = [j / 14 for j in range(15)]
    g0 = r.uniform(0.7, 1.25)
    for s, b in ((1, 1.0), (-1, 0.82)):
        col = tuple(int(min(255, v * g0 * b)) for v in ((96, 116, 46) if k % 4 else (134, 122, 62)))
        pr.poly([side(t, s) for t in T] + [side(t, 0) for t in T[::-1]], col)
    pr.poly([side(t, 0.05) for t in T] + [side(t, -0.05) for t in T[::-1]], (168, 172, 110))
    m = Image.new('L', (c.w, c.h))
    ImageDraw.Draw(m).polygon([(a0 + G, b0 + G) for a0, b0 in [side(t, 1) for t in T] + [side(t, -1) for t in T[::-1]]], fill=255)
    m = np.asarray(m) > 0
    h[m] = 0.002 * k / 10
leaf = pr.chart((0.28, 0.35), 0.55, 0.6, 98, 0.1)
leaf.ht = blur(h, 1.2)
leaf.c *= (0.75 + 0.5 * noise(leaf.w, leaf.h, 4, 94, 3, (1, 5)) * (0.6 + 0.8 * noise(leaf.w, leaf.h, 24, 95)))[..., None]
done(leaf)

# ================================================================== 2: signs
c = Print('solar', '#b9bdbf')                 # 36 cells in an aluminium frame
W, H = 240, 320
c.rect(7, 7, W - 7, H - 7, '#0d1a33')
for i in range(6):
    for j in range(9):
        x, y = 10 + i * 36.9, 10 + j * 33.5
        c.poly([(x + 4, y), (x + 31, y), (x + 35, y + 4), (x + 35, y + 28), (x + 31, y + 32), (x + 4, y + 32), (x, y + 28), (x, y + 4)], ('#142a57', '#16306233'[:7], '#12264d')[(i * 5 + j * 3) % 3])
        for k in (0.33, 0.67):
            c.rect(x + 35 * k - 0.4, y, x + 35 * k + 0.4, y + 32, '#8f9db5')
c = c.chart((0.85, 1.0), 0.18, 0.2, 3, 0.10)
c.mix(0.16 * noise(c.w, c.h, 130, 4), '#b39a80', 0.6)
done(c)

c = Print('rates')                            # the rates board
c.rect(6, 6, 226, 314, None, 3, INK, 2)
w = c.logo(48, 48, 29, INK, CORAL, None)
c.text('CASH IN  CASH OUT  CHARGES', 116, 63, 13, INK, 'bebas', 190, 'mm')
c.rect(12, 74, 220, 92, INK)
for x, t in ((46, 'AMOUNT'), (116, 'CASH IN'), (182, 'CASH OUT')):
    c.text(t, x, 83.5, 13, CREAM, 'bebas', None, 'mm')
rows = [('1 - 50', 'FREE', '0.50'), ('51 - 100', 'FREE', '1.00'), ('101 - 250', 'FREE', '2.50'), ('251 - 500', 'FREE', '5.00'), ('501 - 750', 'FREE', '7.50'), ('751 - 1000', 'FREE', '10.00'),
        ('1001 - 2000', 'FREE', '15.00'), ('2001 - 5000', 'FREE', '20.00')]
for i, (a, b, d) in enumerate(rows):
    y = 103 + i * 19.4
    if i % 2:
        c.rect(12, y - 9.4, 220, y + 9.4, '#cfe0da')
    for x, t in ((46, a), (116, b), (182, d)):
        c.text(t, x, y, 14, INK, 'sans' if x != 116 else 'bebas', 62, 'mm')
c.rect(12, 257, 220, 284, CORAL)
c.text('SEND  .  SAVE  .  PAY BILLS', 116, 271, 16, WHITE, 'anton', 196, 'mm')
c.text('Amounts in cedis. Ask for your receipt.', 116, 297, 10, INK, 'sans', 200, 'mm')
done(c.chart((0.46, 0.63), 0.4, 0.6, 5, 0.25))

c = Print('agent')
c.rect(4, 4, 348, 108, None, 4, INK, 2)
c.logo(14, 46, 26, INK, CORAL, None)
c.text('AGENT No.', 340, 34, 22, INK, 'anton', None, 'rm')
c.text('407 158', 176, 78, 46, INK, 'archivo', 320, 'mm')
done(c.chart((0.6, 0.19), 0.4, 0.6, 7, 0.25))


def notice(k, head, rows, colr, seed, foot=None):
    c = Print(k, '#f3efe4')
    c.rect(0, 0, 136, 30, colr)
    c.text(head, 68, 15.5, 20, WHITE, 'anton', 124, 'mm')
    for i, t in enumerate(rows):
        c.text(t, 68, 46 + i * 17, 14, '#22201d', 'sans', 122, 'mm')
    if foot:
        c.rect(8, 150, 128, 168, colr)
        c.text(foot, 68, 159.5, 13, WHITE, 'bebas', 112, 'mm')
    done(c.chart((0.21, 0.297), 0.7, 0.9, seed, 0.4))


notice('notice1', 'NO ID  NO CASH', ['Bring your', 'own ID card.', 'We do not', 'send for', 'another person'], '#0d5557', 11, 'THANK YOU')
notice('notice2', 'BEWARE!', ['MoCa will never', 'ask for your PIN.', 'Do not send', 'money to a', 'stranger who', 'calls you.'], '#b3261e', 12, 'REPORT: 091')
c = Print('cico')
c.text('CASH IN', 14, 37, 50, WHITE, 'anton', 150)
c.text('CASH OUT', 338, 37, 50, WHITE, 'anton', 168, 'rm')
done(c.chart((1.0, 0.205), 0.4, 0.6, 13, 0.2))
c = Print('mcash')
c.text('mobile cash', 176, 26, 44, INK, 'sans', 300, 'mm')
done(c.chart((0.8, 0.127), 0.4, 0.5, 15, 0.15))

c = Print('joint', '#c21a17')                 # a printed vinyl: the fast food joint's front
c.poly([(0, 0), (600, 0), (600, 60), (330, 74), (0, 52)], '#f2b90f')
c.poly([(-8, 50), (330, 72), (608, 58), (608, 65), (330, 80), (-8, 59)], '#7d0f0e')
c.text("ARABA'S FAST FOOD", 18, 29, 50, '#b3130f', 'anton', 400, 'lm', 2.2, WHITE)
c.text('CHECK CHECK', 586, 30, 34, '#2a0b06', 'bangers', 160, 'rm')
for i, k in enumerate((1, 0, 2)):
    c.paste(photo(f'dish{k}'), 14 + i * 112, 88, 108, 108)
for i, t in enumerate(('FRIED RICE & CHICKEN', 'JOLLOF RICE', 'NOODLES & EGG', 'YAM CHIPS')):
    c.text(t, 362, 98 + i * 19, 18, WHITE, 'anton', 226)
c.rect(356, 170, 592, 193, '#f2b90f', 4)
c.text('Call 091 555 0162', 474, 182, 20, '#2a0b06', 'archivo', 222, 'mm')
done(c.chart((1.8, 0.6), 0.42, 0.8, 17, 0.25))

c = Print('menu', '#1d1a17')
c.rect(3, 3, 389, 149, None, 3, '#f2b90f', 2)
c.text('MENU', 196, 20, 28, '#f2b90f', 'anton', None, 'mm')
for j, col in enumerate(((('Fried rice', '25'), ('Jollof rice', '25'), ('Chicken', '15'), ('Sausage', '8'), ('Fish', '20')), (('Noodles', '18'), ('Egg', '4'), ('Yam chips', '15'), ('Shito', '2'), ('Salad', '5')))):
    for i, (a, b) in enumerate(col):
        y = 48 + i * 20.5
        c.text(a, 16 + j * 194, y, 19, WHITE, 'kalam', 120)
        c.text('₵' + b, 184 + j * 194, y, 14, '#f2b90f', 'anton', None, 'rm')   # (Bebas Neue has no cedi sign)
done(c.chart((0.9, 0.35), 0.6, 0.6, 19, 0.05))

c = Print('noodlesign', '#f3b80c')
c.poly([(0, 108), (210, 160), (600, 160), (600, 120), (300, 108)], '#c21a17')
c.poly([(0, 160), (0, 118), (170, 160)], '#1d6b2f')
c.paste(photo('dish2'), 448, 6, 148, 148)
c.text("KWAKU'S NOODLES", 16, 42, 60, '#c21a17', 'bangers', 424, 'lm', 2.5, WHITE)
c.text('special  .  egg  .  sausage  .  sardine', 18, 88, 22, '#2a1408', 'kalam', 420)
c.text('091 555 0137', 330, 137, 26, WHITE, 'anton', 200, 'lm')
done(c.chart((1.5, 0.4), 0.42, 0.8, 23, 0.25))

c = Print('waakyesign')                       # a painted board: its ground is the stand's
c.rect(5, 5, 387, 155, None, 2, '#7d0f0e', 3)
c.text('SISTER ADJOA', 196, 36, 40, '#7d0f0e', 'alfa', 350, 'mm')
c.text('SPECIAL WAAKYE', 196, 82, 48, '#1b1512', 'anton', 350, 'mm')
c.text('gari . wele . egg . fish . spaghetti', 196, 121, 22, '#7d0f0e', 'caveat', 350, 'mm')
c.text('6am - 11am', 196, 143, 15, '#1b1512', 'bebas', None, 'mm')
done(c.chart((1.0, 0.41), 0.75, 1.0, 27, 0.35))

c = Print('phone', '#1d1c1f')
c.text('091 555 0148  /  091 555 0173', 240, 28.5, 36, WHITE, 'archivo', 440, 'mm')
done(c.chart((1.6, 0.187), 0.4, 0.5, 29, 0.05))

c = Print('till', '#6b4a2c')                  # the counter seen from above: ledger, pen, two phones, a stamp pad
c.poly([(8, 12), (92, 6), (97, 104), (12, 110)], '#e8e2d0')
c.poly([(49, 9), (53, 9), (56, 107), (52, 107)], '#b9b09a')
for i in range(13):
    c.poly([(13, 22 + i * 6.6), (92, 16 + i * 6.6), (92, 16.7 + i * 6.6), (13, 22.7 + i * 6.6)], '#9db4cf')
    if i < 9:
        c.text(('Kofi M.  50', 'Ama S.  200', 'Yaw  20', 'Efua B. 110', 'Esi  35', 'Kojo  500', 'Abena 80', 'Nii T. 60', 'Akos 15')[i], 14, 20 + i * 6.6, 6.5, '#24356e', 'kalam', 34)
c.poly([(60, 60), (90, 84), (88, 87), (58, 63)], '#1f4fa3')
for x, y, s in ((104, 14, '#2f6f8f'), (132, 20, '#1b1d22')):
    c.rect(x, y, x + 22, y + 44, '#0d0d10', 3)
    c.rect(x + 2, y + 4, x + 20, y + 38, s)
c.logo(107, 34, 3.4, CREAM, CORAL, '#2f6f8f')
c.rect(108, 76, 150, 104, '#15335f', 2)
c.rect(112, 80, 146, 100, '#0a1c38', 1)
done(c.chart((0.40, 0.30), 0.5, 0.5, 31, 0.2))

c = Print('posters', '#8a8478')               # permit plate, a match, a service
c.rect(0, 0, 108, 120, '#f4f1e6')
c.rect(3, 3, 105, 117, None, 2, '#1F8A4C', 2)
logo = Image.open(ROOT / 'public/brand/chale-city.png').convert('RGBA')
logo = logo.crop(logo.getbbox())
c.paste(logo, 14, 8, 80, 80 * logo.height / logo.width)
c.text('TRADING PERMIT', 54, 54, 14, '#1b1512', 'bebas', 94, 'mm')
c.text('TS 0417 / 26', 54, 73, 18, '#b3261e', 'archivo', 94, 'mm')
c.text('Show this plate at all', 54, 92, 8, '#1b1512', 'sans', 94, 'mm')
c.text('times. Not transferable.', 54, 102, 8, '#1b1512', 'sans', 94, 'mm')
c.rect(114, 0, 222, 120, '#123a7a')
c.poly([(114, 70), (222, 40), (222, 120), (114, 120)], '#f2b90f')
c.text('BIG MATCH', 168, 18, 24, WHITE, 'anton', 98, 'mm')
c.text('LIVE HERE', 168, 42, 22, '#f2b90f', 'anton', 98, 'mm')
c.ell(168, 79, 17, 17, WHITE)
for a in range(5):
    t = a * 2 * math.pi / 5
    c.ell(168 + 11 * math.cos(t), 79 + 11 * math.sin(t), 3.6, 3.6, '#16181c')
c.ell(168, 79, 4.2, 4.2, '#16181c')
c.text('SUNDAY 4PM', 168, 108, 15, '#16181c', 'bebas', None, 'mm')
c.rect(228, 0, 336, 120, '#5b1d6e')
c.ell(282, 130, 80, 60, '#e5a21c')
c.text('ALL NIGHT', 282, 20, 24, WHITE, 'alfa', 98, 'mm')
c.text('PRAISE', 282, 46, 30, '#f4d25a', 'alfa', 98, 'mm')
c.text('FRIDAY 9PM', 282, 92, 18, '#2a0b36', 'anton', 98, 'mm')
c.text('Bring a friend', 282, 109, 12, '#2a0b36', 'caveat', 98, 'mm')
done(c.chart((0.84, 0.30), 0.7, 1.0, 33, 0.4))


def handsign(k, m, head, sub, ink, seed, font='alfa', side='#b3261e'):
    """a sign painter's board: the ground the stand's, two colours of enamel, drop shadow"""
    c = Print(k)
    w, h = AT[k][3:]
    c.rect(4, 4, w - 4, h - 4, None, 2, side, 2.5)
    if sub:
        c.text(head, w / 2, h * 0.37, h * 0.50, ink, font, w * 0.93, 'mm', 0, None, (1.6, 1.6, '#00000088'[:7]))
        c.text(sub, w / 2, h * 0.76, h * 0.27, side, 'kalam', w * 0.90, 'mm')
    else:
        c.text(head, w / 2, h * 0.50, h * 0.66, ink, font, w * 0.94, 'mm', 0, None, (1.2, 1.2, '#1b1512'))
    done(c.chart(m, 0.7, 1.0, seed, 0.35))


handsign('prov1', (2.0, 0.433), "GOD'S TIME PROVISIONS", 'drinks . bread . eggs . sachet water . toiletries', '#174a8c', 37)
handsign('prov2', (2.0, 0.367), 'NYAME NAE STORE', 'provisions and cold drinks', '#1b6b33', 39, 'anton')
handsign('shop1', (2.6, 0.325), 'BLESSED HOUR VENTURES', None, '#8a1512', 43, 'alfa', '#174a8c')
handsign('shop2', (2.6, 0.325), 'GRACE & SONS COLD STORE', None, '#12356b', 45, 'anton')

# ================================================================== 3: food and goods
BEDM = {'friedrice': (0.014, 0.6), 'jollof': (0.014, 0.5), 'waakye': (0.014, 0.6), 'stew': (0.05, 0.25), 'spag': (0.016, 0.4), 'chicken': (0.08, 0.42), 'eggs': (0.056, 0.5), 'fish': (0.05, 0.45)}


def rendered(k, m, deep, rough, gain=1.0, sat=1.0):
    """a render of ours with its normals and heights; the half texel round it grown into the gutter"""
    c = Chart(k, m)
    size = (c.w0, c.h0)
    cut = lambda im: im.crop((0, round(im.height * 0.06), im.width, round(im.height * 0.94))) if k == 'sweets' else im
    g = lambda f: cv2.copyMakeBorder(np.asarray(cut(Image.open(D / 'src' / f).convert('RGB')).resize(size, Image.LANCZOS)).astype(np.float32) / 255, G, G, G, G, cv2.BORDER_REFLECT_101)
    a = toLin(g(f'{k}.png')) * gain
    l = lum(a)[..., None]
    c.c = np.clip(l + (a - l) * sat, 0, 1).astype(np.float32)
    c.a[:] = 0
    c.nrm = g(f'{k}_n.png')[..., :2] * 2 - 1
    c.B = g(f'{k}_h.png')[..., 0]
    c.ro[:] = rough
    c.occ = 0.55 + 0.45 * c.B
    return c


for k, (deep, ro) in BEDM.items():
    done(rendered(k, (0.30, 0.30), deep, ro, 0.92, {'jollof': 0.78, 'stew': 0.8}.get(k, 0.95)))
done(rendered('fridge', (0.48, 0.96), 0.2, 0.35, 0.85, 0.9))
done(rendered('sweets', (0.85, 0.24), 0.07, 0.35, 0.9, 0.88))
for i in range(5):
    c = Chart(f'dish{i}', (0.4, 0.4))         # the sticker: a white rim, the plate, gloss
    a = photo(f'dish{i}')
    a = a.crop(a.getbbox()).resize((c.w0 - 4, c.h0 - 4), Image.LANCZOS)
    bg = Image.new('RGBA', (c.w, c.h), (238, 234, 224, 255))
    bg.alpha_composite(a, (G + 2, G + 2))
    n = noise(c.w, c.h, 40, 60 + i)
    c.c = (toLin(np.asarray(bg.convert('RGB')).astype(np.float32) / 255) * (0.94 - 0.14 * n[..., None]) * 0.97 + 0.02).astype(np.float32)
    c.a[:], c.ro[:] = 0, 0.35
    done(c)
c = Chart('husk', (0.15, 0.29))               # dried corn husk, its ribs running up, twisted at the top
c.a[:] = 0
bend = 0.007 * np.sin(c.y * 14 + 2 * noise(c.w, c.h, 60, 71))
rib = noise(c.w, c.h, 5, 72, 3, (1, 40))
fold = noise(c.w, c.h, 26, 73, 3, (1, 6))
u = np.clip((c.x + bend) * c.px, 0, c.w - 1).astype(int)
rib = np.take_along_axis(rib, u, 1)
c.c = (hexl('#a8975c') * (0.55 + 0.9 * rib[..., None]) * (0.6 + 0.8 * fold[..., None]) * (1 - 0.35 * noise(c.w, c.h, 18, 74)[..., None] * np.array([0.2, 0.5, 1.0]))).astype(np.float32)
c.mix(0.4 * ss(0.6, 0.95, noise(c.w, c.h, 30, 75)), '#6d7a3a', 0.6)
c.ht = 0.0012 * rib + 0.008 * fold
c.ro[:] = 0.62
done(c)


def carton(k, brand_, what, ground, band, ink, dish, seed):
    c = Print(k, ground)
    w, h = AT[k][3:]
    c.poly([(0, h * .62), (w, h * .42), (w, h), (0, h)], band)
    c.paste(photo(dish), w - h * 0.74, h * 0.2, h * 0.7, h * 0.7)
    c.text(brand_, 8, h * 0.25, h * 0.36, ink, 'bangers', w * 0.66, 'lm', 1.4, '#ffffff')
    c.text(what, 10, h * 0.50, h * 0.13, ink, 'anton', w * 0.44)
    c.text('40 x 70 g', 10, h * 0.80, h * 0.15, '#ffffff', 'anton')
    t = c.chart((0.40, 0.272), 0.75, 0.9, seed, 0.3)
    done(t)


carton('carton1', 'ZONGOLO', 'INSTANT NOODLES', '#f0b512', '#c21a17', '#c21a17', 'dish2', 83)
carton('carton2', 'MAWUNA', 'NOODLES CHICKEN', '#e9e2d0', '#1d7a3c', '#1d7a3c', 'dish2', 84)
c = Print('packs', '#222222')                 # four flavours' packs, side by side
for i, (b, what, g0, b0) in enumerate((('ZONGOLO', 'chicken', '#d2231d', '#f5c51d'), ('ZONGOLO', 'onion', '#1d7a3c', '#f6f2e8'), ('MAWUNA', 'shrimp', '#e8731c', '#f6f2e8'), ('MAWUNA', 'pepper', '#7b1640', '#f5c51d'))):
    x = i * 106
    c.rect(x, -8, x + 106, 144, g0)
    c.poly([(x, 60), (x + 106, 44), (x + 106, 112), (x, 124)], b0)
    c.text(b, x + 53, 28, 30, WHITE, 'bangers', 94, 'mm', 1, '#1b1512')
    c.paste(photo('dish2'), x + 24, 50, 60, 60)
    c.text(what, x + 53, 126, 17, WHITE, 'kalam', 90, 'mm')
    c.rect(x, 0, x + 106, 5, '#d9d5cb')
    c.rect(x, 131, x + 106, 136, '#d9d5cb')
t = c.chart((0.40, 0.128), 0.28, 0.5, 85, 0.1)
v = (t.x / 0.1) % 1
t.ht = 0.010 * np.sin(np.pi * np.clip(v, 0, 1)) ** 0.5 + 0.002 * noise(t.w, t.h, 12, 86)
t.c *= (1 - 0.5 * np.exp(-(np.minimum(v, 1 - v) / 0.04) ** 2) + 0.25 * np.exp(-((v - 0.3) / 0.05) ** 2))[..., None]
done(t)

# a bag of thirty sachets, seen through its clear wrap: one of the two waters sold (Kobina, 20 Dec 2026: Fire Spring and Royal
# Belvik, no other), in the hawkers' own print of it (tools/trade/hawkers/prints.py, run first)
def waterbag(k, m, nx, ny, seed, brand):
    face = Image.open(D.parent / f'hawkers/src/close_{brand}.png').convert('RGBA')
    pr = Print(k, '#cfdde3')
    w, h = AT[k][3:]
    r = np.random.default_rng(seed)
    cw, ch = w / nx, h / ny
    for j in range(ny):
        for i in range(nx):
            x, y = (i + 0.5) * cw + r.uniform(-2, 2), (j + 0.5) * ch + r.uniform(-2, 2)
            pr.rect(x - cw * .46, y - ch * .44, x + cw * .46, y + ch * .44, '#dbe7ec', 5)
            fw = min(cw * 0.86, ch * 0.86 * face.width / face.height)
            fh = fw * face.height / face.width
            pr.paste(face, x - fw / 2, y - fh / 2, fw, fh)
    t = pr.chart(m, 0.16, 0.3, seed, 0.12)
    u, v = (t.x / m[0] * nx) % 1, (t.y / m[1] * ny) % 1
    pil = (np.clip(np.sin(np.pi * np.clip(u, 0, 1)) * np.sin(np.pi * np.clip(v, 0, 1)), 0, 1)) ** 0.45
    cre = noise(t.w, t.h, 16, seed + 3, 4)
    ridge = np.abs(cre - 0.5) * 2
    t.ht = 0.022 * pil + 0.006 * (1 - ridge) ** 3
    t.c = t.c * (0.55 + 0.45 * pil)[..., None] + (0.13 * blur((1 - ridge) ** 9, 1.2))[..., None]
    t.c = t.c * np.array([0.93, 0.98, 1.0])
    t.c, t.occ = np.clip(t.c, 0, 0.9).astype(np.float32), 0.5 + 0.5 * pil
    done(t)


waterbag('bagtop', (0.46, 0.33), 4, 3, 91, 'fire')
waterbag('bagside', (0.46, 0.127), 4, 1, 93, 'fire')

c = Print('cartons', '#2a1c14')               # what is ranged on a counter: two rows of small cartons, labels out
r = np.random.default_rng(7)
NAMES = [('Osuwa', 'cabin biscuits', '#e8731c', '#1f4fa3'), ('Dokona', 'green tea', '#1d7a3c', '#f2c21a'), ('Asukra', 'cube sugar', '#1f4fa3', '#f6f2e8'), ('Selorna', 'digestive', '#5c2f16', '#f2c21a'),
         ('Fitaa', 'matches', '#c3201f', '#f2c21a'), ('Kukrana', 'mosquito coil', '#0f7f84', '#f2c21a'), ('Tantriba', 'toffees', '#8a1538', '#f7e3b0'), ('Esiwaa', 'custard', '#e0a21a', '#8a1538'),
         ('Lamptor', 'candles', '#f6f2e8', '#1f4fa3'), ('Adomila', 'bouillon', '#c3201f', '#f2c21a'), ('Nsroma', 'milk', '#f6f2e8', '#c3201f'), ('Zibbo', 'mints', '#6fb7e0', '#14284f')]
hh = []
for j in range(2):
    x = 0
    q = [NAMES[(i * 5 + j * 7) % 12] for i in range(12)]
    i = 0
    while x < 424:
        w = r.uniform(52, 76)
        b, what, g0, i0 = q[i % 12]
        top = 4 + j * 80 + r.uniform(0, 12)
        c.rect(x + 1, top, x + w - 1, 78 + j * 80, g0, 1)
        c.poly([(x + 1, top + 34), (x + w - 1, top + 24), (x + w - 1, top + 38), (x + 1, top + 48)], i0)
        c.text(b, x + w / 2, top + 16, 20, i0, ('bangers', 'alfa', 'anton')[i % 3], w - 10, 'mm')
        c.text(what, x + w / 2, top + 57, 12, i0, 'sans', w - 8, 'mm')
        hh.append((x, x + w, top, 78 + j * 80))
        x += w
        i += 1
t = c.chart((1.0, 0.377), 0.45, 0.5, 95, 0.12)
t.ht -= 0.02
for x0, x1, y0, y1 in hh:
    m = (t.x * t.px >= x0 + 1) & (t.x * t.px < x1 - 1) & (t.y * t.px >= y0) & (t.y * t.px < y1)
    t.ht[m] = r.uniform(-0.004, 0.004)
t.ht = blur(t.ht, 0.7)
t.c *= (1 - 0.35 * np.exp(-((t.y * t.px) % 80) / 8))[..., None]
done(t)

c = Print('oil', '#e8e2d2')                   # oilcloth: checks and hibiscus, the cooked food sellers' tables
for i in range(-1, 33):
    for j in range(-1, 9):
        if (i + j) % 2:
            c.rect(i * 17, j * 17, i * 17 + 17, j * 17 + 17, '#c9322b' if (i % 2) else '#d9605a')
for i in range(9):
    for j in range(2):
        x, y = 34 + i * 60 + 30 * j, 34 + j * 68
        for a in range(5):
            t = a * 2 * math.pi / 5 + i
            c.ell(x + 8 * math.cos(t), y + 8 * math.sin(t), 6.5, 6.5, '#f3c63a')
        c.ell(x, y, 4.5, 4.5, '#7d1712')
done(c.chart((1.5, 0.4), 0.4, 0.5, 97, 0.15))

# ================================================================== laid into the layers
for L in range(4):
    al = np.zeros((S, S, 4), np.float32)
    al[..., :3] = 0.2
    nm, orm = np.zeros((S, S, 3), np.float32), np.zeros((S, S, 3), np.float32)
    nm[:] = (0.5, 0.5, 1)
    orm[:] = (1, 0.8, 0)
    for k, (l, x, y, w, h) in AT.items():
        if l != L:
            continue
        c = out.pop(k)
        assert c.c.shape == (h + 2 * G, w + 2 * G, 3), k
        if c.nrm is None:
            gy, gx = np.gradient(blur(c.ht, 0.7), c.m[1] / c.h0, c.m[0] / c.w0)
            n = np.stack([-gx, gy, np.ones_like(gx)], -1)
            n /= np.linalg.norm(n, axis=-1, keepdims=True)
            xy = n[..., :2]
        else:
            xy = c.nrm
        B = c.B if c.B is not None else np.clip(1 + (c.ht - c.ht.max()) / 0.05, 0, 1)
        box = np.s_[y - G:y + h + G, x - G:x + w + G]
        al[box] = np.concatenate([toS(np.clip(c.c, 0, 1)), c.a[..., None]], -1)
        nm[box] = np.concatenate([xy * 0.5 + 0.5, B[..., None]], -1)
        orm[box] = np.stack([c.occ, c.ro, c.me], -1)
    q = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    half = lambda a: cv2.resize(a, (S // 2, S // 2), interpolation=cv2.INTER_AREA)
    Image.fromarray(q(al)).save(D / f'layer{L}_albedo.png')
    Image.fromarray(q(half(nm))).save(D / f'layer{L}_normal.png')
    Image.fromarray(q(half(orm))).save(D / f'layer{L}_orm.png')
assert not out, list(out)
print('four layers')
