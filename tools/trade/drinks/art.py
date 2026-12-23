"""The pictures of what drinks stand in (make.py), 22 Dec 2026: two layers of 1024 px each, in pipeline/cache/trade/drinks/

  layer0  prints: the crates' sides, the fridge's head, the display's card, the bitters sachet and its box, the cool box's badge
  layer1  stuff: a bed of broken ice, galvanised steel, a brushed tray, a head pan's aluminium, varnished wood, a sleeve of
          cups, moulded plastic

albedo RGBA (alpha: how much of the stand's own colour is there, over a grey that is its shading), normal (x, y, height),
orm (occlusion, roughness, metal). AREA: where each lies, in pixels; MM: how large the prints are. Every name is invented
(tools/trade/bottles/labels.py), HappyBrother is the city's own.

  uv run --no-project --with numpy --with pillow python tools/trade/drinks/art.py [--sheet out.jpg]"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'bottles'))
import labels as lb  # noqa: E402

OUT = lb.ROOT / 'pipeline/cache/trade/drinks'
N = 1024
# the picture's name: its layer, x0, y0, x1, y1
AREA = {'lager': (0, 0, 0, 512, 266), 'stout': (0, 0, 270, 512, 443), 'gold': (0, 0, 447, 512, 620), 'kola': (0, 0, 624, 512, 797),
        'head': (0, 516, 0, 1024, 192), 'card': (0, 516, 196, 1024, 402), 'sachet': (0, 516, 406, 676, 660), 'carton': (0, 680, 406, 1024, 560),
        'badge': (0, 680, 564, 808, 692), 'cold': (0, 0, 801, 512, 1024), 'sachet-back': (0, 516, 664, 676, 918), 'lime': (0, 684, 700, 852, 868),
        'orange': (0, 856, 700, 1024, 868), 'mint': (0, 812, 564, 1024, 692), 'pine': (0, 684, 872, 848, 1024), 'stripe': (0, 852, 872, 892, 1024), 'lemon': (0, 896, 872, 1024, 1000),
        'parasol': (0, 518, 926, 678, 1022),
        'ice': (1, 0, 0, 640, 640), 'zinc': (1, 0, 644, 640, 900), 'tray': (1, 644, 0, 1024, 380), 'wood': (1, 644, 384, 1024, 512),
        'sleeve': (1, 644, 516, 772, 1024), 'alu': (1, 776, 516, 1024, 764), 'plastic': (1, 776, 768, 1024, 1024), 'plank': (1, 0, 904, 640, 1024)}
MM = {'lager': (284, 148), 'stout': (364, 123), 'gold': (364, 123), 'kola': (364, 123), 'head': (560, 212), 'card': (380, 154), 'sachet': (60, 95),
      'carton': (152, 68), 'badge': (90, 90), 'cold': (420, 183), 'sachet-back': (60, 95)}
GREY = '#808080'                          # (0.214 linear: the stand's colour as it is)
rng = np.random.default_rng(1222)


def uv(name, a=0.0, b=0.0, c=1.0, d=1.0, pad=0.75):
    """a picture's place (u0, v0, u1, v1), or a part of it"""
    _, x0, y0, x1, y1 = AREA[name]
    x0, y0, x1, y1 = x0 + pad, y0 + pad, x1 - pad, y1 - pad
    return ((x0 + (x1 - x0) * a) / N, (y0 + (y1 - y0) * b) / N, (x0 + (x1 - x0) * c) / N, (y0 + (y1 - y0) * d) / N)


def smooth(a, px):
    return np.asarray(Image.fromarray(a.astype(np.float32)).filter(ImageFilter.GaussianBlur(px))) if px else a


def blur(a, px):
    """a float picture made soft (Pillow blurs no floats: down and up again)"""
    h, w = a.shape
    k = max(1, round(px))
    s = Image.fromarray(a.astype(np.float32)).resize((max(2, w // k), max(2, h // k)), Image.BOX)
    return np.asarray(s.resize((w, h), Image.BICUBIC))


def noise(w, h, cell, oct=4, seed=0):
    """soft noise, about 0 to 1; `cell` pixels its largest lump"""
    g = np.random.default_rng(seed)
    o, k, t = np.zeros((h, w), np.float32), 1.0, 0.0
    for _ in range(oct):
        n = g.random((max(2, round(h / cell) + 2), max(2, round(w / cell) + 2))).astype(np.float32)
        o += k * np.asarray(Image.fromarray(n).resize((w, h), Image.BICUBIC))
        t += k
        k, cell = k * 0.5, max(1.5, cell / 2)
    return o / t


def lay(L, name, rgb, a, nrm, orm):
    k, x0, y0, x1, y1 = AREA[name]
    w, h = x1 - x0, y1 - y0
    R = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((w, h), Image.LANCZOS)) if q.shape != (h, w) else q
    L[k]['albedo'][y0:y1, x0:x1] = np.dstack([np.clip(R(rgb[..., j]), 0, 255) for j in range(3)] + [np.clip(R(a), 0, 1) * 255])
    L[k]['normal'][y0:y1, x0:x1] = np.dstack([np.clip(R(nrm[..., j]) * (0.5 if j < 2 else 1) + (0.5 if j < 2 else 0), 0, 1) * 255 for j in range(3)])
    L[k]['orm'][y0:y1, x0:x1] = np.dstack([np.clip(R(orm[..., j]), 0, 1) * 255 for j in range(3)])


def relief(up, k=1.0):
    gy, gx = np.gradient(up)
    n = np.stack([-gx * k, gy * k], -1)
    return n / np.maximum(1, np.linalg.norm(n, axis=-1, keepdims=True) / 0.8)


def printed(name, l, dirt=0.35, rough=None, metal=0.0):
    """a Label (tools/trade/bottles/labels.py) as a picture of a layer: `l.a` 0 where the thing's own plastic shows"""
    k, x0, y0, x1, y1 = AREA[name]
    w, h = x1 - x0, y1 - y0
    R = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((w, h), Image.LANCZOS))
    c = np.stack([R(l.c[..., j]) for j in range(3)], -1)
    ink, up = np.clip(R(l.a), 0, 1), R(l.up)
    # scuffs: what has rubbed the high places, more along the edges
    n = noise(w, h, 40, 5, seed=sum(map(ord, name)))
    rub = np.clip((n - 0.60) * 7, 0, 1) * dirt
    c = c * (1 - 0.35 * rub[..., None]) + np.array([150, 146, 138]) * 0.35 * rub[..., None]
    nr = relief(up, 1.1)
    return c, 1 - ink, np.dstack([nr, np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), np.clip(R(l.r) if rough is None else np.full((h, w), rough), 0, 1) + 0.18 * rub, np.full((h, w), metal) + R(l.foil) * 0.9])


