"""The close level of the goods (20 Dec 2026; docs/worklog/markets-hawkers.md): what is within arm's reach of the player,
on High and Ultra only. Kobina: "the bottles don't look like bottles ... the sachet water is not correct ... looks flat ...
the bofrot very close doesn't look like a ball. and the texture is flat. not the roughness of the original".

Each piece is two meshes: what is solid (caps, basins, bofrot, nkate cake: drawn as the near level is, from this level's own
pictures) and what is clear (a drink in its bottle, water in its film: src/render/tradeClose.ts), its triangles in the order
they are to be blended: the lowest first.

  uv run --no-project --with numpy --with pillow python tools/trade/hawkers/close.py [--no-atlas]

Written to pipeline/cache/trade/hawkers/close/: layer<k>_{albedo,normal,orm}.png, <piece>.npz, pieces.json (tools/trade/pack.py).

Layers: 0 labels (alpha: ink, the rest is bare plastic), the bottles' pressed rings and grooves, caps, timber; 1 the sachets'
prints (alpha: ink) with the film's creases, nkate cake; 2 bofrot; 3 beads of water: normals, height; red when each comes as
it gets colder, green frost, blue the tracks that have run.

A clear vertex: (layer, what + 2 x its own random number, thickness in 0.1 m / 255, how cloudy), (what light is left after 5 cm
of it, how open it lies 0..127 + 128 where there is no drink behind the plastic), and its place on the wet skin in beads' tiles."""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import bottles as bt  # noqa: E402
import hawkers as hk  # noqa: E402
from common import PLAIN, TEX, Mesh  # noqa: E402
from hawkers import blur, deep, fit, flat_light, frame, opened, pile, to_lin, to_srgb, unit  # noqa: E402

D = hk.D / 'close'
S, G = 1024, 8
BEADS = 0.24                                            # metres a tile of beads
BALL_T = 2.35                                           # a bofrot picture reaches this far from its middle (radians)
NK = 5.0                                                # nkate cake: pixels a mm


# ------------------------------------------------------------------ noise
def lattice(p, seed):
    q = p.astype(np.int64)
    h = (q[..., 0] * 73856093) ^ (q[..., 1] * 19349663) ^ (q[..., 2] * 83492791) ^ (seed * 1274126177)
    h = (h ^ (h >> 13)) * 1103515245 & 0x7fffffff
    return ((h ^ (h >> 11)) & 0xffff) / 65535.0


def noise(p, seed=0):
    """smooth value noise in space, -1..1"""
    i = np.floor(p)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    o = 0
    for k in range(8):
        c = np.array([k & 1, k >> 1 & 1, k >> 2 & 1])
        o = o + lattice(i + c, seed) * np.prod(np.where(c, f, 1 - f), -1)
    return o * 2 - 1


def fbm(p, seed=0, o=4, g=0.5):
    a, s, t = 1.0, 0, 0
    for k in range(o):
        s = s + a * noise(p * 2.0 ** k + 17.3 * k, seed + k)
        t += a
        a *= g
    return s / t


def cells(p, seed):
    """the nearest of points strewn one a cell: how far, and its own random number"""
    i = np.floor(p)
    best, own = np.full(p.shape[:-1], 9.0), np.zeros(p.shape[:-1])
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                q = i + [a, b, c]
                at = q + np.stack([lattice(q, seed + k) for k in range(3)], -1)
                d = np.linalg.norm(p - at, axis=-1)
                on = d < best
                best, own = np.where(on, d, best), np.where(on, lattice(q, seed + 7), own)
    return best, own


def slopes(h, px):
    """a height (mm) as a picture's normal; `px` pixels a mm"""
    gy, gx = np.gradient(h * px)
    n = 1 / np.sqrt(1 + gx * gx + gy * gy)
    return np.stack([0.5 - 0.5 * gx * n, 0.5 + 0.5 * gy * n], -1)


# ------------------------------------------------------------------ the pictures
class Sheet:
    """one layer: charts laid in rows"""
    def __init__(self, k):
        self.k, self.x, self.y, self.row = k, 0, 0, 0
        self.col, self.a = np.zeros((S, S, 3)), np.zeros((S, S))
        self.nrm, self.h = np.full((S, S, 2), 0.5), np.ones((S, S))
        self.orm = np.tile(np.array([1, 0.5, 0.0]), (S, S, 1))

    def put(self, name, col, nrm=None, rough=0.5, occ=1.0, a=0.0, wrap=False):
        h, w = col.shape[:2]
        if self.x + w + 2 * G > S:
            self.x, self.y, self.row = 0, self.y + self.row, 0
        assert self.y + h + 2 * G <= S, f'{name}: layer {self.k} is full'
        sl = np.s_[self.y:self.y + h + 2 * G, self.x:self.x + w + 2 * G]
        def pad(q):
            q = np.pad(q, ((0, 0), (G, G)) + ((0, 0),) * (q.ndim - 2), 'wrap' if wrap else 'edge')
            return np.pad(q, ((G, G), (0, 0)) + ((0, 0),) * (q.ndim - 2), 'edge')
        full = lambda q: pad(np.broadcast_to(q, (h, w)))
        self.col[sl], self.a[sl] = pad(col[..., :3]), full(a)
        if nrm is not None:
            self.nrm[sl] = pad(nrm)
        self.orm[sl] = np.stack([full(occ), full(rough), full(0.0)], -1)
        AT[name] = (self.k, (self.x + G) / S, (self.y + G) / S, (self.x + G + w) / S, (self.y + G + h) / S)
        self.x, self.row = self.x + w + 2 * G, max(self.row, h + 2 * G)

    def save(self):
        px = lambda q: np.round(np.clip(q, 0, 1) * 255).astype(np.uint8)
        Image.fromarray(px(np.dstack([self.col, self.a]))).save(D / f'layer{self.k}_albedo.png')
        Image.fromarray(px(np.dstack([self.nrm, self.h]))).save(D / f'layer{self.k}_normal.png')
        Image.fromarray(px(self.orm)).save(D / f'layer{self.k}_orm.png')


AT = {}


def inked(im, w, h):
    """a print at a size: its ink run out under its edges, so no dark line shows where it thins"""
    a = np.asarray(im.convert('RGBA')).astype(np.float64) / 255
    al, c = a[..., 3], a[..., :3] * a[..., 3:]
    small = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((w, h), Image.LANCZOS)).astype(np.float64)
    al = np.clip(small(al), 0, 1)
    c = np.stack([small(c[..., k]) for k in range(3)], -1)
    fill, fa = c.copy(), al.copy()
    for r in (1, 2, 4, 8, 16, 32):
        bc, ba = blur(fill, r), blur(fa, r)
        on = fa < 0.02
        fill[on], fa[on] = bc[on], ba[on]
    return np.clip(fill / np.maximum(fa, 1e-4)[..., None], 0, 1), al


