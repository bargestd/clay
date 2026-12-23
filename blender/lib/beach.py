"""Parts for the two beaches' hand-built bars (blender/landmarks/labadi_beach.py, laboma_beach.py; the plan of each site:
beach_plan.py): a bar with one or two storeys on real posts, its counter and back shelf, balustrades of cane,
timber, steel and cast concrete, roofs of corrugated zinc on rafters and purlins, layered thatch, plinths that follow the
game's ground (blender/sites/<id>-heights.json, the terrain sampled every 2 m), flights of steps down to it, lettering.

Everything is laid out in a frame of its own building: u along the shore, v inland (the sea is at -v), z over the
anchor's ground. A script sets LOW (BEACH_LOW=1) for the plain version Low and Medium draw: the same masses, roofs and
colours, without rafters and balusters.

The goods, stools and tables are the trade stands': write_bars() tells them where (blender/sites/beach-bars.json)."""
import json
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

import accra as A
import beach_plan as PLAN
import thatch as T
from barkit import Kit
import barkit
import bar_styles as BL

LOW = bool(os.environ.get("BEACH_LOW"))
W = lambda: None        # (the palette: W.<name>, filled by start())


class Site:
    def pane(self):
        """a chiller's door: glass one sees the bottles through"""
        self.used_g = True
        return A.clear("#8ea39b", 0.05, 0.4)


S = Site()


def start(lid, key):
    A.reset()
    S.lid, S.key = lid, key
    S.site = A.site(lid)
    h = json.loads((A.ROOT / "blender/sites" / f"{lid}-heights.json").read_text())
    S.h = h
    S.b, S.g = A.Builder(key), A.Builder(key + "_glass")
    S.c = A.col(key)
    S.G, S.X, S.L = A.col_ground(), A.col_solid(), A.col_slope()
    S.near, S.cords = {}, []
    S.keep = []
    S.edges, S.heads = [], []                       # raised floors' edges to close under, and the heads of the steps up to them
    S.bars, S.cur, S.sol = [], None, []           # the bars' records, the one being built, every solid's outline and span
    S.open = []                                   # the shelters that belong to no bar: their bulbs, for the lights, and their floors
    S.used_g = False
    S.lamp = None
    S.low, S.look, S.kit, S.kits, S.fringe, S.plain = LOW, None, None, [], None, None      # (the bars' fittings: bar_styles.py)
    S.bid, S.posts = None, []                       # (the bar being built: its id, its posts, dressed at its end)
    S.tops = []                                      # every post, for tools/look/postcheck.py: does something rest on it?
    S.rnd = random.Random(20261222)
    S.g0 = raw(0.0, 0.0)
    S.lift = 0.0
    palette()


def raw(x, y):
    h = S.h
    fx, fy = (x - h["x0"]) / h["step"], (y - h["y0"]) / h["step"]
    i, j = min(max(int(fx), 0), h["w"] - 2), min(max(int(fy), 0), h["h"] - 2)
    tx, ty = min(max(fx - i, 0), 1), min(max(fy - j, 0), 1)
    a = h["cm"]
    k = j * h["w"] + i
    return ((a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + h["w"]] * (1 - tx) + a[k + h["w"] + 1] * tx) * ty) / 100


def H(x, y):
    """the game's ground, metres over the anchor's"""
    return raw(x, y) - S.g0


def palette():
    op = A.op
    W.zinc = op("zinc", "#a9adad", wear=0.25)
    W.zincold = op("zinc", "#9a948a", wear=0.55)
    W.rusty = op("zinc", "#a08a6c", wear=0.8, rough=0.6, metal=0.4)
    W.tan = op("zinc", "#bfa27c", wear=0.3, rough=0.6, metal=0.15)
    W.tan2 = op("zinc", "#c9b48f", wear=0.18, rough=0.6, metal=0.15)
    W.green = op("zinc", "#2f8f4c", wear=0.12, rough=0.55, metal=0.1)
    W.greenold = op("zinc", "#4d8462", wear=0.35, rough=0.6, metal=0.1)
    W.navy = op("zinc", "#3b4757", wear=0.12, rough=0.5, metal=0.25)
    W.blue = op("zinc", "#3f6f9f", wear=0.2, rough=0.55, metal=0.15)
    W.paleblue = op("zinc", "#a5bfcb", wear=0.22, rough=0.55, metal=0.2)
    W.red = op("zinc", "#a04a40", wear=0.25, rough=0.6, metal=0.1)
    W.grey = op("zinc", "#6d7278", wear=0.25, rough=0.55, metal=0.3)
    W.bamboo = op("bamboo", "#cda062", wear=0.25)
    W.bamboodk = op("bamboo", "#9c7a48", wear=0.4)
    W.cane = op("wood", "#c4a468", rough=0.55, wear=0.15)
    W.timber = op("wood", "#8d6b47", rough=0.75, wear=0.3)
    W.orange = op("wood", "#b0682f", rough=0.6, wear=0.2)
    W.pole = op("wood", "#7b6248", rough=0.85, wear=0.3)          # (round poles with their bark off)
    W.dark = op("wood", "#4c3626", rough=0.7, wear=0.2)
    W.grid = op("wood", "#9b8c79", rough=0.85, wear=0.4)       # weathered boards underfoot
    W.white = op("render", "#ece8de", rough=0.8, wear=0.35)
    W.postw = op("render", "#ece8de", rough=0.6, wear=0.06)       # (gloss on a post: a wall's clouds of dirt read as mould on it)
    W.postg = op("render", "#2e8b57", rough=0.55, wear=0.04)
    W.plaster = op("render", "#ddd6c6", rough=0.9, wear=0.3)
    W.cream = op("render", "#e2cfa4", rough=0.85, wear=0.4)
    W.pinkw = op("render", "#d9a28c", rough=0.85, wear=0.4)
    W.bluew = op("render", "#7fb0c4", rough=0.85, wear=0.4)
    W.yellow = op("render", "#e3b94a", rough=0.8, wear=0.35)
    W.black = op("render", "#26262a", rough=0.6, wear=0.1)
    W.tankp = op("render", "#1f2022", rough=0.5, wear=0.1)
    W.block = op("concrete", "#a29a8c", wear=0.2)
    W.blockw = op("concrete", "#a8a092", wear=0.12)              # (a bar's own block walls: kept, not streaked black)
    W.conc = op("concrete", "#b3ab9c", wear=0.16)
    W.paint = op("render", "#2e8b57", rough=0.6, wear=0.2)
    W.steel = op("metal", "#4a4d50", rough=0.5, metal=0.6)
    W.steelw = op("metal", "#e4e6e4", rough=0.5, metal=0.2)
    W.steelb = op("metal", "#2f6cb0", rough=0.5, metal=0.2)
    W.redtile = op("tile", "#8a4a3b", rough=0.75)                # (sun-bleached clay, not orange)
    W.shingle = op("tile", "#6a6d70", rough=0.8)
    W.floor = op("tile", "#b98d6c", rough=0.6)
    W.floorg = op("concrete", "#9d9285", rough=0.75, wear=0.16)
    W.pave = op("tile", "#c8aa84", rough=0.7)
    W.pooltile = op("tile", "#5cc0cf", rough=0.4)
    W.canvas = op("render", "#f2efe6", rough=0.9, wear=0.12)
    W.magenta = op("render", "#c01f74", rough=0.85, wear=0.1)
    W.glow = op("lit", "#b98a55", rough=0.8, metal=0.0)
    W.lamp = op("lamp", "#ffd9a0")
    W.bnavy = op("render", "#1f3150", rough=0.6, wear=0.1)         # (signboards: flat, as the lettering lies on them)
    W.bred = op("render", "#9c2f28", rough=0.6, wear=0.1)
    W.letter = op("render", "#f4e9c6", rough=0.6, wear=0.05)
    W.letter2 = op("render", "#f2c230", rough=0.6, wear=0.05)
    W.glass = A.gl("#39444a", 0.4, rooms=True)


# ---------------------------------------------------------------------------------------------------- the frame
class F:
    """A building's own axes over its place in the plan: (x, y, width, depth, degrees)."""

    def __init__(self, box, z=0.0):
        self.x, self.y, self.w, self.d, self.a = box
        self.z = z
        r = math.radians(self.a)
        self.cs, self.sn = math.cos(r), math.sin(r)
        self.u0, self.u1, self.v0, self.v1 = -self.w / 2, self.w / 2, -self.d / 2, self.d / 2

    def P(self, u, v, z=0.0):
        return (self.x + self.cs * u - self.sn * v, self.y + self.sn * u + self.cs * v, self.z + z)

    def g(self, u, v):
        """the ground at (u, v), over the frame's own level"""
        p = self.P(u, v)
        return H(p[0], p[1]) - self.z

    def range(self, u0=None, u1=None, v0=None, v1=None):
        """the lowest and highest ground under a part of it (over the frame's level)"""
        u0 = self.u0 if u0 is None else u0; u1 = self.u1 if u1 is None else u1
        v0 = self.v0 if v0 is None else v0; v1 = self.v1 if v1 is None else v1
        nu, nv = max(2, int(abs(u1 - u0) / 1.5) + 1), max(2, int(abs(v1 - v0) / 1.5) + 1)
        q = [self.g(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv) for i in range(nu + 1) for j in range(nv + 1)]
        return min(q), max(q)


def on_ground(box, over=0.14):
    """a frame at the highest ground under its plan"""
    f = F(box)
    f.z = f.range()[1] + over
    return f


def split(box, n, axis="v"):
    """a plan box cut into n along v (or u), from the sea back"""
    x, y, w, d, a = box
    f = F(box)
    out = []
    for i in range(n):
        if axis == "v":
            p = f.P(0, f.v0 + d * (i + 0.5) / n); out.append((p[0], p[1], w, d / n, a))
        else:
            p = f.P(f.u0 + w * (i + 0.5) / n, 0); out.append((p[0], p[1], w / n, d, a))
    return out


# ---------------------------------------------------------------------------------------------------- pieces
def box(f, u0, u1, v0, v1, z0, z1, m, top=None, solid=False, ground=False, bottom=True, bld=None):
    u0, u1 = min(u0, u1), max(u0, u1); v0, v1 = min(v0, v1), max(v0, v1)
    ring = [f.P(u0, v0)[:2], f.P(u1, v0)[:2], f.P(u1, v1)[:2], f.P(u0, v1)[:2]]
    if m is not None:
        (bld or S.b).prism(ring, f.z + z0, f.z + z1, m, top or m, bottom=bottom)
    if solid:
        S.c.prism(ring, f.z + z0, f.z + z1, S.X, S.X)
        S.sol.append((ring, f.z + z0, f.z + z1))
    if ground:
        S.c.polygon(ring, f.z + z1, S.L)


def face(f, pts, m, bld=None):
    (bld or S.b).face([f.P(*p) for p in pts], m)


def solid_face(f, pts):
    """a face people cannot walk through"""
    q = [f.P(*p) for p in pts]
    S.c.face(q, S.X)
    S.sol.append(([p[:2] for p in q], min(p[2] for p in q), max(p[2] for p in q)))


def beam(f, p, q, r, m, r2=None):
    """a square stick between two points of the frame (u, v, z), half widths r across and r2 up. Sticks of the wood and
    steel of the frames (rafters, purlins, joists, rails) are one instanced box a material, drawn near only"""
    r2 = r2 or r
    a, b = Vector(f.P(*p)), Vector(f.P(*q))
    if (b - a).length < 0.02:
        return
    t = (b - a).normalized()
    s = t.cross(Vector((0, 0, 1)))
    s = Vector((f.cs, f.sn, 0)) if s.length < 1e-4 else s.normalized()
    n = s.cross(t).normalized()
    for k in ("cane", "timber", "dark", "orange", "steel"):
        if not LOW and m is getattr(W, k):
            c = [s * 2 * r, -n * 2 * r2, t * (b - a).length]
            S.near.setdefault("stick_" + k, []).append(Matrix(((c[0][0], c[1][0], c[2][0], a[0]), (c[0][1], c[1][1], c[2][1], a[1]), (c[0][2], c[1][2], c[2][2], a[2]), (0, 0, 0, 1))))
            return
    c = [(-r, -r2), (r, -r2), (r, r2), (-r, r2)]
    A0, B0 = [a + s * i + n * j for i, j in c], [b + s * i + n * j for i, j in c]
    for i in range(4):
        j = (i + 1) % 4
        S.b.face([A0[i], A0[j], B0[j], B0[i]], m)
    S.b.face(A0[::-1], m); S.b.face(B0, m)


def _whose():
    """the lines that lay this post, from the inside out"""
    k, out = sys._getframe(2), []
    while k and len(out) < 3:
        out.append(f"{os.path.basename(k.f_code.co_filename)}:{k.f_lineno}")
        k = k.f_back
    return " < ".join(out)


