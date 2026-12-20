"""The market shed, its tarpaulins, and the coconut cart (docs/worklog/markets-market.md), 19 Dec 2026. Layer 3.

The shed is a bay 3.0 m wide and 2.6 deep: rough poles, a roof of four old corrugated sheets falling to the back, its
corrugations in the mesh at the sheets' own 76 mm. A bay carries the posts of its left side; the next bay, or `shed-end`,
gives the right. Two bays that differ in their sheets, their lean and what holds the roof down; a run takes them in any
order. The game draws both sides of a face, so a sheet is one skin.
"""
from kit import *
from hard import L as HARD, charts as hard_charts
from pile import cap, heap, pack, tints, under

L = Layer(3)
A = TEXT / 'ambientcg'
amb = lambda n, k, linear=True: photo(next((A / n).glob(f'*_{k}.jpg')), linear)
T3 = dict(layer=3, kind=TEX)
BAY, DEEP = 3.0, 2.6


def charts():
    steel, sr = amb('CorrugatedSteel005', 'Color'), amb('Metal041B', 'Color')
    w, h = 236, 440                                                  # a sheet, 0.84 x 2.9 m: v 0 its upper end
    lum = sr.mean(-1)
    redness = np.clip((sr[..., 0] / np.maximum(sr[..., 2], 1e-3) - 1.15) / 1.6, 0, 1)
    for k in range(4):
        g = np.random.default_rng(500 + k)
        y0, x0 = g.integers(0, 260), g.integers(0, 620)
        z = size(steel[y0:y0 + 760, x0:x0 + 400], w, h)
        z = z / z.mean((0, 1)) * hexlin('#a9adae') * (0.9 + 0.2 * fbm(w, h, 80, 510 + k))[..., None]
        y1, x1 = g.integers(0, 200), g.integers(0, 560)
        rc, rk = size(sr[y1:y1 + 820, x1:x1 + 440], w, h), size(redness[y1:y1 + 820, x1:x1 + 440], w, h)
        v, u = (np.mgrid[0:h, 0:w][0] + 0.5) / h, (np.mgrid[0:h, 0:w][1] + 0.5) / w
        # rust runs down from the nails, gathers at the lower end and the laps, lies in the valleys
        nails = np.zeros((h, w))
        for q in (0.06, 0.36, 0.66, 0.955):
            for e in np.arange(0.5, 11, 2) / 11:
                yy, xx = v - q, u - e - 0.004 * g.normal()
                nails += np.exp(-(xx / 0.016) ** 2) * np.where(yy > -0.006, np.exp(-np.maximum(yy, 0) / g.uniform(0.03, 0.14)), 0) * g.uniform(0.4, 1)
        streak = ndi.gaussian_filter1d(np.random.default_rng(520 + k).random((h, w)), 60, axis=0)
        streak = (streak - streak.mean()) / streak.std()
        old = (0.25, 0.5, 0.05, 0.75)[k]                             # how far gone the sheet is
        amount = np.clip(rk * (0.5 + old) + old * 0.9 - 0.42 + 0.55 * np.clip((v - 0.82) / 0.18, 0, 1) + 0.16 * streak + 0.9 * (fbm(w, h, 70, 530 + k) - 0.5) + 0.8 * nails, 0, 1)
        amount = ndi.gaussian_filter(amount, 0.6)
        rust = hexlin('#7a4a32') * (0.55 + 0.9 * (lum[y1:y1 + 820, x1:x1 + 440].mean() and size(lum[y1:y1 + 820, x1:x1 + 440], w, h) / lum.mean()))[..., None] * 0.75 + np.minimum(rc, 0.35) * 0.35
        dark = np.clip(fbm(w, h, 40, 540 + k) * 2 - 1.05, 0, 1)[..., None]
        rust = rust * (1 - 0.6 * dark)
        c = z * (1 - amount[..., None]) + rust * amount[..., None]
        valley = 0.5 + 0.5 * np.cos(u * 11 * 2 * np.pi)
        c = c * (0.80 + 0.20 * valley)[..., None]
        heads = np.zeros((h, w))
        for q in (0.06, 0.36, 0.66, 0.955):
            for e in np.arange(0.5, 11, 2) / 11:
                heads = np.maximum(heads, np.exp(-(((u - e) * w) ** 2 + ((v - q) * h) ** 2) / 3.0))
        c = c * (1 - 0.6 * heads[..., None])
        L.put(f'zinc{k}', 8 + 252 * k, 8, c, slope(2 * fbm(w, h, 24, 550 + k) + 1.5 * heads + 0.8 * amount * fbm(w, h, 4, 555 + k), 0.6), rough=0.42 + 0.48 * amount, metal=0.85 * (1 - amount), occ=0.8 + 0.2 * valley)
    # a tarpaulin: woven plastic, paint A, its folds kept from the bale, seams, dust lying in the sag, torn-thin pale places
    n = 440
    y, x = np.mgrid[0:n, 0:n]
    f1 = np.minimum(np.abs(np.mod(x / n * 4 + 0.015 * np.sin(y / 50), 1) - 0.5), np.abs(np.mod(y / n * 5 + 0.015 * np.sin(x / 60), 1) - 0.5))
    fold = 6 * np.exp(-(f1 / 0.018) ** 2) + 30 * fbm(n, n, 130, 561) + 10 * np.abs(fbm(n, n, 60, 562) - 0.5)
    wv = 0.5 + 0.5 * np.sin(x * 2 * np.pi / 4) * np.sin(y * 2 * np.pi / 4)
    dust = np.clip(fbm(n, n, 120, 563) * 2 - 0.85 + 0.15 * (fbm(n, n, 14, 564) - 0.5), 0, 1) * 0.7
    pale = np.clip(fbm(n, n, 90, 565) * 2.2 - 1.25, 0, 1) * 0.5 + 0.35 * np.exp(-(f1 / 0.012) ** 2)
    gg = GREY * (0.86 + 0.24 * wv) * (0.85 + 0.3 * fbm(n, n, 70, 566))
    c = np.repeat(gg[..., None], 3, 2)
    c = c * (1 - pale[..., None]) + np.array([0.42, 0.43, 0.43]) * pale[..., None]
    c = c * (1 - dust[..., None]) + hexlin('#9c7350') * 0.8 * dust[..., None]
    edge = np.minimum(np.minimum(x, n - 1 - x), np.minimum(y, n - 1 - y))
    hem = (edge < 12) * 1.0
    eyel = np.zeros((n, n))
    for q in np.linspace(16, n - 17, 8):
        for a, b in ((q, 7), (q, n - 8), (7, q), (n - 8, q)):
            eyel = np.maximum(eyel, np.exp(-((x - a) ** 2 + (y - b) ** 2) / 8.0))
    c = c * (1 - 0.15 * hem)[..., None] * (1 - 0.7 * eyel)[..., None]
    L.put('tarp', 8, 464, c, slope(fold + 1.5 * hem, 0.45), rough=0.55 + 0.35 * dust, occ=hollow(fold, 12, 0.4), alpha=np.clip(1 - dust - pale, 0, 1) * (1 - eyel))
    # rough poles: bark half off, grey underneath
    b = photo(next((BARK / 'jolcham_oak_bark_01').glob('*diff*')))
    s = size(b[100:360, 100:900], 440, 88)
    s = s / s.mean((0, 1)) * hexlin('#6b5946')
    bare = size(np.swapaxes(amb('Wood089', 'Color')[:, :200], 0, 1), 440, 88)
    bare = bare / bare.mean((0, 1)) * hexlin('#94877a')
    t = np.clip(fbm(440, 88, 60, 571) * 5 - 2.0, 0, 1)
    c = s * (1 - t[..., None]) + bare * t[..., None]
    knot = fbm(440, 88, 30, 572)
    L.put('pole', 464, 464, c * (0.8 + 0.4 * knot)[..., None], slope((1 - t) * 5 + s.mean(-1) * 30 + 2 * knot, 0.5), rough=0.9, occ=np.clip(0.6 + 2 * s.mean(-1), 0, 1))
    # a car's wheel seen from its side: tyre, steel rim with its slots, rust, red dust
    m = 248
    yy, xx = np.mgrid[0:m, 0:m] / ((m - 1) / 2) - 1
    r, th = np.hypot(xx, yy), np.arctan2(yy, xx)
    rb = size(amb('Rubber004', 'Color').mean(-1), m, m)
    c = np.repeat((0.04 * rb / rb.mean())[..., None], 3, 2)
    rim = r < 0.66
    ru = np.clip(fbm(m, m, 40, 581) * 2.4 - 0.95, 0, 1)
    steel_ = np.array([0.34, 0.34, 0.33]) * (0.8 + 0.4 * fbm(m, m, 20, 582))[..., None]
    steel_ = steel_ * (1 - ru[..., None]) + hexlin('#7a4a32') * ru[..., None]
    slot = (np.abs(r - 0.49) < 0.045) & (np.cos(th * 10) > 0.25)
    hub = r < 0.17
    bolts = sum(np.exp(-((xx - 0.26 * math.cos(q)) ** 2 + (yy - 0.26 * math.sin(q)) ** 2) / 0.0007) for q in np.arange(4) * math.pi / 2 + 0.4)
    c = np.where(rim[..., None], steel_, c)
    c = np.where((slot & rim)[..., None], 0.02, c)
    dust = np.clip(fbm(m, m, 60, 583) * 1.5 - 0.35, 0, 1)[..., None] * np.where(rim, 0.35, 0.7)[..., None]
    c = c * (1 - dust) + hexlin('#8b6a4c') * 0.75 * dust
    hgt = np.where(rim, 10 * np.clip((r - 0.2) * 1.2, 0, 0.4) - 12 * np.clip((r - 0.56) * 8, 0, 1) + 5 * hub, 0) - 5 * (slot & rim) + 4 * bolts + sum(1.4 * np.exp(-((r - q) / 0.01) ** 2) for q in (0.70, 0.75, 0.92))
    hgt = ndi.gaussian_filter(hgt.astype(float), 0.8)
    L.put('wheel', 464, 568, np.clip(c, 0, 1), slope(hgt, 0.5), rough=np.where(rim, 0.55 + 0.35 * ru, 0.9), metal=np.where(rim, 0.6 * (1 - ru), 0), occ=np.where((slot & rim), 0.3, 1))
    # the cart's painted boards: paint B over grey wood, worn through at the edges and by hands, two lines of paint C
    w, h = 280, 96
    wd = size(amb('PaintedWood007A', 'Color').mean(-1)[100:420, :940], w, h)
    wd = wd / ndi.gaussian_filter(wd, 24)
    v = (np.mgrid[0:h, 0:w][0] + 0.5) / h
    chip = np.clip((fbm(w, h, 12, 591) + 0.5 * fbm(w, h, 50, 592) + 0.35 * np.exp(-np.minimum(v, 1 - v) / 0.08)) * 4 - 3.95, 0, 1)
    paint = GREY * np.clip(wd, 0.6, 1.4) ** 0.5 * (0.85 + 0.3 * fbm(w, h, 40, 593))
    bare = hexlin('#93836c') * np.clip(wd, 0.4, 1.5)[..., None]
    split = np.exp(-((np.mod(v * 2, 1) - 0.02) / 0.02) ** 2)
    c = np.repeat(paint[..., None], 3, 2) * (1 - chip[..., None]) + bare * chip[..., None]
    grime = np.clip(fbm(w, h, 60, 594) * 1.6 - 0.6, 0, 1)[..., None] * 0.5
    c = (c * (1 - grime) + hexlin('#6d5238') * grime) * (1 - 0.75 * split)[..., None]
    L.put('cartside', 728, 568, c, slope(1.5 * wd + 1.2 * (1 - chip) - 4 * split, 0.5), rough=0.6 + 0.3 * chip, occ=1 - 0.6 * split, alpha=(1 - chip) * (1 - grime[..., 0]) * (1 - split))


