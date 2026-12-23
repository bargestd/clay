"""What each of the 53 beach bars has (Kobina, 22 Dec 2026: "they all look alike and lack character"): LOOKS[<its id>] names
a counter, a back bar, lamps, seats, the walls about it, its floor, posts, what hangs over it and stands by it, from
blender/lib/bar_looks.py and bar_parts.py, so that no two bars side by side share a style. blender/lib/beach.py reads it.

A look: counter=(function, its options), back=(function, options), room=<a function (kit, the room, site)>, lamp= the lamps'
kind, over= the kind hung over the counter, base= the paint under the bar's whole back wall, floor=, posts=. R(...) makes a
room from options; T_... are things in it."""
import json
import math
from pathlib import Path

import accra as A

import bar_looks as B
import bar_parts as P
from bar_looks import (BRASS, CHROME, DARK, IRON, LIT, STEEL, WHITE_LIT, bead_curtain, bunting, crates, curtain, door_frame, drum, enamel, floats, frame_pic, hand_wash, lifebuoy,
                       metal, paddle, speaker, stools, wash)
from bar_parts import Q, wq
from barkit import AS_IS, LAY, PIC, Kit, Mat, look, shade

UNIT4 = ((0, 0), (1, 0), (1, 1), (0, 1))
RGG = ("#b5271e", "#d79a1c", "#1f7344")
VIOLET = Mat("lamp", "#a86bff", 0.4, 0.0, None)


# ---------------------------------------------------------------------------------------------------- outside, by the sides
def tarp(k, f, u, v0, v1, z0, z1, cs=("#2f8f68", "#efe7d4"), w=0.33, beam=None, out=1):
    """a striped canvas let down over a bar's open side (the plane at `u`, from v0 to v1): in folds, laced along its top to a
    rope under the beam, a cane in its hem, tied down at its corners; `out` the side the wind fills it to"""
    k.f = f
    n = max(3, round((v1 - v0) / w)) | 1
    m_ = 5 if not k.low else 1
    sub = 3 if not k.low else 1
    L, H = v1 - v0, z1 - z0

    def at(s, t):                                             # s along it, t up it
        belly = 0.10 * math.sin(math.pi * min(1.0, t * 1.15)) * math.sin(math.pi * s) ** 0.7
        fold = (0.022 * math.sin(s * L * 5.1 + 0.8) + 0.012 * math.sin(s * L * 11.3 + t * 1.7)) * (0.35 + 0.65 * (1 - t))
        lift = 0.035 * (1 - math.cos(2 * math.pi * s * round(L / 0.62))) * 0.5 if t > 0.99 else 0.0      # (it hangs from its eyelets)
        return (u + out * (belly + (fold if not k.low else 0.0)), v0 + L * s, z0 + H * t - lift)
    for i in range(n):
        m = A.op("render", cs[i % len(cs)], 0.92, 0.0, 0.16)
        for a in range(sub):
            s0, s1 = (i + a / sub) / n, (i + (a + 1) / sub) / n
            for j in range(m_):
                t0, t1 = j / m_, (j + 1) / m_
                q = [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]
                back = [(x - out * 0.004, y, z) for x, y, z in q[::-1]]
                if out < 0:
                    q, back = q[::-1], back[::-1]
                k.quad([k.P(*p) for p in q], UNIT4, m, True)
                k.quad([k.P(*p) for p in back], UNIT4, m, True)
    if k.low:
        return
    k.pole((u, v0 - 0.12, z0), (u, v1 + 0.12, z0), 0.024, None, "bamboo")
    beam = z1 + 0.2 if beam is None else beam
    e = round(L / 0.62)
    for i in range(e):                                        # the lacing: down to an eyelet, up to the next
        y = v0 + L * (i + 0.5) / e
        for d in (-1, 1):
            k.tube([k.P(u, y, z1 - 0.045), k.P(u, y + d * L / e * 0.5, beam)], 0.005, "odds", "#c2ab80", 1, seg=4)
    k.rope((u, v0 - 0.05, beam), (u, v1 + 0.05, beam), 0.009)
    for y, d in ((v0, -1), (v1, 1)):
        k.rope((u, y + d * 0.1, z0), (u - out * 0.05, y + d * 0.22, max(0.08, z0 - 0.5)), 0.007)


# ---------------------------------------------------------------------------------------------------- walls
def paint(c, r=0.8, w=0.12):
    return A.op("render", c, r, 0.0, w)


def backing(k, c, colour):
    """the bar's whole back wall in one paint, under everything: no other colour shows between two claddings"""
    v, m = c.vb - 0.0765, paint(colour)
    a, b = c.u0 + 0.01, c.u1 - 0.01
    if c.door:
        d0, d1 = c.door
        wq(k, a, d0, v, 0.0, c.h, m); wq(k, d1, b, v, 0.0, c.h, m); wq(k, d0, d1, v, 2.05, c.h, m)
    else:
        wq(k, a, b, v, 0.0, c.h, m)
    # and on up to the roof: over the wall one looked into the kitchen's bare plaster
    n = 1 if c.top(0, c.vb) - c.h < 0.05 else max(1, round((b - a) / 0.6))
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        hp, hq = max(c.h, c.top(p, c.vb) - 0.02), max(c.h, c.top(q, c.vb) - 0.02)
        if max(hp, hq) - c.h > 0.02:
            Q(k, [(p, v, c.h), (q, v, c.h), (q, v, hq), (p, v, hp)], m)


def gable(k, c, v, spec):
    """the wall's own boards, mats or sheets on up to the roof, over the bottles and the door (paint is `backing`'s)"""
    if spec[0] not in ("boards", "sheet", "zinc") or k.low:
        return
    a, b = c.u0 + 0.01, c.u1 - 0.01
    n = max(1, round((b - a) / (0.32 if spec[0] == "boards" else 0.9)))
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        hp, hq = c.top(p, c.vb) - 0.01, c.top(q, c.vb) - 0.01
        lo, hi = min(hp, hq), max(hp, hq)
        if hi - c.h < 0.04:
            continue
        if spec[0] == "boards":
            clad(k, p, q, v, c.h, max(c.h + 0.03, lo), ("boards", dict(spec[1], upright=True)))
        elif spec[0] == "sheet":
            k.sheet((p, v - 0.004, c.h), (q, v - 0.004, c.h), (q, v - 0.004, max(hq, c.h + 0.01)), (p, v - 0.004, max(hp, c.h + 0.01)), spec[1], None, spec[2] if len(spec) > 2 else None)
        elif lo - c.h > 0.03:
            clad(k, p, q, v, c.h, lo, spec)
    # (a batten or a cane where the two meet)
    if spec[0] == "sheet":
        k.pole((a, v - 0.03, c.h), (b, v - 0.03, c.h), 0.026, None, tint=spec[3] if len(spec) > 3 else None)
    else:
        k.board((a, v - 0.05, c.h), (b, v - 0.05, c.h), (0, -1, 0), 0.07, 0.026, "pale", "#a08058", None, 0.004)


def plain_tint(lay):
    """a layer's own colour, for a flat piece beside it"""
    return {"boat": "#5c4a3a", "grey": "#6b6862", "teak": "#7a4e30", "pale": "#b8955f", "bamboo": "#a98a5c", "peel": "#b9b2a4"}.get(lay, "#7d6a52")


def clad(k, a, b, v, z0, z1, spec):
    """a piece of wall a..b, z0..z1 at v, seen from -v, finished one way"""
    if b - a < 0.02 or z1 - z0 < 0.02:
        return
    kind, q = spec[0], spec[1:]
    if kind == "paint":
        wq(k, a, b, v, z0, z1, paint(*q))
    elif kind == "boards":
        o = dict(lay="grey", w=0.15, upright=True, tint=None, pick=None, tints=None)
        o.update(q[0])
        k.wall_boards(a, b, v - 0.022, z0, z1, o["lay"], o["w"] if not k.low else 0.5, 0.02, o["tint"], o["pick"], upright=o["upright"], tints=o["tints"], ch=0.003)
    elif kind == "sheet":
        k.sheet((a, v - 0.004, z0), (b, v - 0.004, z0), (b, v - 0.004, z1), (a, v - 0.004, z1), q[0], None, q[1] if len(q) > 1 else None)
        n = max(1, round((b - a) / 0.9))
        for i in range(n + 1):
            u = a + 0.02 + (b - a - 0.04) * i / n
            k.pole((u, v - 0.022, z0), (u, v - 0.022, z1), 0.02, None, tint=q[2] if len(q) > 2 else None)
    elif kind == "tiles":
        k.tiles(a, b, z0, z1, v - 0.003, q[0], (q[1] if len(q) > 1 else 0.2) if not k.low else 0.4)
    elif kind == "checks":
        s = (q[2] if len(q) > 2 else 0.2) * (1 if not k.low else 2)
        n, m = max(1, round((b - a) / s)), max(1, round((z1 - z0) / s))
        ms = [look("stone", q[0], 0.2), look("stone", q[1], 0.2)]
        for i in range(n):
            for j in range(m):
                x0, x1, y0, y1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n, z0 + (z1 - z0) * j / m, z0 + (z1 - z0) * (j + 1) / m
                Q(k, [(x0, v - 0.003, y0), (x1, v - 0.003, y0), (x1, v - 0.003, y1), (x0, v - 0.003, y1)], ms[(i + j) % 2], P.slab_uv(k, "white", [(0, 0), (s, 0), (s, s), (0, s)]))
    elif kind == "stripes":
        n = max(1, round((b - a) / (q[1] if len(q) > 1 else 0.25)))
        for i in range(n):
            wq(k, a + (b - a) * i / n, a + (b - a) * (i + 1) / n, v, z0, z1, paint(q[0][i % len(q[0])]))
    elif kind == "bands":                                     # (colour, how much of it) from below
        t, z = sum(w for _, w in q[0]), z0
        for c, w in q[0]:
            e = z + (z1 - z0) * w / t
            wq(k, a, b, v, z, e, paint(c)); z = e
    elif kind == "zinc":
        P.corrugated(k, (a, v - 0.002, z0), (b, v - 0.002, z0), (0, 0, z1 - z0), 0.018, look("rust", q[0]), 0.09)
    elif kind == "crazy":
        P.crazy(k, a, b, z0, z1, v - 0.002, **(q[0] if q else {}))
    elif kind == "flutes":
        P.flutes(k, [(a, v - 0.004), (b, v - 0.004)], z0, z1, wash(q[0], 0.62, 0.05), q[1] if len(q) > 1 else 0.07)
    elif kind == "mural":
        for nm in q[0:1]:
            if nm in PIC:
                w = PIC[nm]["w"] * (z1 - z0) / PIC[nm]["h"]
                f = min(1.0, (b - a) / w)
                o = (1 - f) * k.rnd.random()
                k.pic(nm, ((a + b) / 2, v - 0.002, (z0 + z1) / 2), b - a, z1 - z0, crop=(o, o + f, 0, 1))


def hang(k, a, b, v, names, z=1.66, frames=(DARK,), gap=0.16):
    """pictures side by side on a wall, as many as it holds, one over the other where two are given together; returns what is
    left of the list"""
    names = list(names)
    size = lambda n: (PIC[n]["w"], PIC[n]["h"]) if n in PIC else (0.6, 0.6)
    row, w = [], 0.0
    while names:
        col = names[0] if isinstance(names[0], tuple) else (names[0],)
        cw = max(size(n)[0] for n in col)
        if w + cw + gap > b - a - 0.06:
            break
        row.append((col, cw)); w += cw + gap; names.pop(0)
    if not row:
        return names
    at = (a + b) / 2 - (w - gap) / 2
    for i, (col, cw) in enumerate(row):
        hs = [size(n)[1] for n in col]
        top = z + (sum(hs) + 0.1 * (len(hs) - 1)) / 2
        for n, h in zip(col, hs):
            tin = n.startswith(("tin-", "sign-", "head-", "clock", "dartboard", "flag", "sticker"))
            if tin:
                k.pic(n, (at + cw / 2, v - 0.012, top - h / 2))
            else:
                frame_pic(k, n, (at + cw / 2, v - 0.006, top - h / 2), m=frames[i % len(frames)], t=0.022)
            top -= h + 0.1
        at += cw + gap
    return names


def R(wall=("paint", "#efe6d2"), dado=None, dh=1.0, trim=None, door=("teak", 1, "#8a5d3f"), cloth=None, pics=(), frames=(DARK,), seats=None, things=(), kitchen=True):
    """a bar's room from options: its wall above and below (trim between them), its kitchen's door and what hangs in it, what
    is on its walls, its seats, and things: functions, or (function, options)"""
    def room(k, c, S):
        v = c.vb - 0.079
        a0, b0 = c.u0 + 0.01, c.u1 - 0.01
        spans = [[a, b] for a, b in getattr(c, "clad", None) or c.free]      # (`clad`: the wall's stretches, where things hang on less)
        if spans:
            if abs(spans[0][0] - (c.u0 + 0.16)) < 0.02:
                spans[0][0] = a0
            if abs(spans[-1][1] - (c.u1 - 0.16)) < 0.02:
                spans[-1][1] = b0
        z = dh if dado else 0.0
        for a, b in spans:
            if dado:
                clad(k, a, b, v, 0.0, dh, dado)
            clad(k, a, b, v, z, c.h, wall)
            if trim and dado:
                if isinstance(trim, tuple):
                    k.board((a, v - 0.045, dh), (b, v - 0.045, dh), (0, -1, 0), 0.05, 0.045, *trim, 0.005)
                else:
                    k.box(a, b, v - 0.012, v, dh - 0.012, dh + 0.012, trim, "b")
        plain = wall if wall[0] in ("paint", "boards", "sheet", "zinc", "stripes") else ("paint", "#e8ddc6")
        if c.shelf:
            clad(k, c.shelf[0] - 0.02, c.shelf[1] + 0.02, v, 2.0, c.h, plain)
        if c.door:
            d0, d1 = c.door
            clad(k, d0, d1, v, 2.05, c.h, plain)
            if not cloth and door and not k.low:
                cafe_doors(k, d0, d1, v, *(door if door[0] != "bamboo" else ("teak", 1, "#7a5236")))
            if door:
                door_frame(k, d0, d1, v, lay=door[0], pick=door[1], tint=door[2])
            if cloth:
                if isinstance(cloth, str):
                    curtain(k, cloth, d0, d1, v - 0.03)
                else:
                    bead_curtain(k, d0, d1, v, 2.05, cloth)
            if kitchen and not k.low and c.h > 2.42 and "sign-kitchen" in PIC:
                k.pic("sign-kitchen", ((d0 + d1) / 2, v - 0.05, 2.26), min(0.9, d1 - d0))
        gable(k, c, v, wall)
        left = list(pics)
        for a, b in sorted(c.free, key=lambda r: r[0] - r[1]):
            if left and not k.low:
                left = hang(k, a, b, v - (0.024 if wall[0] in ("boards", "sheet", "zinc") else 0.0), left, frames=frames, z=1.72 if dado and dh > 0.95 else 1.62)
        for (a, b, w) in c.cs:
            if seats == "swing":
                pass
            elif seats:
                stools(k, seats, a, b, w, 0.0)
        if seats == "swing" and not k.low:
            P.swings(k, c, S)
        for t in things:
            fn, kw = t if isinstance(t, tuple) else (t, {})
            fn(k, c, S, **kw)
    room.things = [t[0] if isinstance(t, tuple) else t for t in things]
    return room


def cafe_doors(k, d0, d1, v, lay, pick, tint):
    """two half doors of slats in the kitchen's doorway, pushed open into it"""
    w = (d1 - d0) / 2 - 0.02
    for hinge, s, turn in ((d0 + 0.012, 1, 68), (d1 - 0.012, -1, 76)):
        c_, s_ = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        P_ = lambda x, z, o=0.0: (hinge + s * (x * c_ + o * s_), v + 0.13 + x * s_ - o * c_, z)
        n = (s * s_, -c_, 0)
        top = lambda x: 1.62 - 0.13 * (1 - x / w)
        for x in (0.035, w - 0.035):
            k.board(P_(x, 0.62), P_(x, top(x)), n, 0.07, 0.03, lay, tint, pick, 0.003)
        for z in (0.655, 1.1):
            k.board(P_(0.07, z), P_(w - 0.07, z), n, 0.07, 0.028, lay, tint, pick, 0.003)
        k.board(P_(0.0, top(0) - 0.02), P_(w, top(w) - 0.02), n, 0.075, 0.034, lay, tint, pick, 0.003)
        m = 5
        for z0, z1 in ((0.69, 1.065), (1.135, top(0) - 0.06)):
            for i in range(m):
                z = z0 + (z1 - z0) * (i + 0.5) / m
                a, b, c, d = P_(0.07, z - 0.032, 0.008), P_(w - 0.07, z - 0.032, 0.008), P_(w - 0.07, z + 0.03, -0.022), P_(0.07, z + 0.03, -0.022)
                m_ = look(lay, shade(tint or AS_IS, 0.92 + 0.12 * (i % 2)))
                s0, s1 = k.strip(lay, 0.07, pick)
                uv = [(s0, 0.1 * i), (s0, 0.1 * i + 0.4), (s1, 0.1 * i + 0.4), (s1, 0.1 * i)]
                k.quad([k.P(*p) for p in ((a, b, c, d) if s > 0 else (b, a, d, c))], uv, m_)
                k.quad([k.P(*p) for p in ((b, a, d, c) if s > 0 else (a, b, c, d))], uv, m_)


# ---------------------------------------------------------------------------------------------------- the kitchen, and the bar's outside
def wall_rects(a, b, h, holes):
    """a wall a..b, 0..h as rectangles round its openings [(from, to, sill, head)]"""
    out, at = [], a
    for p, q, lo, hi in sorted(holes):
        out += [(at, p, 0.0, h), (p, q, 0.0, lo), (p, q, hi, h)]
        at = q
    return [r for r in out + [(at, b, 0.0, h)] if r[1] - r[0] > 0.01 and r[3] - r[2] > 0.01]


def two_tone(k, face, flip, a, b, h, holes, bands):
    """a wall's face in bands of paint from the floor up, bands = [(height, colour)]; face(x, z) a point of it, x running to
    the right as one looks at it (flip where it runs to the left)"""
    for p, q, z0, z1 in wall_rects(a, b, h, holes):
        at = 0.0
        for top, m in bands:
            lo, hi = max(at, z0), min(top, z1)
            at = top
            if m is not None and hi - lo > 0.004:
                g = [face(p, lo), face(q, lo), face(q, hi), face(p, hi)]
                Q(k, g[::-1] if flip else g, m)


def kitchen_in(k, c, spec):
    """the kitchen's walls inside: gloss to the elbow, a line, the room's paint over it"""
    if k.low or not c.door:
        return
    lo, line, up = spec
    B_ = [(1.32, enamel(lo, 0.35)), (1.36, enamel(line, 0.4)), (9.0, paint(up, 0.8, 0.1))]
    i, o = 0.157, 0.0
    v0, v1 = c.vb + 0.082, c.v1 - i
    two_tone(k, lambda x, z: (x, v1, z), False, c.u0 + 0.15, c.u1 - 0.15, c.h, c.back_holes, B_)
    two_tone(k, lambda x, z: (x, v0, z), True, c.u0 + 0.15, c.u1 - 0.15, c.h, [(c.door[0], c.door[1], 0.0, 2.05)], B_)
    side = [c.hole] if c.hole else []
    two_tone(k, lambda x, z: (c.u0 + i, x, z), False, v0, v1, c.h, side, B_)
    two_tone(k, lambda x, z: (c.u1 - i, x, z), True, v0, v1, c.h, side, B_)


def kitchen_fit(k, c, S, spec):
    """the kitchen's fittings: a cement floor; along the wall it shares with the bar a masonry worktop with its sink, tiles
    over it, shelves of pots and plates, cans, basins and rice under it (the stove, the cook and the stores stand along the
    far wall: pipeline/accra_pipeline/beach.py)"""
    if k.low or not c.door:
        return
    B.lay_floor(k, slabs("cement", "#a79e90", cell=1.2, rough=0.62), c.u0 + 0.16, c.u1 - 0.16, c.vb + 0.09, c.v1 - 0.16, 0.0)
    d0, d1 = c.door
    left = d0 - c.u0 > c.u1 - d1
    a, b = (c.u0 + 0.17, d0 - 0.2) if left else (d1 + 0.2, c.u1 - 0.17)
    if b - a < 1.6 or c.v1 - c.vb < 2.9:
        return
    if b - a > 4.6:
        a, b = (b - 4.6, b) if left else (a, a + 4.6)
    rnd = k.rnd
    v, D = c.vb + 0.086, 0.6
    n = max(1, round((b - a) / 1.15))
    at = [a + 0.05 + (b - a - 0.1) * i / n for i in range(n + 1)]
    m = enamel(spec[0], 0.45)
    for u in at:
        k.box(u - 0.05, u + 0.05, v, v + D - 0.05, 0.0, 0.84, m, "fd")
    k.slab_box(a, b, v, v + D, 0.84, 0.895, "terrazzo" if rnd.random() < 0.5 else "cement", "#cfc7b8", 0.006, 0.6)
    k.tiles(a, b, 0.9, 1.3, v + 0.004, rnd.choice(("cement-1", "cement-2", "cement-3", "cement-4")), n=(0, 1, 0), rough=0.25)
    # the sink on it, its tap out of the wall
    su = at[0] + (at[-1] - at[0]) * 0.3
    for g in ((su - 0.42, su + 0.42, v + 0.05, v + 0.066), (su - 0.42, su + 0.42, v + 0.504, v + 0.52), (su - 0.42, su - 0.404, v + 0.066, v + 0.504), (su + 0.404, su + 0.42, v + 0.066, v + 0.504), (su - 0.008, su + 0.008, v + 0.066, v + 0.504)):
        k.box(*g, 0.895, 1.02, B.STEEL, "d")
    Q(k, [(su - 0.41, v + 0.06, 0.9), (su + 0.41, v + 0.06, 0.9), (su + 0.41, v + 0.51, 0.9), (su - 0.41, v + 0.51, 0.9)], metal("#7d8284", 0.35, 0.8))
    k.tube([k.P(su, v, 1.2), k.P(su, v + 0.2, 1.21), k.P(su, v + 0.24, 1.14)], 0.012, CHROME, seg=6)
    # two boards of pots over it, pans on hooks under the lower
    for z, d, what in ((1.5, 0.27, ("pot", "plates", "plates", "pot", "basin")), (1.86, 0.27, ("pot", "basin", "pot", "pot", "plates"))):
        k.board((a, v + d / 2, z), (b, v + d / 2, z), (0, 0, 1), d, 0.028, "pale", "#b99a72", None, 0.003)
        for u in at:
            k.board((u, v + 0.012, z - 0.2), (u, v + 0.012, z - 0.03), (0, 1, 0), 0.035, 0.02, "pale", "#8f7250", None, 0.0)
            k.board((u, v + 0.02, z - 0.18), (u, v + d - 0.03, z - 0.035), (0, 0, -1), 0.03, 0.02, "pale", "#8f7250", None, 0.0)
        u, j = a + 0.24, rnd.randrange(5)
        while u < b - 0.18:
            K_near(S, what[j % 5], c.f, (u, v + 0.14, z), (rnd.uniform(0.84, 1.04),) * 3, rnd.uniform(0, 6))
            u += rnd.uniform(0.38, 0.56)
            j += 1
    for i in range(int((b - su - 0.7) / 0.34)):
        K_near(S, "pan", c.f, (su + 0.62 + 0.34 * i, v + 0.03, 1.44), (rnd.uniform(0.8, 1.1),) * 3, math.pi)
    # what stands under it
    kinds = ["jerry", "jerry", "sack", "basin", "sack", "gas_red", "jerry", "sack"]
    rnd.shuffle(kinds)
    for i, (p, q) in enumerate(zip(at, at[1:])):
        w = q - p
        for j in range(2):
            kind = kinds[(2 * i + j) % len(kinds)]
            x = p + w * (0.29 + 0.42 * j)
            if kind == "sack":                                # (lying down, one on the other, their ends to the room)
                for z in (0.0, 0.142):
                    K_near(S, kind, c.f, (x, v + 0.31 + rnd.uniform(-0.02, 0.02), z), (0.94, 0.96, 1), math.pi / 2 + rnd.uniform(-0.06, 0.06))
                continue
            K_near(S, kind, c.f, (x, v + 0.3, 0.0), (1, 1, 1), math.pi + rnd.uniform(-0.3, 0.3))