def round_post(f, u, v, z0, z1, r, m, seg=6, solid=True, foot=None):
    x, y, _ = f.P(u, v)
    S.tops.append((S.bid or "", round(x, 3), round(y, 3), round(f.z + z0, 3), round(f.z + z1, 3), r, _whose()))
    if LOW:
        seg = 4
    # (a wooden one is a scanned pole near by, one mesh drawn out to each: the plain prism is what is left of it far off, inside it)
    wood = None if LOW or not S.kits else "timber" if m is W.timber else "cane" if m is W.cane else None
    if wood:
        near("stick_post_" + wood + ("_thick" if r > 0.105 else ""), f, (u, v, z0), (u, v, z1), (r, r, 1))
    q = r * 0.9 if wood else r
    ring = [(x + q * math.cos(2 * math.pi * k / seg), y + q * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    S.b.prism(ring, f.z + z0, f.z + z1, m, None)
    if foot and not LOW and z0 < 0.01:
        box(f, u - r * 1.35, u + r * 1.35, v - r * 1.35, v + r * 1.35, z0, z0 + 0.22, foot)
    if solid:
        box(f, u - r, u + r, v - r, v + r, z0, z1, None, solid=True)


def sq_post(f, u, v, z0, z1, r, m, solid=True):
    x, y, _ = f.P(u, v)
    S.tops.append((S.bid or "", round(x, 3), round(y, 3), round(f.z + z0, 3), round(f.z + z1, 3), r, _whose()))
    box(f, u - r, u + r, v - r, v + r, z0, z1, m, solid=solid)


def plain_kit(f):
    """the kit the plain buildings' painted feet and shut doors go into: one for the whole site"""
    if S.plain is None:
        S.plain = Kit(f, LOW, 11)
        S.kits.append(("plain", S.plain))
    S.plain.f = f
    return S.plain


def wall(f, axis, at, a0, a1, z0, z1, m, t=0.15, holes=(), solid=True, trim=None, pane=None, lining=0, plain=None):
    """A wall with thickness along u (axis "u", at a v) or along v, with openings (from, to, sill, head). `plain`: an outer
    wall of a building nobody goes into: its painted foot, its doors shut (bar_styles.py plain_wall's options)"""
    if plain is not None:
        BL.plain_wall(plain_kit(f), f, axis, at, t, a0, a1, z1, list(holes), **plain)
    def part(a, b, lo, hi):
        if b - a < 0.02 or hi - lo < 0.02:
            return
        if axis == "u":
            box(f, a, b, at - t / 2, at + t / 2, lo, hi, m, solid=solid)
        else:
            box(f, at - t / 2, at + t / 2, a, b, lo, hi, m, solid=solid)
        if lining:                                           # plaster on the room's side (+1: towards +u or +v)
            w = at + lining * (t / 2 + 0.006)
            face(f, [(a, w, lo), (b, w, lo), (b, w, hi), (a, w, hi)] if axis == "u" else [(w, a, lo), (w, b, lo), (w, b, hi), (w, a, hi)], W.plaster)
    x = a0
    for (h0, h1, lo, hi) in sorted(holes):
        part(x, h0, z0, z1)
        part(h0, h1, z0, lo)
        part(h0, h1, hi, z1)
        if trim and not LOW:
            for (p, q, r, s) in ((h0 - 0.08, h1 + 0.08, hi, hi + 0.1), (h0 - 0.08, h1 + 0.08, lo - 0.08, lo)):
                if r > z0 + 0.02:
                    if axis == "u":
                        box(f, p, q, at - t / 2 - 0.03, at + t / 2 + 0.03, r, s, trim)
                    else:
                        box(f, at - t / 2 - 0.03, at + t / 2 + 0.03, p, q, r, s, trim)
        if pane and lo > z0 + 0.3:
            S.used_g = True
            if axis == "u":
                box(f, h0, h1, at - 0.02, at + 0.02, lo, hi, W.glass, bld=S.g)
            else:
                box(f, at - 0.02, at + 0.02, h0, h1, lo, hi, W.glass, bld=S.g)
        x = h1
    part(x, a1, z0, z1)


def plinth(f, m=None, top=None, u0=None, u1=None, v0=None, v1=None, z=0.0, skirt=0.6):
    """The floor a building stands on: its slab down into the lowest ground round it."""
    u0 = f.u0 if u0 is None else u0; u1 = f.u1 if u1 is None else u1
    v0 = f.v0 if v0 is None else v0; v1 = f.v1 if v1 is None else v1
    lo = min(f.range(u0, u1, v0, v1)[0], z) - skirt
    box(f, u0, u1, v0, v1, lo, z, m or W.block, top or W.floorg, ground=True, bottom=False)
    ring = [f.P(u0, v0)[:2], f.P(u1, v0)[:2], f.P(u1, v1)[:2], f.P(u0, v1)[:2]]
    S.edges.append((f, ring, f.z + lo, f.z + z))


def close_edges():
    """The colliders under the raised floors' edges: up to just under the floor wherever it is too high to step onto, so
    nobody walks in beneath it; lower at the head of steps and where one steps straight on"""
    for f, ring, lo, top in S.edges:
        for i, a in enumerate(ring):
            b = ring[(i + 1) % len(ring)]
            n = max(1, round(math.dist(a, b) / 0.3))
            at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            hs = []
            for k in range(n):
                x, y = at((k + 0.5) / n)
                step = top - min(H(*at(k / n)), H(*at((k + 1) / n))) <= 0.3
                for p, q in S.heads:
                    d = (q - p).xy; t = max(0.0, min(1.0, (Vector((x, y)) - p.xy).dot(d) / max(d.length_squared, 1e-6)))
                    step = step or (abs(p.z - top) < 0.1 and (Vector((x, y)) - p.xy - d * t).length < 0.4)
                hs.append(top - (0.35 if step else 0.06))
            k = 0
            while k < n:
                m = k
                while m < n and hs[m] == hs[k]:
                    m += 1
                if hs[k] > lo + 0.05:
                    p, q = at(k / n), at(m / n)
                    S.c.quad((p[0], p[1], lo), (q[0], q[1], lo), (q[0], q[1], hs[k]), (p[0], p[1], hs[k]), S.X)
                k = m


def outline(f, u0, u1, v0, v1):
    S.keep.append([f.P(u, v)[:2] for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))])


def flight(f, u, v, w, z, m=None, way="front", rail=None, open_=False, to=None, keep=True):
    """Steps from a floor's edge at (u, v, z) down to the ground (or to the level `to`), going out to the sea (front),
    inland (back) or to a side (left, right). Returns how far out they land."""
    du, dv = {"front": (0, -1), "back": (0, 1), "left": (-1, 0), "right": (1, 0)}[way]
    m = m or W.conc
    run, rise = 0.29, 0.17
    n = 0
    while n < 60:
        n += 1
        g = to if to is not None else f.g(u + du * run * n, v + dv * run * n)
        if z - rise * n <= g + 0.05:
            break
    g = to if to is not None else f.g(u + du * run * n, v + dv * run * n)
    r = (z - g) / n
    su, sv = abs(dv) * w / 2, abs(du) * w / 2
    if LOW:                                                                    # treads and risers between two plain sides
        a, b = (u, v), (u + du * run * n, v + dv * run * n)
        for i in range(n - 1):
            zz, p, q = z - r * (i + 1), run * i, run * (i + 1)
            e = [(u + du * x + k * su, v + dv * x + k * sv) for x, k in ((p, -1), (p, 1), (q, 1), (q, -1))]
            face(f, [(*c, zz) for c in e], m)
            face(f, [(*e[3], zz), (*e[2], zz), (*e[2], zz - r), (*e[3], zz - r)], m)
        for k in (-1, 1):
            face(f, [(a[0] + k * su, a[1] + k * sv, z), (b[0] + k * su, b[1] + k * sv, g), (b[0] + k * su, b[1] + k * sv, g - 0.8), (a[0] + k * su, a[1] + k * sv, g - 0.8)], m)
    else:
        for i in range(n - 1):
            zz = z - r * (i + 1)
            a, b = run * i, run * (i + 1) + (0.03 if open_ else 0.0)
            u0, u1 = (u + du * a, u + du * b) if du else (u - w / 2, u + w / 2)
            v0, v1 = (v + dv * a, v + dv * b) if dv else (v - w / 2, v + w / 2)
            box(f, u0, u1, v0, v1, zz - 0.05 if open_ else min(g, f.g(u, v)) - 0.6, zz, m, bottom=open_)
        if open_:
            for k in (-1, 1):
                beam(f, (u + k * su * 0.96, v + k * sv * 0.96, z - 0.2), (u + du * run * n + k * su * 0.96, v + dv * run * n + k * sv * 0.96, g - 0.12), 0.04, W.dark, 0.13)
    a, b = (u, v), (u + du * run * n, v + dv * run * n)
    # (ramps, stairs and floors are solid to the game, not ground: as ground, whose inner edges it evens out, their edges
    # caught the player in 144 of 477 walks: wasm/accra-phys/examples/barwalk.rs)
    S.c.face([f.P(a[0] - su, a[1] - sv, z), f.P(a[0] + su, a[1] + sv, z), f.P(b[0] + su, b[1] + sv, g), f.P(b[0] - su, b[1] - sv, g)], S.L)
    S.heads.append((Vector(f.P(a[0] - su, a[1] - sv, z)), Vector(f.P(a[0] + su, a[1] + sv, z))))
    if z - g > 0.3:                                                            # (its sides shut: nobody walks in under it)
        for k in (-1, 1):
            S.c.face([f.P(a[0] + k * su, a[1] + k * sv, z - 0.1), f.P(b[0] + k * su, b[1] + k * sv, g - 0.1), f.P(b[0] + k * su, b[1] + k * sv, g - 0.7), f.P(a[0] + k * su, a[1] + k * sv, g - 0.7)], S.X)
    if rail and not LOW:
        for k in (-1, 1):
            p, q = (a[0] + k * su, a[1] + k * sv, z), (b[0] + k * su, b[1] + k * sv, g)
            beam(f, (p[0], p[1], p[2] + 0.95), (q[0], q[1], q[2] + 0.95), 0.035, rail)
            m_ = max(1, round(run * n / 1.3))
            for i in range(m_ + 1):
                t = i / m_
                beam(f, (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t - 0.15), (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + 0.95), 0.03, rail)
    if keep:
        outline(f, min(a[0] - su, b[0] - su), max(a[0] + su, b[0] + su), min(a[1] - sv, b[1] - sv), max(a[1] + sv, b[1] + sv))
    return run * n


# ---------------------------------------------------------------------------------------------------- repeated parts (near_*)
def near(kind, f, p, q=None, scale=(1, 1, 1), turn=0.0):
    """one of a repeated part: standing at p, or (canes) run from p to q. The plain model has the lamps and the stools, in
    few faces (plain_near), and the cords they hang on"""
    if LOW and kind == "lamp_cord":
        a, b = Vector(f.P(*p)), Vector(f.P(*q))
        if abs(b.z - a.z) > max(0.2, 3 * (b.xy - a.xy).length):
            d = Vector((f.cs, f.sn, 0.0)) * 0.006 if hasattr(f, "cs") else Vector((0.006, 0, 0))
            S.cords.append([tuple(a - d), tuple(a + d), tuple(b + d), tuple(b - d)])
        return
    if LOW and not (q is None and kind.startswith(("lamp_", "stool_"))):
        return
    a = Vector(f.P(*p) if f else p)                         # (no frame: p and q where they stand)
    if q is None:
        m = Matrix.Translation(a) @ Matrix.Rotation(math.radians(f.a) + turn, 4, "Z") @ Matrix.Diagonal((*scale, 1))
    else:
        d = Vector(f.P(*q) if f else q) - a
        m = Matrix.Translation(a) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Diagonal((scale[0], scale[1], d.length, 1))
    S.near.setdefault(kind, []).append(m)


def _tube(prof, seg):
    tris = []
    ring = lambda r, z: [(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z) for k in range(seg)]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        a, b = ring(r0, z0), ring(r1, z1)
        for k in range(seg):
            j = (k + 1) % seg
            if r0 > 1e-6: tris.append((a[k], a[j], b[j]))
            if r1 > 1e-6: tris.append((a[k], b[j], b[k]))
    return tris


def _bx(x0, x1, y0, y1, z0, z1):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    out = []
    for a, b, c, d in ((4, 5, 6, 7), (3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        out += [(v[a], v[b], v[c]), (v[a], v[c], v[d])]
    return out


def _flat_mesh(name, tris, mat):
    me = A.template_mesh(name, [], mat)
    me.from_pydata([p for t in tris for p in t], [], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(tris))])
    me.update()
    return me


