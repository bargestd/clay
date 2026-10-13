"""The two vehicles Accra has and the street-life model set lacks: the trotro and the okada with its rider.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/npc/accra_vehicles.py
    ... --python blender/npc/accra_vehicles.py -- --preview=/some/folder     # also render every node, four views each
    ... --python blender/npc/accra_vehicles.py -- --docs                     # also write docs/screens/citylife/models/*.png
    ... -- --check       # also look for triangles that face inward        ... -- --fast     # fewer occlusion rays, for a quick look

Writes public/data/v1/npc/src/accra_vehicles.glb from nothing each run (no assets, no random numbers), then reads the
file back and checks it. tools/npc/pack_models.py packs it into public/data/v1/npc/vehicles.bin.

What is in the file
- Six mesh nodes, one primitive each, no materials, identity transforms:
  `trotro`, `trotro_l1`, `trotro_l2`: a Toyota HiAce H100 kind of minibus, 5.0 x 1.72 x 2.0 m, sliding door on the right.
  `moto`, `moto_l1`, `moto_l2`: a 125 cc commuter motorbike and its rider, 2.0 m long, 0.78 m across the bars.
  Unbranded: no text, badges or marks.
- Axes in the file (glTF): +X forward (the headlamp end), +Y up, +Z the vehicle's right. Wheels rest on y = 0 and the
  box is centred on x and z. Here in Blender that is +X forward, +Z up, +Y the vehicle's LEFT; the exporter turns it.
- Per vertex: POSITION, NORMAL (smooth panels, split at creases), COLOR_0 (linear rgb = base colour, a = ambient
  occlusion, 1 open, 0.35 in the deepest cavity), TEXCOORD_1.x = part id. TEXCOORD_0 is zeros.
- Part ids (src/npc/materials.ts shades by them): 0 base (keeps its colour), 1 paint (white here, the game multiplies in
  the vehicle's colour), 2 metal, 3 glass, 5 rubber, 6 plastic, 7 head lamps, 8 tail lamps, 16 skin, 17 shirt (white
  here, tinted per rider), 18 trousers, 19 helmet.
- Triangle ceilings: 9,000 / 1,500 / 220 for the trotro's three levels, 6,500 / 1,300 / 180 for the okada's.

How it is made
- The three levels of a model come from the same dimensions, so the outline does not change at a swap. The trotro's
  body is a stack of plan rings (a rounded rectangle whose length, width and corner radius follow the side profile);
  a level is a choice of which heights and which columns to keep. Windows, lamps and wheel arches replace blocks of
  that grid on the near level and are flat cells on the others.
- Normals are area-and-angle weighted within a smoothing group and split where faces meet at more than the group's
  crease angle, so flat panels stay flat and fillets carry the highlight.
- Occlusion is ray cast per vertex against the model and the ground.
"""
from __future__ import annotations

import json
import struct
import sys
import tempfile
import time
import zlib
from math import asin, cos, pi, radians, sin, sqrt
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "v1" / "npc" / "src" / "accra_vehicles.glb"
DOCS = ROOT / "docs" / "screens" / "citylife" / "models"
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name: str, default=None):
    for a in ARGS:
        if a == f"--{name}":
            return True
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
    return default


BASE, PAINT, METAL, GLASS, RUBBER, PLASTIC, HEAD, TAIL = 0, 1, 2, 3, 5, 6, 7, 8
SKIN, SHIRT, TROUSERS, HELMET = 16, 17, 18, 19
COL = {BASE: (0.33, 0.33, 0.33), PAINT: (1.0, 1.0, 1.0), METAL: (0.5, 0.5, 0.5), GLASS: (0.02, 0.02, 0.02), RUBBER: (0.02, 0.02, 0.02),
       PLASTIC: (0.05, 0.05, 0.05), HEAD: (0.85, 0.86, 0.88), TAIL: (0.55, 0.03, 0.03), SKIN: (0.20, 0.11, 0.07), SHIRT: (1.0, 1.0, 1.0),
       TROUSERS: (0.05, 0.06, 0.09), HELMET: (0.03, 0.03, 0.035)}
CREAM = (0.80, 0.78, 0.70)
AMBER = (0.80, 0.30, 0.02)
BUDGET = {"trotro": 9000, "trotro_l1": 1500, "trotro_l2": 220, "moto": 6500, "moto_l1": 1300, "moto_l2": 180}
AO_FLOOR = 0.35


# ------------------------------------------------------------------------------------------------ vectors as tuples
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def mul(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def mad(a, b, s): return (a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def length(a): return sqrt(dot(a, a))
def dist2(a, b): return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
def lerp(a, b, t): return a + (b - a) * t
def lerp3(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
def my(p): return (p[0], -p[1], p[2])


def norm(a):
    l = length(a)
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0.0, 0.0, 0.0)


def centroid(pts):
    n = len(pts)
    return (sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n, sum(p[2] for p in pts) / n)


def newell(pts):
    nx = ny = nz = 0.0
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    return (nx, ny, nz)


def dedupe(loop, closed=True):
    out = []
    for p in loop:
        if not out or dist2(out[-1], p) > 1e-9:
            out.append(p)
    if closed and len(out) > 1 and dist2(out[0], out[-1]) <= 1e-9:
        out.pop()
    return out


def fillet(a, p, b, r, n):
    """The corner a-p-b rounded: n + 1 points on the curve from r before p to r after it."""
    s, e = mad(p, norm(sub(a, p)), r), mad(p, norm(sub(b, p)), r)
    out = []
    for k in range(n + 1):
        t = k / n
        out.append(tuple((1 - t) ** 2 * s[i] + 2 * t * (1 - t) * p[i] + t * t * e[i] for i in range(3)))
    return out


def sweep_rings(path, radii, sides, up=(0.0, 0.0, 1.0), phase=0.0):
    """Rings of `sides` points around a path, turning counter-clockwise about the way of travel (so `loft` faces out).
    `radii`: one for all or a list, one per point; each a number or (along `up`, across)."""
    n = len(path)
    tang = []
    for i in range(n):
        if i == 0:
            t = sub(path[1], path[0])
        elif i == n - 1:
            t = sub(path[-1], path[-2])
        else:
            t = add(norm(sub(path[i], path[i - 1])), norm(sub(path[i + 1], path[i])))
        tang.append(norm(t))
    u = up if abs(dot(up, tang[0])) < 0.95 else (1.0, 0.0, 0.0)
    nr = norm(mad(u, tang[0], -dot(u, tang[0])))
    rings = []
    for i in range(n):
        t = tang[i]
        nr = norm(mad(nr, t, -dot(nr, t)))
        b = cross(t, nr)
        r = radii[i] if isinstance(radii, list) else radii
        ra, rb = r if isinstance(r, tuple) else (r, r)
        ring = []
        for j in range(sides):
            a = phase + 2 * pi * j / sides
            ring.append(add(path[i], add(mul(nr, ra * cos(a)), mul(b, rb * sin(a)))))
        rings.append(ring)
    return rings


class Mesh:
    """Triangles with welded positions. A triangle carries a style: part id, colour, smoothing group, crease, occlusion gain."""

    def __init__(self, name: str):
        self.name = name
        self.P: list = []
        self._key: dict = {}
        self.T: list = []
        self.S: list = []
        self._group = 0
        self.st = None
        self.style(PAINT)

    # styles
    def mk(self, part, col=None, group=None, crease=40.0, ao=1.0):
        if group is None:
            self._group += 1
            group = self._group
        if col is None:
            col = COL[part]
        elif isinstance(col, (int, float)):
            col = (float(col),) * 3
        return (part, tuple(col), group, cos(radians(crease)), ao)

    def style(self, part, col=None, group=None, crease=40.0, ao=1.0):
        self.st = self.mk(part, col, group, crease, ao)
        return self.st

    def use(self, st):
        self.st = st

    def _next_group(self) -> int:
        self._group += 1
        return self._group

    def mark(self) -> int:
        return len(self.T)

    # geometry
    def v(self, p) -> int:
        k = (round(p[0] * 20000), round(p[1] * 20000), round(p[2] * 20000))
        i = self._key.get(k)
        if i is None:
            i = len(self.P)
            self._key[k] = i
            self.P.append((float(p[0]), float(p[1]), float(p[2])))
        return i

    def tri(self, a, b, c):
        ia, ib, ic = self.v(a), self.v(b), self.v(c)
        if ia == ib or ib == ic or ia == ic:
            return
        if length(cross(sub(b, a), sub(c, a))) < 1e-9:
            return
        self.T.append((ia, ib, ic))
        self.S.append(self.st)

    def quad(self, a, b, c, d):
        if dist2(a, c) <= dist2(b, d) + 1e-12:
            self.tri(a, b, c)
            self.tri(a, c, d)
        else:
            self.tri(a, b, d)
            self.tri(b, c, d)

    def fan(self, pts, want=None):
        if want is not None and dot(newell(pts), want) < 0:
            pts = pts[::-1]
        for i in range(1, len(pts) - 1):
            self.tri(pts[0], pts[i], pts[i + 1])

    def cap(self, ring, want):
        c = centroid(ring)
        r = ring if dot(newell(ring), want) >= 0 else ring[::-1]
        for i in range(len(r)):
            self.tri(c, r[i], r[(i + 1) % len(r)])

    def loft(self, rings, closed=True):
        for r0, r1 in zip(rings, rings[1:]):
            n = len(r0)
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                self.quad(r0[j], r0[k], r1[k], r1[j])

    def box(self, x0, y0, z0, x1, y1, z1, skip=""):
        x0, x1, y0, y1, z0, z1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)
        c = lambda i, j, k: ((x0, x1)[i], (y0, y1)[j], (z0, z1)[k])
        if "x" not in skip: self.quad(c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0))
        if "X" not in skip: self.quad(c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1))
        if "y" not in skip: self.quad(c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1))
        if "Y" not in skip: self.quad(c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0))
        if "z" not in skip: self.quad(c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0))
        if "Z" not in skip: self.quad(c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1))

    def obox(self, c, a, b, d):
        """A box about c with half-extent vectors a, b, d."""
        i0 = self.mark()
        P = lambda i, j, k: add(c, add(mul(a, i), add(mul(b, j), mul(d, k))))
        for (u, v_, w) in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            for s in (-1, 1):
                q = []
                for (j, k) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    e = [0, 0, 0]
                    e[u], e[v_], e[w] = s, j, k
                    q.append(P(*e))
                self.quad(*q)
        self.outward(i0, c)

    def tube(self, path, radii, sides, caps=(True, True), up=(0.0, 0.0, 1.0), phase=0.0):
        rings = sweep_rings(path, radii, sides, up, phase)
        self.loft(rings)
        wall = self.st
        self.st = wall[:2] + (self._next_group(),) + wall[3:]          # ends never shade into the wall
        if caps[0]: self.cap(rings[0], sub(path[0], path[1]))
        if caps[1]: self.cap(rings[-1], sub(path[-1], path[-2]))
        self.st = wall
        return rings

    def bar(self, p0, p1, w, h, up=(0.0, 0.0, 1.0), caps=(True, True)):
        """A rectangular bar from p0 to p1: h along `up`, w across."""
        return self.tube([p0, p1], (h / sqrt(2), w / sqrt(2)), 4, caps, up, pi / 4)

    def lathe(self, o, axis, ref, profile, seg, styles=None):
        """Turn a profile of (radius, distance along the axis) about an axis; point 0 of each ring lies along `ref`.
        `styles`: one per strip of the profile; None keeps the current one, a pair alternates round the turn."""
        v = cross(axis, ref)
        rings = []
        for i in range(seg):
            a = 2 * pi * i / seg
            ca, sa = cos(a), sin(a)
            rings.append([(o[0] + axis[0] * t + r * (ca * ref[0] + sa * v[0]), o[1] + axis[1] * t + r * (ca * ref[1] + sa * v[1]),
                           o[2] + axis[2] * t + r * (ca * ref[2] + sa * v[2])) for r, t in profile])
        for k in range(len(profile) - 1):
            st = styles[k] if styles else None
            if st is not None and not isinstance(st, list):
                self.use(st)
            for i in range(seg):
                if isinstance(st, list):
                    self.use(st[i % 2])
                A, B = rings[i], rings[(i + 1) % seg]
                self.quad(A[k], A[k + 1], B[k + 1], B[k])
        return rings

    def ellipsoid(self, c, rad, axis, thetas, nlon, ref=(0.0, 1.0, 0.0)):
        """Bands of an ellipsoid between polar angles (degrees from `axis`); returns the rings."""
        a = norm(axis)
        e1 = norm(mad(ref, a, -dot(ref, a)))
        e2 = cross(a, e1)
        rings = []
        for th in thetas:
            t = radians(th)
            ring = []
            for j in range(nlon):
                ph = 2 * pi * (j + 0.5) / nlon
                d = add(mul(a, cos(t)), add(mul(e1, sin(t) * cos(ph)), mul(e2, sin(t) * sin(ph))))
                ring.append((c[0] + rad[0] * d[0], c[1] + rad[1] * d[1], c[2] + rad[2] * d[2]))
            rings.append(ring)
        i0 = self.mark()
        self.loft(rings)
        self.outward(i0, c)
        return rings

    # orientation and copies
    def flip(self, i0, i1=None):
        for i in range(i0, len(self.T) if i1 is None else i1):
            a, b, c = self.T[i]
            self.T[i] = (a, c, b)

    def orient(self, i0):
        """Turn a closed (or nearly closed) piece so its faces look out: positive volume."""
        ids = {j for t in self.T[i0:] for j in t}
        if not ids:
            return
        c = centroid([self.P[j] for j in ids])
        vol = 0.0
        for a, b, d in self.T[i0:]:
            vol += dot(sub(self.P[a], c), cross(sub(self.P[b], c), sub(self.P[d], c)))
        if vol < 0:
            self.flip(i0)

    def outward(self, i0, c):
        """Turn each triangle since i0 to face away from the point c (for shells that are star-shaped about c)."""
        for i in range(i0, len(self.T)):
            a, b, d = (self.P[j] for j in self.T[i])
            if dot(cross(sub(b, a), sub(d, a)), sub(centroid((a, b, d)), c)) < 0:
                self.T[i] = (self.T[i][0], self.T[i][2], self.T[i][1])

    def facing(self, i0, d):
        for i in range(i0, len(self.T)):
            a, b, e = (self.P[j] for j in self.T[i])
            if dot(cross(sub(b, a), sub(e, a)), d) < 0:
                self.T[i] = (self.T[i][0], self.T[i][2], self.T[i][1])

    def mirror(self, i0):
        """Copy the triangles since i0 across y = 0."""
        for i in range(i0, len(self.T)):
            a, b, c = self.T[i]
            ia, ib, ic = self.v(my(self.P[a])), self.v(my(self.P[b])), self.v(my(self.P[c]))
            if ia != ib and ib != ic and ia != ic:
                self.T.append((ia, ic, ib))
                self.S.append(self.S[i])


