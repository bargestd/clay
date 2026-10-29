"""James Fort, Jamestown (English, 1673; a prison from the 1900s to 2008): the fort on its rock over Harbour Close, its
prison yard up to High Street, and the yard's gate.

References (looked at only; docs/hero/landmarks/james-fort.md): Google Street View on Harbour Close (Feb 2016, the panoramas
at site (38.9,-16.1), (27.5,-21.6), (-0.2,-35.3) and (-20.5,-40.2)) and on High Street (Sept 2024, at (-57.9,-4.1) to
(-12.0,84.0)); Wikimedia Commons "James Fort, Accra.jpg" (Newfoundlandguy, 2010), "Fort James at Jamestown. A view from
behind.jpg" (Adotey Hoffman, 2014), "James Fort.jpg" (Livinba, 2012), "James Fort Ghana.jpg" (Synth85, 2018), "James Fort
Ghana 2 to 5.jpg" (Shahadusadik, 2016), "GH038 to GH040.JPG" (Adotey Hoffman, 2014), all CC BY-SA 3.0 or 4.0; the
satellite (Google 2026 at 0.07 m, Esri) and OSM way 177958818.

Sizes. The plan is read off the satellite turned into the fort's own frame (u along 42 deg from east, to the north-east;
v to the north-west, landward), which OSM's outline agrees with to about a metre: the fort is 41 x 42 m, the sea faces to
the south-east and south-west. Heights come from the Street View panoramas, their headings calibrated on the Jamestown
Lighthouse (a "fov 90" capture is 118 deg across), the distance to each face from the plan: on Harbour Close the stone
rises 8.2 m over the road to a ledge and a parapet of concrete block 2 m over it (its top 10.2 m over the road, the
notes' 10-12 m), and the long block of the upper cells behind it 13.1 m to its eaves. On High Street the yard wall is
4.4 m with a 1.0 m black plinth (the panorama at (-21.1,63.7), 8.8 m from it), the gate's block 5.0 m with a 2.9 m arch
(the panorama in front of it, 17 m off), the four-window block 6.3 m to its eaves.

Ground. In the game the High Street plateau stands at 10.5 to 12 m and the harbour at 3.8 to 4.2 m, the bluff between
them running through the fort's north-western half. The fort is one rigid group (ground-jf) standing on the harbour (the
lowest ground under it, 3.5 m, is z = 0 here): its rock and walls run 2.5 m below that, its court is level with High
Street (7.6 m up), so the plateau the game has inside the fort stays under the court (at most 10.8 m against 11.1). The yard's walls and ground drape over the plateau (drape_), the yard's
buildings stand on the mean ground under each (ground-mid*).

What the model has:
- the curtain on the rock: battered rubble stone with a string course and a ledge, a parapet of concrete block; the
  sea faces with raking buttresses, a battered apron at the south corner and a pier at the east one; the faces to the
  yard whitewashed; a mound of rock with a stone retaining wall and grass in front of the east faces (its trees go to
  the game's vegetation);
- the south terrace inside the sea faces, open and sandy; behind it the long block of the upper cells, two storeys of
  concrete block with a row of louvred vents under a low roof of sheets, and the gabled block at its west end over the
  south-west face;
- the central block under a dark hipped roof, the north range under a corrugated roof against the landward curtain,
  the west corner building under a hipped roof, the west cells under a flat slab, and the east cells roofless (the
  ruinous part);
- the prison yard to High Street, drawn as packed sand: its street wall whitewashed over a black plinth, the gate in a
  return of the wall (an arched opening with black steel leaves under a cornice), the two-storey block with four
  louvred windows in the street front, the high block north-west of the fort with its twin concrete vent on the roof,
  the long shed behind a low wall at the south-west end, the walls back to the fort.

Guessed: the inside of the fort (the blocks are read from the roofs; their heights, doors and windows are not seen in
any reference); the course of the yard's north-east and south-west walls; the north range's height. Left out: the signs
over the gate ("JAMES FORT PRISON") and on the walls, the broken glass along the wall tops, the market stalls.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("james-fort")

# ------------------------------------------------------------------------------------------------ frame and levels
ANG = math.radians(42.0)
T = (math.cos(ANG), math.sin(ANG))   # u: along the fort, north-east
N = (-T[1], T[0])                    # v: across it, north-west (landward)
O = (-1.0, 1.0)                      # the fort's centre in site metres


def XY(u, v):
    return (O[0] + T[0] * u + N[0] * v, O[1] + T[1] * u + N[1] * v)


def P(u, v, z):
    x, y = XY(u, v)
    return (x, y, z)


# (z = 0 is the lowest ground under the fort's box in the game, 3.5 m; Harbour Close at its foot is 0.4 m over that)
ZB = -2.5      # walls and rock run this far under the harbour road
ZR = 1.8       # the rock's top under the sea faces
ZS = 4.0       # the string course
ZL = 8.7       # the stone's top, the ledge
ZP = 10.7      # the parapet's top (10.3 m over the road)
ZC = 7.6       # the court (level with High Street, over the plateau the game has inside the fort)
ZT = 9.2       # the south terrace
ZE_S = 13.6    # the upper cells' eaves

# ------------------------------------------------------------------------------------------------ looks
STONE = A.op("pitch", "#786b5b", rough=0.92, wear=0.7)       # battered rubble stone in paler mortar, weathered grey-brown
ROCK = A.op("concrete", "#6c6354", rough=0.95, wear=0.8)        # the rock under the walls
BLOCK = A.op("brick", "#80786a", rough=0.9, wear=0.6)        # the concrete-block parapet and the upper cells, coursed
LIME = A.op("render", "#e2ded6", rough=0.85, wear=0.5)       # whitewash
LIME_IN = A.op("render", "#d6d0c4", rough=0.9, wear=0.65)    # whitewash inside the fort, older
PLINTH = A.op("render", "#2b2a2d", rough=0.8, wear=0.3)
CORR = A.op("ribbed", "#8d8a83", rough=0.6, metal=0.35, wear=0.7)   # corrugated sheets, rust-grey
CORR_D = A.op("ribbed", "#55595b", rough=0.6, metal=0.35, wear=0.6)  # the central block's dark roof
SLAB = A.op("concrete", "#9a958c", rough=0.9, wear=0.6)
SAND = A.op("render", "#b4a385", rough=0.97, wear=0.4)
TURF = A.op("turf", "#66703f", rough=0.95)
DARK = A.op("render", "#26272a", rough=0.8)                   # openings, vents
STEEL = A.op("metal", "#1d1e21", rough=0.55, metal=0.6, wear=0.3)  # the gate's leaves (black since 2018)
WICKET = A.op("metal", "#2a2b2e", rough=0.5, metal=0.6)
LOUVRE = A.op("louvre", "#3b3e41", rough=0.6, wear=0.3)
VENT = A.op("concrete", "#8f8b84", rough=0.85, wear=0.5)
VENTS = A.op("louvre", "#3a3936", rough=0.8, wear=0.4)       # the upper cells' ventilation openings

fb = A.Builder("ground-jf-fort")       # the fort, rigid on the harbour's level
yb = A.Builder("drape_jf-yard")        # the yard's walls and ground, on the plateau


def q(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def ubox(b, u0, u1, v0, v1, z0, z1, mat, top=True, top_mat=None):
    c = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
    for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        b.face([c[i] for i in f], mat)
    if top:
        b.face([c[i] for i in (4, 5, 6, 7)], top_mat or mat)


def ring_xy(r, z):
    return [P(u, v, z) for u, v in r]


# ================================================================================================ the curtain
# (u, v), counter-clockwise from the south corner: the terrace's sea faces, its flank, the upper cells' outer wall, the
# north-east faces, the landward face, the west corner and the west face
FORT = [(-20.5, -22.2), (3.6, -22.2), (9.8, -14.4), (11.0, -12.2), (18.6, -12.2), (18.6, 5.9), (20.8, 5.9), (20.8, 19.6),
        (-20.8, 19.6), (-20.8, 8.5), (-16.6, 8.5), (-16.6, -10.2), (-20.5, -10.2)]
SEA = {0, 1, 2, 3, 4, 5, 6, 12}        # the edges over the rock; the others face the yards and are whitewashed
CELLS = 3                              # the upper cells' own wall rises from this edge's ledge: no parapet on it
# the outer face bottom-up: (z, offset out from the parapet's line)
PROFILE = [(ZB, 1.5), (ZR, 1.1), (ZR, 0.85), (ZS, 0.52), (ZS + 0.18, 0.5), (ZL, 0.06), (ZL, 0.2), (ZL + 0.22, 0.2),
           (ZL + 0.22, 0.0), (ZP, 0.0)]


def band_mat(edge, k):
    if edge in SEA:
        return [ROCK, ROCK, STONE, STONE, STONE, STONE, STONE, STONE, BLOCK][k]
    return [STONE, STONE, STONE, STONE, LIME, LIME, LIME, LIME, LIME][k]


rings = [ring_xy(A.offset_ring(FORT, off) if off else FORT, z) for z, off in PROFILE]
nE = len(FORT)
for e in range(nE):
    f = (e + 1) % nE
    for k in range(len(PROFILE) - 1):
        if e == CELLS and k == len(PROFILE) - 2:
            continue
        r0, r1 = rings[k], rings[k + 1]
        fb.quad(r0[e], r0[f], r1[f], r1[e], band_mat(e, k))
# the parapet's top and its inner face, down to the court
inner = A.offset_ring(FORT, -0.55)
top_o, top_i = ring_xy(FORT, ZP), ring_xy(inner, ZP)
low_i = ring_xy(inner, ZC - 0.2)
for e in range(nE):
    if e == CELLS:
        continue
    f = (e + 1) % nE
    fb.quad(top_o[e], top_o[f], top_i[f], top_i[e], BLOCK if e in SEA else LIME)
    fb.quad(top_i[f], top_i[e], low_i[e], low_i[f], LIME_IN)
# the court
fb.polygon([XY(u, v) for u, v in inner], ZC, SAND)


def face_off(z):
    """the sea faces' offset out from the parapet's line at height z (the stone's batter)"""
    pts = [(ZR, 0.85), (ZS, 0.52), (ZS + 0.18, 0.5), (ZL, 0.06)]
    if z <= pts[0][0]:
        return pts[0][1]
    for (z0, o0), (z1, o1) in zip(pts, pts[1:]):
        if z <= z1:
            return o0 + (o1 - o0) * (z - z0) / max(z1 - z0, 1e-6)
    return 0.06


def along(a, c):
    """a point maker on the face from FORT corner a to c: s metres along it, d out of the fort, z up"""
    L = math.hypot(c[0] - a[0], c[1] - a[1])
    t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L)
    n = (t[1], -t[0])                  # out of the fort (the ring is counter-clockwise)
    return lambda s, d, z: P(a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d, z)


