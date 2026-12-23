"""The beach's pieces (docs/worklog/beach-session.md), 22 Dec 2026: Labadi (La Pleasure) and Laboma as Kobina's ten pictures
show them. Nearly everything here is cut from two pictures the pack already has: the umbrella's sun-worn cloth (umbrella 0) and
the kiosks' boards, bare and painted with the paint worn off in places (booths 1). The family's one picture of its own is straw
(`picture`), the same as on the bars' roofs, for the hotel's parasol.

  canopies   2.9 m, eight ribs, three widths of cloth a panel, a cap over the vent, a straight valance. The pattern is cut in
             the mesh, so every one takes any three colours: A and B by the panel; rings; stripes A-B-C-B; A-B-C with a star
  shut       the same folded down round its pole, the valance hanging in pleats, a strap round it
  seats      the beach's own carpentry: a slatted bench and a chair on a box base, a table, a lounger
  tents      the peaked marquee (4 m), the ridge tent (3 x 4.5 m) and the pop-up gazebo (3 m); the food seller's glass case
  straw      the hotel's parasol: three skirts of straw locks on a post, each with a thick shaggy edge, a tied sheaf on top

  uv run --no-project --with numpy --with pillow python tools/trade/beach/beach.py
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, CLEAR, CLOTH, GLOW, PLAIN, ROOT, TEX, Mesh, check, trp1  # noqa: E402

D = CACHE / 'beach'
USE = [['umbrella', 0], ['booths', 1], ['beach', 0]]    # what this family's layers 0 to 2 are (tools/trade/pack.py)
BARE = [(3, 60), (64, 125), (129, 176), (180, 241), (245, 307), (311, 363), (367, 422), (426, 483)]
PAINT = [(514, 568), (571, 626), (630, 691), (695, 747), (751, 804), (808, 856), (860, 914), (918, 977)]
BOARD_M = 2.17 / 460                            # metres a pixel of the boards' picture along the grain
rnd = random.Random(22)


# ------------------------------------------------------------------ timber
def plank(m, mid, size, paint=1, skip='', tint='#ffffff', turn=0.0, tip=0.0, occ=255):
    """a board: the grain along its longest side, each cut from its own place on a board of the picture. `tip`: leaned back
    about x (radians) round its middle; `turn` about y"""
    long = int(np.argmax(size))
    u0, u1 = rnd.choice(PAINT if paint else BARE)
    u0, u1 = u0 + 2, u1 - 2
    span = min(size[long] / BOARD_M, 395)
    v0 = rnd.uniform(4, 405 - span)
    h = [s / 2 for s in size]
    ct, st, cy, sy = math.cos(tip), math.sin(tip), math.cos(turn), math.sin(turn)
    for ax in range(3):
        for s in (-1, 1):
            if 'xyz'[ax] in skip and s < 0 or 'XYZ'[ax] in skip and s > 0:
                continue
            o = [a for a in range(3) if a != ax]
            if long == ax:                       # an end: a scrap of the board's grain
                e0, e1 = o
            else:
                e1 = long
                e0 = next(a for a in o if a != long)
            c = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = [0.0] * 3
                p[ax], p[e0], p[e1] = s * h[ax], a * h[e0], b * h[e1]
                c.append(p)
            w = min(1.0, size[e0] / (0.17 if paint else 0.15))
            du = (u1 - u0) * max(w, 0.18)
            off = rnd.uniform(0, (u1 - u0) - du)
            vv = (v0, v0 + span) if long != ax else (v0, v0 + size[e1] / BOARD_M)
            uv = [(u0 + off, vv[0]), (u0 + off + du, vv[0]), (u0 + off + du, vv[1]), (u0 + off, vv[1])]
            n = np.zeros(3)
            n[ax] = s
            c = np.array(c)
            if np.cross(c[1] - c[0], c[2] - c[0]) @ n < 0:
                c, uv = c[::-1], uv[::-1]
            R = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]])
            shade = int(occ * (0.62 if ax == 1 and s < 0 else 1))
            m.add(c @ R.T + np.array(mid), np.tile(R @ n, (4, 1)), np.array(uv) / 1024, [0, 1, 2, 0, 2, 3], layer=1, kind=TEX, colour=tint, paint=paint, occ=shade)
    return m


def bench(w, paint=1, tint='#ffffff', mid=False):
    """a slatted bench of the beach, its front to -Z: a seat 42 cm up, a back of three boards, a frame round its feet"""
    m, k = Mesh(), dict(paint=paint, tint=tint)
    d, seat, top = 0.62, 0.42, 0.88
    xs = [-w / 2 + 0.035, w / 2 - 0.035]
    if mid:
        plank(m, (0, seat, 0), (w, 0.05, d), skip='y', **k)
        for q in range(3):
            plank(m, (0, 0.56 + 0.14 * q, d / 2 - 0.02), (w, 0.09, 0.03), skip='yxX', **k)
        for x in xs:
            for z in (-d / 2 + 0.04, d / 2 - 0.04):
                h = top if z > 0 else seat
                plank(m, (x, h / 2, z), (0.07, h, 0.07), skip='yY', **k)
        plank(m, (0, 0.09, -d / 2 + 0.03), (w, 0.07, 0.04), skip='yxXZ', **k)
        return m
    for x in xs:
        plank(m, (x, seat / 2 - 0.02, -d / 2 + 0.04), (0.065, seat - 0.04, 0.065), skip='yY', **k)
        plank(m, (x, top / 2, d / 2 - 0.04), (0.065, top, 0.065), skip='y', **k)
        plank(m, (x, 0.09, 0), (0.035, 0.075, d - 0.15), skip='zZ', **k)
        plank(m, (x, seat - 0.06, 0), (0.035, 0.075, d - 0.15), skip='zZ', **k)
    plank(m, (0, 0.09, -d / 2 + 0.04), (w - 0.14, 0.075, 0.035), skip='xX', **k)
    plank(m, (0, 0.09, d / 2 - 0.04), (w - 0.14, 0.075, 0.035), skip='xX', **k)
    plank(m, (0, seat - 0.06, -d / 2 + 0.02), (w, 0.075, 0.03), **k)
    if w > 1:                                    # boards along a bench, across a chair
        for q in range(5):
            plank(m, (rnd.uniform(-0.006, 0.006), seat - 0.01 + rnd.uniform(-0.002, 0.002), -d / 2 + 0.055 + q * 0.112), (w + 0.03, 0.024, 0.088), **k)
        plank(m, (0, seat - 0.05, 0), (0.05, 0.05, d - 0.1), skip='zZ', **k)
        plank(m, (0, 0.24, -d / 2 + 0.05), (0.06, 0.3, 0.05), skip='yY', **k)
    else:
        n = max(4, round(w / 0.13))
        for q in range(n):
            plank(m, ((q + 0.5) / n * w - w / 2, seat - 0.01 + rnd.uniform(-0.002, 0.002), -0.03), (w / n - 0.03, 0.024, d - 0.03), **k)
    for q in range(3):
        plank(m, (rnd.uniform(-0.008, 0.008), 0.55 + 0.135 * q, d / 2 - 0.085), (w + 0.02, 0.088, 0.024), tip=rnd.uniform(-0.01, 0.01), **k)
    return m


def table(paint=1, tint='#ffffff', mid=False, w=0.95, d=0.6, h=0.62):
    m, k = Mesh(), dict(paint=paint, tint=tint)
    legs = [(sx * (w / 2 - 0.07), sz * (d / 2 - 0.07)) for sx in (-1, 1) for sz in (-1, 1)]
    if mid:
        plank(m, (0, h - 0.03, 0), (w, 0.06, d), skip='y', **k)
        for x, z in legs:
            plank(m, (x, h / 2, z), (0.07, h, 0.07), skip='yY', **k)
        return m
    for q in range(4):
        plank(m, (0, h - 0.012 + rnd.uniform(-0.001, 0.001), (q - 1.5) * d / 4), (w, 0.024, d / 4 - 0.004), **k)
    for x, z in legs:
        plank(m, (x, (h - 0.024) / 2, z), (0.06, h - 0.024, 0.06), skip='yY', **k)
    for s in (-1, 1):
        plank(m, (0, h - 0.065, s * (d / 2 - 0.06)), (w - 0.16, 0.08, 0.024), skip='xX', **k)
        plank(m, (s * (w / 2 - 0.06), h - 0.065, 0), (0.024, 0.08, d - 0.16), skip='zZ', **k)
        plank(m, (s * (w / 2 - 0.07), 0.16, 0), (0.03, 0.05, d - 0.18), skip='zZ', **k)
    plank(m, (0, 0.16, 0), (w - 0.17, 0.05, 0.03), skip='xX', **k)
    return m


# ------------------------------------------------------------------ cloth: the canopy picture's own octagon (umbrella.py: its hem at NR)
NR, SEAM, HEM = 490 / 1024, 21.6, 0.93


def cloth_uv(ang, r):
    """a place on the canopy's picture: the angle (radians; the ribs at 0, 45 degrees...), 0 the tip to 1 the hem"""
    a = ang + math.radians(SEAM)
    return 0.5 + NR * HEM * r * math.cos(a), 0.5 + NR * HEM * r * math.sin(a)