def zipper(m: Mesh, outer, inner, uv, closed=True):
    """Triangles between two polylines that run the same way round, counter-clockwise seen from outside (`uv` flattens
    a point). At each step: the shorter new edge, unless only the other keeps the triangle the right way up."""
    O, I = list(outer), list(inner)
    if closed:
        k = min(range(len(I)), key=lambda j: dist2(I[j], O[0]))
        I = I[k:] + I[:k] + [I[k]]
        O.append(O[0])
    U, V = [uv(q) for q in O], [uv(q) for q in I]
    area = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    i = j = 0
    while i < len(O) - 1 or j < len(I) - 1:
        if i < len(O) - 1 and j < len(I) - 1:
            va, vb = area(U[i], U[i + 1], V[j]) > 1e-10, area(U[i], V[j + 1], V[j]) > 1e-10
            step_outer = va if va != vb else dist2(O[i + 1], I[j]) <= dist2(O[i], I[j + 1])
            if not (va or vb):
                print(f"  {m.name}: a zipper step with no upright triangle near", [round(c, 3) for c in O[i]])
        else:
            step_outer = i < len(O) - 1
        if step_outer:
            m.tri(O[i], O[i + 1], I[j])
            i += 1
        else:
            m.tri(O[i], I[j + 1], I[j])
            j += 1


def panel(m: Mesh, outer, pos, margins, rad, nseg, extra, seal, recess, st_frame, st_seal, st_fill):
    """A round-cornered window, lamp or grille set into a block of a surface. `outer` is the block's border
    (counter-clockwise seen from outside), `pos(a, b)` the surface over the block, a across and b up, both 0 to 1.
    Margins (left, right, bottom, top) and the corner radius are in metres; a raked side keeps its margin."""
    ml, mr, mb, mt = margins
    BL, BR, TL, TR = pos(0, 0), pos(1, 0), pos(0, 1), pos(1, 1)
    Wb, Wt = length(sub(BR, BL)), length(sub(TR, TL))
    Hh = length(sub(lerp3(TL, TR, 0.5), lerp3(BL, BR, 0.5)))
    C = pos(0.5, 0.5)
    ea, eb = norm(sub(pos(1, 0.5), pos(0, 0.5))), norm(sub(pos(0.5, 1), pos(0.5, 0)))
    nr = norm(cross(ea, eb))
    uv = lambda p: (dot(sub(p, C), ea), dot(sub(p, C), eb))

    def outline(inset, r, lift):
        r = max(r, 1e-4)
        cols = [("L", ml + inset + r * (1 - cos(pi / 2 * k / nseg)), r * (1 - sin(pi / 2 * k / nseg))) for k in range(nseg + 1)]
        cols += [("F", e, 0.0) for e in extra]
        cols += [("R", mr + inset + r * (1 - cos(pi / 2 * k / nseg)), r * (1 - sin(pi / 2 * k / nseg))) for k in range(nseg, -1, -1)]
        bot, top = [], []
        for kind, d, db in cols:
            for b, out in ((mb + inset + db, bot), (Hh - mt - inset - db, top)):
                v = b / Hh
                w = lerp(Wb, Wt, v)
                a = d / w if kind == "L" else 1 - d / w if kind == "R" else d
                p = pos(a, v)
                out.append(mad(p, nr, lift) if lift else p)
        return bot, top

    b0, t0 = outline(0.0, rad, 0.0)
    b1, t1 = outline(seal, rad - seal * 0.6, -recess)
    loop0, loop1 = b0 + t0[::-1], b1 + t1[::-1]
    m.use(st_frame)
    zipper(m, dedupe(outer), loop0, uv)
    m.use(st_seal)
    for i in range(len(loop0)):
        j = (i + 1) % len(loop0)
        m.quad(loop0[i], loop0[j], loop1[j], loop1[i])
    m.use(st_fill)
    for i in range(len(b1) - 1):
        m.quad(b1[i], b1[i + 1], t1[i + 1], t1[i])


# ====================================================================================================== the trotro
# The body by height: z, front x, rear x, half width, front corner radius, rear corner radius, bow of the front in plan.
BODY = [
    (0.300, 2.440, -2.450, 0.860, 0.16, 0.09, 0.035),
    (0.660, 2.450, -2.460, 0.860, 0.16, 0.09, 0.035),
    (0.860, 2.447, -2.460, 0.860, 0.16, 0.09, 0.035),
    (0.955, 2.435, -2.460, 0.860, 0.16, 0.09, 0.040),   # the crease over the lamps
    (1.060, 2.360, -2.460, 0.860, 0.14, 0.09, 0.050),   # the belt: the foot of the windscreen
    (1.740, 1.900, -2.420, 0.785, 0.12, 0.08, 0.050),   # the head of the windows
    (1.780, 1.872, -2.416, 0.781, 0.12, 0.08, 0.050),   # the gutter
    (1.855, 1.800, -2.388, 0.750, 0.13, 0.09, 0.045),
    (1.895, 1.720, -2.340, 0.695, 0.15, 0.10, 0.040),
    (1.920, 1.600, -2.260, 0.600, 0.17, 0.12, 0.030),   # the edge of the roof
]
ROOF_CROWN = 0.015
T_AXF, T_AXR, T_WR, T_ARCH = 1.60, -1.29, 0.33, 0.40      # axles, wheel radius, arch radius
T_WY = 0.7425                                             # wheel centre from the centreline (tyre 0.195 wide)
T_RACK = (0.45, -2.12, 0.56, 1.9875)                      # rack: front x, rear x, half width, rail centre height (top 2.0)


