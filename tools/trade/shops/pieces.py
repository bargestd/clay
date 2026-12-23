"""What shops put out on the street (19 Dec 2026), as TRP1 pieces (docs/worklog/markets-session.md): stocked shelf panels, sachet
strips, hung clothes, shoes on a board and on a sheet, dummies, a bale and a heap of second-hand clothes. The pictures are
atlas.py's and goods.py's shots (pictures.py layers); the shapes of clothes and shoes are cut from the same models (atlas.py
low), so an outline is geometry and never a cut-out in a texture.

  uv run --no-project --with numpy --with pillow python tools/trade/shops/pieces.py
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, CLOTH, PLAIN, TEX, Mesh, trp1  # noqa: E402
from stock import BOTTLES  # noqa: E402

D = CACHE / 'shops'
LOW = np.load(D / 'src/low.npz')
AT = json.loads((D / 'src/atlas.json').read_text())
PIECES = []


def g(p):
    """the models' frame (x right and z up as seen from the front, y away) to the game's (front -Z: x turns over)"""
    p = np.asarray(p, np.float64).reshape(-1, 3)
    return np.stack([-p[:, 0], p[:, 2], p[:, 1]], 1)


def smooth(p, f):
    n = np.zeros_like(p)
    k = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for c in range(3):
        np.add.at(n, f[:, c], k)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def surf(m, p, f, px=None, layer=2, kind=TEX, sides=1, flat=False, **k):
    """a surface given in the models' frame, its picture in px of a 1024 layer; `sides` 2: seen from behind too"""
    p, f = g(p), np.asarray(f, np.int64).reshape(-1, 3)
    area = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1)
    f = f[area > 1e-9]
    uv = None if px is None else np.asarray(px, np.float64) / 1024
    if flat:
        q = f.reshape(-1)
        p, uv, f = p[q], None if uv is None else uv[q], np.arange(len(q)).reshape(-1, 3)
    n = smooth(p, f)
    used = np.unique(f)
    inv = np.zeros(len(p), np.int64)
    inv[used] = np.arange(len(used))
    p, n, f, uv = p[used], n[used], inv[f], None if uv is None else uv[used]
    m.add(p, n, uv, f, layer=layer, kind=kind if px is not None else PLAIN, **k)
    if sides == 2:
        m.add(p, -n, uv, f[:, ::-1], layer=layer, kind=kind if px is not None else PLAIN, **k)
    return m


def out(name, near, mid, source, shadow=True, cards=None):
    """`cards`: what stands for the piece's real bottles from far off (its set in tools/trade/drinks/make.py has its name)"""
    n = trp1(D / f'{name}_near.bin', near)
    k = trp1(D / f'{name}_mid.bin', mid)
    size = np.ptp(near.arrays()[0], axis=0)
    PIECES.append(dict(name=name, near=f'{name}_near.bin', mid=f'{name}_mid.bin', size=[round(float(x), 3) for x in size], shadow=shadow, source=source))
    if cards is not None:
        trp1(D / f'{name}_drinks.bin', cards)
        PIECES[-1].update(drinks=f'{name}_drinks.bin', set=name, roof=2)      # (2: and a pale wall close behind)
    print(f'{name:20} {n:5} {k:4}   {" x ".join(f"{x:.2f}" for x in size)}')


# ---------------------------------------------------------------- shelves

BOARD = .022


def depths(shot, rows, r0, n):
    """how far in each cell's goods stand, from the shot itself (m)"""
    z = np.load(D / f'src/shots/{shot}.npz')['pos'].astype(np.float32)
    h, w = z.shape[:2]
    o = np.zeros((n, 4))
    for r in range(n):
        for c in range(4):
            q = z[int(h * (r0 + r + .3) / rows):int(h * (r0 + r + .9) / rows), int(w * c / 4):int(w * (c + 1) / 4)]
            d = q[..., 0][q[..., 1] > .5]
            o[r, c] = np.percentile(d, 25) if len(d) else .2
    return np.clip(o, .012, .16)