def K_near(S, kind, f, p, scale=(1, 1, 1), turn=0.0):
    from beach import near
    near(kind, f, p, None, scale, turn)


def outside(k, c, S, low=None, line=None, up=None, pics=(), door=("peel", None, "#5b6d72"), name=None, big=None, high=1.0, gas=True):
    """what one sees of a bar from the road, the car park and next door: its foot in a second paint, bars on its windows,
    the kitchen's back door, its name again, painted advertisements, the gas, the meter"""
    from beach import near
    v, e = c.v1, 0.004
    side = [c.hole] if c.hole else []
    if low:
        B_ = [(high, paint(low, 0.7, 0.35)), (high + 0.05, paint(line, 0.7, 0.2))] + ([(9.0, paint(up, 0.8, 0.3))] if up else [])
        two_tone(k, lambda x, z: (x, v + e, z), True, c.u0, c.u1, c.h, c.back_holes, B_)
        two_tone(k, lambda x, z: (c.u0 - e, x, z), True, c.vb - 0.075, v, c.h, side, B_)
        two_tone(k, lambda x, z: (c.u1 + e, x, z), False, c.vb - 0.075, v, c.h, side, B_)
    if k.low:
        return
    for h in c.back_holes:                                    # welded bars on the windows
        near("grille", c.f, ((h[0] + h[1]) / 2, v + 0.045, (h[2] + h[3]) / 2), scale=((h[1] - h[0]) / 1.0, 1, (h[3] - h[2]) / 0.8), turn=math.pi)
    for h in side:
        near("grille", c.f, (c.u0 - 0.045, (h[0] + h[1]) / 2, (h[2] + h[3]) / 2), scale=((h[1] - h[0]) / 1.0, 1, (h[3] - h[2]) / 0.8), turn=-math.pi / 2)
        near("grille", c.f, (c.u1 + 0.045, (h[0] + h[1]) / 2, (h[2] + h[3]) / 2), scale=((h[1] - h[0]) / 1.0, 1, (h[3] - h[2]) / 0.8), turn=math.pi / 2)
    # the free stretches of the back wall, widest first
    at, free = c.u0 + 0.12, []
    for h in sorted(c.back_holes) + [(c.u1 - 0.12, c.u1, 0, 0)]:
        free.append([at, h[0] - 0.14]); at = h[1] + 0.14
    free.sort(key=lambda r: r[0] - r[1])
    r_door = None
    if door and free:
        r = min((q for q in free if q[1] - q[0] > 1.15), key=lambda q: q[1] - q[0], default=None)
        if r:                                                 # (the door at the wall's outer end of it)
            u = r[0] + 0.52 if r[0] - c.u0 < c.u1 - r[1] else r[1] - 0.52
            r_door = u
            k.wall_boards(u - 0.43, u + 0.43, v + 0.034, 0.0, 2.02, door[0], 0.145, 0.03, door[2], door[1], n=(0, 1, 0))
            for a, b in (((u - 0.475, 0.0), (u - 0.475, 2.11)), ((u + 0.475, 0.0), (u + 0.475, 2.11)), ((u - 0.43, 2.065), (u + 0.43, 2.065))):
                k.board((a[0], v + 0.045, a[1]), (b[0], v + 0.045, b[1]), (0, 1, 0), 0.09, 0.045, "pale", "#8f7250", None, 0.004)
            for z in (0.45, 1.6):
                k.board((u - 0.42, v + 0.052, z), (u + 0.42, v + 0.052, z), (0, 1, 0), 0.1, 0.018, door[0], door[2], door[1], 0.003)
            k.lathe((u + 0.33, v + 0.055, 1.02), [(0.012, 0.0), (0.012, 0.03), (0.028, 0.036), (0.02, 0.055), (0.0, 0.058)], STEEL, 8, axis=(0, 1, 0))
            if r[0] - c.u0 < c.u1 - r[1]:
                r[0] = u + 0.65
            else:
                r[1] = u - 0.65
            free.sort(key=lambda r: r[0] - r[1])
    if big and big in PIC and free:                           # painted on the wall itself
        a, b = free[0]
        w = min(b - a - 0.1, PIC[big]["w"] * 1.5, (c.h - high - 0.2) * PIC[big]["w"] / PIC[big]["h"])
        k.pic(big, ((a + b) / 2, v + 0.009, high + 0.07 + (c.h - high) / 2 - 0.02), w, None, (-1, 0, 0), rough=0.8)
    elif name and free:
        a, b = free[0]
        w = min(b - a - 0.2, 3.0)
        if w > 1.2:
            w, h = name_size(name, w)
            u, z = (a + b) / 2, min(c.h - h / 2 - 0.1, 1.95)
            k.box(u - w / 2, u + w / 2, v + 0.004, v + 0.03, z - h / 2, z + h / 2, look("teak", "#4b2c1c"), "f", 0.0)
            k.pic(name, (u, v + 0.0315, z), w, h, (-1, 0, 0), rough=0.75)
    # posters and tins by the corner one comes round
    for s, u in ((-1, c.u0), (1, c.u1)):
        a, b = c.vb + 0.1, (c.hole[0] - 0.14 if c.hole else v - 0.15)
        for i, n in enumerate(pics[::2] if s < 0 else pics[1::2]):
            if n in PIC and b - a > min(0.72, PIC[n]["w"] + 0.08):
                w = min(PIC[n]["w"], b - a - 0.06)
                h = w * PIC[n]["h"] / PIC[n]["w"]
                k.pic(n, (u + s * 0.012, a + w / 2 + 0.03, 1.14 + h / 2), w, h, (0, s, 0), rough=0.7)
                a += w + 0.12
    u = c.u0 + 0.3 if (free and free[0][0] > (c.u0 + c.u1) / 2) else c.u1 - 0.3
    if not gas or c.h <= 2.2:
        return
    if gas:
        near("gas_" + ("red", "blue", "green", "yellow")[(len(S.bid) * 3 + ord(S.bid[0])) % 4], c.f, (u, v + 0.24, 0.0), turn=len(S.bid) * 0.7)
        near("meter", c.f, (u, v + 0.002, 1.55), turn=math.pi)
    # the empties, waiting for the lorry, by the other corner
    n = sum(ord(q) for q in S.bid) % 5
    if n and c.f.w > 5:
        u, s = (c.u1 - 0.3, -1) if u < (c.u0 + c.u1) / 2 else (c.u0 + 0.3, 1)
        for i in range(1 + n % 2):
            if any(h[0] - 0.7 < u + s * 0.44 * i < h[1] + 0.7 and h[2] < 1.0 for h in c.back_holes) or (r_door and abs(u + s * 0.44 * i - r_door) < 0.8):
                continue
            for j in range(1 + (n + i) % 3):
                near("crate_" + ("red", "blue", "gold", "green")[(n + i + j) % 4], c.f, (u + s * 0.44 * i, v + 0.24, 0.255 * j), turn=k.rnd.uniform(-0.1, 0.1))


# ---------------------------------------------------------------------------------------------------- the plain buildings about the bars
def plain_wall(k, f, axis, at, t, a, b, h, holes, foot=None, line="#efe6d2", up=None, high=0.9, door=("peel", None, "#3f6f86"), over=(), frame="#8f7250"):
    """a wall of a plain building (stores, changing rooms, a manager's house) from outside: its foot in a second paint, a line
    over it, its doors shut: nobody walks into an empty room. `at` its middle, outside the frame's middle; `over`: a sign for
    each door"""
    from beach import solid_face
    out = 1 if at > 0 else -1
    X = (lambda x, z, o=0.004: (x, at + out * (t / 2 + o), z)) if axis == "u" else (lambda x, z, o=0.004: (at + out * (t / 2 + o), x, z))
    flip = out > 0 if axis == "u" else out < 0
    n = (0, out, 0) if axis == "u" else (out, 0, 0)
    right = (-out, 0, 0) if axis == "u" else (0, out, 0)
    if foot:
        two_tone(k, lambda x, z: X(x, z), flip, a, b, h, holes, [(high, paint(foot, 0.7, 0.35)), (high + 0.05, paint(line, 0.7, 0.2))] + ([(99.0, paint(up, 0.8, 0.3))] if up else []))
    for i, (p, q, lo, hi) in enumerate(sorted(r for r in holes if r[2] < 0.3)):
        solid_face(f, [X(p, lo, -0.05), X(q, lo, -0.05), X(q, hi, -0.05), X(p, hi, -0.05)])
        if k.low:
            g = [X(p, lo, -0.05), X(q, lo, -0.05), X(q, hi, -0.05), X(p, hi, -0.05)]
            Q(k, g[::-1] if flip else g, look(door[0], door[2]))
            continue
        c, end = p + 0.012, q - 0.012
        while c < end - 0.01:                                 # the leaf's boards, two ledges on them, a handle, a hasp and its lock
            w = min(0.15, end - c)
            w = end - c if end - c - w < 0.06 else w
            k.board(X(c + w / 2, lo + 0.012, -0.045), X(c + w / 2, hi - 0.012, -0.045), n, w - 0.004, 0.03, door[0], door[2], door[1], 0.003)
            c += w
        for z in (lo + 0.42, hi - 0.42):
            k.board(X(p + 0.03, z, -0.026), X(q - 0.03, z, -0.026), n, 0.11, 0.018, door[0], door[2], door[1], 0.003)
        for g in ((X(p - 0.045, lo, 0.022), X(p - 0.045, hi + 0.09, 0.022)), (X(q + 0.045, lo, 0.022), X(q + 0.045, hi + 0.09, 0.022)), (X(p, hi + 0.045, 0.022), X(q, hi + 0.045, 0.022))):
            k.board(g[0], g[1], n, 0.09, 0.03, "pale", frame, None, 0.004)
        e = X(q - 0.1, lo + 1.02, -0.045)
        k.lathe(e, [(0.022, 0.0), (0.022, 0.004), (0.01, 0.006), (0.01, 0.03), (0.026, 0.036), (0.019, 0.054), (0.0, 0.057)], STEEL, 8, axis=n)
        k.board(X(q - 0.17, lo + 1.2, -0.034), X(q + 0.03, lo + 1.2, -0.034), n, 0.035, 0.008, "odds" if "odds" in LAY else "rust", None, None, 0.0)
        if over:
            nm = over[i % len(over)]
            if nm in PIC:
                w = min(0.86, PIC[nm]["w"])
                k.pic(nm, X((p + q) / 2, hi + 0.23, 0.01), w, None, right, rough=0.7)
    for r in holes:                                           # (bars on its windows)
        if r[2] >= 0.3 and not k.low and r[1] - r[0] > 0.4:
            K_near(None, "grille", f, X((r[0] + r[1]) / 2, (r[2] + r[3]) / 2, 0.04), ((r[1] - r[0]) / 1.0, 1, (r[3] - r[2]) / 0.8), math.atan2(n[0], -n[1]))


def hall_walls(S, f, vb, doors, bars, windows, kitchen=1):
    """the big hall's walls: along the back between its counters a gloss foot, a line, murals and advertisements, crates and
    kegs; the paint goes on round its two ends; and all of it from outside. vb the back wall's face; `doors` [(u0, u1)] in it,
    `bars` the back bars' [(u0, u1)], `windows` those of (the rear wall, the west end's)"""
    from beach import near
    k = S.kit
    k.f = f
    u0, u1, v0, v1 = f.u0, f.u1, f.v0, f.v1
    h, v = 3.6, vb - 0.005
    foot, line, line2, up = enamel("#1f5a7d", 0.36), paint("#f3ead4"), paint("#d8702a"), paint("#f0dfbd", 0.8, 0.15)
    B_ = [(1.12, foot), (1.17, line), (1.24, line2), (1.27, line), (9.0, up)]
    holes = [(a, b, 0.0, 2.1) for a, b in doors] + [(a, b, 0.0, 3.3) for a, b in bars]
    end = u1 - 9                                              # (past it the hall is open to the kitchen wall's end)
    two_tone(k, lambda x, z: (x, v, z), False, u0 + 0.2, end + 0.075, h, holes, B_)
    west, rear = windows
    two_tone(k, lambda x, z: (u0 + 0.204, x, z), False, v0 + 0.05, vb, h, [w for w in west if w[1] < vb], B_)
    two_tone(k, lambda x, z: (u1 - 0.204, x, z), True, v0 + 0.05, v1 - 0.2, h, [(-4, -1.6, 0.0, 2.6)], B_)
    two_tone(k, lambda x, z: (end + 0.08, x, z), False, vb + 0.0, v1 - 0.2, h, [], B_)
    two_tone(k, lambda x, z: (x, v1 - 0.204, z), False, end + 0.08, u1 - 0.2, h, [w for w in rear if w[0] > end], B_)
    # from outside: a navy foot, a line, the sheets' cream over it
    O_ = [(0.95, paint("#1f4a68", 0.7, 0.35)), (1.0, paint("#e9c04a", 0.7, 0.2))]
    e = 0.004
    two_tone(k, lambda x, z: (x, v1 + e, z), True, u0, u1, h, rear, O_)
    two_tone(k, lambda x, z: (u0 - e, x, z), True, v0, v1, h, west, O_)
    two_tone(k, lambda x, z: (u1 + e, x, z), False, v0, v1, h, [(-4, -1.6, 0.0, 2.6)], O_)
    piers = [(a[1] + 0.2, b[0] - 0.2) for a, b in zip(rear, rear[1:])]
    for i, (a, b) in enumerate(piers):
        nm = ("name-sea-breeze", "board-chale", "mural-sea", "board-happybrother")[i % 4]
        if nm not in PIC:
            continue
        w = min(b - a - 0.3, PIC[nm]["w"] * 1.45, 2.2 * PIC[nm]["w"] / PIC[nm]["h"])
        k.pic(nm, ((a + b) / 2, v1 + 0.012, 1.1 + max(0.55, w * PIC[nm]["h"] / PIC[nm]["w"] / 2) + 0.25), w, None, (-1, 0, 0), rough=0.8)
    if k.low:
        return
    for r in rear:
        near("grille", f, ((r[0] + r[1]) / 2, v1 + 0.045, (r[2] + r[3]) / 2), scale=((r[1] - r[0]) / 1.0, 1, (r[3] - r[2]) / 0.8), turn=math.pi)
    for i, (a, b) in enumerate(doors):
        door_frame(k, a, b, v, lay="teak", pick=1, tint="#7a4a2c")
        curtain(k, ("wax-2", "wax-4", "kente", "wax-1")[i % 4], a, b, v - 0.03)
        if i % 2 == 0 and "sign-kitchen" in PIC and i >= kitchen:
            k.pic("sign-kitchen", ((a + b) / 2, v - 0.05, 2.34), 0.9)
    # the free stretches, from the widest
    taken = sorted(list(doors) + list(bars))
    at, free = u0 + 0.35, []
    for a, b in taken + [(end, end)]:
        if a - at > 0.9:
            free.append((at + 0.16, a - 0.16))
        at = max(at, b)
    rnd = k.rnd
    sets = [("mural-sea", 4.7), ("mural-sunset", 4.4)]
    hung = [["poster-nights", "poster-happybrother", "poster-runners"], ["poster-meetme", "poster-rocktop"], ["poster-fire"]]
    for a, b in sorted(free, key=lambda r: r[0] - r[1]):
        m = (a + b) / 2
        if b - a > 3.4 and sets:                              # a mural, a painted plank off an old canoe over it
            nm, w = sets.pop(0)
            w = min(w, b - a - 0.1)
            hm = w * PIC[nm]["h"] / PIC[nm]["w"]
            k.pic(nm, (m, v - 0.004, 1.42 + hm / 2), w, None, rough=0.75)
            c = "canoe-1" if nm == "mural-sea" else "canoe-2"
            z = 1.42 + hm + 0.36
            k.box(m - w * 0.42, m + w * 0.42, v - 0.05, v - 0.012, z - 0.2, z + 0.2, look("teak", "#5b3a24"), "fb", 0.0)
            k.pic(c, (m, v - 0.0515, z), w * 0.84, 0.4, rough=0.7)
            # crates of empties under it, kegs beside them
            for i in range(3):
                x = a + 0.3 + 0.46 * i
                for j in range((5, 4, 2)[i]):
                    near("crate_" + ("red", "blue", "gold", "green")[(i + j) % 4], f, (x, v - 0.2, 0.255 * j), turn=rnd.uniform(-0.06, 0.06))
            for i in range(3):
                near("keg", f, (b - 0.3 - 0.44 * i, v - 0.24, 0.0), turn=i * 1.3)
        else:
            hang(k, a, b, v - 0.004, hung.pop(0) if hung else ["tin-kola"], z=1.98)
            if b - a > 2.2:
                drum(k, a + 0.35, v - 0.3, 0.0, 0.66, 0.18, "#7a2f22")


# ---------------------------------------------------------------------------------------------------- things in it
def corner(c, need=0.45):
    """the piece of free wall farthest from the kitchen's door: what stands there is in nobody's way"""
    m = (c.door[0] + c.door[1]) / 2 if c.door else 1e9
    q = [r for r in c.free if r[1] - r[0] >= need]
    return max(q, key=lambda r: abs((r[0] + r[1]) / 2 - m)) if q else None


def t_flags(k, c, S, colours=RGG, rows=3, sag=0.2):
    for i in range(rows):
        a = c.v0 + 0.35 + (c.vb - c.v0 - 0.7) * (i + 0.5) / rows
        bunting(k, (c.u0 + 0.15, a, c.h - 0.06), (c.u1 - 0.15, a, c.h - 0.06), colours, sag)


def t_drums(k, c, S, n=2, tints=("#8a5230", "#5f3a24", "#7a2f22")):
    q = corner(c, 0.45)
    if not q:
        return
    s = -1 if c.door and c.door[0] > q[0] else 1              # (from the wall's outer end in)
    for i in range(n):
        u = (q[0] + 0.24 + 0.36 * i) if s < 0 else (q[1] - 0.24 - 0.36 * i)
        if q[0] + 0.15 < u < q[1] - 0.15:
            drum(k, u, c.vb - 0.075 - 0.27 - 0.09 * (i % 2), 0.0, 0.62 - 0.09 * (i % 2), 0.17 - 0.02 * (i % 2), tints[i % 3])


def t_paddles(k, c, S, tints=("#c94a2c", "#2f7fa8"), z=(2.3, 0.85), nth=0):
    """crossed on the widest free stretch of the wall (or the `nth` after it)"""
    v = c.vb - 0.075
    for a, b in sorted(c.free, key=lambda r: r[0] - r[1])[nth:]:
        if b - a > 1.05:
            m = (a + b) / 2
            paddle(k, (m - 0.4, v - 0.06, z[0]), (m + 0.4, v - 0.06, z[1]), tint=tints[0])
            paddle(k, (m + 0.4, v - 0.085, z[0]), (m - 0.4, v - 0.085, z[1]), tint=tints[1])
            return


def t_buoy(k, c, S, at="counter", colours=("#d8412a", "#efe9da"), R_=0.3):
    if at == "counter":
        a, b, w = c.cs[0]
        lifebuoy(k, (a + (b - a) * 0.72, w - 0.275 - 0.055, 0.5), R_, 0.055, colours=colours)
    else:
        for a, b in sorted(c.free, key=lambda r: r[0] - r[1])[:1]:
            if b - a > 0.8:
                lifebuoy(k, ((a + b) / 2, c.vb - 0.12, 1.75), 0.34, 0.06, colours=colours)


def t_portholes(k, c, S, m=BRASS, every=1.35):
    """round brass windows along the counter's front"""
    for (a, b, w) in c.cs:
        n = max(1, round((b - a) / every))
        for i in range(n):
            u = a + (b - a) * (i + 0.5) / n
            vf = w - 0.275 - 0.05
            k.lathe((u, vf, 0.56), [(0.215, -0.02), (0.215, 0.008), (0.2, 0.018), (0.165, 0.018), (0.158, 0.004)], m, 20, axis=(0, -1, 0))
            k.lathe((u, vf, 0.56), [(0.158, 0.004), (0.08, 0.012), (0.0, 0.015)], Mat_glass(), 20, axis=(0, -1, 0))
            if not k.low:
                for j in range(8):
                    t = 2 * math.pi * j / 8
                    k.lathe((u + 0.19 * math.cos(t), vf - 0.018, 0.56 + 0.19 * math.sin(t)), [(0.011, 0.0), (0.009, 0.006), (0.0, 0.008)], m, 6, axis=(0, -1, 0))


def Mat_glass():
    from barkit import Mat
    return Mat("glassy", "#1d3a46", 0.05, 0.1, 0.0)


def t_speakers(k, c, S, stack=False):
    v = c.vb - 0.075
    zz = min(c.h - 0.55, 2.12)
    ends_ = [(c.u0 + 0.36, 1), (c.u1 - 0.36, -1)]
    for u, s in ends_:
        if not (c.door and c.door[0] - 0.1 < u < c.door[1] + 0.1):
            speaker(k, u, v - 0.2, zz, 0.3, 0.46, 0.27)
            for q in (-0.1, 0.1):
                k.box(u + q - 0.012, u + q + 0.012, v - 0.3, v - 0.02, zz - 0.02, zz, IRON, "")
    q = corner(c, 0.55)
    if stack and q:
        u = q[0] + 0.32 if not c.door or c.door[0] > q[0] else q[1] - 0.32
        speaker(k, u, v - 0.24, 0.0, 0.5, 0.86, 0.42); speaker(k, u, v - 0.24, 0.87, 0.5, 0.5, 0.42)


def t_dartboard(k, c, S):
    for a, b in sorted(c.free, key=lambda r: r[0] - r[1])[:1]:
        if b - a > 0.75:
            u, v = (a + b) / 2, c.vb - 0.085
            k.box(u - 0.31, u + 0.31, v - 0.035, v, 1.42, 2.04, look("teak", "#4b2c1c"), "b", 0.01)
            k.pic("dartboard", (u, v - 0.038, 1.73), 0.46)


