"""The stands' pieces (docs/worklog/markets-stands.md), 19 Dec 2026: the grills and what roasts on them, popcorn, the juice
dispenser, ice-chest drinks, the glass-sided box. From the bakes of source.py and the charts of pictures.py.

  uv run --no-project --with numpy --with pillow --with scipy python tools/trade/stands/pieces.py

Frame: metres, y up, the front (customers) towards -Z, the foot on y 0."""
import json
import struct

from kit import *  # noqa: F401,F403

PI = math.pi
RECT = json.loads((SRC / 'rects.json').read_text())
tx = lambda n, **k: dict(layer=RECT[n][0], kind=k.pop('kind', TEX), **k)          # a chart's layer and kind
uv = lambda n, *f: sub(RECT[n][1:], *f) if f else tuple(RECT[n][1:])
HIS = 'Kobina\'s models: '
CORN = HIS + 'Roasted Corn 001 (no licence given)'


def rot(x=0.0, y=0.0, z=0.0):
    """turned about z, then x, then y (degrees)"""
    a, b, c = np.radians([x, y, z])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Q = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Q


def lay(m, o, at=(0, 0, 0), R=None, scale=1.0):
    """a mesh laid into another, turned any way"""
    p, n, t, a, i = o.arrays()
    R = np.eye(3) if R is None else R
    m.p.append(((p * scale) @ R.T + at).astype(np.float32))
    m.n.append((n @ R.T).astype(np.float32))
    m.t.append(t); m.a.append(a.copy()); m.i.append(i + m.nv)
    m.nv += len(p)
    return m


def drop(m, keep):
    """only the triangles whose middle (and face) `keep` says yes to"""
    p, n, t, a, i = m.arrays()
    tri = i.reshape(-1, 3)
    c = p[tri].mean(1)
    f = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-12)
    ok = keep(c, f)
    o = Mesh()
    o.p, o.n, o.t, o.a, o.i, o.nv = [p], [n], [t], [a], [tri[ok].reshape(-1)], len(p)
    return o


def baked(path, chart, **k):
    """a remeshed body, its uvs taken into its chart"""
    b = (SRC / path).read_bytes()
    nv, ni = struct.unpack('<II', b[4:12])
    f = np.frombuffer(b, '<f4', nv * 8, 12)
    r = uv(chart)
    t = f[nv * 6:].reshape(-1, 2)
    return Mesh().add(f[:nv * 3], f[nv * 3:nv * 6], t * [r[2] - r[0], r[3] - r[1]] + [r[0], r[1]], np.frombuffer(b, '<u4', ni, 12 + nv * 32), **tx(chart, **k))


def soup(P, crease=35, **k):
    """loose triangles as a mesh, smooth over bends shallower than `crease`"""
    f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    ar = np.linalg.norm(f, axis=1)
    P, f, ar = P[ar > 1e-9], f[ar > 1e-9], ar[ar > 1e-9]
    u = f / ar[:, None]
    _, key = np.unique(np.round(P.reshape(-1, 3) * 2e4).astype(int), axis=0, return_inverse=True)
    key = key.reshape(-1)
    n = np.zeros((len(P) * 3, 3))
    by = [[] for _ in range(key.max() + 1)]
    for c, v in enumerate(key):
        by[v].append(c)
    for q in by:
        for c in q:
            s = sum(f[o // 3] for o in q if u[o // 3] @ u[c // 3] > math.cos(math.radians(crease)))
            n[c] = s / np.linalg.norm(s)
    return Mesh().add(P.reshape(-1, 3), n, None, np.arange(len(P) * 3), **k)


def plate(m, c, thick=0.0, **k):
    """a flat quad, seen from both sides when it has no thickness"""
    m.quad(c, **k)
    m.quad([c[1], c[0], c[3], c[2]], **({**k, 'uv': (k['uv'][2], k['uv'][1], k['uv'][0], k['uv'][3])} if k.get('uv') else k))
    return m


def rrect(w, d, r, n=2):
    """a rounded rectangle round y, closed (its last point its first), and the run along it 0..1"""
    q = []
    for cx, cz, a0 in ((w / 2 - r, -d / 2 + r, -90), (w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180)):
        for e in range(n + 1):
            a = math.radians(a0 + 90 * e / n)
            q.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    q = np.array(q + q[:1])
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    return q, run / run[-1]


def rings(m, levels, w, d, r, chart, n=2, vs=None, **k):
    """a rounded box's wall: levels of (height, how much it grows outward)"""
    R, T = [], []
    for j, (y, g) in enumerate(levels):
        q, run = rrect(w + 2 * g, d + 2 * g, r + g, n)
        R.append(np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1))
        if chart:
            z = uv(chart)
            v = (vs[j] if vs else 1 - (y - levels[0][0]) / (levels[-1][0] - levels[0][0]))
            T.append(np.stack([z[0] + (z[2] - z[0]) * run, np.full(len(q), z[1] + (z[3] - z[1]) * v)], 1))
        else:
            T.append(np.zeros((len(q), 2)))
    return loft(m, R, T, **(tx(chart) if chart else {}), **k)


def top(m, y, w, d, r, chart=None, n=2, down=False, **k):
    """a rounded lid's flat"""
    q, _ = rrect(w, d, r, n)
    q = q[:-1]
    z = uv(chart) if chart else (0, 0, 0, 0)
    t = np.stack([z[0] + (z[2] - z[0]) * (0.5 - q[:, 0] / w), z[1] + (z[3] - z[1]) * (0.5 - q[:, 1] / d)], 1)
    tri = [(0, e + 1, e) if not down else (0, e, e + 1) for e in range(1, len(q) - 1)]
    return m.add(np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1), np.tile([0, -1 if down else 1, 0], (len(q), 1)), t, tri, **(tx(chart) if chart else {}), **k)


# ================================================================================================ corn
LINE = np.load(SRC / 'corn/outline.npy')
RUN = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(LINE, axis=0).T))])
RUN /= RUN[-1]


