"""Grain, flour, charcoal, ground spice and palm oil (docs/worklog/markets-market.md), 19 Dec 2026. Layer 2, with fish.py.

A grain's chart is made of its own grains: thousands of them laid one over another at their real size (1.25 mm a pixel),
each with its shape, so the colour, the height (the normal's blue) and the shade between two are one thing. The chart is a
quarter of a round bed and meets itself when it is turned a quarter, so a bed is the chart four times round, with no seam
and nothing mirrored. Beds are kind 4 (parallax).
"""
from kit import *
from pile import cap, pack, tints, under

L = Layer(2)
A = TEXT / 'ambientcg'
EDGE = 20 / 1024                     # how far a bed's picture keeps from its chart's edge
REACH = 0.30                        # metres from a bed's middle that a chart covers
N = 236


def grains(shape, count, size_, colours, seed, depth=1.0, vary=0.16, lift=0.55, flat=1.0, mark=None, ss=2):
    """a quarter of a bed of grains. `size_` (length, width) in mm, `shape`: 'long', 'round', 'bean', 'drop'"""
    g = np.random.default_rng(seed)
    n = N * ss
    px = REACH * 1000 / n                                             # mm a pixel
    a, b = size_[0] / 2 / px, size_[1] / 2 / px
    H, C = np.zeros((n, n)), np.zeros((n, n, 3))
    C[:] = hexlin(colours[0]) * 0.55
    cols = np.array([hexlin(c) for c in colours])
    R = int(math.ceil(max(a, b) * 1.1)) + 1
    gy, gx = np.mgrid[-R:R + 1, -R:R + 1]
    for k in range(count):
        x, y = g.uniform(0, n, 2)
        t = g.uniform(0, 2 * np.pi)
        s = g.uniform(0.85, 1.12)
        z0 = k / count * depth * b * 2.2 * lift + g.uniform(0, b * 0.5)        # later ones lie higher
        tilt = g.uniform(-0.35, 0.35) * (1 if shape != 'flat' else 0.5)
        c = cols[g.integers(len(cols))] * g.uniform(1 - vary, 1 + vary) * (1 + g.uniform(-0.04, 0.04, 3))
        for q in range(4):                                             # (the same grain where the quarter meets itself)
            cx, cy = [(x, y), (-y, x), (-x, -y), (y, -x)][q]
            ix, iy = int(round(cx)), int(round(cy))
            if ix + R < 0 or iy + R < 0 or ix - R >= n or iy - R >= n:
                continue
            th = t + q * np.pi / 2
            x0, x1, y0, y1 = max(ix - R, 0), min(ix + R + 1, n), max(iy - R, 0), min(iy + R + 1, n)
            sx, sy = slice(x0 - ix + R, x1 - ix + R), slice(y0 - iy + R, y1 - iy + R)
            dx, dy = gx[sy, sx] + ix - cx, gy[sy, sx] + iy - cy
            u, v = (dx * math.cos(th) + dy * math.sin(th)) / (a * s), (-dx * math.sin(th) + dy * math.cos(th)) / (b * s)
            if shape == 'bean':
                v = v + 0.25 * (u ** 2) - 0.1
            elif shape == 'drop':
                v = v / np.clip(0.62 - 0.42 * u, 0.2, 1.1)
            elif shape == 'tooth':
                v = v / np.clip(0.92 - 0.25 * u, 0.4, 1.2)
            e = 1 - u ** 2 - v ** 2
            z = np.where(e > 0, z0 + b * flat * np.sqrt(np.maximum(e, 0)) + tilt * u * b, -1)
            h = H[y0:y1, x0:x1]
            ok = z > h
            if ok.any():
                h[ok] = z[ok]
                cc = np.broadcast_to(c, z.shape + (3,)).copy()
                if mark:
                    cc = mark(cc, u, v, k)
                C[y0:y1, x0:x1][ok] = cc[ok]
    return H, C


def down(a, ss=2):
    n = a.shape[0] // ss
    return a.reshape(n, ss, n, ss, -1).mean((1, 3)).reshape((n, n) + a.shape[2:])