def cushion(m, mid, size, paint=1, colour='#ffffff', tip=0.0, sides=True):
    """a foam pad in a cover: soft edges, its top a little full"""
    w, h, d = (s / 2 for s in size)
    b = min(0.03, h * 0.9)
    ct, st = math.cos(tip), math.sin(tip)
    rows = [(-h, 1, 0.0), (h - b, 1, 0.0), (h, 1, b)] if sides else [(h, 1, 0.0)]
    rings = [[(-w + i, y, -d + i), (w - i, y, -d + i), (w - i, y, d - i), (-w + i, y, d - i)] for y, _, i in rows]
    tri = []
    for a, c in zip(rings, rings[1:]):
        for e in range(4):
            f = (e + 1) % 4
            tri += [(a[e], c[e], c[f]), (a[e], c[f], a[f])]
    t = rings[-1]
    o = (0, h + 0.012, 0)
    tri += [(t[e], o, t[(e + 1) % 4]) for e in range(4)]
    for q in tri:
        q = np.array(q, float)
        n = np.cross(q[1] - q[0], q[2] - q[0])
        if np.linalg.norm(n) < 1e-9:
            continue
        n /= np.linalg.norm(n)
        if n @ (q.mean(0) - (0, -0.001, 0)) < 0:
            q, n = q[::-1], -n
        uv = [(0.42 + p[0] * 0.09 + p[1] * 0.05, 0.30 + p[2] * 0.12) for p in q]
        R = np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]])
        m.add(q @ R.T + np.array(mid), np.tile(R @ n, (3, 1)), uv, [0, 1, 2], layer=0, kind=TEX, paint=paint, colour=colour)
    return m


R0, EAVE, TIP, VAL = 1.45, 1.98, 2.52, 0.15     # radius at the ribs; heights of the hem and the tip; the valance's drop


UNDER = 0.085      # the middle mesh casts the near one's shadow: it lies this much under the near cloth, or it would shade it


def dome(t):
    """the height at a share of the way out along a rib: steep under the cap, bellied, flatter by the hem"""
    return TIP - (TIP - EAVE) * (0.80 * t + 0.20 * t * t)


def ghana(p, s, r):
    return 1 + (p * 3 + s) % 3


PATTERN = {
    'alt': (1, lambda p, s, r: 1 + p % 2),
    'rings': (1, lambda p, s, r: 1 + r % 2),
    'stripes': (4, lambda p, s, r: [1, 2, 3, 2][s]),
    'ghana': (3, ghana),
}
RINGS = [0.10, 0.27, 0.45, 0.63, 0.81, 1.0]
# (the ringed ones of Kobina's tenth picture: seven narrow hoops from under the cap to the hem, the valance the eighth)
HOOPS = [0.14, 0.349, 0.457, 0.566, 0.674, 0.783, 0.891, 1.0]
# the cap over the vent, a small canopy of its own: its rows (radius m, height over the tip's), and each row's colours round
# it: the panels' a step on from those they stand over, as the caps in the pictures are sewn; a ringed one's crown in B between
# a button and a brim of the third colour
CAPS = {
    'alt': ([0.0, 0.2, 0.36], 1, lambda e, s, r: 1 + (e + 1) % 2),
    'rings': ([0.0, 0.055, 0.19, 0.275, 0.36], 1, lambda e, s, r: 3 if r in (0, 3) else 2),
    'stripes': ([0.0, 0.2, 0.36], 4, lambda e, s, r: [3, 2, 1, 2][s]),
    'ghana': ([0.0, 0.2, 0.36], 3, lambda e, s, r: 1 + (e * 3 + s + 1) % 3),
}


def cap(m, name, mid):
    rows, cuts, of = CAPS[name]
    if mid:
        rows = [0.0, 0.275, 0.36] if name == 'rings' else [0.0, 0.36]
        cuts = 1
        col = (lambda e, r: 3 if r else 2) if name == 'rings' else (lambda e, r: of(e, e % CAPS[name][1], 0))
    y = lambda r: dome(0.36 / R0) + 0.045 + (TIP + 0.055 - dome(0.36 / R0) - 0.045) * (1 - r / 0.36) + 0.10 * r * (0.36 - r) / 0.36 - UNDER * mid
    at = lambda a, r, d=0.0: np.array([r * math.cos(a), y(min(r, 0.36)) - d, r * math.sin(a)])
    out_ = lambda a, r: np.array([math.cos(a) * (0.12 + r * 1.1), 1.0, math.sin(a) * (0.12 + r * 1.1)])
    for e in range(8):
        for s in range(cuts):
            a, b = (math.radians(45 * (e + q / cuts)) for q in (s, s + 1))
            # (straight from rib to rib: the points between two ribs lie on the line, not on the round)
            k = [math.cos(math.radians(22.5)) / math.cos(math.radians(45 * q / cuts - 22.5)) for q in (s, s + 1)]
            for r, (r0, r1) in enumerate(zip(rows, rows[1:])):
                P = np.array([at(a, r0 * k[0]), at(b, r0 * k[1]), at(b, r1 * k[1]), at(a, r1 * k[0])])
                N = np.array([out_(a, r0), out_(b, r0), out_(b, r1), out_(a, r1)])
                N /= np.linalg.norm(N, axis=1)[:, None]
                idx = [0, 1, 2, 0, 2, 3] if r0 > 0 else [0, 2, 3]
                up = np.cross(P[idx[1]] - P[idx[0]], P[idx[2]] - P[idx[0]])[1] > 0
                m.add(P, N, [cloth_uv(math.atan2(v[2], v[0]), 0.1 + math.hypot(v[0], v[2]) / R0 * 2) for v in P], idx if up else idx[::-1], layer=0, kind=CLOTH, gloss=40, paint=col(e, r) if mid else of(e, s, r))
            if not mid:                                       # (its hem, hanging free of the canopy)
                P = np.array([at(a, 0.36 * k[0]), at(b, 0.36 * k[1]), at(b, 0.36 * k[1] * 1.012, 0.036), at(a, 0.36 * k[0] * 1.012, 0.036)])
                n = np.cross(P[1] - P[0], P[2] - P[0])
                n /= np.linalg.norm(n)
                idx = [0, 1, 2, 0, 2, 3]
                if n @ np.array([P[:, 0].mean(), 0, P[:, 2].mean()]) < 0:
                    n, idx = -n, idx[::-1]
                m.add(P, np.tile(n, (4, 1)), [cloth_uv(math.atan2(v[2], v[0]), 0.62 + 0.05 * (j > 1)) for j, v in enumerate(P)], idx, layer=0, kind=CLOTH, gloss=40, paint=of(e, s, len(rows) - 2))


def star(m, at, nrm, up, r):
    """a black star laid on a panel"""
    nrm, up = np.array(nrm) / np.linalg.norm(nrm), np.array(up, float)
    up -= nrm * (up @ nrm)
    up /= np.linalg.norm(up)
    side = np.cross(up, nrm)
    pts = [np.array(at) + (up * math.cos(a) + side * math.sin(a)) * (r if e % 2 == 0 else r * 0.39) for e in range(10) for a in [e * math.pi / 5]]
    o = np.array(at) + nrm * 0.0005
    for e in range(10):
        q = np.array([o, pts[e], pts[(e + 1) % 10]])
        n = np.cross(q[1] - q[0], q[2] - q[0])
        m.add(q if n @ nrm > 0 else q[::-1], np.tile(nrm, (3, 1)), None, [0, 1, 2], kind=PLAIN, colour='#17181a', gloss=30)


