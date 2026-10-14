"""Sal Heights, an office building on the south side of the N1 (George Walker Bush Highway) at Abelemkpe; the model id
stays `n1-green` (it was "the green faceted building" before it had a name).

References (looked at only; docs/hero/n1/notes.md): Kobina's Street View screenshots of Aug 2024 from the highway (north
and north-west), from the car lot to the north-east, from Osabu Road (the entrance front and the south-west) and from
the south; a 2019 photo straight on to the north face and a 2016 one of the bare frame; the satellite for the roof
outlines.

Two grids meet in it. The white block follows the plots (about 28.5 degrees north of east) on its south and west: five
storeys under a roof terrace, cream render to the south and east, white tile to the north, with the tiled stair tower
at its south-west corner (five slot windows, half a storey higher) and a strip of blue glass up the tower's north edge.
Everything green follows the highway (7.5 degrees): a shallow three-storey wing along the north face whose east end
leans out as a pointed prow, and west of it a five-storey part under a roof rising to a ridge, from which a plane of
glass in a green chequered frame falls westwards over the entrance to a fascia one storey up, its south side wall
meeting the tower at the glass strip. The cladding is two greens in a patchwork: the walls are the dark
green and the light panels are one quad placed many times, as are the panes and windows (two instanced parts).

Not known from the photos, and drawn plainly: the ground floor behind the highway wall, the wall round the south and
east of the plot, the gatehouse's back. No lettering: the sign zone at the top of the tower is blank tile. The railings
(roof terrace, balconies, front fence) are written but off (RAILS): a landmark's small parts have no detail range yet.
"""
import math
import random
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
random.seed(11)

F = 3.7                                    # floor to floor
G_DARK = A.op("acp", "#2b6a4f", rough=0.4, metal=0.25, wear=0.2)
G_LIGHT = A.op("acp", "#7a9c3a", rough=0.4, metal=0.25, wear=0.2)
G_ROOF = A.op("acp", "#74b39a", rough=0.5, metal=0.2, wear=0.4)
TILE = A.op("tile", "#e8e8e4", wear=0.25)
CREAM = A.op("render", "#e8dfc0", rough=0.75, wear=0.3)
YELLOW = A.op("render", "#d9d696", rough=0.75, wear=0.3)
OLIVE = A.op("render", "#a9a352", rough=0.75, wear=0.3)
OCHRE = A.op("render", "#d9ac50", rough=0.75, wear=0.3)
WHITE = A.op("render", "#eeeeea", rough=0.75, wear=0.3)
GREY = A.op("render", "#9a9c9b", rough=0.8, wear=0.3)
ROOF = A.op("concrete", "#dddbd3", rough=0.9, wear=0.5)
MULL = A.op("metal", "#22313a", rough=0.5, metal=0.5)
RAIL = A.op("metal", "#aeb3b6", rough=0.5, metal=0.6)
DARK = A.op("metal", "#3c3b39", rough=0.6, metal=0.4)
SLAT = A.op("louvre", "#232527")
GLASS = A.gl("#86c4da", 0.6, rooms=True)

# ---------------------------------------------------------------- the two grids and the plan
aN, aP = math.radians(7.5), math.radians(28.5)
eN, nN = (math.cos(aN), math.sin(aN)), (-math.sin(aN), math.cos(aN))        # along the highway (east), across it (north)
eP, nP = (math.cos(aP), math.sin(aP)), (-math.sin(aP), math.cos(aP))        # along the plots


def add(p, *terms):
    x, y = p
    for v, k in terms:
        x, y = x + v[0] * k, y + v[1] * k
    return (x, y)


def at(p, z):
    return (p[0], p[1], z)


E = (-14.2, 1.4)                           # the tower's north-west corner (OSM way/1424426388, its west corner)
D = add(E, (nP, -5.8))                     # the tower's south-west corner
FP = add(E, (eP, 6.0))                     # the tower's north-east corner
G = add(D, (eP, 6.0))                      # where the tower ends on the south face
C = add(D, (eP, 20.5))                     # the block's south-east corner
B = add(C, (nN, 5.6))                      # its north-east corner
AW = add(B, (eN, -16.0))                   # its north-west corner
DG = 3.0                                   # depth of the green wing in front of the block
O = add(B, (nN, DG), (eN, -1.0))           # the north facade's east end at the ground


