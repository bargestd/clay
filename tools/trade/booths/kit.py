"""The booths' building helpers on tools/trade/common.py's Mesh (docs/worklog/markets-booths.md), 19 Dec 2026.

A face is (origin, right, up): what is laid on it faces right x up, its x along right and its y along up, metres. FRONT
looks to the customer (-Z): its right is -X."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BED, CLEAR, GLOW, PLAIN, TEX, Mesh  # noqa: E402
import atlas  # noqa: E402
import brand  # noqa: E402

# the metres each repeating-free surface chart shows (tex.py)
SHOWS = {'cont': (6.06, 2.59), 'steel': (1.65, 2.2), 'clad': (2.4, 1.2), 'roof': (2.6, 1.4), 'boards': (2.4, 2.17), 'pboards': (2.4, 2.17),
         'slats': (2.6, 2.5), 'ply': (1.22, 1.22), 'block': (0.46, 0.32), 'plank': (2.4, 0.36), 'planks': (2.6, 0.6), 'rusty': (2.4, 0.267), 'alu': (1.6, 0.213)}
PAINTED = ('cont', 'steel', 'clad', 'pboards')


def face(o, turn=0, right=None, up=(0, 1, 0)):
    """a wall's face: turn 0 looks to -Z (the front), 90 to +X's opposite... : the way it looks, degrees from the front,
    anticlockwise from above (90 looks to -X, 180 to +Z, 270 to +X)"""
    if right is None:
        t = math.radians(turn)
        n = np.array([-math.sin(t), 0, -math.cos(t)])
        right = np.cross((0, 1, 0), n)
    return np.array(o, float), np.array(right, float), np.array(up, float)


def top(o, right=(-1, 0, 0), up=(0, 0, 1)):
    """looking up (read from the front: its right is the customer's right, its up is away)"""
    return np.array(o, float), np.array(right, float), np.array(up, float)


def under(o):
    return np.array(o, float), np.array((1., 0, 0)), np.array((0, 0, 1.))


def part(chart, w, h, x=0.0, y=0.0, flip=False):
    """the piece of a chart a w x h panel wears at its true size, from x metres along and y up from its foot (a panel wider
    than the chart takes the whole of it)"""
    cw, ch = SHOWS[chart]
    u0, u1 = (x / cw, (x + w) / cw) if x + w <= cw else (max(0, 1 - w / cw), 1) if w <= cw else (0, 1)
    v1, v0 = (1 - y / ch, 1 - (y + h) / ch) if y + h <= ch else (min(1, h / ch), 0) if h <= ch else (1, 0)
    return (u1, v0, u0, v1) if flip else (u0, v0, u1, v1)


class B(Mesh):
    lo = False

    def put(self, f, pts, uv=None, idx=(0, 1, 2, 0, 2, 3), z=0.0, **k):
        o, r, u = f
        n = np.cross(r, u)
        P = [o + r * a + u * b + n * z for a, b in pts]
        return self.add(P, np.tile(n / np.linalg.norm(n), (len(P), 1)), uv, list(idx), **k)

    def rect(self, f, x0, y0, x1, y1, chart=None, p=None, z=0.0, holes=(), turn=False, **k):
        """a panel; `p` the part of the chart it wears (else by its size), `holes` (x0, y0, x1, y1) cut out of it"""
        if chart:
            p = p or ((0, 0, 1, 1) if chart not in SHOWS else part(chart, x1 - x0, y1 - y0))
            U = atlas.uv(chart, p)
            k = dict(dict(layer=atlas.layer(chart), kind=TEX), **k)
            k.setdefault('paint', 1 if chart in PAINTED else 0)

        def uv(x, y):
            a, b = (x - x0) / (x1 - x0), (y1 - y) / (y1 - y0)
            if turn:
                a, b = b, 1 - a
            return (U[0] + (U[2] - U[0]) * a, U[1] + (U[3] - U[1]) * b)
        xs = sorted({x0, x1, *(h[0] for h in holes), *(h[2] for h in holes)})
        for a, b in zip(xs, xs[1:]):
            m = (a + b) / 2
            at, ys = y0, sorted((h[1], h[3]) for h in holes if h[0] < m < h[2])
            for c, d in ys + [(y1, y1)]:
                if c > at + 1e-6:
                    q = [(a, at), (b, at), (b, c), (a, c)]
                    self.put(f, q, [uv(*s) for s in q] if chart else None, z=z, **k)
                at = d
        return self

    def slab(self, f, x0, y0, x1, y1, z0, z1, chart=None, p=None, edge=None, back=True, skip='', **k):
        """a board on a face, from z0 to z1 out of it: its front worn, its edges plain (`edge` their colour)"""
        self.rect(f, x0, y0, x1, y1, chart, p, z=z1, **k)
        o, r, u = f
        n = np.cross(r, u)
        e = dict(kind=PLAIN, colour=edge or k.get('colour', '#808080'), gloss=k.get('gloss', 60), occ=k.get('occ', 255), paint=k.get('paint', (1 if chart in PAINTED else 0)) if not edge else 0)
        E = lambda a, b, dd: self.add([o + r * a[0] + u * a[1] + n * z1, o + r * b[0] + u * b[1] + n * z1, o + r * b[0] + u * b[1] + n * z0, o + r * a[0] + u * a[1] + n * z0][::-1],
                                      np.tile(dd, (4, 1)), None, [0, 1, 2, 0, 2, 3], **e)
        if 'b' not in skip:
            E((x0, y0), (x1, y0), -u)
        if 'r' not in skip:
            E((x1, y0), (x1, y1), r)
        if 't' not in skip:
            E((x1, y1), (x0, y1), u)
        if 'l' not in skip:
            E((x0, y1), (x0, y0), -r)
        if back:
            g = (o, -r, u)
            kk = dict(k)
            self.rect(g, -x1, y0, -x0, y1, chart, p, z=-z0, **kk)
        return self

    def frame(self, f, x0, y0, x1, y1, w, z0, z1, chart=None, inner=True, **k):
        """a flat bar frame round an opening (x0.. the opening's edges), w wide, standing from z0 to z1"""
        k.setdefault('kind', PLAIN)
        for a, b, c, d in ((x0 - w, y0 - w, x1 + w, y0), (x0 - w, y1, x1 + w, y1 + w), (x0 - w, y0, x0, y1), (x1, y0, x1 + w, y1)):
            self.rect(f, a, b, c, d, z=z1, **k)
        o, r, u = f
        n = np.cross(r, u)

        def E(a, b, dd):
            self.add([o + r * a[0] + u * a[1] + n * z0, o + r * b[0] + u * b[1] + n * z0, o + r * b[0] + u * b[1] + n * z1, o + r * a[0] + u * a[1] + n * z1], np.tile(dd, (4, 1)), None, [0, 1, 2, 0, 2, 3], **k)
        X0, Y0, X1, Y1 = x0 - w, y0 - w, x1 + w, y1 + w
        E((X0, Y0), (X1, Y0), -u), E((X1, Y0), (X1, Y1), r), E((X1, Y1), (X0, Y1), u), E((X0, Y1), (X0, Y0), -r)
        if inner:
            E((x1, y0), (x0, y0), u), E((x1, y1), (x1, y0), -r), E((x0, y1), (x1, y1), -u), E((x0, y0), (x0, y1), r)
        return self

    def grille(self, f, x0, y0, x1, y1, nx, ny, z, w=0.008, hand=None, both=False, **k):
        """flat bars across an opening; `hand` (x0, y0, x1, y1) left open with a frame round it"""
        k = dict(dict(kind=PLAIN, colour='#c9cdcc', gloss=120), **k)
        faces = [(f, 1)] + ([((f[0], -f[1], f[2]), -1)] if both else [])
        for g, s in faces:
            R = lambda a, b, c, d: self.rect(g, *((a, b, c, d) if s > 0 else (-c, b, -a, d)), z=z * s, **k)
            for i in range(1, nx):
                x = x0 + (x1 - x0) * i / nx
                if hand and hand[0] < x < hand[2]:
                    if hand[1] > y0 + 0.01:
                        R(x - w / 2, y0, x + w / 2, hand[1])
                    R(x - w / 2, hand[3], x + w / 2, y1)
                else:
                    R(x - w / 2, y0, x + w / 2, y1)
            for j in range(1, ny):
                y = y0 + (y1 - y0) * j / ny
                if hand and hand[1] < y < hand[3]:
                    R(x0, y - w / 2, hand[0], y + w / 2)
                    R(hand[2], y - w / 2, x1, y + w / 2)
                else:
                    R(x0, y - w / 2, x1, y + w / 2)
            if hand:
                a, b, c, d = hand
                for q in ((a - w, b - w, c + w, b), (a - w, d, c + w, d + w), (a - w, b, a, d), (c, b, c + w, d)):
                    R(*q)
        return self

    def shapes(self, f, sh, x, y, h, z=0.0, deep=0.0, side=None, flip=False, **k):
        """outlines (brand.py, lettering.py) laid on a face, a capital h high with its foot's left at x, y; `deep` the
        letters' thickness below z, their sides in `side` (colour, paint)"""
        P, T = brand.triangles(sh)
        self.put(f, [(x + a * h, y + b * h) for a, b in P], None, T.reshape(-1), z=z, **k)
        if deep:
            o, r, u = f
            n = np.cross(r, u)
            kk = dict(k, colour=side[0], paint=side[1], kind=PLAIN) if side else k
            pos, nrm, idx = [], [], []
            for ring, holes in sh:
                for q in [ring]:
                    q = [(x + a * h, y + b * h) for a, b in q]
                    for (a, b), (c, d) in zip(q, q[1:] + q[:1]):
                        e = r * (c - a) + u * (d - b)
                        l = np.linalg.norm(e)
                        if l < 1e-6:
                            continue
                        j = len(pos)
                        A, C = o + r * a + u * b, o + r * c + u * d
                        pos += [A + n * (z - deep), C + n * (z - deep), C + n * z, A + n * z]
                        nrm += [np.cross(e / l, n)] * 4
                        idx += [j, j + 1, j + 2, j, j + 2, j + 3]
            self.add(pos, nrm, None, idx, **kk)
        return self

    def moca(self, f, cx, y, h, z=0.006, glow=False, stacked=False, ink=2, mark=True):
        """the mark and the word, h a capital's height, centred on cx"""
        word, w = brand.word(7 if self.lo else 16)
        cow = brand.cowrie(5 if self.lo else 10, 0 if self.lo else 4)
        kw = dict(kind=GLOW if glow else PLAIN, gloss=110)
        if not mark:
            x = cx - w * h / 2
        elif stacked:
            self.shapes(f, cow, cx, y + h * 1.95, h * 1.25, z=z, colour='#ffffff', paint=3, **kw)
            x = cx - w * h / 2
        else:
            x = cx - (w + 0.98) * h / 2
            self.shapes(f, cow, x + 0.40 * h, y + 0.5 * h, h, z=z, colour='#ffffff', paint=3, **kw)
            x += 0.98 * h
        return self.shapes(f, word, x, y, h, z=z, colour='#ffffff', paint=ink, **kw)

    def bar(self, a, b, r=0.012, **k):
        return self.tube(a, b, r, sides=3 if self.lo else 4, **dict(dict(kind=PLAIN, colour='#8d9092', gloss=110), **k))

    def blocks(self, pts, h=0.2):
        for i, (x, z) in enumerate(pts):
            f = {s: atlas.uv('block', part('block', 0.44 if s in 'zZ' else 0.2, h, 0.01, 0, i % 2 == 1)) for s in 'xXzZY'}
            self.box((x, h / 2, z), (0.44, h, 0.2), skip='yY', uv=f, layer=atlas.layer('block'), kind=TEX, occ=190)
        return self

    def dish(self, f, cx, cy, d, i, z=0.012):
        """a round food sticker on a board"""
        n = 8 if self.lo else 16
        U = atlas.uv(f'dish{i}')
        ring = [(math.cos(2 * math.pi * e / n), math.sin(2 * math.pi * e / n)) for e in range(n)]
        uv = [((U[0] + U[2]) / 2 + a * (U[2] - U[0]) * 0.49, (U[1] + U[3]) / 2 - b * (U[3] - U[1]) * 0.49) for a, b in ring]
        idx = [x for e in range(1, n - 1) for x in (0, e, e + 1)]
        self.put(f, [(cx + a * d / 2, cy + b * d / 2) for a, b in ring], uv, idx, z=z, layer=atlas.layer('dish0'), kind=TEX)
        if not self.lo:
            o, r, u = f
            nn = np.cross(r, u)
            pos, nrm, idx = [], [], []
            for e in range(n):
                (a, b), (c, g) = ring[e], ring[(e + 1) % n]
                P, Q = o + r * (cx + a * d / 2) + u * (cy + b * d / 2), o + r * (cx + c * d / 2) + u * (cy + g * d / 2)
                j = len(pos)
                pos += [P, Q, Q + nn * z, P + nn * z]
                nrm += [r * a + u * b, r * c + u * g, r * c + u * g, r * a + u * b]
                idx += [j, j + 1, j + 2, j, j + 2, j + 3]
            self.add(pos, nrm, None, idx, kind=PLAIN, colour='#2a2622', gloss=70)
        return self

    def bed(self, x0, z0, x1, z1, y, chart, kind=BED, p=(0, 0, 1, 1), **k):
        """a flat top of food, its picture in true size where it may"""
        return self.rect(top((0, y, 0)), -x1, z0, -x0, z1, chart, p, kind=kind, **k)

    def bedround(self, cx, cz, r, y, chart, heap=0.0, n=14, scale=1.0, colour='#ffffff'):
        """a pot's top: a disc, or a low heap"""
        n = 7 if self.lo else n
        U = atlas.uv(chart)
        s = min(1.0, scale) * 0.5
        rings = [(0.0, heap), (0.6, heap * 0.72), (1.0, 0.0)] if heap and not self.lo else [(0.0, heap), (1.0, 0.0)]
        pos, nrm, uv, idx = [(cx, y + heap, cz)], [(0, 1, 0)], [((U[0] + U[2]) / 2, (U[1] + U[3]) / 2)], []
        for q, (a, hh) in enumerate(rings[1:]):
            for e in range(n):
                t = 2 * math.pi * e / n
                c, si = math.cos(t), math.sin(t)
                pos.append((cx + r * a * c, y + hh, cz + r * a * si))
                sl = heap / r * 1.1 * a
                l = math.hypot(1, sl)
                nrm.append((c * sl / l, 1 / l, si * sl / l))
                uv.append(((U[0] + U[2]) / 2 - c * s * a * (U[2] - U[0]), (U[1] + U[3]) / 2 - si * s * a * (U[3] - U[1])))
            b, pb = 1 + q * n, 1 + (q - 1) * n
            for e in range(n):
                f = (e + 1) % n
                idx += [0, b + f, b + e] if q == 0 else [pb + e, pb + f, b + f, pb + e, b + f, b + e]
        return self.add(pos, nrm, uv, idx, layer=atlas.layer(chart), kind=BED if not heap else TEX, colour=colour)

    def spun(self, prof, n, mid=(0, 0, 0), chart='alu', p=(0, 0, 1, 1), **k):
        """a turned thing in a chart's metal, the chart once round it"""
        return self.lathe(prof, n, mid, uv=atlas.uv(chart, p), layer=atlas.layer(chart), kind=TEX, **k)

    def at(self, f, x, y, z=0.0):
        o, r, u = f
        return o + r * x + u * y + np.cross(r, u) * z

    def flat(self, c, uv=None, **k):
        """four (or three) corners anticlockwise from outside, `uv` one each"""
        c = np.asarray(c, float)
        n = np.cross(c[1] - c[0], c[-1] - c[0])
        n /= np.linalg.norm(n)
        return self.add(c, np.tile(n, (len(c), 1)), uv, [0, 1, 2, 0, 2, 3][:3 * (len(c) - 2)], **k)

    def profile(self, f, x0, x1, pts, chart=None, off=0.0, flip=False, caps='', **k):
        """a wall whose section is `pts` (height, out) from the foot up, from x0 to x1 along the face; `caps` l, r its ends"""
        if chart:
            U = atlas.uv(chart, part(chart, x1 - x0, SHOWS[chart][1], off, 0, flip))
            hh = SHOWS[chart][1]
            V = lambda y: U[3] + (U[1] - U[3]) * min(1, max(0, y / hh))
            k = dict(dict(layer=atlas.layer(chart), kind=TEX, paint=1 if chart in PAINTED else 0), **k)
        for (ya, za), (yb, zb) in zip(pts, pts[1:]):
            q = [self.at(f, x0, ya, za), self.at(f, x1, ya, za), self.at(f, x1, yb, zb), self.at(f, x0, yb, zb)]
            va, vb = (V(ya), V(yb)) if chart else (0, 0)
            if chart and abs(va - vb) < 0.01:
                vb = va - 0.02
            self.flat(q, [(U[0], va), (U[2], va), (U[2], vb), (U[0], vb)] if chart else None, **k)
        for s, x in (('l', x0), ('r', x1)):
            if s in caps:
                P = [self.at(f, x, y, z) for y, z in pts]
                P = P if s == 'l' else P[::-1]
                o, r, u = f
                kk = {a: b for a, b in k.items() if a not in ('layer',)}
                kk['kind'] = PLAIN
                self.add(P, np.tile(-r if s == 'l' else r, (len(P), 1)), None, [v for e in range(1, len(P) - 1) for v in (0, e, e + 1)], **kk)
        return self

    def corner(self, f, xf, pf, g, xg, pg, chart='steel', u=0.0, **k):
        """the chamfer between a face's right edge and the next one's left, both sections given at the same heights"""
        U = atlas.uv(chart, (u, 0, u + 0.06, 1))
        hh = SHOWS[chart][1]
        k = dict(dict(layer=atlas.layer(chart), kind=TEX, paint=1 if chart in PAINTED else 0), **k)
        for i in range(len(pf) - 1):
            (a, za), (b, zb) = pf[i], pf[i + 1]
            va, vb = (U[3] + (U[1] - U[3]) * min(1, y / hh) for y in (a, b))
            q = [self.at(f, xf, a, za), self.at(g, xg, a, pg[i][1]), self.at(g, xg, b, pg[i + 1][1]), self.at(f, xf, b, zb)]
            if abs(b - a) < 0.15:                      # (a folded edge: plain paint, as the long bands beside it)
                self.flat(q, kind=PLAIN, colour='#d8d8d8' if zb < za else '#c0c0c0', paint=1 if chart in PAINTED else 0, gloss=70)
            else:
                self.flat(q, [(U[0], va), (U[2], va), (U[2], vb - 1e-3), (U[0], vb - 1e-3)], **k)
        return self

    def fan(self, P, n, **k):
        return self.add(P, np.tile(n, (len(P), 1)), None, [v for e in range(1, len(P) - 1) for v in (0, e, e + 1)], **dict(dict(kind=PLAIN), **k))

    def sheetroof(self, x0, z0, x1, z1, y0, y1, p=(0, 0, 1, 1), thick=0.02, edge='#8f9394', below='#6d6a66'):
        """a zinc roof, at y0 along its front (z0) and y1 along its back, seen from both sides"""
        l = math.hypot(z1 - z0, y1 - y0)
        up = np.array((0, (y1 - y0) / l, (z1 - z0) / l))
        f = (np.array((0, y0, z0), float), np.array((-1., 0, 0)), up)
        # (the sheet's waves run down the slope: from back to front)
        self.slab(f, -x1, 0, -x0, l, 0, thick, 'roof', p, edge=edge, back=False)
        g = (f[0], -f[1], up)
        return self.rect(g, x0, 0, x1, l, kind=PLAIN, colour=below, gloss=30, occ=150)
