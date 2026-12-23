"""What each beach bar looks like where it serves (Kobina, 22 Dec 2026): its counter, its back bar, its lamps and what hangs
and stands about it, put together from blender/lib/barkit.py's pieces. blender/lib/beach.py lays the bars out and calls
these: LOOKS[<the bar's id>] names a style for each part with its own options, so no two bars side by side are alike.

A counter is given its body's box (u0..u1 along it, v its middle, d its depth, z the floor): the top stays 1.08 m over the
floor and d deep behind its overhang, as the goods stand on it (pipeline/accra_pipeline/beach.py). A back bar is given its
wall's face (v) and u0..u1: its boards' tops stay at SHELVES over the floor, 0.27 deep, one unit of about 1.06 m a stand."""
import math

import accra as A
import thatch as T
from barkit import AS_IS, Kit, LAY, Mat, look, shade

UNIT4 = ((0, 0), (1, 0), (1, 1), (0, 1))

BOARDS = (0.98, 1.38, 1.75)                                  # (beach.SHELVES)


def metal(c, r=0.35, m=0.9):
    return Mat("metal", c, r, m, 0.0)


def enamel(c, r=0.28):
    return Mat("metal", c, r, 0.0, 0.0)


def wash(c, r=0.85, w=0.12):
    return Mat("render", c, r, 0.0, w)


BRASS = metal("#c08f3e", 0.3, 0.95)
STEEL = metal("#b9bdbf", 0.32, 0.9)
IRON = metal("#232426", 0.5, 0.35)
RUSTY = metal("#5b3a28", 0.8, 0.3)
LIT = Mat("lamp", "#ffd9a0")
WHITE_LIT = Mat("lamp", "#fff1d8")
DARK = Mat("render", "#1b1613", 0.7, 0.0, 0.0)
CHROME = metal("#d4d7d9", 0.16, 0.95)


def units(u0, u1):
    """where the stands on a back bar meet: its uprights' places"""
    n = max(1, int((u1 - u0) / 1.06))
    return [u0 + (u1 - u0) * i / n for i in range(n + 1)]


# ---------------------------------------------------------------------------------------------------- parts used by many
def foot_rail(k, u0, u1, v, z, m=BRASS, h=0.19, out=0.17, r=0.021):
    """a bar rail on its brackets before the counter's face v"""
    if k.low:
        return
    seg = 10
    k.tube([k.P(u0 + 0.05, v - out, z + h), k.P(u1 - 0.05, v - out, z + h)], r, m, seg=seg)
    n = max(1, round((u1 - u0) / 1.4))
    for i in range(n + 1):
        u = u0 + 0.12 + (u1 - u0 - 0.24) * i / n
        k.tube([k.P(u, v - out, z), k.P(u, v - out, z + h)], r * 0.7, m, seg=6)
        k.tube([k.P(u, v - out, z + h), k.P(u, v, z + h)], r * 0.6, m, seg=6)
        k.lathe((u, v - out, z), [(0.045, 0.0), (0.045, 0.006), (0.018, 0.012)], m, 10)
    for u in (u0 + 0.05, u1 - 0.05):
        k.lathe((u, v - out, z + h - 0.03), [(0.0, 0.0), (0.024, 0.006), (0.031, 0.03), (0.024, 0.054), (0.0, 0.06)], m, 10)


def behind(k, u0, u1, v, z, d, lay="pale", tint=None):
    """the barman's side of a counter: boards, and a shelf under its top"""
    vb = v + d / 2
    k.wall_boards(u0, u1, vb, z, z + 1.0, lay, 0.3 if not k.low else 1.2, 0.02, tint, n=(0, 1, 0), ch=0.0)


def ends(k, u0, u1, v, z0, z1, d, lay, w=0.12, tint=None, pick=None, tints=None, ch=0.003):
    for u, s in ((u0, -1), (u1, 1)):
        k.wall_boards(v - d / 2, v + d / 2, u, z0, z1, lay, w, 0.02, tint, pick, n=(s, 0, 0), ch=ch, tints=tints, u_axis=False)


def frame_pic(k, name, c, w=None, h=None, m=None, right=(1, 0, 0), t=0.025, b=0.03, glow=None):
    """a picture in a frame on a wall that looks along -v (or, with `right`, another way)"""
    w, h = k.pic(name, c, w, h, right, glow=glow)
    if not w or k.low:
        return
    m = m or DARK
    R = k.D(*right)
    from mathutils import Vector
    N = R.cross(Vector((0, 0, 1)))
    C = k.P(*c)
    U = Vector((0, 0, 1))
    for a0, a1, b0, b1 in ((-w / 2 - b, w / 2 + b, h / 2, h / 2 + b), (-w / 2 - b, w / 2 + b, -h / 2 - b, -h / 2), (-w / 2 - b, -w / 2, -h / 2, h / 2), (w / 2, w / 2 + b, -h / 2, h / 2)):
        q = lambda x, y, n: C + R * x + U * y + N * n
        f = [q(a0, b0, t), q(a1, b0, t), q(a1, b1, t), q(a0, b1, t)]
        k.quad(f, [(0, 0), (1, 0), (1, 1), (0, 1)], m)
        for i in range(4):
            j = (i + 1) % 4
            k.quad([f[i], f[i] - N * t, f[j] - N * t, f[j]][::-1], [(0, 0), (1, 0), (1, 1), (0, 1)], m)


def skirt(S, f, u0, u1, v, z, h=0.26, rows=2, straw=None, both=False):
    """a fringe of thatch hung along u at v from the height z (the straw's own shader cuts its ragged ends)"""
    from beach import STRAW_NEW, _straw
    st = _straw(straw or STRAW_NEW)
    if getattr(S, "fringe", None) is None:
        S.fringe = T.UVBuilder(S.key + "_fringe")
        S.fringe_n = 200
    n = max(1, round((u1 - u0) / 0.5))
    for q in range(1 if S.low else rows):
        S.fringe_n += 1
        o, dz, lean = 0.028 * q, 0.045 * q, 0.05 + 0.03 * q
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            for s in ((-1, 1) if both else (-1,)):
                pts = [f.P(a, v + s * (o * -1 + lean), z - h - dz), f.P(b, v + s * (o * -1 + lean), z - h - dz), f.P(b, v + s * (0.02 - o * 0.5), z - dz * 0.3), f.P(a, v + s * (0.02 - o * 0.5), z - dz * 0.3)]
                x = q * 3.7
                S.fringe.face(pts, [(a + x, S.fringe_n + 2e-3), (b + x, S.fringe_n + 2e-3), (b + x, S.fringe_n + 0.398), (a + x, S.fringe_n + 0.398)], st.fringe if q == 0 else st.fringe2)


def bunting(k, a, b, colours=("#c8362c", "#e7b429", "#1f7a43"), sag=0.22, every=0.27, size=0.19):
    """little flags on a string"""
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    n = max(3, round(L / every))
    pt = lambda t: a + (b - a) * t - Vector((0, 0, sag * 4 * t * (1 - t)))
    if not k.low:
        k.tube([k.P(*pt(i / 12)) for i in range(13)], 0.0025, enamel("#e9e4d6", 0.9), seg=3)
    d = (b - a).normalized()
    for i in range(n):
        t0, t1 = (i + 0.12) / n, (i + 0.88) / n
        p, q = pt(t0), pt(t1)
        tip = (p + q) / 2 - Vector((0, 0, size)) + Vector((-d.y, d.x, 0)) * 0.03 * math.sin(i * 2.1)
        k.quad([k.P(*p), k.P(*q), k.P(*tip)], [(0, 1), (1, 1), (0.5, 0)], A.op("render", colours[i % len(colours)], 0.9, 0.0, 0.0))


def beer_crate(k, u, v, z, c="#a3231d", turn=0.0, w=0.4, d=0.3, h=0.27):
    """a plastic bottle crate"""
    m, m2 = enamel(c, 0.45), enamel(shade(c, 0.55), 0.6)
    cs, sn = math.cos(turn), math.sin(turn)
    P = lambda x, y, zz: k.P(u + cs * x - sn * y, v + sn * x + cs * y, z + zz)
    q = lambda pts, mm: k.quad([P(*p) for p in pts], [(0, 0), (1, 0), (1, 1), (0, 1)], mm)
    a, b = w / 2, d / 2
    for (x0, y0, x1, y1) in ((-a, -b, a, -b), (a, -b, a, b), (a, b, -a, b), (-a, b, -a, -b)):
        nx, ny = (y1 - y0), -(x1 - x0)
        l = math.hypot(nx, ny); nx, ny = nx / l, ny / l
        if k.low:
            q([(x0, y0, 0), (x1, y1, 0), (x1, y1, h), (x0, y0, h)], m)
            continue
        i = 0.012                                             # (a panel set back between its rims, a hand hold through it)
        f0 = lambda t, zz, s=0.0: (x0 + (x1 - x0) * t - nx * s, y0 + (y1 - y0) * t - ny * s, zz)
        for z0, z1 in ((0.0, 0.035), (h - 0.05, h)):
            q([f0(0, z0), f0(1, z0), f0(1, z1), f0(0, z1)], m)
        q([f0(0, 0.035), f0(0.1, 0.035), f0(0.1, h - 0.05), f0(0, h - 0.05)], m)
        q([f0(0.9, 0.035), f0(1, 0.035), f0(1, h - 0.05), f0(0.9, h - 0.05)], m)
        q([f0(0.1, 0.035, i), f0(0.9, 0.035, i), f0(0.9, h - 0.05, i), f0(0.1, h - 0.05, i)], m)
        q([f0(0.1, 0.035), f0(0.9, 0.035), f0(0.9, 0.035, i), f0(0.1, 0.035, i)], m)
        q([f0(0.1, h - 0.05, i), f0(0.9, h - 0.05, i), f0(0.9, h - 0.05), f0(0.1, h - 0.05)], m2)
        q([f0(0.36, h - 0.1, i - 0.001), f0(0.64, h - 0.1, i - 0.001), f0(0.64, h - 0.065, i - 0.001), f0(0.36, h - 0.065, i - 0.001)], m2)
    q([(-a + 0.012, -b + 0.012, h - 0.02), (a - 0.012, -b + 0.012, h - 0.02), (a - 0.012, b - 0.012, h - 0.02), (-a + 0.012, b - 0.012, h - 0.02)], m2)
    if not k.low:                                             # (its rim)
        for (x0, x1, y0, y1) in ((-a, a, -b, -b + 0.012), (-a, a, b - 0.012, b), (-a, -a + 0.012, -b + 0.012, b - 0.012), (a - 0.012, a, -b + 0.012, b - 0.012)):
            q([(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)], m)


