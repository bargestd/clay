"""The cars, made here: a saloon, a hatchback, a 4x4 and a double-cab pickup, in the trotro's manner (flat panels, crisp
edges, few triangles), each at three levels of detail from one set of measurements, so the outline holds at a swap.
tools/npc/pack_models.py packs them; nothing is read from a file and nothing is random.

    cd pipeline && uv run python ../tools/npc/cars.py            # sheets of every car and level -> docs/screens/citylife/cars

How a car is made
- Its body is a ring of nine points a side (floor, sill, shoulder, belt, roof edge, three across the top) at stations
  along its length, lofted. The ring's heights and the plan's half-width are tables against x: the side view is the
  tables, read off. A pickup's bed is the same ring with its top points taken down inside the rails.
- Wheel arches replace the lower side between two stations: the wing is zipped to the arch's curve, and a dark well
  stands behind it. Windows, screens, lamps and the grille are panels set into blocks of the ring's cells, with a
  frame and (near) a dark seal round sunk glass. Nose and tail are grids across the last ring, bowed in plan.
- Wheels are turned about their axle, their discs in alternate light and dark sectors so that a turn shows. Every
  wheel's vertices are marked with their axle: the near program spins and steers them (src/npc/materials.ts).

Axes as the game has them: +X forward, +Y up, +Z the car's right; wheels rest on y = 0. Parts as the vehicles' shader
reads them: 0 base (its own colour), 1 paint, 2 metal, 3 glass, 5 rubber, 6 plastic, 7 head lamps, 8 tail lamps, 23 a
number plate (near level), 24 paint that is yellow on a taxi (the four wings), 9 the door mirrors' glass (near level);
the cabin behind the glass is tools/npc/cabin.py's."""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

BASE, PAINT, METAL, GLASS, RUBBER, PLASTIC, HEAD, TAIL, PLATE, WING = 0, 1, 2, 3, 5, 6, 7, 8, 23, 24
#: the door mirrors' glass (near level): the game's shader makes it a mirror of the reflection probe (src/npc/vehicleLook.ts)
MIRROR = 9
#: linear base colours (paint is white: the game multiplies in the vehicle's own)
COL = {BASE: (0.33, 0.33, 0.33), PAINT: (1.0, 1.0, 1.0), WING: (1.0, 1.0, 1.0), METAL: (0.5, 0.5, 0.5), GLASS: (0.02, 0.02, 0.02), RUBBER: (0.02, 0.02, 0.02),
       PLASTIC: (0.045, 0.045, 0.045), HEAD: (0.85, 0.86, 0.88), TAIL: (0.36, 0.02, 0.02), PLATE: (0.88, 0.88, 0.84), MIRROR: (0.6, 0.6, 0.6)}
AMBER = (0.80, 0.30, 0.02)
#: the plate's first white tile in the atlas (pack_models.py A_WHITE, A_TILE): u, v, width, height
PLATE_UV = (0.5, 0.8125, 0.25, 0.0625)
# ring points, a side: centre of the floor, floor edge, sill, shoulder, belt, roof edge, two across the top, top centre
P0, F, S, H, B, R, T, U, C = range(9)
#: where the top's inner points lie, as shares of the roof edge's half-width (the nose's and tail's columns too)
UT, UU = 0.6, 0.3


def st(part, col=None, group=0, crease=32.0, wheel=0):
    """a triangle's style: part, linear colour, smoothing group, crease (degrees), wheel (0 none, else its axle + 1)"""
    return (part, tuple(COL[part] if col is None else ((col,) * 3 if isinstance(col, (int, float)) else col)), group, math.cos(math.radians(crease)), wheel)


def tab(table, x):
    """a table of (x, value) read at x"""
    xs = [p[0] for p in table]
    vs = [p[1] for p in table]
    if xs[0] > xs[-1]:
        xs, vs = xs[::-1], vs[::-1]
    return float(np.interp(x, xs, vs))


def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def mul(a, k): return (a[0] * k, a[1] * k, a[2] * k)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
def dist(a, b): return math.sqrt(sum((a[i] - b[i]) ** 2 for i in range(3)))
def mz(p): return (p[0], p[1], -p[2])


def unit(a):
    l = math.sqrt(dot(a, a))
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0.0, 0.0, 0.0)