def cob(look, at=(0, 0.0272, 0), spin=0, sides=8, rows=(0, 2, 3, 5, 7, 8, 9), open_=-2.0, R=None, stalk=True, under=((5.5, 0.924),)):
    """a cob along z, its tip to the front; sides that face down more than `open_` left out; `spin` in sides.
    `under`: of the eight corners the two or four lowest are fewer, each (where, how far out): closed all round for less"""
    rows = list(rows) if stalk else [r for r in rows if r < 8]
    z, r = LINE[rows, 0], LINE[rows, 1].copy()
    r[0] = 0.0
    r = r / math.cos(PI / sides) ** 0.5                  # (a polygon as wide as the round it stands for)
    v = RUN[rows]
    c = uv(look)
    t = np.gradient(np.stack([z, r], 1), axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    P, N, T, I = [], [], [], []
    ks = [(k, 1.0) for k in range(sides + 1)]
    if sides == 8:
        lo, hi = (4, 7) if len(under) == 1 else (3, 8)
        ks = [k for k in ks if k[0] <= lo] + list(under) + [k for k in ks if k[0] >= hi]
    for (s, f0), (s1, f1) in zip(ks, ks[1:]):
        a, f = np.array([s, s1]) * 2 * PI / sides + PI / sides, (f0, f1)
        u0 = min((s + spin) % sides, sides - (s1 - s))      # (never over the picture's edge)
        if math.sin(a.mean()) < open_:
            continue
        b = len(P)
        for j in range(len(rows)):
            for e in (0, 1):
                P.append((f[e] * r[j] * math.cos(a[e]), f[e] * r[j] * math.sin(a[e]), z[j]))
                N.append((t[j, 0] * math.cos(a[e]), t[j, 0] * math.sin(a[e]), -t[j, 1]))
                T.append((c[0] + (c[2] - c[0]) * (u0 + e * (s1 - s)) / sides, c[1] + (c[3] - c[1]) * v[j]))
        for j in range(len(rows) - 1):
            q = b + j * 2
            I += [(q, q + 1, q + 3), (q, q + 3, q + 2)] if j else [(q, q + 3, q + 2)]
    m = Mesh().add(P, N, T, I, **tx(look), gloss=70)
    if sides > 5:
        # the cut end of the stalk
        q = [(k * 2 * PI / sides + PI / sides, f * r[-1]) for k, f in ks[:-1]]
        e = [(d * math.cos(b), d * math.sin(b), z[-1]) for b, d in q]
        cu = sub(c, 0.1, 0.93, 0.2, 0.99)
        m.add(e, np.tile([0, 0, 1], (len(e), 1)), [(cu[0] + (cu[2] - cu[0]) * (0.5 + math.cos(b) / 2), cu[1] + (cu[3] - cu[1]) * (0.5 + math.sin(b) / 2)) for b, d in q], [x for k in range(1, len(e) - 1) for x in (0, k, k + 1)], **tx(look), gloss=30, occ=215)
    return lay(Mesh(), m, at, R)


ROAST = ('cob-light', 'cob-brown', 'cob-light', 'cob-charred')


def roast(order, seed, mid=False):
    g = np.random.default_rng(seed)
    m = Mesh()
    for k, n in enumerate(order):
        q = cob(n, spin=int(g.integers(8)), **(dict(sides=5, rows=(0, 2, 7), open_=-0.2) if mid else {}))
        lay(m, q, ((k - 1.5) * 0.0605, g.uniform(-0.001, 0.0), g.uniform(-0.008, 0.008)), rot(y=g.uniform(-3, 3)), g.uniform(0.95, 1.03))
    return m


for nm, od, sd in (('corn-roast', ('cob-light', 'cob-brown', 'cob-light', 'cob-charred'), 3), ('corn-roast-2', ('cob-brown', 'cob-light', 'cob-charred', 'cob-brown'), 8)):
    piece(nm, roast(od, sd), roast(od, sd, True), CORN)


def heap(rows, seed, mid, what, gap=0.054, rise=0.044):
    """cobs stacked as they are on a tray: rows of fewer and fewer"""
    g = np.random.default_rng(seed)
    m = Mesh()
    for j, n in enumerate(rows):
        for k in range(n):
            edge = k in (0, n - 1)
            q = what(int(g.integers(8)), mid, j, edge)
            lay(m, q, ((k - (n - 1) / 2) * gap + g.uniform(-.002, .002), j * rise, g.uniform(-0.012, 0.012)), rot(y=g.uniform(-5, 5) + (180 if g.random() < 0.25 else 0), x=g.uniform(-1.5, 1.5) * (j > 0)), g.uniform(0.93, 1.04))
    p = m.arrays()[0]
    h = 0.001 - float(p[:, 1].min())
    return lay(Mesh(), m, (0, max(0.0, h) if mid else h, 0))


def bare(spin, mid, j, edge):
    if mid:
        return cob('cob-raw', spin=spin, sides=5, rows=(0, 3, 7), open_=0.1 if not edge else -0.2, stalk=False)
    return cob('cob-raw', spin=spin, sides=8, rows=(0, 2, 5, 7, 9), under=((4.5, 1.2), (6.5, 1.2)))


piece('corn-raw', heap((5, 4, 3), 5, False, bare), heap((5, 4, 3), 5, True, bare), CORN)


def husked(spin, mid, j, edge):
    """a cob still in its husk: leaves closed to a point at the front, a stalk behind"""
    prof = [(-0.145, 0.004), (-0.115, 0.013), (-0.055, 0.028), (0.03, 0.031), (0.085, 0.020), (0.092, 0.009), (0.125, 0.0085)]
    prof = prof if not mid else [prof[0], prof[2], prof[4]]
    s = 7 if not mid else 4
    z, r = np.array(prof).T
    a = np.arange(s + 1) / s * 2 * PI + 0.3
    R = np.stack([np.stack([rr * np.cos(a) * (1 + 0.05 * np.sin(3 * a + zz * 30)), rr * np.sin(a), np.full(s + 1, zz)], 1) for zz, rr in zip(z, r)])
    c = uv('husk')
    v = (z - z[0]) / (z[-1] - z[0])
    T = np.stack([np.stack([c[0] + (c[2] - c[0]) * np.arange(s + 1) / s, np.full(s + 1, c[1] + (c[3] - c[1]) * q)], 1) for q in v])
    m = loft(Mesh(), R, T, **tx('husk'), gloss=60)
    if not mid:
        cu = sub(c, 0.1, 0.02, 0.2, 0.06)                   # the stalk's cut end, and the dry silk at the tip
        m.add(R[-1][:-1], np.tile([0, 0, 1], (s, 1)), [(cu[0] + (cu[2] - cu[0]) * (0.5 + math.cos(b) / 2), cu[1] + (cu[3] - cu[1]) * (0.5 + math.sin(b) / 2)) for b in a[:-1]], [x for k in range(1, s - 1) for x in (0, k, k + 1)], **tx('husk'), gloss=30)
        for b in (0.3, 1.4, 2.5):
            d = np.array([math.cos(b), math.sin(b), 0])
            plate(m, [np.array([0, 0, -0.132]) + d * 0.005, np.array([0, 0, -0.132]) - d * 0.005, np.array([0.006 * (b - 1.4), -0.008, -0.172]) - d * 0.009, np.array([0.004, -0.004, -0.180]) + d * 0.007], kind=PLAIN, colour='#6e4a2a', gloss=35)
        # a loose leaf curling off it
        w = np.array([0.006, 0.020, 0.004])
        pz, py = np.array([0.07, -0.03, -0.12]), np.array([0.024, 0.037, 0.030])
        L = np.stack([np.stack([[-ww, 0, ww], [yy, yy + 0.006, yy], [zz] * 3], 1) for ww, yy, zz in zip(w, py, pz)])
        LT = np.stack([np.stack([c[0] + (c[2] - c[0]) * np.array([0.1, 0.25, 0.4]), np.full(3, c[1] + (c[3] - c[1]) * q)], 1) for q in (0.9, 0.5, 0.05)])
        lay(m, loft(Mesh(), L, LT, closed=False, **tx('husk')), R=rot(z=spin * 45.0))
    if mid:
        m = drop(m, lambda c, f: f[:, 1] > -0.3)
    return lay(Mesh(), m, (0, 0.031, 0))


piece('corn-husk', heap((4, 3), 12, False, husked, 0.06, 0.05), heap((4, 3), 12, True, husked, 0.06, 0.05), CORN + ', husk from ambientCG PaintedWood007A (CC0)')


# ================================================================================================ plantain and groundnuts
def finger(g, mid=False):
    """a peeled plantain, roasted: bent, flat-sided, blunt at both ends"""
    L, bend, w = g.uniform(0.15, 0.185), g.uniform(0.016, 0.030), g.uniform(0.0165, 0.0195)
    t = np.array([0, 0.05, 0.3, 0.55, 0.8, 0.955, 1.0]) if not mid else np.array([0, 0.14, 0.86, 1.0])
    q = np.array([0, 0.72, 1.0, 1.02, 0.88, 0.6, 0]) if not mid else np.array([0, 1.0, 0.95, 0])
    s = 7 if not mid else 3
    a = np.arange(s + 1) / s * 2 * PI - PI / 2
    sq = 1 + 0.07 * np.cos(4 * a)
    R = np.stack([np.stack([(tt - 0.5) * L + 0 * a, 0.0155 + q_ * w * 0.9 * np.sin(a) * sq, -bend * 4 * tt * (1 - tt) + bend * 0.6 + q_ * w * np.cos(a) * sq], 1) for tt, q_ in zip(t, q)])
    c = uv('plantain')
    T = np.stack([np.stack([np.full(s + 1, c[0] + (c[2] - c[0]) * tt), c[1] + (c[3] - c[1]) * np.arange(s + 1) / s], 1) for tt in t])
    m = loft(Mesh(), R, T, **tx('plantain'), gloss=90)
    return drop(m, lambda c, f: f[:, 1] > -0.85)


def plantain(mid):
    g = np.random.default_rng(14)
    m = Mesh()
    for k in range(5):
        # (across the bars, so they lie along z as the cobs do)
        lay(m, finger(g, mid), ((k - 2) * 0.047 + g.uniform(-.003, .003), g.uniform(0, 0.002), g.uniform(-0.014, 0.014)), rot(y=90 + g.uniform(-9, 9) + 180 * (k % 2 == 3)))
    p = m.arrays()[0]
    return lay(Mesh(), m, (0, 0.001 - float(p[:, 1].min()), 0))


piece('plantain-roast', plantain(False), plantain(True), 'own shape; flesh from ' + HIS + 'smoked-fish (no licence given)')


def twist(g, mid, fell=False):
    """groundnuts tied in a twist of clear polythene; one that `fell` over shows its bottom, so it has one"""
    s = 5 if not mid else 3
    a = np.arange(s + 1) / s * 2 * PI
    c = uv('nuts')
    lay0 = int(g.integers(2))                               # (one half of the picture or the other)
    lv = [(0.0, 0.013), (0.010, 0.0225), (0.034, 0.0215), (0.053, 0.0035)] if not mid else [(0.0, 0.022), (0.058, 0.004)]
    lv = [(-0.0015, 0.0)] * fell + lv
    R = np.stack([np.stack([r * np.cos(a) * 1.12, np.full(s + 1, y), r * np.sin(a) * 0.9], 1) for y, r in lv])
    T = np.stack([np.stack([c[0] + (c[2] - c[0]) * np.arange(s + 1) / s, np.full(s + 1, c[3] + (c[1] - c[3]) * (0.5 * lay0 + 0.48 * max(0, y) / 0.06 + 0.1 * (y < 0)))], 1) for y, r in lv])
    m = loft(Mesh(), R, T, **tx('nuts'), gloss=190)
    if not mid:
        for e in range(3):                                  # (the gathered neck, flaring)
            b = e * PI / 3
            d = np.array([math.cos(b), 0, math.sin(b)])
            f = [np.array([0, 0.052, 0]) - d * 0.003, np.array([0, 0.052, 0]) + d * 0.003, np.array([0.004, 0.083, 0.003]) + d * 0.013, np.array([0.004, 0.080, 0.003]) - d * 0.012]
            plate(m, f, kind=CLEAR, colour='#eef0ee', gloss=215)
    return m


def twists(mid):
    g = np.random.default_rng(31)
    m = Mesh()
    for k in range(8):
        x, z = (k % 4 - 1.5) * 0.058 + g.uniform(-.008, .008), (k // 4 - 0.5) * 0.062 + g.uniform(-.008, .008)
        if k in (2, 5):                                     # two fell over
            lay(m, twist(g, mid, True), (x, 0.021, z), rot(x=84, y=g.uniform(0, 360)))
        else:
            lay(m, twist(g, mid), (x, 0.002, z), rot(x=g.uniform(-12, 12), z=g.uniform(-12, 12), y=g.uniform(0, 360)))
    p = m.arrays()[0]
    return lay(Mesh(), m, (0, 0.0005 - float(p[:, 1].min()), 0))


piece('groundnut-twists', twists(False), twists(True), 'own shape and picture', shadow=False)


# ================================================================================================ fire
def lump(k, at, R, scale=1.0, glow=False, chart='lump', lit=0.5):
    """one of his charcoal lumps; lit: its sides up to `lit` of its height glow, its crown ash"""
    b = (SRC / f'coals/lump{k}_low.bin').read_bytes()
    nv, ni = struct.unpack('<II', b[4:12])
    f = np.frombuffer(b, '<f4', nv * 8, 12)
    p = (f[:nv * 3].reshape(-1, 3) * scale) @ R.T
    i = np.frombuffer(b, '<u4', ni, 12 + nv * 32).reshape(-1, 3)
    t = p[i]
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    r = uv(chart)
    lo, hi = p.min(0), p.max(0)
    m = Mesh()
    cy = (t.mean(1)[:, 1] - lo[1]) / (hi[1] - lo[1])
    for q in range(len(t)):
        if n[q, 1] < -0.5:
            continue
        if glow and cy[q] < lit and n[q, 1] < lit + 0.05:
            m.add(t[q], np.tile(n[q], (3, 1)), None, [0, 1, 2], kind=GLOW, colour=('#e04a10', '#c93208', '#e8641a')[q % 3])
        else:
            ax = np.argmax(abs(n[q]))
            w = [a for a in range(3) if a != ax]
            s = np.clip((t[q][:, w] - lo[w]) / max(hi - lo), 0, 1)
            m.add(t[q], np.tile(n[q], (3, 1)), s * [r[2] - r[0], r[3] - r[1]] + [r[0], r[1]], [0, 1, 2], **tx(chart), gloss=20)
    return lay(Mesh(), m, at)


def anyhow(g):
    return rot(*g.uniform(0, 360, 3))


SPOTS = np.load(SRC / 'coals/spots.npy')
RIM, RAD, LONG, BED_Y = 0.78, 0.29, 0.88, 0.695


def drum(m, segs, xs, **k):
    """half a drum on its side: u along it, v from the front lip under it to the back one"""
    a = np.linspace(0, PI, segs + 1)
    c = uv('drum')
    R, T = [], []
    for x, g in xs:
        r = RAD + g
        R.append(np.stack([np.full(segs + 1, x), RIM - r * np.sin(a), -r * np.cos(a)], 1))
        T.append(np.stack([np.full(segs + 1, c[0] + (c[2] - c[0]) * (x / LONG + 0.5)), c[1] + (c[3] - c[1]) * a / PI], 1))
    loft(m, R, T, closed=False, **tx('drum'), **k)
    for s in (-1, 1):                                       # its two ends, dished in a little
        e = R[0 if s < 0 else -1]
        z = sub(c, 0.02, 0.0, 0.30, 0.5)
        t = [(z[0] + (z[2] - z[0]) * (0.5 + q[2] / RAD / 2), z[1] + (z[3] - z[1]) * (RIM - q[1]) / RAD) for q in e]
        tri = [(0, j, j + 1) if s > 0 else (0, j + 1, j) for j in range(1, len(e) - 1)]
        n = np.tile([s, 0, 0], (len(e), 1))
        f = np.cross(e[tri[0][1]] - e[0], e[tri[0][2]] - e[0])
        if f[0] * s < 0:
            tri = [(p, r, q) for p, q, r in tri]
        m.add(e, n, t, tri, **tx('drum'), **k)
    return m


def grill(mid):
    g = np.random.default_rng(77)
    m = Mesh()
    H = LONG / 2
    xs = [(-H, 0), (-0.165, 0), (-0.1452, 0.008), (-0.125, 0), (0.125, 0), (0.1452, 0.008), (0.165, 0), (H, 0)] if not mid else [(-H, 0), (H, 0)]
    drum(m, 10 if not mid else 5, xs)
    # (far off there is no mesh: the embers come up to just under what lies on it, and darker, as seen through it)
    bed = RIM - 0.030 if mid else BED_Y
    w = math.sqrt(RAD ** 2 - (RIM - bed) ** 2)
    so = uv('soot')
    # (the drum is ten flats, 4 mm inside its round at their middles: what is inside stays clear of them)
    i, b = RAD - 0.006, w * math.cos(PI / (10 if mid else 20)) - 0.008
    h = H - 0.006
    for s in (-1, 1):
        # (inside, seen between the bars: front and back wall, the ends; the light goes down into it)
        q = [(-h, bed - 0.004, s * b), (h, bed - 0.004, s * b), (h, RIM, s * i), (-h, RIM, s * i)]
        m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], uv=so, **tx('soot'), occ=120)
        q = [(s * h, bed - 0.004, -b), (s * h, bed - 0.004, b), (s * h, RIM, i), (s * h, RIM, -i)]
        m.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], uv=so, **tx('soot'), occ=120)
        if not mid:
            # the cut lip, turned out flat
            q = [(-H - .008, RIM, s * (RAD + .012)), (H + .008, RIM, s * (RAD + .012)), (H + .008, RIM, s * i), (-H - .008, RIM, s * i)]
            m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], uv=sub(so, 0, 0, 1, 0.06), **tx('soot'))
            q = [(s * (H + .008), RIM, -i), (s * (H + .008), RIM, i), (s * h, RIM, i), (s * h, RIM, -i)]
            m.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], uv=sub(so, 0, .1, 1, 0.16), **tx('soot'))
    c = uv('coals')
    m.quad([(h, bed, -b), (-h, bed, -b), (-h, bed, b), (h, bed, b)], uv=(c[0], c[3], c[2], c[1]), **tx('coals', kind=BED), colour='#8c8c8c' if mid else '#ffffff')
    # legs of angle iron outside the lips, splayed; a rail round them
    for sx in (-1, 1):
        for sz in (-1, 1):
            a0, a1 = np.array([sx * 0.395, 0.0, sz * 0.345]), np.array([sx * 0.365, RIM - 0.004, sz * 0.300])
            lw = 0.034
            for d in ((-sx * lw, 0, 0), (0, 0, -sz * lw)):
                d = np.array(d)
                q = [a0, a0 + d, a1 + d, a1]
                if mid:
                    f = np.cross(q[1] - q[0], q[2] - q[0])
                    out = np.array([0, 0, sz]) if d[0] else np.array([sx, 0, 0])
                    m.quad(q if f @ out > 0 else [q[1], q[0], q[3], q[2]], uv=sub(so, 0, 0, 0.12, 1), **tx('soot'))
                else:
                    plate(m, q, uv=sub(so, 0.02, 0, 0.12, 1), **tx('soot'))
    if not mid:
        y, f = 0.20, 0.20 / RIM
        lx, lz = 0.395 - 0.030 * f, 0.345 - 0.045 * f
        for s in (-1, 1):
            beam(m, [(-lx, y, s * lz), (lx, y, s * lz)], (0, 1, 0), 0.026, 0.005, sub(so, 0, 0.2, 1, 0.3), **tx('soot'))
            beam(m, [(s * lx, y + 0.005, -lz), (s * lx, y + 0.005, lz)], (0, 1, 0), 0.026, 0.005, sub(so, 0, 0.4, 1, 0.5), **tx('soot'))
        # the mesh: welded wire, black, sagging between the lips
        sag = lambda x, z: RIM + 0.005 - 0.011 * (1 - (z / RAD) ** 2) * (1 - 0.5 * (x / H) ** 2)
        wi, N = 0.0021, []
        for z in np.linspace(-0.285, 0.285, 15):
            for x0, x1 in ((-H - 0.004, 0.0), (0.0, H + 0.004)):
                m.quad([(x1, sag(x1, z), z - wi), (x0, sag(x0, z), z - wi), (x0, sag(x0, z), z + wi), (x1, sag(x1, z), z + wi)], kind=PLAIN, colour='#2b2522', gloss=60)
        for x in np.linspace(-0.43, 0.43, 24):
            for z0, z1 in ((-0.297, 0.0), (0.0, 0.297)):
                m.quad([(x + wi, sag(x, z0) + .002, z0), (x - wi, sag(x, z0) + .002, z0), (x - wi, sag(x, z1) + .002, z1), (x + wi, sag(x, z1) + .002, z1)], kind=PLAIN, colour='#332b26', gloss=60)
        for k, (a, d) in enumerate(SPOTS):
            # (deep in the drum, seen from above through the bars: lit higher up than the coal pot's)
            lay(m, lump(k % 5, ((0.5 - a) * 2 * h, BED_Y + 0.008, (d - 0.5) * 2 * b), anyhow(g), g.uniform(0.95, 1.25), True, lit=0.72))
    return m


