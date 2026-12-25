"""Smoked fish (docs/worklog/markets-market.md), 19 Dec 2026; the sea's own fish since 25 Dec 2026 (docs/worklog/fish-session.md). Its charts
lie in the beds' layer 2.

The skins are the Fish Kit's (CC0), smoked (tools/trade/kitfish.py), seen flat from the side: a headless mackerel for the basin, a whole sardinella
for the tray and the heap. The body is a low one over the measured outline, 40 triangles, its tail forked. The main basin has few, fat, silver-flanked
ones, as his seller's picture does. They stand in a wide basin cut ends down, tails up and out, like a bouquet.
"""
import kitfish
from kit import *
from pile import pack, tints, turn_to, under
from raster import flat, spread

W, Hh = 480, 104
SEC = np.array([0.0, 0.14, 0.42, 0.70, 0.82, 1.0])
FORK = 0.92                                                    # how far along the tail's notch lies
OUTL, THICK, DEEP = {}, {}, {}                                 # (of each chart: its outline, how thick it is along it, how deep the chart is; in lengths)


def graded(c, x, lo, hi):
    """a whole small fish has to read as one from two metres, a few pixels wide: what the smoke does to each part of it, times its picture. The
    back and the edge of the belly dark, the head darker than the flank, a gold band along the flank, its eye, gill and scales drawn out"""
    h, w = c.shape[:2]
    px = (np.arange(w) + 0.5) / w
    v = (np.arange(h)[:, None] + 0.5) / h
    u = (v - np.interp(px, x, lo)) / np.maximum(np.interp(px, x, hi) - np.interp(px, x, lo), 0.02)
    step = lambda a, b, q: (lambda t: t * t * (3 - 2 * t))(np.clip((q - a) / (b - a), 0, 1))
    k = (1 - 0.72 * step(0.44, 0.14, u)) * (1 - 0.45 * step(0.78, 1.0, u)) * (1 + 0.55 * np.exp(-((u - 0.55) / 0.15) ** 2) * step(0.17, 0.26, px))
    gill = 0.185 - 0.05 * (2 * u - 1) ** 2
    k = k * (1 - 0.40 * step(0.02, -0.02, px - gill)) * (1 - 0.55 * np.exp(-((px - gill) / 0.010) ** 2)) * (1 - 0.35 * step(0.86, 0.93, px))
    l = np.maximum(c, 0) @ [0.2126, 0.7152, 0.0722]
    fine = np.clip(l / np.maximum(ndi.gaussian_filter(l, 4), 0.006), 0.3, 2.5) ** 0.9
    return (k * fine)[..., None] * [0.62, 0.52, 0.43]


def charts(L):
    for k, tag in enumerate(('mackerel-smoked', 'sardinella-smoked')):
        P, T, _, c, high, rough, bare = kitfish.load(tag)
        long = np.ptp(P[..., 0])
        P = P / long
        deep = 2.04 * np.abs(P[..., 1]).max()
        # (the head end to the left, the back up: seen from its other flank)
        img = np.concatenate([c, high[..., None], rough[..., None], bare[..., None]], -1)
        a, n, _, cov = flat(P, T, img, (-1, 0, 0), (0, 1, 0), (-0.5, -deep / 2, 0.5, deep / 2), W * 2, Hh * 2)
        cov = cov.astype(float) > 0.5
        a = size(np.stack([spread(np.where(cov, a[..., j], 0)[..., None], cov)[..., 0] for j in range(6)], -1), W, Hh)
        # its outline: where the back and the belly lie at each place along it, and how thick it is
        cols = np.linspace(1, cov.shape[1] - 2, 90).astype(int)
        lo, hi = np.array([[np.nonzero(cov[:, i])[0].min(), np.nonzero(cov[:, i])[0].max() + 1] for i in cols]).T / cov.shape[0]
        x = cols / cov.shape[1]
        tone = 1.5                                                     # (the mackerel's near black back must still be more than a shape)
        if k:
            tone = graded(a[..., :3], x, lo, hi)
        # (its scales as a relief; the body's own roundness is the mesh's)
        bump = slope(a[..., 3] - ndi.gaussian_filter(a[..., 3], 8), 0.5)
        L.put(f'fish{k}', 8, 512 + 116 * k, np.maximum(a[..., :3], 0) * tone,
              np.clip(bump, -0.8, 0.8), rough=np.clip(a[..., 4], 0.1, 1), metal=0.35 * np.clip(a[..., 5], 0, 1))
        lo[x > 0.95], hi[x > 0.95] = lo[x > 0.9].min(), hi[x > 0.9].max()
        OUTL[k], DEEP[k] = (x, lo, hi), deep
        q = P.reshape(-1, 3)
        THICK[k] = [max(0.002, *(np.abs(q[np.abs(0.5 - q[:, 0] - s) < 0.035][:, 2]).tolist() or [0])) if s < 0.95 else 0.002 for s in SEC]