def labels():
    L, px = Sheet(0), 4.8
    src = hk.D / 'src'
    for n in ('sika', 'sobolo', 'citro', 'water', 'asase', 'kola'):
        im = Image.open(src / f'close_{n}.png')
        im = im.crop((0, 0, im.width // 2, im.height))
        c, a = inked(im, 494, round(im.height / 10 * px))
        L.put(n, c, None, 0.3, a=a)
    # the plastic's own shape: one side of a bottle wide, its whole height: what its rings and grooves do to the light
    for n in bt.NAMES:
        top, H = bt.B[n]['key'][-1][0], 204
        y = np.linspace(top, 0, H)[:, None]
        u = (np.arange(32) + 0.5)[None] / 32
        wide = 2 * math.pi * 0.031 / SIDES
        d = -bt.dent(n, np.repeat(y, 32, 1), np.repeat(u, H, 0))
        gy = np.gradient(d, axis=0) / (top / H)
        gx = (np.roll(d, -1, 1) - np.roll(d, 1, 1)) / (2 * wide / 32)
        q = 1 / np.sqrt(1 + gx * gx + gy * gy)
        L.put('wall-' + n, np.ones((H, 32, 3)), np.stack([0.5 - 0.5 * gx * q, 0.5 + 0.5 * gy * q], -1), wrap=True)
    # a cap: its knurls, one a side and a half; its top
    u = (np.arange(48) + 0.5) / 48
    k = np.clip(1.6 * np.cos(u * 2 * math.pi * 3), -1, 1)
    n = np.zeros((48, 48, 2)) + 0.5
    n[8:, :, 0] = 0.5 - 0.5 * 0.62 * np.gradient(k) / np.abs(np.gradient(k)).max()
    c = np.repeat((0.80 + 0.20 * np.clip(k, -0.2, 1))[None, :, None], 48, 0).repeat(3, 2)
    L.put('knurl', to_srgb(c), n, 0.42, wrap=True)
    yy, xx = np.mgrid[-1:1:128j, -1:1:128j]
    r = np.hypot(xx, yy)
    h = 0.35 * (np.clip((r - 0.80) * 14, 0, 1) - np.clip((r - 0.93) * 14, 0, 1)) + 0.12 * (np.abs(r - 0.55) < 0.03)
    L.put('captop', np.full((128, 128, 3), 0.97), slopes(blur(h, 1.2), 4.3), 0.4)
    im = hk.glb_image(hk.REF / 'market_stock.glb', 0)
    for k, (a, b, wide) in enumerate((((52, 88), (135, 332), 40), ((512, 226), (706, 122), 40))):
        c = to_lin(hk.strip(im, a, b, wide, 230, 40))
        c = flat_light(c, 24, 0.5)
        lum = c.mean(-1, keepdims=True)
        c = to_srgb(np.clip((lum / np.median(lum)) ** 0.8 * np.array([0.50, 0.335, 0.175]), 0, 1))
        L.put(f'wood{k}', c, hk.bumps(c.mean(-1), 4), 0.75)
    L.save()


def creases(w, h, seed):
    """the height of a sachet's film (mm): drawn tight over the water in its middle, gathered at its two seals, pulled from its
    corners"""
    y, x = np.mgrid[0:1:h * 1j, 0:1:w * 1j]
    p = lambda a, b: np.stack([x * a, y * b, np.full_like(x, seed * 3.7)], -1)
    out = 0.9 * fbm(p(3.2, 3.2), seed, 3)
    for s in (0, 1):
        q = y if s == 0 else 1 - y
        g = np.exp(-np.maximum(q - 0.05, 0) / 0.13)
        wob = x * 17 + 1.3 * fbm(p(2, 5), seed + 5 + s, 2) + 2.5 * (x - 0.5) * q
        ridge = np.abs(noise(np.stack([wob, q * 2.2, np.full_like(x, seed + 9.5 * s)], -1), seed + s))
        out += 2.3 * g * (1 - ridge) ** 3
    for cx, cy in ((0, 0), (1, 0), (0, 1), (1, 1)):
        dx, dy = np.abs(x - cx), np.abs(y - cy)
        r, a = np.hypot(dx, dy), np.arctan2(dy, dx + 1e-6)
        out += 2.6 * np.exp(-r / 0.17) * np.abs(np.sin(a * 5.5 + seed + 2.2 * noise(p(4, 4), seed + 11))) ** 3
    side = np.minimum(x, 1 - x)
    out += 0.7 * np.exp(-side / 0.06) * noise(p(3, 26), seed + 21)
    seal = np.minimum(y, 1 - y) * 150 < 6.5
    crimp = 0.16 * np.sign(np.sin(y * 150 / 1.15 * 2 * math.pi))
    out = blur(out, 1.2)
    return np.where(seal, crimp + 0.5 * noise(p(9, 1), seed + 30), out)


CHIP = [np.array(c) for c in ((0.60, 0.335, 0.115), (0.52, 0.255, 0.075), (0.43, 0.185, 0.045), (0.68, 0.43, 0.18))]


def nuts(wmm, hmm, seed, cut):
    """crushed groundnuts set in caramel (`cut`: the broken edge, dry, more nut than sugar): colour, height (mm), gloss"""
    g = np.random.default_rng(seed)
    w, h = round(wmm * NK), round(hmm * NK)
    yy, xx = np.mgrid[0:h, 0:w]
    p = np.stack([xx / NK / 9, yy / NK / 9, np.full((h, w), seed * 1.9)], -1)
    soft = fbm(p, seed, 4)
    base = np.array([0.30, 0.100, 0.0135]) * (1 + 0.45 * soft[..., None])
    top = 0.55 * soft + 0.10 * fbm(p * 6, seed + 3, 2)
    rough = np.full((h, w), 0.17 if not cut else 0.55) + 0.06 * fbm(p * 5, seed + 4, 2)
    n = int(wmm * hmm * (0.62 if not cut else 1.3))
    size = np.sort(np.clip(g.lognormal(0.05, 0.52, n), 0.45, 3.4))
    for k in range(n):
        a = size[k]
        x, y = g.random() * w, g.random() * h
        r = int(a * NK * 1.4) + 2
        x0, x1, y0, y1 = max(0, int(x) - r), min(w, int(x) + r), max(0, int(y) - r), min(h, int(y) + r)
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        u, v = (xx[y0:y1, x0:x1] - x) / NK / a, (yy[y0:y1, x0:x1] - y) / NK / a
        # (a crushed nut: a few flat breaks round a lump, one side often its own round back)
        f = np.hypot(u, v) * 0.9
        for e in range(5):
            t = g.random() * 2 * math.pi
            f = np.maximum(f, (u * math.cos(t) + v * math.sin(t)) / g.uniform(0.45, 0.95))
        t = g.random() * 2 * math.pi
        lump = np.clip((1 - f) * 2.6, 0, 1) ** 0.6 * (1 + 0.35 * (u * math.cos(t) + v * math.sin(t)))
        here = top[y0:y1, x0:x1]
        hh = np.median(here) - 0.10 + lump * a * g.uniform(0.22, 0.42) * (1.35 if cut else 1)
        on = (f < 1) & (hh > here - 0.05)
        if not on.any():
            continue
        coat = g.uniform(0.25, 0.95) if not cut else g.uniform(0.0, 0.45)
        c = CHIP[int(g.integers(4))] * g.uniform(0.8, 1.15)
        c = c * (1 - coat * 0.62) + np.array([0.40, 0.150, 0.022]) * coat * 0.62
        edge = np.clip((1 - f) * 5, 0, 1)
        m = (on * np.clip((1 - f) * a * NK * 0.8, 0, 1))[..., None]
        base[y0:y1, x0:x1] = base[y0:y1, x0:x1] * (1 - m) + c * (0.72 + 0.28 * edge[..., None]) * m
        top[y0:y1, x0:x1] = np.where(on, np.maximum(here, hh), here)
        rough[y0:y1, x0:x1] = rough[y0:y1, x0:x1] * (1 - m[..., 0]) + ((0.22 + 0.42 * (1 - coat)) if not cut else 0.72) * m[..., 0]
    low = blur(top, 5)
    occ = np.clip(1 + 1.1 * (top - low), 0.45, 1)
    return to_srgb(np.clip(base * (0.6 + 0.4 * occ[..., None]), 0, 1)), top, np.clip(rough, 0.1, 0.9), occ


def film():
    L = Sheet(1)
    for k, n in enumerate(('belvik', 'fire')):
        c, a = inked(Image.open(hk.D / 'src' / f'close_{n}.png'), 496, 551)
        L.put(n, c, slopes(creases(496, 551, 3 + k), 496 / 135), 0.2, a=a)
    c, h, r, o = nuts(200.8, 74, 5, False)
    L.put('nkate', c, slopes(blur(h, 0.7), NK), r, o)
    np.save(D / 'nkate.npy', blur(h, 3))
    c, h, r, o = nuts(200.8, 10.6, 6, True)
    L.put('nkate-edge', c, slopes(blur(h, 0.7), NK), r, o)
    L.save()


def crust(d, k):
    """a bofrot's skin by direction: how far its big lumps stand out (of its radius), its small relief (mm), and where it
    tore open as it swelled in the oil"""
    q = d + 0.12 * np.stack([noise(d * 3 + 5 * j, 40 + k + j) for j in range(3)], -1)
    big = 0.050 * fbm(d * 1.5 + k * 3.1, 50 + k, 2) + 0.020 * fbm(d * 4.1 + k, 60 + k, 2)
    # (the seam: part of a circle round it, crusted up along its lips, its floor sunk)
    ax = unit(np.array([(0.75, 0.50, 0.35), (-0.45, 0.62, 0.62), (0.30, -0.35, 0.85)][k]))
    way = unit(np.cross(ax, [0.2, 1.0, 0.1]))
    off = (q @ ax) - 0.10 + 0.05 * noise(d * 5, 70 + k)
    along = np.clip((q @ way) * 2.2 + 0.2, 0, 1)
    along = along * along * (3 - 2 * along)
    # (no two lengths of it alike: wide here, closed there, its lips ragged; an even one reads as a vein drawn on the ball)
    gape = np.clip(0.55 + 1.1 * noise(d * 3.7, 170 + k), 0.0, 1.2)
    ragged = noise(d * 13, 180 + k) * 0.030 + noise(d * 29, 190 + k) * 0.014
    lips = along * gape * np.exp(-((np.abs(off + ragged) - 0.095 * gape) / 0.060) ** 2) * np.clip(0.6 + 0.9 * noise(d * 9, 200 + k), 0, 1)
    floor = along * gape * np.exp(-((off + ragged) / (0.030 + 0.065 * gape)) ** 2)
    big = big + 0.022 * lips - 0.018 * floor
    # (skin that drew in as it cooled: shallow folds; blisters; pin holes; crumbs fried on)
    fold = (1 - np.abs(fbm(q * 5.5, 80 + k, 3))) ** 5
    b, own = cells(q * 8.5, 90 + k)
    blister = np.where(own < 0.42, np.clip(1 - b / (0.20 + 0.55 * own), 0, 1), 0) ** 0.75
    p, pin = cells(q * 21, 100 + k)
    hole = np.where(pin < 0.30, np.clip(1 - p / 0.30, 0, 1), 0)
    c, cr = cells(q * 30, 110 + k)
    crumb = np.where(cr < 0.10 + 0.75 * (lips + 0.6 * floor), np.clip(1 - c / 0.42, 0, 1), 0)
    grain = fbm(q * 34, 120 + k, 3, 0.65)
    small = 0.42 * fold + 0.55 * blister - 0.62 * hole + 0.50 * crumb + 0.30 * grain + 0.55 * (lips + floor) * fbm(q * 15, 130 + k, 3, 0.7)
    return big, small, dict(lips=lips, floor=floor, blister=blister, hole=hole, crumb=crumb, fold=fold, grain=grain)


DARK, GOLD, PALE = np.array([0.150, 0.030, 0.0085]), np.array([0.420, 0.120, 0.022]), np.array([0.56, 0.270, 0.085])


def bofrot():
    L = Sheet(2)
    im = to_lin(opened(hk.REF / 'bofrot-feat.webp'))
    N = 492
    yy, xx = np.mgrid[-1:1:N * 1j, -1:1:N * 1j]
    s = np.maximum(np.hypot(xx, yy), 1e-6)
    t = np.minimum(s / 0.97, 1.0) * BALL_T
    ux, uz = xx / s, yy / s
    d = np.stack([np.sin(t) * ux, np.cos(t), np.sin(t) * uz], -1)
    for k, (x, y, r) in enumerate(hk.BALLS):
        big, h, f = crust(d, k)
        # (fried brown where it lay in the oil longest, gold in a band it floated at, pale flecks where a blister's skin is thin)
        band = np.exp(-((d @ unit(np.array([(0.35, 0.9, 0.2), (0.5, 0.75, -0.4), (-0.2, 1.0, 0.3)][k])) - 0.05) / 0.42) ** 2)
        m = np.clip(0.34 + 0.50 * band + 0.55 * fbm(d * 2.1, 140 + k, 4) + 0.14 * f['grain'], 0, 1)[..., None]
        c = DARK * (1 - m) + GOLD * m
        # (the photograph's own mottling over what it shows of the ball)
        R = r * 0.93
        ph = flat_light(im[y - r:y + r, x - r:x + r], r * 0.22, 0.1).mean(-1)
        ph = ph / np.median(ph)
        ix, iy = (np.clip(r + R * np.sin(np.minimum(t, 1.5)) * q, 0, 2 * r - 1) for q in (ux, uz))
        i0, j0 = np.minimum(ix.astype(int), 2 * r - 2), np.minimum(iy.astype(int), 2 * r - 2)
        fx, fy = ix - i0, iy - j0
        ph = (ph[j0, i0] * (1 - fx) + ph[j0, i0 + 1] * fx) * (1 - fy) + (ph[j0 + 1, i0] * (1 - fx) + ph[j0 + 1, i0 + 1] * fx) * fy
        c = c * (np.clip(ph, 0.5, 1.7) ** (0.75 * np.clip((1.35 - t) * 3, 0, 1)))[..., None]
        fleck = np.clip(f['blister'] * 0.45 + f['crumb'] * 0.35 + np.clip(f['grain'] - 0.30, 0, 1) * 1.1, 0, 0.75)[..., None]
        c = c * (1 - fleck) + PALE * fleck
        torn = np.clip(f['floor'] * 0.9, 0, 1)[..., None]
        c = c * (1 - torn * 0.55) + np.array([0.40, 0.165, 0.050]) * torn * 0.55
        c = c * (1 - 0.12 * np.clip(f['lips'], 0, 1))[..., None] * (1 - 0.55 * f['hole'])[..., None] * (0.80 + 0.20 * np.clip(1 - f['fold'], 0, 1))[..., None]
        occ = np.clip(1 + 0.75 * (h - blur(h, 6)) - 0.30 * f['floor'], 0.4, 1)
        rough = np.clip(0.36 + 0.10 * f['grain'] + 0.26 * (f['lips'] + f['floor']) + 0.2 * f['crumb'] + 0.12 * m[..., 0], 0.24, 0.85)
        px = N / 2 * 0.97 / (BALL_T * 36)
        L.put(f'ball{k}', to_srgb(np.clip(c, 0, 1)), slopes(blur(h, 0.6), px), rough, occ)
    L.save()


def beads():
    """water on something cold: a tile that meets itself on every side"""
    L, g = Sheet(3), np.random.default_rng(4)
    px = S / (BEADS * 1000)
    n, high, come, clear = np.zeros((S, S, 2)), np.zeros((S, S)), np.ones((S, S)), np.zeros((S, S))
    def drop(x, y, r, born, tall=1.0, deep_=0.8):
        R = int(r * px * max(1, tall) * 2.0) + 2
        j, i = np.mgrid[-R:R + 1, -R:R + 1]
        # (heavier below: a hanging drop is fuller at its foot)
        u, v = i / (r * px), j / (r * px * tall)
        v = v + 0.10 * (1 - u * u)
        wob = 1 + 0.10 * math.sin(x * 9) * u * v
        d = np.sqrt(u * u + v * v) * wob
        on, rim = d < 1, d < 1.9
        a, b = (int(y * px) + j) % S, (int(x * px) + i) % S
        # (its moment reaches past its edge: the colours are packed in blocks, and the outline is the height's alone)
        ra, rb = a[rim], b[rim]
        free = high[ra, rb] == 0
        come[ra[free], rb[free]] = born
        a, b = a[on], b[on]
        n[a, b, 0], n[a, b, 1] = u[on] * deep_, -v[on] * deep_
        high[a, b] = np.sqrt(1 - d[on] ** 2)
        come[a, b] = born
        clear[a, b] = 0
    T = BEADS * 1000
    tracks = []
    for k in range(11):
        x, y, w = g.random() * T, g.random() * T, g.uniform(1.3, 2.4)
        long, born = g.uniform(35, 120), g.uniform(0.55, 0.92)
        ph = g.random() * 9
        for q in np.arange(0, long, 0.35):
            xx = x + 1.6 * math.sin(q / 9 + ph) + 0.8 * math.sin(q / 3.7 + 2 * ph)
            i, j = int(xx * px) % S, int((y + q) * px) % S
            r = int(w * px * 0.55) + 1
            for a in range(-r, r + 1):
                clear[j, (i + a) % S] = max(clear[j, (i + a) % S], 1 - born * 0.9)
        tracks.append((x + 1.6 * math.sin(long / 9 + ph) + 0.8 * math.sin(long / 3.7 + 2 * ph), y + long, w, born))
    for r0, r1, count, b0, b1 in ((0.28, 0.50, 15000, 0.10, 0.75), (0.5, 0.95, 4200, 0.28, 0.85), (0.95, 1.7, 900, 0.42, 0.95), (1.7, 2.8, 120, 0.60, 0.97)):
        for _ in range(count):
            x, y = g.random() * T, g.random() * T
            if clear[int(y * px) % S, int(x * px) % S] > 0 and g.random() < 0.93:
                continue
            r = g.uniform(r0, r1)
            drop(x, y, r, g.uniform(b0, b1), 1 + 0.35 * g.random() * (r > 0.9))
    for x, y, w, born in tracks:
        drop(x, y, w, born, 1.5)
    # frost: ferns of ice, thick and thin
    yy, xx = np.mgrid[0:S, 0:S] / S * 2 * math.pi
    ring = np.stack([np.cos(xx), np.sin(xx), np.cos(yy), np.sin(yy)], -1)
    P = np.stack([ring[..., 0] + 0.7 * ring[..., 2], ring[..., 1] + 0.7 * ring[..., 3], ring[..., 2] - 0.7 * ring[..., 1]], -1)
    fern = (1 - np.abs(fbm(P * 7, 5, 4, 0.6))) ** 4
    frost = np.clip(0.55 + 0.9 * fbm(P * 1.6, 9, 3) + 0.55 * (fern - 0.4) + 0.25 * fbm(P * 26, 12, 2), 0, 1)
    L.col = to_srgb(np.stack([come, frost, clear], -1))
    L.nrm, L.h = 0.5 + 0.5 * n, high
    L.save()


# ------------------------------------------------------------------ the shapes
SIDES = 18


class Clear:
    """what is clear, in the order it is to be drawn"""
    def __init__(self):
        self.v, self.i, self.n = [], [], 0

    def add(self, pos, nrm, uv, wet, idx, layer, what, own, thick, murk, col, occ, dry=False):
        n = len(pos)
        a = np.zeros((n, 8), np.uint8)
        a[:, 0], a[:, 1] = layer, what + 2 * int(own * 127)
        a[:, 2] = np.clip(np.round(np.broadcast_to(thick, n) / 0.1 * 255), 0, 255)
        a[:, 3] = round(murk * 255)
        a[:, 4:7] = np.round(np.clip(to_srgb(np.asarray(col, float)), 0, 1) * 255)
        a[:, 7] = np.clip(np.round(np.broadcast_to(occ, n) / 255 * 127), 0, 127) + (128 if dry else 0)
        pos, nrm, idx = np.asarray(pos, float), unit(np.asarray(nrm, float)), np.asarray(idx).reshape(-1, 3)
        f = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]])
        ok = np.linalg.norm(f, axis=1) > 1e-11
        idx, f = idx[ok].copy(), f[ok]
        away = np.einsum('ij,ij->i', f, nrm[idx].mean(1)) < 0
        idx[away] = idx[away][:, ::-1]
        self.v.append((pos, nrm, np.asarray(uv, float), a, np.asarray(wet, float)))
        self.i.append(idx + self.n)
        self.n += n

    def arrays(self):
        return (*(np.concatenate([q[k] for q in self.v]) for k in range(5)), np.concatenate(self.i).reshape(-1).astype(np.uint32)) if self.v else None