def build_trotro(L: int) -> Mesh:
    m = Mesh("trotro" if L == 0 else f"trotro_l{L}")
    tab = [list(r) for r in BODY]
    if L == 2:                       # no bumpers on the far level: the body carries their length
        tab[0][1], tab[0][2] = 2.499, -2.499

    def prof(z):
        if z <= tab[0][0]:
            return tab[0]
        for a, b in zip(tab, tab[1:]):
            if z <= b[0]:
                t = (z - a[0]) / (b[0] - a[0])
                return [lerp(a[i], b[i], t) for i in range(7)]
        return tab[-1]

    Z = {0: [0.30, 0.66, 0.86, 0.955, 1.025, 1.06, 1.74, 1.78, 1.855, 1.895, 1.92],
         1: [0.30, 0.66, 0.86, 0.955, 1.025, 1.09, 1.71, 1.78, 1.855, 1.92],     # flat glass: its rows sit where the near level's glass ends
         2: [0.30, 0.955, 1.06, 1.74, 1.92]}[L]
    row = lambda z: min(range(len(Z)), key=lambda i: abs(Z[i] - z))
    ZB, ZT = (1.09, 1.71) if L == 1 else (1.06, 1.74)     # the foot and head of the glass rows

    # the columns of half a ring, front centre to rear centre. A column outside its `act` heights sits on column `to`.
    if L == 0:
        F, nfa, nra = [0, 0.26, 0.52, 0.76, 1], 4, 3
        S = [dict(l="c1", v=2.150, m=0.004, act=(0, 1.74), to="c0"), dict(l="c2", v=2.136, m=0.018, act=(0, 1.74), to="c0"),
             dict(l="af", v=2.070, m=0.018, act=(0, 0.86), to="c2"), dict(l="B0", v=1.157), dict(l="B1", v=1.143, act=(0, 1.78), to="B0"),
             dict(l="C0", v=0.057), dict(l="C1", v=0.043, act=(0, 1.74), to="C0"), dict(l="arf", v=-0.83, act=(0, 0.86), to="C1"),
             dict(l="D0", v=-1.103, act=(1.06, 1.74), to="arf"), dict(l="D1", v=-1.117, act=(1.06, 1.74), to="D0"),
             dict(l="arr", v=-1.75, act=(0, 0.86), to="q"), dict(l="q", v=-2.20)]
        G = [dict(l="R0.82", v=0.82), dict(l="R0.8", v=0.80, act=(0.66, 1.78), to="R0.82"), dict(l="R0", v=0.0)]
    elif L == 1:
        F, nfa, nra = [0, 0.52, 1], 2, 2
        S = [dict(l="c2", v=2.136, m=0.018, act=(0, 1.74), to="c0"), dict(l="af", v=2.070, m=0.018, act=(0, 0.86), to="c2"),
             dict(l="B0", v=1.19), dict(l="B1", v=1.11, act=(1.06, 1.74), to="B0"),
             dict(l="C0", v=0.09), dict(l="C1", v=0.01, act=(1.06, 1.74), to="C0"), dict(l="arf", v=-0.83, act=(0, 0.86), to="C1"),
             dict(l="D0", v=-1.07, act=(1.06, 1.74), to="arf"), dict(l="D1", v=-1.15, act=(1.06, 1.74), to="D0"),
             dict(l="arr", v=-1.75, act=(0, 0.86), to="q"), dict(l="q", v=-2.20)]
        G = [dict(l="R0.82", v=0.82), dict(l="R0", v=0.0)]
    else:
        F, nfa, nra = [0, 1], 1, 1
        S = [dict(l="q", v=-2.20)]
        G = [dict(l="R0.8", v=0.80), dict(l="R0", v=0.0)]
    H = [dict(l="F%g" % f, k="F", v=f) for f in F]
    H += [dict(l="c0" if k == nfa else "FA%d" % k, k="FA", v=k / nfa) for k in range(1, nfa + 1)]
    H += [dict(c, k="S") for c in S] + [dict(l="rs", k="S", v=-1e9)]
    H += [dict(l="R1" if k == nra else "RA%d" % k, k="RA", v=k / nra) for k in range(1, nra + 1)]
    H += [dict(c, k="R") for c in G]
    IDX = {c["l"]: i for i, c in enumerate(H)}
    N = len(H) - 1
    NC = 2 * N

    def colxy(c, z):
        """A column at a height: x, y (left side), and the outward normal in plan."""
        if "act" in c and not (c["act"][0] - 1e-6 <= z <= c["act"][1] + 1e-6):
            return colxy(H[IDX[c["to"]]], z)
        _, xf, xr, w, rf, rr, bow = prof(z)
        k, v = c["k"], c["v"]
        if k == "F":
            return xf - bow * v * v, v * (w - rf), 1.0, 0.0
        if k == "FA":
            a = v * pi / 2
            return xf - bow - rf + rf * cos(a), w - rf + rf * sin(a), cos(a), sin(a)
        if k == "S":
            return max(min(v, xf - bow - rf - c.get("m", 0.0)), xr + rr), w, 0.0, 1.0
        if k == "RA":
            a = pi / 2 + v * pi / 2
            return xr + rr + rr * cos(a), w - rr + rr * sin(a), cos(a), sin(a)
        return xr, v * (w - rr), -1.0, 0.0

    def cpt(c, s, z, off=0.0):
        x, y, nx, ny = colxy(c, z)
        return (x + nx * off, s * (y + ny * off), z)

    def pt(ci, z, off=0.0):
        ci %= NC
        return cpt(H[ci], 1.0, z, off) if ci <= N else cpt(H[NC - ci], -1.0, z, off)

    P = [[pt(ci, z) for ci in range(NC)] for z in Z]
    gb = m._next_group()
    cr = 40.0 if L == 0 else 50.0
    bst = lambda part, col=None, ao=1.0: m.mk(part, col, gb, cr, ao)
    ST_PAINT, ST_GROOVE, ST_TRIM = bst(PAINT), bst(PAINT, 0.20, 0.75), bst(BASE, 0.33)
    ST_TAIL, ST_AMBER, ST_HEAD, ST_GLASS = bst(TAIL), bst(BASE, AMBER), bst(HEAD), bst(GLASS)
    sty: dict = {}
    skip: set = set()

    def crange(s, la, lb):
        i, j = IDX[la], IDX[lb]
        return (i, j) if s > 0 else (NC - j, NC - i)

    def cells(c0, c1, za, zb, st):
        for c in range(c0, c1):
            for r in range(row(za), row(zb)):
                sty[(c % NC, r)] = st

    def block(c0, c1, za, zb):
        r0, r1 = row(za), row(zb)
        for c in range(c0, c1):
            for r in range(r0, r1):
                skip.add((c % NC, r))
        return c0, c1, r0, r1

    def border(c0, c1, r0, r1):
        lp = [P[r0][c % NC] for c in range(c0, c1 + 1)] + [P[r][c1 % NC] for r in range(r0 + 1, r1 + 1)]
        lp += [P[r1][c % NC] for c in range(c1 - 1, c0 - 1, -1)] + [P[r][c0 % NC] for r in range(r1 - 1, r0, -1)]
        return dedupe(lp)

    def bil(c0, c1, r0, r1):
        BL, BR, TL, TR = P[r0][c0 % NC], P[r0][c1 % NC], P[r1][c0 % NC], P[r1][c1 % NC]
        return lambda a, b: lerp3(lerp3(BL, BR, a), lerp3(TL, TR, a), b)

    def frontpos(f0, f1, z0, z1):
        def pos(a, b):
            z, f = lerp(z0, z1, b), lerp(f0, f1, a)
            _, xf, _, w, rf, _, bow = prof(z)
            return (xf - bow * f * f, f * (w - rf), z)
        return pos

    iF1, iF52 = IDX["F1"], IDX.get("F0.52", 0)
    sides = (1, -1)
    # ---- what the cells are
    for s in sides:
        cells(*crange(s, "c0", "rs"), 0.955, 1.025, ST_TRIM)                      # the band along the waist
    if L == 0:
        for s in sides:
            cells(*crange(s, "c1", "c2"), 0.30, 1.74, ST_GROOVE)                  # front door, leading edge
            cells(*crange(s, "B0", "B1"), 0.30, 1.78, ST_GROOVE)                  # front door, trailing edge
            cells(*crange(s, "R0.82", "R0.8"), 0.66, 1.78, ST_GROOVE)             # tailgate
            cells(*crange(s, "F1", "FA2"), 0.66, 0.86, ST_AMBER)                  # corner indicators
        cells(*crange(-1, "C0", "C1"), 0.30, 1.74, ST_GROOVE)                     # the sliding door's trailing edge, right side only
    if L <= 1:
        for s in sides:
            cells(*crange(s, "RA1", "R0.82"), 0.66, 0.955, ST_TAIL)
            cells(*crange(s, "RA1", "R0.82"), 0.955, 1.025, ST_AMBER)
    if L == 1:
        for s in sides:
            cells(*crange(s, "F0.52", "F1"), 0.66, 0.86, ST_HEAD)
            for la, lb in (("c2", "B0"), ("B1", "C0"), ("C1", "D0"), ("D1", "q")):
                cells(*crange(s, la, lb), ZB, ZT, ST_GLASS)
        cells(NC - iF1, NC + iF1, ZB, ZT, ST_GLASS)
        cells(IDX["R0.82"], NC - IDX["R0.82"], ZB, ZT, ST_GLASS)
    if L == 2:
        for s in sides:
            cells(*crange(s, "c0", "q"), 1.06, 1.74, ST_GLASS)
        cells(NC - iF1, NC + iF1, 1.06, 1.74, ST_GLASS)
        cells(IDX["R0.8"], NC - IDX["R0.8"], 1.06, 1.74, ST_GLASS)

    # ---- blocks of the grid that something round-cornered replaces
    todo = []
    if L == 0:
        todo.append(("screen", block(NC - iF1, NC + iF1, 1.06, 1.74)))
        todo.append(("grille", block(NC - iF52, NC + iF52, 0.66, 0.86)))
        todo.append(("rear", block(IDX["R0.8"], NC - IDX["R0.8"], 1.06, 1.74)))
        for s in sides:
            todo.append(("lamp", block(*crange(s, "F0.52", "F1"), 0.66, 0.86), s))
            todo.append(("door", block(*crange(s, "c2", "B0"), 1.025, 1.74)))
            for la, lb in (("B1", "C0"), ("C1", "D0"), ("D1", "q")):
                todo.append(("side", block(*crange(s, la, lb), 1.06, 1.74)))
    arches = []
    if L <= 1:
        for s in sides:
            arches.append((block(*crange(s, "af", "B0"), 0.30, 0.86), T_AXF, s))
            arches.append((block(*crange(s, "arf", "arr"), 0.30, 0.86), T_AXR, s))

    # ---- the grid
    for r in range(len(Z) - 1):
        for c in range(NC):
            if (c, r) in skip:
                continue
            m.use(sty.get((c, r), ST_PAINT))
            d = (c + 1) % NC
            m.quad(P[r][c], P[r][d], P[r + 1][d], P[r + 1][c])
    # ---- the roof: rungs across, with a little crown on the near levels
    top = P[-1]
    m.use(ST_PAINT)
    crown = lambda p: (p[0], 0.0, p[2] + (ROOF_CROWN * min(1.0, abs(p[1]) / 0.45) if L < 2 else 0.0))
    for i in range(N):
        a, b, ar, br = top[i], top[i + 1], top[(NC - i) % NC], top[NC - i - 1]
        if L == 2:
            m.quad(a, b, br, ar)
        else:
            ma, mb = crown(a), crown(b)
            m.quad(a, b, mb, ma)
            m.quad(ma, mb, br, ar)

    # ---- windows, lamps, grille
    st_rub = lambda: m.mk(RUBBER, crease=60)
    for item in todo:
        kind, (c0, c1, r0, r1) = item[0], item[1]
        out = border(c0, c1, r0, r1)
        if kind == "screen":
            ex = [(f + 1) / 2 for f in (-0.76, -0.52, -0.26, 0, 0.26, 0.52, 0.76)]
            panel(m, out, frontpos(-1, 1, Z[r0], Z[r1]), (0.02, 0.02, 0.035, 0.03), 0.07, 3, ex, 0.014, 0.008, ST_PAINT, st_rub(), m.mk(GLASS, crease=30))
        elif kind == "grille":
            panel(m, out, frontpos(-0.52, 0.52, Z[r0], Z[r1]), (0.02, 0.02, 0.03, 0.03), 0.03, 2, [0.25, 0.5, 0.75], 0.012, 0.015,
                  ST_PAINT, m.mk(PLASTIC, 0.03, crease=60), m.mk(PLASTIC, 0.035, crease=30))
        elif kind == "lamp":
            s = item[2]
            f0, f1 = (0.52, 1.0) if s > 0 else (-1.0, -0.52)
            panel(m, out, frontpos(f0, f1, Z[r0], Z[r1]), (0.012, 0.012, 0.015, 0.015), 0.04, 3, [0.5], 0.010, 0.004,
                  ST_PAINT, m.mk(PLASTIC, 0.03, crease=60), m.mk(HEAD, crease=30))
        elif kind == "rear":
            panel(m, out, bil(c0, c1, r0, r1), (0.05, 0.05, 0.06, 0.05), 0.08, 3, [], 0.014, 0.010, ST_PAINT, st_rub(), m.mk(GLASS, crease=30))
        else:
            pos = bil(c0, c1, r0, r1)
            panel(m, out, pos, (0.035, 0.035, 0.03 if kind == "door" else 0.04, 0.04), 0.06, 3, [], 0.014, 0.010, ST_PAINT, st_rub(), m.mk(GLASS, crease=30))
            if kind == "side":                               # the sliding pane's upright
                nr = norm(cross(sub(pos(1, 0.5), pos(0, 0.5)), sub(pos(0.5, 1), pos(0.5, 0))))
                m.use(m.mk(RUBBER, crease=40))
                m.bar(mad(pos(0.5, 0.075), nr, -0.004), mad(pos(0.5, 0.925), nr, -0.004), 0.018, 0.012, up=nr, caps=(False, False))

    # ---- wheel arches: the side cut to the arc, a painted lip, a dark liner and its back wall
    n_arc = 12 if L == 0 else 6
    for (c0, c1, r0, r1), cx, s in arches:
        outer = [P[r][c1 % NC] for r in range(r0, r1 + 1)] + [P[r1][c % NC] for c in range(c1 - 1, c0 - 1, -1)]
        outer = dedupe(outer + [P[r][c0 % NC] for r in range(r1 - 1, r0 - 1, -1)], closed=False)
        ea = norm(sub(P[r0][c1 % NC], P[r0][c0 % NC]))
        eb = (0.0, 0.0, 1.0)
        no = cross(ea, eb)
        yb = s * tab[0][3]
        C = (cx, yb, T_WR)
        th0 = asin((Z[0] - T_WR) / T_ARCH)
        arc = [add(C, add(mul(ea, T_ARCH * cos(t)), mul(eb, T_ARCH * sin(t)))) for t in (lerp(th0, pi - th0, k / n_arc) for k in range(n_arc + 1))]
        uv = lambda p, C=C, ea=ea: (dot(sub(p, C), ea), p[2] - C[2])
        m.use(ST_PAINT)
        zipper(m, outer, arc, uv, closed=False)
        lip = [mad(p, no, -0.03) for p in arc]
        back = [mad(p, no, -(tab[0][3] - 0.44)) for p in arc]
        m.use(m.mk(PAINT, crease=30))
        for j in range(n_arc):
            m.quad(arc[j], arc[j + 1], lip[j + 1], lip[j])
        m.use(m.mk(PLASTIC, 0.03, crease=50))
        for j in range(n_arc):
            m.quad(lip[j], lip[j + 1], back[j + 1], back[j])
        m.use(m.mk(PLASTIC, 0.03, crease=30))
        C2 = mad(C, no, -(tab[0][3] - 0.44))
        for j in range(n_arc):
            m.tri(C2, back[j], back[j + 1])
        m.tri(C2, back[-1], back[0])

    # ---- wheels
    for cx in (T_AXF, T_AXR):
        for s in sides:
            trotro_wheel(m, cx, s, L)

    # ---- the underside
    m.style(PLASTIC, 0.03)
    zf = Z[0] + 0.01
    under = lambda x0, x1, hw: m.quad((x0, -hw, zf), (x0, hw, zf), (x1, hw, zf), (x1, -hw, zf))
    if L == 2:
        under(-2.40, 2.40, 0.84)
    else:
        a = T_ARCH + 0.02
        under(-2.40, T_AXR - a, 0.84), under(T_AXR - a, T_AXR + a, 0.44), under(T_AXR + a, T_AXF - a, 0.84)
        under(T_AXF - a, T_AXF + a, 0.44), under(T_AXF + a, 2.40, 0.84)

    # ---- the roof rack: two rails, three cross bars, six feet
    rx1, rx0, ry, rz = T_RACK
    m.style(METAL, 0.5)
    if L == 2:
        for s in sides:                                   # a rail as a ridge, a bar as a strip
            top = [(rx1, s * ry, rz + 0.0125), (rx0, s * ry, rz + 0.0125)]
            for k in (1, -1):
                m.fan(top + [(rx0, s * ry + k * 0.02, rz - 0.06), (rx1, s * ry + k * 0.02, rz - 0.06)], want=(0, k, 0.3))
        for x in (rx1, (rx0 + rx1) / 2, rx0):
            m.quad((x - 0.02, -ry, rz + 0.012), (x + 0.02, -ry, rz + 0.012), (x + 0.02, ry, rz + 0.012), (x - 0.02, ry, rz + 0.012))
    else:
        t = 0.025
        for s in sides:
            m.bar((rx1 + t / 2, s * ry, rz), (rx0 - t / 2, s * ry, rz), t, t, caps=(L == 0, L == 0))
            for x in (rx1 - 0.03, (rx0 + rx1) / 2, rx0 + 0.03):
                m.box(x - t / 2, s * ry - t / 2, 1.90, x + t / 2, s * ry + t / 2, rz - t / 2, skip="zZ")
        for x in (rx1, (rx0 + rx1) / 2, rx0):
            m.bar((x, -ry + t / 2, rz), (x, ry - t / 2, rz), t, t, caps=(False, False))

    if L == 2:
        # lamps as plates just off the faces
        for s in sides:
            hp = lambda f, z: (prof(z)[1] - prof(z)[6] * f * f + 0.02, s * f * (prof(z)[3] - prof(z)[4]), z)
            m.style(HEAD)
            m.fan([hp(0.5, 0.66), hp(0.98, 0.66), hp(0.98, 0.86), hp(0.5, 0.86)], want=(1, 0, 0))
            tp = lambda y, z: (prof(z)[2] - 0.02, s * y, z)
            m.style(TAIL)
            m.fan([tp(0.60, 0.66), tp(0.76, 0.66), tp(0.76, 1.02), tp(0.60, 1.02)], want=(-1, 0, 0))
        return m

    # ---- bumpers: a section swept round the ring
    def bumper(cols, section, capdir):
        m.style(PLASTIC, 0.07, crease=50)
        grid = [[cpt(c, s, z, off) for (c, s) in cols] for (off, z) in section]
        for k in range(len(section) - 1):
            for j in range(len(cols) - 1):
                m.quad(grid[k][j], grid[k][j + 1], grid[k + 1][j + 1], grid[k + 1][j])
        for j in (0, len(cols) - 1):
            m.fan([g[j] for g in grid], want=capdir)

    fr = [0.76, 0.52, 0.26] if L == 0 else [0.5]
    fa = [0.75, 0.5, 0.25] if L == 0 else [0.5]
    half = [(dict(k="S", v=2.08), 1.0), (dict(k="FA", v=1.0), 1.0)] + [(dict(k="FA", v=t), 1.0) for t in fa] + [(dict(k="F", v=1.0), 1.0)] + [(dict(k="F", v=f), 1.0) for f in fr]
    cols = [(c, -1.0) for c, _ in half] + [(dict(k="F", v=0.0), 1.0)] + half[::-1]
    sec = [(-0.02, 0.325), (0.037, 0.33), (0.047, 0.36), (0.047, 0.50), (0.034, 0.545), (-0.02, 0.56)] if L == 0 else [(-0.02, 0.33), (0.047, 0.345), (0.047, 0.52), (-0.02, 0.56)]
    bumper(cols, sec, (-1, 0, 0))
    ra = [1 / 3, 2 / 3] if L == 0 else [0.5]
    half = [(dict(k="S", v=-2.28), 1.0), (dict(k="S", v=-1e9), 1.0)] + [(dict(k="RA", v=t), 1.0) for t in ra] + [(dict(k="RA", v=1.0), 1.0), (dict(k="R", v=0.5), 1.0)]
    cols = half + [(dict(k="R", v=0.0), 1.0)] + [(c, -1.0) for c, _ in half[::-1]]
    sec = [(-0.02, 0.355), (0.035, 0.36), (0.045, 0.39), (0.045, 0.52), (0.035, 0.555), (-0.02, 0.565)] if L == 0 else [(-0.02, 0.36), (0.045, 0.375), (0.045, 0.54), (-0.02, 0.565)]
    bumper(cols, sec, (1, 0, 0))

    # ---- number plates: plain, no text
    m.style(BASE, CREAM)
    m.box(2.480, -0.22, 0.385, 2.499, 0.22, 0.495, skip="x")
    m.box(-2.469, -0.22, 0.70, -2.450, 0.22, 0.81, skip="X")

    # ---- door mirrors
    for s in sides:
        m.style(PLASTIC, 0.04)
        if L == 0:
            m.tube([(2.09, s * 0.845, 1.045), (2.105, s * 0.93, 1.075), (2.112, s * 0.975, 1.17)], 0.012, 4, caps=(False, False))
            m.box(2.095, s * 0.927, 1.155, 2.135, s * 1.043, 1.345, skip="x")
            m.style(GLASS)
            m.fan([(2.095, s * 0.927, 1.155), (2.095, s * 0.927, 1.345), (2.095, s * 1.043, 1.345), (2.095, s * 1.043, 1.155)], want=(-1, 0, 0))
        else:
            m.bar((2.09, s * 0.845, 1.05), (2.11, s * 0.975, 1.17), 0.02, 0.02, caps=(False, False))
            m.box(2.095, s * 0.927, 1.155, 2.135, s * 1.043, 1.345)
    if L == 1:
        return m

    # ---- the near level's small parts
    m.style(BASE, 0.30)                                                            # grille bars
    for z in (0.727, 0.793):
        m.box(2.427, -0.31, z - 0.010, 2.443, 0.31, z + 0.010, skip="x")
    m.style(PLASTIC, 0.04)
    m.box(-2.470, -0.30, 0.83, -2.452, 0.30, 0.872, skip="X")                      # the handle strip over the rear plate
    for s in sides:                                                                # door handles
        m.box(1.215, s * 0.855, 0.895, 1.325, s * 0.872, 0.930, skip="y" if s > 0 else "Y")
    m.box(0.985, -0.872, 0.895, 1.095, -0.855, 0.930, skip="Y")                    # the sliding door's
    m.style(PLASTIC, 0.03)
    m.box(-1.25, -0.868, 0.915, 0.03, -0.855, 0.940, skip="Y")                     # and its rail
    wn = norm((0.829, 0.0, 0.559))                                                 # wipers, parked
    sp = frontpos(-1, 1, 1.06, 1.74)
    for fa_, fb_ in ((0.62, 0.05), (-0.10, -0.67)):
        p0, p1 = mad(sp((fa_ + 1) / 2, 0.066), wn, 0.012), mad(sp((fb_ + 1) / 2, 0.11), wn, 0.012)
        m.bar(p0, p1, 0.014, 0.012, up=wn)
    m.style(PAINT)                                                                 # gutters
    for s in sides:
        m.box(-2.33, s * 0.776, 1.772, 1.70, s * 0.794, 1.790, skip="y" if s > 0 else "Y")
    m.style(RUBBER)                                                                # mud flaps behind the rear wheels
    for s in sides:
        q = [(-1.735, s * 0.63, 0.10), (-1.735, s * 0.85, 0.10), (-1.735, s * 0.85, 0.31), (-1.735, s * 0.63, 0.31)]
        m.fan(q, want=(1, 0, 0))
        m.fan([(p[0] - 0.006, p[1], p[2]) for p in q], want=(-1, 0, 0))
    m.style(METAL, 0.45)                                                           # tail pipe
    m.tube([(-2.25, -0.52, 0.28), (-2.47, -0.52, 0.265)], 0.024, 6, caps=(False, True))
    return m