def canopy(name, mid=False):
    m = Mesh()
    cuts, of = PATTERN[name]
    rings = HOOPS if name == 'rings' else [0.0, 0.55, 1.0] if mid else RINGS
    ribs = [math.radians(45 * e) for e in range(8)]

    def at(p, f, t, sag=True):
        """a point of panel p: f across it 0..1, t along the ribs; a panel hangs a little between its two ribs"""
        a, b = ribs[p], ribs[p] + math.radians(45)
        x = R0 * t * ((1 - f) * math.cos(a) + f * math.cos(b))
        z = R0 * t * ((1 - f) * math.sin(a) + f * math.sin(b))
        y = dome(t) - (0.035 * t * 4 * f * (1 - f) if not mid else UNDER)
        return np.array([x, y, z])

    def uv(p):
        a = math.atan2(p[2], p[0])
        return cloth_uv(a, math.hypot(p[0], p[2]) / R0)

    def normal(p, f, t):
        e = 0.02
        du, dt = at(p, min(1, f + e), t) - at(p, max(0, f - e), t), at(p, f, min(1, t + e)) - at(p, f, max(0.01, t - e))
        n = np.cross(du, dt)
        n = n if n[1] > 0 else -n
        n /= np.linalg.norm(n)
        d = np.array([n[0] * 0 + math.cos(ribs[p] + math.radians(45 * f)) * 0.36, 0.93, math.sin(ribs[p] + math.radians(45 * f)) * 0.36])
        n = n * 0.6 + d * 0.4
        return n / np.linalg.norm(n)
    # (across a panel: its stripes; where a pattern has none, two halves near to, for the hang of the cloth)
    div = max(cuts, 1 if mid else 2)
    for p in range(8):
        for s in range(div):
            f0, f1 = s / div, (s + 1) / div
            for r, (t0, t1) in enumerate(zip(rings, rings[1:])):
                col = of(p, min(s, cuts - 1) if cuts > 1 else 0, r)
                q = [(f0, t0), (f1, t0), (f1, t1), (f0, t1)]
                P, N = np.array([at(p, *c) for c in q]), np.array([normal(p, c[0], max(c[1], 0.05)) for c in q])
                idx = [0, 1, 2, 0, 2, 3] if t0 > 0 else [0, 2, 3]
                up = np.cross(P[idx[1]] - P[idx[0]], P[idx[2]] - P[idx[0]])[1] > 0
                m.add(P, N, [uv(c) for c in P], idx if up else idx[::-1], layer=0, kind=CLOTH, gloss=40, paint=col)
            # the valance: straight down, its hem a little in and out
            col = of(p, min(s, cuts - 1) if cuts > 1 else 0, len(HOOPS) - 1 if name == 'rings' else 0)
            a, b = at(p, f0, 1.0), at(p, f1, 1.0)
            k0, k1 = (1.0 + 0.012 * math.sin(9 * (p + f)) for f in (f0, f1))
            lo = [np.array([v[0] * k * 0.995, v[1] - VAL - 0.012 * math.sin(math.pi * f), v[2] * k * 0.995]) for v, k, f in ((a, k0, f0), (b, k1, f1))]
            P = np.array([a, b, lo[1], lo[0]])
            n = np.cross(P[1] - P[0], P[2] - P[0])
            n /= np.linalg.norm(n)
            idx = [0, 1, 2, 0, 2, 3]
            if n @ np.array([P[:, 0].mean(), 0, P[:, 2].mean()]) < 0:
                n, idx = -n, idx[::-1]
            m.add(P, np.tile(n, (4, 1)), [cloth_uv(math.atan2(v[2], v[0]), 1.0 + (0.055 if j > 1 else 0.01)) for j, v in enumerate(P)], idx, layer=0, kind=CLOTH, gloss=40, paint=col)
        if name == 'ghana':
            f, t = 0.5, 0.72
            star(m, at(p, f, t, True) + normal(p, f, t) * 0.012, normal(p, f, t), -at(p, f, t) + [0, 2.4, 0], 0.085 if not mid else 0.1)
    cap(m, name, mid)
    # the pole, its ribs and stays
    pole = dict(kind=PLAIN, colour='#3a2c22', gloss=95)
    m.tube((0, 0, 0), (0, TIP - 0.02, 0), 0.021, sides=3 if mid else 8, **pole)
    if mid:
        return m
    m.lathe([(0.034, TIP - 0.75), (0.036, TIP - 0.66)], 8, kind=PLAIN, colour='#1f1f20', gloss=100)
    m.lathe([(0.016, TIP + 0.03), (0.02, TIP + 0.07), (0, TIP + 0.1)], 6, kind=PLAIN, colour='#d8d4c8', gloss=90)
    steel = dict(kind=PLAIN, colour='#6f665c', gloss=110)
    for a in ribs:
        c, s = math.cos(a), math.sin(a)
        for t0, t1 in ((0.02, 0.5), (0.5, 0.985)):
            w = 0.007
            (r0, y0), (r1, y1) = ((R0 * t, dome(t) - 0.014) for t in (t0, t1))
            m.quad([(r0 * c - w * s, y0, r0 * s + w * c), (r0 * c + w * s, y0, r0 * s - w * c), (r1 * c + w * s, y1, r1 * s - w * c), (r1 * c - w * s, y1, r1 * s + w * c)], **steel)
        w, (r0, y0), (r1, y1) = 0.006, (0.034, TIP - 0.7), (R0 * 0.52, dome(0.52) - 0.02)
        m.quad([(r0 * c - w * s, y0, r0 * s + w * c), (r0 * c + w * s, y0, r0 * s - w * c), (r1 * c + w * s, y1, r1 * s - w * c), (r1 * c - w * s, y1, r1 * s + w * c)], **steel)
    return m