# ------------------------------------------------------------------------------------------------------------- shapes
def zinc(m, k, at, along, across, length, wide, lv, waves=11, sag=0.0, curl=0.0, tone=(255, 255, 255)):
    """a corrugated sheet: from the middle of its upper edge `at`, down `along`, its width `across`"""
    r = L[f'zinc{k}']
    d, s = np.asarray(along, float), np.asarray(across, float)
    d, s = d / np.linalg.norm(d), s / np.linalg.norm(s)
    up = np.cross(s, d)
    up = up if up[1] > 0 else -up
    cols = waves * 2 if not lv else 1
    rows = [0.0, 1.0] if lv or not sag else [0.0, 0.5, 1.0]
    P, N, uv = [], [], []
    for q in rows:
        for e in range(cols + 1):
            u = e / cols
            z = (0.010 if e % 2 == 0 else -0.010) if not lv else 0.0
            z += curl * (max(0, q - 0.6) ** 2) * (1 + math.sin(u * 5)) - sag * 4 * q * (1 - q)
            P.append(np.asarray(at) + d * length * q + s * wide * (u - 0.5) + up * z)
            sl = 0.0
            N.append(up)
            uv.append((r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * q))
    P, n1 = np.array(P), cols + 1
    I = []
    for j in range(len(rows) - 1):
        for e in range(cols):
            a = j * n1 + e
            I += [a, a + 1, a + n1 + 1, a, a + n1 + 1, a + n1]
    I = np.array(I).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    bad = fn @ up < 0
    I[bad] = I[bad][:, ::-1]
    # (each corrugation's flank flat: the ridges read in the light as they do on a roof)
    if not lv:
        P2, uv2, I2, N2 = [], [], [], []
        for t in I:
            n = np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]])
            n /= np.linalg.norm(n)
            for v in t:
                # (softened towards the ridge)
                P2.append(P[v]); uv2.append(uv[v]); N2.append((n * 0.75 + up * 0.25) / np.linalg.norm(n * 0.75 + up * 0.25)); I2.append(len(I2))
        P, uv, I, N = np.array(P2), uv2, I2, N2
    return m.add(P, N, uv, I, colour=tone, **T3)


