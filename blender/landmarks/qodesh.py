"""The Qodesh, Lighthouse Chapel International's headquarters, Kotei Robertson Street, North Kaneshie (site `qodesh`):
the hall (OSM way 514527353), the four steep-roofed chapels round it (ways 615188108 "Qodesh Adelaide Chapel",
615188107, 615188109 and 514527352), the range of gatehouses and low wings along Kotei Robertson Street with the
lattice spire at its south corner, and the paved compound between them.

References (looked at only, never traced or shipped; docs/hero/landmarks/qodesh.md): Google Street View along Kotei
Robertson Street, Aug 2024 (eighteen panoramas from (19, 135) to (113, -164) in site metres, looking west, south and
north: the hall's north-east end over the range, every gatehouse and wing, the spire); visitors' photos on Google Maps
under "Qodesh Adelaide Chapel" (Sept 2019 at night: Adelaide Chapel's gable with the stone tower and the porthole range,
the courtyard north of the hall; Nov 2017: the hall's south-east side from the car park; Apr and Aug 2025: the hall's
east corner); the satellite (Google and Esri, 2026) with OSM's outlines and the Open Buildings footprints.

Sizes. Plans are OSM's outlines (the hall 87 x 41 m, its long axis at 68 deg; the chapels), which the satellite agrees
with to a metre (scratch overlay of the plan render on Google's 0.15 m imagery). The range follows the Open Buildings
footprints' street faces; where each gatehouse and wing begins and ends, and where each gate passage and door is, were
read from the panoramas: a pixel column's bearing (the URL's fov is vertical, checked on the hall's gable) cast onto
the footprints' street line. Heights are Street View angles: the pixel row's elevation at the distance that bearing
gives, over the camera (2.5 m up), so good to about half a metre near the street and a metre or two at the hall: the
hall's north-east gable apex 31 m over the paving at its foot (the dark verge's top found in the image, 39 m away),
the nave's eaves 24, the towers' tops sloping 27 to 24, the string course 19; the long sides' eaves 22, from the bays
(9 m) in the corner photo. Gatehouses 6.5 m to the eaves and 14 m to the ridge, the low wings 2.8 m to the eaves and 7
m to the ridge, the spire 32 m and 11 m square at its foot (two panoramas' bearings put it on the range's line, 138 m
south of the hall). The chapels' heights are from their gables in the panoramas and photos (Adelaide Chapel 22 m to
the ridge; the south chapel's three storeys). Colours are medians of pixels in the panoramas (overcast, so the paint
is lifted a little).

The game stands each ground group on the mean terrain under it. The hall's group is set 1 m under its mean ground,
because the 31 m terrain rises 4 m from the street to the hall's far end and the hall must stand over the range as in
the panoramas; each block of the range is its own group, so the range steps down the street with the road.

- The hall: a gabled nave over aisles on its long sides (the roof's pitch breaks over the nave's edges, where the
  gable between the towers has its own eaves in the panoramas), terracotta sheeting, a deep dark fascia, white
  soffits. Its north-east end over Kotei Robertson Street: the nave's gable between two towers whose tops slope down
  outwards, pilasters, a string course and the cross in relief on the gable, grilled slots up the towers' fronts and
  portholes up their sides. The long sides in eight bays between pilasters: six small windows under the eaves, two
  great round windows one over the other, a door and two portholes at the foot, three string courses. The south-west
  end: a gable with a round window over a two-storey lean-to wing (OSM's 9.4 m strip).
- The range along the street, south to north: the white block at the south corner with the gold lattice spire on it
  and the cross; five gatehouses, each a two-storey white block under a steep tiled roof with white gables and dark
  verge boards, its passage through between white piers with black iron gates (seen-through), a band of grilles and an
  octagonal window over it; between them low wings under hipped clay-tile roofs, tall grilled windows and octagonal ones
  on a stone plinth, two with a door and steps. The street front: crazy paving through the gates, beds and paving
  before the wings.
- The chapels: tall white halls under steep tiled roofs with dark verge boards, rows of grilled windows down the sides
  and across the gables, doors in the gable towards the hall. Adelaide Chapel (north) has a porch at that gable, a plain
  north gable over a low annex, and the grey rubble-stone tower at its north-west corner; the long chapel west of it
  has a low wall of doors and portholes under a steep roof; the south chapel a lower gabled wing beyond its south gable.
- Grounds (draped on the terrain): the car park south-east of the hall in pavers, the paving along the hall's
  north-west side, the courtyard north of it in crazy paving with squares of grass, the street front. Trees and the
  palms and agaves along the street go to the game's vegetation.

Guessed: the hall's south-west end and its north-west side (seen only from the satellite and a night photo; drawn as
the south-east side); the chapels' window rhythm and the sides not seen; where the stone tower stands (from the night
photo's layout, behind Adelaide Chapel's north gable); the inside faces of the range (from the compound). Left out:
the "The Qodesh" sign boards, the yellow meter house by the north gate (the game's footprint draws it), lettering.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402

A.reset()
S = A.site("qodesh")
ZB = -3.0                             # walls run this far below their ground

# ------------------------------------------------------------------------------------------------ looks
WHITE = A.op("render", "#ebe9e3", rough=0.8, wear=0.3)            # the white walls
TRIM = A.op("render", "#f3f2ee", rough=0.75, wear=0.2)            # pilasters, bands, the cross in relief
HROOF = A.op("ribbed", "#c27f6a", rough=0.5, metal=0.35, wear=0.35)   # the hall's terracotta sheeting
WROOF = A.op("ribbed", "#ab5c45", rough=0.55, metal=0.3, wear=0.35)   # the south-west wing's
DARK = A.op("render", "#221f1b", rough=0.6, wear=0.1)             # fascias, verge boards
WIN = A.gl("#1c1d1f", 0.25)                                        # black grilles over dark glass
DOOR = A.op("wood", "#2a201a", rough=0.7)
STONE = A.op("stone", "#6e5640", rough=0.9, wear=0.3)             # the rubble-stone plinths
GROOF = A.op("tile", "#b9796a", rough=0.75, wear=0.3)             # the gatehouses' steep tiled roofs
LROOF = A.op("tile", "#a5583a", rough=0.8, wear=0.35)             # the low wings' clay tiles
CROOF = A.op("tile", "#b67d70", rough=0.75, wear=0.3)             # the chapels'
GATE = A.clear("#141414", 0.6)                                     # the black iron gates, seen through
TOWER = A.op("stone", "#5f615c", rough=0.9, wear=0.3)             # Adelaide Chapel's grey stone tower
STEP = A.op("concrete", "#9c8c78", rough=0.85, wear=0.35)
PAVE = A.op("stone", "#ad9c86", rough=0.9, wear=0.4)              # interlocking pavers
DRIVE = A.op("stone", "#9a8a77", rough=0.9, wear=0.4)             # the crazy paving through the gates
LAWN = A.op("lawn", "#6a7a40")


# ------------------------------------------------------------------------------------------------ helpers
class Frame:
    """u along t, v to the left of t (so (u, v) turns as (x, y) does), z up; c the origin in site metres."""

    def __init__(self, c, t):
        l = math.hypot(*t)
        self.c, self.t = c, (t[0] / l, t[1] / l)
        self.n = (-self.t[1], self.t[0])

    def p(self, u, v, z):
        return (self.c[0] + self.t[0] * u + self.n[0] * v, self.c[1] + self.t[1] * u + self.n[1] * v, z)

    def xy(self, u, v):
        return self.p(u, v, 0.0)[:2]


def wpt(F, axis, at, out, s, d, z):
    """a point on a wall of frame F: the wall at v = at (axis 'v', s along u) or u = at (axis 'u', s along v), d metres
    out from it on the side `out` (+1 or -1)"""
    return F.p(s, at + out * d, z) if axis == "v" else F.p(at + out * d, s, z)


def wface(b, F, axis, at, out, pts, d, mat, concave=False):
    """a flat polygon on a wall from (s, z) points"""
    P = [wpt(F, axis, at, out, s, d, z) for s, z in pts]
    if not concave:
        b.face(P, mat)
        return
    for i, j, k in tessellate_polygon([[Vector((s, z, 0.0)) for s, z in pts]]):
        b.face([P[i], P[j], P[k]], mat)


def wrect(b, F, axis, at, out, s0, s1, z0, z1, d, mat):
    wface(b, F, axis, at, out, [(s0, z0), (s1, z0), (s1, z1), (s0, z1)], d, mat)


def wcirc(b, F, axis, at, out, sc, zc, r, d, mat, n=16, rot=0.0):
    wface(b, F, axis, at, out, [(sc + r * math.cos(rot + 2 * math.pi * k / n), zc + r * math.sin(rot + 2 * math.pi * k / n)) for k in range(n)], d, mat)


def woct(b, F, axis, at, out, sc, zc, r, d, mat):
    wcirc(b, F, axis, at, out, sc, zc, r, d, mat, n=8, rot=math.pi / 8)


def fbox(b, F, u0, u1, v0, v1, z0, z1, mat, top=True, sides=(True, True, True, True)):
    """a box in frame F; sides: the faces at v0, u1, v1, u0"""
    c = [F.p(u0, v0, z0), F.p(u1, v0, z0), F.p(u1, v1, z0), F.p(u0, v1, z0), F.p(u0, v0, z1), F.p(u1, v0, z1), F.p(u1, v1, z1), F.p(u0, v1, z1)]
    for k, f in enumerate([(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]):
        if sides[k]:
            b.face([c[i] for i in f], mat)
    if top:
        b.face([c[4], c[5], c[6], c[7]], mat)


def wbox(b, F, axis, at, out, s0, s1, d0, d1, z0, z1, mat, top=True):
    """a box standing proud of a wall (pilasters, bands, sills): s along it, d out from it"""
    a0, a1 = sorted((at + out * d0, at + out * d1))
    if axis == "v":
        fbox(b, F, s0, s1, a0, a1, z0, z1, mat, top)
    else:
        fbox(b, F, a0, a1, s0, s1, z0, z1, mat, top)


def gable_roof(b, F, u0, u1, D, ze, zr, ov_e, ov_v, roof, soffit=WHITE, verge=(True, True)):
    """A gable roof along u over walls v = +-D/2 whose tops are at ze, ridge zr over v = 0: the two planes out to the
    eaves (ov_e beyond the walls) and the verges (ov_v beyond u0 and u1), dark fascias and verge boards, white soffits
    under the eaves. Returns the eave edge's height."""
    h = D / 2
    k = (zr - ze) / h
    ve, z_e = h + ov_e, ze - k * ov_e
    ua, ub = u0 - ov_v, u1 + ov_v
    for o in (-1, 1):
        b.quad(F.p(ua, o * ve, z_e), F.p(ub, o * ve, z_e), F.p(ub, 0, zr), F.p(ua, 0, zr), roof)
        # the fascia, and the soffit from it back to the wall
        b.quad(F.p(ua, o * ve, z_e - 0.32), F.p(ub, o * ve, z_e - 0.32), F.p(ub, o * ve, z_e + 0.04), F.p(ua, o * ve, z_e + 0.04), DARK)
        b.quad(F.p(u0, o * h, z_e - 0.32), F.p(u1, o * h, z_e - 0.32), F.p(u1, o * ve, z_e - 0.32), F.p(u0, o * ve, z_e - 0.32), soffit)
        # the verge boards along the gables
        for uu, on in ((ua, verge[0]), (ub, verge[1])):
            if on:
                b.quad(F.p(uu, o * ve, z_e - 0.3), F.p(uu, 0, zr - 0.3), F.p(uu, 0, zr + 0.06), F.p(uu, o * ve, z_e + 0.06), DARK)
    return z_e