def shut(mid=False):
    """folded down: sixteen pleats round the pole, the panels' two colours in turn, the cap over them, a strap"""
    m, n = Mesh(), 8 if mid else 16
    prof = [(2.44, 0.05, 0.05), (2.2, 0.085, 0.12), (1.72, 0.10, 0.17), (1.66, 0.075, 0.12), (1.2, 0.12, 0.215), (0.82, 0.14, 0.27)]
    if mid:
        prof = [prof[0], prof[2], prof[5]]
    jit = [rnd.uniform(-0.12, 0.12) for _ in range(n)]
    ring = []
    for q, (y, r0, r1) in enumerate(prof):
        ring.append([np.array([(r1 if e % 2 else r0) * math.cos(a), y + (0.05 * math.sin(e * 2.1) if q == len(prof) - 1 else 0), (r1 if e % 2 else r0) * math.sin(a)])
                     for e in range(n) for a in [2 * math.pi * (e + jit[e] * (q > 0)) / n]])
    for q in range(len(prof) - 1):
        for e in range(n):
            f = (e + 1) % n
            P = np.array([ring[q][e], ring[q][f], ring[q + 1][f], ring[q + 1][e]])
            nn = np.cross(P[1] - P[0], P[2] - P[0])
            nn /= np.linalg.norm(nn)
            idx = [0, 1, 2, 0, 2, 3]
            if nn @ np.array([P[:, 0].mean(), 0, P[:, 2].mean()]) < 0:
                nn, idx = -nn, idx[::-1]
            t = [0.06 + 0.92 * (2.44 - y) / 1.62 for y in (prof[q][0], prof[q + 1][0])]
            a = 2 * math.pi * (e // 2 % 8 + (0.12 if e % 2 == 0 else 0.5)) / 8
            uv = [cloth_uv(a, t[0]), cloth_uv(a + 0.25, t[0]), cloth_uv(a + 0.25, t[1]), cloth_uv(a, t[1])]
            m.add(P, np.tile(nn, (4, 1)), uv, idx, layer=0, kind=TEX, gloss=40, paint=1 + (e if mid else e // 2) % 2, occ=[255, 235, 235, 255] if e % 2 else [200, 255, 255, 200])
    m.lathe([(0.15, 2.30), (0.06, 2.5), (0, 2.53)], 8, kind=PLAIN, paint=1, gloss=30)
    if not mid:
        m.lathe([(0.135, 1.665), (0.135, 1.715)], 12, kind=PLAIN, colour='#d9d3c4', gloss=30)
        m.lathe([(0.016, 2.52), (0.02, 2.56), (0, 2.59)], 6, kind=PLAIN, colour='#d8d4c8', gloss=90)
    m.tube((0, 0, 0), (0, 2.5, 0), 0.021, sides=3 if mid else 8, kind=PLAIN, colour='#3a2c22', gloss=95)
    return m


# ------------------------------------------------------------------ tents
def sheet(m, P, uv, paint=1, up=None):
    P = np.array(P, float)
    n = np.cross(P[1] - P[0], P[2] - P[0])
    n /= np.linalg.norm(n)
    idx = [0, 1, 2, 0, 2, 3] if len(P) == 4 else [0, 1, 2]
    if up is not None and n @ np.array(up, float) < 0:
        n, idx = -n, idx[::-1]
    return m.add(P, np.tile(n, (len(P), 1)), uv, idx, layer=0, kind=CLOTH, gloss=60, paint=paint)


def peak(mid=False, w=2.0, eave=2.3, top=4.35):
    """the peaked marquee: four cloths drawn up in a hollow curve to a mast's tip, a valance, four posts"""
    m = Mesh()
    ts = [0, 0.14, 0.3, 0.5, 0.74, 1] if not mid else [0, 0.3, 0.6, 1]
    hw = lambda t: 0.05 + (w - 0.05) * t
    # (the middle one's corners lie under the hollow by what its straight cloths rise over it)
    y = lambda t: eave + (top - eave) * (1 - t) ** 2.1 - (0.16 if 0 < t < 1 else 0.05) * mid
    for s in range(4):
        a = s * math.pi / 2
        R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        out = R @ np.array([0, 0.5, -1])
        for t0, t1 in zip(ts, ts[1:]):
            q = [(-hw(t0), y(t0), -hw(t0)), (hw(t0), y(t0), -hw(t0)), (hw(t1), y(t1), -hw(t1)), (-hw(t1), y(t1), -hw(t1))]
            f = lambda v: (0.5 + v[0] / w * 0.17, 0.44 - (-v[2]) / w * 0.33)
            sheet(m, [R @ np.array(v) for v in q], [f(v) for v in q], up=out)
        q = [(-w, eave, -w), (w, eave, -w), (w, eave - 0.25, -w), (-w, eave - 0.25, -w)]
        sheet(m, [R @ np.array(v) for v in q], [(0.33, 0.1), (0.67, 0.1), (0.67, 0.055), (0.33, 0.055)], up=R @ np.array([0, 0, -1]))
    white = dict(kind=PLAIN, colour='#d9d9d4', gloss=120)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.tube((sx * (w - 0.04), 0, sz * (w - 0.04)), (sx * (w - 0.04), eave, sz * (w - 0.04)), 0.028, sides=3 if mid else 7, **white)
            if not mid:
                m.box((sx * (w - 0.04), 0.01, sz * (w - 0.04)), (0.16, 0.02, 0.16), skip='y', **white)
        if not mid:
            m.tube((sx * (w - 0.04), eave - 0.03, -w), (sx * (w - 0.04), eave - 0.03, w), 0.02, sides=5, **white)
            m.tube((-w, eave - 0.03, sx * (w - 0.04)), (w, eave - 0.03, sx * (w - 0.04)), 0.02, sides=5, **white)
    if not mid:
        m.lathe([(0.055, top - 0.02), (0.03, top + 0.08), (0, top + 0.12)], 7, **white)
    return m


def ridge(mid=False, w=1.5, l=2.25, eave=2.1, top=2.95):
    """the ridge tent: a cloth over a pipe frame, hanging a little between the rafters, short walls at the gables"""
    m = Mesh()
    bays = 1 if mid else 6
    for s in (-1, 1):
        for q in range(bays):
            z0, z1 = -l + 2 * l * q / bays, -l + 2 * l * (q + 1) / bays
            sag = lambda z: 0 if mid else 0.05 * math.sin(math.pi * 3 * (z + l) / (2 * l)) ** 2
            for a, b in (((0, 1), (0.5, 0.5)) if not mid else ((0, 1), (1, 1)))[:1] if mid else ((0, 0.5), (0.5, 1)):
                pt = lambda f, z: (s * w * f, top + (eave - top) * f - (sag(z) * math.sin(math.pi * f)) - 0.08 * mid, z)
                P = [pt(a, z0), pt(a, z1), pt(b, z1), pt(b, z0)]
                sheet(m, P, [(0.34 + (p[2] + l) / (2 * l) * 0.32, 0.42 - abs(p[0]) / w * 0.28) for p in P], up=(s, 2, 0))
        P = [(s * w, eave, -l), (s * w, eave, l), (s * w, eave - 0.22, l), (s * w, eave - 0.22, -l)]
        sheet(m, P, [(0.33, 0.1), (0.67, 0.1), (0.67, 0.06), (0.33, 0.06)], up=(s, 0, 0))
        P = [(-w, eave, s * l), (w, eave, s * l), (0, top - 0.08 * mid, s * l)]
        sheet(m, P, [(0.36, 0.2), (0.64, 0.2), (0.5, 0.36)], up=(0, 0, s))
    pipe = dict(kind=PLAIN, colour='#4a4b4c', gloss=100)
    for x in (-w, w):
        for z in ((-l, l) if mid else (-l, 0, l)):
            m.tube((x * 0.985, 0, z * 0.985), (x * 0.985, eave, z * 0.985), 0.022, sides=3 if mid else 6, **pipe)
        if not mid:
            m.tube((x * 0.985, eave - 0.025, -l), (x * 0.985, eave - 0.025, l), 0.02, sides=5, **pipe)
    if not mid:
        m.tube((0, top - 0.03, -l), (0, top - 0.03, l), 0.02, sides=5, **pipe)
        for z in (-l * 0.985, 0, l * 0.985):
            for s in (-1, 1):
                m.tube((s * w * 0.985, eave - 0.03, z), (0, top - 0.035, z), 0.018, sides=5, **pipe)
            m.tube((-w * 0.985, eave - 0.03, z), (w * 0.985, eave - 0.03, z), 0.016, sides=5, **pipe)
    return m


def gazebo(mid=False, w=1.5, eave=2.32, top=3.32, hem=0.27):
    """the pop-up gazebo, 3 m square: a straight cloth drawn over a folding steel frame, hanging a little between its hips, a
    straight valance; under it two scissors of flat bars a side, four more to a short mast under the tip, a slider on each leg"""
    m = Mesh()
    rows, cols = ([0, 1], [-1, 1]) if mid else ([0, 0.22, 0.48, 0.74, 1], [-1, -0.5, 0, 0.5, 1])
    f = lambda v: (0.5 + v[0] / w * 0.17, 0.44 + v[2] / w * 0.33)
    at = lambda u, t: (u * w * t, top + (eave - top) * t - 0.055 * math.sin(math.pi * t) * (1 - u * u) - 0.05 * mid, -w * t)
    steel, dark = dict(kind=PLAIN, colour='#c9cccd', gloss=150), dict(kind=PLAIN, colour='#26282b', gloss=90)
    lo, hi = eave - 0.44, eave - 0.05
    for s in range(4):
        a = s * math.pi / 2
        R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        turn = lambda v: tuple(R @ np.array(v, float))
        for t0, t1 in zip(rows, rows[1:]):
            for u0, u1 in zip(cols, cols[1:]):
                q = [at(u0, t0), at(u1, t0), at(u1, t1), at(u0, t1)][1 if t0 == 0 else 0:]
                sheet(m, [turn(v) for v in q], [f(v) for v in q], up=turn((0, 0.5, -1)))
        n = 1 if mid else 6                      # the valance, its foot blown in and out a little
        for k in range(n):
            u0, u1 = -w + 2 * w * k / n, -w + 2 * w * (k + 1) / n
            z = lambda u: -w - (0 if mid else 0.014 * math.sin(4.1 * u + s))
            q = [(u0, eave - 0.05 * mid, -w), (u1, eave - 0.05 * mid, -w), (u1, eave - hem, z(u1)), (u0, eave - hem, z(u0))]
            sheet(m, [turn(v) for v in q], [(0.33 + 0.34 * (v[0] + w) / (2 * w), 0.1 if v[1] > eave - 0.1 else 0.055) for v in q], up=turn((0, 0, -1)))
        b = w - 0.035                            # a leg, its foot, its slider
        if mid:
            m.tube((b, 0, -b) if s == 0 else turn((b, 0, -b)), turn((b, eave, -b)), 0.02, sides=3, **steel)
            continue
        c = turn((b, 0, -b))
        m.box((c[0], eave / 2, c[2]), (0.032, eave, 0.032), skip='yY', **steel)
        m.box((c[0], 0.006, c[2]), (0.09, 0.012, 0.09), skip='y', **steel)
        for h in (lo, hi):
            m.box((c[0], h, c[2]), (0.056, 0.05, 0.056), **dark)
        for u0, u1 in ((-b, 0), (0, b)):         # the scissors
            for y0, y1, off in ((lo, hi, 0.006), (hi, lo, -0.006)):
                m.tube(turn((u0, y0, -b + off)), turn((u1, y1, -b + off)), 0.0085, sides=4, **steel)
        for y0, y1, off in ((lo, eave + 0.12, 0.006), (hi, eave - 0.34, -0.006)):
            m.tube(turn((off, y0, -b)), turn((off, y1, -0.03)), 0.0085, sides=4, **steel)
        m.tube(turn((b, lo, -b)), turn((0.56 * w, top + (eave - top) * 0.56 - 0.03, -0.56 * w)), 0.0085, sides=4, **steel)      # a strut to the hip
        m.tube(turn((b, eave - 0.03, -b)), turn((0.03, top - 0.05, -0.03)), 0.0085, sides=4, **steel)                                # the hip's own bar
    if not mid:
        m.tube((0, eave - 0.36, 0), (0, top - 0.02, 0), 0.016, sides=6, **steel)
        m.box((0, eave - 0.34, 0), (0.07, 0.05, 0.07), **dark)
        m.box((0, eave + 0.12, 0), (0.07, 0.05, 0.07), **dark)
    return m


SHELF = (0.655, 1.0, 1.32)                       # the food case's three, m


def foodcase(mid=False, w=0.96, d=0.5, top=1.66):
    """the roadside food seller's glass case: an angle frame on four legs in the stand's paint, glass on four sides, three shelves,
    a light tube under the lid, a basin's shelf between the feet"""
    m = Mesh()
    fr = dict(kind=PLAIN, colour='#eef2f2', gloss=110, paint=1)
    a, b, p = w / 2 - 0.014, d / 2 - 0.014, 0.028
    foot = SHELF[0] - 0.02
    for x in (-a, a):
        for z in (-b, b):
            m.box((x, top / 2, z), (p, top, p), skip='yY', **fr)
    for y, h in ((foot, 0.05), (top - 0.03, 0.06)) if mid else ((0.2, 0.026), (foot, 0.05), (SHELF[1] - 0.014, 0.022), (SHELF[2] - 0.014, 0.022), (top - 0.03, 0.06)):
        for z in (-b, b):
            m.box((0, y, z), (w - 0.056, h, 0.022), skip='xX', **fr)
        for x in (-a, a):
            m.box((x, y, 0), (0.022, h, d - 0.056), skip='zZ', **fr)
    # its shelves: the lowest a white board, the others clear glass on the frame's own angles; a lid with a lip
    m.box((0, SHELF[0] - 0.008, 0), (w - 0.05, 0.016, d - 0.05), skip='xXzZ', kind=PLAIN, colour='#e8e6df', gloss=90)
    m.box((0, top + 0.008, 0), (w + 0.05, 0.022, d + 0.05), **fr)
    if mid:
        m.box((0, SHELF[1] - 0.008, 0), (w - 0.05, 0.012, d - 0.05), skip='xXzZ', kind=PLAIN, colour='#b9cfd0', gloss=200)
        return m
    m.box((0, 0.205, 0), (w - 0.05, 0.012, d - 0.05), skip='xXzZ', kind=PLAIN, colour='#b4b6b2', gloss=70, occ=170)
    glass = dict(kind=CLEAR, colour='#e4f0ee', gloss=244)
    for y in SHELF[1:]:
        m.box((0, y - 0.004, 0), (w - 0.06, 0.008, d - 0.06), skip='xXzZ', **glass)
    x0, z0, y0, y1 = a - 0.014, b - 0.014, foot + 0.025, top - 0.06
    for q in ([(x0, y0, -b), (-x0, y0, -b), (-x0, y1, -b), (x0, y1, -b)], [(-x0, y0, b), (x0, y0, b), (x0, y1, b), (-x0, y1, b)],
              [(-a, y0, -z0), (-a, y0, z0), (-a, y1, z0), (-a, y1, -z0)], [(a, y0, z0), (a, y0, -z0), (a, y1, -z0), (a, y1, z0)]):
        m.quad(q, **glass)
    # its back's two sliding doors: a rail down the middle and two finger pulls; the tube and its holders
    m.box((0, (y0 + y1) / 2, b - 0.004), (0.02, y1 - y0, 0.014), skip='yY', **fr)
    for x in (-0.06, 0.06):
        m.box((x, 1.12, b + 0.008), (0.018, 0.09, 0.012), kind=PLAIN, colour='#3a3d40', gloss=120)
    m.tube((-w / 2 + 0.12, top - 0.075, -b + 0.05), (w / 2 - 0.12, top - 0.075, -b + 0.05), 0.013, sides=6, caps=True, kind=GLOW, colour='#f4f8ff', gloss=60)
    for x in (-w / 2 + 0.11, w / 2 - 0.11):
        m.box((x, top - 0.068, -b + 0.05), (0.02, 0.036, 0.03), kind=PLAIN, colour='#d8dad8', gloss=60)
    return m


# ------------------------------------------------------------------ straw
STRAW = ((0, 640), (640, 1024))                 # its picture, px across: sun-dried golden reed, old grey reed; 1024 px a metre
PLACE = random.Random(5)                         # (its own numbers: how it is made moves no other piece)


def picture():
    """the family's layer 0: straw 1:1, 1 m tall, off the squares the bars' thatch is laid from (pipeline/accra_pipeline/
    thatch.py: two of Poly Haven's scans of real roofs, CC0), 64 cm of the golden and 38 of the old grey"""
    W = ROOT / 'pipeline/cache/textures/work'
    a, n = (np.zeros((1024, 1024, 4), np.uint8) for _ in range(2))
    for name, (x0, x1) in zip(('reed', 'old'), STRAW):
        for kind, to in (('albedo', a), ('normal', n)):
            to[:, x0:x1] = np.asarray(Image.open(W / f'thatch_{name}_{kind}.png').convert('RGBA'))[:, :x1 - x0]
    high = a[..., 3].copy()
    a[..., 3] = 0                                # (none of it takes the stand's paint)
    # (the old straw off a roof in the north is three times as dark as the new: here the sun has bleached it grey)
    x0, x1 = STRAW[1]
    c = (a[:, x0:x1, :3] / 255.0) ** (2.2 * 0.55)
    a[:, x0:x1, :3] = np.round(255 * np.clip(c * np.array([0.405, 0.335, 0.245]) / c.mean((0, 1)), 0, 1) ** (1 / 2.2))
    Image.fromarray(a, 'RGBA').save(D / 'layer0_albedo.png')
    Image.fromarray(np.dstack([n[..., 0], n[..., 1], high]), 'RGB').save(D / 'layer0_normal.png')
    Image.fromarray(np.dstack([n[..., 2], n[..., 3], np.zeros_like(high)]), 'RGB').save(D / 'layer0_orm.png')


def tones(m, t):
    """the last faces added take these tones, one a vertex: linear, what the straw's own colour is multiplied by"""
    m.a[-1][:, 4:7] = np.round(255 * np.clip(np.asarray(t, np.float64), 0, 1) ** (1 / 2.2))


def lock(m, a, path, half, tone, old=False, puff=0.012, ends=5, long=(0.05, 0.11), bend=0.5, cols=2, shade=(1, 1)):
    """a lock of straw lying down a slope at the angle `a`: `path` its middle line [(radius, height)...] from the top to the
    rim, `half` its half width there and here, rounded over its middle (`puff`); past the rim it ends in straws of many
    lengths. Read off the picture at a place of its own, one metre a metre. `shade`: its tone's share a row, the ends' last"""
    R = PLACE
    er, et = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
    up = np.array([0, 1.0, 0])
    Q = np.array([er * r + up * y for r, y in path])
    seg = np.diff(Q, axis=0)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(seg, axis=1))])
    d = seg / np.linalg.norm(seg, axis=1)[:, None]
    d = np.concatenate([d, d[-1:]])
    # (out of the slope, in its own upright plane: along the radius, up)
    flat = np.array([[y0 - y1, r1 - r0] for (r0, y0), (r1, y1) in zip(path, path[1:])])
    flat = np.concatenate([flat, flat[-1:]])
    flat *= np.where(flat[:, 1:] < 0, -1, 1) / np.linalg.norm(flat, axis=1)[:, None]
    x = np.linspace(-1, 1, cols + 1)
    rise = puff * (1.35 * (1 - x * x) - 0.35)
    # (its place in the picture: never over the join of the two straws)
    x0, x1 = STRAW[old]
    top, tail = max(half), max(long)
    fit = min(1.0, (x1 - x0 - 16) / 2048 / top)  # (one wider than its straw's strip, only from afar, has its straws drawn out)
    u = R.uniform(x0 + 7 + top * fit * 1024, x1 - 7 - top * fit * 1024) / 1024
    v = R.uniform(0.004, max(0.996 - run[-1] - tail, 0.005))
    side = R.choice((-1, 1))
    P, N, T, C = [], [], [], []
    for k in range(len(Q)):
        w = half[0] + (half[1] - half[0]) * run[k] / run[-1]
        for j, e in enumerate(x):
            b = a + e * w / path[k][0]
            out, on = np.array([math.cos(b), 0, math.sin(b)]), np.array([-math.sin(b), 0, math.cos(b)])
            q = out * flat[k][0] + up * flat[k][1]
            P.append(out * path[k][0] + up * path[k][1] + q * rise[j])
            q = q + on * e * 0.45
            N.append(q / np.linalg.norm(q))
            T.append((u + side * e * w * fit, v + run[k]))
            C.append(np.array(tone) * shade[min(k, len(shade) - 1)] * R.uniform(0.90, 1.07))
    c = cols + 1
    idx = [i for k in range(len(Q) - 1) for j in range(cols) for i in (k * c + j, k * c + j + 1, (k + 1) * c + j + 1, k * c + j, (k + 1) * c + j + 1, (k + 1) * c + j)]
    # ---- its ends: each a few straws wide, bent down over the rim, no two of a length
    rim = np.array(P[-c:]), np.array(T[-c:])
    cut = np.cumsum([0] + [R.uniform(0.35, 1.65) for _ in range(ends)])
    cut = cut / cut[-1] * 2 - 1
    on = lambda q, e: np.array([np.interp(e, x, q[:, i]) for i in range(q.shape[1])])
    for e0, e1 in zip(cut, cut[1:]):
        L, dn = long[0] + (long[1] - long[0]) * R.random() ** 1.5, R.uniform(0.4, 1.0) * bend
        way = d[-1] * (1 - dn) - up * dn + et * R.uniform(-0.3, 0.3)
        way /= np.linalg.norm(way)
        b = len(P)
        mid = R.uniform(0.2, 0.8)
        P += [on(rim[0], e0), on(rim[0], e1), on(rim[0], e0 + (e1 - e0) * mid) + way * L]
        q = np.cross(way, et)
        q *= np.sign(q @ (er + up)) / np.linalg.norm(q)
        N += [q, q, q]
        T += [on(rim[1], e0), on(rim[1], e1), on(rim[1], e0 + (e1 - e0) * mid) + np.array([0, L])]
        C += [np.array(tone) * shade[-1]] * 2 + [np.array(tone) * shade[-1] * R.uniform(0.8, 1.15)]
        idx += [b, b + 1, b + 2]
    # (its faces towards the sky)
    P = np.array(P)
    i = np.array(idx).reshape(-1, 3)
    g = np.cross(P[i[:, 1]] - P[i[:, 0]], P[i[:, 2]] - P[i[:, 0]])
    turn = (g * np.array(N)[i[:, 0]]).sum(1) < 0
    i[turn] = i[turn][:, ::-1]
    m.add(P, N, T, i, layer=2, kind=TEX, gloss=40)
    tones(m, C)