def uv_at(name, u, v):
    _, a, b, c, d = AT[name]
    return np.stack([a + (c - a) * u, b + (d - b) * v], -1)


def bottle(clear, solid, name, at, turn, rng, lean=(0, 1, 0), size=1.0, occ=lambda p: 255.0, drink=None, murk=None, cap=None, plain=False, low=0.0, fill=None):
    """a bottle of its drink: its wall ring by ring (the print where the label goes), bare plastic over the fill line, its cap
    with its broken-off band; `low`: what is under this height is hidden in a basin and is not made"""
    b = bt.B[name]
    drink, murk = drink or b['drink'], b['murk'] if murk is None else murk
    fill = (fill or b['fill']) + rng.uniform(-0.003, 0.003)
    R = frame(lean, turn)
    to = lambda p: np.asarray(p, float) * size @ R.T + at
    ys = np.array([y for y in bt.rings(name, 17)])
    own, top = rng.random(), b['key'][-1][0]
    # (the label's two edges, the fill line and the ends always have their ring; of the others none within 1.2 mm of one)
    key = np.array([y for y in (max(low, 0.0), *b['label'], fill, top) if y >= low])
    ys = ys[(ys > low) & (np.abs(ys[:, None] - key[None]).min(1) > 0.0012)]
    ys = np.unique(np.concatenate([ys[np.concatenate([[True], np.diff(ys) > 0.0012])], key]))
    ang = 2 * math.pi * np.arange(SIDES + 1) / SIDES
    tile = rng.integers(0, 8, 2) + rng.random(2)
    lab = b['label']

    def wall(y, kind):
        r = bt.radius(name, y) - 0.4 * bt.dent(name, y, 0.5)
        e = 0.0006
        sl = (bt.radius(name, y + e) - bt.radius(name, y - e)) / (2 * e)
        n = np.where((y <= lab[0] + 1e-5) | (y >= lab[1] - 1e-5), 0.0, 0.0)
        dry = kind == 'dry'
        for half in ((0, 1) if kind == 'label' else (0,)):
            if kind == 'label':
                e0 = np.arange(SIDES // 2 + 1) + half * SIDES // 2
                A, Y = np.meshgrid(ang[e0], y)
                U = np.repeat(((e0 - e0[0]) / (SIDES // 2))[None], len(y), 0)
                V = (lab[1] - Y) / (lab[1] - lab[0])
                uv = uv_at(name, 1 - U, V)
                idx = hk.grid_idx(SIDES // 2, len(y) - 1)
            else:
                e0 = np.repeat(np.arange(SIDES), 2) + np.tile([0, 1], SIDES)
                A, Y = np.meshgrid(ang[e0], y)
                uv = uv_at('wall-' + name, np.repeat(np.tile([0.0, 1.0], SIDES)[None], len(y), 0), 1 - Y / top)
                w = 2 * SIDES
                idx = [q for j in range(len(y) - 1) for s in range(SIDES) for q in (j * w + 2 * s, j * w + 2 * s + 1, (j + 1) * w + 2 * s + 1, j * w + 2 * s, (j + 1) * w + 2 * s + 1, (j + 1) * w + 2 * s)]
            rr, ss = r[:, None], sl[:, None] * (0 if kind == 'label' else 1)
            pos = np.stack([rr * np.cos(A), Y, rr * np.sin(A)], -1).reshape(-1, 3)
            nrm = np.stack([np.cos(A), -ss * np.ones_like(A), np.sin(A)], -1).reshape(-1, 3)
            wet = np.stack([tile[0] + A * 0.031 * size / BEADS, tile[1] - Y * size / BEADS], -1).reshape(-1, 2)
            p = to(pos)
            clear.add(p, nrm @ R.T, uv.reshape(-1, 2), wet, idx, AT[name][0], 0, own, np.repeat(r, A.shape[1]) * size, murk, drink, occ(p), dry)

    cut = lambda a, c: ys[(ys >= a - 1e-6) & (ys <= c + 1e-6)]
    if fill < top:
        # (the drink's own face, seen down through the plastic)
        r = bt.radius(name, fill)[0] * 0.97
        p = to([(0, fill, 0)] + [(r * math.cos(a), fill, r * math.sin(a)) for a in ang[:-1]])
        blank = np.repeat(uv_at('wall-' + name, np.array([0.5]), np.array([0.5])), SIDES + 1, 0)
        clear.add(p, np.tile(R @ [0, 1, 0], (SIDES + 1, 1)), blank, np.tile(tile, (SIDES + 1, 1)), [q for s in range(SIDES) for q in (0, 1 + s, 1 + (s + 1) % SIDES)], AT[name][0], 0, own, 0.03, max(murk, 0.12), drink, occ(p))
    for a, c, kind in ((low, lab[0], 'wet'), (lab[0], lab[1], 'wet' if plain else 'label'), (lab[1], fill, 'wet'), (fill, top, 'dry')):
        y = cut(a, c)
        if len(y) > 1:
            wall(y, kind)
    # ---- the neck's collar (clear), the band and the cap
    cr, ch, cc = b['cap']
    cc, y0 = cap or cc, b['H'] - ch
    m, N = Mesh(), 24
    def ring(prof, chart=None, inside=False):
        for (r0, a), (r1, c), nq in prof:
            for s in range(N):
                t0, t1 = 2 * math.pi * s / N, 2 * math.pi * (s + 1) / N
                q = [(r0, a, t0), (r0, a, t1), (r1, c, t1), (r1, c, t0)]
                nn = [(nq[0] * math.cos(t), nq[1], nq[0] * math.sin(t)) for *_, t in q]
                uv = uv_at(chart, np.array([0, 1, 1, 0.0]), np.array([1, 1, 0, 0.0])) if chart else None
                p = to([(r * math.cos(t), y, r * math.sin(t)) for r, y, t in q])
                hk.lay(m, p, np.array(nn) @ R.T, uv, [0, 1, 2, 0, 2, 3], layer=0, kind=TEX if chart else PLAIN, colour=cc, gloss=150)
    ring([((cr * 0.985, y0), (cr, y0 + 0.0012), (0.9, -0.4)), ((cr, y0 + 0.0012), (cr, y0 + ch - 0.0022), (1, 0.05))], 'knurl')
    ring([((cr, y0 + ch - 0.0022), (cr * 0.955, y0 + ch - 0.0005), (0.75, 0.66)), ((cr * 0.955, y0 + ch - 0.0005), (cr * 0.90, y0 + ch), (0.25, 0.97))])
    ring([((cr * 0.97, y0 - 0.0034), (cr * 1.005, y0 - 0.0030), (0.8, -0.6)), ((cr * 1.005, y0 - 0.0030), (cr * 1.005, y0 - 0.0010), (1, 0)), ((cr * 1.005, y0 - 0.0010), (cr * 0.93, y0 - 0.0006), (0.3, 0.95))])
    p = to([(0, b['H'], 0)] + [(cr * 0.90 * math.cos(2 * math.pi * s / N), b['H'], cr * 0.90 * math.sin(2 * math.pi * s / N)) for s in range(N)])
    uv = uv_at('captop', np.array([0.5] + [0.5 + 0.47 * math.cos(2 * math.pi * s / N) for s in range(N)]), np.array([0.5] + [0.5 + 0.47 * math.sin(2 * math.pi * s / N) for s in range(N)]))
    hk.lay(m, p, [R @ [0, 1, 0]] * (N + 1), uv, [q for s in range(N) for q in (0, 1 + s, 1 + (s + 1) % N)], layer=0, kind=TEX, colour=cc)
    solid.join(m)
    nr = b['neck'] + 0.0042
    yc = y0 - 0.0065
    prof = [(b['neck'], yc - 0.0012), (nr, yc - 0.0007), (nr, yc + 0.0007), (b['neck'], yc + 0.0012)]
    A = ang
    for (r0, a), (r1, c) in zip(prof, prof[1:]):
        pos = [(r * math.cos(t), y, r * math.sin(t)) for r, y in ((r0, a), (r1, c)) for t in A]
        s = math.atan2(c - a, r1 - r0)
        nrm = [(math.sin(s) * math.cos(t), -math.cos(s), math.sin(s) * math.sin(t)) for _ in (0, 1) for t in A]
        p = to(pos)
        bl = np.repeat(uv_at('wall-' + name, np.array([0.5]), np.array([0.5])), len(p), 0)
        clear.add(p, np.array(nrm) @ R.T, bl, np.tile(tile, (len(p), 1)), hk.grid_idx(SIDES, 1), AT[name][0], 0, own, 0.004, 0, drink, occ(p), True)


def sachet(clear, brand, at, up, turn, rng, occ, full=1.0, keep=None):
    """half a litre in its film: two sheets sealed together at both ends, blown out by the water between them, bent over what
    it lies on"""
    W, H, T = 0.135, 0.150, 0.0185 * full
    nx, ny = 12, 14
    R = frame(up, turn)
    own, tile = rng.random(), rng.integers(0, 8, 2) + rng.random(2)
    yv = np.concatenate([[0, 0.045], 0.045 + 0.91 * (0.5 - 0.5 * np.cos(np.linspace(0, math.pi, ny - 1)[1:-1])), [0.955, 1]])
    ph, bend, twist = rng.random(3) * 6.28, rng.uniform(0.25, 1.1), rng.normal(0, 0.35)
    # (the water runs to whichever end lies lower)
    slump = rng.uniform(-0.22, 0.22, 2)
    for side in (-1, 1):
        kx = nx if side > 0 else 6
        kv = yv if side > 0 else yv[::2] if len(yv) % 2 else np.append(yv[::2], 1)
        u, v = np.meshgrid(0.5 - 0.5 * np.cos(np.linspace(0, math.pi, kx + 1)) if kx > 6 else np.linspace(0, 1, kx + 1), kv)
        x, y = 2 * u - 1, (2 * v - 1) / 0.91
        e = np.clip(1 - np.abs(x) ** 2.5, 0, 1) ** 0.62 * np.clip(1 - np.abs(y) ** 2.6, 0, 1) ** 0.68
        e = e * (1 + slump[0] * x + slump[1] * y)
        ed = 1 - np.clip(e, 0, 1)
        # (full, it draws its sides in; the seals pucker)
        draw = 1 - 0.075 * np.clip(1 - y * y, 0, 1)
        px, pz = x * W / 2 * draw, (v - 0.5) * H * (1 - 0.05 * (1 - x * x))
        puck = 0.0022 * ed ** 2 * np.sin(x * 9 + ph[0]) * np.clip(np.abs(y), 0.3, 1) + 0.0012 * np.sin(x * 4 + y * 5 + ph[1]) * ed
        sag = -bend * 0.011 * (0.55 * np.clip(np.abs(y), 0, 1.1) ** 2.4 + 0.45 * np.abs(x) ** 2.6) + twist * 0.006 * x * y
        py = side * T * e * (1 if side > 0 else 0.75) + puck + sag + side * 0.0003
        P = np.stack([px, py, pz], -1)
        du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
        n = np.cross(dv, du) * side
        n = np.where((n[..., 1:2] * side < 0), -n, n)
        p = P.reshape(-1, 3) @ R.T + at
        if keep:
            p = keep(p)
        uv = uv_at(brand, u if side > 0 else 1 - u, v)
        wet = np.stack([tile[0] + u * W / BEADS, tile[1] + v * H / BEADS], -1)
        clear.add(p, n.reshape(-1, 3) @ R.T, uv.reshape(-1, 2), wet.reshape(-1, 2), hk.grid_idx(kx, len(kv) - 1), AT[brand][0], 1, own,
                  (2 * T * np.clip(e, 0.02, 1)).reshape(-1), 0.0, (0.86, 0.945, 0.985), occ(p))


def basin(m, r, h, foot=0.62):
    """the plastic basin: round, its rim rolled over, a step pressed in its wall"""
    n, f = 40, r * foot
    g = dict(kind=PLAIN, colour='#ffffff', paint=1, gloss=165)
    m.lathe([(0, 0.0), (f, 0)], n, **g, occ=120)
    m.lathe([(f, 0), (f * 1.03, 0.004), (r * 0.80, h * 0.36), (r * 0.82, h * 0.38), (r * 0.93, h * 0.82), (r * 0.955, h * 0.90), (r * 0.985, h * 0.915), (r * 1.0, h * 0.94), (r * 1.004, h * 0.97), (r * 0.995, h * 0.995),
             (r * 0.975, h), (r * 0.955, h * 0.985), (r * 0.935, h * 0.90)], n, **g)
    m.lathe([(r * 0.935, h * 0.90), (r * 0.86, h * 0.55), (r * 0.82, h * 0.40)], n, **g, occ=150)
    m.lathe([(r * 0.84, h * 0.42), (0, h * 0.42)], n, **g, occ=80)


def upright(clear, solid, spots, h0, occ):
    """bottles stood together, the middle ones drawn first"""
    for s in sorted(spots, key=lambda s: math.hypot(s['at'][0], s['at'][2])):
        g = np.random.default_rng(s['seed'])
        bottle(clear, solid, s['name'], np.array(s['at']), s['turn'], g, s['lean'], s['size'], occ, low=max(0.0, (h0 - s['at'][1] - 0.012) / s['size']))


def load_water():
    c, m = Clear(), Mesh()
    basin(m, 0.235, 0.125)
    upright(c, m, hk.water_spots(), 0.0525, deep(0.06, 0.20, 80))
    return m, c


def load_drinks():
    c, m = Clear(), Mesh()
    basin(m, 0.225, 0.12)
    upright(c, m, hk.drink_spots(), 0.0504, deep(0.06, 0.17, 80))
    return m, c


def load_sachets():
    c, m = Clear(), Mesh()
    basin(m, 0.235, 0.12)
    # (the water under them: the basin's ice melt, dark between the sachets)
    def keep(q):
        d = np.hypot(q[:, 0], q[:, 2])
        room = np.where(q[:, 1] < 0.125, 0.235 * (0.85 + 0.21 * (np.clip(q[:, 1], 0.05, 0.12) / 0.12 - 0.5)) - 0.006, 9)
        q[:, [0, 2]] *= np.minimum(1, room / np.maximum(d, 1e-6))[:, None]
        q[:, 1] = np.maximum(q[:, 1], 0.053)
        return q
    for s in sorted(hk.sachet_spots(), key=lambda s: s['at'][1]):
        sachet(c, s['brand'], s['at'], s['up'], s['turn'], np.random.default_rng(s['seed']), deep(0.06, 0.17, 95), keep=keep)
    return m, c


def ball(m, at, r, axis, turn, k, occ, fine):
    """a bofrot: round all the way to where the others hide it, its lumps and its torn seam in its shape"""
    n, t = (28, [0, 0.17, 0.36, 0.56, 0.77, 0.98, 1.19, 1.40, 1.61, 1.84, 2.18]) if fine else (14, [0, 0.38, 0.76, 1.12, 1.46, 1.80, 2.15])
    T, A = np.meshgrid(t, 2 * math.pi * np.arange(n + 1) / n, indexing='ij')
    d = np.stack([np.sin(T) * np.cos(A), np.cos(T), np.sin(T) * np.sin(A)], -1)
    P = d * (1 + crust(d, k)[0])[..., None] * [1.0, 0.95, 1.02]
    du = np.roll(P[:, :-1], -1, 1) - np.roll(P[:, :-1], 1, 1)
    dt = np.gradient(P, axis=0)[:, :-1]
    nn = np.cross(dt, du)
    nn = np.concatenate([nn, nn[:, :1]], 1)
    nn = np.where((nn * d).sum(-1, keepdims=True) < 0, -nn, nn)
    nn[0] = (0, 1, 0)
    s = 0.485 * T / BALL_T
    uv = uv_at(f'ball{k}', 0.5 + s * np.cos(A), 0.5 + s * np.sin(A))
    hk.lay(m, P.reshape(-1, 3) * r, nn.reshape(-1, 3), uv.reshape(-1, 2), hk.grid_idx(n, len(t) - 1), frame(axis, turn), at, occ, layer=AT[f'ball{k}'][0], kind=TEX)


def balls(m, spots, at, rx, rz):
    """the heap, on the same spots as the near level's"""
    R = 0.036
    got, h, prof = spots
    core = Mesh()
    n = 20
    ring = lambda q, e: (rx * prof[q][0] * math.cos(2 * math.pi * e / n), prof[q][2], rz * prof[q][1] * math.sin(2 * math.pi * e / n))
    for e in range(n):
        for q in range(len(prof) - 1):
            core.quad([ring(q, e + 1), ring(q, e), ring(q + 1, e), ring(q + 1, e + 1)], kind=PLAIN, colour='#3a1c0b', gloss=30, occ=60)
        core.add([ring(len(prof) - 1, e + 1), ring(len(prof) - 1, e), (0, h - R, 0)], [(0, 1, 0)] * 3, [(0, 0)] * 3, [0, 1, 2], kind=PLAIN, colour='#3a1c0b', gloss=30, occ=60)
    m.join(core, at)
    for c, r, axis, turn, k in got:
        ball(m, c + at, r, axis, turn, k, deep(at[1], at[1] + h, 95), c[1] > h * 0.42 or k == 0)


NUTS = None


def slab(m, at, w, l, t, curl, R, occ, rng):
    """a broken piece of nkate cake: its nuts stand out of its face, its edges are snapped and crumbly, and it curled as it
    cooled"""
    global NUTS
    NUTS = np.load(D / 'nkate.npy') if NUTS is None else NUTS
    nx, nz = 10, 6
    a0, b0 = rng.uniform(0, 1 - 0.56), rng.uniform(0, 1 - 0.90) if w * 1000 / 74 < 0.9 else 0.0
    ul, vw = l * 1000 / 200.8, min(w * 1000 / 74, 0.98)
    # (its outline: four corners out of true, the snapped edges between them uneven)
    cor = np.array([(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]) + rng.uniform(-0.13, 0.13, (4, 2))
    u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, nz + 1), indexing='ij')
    q = (cor[0] * ((1 - u) * (1 - v))[..., None] + cor[1] * (u * (1 - v))[..., None] + cor[2] * (u * v)[..., None] + cor[3] * ((1 - u) * v)[..., None])
    rim = (np.minimum(u, 1 - u) < 1e-6) | (np.minimum(v, 1 - v) < 1e-6)
    q = q + np.where(rim[..., None], rng.normal(0, 0.014, q.shape), rng.normal(0, 0.006, q.shape))
    X, Z = q[..., 0] * l, q[..., 1] * w
    U, V = a0 + (q[..., 0] + 0.63) / 1.26 * ul * 1.0, b0 + (q[..., 1] + 0.63) / 1.26 * vw
    U, V = np.clip(U, 0, 1), np.clip(V, 0, 1)
    hgt = NUTS[(V * (NUTS.shape[0] - 1)).astype(int), (U * (NUTS.shape[1] - 1)).astype(int)] * 0.001
    wav = 0.0010 * np.sin(u * 7 + rng.random() * 6) * np.cos(v * 5 + rng.random() * 6)
    def bent(y):
        if abs(curl) < 1e-3:
            return np.stack([X, y, Z], -1)
        th = curl * X / l
        k = l / curl
        return np.stack([(k - y) * np.sin(th), k - (k - y) * np.cos(th), Z], -1)
    top, bot = bent(t / 2 + hgt * 1.5 + wav - 0.0012 * rim), bent(-t / 2 + wav + 0.0010 * rim)
    for P, s in ((top, 1), (bot, -1)):
        n = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)) * s
        n = np.where(n[..., 1:2] * s < 0, -n, n) if abs(curl) < 1.2 else n
        hk.lay(m, P.reshape(-1, 3), n.reshape(-1, 3), uv_at('nkate', U if s > 0 else 1 - U, V).reshape(-1, 2), hk.grid_idx(nz, nx), R, at, occ, layer=1, kind=TEX)
    loop = [(i, 0) for i in range(nx)] + [(nx, j) for j in range(nz)] + [(i, nz) for i in range(nx, 0, -1)] + [(0, j) for j in range(nz, 0, -1)]
    loop.append(loop[0])
    T, B_ = np.array([top[k] for k in loop]), np.array([bot[k] for k in loop])
    mid = (T + B_) / 2
    out = unit(np.gradient(mid, axis=0))
    out = np.cross(out, unit(T - B_))
    if ((mid - mid.mean(0)) * out).sum() < 0:
        out = -out
    jag = rng.uniform(-0.0006, 0.0022, len(loop))
    jag[-1] = jag[0]
    mid = mid + out * jag[:, None]
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]) * 1000 / 200.8
    run = (run + rng.random() * max(0.0, 1 - run[-1])) if run[-1] < 1 else run / run[-1]
    pos = np.stack([T, mid, B_], 1).reshape(-1, 3)
    nrm = np.stack([out + unit(T - B_) * 0.45, out, out - unit(T - B_) * 0.45], 1).reshape(-1, 3)
    uv = uv_at('nkate-edge', np.repeat(run, 3), np.tile([0.02, 0.5, 0.98], len(loop)))
    hk.lay(m, pos, nrm, uv, hk.grid_idx(2, len(loop) - 1), R, at, occ, layer=1, kind=TEX)