class Mesh:
    """triangles, each with a style and (the plates) an atlas coordinate a corner"""
    def __init__(self):
        self.T, self.S, self.UV = [], [], []

    def tri(self, a, b, c, style, want=None, uv=None):
        n = cross(sub(b, a), sub(c, a))
        if dot(n, n) < 1e-18:
            return
        if want is not None and dot(n, want) < 0:
            b, c = c, b
            uv = (uv[0], uv[2], uv[1]) if uv else None
        self.T.append((a, b, c))
        self.S.append(style)
        self.UV.append(uv)

    def quad(self, a, b, c, d, style, want=None, uv=None):
        """a, b, c, d round the quad; `want`: a direction its face looks along (else by the order given)"""
        if dist(a, c) <= dist(b, d) + 1e-9:
            self.tri(a, b, c, style, want, (uv[0], uv[1], uv[2]) if uv else None)
            self.tri(a, c, d, style, want, (uv[0], uv[2], uv[3]) if uv else None)
        else:
            self.tri(a, b, d, style, want, (uv[0], uv[1], uv[3]) if uv else None)
            self.tri(b, c, d, style, want, (uv[1], uv[2], uv[3]) if uv else None)

    def box(self, c, half, style):
        """a box about c with half-sizes along x, y, z"""
        for ax in range(3):
            for sgn in (-1.0, 1.0):
                u, v = (ax + 1) % 3, (ax + 2) % 3
                q = []
                for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    p = [c[0], c[1], c[2]]
                    p[ax] += sgn * half[ax]
                    p[u] += du * half[u]
                    p[v] += dv * half[v]
                    q.append(tuple(p))
                want = [0.0, 0.0, 0.0]
                want[ax] = sgn
                self.quad(*q, style, tuple(want))

    def finish(self) -> dict:
        """welded arrays: normals smooth within a group up to its crease, split beyond it"""
        T = np.array(self.T, np.float64)                       # (n, 3, 3)
        fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        fu = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-18)
        key = np.round(T * 20000).astype(np.int64)
        at: dict = {}
        for t in range(len(T)):
            for k in range(3):
                at.setdefault(tuple(key[t, k]), []).append(t)
        ids: dict = {}
        P, N, part, col, uv, wheel, tri = [], [], [], [], [], [], []
        for t in range(len(T)):
            s = self.S[t]
            out = []
            for k in range(3):
                near = [j for j in at[tuple(key[t, k])] if self.S[j][2] == s[2] and fu[j] @ fu[t] >= s[3] - 1e-9]
                n = fn[near].sum(0)
                n = n / max(np.linalg.norm(n), 1e-18)
                w = self.UV[t][k] if self.UV[t] else (0.0, 0.0)
                kk = (tuple(key[t, k]), tuple(np.round(n * 500).astype(int)), s[0], tuple(round(c, 4) for c in s[1]), (round(w[0], 5), round(w[1], 5)), s[4])
                i = ids.get(kk)
                if i is None:
                    i = ids[kk] = len(P)
                    P.append(T[t, k]); N.append(n); part.append(s[0]); col.append(s[1]); uv.append(w); wheel.append(s[4])
                out.append(i)
            tri.append(out)
        return {"p": np.array(P, np.float32), "n": np.array(N, np.float32), "part": np.array(part, np.uint8), "col": np.array(col, np.float32),
                "uv": np.array(uv, np.float32), "wheel": np.array(wheel, np.uint8), "tri": np.array(tri, np.int64)}


# ------------------------------------------------------------------------------------------------------------ the cars
# Tables are (x, value), nose to tail. `plan`: half-width; `bot`: the underside; `sill`: the bumper's top at each end
# and the rocker's crease between the wheels; `sh`: the shoulder; `belt`: the bonnet's and boot's edge and the foot of
# the glass; `top`: the outline down the middle. `gh`: where the glass house stands (cowl, front of the roof, its rear,
# the deck). `glass`: the side windows, each (front x, rear x); what lies between them is pillar.
SEDAN = dict(
    name="sedan", bow=(0.075, 0.065), W_roof=0.705, axf=1.36, axr=-1.24, r=0.31, tw=0.195, arch=0.385, track=0.745,
    plan=[(2.15, 0.745), (2.02, 0.828), (1.70, 0.85), (-1.75, 0.85), (-2.04, 0.822), (-2.16, 0.755)],
    bot=[(2.15, 0.25), (1.75, 0.20), (-1.65, 0.20), (-2.16, 0.27)],
    sill=[(2.15, 0.50), (1.729, 0.50), (0.991, 0.33), (-0.871, 0.33), (-1.609, 0.52), (-2.16, 0.52)],
    sh=[(2.15, 0.725), (0.93, 0.80), (-1.45, 0.83), (-2.16, 0.82)],
    belt=[(2.15, 0.752), (2.02, 0.782), (0.93, 0.93), (-1.45, 0.96), (-2.04, 0.948), (-2.16, 0.905)],
    top=[(2.15, 0.762), (2.02, 0.80), (0.93, 0.955), (0.36, 1.43), (-0.25, 1.45), (-0.80, 1.425), (-1.45, 0.985), (-2.04, 0.968), (-2.16, 0.918)],
    gh=(0.93, 0.36, -0.80, -1.45), glass=[(0.93, -0.20), (-0.27, -0.80)], extra=[2.02, -2.04],
    bumper=PAINT, rocker=PAINT, door=(0.93, -0.80))
HATCH = dict(
    name="hatch", bow=(0.07, 0.04), W_roof=0.69, axf=1.16, axr=-1.22, r=0.29, tw=0.18, arch=0.36, track=0.72,
    plan=[(1.83, 0.715), (1.71, 0.797), (1.45, 0.82), (-1.60, 0.82), (-1.74, 0.80), (-1.86, 0.74)],
    bot=[(1.83, 0.24), (1.50, 0.19), (-1.55, 0.19), (-1.86, 0.26)],
    sill=[(1.83, 0.50), (1.506, 0.50), (0.814, 0.32), (-0.874, 0.32), (-1.566, 0.52), (-1.86, 0.52)],
    sh=[(1.83, 0.74), (0.74, 0.82), (-1.86, 0.89)],
    belt=[(1.83, 0.768), (1.71, 0.80), (0.74, 0.95), (-1.74, 1.01), (-1.86, 0.99)],
    top=[(1.83, 0.778), (1.71, 0.82), (0.74, 0.975), (0.22, 1.465), (-0.50, 1.50), (-1.27, 1.475), (-1.74, 1.03), (-1.86, 1.01)],
    gh=(0.74, 0.22, -1.27, -1.74), glass=[(0.74, -0.30), (-0.37, -1.02)], extra=[1.71],
    bumper=PAINT, rocker=PAINT, door=(0.74, -1.02))