piece('drum-grill', grill(False), grill(True), 'own shape; coals from ' + CORN + '; metal from ambientCG PaintedMetal006, Metal041B (CC0)')


def coalpot(mid):
    """the sheet-iron coal pot: a foot with its draught door, a waist, a bowl of coals"""
    g = np.random.default_rng(5)
    s = 14 if not mid else 7
    m = Mesh()
    p = uv('pot')
    prof = [(0.150, 0.0), (0.146, 0.012), (0.112, 0.125), (0.122, 0.150), (0.192, 0.272), (0.201, 0.285)] if not mid else [(0.150, 0.0), (0.112, 0.130), (0.201, 0.285)]
    m.lathe(prof, s, uv=p, **tx('pot'))
    m.lathe([(0.160, 0.245), (0.190, 0.284)] if not mid else [(0.160, 0.245), (0.201, 0.285)], s, uv=sub(uv('soot'), 0, 0, 1, 0.2), inside=True, **tx('soot'), occ=140)
    if not mid:
        m.lathe([(0.201, 0.285), (0.190, 0.2841)][::-1], s, uv=sub(uv('soot'), 0, .3, 1, .34), inside=True, **tx('soot'))
    # the coals, heaped to the rim
    c = uv('coals')
    q = [0.30, 0.16, 0.0] if not mid else [0.30, 0.0]
    disc(m, [(0.170, 0.250), (0.10, 0.268), (0.0, 0.274)] if not mid else [(0.170, 0.250), (0, 0.272)], s, sub(c, 0.31, 0.19, 0.69, 0.81), [1, .6, 0] if not mid else [1, 0], **tx('coals'))
    if not mid:
        for k in range(6):
            a, r = k * 1.05 + 0.3, (0.05, 0.105)[k % 2]
            lay(m, lump(k % 5, (r * math.cos(a), 0.277 - r * 0.05, r * math.sin(a)), anyhow(g), g.uniform(1.0, 1.3), True))
        # the draught door cut in the foot, dark inside, ash fallen out of it
        z = lambda y: -(0.146 + (0.112 - 0.146) * (y - 0.012) / 0.113) - 0.0025
        wz = 0.047
        back = lambda y: (z(y) + 0.0025) * math.cos(0.33) / math.cos(0.11) - 0.003
        m.quad([(wz, 0.018, -0.1455), (-wz, 0.018, -0.1455), (-wz, 0.088, -0.1245), (wz, 0.088, -0.1245)], kind=PLAIN, colour='#0d0b0a', gloss=5)
        for x in (-wz, wz):
            beam(m, [(x, 0.016, -0.1465), (x, 0.090, -0.1255)], (1, 0, 0), 0.006, 0.004, sub(p, 0, 0.2, 0.3, 0.3), skip='w', **tx('pot'))
        beam(m, [(wz + .003, 0.090, -0.1255), (-wz - .003, 0.090, -0.1255)], (0, 1, 0), 0.006, 0.004, sub(p, 0, 0.2, 0.3, 0.3), **tx('pot'))
        for sx in (-1, 1):                                  # two wire loops to carry it by
            pts = [(sx * 0.158, 0.247, -0.045), (sx * 0.232, 0.232, -0.032), (sx * 0.232, 0.232, 0.032), (sx * 0.158, 0.247, 0.045)]
            for a, b in zip(pts, pts[1:]):
                m.tube(a, b, 0.0045, 4, kind=PLAIN, colour='#4a4441', gloss=70)
    return m


piece('coal-pot', coalpot(False), coalpot(True), 'own shape; coals from ' + CORN + '; metal from ambientCG Metal041B (CC0)')