def fringe(m, r, y, n, long, dark, lean=0.35):
    """straws of many lengths hanging from a ring, side by side: what a skirt's edge is thick with, `dark` how deep it lies"""
    R = PLACE
    cut = np.cumsum([0] + [R.uniform(0.35, 1.65) for _ in range(n)])
    cut = cut / cut[-1] * 2 * math.pi + R.random()
    P, N, T, C = [], [], [], []
    for a0, a1 in zip(cut, cut[1:]):
        L = long[0] + (long[1] - long[0]) * R.random() ** 1.4
        am, w = a0 + (a1 - a0) * R.uniform(0.2, 0.8), r * (a1 - a0)
        rr, up = r + R.uniform(-0.006, 0.006), y + R.uniform(-0.008, 0.008)
        out = L * R.uniform(0.0, lean)
        u, v = R.uniform(0.01, 0.61 - w), R.uniform(0.01, 0.98 - L)
        P += [(rr * math.cos(a0), up, rr * math.sin(a0)), (rr * math.cos(a1), up, rr * math.sin(a1)), ((rr + out) * math.cos(am), up - math.sqrt(L * L - out * out), (rr + out) * math.sin(am))]
        q = np.array([math.cos(am), 0.35, math.sin(am)])
        N += [q / np.linalg.norm(q)] * 3
        T += [(u, v), (u + w, v), (u + w * 0.5, v + L)]
        t = np.array([0.93, 0.95, 0.97]) * dark * R.uniform(0.8, 1.2)
        C += [t * 0.85, t * 0.85, t * 1.15]
    i = np.arange(len(P)).reshape(-1, 3)
    g = np.cross(np.array(P)[i[:, 1]] - np.array(P)[i[:, 0]], np.array(P)[i[:, 2]] - np.array(P)[i[:, 0]])
    i[(g * np.array(N)[::3]).sum(1) < 0] = i[(g * np.array(N)[::3]).sum(1) < 0][:, ::-1]
    m.add(P, N, T, i, layer=2, kind=TEX, gloss=30)
    tones(m, C)