def raking(b, a, c, s, w, out, zt, mat=STONE):
    """A raking buttress against the face from a to c, centred s metres along it, w wide, its foot `out` metres out
    from the face, its back sloping up to meet the face at zt."""
    pt = along(a, c)
    s0, s1 = s - w / 2, s + w / 2
    fz, fo = ZR + 0.6, face_off(ZR) + out
    to = face_off(zt) + 0.15
    b.quad(pt(s0, fo, fz), pt(s1, fo, fz), pt(s1, to, zt), pt(s0, to, zt), mat)
    for ss in (s0, s1):
        b.face([pt(ss, face_off(ZR) - 0.1, ZB), pt(ss, fo, ZB), pt(ss, fo, fz), pt(ss, to, zt), pt(ss, face_off(zt) - 0.1, zt)], mat)
    b.quad(pt(s0, fo, ZB), pt(s1, fo, ZB), pt(s1, fo, fz), pt(s0, fo, fz), mat)


def pier(b, a, c, s, w, out, z0, z1, mat=STONE):
    """A pier standing out from the face to z1, its foot sloped out below z0."""
    pt = along(a, c)
    s0, s1 = s - w / 2, s + w / 2
    for zz0, zz1, d0, d1 in ((ZB, z0, face_off(z0) + out + 1.2, face_off(z0) + out), (z0, z1, face_off(z0) + out, face_off(z1) + out)):
        b.quad(pt(s0, d0, zz0), pt(s1, d0, zz0), pt(s1, d1, zz1), pt(s0, d1, zz1), mat)
        for ss in (s0, s1):
            b.quad(pt(ss, face_off(zz0) - 0.1, zz0), pt(ss, d0, zz0), pt(ss, d1, zz1), pt(ss, face_off(zz1) - 0.1, zz1), mat)
    b.quad(pt(s0, face_off(z1) - 0.1, z1), pt(s1, face_off(z1) - 0.1, z1), pt(s1, face_off(z1) + out, z1), pt(s0, face_off(z1) + out, z1), mat)