def sack(mid):
    """a woven sack of charcoal standing open, its mouth rolled down"""
    g = np.random.default_rng(21)
    s = 12 if not mid else 6
    a = np.arange(s + 1) / s * 2 * PI
    lv = [(0.0, .84, 0), (0.05, 1.0, .01), (0.22, 1.05, .02), (0.40, 1.0, .03), (0.52, 0.93, .03), (0.565, 0.90, .02), (0.575, 0.80, .02)] if not mid else [(0.0, .9, 0), (0.25, 1.05, .02), (0.575, 0.85, .02)]
    c = uv('sack')
    R, T = [], []
    ph = g.uniform(0, 6, 3)
    for y, r, b in lv:
        e = 0.62
        x, z = np.sign(np.cos(a)) * abs(np.cos(a)) ** e, np.sign(np.sin(a)) * abs(np.sin(a)) ** e
        k = r * (1 + b * np.sin(3 * a + ph[0] + y * 9) + b * 0.8 * np.sin(5 * a + ph[1] - y * 14))
        k[-1] = k[0]
        R.append(np.stack([0.200 * k * x + 0.02 * y, np.full(s + 1, y) + (0.02 * np.sin(2 * a + ph[2]) if y > 0.5 else 0), 0.160 * k * z], 1))
        R[-1][-1] = R[-1][0]
        T.append(np.stack([c[0] + (c[2] - c[0]) * np.arange(s + 1) / s, np.full(s + 1, c[3] + (c[1] - c[3]) * min(1, y / 0.575 * 0.97 + (0.03 if r == 0.80 else 0)))], 1))
    m = loft(Mesh(), R, T, **tx('sack'), gloss=45)
    # charcoal heaped in the mouth
    rim = R[-1]
    cen = rim[:-1].mean(0)
    k = uv('char')
    lev = [(1.0, -0.012), (0.55, 0.035), (0.0, 0.055)] if not mid else [(1.0, -0.005), (0.0, 0.05)]
    Q = np.stack([(rim - cen) * [r, 0, r] + cen + [0, h, 0] for r, h in lev])
    QT = np.stack([np.stack([k[0] + (k[2] - k[0]) * (0.5 + (q[:, 0] - cen[0]) * 2.4), k[1] + (k[3] - k[1]) * (0.5 + (q[:, 2] - cen[2]) * 3.0)], 1) for q in Q])
    loft(m, Q, QT, **tx('char'), gloss=25)
    if not mid:
        for e in range(13):
            t, r = e * 2.4, 0.135 * math.sqrt((e + 0.5) / 13)
            lay(m, lump(e % 5, (cen[0] + r * math.cos(t), cen[1] + 0.056 - r * 0.35, cen[2] + r * 0.8 * math.sin(t)), anyhow(g), g.uniform(1.1, 1.7), chart='char'))
        for e, (x, z) in enumerate(((0.235, -0.12), (0.10, -0.215), (-0.05, -0.20))):
            lay(m, lump(e, (x, 0.014, z), anyhow(g), 1.0, chart='char'))
    return m


piece('charcoal-bag', sack(False), sack(True), 'own shape; charcoal from ' + CORN + '; weave from ambientCG Fabric030 (CC0)')


def fan(mid):
    """a round fan of plaited straw with its stick, lying flat; a stand tilts it"""
    s, r = 16 if not mid else 7, 0.14
    m = Mesh()
    c = uv('fan')
    a = np.arange(s) / s * 2 * PI
    for sg in (1, -1):
        y = 0.010 + 0.0025 * sg
        p = np.concatenate([[[0, y + 0.006, 0]], np.stack([r * np.cos(a), np.full(s, y), r * np.sin(a) * 0.96], 1)])
        t = np.concatenate([[[(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]], np.stack([(c[0] + c[2]) / 2 + (c[2] - c[0]) / 2 * np.cos(a), (c[1] + c[3]) / 2 + (c[3] - c[1]) / 2 * np.sin(a)], 1)])
        tri = [(0, 1 + (e + 1) % s, 1 + e) if sg > 0 else (0, 1 + e, 1 + (e + 1) % s) for e in range(s)]
        m.add(p, np.tile([0, sg, 0], (len(p), 1)), t, tri, **tx('fan'), gloss=40)
    st = uv('stick')
    if not mid:
        m.lathe([(r, 0.0075), (r, 0.0125)], s, uv=sub(c, 0.46, 0.0, 0.54, 0.03), smooth=False, **tx('fan'))
        m.p[-1][:, 2] *= 0.96
        beam(m, [(0, 0.012, 0.115), (0, 0.012, 0.275)], (1, 0, 0), [0.020, 0.024], 0.014, st, caps='01', **tx('stick'))
        beam(m, [(0, 0.015, -0.10), (0, 0.015, 0.115)], (1, 0, 0), [0.008, 0.016], 0.010, st, skip='w', caps='0', **tx('stick'))
    else:
        m.quad([(0.012, 0.014, 0.13), (-0.012, 0.014, 0.13), (-0.012, 0.014, 0.275), (0.012, 0.014, 0.275)], uv=sub(st, 0, 0, 1, 0.4), **tx('stick'))
    return m


piece('hand-fan', fan(False), fan(True), 'own shape; plait from ' + HIS + 'Straw Sun Hat (no licence given)')


# ================================================================================================ popcorn
GEORGIY = '"Popcorn Machine" by Georgiy_Liahov (CC BY 4.0)'
NIKKI = '"Vintage Popcorn Cart" by Nikki_Maru (CC BY 4.0)'


def corn_heap(m, y, w, d, high, mid=False, peak=(0, 0), chart='popcorn', seed=4):
    """popcorn heaped in a case: a grid sunk at its glass, its picture the photograph"""
    g = np.random.default_rng(seed)
    nx, nz = (9, 7) if not mid else (4, 3)
    u, v = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, nz))
    h = np.exp(-((u - peak[0]) ** 2 * 1.1 + (v - peak[1]) ** 2 * 0.9))
    h = (h - h.min()) / np.ptp(h)
    H = y + high * (0.28 + 0.72 * h) + g.uniform(-1, 1, u.shape) * (0.006 if not mid else 0)
    P = np.stack([u * w / 2, H, v * d / 2], -1)
    c = uv(chart)
    T = np.stack([c[0] + (c[2] - c[0]) * (0.5 - u / 2), c[1] + (c[3] - c[1]) * (0.5 - v / 2)], -1)
    loft(m, P, T, closed=False, **tx(chart), gloss=30)
    # its sides where it lies against the glass
    edge = [(P[0], (0, 0, -1)), (P[-1], (0, 0, 1)), (P[:, 0], (-1, 0, 0)), (P[:, -1], (1, 0, 0))]
    for q, n in edge:
        t = np.linspace(0, 1, len(q))
        pos = np.concatenate([q, q * [1, 0, 1] + [0, y, 0]])
        tt = np.concatenate([np.stack([c[0] + (c[2] - c[0]) * t, c[1] + (c[3] - c[1]) * (0.9 - (q[:, 1] - y) * 3)], 1), np.stack([c[0] + (c[2] - c[0]) * t, np.full(len(q), c[1] + (c[3] - c[1]) * 0.9)], 1)])
        k = len(q)
        I = [x for e in range(k - 1) for x in (e, e + 1, k + e + 1, e, k + e + 1, k + e)]
        f = np.cross(pos[I[1]] - pos[I[0]], pos[I[2]] - pos[I[0]])
        if f @ np.array(n) < 0:
            I = [x for e in range(0, len(I), 3) for x in (I[e], I[e + 2], I[e + 1])]
        m.add(pos, np.tile(n, (2 * k, 1)), tt, I, **tx(chart), gloss=30)
    return m


def machine_mid():
    """the same machine by hand, to the near one's measures (remeshed this far down its picture smears and its window closes)"""
    m, st, pa = Mesh(), uv('steel'), uv('paint')
    steel, red = dict(**tx('steel'), gloss=150), dict(**tx('paint', paint=1), gloss=150)
    m.box((0, 0.0375, 0), (0.468, 0.075, 0.468), skip='yY', uv=sub(pa, 0, 0, 1, 0.16), **red)
    m.box((0, 0.646, 0), (0.472, 0.118, 0.468), uv={'Y': pa, 'y': pa, **{k: sub(pa, 0, 0.3, 1, 0.55) for k in 'xXzZ'}}, **red)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((sx * 0.219, 0.331, sz * 0.219), (0.030, 0.512, 0.030), skip='yY', uv=sub(st, 0, 0, 0.12, 1), **steel)
    m.lathe([(0.0, 0.373), (0.089, 0.373), (0.089, 0.478), (0.0, 0.478)], 6, mid=(-0.005, 0, -0.036), kind=PLAIN, colour='#9a9b9b', gloss=150)
    m.box((0.004, 0.534, -0.036), (0.052, 0.112, 0.030), skip='yY', kind=PLAIN, colour='#8d8e8e', gloss=130)
    h = Mesh()
    corn_heap(h, 0, 0.458, 0.458, 0.185, True, (-0.35, 0.1))
    m.join(h, (0, 0.0714, 0))
    for z, f in ((-0.2375, 1), (0.2375, -1)):
        m.quad([(f * 0.19, 0.5925, z), (-f * 0.19, 0.5925, z), (-f * 0.19, 0.698, z), (f * 0.19, 0.698, z)], uv=uv('sign'), **tx('sign', paint=1), gloss=170)
    return m


def machine(mid):
    if mid:
        return machine_mid()
    m = baked('machine/body_near.bin', 'machine', paint=1, gloss=150)
    # (his latch's two bolts, left hanging once its handle was remeshed away)
    foot = float(m.arrays()[0][:, 1].min())
    m = drop(m, lambda c, f: ~((abs(c[:, 0]) < 0.02) & (c[:, 2] > 0.222) & (c[:, 1] - foot > 0.568) & (c[:, 1] - foot < 0.582)))
    gl, sg = np.load(SRC / 'machine/glass.npy'), np.load(SRC / 'machine/sign.npy')
    lo, hi = gl.reshape(-1, 3).min(0), gl.reshape(-1, 3).max(0)
    s0, s1 = sg.reshape(-1, 3).min(0), sg.reshape(-1, 3).max(0)
    w, d = hi[0] - lo[0] - 0.010, hi[2] - lo[2] - 0.010
    cx, cz = (hi[0] + lo[0]) / 2, (hi[2] + lo[2]) / 2
    h = Mesh()
    corn_heap(h, 0, w, d, 0.185, False, (-0.35, 0.1))
    m.join(h, (cx, lo[1] + 0.002, cz))
    for q in ([(hi[0], lo[1], lo[2]), (lo[0], lo[1], lo[2]), (lo[0], hi[1], lo[2]), (hi[0], hi[1], lo[2])], [(lo[0], lo[1], hi[2]), (hi[0], lo[1], hi[2]), (hi[0], hi[1], hi[2]), (lo[0], hi[1], hi[2])],
              [(lo[0], lo[1], lo[2]), (lo[0], lo[1], hi[2]), (lo[0], hi[1], hi[2]), (lo[0], hi[1], lo[2])], [(hi[0], lo[1], hi[2]), (hi[0], lo[1], lo[2]), (hi[0], hi[1], lo[2]), (hi[0], hi[1], hi[2])]):
        m.quad(q, kind=CLEAR, colour='#f0f4f2', gloss=245)
    # the warm lamp under the head
    m.lathe([(0.0, 0.0), (0.026, 0.010), (0.030, 0.030)], 8, mid=(cx + w * 0.28, hi[1] - 0.034, cz - d * 0.1), kind=GLOW, colour='#ffb45c')
    z = s0[2] - 0.0035
    m.quad([(s1[0], s0[1], z), (s0[0], s0[1], z), (s0[0], s1[1], z), (s1[0], s1[1], z)], uv=uv('sign'), **tx('sign', paint=1), gloss=170)
    p = m.arrays()[0]
    # and one on the seller's side, on a painted plate that covers the bare panel there
    z = float(p[(p[:, 1] > s0[1] + 0.02) & (abs(p[:, 0]) < 0.228), 2].max()) + 0.0012
    e = 0.030
    m.quad([(s0[0] - e, s0[1] - 0.002, z), (s1[0] + e, s0[1] - 0.002, z), (s1[0] + e, s1[1] + 0.002, z), (s0[0] - e, s1[1] + 0.002, z)], uv=sub(uv('paint'), 0, 0.3, 1, 0.55), **tx('paint', paint=1), gloss=150)
    z += 0.0015
    m.quad([(s0[0], s0[1], z), (s1[0], s0[1], z), (s1[0], s1[1], z), (s0[0], s1[1], z)], uv=uv('sign'), **tx('sign', paint=1), gloss=170)
    return lay(Mesh(), m, (0, -float(p[:, 1].min()), 0))