def straw(mid=False):
    """the hotel's parasol (Kobina's photographs): three skirts of straw on a post, laid in locks that bleach and grey each its
    own way, every skirt with a thick shaggy edge over the next, dark straw and its poles underneath, a tied sheaf on top"""
    m, R = Mesh(), PLACE
    two = 2 * math.pi
    # from the bottom up: locks round it, how many ends each, where its straw comes out from under the skirt above, its rim
    skirts = [(18, 5, 0.90, 2.295, 1.39, 2.03), (13, 4, 0.50, 2.58, 0.99, 2.315), (9, 4, 0.05, 2.895, 0.57, 2.61)] if mid else \
             [(34, 12, 0.90, 2.32, 1.40, 2.05), (25, 10, 0.48, 2.615, 1.00, 2.335), (15, 8, 0.05, 2.92, 0.58, 2.63)]

    def tone(old=False):
        """sun-bleached gold to grey, linear"""
        k, g = R.uniform(0.86, 1.03), (0 if old else R.random() ** 2 * 0.6)        # (how grey it has gone)
        return [k * (1 - 0.30 * g), k * (0.97 - 0.18 * g), k * (0.92 + 0.10 * g)]

    for s, (n, ends, r0, y0, r1, y1) in enumerate(skirts):
        first = R.random()
        for e in range(n):
            a = two * (e + first + R.uniform(-0.12, 0.12)) / n
            old = R.random() < 0.18
            t = tone(old)
            up_ = 0 if mid else 0.009 * (e % 2) + R.uniform(0, 0.005)      # (one over the next)
            j = R.uniform(-0.035, 0.03)
            slope = math.hypot(r1 - r0, y1 - y0)
            at = lambda q: (r0 + (r1 - r0) * q, y0 + (y1 - y0) * q + up_)
            reach = 1 + j / slope
            half = (math.pi * r0 / n * 1.3 + 0.006, math.pi * r1 / n * 1.32)
            if mid:
                lock(m, a, [at(0), at(reach)], half, t, old, 0, ends=ends, long=(0.05, 0.14), bend=0.75, cols=1, shade=(0.42 if s < 2 else 1, 1))
                continue
            # (under the edge above it lies in shade)
            lock(m, a, [at(0.1), at(0.44), at(reach)] if s < 2 else [at(0), at(reach)], half, t, old, 0.013, ends=ends, long=(0.03, 0.15), bend=0.62,
                 shade=(0.22, 1.0, 1.0) if s < 2 else (0.9, 1.0))
        # what the edge is thick with: more straw under it, darker the deeper it lies
        if not mid:
            for back, deep, dark, k in ((0.022, 0.012, 0.56, 200), (0.046, 0.042, 0.32, 130)) if s == 0 else ((0.012, 0.012, 0.42, (0, 90, 52)[s]),):
                fringe(m, r1 - back, y1 - deep, k, (0.055, 0.15) if s == 0 else (0.04, 0.12), dark)
    # ---- underneath: the straw from inside, brown in its own shade, running out from the post
    n, rows = (9, [(0.04, 2.66), (1.33, 1.93)]) if mid else (20, [(0.04, 2.70), (0.60, 2.38), (1.33, 1.955)])
    P, N, T, C, idx = [], [], [], [], []
    for e in range(n):
        a0, a1 = two * e / n, two * (e + 1) / n
        u = R.uniform(0.30, 0.34)
        b, run = len(P), 0.0
        for k, (r, y) in enumerate(rows):
            run += math.hypot(r - rows[k - 1][0], y - rows[k - 1][1]) if k else 0
            for a, sd in ((a0, -1), (a1, 1)):
                P.append((r * math.cos(a), y, r * math.sin(a)))
                q = np.array([-0.45 * math.cos(a), -1, -0.45 * math.sin(a)])
                N.append(q / np.linalg.norm(q))
                T.append((u + sd * math.pi * r / n * (1 if not mid else 0.6), (0.01 + run * 0.62 + (e * 0.37) % 0.05)))
                C.append(np.array([0.44, 0.33, 0.22]) * (1.0 if k else 0.6))
        for k in range(len(rows) - 1):
            i = b + 2 * k
            idx += [i, i + 2, i + 3, i, i + 3, i + 1]
    P, i = np.array(P), np.array(idx).reshape(-1, 3)
    g = np.cross(P[i[:, 1]] - P[i[:, 0]], P[i[:, 2]] - P[i[:, 0]])
    i[g[:, 1] > 0] = i[g[:, 1] > 0][:, ::-1]
    m.add(P, N, T, i, layer=2, kind=TEX, gloss=20)
    tones(m, C)
    if not mid:
        # (and closed up behind the edge, from there to the locks: no daylight comes between them)
        a = two * np.arange(n + 1) / n
        P = np.concatenate([np.stack([r * np.cos(a), np.full(n + 1, y), r * np.sin(a)], 1) for r, y in ((1.33, 1.955), (1.385, 2.05))])
        q = np.stack([0.85 * np.cos(a), np.full(n + 1, -0.52), 0.85 * np.sin(a)], 1)
        u = 0.02 + (np.arange(n + 1) % 2) * 0.45
        i = np.array([v for e in range(n) for v in (e, n + 1 + e, n + 2 + e, e, n + 2 + e, e + 1)])
        m.add(P, np.concatenate([q, q]), np.concatenate([np.stack([u, np.full(n + 1, v)], 1) for v in (0.41, 0.30)]), i, layer=2, kind=TEX, gloss=20)
        tones(m, np.tile([0.20, 0.15, 0.10], (2 * n + 2, 1)))
    # ---- the post and its poles
    m.tube((0, 0, 0), (0, 2.72, 0), 0.05, sides=3 if mid else 9, r1=0.042, kind=PLAIN, colour='#6b5138', gloss=30)
    if not mid:
        for e in range(8):
            a = two * (e + 0.5) / 8
            m.tube((0.05 * math.cos(a), 2.66, 0.05 * math.sin(a)), (1.33 * math.cos(a), 1.978, 1.33 * math.sin(a)), 0.017, sides=4, r1=0.013, kind=PLAIN, colour='#86704f', gloss=20)
            b = a + two / 8
            m.tube((0.93 * math.cos(a), 2.172, 0.93 * math.sin(a)), (0.93 * math.cos(b), 2.172, 0.93 * math.sin(b)), 0.012, sides=4, kind=PLAIN, colour='#86704f', gloss=20)
    # ---- on top: the straw of the last skirt drawn up into a sheaf, tied, its ends standing out over the string
    n = 5 if mid else 9
    for e in range(n):
        a = two * (e + 0.3) / n
        lock(m, a, [(0.062, 3.0), (0.098, 2.91), (0.21, 2.80)], (0.048 if not mid else 0.06, math.pi * 0.21 / n * 1.25), tone(), False, 0.006, ends=2 if mid else 5, long=(0.03, 0.09), bend=0.3, cols=1)
        lock(m, a + 0.3, [(0.058, 3.0), (0.074 + R.uniform(0, 0.02), 3.05)], (0.036 if not mid else 0.055, 0.046 if not mid else 0.06), tone(), False, 0.004, ends=6 if not mid else 3, long=(0.04, 0.19), bend=-R.uniform(0.2, 0.8), cols=1)
    if not mid:
        m.lathe([(0.055, 2.972), (0.073, 2.98), (0.076, 2.996), (0.068, 3.006), (0.076, 3.016), (0.073, 3.032), (0.055, 3.04)], 10, kind=PLAIN, colour='#7a6038', gloss=20)
    return m


