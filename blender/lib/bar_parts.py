"""More of what the beach bars are fitted out with (blender/lib/bar_looks.py has the first four bars' parts and says what a
counter and a back bar are given): fourteen counters, the back bars put together from a base, a back, shelves, posts and a
head of their own, what hangs over a counter, and stools, drums, blocks and taps that come many times."""
import math

import accra as A
from mathutils import Vector

import bar_looks as B
from bar_looks import (BOARDS, BRASS, CHROME, DARK, IRON, LIT, RUSTY, STEEL, WHITE_LIT, behind, beer_crate, crates, enamel, ends, foot_rail, frame_pic, gooseneck, metal, skirt, units, wash)
from barkit import AS_IS, LAY, PIC, TEX, Mat, look, shade

UNIT = [(0, 0), (1, 0), (1, 1), (0, 1)]


def Q(k, pts, m, uv=None):
    k.quad([k.P(*p) for p in pts], uv or (UNIT[:len(pts)] if len(pts) < 5 else [(0, 0)] * len(pts)), m)


def wq(k, a, b, v, z0, z1, m):
    """a wall's piece seen from -v"""
    if b - a > 1e-3 and z1 - z0 > 1e-3:
        Q(k, [(a, v, z0), (b, v, z0), (b, v, z1), (a, v, z1)], m)


def lit(k, pts, colour, o=0.45, rough=0.4, day=None):
    """a sheet of light: a plain stone lit from behind (its vein hardly shows), pts seen anticlockwise. With `day` (0 to 1: how
    much of its light it keeps by day, as a chiller does) no stone at all: one even colour"""
    P_ = [Vector(p) for p in pts]
    w, h = (P_[1] - P_[0]).length, (P_[-1] - P_[0]).length
    uv = slab_uv(k, "white", [(0, 0), (w, 0), (w, h), (0, h)], max(w, h, 0.6))
    Q(k, pts, look("stone", colour, rough, day, o), uv if day is None else [EVEN] * 4)


EVEN = (0.3462, 0.1187)                                       # (a spot of the white stone with nothing in it)
COLD_LIT = Mat("lamp", "#eef5ff")


def cold_box(k, a, b, f, v, z, z0, z1, boards, S, t=0.022, glow="#eaf1f2", door=0.012, grip=(1.3, 1.68), frame=0.026):
    """a chiller's inside from a to b, z0 to z1 over the floor z, and its two glass doors at f: white all round, its back lit,
    a lamp down each side and down both sides of the middle post; `t` its walls, `door` how far before f the pane is"""
    i0, i1, w, mid = a + t, b - t, v - 0.02, (a + b) / 2
    lit(k, [(i0, w, z + z0), (i1, w, z + z0), (i1, w, z + z1), (i0, w, z + z1)], glow, 0.09 if k.low else 0.24, 0.35, day=1.0)
    side = look("stone", glow, 0.4, 1.0, 0.02 if k.low else 0.1)            # (the plain model's go on Low, where white on white is all one)
    Q(k, [(i0, f, z + z0), (i0, w, z + z0), (i0, w, z + z1), (i0, f, z + z1)], side, [EVEN] * 4)
    Q(k, [(i1, w, z + z0), (i1, f, z + z0), (i1, f, z + z1), (i1, w, z + z1)], side, [EVEN] * 4)
    Q(k, [(i0, w, z + z1 - 0.004), (i1, w, z + z1 - 0.004), (i1, f, z + z1 - 0.004), (i0, f, z + z1 - 0.004)], side, [EVEN] * 4)
    for zz in boards:                                         # (in the chiller's own light, not the room's: top, underside, front)
        e, y0, y1 = v - (0.285 if k.low else 0.288), z + zz - (0.012 if k.low else 0.03), z + zz + (0.0 if k.low else 0.006)
        Q(k, [(i0, e, z + zz), (i1, e, z + zz), (i1, w, z + zz), (i0, w, z + zz)], side, [EVEN] * 4)
        Q(k, [(i0, w, z + zz - 0.012), (i1, w, z + zz - 0.012), (i1, e, z + zz - 0.012), (i0, e, z + zz - 0.012)], side, [EVEN] * 4)
        Q(k, [(i0, e, y0), (i1, e, y0), (i1, e, y1), (i0, e, y1)], side, [EVEN] * 4)
    for p in ((i0 + 0.002, i0 + 0.012), (i1 - 0.012, i1 - 0.002)):
        k.box(*p, max(f + 0.002, v - 0.29), v - 0.275, z + z0 + 0.02, z + z1 - 0.03, COLD_LIT, "bdt")
    if k.low:
        return
    k.box(mid - 0.009, mid + 0.009, max(f + 0.001, v - 0.302), v - 0.2885, z + z0 + 0.02, z + z1 - 0.02, COLD_LIT, "bdt")
    dark = wash("#1b1c1e", 0.35, 0.0)
    for p, q, hx in ((a, mid, 1), (mid, b, -1)):              # two doors: frames, handles, panes
        for x0, x1, y0, y1 in ((p, q, z0, z0 + 0.032), (p, q, z1 - 0.032, z1), (p, p + frame, z0 + 0.032, z1 - 0.032), (q - frame, q, z0 + 0.032, z1 - 0.032)):
            k.box(x0 + 0.001, x1 - 0.001, f - door - 0.008, f + 0.004, z + y0, z + y1, dark, "b")
        x = q - frame / 2 if hx > 0 else p + frame / 2
        k.tube([k.P(x, f - door - 0.033, z + grip[0]), k.P(x, f - door - 0.033, z + grip[1])], 0.008, STEEL, seg=5)
    if getattr(S, "g", None) is not None:
        S.g.face([k.f.P(x, f - door, z + y) for x, y in ((a + frame, z0 + 0.032), (b - frame, z0 + 0.032), (b - frame, z1 - 0.032), (a + frame, z1 - 0.032))], S.pane())


MIRROR = Mat("mirror", "#ffffff", 0.05, 1.0, None)            # (the room it faces worked out in the shader: src/surface/bar.ts)


# ---------------------------------------------------------------------------------------------------- round a counter
def path(u0, u1, v, d, r=0.0, o=0.0, seg=6, back=0.0):
    """a counter's outline from its left back corner round the front to the right back one, its front corners round (r), o out"""
    vf, vb = v - d / 2, v + d / 2 + back
    if r <= 0:
        return [(u0 - o, vb), (u0 - o, vf - o), (u1 + o, vf - o), (u1 + o, vb)]
    R, cv = r + o, vf + r
    A_ = [math.pi / 2 * i / seg for i in range(seg + 1)]
    return [(u0 - o, vb)] + [(u0 + r - R * math.cos(a), cv - R * math.sin(a)) for a in A_] + [(u1 - r + R * math.sin(a), cv - R * math.cos(a)) for a in A_] + [(u1 + o, vb)]


def lengths(P):
    s = [0.0]
    for p, q in zip(P, P[1:]):
        s.append(s[-1] + math.dist(p, q))
    return s


def at(P, L, s):
    """the point s along P, its way and the way out of it"""
    i = max(0, min(len(P) - 2, next((j for j in range(len(L) - 1) if L[j + 1] >= s), len(P) - 2)))
    t = (s - L[i]) / max(1e-9, L[i + 1] - L[i])
    p, q = P[i], P[i + 1]
    d = ((q[0] - p[0]) / max(1e-9, L[i + 1] - L[i]), (q[1] - p[1]) / max(1e-9, L[i + 1] - L[i]))
    return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), d, (d[1], -d[0])


def skin(k, P, z0, z1, m, smooth=False, lean=0.0):
    a = k.add([k.P(*p, z0) for p in P])
    b = k.add([k.P(*p, z1) for p in P])
    for i in range(len(P) - 1):
        k.face([a[i], a[i + 1], b[i + 1], b[i]], UNIT, m, smooth)


def skin_pic(k, P, z0, z1, name, tint=AS_IS, w=None, h=None, rough=0.35, turn=True, off=0.0):
    """a picture that tiles laid round P, each tile its own way about"""
    q = PIC.get(name)
    if not q:
        from barkit import missing
        missing.add(name)
        return
    w, h = w or q["w"], h or q["h"]
    L = lengths(P)
    mat = A.op(TEX["layers"][q["l"]]["name"], tint, rough, None, None)
    u0, t, u1, b = q["r"]
    va, vb = 1 - b, 1 - t
    nz = max(1, round((z1 - z0) / h))
    n = max(1, round(L[-1] / w))
    w = L[-1] / n
    cuts = sorted({round(s, 5) for s in L} | {round(w * i, 5) for i in range(n + 1)})
    way = {}
    for s0, s1 in zip(cuts, cuts[1:]):
        if s1 - s0 < 1e-4:
            continue
        i = min(n - 1, int((s0 + s1) / 2 / w))
        p, r = at(P, L, s0 + 1e-6)[0], at(P, L, s1 - 1e-6)[0]
        for j in range(nz):
            fx, fy = way.setdefault((i, j), (k.rnd.random() < 0.5, k.rnd.random() < 0.5) if turn else (False, False))
            x0, x1 = s0 / w - i, s1 / w - i
            x0, x1 = (1 - x0, 1 - x1) if fx else (x0, x1)
            y0, y1 = (1.0, 0.0) if fy else (0.0, 1.0)
            U, V = lambda x: u0 + (u1 - u0) * x, lambda y: va + (vb - va) * y
            za, zb = z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
            k.quad([k.P(*p, za), k.P(*r, za), k.P(*r, zb), k.P(*p, zb)], [(U(x0), V(y0)), (U(x1), V(y0)), (U(x1), V(y1)), (U(x0), V(y1))], mat)


def slab_uv(k, kind, pts, cell=0.6):
    """a polygon (metres) cut from one of the stone slabs, turned its own way"""
    U, V = {"terrazzo": (0.0, 0.5), "black": (0.5, 0.5), "white": (0.0, 0.0), "cement": (0.5, 0.0)}[kind]
    e = 2.5 / TEX["size"]
    x0, y0 = min(p[0] for p in pts), min(p[1] for p in pts)
    w, h = max(p[0] for p in pts) - x0, max(p[1] for p in pts) - y0
    c = max(cell, w, h)
    ou, ov, t = k.rnd.random() * (1 - w / c), k.rnd.random() * (1 - h / c), k.rnd.randrange(8)
    out = []
    for x, y in pts:
        x, y = ou + (x - x0) / c, ov + (y - y0) / c
        if t & 1: x = 1 - x
        if t & 2: y = 1 - y
        if t & 4: x, y = y, x
        out.append((U + e + x * (0.5 - 2 * e), V + e + y * (0.5 - 2 * e)))
    return out


def round_top(k, u0, u1, v, d, r, o, z0, z1, kind, tint, ch=0.012, back=0.03, rough=0.22):
    """a stone top with round front corners"""
    k.top_is = tint
    seg = 3 if k.low else 7
    ch = 0.0 if k.low else ch
    P, I = path(u0, u1, v, d, r, o, seg, back), path(u0, u1, v, d, r, o - ch, seg, back)
    m = look("stone", tint, rough)
    L = lengths(P)
    for i in range(len(P) - 1):
        n = max(1, math.ceil((L[i + 1] - L[i]) / 0.6 - 0.05))
        for j in range(n):
            f = lambda R, t: (R[i][0] + (R[i + 1][0] - R[i][0]) * t, R[i][1] + (R[i + 1][1] - R[i][1]) * t)
            a, b, w = f(P, j / n), f(P, (j + 1) / n), (L[i + 1] - L[i]) / n
            k.quad([k.P(*a, z0), k.P(*b, z0), k.P(*b, z1 - ch), k.P(*a, z1 - ch)], slab_uv(k, kind, [(0, 0), (w, 0), (w, z1 - z0), (0, z1 - z0)]), m)
            if ch:
                a2, b2 = f(I, j / n), f(I, (j + 1) / n)
                k.quad([k.P(*a, z1 - ch), k.P(*b, z1 - ch), k.P(*b2, z1), k.P(*a2, z1)], slab_uv(k, kind, [(0, 0), (w, 0), (w, ch), (0, ch)]), m)
    vb, rr = v + d / 2 + back, max(r, 0.02)
    left, right = [p for p in I if p[0] <= u0 + rr + 1e-6], [p for p in I if p[0] >= u1 - rr - 1e-6]
    ca, cb = max(p[0] for p in left), min(p[0] for p in right)
    vf = min(p[1] for p in I)
    polys = [left + [(ca, vb)], [(cb, vb)] + right]
    n = max(1, math.ceil((cb - ca) / 0.6 - 0.05))
    for j in range(n):
        a, b = ca + (cb - ca) * j / n, ca + (cb - ca) * (j + 1) / n
        polys.append([(a, vb), (a, vf), (b, vf), (b, vb)])
    for q in polys:
        k.quad([k.P(*p, z1) for p in q], slab_uv(k, kind, q), m)
    if not k.low:                                             # (its underside, seen from a stool)
        Q(k, [(u1 + o, v - d / 2 - o * (0.7 if r else 1), z0), (u0 - o, v - d / 2 - o * (0.7 if r else 1), z0), (u0 - o, vb, z0), (u1 + o, vb, z0)][::-1][::-1], wash(shade(tint, 0.45), 0.8, 0.0))


def flutes(k, P, z0, z1, m, w=0.055, bulge=1.0, seg=4):
    """half round flutes side by side all along P"""
    L = lengths(P)
    w = w if not k.low else 0.22
    seg = seg if not k.low else 2
    n = max(2, round(L[-1] / w))
    w = L[-1] / n
    for i in range(n):
        p, T, N = at(P, L, w * (i + 0.5))
        ring = [(p[0] - T[0] * math.cos(math.pi * j / seg) * w * 0.49 + N[0] * math.sin(math.pi * j / seg) * w * 0.5 * bulge,
                 p[1] - T[1] * math.cos(math.pi * j / seg) * w * 0.49 + N[1] * math.sin(math.pi * j / seg) * w * 0.5 * bulge) for j in range(seg + 1)]
        skin(k, ring, z0, z1, m, True)


def line(k, P, z, r, m, seg=5):
    """a bar or a line of light round P at the height z"""
    k.tube([k.P(*p, z) for p in P], r, m, seg=seg)


def top(k, u0, u1, v, z, d, kind="boards", **q):
    """a counter's top, 1.08 over the floor: boards (lay, tint, w, t), stone (stone, tint), steel, tiles (name, edge)"""
    k.top_is = {"boards": q.get("tint", "#c9b08a"), "stone": q.get("tint", "#d8d2c4")}.get(kind)
    vf, vb = v - d / 2, v + d / 2
    e = q.get("out", 0.17)
    if kind == "boards":
        k.top_boards(u0 - 0.11, u1 + 0.11, vf - e, vb + 0.03, z + 1.08, q.get("lay", "pale"), q.get("w", 0.18), q.get("t", 0.055), q.get("tint", "#c9b08a"), q.get("pick"), ch=0.007, over=q.get("over", 0.03), tints=q.get("tints"))
    elif kind == "stone":
        k.slab_box(u0 - 0.09, u1 + 0.09, vf - e, vb + 0.035, z + 1.02, z + 1.08, q.get("stone", "terrazzo"), q.get("tint", "#d8d2c4"), ch=q.get("ch", 0.012), cell=q.get("cell", 0.8), joint=q.get("joint"), rough=q.get("rough", 0.2))
    elif kind == "steel":
        m = metal(q.get("tint", "#aeb3b4"), 0.36, 0.85)
        k.box(u0 - 0.09, u1 + 0.09, vf - e, vb + 0.03, z + 1.03, z + 1.08, m, "d", 0.006)
        if not k.low:
            for i in range(1, max(2, round((u1 - u0) / 1.6))):
                u = u0 + (u1 - u0) * i / max(2, round((u1 - u0) / 1.6))
                k.box(u - 0.002, u + 0.002, vf - e - 0.0006, vb, z + 1.07, z + 1.0806, IRON, "bdlr")
    elif kind == "tiles":
        n = q.get("size", 0.2)
        k.tiles(u0 - 0.07, u1 + 0.07, vf - e + 0.03, vb + 0.01, z + 1.0795, q["name"], n if not k.low else 0.4, flat=True, rough=0.25)
        lay, tint, pick = q.get("edge", ("teak", "#7a4a2a", 1))
        for a, b, n_, t in (((u0 - 0.1, vf - e, z + 1.052), (u1 + 0.1, vf - e, z + 1.052), (0, -1, 0), 0.03), ((u0 - 0.1, vb + 0.03, z + 1.052), (u0 - 0.1, vf - e, z + 1.052), (-1, 0, 0), 0.03), ((u1 + 0.1, vf - e, z + 1.052), (u1 + 0.1, vb + 0.03, z + 1.052), (1, 0, 0), 0.03)):
            k.board(a, b, n_, 0.062, t, lay, tint, pick, 0.006)