def pole(m, a, b, r0, r1, lv, g, sides=6):
    """a rough pole between two points, never quite straight"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    r = L['pole']
    if lv:
        m.tube(a, b, r0, sides=3, r1=r1, kind=PLAIN, colour='#75654f', gloss=15)
        return m
    t = (b - a) / np.linalg.norm(b - a)
    u = np.cross(t, (0, 0, 1) if abs(t[2]) < 0.8 else (1, 0, 0))
    u /= np.linalg.norm(u)
    v = np.cross(t, u)
    ln = np.linalg.norm(b - a)
    rings, uv = [], []
    for q in (0.0, 0.55, 1.0):
        c = a + (b - a) * q + (u * g.uniform(-0.02, 0.02) + v * g.uniform(-0.02, 0.02)) * (q == 0.55) * ln / 2.4
        rr = r0 + (r1 - r0) * q
        rings.append([c + rr * (math.cos(w) * u + math.sin(w) * v) for w in [2 * math.pi * (e % sides) / sides for e in range(sides + 1)]])
        uv.append([(r[0] + (r[2] - r[0]) * min(1, q * ln / 3.0), r[1] + (r[3] - r[1]) * e / sides) for e in range(sides + 1)])
    for c, d, show in ((rings[0], -t, a[1] > 0.1), (rings[-1], t, True)):      # (its sawn ends)
        if show:
            i = [x for e in range(1, sides - 1) for x in ((0, e, e + 1) if np.dot(np.cross(c[1] - c[0], c[2] - c[0]), d) > 0 else (0, e + 1, e))]
            m.add(np.array(c[:sides]), np.tile(d, (sides, 1)), None, i, kind=PLAIN, colour='#84705a', occ=200, gloss=10)
    return loft(m, rings, uv, **T3)


def posts(m, x, g, lv, hf=2.42, hb=2.12):
    z = DEEP / 2 - 0.12
    for zz, h in ((-z, hf), (z, hb)):
        pole(m, (x + g.uniform(-0.03, 0.03), 0, zz + g.uniform(-0.03, 0.03)), (x, h, zz), 0.052 * g.uniform(0.9, 1.1), 0.043, lv, g)
        # (set in a collar of cement)
        if not lv:
            m.lathe([(0.115, 0.0), (0.09, 0.035), (0.05, 0.05)], 7, mid=(x, 0, zz), kind=PLAIN, colour='#8f8a80', gloss=15)
    pole(m, (x, hf - 0.02, -z - 0.28), (x, hb - 0.02, z + 0.2), 0.042, 0.036, lv, g, 5)                    # the rafter
    return m


def bay(kind, lv):
    g = np.random.default_rng(600 + kind)
    m = Mesh()
    hf, hb = 2.42, 2.12
    z = DEEP / 2 - 0.12
    posts(m, -BAY / 2, g, lv)
    slope_ = (hb - hf) / (2 * z)
    at = lambda zz: hf + (zz + z) * slope_
    # purlins along the run (they reach the next bay's rafter)
    for zz in ((-z - 0.2, 0.0, z + 0.12) if not lv else ()):
        y = at(zz) + 0.055
        pole(m, (-BAY / 2 - 0.06, y + g.uniform(-0.006, 0.006), zz), (BAY / 2 + 0.06, y, zz + g.uniform(-0.03, 0.03)), 0.034, 0.028, lv, g, 4)
    # braces at the front posts
    if not lv:
        pole(m, (-BAY / 2, 1.85, -z), (-BAY / 2 + 0.5, at(-z) - 0.01, -z), 0.024, 0.02, lv, g, 4)
        if kind == 0:
            pole(m, (BAY / 2 - 0.02, 1.8, -z), (BAY / 2 - 0.5, at(-z) - 0.01, -z), 0.024, 0.02, lv, g, 4)
    order = ((1, 0, 3, 1), (3, 2, 0, 1))[kind]
    tones = (((255,) * 3, (238, 236, 232), (255,) * 3, (228, 224, 220)), ((245, 242, 238), (255,) * 3, (232, 228, 226), (250, 250, 250)))[kind]
    if lv:
        # (one skin a pair of sheets)
        for k in (0, 1):
            zinc(m, order[k * 2 + 0], (-BAY / 4 + k * BAY / 2, at(-z - 0.42) + 0.10, -z - 0.42), (0, slope_, 1), (1, 0, 0), 3.15, BAY / 2 + 0.02, 1, tone=tones[k])
        return m
    for k in range(4):
        x = -BAY / 2 + (k + 0.5) * BAY / 4 + g.uniform(-0.015, 0.015)
        z0 = -z - 0.42 + g.uniform(-0.09, 0.09)
        skew = g.uniform(-0.012, 0.012)
        zinc(m, order[k], (x, at(z0) + 0.098 + 0.012 * (k % 2), z0), (skew, slope_, 1), (1, 0, 0), 3.08 + g.uniform(-0.1, 0.06), BAY / 4 + 0.09, 0, curl=0.10 if (kind, k) in ((0, 3), (1, 0)) else 0.0, tone=tones[k])
    # what holds it down against the wind
    for q in range(2 if kind == 0 else 3):
        x, zz = g.uniform(-1.2, 1.2), g.uniform(-0.9, 0.9)
        if q < 2:
            m.box((x, at(zz) + 0.11 + 0.065, zz), (0.4, 0.13, 0.14), skip='y', turn=g.uniform(-0.5, 0.5), kind=TEX, layer=0, uv=sub(HARD['tyre'], 0.30, 0.42, 0.70, 0.58), gloss=12)
        else:
            disc(m, [(0.29, 0.0), (0.30, 0.08), (0.27, 0.16), (0.19, 0.16), (0.18, 0.0)], 10, HARD['tyre'], [1, 0.99, 0.92, 0.70, 0.67], mid=(x, at(zz) + 0.115, zz), kind=TEX, layer=0, gloss=25)
    return shade(m, lambda p: np.where(p[:, 1] < 0.12, 0.75, 1))


def end(lv):
    m = posts(Mesh(), 0.0, np.random.default_rng(611), lv)
    return m


def tarp(kind, lv, w=2.9, d=2.5):
    """a tarpaulin slung over a gap: tied at its corners to poles of its own, sagging where the rain has lain"""
    g = np.random.default_rng(620 + kind)
    m = Mesh()
    nx, nz = (6, 5) if not lv else (3, 3)
    hs = ((2.35, 2.28, 2.02, 2.1), (2.2, 2.38, 2.12, 1.98))[kind]      # the corners: front left, front right, back left, back right
    r = L['tarp']
    R, uv = np.zeros((nz + 1, nx + 1, 3)), np.zeros((nz + 1, nx + 1, 2))
    for j in range(nz + 1):
        for i in range(nx + 1):
            a, b = i / nx, j / nz
            y = (hs[0] * (1 - a) + hs[1] * a) * (1 - b) + (hs[2] * (1 - a) + hs[3] * a) * b
            # (its edges hang between the ties, its middle in a belly off to one side)
            y -= 0.17 * math.sin(math.pi * a) * (0.5 + 0.5 * abs(2 * b - 1)) ** 2 * 0.6 + 0.10 * math.sin(math.pi * b) * abs(2 * a - 1) ** 2
            y -= 0.26 * math.exp(-((a - (0.4, 0.62)[kind]) ** 2 + (b - (0.6, 0.45)[kind]) ** 2) / 0.07)
            inx, inz = 0.10 * math.sin(math.pi * b) * (1 - 2 * a), 0.10 * math.sin(math.pi * a) * (1 - 2 * b)
            R[j, i] = ((a - 0.5) * w + inx, y, (b - 0.5) * d + inz)
            uv[j, i] = (r[0] + (r[2] - r[0]) * a, r[1] + (r[3] - r[1]) * b)
    if lv:
        # (never over the near one, whose shadow it casts: its free points are let down until none of it is)
        if kind not in tarp.near:
            tarp(kind, 0, w, d)
        G = tarp.near[kind]                                            # (its own near one, between its points as well)
        N = np.concatenate([((1 - p) * (1 - q) * G[:-1, :-1] + p * (1 - q) * G[:-1, 1:] + (1 - p) * q * G[1:, :-1] + p * q * G[1:, 1:]).reshape(-1, 3) for p in (0, 0.33, 0.67, 1) for q in (0, 0.33, 0.67, 1)])
        a, b = np.clip(N[:, 0] / w + 0.5, 0, 1) * nx, np.clip(N[:, 2] / d + 0.5, 0, 1) * nz
        i0, j0 = np.minimum(a.astype(int), nx - 1), np.minimum(b.astype(int), nz - 1)
        a, b = a - i0, b - j0
        W = [(j0 + q, i0 + p, (a if p else 1 - a) * (b if q else 1 - b)) for q in (0, 1) for p in (0, 1)]
        free = np.ones((nz + 1, nx + 1), bool)
        free[::nz, ::nx] = False
        for _ in range(60):
            over = sum(R[j, i, 1] * t for j, i, t in W) - N[:, 1] + 0.03
            for k_ in np.nonzero(over > 0)[0]:
                for j, i, t in W:
                    if free[j[k_], i[k_]]:
                        R[j[k_], i[k_], 1] -= over[k_] * t[k_] * 0.3
    else:
        tarp.near[kind] = R.copy()
    n = np.cross(np.gradient(R, axis=0), np.gradient(R, axis=1))
    n *= np.sign(n[..., 1:2])
    n = (n / np.linalg.norm(n, axis=-1, keepdims=True)).reshape(-1, 3)
    P = R.reshape(-1, 3)
    I = []
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            I += ([a, a + nx + 1, a + nx + 2, a, a + nx + 2, a + 1] if (i + j) % 2 else [a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2])
    I = np.array(I).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    I[fn[:, 1] < 0] = I[fn[:, 1] < 0][:, ::-1]
    m.add(P, n, uv.reshape(-1, 2), I, layer=3, kind=CLOTH, paint=1, gloss=70)
    for k, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        c = R[0 if sz < 0 else nz, 0 if sx < 0 else nx]
        foot = (sx * (w / 2 + 0.10 + g.uniform(0, 0.05)), 0, sz * (d / 2 + 0.07))
        top = np.array([foot[0] + g.uniform(-0.03, 0.03), c[1] + 0.10, foot[2] + g.uniform(-0.03, 0.03)])
        pole(m, foot, top, 0.036, 0.028, lv, g, 5)
        if not lv:
            m.tube(c, top - [0, 0.06, 0], 0.005, sides=3, kind=PLAIN, colour='#3f6fa3', gloss=40)
    return m


tarp.near = {}


def wheel(m, at, r, wide, lv):
    """a car's wheel on its axle along x"""
    s = 14 if not lv else 8
    from hard import L as D
    ring = lambda q, x: [(at[0] + x, at[1] + q * math.sin(a), at[2] + q * math.cos(a)) for a in [2 * math.pi * e / s for e in range(s + 1)]]
    tr = D['tread']
    u = [e / s for e in range(s + 1)]
    prof = ((r * 0.95, -wide / 2), (r, -wide / 2 * 0.7), (r, wide / 2 * 0.7), (r * 0.95, wide / 2)) if not lv else ((r, -wide / 2), (r, wide / 2))
    loft(m, [ring(*q) for q in prof], [[(tr[0] + (tr[2] - tr[0]) * a, tr[1] + (tr[3] - tr[1]) * k / (len(prof) - 1)) for a in u] for k in range(len(prof))], layer=0, kind=TEX)
    w = L['wheel']
    for sx in (-1, 1):
        rr = [(r * 0.95, wide / 2), (r * 0.64, wide / 2 - 0.004), (r * 0.5, wide / 2 - 0.05)] if sx == np.sign(at[0]) and not lv else [(r * 0.95, wide / 2)]
        uv = [[((w[0] + w[2]) / 2 + (w[2] - w[0]) / 2 * q / r * 0.99 * math.cos(2 * math.pi * a), (w[1] + w[3]) / 2 + (w[3] - w[1]) / 2 * q / r * 0.99 * math.sin(2 * math.pi * a)) for a in u] for q, _ in rr]
        rings = [ring(q, sx * x) for q, x in rr]
        if len(rr) > 1:
            k = len(m.p)
            loft(m, rings, uv, **T3)
            n = np.tile([float(sx), 0, 0], (len(m.p[k]), 1)).astype(np.float32)
            m.n[k][:] = n
            i = m.i[k].reshape(-1, 3).astype(np.int64) - (m.nv - len(m.p[k]))
            f = np.cross(m.p[k][i[:, 1]] - m.p[k][i[:, 0]], m.p[k][i[:, 2]] - m.p[k][i[:, 0]])[:, 0] * sx < 0
            i[f] = i[f][:, ::-1]
            m.i[k] = (i + m.nv - len(m.p[k])).reshape(-1).astype(np.uint32)
        P = np.vstack([[[at[0] + sx * rr[-1][1], at[1], at[2]]], np.array(rings[-1])])
        t = [((w[0] + w[2]) / 2, (w[1] + w[3]) / 2)] + uv[-1]
        I = [v for e in range(s) for v in ((0, 1 + e, 2 + e) if sx < 0 else (0, 2 + e, 1 + e))]
        I = np.array(I).reshape(-1, 3)
        f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])[:, 0] * sx < 0
        I[f] = I[f][:, ::-1]
        m.add(P, np.tile([float(sx), 0, 0], (len(P), 1)), t, I, **T3)
    return m