A0, B0, L0 = FORT[0], FORT[1], FORT[12]
# the terrace's sea face: two raking buttresses and a pier at the east corner (Harbour Close, Feb 2016); the south-west
# face: one raking buttress
for s in (11.5, 18.5):
    raking(fb, A0, B0, s, 1.5, 3.0, ZL - 0.9)
pier(fb, A0, B0, 23.2, 1.7, 0.6, 4.6, ZL)
raking(fb, L0, A0, 6.5, 1.5, 2.6, ZL - 1.2)
# the south corner's battered apron
apr_top = P(A0[0] - 0.5, A0[1] - 0.5, 5.6)
foot_o = P(A0[0] - 2.9, A0[1] - 2.9, ZR)
foot_a = P(A0[0] + 4.5, A0[1] - 1.0, ZR)        # along the south-east face
foot_b = P(A0[0] - 1.0, A0[1] + 4.5, ZR)        # along the south-west face
fb.face([foot_a, foot_o, apr_top], STONE)
fb.face([foot_o, foot_b, apr_top], STONE)
fb.quad((foot_a[0], foot_a[1], ZB), (foot_o[0], foot_o[1], ZB), foot_o, foot_a, ROCK)
fb.quad((foot_o[0], foot_o[1], ZB), (foot_b[0], foot_b[1], ZB), foot_b, foot_o, ROCK)

# ------------------------------------------------------------------------------------------------ the mound to the east
# rock and earth in front of the flank and the upper cells, held by a stone wall along the harbour road (its top 4.3 m
# over the road), grass on it rising to the walls' foot; its trees are the game's
M_OUT = [(4.6, -23.5), (9.0, -23.8), (14.0, -23.4), (19.5, -21.8), (23.4, -17.6), (25.0, -11.0), (25.6, -4.0), (25.0, 3.0), (23.6, 9.0)]
M_IN = [(4.6, -23.1, 2.4), (7.2, -19.9, 3.6), (10.3, -15.0, 5.4), (12.5, -13.1, 8.0), (16.0, -13.1, 8.4), (19.7, -12.6, 7.6),
        (19.7, -5.0, 5.8), (19.7, 2.0, 4.8), (21.9, 9.0, 4.6)]
ZM0 = 4.7
for (a, c), (ai, ci) in zip(zip(M_OUT, M_OUT[1:]), zip(M_IN, M_IN[1:])):
    q(fb, (a[0], a[1], ZM0), (c[0], c[1], ZM0), ci, ai, TURF)
    q(fb, (a[0], a[1], ZB), (c[0], c[1], ZB), (c[0], c[1], ZM0), (a[0], a[1], ZM0), ROCK)
    q(fb, (a[0], a[1], ZM0), (c[0], c[1], ZM0), (c[0], c[1], ZM0 + 0.15), (a[0], a[1], ZM0 + 0.15), STONE)   # its coping