def trotro_wheel(m: Mesh, cx: float, s: float, L: int):
    """A steel wheel and its tyre; +t of the profile is the outside."""
    o, ax, ref = (cx, s * T_WY, T_WR), (0.0, s, 0.0), (0.0, 0.0, -1.0)
    R = T_WR
    if L == 2:
        # eight sides, a corner on the ground; only what shows under and beside the body
        ring = lambda y: [(cx + R * sin(2 * pi * i / 8), y, T_WR - R * cos(2 * pi * i / 8)) for i in range(8)]
        yo, yi = s * 0.872, s * 0.60
        m.style(RUBBER, crease=50)
        A, B = ring(yo), ring(yi)
        i0 = m.mark()
        for i in (6, 7, 0, 1):                              # the faces below the sill
            m.quad(A[i], A[(i + 1) % 8], B[(i + 1) % 8], B[i])
        m.facing(i0, (0, 0, -1))
        m.fan(A, want=(0, s, 0))
        hub = [lerp3((cx, yo + s * 0.002, T_WR), (p[0], yo + s * 0.002, p[2]), 0.55) for p in A[::2]]
        m.style(METAL, 0.5)
        m.fan(hub, want=(0, s, 0))
        return
    i0 = m.mark()
    rub = m.mk(RUBBER, crease=50)
    met = m.mk(METAL, 0.5, crease=35)
    if L == 0:
        prof = [(0.0, -0.07), (0.20, -0.09), (0.30, -0.0975), (R, -0.045), (R, 0.045), (0.322, 0.08), (0.285, 0.0975), (0.20, 0.09),
                (0.19, 0.085), (0.178, 0.07), (0.165, 0.035), (0.12, 0.03), (0.075, 0.045), (0.06, 0.07), (0.0, 0.075)]
        dark = m.mk(PLASTIC, 0.03, crease=35)
        slot = m.mk(BASE, 0.02, group=met[2], crease=35)    # every other window of the disc dark: the steel wheel's slots
        m.lathe(o, ax, ref, prof, 24, [dark] + [rub] * 7 + [met, met, [slot, met], met, met, met])
    else:
        prof = [(0.0, -0.09), (R, -0.0975), (R, 0.0975), (0.195, 0.088), (0.165, 0.04), (0.0, 0.065)]
        m.lathe(o, ax, ref, prof, 12, [rub, rub, rub, met, met])
    m.orient(i0)