def body(m, L, at, axis, face, length, tint, lv, both=True, bend=0.0, fat=1.0, tail=1.0, chart=0):
    """one fish: from its cut (or head) end at `at` along `axis`, its one side looking along `face`"""
    ax = np.asarray(axis, float) / np.linalg.norm(axis)
    F = np.asarray(face, float)
    F = F - ax * (F @ ax)
    F /= np.linalg.norm(F)
    S = np.cross(F, ax)                                      # up the chart's picture seen from F with the tail to the right
    at = np.asarray(at, float)
    s = SEC if not lv else np.array([0.0, 0.40, 0.82, 1.0])
    thick = np.interp(s, SEC, THICK[chart]) * length * fat
    high = length * DEEP[chart] * fat
    r = L[f'fish{chart}']
    lo, hi = (np.interp(s, OUTL[chart][0], OUTL[chart][j]) for j in (1, 2))
    rows = [0.0, 0.5, 1.0] if not lv else [0.0, 1.0]
    for sg in ((1, -1) if both else (1,)):                   # (its two flanks are alike)
        P, N, T = [], [], []
        for j in range(len(s)):
            for q in rows:
                v = lo[j] + (hi[j] - lo[j]) * q               # down the chart
                y = (0.5 - v) * high
                mid = (0.5 - (lo[j] + hi[j]) / 2) * high
                along = s[j]
                if j == len(s) - 1:
                    y = mid + (y - mid) * tail               # (the fork worn down to a stump)
                    along = 1 - (1 - FORK) * (q == 0.5)       # (and its notch)
                out = thick[j] * (1 - (2 * q - 1) ** 2) * sg
                P.append(at + ax * along * length + S * y + F * (out + bend * length * along ** 2))
                nn = F * sg * (0.35 + (q == 0.5) + 0.6 * lv) + S * (1 - 2 * q) * 1.0
                N.append(nn / np.linalg.norm(nn))
                vv = lo[j] + (hi[j] - lo[j]) * (0.02 + 0.96 * q)
                T.append((r[0] + (r[2] - r[0]) * min(max(along, 0.008), 0.995), r[1] + (r[3] - r[1]) * vv))
        I = []
        w = len(rows)
        for j in range(len(s) - 1):
            if lv and j == len(s) - 2:                        # (the middle form's fork: two triangles off the tail's root, one to each tip)
                a = j * w
                I += [a, a + 1, a + w, a, a + 1, a + w + 1]
                continue
            for e in range(w - 1):
                a = j * w + e
                I += [a, a + 1, a + w + 1, a, a + w + 1, a + w]
        P, N, I = np.array(P), np.array(N), np.array(I).reshape(-1, 3)
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
        bad = np.einsum('ij,ij->i', fn, N[I].mean(1)) < 0
        I[bad] = I[bad][:, ::-1]
        m.add(P, N, T, I, layer=2, kind=TEX, colour=tint)
    return m