def plain_of(kind, me):
    """a repeated part in few faces, from its own mesh: [(points, faces, look, smooth)]. Its outline turned round in four to
    six sides, each band in the look most of it has, its foot lit where a bulb is in it; a stool stands on strips where it
    has legs"""
    P = [v.co for v in me.vertices]
    look_of = {m.name: m for m in me.materials}
    mats = [m.name for m in me.materials]
    z0, z1 = min(p.z for p in P), max(p.z for p in P)
    H = z1 - z0
    faces = [(p.center.copy(), p.normal.copy(), p.area, mats[p.material_index]) for p in me.polygons]
    lit = {}
    for c, n, a, m in faces:
        if m.startswith("op_lamp"):
            lit[m] = lit.get(m, 0) + a
    glow = max(lit, key=lit.get) if lit else None
    shine = look_of.get(glow)

    def wide(a, b):
        return max((math.hypot(p.x, p.y) for p in P if z0 + H * a - 1e-4 <= p.z <= z0 + H * b + 1e-4), default=0.0)

    def most(a, b):
        by = {}
        for c, n, s, m in faces:
            if z0 + H * a <= c.z <= z0 + H * b and n.x * c.x + n.y * c.y >= -1e-6:
                by[m] = by.get(m, 0) + s
        return look_of[max(by, key=by.get) if by else glow or mats[0]]

    def turned(prof, seg, foot=None, head=None):
        """`prof` from the top down: (radius, z), then (radius, z, the look of the band down to it)"""
        ring = lambda r, z: [(r * math.cos(2 * math.pi * (k + 0.5) / seg), r * math.sin(2 * math.pi * (k + 0.5) / seg), z) for k in range(seg)]
        out = []
        for p, (rb, zb, m) in zip(prof, prof[1:]):
            ra, za = p[:2]
            top, low = [(0.0, 0.0, za)] if ra < 1e-4 else ring(ra, za), [(0.0, 0.0, zb)] if rb < 1e-4 else ring(rb, zb)
            n, f = len(top), []
            for k in range(seg):
                j = (k + 1) % seg
                f.append((n, j, k) if len(low) == 1 else (n + k, n + j, 0) if n == 1 else (n + k, n + j, j, k))
            out.append((top + low, f, m, True))
        if head:
            out.append((ring(*prof[0][:2]), [tuple(range(seg))], head, False))
        if foot:
            out.append((ring(*prof[-1][:2])[::-1], [tuple(range(seg))], foot, False))
        return out
    R = wide(0, 1)
    if kind.startswith("stool_"):
        seat, e = most(0.86, 1), wide(0.9, 1)
        top = [(e, z1), (e, z0 + H * 0.9, seat)]
        if kind[6:] in ("log", "drum", "crate"):
            return turned([top[0], (wide(0.4, 0.6) or R, z0 + H * 0.5, most(0.3, 0.8)), (wide(0, 0.06), z0, most(0, 0.5))], 6, None, seat)
        out = turned(top, 6, None, seat)
        a, b, m = wide(0, 0.05), wide(0.76, 0.86) * 0.85, most(0.1, 0.8)
        for k in range(4):
            c, s = math.cos(math.pi / 2 * k + math.pi / 4), math.sin(math.pi / 2 * k + math.pi / 4)
            zt = z0 + H * 0.92
            out.append(([(a * c + 0.018 * s, a * s - 0.018 * c, z0), (a * c - 0.018 * s, a * s + 0.018 * c, z0), (b * c - 0.018 * s, b * s + 0.018 * c, zt), (b * c + 0.018 * s, b * s - 0.018 * c, zt)], [(0, 1, 2, 3)], m, False))
        return out
    if R < 0.06:                                             # (a bulb, a jar: two points and a waist)
        mid = max((0.35, 0.5, 0.62), key=lambda t: wide(t - 0.1, t + 0.1))
        return turned([(0.0, z1), (R, z0 + H * mid, shine or most(mid, 1)), (0.0, z0, shine or most(0, mid))], 5)
    a, b, c = wide(0.86, 1), wide(0.4, 0.62), wide(0, 0.12)
    return turned([(a, z1), (b or (a + c) / 2, z0 + H * 0.5, most(0.5, 1)), (max(c, 0.02), z0, most(0, 0.5))], 6, shine)


def plain_near():
    """the plain model's lamps and stools, part of it (no instancing there: src/gen/landmark.ts)"""
    if not S.near and not S.cords:
        return
    shapes = BL.near_shapes()
    k = Kit(BL.B._Flat(), True, 5)
    n = {}
    for kind, ms in S.near.items():
        q = plain_of(kind, shapes[kind])
        for m in ms:
            for pts, faces, mat, smooth in q:
                ix = k.add([m @ Vector(p) for p in pts])
                for f in faces:
                    k.face([ix[i] for i in f], [(0.15 + 0.6 * (pts[i][0] + pts[i][1]), 0.15 + 0.4 * (pts[i][2] + pts[i][1])) for i in f], mat, smooth)
        n[kind] = (len(ms), sum(len(f) - 2 for _, fs, _, _ in q for f in fs))
    for pts in S.cords:
        k.quad(pts, [(0, 0), (1, 0), (1, 1), (0, 1)], BL.DARK)
    k.done("plain_near")
    print("  plain lamps and stools:", sum(a * b for a, b in n.values()), "triangles,", len(S.cords), "cords;", ", ".join(f"{q[5:] if q.startswith('lamp_') else q} {a} x {b}" for q, (a, b) in n.items()))


# the wood and cane of the sticks from the bars' scans: the layer, its tint, how wide a face it is cut for (metres). The plain
# wood's grain stands upright on a wall, so a beam read as short planks side by side (22 Dec 2026)
STICKS = {"timber": ("grey", "#8d6b47", 0.12), "dark": ("grey", "#4c3626", 0.12), "orange": ("grey", "#b0682f", 0.08), "cane": ("bamboo", "#c4a468", 0.04)}


def stick(name):
    """a metre of a stick, its grain along it, a strip of its own on each side; the packer runs the scan on by each copy's
    length (nearkit.rs LONG: by the mesh's name)"""
    lay, tint, w = STICKS[name]
    k = Kit(BL.B._Flat(), False, 7)
    m, top = barkit.look(lay, tint), 1.0 / barkit.LAY[lay]["m"][1]
    q = [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]
    for i in range(4):
        (a, b), (c, d), (u0, u1), v = q[i], q[(i + 1) % 4], k.strip(lay, w), k.rnd.random() * 0.4
        k.quad([(a, b, 0), (c, d, 0), (c, d, 1), (a, b, 1)], [(u0, v), (u1, v), (u1, v + top), (u0, v + top)], m)
    e = barkit.look(lay, barkit.shade(tint, 0.6))
    for z, r in ((0, q[::-1]), (1, q)):
        u0, u1 = k.strip(lay, w)
        k.quad([(x, y, z) for x, y in r], [(u0 + (x + 0.5) * (u1 - u0), 0.02 * (y + 0.5)) for x, y in r], e)
    ob = k.done("stick_" + name)
    me = ob.data
    me.name = "stick_" + name
    bpy.data.objects.remove(ob)
    return me


def pole(name):
    """a metre of a post: a pole off the bush, its bark gone, in the scanned weathered timber (a stick, drawn out as those are)"""
    k = Kit(BL.B._Flat(), False, 11)
    wood, thick = name.split("_")[0], name.endswith("_thick")
    if thick:                                                 # (one board goes round a post up to 21 cm across; two of them, neighbours in the scan, round a thicker one)
        s = barkit.LAY["grey"]["strips"]
        k.strip = lambda lay, w, pick=None: (s[1][0] + 0.002, s[2][1] - 0.002)
    k.pole((0, 0, 0), (0, 0, 1), 1.0, lay="grey", tint={"timber": "#8d6b47", "cane": "#b89a66"}[wood], pick=1 if wood == "timber" else 3, seg=16 if thick else 12, caps=False, k=1.0)
    ob = k.done("stick_post_" + name)
    me = ob.data
    me.name = "stick_post_" + name
    bpy.data.objects.remove(ob)
    return me


def write_near():
    shapes = {
        "cane": (A.template_mesh("cane", _tube([(1, 0), (1, 1)], 5), W.cane)),
        "pole": (A.template_mesh("pole", _tube([(1, 0), (0.86, 1)], 6), W.pole)),
        "baluster": A.template_mesh("baluster", _tube([(0.05, 0), (0.034, 0.1), (0.06, 0.3), (0.03, 0.56), (0.05, 0.68)], 5), W.white),
    }
    if any(k not in shapes and not k.startswith("stick_") for k in S.near):
        shapes.update(BL.near_shapes())
    for k in ("cane", "timber", "dark", "orange", "steel"):
        for q in (k, k + "_thick"):
            if "stick_post_" + q in S.near:
                shapes["stick_post_" + q] = pole(q)
        shapes["stick_" + k] = stick(k) if k in STICKS and S.kits else _flat_mesh("stick_" + k, _bx(-0.5, 0.5, -0.5, 0.5, 0, 1), getattr(W, k))
    n = 0
    for kind, ms in S.near.items():
        root = bpy.data.objects.new("near_" + kind, None)
        bpy.context.scene.collection.objects.link(root)
        for k, m in enumerate(ms):
            ob = bpy.data.objects.new(f"near_{kind}_{k}", shapes[kind])
            ob.parent = root
            ob.matrix_local = m
            bpy.context.scene.collection.objects.link(ob)
        t = sum(len(p.vertices) - 2 for p in shapes[kind].polygons)
        n += t * len(ms)
        print(f"  near {kind}: {len(ms)} x {t} triangles")
    return n


# ---------------------------------------------------------------------------------------------------- balustrades
def rail(f, pts, z, style="cane", h=1.0, solid=True):
    """A balustrade along a polyline of (u, v) at the level z: cane, cross, timber, steel, white."""
    for (u0, v0), (u1, v1) in zip(pts, pts[1:]):
        l = math.hypot(u1 - u0, v1 - v0)
        if l < 0.2:
            continue
        at = lambda t, zz: (u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, z + zz)
        if solid:
            solid_face(f, [(u0, v0, z), (u1, v1, z), (u1, v1, z + h), (u0, v0, z + h)])
        mat = {"cane": W.cane, "cross": W.cane, "timber": W.orange, "steel": W.steel, "white": W.white}[style]
        if LOW:
            for lo, hi in ((0.1, 0.3), (0.42, 0.62), (h - 0.24, h)) if style != "white" else ((0.0, h * 0.8),):
                face(f, [at(0, lo), at(1, lo), at(1, hi), at(0, hi)], mat)
            continue
        n = max(1, round(l / 1.8))
        if style == "white":
            for i in range(n + 1):
                p = at(i / n, 0)
                sq_post(f, p[0], p[1], z, z + h + 0.08, 0.09, W.white, solid=False)
            beam(f, at(0, h - 0.06), at(1, h - 0.06), 0.09, W.white, 0.06)
            beam(f, at(0, 0.06), at(1, 0.06), 0.08, W.white, 0.05)
            k = max(2, round(l / 0.25))
            for i in range(1, k):
                near("baluster", f, at(i / k, 0.1), scale=(1, 1, (h - 0.2) / 0.68))
            continue
        pr = 0.035 if style != "steel" else 0.022
        for i in range(n + 1):
            beam(f, at(i / n, 0), at(i / n, h + 0.03), pr * 1.15, mat)
        beam(f, at(0, h), at(1, h), pr, mat)
        if style == "timber":
            for zz in (0.18, 0.38, 0.58, 0.78):
                beam(f, at(0, zz), at(1, zz), 0.014, mat, 0.075)
        elif style == "cross":
            beam(f, at(0, 0.12), at(1, 0.12), pr * 0.8, mat)
            for i in range(n):
                near("cane", f, at(i / n, 0.14), at((i + 1) / n, h - 0.04), (0.02, 0.02, 1))
                near("cane", f, at(i / n, h - 0.04), at((i + 1) / n, 0.14), (0.02, 0.02, 1))
        elif style == "steel":
            beam(f, at(0, 0.1), at(1, 0.1), 0.014, mat)
            k = max(2, round(l / 0.13))
            for i in range(k):                              # flat bars, a quad each
                p, q = at((i + 0.5) / k - 0.008 / l, 0.1), at((i + 0.5) / k + 0.008 / l, 0.1)
                face(f, [p, q, (q[0], q[1], z + h), (p[0], p[1], z + h)], mat)
        else:
            beam(f, at(0, 0.14), at(1, 0.14), pr * 0.85, mat)
            beam(f, at(0, h * 0.55), at(1, h * 0.55), pr * 0.6, mat)
            k = max(2, round(l / 0.16))
            for i in range(1, k):
                near("cane", f, at(i / k, 0.02 if i % 3 else -0.02), at(i / k, h + (0.05 if i % 3 == 0 else 0.0)), (0.017, 0.017, 1))


# ---------------------------------------------------------------------------------------------------- roofs
def sheet(f, q, m, t=0.035, fascia=None):
    """A roof slope: four corners (u, v, z) from the eave up, its edges' thickness; fascia a board under the eave."""
    face(f, q, m)
    S.c.face([f.P(*p) for p in q], S.X)
    if LOW:
        return
    n = len(q)
    for i in range(n):
        a, b = q[i], q[(i + 1) % n]
        face(f, [a, b, (b[0], b[1], b[2] - t), (a[0], a[1], a[2] - t)], m)
    if fascia:
        beam(f, (q[0][0], q[0][1], q[0][2] - 0.11), (q[1][0], q[1][1], q[1][2] - 0.11), 0.014, fascia, 0.09)


def frame_under(f, q, m, step=1.6, purlin=0.95, r=0.045, fascia=None):
    """rafters up a slope (its corners from the eave: left, right, then the top right, left) and purlins across them; they
    stop behind the fascia, where there is one"""
    if LOW:
        return
    a, b, c, d = [Vector(p) for p in q]
    if fascia:
        a, b = a + (d - a).normalized() * 0.09, b + (c - b).normalized() * 0.09
    n = max(1, round((b - a).length / step))
    dz = Vector((0, 0, 0.04 + r * 2 + 0.05))
    for i in range(n + 1):
        t = min(max(i / n, 0.02), 0.98)
        beam(f, tuple(a.lerp(b, t) - dz), tuple(d.lerp(c, t) - dz), r * 0.7, m, r)
    k = max(1, round((d - a).length / purlin))
    dz = Vector((0, 0, 0.06))
    for j in range(k + 1):
        t = min(max(j / k, 0.03), 0.97)
        beam(f, tuple(a.lerp(d, t) - dz), tuple(b.lerp(c, t) - dz), 0.03, m, 0.022)