piece('popcorn-machine', machine(False), machine(True), GEORGIY + ' remeshed; popcorn from ' + NIKKI)


def cart(mid):
    """the barrow a popcorn machine rides on: a painted cabinet with two wheels and a pushing bar; its top 0.80 m up"""
    W, D, Y0, Y1 = 0.62, 0.50, 0.20, 0.77
    m = Mesh()
    f, pa, st = uv('front'), uv('paint'), uv('steel')
    h = (W / 2, D / 2)
    q = lambda c, r, n, **k: m.quad(c, uv=r, **tx(n, paint=1), gloss=150, **k)
    q([(h[0], Y0, -h[1]), (-h[0], Y0, -h[1]), (-h[0], Y1, -h[1]), (h[0], Y1, -h[1])], f, 'front')
    q([(-h[0], Y0, h[1]), (h[0], Y0, h[1]), (h[0], Y1, h[1]), (-h[0], Y1, h[1])], pa, 'paint')
    q([(-h[0], Y0, -h[1]), (-h[0], Y0, h[1]), (-h[0], Y1, h[1]), (-h[0], Y1, -h[1])], pa, 'paint')
    q([(h[0], Y0, h[1]), (h[0], Y0, -h[1]), (h[0], Y1, -h[1]), (h[0], Y1, h[1])], pa, 'paint')
    m.quad([(-h[0], Y0, -h[1]), (h[0], Y0, -h[1]), (h[0], Y0, h[1]), (-h[0], Y0, h[1])], uv=pa, **tx('paint', paint=1), occ=110)
    # the steel top, its edge turned down all round
    T = (W + 0.06, D + 0.05)
    m.box((0, Y1 + 0.015, 0), (T[0], 0.03, T[1]), skip='' if not mid else 'y', uv={'Y': st, 'y': st, **{k: sub(st, 0, 0, 1, 0.1) for k in 'zZ'}, **{k: sub(st, 0, 0, .8, 0.1) for k in 'xX'}}, **tx('steel'), gloss=150)
    R = 0.215
    for sx in (-1, 1):
        x = sx * (W / 2 + 0.035)
        if mid:
            c = uv('wheel')
            a = np.arange(8) / 8 * 2 * PI
            p = np.stack([np.full(8, x), R + R * np.sin(a), 0.07 + R * np.cos(a)], 1)
            t = np.stack([(c[0] + c[2]) / 2 + (c[2] - c[0]) / 2 * np.cos(a), (c[1] + c[3]) / 2 + (c[3] - c[1]) / 2 * np.sin(a)], 1)
            tri = [(0, e, e + 1) if np.cross(p[1] - p[0], p[2] - p[0])[0] * sx > 0 else (0, e + 1, e) for e in range(1, 7)]
            m.add(p, np.tile([sx, 0, 0], (8, 1)), t, tri, **tx('wheel'))
            continue
        # tyre, rim, spokes, hub, all shapes of their own: the sky shows between them
        n, wh = 16, Mesh()
        wh.lathe([(R - 0.016, -0.013), (R, -0.009), (R, 0.009), (R - 0.016, 0.013)], n, kind=PLAIN, colour='#1f1d1c', gloss=45)
        wh.lathe([(R - 0.016, -0.013), (R - 0.028, -0.010), (R - 0.028, 0.010), (R - 0.016, 0.013)][::-1], n, kind=PLAIN, colour='#8d867c', gloss=120)
        wh.lathe([(0.0, -0.030), (0.022, -0.030), (0.022, 0.030), (0.0, 0.030)], 8, kind=PLAIN, colour='#6f6a63', gloss=110)
        w = lay(Mesh(), wh, (x, R, 0.07), rot(z=90))
        for e in range(10):
            a = e / 10 * 2 * PI
            d = np.array([0, math.sin(a), math.cos(a)])
            w.tube(np.array([x, R, 0.07]) + d * 0.02, np.array([x, R, 0.07]) + d * (R - 0.026), 0.0035, 3, kind=PLAIN, colour='#9a9389', gloss=130)
        m.join(w)
    if not mid:
        m.tube((-W / 2 - 0.02, R, 0.07), (W / 2 + 0.02, R, 0.07), 0.010, 5, kind=PLAIN, colour='#4c4844', gloss=70)
        # two legs at the front, the pushing bar behind
        for sx in (-1, 1):
            m.tube((sx * 0.27, 0.0, -0.20), (sx * 0.27, Y0, -0.20), 0.014, 6, kind=PLAIN, colour='#55504b', gloss=80)
            m.lathe([(0.0, 0.0), (0.022, 0.0), (0.022, 0.010), (0.014, 0.012)], 6, mid=(sx * 0.27, 0.0, -0.20), kind=PLAIN, colour='#262423', gloss=30)
            m.tube((sx * 0.25, 0.70, D / 2), (sx * 0.25, 0.80, D / 2 + 0.16), 0.011, 6, kind=PLAIN, colour='#a8a49d', gloss=170)
        m.tube((-0.262, 0.80, D / 2 + 0.16), (0.262, 0.80, D / 2 + 0.16), 0.013, 6, caps=True, kind=PLAIN, colour='#2b2929', gloss=70)
        # a door on the seller's side
        m.box((0, 0.48, D / 2 + 0.006), (0.46, 0.46, 0.012), skip='z', uv={k: sub(pa, 0.1, 0.1, 0.9, 0.9) if k == 'Z' else sub(pa, 0, 0, 1, 0.03) for k in 'ZxXyY'}, **tx('paint', paint=1), gloss=150)
        m.box((-0.17, 0.50, D / 2 + 0.020), (0.018, 0.10, 0.018), skip='z', kind=PLAIN, colour='#bdb9b2', gloss=170)
    else:
        m.tube((-0.262, 0.80, D / 2 + 0.16), (0.262, 0.80, D / 2 + 0.16), 0.013, 3, kind=PLAIN, colour='#2b2929', gloss=70)
    return m


piece('popcorn-cart', cart(False), cart(True), 'own shape, measured on ' + NIKKI + '; paint from ambientCG PaintedMetal004 and 006 (CC0), steel from ' + CORN)