# ================================================================================================ the buildings inside


def gabled(b, u0, u1, v0, v1, z0, ze, rise, wall, roof, over=0.35, along_u=True):
    """A block with a gabled roof, its ridge along u (or v)."""
    ubox(b, u0, u1, v0, v1, z0, ze, wall, top=False)
    zr = ze + rise
    if along_u:
        vm = (v0 + v1) / 2
        dz = over * rise / ((v1 - v0) / 2)
        for (va, vb) in ((v0 - over, vm), (v1 + over, vm)):
            q(b, (u0 - over, va, ze - dz), (u1 + over, va, ze - dz), (u1 + over, vb, zr), (u0 - over, vb, zr), roof)
        for uu in (u0, u1):
            b.face([P(uu, v0, ze), P(uu, v1, ze), P(uu, vm, zr)], wall)
    else:
        um = (u0 + u1) / 2
        dz = over * rise / ((u1 - u0) / 2)
        for (ua, ub) in ((u0 - over, um), (u1 + over, um)):
            q(b, (ua, v0 - over, ze - dz), (ua, v1 + over, ze - dz), (ub, v1 + over, zr), (ub, v0 - over, zr), roof)
        for vv in (v0, v1):
            b.face([P(u0, vv, ze), P(u1, vv, ze), P(um, vv, zr)], wall)


def openings(b, s0, s1, at, z0, z1, n, w, out=-1, along_u=True, mat=DARK):
    """n dark openings w wide, spread from s0 to s1 along a face at v = at (along_u) or u = at, on the side `out`"""
    for k in range(n):
        c = s0 + (s1 - s0) * (k + 0.5) / n
        d = at + 0.03 * out
        if along_u:
            q(b, (c - w / 2, d, z0), (c + w / 2, d, z0), (c + w / 2, d, z1), (c - w / 2, d, z1), mat)
        else:
            q(b, (d, c - w / 2, z0), (d, c + w / 2, z0), (d, c + w / 2, z1), (d, c - w / 2, z1), mat)


# the upper cells: two storeys of concrete block behind the terrace and over the rock, a row of vents under the eaves,
# a low roof of sheets with gables at both ends
u0, u1, v0, v1 = -12.5, 18.05, -12.2, -4.4
ubox(fb, u0, u1, v0, v1 - 0.01, ZC - 0.3, ZE_S, BLOCK, top=False)
q(fb, (u0, v1, ZC - 0.3), (u1, v1, ZC - 0.3), (u1, v1, ZE_S), (u0, v1, ZE_S), LIME_IN)     # its court side, whitewashed
gabled(fb, u0, u1, v0, v1, ZE_S, ZE_S, 1.2, BLOCK, CORR, over=0.45)
openings(fb, u0 + 0.8, u1 - 0.8, v0, ZE_S - 1.2, ZE_S - 0.65, 16, 1.05, mat=VENTS)       # the vents to the sea
openings(fb, u0 + 0.8, u1 - 0.8, v0, ZT + 1.5, ZT + 2.1, 10, 0.5)                       # small barred windows below
openings(fb, u0 + 1.5, u1 - 1.5, v1, ZC + 0.8, ZC + 2.8, 8, 1.1, out=1)                 # doors to the court
openings(fb, u0 + 1.5, u1 - 1.5, v1, ZE_S - 1.4, ZE_S - 0.7, 10, 0.9, out=1)
openings(fb, v0 + 1.5, v1 - 1.5, u1, ZE_S - 0.1, ZE_S + 0.5, 3, 0.6, out=1, along_u=False, mat=VENTS)
# the block at the terrace's west end, its gable over the south-west face (seen from Harbour Close's west end): the
# cells' tallest part, vents in its gable and along its sea side
u0, u1, v0, v1 = -20.0, -12.5, -17.2, -11.0
ZE_W = 13.3
gabled(fb, u0, u1, v0, v1, ZT - 0.3, ZE_W, 1.6, BLOCK, CORR, over=0.4)
openings(fb, v0 + 1.2, v1 - 1.2, u0, ZE_W - 0.2, ZE_W + 0.7, 4, 0.6, out=-1, along_u=False, mat=VENTS)
openings(fb, v0 + 1.2, v1 - 1.2, u0, ZT + 1.6, ZT + 2.2, 3, 0.5, out=-1, along_u=False)
openings(fb, u0 + 0.6, u1 - 0.6, v0, ZE_W - 1.2, ZE_W - 0.65, 4, 1.05, mat=VENTS)
openings(fb, u0 + 0.6, u1 - 0.6, v0, ZT + 0.4, ZT + 2.4, 2, 1.0)