def t_clock(k, c, S):
    u = (c.shelf[0] + c.shelf[1]) / 2 if c.shelf else 0.0
    z = min(c.h - 0.24, 2.42)
    if z > 2.3:
        k.lathe((u, c.vb - 0.082, z), [(0.2, 0.0), (0.2, 0.035), (0.176, 0.04), (0.176, 0.02), (0.0, 0.02)], enamel("#1d1d1f", 0.35), 20, axis=(0, -1, 0))
        k.pic("clock", (u, c.vb - 0.104, z), 0.35)


def t_tv(k, c, S, n=1, w=1.05, z=2.02, free=False):
    """a match on the screens"""
    if k.low:
        return
    v = c.vb - 0.09
    us = []
    if free:
        us = [(a + b) / 2 for a, b in c.free if b - a > w + 0.15][:n]
    elif c.shelf and c.h - 2.08 > w * 0.56 + 0.06:
        a, b = c.shelf
        us = [a + (b - a) * (i + 0.5) / n for i in range(n)]
        z = 2.1 + w * 0.29
    for i, u in enumerate(us):
        h = w * 0.5625
        k.box(u - w / 2 - 0.02, u + w / 2 + 0.02, v - 0.14, v - 0.09, z - h / 2 - 0.02, z + h / 2 + 0.02, wash("#121214", 0.35, 0.0), "", 0.006)
        k.box(u - 0.1, u + 0.1, v - 0.09, v, z - 0.1, z + 0.1, IRON, "fb")
        f = v - 0.1412
        nm = ("tv-match-1", "tv-match-2", "tv-music")[(i + (1 if free else 0)) % 3]
        if nm in PIC:
            k.pic(nm, (u, f, z), w, h, glow=0.55, rough=0.12)
        else:
            wq(k, u - w / 2, u + w / 2, f, z - h / 2, z + h / 2, wash("#08090b", 0.08, 0.0))


def t_wash(k, c, S, colour="#2f7dbb", side=-1):
    hand_wash(k, c.u0 + 0.42 if side < 0 else c.u1 - 0.42, c.v0 + 0.5, 0.0, colour)


def t_aboard(k, c, S, name="poster-happybrother", side=1, frame="#2b2320"):
    """a painted board on its legs by the way in"""
    if name not in PIC:
        return
    u, v = (c.u1 - 0.55 if side > 0 else c.u0 + 0.55), c.v0 + 0.62
    t = 0.17
    from mathutils import Vector
    for s in (-1, 1):
        R_ = (s * -1.0, 0, 0)
        R_ = (1, 0, 0) if s < 0 else (-1, 0, 0)
        up = Vector((0, -s * t, 1.0)).normalized()
        c_ = (u, v + s * (0.02 + t * 0.52), 0.58)
        k.pic(name, (c_[0], c_[1] + s * 0.004, c_[2]), 0.56, 0.84, R_, tuple(up), rough=0.8)
        k.board((u, c_[1], c_[2] - 0.55), (u, c_[1] - s * t * 1.03, c_[2] + 0.47), (0, s, t), 0.64, 0.018, "teak", frame, 1, 0.0, joint=False)


def t_surf(k, c, S, names=("surf-1", "surf-3")):
    """boards stood against the wall"""
    q = corner(c, 0.6)
    if not q:
        return
    for i, n in enumerate(names):
        u = q[0] + 0.35 + 0.56 * i
        if u < q[1] - 0.2:
            P.surfboard(k, (u, c.vb - 0.22, 1.02), (0.03 - 0.05 * i, 0.09, 1), (-1, 0, 0), 1.95, n)


def t_front_surf(k, c, S, name="surf-2"):
    """a board along the counter's front"""
    for (a, b, w) in c.cs[:1]:
        P.surfboard(k, ((a + b) / 2, w - 0.275 - 0.075, 0.6), (1, 0, 0.03), (-0.03, 0, 1), min(1.95, b - a - 0.3), name)


