"""Job 600, the Parliament of Ghana's office block in the State House compound (built for the 1965 OAU summit, re-clad
by 2015): a slab of twelve storeys, 152 m long, with three glazed towers on its front and a terracotta one at its back.

References (looked at only; docs/hero/landmarks/job-600.md): Commons "Ghana Job 600.jpg" (Fkoku, 2017, CC BY-SA 4.0),
square to the front from the conference centre's forecourt, which gives every bay; a visitor's photosphere on
Parliament's forecourt (Nov 2020: the podium, the central tower and its cap); Street View from Angola Avenue and Ringway
Crescent (Aug 2024: the back, the south-east end wall and its mural); the satellite (Esri, Google 2026) for the roof.

The plan is OSM's outline (way 25413948): 151.7 x 17.4 m, the front to the south-west (222 deg). Coordinates below are
in metres along the front from its north-west corner (u) and back from the front face (v).

- A podium of 12.4 m, flush with the front: a glazed ground floor behind blue frames, a blue-grey band, a cream wall,
  a strip of clerestory windows in bronze frames, a dark band.
- Nine office storeys of 3.40 m: windows 2.43 x 1.32 m on bays of 3.556 m (6 bays, a tower, 10 bays and a narrow
  window, the central tower, mirrored), nearly flush, in a rainscreen of off-white panels with light grey, taupe and
  dark grey ones scattered over it, thicker towards the foot. A dark band of 1.84 m over them: the end sections' roof.
- The twelfth storey set back 2 m, only between the end towers: a ribbon of glass in front, separate windows behind.
- The end towers, 25.4 m from each end, 7.5 m wide, through the whole depth: teal glass between grey frames, a
  recessed plant level, a cap slab, and on top a ring drum 7 m across.
- The central tower, 17.5 m, 2.75 m out: teal, blue and teal glass between tan fins with a bracket at every floor,
  the fins turned out at the top, crowned by a shallow canopy whose tips turn up like an Akan stool's seat. The
  Parliament roundel on it is left out.
- At the back, a terracotta tower 8.5 m wide and 6 m deep the full height, a slit window a storey on its flank, a plant
  box on top, a wider block of three storeys at its foot.
- The back face: the same rows, slot windows on the long runs, full windows in the two bays by each tower, big dark
  panels in the end sections. The ends: blank green-grey panels, a column of small windows by the front corner, and
  Adinkra murals (on the south-east end a red ring, a pale heart, a white comb and a red bird).
- On the roof: walled plant over both end sections, the lattice mast (19 m over the twelfth storey's roof).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()

# ------------------------------------------------------------------------------------------------ frame and sizes
T = (0.7420, -0.6704)               # along the front, north-west to south-east
N = (0.6704, 0.7420)                # from the front face towards the back
L, D = 151.7, 17.4                  # the slab's length and depth
U0, V0 = -L / 2, -D / 2             # the anchor is the slab's middle


def P(u, v, z):
    """A point at u along the front from its north-west corner, v back from the front face."""
    uu, vv = u + U0, v + V0
    return (T[0] * uu + N[0] * vv, T[1] * uu + N[1] * vv, z)


ZP = 12.4                           # the podium's top, the first office floor
F = 3.40
NF = 9
ZBAND0, ZBAND1 = 42.6, 44.4         # the dark band; its top is the end sections' roof
Z12T = 47.4                         # the twelfth storey's roof edge
ZB = -3.0                           # walls run this far under the ground

WHITE = A.op("panel", "#d6dad8", rough=0.5, wear=0.2)
LIGHT = A.op("panel", "#bfc3c1", rough=0.5, wear=0.2)
TAUPE = A.op("panel", "#a8a49c", rough=0.5, wear=0.2)
DARK = A.op("panel", "#63676a", rough=0.5, wear=0.2)
BAND = A.op("panel", "#4f5457", rough=0.5, wear=0.2)
CORNICE = A.op("panel", "#9fa19c", rough=0.5, wear=0.25)
FRAME = A.op("panel", "#909592", rough=0.5, wear=0.2)
CAP = A.op("concrete", "#7e7e81", rough=0.7, wear=0.3)
DRUM = A.op("panel", "#7a7c7e", rough=0.6, wear=0.3)
FIN = A.op("panel", "#8f7462", rough=0.5, wear=0.2)
CANOPY = A.op("panel", "#d8dcdf", rough=0.45, wear=0.2)
ORANGE = A.op("render", "#b0603f", rough=0.75, wear=0.3)
ENDW = A.op("panel", "#8d9695", rough=0.55, wear=0.25)
CREAM = A.op("render", "#c2b8a8", rough=0.8, wear=0.3)
PBAND = A.op("panel", "#3a4246", rough=0.5, wear=0.2)
BLUEF = A.op("metal", "#4d6f8f", rough=0.45, metal=0.5)
BRONZE = A.op("metal", "#5a4a3c", rough=0.45, metal=0.6)
ROOF = A.op("concrete", "#b4b5b1", rough=0.9, wear=0.45)
PLANT = A.op("metal", "#b9bcbd", rough=0.6, metal=0.4, wear=0.3)
MAST = A.op("metal", "#a9adb0", rough=0.45, metal=0.8)
RED = A.op("render", "#b14d36", rough=0.7, wear=0.2)
PALE = A.op("panel", "#c9cfcd", rough=0.55, wear=0.2)
MURALW = A.op("render", "#e7e8e4", rough=0.7, wear=0.2)
WIN = A.gl("#24292c", 0.45, rooms=True)
GROUND = A.gl("#2c3a44", 0.4, rooms=True)
BASEGL = A.gl("#2f5a86", 0.45, rooms=True)
TEAL = A.gl("#6f9a98", 0.4)
TEALC = A.gl("#7aa39c", 0.4)
BLUE = A.gl("#3f6a8c", 0.4)

ob = A.Builder("ground-midjob-walls")
gb = A.Builder("ground-midjob-glass")


def quad(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def wall(b, u0, u1, v, z0, z1, mat, out=-1):
    """A vertical rectangle across u at depth v, facing out (-1: towards the front, +1: the back)."""
    if out < 0:
        quad(b, (u0, v, z0), (u1, v, z0), (u1, v, z1), (u0, v, z1), mat)
    else:
        quad(b, (u1, v, z0), (u0, v, z0), (u0, v, z1), (u1, v, z1), mat)


def side(b, u, v0, v1, z0, z1, mat, out=-1):
    """A vertical rectangle across v at u, facing -u (out=-1) or +u."""
    if out < 0:
        quad(b, (u, v1, z0), (u, v0, z0), (u, v0, z1), (u, v1, z1), mat)
    else:
        quad(b, (u, v0, z0), (u, v1, z0), (u, v1, z1), (u, v0, z1), mat)


def box(b, u0, u1, v0, v1, z0, z1, mat, top=True):
    wall(b, u0, u1, v0, z0, z1, mat, -1)
    wall(b, u0, u1, v1, z0, z1, mat, 1)
    side(b, u0, v0, v1, z0, z1, mat, -1)
    side(b, u1, v0, v1, z0, z1, mat, 1)
    if top:
        quad(b, (u0, v0, z1), (u1, v0, z1), (u1, v1, z1), (u0, v1, z1), mat)


def hash01(a, b, c=0):
    h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791)
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def tone(seed, row):
    """A panel's grey: almost all white in the top rows, heavy with taupe and dark grey in the bottom three."""
    p = hash01(*seed)
    w = row / (NF - 1)                                  # 0 at the foot, 1 at the top
    dark = 0.16 * (1 - w) ** 2
    taupe = 0.08 + 0.32 * (1 - w) ** 1.6
    light = 0.12
    if p < dark:
        return DARK
    if p < dark + taupe:
        return TAUPE
    if p < dark + taupe + light:
        return LIGHT
    return WHITE