def shed(f, u0, u1, v0, v1, z0, z1, m, under=None, o=0.5, fascia=None):
    """a mono-pitch roof from the front's height z0 to the back's z1"""
    s = (z1 - z0) / (v1 - v0)
    q = [(u0 - o, v0 - o, z0 - s * o), (u1 + o, v0 - o, z0 - s * o), (u1 + o, v1 + o, z1 + s * o), (u0 - o, v1 + o, z1 + s * o)]
    if s < 0:
        q = [q[2], q[3], q[0], q[1]]
    sheet(f, q, m, fascia=fascia)
    if under:
        frame_under(f, q, under, fascia=fascia)


def gable(f, u0, u1, v0, v1, z, rise, m, axis="u", under=None, o=0.5, fill=None, m2=None, fascia=None):
    """a gabled roof, its ridge along `axis`; `fill` the gable walls' face, m2 another sheet on the second slope"""
    if axis == "u":
        vm = (v0 + v1) / 2
        s = rise / (vm - v0)
        qs = [[(u0 - o, v0 - o, z - s * o), (u1 + o, v0 - o, z - s * o), (u1 + o, vm, z + rise), (u0 - o, vm, z + rise)],
              [(u1 + o, v1 + o, z - s * o), (u0 - o, v1 + o, z - s * o), (u0 - o, vm, z + rise), (u1 + o, vm, z + rise)]]
        tri = [[(u, v0, z), (u, v1, z), (u, vm, z + rise)] for u in (u0, u1)]
        ridge = ((u0 - o, vm, z + rise + 0.01), (u1 + o, vm, z + rise + 0.01))
    else:
        um = (u0 + u1) / 2
        s = rise / (um - u0)
        qs = [[(u0 - o, v1 + o, z - s * o), (u0 - o, v0 - o, z - s * o), (um, v0 - o, z + rise), (um, v1 + o, z + rise)],
              [(u1 + o, v0 - o, z - s * o), (u1 + o, v1 + o, z - s * o), (um, v1 + o, z + rise), (um, v0 - o, z + rise)]]
        tri = [[(u0, v, z), (u1, v, z), (um, v, z + rise)] for v in (v0, v1)]
        ridge = ((um, v0 - o, z + rise + 0.01), (um, v1 + o, z + rise + 0.01))
    for q, mm in zip(qs, (m, m2 or m)):
        sheet(f, q, mm, fascia=fascia)
        if under:
            frame_under(f, q, under, fascia=fascia)
    if fill:
        for t in tri:
            face(f, t, fill)
    if not LOW:
        beam(f, *ridge, 0.16, m, 0.015)
        if fascia:                                         # barge boards up the gables
            for q in qs:
                beam(f, (q[1][0], q[1][1], q[1][2] - 0.08), (q[2][0], q[2][1], q[2][2] - 0.08), 0.014, fascia, 0.08)
                beam(f, (q[0][0], q[0][1], q[0][2] - 0.08), (q[3][0], q[3][1], q[3][2] - 0.08), 0.014, fascia, 0.08)


def _hipq(u0, u1, v0, v1, z, rise, o):
    """the four slopes of a hipped roof over a rectangle"""
    w, d = u1 - u0, v1 - v0
    s = rise / (min(w, d) / 2)
    e = [(u0 - o, v0 - o, z - s * o), (u1 + o, v0 - o, z - s * o), (u1 + o, v1 + o, z - s * o), (u0 - o, v1 + o, z - s * o)]
    um, vm, zt = (u0 + u1) / 2, (v0 + v1) / 2, z + rise
    if w >= d:
        a, b = (u0 + d / 2, vm, zt), (u1 - d / 2, vm, zt)
        return [[e[0], e[1], b, a], [e[1], e[2], b], [e[2], e[3], a, b], [e[3], e[0], a]], (a, b), e
    a, b = (um, v0 + w / 2, zt), (um, v1 - w / 2, zt)
    return [[e[0], e[1], a], [e[1], e[2], b, a], [e[2], e[3], b], [e[3], e[0], a, b]], (a, b), e


def hip(f, u0, u1, v0, v1, z, rise, m, under=None, o=0.6, fascia=None, cap=None):
    qs, (a, b), e = _hipq(u0, u1, v0, v1, z, rise, o)
    for q in qs:
        q = [p for i, p in enumerate(q) if i == 0 or math.dist(p, q[i - 1]) > 0.02]
        sheet(f, q, m, fascia=fascia)
        if under and not LOW:
            n = max(2, round(math.dist(q[0], q[1]) / 1.5))
            top = (q[2], q[-1])
            for i in range(1, n):
                t = i / n
                p = [q[0][k] + (q[1][k] - q[0][k]) * t for k in range(3)]
                g = [top[1][k] + (top[0][k] - top[1][k]) * t for k in range(3)]
                if fascia:                                     # (they stop behind it)
                    p = [x + (y - x) * 0.09 / max(math.dist(p, g), 0.5) for x, y in zip(p, g)]
                beam(f, (p[0], p[1], p[2] - 0.13), (g[0], g[1], g[2] - 0.13), 0.03, under, 0.045)
    if not LOW:
        for i, c in enumerate(e):
            t = min((a, b), key=lambda p: math.dist(p[:2], c[:2]))
            beam(f, (c[0], c[1], c[2] + 0.02), (t[0], t[1], t[2] + 0.02), 0.13, cap or m, 0.02)
        if math.dist(a, b) > 0.1:
            beam(f, (a[0], a[1], a[2] + 0.02), (b[0], b[1], b[2] + 0.02), 0.14, cap or m, 0.02)


def _straw(kind):
    """the straw of a roof: `kind` a colour and how much of it has gone grey"""
    if kind not in _straws:
        _straws[kind] = T.Straw(*kind)
    return _straws[kind]


_straws = {}
STRAW_NEW, STRAW, STRAW_OLD = ("#a2845a", 0.22), ("#8b7457", 0.5), ("#77685c", 0.92)
UP = 0.32                       # (a thatch's thickness at the eave)


def _canes(f, roof, thick, every=0.66, rafters=2):
    """what the straw is tied to, seen from inside: canes round the roof up its slope, rafters under them. The straw's
    own back is at its foot less its thickness (T.lay)"""
    dz = T.STEP - thick
    at = lambda i, s, d: (lambda p: (p[0], p[1], p[2] + dz + d))(roof.at(i % roof.n, s))
    for k in range(max(1, int(roof.length / every))):
        s = 0.42 + k * every
        for (j0, j1) in roof.panels:
            j = j0
            while j < j1:
                step = 2 if isinstance(roof, T.Cone) and roof.radius(s) < roof.r * 0.75 else 1
                e = min(j + step, j1)
                a, b = at(j, s, -0.02), at(e, s, -0.02)
                if math.dist(a, b) > 0.03:
                    near("pole", None, a, b, (0.022, 0.022, 1))
                j = e
    seen = set()
    for i in range(0, roof.n, rafters):
        a, b = at(i, 0.28, -0.075), at(i, roof.length * 0.97, -0.075)
        key = (round(b[0], 1), round(b[1], 1), round(a[0], 1), round(a[1], 1))
        if key not in seen:
            seen.add(key)
            near("pole", None, a, b, (0.05, 0.05, 1))


def thatch(f, u0, u1, v0, v1, z, rise, o=0.55, thick=UP, straw=STRAW):
    """A hipped thatch roof over a rectangle: straw in courses with ragged strips (blender/lib/thatch.py), its corners
    rounded, a thick shaggy eave, canes and rafters under it."""
    s = rise / (min(u1 - u0, v1 - v0) / 2)
    roof = T.Hip(f.P, u0 - o, u1 + o, v0 - o, v1 + o, z - s * o, rise + s * o)
    S.thatched = getattr(S, "thatched", 0) + 1
    T.lay(roof, _straw(straw), f"{S.key}_thatch{S.thatched}", LOW, thick, S.thatched)
    rows = [[Vector(roof.at(i, s_)) for i in range(roof.n)] for s_ in (0.0, roof.length)]
    S.c.loft(rows, S.X)
    if not LOW:
        _canes(f, roof, thick)


def thatch_cone(f, cu, cv, r, z, rise, thick=UP, seg=40, top=0.35, straw=STRAW):
    """a round thatch roof about (cu, cv), its eave's radius r"""
    x, y, _ = f.P(cu, cv)
    roof = T.Cone(x, y, f.z + z, r, rise, top, 16 if LOW else seg)
    S.thatched = getattr(S, "thatched", 0) + 1
    T.lay(roof, _straw(straw), f"{S.key}_thatch{S.thatched}", LOW, thick, S.thatched)
    S.c.loft([[Vector(roof.at(i, s_)) for i in range(roof.n)] for s_ in (0.0, roof.length)], S.X)
    if not LOW:
        _canes(f, roof, thick)


# ---------------------------------------------------------------------------------------------------- the bar
def counter(f, u0, u1, v, z, m, top=None, d=0.55):
    """a bar counter along u, its customers on the sea side (what stands on it and before it is the trade stands')"""
    pale = 0.3                                               # (how much light its top throws back: the lamps over it go by it)
    if S.look and S.cur:                                     # (its fittings over a plain mass: what casts, and what is seen from afar)
        box(f, u0, u1, v - d / 2, v + d / 2, z, z + 1.02, None, solid=True)
        fn, kw = S.look["counter"]
        if not LOW and not getattr(fn, "hollow", False):
            box(f, u0 + 0.03, u1 - 0.03, v - d / 2 + 0.035, v + d / 2 - 0.03, z, z + 1.01, W.dark, bottom=False)
        S.kit.f, S.kit.top_is = f, None
        fn(S.kit, u0, u1, v, z, d, S, **kw)
        c = S.kit.top_is
        pale = sum(w * (int(c[i:i + 2], 16) / 255) ** 2.2 for w, i in ((0.2126, 1), (0.7152, 3), (0.0722, 5))) if c else pale
    else:
        box(f, u0, u1, v - d / 2, v + d / 2, z, z + 1.02, m, solid=True)
        box(f, u0 - 0.08, u1 + 0.08, v - d / 2 - 0.16, v + d / 2 + 0.03, z + 1.02, z + 1.08, top or W.dark)
    if S.cur:
        S.cur["counters"].append({"f": f, "at": ((u0 + u1) / 2, v, z), "length": u1 - u0, "depth": d, "pale": pale})


def shelf(f, u0, u1, v, z, h=2.0, room_h=2.7):
    """the back shelf on a wall behind a counter (the wall at +v): three boards on uprights, bare"""
    if S.look and S.cur:
        box(f, u0, u1, v - 0.28, v, z, z + h, None, solid=True)
        fn, kw = S.look["back"]
        S.kit.f = f
        fn(S.kit, u0, u1, v, z, h, S, **{"room_h": room_h, **kw})
        S.cur["counters"][-1]["shelf"] = {"at": ((u0 + u1) / 2, v - 0.14, z), "length": u1 - u0, "height": h}
        return
    # (a board of warm paint behind it, lit at night by the bar's own lamps: heroMaterial.ts `lit`)
    face(f, [(u0, v - 0.012, z + 0.86), (u1, v - 0.012, z + 0.86), (u1, v - 0.012, z + 2.02), (u0, v - 0.012, z + 2.02)], W.glow)
    n = 1 if LOW else max(1, round((u1 - u0) / 1.4))
    for i in range(n + 1):
        u = u0 + (u1 - u0) * i / n
        box(f, u - 0.02, u + 0.02, v - 0.28, v, z, z + h, W.dark, bottom=False)
    box(f, u0, u1, v - 0.28, v, z, z + h, None, solid=True)
    for zz in SHELVES:
        box(f, u0, u1, v - 0.27, v, z + zz - 0.03, z + zz, W.timber)
    if S.cur and S.cur["counters"]:
        S.cur["counters"][-1]["shelf"] = {"at": ((u0 + u1) / 2, v - 0.14, z), "length": u1 - u0, "height": h}


SHELVES = (0.98, 1.38, 1.75)                                 # the boards' tops, over the floor


def bulb(f, u, v, z, up=None):
    """a bulb, on its cord from `up`"""
    if S.cur:
        S.cur["lamps"].append((f, u, v, z - 0.05))
    if up:
        near("lamp_cord", f, (u, v, z), (u, v, up), (0.004, 0.004, 1))
    near("lamp_" + (S.lamp or (S.look or {}).get("lamp", "bulb")), f, (u, v, z))


def pendants(f, u0, u1, v, z, top, every=3.0, axis="u", at=None):
    """a row of bulbs on cords from the ceiling, `top(u, v)` its height there; `at`: their places, where they are given"""
    n = max(1, math.ceil((u1 - u0) / every - 0.2))
    for t in at if at is not None else [u0 + (u1 - u0) * (i + 0.5) / n for i in range(n)]:
        p = (t, v) if axis == "u" else (v, t)
        up = top(*p)
        bulb(f, *p, min(z, up - 0.1), up)


def lights(f, u0, u1, v, z, n=4, sag=0.22):
    """bulbs on a wire"""
    pts = [(u0 + (u1 - u0) * i / (n * 2), v, z - sag * math.sin(math.pi * i / (n * 2))) for i in range(n * 2 + 1)]
    for a, b in zip(pts, pts[1:]):
        near("lamp_cord", f, a, b, (0.004, 0.004, 1))
    S.lamp = "bulb"
    for i in range(1, n * 2, 2):
        bulb(f, pts[i][0], pts[i][1], pts[i][2] - 0.01)
    S.lamp = None