def under(k, u0, u1, v, z, d, m=DARK, back=None):
    """the mass a cladding stands before: dark, so a joint is a dark line; the barman's side boarded"""
    vf = v - d / 2
    skin(k, path(u0 + 0.012, u1 - 0.012, v, d - 0.024), z, z + 1.02, m)
    behind(k, u0, u1, v, z, d, *(back or ("pale",))[:2])


# ---------------------------------------------------------------------------------------------------- counters
def c_flute(k, u0, u1, v, z, d, S, c="#e9e4d9", r=0.24, w=0.055, stone=("terrazzo", "#d9d3c6"), kick="#2a2623", led=LIT, rail=None, thick=0.07, band=None, bulge=1.0):
    """fluted plaster with round corners, a thick stone top, a line of light under it and at the foot"""
    r = min(r, d * 0.48)
    P = path(u0, u1, v, d, r, 0.0, 4 if k.low else 8)
    skin(k, path(u0, u1, v, d, r, -0.05, 4 if k.low else 8), z, z + 0.1, wash(kick, 0.7, 0.0))
    skin(k, P, z + 0.1, z + 1.0, wash(shade(c, 0.6), 0.8, 0.0))
    flutes(k, P, z + 0.1, z + 1.0, wash(c, 0.62, 0.05), w, bulge)
    if band:
        skin(k, path(u0, u1, v, d, r, w * 0.55, 4 if k.low else 8), z + 0.86, z + 1.0, enamel(band, 0.4))
    behind(k, u0, u1, v, z, d, "teak", "#8a5d3f")
    if led and not k.low:
        line(k, path(u0, u1, v, d, r, w * 0.5 + 0.012, 8), z + 1.004, 0.007, led)
        line(k, path(u0, u1, v, d, r, -0.02, 8), z + 0.094, 0.006, led)
    round_top(k, u0, u1, v, d, r, 0.15, z + 1.08 - thick, z + 1.08, *stone)
    if rail:
        foot_rail(k, u0 + r, u1 - r, v - d / 2 - 0.03, z, rail)


def c_mosaic(k, u0, u1, v, z, d, S, field="mosaic-tile", panel="mosaic", stone=("terrazzo", "#7fb4b0"), foot="#1f5f6b", trim=BRASS, r=0.24, tint=AS_IS):
    """broken tile and glass laid in pictures round a counter with round corners"""
    r = min(r, d * 0.48)
    P = path(u0, u1, v, d, r, 0.0, 3 if k.low else 7)
    skin(k, P, z, z + 1.02, wash("#8d8a80", 0.9, 0.0))
    skin(k, path(u0, u1, v, d, r, 0.012, 3 if k.low else 7), z, z + 0.12, wash(foot, 0.5, 0.1))
    skin_pic(k, path(u0, u1, v, d, r, 0.004, 3 if k.low else 7), z + 0.12, z + 1.0, field, tint, 0.6, 0.44)
    if panel and panel in PIC:
        a, b = u0 + r + 0.05, u1 - r - 0.05
        w = PIC[panel]["w"]
        n = max(1, int((b - a) / (w + 0.25)))
        for i in range(n):
            c = a + (b - a) * (i + 0.5) / n
            ww = min(w, (b - a) / n - 0.1)
            frame_pic(k, panel, (c, v - d / 2 - 0.012, z + 0.55), ww, ww * PIC[panel]["h"] / w, m=wash(foot, 0.4, 0.0), t=0.012, b=0.025)
    behind(k, u0, u1, v, z, d)
    if trim and not k.low:
        for zz in (0.125, 0.985):
            line(k, path(u0, u1, v, d, r, 0.008, 7), z + zz, 0.008, trim)
    round_top(k, u0, u1, v, d, r, 0.15, z + 1.0, z + 1.08, *stone, ch=0.018)


def c_cane(k, u0, u1, v, z, d, S, panel=("odds", 0), panel_tint=None, frame=("teak", "#6b4630", 1), tp=None, diamonds="#8a6a44", every=0.82, back="#3a2a1c", canes=True):
    """panels of woven cane in a joiner's frame, a lattice of split canes over them"""
    vf = v - d / 2
    under(k, u0, u1, v, z, d, wash(back, 0.8, 0.0), frame)
    lay, tint, pick = frame
    n = max(1, round((u1 - u0) / every))
    w = (u1 - u0) / n
    for i in range(n):
        a, b = u0 + w * i + 0.035, u0 + w * (i + 1) - 0.035
        k.sheet((a, vf - 0.006, z + 0.14), (b, vf - 0.006, z + 0.14), (b, vf - 0.006, z + 0.94), (a, vf - 0.006, z + 0.94), panel[0], panel[1], panel_tint)
        if canes and not k.low:
            c = (a + b) / 2
            for p, q in (((a, 0.14), (c, 0.94)), ((c, 0.94), (b, 0.14)), ((a, 0.94), (c, 0.14)), ((c, 0.14), (b, 0.94))):
                k.split((p[0], vf - 0.008, z + p[1]), (q[0], vf - 0.008, z + q[1]), (0, -1, 0), 0.022, tint=diamonds)
    def bar_(p, q, h, t):                                     # (a frame of canes, or a joiner's)
        if lay == "bamboo":
            k.split((p[0], p[1] + t * 0.5, p[2]), (q[0], q[1] + t * 0.5, q[2]), (0, -1, 0), h, tint=tint)
        else:
            k.board(p, q, (0, -1, 0), h, t, lay, tint, pick, 0.005)
    for zz, h in ((0.075, 0.13), (0.965, 0.075)):
        bar_((u0, vf - 0.032, z + zz), (u1, vf - 0.032, z + zz), h, 0.032)
    for i in range(n + 1):
        u = min(max(u0 + w * i, u0 + 0.035), u1 - 0.035)
        bar_((u, vf - 0.036, z + 0.14), (u, vf - 0.036, z + 0.93), 0.07, 0.036)
    for u, s in ((u0, -1), (u1, 1)):
        if lay == "bamboo":
            q = [(u + s * 0.004, vf, z + 0.01), (u + s * 0.004, v + d / 2, z + 0.01), (u + s * 0.004, v + d / 2, z + 0.99), (u + s * 0.004, vf, z + 0.99)]
            k.sheet(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), panel[0], panel[1], panel_tint)
        else:
            k.board((u + s * 0.004, vf, z + 0.5), (u + s * 0.004, v + d / 2, z + 0.5), (s, 0, 0), 0.98, 0.02, lay, tint, pick, 0.0)
    t = dict(kind="boards", lay=lay if lay != "bamboo" else "pale", tint=shade(tint, 1.25), pick=pick, w=0.24, t=0.05)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def can(k, c, prof, mat, m=2.2, seg=16, half=False, uoff=None):
    """a turned thing whose skin is one sheet: the texture once round it (half: only its front half, the wall behind)"""
    C = k.P(*c)
    U = k.D(1, 0); V = k.D(0, 1)
    n = seg if not half else seg // 2
    o = k.rnd.random() if uoff is None else uoff
    rm = max(r for r, _ in prof)
    rings, l = [], k.rnd.random() * 0.5
    for i, (r, h) in enumerate(prof):
        if i:
            l += math.dist(prof[i], prof[i - 1])
        rings.append((k.add([C + Vector((0, 0, h)) + U * (r * math.cos(math.pi + 2 * math.pi * j / seg)) + V * (r * math.sin(math.pi + 2 * math.pi * j / seg)) for j in range(n + 1)]), l))
    x = lambda j: o + 2 * math.pi * rm * j / seg / m
    for (ra, va), (rb, vb) in zip(rings, rings[1:]):
        for j in range(n):
            k.face([ra[j], ra[j + 1], rb[j + 1], rb[j]], [(x(j), va / m), (x(j + 1), va / m), (x(j + 1), vb / m), (x(j), vb / m)], mat, True)


DRUM = [(0.284, 0.0), (0.29, 0.012), (0.281, 0.03), (0.281, 0.272), (0.292, 0.287), (0.281, 0.302), (0.281, 0.572), (0.292, 0.587), (0.281, 0.602), (0.281, 0.845), (0.291, 0.865), (0.284, 0.88), (0.274, 0.864), (0.0, 0.862)]
DRUMS = {"red": "#b5271e", "gold": "#d79a1c", "green": "#1f7344", "blue": "#2369a0", "white": "#d9d4c6", "pink": "#d8568a", "teal": "#2f9a97", "orange": "#d9641f"}