def load_bofrot():
    m = Mesh()
    hk.U.update({f'wood{k}': AT[f'wood{k}'][1:] for k in (0, 1)})
    fl = hk.bofrot_box(m, True)
    spots = hk.heap_spots(np.random.default_rng(6), 0.178, 0.140, 4, True)
    balls(m, spots, np.array([0.0, fl, 0.0]), 0.178, 0.140)
    return m, Clear()


def bofrot_heap():
    m = Mesh()
    balls(m, hk.heap_spots(np.random.default_rng(17), 0.212, 0.156, 4, True), np.zeros(3), 0.212, 0.156)
    return m, Clear()


def slabs(m, got, y0, high):
    own = len(m.p)
    for k, g in enumerate(got):
        slab(m, g['at'], g['w'], g['l'], g['t'], g['curl'], g['R'], deep(y0, y0 + high, 100), np.random.default_rng(900 + k))
    m.p[own:] = [np.maximum(q, np.array([-9, y0, -9], np.float32)) for q in m.p[own:]]


def load_nkate():
    m, r, h = Mesh(), 0.215, 0.035
    n = 40
    g = dict(kind=PLAIN, colour='#eef0ee', gloss=200)
    m.lathe([(0, 0), (r * 0.86, 0)], n, **g, occ=130)
    m.lathe([(r * 0.86, 0), (r * 0.90, 0.004), (r * 0.985, h * 0.88)], n, **g)
    m.lathe([(r * 0.985, h * 0.88), (r * 1.0, h * 0.94), (r * 0.998, h), (r * 0.98, h), (r * 0.965, h * 0.93)], n, kind=PLAIN, colour='#2456a0', gloss=200)
    m.lathe([(r * 0.965, h * 0.93), (r * 0.88, 0.011), (r * 0.84, 0.008), (0, 0.008)], n, **g, occ=215)
    slabs(m, hk.nkate_spots(np.random.default_rng(21), 30, 0.165, 0.165, 0.008, True), 0.008, 0.07)
    return m, Clear()