# the central block: two storeys, whitewashed, under a dark hipped roof
u0, u1, v0, v1 = -9.5, 9.0, -2.8, 10.4
ZE_C = 12.8
ubox(fb, u0, u1, v0, v1, ZC - 0.3, ZE_C, LIME_IN, top=False)
fb.hip_roof([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)], ZE_C, 1.9, 0.5, CORR_D, fascia=LIME_IN)
for vv, o in ((v0, -1), (v1, 1)):
    openings(fb, u0 + 1.0, u1 - 1.0, vv, ZC + 0.9, ZC + 2.3, 6, 0.9, out=o)
    openings(fb, u0 + 1.0, u1 - 1.0, vv, ZC + 3.6, ZC + 4.6, 6, 0.9, out=o)
for uu, o in ((u0, -1), (u1, 1)):
    openings(fb, v0 + 1.0, v1 - 1.0, uu, ZC + 3.6, ZC + 4.6, 4, 0.9, out=o, along_u=False)

# the north range against the landward curtain: one storey, its roof over the parapet
gabled(fb, -10.5, 20.2, 12.6, 19.05, ZC - 0.3, ZC + 3.9, 1.1, LIME_IN, CORR, over=0.3)
openings(fb, -9.5, 19.0, 12.6, ZC + 0.4, ZC + 2.4, 10, 1.0)
# the west corner building, under a hipped roof
wc = [XY(-20.25, 9.05), XY(-10.5, 9.05), XY(-10.5, 19.05), XY(-20.25, 19.05)]
fb.prism(wc, ZC - 0.3, ZC + 3.6, LIME_IN)
fb.hip_roof(wc, ZC + 3.6, 1.6, 0.3, CORR)
# the west cells: a flat concrete slab over cells, a row of doors to the court
ubox(fb, -16.05, -11.2, -4.4, 8.5, ZC - 0.3, ZC + 3.4, LIME_IN, top=True, top_mat=SLAB)
openings(fb, -4.0, 8.0, -11.2, ZC + 0.2, ZC + 2.2, 7, 0.9, out=1, along_u=False)
# the east cells: roofless walls (the ruinous part), a lean-to over their north end
for vv in (-4.0, -0.2, 3.6, 7.4):
    ubox(fb, 10.6, 18.05, vv, vv + 0.35, ZC - 0.3, ZC + 3.4, LIME_IN, top_mat=STONE)
for uu in (10.6, 14.3):
    ubox(fb, uu, uu + 0.35, -4.0, 7.75, ZC - 0.3, ZC + 3.4, LIME_IN, top_mat=STONE)
gabled(fb, 10.6, 18.05, 7.75, 12.6, ZC - 0.3, ZC + 3.4, 0.8, LIME_IN, CORR, over=0.3, along_u=False)
# the south terrace, over the court's level; the step down to the court west of the upper cells
TER = [inner[0], inner[1], inner[2], (10.6, -12.2), (-12.5, -12.2), (-12.5, -11.0), (-19.95, -11.0)]
fb.polygon([XY(*p) for p in TER], ZT, SAND)
q(fb, (-19.95, -11.0, ZC), (-12.5, -11.0, ZC), (-12.5, -11.0, ZT), (-19.95, -11.0, ZT), STONE)

# ================================================================================================ the prison yard
# In site metres (x east, y north), on the plateau: every vertex follows the terrain (drape_).


def seg(b, a, c, z0, z1, mat, off=0.0):
    """A vertical strip along a to c (site metres), `off` to the left of travel, cut every 3 m."""
    dx, dy = c[0] - a[0], c[1] - a[1]
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L
    k = max(1, math.ceil(L / 3.0))
    for i in range(k):
        f0, f1 = i / k, (i + 1) / k
        p0 = (a[0] + dx * f0 + nx * off, a[1] + dy * f0 + ny * off)
        p1 = (a[0] + dx * f1 + nx * off, a[1] + dy * f1 + ny * off)
        b.quad((p0[0], p0[1], z0), (p1[0], p1[1], z0), (p1[0], p1[1], z1), (p0[0], p0[1], z1), mat)


def wall(b, pts, h, th=0.35, plinth=1.0, out_left=True, mat=LIME, inner=LIME, pmat=PLINTH, z0=-0.8):
    """A whitewashed wall along a polyline (site metres): its outer face (to the left of travel when out_left) over a
    black plinth, its top and its inner face; cut every 3 m so it follows the ground."""
    s = 1 if out_left else -1
    for a, c in zip(pts, pts[1:]):
        seg(b, a, c, z0, plinth, pmat, off=s * th / 2)
        seg(b, a, c, plinth, h, mat, off=s * th / 2)
        seg(b, c, a, z0, h, inner, off=s * th / 2)
        dx, dy = c[0] - a[0], c[1] - a[1]
        L = math.hypot(dx, dy)
        nx, ny = -dy / L * th / 2, dx / L * th / 2
        k = max(1, math.ceil(L / 3.0))
        for i in range(k):
            p0 = (a[0] + dx * i / k, a[1] + dy * i / k)
            p1 = (a[0] + dx * (i + 1) / k, a[1] + dy * (i + 1) / k)
            b.quad((p0[0] + nx, p0[1] + ny, h), (p1[0] + nx, p1[1] + ny, h), (p1[0] - nx, p1[1] - ny, h), (p0[0] - nx, p0[1] - ny, h), mat)
    for p in pts[1:-1] + [pts[0], pts[-1]]:            # posts at the ends and the bends
        b.box(p[0] - th / 2, p[1] - th / 2, z0, p[0] + th / 2, p[1] + th / 2, h + 0.04, mat)