def c_drums(k, u0, u1, v, z, d, S, colours=("red", "gold", "green"), tp=None, h=1.02):
    """oil drums in a row in their paint and rust, planks on their heads"""
    vf = v - d / 2
    n = max(2, int((u1 - u0) / 0.6))
    w = (u1 - u0) / n
    behind(k, u0, u1, v, z, d)
    wq(k, u0 + 0.2, u1 - 0.2, v + 0.1, z, z + 1.0, DARK)
    s = (h - 0.0) / 0.88
    for i in range(n):
        u, c = u0 + w * (i + 0.5), colours[i % len(colours)]
        if k.low:
            k.lathe((u, v, z), [(0.285, 0), (0.285, h)], look("rust", DRUMS[c]), 8)
        else:
            from beach import near
            near("drum_" + c, k.f, (u, v + 0.006, z), scale=(0.98, 0.98, s), turn=k.rnd.random() * 6.28)
    t = dict(kind="boards", lay="pale", tint="#c4a87e", w=0.2, t=0.055, over=0.08)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def c_spot(k, u0, u1, v, z, d, S, c="#e2b021", foot="#1f4f9a", art=("sign-coldbeer",), foot_h=0.3, line_c="#efe8d6", tp=None, rough=0.55, wave=True, art_h=0.5):
    """a drinking spot's: plastered blocks in a drink's two colours, a wave between them, its signs painted on"""
    vf = v - d / 2
    body, ft, ln = A.op("render", c, rough, 0.0, 0.14), A.op("render", foot, rough, 0.0, 0.2), A.op("render", line_c, rough, 0.0, 0.1)
    k.box(u0, u1, vf, v + d / 2, z, z + 1.02, body, "dt", 0.012)
    e = 0.0025
    if wave and not k.low:
        n = max(8, round((u1 - u0) / 0.14))
        zz = lambda i, o=0.0: z + foot_h + o + 0.05 * math.sin((u1 - u0) * i / n * 3.2)
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            Q(k, [(a, vf - e, z), (b, vf - e, z), (b, vf - e, zz(i + 1)), (a, vf - e, zz(i))], ft)
            Q(k, [(a, vf - e, zz(i)), (b, vf - e, zz(i + 1)), (b, vf - e, zz(i + 1, 0.035)), (a, vf - e, zz(i, 0.035))], ln)
    else:
        wq(k, u0, u1, vf - e, z, z + foot_h, ft)
        wq(k, u0, u1, vf - e, z + foot_h, z + foot_h + 0.035, ln)
    for u, s in ((u0 - e, -1), (u1 + e, 1)):
        Q(k, [(u, v + d / 2, z), (u, vf, z), (u, vf, z + foot_h), (u, v + d / 2, z + foot_h)][::-s], ft)
    behind(k, u0, u1, v, z, d)
    names = [a for a in art if a in PIC] or list(art)
    ws = [min(PIC[a]["w"] * art_h / PIC[a]["h"], u1 - u0 - 0.15) if a in PIC else 0.6 for a in names]
    out, i, tot = [], 0, 0.0
    while names and tot + ws[i % len(ws)] + 0.12 < u1 - u0 and i < 12:
        out.append(i % len(ws)); tot += ws[i % len(ws)] + 0.12; i += 1
    gap = (u1 - u0 - sum(ws[j] for j in out)) / (len(out) + 1) if out else 0
    at_ = u0 + gap
    for j in out:
        k.pic(names[j], (at_ + ws[j] / 2, vf - 0.005, z + 0.68), ws[j], None)
        at_ += ws[j] + gap
    # (its foot's colour, a little lighter; over a pale foot a little darker: a white one burnt out under the lamps)
    t = dict(kind="stone", stone="cement", tint=shade(foot, 1.25 if int(foot[3:5], 16) < 170 else 0.82), ch=0.016, cell=1.1, rough=0.3)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def wood_crate(k, u, v, z, w, h, d, tint="#c9ad82", lay="pale", band=None, slats=3, open_=False, pic=None):
    """a slatted box seen from its front: slats between two battens, dark between them"""
    if not open_:
        wq(k, u - w / 2 + 0.01, u + w / 2 - 0.01, v + 0.012, z + 0.005, z + h - 0.005, DARK)
        n = slats if not k.low else 1
        for i in range(n):
            zz = z + h * (i + 0.5) / n
            k.board((u - w / 2, v, zz), (u + w / 2, v, zz), (0, -1, 0), h / n - (0.018 if not k.low else 0), 0.014, lay, band if band and i == n // 2 else tint, None, 0.002, joint=False, ends=not k.low)
        for s in (-1, 1):
            if not k.low:
                k.board((u + s * (w / 2 - 0.026), v - 0.014, z), (u + s * (w / 2 - 0.026), v - 0.014, z + h), (0, -1, 0), 0.05, 0.014, lay, shade(tint, 0.9), None, 0.002)
        if pic:
            k.pic(pic, (u, v - 0.0165, z + h / 2), min(w - 0.12, 0.6), None)
    for s in (-1, 1):
        k.board((u + s * w / 2, v + d / 2, z), (u + s * w / 2, v + d / 2, z + h), (s, 0, 0), d, 0.012, lay, tint, None, 0.0, back=open_)


def c_crates(k, u0, u1, v, z, d, S, kind="wood", colours=("red", "blue", "gold", "green"), tint="#cdb084", bands=("#2f7fa8", "#b8402c", None, "#d8a92e", None), tp=None):
    """boxes stacked for a counter: bottle crates in their colours, or fish boxes with a painted slat"""
    vf = v - d / 2
    under(k, u0, u1, v, z, d)
    if kind == "wood":
        n = max(2, round((u1 - u0) / 0.6))
        w = (u1 - u0) / n
        for j in range(3):
            off = 0.5 if j == 1 else 0.0
            for i in range(n + (1 if off else 0)):
                a, b = max(u0, u0 + w * (i - off)), min(u1, u0 + w * (i + 1 - off))
                if b - a > 0.1:
                    wood_crate(k, (a + b) / 2, vf - 0.012 - 0.012 * k.rnd.random(), z + 0.338 * j, b - a - 0.01, 0.332, d, tint if k.rnd.random() < 0.7 else shade(tint, 0.85), band=k.rnd.choice(bands))
    else:
        from beach import near
        n = max(2, round((u1 - u0) / 0.408))
        w = (u1 - u0) / n
        for i in range(n):
            for j in range(4):
                c = colours[(i * 3 + j * 5 + (i * j) % 3) % len(colours)] if kind == "mixed" else colours[(i + j) % len(colours)]
                if k.low:
                    k.box(u0 + w * i, u0 + w * (i + 1), vf - 0.004, v, z + 0.255 * j, z + 0.255 * (j + 1), enamel(DRUMS[c], 0.45), "tdlrb")
                else:
                    near("crate_" + c, k.f, (u0 + w * (i + 0.5), vf + 0.145, z + 0.255 * j), scale=(w / 0.405, 1, 1), turn=k.rnd.uniform(-0.02, 0.02))
        ends(k, u0 - 0.004, u1 + 0.004, v, z, z + 1.0, d - 0.3, "pale", 0.2)
    t = dict(kind="boards", lay="pale", tint="#c4a87e", w=0.2, t=0.055, over=0.05)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def c_breeze(k, u0, u1, v, z, d, S, kind="ring", c="#e6e0d2", glow="#ffb765", tp=None, foot="#8d8a80", alt=None):
    """pierced blocks laid to a pattern, light behind them"""
    vf = v - d / 2
    s = 0.24
    n = max(2, round((u1 - u0) / s))
    w = (u1 - u0) / n
    g = vf + 0.115
    lit(k, [(u0 + 0.1, g, z), (u1 - 0.1, g, z), (u1 - 0.1, g, z + 1.02), (u0 + 0.1, g, z + 1.02)], glow, 0.55)
    lit(k, [(u0 + 0.1, v + d / 2, z), (u0 + 0.1, g, z), (u0 + 0.1, g, z + 1.02), (u0 + 0.1, v + d / 2, z + 1.02)], glow, 0.55)
    lit(k, [(u1 - 0.1, g, z), (u1 - 0.1, v + d / 2, z), (u1 - 0.1, v + d / 2, z + 1.02), (u1 - 0.1, g, z + 1.02)], glow, 0.55)
    k.box(u0 - 0.01, u1 + 0.01, vf - 0.01, v + d / 2, z, z + 0.045, wash(foot, 0.8, 0.1), "bd")
    behind(k, u0, u1, v, z, d)
    ns = max(1, round((d - 0.1) / s))
    if k.low:
        for i in range(n):
            wq(k, u0 + w * i + 0.04, u0 + w * (i + 1) - 0.04, vf, z + 0.045, z + 1.02, wash(c, 0.8, 0.05))
        for u, s_ in ((u0, -1), (u1, 1)):
            Q(k, [(u, v + d / 2, z), (u, vf, z), (u, vf, z + 1.02), (u, v + d / 2, z + 1.02)][::-s_], wash(c, 0.8, 0.05))
    else:
        from beach import near
        name = lambda i, j: "block_" + (kind if not alt or (i + j) % 2 == 0 else alt)
        for j in range(4):
            zz = z + 0.045 + 0.243 * j
            for i in range(n):
                near(name(i, j), k.f, (u0 + w * (i + 0.5), vf + 0.05, zz), scale=(w / s, 1, 1.0125))
            for u, t in ((u0 + 0.05, -math.pi / 2), (u1 - 0.05, math.pi / 2)):
                for i in range(ns):
                    near(name(i, j), k.f, (u, vf + 0.1 + (d - 0.1) * (i + 0.5) / ns, zz), scale=((d - 0.1) / ns / s, 1, 1.0125), turn=t)
    t = dict(kind="stone", stone="terrazzo", tint="#d8d2c4", ch=0.014)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def corrugated(k, a, b, up, depth, m, pitch=0.27, mpt=2.2, flat=0.4, both=False):
    """a container's side: from a to b (points of the frame) with `up` its height as a vector: folds standing out `depth`
    along their normal"""
    a, b, up = Vector(a), Vector(b), Vector(up)
    L = (b - a).length
    T = (b - a) / L
    N = T.cross(up).normalized()
    n = max(1, round(L / (pitch if not k.low else pitch * 3)))
    p = L / n
    H = up.length
    prof = [(0.0, 0), (flat * 0.5, 0), (0.5 - (0.5 - flat) * 0.5 - 0.0, 1), (0.5 + flat * 0.5 + (0.5 - flat) * 0.0, 1), (1.0 - 0.0 + 0.0 - (flat * 0.0) - 0.0, 0)]
    prof = [(0.0, 0), (0.26, 0), (0.40, 1), (0.72, 1), (0.86, 0), (1.0, 0)]
    for i in range(n):
        ou, ov = k.rnd.random(), k.rnd.random()
        s = 0.0
        for (x0, d0), (x1, d1) in zip(prof, prof[1:]):
            p0, p1 = a + T * (p * (i + x0)) + N * (depth * d0), a + T * (p * (i + x1)) + N * (depth * d1)
            w = (p1 - p0).length
            uv = [(ou + s / mpt, ov), (ou + (s + w) / mpt, ov), (ou + (s + w) / mpt, ov + H / mpt), (ou + s / mpt, ov + H / mpt)]
            pts = [k.P(*p0), k.P(*p1), k.P(*(p1 + up)), k.P(*(p0 + up))]
            k.quad(pts, uv, m)
            if both:
                k.quad(pts[::-1], uv[::-1], m)
            s += w


def c_container(k, u0, u1, v, z, d, S, c="#c9551f", stencil="CHALE 233-1", tp=None, ink="#e9e2d2"):
    """a shipping container's side for a counter: its folds, rails and corner castings, numbers stencilled on"""
    vf = v - d / 2
    m = look("rust", c)
    under(k, u0, u1, v, z, d, wash(shade(c, 0.4), 0.7, 0.0))
    corrugated(k, (u0 + 0.05, vf + 0.0, z + 0.1), (u1 - 0.05, vf + 0.0, z + 0.1), (0, 0, 0.86), 0.034, m)
    for s, u in ((-1, u0), (1, u1)):
        a, b = ((u, v + d / 2 - 0.02, z + 0.1), (u, vf + 0.05, z + 0.1)) if s < 0 else ((u, vf + 0.05, z + 0.1), (u, v + d / 2 - 0.02, z + 0.1))
        corrugated(k, a, b, (0, 0, 0.86), 0.02, m)
    for z0, z1, o in ((0.0, 0.11, 0.04), (0.95, 1.03, 0.045)):
        k.rail(u0 - 0.03, u1 + 0.03, vf - o, vf + 0.02, z + z0, z + z1, "rust", shade(c, 0.75), 0.6)
    for u in (u0 - 0.02, u1 - 0.07):
        k.rail(u, u + 0.09, vf - 0.044, vf + 0.05, z, z + 1.03, "rust", shade(c, 0.75), 0.6)
        for zz in (0.0, 0.93):                                # (corner castings, their eyes)
            k.box(u - 0.012, u + 0.102, vf - 0.058, vf + 0.05, z + zz, z + zz + 0.11, look("rust", shade(c, 0.6)), "b", 0.006)
            if not k.low:
                k.lathe((u + 0.045, vf - 0.0585, z + zz + 0.055), [(0.03, 0.0), (0.0, 0.0)], DARK, 10, axis=(0, -1, 0))
    if stencil and not k.low:
        stroke(k, stencil, (u1 - 0.75, vf - 0.0365, z + 0.78), 0.11, wash(ink, 0.8, 0.0), flat_=0.016)
    t = dict(kind="boards", lay="pale", tint="#bfa278", w=0.22, t=0.05)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def c_canoe(k, u0, u1, v, z, d, S, art=("canoe-1", "canoe-2", "canoe-3"), strakes=("#e3d9c2", "#b8402c", "#2f7fa8", "#d8a92e"), deck="#c4a87e", prow=1, keel="#5b3b28"):
    """a Ga canoe drawn up for a counter: its strakes swelling out, the painted band under the gunwale, the prow rising at an
    end, a deck of planks"""
    vf = v - d / 2
    L = u1 - u0
    n = max(6, round(L / (0.3 if not k.low else 1.0)))
    B0 = 0.95                                                 # (how much of an end the bow takes)
    bow = lambda u: max(max(0.0, 1 - (u - u0) / (B0 * (1.0 if prow <= 0 else 0.5))), max(0.0, 1 - (u1 - u) / (B0 * (1.0 if prow >= 0 else 0.5))))
    sec = [(0.05, 0.235), (0.2, 0.09), (0.36, -0.01), (0.52, -0.06), (0.68, -0.085), (0.99, -0.105)]

    def pt(i, j):
        u = u0 + L * i / n
        zz, o = sec[j]
        q = bow(u) ** 1.7
        top_end = (u > (u0 + u1) / 2) == (prow >= 0)
        lift = (0.3 if top_end else 0.1) * bow(u) ** 2
        return Vector(k.P(u + (0.16 if u > (u0 + u1) / 2 else -0.16) * bow(u) ** 2 * (zz / 1.0) ** 1.5, vf + o * (1 - q) + 0.235 * q, z + zz + lift * (zz / 0.99) ** 2))
    skin(k, path(u0 + 0.1, u1 - 0.1, v + 0.12, d - 0.26), z, z + 1.02, DARK)
    behind(k, u0, u1, v, z, d)
    q = LAY["peel"]
    band = [a for a in art if a in PIC]
    for j in range(len(sec) - 1):
        up_ = j == len(sec) - 2
        i = 0
        while i < n:                                          # (each strake in planks of a metre, their joints apart)
            step = max(1, min(n - i, round((0.9 + 0.2 * k.rnd.random()) * n / L) if i or j % 2 == 0 else round(0.55 * n / L)))
            if up_ and band:
                aw = PIC[band[0]]["w"]
                step = min(n - i, max(1, round(aw * n / L)))
                pc = PIC[band[(i // max(1, step)) % len(band)]]
                x0, t, x1, b = pc["r"]
                mat = A.op(TEX["layers"][pc["l"]]["name"], AS_IS, 0.5, None, None)
                U = lambda s: (x0 + (x1 - x0) * s / step)
                ya, yb = 1 - b, 1 - t
                for s in range(step):
                    k.quad([pt(i + s, j), pt(i + s + 1, j), pt(i + s + 1, j + 1), pt(i + s, j + 1)], [(U(s), ya), (U(s + 1), ya), (U(s + 1), yb), (U(s), yb)], mat, True)
            else:
                mat = look("peel", shade(strakes[(j + (0 if not up_ else 1)) % len(strakes)], k.rnd.uniform(0.92, 1.06)))
                a, b = k.strip("peel", 0.16)
                v0 = k.rnd.random()
                for s in range(step):
                    y0, y1 = v0 + s * L / n / q["m"][1], v0 + (s + 1) * L / n / q["m"][1]
                    k.quad([pt(i + s, j), pt(i + s + 1, j), pt(i + s + 1, j + 1), pt(i + s, j + 1)], [(a, y0), (a, y1), (b, y1), (b, y0)], mat, True)
            i += step
    if not k.low:                                             # gunwale, keel and the caulked lines between the strakes
        for j, r, m_ in ((len(sec) - 1, 0.026, look("teak", keel)), (0, 0.03, look("teak", keel))):
            k.tube([pt(i, j) + Vector((0, 0, 0.0)) for i in range(n + 1)], r, "teak", keel, 1, 6)
        for j in range(1, len(sec) - 1):
            k.tube([pt(i, j) for i in range(n + 1)], 0.0075, DARK, seg=4)
        for e, s in ((n if prow >= 0 else 0, 1 if prow >= 0 else -1),):      # the stem post, a flag's staff on it
            a, b = pt(e, 0), pt(e, len(sec) - 1)
            k.tube([a, (a + b) / 2, b, b + (b - a).normalized() * 0.16], 0.04, "teak", keel, 1, 6)
    for u in (u0 + 0.35, (u0 + u1) / 2, u1 - 0.35):           # chocks it stands on
        k.board((u, vf + 0.02, z + 0.06), (u, v + d / 2, z + 0.06), (0, 0, 1), 0.16, 0.06, "grey", "#a99a86", None, 0.004)
    top(k, u0 + 0.14, u1 - 0.14, v, z, d, "boards", lay="pale", tint=deck, w=0.19, t=0.05, out=0.1)


def c_pallet(k, u0, u1, v, z, d, S, tint="#cbb38c", paint=(None, "#e6dfcc", None, "#3f9aa0", None, "#d8693a"), tp=None, stencil=True, plants=False):
    """pallets stood on edge, boards apart, some of them painted, planks on top"""
    vf = v - d / 2
    under(k, u0, u1, v, z, d, DARK)
    n = max(1, round((u1 - u0) / 1.2))
    w = (u1 - u0) / n
    zz = [0.055, 0.215, 0.4, 0.585, 0.77, 0.94]
    for i in range(n):
        a, b = u0 + w * i + 0.004, u0 + w * (i + 1) - 0.004
        for u in (a + 0.05, (a + b) / 2, b - 0.05):           # its bearers
            k.board((u, vf - 0.004, z), (u, vf - 0.004, z + 1.0), (0, -1, 0), 0.1, 0.02, "grey", "#a8977c", None, 0.0, ends=False)
        for j, y in enumerate(zz):
            c = k.rnd.choice(paint)
            k.board((a + 0.003 * k.rnd.random(), vf - 0.026, z + y), (b - 0.003 * k.rnd.random(), vf - 0.026, z + y), (0, -1, 0), 0.135 if j % 2 else 0.1, 0.022, "peel" if c else "pale", c or shade(tint, k.rnd.uniform(0.85, 1.05)), None, 0.003, joint=False)
            if not k.low:
                for u in (a + 0.05, (a + b) / 2, b - 0.05):
                    for o in (-0.022, 0.022):
                        k.lathe((u + o, vf - 0.0265, z + y), [(0.0045, 0.0), (0.0, 0.0012)], RUSTY, 5, axis=(0, -1, 0))
    ends(k, u0 - 0.004, u1 + 0.004, v, z, z + 1.0, d, "pale", 0.13, tint)
    t = dict(kind="boards", lay="pale", tint="#c9ad82", w=0.23, t=0.06, over=0.05)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def cells(rnd, W, H, s, jit=0.42):
    """a wall W x H broken into cells about s across: polygons (Voronoi of a shaken grid, cut by half planes)"""
    nx, ny = max(1, round(W / s)), max(1, round(H / s))
    P = {}
    for i in range(-2, nx + 2):
        for j in range(-2, ny + 2):
            P[i, j] = ((i + 0.5 + (0.25 if j % 2 else -0.25) + jit * rnd.uniform(-1, 1)) * W / nx, (j + 0.5 + jit * rnd.uniform(-1, 1)) * H / ny)
    for (i, j), c in P.items():
        if not (-1 <= i <= nx and -1 <= j <= ny):
            continue
        poly = [(0, 0), (W, 0), (W, H), (0, H)]
        for di in range(-2, 3):
            for dj in range(-2, 3):
                o = P.get((i + di, j + dj))
                if (di or dj) and o:
                    nx_, ny_ = o[0] - c[0], o[1] - c[1]
                    k_ = (o[0] ** 2 + o[1] ** 2 - c[0] ** 2 - c[1] ** 2) / 2
                    out = []
                    for a, b in zip(poly, poly[1:] + poly[:1]):
                        fa, fb = a[0] * nx_ + a[1] * ny_ - k_, b[0] * nx_ + b[1] * ny_ - k_
                        if fa <= 0:
                            out.append(a)
                        if (fa < 0 < fb) or (fb < 0 < fa):
                            t = fa / (fa - fb)
                            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
                    poly = out
                    if len(poly) < 3:
                        break
            if len(poly) < 3:
                break
        if len(poly) >= 3:
            area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))) / 2
            if area > s * s * 0.06:
                yield poly


def crazy(k, a, b, z0, z1, v, s=0.25, tints=("#b58a5f", "#a3744d", "#8d7a66", "#c09a6d", "#7d6a58"), stone="cement", grout="#6f6a62", gap=0.012, relief=0.018, rough=0.7, n=(0, -1), u_axis=True):
    """stones or broken tiles fitted together over a wall's face at v (looking along -v; u_axis False: a side at u = v, a..b along v)"""
    P = (lambda x, y, o: (a + x, v - o, z0 + y)) if u_axis else (lambda x, y, o: (v + n[0] * o, (b - x) if n[0] < 0 else (a + x), z0 + y))
    W, H = b - a, z1 - z0
    Q(k, [P(0, 0, 0), P(W, 0, 0), P(W, H, 0), P(0, H, 0)], wash(grout, 0.95, 0.05))
    if k.low:
        s *= 2.6
    for poly in cells(k.rnd, W, H, s):
        cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        rad = max(math.dist(p, (cx, cy)) for p in poly)
        f = max(0.3, 1 - gap / rad)
        q = [(cx + (x - cx) * f, cy + (y - cy) * f) for x, y in poly]
        o = relief * k.rnd.uniform(0.6, 1.0)
        m = look("stone", shade(k.rnd.choice(tints), k.rnd.uniform(0.86, 1.12)), rough)
        uv = slab_uv(k, stone, q)
        k.quad([k.P(*P(x, y, o)) for x, y in q], uv, m)
        if relief > 0.006 and not k.low:
            for i in range(len(q)):
                j = (i + 1) % len(q)
                k.quad([k.P(*P(*q[i], 0)), k.P(*P(*q[j], 0)), k.P(*P(*q[j], o)), k.P(*P(*q[i], o))], [uv[i], uv[j], uv[j], uv[i]], m)


def c_stone(k, u0, u1, v, z, d, S, s=0.25, tints=("#b58a5f", "#a3744d", "#8d7a66", "#c09a6d", "#7d6a58"), relief=0.02, rough=0.7, grout="#6f6a62", gap=0.012, tp=None, foot=None):
    """stones of the hills fitted together, or broken tiles, under a thick top"""
    vf = v - d / 2
    k.box(u0, u1, vf, v + d / 2, z, z + 1.02, wash(grout, 0.95, 0.0), "dt")
    crazy(k, u0, u1, z, z + 1.02, vf - 0.001, s, tints, "cement", grout, gap, relief, rough)
    for u, sg in ((u0 - 0.001, -1), (u1 + 0.001, 1)):
        crazy(k, vf, v + d / 2, z, z + 1.02, u, s, tints, "cement", grout, gap, relief, rough, n=(sg, 0), u_axis=False)
    behind(k, u0, u1, v, z, d)
    t = dict(kind="boards", lay="teak", tint="#9a6a42", pick=1, w=0.3, t=0.075, over=0.06)
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def c_lattice(k, u0, u1, v, z, d, S, c="#17181a", glow="#ffb14a", lit_=0.5, tp=None, pitch=0.17, w=0.022, frame=None):
    """a lattice of flat steel over a lit back"""
    vf = v - d / 2
    m = metal(c, 0.45, 0.4) if not isinstance(c, Mat) else c
    g, a, b = vf + 0.05, u0 + 0.03, u1 - 0.03
    n = max(2, round((u1 - u0) / 1.1))
    for i in range(n):
        lit(k, [(a + (b - a) * i / n, g, z), (a + (b - a) * (i + 1) / n, g, z), (a + (b - a) * (i + 1) / n, g, z + 1.02), (a + (b - a) * i / n, g, z + 1.02)], glow, lit_)
    lit(k, [(a, v + d / 2, z), (a, g, z), (a, g, z + 1.02), (a, v + d / 2, z + 1.02)], glow, lit_)
    lit(k, [(b, g, z), (b, v + d / 2, z), (b, v + d / 2, z + 1.02), (b, g, z + 1.02)], glow, lit_)
    behind(k, u0, u1, v, z, d, "grey")
    for z0, z1 in ((0.0, 0.06), (0.96, 1.02)):
        k.box(u0, u1, vf - 0.012, vf + 0.03, z + z0, z + z1, m, "b")
        for a, b in ((u0, u0 + 0.03), (u1 - 0.03, u1)):
            k.box(a - 0.002, b + 0.002, vf + 0.03, v + d / 2, z + z0, z + z1, m, "fb")
    n = max(2, round((u1 - u0) / 1.1))
    for i in range(n + 1):
        u = min(max(u0 + (u1 - u0) * i / n, u0 + 0.02), u1 - 0.02)
        k.box(u - 0.02, u + 0.02, vf - 0.014, vf + 0.03, z, z + 1.02, m, "bdt")
    for u in (u0, u1):
        k.box(u - 0.002, u + 0.002, v + d / 2 - 0.04, v + d / 2, z, z + 1.02, m, "dt")
    H = 0.9
    p = pitch if not k.low else 0.5
    q = w if not k.low else 0.05
    N = math.ceil((u1 - u0 + H) / p)

    def bar(P0, P1, o, side=None):
        (x0, y0), (x1, y1) = P0, P1
        l = math.hypot(x1 - x0, y1 - y0)
        if l < 0.03:
            return
        nx, ny = -(y1 - y0) / l * q / 2, (x1 - x0) / l * q / 2
        pts = [(x0 - nx, y0 - ny), (x1 - nx, y1 - ny), (x1 + nx, y1 + ny), (x0 + nx, y0 + ny)]
        if side is None:
            Q(k, [(x, vf - o, z + 0.06 + y) for x, y in pts], m)
        else:
            u, s = side
            Q(k, [(u + s * o, x, z + 0.06 + y) for x, y in pts][::s], m)
    for (a, b, sd) in ((u0, u1, None), (vf + 0.02, v + d / 2, (u0, -1)), (vf + 0.02, v + d / 2, (u1, 1))):
        for i in range(math.ceil((b - a + H) / p)):
            x = a - H + p * (i + 0.5)
            for way in (0, 1):
                x0, x1 = max(a, x), min(b, x + H)
                if x1 - x0 > 0.02:
                    y0, y1 = x0 - x, x1 - x
                    P0, P1 = ((x0, y0), (x1, y1)) if way == 0 else ((x0, H - y0), (x1, H - y1))
                    bar(P0, P1, 0.004 + 0.005 * way, sd)
    t = dict(kind="steel", tint="#3a3c3e")
    t.update(tp or {})
    top(k, u0, u1, v, z, d, **t)


def arch_pts(a, b, zs, ry, seg):
    c, R = (a + b) / 2, (b - a) / 2
    return [(c - R * math.cos(math.pi * j / seg), zs + ry * math.sin(math.pi * j / seg)) for j in range(seg + 1)]


def c_arches(k, u0, u1, v, z, d, S, c="#d9668f", inside="#f0d9c8", foot="#8f2f55", tile="cement-1", glow="#ffc98a", stone=("terrazzo", "#e8d3cf"), n=None, trim="#f3e6da"):
    """an arcade in its front: niches with tiled backs and a light in each"""
    vf = v - d / 2
    m, ins = A.op("render", c, 0.75, 0.0, 0.12), A.op("render", inside, 0.75, 0.0, 0.05)
    k.box(u0, u1, vf, v + d / 2, z, z + 1.02, m, "dtf")
    behind(k, u0, u1, v, z, d)
    n = n or max(1, round((u1 - u0) / 0.72))
    w = (u1 - u0) / n
    seg = 4 if k.low else 12
    z0, zt, dp = z + 0.13, z + 1.02, 0.2
    wq(k, u0, u1, vf, z, z0, A.op("render", foot, 0.55, 0.0, 0.2))
    for i in range(n):
        a, b = u0 + w * i, u0 + w * (i + 1)
        p, q = a + 0.075, b - 0.075
        R = (q - p) / 2
        zs, ry = z + 0.94 - R, R
        arc = arch_pts(p, q, zs, ry, seg)
        wq(k, a, p, vf, z0, zs, m); wq(k, q, b, vf, z0, zs, m)
        for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
            X0, X1 = a if x0 == p else x0, b if abs(x1 - q) < 1e-9 else x1
            Q(k, [(x0, vf, y0), (x1, vf, y1), (X1, vf, zt), (X0, vf, zt)], m)
            Q(k, [(x1, vf, y1), (x0, vf, y0), (x0, vf + dp, y0), (x1, vf + dp, y1)], ins)
        Q(k, [(a, vf, zs), (p, vf, zs), (a, vf, zt)], m); Q(k, [(q, vf, zs), (b, vf, zs), (b, vf, zt)], m)
        Q(k, [(p, vf + dp, z0), (p, vf, z0), (p, vf, zs), (p, vf + dp, zs)][::-1], ins)
        Q(k, [(q, vf, z0), (q, vf + dp, z0), (q, vf + dp, zs), (q, vf, zs)][::-1], ins)
        Q(k, [(p, vf, z0), (q, vf, z0), (q, vf + dp, z0), (p, vf + dp, z0)], ins)
        k.quad([k.P(x, vf + dp, y) for x, y in [(p, z0), (q, z0), *arc[::-1]]], [(0, 0)] * (seg + 3), A.op("slab", glow, 0.6, None, 0.35))
        if tile in PIC and not k.low:
            k.tiles(p, q, z0, z0 + 0.4, vf + dp - 0.003, tile, 0.2)
        if not k.low:
            k.tube([k.P(x, vf - 0.003, y) for x, y in [(p, z0)] + arc + [(q, z0)]], 0.013, wash(trim, 0.6, 0.0), seg=5)
    k.top_is = stone[1]
    k.slab_box(u0 - 0.09, u1 + 0.09, vf - 0.17, v + d / 2 + 0.03, z + 1.02, z + 1.08, *stone, ch=0.016, cell=0.8, rough=0.2)


# ---------------------------------------------------------------------------------------------------- strokes: neon and stencils
FONT = {
    "A": [[(0, 0), (0, 4), (1.2, 6), (2.8, 6), (4, 4), (4, 0)], [(0, 2.4), (4, 2.4)]], "B": [[(0, 0), (0, 6), (3, 6), (4, 5), (4, 4), (3, 3.1), (0, 3.1)], [(3, 3.1), (4, 2.2), (4, 1), (3, 0), (0, 0)]],
    "C": [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 1), (1, 0), (3, 0), (4, 1)]], "D": [[(0, 0), (0, 6), (2.6, 6), (4, 4.6), (4, 1.4), (2.6, 0), (0, 0)]],
    "E": [[(4, 6), (0, 6), (0, 0), (4, 0)], [(0, 3.1), (3.2, 3.1)]], "F": [[(4, 6), (0, 6), (0, 0)], [(0, 3.1), (3.2, 3.1)]],
    "G": [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.8), (2.4, 2.8)]], "H": [[(0, 0), (0, 6)], [(4, 0), (4, 6)], [(0, 3.1), (4, 3.1)]],
    "I": [[(0, 0), (0, 6)]], "J": [[(3.4, 6), (3.4, 1), (2.4, 0), (1, 0), (0, 1)]], "K": [[(0, 0), (0, 6)], [(4, 6), (0, 2.5)], [(1.3, 3.6), (4, 0)]], "L": [[(0, 6), (0, 0), (3.6, 0)]],
    "M": [[(0, 0), (0, 6), (2.4, 2.8), (4.8, 6), (4.8, 0)]], "N": [[(0, 0), (0, 6), (4, 0), (4, 6)]], "O": [[(1, 0), (0, 1), (0, 5), (1, 6), (3, 6), (4, 5), (4, 1), (3, 0), (1, 0)]],
    "P": [[(0, 0), (0, 6), (3, 6), (4, 5), (4, 3.9), (3, 2.9), (0, 2.9)]], "R": [[(0, 0), (0, 6), (3, 6), (4, 5), (4, 3.9), (3, 2.9), (0, 2.9)], [(2, 2.9), (4, 0)]],
    "S": [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 4), (1, 3.1), (3, 3.1), (4, 2.2), (4, 1), (3, 0), (1, 0), (0, 1)]], "T": [[(0, 6), (4, 6)], [(2, 6), (2, 0)]],
    "U": [[(0, 6), (0, 1), (1, 0), (3, 0), (4, 1), (4, 6)]], "V": [[(0, 6), (2, 0), (4, 6)]], "W": [[(0, 6), (1.2, 0), (2.4, 4), (3.6, 0), (4.8, 6)]], "Y": [[(0, 6), (2, 3), (4, 6)], [(2, 3), (2, 0)]],
    "X": [[(0, 0), (4, 6)], [(0, 6), (4, 0)]], "Z": [[(0, 6), (4, 6), (0, 0), (4, 0)]], "-": [[(0.6, 3), (3.4, 3)]], "1": [[(0, 4.8), (1.4, 6), (1.4, 0)]], "2": [[(0, 5), (1, 6), (3, 6), (4, 5), (4, 4), (0, 0), (4, 0)]],
    "3": [[(0, 5), (1, 6), (3, 6), (4, 5), (4, 4), (3, 3.1), (1.6, 3.1)], [(3, 3.1), (4, 2.2), (4, 1), (3, 0), (1, 0), (0, 1)]], "0": [[(1, 0), (0, 1), (0, 5), (1, 6), (3, 6), (4, 5), (4, 1), (3, 0), (1, 0)]], "4": [[(3, 0), (3, 6), (0, 1.8), (4, 1.8)]],
    "5": [[(3.8, 6), (0.3, 6), (0.1, 3.3), (3, 3.6), (4, 2.6), (4, 1), (3, 0), (1, 0), (0, 0.8)]], "6": [[(3.6, 6), (1.4, 5), (0, 2.8), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.3), (3, 3.2), (1, 3.2), (0, 2.2)]],
    "7": [[(0, 6), (4, 6), (1.4, 0)]], "8": [[(1, 3.1), (0, 4), (0, 5), (1, 6), (3, 6), (4, 5), (4, 4), (3, 3.1), (1, 3.1), (0, 2.2), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.2), (3, 3.1)]], "'": [[(0, 6), (0, 4.8)]], "&": [[(4, 0), (1, 4.4), (1, 5.4), (1.7, 6), (2.5, 5.4), (2.5, 4.6), (0.3, 2), (0.3, 0.9), (1.2, 0), (2.4, 0), (4, 2)]]}


