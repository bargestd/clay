#!/usr/bin/env python3
"""The vehicles' interiors' sheets: a design's surfaces on one square (docs/research/car-interiors), cut out of its own pictures, straightened, and what no
picture shows made from the parts that do. Two pictures come out: colour with roughness, and relief (a normal's x and y, how shut in it is, which grain).
A design is a file: tools/npc/cabins/<id>.py, how large each surface is on its sheet (SIZES) and where each is cut from (paint). Where each surface lies is written into the
design's own numbers, src/npc/cabins/<id>.json `sheet`, read by the kit too.

Each design has its own layout: the dash as wide as the sheet, which is nearly every pixel its picture has of it, and the rest by how near it is looked at.

  pipeline/.venv/bin/python tools/npc/cabinsheet.py H1 [M1 ...] [--png | --quick]   -> public/data/v1/npc/cabin-<id>-{c,n}{,1}.ktx2 (one layer; 2,048 and 1,024)
  pipeline/.venv/bin/python tools/npc/cabinsheet.py H1 [M1 ...] --layout            -> `sheet` in src/npc/cabins/<id>.json from SIZES (then its sheets again; nothing to build)
"""
import importlib, json, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = f'{ROOT}/docs/research/car-interiors/page/img/designs/'
OUT = f'{ROOT}/public/data/v1/npc/'
NUMBERS = f'{ROOT}/src/npc/cabins/'
BASIS = f'{ROOT}/pipeline/cache/tools/basis_universal/bin/basisu'
N = 2048
NONE, FINE, CLOTH, VINYL, NAP, RIBS, TUFT = range(7)                  # the grains (the shader's: src/npc/cabinShader.ts)
# how large each surface is on the sheet (px of 2,048). `engine` and `lid` lie at one place in every design: the bay's program has them as numbers
BOTH = dict(engine=(640, 464), lid=(320, 152))


def layout(d, items):
    """each surface where it fits: the largest first, each into the corner that leaves least over (the free places kept as the largest boxes that are free)"""
    def pack(items, free, turn):
        at = {}; r = np.random.default_rng(turn)
        # (a few hundred orders are tried, each the largest first but for a little chance: one of them fits)
        for n, (w, h) in sorted(items.items(), key=lambda z: -(z[1][0] * z[1][1]) ** .5 * r.uniform(.6, 1.6) * (1 + max(z[1]) / N) if turn else -max(z[1])):
            fit = [(min(fw - w, fh - h), max(fw - w, fh - h), x, y) for x, y, fw, fh in free if fw >= w and fh >= h]
            if not fit: return None
            _, _, X, Y = min(fit); at[n] = (X, Y, w, h); new = []
            for x, y, fw, fh in free:
                if X >= x + fw or X + w <= x or Y >= y + fh or Y + h <= y: new.append((x, y, fw, fh)); continue
                if X > x: new.append((x, y, X - x, fh))
                if X + w < x + fw: new.append((X + w, y, x + fw - X - w, fh))
                if Y > y: new.append((x, y, fw, Y - y))
                if Y + h < y + fh: new.append((x, Y + h, fw, y + fh - Y - h))
            new = list(set(new)); free = [a for a in new if not any(a != b and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3] for b in new)]
        return at
    (ew, eh), (lw, lh) = BOTH['engine'], BOTH['lid']; used = (sum(w * h for w, h in items.values()) + ew * eh + lw * lh) / N / N
    at = next((q for q in (pack(items, [(0, 0, N, N - eh), (0, 0, N - ew - lw, N), (0, 0, N - ew, N - lh)], k) for k in range(4000)) if q), None)
    if not at: raise SystemExit(f'{d}: {used:.1%} of the sheet asked for, and no way found to lay it')
    print(d, f'{used:.1%} of the sheet used'); f = f'{NUMBERS}{d}.json'; t = open(f).read(); rows = ',\n'.join(f'    "{n}": {list(r)}' for n, r in at.items())
    # (only that part of the file: the rest is as it was written by hand)
    if '"sheet": {' not in t: q = json.loads(t); q['sheet'] = {}; t = json.dumps(q, ensure_ascii=False)
    i = t.index('"sheet": {'); j = t.index('}', i); open(f, 'w').write(t[:i] + '"sheet": {\n' + rows + '\n  ' + t[j:]); json.load(open(f))


def rects(d):
    (ew, eh), (lw, lh) = BOTH['engine'], BOTH['lid']
    return {'engine': (N - ew, N - eh, ew, eh), 'lid': (N - ew - lw, N - lh, lw, lh), **{n: tuple(r) for n, r in json.load(open(f'{NUMBERS}{d}.json'))['sheet'].items()}}


_pics = {}


def pic(name):
    if name not in _pics: _pics[name] = np.asarray(Image.open(f'{SRC}{name}.jpg').convert('RGB'), np.float32) / 255
    return _pics[name]