SUV = dict(
    name="suv", bow=(0.09, 0.04), W_roof=0.785, axf=1.42, axr=-1.33, r=0.365, tw=0.235, arch=0.445, track=0.795,
    plan=[(2.22, 0.80), (2.08, 0.895), (1.80, 0.92), (-1.95, 0.92), (-2.10, 0.905), (-2.27, 0.845)],
    bot=[(2.22, 0.34), (1.86, 0.27), (-1.77, 0.27), (-2.27, 0.36)],
    sill=[(2.22, 0.62), (1.855, 0.62), (0.985, 0.42), (-0.895, 0.42), (-1.765, 0.64), (-2.27, 0.64)],
    sh=[(2.22, 0.93), (0.92, 1.00), (-2.27, 1.04)],
    belt=[(2.22, 0.962), (2.08, 1.0), (0.92, 1.12), (-2.10, 1.15), (-2.27, 1.14)],
    top=[(2.22, 0.975), (2.08, 1.03), (0.92, 1.15), (0.42, 1.70), (-0.60, 1.74), (-1.86, 1.72), (-2.10, 1.17), (-2.27, 1.16)],
    gh=(0.92, 0.42, -1.86, -2.10), glass=[(0.92, -0.18), (-0.26, -1.03), (-1.11, -1.86)], extra=[2.08],
    bumper=PLASTIC, rocker=PLASTIC, door=(0.92, -1.03), rails=True)
PICKUP = dict(
    name="pickup", bow=(0.09, 0.02), W_roof=0.775, axf=1.75, axr=-1.33, r=0.37, tw=0.235, arch=0.45, track=0.78,
    plan=[(2.56, 0.78), (2.42, 0.875), (2.15, 0.90), (-2.50, 0.90), (-2.63, 0.888)],
    bot=[(2.56, 0.36), (2.19, 0.28), (-1.77, 0.28), (-2.63, 0.40)],
    sill=[(2.56, 0.64), (2.191, 0.64), (1.309, 0.44), (-0.889, 0.44), (-1.771, 0.60), (-2.63, 0.60)],
    sh=[(2.56, 0.95), (1.22, 1.02), (-2.63, 1.02)],
    belt=[(2.56, 0.982), (2.42, 1.02), (1.22, 1.13), (-0.52, 1.14), (-0.60, 1.07), (-2.63, 1.07)],
    top=[(2.56, 0.995), (2.42, 1.045), (1.22, 1.16), (0.76, 1.72), (0.10, 1.76), (-0.44, 1.74), (-0.52, 1.165), (-0.60, 1.12), (-2.63, 1.12)],
    gh=(1.22, 0.76, -0.44, -0.52), glass=[(1.22, 0.22), (0.15, -0.30)], extra=[2.42],
    bed=(-0.60, -2.585, 1.12, 0.84), bumper=PLASTIC, rocker=PAINT, rear_bumper=METAL, door=(1.22, -0.30))
SPECS = {"sedan": SEDAN, "hatch": HATCH, "suv": SUV, "pickup": PICKUP}