# ======================================================================================================== the okada
M_FX, M_RX, M_WR = 0.70, -0.57, 0.30                      # axles, wheel radius
M_RAKE = radians(27.0)
M_GRIP = (0.240, 0.39, 1.06)                              # the end of the left grip
M_HELMET = ((-0.198, 0.0, 1.605), (0.135, 0.122, 0.135))  # centre and radii
SHOE = (0.07, 0.045, 0.03)


def fork_pt(t, y=0.0, back=0.0):
    return (M_FX - sin(M_RAKE) * t - back, y, M_WR + cos(M_RAKE) * t)


def moto_wheel(m: Mesh, cx: float, tw: float, L: int):
    o, ax, ref = (cx, 0.0, M_WR), (0.0, 1.0, 0.0), (0.0, 0.0, -1.0)
    R = M_WR
    if L == 2:
        m.style(RUBBER, crease=50)
        ring = lambda y: [(cx + R * sin(2 * pi * i / 6) / sin(pi / 3), y, M_WR - R * cos(2 * pi * i / 6)) for i in range(6)]
        A, B = ring(0.04), ring(-0.04)
        i0 = m.mark()
        m.loft([A, B])
        m.orient(i0)
        m.fan(A, want=(0, 1, 0))
        m.fan(B, want=(0, -1, 0))
        return
    i0 = m.mark()
    rub = m.mk(RUBBER, crease=50)
    if L == 0:
        seg = 24
        tyre = [(0.224, -0.85 * tw), (0.270, -tw), (0.295, -0.55 * tw), (R, 0.0), (0.295, 0.55 * tw), (0.270, tw), (0.224, 0.85 * tw)]
        m.use(rub)
        m.lathe(o, ax, ref, tyre, seg)
        m.style(METAL, 0.55, crease=30)
        m.lathe(o, ax, ref, [(0.224, 0.85 * tw), (0.204, 0.0), (0.224, -0.85 * tw)], seg)
        m.orient(i0)
        m.style(BASE, 0.035)                                 # what is behind the spokes
        disc = lambda y: [(cx + 0.213 * sin(2 * pi * i / 10), y, M_WR - 0.213 * cos(2 * pi * i / 10)) for i in range(10)]
        m.cap(disc(0.004), (0, 1, 0))
        m.cap(disc(-0.004), (0, -1, 0))
        m.style(METAL, 0.6)                                  # spokes, laced
        for s in (1, -1):
            for k in range(18):
                a = 2 * pi * k / 18
                b = a + (0.42 if k % 2 else -0.42)
                ph = (cx + 0.045 * sin(b), s * 0.034, M_WR - 0.045 * cos(b))
                pr = (cx + 0.202 * sin(a), s * 0.010, M_WR - 0.202 * cos(a))
                w = mul(norm(cross(sub(pr, ph), (0, s, 0))), 0.0035)
                m.fan([sub(ph, w), add(ph, w), add(pr, w), sub(pr, w)], want=(0, s, 0))
        m.style(METAL, 0.45, crease=35)                      # hub and drum
        i1 = m.mark()
        m.lathe(o, ax, ref, [(0.0, -0.05), (0.05, -0.05), (0.062, -0.03), (0.062, 0.03), (0.05, 0.05), (0.0, 0.05)], 8)
        m.orient(i1)
    else:
        seg = 12
        m.use(rub)
        m.lathe(o, ax, ref, [(0.0, -0.014), (0.224, -0.85 * tw), (R, -0.7 * tw), (R, 0.7 * tw), (0.224, 0.85 * tw), (0.0, 0.014)], seg,
                [m.mk(BASE, 0.12, crease=30), rub, rub, rub, m.mk(BASE, 0.12, crease=30)])
        m.orient(i0)


def mudguard(m: Mesh, cx, rfun, a0, a1, n, hw, drop, nx, inner=True):
    """A strip over a wheel: outer face and, 7 mm inside it, the face the tyre sees."""
    def face(dr, k):
        rows = []
        for i in range(n + 1):
            ad = lerp(a0, a1, i / n)
            a, r = radians(ad), rfun(ad)
            rows.append([(cx + (r - drop * u * u - dr) * cos(a), hw * u * k, M_WR + (r - drop * u * u - dr) * sin(a)) for u in (-1 + 2 * j / (nx - 1) for j in range(nx))])
        return rows
    c = (cx, 0.0, M_WR)
    i0 = m.mark()
    m.loft(face(0.0, 1.0), closed=False)
    m.outward(i0, c)
    if not inner:
        return
    i1 = m.mark()
    m.loft(face(0.007, 0.96), closed=False)
    m.outward(i1, c)
    m.flip(i1)