def panel(name, k=6):
    """a crate's side to print on: its own plastic, moulded ribs down its ends"""
    lb.K = k
    w, h = MM[name]
    l = lb.Label(w, h, GREY, 0.50)
    l.a[:] = 0
    yy, xx = np.mgrid[0:l.H, 0:l.W] / k
    # a shallow frame round the print, and the ribs at its two ends
    l.up += 1.6 * l.edge(l.rect(9, 7, w - 9, h - 7, 5), 2.2)
    return l


def white(l, m, c='#f6f3ea', up=1.4, rough=0.42):
    """ink on raised letters"""
    l.ink(m, c, 0, up, rough)
    l.a = np.maximum(l.a, m)


def crate_lager():
    l = panel('lager')
    w, h = l.w, l.h
    f = lb.font
    x = w / 2
    for k in range(17):
        a = math.pi + (k + 0.5) * math.pi / 17
        white(l, l.shape([(x + 26 * math.cos(a - 0.045), 62 + 26 * math.sin(a - 0.045)), (x + 47 * math.cos(a - 0.05), 62 + 47 * math.sin(a - 0.05)), (x + 47 * math.cos(a + 0.05), 62 + 47 * math.sin(a + 0.05)), (x + 26 * math.cos(a + 0.045), 62 + 26 * math.sin(a + 0.045))]))
    white(l, l.oval(x, 62, 21) * l.rect(0, 0, w, 62))
    white(l, l.words('CHALE', f('Impact', 66), x, 94, squeeze=1.25, track=3))
    white(l, l.words('LAGER BEER', f('DIN Condensed Bold', 21), x, 134, track=6))
    return l


def crate_stout():
    l = panel('stout')
    x, h, f = l.w / 2, l.h, lb.font
    white(l, l.words('OSU STOUT', f('DIN Condensed Bold', 74), x, h * 0.50, track=4), '#e9c25a')
    for s in (-1, 1):
        m = l.shape([(x + s * 160 + (13 if k % 2 == 0 else 5.4) * math.cos(-math.pi / 2 + k * math.pi / 5), h * 0.47 + (13 if k % 2 == 0 else 5.4) * math.sin(-math.pi / 2 + k * math.pi / 5)) for k in range(10)])
        white(l, m, '#e9c25a')
    white(l, l.words('PROPERTY OF CHALE BREWERIES   RETURN THIS CRATE', f('DIN Condensed Bold', 10.5), x, h - 17, track=1.3), '#e9c25a', 0.6)
    return l


def crate_gold():
    l = panel('gold')
    x, h, f = l.w / 2, l.h, lb.font
    white(l, l.words('Labadi', f('Brush Script', 72), x - 72, h * 0.46, turn=4), '#fbf6e6')
    white(l, l.words('GOLD', f('DIN Condensed Bold', 70), x + 92, h * 0.50, track=5), '#f2c749')
    white(l, l.words('CHALE BREWERIES, SPINTEX   RETURN THIS CRATE', f('DIN Condensed Bold', 10.5), x, h - 16, track=1.3), '#fbf6e6', 0.6)
    return l


def crate_kola():
    l = panel('kola')
    x, h, f = l.w / 2, l.h, lb.font
    white(l, l.words('Chale', f('Brush Script', 50), x - 104, h * 0.40, turn=5), '#ffffff')
    white(l, l.words('Kola', f('Brush Script', 104), x + 34, h * 0.47, turn=5), '#ffffff')
    white(l, l.shape([(x - 150 + 300 * t, h * 0.79 + 5 * math.sin(t * 5)) for t in np.linspace(0, 1, 60)] + [(x - 150 + 300 * t, h * 0.80 + 5 * math.sin(t * 5) + 6 * math.sin(t * math.pi)) for t in np.linspace(1, 0, 60)]), '#ffffff')
    return l


def head():
    """the fridge's lit head: the lager's sun, and what it does"""
    lb.K = 4
    w, h = MM['head']
    f = lb.font
    l = lb.Label(w, h, [(0, '#a3141c'), (0.55, '#8a0f17'), (1, '#5d090f')], 0.25)
    x = w / 2
    for k in range(29):
        a = math.pi + k * math.pi / 28
        l.ink(l.shape([(x, 128), (x + 300 * math.cos(a - 0.022), 128 + 300 * math.sin(a - 0.022)), (x + 300 * math.cos(a + 0.022), 128 + 300 * math.sin(a + 0.022))]), '#b8232b')
    l.ink(l.words('CHALE', f('Impact', 118), x, 92, squeeze=1.3, track=7), '#fff4d8', 0, 0.4)
    l.ink(l.rect(56, 158, w - 56, 160.5), '#f2c749')
    l.ink(l.words('ICE COLD BEER', f('DIN Condensed Bold', 40), x, 184, track=9), '#f6d066')
    return l