def store_fit(S, f, u0, u1, v0, v1, door):
    """a store room: a rack of crates and cans along its back wall, beer in stacks and kegs down one side, rice on a pallet,
    basins and gas by the way in (`door`, along v0)"""
    from beach import near
    import random
    k, rnd = S.kit, random.Random(len(S.bid) * 31 + 7)
    k.f = f
    if k.low:
        return
    # the rack: angle iron and boards, three high
    a, b = u0 + 0.3, u1 - 0.3
    n = max(2, round((b - a) / 1.6))
    at = [a + (b - a) * i / n for i in range(n + 1)]
    for u in at:
        for v in (v1 - 0.62, v1 - 0.12):
            k.box(u - 0.02, u + 0.02, v - 0.02, v + 0.02, 0.0, 2.05, IRON, "d")
    for z in (0.5, 1.15, 1.8):
        for v in (v1 - 0.5, v1 - 0.24):
            k.board((a - 0.05, v, z), (b + 0.05, v, z), (0, 0, 1), 0.24, 0.03, "pale", "#a98f68", None, 0.003, back=True)
    kinds = ("crate_red", "crate_blue", "jerry", "crate_gold", "basin", "pot", "crate_green", "sack")
    for i, z in enumerate((0.0, 0.515, 1.165, 1.815)):
        u, j = a + 0.3, rnd.randrange(8)
        while u < b - 0.25:
            kind = kinds[j % 8] if i else ("crate_red", "crate_blue", "gas_red", "crate_gold", "jerry", "gas_blue", "sack", "crate_green")[j % 8]
            if min(abs(u - q) for q in at) < 0.24:
                u += 0.1
                continue
            if kind == "sack":
                for m in range(3 if i in (0, 1, 2) else 1):
                    near(kind, f, (u, v1 - 0.37, z + 0.142 * m), turn=math.pi / 2 + math.pi * (m % 2) + rnd.uniform(-0.05, 0.05))
                u += 0.52
                j += 1
                continue
            for m in range(2 if kind.startswith("crate") and i in (1, 2) else 1):
                near(kind, f, (u, v1 - 0.37, z + 0.255 * m), turn=math.pi + rnd.uniform(-0.08, 0.08))
            u += rnd.uniform(0.44, 0.62)
            j += 1
    # stacks of beer down the far side from the door, kegs before them
    far = u1 if door < (u0 + u1) / 2 else u0
    s = -1 if far == u1 else 1
    for row in range(2):
        v = v0 + 0.5
        while v < v1 - 1.2:
            for j in range(rnd.choice((3, 5, 6, 4))):
                near("crate_" + rnd.choice(("red", "red", "blue", "gold", "green")), f, (far + s * (0.32 + 0.34 * row), v, 0.255 * j), turn=math.pi / 2 + rnd.uniform(-0.05, 0.05))
            v += 0.46
    for i in range(5):
        near("keg", f, (far + s * (1.15 + 0.46 * (i % 3)), v0 + 0.55 + 0.46 * (i // 3), 0.0), turn=i)
    # rice, on a pallet
    mu, mv = (u0 + u1) / 2 - s * 0.8, (v0 + v1) / 2 + 0.1
    for i in range(5):
        k.board((mu - 0.6, mv - 0.48 + 0.24 * i, 0.12), (mu + 0.6, mv - 0.48 + 0.24 * i, 0.12), (0, 0, 1), 0.14, 0.022, "pale", "#b99a72", None, 0.003, back=True)
    for x in (-0.5, 0.0, 0.5):
        k.board((mu + x, mv - 0.55, 0.1), (mu + x, mv + 0.55, 0.1), (0, 0, 1), 0.09, 0.09, "pale", "#a08560", None, 0.003, back=True)
    for lay_ in range(5):
        s_ = -1 if lay_ % 2 else 1
        five = [(-0.41, -0.215 * s_, 1), (0.0, -0.215 * s_, 1), (0.41, -0.215 * s_, 1), (-0.31, 0.31 * s_, 0), (0.31, 0.31 * s_, 0)]
        for i, (x, y, up_) in enumerate(five if lay_ < 4 else [five[0], five[3], five[1]]):
            near("sack", f, (mu + x + rnd.uniform(-0.012, 0.012), mv + y + rnd.uniform(-0.012, 0.012), 0.12 + 0.142 * lay_), turn=math.pi / 2 * up_ + math.pi * rnd.randrange(2) + rnd.uniform(-0.05, 0.05))


def t_crates(k, c, S, high=(4, 3), colours=("red", "blue", "gold")):
    q = corner(c, 0.5)
    if q and not k.low:
        from beach import near
        for i, h in enumerate(high):
            u = q[0] + 0.24 + 0.43 * i
            if u < q[1] - 0.18:
                for j in range(h):
                    near("crate_" + colours[(i + j * 2) % len(colours)], c.f, (u, c.vb - 0.29, 0.255 * j), turn=k.rnd.uniform(-0.05, 0.05))


def t_flag(k, c, S):
    for a, b in sorted(c.free, key=lambda r: r[0] - r[1])[:1]:
        if b - a > 1.0:
            k.pic("flag-ghana", ((a + b) / 2, c.vb - 0.11, 1.8), min(1.2, b - a - 0.1), bow=lambda s, t, n: n * (0.018 * math.sin(s * 9 + t * 2)), div=8)


def t_net(k, c, S, z=None):
    """a fishing net slung under the roof over the counter's front, floats along its foot"""
    from mathutils import Vector
    for (a, b, w) in c.cs:
        z1, z0 = min(c.h - 0.2, 2.75), 2.2
        nn = max(1, round((b - a) / 1.7))
        for i in range(nn):
            p, q = a + (b - a) * i / nn, a + (b - a) * (i + 1) / nn
            sag = lambda s, t, n: Vector((0, 0, -0.17 * 4 * s * (1 - s) * (1 - t * 0.55)))
            k.sheet((p, w - 0.62, z0 + 0.12), (q, w - 0.62, z0 + 0.12), (q, w - 0.5, z1), (p, w - 0.5, z1), "odds", 3, "#dccaa0", div=9, bow=sag, big=3.0 if k.low else 1.9)
            floats(k, [(p + (q - p) * t, w - 0.625, z0 + 0.12 - 0.17 * 4 * t * (1 - t)) for t in (0.08, 0.5, 0.92)])
            k.rope((p, w - 0.62, z0 + 0.12), (q, w - 0.62, z0 + 0.12), 0.007, 0.17, 10)


def t_neon(k, c, S, text="AKWAABA", colour="#ff5fa8", h=0.22, ring=None, back="#17171a", z=1.95):
    """on the widest free wall; where there is none, over the counter on two chains"""
    wall = [r for r in sorted(c.free, key=lambda r: r[0] - r[1]) if r[1] - r[0] > len(text) * h * 0.78 + 0.3]
    over = 2.19 + 0.85 * h                                    # (over the posters that hang there, where the wall is high enough)
    if wall and (c.h > over + 0.85 * h + 0.03 or c.h <= 2.62):
        P.neon(k, text, ((wall[0][0] + wall[0][1]) / 2, c.vb - 0.1, over if c.h > 2.62 else z), h, colour, back, ring)
    elif c.h > 2.62:
        a, b, w = c.cs[0]
        u, zz = (a + b) / 2, min(c.h - 0.02, 2.95) - h * 0.95
        P.neon(k, text, (u, w - 0.36, zz), h, colour, back or "#17171a", ring)
        for s in (-1, 1):
            k.tube([k.P(u + s * 0.3, w - 0.35, zz + h * 0.8), k.P(u + s * 0.3, w - 0.35, c.top(u, w - 0.35))], 0.005, IRON, seg=4)


def t_tins(k, c, S, names=("tin-chale", "tin-kola", "tin-osu", "tin-citro", "tin-labadi", "tin-harmattan"), z=None):
    """tin signs in a row above the back bar"""
    if not c.shelf or k.low:
        return
    a, b = c.shelf
    z = z or (2.1 + min(c.h, 2.75)) / 2
    if c.h < 2.55:
        return
    s = min(1.0, (min(c.h, 2.75) - 2.14) / 0.4)
    at, i = a + 0.05, 0
    while names[i % len(names)] in PIC:
        n = names[i % len(names)]
        w = PIC[n]["w"] * s
        if at + w > b:
            break
        k.pic(n, (at + w / 2, c.vb - 0.1, z + 0.012 * (i % 3 - 1)), w)
        at += w + 0.1; i += 1


# ---------------------------------------------------------------------------------------------------- posts
HALF = {"cane": 0.07, "timber": 0.09, "white": 0.1, "green": 0.075, "black": 0.2, "orange": 0.08, "conc": 0.14, "steel": 0.06}
ROUND = ("cane", "timber")


def dress(k, posts, spec):
    """the posts round the bar dressed: bands of paint, rope wound round, boards nailed on, tiles, canes, a barber's stripe"""
    kind, q = spec[0], (spec[1] if len(spec) > 1 else {})
    for (f, u, v, z0, z1, pk) in posts:
        if pk not in HALF or z1 - z0 < 1.6:
            continue
        k.f = f
        r, rnd = HALF[pk], pk in ROUND
        e = r + 0.004

        def ring(a, b, m, o=0.0):
            if rnd:
                k.lathe((u, v, a), [(e + o, 0.0), (e + o, b - a)], m, 12)
                if o > 0.004:
                    for zz, s in ((a, -1), (b, 1)):
                        k.lathe((u, v, zz), [(e + o, 0.0), (r * 0.9, 0.0)] if s > 0 else [(r * 0.9, 0.0), (e + o, 0.0)], m, 12)
            else:
                k.box(u - e - o, u + e + o, v - e - o, v + e + o, a, b, m, "td" if o < 0.005 else "", 0.0)
        if kind == "bands":
            at, w = z0 + q.get("z", 1.1), q.get("w", 0.13)
            for c in q.get("colours", RGG):
                ring(at, at + w, enamel(c, 0.5)); at += w
        elif kind == "foot":                                  # painted to the hip, a line over it
            ring(z0, z0 + q.get("h", 0.95), enamel(q["c"], 0.55))
            if q.get("line"):
                ring(z0 + q.get("h", 0.95), z0 + q.get("h", 0.95) + 0.045, enamel(q["line"], 0.5))
        elif kind == "rope":
            for zz, h in q.get("at", ((1.25, 0.42),)):
                if k.low:
                    ring(z0 + zz - h / 2, z0 + zz + h / 2, wash("#a8926a", 0.9, 0.0))
                    continue
                n = max(1, round(h / 0.05))
                for i in range(n):
                    k.lash((u, v, z0 + zz - h / 2 + h * (i + 0.5) / n), (0, 0, 1), r if rnd else r * 1.38, h / n * 0.98, q.get("tint", "#bfa676"))
        elif kind == "boards":
            h = min(z1 - 0.02, z0 + q.get("h", 9))
            for (dx, dy) in ((0, -1), (1, 0), (0, 1), (-1, 0)):
                l, t, p = k.rnd.choice(q["tints"])
                k.board((u + dx * (r + 0.02), v + dy * (r + 0.02), z0), (u + dx * (r + 0.02), v + dy * (r + 0.02), h), (dx, dy, 0), 2 * r + (0.04 if dx else 0.0), 0.02, l, t, p, 0.004, ends=False)
        elif kind == "tiles":
            nm, h, s = q["name"], q.get("h", 1.0), q.get("size", 0.2)
            if nm in PIC and not rnd:
                n, w = max(1, round(2 * r / s)), 2 * e
                for (dx, dy) in ((0, -1), (1, 0), (0, 1), (-1, 0)):
                    for i in range(n):
                        for j in range(round(h / s)):
                            o = (i + 0.5) / n * w - w / 2
                            k.pic(nm, (u + dx * e - dy * o, v + dy * e + dx * o, z0 + s * (j + 0.5)), w / n, s, (-dy, dx, 0), rough=0.3)
                ring(z0 + round(h / s) * s, z0 + round(h / s) * s + 0.03, wash(q.get("cap", "#e6dfd0"), 0.5, 0.0), 0.012)
        elif kind == "canes" and not k.low:
            n = max(8, round(2 * math.pi * r / 0.05))
            for i in range(n):
                t = 2 * math.pi * i / n
                rr = (r if rnd else r * 1.3) + 0.012
                k.pole((u + rr * math.cos(t), v + rr * math.sin(t), z0), (u + rr * math.cos(t), v + rr * math.sin(t), z1 - 0.03 * k.rnd.random()), 0.018, None, seg=4, caps=False, tint=q.get("tint"))
            for zz in (0.35, 1.25, z1 - z0 - 0.35):
                k.lash((u, v, z0 + zz), (0, 0, 1), (r if rnd else r * 1.3) + 0.03, 0.09)
        elif kind == "barber":
            # (bands painted round it on the slant, each cut clean along its edge on every face)
            cs, n = q.get("colours", ("#b5271e", "#efe9da")), (6 if k.low else 12) if rnd else 4
            a, b, rr = z0 + q.get("z", 0.8), min(z1 - 0.1, z0 + q.get("top", 2.2)), e if rnd else r * 1.02 + 0.004
            turn = 0 if rnd else math.pi / 4
            at = [(math.cos(turn + 2 * math.pi * i / n) * rr * (1 if rnd else math.sqrt(2)), math.sin(turn + 2 * math.pi * i / n) * rr * (1 if rnd else math.sqrt(2))) for i in range(n + 1)]
            rise = (2 * math.pi if rnd else 8) * rr * q.get("slant", 1.15)                  # (how far a band climbs in one turn)
            step = rise / (len(cs) * (2 if len(cs) < 3 else 1))                              # (a band's height: the colours go round once, two of them twice)
            for i in range(n):
                (x0, y0), (x1, y1), s0, s1 = at[i], at[i + 1], rise * i / n, rise * (i + 1) / n
                for j in range(math.floor((-rise) / step), math.ceil((b - a) / step) + 1):
                    poly = [(0.0, a + j * step + s0), (1.0, a + j * step + s1), (1.0, a + (j + 1) * step + s1), (0.0, a + (j + 1) * step + s0)]
                    for sign, lim in ((1, a), (-1, -b)):                                    # (cut at its foot and its top)
                        cut = []
                        for g, (p0, p1) in enumerate(zip(poly, poly[1:] + poly[:1])):
                            d0, d1 = sign * p0[1] - lim, sign * p1[1] - lim
                            if d0 >= 0:
                                cut.append(p0)
                            if (d0 >= 0) != (d1 >= 0):
                                t = d0 / (d0 - d1)
                                cut.append((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t))
                        poly = cut
                        if len(poly) < 3:
                            break
                    if len(poly) >= 3:
                        k.quad([k.P(u + x0 + (x1 - x0) * g, v + y0 + (y1 - y0) * g, z) for g, z in poly], [(0, 0)] * len(poly), enamel(cs[j % len(cs)], 0.5), rnd)

# ---------------------------------------------------------------------------------------------------- floors
def clip(poly, ring):
    """a convex polygon cut to a convex ring (anticlockwise)"""
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if len(poly) < 3:
            return []
        ex, ey = b[0] - a[0], b[1] - a[1]
        d = [ex * (p[1] - a[1]) - ey * (p[0] - a[0]) for p in poly]
        out = []
        for i, p in enumerate(poly):
            j = (i + 1) % len(poly)
            if d[i] >= 0:
                out.append(p)
            if (d[i] >= 0) != (d[j] >= 0):
                t = d[i] / (d[i] - d[j])
                out.append((p[0] + (poly[j][0] - p[0]) * t, p[1] + (poly[j][1] - p[1]) * t))
        poly = out
    return poly if len(poly) >= 3 else []


def floor_poly(k, spec, ring, z, whole=None):
    """a floor of any convex outline: boards along u, slabs, checks or tiles, cut at its edge; `whole` (u0, u1, v0, v1): the
    floor this is a piece of, whose rows run on through all its pieces"""
    u0, u1, v0, v1 = whole or (min(p[0] for p in ring), max(p[0] for p in ring), min(p[1] for p in ring), max(p[1] for p in ring))
    if spec["kind"] == "boards":
        lay, tint = spec["lay"], spec.get("tint")
        base_ = tint or look(lay).name.split("_")[2]
        w, mh = spec.get("w", 0.145) if not k.low else 0.5, LAY[lay]["m"][1]
        n = max(1, round((v1 - v0) / w))
        for i in range(n):
            a, b = v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n
            u, first = u0, True
            while u < u1 - 0.01:
                l = mh * (k.rnd.uniform(0.3, 1.0) if first else 0.98)
                e = min(u1, u + l)
                g = clip([(u + 0.0015, a + 0.002), (e - 0.0015, a + 0.002), (e - 0.0015, b - 0.002), (u + 0.0015, b - 0.002)], ring)
                if g:
                    s0, s1 = k.strip(lay, b - a)
                    o = k.rnd.random()
                    dz = 0.0 if k.low else 0.0025 * k.rnd.random()
                    k.quad([k.P(*p, z + 0.012 + dz) for p in g], [(s0 + (s1 - s0) * (p[1] - a) / (b - a), o + (p[0] - u) / mh) for p in g], look(lay, shade(base_, k.rnd.choice((0.9, 1.0, 1.08)))))
                u, first = e, False
        if not k.low:                                         # (dark under the joints)
            k.quad([k.P(*p, z + 0.003) for p in ring], [(0, 0)] * len(ring), DARK)
        return
    s = spec.get("cell", spec.get("size", 0.4))
    s = s if not k.low or whole else max(s, 0.8)
    n, m = max(1, round((u1 - u0) / s)), max(1, round((v1 - v0) / s))
    w, h = (u1 - u0) / n, (v1 - v0) / m
    for i in range(n):
        for j in range(m):
            x, y = u0 + w * i, v0 + h * j
            g = clip([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], ring)
            if not g:
                continue
            if spec["kind"] == "tiles":
                nm = spec["names"][(i + j) % len(spec["names"])]
                q = PIC.get(nm)
                if q:
                    x0, t, x1, b = q["r"]
                    from barkit import TEX
                    k.quad([k.P(*p, z + 0.004) for p in g], [(x0 + (x1 - x0) * (p[0] - x) / w, 1 - b + (b - t) * (p[1] - y) / h) for p in g], A.op(TEX["layers"][q["l"]]["name"], spec.get("tint", AS_IS), spec.get("rough", 0.4), None, None))
                continue
            if spec["kind"] == "checks":
                kind, tint = spec.get("stones", ("cement", "cement"))[(i + j) % 2], spec["tints"][(i + j) % 2]
            else:
                vs = spec.get("vary", True)                   # (True: a slab's own slight difference; a list: burnt clay's)
                kind, tint = spec["stone"], shade(spec["tint"], k.rnd.choice(vs if isinstance(vs, tuple) else (0.96, 1.0, 1.03)) if vs else 1.0)
            k.quad([k.P(*p, z + 0.004) for p in g], P.slab_uv(k, kind, g, spec.get("pick", s)), look("stone", tint, spec.get("rough", 0.28)))
    if spec.get("joint") and not k.low:
        jm, t = spec["joint"], spec.get("jw", 0.003)
        for i in range(1, n):
            g = clip([(u0 + w * i - t, v0), (u0 + w * i + t, v0), (u0 + w * i + t, v1), (u0 + w * i - t, v1)], ring)
            if g:
                k.quad([k.P(*p, z + 0.0055) for p in g], [(0, 0)] * len(g), jm)
        for j in range(1, m):
            g = clip([(u0, v0 + h * j - t), (u1, v0 + h * j - t), (u1, v0 + h * j + t), (u0, v0 + h * j + t)], ring)
            if g:
                k.quad([k.P(*p, z + 0.0055) for p in g], [(0, 0)] * len(g), jm)


def lay_floor(k, spec, u0, u1, v0, v1, z, whole=None):
    if spec["kind"] == "boards" or (spec["kind"] == "tiles" and not whole):
        B.lay_floor(k, spec, u0, u1, v0, v1, z)
    else:
        floor_poly(k, spec, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], z, whole)


# ---------------------------------------------------------------------------------------------------- the bars laid by hand
def round_top_boards(k, ring, z, lay="pale", tint="#b98850", w=0.17, t=0.05, front=None):
    """a counter's top of any convex outline in planks along u, its edge closed"""
    v0, v1 = min(p[1] for p in ring), max(p[1] for p in ring)
    mh = LAY[lay]["m"][1]
    n = max(1, round((v1 - v0) / w))
    for i in range(n):
        a, b = v0 + (v1 - v0) * i / n + 0.001, v0 + (v1 - v0) * (i + 1) / n - 0.001
        g = clip([(-9, a), (9, a), (9, b), (-9, b)], ring)
        if g:
            s0, s1 = k.strip(lay, b - a)
            o = k.rnd.random()
            k.quad([k.P(*p, z) for p in g], [(s0 + (s1 - s0) * (p[1] - a) / (b - a), o + p[0] / mh) for p in g], look(lay, shade(tint, k.rnd.choice((0.9, 1.0, 1.08)))))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        L = math.dist(a, b)
        s0, s1 = k.strip(lay, t)
        o = k.rnd.random()
        k.quad([k.P(*a, z - t), k.P(*b, z - t), k.P(*b, z), k.P(*a, z)], [(s0, o), (s0, o + L / mh), (s1, o + L / mh), (s1, o)], look(lay, shade(tint, 0.85)))


def round_side(S, side, open_end, c):
    """one of the round bar's seven sides, in its own frame (its middle at 0, 0, the customers at -v, the king post at v = c)"""
    from beach import near
    k = S.kit
    k.f = side
    t = math.tan(math.pi / 8)
    h = lambda v: (c - v) * t                                 # (half its length at v: the sides' joints run to the post)
    B.c_tiki(k, -h(-0.27) + 0.03, h(-0.27) - 0.03, 0.0, 0.0, 0.55, S, top=None, straw=False)
    vf, vb = -0.275 - 0.2, 0.275 + 0.05
    ring = [(-h(vf), vf), (h(vf), vf), (h(vb), vb), (-h(vb), vb)]
    round_top_boards(k, ring, 1.08, "pale", "#b98850")
    k.pole((-h(vf - 0.01), vf - 0.01, 1.05), (h(vf - 0.01), vf - 0.01, 1.05), 0.036, None)
    for s in (-1, 1):
        k.lash((s * h(vf), vf - 0.01, 1.05), (1, 0, 0), 0.04, 0.09)
    B.skirt(S, side, -h(vf), h(vf), vf + 0.03, 1.02, 0.25, 2)
    for u in (-0.42, 0.42):
        near("stool_log", side, (u, -0.275 - 0.42, 0.0), turn=u * 3)


def round_middle(S, f, ring):
    """the round bar's middle: bottles in steps about the king post on all four sides, and the floor of boards"""
    k = S.kit
    k.f = f
    for zz in B.BOARDS:                                       # (0.65 out, as the goods stand on them)
        w = 0.65
        for a, b, n in (((-w, -w + 0.135, zz), (w, -w + 0.135, zz), 0), ((-w, w - 0.135, zz), (w, w - 0.135, zz), 0), ((-w + 0.135, -w + 0.27, zz), (-w + 0.135, w - 0.27, zz), 1), ((w - 0.135, -w + 0.27, zz), (w - 0.135, w - 0.27, zz), 1)):
            k.board(a, b, (0, 0, 1), 0.27, 0.045, "teak", "#9a6a42", 1, 0.006, back=True)
        for s, t in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            a = (-t * w + s * (w + 0.012), s * w + t * (w + 0.012), zz - 0.022)
            b = (t * w + s * (w + 0.012), -s * w + t * (w + 0.012), zz - 0.022)
            k.pole(b, a, 0.024, None)
    for x in (-0.62, 0.62):
        for y in (-0.62, 0.62):
            k.pole((x, y, 0.0), (x, y, 2.35), 0.036, None)
            for zz in (0.95, 1.35, 1.72, 2.28):
                k.lash((x, y, zz), (0, 0, 1), 0.037, 0.06)
    for s, t in ((0, -1), (1, 0), (0, 1), (-1, 0)):           # mats under the lowest board, a ring of canes and straw over
        w = 0.6
        p = [(t * w + s * w, -s * w + t * w), (-t * w + s * w, s * w + t * w)]
        a, b = (p[0], p[1]) if (s, t) in ((0, 1), (0, -1)) else (p[0], p[1])
        k.sheet((*b, 0.02), (*a, 0.02), (*a, 0.93), (*b, 0.93), "mat")
        k.sheet((*a, 0.02), (*b, 0.02), (*b, 0.93), (*a, 0.93), "mat")
        k.pole((*[1.06 * q for q in a], 2.28), (*[1.06 * q for q in b], 2.28), 0.026, None)
    for s in (-1, 1):
        B.skirt(S, f, -0.72, 0.72, s * 0.7, 2.3, 0.26, 2, both=True)
    for x in (-0.17, 0.17):                                   # the king post itself in split canes to the thatch
        for i in range(7):
            q = -0.15 + 0.05 * i
            k.split((x, q, 0.0), (x, q, 6.2), (1 if x > 0 else -1, 0, 0), 0.05)
            k.split((q, x, 0.0), (q, x, 6.2), (0, 1 if x > 0 else -1, 0), 0.05)
    floor_poly(k, boards("pale", "#a88c64"), ring, 0.0)


def pavilion(S, f, ring, back_):
    k = S.kit
    k.f = f
    floor_poly(k, slabs("terrazzo", "#ddd6c8", cell=0.95, joint=BRASS), ring, 0.0)
    k.f = f
    if "mural-sunset" in PIC:                                 # the wall's land side
        k.tiles(-2.6, 2.6, 0.0, 0.6, back_ + 0.004, "mosaic-tile", 0.3 if not k.low else 0.6, n=(0, 1, 0))
        w = 3.2
        frame_pic(k, "mural-sunset", (0, back_ + 0.012, 1.5), w, m=BRASS, right=(-1, 0, 0))


def blue_round(S, f, ring):
    k = S.kit
    k.f = f
    floor_poly(k, boards("pale", "#c9b898"), ring, 0.0)
    k.wall_boards(-1.5, 1.5, 1.505, 0.0, 2.2, "peel", 0.15 if not k.low else 0.5, 0.004, n=(0, 1, 0), tints=PASTEL)


# ---------------------------------------------------------------------------------------------------- repeated parts
def near_shapes():
    out = B.near_shapes()

    def shape(name, fn, seed=3):
        name = name[1:] if name.startswith("=") else "stool_" + name[2:] if name.startswith("s_") else "lamp_" + name
        import bpy
        k = Kit(B._Flat(), False, seed)
        fn(k)
        ob = k.done("shape_" + name)
        out[name] = ob.data
        bpy.data.objects.remove(ob)
    P.shapes(shape)

    def grille(k):                                            # a welded burglar bar, a metre by 0.8, its middle at 0
        m = enamel("#23262a", 0.5)
        for x in (-0.52, 0.52):
            k.box(x - 0.012, x + 0.012, -0.01, 0.012, -0.42, 0.42, m, "", 0.0)
        for z in (-0.42, -0.14, 0.14, 0.42):
            k.box(-0.52, 0.52, -0.014, -0.002, z - 0.011, z + 0.011, m, "lr", 0.0)
        for i in range(8):
            x = -0.455 + 0.13 * i
            k.tube([k.P(x, 0.004, -0.42), k.P(x, 0.004, 0.42)], 0.007, m, seg=4)
        for i in range(4):                                    # (a lozenge in every other bay)
            x, r = -0.39 + 0.26 * i, 0.062
            P_ = [(x, -0.012, -r * 1.7), (x + r, -0.012, 0), (x, -0.012, r * 1.7), (x - r, -0.012, 0)]
            for p, q in zip(P_, P_[1:] + P_[:1]):
                k.tube([k.P(*p), k.P(*q)], 0.0055, m, seg=3)
    shape("=grille", grille)

    def gas(c):
        def fn(k):                                            # a 14.5 kg cylinder: its foot ring, collar and valve
            m = enamel(c, 0.42)
            k.lathe((0, 0, 0), [(0.105, 0.0), (0.112, 0.045), (0.1, 0.05), (0.138, 0.075), (0.15, 0.13), (0.15, 0.4), (0.139, 0.45), (0.105, 0.485), (0.05, 0.505), (0.022, 0.508)], m, 16)
            k.lathe((0, 0, 0.21), [(0.1505, 0.0), (0.153, 0.004), (0.153, 0.012), (0.1505, 0.016)], m, 16)
            for a0 in (0.35, 0.35 + math.pi):                 # (the collar in two halves, a hand hole between)
                P_ = [(0.088 * math.cos(a0 + 0.42 * j), 0.088 * math.sin(a0 + 0.42 * j)) for j in range(6)]
                for p, q in zip(P_, P_[1:]):
                    g = [k.P(*p, 0.488), k.P(*q, 0.488), k.P(*q, 0.585), k.P(*p, 0.585)]
                    k.quad(g, P.UNIT, m)
                    k.quad(g[::-1], P.UNIT, m)
            k.lathe((0, 0, 0.505), [(0.016, 0.0), (0.016, 0.035), (0.026, 0.04), (0.026, 0.055), (0.0, 0.058)], BRASS, 8)
        return fn
    shape("=gas_red", gas("#b5281e"))
    shape("=gas_blue", gas("#1f5fa8"))
    shape("=gas_green", gas("#1f7a4a"))
    shape("=gas_yellow", gas("#d8a21f"))

    def meter(k):                                             # the electricity meter on its board, its pipe going up the wall
        k.box(-0.15, 0.15, -0.02, 0.0, -0.22, 0.24, look("teak", "#6b4a30"), "b", 0.0)
        k.box(-0.088, 0.088, -0.085, -0.02, -0.13, 0.12, wash("#d9dad6", 0.45, 0.05), "b", 0.008)
        k.box(-0.055, 0.055, -0.087, -0.085, 0.015, 0.075, wash("#2c3a34", 0.15, 0.0), "b")
        for i in range(3):
            for j in range(3):
                k.box(-0.045 + 0.034 * i, -0.022 + 0.034 * i, -0.0885, -0.085, -0.095 + 0.03 * j, -0.074 + 0.03 * j, wash("#8f9490", 0.5, 0.0), "b")
        k.tube([k.P(0.04, -0.035, 0.12), k.P(0.04, -0.035, 0.78)], 0.011, wash("#cfcfc8", 0.5, 0.1), seg=5)
        k.tube([k.P(-0.04, -0.03, -0.13), k.P(-0.04, -0.03, -0.3), k.P(-0.07, -0.02, -0.42), k.P(-0.07, -0.015, -0.7)], 0.006, IRON, seg=4)
    shape("=meter", meter)

    ALU = metal("#c6c9cb", 0.36, 0.85)

    def pot(k):                                               # a cast aluminium pot (dadesen), its lid on
        k.lathe((0, 0, 0), [(0.1, 0.0), (0.148, 0.03), (0.17, 0.09), (0.163, 0.17), (0.148, 0.2), (0.16, 0.212), (0.158, 0.22)], ALU, 14)
        k.lathe((0, 0, 0.22), [(0.158, 0.0), (0.12, 0.028), (0.03, 0.042), (0.0, 0.043)], ALU, 14)
        k.lathe((0, 0, 0.26), [(0.008, 0.0), (0.02, 0.016), (0.0, 0.026)], IRON, 6)
        for s in (-1, 1):
            k.box(0.155 * s - 0.022, 0.155 * s + 0.022, -0.03, 0.03, 0.166, 0.178, ALU, "", 0.0)
    shape("=pot", pot)

    def plates(k):
        k.lathe((0, 0, 0), [(0.06, 0.0), (0.075, 0.004), (0.118, 0.022), (0.12, 0.13), (0.114, 0.13), (0.07, 0.114), (0.0, 0.112)], enamel("#ecebe4", 0.22), 14)
        for i in range(4):
            k.lathe((0, 0, 0.034 + 0.024 * i), [(0.1192, 0.0), (0.1155, 0.003), (0.1192, 0.006)], enamel("#8d8b84", 0.4), 14)
    shape("=plates", plates)

    def basin(k):
        k.lathe((0, 0, 0), [(0.1, 0.0), (0.135, 0.004), (0.2, 0.12), (0.215, 0.124)], enamel("#b8372c", 0.25), 16)
        k.lathe((0, 0, 0), [(0.215, 0.124), (0.196, 0.116), (0.13, 0.014), (0.0, 0.012)], enamel("#eeece2", 0.25), 16)
    shape("=basin", basin)

    def jerry(k):                                             # the yellow gallon everyone carries water in
        m = enamel("#d9a413", 0.42)
        k.box(-0.14, 0.14, -0.095, 0.095, 0.0, 0.35, m, "d", 0.026)
        k.box(-0.05, 0.13, -0.022, 0.022, 0.38, 0.41, m, "", 0.008)
        k.box(-0.055, -0.02, -0.022, 0.022, 0.34, 0.4, m, "td")
        k.box(0.1, 0.135, -0.022, 0.022, 0.34, 0.4, m, "td")
        k.lathe((-0.098, 0, 0.345), [(0.026, 0.0), (0.026, 0.02), (0.032, 0.022), (0.032, 0.052), (0.0, 0.054)], enamel("#b8372c", 0.4), 10)
    shape("=jerry", jerry)

    def sack(k):                                              # 25 kg of rice in woven plastic, lying down: 0.62 along x, 0.41 across, 0.15 high
        A_, B_, H, R = 0.31, 0.205, 0.092, 0.058              # (half its length and width; its top over its rim, the rim over the floor)
        lump = lambda s, t: 0.006 * math.sin(7.3 * s + 1.1) * math.cos(6.1 * t + 0.6) + 0.004 * math.sin(13 * s * t + 3 * t)
        full = lambda s, t: ((1 - abs(2 * s - 1) ** 5) * (1 - abs(2 * t - 1) ** 3.4)) ** 0.5
        # (its corners drawn in where the ends are sewn)
        pull = lambda s, t: ((2 * t - 1) * -0.012 * abs(2 * s - 1) ** 6, (2 * s - 1) * -0.014 * abs(2 * t - 1) ** 4)

        def bow(s, t, n):
            y, x = pull(s, t)
            h = full(s, t)
            return n * (H * h + lump(s, t) * h) + (k.P(x, y, 0) - k.P(0, 0, 0))
        k.pic("sack-rice", (0, 0, R), 2 * A_, 2 * B_, (1, 0, 0), (0, 1, 0), bow=bow, div=10, rough=0.62)
        # under the rim it goes in to the floor
        m, edge = wash("#cfcaba", 0.7, 0.05), []
        n = 10
        for i in range(n): edge.append((i / n, 0.0))
        for i in range(n): edge.append((1.0, i / n))
        for i in range(n): edge.append((1 - i / n, 1.0))
        for i in range(n): edge.append((0.0, 1 - i / n))

        def rim(s, t, f, z):
            y, x = pull(s, t)
            return k.P(((2 * s - 1) * A_ + x) * f, ((2 * t - 1) * B_ + y) * f, z)
        for (s0, t0), (s1, t1) in zip(edge, edge[1:] + edge[:1]):
            for (f0, z0), (f1, z1) in (((1.0, R), (0.985, 0.024)), ((0.985, 0.024), (0.9, 0.0))):
                k.quad([rim(s0, t0, f1, z1), rim(s1, t1, f1, z1), rim(s1, t1, f0, z0), rim(s0, t0, f0, z0)], P.UNIT, m, True)
        # the sewn ends: a hem folded over, its thread
        hem, thread = wash("#ddd8c9", 0.7, 0.05), wash("#1f4f9a", 0.7, 0.0)
        for s in (-1, 1):
            x0, x1, y = s * (A_ - 0.012), s * (A_ + 0.03), B_ * 0.9
            g = [k.P(x0, -y, R + 0.006), k.P(x1, -y, R - 0.012), k.P(x1, y, R - 0.012), k.P(x0, y, R + 0.006)]
            k.quad(g if s > 0 else g[::-1], P.UNIT, hem)
            k.quad(g[::-1] if s > 0 else g, P.UNIT, hem)
            j = [k.P(s * (A_ + 0.008), -y, R + 0.0015), k.P(s * (A_ + 0.012), -y, R + 0.0002), k.P(s * (A_ + 0.012), y, R + 0.0002), k.P(s * (A_ + 0.008), y, R + 0.0015)]
            k.quad(j if s > 0 else j[::-1], P.UNIT, thread)
    shape("=sack", sack)

    def pan(k):                                               # hung by its handle, its inside to the room
        k.lathe((0, 0.0, -0.26), [(0.0, 0.0), (0.1, 0.0), (0.128, 0.035), (0.134, 0.036), (0.134, 0.034)], metal("#3a3b3d", 0.45, 0.5), 14, axis=(0, -1, 0))
        k.box(-0.012, 0.012, -0.03, -0.018, -0.14, 0.01, IRON, "", 0.0)
    shape("=pan", pan)
    return out


# ---------------------------------------------------------------------------------------------------- lamps clear of the signs
def signed(look_, s0, s1, room_h):
    """the half width of what is written over the bottles (0: nothing), s0..s1 the back bar"""
    fn, q = look_["back"]
    L_, room = s1 - s0, room_h - 2.09
    things = getattr(look_.get("room"), "things", ())
    if t_tins in things or t_tv in things or fn is P.b_fridge:
        return L_ / 2
    head, hq = q.get("head"), q.get("head_q") or {}
    if head == "board" and room > 0.35:
        nm = hq.get("name", "board-happybrother")
        return min(PIC[nm]["w"], L_ * 0.8, (room - 0.12) * PIC[nm]["w"] / PIC[nm]["h"]) / 2 if nm in PIC else 0.0
    if head == "neon" and room > 0.25:
        return len(hq.get("text", "")) * min(hq.get("h", 0.24), room * 0.55) * 0.39 + 0.12
    if head in ("lids", "sun") and room > 0.3:
        return L_ / 2 if head == "lids" else 0.75
    if head in ("bulbs", "surf"):
        return 0.95
    if fn is B.b_lounge and q.get("sign", 1) is not None and room_h > 2.68:
        return min(2.4, L_ * 0.6) / 2
    return 0.24 if t_clock in things else 0.0


def lamp_places(a, b, mid, half, high, every=1.35):
    """where lamps hang over a counter a..b so that they stand in front of nothing written over the bottles: anywhere where
    the ceiling lets them hang over the line of sight, else to the sides of it"""
    n = max(1, math.ceil((b - a) / every - 0.2))
    if high or half <= 0:
        return [a + (b - a) * (i + 0.5) / n for i in range(n)]
    e = 0.2                                                   # (a shade's half width and a little)
    out = []
    for lo, hi in ((a, mid - half - e), (mid + half + e, b)):
        w = hi - lo
        if w > 0.25:
            m = max(1, round(w / every))
            out += [lo + w * (i + 0.5) / m for i in range(m)]
        else:
            out.append(a + 0.12 if hi < mid else b - 0.12)
    return out


# ---------------------------------------------------------------------------------------------------- kitchens and outsides
# the gloss to the elbow, the line over it, the wall above
KITCHENS = (("#2f6f86", "#1d3f4f", "#efe6d2"), ("#3f7f5a", "#23513c", "#f1ead6"), ("#8f4a36", "#4f241a", "#f0e0c4"), ("#c99a3a", "#6f4a1a", "#f4ecd8"), ("#5f87a8", "#2b4a66", "#eef0ea"), ("#a8574a", "#4f2420", "#f3e4d6"), ("#7a6a9a", "#3a2f55", "#efeaf0"))


def kitchen_of(bid):
    return KITCHENS[sum(ord(c) * (i + 3) for i, c in enumerate(bid)) % len(KITCHENS)]


# a bar's outside: its foot's paint (None: the wall as it is) and the line over it, the back door, what is painted on the
# back wall (None: its name again), what hangs on its sides
OUT = {
    "cream": dict(low="#7a5236", line="#efe4c8", door=("teak", 1, "#6b4630"), pics=("poster-nights", "tin-chale", "poster-fire")),
    "white": dict(low="#26262a", line="#c9a24a", door=("peel", None, "#efece4"), big="board-chale", pics=("poster-meetme", "tin-citro", "poster-nights")),
    "deck-house": dict(low="#1f3a5f", line="#b8402c", up="#e9e4d6", door=("peel", None, "#efe9da"), pics=("tin-osu", "poster-runners", "tin-labadi")),
    "blue-crab": dict(low="#2f6f8f", line="#f0e6cc", door=("peel", None, "#e79a4a"), big="mural-sea", pics=("chalk-food", "tin-citro")),
    "yardkiosk": dict(low="#1f4f9a", line="#efe7d6", door=("peel", None, "#1f4f9a"), pics=("tin-kola", "sign-coldbeer")),
    "palm-line": dict(low="#c8714f", line="#f0dfc4", up="#f0dfc4", door=("teak", 1, "#8a5230"), pics=("poster-fire", "poster-runners")),
    "golden-hour": dict(low="#285546", line="#c9a24a", door=("teak", 1, "#8a5d3f"), big="board-happybrother", pics=("poster-happybrother", "poster-nights")),
    "beach-bar": dict(door=("boat", None, None), pics=("tin-chale", "poster-runners", "tin-harmattan")),
    "greenhut": dict(door=("grey", None, None), pics=("chalk-today", "tin-labadi")),
    "mamas-place": dict(low="#a8321f", line="#efe7d6", door=("peel", None, "#2f6f86"), big="mural-sunset", pics=("poster-happybrother", "chalk-food")),
    "zinc": dict(low="#c9551f", line="#efe7d6", door=("grey", None, None), pics=("tin-osu", "tin-kola", "tin-chale")),
    "the-canoe": dict(low="#1f6f7a", line="#f0c23a", door=("boat", None, None), big="canoe-2", pics=("poster-meetme", "tin-labadi")),
    "high-tide": dict(low="#3f8f97", line="#efe9da", door=("peel", None, "#efe9da"), pics=("poster-runners", "tin-citro")),
    "strip-top": dict(low="#a8281e", line="#f0e9d8", up="#f0e9d8", door=("peel", None, "#b3261d"), big="board-chale", pics=("tin-chale", "tin-kola", "sign-coldbeer")),
    "last-stop": dict(low="#23211f", line="#d79a1c", up="#2f7a4c", door=("peel", None, "#1f7344"), pics=("poster-rocktop", "tin-harmattan")),
    "labadi:poolbar": dict(low="#b98a5a", line="#6b4630", door=("teak", 0, "#c4935f"), pics=("poster-meetme", "poster-fire")),
    "the-lookout": dict(low="#8f6a4a", line="#efe0c0", door=("teak", 1, "#8a5d3f"), big="board-happybrother", pics=("poster-runners", "poster-rocktop")),
    "pink": dict(low="#8f2f55", line="#f3e6da", door=("peel", None, "#f3e6da"), pics=("poster-nights", "tin-citro")),
    "cream-corner": dict(low="#6b4a34", line="#ead9b2", door=("teak", 1, "#6b4630"), big="board-happybrother", pics=("poster-happybrother", "tin-osu")),
    "purple": dict(door=("bamboo", None, "#7d5f3a"), pics=("chalk-drinks", "tin-harmattan")),
    "west2": dict(door=("pale", None, None), pics=("tin-labadi", "chalk-food")),
    "salt-air": dict(low="#2f7fa8", line="#d8693a", door=("peel", None, "#d8693a"), big="mural-sea", pics=("poster-meetme", "poster-runners")),
    "bamboo-hut": dict(door=("grey", None, None), pics=("chalk-today", "tin-osu")),
    "net-loft": dict(low="#4f5f66", line="#efe4c8", door=("boat", None, None), big="canoe-1", pics=("poster-happybrother", "tin-citro")),
    "anchor-house": dict(low="#24466b", line="#e0a81f", up="#d9d2c2", door=("peel", None, "#24466b"), pics=("tin-osu", "poster-nights", "tin-harmattan")),
    "the-yard": dict(low="#2f3f4a", line="#e0a81f", door=("peel", None, "#2f9a97"), big="mural-sunset", pics=("poster-rocktop", "poster-fire")),
    "moonrise": dict(low="#4a2547", line="#c08a3a", door=("teak", 1, "#4b2c1c"), pics=("poster-nights", "poster-meetme")),
    "bigkiosk": dict(door=("teak", 1, "#a9713f"), pics=("poster-fire", "tin-kola")),
    "tan7": dict(low="#8f7048", line="#efe4c8", door=("pale", None, "#a98a5c"), pics=("poster-happybrother", "tin-chale")),
    "night-heron": dict(door=("peel", None, "#c9641f"), pics=("poster-nights", "tin-osu")),
    "seagrape": dict(low="#5f9a78", line="#23513c", door=("peel", None, "#23513c"), big="board-chale", pics=("poster-runners", "poster-fire")),
    "hut8": dict(door=("grey", None, None), pics=("tin-harmattan", "chalk-drinks")),
    "green-turtle": dict(low="#2f8f6a", line="#eef0e2", door=("peel", None, "#2f8f6a"), big="mural-sea", pics=("poster-runners", "tin-citro")),
    "red-roof": dict(low="#b3261d", line="#f1e9dc", door=("peel", None, "#b3261d"), big="board-chale", pics=("poster-fire", "tin-kola")),
    "laboma:poolbar": dict(low="#2f8f6a", line="#f1ead8", up="#e9e4d6", door=("teak", 0, "#c4935f"), pics=("poster-meetme", "poster-nights")),
    "kiosk-1": dict(door=("peel", None, "#c8352a"), pics=("tin-kola", "tin-labadi")),
    "kiosk-2": dict(door=("peel", None, "#2369a0"), pics=("tin-citro", "sign-coldbeer")),
    "kiosk-3": dict(door=("peel", None, "#1f7344"), pics=("tin-harmattan", "tin-chale")),
    "kiosk-4": dict(door=("peel", None, "#d8568a"), pics=("tin-labadi", "tin-citro")),
    "the-lattice": dict(door=("teak", 1, "#6b4630"), pics=("poster-nights", "poster-fire")),
    "cold-water": dict(low="#1f6fb0", line="#efe9da", door=("peel", None, "#1f6fb0"), big="board-chale", pics=("tin-kola", "tin-citro", "sign-coldbeer")),
    "tilt2": dict(door=("pale", None, "#d6c39c"), pics=("poster-runners", "tin-chale")),
    "palm-court": dict(low="#2f6b55", line="#c9a24a", door=("teak", 0, "#b98a5a"), pics=("poster-meetme", "poster-runners")),
    "tan13": dict(low="#3f7f86", line="#efe4c8", door=("pale", None, "#8f7048"), big="canoe-3", pics=("poster-happybrother", "tin-harmattan")),
    "clubwest": dict(low="#1f3150", line="#c08f3e", door=("peel", None, "#1f3150"), pics=("poster-nights", "poster-fire")),
    "clubhall": dict(low="#241a30", line="#b05fff", door=("teak", 1, "#2b1c14"), big="board-happybrother", pics=("poster-nights", "poster-rocktop")),
    "clubnorth": dict(low="#1f4b38", line="#c08f3e", door=("teak", 1, "#4b2c1c"), pics=("poster-runners", "tin-chale", "tin-osu")),
    "clubeast": dict(low="#1f4f9a", line="#efe6cf", door=("peel", None, "#1f4f9a"), big="canoe-1", pics=("poster-fire", "poster-happybrother")),
}


def out_of(key, bid):
    return OUT.get(f"{key}:{bid}") or OUT.get(bid) or {}


# ---------------------------------------------------------------------------------------------------- the bars
def L(counter, back, room, lamp="bulb", over=None, base="#3a2f26", floor=None, posts=None, **kw):
    c = counter if isinstance(counter, tuple) else (counter, {})
    b = back if isinstance(back, tuple) else (back, {})
    return dict(counter=c, back=b, room=room, lamp=lamp, over=over or lamp, base=base, floor=floor, posts=posts, **kw)


boards = lambda lay="pale", tint="#b8a07a", **q: dict(kind="boards", lay=lay, tint=tint, **q)
tiles = lambda *n, **q: dict(kind="tiles", names=list(n), **q)
slabs = lambda stone="terrazzo", tint="#d8d2c6", **q: dict(kind="slabs", stone=stone, tint=tint, **q)
checks = lambda a, b, **q: dict(kind="checks", tints=(a, b), **q)
PEEL = lambda *c: [("peel", x, None) for x in c]
PASTEL = PEEL("#8fc7cf", "#f0c3b4", "#f3e3b0", "#b9d8b4", "#efe9da", "#e79a86")
WOOD_BACK = [("pale", "#cdb893", None), ("grey", None, None), ("boat", None, None)]

LOOKS = {
    # ---- Labadi, from the west
    "white": L((P.c_flute, dict(c="#f1eee6", stone=("terrazzo", "#d9d3c6"))),
               (P.b_std, dict(base_=("flutes", dict(c="#f1eee6")), back_=("glow", dict(c="#63c9c4", lit=0.45)), wood=("peel", "#f2efe6", None), posts="iron", post_m=BRASS, edge=BRASS, ledge=("terrazzo", "#d9d3c6"),
                              head="neon", head_q=dict(text="CHALE", c="#ff5fa8", back="#17171a", h=0.27))),
               R(("paint", "#f3efe6"), ("checks", "#26262a", "#efece4"), 1.0, BRASS, ("peel", None, "#efece4"), None, ["poster-meetme", "poster-nights"], (BRASS,), "white"),
               "ball", base="#f3efe6", floor=slabs("terrazzo", "#dcd6ca", cell=1.2, joint=BRASS), posts=("tiles", dict(name="mosaic-tile", h=0.8))),
    "cream": L((P.c_cane, dict(tp=dict(kind="stone", stone="white", tint="#e9e6df"))),
               (P.b_vanity, dict(wall="#8a9c86", base_=("doors", dict(wood=("teak", "#6b4630", 1), door="#8a5d3f")))),
               R(("paint", "#8a9c86"), ("boards", dict(lay="teak", tint="#7a5236", pick=1, w=0.12)), 1.05, ("teak", "#6b4630", 1), ("teak", 1, "#6b4630"), None, ["poster-nights", "poster-fire"], (BRASS,), "cane", [t_clock]),
               "basket_dark", base="#8a9c86", floor=tiles("cement-3"), posts=("rope", dict(at=((1.3, 0.35),)))),
    "sea-breeze": L((P.c_mosaic, dict(stone=("terrazzo", "#e8c04a"), foot="#8f2f22")), (P.b_fridge, dict(heads=("head-chale", "head-belvik"), bodies=("#b3261d", "#1f6fb0"))),
                    R(seats="steel", things=[(P.o_awning, dict(cs=("#e0a81f", "#f1ead8")))]), "enamel_yellow", "enamel_yellow", base="#e2cfa4"),
    "sea-breeze-2": L((P.c_mosaic, dict(stone=("terrazzo", "#7fb4b0"), foot="#1f5f6b")), (P.b_fridge, {}),
                      R(seats="steel", things=[(P.o_awning, dict(cs=("#c8352a", "#f1ead8"))), (P.taps, dict(kind="chrome"))]), "enamel_red", "enamel_red", base="#e2cfa4"),
    "sea-breeze-3": L((P.c_mosaic, dict(stone=("terrazzo", "#8fae7a"), foot="#1f4f9a")), (P.b_fridge, dict(heads=("head-kola", "head-chale"), bodies=("#1f1f22", "#b3261d"))),
                      R(seats="steel", things=[(P.o_awning, dict(cs=("#2369a0", "#f1ead8")))]), "enamel_blue", "enamel_blue", base="#e2cfa4"),
    "deck-house": L((B.c_boat, dict(tints=PEEL("#1f3a5f", "#efe9da", "#1f3a5f"), upright=False, rope=False, strake=False, top="teak", top_tint="#9a6236", w=0.14, straps=False)),
                    (P.b_std, dict(base_=("boards", dict(lay="peel", tint="#efe9da", w=0.12)), back_=("boards", dict(lay="peel", tint="#efe9da", upright=False, w=0.13)), wood=("teak", "#9a6236", 1), posts="iron", post_m=BRASS, edge=BRASS,
                                   head="board", head_q=dict(name="board-chale"))),
                    R(("boards", dict(lay="peel", tint="#e9e4d6", upright=False, w=0.13)), ("boards", dict(lay="peel", tint="#1f3a5f", w=0.12)), 1.0, ("teak", "#9a6236", 1), ("teak", 1, "#9a6236"), "wax-2", ["chalk-drinks"], (BRASS,), "blue",
                      [t_portholes, P.o_wheel, (t_buoy, dict(at="wall"))]),
                    "lantern", base="#e9e4d6", floor=boards("grey", "#b8aa94"), posts=("foot", dict(c="#1f3a5f", line="#b8402c"))),
    "coconut-yard": L((P.c_drums, {}), (P.b_std, dict(base_=("drums", {}), back_=("zinc", dict(c="#8f9f8a")), wood=("pale", "#c4a87e", None), t=0.045, posts="pipe", head="lids")),
                      R(("paint", "#f0e2b8"), ("bands", [("#b5271e", 1), ("#d79a1c", 1), ("#1f7344", 1)]), 0.96, None, ("peel", None, "#1f7344"), ("#b5271e", "#d79a1c", "#1f7344"), [("tin-labadi", "tin-harmattan"), "poster-rocktop"], (DARK,), "drum",
                        [(t_flags, dict(rows=4)), (t_speakers, dict(stack=True)), t_drums, t_flag]),
                      "enamel_green", base="#f0e2b8", floor=slabs("cement", "#bd5b3f", cell=0.9, rough=0.3), posts=("bands", {})),
    "yardkiosk": L((P.c_spot, dict(c="#e2b021", foot="#1f4f9a", art=("tin-chale", "sign-coldbeer"))),
                   (P.b_cubbies, dict(frame=("peel", "#efe7d6", None), base_=("paint", dict(c="#e2b021", foot="#1f4f9a")))),
                   R(("paint", "#e2b021"), ("paint", "#1f4f9a"), 1.0, None, ("peel", None, "#1f4f9a"), "wax-3", ["tin-kola", "sign-nocredit"], (DARK,), "crate"),
                   "enamel_yellow", base="#e2b021", floor=slabs("cement", "#a08c78", cell=1.0), posts=("foot", dict(c="#1f4f9a", line="#efe7d6"))),
    "blue-crab": L((P.c_crates, {}), (P.b_std, dict(base_=("boxes", {}), back_=("boards", dict(lay="peel", tint="#8fc0cf", w=0.14)), wood=("pale", "#d0b78e", None), t=0.036, posts="rope")),
                   R(("boards", dict(lay="peel", tint="#8fc0cf", w=0.14)), None, 1.0, None, ("boat", None, None), "wax-2", ["chalk-food", "tin-citro"], (DARK,), "wood", [t_net, t_paddles, t_wash]),
                   "enamel_blue", base="#5f8f9f", floor=boards("pale", "#b7a382"), posts=("rope", dict(at=((1.35, 0.3), (0.35, 0.2))))),
    "palm-line": L((P.c_breeze, dict(c="#c8714f", kind="ring", alt="diamond", tp=dict(tint="#e0d3bf"))), (P.b_std, dict(base_=("paint", dict(c="#c8714f", tile="cement-4")), back_=("paint", dict(c="#f0dfc4")), wood=("pale", "#c9ad82", None), t=0.05, posts="block")),
                   R(("paint", "#f0dfc4"), ("paint", "#c8714f"), 0.9, None, ("teak", 1, "#8a5230"), "wax-4", ["poster-runners", "poster-fire"], (DARK,), "wood", [t_drums]),
                   "basket", base="#f0dfc4", floor=tiles("cement-4"), posts=("tiles", dict(name="cement-4", h=0.8))),
    "round-bar": L((B.c_tiki, {}), None, R(), "calabash", base="#3a2f26"),
    "golden-hour": dict(B.LOOKS["golden-hour"], base="#285546", posts=("boards", dict(h=1.15, tints=[("teak", "#a8744b", 1), ("teak", "#94623c", 1)]))),
    "beach-bar": dict(B.LOOKS["beach-bar"], base="#6d5c48", posts=("rope", dict(at=((1.3, 0.4),)))),
    "greenhut": dict(B.LOOKS["greenhut"], base="#6b5436"),
    "mamas-place": dict(B.LOOKS["mamas-place"], base="#e0ad2e", posts=("bands", dict(colours=("#a8321f", "#efe7d6", "#2f6f86"), w=0.11))),
    "zinc": L((P.c_container, dict(c="#c9551f")), (P.b_std, dict(base_=("kegs", {}), back_=("zinc", dict(c="#8fa3a8")), wood=("pale", "#b89a70", None), t=0.045, posts="pipe")),
              R(("zinc", "#8fa3a8"), None, 1.0, None, ("grey", None, None), None, [("tin-osu", "sticker-hours"), "tin-kola"], (DARK,), "orange", [(P.o_hatch, {}), (P.taps, dict(kind="chrome"))]),
              "cage", base="#7b8a8e", floor=boards("grey", None), posts=("foot", dict(c="#c9551f", h=0.7, line="#efe7d6"))),
    "the-canoe": L((P.c_canoe, {}), (P.b_boats, {}),
                   R(("paint", "#dc937c"), ("boards", dict(lay="boat", tints=B.BOAT)), 0.95, ("boat", None, None), ("boat", None, None), "kente", ["chalk-today", "poster-meetme"], (DARK,), "log", [P.o_canoe, t_paddles]),
                   "bulb", base="#c67f69", floor=boards("pale", "#b39a74"), posts=("tiles", dict(name="cement-1", h=0.6))),
    "high-tide": L((P.c_pallet, dict(tint="#e6dfcc", paint=("#efe9da", None, "#efe9da", "#cfe0de", None))), (P.b_std, dict(base_=("boxes", dict(tint="#e0d6c0", bands=(None, "#3f9aa0"))), back_=("boards", dict(lay="grey", tint="#e4dccb")), wood=("pale", "#cdb48e", None), t=0.036, posts="ladder")),
                   R(("boards", dict(lay="grey", w=0.17, upright=False, tint="#e4dccb")), None, 1.0, None, ("pale", None, "#cdb48e"), None, ["chalk-drinks", "tin-citro", "chalk-food"], (DARK,), "scaffold", [P.o_ladder, t_clock, (t_buoy, dict(at="wall", colours=("#2f7f8f", "#efe9da")))]),
                   "jar", base="#4e4840", floor=boards("pale", "#c0ab88"), posts=("rope", dict(at=((1.2, 0.3),)))),
    "pavilion": L((P.c_flute, dict(c="#bcd9d1", stone=("terrazzo", "#e9e3d8"), kick="#1f5f5a", rail=BRASS, r=0.26)), (B.b_niches, dict(wall="#efe9dc", inside="#2f8a86", ledge=("terrazzo", "#d9d3c6"), band="mosaic-tile")),
                  R(seats="lounge", things=[P.taps]), "ball", base="#efe9dc", floor=slabs("terrazzo", "#ddd6c8", cell=1.0, joint=BRASS)),
    "strip-top": L((P.c_crates, dict(kind="mixed")), (P.b_cubbies, dict(frame=("peel", "#efe7d6", None), colours=("#b3261d", "#efe7d6", "#1f1f22"), base_=("crates", {}))),
                   R(("paint", "#a8281e"), ("paint", "#f0e9d8"), 1.0, None, ("peel", None, "#f0e9d8"), "wax-1", [("tin-chale", "tin-kola"), "sign-coldbeer", "tin-osu"], (DARK,), "red", [t_tins, (t_flags, dict(colours=("#b3261d", "#f0e9d8")))]),
                   "enamel_red", base="#a8281e", floor=slabs("cement", "#a79a88", cell=1.1), posts=("bands", dict(colours=("#b3261d", "#f0e9d8", "#b3261d", "#f0e9d8"), w=0.1))),
    "last-stop": L((B.c_boat, dict(tints=PEEL("#b5271e", "#d79a1c", "#1f7344", "#23211f"), rope=False, strake=True, top_tint="#a8865a")),
                   (P.b_std, dict(base_=("cloth", dict(names=("kente", "wax-3"))), back_=("stripes", dict(cs=("#23211f", "#23211f"))), wood=("teak", "#a9713f", 1), posts="pipe", head="neon", head_q=dict(text="OPEN", c="#ff7a2f", h=0.2))),
                   R(("paint", "#2f6b46"), ("paint", "#23211f"), 0.9, None, ("teak", 1, "#a9713f"), RGG, ["poster-rocktop", ("tin-harmattan", "sticker-hours")], (DARK,), "drum", [(t_speakers, dict(stack=True)), (t_flags, {})]),
                   "wax", base="#2f6b46", floor=slabs("cement", "#8f8272", cell=1.0), posts=("barber", dict(colours=RGG))),
    "labadi:poolbar": L((B.c_lounge, dict(tint="#b98a5a", pick=0, slat="#d8ae78", slat_pick=0, stone=("white", "#ebe8e1"), back="#3a2a1c")),
                        (B.b_lounge, dict(tint="#c4935f", pick=0, door="#d8ae78", glow=("white", "#fff0d8", 0.5), stone=("white", "#ebe8e1"), sign=None)),
                        R(("paint", "#eee6d6"), ("boards", dict(lay="teak", tint="#c4935f", pick=0, w=0.11)), 1.1, BRASS, ("teak", 0, "#c4935f"), None, ["poster-meetme", "poster-nights", "poster-fire"], (BRASS,), "white", [P.taps, t_clock]),
                        "ball", "brass", base="#eee6d6", floor=slabs("terrazzo", "#d9cfc0", cell=1.0, joint=BRASS), posts=("rope", dict(at=((1.35, 0.3),)))),
    "the-lookout": L((P.c_stone, {}), (P.b_std, dict(base_=("boards", dict(lay="teak", tint="#8a5d3f", pick=1)), back_=("crazy", dict(s=0.24, relief=0.012)), wood=("teak", "#a9713f", 1), t=0.05, posts="pipe")),
                     R(("paint", "#ead9b8"), ("crazy", dict(s=0.26, relief=0.016)), 1.0, ("teak", "#8a5d3f", 1), ("teak", 1, "#8a5d3f"), "wax-4", ["poster-runners", "chalk-food", "poster-rocktop"], (DARK,), "wood", [(P.o_slats, {})]),
                     "copper", base="#ead9b8", floor=boards("teak", "#8f6a48"), posts=("boards", dict(h=1.1, tints=[("teak", "#8a5d3f", 1)]))),
    "pink": L((P.c_arches, {}), (B.b_niches, dict(wall="#d9668f", inside="#8f2f55", ledge=("terrazzo", "#ecd9d2"), band="cement-1")),
              R(("paint", "#e58fae"), ("paint", "#d9668f"), 1.0, wash("#f3e6da", 0.6, 0.0), ("peel", None, "#f3e6da"), "wax-1", ["poster-nights", "tin-citro"], (wash("#f3e6da", 0.6, 0.0),), "pink", [(t_neon, dict(text="AKWAABA", colour="#ff4f9a"))]),
              "enamel_white", base="#e58fae", floor=tiles("cement-1"), posts=("bands", dict(colours=("#d9668f", "#f3e6da", "#8f2f55"), w=0.1))),
    "cream-corner": L((P.c_flute, dict(c="#ead9b2", stone=("cement", "#6b4a34"), kick="#4a3020", w=0.085, led=None, band="#6b4a34")),
                      (P.b_vanity, dict(wall="#d9b98a", frame=metal("#b06a3c", 0.35, 0.95), shelf=("cement", "#6b4a34"), base_=("paint", dict(c="#ead9b2", foot="#6b4a34", tile="cement-3")))),
                      R(("paint", "#d9b98a"), ("paint", "#6b4a34"), 0.95, None, ("teak", 1, "#6b4630"), "wax-3", ["chalk-today", "poster-happybrother"], (DARK,), "cane"),
                      "basket_dark", base="#d9b98a", floor=checks("#d9c39a", "#6b4a34"), posts=("foot", dict(c="#6b4a34", h=0.9, line="#ead9b2"))),
    "purple": L((B.c_tiki, dict(cane="#7d5f3a", top="teak", top_tint="#8a5a34", rope="#a08a62")),
                (P.b_std, dict(base_=("sheet", dict(lay="weave", tint="#8a6f4a")), back_=("sheet", dict(lay="weave")), wood=("teak", "#8a5a34", 1), t=0.04, posts="rope", head="sun", head_q=dict(cane="#8f7046"))),
                R(("sheet", "weave", "#a58a5e", "#7d5f3a"), None, 1.0, None, ("bamboo", None, "#7d5f3a"), ("#3d2616", "#8a4b24", "#d8b06a"), ["chalk-drinks"], (DARK,), "swing", [t_drums]),
                "calabash", base="#4a3a26", floor=boards("teak", "#7a5636")),
    "blue-round": L((B.c_boat, dict(tints=PASTEL, rope=False, strake=False, top_tint="#d8c49e", w=0.13, straps=False)), (P.b_std, dict(base_=("boards", dict(lay="peel", tints=PASTEL)), back_=("boards", dict(lay="peel", tints=PASTEL)), wood=("pale", "#dcc9a4", None), posts="rope")),
                    R(seats="blue", things=[t_front_surf]), "bulb", "buoy", base="#8fc7cf", floor=boards("pale", "#c9b898")),
    # ---- Laboma, from the west
    "west2": L((P.c_cane, dict(panel=("weave", None), frame=("bamboo", "#b99b68", None), canes=True, diamonds="#6b4e2c", tp=dict(kind="boards", lay="pale", tint="#c9ad82", pick=None, w=0.2))), (B.b_canes, dict(head=True)),
               R(("sheet", "mat"), None, 1.0, None, ("bamboo", None, None), "wax-4", ["chalk-food", "tin-labadi"], (DARK,), "cane"), "basket", base="#8a714a", floor=boards("pale", "#c2a87c")),
    "salt-air": L((B.c_boat, dict(tints=PEEL("#efe9da", "#2f7fa8"), rope=True, strake=False, top="pale", top_tint="#d6c39c", w=0.15, straps=False)),
                  (P.b_std, dict(base_=("boards", dict(lay="peel", tints=PEEL("#efe9da", "#2f7fa8"), upright=True, w=0.15)), back_=("boards", dict(lay="peel", tint="#efe9da", upright=False)), wood=("peel", "#2f7fa8", None), posts="iron", post_m=STEEL, head="surf", head_q=dict(name="surf-2"))),
                  R(("boards", dict(lay="peel", tint="#efe9da", upright=False)), ("boards", dict(lay="peel", tint="#2f7fa8")), 0.95, None, ("peel", None, "#2f7fa8"), "wax-2", ["poster-runners", "poster-meetme"], (DARK,), "blue", [t_surf, (t_flags, dict(colours=("#2f7fa8", "#efe9da", "#d8693a")))]),
                  "enamel_blue", base="#cfc9ba", floor=boards("pale", "#cbb999"), posts=("foot", dict(c="#2f7fa8", h=0.8, line="#d8693a"))),
    "bamboo-hut": L((B.c_tiki, dict(cane="#c4a86e", cross=False, straw=True, top_tint="#a9804c")), (B.b_canes, dict(back="weave", base="weave", board_tint="#8a5d38")),
                    R(("sheet", "weave"), None, 1.0, None, ("bamboo", None, None), ("#8a4b24", "#d8b06a", "#2f7d55"), ["chalk-today"], (DARK,), "log", [(P.o_straw, {}), (t_drums, dict(n=3))]), "basket_wide", base="#6b5436", floor=boards("pale", "#a98a5c")),
    "net-loft": L((B.c_boat, dict(tints=[("grey", None, None), ("pale", "#a99a80", None), ("boat", None, None)], top_tint="#9d8a6c", rope=True, w=0.16)), (B.b_ropes, dict(back=("mural-sunset", "mural-sea"), base="pallet", tint="#b59d78")),
                  R(("boards", dict(lay="grey", w=0.16)), None, 1.0, None, ("grey", None, None), "wax-2", ["chalk-drinks", "poster-happybrother"], (DARK,), "scaffold", [t_net, t_buoy, t_paddles]), "cage", base="#5a5148",
                  floor=boards("grey", None), posts=("rope", dict(at=((1.35, 0.5),)))),
    "anchor-house": L((P.c_container, dict(c="#24466b", stencil="ANCHOR 20-6", ink="#f0e7d2")), (P.b_std, dict(base_=("kegs", {}), back_=("boards", dict(lay="grey", upright=False)), wood=("teak", "#8f6238", 1), t=0.045, posts="pipe", head="neon", head_q=dict(text="ANCHOR", c="#4fc8ff", h=0.26))),
                      R(("boards", dict(lay="grey", upright=False)), ("paint", "#24466b"), 0.9, None, ("teak", 1, "#8f6238"), None, ["poster-rocktop", ("tin-osu", "tin-harmattan"), "poster-nights"], (IRON,), "steel", [P.o_wheel, (P.taps, dict(kind="chrome")), t_speakers]),
                      "cage", base="#5b564e", floor=slabs("cement", "#a8a49c", cell=1.2), posts=("foot", dict(c="#24466b", h=0.9, line="#e0a81f"))),
    "the-yard": L((P.c_drums, dict(colours=("teal", "orange", "white", "pink", "blue", "gold"))), (P.b_std, dict(base_=("drums", dict(colours=("orange", "teal", "white"))), back_=("paint", dict(c="#2f3f4a")), wood=("pale", "#cbb089", None), t=0.05, posts="pipe", head="bulbs", head_q=dict(name="sign-coldbeer", c="#2f8f90"))),
                  R(("paint", "#dba08c"), ("paint", "#2f3f4a"), 1.0, None, ("peel", None, "#e0a81f"), "wax-1", ["poster-rocktop", "poster-runners", "poster-nights", "poster-fire"], (DARK,), "teal", [(t_flags, dict(colours=("#2f9a97", "#d9641f", "#efe7d6", "#d8568a", "#d79a1c"))), (t_speakers, dict(stack=True))]),
                  "enamel_yellow", base="#dba08c", floor=slabs("cement", "#aa9d8e", cell=1.0), posts=("barber", dict(colours=("#2f9a97", "#efe7d6")))),
    "moonrise": L((B.c_lounge, dict(tint="#4b2c1c", slat="#6b3f28", stone=("black", "#3c3a40"), m=metal("#b06a3c", 0.3, 0.95), joint=metal("#b06a3c", 0.3, 0.95))),
                  (P.b_vanity, dict(wall="#3b1f3f", frame=metal("#b06a3c", 0.32, 0.95), shelf=("black", "#3c3a40"), base_=("doors", dict(wood=("teak", "#4b2c1c", 1), door="#6b3f28", m=metal("#b06a3c", 0.32, 0.95))))),
                  R(("paint", "#4a2547"), ("boards", dict(lay="teak", tint="#5a3522", pick=1, w=0.11)), 1.1, metal("#b06a3c", 0.32, 0.95), ("teak", 1, "#4b2c1c"), None, ["poster-nights", "poster-meetme", "poster-rocktop", "poster-happybrother"], (metal("#b06a3c", 0.32, 0.95),), "lounge",
                    [P.o_frame, (t_neon, dict(text="HIGHLIFE", colour="#ff4fb0", ring="#5fd0ff", h=0.24)), t_speakers, P.taps]),
                  "ball", "copper", base="#4a2547", floor=checks("#2a2426", "#d9cfc4", stones=("cement", "terrazzo"), size=0.5), posts=("foot", dict(c="#4a2547", h=1.0, line="#c08a3a"))),
    "bigkiosk": L((P.c_cane, dict(panel=("mat", None), frame=("teak", "#a9713f", 1), diamonds="#c9a96c")), (P.b_std, dict(base_=("sheet", dict(lay="mat")), back_=("sheet", dict(lay="mat")), wood=("pale", "#c9ad82", None), posts="wood", head="straw")),
                  R(("sheet", "mat"), None, 1.0, None, ("teak", 1, "#a9713f"), "wax-3", ["poster-fire"], (DARK,), "cane", [(P.o_straw, dict(rows=2))]), "calabash", base="#8a714a", floor=tiles("cement-2")),
    "tan7": L((P.c_crates, dict(tint="#c9a878", bands=(None, None, "#b8402c", "#1f6b46"))), (P.b_std, dict(base_=("boxes", {}), back_=("boards", dict(lay="pale", upright=False, w=0.14)), wood=("pale", "#b5925f", None), t=0.04, posts="wood", head="cornice")),
              R(("boards", dict(lay="pale", tint="#c9b08a", upright=False)), None, 1.0, None, ("pale", None, "#a98a5c"), "wax-4", ["poster-happybrother", "chalk-drinks"], (DARK,), "crate", [t_tins]), "bottle", base="#8f7a58", floor=boards("pale", "#a98f68"), posts=("boards", dict(h=1.0, tints=[("pale", "#c9b08a", None)]))),
    "night-heron": L((B.c_boat, dict(tints=[("pale", "#3a322c", None), ("grey", "#6a6058", None), ("pale", "#2c2622", None)], top="pale", top_tint="#5a4a3a", rope=False, strake=False, straps=True, w=0.17)),
                     (P.b_std, dict(base_=("fridges", {}), back_=("glow", dict(stone="black", c="#ff9a4a", lit=0.35)), wood=("teak", "#5a3a26", 1), t=0.045, posts="pipe", ledge=("cement", "#4a4642"), head="neon", head_q=dict(text="COLD BEER", c="#ff8a2f", h=0.2))),
                     R(("boards", dict(lay="pale", tint="#4a4038", w=0.17)), None, 1.0, None, ("teak", 1, "#5a3a26"), None, ["poster-nights", "tin-osu"], (IRON,), "dark", [P.o_frame]), "copper", base="#2f2925",
                     floor=slabs("cement", "#7f776d", cell=1.2), posts=("foot", dict(c="#201d1b", h=1.0, line="#c9641f"))),
    "seagrape": L((B.c_masonry, dict(wall="#5f9a78", skirting="#23513c", stone=("cement", "#23513c"), band="cement-4", panel=None)), (B.b_niches, dict(wall="#5f9a78", inside="#f0e6cc", ledge=("cement", "#23513c"), band="cement-4")),
                  R(("paint", "#f0e6cc"), ("paint", "#5f9a78"), 1.0, wash("#23513c", 0.5, 0.0), ("peel", None, "#23513c"), "wax-3", ["poster-runners", "poster-fire", "chalk-today"], (DARK,), "green", [(t_flags, dict(colours=("#5f9a78", "#f0e6cc", "#23513c")))]), "enamel_green", base="#f0e6cc",
                  floor=tiles("cement-4", "cement-3"), posts=("tiles", dict(name="cement-4", h=0.8))),
    "hut8": L((B.c_tiki, dict(cane="#8a6b40", cross=True, straw=False, top="grey", top_tint=None)), (B.b_canes, dict(cane="#8a6b40", back="weave", board_tint="#6f4a2c", head=True)),
              R(("sheet", "weave", "#a58a5e", "#8a6b40"), None, 1.0, None, ("bamboo", None, "#8a6b40"), ("#d8b06a", "#efe6d0", "#8a4b24"), ["tin-harmattan"], (DARK,), "swing"), "basket_dark", base="#54432b", floor=boards("teak", "#8a6440")),
    "green-turtle": L((P.c_mosaic, dict(stone=("terrazzo", "#6fae8e"), foot="#1f5f3f", tint="#a9c9b8")), (P.b_std, dict(base_=("paint", dict(c="#2f8f6a", tile="mosaic-tile")), back_=("tiles", dict(name="mosaic-tile", size=0.4)), wood=("pale", "#d6c39c", None), t=0.05, posts="block", head="board", head_q=dict(name="board-chale", m=DARK))),
                      R(("paint", "#eef0e2"), ("tiles", "mosaic-tile", 0.4), 0.8, ("teak", "#8a5d3f", 1), ("peel", None, "#2f8f6a"), "wax-4", ["chalk-food", "poster-runners"], (DARK,), "green", [t_drums]), "basket", base="#eef0e2", floor=slabs("terrazzo", "#a9c9b8", cell=0.9),
                      posts=("tiles", dict(name="mosaic-tile", h=0.75, size=0.15))),
    "red-roof": L((P.c_stone, dict(s=0.17, tints=("#c8352a", "#efe7da", "#b02a22", "#f4efe6", "#d9695a"), relief=0.004, rough=0.2, grout="#4a4642", gap=0.007, tp=dict(kind="stone", stone="terrazzo", tint="#efe3da"))),
                  (B.b_niches, dict(wall="#f1e9dc", inside="#b3261d", ledge=("terrazzo", "#efe3da"), band=None)),
                  R(("paint", "#f1e9dc"), ("crazy", dict(s=0.18, tints=("#c8352a", "#efe7da", "#b02a22", "#f4efe6"), relief=0.004, rough=0.2, grout="#4a4642", gap=0.007)), 0.95, wash("#b3261d", 0.5, 0.0), ("peel", None, "#b3261d"), "wax-1", ["poster-fire", "tin-kola"], (DARK,), "red"),
                  "enamel_red", base="#f1e9dc", floor=checks("#a8281e", "#efe7da"), posts=("bands", dict(colours=("#b3261d", "#f1e9dc", "#b3261d"), w=0.12))),
    "laboma:poolbar": L((P.c_flute, dict(c="#a9a59c", stone=("cement", "#cfcac0"), kick="#1d1c1b", w=0.11, bulge=0.8)), (P.b_fridge, dict(heads=("head-belvik", "head-chale", "head-kola"), bodies=("#1f6fb0", "#b3261d", "#1f1f22"))),
                        R(("paint", "#e4dfd2"), ("flutes", "#a9a59c", 0.11), 1.0, None, ("teak", 0, "#c4935f"), None, ["poster-meetme", "poster-nights", "chalk-happy"], (DARK,), "white", [(P.o_awning, dict(cs=("#2f8f6a", "#f1ead8"))), (P.taps, dict(kind="chrome"))]),
                        "enamel_green", base="#e4dfd2", floor=slabs("cement", "#b9b2a4", cell=1.2), posts=("foot", dict(c="#2f8f6a", h=0.9, line="#f1ead8"))),
    "kiosk-1": L((P.c_spot, dict(c="#c8352a", foot="#e2b021", art=("tin-kola", "tin-labadi"), line_c="#f4efe0", tp=dict(kind="boards", lay="peel", tint="#e2b021", w=0.2))), (P.b_cubbies, dict(frame=("peel", "#e2b021", None), colours=("#c8352a", "#efe7d6", "#c8352a", "#e2b021"), base_=("paint", dict(c="#c8352a", foot="#e2b021")), head="scallop", head_q=dict(c="#c8352a"))),
                 R(("paint", "#e2b021"), ("paint", "#c8352a"), 1.0, None, ("peel", None, "#efe7d6"), "wax-1", ["sign-nocredit"], (DARK,), "red", [(P.o_awning, dict(cs=("#c8352a", "#e2b021"), reach=0.62))]), "enamel_red", base="#e2b021", floor=slabs("cement", "#9c8a78", cell=1.0)),
    "kiosk-2": L((P.c_spot, dict(c="#2369a0", foot="#efe9da", art=("tin-citro", "sign-coldbeer"), line_c="#d8693a")), (P.b_cubbies, dict(frame=("peel", "#efe9da", None), colours=("#2369a0", "#8fc7cf", "#1f3a5f"), base_=("boards", dict(lay="peel", tint="#2369a0")), head="scallop", head_q=dict(c="#2369a0"))),
                 R(("paint", "#8fc7cf"), ("paint", "#2369a0"), 1.0, None, ("peel", None, "#efe9da"), "wax-2", ["tin-osu"], (DARK,), "blue", [(P.o_awning, dict(cs=("#2369a0", "#efe9da"), reach=0.62))]), "enamel_blue", base="#8fc7cf", floor=tiles("cement-2")),
    "kiosk-3": L((P.c_spot, dict(c="#1f7344", foot="#d9641f", art=("tin-harmattan", "tin-chale"), line_c="#f4efe0", tp=dict(kind="boards", lay="peel", tint="#d9641f", w=0.2))), (P.b_cubbies, dict(frame=("peel", "#1f7344", None), colours=("#d9641f", "#f0e2b8", "#1f7344"), base_=("crates", dict(colours=("green", "orange", "green"))), head="scallop", head_q=dict(c="#d9641f"))),
                 R(("paint", "#f0e2b8"), ("paint", "#1f7344"), 1.0, None, ("peel", None, "#d9641f"), "wax-3", ["sign-coldbeer"], (DARK,), "orange", [(P.o_awning, dict(cs=("#1f7344", "#d9641f"), reach=0.62))]), "enamel_green", base="#f0e2b8", floor=slabs("cement", "#8f5a3a", cell=1.0)),
    "kiosk-4": L((P.c_spot, dict(c="#d8568a", foot="#2f9a97", art=("tin-labadi", "tin-citro"), line_c="#f4efe0")), (P.b_cubbies, dict(frame=("peel", "#f3e6da", None), colours=("#d8568a", "#2f9a97", "#f0c23a"), base_=("paint", dict(c="#2f9a97", foot="#d8568a")), head="scallop", head_q=dict(c="#2f9a97"))),
                 R(("paint", "#f3cfd8"), ("paint", "#2f9a97"), 1.0, None, ("peel", None, "#d8568a"), "wax-4", ["tin-kola"], (DARK,), "pink", [(P.o_awning, dict(cs=("#d8568a", "#2f9a97"), reach=0.62))]), "enamel_white", base="#f3cfd8", floor=tiles("cement-1")),
    "the-lattice": L((P.c_lattice, {}), (P.b_std, dict(base_=("fridges", dict(glow="#ffd9a0")), back_=("glow", dict(stone="white", c="#ffb14a", lit=0.45)), wood=("teak", "#6b4630", 1), posts="steel", ledge=("black", "#3c3a40"), head="neon", head_q=dict(text="LATTICE", c="#ffb14a", h=0.22))),
                     R(("paint", "#26262a"), ("boards", dict(lay="teak", tint="#6b4630", pick=1, w=0.11)), 1.1, IRON, ("teak", 1, "#4b2c1c"), None, ["poster-nights", "poster-fire", "poster-meetme"], (IRON,), "steel", [P.o_frame, (P.taps, dict(kind="chrome"))]),
                     "cage", base="#26262a", floor=slabs("cement", "#9a958c", cell=1.2), posts=("foot", dict(c="#c9781f", h=0.35))),
    "cold-water": L((P.c_spot, dict(c="#efe9da", foot="#1f6fb0", art=("sign-coldbeer", "tin-citro", "sign-nocredit"), line_c="#e2b021")), (P.b_fridge, dict(heads=("head-belvik", "head-kola"), bodies=("#1f6fb0", "#1f1f22"))),
                    R(("paint", "#efe9da"), ("paint", "#1f6fb0"), 1.0, wash("#e2b021", 0.5, 0.0), ("peel", None, "#e2b021"), ("#1f6fb0", "#efe9da", "#e2b021"), ["chalk-drinks", "tin-kola"], (DARK,), "yellow", [(t_wash, dict(colour="#1f6fb0"))]), "enamel_blue", base="#efe9da",
                    floor=slabs("cement", "#a49a8c", cell=1.0), posts=("bands", dict(colours=("#1f6fb0", "#efe9da", "#e2b021"), w=0.12))),
    "tilt2": L((B.c_tiki, dict(cane="#d6be88", top="pale", top_tint="#d6c39c", straw=False, rope="#8a6a44")), (P.b_std, dict(base_=("cloth", dict(names=("wax-4", "wax-1"))), back_=("sheet", dict(lay="mat")), wood=("pale", "#d6c39c", None), t=0.04, posts="ladder", head="sun", head_q=dict(cane="#d6be88", r=0.55))),
               R(("sheet", "mat", None, "#d6be88"), None, 1.0, None, ("bamboo", None, "#d6be88"), "wax-1", ["poster-runners"], (DARK,), "log", [P.o_swags]), "calabash", base="#a58c60", floor=boards("pale", "#d0bb94")),
    "palm-court": L((P.c_breeze, dict(kind="leaf", c="#f0ebdf", glow="#ffd29a", tp=dict(stone="white", tint="#e9e6df"))), (P.b_std, dict(base_=("paint", dict(c="#f0ebdf", tile="cement-3")), back_=("paint", dict(c="#2f6b55")), wood=("teak", "#b98a5a", 0), t=0.045, posts="block", edge=BRASS)),
                    R(("paint", "#2f6b55"), ("paint", "#f0ebdf"), 1.0, BRASS, ("teak", 0, "#b98a5a"), "wax-4", ["poster-meetme", "poster-runners"], (BRASS,), "white", [t_clock]), "basket_wide", base="#2f6b55", floor=tiles("cement-3"), posts=("tiles", dict(name="cement-3", h=0.8))),
    "tan13": L((P.c_pallet, dict(tint="#a98a62", paint=(None, None, "#3f7f86", None, None), tp=dict(tint="#8f7048"))), (P.b_std, dict(base_=("kegs", {}), back_=("boards", dict(lay="pale", tint="#9a7d56")), wood=("pale", "#b5925f", None), t=0.045, posts="ladder", post_m=("pale", "#8f7048"))),
               R(("boards", dict(lay="pale", tint="#a98a62", w=0.16)), None, 1.0, None, ("pale", None, "#8f7048"), "wax-2", ["chalk-happy", "poster-happybrother"], (DARK,), "scaffold", [P.o_ladder, (P.taps, dict(kind="brass"))]), "bottle_amber", base="#6d5639",
               floor=boards("pale", "#9d8258"), posts=("rope", dict(at=((1.3, 0.3),)))),
    "clubwest": L((B.c_lounge, dict(tint="#1f3150", slat="#27406a", pick=None, slat_pick=None, wood="peel", stone=("white", "#ebe8e1"), back="#0f1826")), (B.b_lounge, dict(wood="peel", tint="#1f3150", door="#27406a", pick=None, glow=("white", "#fff0d8", 0.5), stone=("white", "#ebe8e1"))),
                  R(("paint", "#e9e4d8"), ("boards", dict(lay="peel", tint="#1f3150", w=0.12)), 1.1, BRASS, ("peel", None, "#1f3150"), None, ["poster-nights", "poster-meetme", "poster-fire"], (BRASS,), "lounge", [P.taps]), "brass", base="#e9e4d8",
                  floor=checks("#e4ded0", "#1f3150", stones=("terrazzo", "cement")), posts=("foot", dict(c="#1f3150", h=1.0, line="#c08f3e"))),
    "clubhall": L((P.c_flute, dict(c="#1c1a20", stone=("black", "#3c3a40"), kick="#0d0c0e", led=VIOLET, w=0.07)), (P.b_vanity, dict(wall="#241a30", frame=CHROME, shelf=("black", "#3c3a40"), base_=("flutes", dict(c="#1c1a20", w=0.07)))),
                  R(("paint", "#241a30"), ("flutes", "#1c1a20", 0.09), 1.05, CHROME, ("teak", 1, "#2b1c14"), None, ["poster-nights", "poster-rocktop", "poster-meetme"], (CHROME,), "dark", [(t_neon, dict(text="DANCE", colour="#b05fff", ring="#ff4f9a", h=0.3)), (t_speakers, dict(stack=True)), P.o_frame]),
                  "ball", base="#241a30", floor=checks("#1d1a20", "#cfc8d2", stones=("cement", "terrazzo"), size=0.6), posts=("foot", dict(c="#241a30", h=1.1, line="#b05fff"))),
    "clubnorth": L((B.c_lounge, dict(tint="#4b2c1c", slat="#1f4b38", slat_pick=None, back="#10241b", stone=("cement", "#4b2c1c"), rail=True)), (B.b_lounge, dict(tint="#5a3522", door="#1f4b38", glow=("white", "#ffc56a", 0.45), sign=None)),
                   R(("paint", "#1f4b38"), ("boards", dict(lay="teak", tint="#5a3522", pick=1, w=0.12)), 1.1, ("teak", "#4b2c1c", 1), ("teak", 1, "#4b2c1c"), None, ["poster-runners", ("tin-chale", "tin-osu"), "chalk-happy"], (DARK,), "wood", [(t_tv, dict(n=3, w=1.15)), t_dartboard, P.taps]),
                   "enamel_green", base="#1f4b38", floor=boards("teak", "#7a5636"), posts=("foot", dict(c="#1f4b38", h=1.0, line="#c08f3e"))),
    "clubeast": L((B.c_masonry, dict(wall="#efe6cf", skirting="#1f4f9a", stone=("cement", "#1f4f9a"), band="cement-2", panel=["wax-2", "wax-4"], panel_frame="#1f3a5f")), (B.b_niches, dict(wall="#efe6cf", inside="#1f4f9a", ledge=("cement", "#efe6cf"), band="cement-2")),
                  R(("paint", "#efe6cf"), ("tiles", "cement-2"), 1.0, wash("#1f4f9a", 0.5, 0.0), ("peel", None, "#1f4f9a"), "wax-2", ["poster-fire", "poster-happybrother", "chalk-food"], (DARK,), "blue", [P.o_swags]), "basket", base="#efe6cf", floor=tiles("cement-2"),
                  posts=("tiles", dict(name="cement-2", h=1.0))),
}


def name_of(key, bid):
    """the picture of a bar's painted name, if there is one"""
    for n in (f"name-{bid}-{'t' if key.startswith('labadi') else 'l'}", f"name-{bid}"):
        if n in PIC:
            return n
    return None


def name_size(pic, w):
    w = min(w, 4.2)
    return w, w * PIC[pic]["h"] / PIC[pic]["w"]


SHAPED = ("name-high-tide", "name-blue-round", "name-net-loft", "name-tilt2")      # (driftwood, a surfboard, an arrow: no frame round them)


# the bars with a pair of floods on their name board, for the sand and the seats in front at night: one bar in three, so
# that a light or two reaches any spot (their light itself: pipeline/accra_pipeline/beach.py write_lamps)
FLOODS = {"labadi-" + b for b in ("cream", "sea-breeze", "deck-house", "palm-line", "golden-hour", "zinc", "pavilion", "the-lookout")} \
    | {"laboma-" + b for b in ("salt-air", "net-loft", "moonrise", "seagrape", "poolbar", "the-lattice", "palm-court")}


def name_board(k, pic, u, v, z, w):
    """its board: the picture on planks in a frame, as wide as a hand-painted board is"""
    from beach import S
    w, h = name_size(pic, w)
    v -= 0.02
    # (lit by lamps of its own on swan necks, which light the board and no more: no glow of its own)
    n = 1 if w < 1.9 else 2
    for i in range(n):
        u_ = u + w * ((i + 0.5) / n - 0.5) * 0.92
        B.gooseneck(k, u_, v - 0.03, z + h + 0.05, IRON, "#1d1d1f", 0.42)
        if S.cur is not None and "signs" in S.cur:
            S.cur["signs"].append((k.f, u_, v - 0.46, z + h + 0.06))
    if S.cur is not None and S.cur.get("id") in FLOODS:
        S.cur["floods"].append((k.f, u, v - 0.3, z + h + 0.17))
        for s in (-1, 1):
            B.floodlight(k, u + s * (w / 2 - 0.17), v, z + h, s * 16)
    if pic in SHAPED:
        k.pic(pic, (u, v - 0.0315, z + h / 2), w, h, rough=0.75)
        k.pic(pic, (u, v - 0.01, z + h / 2), w, h, (-1, 0, 0), rough=0.75, tint="#6b5a48", flip=True)
        for s in (-1, 1):                                     # (hung on two chains)
            k.tube([k.P(u + s * w * 0.32, v - 0.02, z + h * 0.8), k.P(u + s * w * 0.32, v - 0.02, z + h + 0.18)], 0.008, IRON, seg=4)
        return
    k.box(u - w / 2, u + w / 2, v - 0.03, v + 0.03, z, z + h, look("teak", "#4b2c1c"), "", 0.0)
    k.pic(pic, (u, v - 0.0315, z + h / 2), w, h, rough=0.75)
    if not k.low:
        t = 0.045
        for a, b in (((u - w / 2 - t / 2, v - 0.04, z - t), (u - w / 2 - t / 2, v - 0.04, z + h + t)), ((u + w / 2 + t / 2, v - 0.04, z - t), (u + w / 2 + t / 2, v - 0.04, z + h + t)),
                     ((u - w / 2, v - 0.04, z - t / 2), (u + w / 2, v - 0.04, z - t / 2)), ((u - w / 2, v - 0.04, z + h + t / 2), (u + w / 2, v - 0.04, z + h + t / 2))):
            k.board(a, b, (0, -1, 0), t, 0.05, "pale", "#8f7250", None, 0.005)


# what stands about in some bars besides what their look has: a board by the way in, crates in a corner
_board = lambda name, side=1, frame="#2b2320": [(t_aboard, dict(name=name, side=side, frame=frame))]
EXTRA = {
    "cream": _board("poster-happybrother", 1, "#6b4630"), "salt-air": _board("poster-rocktop", 1, "#2f7fa8"), "coconut-yard": _board("poster-fire", -1), "palm-line": _board("poster-happybrother", 1, "#8a5230"),
    "the-canoe": _board("poster-runners", 1), "pink": _board("poster-fire", 1, "#8f2f55"), "seagrape": _board("poster-meetme", 1, "#23513c"), "the-yard": _board("poster-happybrother", 1), "clubnorth": _board("poster-nights", -1),
    "the-lookout": _board("poster-happybrother", 1, "#8a5d3f"), "palm-court": _board("poster-fire", 1, "#2f6b55"), "deck-house": _board("poster-rocktop", 1, "#1f3a5f"), "mamas-place": _board("poster-meetme", 1, "#a8321f"),
    "strip-top": [(t_crates, {})], "zinc": [(t_crates, dict(colours=("gold", "blue", "red"), high=(5, 3)))], "tan13": [(t_crates, dict(high=(3, 4), colours=("green", "red", "blue")))], "red-roof": [(t_crates, dict(high=(3, 2), colours=("red", "red", "gold")))],
}


def extras(k, c, S):
    for fn, q in EXTRA.get(S.bid, ()):
        fn(k, c, S, **q)
    q = RACKS.get(f"{S.key}:{S.bid}") or RACKS.get(S.bid)
    if q:
        racks(k, c, S, **q)


# ---------------------------------------------------------------------------------------------------- upstairs
# The nine bars with a stair have their sea view up there, and until 22 Dec they had it over the same grey boards before
# the same blank wall. Each is a room of its own now: its floor, its wall in two finishes, what hangs on it and from the
# roof, a ledge along the rail with stools at it. The wall behind has no opening: its door is shut and so are the
# shutters, painted on the bar's own way, for nobody walks into an empty room.
COPPER = metal("#a55c31", 0.36, 0.72)
WHITE_IRON = metal("#e9e2dc", 0.5, 0.0)
SEAT_V = 0.72                                                # a stool at the ledge, from the rail's line (m)


# ---------------------------------------------------------------------------------------------------- glasses hung over the counter
# (Kobina, 22 Dec 2026: "Yes make them". The rack, sixteen wine glasses hung in it by their feet, is one of the goods,
# "drinks-rack", tools/trade/drinks/make.py: 0.61 m long, 0.30 deep, its top its own zero. Here is what holds it, and its
# places, which pipeline/accra_pipeline/beach.py reads.) The bars that pour wine and mix drinks have them, none with a
# cloth, a canoe or a canopy of straw over the counter.
RACK_L, RACK_D = 0.625, 0.30
RACKS = {
    "cream": dict(n=2, m=BRASS), "white": dict(n=1, m=BRASS), "pavilion": dict(n=2, m=BRASS), "golden-hour": dict(n=3), "labadi:poolbar": dict(n=3, m=STEEL),
    "the-lookout": dict(n=3, to=2.4), "pink": dict(n=2, m=WHITE_IRON), "cream-corner": dict(n=2, m=COPPER),
    "moonrise": dict(n=3, m=COPPER, frame=2.38), "night-heron": dict(n=4, row=True, frame=2.38), "palm-court": dict(n=2, m=BRASS), "the-lattice": dict(n=2, frame=2.38), "clubnorth": dict(n=3, m=BRASS),
    "clubwest": dict(n=2, m=STEEL), "clubhall": dict(n=3, m=CHROME, frame=2.38),
}


def racks(k, c, S, n=2, m=IRON, zz=2.34, row=False, to=None, frame=None):
    """racks of wine glasses over the barman's edge of the counter, clear of the lamps: `n` side by side to each side of what is
    written over the bottles (`row`: in one row over its middle), on straps with a rod at each end, up to the roof or `to` there; or (`frame`) on arms
    out from the steel frame hung at that height (bar_parts o_frame), with a rod at the far corners only"""
    for (a, b, v) in c.cs:
        s0, s1 = c.shelf or (a, b)
        mid = (s0 + s1) / 2
        half = signed(S.look, s0, s1, min(c.h, c.top(mid, c.vb - 0.2)))
        half = 0.0 if half > (b - a) / 2 - RACK_L - 0.3 else half          # (written from end to end: over the line of sight then)
        spans = [(a, b)] if row else [(a, mid - half - 0.1), (mid + half + 0.1, b)] if half else [(a, (a + b) / 2), ((a + b) / 2, b)]
        q, at = v + 0.29, []
        for p0, p1 in spans:
            i = min(n, int((p1 - p0 - 0.2) / RACK_L))
            if i < 1:
                continue
            # (beside something written they keep to the counter's ends: seen from the tables at the side they cut into it)
            u0 = (p0 + p1) / 2 - i * RACK_L / 2 if row or not half else p0 + 0.14 if p0 == a else p1 - 0.14 - i * RACK_L
            at += [u0 + (j + 0.5) * RACK_L for j in range(i)]
            for j in range(i + 1):
                u = u0 + j * RACK_L
                k.box(u - 0.016, u + 0.016, q - 0.17, q + 0.17, zz, zz + 0.006, m, "")
                if k.low and 0 < j < i:
                    continue
                if frame:
                    k.box(u - 0.012, u + 0.012, v + 0.13, q + 0.18, frame + 0.004, frame + 0.028, IRON, "")
                for w in (q - 0.16, q + 0.16):
                    end = frame and w > q and j in (0, i)
                    if end:
                        k.box(u - 0.007, u + 0.007, w - 0.007, w + 0.007, frame + 0.02, max(frame + 0.05, c.top(u, w) - 0.02), IRON, "td")
                    top = frame + 0.006 if frame else to or c.top(u, w) - 0.005
                    if top - zz > 0.02:
                        k.tube([k.P(u, w, zz), k.P(u, w, top)], 0.0055, m, seg=3 if k.low else 6)
        for x in (S.cur or {}).get("counters", ()):
            if at and abs((a + b) / 2 - x["at"][0]) < 0.05:
                # (a stand's own +x runs against the kit's u)
                x["racks"] = {"z": zz, "deep": round(q - x["at"][1], 3), "at": [round(x["at"][0] - u, 3) for u in at]}


# ---------------------------------------------------------------------------------------------------- the signs on the counters
# (one board, the same, stood on every counter. Now what each bar has to say: from the first place on its counters on; the
# pictures card-*, pipeline/accra_pipeline/barart.py; the places written by pipeline/accra_pipeline/beach.py)
CARDS = {
    "sea-breeze": "fish nosand momo pay", "cream": "cocktails wifi", "white": "cocktails wifi", "deck-house": "nosand fish",
    "coconut-yard": "coconut sobolo", "blue-crab": "fish nocredit", "yardkiosk": "momo", "palm-line": "cocktails coconut",
    "round-bar": "shots coconut khebab music", "golden-hour": "shots cocktails", "beach-bar": "nosand coconut", "greenhut": "sobolo tips",
    "mamas-place": "khebab nocredit", "zinc": "nocredit momo", "the-canoe": "fish music", "high-tide": "cocktails wifi", "pavilion": "wifi cocktails",
    "strip-top": "momo nocredit", "last-stop": "tips music", "labadi-poolbar": "nosand momo", "the-lookout": "tips shots", "pink": "music cocktails",
    "cream-corner": "pay sobolo", "purple": "music shots", "blue-round": "sobolo tips",
    "salt-air": "fish pay", "west2": "nocredit khebab", "net-loft": "shots fish", "bamboo-hut": "coconut tips", "anchor-house": "shots nosand",
    "the-yard": "music momo", "moonrise": "cocktails music shots", "bigkiosk": "khebab momo", "tan7": "pay khebab", "night-heron": "shots nocredit",
    "seagrape": "coconut wifi", "hut8": "nocredit sobolo", "green-turtle": "coconut pay", "red-roof": "momo khebab",
    "laboma-poolbar": "nosand wifi momo coconut", "kiosk-1": "momo", "kiosk-2": "sobolo", "kiosk-3": "nocredit", "kiosk-4": "music",
    "the-lattice": "cocktails wifi", "cold-water": "sobolo momo", "tilt2": "tips coconut", "palm-court": "wifi cocktails", "tan13": "nocredit fish",
    "clubnorth": "shots pay cocktails", "clubeast": "momo nosand", "clubwest": "cocktails wifi", "clubhall": "music shots momo",
}
# (paper and film stand in a slot in a block of wood; boards lean on a strut)
IN_BLOCK = {"card-momo", "card-cocktails", "card-wifi", "card-shots", "card-tips"}


def counter_sign(k, name, u, v, z, turn=0.0):
    """a small sign on a counter, its foot's middle at (u, v, z), looking out over the customers' side, leaning back"""
    if name not in PIC:
        return
    w, h = PIC[name]["w"], PIC[name]["h"]
    c, s, block = math.cos(turn), math.sin(turn), name in IN_BLOCK
    lean = math.radians(7 if block else 13)
    right, front = (c, s, 0), (s, -c, 0)
    up = (-math.sin(lean) * front[0], -math.sin(lean) * front[1], math.cos(lean))
    n = (math.cos(lean) * front[0], math.cos(lean) * front[1], math.sin(lean))
    at = lambda a, b, d: tuple(q + right[i] * a + up[i] * b + n[i] * d for i, q in enumerate((u, v, z + (0.016 if block else 0.004))))
    t = 0.003 if block else 0.011
    if k.low:
        k.pic(name, at(0, h / 2, 0), w, h, right=right, up=up)
        k.pic(name, at(0, h / 2, 0), w, h, right=tuple(-q for q in right), up=up, tint="#8a7f70", crop=(0.02, 0.06, 0.45, 0.55))
        return
    k.pic(name, at(0, h / 2, 0.0008), w, h, right=right, up=up, rough=0.35 if name in ("card-momo", "card-wifi") else 0.7)
    lay, tint = ("odds", "#e4ddcd") if block else ("teak", "#7a5636")
    k.board(at(0, 0, 0), at(0, h, 0), n, w, t, lay, tint, 1, ch=0.0, back=True, joint=False)
    if block:
        k.board((u - c * 0.095, v - s * 0.095, z + 0.026), (u + c * 0.095, v + s * 0.095, z + 0.026), (0, 0, 1), 0.052, 0.026, "teak", "#8a5d3f", 1, ch=0.004, joint=False)
    else:                                                     # its strut, hinged two thirds up
        a, b = at(0, h * 0.72, -t - 0.001), (u - front[0] * 0.115, v - front[1] * 0.115, z + 0.002)
        k.board(a, b, tuple(-q for q in n), 0.045, 0.008, "teak", "#7a5636", 1, joint=False)


def counter_signs(S):
    """every bar's own signs and beer taps, once all of them are laid out"""
    from beach import near
    p = Path(__file__).resolve().parents[1] / "sites/beach-signs.json"
    where = json.loads(p.read_text()) if p.exists() else {}
    kits = dict(S.kits)
    for b in S.bars:
        bid = b["id"].split("-", 1)[1]
        k, names = kits.get(bid), (CARDS.get(b["id"]) or CARDS.get(bid, "")).split()
        for q, along in where.get("taps", {}).get(b["id"], []):
            c = b["counters"][q] if q < len(b["counters"]) else {}
            if c.get("taps"):                                      # (0.06 m toward the barman, its spouts his way)
                u, v, z = c["at"]
                near("tap_" + c["taps"], c["f"], (u - along, v + 0.06, z + 1.08))
        for name, (q, along) in zip(names, where.get(b["id"], [])):
            if not k or q >= len(b["counters"]):
                continue
            c = b["counters"][q]
            k.f = c["f"]
            u, v, z = c["at"]
            # (a stand's own +x runs against the kit's u; its place for a sign is 0.42 m that way from its middle)
            counter_sign(k, "card-" + name, u - along + 0.42, v + 0.02, z + 1.08, k.rnd.uniform(-0.16, 0.16))


def widest(c):
    return max(c.free, key=lambda r: r[1] - r[0], default=(c.u0 + 0.5, c.u1 - 0.5))


def plain_leaf(k, a, b, v, lo, hi, wood):
    """a door's or shutter's leaf on Low: one face, one of the scan's planks over it (a plain sheet ran over two of them, the
    teak's one light and one dark)"""
    k.board(((a + b) / 2, v, lo), ((a + b) / 2, v, hi), (0, -1, 0), b - a, 0.02, wood[0], wood[2], wood[1], joint=False, edges=False, ends=False, k=1.0)


def shut_door(k, a, b, v, h=2.05, door=("peel", None, "#3f6f86"), frame="#8f7250", sign=None):
    """a door shut, on the wall's face v as one looks at it from -v: its boards, two ledges, a knob, a hasp, its frame"""
    if k.low:
        plain_leaf(k, a, b, v - 0.02, 0.0, h, door)
    else:
        c, n = a + 0.004, (0, -1, 0)
        wq(k, a, b, v - 0.01, 0.0, h, paint(shade(door[2] or plain_tint(door[0]), 0.4)))
        while c < b - 0.01:
            w = b - 0.004 - c if b - c - 0.15 < 0.06 else 0.15
            k.board((c + w / 2, v - 0.03, 0.012), (c + w / 2, v - 0.03, h - 0.01), n, w - 0.004, 0.028, door[0], door[2], door[1], 0.003, joint=False)
            c += w
        for z in (0.42, h - 0.42):
            k.board((a + 0.03, v - 0.05, z), (b - 0.03, v - 0.05, z), n, 0.11, 0.02, door[0], door[2], door[1], 0.003, joint=False)
        k.lathe((b - 0.1, v - 0.03, 1.02), [(0.022, 0.0), (0.022, 0.004), (0.01, 0.006), (0.01, 0.03), (0.026, 0.036), (0.019, 0.054), (0.0, 0.057)], STEEL, 8, axis=n)
        k.box(b - 0.2, b + 0.03, v - 0.058, v - 0.03, 1.2, 1.235, STEEL, "b", 0.003)
    door_frame(k, a, b, v, h, lay="pale", pick=None, tint=frame, t=0.06)
    if sign in PIC and not k.low:
        k.pic(sign, ((a + b) / 2, v - 0.03, h + 0.2), min(0.86, PIC[sign]["w"]))


def shutters(k, a, b, lo, hi, v, wood=("peel", None, "#3f6f86"), frame="#8f7250"):
    """a window's two leaves of slats, shut, on the wall's face v"""
    lay, pick, tint = wood
    if k.low:
        for x0, x1 in ((a, (a + b) / 2 - 0.006), ((a + b) / 2 + 0.006, b)):          # (proud of any boards)
            plain_leaf(k, x0, x1, v - 0.045, lo, hi, wood)
    n, w, t = (0, -1, 0), 0.08, 0.055
    for (p, q) in (((a - w, lo - w / 2), (b + w, lo - w / 2)), ((a - w, hi + w / 2), (b + w, hi + w / 2)), ((a - w / 2, lo), (a - w / 2, hi)), ((b + w / 2, lo), (b + w / 2, hi))):
        k.board((p[0], v - t, p[1]), (q[0], v - t, q[1]), n, w, t, "pale", frame, None, 0.004)
    if k.low:
        return
    m = (a + b) / 2
    for x0, x1 in ((a + 0.004, m - 0.003), (m + 0.003, b - 0.004)):
        for x in (x0 + 0.03, x1 - 0.03):
            k.board((x, v - 0.04, lo + 0.004), (x, v - 0.04, hi - 0.004), n, 0.06, 0.03, lay, tint, pick, 0.003)
        for z in (lo + 0.04, hi - 0.04):
            k.board((x0 + 0.06, v - 0.04, z), (x1 - 0.06, v - 0.04, z), n, 0.07, 0.03, lay, tint, pick, 0.003)
        r = round((hi - lo - 0.15) / 0.055)
        for i in range(r):
            z = lo + 0.075 + (hi - lo - 0.15) * (i + 0.5) / r
            k.board((x0 + 0.06, v - 0.028, z), (x1 - 0.06, v - 0.028, z), (0, -0.8, 0.6), 0.062, 0.008, lay, shade(tint, 0.94 + 0.08 * (i % 2)) if tint else None, pick, 0.0, joint=False, ends=False)
        Q(k, [(x0 + 0.05, v - 0.004, lo + 0.05), (x1 - 0.05, v - 0.004, lo + 0.05), (x1 - 0.05, v - 0.004, hi - 0.05), (x0 + 0.05, v - 0.004, hi - 0.05)], DARK)


def u_ledge(k, c, S, stool="wood", wood=("teak", "#8a5d3f", 1), upto=None):
    """a board to put a glass on along the front's rail, stools at it, facing the sea"""
    from beach import box, near
    a, b = upto or (c.u0 + 0.25, c.u1 - 0.25)
    v, z = c.v0 + 0.3, 1.075
    k.board((a, v, z), (b, v, z), (0, 0, 1), 0.33, 0.045, *wood, 0.006, back=True)
    box(k.f, a, b, v - 0.165, v + 0.165, 0.95, z, None, solid=True)
    n = max(1, round((b - a) / 1.4))
    for i in range(n + 1):
        u = a + 0.12 + (b - a - 0.24) * i / n
        if not k.low:
            k.board((u, c.v0 + 0.13, 0.72), (u, c.v0 + 0.43, 1.02), (0, -0.7, 0.7), 0.05, 0.03, *wood, 0.003, back=True)
    m = max(1, int((b - a - 0.3) / 0.82))
    for i in range(m):
        near("stool_" + stool, k.f, (a + (b - a) * (i + 0.5) / m + k.rnd.uniform(-0.07, 0.07), c.v0 + SEAT_V + k.rnd.uniform(0, 0.1), 0.0), turn=k.rnd.uniform(-0.5, 0.5))


def u_phases(k, c, S, m=COPPER, z=1.61, at=((1.62, 0.45, -0.55), (2.74, 0.42, 0.0), (3.72, 0.39, 0.55), (4.58, 0.36, 0.84))):
    """the moon's phases cut out of copper either side of the full one: (how far along, its radius, its shadow's edge)"""
    a, b = widest(c)
    u0, v, n = (a + b) / 2, c.vb - 0.079, 8 if k.low else 26
    for d, r, e in at:
        for s in (-1, 1):                                     # (waxing before it, waning after)
            u = u0 + s * d
            if not a + r + 0.1 < u < b - r - 0.1:
                continue
            t = [math.pi * (i / n - 0.5) for i in range(n + 1)]
            out = [(-s * r * math.cos(q), r * math.sin(q)) for q in t]
            inn = [(-s * r * e * math.cos(q), r * math.sin(q)) for q in t]
            for (p0, p1), (q0, q1) in zip(zip(out, out[1:]), zip(inn, inn[1:])):
                g = [p0, p1, q1, q0]
                g = [x for i, x in enumerate(g) if math.dist(x, g[i - 1]) > 1e-6]
                if sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(g, g[1:] + g[:1])) < 0:
                    g = g[::-1]
                Q(k, [(u + x, v - 0.036, z + y) for x, y in g], m)
            if not k.low:                                     # (its cut edge, stood off the wall)
                for ring, w in ((out, -s), (inn, s)):
                    for p, q in zip(ring, ring[1:]):
                        g = [(u + p[0], v - 0.036, z + p[1]), (u + q[0], v - 0.036, z + q[1]), (u + q[0], v - 0.02, z + q[1]), (u + p[0], v - 0.02, z + p[1])]
                        Q(k, g if w > 0 else g[::-1], m)


def u_moon(k, c, S, m=COPPER, R_=0.9, glow="#ffb37a", z=1.61):
    """a copper moon beaten out of one sheet, a lamp's light round it on the wall"""
    a, b = widest(c)
    u, v = (a + b) / 2, c.vb - 0.079
    R_ = min(R_, (b - a) / 2 - 0.1)
    seg, rows = (14, 1) if k.low else (44, 7)
    k.lathe((u, v - 0.004, z), [(R_ + 0.032, 0.0), (R_ + 0.032, 0.02), (R_ - 0.03, 0.02)], Mat("lamp", glow), seg, axis=(0, -1, 0))
    rings = []
    for i in range(rows + 1):
        r = R_ * (1 - i / (rows + 1))
        dents = 0.0 if k.low or i == 0 else 0.0045
        rings.append(k.add([k.P(u + r * math.cos(2 * math.pi * j / seg), v - 0.05 - 0.05 * (1 - (r / R_) ** 2) + k.rnd.uniform(-dents, dents), z + r * math.sin(2 * math.pi * j / seg)) for j in range(seg)]))
    for p, q in zip(rings, rings[1:]):
        for j in range(seg):
            e = (j + 1) % seg
            k.face([p[j], p[e], q[e], q[j]], [(0, 0), (1, 0), (1, 1), (0, 1)], m, True)
    k.face(list(rings[-1]), [(0, 0)] * seg, m, True)
    k.lathe((u, v - 0.028, z), [(R_ - 0.004, 0.0), (R_ + 0.004, 0.012), (R_, 0.022)], m, seg, axis=(0, -1, 0))


def u_anchor(k, c, S, h=2.0, m=None, rope="#c2ab80"):
    """an anchor off a boat, painted white, stood against the wall, its rope over it"""
    a, b = widest(c)
    u, v = (a + b) / 2, c.vb - 0.079 - 0.07
    m, z0 = m or B.enamel("#ded8c8", 0.5), 0.16
    P3 = lambda x, z, o=0.0: k.P(u + x, v - o, z)
    seg = 6 if k.low else 12
    k.tube([P3(0, z0 + 0.03), P3(0, z0 + h * 0.86)], 0.045, m, seg=seg)
    n = 8 if k.low else 20
    k.tube([P3(0.105 * math.cos(2 * math.pi * i / n), z0 + h * 0.93 + 0.105 * math.sin(2 * math.pi * i / n)) for i in range(n)], 0.02, m, seg=seg, close=True)
    zs = z0 + h * 0.77
    k.tube([P3(-0.46, zs), P3(0.46, zs)], 0.032, m, seg=seg)
    for x in (-0.46, 0.46):
        k.lathe((u + x, v, zs - 0.055), [(0.0, 0.0), (0.038, 0.014), (0.055, 0.055), (0.038, 0.096), (0.0, 0.11)], m, seg)
    R_, zc = 0.66, z0 + 0.68
    arc = [math.radians(205 + 130 * i / (n // 2)) for i in range(n // 2 + 1)]
    k.tube([P3(R_ * math.cos(t), zc + R_ * math.sin(t)) for t in arc], 0.046, m, seg=seg)
    for t, s in ((arc[0], -1), (arc[-1], 1)):                 # (the flukes: a spade at each arm's end)
        x, z = R_ * math.cos(t), zc + R_ * math.sin(t)
        tx, tz = s * -math.sin(t) * 1.0, s * math.cos(t)
        nx, nz = -math.cos(t), -math.sin(t)
        pts = [(x - tx * 0.14 + nx * 0.12, z - tz * 0.14 + nz * 0.12), (x - tx * 0.14 - nx * 0.1, z - tz * 0.14 - nz * 0.1), (x + tx * 0.2, z + tz * 0.2)]
        o = (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0])
        Q(k, [(u + p[0], v - 0.055, p[1]) for p in (pts if o > 0 else pts[::-1])], m)
    if not k.low:
        k.rope((u + 0.1, v - 0.03, z0 + h * 0.95), (u + 0.46, v - 0.05, zs + 0.02), 0.017, 0.14, 10, rope)
        k.rope((u + 0.46, v - 0.05, zs + 0.02), (u + 0.02, v - 0.07, z0 + 0.62), 0.017, 0.22, 12, rope)
        k.rope((u + 0.02, v - 0.07, z0 + 0.62), (u - 0.5, v - 0.05, z0 + 0.36), 0.017, 0.2, 12, rope)


TRAYS = ((-0.06, 1.62, 0.36), (-0.68, 1.78, 0.26), (0.66, 1.72, 0.29), (-0.44, 1.15, 0.25), (0.36, 1.12, 0.22), (-1.12, 1.3, 0.29), (1.08, 1.22, 0.27), (-1.5, 1.86, 0.21), (1.42, 1.8, 0.24), (0.02, 2.16, 0.15), (-1.78, 1.36, 0.2), (1.78, 1.34, 0.19))
DYES = (("#c9a565", "#7a2f22", "#2a2320"), ("#d2b070", "#1f5a46", "#c9a565"), ("#c49b58", "#c8801f", "#5a2b20"), ("#cfae72", "#2a2320", "#a23a28"), ("#d6b67c", "#3b4f78", "#c9a565"))


def u_baskets(k, c, S, dyes=DYES):
    """trays woven in Bolgatanga hung close together, no two the same"""
    a, b = widest(c)
    u, v = (a + b) / 2, c.vb - 0.079
    seg = 12 if k.low else 28
    for i, (x, z, R_) in enumerate(TRAYS):
        if abs(x) + R_ > (b - a) / 2 - 0.12 or k.low and i > 6:
            continue
        d = dyes[(i * 2 + i // 5) % len(dyes)]
        at = lambda r: 0.05 + 0.062 * (r / R_) ** 2           # (clear of the wall's battens)
        cut = (1.0, 0.86, 0.72, 0.58, 0.3, 0.0) if i % 2 else (1.0, 0.9, 0.62, 0.5, 0.22, 0.0)
        for j, (p, q) in enumerate(zip(cut, cut[1:])):
            k.lathe((u + x, v, z), [(p * R_, at(p * R_)), (q * R_, at(q * R_))], look("odds", d[(1, 0, 2, 0, 1)[j]]), seg, "odds", axis=(0, -1, 0), pick=0)
        k.lathe((u + x, v, z), [(R_ - 0.004, at(R_) - 0.03), (R_ + 0.008, at(R_) - 0.008), (R_ + 0.004, at(R_) + 0.006), (R_ - 0.008, at(R_) + 0.002)], look("odds", d[0]), seg, "odds", axis=(0, -1, 0), pick=0)


def u_ball(k, c, S, R_=0.21, at_=None):
    """a mirror ball over the floor, on its rod"""
    u, v = at_ or ((c.u0 + c.u1) / 2, (c.v0 + c.vb) / 2)
    z = min(c.top(u, v) - 0.35, 2.78)
    n, m = (10, 5) if k.low else (26, 13)
    e = 0.0 if k.low else 0.06
    pt = lambda i, j: (math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n), math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n), math.cos(math.pi * j / m))
    glass = metal("#dfe5ea", 0.05, 1.0)
    for j in range(m):
        for i in range(n):
            q = [pt(i + e, j + e), pt(i + e, j + 1 - e), pt(i + 1 - e, j + 1 - e), pt(i + 1 - e, j + e)]
            k.quad([k.P(u + R_ * x, v + R_ * y, z + R_ * w) for x, y, w in q], [(0, 0), (0, 1), (1, 1), (1, 0)], glass)
    if not k.low:
        k.lathe((u, v, z - R_ * 0.985), [(0.0, 0.0)] + [(R_ * 0.985 * math.sin(math.pi * j / 8), R_ * 0.985 * (1 - math.cos(math.pi * j / 8))) for j in range(1, 8)] + [(0.0, R_ * 1.97)], DARK, 16)
    k.tube([k.P(u, v, z + R_ - 0.01), k.P(u, v, c.top(u, v))], 0.007, IRON, seg=4)
    k.lathe((u, v, z + R_), [(0.05, 0.0), (0.05, 0.05), (0.0, 0.055)], IRON, 8)


def u_fans(k, c, S, wood=("teak", "#6b4630", 1), m=BRASS, span=0.62):
    """ceiling fans down the middle, between its lamps"""
    v = (c.v0 + c.vb) / 2
    n = max(1, math.ceil((c.u1 - c.u0 - 0.6) / 3.0 - 0.2))
    for i in range(1, n):
        u = c.u0 + 0.3 + (c.u1 - c.u0 - 0.6) * i / n
        z = min(c.top(u, v) - 0.3, 2.66)
        if z < 2.4:
            continue
        k.tube([k.P(u, v, z), k.P(u, v, c.top(u, v))], 0.012, m, seg=4 if k.low else 6)
        k.lathe((u, v, z - 0.05), [(0.0, 0.0), (0.05, 0.004), (0.095, 0.03), (0.095, 0.075), (0.05, 0.1), (0.014, 0.11)], m, 8 if k.low else 16)
        t0 = k.rnd.uniform(0, 1.5)
        for j in range(4):
            x, y = math.cos(t0 + math.pi / 2 * j), math.sin(t0 + math.pi / 2 * j)
            k.board((u + 0.12 * x, v + 0.12 * y, z), (u + span * x, v + span * y, z), (-y * 0.2, x * 0.2, 0.98), 0.13, 0.01, *wood, 0.0, back=True, joint=False)


def u_lattice(k, c, S, m=None, glow="#ffb14a", o=0.42, pitch=0.2, z0=0.32, z1=2.24, wide=1.7):
    """panels of diamond lattice stood off the wall, lit from behind"""
    m = m or look("teak", "#4b2c1c")
    v, w = c.vb - 0.079, 0.028
    if k.low:
        pitch, w = 0.5, 0.06
    for a, b in c.free:
        n = max(1, math.ceil((b - a - 0.1) / wide))
        for i in range(n):
            p, q = a + 0.05 + (b - a - 0.1) * i / n + 0.04, a + 0.05 + (b - a - 0.1) * (i + 1) / n - 0.04
            if q - p < 0.5:
                continue
            P.lit(k, [(p, v - 0.012, z0), (q, v - 0.012, z0), (q, v - 0.012, z1), (p, v - 0.012, z1)], glow, o)
            H, L_ = z1 - z0, q - p
            for r in range(math.ceil((L_ + H) / pitch)):
                x = -H + pitch * (r + 0.5)
                for way in (0, 1):
                    s0, s1 = max(0.0, -x), min(H, L_ - x)      # (how far up its run it is in the panel)
                    if s1 - s0 < 0.03:
                        continue
                    pts = [(x + s0, s0), (x + s1, s1)]
                    if way:
                        pts = [(L_ - t, y) for t, y in pts]
                    k.board((p + pts[0][0], v - 0.034 - 0.012 * way, z0 + pts[0][1]), (p + pts[1][0], v - 0.034 - 0.012 * way, z0 + pts[1][1]), (0, -1, 0), w, 0.012, "teak", "#5a3522", 1, 0.0, joint=False, ends=False, edges=not k.low)
            for (x0, y0), (x1, y1) in (((p, z0), (q, z0)), ((p, z1), (q, z1)), ((p, z0), (p, z1)), ((q, z0), (q, z1))):
                k.board((x0, v - 0.062, y0), (x1, v - 0.062, y1), (0, -1, 0), 0.07, 0.055, "teak", "#4b2c1c", 1, 0.004)


def u_net(k, c, S, floats_=True):
    """a net spread over the wall, floats along its foot"""
    from mathutils import Vector
    a, b = widest(c)
    v = c.vb - 0.079 - 0.04
    n = max(1, round((b - a) / 1.9))
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        sag = lambda s, t, m: Vector((0, 0, -0.26 * 4 * s * (1 - s) * (1 - t * 0.45)))
        k.sheet((p, v - 0.03, 1.2), (q, v - 0.03, 1.2), (q, v, 2.3), (p, v, 2.3), "odds", 3, "#dccaa0", div=9, bow=sag, big=3.0 if k.low else 1.9)
        floats(k, [(p + (q - p) * t, v - 0.05, 1.2 - 0.26 * 4 * t * (1 - t)) for t in (0.08, 0.36, 0.64, 0.92)])


def u_neon(k, c, S, text="MOONRISE", colour="#ff9a5f", h=0.17, ring=None):
    """a name in neon over the shut door"""
    P.neon(k, text, ((c.door[0] + c.door[1]) / 2, c.vb - 0.1, min(c.h - 0.17, 2.36)), h, colour, "#17171a", ring)


def u_mural(k, c, S, names=("mural-sunset",), w=3.0, frame=("teak", "#6b4630", 1)):
    """a picture across the wall in a frame of boards"""
    a, b = widest(c)
    nm = names[0]
    if nm not in PIC:
        return
    w = min(w, b - a - 0.3)
    h = w * PIC[nm]["h"] / PIC[nm]["w"]
    if h > 1.0:
        w, h = w / h, 1.0
    u, z, v = (a + b) / 2, 1.66, c.vb - 0.079 - 0.03
    k.pic(nm, (u, v - 0.004, z), w, h, rough=0.75)
    for p, q in (((u - w / 2 - 0.05, z - h / 2 - 0.03), (u + w / 2 + 0.05, z - h / 2 - 0.03)), ((u - w / 2 - 0.05, z + h / 2 + 0.03), (u + w / 2 + 0.05, z + h / 2 + 0.03)), ((u - w / 2 - 0.03, z - h / 2), (u - w / 2 - 0.03, z + h / 2)), ((u + w / 2 + 0.03, z - h / 2), (u + w / 2 + 0.03, z + h / 2))):
        k.board((p[0], v - 0.02, p[1]), (q[0], v - 0.02, q[1]), (0, -1, 0), 0.07, 0.045, *frame, 0.004)


def u_buoys(k, c, S, colours=(("#d8412a", "#efe9da"), ("#1f3a5f", "#efe9da"), ("#e0a81f", "#efe9da"))):
    """life rings in a row, each from another boat"""
    left = [r for r in sorted(c.free, key=lambda r: r[0] - r[1])[1:] if r[1] - r[0] > 0.85]
    for i, (a, b) in enumerate(left[:3]):
        lifebuoy(k, ((a + b) / 2, c.vb - 0.1, 1.62), 0.35, 0.065, colours=colours[i % 3])


SIGNALS = ("#c8362c", "#efe9da", "#1f4f9a", "#e7b429", "#efe9da", "#1f1f22")


def _up(room, floor, base, door=("pale", None, "#3f6f86"), shut=None, frame="#8f7250", sign=None, ledge=None):
    return dict(room=room, floor=floor, base=base, door=door, shut=shut or door, frame=frame, sign=sign, ledge=ledge)


UP = {
    # coffee and cream, as downstairs, over a checked floor: fans, pictures in brass
    "cream": _up(R(("paint", "#ecdcb8"), ("boards", dict(lay="teak", tint="#7a5236", pick=1, w=0.12)), 1.0, ("teak", "#6b4630", 1), None, None, ["poster-nights", "poster-runners", "poster-fire", "poster-meetme"], (BRASS,), None, [u_fans], kitchen=False),
                 checks("#e6dcc6", "#6b4a34", size=0.5), "#ecdcb8", ("teak", 1, "#6b4630"), None, "#6b4630"),
    # a ship's deck: scrubbed boards underfoot, white ones on the wall and navy to the elbow, signal flags, the sea in a frame
    "deck-house": _up(R(("boards", dict(lay="grey", tint="#ece9df", upright=False, w=0.14)), ("boards", dict(lay="grey", tint="#2b4c78", w=0.12)), 1.0, ("teak", "#9a6236", 1), None, None, [], (BRASS,), None,
                        [(u_mural, dict(names=("mural-sea",), frame=("teak", "#9a6236", 1))), u_buoys, (t_flags, dict(colours=SIGNALS, rows=2, sag=0.3))], kitchen=False),
                      boards("pale", "#c9b48e", w=0.115), "#ece9df", ("grey", None, "#2b4c78"), None, "#9a6236", None, dict(stool="blue", wood=("teak", "#9a6236", 1))),
    # canes and mats, trays from Bolgatanga
    "palm-line": _up(R(("sheet", "mat"), None, 1.0, None, None, None, [], (DARK,), None, [u_baskets], kitchen=False),
                     boards("teak", "#8a6a50", w=0.13), "#c9a565", ("bamboo", None, "#a98a5c"), ("bamboo", None, "#a98a5c"), "#8a5230", None, dict(stool="wood", wood=("teak", "#a9713f", 0))),
    # off old boats: their planks, a net over them, boards and paddles; a blue painted dancing floor
    "beach-bar": _up(R(("boards", dict(lay="boat", upright=False, w=0.16)), None, 1.0, None, None, None, [], (DARK,), None,
                       [u_net, (t_surf, dict(names=("surf-1", "surf-3"))), (t_flags, dict(colours=("#d8693a", "#3f9aa0", "#e7b429", "#efe9da"), rows=2, sag=0.3))], kitchen=False),
                     boards("peel", "#5f97a3", w=0.15), "#6d5c48", ("grey", None, "#c8573a"), ("grey", None, "#c8573a"), "#8f7250"),
    # a canoe over the tables, coral walls, red gold and green
    "the-canoe": _up(R(("paint", "#d08a66"), ("boards", dict(lay="boat", tints=B.BOAT)), 0.95, ("boat", None, None), None, None, ["poster-runners", "poster-meetme", "poster-happybrother"], (DARK,), None, [P.o_canoe, (t_flags, dict(rows=2, sag=0.28))], kitchen=False),
                     boards("pale", "#a5835a", w=0.17), "#d08a66", ("grey", None, "#2f8f9b"), None, "#8f7250", None, dict(stool="log", wood=("pale", "#c4a87e", None))),
    # black boards, a white anchor against them, navy and yellow
    "anchor-house": _up(R(("boards", dict(lay="grey", tint="#5a5f63", upright=False, w=0.16)), ("stripes", ("#24466b", "#24466b", "#e0a81f"), 0.3), 0.7, ("teak", "#8f6238", 1), None, None, [], (IRON,), None, [u_anchor, u_buoys, (P.o_wheel, dict(zz=2.6))], kitchen=False),
                        checks("#24466b", "#d9d2c2", size=0.6), "#4a4f52", ("grey", None, "#dcab2e"), None, "#8f6238", None, dict(stool="steel", wood=("teak", "#8f6238", 1))),
    # the moon it is named for and its phases, a mirror ball over a black and white floor
    "moonrise": _up(R(("paint", "#4a2547"), ("boards", dict(lay="teak", tint="#5a3522", pick=1, w=0.11)), 0.62, COPPER, None, None, [], (COPPER,), None, [u_moon, u_phases, u_ball, u_neon], kitchen=False),
                    checks("#2a2426", "#d9cfc4", stones=("cement", "terrazzo"), size=0.5), "#4a2547", ("teak", 1, "#4b2c1c"), None, "#5a3522"),
    # its screens, lit from behind
    "the-lattice": _up(R(("paint", "#26262a"), None, 1.0, None, None, None, [], (IRON,), None, [u_lattice, (u_fans, dict(wood=("teak", "#4b2c1c", 1), m=IRON))], kitchen=False),
                       boards("teak", "#5f4636", w=0.12), "#26262a", ("teak", 1, "#4b2c1c"), None, "#4b2c1c", None, dict(stool="steel", wood=("teak", "#6b4630", 1))),
    # green over white, wax cloths under the roof
    "palm-court": _up(R(("paint", "#2f6b55"), ("paint", "#f0ebdf"), 1.0, BRASS, None, None, ["poster-meetme", "poster-runners", "poster-nights"], (BRASS,), None, [(P.o_swags, dict(names=("wax-4", "wax-1", "wax-4"), n=3))], kitchen=False),
                      tiles("cement-3"), "#2f6b55", ("teak", 0, "#b98a5a"), None, "#b98a5a"),
}


def upstairs(S, f, z, h, door, window, u0, u1, v0, vb, hole, top):
    """a two-storey bar's upper floor: `z` its level, `h` its wall's height, the door's and the window's (from, to), the
    stair's `hole` in it, `top(u, v)` the roof's underside over the frame's own level"""
    from beach import F
    q = UP.get(S.bid)
    k, was = S.kit, S.kit.f
    k.f = g = F((f.x, f.y, f.w, f.d, f.a), f.z + z)
    d0, d1 = door
    walls = [(u0 + 0.01, d0), (d1, u1 - 0.01)]
    cuts = sorted([(d0 - 0.16, d1 + 0.16), (window[0] - 0.16, window[1] + 0.16)])
    free, at = [], u0 + 0.12
    for a, b in cuts + [(u1 - 0.12, u1)]:
        if a - at > 0.25:
            free.append((at, a))
        at = max(at, b)
    a, b, vh, vt = hole
    inner = (u0 + 0.3, a - 0.1) if a - u0 > u1 - b else (b + 0.1, u1 - 0.3)          # the open floor beside the stair
    c = type("Upstairs", (), dict(f=g, h=h, u0=u0, u1=u1, v0=v0, v1=vb, vb=vb, vc=vb, cs=[(*inner, (v0 + vb) / 2 + 0.35)], door=(d0, d1), shelf=None, free=free, clad=walls, top=staticmethod(lambda u, v: top(u, v) - z), gap=0, hole=None, back_holes=[]))
    print("  upstairs", S.bid, "wall %.2f to %.2f, free" % (u0, u1), ", ".join("%.2f..%.2f" % r for r in free), "front %.2f back %.2f h %.2f" % (v0, vb, h), "stair %.2f..%.2f" % (a, b)) if not k.low else None
    backing(k, c, q["base"])
    q["room"](k, c, S)
    v = vb - 0.079
    shut_door(k, d0, d1, v, door=q["door"], frame=q["frame"], sign=q["sign"])
    shutters(k, window[0], window[1], 0.95, 1.9, v, q["shut"], q["frame"])
    e = 0.02
    for p in ((u0 + e, u1 - e, v0 + e, vh - 0.03), (u0 + e, a - 0.03, vh - 0.03, vt + 0.03), (b + 0.03, u1 - e, vh - 0.03, vt + 0.03), (u0 + e, u1 - e, vt + 0.03, vb - 0.08)):
        if p[1] - p[0] > 0.1 and p[3] - p[2] > 0.1:
            lay_floor(k, q["floor"], *p, 0.0, (u0 + e, u1 - e, v0 + e, vb - 0.08))
    if q["ledge"]:
        u_ledge(k, c, S, upto=(inner[0], inner[1] - 0.1), **q["ledge"])
    k.f = was
    return q


def look_of(key, bid):
    return LOOKS.get(f"{key}:{bid}") or LOOKS.get(bid)