def bed(name, k, H, C, rough, full=None, occ=0.8, st=0.9):
    """the chart out of heights in (supersampled) pixels"""
    # (shade from the field turned round its own quarter, so the edges agree)
    q = lambda a: np.concatenate([np.concatenate([np.rot90(a, 2), np.rot90(a, 1)], 1), np.concatenate([np.rot90(a, 3), a], 1)], 0)
    m = H.shape[0]
    big = q(H)
    o = hollow(big, 10, occ)[m:, m:]
    nn = slope(big, 1.0)[m:, m:]
    h = H - H.min()
    h = h / (full or h.max())
    L.put(name, 8 + 252 * (k % 4), 8 + 252 * (k // 4), np.clip(down(C * (0.5 + 0.5 * o)[..., None]), 0, 1), down(nn) * st, rough=rough, occ=down(o), height=np.clip(down(h), 0, 1))


def charts():
    eye = lambda cc, u, v, k: np.where((((u / 0.30) ** 2 + ((v + 0.62) / 0.34) ** 2) < 1)[..., None], hexlin('#2a1a12') if k % 5 == 0 else hexlin('#d8c8a4') * 0.9, cc)
    tip = lambda cc, u, v, k: cc * (1 - np.clip(u - 0.35, 0, 1)[..., None] * [0.1, 0.0, -0.8]) + np.clip((-u - 0.55) * 3, 0, 1)[..., None] * (hexlin('#e9d9a6') - cc)
    H, C = grains('long', 24000, (7.2, 2.3), ['#e6dfcc', '#ded5bd', '#ece7da', '#d8ccb0'], 1, vary=0.08)
    bed('rice', 0, H, C, 0.55)
    H, C = grains('bean', 5200, (10.5, 7.2), ['#7a3a22', '#8a4a2a', '#6a2f1e', '#935a36'], 2, mark=eye)
    bed('beans', 1, H, C, 0.38)
    H, C = grains('tooth', 5200, (10, 8.5), ['#d9a23a', '#e0b04a', '#cf922c', '#e8c46c', '#d8a848'], 3, mark=tip, flat=0.8)
    bed('maize', 2, H, C, 0.4)
    skin = lambda cc, u, v, k: cc * (1 - 0.18 * np.clip(np.cos(v * 9 + k) * 2 - 1, 0, 1))[..., None] if k % 9 else np.broadcast_to(hexlin('#dcc79c'), cc.shape).copy()
    H, C = grains('round', 3600, (14.5, 8.6), ['#a4563a', '#b2664a', '#964a32', '#b87456'], 4, mark=skin)
    bed('groundnuts', 3, H, C, 0.5)
    # gari: grated, dried and roasted: crumbs of a millimetre or two; finer stuff between
    H, C = grains('round', 60000, (2.9, 2.2), ['#e7dcbc', '#ddcfa6', '#efe6cc', '#d8c694'], 5, vary=0.1)
    H = H + 1.2 * fbm(N * 2, N * 2, 40, 6)
    bed('gari', 4, H, C, 0.85)
    # agushi: shelled melon seed, flat and drop-shaped, cream with a greenish edge
    rim = lambda cc, u, v, k: cc * (1 - 0.22 * np.clip((u ** 2 + v ** 2 - 0.6) * 3, 0, 1))[..., None]
    H, C = grains('drop', 6500, (13, 9.5), ['#e4ddb9', '#dcd4a6', '#ebe6cc'], 7, mark=rim, flat=0.45, lift=0.4)
    bed('agushi', 5, H, C, 0.6)
    # dried pepper: long, wrinkled, glossy dark red, their stalks straw
    def wr(cc, u, v, k):
        g = np.random.default_rng(k)
        w = 0.72 + 0.4 * np.abs(np.sin(u * g.uniform(6, 11) + v * 3 + g.uniform(0, 6)))
        cc = cc * w[..., None]
        return np.where((u < -0.82)[..., None], hexlin('#a98f52'), cc)
    H, C = grains('drop', 2100, (48, 17), ['#7a2016', '#8c2c1a', '#661a12', '#97391f', '#561610'], 8, mark=wr, lift=0.35, flat=0.7)
    H = H + 0.5 * noise(N * 2, N * 2, 5, 9)
    bed('dried-pepper', 6, H, C, 0.32)
    # millet and flour's ground tone: the finest, near white; tinted for konkonte, corn dough's flour, ground spice
    f = fbm(N * 2, N * 2, 90, 11) * 26 + 5 * fbm(N * 2, N * 2, 14, 12) + 1.4 * noise(N * 2, N * 2, 2.2, 13)
    q = np.random.default_rng(14)
    C = np.array([0.80, 0.78, 0.73]) * (0.93 + 0.14 * noise(N * 2, N * 2, 2.5, 15))[..., None]
    # (made to meet itself at the quarter: faded to its turned self near both edges)
    i = np.arange(N * 2)
    w = np.clip(1 - np.minimum(*np.meshgrid(i, i)) / 60, 0, 1) * 0.5
    f = f * (1 - w) + np.rot90(f, 1).T[:, :] * w if False else f * (1 - w) + f.T * w
    bed('flour', 7, f, C, 0.95, occ=0.4, st=0.7)

    # ---- right of the fish: sachets, oil, sheet, charcoal, husk
    def film(w, h, tone, s, coarse):
        y, x = np.mgrid[0:h, 0:w]
        v = (y + 0.5) / h * 2 - 1
        cre = np.abs(fbm(w, h, 26, 200 + s) - 0.5) * 12 + 3 * np.clip(np.cos(x / w * 2 * np.pi * 9 + 3 * fbm(w, h, 20, 210 + s)), 0.4, 1)
        c = hexlin(tone) * (0.8 + coarse * noise(w, h, 2.1, 220 + s) + 0.2 * fbm(w, h, 20, 230 + s))[..., None]
        glare = np.clip(slope(cre, 0.5)[..., 1] - 0.22, 0, 1)
        c = c + glare[..., None] * 0.35
        knot = np.clip(np.minimum(x, w - 1 - x) / 10.0, 0, 1)[..., None]
        c = c * knot + np.array([0.45, 0.45, 0.43]) * (1 - knot)
        return c, slope(cre, 0.45)
    for k, (tone, c) in enumerate((('#a3301a', 0.4), ('#c27a2a', 0.35), ('#6b4a30', 0.5), ('#d9c9a0', 0.25))):
        a, nn = film(160, 40, tone, k, c)
        L.put(f'sachet{k}', 504 + 176 * (k % 2), 512 + 56 * (k // 2), a, nn, rough=0.18)
    # palm oil in a clear bottle, seen from outside: deep orange-red, settled paler at the foot, air at the neck
    w, h = 144, 144
    y, x = np.mgrid[0:h, 0:w]
    v = (y + 0.5) / h
    c = hexlin('#b8390c') * (0.75 + 0.35 * fbm(w, h, 40, 241))[..., None]
    c = c * (1 - 0.35 * np.clip((v - 0.4) * 1.2, 0, 1))[..., None]
    cloud = np.clip((v - 0.80) / 0.15 + 0.4 * (fbm(w, h, 20, 242) - 0.5), 0, 1)
    c = c * (1 - cloud[..., None]) + hexlin('#d9772a') * cloud[..., None]
    air = np.clip((0.22 - v) / 0.015, 0, 1)
    c = c * (1 - air[..., None]) + np.array([0.17, 0.145, 0.11]) * (0.7 + 0.5 * np.cos(x / w * 2 * np.pi * 2) ** 2)[..., None] * air[..., None]
    c = c * (1 - 0.35 * np.exp(-((v - 0.225) / 0.01) ** 2))[..., None]
    rib = sum(1.5 * np.exp(-((v - q_) / 0.010) ** 2) for q_ in (0.38, 0.52, 0.66, 0.86))
    grub = np.clip(fbm(w, h, 24, 243) - 0.55, 0, 1)
    L.put('oil', 864, 512, c * (1 - grub)[..., None], slope(-rib * 2 + 2 * fbm(w, h, 40, 244), 0.5), rough=0.1 + 0.8 * grub)
    # the sheet a heap on the ground lies on: woven plastic, blue gone grey, red dust in its folds
    n = 208
    y, x = np.mgrid[0:n, 0:n]
    th = 0.5 + 0.5 * np.sin(x * 2 * np.pi / 4) * np.sin(y * 2 * np.pi / 4)
    f1 = np.minimum.reduce([np.abs(np.mod(x / n * 3 + 0.02 * np.sin(y / 30), 1) - 0.5), np.abs(np.mod(y / n * 3 + 0.02 * np.sin(x / 25), 1) - 0.5)])
    fold = 5 * np.exp(-(f1 / 0.02) ** 2) + 16 * fbm(n, n, 60, 251) + 8 * np.abs(fbm(n, n, 40, 252) - 0.5)
    c = hexlin('#54697a') * (0.75 + 0.3 * th)[..., None] * (0.8 + 0.4 * fbm(n, n, 60, 253))[..., None]
    c = c + (np.array([0.22, 0.26, 0.29]) - c) * (np.clip(fbm(n, n, 34, 254) * 1.2 - 0.4, 0, 1) * 0.2)[..., None]
    dust = np.clip(fbm(n, n, 46, 255) * 1.4 - 0.55, 0, 1) * 0.5
    c = c + (hexlin('#9c7352') - c) * dust[..., None]
    L.put('sheet', 8, 744, c, slope(fold, 0.5), rough=0.6 + 0.35 * dust, occ=hollow(fold, 12, 0.5))
    # charcoal: wood burnt black, the bark's cracks and the grain kept, ash grey in places, a glint on fresh breaks
    bark = photo(next((BARK / 'chinese_cedar_bark').glob('*diff*'))).mean(-1)
    b = size(bark[100:900, 100:900], 120, 120)
    b = b / ndi.gaussian_filter(b, 20)
    crack = np.clip(1 - np.abs(np.mod(np.mgrid[0:120, 0:120][1] / 24 + 0.8 * fbm(120, 120, 30, 261), 1) - 0.5) / 0.06, 0, 1)
    c = (0.018 + 0.022 * np.clip(b - 0.6, 0, 1.0))[..., None] * np.array([1, 0.98, 0.98]) * (1 - 0.7 * crack)[..., None]
    ash = np.clip(fbm(120, 120, 30, 262) * 3 - 1.85, 0, 1)[..., None] * 0.5
    c = c + (np.array([0.24, 0.235, 0.23]) - c) * ash
    L.put('coal', 224, 744, c, slope(b * 3 - 4 * crack, 0.8), rough=0.42 + 0.4 * ash[..., 0], occ=1 - 0.5 * crack)
    # a coconut's husk: cut white within a ring of fibre going brown, the shell's hollow; and its outside gone dry
    r, th = np.hypot(*(np.mgrid[0:120, 0:120] / 59.5 - 1)), np.arctan2(*(np.mgrid[0:120, 0:120] / 59.5 - 1))
    fib = fbm(120, 120, 5, 271) * 0.6 + 0.5 * (0.5 + 0.5 * np.sin(th * 60 + 5 * fbm(120, 120, 12, 272)))
    c = hexlin('#c8a878') * (0.45 + 0.75 * fib)[..., None]
    c = np.where((r < 0.60)[..., None], hexlin('#4a3020') * (0.8 + 0.4 * fib)[..., None], c)
    c = np.where((r < 0.54)[..., None], hexlin('#e6e0d2') * (1 - 0.55 * r / 0.54)[..., None], c)
    c = np.where((r > 0.93)[..., None], hexlin('#7c7a3a') * (0.8 + 0.3 * fib)[..., None], c)
    old = np.clip(fbm(120, 120, 40, 273) * 1.6 - 0.5, 0, 1)[..., None] * 0.5
    c = c + (hexlin('#6a4c30') - c) * old
    L.put('husk', 360, 744, c, slope(3 * fib - 12 * np.clip((0.6 - r) * 6, 0, 1), 0.5), rough=0.8, occ=np.clip(0.35 + r, 0.3, 1))


# ------------------------------------------------------------------------------------------------------------- shapes
def mound(name, R, H, seed, lv, tone='#ffffff', point=1.2, spill=0.012, gloss=None):
    """a bed or a cone of grain: rings of points, the chart four times round"""
    g = np.random.default_rng(seed)
    r = L[name]
    per = 4 if not lv else 3                                           # sides a quarter
    qs = np.array([0, 0.22, 0.5, 0.78, 1.0]) if not lv else np.array([0, 1.0])
    ph = g.uniform(0, 6.28, 4)
    def height(q, a):
        return H * (1 - q ** point) + (0.05 * H * np.sin(3 * a + ph[0]) + 0.03 * H * np.sin(5 * a + ph[1])) * np.sin(q * np.pi)
    m = Mesh()
    base = np.array([int(tone[i:i + 2], 16) for i in (1, 3, 5)], float)
    for quarter in range(4):
        pos, uv, col = [], [], []
        for q in qs:
            for e in range(per + 1):
                f = e / per * math.pi / 2
                a = f + quarter * math.pi / 2
                rr = q * (R + spill * math.sin(4 * a + ph[2]) * q)
                pos.append((rr * math.cos(a), float(height(q, a)), rr * math.sin(a)))
                k = min(1, q * R / REACH)
                # (held off the chart's edges: the near bed's parallax looks up to two centimetres aside, into the next chart)
                uv.append((r[0] + EDGE + (r[2] - r[0] - 1.6 * EDGE) * k * math.cos(f), r[1] + EDGE + (r[3] - r[1] - 1.6 * EDGE) * k * math.sin(f)))
                # (its own light and dark round the heap, the same where two quarters meet)
                s = 0.94 + 0.05 * math.sin(2 * a + ph[3]) + 0.03 * math.sin(5 * q * 3 + a)
                col.append(np.clip(base * s, 0, 255))
        P, n1 = np.array(pos), per + 1
        I = []
        for j in range(len(qs) - 1):
            for e in range(per):
                a, b, c, d = j * n1 + e, j * n1 + e + 1, (j + 1) * n1 + e, (j + 1) * n1 + e + 1
                I += ([a, b, d] if j else []) + [a, d, c]
        e_ = 1e-3
        aa, qq = np.arctan2(P[:, 2], P[:, 0]), np.hypot(P[:, 0], P[:, 2]) / R
        hx = lambda x, z: height(np.clip(np.hypot(x, z) / R, 0, 1.2), np.arctan2(z, x))
        nn = np.stack([-(hx(P[:, 0] + e_, P[:, 2]) - hx(P[:, 0] - e_, P[:, 2])) / (2 * e_), np.ones(len(P)), -(hx(P[:, 0], P[:, 2] + e_) - hx(P[:, 0], P[:, 2] - e_)) / (2 * e_)], 1)
        nn[qq < 1e-6] = (0, 1, 0)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        I = np.array(I).reshape(-1, 3)
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
        I[fn[:, 1] < 0] = I[fn[:, 1] < 0][:, ::-1]
        occ = np.clip(255 - 70 * np.clip((qq - 0.8) / 0.2, 0, 1), 0, 255)
        m.add(P, nn, uv, I, layer=2, kind=BED, occ=occ)
        m.a[-1][:, 4:7] = np.array(col).astype(np.uint8)
    return m


def facets(m, at=0):
    """every triangle with its own flat normal, from part `at` on"""
    first = np.concatenate([[0], np.cumsum([len(p) for p in m.p])])
    for k in range(at, len(m.p)):
        i = m.i[k].astype(np.int64) - first[k]
        P = m.p[k][i]
        n = np.cross(P[1::3] - P[::3], P[2::3] - P[::3])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        m.p[k], m.t[k], m.a[k], m.n[k] = P, m.t[k][i], m.a[k][i], np.repeat(n, 3, 0).astype(np.float32)
    off = 0
    for k in range(len(m.p)):
        m.i[k] = (np.arange(len(m.p[k])) if k >= at else m.i[k] - first[k]).astype(np.uint32) + np.uint32(off)
        off += len(m.p[k])
    m.nv = off
    return m


def coal(lv, R, H, r, seed, full=1.15):
    """lumps of charcoal: cut lengths of branch, broken square, lying every way"""
    g = np.random.default_rng(seed)
    b, ax, form = pack(R, H, r, seed, 0.3, rough=0.5, full=full, hole=1.35)
    m = Mesh()
    ch = L['coal']
    for i in range(0, len(b), 1 if not lv else 3):
        F = ax[i]
        d = np.cross(F, g.normal(size=3))
        d /= np.linalg.norm(d)
        s = np.cross(F, d)
        ln, wd, hg = b[i, 3] * g.uniform(1.0, 2.0), b[i, 3] * g.uniform(0.6, 0.95), b[i, 3] * g.uniform(0.6, 0.95)
        if lv:
            ln, wd = ln * 1.45, wd * 1.7
        # (a split billet: five corners seen of it: a top ridge, two sides, broken ends)
        o = b[i, :3] - F * hg * 0.5
        j = lambda: 1 + g.uniform(-0.22, 0.22)
        T0, T1 = o - d * ln * 0.85 * j() + F * hg * 1.3 * j(), o + d * ln * 0.85 * j() + F * hg * 1.3 * j()
        A0, A1, B0, B1 = o - d * ln * j() - s * wd * j(), o + d * ln * j() - s * wd * j(), o - d * ln * j() + s * wd * j(), o + d * ln * j() + s * wd * j()
        P = np.array([T0, T1, A0, A1, B0, B1])
        P[:, 1] = np.maximum(P[:, 1], 0.001)
        I = np.array([0, 1, 3, 0, 3, 2, 1, 0, 4, 1, 4, 5] + ([0, 2, 4, 1, 5, 3, 2, 3, 5, 2, 5, 4] if not lv else [])).reshape(-1, 3)
        c = P.mean(0)
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
        fl = np.einsum('ij,ij->i', fn, P[I].mean(1) - c) < 0
        I[fl] = I[fl][:, ::-1]
        u0, v0 = g.uniform(0, 0.45, 2)
        uv = np.array([(0, 0.25), (0.5, 0.25), (0, 0), (0.5, 0), (0, 0.5), (0.5, 0.5)]) + (u0, v0)
        uv = np.stack([ch[0] + (ch[2] - ch[0]) * uv[:, 0], ch[1] + (ch[3] - ch[1]) * uv[:, 1]], 1)
        m.add(P, np.tile(F, (6, 1)), uv, I, layer=2, kind=TEX, colour=tuple(tints(g, 1, (235, 235, 238), 60, 4)[0]), occ=[255, 255, 120, 120, 120, 120])
    facets(m)
    return under(m, form, '#0c0b0b', 8 if not lv else 5, (0.5, 0.96) if not lv else (0.85,), deep=0.3)


def sachets(lv):
    """ground spice tied in long clear sachets, laid round as a wall three high in a wide basin, loose ones in the middle"""
    from produce import pod
    g = np.random.default_rng(31)
    m = Mesh()
    def one(p0, p1, r, w):
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        s = np.array([0, 0.12, 0.5, 0.88, 1.0]) if not lv else np.array([0, 0.5, 1.0])
        k = np.array([0.25, 0.95, 1.0, 0.95, 0.25]) if not lv else np.array([0.5, 1.1, 0.5])
        pod(m, p0 + (p1 - p0) * s[:, None] - np.array([0, 0.006, 0]) * (np.abs(s - 0.5) * 2)[:, None] ** 2, r * k, w, 4 if not lv else 2, 230, up=(0, 1, 0) if abs(p0[0]) + abs(p0[2]) < 0.1 else (0, 1, 0), tint=tuple(tints(g, 1, spread=26)[0]), layer=2)
    for c in range(3) if not lv else (2,):
        n = (13, 12, 11)[c]
        R = 0.228 - 0.012 * c
        for k in range(n if not lv else n // 2):
            a = (k + 0.5 * (c % 2)) / (n if not lv else n // 2) * 2 * math.pi + g.uniform(-0.04, 0.04)
            w = 0.062 * (1 if not lv else 2)
            t = np.array([-math.sin(a), 0, math.cos(a)])
            at = np.array([R * math.cos(a), 0.024 + 0.036 * c, R * math.sin(a)])
            one(at - t * w, at + t * w, 0.0235, L[f'sachet{(int(a / 6.283 * 4) + (g.random() < 0.12)) % 4}'])
    m2 = mound('flour', 0.19, 0.07, 32, lv, '#a8401f', 1.4, 0.0)
    for p in m2.p:
        p[:, 1] += 0.05
    m.join(m2)
    return m


def bottles(lv, nx, nz, seed):
    """palm oil in water and soft-drink bottles used again: no two the same size, caps of every colour"""
    g = np.random.default_rng(seed)
    m = Mesh()
    r = L['oil']
    caps = ['#2d62a8', '#d8d6cf', '#b23a2c', '#2f7d4a', '#d8d6cf', '#c9a63a']
    for b in range(nz):
        for a in range(nx):
            big = g.random() < 0.55
            R, H = (0.044, 0.32) if big else (0.034, 0.23)
            at = ((a - (nx - 1) / 2) * 0.097 + g.uniform(-0.006, 0.006), 0, (b - (nz - 1) / 2) * 0.10 + g.uniform(-0.008, 0.008))
            f = lambda q, y: (R * q, H * y)
            s = 8 if not lv else 3
            prof = [f(0.80, 0.0), f(1.0, 0.04), f(1.0, 0.62), f(0.88, 0.75), f(0.36, 0.90)] if not lv else [f(1.0, 0.0), f(1.0, 0.66), f(0.36, 0.90)]
            u = g.uniform(0, 0.0)
            m.lathe(prof, s, mid=at, uv=(r[0], r[1] + 0.05 * (r[3] - r[1]), r[2], r[3]), layer=2, kind=TEX, colour=tuple(tints(g, 1, spread=30, warm=16)[0]), occ=235)
            c = caps[g.integers(len(caps))]
            y = H * 0.90
            m.lathe([(0.0155, y), (0.0155, y + 0.016), (0, y + 0.016)] if not lv else [(0.018, y), (0, y + 0.03)], 7 if not lv else 3, mid=at, kind=PLAIN, colour=c, gloss=120)
    return shade(m, lambda p: 0.55 + 0.45 * np.clip(p[:, 1] / 0.10, 0, 1))


def sheet(lv, w, d, seed):
    """a plastic sheet on the ground, its corners turned, its edge nowhere straight"""
    g = np.random.default_rng(seed)
    nx, nz = (6, 4) if not lv else (2, 1)
    r = L['sheet']
    P, uv = [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            x, z = i / nx, j / nz
            e = min(i, nx - i, j, nz - j) == 0
            y = 0.006 + (g.uniform(0, 0.014) if not e else g.uniform(-0.002, 0.012)) * (not lv)
            if (i in (0, nx)) and (j in (0, nz)):
                y += 0.012 * (not lv)
            P.append(((x - 0.5) * w + g.uniform(-0.03, 0.03) * (not lv), y, (z - 0.5) * d + g.uniform(-0.025, 0.025) * (not lv)))
            uv.append((r[0] + (r[2] - r[0]) * x, r[1] + (r[3] - r[1]) * z))
    R = np.array(P).reshape(nz + 1, nx + 1, 3)
    m = Mesh()
    I = []
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            I += [a, a + nx + 1, a + nx + 2, a, a + nx + 2, a + 1]
    P = R.reshape(-1, 3)
    if nz > 1:
        n = -np.cross(np.gradient(R, axis=1), np.gradient(R, axis=0))
    else:
        n = np.tile([0.0, 1, 0], (len(P), 1)).reshape(R.shape)
    n = (n * np.sign(n[..., 1:2])).reshape(-1, 3)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    I = np.array(I).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    I[fn[:, 1] < 0] = I[fn[:, 1] < 0][:, ::-1]
    return m.add(P, n, uv, I, layer=2, kind=TEX)


def husks(lv):
    """what the coconut seller has cut open: halves thrown on a heap, some showing their white, some their backs"""
    from produce import L as F
    g = np.random.default_rng(41)
    b, ax, form = pack(0.36, 0.22, 0.10, 41, 0.15, rough=0.4, full=1.15, hole=1.2)
    m = Mesh()
    for i in range(0, len(b), 1 if not lv else 2):
        a = ax[i] + g.normal(size=3) * 0.3
        a /= np.linalg.norm(a)
        r = b[i, 3] * 0.95
        c = b[i, :3].copy()
        t = tuple(tints(g, 1, (232, 222, 208), 60, 14)[0])
        if g.random() < 0.72:
            cap(m, c, -a, r, F['coco1' if g.random() < 0.45 else 'coco0'], seg=6 if not lv else 4, angs=(0, 50, 90) if not lv else (0, 90), tint=t, dark=0.6)
            k = len(m.p)
            cap(m, c, a, r, L['husk'], seg=6 if not lv else 4, angs=(0, 45, 90) if not lv else (0, 90), tint=t, reach=90, dark=1, layer=2)
            m.p[k][:] = m.p[k] - a * ((m.p[k] - c) @ a)[:, None]
            m.n[k][:] = a
            m.a[k][:, 2] = 235
        else:
            cap(m, c, a, r, F['coco1' if g.random() < 0.5 else 'coco0'], seg=7 if not lv else 4, angs=(0, 46, 98) if not lv else (0, 90), tint=t)
    for p in m.p:
        p[:, 1] = np.maximum(p[:, 1], 0.0005)
    return under(m, form, '#a08c78', 8 if not lv else 5, (0.5, 0.90) if not lv else (0.85,), skin=F['coco1'])


def gallon(lv):
    """the yellow 25-litre oil can everyone keeps: rounded shoulders, its handle, one ribbed side"""
    from hard import L as D
    m = Mesh()
    r = D['plastic']
    W, Dp = 0.135, 0.105
    lv_ = [(0.0, 0.90), (0.012, 1.0), (0.30, 1.0), (0.355, 0.86), (0.375, 0.5)] if not lv else [(0.0, 1.0), (0.32, 1.0), (0.375, 0.55)]
    k = 12 if not lv else 8
    rings, uv = [], []
    for y, q in lv_:
        row, t = [], []
        for e in range(k + 1):
            a = 2 * math.pi * ((e % k) + 0.5) / k
            c, s = math.cos(a), math.sin(a)
            f = (abs(c) ** 5 + abs(s) ** 5) ** (-1 / 5)
            row.append((W * q * c * f, y, Dp * q * s * f))
            t.append((r[0] + (r[2] - r[0]) * e / k, r[3] - (r[3] - r[1]) * y / 0.4))
        rings.append(row)
        uv.append(t)
    loft(m, rings, uv, layer=0, kind=TEX, paint=3)
    m.box((0, 0.374, 0), (W, 0.004, Dp), skip='y', kind=TEX, layer=0, uv=sub(r, 0, 0, 0.3, 0.2), paint=3)
    if not lv:
        beam(m, [(-0.085, 0.35, 0), (-0.07, 0.415, 0), (0.02, 0.415, 0), (0.035, 0.365, 0)], (0, 0, 1), 0.03, 0.022, sub(r, 0, 0.3, 0.6, 0.45), layer=0, kind=TEX, paint=3)
        m.lathe([(0.026, 0.37), (0.026, 0.405), (0, 0.405)], 8, mid=(0.082, 0, 0), kind=PLAIN, colour='#b23a2c', gloss=110)
    return shade(m, lambda p: 0.6 + 0.4 * np.clip(p[:, 1] / 0.1, 0, 1))


def build():
    import produce
    if not produce.L.rect:
        produce.charts()                                               # (its charts' places, for the husks)
    import hard
    if not hard.L.rect:
        hard.charts()
    charts()
    import fish
    fish.charts(L)
    own = 'made grain by grain'
    for k, (nm, tone, pt) in enumerate((('rice', '#ffffff', 1.25), ('gari', '#ffffff', 1.15), ('beans', '#ffffff', 1.3), ('maize', '#ffffff', 1.25), ('groundnuts', '#ffffff', 1.3),
                                        ('agushi', '#ffffff', 1.3), ('dried-pepper', '#ffffff', 1.5), ('flour', '#ffffff', 1.1))):
        # (a cone for a basin: its edge, at y 0, lies at the basin's rim; a low bed for an open sack or a plastic basin)
        H = {'dried-pepper': 0.15, 'flour': 0.19, 'gari': 0.2}.get(nm, 0.17)
        piece(nm, mound(nm, 0.285, H, 300 + k, 0, tone, pt), mound(nm, 0.285, H, 300 + k, 1, tone, pt), own)
        piece(nm + '-bed', mound(nm, 0.208, 0.07, 320 + k, 0, tone, 1.6, 0.0), mound(nm, 0.208, 0.07, 320 + k, 1, tone, 1.6, 0.0), own)
    # (gari fried with palm oil; konkonte, the grey-brown flour)
    piece('gari-yellow', mound('gari', 0.285, 0.18, 341, 0, '#f7c94e', 1.2), mound('gari', 0.285, 0.18, 341, 1, '#f7c94e', 1.2), own)
    piece('konkonte', mound('flour', 0.285, 0.18, 342, 0, '#c4ad90', 1.15), mound('flour', 0.285, 0.18, 342, 1, '#c4ad90', 1.15), own)
    piece('charcoal', coal(0, 0.15, 0.13, 0.032, 351), coal(1, 0.15, 0.13, 0.032, 351), 'chinese_cedar_bark (Poly Haven, CC0)')
    piece('charcoal-b', coal(0, 0.15, 0.10, 0.034, 352), coal(1, 0.15, 0.10, 0.034, 352), 'chinese_cedar_bark (Poly Haven, CC0)')
    piece('charcoal-bed', coal(0, 0.19, 0.10, 0.04, 353), coal(1, 0.19, 0.10, 0.04, 353), 'chinese_cedar_bark (Poly Haven, CC0)')
    piece('spice-ring', sachets(0), sachets(1), 'made')
    piece('oil-bottles', bottles(0, 4, 2, 361), bottles(1, 4, 2, 361), 'made')
    piece('oil-bottles-b', bottles(0, 3, 2, 362), bottles(1, 3, 2, 362), 'made')
    piece('gallon', gallon(0), gallon(1), 'made')
    piece('sheet', sheet(0, 1.6, 1.1, 371), sheet(1, 1.6, 1.1, 371), 'made', shadow=False)
    piece('husks', husks(0), husks(1), 'made; market_stock.glb')
    fish.pieces(L)
    return L