class Car:
    def __init__(self, sp: dict, level: int):
        self.sp, self.L = sp, level
        self.nose, self.tail = sp["plan"][0][0], sp["plan"][-1][0]
        self.m = Mesh()
        # the arches: where each meets the underside
        self.arch = []
        for ax in (sp["axf"], sp["axr"]):
            dx = math.sqrt(sp["arch"] ** 2 - (sp["r"] - tab(sp["bot"], ax)) ** 2)
            self.arch.append((ax + dx, ax - dx, ax))
        xs = {self.nose, self.tail, *sp["gh"]}
        if level < 2:
            xs |= {a for ar in self.arch for a in ar[:2]} | set(sp["extra"])
            xs |= {x for g in sp["glass"] for x in g}
        if "bed" in sp:
            xs |= {sp["bed"][0], sp["bed"][1]}
        self.xs = sorted(xs, reverse=True)
        self.rings = [self.ring(x) for x in self.xs]
        self.ix = {round(x, 4): i for i, x in enumerate(self.xs)}

    # ---- the ring
    def in_bed(self, x):
        return "bed" in self.sp and x <= self.sp["bed"][0] + 1e-6

    def ring(self, x):
        """the right side's nine points at x"""
        sp = self.sp
        yp = tab(sp["plan"], x)
        bot, belt, top = tab(sp["bot"], x), tab(sp["belt"], x), tab(sp["top"], x)
        cowl, rf, rr, deck = sp["gh"]
        g = 0.0 if x >= cowl or x <= deck else min(1.0, (cowl - x) / (cowl - rf), (x - deck) / (rr - deck))
        zb = yp - 0.012
        bump = x >= self.arch[0][0] - 1e-6 or x <= self.arch[1][1] + 1e-6           # ahead of the front wheels, behind the rear ones
        # (the bumper's face stands 22 mm ahead of the lamps above it: its corners with it, or a slit shows at each)
        xb = x + (0.022 if abs(x - self.nose) < 1e-6 else -0.022 if abs(x - self.tail) < 1e-6 else 0.0)
        pts = [(x, bot, 0.0), (xb, bot, yp - (0.02 if bump else 0.05)), (xb, tab(sp["sill"], x), yp + (0.01 if bump else -0.008)), (x, tab(sp["sh"], x), yp), (x, belt, zb)]
        if self.L == 2:
            pts[H] = pts[B]                                    # far: the side is one plane from sill to belt
        if self.in_bed(x):
            _, x1, rail, floor = sp["bed"]
            inner = yp - 0.085
            up = rail if x < x1 - 1e-6 else rail                         # (the tailgate's own top)
            fl = floor if x > self.tail + 1e-6 else rail                   # the last ring closes the bed
            return pts + [(x, up, yp - 0.02), (x, up, inner), (x, fl, inner), (x, fl, 0.0)]
        zr = (zb - 0.02) + (sp["W_roof"] - (zb - 0.02)) * g
        yr = belt + (top - 0.035 - belt) * g
        # the nose and the tail bow forward in plan: their top points with them
        bow = 0.0
        if abs(x - self.nose) < 1e-6:
            bow = sp["bow"][0]
        elif abs(x - self.tail) < 1e-6:
            bow = -sp["bow"][1]
        t_ = (x + bow * (1 - UT ** 2), top - 0.011 * (0.4 + 0.6 * g), zr * UT)
        return pts + [(x, yr, zr), t_, t_ if self.L == 2 else (x + bow * (1 - UU ** 2), top - 0.003, zr * UU), (x + bow, top, 0.0)]

    def side_lat(self, x, y):
        """the body side's lateral place at x and height y (between the floor's edge and the shoulder)"""
        r = self.ring(x)
        for a, b in ((r[F], r[S]), (r[S], r[H])):
            if y <= b[1] or b is r[H]:
                t = 0.0 if b[1] - a[1] < 1e-6 else min(max((y - a[1]) / (b[1] - a[1]), 0.0), 1.0)
                return a[2] + (b[2] - a[2]) * t
        return r[H][2]

    # ---- panels
    def inset(self, G, margins, want, st_frame, st_fill, st_seal=None, seal=0.014, recess=0.009, fill_uv=None):
        """a pane set into a block of cells. G: rows of points (a row runs across, rows go up); margins (left, right,
        bottom, top) in metres. Near: a frame, a dark seal sunk round the pane, the pane; else a frame and the pane."""
        nr, nc = len(G), len(G[0])
        lens = lambda pts: [0.0] + list(np.cumsum([dist(pts[k], pts[k + 1]) for k in range(len(pts) - 1)]))
        ls = np.mean([lens(row) for row in G], 0)
        lt = np.mean([lens([G[r][c] for r in range(nr)]) for c in range(nc)], 0)
        Ls, Lt = max(ls[-1], 1e-6), max(lt[-1], 1e-6)
        s = [v / Ls for v in ls]
        t = [v / Lt for v in lt]

        def sample(ss, tt):
            c = min(max(int(np.searchsorted(s, ss, "right")) - 1, 0), nc - 2)
            r = min(max(int(np.searchsorted(t, tt, "right")) - 1, 0), nr - 2)
            fs = (ss - s[c]) / max(s[c + 1] - s[c], 1e-9)
            ft = (tt - t[r]) / max(t[r + 1] - t[r], 1e-9)
            return lerp(lerp(G[r][c], G[r][c + 1], fs), lerp(G[r + 1][c], G[r + 1][c + 1], fs), ft)

        nrm = np.zeros(3)
        for i in range(nr - 1):
            for j in range(nc - 1):
                nrm += np.cross(np.subtract(G[i][j + 1], G[i][j]), np.subtract(G[i + 1][j], G[i][j])) + np.cross(np.subtract(G[i + 1][j], G[i + 1][j + 1]), np.subtract(G[i][j + 1], G[i + 1][j + 1]))
        nrm = unit(tuple(nrm))
        nrm = nrm if dot(nrm, want) >= 0 else mul(nrm, -1.0)

        def grid(extra, sink):
            ml, mr, mb, mt = [(v + extra) for v in margins]
            a, b, c, d = ml / Ls, mr / Ls, mb / Lt, mt / Lt
            k = min(1.0, 0.92 / max(a + b, 1e-9), 0.92 / max(c + d, 1e-9))            # never inside out
            a, b, c, d = a * k, b * k, c * k, d * k
            return [[add(sample(a + (1 - a - b) * s[j], c + (1 - c - d) * t[i]), mul(nrm, -sink)) for j in range(nc)] for i in range(nr)]

        def loop(Q):
            return [Q[0][j] for j in range(nc)] + [Q[i][nc - 1] for i in range(1, nr)] + [Q[nr - 1][j] for j in range(nc - 2, -1, -1)] + [Q[i][0] for i in range(nr - 2, 0, -1)]

        def ringed(A, Bq, style):
            la, lb = loop(A), loop(Bq)
            for k in range(len(la)):
                j = (k + 1) % len(la)
                self.m.quad(la[k], la[j], lb[j], lb[k], style, want)

        I = grid(0.0, 0.0)
        ringed(G, I, st_frame)
        if st_seal is not None and self.L == 0:
            J = grid(seal, recess)
            ringed(I, J, st_seal)
            I = J
        for i in range(nr - 1):
            for j in range(nc - 1):
                self.m.quad(I[i][j], I[i][j + 1], I[i + 1][j + 1], I[i + 1][j], st_fill, want)

    # ---- the whole car
    def build(self) -> Mesh:
        sp, m, L = self.sp, self.m, self.L
        paint = st(PAINT, group=1)
        wing = st(WING, group=1)
        dark = st(PLASTIC, group=2)
        glass = st(GLASS, group=3, crease=20)
        seal = st(PLASTIC, 0.02, group=4)
        cowl, rf, rr, deck = sp["gh"]
        n = len(self.xs)
        skip = set()                                              # (station interval, band, side) not lofted plainly
        i_of = lambda x: self.ix[round(x, 4)]
        # ---- wheel arches (near and middle): the wing zipped to the arch, a lip, a dark well
        if L < 2:
            for k, (xa, xb, ax) in enumerate(self.arch):
                ia, ib = i_of(xa), i_of(xb)
                for i in range(ia, ib):
                    for band in (1, 2):
                        skip.add((i, band))
                self.arch_side(ia, ib, ax, wing, dark)
        # ---- side windows: blocks of the glass house's side
        panes = []
        if L < 2:
            for (x0, x1) in sp["glass"]:
                panes.append((i_of(x0), i_of(x1)))
                for i in range(i_of(x0), i_of(x1)):
                    skip.add((i, 4))
        # ---- the screens: the top between cowl and roof, and between roof and deck
        screens = [(i_of(cowl), i_of(rf), (0.5, 0.85, 0.0), (0.055, 0.055, 0.035, 0.045)), (i_of(rr), i_of(deck), (-0.5, 0.85, 0.0), (0.06, 0.06, 0.045, 0.04))]
        for (i0, i1, _, _) in screens:
            for i in range(i0, i1):
                for band in (5, 6, 7):
                    skip.add((i, band))
        # ---- the loft
        for i in range(n - 1):
            A, Bq = self.rings[i], self.rings[i + 1]
            x_mid = 0.5 * (self.xs[i] + self.xs[i + 1])
            for band in range(8):
                if (i, band) in skip or (L == 2 and band == 0):
                    continue
                style = paint
                if band == 0:
                    style = dark
                elif band == 1:
                    ends = x_mid > self.arch[0][0] or x_mid < self.arch[1][1]
                    style = st(sp["bumper"] if x_mid > 0 or "rear_bumper" not in sp else sp["rear_bumper"], group=5) if ends else st(sp["rocker"], group=1 if sp["rocker"] == PAINT else 5)
                    if style[0] == PAINT:
                        style = paint
                elif band in (2, 3) and (x_mid > sp["door"][0] or x_mid < sp["door"][1]) and not self.in_bed(x_mid):
                    style = wing                                   # a taxi's yellow: ahead of the front doors, behind the rear ones
                elif band == 4 and L == 2 and cowl > x_mid > deck and any(x0 >= x_mid >= x1 for x0, x1 in sp["glass"]):
                    style = glass
                elif band >= 5 and self.in_bed(x_mid) and band >= 6:
                    style = st(PLASTIC, 0.07, group=6)             # the bed's liner
                for sgn in (1, -1):
                    a0, a1, b0, b1 = A[band], A[band + 1], Bq[band], Bq[band + 1]
                    if sgn > 0:
                        m.quad(a0, a1, b1, b0, style)
                    else:
                        m.quad(mz(a1), mz(a0), mz(b0), mz(b1), style)
        # ---- the panes
        for (i0, i1) in panes:
            for sgn in (1, -1):
                f = (lambda p: p) if sgn > 0 else mz
                G = [[f(self.rings[i][B]) for i in range(i0, i1 + 1)], [f(self.rings[i][R]) for i in range(i0, i1 + 1)]]
                self.inset(G, (0.035, 0.03, 0.025, 0.035), (0.0, 0.25, float(sgn)), paint, glass, seal)
        for (i0, i1, want, mg) in screens:
            G = [[self.rings[i][j] for j in (R, T, U, C)] + [mz(self.rings[i][j]) for j in (U, T, R)] for i in range(i0, i1 + 1)]
            if want[0] < 0:
                G = G[::-1]                                        # rows go up the glass
            if L == 2:
                for i in range(len(G) - 1):
                    for j in range(6):
                        m.quad(G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j], glass, want)
            else:
                self.inset(G, mg, want, paint, glass, seal)
        self.cap(0, 1.0)
        self.cap(n - 1, -1.0)
        for k, ax in enumerate((sp["axf"], sp["axr"])):
            for sgn in (1, -1):
                self.wheel(ax, sgn, k + 1)
        if L == 0:
            self.details()
        return m

    def arch_side(self, ia, ib, ax, body, dark):
        sp, m, L = self.sp, self.m, self.L
        Ra, r = sp["arch"], sp["r"]
        nseg = 10 if L == 0 else 5
        bot_a, bot_b = self.rings[ia][F][1], self.rings[ib][F][1]
        t0, t1 = math.asin(max(-1.0, min(1.0, (bot_a - r) / Ra))), math.pi - math.asin(max(-1.0, min(1.0, (bot_b - r) / Ra)))
        deep = sp["track"] - sp["tw"] * 0.5 - 0.07
        for sgn in (1, -1):
            f = (lambda p: p) if sgn > 0 else mz
            outer = [self.rings[ia][F], self.rings[ia][S]] + [self.rings[i][H] for i in range(ia, ib + 1)] + [self.rings[ib][S], self.rings[ib][F]]
            inner = []
            for k in range(nseg + 1):
                a = t0 + (t1 - t0) * k / nseg
                x, y = ax + Ra * math.cos(a), r + Ra * math.sin(a)
                inner.append((x, y, self.side_lat(x, y)))
            inner[0], inner[-1] = outer[0], outer[-1]
            O, I = [f(p) for p in outer], [f(p) for p in inner]
            want = (0.0, 0.0, float(sgn))
            # the wing: at each step the shorter new edge
            i = j = 0
            while i < len(O) - 1 or j < len(I) - 1:
                if j == len(I) - 1 or (i < len(O) - 1 and dist(O[i + 1], I[j]) <= dist(O[i], I[j + 1])):
                    m.tri(O[i], O[i + 1], I[j], body, want)
                    i += 1
                else:
                    m.tri(O[i], I[j + 1], I[j], body, want)
                    j += 1
            # the lip turned in, and the well behind it
            lip = [(p[0], p[1], p[2] - sgn * 0.028) for p in I]
            well = [(p[0], p[1], sgn * deep) for p in I]
            hub = (ax, r, sgn * deep)
            for k in range(nseg):
                mid = lerp(I[k], I[k + 1], 0.5)
                to = (ax - mid[0], r - mid[1], 0.0)
                if L == 0:
                    m.quad(I[k], I[k + 1], lip[k + 1], lip[k], st(PAINT, 0.55, group=7), to)
                    m.quad(lip[k], lip[k + 1], well[k + 1], well[k], st(PLASTIC, 0.012, group=8, crease=60), to)
                else:
                    m.quad(I[k], I[k + 1], well[k + 1], well[k], st(PLASTIC, 0.012, group=8, crease=60), to)
                m.tri(hub, well[k], well[k + 1], st(PLASTIC, 0.01, group=9), want)

    def cap(self, i, fwd):
        """the nose (fwd 1) or the tail (-1): a grid across the last ring, bowed in plan, with its lamps and grille"""
        sp, m, L = self.sp, self.m, self.L
        ring = self.rings[i]
        bow = sp["bow"][0 if fwd > 0 else 1] * fwd
        us = [-1.0, -UT, -UU, 0.0, UU, UT, 1.0] if L < 2 else [-1.0, -UT, UT, 1.0]
        want = (fwd, 0.0, 0.0)

        def pt(level, u):
            p = ring[level]
            return (p[0] + bow * (1 - u * u), p[1], p[2] * u)            # (F and S carry the bumper's step already)

        rows = [[pt(lv, u) for u in us] for lv in (F, S, H, B)]
        # the bonnet's or the boot's own edge above
        if self.in_bed(ring[0][0]):
            top = [pt(R, u) for u in us]
        else:
            tops = {-1.0: mz(ring[R]), -UT: mz(ring[T]), -UU: mz(ring[U]), 0.0: ring[C], UU: ring[U], UT: ring[T], 1.0: ring[R]}
            top = [tops[u] for u in us]
        rows.append(top)
        paint, dark = st(PAINT, group=1), st(PLASTIC, group=2)
        bump = st(sp["bumper"] if fwd > 0 or "rear_bumper" not in sp else sp["rear_bumper"], group=5)
        if bump[0] == PAINT:
            bump = paint
        lamp = st(HEAD if fwd > 0 else TAIL, group=10, crease=20)
        chrome = st(METAL, 0.55, group=11)
        nu = len(us)
        for r in range(4):
            for c in range(nu - 1):
                q = (rows[r][c], rows[r][c + 1], rows[r + 1][c + 1], rows[r + 1][c])
                outer = abs(us[c] + us[c + 1]) > 1.5                       # the two columns at the corners
                centre = abs(us[c] + us[c + 1]) < UU + 0.05 if L < 2 else not outer
                style = paint
                if r == 0:
                    style = bump
                elif r == 1 and outer:
                    if L == 0:
                        G = [[q[0], q[1]], [q[3], q[2]]]
                        self.inset(G, (0.02, 0.02, 0.025, 0.02), want, paint, lamp, st(METAL, 0.45, group=11), seal=0.012, recess=0.006)
                        continue
                    style = lamp
                elif r == 1 and fwd > 0:
                    style = dark                                           # the grille, between the lamps
                if r == 1 and fwd > 0 and not outer and L == 0:
                    continue                                               # (near: one panel, below)
                m.quad(*q, style, want)
        if fwd > 0 and L == 0:
            # the grille: one panel between the lamps, a bright surround, dark within, two bars across it
            c0, c1 = 1, nu - 2
            G = [[rows[1][c] for c in range(c0, c1 + 1)], [rows[2][c] for c in range(c0, c1 + 1)]]
            self.inset(G, (0.03, 0.03, 0.03, 0.025), want, chrome, dark, None)
            for k in (0.36, 0.64):
                a, b = lerp(rows[1][c0], rows[2][c0], k), lerp(rows[1][c1], rows[2][c1], k)
                mid = lerp(lerp(rows[1][3], rows[2][3], k), (0, 0, 0), 0.0)
                for p, q2 in ((a, mid), (mid, b)):
                    lo, hi = (0.0, -0.011, 0.0), (0.0, 0.011, 0.0)
                    off = (0.012 * fwd, 0.0, 0.0)
                    p2, q3 = lerp(p, q2, 0.07 if p is a else 0.0), lerp(p, q2, 1.0 if p is a else 0.93)
                    m.quad(add(add(p2, lo), off), add(add(q3, lo), off), add(add(q3, hi), off), add(add(p2, hi), off), chrome, want)
        # the number plate
        if L < 2:
            row = 0 if fwd > 0 else 1
            zc = 0.5 * (rows[row][3][1] + rows[row + 1][3][1])
            x0 = max(rows[row][3][0] * fwd, rows[row + 1][3][0] * fwd) * fwd + 0.012 * fwd
            hw, hh = 0.22, 0.055
            q = [(x0, zc - hh, hw * fwd), (x0, zc - hh, -hw * fwd), (x0, zc + hh, -hw * fwd), (x0, zc + hh, hw * fwd)]
            u0, v0, du, dv = PLATE_UV
            uv = [(u0, v0 + dv), (u0 + du, v0 + dv), (u0 + du, v0), (u0, v0)] if L == 0 else None
            m.quad(*q, st(PLATE if L == 0 else BASE, COL[PLATE], group=12), want, uv)
        # an amber lamp at each front corner, low
        if fwd > 0 and L == 0:
            for sgn in (1, -1):
                c = 5 if sgn > 0 else 0
                a, b = rows[0][c], rows[0][c + 1]
                a2, b2 = rows[1][c], rows[1][c + 1]
                q = [lerp(lerp(a, a2, 0.62), lerp(b, b2, 0.62), t) for t in (0.2, 0.8)] + [lerp(lerp(a, a2, 0.86), lerp(b, b2, 0.86), t) for t in (0.8, 0.2)]
                q = [add(p, (0.006, 0.0, 0.0)) for p in q]
                m.quad(*q, st(BASE, AMBER, group=13), want)

    def wheel(self, ax, sgn, axle):
        """a tyre and its disc, turned about the axle. Near: a dished wheel of five spokes; middle: a flat one; far: six sides"""
        sp, m, L = self.sp, self.m, self.L
        r, tw, zc = sp["r"], sp["tw"], sp["track"]
        seg = (14, 10, 6)[L]
        rub = st(RUBBER, group=20 + axle, crease=50, wheel=axle)
        met = st(METAL, 0.62, group=30 + axle, crease=25, wheel=axle)
        gap = st(BASE, 0.03, group=30 + axle, crease=25, wheel=axle)
        cap_ = st(RUBBER, 0.012, group=40 + axle, wheel=axle)
        ho = tw * 0.5
        if L == 0:
            prof = [(r, -ho), (r, ho - 0.02), (r * 0.92, ho), (r * 0.66, ho), (r * 0.60, ho - 0.035), (r * 0.17, ho - 0.022), (0.0, ho - 0.016)]
            styles = [rub, rub, rub, met, "spoke", met]
        elif L == 1:
            prof = [(r, -ho), (r, ho), (r * 0.66, ho), (0.0, ho - 0.012)]
            styles = [rub, rub, "spoke"]
        else:
            prof = [(r, -ho), (r, ho + 0.012), (0.0, ho + 0.012)]
            styles = [rub, st(BASE, 0.10, group=30 + axle, wheel=axle)]
        ref = (ax, r, sgn * (zc - 0.4))
        rings = []
        for k in range(seg):
            a = 2 * math.pi * (k + 0.5) / seg
            rings.append([(ax + rad * math.sin(a), r - rad * math.cos(a), sgn * (zc + off)) for rad, off in prof])
        for j in range(len(prof) - 1):
            for k in range(seg):
                A, Bq = rings[k], rings[(k + 1) % seg]
                s_ = styles[j]
                if s_ == "spoke":
                    # five spokes: the light sectors; between them the dark
                    s_ = met if k % 2 == 0 else gap
                mid = lerp(lerp(A[j], A[j + 1], 0.5), lerp(Bq[j], Bq[j + 1], 0.5), 0.5)
                m.quad(A[j], A[j + 1], Bq[j + 1], Bq[j], s_, sub(mid, ref))
        if L < 2:                                                  # its back, closed
            hub = (ax, r, sgn * (zc - ho))
            for k in range(seg):
                m.tri(hub, rings[k][0], rings[(k + 1) % seg][0], cap_, (0.0, 0.0, -float(sgn)))

    def details(self):
        """near only: door mirrors, door handles, roof rails"""
        sp, m = self.sp, self.m
        cowl = sp["gh"][0]
        blk = st(PLASTIC, group=50)
        for sgn in (1, -1):
            x = cowl - 0.10
            rg = self.ring(x)
            zb = rg[B][2]
            m.box((x - 0.02, rg[B][1] + 0.075, sgn * (zb + 0.085)), (0.045, 0.055, 0.075), st(PAINT, group=51))
            # its glass, on the face towards the back, in a dark rim a little inside the housing's edge
            gx, gy, gz = x - 0.0665, rg[B][1] + 0.075, sgn * (zb + 0.085)
            m.quad((gx + 0.0008, gy - 0.052, gz - 0.072), (gx + 0.0008, gy - 0.052, gz + 0.072), (gx + 0.0008, gy + 0.052, gz + 0.072), (gx + 0.0008, gy + 0.052, gz - 0.072),
                   st(PLASTIC, 0.012, group=53), (-1.0, 0.0, 0.0))
            m.quad((gx, gy - 0.046, gz - 0.066), (gx, gy - 0.046, gz + 0.066), (gx, gy + 0.046, gz + 0.066), (gx, gy + 0.046, gz - 0.066), st(MIRROR, group=52), (-1.0, 0.0, 0.0))
            m.box((x - 0.02, rg[B][1] + 0.03, sgn * (zb + 0.02)), (0.03, 0.018, 0.03), blk)
            for (x0, x1) in sp["glass"]:
                xh = x1 + 0.13
                rh = self.ring(xh)
                yh = rh[H][1] + 0.5 * (rh[B][1] - rh[H][1])
                m.box((xh, yh, sgn * (rh[H][2] + 0.004)), (0.075, 0.016, 0.014), blk)
            if sp.get("rails"):
                _, rf, rr, _ = sp["gh"]
                ra, rb = self.ring(rf - 0.12), self.ring(rr + 0.12)
                zr = sp["W_roof"] - 0.07
                m.box((0.5 * (ra[0][0] + rb[0][0]), max(ra[T][1], rb[T][1]) + 0.045, sgn * zr), (0.5 * (ra[0][0] - rb[0][0]), 0.014, 0.018), blk)
                for rk in (ra, rb):
                    m.box((rk[0][0] - 0.03 * (1 if rk is ra else -1), rk[T][1] + 0.018, sgn * zr), (0.03, 0.03, 0.016), blk)