def build_moto(L: int) -> Mesh:
    m = Mesh("moto" if L == 0 else f"moto_l{L}")
    if L == 2:
        moto_far(m)
        return m
    hi = L == 0
    ts = 6 if hi else 4
    tc = 40.0 if hi else 120.0            # crease of thin tubes: with four sides they shade round and share vertices
    moto_wheel(m, M_FX, 0.036, L)
    moto_wheel(m, M_RX, 0.042, L)

    # ---- front end: fork, clamps, mudguard, lamp, bars
    i0 = m.mark()
    m.style(METAL, 0.45, crease=tc)
    m.tube([fork_pt(-0.02, 0.085), fork_pt(0.34, 0.085)], 0.022, ts, caps=(hi, hi), up=(0, 1, 0))
    m.style(METAL, 0.60, crease=tc)
    m.tube([fork_pt(0.34, 0.085), fork_pt(0.76, 0.085)], 0.015, ts, caps=(False, hi), up=(0, 1, 0))
    m.mirror(i0)
    fn = (cos(M_RAKE), 0.0, sin(M_RAKE))                    # across the fork, forwards
    m.style(PLASTIC, 0.05)
    for t in ((0.53, 0.75) if hi else (0.75,)):
        p = fork_pt(t)
        m.bar((p[0], -0.105, p[2]), (p[0], 0.105, p[2]), 0.05, 0.03, up=fn, caps=(hi, hi))
    m.tube([fork_pt(0.50, 0.0, 0.035), fork_pt(0.78, 0.0, 0.035)], 0.026, ts, caps=(False, True), up=(0, 1, 0))     # the head tube
    m.style(PLASTIC, 0.04, crease=50)
    mudguard(m, M_FX, lambda a: 0.328, 30, 152, 8 if hi else 4, 0.058, 0.022, 5 if hi else 3, inner=hi)
    # head lamp: a bowl and its lens
    lo = (0.552, 0.0, 0.875)
    i0 = m.mark()
    bowl = m.mk(PLASTIC, 0.04, crease=50)
    lens = m.mk(HEAD, crease=40)
    if hi:
        m.lathe(lo, (1, 0, 0), (0, 0, 1), [(0.0, -0.105), (0.05, -0.095), (0.085, -0.035), (0.092, 0.0), (0.080, 0.004), (0.05, 0.020), (0.0, 0.028)], 10,
                [bowl, bowl, bowl, bowl, lens, lens])
    else:
        m.lathe(lo, (1, 0, 0), (0, 0, 1), [(0.0, -0.105), (0.085, -0.035), (0.092, 0.0), (0.0, 0.026)], 6, [bowl, bowl, lens])
    m.orient(i0)
    if hi:
        m.style(PLASTIC, 0.04)
        m.box(0.395, -0.05, 0.975, 0.46, 0.05, 1.018)       # the clock
    # handlebar, grips, mirrors
    g = M_GRIP
    left = [g, (0.262, 0.275, 1.065), (0.31, 0.17, 1.045), (0.345, 0.075, 0.998)] if hi else [g, (0.262, 0.275, 1.065), (0.345, 0.075, 0.998)]
    m.style(METAL, 0.55, crease=tc)
    m.tube(left + ([(0.35, 0.0, 0.995)] if hi else []) + [my(p) for p in left[::-1]], 0.011, ts, caps=(False, False))
    i0 = m.mark()
    m.style(RUBBER, crease=tc)
    m.tube([g, (0.262, 0.275, 1.065)], 0.017, ts, caps=(True, False))
    m.style(PLASTIC, 0.04, crease=tc)
    mc = (0.262, 0.325, 1.245)
    i1 = m.mark()
    if hi:
        m.tube([(0.285, 0.235, 1.063), (0.275, 0.26, 1.16), (0.264, 0.31, 1.225)], 0.006, 4, caps=(False, False))
        i1 = m.mark()
        m.lathe(mc, (-1, 0, 0), (0, 0, 1), [(0.0, -0.022), (0.04, -0.016), (0.052, 0.0), (0.045, 0.004), (0.0, 0.004)], 8,
                [None, None, None, m.mk(GLASS)])
    else:
        m.tube([(0.285, 0.235, 1.063), (0.264, 0.31, 1.225)], 0.006, 3, caps=(False, False))
        i1 = m.mark()
        m.lathe(mc, (-1, 0, 0), (0, 0, 1), [(0.0, -0.02), (0.052, 0.0), (0.0, 0.004)], 6)
    m.orient(i1)
    m.mirror(i0)

    # ---- tank (takes the paint), seat, side panels, tail
    def section(x, cz, hw, hu, hd, n, e=0.85):
        pts = []
        for j in range(n):
            a = 2 * pi * (j + 0.5) / n
            c, s = cos(a), sin(a)
            pts.append((x, hw * (1 if c > 0 else -1) * abs(c) ** e, cz + (hu if s > 0 else hd) * (1 if s > 0 else -1) * abs(s) ** e))
        return pts
    tank = [(0.315, 0.800, 0.035, 0.035, 0.04), (0.285, 0.800, 0.085, 0.085, 0.075), (0.200, 0.795, 0.125, 0.125, 0.10),
            (0.090, 0.790, 0.135, 0.130, 0.105), (-0.030, 0.785, 0.125, 0.115, 0.10), (-0.130, 0.780, 0.100, 0.085, 0.09), (-0.185, 0.775, 0.070, 0.045, 0.08)]
    if not hi:
        tank = [tank[0], tank[2], tank[3], tank[5], tank[6]]
    i0 = m.mark()
    m.style(PAINT, crease=50)
    rings = [section(*t, 12 if hi else 8) for t in tank]
    m.loft(rings)
    m.orient(i0)
    m.cap(rings[0], (1, 0, 0))
    m.cap(rings[-1], (-1, 0, 0))
    if hi:
        m.style(METAL, 0.5)
        i0 = m.mark()
        m.lathe((0.12, 0.0, 0.915), (0, 0, 1), (1, 0, 0), [(0.032, 0.0), (0.032, 0.014), (0.0, 0.018)], 8)
        m.outward(i0, (0.12, 0.0, 0.90))
    seat = [(-0.15, 0.785, 0.10), (-0.22, 0.80, 0.125), (-0.45, 0.80, 0.13), (-0.60, 0.815, 0.12), (-0.70, 0.815, 0.11), (-0.76, 0.80, 0.08)]
    if not hi:
        seat = [seat[0], seat[1], seat[3], seat[5]]
    i0 = m.mark()
    m.style(PLASTIC, 0.03, crease=55)
    rings = [[(x, hw, zt - 0.075), (x, hw, zt - 0.03), (x, hw - 0.035, zt), (x, -hw + 0.035, zt), (x, -hw, zt - 0.03), (x, -hw, zt - 0.075)] for x, zt, hw in seat]
    m.loft(rings)
    m.orient(i0)
    m.cap(rings[0], (1, 0, 0))
    m.cap(rings[-1], (-1, 0, 0))
    i0 = m.mark()
    m.style(PAINT, crease=35)
    poly = [(-0.13, 0.715), (-0.50, 0.715), (-0.46, 0.56), (-0.30, 0.50), (-0.15, 0.52)]
    m.fan([(x, 0.13, z) for x, z in poly], want=(0, 1, 0))
    for (xa, za), (xb, zb) in zip(poly, poly[1:] + poly[:1]) if hi else ():
        m.fan([(xa, 0.13, za), (xb, 0.13, zb), (xb, 0.09, zb), (xa, 0.09, za)], want=(xa + xb + 0.6, 0, za + zb - 1.2))
    m.mirror(i0)
    i0 = m.mark()
    m.style(PAINT, crease=50)
    tail = [(-0.48, 0.715, 0.125, 0.045), (-0.74, 0.735, 0.115, 0.04), (-0.905, 0.752, 0.075, 0.032)]
    rings = [section(x, cz, hw, hh, hh, 8 if hi else 6, 0.6) for x, cz, hw, hh in tail]
    m.loft(rings)
    m.orient(i0)
    m.cap(rings[0], (1, 0, 0))
    m.cap(rings[-1], (-1, 0, 0))
    m.style(TAIL)
    m.box(-0.935, -0.07, 0.715, -0.900, 0.07, 0.785, skip="X")
    # rear mudguard and the plate on its tail
    m.style(PLASTIC, 0.04, crease=50)
    rr = lambda a: 0.335 if a < 100 else lerp(0.335, 0.365, min(1.0, (a - 100) / 60))
    mudguard(m, M_RX, rr, 62, 172, 9 if hi else 5, 0.062, 0.018, 5 if hi else 3, inner=hi)
    m.style(BASE, CREAM)
    pc, pu = (-0.948, 0.0, 0.595), norm((0.20, 0.0, 0.98))
    pn = (-pu[2], 0.0, pu[0])
    m.fan([mad(mad(pc, pu, sv * 0.065), (0, 1, 0), su * 0.085) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))], want=pn)
    m.style(PLASTIC, 0.04)
    m.fan([mad(mad(mad(pc, pn, -0.006), pu, sv * 0.065), (0, 1, 0), su * 0.085) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))], want=mul(pn, -1))
    # rack behind the seat
    m.style(METAL, 0.5, crease=tc)
    lp = [(-0.60, 0.125, 0.745), (-0.70, 0.13, 0.80), (-0.955, 0.115, 0.805), (-0.99, 0.075, 0.805)]
    m.tube(lp + [my(p) for p in lp[::-1]], 0.009, 5 if hi else 3, caps=(False, False))
    for x in ((-0.78, -0.87) if hi else (-0.82,)):
        m.bar((x, -0.12, 0.805), (x, 0.12, 0.805), 0.014, 0.012, caps=(False, False))
    if hi:
        i0 = m.mark()
        m.bar((-0.80, 0.105, 0.80), (-0.76, 0.095, 0.74), 0.012, 0.012, caps=(False, False))
        m.mirror(i0)

    # ---- engine, frame, exhaust
    m.style(PLASTIC, 0.09)
    m.box(-0.20, -0.085, 0.20, 0.16, 0.085, 0.42)
    for (cx, s, r) in ((0.0, 1, 0.095), (-0.03, -1, 0.105)):
        i0 = m.mark()
        m.style(PLASTIC, 0.11, crease=40)
        c = (cx, s * 0.085, 0.31)
        m.lathe(c, (0, s, 0), (0, 0, 1), [(r, 0.0), (r, 0.03), (r - 0.022, 0.052), (0.0, 0.052)] if hi else [(r, 0.0), (r - 0.012, 0.045), (0.0, 0.05)], 10 if hi else 6)
        m.outward(i0, c)
    tilt = radians(12.0)
    cu, cf = (sin(tilt), 0.0, cos(tilt)), (cos(tilt), 0.0, -sin(tilt))
    cb = (0.07, 0.0, 0.42)
    m.style(PLASTIC, 0.08)
    m.obox(mad(cb, cu, 0.10), mul(cf, 0.055), (0, 0.058, 0), mul(cu, 0.10))
    if hi:
        m.style(PLASTIC, 0.12)
        for t in (0.05, 0.095, 0.14):
            m.obox(mad(cb, cu, t), mul(cf, 0.066), (0, 0.069, 0), mul(cu, 0.007))
    if hi:
        m.style(PLASTIC, 0.11)
        m.obox(mad(cb, cu, 0.215), mul(cf, 0.06), (0, 0.062, 0), mul(cu, 0.022))
    m.style(PLASTIC, 0.04)
    m.box(-0.24, -0.07, 0.44, -0.06, 0.07, 0.61)                                   # air box
    m.style(PLASTIC, 0.04, crease=tc)
    m.tube([(0.40, 0.0, 0.84), (0.20, 0.0, 0.42)], 0.02, ts, caps=(False, False), up=(0, 1, 0))     # down tube
    i0 = m.mark()
    m.style(PLASTIC, 0.04)
    m.bar((-0.14, 0.09, 0.335), (-0.57, 0.09, 0.30), 0.028, 0.045, caps=(False, hi))                # swing arm
    if hi:
        m.tube([(-0.14, 0.09, 0.40), (-0.50, 0.10, 0.70)], 0.013, 4, caps=(False, False), phase=pi / 4)     # seat stay
    m.style(METAL, 0.45, crease=tc)
    m.tube([(-0.52, 0.115, 0.32), (-0.37, 0.115, 0.69)], 0.021, ts, caps=(False, False), up=(0, 1, 0))   # shock
    m.style(RUBBER, crease=tc)
    m.tube([(0.02, 0.10, 0.285), (0.02, 0.275, 0.285)], 0.013, 4, caps=(False, True), phase=pi / 4)       # foot peg
    if hi:
        m.tube([(-0.33, 0.11, 0.41), (-0.33, 0.215, 0.41)], 0.011, 4, caps=(False, True), phase=pi / 4)   # pillion peg
        m.style(METAL, 0.55)                                                                               # leg guard
        m.tube([(0.26, 0.03, 0.55), (0.30, 0.22, 0.53), (0.31, 0.27, 0.42), (0.27, 0.25, 0.30), (0.20, 0.10, 0.24)], 0.011, 5, caps=(False, False))
        m.style(BASE, AMBER)                                                                               # indicators
        m.box(0.455, 0.125, 0.845, 0.495, 0.185, 0.885)
        m.box(-0.875, 0.10, 0.70, -0.84, 0.155, 0.735)
    m.mirror(i0)
    m.style(PLASTIC, 0.04)
    m.bar((-0.16, 0.085, 0.40), (-0.56, 0.085, 0.365), 0.012, 0.07, caps=(hi, hi))                  # chain guard, left
    m.style(METAL, 0.5, crease=50 if hi else 120)
    hp = [(0.13, -0.03, 0.56), (0.21, -0.06, 0.50), (0.235, -0.10, 0.33), (0.17, -0.13, 0.235), (-0.05, -0.145, 0.225), (-0.24, -0.158, 0.25)]
    if not hi:
        hp = [hp[0], hp[2], hp[3], hp[5]]
    m.tube(hp, 0.016, ts, caps=(False, False))
    m.tube([(-0.24, -0.158, 0.25), (-0.31, -0.165, 0.262), (-0.80, -0.178, 0.36), (-0.865, -0.18, 0.373)], [0.018, 0.052, 0.052, 0.034], 8 if hi else 5, caps=(False, True))

    rider(m, L)
    return m


def rider(m: Mesh, L: int):
    """A man upright on the seat, hands on the grips, feet on the pegs."""
    hi = L == 0
    nl = 12 if hi else 5
    nt = 14 if hi else 8
    lc = 60.0 if hi else 80.0             # five-sided limbs shade round
    # trunk: hips to the base of the neck, leaning a little forward
    spine = [(-0.315, 0.0, 0.80), (-0.31, 0.0, 0.88), (-0.29, 0.0, 1.03), (-0.262, 0.0, 1.22), (-0.24, 0.0, 1.35), (-0.230, 0.0, 1.405), (-0.220, 0.0, 1.445)]
    rad = [(0.105, 0.145), (0.122, 0.168), (0.102, 0.143), (0.118, 0.172), (0.100, 0.182), (0.085, 0.135), (0.058, 0.062)]
    if not hi:
        del spine[5], rad[5]
    R = sweep_rings(spine, rad, nt, up=(1, 0, 0))
    m.style(TROUSERS, crease=60)
    m.cap(R[0], (0, 0, -1))
    m.loft(R[0:2])
    m.style(SHIRT, crease=60)
    hem = [lerp3(spine[1], p, 1.04) for p in R[1]]
    m.loft([hem] + R[2:])
    m.cap(R[-1], (0, 0, 1))
    m.style(SKIN, crease=60)
    m.tube([(-0.218, 0.0, 1.44), (-0.20, 0.0, 1.525)], 0.052, 8 if hi else 6, caps=(False, False), up=(1, 0, 0))
    # the face: the front of the head, inside the helmet's opening
    hc, hr = M_HELMET
    ax = norm((0.75, 0.0, -0.66))
    fc = (-0.19, 0.0, 1.59)
    i0 = m.mark()
    rings = m.ellipsoid(fc, (0.098, 0.082, 0.118), ax, [28, 54, 80] if hi else [40, 80], 12 if hi else 6)
    m.cap(rings[0], ax)
    m.outward(i0, fc)
    # the open-face helmet: everything but a round opening over the face and neck
    m.style(HELMET, crease=60)
    th = [68, 82, 97, 113, 130, 148, 165] if hi else [68, 92, 118, 148]
    rings = m.ellipsoid(hc, hr, ax, th, 16 if hi else 8)
    m.cap(rings[-1], mul(ax, -1))
    i0 = m.mark()
    m.loft([rings[0], [lerp3(p, fc, 0.30) for p in rings[0]]])
    m.facing(i0, ax)
    if hi:
        m.bar((-0.092, 0.0, 1.672), (-0.022, 0.0, 1.652), 0.15, 0.012, up=(0.27, 0.0, 0.96))   # peak
    # arms
    i0 = m.mark()
    Sh, El, Wr = (-0.232, 0.180, 1.345), (-0.015, 0.262, 1.13), (0.205, 0.338, 1.078)
    d1 = norm(sub(El, Sh))
    Mid = lerp3(Sh, El, 0.55)
    R = sweep_rings([mad(Sh, d1, -0.025), Sh, Mid, El, Wr], [0.044, 0.055, 0.052, 0.042, 0.031], nl, up=(0, 1, 0))
    if not hi:
        R = R[1:]
    m.style(SHIRT, crease=lc)
    m.cap(R[0], mul(d1, -1))
    m.loft(R[:-2])
    cuff = [lerp3(Mid, p, 0.043 / 0.052) for p in R[-3]]
    m.loft([R[-3], cuff])
    m.style(SKIN, crease=lc)
    m.loft([cuff, R[-2], R[-1]])
    gx, gy, gz = 0.251, 0.333, 1.062
    m.box(gx - 0.04, gy - 0.05, gz - 0.032, gx + 0.04, gy + 0.05, gz + 0.032)                   # the hand over the grip
    # legs
    Hp, Kn, An = (-0.30, 0.095, 0.875), (0.115, 0.185, 0.815), (0.015, 0.215, 0.39)
    d1 = norm(sub(Kn, Hp))
    knee = fillet(Hp, Kn, An, 0.08, 2 if hi else 1)
    if hi:
        path = [mad(Hp, d1, -0.07), Hp, lerp3(Hp, Kn, 0.5)] + knee + [lerp3(Kn, An, 0.55), An]
        rad = [0.06, 0.088, 0.078, 0.064, 0.063, 0.058, 0.055, 0.046]
    else:
        path, rad = [Hp] + knee + [An], [0.088, 0.064, 0.058, 0.046]
    m.style(TROUSERS, crease=lc)
    R = sweep_rings(path, rad, nl, up=(0, 1, 0))
    m.loft(R)
    m.cap(R[0], mul(d1, -1))
    m.cap(R[-1], (0, 0, -1))
    m.style(BASE, SHOE, crease=50)
    m.tube([(-0.065, 0.213, 0.337), (0.05, 0.222, 0.333), (0.175, 0.235, 0.322)], [(0.04, 0.044), (0.042, 0.05), (0.026, 0.044)], 6 if hi else 4,
           phase=0.0 if hi else pi / 4)
    m.mirror(i0)