# the low wall in front of the shed at the street front's south-west end
wall(yb, [(-40.9, 4.9), (-31.6, 16.4)], 1.25, th=0.3, plinth=0.3)
# the gate: in the wall from the high block's north corner to the four-window block, its opening right at the corner
G0, G1 = (-22.8, 27.5), (-22.4, 39.1)
GL = math.dist(G0, G1)
gt = ((G1[0] - G0[0]) / GL, (G1[1] - G0[1]) / GL)
gn = (-gt[1], gt[0])                                   # to the street (west)


def gp(s, d, z):
    return (G0[0] + gt[0] * s + gn[0] * d, G0[1] + gt[1] * s + gn[1] * d, z)


GS0, GS1 = 0.0, 5.6             # the gate's block along the wall
GO0, GO1 = 1.6, 4.5             # the opening, 2.9 m
ZSPR, ZCRN = 2.55, 3.1          # the arch's springing and crown
ZGB = 5.0                       # the block's top
wall(yb, [gp(GS1, 0, 0)[:2], G1], 4.5, plinth=1.1)
# the block: two piers and the head over the arch, standing 0.25 m out from the wall, its plinth rising to 1.7 m
D = 0.42
for (s0, s1) in ((GS0, GO0), (GO1, GS1)):
    for (za, zb, m) in ((-0.8, 1.7, PLINTH), (1.7, ZGB, LIME)):
        yb.quad(gp(s0, D, za), gp(s1, D, za), gp(s1, D, zb), gp(s0, D, zb), m)
arch = [(GO0 + (GO1 - GO0) * k / 8, ZSPR + (ZCRN - ZSPR) * math.sin(math.pi * k / 8)) for k in range(9)]
for (sa, za), (sb, zb) in zip(arch, arch[1:]):
    yb.quad(gp(sa, D, za), gp(sb, D, zb), gp(sb, D, ZGB), gp(sa, D, ZGB), LIME)
    yb.quad(gp(sa, D, za), gp(sb, D, zb), gp(sb, -0.2, zb), gp(sa, -0.2, za), LIME)       # the soffit
for ss in (GO0, GO1):                                                                       # the jambs
    yb.quad(gp(ss, D, -0.8), gp(ss, -0.2, -0.8), gp(ss, -0.2, ZSPR), gp(ss, D, ZSPR), LIME)
# the steel leaves, recessed, and the wicket in the left one
yb.quad(gp(GO0, -0.2, -0.5), gp(GO1, -0.2, -0.5), gp(GO1, -0.2, ZSPR), gp(GO0, -0.2, ZSPR), STEEL)
for (sa, za), (sb, zb) in zip(arch, arch[1:]):
    yb.face([gp(sa, -0.2, ZSPR), gp(sb, -0.2, ZSPR), gp(sb, -0.2, zb), gp(sa, -0.2, za)], STEEL)
yb.quad(gp(GO1 - 1.05, -0.17, 0.05), gp(GO1 - 0.2, -0.17, 0.05), gp(GO1 - 0.2, -0.17, 2.0), gp(GO1 - 1.05, -0.17, 2.0), WICKET)
# the block's ends, its top, the cornice band and the coping
for ss in (GS0, GS1):
    yb.quad(gp(ss, -0.2, -0.8), gp(ss, D, -0.8), gp(ss, D, ZGB), gp(ss, -0.2, ZGB), LIME)
yb.quad(gp(GS0, D, ZGB), gp(GS1, D, ZGB), gp(GS1, -0.2, ZGB), gp(GS0, -0.2, ZGB), LIME)
for (za, zb, dd) in ((3.55, 3.75, D + 0.16), (ZGB - 0.15, ZGB + 0.05, D + 0.1)):
    yb.quad(gp(GS0 - 0.1, dd, za), gp(GS1 + 0.1, dd, za), gp(GS1 + 0.1, dd, zb), gp(GS0 - 0.1, dd, zb), LIME)
    yb.quad(gp(GS0 - 0.1, D, zb), gp(GS1 + 0.1, D, zb), gp(GS1 + 0.1, dd, zb), gp(GS0 - 0.1, dd, zb), LIME)
    yb.quad(gp(GS0 - 0.1, D, za), gp(GS1 + 0.1, D, za), gp(GS1 + 0.1, dd, za), gp(GS0 - 0.1, dd, za), LIME)