def cart(lv):
    """the coconut seller's push cart: a 2.0 x 1.1 m box of boards on a car's axle, its handle behind, a prop in front"""
    from hard import L as D
    g = np.random.default_rng(640)
    m = Mesh()
    W, Dp, Y = 2.0, 1.1, 0.75
    b = L['cartside']
    long = [D[f'p{k}'] for k in range(4)]
    if lv:
        m.box((0, Y + 0.05, 0), (W, 0.22, Dp), skip='yY', uv=b, paint=2, **T3)
        m.quad([(-W / 2, Y, Dp / 2), (W / 2, Y, Dp / 2), (W / 2, Y, -Dp / 2), (-W / 2, Y, -Dp / 2)], uv=long[1], layer=0, kind=TEX)
        for sx in (-1, 1):
            wheel(m, (sx * (W / 2 - 0.22), 0.3, 0.05), 0.3, 0.17, 1)
        return m
    for k in range(6):
        z = -Dp / 2 + (k + 0.5) * Dp / 6
        beam(m, [(-W / 2 + 0.01, Y - 0.012, z), (W / 2 - 0.01, Y - 0.012 + g.uniform(-0.003, 0.003), z)], (0, 0, 1), Dp / 6 - 0.006, 0.024, long[k % 4], skip='dD', layer=0, kind=TEX)
    for sz in (-1, 1):
        beam(m, [(-W / 2, Y + 0.055, sz * Dp / 2), (W / 2, Y + 0.055, sz * Dp / 2)], (0, 1, 0), 0.22, 0.024, b, caps='01', paint=2, **T3)
    for sx in (-1, 1):
        beam(m, [(sx * (W / 2 - 0.012), Y + 0.055, -Dp / 2 + 0.012), (sx * (W / 2 - 0.012), Y + 0.055, Dp / 2 - 0.012)], (0, 1, 0), 0.22, 0.024, sub(b, 0, 0, 0.55, 1), paint=2, **T3)
    # under it: two long bearers, the axle, its springs left off and the beam bolted straight on
    for sz in (-1, 1):
        beam(m, [(-W / 2 + 0.04, Y - 0.07, sz * 0.36), (W / 2 - 0.04, Y - 0.07, sz * 0.36)], (0, 1, 0), 0.10, 0.06, long[2], caps='01', layer=0, kind=TEX)
    for sx in (-1, 1):
        beam(m, [(sx * 0.62, Y - 0.12, 0.05), (sx * 0.62, 0.30, 0.05)], (0, 0, 1), 0.16, 0.05, long[0], layer=0, kind=TEX)
        wheel(m, (sx * (W / 2 - 0.22), 0.30, 0.05), 0.30, 0.17, 0)
        beam(m, [(sx * (W / 2 - 0.09), 0.0, -Dp / 2 + 0.10), (sx * (W / 2 - 0.09), Y - 0.03, -Dp / 2 + 0.07)], (1, 0, 0), 0.05, 0.05, long[1], layer=0, kind=TEX)
        # the shafts the seller pushes by
        m.tube((sx * 0.42, Y - 0.003, Dp / 2 - 0.004), (sx * 0.42, Y + 0.14, Dp / 2 + 0.50), 0.017, sides=5, kind=PLAIN, colour='#5b5048', gloss=70)
    m.tube((-0.46, Y + 0.14, Dp / 2 + 0.50), (0.46, Y + 0.14, Dp / 2 + 0.50), 0.017, sides=5, caps=True, kind=PLAIN, colour='#5b5048', gloss=70)
    m.tube((-W / 2 + 0.24, 0.30, 0.05), (W / 2 - 0.24, 0.30, 0.05), 0.028, sides=5, kind=PLAIN, colour='#3d352f', gloss=40)
    # the cutlass, across the corner
    P = np.array([(0.66, Y + 0.172, 0.50), (0.98, Y + 0.172, 0.20), (0.945, Y + 0.172, 0.165), (0.63, Y + 0.172, 0.47)])
    m.add(P, np.tile([0, 1.0, 0], (4, 1)), None, [0, 1, 2, 0, 2, 3], kind=PLAIN, colour='#8d9092', gloss=170)
    m.tube((0.645, Y + 0.172, 0.485), (0.56, Y + 0.176, 0.565), 0.013, sides=5, caps=True, kind=PLAIN, colour='#4a3424', gloss=40)
    return shade(m, lambda p: np.where((p[:, 1] < Y - 0.02) & (np.abs(p[:, 2]) < Dp / 2 - 0.02), 0.6, 1))