def stroke(k, text, c, h, m, r=None, flat_=None, slant=0.0):
    """letters of one line each: tubes of radius r (neon), or a flat brush's width (a stencil), middle at c, seen from -v"""
    s = h / 6
    wd = lambda ch: 2.4 if ch == " " else max(x for l in FONT[ch] for x, _ in l)
    W = sum(wd(ch) + 1.5 for ch in text) - 1.5
    x = -W / 2
    for ch in text:
        for l in FONT.get(ch, []):
            pts = [(c[0] + (x + px + slant * py) * s, c[1], c[2] + (py - 3) * s) for px, py in l]
            if flat_:
                for p, q in zip(pts, pts[1:]):
                    L = math.hypot(q[0] - p[0], q[2] - p[2])
                    nx, nz = -(q[2] - p[2]) / L * flat_ / 2, (q[0] - p[0]) / L * flat_ / 2
                    Q(k, [(p[0] - nx, p[1], p[2] - nz), (q[0] - nx, q[1], q[2] - nz), (q[0] + nx, q[1], q[2] + nz), (p[0] + nx, p[1], p[2] + nz)], m)
            else:
                k.tube([k.P(*p) for p in pts], r or h * 0.045, m, seg=4)
        x += wd(ch) + 1.5
    return W * s


def neon(k, text, c, h=0.22, colour="#ff5fa8", back="#17171a", ring=None):
    """a neon sign on its board"""
    if k.low:
        return
    s = h / 6
    W = (sum((2.4 if ch == " " else max(x for l in FONT[ch] for x, _ in l)) + 1.5 for ch in text) - 1.5) * s
    if back:
        k.box(c[0] - W / 2 - h * 0.45, c[0] + W / 2 + h * 0.45, c[1] - 0.004, c[1] + 0.012, c[2] - h * 0.85, c[2] + h * 0.85, wash(back, 0.4, 0.0), "b", 0.004)
    stroke(k, text, (c[0], c[1] - 0.022, c[2]), h, Mat("lamp", colour), slant=0.12)
    if ring:
        a, b, z0, z1 = c[0] - W / 2 - h * 0.28, c[0] + W / 2 + h * 0.28, c[2] - h * 0.72, c[2] + h * 0.72
        k.tube([k.P(x, c[1] - 0.02, y) for x, y in ((a, z0), (b, z0), (b, z1), (a, z1), (a, z0))], h * 0.035, Mat("lamp", ring), seg=4)


# ---------------------------------------------------------------------------------------------------- back bars in parts
c_drums.hollow = c_breeze.hollow = c_lattice.hollow = True         # (beach.py counter(): no dark mass inside)


LOW_BOARDS = (0.16, 0.55)                                    # (a low chiller's: pipeline/accra_pipeline/beach.py LOW)