def occlusion(d: dict) -> np.ndarray:
    """how open each vertex is (1 open), against the car itself and the ground it stands on"""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from people import ao
    p, tri = d["p"].astype(np.float64), d["tri"]
    lo, hi = p.min(0), p.max(0)
    g = np.array([[lo[0] - 1.5, 0.0, lo[2] - 1.5], [hi[0] + 1.5, 0.0, lo[2] - 1.5], [hi[0] + 1.5, 0.0, hi[2] + 1.5], [lo[0] - 1.5, 0.0, hi[2] + 1.5]])
    n = len(p)
    mesh = {"p": np.concatenate([p, g]), "n": np.concatenate([d["n"].astype(np.float64), np.tile([0.0, 1.0, 0.0], (4, 1))]),
            "tri": np.concatenate([tri, [[n, n + 2, n + 1], [n, n + 3, n + 2]]])}
    return ao.occlusion(mesh, dirs=96, px=0.022, bias=0.03)[:n]


def build(name: str, level: int, shade: bool = True) -> dict:
    d = Car(SPECS[name], level).build().finish()
    d["ao"] = 0.35 + 0.65 * occlusion(d) if shade else np.ones(len(d["p"]))
    sp = SPECS[name]
    d["wheels"] = {"axles": [sp["axf"], sp["axr"]], "r": sp["r"], "track": sp["track"], "steer": 1}
    return d


