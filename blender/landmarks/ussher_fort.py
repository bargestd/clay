"""Ussher Fort (Fort Crevecoeur), High Street, Ussher Town: built by the Dutch in 1649, rebuilt by the British in 1839,
a prison through the 20th century, a museum now. The long street front with the 1924 gateway, the cell blocks and
their yards behind it, the north-east wing down the side street and the seaward wing.

References (looked at only; docs/hero/landmarks/ussher-fort.md): Google Street View on High Street (Sept 2024, eight
panoramas from site (-51.8,-11.6) to (-1.1,43.3), and the notes' one at (-30.5,11.3) looking at the gateway);
Wikimedia Commons "Ussher Fort.JPG" (RoySST, 2012, CC BY-SA 3.0), "Ussher Fort 2.jpg" (Owula kpakpo, 2016), "Ussher
Fort, Ghana.jpg" and "Ussher Fort, Ghana 4.jpg" (Fquasie, 2021), "One of the entrances of Ussher Fort at Jamestown,
Ghana.jpg" (Kinvidia, 2020), "Ussher Fort 7.jpg" (Esthee2010, 2023), all CC BY-SA 4.0 unless said; the satellite
(Google 2026 at 0.07 m) and OSM's fragments (ways 776059839, 776059838, 776442380, 776442379, 776442381, 776442382).

Sizes. The plan is read off the satellite turned into the fort's own frame (u along High Street, 47 deg from east, to
the north-east; v to the north-west, the street), where OSM's fragments sit to about a metre: the street front runs 81
m (u -55.2 to 26.2) with its face on v = 26, a range of cells 6 m deep behind it; two cell blocks of 28 x 13 and 30 x
11 m in the yard behind, the west and the east one; a small square block; the seaward wing 44 x 9 m along the back; the
north-east wing 5 m wide down the side street, skewed 10 degrees as OSM has it. Heights: the street wall 7.8 m to its
coping with a 1.2 m black plinth (the coping's and the plinth's rows in the panoramas at their distances; the car in
"Ussher Fort, Ghana.jpg" agrees), the gateway's frame 7.1 m wide to a cornice at 4.35 m with a 2.4 m arch (the panorama
7.4 m in front of it), the inner blocks two storeys of 7.3 m (the pack's 6.8 m, the 2021 and 2023 photographs).

Ground. The game has the whole fort on the plateau, 12.2 to 13.7 m, falling 1.5 m to the north-east; the bluff is 10 m
and more beyond the seaward wing. The street front, the yards' walls and the yards drape over it (drape_), each block
stands on the mean ground under it (ground-mid*).

What the model has:
- the street front: whitewash over a black plinth, a grey coping, the row of small barred windows under the coping,
  louvred shutters and hooded barred windows about the gateway, two grilled windows on the ground floor; the 1924
  gateway: a white frame of four pilasters with black bands, an entablature, the round arch with dark doors, the black
  ogee outline painted over the cornice (its lettering left out); a flat roof behind a parapet;
- the north-east corner and the wing down the side street, whitewashed near the street and bare grey block beyond, two
  rows of small barred windows;
- the two cell blocks: a cream ground storey over a black plinth with vents, barred windows under a cornice on
  brackets, a white upper storey with smaller barred windows, a flat roof with a parapet and a spine;
- the small square block with a pale roof, the seaward wing, the roofless rooms in the east yard;
- the walls between the yards and round the west yard; the yards of packed sand.

Guessed: everything behind the street front that no reference shows from the ground: the yards' walls (from the
satellite), the seaward wing's and the north-east wing's faces, the roofs (flat on every block; the satellite shows dark
roofs with a spine), the doors and windows in the yards. Left out: the lettering on the gateway, the signs, the
"POST NO BILL" stencils, the street's poles.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("ussher-fort")

# ------------------------------------------------------------------------------------------------ frame
ANG = math.radians(47.0)
T = (math.cos(ANG), math.sin(ANG))   # u: along High Street, north-east
N = (-T[1], T[0])                    # v: across, north-west (to the street)


def XY(u, v):
    return (T[0] * u + N[0] * v, T[1] * u + N[1] * v)


def P(u, v, z):
    x, y = XY(u, v)
    return (x, y, z)


ZB = -0.8                            # draped walls start this far under the ground; blocks 2.5 m
VS = 26.0                            # the street face
U0, U1 = -55.2, 26.2                 # the street front's ends
H = 7.8                              # the street wall's top
PL = 1.2                             # the black plinth

# ------------------------------------------------------------------------------------------------ looks
LIME = A.op("render", "#e3dfd9", rough=0.85, wear=0.45)       # whitewash, the street front
CREAM = A.op("render", "#d9cdb0", rough=0.9, wear=0.6)        # the cell blocks' ground storey
PLINTH = A.op("render", "#29282b", rough=0.8, wear=0.35)
COPING = A.op("concrete", "#9aa0a6", rough=0.9, wear=0.6)     # the grey coping
BLOCKW = A.op("brick", "#a5a29a", rough=0.9, wear=0.6)        # bare concrete block, the north-east wing's far end
SLAB = A.op("concrete", "#6a6d6e", rough=0.9, wear=0.6)       # the flat roofs (dark in the satellite)
SLAB_L = A.op("concrete", "#c9c5bb", rough=0.9, wear=0.5)     # the small block's pale roof
SAND = A.op("render", "#c09f7c", rough=0.97, wear=0.4)        # the yards
DARK = A.op("render", "#1c1c20", rough=0.8)                   # openings, the door
BARS = A.op("metal", "#2f2e33", rough=0.6, metal=0.6, wear=0.4)
SHUTTER = A.op("louvre", "#454b51", rough=0.6, wear=0.4)      # dark-grey louvred shutters
HOOD = A.op("wood", "#3a3330", rough=0.8)
ARCH = A.op("render", "#d8b048", rough=0.85, wear=0.5)        # the gateway's arch, ochre inside
DOOR = A.op("wood", "#33393c", rough=0.7)

fb = A.Builder("drape_uf-front")       # the street front, the yards' walls and the yards: on the ground


def q(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def ubox(b, u0, u1, v0, v1, z0, z1, mat, top=True, top_mat=None):
    c = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
    for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        b.face([c[i] for i in f], mat)
    if top:
        b.face([c[i] for i in (4, 5, 6, 7)], top_mat or mat)


def strip_u(b, u0, u1, v, z0, z1, mat, step=4.0, flip=False):
    """a vertical face along u at v, cut every `step` m so a draped one follows the ground"""
    n = max(1, math.ceil((u1 - u0) / step))
    for i in range(n):
        a, c = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
        if flip:
            a, c = c, a
        q(b, (a, v, z0), (c, v, z0), (c, v, z1), (a, v, z1), mat)


def strip_v(b, v0, v1, u, z0, z1, mat, step=4.0):
    n = max(1, math.ceil(abs(v1 - v0) / step))
    for i in range(n):
        a, c = v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n
        q(b, (u, a, z0), (u, c, z0), (u, c, z1), (u, a, z1), mat)


def flat(b, u0, u1, v0, v1, z, mat, step=6.0):
    """a horizontal surface, cut into cells of at most `step` m"""
    nu, nv = max(1, math.ceil((u1 - u0) / step)), max(1, math.ceil((v1 - v0) / step))
    for i in range(nu):
        for j in range(nv):
            a0, a1 = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
            b0, b1 = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
            q(b, (a0, b0, z), (a1, b0, z), (a1, b1, z), (a0, b1, z), mat)


def on_v(b, u0, u1, v, z0, z1, mat, out=1):
    """a flat feature on a face at v, 3 cm proud on the side `out`"""
    d = v + 0.03 * out
    q(b, (u0, d, z0), (u1, d, z0), (u1, d, z1), (u0, d, z1), mat)


def on_u(b, v0, v1, u, z0, z1, mat, out=1):
    d = u + 0.03 * out
    q(b, (d, v0, z0), (d, v1, z0), (d, v1, z1), (d, v0, z1), mat)


def barred(b, uc, v, z0, w, h, out=1, hood=False):
    """a small barred window: a dark opening, three bars, a timber hood over it on the larger ones"""
    on_v(b, uc - w / 2, uc + w / 2, v, z0, z0 + h, DARK, out)
    for k in (1, 2, 3):
        uu = uc - w / 2 + w * k / 4
        on_v(b, uu - 0.025, uu + 0.025, v + 0.02 * out, z0, z0 + h, BARS, out)
    if hood:
        d0, d1 = v + 0.05 * out, v + 0.6 * out
        q(b, (uc - w / 2 - 0.1, d0, z0 + h + 0.35), (uc + w / 2 + 0.1, d0, z0 + h + 0.35), (uc + w / 2 + 0.1, d1, z0 + h + 0.05), (uc - w / 2 - 0.1, d1, z0 + h + 0.05), HOOD)


def shutter(b, uc, v, z0, w=1.05, h=1.7, out=1):
    on_v(b, uc - w / 2, uc + w / 2, v, z0, z0 + h, SHUTTER, out)


# ================================================================================================ the street front
# the street face over its plinth, the coping, the face to the cells' corridor behind, the flat roof
strip_u(fb, U0, U1, VS, ZB, PL, PLINTH, flip=True)
strip_u(fb, U0, U1, VS, PL, H - 0.35, LIME, flip=True)
strip_u(fb, U0, U1, VS + 0.12, H - 0.35, H, COPING, flip=True)
strip_u(fb, U0, U1, 20.0, ZB, H - 0.35, LIME)
flat(fb, U0, U1, 20.0, VS + 0.12, H, COPING, step=5.0)                   # the parapet walk / roof, grey
for uu in (U0,):
    strip_v(fb, 20.0, VS + 0.12, uu, ZB, H, LIME)
# the row of small barred windows under the coping, every 2.9 m the length of the front (not over the gateway); about
# the gateway (from the panorama square on to it, 7.4 m off): louvred shutters and hooded barred windows upstairs,
# grilled windows downstairs on its south-west side
GU = -12.0                                    # the gateway's centre
for k in range(28):
    uc = U0 + 1.6 + k * 2.9
    if abs(uc - GU) < 7.6 or uc > U1 - 1.0:
        continue
    barred(fb, uc, VS, H - 1.3, 1.05, 0.6)
for du in (6.8, 4.2, -4.1, -6.6):
    shutter(fb, GU + du, VS, 4.9)
for du, hood in ((1.6, True), (-1.5, False), (-9.4, True), (-12.1, False)):
    barred(fb, GU + du, VS, 6.0, 0.85, 0.7, hood=hood)
for du, w in ((-4.7, 2.1), (-8.5, 2.4)):
    on_v(fb, GU + du - w / 2, GU + du + w / 2, VS, 0.6, 2.4, DARK)
    nb_ = int(w / 0.25)
    for k in range(nb_ + 1):
        uu = GU + du - w / 2 + k * w / nb_
        on_v(fb, uu - 0.02, uu + 0.02, VS + 0.02, 0.6, 2.4, BARS)
    for zz in (1.2, 1.8):
        on_v(fb, GU + du - w / 2, GU + du + w / 2, VS + 0.02, zz - 0.02, zz + 0.02, BARS)
# small square windows at mid-height further south-west
for uu in (-22.2, -25.3, -27.9):
    barred(fb, uu, VS, 2.6, 0.6, 0.55)

# ------------------------------------------------------------------------------------------------ the 1924 gateway
GW = 3.55                                     # half its width
D0 = VS + 0.3                                 # its face, standing out from the wall
ZE0, ZE1 = 3.85, 4.35                         # the entablature
AR, ZSP = 1.2, 2.0                            # the arch's radius and springing
# the frame's face: the piers either side of the arch, the band over it, the entablature, the ends
for (a, c) in ((GU - GW, GU - AR), (GU + AR, GU + GW)):
    q(fb, (a, D0, ZB), (c, D0, ZB), (c, D0, 0.35), (a, D0, 0.35), PLINTH)
    q(fb, (a, D0, 0.35), (c, D0, 0.35), (c, D0, ZE0), (a, D0, ZE0), LIME)
arc = [(GU - AR * math.cos(math.pi * k / 10), ZSP + AR * math.sin(math.pi * k / 10)) for k in range(11)]
for (ua, za), (ub, zb) in zip(arc, arc[1:]):
    q(fb, (ua, D0, za), (ub, D0, zb), (ub, D0, ZE0), (ua, D0, ZE0), LIME)
    q(fb, (ua, D0, za), (ub, D0, zb), (ub, VS - 0.5, zb), (ua, VS - 0.5, za), ARCH)           # the soffit
for uu in (GU - AR, GU + AR):
    q(fb, (uu, D0, ZB), (uu, VS - 0.5, ZB), (uu, VS - 0.5, ZSP), (uu, D0, ZSP), ARCH)        # the jambs
# the doors, set back: one leaf shut, one open on the dark passage
q(fb, (GU - AR, VS - 0.5, 0.0), (GU, VS - 0.5, 0.0), (GU, VS - 0.5, ZSP), (GU - AR, VS - 0.5, ZSP), DOOR)
q(fb, (GU, VS - 0.5, 0.0), (GU + AR, VS - 0.5, 0.0), (GU + AR, VS - 0.5, ZSP), (GU, VS - 0.5, ZSP), DARK)
for (ua, za), (ub, zb) in zip(arc, arc[1:]):
    fb.face([P(ua, VS - 0.5, ZSP), P(ub, VS - 0.5, ZSP), P(ub, VS - 0.5, zb), P(ua, VS - 0.5, za)], ARCH)
for uu in (GU - GW, GU + GW):
    q(fb, (uu, VS, ZB), (uu, D0, ZB), (uu, D0, ZE0), (uu, VS, ZE0), LIME)
# the four pilasters, standing out again, with black bands near the foot and at the capitals
for pc in (-2.95, -1.8, 1.8, 2.95):
    p0, p1 = GU + pc - 0.27, GU + pc + 0.27
    ubox(fb, p0, p1, D0, D0 + 0.14, 0.35, ZE0, LIME, top=False)
    for zz in (0.5, 2.85):
        ubox(fb, p0 - 0.03, p1 + 0.03, D0, D0 + 0.17, zz, zz + 0.12, PLINTH, top=False)
    ubox(fb, p0 - 0.06, p1 + 0.06, D0, D0 + 0.2, ZE0 - 0.3, ZE0, LIME)                        # the capital
    ubox(fb, p0, p1, D0, D0 + 0.14, ZB, 0.35, PLINTH, top=False)
# the entablature and its cornice, projecting over the frame
ubox(fb, GU - GW - 0.15, GU + GW + 0.15, VS, D0 + 0.25, ZE0, ZE1 - 0.15, LIME)
ubox(fb, GU - GW - 0.3, GU + GW + 0.3, VS, D0 + 0.42, ZE1 - 0.15, ZE1, LIME)
# the black ogee painted over it: from either end of the cornice, up and in to a point over the middle
og = []
for k in range(13):
    t = k / 12
    uu = GW * 0.95 * (1 - t)
    zz = ZE1 + 0.05 + 1.45 * (0.5 - 0.5 * math.cos(math.pi * t)) ** 1.3
    og.append((uu, zz))
for sgn in (-1, 1):
    pts = [(GU + sgn * uu, zz) for uu, zz in og]
    for (ua, za), (ub, zb) in zip(pts, pts[1:]):
        q(fb, (ua, VS + 0.03, za), (ub, VS + 0.03, zb), (ub, VS + 0.03, zb + 0.13), (ua, VS + 0.03, za + 0.13), PLINTH)
    # the ends turn up into small points
    e = GU + sgn * GW * 0.95
    q(fb, (e, VS + 0.03, ZE1 + 0.05), (e + sgn * 0.13, VS + 0.03, ZE1 + 0.05), (e + sgn * 0.13, VS + 0.03, ZE1 + 0.75), (e, VS + 0.03, ZE1 + 0.75), PLINTH)

# the corner at the north-east end: a pier standing a little out, full height
ubox(fb, U1 - 1.9, U1 + 0.12, VS, VS + 0.22, ZB, H + 0.05, LIME, top=False)
q(fb, (U1 - 1.9, VS + 0.25, ZB), (U1 + 0.12, VS + 0.25, ZB), (U1 + 0.12, VS + 0.25, PL), (U1 - 1.9, VS + 0.25, PL), PLINTH)

# ================================================================================================ the yards' walls and ground


def yard_wall(b, a, c, h=4.6, th=0.4, plinth=0.8):
    """a whitewashed wall between two points (u, v), a black plinth on both faces"""
    du, dv = c[0] - a[0], c[1] - a[1]
    L = math.hypot(du, dv)
    nu, nv = -dv / L * th / 2, du / L * th / 2
    n = max(1, math.ceil(L / 3.5))
    for i in range(n):
        f0, f1 = i / n, (i + 1) / n
        p0 = (a[0] + du * f0, a[1] + dv * f0)
        p1 = (a[0] + du * f1, a[1] + dv * f1)
        for s in (1, -1):
            o0 = (p0[0] + s * nu, p0[1] + s * nv)
            o1 = (p1[0] + s * nu, p1[1] + s * nv)
            if s < 0:
                o0, o1 = o1, o0
            q(b, (*o0, ZB), (*o1, ZB), (*o1, plinth), (*o0, plinth), PLINTH)
            q(b, (*o0, plinth), (*o1, plinth), (*o1, h), (*o0, h), LIME)
        q(b, (p0[0] + nu, p0[1] + nv, h), (p1[0] + nu, p1[1] + nv, h), (p1[0] - nu, p1[1] - nv, h), (p0[0] - nu, p0[1] - nv, h), COPING)


UW = -51.6                                                  # the west yard's end wall (OSM's neighbours beyond it)
yard_wall(fb, (UW, 20.0), (UW, -10.0))                      # round the west yard
yard_wall(fb, (UW, -10.0), (-13.0, -10.0))
yard_wall(fb, (-13.0, 20.0), (-13.0, -9.5))                 # between the west and the east yards
# the roofless rooms in the east yard
for (a, c) in (((-6.0, -3.5), (4.5, -3.5)), ((-6.0, -13.5), (4.5, -13.5)), ((-6.0, -3.5), (-6.0, -13.5)), ((4.5, -3.5), (4.5, -13.5)),
               ((-0.8, -3.5), (-0.8, -13.5)), ((-6.0, -8.5), (4.5, -8.5))):
    yard_wall(fb, a, c, h=2.6, th=0.35, plinth=0.5)
# the yards: packed sand
flat(fb, UW + 0.2, -13.2, -9.8, 19.9, 0.05, SAND)
flat(fb, -12.8, 24.0, -14.9, 19.9, 0.05, SAND)
fb.done()

# ================================================================================================ the blocks
# each on the mean ground under it (ground-mid*): walls run 2.5 m below


def cell_block(name, u0, u1, v0, v1):
    """a two-storey cell block: a cream ground storey on a black plinth with vents, barred windows under a cornice on
    brackets, a white upper storey with smaller barred windows, a cornice, a flat roof behind a parapet with a spine"""
    b = A.Builder(f"ground-mid{name}-block")
    Z1, Z2 = 4.0, 7.3
    ubox(b, u0, u1, v0, v1, -2.5, Z1, CREAM, top=False)
    ubox(b, u0 + 0.15, u1 - 0.15, v0 + 0.15, v1 - 0.15, Z1, Z2, LIME, top=False)
    # the black plinth with its vents, the cornice slab on the first floor's line, the top cornice and parapet
    for (a, c, vv, o) in ((u0, u1, v0, -1), (u0, u1, v1, 1)):
        on_v(b, a, c, vv, -0.5, 1.2, PLINTH, o)
        n = int((c - a) / 1.6)
        for k in range(n):
            uc = a + (c - a) * (k + 0.5) / n
            on_v(b, uc - 0.2, uc + 0.2, vv + 0.01 * o, 0.45, 0.62, DARK, o)
            barred(b, uc, vv, 2.65, 1.3, 1.0, out=o)
            barred(b, uc, vv + 0.15 * (-o), 5.4, 0.7, 0.75, out=o)
    for (a, c, uu, o) in ((v0, v1, u0, -1), (v0, v1, u1, 1)):
        on_u(b, a, c, uu, -0.5, 1.2, PLINTH, o)
        n = int((c - a) / 2.2)
        for k in range(n):
            vc = a + (c - a) * (k + 0.5) / n
            on_u(b, vc - 0.45, vc + 0.45, uu, 2.4, 3.3, DARK, o)
            on_u(b, vc - 0.35, vc + 0.35, uu + 0.15 * (-o), 5.4, 6.1, DARK, o)
    ubox(b, u0 - 0.55, u1 + 0.55, v0 - 0.55, v1 + 0.55, Z1, Z1 + 0.22, CREAM)                  # the cornice slab
    ubox(b, u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, Z2, Z2 + 0.2, LIME, top=False)             # the top cornice
    ubox(b, u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, Z2 + 0.2, Z2 + 0.6, COPING, top=False)     # the parapet
    b.polygon([XY(u0 + 0.2, v0 + 0.2), XY(u1 - 0.2, v0 + 0.2), XY(u1 - 0.2, v1 - 0.2), XY(u0 + 0.2, v1 - 0.2)], Z2 + 0.1, SLAB)
    vm = (v0 + v1) / 2
    ubox(b, u0 + 0.2, u1 - 0.2, vm - 0.2, vm + 0.2, Z2 + 0.1, Z2 + 0.55, COPING)                # the spine
    for k in range(1, int((u1 - u0) / 5.5)):
        uu = u0 + (u1 - u0) * k / int((u1 - u0) / 5.5)
        ubox(b, uu - 0.15, uu + 0.15, v0 + 0.2, v1 - 0.2, Z2 + 0.1, Z2 + 0.35, COPING)          # cross walls
    b.done()


cell_block("ufw", -44.3, -16.6, 2.3, 15.5)
cell_block("ufe", -8.6, 20.9, 3.8, 15.1)

# the small square block (w776442381): two storeys, white, a pale roof
sb = A.Builder("ground-midufs-block")
ubox(sb, 11.2, 19.0, -9.2, -1.4, -2.5, 6.4, LIME, top=False)
ubox(sb, 11.1, 19.1, -9.3, -1.3, 6.4, 6.9, COPING, top=False)
sb.polygon([XY(11.2, -9.2), XY(19.0, -9.2), XY(19.0, -1.4), XY(11.2, -1.4)], 6.6, SLAB_L)
for vv, o in ((-9.2, -1), (-1.4, 1)):
    for uc in (13.0, 15.1, 17.2):
        on_v(sb, uc - 0.45, uc + 0.45, vv, 1.0, 2.6, DARK, o)
        barred(sb, uc, vv, 4.3, 0.8, 0.9, out=o)
on_u(sb, -6.5, -4.1, 11.2, 0.0, 2.3, DARK, -1)
sb.done()

# the seaward wing (w776442382's long part): two storeys, flat roof, windows to the yard and to the sea
ww = A.Builder("ground-midufsw-wing")
ubox(ww, -12.2, 31.6, -24.3, -15.0, -2.5, 7.2, LIME, top=False)
ubox(ww, -12.3, 31.7, -24.4, -14.9, 7.2, 7.6, COPING, top=False)
ww.polygon([XY(-12.2, -24.3), XY(31.6, -24.3), XY(31.6, -15.0), XY(-12.2, -15.0)], 7.4, SLAB)
for vv, o in ((-24.3, -1), (-15.0, 1)):
    on_v(ww, -12.2, 31.6, vv, -0.5, 1.0, PLINTH, o)
    for k in range(14):
        uc = -10.6 + k * 3.1
        on_v(ww, uc - 0.5, uc + 0.5, vv, 1.4, 2.9, DARK, o)
        barred(ww, uc, vv, 4.6, 0.9, 1.0, out=o)
ww.done()

# the north-east wing down the side street: two storeys, skewed as OSM has it; whitewashed for 14 m from the street,
# bare grey block beyond; two rows of small barred windows
nb = A.Builder("ground-midufn-wing")
IN0, IN1 = (21.2, 20.0), (27.2, -15.0)         # its yard side
OUT0, OUT1 = (U1, VS), (31.6, -15.0)           # its side-street face
ZN = 7.6
ring = A.ccw([XY(*IN0), XY(*IN1), XY(*OUT1), XY(*OUT0)])
nb.prism(ring, -2.5, ZN, LIME)
nb.prism(A.offset_ring(ring, 0.1), ZN, ZN + 0.4, COPING)
nb.polygon(ring, ZN + 0.2, SLAB)
L = math.dist(OUT0, OUT1)
t = ((OUT1[0] - OUT0[0]) / L, (OUT1[1] - OUT0[1]) / L)
n = (t[1], -t[0])                              # out to the side street (north-east)
pf = lambda s, d, z: P(OUT0[0] + t[0] * s + n[0] * d, OUT0[1] + t[1] * s + n[1] * d, z)
nb.quad(pf(14.0, 0.02, -0.5), pf(L, 0.02, -0.5), pf(L, 0.02, ZN), pf(14.0, 0.02, ZN), BLOCKW)
nb.quad(pf(0.0, 0.02, -0.5), pf(14.0, 0.02, -0.5), pf(14.0, 0.02, PL), pf(0.0, 0.02, PL), PLINTH)
for k in range(int(L / 3.2)):
    s = 1.8 + k * 3.2
    for z0 in (2.3, 5.1):
        nb.quad(pf(s - 0.4, 0.04, z0), pf(s + 0.4, 0.04, z0), pf(s + 0.4, 0.04, z0 + 0.55), pf(s - 0.4, 0.04, z0 + 0.55), DARK)
nb.done()

# the trees on the seaward side and at the west yard's corner, from the satellite (two are OSM's mapped trees); the
# site gets no other
plants = [("tree", *XY(-5.0, -29.0), 0.9), ("tree", *XY(2.0, -31.0), 0.8), ("tree", *XY(19.7, -26.2), 0.85),
          ("small", *XY(-46.0, -9.0), 0.6)]
A.write_plants("ussher-fort", S, plants)
A.export("ussher-fort")