# ================================================================================================ the long faces
BAY = 3.556
WW, WH = 2.43, 1.32
NW_END = [2.2, 5.7, 9.3, 12.8, 16.5, 20.0]
NW_MID = [31.2, 34.7, 38.3, 41.8, 45.4, 48.9, 52.6, 56.2, 59.8, 63.2]
SECTIONS = NW_END + NW_MID + [L - u for u in NW_MID[::-1]] + [L - u for u in NW_END[::-1]]
NARROW = [66.3, L - 66.3]
TOWERS_E = [(21.7, 29.2), (L - 29.2, L - 21.7)]
TOWER_C = (67.1, 84.6)


def cells():
    """(u0, u1, window centre, window width) for every bay of a long face, and the strips of plain wall between."""
    out = [(c - BAY / 2, c + BAY / 2, c, WW) for c in SECTIONS]
    out += [(NW_MID[-1] + BAY / 2, TOWER_C[0], NARROW[0], 1.3), (TOWER_C[1], L - NW_MID[-1] - BAY / 2, NARROW[1], 1.3)]
    out += [(0.0, NW_END[0] - BAY / 2, None, 0), (L - NW_END[0] + BAY / 2, L, None, 0)]
    out += [(NW_END[-1] + BAY / 2, TOWERS_E[0][0], None, 0), (TOWERS_E[0][1], NW_MID[0] - BAY / 2, None, 0)]
    out += [(L - NW_MID[0] + BAY / 2, TOWERS_E[1][0], None, 0), (TOWERS_E[1][1], L - NW_END[-1] - BAY / 2, None, 0)]
    return [c for c in out if c[1] - c[0] > 0.01]