# the four-window block (w880987959, shortened to the 8.4 m the panoramas show), and the street wall from its north
# corner to the yard's north-east corner, a door near the end
BW_SW, BW_SE = (-22.4, 39.1), (-16.93, 36.42)
fa = (0.349, 0.937)                                    # along its street face
BW_N = (BW_SW[0] + fa[0] * 8.4, BW_SW[1] + fa[1] * 8.4)
BW_E = (BW_SE[0] + fa[0] * 8.4, BW_SE[1] + fa[1] * 8.4)
NE_END = (-3.92, 82.45)
NE_FRONT = [BW_N, (-18.6, 49.3), (-10.9, 66.4), NE_END]
wall(yb, NE_FRONT, 4.4, plinth=1.0)
fdx, fdy = (NE_END[0] + 10.9) / math.dist(NE_END, (-10.9, 66.4)), (NE_END[1] - 66.4) / math.dist(NE_END, (-10.9, 66.4))
dpt = (-10.9 + fdx * 13.47, 66.4 + fdy * 13.47)                 # the door (from the panorama at (-12.0,84.0))
fnx, fny = -fdy * 0.2, fdx * 0.2
yb.quad((dpt[0] - fdx * 0.55 + fnx, dpt[1] - fdy * 0.55 + fny, -0.1), (dpt[0] + fdx * 0.55 + fnx, dpt[1] + fdy * 0.55 + fny, -0.1),
        (dpt[0] + fdx * 0.55 + fnx, dpt[1] + fdy * 0.55 + fny, 2.2), (dpt[0] - fdx * 0.55 + fnx, dpt[1] - fdy * 0.55 + fny, 2.2), STEEL)
# the yard's north-east wall back to the fort, and the south-west wall from the shed down to the fort's west face
wall(yb, [NE_END, (1.0, 58.0), (3.2, 33.5)], 3.6, plinth=0.6)
wall(yb, [(-40.9, 4.9), (-39.6, 2.6), (-38.3, -6.6), (-36.7, -10.3), (-35.0, -14.2), (-30.5, -25.7), XY(-20.9, -10.2)], 3.0, plinth=0.6, out_left=False)


def clip(poly, x0, y0, x1, y1):
    """Sutherland-Hodgman: a polygon cut to a box."""
    def cut(pts, inside, inter):
        out = []
        for i in range(len(pts)):
            a, c = pts[i - 1], pts[i]
            if inside(c):
                if not inside(a):
                    out.append(inter(a, c))
                out.append(c)
            elif inside(a):
                out.append(inter(a, c))
        return out
    lerp = lambda a, c, t: (a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t)
    for inside, inter in ((lambda p: p[0] >= x0, lambda a, c: lerp(a, c, (x0 - a[0]) / (c[0] - a[0]))),
                          (lambda p: p[0] <= x1, lambda a, c: lerp(a, c, (x1 - a[0]) / (c[0] - a[0]))),
                          (lambda p: p[1] >= y0, lambda a, c: lerp(a, c, (y0 - a[1]) / (c[1] - a[1]))),
                          (lambda p: p[1] <= y1, lambda a, c: lerp(a, c, (y1 - a[1]) / (c[1] - a[1])))):
        poly = cut(poly, inside, inter)
        if not poly:
            break
    return poly


# the yard's ground: packed sand, in pieces of at most 6 m so it follows the plateau
YARD = [(-40.6, 5.0), (-31.6, 16.1), (-30.2, 20.1), (-22.8, 27.5), (-22.4, 39.1), BW_N, (-18.6, 49.3), (-10.9, 66.4),
        (-4.0, 82.1), (0.8, 58.0), (2.9, 33.7), XY(20.8, 19.6), XY(-20.8, 19.6), (-33.6, -1.0), (-39.3, 2.6)]
xs, ys = [p[0] for p in YARD], [p[1] for p in YARD]
gx0, gy0 = math.floor(min(xs)), math.floor(min(ys))
for i in range(int(math.ceil((max(xs) - gx0) / 6.0))):
    for j in range(int(math.ceil((max(ys) - gy0) / 6.0))):
        piece = clip(YARD, gx0 + 6 * i, gy0 + 6 * j, gx0 + 6 * (i + 1), gy0 + 6 * (j + 1))
        if len(piece) >= 3 and abs(A.signed_area(piece)) > 0.05:
            yb.polygon(A.ccw(piece), 0.06, SAND)

fb.done()
yb.done()

# ------------------------------------------------------------------------------------------------ the yard's buildings
# each on the mean ground under it (site metres)


def edge_frame(a, c):
    dx, dy = c[0] - a[0], c[1] - a[1]
    L = math.hypot(dx, dy)
    t = (dx / L, dy / L)
    return t, (t[1], -t[0]), L          # along, out (for a counter-clockwise ring), length


def on_face(b, a, c, s0, s1, z0, z1, mat, d=0.03):
    t, n, L = edge_frame(a, c)
    p = lambda s, z: (a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d, z)
    b.quad(p(s0, z0), p(s1, z0), p(s1, z1), p(s0, z1), mat)


# the four-window block in the street front: two storeys, its street face on the wall's line over the black plinth, four
# louvred windows upstairs and one in its south-west end, a low hipped roof of rusty sheets on a dark fascia
r = A.ccw([BW_SW, BW_SE, BW_E, BW_N])
ab = A.Builder("ground-midjfa-block")
ab.prism(r, -0.8, 6.3, LIME)
for i in range(4):
    a, c = r[i], r[(i + 1) % 4]
    t, n, L = edge_frame(a, c)
    if n[0] < -0.6:                                    # the street face
        on_face(ab, a, c, 0.0, L, -0.8, 1.0, PLINTH)
        for s in (1.06, 2.59, 4.11, 5.77):            # from the south-west corner (High Street panoramas)
            ss = s if math.dist(a, BW_SW) < 0.1 else L - s
            on_face(ab, a, c, ss - 0.5, ss + 0.5, 4.35, 5.35, LOUVRE, d=0.04)
    elif n[1] < -0.6:                                  # the south-west end
        on_face(ab, a, c, 0.0, L, -0.8, 1.0, PLINTH)
        on_face(ab, a, c, L / 2 - 0.45, L / 2 + 0.45, 4.35, 5.35, LOUVRE, d=0.04)