def lounger(mid=False):
    """a slatted lounger, its head end (+Z) raised"""
    m, k = Mesh(), dict(paint=0, tint='#e8d2b4')
    w, l, up = 0.64, 1.9, math.radians(32)
    y, z0, zb, lb = 0.33, -l / 2, 0.28, 0.72
    if mid:
        # (the full form's parts in its own places: the seat board as deep as its rails and slats together, and behind the seat
        #  the rails run on, a leg under each and a prop on it that holds the back)
        plank(m, (0, y - 0.02, (z0 + zb) / 2), (w, 0.09, zb - z0), skip='y', **k)
        plank(m, (0, y + lb / 2 * math.sin(up), zb + lb / 2 * math.cos(up)), (w, 0.05, lb), tip=-up, **k)
        for x in (-w / 2 + 0.03, w / 2 - 0.03):
            for z, h, skip in ((z0 + 0.12, y - 0.03, 'yY'), (0.78, y - 0.065, 'y')):
                plank(m, (x, h / 2, z), (0.055, h, 0.055), skip=skip, **k)
        luck = rnd.getstate()                    # (what is built after this one keeps the boards it had)
        for s in (-1, 1):
            plank(m, (s * (w / 2 - 0.02), y - 0.03, (zb + 0.895) / 2), (0.035, 0.07, 0.895 - zb), skip='yz', **k)
            plank(m, (s * (w / 2 - 0.06), y + 0.13, 0.76), (0.03, 0.3, 0.03), skip='yY', **k)
        rnd.setstate(luck)
    else:
        for x in (-w / 2 + 0.02, w / 2 - 0.02):
            plank(m, (x, y - 0.03, -0.02), (0.04, 0.08, l - 0.06), **k)
            for z in (z0 + 0.12, 0.78):
                plank(m, (x, (y - 0.06) / 2, z), (0.055, y - 0.06, 0.055), skip='yY', **k)
        n = 10
        for q in range(n):
            plank(m, (0, y + 0.018, z0 + 0.05 + (zb - z0 - 0.06) * q / (n - 1)), (w, 0.02, 0.085), **k)
        for q in range(6):
            s = 0.06 + (lb - 0.1) * q / 5
            plank(m, (0, y + 0.02 + s * math.sin(up), zb + s * math.cos(up)), (w, 0.02, 0.085), tip=-up, **k)
        for x in (-w / 2 + 0.06, w / 2 - 0.06):
            plank(m, (x, y + lb / 2 * math.sin(up), zb + lb / 2 * math.cos(up)), (0.035, 0.03, lb), tip=-up, **k)
            plank(m, (x, y + 0.13, 0.76), (0.03, 0.3, 0.03), skip='yY', **k)
    cushion(m, (0, y + 0.065, (z0 + zb) / 2 + 0.01), (w - 0.06, 0.07, zb - z0 - 0.04))
    cushion(m, (0, y + 0.07 + lb / 2 * math.sin(up), zb - 0.02 + lb / 2 * math.cos(up)), (w - 0.06, 0.07, lb - 0.02), tip=-up)
    return m