TOWER_EDGES = (TOWERS_E[0][0], TOWERS_E[0][1], TOWERS_E[1][0], TOWERS_E[1][1])
for face in (-1, 1):                                    # the front (v = 0) and the back (v = D)
    v = 0.0 if face < 0 else D
    vin = v - face * 0.08                               # the glass, nearly flush
    for k, (u0, u1, c, ww) in enumerate(cells()):
        on_back_end = face > 0 and (u1 <= TOWERS_E[0][0] + 0.01 or u0 >= TOWERS_E[1][1] - 0.01)
        next_to_tower = c is not None and any(abs(c - t) < 2 * BAY for t in TOWER_EDGES)
        for r in range(NF):
            zb = ZP + F * r
            if c is None:
                wall(ob, u0, u1, v, zb, zb + F, tone((k, r, face + 5), r), face)
                continue
            if on_back_end:
                # the back's end sections: a big dark recessed panel and a small window in turn
                wall(ob, u0, u1, v, zb, zb + F, tone((k, r, 9), r), face)
                if k % 2 == 0:
                    wall(gb, c - 1.75, c + 1.75, vin, zb + 0.6, zb + 2.9, WIN, face)
                else:
                    wall(gb, c - 0.4, c + 0.4, vin, zb + 1.6, zb + 2.4, WIN, face)
                continue
            if face > 0 and not next_to_tower and ww > 2:
                wa, wb, zs, zh = c - 1.2, c + 1.2, zb + 2.20, zb + 2.65       # the back's slot windows
            else:
                wa, wb, zs, zh = c - ww / 2, c + ww / 2, zb + 1.33, zb + 1.33 + WH
            # the wall round the window in four panels, each its own grey (the mosaic's T and cross shapes)
            wall(ob, u0, u1, v, zb, zs, tone((k, r, face + 2), r), face)
            wall(ob, u0, u1, v, zh, zb + F, tone((k, r, face + 3), r), face)
            wall(ob, u0, wa, v, zs, zh, tone((k, r, face + 4), r), face)
            wall(ob, wb, u1, v, zs, zh, tone((k + 1, r, face + 4), r), face)
            wall(gb, wa, wb, vin, zs, zh, WIN, face)
    # the dark band
    wall(ob, 0.0, L, v, ZBAND0, ZBAND1, BAND, face)
    # the podium: glazed ground floor in blue frames, a band, the cream wall, the clerestory strip, a dark band
    vg = v - face * 0.6
    wall(gb, 0.0, L, vg, 0.0, 4.5, GROUND, face)
    nm = int(L / 3.0)
    for k in range(nm + 1):
        uu = k * L / nm
        wall(ob, uu - 0.12, uu + 0.12, vg + face * 0.05, 0.0, 4.5, BLUEF, face)
    quad(ob, (0.0, min(v, vg), 4.5), (0.0, max(v, vg), 4.5), (L, max(v, vg), 4.5), (L, min(v, vg), 4.5), PBAND)
    wall(ob, 0.0, L, v, 4.5, 5.1, PBAND, face)
    wall(ob, 0.0, L, v, 5.1, 10.1, CREAM, face)
    wall(gb, 0.0, L, vin, 10.1, 11.3, WIN, face)
    nb = int(L / 1.8)
    for k in range(nb + 1):
        uu = k * L / nb
        wall(ob, uu - 0.07, uu + 0.07, v + face * 0.02, 10.1, 11.3, BRONZE, face)
    wall(ob, 0.0, L, v, 11.3, ZP, PBAND, face)
    wall(ob, 0.0, L, vg, ZB, 0.0, PBAND, face)