def card():
    """the counter display's card: the poster's black and gold"""
    lb.K = 6
    w, h = MM['card']
    f = lb.font
    l = lb.Label(w, h, [(0, '#1c1813'), (1, '#0f0d0a')], 0.4)
    l.lattice(l.rect(0, 0, w, h), '#3a2d12', 26, 0.9)
    l.ink(l.rect(0, 0, w, 6), lb.GOLD, 0.6, 0.4)
    l.ink(l.rect(0, h - 6, w, h), lb.GOLD, 0.6, 0.4)
    l.paste(lb.EMBLEM, 76, h / 2, 118, 0.2, 0.4)
    l.ink(l.words('HAPPYBROTHER', f('DIN Condensed Bold', 41), 257, 50, track=0.6), lb.FLAT_GOLD, 0.5, 0.5)
    l.ink(l.words('HERBAL BITTERS', f('DIN Condensed Bold', 30), 257, 87, track=2.2), '#fbf3dc')
    l.ink(l.rect(163, 106, 351, 107.2), '#c9921f')
    l.ink(l.words('100% natural   first of the day', f('Georgia Italic', 14), 257, 124), '#e9c25a')
    return l


def sachet(l=None, behind=False):
    """one tot of bitters in a printed film pouch"""
    lb.K = 12
    w, h = MM['sachet']
    f = lb.font
    l = lb.Label(w, h, [(0, '#e6b32e'), (0.5, '#f4cc55'), (1, '#cf9518')], 0.30)
    l.foil[:] = 0.75
    if behind:
        l.ink(l.rect(4, 13, w - 4, h - 13, 2), '#191410', 0.1)
        l.ink(l.words('HERBAL BITTERS', f('DIN Condensed Bold', 7.4), w / 2, 21, track=0.4), '#f3cf62')
        l.lines(w / 2, 29, ['Roots and barks of the', 'Ghanaian forest in spirit.', '', 'Tear here. Take it neat', 'or with a mineral.', '', 'Not for persons under 18.', 'Drink responsibly.'], f('Arial', 2.9), '#f3e3bb')
        l.bars(w / 2 - 13, 62, 26, 14)
    else:
        l.lattice(l.rect(0, 9, w, h - 9), '#b9820f', 10, 0.5, 0.75)
        l.paste(lb.EMBLEM, w / 2, 33, 42, 0.25, 0.4)
        l.ink(l.shape([(0, 55), (w, 52), (w, 75), (0, 78)]), '#17120d', 0.1, 0.4)
        l.ink(l.words('HAPPYBROTHER', f('DIN Condensed Bold', 10.4), w / 2, 60.5, turn=3, track=0.2), lb.FLAT_GOLD, 0.6, 0.4)
        l.ink(l.words('HERBAL BITTERS', f('DIN Condensed Bold', 7.6), w / 2, 69.6, turn=3, track=0.5), '#fbf3dc')
        l.ink(l.words('30 ml   42% vol', f('DIN Condensed Bold', 5.0), w / 2, 82, track=0.4), '#17120d')
    # the seals, crimped, at its head and foot; the nick to tear it by
    for a, b in ((0, 8), (h - 8, h)):
        yy = np.mgrid[0:l.H, 0:l.W][0] / lb.K
        l.ink(l.rect(0, a, w, b), '#d9a52a', 0.8)
        l.up += 0.8 * np.where((yy >= a) & (yy < b), np.sin(yy * 2 * math.pi / 1.15), 0)
    return l


def carton():
    lb.K = 8
    w, h = MM['carton']
    f = lb.font
    l = lb.Label(w, h, '#15110d', 0.45)
    l.ink(l.rect(0, 0, w, 5), lb.GOLD, 0.6)
    l.ink(l.rect(0, h - 5, w, h), lb.GOLD, 0.6)
    l.paste(lb.EMBLEM, 32, h / 2, 48, 0.2, 0.3)
    l.ink(l.words('HAPPYBROTHER', f('DIN Condensed Bold', 16.5), 104, 23, track=0.2), lb.FLAT_GOLD, 0.5)
    l.ink(l.words('50 SACHETS', f('DIN Condensed Bold', 13), 104, 41, track=1.2), '#fbf3dc')
    l.ink(l.words('a tot at a time', f('Georgia Italic', 7), 104, 53), '#e9c25a')
    return l


def badge():
    lb.K = 10
    l = lb.Label(90, 90, GREY, 0.4)
    l.a[:] = 0
    m = l.oval(45, 45, 43)
    l.ink(m, '#f5f2ea', 0, 0.3)
    l.a = np.maximum(l.a, m)
    l.paste(lb.EMBLEM, 45, 45, 81, 0.1, 0.2)
    return l


def cold():
    """the cool box's own front: moulded plastic, its maker's word pressed in, a stripe"""
    lb.K = 5
    w, h = MM['cold']
    l = lb.Label(w, h, GREY, 0.46)
    l.a[:] = 0
    l.up += 2.0 * l.edge(l.rect(10, 10, w - 10, h - 10, 16), 3)
    white(l, l.words('CHALE', lb.font('Impact', 58), w / 2, 78, squeeze=1.2, track=4), '#f4f1e8', 0.4)
    white(l, l.words('COOL BOX', lb.font('DIN Condensed Bold', 27), w / 2, 126, track=9), '#f4f1e8', 0.4)
    return l