def letters(f, text, u, v, z, h, m, face_="front", extra=0.03):
    """lettering standing on a board: h the capitals' height, centred on u"""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body = text
    cu.size = h / 0.7
    cu.align_x = "CENTER"
    cu.resolution_u = 0 if LOW else 1
    ob = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    for p in me.polygons:
        S.b.face([f.P(u + me.vertices[i].co.x, v - extra, z + me.vertices[i].co.y) for i in p.vertices], m)
    ob.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(ob)


def sign(f, text, u, v, z, w, h, board, m, m2=None, second=None):
    """a painted board on the front with its lettering (names invented: no real business's)"""
    pic = S.look and BL.name_of(S.key, S.bid)
    if pic:                                                  # (its own hand's: the painted boards' pictures)
        S.kit.f = f
        BL.name_board(S.kit, pic, u, v, z, w)
        return
    box(f, u - w / 2, u + w / 2, v - 0.03, v + 0.03, z, z + h, board)
    if second:
        letters(f, text, u, v - 0.03, z + h * 0.48, h * 0.36, m)
        letters(f, second, u, v - 0.03, z + h * 0.14, h * 0.2, m2 or m)
    else:
        letters(f, text, u, v - 0.03, z + h * 0.24, h * 0.52, m)


def posts_row(f, u0, u1, v, z0, z1, kind, every=3.0):
    n = max(1, round((u1 - u0) / every))
    for i in range(n + 1):
        post(f, u0 + (u1 - u0) * i / n, v, z0, z1, kind)


def post(f, u, v, z0, z1, kind):
    if S.look and S.cur and S.cur.get("id"):
        S.posts.append((f, u, v, z0, z1, kind))
    if kind == "cane":
        round_post(f, u, v, z0, z1, 0.07, W.cane, foot=W.conc)
    elif kind == "timber":
        round_post(f, u, v, z0, z1, 0.09, W.timber, foot=W.conc)
    elif kind == "white":
        sq_post(f, u, v, z0, z1, 0.1, W.postw)
    elif kind == "green":
        sq_post(f, u, v, z0, z1, 0.075, W.postg)
    elif kind == "black":
        sq_post(f, u, v, z0, z1, 0.2, W.black)
    elif kind == "orange":
        sq_post(f, u, v, z0, z1, 0.08, W.orange)
    elif kind == "conc":
        sq_post(f, u, v, z0, z1, 0.14, W.conc)
    else:
        sq_post(f, u, v, z0, z1, 0.06, W.steel)


def slab(f, u0, u1, v0, v1, z, hole=None, m=None, top=None, joists=W, t=0.12):
    """an upper floor with a stair hole (u0, u1, v0, v1) and the joists under it"""
    m = m or W.timber
    parts = [(u0, u1, v0, v1)]
    if hole:
        a, b, c, d = hole
        parts = [(u0, a, v0, v1), (b, u1, v0, v1), (a, b, v0, c), (a, b, d, v1)]
    for (a, b, c, d) in parts:
        if b - a > 0.05 and d - c > 0.05:
            box(f, a, b, c, d, z - t, z, m, top or W.grid, ground=True)
            if not LOW:
                n = max(1, round((b - a) / 1.1))
                for i in range(n + 1):
                    u = min(max(a + (b - a) * i / n, a + 0.05), b - 0.05)
                    beam(f, (u, c + 0.02, z - t - 0.09), (u, d - 0.02, z - t - 0.09), 0.035, W.timber, 0.09)
    S.c.polygon([f.P(*p)[:2] for p in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))][::-1], f.z + z - t, S.X) if not hole else None


POST_R = {"cane": 0.07, "timber": 0.09, "white": 0.1, "green": 0.075, "black": 0.2, "orange": 0.08, "conc": 0.14, "steel": 0.06}
TREAD, RISE = 0.25, 0.178                                    # the inside stairs: 35 degrees
STAIR_W = 1.05


def newbar(f, bid, name=None):
    """opens a bar's record (blender/sites/beach-bars.json): the counters, shelves and bulbs laid out after it are its own.
    Levels and places are the frame's; finish() turns them into the world's."""
    S.cur = {"f": f, "id": f"{S.key}-{bid}", "name": name, "counters": [], "floors": [], "stairs": [], "kitchen": None, "entrances": [], "lamps": [], "signs": [], "floods": [], "check": {}}
    S.bars.append(S.cur)
    S.bid, S.posts = bid, []
    S.look = BL.look_of(S.key, bid)
    if S.look:
        S.kit = Kit(f, LOW, sum(ord(c) * (i + 7) for i, c in enumerate(bid)))
        S.kits.append((bid, S.kit))
    return S.cur


def relook(name):
    """the next counter of the same bar in a look of its own"""
    S.look = BL.look_of(S.key, name)


def room(f, h, cs, shelf=None, free=(), top=None, vb=0.0, r=None, door=None):
    """what a bar laid out by hand has about its counters `cs` [(u0, u1, v)]: its look's room (bar() does this by itself)"""
    if not (S.look and S.look.get("room")):
        return
    u0, u1, v0, v1 = r or (f.u0, f.u1, f.v0, f.v1)
    S.kit.f = f
    c = type("Room", (), dict(f=f, h=h, u0=u0, u1=u1, v0=v0, v1=v1, vb=vb, vc=cs[0][2], cs=list(cs), door=door, shelf=shelf, free=list(free), top=staticmethod(top or (lambda u, v: h)), gap=1, hole=None))
    S.look["room"](S.kit, c, S)
    BL.extras(S.kit, c, S)


def dress_posts():
    """the posts of the bar just built, in its look's dress"""
    if S.look and S.look.get("posts") and S.posts:
        BL.dress(S.kit, S.posts, S.look["posts"])
    S.posts = []


def floor(rec, u0, u1, v0, v1, z, ways=(), roofed=True, f=None, what="floor"):
    """a floor of a bar people may be put on: `ways` the parts of it kept clear to walk (u0, u1, v0, v1)"""
    rec["floors"].append({"f": f or rec["f"], "r": (u0, u1, v0, v1), "z": z, "ways": list(ways), "roofed": roofed, "what": what})


def stair(f, u0, u1, vf, vt, z0, z1, open_side, m=None):
    """An inside stair along v from its foot (vf, z0) inland up to vt at z1: treads, a boarded panel under it on the open
    side and at its end so nobody walks under it, a handrail; one ramp in the ground collider from floor to floor."""
    m = m or W.timber
    n = 6 if LOW else round((z1 - z0) / RISE)
    run, r = vt - vf, (z1 - z0) / n
    for i in range(n - (0 if LOW else 1)):
        a, b = vf + run * i / n, vf + run * (i + 1) / n
        top = z0 + r * (i + (0.5 if LOW else 1))
        box(f, u0, u1, a, b + (0.02 if not LOW else 0), z0 if LOW else top - 0.05, top, m, bottom=not LOW)
        if not LOW:
            face(f, [(u0, a + 0.02, top - r), (u1, a + 0.02, top - r), (u1, a + 0.02, top - 0.04), (u0, a + 0.02, top - 0.04)], m)
    # (solid to the game, as the ramp and the floors are)
    S.c.face([f.P(u0, vf, z0), f.P(u1, vf, z0), f.P(u1, vt, z1), f.P(u0, vt, z1)], S.L)
    uo = u0 if open_side < 0 else u1
    ui = uo + open_side * 0.03
    tri = [(ui, vf, z0), (ui, vt, z0), (ui, vt, z1 - 0.13)]
    face(f, tri, W.dark)
    solid_face(f, tri)
    end = [(u0, vt, z0), (u1, vt, z0), (u1, vt, z1 - 0.13), (u0, vt, z1 - 0.13)]
    face(f, end, W.dark); solid_face(f, end)
    if not LOW:
        for u in (u0, u1):
            beam(f, (u, vf, z0 + 0.06), (u, vt, z1 - 0.06), 0.025, W.dark, 0.13)
    # (the handrail stops where the hole's own rail begins)
    q = lambda v, up: (ui, v, z0 + (z1 - z0) * (v - vf) / run + up)
    beam(f, q(vf, 0.95), q(vt, 0.95), 0.03, W.timber)
    k = 4
    for i in range(k + 1):
        beam(f, q(vf + run * i / k, 0), q(vf + run * i / k, 0.95), 0.025, W.timber)
    hr = [q(vf, 0), q(vt, 0), q(vt, 0.95), q(vf, 0.95)]
    solid_face(f, hr)