def bag(g, mid):
    """a clear bag of popcorn tied at the top, its neck flaring over the knot"""
    s = 8 if not mid else 4
    a = np.arange(s + 1) / s * 2 * PI
    lv = [(0.0, .62), (0.012, .92), (0.07, 1.06), (0.135, .98), (0.170, .60), (0.185, .13)] if not mid else [(0.0, .95), (0.13, 1.08), (0.20, .14)]
    c = uv('bagged')
    ph = g.uniform(0, 6, 2)
    R, T = [], []
    # the picture closes on itself: twice round, starting again at the half
    i = np.r_[0:s // 2 + 1, s // 2:s + 1]
    U = np.r_[0:s // 2 + 1, 0:s // 2 + 1] / (s // 2)
    for y, r in lv:
        k = r * (1 + 0.07 * np.sin(2 * a + ph[0] + y * 25) + 0.05 * np.sin(3 * a + ph[1]))
        k[-1] = k[0]
        R.append(np.stack([0.052 * k * np.cos(a), np.full(s + 1, y), 0.043 * k * np.sin(a)], 1)[i])
        T.append(np.stack([c[0] + (c[2] - c[0]) * U, np.full(s + 2, c[3] + (c[1] - c[3]) * min(1, y / 0.21))], 1))
    m = loft(Mesh(), R, T, **tx('bagged'), gloss=200)
    if not mid:
        m.lathe([(0.007, 0.183), (0.0085, 0.190)], 5, kind=PLAIN, colour='#c5482e', gloss=60)
        q = []
        for y, r, w in ((0.188, 0.006, 0), (0.218, 0.021, 1), (0.240, 0.030, 1)):
            rr = r * (1 + 0.35 * w * np.cos(4 * a + ph[0]))
            q.append(np.stack([rr * np.cos(a) + w * 0.006, np.full(s + 1, y) + w * 0.006 * np.sin(3 * a), rr * np.sin(a) * 0.6], 1))
        loft(m, q, np.zeros((3, s + 1, 2)), kind=CLEAR, colour='#f2f4f1', gloss=225)
    return m


def bags(mid):
    g = np.random.default_rng(40)
    m = Mesh()
    for k in range(6):
        lay(m, bag(g, mid), ((k % 3 - 1) * 0.112 + g.uniform(-.006, .006), 0, (k // 3 - 0.5) * 0.102 + g.uniform(-.008, .008)), rot(x=g.uniform(-5, 5), z=g.uniform(-5, 5), y=g.uniform(0, 360)), g.uniform(0.94, 1.06))
    p = m.arrays()[0]
    return lay(Mesh(), m, (0, -float(p[:, 1].min()), 0))


piece('popcorn-bags', bags(False), bags(True), 'own shape; popcorn from ' + NIKKI)

# ================================================================================================ juice
REN = '"Espresso Machine + Juice Dispenser (Low Poly)" by Renend Studio (CC BY 4.0)'


BLACK, DARK = dict(kind=PLAIN, colour='#1e2023', gloss=150), dict(kind=PLAIN, colour='#2a2d31', gloss=120)
# (where its parts stand: along x its three bowls, its case, all in metres; the tanks and what is in them are the drinks', tools/trade/drinks/make.py `juice-*`)
BOWLS, CASE = (-0.199, 0.003, 0.205), dict(x=0.004, w=0.644, foot=0.017, top=0.358, front=-0.102, seam=-0.060, back=0.284)


def slab(m, x, z, w, d, y0, y1, r, b, n=1, cap=True, **k):
    """a block with its upright corners rounded (`r`, in `n` steps) and its top edge taken off (`b`)"""
    def ring(w, d, y):
        q = [(x + sx * (w / 2 - r) + r * math.cos(t), y, z + sz * (d / 2 - r) + r * math.sin(t)) for sx, sz, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270))
             for t in (math.radians(a + 90 * e / n) for e in range(n + 1))]
        return q + q[:1]
    R = [ring(w, d, y0), ring(w, d, y1 - b), ring(w - 2 * b, d - 2 * b, y1)]
    loft(m, R, np.zeros((3, len(R[0]), 2)), **k)
    if cap:
        t = np.array(R[2][:-1][::-1])
        m.add(t, np.tile((0, 1, 0), (len(t), 1)), None, [e for i in range(1, len(t) - 1) for e in (0, i, i + 1)], **k)
    return m


def fore(m, x, y, z, w, h, out, r, b, n=1, **k):
    """the same standing out of a wall, `out` toward the front"""
    return lay(m, slab(Mesh(), 0, 0, w, h, 0, out, r, b, n, **k), (x, y, z), rot(x=-90))


def dispenser(mid):
    """a juice machine of three bowls, by hand to the measures of the one it was remeshed from: a steel front folded round its corners, dark sides with
    louvres, taps with a lever each, trays with a grating"""
    m, st, c = Mesh(), uv('jd-steel'), CASE
    x0, x1 = c['x'] - c['w'] / 2, c['x'] + c['w'] / 2
    f, e = c['front'], 0.008
    # its front, the brushing laid 9 cm a turn, there and back
    P = [(x0, c['seam']), (x0, f + e), (x0 + e, f), (x1 - e, f), (x1, f + e), (x1, c['seam'])] if not mid else [(x0, c['seam']), (x0, f), (x1, f), (x1, c['seam'])]
    P = np.array(P[::-1])
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    turn = 0.094
    ys = [0.021, 0.045, *(0.021 + turn * k for k in (1, 2, 3)), 0.336, c['top']] if not mid else [*(0.021 + turn * k for k in range(4)), c['top']]
    v = [1 - abs(1 - (y - 0.021) / turn % 2) for y in ys]
    dark = np.interp(ys, [0.021, 0.045, 0.300, 0.336, 0.352, 0.358], [130, 235, 255, 225, 130, 90])
    R = [[(x, y, z) for x, z in P] for y in ys]
    T = [[(st[0] + (st[2] - st[0]) * u / run[-1], st[1] + (st[3] - st[1]) * q) for u in run] for q in v]
    if mid:
        for j in range(len(ys) - 1):
            for i in range(len(P) - 1):
                (xa, za), (xb, zb) = P[i], P[i + 1]
                q = [(xa, ys[j], za), (xb, ys[j], zb), (xb, ys[j + 1], zb), (xa, ys[j + 1], za)]
                nn = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
                m.add(q, np.tile(nn / np.linalg.norm(nn), (4, 1)), [T[j][i], T[j][i + 1], T[j + 1][i + 1], T[j + 1][i]], [0, 1, 2, 0, 2, 3], **tx('jd-steel'), occ=np.array([dark[j], dark[j], dark[j + 1], dark[j + 1]]))
    else:
        loft(m, R, T, closed=False, occ=np.repeat(dark, len(P)), **tx('jd-steel'))
    # the rest of its case, a finger's breadth in from the front's fold
    if mid:
        m.box((c['x'], (c['foot'] + c['top']) / 2, (c['seam'] + c['back']) / 2), (c['w'] - 0.003, c['top'] - c['foot'], c['back'] - c['seam']), skip='yz', **DARK)
        m.quad([(x1, c['top'], c['seam']), (x0, c['top'], c['seam']), (x0, c['top'], f), (x1, c['top'], f)][::-1], occ=120, **DARK)
    else:
        slab(m, c['x'], (c['seam'] - 0.004 + c['back']) / 2, c['w'] - 0.003, c['back'] - c['seam'] + 0.004, c['foot'], c['top'], 0.006, 0.005, **DARK)
        m.quad([(x0 + e, c['top'] - 0.001, f + 0.001), (x1 - e, c['top'] - 0.001, f + 0.001), (x1, c['top'] - 0.001, c['seam']), (x0, c['top'] - 0.001, c['seam'])][::-1], occ=110, **DARK)
        for x in (x0 + 0.05, x1 - 0.05):
            for z in (f + 0.05, c['back'] - 0.03):
                m.box((x, 0.0095, z), (0.036, 0.019, 0.036), skip='yY', occ=110, **BLACK)
        for sx, x in ((-1, x0 + 0.0010), (1, x1 - 0.0010)):
            side = lambda za, zb, ya, yb, o: [(x + sx * o, ya, zb if sx > 0 else za), (x + sx * o, ya, za if sx > 0 else zb), (x + sx * o, yb, za if sx > 0 else zb), (x + sx * o, yb, zb if sx > 0 else za)]
            m.quad(side(0.030, 0.198, 0.165, 0.301, 0.0008), uv=uv('jd-vent'), **tx('jd-vent'))
        m.quad([(x0 - 0.0002, 0.060, -0.030), (x0 - 0.0002, 0.060, 0.034), (x0 - 0.0002, 0.0994, 0.034), (x0 - 0.0002, 0.0994, -0.030)], uv=uv('jd-plate'), **tx('jd-plate'))
        z = c['back'] + 0.0012
        for x in (-0.19, 0.0, 0.19):
            m.quad([(x - 0.085, 0.165, z), (x + 0.085, 0.165, z), (x + 0.085, 0.301, z), (x - 0.085, 0.301, z)], uv=uv('jd-vent'), **tx('jd-vent'))
        # its switches, on the seller's right hand
        m.box((x0 - 0.0015, 0.279, -0.018), (0.006, 0.038, 0.048), skip='X', uv={'x': uv('jd-switch'), **{q: sub(uv('jd-switch'), 0.01, 0.01, 0.05, 0.05) for q in 'yYzZ'}}, **tx('jd-switch'))
    # what is on the front: the sticker, four screws, the plate behind the taps
    z = f - 0.0008
    m.quad([(c['x'] + 0.126, 0.074, z), (c['x'] - 0.126, 0.074, z), (c['x'] - 0.126, 0.146, z), (c['x'] + 0.126, 0.146, z)], uv=uv('jd-sticker'), **tx('jd-sticker'))
    if not mid:
        for x in (x0 + 0.018, x1 - 0.018):
            for y in (0.040, 0.322):
                fore(m, x, y, f, 0.0095, 0.0095, 0.0018, 0.0034, 0.0009, kind=PLAIN, colour='#a9acb0', gloss=190)
        fore(m, 0.0035, 0.2375, f, 0.485, 0.083, 0.013, 0.010, 0.0025, **BLACK)
    else:
        m.quad([(0.246, 0.196, -0.115), (-0.239, 0.196, -0.115), (-0.239, 0.279, -0.115), (0.246, 0.279, -0.115)], **BLACK)
    for x, tip in zip(BOWLS, ('#a3180f', '#e3b13a', '#e6e2d6')):
        # its tray, a steel grating over it
        if mid:
            m.box((x, 0.0125, -0.1865), (0.182, 0.025, 0.203), skip='yYZ', **BLACK)
            m.quad([(x - 0.091, 0.025, -0.085), (x + 0.091, 0.025, -0.085), (x + 0.091, 0.025, -0.288), (x - 0.091, 0.025, -0.288)], uv=uv('jd-grille'), **tx('jd-grille'))
            m.box((x, 0.250, -0.158), (0.034, 0.080, 0.090), skip='YZ', **BLACK)
            m.box((x, 0.313, -0.130), (0.024, 0.090, 0.024), skip='yYZ', **BLACK)
            m.box((x, 0.652, -0.0415), (0.192, 0.070, 0.270), skip='y', **BLACK)
            continue
        slab(m, x, -0.1865, 0.182, 0.203, 0, 0.023, 0.012, 0.003, **BLACK)
        m.quad([(x - 0.080, 0.0244, -0.0995), (x + 0.080, 0.0244, -0.0995), (x + 0.080, 0.0244, -0.2735), (x - 0.080, 0.0244, -0.2735)], uv=uv('jd-grille'), **tx('jd-grille'))
        # the collar its bowl sits in, and the lid over it
        k = len(m.a)
        slab(m, x + 0.0025, -0.0415, 0.191, 0.271, c['top'], 0.373, 0.018, 0.003, **BLACK)
        m.quad([(x - 0.090, c['top'], f), (x + 0.095, c['top'], f), (x + 0.095, c['top'], -0.170), (x - 0.090, c['top'], -0.170)][::-1], occ=90, **BLACK)
        slab(m, x + 0.0025, -0.0415, 0.193, 0.273, 0.618, 0.668, 0.022, 0.007, 2, **BLACK)
        slab(m, x + 0.0025, -0.0420, 0.158, 0.238, 0.668, 0.687, 0.016, 0.005, **BLACK)
        slab(m, x + 0.0025, -0.0625, 0.068, 0.120, 0.686, 0.6905, 0.010, 0.0015, occ=225, **BLACK)
        # the tap: down from the bowl, forward, a nozzle, a lever with a coloured end
        m.tube((x, 0.262, -0.133), (x, c['top'], -0.133), 0.0125, 10, **BLACK)
        fore(m, x, 0.243, -0.113, 0.036, 0.042, 0.092, 0.009, 0.006, **BLACK)
        m.lathe([(0.0, 0.1835), (0.0088, 0.1835), (0.0112, 0.200), (0.0112, 0.226)], 8, mid=(x, 0, -0.187), **BLACK)
        beam(m, [(x, 0.259, -0.186), (x, 0.284, -0.200), (x, 0.306, -0.218)], (1, 0, 0), (0.013, 0.015, 0.019), (0.010, 0.009, 0.009), (0, 0, 0, 0), **BLACK)
        lay(m, slab(Mesh(), 0, 0, 0.024, 0.014, 0, 0.030, 0.003, 0.003, kind=PLAIN, colour=tip, gloss=170), (x, 0.302, -0.2145), rot(x=-39))
    return m


piece('dispenser', dispenser(False), dispenser(True), 'own shape, to the measures of ' + REN)


def cups(mid):
    """two sleeves of paper cups upside down, and one cup by itself"""
    m = Mesh()
    c = uv('cups')
    s = 10 if not mid else 6
    for x, z, n in (((-0.043, 0.0, 1.0), (0.045, 0.006, 0.72))):
        h = 0.30 * n
        m.lathe([(0.0395, 0.0), (0.037, h)] if mid else [(0.0395, 0.0), (0.0385, h - 0.06), (0.036, h)], s, mid=(x, 0, z), uv=sub(c, 0, 1 - n, 1, 1), **tx('cups'), gloss=90)
        m.lathe([(0.036 if not mid else 0.037, h), (0.0, h - (0.002 if not mid else 0))], s, mid=(x, 0, z), kind=PLAIN, colour='#e6e3db', gloss=60, occ=225)
    if not mid:
        m.lathe([(0.026, 0.0), (0.037, 0.088)], s, mid=(0.015, 0, -0.085), kind=PLAIN, colour='#eeece5', gloss=60)
        m.lathe([(0.0, 0.006), (0.026, 0.006), (0.0355, 0.088)], s, mid=(0.015, 0, -0.085), inside=True, kind=PLAIN, colour='#d9d5cb', gloss=60, occ=190)
        m.lathe([(0.0355, 0.088), (0.037, 0.088)][::-1], s, mid=(0.015, 0, -0.085), kind=PLAIN, colour='#f4f2ec', gloss=70, inside=False)
    return m


piece('cup-stack', cups(False), cups(True), 'own shape and picture')


# ================================================================================================ ice-chest drinks
def chest(mid):
    """the hard picnic chest: body in the stand's colour, a white lid, its swing handle"""
    W, D, r = 0.60, 0.40, 0.045
    n = 2 if not mid else 1
    m = Mesh()
    if mid:
        rings(m, [(0.0, -0.012), (0.315, 0.0)], W - .03, D - .03, r, 'chest', 1, paint=1, gloss=110)
        rings(m, [(0.315, 0.004), (0.385, 0.0)], W - .03, D - .03, r, None, 1, kind=PLAIN, colour='#d6d3ca', gloss=110)
        return top(m, 0.385, W - .03, D - .03, r, 'lid', 1, gloss=110)
    w, d = W - 0.03, D - 0.03
    top(m, 0.0, w - .03, d - .03, r - .01, None, n, down=True, kind=PLAIN, colour='#5b5750')
    rings(m, [(0.0, -0.015), (0.018, -0.008), (0.300, 0.0), (0.314, 0.004)], w, d, r, 'chest', n, paint=1, gloss=110)
    rings(m, [(0.314, 0.004), (0.3165, -0.008), (0.321, -0.008), (0.3225, 0.008)], w, d, r, None, n, kind=PLAIN, colour='#6d6a64', gloss=60, occ=120)
    rings(m, [(0.3225, 0.008), (0.372, 0.005), (0.386, -0.006)], w, d, r, None, n, kind=PLAIN, colour='#dcd9d0', gloss=115)
    top(m, 0.386, w - .012, d - .012, r - .006, 'lid', n, gloss=110)
    # the handle folded down behind: two arms and a bar
    for sx in (-1, 1):
        x = sx * (w / 2 + 0.012)
        m.box((x, 0.268, 0.0), (0.014, 0.034, 0.034), kind=PLAIN, colour='#e2dfd6', gloss=100)
        beam(m, [(x + sx * .006, 0.268, 0.0), (x + sx * .006, 0.225, 0.208)], (0, 1, 0), 0.022, 0.010, (0, 0, 0, 0), kind=PLAIN, colour='#e2dfd6', gloss=100)
    beam(m, [(-w / 2 - .022, 0.225, 0.208), (w / 2 + .022, 0.225, 0.208)], (0, 1, 0), 0.024, 0.016, (0, 0, 0, 0), caps='01', kind=PLAIN, colour='#e2dfd6', gloss=100)
    # the drain's plug
    m.lathe([(0.014, 0.0), (0.014, 0.012), (0.0, 0.013)], 7, mid=(0, 0, 0), kind=PLAIN, colour='#e2dfd6', gloss=90)
    p, a = m.p[-1], m.n[-1]
    R = rot(z=90)
    m.p[-1] = (p @ R.T + [-w / 2 + 0.008, 0.045, -0.09]).astype(np.float32)
    m.n[-1] = (a @ R.T).astype(np.float32)
    return m


piece('ice-chest', chest(False), chest(True), 'own shape; plastic from ambientCG Plastic010 (CC0)')

DRINK = {'sobolo': '#7c1024', 'pine': '#dcae2c', 'ginger': '#b98f4b', 'orange': '#d9670f', 'tiger': '#dccba6', 'water': '#cfe0e2'}


def bottle(liquid, cap, full, mid):
    """a half-litre bottle refilled at home: plain clear plastic, the drink to its shoulder, no label"""
    s = 7 if not mid else 4
    m = Mesh()
    y1 = 0.135 * full + 0.02
    if mid:
        m.lathe([(0.033, 0.0), (0.034, 0.15), (0.013, 0.19)], s, kind=PLAIN, colour=DRINK[liquid], gloss=220)
        return m.lathe([(0.0155, 0.188), (0.0, 0.212)], 3, kind=PLAIN, colour=cap, gloss=90)
    wet = [(0.024, 0.0), (0.0315, 0.010), (0.0325, 0.050), (0.0300, 0.066), (0.0325, 0.082), (0.0325, 0.135)]
    up = wet + [(0.0215, 0.168), (0.0125, 0.186), (0.0125, 0.196)]
    lv = [q for q in up if q[1] < y1 - 0.004]
    rs = np.interp(y1, [q[1] for q in up], [q[0] for q in up])
    m.lathe(lv + [(rs, y1)], s, kind=PLAIN, colour=DRINK[liquid], gloss=230)
    m.lathe([(rs, y1), (0, y1)], s, kind=PLAIN, colour='#%02x%02x%02x' % tuple(int(min(255, int(DRINK[liquid][e:e + 2], 16) * 0.8 + 50)) for e in (1, 3, 5)), gloss=150)
    m.lathe([(rs, y1)] + [q for q in up if q[1] > y1 + 0.004], s, kind=CLEAR, colour='#e9f1f1', gloss=240)
    m.lathe([(0.0150, 0.192), (0.0150, 0.210), (0.0, 0.2105)], s, kind=PLAIN, colour=cap, gloss=100)
    return m


def row(kinds, mid, seed):
    g = np.random.default_rng(seed)
    m = Mesh()
    caps = ('#2f62a8', '#e8e6e0', '#c23a2c', '#2f7a46')
    for k, n in enumerate(kinds):
        lay(m, bottle(n, caps[int(g.integers(4))], g.uniform(0.93, 1.18), mid), ((k - (len(kinds) - 1) / 2) * 0.073 + g.uniform(-.003, .003), 0, g.uniform(-.008, .008)), rot(y=g.uniform(0, 45)))
    return m


HOME = 'own shape'
for nm, ks, sd in (('bottle-row', ('sobolo', 'sobolo', 'pine', 'pine', 'ginger', 'water'), 60), ('bottle-row-sobolo', ('sobolo',) * 5 + ('ginger',), 61), ('bottle-row-water', ('water', 'water', 'water', 'orange', 'orange', 'tiger'), 62)):
    piece(nm, row(ks, False, sd), row(ks, True, sd), HOME)


def board(mid):
    """a painted ply board leaning back on its own foot"""
    W, H, t, a = 0.64, 0.24, 0.009, math.radians(14)
    up, fw = np.array([0, math.cos(a), math.sin(a)]), np.array([0, math.sin(a), -math.cos(a)])
    c = [np.array([W / 2, 0.0, -0.03]), np.array([-W / 2, 0.0, -0.03])]
    c += [c[1] + up * H, c[0] + up * H]
    m = Mesh().quad(c, uv=uv('board'), **tx('board'), gloss=50)
    b = [q - fw * t for q in c]
    if mid:
        return m.quad([b[1], b[0], b[3], b[2]], uv=uv('pine'), **tx('pine'))
    m.quad([b[1], b[0], b[3], b[2]], uv=uv('pine'), **tx('pine'))
    for p, q in ((2, 3), (0, 3), (1, 2)):
        e = [c[p], c[q], b[q], b[p]]
        f = np.cross(e[1] - e[0], e[2] - e[0])
        if f @ (e[0] - (c[0] + c[2]) / 2) < 0:
            e = [e[1], e[0], e[3], e[2]]
        m.quad(e, uv=sub(uv('pine'), 0, .4, 1, .44), **tx('pine'))
    for x in (-0.2, 0.2):                                     # two struts behind it
        beam(m, [(x, 0.001, 0.085), (x, 0.17, 0.025)], (1, 0, 0), 0.025, 0.012, sub(uv('pine'), 0, 0.1, 0.5, 0.25), **tx('pine'))
    return m


piece('drinks-board', board(False), board(True), 'own lettering; ply from ambientCG PaintedWood007A, Planks023A (CC0)')


# ================================================================================================ the glass-sided box
BOX = dict(w=0.52, d=0.40, floor=0.085, glass=0.44, top=0.475)


def glassbox(mid):
    """the bofrot seller's showcase, from his picture: pine posts and rails, glass on four sides, a battened lid. Each part a board of the scan at its own
    size (Poly Haven raw_plank_wall, a metre 1,024 px), another part of it for each"""
    W, D, F, G1, T = BOX['w'], BOX['d'], BOX['floor'], BOX['glass'], BOX['top']
    p, P = uv('pine3'), [uv(f'pine{k}') for k in range(3)]
    t = tx('pine0')
    m = Mesh()
    g = np.random.default_rng(9)
    po = 0.030
    # (`long` metres of a board, `wide` of it, at its own size: 0.59 m by 0.092)
    def cut(j, long, wide, rnd=np.random.default_rng(17)):
        a, b = min(1, long / 0.59), min(1, wide / 0.092)
        u, v = rnd.uniform(0, 1 - a), rnd.uniform(0, 1 - b)
        r = sub(P[j % 3], u, v, u + a, v + b)
        return (r[2], r[1], r[0], r[3]) if rnd.random() < 0.5 else r
    cr = [(sx * (W / 2 - po / 2), sz * (D / 2 - po / 2)) for sx in (-1, 1) for sz in (-1, 1)]
    for j, (x, z) in enumerate(cr):
        # (each its own strip, or one knot stands at one height all round)
        r = [sub(p, 0, 0, 1, 1), sub(P[1], 0.10, 0.62, 0.90, 0.95), sub(P[0], 0.95, 0.04, 0.15, 0.36), sub(p, 1, 1, 0, 0)][j]
        beam(m, [(x, 0, z), (x, T, z)], (1, 0, 0), po, po, r, caps='' if mid else '0', **t)
    def rail(a, b, hgt, j):
        L = math.dist(a, b)
        beam(m, [a, b], (0, 1, 0), hgt, 0.022, cut(j, L, hgt), **t)
    for j, s in enumerate((-1, 1)):
        x, z = s * (W / 2 - po / 2), s * (D / 2 - po / 2)
        rail((-W / 2 + po, F - 0.012, z), (W / 2 - po, F - 0.012, z), 0.060, 1 + j)
        rail((x, F - 0.012, -D / 2 + po), (x, F - 0.012, D / 2 - po), 0.060, 2 + j)
        if not mid:
            rail((-W / 2 + po, G1 + 0.018, z), (W / 2 - po, G1 + 0.018, z), 0.036, j)
            rail((x, G1 + 0.018, -D / 2 + po), (x, G1 + 0.018, D / 2 - po), 0.036, 1 + j)
    # its floor of four boards, the light on it from the front
    n = 4 if not mid else 1
    for k in range(n):
        z0, z1 = (-D / 2 + .02 + (D - .04) * q / n for q in (k, k + 1))
        r = P[(k + 1) % 3]
        r = r if k % 2 else (r[2], r[3], r[0], r[1])
        m.quad([(W / 2 - .02, F, z0), (-W / 2 + .02, F, z0), (-W / 2 + .02, F, z1), (W / 2 - .02, F, z1)], uv=r, **t, occ=np.array([215, 215, 170, 170]) if mid else 215 - 15 * k)
    if not mid:
        m.quad([(q[0], F - 0.006, q[2]) for q in ((-W / 2 + .02, F, -D / 2 + .02), (W / 2 - .02, F, -D / 2 + .02), (W / 2 - .02, F, D / 2 - .02), (-W / 2 + .02, F, D / 2 - .02))], uv=P[1], **t, occ=120)
        a, b, y0, y1 = W / 2 - po / 2, D / 2 - po / 2, F + 0.016, G1
        e = po / 2
        for q in ([(a - e, y0, -b), (-a + e, y0, -b), (-a + e, y1, -b), (a - e, y1, -b)], [(-a + e, y0, b), (a - e, y0, b), (a - e, y1, b), (-a + e, y1, b)],
                  [(-a, y0, -b + e), (-a, y0, b - e), (-a, y1, b - e), (-a, y1, -b + e)], [(a, y0, b - e), (a, y0, -b + e), (a, y1, -b + e), (a, y1, b - e)]):
            m.quad(q, kind=CLEAR, colour='#eaf2ee', gloss=242)
    # the lid: four boards side by side over the sides, two battens across them
    lw, ld, lt = W + 0.07, D + 0.07, 0.016
    n = 4 if not mid else 1
    for k in range(n):
        wd = ld / n
        z = (k - (n - 1) / 2) * wd
        y = T + lt / 2 + (g.uniform(0, 0.0025) if not mid else 0)
        r = P[k % 3] if k < 3 else (P[1][2], P[1][3], P[1][0], P[1][1])
        ends = {q: cut(k, 0.12, lt) for q in 'xX'}
        m.box((0, y, z), (lw + (g.uniform(-.006, .006) if not mid else 0), lt, wd - (0.003 if not mid else 0)), skip='' if not mid else 'y', uv={'Y': r, 'y': r, 'z': cut(k, 0.59, lt), 'Z': cut(k + 1, 0.59, lt), **ends}, **t)
    if not mid:
        for j, x in enumerate((-0.19, 0.19)):
            beam(m, [(x, T + lt + 0.010, -ld / 2 + 0.015), (x, T + lt + 0.010, ld / 2 - 0.015)], (1, 0, 0), 0.038, 0.016, cut(j, 0.44, 0.038), caps='01', **t)
        beam(m, [(-0.075, T + lt + 0.016, 0), (0.075, T + lt + 0.016, 0)], (0, 0, 1), 0.024, 0.028, cut(2, 0.15, 0.024), caps='01', **t)
    return m


piece('glass-box', glassbox(False), glassbox(True), 'own shape, from Kobina\'s picture of a bofrot seller; wood from Poly Haven raw_plank_wall (CC0)')


# ------------------------------------------------------------------------------------------------ fried fish
def bent(m, k):
    """a fish curled a little to one side, `k` radians a metre"""
    p, n, t, a, i = m.arrays()
    w = k * p[:, 0]
    c, s = np.cos(w), np.sin(w)
    q = p.copy()
    q[:, 0], q[:, 2] = np.sin(w) / k - p[:, 2] * s, (1 - c) / k + p[:, 2] * c
    o = Mesh()
    o.p, o.n, o.t, o.a, o.i, o.nv = [q.astype(np.float32)], [np.stack([n[:, 0] * c - n[:, 2] * s, n[:, 1], n[:, 0] * s + n[:, 2] * c], 1).astype(np.float32)], [t], [a], [i], len(p)
    return o


def buried(m, rays=40, reach=0.12, seed=3):
    """how much of the open air each vertex of a heap sees, as its occlusion"""
    p, n, _, _, i = m.arrays()
    g = np.random.default_rng(seed)
    d = g.normal(size=(rays, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    A, B, C = (p[i.reshape(-1, 3)[:, k]].astype(np.float64) for k in range(3))
    e1, e2 = B - A, C - A
    see = np.zeros(len(p))
    all_ = np.zeros(len(p))
    for r in d:
        w = np.maximum(n @ r, 0) * (0.6 + 0.4 * r[1])
        q = np.nonzero(w > 0.05)[0]
        h = np.cross(r, e2)
        det = np.einsum('ij,ij->i', e1, h)
        ok = np.abs(det) > 1e-14
        s = p[q, None] + n[q, None] * 0.0015 - A[None, ok]
        u = np.einsum('vtj,tj->vt', s, h[ok]) / det[ok]
        c = np.cross(s, e1[None, ok])
        v = c @ r / det[ok]
        z = np.einsum('vtj,tj->vt', c, e2[ok]) / det[ok]
        hit = ((u >= 0) & (v >= 0) & (u + v <= 1) & (z > 1e-4) & (z < reach)).any(1)
        all_[q] += w[q]
        see[q] += w[q] * ~hit
    f = 0.28 + 0.72 * see / np.maximum(all_, 1e-6)
    at = 0
    for a in m.a:
        a[:, 2] = np.clip(a[:, 2] * f[at:at + len(a)], 0, 255).astype(np.uint8)
        at += len(a)
    return m


TRAY = [(0.172, 0.003), (0.204, 0.029), (0.2125, 0.031), (0.2125, 0.028)]


def settled(some):
    """how the fish come to lie on the tray, laid one after the other: each let down till its head end and its tail end rest on what is under
    it (its tail fin, thin and soft, only on the tray): [(which, where, turned, curl, size, tone)...]. `some`: which of the nine; each is the same
    fish in both forms"""
    g = np.random.default_rng(23)
    fish = baked('fish_near.bin', 'fish-near')
    cell, half = 0.002, 0.22
    k = int(2 * half / cell)
    x, z = np.meshgrid((np.arange(k) + 0.5) * cell - half, (np.arange(k) + 0.5) * cell - half)
    r = np.hypot(x, z)
    tray = np.where(r < 0.2125, np.interp(r, [q[0] for q in TRAY[:3]], [q[1] for q in TRAY[:3]]), -1.0)
    H, out = tray.copy(), []
    # (across the row, along it, which way the tail looks, how far it leans on the next)
    for nth, (across, along, a, lean) in enumerate(((-0.120, .012, 5, 24), (-0.064, -.014, 186, 26), (-0.008, .016, -4, 22), (0.050, -.008, 176, 27), (0.108, .010, 7, 20),
                                   (-0.074, .004, 60, 16), (0.000, -.012, 246, 24), (0.070, .008, 70, 14), (0.004, -.010, 148, 12))):
        curl, size, tone = g.uniform(0.5, 1.6) * g.choice([-1, 1]), g.uniform(0.94, 1.05), g.uniform(0.74, 1.0)
        if nth not in some:
            continue
        p, _, _, _, i = bent(fish, curl).arrays()
        q = p[i.reshape(-1, 3)] * size
        ar = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)
        at_ = np.random.default_rng(nth)
        e = at_.choice(len(q), 9000, p=ar / ar.sum())
        u = np.sort(at_.random((9000, 2)), 1)
        q = q[e, 0] * u[:, :1] + q[e, 1] * (u[:, 1:] - u[:, :1]) + q[e, 2] * (1 - u[:, 1:])
        lies = np.radians(a if abs(a) < 90 else a - 180)          # (the row's own way, whichever end the tail is)
        at = np.array([along * np.cos(lies) + across * np.sin(lies), 0, -along * np.sin(lies) + across * np.cos(lies)])
        pitch = 0.0
        for _ in range(8):
            R = rot(lean, a) @ rot(0, 0, np.degrees(pitch))
            w = q @ R.T + at
            c = tuple(np.clip(((w[:, d] + half) / cell).astype(int), 0, k - 1) for d in (2, 0))
            need = np.where(q[:, 0] > -0.105, H[c], tray[c]) - w[:, 1]
            head, tail = q[:, 0] > 0.02, q[:, 0] < -0.02
            h, f = np.argmax(np.where(head, need, -9)), np.argmax(np.where(tail, need, -9))
            pitch = np.clip(pitch + 0.7 * (need[f] - need[h]) / (q[f, 0] - q[h, 0]), -0.45, 0.45)
        at[1] = need.max() - 0.003                                 # (soft: pressed a little into each other)
        w[:, 1] += at[1]
        o = np.argsort(w[:, 1])
        H[c[0][o], c[1][o]] = np.maximum(H[c[0][o], c[1][o]], w[o, 1])
        H = np.maximum(H, ndi.maximum_filter(np.where(H > tray + 1e-6, H, -1), 3) - 0.001)
        out.append((nth, at, R, curl, size, tone))
    return out


def fishtray(mid):
    """fried mackerel on a round steel tray, heads off as they are sold: a row lying against each other, more across them. Each a remesh of the same scan,
    turned, curled, a little smaller or browner than the next"""
    lv = 'mid' if mid else 'near'
    fish = baked(f'fish_{lv}.bin', f'fish-{lv}')
    m = Mesh()
    for nth, at, R, curl, size, tone in settled((0, 2, 4, 5, 7, 8) if mid else range(9)):
        f = bent(fish, curl)
        f.a[0] = f.a[0].copy()
        f.a[0][:, 4:7] = np.round(255 * np.array([tone, tone ** 1.15, tone ** 1.35]))
        o = lay(Mesh(), f, at, R, size)
        down = -0.6 if nth < 5 else -0.85 if mid else -2          # (what looks down of the row on the tray, and in the middle form of the rest)
        m.join(drop(o, lambda c, n: n[:, 1] > down))
    s, st = (11 if mid else 28), dict(gloss=150, occ=235)
    disc(m, [TRAY[0], (0.0, TRAY[0][1])], s, uv('jd-steel'), (0.8, 0), **tx('jd-steel', **{**st, 'occ': 190}))
    disc(m, [TRAY[0], (0.2085, 0.030)] if mid else TRAY, s, uv('jd-steel'), (0.8, 1) if mid else (0.8, 0.95, 1, 0.98), **tx('jd-steel', **st))
    if not mid:
        disc(m, [TRAY[0], (0.2035, 0.0302)], s, uv('jd-steel'), (0.8, 0.95), inside=True, **tx('jd-steel', **st))
    return buried(m)


piece('fried-fish-tray', fishtray(False), fishtray(True), HIS + 'smoked-fish (no licence given), his remesher; own tray')

(OUT / 'pieces.json').write_text(json.dumps(PIECES, indent=1, ensure_ascii=False) + '\n')
print(len(PIECES), 'pieces')