# ================================================================================================ the ends
for end in (-1, 1):
    u = 0.0 if end < 0 else L
    side(ob, u, 0.0, D, ZB, ZBAND0, ENDW, end)
    side(ob, u, 0.0, D, ZBAND0, ZBAND1, BAND, end)
    uo = u + end * 0.05
    for r in range(NF):                                  # a column of small windows by the front corner
        zb = ZP + F * r
        side(gb, uo, 0.9, 1.7, zb + 1.5, zb + 2.3, WIN, end)
    # the Adinkra mural, a little proud of the wall
    um = u + end * 0.1

    def flat(pts, mat, du=0.0):
        q = [(um + end * du, a, b) for a, b in pts]
        ob.face([P(*p) for p in (q if end > 0 else q[::-1])], mat)

    # a pale heart high in the middle
    hz, hv, hs = 31.0, 9.8, 5.4
    heart = []
    for k in range(25):
        t = 2 * math.pi * k / 25
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        heart.append((hv + x / 16 * hs, hz + y / 16 * hs))
    for k in range(len(heart)):
        flat([(hv, hz), heart[k], heart[(k + 1) % len(heart)]], PALE)
    # a red ring high near the front edge
    rc, rz = 3.8, 38.0
    for k in range(16):
        a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
        flat([(rc + r * math.cos(a), rz + r * math.sin(a)) for r, a in ((1.9, a0), (1.9, a1), (1.2, a1), (1.2, a0))], RED, 0.02)
    # a white comb (duafe): a spine with teeth
    cz0, cz1, cv = 18.0, 27.0, 12.5
    for (va, vb, za, zz) in [(cv - 0.6, cv + 0.6, cz0, cz1)] + [(cv + 0.6, cv + 3.0, z, z + 0.6) for z in (cz0 + 1.0, cz0 + 3.0, cz0 + 5.0, cz0 + 7.0)]:
        flat([(va, za), (vb, za), (vb, zz), (va, zz)], MURALW)
    # a red bird (sankofa) low down: a body, a neck turned back, a beak
    bird = [(4.0, 14.0), (8.0, 14.6), (9.4, 16.4), (8.2, 17.6), (6.6, 17.0), (7.4, 16.0), (5.0, 15.8)]
    bc = (sum(p[0] for p in bird) / len(bird), sum(p[1] for p in bird) / len(bird))
    for k in range(len(bird)):
        flat([bc, bird[k], bird[(k + 1) % len(bird)]], RED)