def load(lv):
    """the nuts on the cart's deck, packed close and a little heaped"""
    import produce
    ch = [produce.L[q] for q in ('coco0', 'coco0', 'coco0', 'coco0', 'coco1')]
    return heap(pack(0.86, 0.14, 0.094, 651, 0.1, square=0.42, full=1.0, hole=1.3), ch, 651, lv, seg=7, angs=(0, 46, 100), egg=(0.95, 1.12), spread=26, warm=14, core='#2c2a14')


def build():
    if not HARD.rect:
        hard_charts()                                                  # (its charts' places, for the blocks and the tyre on the roof)
    import hard
    import produce
    if not hard.L.rect:
        hard.charts()
    if not produce.L.rect:
        produce.charts()
    charts()
    s = 'made; ambientCG CorrugatedSteel005, Metal041B, Wood089 (CC0), Poly Haven jolcham_oak_bark_01 (CC0)'
    for k, n in enumerate(('shed-bay', 'shed-bay-b')):
        piece(n, bay(k, 0), bay(k, 1), s)
    piece('shed-end', end(0), end(1), s)
    for k, n in enumerate(('tarpaulin', 'tarpaulin-b')):
        piece(n, tarp(k, 0), tarp(k, 1), 'made')
    piece('coconut-cart', cart(0), cart(1), 'made; ambientCG PaintedWood007A, Rubber004 (CC0)')
    piece('coconut-load', load(0), load(1), 'market_stock.glb, free__fruits_and_vegetables_pack_cs2.glb, palm_tree_bark (CC0)')
    return L
