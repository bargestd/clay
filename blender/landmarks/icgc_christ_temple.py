"""ICGC Christ Temple, the International Central Gospel Church's headquarters church at Abossey Okai (site
`icgc-christ-temple`; OSM calls it "Christ Temple West"): the auditorium (way 251497742) with its five-storey west wing,
its entrance lobby and the three-storey annex at its south-west corner; the steel auditorium extension (way 1065884718);
the Youth Block (way 1003273598), the Children's Block (way 881017870), the Body Temple north of the courts (way
879762031); a one-storey hall north of the Youth Block that OSM does not have; the generator shed on the south side (way
887586974); the compound's brick boundary wall and gate, its car park, forecourt, lawns and the fountain roundabout; the
basketball and tennis courts before the Body Temple.

References (looked at only, never traced or shipped; docs/hero/landmarks/icgc-christ-temple.md): Google Street View
from the north gate on ICGC Drive and the open ground north of it (Mar 2016: the gate, the Children's Block, the Youth
Block, the lobby, the west wing's stair tower, the extension, the Body Temple across the courts) and along Ring Road
West across the Odaw (Aug 2024: the west wing's west face, the hall's roof over the annex); visitors' photos on Google
Maps under "Christ Temple, International Central Gospel Church" (Feb 2021: the forecourt with the Youth Block and the
lobby; Aug 2017: the Children's Block's south face from the car park; Jun 2017: the west wing's west face over the lawn
and its rain trees; Oct 2019: the fountain roundabout and the "Wisdom" wall; Mar 2018: the lobby); the satellite (Esri,
Google and Bing, 2026; Google's leans about 0.6 m a metre of height to the west, so Esri and OSM set the plans).

Sizes. Plans are OSM's outlines, in the auditorium's frame: u across it to the east-north-east (bearing 69.4 deg), v
along it to the north-north-west, metres from the site's anchor. The west wing is the outline's western 12.4 m (Esri's
pale hip roof), the lobby its northern 6 m, the hall between them and the outline's east side; the compound wall's line
is Google's 2026 imagery at zoom 20 (its ground features agree with Esri and OSM to a metre or two). Heights are Street
View angles (the URL's fov is vertical; the gate panorama's position refitted to (-23.7, 56) on the corners of the
Children's Block and the Youth Block, its camera 3 m over the forecourt) checked by laying renders from the same cameras
on the panoramas: the west wing's floors 4.35 m apart over a 6.75 m colonnade (the window rows from Ring Road West and
the 2017 photo's proportions), its parapet 24.6 m, 23.6 over the north stair core and 25.2 over the south end; its stair
tower 25.8 m; the lobby's parapet 12.4 m, its lime frame 10.4, the portico 6.5; the hall's ridge 15.4 m (Ring Road West,
over the annex), the raised wall over the lobby 15.6 m; the annex 11.7 m with its corner raised to 13.5; the extension
11 m to its eaves (from the open ground); the Youth Block 10.9 m; the Children's Block 13.6 m; the Body Temple's eaves
4 m and ridge 7 m; the courts' floodlight poles 8.5 m. Colours are medians of the photos' pixels, lifted for the
overcast panoramas, and the satellite for the roofs.

- The west wing: five storeys over an open colonnade on its west face, warm white render with lime-green stair cores at
  both ends of that face, each with a tall glazed strip; big windows, paired in the two middle bays framed in lime; a
  column of square lime-framed windows on its north end; the stair tower at its north-east corner with a blue glazed
  strip up its north face; a pale hip roof behind the parapet.
- The lobby across the hall's north end: a lime grid frame of six bays with slot windows in three rows, the lime
  portico in the middle; the hall's north wall rising over it as a flat raised parapet that hides the gable.
- The hall: a long-span gable roof of faded terracotta ribbed sheet, its ridge along the hall, the south end a gable wall
  with fire doors; the annex at its south-west corner and a one-storey block beside it.
- The extension: a steel shed in light grey ribbed cladding over a rendered base, a band of windows, a low gable roof.
- The Youth Block: three storeys, the upper two over a recessed brick ground floor with lime columns, lime-framed
  windows, the big lime frame on its north end, the lime porch with its curved gable and green roof on its west face,
  green hip roofs and a flat middle with water tanks.
- The Children's Block: four storeys, the top one cantilevered over the north face, half-round lime stair towers on the
  north face, open galleries on the south face behind solid parapets with the lime stair tower in the middle and lime
  ends; a green hip roof behind the parapet.
- The Body Temple: one storey, cream walls, a grey-green hip roof with a deep overhang, the gabled porch over its door
  facing the courts.
- Grounds (draped on the terrain): the car park in asphalt, the forecourt and the paths in grey interlocking pavers, the
  west lawn, the fountain roundabout, gravel elsewhere inside the wall; the brick wall with piers round the compound
  (a drape too), the gate on ICGC Drive with its red sliding gate half open as in 2016, the footbridge's gate on the
  Odaw; the two basketball courts and the tennis court with a low green wall round them, the hoops and six
  floodlight poles. Trees, palms and shrubs go to the game's vegetation.

Guessed: the hall's east side and south end (only the satellite), the extension's east and south faces, the backs of
the blocks, the window rhythms not seen, the annex's south face, the one-storey hall north of the Youth Block (only the
satellite: its height and faces), the generator shed's open sides, where the "Wisdom" wall stands (from the 2019 photo's
layout), the compound wall where no view shows it. Left out: signs, posters and lettering (the poster boards' shapes
too), the empty flagpoles, the small sheds at the compound's corners (the game's footprints draw them), the
footbridge over the Odaw (the terrain has no channel under it).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402

LID = "icgc-christ-temple"
A.reset()
S = A.site(LID)
ZB = -3.0                              # walls run this far below their ground

# ------------------------------------------------------------------------------------------------ looks
WALL = A.op("render", "#ddd3c9", rough=0.8, wear=0.3)              # warm off-white render
PINK = A.op("render", "#d6c4b8", rough=0.8, wear=0.3)              # the Children's Block's pinkish beige
LIME = A.op("render", "#b3b85a", rough=0.75, wear=0.25)            # the lime-green trim and stair cores
TRIM = A.op("render", "#eeebe4", rough=0.75, wear=0.2)
SOFF = A.op("render", "#cdc7bc", rough=0.85, wear=0.3)             # soffits
GLASS = A.gl("#28323a", 0.35, rooms=True)
BLUE = A.gl("#245570", 0.55)                                       # the stair tower's blue glazed strip
STRIP = A.gl("#7f9aa8", 0.6)                                       # the west face's glazed strips
DOOR = A.op("wood", "#4b3426", rough=0.7)
DARK = A.gl("#1f2427", 0.25)                                       # slot windows, shaded openings
HROOF = A.op("ribbed", "#bd8f70", rough=0.55, metal=0.3, wear=0.35)  # the hall's faded terracotta sheet
WROOF = A.op("ribbed", "#b9a78b", rough=0.6, metal=0.25, wear=0.3)   # the west wing's pale hip roof
XROOF = A.op("ribbed", "#d5c9ae", rough=0.55, metal=0.3, wear=0.3)   # the extension's
GROOF = A.op("ribbed", "#7c8d76", rough=0.55, metal=0.3, wear=0.3)   # green-grey roofs (Youth and Children's Blocks)
TROOF = A.op("ribbed", "#5d7f7a", rough=0.55, metal=0.3, wear=0.3)   # the teal roof of the hall north of the Youth Block
BROOF = A.op("ribbed", "#979785", rough=0.55, metal=0.3, wear=0.3)   # the Body Temple's
SROOF = A.op("ribbed", "#4f5e50", rough=0.6, metal=0.3, wear=0.35)   # the generator shed's dark green
CLAD = A.op("ribbed", "#c9cac5", rough=0.5, metal=0.35, wear=0.25)   # the extension's grey cladding
BAND = A.op("render", "#7b5d48", rough=0.85, wear=0.3)
SLAB = A.op("concrete", "#a9a59d", rough=0.9, wear=0.4)              # flat roofs
BRICK = A.op("brick", "#a05a3f", rough=0.85, wear=0.25)
CAP = A.op("concrete", "#b9765c", rough=0.8, wear=0.3)               # the piers' caps, painted terracotta
FASCIA = A.op("render", "#f1efe9", rough=0.7, wear=0.2)
VERGE = A.op("render", "#2f4a3a", rough=0.7, wear=0.2)               # the Body Temple porch's dark green boards
CREAM = A.op("render", "#e6dcc4", rough=0.8, wear=0.3)               # the Body Temple's walls
BLUEF = A.op("render", "#3a5f86", rough=0.6, wear=0.2)               # its blue window frames
RED = A.op("metal", "#8a2c24", rough=0.5, metal=0.6, wear=0.3)
STONE = A.op("stone", "#8d7c62", rough=0.9, wear=0.3)
TANK = A.op("render", "#1d1d1e", rough=0.6)
GENSET = A.op("metal", "#e3e3df", rough=0.5, metal=0.4, wear=0.3)
NET = A.clear("#2f5a3a", 0.6)                                        # green shade net
STEEL = A.op("metal", "#8c8f8f", rough=0.5, metal=0.7, wear=0.3)
GRAVEL = A.op("render", "#aa9f8c", rough=0.95, wear=0.3)
PAVE = A.op("stone", "#a7a197", rough=0.9, wear=0.4)                 # grey interlocking pavers
ASPH = A.op("concrete", "#6c6a66", rough=0.95, wear=0.35)
LAWN = A.op("lawn", "#6e8a45")
KERB = A.op("stone", "#8f877b", rough=0.85, wear=0.35)
WATER = A.op("tile", "#4f8e98", rough=0.08)
COURT = A.op("concrete", "#3d6d8c", rough=0.7, wear=0.2)
COURTG = A.op("concrete", "#4c7752", rough=0.75, wear=0.25)
CWALL = A.op("render", "#3f6b46", rough=0.8, wear=0.3)
LINE = A.op("render", "#e9e9e4", rough=0.7, wear=0.3)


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


def fbox(b, F, u0, u1, v0, v1, z0, z1, mat, top=True, sides=(True, True, True, True), bottom=False):
    """a box in frame F; sides: the faces at v0, u1, v1, u0"""
    c = [F.p(u0, v0, z0), F.p(u1, v0, z0), F.p(u1, v1, z0), F.p(u0, v1, z0), F.p(u0, v0, z1), F.p(u1, v0, z1),
         F.p(u1, v1, z1), F.p(u0, v1, z1)]
    for k, f in enumerate([(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]):
        if sides[k]:
            b.face([c[i] for i in f], mat)
    if top:
        b.face([c[4], c[5], c[6], c[7]], mat)
    if bottom:
        b.face([c[3], c[2], c[1], c[0]], mat)


def wbox(b, F, axis, at, out, s0, s1, d0, d1, z0, z1, mat, top=True):
    """a box standing proud of a wall (pilasters, bands, sills): s along it, d out from it"""
    a0, a1 = sorted((at + out * d0, at + out * d1))
    if axis == "v":
        fbox(b, F, s0, s1, a0, a1, z0, z1, mat, top)
    else:
        fbox(b, F, a0, a1, s0, s1, z0, z1, mat, top)


def win(g, b, F, axis, at, out, sc, z0, w, h, mat=GLASS, surround=None, sw=0.3):
    """a window on a wall: glass w x h from its sill z0, centred at sc; `surround` a material for a panel round it"""
    if surround is not None:
        wrect(b, F, axis, at, out, sc - w / 2 - sw, sc + w / 2 + sw, z0 - sw, z0 + h + sw, 0.025, surround)
    wrect(g, F, axis, at, out, sc - w / 2, sc + w / 2, z0, z0 + h, 0.05, mat)


def column(b, F, u, v, r, z0, z1, mat, seg=6):
    x, y = F.xy(u, v)
    b.lathe(x, y, [(r, z0, mat), (r, z1, mat)], seg=seg)


def arc_tower(b, F, axis, at, out, sc, c, h, z0, z1, mat, seg=6, top=True):
    """a rounded tower standing out of a wall: an arc whose chord along the wall is 2c and which stands h out (h = c:
    a half-round)"""
    R = (c * c + h * h) / (2 * h)
    a = math.asin(min(1.0, c / R))
    pts = []
    for k in range(seg + 1):
        th = -a + 2 * a * k / seg
        pts.append((sc + R * math.sin(th), (h - R) + R * math.cos(th)))
    for (s0, d0), (s1, d1) in zip(pts, pts[1:]):
        b.quad(wpt(F, axis, at, out, s0, d0, z0), wpt(F, axis, at, out, s1, d1, z0), wpt(F, axis, at, out, s1, d1, z1),
               wpt(F, axis, at, out, s0, d0, z1), mat)
    if top:
        b.face([wpt(F, axis, at, out, s, d, z1) for s, d in pts], mat)


def rect(F, u0, u1, v0, v1):
    """a rectangle of frame F as four counter-clockwise corners in site metres"""
    return [F.xy(u0, v0), F.xy(u1, v0), F.xy(u1, v1), F.xy(u0, v1)]


def subdivide(tri, step):
    a, b_, c = tri
    if max(math.dist(a, b_), math.dist(b_, c), math.dist(c, a)) <= step:
        return [tri]
    ab = ((a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2)
    bc = ((b_[0] + c[0]) / 2, (b_[1] + c[1]) / 2)
    ca = ((c[0] + a[0]) / 2, (c[1] + a[1]) / 2)
    return subdivide((a, ab, ca), step) + subdivide((ab, b_, bc), step) + subdivide((ca, bc, c), step) + subdivide((ab, bc, ca), step)


def ground(b, ring, mat, z=0.06, step=10.0):
    """a polygon of paving or lawn on the terrain (site metres, any simple shape), cut into triangles of `step` metres
    at most so a drape_ object follows the ground"""
    ring = A.ccw(ring)
    for i, j, k in tessellate_polygon([[Vector((x, y, 0.0)) for x, y in ring]]):
        t = (ring[i], ring[j], ring[k])
        if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0:
            t = (t[0], t[2], t[1])
        for a, b_, c in subdivide(t, step):
            b.face([(a[0], a[1], z), (b_[0], b_[1], z), (c[0], c[1], z)], mat)


def disc(b, cx, cy, r, z, mat, n=20, r_in=0.0):
    """a disc (or a ring from r_in) lying at height z"""
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p0, p1 = (cx + r * math.cos(a0), cy + r * math.sin(a0), z), (cx + r * math.cos(a1), cy + r * math.sin(a1), z)
        if r_in > 0:
            b.quad((cx + r_in * math.cos(a0), cy + r_in * math.sin(a0), z), p0, p1, (cx + r_in * math.cos(a1), cy + r_in * math.sin(a1), z), mat)
        else:
            b.face([(cx, cy, z), p0, p1], mat)


plants = []

# ================================================================================================ the auditorium
# Frame H: u across the hall to the east-north-east, v along it to the north-north-west (the outline's sides), from the
# site's anchor.
H = Frame((0.0, 0.0), (0.93612, 0.35168))
hb = A.Builder("ground-midict-walls")
hg = A.Builder("ground-midict-glass")
hr = A.Builder("ground-midict-roof")

# ------------------------------------------------------------------ the west wing
WU0, WU1, WV0, WV1 = -54.65, -42.3, -61.4, -17.1
Z1, FH = 6.75, 4.35                    # the first floor over the colonnade, the floor height
FLOORS = [Z1 + FH * k for k in range(4)]
ZWR, ZWRN = 24.0, 23.0                 # the roof slab, and over the north stair core
ZWN, ZWP, ZWS = 23.6, 24.6, 25.2       # the parapet's top: over the north stair core, the middle, the south end
CV0, CV1 = -52.5, -22.6                # the colonnade between the two stair cores of the west face
CR = 2.4                               # how deep it is

# the west face: the stair cores (lime, full height, a blue glazed strip up each), the upper floors over the colonnade
for v0, v1, zt in ((CV1, WV1, ZWN), (-56.3, CV0, ZWS)):
    vc = (v0 + v1) / 2
    wrect(hb, H, "u", WU0, -1, v0, v1, ZB, zt, 0.0, LIME)
    wrect(hg, H, "u", WU0, -1, vc - 0.7, vc + 0.7, Z1 + 1.0, Z1 + 3 * FH, 0.05, STRIP)    # the glazed strip up the stair
    wrect(hg, H, "u", WU0, -1, vc - 0.9, vc + 0.9, 0.4, 3.4, 0.05, STRIP)                 # and its foot
    win(hg, hb, H, "u", WU0, -1, vc, FLOORS[3] + 1.0, 2.0, 1.4)                         # a window over it
wrect(hb, H, "u", WU0, -1, WV0, -56.3, ZB, ZWS, 0.0, WALL)                   # the south section
wrect(hb, H, "u", WU0, -1, CV0, CV1, Z1, ZWP, 0.0, WALL)                     # over the colonnade
wrect(hb, H, "u", WU0, -1, CV0, CV1, Z1 - 0.6, Z1, 0.08, TRIM)               # the first floor's slab edge
wrect(hb, H, "u", WU0 + CR, -1, CV0, CV1, ZB, Z1, 0.0, WALL)                 # the colonnade's back wall
hb.quad(H.p(WU0, CV0, Z1 - 0.6), H.p(WU0, CV1, Z1 - 0.6), H.p(WU0 + CR, CV1, Z1 - 0.6), H.p(WU0 + CR, CV0, Z1 - 0.6), SOFF)
for vv in (CV0, CV1):
    hb.quad(H.p(WU0, vv, ZB), H.p(WU0 + CR, vv, ZB), H.p(WU0 + CR, vv, Z1), H.p(WU0, vv, Z1), WALL)
nb = 6
for k in range(nb + 1):                                                      # the columns
    column(hb, H, WU0 + 0.45, CV0 + (CV1 - CV0) * k / nb, 0.32, 0.0, Z1 - 0.6, TRIM)
for k in range(nb):                                                          # glazed doors behind them, a band over
    vc = CV0 + (CV1 - CV0) * (k + 0.5) / nb
    wrect(hg, H, "u", WU0 + CR, -1, vc - 1.6, vc + 1.6, 0.0, 3.2, 0.05, DARK)
    wrect(hg, H, "u", WU0 + CR, -1, vc - 2.0, vc + 2.0, 3.9, 5.6, 0.05, GLASS)
# its windows (2.8 x 2.0 m, three panes): from the north, a bay with one, two with pairs framed in lime (the top floor
# on its own, the two below it together, the first floor on its own), a bay with one
BAYS = [(-22.6, -28.6, 1), (-28.6, -37.55, 2), (-37.55, -46.5, 2), (-46.5, -52.5, 1)]
WW_, WH_ = 2.8, 2.0
for k, (v0, v1, n) in enumerate(BAYS):
    vc = (v0 + v1) / 2
    if n == 2:
        for za, zb in ((FLOORS[0] + 0.7, FLOORS[0] + 3.3), (FLOORS[1] + 0.7, FLOORS[2] + 3.3), (FLOORS[3] + 0.7, FLOORS[3] + 3.3)):
            wrect(hb, H, "u", WU0, -1, vc - WW_ - 0.55, vc + WW_ + 0.55, za, zb, 0.025, LIME)
    for z in FLOORS:
        for dv in ((0.0,) if n == 1 else (-WW_ / 2 - 0.25, WW_ / 2 + 0.25)):
            wrect(hg, H, "u", WU0, -1, vc + dv - WW_ / 2, vc + dv + WW_ / 2, z + 1.0, z + 1.0 + WH_, 0.05, GLASS)
for vc in (-57.7, -60.1):                                                   # the south section: narrow stair windows
    for z in [1.0] + [z + 1.0 for z in FLOORS]:
        wrect(hg, H, "u", WU0, -1, vc - 0.5, vc + 0.5, z, z + 1.6, 0.05, GLASS)
# the north end: a column of square windows in lime frames, a storey of 3.6 m (the stair landings)
wrect(hb, H, "v", WV1, 1, WU0, -43.9, ZB, ZWN, 0.0, WALL)
for uc in (-47.0,):
    for k in range(6):
        win(hg, hb, H, "v", WV1, 1, uc, 1.9 + 3.6 * k, 1.1, 1.1, surround=LIME, sw=0.28)
# the south end (over the annex) and the east face (over the hall and the lobby)
wrect(hb, H, "v", WV0, -1, WU0, WU1, ZB, ZWS, 0.0, WALL)
for z in FLOORS:
    win(hg, hb, H, "v", WV0, -1, -51.7, z + 1.1, 1.6, 1.6)
    if z > 12:
        win(hg, hb, H, "v", WV0, -1, -45.5, z + 1.1, 1.6, 1.6)
wrect(hb, H, "u", WU1, 1, CV0, -21.5, ZB, ZWP, 0.0, WALL)
wrect(hb, H, "u", WU1, 1, WV0, CV0, ZB, ZWS, 0.0, WALL)
for k in range(7):
    vc = -26.5 - 5.0 * k
    for z in FLOORS[2:]:
        for dv in (-1.0, 1.0):
            win(hg, hb, H, "u", WU1, 1, vc + dv, z + 1.1, 1.5, 1.6)
# the roof: a slab behind the parapets (stepping up from the north core to the middle and the south end), the pale
# hip roof on the middle
hr.polygon(rect(H, WU0, WU1, WV0, CV1), ZWR, SLAB)
hr.polygon(rect(H, WU0, -43.9, CV1, WV1), ZWRN, SLAB)
hr.hip_roof(rect(H, WU0 + 0.6, WU1 - 0.6, CV0 + 0.4, CV1 - 0.4), ZWR + 0.05, 0.5, 0.0, WROOF)
for vv, z0, zt in ((CV1, ZWRN, ZWP), (CV0, ZWR, ZWS)):
    hb.quad(H.p(WU0, vv, z0), H.p(WU1, vv, z0), H.p(WU1, vv, zt), H.p(WU0, vv, zt), WALL)
for (u0, u1, v0, v1, zt) in ((WU0, WU1, WV0, WV0 + 0.3, ZWS), (WU0, -43.9, WV1 - 0.3, WV1, ZWN), (WU0, WU0 + 0.3, CV0, CV1, ZWP),
                             (WU1 - 0.3, WU1, CV0, -21.5, ZWP)):
    fbox(hb, H, u0, u1, v0, v1, zt - 0.02, zt + 0.12, TRIM)

# the stair tower at the north-east corner: its north face a blue glazed strip, a lift room on top
TU0, TU1, TV0, TV1, ZT = -43.9, -38.5, -21.5, -17.1, 25.8
fbox(hb, H, TU0, TU1, TV0, TV1, ZB, ZT, WALL)
wrect(hg, H, "v", TV1, 1, -42.1, -40.3, 5.3, 23.5, 0.05, BLUE)
for z in (13.6, 18.1, 22.3):
    win(hg, hb, H, "u", TU1, 1, -19.3, z, 1.0, 1.1)

# ------------------------------------------------------------------ the lobby across the hall's north end
LU0, LU1, LV0, LV1, ZL = TU1, -7.07, -23.1, -17.1, 12.4
wrect(hb, H, "v", LV1, 1, LU0, LU1, ZB, ZL, 0.0, WALL)
wrect(hb, H, "u", LU1, 1, LV0, LV1, ZB, ZL, 0.0, WALL)
hr.polygon(rect(H, LU0, LU1, LV0, LV1), ZL, SLAB)
GRID = [-35.8 + 4.25 * k for k in range(7)]          # the lime frame's pilasters: six bays, -35.8 to -10.3
for uc in GRID:
    wbox(hb, H, "v", LV1, 1, uc - 0.3, uc + 0.3, 0.0, 0.25, 0.0, 10.0, LIME)
wbox(hb, H, "v", LV1, 1, GRID[0] - 0.3, GRID[-1] + 0.3, 0.0, 0.25, 10.0, 10.6, LIME)
PU0, PU1, PV = -28.3, -19.2, -14.1                  # the portico
for a, c in zip(GRID, GRID[1:]):
    uc = (a + c) / 2
    for z0 in (1.6, 5.55, 8.95):
        if z0 < 2 and PU0 - 1 < uc < PU1 + 1:
            continue
        wrect(hg, H, "v", LV1, 1, uc - 1.35, uc + 1.35, z0, z0 + 0.72, 0.05, DARK)
for uc in (-37.0, -8.7):                            # the plain ends
    for z0 in (1.6, 5.55, 8.95):
        wrect(hg, H, "v", LV1, 1, uc - 0.45, uc + 0.45, z0, z0 + 0.72, 0.05, DARK)
fbox(hb, H, PU0, PU1, LV1, PV, 5.6, 6.5, LIME, bottom=True)
fbox(hb, H, PU0, PU0 + 0.6, LV1, PV, 0.0, 5.6, LIME, top=False)
fbox(hb, H, PU1 - 0.6, PU1, LV1, PV, 0.0, 5.6, LIME, top=False)
fbox(hb, H, -23.95, -23.55, PV + 0.5, PV + 0.9, 0.0, 5.6, LIME, top=False)
wrect(hb, H, "v", LV1, 1, -27.2, -20.3, 0.0, 2.9, 0.04, DOOR)
wrect(hg, H, "v", LV1, 1, -27.2, -20.3, 3.1, 4.9, 0.05, GLASS)

# ------------------------------------------------------------------ the hall
HU0, HU1, HV0, HV1 = WU1, -6.05, -72.7, LV0
ZE, ZR = 12.0, 15.4
HUC = (HU0 + HU1) / 2
KH = (ZR - ZE) / (HU1 - HUC)


def zroof(u):
    return ZR - KH * abs(u - HUC)


OVE, OVS = 0.5, 0.6                                  # the east eaves' and the south verge's overhang
ze_e = ZE - KH * OVE
hr.quad(H.p(HU0, HV0 - OVS, ZE), H.p(HUC, HV0 - OVS, ZR), H.p(HUC, HV1, ZR), H.p(HU0, HV1, ZE), HROOF)
hr.quad(H.p(HUC, HV0 - OVS, ZR), H.p(HU1 + OVE, HV0 - OVS, ze_e), H.p(HU1 + OVE, HV1, ze_e), H.p(HUC, HV1, ZR), HROOF)
hr.quad(H.p(HU1 + OVE, HV0 - OVS, ze_e - 0.35), H.p(HU1 + OVE, HV1, ze_e - 0.35), H.p(HU1 + OVE, HV1, ze_e + 0.05),
        H.p(HU1 + OVE, HV0 - OVS, ze_e + 0.05), FASCIA)
fbox(hr, H, HUC - 0.3, HUC + 0.3, HV0 - OVS, HV1, ZR - 0.05, ZR + 0.08, TRIM, sides=(True, False, False, False))   # ridge cap
for (ua, za), (ub, zb) in (((HU0, ZE), (HUC, ZR)), ((HUC, ZR), (HU1 + OVE, ze_e))):
    hr.quad(H.p(ua, HV0 - OVS, za - 0.35), H.p(ub, HV0 - OVS, zb - 0.35), H.p(ub, HV0 - OVS, zb + 0.05), H.p(ua, HV0 - OVS, za + 0.05), FASCIA)
# the walls: east (to the extension), the south gable with its fire doors
wrect(hb, H, "u", HU1, 1, HV0, HV1, ZB, ZE, 0.0, WALL)
wface(hb, H, "v", HV0, -1, [(HU0, ZB), (HU1, ZB), (HU1, ZE), (HUC, ZR), (HU0, ZE)], 0.0, WALL)
for uc in (-34.0, -24.2, -14.4):
    wrect(hb, H, "v", HV0, -1, uc - 1.0, uc + 1.0, 0.0, 2.5, 0.04, DOOR)
    wrect(hb, H, "v", HV0, -1, uc - 1.4, uc + 1.4, 2.5, 3.0, 0.06, TRIM)
for uc in (-29.1, -19.3, -9.5):                       # high vents
    wrect(hg, H, "v", HV0, -1, uc - 1.5, uc + 1.5, 8.0, 9.0, 0.05, DARK)
# the north wall over the lobby: the gable, and the flat raised parapet hiding the ridge
RP0, RP1, ZRP = -35.6, -15.0, 15.6
u_e = HUC + (ZR + 0.3 - ZL) / KH
wface(hb, H, "v", HV1, 1, [(LU0, ZL), (u_e, ZL), (RP1, zroof(RP1) + 0.3), (RP1, ZRP), (RP0, ZRP), (RP0, zroof(RP0) + 0.3),
                           (LU0, zroof(LU0) + 0.3)], 0.0, WALL, concave=True)
wface(hb, H, "v", HV1 - 0.3, -1, [(RP0, zroof(RP0)), (HUC, ZR), (RP1, zroof(RP1)), (RP1, ZRP), (RP0, ZRP)], 0.0, WALL, concave=True)
fbox(hb, H, RP0, RP1, HV1 - 0.3, HV1, ZRP - 0.01, ZRP + 0.2, TRIM, sides=(False, True, True, True))
for uu in (RP0, RP1):
    hb.quad(H.p(uu, HV1 - 0.3, zroof(uu)), H.p(uu, HV1, zroof(uu)), H.p(uu, HV1, ZRP), H.p(uu, HV1 - 0.3, ZRP), WALL)

# ------------------------------------------------------------------ the annex at the south-west corner
AU0, AU1, AV0, AV1, ZA = -48.77, -38.35, -81.0, WV0, 11.7
fbox(hb, H, AU0, AU1, AV0, AV1, ZB, ZA, WALL, top=False, sides=(True, True, False, True))
hr.polygon(rect(H, AU0, AU1, AV0, AV1), ZA - 0.4, SLAB)
fbox(hb, H, AU0, AU1, AV0, AV0 + 0.25, ZA - 0.4, ZA + 0.05, TRIM, sides=(False, False, True, False))
fbox(hb, H, AU0, AU0 + 2.4, AV0, AV0 + 2.6, ZA, 13.5, WALL)                 # the raised corner
for k, vc in enumerate((-64.6, -68.8, -73.0, -77.2)):
    for j, z in enumerate((1.1, 4.8, 8.5)):
        if k == 2 and j == 0:
            win(hg, hb, H, "u", AU0, -1, vc, 0.0, 1.6, 2.4, mat=DARK, surround=LIME, sw=0.35)
            continue
        win(hg, hb, H, "u", AU0, -1, vc, z, 1.3, 1.5, surround=LIME if k == 1 and j > 0 else None)
for uc in (-46.0, -43.5, -41.0):
    for z in (1.1, 4.8, 8.5):
        win(hg, hb, H, "v", AV0, -1, uc, z, 1.3, 1.5)
for vc in (-75.0, -79.0):
    for z in (1.1, 4.8, 8.5):
        win(hg, hb, H, "u", AU1, 1, vc, z, 1.3, 1.5)
# the one-storey block beside it
fbox(hb, H, AU1, -33.55, -79.75, HV0, ZB, 4.5, WALL, top=False, sides=(True, True, False, False))
hr.polygon(rect(H, AU1, -33.55, -79.75, HV0), 4.5, SLAB)
wrect(hb, H, "v", -79.75, -1, -36.9, -35.0, 0.0, 2.4, 0.04, DOOR)

# ------------------------------------------------------------------ the extension: a steel shed on a rendered base
X = Frame((22.32, -73.38), (18.87, 6.74))
XU, XV, ZX, ZXR = 20.1, 53.6, 11.0, 11.9
xb = A.Builder("ground-midict-extension")
for axis, at, out, s0, s1 in (("v", XV, 1, 0.0, XU), ("v", 0.0, -1, 0.0, XU), ("u", XU, 1, 0.0, XV)):
    wrect(xb, X, axis, at, out, s0, s1, ZB, 4.0, 0.0, WALL)
    wrect(xb, X, axis, at, out, s0, s1, 4.0, 4.4, 0.0, BAND)
    wrect(xb, X, axis, at, out, s0, s1, 4.4, ZX, 0.0, CLAD)
    n = max(1, int((s1 - s0) / 4.4))
    for k in range(n):
        sc = s0 + (s1 - s0) * (k + 0.5) / n
        wrect(hg, X, axis, at, out, sc - 1.6, sc + 1.6, 4.55, 5.55, 0.05, GLASS)
    for k in range(max(1, int((s1 - s0) / 12))):                             # doors in the base
        sc = s0 + (s1 - s0) * (k + 0.5) / max(1, int((s1 - s0) / 12))
        wrect(xb, X, axis, at, out, sc - 1.0, sc + 1.0, 0.0, 2.6, 0.04, DOOR)
wrect(xb, X, "u", 0.0, -1, 0.0, XV, ZB, ZX, 0.0, CLAD)
for vv, out in ((0.0, -1), (XV, 1)):
    wface(xb, X, "v", vv, out, [(0.0, ZX), (XU, ZX), (XU / 2, ZXR)], 0.0, CLAD)
kx = (ZXR - ZX) / (XU / 2)
for u0, u1 in ((-0.4, XU / 2), (XU / 2, XU + 0.4)):
    za, zb = (ZX - kx * 0.4, ZXR) if u0 < 0 else (ZXR, ZX - kx * 0.4)
    xb.quad(X.p(u0, -0.3, za), X.p(u1, -0.3, zb), X.p(u1, XV + 0.3, zb), X.p(u0, XV + 0.3, za), XROOF)
for uu in (-0.4, XU + 0.4):
    xb.quad(X.p(uu, -0.3, ZX - kx * 0.4 - 0.3), X.p(uu, XV + 0.3, ZX - kx * 0.4 - 0.3), X.p(uu, XV + 0.3, ZX - kx * 0.4 + 0.05),
            X.p(uu, -0.3, ZX - kx * 0.4 + 0.05), FASCIA)
xb.done()

# ------------------------------------------------------------------ the generator shed and the "Wisdom" wall
sb = A.Builder("ground-midict-shed")
SU0, SU1, SV0, SV1 = -43.5, -4.2, -90.0, -82.2
for k in range(7):
    uu = SU0 + 0.2 + (SU1 - SU0 - 0.4) * k / 6
    for vv in (SV0 + 0.2, SV1 - 0.2):
        fbox(sb, H, uu - 0.12, uu + 0.12, vv - 0.12, vv + 0.12, 0.0, 3.6, STEEL)
sb.hip_roof(rect(H, SU0, SU1, SV0, SV1), 3.6, 1.3, 0.4, SROOF)
wrect(sb, H, "v", SV1 - 0.2, 1, SU0, SU1, 0.0, 2.2, 0.0, NET)
wrect(sb, H, "u", SU0 + 0.2, -1, SV0, SV1, 0.0, 2.2, 0.0, NET)
for k in range(5):
    uc = SU0 + 4.0 + 7.5 * k
    fbox(sb, H, uc - 1.6, uc + 1.6, -86.8, -85.4, 0.0, 1.9, GENSET)
fbox(sb, H, -52.75, -52.25, -86.5, -77.5, ZB, 3.2, STONE)                   # the "Wisdom" wall, its panel left blank
wrect(sb, H, "u", -52.75, -1, -84.6, -79.4, 0.9, 2.5, 0.04, TRIM)
for d in range(2):
    fbox(sb, H, -54.6 + 0.8 * d, -52.75, -86.5, -77.5, ZB, 0.18 * (d + 1), STONE)
sb.done()

# ================================================================================================ the Youth Block
# Frame Y: u along the block to the north-north-west from its south end, v across it (positive west); the porch's notch
# on the west face from OSM.
Y = Frame((6.375, -17.72), (-11.815, 40.85))
YL, YH, ZY1, ZY2, ZYR, ZYP = 42.52, 4.2, 4.0, 7.4, 10.4, 10.9
NU0, NU1, NV = 12.07, 24.88, 6.96
yb = A.Builder("ground-midiyb-walls")
yg = A.Builder("ground-midiyb-glass")
YREC = 2.7                                           # the ground floor's recessed west wall
for u0, u1 in ((0.0, NU0), (NU1, YL)):
    wrect(yb, Y, "v", YREC, 1, u0, u1, ZB, ZY1, 0.0, BRICK)
    yb.quad(Y.p(u0, YREC, ZY1), Y.p(u1, YREC, ZY1), Y.p(u1, YH, ZY1), Y.p(u0, YH, ZY1), SOFF)
for uu in (0.0, YL):
    yb.quad(Y.p(uu, YREC, ZB), Y.p(uu, YH, ZB), Y.p(uu, YH, ZY1), Y.p(uu, YREC, ZY1), WALL)
for uc in (0.5, 6.2, 11.6, 25.4, 31.0, 36.6, 42.0):
    fbox(yb, Y, uc - 0.25, uc + 0.25, YH - 0.5, YH, 0.0, ZY1, LIME, top=False)
for k, uc in enumerate((3.4, 9.0, 28.2, 33.8, 39.3)):                       # the ground floor's folding doors, glazing
    wrect(yg, Y, "v", YREC, 1, uc - 2.0, uc + 2.0, 0.0, 3.0, 0.05, GLASS if k % 2 else DOOR)
wrect(yb, Y, "v", YH, 1, 0.0, YL, ZY1, ZYP, 0.0, WALL)
for z in (ZY1, ZY2):
    for k in range(12):
        uc = 2.0 + 3.45 * k
        win(yg, yb, Y, "v", YH, 1, uc, z + 0.8, 1.0, 2.0, surround=LIME if z > 5 else None, sw=0.3)
wrect(yb, Y, "u", YL, 1, -YH, YH, ZB, ZYP, 0.0, WALL)                      # the north end: the big lime frame
wrect(yb, Y, "u", YL, 1, -2.7, 2.7, ZY1 + 0.3, ZYP - 0.5, 0.025, LIME)
for vc in (-1.25, 1.25):
    for z in (ZY1 + 0.9, ZY2 + 0.6):
        wrect(yg, Y, "u", YL, 1, vc - 0.85, vc + 0.85, z, z + 2.1, 0.05, GLASS)
wrect(yb, Y, "u", YL, 1, -YH, YH, 0.0, ZY1 - 0.3, 0.02, BRICK)
wrect(yb, Y, "v", -YH, -1, 0.0, YL, ZB, ZYP, 0.0, WALL)                    # the east face
for z in (0.9, ZY1 + 0.8, ZY2 + 0.8):
    for k in range(10):
        win(yg, yb, Y, "v", -YH, -1, 2.2 + 4.2 * k, z, 1.4, 1.6)
wrect(yb, Y, "u", 0.0, -1, -YH, YH, ZB, ZYP, 0.0, WALL)                    # the south end
for z in (0.9, ZY1 + 0.8, ZY2 + 0.8):
    win(yg, yb, Y, "u", 0.0, -1, 0.0, z, 1.2, 1.6)
yr = A.Builder("ground-midiyb-roof")
yr.polygon(rect(Y, 0.0, YL, -YH, YH), ZYR, SLAB)
for u0, u1 in ((0.3, 16.0), (24.5, YL - 0.3)):
    yr.hip_roof(rect(Y, u0, u1, -YH + 0.3, YH - 0.3), ZYR, 0.45, 0.0, GROOF)
for uc in (18.2, 20.2, 22.2):                                               # the water tanks on the flat middle
    x, y = Y.xy(uc, -1.2)
    yr.lathe(x, y, [(0.75, ZYR, TANK), (0.75, ZYR + 1.5, TANK), (0.5, ZYR + 1.75, TANK), (0.0, ZYR + 1.8, TANK)], seg=8)
yr.done()
# the porch in the notch: a flat lime box, and the curved gable over the door with its green roof behind
fbox(yb, Y, 18.0, NU1, YH, NV, ZB, 4.0, LIME)
for uc in (19.6, 23.2):
    wrect(yg, Y, "v", NV, 1, uc - 1.0, uc + 1.0, 1.2, 2.7, 0.05, DARK)
GC, GW = (NU0 + 18.0) / 2, (18.0 - NU0) / 2
GABLE = [(-GW, 4.0), (-GW, 4.6), (-2.35, 4.75), (-1.85, 5.1), (-1.45, 5.7), (-0.55, 6.55), (0.55, 6.55), (1.45, 5.7),
         (1.85, 5.1), (2.35, 4.75), (GW, 4.6), (GW, 4.0)]
wface(yb, Y, "v", NV, 1, [(GC + s, z) for s, z in [(-GW, ZB)] + GABLE + [(GW, ZB)]], 0.0, LIME, concave=True)
wrect(yb, Y, "u", NU0, -1, YH, NV, ZB, 4.6, 0.0, LIME)
wrect(yb, Y, "v", NV, 1, GC - 0.8, GC + 0.8, 0.0, 2.6, 0.04, DOOR)
wrect(yg, Y, "v", NV, 1, GC - 0.3, GC + 0.3, 5.0, 5.9, 0.05, GLASS)
for a, c in ((NU0 - 0.15, GC), (GC, 18.15)):
    za, zc = (4.1, 6.15) if a < GC else (6.15, 4.1)
    yb.quad(Y.p(a, YH, za), Y.p(c, YH, zc), Y.p(c, NV - 0.15, zc), Y.p(a, NV - 0.15, za), GROOF)
yb.done()
yg.done()

# the one-storey hall north of the Youth Block (on the 2026 satellite, not in OSM): a teal hip roof, a lower link
G = Frame((1.8, 34.5), (-0.2904, 0.9569))
gnb = A.Builder("ground-midign-walls")
fbox(gnb, G, -3.0, 11.0, -6.0, 6.0, ZB, 4.6, WALL, top=False)
gnb.hip_roof(rect(G, -3.0, 11.0, -6.0, 6.0), 4.6, 2.0, 0.6, TROOF, fascia=FASCIA)
fbox(gnb, G, -11.0, -3.0, -4.5, 5.0, ZB, 3.6, WALL, top=False)
gnb.polygon(rect(G, -11.0, -3.0, -4.5, 5.0), 3.6, SLAB)
for axis, at, out, s0, s1 in (("v", 6.0, 1, -3.0, 11.0), ("v", -6.0, -1, -3.0, 11.0)):
    for k in range(4):
        win(gnb, gnb, G, axis, at, out, s0 + 1.75 + 3.5 * k, 1.0, 1.5, 1.5)
win(gnb, gnb, G, "u", 11.0, 1, -2.0, 0.0, 1.8, 2.4, mat=DOOR)
win(gnb, gnb, G, "u", 11.0, 1, 2.5, 1.0, 1.5, 1.5)
gnb.done()

# ================================================================================================ the Children's Block
# Frame C: u along the block to the east-north-east from its middle, v across it (positive north). Four storeys; the
# top one cantilevered over the north face; galleries behind solid parapets on the south face.
C = Frame((-56.95, 29.18), (52.89, 13.32))
L2, D2 = 27.27, 4.665
ZC = [0.0, 3.3, 6.6, 9.9]
ZCR, ZCP = 13.1, 13.6
NB = D2 - 1.2                                        # the lower floors' north face
SB = -D2 + 2.0                                       # the galleries' back wall
END = 4.0                                            # the solid lime ends of the south face
cb = A.Builder("ground-midicb-walls")
cg = A.Builder("ground-midicb-glass")
# north face
wrect(cb, C, "v", NB, 1, -L2, L2, ZB, ZC[3], 0.0, PINK)
wrect(cb, C, "v", D2, 1, -L2, L2, ZC[3], ZCP, 0.0, PINK)
cb.quad(C.p(-L2, NB, ZC[3]), C.p(L2, NB, ZC[3]), C.p(L2, D2, ZC[3]), C.p(-L2, D2, ZC[3]), SOFF)
TOWERS_N = (-3.2, 19.8)
for uc in TOWERS_N:
    arc_tower(cb, C, "v", NB, 1, uc, 1.75, 1.75, ZB, ZC[3], LIME, seg=6, top=False)
for z in ZC[:3]:
    for k in range(10):
        uc = -L2 + 2.7 + 5.4 * k
        if any(abs(uc - t) < 2.6 for t in TOWERS_N):
            continue
        for du in (-0.75, 0.75):
            win(cg, cb, C, "v", NB, 1, uc + du, z + 0.9, 1.2, 1.5)
for k in range(8):
    uc = -L2 + 3.4 + 6.8 * k
    wrect(cb, C, "v", D2, 1, uc - 1.8, uc + 1.8, ZC[3] + 0.55, ZC[3] + 2.85, 0.025, LIME)
    for du in (-0.8, 0.8):
        wrect(cg, C, "v", D2, 1, uc + du - 0.6, uc + du + 0.6, ZC[3] + 0.85, ZC[3] + 2.55, 0.05, GLASS)
# south face: lime ends, the galleries between them, the top floor's wall, the tower in the middle
for u0, u1 in ((-L2, -L2 + END), (L2 - END, L2)):
    wrect(cb, C, "v", -D2, -1, u0, u1, ZB, ZCP + 0.3, 0.0, LIME)
    fbox(cb, C, u0, u1, -D2, NB, ZCP, ZCP + 0.3, LIME, sides=(False, False, True, True) if u0 < 0 else (False, True, True, False))
GU0, GU1 = -L2 + END, L2 - END
wrect(cb, C, "v", SB, -1, GU0, GU1, ZB, ZC[3], 0.0, PINK)
for uu in (GU0, GU1):
    cb.quad(C.p(uu, -D2, ZB), C.p(uu, SB, ZB), C.p(uu, SB, ZC[3]), C.p(uu, -D2, ZC[3]), PINK)
for z in (ZC[1], ZC[2]):
    wrect(cb, C, "v", -D2, -1, GU0, GU1, z - 0.25, z + 1.05, 0.0, PINK)                 # the parapets
    cb.quad(C.p(GU0, -D2, z + 1.05), C.p(GU1, -D2, z + 1.05), C.p(GU1, -D2 + 0.2, z + 1.05), C.p(GU0, -D2 + 0.2, z + 1.05), TRIM)
for z in (ZC[1], ZC[2], ZC[3]):
    cb.quad(C.p(GU0, -D2, z - 0.25), C.p(GU1, -D2, z - 0.25), C.p(GU1, SB, z - 0.25), C.p(GU0, SB, z - 0.25), SOFF)
wrect(cb, C, "v", -D2, -1, GU0, GU1, ZC[3] - 0.25, ZCP, 0.0, PINK)
for k in range(8):
    uc = GU0 + (GU1 - GU0) * k / 7
    fbox(cb, C, uc - 0.15, uc + 0.15, -D2 + 0.05, -D2 + 0.35, 0.0, ZC[3] - 0.25, PINK, top=False)
for z in ZC[:3]:
    for k in range(14):
        uc = GU0 + 1.65 + 3.3 * k
        if abs(uc) < 3.3:
            continue
        if z < 1 and k % 3 == 0:
            wrect(cb, C, "v", SB, -1, uc - 0.5, uc + 0.5, 0.0, 2.3, 0.04, DOOR)
        else:
            win(cg, cb, C, "v", SB, -1, uc, z + 0.9, 1.3, 1.5)
for k in range(7):
    uc = GU0 + 2.4 + 6.4 * k
    if abs(uc) < 3.5:
        continue
    wrect(cb, C, "v", -D2, -1, uc - 1.75, uc + 1.75, ZC[3] + 0.55, ZC[3] + 2.85, 0.025, LIME)
    for du in (-0.8, 0.8):
        wrect(cg, C, "v", -D2, -1, uc + du - 0.6, uc + du + 0.6, ZC[3] + 0.85, ZC[3] + 2.55, 0.05, GLASS)
for uc in (-19.0, 13.0):
    wbox(cb, C, "v", -D2, -1, uc - 0.3, uc + 0.3, 0.0, 0.25, 0.0, ZCP, LIME)
arc_tower(cb, C, "v", -D2, -1, 0.0, 2.9, 1.4, ZB, ZCP + 0.6, LIME, seg=6)
wrect(cg, C, "v", -D2, -1, -0.4, 0.4, ZC[3] + 0.6, ZCP - 0.6, 1.45, DARK)
# the ends: the top floor's cantilever in their outline; two columns of windows, one framed in lime
for uu, out in ((L2, 1), (-L2, -1)):
    wface(cb, C, "u", uu, out, [(-D2, ZB), (NB, ZB), (NB, ZC[3]), (D2, ZC[3]), (D2, ZCP), (-D2, ZCP)], 0.0, PINK, concave=True)
    wrect(cb, C, "u", uu, out, 0.6, 3.0, ZC[1] + 0.5, ZC[3] - 0.4, 0.025, LIME)
    for z in ZC:
        for vc, sw in ((1.8, 0.45), (-1.6, 0.45)):
            for dv in (-sw, sw):
                wrect(cg, C, "u", uu, out, vc + dv - 0.35, vc + dv + 0.35, z + 0.9, z + 2.4, 0.05, GLASS)
cr = A.Builder("ground-midicb-roof")
cr.polygon(rect(C, -L2, L2, -D2, D2), ZCR, SLAB)
cr.hip_roof(rect(C, -L2 + 0.4, L2 - 0.4, -D2 + 0.4, D2 - 0.4), ZCR, 0.45, 0.0, GROOF)
cr.done()
cb.done()
cg.done()

# ================================================================================================ the Body Temple
# Frame B: u along it to the south-east from its north-west end, v into it (north-east) from the face to the courts.
B = Frame((21.02, 207.41), (0.7747, -0.6322))
BL, BD, ZBE = 58.1, 12.0, 3.9
bt = A.Builder("ground-midibt-walls")
btg = A.Builder("ground-midibt-glass")
fbox(bt, B, 0.0, BL, 0.0, BD, ZB, ZBE, CREAM, top=False)
fbox(bt, B, 14.5, 44.2, BD, BD + 1.4, ZB, 3.5, CREAM, sides=(False, True, True, True), top=False)
bt.polygon(rect(B, 14.5, 44.2, BD, BD + 1.4), 3.5, BROOF)
bt.hip_roof(rect(B, 0.0, BL, 0.0, BD), ZBE, 2.9, 1.0, BROOF, fascia=FASCIA)
PC = 25.4                                            # the porch over the door, facing the courts
for k in range(16):
    uc = 1.8 + 3.6 * k
    if abs(uc - PC) < 4.0:
        continue
    win(btg, bt, B, "v", 0.0, -1, uc, 1.0, 1.5, 1.3, surround=BLUEF, sw=0.08)
for k in range(13):
    uc = 2.5 + 4.4 * k
    vv = BD + 1.4 if 14.5 < uc < 44.2 else BD
    win(btg, bt, B, "v", vv, 1, uc, 1.0, 1.5, 1.3, surround=BLUEF, sw=0.08)
for uu, out in ((0.0, -1), (BL, 1)):
    for vc in (3.5, 8.5):
        win(btg, bt, B, "u", uu, out, vc, 1.0, 1.5, 1.3, surround=BLUEF, sw=0.08)
wrect(bt, B, "v", 0.0, -1, PC - 1.0, PC + 1.0, 0.0, 2.5, 0.04, DOOR)
fbox(bt, B, PC - 3.3, PC + 3.3, -2.8, 0.0, 0.0, 0.3, KERB)
for uu in (PC - 3.0, PC + 3.0):
    fbox(bt, B, uu - 0.15, uu + 0.15, -2.6, -2.3, 0.3, 3.6, TRIM)
ZPA, ZPE = 6.2, 3.6
for a, c, za, zc in ((PC - 3.4, PC, ZPE, ZPA), (PC, PC + 3.4, ZPA, ZPE)):
    bt.quad(B.p(a, -2.9, za), B.p(c, -2.9, zc), B.p(c, 2.5, zc), B.p(a, 2.5, za), BROOF)
    bt.quad(B.p(a, -2.9, za - 0.3), B.p(c, -2.9, zc - 0.3), B.p(c, -2.9, zc + 0.05), B.p(a, -2.9, za + 0.05), VERGE)
wface(bt, B, "v", -2.75, -1, [(PC - 3.1, ZPE + 0.15), (PC + 3.1, ZPE + 0.15), (PC, ZPA - 0.25)], 0.0, TRIM)
bt.done()
btg.done()

# the courts before it: green acrylic, three blue courts, a low green wall, chain-link fencing, floodlights
K = Frame((-6.48, 175.66), (30.56, -24.43))
KL, KW = 56.7, 35.6
kb = A.Builder("drape_ibt-courts")
ground(kb, rect(K, 0.0, KL, 0.0, KW), COURTG, z=0.08, step=12.0)
for s0, s1 in ((2.5, 17.5), (20.5, 35.5), (40.0, 54.0)):
    ground(kb, rect(K, s0, s1, 4.0, 31.6), COURT, z=0.11, step=12.0)
    for w0, w1 in ((4.0, 4.12), (31.48, 31.6), (17.74, 17.86)):
        ground(kb, rect(K, s0, s1, w0, w1), LINE, z=0.13, step=40.0)
    for s in (s0, s1 - 0.12):
        ground(kb, rect(K, s, s + 0.12, 4.0, 31.6), LINE, z=0.13, step=40.0)
EDGES = [((0.0, 0.0), (KL, 0.0)), ((KL, 0.0), (KL, KW)), ((KL, KW), (0.0, KW)), ((0.0, KW), (0.0, 0.0))]
for (a, c) in EDGES:
    pa, pc = K.xy(*a), K.xy(*c)
    fr, l = A.frame_of(pa, pc)
    kb.obox(fr, 0.0, l, -0.12, 0.12, -0.5, 1.15, CWALL)
for s in (3.0, 35.0, 53.0):                                                  # the floodlight poles, 8.5 m
    for w in (-0.6, KW + 0.6):
        x, y = K.xy(s, w)
        kb.box(x - 0.12, y - 0.12, -0.5, x + 0.12, y + 0.12, 8.5, STEEL)
        fr, _ = A.frame_of(K.xy(s - 1.0, w), K.xy(s + 1.0, w))
        kb.obox(fr, 0.4, 1.6, -0.25, 0.25, 8.5, 9.1, STEEL, skip_bottom=False)
for s0, s1 in ((2.5, 17.5), (20.5, 35.5)):                                  # the basketball posts and boards
    for w in (4.0 - 1.2, 31.6 + 1.2):
        x, y = K.xy((s0 + s1) / 2, w)
        kb.box(x - 0.08, y - 0.08, 0.0, x + 0.08, y + 0.08, 3.4, STEEL)
        fr, _ = A.frame_of(K.xy(s0, w), K.xy(s1, w))
        sm = (s1 - s0) / 2
        kb.obox(fr, sm - 0.9, sm + 0.9, -0.03, 0.03, 2.9, 3.95, LINE)
kb.done()

# ================================================================================================ the compound
# The brick wall with piers round the compound (Google 2026 at zoom 20: its line along the forecourt's north side, the
# Odaw, the south and east sides), the gate on ICGC Drive, the footbridge's gate on the Odaw
WALLRING = [(-90.5, 34.0), (4.0, 56.5), (48.4, -87.9), (-70.0, -128.0), (-102.9, -66.2), (-99.5, -33.4), (-93.6, 11.3)]
# the gate (the 2016 panorama outside it): from the west, a pier, the drive's 4.6 m opening with the red sliding gate
# half across it, a free pier, a 0.8 m wicket, a pier; along the north wall from its west end
G_W, G_V0, G_V1, G_F, G_E = 65.45, 65.8, 70.4, 70.75, 71.9
GATE, GATE_W = (-90.5 + 0.97278 * (G_W + G_E) / 2, 34.0 + 0.23162 * (G_W + G_E) / 2), G_E - G_W + 0.7
BRIDGE, BRIDGE_W = (-99.5, -33.4), 3.0
WH = 2.4
wl = A.Builder("drape_ict-walls")
for j in range(len(WALLRING)):
    p, q = WALLRING[j], WALLRING[(j + 1) % len(WALLRING)]
    fr, l = A.frame_of(p, q)
    o, t, nn = fr
    cuts = []
    for pt, w in ((GATE, GATE_W), (BRIDGE, BRIDGE_W)):
        s = (pt[0] - o[0]) * t[0] + (pt[1] - o[1]) * t[1]
        off = abs((pt[0] - o[0]) * nn[0] + (pt[1] - o[1]) * nn[1])
        if off < 1.5 and -w / 2 < s < l + w / 2:
            cuts.append((s - w / 2, s + w / 2))
    spans, s0 = [], 0.0
    for a, c in sorted(cuts):
        if a > s0:
            spans.append((s0, a))
        s0 = max(s0, c)
    if s0 < l:
        spans.append((s0, l))
    step = 3.6 if j == 0 else 4.6
    for a, c in spans:
        if c - a < 0.3:
            continue
        wl.obox(fr, a, c, -0.12, 0.12, -0.6, WH, BRICK)
        npier = max(1, int(round((c - a) / step)))
        for m in range(npier + 1):
            s = a + m * (c - a) / npier
            if j == 0:                                   # along ICGC Drive: piers with terracotta caps
                wl.obox(fr, s - 0.25, s + 0.25, -0.25, 0.25, -0.6, WH + 0.25, BRICK)
                wl.obox(fr, s - 0.3, s + 0.3, -0.3, 0.3, WH + 0.25, WH + 0.4, CAP)
            else:
                wl.obox(fr, s - 0.22, s + 0.22, -0.22, 0.22, -0.6, WH + 0.2, BRICK)
    if j == 0:
        for s, w in ((G_W, 0.35), (G_E, 0.35), ((G_V1 + G_F) / 2, 0.18)):
            wl.obox(fr, s - w, s + w, -w, w, -0.6, 2.9, BRICK)
            wl.obox(fr, s - w - 0.07, s + w + 0.07, -w - 0.07, w + 0.07, 2.9, 3.05, CAP)
        # the red sliding gate, half across the opening as in 2016: a plate below, bars above, a top rail
        r0, r1 = G_V0 + 0.3, G_V0 + 3.1
        wl.obox(fr, r0, r1, 0.25, 0.31, 0.08, 1.2, RED)
        for m in range(16):
            s = r0 + (r1 - r0) * m / 15
            wl.obox(fr, s - 0.025, s + 0.025, 0.26, 0.3, 1.2, 1.95, RED)
        wl.obox(fr, r0, r1, 0.24, 0.32, 1.9, 2.0, RED)
        # the steel grating across the drive and the wicket outside the gate (a drain)
        wl.obox(fr, G_V0, G_F + 0.8, -1.3, -0.6, -0.1, 0.04, STEEL)
wl.done()

# ------------------------------------------------------------------ the grounds
gd = A.Builder("drape_ict-grounds")
ground(gd, WALLRING, GRAVEL, z=0.04, step=16.0)                             # compacted earth and gravel inside the wall
CAR = [(-93.0, 11.5), (-82.5, 16.5), (-30.5, 29.5), (-30.5, -10.0), (-44.5, -31.5), (-98.6, -30.5)]
ground(gd, CAR, ASPH, z=0.07, step=14.0)
FORE = [(-31.5, 47.4), (-10.0, 52.6), (-7.0, 44.0), (-9.42, 21.98), (-4.48, 5.04), (-7.24, 4.24), (-3.65, -8.04),
        (-1.09, -7.31), (2.29, -18.89), (H.xy(-7.07, -17.1)), H.xy(TU1, -17.1), H.xy(WU0, WV1), (-44.5, -31.5), (-30.5, -10.0),
        (-30.5, 29.5)]
ground(gd, FORE, PAVE, z=0.09, step=12.0)
LAWN_W = [(-79.0, -43.5), (-52.0, -40.5), (-47.9, -37.0), (-33.6, -75.0), (-45.6, -84.8), (-63.5, -89.3)]
SOUTH = [(-88.0, -30.5), (-44.5, -31.5), H.xy(WU0, WV1), H.xy(WU0, WV0), H.xy(AU0, WV0), H.xy(AU0, AV0),
         H.xy(SU0, SV0 - 0.5), (-10.5, -106.8), (-60.0, -123.5), (-97.0, -72.0)]
ground(gd, SOUTH, PAVE, z=0.08, step=12.0)
ground(gd, LAWN_W, LAWN, z=0.11, step=10.0)
ground(gd, [(-37.0, 0.0), (-30.5, 1.7), (-30.5, -5.0), (-37.0, -6.6)], LAWN, z=0.12, step=10.0)   # the car park's lawn
RB = (-34.9, -92.3)                                  # the fountain roundabout
disc(gd, RB[0], RB[1], 6.0, 0.16, KERB, n=24, r_in=5.6)
disc(gd, RB[0], RB[1], 5.6, 0.14, LAWN, n=24, r_in=2.4)
gd.done()
fb = A.Builder("ground-midirb-fountain")
fb.lathe(RB[0], RB[1], [(2.4, 0.0, STONE), (2.4, 0.5, STONE), (2.0, 0.5, STONE), (2.0, 0.35, WATER), (0.0, 0.35, WATER)], seg=16)
fb.lathe(RB[0], RB[1], [(0.35, 0.3, STONE), (0.3, 1.1, STONE), (0.0, 1.15, STONE)], seg=8)
fb.done()
hb.done()
hg.done()
hr.done()

# ------------------------------------------------------------------ planting (the game's vegetation)
# the rain trees on the west lawn (the 2017 photo, the satellite's canopy), the two trees on the paving north of it, the
# trees by the south-west corner, palms by the portico, shrubs along the north wall and the Youth Block's east side
for vc in (-25.0, -33.0, -41.0, -49.0, -57.0):
    plants.append(("tree", *H.xy(-62.5, vc), 1.35))
for vc in (-38.0, -52.0, -66.0):
    plants.append(("tree", *H.xy(-73.0, vc), 1.1))
for x, y, s in ((-80.5, -37.1, 0.8), (-71.6, -39.4, 0.8), (-68.0, -103.0, 1.0), (-76.0, -97.0, 0.8), (-40.0, -2.5, 0.5)):
    plants.append(("tree", x, y, s))
for uc in (-29.6, -17.9):
    plants.append(("palm", *H.xy(uc, -15.6), 0.5))
plants.append(("palm", *H.xy(-8.8, -15.8), 0.45))
plants.append(("small", *H.xy(-38.8, -15.2), 0.6))
for k in range(11):
    x = -84.0 + 5.0 * k
    plants.append(("shrub", x, 35.2 + 0.2399 * (x + 90.5) - 2.6, 0.6))
for k in range(6):
    plants.append(("shrub", *Y.xy(4.0 + 7.0 * k, -6.2), 0.55))
A.write_plants(LID, S, plants)
A.export(LID)