def nkate_heap():
    m = Mesh()
    slabs(m, hk.nkate_spots(np.random.default_rng(33), 38, 0.19, 0.13, 0.0, True, 0.07), 0.0, 0.09)
    return m, Clear()


# (the stands' own rows of bottles, tools/trade/stands/pieces.py `row`: drinks made at home in bottles used again, the same
# places; the water among them is the city's one bottled water in its own label)
HOME = {'sobolo': ((0.60, 0.030, 0.085), 0.16), 'pine': ((0.93, 0.66, 0.12), 0.55), 'ginger': ((0.78, 0.55, 0.22), 0.72), 'orange': ((0.96, 0.40, 0.04), 0.72), 'tiger': ((0.84, 0.76, 0.60), 0.96)}


def row(kinds, seed):
    g = np.random.default_rng(seed)
    c, m = Clear(), Mesh()
    caps = ('#2f62a8', '#e8e6e0', '#c23a2c', '#2f7a46')
    for k, n in enumerate(kinds):
        cap = caps[int(g.integers(4))]
        g.uniform()
        at = np.array([(k - (len(kinds) - 1) / 2) * 0.073 + g.uniform(-.003, .003), 0, g.uniform(-.008, .008)])
        turn, r = math.radians(g.uniform(0, 45)), np.random.default_rng(seed * 10 + k)
        if n == 'water':
            bottle(c, m, 'water', at, turn + 0.9, r)
        else:
            body = ('water', 'citro', 'kola', 'water')[(k + seed) % 4] if n != 'sobolo' else ('water', 'kola')[k % 2]
            bottle(c, m, body, at, turn, r, drink=HOME[n][0], murk=HOME[n][1], cap=cap, plain=True, fill=bt.B[body]['fill'] - r.uniform(0.004, 0.022))
    return m, c