def cut(name, quad, w, h):
    """a four-cornered piece of a picture (thousandths of its width; top left, top right, bottom right, bottom left; or two corners) laid flat"""
    a = pic(name); return crisp(warp(a, a.shape[1] / 1000, quad, w, h))


def crisp(a, k=.45): return np.clip(a + k * (a - blur(a, 1.0)), 0, 1).astype(np.float32)


def between(name, rows, w, h, across=False):
    """a piece of a picture between two bent edges, laid flat: `rows` of (y, x at the left, x at the right) in thousandths of its width; `across`: (x, y at the
    top, y at the foot)"""
    a = pic(name); k = a.shape[1] / 1000; r = np.array(rows, float); v, u = np.mgrid[0:h * 2, 0:w * 2]; u = (u + .5) / (w * 2); v = (v + .5) / (h * 2); s, t = (u, v) if across else (v, u)
    m = r[0, 0] + s * (r[-1, 0] - r[0, 0]); e = [np.interp(m, r[:, 0], r[:, c]) if r[-1, 0] > r[0, 0] else np.interp(-m, -r[:, 0], r[:, c]) for c in (1, 2)]; n = e[0] + (e[1] - e[0]) * t
    x, y = (m, n) if across else (n, m)
    o = np.stack([nd.map_coordinates(a[..., c], [y * k - .5, x * k - .5], order=1, mode='nearest') for c in range(3)], -1); return o.reshape(h, 2, w, 2, 3).mean((1, 3)).astype(np.float32)


