"""Parliament House of Ghana, in the State House compound: the chamber, one of the two twin halls built in 1965 as the
conference centre for the OAU summit either side of the drive from State House's gate to Job 600 (Parliament moved in
in 1981; the other hall is the State Banquet Hall, blender/landmarks/banquet_hall.py, built with the same `pavilion`
below), its annex of committee rooms to the south-east, the Office of the Speaker on the forecourt, and the forecourt
with its clock tower.

References (looked at only; docs/hero/landmarks/parliament-house.md): visitors' photos on Google Maps (Parliament's
south-west entrance and its west corner, 2022; the Banquet Hall from the air with Parliament beyond, Oct 2016; the
Banquet Hall's front, Apr 2017; a photosphere on the forecourt, Nov 2020); Commons "Ghana Job 600.jpg" (Fkoku, 2017,
CC BY-SA 4.0), both halls either side of the drive; the satellite (Esri, Google 2026).

Each hall is a square of two tall storeys under a low pyramid roof: the roof 54 m a side (OSM's outlines are its edge,
which Google's 2026 imagery agrees with to 1.5 m), overhanging the walls by 3.5 m on a thick pale fascia over a dark
soffit, a dark band of clerestory under it, the eaves at 15 m and the apex at 20.5 m. The walls stand on a sunken base
storey, the entrance level 3 m up. The glazed faces are a grid of glass in frames (light blue on Parliament, white on
the Banquet Hall), two panes and transoms a bay, with broad steps up to the doors; the other faces are hung with two
tiers of vertical grey louvres, glazed bays at the corners. Parliament's roof is a pale sage-grey, its glazed faces to
the south-west (the main entrance) and north-east; the Banquet Hall's roof is a pale sand, its glazed front to the
forecourt. The coats of arms over the doors are left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402


def looks():
    """The pavilions' materials (made after A.reset(), which removes any made before it)."""
    return dict(
        FASCIA=A.op("concrete", "#e7e5de", rough=0.7, wear=0.25),
        SOFFIT=A.op("concrete", "#9a9a8c", rough=0.85, wear=0.35),     # the roof's underside: fair-faced concrete
        BAND=A.op("render", "#2f3336", rough=0.8),
        FRAME=A.op("metal", "#e9e9e5", rough=0.5, metal=0.2, wear=0.15),
        LOUVRE=A.op("metal", "#aab0b3", rough=0.45, metal=0.6, wear=0.2),
        PANEL=A.op("panel", "#b8bbbb", rough=0.6, wear=0.25),
        WHITE=A.op("render", "#ecebe6", rough=0.7, wear=0.25),
        BASE=A.op("render", "#3b3e41", rough=0.85, wear=0.2),
        STEP=A.op("brick", "#9a4b3b", rough=0.85, wear=0.35),
        GLASS=A.gl("#2b3640", 0.45, rooms=True),
        GLASS_B=A.gl("#323a3f", 0.35, rooms=True),
    )


ZB = -3.0                      # walls run this far under the ground
# Heights over the drive at the grand stair's foot (Kobina's photo, 22 Oct 2026, the entrance square on: the stair's 26
# risers, "3, 8, 5, 5, 5 steps to the next level respectively from the bottom", of 0.16 m; the bays scale the rest)
RISER, TREAD = 0.16, 0.33
Z0 = 26 * RISER                # the hall's main floor, on the basement storey (4.16)
ZBANK = 11 * RISER             # the lawns' level at the basement's foot: the landing after the first two flights (1.76)
Z1 = Z0 + 6.5                  # the walls' top: two storeys, the gallery's over the hall's
ZC = Z1 + 0.45                 # the dark clerestory under the roof's underside, set back
ZS = Z1 + 2.6                  # the roof's underside at its edge: it slopes up from over the walls, a wedge
ZF = Z1 + 3.5                  # the fascia's top
RISE = 4.8                     # the pyramid's apex over the fascia (about 10 deg)
CREST = 4.8                    # the solid panel over the entrance


class Frame:
    def __init__(self, c, t):
        self.c, self.t = c, t
        self.n = (-t[1], t[0])

    def p(self, u, v, z):
        return (self.c[0] + self.t[0] * u + self.n[0] * v, self.c[1] + self.t[1] * u + self.n[1] * v, z)