PIECES = {
    'load-water': load_water, 'load-drinks': load_drinks, 'load-sachets': load_sachets, 'load-bofrot': load_bofrot, 'load-nkate': load_nkate,
    'bofrot-heap': bofrot_heap, 'nkate-heap': nkate_heap,
    'bottle-row': lambda: row(('sobolo', 'sobolo', 'pine', 'pine', 'ginger', 'water'), 60),
    'bottle-row-sobolo': lambda: row(('sobolo',) * 5 + ('ginger',), 61),
    'bottle-row-water': lambda: row(('water', 'water', 'water', 'orange', 'orange', 'tiger'), 62),
}

if __name__ == '__main__':
    D.mkdir(parents=True, exist_ok=True)
    if '--no-atlas' in sys.argv:
        AT.update({k: tuple(v) for k, v in json.loads((D / 'charts.json').read_text()).items()})
    else:
        for f in (labels, film, bofrot, beads):
            f()
        (D / 'charts.json').write_text(json.dumps(AT, indent=1))
    out = []
    for name, f in PIECES.items():
        m, c = f()
        p, n, t, a, i = m.arrays()
        q = dict(p=p, n=n, t=t, a=a, i=i)
        e = c.arrays()
        if e:
            q.update(cp=e[0], cn=e[1], ct=e[2], ca=e[3], cw=e[4], ci=e[5])
        bad = [k for k, v in q.items() if v.dtype.kind == 'f' and not np.isfinite(v).all()]
        assert not bad, f'{name}: {bad} not finite'
        assert max(len(p), len(e[0]) if e else 0) < 65536, name
        np.savez(D / f'{name}.npz', **q)
        out.append(name)
        print(f'  {name:20} solid {len(i) // 3:6}  clear {len(e[5]) // 3 if e else 0:6} triangles')
    (D / 'pieces.json').write_text(json.dumps(out))