def bar(f, *, bid=None, h=2.7, back=0.42, storeys=1, h2=2.5, back2=0.4, wallm=None, wall2=None, posts="cane", posts2=None, railing="cane", front_rail=False,
        floor_m=None, base=None, roof=("shed", "tan"), rise=1.0, under="cane", roof_o=0.55, fascia=None, counters=None, counterm=None,
        steps="front", step_u=None, step_w=1.8, step_m=None, text=None, text2=None, board=None, side_walls=0.0, stair_at="right", fill=None, light=True,
        window=True, no_plinth=False, every=3.0, balcony=0.0, name=None, clear=()):
    """A beach bar one can use: a floor on its plinth, a walled kitchen behind the counter and its shelf, posts round the
    open front, and over it a roof or a second storey with a balcony and a stair up to it.

    The plan, from the sea in: the open floor; the counter 1.65 m off the kitchen's wall, so there is a metre behind it;
    a gap of 0.95 m at the end of it away from the stair, where the kitchen's door is. The stair runs inland along the other
    side: a metre clear at its foot and at its top."""
    wallm = wallm or W.cream
    u0, u1, v0, v1 = f.u0, f.u1, f.v0, f.v1
    side = 1 if stair_at == "right" else -1                  # the stair's side; the way behind the counter is at the other
    gap = -side if storeys == 2 else 1
    r1, r2 = POST_R[posts], POST_R[posts2 or posts]
    z = h + 0.12
    vb = v1 - f.d * back                                     # the kitchen's front wall
    if back > 0:
        vb = max(vb, min(v0 + 2.8, v1 - 1.4))
    if storeys == 2:
        run = round(z / RISE) * TREAD
        vb2 = max(v1 - f.d * back2, v0 + 1.1 + run + 1.05)
        vt = vb2 - 1.05
        vf = vt - run
        vb = max(vb, vt + 0.12)
        eo = 0.12 + max(r1, r2) + 0.03
        a, b = (u1 - eo - STAIR_W, u1 - eo) if side > 0 else (u0 + eo, u0 + eo + STAIR_W)
        inner = a if side > 0 else b
    m_under = getattr(W, under) if under else None
    rec = newbar(f, bid, name or text) if bid else None
    if not bid:                                              # (a part of a bar, or a shelter: its bulbs in a list of their own)
        S.cur = {"counters": [], "lamps": []}
        S.open.append({"f": f, "lamps": S.cur["lamps"], "floors": []})

    def ceil(u, v, lo, front):
        """the underside of the roof over the walls' tops `lo`"""
        du, dv = 1 - abs(u) / (f.w / 2), 1 - abs(v - (front + v1) / 2) / ((v1 - front) / 2)
        k = {"shed": (v1 - v) / (v1 - front), "gable": dv, "gablev": du, "hip": min(du * f.w, dv * (v1 - front)) / min(f.w, v1 - front), "thatch": min(du * f.w, dv * (v1 - front)) / min(f.w, v1 - front)}[roof[0]]
        return lo + rise * max(0.0, min(1.0, k)) - 0.06
    under1 = (lambda u, v: h) if storeys == 2 else (lambda u, v: ceil(u, v, h, v0))

    def side_posts(vs, z, lo, front, kind, a, b):
        """The posts down both sides, at `vs`, over a floor at `z`: up to the eaves (`lo`) or, where the roof goes up along the
        side (a gable's end, a one-way slope), to a rafter laid over them. (They used to stop at the front's height, in the air.)
        Under the eaves a plate runs along their heads, from `a` to `b`, for the rafters to lie on, as over the front's."""
        mid = (front + v1) / 2
        ways = {"shed": [(front + 0.02, v1 - 0.02)], "gable": [(front + 0.02, mid), (v1 - 0.02, mid)]}.get(roof[0], []) if vs else []
        for u in (u0 + 0.12, u1 - 0.12):
            for v in vs:
                post(f, u, v, z, ceil(u, v, lo, front) + (0.0 if LOW else -0.16) if ways else lo - wide, kind)
            if roof[0] in ("gablev", "hip", "thatch") and b - a > 1.0 and not LOW:
                beam(f, (u, a, lo - wide - 0.1), (u, b, lo - wide - 0.1), 0.05, W.timber, 0.09)
            for p, q in ways if not LOW else ():
                beam(f, (u, p, ceil(u, p, lo, front) - 0.12), (u, q, ceil(u, q, lo, front) - 0.12), 0.045, m_under or W.timber, 0.06)

    def inner_posts(us, v, z, lo, front, kind):
        """the posts of an inner row, each under a purlin that lies level under the rafters, to the gables or the hips"""
        d, mid = v1 - front, (front + v1) / 2
        along = roof[0] == "gablev" or (roof[0] in ("hip", "thatch") and f.w - 2 * abs(us[0]) <= d - 2 * abs(v - mid))
        for u in us:
            post(f, u, v, z, ceil(u, v, lo, front) - (0.0 if LOW else 0.265), kind)
        if LOW:
            return
        t = ceil(us[0], v, lo, front) - 0.225
        for u in us if along else us[:1]:
            e = 0.05 if roof[0] in ("gable", "gablev", "shed") else (f.w / 2 - abs(u) if along else d / 2 - abs(v - mid)) + 0.1
            beam(f, *(((u, front + e, t), (u, v1 - e, t)) if along else ((u0 + e, v, t), (u1 - e, v, t))), 0.055, m_under or W.timber, 0.06)
    if not no_plinth:
        plinth(f, base, floor_m)
    top = h                                                  # (posts end under the slab: level with its top they fought it)
    # (a thick post's outer side stands past the walls' line, where the sheets are lower: up to their height it came out over them)
    wide = 0.07 if r1 > 0.15 and storeys == 1 else 0.0
    # ---- the ground floor: the kitchen
    cs = []
    if back > 0:
        lim = 0.12 + r1 + 0.05
        gu = (u1 - lim) if gap > 0 else (u0 + lim)           # the outer edge of the gap at the counter's end
        cs = [list(c) for c in (counters if counters is not None else [(u0 + f.w * 0.12, u0 + f.w * 0.62)])]
        if gap < 0 and counters is None:
            cs = [[u0 + lim + 1.2, u0 + lim + 1.2 + f.w * 0.5]]
        for c in cs:
            c[0], c[1] = max(c[0], u0 + lim), min(c[1], u1 - lim)
            if gap > 0:
                c[1] = min(c[1], gu - 1.05)
            else:
                c[0] = max(c[0], gu + 1.05)
            if storeys == 2:
                c[0], c[1] = (c[0], min(c[1], inner - 0.12)) if side > 0 else (max(c[0], inner + 0.12), c[1])
        dw = 0.95
        d0 = u1 - 0.3 - dw if gap > 0 else u0 + 0.3
        wall(f, "u", vb, u0, u1, 0, h, wallm, holes=[(d0, d0 + dw, 0.0, 2.05)], lining=1)
        wall(f, "u", v1 - 0.075, u0, u1, 0, h, wallm, holes=[(u0 + f.w * 0.3, u0 + f.w * 0.3 + 1.0, 1.1, 1.9)] if window else [], trim=W.white, pane=True, lining=-1)
        sh = [(vb + (v1 - vb) * 0.4, vb + (v1 - vb) * 0.4 + 1.0, 1.1, 1.9)] if window and v1 - vb > 2.5 else []
        wall(f, "v", u0 + 0.075, vb, v1, 0, h, wallm, holes=sh, trim=W.white, pane=True, lining=1)
        wall(f, "v", u1 - 0.075, vb, v1, 0, h, wallm, holes=sh, trim=W.white, pane=True, lining=-1)
        vc = vb - 1.65
        shs = []
        for (cu0, cu1) in cs:
            counter(f, cu0, cu1, vc, 0, counterm or W.bamboo)
            s0, s1 = cu0 + 0.2, cu1 - 0.1
            s0, s1 = (s0, min(s1, d0 - 0.1)) if gap > 0 else (max(s0, d0 + dw + 0.1), s1)
            shelf(f, s0, s1, vb - 0.075, 0, room_h=(h - 0.12) if storeys == 2 else min(h, under1((s0 + s1) / 2, vb - 0.2)))
            shs.append((s0, s1))
        # a bulb in the kitchen
        km = ((u0 + u1) / 2, (vb + v1) / 2)
        pendants(f, u0 + 0.4, u1 - 0.4, km[1], 2.3, under1, 8.0)
        S.lamp = (S.look or {}).get("over") if rec else None
        for (cu0, cu1), (s0, s1) in zip(cs, shs):            # and over the customers' side of the counter
            if S.lamp:
                up = under1((s0 + s1) / 2, vc - 0.05)
                half = BL.signed(S.look, s0, s1, (h - 0.12) if storeys == 2 else min(h, under1((s0 + s1) / 2, vb - 0.2)))
                high = up >= 2.92 and half > 0               # (over the line from the customers' eyes to what is written there)
                pendants(f, cu0, cu1, vc - 0.05, min(up - 0.22, 2.85) if high else 2.2, under1, at=BL.lamp_places(cu0, cu1, (s0 + s1) / 2, half, high))
            else:
                pendants(f, cu0, cu1, vc - 0.275 - 1.0, 2.3, under1)
        S.lamp = None
        if rec and S.look:
            taken = sorted([(d0, d0 + dw)] + [(a - 0.02, b + 0.02) for a, b in shs])
            free, at = [], u0 + 0.16
            for t0, t1 in taken + [(u1 - 0.16, u1 - 0.16)]:   # (not a, b: those are the stair's sides)
                if t0 - at > 0.2:
                    free.append((at, t0))
                at = max(at, t1)
            S.kit.f = f
            c = type("Room", (), dict(f=f, h=h - (0.12 if storeys == 2 else 0), u0=u0, u1=u1, v0=v0, v1=v1, vb=vb, vc=vc, cs=[(a, b, vc) for a, b in cs], door=(d0, d0 + dw), shelf=shs[0] if shs else None,
                                      free=free, top=staticmethod(under1), gap=gap, hole=sh[0] if sh else None, back_holes=[(u0 + f.w * 0.3, u0 + f.w * 0.3 + 1.0, 1.1, 1.9)] if window else []))
            if S.look.get("base"):
                BL.backing(S.kit, c, S.look["base"])
            BL.kitchen_in(S.kit, c, BL.kitchen_of(S.bid))
            BL.kitchen_fit(S.kit, c, S, BL.kitchen_of(S.bid))
            BL.outside(S.kit, c, S, name=BL.name_of(S.key, S.bid), **BL.out_of(S.key, S.bid))
            if S.look.get("room"):
                S.look["room"](S.kit, c, S)
                BL.extras(S.kit, c, S)
            if S.look.get("floor"):
                BL.lay_floor(S.kit, S.look["floor"], u0 + 0.02, u1 - 0.02, v0 + 0.02, vb - 0.08, 0.0)
        if rec:
            rec["kitchen"] = (u0 + 0.15, u1 - 0.15, vb + 0.075, v1 - 0.15)
            rec["check"]["kitchen"] = (f, *km, 0.0)
            rec["check"]["door"] = (f, d0 + dw / 2, vb, 0.0)
    if step_u is None:                                       # a shallow bar is entered at the counter's end
        step_u = 0.0
        if back > 0 and vb - v0 < 3.4 and storeys == 1:
            step_u, step_w = gu - gap * 0.62, min(step_w, 1.15)
    # ---- the open part: posts, side parapets or rails
    pv0 = v0 + 0.12
    # (none in the way in: one that falls on the steps goes to their two sides)
    n = max(1, round((f.w - 0.24) / every))
    row = [u0 + 0.12 + (f.w - 0.24) * i / n for i in range(n + 1)]
    sw = step_w / 2 + r1 + 0.05
    if any(abs(u - step_u) < sw for u in row[1:-1]):
        row = [u for u in row if abs(u - step_u) >= sw + 0.35 or u in (row[0], row[-1])] + [u for u in (step_u - sw, step_u + sw) if u0 + 0.5 < u < u1 - 0.5]
    for u in row:
        post(f, u, pv0, 0, top - wide, posts)
    nv = max(1, round((vb - pv0) / every))
    vs = [pv0 + (vb - pv0) * i / nv for i in range(1, nv)]
    if storeys == 2:
        for v in vs:
            for u in (u0 + 0.12, u1 - 0.12):
                post(f, u, v, 0, top, posts)
    else:
        side_posts(vs, 0, h, v0, posts, pv0, vb)
    if f.w > 9 and vb - pv0 > 6:                             # an inner row under the middle
        if storeys == 2:
            posts_row(f, u0 + f.w / 3, u1 - f.w / 3, (pv0 + vb) / 2 - 0.6, 0, top, posts, f.w / 3)
        else:
            inner_posts([u0 + f.w / 3, u1 - f.w / 3], (pv0 + vb) / 2 - 0.6, 0, h, v0, posts)
    if side_walls > 0:
        for u in (u0 + 0.075, u1 - 0.075):
            wall(f, "v", u, v0, vb, 0, side_walls, wallm)
    elif railing:
        for u in (u0 + 0.12, u1 - 0.12):
            rail(f, [(u, pv0), (u, vb)], 0, railing)
    if front_rail and railing:
        rail(f, [(u0 + 0.12, pv0), (step_u - step_w / 2, pv0)], 0, railing)
        rail(f, [(step_u + step_w / 2, pv0), (u1 - 0.12, pv0)], 0, railing)
    beam(f, (u0, pv0, top - 0.1), (u1, pv0, top - 0.1), 0.05, W.timber, 0.09)
    if steps:
        drop = -f.g(step_u, v0 - 0.5) if steps == "front" else -f.g(*((u1 + 0.4, step_u) if steps == "right" else (u0 - 0.4, step_u)))
        if drop > 0.22:
            if steps == "front":
                flight(f, step_u, v0, step_w, 0, step_m, "front", rail=(W.cane if drop > 0.8 else None))
            else:
                flight(f, u1 if steps == "right" else u0, step_u, step_w, 0, step_m, steps, rail=(W.cane if drop > 0.8 else None))
    if light:
        zw = min(under1(0, pv0 + 0.4) - 0.2, max(h - 0.15, 2.45)) if storeys == 1 else h - 0.2
        lights(f, u0 + 0.2, u1 - 0.2, pv0 + 0.4, zw, max(2, int(f.w / 2.2)), min(0.22, max(0.02, zw - 0.07 - 2.12)))
    def middle(a, b, c, d, z, top):
        """a row of bulbs down the middle of a floor deeper than 5 m, along its longer way"""
        if max(b - a, d - c) > 5 and d - c > 1.5:
            if b - a >= d - c:
                pendants(f, a, b, (c + d) / 2, z + 2.35, top, 5.0)
            else:
                pendants(f, c, d, (a + b) / 2, z + 2.35, top, 5.0, "v")
    if light and (vb if back > 0 else v1) - v0 > 5:
        middle(u0 + 0.3, u1 - 0.3, v0 + 1.2, (vc - 1.9) if back > 0 else v1, 0.0, under1)
    if rec:
        rec["entrances"].append((f, step_u, v0 + 0.5, 0.0))
        ways = [(step_u - 0.5, step_u + 0.5, v0, vb - 3.0 if back > 0 else v1)]
        ve = vb if back > 0 else v1
        if back > 0:
            ways.append((min(cs[0][0], step_u - 0.5, gu), max(cs[-1][1], step_u + 0.5, gu), vc - 1.55, vc - 0.3))      # along the counter, and its stools
            ways.append((min(gu, gu - gap * 1.05), max(gu, gu - gap * 1.05), vc - 1.55, vb))
            ways.append((u0, u1, vc - 0.3, vb))
        if storeys == 2:
            ways.append((min(a, step_u - 0.5), max(b, step_u + 0.5), vf - 1.0, vf))
            ways.append((a, b, vf - 1.0, vt))
        floor(rec, u0, u1, v0, ve, 0.0, ways)
    elif back <= 0:                                           # (a shelter: the way in from its steps, and what is asked for: `clear`)
        e = (u1 - 1.0, u1) if steps == "right" else (u0, u0 + 1.0) if steps == "left" else None
        floor(S.open[-1], u0, u1, v0, v1, 0.0, [(*e, step_u - 0.6, step_u + 0.6) if e else (step_u - 0.5, step_u + 0.5, v0, v1), *clear])
    ztop = h
    # ---- the second storey
    if storeys == 2:
        slope = z / run
        vh = vf + max(0.6, (z - 0.12 - 0.18 - 2.06) / slope)  # (two metres of headroom under the joists where the hole begins)
        slab(f, u0, u1, v0 - balcony, v1, z, hole=(a, b, vh, vt))
        stair(f, a, b, vf, vt, 0.0, z, -side)
        rail(f, [(inner, vt), (inner, vh), (b if side > 0 else a, vh)], z, railing or "timber")
        fv = v0 - balcony + 0.08
        if balcony > 0:
            bp = [u for u in row]
            for u in bp:
                gz = f.g(u, v0 - balcony + 0.12)
                post(f, u, v0 - balcony + 0.12, gz - 0.4, z - 0.12, posts)
        rail(f, [(u0 + 0.08, vb2), (u0 + 0.08, fv), (u1 - 0.08, fv), (u1 - 0.08, vb2)], z, railing or "timber")
        w2 = wall2 or wallm
        zt = z + h2
        up = BL.UP.get(bid) if S.look else None               # (its own room up there, its back wall without an opening)
        dm = (inner - side * 1.2) - 0.475                    # the upper room's door, by the landing
        ww = (u0 + 0.8, u0 + 2.2) if side > 0 else (u1 - 2.2, u1 - 0.8)
        wall(f, "u", vb2, u0, u1, z, zt, w2, holes=[] if up else [(dm, dm + 0.95, z, z + 2.05), (*ww, z + 0.9, z + 1.9)], trim=W.white, lining=0 if up else 1)
        wall(f, "u", v1 - 0.075, u0, u1, z, zt, w2, holes=[(u0 + f.w * 0.3, u0 + f.w * 0.3 + 1.0, z + 1.0, z + 1.9)], trim=W.white, pane=True, lining=-1)
        for u in (u0 + 0.075, u1 - 0.075):
            wall(f, "v", u, vb2, v1, z, zt, w2, holes=[((vb2 + v1) / 2 - 0.5, (vb2 + v1) / 2 + 0.5, z + 1.0, z + 1.9)], trim=W.white, pane=True, lining=1 if u < 0 else -1)
        under2 = lambda u, v: ceil(u, v, zt, v0 - balcony)
        if up:
            BL.upstairs(S, f, z, h2, (dm, dm + 0.95), ww, u0, u1, v0 - balcony, vb2, (a, b, vh, vt), under2)
        else:
            pendants(f, u0 + 0.4, u1 - 0.4, (vb2 + v1) / 2, z + 2.3, under2, 8.0)
        if vb2 - (v0 - balcony) > 5:                         # the open floor beside the stair's hole
            middle(*((u0 + 0.3, inner) if side > 0 else (inner, u1 - 0.3)), fv + 1.2, vb2, z, under2)
        p2 = posts2 or posts
        posts_row(f, u0 + 0.12, u1 - 0.12, fv + 0.04, z, zt, p2, every)
        nv = max(1, round((vb2 - fv) / every))
        side_posts([fv + (vb2 - fv) * i / nv for i in range(1, nv)], z, zt, v0 - balcony, p2, fv + 0.04, vb2)
        beam(f, (u0, fv, zt - 0.08), (u1, fv, zt - 0.08), 0.05, W.timber, 0.08)
        if light:
            lights(f, u0 + 0.2, u1 - 0.2, fv + 0.3, zt - 0.1, max(2, int(f.w / 2.2)), 0.12)
        if rec:
            um = (a + b) / 2
            rec["stairs"].append({"f": f, "foot": (um, vf, 0.0), "top": (um, vt, z), "width": STAIR_W})
            w0, w1 = (inner - 1.0, inner) if side > 0 else (inner, inner + 1.0)
            ways = [(a, b, vh, vb2), (min(a, dm), max(b, dm + 0.95), vt, vb2), (w0, w1, vh - 0.9, vb2)]
            if up and up["ledge"]:                            # (the stools at the ledge, and a way behind them)
                ways.append((u0, u1, v0 - balcony, v0 - balcony + BL.SEAT_V + 0.6))
            floor(rec, u0, u1, v0 - balcony, vb2, z, ways, what="upstairs")
            rec["check"]["foot"] = (f, um, vf - 0.45, 0.0)
            rec["check"]["top"] = (f, um, vt + 0.5, z)
            rec["check"]["balcony"] = (f, 0.0, fv + 0.7, z)
            if not up:
                rec["check"]["room"] = (f, 0.0, (vb2 + v1) / 2, z)
        ztop = zt
        v0 = v0 - balcony
    # ---- the roof
    kind, rm = roof[0], getattr(W, roof[1])
    if kind == "shed":
        # (the walls run up to it: a strip over the back wall and the sides)
        shed(f, u0, u1, v0, v1, ztop + rise, ztop, rm, m_under, roof_o, fascia)
        for u in (u0, u1):
            if storeys == 1 and back > 0:
                zb = ztop + rise * (v1 - vb) / (v1 - v0)
                face(f, [(u, vb, ztop), (u, v1, ztop), (u, vb, zb)], fill or wallm)
        n = max(1, round(f.w / every))
        for i in range(n + 1):
            u = u0 + 0.12 + (f.w - 0.24) * i / n
            sq_post(f, u, v0 + 0.12, ztop - 0.02, ztop + rise - 0.05, 0.05, W.timber, solid=False)
    elif kind == "gable" or kind == "gablev":
        gable(f, u0, u1, v0, v1, ztop, rise, rm, "u" if kind == "gable" else "v", m_under, roof_o, fill or wallm, getattr(W, roof[2]) if len(roof) > 2 else None, fascia)
    elif kind == "hip":
        hip(f, u0, u1, v0, v1, ztop, rise, rm, m_under, roof_o, fascia)
    elif kind == "thatch":
        thatch(f, u0, u1, v0, v1, ztop + 0.25, rise, roof_o)
        posts_row(f, u0 + 0.12, u1 - 0.12, v0 + 0.12, ztop - 0.1, ztop + 0.2, posts, every)
        if back > 0:
            for (ax, at, a, b) in (("u", v1 - 0.075, u0, u1), ("v", u0 + 0.075, vb, v1), ("v", u1 - 0.075, vb, v1)):
                wall(f, ax, at, a, b, ztop, ztop + 0.12, wallm, solid=False)    # (into the straw's back, and no higher: at a corner, which is rounded, it stood through the roof)
    pic = rec and S.look and BL.name_of(S.key, S.bid)        # (a hand-painted board of its own: every bar has one)
    if text or pic:
        wide = min(f.w * 0.72, 7.5)
        zz, vs, bh = ztop - 0.42 + (0.25 if kind == "shed" else 0), v0 - 0.06, BL.name_size(pic, min(f.w * 0.72, 7.5))[1] if pic else 0.85 if text2 else 0.62
        if storeys == 1 and kind in ("hip", "gable"):       # hung under the eave's edge, not through the roof
            eave = ztop - rise / (min(f.w, f.d) / 2 if kind == "hip" else (v1 - v0) / 2) * roof_o
            zz, vs = eave - bh + 0.02, v0 - roof_o - 0.05
            if zz < 2.06 and pic and pic not in BL.SHAPED:   # (nobody ducks under it: over a low eave it stands on the roof's edge)
                zz, vs = eave + 0.13, v0 - roof_o + 0.1
                w_ = BL.name_size(pic, min(f.w * 0.72, 7.5))[0]
                S.kit.f = f
                for u in (-w_ * 0.36, w_ * 0.36):
                    S.kit.board((u, vs + 0.045, eave - 0.02), (u, vs + 0.045, zz + bh * 0.92), (0, -1, 0), 0.06, 0.05, "pale", "#8f7250", None, 0.004)
                    S.kit.board((u, vs + 0.06, zz + bh * 0.85), (u, vs + 0.75, eave + rise / (min(f.w, f.d) / 2 if kind == "hip" else (v1 - v0) / 2) * 0.8), (1, 0, 0), 0.05, 0.03, "pale", "#8f7250", None, 0.004)
                print("  board on the roof:", rec and rec["id"], round(eave, 2))
            elif zz < 2.06:                                  # (one that hangs on chains: as small as leaves the way free)
                bh = max(0.3, eave + 0.02 - 2.06)
                wide, zz = bh * BL.PIC[pic]["w"] / BL.PIC[pic]["h"] if pic else wide, eave - bh + 0.02
        elif kind == "shed":
            zz = ztop + rise - bh - 0.12
        elif kind == "thatch":                                # against the straw of its eave
            zz, vs = ztop + 0.25 - rise / (min(f.w, f.d) / 2) * roof_o - 0.12, v0 - roof_o - 0.1
        sign(f, text, 0, vs, zz if storeys == 1 else h + 0.05, wide, 0.85 if text2 else 0.62, board or W.black, W.letter, W.letter2, text2)
    if rec:
        dress_posts()
    return ztop