def unrolled(name, c, rim, tube, w, h):
    """a steering wheel's rim off its picture: along it from the top round one side to the foot (the other side is its mirror), across it from its outer edge over
    the front to its inner one. `c` its middle, `rim` half width, half height, how square (the kit's Wheel.rim): where the picture's own edge is not on it, the edge
    is followed. The studio's light, bright above and dark below, is taken out"""
    a = pic(name); k = a.shape[1] / 1000; A, B, e = rim; W = w * 2; u = (np.arange(W) + .5) / W
    def at(t): co, si = np.cos(t), np.sin(t); r = (np.abs(co) ** e + np.abs(si) ** e) ** (-1 / e); return r * co * A, r * si * B
    t = np.pi / 2 - u * np.pi; x, y = at(t); (x0, y0), (x1, y1) = at(t + .01), at(t - .01); l = np.hypot(x1 - x0, y1 - y0); nx, ny = -(y1 - y0) / l, (x1 - x0) / l
    g = np.where(nx * x + ny * y < 0, -1, 1); nx, ny = nx * g, ny * g
    look = lambda d, q: nd.map_coordinates(q, [(c[1] - y - ny * d) * k - .5, (c[0] + x + nx * d) * k - .5], order=1, mode='nearest')
    out = np.linspace(tube * 2.2, -tube * .5, 160)[:, None]; dark = look(out, blur(lum(a), .8)) < .62; edge = out[np.argmax(dark, 0), 0]
    even = lambda q: nd.gaussian_filter1d(nd.median_filter(q, W // 12 | 1, mode='nearest'), W / 60, mode='nearest')
    edge = even(edge); inn = edge - np.linspace(tube * .8, tube * 2.4, 120)[:, None]; pale = look(inn, blur(lum(a), .8)) > .62
    half = even(np.where(pale.any(0), (edge - np.take_along_axis(inn, np.argmax(pale, 0)[None], 0)[0]) / 2, tube)); half = np.minimum(half, tube)
    d = half * .86 * np.cos(np.pi * ((np.arange(h * 2) + .5) / (h * 2)))[:, None] + edge - half
    o = np.stack([look(d, a[..., q]) for q in range(3)], -1).reshape(h, 2, w, 2, 3).mean((1, 3))
    # (the spokes come in on its inner side: what is paler or darker than the rim itself is brought to it)
    f = np.median(o, (0, 1)); o = lum(o); m = blur(o, h * .2); return np.clip((o / (m + .02))[..., None] * (f * .6 + lum(f[None, None])[0, 0] * .4) * 1.1, 0, 1).astype(np.float32)


def without(a, box, dy=0.0, grain=(.1, .2, .4, .36), side=.012, take=None):
    """a thing painted out of a surface (its box in parts of it): run across from what is left of it to what is right of it, `dy` higher there or lower, with the
    grain of another part of it"""
    h, w = a.shape[:2]; x0, y0, x1, y1 = [round(q * s) for q, s in zip(box, (w, h, w, h))]; n = max(3, round(side * w)); W, H = x1 - x0, y1 - y0
    L, R = a[:, x0 - n:x0].mean(1), a[:, x1:x1 + n].mean(1); y, x = np.mgrid[0:H, 0:W]; t = (x + .5) / W; e = t * t * (3 - 2 * t) if take is None else np.full_like(t, take); s = dy * h      # (`take`: 0 from its left alone, 1 from its right)
    pull = lambda q, j: np.stack([np.interp(j, np.arange(h), q[:, c]) for c in range(3)], -1)
    f = pull(L, y0 + y - t * s) * (1 - e[..., None]) + pull(R, y0 + y + (1 - t) * s) * e[..., None]
    gx0, gy0, gx1, gy1 = [round(q * z) for q, z in zip(grain, (w, h, w, h))]; g = lum(a[gy0:gy1, gx0:gx1]); g = g / blur(g, 5) - 1; g = np.concatenate([g, g[:, ::-1]] * 6, 1); g = np.concatenate([g, g[::-1]] * 6, 0)[:H, :W]
    m = (step(0, .07, np.minimum(y, H - 1 - y) / H) * step(0, .04, np.minimum(x, W - 1 - x) / W))[..., None]
    o = a.copy(); o[y0:y1, x0:x1] = o[y0:y1, x0:x1] * (1 - m) + np.clip(f * (1 + g[..., None]), 0, 1) * m; return o


def toned(a, y0, y1, k=.6):
    """a dash's top as dark as its plastic is: the studio's lamp over it whitened it, and the game's sun is a light of its own. Down to `y0`, gone by `y1`"""
    return a * (1 - (1 - k) * (1 - step(y0, y1, np.linspace(0, 1, a.shape[0]))))[:, None, None]


def only(a, m, n=3):
    """what is not of a seat's own colours (`m`: how much a spot is) takes the nearest that is: a lever, a buckle, a gap to the wall"""
    m = nd.binary_dilation(nd.binary_opening(blur(m, 1.2) < .45, iterations=1), iterations=n); i = nd.distance_transform_edt(m, return_distances=False, return_indices=True); f = a[i[0], i[1]]; return np.where(m[..., None], blur(f, 2.5), a).astype(np.float32)


def like(a, m, ref):
    """a cloth's tone in one picture brought to what it is in another (`m`: where it is; the light each was drawn in is not the cloth's)"""
    m = m.astype(np.float32); g = ref / np.maximum((a * m[..., None]).sum((0, 1)) / max(m.sum(), 1), 1e-4); return np.clip(a * (1 + (g - 1) * blur(m, 1.2)[..., None]), 0, 1).astype(np.float32)


def capped(a, k=.035):
    """a seat's top edge without the head rest's foot and its shadow on it: what is just under it, turned up"""
    n = round(a.shape[0] * k); a = a.copy(); a[:n] = a[n:2 * n][::-1]; return a


def knit(c, w, h, k, seed=3):
    """one colour of cloth, seen from too far to see its threads: a fine speckle and the least of a cloud in it"""
    return np.clip(c * (1 + k * noise(w, h, .6, seed) + .3 * k * noise(w, h, 2.2, seed + 1))[..., None], .004, 1).astype(np.float32)


def even(a, y0=.8, n=.09):
    """a seat's right edge as its left is, from `y0` down: the belt's buckle beside it is not the seat's"""
    h, w = a.shape[:2]; j, k = round(y0 * h), round(n * w); a = a.copy(); a[j:, w - k:] = a[j:, :k][:, ::-1]; return a


def warp(a, k, quad, w, h):
    if a.ndim == 2: return warp(a[..., None], k, quad, w, h)[..., 0]
    if len(quad) == 2: (x0, y0), (x1, y1) = quad; quad = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    m, b = [], []
    for (u, v), (x, y) in zip([(0, 0), (1, 0), (1, 1), (0, 1)], quad):
        m += [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]]; b += [x, y]
    p = np.linalg.solve(np.array(m, float), np.array(b, float))
    # (sampled as finely as the picture allows, then brought down: no sparkle in a weave)
    s = 2
    v, u = np.mgrid[0:h * s, 0:w * s]; u = (u + .5) / (w * s); v = (v + .5) / (h * s); d = p[6] * u + p[7] * v + 1
    x, y = (p[0] * u + p[1] * v + p[2]) / d * k - .5, (p[3] * u + p[4] * v + p[5]) / d * k - .5
    o = np.stack([nd.map_coordinates(a[..., c], [y, x], order=1, mode='nearest') for c in range(a.shape[2])], -1)
    return o.reshape(h, s, w, s, -1).mean((1, 3))


def blur(a, s): return nd.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s, mode='nearest')
def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(w, h, s, seed=1): r = np.random.default_rng(seed).standard_normal((h, w)).astype(np.float32); n = nd.gaussian_filter(r, s, mode='wrap'); return n / (n.std() + 1e-6)
def hexc(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def clean(a, grow=3, thr=.72, sat=.14):
    """the studio's pale wall out of a cut-out's corners: what is pale, colourless and joined to the edge takes the nearest colour of the thing itself"""
    l = lum(a); pale = (blur(l, .8) > thr) & (np.ptp(blur(a, .8), -1) < sat)
    lab, n = nd.label(pale); edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); m = np.isin(lab, edge[edge > 0])
    if not m.any(): return a
    m = nd.binary_dilation(m, iterations=grow); i = nd.distance_transform_edt(m, return_distances=False, return_indices=True)
    f = a[i[0], i[1]]; f = np.where(m[..., None], blur(f, 2.5), a); return f.astype(np.float32)


