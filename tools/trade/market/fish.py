"""Smoked fish (docs/worklog/markets-market.md), 19 Dec 2026. Its charts lie in the beds' layer 2.

The skin is Kobina's scan (`smoked-fish.zip`, two headless smoked mackerel, 113,432 triangles) seen flat from its two
sides and smoked darker, as the women of Chorkor and James Town sell it; the body is a low one over its measured outline,
43 triangles. The main basin has few, fat, silver-flanked ones, as his seller's picture does. They stand in a wide basin cut ends down, tails up and out, like a bouquet.
"""
from kit import *
from pile import pack, tints, turn_to, under
from raster import spread

W, Hh = 480, 104
SEC = np.array([0.0, 0.14, 0.42, 0.70, 0.835, 1.0])
OUTL = {}


def charts(L):
    g = fbm(W, Hh, 60, 401)
    for k, (nm, x0, x1, y0, y1) in enumerate((('top', 80, 1100, 0, 222), ('bot', 80, 1100, 354, 576))):
        z = np.load(SRC / f'fish_{nm}.npz')
        c, n, d, cov = (z[q][y0:y1, x0:x1].astype(float) for q in ('c', 'n', 'd', 'k'))
        cov = cov > 0.5
        lum = c.mean(-1, keepdims=True)
        # the scan's light gold taken to bronze, its back to near black; soot in patches, the belly's silver left to shine
        c = spread(c, cov)
        c = size(c, W, Hh)
        lum = c.mean(-1)
        t = np.clip(lum / 0.28, 0, 1.4)[..., None]
        out = hexlin('#1c130c') * (1 - np.clip(t, 0, 1)) + hexlin('#8c6b47') * np.clip(t, 0, 1) ** 1.2 * (0.85 + 0.15 * c / np.maximum(lum[..., None], 1e-4))
        out = np.maximum(out, 0)
        soot = np.clip(g * 2.2 - 0.85 + (0.25 if k else 0), 0, 1)[..., None] * 0.6
        silver = (np.clip(t[..., 0] * 1.5 - 0.45, 0, 1) * np.clip(fbm(W, Hh, 34, 403 + k) * 2.6 - 0.75, 0, 1))[..., None]
        out = out * (1 - silver * 0.75) + np.array([0.45, 0.43, 0.39]) * (0.6 + 0.4 * np.clip(t, 0, 1.2)) * silver * 0.75
        out = (out * (1 - soot) + hexlin('#1a120c') * soot) * 1.9           # (seen in the game's light: a near black fish is only a shape)
        f = np.stack([size(spread(ndi.gaussian_filter(n[..., j] * cov, 0.6), cov), W, Hh) for j in (0, 1)], -1)
        low = np.stack([ndi.gaussian_filter(f[..., j], 12) for j in (0, 1)], -1)
        bump = slope(lum * 9, 0.6)
        L.put(f'fish{k}', 8, 512 + 116 * k, out, np.clip((f - low) * 1.4 + bump, -0.8, 0.8), rough=np.clip(0.34 + 0.3 * soot[..., 0] - 0.06 * silver[..., 0], 0.1, 1), metal=0.35 * silver[..., 0])
        # its outline: where the back and the belly lie at each place along it, and how thick it is
        cols = np.linspace(2, cov.shape[1] - 3, 60).astype(int)
        lo, hi = np.array([[np.nonzero(cov[:, i])[0].min(), np.nonzero(cov[:, i])[0].max()] for i in cols]).T
        tail = cols / cov.shape[1] > 0.95                                # (the fork read as one fan)
        lo[tail], hi[tail] = lo[cols / cov.shape[1] > 0.9].min(), hi[cols / cov.shape[1] > 0.9].max()
        OUTL[k] = (cols / cov.shape[1], lo / cov.shape[0], hi / cov.shape[0])