# ---------------------------------------------------------------------------------------------------- things about the place
def polytank(f, u, v, z, r=0.62, h=1.35, m=None):
    x, y, zz = f.P(u, v, z)
    m = m or W.tankp
    prof = [(r * 0.97, 0), (r, 0.06), (r, h * 0.32), (r * 0.965, h * 0.35), (r, h * 0.38), (r, h * 0.66), (r * 0.965, h * 0.69), (r, h * 0.72), (r, h * 0.86), (r * 0.62, h * 0.98), (0.2, h), (0.2, h + 0.07), (0.0, h + 0.075)]
    if LOW:
        prof = [prof[0], (r, h * 0.86), (0.2, h), (0.0, h)]
    S.b.lathe(x, y, [(a, zz + b, m) for a, b in prof], seg=8 if LOW else 16)


def tank_frame(f, u, v, z0, h, n=1, m=None):
    """polytanks on a block or steel stand"""
    m = m or W.block
    w = 0.75 * n
    for a in (-w + 0.1, w - 0.1):
        for b in (-0.6, 0.6):
            box(f, u + a - 0.1, u + a + 0.1, v + b - 0.1, v + b + 0.1, z0, h, m, solid=True)
    box(f, u - w, u + w, v - 0.75, v + 0.75, h, h + 0.12, W.conc)
    for i in range(n):
        polytank(f, u + (i - (n - 1) / 2) * 1.4, v, h + 0.12)


def wall_run(pts, h, m, cap=None, t=0.18, step=3.0, gates=(), pier=None):
    """a boundary wall that steps with the game's ground"""
    f = F((0, 0, 1, 1, 0))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        l = math.hypot(x1 - x0, y1 - y0)
        n = max(1, round(l / step))
        nx, ny = -(y1 - y0) / l * t / 2, (x1 - x0) / l * t / 2
        for i in range(n):
            a, b = i / n, (i + 1) / n
            p, q = (x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)
            hs = [H(*p), H(*q), H((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)]
            lo, hi = min(hs) - 0.5, max(hs) + h
            ring = [(p[0] - nx, p[1] - ny), (q[0] - nx, q[1] - ny), (q[0] + nx, q[1] + ny), (p[0] + nx, p[1] + ny)]
            ring = A.ccw(ring)
            S.b.prism(ring, lo, hi, m, m)
            S.c.prism(ring, lo, hi, S.X, S.X)
            if cap and not LOW:
                k = 1.35
                r2 = A.ccw([(p[0] - nx * k, p[1] - ny * k), (q[0] - nx * k, q[1] - ny * k), (q[0] + nx * k, q[1] + ny * k), (p[0] + nx * k, p[1] + ny * k)])
                S.b.prism(r2, hi, hi + 0.07, cap, cap, bottom=True)


def fence(pts, h=1.7, kind="board", m=None, step=2.0, gap=None):
    """a fence of boards between posts, canes, or steel lattice, following the ground post by post"""
    m = m or {"board": W.orange, "bamboo": W.bamboo, "zinc": W.zincold}[kind]
    f = F((0, 0, 1, 1, 0))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        l = math.hypot(x1 - x0, y1 - y0)
        n = max(1, round(l / step))
        for i in range(n):
            a, b = i / n, (i + 1) / n
            p, q = (x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)
            zp, zq = H(*p), H(*q)
            S.c.face([(p[0], p[1], zp - 0.3), (q[0], q[1], zq - 0.3), (q[0], q[1], zq + h), (p[0], p[1], zp + h)], S.X)
            if kind == "board" and not LOW:
                k = int(h / 0.24)
                for j in range(k):
                    zz = 0.1 + j * (h - 0.1) / k + 0.09
                    beam(f, (p[0], p[1], zp + zz), (q[0], q[1], zq + zz), 0.014, m, 0.095)
            else:
                S.b.face([(p[0], p[1], zp - 0.1), (q[0], q[1], zq - 0.1), (q[0], q[1], zq + h - 0.05), (p[0], p[1], zp + h - 0.05)], m)
                if not LOW:
                    for zz in (0.35, h - 0.3):
                        beam(f, (p[0], p[1], zp + zz), (q[0], q[1], zq + zz), 0.04, W.timber)
            if not LOW:
                beam(f, (p[0], p[1], zp - 0.4), (p[0], p[1], zp + h + 0.06), 0.05, W.timber)
        if not LOW:
            beam(f, (x1, y1, H(x1, y1) - 0.4), (x1, y1, H(x1, y1) + h + 0.06), 0.05, W.timber)


def pool(f, u0, u1, v0, v1, z=0.0, depth=1.35, c=0.35, rim="#86b9b6", tiles="#8fcfe0"):
    """a pool sunk in a terrace whose floor leaves it out (terrace_with): its coping, painted cement `c` wide, its tiled
    sides down to the water 14 cm below, and the water, one face whose look draws the bottom under it (src/surface/pool.ts:
    its mean depth is the look's wear, in 2.5 m; along the longer way it falls from three quarters of that to one and a
    quarter; `tiles` their colour), with a steel ladder at the deep end"""
    w = z - 0.14
    S.pools = getattr(S, "pools", 0) + 1
    k = Kit(f, LOW, 7 * S.pools)
    for (a, b, p, q) in ((u0 - c, u1 + c, v0 - c, v0), (u0 - c, u1 + c, v1, v1 + c), (u0 - c, u0, v0, v1), (u1, u1 + c, v0, v1)):
        box(f, a, b, p, q, z - 0.12, z + 0.05, A.op("render", rim, rough=0.6, wear=0.5) if LOW else None, ground=True)
        if not LOW:
            k.slab_box(a, b, p, q, z - 0.12, z + 0.05, "cement", rim, ch=0.012, cell=0.9, rough=0.5)
    for (a, b, p, q) in ((u0, v0, u1, v0), (u1, v0, u1, v1), (u1, v1, u0, v1), (u0, v1, u0, v0)):
        face(f, [(a, b, w - 0.1), (p, q, w - 0.1), (p, q, z - 0.02), (a, b, z - 0.02)], W.pooltile)
    k.quad([k.P(u0, v0, w), k.P(u1, v0, w), k.P(u1, v1, w), k.P(u0, v1, w)], [(0, 0), (1, 0), (1, 1), (0, 1)],
           A.op("pool", tiles, rough=0.05, metal=0.0, wear=depth / 2.5))
    if depth > 1.0:
        steel = A.op("metal", "#c6cbcd", rough=0.2, metal=0.95)
        along = u1 - u0 >= v1 - v0
        # (out over the deck, up, over and down into the water: metres from the pool's edge, over the coping)
        bend = [(0.3, 0.0), (0.3, 0.42), (0.27, 0.6), (0.17, 0.73), (0.04, 0.76), (-0.06, 0.68), (-0.1, 0.5), (-0.1, -0.24)]
        for s in (-0.25, 0.25):
            if along:
                P_ = [k.P(u1 - 1.0 + s, v1 + d, z + 0.05 + h) for d, h in bend]
            else:
                P_ = [k.P(u1 + d, v1 - 1.0 + s, z + 0.05 + h) for d, h in bend]
            k.tube(P_ if not LOW else P_[::2] + P_[-1:], 0.021, steel, seg=8 if not LOW else 3)
    k.done(f"pool_{S.pools}")
    S.c.polygon([f.P(*p)[:2] for p in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))], f.z + z - depth, S.L)