def pavilion(name, c, t, R, roof, faces, steps=(), overhang=4.3, frame="#e9e9e5", step="#9a4b3b", crest=None, finish=True):
    """A pavilion centred at c (site metres), its sides along t and its normal, the roof R metres from the centre to
    each edge. faces: {side: 'glass' | 'louvre'} for the four sides ('+u', '-u', '+v', '-v'); steps: [(side, offset
    along it, width, run)] flights up to the main floor; crest: the glazed side with the solid panel over its doors.
    With finish=False the builders are left open and returned (frame, walls, glass, wall half-size) for more parts.

    The hall stands on a basement storey (grey render under a strip of teal-framed windows, set back under the main
    floor's white slab edge), its walls two storeys between blue pilasters, a dark clerestory set back over them, and
    the roof over all: a wedge whose underside slopes up from over the walls to a thin fascia at its edge, a low pyramid
    on top."""
    globals().update(looks())
    globals()["FRAME"] = A.op("metal", frame, rough=0.5, metal=0.2, wear=0.15)
    globals()["STEP"] = A.op("stone" if step != "#9a4b3b" else "brick", step, rough=0.85, wear=0.35)
    TEALF = A.op("metal", "#3f8f98", rough=0.5, metal=0.3, wear=0.2)
    GREY = A.op("render", "#c9cbc8", rough=0.8, wear=0.3)
    CRESTP = A.op("render", "#a6b4b8", rough=0.6, wear=0.15)
    F = Frame(c, t)
    ob = A.Builder(f"ground-{name}-walls")
    gb = A.Builder(f"ground-{name}-glass")
    W = R - overhang                                  # the walls' half-size

    def quad(b, a, bb, cc, d, mat):
        b.quad(F.p(*a), F.p(*bb), F.p(*cc), F.p(*d), mat)

    def box(b, u0, u1, v0, v1, z0, z1, mat, top=True):
        q = [F.p(u0, v0, z0), F.p(u1, v0, z0), F.p(u1, v1, z0), F.p(u0, v1, z0), F.p(u0, v0, z1), F.p(u1, v0, z1), F.p(u1, v1, z1), F.p(u0, v1, z1)]
        for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []):
            b.face([q[i] for i in f], mat)

    # a side's own frame: s along it (left to right seen from outside), d out from the wall line
    sides = {'-v': ((1, 0), (0, -1)), '+u': ((0, 1), (1, 0)), '+v': ((-1, 0), (0, 1)), '-u': ((0, -1), (-1, 0))}

    def sp(side, s, d, z, half=W):
        (au, av), (nu, nv) = sides[side]
        return (au * s + nu * (half + d), av * s + nv * (half + d), z)

    def sq(b, side, s0, s1, d, z0, z1, mat, half=W):
        b.quad(F.p(*sp(side, s0, d, z0, half)), F.p(*sp(side, s1, d, z0, half)), F.p(*sp(side, s1, d, z1, half)), F.p(*sp(side, s0, d, z1, half)), mat)

    def sbox(b, side, s0, s1, d0, d1, z0, z1, mat):
        """a box against the wall: its face out, its two ends and its top"""
        sq(b, side, s0, s1, d1, z0, z1, mat)
        p00, p01 = sp(side, s0, d0, 0), sp(side, s0, d1, 0)
        p10, p11 = sp(side, s1, d0, 0), sp(side, s1, d1, 0)
        b.quad(F.p(p01[0], p01[1], z0), F.p(p00[0], p00[1], z0), F.p(p00[0], p00[1], z1), F.p(p01[0], p01[1], z1), mat)
        b.quad(F.p(p10[0], p10[1], z0), F.p(p11[0], p11[1], z0), F.p(p11[0], p11[1], z1), F.p(p10[0], p10[1], z1), mat)
        b.quad(F.p(p00[0], p00[1], z1), F.p(p10[0], p10[1], z1), F.p(p11[0], p11[1], z1), F.p(p01[0], p01[1], z1), mat)

    ZM = Z0 + 3.4                                     # the gallery's floor: the middle transom band
    for side, kind in faces.items():
        # the basement: grey render set back under the main floor's slab edge, a strip of teal-framed windows at its top
        sq(ob, side, -W + 0.4, W - 0.4, -0.4, ZB, Z0 - 1.05, GREY)
        sq(gb, side, -W + 0.4, W - 0.4, -0.45, Z0 - 1.05, Z0 - 0.3, GLASS_B)
        nb = int((2 * W - 0.8) / 2.0)
        for k in range(nb + 1):
            s = -W + 0.4 + (2 * W - 0.8) * k / nb
            sq(ob, side, s - 0.18, s + 0.18, -0.38, Z0 - 1.05, Z0 - 0.3, TEALF)
        sq(ob, side, -W + 0.4, W - 0.4, -0.38, Z0 - 0.3, Z0 - 0.22, TEALF)
        # the main floor's slab edge, white, standing a little proud; the walls' top beam the same
        sq(ob, side, -W - 0.15, W + 0.15, 0.15, Z0 - 0.22, Z0 + 0.12, WHITE)
        quad(ob, *[sp(side, s_, d, Z0 - 0.22, W) for s_, d in ((W + 0.15, 0.15), (-W - 0.15, 0.15), (-W + 0.4, -0.4), (W - 0.4, -0.4))], WHITE)
        sq(ob, side, -W - 0.15, W + 0.15, 0.15, Z1 - 0.32, Z1, WHITE)
        quad(ob, *[sp(side, s_, d, Z1, W) for s_, d in ((-W - 0.15, 0.15), (W + 0.15, 0.15), (W - 1.0, -1.0), (-W + 1.0, -1.0))], WHITE)
        # the clerestory: dark, set back 1 m over the walls, up to the roof's underside
        sq(ob, side, -W + 1.0, W - 1.0, -1.0, Z1, ZC + 0.05, BAND)
        full = side == crest
        a0, a1 = (-W, W) if full else (-W + 5.0, W - 5.0)
        if not full:
            for s0, s1 in ((-W, a0), (a1, W)):
                sq(ob, side, s0, s1, 0.0, Z0 + 0.12, Z1 - 0.32, PANEL)
        if kind == 'glass':
            # bays between blue pilasters: in each, a row of two small panes at the top, two tall windows, a band of
            # dark transom panes at the gallery floor, and below it two windows or white panels in turn (the door
            # bays either side of the crest glazed to the floor); the crest a solid panel, the doors under it
            nbay = 8 if full else int((a1 - a0) / 2.6)
            bw = ((a1 - a0) - (CREST if full else 0.0)) / (2 * nbay if full else nbay)
            bays = []
            if full:
                for k in range(nbay):
                    bays.append((a0 + bw * k, a0 + bw * (k + 1), 'D' if k == nbay - 1 else ('W' if k % 2 == 0 else 'P')))
                for k in range(nbay):
                    s0 = CREST / 2 + bw * k
                    bays.append((s0, s0 + bw, 'D' if k == 0 else ('W' if k % 2 == 1 else 'P')))
            else:
                bays = [(a0 + bw * k, a0 + bw * (k + 1), 'W' if k % 2 == 0 else 'P') for k in range(nbay)]
            zt0 = Z1 - 0.32
            for (s0, s1, low) in bays:
                m = (s0 + s1) / 2
                sq(gb, side, s0, s1, -0.15, Z0 + 0.12, zt0, GLASS)
                # upper storey: the small panes' row (Z1-1.0), the tall windows (ZM+0.45..Z1-1.0)
                for z in (zt0 - 0.68, ZM + 0.5):
                    sq(ob, side, s0, s1, 0.02, z - 0.06, z + 0.06, WHITE)
                sq(ob, side, m - 0.05, m + 0.05, 0.02, ZM + 0.5, zt0, WHITE)
                # the gallery floor's band: dark panes between white frames
                sq(ob, side, s0, s1, 0.02, ZM - 0.32, ZM - 0.2, WHITE)
                # lower storey
                if low == 'P':
                    sq(ob, side, s0 + 0.12, s1 - 0.12, 0.0, Z0 + 0.12, ZM - 0.32, WHITE)
                    sq(ob, side, m - 0.03, m + 0.03, 0.01, Z0 + 0.12, ZM - 0.32, PANEL)
                elif low == 'W':
                    for z in (Z0 + 0.55, ZM - 0.32):
                        sq(ob, side, s0, s1, 0.02, z - 0.06, z + 0.06, WHITE)
                    sq(ob, side, m - 0.05, m + 0.05, 0.02, Z0 + 0.55, ZM - 0.32, WHITE)
                else:
                    sq(ob, side, s0, s1, 0.02, Z0 + 2.6, Z0 + 2.72, WHITE)
                    sq(ob, side, m - 0.04, m + 0.04, 0.02, Z0 + 0.12, Z0 + 2.6, WHITE)
            # the blue pilasters at every bay's edge, full height, standing out
            edges = sorted({round(b[0], 3) for b in bays} | {round(b[1], 3) for b in bays})
            for s in edges:
                sbox(ob, side, s - 0.13, s + 0.13, 0.0, 0.22, Z0 + 0.12, Z1 - 0.32, FRAME)
            if full:
                # the crest's solid grey-blue panel over the gallery band (the coat of arms on it left out); the doors
                # under it behind a steel grille, a strip of kente over them
                sq(ob, side, -CREST / 2, CREST / 2, 0.05, ZM - 0.2, zt0, CRESTP)
                sq(ob, side, -CREST / 2, CREST / 2, 0.02, ZM - 0.32, ZM - 0.2, WHITE)
                sq(ob, side, -CREST / 2 + 0.3, CREST / 2 - 0.3, 0.06, Z0 + 2.75, Z0 + 3.0, A.op("render", "#d8a828", rough=0.7))
                n_ = 18
                for k in range(n_ + 1):
                    s = -CREST / 2 + 0.3 + (CREST - 0.6) * k / n_
                    sq(ob, side, s - 0.02, s + 0.02, 0.04, Z0 + 0.12, Z0 + 2.7, A.op("metal", "#9aa0a4", rough=0.4, metal=0.8))
        else:
            # two tiers of vertical grey louvres over the glass, 0.6 m apart, standing 0.5 m out; glazed bays at the ends
            sq(gb, side, a0, a1, -0.2, Z0 + 0.12, Z1 - 0.32, GLASS_B)
            n = int((a1 - a0 - 6.0) / 0.6)
            for k in range(n + 1):
                s = a0 + 3.0 + (a1 - a0 - 6.0) * k / n
                sq(ob, side, s - 0.05, s + 0.25, 0.5, Z0 + 0.4, Z1 - 0.5, LOUVRE)
                b0, b1 = sp(side, s + 0.25, 0.0, 0.0), sp(side, s + 0.25, 0.5, 0.0)
                ob.quad(F.p(b1[0], b1[1], Z0 + 0.4), F.p(b0[0], b0[1], Z0 + 0.4), F.p(b0[0], b0[1], Z1 - 0.5), F.p(b1[0], b1[1], Z1 - 0.5), LOUVRE)
            for s0, s1 in ((a0, a0 + 3.0), (a1 - 3.0, a1)):
                for z in (Z0 + 3.0, ZM + 0.5):
                    sq(ob, side, s0, s1, 0.08, z - 0.1, z + 0.1, FRAME)
            sq(ob, side, a0, a1, 0.52, ZM - 0.3, ZM + 0.3, LOUVRE)

    # the roof: its underside a wedge sloping up from over the clerestory (1 m inside the walls) to the edge, the fascia,
    # the pyramid
    sq_ring = lambda h: [F.p(-h, -h, 0), F.p(h, -h, 0), F.p(h, h, 0), F.p(-h, h, 0)]
    ring, inner = sq_ring(R), sq_ring(W - 1.0)
    for k in range(4):
        a, b = ring[k], ring[(k + 1) % 4]
        ia, ib = inner[k], inner[(k + 1) % 4]
        ob.quad((ia[0], ia[1], ZC), (a[0], a[1], ZS), (b[0], b[1], ZS), (ib[0], ib[1], ZC), SOFFIT)     # the underside
        ob.quad((a[0], a[1], ZS), (b[0], b[1], ZS), (b[0], b[1], ZF), (a[0], a[1], ZF), FASCIA)        # the fascia (out)
    ob.polygon([(p[0], p[1]) for p in inner][::-1], ZC, SOFFIT)                                        # (closing it)
    apex = F.p(0, 0, ZF + RISE)
    n = 6                                              # each face in strips, so the ribbed metal reads
    for k in range(4):
        a, b = ring[k], ring[(k + 1) % 4]
        for j in range(n):
            f0, f1 = j / n, (j + 1) / n
            p0 = (a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0, ZF)
            p1 = (a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1, ZF)
            ob.face([p0, p1, apex], roof)
    # simple flights up to the main floor (the Banquet Hall's), risers of 0.16 m
    for side, off, wdt, run in steps:
        nst = round(Z0 / RISER)
        for k in range(nst):
            d0 = run * (1 - k / nst)
            d1 = run * (1 - (k + 1) / nst)
            z = Z0 * (k + 1) / nst
            q = [sp(side, off - wdt / 2, d1, 0.0), sp(side, off + wdt / 2, d1, 0.0), sp(side, off + wdt / 2, d0, 0.0), sp(side, off - wdt / 2, d0, 0.0)]
            pts = [(p[0], p[1]) for p in q]
            ob.face([F.p(x, y, z) for x, y in pts[::-1]], STEP)                                     # the tread
            ob.quad(F.p(*pts[2], z), F.p(*pts[3], z), F.p(*pts[3], z - Z0 / nst), F.p(*pts[2], z - Z0 / nst), STEP)  # the riser
        for s in (off - wdt / 2 - 1.0, off + wdt / 2):
            q0, q1 = sp(side, s, 0.0, 0.0), sp(side, s + 1.0, run, 0.0)
            box(ob, min(q0[0], q1[0]), max(q0[0], q1[0]), min(q0[1], q1[1]), max(q0[1], q1[1]), ZB, Z0 + 0.9, STEP)
    if not finish:
        return F, ob, gb, W
    ob.done()
    gb.done()