def P(s, t=0.0):
    """A point s metres west of O along the north facade and t metres behind it."""
    return add(O, (eN, -s), (nN, -t))


S_STEP = 11.2                              # where the three-storey wing ends
S_R = (O[0] - E[0]) * eN[0] + (O[1] - E[1]) * eN[1]          # the ridge: it meets the tower's corner
WG = (O[0] - E[0]) * nN[0] + (O[1] - E[1]) * nN[1]           # and is this long
H_LOW, Z_TERR = 3.2 * F, 3 * F             # the wing's parapet and its terrace
H_STEP, H_R = 4.45 * F, 5.45 * F             # the tall part's roof at its east end, and the ridge
H_BLK, Z_ROOF, H_TOW = 5.2 * F, 5 * F, 5.85 * F
LEAN = math.radians(30.5)                  # the glass plane, from the vertical
Z_TOE, Z_FB = 5.2, 3.0                     # the glass plane's foot and the fascia's underside
S_TOE = S_R + (H_R - Z_TOE) * math.tan(LEAN)
S_FB, S_GW = S_TOE - 0.5, S_R + 2.5         # the fascia's foot; the ground floor's wall under the glass
LS = (H_R - Z_TOE) / math.cos(LEAN)        # the glass plane's length up the slope


def roof_z(p):
    s = (O[0] - p[0]) * eN[0] + (O[1] - p[1]) * eN[1]
    return H_STEP + (s - S_STEP) * (H_R - H_STEP) / (S_R - S_STEP)


# ---------------------------------------------------------------- repeated parts: one quad each, placed many times
QUAD = [((0, 0, 0), (1, 0, 0), (1, 0, 1)), ((0, 0, 0), (1, 0, 1), (0, 0, 1))]
panel_mesh = A.template_mesh("panel", QUAD, G_LIGHT)
pane_mesh = A.template_mesh("pane", QUAD, GLASS)
panels, panes = [], []


def vq(fr, a0, a1, z0, z1, off):
    """A unit quad stood on a wall: fr = (origin, direction of travel), the outside to the right of travel."""
    (ox, oy), (tx, ty) = fr
    nx, ny = ty, -tx
    return ((ox + tx * a0 + nx * off, oy + ty * a0 + ny * off, z0), (0.0, 0.0, math.atan2(ty, tx)), (a1 - a0, 1.0, z1 - z0))


def tq(fr, lean, a0, a1, v0, v1, off):
    """The same on a plane leaning back by `lean` as it rises (negative: leaning out): fr = (origin 3D, direction)."""
    (ox, oy, oz), (tx, ty) = fr
    nx, ny = ty, -tx
    sl, cl = math.sin(lean), math.cos(lean)
    return ((ox + tx * a0 - nx * sl * v0 + nx * cl * off, oy + ty * a0 - ny * sl * v0 + ny * cl * off, oz + cl * v0 + sl * off),
            (-lean, 0.0, math.atan2(ty, tx)), (a1 - a0, 1.0, v1 - v0))


def on_plane(fr, lean, a, v, off=0.0):
    (ox, oy, oz), (tx, ty) = fr
    nx, ny = ty, -tx
    sl, cl = math.sin(lean), math.cos(lean)
    return (ox + tx * a - nx * sl * v + nx * cl * off, oy + ty * a - ny * sl * v + ny * cl * off, oz + cl * v + sl * off)


def inside(poly, x, y):
    c = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