def preview(out: Path) -> None:
    from people import preview as pv
    PAINTS = {"sedan": (0.55, 0.56, 0.58), "hatch": (0.50, 0.04, 0.04), "suv": (0.03, 0.035, 0.04), "pickup": (0.80, 0.80, 0.78)}
    out.mkdir(parents=True, exist_ok=True)
    from PIL import Image
    for name in SPECS:
        tiles = []
        for level in (0, 1, 2):
            d = build(name, level)
            col = d["col"].copy()
            col[np.isin(d["part"], (PAINT, WING))] *= np.array(PAINTS[name])
            turn = lambda a: np.stack([-a[:, 2], a[:, 1], a[:, 0]], 1).astype(np.float64)       # (the previews' axes: forward is +z)
            mesh = {"p": turn(d["p"]), "n": turn(d["n"]), "tri": d["tri"], "shade": d["ao"], "reg": d["part"]}
            for yaw, pitch in ((35, 14), (90, 4), (0, 6), (180, 6), (145, 16), (90, 80)):
                g = pv.raster(mesh, pv.view(yaw, pitch), (0, 0.75, 0), 3.4, (1000, 560), extra=col)
                n, cam = g["n"], g["cam"]
                sun = np.array([0.35, 0.75, 0.55]) / np.linalg.norm([0.35, 0.75, 0.55])
                lit = np.clip(n @ sun, 0, 1)[..., None] * 1.25 + (0.35 + 0.25 * n[..., 1:2]) * np.array([0.8, 0.9, 1.1])
                img = g["extra"] * lit * g["shade"][..., None]
                img = np.where(g["hit"][..., None], img / (1 + 0.3 * img), np.array([0.42, 0.55, 0.70]))
                tiles.append(Image.fromarray(np.round(pv.to_srgb(img) * 255).astype(np.uint8)).resize((500, 280), Image.LANCZOS))
            print(f"  {name} level {level}: {len(d['tri'])} triangles, {len(d['p'])} vertices", file=sys.stderr)
        big = []
        d = build(name, 0)
        col = d["col"].copy()
        col[np.isin(d["part"], (PAINT, WING))] *= np.array(PAINTS[name])
        mesh = {"p": turn(d["p"]), "n": turn(d["n"]), "tri": d["tri"], "shade": d["ao"], "reg": d["part"]}
        for yaw, pitch in ((32, 12), (148, 14)):
            g = pv.raster(mesh, pv.view(yaw, pitch), (0, 0.72, 0), 2.6, (2400, 1300), extra=col)
            n = g["n"]
            lit = np.clip(n @ sun, 0, 1)[..., None] * 1.25 + (0.35 + 0.25 * n[..., 1:2]) * np.array([0.8, 0.9, 1.1])
            img = g["extra"] * lit * g["shade"][..., None]
            img = np.where(g["hit"][..., None], img / (1 + 0.3 * img), np.array([0.42, 0.55, 0.70]))
            big.append(Image.fromarray(np.round(pv.to_srgb(img) * 255).astype(np.uint8)).resize((1200, 650), Image.LANCZOS))
        b2 = Image.new("RGB", (2400, 650))
        b2.paste(big[0], (0, 0)); b2.paste(big[1], (1200, 0))
        b2.save(out / f"{name}_near.png")
        sheet = Image.new("RGB", (500 * 6, 280 * 3))
        for k, t in enumerate(tiles):
            sheet.paste(t, (500 * (k % 6), 280 * (k // 6)))
        sheet.save(out / f"{name}.png")


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    preview(Path(__file__).resolve().parents[2] / "docs" / "screens" / "citylife" / "cars")