# ================================================================================================ roofs and the twelfth storey
quad(ob, (0.0, 0.0, ZBAND1), (L, 0.0, ZBAND1), (L, D, ZBAND1), (0.0, D, ZBAND1), ROOF)
for (a, b) in ((29.4, 71.6), (80.3, 122.1)):
    v0, v1 = 2.0, D - 2.0
    # the front: a ribbon of glass between a sill band and the cornice
    wall(ob, a, b, v0, ZBAND1, ZBAND1 + 0.5, BAND, -1)
    wall(gb, a, b, v0 + 0.05, ZBAND1 + 0.5, Z12T - 0.9, WIN, -1)
    nm = int((b - a) / 1.8)
    for k in range(nm + 1):
        uu = a + (b - a) * k / nm
        wall(ob, uu - 0.06, uu + 0.06, v0 - 0.02, ZBAND1 + 0.5, Z12T - 0.9, FRAME, -1)
    wall(ob, a, b, v0 - 0.3, Z12T - 0.9, Z12T, CORNICE, -1)
    # the back: separate windows in a light wall
    wall(ob, a, b, v1, ZBAND1, Z12T - 0.9, WHITE, 1)
    n = int((b - a) / BAY)
    for k in range(n):
        cu = a + (b - a) * (k + 0.5) / n
        wall(gb, cu - 1.0, cu + 1.0, v1 + 0.05, ZBAND1 + 0.9, ZBAND1 + 2.2, WIN, 1)
    wall(ob, a, b, v1 + 0.3, Z12T - 0.9, Z12T, CORNICE, 1)
    side(ob, a, v0, v1, ZBAND1, Z12T, WHITE, -1)
    side(ob, b, v0, v1, ZBAND1, Z12T, WHITE, 1)
    quad(ob, (a, v0 - 0.3, Z12T), (b, v0 - 0.3, Z12T), (b, v1 + 0.3, Z12T), (a, v1 + 0.3, Z12T), ROOF)
# walled plant over both end sections
for (a, b) in ((6.6, 20.5), (L - 20.5, L - 6.6)):
    box(ob, a, b, 2.6, 15.0, ZBAND1, ZBAND1 + 1.4, BAND, top=False)
    for k in range(4):
        for j in range(2):
            cu, cv = a + 1.8 + (b - a - 3.6) * (k + 0.5) / 4, 4.8 + 6.0 * j
            box(ob, cu - 1.2, cu + 1.2, cv - 1.4, cv + 1.4, ZBAND1, ZBAND1 + 1.1, PLANT)

# ================================================================================================ the towers
for (a, b) in TOWERS_E:
    va, vb = -0.6, D + 0.6
    # grey frame piers and the recessed teal glass, front and back
    for (pa, pb) in ((a, a + 1.3), (b - 1.3, b)):
        box(ob, pa, pb, va, vb, 0.0, Z12T, FRAME)
    wall(gb, a + 1.3, b - 1.3, va + 0.3, ZP, Z12T, TEAL, -1)
    wall(gb, a + 2.4, b - 2.4, vb - 0.3, ZP, Z12T, TEAL, 1)
    wall(ob, a + 1.3, a + 2.4, vb - 0.3, ZP, Z12T, FRAME, 1)
    wall(ob, b - 2.4, b - 1.3, vb - 0.3, ZP, Z12T, FRAME, 1)
    for z in [ZP + 0.95 * k for k in range(1, int((Z12T - ZP) / 0.95))]:
        wall(ob, a + 1.3, b - 1.3, va + 0.28, z - 0.04, z + 0.04, FRAME, -1)
    # the recessed plant level, the cap slab, the ring drum
    box(ob, a + 0.5, b - 0.5, va + 0.5, vb - 0.5, Z12T, Z12T + 0.6, BAND, top=False)
    box(ob, a - 0.8, b + 0.8, va - 0.8, vb + 0.8, Z12T + 0.6, Z12T + 1.1, CAP)
    cu, cv, R = (a + b) / 2, D / 2, 3.6
    zd0, zd1 = Z12T + 1.1, Z12T + 2.9
    for k in range(20):
        a0, a1 = 2 * math.pi * k / 20, 2 * math.pi * (k + 1) / 20
        o0, o1 = (cu + R * math.cos(a0), cv + R * math.sin(a0)), (cu + R * math.cos(a1), cv + R * math.sin(a1))
        i0, i1 = (cu + (R - 0.3) * math.cos(a0), cv + (R - 0.3) * math.sin(a0)), (cu + (R - 0.3) * math.cos(a1), cv + (R - 0.3) * math.sin(a1))
        ob.quad(P(*o1, zd0), P(*o0, zd0), P(*o0, zd1), P(*o1, zd1), DRUM)
        ob.quad(P(*i0, zd0), P(*i1, zd0), P(*i1, zd1), P(*i0, zd1), DRUM)
        ob.quad(P(*o0, zd1), P(*o1, zd1), P(*i1, zd1), P(*i0, zd1), DRUM)