def tyre(mid=False):
    """half a tyre stood in the sand, painted"""
    m, n = Mesh(), 6 if mid else 14
    prof = [(0.20, -0.07), (0.27, -0.085), (0.31, -0.06), (0.31, 0.06), (0.27, 0.085), (0.20, 0.07)]
    prof = [prof[0], prof[2], prof[3], prof[5]] if mid else prof
    for e in range(n):
        a0, a1 = -0.08 + (math.pi + 0.16) * e / n, -0.08 + (math.pi + 0.16) * (e + 1) / n
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            P = np.array([(r * math.cos(a), max(-0.015, r * math.sin(a)), z) for r, z, a in ((r0, z0, a0), (r1, z1, a0), (r1, z1, a1), (r0, z0, a1))])
            nn = np.cross(P[2] - P[0], P[3] - P[1])
            nn /= np.linalg.norm(nn)
            am, dr, dz = (a0 + a1) / 2, r1 - r0, z1 - z0
            want = np.array([dz * math.cos(am), dz * math.sin(am), -dr])
            idx = [0, 1, 2, 0, 2, 3]
            if nn @ want < 0:
                nn, idx = -nn, idx[::-1]
            if abs(P[idx[:3], 1]).max() < 0.016:
                continue
            tread = abs(dr) < 1e-6
            N = np.array([[dz * math.cos(a), dz * math.sin(a), -dr] for a in (a0, a0, a1, a1)])
            m.add(P, N / np.linalg.norm(N, axis=1, keepdims=True), None, idx, kind=PLAIN, paint=1, gloss=35, occ=[255, 255, 255, 255] if tread else [150, 235, 235, 150] if r0 < r1 else [235, 150, 150, 235])
        if not mid:                              # the hollow behind the bead
            P = np.array([(0.2 * math.cos(a), max(-0.015, 0.2 * math.sin(a)), z) for a, z in ((a0, -0.07), (a1, -0.07), (a1, 0.07), (a0, 0.07))])
            nn = np.cross(P[2] - P[0], P[3] - P[1])
            nn /= np.linalg.norm(nn)
            idx = [0, 1, 2, 0, 2, 3]
            if nn @ np.array([math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2), 0]) > 0:
                nn, idx = -nn, idx[::-1]
            m.add(P, np.tile(nn, (4, 1)), None, idx, kind=PLAIN, colour='#17181a', gloss=10)
    return m


def pads(colours, mid=False):
    """what a bench has on it: a long pad on the seat and one over its back, in bands of colour (paint 1 to 3)"""
    m = Mesh()
    n = len(colours)
    for q, c in enumerate(colours):
        x = -0.6 + 1.2 * (q + 0.5) / n
        cushion(m, (x, 0.455, -0.04), (1.2 / n, 0.065, 0.46), paint=c, sides=not mid)
    return m


def drape(mid=False):
    """a cloth in three bands over a bench's back"""
    m = Mesh()
    for q in range(3):
        x0, x1 = -0.24 + 0.16 * q, -0.24 + 0.16 * (q + 1)
        for P, up in (([(x0, 0.89, 0.255), (x1, 0.89, 0.255), (x1, 0.57, 0.195), (x0, 0.57, 0.195)], (0, 0, -1)), ([(x0, 0.89, 0.255), (x1, 0.89, 0.255), (x1, 0.60, 0.315), (x0, 0.60, 0.315)], (0, 0, 1))):
            sheet(m, P, [(0.45 + p[0] * 0.1, 0.2 + p[1] * 0.1) for p in P], paint=q + 1, up=up)
    return m


def speaker(mid=False):
    """a stack of two loudspeakers, their front to -Z: a big cone below, a cone and a horn above"""
    m = Mesh()
    k = dict(paint=0, tint='#3a3633')
    for y, h, w in ((0.36, 0.72, 0.62), (1.03, 0.6, 0.54)):
        plank(m, (0, y, 0), (w, h, 0.46), skip='Y' if mid and y < 0.5 else '', **k)
    n = 8 if mid else 18

    def cone(y, r, deep, c):
        z = -0.232
        a = np.linspace(0, 2 * math.pi, n, endpoint=False)
        ring = lambda q, zz: np.stack([q * np.cos(a), y + q * np.sin(a), np.full(n, zz)], 1)
        rows = [ring(r, z - 0.006), ring(r * 0.86, z - 0.012), ring(r * 0.36, z + deep), ring(r * 0.3, z + deep - 0.03)] if not mid else [ring(r, z - 0.006)]
        for q, (A0, A1) in enumerate(zip(rows, rows[1:])):
            idx = [i for e in range(n) for i in (e, n + e, n + (e + 1) % n, e, n + (e + 1) % n, (e + 1) % n)]
            P = np.concatenate([A0, A1])
            t = idx[:3]
            if np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]])[2] > 0:
                idx = idx[::-1]
            m.add(P, np.tile([0, 0, -1.0], (2 * n, 1)), None, idx, kind=PLAIN, colour=('#4a4a4c', c, '#0f0f10')[q], gloss=70, occ=[255] * n + [255 if q == 0 else 110] * n)
        P = np.concatenate([rows[-1], [[0, y, rows[-1][0, 2] - (0 if mid else 0.012)]]])
        idx = [i for e in range(n) for i in (n, (e + 1) % n, e)]
        if np.cross(P[idx[1]] - P[idx[0]], P[idx[2]] - P[idx[0]])[2] > 0:
            idx = idx[::-1]
        m.add(P, np.tile([0, 0, -1.0], (n + 1, 1)), None, idx, kind=PLAIN, colour='#1c1c1e', gloss=90)
    cone(0.36, 0.25, 0.1, '#1a1a1c')
    cone(0.93, 0.17, 0.07, '#1a1a1c')
    cone(1.21, 0.07, 0.03, '#b9a24a')
    return m


DARK = '#8a6a55'
out = {
    'speaker-stack': (speaker(), speaker(True), [0.62, 1.33, 0.48]),
    **{f'canopy-{n}': (canopy(n), canopy(n, True), [2.9, 2.62, 2.9]) for n in PATTERN},
    'canopy-shut': (shut(), shut(True), [0.55, 2.59, 0.55]),
    'beach-bench': (bench(1.35), bench(1.35, mid=True), [1.38, 0.88, 0.62]),
    'beach-bench-bare': (bench(1.35, 0), bench(1.35, 0, mid=True), [1.38, 0.88, 0.62]),
    'beach-chair-bare': (bench(0.66, 0), bench(0.66, 0, mid=True), [0.68, 0.88, 0.62]),
    'beach-chair': (bench(0.66), bench(0.66, mid=True), [0.68, 0.88, 0.62]),
    'beach-table': (table(), table(mid=True), [0.95, 0.62, 0.6]),
    'beach-table-bare': (table(0), table(0, mid=True), [0.95, 0.62, 0.6]),
    'beach-bench-dark': (bench(1.35, 0, DARK), bench(1.35, 0, DARK, True), [1.38, 0.88, 0.62]),
    'beach-chair-dark': (bench(0.66, 0, DARK), bench(0.66, 0, DARK, True), [0.68, 0.88, 0.62]),
    'beach-table-dark': (table(0, DARK), table(0, DARK, True), [0.95, 0.62, 0.6]),
    'beach-pad': (pads([1]), pads([1], True), [1.2, 0.5, 0.46]),
    'beach-pad-three': (pads([1, 2, 3]), pads([1, 2, 3], True), [1.2, 0.5, 0.46]),
    'beach-drape': (drape(), drape(True), [0.48, 0.89, 0.12]),
    'beach-lounger': (lounger(), lounger(True), [0.64, 0.75, 1.9]),
    'tent-peak': (peak(), peak(True), [4, 4.47, 4]),
    'tent-ridge': (ridge(), ridge(True), [3, 2.95, 4.5]),
    'tent-gazebo': (gazebo(), gazebo(True), [3, 3.32, 3]),
    'food-case': (foodcase(), foodcase(True), [1.01, 1.68, 0.55]),
    'tyre-half': (tyre(), tyre(True), [0.62, 0.31, 0.17]),
    'parasol-straw': (straw(), straw(True), [2.95, 3.2, 2.95]),
}
pieces = []
for name, (a, b, size) in out.items():
    trp1(D / f'{name}_near.bin', a), trp1(D / f'{name}_mid.bin', b)
    pieces.append({'name': name, 'near': f'{name}_near.bin', 'mid': f'{name}_mid.bin', 'size': size, 'shadow': True, 'use': USE, 'source': 'tools/trade/beach/beach.py'})
(D / 'pieces.json').write_text(json.dumps(pieces, indent=1))
picture()
assert check('beach')