def base(k, kind, u0, u1, v, z, S, **q):
    """what stands under the lowest shelf (0.98)"""
    U = units(u0, u1)
    if kind == "doors":                                       # cupboards
        lay, tint, pick = q.get("wood", ("teak", "#8a5d3f", 1))
        door, m = q.get("door", shade(tint, 1.25)), q.get("m", BRASS)
        k.box(u0, u1, v - 0.30, v, z, z + 0.08, IRON, "bdt")
        k.box(u0, u1, v - 0.288, v, z + 0.08, z + 0.945, DARK, "btd")
        for a, b in zip(U, U[1:]):
            for i in range(2):
                p, r = a + (b - a) * i / 2 + 0.006, a + (b - a) * (i + 1) / 2 - 0.006
                k.board(((p + r) / 2, v - 0.296, z + 0.1), ((p + r) / 2, v - 0.296, z + 0.93), (0, -1, 0), r - p - 0.12, 0.01, lay, door, pick, ends=False)
                for c in (p + 0.035, r - 0.035):
                    k.board((c, v - 0.31, z + 0.09), (c, v - 0.31, z + 0.935), (0, -1, 0), 0.07, 0.022, lay, tint, pick, 0.004)
                for zz in (0.125, 0.9):
                    k.board((p + 0.07, v - 0.31, z + zz), (r - 0.07, v - 0.31, z + zz), (0, -1, 0), 0.07, 0.022, lay, tint, pick, 0.004)
                if not k.low:
                    k.lathe((r - 0.035 if i == 0 else p + 0.035, v - 0.31, z + 0.56), [(0.006, 0.0), (0.006, 0.014), (0.015, 0.02), (0.014, 0.03), (0.0, 0.034)], m, 8, axis=(0, -1, 0))
    elif kind == "flutes":
        m = wash(q.get("c", "#e9e4d9"), 0.62, 0.05)
        k.box(u0, u1, v - 0.27, v, z, z + 0.945, wash(shade(q.get("c", "#e9e4d9"), 0.55), 0.8, 0.0), "btd")
        flutes(k, [(u0, v - 0.27), (u1, v - 0.27)], z + 0.06, z + 0.945, m, q.get("w", 0.055))
    elif kind == "crates":
        if k.low:
            crates(k, u0 + 0.02, u1 - 0.02, v - 0.17, z, 3, ["#a3231d", "#1f5fa8", "#d9a11f"])
        else:
            from beach import near
            n = max(1, int((u1 - u0) / 0.42))
            cs = q.get("colours", ("red", "blue", "gold"))
            for i in range(n):
                for j in range(3):
                    near("crate_" + cs[(i * 2 + j * j) % len(cs)], k.f, (u0 + (u1 - u0) * (i + 0.5) / n, v - 0.165 + 0.008 * k.rnd.uniform(-1, 1), z + 0.256 * j), turn=k.rnd.uniform(-0.03, 0.03))
            wq(k, u0, u1, v - 0.012, z, z + 0.93, DARK)
    elif kind == "boxes":
        n = max(1, round((u1 - u0) / 0.56))
        w = (u1 - u0) / n
        for i in range(n):
            for j in range(2):
                wood_crate(k, u0 + w * (i + 0.5), v - 0.29, z + 0.47 * j, w - 0.012, 0.462, 0.28, q.get("tint", "#cdb084"), band=k.rnd.choice(q.get("bands", (None, "#2f7fa8", None, "#b8402c", "#d8a92e"))), slats=4)
    elif kind == "kegs":
        wq(k, u0, u1, v - 0.012, z, z + 0.93, DARK)
        n = max(1, round((u1 - u0) / 0.46))
        for i in range(n):
            u = u0 + (u1 - u0) * (i + 0.5) / n
            if k.low:
                k.lathe((u, v - 0.2, z), [(0.19, 0.0), (0.19, 0.6)], STEEL, 8)
            else:
                from beach import near
                near("keg", k.f, (u, v - 0.2, z), turn=k.rnd.random() * 6)
    elif kind == "cloth":                                     # a cloth in folds on a wire
        names = q.get("names", ("wax-1", "wax-2"))
        for i, (a, b) in enumerate(zip(U, U[1:])):
            nm = names[i % len(names)]
            for r in range(2):
                for s in range(2):
                    p, r_ = a + (b - a) * s / 2, a + (b - a) * (s + 1) / 2
                    k.pic(nm, ((p + r_) / 2, v - 0.262, z + 0.07 + 0.43 * (r + 0.5)), r_ - p, 0.43, bow=lambda s_, t, n, i=i: n * (0.02 * math.sin((s_ + i) * math.pi * 6) * (1.15 - (r + t) * 0.35)), div=9)
        k.pole((u0, v - 0.262, z + 0.935), (u1, v - 0.262, z + 0.935), 0.008)
    elif kind == "sheet":                                     # a mat or weave between posts
        for a, b in zip(U, U[1:]):
            k.sheet((a + 0.02, v - 0.262, z + 0.05), (b - 0.02, v - 0.262, z + 0.05), (b - 0.02, v - 0.262, z + 0.93), (a + 0.02, v - 0.262, z + 0.93), q.get("lay", "mat"), q.get("pick"), q.get("tint"))
    elif kind == "boards":
        k.wall_boards(u0, u1, v - 0.28, z, z + 0.94, q.get("lay", "pale"), q.get("w", 0.13) if not k.low else 0.4, 0.02, q.get("tint"), q.get("pick"), upright=q.get("upright", False), tints=q.get("tints"))
    elif kind == "paint":
        c = q.get("c", "#e0ad2e")
        k.box(u0, u1, v - 0.27, v, z, z + 0.945, A.op("render", c, 0.75, 0.0, 0.12), "bdt", 0.008)
        if q.get("tile") and not k.low:
            k.tiles(u0, u1, z + 0.5, z + 0.9, v - 0.275, q["tile"], 0.2)
        if q.get("foot"):
            k.box(u0 - 0.008, u1 + 0.008, v - 0.278, v, z, z + 0.14, A.op("render", q["foot"], 0.6, 0.0, 0.2), "bd")
    elif kind == "drums":
        cs = q.get("colours", ("red", "gold", "green"))
        n = max(1, round((u1 - u0) / 0.6))
        wq(k, u0, u1, v - 0.01, z, z + 0.94, DARK)
        for i in range(n):
            u = u0 + (u1 - u0) * (i + 0.5) / n
            can(k, (u, v - 0.0, z), DRUM[:-2] if not k.low else [(0.285, 0), (0.285, 0.88)], look("rust", DRUMS[cs[i % len(cs)]]), 2.2, 16 if not k.low else 8, half=True)
            k.box(u - 0.27, u + 0.27, v - 0.24, v, z + 0.88, z + 0.945, look("teak", "#7a5638"), "db")
    elif kind == "fridges":                                   # low chillers with glass doors, what is in them the game's own rows
        m, f = wash(q.get("c", "#1d1f21"), 0.4, 0.0), v - 0.292
        k.box(u0, u1, f, v, z, z + 0.115, m, "bdt")
        k.box(u0, u1, f, v, z + 0.905, z + 0.945, m, "bdt")
        for i, u in enumerate(U):                             # (its ends, and a wall between one and the next)
            e = (u, u + 0.016) if i == 0 else (u - 0.016, u) if i == len(U) - 1 else (u - 0.016, u + 0.016)
            k.box(*e, f, v, z + 0.115, z + 0.905, m, "bdt" + ("r" if i < len(U) - 1 else "") + ("l" if i else ""))
        for a, b in zip(U, U[1:]):
            cold_box(k, a, b, f, v, z, 0.115, 0.905, LOW_BOARDS, S, t=0.016, glow=q.get("glow", "#eaf1f2"), door=0.008, grip=(0.4, 0.7))
            for _ in range(3):                                # (the numbers a second door's sheet took: the rest of the bar stands as it did)
                k.rnd.random() if _ < 2 else k.rnd.randrange(8)


def back(k, kind, u0, u1, v, z, zt, **q):
    """what is behind the shelves, 0.95 to zt"""
    z0 = z + 0.95
    if kind == "glow":
        k.slab_box(u0, u1, v - 0.012, v - 0.002, z0, z + zt, q.get("stone", "white"), q.get("c", "#ffb347"), ch=0.0, cell=0.66, rough=0.3, glow=q.get("lit", 0.5))
    elif kind == "mirror":
        Q(k, [(u0, v - 0.008, z0), (u1, v - 0.008, z0), (u1, v - 0.008, z + zt), (u0, v - 0.008, z + zt)], MIRROR, [(0, z0 - z), (u1 - u0, z0 - z), (u1 - u0, zt), (0, zt)])
        if not k.low:
            U = units(u0, u1)
            for u in U[1:-1]:
                k.box(u - 0.004, u + 0.004, v - 0.011, v - 0.008, z0, z + zt, q.get("m", BRASS), "bdt")
    elif kind == "pic":
        names = q["names"]
        n = max(1, round((u1 - u0) / 3.2))
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            k.pic(names[i % len(names)], ((a + b) / 2, v - 0.012, (z0 + z + zt) / 2), b - a, z + zt - z0)
    elif kind == "tiles":
        wq(k, u0, u1, v - 0.006, z0, z + zt, wash("#b9b4a8", 0.9, 0.0))
        k.tiles(u0, u1, z0, z + zt, v - 0.01, q["name"], q.get("size", 0.2) if not k.low else 0.4)
    elif kind == "boards":
        k.wall_boards(u0, u1, v - 0.02, z0, z + zt, q.get("lay", "grey"), q.get("w", 0.15) if not k.low else 0.4, 0.016, q.get("tint"), q.get("pick"), upright=q.get("upright", True), tints=q.get("tints"), ch=0.003)
    elif kind == "sheet":
        k.sheet((u0, v - 0.012, z0), (u1, v - 0.012, z0), (u1, v - 0.012, z + zt), (u0, v - 0.012, z + zt), q.get("lay", "weave"), q.get("pick"), q.get("tint"))
    elif kind == "stripes":
        cs, w = q["cs"], q.get("w", 0.22)
        n = max(len(cs), round((u1 - u0) / w))
        for i in range(n):
            wq(k, u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n, v - 0.006, z0, z + zt, A.op("render", cs[i % len(cs)], 0.8, 0.0, 0.1))
    elif kind == "zinc":
        corrugated(k, (u0, v - 0.004, z0), (u1, v - 0.004, z0), (0, 0, z + zt - z0), 0.018, look("rust", q.get("c", "#9fb0b4")), 0.09)
    elif kind == "crazy":
        crazy(k, u0, u1, z0, z + zt, v - 0.004, **{kk: x for kk, x in q.items()})
    else:
        wq(k, u0, u1, v - 0.006, z0, z + zt, A.op("render", q.get("c", "#efe6d2"), 0.8, 0.0, 0.08))


def b_std(k, u0, u1, v, z, h, S, base_=("doors", {}), back_=("paint", {}), wood=("teak", "#8a5d3f", 1), t=0.03, posts="wood", post_m=None, head=None, head_q=None, lit=True, edge=None, ledge=None, room_h=2.7, scallop=None):
    """a back bar put together: base, back, shelves of `wood` on posts of one kind, a head"""
    U = units(u0, u1)
    d = 0.27
    lay, tint, pick = wood
    zt = 2.04
    base(k, base_[0], u0, u1, v, z, S, **base_[1])
    back(k, back_[0], u0, u1, v, z, zt, **back_[1])
    if ledge:
        k.slab_box(u0 - 0.025, u1 + 0.025, v - 0.32, v, z + 0.945, z + 0.98, *ledge, ch=0.005, joint=None, rough=0.15)
    for zz in BOARDS[1 if ledge else 0:]:
        for a, b in zip(U, U[1:]):
            g = 0.004 if posts not in ("wood", "block") else 0.0
            k.board((a + g, v - d / 2 - 0.002, z + zz), (b - g, v - d / 2 - 0.002, z + zz), (0, 0, 1), d, t, lay, tint, pick, min(0.006, t * 0.2), back=True)
            if edge and not k.low:
                k.box(a + g, b - g, v - d - 0.006, v - d - 0.002, z + zz - t, z + zz - 0.002, edge, "b")
        if lit and zz > 1 and not k.low:
            for a, b in zip(U, U[1:]):
                k.box(a + 0.05, b - 0.05, v - 0.05, v - 0.036, z + zz - t - 0.01, z + zz - t - 0.001, LIT if lit is True else lit, "tb")
    pm = post_m
    for i, u in enumerate(U):
        u = min(max(u, u0 + 0.025), u1 - 0.025)
        if posts == "wood":
            k.board((u, v - d - 0.01, z + 0.96), (u, v - d - 0.01, z + zt), (0, -1, 0), 0.045, d, lay, shade(tint, 0.9), pick, 0.004)
        elif posts == "pipe":
            pm = post_m or IRON
            for w in (v - d + 0.02, v - 0.035):
                k.tube([k.P(u, w, z + (0.0 if base_[0] in ("kegs", "crates") else 0.95)), k.P(u, w, z + zt + 0.08)], 0.0135, pm, seg=6)
                if not k.low:
                    for zz in BOARDS:
                        k.lathe((u, w, z + zz - t - 0.022), [(0.0135, 0.0), (0.024, 0.004), (0.024, 0.02), (0.0135, 0.024)], pm, 8)
            for zz in BOARDS:
                k.tube([k.P(u, v - d + 0.0, z + zz - t - 0.012), k.P(u, v - 0.01, z + zz - t - 0.012)], 0.0135, pm, seg=6)
            if not k.low:
                k.lathe((u, v - d + 0.02, z + zt + 0.08), [(0.022, -0.015), (0.022, 0.012), (0.0, 0.014)], pm, 8)
        elif posts == "iron":                                 # flat brackets on the wall
            for zz in BOARDS[1 if ledge else 0:]:
                pm = post_m or IRON
                Q(k, [(u - 0.014, v - d, z + zz - t), (u + 0.014, v - d, z + zz - t), (u + 0.014, v - 0.01, z + zz - t - 0.17), (u - 0.014, v - 0.01, z + zz - t - 0.17)][::-1], pm)
                Q(k, [(u - 0.014, v - d, z + zz - t), (u + 0.014, v - d, z + zz - t), (u + 0.014, v - 0.01, z + zz - t - 0.17), (u - 0.014, v - 0.01, z + zz - t - 0.17)], pm)
        elif posts == "ladder":
            pt, pk = post_m or ("pale", "#bfa27a"), None
            for w in (v - d - 0.012, v - 0.03):
                k.board((u, w, z), (u, w, z + 2.3), (0, -1, 0), 0.05, 0.026, pt[0], pt[1], pk, 0.004, back=False)
            for zz in (0.35, 0.68, *[q_ - t - 0.02 for q_ in BOARDS], 2.12):
                k.pole((u, v - d + 0.012, z + zz), (u, v - 0.03, z + zz), 0.015, None, pt[0], pt[1], None, 5, caps=False)
        elif posts == "rope":
            for w in (v - d + 0.014, v - 0.04):
                k.rope((u, w, z + 0.93), (u, w, z + min(room_h - 0.1, 2.5)), 0.012, 0.0)
        elif posts == "block" and not k.low:
            from beach import near
            for z0, zz in zip((0.98, 1.38), (1.38 - t, 1.75 - t)):
                near("block_solid", k.f, (u, v - d / 2, z + z0), scale=(0.42, 2.45, (zz - z0) / 0.24))
        elif posts == "steel":
            k.box(u - 0.013, u + 0.013, v - d - 0.004, v - d + 0.022, z, z + zt + 0.04, post_m or IRON, "d")
            k.box(u - 0.013, u + 0.013, v - 0.03, v - 0.004, z, z + zt + 0.04, post_m or IRON, "d")
    hq = head_q or {}
    c = (u0 + u1) / 2
    room = room_h - zt - 0.05
    if head == "board" and room > 0.35:
        k.board((u0 - 0.03, v - 0.3, z + zt + 0.03), (u1 + 0.03, v - 0.3, z + zt + 0.03), (0, -1, 0), 0.07, 0.3, lay, tint, pick, 0.005, back=False)
        nm = hq.get("name", "board-happybrother")
        if nm in PIC:
            w = min(PIC[nm]["w"], (u1 - u0) * 0.8, (room - 0.12) * PIC[nm]["w"] / PIC[nm]["h"])
            hh = w * PIC[nm]["h"] / PIC[nm]["w"]
            zc = z + zt + 0.1 + hh / 2
            frame_pic(k, nm, (c, v - 0.09, zc), w, m=hq.get("m", BRASS), t=0.03, b=0.025)
            if room > 0.62:
                for q in (-0.33, 0.33):
                    gooseneck(k, c + w * q, v - 0.09, zc + hh / 2 + 0.03, hq.get("m", BRASS))
    elif head == "neon" and room > 0.25:
        hh = min(hq.get("h", 0.24), room * 0.55)
        neon(k, hq["text"], (c, v - 0.05, z + zt + 0.05 + room * 0.45), hh, hq.get("c", "#ff5fa8"), hq.get("back", "#17171a"), hq.get("ring"))
    elif head == "straw":
        skirt(S, k.f, u0 - 0.1, u1 + 0.1, v - d - 0.08, z + 2.32, 0.25, 2)
        k.pole((u0 - 0.12, v - d - 0.05, z + 2.3), (u1 + 0.12, v - d - 0.05, z + 2.3), 0.03, None, tint=hq.get("cane", "#bfa676"))
        for u in (u0 + 0.03, u1 - 0.03):
            k.pole((u, v - d, z + 2.0), (u, v - d, z + 2.34), 0.028, None, tint=hq.get("cane", "#bfa676"))
    elif head == "sun":                                       # canes spread like a sun over it
        n = 9 if k.low else hq.get("n", 23)
        R = min(room - 0.05, hq.get("r", 0.8))
        for i in range(n):
            a = math.pi * (i + 0.5) / n
            r = R * (1.0 if i % 2 else 0.78)
            X = (u1 - u0) / 2 * 0.98
            k.split((c + 0.12 * math.cos(a), v - 0.05, z + zt + 0.02 + 0.1 * math.sin(a)), (c + X * math.cos(a) * (0.6 + 0.4 * r / R), v - 0.05, z + zt + 0.02 + r * math.sin(a)), (0, -1, 0), 0.04, tint=hq.get("cane", "#bfa676"))
        k.lathe((c, v - 0.06, z + zt + 0.03), [(0.17, 0.0), (0.15, 0.03), (0.0, 0.045)], look("odds", None), 16, "odds", axis=(0, -1, 0), pick=0)
    elif head == "lids" and room > 0.3:                       # drums' heads on the wall
        n = max(2, int((u1 - u0) / 0.66))
        cs = hq.get("colours", ("red", "gold", "green"))
        r = min(0.27, room * 0.46)
        for i in range(n):
            u = u0 + (u1 - u0) * (i + 0.5) / n
            k.lathe((u, v - 0.004, z + zt + 0.03 + r), [(r, 0.0), (r * 1.01, 0.022), (r * 0.95, 0.03), (r * 0.93, 0.012), (0.0, 0.012)], enamel(DRUMS[cs[i % len(cs)]], 0.45), 18, axis=(0, -1, 0))
            if not k.low:                                     # (a star on each)
                S5 = [(u + r * (0.62 if j % 2 == 0 else 0.25) * math.sin(math.pi * j / 5), v - 0.0175, z + zt + 0.03 + r + r * (0.62 if j % 2 == 0 else 0.25) * math.cos(math.pi * j / 5)) for j in range(10)]
                for j in range(5):
                    a_, b_, c_ = S5[(2 * j - 1) % 10], S5[2 * j], S5[(2 * j + 1) % 10]
                    Q(k, [c_, b_, a_][::-1][::-1], wash("#16130f", 0.6, 0.0))
                k.quad([k.P(*S5[2 * j + 1]) for j in range(5)][::-1], [(0, 0)] * 5, wash("#16130f", 0.6, 0.0))
    elif head == "cornice":
        k.board((u0 - 0.05, v - 0.33, z + zt + 0.055), (u1 + 0.05, v - 0.33, z + zt + 0.055), (0, -1, 0), 0.11, 0.33, lay, tint, pick, 0.006, back=False)
        if edge and not k.low:
            k.box(u0 - 0.05, u1 + 0.05, v - 0.3335, v - 0.33, z + zt + 0.015, z + zt + 0.024, edge, "bd")
    elif head == "surf" and room > 0.45:
        surfboard(k, (c, v - 0.06, z + zt + 0.05 + 0.25), (1, 0, 0), (0, 0, 1), 1.95, hq.get("name", "surf-1"))
    elif head == "bulbs":                                     # a painted board with bulbs all round, a fair's
        nm = hq.get("name", "sign-coldbeer")
        w, hh = min(hq.get("w", 1.8), (u1 - u0) * 0.8), min(0.46, room - 0.08)
        zc = z + zt + 0.05 + hh / 2
        k.box(c - w / 2, c + w / 2, v - 0.1, v - 0.02, zc - hh / 2, zc + hh / 2, enamel(hq.get("c", "#a8281e"), 0.4), "b", 0.008)
        if nm in PIC:
            q_ = PIC[nm]
            ww = min(w - 0.14, (hh - 0.12) * q_["w"] / q_["h"])
            k.pic(nm, (c, v - 0.103, zc), ww)
        if not k.low:
            nx, nz = max(2, round(w / 0.13)), max(1, round(hh / 0.13))
            for x, y in [(i / nx, 0.0) for i in range(nx + 1)] + [(i / nx, 1.0) for i in range(nx + 1)] + [(0.0, j / nz) for j in range(1, nz)] + [(1.0, j / nz) for j in range(1, nz)]:
                k.lathe((c + (x - 0.5) * (w - 0.05), v - 0.1, zc + (y - 0.5) * (hh - 0.05)), [(0.011, 0.0), (0.017, 0.012), (0.012, 0.026), (0.0, 0.031)], LIT, 6, axis=(0, -1, 0))