# ---------------------------------------------------------------- stuff
def ice(n=640, mm=500, count=1500):
    """broken ice from above: lumps with cut faces and melted edges, heaped one on another"""
    g = np.random.default_rng(5)
    k = n / mm
    H = np.zeros((n, n), np.float32)
    C, W, F = np.zeros((n, n), np.float32), np.zeros((n, n), np.float32), np.zeros((n, n, 2), np.float32)
    for i in range(count):
        s = g.choice([9, 12, 15, 19], p=[.35, .3, .2, .15]) * g.uniform(0.8, 1.2) * k
        x, y = g.uniform(-s, n + s), g.uniform(-s, n + s)
        q, _ = np.linalg.qr(g.normal(size=(3, 3)))
        half = s * np.array([1, g.uniform(.7, 1), g.uniform(.5, .9)])
        nr = np.vstack([q, -q, *[(v / np.linalg.norm(v))[None] for v in g.normal(size=(7, 3))]])
        d = np.concatenate([half, half, np.full(7, s * 1.02) * g.uniform(.78, 1.05, 7)])
        r = int(s * 1.8) + 2
        x0, x1, y0, y1 = max(0, int(x) - r), min(n, int(x) + r), max(0, int(y) - r), min(n, int(y) + r)
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dx, dy = xx - x, yy - y
        up, dn = nr[nr[:, 2] > 0.06], nr[nr[:, 2] < -0.06]
        du, dd = d[nr[:, 2] > 0.06], d[nr[:, 2] < -0.06]
        zt = np.stack([(e - v[0] * dx - v[1] * dy) / v[2] for v, e in zip(up, du)])
        zb = np.stack([(e - v[0] * dx - v[1] * dy) / v[2] for v, e in zip(dn, dd)]).max(0)
        # (the faces run into each other as melting ice does)
        w = np.exp(-(zt - zt.min(0)) / (0.055 * s + 0.4))
        w /= w.sum(0)
        top = (zt * w).sum(0)
        on = top > zb
        if not on.any():
            continue
        old = H[y0:y1, x0:x1]
        base = np.percentile(old[on], 55) + 0.32 * s
        z = top + base
        hit = on & (z > old)
        fx, fy = (w * up[:, 0, None, None]).sum(0), (w * up[:, 1, None, None]).sum(0)
        H[y0:y1, x0:x1] = np.where(hit, z, old)
        F[y0:y1, x0:x1][hit] = np.stack([fx, fy], -1)[hit]
        # cloudy in its heart, white where an edge is worn
        core = np.exp(-((dx / s) ** 2 + (dy / s) ** 2) * 1.6)
        C[y0:y1, x0:x1][hit] = (core * g.uniform(0.0, 1.0))[hit]
        W[y0:y1, x0:x1][hit] = (1 - w.max(0))[hit]
    deep = np.clip((blur(H, 22 * k) - H) / (14 * k), -1, 1)
    # (light runs all through a heap of it: the gaps are blue-grey, not dark, and each lump is milky more than it is edged)
    ao = np.clip(1 - 0.40 * np.clip(deep + 0.15, 0, 1) - 0.20 * np.clip((blur(H, 7 * k) - H) / (5 * k), 0, 1), 0.45, 1)
    t = np.clip(0.46 + 0.46 * C + 0.30 * W + 0.30 * (noise(n, n, 9, 3, 7) - 0.5) + 0.25 * (noise(n, n, 40, 3, 8) - 0.5), 0, 1)[..., None]
    c = (np.array([170, 189, 198]) * (1 - t) + np.array([236, 243, 246]) * t) * (0.66 + 0.34 * ao[..., None])
    nrm = np.dstack([0.6 * F[..., 0], -0.6 * F[..., 1], np.clip(0.5 + (H - blur(H, 60)) / (60 * k), 0, 1)])
    return c, np.zeros((n, n)), nrm, np.dstack([ao, 0.16 + 0.16 * C, np.zeros((n, n))])