def body(m, L, at, axis, face, length, tint, lv, both=True, bend=0.0, fat=1.0, tail=1.0):
    """one fish: from its cut end at `at` along `axis`, its one side looking along `face`"""
    ax = np.asarray(axis, float) / np.linalg.norm(axis)
    F = np.asarray(face, float)
    F = F - ax * (F @ ax)
    F /= np.linalg.norm(F)
    S = np.cross(F, ax)                                      # up the chart's picture seen from F with the tail to the right
    at = np.asarray(at, float)
    s = SEC if not lv else np.array([0.0, 0.40, 0.835, 1.0])
    thick = np.interp(s, [0, 0.14, 0.42, 0.70, 0.835, 1.0], [0.058, 0.072, 0.072, 0.042, 0.014, 0.002]) * length * fat
    high = length * (222 / 1020) * 1.2 * fat                   # (a fatter fish than the scan's)
    c = lambda k, j: np.interp(s, OUTL[k][0], OUTL[k][j])
    for side in ((0, 1) if both else (0,)):
        r = L[f'fish{side}']
        # (chart 1 is the other side seen from behind: its belly up)
        lo, hi = c(side, 1), c(side, 2)
        if side == 1:
            lo, hi = c(1, 1), c(1, 2)
        sg = 1 if side == 0 else -1
        l0, h0 = c(0, 1), c(0, 2)
        rows = [0.0, 0.5, 1.0] if not lv else [0.0, 1.0]
        P, N, T = [], [], []
        for j in range(len(s)):
            for q in rows:
                v = l0[j] + (h0[j] - l0[j]) * q               # down the first chart
                y = (0.5 - v) * high
                if j == len(s) - 1:                              # (the fork worn down to a stump)
                    mid = (0.5 - (l0[j] + h0[j]) / 2) * high
                    y = mid + (y - mid) * tail
                out = thick[j] * (1 - (2 * q - 1) ** 2) * sg
                P.append(at + ax * s[j] * length + S * y + F * (out + bend * length * s[j] ** 2))
                nn = F * sg * (0.35 + (q == 0.5) + 0.6 * lv) + S * (1 - 2 * q) * 1.0 - ax * (0.0 if 0 < j else 0.0)
                N.append(nn / np.linalg.norm(nn))
                w = q if side == 0 else 1 - q
                vv = lo[j] + (hi[j] - lo[j]) * (0.02 + 0.96 * w)
                T.append((r[0] + (r[2] - r[0]) * min(max(s[j], 0.012), 0.995), r[1] + (r[3] - r[1]) * vv))
        I = []
        for j in range(len(s) - 1):
            w = len(rows)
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
    """small fish laid flat in rings on a tray, tails to the middle, the next layer on top of the last"""
    g = np.random.default_rng(seed)
    m = Mesh()
    for n, R, y, ln in ((14, 0.205, 0.014, 0.165), (10, 0.16, 0.030, 0.165), (7, 0.10, 0.046, 0.155)):
        k = n if not lv else max(3, n // 2)
        for e in range(k):
            a = (e + g.uniform(-0.15, 0.15)) / k * 2 * math.pi
            out = np.array([math.cos(a), 0, math.sin(a)])
            d = -out + np.array([math.sin(a), 0, -math.cos(a)]) * (0.5 + g.uniform(-0.15, 0.15)) + [0, 0.10, 0]
            body(m, L, out * R + [0, y, 0], d, (g.uniform(-0.2, 0.2), 1, g.uniform(-0.2, 0.2)), ln * g.uniform(0.9, 1.08) * (1 if not lv else 1.15), tuple(tints(g, 1, (250, 240, 226), 50, 14)[0]), lv, both=False)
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
        body(m, L, b[i, :3] - d * ln * 0.5 - F * 0.012, d, F, ln, tuple(tints(g, 1, (245, 238, 228), 60, 12)[0]), lv, both=False, bend=-0.10)
    from produce import set_down
    set_down(m)
    return under(m, form, '#1c130c', 8 if not lv else 5, (0.35, 0.62) if not lv else (0.75,), deep=0.7)


def pieces(L):
    s = 'smoked-fish.zip'
    # (his seller's: few, fat, silver on the flank, their tails worn thin)
    rows = ((10, 0.098, 0.055, 35, 0.37), (7, 0.070, 0.10, 21, 0.37), (3, 0.035, 0.15, 10, 0.36))
    piece('fish-bouquet', bouquet(L, 0, rows, 411, (255, 250, 244), 1.5, 0.35), bouquet(L, 1, rows, 411, (255, 250, 244), 1.5, 0.35), s)
    rows = ((12, 0.108, 0.05, 37, 0.38), (8, 0.078, 0.11, 24, 0.38), (4, 0.035, 0.16, 10, 0.36))
    piece('fish-bouquet-b', bouquet(L, 0, rows, 412, (225, 215, 205)), bouquet(L, 1, rows, 412, (225, 215, 205)), s)
    piece('fish-tray', flat_tray(L, 0, 413), flat_tray(L, 1, 413), s)
    piece('fish-heap', heaped(L, 0, 414), heaped(L, 1, 414), s)