def b_fridge(k, u0, u1, v, z, h, S, heads=("head-chale", "head-kola", "head-belvik"), bodies=("#b3261d", "#1f1f22", "#1f6fb0"), room_h=2.7, low=None):
    """tall glass-door chillers side by side, their drink's name lit above, louvres below"""
    U = units(u0, u1)
    zt = min(room_h - 0.08, 2.4)
    for i, (a, b) in enumerate(zip(U, U[1:])):
        c = bodies[i % len(bodies)]
        m = enamel(c, 0.3)
        a, b = a + 0.008, b - 0.008
        f = v - 0.315
        k.box(a, b, f, v, z + 0.03, z + 0.93, m, "bd", 0.006)
        k.box(a + 0.03, b - 0.03, f - 0.002, f, z + 0.1, z + 0.3, wash("#141416", 0.5, 0.0), "bd")
        if not k.low:
            for j in range(6):                                # (louvres)
                k.box(a + 0.04, b - 0.04, f - 0.01, f - 0.002, z + 0.115 + 0.03 * j, z + 0.13 + 0.03 * j, IRON, "b")
        nm = heads[i % len(heads)]
        if nm in PIC:
            k.pic(nm, ((a + b) / 2, f - 0.004, z + 0.6), min(PIC[nm]["w"], (b - a) * 0.86), None)
        for p, q, inner in ((a, a + 0.022, "r"), (b - 0.022, b, "l")):          # its sides and top
            k.box(p, q, f + 0.0, v, z + 0.93, z + 2.06, m, "bd" + inner)
        cold_box(k, a, b, f, v, z, 0.93, 2.06, BOARDS, S)
        k.box(a, b, f, v, z + 2.06, z + zt, m, "bd", 0.004)
        if i:                                                 # (the slit between two of them: a dark seal, a hair behind their fronts)
            wq(k, a - 0.016, a, f + 0.006, z + 0.03, z + zt, DARK)
        if nm in PIC:
            w = min((b - a) * 0.94, (zt - 2.06 - 0.04) * PIC[nm]["w"] / PIC[nm]["h"])
            k.pic(nm, ((a + b) / 2, f - 0.003, z + (2.06 + zt) / 2), w, None, glow=0.6, day=0.35)


def b_boats(k, u0, u1, v, z, h, S, gun=("#b8402c", "#d8a92e", "#2f7fa8", "#2f7d55"), inside="#e6dfcc", floor_="#c4a87e", room_h=2.7, art=True):
    """old boats stood on their sterns, boards across them for shelves"""
    U = units(u0, u1)
    zt = min(room_h - 0.06, 2.72)
    d = 0.28
    for i, (a, b) in enumerate(zip(U, U[1:])):
        c, W = (a + b) / 2, (b - a) / 2 - 0.012
        zs = 2.02
        seg = 3 if k.low else 6
        arc = [(W * math.cos(math.pi / 2 * (j / seg)) ** 0.75 if j < seg else 0.0, zs + (zt - zs) * math.sin(math.pi / 2 * j / seg) ** 1.15) for j in range(seg + 1)]
        side = [(W * 0.86, 0.0), (W * 0.97, 0.5), (W, 1.0), (W, 1.55), *arc]
        g = gun[i % len(gun)]
        full = [(c - x, y) for x, y in side] + [(c + x, y) for x, y in side[::-1][1:]]
        # its back in planks, cut to the shape
        n = 7 if not k.low else 3
        for j in range(n):
            x0, x1 = c - W + 2 * W * j / n + 0.002, c - W + 2 * W * (j + 1) / n - 0.002

            def hh(x):
                t = abs(x - c)
                for (xa, ya), (xb, yb) in zip(arc, arc[1:]):
                    if xb <= t <= xa + 1e-9:
                        return ya + (yb - ya) * (xa - t) / max(1e-6, xa - xb)
                return zs
            la = "peel" if j % 3 != 1 else "grey"
            u0_, u1_ = k.strip(la, x1 - x0)
            y0 = k.rnd.random()
            mh = LAY[la]["m"][1]
            for p, q in ((0.0, 1.0), (1.0, None)):
                ta, tb = (q, q) if q else (hh(x0), hh(x1))
                k.quad([k.P(x0, v - 0.012, z + p), k.P(x1, v - 0.012, z + p), k.P(x1, v - 0.012, z + tb), k.P(x0, v - 0.012, z + ta)], [(u0_, y0 + p / mh), (u1_, y0 + p / mh), (u1_, y0 + tb / mh), (u0_, y0 + ta / mh)], look(la, inside if la == "peel" else "#b5a68e"))
        for (x0, y0), (x1, y1) in zip(full, full[1:]):        # her side: the gunwale's edge and the planks within
            L = math.hypot(x1 - x0, y1 - y0)
            nx, ny = (y1 - y0) / L, -(x1 - x0) / L
            mid = ((x0 + x1) / 2 + nx * 0.024, (y0 + y1) / 2 + ny * 0.024)
            k.board((x0 + nx * 0.024, v - d - 0.012, z + y0), (x1 + nx * 0.024, v - d - 0.012, z + y1), (0, -1, 0), 0.05, 0.03, "peel", g, None, 0.006, joint=False)
            k.board((x0, v - d / 2 - 0.01, z + y0), (x1, v - d / 2 - 0.01, z + y1), (nx, 0, ny), d - 0.03, 0.012, "peel", shade(inside, 0.9), None, 0.0, joint=False, ends=False, edges=False)
        for zz in BOARDS:
            k.board((c - W + 0.01, v - d / 2 - 0.004, z + zz), (c + W - 0.01, v - d / 2 - 0.004, z + zz), (0, 0, 1), d - 0.01, 0.032, "pale", floor_, None, 0.005, back=True)
        for j in range(3):                                    # (closed below with three strakes)
            zz = 0.16 + 0.29 * j
            x = W * (0.88 + 0.035 * j)
            k.board((c - x, v - d - 0.002, z + zz), (c + x, v - d - 0.002, z + zz), (0, -1, 0), 0.28, 0.02, "peel", (g, inside, gun[(i + 1) % len(gun)])[j], None, 0.006)
        if not k.low:
            k.lathe((c, v - d - 0.02, z + zt - 0.1), [(0.03, 0.0), (0.03, 0.03), (0.0, 0.036)], BRASS, 10, axis=(0, -1, 0))


def b_cubbies(k, u0, u1, v, z, h, S, frame=("peel", "#efe7d6", None), colours=("#d8693a", "#2f7fa8", "#d8a92e", "#3f9aa0", "#b8402c", "#2f7d55"), base_=("boards", {"lay": "peel", "tint": "#efe7d6"}), room_h=2.7, head=None, head_q=None):
    """boxes, each painted inside in a colour of its own"""
    U = units(u0, u1)
    d = 0.28
    lay, tint, pick = frame
    base(k, base_[0], u0, u1, v, z, S, **base_[1])
    zs = [*BOARDS, 2.1]
    q = 0
    for i, (a, b) in enumerate(zip(U, U[1:])):
        c = (a + b) / 2
        for j in range(3):
            for (p, r) in ((a, c), (c, b)):
                col = colours[(q * 5 + j * 2) % len(colours)]
                q += 1
                m = A.op("render", col, 0.8, 0.0, 0.1)
                wq(k, p, r, v - 0.006, z + zs[j], z + zs[j + 1], m)
                if not k.low:                                 # (its sides and roof take the colour too)
                    Q(k, [(p + 0.012, v - d, z + zs[j]), (p + 0.012, v, z + zs[j]), (p + 0.012, v, z + zs[j + 1] - 0.03), (p + 0.012, v - d, z + zs[j + 1] - 0.03)][::-1], m)
                    Q(k, [(r - 0.012, v - d, z + zs[j]), (r - 0.012, v, z + zs[j]), (r - 0.012, v, z + zs[j + 1] - 0.03), (r - 0.012, v - d, z + zs[j + 1] - 0.03)], m)
        for u, w in ((a, 0.036), (c, 0.026)):
            k.board((u if i or u != a else u + 0.012, v - d - 0.006, z + 0.95), (u if i or u != a else u + 0.012, v - d - 0.006, z + 2.12), (0, -1, 0), w, 0.02, lay, tint, pick, 0.003)
    k.board((u1 - 0.012, v - d - 0.006, z + 0.95), (u1 - 0.012, v - d - 0.006, z + 2.12), (0, -1, 0), 0.036, 0.02, lay, tint, pick, 0.003)
    for zz in zs:
        for a, b in zip(U, U[1:]):
            k.board((a, v - d / 2 - 0.004, z + zz), (b, v - d / 2 - 0.004, z + zz), (0, 0, 1), d, 0.028, lay, tint, pick, 0.004, back=True)
    for u, s in ((u0, -1), (u1, 1)):
        k.board((u, v - d / 2, z + 0.95), (u, v - d / 2, z + 2.1), (s, 0, 0), d, 0.02, lay, tint, pick, 0.003)
    if head == "scallop" and room_h > 2.35:                   # a cut board along the top
        n = max(3, round((u1 - u0) / 0.2))
        col = (head_q or {}).get("c", colours[0])
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            m = A.op("render", col if i % 2 else shade(tint, 1.0), 0.6, 0.0, 0.1)
            Q(k, [(a, v - d - 0.014, z + 2.12), (b, v - d - 0.014, z + 2.12), (b, v - d - 0.014, z + 2.24), ((a + b) / 2, v - d - 0.014, z + 2.3), (a, v - d - 0.014, z + 2.24)], m)


def b_vanity(k, u0, u1, v, z, h, S, frame=BRASS, wall="#7f927d", shelf=("white", "#efece4"), base_=("doors", {}), bulbs=True, room_h=2.7, arch=True, mirror=MIRROR):
    """arched mirrors with bulbs round them, thin stone shelves across"""
    U = units(u0, u1)
    d = 0.265
    base(k, base_[0], u0, u1, v, z, S, **base_[1])
    zt = min(room_h - 0.12, 2.5)
    wq(k, u0, u1, v - 0.005, z + 0.9, z + min(room_h, 2.62), A.op("render", wall, 0.8, 0.0, 0.05))
    k.slab_box(u0 - 0.02, u1 + 0.02, v - 0.315, v, z + 0.945, z + 0.98, *shelf, ch=0.005, joint=None, rough=0.15)
    seg = 4 if k.low else 14
    for i, (a, b) in enumerate(zip(U, U[1:])):
        p, q = a + 0.045, b - 0.045
        R = (q - p) / 2
        zs = max(zt - R, 1.98) if arch else zt
        arc = arch_pts(p, q, z + zs, zt - zs, seg) if arch else [(p, z + zt), (q, z + zt)]
        k.quad([k.P(x, v - 0.012, y) for x, y in [(p, z + 0.98), (q, z + 0.98), *arc[::-1]]], [(x - u0, y - z) for x, y in [(p, z + 0.98), (q, z + 0.98), *arc[::-1]]], mirror)
        pts = [(p, z + 0.98)] + arc + [(q, z + 0.98)]
        if not k.low:
            k.tube([k.P(x, v - 0.016, y) for x, y in pts], 0.014, frame, seg=6)
            if bulbs:
                L = lengths(pts)
                n = 15
                for j in range(n + 1):
                    (x, y), _, _ = at(pts, L, L[-1] * (j + 0.35) / (n + 0.7))
                    if all(abs(y - z - zz) > 0.05 for zz in BOARDS):
                        k.lathe((x, v - 0.026, y), [(0.011, 0.0), (0.021, 0.014), (0.016, 0.033), (0.0, 0.04)], LIT, 7, axis=(0, -1, 0))
        for zz in BOARDS[1:]:
            k.slab_box(p - 0.02, q + 0.02, v - d, v - 0.014, z + zz - 0.024, z + zz, *shelf, ch=0.003, joint=None, rough=0.15)
            if not k.low:
                for u in (p + 0.03, q - 0.03):
                    k.tube([k.P(u, v - 0.012, z + zz - 0.13), k.P(u, v - 0.012, z + zz - 0.034), k.P(u, v - d + 0.03, z + zz - 0.034)], 0.007, frame, seg=5)


# ---------------------------------------------------------------------------------------------------- things
def surfboard(k, c, along, out_up, L, name="surf-1", w=None, n_layers=3):
    """a board: its picture cut out, twice more behind it for its thickness"""
    if name not in PIC:
        from barkit import missing
        missing.add(name)
        return
    q = PIC[name]
    along, up = Vector(along).normalized(), Vector(out_up).normalized()
    N = along.cross(up)
    w = w or L * q["w"] / q["h"]
    for i in range(n_layers if not k.low else 1):
        o = 0.014 * i
        p = Vector(c) - N * o
        # (the picture stands up its height: that is along the board; seen from N)
        k.pic(name, tuple(p), w, L, tuple(-up), tuple(along), tint=AS_IS if i == 0 else "#a8a49a", rough=0.3)


def o_frame(k, c, S, m=IRON, zz=2.38, w=1.3):
    """a frame of black steel over the counter, hung on rods"""
    for (a, b, v) in c.cs:
        for q in (v - 0.22, v + 0.12):
            k.box(a + 0.15, b - 0.15, q - 0.018, q + 0.018, zz, zz + 0.036, m, "")
        n = max(2, round((b - a) / w))
        for j in range(n + 1):
            u = a + 0.17 + (b - a - 0.34) * j / n
            k.box(u - 0.016, u + 0.016, v - 0.2, v + 0.1, zz, zz + 0.032, m, "")
            for q in (v - 0.22, v + 0.12):
                k.box(u - 0.008, u + 0.008, q - 0.008, q + 0.008, zz + 0.03, max(zz + 0.05, c.top(u, q) - 0.02), m, "td")


def o_straw(k, c, S, zz=2.3, cane="#bfa676", rows=3):
    """a pole along over the counter's front with straw hung from it"""
    for (a, b, w) in c.cs:
        z_ = min(zz, c.h - 0.05)
        k.pole((a - 0.25, w - 0.42, z_), (b + 0.25, w - 0.42, z_), 0.04, None, tint=cane)
        skirt(S, c.f, a - 0.24, b + 0.24, w - 0.45, z_ + 0.02, 0.24, rows)
        for u in (a - 0.02, b + 0.02):
            k.pole((u, w - 0.36, 1.08), (u, w - 0.36, c.top(u, w - 0.36) - 0.02), 0.042, None, tint=cane)
            for q in (1.12, z_):
                k.lash((u, w - 0.36, q), (0, 0, 1), 0.044, 0.07)