# the central tower
a, b = TOWER_C
VF = -2.75
for (pa, pb, o) in ((a, a + 1.3, -1), (b - 1.2, b, 1)):
    box(ob, pa, pb, VF, 0.0, ZP, Z12T + 1.1, FIN)
    # the capitals, turned out at the top
    box(ob, min(pa, pa + o * 1.0), max(pb, pb + o * 1.0), VF - 0.2, 0.0, Z12T + 1.1, Z12T + 1.6, FIN)
    for r in range(NF + 1):                              # a bracket at every floor, out sideways like a ladder's rungs
        z = ZP + F * r
        if o < 0:
            box(ob, pa - 1.3, pa, VF + 0.4, VF + 1.2, z - 0.15, z + 0.15, FIN)
        else:
            box(ob, pb, pb + 1.3, VF + 0.4, VF + 1.2, z - 0.15, z + 0.15, FIN)
for (ga, gbb, m) in ((68.4, 72.4, TEALC), (72.4, 79.3, BLUE), (79.3, 83.4, TEALC)):
    wall(gb, ga, gbb, VF + 0.3, ZP, Z12T + 0.6, m, -1)
for z in [ZP + 0.9 * k for k in range(1, int((Z12T + 0.6 - ZP) / 0.9))]:
    wall(ob, a + 1.3, b - 1.2, VF + 0.28, z - 0.03, z + 0.03, FRAME, -1)
for uu in [a + 1.3 + 0.9 * k for k in range(1, int((b - a - 2.5) / 0.9) + 1)]:
    wall(ob, uu - 0.03, uu + 0.03, VF + 0.28, ZP, Z12T + 0.6, FRAME, -1)
quad(ob, (a, VF, Z12T + 0.6), (b, VF, Z12T + 0.6), (b, 2.0, Z12T + 0.6), (a, 2.0, Z12T + 0.6), FIN)
# a tan box behind the canopy, and the canopy: a shallow arc across the front, its tips turned up
box(ob, a + 3.0, b - 3.0, VF + 1.0, 2.0, Z12T + 0.6, Z12T + 2.0, FIN)
cu = (a + b) / 2
n = 14
for k in range(n):
    x0, x1 = -9.0 + 18.0 * k / n, -9.0 + 18.0 * (k + 1) / n
    z0 = Z12T + 2.0 + 1.1 * (abs(x0) / 9.0) ** 5
    z1 = Z12T + 2.0 + 1.1 * (abs(x1) / 9.0) ** 5
    vo0, vo1 = VF - 1.5 - 0.6 * (1 - (x0 / 9.0) ** 2), VF - 1.5 - 0.6 * (1 - (x1 / 9.0) ** 2)
    vb_ = 1.5
    ob.quad(P(cu + x0, vo0, z0 + 0.4), P(cu + x1, vo1, z1 + 0.4), P(cu + x1, vb_, z1 + 0.4), P(cu + x0, vb_, z0 + 0.4), CANOPY)
    ob.quad(P(cu + x0, vb_, z0), P(cu + x1, vb_, z1), P(cu + x1, vo1, z1), P(cu + x0, vo0, z0), CANOPY)
    ob.quad(P(cu + x0, vo0, z0), P(cu + x1, vo1, z1), P(cu + x1, vo1, z1 + 0.4), P(cu + x0, vo0, z0 + 0.4), CANOPY)