def terrace_with(f, hole, m, top, z=0.0, skirt=0.6, slabs=None):
    """a raised terrace with a pool's rectangle left out of its floor; `slabs`: what it is paved with (barkit.Kit.paving)"""
    lo = min(f.range()[0], z) - skirt
    ring = lambda a, b, p, q: [f.P(a, p)[:2], f.P(b, p)[:2], f.P(b, q)[:2], f.P(a, q)[:2]]
    out = ring(f.u0, f.u1, f.v0, f.v1)
    S.b.prism(out, f.z + lo, f.z + z, m, None)
    S.edges.append((f, out, f.z + lo, f.z + z))
    a, b, p, q = hole
    paved(f, ((f.u0, a, f.v0, f.v1), (b, f.u1, f.v0, f.v1), (a, b, f.v0, p), (a, b, q, f.v1)), top, slabs, z)


def paved(f, rects, top, slabs=None, z=0.0):
    """a floor in the open over some rectangles: `slabs` how it is paved (barkit.Kit.paving); without them one face of
    `top` each"""
    S.paved = getattr(S, "paved", 0) + 1
    k = Kit(f, LOW, 131 * S.paved)
    for r in rects:
        g = [f.P(r[0], r[2])[:2], f.P(r[1], r[2])[:2], f.P(r[1], r[3])[:2], f.P(r[0], r[3])[:2]]
        S.c.polygon(g, f.z + z, S.L)
        if not slabs:
            S.b.polygon(g, f.z + z, top)
        else:
            k.paving(*r, z, **slabs)
    k.done(f"paving_{S.paved}")


def court(f, rects, slabs, top, lift=0.07, skirt=0.35):
    """ground between buildings paved as it lies: slabs on the plane nearest to the ground under the rectangles, `lift` over
    its highest bump, its open edges down into the earth"""
    at = [(u, v) for a, b, p, q in rects for u in (a, (a + b) / 2, b) for v in [p + (q - p) * i / 8 for i in range(9)]]
    n, su, sv, suu, svv, suv = len(at), *(sum(w) for w in zip(*((u, v, u * u, v * v, u * v) for u, v in at)))
    g = [f.g(u, v) for u, v in at]
    r = [sum(g), sum(h * u for h, (u, _) in zip(g, at)), sum(h * v for h, (_, v) in zip(g, at))]
    m = Matrix(((n, su, sv), (su, suu, suv), (sv, suv, svv)))
    c, tu, tv = m.inverted() @ Vector(r)
    c += max(h - (c + tu * u + tv * v) for h, (u, v) in zip(g, at)) + lift
    S.paved = getattr(S, "paved", 0) + 1
    k = Kit(f, LOW, 131 * S.paved)
    P = lambda u, v, d=0.0: f.P(u, v, c + tu * u + tv * v - d)
    for a, b, p, q in rects:
        ring = [(a, p), (b, p), (b, q), (a, q)]
        S.c.face([P(*e) for e in ring], S.L)
        k.paving(a, b, p, q, c, tilt=(tu, tv), **slabs)
        for e, h in zip(ring, ring[1:] + ring[:1]):
            S.b.face([P(*e, skirt), P(*h, skirt), P(*h), P(*e)], top)
    k.done(f"paving_{S.paved}")


def deck(rec, f, r, pools, what, keep=(), z=0.0, m=0.75, rim=0.45):
    """an open terrace that belongs to a bar, furnished by pipeline/accra_pipeline/beach.py (`what`: "tables" or "loungers"):
    r its rectangle; pools the water in it, nothing nearer than m, nor to the edge than rim; keep what stays clear to walk"""
    rec.setdefault("decks", []).append({"f": f, "r": r, "z": z, "what": what, "pools": pools, "rim": rim,
                                        "ways": [(a - m, b + m, p - m, q + m) for a, b, p, q in pools] + list(keep)})


def _free(fl):
    """the parts of a floor people may be seated on: rectangles of its frame 0.45 m clear of every solid at walking
    height and off its ways through"""
    f, (u0, u1, v0, v1), z, M, D = fl["f"], fl["r"], fl["z"], fl.get("rim", 0.45), 0.1
    nu, nv = int((u1 - u0) / D), int((v1 - v0) / D)
    free = [[True] * nu for _ in range(nv)]

    def out(a, b, c, d):
        for j in range(max(0, math.floor((c - v0) / D + 1e-6)), min(nv, math.ceil((d - v0) / D - 1e-6))):
            for i in range(max(0, math.floor((a - u0) / D + 1e-6)), min(nu, math.ceil((b - u0) / D - 1e-6))):
                free[j][i] = False
    out(u0, u0 + M, v0, v1); out(u1 - M, u1, v0, v1); out(u0, u1, v0, v0 + M); out(u0, u1, v1 - M, v1)
    for w in fl["ways"]:
        out(*w)
    for ring, z0, z1 in S.sol:
        if z1 < f.z + z + 0.12 or z0 > f.z + z + 1.9:
            continue
        q = [(f.cs * (x - f.x) + f.sn * (y - f.y), -f.sn * (x - f.x) + f.cs * (y - f.y)) for x, y in ring]
        a, b, c, d = min(p[0] for p in q), max(p[0] for p in q), min(p[1] for p in q), max(p[1] for p in q)
        if b > u0 - M and a < u1 + M and d > v0 - M and c < v1 + M:
            out(a - M, b + M, c - M, d + M)
    rects = []
    while len(rects) < 8:                                    # the largest rectangle left, again and again
        best, up = (0, None), [0] * nu
        for j in range(nv):
            up = [up[i] + 1 if free[j][i] else 0 for i in range(nu)]
            for i in range(nu):
                low = 10 ** 9
                for k in range(i, nu):
                    low = min(low, up[k])
                    if low < 9:                              # (nothing narrower than 0.9 m)
                        break
                    if k - i + 1 >= 9 and low * (k - i + 1) > best[0]:
                        best = (low * (k - i + 1), (i, k + 1, j - low + 1, j + 1))
        if not best[1]:
            break
        i, k, a, b = best[1]
        r = (u0 + i * D, u0 + k * D, v0 + a * D, v0 + b * D)
        rects.append(r)
        out(*r)
    return rects


def write_bars():
    """blender/sites/beach-bars.json, this site's part: what the trade stands need to know of every bar, in local metres
    (x east, y north) and absolute heights as the game draws them"""
    ax, ay = S.site["anchor"]
    w2 = lambda f, u, v: [round(ax + f.P(u, v)[0], 3), round(ay + f.P(u, v)[1], 3)]
    w3 = lambda f, u, v, z: w2(f, u, v) + [round(S.g0 + f.z + z, 3)]
    ring = lambda f, r: [w2(f, *p) for p in ((r[0], r[2]), (r[1], r[2]), (r[1], r[3]), (r[0], r[3]))]
    out = []
    for b in S.bars:
        f = b["f"]
        cs = []
        for c in b["counters"]:
            g = c["f"]
            q = w3(g, *c["at"])
            sh = c.get("shelf")
            cs.append({"x": q[0], "y": q[1], "z": q[2], "heading": round((180 - g.a) % 360, 2), "length": round(c["length"], 3), "depth": c["depth"], "top": 1.08, "pale": round(c.get("pale", 0.3), 2), **({"taps": c["taps"]} if c.get("taps") else {}), **({"racks": c["racks"]} if c.get("racks") else {}),
                       "shelf": dict(zip("xyz", w3(g, *sh["at"])), length=round(sh["length"], 3), height=sh["height"], boards=list(SHELVES), depth=0.27) if sh else None})
        out.append({
            "id": b["id"], "name": b["name"], "site": S.key,
            "outline": b.get("outline") or ring(f, (f.u0, f.u1, f.v0, f.v1)), "counters": cs,
            "floors": [{"z": w3(q["f"], 0, 0, q["z"])[2], "what": q["what"], "outline": q.get("ring") or ring(q["f"], q["r"]), "free": [ring(q["f"], r) for r in _free(q)], "roofed": q["roofed"]} for q in b["floors"]],
            "stairs": [{"foot": w3(q["f"], *q["foot"]), "top": w3(q["f"], *q["top"]), "width": q["width"]} for q in b["stairs"]],
            "kitchen": ring(f, b["kitchen"]) if b["kitchen"] else None,
            "entrances": [w3(*e) for e in b["entrances"]], "lamps": [w3(*e) for e in b["lamps"]], "signs": [w3(*e) for e in b["signs"]],
            "floods": [w3(*e) + [round((180 - e[0].a) % 360, 1)] for e in b["floods"]],
            "check": {k: w3(*e) for k, e in b["check"].items()},
            **({"decks": [{"z": w3(q["f"], 0, 0, q["z"])[2], "what": q["what"], "outline": ring(q["f"], q["r"]), "free": [ring(q["f"], r) for r in _free(q)],
                           "pools": [ring(q["f"], r) for r in q["pools"]]} for q in b["decks"]]} if b.get("decks") else {}),
        })
    p = A.ROOT / "blender/sites/beach-bars.json"
    old = json.loads(p.read_text())["bars"] if p.exists() else []
    # the shelters between them: a list of bulbs each and their floor, but for those a bar has taken as its own
    taken = {id(q["f"]) for b in S.bars for q in b["floors"]}
    huts = (json.loads(p.read_text()).get("shelters", []) if p.exists() else [])
    huts = [h for h in huts if h["site"] != S.key] + [
        {"site": S.key, "lamps": [w3(*l) for l in o["lamps"]],
         "floors": [{"z": w3(q["f"], 0, 0, q["z"])[2], "outline": ring(q["f"], q["r"]), "free": [ring(q["f"], r) for r in _free(q)]} for q in o["floors"]]}
        for o in S.open if id(o["f"]) not in taken]
    huts.sort(key=lambda h: h["site"] != "labadi")
    both = [b for b in old if b["site"] != S.key] + out
    both.sort(key=lambda b: b["site"] != "labadi")
    p.write_text('{"note":"written by blender/landmarks/labadi_beach.py and laboma_beach.py: do not edit. top, boards and height are over the floor\'s z","bars":[\n'
                 + ",\n".join(json.dumps(b, separators=(",", ":")) for b in both) + '\n],"shelters":[\n' + ",\n".join(json.dumps(h, separators=(",", ":")) for h in huts) + "\n]}\n")
    print(f"{p.name}: {len(out)} bars of {S.key}, {sum(len(x['free']) for b in out for x in b['floors'])} free rectangles, {sum(len(b['stairs']) for b in out)} stairs, {sum(len(b['lamps']) for b in out)} lamps")


def finish(bounds_note=""):
    # each bar's fittings: a near part of its own (one draw, src/gen/landmark.ts), in the plain model part of it
    BL.counter_signs(S)
    for bid, k in S.kits:
        k.done(("" if LOW else "near") + "kit_" + bid.replace("-", ""), None if LOW else 250)
        print(f"  {bid}: fittings {k.tris()} triangles")
    if S.fringe:
        S.fringe.done()
    barkit.report()
    S.b.done()
    if S.used_g:
        S.g.done()
    n = 0
    if LOW:
        plain_near()
        for o in list(bpy.data.objects):
            if o.name.startswith("col_"):
                bpy.data.objects.remove(o)
        S.c.bm.free()
        A.export(S.lid + "-low", texcoords=True)
    else:
        close_edges()
        S.c.done()
        n = write_near()
        A.export(S.lid, gpu_instances=True, texcoords=True)
        if os.environ.get("ACCRA_LANDMARK_OUT"):
            (A.ROOT / os.environ["ACCRA_LANDMARK_OUT"] / f"{S.lid}-posts.json").write_text(json.dumps(S.tops, separators=(",", ":")) + "\n")
        write_bars()
        f = A.ROOT / "blender/sites/beach-keep.json"
        keep = json.loads(f.read_text())
        ax, ay = S.site["anchor"]
        k = "labadi" if S.key == "labadi" else "laboma"
        keep[k] = PLAN.outlines()[k] + [[[round(ax + x, 2), round(ay + y, 2)] for x, y in r + r[:1]] for r in S.keep]
        f.write_text(json.dumps(keep, separators=(",", ":")) + "\n")
    tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    for o in bpy.data.objects:
        if o.type == "MESH" and not o.name.startswith("near_"):
            print(f"  {o.name}: {tri(o)} triangles")
    print(f"{S.lid}{'-low' if LOW else ''}: near instances {n} triangles")