DEEP = 300.0                                                   # how far down the bay's relief goes (mm; the shader's 0.3)


class Tall:
    """what stands up in a picture taken from over it, drawn on the picture's own lengths (thousandths of its width, two spots each): heights in millimetres over
    the bay's floor. The highest thing there wins"""
    MM = 1.63                                                 # a thousandth of an engine picture's width
    def __init__(s, floor=25.0): s.h = np.full((1500, 2000), floor, np.float32); s.paint = np.zeros((1500, 2000), np.float32)

    def mask(s, pts, soft=1.2):
        m = Image.new('L', (2000, 1500)); ImageDraw.Draw(m).polygon([(x * 2, y * 2) for x, y in pts], fill=255); return nd.gaussian_filter(np.asarray(m, np.float32) / 255, soft * 2)

    def box(s, pts, h, low=None, soft=1.2, paint=False):
        """a block (its corners; two: a rectangle), `h` high; `low`: how high it is at its foot, the front it turns to the eye running down to there"""
        if len(pts) == 2: (a, b), (c, d) = pts; pts = [(a, b), (c, b), (c, d), (a, d)]
        m = s.mask(pts, soft)
        if low is not None: y = np.arange(1500, dtype=np.float32)[:, None] / 2; lo, hi = min(p[1] for p in pts), max(p[1] for p in pts); h = h + (low - h) * np.clip((y - lo) / (hi - lo), 0, 1)
        s.h = np.maximum(s.h, m * h)
        if paint: s.paint = np.maximum(s.paint, m)

    def hole(s, pts, h): m = s.mask(pts); s.h = s.h * (1 - m) + np.minimum(s.h, h) * m

    def disc(s, x, y, r, h, dome=0.0):
        """a cap or a pot seen from over it, its middle `dome` higher than its rim"""
        v, u = np.mgrid[0:1500, 0:2000]; d = np.hypot(u / 2 - x, v / 2 - y) / r
        s.h = np.maximum(s.h, np.clip((1.06 - d) / .12, 0, 1) * (h + dome * np.sqrt(np.clip(1 - d * d, 0, 1))))

    def tube(s, pts, r, *hs):
        """a hose or a pipe along a line, `hs` its top's height from end to end"""
        p = np.array(pts, float); l = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); t = np.linspace(0, l[-1], max(2, int(l[-1] * 1.5)))
        # (its corners rounded, as a hose bends)
        x, y = [nd.gaussian_filter1d(np.interp(t, l, p[:, k]), 9, mode='nearest') for k in (0, 1)]; hh = np.interp(t, np.linspace(0, l[-1], len(hs)), hs); R = int(r * 2) + 2
        for a, b, q in zip(x, y, hh):
            i, j = int(b * 2), int(a * 2); w = np.s_[max(i - R, 0):i + R + 1, max(j - R, 0):j + R + 1]; v, u = np.mgrid[w]; d2 = (u / 2 - a) ** 2 + (v / 2 - b) ** 2
            s.h[w] = np.maximum(s.h[w], np.where(d2 < r * r, q - (r - np.sqrt(np.clip(r * r - d2, 0, None))) * s.MM, 0))