def shelf(shot, layer, box, rows, r0, n, total, board, side, lean=0.0, height=2.4, w=1.2, back=.30, shift=(0, 1, 2, 3), feet=0.0, mid=False, gaps=(), wall=None):
    """`total` rows of goods made of the `n` a picture has, each time with its cells moved along; `gaps`: the (row, cell)s left open
    for real bottles, with a `wall` behind them"""
    m = Mesh()
    x0, y0, x1, y1 = box
    hr, k = height / total, (y1 - y0) / n
    # (shoes stand on ledges, all as far in: their cells' cards would show)
    dep = np.full((n, 4), .03) if shot == 'shoes' else np.minimum(depths(shot, rows, r0, n), back - .03)
    H = total * hr
    BACK = back - .014
    if mid and gaps:
        opened(m, layer, box, total, hr, k, w, BACK, gaps, board, wall)
    elif mid:
        # (the whole picture on one face for as many rows as it has, and again)
        r = 0
        while r < total:
            c = min(n, total - r)
            z1, z0 = H - r * hr, H - (r + c) * hr
            p = [(-w / 2, .03, z0), (w / 2, .03, z0), (w / 2, .03, z1), (-w / 2, .03, z1)]
            surf(m, p, [0, 1, 2, 0, 2, 3], [(x0, y0 + c * k), (x1, y0 + c * k), (x1, y0), (x0, y0)], layer)
            r += c
    else:
        for r in range(total):
            q, s = r % n, shift[(r // n) % len(shift)]
            z1, z0 = H - r * hr, H - (r + 1) * hr
            v0, v1 = y0 + q * k, y0 + (q + 1) * k
            vb = v1 - k * BOARD / hr
            p, f, px = [], [], []
            for c in range(4):
                a = (c + s) % 4
                d = BACK if (r, c) in gaps else dep[q, a]
                i = len(p)
                xa, xb = -w / 2 + w * c / 4, -w / 2 + w * (c + 1) / 4
                ua, ub = x0 + (x1 - x0) * a / 4, x0 + (x1 - x0) * (a + 1) / 4
                p += [(xa, d, z0 + BOARD), (xb, d, z0 + BOARD), (xb, d, z1), (xa, d, z1)]
                px += [(ua, vb), (ub, vb), (ub, v0), (ua, v0)]
                if (r, c) in gaps:
                    surf(m, p[i:], [0, 1, 2, 0, 2, 3], colour=wall, occ=WALL_OCC, gloss=30)
                else:
                    f += [i, i + 1, i + 2, i, i + 2, i + 3]
                if c and abs(d - last) > .0005:
                    # (the step between two cells, however small, or the day shows through: the nearer one's flank, its edge drawn out)
                    e = 4 * c
                    if d < last:
                        j, u = (xa, d, last), (ua + 1, ua + 12)
                        p += [(xa, last, z0 + BOARD), (xa, d, z0 + BOARD), (xa, d, z1), (xa, last, z1)]
                        px += [(u[1], vb), (u[0], vb), (u[0], v0), (u[1], v0)]
                    else:
                        u = (lu - 1, lu - 12)
                        p += [(xa, last, z0 + BOARD), (xa, d, z0 + BOARD), (xa, d, z1), (xa, last, z1)]
                        px += [(u[0], vb), (u[1], vb), (u[1], v0), (u[0], v0)]
                    b = len(p) - 4
                    f += [b, b + 1, b + 2, b, b + 2, b + 3]
                last, lu = d, ub
            surf(m, p, f, px, layer, flat=True)
            # the board: its front from the picture, its top plain
            p = [(-w / 2, 0, z0), (w / 2, 0, z0), (w / 2, 0, z0 + BOARD), (-w / 2, 0, z0 + BOARD)]
            surf(m, p, [0, 1, 2, 0, 2, 3], [(x0, v1 - 1), (x1, v1 - 1), (x1, vb + 1), (x0, vb + 1)], layer)
            b = BACK if any(g_[0] == r for g_ in gaps) else .18
            surf(m, [(-w / 2, 0, z0 + BOARD), (w / 2, 0, z0 + BOARD), (w / 2, b, z0 + BOARD), (-w / 2, b, z0 + BOARD)], [0, 1, 2, 0, 2, 3], colour=board, occ=150, gloss=70)
            b = BACK if any(g_[0] == r + 1 for g_ in gaps) else .18
            surf(m, [(-w / 2, b, z0), (w / 2, b, z0), (w / 2, 0, z0), (-w / 2, 0, z0)], [0, 1, 2, 0, 2, 3], colour=board, occ=110, gloss=70)
    t = .024
    skip = 'y' if not feet else ''
    if mid:
        m.box((0, H / 2, back / 2 + .02), (w + 2 * t, H, back - .04), skip='zy', colour=side, gloss=50)
    else:
        for s in (-1, 1):
            m.box((s * (w + t) / 2, H / 2, back / 2 - .006), (t, H + .03, back + .012), skip=skip, colour=side, gloss=50)
        m.box((0, H + .012, back / 2), (w, .022, back), skip='xX', colour=board, gloss=60)
        m.box((0, H / 2, back - .006), (w, H, .012), skip='xXyYz', colour=side, occ=200, gloss=40)
    if lean or feet:
        c, s = math.cos(lean), math.sin(lean)
        for a in (m.p, m.n):
            for i, q in enumerate(a):
                y, z = q[:, 1], q[:, 2]
                a[i] = np.stack([q[:, 0], y * c - z * s + (feet if a is m.p else 0), z * c + y * s], 1).astype(np.float32)
    return m


WALL_OCC = np.array([165, 165, 95, 95])


def runs(row, gaps):
    """a row's cells as (from, to, open)"""
    o = []
    for c in range(4):
        g_ = (row, c) in gaps
        if o and o[-1][2] == g_:
            o[-1] = (o[-1][0], c + 1, g_)
        else:
            o.append((c, c + 1, g_))
    return o


def opened(m, layer, box, total, hr, k, w, BACK, gaps, board, wall):
    """the middle mesh of a shelf with open cells: the picture round them on as few faces as it takes, and a box behind each"""
    (x0, y0, x1, _), H, F, Q = box, total * hr, .03, [0, 1, 2, 0, 2, 3]
    X, U = lambda c: -w / 2 + w * c / 4, lambda c: x0 + (x1 - x0) * c / 4
    def card(ca, cb, z0, z1, v1, v0):
        surf(m, [(X(ca), F, z0), (X(cb), F, z0), (X(cb), F, z1), (X(ca), F, z1)], Q, [(U(ca), v1), (U(cb), v1), (U(cb), v0), (U(ca), v0)], layer)
    r = 0
    while r < total:
        n = 0
        while r + n < total and not any(g_[0] == r + n for g_ in gaps):
            n += 1
        if n:
            card(0, 4, H - (r + n) * hr, H - r * hr, y0 + (r + n) * k, y0 + r * k)
            r += n
            continue
        z1, z0, v0, v1 = H - r * hr, H - (r + 1) * hr, y0 + r * k, y0 + (r + 1) * k
        zb, vb = z0 + BOARD, v1 - k * BOARD / hr
        for a, b, gap in runs(r, gaps):
            if not gap:
                card(a, b, z0, z1, v1, v0)
                continue
            card(a, b, z0, zb, v1, vb)
            surf(m, [(X(a), BACK, zb), (X(b), BACK, zb), (X(b), BACK, z1), (X(a), BACK, z1)], Q, colour=wall, occ=WALL_OCC, gloss=30)
            # (its flanks: the goods beside it, their edge drawn out; at the shelf's own ends its side)
            for c, e in ((a, 1), (b, -1)):
                p = [(X(c), F, zb), (X(c), BACK, zb), (X(c), BACK, z1), (X(c), F, z1)]
                q = [0, 2, 1, 0, 3, 2] if e < 0 else Q
                if 0 < c < 4:
                    u = (U(c) - e * 1, U(c) - e * 12)
                    surf(m, p, q, [(u[0], vb), (u[1], vb), (u[1], v0), (u[0], v0)], layer)
                else:
                    surf(m, p, q, colour=board, occ=130, gloss=50)
            if r <= 2:
                surf(m, [(X(a), BACK, z1), (X(b), BACK, z1), (X(b), F, z1), (X(a), F, z1)], Q, colour=board, occ=100, gloss=50)
            if r >= 2:
                surf(m, [(X(a), F, zb), (X(b), F, zb), (X(b), BACK, zb), (X(a), BACK, zb)], Q, colour=board, occ=150, gloss=60)
        r += 1


def cards(layer, box, total, w, height, gaps):
    """the picture's own bottles, over the open cells"""
    m, (x0, y0, x1, y1) = Mesh(), box
    hr, k = height / total, (y1 - y0) / total
    for r in range(total):
        for a, b, gap in runs(r, gaps):
            if gap:
                z1, z0, v0, vb = height - r * hr, height - (r + 1) * hr + BOARD, y0 + r * k, y0 + (r + 1) * k - k * BOARD / hr
                xa, xb, ua, ub = -w / 2 + w * a / 4, -w / 2 + w * b / 4, x0 + (x1 - x0) * a / 4, x0 + (x1 - x0) * b / 4
                surf(m, [(xa, .03, z0), (xb, .03, z0), (xb, .03, z1), (xa, .03, z1)], [0, 1, 2, 0, 2, 3], [(ua, vb), (ub, vb), (ub, v0), (ua, v0)], layer)
    return m


def shelves():
    full = lambda k: (8 + 512 * k, 8, 504 + 512 * k, 1016)
    quart = lambda k: (8 + 512 * (k % 2), 8 + 512 * (k // 2), 504 + 512 * (k % 2), 504 + 512 * (k // 2))
    for name, a in (('shelf-provisions', ('provisions0', 0, full(0), 7, 0, 7, 7, '#b9a88c', '#9c7a50')),
                    ('shelf-provisions-b', ('provisions1', 0, full(1), 7, 0, 7, 7, '#d9d6cc', '#c9c2b0')),
                    ('shelf-phones', ('phones', 1, quart(0), 8, 0, 4, 8, '#57534a', '#e7e4da')),
                    ('shelf-cosmetics', ('cosmetics', 1, quart(1), 8, 4, 4, 8, '#f1efe9', '#e6dfe4')),
                    ('shelf-fabric', ('fabric', 1, quart(2), 7, 0, 3, 7, '#8d7350', '#7d6444')),
                    ('shelf-shoes', ('shoes', 1, quart(3), 11, 0, 5, 11, '#e9e6de', '#dcd7cb'))):
        gaps = BOTTLES.get(name)
        k = dict(gaps=set(gaps), wall='#cfd6cf' if name == 'shelf-provisions' else '#c9c2b0') if gaps else {}
        out(name, shelf(*a, **k), shelf(*a, mid=True, **k), 'own render of own and food pack (CC BY) shapes, own labels' if a[1] == 0 or 'cosm' in name else 'own render',
            cards=cards(a[1], a[2], a[6], 1.2, 2.4, set(gaps)) if gaps else None)
    # the board shoes lean on against a wall: five ledges
    a = ('shoes', 1, quart(3), 11, 0, 5, 5, '#e9e6de', '#8d6b43')
    k = dict(lean=.2, height=1.4, back=.12, feet=.03)
    near = shelf(*a, **k)
    out('shoe-board', near, shelf(*a, **k, mid=True), 'own render, shoes of Adam\'s wardrobe')


# ---------------------------------------------------------------- what hangs

def sachets():
    rnd = random.Random(6)
    H, W = .74, 1.2
    P = 23.4 / 300
    near, mid = Mesh(), Mesh()
    near.tube((-W / 2 - .03, H - .006, 0), (W / 2 + .03, H - .006, 0), .004, 4, colour='#8e9094', gloss=120)
    n = 16
    order = [(k % 2, i) for k in range(4) for i in range(4)]
    rnd.shuffle(order)
    tail = []
    for j, (a, i) in enumerate(order):
        box, cnt = AT[f'sachets{a}']['box'], AT[f'sachets{a}']['strips'][i]
        c = rnd.randrange(6, cnt + 1)
        u0, v0 = box[0] + i * 22.5 + 1, box[1] + .5
        x = -W / 2 + (j + .5) * W / n
        t, y = rnd.gauss(0, .18), rnd.gauss(0, .012)
        hw = .0345
        p, px, f = [], [], []
        for s in range(4):
            q = s / 3
            z = H - .008 - q * c * P
            bend = .012 * math.sin(q * 3 + j) * q
            for e in (-1, 1):
                p.append((x + e * hw * math.cos(t), y + bend + e * hw * math.sin(t), z))
                px.append((u0 + (20.5 if e > 0 else 0), v0 + q * c * 23.4 - (1 if s == 3 else 0)))
        for s in range(3):
            f += [2 * s + 2, 2 * s + 3, 2 * s + 1, 2 * s + 2, 2 * s + 1, 2 * s]
        surf(near, p, f, px)
        back = np.array(px)
        back[:, 0] = 2 * (u0 + 10.25) - back[:, 0]
        surf(near, p, np.array(f).reshape(-1, 3)[:, ::-1], back)
    for k in range(4):
        a = k % 2
        b = AT[f'sachets{a}']['box']
        xa, xb = -W / 2 + k * W / 4, -W / 2 + (k + 1) * W / 4
        z0 = H - 8 * P
        p = [(xa, 0, z0), (xb, 0, z0), (xb, 0, H), (xa, 0, H)]
        px = [(b[0], b[1] + 187), (b[2], b[1] + 187), (b[2], b[1]), (b[0], b[1])]
        surf(mid, p, [0, 1, 2, 0, 2, 3], px, sides=2)
    out('sachet-strips', near, mid, 'own render, own labels')


def cloth(name, side, at=(0, 0, 0), turn=0.0, scale=1.0, full=.03, wrap=None):
    """a garment's front or back in few triangles: (points, triangles, px)"""
    p = LOW[f'{name}-{side}'].astype(np.float64).copy()
    f, n, a = LOW[f'{name}-t'], int(LOW[f'{name}-n'][0]), AT[name]
    s = 1 if side == 'f' else -1
    # (seen from behind, the print still reads: the picture turned over)
    px = np.stack([a['ox'] + s * p[:, 0] * a['k'], a['oy'] - p[:, 2] * a['k']], 1)
    mid = np.array([a['ox'], a['oy'] - (a['lo'][2] + a['hi'][2]) / 2 * a['k']])
    px = mid + (px - mid) * .985
    lowest = p[:, 2] < p[:, 2].min() + .03
    swell = np.where(np.arange(len(p)) >= n, 1.0, np.where(lowest, .5, 0)) * np.clip(1 - np.abs(p[:, 0]) / .24, 0, 1)
    p[:, 1] -= s * full * swell
    if wrap:
        p = wrap(p, s)
    p *= scale
    c, q = math.cos(turn), math.sin(turn)
    p = np.stack([p[:, 0] * c - p[:, 1] * q, p[:, 0] * q + p[:, 1] * c, p[:, 2]], 1) + np.asarray(at)
    return p, f if side == 'f' else f[:, ::-1], px


def hang(m, name, x, top, turn=0.0, scale=1.0, hook=True, y=0.0, mid=False):
    """a garment hung, `top` the rail"""
    z = top - .075
    if mid:
        # (four triangles a side: the picture's trunk)
        a = AT[name]
        wt, wb, h = {'dress-wax': (.2, .25, 1.08), 'dress-wax2': (.2, .25, 1.08), 'jeans': (.2, .19, 1.04), 'khaki': (.2, .19, 1.04), 'kaba': (.19, .25, .66)}.get(name, (.22, .22, .71))
        c, s = math.cos(turn), math.sin(turn)
        P = [(-wb, -h), (wb, -h), (wt, -.1), (-wt, -.1), (-.12, 0), (.12, 0)] if 'jeans' not in name and name != 'khaki' else [(-wb, -h), (wb, -h), (wt, -.02), (-wt, -.02)]
        f = [0, 1, 2, 0, 2, 3] + ([3, 2, 5, 3, 5, 4] if len(P) > 4 else [])
        surf(m, [(x + u * c * scale, y + u * s * scale, z + v * scale) for u, v in P], f, [(a['ox'] + u * 290, a['oy'] - v * 296) for u, v in P], sides=2, kind=TEX)
        return
    for side in 'fb':
        p, f, px = cloth(name, side, (x, y, z), turn, scale)
        surf(m, p, f, px)
    if hook:
        w = np.array([math.cos(turn), math.sin(turn)]) * .1
        c = (x, y, z + .035)
        G = lambda q: g([q])[0]
        m.tube(G(c), G((x, y, top + .01)), .003, 3, colour='#c9ccd0', gloss=150)
        for s in (-1, 1):
            m.tube(G(c), G((x + s * w[0], y + s * w[1], z - .012)), .005, 3, colour='#e8e6e0', gloss=120)


TOPS = ['tee-red', 'polo-stripe', 'shirt-wax2', 'tee-black', 'jersey', 'kaba']


def rail():
    """1.5 m of clothes on a steel rail, the two at the ends turned to the street"""
    rnd = random.Random(15)
    near, mid = Mesh(), Mesh()
    W, H = 1.5, 1.5
    steel = dict(colour='#9a9da1', gloss=150)
    for m, n in ((near, 5), (mid, 3)):
        m.tube((-W / 2, H, 0), (W / 2, H, 0), .014, n, caps=m is near, **steel)
        for s in (-1, 1):
            x = s * (W / 2 - .04)
            m.tube((x, .02, 0), (x, H, 0), .013, n, **steel)
            m.tube((x, .02, -.26), (x, .02, .26), .013, n, caps=m is near, **steel)
    names = ['dress-wax', 'tee-black', 'polo-stripe', 'jeans', 'shirt-wax2', 'jersey', 'kaba', 'khaki', 'tee-red', 'dress-wax2']
    for k, a in enumerate(names):
        end = k in (0, len(names) - 1)
        x = -.6 + 1.2 * k / (len(names) - 1)
        t = rnd.uniform(-.25, .25) if end else rnd.choice((-1, 1)) * rnd.uniform(.85, 1.25)
        if end:
            x = math.copysign(.5, x)
        y = -.06 if end else 0
        s = .96
        hang(near, a, x, H - .002, t, s, y=y)
        hang(mid, a, x, H - .002, t, s, y=y, mid=True)
    out('clothes-rail', near, mid, 'own garments')


def line():
    """what hangs across a clothes shop's front, over the heads: five garments square on, under a pole"""
    near, mid = Mesh(), Mesh()
    W, H = 2.4, 1.2
    for m, n in ((near, 5), (mid, 3)):
        m.tube((-W / 2, H, 0), (W / 2, H, 0), .012, n, colour='#8b7a5d', gloss=40)
    rnd = random.Random(4)
    for k, a in enumerate(['shirt-wax2', 'dress-wax2', 'jersey', 'khaki', 'kaba']):
        x, t = -.96 + k * .48, rnd.gauss(0, .16)
        hang(near, a, x, H - .002, t, .98)
        hang(mid, a, x, H - .002, t, .98, mid=True)
    out('clothes-line', near, mid, 'own garments')


def sandals():
    """slippers tied in pairs on strings, and bags, over a shoe shop's front"""
    near, mid = Mesh(), Mesh()
    rnd = random.Random(9)
    W, H = 1.5, .95
    for m, n in ((near, 5), (mid, 3)):
        m.tube((-W / 2, H, 0), (W / 2, H, 0), .011, n, colour='#8b7a5d', gloss=40)
    for k in range(7):
        x = -.66 + k * .22
        if k in (2, 5):
            i = k // 3
            a = AT[f'bag{i}']['foot']
            z = H - .52
            wb, wt, h, d = .12, .1, .19, .045
            P = [(-wb, -d, 0), (wb, -d, 0), (wt, -d * .7, h), (-wt, -d * .7, h), (-wb, d, 0), (wb, d, 0), (wt, d * .7, h), (-wt, d * .7, h)]
            P = [(x + u, v, z + q) for u, v, q in P]
            px = lambda q: [(a[0] + (P[j][0] - x) * 350, a[1] - 2 - (P[j][2] - z) * 350) for j in q]
            c = ('#7a2f1c', '#1b1a1c', '#b5893a')[i]
            for m in (near, mid):
                surf(m, [P[j] for j in (0, 1, 2, 3)], [0, 1, 2, 0, 2, 3], px((0, 1, 2, 3)))
                surf(m, [P[j] for j in (5, 4, 7, 6)], [0, 1, 2, 0, 2, 3], px((4, 5, 6, 7)))
            for q in ((4, 0, 3, 7), (1, 5, 6, 2), (3, 2, 6, 7), (4, 5, 1, 0)):
                surf(near, [P[j] for j in q], [0, 1, 2, 0, 2, 3], colour=c, gloss=110)
            for s in (-1, 1):
                near.tube(g([(x + s * .07, 0, z + h)])[0], g([(x + s * .02, 0, H)])[0], .005, 3, colour=c, gloss=90)
            continue
        near.tube(g([(x, 0, H)])[0], g([(x, 0, H - .16)])[0], .0025, 3, colour='#d9d5c8')
        n = 3 - (k % 2)
        c_ = {0: 0, 1: 1, 3: 2, 4: 0, 6: 1}[k]
        i = (4, 7, 3)[c_]
        tx, ty = AT[f'shoe{i}']['top']
        for j in range(n):
            z = H - .17 - j * .255 - .13
            for s in (-1, 1):
                cx, t, tw = x + s * .05, s * .06 + rnd.gauss(0, .05), rnd.gauss(0, .2)
                oct_ = [(.028, -.13), (.045, -.09), (.047, .03), (.04, .105), (.02, .132), (-.02, .132), (-.038, .105), (-.041, .03), (-.04, -.09), (-.02, -.13)]
                if j == 0 or True:
                    p = [(cx + u * math.cos(t) - v * math.sin(t), -.012 + s * .004 + u * math.sin(tw), z - (-v) * math.cos(t) + u * math.sin(t)) for u, v in oct_]
                    q = [(tx + u * 490 * (1 if s < 0 else -1), ty - v * 490) for u, v in oct_]
                    f = [x_ for e in range(1, len(oct_) - 1) for x_ in (0, e, e + 1)]
                    surf(near, p, f, q)
                    back = [(a, b + .02, c) for a, b, c in p]
                    surf(near, back, np.array(f).reshape(-1, 3)[:, ::-1], colour=('#1f4fa3', '#c93a2e', '#d9486e')[c_], gloss=30)
            # (mid: the pair one quad)
            p = [(x - .09, 0, z - .12), (x - .01, 0, z - .12), (x - .01, 0, z + .12), (x - .09, 0, z + .12)]
            q = [(tx - 36, ty + 58), (tx + 36, ty + 58), (tx + 36, ty - 58), (tx - 36, ty - 58)]
            for o in (0, .1):
                surf(mid, [(a + o, b, c) for a, b, c in p], [0, 1, 2, 0, 2, 3], q)
    out('sandal-strings', near, mid, 'slides, flip-flops as bought; clogs CC BY (Faceroblox)')


# ---------------------------------------------------------------- shoes on the ground

def hull(i):
    """a shoe in some twenty triangles: five sections along it; (points, faces, px)"""
    q = LOW[f'shoe{i}'].astype(np.float64)
    a = AT[f'shoe{i}']
    high = i in (0, 1, 2, 3, 6)
    Y = [.1335, .07, .0, -.075, -.1335] if high else [.1335, .015, -.07, -.1335]
    S = []
    for j, y in enumerate(Y):
        near = q[np.abs(q[:, 1] - y * .985) < (.012 if 0 < j < len(Y) - 1 else .008)]
        z1 = near[:, 2].max()
        low = near[near[:, 2] < max(.035, z1 * .4)]
        up = near[near[:, 2] > z1 * .72]
        S.append((y, low[:, 0].min(), low[:, 0].max(), up[:, 0].min(), up[:, 0].max(), z1))
    P, F, X = [], [], []
    side = lambda y, z: (a['side'][0] - y * 490, a['side'][1] - 1 - z * 485)
    top = lambda x, y: (a['top'][0] + x * 480, a['top'][1] - y * 490)

    def strip(rows, flip):
        b = len(P)
        for r in rows:
            for p, x in r:
                P.append(p)
                X.append(x)
        for k in range(len(rows) - 1):
            u = b + 2 * k
            t = [(u, u + 1, u + 3), (u, u + 3, u + 2)]
            F.extend([t_ if flip else t_[::-1] for t_ in t])
    # two walls and the top between them; a shoe's ends closed, a slipper's too low to see
    strip([[((l, y, 0), side(y, 0)), ((ul, y, z * .93), side(y, z * .93))] for y, l, r, ul, ur, z in S], False)
    strip([[((r, y, 0), side(y, 0)), ((ur, y, z * .93), side(y, z * .93))] for y, l, r, ul, ur, z in S], True)
    strip([[((ul, y, z * .93), top(ul, y)), ((ur, y, z * .93), top(ur, y))] for y, l, r, ul, ur, z in S], False)
    for k, fl in ((0, False), (4, True)) if high else ():
        y, l, r, ul, ur, z = S[k]
        b, e = len(P), y - (.02 if k == 0 else -.02)
        P.extend([(r, y, 0), (l, y, 0), (ul, y, z * .93), (ur, y, z * .93)])
        X.extend([side(y, 0), side(e, 0), side(e, z * .9), side(y, z * .9)])
        F.extend([t_[::-1] if fl else t_ for t_ in ((b, b + 1, b + 2), (b, b + 2, b + 3))])
    return np.array(P), np.array(F), np.array(X)


def lay(m, i, x, y, turn, left, z=.006, mid=False):
    P, F, X = hull(i)
    if not left:
        P = P * [-1, 1, 1]
        F = F[:, ::-1]
    c, s = math.cos(turn), math.sin(turn)
    P = np.stack([P[:, 0] * c - P[:, 1] * s + x, P[:, 0] * s + P[:, 1] * c + y, P[:, 2] + z], 1)
    surf(m, P, F, X)


def rows():
    """pairs of shoes in rows on a sheet on the ground, toes to the street"""
    rnd = random.Random(3)
    near, mid = Mesh(), Mesh()
    W, D_ = 1.5, 1.15
    # (a sheet lies in creases: a grid a few mm up and down, its edge on the ground)
    nx, ny = 4, 3
    P = [(-W / 2 + W * i / nx + rnd.uniform(-.015, .015), -D_ / 2 + D_ * j / ny + rnd.uniform(-.015, .015), .004 if i in (0, nx) or j in (0, ny) else .004 + rnd.random() * .006) for j in range(ny + 1) for i in range(nx + 1)]
    F = [q for j in range(ny) for i in range(nx) for k in [j * (nx + 1) + i] for q in ((k, k + 1, k + nx + 2), (k, k + nx + 2, k + nx + 1))]
    surf(near, P, F, flat=True, paint=1, colour='#ffffff', gloss=70)
    surf(mid, [(-W / 2, -D_ / 2, .005), (W / 2, -D_ / 2, .005), (W / 2, D_ / 2, .005), (-W / 2, D_ / 2, .005)], [0, 1, 2, 0, 2, 3], paint=1, gloss=70)
    kinds = [4, 7, 3, 0, 4, 2, 7, 6, 3, 1, 4, 7, 2, 0, 6, 4, 3, 7, 1, 2]
    for r in range(4):
        for c in range(5):
            i = kinds[(r * 5 + c) % len(kinds)]
            x = -.58 + c * .29 + rnd.gauss(0, .008)
            y = -.42 + r * .285 + rnd.gauss(0, .008)
            t = rnd.gauss(0, .05)
            for s in (-1, 1):
                lay(near, i, x + s * .058, y, t + rnd.gauss(0, .04), s > 0, z=.008)
            tx, ty = AT[f'shoe{i}']['top']
            h = .05
            for s in (-1, 1):
                q = [(-.042, -.12), (.042, -.12), (.042, .12), (-.042, .12)]
                surf(mid, [(x + s * .055 + u, y + v, h + (.03 if v > 0 else 0)) for u, v in q], [0, 1, 2, 0, 2, 3], [(tx + u * 420, ty - v * 480) for u, v in q])
    out('shoe-rows', near, mid, 'sneakers CC BY (Nelesh_surve), suede CC BY (grafi), clogs CC BY (Faceroblox), others as bought', shadow=False)


# ---------------------------------------------------------------- dummies

def loft(m, rings, sides, colour, gloss=150, caps=(True, True), px=None, layer=2):
    """rings (x, y, z, rx, ry) from the foot up; `px(angle 0..1 round, ring)` its picture"""
    P, X = [], []
    for j, (x, y, z, rx, ry) in enumerate(rings):
        for e in range(sides + (1 if px else 0)):
            a = 2 * math.pi * e / sides
            P.append((x + rx * math.sin(a), y - ry * math.cos(a), z))
            if px:
                X.append(px(e / sides, j))
    n = sides + (1 if px else 0)
    F = []
    for j in range(len(rings) - 1):
        for e in range(sides):
            f = e + 1 if px else (e + 1) % sides
            F += [(j * n + e, j * n + f, (j + 1) * n + f), (j * n + e, (j + 1) * n + f, (j + 1) * n + e)]
    if not px:
        for c, j, s in ((caps[0], 0, -1), (caps[1], len(rings) - 1, 1)):
            if c:
                for e in range(1, sides - 1):
                    t = (j * n, j * n + e, j * n + e + 1)
                    F.append(t if s > 0 else t[::-1])
    surf(m, P, F, X if px else None, layer, colour='#ffffff' if px else colour, gloss=gloss)


# height from the shoulder line down: half width, half depth of a body
WOMAN = [(.0, .10, .055), (-.05, .165, .075), (-.18, .155, .105), (-.27, .15, .115), (-.42, .125, .09), (-.58, .17, .115), (-.8, .205, .14), (-1.1, .235, .16)]
MAN = [(.0, .10, .06), (-.05, .19, .085), (-.2, .18, .115), (-.45, .155, .1), (-.6, .165, .105), (-.75, .17, .11)]


def girth(body, z):
    q = np.array(body)[::-1]
    return np.interp(z, q[:, 0], q[:, 1]), np.interp(z, q[:, 0], q[:, 2])


def dressed(body, wide, out_=1.06):
    """a wrap for cloth(): the garment laid round a body, `wide` its trunk's half width on the hanger"""
    def wrap(p, s):
        rx, ry = girth(body, p[:, 2] + .02)
        w = np.interp(p[:, 2], *wide)
        a = np.clip(p[:, 0] / w, -1, 1) * math.pi / 2
        over = np.maximum(np.abs(p[:, 0]) - w, 0) * np.sign(p[:, 0])
        q = np.stack([rx * np.sin(a) * out_ + over * .75, -s * ry * np.cos(a) * out_, p[:, 2] - np.abs(over) * .35], 1)
        q[:, 1] -= s * np.where(np.abs(over) > 0, .0, 0)
        return q
    return wrap


def head(m, z, colour, sides=8):
    loft(m, [(0, 0, z, .05, .052), (0, -.002, z + .07, .046, .05), (0, -.012, z + .10, .058, .075), (0, -.012, z + .17, .074, .094), (0, -.006, z + .245, .066, .085), (0, 0, z + .285, .03, .04)], sides, colour)


def mannequins():
    tan, white = '#c79c74', '#ddd8cc'
    trunk = ([-1.12, -.45, -.2, -.1, 0], [.26, .175, .18, .19, .13])
    tee = ([-.75, -.2, -.1, 0], [.222, .215, .19, .13])

    def base(m, n):
        m.lathe([(.16, 0), (.16, .012), (0, .016)], n, colour='#8f9296', gloss=160)
    # a woman's figure in a wax print dress: an egg for a head, no arms, legs, a steel foot
    for name, colour, garment, hipz in (('mannequin', tan, 'dress-wax2', 0), ('mannequin-man', white, 'polo-stripe', 1)):
        near, mid = Mesh(), Mesh()
        S = 1.44
        base(near, 10)
        base(mid, 5)
        body = MAN if hipz else WOMAN
        for m, n in ((near, 8), (mid, 5)):
            head(m, S, colour, n) if m is near else loft(m, [(0, 0, S, .05, .05), (0, -.01, S + .12, .07, .09), (0, 0, S + .27, .04, .05)], n, colour)
            loft(m, [(0, 0, S + z, girth(body, z)[0] * q, girth(body, z)[1] * q) for z, q in ((-.34, .7), (-.2, .78), (-.12, .68), (-.04, .93), (0, .93))] + [(0, 0, S + .02, .05, .05)], n, colour, caps=(False, False))
            for s in (-1, 1):
                if hipz:
                    a = AT['khaki']
                    top, foot = S - .62, .08
                    R = [(foot, .058, .075), (.5, .07, .08), (.78, .088, .1)]
                    def px(t, j, s=s):
                        z = (R[j][0] - 1.02) * .98 - .02
                        u = (t * 2 if t < .5 else 2 - t * 2)                 # front half there, back half again
                        c, w = .115 * s + (.01 * s if j == 2 else 0), (.052, .07, .085)[j]
                        return a['ox'] + (c + (1 - 2 * abs(u - .5) * 1 - .5) * 0 + (math.sin(2 * math.pi * t)) * w) * 300, a['oy'] - max(z, -1.0) * 300
                    loft(m, [(s * .085, 0, z, rx, ry) for z, rx, ry in R], n, None, px=px)
                    loft(m, [(s * .085, 0, .03, .045, .05), (s * .085, 0, .1, .04, .045)], max(n - 2, 4), colour)
                else:
                    loft(m, [(s * .075, 0, .06, .032, .038), (s * .078, .012, .32, .05, .055), (s * .08, 0, .5, .05, .055)], max(n - 2, 4), colour, caps=(False, False))
                # (a foot: a wedge)
                P = [(-.036, .05, .02), (.036, .05, .02), (.04, -.15, .02), (-.04, -.15, .02), (-.03, .045, .1), (.03, .045, .1), (.03, -.03, .09), (-.03, -.03, .09)]
                F = [(0, 1, 5), (0, 5, 4), (3, 7, 6), (3, 6, 2), (0, 4, 7), (0, 7, 3), (1, 2, 6), (1, 6, 5), (4, 5, 6), (4, 6, 7)]
                if m is near:
                    surf(m, [(x + s * .08, y, z) for x, y, z in P], np.array(F)[:, ::-1], colour='#1b1a1c' if hipz else colour, gloss=150, flat=True)
        if hipz:
            a = AT['khaki']
            for m, n in ((near, 8), (mid, 5)):
                R = [(.715, .13, .085), (.78, .13, .085), (.84, .12, .08)]
                def px2(t, j):
                    return a['ox'] + math.sin(2 * math.pi * t) * (.2, .2, .18)[j] * 300, a['oy'] + (1.02 - R[j][0] + .02) * 300
                loft(m, [(0, 0, *r) for r in R], n, None, px=px2)
        wrap = dressed(body, tee if hipz else trunk, 1.07)
        for side in 'fb':
            p, f, px_ = cloth(garment, side, (0, 0, S), full=0, wrap=wrap)
            surf(near, p, f, px_)
            # mid: every second line of it
            q, rx = [], AT[garment]
            zs = [-.1, -.42, -1.08] if not hipz else [-.1, -.4, -.71]
            s = 1 if side == 'f' else -1
            P, X = [], []
            for z in zs:
                a_, b_ = girth(body, z)
                w = np.interp(z, *(tee if hipz else trunk)) * .95
                for e in (-1, 0, 1):
                    P.append((a_ * 1.07 * e, -s * b_ * 1.07 * (e == 0), S + z))
                    X.append((rx['ox'] + s * e * w * 300, rx['oy'] - z * 300))
            F = [t for j in range(2) for e in range(2) for k in [j * 3 + e] for t in ((k + 3, k + 4, k + 1), (k + 3, k + 1, k))]
            surf(mid, P, np.array(F) if s > 0 else np.array(F)[:, ::-1], X)
        out(name, near, mid, 'own, own garments')

    # a dressmaker's torso on a short stand, a shirt on it
    near, mid = Mesh(), Mesh()
    S = .82
    for m, n in ((near, 8), (mid, 5)):
        q_ = lambda z: (.8 if m is near else .5) if -.6 < z < -.15 else .93 if m is near or z > -.1 else .6
        m.lathe([(.13, 0), (.13, .012), (0, .018)], n, colour='#3a2a1c', gloss=90)
        m.tube((0, .015, 0), (0, .16, 0), .013, 5 if m is near else 3, colour='#8f9296', gloss=160)
        loft(m, [(0, 0, S + z, girth(WOMAN, z)[0] * q_(z), girth(WOMAN, z)[1] * q_(z)) for z in ((-.7, -.58, -.42, -.27, -.18, -.05, 0) if m is near else (-.7, -.42, -.18, 0))] + [(0, 0, S + .02, .05, .052), (0, 0, S + .085, .046, .048)], n, '#e4dfd2', gloss=60)
        loft(m, [(0, 0, S + .085, .05, .052), (0, 0, S + .1, .03, .03)], n, '#3a2a1c', gloss=100, caps=(False, True))
    for side in 'fb':
        p, f, px = cloth('kaba', side, (0, 0, S), full=0, wrap=dressed(WOMAN, ([-.7, -.42, -.2, -.1, 0], [.25, .17, .18, .19, .13]), 1.06))
        surf(near, p, f, px)
        s, a = (1 if side == 'f' else -1), AT['kaba']
        P, X = [], []
        for z in (-.1, -.42, -.66):
            rx, ry = girth(WOMAN, z)
            for e in (-1, 0, 1):
                P.append((rx * 1.06 * e, -s * ry * 1.06 * (e == 0), S + z))
                X.append((a['ox'] + s * e * (.17, .16, .23)[(-.1, -.42, -.66).index(z)] * 300, a['oy'] - z * 300))
        F = np.array([t for j in range(2) for e in range(2) for k in [j * 3 + e] for t in ((k + 3, k + 4, k + 1), (k + 3, k + 1, k))])
        surf(mid, P, F if s > 0 else F[:, ::-1], X)
    out('mannequin-torso', near, mid, 'own, own garments')


# ---------------------------------------------------------------- second hand

HEAP, BALE = (632, 608, 376, 249), (632, 881, 270, 135)


def second_hand():
    rnd = random.Random(7)
    # the heap: rings out from its top, its foot's line uneven, lumps on it
    for name, W, D_, H in (('clothes-heap', 1.5, 1.0, .36),):
        near, mid = Mesh(), Mesh()
        for m, n, R in ((near, 16, (.2, .42, .62, .8, .93, 1.0)), (mid, 8, (.5, .85, 1.0))):
            P, X, F = [(0, 0, H)], [(HEAP[0] + HEAP[2] / 2, HEAP[1] + HEAP[3] / 2)], []
            lump = random.Random(5)
            edge = [1 + .1 * math.sin(3 * a + 1) + .07 * math.sin(5 * a) for a in [2 * math.pi * e / n for e in range(n)]]
            for j, r in enumerate(R):
                for e in range(n):
                    a = 2 * math.pi * (e + .5 * (j % 2)) / n
                    q = r * (1 + (edge[e] - 1) * r)
                    z = H * (1 - r ** 2.1) if r < 1 else 0
                    if r < 1:
                        z = max(z + lump.uniform(-.035, .035) * (1 if m is near else 0) * min(1, 2.6 * (1 - r)), .02)
                    P.append((q * W / 2 * math.cos(a) * .93, q * D_ / 2 * math.sin(a) * .93, z))
                    # (the picture runs a little ahead of the ground, so it is not drawn out on the slope)
                    k = r ** .9 * .985
                    X.append((HEAP[0] + HEAP[2] / 2 * (1 + k * math.cos(a) * .99), HEAP[1] + HEAP[3] / 2 * (1 - k * math.sin(a) * .99)))
            for e in range(n):
                F.append((0, 1 + e, 1 + (e + 1) % n))
            for j in range(len(R) - 1):
                for e in range(n):
                    o, i = 1 + (j + 1) * n, 1 + j * n
                    f = (e + 1) % n
                    if j % 2 == 0:
                        F += [(i + e, o + e, i + f), (i + f, o + e, o + f)]
                    else:
                        F += [(i + e, o + e, o + f), (i + e, o + f, i + f)]
            surf(m, P, F, X)
        out(name, near, mid, 'own render of own garments')
    # a bale: pressed, a little swollen between its straps
    near, mid = Mesh(), Mesh()
    L, W, H = .9, .6, .45
    b0 = (BALE[0] + 1, BALE[1] + 1, BALE[2] - 2, BALE[3] - 2)

    def side(m, o, ax, l, nx, share=1.0, up=True, swell=.018, shift=0.0):
        """a side from its foot's left corner `o` along `ax`"""
        P, X, F = [], [], []
        ax = np.array(ax, float)
        nrm = np.array([ax[1], -ax[0], 0])
        ny = 2 if nx > 1 else 1
        for j in range(ny + 1):
            for i in range(nx + 1):
                s = swell * (1 if 0 < i < nx else 0) * (1 if 0 < j < ny else .4 if j == 0 else 0) * (1 if i % 2 else .5)
                P.append(np.array(o) + ax * l * i / nx + nrm * s + [0, 0, H * j / ny])
                X.append((b0[0] + b0[2] * (shift + share * i / nx), b0[1] + b0[3] * (1 - j / ny)))
        for j in range(ny):
            for i in range(nx):
                k = j * (nx + 1) + i
                F += [(k, k + 1, k + nx + 2), (k, k + nx + 2, k + nx + 1)]
        surf(m, P, F, X)
    for m, n in ((near, 4), (mid, 1)):
        side(m, (-L / 2, -W / 2, 0), (1, 0, 0), L, n)
        side(m, (L / 2, W / 2, 0), (-1, 0, 0), L, n)
        side(m, (L / 2, -W / 2, 0), (0, 1, 0), W, max(n - 2, 1), .66, shift=.02)
        side(m, (-L / 2, W / 2, 0), (0, -1, 0), W, max(n - 2, 1), .66, shift=.31)
        # (its top: the wrap of woven plastic, the straps going over)
        P = [(-L / 2, -W / 2, H), (L / 2, -W / 2, H), (L / 2, W / 2, H), (-L / 2, W / 2, H)]
        if m is near:
            P = [(-L / 2 + L * i / 2, -W / 2 + W * j / 2, H + (.02 if i == 1 and j == 1 else 0)) for j in range(3) for i in range(3)]
            surf(m, P, [t for j in range(2) for i in range(2) for k in [j * 3 + i] for t in ((k, k + 1, k + 4), (k, k + 4, k + 3))], colour='#c9c8bd', gloss=70)
            for x in (-.34, -.11, .12, .35):
                surf(m, [(x + u, v, H + .007 + (.02 * (1 - abs(x) / .45) if v == 0 else 0)) for u, v in ((-.008, -W / 2), (.008, -W / 2), (.008, 0), (-.008, 0), (.008, W / 2), (-.008, W / 2))], [(0, 1, 2), (0, 2, 3), (3, 2, 4), (3, 4, 5)], colour='#2f6fc0', gloss=150)
        else:
            surf(m, P, [0, 1, 2, 0, 2, 3], colour='#c9c8bd', gloss=70)
    out('bale', near, mid, 'own render of own garments')


if __name__ == '__main__':
    shelves()
    sachets()
    rail()
    line()
    sandals()
    rows()
    mannequins()
    second_hand()
    (D / 'pieces.json').write_text(json.dumps(PIECES, indent=1))