def moto_far(m: Mesh):
    """The far level: discs, a wedge, and the rider as boxes."""
    moto_wheel(m, M_FX, 0.04, 2)
    moto_wheel(m, M_RX, 0.04, 2)
    m.style(PLASTIC, 0.08)
    m.box(-0.24, -0.10, 0.20, 0.22, 0.10, 0.62, skip="Z")                                        # engine
    i0 = m.mark()                                                                                  # tank
    m.style(PAINT, crease=30)
    poly = [(0.32, 0.70), (0.27, 0.90), (0.05, 0.925), (-0.17, 0.80), (-0.17, 0.66)]
    A, B = [(x, 0.12, z) for x, z in poly], [(x, -0.12, z) for x, z in poly]
    m.fan(A, want=(0, 1, 0))
    m.fan(B, want=(0, -1, 0))
    for k in range(3):
        m.quad(A[k], A[k + 1], B[k + 1], B[k])
    m.outward(i0, (0.08, 0.0, 0.80))
    m.style(PLASTIC, 0.03)
    m.box(-0.995, -0.11, 0.70, -0.17, 0.11, 0.81, skip="X")                                      # seat and tail
    m.style(METAL, 0.5)
    m.bar(fork_pt(0.0), fork_pt(0.76), 0.19, 0.045, up=(cos(M_RAKE), 0.0, sin(M_RAKE)), caps=(False, False))
    g = M_GRIP
    m.bar(my(g), g, 0.03, 0.03, caps=(False, False))
    m.style(HEAD)
    m.fan([(0.58, -0.07, 0.80), (0.58, 0.07, 0.80), (0.58, 0.07, 0.95), (0.58, -0.07, 0.95)], want=(1, 0, 0))
    m.style(TAIL)
    m.fan([(-0.998, -0.06, 0.72), (-0.998, 0.06, 0.72), (-0.998, 0.06, 0.79), (-0.998, -0.06, 0.79)], want=(-1, 0, 0))
    # the rider
    hc, hr = M_HELMET
    m.style(SHIRT, crease=100)
    R = sweep_rings([(-0.31, 0.0, 0.84), (-0.235, 0.0, 1.40)], [(0.15, 0.22), (0.13, 0.24)], 4, up=(1, 0, 0), phase=pi / 4)
    m.loft(R)
    m.style(SHIRT)
    m.cap(R[1], (0, 0, 1))
    m.style(HELMET, crease=30)
    m.box(hc[0] - hr[0], -hr[1], 1.47, hc[0] + hr[0], hr[1], hc[2] + hr[2], skip="z")
    i0 = m.mark()
    for part, a, b, r in ((SHIRT, (-0.232, 0.180, 1.345), (-0.015, 0.262, 1.13), 0.06), (SKIN, (-0.015, 0.262, 1.13), (0.25, 0.335, 1.065), 0.045),
                          (TROUSERS, (-0.30, 0.10, 0.875), (0.115, 0.185, 0.815), 0.095), (TROUSERS, (0.115, 0.185, 0.815), (0.02, 0.215, 0.31), 0.07)):
        m.style(part, crease=130)
        m.tube([a, b], r, 3, caps=(False, False), up=(0, 1, 0), phase=pi / 2)
    m.mirror(i0)


# ================================================================================================ normals and occlusion
def finish(m: Mesh, reach: float, rays: int):
    """Drop unused points, then per corner: a normal, an occlusion and what the exporter needs."""
    used = sorted({i for t in m.T for i in t})
    re = {o: n for n, o in enumerate(used)}
    P = np.array([m.P[i] for i in used], np.float64)
    T = np.array([[re[i] for i in t] for t in m.T], np.int64)
    nt = len(T)
    part = np.array([s[0] for s in m.S], np.int64)
    col = np.array([s[1] for s in m.S], np.float64)
    grp = [s[2] for s in m.S]
    ccos = [s[3] for s in m.S]
    gain = np.array([s[4] for s in m.S], np.float64)
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    fx = np.cross(B - A, C - A)
    area2 = np.linalg.norm(fx, axis=1)
    fn = fx / np.maximum(area2, 1e-20)[:, None]

    def corner(a, b, c):
        u, v = b - a, c - a
        u /= np.maximum(np.linalg.norm(u, axis=1), 1e-20)[:, None]
        v /= np.maximum(np.linalg.norm(v, axis=1), 1e-20)[:, None]
        return np.arccos(np.clip((u * v).sum(1), -1, 1))
    cang = np.stack([corner(A, B, C), corner(B, C, A), corner(C, A, B)], 1)
    wgt = (area2[:, None] * cang).tolist()
    fnl = fn.tolist()
    inc: list = [[] for _ in range(len(P))]
    Tl = T.tolist()
    for ti, t in enumerate(Tl):
        for k in range(3):
            inc[t[k]].append((ti, k))
    ln = np.zeros((nt * 3, 3))
    for ti, t in enumerate(Tl):
        g, cc, n0 = grp[ti], ccos[ti], fnl[ti]
        for k in range(3):
            ax = ay = az = 0.0
            for tj, kj in inc[t[k]]:
                if grp[tj] != g:
                    continue
                nj = fnl[tj]
                if nj[0] * n0[0] + nj[1] * n0[1] + nj[2] * n0[2] < cc:
                    continue
                w = wgt[tj][kj]
                ax += nj[0] * w
                ay += nj[1] * w
                az += nj[2] * w
            l = sqrt(ax * ax + ay * ay + az * az)
            ln[ti * 3 + k] = (ax / l, ay / l, az / l) if l > 1e-12 else n0

    # occlusion: cosine-weighted rays from each corner, against the model and the ground
    bvh = BVHTree.FromPolygons([tuple(p) for p in P.tolist()], [tuple(t) for t in Tl], all_triangles=True)
    i = np.arange(rays) + 0.5
    u = i / rays
    rr, ph = np.sqrt(u), i * 2.399963229728653
    loc = np.stack([rr * np.cos(ph), rr * np.sin(ph), np.sqrt(1 - u)], 1)
    cen = (A + B + C) / 3
    cache: dict = {}
    ao = np.ones(nt * 3)
    for ti, t in enumerate(Tl):
        for k in range(3):
            n = ln[ti * 3 + k]
            key = (t[k], grp[ti], round(n[0] * 24), round(n[1] * 24), round(n[2] * 24))
            a = cache.get(key)
            if a is None:
                t1 = np.cross(n, (0.0, 0.0, 1.0) if abs(n[2]) < 0.9 else (1.0, 0.0, 0.0))
                t1 /= np.linalg.norm(t1)
                t2 = np.cross(n, t1)
                D = (loc[:, 0:1] * t1 + loc[:, 1:2] * t2 + loc[:, 2:3] * n).tolist()
                p = P[t[k]]
                o = tuple(p + n * 0.004 + (cen[ti] - p) * 0.03)
                occ = 0.0
                for d in D:
                    dist = bvh.ray_cast(o, d, reach)[3]
                    if d[2] < -1e-3 and o[2] > 0:
                        tg = -o[2] / d[2]
                        if tg < reach and (dist is None or tg < dist):
                            dist = tg
                    if dist is not None:
                        occ += 1.0 - (dist / reach) ** 2
                a = 1.0 - occ / rays
                cache[key] = a
            ao[ti * 3 + k] = a
    ao = AO_FLOOR + (1 - AO_FLOOR) * np.clip(ao, 0, 1) ** 1.2
    ao = np.clip(ao * np.repeat(gain, 3), AO_FLOOR, 1.0)
    return dict(P=P, T=T, ln=ln, ao=ao, part=part, col=col, name=m.name)


def suspects(d) -> int:
    """Triangles that look inside out: open sky behind them and none in front."""
    P, T = d["P"], d["T"]
    bvh = BVHTree.FromPolygons([tuple(p) for p in P.tolist()], [tuple(t) for t in T.tolist()], all_triangles=True)
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    fn = np.cross(B - A, C - A)
    fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-20)[:, None]
    cen = (A + B + C) / 3
    k = 12
    i = np.arange(k) + 0.5
    u = i / k
    loc = np.stack([np.sqrt(u) * np.cos(i * 2.4), np.sqrt(u) * np.sin(i * 2.4), np.sqrt(1 - u)], 1)
    bad = []
    for ti in range(len(T)):
        n = fn[ti]
        t1 = np.cross(n, (0.0, 0.0, 1.0) if abs(n[2]) < 0.9 else (1.0, 0.0, 0.0))
        t1 /= np.linalg.norm(t1)
        t2 = np.cross(n, t1)
        D = loc[:, 0:1] * t1 + loc[:, 1:2] * t2 + loc[:, 2:3] * n
        free = [0, 0]
        for side, sg in enumerate((1.0, -1.0)):
            o = tuple(cen[ti] + n * sg * 0.003)
            for dd in (D * sg).tolist():
                if o[2] + dd[2] * 8 < 0:          # the ground stops it
                    continue
                if bvh.ray_cast(o, dd, 8.0)[3] is None:
                    free[side] += 1
        if free[1] >= 4 and free[0] == 0:
            bad.append(ti)
    if bad:
        parts = {}
        for ti in bad:
            parts.setdefault(int(d["part"][ti]), []).append(ti)
        print(f"  {d['name']}: {len(bad)} triangles may face inward:", {p: len(v) for p, v in parts.items()})
        for ti in bad[:12]:
            print("    part", int(d["part"][ti]), "at", np.round(cen[ti], 3).tolist(), "normal", np.round(fn[ti], 2).tolist())
    return len(bad)