# the terracotta tower at the back, its plant box, and the block at its foot
ta, tb = 72.0, 80.5
box(ob, ta, tb, D, D + 6.0, 0.0, Z12T, ORANGE, top=False)
box(ob, ta - 0.3, tb + 0.3, D - 0.3, D + 6.3, Z12T, Z12T + 0.8, ORANGE)
box(ob, ta + 0.8, tb - 0.8, D + 0.8, D + 5.2, Z12T + 0.8, Z12T + 2.8, BAND)
for r in range(NF):
    zb = ZP + F * r
    side(gb, tb + 0.03, D + 2.6, D + 3.2, zb + 0.9, zb + 2.6, WIN, 1)
box(ob, ta - 3.0, tb + 3.0, D, D + 10.5, 0.0, 11.0, ORANGE)
wall(gb, ta - 2.0, tb + 2.0, D + 10.55, 1.5, 9.5, BASEGL, 1)
for k in range(3):
    for j in range(2):
        box(ob, ta - 1.5 + 4.2 * k, ta + 0.6 + 4.2 * k, D + 1.5 + 4.0 * j, D + 3.5 + 4.0 * j, 11.0, 12.1, PLANT)

# ================================================================================================ the mast
MU, MV, MZ, MH = 57.0, 14.0, Z12T, 19.0


def beam(b, p, q, w, mat):
    """A square bar from p to q (u, v, z), w across: the mast's legs and braces."""
    du, dv, dz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
    ln = math.sqrt(du * du + dv * dv + dz * dz)
    t = (du / ln, dv / ln, dz / ln)
    s = (-t[1], t[0], 0.0) if abs(t[2]) < 0.99 else (1.0, 0.0, 0.0)
    sl = math.hypot(s[0], s[1]) or 1.0
    s = (s[0] / sl, s[1] / sl, 0.0)
    up = (t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0])

    def c(o, sa, su):
        return P(o[0] + s[0] * sa + up[0] * su, o[1] + s[1] * sa + up[1] * su, o[2] + s[2] * sa + up[2] * su)
    ring = [(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)]
    for k in range(4):
        (s0, t0), (s1, t1) = ring[k], ring[(k + 1) % 4]
        b.quad(c(p, s0, t0), c(p, s1, t1), c(q, s1, t1), c(q, s0, t0), mat)


def leg(i, z):
    """A point on leg i of the triangular lattice at height z: 2.8 m across at the foot, 1 m at the top."""
    r = 1.6 - 1.0 * (z - MZ) / MH
    ang = math.pi / 2 + 2 * math.pi * i / 3
    return (MU + r * math.cos(ang), MV + r * math.sin(ang), z)


for i in range(3):
    beam(ob, leg(i, MZ), leg(i, MZ + MH), 0.16, MAST)
for z in [MZ + 2.4 * k for k in range(1, int(MH / 2.4) + 1)]:
    for i in range(3):
        beam(ob, leg(i, z), leg((i + 1) % 3, z), 0.07, MAST)
        beam(ob, leg(i, z - 2.4), leg((i + 1) % 3, z), 0.05, MAST)
for z in (MZ + MH - 1.0, MZ + MH - 4.0):                  # rings of panel antennas
    for i in range(3):
        p = leg(i, z)
        box(ob, p[0] - 0.2, p[0] + 0.2, p[1] - 0.2, p[1] + 0.2, z - 1.0, z + 0.6, MAST)
beam(ob, (MU, MV, MZ + MH), (MU, MV, MZ + MH + 1.5), 0.05, MAST)

ob.done()
gb.done()
A.export("job-600")