def bouquet(L, lv, rows, seed, tone=(240, 236, 230), fat=1.0, tail=1.0):
    """fish stood round in a wide basin (its foot the piece's foot): rows of (how many, where the cut ends stand from the
    middle, how high, how far they lean, how long)"""
    g = np.random.default_rng(seed)
    m = Mesh()
    for n, r, y, lean, ln in rows:
        k = n if not lv else max(3, n * 2 // 3)
        a0 = g.uniform(0, 6.28)
        for e in range(k):
            a = a0 + (e + g.uniform(-0.22, 0.22)) / k * 2 * math.pi
            out = np.array([math.cos(a), 0, math.sin(a)])
            side = np.array([-math.sin(a), 0, math.cos(a)])
            le = math.radians(lean + g.uniform(-5, 6))
            d = out * math.sin(le) + np.array([0, 1, 0]) * math.cos(le) + side * g.uniform(-0.16, 0.16)
            face = out * math.cos(le) - np.array([0, 1, 0]) * math.sin(le) + side * g.uniform(-0.4, 0.4)
            if g.random() < 0.5:
                face = -face                                  # (as many show one side as the other)
            body(m, L, out * r + [0, y + g.uniform(-0.012, 0.012), 0], d, face, ln * g.uniform(0.9, 1.08), tuple(tints(g, 1, tone, 60, 12)[0]), lv, bend=g.uniform(-0.05, 0.05), fat=fat, tail=tail * g.uniform(0.8, 1.2))
    # (what stands between them in the middle: dark)
    m.lathe([(0.13, 0.08), (0.07, 0.17), (0, 0.20)] if not lv else [(0.11, 0.06), (0, 0.16)], 8 if not lv else 5, kind=PLAIN, colour='#0d0704', occ=50, gloss=5)
    return m


def flat_tray(L, lv, seed):
    """small fish laid flat in rings on a tray, heads to the middle, the next layer on top of the last"""
    g = np.random.default_rng(seed)
    m = Mesh()
    for n, R, y, ln in ((14, 0.205, 0.014, 0.165), (10, 0.16, 0.030, 0.165), (7, 0.10, 0.046, 0.155)):
        k = n if not lv else max(3, n // 2)
        for e in range(k):
            a = (e + g.uniform(-0.15, 0.15)) / k * 2 * math.pi
            out = np.array([math.cos(a), 0, math.sin(a)])
            # (their tails to the rim: a ring of forks reads as fish from across the road, a ring of noses does not)
            d = out - np.array([math.sin(a), 0, -math.cos(a)]) * (0.5 + g.uniform(-0.15, 0.15)) - [0, 0.10, 0]
            body(m, L, out * R + [0, y, 0] - d / np.linalg.norm(d) * ln, d, (g.uniform(-0.2, 0.2), 1, g.uniform(-0.2, 0.2)), ln * g.uniform(0.9, 1.08) * (1 if not lv else 1.15), tuple(tints(g, 1, (250, 240, 226), 50, 14)[0]), lv, both=False, fat=1.3, chart=1)
    return m


def heaped(L, lv, seed):
    """fish thrown on a basket, lying along its heap"""
    g = np.random.default_rng(seed)
    b, ax, form = pack(0.165, 0.055, 0.043, seed, 0.1, rough=0.35, full=1.2, hole=1.2)
    m = Mesh()
    for i in range(0, len(b), 1 if not lv else 2):
        F = ax[i]
        d = np.cross(F, g.normal(size=3))
        d /= np.linalg.norm(d)
        ln = 0.24 * g.uniform(0.85, 1.1)
        body(m, L, b[i, :3] - d * ln * 0.5 - F * 0.012, d, F, ln, tuple(tints(g, 1, (245, 238, 228), 60, 12)[0]), lv, both=False, bend=-0.10, fat=1.3, chart=1)
    from produce import set_down
    set_down(m)
    return under(m, form, '#1c130c', 8 if not lv else 5, (0.35, 0.62) if not lv else (0.75,), deep=0.7)


def pieces(L):
    s = 'Fish Kit (CC0): mackerel, sardinella'
    # (his seller's: few, fat, silver on the flank, their tails worn thin)
    rows = ((10, 0.098, 0.055, 35, 0.37), (7, 0.070, 0.10, 21, 0.37), (3, 0.035, 0.15, 10, 0.36))
    piece('fish-bouquet', bouquet(L, 0, rows, 411, (255, 250, 244), 1.5, 0.35), bouquet(L, 1, rows, 411, (255, 250, 244), 1.5, 0.35), s)
    rows = ((12, 0.108, 0.05, 37, 0.38), (8, 0.078, 0.11, 24, 0.38), (4, 0.035, 0.16, 10, 0.36))
    piece('fish-bouquet-b', bouquet(L, 0, rows, 412, (225, 215, 205)), bouquet(L, 1, rows, 412, (225, 215, 205)), s)
    piece('fish-tray', flat_tray(L, 0, 413), flat_tray(L, 1, 413), s)
    piece('fish-heap', heaped(L, 0, 414), heaped(L, 1, 414), s)