def to_object(d) -> bpy.types.Object:
    P, T, nt = d["P"], d["T"], len(d["T"])
    me = bpy.data.meshes.new(d["name"])
    me.from_pydata(P.tolist(), [], T.tolist())
    me.polygons.foreach_set("use_smooth", [True] * nt)
    uv0 = me.uv_layers.new(name="UVMap")
    uv0.data.foreach_set("uv", np.tile([0.0, 1.0], nt * 3))            # the exporter turns v over: zeros in the file
    uv1 = me.uv_layers.new(name="part")
    uv1.data.foreach_set("uv", np.stack([np.repeat(d["part"], 3).astype(np.float64), np.ones(nt * 3)], 1).reshape(-1))
    rgba = np.concatenate([np.repeat(d["col"], 3, axis=0), d["ao"][:, None]], 1)
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    ca.data.foreach_set("color", rgba.reshape(-1))
    me.color_attributes.active_color = ca
    me.normals_split_custom_set(d["ln"].tolist())
    me.update()
    ob = bpy.data.objects.new(d["name"], me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ============================================================================================== the file, read back
CT = {5126: ("<f4", 4), 5123: ("<u2", 2), 5125: ("<u4", 4), 5121: ("u1", 1), 5120: ("i1", 1), 5122: ("<i2", 2)}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path: Path):
    raw = path.read_bytes()
    n = struct.unpack_from("<I", raw, 12)[0]
    j = json.loads(raw[20:20 + n])
    blob = raw[20 + n + 8:]

    def get(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        dt, size = CT[a["componentType"]]
        nc = NCOMP[a["type"]]
        out = np.frombuffer(blob, dt, a["count"] * nc, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, nc)
        return out.astype(np.float64) / float(np.iinfo(out.dtype).max) if a.get("normalized") else out
    return j, get


def verify(path: Path) -> bool:
    j, get = read_glb(path)
    ok = True
    print(f"\n{path}  ({path.stat().st_size / 1024:.0f} kB)")
    for name, budget in BUDGET.items():
        nodes = [x for x in j["nodes"] if x.get("name") == name and "mesh" in x]
        if len(nodes) != 1:
            print(f"  {name}: {len(nodes)} nodes of that name")
            ok = False
            continue
        node = nodes[0]
        prims = j["meshes"][node["mesh"]]["primitives"]
        p = prims[0]
        at = p["attributes"]
        pos, nrm, colr, uv1 = (get(at[k]) for k in ("POSITION", "NORMAL", "COLOR_0", "TEXCOORD_1"))
        idx = get(p["indices"]).reshape(-1)
        tris = len(idx) // 3
        ident = not any(k in node for k in ("matrix", "translation", "rotation", "scale"))
        part = np.round(uv1[:, 0]).astype(int)
        lo, hi = pos.min(0), pos.max(0)
        head, tail = pos[part == HEAD][:, 0], pos[part == TAIL][:, 0]
        tp = pos[idx.reshape(-1, 3)]
        degenerate = int((np.linalg.norm(np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0]), axis=1) < 1e-10).sum())
        nlen = np.linalg.norm(nrm, axis=1)
        fnr = np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0])
        fnr /= np.maximum(np.linalg.norm(fnr, axis=1), 1e-20)[:, None]
        agree = float((nrm[idx.reshape(-1, 3)] * fnr[:, None, :]).sum(2).min())       # a vertex normal against its face
        # the one-sided metal: the trotro's tail pipe, the okada's silencer; both belong on the right, +z in the file
        if name.startswith("trotro"):
            pipe = pos[(part == METAL) & (pos[:, 0] < -2.3) & (pos[:, 1] < 0.4)]
        else:
            pipe = pos[(part == METAL) & (pos[:, 0] > -0.9) & (pos[:, 0] < -0.3) & (pos[:, 1] > 0.2) & (pos[:, 1] < 0.42) & (abs(pos[:, 2]) > 0.15)]
        uv0 = get(at["TEXCOORD_0"]) if "TEXCOORD_0" in at else np.zeros((1, 2))
        checks = {
            "one primitive": len(prims) == 1, "no material": "material" not in p, "identity": ident, "triangles": tris <= budget,
            "on the ground": abs(lo[1]) < 0.01, "centred": abs(lo[0] + hi[0]) < 0.03 and abs(lo[2] + hi[2]) < 0.03,
            "lamps": len(head) > 0 and len(tail) > 0 and head.min() > tail.max(), "rgba": colr.shape[1] == 4,
            "occlusion": colr[:, 3].min() >= AO_FLOOR - 0.01 and colr[:, 3].max() <= 1.0, "normals": abs(nlen - 1).max() < 0.02,
            "no slivers": degenerate == 0, "u16": len(pos) < 65536, "normals with faces": agree > 0.2, "uv0 zero": float(abs(uv0).max()) < 1e-6,
            "exhaust on the right (+z)": name in ("trotro_l1", "trotro_l2", "moto_l2") or (len(pipe) > 0 and pipe[:, 2].min() > 0.05), "part per face": bool((part[idx.reshape(-1, 3)].min(1) == part[idx.reshape(-1, 3)].max(1)).all()),
        }
        bad = [k for k, v in checks.items() if not v]
        ok &= not bad
        print(f"  {name:10s} {tris:5d} / {budget:5d} tris, {len(pos):5d} verts, x {lo[0]:+.3f}..{hi[0]:+.3f}  y {lo[1]:+.3f}..{hi[1]:+.3f}  z {lo[2]:+.3f}..{hi[2]:+.3f}")
        print(f"             parts {dict(sorted((int(k), int(v)) for k, v in zip(*np.unique(part, return_counts=True))))}")
        print(f"             rgb {colr[:, :3].min():.3f}..{colr[:, :3].max():.3f}  occlusion {colr[:, 3].min():.3f}..{colr[:, 3].max():.3f}  "
              f"head x >= {head.min() if len(head) else float('nan'):+.2f}, tail x <= {tail.max() if len(tail) else float('nan'):+.2f}  "
              f"occlusion mean {colr[:, 3].mean():.2f}  normal.face >= {agree:.2f}  {'FAILED: ' + ', '.join(bad) if bad else 'ok'}")
    return ok


# ====================================================================================================== pictures
PV_PAINT = {"trotro": (0.80, 0.62, 0.10), "moto": (0.45, 0.03, 0.03)}
PV_SHIRT = (0.16, 0.34, 0.55)
VIEWS = {"front": (-38, 14), "rear": (142, 16), "side": (-90, 4), "top": (-90, 88), "left": (38, 14)}     # azimuth from +X towards +Y, elevation


def preview_colours(ob, d):
    c = d["col"].copy()
    kind = d["name"].split("_")[0]
    c[d["part"] == PAINT] *= PV_PAINT[kind]
    c[d["part"] == SHIRT] *= PV_SHIRT
    c[d["part"] == GLASS] = (0.012, 0.016, 0.02)
    rgb = np.repeat(c, 3, axis=0) * (1 - 0.6 * (1 - d["ao"][:, None]))       # as the game applies the occlusion
    ca = ob.data.color_attributes.new("pv", "FLOAT_COLOR", "CORNER")
    ca.data.foreach_set("color", np.concatenate([rgb, np.ones((len(rgb), 1))], 1).reshape(-1))
    ob.data.color_attributes.active_color = ca


def load_px(path):
    img = bpy.data.images.load(str(path))
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1]


def save_px(a, path):
    rgb = np.clip(np.round(a[:, :, :3] * 255), 0, 255).astype(np.uint8)
    h, w = rgb.shape[:2]
    sub = rgb.copy()
    sub[:, 1:] -= rgb[:, :-1]
    raw = np.concatenate([np.ones((h, 1), np.uint8), sub.reshape(h, w * 3)], 1).tobytes()
    chunk = lambda tag, body: struct.pack(">I", len(body)) + tag + body + struct.pack(">I", zlib.crc32(tag + body) & 0xFFFFFFFF)
    Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))


def render_all(objs, data, out: Path, docs: bool):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light, sh.color_type = "STUDIO", "VERTEX"
    sh.show_backface_culling, sh.show_shadows, sh.show_cavity, sh.show_object_outline, sh.show_specular_highlight = True, False, False, False, True
    sc.display.render_aa = "8"
    sc.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("w")
    world.color = (0.36, 0.40, 0.44)
    sc.world = world
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens, cam.data.sensor_width, cam.data.clip_start, cam.data.clip_end = 70.0, 36.0, 0.1, 500.0
    for ob in objs.values():
        preview_colours(ob, data[ob.name])
    out.mkdir(parents=True, exist_ok=True)

    def shot(name, view, box_of, res, tag=None):
        sc.render.resolution_x, sc.render.resolution_y = res
        for ob in objs.values():
            ob.hide_render = ob.name != name
        P = data[box_of]["P"]
        lo, hi = P.min(0), P.max(0)
        c = Vector((lo + hi) / 2)
        az, el = (radians(v) for v in VIEWS[view])
        dirv = Vector((cos(el) * cos(az), cos(el) * sin(az), sin(el)))
        q = (-dirv).to_track_quat("-Z", "Y")
        right, up = q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0))
        hw = max(abs((Vector(p) - c).dot(right)) for p in [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        hh = max(abs((Vector(p) - c).dot(up)) for p in [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        tx = 18.0 / 70.0
        ty = tx * res[1] / res[0]
        dist = max(hw / tx, hh / ty) * 1.07 + float(np.linalg.norm(hi - lo)) / 2
        cam.location = c + dirv * dist
        cam.rotation_euler = q.to_euler()
        f = out / f"{tag or name}_{view}.png"
        sc.render.filepath = str(f)
        bpy.ops.render.render(write_still=True)
        return f

    for kind in ("trotro", "moto"):
        res = (960, 600) if kind == "trotro" else (800, 760)
        names = [kind, f"{kind}_l1", f"{kind}_l2"]
        rows = []
        for n in names:
            rows.append(np.concatenate([load_px(shot(n, v, kind, res)) for v in ("front", "rear", "side", "top")], 1))
        save_px(np.concatenate(rows, 0), out / f"{kind}_sheet.png")
        if docs:
            DOCS.mkdir(parents=True, exist_ok=True)
            big = (960, 600) if kind == "trotro" else (720, 684)
            v = [load_px(shot(kind, view, kind, big, tag=f"{kind}_big")) for view in ("front", "rear", "side", "left")]
            save_px(np.concatenate([np.concatenate(v[:2], 1), np.concatenate(v[2:], 1)], 0), DOCS / f"{kind}.png")
            lods = np.concatenate([r[:, : res[0] * 3] for r in rows], 0)       # near, middle, far by rows; halved
            hh, ww = lods.shape[0] // 2, lods.shape[1] // 2
            save_px(lods[: hh * 2, : ww * 2].reshape(hh, 2, ww, 2, 4).mean((1, 3)), DOCS / f"{kind}_lods.png")


# ============================================================================================================ main
def main():
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    fast = bool(arg("fast"))
    built = [build_trotro(0), build_trotro(1), build_trotro(2), build_moto(0), build_moto(1), build_moto(2)]
    data, objs = {}, {}
    flipped = 0
    for m in built:
        d = finish(m, 1.0 if m.name.startswith("trotro") else 0.6, 16 if fast else 48)
        data[m.name] = d
        objs[m.name] = to_object(d)
        print(f"{m.name}: {len(d['T'])} triangles ({time.time() - t0:.1f} s)")
        if arg("check"):
            flipped += suspects(d)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        OUT.unlink()
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_apply=False, use_selection=False,
                              export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True, export_texcoords=True, export_normals=True, export_tangents=False,
                              export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False, export_extras=False)
    ok = verify(OUT)
    pv = arg("preview")
    if pv or arg("docs"):
        render_all(objs, data, Path(pv) if isinstance(pv, str) else Path(tempfile.mkdtemp(prefix="accra_vehicles_")), bool(arg("docs")))
    print(f"done in {time.time() - t0:.1f} s" + (f", {flipped} suspect triangles" if arg("check") else ""))
    if not ok:
        raise SystemExit("accra_vehicles.glb does not meet its contract (see above)")


if __name__ == "__main__":
    main()