def patchwork(outline, i0, i1, j0, j1, mw, mh, a_off=0.0, v_off=0.0):
    """The light panels of a wall as rectangles (a0, a1, v0, v1): a chequer of two-module blocks with some flipped,
    kept inside the outline, neighbours joined so a run is one panel. They pass behind the windows, which stand
    5 cm further out, so the pattern runs up to every opening."""
    light = set()
    for j in range(j0, j1):
        for i in range(i0, i1):
            a0, a1, v0, v1 = a_off + i * mw, a_off + (i + 1) * mw, v_off + j * mh, v_off + (j + 1) * mh
            if ((i // 2 + j) % 2 == 0) == (random.random() < 0.2):
                continue
            if not all(inside(outline, a, v) for a in (a0 + 0.02, a1 - 0.02) for v in (v0 + 0.02, v1 - 0.02)):
                continue
            light.add((i, j))
    runs = {}
    for j in range(j0, j1):
        i = i0
        while i < i1:
            if (i, j) in light:
                k = i
                while (k + 1, j) in light:
                    k += 1
                runs[(i, k, j)] = 1
                i = k + 1
            else:
                i += 1
    out = []
    for (i, k, j) in sorted(runs, key=lambda r: (r[0], r[1], r[2])):
        if runs[(i, k, j)] == 0:
            continue
        top = j
        while (i, k, top + 1) in runs and runs[(i, k, top + 1)]:
            top += 1
            runs[(i, k, top)] = 0
        out.append((a_off + i * mw, a_off + (k + 1) * mw, v_off + j * mh, v_off + (top + 1) * mh))
    return out


def windows(fr, rects, off=0.1):
    for (a0, a1, z0, z1) in rects:
        panes.append((pane_mesh, *vq(fr, a0, a1, z0, z1, off)))


b = A.Builder("salheights")

# ---------------------------------------------------------------- the white block and the stair tower
SK = -1.5                                  # walls run this far below the ground level


def wallq(p, q, z0, z1, mat):
    b.quad(at(p, z0), at(q, z0), at(q, z1), at(p, z1), mat)


wallq(B, AW, SK, H_BLK, TILE)
wallq(AW, FP, SK, H_BLK, TILE)
wallq(G, C, SK, H_BLK, CREAM)
wallq(C, B, SK, H_BLK, YELLOW)
b.polygon([B, AW, FP, G, C], Z_ROOF, ROOF)
wallq(D, G, SK, H_TOW, CREAM)
wallq(G, FP, Z_ROOF, H_TOW, TILE)
wallq(FP, E, SK, H_TOW, TILE)
wallq(E, D, SK, H_TOW, TILE)
b.polygon([D, G, FP, E], H_TOW - 0.25, ROOF)

FR_BN, FR_BE, FR_BS, FR_TW = (B, (-eN[0], -eN[1])), (C, nN), (D, eP), (E, (-nP[0], -nP[1]))
# north face over the wing: four small windows on the third floor, the wide one on the fourth
windows(FR_BN, [(3.4, 5.2, 3 * F + 1.5, 3 * F + 2.55), (6.8, 8.6, 3 * F + 1.5, 3 * F + 2.55), (9.3, 10.1, 3 * F + 1.5, 3 * F + 2.55),
                (10.7, 11.5, 3 * F + 1.5, 3 * F + 2.55), (6.2, 10.7, 4 * F + 0.85, 4 * F + 2.6)])
for f in range(5):
    z = f * F
    windows(FR_BE, [(1.4, 2.2, z + 1.4, z + 2.3), (4.7, 5.5, z + 1.4, z + 2.3)])
    # south face: the stair's slot, a small window, two low pairs, two tall ones
    windows(FR_BS, [(1.3, 4.0, z + 2.4, z + 3.0), (6.4, 7.1, z + 1.75, z + 2.55), (7.6, 9.0, z + 1.45, z + 2.55),
                    (9.6, 11.0, z + 1.45, z + 2.55), (13.2, 14.95, z + 0.85, z + 2.55), (15.9, 17.6, z + 0.85, z + 2.55)])
    windows(FR_TW, [(2.2, 4.9, z + 2.4, z + 3.0)])
# the strip of blue glass up the tower's north edge, in a green frame
windows(FR_TW, [(0.14, 1.16, 0.2, H_TOW - 0.7)], off=0.14)
fe, fo = FR_TW[1], (FR_TW[1][1], -FR_TW[1][0])
for a0, a1 in ((0.0, 0.14), (1.16, 1.3)):
    p0, p1 = add(E, (fe, a0)), add(E, (fe, a1))
    q0, q1 = add(p0, (fo, 0.22)), add(p1, (fo, 0.22))
    wallq(q0, q1, SK, H_TOW - 0.5, G_DARK)
    wallq(p0, q0, SK, H_TOW - 0.5, G_DARK)
    wallq(q1, p1, SK, H_TOW - 0.5, G_DARK)
b.obox((E, fe, fo), 0.0, 1.3, 0.0, 0.22, H_TOW - 0.7, H_TOW - 0.5, G_DARK, skip_bottom=False)


RAILS = False                              # the loader has no detail range for a landmark's small parts: rails wait for one


def railing(p, q, z0, z1, mat, step=2.3):
    """A top rail and posts as single quads (7 and 6 cm): roof terrace, balconies, the front fence. Left out while
    RAILS is off (126 triangles that only show within about 100 m)."""
    if not RAILS:
        return
    L = math.dist(p, q)
    t = ((q[0] - p[0]) / L, (q[1] - p[1]) / L)
    b.quad(at(p, z1 - 0.07), at(q, z1 - 0.07), at(q, z1), at(p, z1), mat)
    n = max(1, round(L / step))
    for i in range(n + 1):
        c = add(p, (t, min(max(L * i / n, 0.03), L - 0.03)))
        b.quad(at(add(c, (t, -0.03)), z0), at(add(c, (t, 0.03)), z0), at(add(c, (t, 0.03)), z1 - 0.07), at(add(c, (t, -0.03)), z1 - 0.07), mat)


for p, q in ((B, AW), (AW, FP), (G, C), (C, B)):
    railing(p, q, H_BLK, H_BLK + 1.0, RAIL)
# the stair-head room at the roof's north-west corner and the shade along its south edge
ph = add(AW, (eN, 0.15), (nN, -4.0))
b.obox((ph, eN, (-nN[0], -nN[1])), 0.0, 4.2, -3.5, 0.0, Z_ROOF, Z_ROOF + 2.5, CREAM)
b.obox((ph, eN, (-nN[0], -nN[1])), -0.1, 4.6, -3.9, 0.4, Z_ROOF + 2.5, Z_ROOF + 2.65, ROOF, skip_bottom=False)
sh = add(G, (eP, 1.5), (nP, 0.7))
b.obox((sh, eP, (-nP[0], -nP[1])), 0.0, 9.5, -4.2, 0.0, Z_ROOF + 2.3, Z_ROOF + 2.42, DARK, skip_bottom=False)
for a in (0.1, 9.28):
    for d in (-0.22, -4.1):
        c = add(sh, (eP, a), (nP, -d))
        for u in (eP, (-nP[0], -nP[1])):
            b.quad(at(c, Z_ROOF), at(add(c, (u, 0.12)), Z_ROOF), at(add(c, (u, 0.12)), Z_ROOF + 2.3), at(c, Z_ROOF + 2.3), DARK)

# ---------------------------------------------------------------- the green: north facade, wing, prow, tall part
TIP_S, TIP_Z, PB_Z, KINK_S = -2.4, 2.8 * F, 1.55 * F, 0.6
KZ = TIP_Z + (0.0 - TIP_S) * (H_LOW - TIP_Z) / (KINK_S - TIP_S)        # the prow's top edge where it crosses s = 0


def nf(s, z):
    return at(P(s), z)


b.face([nf(0, SK), nf(S_STEP, SK), nf(S_STEP, H_LOW), nf(KINK_S, H_LOW), nf(0, KZ)], G_DARK)
b.face([nf(0, PB_Z), nf(TIP_S, TIP_Z), nf(0, KZ)], G_DARK)
b.face([nf(S_STEP, SK), nf(S_GW, SK), nf(S_GW, Z_FB), nf(S_STEP, Z_FB)], G_DARK)
b.face([nf(S_STEP, Z_FB), nf(S_FB, Z_FB), nf(S_TOE, Z_TOE), nf(S_R, H_R), nf(S_STEP, H_STEP)], G_DARK)
NORTH = [(0, 0.1), (S_GW, 0.1), (S_GW, Z_FB), (S_FB, Z_FB), (S_TOE, Z_TOE), (S_R, H_R), (S_STEP, H_STEP), (S_STEP, H_LOW),
         (KINK_S, H_LOW), (TIP_S, TIP_Z), (0, PB_Z)]
FR_N = (O, (-eN[0], -eN[1]))
Z1, Z2, Z3, Z4 = F, 2 * F, 3 * F, 4 * F
NWIN = [  # (west of O from, to, height from, to): the ground floor's three wide windows and its door
    (0.3, 1.3, 0.1, 2.3), (6.4, 10.7, 1.0, 2.6), (12.3, 16.6, 1.0, 2.6), (17.5, 21.6, 1.0, 2.6),
    # first floor: tall windows by the prow, then slots high and low
    (0.6, 1.8, Z1 + 0.3, Z1 + 2.55), (3.7, 5.2, Z1 + 0.3, Z1 + 2.55), (6.2, 7.7, Z1 + 1.95, Z1 + 2.55), (9.0, 10.6, Z1 + 1.95, Z1 + 2.55),
    (6.2, 8.7, Z1 + 0.7, Z1 + 1.35), (11.6, 13.6, Z1 + 0.7, Z1 + 1.35), (12.9, 15.4, Z1 + 1.95, Z1 + 2.55), (14.8, 16.4, Z1 + 0.7, Z1 + 1.35),
    (16.9, 18.7, Z1 + 0.7, Z1 + 1.35), (17.9, 20.2, Z1 + 1.95, Z1 + 2.55), (22.2, 23.7, Z1 + 1.95, Z1 + 2.55), (24.6, 26.6, Z1 + 0.9, Z1 + 1.6),
    (22.6, 23.3, Z1 + 0.5, Z1 + 1.2),
    # second floor: two small ones on the prow, a slot, and the three big windows
    (0.1, 0.8, Z2 + 1.6, Z2 + 2.2), (0.1, 0.8, Z2 + 0.5, Z2 + 1.1), (1.1, 3.2, Z2 + 1.6, Z2 + 2.15), (3.7, 5.3, Z2 + 0.6, Z2 + 1.35),
    (6.2, 10.4, Z2 + 0.8, Z2 + 2.5), (12.2, 17.1, Z2 + 0.8, Z2 + 2.5), (18.0, 22.1, Z2 + 0.8, Z2 + 2.5),
    (22.8, 23.6, Z2 + 2.7, Z2 + 3.15), (24.2, 25.9, Z2 + 2.75, Z2 + 3.25), (22.8, 23.6, Z2 + 1.5, Z2 + 2.2), (24.3, 26.6, Z2 + 1.55, Z2 + 2.25),
    # third and fourth floors of the tall part
    (12.5, 16.4, Z3 + 1.0, Z3 + 2.7), (18.1, 18.75, Z3 + 1.2, Z3 + 2.0), (19.8, 22.5, Z3 + 2.6, Z3 + 3.2), (21.2, 23.3, Z3 + 1.5, Z3 + 2.2),
    (18.3, 21.2, Z4 + 2.3, Z4 + 2.9), (20.2, 22.4, Z4 + 1.1, Z4 + 1.9),
]
windows(FR_N, NWIN)
MW, MH = 0.9, F / 3
for (a0, a1, z0, z1) in patchwork(NORTH, -3, 34, 0, 17, MW, MH, v_off=0.12):
    panels.append((panel_mesh, *vq(FR_N, a0, a1, z0, z1, 0.05)))

# the wing's terrace, the inner face of the prow's parapet, a white rail on it
b.polygon([P(S_STEP), P(S_STEP, DG), P(KINK_S, DG), P(KINK_S)], Z_TERR, ROOF)
wallq(P(KINK_S, DG), P(KINK_S), Z_TERR, H_LOW, G_DARK)
railing(P(KINK_S, DG), P(KINK_S), H_LOW, H_LOW + 0.9, WHITE, step=1.7)
# the prow: one plane leaning out from a storey and a half up to the tip, a top falling to the tip, the south end
PROW_LEAN = -math.atan2(0.0 - TIP_S, TIP_Z - PB_Z)
PROW_L = math.hypot(TIP_S, TIP_Z - PB_Z)
b.quad(at(P(0, DG), PB_Z), at(P(0), PB_Z), at(P(TIP_S), TIP_Z), at(P(TIP_S, DG), TIP_Z), G_DARK)
b.quad(at(P(TIP_S, DG), TIP_Z), at(P(TIP_S), TIP_Z), at(P(KINK_S), H_LOW), at(P(KINK_S, DG), H_LOW), G_DARK)
b.face([at(P(0, DG), PB_Z), at(P(TIP_S, DG), TIP_Z), at(P(0, DG), KZ)], G_DARK)
FR_PROW = (at(P(0, DG), PB_Z), nN)
for j in range(4):                          # a plain chequer of tall panels on the prow
    for i in range(4):
        if (i + j) % 2 == 0:
            panels.append((panel_mesh, *tq(FR_PROW, PROW_LEAN, i * DG / 4, (i + 1) * DG / 4, j * PROW_L / 4, (j + 1) * PROW_L / 4, 0.05)))
# under the prow: the white end wall, a balcony on the first floor with its door
wallq(P(0, DG), P(0), SK, PB_Z, WHITE)
FR_E = (P(0, DG), nN)
b.obox((P(0, DG), nN, eN), 0.2, DG, 0.0, 1.4, F - 0.2, F, WHITE, skip_bottom=False)
railing(P(-1.4, DG - 0.2), P(-1.4), F, F + 1.0, WHITE, step=1.6)
railing(P(0), P(-1.4), F, F + 1.0, WHITE, step=1.4)
windows(FR_E, [(0.9, 2.5, F + 0.1, F + 1.9)])

# the tall part: its roof up to the ridge, the olive end wall over the terrace with a balcony
b.polygon_z([P(S_STEP), P(S_R), E, FP, AW, P(S_STEP, DG)], roof_z, G_ROOF)
wallq(P(S_STEP, DG), P(S_STEP), Z_TERR, H_STEP, OLIVE)
FR_ST = (P(S_STEP, DG), nN)
windows(FR_ST, [(0.6, 2.8, Z_TERR + 0.1, Z_TERR + 2.3), (0.7, 2.7, Z4 + 0.1, H_STEP - 0.25)])
b.obox((P(S_STEP, DG), nN, eN), 0.3, DG - 0.3, 0.0, 1.2, Z4 - 0.18, Z4, OLIVE, skip_bottom=False)
railing(P(S_STEP - 1.2, DG - 0.3), P(S_STEP - 1.2, 0.3), Z4, Z4 + 1.0, RAIL, step=1.5)
railing(P(S_STEP, 0.3), P(S_STEP - 1.2, 0.3), Z4, Z4 + 1.0, RAIL, step=1.3)
railing(P(S_STEP, DG - 0.3), P(S_STEP - 1.2, DG - 0.3), Z4, Z4 + 1.0, RAIL, step=1.3)

# ---------------------------------------------------------------- the glass plane over the entrance
TN, TS = P(S_TOE), P(S_TOE, WG)
FR_GL = (at(TN, Z_TOE), (-nN[0], -nN[1]))             # along the foot from the north, up the slope


def gl(u, v, off=0.0):
    return on_plane(FR_GL, LEAN, u, v, off)


CAP, RECESS, BAND = 1.2, 0.8, 0.9
b.quad(gl(0, 0), gl(WG, 0), gl(WG, LS), gl(0, LS), MULL)                                   # behind the panes: the mullions
b.quad(gl(0, LS - CAP, 0.04), gl(WG, LS - CAP, 0.04), gl(WG, LS, 0.04), gl(0, LS, 0.04), G_DARK)                      # the cap
b.quad(gl(0, 0, 0.04), gl(BAND, 0, 0.04), gl(BAND, LS - CAP, 0.04), gl(0, LS - CAP, 0.04), G_DARK)                    # north band
b.quad(gl(WG - BAND, 0, 0.05), gl(WG, 0, 0.05), gl(WG, LS - CAP, 0.05), gl(WG - BAND, LS - CAP, 0.05), G_LIGHT)       # south band, plain
NC = round(WG / 1.2)
for i in range(NC):
    if i % 2 == 0:
        panels.append((panel_mesh, *tq(FR_GL, LEAN, i * WG / NC, (i + 1) * WG / NC, LS - CAP, LS, 0.07)))
NB = (LS - CAP) / 14
for j in range(14):
    if j % 2 == 1:
        panels.append((panel_mesh, *tq(FR_GL, LEAN, 0.0, BAND, j * NB, (j + 1) * NB, 0.07)))
# the panes: an irregular grid, large and small, on a module of about 0.87 m, a strip left dark under the cap
COLS, ROWS = round((WG - 2 * BAND) / 0.87), 17
MU, MV = (WG - 2 * BAND) / COLS, (LS - CAP - RECESS - 0.15) / ROWS
taken = set()
for r in range(ROWS):
    for c in range(COLS):
        if (c, r) in taken:
            continue
        w, h = random.choices([(1, 1), (2, 1), (1, 2), (2, 2), (3, 2), (2, 3), (3, 3)], [30, 30, 8, 18, 6, 5, 3])[0]
        while w > 1 and (c + w > COLS or any((c + i, r + j) in taken for i in range(w) for j in range(h))):
            w -= 1
        while h > 1 and (r + h > ROWS or any((c + i, r + j) in taken for i in range(w) for j in range(h))):
            h -= 1
        taken.update((c + i, r + j) for i in range(w) for j in range(h))
        panes.append((pane_mesh, *tq(FR_GL, LEAN, BAND + c * MU + 0.035, BAND + (c + w) * MU - 0.035, 0.15 + r * MV + 0.035,
                                     0.15 + (r + h) * MV - 0.035, 0.08)))

# the fascia under the glass, leaning in to its foot, two rows of squares
FBN, FBS = P(S_FB), P(S_FB, WG)
b.quad(at(FBN, Z_FB), at(FBS, Z_FB), at(TS, Z_TOE), at(TN, Z_TOE), G_DARK)
FAS_LEAN = -math.atan2(S_TOE - S_FB, Z_TOE - Z_FB)
FAS_L = math.hypot(S_TOE - S_FB, Z_TOE - Z_FB)
FR_FAS = (at(FBN, Z_FB), (-nN[0], -nN[1]))
for j in range(2):
    for i in range(NC):
        if (i + j) % 2 == 0:
            panels.append((panel_mesh, *tq(FR_FAS, FAS_LEAN, i * WG / NC, (i + 1) * WG / NC, j * FAS_L / 2, (j + 1) * FAS_L / 2, 0.05)))

# the wedge's south wall, square to the glass, from the foot to the tower's corner, with its small windows
KT = S_TOE - S_R
b.face([at(FBS, Z_FB), at(E, Z_FB), at(E, H_R), at(TS, Z_TOE)], G_DARK)
FR_SW = (TS, eN)
SWALL = [(S_TOE - S_FB, Z_FB), (KT, Z_FB), (KT, H_R), (0.0, Z_TOE)]
windows(FR_SW, [(KT - 1.9, KT - 0.7, Z1 + 0.9, Z1 + 1.9), (KT - 1.8, KT - 0.8, Z2 + 0.9, Z2 + 1.8), (KT - 3.1, KT - 2.4, Z2 + 1.0, Z2 + 1.8),
                (KT - 1.8, KT - 0.6, Z3 + 0.9, Z3 + 2.1), (KT - 1.6, KT - 0.7, Z3 + 2.6, Z3 + 3.3)])
for (a0, a1, z0, z1) in patchwork(SWALL, 0, 11, 0, 14, MW, MH, v_off=Z_FB + 0.05):
    panels.append((panel_mesh, *vq(FR_SW, a0, a1, z0, z1, 0.05)))

# under the glass: the soffit, the recessed ochre ground floor with its glazing, four columns
GWS = P(S_GW, WG)
b.face([at(FBN, Z_FB), at(FBS, Z_FB), at(GWS, Z_FB), at(P(S_GW), Z_FB)], WHITE)
wallq(P(S_GW), GWS, SK, Z_FB, OCHRE)
wallq(GWS, E, SK, Z_FB, OCHRE)
windows((P(S_GW), (-nN[0], -nN[1])), [(1.0, WG * 0.45, 0.15, 2.6), (WG * 0.58, WG - 1.2, 0.15, 2.6)])
for t in (0.14, 0.38, 0.62, 0.86):
    c = P(S_FB - 0.9, WG * t)
    ring = [add(c, (eN, x), (nN, y)) for x, y in ((-0.25, -0.25), (0.25, -0.25), (0.25, 0.25), (-0.25, 0.25))]
    b.prism(ring, SK, Z_FB, OCHRE)

# ---------------------------------------------------------------- the plot's walls, the gate and the gatehouse
NW0, NW1 = P(-3.5, -4.4), P(37.0, -4.4)                # the highway side: white under an ochre coping, on the bank's top
wallq(NW0, NW1, -5.0, 2.2, WHITE)
b.obox((NW1, eN, nN), 0.0, 40.5, -0.18, 0.18, 2.2, 2.4, OCHRE)
SW0 = add(D, (nP, -2.6), (eP, -13.0))                  # the front's south end, so the wall passes the end of the access road
fw = (SW0[0] - NW1[0], SW0[1] - NW1[1])
FL = math.hypot(*fw)
ft = (fw[0] / FL, fw[1] / FL)
fn = (ft[1], -ft[0])
GATE0 = FL - 14.9                                       # the gate, 5 m, facing the tower; the gatehouse south of it
for a0, a1 in ((0.0, GATE0 - 0.6), (GATE0 + 5.6, FL)):
    p, q = add(NW1, (ft, a0)), add(NW1, (ft, a1))
    wallq(p, q, SK, 0.9, WHITE)
    railing(p, q, 0.9, 2.0, SLAT, step=2.5)
wallq(add(NW1, (ft, GATE0)), add(NW1, (ft, GATE0 + 5.0)), 0.1, 2.0, SLAT)
for a in (GATE0 - 0.6, GATE0 + 5.0):
    b.obox((NW1, ft, fn), a, a + 0.6, -0.3, 0.3, SK, 2.5, OCHRE)
b.obox((NW1, ft, fn), GATE0 + 6.2, GATE0 + 9.7, -3.0, 0.08, SK, 3.0, GREY)
SE0 = add(C, (nP, -2.6), (eP, 2.5))                     # the back and the east side, plain
wallq(SW0, SE0, SK, 2.2, WHITE)
wallq(SE0, NW0, SK, 2.2, WHITE)

b.done()


def group(name, placements):
    """Objects sharing one mesh under one Empty (A.instances with a full rotation, for the leaning planes)."""
    root = bpy.data.objects.new(name, None)
    coll = bpy.context.scene.collection
    coll.objects.link(root)
    for k, (me, loc, rot, scale) in enumerate(placements):
        ob = bpy.data.objects.new(f"{name}_{k}", me)
        ob.parent = root
        ob.location = loc
        ob.rotation_euler = rot
        ob.scale = scale
        coll.objects.link(ob)


group("panels", panels)
group("panes", panes)
print(f"sal heights: {len(panels)} light panels, {len(panes)} panes and windows")
A.export("n1-green", gpu_instances=True)