def o_awning(k, c, S, cs=("#c8352a", "#efe7d4"), reach=0.8, w=0.21, val=0.17, posts=None):
    """a striped cloth over where people stand, scalloped at its edge, hung on ropes"""
    for i_, (a, b, vv) in enumerate(c.cs):
        col = cs[i_ % len(cs)] if isinstance(cs[0], (tuple, list)) else cs
        hi = min(c.h - 0.06, 2.7)
        lo = max(hi - 0.32, 2.1 + val)
        hi = max(hi, lo + 0.05)
        p, q, v1, v0 = a - 0.25, b + 0.25, vv + 0.3, vv - 0.275 - reach
        n = max(2, round((q - p) / (w if not k.low else w * 2)))
        for i in range(n):
            x0, x1 = p + (q - p) * i / n, p + (q - p) * (i + 1) / n
            m = A.op("render", col[i % len(col)], 0.92, 0.0, 0.05)
            sag = 0.03
            vm, zm = (v0 + v1) / 2, (lo + hi) / 2 - sag
            for (ya, za), (yb, zb) in (((v0, lo), (vm, zm)), ((vm, zm), (v1, hi))):
                f = [(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)]
                Q(k, f, m); Q(k, [(x, y, z - 0.002) for x, y, z in f[::-1]], m)
            e = [(x0, v0, lo), (x0, v0, lo - val * 0.62), ((x0 * 3 + x1) / 4, v0, lo - val * 0.93), ((x0 + x1) / 2, v0, lo - val), ((x0 + x1 * 3) / 4, v0, lo - val * 0.93), (x1, v0, lo - val * 0.62), (x1, v0, lo)]
            if k.low:
                e = [e[0], (x0, v0, lo - val * 0.8), (x1, v0, lo - val * 0.8), e[-1]]
            Q(k, e, m); Q(k, [(x, y + 0.002, z) for x, y, z in e[::-1]], m)
        k.tube([k.P(p, v0, lo), k.P(q, v0, lo)], 0.014, STEEL, seg=5)
        k.tube([k.P(p, v1, hi), k.P(q, v1, hi)], 0.014, STEEL, seg=5)
        nr = max(1, round((q - p) / 1.9))
        for i in range(nr + 1):
            u = p + 0.03 + (q - p - 0.06) * i / nr
            for y, zz in ((v0, lo), (v1, hi)):
                t = c.top(u, y)
                if t - zz > 0.05:
                    k.tube([k.P(u, y, zz), k.P(u, y, t)], 0.006, IRON, seg=4)


def o_slats(k, c, S, wood=("teak", "#8a5d3f", 1), zz=2.44, gap=0.125, reach=0.95):
    """battens on edge across two beams over the counter, the light coming down between them"""
    lay, tint, pick = wood
    for (a, b, v) in c.cs:
        z_ = min(zz, c.h - 0.12)
        v0, v1 = v - 0.275 - reach * 0.6, v + 0.35
        for q in (v0 + 0.14, v1 - 0.14):
            k.board((a - 0.2, q, z_ + 0.07), (b + 0.2, q, z_ + 0.07), (0, 0, -1), 0.05, 0.07, lay, shade(tint, 0.8), pick, 0.003)
        n = max(3, round((b - a + 0.4) / (gap if not k.low else 0.6)))
        for i in range(n):
            u = a - 0.17 + (b - a + 0.34) * i / (n - 1)
            k.board((u, v0, z_), (u, v1, z_), (0, 0, -1), 0.032 if not k.low else 0.09, 0.07, lay, tint, pick, 0.0, joint=False)
        nr = max(1, round((b - a) / 1.9))
        for i in range(nr + 1):
            u = a - 0.1 + (b - a + 0.2) * i / nr
            for q in (v0 + 0.14, v1 - 0.14):
                if c.top(u, q) - z_ > 0.2:
                    k.tube([k.P(u, q, z_ + 0.13), k.P(u, q, c.top(u, q))], 0.006, IRON, seg=4)


def o_hatch(k, c, S, col="#c9551f"):
    """the piece cut out of the container's side, propped open over the counter"""
    m = look("rust", col)
    for (a, b, v) in c.cs:
        v1, v0 = v + 0.1, v - 1.05
        z1 = min(2.42, c.h - 0.1)
        z0 = min(z1 + 0.26, c.top((a + b) / 2, v0) - 0.12)
        P, R = Vector((a - 0.05, v0, z0)), Vector((b + 0.05, v0, z0))
        up = Vector((0, v1 - v0, z1 - z0))
        corrugated(k, P, R, up, 0.034, m, both=True)
        r_ = look("rust", shade(col, 0.7))
        for y, zz in ((v0, z0), (v1, z1)):
            k.tube([k.P(a - 0.07, y, zz), k.P(b + 0.07, y, zz)], 0.024, r_, seg=4)
        for u in (a - 0.05, b + 0.05):
            k.tube([k.P(u, v0, z0), k.P(u, v1, z1)], 0.024, r_, seg=4)
            k.tube([k.P(u, v0 + 0.12, z0), k.P(u, v - 0.3, 1.05)], 0.013, STEEL, seg=6)
        n = max(1, round((b - a) / 1.8))
        for i in range(n + 1):
            u = a + (b - a) * i / n
            if c.top(u, v1) - z1 > 0.05:
                k.tube([k.P(u, v1, z1), k.P(u, v1, c.top(u, v1))], 0.008, IRON, seg=4)


def o_canoe(k, c, S, strakes=("#b8402c", "#e3d9c2", "#2f7fa8"), art="canoe-2", L=3.6, zz=2.5):
    """a canoe hung keel up over the counter, bulbs in it"""
    from beach import near
    for (a, b, v) in c.cs[:1]:
        L = min(L, b - a + 0.6)
        cu, cv = (a + b) / 2, v - 0.35
        zz = min(zz, c.top(cu, cv) - 0.42)
        n, m = (6, 4) if k.low else (16, 8)
        hw = lambda t: 0.36 * max(0.0, 1 - abs(2 * t - 1) ** 2.6) ** 0.7 + 0.004
        dp = lambda t: 0.36 * max(0.05, 1 - abs(2 * t - 1) ** 5)
        lift = lambda t: -0.0 - 0.16 * abs(2 * t - 1) ** 3
        pt = lambda i, j, s=1.0: k.P(cu + L * (i / n - 0.5), cv + hw(i / n) * s * math.cos(math.pi * j / m), zz + lift(i / n) + dp(i / n) * s * math.sin(math.pi * j / m) ** 0.8)
        q = LAY["peel"]
        for j in range(m):
            col = strakes[(j if j < m / 2 else m - 1 - j) % len(strakes)]
            i = 0
            while i < n:
                st = min(n - i, max(1, round(n / 4) - (j % 2 if i == 0 else 0)))
                ua, ub = k.strip("peel", 0.12)
                y0 = k.rnd.random()
                mat = look("peel", shade(col, k.rnd.uniform(0.92, 1.05)))
                ga, gb = k.strip("grey", 0.12)
                bare = look("grey", shade("#8a6846", k.rnd.uniform(0.85, 1.1)))
                for s in range(st):
                    ya, yb = y0 + s * L / n / q["m"][1], y0 + (s + 1) * L / n / q["m"][1]
                    f = [pt(i + s, j), pt(i + s + 1, j), pt(i + s + 1, j + 1), pt(i + s, j + 1)]
                    k.quad(f[::-1], [(ua, ya), (ua, yb), (ub, yb), (ub, ya)][::-1], mat, True)
                    # (inside, bare weathered wood: the bulbs hang half a metre from it, and a pale paint burns out white)
                    k.quad([pt(i + s, j, 0.95), pt(i + s + 1, j, 0.95), pt(i + s + 1, j + 1, 0.95), pt(i + s, j + 1, 0.95)], [(ga, ya), (ga, yb), (gb, yb), (gb, ya)], bare, True)
                i += st
        for j in (0, m):
            k.tube([pt(i, j) for i in range(n + 1)], 0.02, "teak", "#5b3b28", 1, 5)
        for t in (0.2, 0.5, 0.8):                             # thwarts, and what it hangs on
            u = cu + L * (t - 0.5)
            k.board((u, cv - hw(t), zz + 0.01), (u, cv + hw(t), zz + 0.01), (0, 0, -1), 0.12, 0.025, "pale", "#c4a87e", None, 0.003, back=True)
            if t != 0.5:
                for s in (-1, 1):
                    k.rope((u, cv + s * hw(t) * 0.7, zz + 0.25), (u, cv + s * 0.1, max(zz + 0.45, c.top(u, cv))), 0.01, 0.0)
        for i in range(5):
            near("lamp_bulb", c.f, (cu + L * (0.14 + 0.18 * i - 0.5), cv, zz + 0.12))


def o_ladder(k, c, S, zz=2.46, wood=("pale", "#c4a87e")):
    """a ladder hung level over the counter on ropes"""
    for (a, b, v) in c.cs:
        z_ = min(zz, c.h - 0.08)
        for q in (v - 0.24, v + 0.14):
            k.board((a - 0.1, q, z_), (b + 0.1, q, z_), (0, -1, 0), 0.07, 0.03, *wood, None, 0.004, back=True)
        n = max(3, round((b - a) / 0.34))
        for i in range(n):
            u = a + (b - a) * (i + 0.5) / n
            k.pole((u, v - 0.24, z_), (u, v + 0.17, z_), 0.015, None, wood[0], wood[1], None, 6, caps=False)
        for u in (a + 0.3, b - 0.3):
            for q in (v - 0.225, v + 0.155):
                if c.top(u, q) - z_ > 0.1:
                    k.rope((u, q, z_ + 0.03), (u, q, c.top(u, q)), 0.01, 0.0)
                k.lash((u, q, z_), (1, 0, 0), 0.05, 0.05)


def o_wheel(k, c, S, R=0.46, at_=None, zz=2.36):
    """a ship's wheel hung level for a lamp"""
    from beach import near
    for (a, b, v) in c.cs[:1]:
        cu, cv = at_ or ((a + b) / 2, v - 1.5)
        z_ = min(zz, c.top(cu, cv) - 0.25)
        seg = 10 if k.low else 24
        for r in (R * 0.72, R * 0.8):
            pass
        k.lathe((cu, cv, z_), [(R * 0.7, 0.0), (R * 0.7, 0.045), (R * 0.84, 0.045), (R * 0.84, 0.0), (R * 0.7, 0.0)], look("teak", "#8a5230"), seg, "teak", pick=1)
        k.lathe((cu, cv, z_ - 0.01), [(0.0, 0.0), (0.08, 0.0), (0.09, 0.03), (0.07, 0.07), (0.0, 0.08)], BRASS, 12)
        for i in range(8):
            t = 2 * math.pi * i / 8
            f = lambda r: (cu + r * math.cos(t), cv + r * math.sin(t), z_ + 0.022)
            k.pole(f(0.07), f(R * 0.72), 0.014, None, "teak", "#8a5230", 1, 6, caps=False)
            k.pole(f(R * 0.84), f(R * 1.12), 0.013, 0.019, "teak", "#a5673c", 1, 6)
            if i % 2 == 0:
                near("lamp_bulb", c.f, (cu + R * 0.77 * math.cos(t), cv + R * 0.77 * math.sin(t), z_ - 0.02))
                k.rope((cu + R * 0.77 * math.cos(t), cv + R * 0.77 * math.sin(t), z_ + 0.04), (cu, cv, min(z_ + 0.7, c.top(cu, cv) - 0.02)), 0.008, 0.0)
        if c.top(cu, cv) > z_ + 0.7:
            k.rope((cu, cv, z_ + 0.7), (cu, cv, c.top(cu, cv)), 0.011, 0.0)


def o_boards(k, c, S, names=("surf-1", "surf-2", "surf-3")):
    """surfboards slung under the roof over the counter"""
    for (a, b, v) in c.cs:
        n = max(1, int((b - a) / 1.5))
        for i in range(n):
            u = a + (b - a) * (i + 0.5) / n
            zz = min(2.5, c.top(u, v) - 0.12)
            surfboard(k, (u, v - 0.2, zz), (math.cos(0.5), math.sin(0.5), 0), (-math.sin(0.5), math.cos(0.5), 0), 1.95, names[i % len(names)], n_layers=2)
            surfboard(k, (u, v - 0.2, zz - 0.03), (math.cos(0.5), math.sin(0.5), 0), (math.sin(0.5), -math.cos(0.5), 0), 1.95, names[i % len(names)], n_layers=2)


def o_swags(k, c, S, names=("wax-1", "wax-3"), n=3):
    """cloths let down in swags under the roof from the wall to the front"""
    for i in range(n):
        u = c.u0 + (c.u1 - c.u0) * (i + 0.5) / n
        v1, v0 = c.vb - 0.4, max(c.v0 + 0.5, c.vb - 5.0)
        m = max(2, round((v1 - v0) / 0.5)) if not k.low else 3
        w = 0.5
        for r in range(2):
            for j in range(m):
                a, b = v0 + (v1 - v0) * j / m, v0 + (v1 - v0) * (j + 1) / m
                sag = lambda y: 0.16 * 4 * ((y - v0) / (v1 - v0)) * (1 - (y - v0) / (v1 - v0))
                zz = lambda y: min(c.h, c.top(u, y)) - 0.1 - sag(y)
                k.pic(names[i % len(names)], (u + (r - 0.5) * w, (a + b) / 2, (zz(a) + zz(b)) / 2), w, math.hypot(b - a, zz(b) - zz(a)), (1, 0, 0), (0, b - a, zz(b) - zz(a)))
                k.pic(names[i % len(names)], (u + (r - 0.5) * w, (a + b) / 2, (zz(a) + zz(b)) / 2 - 0.004), w, math.hypot(b - a, zz(b) - zz(a)), (-1, 0, 0), (0, b - a, zz(b) - zz(a)))