FLAGS = []


def flag(P, u, v, z0, h=10.0):
    """A white flagpole h metres tall at (u, v) of the frame P with Ghana's flag, for the game's flag asset (it flies
    with the wind: A.write_flags); its foot z0 over the terrain (the yard and the banks follow it)."""
    x, y, _ = P(u, v, 0)
    FLAGS.append({"x": x, "y": y, "z": z0, "on": "ground", "h": h, "d": 0.12, "finish": 1, "plinth": False,
                  "fly": 1.8 if h < 11 else 2.4, "hoist": 1.2 if h < 11 else 1.6, "design": "ghana"})


def urn(b, P, u, v, z0):
    """A terracotta urn on the plaza's edge."""
    x, y, _ = P(u, v, 0)
    U = A.op("render", "#a5442f", rough=0.75, wear=0.3)
    b.lathe(x, y, [(0.28, z0, U), (0.46, z0 + 0.3, U), (0.5, z0 + 0.65, U), (0.36, z0 + 0.98, U), (0.42, z0 + 1.08, U),
                   (0.0, z0 + 1.0, A.op("render", "#4a3a2c", rough=0.95))], seg=8)


if __name__ == "__main__":
    A.reset()
    SITE = A.site("parliament-house")
    T = (0.7432, -0.6691)
    PC = (-10.0, 7.9)
    GRANITE = A.op("stone", "#a89e90", rough=0.8, wear=0.3)
    RUNNER = A.op("stone", "#5b5856", rough=0.7, wear=0.2)
    INLAY = A.op("stone", "#3f4245", rough=0.6, wear=0.15)
    LAWN = A.op("lawn", "#6f8a45")
    FLOWERS = [A.op("turf", "#c8443a", rough=0.9), A.op("turf", "#e08a3a", rough=0.9), A.op("turf", "#d86a8a", rough=0.9)]
    plants = []

    # ------------------------------------------------------------------------------------ the chamber's hall
    # on OSM's square (way 25413931's main part), its sides along 132 deg; glazed to the SW (the entrance, under the
    # crest) and the NE, louvred to the NW and SE
    F, ob, gb, W = pavilion("midparl", PC, T, 27.05, A.op("ribbed", "#b8bba8", rough=0.5, metal=0.3, wear=0.3),
                            {'-v': 'glass', '+u': 'louvre', '+v': 'glass', '-u': 'louvre'},
                            frame="#5f8fb2", crest='-v', finish=False)

    def hq(a, b, c, d, mat, bld=ob):
        bld.quad(F.p(*a), F.p(*b), F.p(*c), F.p(*d), mat)

    def hbox(u0, u1, v0, v1, z0, z1, mat, top=True, bld=ob):
        q = [F.p(u0, v0, z0), F.p(u1, v0, z0), F.p(u1, v1, z0), F.p(u0, v1, z0), F.p(u0, v0, z1), F.p(u1, v0, z1), F.p(u1, v1, z1), F.p(u0, v1, z1)]
        for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []):
            bld.face([q[i] for i in f], mat)

    # The grand stair on the SW face, five flights from the entrance terrace (3 m up) to the drive: the top flight in
    # three between planters with palms, then four broad flights with a dark runner, the third landing (the apron) with
    # the black inlay; flowered planter cheeks stepping down both sides. v runs out from the hall (negative), u along it.
    FOLIAGE = A.op("turf", "#4f7a34", rough=0.95)

    def planter_top(u0, u1, v0, v1, z, seed):
        """A planter's top: foliage, with patches of flowers (red, orange, pink) along it"""
        n = max(2, int(abs(v1 - v0) / 0.9))
        for k in range(n):
            a, b = v0 + (v1 - v0) * k / n, v0 + (v1 - v0) * (k + 1) / n
            m = FLOWERS[(seed + k) % 3] if (seed + k) % 3 == 0 else FOLIAGE
            hq((u0, a, z), (u1, a, z), (u1, b, z), (u0, b, z), m)

    # The grand stair from the drive to the main floor, as Kobina counted it from the bottom: 3 steps to the apron (its
    # dark inlay), 8 to the landing at the lawns' level, then three flights side by side between planters with palms,
    # each 5, 5 and 5 steps with a short landing between. A dark runner down the middle of the broad flights; flowered
    # planter cheeks down both sides, splaying out towards the foot.
    def flight(v0, z0, n, halves, runner=None):
        """n steps down from (v0, z0) away from the hall, across the u ranges `halves`; returns the foot (v, z)"""
        for k in range(n):
            za, zb = z0 - RISER * k, z0 - RISER * (k + 1)
            va, vb = v0 - TREAD * k, v0 - TREAD * (k + 1)
            for (u0, u1) in halves:
                cuts = [u0, u1]
                if runner and u0 < -runner < u1:
                    cuts = [u0, -runner, runner, u1]
                for (c0, c1) in zip(cuts, cuts[1:]):
                    m = RUNNER if runner and abs((c0 + c1) / 2) < runner else GRANITE
                    hq((c0, va, zb), (c1, va, zb), (c1, va, za), (c0, va, za), m)       # the riser
                    hq((c0, vb, zb), (c1, vb, zb), (c1, va, zb), (c0, va, zb), m)       # the tread
        return v0 - TREAD * n, z0 - RISER * n

    def slab(u0, u1, v0, v1, z, mat=GRANITE):
        hbox(u0, u1, min(v0, v1), max(v0, v1), ZB, z, mat)

    BUSHES = []                                         # round clipped bushes (the game's hedges, a ring each): u, v, z, r
    TOP = [(-6.7, -3.7), (-2.5, 2.5), (3.7, 6.7)]       # the three top flights
    PL = [(-3.7, -2.5), (2.5, 3.7)]                     # the planters between them
    v, z = -W, Z0
    slab(-6.7, 6.7, v - 1.2, v, Z0)                     # the threshold before the doors
    v -= 1.2
    groups = []                                         # each 5-step flight: its top (v, z), its foot v, its landing's end v
    for g in range(3):
        g0 = (v, z)
        v, z = flight(v, z, 5, TOP, runner=1.2)
        vf = v
        if g < 2:
            slab(-6.7, 6.7, v - 0.8, v, z)              # the short landings
            v -= 0.8
        groups.append((g0[0], g0[1], vf, v))
    # the planters between the flights step down with them: a box a flight, its top 0.45 m over the flight's top step,
    # flowered, a palm in each
    for (u0, u1) in PL:
        for k, (va, za, vf, vl) in enumerate(groups):
            slab(u0, u1, vl, va, za + 0.45)
            planter_top(u0 + 0.08, u1 - 0.08, vl + 0.1, va - 0.1, za + 0.47, int(u0) + 20 + k)
            plants.append(("palm", *F.p((u0 + u1) / 2, (va + vl) / 2, 0)[:2], 0.3))
    # the outer balustrades: steel pipes on posts down both outer edges of the side flights, painted in the national
    # colours in bands (red, gold, green)
    RED, GOLD, GREEN = A.op("metal", "#c8102e", rough=0.4, metal=0.3), A.op("metal", "#f2c418", rough=0.4, metal=0.3), A.op("metal", "#00704a", rough=0.4, metal=0.3)
    BANDS = (RED, GOLD, GREEN)

    def pipe(p, q, w, mat):
        """a square bar from p to q in the hall's frame (u, v, z), w across"""
        du, dv, dz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
        ln = math.sqrt(du * du + dv * dv + dz * dz)
        t = (du / ln, dv / ln, dz / ln)
        s_ = (-t[1], t[0], 0.0) if abs(t[2]) < 0.99 else (1.0, 0.0, 0.0)
        sl = math.hypot(s_[0], s_[1]) or 1.0
        s_ = (s_[0] / sl, s_[1] / sl, 0.0)
        up = (t[1] * s_[2] - t[2] * s_[1], t[2] * s_[0] - t[0] * s_[2], t[0] * s_[1] - t[1] * s_[0])
        c = lambda o, a, b: F.p(o[0] + s_[0] * a + up[0] * b, o[1] + s_[1] * a + up[1] * b, o[2] + s_[2] * a + up[2] * b)
        ring = [(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)]
        for k in range(4):
            (a0, b0), (a1, b1) = ring[k], ring[(k + 1) % 4]
            ob.quad(c(p, a0, b0), c(p, a1, b1), c(q, a1, b1), c(q, a0, b0), mat)

    for su in (-6.55, 6.55):
        # the rail's line: 0.95 m over the nosings, down each flight, level over the landings
        line = [(-W - 1.2 + 0.3, Z0 + 0.95)]
        for (va, za, vf, vl) in groups:
            line += [(va, za + 0.95), (vf + TREAD, za - RISER * 4 + 0.95), (vf, za - RISER * 5 + 0.95), (vl, za - RISER * 5 + 0.95)]
        pts3 = [(su, vv, zz) for vv, zz in line]
        k = 0
        for a_, b_ in zip(pts3, pts3[1:]):
            L_ = math.dist(a_, b_)
            if L_ < 0.05:
                continue
            n_ = max(1, round(L_ / 0.9))
            for j in range(n_):
                pa = tuple(a_[i] + (b_[i] - a_[i]) * j / n_ for i in range(3))
                pb = tuple(a_[i] + (b_[i] - a_[i]) * (j + 1) / n_ for i in range(3))
                pipe(pa, pb, 0.06, BANDS[k % 3])
                k += 1
        # posts every second of the line's points and at its ends, painted too
        for j, (vv, zz) in enumerate(line):
            pipe((su, vv, zz - 0.95), (su, vv, zz), 0.05, BANDS[j % 3])
    V_L2 = v
    slab(-12.0, 12.0, v - 1.6, v, z)                    # the landing at the lawns' level
    v -= 1.6
    v, z = flight(v, z, 8, [(-12.0, 12.0)], runner=1.75)
    V_APRON = v
    APRON = 8.0
    slab(-12.6, 12.6, v - APRON, v, z)                  # the apron
    zi = z + 0.01                                       # its dark inlay: a bar, its ends turned up towards the hall
    for (u0, u1, a0_, a1_) in ((-8.2, 8.2, -4.6, -3.2), (-8.2, -6.4, -3.2, -2.0), (6.4, 8.2, -3.2, -2.0),
                                (-8.9, -8.2, -4.1, -3.7), (8.2, 8.9, -4.1, -3.7)):
        hq((u0, v + a0_, zi), (u1, v + a0_, zi), (u1, v + a1_, zi), (u0, v + a1_, zi), INLAY)
    v -= APRON
    v, z = flight(v, z, 3, [(-13.0, 13.0)], runner=2.3)
    V_FOOT = v
    # the cheeks: planter boxes stepping down beside the 8-step flight, the apron and the foot, and boxes of shrubs at
    # the landing's ends
    for sgn in (-1, 1):
        for (va, vb, hw, ztop) in ((V_L2 - 1.6, V_APRON, 12.0, ZBANK + 0.5), (V_APRON, V_APRON - APRON / 2, 12.6, 3 * RISER + 0.9),
                                   (V_APRON - APRON / 2, V_APRON - APRON, 12.9, 3 * RISER + 0.7), (V_APRON - APRON, V_FOOT, 13.0, 0.6)):
            u0, u1 = sorted((sgn * hw, sgn * (hw + 1.1)))
            slab(u0, u1, vb, va, ztop)
            planter_top(u0 + 0.08, u1 - 0.08, vb + 0.1, va - 0.1, ztop + 0.02, int(va) + sgn)
        u0, u1 = sorted((sgn * 8.0, sgn * 12.0))
        slab(u0, u1, V_L2 - 1.6 + 0.2, V_L2 + 0.6, ZBANK + 0.45)
        planter_top(u0 + 0.1, u1 - 0.1, V_L2 - 1.4, V_L2 + 0.5, ZBANK + 0.47, 7)
        BUSHES.append((sgn * 9.6, V_L2 - 0.5, ZBANK + 0.47, 0.9))

    # the lawn banks round the hall: rising from the drives to the basement's foot (ZBANK), with bands of clipped
    # duranta hedge; on the SW either side of the stair, on the NW to the plaza's road

    # (the banks follow the terrain, so the game's hedges, which stand on the terrain plus their lift, sit on them)
    kb = A.Builder("drape_parl-banks")

    def bank(u0, u1, v0, v1, z_at, step=5.0):
        """A lawn over the box, its height z_at(u, v) over the terrain, cut into quads of `step` metres."""
        nu, nv = max(1, int(math.ceil((u1 - u0) / step))), max(1, int(math.ceil((v1 - v0) / step)))
        for i in range(nu):
            for j in range(nv):
                a0, a1 = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
                b0, b1 = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
                hq((a0, b0, z_at(a0, b0)), (a1, b0, z_at(a1, b0)), (a1, b1, z_at(a1, b1)), (a0, b1, z_at(a0, b1)), LAWN, bld=kb)

    hedges = []

    def hedge(pts, lift=0.0, P=None, h=0.7, w=0.6, plant=0, trim=0.9):
        """A clipped hedge along a polyline (u, v of the frame P), handed to the game's hedges (golden duranta)"""
        P = P or F.p
        hedges.append(([P(u, v, 0)[:2] for u, v in pts], h, w, plant, 0, trim, 0.0, lift))

    U_ROAD_NW, V_ROAD_SW = -40.7, V_FOOT                # the drives' edges on the NW and the SW
    zsw = lambda u, v: ZBANK * max(0.0, min(1.0, (v - V_ROAD_SW) / (-W - 1.5 - V_ROAD_SW)))
    znw = lambda u, v: ZBANK * max(0.0, min(1.0, (u - U_ROAD_NW) / (-W - 1.5 - U_ROAD_NW)))
    # SW, either side of the stair (to the W corner, and to the annex on the E)
    bank(U_ROAD_NW, -15.2, V_ROAD_SW, -W, lambda u, v: min(zsw(u, v), znw(u, v)))
    bank(15.2, W + 3.0, V_ROAD_SW, -W, zsw)
    # NW, along the louvred face to the plaza's road
    bank(U_ROAD_NW, -W, -W, W + 3.0, znw)
    # hedge bands on the banks, each where the bank is at one height along it (the SW bank's west part meets the NW
    # bank's slope: a band starts where that is no lower than its own)
    inv_nw = lambda z: U_ROAD_NW + (z / ZBANK) * (-W - 1.5 - U_ROAD_NW)        # u where the NW bank reaches z
    inv_sw = lambda z: V_ROAD_SW + (z / ZBANK) * (-W - 1.5 - V_ROAD_SW)        # v where the SW bank reaches z
    for vv in (-W - 1.6,):                                                      # on the SW bank, along the basement's foot
        z = zsw(0.0, vv)
        hedge([(max(U_ROAD_NW + 2.0, inv_nw(z) + 0.5), vv), (-16.0, vv)], z)
        hedge([(16.0, vv), (W + 2.0, vv)], z)
    for uu in (-W - 1.6, -W - 7.5, -W - 13.0):                                  # on the NW bank
        z = znw(uu, 0.0)
        hedge([(uu, max(-W + 1.0, inv_sw(z) + 0.5)), (uu, W + 2.0)], z)
    for (bu, bv, bz, br) in BUSHES + [(-14.5, -W - 3.2, zsw(0, -W - 3.2), 1.1), (14.5, -W - 3.2, zsw(0, -W - 3.2), 1.0)]:
        hedges.append(([F.p(bu + br * math.cos(2 * math.pi * k / 12), bv + br * math.sin(2 * math.pi * k / 12), 0)[:2] for k in range(13)],
                       1.1, 1.0, 1, 1, 0.8, 0.0, bz))
    # palms on the banks, and the two flags either side of the stair's foot
    for (pu, pv) in ((-20.0, -W - 4.5), (18.0, -W - 4.5), (-W - 4.5, -10.0), (-W - 4.5, 12.0)):
        plants.append(("palm", *F.p(pu, pv, 0)[:2], 0.6))
    for su in (-17.5, 17.5):
        flag(F.p, su, V_FOOT + 3.0, zsw(su, V_FOOT + 3.0), h=12.0)
    ob.done()
    gb.done()
    kb.done()

    # the annex south-east of it: committee rooms and offices of two storeys under two teal roofs, on OSM's outline
    ab = A.Builder("ground-midparl-annex")
    agb = A.Builder("ground-midparl-annexglass")
    TEAL = A.op("ribbed", "#3f9c8f", rough=0.5, metal=0.3, wear=0.25)
    AW = A.op("render", "#ecebe6", rough=0.75, wear=0.3)
    for (u0, u1, v0, v1, h) in ((29.0, 44.0, -27.0, -4.0, 8.0), (29.0, 46.0, -3.0, 27.0, 8.0)):
        pts = [F.p(u0, v0, 0), F.p(u1, v0, 0), F.p(u1, v1, 0), F.p(u0, v1, 0)]
        ab.prism([(p[0], p[1]) for p in pts], ZB, h, AW)
        # ribbon windows on the long faces, two storeys
        for z in (1.2, 4.6):
            for (a, b) in ((pts[1], pts[2]), (pts[3], pts[0])):
                agb.quad((a[0], a[1], z), (b[0], b[1], z), (b[0], b[1], z + 1.8), (a[0], a[1], z + 1.8), looks()["GLASS"])
        # a low hipped roof in teal, eaves 0.8 m out
        rect = [F.p(u0, v0, 0)[:2], F.p(u1, v0, 0)[:2], F.p(u1, v1, 0)[:2], F.p(u0, v1, 0)[:2]]
        ab.hip_roof(rect, h, 1.8, 0.8, TEAL, fascia=AW)
    ab.done()
    agb.done()

    # ------------------------------------------------------------------------------------ the Office of the Speaker
    # The white building on the forecourt (OSM way 584458750, 47.1 x 14.4 m, its front to the south-west): a blue
    # plinth, a ground storey of small square windows with the entrance stepping forward in the middle, a veranda of
    # white columns along the upper storey with tall blue-framed windows behind, a red tile hipped roof on a blue fascia,
    # a round stair tower at the back. Frame: u along the front from its middle, v back from the front.
    FB = Frame((-44.6, 87.5), T)
    fb = A.Builder("ground-midfront-walls")
    fg = A.Builder("ground-midfront-glass")
    LK = looks()
    BLUEP = A.op("render", "#5f90c0", rough=0.7, wear=0.25)
    TILE = A.op("tile", "#b5502f", rough=0.8, wear=0.3)
    BLUEF = A.op("metal", "#3f6f9f", rough=0.5, metal=0.4)
    FW = A.op("render", "#f0eee8", rough=0.75, wear=0.3)
    HL, DEP = 23.55, 14.4
    Z1F, Z2F, ZEF = 5.4, 5.7, 10.2           # the upper storey's floor, its slab's top, the eaves

    def fq(b, a, c, d, e, mat):
        b.quad(FB.p(*a), FB.p(*c), FB.p(*d), FB.p(*e), mat)

    def fbox(b, u0, u1, v0, v1, z0, z1, mat, top=True):
        q = [FB.p(u0, v0, z0), FB.p(u1, v0, z0), FB.p(u1, v1, z0), FB.p(u0, v1, z0), FB.p(u0, v0, z1), FB.p(u1, v0, z1), FB.p(u1, v1, z1), FB.p(u0, v1, z1)]
        for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []):
            b.face([q[i] for i in f], mat)

    # the ground storey's walls on a blue plinth; the upper storey's front wall set back 3 m behind the veranda
    fbox(fb, -HL, HL, 0.0, DEP - 1.0, ZB, 1.2, BLUEP, top=False)
    fbox(fb, -HL, HL, 0.0, DEP - 1.0, 1.2, Z1F, FW, top=False)
    fbox(fb, -HL, HL, 3.0, DEP - 1.0, Z2F, ZEF, FW, top=False)
    fbox(fb, -HL - 0.3, HL + 0.3, -0.6, DEP - 0.7, Z1F, Z2F, FW)           # the veranda's floor slab
    nb = 12
    for k in range(nb + 1):
        uu = -HL + 2 * HL * k / nb
        fbox(fb, uu - 0.32, uu + 0.32, -0.4, 0.24, Z2F, ZEF, FW)              # the veranda's columns
        if k < nb:
            cu = uu + HL / nb
            fq(fg, (cu - 1.1, 2.95, Z2F + 0.5), (cu + 1.1, 2.95, Z2F + 0.5), (cu + 1.1, 2.95, ZEF - 0.9), (cu - 1.1, 2.95, ZEF - 0.9), LK["GLASS"])
            fbox(fb, cu - 1.25, cu + 1.25, 2.85, 3.0, Z2F + 0.35, Z2F + 0.5, BLUEF)
            for s in (-1.25, -0.06, 1.13):
                fbox(fb, cu + s, cu + s + 0.12, 2.85, 3.0, Z2F + 0.5, ZEF - 0.9, BLUEF, top=False)
            # the balustrade between the columns, and the small square windows of the ground storey
            fbox(fb, uu + 0.22, uu + 2 * HL / nb - 0.22, -0.55, -0.4, Z2F, Z2F + 1.0, FW)
            if abs(cu) > 5.0:
                fq(fg, (cu - 0.45, -0.03, 3.0), (cu + 0.45, -0.03, 3.0), (cu + 0.45, -0.03, 3.9), (cu - 0.45, -0.03, 3.9), LK["GLASS"])
    # the back and the ends: two rows of windows
    for k in range(10):
        cu = -HL + 2 * HL * (k + 0.5) / 10
        for z0, z1 in ((2.0, 4.0), (6.6, 9.0)):
            fq(fg, (cu + 1.0, DEP - 0.97, z0), (cu - 1.0, DEP - 0.97, z0), (cu - 1.0, DEP - 0.97, z1), (cu + 1.0, DEP - 0.97, z1), LK["GLASS"])
    # the entrance: a block stepping forward in the middle, a dark doorway, a flight of blue steps
    fbox(fb, -4.5, 4.5, -3.0, 0.0, 1.2, Z1F, FW)
    fq(fg, (-1.6, -3.03, 1.2), (1.6, -3.03, 1.2), (1.6, -3.03, 4.4), (-1.6, -3.03, 4.4), LK["GLASS"])
    for k in range(6):
        fbox(fb, -6.0, 6.0, -3.0 - 0.45 * (6 - k), -3.0, ZB, 1.2 * (k + 1) / 6, BLUEP)
    # the red tile hipped roof, eaves 1.4 m out, on a blue fascia
    rect = [FB.p(-HL, -0.6, 0)[:2], FB.p(HL, -0.6, 0)[:2], FB.p(HL, DEP - 1.0, 0)[:2], FB.p(-HL, DEP - 1.0, 0)[:2]]
    fb.hip_roof(rect, ZEF, 3.6, 1.4, TILE, fascia=BLUEF)
    # the round stair tower at the back, a little over the eaves, under a low cone of the same tiles
    sc = FB.p(0.0, DEP - 1.0 + 2.6, 0)
    fb.lathe(sc[0], sc[1], [(3.0, ZB, FW), (3.0, ZEF + 1.2, FW), (3.6, ZEF + 1.2, TILE), (0.0, ZEF + 3.2, TILE)], seg=16)
    for k in range(3):
        a = math.pi / 2 + (k - 1) * 0.5
        for z in (3.0, 7.6):
            x, y = sc[0] + 3.02 * math.cos(a + math.atan2(T[1], T[0])), sc[1] + 3.02 * math.sin(a + math.atan2(T[1], T[0]))
            dx, dy = -math.sin(a + math.atan2(T[1], T[0])) * 0.45, math.cos(a + math.atan2(T[1], T[0])) * 0.45
            fg.quad((x - dx, y - dy, z), (x + dx, y + dy, z), (x + dx, y + dy, z + 1.6), (x - dx, y - dy, z + 1.6), LK["GLASS"])
    fb.done()
    fg.done()

    # ------------------------------------------------------------------------------------ the front yard
    # In a frame on the plaza's middle (u along the buildings' 132 deg, v towards the Speaker's door), from the
    # satellite: the plaza 46 m square, granite with a dark star either side of the clock pylon and a round fountain at
    # either hand; the Speaker's forecourt beyond it; to the SW the two lawns either side of the central path down to the
    # drive, bordered with clipped duranta, a round bed in each, casuarinas; lawn strips with flag rows and terracotta
    # urns along the plaza's two long sides, to the drives on the NW and SE. Everything here follows the ground.
    FC = Frame((-69.8, 63.1), T)
    yb = A.Builder("drape_parl-yard")
    PAVE = A.op("stone", "#c4b8aa", rough=0.85, wear=0.35)
    STAR = A.op("stone", "#4a4d50", rough=0.7)
    PATH = A.op("stone", "#cbbfae", rough=0.85, wear=0.35)
    WATER = A.op("tile", "#4f8e98", rough=0.08)
    STONE = A.op("stone", "#958c82", rough=0.7, wear=0.3)
    SOIL = A.op("render", "#5a4632", rough=0.95)
    CLOCK = A.op("metal", "#1c2024", rough=0.4, metal=0.3)
    GOLD = A.op("metal", "#b8913e", rough=0.35, metal=0.9)

    def ground(u0, u1, v0, v1, mat, z=0.06, step=6.0):
        nu, nv = max(1, int(math.ceil((u1 - u0) / step))), max(1, int(math.ceil((v1 - v0) / step)))
        for i in range(nu):
            for j in range(nv):
                a0, a1 = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
                b0, b1 = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
                yb.quad(FC.p(a0, b0, z), FC.p(a1, b0, z), FC.p(a1, b1, z), FC.p(a0, b1, z), mat)

    def disc(u, v, r, mat, z=0.1, n=16):
        c = FC.p(u, v, z)
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            yb.face([c, FC.p(u + r * math.cos(a0), v + r * math.sin(a0), z), FC.p(u + r * math.cos(a1), v + r * math.sin(a1), z)], mat)

    HP, U_NW, U_SE, V_SW, V_NE = 23.0, -28.0, 32.5, -54.5, 33.0          # (the lawns to the game's drives)
    ground(-HP, HP, -HP, HP, PAVE, z=0.08)                                       # the plaza
    ground(-HP, HP, HP, V_NE, PAVE, z=0.08)                                      # the Speaker's forecourt
    ground(-2.5, 2.5, V_SW, -HP, PATH, z=0.08)                                   # the central path to the drive
    ground(U_NW, -2.5, V_SW, -HP, LAWN)                                          # the two front lawns
    ground(2.5, U_SE, V_SW, -HP, LAWN)
    ground(U_NW, -HP, -HP, V_NE, LAWN)                                           # the strips along the plaza's sides
    ground(HP, U_SE, -HP, V_NE, LAWN)
    ground(-60.0, -33.8, V_SW, 30.0, LAWN)                                      # the lawn before the Banquet Hall
    hedge([(-34.6, V_SW + 0.8), (-34.6, 30.0)], P=FC.p, h=0.55, w=0.5)          # its hedge along the drive
    for (sv, r) in ((-12.2, 5.0), (16.6, 2.5)):                                  # the stars in the paving
        pts = A.star_points(0.0, sv, r, r * 0.4)
        for k in range(10):
            yb.face([FC.p(0.0, sv, 0.11), FC.p(pts[k][0], pts[k][1], 0.11), FC.p(pts[(k + 1) % 10][0], pts[(k + 1) % 10][1], 0.11)], STAR)
    # the clipped hedges round the lawns (the outer corners cut by the drives), along the path, along the drives
    hedge([(-3.2, -HP - 0.8), (-3.2, V_SW + 0.8), (U_NW + 5.0, V_SW + 0.8), (U_NW + 0.8, V_SW + 5.0), (U_NW + 0.8, -HP - 0.8), (-HP - 0.8, -HP - 0.8)], P=FC.p, h=0.55, w=0.5)
    hedge([(3.2, -HP - 0.8), (3.2, V_SW + 0.8), (U_SE - 5.0, V_SW + 0.8), (U_SE - 0.8, V_SW + 5.0), (U_SE - 0.8, -HP - 0.8), (HP + 0.8, -HP - 0.8)], P=FC.p, h=0.55, w=0.5)
    hedge([(U_NW + 0.8, -HP + 0.5), (U_NW + 0.8, V_NE)], P=FC.p, h=0.55, w=0.5)
    hedge([(U_SE - 0.8, -HP + 0.5), (U_SE - 0.8, V_NE)], P=FC.p, h=0.55, w=0.5)
    # the shrubs in the lawns' round beds: a ring of ixora each
    for su in (-15.5, 17.5):
        hedge([(su + 1.3 * math.cos(2 * math.pi * k / 10), -38.0 + 1.3 * math.sin(2 * math.pi * k / 10)) for k in range(11)], P=FC.p, h=0.6, w=0.7, plant=2, trim=0.6)
    # a round bed in each lawn with a shrub, casuarinas and palms
    for su in (-15.5, 17.5):
        disc(su, -38.0, 2.0, SOIL)
        plants.append(("shrub", *FC.p(su, -38.0, 0)[:2], 0.6))
    for (pu, pv, sp, sc_) in ((-8.0, -42.0, "conifer", 0.55), (9.0, -33.0, "conifer", 0.5), (-22.0, -30.0, "small", 0.5), (24.0, -45.0, "small", 0.5),
                              (-6.0, 27.5, "palm", 0.45), (6.0, 27.5, "palm", 0.45), (-14.0, 27.5, "palm", 0.45), (14.0, 27.5, "palm", 0.45)):
        plants.append((sp, *FC.p(pu, pv, 0)[:2], sc_))
    # the flag rows along the plaza's long sides, on the strips, and the urns between the poles
    for sgn in (-1, 1):
        for k in range(11):
            vv = -20.0 + 4.0 * k
            flag(FC.p, sgn * 25.6, vv, 0.0)
            urn(yb, FC.p, sgn * 24.0, vv + 2.0, 0.08)
    for su in (-12.0, -6.0, 6.0, 12.0):                                          # urns along the plaza's SW edge and the forecourt
        urn(yb, FC.p, su, -HP + 0.8, 0.08)
        urn(yb, FC.p, su, V_NE - 1.2, 0.08)
    # the fountains: a basin with a low rim, a short column in the middle
    for su in (-15.0, 15.0):
        c = FC.p(su, 0.0, 0)
        yb.lathe(c[0], c[1], [(2.6, ZB, STONE), (2.6, 0.55, STONE), (2.25, 0.55, WATER), (2.25, 0.35, WATER), (0.0, 0.35, WATER)], seg=20)
        yb.lathe(c[0], c[1], [(0.4, 0.35, STONE), (0.3, 1.4, STONE), (0.75, 1.5, STONE), (0.0, 1.65, STONE)], seg=10)
    # the clock pylon: a grey granite shaft on three steps, a dark clock with a gold ring and hands in each face, louvres
    q = FC.p

    def tbox(u0, u1, v0, v1, z0, z1, mat, top=True):
        p = [q(u0, v0, z0), q(u1, v0, z0), q(u1, v1, z0), q(u0, v1, z0), q(u0, v0, z1), q(u1, v0, z1), q(u1, v1, z1), q(u0, v1, z1)]
        for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []):
            yb.face([p[i] for i in f], mat)
    for h0, h1, w in ((ZB, 0.35, 3.0), (0.35, 0.7, 2.55), (0.7, 1.05, 2.1)):
        tbox(-w, w, -2.0 - w, -2.0 + w, h0, h1, STONE)
    TZ = 10.4
    tbox(-1.6, 1.6, -3.6, -0.4, 1.05, TZ, STONE)
    tbox(-1.75, 1.75, -3.75, -0.25, TZ, TZ + 0.35, STONE)
    for (fu, fv, nu, nv) in ((0, -1, 1, 0), (0, 1, -1, 0), (1, 0, 0, 1), (-1, 0, 0, -1)):
        c0 = (fu * 1.62, -2.0 + fv * 1.62)

        def fp(s, z, d=0.0):
            return q(c0[0] + nu * s + fu * d, c0[1] + nv * s + fv * d, z)
        yb.quad(fp(-1.1, 7.0), fp(1.1, 7.0), fp(1.1, 9.2), fp(-1.1, 9.2), CLOCK)
        for k in range(16):
            a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
            yb.quad(fp(0.9 * math.cos(a0), 8.1 + 0.9 * math.sin(a0), 0.02), fp(0.9 * math.cos(a1), 8.1 + 0.9 * math.sin(a1), 0.02),
                    fp(0.76 * math.cos(a1), 8.1 + 0.76 * math.sin(a1), 0.02), fp(0.76 * math.cos(a0), 8.1 + 0.76 * math.sin(a0), 0.02), GOLD)
        yb.quad(fp(-0.05, 8.1, 0.03), fp(0.05, 8.1, 0.03), fp(0.05, 8.78, 0.03), fp(-0.05, 8.78, 0.03), GOLD)
        yb.quad(fp(-0.05, 8.05, 0.03), fp(0.5, 7.82, 0.03), fp(0.55, 7.92, 0.03), fp(0.0, 8.15, 0.03), GOLD)
        for z in (9.45, 9.65, 9.85, 10.05):
            yb.quad(fp(-1.2, z, 0.02), fp(1.2, z, 0.02), fp(1.2, z + 0.1, 0.02), fp(-1.2, z + 0.1, 0.02), CLOCK)
    yb.done()
    A.write_plants("parliament-house", SITE, plants)
    A.write_hedges("parliament-house", SITE, hedges)
    A.write_flags("parliament-house", FLAGS)
    A.export("parliament-house")