ab.hip_roof(r, 6.3, 1.1, 0.6, CORR, fascia=DARK)
ab.done()


def outside_curtain(p, vmin=19.9):
    """a point of an OSM outline pushed out of the fort's curtain (its v at least vmin)"""
    dx, dy = p[0] - O[0], p[1] - O[1]
    u, v = dx * T[0] + dy * T[1], dx * N[0] + dy * N[1]
    return XY(u, max(v, vmin))


# the high block north-west of the fort (w777917235): one tall storey to a parapet, a flat roof, broken windows in its
# south-west face, the twin concrete vent on its roof; built against the curtain
r = A.ccw([outside_curtain(p) for p in A.outline(S, "w777917235")])
cb = A.Builder("ground-midjfc-block")
cb.prism(r, -0.8, 5.9, LIME)
cb.polygon(r, 5.5, SLAB)
for i in range(len(r)):
    a, c = r[i], r[(i + 1) % len(r)]
    t, n, L = edge_frame(a, c)
    if L < 4.0:
        continue
    if n[1] > 0.5 and n[0] < 0:                       # the street face (north-west)
        on_face(cb, a, c, 0.0, L, -0.8, 0.6, PLINTH)
    if n[0] < -0.5 and n[1] < 0:                      # the south-west face: three broken windows over a plinth
        on_face(cb, a, c, 0.0, L, -0.8, 0.6, PLINTH)
        for s in (3.0, 6.5, 10.0):
            if s < L - 1:
                on_face(cb, a, c, s - 0.7, s + 0.7, 3.0, 4.3, DARK, d=0.04)
# the twin vent: two concrete A-frames side by side, set back on the roof (seen over the gate from High Street)
vx, vy = -23.8, 23.7
ax_, ay_ = 0.69, 0.72                                  # along the street face
for k in (-0.45, 0.45):
    cx_, cy_ = vx + ax_ * k, vy + ay_ * k
    for side in (-1, 1):
        ex, ey = ay_ * 0.6 * side, -ax_ * 0.6 * side
        cb.quad((cx_ + ex, cy_ + ey, 5.5), (cx_ + ex * 0.2, cy_ + ey * 0.2, 7.2), (cx_ + ex * 0.2 + ax_ * 0.12, cy_ + ey * 0.2 + ay_ * 0.12, 7.2),
                (cx_ + ex + ax_ * 0.12, cy_ + ey + ay_ * 0.12, 5.5), VENT)
cb.done()

# the long shed at the south-west end (w777917232): low white walls, a gabled roof of rusty sheets along its length
r = A.ccw(A.outline(S, "w777917232"))
sb = A.Builder("ground-midjfb-shed")
sb.prism(r, -0.8, 2.6, LIME)
if math.dist(r[0], r[1]) < math.dist(r[1], r[2]):
    r = r[1:] + r[:1]
a, c, d_, e_ = r                                       # a-c and d_-e_ the long sides
m1 = ((a[0] + e_[0]) / 2, (a[1] + e_[1]) / 2)
m2 = ((c[0] + d_[0]) / 2, (c[1] + d_[1]) / 2)
ZSR = 2.6 + 1.4
for (p0, p1, mid0, mid1) in ((a, c, m1, m2), (d_, e_, m2, m1)):
    nn = (p0[0] - mid0[0], p0[1] - mid0[1])
    nl = math.hypot(*nn)
    nn = (nn[0] / nl * 0.4, nn[1] / nl * 0.4)
    sb.quad((p0[0] + nn[0], p0[1] + nn[1], 2.45), (p1[0] + nn[0], p1[1] + nn[1], 2.45), (mid1[0], mid1[1], ZSR), (mid0[0], mid0[1], ZSR), CORR)
sb.face([(c[0], c[1], 2.6), (d_[0], d_[1], 2.6), (m2[0], m2[1], ZSR)], LIME)
sb.face([(e_[0], e_[1], 2.6), (a[0], a[1], 2.6), (m1[0], m1[1], ZSR)], LIME)
sb.done()

# ------------------------------------------------------------------------------------------------ planting
# the trees on the mound and the two beyond the yard's north-east wall, from the satellite (the site gets no other)
plants = [("tree", *XY(13.5, -21.5), 0.95), ("tree", *XY(21.0, -16.5), 1.05), ("tree", *XY(23.5, -6.0), 0.85),
          ("small", *XY(23.0, 4.0), 0.7), ("shrub", *XY(9.0, -23.5), 0.6), ("shrub", *XY(17.0, -24.0), 0.6),
          ("shrub", *XY(25.0, -11.0), 0.7),
          ("tree", 5.0, 64.4, 0.7), ("tree", 12.5, 74.0, 0.6)]          # the two outside the yard's north-east wall
A.write_plants("james-fort", S, plants)
A.export("james-fort")