def gable_wall(b, F, u, D, z0, ze, zr, mat):
    """the end wall at u up into its gable"""
    h = D / 2
    b.face([F.p(u, -h, z0), F.p(u, h, z0), F.p(u, h, ze), F.p(u, 0, zr), F.p(u, -h, ze)], mat)


def subdivide(tri, step):
    a, b_, c = tri
    if max(math.dist(a, b_), math.dist(b_, c), math.dist(c, a)) <= step:
        return [tri]
    ab = ((a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2)
    bc = ((b_[0] + c[0]) / 2, (b_[1] + c[1]) / 2)
    ca = ((c[0] + a[0]) / 2, (c[1] + a[1]) / 2)
    return subdivide((a, ab, ca), step) + subdivide((ab, b_, bc), step) + subdivide((ca, bc, c), step) + subdivide((ab, bc, ca), step)


def ground(b, ring, mat, z=0.06, step=8.0):
    """a polygon of paving or lawn on the terrain (site metres, any shape), cut into triangles of `step` metres at
    most so a drape_ object follows the ground"""
    ring = A.ccw(ring)
    for i, j, k in tessellate_polygon([[Vector((x, y, 0.0)) for x, y in ring]]):
        t = (ring[i], ring[j], ring[k])
        if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0:
            t = (t[0], t[2], t[1])
        for a, b_, c in subdivide(t, step):
            b.face([(a[0], a[1], z), (b_[0], b_[1], z), (c[0], c[1], z)], mat)


plants = []

# ================================================================================================ the hall
# Frame: u along the hall to the north-east (68 deg), v across it to the north-west, from the main block's centre.
H = Frame((4.0, 1.6), (0.9276, 0.3747))
US, UE, UT = -38.7, 38.4, 38.7         # the south-west end wall, the north-east gable wall, the towers' fronts
UTW = 33.7                             # the towers' back faces
VW, VT = 20.35, 20.65                  # the long walls, the towers' sides
VN = 12.4                              # the nave: the north-east gable between the towers
ZE, ZG, ZA = 22.2, 24.1, 30.7          # eaves, the nave's eaves (at v = +-VN), the apex
ZTI, ZTO = 27.15, 24.0                 # the towers' tops: inside, outside
OV, VG = 1.0, 0.6                      # eaves and verge overhangs
HDROP = -1.0                           # the hall's floor under the mean ground the game stands it on (see below)
KA, KN = (ZG - ZE) / (VW - VN), (ZA - ZG) / VN


def zr_h(v):
    a = abs(v)
    return ZA - KN * a if a <= VN else ZG - KA * (a - VN)


hb = A.Builder("ground-midqh-walls")
hg = A.Builder("ground-midqh-glass")
ZB = -4.0                              # (the hall's walls run deeper: see HDROP)

# --- the roof: the nave's two planes from end to end, the aisles' up to the towers; fascias, soffits, verges
z_e = ZE - KA * OV
for o in (-1, 1):
    hb.quad(H.p(US - VG, o * VN, ZG), H.p(UE + VG, o * VN, ZG), H.p(UE + VG, 0, ZA), H.p(US - VG, 0, ZA), HROOF)
    hb.quad(H.p(US - VG, o * (VW + OV), z_e), H.p(UTW, o * (VW + OV), z_e), H.p(UTW, o * VN, ZG), H.p(US - VG, o * VN, ZG), HROOF)
    hb.quad(H.p(US - VG, o * (VW + OV), z_e - 1.0), H.p(UTW, o * (VW + OV), z_e - 1.0), H.p(UTW, o * (VW + OV), z_e + 0.05), H.p(US - VG, o * (VW + OV), z_e + 0.05), DARK)
    hb.quad(H.p(US, o * VW, z_e - 1.0), H.p(UTW, o * VW, z_e - 1.0), H.p(UTW, o * (VW + OV), z_e - 1.0), H.p(US, o * (VW + OV), z_e - 1.0), WHITE)
# verge boards: the north-east nave gable and the south-west gable
for uu, vmax in ((UE + VG, VN), (US - VG, VW + OV)):
    prof = [(-vmax, zr_h(vmax) if vmax <= VW else z_e)] + ([(-VN, ZG)] if vmax > VN else []) + [(0.0, ZA)] + ([(VN, ZG)] if vmax > VN else []) + [(vmax, zr_h(vmax) if vmax <= VW else z_e)]
    for (va, za), (vb, zb) in zip(prof, prof[1:]):
        hb.quad(H.p(uu, va, za - 0.45), H.p(uu, vb, zb - 0.45), H.p(uu, vb, zb + 0.06), H.p(uu, va, za + 0.06), DARK)
        u_in = UE if uu > 0 else US
        hb.quad(H.p(u_in, va, za - 0.45), H.p(uu, va, za - 0.45), H.p(uu, vb, zb - 0.45), H.p(u_in, vb, zb - 0.45), WHITE)

# --- the long walls (south-east, north-west): eight bays between pilasters, three string courses; in each bay six
# small windows under the eaves, two great round windows one over the other, a door and two portholes at the foot
BAY = (UTW - US) / 8
for o in (-1, 1):
    hb.quad(H.p(US, o * VW, ZB), H.p(UTW, o * VW, ZB), H.p(UTW, o * VW, ZE), H.p(US, o * VW, ZE), WHITE)
    for k in range(8):
        s0 = US + BAY * k
        wbox(hb, H, "v", o * VW, o, s0 if k == 0 else s0 - 0.35, s0 + 0.7 if k == 0 else s0 + 0.35, 0.0, 0.18, 0.0, z_e - 1.0, TRIM)
    for zb in (5.0, 12.0, 18.6):
        wbox(hb, H, "v", o * VW, o, US, UTW, 0.0, 0.1, zb, zb + 0.35, TRIM)
    for k in range(8):
        uc = US + BAY * (k + 0.5)
        for j in range(6):
            sc = uc + (j - 2.5) * 1.3
            wrect(hg, H, "v", o * VW, o, sc - 0.36, sc + 0.36, 19.5, 20.65, 0.04, WIN)
        wcirc(hg, H, "v", o * VW, o, uc, 15.3, 1.95, 0.04, WIN)
        wcirc(hg, H, "v", o * VW, o, uc, 8.7, 1.95, 0.04, WIN)
        wrect(hb, H, "v", o * VW, o, uc - 0.9, uc + 0.9, 0.0, 3.0, 0.04, DOOR)
        for ds in (-2.7, 2.7):
            wcirc(hg, H, "v", o * VW, o, uc + ds, 2.4, 0.55, 0.04, WIN, n=12)

# --- the towers at the north-east corners: their tops slope down outwards, portholes up their sides, grilles in front
for o in (-1, 1):
    vi, vo = o * VN, o * VT
    hb.face([H.p(UTW, vi, ZTI), H.p(UT, vi, ZTI), H.p(UT, vo, ZTO), H.p(UTW, vo, ZTO)], TRIM)    # the sloping top
    hb.face([H.p(UT, vi, ZB), H.p(UT, vo, ZB), H.p(UT, vo, ZTO), H.p(UT, vi, ZTI)], WHITE)       # front
    hb.face([H.p(UTW, vi, ZB), H.p(UTW, vo, ZB), H.p(UTW, vo, ZTO), H.p(UTW, vi, ZTI)], WHITE)   # back
    hb.quad(H.p(UTW, vo, ZB), H.p(UT, vo, ZB), H.p(UT, vo, ZTO), H.p(UTW, vo, ZTO), WHITE)       # side
    hb.quad(H.p(UTW, vi, ZB), H.p(UT, vi, ZB), H.p(UT, vi, ZTI), H.p(UTW, vi, ZTI), WHITE)       # inner side
    for z in (4.2, 7.7, 11.2, 14.7, 18.2):
        wcirc(hg, H, "v", vo, o, (UTW + UT) / 2, z, 0.55, 0.04, WIN, n=12)
    for z0, z1 in ((18.0, 20.6), (14.2, 15.7), (10.4, 11.9), (6.6, 8.1)):
        wrect(hg, H, "u", UT, 1, o * 17.3 - 0.5, o * 17.3 + 0.5, z0, z1, 0.04, WIN)

# --- the north-east gable between the towers: pilasters, a string course, the cross in relief, the doors
hb.face([H.p(UE, -VN, ZB), H.p(UE, VN, ZB), H.p(UE, VN, ZG), H.p(UE, 0, ZA), H.p(UE, -VN, ZG)], WHITE)
for vc, w, ztop in ((0.0, 0.9, 29.5), (6.2, 0.5, zr_h(6.2) - 0.5), (-6.2, 0.5, zr_h(6.2) - 0.5)):
    wbox(hb, H, "u", UE, 1, vc - w / 2, vc + w / 2, 0.0, 0.15, 0.0, ztop, TRIM)
wbox(hb, H, "u", UE, 1, -VN, VN, 0.0, 0.1, 19.0, 19.35, TRIM)
wbox(hb, H, "u", UE, 1, -1.9, 1.9, 0.0, 0.15, 26.9, 27.3, TRIM)
for vc in (-3.1, 3.1):
    wrect(hb, H, "u", UE, 1, vc - 1.2, vc + 1.2, 0.0, 3.4, 0.17, DOOR)

# --- the south-west gable over the lean-to wing: a string course and a round window under the apex
wface(hb, H, "u", US, -1, [(-VW, ZB), (VW, ZB), (VW, ZE), (VN, ZG), (0.0, ZA), (-VN, ZG), (-VW, ZE)], 0.0, WHITE, concave=True)
wbox(hb, H, "u", US, -1, -VW, VW, 0.0, 0.1, 19.0, 19.35, TRIM)
wcirc(hg, H, "u", US, -1, 0.0, 24.4, 1.6, 0.04, WIN)

# --- the lean-to wing along the south-west end (OSM's 9.4 m strip): two storeys, its roof falling to the south-west
UW = -48.1
WV0, WV1 = -18.5, 19.6
ZW0, ZW1 = 10.4, 13.2                  # its roof at the outer wall, at the hall
KW = (ZW1 - ZW0) / (US - UW)
hb.quad(H.p(UW, WV0, ZB), H.p(UW, WV1, ZB), H.p(UW, WV1, ZW0), H.p(UW, WV0, ZW0), WHITE)
for vv in (WV0, WV1):
    hb.face([H.p(UW, vv, ZB), H.p(US, vv, ZB), H.p(US, vv, ZW1), H.p(UW, vv, ZW0)], WHITE)
hb.quad(H.p(UW - 0.6, WV0 - 0.6, ZW0 - KW * 0.6), H.p(UW - 0.6, WV1 + 0.6, ZW0 - KW * 0.6), H.p(US, WV1 + 0.6, ZW1), H.p(US, WV0 - 0.6, ZW1), WROOF)
hb.quad(H.p(UW - 0.6, WV0 - 0.6, ZW0 - KW * 0.6 - 0.35), H.p(UW - 0.6, WV1 + 0.6, ZW0 - KW * 0.6 - 0.35), H.p(UW - 0.6, WV1 + 0.6, ZW0 - KW * 0.6 + 0.04), H.p(UW - 0.6, WV0 - 0.6, ZW0 - KW * 0.6 + 0.04), DARK)
nw = 10
for k in range(nw):
    vc = WV0 + 2.2 + (WV1 - WV0 - 4.4) * k / (nw - 1)
    for z0, z1 in ((1.6, 3.6), (6.0, 8.0)):
        if not (k in (4, 5) and z0 < 2):
            wrect(hg, H, "u", UW, -1, vc - 0.65, vc + 0.65, z0, z1, 0.04, WIN)
wrect(hb, H, "u", UW, -1, (WV0 + WV1) / 2 - 1.5, (WV0 + WV1) / 2 + 1.5, 0.0, 3.2, 0.04, DOOR)
# The game stands the hall on the mean ground under it, which rises 4 m from Kotei Robertson Street to the south-west
# end (the terrain's 31 m grid); the hall's floor is set 1 m under that so that from the street it stands over the
# range as it does in Street View, its walls running deep enough at the north-east end
for o in (hb.done(), hg.done()):
    o.location.z = HDROP
ZB = -3.0

# ================================================================================================ the street range
# Gatehouses with steep tiled roofs and low wings with hipped clay-tiled roofs, on a spine following Kotei Robertson
# Street (the Open Buildings footprints' middle lines). Each block in its own frame: u along the street to the north,
# v across (positive into the compound), and its own ground group so the range steps with the street.
SPINE = [(33.1, 82.0), (66.1, 8.0), (78.95, -31.5), (87.85, -61.1), (94.5, -111.25), (100.1, -154.0)]


def spine_at_y(y):
    """the spine's point at northing y, and the unit normal to its street side there"""
    for (x0, y0), (x1, y1) in zip(SPINE, SPINE[1:]):
        if y1 <= y <= y0:
            f = (y - y0) / (y1 - y0)
            l = math.hypot(x1 - x0, y1 - y0)
            return (x0 + (x1 - x0) * f, y), ((y0 - y1) / l, (x1 - x0) / l)
    raise ValueError(y)


def spine_for_face(yf, h=5.0):
    """the spine's point behind the street face's point at northing yf (the blocks are measured on their street
    faces, from Street View)"""
    y = yf
    for _ in range(4):
        _, n = spine_at_y(y)
        y = yf - n[1] * h
    return spine_at_y(y)[0]


ZLE, LRISE, LOV = 2.8, 4.0, 0.8        # the low wings: eaves, the roof's rise, overhang
ZGE, ZGR, GOV = 6.5, 14.2, 0.5         # the gatehouses: wall tops, ridges, eaves overhang
ZP, PW = 3.5, 6.8                      # the gate passages: height, width (side gate, pier, main gate, pier, side gate)


def block_frame(yn, ys):
    a, b = spine_for_face(yn), spine_for_face(ys)
    c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    return Frame(c, (a[0] - b[0], a[1] - b[1])), math.dist(a, b)


def plinth(b, F, axis, at, out, s0, s1, top=0.55):
    wbox(b, F, axis, at, out, s0, s1, -0.02, 0.07, ZB, top, STONE)


def along(F, y):
    """u in the block's frame of the street face's point at northing y"""
    p = spine_for_face(y)
    return (p[0] - F.c[0]) * F.t[0] + (p[1] - F.c[1]) * F.t[1]


def low_wing(tok, yn, ys, D, door=None, ends=(False, False), pattern="TOTTo", back="TTO"):
    """a single-storey wing: white walls on a stone plinth, tall grilled windows and octagonal ones, a hipped clay
    roof; `door`: the northing of a black door with steps in the street face; `ends`: free ends (south, north) get
    walls"""
    F, L = block_frame(yn, ys)
    ud = along(F, door) if door is not None else None
    b, g = A.Builder(f"ground-mid{tok}-walls"), A.Builder(f"ground-mid{tok}-glass")
    h = D / 2
    fbox(b, F, -L / 2, L / 2, -h, h, ZB, ZLE, WHITE, top=False, sides=(True, ends[1], True, ends[0]))
    rect = [F.xy(-L / 2, -h), F.xy(L / 2, -h), F.xy(L / 2, h), F.xy(-L / 2, h)]
    b.hip_roof(rect, ZLE, LRISE, LOV, LROOF, fascia=DARK)
    for out, pat in ((-1, pattern), (1, back)):
        plinth(b, F, "v", out * h, out, -L / 2, L / 2)
        n = max(1, int((L - 2.4) / 2.5))
        for k in range(n + 1):
            s = -L / 2 + 1.2 + (L - 2.4) * k / n
            if ud is not None and out < 0 and abs(s - ud) < 1.7:
                continue
            kind = pat[k % len(pat)]
            if kind == "T":
                wrect(g, F, "v", out * h, out, s - 0.28, s + 0.28, 1.0, 2.3, 0.04, WIN)
            else:
                woct(g, F, "v", out * h, out, s, 1.65, 0.52 if kind == "O" else 0.36, 0.04, WIN)
    if ud is not None:
        wrect(b, F, "v", -h, -1, ud - 0.8, ud + 0.8, 0.55, 2.75, 0.04, DOOR)
        for j in range(4):
            fbox(b, F, ud - 1.4, ud + 1.4, -h - 1.4 + 0.35 * j, -h, 0.0, 0.55 * (j + 1) / 4, STEP)
    for e, on in ((-1, ends[0]), (1, ends[1])):
        if on:
            plinth(b, F, "u", e * L / 2, e, -h, h)
            wrect(g, F, "u", e * L / 2, e, -0.28, 0.28, 1.0, 2.3, 0.04, WIN)
    b.done()
    g.done()
    return F, L


def gatehouse(tok, yn, ys, D, off=0.0, oct_side=1):
    """a two-storey gatehouse: the passage through it (black gates between white piers), a band of grilled windows
    under the eaves, a steep tiled roof with white gables and dark verge boards; `off` moves the passage north,
    `oct_side` the side (north +1, south -1) whose wall carries the octagonal window"""
    F, L = block_frame(yn, ys)
    b, g = A.Builder(f"ground-mid{tok}-walls"), A.Builder(f"ground-mid{tok}-glass")
    h = D / 2
    p0, p1 = off - PW / 2, off + PW / 2
    for out in (-1, 1):
        at = out * h
        wrect(b, F, "v", at, out, -L / 2, p0, ZB, ZGE, 0.0, WHITE)
        wrect(b, F, "v", at, out, p1, L / 2, ZB, ZGE, 0.0, WHITE)
        wrect(b, F, "v", at, out, p0, p1, ZP, ZGE, 0.0, WHITE)
        wbox(b, F, "v", at, out, p0 - 0.1, p1 + 0.1, 0.0, 0.12, ZP - 0.1, ZP + 0.35, TRIM)      # the beam over the gates
        plinth(b, F, "v", at, out, -L / 2, p0)
        plinth(b, F, "v", at, out, p1, L / 2)
        # the piers between the side gates and the main gate
        for sc in (off - 2.275, off + 2.275):
            wbox(b, F, "v", at, out, sc - 0.225, sc + 0.225, -0.45, 0.05, 0.0, ZP, TRIM)
        # the band of grilles under the eaves: two wide ones over the passage, one or an octagon over each side
        for sc in (off - 1.45, off + 1.45):
            wrect(g, F, "v", at, out, sc - 1.2, sc + 1.2, 4.05, 5.05, 0.04, WIN)
        for sc in (off - 3.0, off + 3.0):
            wrect(g, F, "v", at, out, sc - 0.35, sc + 0.35, 4.15, 4.95, 0.04, WIN)
        for side, (s0, s1) in ((-1, (-L / 2, p0)), (1, (p1, L / 2))):
            if s1 - s0 < 1.6:
                continue
            m = (s0 + s1) / 2
            if side == oct_side and s1 - s0 > 3.0:
                woct(g, F, "v", at, out, m, 4.6, 0.62, 0.04, WIN)
                for sc in (m - 1.25, m + 1.25):
                    wrect(g, F, "v", at, out, sc - 0.4, sc + 0.4, 4.2, 5.0, 0.04, WIN)
            else:
                wrect(g, F, "v", at, out, m - 0.45, m + 0.45, 4.15, 5.05, 0.04, WIN)
            wrect(g, F, "v", at, out, m - 0.55, m + 0.55, 1.0, 2.9, 0.04, WIN)
        # the gates: a main gate between the piers, a side gate each side
        gv = -0.25 if out < 0 else 0.25
        wrect(g, F, "v", at, out, off - 2.05, off + 2.05, 0.0, 2.9, -abs(gv), GATE)
        for sc in (off - 2.95, off + 2.95):
            wrect(g, F, "v", at, out, sc - 0.45, sc + 0.45, 0.0, 2.5, -abs(gv), GATE)
    # the passage: its side walls, ceiling and paving
    for uu in (p0, p1):
        b.quad(F.p(uu, -h, 0.0), F.p(uu, h, 0.0), F.p(uu, h, ZP), F.p(uu, -h, ZP), WHITE)
    b.quad(F.p(p0, -h, ZP), F.p(p1, -h, ZP), F.p(p1, h, ZP), F.p(p0, h, ZP), WHITE)
    b.quad(F.p(p0, -h, 0.03), F.p(p1, -h, 0.03), F.p(p1, h, 0.03), F.p(p0, h, 0.03), DRIVE)
    # the gable ends, an octagonal window in each; the roof
    for e in (-1, 1):
        gable_wall(b, F, e * L / 2, D, ZB, ZGE, ZGR, WHITE)
        plinth(b, F, "u", e * L / 2, e, -h, h)
        woct(g, F, "u", e * L / 2, e, 0.0, 8.3, 0.75, 0.04, WIN)
    gable_roof(b, F, -L / 2, L / 2, D, ZGE, ZGR, GOV, 0.55, GROOF)
    b.done()
    g.done()
    F.off = off
    return F, L


LAT = A.clear("#b48a4a", 0.42)                                    # the lattice spire's screen, seen through
GOLD = A.op("metal", "#a8813e", rough=0.45, metal=0.7, wear=0.2)   # its steel, painted gold


def spire_house(tok, yn, ys, D):
    """The south corner of the range (Street View, Aug 2024): a white walled block on a stone plinth, a row of square
    grilles along it, a flat roof; on it the steel lattice spire (a gold-painted pyramid, 11 m square at its foot,
    32 m high, the cross over it: from two panoramas' bearings, at the range's line 138 m south of the hall)"""
    F, L = block_frame(yn, ys)
    b, g = A.Builder(f"ground-mid{tok}-walls"), A.Builder(f"ground-mid{tok}-glass")
    h, zt = D / 2, 5.0
    fbox(b, F, -L / 2, L / 2, -h, h, ZB, zt, WHITE, top=False)
    fbox(b, F, -L / 2 - 0.1, L / 2 + 0.1, -h - 0.1, h + 0.1, zt, zt + 0.5, TRIM)          # the parapet's coping
    b.face([F.p(-L / 2, -h, zt + 0.3), F.p(L / 2, -h, zt + 0.3), F.p(L / 2, h, zt + 0.3), F.p(-L / 2, h, zt + 0.3)], A.op("concrete", "#8f8a82", rough=0.9, wear=0.4))
    for out in (-1, 1):
        plinth(b, F, "v", out * h, out, -L / 2, L / 2)
        for sc in (-L / 2 + 0.25, L / 2 - 0.25):
            wbox(b, F, "v", out * h, out, sc - 0.25, sc + 0.25, 0.0, 0.15, 0.0, zt, TRIM)
    for e in (-1, 1):
        plinth(b, F, "u", e * L / 2, e, -h, h)
    # the spire: legs up its four edges, a ring every 2.6 m, its faces a gold screen, the cross on top
    z0, z1, a0 = zt + 0.5, 32.0, 5.6
    lb = A.Builder(f"ground-mid{tok}-spire")
    ring = lambda z: a0 * (z1 - z) / (z1 - z0)
    corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    for k in range(4):
        (cx, cy), (dx, dy) = corners[k], corners[(k + 1) % 4]
        g.face([F.p(cx * a0, cy * a0, z0), F.p(dx * a0, dy * a0, z0), F.p(0, 0, z1)], LAT)
        # the leg up this corner: two fins crossing along the edge
        lb.face([F.p(cx * (a0 + 0.14), cy * (a0 - 0.14), z0), F.p(cx * (a0 - 0.14), cy * (a0 + 0.14), z0), F.p(0, 0, z1 + 0.4)], GOLD)
        lb.face([F.p(cx * (a0 + 0.2), cy * (a0 + 0.2), z0), F.p(cx * (a0 - 0.2), cy * (a0 - 0.2), z0), F.p(0, 0, z1 + 0.4)], GOLD)
    z = z0
    while z < z1 - 2.0:
        r = ring(z)
        pts = [(r, r), (-r, r), (-r, -r), (r, -r)]
        for k in range(4):
            (ax_, ay_), (bx_, by_) = pts[k], pts[(k + 1) % 4]
            lb.quad(F.p(ax_, ay_, z), F.p(bx_, by_, z), F.p(bx_, by_, z + 0.28), F.p(ax_, ay_, z + 0.28), GOLD)
        z += 2.6
    fbox(lb, F, -0.12, 0.12, -0.12, 0.12, z1 - 0.5, z1 + 3.4, GOLD)
    fbox(lb, F, -0.12, 0.12, -1.0, 1.0, z1 + 2.2, z1 + 2.45, GOLD)
    lb.done()
    b.done()
    g.done()
    F.off = 0.0
    return F, L


RANGE = []                             # (frame, length, depth, kind) of each block, for the grounds
RANGE.append((*low_wing("r0", 82.0, 60.2, 9.2, ends=(False, True)), 9.2, "L"))
RANGE.append((*gatehouse("r1", 60.2, 43.3, 10.4, off=-0.9, oct_side=1), 10.4, "G"))
RANGE.append((*low_wing("r2", 43.3, 8.5, 9.2, door=32.5), 9.2, "L"))
RANGE.append((*gatehouse("r3", 8.5, -10.0, 10.6, off=1.25, oct_side=-1), 10.6, "G"))
RANGE.append((*low_wing("r4", -10.0, -26.6, 9.6, door=-22.0), 9.6, "L"))
RANGE.append((*gatehouse("r5", -26.6, -46.3, 10.4, off=-1.35, oct_side=1), 10.4, "G"))
RANGE.append((*low_wing("r6", -46.3, -60.0, 9.4), 9.4, "L"))
RANGE.append((*gatehouse("r7", -60.0, -75.3, 10.6, off=-0.45, oct_side=1), 10.6, "G"))
RANGE.append((*low_wing("r8", -75.3, -105.0, 10.6, pattern="TTTOT"), 10.6, "L"))
RANGE.append((*gatehouse("r9", -105.0, -131.7, 11.0, off=-2.55, oct_side=-1), 11.0, "G"))
RANGE.append((*spire_house("r10", -131.7, -148.5, 10.0), 10.0, "L"))

# ================================================================================================ the chapels
# Steep tiled roofs on tall white halls, gables at the short ends with dark verge boards, two or three storeys of
# windows down the long sides, a door in one gable.


def chapel(tok, osm_id, ze, zr, rows, front, porch=False, tower=None, portholes=False, plain_back=False, wing=None):
    """A chapel on OSM's outline: tall white walls with rows of windows down the sides and across the gables, a steep
    tiled roof with dark verge boards; the gable nearer `front` (site metres) has the doors, with a white porch if
    `porch`; `tower`: (x, y, side, height) of a stone tower beside it; `plain_back`: the other gable is plain white
    over a flat-roofed annex at its foot (Adelaide Chapel's north gable, from a visitor's photo); `wing`: (length,
    width, eaves, ridge) of a lower gabled wing on the chapel's axis beyond its back gable (the satellite)"""
    ring = A.outline(S, osm_id)
    c = (sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4)
    e0 = (ring[1][0] - ring[0][0], ring[1][1] - ring[0][1])
    e1 = (ring[2][0] - ring[1][0], ring[2][1] - ring[1][1])
    long_, short = (e0, e1) if math.hypot(*e0) >= math.hypot(*e1) else (e1, e0)
    F = Frame(c, long_)
    L, D = math.hypot(*long_), math.hypot(*short)
    h = D / 2
    fe = 1 if (front[0] - c[0]) * F.t[0] + (front[1] - c[1]) * F.t[1] > 0 else -1
    b, g = A.Builder(f"ground-mid{tok}-walls"), A.Builder(f"ground-mid{tok}-glass")
    fbox(b, F, -L / 2, L / 2, -h, h, ZB, ze, WHITE, top=False, sides=(True, False, True, False))
    nr = int((D - 2.4) / 3.0)
    for e in (-1, 1):
        at = e * L / 2
        gable_wall(b, F, at, D, ZB, ze, zr, WHITE)
        plinth(b, F, "u", at, e, -h, h, top=0.4)
        if plain_back and e != fe:
            u0, u1 = sorted((at, at + e * 3.6))
            fbox(b, F, u0, u1, -h + 0.6, h - 0.6, ZB, 3.6, WHITE)
            wrect(g, F, "u", at + e * 3.6, e, -1.6, 0.0, 1.2, 2.4, 0.04, WIN)
            continue
        # rows of windows across the gable, a tall window up into its point and a round one over it
        for k in range(nr + 1):
            s = -h + 1.2 + (D - 2.4) * k / nr
            for j, (z0, z1) in enumerate(rows):
                if e == fe and j == 0 and abs(s) < 2.4:
                    continue
                wrect(g, F, "u", at, e, s - 0.55, s + 0.55, z0, z1, 0.04, WIN)
        wrect(g, F, "u", at, e, -0.6, 0.6, ze + 0.6, ze + 4.2, 0.04, WIN)
        wcirc(g, F, "u", at, e, 0.0, ze + 6.0, 0.9, 0.04, WIN, n=12)
    wrect(b, F, "u", fe * L / 2, fe, -1.4, 1.4, 0.0, 3.2, 0.04, DOOR)
    if porch:
        # a white porch before the doors: a flat slab on two piers, steps up to it
        u0, u1 = sorted((fe * L / 2, fe * (L / 2 + 3.2)))
        fbox(b, F, u0, u1, -3.8, 3.8, 3.9, 4.35, WHITE)
        b.face([F.p(u0, -3.8, 3.9), F.p(u1, -3.8, 3.9), F.p(u1, 3.8, 3.9), F.p(u0, 3.8, 3.9)], WHITE)
        for vv in (-3.5, 3.5):
            pu = fe * (L / 2 + 2.9)
            fbox(b, F, pu - 0.3, pu + 0.3, vv - 0.3, vv + 0.3, 0.0, 3.9, TRIM)
        for j in range(3):
            a0, a1 = sorted((fe * L / 2, fe * (L / 2 + 3.2 - 0.4 * j)))
            fbox(b, F, a0, a1, -2.6, 2.6, ZB, 0.15 * (3 - j), STEP)
    n = int((L - 3.0) / 3.4)
    for out in (-1, 1):
        plinth(b, F, "v", out * h, out, -L / 2, L / 2, top=0.4)
        for k in range(n + 1):
            s = -L / 2 + 1.5 + (L - 3.0) * k / n
            if portholes:
                # (Adelaide Chapel's neighbour: doors and round windows in turn along the foot of its sides)
                if k % 2:
                    wrect(b, F, "v", out * h, out, s - 0.6, s + 0.6, 0.0, 2.6, 0.04, DOOR)
                else:
                    wcirc(g, F, "v", out * h, out, s, 2.0, 0.5, 0.04, WIN, n=12)
                continue
            for z0, z1 in rows:
                wrect(g, F, "v", out * h, out, s - 0.55, s + 0.55, z0, z1, 0.04, WIN)
    gable_roof(b, F, -L / 2, L / 2, D, ze, zr, 0.6, 0.5, CROOF)
    if wing:
        wl, wd, wze, wzr = wing
        ua, ub = sorted((-fe * L / 2, -fe * (L / 2 + wl)))
        fbox(b, F, ua, ub, -wd / 2, wd / 2, ZB, wze, WHITE, top=False, sides=(True, False, True, False))
        gable_wall(b, F, -fe * (L / 2 + wl), wd, ZB, wze, wzr, WHITE)
        wcirc(g, F, "u", -fe * (L / 2 + wl), -fe, 0.0, wze + 1.8, 0.7, 0.04, WIN, n=12)
        for out in (-1, 1):
            plinth(b, F, "v", out * wd / 2, out, ua, ub, top=0.4)
            for k in range(3):
                sc = ua + (ub - ua) * (k + 0.5) / 3
                for z0, z1 in rows[:2]:
                    wrect(g, F, "v", out * wd / 2, out, sc - 0.55, sc + 0.55, z0, z1, 0.04, WIN)
        gable_roof(b, F, ua, ub, wd, wze, wzr, 0.6, 0.5, CROOF, verge=(fe > 0, fe < 0))
    if tower:
        tx, ty, tw, th = tower
        T = Frame((tx, ty), F.t)
        tb = A.Builder(f"ground-mid{tok}-tower")
        fbox(tb, T, -tw / 2, tw / 2, -tw / 2, tw / 2, ZB, th, TOWER)
        for out in (-1, 1):
            for z in (th - 3.5, th - 9.0):
                wrect(g, T, "v", out * tw / 2, out, -0.2, 0.2, z, z + 1.2, 0.04, WIN)
        tb.done()
    b.done()
    g.done()
    return F, L, D


HALL_C = H.xy(0, 0)
chapel("c1", "w615188108", 8.0, 22.0, [(1.4, 3.4), (4.8, 6.8)], HALL_C, porch=True, tower=(-5.2, 75.8, 6.0, 25.0),
       plain_back=True)
chapel("c2", "w615188107", 5.0, 16.5, [(1.4, 3.2)], (20.0, 60.0), portholes=True)
chapel("c3", "w615188109", 9.0, 21.0, [(1.2, 2.8), (4.0, 5.6), (6.8, 8.2)], HALL_C)
chapel("c4", "w514527352", 10.0, 19.5, [(1.2, 2.8), (4.4, 6.0), (7.4, 9.0)], HALL_C, wing=(13.0, 9.5, 6.5, 12.5))

# ================================================================================================ the grounds
gb_ = A.Builder("drape_qd-grounds")
# the car park south-east of the hall and the courtyard round its north-east end: interlocking pavers to the range
CAR = [(-21.0, -36.0), (-23.5, -31.5), (47.0, -4.5), (47.5, 0.0), (39.5, 37.5), (51.0, 43.5), (57.5, 9.0), (63.5, 5.0),
       (72.5, -31.0), (78.5, -33.5), (84.0, -63.0), (88.5, -111.0), (30.0, -114.0), (-4.0, -96.0), (-8.0, -52.0)]
ground(gb_, CAR, PAVE, z=0.05, step=12.0)
# the street front: from each block's face to the kerb, pavers before the low wings, crazy paving before the gates
for F, L, D, kind in RANGE:
    face_v, kerb_v = -D / 2, -D / 2 - 5.0          # (the planted bed and the footway; the road begins beyond)
    if kind == "G":
        o_ = F.off
        ground(gb_, [F.xy(-L / 2, kerb_v), F.xy(o_ - 3.8, kerb_v), F.xy(o_ - 3.8, face_v), F.xy(-L / 2, face_v)], LAWN, z=0.05)
        ground(gb_, [F.xy(o_ + 3.8, kerb_v), F.xy(L / 2, kerb_v), F.xy(L / 2, face_v), F.xy(o_ + 3.8, face_v)], LAWN, z=0.05)
        ground(gb_, [F.xy(o_ - 3.8, kerb_v), F.xy(o_ + 3.8, kerb_v), F.xy(o_ + 3.8, face_v), F.xy(o_ - 3.8, face_v)], DRIVE, z=0.08)
        for s_ in (-L / 2 + 1.5, o_ - 5.0, o_ + 5.0, L / 2 - 1.5):
            plants.append(("shrub", *F.xy(s_, face_v - 2.0), 0.35))
        plants.append(("palm", *F.xy(o_ - 4.6, face_v - 1.0), 0.5))
    else:
        ground(gb_, [F.xy(-L / 2, face_v - 3.2), F.xy(L / 2, face_v - 3.2), F.xy(L / 2, face_v), F.xy(-L / 2, face_v)], LAWN, z=0.05)
        ground(gb_, [F.xy(-L / 2, kerb_v), F.xy(L / 2, kerb_v), F.xy(L / 2, face_v - 3.2), F.xy(-L / 2, face_v - 3.2)], PAVE, z=0.05)
        # palms along the wing's face, agaves in the bed
        n = max(1, int(L / 4.5))
        for k in range(n):
            s = -L / 2 + L * (k + 0.5) / n
            plants.append(("palm", *F.xy(s, face_v - 1.6), 0.45))
            plants.append(("shrub", *F.xy(s + 1.6, face_v - 1.2), 0.35))

# the courtyard between the hall and the chapels north of it: crazy paving, a lamp in a square of grass here and there
# (a visitor's photo, Sept 2019), pavers along the hall's north-west side
ground(gb_, [H.xy(-47.0, 21.2), H.xy(39.5, 21.2), H.xy(41.0, 28.0), H.xy(-47.0, 28.0)], PAVE, z=0.05, step=12.0)
ground(gb_, [H.xy(-30.0, 28.0), H.xy(28.0, 28.0), (26.0, 46.5), (10.7, 40.7), (1.2, 55.0), (-39.3, 38.5), (-37.2, 18.9)],
       DRIVE, z=0.05, step=12.0)
for u, v in ((-18.0, 36.0), (-2.0, 38.0), (14.0, 34.0)):
    ground(gb_, [H.xy(u - 1.8, v - 1.2), H.xy(u + 1.8, v - 1.2), H.xy(u + 1.8, v + 1.2), H.xy(u - 1.8, v + 1.2)], LAWN, z=0.09)
gb_.done()

# trees (from the satellite): the big ones in the car park and round it, a small tree in each of the car park's
# planted islands, a row along the drive north-west of the hall, the grove west of the hall
for x, y, sc in ((22, -23, 0.7), (38, -21, 0.6), (46, -12, 0.6), (56, -13, 0.55), (-12, -44, 0.8), (-24, -40, 0.8),
                 (4, -52, 0.5), (27, -84, 0.75), (38, -79, 0.7), (62, -62, 0.7), (72, -53, 0.6),
                 (80, -88, 0.7), (82, -100, 0.7), (74, -108, 0.6), (52, -104, 0.5), (-20, -60, 0.8), (-18, -75, 0.8),
                 (-15, -90, 0.7), (-45, -20, 0.8), (-53, 2, 0.7), (-55, -10, 0.8)):
    plants.append(("tree", x, y, sc))
for x in (10, 20, 30, 40, 50):
    for y in (-35, -45, -55, -65):
        plants.append(("small", x + 0.0, y + 0.0, 0.45))
for u in range(-32, 36, 8):
    plants.append(("tree", *H.xy(u, 26.0), 0.6))
A.write_plants("qodesh", S, plants)
A.export("qodesh")