class Sheet:
    def __init__(s, name):
        s.rect = rects(name)
        s.name = name; s.rgb = np.zeros((N, N, 3), np.float32) + .2; s.ro = np.full((N, N), .8, np.float32); s.h = np.zeros((N, N), np.float32); s.ao = np.ones((N, N), np.float32); s.k = np.zeros((N, N), np.uint8); s.tall = None

    def at(s, name): return s.rect[name]

    def put(s, name, a, ro=.8, kind=FINE, h=None, sub=None, mm=1.0):
        """a surface into its place: `ro`, `kind`: numbers or maps; `h`: its relief in millimetres (none: read out of the picture, dark is deep)"""
        x, y, w, hh = s.at(name)
        if sub: x, y, w, hh = x + round(w * sub[0]), y + round(hh * sub[1]), round(w * (sub[2] - sub[0])), round(hh * (sub[3] - sub[1]))
        if a.shape[:2] != (hh, w): raise SystemExit(f'{name}: {a.shape} for {hh, w}')
        if h is None:
            l = np.log(lum(np.clip(a, .012, 1))); f = blur(l, 1.0) - blur(l, 9); h = np.clip(f, -.9, .35) * 1.6 * mm
        q = np.s_[y:y + hh, x:x + w]
        s.rgb[q] = a; s.ro[q] = ro; s.k[q] = kind; s.h[q] = h; s.ao[q] = 1

    def relief(s, name, base, h, ro=.7, kind=FINE, mm_px=1.0, sub=None, grime=0.0):
        """a surface no picture shows: its form in millimetres, lit softly from above as the pictures are, its hollows dark"""
        g = np.gradient(blur(h, .7)); shade = np.clip(1 - .55 * g[0] / mm_px, .55, 1.4)
        shut = np.clip(1 - .05 * np.maximum(0, blur(h, 7) - h) - .03 * np.maximum(0, blur(h, 22) - h), .3, 1)
        a = base * (shade * shut)[..., None]
        if grime:
            n = noise(*h.shape[::-1], 14, 5) * .5 + noise(*h.shape[::-1], 3, 6) * .5; a = a * (1 + .05 * n[..., None]) + np.array([.33, .25, .17]) * (grime * np.clip(n + .4, 0, 2) * .16)[..., None]
        s.put(name, np.clip(a, 0, 1).astype(np.float32), ro, kind, h, sub)

    def deep(s, name, a, ro, tall, full, px, mm=1.0, paint=0.0):
        """a surface that is marched through (Kit::bay): `tall`, how high each spot stands of `full` millimetres, takes the grain's place; its hollows are shut in and
        its flanks lean by it. Bare body metal is written at a roughness under 0.36: the shader gives it the vehicle's own paint"""
        l = np.log(lum(np.clip(a, .012, 1))); f = np.clip(blur(l, 1.0) - blur(l, 9), -.9, .35) * (1 - .85 * paint)
        x, y, w, h = s.at(name); q = np.s_[y:y + h, x:x + w]
        if s.tall is None: s.tall = np.zeros((N, N), np.float32); s.is_tall = np.zeros((N, N), bool)
        t = np.clip(tall + f * 5 * mm, 0, full); s.put(name, a, ro, NONE, h=f * 1.6 * mm + blur(tall, .8) / px)
        s.ao[q] = np.clip(1 - .010 * np.maximum(0, blur(tall, 5) - tall) - .006 * np.maximum(0, blur(tall, 18) - tall), .34, 1)
        s.tall[q] = t / full; s.is_tall[q] = True

    def flat(s, name): x, y, w, h = s.at(name); return w, h

    def done(s):
        """colour + roughness; relief: the way each spot leans (from its millimetres: a spot is about a millimetre), how shut in it is, its grain"""
        gy, gx = np.gradient(s.h); nx, ny = np.clip(-gx * .55, -.85, .85), np.clip(-gy * .55, -.85, .85)
        c = np.dstack([s.rgb, s.ro]); n = np.dstack([nx * .5 + .5, ny * .5 + .5, s.ao, s.k * 32 / 255 if s.tall is None else np.where(s.is_tall, s.tall, s.k * 32 / 255)])
        return [Image.fromarray((np.clip(z, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA') for z in (c, n)]


def healed(a, x0, x1, y0):
    """a stretch of a strip (from `x0` to `x1` along it, from `y0` down) drawn on from both its ends: a button that is no part of it"""
    h, w = a.shape[:2]; i, j, y = int(x0 * w), int(x1 * w), int(y0 * h); t = np.linspace(0, 1, j - i)[None, :, None]; a = a.copy()
    a[y:, i:j] = a[y:, i - 6:i].mean(1, keepdims=True) * (1 - t) + a[y:, j:j + 6].mean(1, keepdims=True) * t; return a


def wrapped(a, k=.55):
    """a rim's leather: its colour, its seam and its wear from the picture, its grain the shader's (the picture's own was cut to shreds unrolling it)"""
    m = np.median(a, (0, 1)); l = lum(a); l = blur(l, 1.1) / lum(m[None, None])[0, 0]; return np.clip(m * np.clip(1 - k + k * l, .55, 1.25)[..., None], 0, 1).astype(np.float32)


class Plan:
    """a dash's top seen from over it (no picture of ours does): `X` across it and `Y` from the glass to its lip, in millimetres; `h` its form"""
    def __init__(p, w, h, wide, deep): p.X, p.Y = np.meshgrid((np.arange(w) + .5) / w * wide, (np.arange(h) + .5) / h * deep); p.wide, p.deep = wide, deep; p.h = np.zeros((h, w), np.float32); p.dark = np.zeros((h, w), np.float32); p.e = max(wide / w, deep / h)
    def far(p, u, y, hw, hh, r=8.0, turn=0.0):
        """how far from the edge of a rounded box (under 0: in it)"""
        x, z = p.X - u * p.wide, p.Y - y; c, s = np.cos(turn), np.sin(turn); x, z = np.abs(c * x + s * z) - hw + r, np.abs(c * z - s * x) - hh + r
        return np.hypot(np.maximum(x, 0), np.maximum(z, 0)) + np.minimum(np.maximum(x, z), 0) - r
    def pit(p, d, deep, soft=3.0, dark=0.0): m = 1 - step(-soft, 0, d); p.h -= deep * m; p.dark = np.maximum(p.dark, dark * m); return m
    def groove(p, d, wide=1.6, deep=1.5): m = np.exp(-(d / max(wide, p.e * .7)) ** 2); p.h -= deep * m; p.dark = np.maximum(p.dark, .55 * m * min(1, wide / p.e))
    def slats(p, d, pitch, turn, deep=9.0):
        """an air vent: a dark slot with its blades across it"""
        m = p.pit(d, deep, 3, .88); t = (p.X * np.cos(turn) + p.Y * np.sin(turn)) / pitch % 1; b = step(.0, .16, t) * (1 - step(.42, .58, t)) * m; p.h += deep * .8 * b; p.dark = p.dark * (1 - .62 * b)
        p.h += 1.6 * np.exp(-((d - 2.5) / 2.6) ** 2)


def top(s, face, sil, form):
    """the dash's top, in the colour its face has along the lip (`sil`: how much of the face's picture is there): 1.5 m by 0.5"""
    w, h = s.flat('top'); W = face.shape[1]; lip = blur(np.median(face[3:12], 0)[None], 0)[0]; lip = np.stack([nd.gaussian_filter1d(nd.median_filter(lip[:, c], 201, mode='nearest'), 60, mode='nearest') for c in range(3)], -1)
    u = .5 + ((np.arange(w) + .5) / w - .5) * sil; c = np.stack([np.interp(u * W, np.arange(W), lip[:, k]) for k in range(3)], -1); flat = np.median(lip, 0); c = np.clip(c / flat, .88, 1.14).mean(1, keepdims=True) * flat; v = ((np.arange(h) + .5) / h)[:, None, None]
    p = Plan(w, h, 1500.0, 500.0); form(p); near = step(.55, 1, v); a = c[None] * near + flat * (1 - near); n = noise(w, h, 40, 8) * .5 + noise(w, h, 9, 9) * .5
    shut = np.clip(1 - .012 * np.maximum(0, blur(p.h, 12) - p.h), .45, 1); g = np.gradient(blur(p.h, .8)); lit = np.clip(1 - .05 * g[0], .7, 1.35)
    s.put('top', np.clip(a * 1.12 * ((1 + .006 * n) * shut * lit * (1 - p.dark))[..., None], .006, 1).astype(np.float32), .66 + .02 * n, np.where(p.dark > .5, NONE, FINE), h=p.h * .8)


def screens(a):
    """the two displays switched on: the speed and what is left in the battery before the driver, a map and what is playing in the middle. Drawn at three times its size"""
    h, w = a.shape[:2]; K = 3; im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w * K, h * K), Image.BICUBIC); d = ImageDraw.Draw(im); q = w * K / 768
    def face(n): f = ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', round(n * q)); f.set_variation_by_axes([700]); return f
    T = lambda x, y, t, n, c='#f1ece2', an='mm': d.text((x * q, y * q), t, font=face(n), fill=c, anchor=an)
    R = lambda x0, y0, x1, y1, c, r=0: d.rounded_rectangle([x0 * q, y0 * q, x1 * q, y1 * q], r * q, fill=c)
    warm, cold, dim, green = '#ff9a4a', '#8fb8d8', '#8d9299', '#7fd6a0'
    # before the driver: the speed, the gear, the battery, the way it is used
    R(18, 20, 328, 134, '#0a0d11', 8); T(172, 68, '0', 58); T(172, 104, 'km/h', 12, dim)
    for k, g in enumerate('PRND'): T(142 + 20 * k, 122, g, 11 if g != 'P' else 14, warm if g == 'P' else '#5a6068')
    d.arc([34 * q, 36 * q, 112 * q, 114 * q], 130, 410, fill='#262c33', width=round(6 * q)); d.arc([34 * q, 36 * q, 112 * q, 114 * q], 130, 130 + 280 * .72, fill=green, width=round(6 * q)); T(73, 72, '72%', 18); T(73, 92, '318 km', 10, dim)
    d.arc([232 * q, 36 * q, 310 * q, 114 * q], 130, 410, fill='#262c33', width=round(6 * q)); d.arc([232 * q, 36 * q, 310 * q, 114 * q], 130, 168, fill=cold, width=round(6 * q)); T(271, 72, '31\u00b0', 18); T(271, 92, 'outside', 10, dim)
    # in the middle: the map with its way on it, what is next; what is playing
    R(413, 20, 749, 134, '#141b20', 8); big = Image.new('RGB', im.size); m = ImageDraw.Draw(big); m.rectangle([0, 0, *im.size], fill='#18222a'); P = lambda pts: [(x * q, y * q) for x, y in pts]
    m.polygon(P([(413, 118), (470, 112), (530, 124), (610, 120), (610, 140), (413, 140)]), fill='#143243')
    for pts, c, ww in (([(413, 44), (470, 52), (540, 40), (612, 30)], '#34424d', 5), ([(440, 20), (452, 60), (446, 100), (470, 134)], '#34424d', 5), ([(413, 88), (480, 84), (560, 92), (612, 78)], '#34424d', 5), ([(520, 20), (512, 60), (530, 96), (524, 134)], '#34424d', 5), ([(575, 20), (580, 70), (566, 120)], '#2a363f', 3), ([(413, 66), (500, 70), (612, 56)], '#2a363f', 3), ([(480, 20), (486, 84), (490, 120)], '#2a363f', 3), ([(540, 60), (600, 104)], '#2a363f', 3)): m.line(P(pts), fill=c, width=round(ww * q), joint='curve')
    m.line(P([(470, 134), (446, 100), (449, 86), (480, 84), (518, 87), (512, 60), (516, 42), (540, 40), (590, 33)]), fill='#ff8a3a', width=round(4.5 * q), joint='curve'); m.ellipse([464 * q, 126 * q, 476 * q, 138 * q], fill='#ffffff')
    k = Image.new('L', im.size); ImageDraw.Draw(k).rounded_rectangle([417 * q, 24 * q, 608 * q, 130 * q], 6 * q, fill=255); im.paste(big, (0, 0), k)
    R(424, 30, 498, 50, '#0c1114', 5); m = d; d.polygon(P([(432, 44), (432, 37), (437, 37), (437, 33.5), (444, 39), (437, 44.5), (437, 41), (435, 41), (435, 44)]), fill=warm); T(450, 40, '350 m', 10.5, an='lm')
    T(622, 36, '14:20', 15, an='lm'); T(742, 36, '31\u00b0', 12, dim, 'rm'); R(618, 52, 744, 128, '#1d252c', 6); R(624, 58, 656, 90, warm, 4); R(632, 66, 648, 82, '#7a3a12', 8); T(664, 67, 'Highlife', 11.5, an='lm'); T(664, 82, '90.5 FM', 10, dim, 'lm')
    R(626, 99, 738, 101.5, '#3a444d', 1); R(626, 99, 690, 101.5, warm, 1)
    d.polygon(P([(677, 109), (677, 121), (687, 115)]), fill='#f1ece2'); d.polygon(P([(652, 109), (652, 121), (643, 115)]), fill=dim); d.polygon(P([(712, 109), (712, 121), (721, 115)]), fill=dim)
    return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


# plain colours in cells (the kit's `plain`: two across, eight down), each with its grain and shine
def swatches(s, cells):
    x, y, w, h = s.at('plain')
    for i, (col, ro, kind) in enumerate(cells):
        cw, ch = w // 2, h // 8; q = np.s_[y + (i // 2) * ch:y + (i // 2) * ch + ch, x + (i % 2) * cw:x + (i % 2) * cw + cw]
        s.rgb[q] = hexc(col) if isinstance(col, str) else col; s.ro[q] = ro; s.k[q] = kind; s.h[q] = 0


def engine(s, name, quad, t, ro, bare=None):
    """under the bonnet: the picture from over it and what stands up in it; the wings, towers and rails are the vehicle's own metal"""
    w, h = s.flat('engine'); a = cut(name, quad, w, h); a = a if bare is None else a * (1 - bare(a)[..., None]) + np.minimum(lum(a) * 1.25, .8)[..., None] * bare(a)[..., None]; tall = warp(t.h, 2, quad, w, h); p = warp(t.paint, 2, quad, w, h)
    # (what lies over them, a hose or a bolt, is dark or has a colour of its own)
    p = p * step(.42, .56, blur(lum(a), 1)) * (1 - step(.2, .34, np.ptp(blur(a, 1), -1)))
    # (and its own shine is taken out: the light in the game gives it one)
    k = p[..., None]; a = a * (1 - k) + k * (.55 * np.minimum(blur(a, 7), .72) + .45 * np.minimum(a, .72))
    s.deep('engine', a.astype(np.float32), ro + (.25 - ro) * step(.35, .65, p), tall, DEEP, 1.95, paint=p)


def lid(s, mat):
    """the bonnet's back (22 mm deep): a pressed frame round the edge and ribs across it, pockets between; a sound mat clipped in the middle (`mat`) or bare. Its
    left is the nose, its top the car's middle: one half, the other is its mirror"""
    w, h = s.flat('lid'); x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); X, Y = x * 1.04, y * .72      # (metres)
    r = lambda d, half, e=.012: 1 - step(half - e, half + e, np.abs(d))
    edge = np.minimum.reduce([X, 1.04 - X, .72 - Y]); frame = 1 - step(.085, .115, edge); lip = r(edge - .012, .008, .004)
    ribs = np.maximum.reduce([frame, r(Y, .035), r((Y - .10 - (X - .1) * .56) * .87, .03), r((Y - .62 + (X - .1) * .50) * .89, .026) * step(.3, .36, X), r(X - .52, .028) * (1 - step(.5, .56, Y))])
    f = 3 + 15 * ribs + 4 * lip
    hole = np.maximum.reduce([1 - step(.013, .019, np.hypot(X - a, Y - b)) for a, b in ((.14, .055), (.88, .055), (.05, .25), (.05, .50), (.52, .30), (.99, .22), (.99, .46), (.30, .665), (.74, .665))])
    f = f * (1 - hole) + 1 * hole; c = np.full((h, w), .86, np.float32) * (1 - .9 * hole); ro = np.full((h, w), .25, np.float32)
    if mat:
        d = np.minimum.reduce([X - .17, .93 - X, .52 - Y - .10 * step(.5, .1, X)]); m = step(-.014, .010, d); mc, mr = step(-.022, -.006, d), step(-.004, .010, d)
        q = 11 + 5 * step(0, .03, d) - 3.5 * (1 - np.minimum(1, np.minimum(np.abs((X * 7.5) % 1 - .5), np.abs((Y * 7.5) % 1 - .5)) / .09)) * step(.02, .05, d) + .5 * noise(w, h, 1.2, 9)
        clip = np.maximum.reduce([1 - step(.012, .016, np.hypot(X - a, Y - b)) for a, b in ((.22, .10), (.22, .30), (.55, .47), (.88, .12), (.88, .42), (.55, .12))])
        f = f * (1 - m) + np.maximum(q, f * .4 + 8) * m + 2.5 * clip * m; c = c * (1 - mc) + (.24 + .010 * noise(w, h, 1.0, 4) - .12 * clip - .05 * (1 - step(0, .03, d))) * mc; ro = ro * (1 - mr) + .93 * mr      # (its colour turns before it stops being paint: no pale rim)
        a = np.repeat(c[..., None], 3, 2)
    else:
        # (bare, and as old as the car: dust in the pockets, rust round the holes)
        n = np.clip(noise(w, h, 9, 3) * .5 + noise(w, h, 2.5, 7) * .5 + .3, 0, 2); dust = (1 - ribs) * .5 + .12 * n; a = c[..., None] * (1 - np.array([.10, .16, .26]) * dust[..., None])
        rust = np.clip(blur(hole, 3.5) - hole, 0, 1) * n; a = a * (1 - np.array([.35, .62, .8]) * np.clip(rust * 1.6, 0, .9)[..., None])
    shut = np.clip(1 - .045 * np.maximum(0, blur(f, 6) - f), .5, 1); a = (a * shut[..., None]).astype(np.float32)
    s.deep('lid', np.clip(a, .01, 1), ro, f.astype(np.float32), 22.0, 3.3, mm=.15)


def main():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/cabins')
    want = [a for a in sys.argv[1:] if not a.startswith('-')]
    if not want: raise SystemExit('which designs?')
    made = {d: importlib.import_module(d) for d in want}
    if '--layout' in sys.argv:
        for d, m in made.items(): layout(d, m.SIZES)
        return
    tmp = os.environ.get('CABIN_TMP') or f'{ROOT}/pipeline/cache/cabin'; os.makedirs(tmp, exist_ok=True)
    for d, m in made.items():
        for im, k in zip(m.paint().done(), 'cn'): im.save(f'{tmp}/{d}-{k}.png')
        print(d, 'painted')
    if '--png' in sys.argv: return
    # (--quick: both sizes encoded roughly, in seconds, while a surface is being worked on)
    quick = '--quick' in sys.argv; jobs = []
    for d in want:
        for k in 'cn':
            for z, tag in ((2048, ''), (1024, '1')):
                f = f'{tmp}/{d}-{k}-{z}.png'; Image.open(f'{tmp}/{d}-{k}.png').resize((z, z), Image.BOX).save(f); out = f'cabin-{d}-{k}{tag}.ktx2'
                jobs.append((out, subprocess.Popen([BASIS, '-ktx2', '-mipmap', '-uastc', *(['-uastc_level', '0'] if quick else ['-uastc_level', '2', '-uastc_rdo_l', '.5']), '-tex_type', '2darray', *(['-linear'] if k == 'n' else []), '-output_file', OUT + out, '-file', f], stdout=subprocess.DEVNULL)))
    for f, p in jobs:
        if p.wait(): raise SystemExit(f'{f}: basisu failed')
        print(f, os.path.getsize(OUT + f) >> 10, 'KB')


# (a design's file takes everything here by `from cabinsheet import *`: the one module, not this script and a second of it)
if __name__ == '__main__':
    import cabinsheet; cabinsheet.main()