def crates(k, u0, u1, v, z, high, colours, d=0.3):
    """crates stacked along u"""
    n = max(1, int((u1 - u0) / 0.42))
    for i in range(n):
        for j in range(high if isinstance(high, int) else high[i % len(high)]):
            beer_crate(k, u0 + (u1 - u0) * (i + 0.5) / n + 0.01 * k.rnd.uniform(-1, 1), v + 0.008 * k.rnd.uniform(-1, 1), z + j * 0.272, k.rnd.choice(colours), k.rnd.uniform(-0.03, 0.03), d=d)


def floats(k, pts, r=0.055, colours=("#d9772b", "#e8e2d2", "#2f6f86")):
    for i, p in enumerate(pts):
        c = colours[i % len(colours)]
        k.lathe((p[0], p[1], p[2] - r * 1.25), [(r * 1.02 * math.sin(math.pi * j / 7), r * 1.25 * (1 - math.cos(math.pi * j / 7))) for j in range(8)], enamel(c, 0.55), 12)


def lifebuoy(k, c, R=0.34, r=0.065, n=(0, -1, 0), colours=("#d8412a", "#efe9da")):
    """a life ring hung on a face looking along n"""
    from mathutils import Vector
    C, N = k.P(*c), k.D(*n)
    U = Vector((0, 0, 1)); S_ = U.cross(N)
    seg, m = (12, 4) if k.low else (24, 8)
    ring = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        d = S_ * math.cos(a) + U * math.sin(a)
        ring.append(k.add([C + d * (R - r + r * math.cos(2 * math.pi * j / m) * 1.0) + N * (r * 0.75 * math.sin(2 * math.pi * j / m) + r * 0.7) for j in range(m)]))
    for i in range(seg):
        e = (i + 1) % seg
        mt = enamel(colours[0] if (i + seg // 16) % (seg // 4) < seg // 8 else colours[1], 0.55)
        for j in range(m):
            g = (j + 1) % m
            k.face([ring[i][j], ring[e][j], ring[e][g], ring[i][g]], [(0, 0), (1, 0), (1, 1), (0, 1)], mt, True)


def paddle(k, a, b, m=None, pick=None, w=0.17, tint=None):
    """a canoe paddle against a wall, from its handle a to its blade's end b (the wall looks along -v)"""
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    L = (b - a).length
    k.pole(tuple(a), tuple(a + d * (L - 0.5)), 0.016, 0.02, "teak", tint, 0, 6)
    s = Vector((-d.z, 0, d.x))
    C = lambda x, y, o: a + d * (L - 0.55 + x) + s * y + Vector((0, o, 0))
    prof = [(0.0, 0.02), (0.1, w * 0.36), (0.25, w * 0.5), (0.42, w * 0.42), (0.52, w * 0.16), (0.55, 0.0)]
    mat = look("peel", tint or "#c94a2c")
    q = LAY["peel"]
    u0, u1 = q["strips"][2]
    um = (u0 + u1) / 2
    for (x0, y0), (x1, y1) in zip(prof, prof[1:]):
        for o, sg in ((-0.014, 1), (0.014, -1)):
            pts = [C(x0, -y0, o), C(x0, y0, o), C(x1, y1, o), C(x1, -y1, o)]
            uv = [(um - y0 / q["m"][0], x0 / q["m"][1]), (um + y0 / q["m"][0], x0 / q["m"][1]), (um + y1 / q["m"][0], x1 / q["m"][1]), (um - y1 / q["m"][0], x1 / q["m"][1])]
            if y1 < 1e-6:
                pts, uv = pts[:3], uv[:3]
            k.quad([k.P(*p) for p in pts][::sg], uv[::sg], mat)


def drum(k, u, v, z, h=0.6, r=0.17, c="#7d4a26"):
    """a djembe"""
    if k.low:
        k.lathe((u, v, z), [(r * 0.62, 0), (r * 0.5, h * 0.4), (r, h * 0.8), (r, h)], look("teak", c), 8, "teak", pick=1)
        return
    k.lathe((u, v, z), [(r * 0.66, 0), (r * 0.6, 0.02), (r * 0.46, h * 0.36), (r * 0.52, h * 0.46), (r * 0.86, h * 0.64), (r, h * 0.8), (r * 0.99, h * 0.97)], look("teak", c), 16, "teak", pick=1)
    k.lathe((u, v, z), [(r * 1.02, h * 0.95), (r * 1.03, h * 0.985), (r * 0.98, h), (0.0, h + 0.002)], wash("#d9c7a3", 0.8, 0.0), 16)
    k.lathe((u, v, z), [(r * 1.04, h * 0.9), (r * 1.06, h * 0.915), (r * 1.04, h * 0.93)], look("odds", "#d8cdb0"), 16, "odds", pick=1)
    n = 14
    for i in range(n):                                        # (its cords)
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 0.5) / n
        for t in (a, a + math.pi / n):
            k.tube([k.P(u + r * 1.04 * math.cos(a), v + r * 1.04 * math.sin(a), z + h * 0.91), k.P(u + r * 0.62 * math.cos(t + (b - a) * (1 if t == a else -1) * 0.5), v + r * 0.62 * math.sin(t + (b - a) * (1 if t == a else -1) * 0.5), z + h * 0.5)], 0.004, "odds", "#d8cdb0", 1, 3)


def door_frame(k, d0, d1, v, h=2.05, m=None, lay="teak", pick=1, tint=None, w=0.09, t=0.04):
    """boards round the kitchen's door on the wall's front face v"""
    if lay == "bamboo":                                       # (or canes, lashed at the corners)
        for u in (d0 - 0.045, d1 + 0.045):
            k.pole((u, v - 0.045, 0.0), (u, v - 0.045, h + 0.16), 0.04, None, tint=tint)
        k.pole((d0 - 0.18, v - 0.105, h + 0.06), (d1 + 0.18, v - 0.105, h + 0.06), 0.036, None, tint=tint)
        for u in (d0 - 0.045, d1 + 0.045):
            k.lash((u, v - 0.07, h + 0.06), (0, 0, 1), 0.062, 0.1)
        return
    for a, b in (((d0 - w / 2, v, 0), (d0 - w / 2, v, h + w)), ((d1 + w / 2, v, 0), (d1 + w / 2, v, h + w))):
        k.board((a[0], a[1] - t, a[2]), (b[0], b[1] - t, b[2]), (0, -1, 0), w, t, lay, tint, pick, 0.004)
    k.board((d0 - w, v - t - 0.004, h + w / 2), (d1 + w, v - t - 0.004, h + w / 2), (0, -1, 0), w * 1.1, t, lay, tint, pick, 0.004)


def bead_curtain(k, d0, d1, v, h=2.05, colours=("#c8362c", "#e7b429", "#1f7a43", "#efe6d0")):
    """strings of beads in a doorway"""
    if k.low:
        return
    n = round((d1 - d0) / 0.045)
    for i in range(n):
        u = d0 + (d1 - d0) * (i + 0.5) / n
        c = colours[int((i / n) * len(colours) * 2) % len(colours)]
        zb = 0.32 + 0.12 * abs(math.sin(i * 0.9))
        k.box(u - 0.007, u + 0.007, v - 0.006, v + 0.006, zb, h, enamel(c, 0.3), "td")


def curtain(k, name, d0, d1, v, h=2.05, w=None):
    """a cloth in a doorway, in folds, drawn half aside"""
    from mathutils import Vector
    N = 18 if not k.low else 6
    a, b = d0, d0 + (d1 - d0) * 0.66
    amp = 0.035
    q = 3                                                     # (the print's half metre, thrice down it)
    hh = (h - 0.12) / q
    for r in range(q):
        zc = 0.12 + hh * (r + 0.5)
        k.pic(name, ((a + b) / 2, v, zc), b - a, hh, bow=lambda s, t, n: n * (amp * math.sin(s * math.pi * 7) * (0.6 + 0.4 * (1 - (r + t) / q))), div=N)
    k.pole((d0 - 0.06, v, h - 0.02), (d1 + 0.06, v, h - 0.02), 0.011, None, "bamboo")


def hand_wash(k, u, v, z, c="#2f7dbb"):
    """a bucket with a tap on its stand and a basin under it: at the way in of most bars since 2020"""
    m = enamel(c, 0.4)
    for a, b in ((-0.17, -0.17), (0.17, -0.17), (0.17, 0.17), (-0.17, 0.17)):
        k.tube([k.P(u + a * 1.15, v + b * 1.15, z), k.P(u + a * 0.8, v + b * 0.8, z + 0.82)], 0.011, IRON, seg=6)
    k.lathe((u, v, z + 0.82), [(0.19, 0), (0.19, 0.012), (0.0, 0.013)], IRON, 14)
    k.lathe((u, v, z + 0.835), [(0.0, 0), (0.125, 0.0), (0.155, 0.31), (0.165, 0.315), (0.165, 0.335), (0.15, 0.35), (0.0, 0.365)], m, 16)
    k.tube([k.P(u, v - 0.13, z + 0.875), k.P(u, v - 0.21, z + 0.875), k.P(u, v - 0.215, z + 0.84)], 0.011, enamel("#e8e8e4", 0.4), seg=6)
    k.lathe((u, v - 0.02, z + 0.34), [(0.0, 0), (0.12, 0.0), (0.2, 0.13), (0.215, 0.135)], enamel("#e6e2d8", 0.4), 16)
    k.lathe((u, v, z + 0.34), [(0.16, -0.008), (0.16, 0.0)], IRON, 14)


def speaker(k, u, v, z, w=0.42, h=0.72, d=0.36):
    k.box(u - w / 2, u + w / 2, v - d / 2, v + d / 2, z, z + h, wash("#1a1a1c", 0.7, 0.0), "d", 0.012)
    for zz, r in ((h * 0.34, w * 0.4), (h * 0.79, w * 0.17)):
        k.lathe((u, v - d / 2 - 0.001, z + zz), [(r, 0.0), (r, 0.012), (r * 0.9, 0.012), (r * 0.42, -0.03), (r * 0.36, -0.012), (0.0, 0.004)], wash("#2a2a2d", 0.5, 0.0), 18, axis=(0, -1, 0))


def stools(k, kind, u0, u1, v, z):
    """stools along a counter whose middle is v, between where people stand (tools/trade/beach/recipes.py bar-counter*:
    0.3 to 0.45 either side of each stand's middle, a stand every 1.55 m)"""
    from beach import near
    n = max(1, int((u1 - u0) / 1.55))
    w = (u1 - u0) / n
    for i in range(n):
        for t, on in ((0.05, True), (w / 2, i < n - 1), (0.22 - w / 2, i == 0 and w > 2.0), (w / 2 - 0.22, i == n - 1 and w > 2.0)):      # (a stand's own x runs against u)
            if on:
                near("stool_" + kind, k.f, (u0 + w * (i + 0.5) + t + k.rnd.uniform(-0.03, 0.03), v - 0.275 - 0.36 - k.rnd.uniform(0, 0.05), z), turn=k.rnd.uniform(-0.5, 0.5))


# ---------------------------------------------------------------------------------------------------- counters
def c_lounge(k, u0, u1, v, z, d, S, wood="teak", tint="#8a5d3f", pick=1, slat="#b07a4e", slat_pick=1, back="#15110e", stone=("black", "#4a4a4c"), m=BRASS, joint=BRASS, led=True, rail=True, pitch=0.068):
    """a lounge's: upright slats over a dark face between flat posts, a stone top with brass in its joints, a line of light
    under it, a rail for the feet"""
    vf = v - d / 2
    k.box(u0 + 0.03, u1 - 0.03, vf + 0.05, vf + 0.07, z, z + 0.1, IRON, "bdt")
    k.quad([k.P(u0, vf, z + 0.1), k.P(u1, vf, z + 0.1), k.P(u1, vf, z + 1.0), k.P(u0, vf, z + 1.0)], [(0, 0), (1, 0), (1, 1), (0, 1)], wash(back, 0.6, 0.0))
    B = lambda a, b, w, t, tn=tint, ch=0.004: k.board(a, b, (0, -1, 0), w, t, wood, tn, pick, ch)
    B((u0, vf - 0.034, z + 0.14), (u1, vf - 0.034, z + 0.14), 0.08, 0.034)
    B((u0, vf - 0.034, z + 0.95), (u1, vf - 0.034, z + 0.95), 0.07, 0.034)
    n = max(1, round((u1 - u0) / 1.62))
    for i in range(n + 1):
        u = u0 + 0.05 + (u1 - u0 - 0.1) * i / n
        B((u, vf - 0.044, z + 0.1), (u, vf - 0.044, z + 0.985), 0.1, 0.044)
        if not k.low:
            k.box(u - 0.005, u + 0.005, vf - 0.0455, vf - 0.044, z + 0.12, z + 0.965, m, "bd")
    for i in range(n):
        a, b = u0 + 0.05 + (u1 - u0 - 0.1) * i / n + 0.05, u0 + 0.05 + (u1 - u0 - 0.1) * (i + 1) / n - 0.05
        if k.low:
            q = max(2, round((b - a) / 0.2))
            for j in range(q):
                k.board((a + (b - a) * (j + 0.5) / q, vf - 0.022, z + 0.18), (a + (b - a) * (j + 0.5) / q, vf - 0.022, z + 0.915), (0, -1, 0), (b - a) / q * 0.72, 0.022, wood, slat, slat_pick)
            continue
        q = max(2, round((b - a) / pitch))
        for j in range(q):
            u = a + (b - a) * (j + 0.5) / q
            k.board((u, vf - 0.026, z + 0.18), (u, vf - 0.026, z + 0.915), (0, -1, 0), (b - a) / q * 0.64, 0.026, wood, slat, slat_pick, 0.005, ends=False)
    ends(k, u0, u1, v, z, z + 1.0, d, wood, 0.14, slat, slat_pick)
    behind(k, u0, u1, v, z, d, wood, tint)
    k.box(u0 - 0.05, u1 + 0.05, vf - 0.165, v + d / 2 + 0.015, z + 1.0, z + 1.032, wash(back, 0.5, 0.0), "t")
    if led:
        k.box(u0 + 0.02, u1 - 0.02, vf - 0.05, vf - 0.036, z + 0.988, z + 1.0, LIT, "tb")
    k.top_is = stone[1]
    k.slab_box(u0 - 0.09, u1 + 0.09, vf - 0.205, v + d / 2 + 0.035, z + 1.032, z + 1.08, *stone, ch=0.007, joint=joint, rough=0.12)
    if rail:
        foot_rail(k, u0, u1, vf - 0.03, z, m)


def c_tiki(k, u0, u1, v, z, d, S, cane="#bfa676", top="pale", top_tint="#b98850", straw=True, rope="#bfa676", picks=None, cross=False):
    """split canes upright between two rails, lashed; a skirt of straw under a top of driftwood edged with a cane"""
    vf = v - d / 2
    k.quad([k.P(u0, vf + 0.012, z), k.P(u1, vf + 0.012, z), k.P(u1, vf + 0.012, z + 1.02), k.P(u0, vf + 0.012, z + 1.02)], [(0, 0), (1, 0), (1, 1), (0, 1)], DARK)
    at = u0
    w = 0.047 if not k.low else 0.16
    n = round((u1 - u0) / w)
    for i in range(n):
        a = u0 + (u1 - u0) * (i + 0.5) / n
        k.split((a, vf + 0.006, z + 0.02), (a, vf + 0.006, z + 0.985 + 0.01 * k.rnd.random()), (0, -1, 0), (u1 - u0) / n * 0.985, tint=cane)
    for zz, r in ((0.14, 0.028), (0.8, 0.028)):
        k.pole((u0 - 0.04, vf - 0.04, z + zz), (u1 + 0.04, vf - 0.04, z + zz), r, None, tint=cane)
    m = max(2, round((u1 - u0) / 0.95))
    for i in range(m + 1):
        u = u0 + 0.03 + (u1 - u0 - 0.06) * i / m
        if cross and i < m and not k.low:
            e = u0 + 0.03 + (u1 - u0 - 0.06) * (i + 1) / m
            k.pole((u, vf - 0.075, z + 0.16), (e, vf - 0.075, z + 0.78), 0.017, None, tint=cane)
            k.pole((u, vf - 0.09, z + 0.78), (e, vf - 0.09, z + 0.16), 0.017, None, tint=cane)
            k.lash(((u + e) / 2, vf - 0.083, z + 0.47), (0, 1, 0), 0.024, 0.05, rope)
        for zz in (0.14, 0.8):
            k.lash((u, vf - 0.04, z + zz), (1, 0, 0), 0.03, 0.06, rope)
    for u in (u0 - 0.01, u1 + 0.01):                          # corner posts
        k.pole((u, vf - 0.02, z), (u, vf - 0.02, z + 1.03), 0.045, None, tint=cane)
        for zz in (0.14, 0.8):
            k.lash((u, vf - 0.02, z + zz), (0, 0, 1), 0.046, 0.055, rope)
    for u, s in ((u0, -1), (u1, 1)):
        q = max(3, round(d / w))
        for i in range(q):
            a = v - d / 2 + d * (i + 0.5) / q
            k.split((u, a, z + 0.02), (u, a, z + 0.99), (s, 0, 0), d / q * 0.985, tint=cane)
    behind(k, u0, u1, v, z, d, "weave")
    if not top:                                               # (the caller's)
        return
    k.top_boards(u0 - 0.12, u1 + 0.12, vf - 0.14, v + d / 2 + 0.03, z + 1.08, top, 0.24, 0.045, top_tint, ch=0.006, over=0.03)
    k.pole((u0 - 0.16, vf - 0.165, z + 1.045), (u1 + 0.16, vf - 0.165, z + 1.045), 0.033, None, tint=cane)
    for i in range(m + 1):
        u = u0 + (u1 - u0) * i / m
        k.lash((u, vf - 0.165, z + 1.045), (1, 0, 0), 0.034, 0.05, rope)
    if straw:
        skirt(S, k.f, u0 - 0.12, u1 + 0.12, vf - 0.12, z + 1.02, 0.25, 2)


BOAT = [("boat", None, None)] * 5 + [("peel", "#2f7fa8", None), ("peel", "#3f9aa0", None), ("peel", "#d8a92e", None), ("peel", "#b8402c", None), ("peel", "#e6dfcc", None), ("peel", "#2f7d55", None)]


def c_boat(k, u0, u1, v, z, d, S, tints=None, top="pale", top_tint="#c9b08a", upright=True, strake=True, rope=True, w=0.125, top_w=0.2, top_t=0.055, straps=True):
    """the boards of old boats in all their colours, a rubbing strake along them, a thick scaffold top strapped at its ends"""
    vf = v - d / 2
    tints = tints or BOAT
    k.quad([k.P(u0, vf + 0.01, z), k.P(u1, vf + 0.01, z), k.P(u1, vf + 0.01, z + 1.02), k.P(u0, vf + 0.01, z + 1.02)], [(0, 0), (1, 0), (1, 1), (0, 1)], DARK)
    k.wall_boards(u0, u1, vf - 0.022, z + 0.015, z + 1.0, "boat", w, 0.024, upright=upright, tints=tints, ch=0.004, gap=0.005)
    ends(k, u0 - 0.004, u1 + 0.004, v, z + 0.015, z + 1.0, d, "boat", w, tints=tints)
    behind(k, u0, u1, v, z, d)
    if strake:
        for zz, h in ((0.075, 0.13), (0.93, 0.11)):
            k.board((u0 - 0.02, vf - 0.05, z + zz), (u1 + 0.02, vf - 0.05, z + zz), (0, -1, 0), h, 0.03, top, top_tint, None, 0.008)
    if rope:
        for zz in (0.62,):
            n = max(1, round((u1 - u0) / 1.15))
            for i in range(n):
                a, b = u0 + 0.04 + (u1 - u0 - 0.08) * i / n, u0 + 0.04 + (u1 - u0 - 0.08) * (i + 1) / n
                k.rope((a, vf - 0.06, z + zz + 0.16), (b, vf - 0.06, z + zz + 0.16), 0.016, 0.13, 10)
            for i in range(n + 1):
                a = u0 + 0.04 + (u1 - u0 - 0.08) * i / n
                k.lash((a, vf - 0.052, z + zz + 0.155), (0, 0, 1), 0.02, 0.07)
    vb = v + d / 2 + 0.03
    k.top_boards(u0 - 0.13, u1 + 0.13, vf - 0.19, vb, z + 1.08, top, top_w, top_t, top_tint, ch=0.007, over=0.05)
    if straps and not k.low:
        for u in (u0 - 0.06, (u0 + u1) / 2, u1 + 0.06):
            k.box(u - 0.02, u + 0.02, vf - 0.194, vb + 0.004, z + 1.08, z + 1.083, RUSTY, "d")
            k.box(u - 0.02, u + 0.02, vf - 0.1955, vf - 0.1915, z + 1.02, z + 1.083, RUSTY, "b")
            for q in range(5):
                k.lathe((u, vf - 0.15 + 0.17 * q, z + 1.083), [(0.008, 0.0), (0.007, 0.003), (0.0, 0.0045)], IRON, 6)


def c_masonry(k, u0, u1, v, z, d, S, wall="#e0ad2e", skirting="#a8321f", stone=("cement", "#b5402a"), band="cement-1", panel=None, panel_frame="#7a4a2a", trim=None, tint=AS_IS):
    """plastered blocks in a strong colour over a painted foot, a band of cement tiles under the top (or cloths behind frames),
    the top polished cement"""
    vf = v - d / 2
    body, foot = A.op("render", wall, 0.75, 0.0, 0.18), A.op("render", skirting, 0.6, 0.0, 0.25)
    k.box(u0, u1, vf, v + d / 2, z, z + 1.02, body, "dt", 0.01)
    k.box(u0 - 0.012, u1 + 0.012, vf - 0.012, v + d / 2, z, z + 0.17, foot, "bd", 0.006)
    if band:
        s = 0.2
        k.tiles(u0, u1, z + 0.78, z + 0.98, vf - 0.006, band, s if not k.low else 0.4, tint=tint)
        if not k.low:
            for zz in (0.775, 0.985):
                k.box(u0, u1, vf - 0.014, vf, z + zz - 0.007, z + zz + 0.007, foot, "bd", 0.003)
    if panel:
        names = [panel] if isinstance(panel, str) else panel
        n = max(1, round((u1 - u0 - 0.2) / 0.62))
        for i in range(n):
            c = u0 + 0.1 + (u1 - u0 - 0.2) * (i + 0.5) / n
            w = (u1 - u0 - 0.2) / n - 0.1
            top = 0.7 if band else 0.92
            k.pic(names[i % len(names)], (c, vf - 0.008, z + (0.24 + top) / 2), w, top - 0.24)
            for a, b in (((c - w / 2, 0.24), (c + w / 2, 0.24)), ((c - w / 2, top), (c + w / 2, top))):
                k.board((a[0] - 0.03, vf - 0.024, z + a[1]), (b[0] + 0.03, vf - 0.024, z + b[1]), (0, -1, 0), 0.045, 0.024, "teak", panel_frame, 1, 0.004)
            for q in (c - w / 2, c + w / 2):
                k.board((q, vf - 0.022, z + 0.24), (q, vf - 0.022, z + top), (0, -1, 0), 0.045, 0.022, "teak", panel_frame, 1, 0.004)
    k.top_is = stone[1]
    k.slab_box(u0 - 0.09, u1 + 0.09, vf - 0.18, v + d / 2 + 0.03, z + 1.02, z + 1.08, *stone, ch=0.016, cell=1.1, joint=None, rough=0.3)


# ---------------------------------------------------------------------------------------------------- back bars
def b_lounge(k, u0, u1, v, z, h, S, wood="teak", tint="#8a5d3f", pick=1, glow=("white", "#ffb347", 0.5), m=BRASS, sign="board-happybrother", door="#a8744b", stone=("black", "#4a4a4c"), room_h=2.7):
    """a lounge's: cupboards with brass knobs under a stone ledge, shelves with a light under each before a lit stone back, posts between, a cornice"""
    U = units(u0, u1)
    kind, g, lit = glow
    d = 0.27
    k.box(u0, u1, v - 0.30, v, z, z + 0.08, IRON, "bdt")
    for a, b in zip(U, U[1:]):                                # cupboards, two doors a unit
        k.quad([k.P(a, v - 0.288, z + 0.08), k.P(b, v - 0.288, z + 0.08), k.P(b, v - 0.288, z + 0.945), k.P(a, v - 0.288, z + 0.945)], [(0, 0), (1, 0), (1, 1), (0, 1)], DARK)
        for q in range(2):
            p, r = a + (b - a) * q / 2 + 0.006, a + (b - a) * (q + 1) / 2 - 0.006
            w = r - p
            k.board(((p + r) / 2, v - 0.296, z + 0.1), ((p + r) / 2, v - 0.296, z + 0.93), (0, -1, 0), w - 0.12, 0.01, wood, door, pick, ends=False)
            for c in (p + 0.035, r - 0.035):
                k.board((c, v - 0.31, z + 0.09), (c, v - 0.31, z + 0.935), (0, -1, 0), 0.07, 0.022, wood, tint, pick, 0.004)
            for zz in (0.125, 0.9):
                k.board((p + 0.07, v - 0.31, z + zz), (r - 0.07, v - 0.31, z + zz), (0, -1, 0), 0.07, 0.022, wood, tint, pick, 0.004)
            c = r - 0.035 if q == 0 else p + 0.035
            k.lathe((c, v - 0.31, z + 0.56), [(0.006, 0.0), (0.006, 0.014), (0.015, 0.02), (0.014, 0.03), (0.0, 0.034)], m, 10, axis=(0, -1, 0))
    k.slab_box(u0 - 0.03, u1 + 0.03, v - 0.325, v, z + 0.945, z + 0.98, *stone, ch=0.005, joint=None, rough=0.12)
    k.slab_box(u0, u1, v - 0.012, v - 0.002, z + 0.98, z + 2.03, kind, g, ch=0.0, cell=0.66, rough=0.3, glow=lit)
    for u in U:
        u = min(max(u, u0 + 0.025), u1 - 0.025)
        k.board((u, v - d - 0.012, z + 0.98), (u, v - d - 0.012, z + 2.03), (0, -1, 0), 0.05, d, wood, tint, pick, 0.004)
    for zz in BOARDS[1:]:
        for a, b in zip(U, U[1:]):
            k.board((a + 0.02, v - d / 2, z + zz), (b - 0.02, v - d / 2, z + zz), (0, 0, 1), d, 0.026, wood, tint, pick, 0.003, back=True)
            if not k.low:
                k.box(a + 0.03, b - 0.03, v - d - 0.002, v - d + 0.004, z + zz - 0.022, z + zz - 0.006, m, "bd")
                k.box(a + 0.04, b - 0.04, v - 0.05, v - 0.035, z + zz - 0.036, z + zz - 0.027, LIT, "tb")
    k.box(u0 - 0.03, u1 + 0.03, v - 0.32, v, z + 2.03, z + 2.06, A.op("render", shade(tint, 0.6), 0.5, 0.0, 0.0), "b", 0.004)
    k.board((u0 - 0.05, v - 0.34, z + 2.11), (u1 + 0.05, v - 0.34, z + 2.11), (0, -1, 0), 0.11, 0.34, wood, tint, pick, 0.006, back=False)
    if not k.low:
        k.box(u0 - 0.05, u1 + 0.05, v - 0.3425, v - 0.34, z + 2.066, z + 2.076, m, "bd")
        k.box(u0 - 0.05, u1 + 0.05, v - 0.3425, v - 0.34, z + 2.146, z + 2.156, m, "bd")
    if sign and room_h > 2.68:
        w = min(2.4, (u1 - u0) * 0.6)
        zc = z + 2.17 + w * 0.0958 + 0.05
        c = (u0 + u1) / 2
        frame_pic(k, sign, (c, v - 0.1, zc), w, m=m, t=0.03, b=0.025)
        for q in (-0.36, 0, 0.36):                            # (its lamps on their arms)
            gooseneck(k, c + w * q, v - 0.1, zc + w * 0.0958 + 0.03, m)


def gooseneck(k, u, v, z, m=BRASS, c="#1d1d1f", out=0.3):
    if k.low:
        return
    P = [(u, v, z), (u, v - 0.02, z + 0.08), (u, v - out * 0.45, z + 0.16), (u, v - out * 0.9, z + 0.13), (u, v - out, z + 0.07)]
    k.tube([k.P(*p) for p in P], 0.008, m, seg=6)
    k.lathe((u, v - out - 0.004, z + 0.075), [(0.014, 0.0), (0.02, 0.02), (0.05, 0.05), (0.075, 0.085), (0.071, 0.085), (0.045, 0.05), (0.0, 0.03)], enamel(c), 12, axis=(0, 0.35, -1))
    k.lathe((u, v - out + 0.008, z + 0.035), [(0.0, 0.0), (0.022, 0.012), (0.026, 0.03), (0.0, 0.05)], LIT, 8, axis=(0, 0.35, -1))


FLOOD_LIT = Mat("lamp", "#f2f5ff")
FLOOD_TILT = 30.0                                              # degrees its face looks down (pipeline/accra_pipeline/beach.py write_lamps)


def floodlight(k, u, v, z, turn=0.0):
    """an LED flood on its bracket, standing on what is under (u, v, z) and lighting the sand in front: a black box 30 cm
    across, its lit panel behind a rim; `turn`: degrees it is swung to the right"""
    if k.low:
        return
    t, s = math.radians(FLOOD_TILT), math.radians(turn)
    n = (math.sin(s) * math.cos(t), -math.cos(s) * math.cos(t), -math.sin(t))
    r = (math.cos(s), math.sin(s), 0.0)
    w = (r[1] * -n[2] - 0.0 * -n[1], 0.0 * -n[0] - r[0] * -n[2], r[0] * -n[1] - r[1] * -n[0])
    if w[2] < 0:
        w = tuple(-q for q in w)
    c = (u + n[0] * 0.05, v - 0.1 + n[1] * 0.05, z + 0.17)
    at = lambda a, b, d: k.P(*(c[i] + r[i] * a + w[i] * b + n[i] * d for i in range(3)))
    q = lambda P_, m: k.quad(P_, [(0, 0), (1, 0), (1, 1), (0, 1)], m)
    a, b, d = 0.15, 0.115, 0.055
    q([at(-a, -b, 0), at(a, -b, 0), at(a, b, 0), at(-a, b, 0)], IRON)
    q([at(a, -b, -d), at(-a, -b, -d), at(-a, b, -d), at(a, b, -d)], IRON)
    q([at(-a, -b, -d), at(-a, -b, 0), at(-a, b, 0), at(-a, b, -d)], IRON)
    q([at(a, -b, 0), at(a, -b, -d), at(a, b, -d), at(a, b, 0)], IRON)
    q([at(-a, b, 0), at(a, b, 0), at(a, b, -d), at(-a, b, -d)], IRON)
    q([at(-a, -b, -d), at(a, -b, -d), at(a, -b, 0), at(-a, -b, 0)], IRON)
    q([at(-a + 0.018, -b + 0.018, 0.002), at(a - 0.018, -b + 0.018, 0.002), at(a - 0.018, b - 0.018, 0.002), at(-a + 0.018, b - 0.018, 0.002)], FLOOD_LIT)
    for i in range(5):                                         # (the fins that cool it)
        x = -a + 0.03 + i * (2 * a - 0.06) / 4
        q([at(x + 0.003, -b + 0.02, -d - 0.022), at(x - 0.003, -b + 0.02, -d - 0.022), at(x - 0.003, b - 0.02, -d - 0.022), at(x + 0.003, b - 0.02, -d - 0.022)], IRON)
        q([at(x - 0.003, -b + 0.02, -d - 0.022), at(x - 0.003, -b + 0.02, -d), at(x - 0.003, b - 0.02, -d), at(x - 0.003, b - 0.02, -d - 0.022)], IRON)
        q([at(x + 0.003, -b + 0.02, -d), at(x + 0.003, -b + 0.02, -d - 0.022), at(x + 0.003, b - 0.02, -d - 0.022), at(x + 0.003, b - 0.02, -d)], IRON)
    foot = k.P(u, v, z)
    k.tube([foot, k.P(u, v, z + 0.05)], 0.014, IRON, seg=6)
    k.tube([at(-a - 0.012, 0, -d / 2), k.P(u - r[0] * (a + 0.012), v - r[1] * (a + 0.012), z + 0.05), k.P(u + r[0] * (a + 0.012), v + r[1] * (a + 0.012), z + 0.05), at(a + 0.012, 0, -d / 2)], 0.008, IRON, seg=4)


def b_ropes(k, u0, u1, v, z, h, S, back=("mural-sea", "mural-sunset"), lay="pale", tint="#cbb28c", base="crates", beam=2.5, colours=("#a3231d", "#1f5fa8", "#d9a11f"), frame="#5a3d29", room_h=2.7, wood=None):
    """planks hung on ropes from a beam before a painted sea; crates under the lowest"""
    U = units(u0, u1)
    d = 0.27
    if back:
        z0, z1 = 0.86, 1.98
        n = max(1, round((u1 - u0) / 3.2))
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            k.pic(back[i % len(back)], ((a + b) / 2, v - 0.014, z + (z0 + z1) / 2), b - a, z1 - z0, tint=AS_IS)
        for zz in (z0 - 0.02, z1 + 0.02):
            k.board((u0 - 0.04, v - 0.03, z + zz), (u1 + 0.04, v - 0.03, z + zz), (0, -1, 0), 0.075, 0.03, "boat", None, None, 0.004)
        for u in (u0 - 0.01, u1 + 0.01):
            k.board((u, v - 0.028, z + z0), (u, v - 0.028, z + z1), (0, -1, 0), 0.075, 0.028, "boat", None, None, 0.004)
    zb = min(room_h - 0.12, beam)
    k.pole((u0 - 0.12, v - 0.14, z + zb), (u1 + 0.12, v - 0.14, z + zb), 0.045, 0.04, "pale", "#b79f7a")
    for i, zz in enumerate(BOARDS):
        for a, b in zip(U, U[1:]):
            k.board((a + 0.004, v - d / 2 - 0.004, z + zz), (b - 0.004, v - d / 2 - 0.004, z + zz), (0, 0, 1), d, 0.036, lay, tint, None, 0.006, back=True)
    for u in U:
        u = min(max(u, u0 + 0.03), u1 - 0.03)
        for w in (v - d + 0.014, v - 0.04):
            k.rope((u, w, z + 0.93), (u, w, z + zb), 0.012, 0.0)
            for zz in BOARDS:
                k.lash((u, w, z + zz - 0.055), (0, 0, 1), 0.012, 0.035)
        for w in (v - d + 0.014, v - 0.04):
            k.lash((u, w, z + zb), (1, 0, 0), 0.05, 0.05)
    if base == "crates":
        crates(k, u0 + 0.02, u1 - 0.02, v - 0.17, z, (3, 3, 2, 3, 2), colours)
    elif base == "pallet":
        k.wall_boards(u0, u1, v - 0.28, z, z + 0.92, "pale", 0.12, 0.02, upright=False)


def b_canes(k, u0, u1, v, z, h, S, cane="#bfa676", back="mat", back_tint=None, boards="teak", board_tint="#a97a4a", pick=1, rope="#bfa676", head=True, base="mat", room_h=2.7):
    """a frame of canes lashed at every joint, a woven mat behind, boards on its rungs"""
    U = units(u0, u1)
    d = 0.27
    k.sheet((u0, v - 0.012, z + 0.02), (u1, v - 0.012, z + 0.02), (u1, v - 0.012, z + 2.02), (u0, v - 0.012, z + 2.02), back, tint=back_tint)
    for u in U:
        u = min(max(u, u0 + 0.03), u1 - 0.03)
        k.pole((u, v - d + 0.0, z), (u, v - d + 0.0, z + 2.12), 0.028, None, tint=cane)
        k.pole((u, v - 0.035, z), (u, v - 0.035, z + 2.06), 0.024, None, tint=cane)
        for zz in (*BOARDS, 2.05):
            k.pole((u + 0.03, v - d - 0.06, z + zz - 0.045), (u + 0.03, v - 0.01, z + zz - 0.045), 0.016, None, tint=cane)
            k.lash((u, v - d, z + zz - 0.045), (0, 0, 1), 0.029, 0.05, rope)
    for zz in (0.12, *[q - 0.045 for q in BOARDS], 2.05):
        k.pole((u0 - 0.06, v - d - 0.036, z + zz), (u1 + 0.06, v - d - 0.036, z + zz), 0.019, None, tint=cane)
    for zz in BOARDS:
        for a, b in zip(U, U[1:]):
            k.board((a + 0.002, v - d / 2, z + zz), (b - 0.002, v - d / 2, z + zz), (0, 0, 1), d, 0.026, boards, board_tint, pick, 0.004, back=True)
    if base:
        for a, b in zip(U, U[1:]):
            k.sheet((a + 0.03, v - d + 0.012, z + 0.1), (b - 0.03, v - d + 0.012, z + 0.1), (b - 0.03, v - d + 0.012, z + 0.93), (a + 0.03, v - d + 0.012, z + 0.93), base, tint=back_tint)
    if head:
        skirt(S, k.f, u0 - 0.1, u1 + 0.1, v - d - 0.08, z + 2.32, 0.25, 2)
        k.pole((u0 - 0.12, v - d - 0.05, z + 2.3), (u1 + 0.12, v - d - 0.05, z + 2.3), 0.03, None, tint=cane)
        for u in (u0 + 0.03, u1 - 0.03):
            k.pole((u, v - d, z + 2.05), (u, v - d, z + 2.34), 0.028, None, tint=cane)


def b_niches(k, u0, u1, v, z, h, S, wall="#e0ad2e", inside="#1f6f8c", ledge=("cement", "#b5402a"), band="cement-1", room_h=2.7):
    """arched niches in a thick plastered front, painted inside in another colour, ledges of polished cement"""
    U = units(u0, u1)
    d = 0.28
    vf = v - d
    front, ins = A.op("render", wall, 0.8, 0.0, 0.15), A.op("render", inside, 0.8, 0.0, 0.1)
    Q = lambda pts, m: k.quad([k.P(*p) for p in pts], [(0, 0), (1, 0), (1, 1), (0, 1)][:len(pts)], m)
    zt = min(room_h, 2.62)
    seg = 5 if k.low else 12
    e = 0.055                                                 # (half a pier)
    z0 = 0.925
    for i, (a, b) in enumerate(zip(U, U[1:])):
        p, q = a + (e if i else 0.09), b - (e if i < len(U) - 2 else 0.09)
        R = (q - p) / 2
        zs = 2.38 - R if zt > 2.5 else 2.3 - R
        zs = max(zs, 1.98)
        ry = (min(zt - 0.12, zs + R) - zs)
        c = (p + q) / 2
        arc = [(c - R * math.cos(math.pi * j / seg), zs + ry * math.sin(math.pi * j / seg)) for j in range(seg + 1)]
        Q([(a, vf, z), (b, vf, z), (b, vf, z + z0), (a, vf, z + z0)], front)
        Q([(a, vf, z + z0), (p, vf, z + z0), (p, vf, z + zs), (a, vf, z + zs)], front)
        Q([(q, vf, z + z0), (b, vf, z + z0), (b, vf, z + zs), (q, vf, z + zs)], front)
        for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
            X0, X1 = a if x0 == arc[0][0] else x0, b if x1 == arc[-1][0] else x1
            Q([(x0, vf, z + y0), (x1, vf, z + y1), (X1, vf, z + zt), (X0, vf, z + zt)], front)
            Q([(x1, vf, z + y1), (x0, vf, z + y0), (x0, v - 0.004, z + y0), (x1, v - 0.004, z + y1)], ins)
        Q([(a, vf, z + zs), (p, vf, z + zs), (a, vf, z + zt)], front)
        Q([(q, vf, z + zs), (b, vf, z + zs), (b, vf, z + zt)], front)
        Q([(p, vf, z + z0), (p, v, z + z0), (p, v, z + zs), (p, vf, z + zs)][::-1], ins)
        Q([(q, vf, z + z0), (q, v, z + z0), (q, v, z + zs), (q, vf, z + zs)], ins)
        k.quad([k.P(x, v - 0.006, z + y) for x, y in [(p, z0), (q, z0), *arc[::-1]]], [(0, 0)] * (seg + 3), ins)
        for zz in BOARDS:
            k.slab_box(p - (0.0 if zz > 1 else 0.03), q + (0.0 if zz > 1 else 0.03), vf - (0.012 if zz > 1 else 0.035), v - 0.008, z + zz - 0.045, z + zz, *ledge, ch=0.008, cell=1.1, rough=0.35)
        if not k.low:                                         # (a roll of plaster round the arch)
            pts = [(p, z0)] + arc + [(q, z0)]
            k.tube([k.P(x, vf - 0.004, z + y) for x, y in pts], 0.017, front, seg=6)
    for u in (u0, u1):
        Q([(u, vf, z), (u, v, z), (u, v, z + zt), (u, vf, z + zt)], front)
    Q([(u0, vf, z + zt), (u1, vf, z + zt), (u1, v, z + zt), (u0, v, z + zt)], front)
    if band:
        k.tiles(u0, u1, z + 0.62, z + 0.82, vf - 0.005, band, 0.2 if not k.low else 0.4)
        k.tiles(u0, u1, z + 0.0, z + 0.2, vf - 0.005, band, 0.2 if not k.low else 0.4)


# ---------------------------------------------------------------------------------------------------- lamps and stools (repeated parts)
class _Flat:
    cs, sn = 1.0, 0.0
    P = staticmethod(lambda u, v, z=0.0: (u, v, z))


def seat(k, z, r, t, lay, tint, pick, seg=16):
    """a round seat cut from one strip of a layer, its top at z"""
    m = look(lay, tint)
    k.lathe((0, 0, z), [(r * 0.94, -t), (r, -t * 0.6), (r, -t * 0.25), (r * 0.95, 0.0)], m, seg, lay, pick=pick)
    q = LAY[lay]
    s0, s1 = q["strips"][pick if pick is not None else 0]
    c, w = (s0 + s1) / 2, min(1.0, (s1 - s0) * q["m"][0] / (2.02 * r))
    ring = [(r * 0.95 * math.cos(2 * math.pi * i / seg), r * 0.95 * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    k.quad([k.P(x, y, z) for x, y in ring], [(c + x * w / q["m"][0], 0.3 + y / q["m"][1]) for x, y in ring], m)


def near_shapes():
    """name: mesh, of the parts that come many times: lamp_… hangs from its socket at the origin, stool_… stands there"""
    out = {}

    def shape(name, fn, seed=3):
        name = name.replace("s_", "stool_") if name.startswith("s_") else "lamp_" + name
        k = Kit(_Flat(), False, seed)
        fn(k)
        ob = k.done("shape_" + name)
        import bpy
        me = ob.data
        bpy.data.objects.remove(ob)
        out[name] = me

    def globe(k, z=-0.085, r=0.038, cap=True):
        if cap:
            k.lathe((0, 0, z + r * 0.9), [(0.018, 0.0), (0.018, 0.035), (0.007, 0.045), (0.005, 0.06)], IRON, 8)
        k.lathe((0, 0, z), [(0.0, -r), (r * 0.62, -r * 0.8), (r, -r * 0.05), (r * 0.78, r * 0.62), (r * 0.42, r)], LIT, 10)
    shape("bulb", lambda k: globe(k))

    def dome(c, inner, R=0.19, H=0.17, m=None):
        def fn(k):
            o, i = m or enamel(c), enamel(inner, 0.35) if isinstance(inner, str) else inner
            k.lathe((0, 0, 0), [(0.022, 0.0), (0.03, -0.03), (0.045, -0.05), (R * 0.62, -0.05 - H * 0.35), (R * 0.93, -0.05 - H * 0.8), (R, -0.05 - H)], o, 18)
            k.lathe((0, 0, -0.004), [(R * 0.985, -0.046 - H), (R * 0.9, -0.05 - H * 0.8), (R * 0.58, -0.054 - H * 0.36), (0.03, -0.06)], i, 18)
            k.lathe((0, 0, 0), [(R, -0.05 - H), (R + 0.006, -0.054 - H), (R * 0.985, -0.05 - H)], o, 18)
            globe(k, -0.05 - H * 0.72, 0.04, False)
        return fn
    shape("brass", dome("#141416", BRASS, 0.17, 0.16))
    shape("enamel_red", dome("#b3271f", "#f0ece0"))
    shape("enamel_blue", dome("#1f5f8f", "#f0ece0"))
    shape("enamel_green", dome("#1f6b46", "#f0ece0"))
    shape("enamel_yellow", dome("#e0a81f", "#f0ece0"))
    shape("enamel_white", dome("#ece7da", "#f4f0e4"))
    shape("copper", dome("", "#e9b48a", 0.15, 0.2, metal("#b06a3c", 0.32, 0.95)))

    def basket(R, H, tint=None, flare=1.0):
        def fn(k):
            m = look("odds", tint)
            k.lathe((0, 0, 0), [(0.03, 0.01), (R * 0.5, -H * 0.1), (R * 0.88, -H * 0.36), (R, -H * 0.66), (R * flare * 0.96, -H)], m, 20, "odds", pick=0)
            k.tube([k.P(R * flare * 0.96 * math.cos(a), R * flare * 0.96 * math.sin(a), -H) for a in [2 * math.pi * j / 20 for j in range(20)]], 0.008, "bamboo", None, None, 5, close=True)
            globe(k, -H * 0.62, 0.042)
        return fn
    shape("basket", basket(0.22, 0.3))
    shape("basket_wide", basket(0.33, 0.24, None, 1.08))
    shape("basket_dark", basket(0.2, 0.36, "#8a7258", 0.8))

    def calabash(k):
        r = 0.15
        m = look("teak", "#c98a45")
        k.lathe((0, 0, -0.02), [(0.02, 0.0), (0.06, -0.012), (0.115, -0.05), (0.148, -0.12), (0.138, -0.2), (0.1, -0.255)], m, 16, "teak", pick=1)
        k.lathe((0, 0, -0.02), [(0.096, -0.255), (0.132, -0.2), (0.142, -0.12), (0.1, -0.05)], wash("#e6c48a", 0.8, 0.0), 16)
        for j in range(16):                                   # (holes cut in it, lit from inside)
            a = 2 * math.pi * j / 16
            for zz, rr in ((-0.115, 0.1505), (-0.165, 0.149), (-0.215, 0.135)):
                b = a + (0.2 if zz == -0.165 else 0)
                c = (rr * math.cos(b), rr * math.sin(b), zz)
                k.lathe(c, [(0.0, 0.0), (0.0085, -0.0015)], LIT, 6, axis=(math.cos(b), math.sin(b), 0))
        globe(k, -0.2, 0.04, False)
    shape("calabash", calabash)

    def cage(k):
        globe(k, -0.1, 0.045)
        for j in range(6):
            a = 2 * math.pi * j / 6
            q = [(0.025, -0.03), (0.062, -0.07), (0.07, -0.12), (0.05, -0.17), (0.0, -0.185)]
            k.tube([k.P(r * math.cos(a), r * math.sin(a), h) for r, h in q], 0.003, IRON, seg=4)
        for r, h in ((0.062, -0.07), (0.07, -0.12)):
            k.tube([k.P(r * math.cos(2 * math.pi * j / 12), r * math.sin(2 * math.pi * j / 12), h) for j in range(12)], 0.003, IRON, seg=4, close=True)
    shape("cage", cage)

    def ball(k):
        k.lathe((0, 0, 0), [(0.02, 0.0), (0.024, -0.02), (0.05, -0.028), (0.052, -0.04)], BRASS, 12)
        k.lathe((0, 0, 0), [(0.05, -0.038), (0.1, -0.075), (0.122, -0.14), (0.1, -0.21), (0.05, -0.245), (0.0, -0.254)], WHITE_LIT, 16)
    shape("ball", ball)

    # stools, 0.74 to the seat, standing at the origin
    def legs(k, r0, r1, h, w, lay, tint, pick, n=4, cross=(0.24, 0.42), t=0.02, mat=None):
        for i in range(n):
            a = 2 * math.pi * (i + 0.5) / n
            p, q = (r0 * math.cos(a), r0 * math.sin(a), 0), (r1 * math.cos(a), r1 * math.sin(a), h)
            k.tube([k.P(*p), k.P(*q)], w, mat, seg=6) if mat else k.pole(p, q, w, w * 0.85, lay, tint, pick, 6)
            for j, zz in enumerate(cross):
                b = 2 * math.pi * (i + 1.5) / n
                r = r0 + (r1 - r0) * zz / h
                p, q = (r * math.cos(a), r * math.sin(a), zz), (r * math.cos(b), r * math.sin(b), zz)
                k.tube([k.P(*p), k.P(*q)], w * 0.62, mat, seg=5) if mat else k.pole(p, q, w * 0.62, w * 0.62, lay, tint, pick, 5)

    def turned(tint, pick=0, rung=BRASS):
        def fn(k):
            legs(k, 0.19, 0.13, 0.71, 0.019, "teak", tint, pick, cross=(0.5,))
            k.tube([k.P(0.172 * math.cos(2 * math.pi * j / 16), 0.172 * math.sin(2 * math.pi * j / 16), 0.24) for j in range(16)], 0.0085, rung, seg=5, close=True)
            seat(k, 0.75, 0.175, 0.045, "teak", tint, pick)
        return fn
    shape("s_lounge", lambda k: (turned("#8a5d3f", 1)(k), k.lathe((0, 0, 0.745), [(0.168, 0.0), (0.182, 0.018), (0.178, 0.045), (0.14, 0.062), (0.0, 0.066)], enamel("#1c3f33", 0.5), 18)))
    shape("s_wood", turned("#c08a55", 0, IRON))

    def scaffold(k):                                          # (offcuts of the counter's top on two pairs of legs)
        for x in (-0.13, 0.13):
            for y, d in ((-0.15, 0.05), (0.15, -0.05)):
                k.board((x, y * 1.2, 0), (x, y * 0.86, 0.69), (1 if x > 0 else -1, 0, 0), 0.055, 0.03, "pale", "#c4ab86", None, 0.003, back=True)
            k.board((x, -0.17, 0.26), (x, 0.17, 0.26), (1 if x > 0 else -1, 0, 0), 0.05, 0.024, "pale", "#c4ab86", None, 0.003, back=True)
        k.board((-0.13, 0, 0.26), (0.13, 0, 0.26), (0, -1, 0), 0.05, 0.03, "pale", "#c4ab86", None, 0.003, back=True)
        for y in (-0.105, 0.0, 0.105):
            k.board((-0.2, y, 0.735), (0.2, y, 0.735), (0, 0, 1), 0.1, 0.04, "pale", "#cdb48e", None, 0.004, back=True)
    shape("s_scaffold", scaffold)

    def cane(k):
        legs(k, 0.18, 0.15, 0.7, 0.02, "bamboo", "#c9a96c", None, cross=(0.2, 0.62))
        for i in range(4):
            a = 2 * math.pi * (i + 0.5) / 4
            for zz, r in ((0.2, 0.171), (0.62, 0.153)):
                k.lash((r * math.cos(a), r * math.sin(a), zz), (0, 0, 1), 0.022, 0.04, "#bfa676")
        q = LAY["odds"]
        k.lathe((0, 0, 0.7), [(0.17, -0.02), (0.19, 0.01), (0.185, 0.045), (0.12, 0.062), (0.0, 0.058)], look("odds", None), 18, "odds", pick=0)
    shape("s_cane", cane)

    def painted(c, c2):
        def fn(k):
            m, m2 = enamel(c, 0.45), enamel(c2, 0.45)
            legs(k, 0.18, 0.125, 0.71, 0.017, None, None, None, cross=(0.24, 0.46), mat=m)
            k.lathe((0, 0, 0.75), [(0.165, -0.04), (0.175, -0.026), (0.175, -0.008), (0.165, 0.0), (0.0, 0.004)], m2, 18)
        return fn
    shape("s_red", painted("#a8321f", "#e0ad2e"))
    shape("cord", lambda k: k.tube([k.P(0, 0, 0), k.P(0, 0, 1)], 1.0, IRON, seg=4))
    return out


# ---------------------------------------------------------------------------------------------------- the room about it
def r_golden(k, c, S):
    f, h, vb = c.f, c.h, c.vb
    v = vb - 0.075
    ink = A.op("render", "#285546", 0.8, 0.0, 0.06)
    # the wall behind the bar in ink blue, slats up to the shoulder where the back bar isn't, a line of brass
    for a, b in c.free:
        k.quad([k.P(a, v - 0.004, 1.12), k.P(b, v - 0.004, 1.12), k.P(b, v - 0.004, h), k.P(a, v - 0.004, h)], [(0, 0), (1, 0), (1, 1), (0, 1)], ink)
        k.wall_boards(a, b, v - 0.022, 0.0, 1.1, "teak", 0.13 if not k.low else 0.5, 0.02, "#a8744b", 1, ch=0.003)
        k.board((a, v - 0.05, 1.12), (b, v - 0.05, 1.12), (0, -1, 0), 0.05, 0.05, "teak", "#8a5d3f", 1, 0.006)
        if not k.low:
            k.box(a, b, v - 0.0525, v - 0.05, 1.135, 1.142, BRASS, "bd")
    if c.shelf:
        a, b = c.shelf
        k.quad([k.P(a, v - 0.004, 2.0), k.P(b, v - 0.004, 2.0), k.P(b, v - 0.004, h), k.P(a, v - 0.004, h)], [(0, 0), (1, 0), (1, 1), (0, 1)], ink)
    d0, d1 = c.door
    k.quad([k.P(d0, v - 0.004, 2.05), k.P(d1, v - 0.004, 2.05), k.P(d1, v - 0.004, h), k.P(d0, v - 0.004, h)], [(0, 0), (1, 0), (1, 1), (0, 1)], ink)
    door_frame(k, d0, d1, v, tint="#8a5d3f")
    pics = ["poster-nights", "poster-happybrother", "poster-runners", "poster-fire", "poster-meetme", "poster-rocktop"]
    i = 0
    for a, b in c.free:
        n = int((b - a) / 0.95)
        for q in range(n):
            frame_pic(k, pics[i % 6], (a + (b - a) * (q + 0.5) / n, v - 0.006, 1.8), 0.6, m=BRASS if i % 2 else DARK)
            i += 1
    # over the counter a frame of black steel with its lamps
    for (a, b, w) in c.cs:
        zz = min(3.05, c.top((a + b) / 2, w) - 0.1)             # (over the lamps, clear of the board on the wall)
        for q in (w - 0.22, w + 0.12):
            k.box(a + 0.15, b - 0.15, q - 0.018, q + 0.018, zz, zz + 0.036, IRON, "")
        n = max(2, round((b - a) / 1.3))
        for j in range(n + 1):
            u = a + 0.17 + (b - a - 0.34) * j / n
            k.box(u - 0.016, u + 0.016, w - 0.2, w + 0.1, zz, zz + 0.032, IRON, "")
            for q in (w - 0.22, w + 0.12):
                k.box(u - 0.008, u + 0.008, q - 0.008, q + 0.008, zz + 0.03, c.top(u, q) - 0.02, IRON, "td")
        stools(k, "lounge", a, b, w, 0.0)


def r_boat(k, c, S):
    f, h, vb = c.f, c.h, c.vb
    v = vb - 0.075
    tints = [("peel", "#e9e1cd", None)] * 4 + [("peel", "#5fb0ae", None)] * 2 + [("pale", "#cdb893", None)] * 2 + [("boat", "#c8c8c8", None)]
    for a, b in c.free:
        k.wall_boards(a, b, v - 0.024, 0.0, h - 0.13, "grey", 0.17 if not k.low else 0.5, 0.022, tints=tints, ch=0.004, upright=False)
    if c.shelf:
        a, b = c.shelf
        k.wall_boards(a - 0.02, b + 0.02, v - 0.012, 2.02, h - 0.13, "grey", 0.17 if not k.low else 0.4, 0.01, tints=tints, ch=0.0, upright=False)
        k.wall_boards(a - 0.02, b + 0.02, v - 0.012, 0.0, 0.84, "grey", 0.2 if not k.low else 0.6, 0.01, tints=tints, ch=0.0, upright=False)
    d0, d1 = c.door
    door_frame(k, d0, d1, v - 0.02, lay="boat", pick=None, h=2.05)
    curtain(k, "wax-2", d0, d1, v - 0.03)
    for a, b in c.free:
        if b - a > 1.2:
            m = (a + b) / 2
            paddle(k, (m - 0.42, v - 0.06, 2.35), (m + 0.42, v - 0.06, 0.85), tint="#c94a2c")
            paddle(k, (m + 0.42, v - 0.085, 2.35), (m - 0.42, v - 0.085, 0.85), tint="#2f7fa8")
            break
    for (a, b, w) in c.cs:
        lifebuoy(k, (a + (b - a) * 0.72, w - 0.275 - 0.055, 0.5), 0.3, 0.055)
        stools(k, "scaffold", a, b, w, 0.0)
        # a net let down from the joists over the counter's front, floats along its foot
        z1, z0 = h - 0.2, 2.2
        nn = max(2, round((b - a) / 1.7))
        for i in range(nn):
            p, q = a + (b - a) * i / nn, a + (b - a) * (i + 1) / nn
            sag = lambda s, t, n: n * 0.0 + __import__("mathutils").Vector((0, 0, -0.17 * 4 * s * (1 - s) * (1 - t * 0.55)))
            k.sheet((p, w - 0.62, z0 + 0.12), (q, w - 0.62, z0 + 0.12), (q, w - 0.5, z1), (p, w - 0.5, z1), "odds", 3, "#dccaa0", div=9, bow=sag, big=3.0 if k.low else 1.9)
            floats(k, [(p + (q - p) * t, w - 0.625, z0 + 0.12 - 0.17 * 4 * t * (1 - t)) for t in (0.08, 0.5, 0.92)])
            k.rope((p, w - 0.62, z0 + 0.12), (q, w - 0.62, z0 + 0.12), 0.007, 0.17, 10)


def r_tiki(k, c, S):
    f, h, vb = c.f, c.h, c.vb
    v = vb - 0.075
    for a, b in c.free:
        k.sheet((a, v - 0.01, 0.02), (b, v - 0.01, 0.02), (b, v - 0.01, h - 0.02), (a, v - 0.01, h - 0.02), "weave")
        n = max(1, round((b - a) / 0.9))
        for i in range(n + 1):
            u = a + (b - a) * i / n
            k.pole((u, v - 0.03, 0.0), (u, v - 0.03, h - 0.03), 0.022, None)
    if c.shelf:
        a, b = c.shelf
        k.sheet((a, v - 0.01, 2.0), (b, v - 0.01, 2.0), (b, v - 0.01, h - 0.02), (a, v - 0.01, h - 0.02), "weave")
    d0, d1 = c.door
    for u in (d0 - 0.03, d1 + 0.03):
        k.pole((u, v - 0.04, 0.0), (u, v - 0.04, 2.14), 0.035, None)
    k.pole((d0 - 0.12, v - 0.045, 2.08), (d1 + 0.12, v - 0.045, 2.08), 0.032, None)
    for u in (d0 - 0.03, d1 + 0.03):
        k.lash((u, v - 0.045, 2.08), (1, 0, 0), 0.034, 0.07)
    bead_curtain(k, d0, d1, v, 2.05, ("#8a4b24", "#d8b06a", "#8a4b24", "#3d2616"))
    # a pole along over the counter's front with straw hung from it, held at its ends
    for (a, b, w) in c.cs:
        zz = 2.3
        k.pole((a - 0.25, w - 0.42, zz), (b + 0.25, w - 0.42, zz), 0.04, None)
        skirt(S, f, a - 0.24, b + 0.24, w - 0.45, zz + 0.02, 0.26, 3)
        for u in (a - 0.02, b + 0.02):
            k.pole((u, w - 0.36, 1.08), (u, w - 0.36, c.top(u, w - 0.36) - 0.02), 0.042, None)
            for q in (1.12, zz):
                k.lash((u, w - 0.36, q), (0, 0, 1), 0.044, 0.07)
    for (a, b, w) in c.cs:
        stools(k, "cane", a, b, w, 0.0)
    if c.free:
        a, b = max(c.free, key=lambda r: r[1] - r[0])
        for i, (x, hh) in enumerate(((0.25, 0.62), (0.62, 0.5))):
            if b - a > x + 0.25:
                drum(k, a + x, v - 0.34 - 0.1 * i, 0.0, hh, 0.17 if i == 0 else 0.14, "#8a5230" if i == 0 else "#5f3a24")


def r_mama(k, c, S):
    f, h, vb = c.f, c.h, c.vb
    v = vb - 0.075
    red, yel = A.op("render", "#a8321f", 0.7, 0.0, 0.15), A.op("render", "#e0ad2e", 0.8, 0.0, 0.15)
    for a, b in c.free:
        k.quad([k.P(a, v - 0.004, 0.0), k.P(b, v - 0.004, 0.0), k.P(b, v - 0.004, 1.0), k.P(a, v - 0.004, 1.0)], [(0, 0), (1, 0), (1, 1), (0, 1)], red)
        k.quad([k.P(a, v - 0.004, 1.0), k.P(b, v - 0.004, 1.0), k.P(b, v - 0.004, h), k.P(a, v - 0.004, h)], [(0, 0), (1, 0), (1, 1), (0, 1)], yel)
        k.tiles(a, b, 1.0, 1.2, v - 0.008, "cement-2", 0.2 if not k.low else 0.4)
        if b - a > 0.75:
            m = (a + b) / 2
            frame_pic(k, "chalk-today", (m, v - 0.012, 1.72), 0.62, m=look("teak", "#7a4a2a"))
    d0, d1 = c.door
    door_frame(k, d0, d1, v, tint="#2f6f86", lay="peel", pick=None)
    curtain(k, "wax-1", d0, d1, v - 0.02)
    # little flags across it, front to back
    for i in range(3):
        a = c.v0 + 0.3 + (vb - c.v0 - 0.6) * i / 2
        bunting(k, (c.u0 + 0.15, a, h - 0.06), (c.u1 - 0.15, a, h - 0.06), sag=0.2)
    for (a, b, w) in c.cs:
        stools(k, "red", a, b, w, 0.0)
    hand_wash(k, c.u0 + 0.42, c.v0 + 0.5, 0.0, "#c8362c")


LOOKS = {
    "golden-hour": dict(counter=(c_lounge, {}), back=(b_lounge, {}), room=r_golden, lamp="brass", over="brass", floor=dict(kind="tiles", names=["cement-3"], tint="#8f8f8f")),
    "beach-bar": dict(counter=(c_boat, {}), back=(b_ropes, {}), room=r_boat, lamp="bulb", over="basket", floor=dict(kind="boards", lay="pale", tint="#a89a82")),
    "greenhut": dict(counter=(c_tiki, {"cross": True}), back=(b_canes, {}), room=r_tiki, lamp="basket_wide", over="calabash", floor=dict(kind="boards", lay="pale", tint="#b8925f")),
    "mamas-place": dict(counter=(c_masonry, {"panel": ["wax-1", "wax-3"]}), back=(b_niches, {}), room=r_mama, lamp="enamel_red", over="enamel_yellow", floor=dict(kind="tiles", names=["cement-1", "cement-4"])),
}


def lay_floor(k, spec, u0, u1, v0, v1, z, holes=()):
    """the floor people see: boards or tiles over the plinth's top"""
    if spec["kind"] == "boards":
        w = spec.get("w", 0.145)
        lay, tint = spec["lay"], spec.get("tint")
        pk = spec.get("pick", 0 if lay == "teak" else None)   # (teak's two scans are a light and a dark one: a floor is of one)
        n = max(1, round((v1 - v0) / w)) if not k.low else max(1, round((v1 - v0) / 0.5))
        # (under the joints one dark face, and round the whole floor its boards' edge: no sides drawn board by board, which
        # nobody sees and every lamp lit)
        k.quad([k.P(u0, v0, z + 0.003), k.P(u1, v0, z + 0.003), k.P(u1, v1, z + 0.003), k.P(u0, v1, z + 0.003)], UNIT4, A.op("render", shade(tint or look(lay).name.split("_")[2], 0.3), 1.0, 0.0, 0.0))
        if not k.low:
            was = k.rnd.getstate()
            for p, q, d in (((u0, v0), (u1, v0), (0, -1, 0)), ((u1, v1), (u0, v1), (0, 1, 0)), ((u0, v1), (u0, v0), (-1, 0, 0)), ((u1, v0), (u1, v1), (1, 0, 0))):
                k.board((*p, z + 0.006), (*q, z + 0.006), d, 0.012, 0.004, lay, tint, pk, ends=False, edges=False)
            k.rnd.setstate(was)
        for i in range(n):
            a, b = v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n
            dz = 0.0 if k.low else 0.0025 * k.rnd.random()
            u = u0
            first = True
            while u < u1 - 0.05:                              # (lengths of two metres or so, joints apart from row to row)
                l = LAY[lay]["m"][1] * (k.rnd.uniform(0.3, 1.0) if first else 0.98)
                e = u1 if u1 - u - l < 0.35 else u + l
                k.board((u, (a + b) / 2, z + 0.012 + dz), (e - 0.003, (a + b) / 2, z + 0.012 + dz), (0, 0, 1), (b - a) - 0.005, 0.012, lay, tint, pk, 0.0, joint=False, ends=False, edges=False)
                u, first = e, False
    elif spec["kind"] == "tiles":
        s = spec.get("size", 0.4)
        k.tiles(u0, u1, v0, v1, z + 0.004, spec["names"], s if not k.low else s, flat=True, rough=spec.get("rough", 0.4), tint=spec.get("tint", AS_IS))
    elif spec["kind"] == "slabs":
        k.slab_box(u0, u1, v0, v1, z, z + 0.006, spec["stone"], spec["tint"], ch=0.0, cell=spec.get("cell", 0.6), joint=spec.get("joint"), rough=spec.get("rough", 0.25))