# ---------------------------------------------------------------------------------------------------- repeated parts
def shapes(shape):
    """drums, crates, blocks, kegs, taps, and more lamps and stools, by bar_looks.near_shapes()'s `shape(name, fn)`"""
    for n, c in DRUMS.items():
        shape("=drum_" + n, lambda k, c=c: can(k, (0, 0, 0), DRUM, look("rust", c), 2.2, 16))
        shape("=crate_" + n, lambda k, c=c: beer_crate(k, 0, 0, 0, c, h=0.25))

    def block(kind):
        def fn(k):
            m, s, d = wash("#e6e0d2", 0.85, 0.06), 0.24, 0.05
            P = lambda x, y, zz: (x * s, y, (zz + 0.5) * s)
            h = 0.5 - 0.012
            q = lambda pts: Q(k, [P(*p) for p in pts], m)

            def cut(ring):
                """the front and back faces between a hole and the block's edge, and the hole's inside"""
                n = len(ring)
                edge = []
                for x, z_ in ring:
                    e = h / max(abs(x), abs(z_), 1e-6)
                    edge.append((x * e, z_ * e))
                for i in range(n):
                    j = (i + 1) % n
                    a, b, A_, B_ = ring[i], ring[j], edge[i], edge[j]
                    q([(A_[0], -d, A_[1]), (B_[0], -d, B_[1]), (b[0], -d, b[1]), (a[0], -d, a[1])])
                    if abs(A_[0]) > h - 1e-6 and abs(B_[1]) > h - 1e-6 or abs(A_[1]) > h - 1e-6 and abs(B_[0]) > h - 1e-6:
                        c = (math.copysign(h, A_[0] + B_[0]), math.copysign(h, A_[1] + B_[1]))
                        q([(A_[0], -d, A_[1]), (c[0], -d, c[1]), (B_[0], -d, B_[1])])
                    q([(a[0], -d, a[1]), (b[0], -d, b[1]), (b[0], d, b[1]), (a[0], d, a[1])])
            if kind == "ring":
                cut([(0.36 * math.cos(2 * math.pi * i / 16), 0.36 * math.sin(2 * math.pi * i / 16)) for i in range(16)])
            elif kind == "diamond":
                r = 0.4
                cut([(r, 0), (r / 2, r / 2), (0, r), (-r / 2, r / 2), (-r, 0), (-r / 2, -r / 2), (0, -r), (r / 2, -r / 2)])
                for a in (0.0, 1.0):                          # (a cross left in it)
                    x, y = (0.035, 0.4) if a else (0.4, 0.035)
                    q([(-x, -d * 0.6, -y), (x, -d * 0.6, -y), (x, -d * 0.6, y), (-x, -d * 0.6, y)])
            elif kind == "leaf":                              # four leaves
                for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
                    n = 8
                    L_ = [(0.04 + 0.4 * i / n, 0.04 + 0.4 * i / n + 0.17 * math.sin(math.pi * i / n)) for i in range(n + 1)]
                    R_ = [(b, a) for a, b in L_]
                    for i in range(n):
                        f = lambda p, y: (p[0] * sx, y, p[1] * sz)
                        for S_ in (L_, R_):
                            for w in (1, -1):
                                q([f(S_[i], -d), f(S_[i + 1], -d), f(S_[i + 1], d), f(S_[i], d)][::w])
                        O = lambda p, up_: ((p[0], h) if up_ else (h, p[1]))
                        q([f(L_[i], -d), f(L_[i + 1], -d), f((L_[i + 1][0], h), -d), f((L_[i][0], h), -d)][::sx * sz])
                        q([f(R_[i], -d), f((h, R_[i][1]), -d), f((h, R_[i + 1][1]), -d), f(R_[i + 1], -d)][::sx * sz])
                    q([(0, -d, 0.04 * sz), (0.04 * sx, -d, 0.04 * sz), (0.04 * sx, -d, h * sz), (0, -d, h * sz)][::sx * sz])
                    q([(0, -d, 0), (h * sx, -d, 0), (h * sx, -d, 0.04 * sz), (0, -d, 0.04 * sz)][::sx * sz])
                    q([(0.44 * sx, -d, 0.44 * sz), (h * sx, -d, 0.44 * sz), (h * sx, -d, h * sz), (0.44 * sx, -d, h * sz)][::sx * sz])
            else:
                k.box(-s / 2, s / 2, -d, d, 0, s, m, "", 0.004)
        return fn
    for n in ("ring", "diamond", "leaf", "solid"):
        shape("=block_" + n, block(n))

    def keg(k):
        k.lathe((0, 0, 0), [(0.17, 0.0), (0.19, 0.01), (0.19, 0.075), (0.182, 0.09), (0.195, 0.16), (0.2, 0.2), (0.196, 0.24), (0.196, 0.36), (0.2, 0.4), (0.195, 0.44), (0.182, 0.51), (0.188, 0.525), (0.188, 0.585), (0.176, 0.6), (0.17, 0.585), (0.165, 0.525), (0.03, 0.535), (0.03, 0.56), (0.0, 0.562)], STEEL, 18)
        k.lathe((0, 0, 0), [(0.2005, 0.255), (0.2005, 0.345)], enamel("#b3261d", 0.4), 18)
    shape("=keg", keg)

    def tap(m, handles):
        def fn(k):                                            # (a T font, three taps to the customers' far side, badges to theirs)
            k.lathe((0, 0, 0), [(0.058, 0.0), (0.058, 0.012), (0.036, 0.022), (0.03, 0.05), (0.03, 0.27), (0.036, 0.28)], m, 14)
            k.lathe((-0.2, 0, 0.31), [(0.0, 0.0), (0.03, 0.004), (0.034, 0.02), (0.034, 0.38), (0.03, 0.396), (0.0, 0.4)], m, 12, axis=(1, 0, 0))
            for i, c in enumerate(handles):
                u = -0.13 + 0.13 * i
                k.tube([k.P(u, 0.03, 0.31), k.P(u, 0.085, 0.31), k.P(u, 0.1, 0.28), k.P(u, 0.1, 0.235)], 0.0095, m, seg=6)
                k.lathe((u, 0.066, 0.318), [(0.007, 0.0), (0.007, 0.03), (0.013, 0.04), (0.017, 0.11), (0.012, 0.145), (0.0, 0.15)], enamel(c, 0.3), 8)
                k.lathe((u, -0.034, 0.31), [(0.036, 0.0), (0.036, 0.006), (0.03, 0.009), (0.0, 0.01)], enamel(c, 0.3), 14, axis=(0, -1, 0))
        return fn
    shape("=tap_brass", tap(BRASS, ("#b3261d", "#141414", "#1f6b46")))
    shape("=tap_chrome", tap(CHROME, ("#e0a81f", "#b3261d", "#1f5f9f")))

    # lamps
    def bottle(c):
        def fn(k):                                            # (a bottle cut off at its foot over a bulb)
            m = Mat("glassy", c, 0.08, 0.0, 0.0)
            k.lathe((0, 0, 0), [(0.013, 0.0), (0.0145, -0.012), (0.0145, -0.085), (0.02, -0.11), (0.039, -0.15), (0.0395, -0.27)], m, 14)
            k.lathe((0, 0, 0), [(0.037, -0.27), (0.037, -0.16), (0.016, -0.11)], Mat("lamp", shade(c, 1.6)), 14)
            k.lathe((0, 0, -0.232), [(0.0, -0.022), (0.016, -0.014), (0.02, 0.004), (0.012, 0.026)], LIT, 8)
        return fn
    shape("bottle", bottle("#2f6b3a"))
    shape("bottle_amber", bottle("#8a4a14"))

    def jar(k):
        k.lathe((0, 0, 0), [(0.0, 0.0), (0.032, -0.002), (0.034, -0.022), (0.036, -0.024)], BRASS, 12)
        k.lathe((0, 0, 0), [(0.032, -0.022), (0.045, -0.04), (0.046, -0.13), (0.04, -0.142), (0.0, -0.143)], Mat("lamp", "#ffd49a"), 12)
    shape("jar", jar)

    def lantern(k):
        for z0, z1, r in ((-0.05, -0.075, 0.05), (-0.24, -0.29, 0.06)):
            k.lathe((0, 0, 0), [(0.0, z0), (r, z0 - 0.004), (r, z1), (0.0, z1 - 0.002)], enamel("#1f4f7a", 0.4), 12)
        k.lathe((0, 0, 0), [(0.036, -0.076), (0.05, -0.12), (0.052, -0.17), (0.036, -0.24)], Mat("lamp", "#ffd49a"), 12)
        for s in (-1, 1):
            k.tube([k.P(s * 0.012, 0, 0.0), k.P(s * 0.06, 0, -0.04), k.P(s * 0.072, 0, -0.12), k.P(s * 0.068, 0, -0.25)], 0.0045, enamel("#1f4f7a", 0.4), seg=4)
        for r, zz in ((0.057, -0.11), (0.057, -0.19)):
            k.tube([k.P(r * math.cos(2 * math.pi * j / 10), r * math.sin(2 * math.pi * j / 10), zz) for j in range(10)], 0.003, IRON, seg=4, close=True)
    shape("lantern", lantern)

    def drumshade(name):
        def fn(k):                                            # a drum of printed cloth
            R, H, seg = 0.19, 0.2, 16
            q = PIC.get(name)
            if q:
                mat = A.op(TEX["layers"][q["l"]]["name"], AS_IS, 0.8, None, 0.35)
                x0, t, x1, b = q["r"]
                for j in range(seg):
                    a0, a1 = 2 * math.pi * j / seg, 2 * math.pi * (j + 1) / seg
                    s = (j % 8) / 8
                    u0, u1 = (x0 + (x1 - x0) * s, x0 + (x1 - x0) * (s + 0.125)) if (j // 8) % 2 == 0 else (x1 - (x1 - x0) * s, x1 - (x1 - x0) * (s + 0.125))
                    k.quad([(R * math.cos(a0), R * math.sin(a0), -0.05 - H), (R * math.cos(a1), R * math.sin(a1), -0.05 - H), (R * math.cos(a1), R * math.sin(a1), -0.05), (R * math.cos(a0), R * math.sin(a0), -0.05)],
                           [(u0, 1 - b), (u1, 1 - b), (u1, 1 - b + (b - t) * 0.4), (u0, 1 - b + (b - t) * 0.4)], mat, True)
            else:
                k.lathe((0, 0, 0), [(R, -0.05 - H), (R, -0.05)], wash("#c8562a", 0.8, 0.0), seg)
            k.lathe((0, 0, 0), [(R - 0.004, -0.05), (R - 0.004, -0.05 - H)], wash("#f0d9b0", 0.8, 0.0), seg)
            for zz in (-0.05, -0.05 - H):
                k.tube([k.P(R * math.cos(2 * math.pi * j / seg), R * math.sin(2 * math.pi * j / seg), zz) for j in range(seg)], 0.004, BRASS, seg=4, close=True)
            k.lathe((0, 0, -0.17), [(0.0, -0.045), (0.034, -0.02), (0.038, 0.01), (0.014, 0.05)], LIT, 9)
            for j in range(3):
                a = 2 * math.pi * j / 3
                k.tube([k.P(0, 0, -0.05), k.P(R * math.cos(a), R * math.sin(a), -0.05)], 0.0025, BRASS, seg=3)
        return fn
    shape("wax", drumshade("wax-1"))
    shape("wax_b", drumshade("wax-4"))

    def buoy(k):
        k.lathe((0, 0, 0), [(0.012, 0.01), (0.03, -0.02), (0.09, -0.07), (0.115, -0.14), (0.11, -0.2)], enamel("#d9531f", 0.5), 14)
        k.lathe((0, 0, 0), [(0.113, -0.125), (0.1165, -0.14), (0.1135, -0.165)], enamel("#efe9da", 0.5), 14)
        k.lathe((0, 0, 0), [(0.106, -0.2), (0.11, -0.14), (0.05, -0.05)], wash("#f0d9b0", 0.7, 0.0), 14)
        k.lathe((0, 0, -0.165), [(0.0, -0.04), (0.032, -0.02), (0.036, 0.008), (0.014, 0.045)], LIT, 9)
    shape("buoy", buoy)

    # stools
    def painted(c, c2):                                       # (a carpenter's stool, its paint worn through; the steel one bare)
        def fn(k):
            steel = c == "#8d9294"
            m, m2 = metal("#9aa0a3", 0.42, 0.85) if steel else "peel", None
            for i in range(4):
                a, b = 2 * math.pi * (i + 0.5) / 4, 2 * math.pi * (i + 1.5) / 4
                k.tube([k.P(0.18 * math.cos(a), 0.18 * math.sin(a), 0), k.P(0.125 * math.cos(a), 0.125 * math.sin(a), 0.71)], 0.015, m, None if steel else c, None if steel else i, seg=6)
                for zz in (0.24, 0.46):
                    r = 0.18 - 0.055 * zz / 0.71
                    k.tube([k.P(r * math.cos(a), r * math.sin(a), zz), k.P(r * math.cos(b), r * math.sin(b), zz)], 0.009, m, None if steel else c, None if steel else (i + 2) % 6, seg=5)
            if steel:
                k.lathe((0, 0, 0.75), [(0.16, -0.045), (0.177, -0.03), (0.177, -0.008), (0.168, 0.0), (0.04, -0.006), (0.0, -0.006)], m, 18)
            else:
                B.seat(k, 0.75, 0.177, 0.045, "flake", c2, 0, 18)
        return fn
    for n, c, c2 in (("blue", "#efe9da", "#2369a0"), ("green", "#1f5f3f", "#d9a11f"), ("yellow", "#e0ad2e", "#e0ad2e"), ("pink", "#efe6dc", "#d8568a"), ("teal", "#2f8f90", "#e9e2d2"), ("orange", "#2a2a2c", "#d9641f"), ("steel", "#8d9294", "#8d9294")):
        shape("s_" + n, painted(c, c2))

    def dark(k):                                              # black leather on a steel stem, a foot ring
        k.lathe((0, 0, 0), [(0.2, 0.0), (0.2, 0.008), (0.05, 0.03), (0.024, 0.05), (0.024, 0.68), (0.05, 0.69)], CHROME, 20)
        k.tube([k.P(0.14 * math.cos(2 * math.pi * j / 16), 0.14 * math.sin(2 * math.pi * j / 16), 0.27) for j in range(16)], 0.009, CHROME, seg=5, close=True)
        for j in range(3):
            a = 2 * math.pi * j / 3
            k.tube([k.P(0.02 * math.cos(a), 0.02 * math.sin(a), 0.27), k.P(0.14 * math.cos(a), 0.14 * math.sin(a), 0.27)], 0.007, CHROME, seg=4)
        k.lathe((0, 0, 0.69), [(0.05, 0.0), (0.17, 0.006), (0.185, 0.03), (0.18, 0.055), (0.13, 0.07), (0.0, 0.072)], enamel("#1a1a1c", 0.4), 20)
        k.lathe((0, 0, 0.69), [(0.184, 0.02), (0.189, 0.028), (0.184, 0.036)], CHROME, 20)
    shape("s_dark", dark)

    def white(k):                                             # bent ply, white legs
        for i in range(4):
            a = 2 * math.pi * (i + 0.5) / 4
            k.pole((0.2 * math.cos(a), 0.2 * math.sin(a), 0), (0.1 * math.cos(a), 0.1 * math.sin(a), 0.7), 0.012, 0.018, "teak", "#d8b48a", 0, 6)
        k.tube([k.P(0.165 * math.cos(2 * math.pi * j / 16), 0.165 * math.sin(2 * math.pi * j / 16), 0.27) for j in range(16)], 0.007, BRASS, seg=5, close=True)
        k.lathe((0, 0, 0.7), [(0.09, 0.0), (0.17, 0.014), (0.19, 0.045), (0.186, 0.05), (0.1, 0.034), (0.0, 0.03)], enamel("#efece4", 0.35), 20)
    shape("s_white", white)

    def log(k):                                               # a round of a trunk
        m = look("teak", "#7a5638")
        k.lathe((0, 0, 0), [(0.2, 0.0), (0.185, 0.03), (0.17, 0.35), (0.175, 0.6), (0.185, 0.72)], m, 12, "teak", pick=1)
        q = LAY["teak"]
        s0, s1 = q["strips"][0]
        ring = [(0.185 * math.cos(2 * math.pi * i / 12), 0.185 * math.sin(2 * math.pi * i / 12)) for i in range(12)]
        k.quad([k.P(x, y, 0.72) for x, y in ring], [((s0 + s1) / 2 + x, 0.4 + y) for x, y in ring], look("teak", "#c79a68"))
    shape("s_log", log)

    def drumseat(k):                                          # a djembe's shape with a skin seat
        B.drum(k, 0, 0, 0, 0.72, 0.19, "#7d4a26")
    shape("s_drum", drumseat)

    def crate(k):
        beer_crate(k, 0, 0, 0, "#b3261d", 0.0, 0.36, 0.3, 0.27); beer_crate(k, 0.01, 0, 0.272, "#1f5fa8", 0.08, 0.36, 0.3, 0.27)
        k.box(-0.18, 0.18, -0.15, 0.15, 0.545, 0.6, look("teak", "#c08a55"), "", 0.0)
        k.box(-0.185, 0.185, -0.155, 0.155, 0.6, 0.67, enamel("#d9a11f", 0.7), "d", 0.018)
    shape("s_crate", crate)

    def swing(k):                                             # a plank to sit on, hung (its ropes are "rope")
        for y in (-0.07, 0.07):
            k.board((-0.24, y, 0.74), (0.24, y, 0.74), (0, 0, 1), 0.135, 0.035, "pale", "#c4a87e", None, 0.004, back=True)
        for x in (-0.17, 0.17):
            k.board((x, -0.12, 0.7), (x, 0.12, 0.7), (0, 0, 1), 0.05, 0.02, "pale", "#b79a70", None, 0.002, back=True)
    shape("s_swing", swing)
    shape("=rope", lambda k: k.tube([k.P(0, 0, 0), k.P(0, 0, 1)], 1.0, IRON, seg=4))


def swings(k, c, S):
    """seats hung on ropes along the counter, instead of stools"""
    from beach import near
    for (a, b, w) in c.cs:
        n = max(1, int((b - a) / 1.55))
        ww = (b - a) / n
        for i in range(n):
            for t, on in ((0.05, True), (ww / 2, i < n - 1)):
                if on:
                    u, v = a + ww * (i + 0.5) + t, w - 0.275 - 0.4
                    near("stool_swing", c.f, (u, v, 0.0))
                    for s in (-0.21, 0.21):
                        k.rope((u + s, v, 0.72), (u + s * 0.86, v, c.top(u, v)), 0.011, 0.0)
                        k.lash((u + s, v, 0.76), (0, 0, 1), 0.012, 0.05)


def taps(k, c, S, kind="brass"):
    """draught beer: this bar's counters have taps of this metal, where the goods leave them a place of their own
    (pipeline/accra_pipeline/beach.py GROUP "p", set there by bar_styles.counter_signs)"""
    for x in (S.cur or {}).get("counters", ()):
        if any(abs((a + b) / 2 - x["at"][0]) < 0.05 for (a, b, w) in c.cs):
            x["taps"] = kind