def cells(w, h, count, seed):
    """which of `count` seeds each pixel is nearest to, and how far off the next one is"""
    g = np.random.default_rng(seed)
    p = np.stack([g.uniform(0, w, count), g.uniform(0, h, count)], 1).astype(np.float32)
    own, d0, d1 = np.zeros((h, w), np.int32), np.full((h, w), 1e9, np.float32), np.full((h, w), 1e9, np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = int(3.2 * math.sqrt(w * h / count))
    for i, (x, y) in enumerate(p):
        a, b, c, e = max(0, int(y) - r), min(h, int(y) + r), max(0, int(x) - r), min(w, int(x) + r)
        d = np.hypot(xx[a:b, c:e] - x, (yy[a:b, c:e] - y))
        o0, o1 = d0[a:b, c:e], d1[a:b, c:e]
        near = d < o0
        o1[:] = np.where(near, o0, np.minimum(o1, d))
        o0[:] = np.where(near, d, o0)
        own[a:b, c:e][near] = i
    return own, d1 - d0


def zinc(w=640, h=256):
    """a galvanised bath: the zinc's flakes, scratches, white bloom where water has stood"""
    own, gap = cells(w, h, 900, 3)
    g = np.random.default_rng(4)
    # (its flakes: seen by a shade and a slight lean, not a patchwork)
    v, a = g.uniform(0.76, 0.88, 900)[own], g.uniform(0, 2 * math.pi, 900)[own]
    fine = noise(w, h, 3, 2, 8)
    v = v * (0.94 + 0.12 * fine) - 0.015 * np.exp(-gap / 0.8)
    bloom = np.clip((noise(w, h, 70, 5, 9) - 0.52) * 5, 0, 1) * np.clip(np.linspace(0.25, 1.3, h), 0, 1)[:, None]
    s = np.zeros((h, w), np.float32)
    from PIL import ImageDraw
    im = Image.new('L', (w * 2, h * 2), 0)
    d = ImageDraw.Draw(im)
    for _ in range(90):
        x, y, t, q = g.uniform(0, 2 * w), g.uniform(0, 2 * h), g.normal(0, 0.5), g.uniform(20, 130)
        d.line([x, y, x + q * math.cos(t), y + q * math.sin(t)], fill=int(g.uniform(60, 200)), width=1)
    s = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255
    c = np.array([176, 182, 186]) * v[..., None] * 1.1
    c = c * (1 - 0.55 * bloom[..., None]) + np.array([214, 214, 208]) * 0.55 * bloom[..., None] + 40 * s[..., None]
    n = np.dstack([0.022 * np.cos(a) + 0.10 * (fine - 0.5), 0.022 * np.sin(a) + 0.10 * (noise(w, h, 3, 2, 11) - 0.5), np.full((h, w), 0.5)])
    return c, np.zeros((h, w)), n, np.dstack([np.ones((h, w)), 0.50 + 0.10 * g.uniform(0, 1, 900)[own] + 0.3 * bloom, 0.8 - 0.6 * bloom])


def tray(n=380):
    """a steel tray from above: turned on a lathe, scratched by glasses"""
    yy, xx = np.mgrid[0:n, 0:n] - (n - 1) / 2
    r = np.hypot(xx, yy)
    g = np.random.default_rng(6)
    line = np.interp(r, np.arange(n), g.normal(size=n))
    arc = noise(n, n, 60, 3, 12)
    from PIL import ImageDraw
    im = Image.new('L', (n * 2, n * 2), 0)
    d = ImageDraw.Draw(im)
    for _ in range(70):
        x, y, q, t = g.uniform(0, 2 * n), g.uniform(0, 2 * n), g.uniform(20, 160), g.uniform(0, 360)
        d.arc([x - q, y - q, x + q, y + q], t, t + g.uniform(8, 40), fill=int(g.uniform(70, 220)))
    s = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255
    v = 0.80 + 0.018 * line + 0.05 * (arc - 0.5) + 0.12 * s
    c = np.array([206, 208, 210]) * v[..., None]
    u = np.dstack([xx, -yy]) / np.maximum(r, 1)[..., None]
    return c, np.zeros((n, n)), np.dstack([u * (0.05 * line)[..., None], np.full((n, n), 0.5)]), np.dstack([np.ones((n, n)), 0.24 + 0.05 * np.abs(line) + 0.25 * s, np.full((n, n), 1.0)])


def alu(n=248):
    """a head pan's aluminium: rubbed bright, dented, dull in its hollows"""
    b = noise(n, n, 46, 4, 21)
    line = noise(n, n, 3, 2, 22)
    v = 0.74 + 0.22 * (b - 0.5) + 0.10 * (line - 0.5)
    c = np.array([202, 203, 202]) * v[..., None]
    nr = relief(blur(noise(n, n, 40, 2, 23), 6), 26)
    return c, np.zeros((n, n)), np.dstack([nr, np.full((n, n), 0.5)]), np.dstack([np.ones((n, n)), 0.36 + 0.28 * np.clip(0.5 - (b - 0.5) * 2, 0, 1), np.full((n, n), 0.95)])


def wood(w=380, h=128, tint=(104, 62, 34), seed=31, varnish=0.26):
    """a board, varnished: long grain, a knot or two of darker figure"""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    # (the figure runs along the board: its lumps ten times as long as they are high)
    long = lambda cell, sd: np.asarray(Image.fromarray(noise(max(8, w // 10), h, cell, 3, sd)).resize((w, h), Image.BICUBIC))
    warp = long(40, seed) * 14 + long(12, seed + 1) * 2.4
    ring = 0.5 + 0.5 * np.sin(y * 0.30 + warp)
    fib = np.asarray(Image.fromarray(np.random.default_rng(seed + 2).random((h, max(2, w // 26))).astype(np.float32)).resize((w, h), Image.BICUBIC))
    v = 0.72 + 0.30 * ring ** 1.6 + 0.26 * (fib - 0.5)
    c = np.array(tint) * v[..., None] * 1.05
    up = blur(v, 1.2)
    return c, np.zeros((h, w)), np.dstack([relief(up, 1.6), np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), varnish + 0.12 * (1 - fib), np.zeros((h, w))])


def sleeve(w=128, h=508):
    """thin plastic cups one in another: rim over rim, milky where many walls lie together"""
    rims = 60
    y = np.mgrid[0:h, 0:w][0].astype(np.float32) / h * rims
    f = y % 1
    lip = np.exp(-((f - 0.30) / 0.17) ** 2)
    g = np.random.default_rng(41).uniform(0.93, 1.03, rims + 1)[y.astype(int)]
    dark = np.exp(-((f - 0.86) / 0.13) ** 2)
    v = (0.80 + 0.24 * lip - 0.30 * dark) * g
    c = np.array([226, 233, 236]) * v[..., None]
    ny = -np.gradient(lip, axis=0) * 2.6
    return c, np.zeros((h, w)), np.dstack([np.zeros((h, w)), np.clip(ny, -0.75, 0.75), 0.5 + 0.3 * lip]), np.dstack([1 - 0.45 * dark, np.full((h, w), 0.18), np.zeros((h, w))])


def lime(n=168):
    """a slice of lime: the rind, its white, nine wedges of wet flesh between their skins"""
    yy, xx = (np.mgrid[0:n, 0:n] - (n - 1) / 2) / (n / 2 - 2)
    r, a = np.hypot(xx, yy), np.arctan2(yy, xx)
    g = np.random.default_rng(71)
    at = np.sort((np.arange(9) + g.uniform(-0.16, 0.16, 9)) / 9 * 2 * math.pi - math.pi)
    d = np.min([np.abs((a - t + math.pi) % (2 * math.pi) - math.pi) for t in at], axis=0) * r            # (from the nearest skin between two wedges)
    flesh = np.clip((d - 0.022) / 0.05, 0, 1) * np.clip((0.835 - r) / 0.05, 0, 1) * np.clip((r - 0.09) / 0.05, 0, 1)
    # the little sacs of juice: long, from the middle outwards
    k = noise(n * 2, n, 9, 3, 72)
    u, v = ((a + math.pi) / (2 * math.pi) * (n * 2 - 1)).astype(int), np.clip(r * 46, 0, n - 1).astype(int)
    soft = lambda q: (2 * q + np.roll(q, 1, 0) + np.roll(q, -1, 0) + np.roll(q, 1, 1) + np.roll(q, -1, 1)) / 6
    sac = soft(k[v, u])
    c = np.array([196, 214, 112]) * (0.74 + 0.52 * sac)[..., None]
    pith = np.array([232, 238, 200]) * np.ones((n, n, 1))
    c = pith * (1 - flesh[..., None]) + c * flesh[..., None]
    rind = np.clip((r - 0.925) / 0.03, 0, 1)[..., None]
    c = c * (1 - rind) + np.array([74, 128, 40]) * rind
    up = soft(flesh * (0.5 * sac - 0.35))
    return c, np.zeros((n, n)), np.dstack([relief(up, 1.5), np.full((n, n), 0.5)]), np.dstack([np.ones((n, n)), 0.42 - 0.24 * flesh, np.zeros((n, n))])


def citrus(n, flesh, white, peel, wedges, seed, thin=0.90):
    """a slice of orange or lemon: as the lime's, its sacs told apart, drops of juice shining in them, pores in its peel"""
    k = 2 * n                                       # (drawn at twice the size)
    yy, xx = (np.mgrid[0:k, 0:k] - (k - 1) / 2) / (k / 2 - 3)
    r, a = np.hypot(xx, yy), np.arctan2(yy, xx)
    g = np.random.default_rng(seed)
    at = np.sort((np.arange(wedges) + g.uniform(-0.17, 0.17, wedges)) / wedges * 2 * math.pi - math.pi)
    off = np.stack([(a - t + math.pi) % (2 * math.pi) - math.pi for t in at])
    d = np.min(np.abs(off), axis=0) * r
    which = np.argmin(np.where(off >= 0, off, 9), axis=0)
    heart = 0.075 + 0.02 * np.sin(3 * a + seed)
    skin = 0.007 + 0.006 * r
    on = np.clip((d - skin) / 0.014, 0, 1) * np.clip((thin - 0.03 + 0.012 * np.sin(a * wedges) - r) / 0.03, 0, 1) * np.clip((r - heart) / 0.05, 0, 1)
    # its sacs: seeds along each wedge, long towards the middle, each told from the next by a pale skin
    m = 1500
    ra, an = np.sqrt(g.uniform(0.01, 0.80, m)), g.uniform(-math.pi, math.pi, m)
    P = np.stack([ra * np.cos(an), ra * np.sin(an)], 1)
    d0, d1, own = np.full((k, k), 9.0), np.full((k, k), 9.0), np.zeros((k, k), int)
    for i, (x, y) in enumerate(P):
        R = 0.16
        x0, x1, y0, y1 = (int(np.clip((v + s_ * R) * (k / 2 - 3) + k / 2, 0, k)) for v, s_ in ((x, -1), (x, 1), (y, -1), (y, 1)))
        c, s_ = math.cos(an[i]), math.sin(an[i])
        u, v = (xx[y0:y1, x0:x1] - x), (yy[y0:y1, x0:x1] - y)
        e = np.hypot((u * c + v * s_) / 3.4, -u * s_ + v * c)
        o0, o1 = d0[y0:y1, x0:x1], d1[y0:y1, x0:x1]
        near = e < o0
        o1[:] = np.where(near, o0, np.minimum(o1, e))
        o0[:] = np.where(near, e, o0)
        own[y0:y1, x0:x1][near] = i
    edge = np.clip(1 - (d1 - d0) / 0.010, 0, 1)
    tone = g.uniform(0.78, 1.12, m)[own] * g.uniform(0.92, 1.07, wedges)[which] * (0.90 + 0.20 * noise(k, k, 60, 3, seed + 3))
    c = np.array(flesh, float) * (tone * (0.90 + 0.16 * r))[..., None]
    c = c * (1 - 0.30 * edge[..., None]) + (0.35 * np.array(flesh, float) + 0.65 * np.array(white, float)) * 0.30 * edge[..., None]
    pith = np.array(white, float) * (0.97 + 0.05 * noise(k, k, 14, 3, seed + 1))[..., None]
    c = pith * (1 - on[..., None]) + c * on[..., None]
    pores = np.clip((noise(k, k, 5, 2, seed + 2) - 0.55) * 5, 0, 1)
    rind = np.clip((r - (thin + 0.045)) / 0.02, 0, 1)[..., None]
    c = c * (1 - rind) + np.array(peel, float) * (1 - 0.16 * pores[..., None]) * rind
    up = blur(on * (0.55 * np.clip((d1 - d0) / 0.03, 0, 1) - 0.25), 2)
    half = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((n, n), Image.BOX))
    c, up, on = np.stack([half(c[..., j]) for j in range(3)], -1), half(up), half(on)
    return c, np.zeros((n, n)), np.dstack([relief(up, 1.7), np.full((n, n), 0.5)]), np.dstack([np.ones((n, n)), 0.44 - 0.28 * on, np.zeros((n, n))])


def pine(w=164, h=152):
    """a quarter of a slice of pineapple, its middle in the lower left corner: hard heart, long fibres with the light in them, the
    seeds under the skin, and the skin cut through; past it more of the skin, for the edge's own face"""
    k = 3
    yy, xx = np.mgrid[0:h * k, 0:w * k].astype(float)
    x, y = xx / (h * k), 1 - yy / (h * k)
    r, a = np.hypot(x, y) / 0.97, np.arctan2(y, x)
    g = np.random.default_rng(81)
    # (fibres: noise round the heart, drawn out along the way from it)
    n1 = noise(900, 120, 9, 3, 82)
    n2 = noise(900, 120, 30, 3, 83)
    u, v = np.clip(a / (math.pi / 2) * 640 + 6 * np.sin(r * 9), 0, 899).astype(int), np.clip(r * 60, 0, 119).astype(int)
    f, lump_ = n1[v, u], n2[v, u]
    heart = np.clip((0.26 - r) / 0.05, 0, 1)
    c = np.array([250, 212, 84]) * (0.76 + 0.42 * f + 0.16 * (lump_ - 0.5))[..., None]
    c = c * (1 - heart[..., None]) + np.array([248, 230, 150]) * (0.90 + 0.16 * f)[..., None] * heart[..., None]
    deep = np.clip((0.40 - f) * 5, 0, 1) * (1 - heart) * np.clip((r - 0.3) * 4, 0, 1)
    c = c * (1 - 0.28 * deep[..., None] * np.array([0.35, 0.75, 1.3]))
    for _ in range(9):
        q, t = g.uniform(0.76, 0.87), g.uniform(0.06, math.pi / 2 - 0.06)
        e = np.hypot((r - q) / 0.022, (a - t) * q / 0.011)
        on = np.clip(1.3 - e, 0, 1)[..., None]
        c = c * (1 - on) + np.array([112, 62, 22]) * on
    # the skin: scallops of its eyes, green gone gold and brown
    eye = 0.5 + 0.5 * np.cos(a * 22)
    skin = np.clip((r - 0.925 - 0.018 * eye) / 0.012, 0, 1)[..., None]
    tan = np.array([150, 116, 40]) * (0.62 + 0.62 * noise(w * k, h * k, 16, 4, 84))[..., None] + np.array([-34, 6, -14]) * eye[..., None]
    c = c * (1 - skin) + tan * skin
    half = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((w, h), Image.BOX))
    c, up, gl = np.stack([half(c[..., j]) for j in range(3)], -1), half(0.5 * f), half(skin[..., 0])
    return c, np.zeros((h, w)), np.dstack([relief(up, 2.0), np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), 0.30 + 0.34 * gl, np.zeros((h, w))])


def mint(w=212, h=128):
    """a leaf of mint from its tip (left) to its foot: the upper half of a leaf photographed for Poly Haven's potted_plant_02 (CC0), its veins and
    puckers as they are, its green a mint's"""
    at = lb.ROOT / 'tools/veg/textures/polyhaven/potted_plant_02'
    im, nr = Image.open(at / 'potted_plant_02_leaves_diff_2k.jpg').convert('RGB'), Image.open(at / 'potted_plant_02_leaves_nor_gl_2k.jpg').convert('RGB')
    # (from under its tip to where its two lobes part, as wide as it is there)
    x0, x1, y0, y1 = 1010, 1520, 985, 1735
    cut = lambda q: q.crop((x0, y0, x1, y1)).rotate(-90, expand=True).resize((w, h), Image.LANCZOS).transpose(Image.FLIP_LEFT_RIGHT)
    c, n = np.asarray(cut(im), np.float32), np.asarray(cut(nr), np.float32) / 127.5 - 1
    v = c.mean(-1)
    # (past its edge the picture goes on in the leaf's own green: a corner of a tooth lies there, and the smaller pictures mix it in)
    off = np.clip((52 - blur(v, 2)) / 16, 0, 1)
    v, n = v * (1 - off) + np.median(v) * off, n * (1 - off[..., None])
    pale = np.clip((v - np.median(v)) / 70, -0.6, 1)[..., None]                # (its veins are the light part of it)
    base = np.array([74, 138, 52]) * (1 + 0.55 * np.minimum(pale, 0))
    c = base * (1 - np.maximum(pale, 0)) + np.array([152, 196, 104]) * np.maximum(pale, 0)
    # (turned with the picture: what leaned along the leaf leans across the page)
    nx, ny = n[..., 1], n[..., 0]
    return c, np.zeros((h, w)), np.dstack([np.clip(1.5 * nx, -0.8, 0.8), np.clip(1.5 * ny, -0.8, 0.8), np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), np.full((h, w), 0.46), np.zeros((h, w))])


def stripe(w=40, h=152, turns=3):
    """a paper straw's: a stripe in the straw's own colour climbing round it, `turns` of it over the picture's height"""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    f = np.abs(((1 - (y + 0.5) / h) * turns + (x + 0.5) / w) % 1 * 2 - 1)
    on = np.clip((f - 0.5) * h / turns * 0.5 / 1.2 + 0.5, 0, 1)
    fib = 0.96 + 0.08 * (noise(w, h, 5, 2, 91) - 0.5)
    c = (np.array([238, 233, 222]) * (1 - on[..., None]) + np.array([128, 128, 128]) * on[..., None]) * fib[..., None]
    return c, on, np.dstack([np.zeros((h, w, 2)), np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), np.full((h, w), 0.55), np.zeros((h, w))])


def parasol(w=160, h=96):
    """one of the eight panels of a paper umbrella for a glass, from its middle (left) to its hem: printed on paper dyed the stand's colour"""
    k = 3
    y, x = np.mgrid[0:h * k, 0:w * k].astype(float)
    r, t = (x + 0.5) / (w * k), ((y + 0.5) / (h * k) - 0.5) * math.pi / 4
    X, Y = r * np.cos(t), r * np.sin(t)
    paper = 0.93 + 0.14 * (noise(w * k, h * k, 14, 4, 95) - 0.5)
    c, own = np.full((h * k, w * k, 3), 128.0), np.ones((h * k, w * k))

    def ink(on, rgb):
        nonlocal c, own
        on = np.clip(on, 0, 1)
        c = c * (1 - on[..., None]) + np.array(rgb, float) * on[..., None]
        own = own * (1 - on)
    soft = 90.0
    ink((0.006 - np.abs(r - 0.955)) * soft * 2, (250, 246, 232))
    ink((r - 0.975) * soft, (244, 196, 40))
    ink((0.020 - np.abs(r - 0.33 - 0.012 * np.cos(t * 48))) * soft, (250, 246, 232))
    ink((0.13 - r) * soft, (244, 196, 40))
    # leaves, then two flowers of five petals: a large one in the panel's middle and half of one over each fold
    for cx, cy, a, L in ((0.60, 0.145, 0.9, 0.105), (0.60, -0.145, -0.9, 0.105), (0.80, 0.10, 2.3, 0.09), (0.80, -0.10, -2.3, 0.09), (0.47, 0.0, 0.0, 0.07)):
        u, v = (X - cx) * math.cos(a) + (Y - cy) * math.sin(a), -(X - cx) * math.sin(a) + (Y - cy) * math.cos(a)
        ink((1 - (u / L) ** 2 - (v / (0.34 * L)) ** 2) * 5, (52, 128, 62))
    for cx, cy, R, rgb, heart, a0 in ((0.66, 0.0, 0.118, (252, 250, 244), (236, 120, 40), 0.3), (0.80 * math.cos(math.pi / 8), 0.80 * math.sin(math.pi / 8), 0.085, (250, 214, 90), (200, 40, 50), 1.1), (0.80 * math.cos(math.pi / 8), -0.80 * math.sin(math.pi / 8), 0.085, (250, 214, 90), (200, 40, 50), 1.1)):
        q, a = np.hypot(X - cx, Y - cy), np.arctan2(Y - cy, X - cx) - a0
        petal = R * (0.62 + 0.38 * np.abs(np.cos(2.5 * a)) ** 0.7)
        ink((petal - q) * soft, rgb)
        ink((0.004 - np.abs(np.sin(2.5 * a)) * q) * soft * 1.4 * (q < petal * 0.8), tuple(0.80 * v for v in rgb))
        ink((0.30 * R - q) * soft, heart)
    c = c * paper[..., None]
    half = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((w, h), Image.BOX))
    return np.stack([half(c[..., j]) for j in range(3)], -1), half(own), np.dstack([relief(half(paper) * 2, 0.6), np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), np.full((h, w), 0.72), np.zeros((h, w))])


def plastic(w=248, h=256):
    """moulded plastic in the stand's own colour: fine grain, scuffs"""
    b, s = noise(w, h, 50, 5, 51), np.clip((noise(w, h, 24, 5, 52) - 0.62) * 8, 0, 1)
    v = 0.98 + 0.10 * (b - 0.5)
    c = np.array([128, 128, 128]) * v[..., None] * (1 - 0.10 * s[..., None])
    return c, 1 - 0.35 * s, np.dstack([relief(noise(w, h, 3, 2, 53), 0.5), np.full((h, w), 0.5)]), np.dstack([np.ones((h, w)), 0.44 + 0.22 * s, np.zeros((h, w))])


def main():
    L = [{'albedo': np.zeros((N, N, 4), np.float32) + 128, 'normal': np.zeros((N, N, 3), np.float32) + 128, 'orm': np.zeros((N, N, 3), np.float32) + np.array([255, 140, 0])} for _ in range(2)]
    for q in L:
        q['albedo'][..., 3] = 255
    for name, make, k in (('lager', crate_lager, {}), ('stout', crate_stout, {}), ('gold', crate_gold, {}), ('kola', crate_kola, {}), ('head', head, dict(dirt=0.05)), ('card', card, dict(dirt=0.1)),
                          ('sachet', sachet, dict(dirt=0.1)), ('sachet-back', lambda: sachet(behind=True), dict(dirt=0.1)), ('carton', carton, dict(dirt=0.15)), ('badge', badge, dict(dirt=0.2)), ('cold', cold, {})):
        lay(L, name, *printed(name, make(), **k))
    for name, made in (('lime', lime()), ('orange', citrus(168, (252, 150, 26), (252, 228, 178), (240, 128, 14), 10, 201)), ('lemon', citrus(128, (244, 218, 92), (250, 244, 214), (240, 200, 40), 9, 202, 0.86)), ('pine', pine()), ('mint', mint()), ('stripe', stripe()), ('parasol', parasol()), ('ice', ice()), ('zinc', zinc()), ('tray', tray()), ('alu', alu()), ('wood', wood()), ('plank', wood(640, 120, (150, 112, 74), 61, 0.55)), ('sleeve', sleeve()), ('plastic', plastic())):
        lay(L, name, *made)
    OUT.mkdir(parents=True, exist_ok=True)
    for k, q in enumerate(L):
        for m, a in q.items():
            Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(OUT / f'layer{k}_{m}.png')
    if '--sheet' in sys.argv:
        o = Image.new('RGB', (2048, 2048), (90, 90, 90))
        for k in range(2):
            o.paste(Image.open(OUT / f'layer{k}_albedo.png').convert('RGB'), (k * 1024, 0))
            o.paste(Image.open(OUT / f'layer{k}_normal.png').convert('RGB'), (k * 1024, 1024))
        o.save(sys.argv[sys.argv.index('--sheet') + 1], quality=90)
    print('2 layers')


if __name__ == '__main__':
    main()
