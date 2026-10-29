"""Kempinski Hotel Gold Coast City (Page, with Looney & Associates and MESA; opened 1 Nov 2015), Gamel Abdul Nasser Avenue,
Ridge, and The Galleria beside it to the south: the hotel's L of room wings round its courtyard, the lobby under a green
roof, the pool deck, the restaurant block at the south-east corner, the east block with its canopy, the porte-cochere and
forecourt; the Galleria's shopping block across the hotel's south road.

References (looked at only; docs/hero/landmarks/kempinski.md): Commons "Kempinski Hotel in Accra.jpg", "... 2.jpg" and
"Kempinsky Hotel in Accra 4.jpg" (daSupremo, 22 Aug 2023, CC BY-SA 4.0); Street View on Gamel Abdul Nasser Avenue (Google,
Aug 2024) and visitors' photospheres on the forecourt and the south and east drives (Oct 2016, Jun 2018, Oct 2019); the
hotel's own photographs (the courtyard, the pool deck, the forecourt at night, the south-east corner at dusk); the
satellite (Esri, Google 2026).

Sizes. The plan is OSM's (ways 601291993, the room wings; 601291983, the porte-cochere, the south-east and east blocks;
601291991, the Galleria; 909666780, the pool), which Google's 2026 imagery agrees with once its lean is taken out (it is
oblique from the south-south-east: the wings' roofs stand ~12 m north-west of their feet). Heights from the Street View on
the avenue (the camera's focal length fitted so the west face's roof line is level across the picture: 28.6-29.8 m over
the road in four columns), so six room floors of 3.15 m over a 9.6 m podium storey; the pool deck at the first room floor
(the gym opens on it); the porte-cochere, the green roof and the south-east block scaled from the hotel's photographs
against those; the Galleria from a pedestrian beside its north-west corner (its bands at ~4.2, 8.2 and 12.6 m, the sign
box ~18 m), which its lean in the satellite agrees with.

- The room wings: the west wing along the avenue and the north wing, ~22 m deep, meeting at 102 deg. Their outer faces are
  bays of a 9.6 m module: glass curtain bays standing 0.35 m out, recessed balcony bays of two rooms (brown timber louvre
  panels, white slab edges, glass balustrades), stone bays and stone bookends with punched windows; the courtyard faces are
  rooms behind white slab edges with glass balustrades and sliding timber louvre shutters, a glass curtain at the north
  wing's east end, a colonnade at the garden with timber slat bands. Cream stone tiles; a thin white roof slab overhanging
  1.2 m; plant rooms on the roof.
- The courtyard: the garden at ground level (lawns, paving), the lobby's green roof with stepped lawns south of it, the pool
  deck east of it at the first room floor (the pool, a timber pergola over the pool bar), the deck's edge a colonnade below
  and a glass balustrade above.
- The porte-cochere: a 38 x 12 m flat slab (cream fascia, dark soffit) on eight square stone columns before the lobby's
  glass, timber slats over the doors; the round fountain on the forecourt.
- The south-east block: a cream stone box with tall windows and slot windows, a glazed restaurant storey on top (two tiers)
  under a roof slab overhanging 2 m; on a terrace with a glass balustrade along the south and east.
- The east block (the conference entrance) under a canopy on stone columns, three flagpoles before it (the game's flags).
- The Galleria: a 98 x 50 m block of grey travertine-like stone with charcoal bands at its floors, shopfronts along the road,
  a cream tiled box with louvred vents at the north-west corner under the sign box, a dark box at the south-west corner,
  cream bays along the west face and the east end, a membrane roof with skylight strips and plant enclosures.
- Planting (palms along the avenue and the south road, the garden's trees and palms, the beds) goes to the game's
  vegetation, the hedge along the Galleria to its hedges, the flags to its flag asset. Signs and logos are left out.

Ground: the site's ground is graded in the terrain (blender/sites/kempinski-ground.json, laid in by the roads stage):
the hotel's floor, courtyard, forecourt and east entrance level at 17.0 m, the Galleria's at 16.4 m, the south road
falling from the forecourt (16.7) to the Galleria's east end (16.05), blended back into the land at the avenue and the
neighbours. The hotel stands at the anchor's ground (the pad's level), the Galleria 0.6 m lower; the walls run 2 m under
the floors; the forecourt, the fountain and the courtyard garden are draped on the graded ground.

Guessed: the north face's bays east of its first stone bay (not seen from any street), the south and east faces of the
Galleria (plain), the south-east block's north face, the canopy's column spacing, the lobby's floor plan behind its glass.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("kempinski")

# ------------------------------------------------------------------------------------------------ levels
ZB = -2.0                            # walls run this far under the floor (the ground is graded: blender/sites/kempinski-ground.json)
HOTEL, GALL = 17.0, 16.4             # the graded ground (the game's metres): the hotel's floor and forecourt, the Galleria's floor
ZD = 9.6                             # the podium storey's top: the pool deck, the first room floor
FL = 3.15                            # a room floor
NF = 6                               # room floors
ZR = ZD + NF * FL                    # the roof (28.5)
ZRT = ZR + 0.6                       # the roof slab's top

# ------------------------------------------------------------------------------------------------ looks
STONE = A.op("stone", "#ddd3c3", rough=0.7, wear=0.2)          # the cream stone tiles
STONE2 = A.op("stone", "#d3c8b6", rough=0.7, wear=0.25)        # the podium's, a little darker
WHITE = A.op("concrete", "#eeece6", rough=0.6, wear=0.15)        # slab edges, the roof slab
ROOF = A.op("concrete", "#9c9890", rough=0.9, wear=0.35)         # the wings' flat roofs
METAL = A.op("metal", "#a9b1b5", rough=0.4, metal=0.6)          # curtain wall mullions and caps
DARKM = A.op("metal", "#3c4144", rough=0.45, metal=0.5)         # shopfront frames, rooftop enclosures
LOUVRE = A.op("louvre", "#7a4b33", rough=0.7, wear=0.15)        # the timber louvre panels and shutters
SOFFIT = A.op("render", "#2f3233", rough=0.8)                   # the canopies' dark soffits
PAVE = A.op("stone", "#cbc3b5", rough=0.85, wear=0.3)            # the pool deck, paths
FORE = A.op("stone", "#9d9a95", rough=0.85, wear=0.35)           # the forecourt's grey setts
GRANITE = A.op("stone", "#c4b9ac", rough=0.6, wear=0.2)          # the fountain's rim, the pool's coping
WATER = A.op("tile", "#3f93ad", rough=0.08)                      # the pool and the fountain: water over pale tiles
POOLT = A.op("tile", "#8fc3cf", rough=0.3)
LAWN = A.op("lawn", "#6e8c45")
SOIL = A.op("render", "#5f4a35", rough=0.95)
TURF = A.op("turf", "#4f7a34", rough=0.95)                       # planters' planting
WOOD = A.op("wood", "#6e4a33", rough=0.7)                        # the pergola
GL = A.gl("#6d8591", 0.55, rooms=True)                           # curtain glass, room windows
GL_LOB = A.gl("#4e5a5e", 0.45, rooms=True)                       # the lobby, the restaurants, shopfronts
GL_DK = A.gl("#3a4448", 0.4)                                     # small windows in stone
CLEAR = A.clear("#d3e8dc", 0.16)                                 # glass balustrades
SKY = A.gl("#8fa3ad", 0.5)                                       # the Galleria's skylights
# the Galleria
GSTONE = A.op("stone", "#aaa59b", rough=0.75, wear=0.25)         # grey travertine-like stone, horizontal grain
GCREAM = A.op("stone", "#d6cfc2", rough=0.7, wear=0.2)           # the cream tiled boxes
GDARK = A.op("stone", "#6d6c68", rough=0.7, wear=0.2)            # the dark south-west box, the recessed base
BAND = A.op("render", "#2a2e30", rough=0.6)                      # the charcoal bands
GVENT = A.op("louvre", "#8d8b86", rough=0.5, metal=0.3)          # louvred vents
MEMB = A.op("render", "#6f716b", rough=0.9, wear=0.3)            # the roof membrane
PLANT = A.op("ribbed", "#8e9294", rough=0.5, metal=0.4, wear=0.2)


class Frame:
    """A face's frame: s along it from `o` (unit `t`), d out from it (unit `n`), z up."""

    def __init__(self, o, t, n):
        lt = math.hypot(*t)
        self.o, self.t = o, (t[0] / lt, t[1] / lt)
        ln = math.hypot(*n)
        self.n = (n[0] / ln, n[1] / ln)

    def p(self, s, d, z):
        return (self.o[0] + self.t[0] * s + self.n[0] * d, self.o[1] + self.t[1] * s + self.n[1] * d, z)


def towards(b, pts, nx, ny, nz, mat):
    """A face, its winding turned so its normal points along (nx, ny, nz)."""
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts[0], pts[1], pts[2]
    ux, uy, uz = bx - ax, by - ay, bz - az
    vx, vy, vz = cx - ax, cy - ay, cz - az
    n = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    if n[0] * nx + n[1] * ny + n[2] * nz < 0:
        pts = pts[::-1]
    b.face(pts, mat)


def wq(b, F, s0, s1, d, z0, z1, mat, out=1):
    """A vertical quad along the face at d, facing out (out=-1: in)."""
    towards(b, [F.p(s0, d, z0), F.p(s1, d, z0), F.p(s1, d, z1), F.p(s0, d, z1)], F.n[0] * out, F.n[1] * out, 0, mat)


def cq(b, F, s, d0, d1, z0, z1, mat, side=1):
    """A vertical quad across the face at s (a reveal, a return), facing along +t (side=1) or -t."""
    towards(b, [F.p(s, d0, z0), F.p(s, d1, z0), F.p(s, d1, z1), F.p(s, d0, z1)], F.t[0] * side, F.t[1] * side, 0, mat)


def hq(b, F, s0, s1, d0, d1, z, mat, up=1):
    """A horizontal quad, facing up (up=-1: down)."""
    towards(b, [F.p(s0, d0, z), F.p(s1, d0, z), F.p(s1, d1, z), F.p(s0, d1, z)], 0, 0, up, mat)


def fbox(b, F, s0, s1, d0, d1, z0, z1, mat, top=True, bottom=False, ends=True, back=False):
    """A box in the frame: its front (at d1), ends, top; its back (at d0) and bottom when asked."""
    wq(b, F, s0, s1, d1, z0, z1, mat)
    if back:
        wq(b, F, s0, s1, d0, z0, z1, mat, out=-1)
    if ends:
        cq(b, F, s0, d0, d1, z0, z1, mat, side=-1)
        cq(b, F, s1, d0, d1, z0, z1, mat, side=1)
    if top:
        hq(b, F, s0, s1, d0, d1, z1, mat)
    if bottom:
        hq(b, F, s0, s1, d0, d1, z0, mat, up=-1)


def hpoly(b, ring, z, mat, down=False):
    """A horizontal polygon (any winding), triangulated, facing up (or down)."""
    r = A.ccw(ring)
    if down:
        b.polygon_z(r, lambda p: z, mat, up=False)
    else:
        b.polygon(r, z, mat)


def wall(b, a, c, z0, z1, mat, out):
    """A vertical quad from a to c (site points), facing `out` (a 2D vector)."""
    towards(b, [(a[0], a[1], z0), (c[0], c[1], z0), (c[0], c[1], z1), (a[0], a[1], z1)], out[0], out[1], 0, mat)


def hsh(k):
    """A repeatable pseudo-random number in [0, 1) for an integer."""
    return ((k * 2654435761) % 4294967296) / 4294967296.0


# the hotel stands at the anchor's ground, which the graded pad holds at its floor (HOTEL); ground surfaces are draped
ob = A.Builder("kemp-walls")
gb = A.Builder("kemp-glass")
cb = A.Builder("kemp-clear")
db = A.Builder("drape_kemp-grounds")
plants, hedges, flags = [], [], []

# ================================================================================================ the room wings
# The L, counter-clockwise (OSM 601291993): the west wing's south end, its courtyard face, the north wing's courtyard
# face, its east end, its north face, the west wing's west face.
L_RING = [(-85.2, -7.3), (-64.1, -13.4), (-41.5, 62.9), (37.4, 54.4), (38.8, 77.1), (-57.9, 84.9)]
FW = Frame((-85.2, -7.3), (27.3, 92.2), (-92.2, 27.3))           # the west face, s from the south-west corner north
FN = Frame((-57.9, 84.9), (96.7, -7.8), (7.8, 96.7))             # the north face, s from the north-west corner east
FIW = Frame((-64.1, -13.4), (22.6, 76.3), (76.3, -22.6))         # the west wing's courtyard face, s north
FIN = Frame((-41.5, 62.9), (78.9, -8.5), (-8.5, -78.9))          # the north wing's courtyard face, s east
FSE = Frame((-85.2, -7.3), (21.1, -6.1), (-6.1, -21.1))          # the west wing's south end, s east
FEE = Frame((37.4, 54.4), (1.4, 22.7), (22.7, -1.4))             # the north wing's east end, s north
LW, LN, LIW, LIN, LSE, LEE = 96.16, 97.01, 79.65, 79.36, 21.96, 22.74
ZF = [ZD + FL * k for k in range(NF + 1)]                        # the room floors' levels, and the roof's


def podium_out(F, s0, s1, every=4.8, win=(1.5, 2.2, 7.4)):
    """The podium storey on an outer face: stone to the deck level, tall windows, the band on top."""
    wq(ob, F, s0, s1, 0.0, ZB, ZD - 0.4, STONE2)
    n = int((s1 - s0) / every)
    for k in range(n):
        m = s0 + (s1 - s0) * (k + 0.5) / n
        wq(gb, F, m - win[0] / 2, m + win[0] / 2, 0.04, win[1], win[2], GL_DK)
    fbox(ob, F, s0, s1, -0.3, 0.3, ZD - 0.4, ZD + 0.05, WHITE, bottom=True, ends=False)


def glass_bay(F, s0, s1, z0=ZD, z1=ZR, out=0.35, mod=1.2):
    """A curtain wall standing `out` from the face: glass, mullions every `mod`, a transom at every floor, returns, a cap."""
    wq(gb, F, s0, s1, out, z0, z1, GL)
    cq(ob, F, s0, 0.0, out, z0, z1, METAL, side=-1)
    cq(ob, F, s1, 0.0, out, z0, z1, METAL, side=1)
    n = max(1, round((s1 - s0) / mod))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        wq(ob, F, s - 0.05, s + 0.05, out + 0.03, z0, z1, METAL)
    for z in ZF:
        if z0 - 0.01 <= z <= z1 + 0.01:
            wq(ob, F, s0, s1, out + 0.03, max(z0, z - 0.18), min(z1, z + 0.18), METAL)
    hq(ob, F, s0, s1, 0.0, out, z1, METAL)


def balcony_bay(F, s0, s1, back=1.6):
    """Two rooms' balconies recessed `back`: glass behind, brown louvre panels at the bay's ends and middle, white slab
    edges at every floor, glass balustrades, stone reveals."""
    wq(gb, F, s0, s1, -back, ZD, ZR, GL)
    m = (s0 + s1) / 2
    for a, c in ((s0, s0 + 1.1), (m - 0.55, m + 0.55), (s1 - 1.1, s1)):
        wq(ob, F, a, c, -back + 0.05, ZD, ZR, LOUVRE)
    cq(ob, F, s0, -back, 0.0, ZD, ZR, STONE, side=1)
    cq(ob, F, s1, -back, 0.0, ZD, ZR, STONE, side=-1)
    for k, z in enumerate(ZF[1:]):
        # the slab over each floor: its edge and underside (the top one is under the roof slab)
        wq(ob, F, s0, s1, 0.0, z - 0.32, z, WHITE)
        hq(ob, F, s0, s1, -back, 0.0, z - 0.32, WHITE, up=-1)
        hq(ob, F, s0, s1, -back, 0.0, z, WHITE)
    for z in ZF[:-1]:
        wq(cb, F, s0 + 0.05, s1 - 0.05, -0.08, z, z + 1.05, CLEAR)


def stone_bay(F, s0, s1, z0=ZD, z1=ZR, wins=0, ww=1.3, wh=2.1):
    """Stone, with `wins` punched windows a floor."""
    wq(ob, F, s0, s1, 0.0, z0, z1, STONE)
    if wins:
        for z in ZF[:-1]:
            for k in range(wins):
                c = s0 + (s1 - s0) * (k + 0.5) / wins
                wq(gb, F, c - ww / 2, c + ww / 2, 0.04, z + 0.55, z + 0.55 + wh, GL)


def outer_face(F, bays, L):
    podium_out(F, 0.0, L)
    for kind, s0, s1 in bays:
        if kind == "G":
            glass_bay(F, s0, s1)
        elif kind == "B":
            balcony_bay(F, s0, s1)
        elif kind == "P":
            stone_bay(F, s0, s1, wins=2)
        else:
            stone_bay(F, s0, s1)


# the west face, from the south-west corner (Street View, Aug 2024: glass, the logo's stone bay, then balcony and glass
# bays in turn, a stone pier, a wide glass bay and the stone bookend at the north end)
outer_face(FW, [("S", 0.0, 0.8), ("G", 0.8, 9.6), ("S", 9.6, 19.2), ("B", 19.2, 28.8), ("G", 28.8, 38.4), ("B", 38.4, 48.0),
                ("G", 48.0, 57.6), ("B", 57.6, 67.2), ("G", 67.2, 76.8), ("S", 76.8, 79.0), ("G", 79.0, 90.6),
                ("P", 90.6, LW)], LW)
# the north face, from the north-west corner (its west end seen from the avenue's north; the rest on the west face's
# rhythm)
outer_face(FN, [("S", 0.0, 2.0), ("G", 2.0, 20.0), ("P", 20.0, 29.6), ("B", 29.6, 39.2), ("G", 39.2, 48.8), ("B", 48.8, 58.4),
                ("G", 58.4, 68.0), ("B", 68.0, 77.6), ("G", 77.6, 87.2), ("P", 87.2, LN)], LN)

# the west wing's south end: stone with three columns of slot windows over the stone podium (Street View from the
# avenue's south, Aug 2024)
podium_out(FSE, 0.0, LSE, every=5.4)
stone_bay(FSE, 0.0, LSE)
for z in ZF[:-1]:
    for c in (4.5, 11.0, 17.5):
        wq(gb, FSE, c - 0.4, c + 0.4, 0.04, z + 0.4, z + 2.7, GL)
# the north wing's east end: stone with two columns of punched windows
podium_out(FEE, 0.0, LEE, every=5.6)
stone_bay(FEE, 0.0, LEE, wins=2, ww=1.5)


def colonnade(F, s0, s1, col=7.2):
    """The courtyard's ground storey: glass set back 2.5 m, square stone columns, timber slat bands at the openings' heads,
    stone over them to the deck level, the soffit."""
    wq(gb, F, s0, s1, -2.5, ZB, 5.3, GL_LOB)
    n = max(1, round((s1 - s0) / col))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        fbox(ob, F, max(s0, s - 0.45), min(s1, s + 0.45), -0.9, 0.0, ZB, 6.6, STONE2, top=False)
    wq(ob, F, s0, s1, -0.2, 5.3, 6.6, LOUVRE)
    wq(ob, F, s0, s1, 0.0, 6.6, ZD, STONE2)
    hq(ob, F, s0, s1, -2.5, 0.0, 6.6, STONE2, up=-1)
    hq(ob, F, s0, s1, -2.5, -0.2, 5.3, STONE2, up=-1)


def rooms_court(F, s0, s1, module=4.95, seed=0):
    """Room floors on a courtyard face: glass set back, white slab edges standing 0.9 m out with glass balustrades, and a
    sliding timber shutter a room, slid to one side or the other."""
    wq(gb, F, s0, s1, -0.35, ZD, ZR, GL)
    for z in ZF[1:]:
        fbox(ob, F, s0, s1, -0.35, 0.9, z - 0.24, z, STONE, top=True, bottom=True, ends=False)
    for z in ZF[:-1]:
        wq(cb, F, s0, s1, 0.86, z, z + 1.05, CLEAR)
    n = max(1, round((s1 - s0) / module))
    w = (s1 - s0) / n
    for f, z in enumerate(ZF[:-1]):
        for k in range(n):
            # two shutters a room, each slid to its side or drawn in towards the middle
            for j in (0, 1):
                r = hsh(seed + 131 * f + 7 * k + 3 * j)
                a = s0 + w * k + (0.1 if j == 0 else w - 1.3) + (w * 0.5 - 1.25) * (r > 0.6) * (1 if j == 0 else -1)
                wq(ob, F, a, a + 1.2, 0.72, z + 0.02, z + FL - 0.26, LOUVRE)


# the west wing's courtyard face: stone podium to the forecourt (s 0..11.9), the lobby against it to 29.1, the garden's
# colonnade beyond; rooms all along
S_LOB0, S_LOB1 = 11.9, 29.1
podium_out(FIW, 0.0, S_LOB0, every=4.0)
colonnade(FIW, S_LOB1, LIW)
# over the forecourt, the glass curtain the porte-cochere looks at (the forecourt's photosphere, Oct 2019; the hotel's
# photographs from the south and the courtyard); rooms beyond
stone_bay(FIW, 0.0, 0.8)
glass_bay(FIW, 0.8, S_LOB0)
rooms_court(FIW, S_LOB0, LIW, seed=7)
# the north wing's courtyard face: the colonnade to the garden (s 0..31.2), the deck against it beyond; rooms, and the glass
# curtain at its east end (the hotel's photographs from the south-east)
S_DECK = 31.2
colonnade(FIN, 0.0, S_DECK)
rooms_court(FIN, 0.0, 66.0, seed=3)
glass_bay(FIN, 66.0, LIN, out=0.35)

# the roof slab over the L, overhanging 1.2 m: white edge, grey roof, its underside
RS = A.offset_ring(A.ccw(L_RING), 1.2)
ob.prism(RS, ZR, ZRT, WHITE, top_mat=None, bottom=True)
hpoly(ob, RS, ZRT, ROOF)
# plant rooms and lift overruns on the roof (Google's imagery: boxes and ducts along the wings' middles)
for F, s0, s1 in ((FW, 30.0, 38.0), (FW, 62.0, 68.0), (FN, 24.0, 31.0), (FN, 52.0, 60.0), (FN, 80.0, 85.0)):
    fbox(ob, F, s0, s1, -14.0, -8.0, ZRT, ZRT + 2.6, PLANT, back=True)

# ================================================================================================ the lobby and the green roof
# Behind the porte-cochere, from the west wing's courtyard face to the south-east block, the garden to its north. Its roof
# is a lawn at the deck level, stepping down towards the south in three terraces, a parapet over the porte-cochere.
LOB = [(-60.72, -2.0), (-10.0, -2.0), (-10.0, 6.5), (-10.5, 6.5), (-10.5, 14.5), (-55.84, 14.5)]
FLS = Frame((-60.72, -2.0), (1.0, 0.0), (0.0, -1.0))           # its south face, s east from the west wing
FLN = Frame((-55.84, 14.5), (1.0, 0.0), (0.0, 1.0))            # its north face (the garden's south side)
# the south face: the lobby's glass between stone piers under the porte-cochere, timber slats over the doors, stone above
wq(gb, FLS, 0.0, 50.72, 0.0, ZB, 4.4, GL_LOB)
for k in range(9):
    s = 1.0 + k * 6.1
    fbox(ob, FLS, s - 0.35, s + 0.35, 0.0, 0.25, ZB, 4.4, STONE, top=False)
wq(ob, FLS, 0.0, 50.72, 0.1, 4.4, 5.6, LOUVRE)
wq(ob, FLS, 0.0, 50.72, 0.0, 5.6, ZD + 0.7, STONE)
hq(ob, FLS, 0.0, 50.72, 0.0, 0.1, 5.6, STONE, up=-1)
colonnade(FLN, 0.0, 45.34)
# the green roof: the lawn at 8.7 m to the south, three terraces up to the walk at the deck level along the garden side;
# the parapet round it, a glass balustrade over the garden
for (y0, y1, z) in ((-2.0, 10.0, 8.7), (10.0, 11.4, 9.0), (11.4, 12.8, 9.3), (12.8, 14.5, ZD)):
    xa = -64.1 + (y0 + 13.4) * 0.29620 + 0.2
    xb = -64.1 + (y1 + 13.4) * 0.29620 + 0.2
    ring = [(xa, y0), (-10.5 if y0 >= 6.5 else -10.0, y0), (-10.5 if y0 >= 6.5 else -10.0, y1), (xb, y1)]
    hpoly(ob, ring, z, PAVE if z == ZD else LAWN)
    if z > 8.75:
        wall(ob, (xa, y0), (-10.5 if y0 >= 6.5 else -10.0, y0), z - 0.3, z, STONE2, (0, -1))
wq(ob, FLS, 0.0, 50.72, -0.4, 8.7, ZD + 0.7, STONE, out=-1)       # the parapet over the porte-cochere: its back, its top
hq(ob, FLS, 0.0, 50.72, -0.4, 0.0, ZD + 0.7, STONE)
# a hedge-like band of planters along the lawn's middle (the satellite's line of shrubs): planters, not hedges (on a roof)
fbox(ob, FLS, 6.0, 46.0, -5.6, -4.4, 8.7, 9.25, STONE2)
hq(ob, FLS, 6.05, 45.95, -5.55, -4.45, 9.26, TURF)
fbox(ob, FLN, 0.0, 45.34, -0.3, 0.0, ZD, ZD + 0.25, STONE2, ends=False)
wq(cb, FLN, 0.0, 45.34, -0.15, ZD + 0.25, ZD + 1.15, CLEAR)

# ================================================================================================ the pool deck
# Over the ballroom and the back of house, east of the garden: paving at the first room floor, the pool (OSM), a timber
# pergola over the pool bar against the east block (the satellite's slatted roof), planters along the north wing.
DECK = [(-10.5, 6.5), (25.4, 6.5), (26.8, 55.4), (-10.5, 59.56)]
POOL = [(-7.2, 18.2), (5.2, 18.2), (5.2, 45.4), (-7.2, 45.4)]
ob.polygon_holes(A.ccw(DECK), [A.ccw(POOL)], ZD, PAVE)
hpoly(ob, POOL, ZD - 0.3, WATER)
for a, c, out in (((-7.2, 18.2), (5.2, 18.2), (0, 1)), ((5.2, 18.2), (5.2, 45.4), (-1, 0)), ((5.2, 45.4), (-7.2, 45.4), (0, -1)),
                  ((-7.2, 45.4), (-7.2, 18.2), (1, 0))):
    wall(ob, a, c, ZD - 1.4, ZD, POOLT, out)
# the coping round the pool
ob.polygon_holes(A.ccw([(-7.8, 17.6), (5.8, 17.6), (5.8, 46.0), (-7.8, 46.0)]), [A.ccw(POOL)], ZD + 0.03, GRANITE)
# the deck's west edge over the garden: the colonnade below, a stone upstand and a glass balustrade
FDW = Frame((-10.5, 14.5), (0.0, 1.0), (-1.0, 0.0))
colonnade(FDW, 0.0, 45.06)
fbox(ob, FDW, 0.0, 45.06, -0.3, 0.0, ZD, ZD + 0.3, STONE2, ends=False)
wq(cb, FDW, 0.0, 45.06, -0.15, ZD + 0.3, ZD + 1.2, CLEAR)
# the pergola: timber posts, beams and a slatted roof (16.6..25.4 x 22.6..49.3)
FP = Frame((16.6, 22.6), (0.0, 1.0), (1.0, 0.0))
for s in (0.3, 9.1, 17.9, 26.4):
    for d in (0.3, 8.5):
        fbox(ob, FP, s - 0.15, s + 0.15, d - 0.15, d + 0.15, ZD, ZD + 3.4, WOOD, top=False)
fbox(ob, FP, 0.0, 26.7, -0.2, 8.8, ZD + 3.4, ZD + 3.7, LOUVRE, bottom=True)
# the loungers in two rows east of the pool and the umbrellas along its edge (the hotel's photographs; Google's imagery)
LOUNGE = A.op("render", "#3b3530", rough=0.8)
CUSH = A.op("render", "#d9d2c4", rough=0.9)
for x in (8.6, 12.0):
    for k in range(13):
        y = 20.2 + k * 1.85
        ob.box(x - 0.36, y - 0.95, ZD, x + 0.36, y + 0.95, ZD + 0.38, LOUNGE)
        ob.quad((x - 0.32, y - 0.9, ZD + 0.4), (x + 0.32, y - 0.9, ZD + 0.4), (x + 0.32, y + 0.9, ZD + 0.4), (x - 0.32, y + 0.9, ZD + 0.4), CUSH)
UMB = A.op("render", "#cbbba3", rough=0.9)
for k in range(5):
    y = 22.0 + k * 5.0
    ob.lathe(6.6, y, [(0.05, ZD, WOOD), (0.05, ZD + 2.2, UMB), (1.6, ZD + 2.25, UMB), (0.0, ZD + 2.9, UMB)], seg=8)
# planters along the north wing's courtyard face over the deck
for s0, s1 in ((S_DECK + 1.0, 44.0), (46.0, 64.0)):
    fbox(ob, FIN, s0, s1, 1.0, 2.4, ZD, ZD + 0.6, STONE2)
    hq(ob, FIN, s0 + 0.05, s1 - 0.05, 1.05, 2.35, ZD + 0.61, TURF)

# ================================================================================================ the porte-cochere
# OSM's strip before the lobby (-48.5..-10, -14.3..-2): a flat slab, its fascia cream and 1.1 m deep, its soffit dark, on
# eight square stone columns 2.5 m before the glass
FC = Frame((-48.5, -14.3), (1.0, 0.0), (0.0, -1.0))             # s east, d south (out from the front)
C0, C1, CD = 0.0, 38.5, 12.3                                     # its ends and depth (to the lobby's glass)
fbox(ob, FC, C0, C1, -CD, 0.0, 4.8, 5.9, A.op("concrete", "#e4ded3", rough=0.6, wear=0.2), bottom=False)
hq(ob, FC, C0, C1, -CD, 0.0, 4.8, SOFFIT, up=-1)
for k in range(8):
    x = 2.5 + k * 4.8
    fbox(ob, FC, x - 0.5, x + 0.5, -9.8, -8.8, ZB, 4.8, STONE, top=False, back=True)
# the forecourt and the fountain (draped): grey setts from the canopy to the south road, the parking along the west; the
# round fountain (9.2 m across, Google's imagery) with a granite rim
def ground_rect(x0, x1, y0, y1, mat, z=0.06, step=8.0):
    nx, ny = max(1, math.ceil((x1 - x0) / step)), max(1, math.ceil((y1 - y0) / step))
    for i in range(nx):
        for j in range(ny):
            a0, a1 = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
            b0, b1 = y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny
            db.quad((a0, b0, z), (a1, b0, z), (a1, b1, z), (a0, b1, z), mat)


ground_rect(-62.0, -10.0, -28.5, -2.0, FORE)
FX, FY, FR = -32.7, -19.6, 4.6
db.lathe(FX, FY, [(FR, -0.6, GRANITE), (FR, 0.75, GRANITE), (FR - 0.55, 0.75, GRANITE), (FR - 0.55, 0.45, WATER), (0.0, 0.45, WATER)], seg=24)
db.lathe(FX, FY, [(0.5, 0.45, GRANITE), (0.35, 1.3, GRANITE), (0.0, 1.35, GRANITE)], seg=8)
# the lawn ring round the fountain
for k in range(24):
    a0, a1 = 2 * math.pi * k / 24, 2 * math.pi * (k + 1) / 24
    p = [(FX + r * math.cos(a), FY + r * math.sin(a), 0.14) for r, a in ((FR, a0), (FR + 1.6, a0), (FR + 1.6, a1), (FR, a1))]
    db.face(p, LAWN)

# ================================================================================================ the south-east block
# A cream stone box (OSM: -10..43 x -21.6..6.5) on a terrace; tall windows to the forecourt's side of the south face, slot
# windows high up beyond; the restaurant's glazed storey on top in two tiers (from the west face round the south face to
# the middle of the east face), the east face's north half stone to the roof; a roof slab overhanging 2 m.
X0, X1, Y0, Y1 = -10.0, 43.0, -21.6, 6.5
ZG0, ZG1, ZS = 10.0, 16.2, 16.8                                  # the glazed storey, the roof slab's top
F_S = Frame((X0, Y0), (1.0, 0.0), (0.0, -1.0))                   # south face, s east
F_E = Frame((X1, Y0), (0.0, 1.0), (1.0, 0.0))                    # east face, s north
F_W = Frame((X0, Y1), (0.0, -1.0), (-1.0, 0.0))                  # west face, s south
F_N = Frame((X1, Y1), (-1.0, 0.0), (0.0, 1.0))                   # north face, s west


def glazed(F, s0, s1):
    """The restaurant's glazing: two tiers, mullions every 1.5 m, a sill and a transom."""
    wq(gb, F, s0, s1, 0.0, ZG0, ZG1, GL_LOB)
    n = max(1, round((s1 - s0) / 1.5))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        wq(ob, F, s - 0.06, s + 0.06, 0.04, ZG0, ZG1, DARKM)
    wq(ob, F, s0, s1, 0.04, 14.4, 14.6, DARKM)
    wq(ob, F, s0, s1, 0.04, ZG0, ZG0 + 0.15, DARKM)


LS, LE = X1 - X0, Y1 - Y0
# the south face
wq(ob, F_S, 0.0, LS, 0.0, ZB, ZG0, STONE)
for c, w in ((4.0, 1.2), (10.5, 2.4), (16.5, 2.4), (24.0, 3.0)):
    wq(gb, F_S, c - w / 2, c + w / 2, 0.04, 1.0, 8.4, GL_LOB)
for c in (30.5, 35.0, 39.5, 44.0, 48.5):
    wq(gb, F_S, c - 0.45, c + 0.45, 0.04, 4.6, 9.2, GL_LOB)
glazed(F_S, 0.0, LS)
# the east face: glazing over its south half, stone with the tall window to the north
wq(ob, F_E, 0.0, LE, 0.0, ZB, ZG0, STONE)
wq(ob, F_E, 15.0, LE, 0.0, ZG0, ZG1, STONE)
glazed(F_E, 0.0, 15.0)
wq(gb, F_E, 21.0, 23.4, 0.04, 2.6, 9.0, GL_LOB)
for c in (5.0, 10.0, 15.5):
    wq(gb, F_E, c - 0.45, c + 0.45, 0.04, 3.8, 8.8, GL_LOB)
# the west face: stone where it shows south of the porte-cochere, the glazing over the lobby's roof
wq(ob, F_W, 8.5, LE, 0.0, ZB, ZG0, STONE)
wq(gb, F_W, 23.0, 24.0, 0.04, 4.6, 9.2, GL_LOB)
wq(ob, F_W, 0.0, 8.5, 0.0, 8.6, ZG0, STONE)
glazed(F_W, 0.0, LE)
# the north face, over the deck: the restaurant's glazing
wq(ob, F_N, 0.0, LS, 0.0, ZD - 0.2, ZG0, STONE)
glazed(F_N, 0.0, LS)
# the roof slab, 2 m over all round, its edge 0.6 m
RSE = [(X0 - 2.0, Y0 - 2.0), (X1 + 2.0, Y0 - 2.0), (X1 + 2.0, Y1 + 2.0), (X0 - 2.0, Y1 + 2.0)]
ob.prism(RSE, ZG1, ZS, WHITE, top_mat=WHITE, bottom=True)
# the terrace along the south and east faces: paving at the ground floor, its wall down into the ground, a glass balustrade
TER = [(X0 - 0.5, Y0 - 3.5), (X1 + 3.5, Y0 - 3.5), (X1 + 3.5, Y1 - 4.0), (X1, Y1 - 4.0), (X1, Y0), (X0 - 0.5, Y0)]
ZT = 0.15                                                        # the terrace, a step over the ground floor's ground
hpoly(ob, TER, ZT, PAVE)
for a, c, out in ((TER[0], TER[1], (0, -1)), (TER[1], TER[2], (1, 0)), (TER[2], TER[3], (0, 1)), (TER[5], TER[0], (-1, 0))):
    wall(ob, a, c, ZB, ZT, STONE2, out)
    wall(cb, a, c, ZT, ZT + 1.1, CLEAR, out)
# its steps at the south-east corner, down to the road (the graded ground is 0.6 m under the floor there)
for k in range(5):
    y = Y0 - 3.5 - 0.33 * (k + 1)
    za, zb = ZT - 0.15 * k, ZT - 0.15 * (k + 1)
    ob.quad((X1 - 2.5, y, zb), (X1 + 1.0, y, zb), (X1 + 1.0, y + 0.33, zb), (X1 - 2.5, y + 0.33, zb), PAVE)
    ob.quad((X1 - 2.5, y + 0.33, zb), (X1 + 1.0, y + 0.33, zb), (X1 + 1.0, y + 0.33, za), (X1 - 2.5, y + 0.33, za), PAVE)
    for x in (X1 - 2.5, X1 + 1.0):
        ob.quad((x, y, ZB), (x, y + 0.33, ZB), (x, y + 0.33, za), (x, y, za), STONE2)

# ================================================================================================ the east block
# The conference entrance (OSM's east part of 601291983): stone to the deck level, glass doors along its east face under a
# canopy on stone columns, a roof terrace with planters and a glass balustrade at the deck level.
EB = [(25.4, 6.5), (47.5, 6.5), (48.2, 40.0), (39.0, 40.0), (37.4, 54.4), (26.8, 55.4)]
FEB = Frame((47.5, 6.5), (0.7, 33.5), (33.5, -0.7))             # its east face, s north
LEB = math.hypot(0.7, 33.5)
wq(gb, FEB, 3.0, LEB - 1.0, 0.0, ZB, 4.4, GL_LOB)
wq(ob, FEB, 0.0, 3.0, 0.0, ZB, 4.4, STONE)
wq(ob, FEB, LEB - 1.0, LEB, 0.0, ZB, 4.4, STONE)
wq(ob, FEB, 0.0, LEB, 0.0, 4.4, ZD + 0.8, STONE)
for k in range(6):
    s = 4.0 + k * 5.5
    wq(gb, FEB, s - 0.8, s + 0.8, 0.04, 6.3, 8.6, GL_DK)
for a, c, out in ((EB[0], EB[1], (0, -1)), (EB[2], EB[3], (0, 1)), (EB[3], EB[4], (1, 0.1))):
    wall(ob, (max(a[0], X1) if out == (0, -1) else a[0], a[1]), c, ZB, ZD + 0.8, STONE, out)
hpoly(ob, EB, ZD, WHITE)
wall(cb, EB[1], EB[2], ZD + 0.8, ZD + 1.7, CLEAR, (1, 0))
# planters on its roof terrace (the satellite's planted court at its north-east)
for (x0, y0, x1, y1) in ((28.5, 43.0, 36.5, 45.0), (28.5, 49.5, 36.0, 51.5), (40.5, 33.0, 46.5, 35.0)):
    ob.prism(A.ccw([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]), ZD, ZD + 0.6, STONE2, top_mat=TURF)
# the canopy: 9.5 m out from the east face, from y 11 to 39 (the satellite), a cream fascia, dark soffit, six columns
FEC = Frame((48.3, 11.0), (0.0, 1.0), (1.0, 0.0))
fbox(ob, FEC, 0.0, 28.0, 0.0, 9.5, 4.6, 5.6, A.op("concrete", "#e4ded3", rough=0.6, wear=0.2))
hq(ob, FEC, 0.0, 28.0, 0.0, 9.5, 4.6, SOFFIT, up=-1)
for k in range(6):
    s = 1.5 + k * 5.0
    fbox(ob, FEC, s - 0.45, s + 0.45, 7.4, 8.3, ZB, 4.6, STONE, top=False, back=True)
# the flagpoles before it (Jun 2018: three, the national flag among them; the others are not in the game's catalogue)
for k, y in enumerate((17.0, 24.5, 32.0)):
    flags.append({"x": 61.5, "y": y, "z": 0.0, "on": "ground", "h": 10.0, "d": 0.12, "finish": 1, "plinth": False,
                  "fly": 1.8, "hoist": 1.2, "design": "ghana"})

# ================================================================================================ the courtyard garden
# At the ground floor (rigid with the hotel: the terrain dips under it), between the wings, the lobby and the deck: lawns,
# a walk along the lobby's colonnade, the paved court under the trees (pavers with grass joints, the hotel's photograph).
gd = A.Builder("drape_kemp-garden")


def clip(poly, x0, y0, x1, y1):
    """A convex polygon clipped to a box (Sutherland-Hodgman)."""
    for k, v, keep in ((0, x0, lambda a, b: a >= b), (0, x1, lambda a, b: a <= b), (1, y0, lambda a, b: a >= b), (1, y1, lambda a, b: a <= b)):
        out = []
        for i in range(len(poly)):
            p, q = poly[i - 1], poly[i]
            ip, iq = keep(p[k], v), keep(q[k], v)
            if iq != ip:
                t = (v - p[k]) / (q[k] - p[k])
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
            if iq:
                out.append(q)
        poly = out
        if not poly:
            return []
    return poly


def ground_poly(ring, z, mat, step=6.0):
    """A convex area on the ground, cut into pieces of `step` metres so it follows the terrain."""
    r = A.ccw(ring)
    xs, ys = [p[0] for p in r], [p[1] for p in r]
    x = min(xs)
    while x < max(xs) - 1e-6:
        y = min(ys)
        while y < max(ys) - 1e-6:
            c = clip(r, x, y, x + step, y + step)
            if len(c) >= 3 and abs(A.signed_area(c)) > 0.01:
                gd.polygon(A.ccw(c), z, mat)
            y += step
        x += step


GARD = [(-55.84, 14.5), (-10.5, 14.5), (-10.5, 59.56), (-41.5, 62.9)]
ground_poly(GARD, 0.05, LAWN)
ground_poly([(-55.84, 14.5), (-10.5, 14.5), (-10.5, 18.0), (-54.8, 18.0)], 0.09, PAVE)              # the walk
ground_poly([(-13.8, 18.0), (-10.5, 18.0), (-10.5, 59.56), (-13.8, 59.9)], 0.09, PAVE)               # along the deck
ground_poly([(-40.0, 26.0), (-24.0, 26.0), (-24.0, 44.0), (-40.0, 44.0)], 0.1, A.op("stone", "#b8b0a2", rough=0.85, wear=0.4))
ground_poly([(-33.5, 18.0), (-30.5, 18.0), (-30.5, 26.0), (-33.5, 26.0)], 0.09, PAVE)
for (x, y, sp, sc) in ((-40.0, 56.0, "palm", 0.95), (-28.0, 55.5, "palm", 0.9), (-33.0, 51.0, "palm", 0.85), (-19.0, 54.0, "palm", 0.8),
                       (-35.0, 41.0, "tree", 0.75), (-37.5, 31.0, "tree", 0.7), (-28.0, 37.5, "tree", 0.75), (-43.0, 24.0, "tree", 0.65),
                       (-24.5, 24.5, "tree", 0.6), (-47.0, 40.0, "small", 0.6), (-18.0, 30.0, "shrub", 0.7), (-18.0, 42.0, "shrub", 0.7)):
    plants.append((sp, x, y, sc))

# palms along the west face (between it and the avenue's fence), the south road's two rows (before the south-east block,
# and along the Galleria), the bed before the east canopy, the lawn by the forecourt
for k in range(9):
    s = 6.0 + k * 10.5
    x, y, _ = FW.p(s, 7.5, 0)
    plants.append(("palm", x, y, 0.75 + 0.1 * hsh(k)))
for k in range(8):
    plants.append(("palm", -6.0 + k * 6.5, -27.6, 0.7))
for k in range(14):
    plants.append(("palm", -20.0 + k * 6.6, -39.0, 0.7))
for (x, y) in ((60.0, 14.0), (60.5, 21.0), (61.0, 28.0), (60.5, 35.0), (63.0, 18.0), (63.0, 31.0)):
    plants.append(("shrub", x, y, 0.8))
plants.append(("tree", -98.0, -14.0, 0.8))

# ================================================================================================ the Galleria
# OSM 601291991: -22.4..76.1 x -92.6..-42.5. A grey stone block to 12.6 m with charcoal bands at 4.2 and 8.2 m and its top;
# shopfronts and the entrance along the road; the cream tiled box with louvred vents at the north-west corner under the
# sign box (to 18 m), the dark box at the south-west corner (to 16 m), cream bays on the west face and at the east end.
# at the anchor's ground too, set down to its own floor (GALL) on its graded pad
qb = A.Builder("gall-walls")
qg = A.Builder("gall-glass")
GX0, GX1, GY0, GY1 = -22.4, 76.1, -92.6, -42.5
GZ = 12.6
GF = {"N": Frame((GX0, GY1), (1.0, 0.0), (0.0, 1.0)), "E": Frame((GX1, GY1), (0.0, -1.0), (1.0, 0.0)),
      "S": Frame((GX1, GY0), (-1.0, 0.0), (0.0, -1.0)), "W": Frame((GX0, GY0), (0.0, 1.0), (-1.0, 0.0))}
GL_ = {"N": GX1 - GX0, "E": GY1 - GY0, "S": GX1 - GX0, "W": GY1 - GY0}


def bands(b, F, s0, s1, d=0.0, levels=(4.2, 8.2), top=GZ):
    """The charcoal bands: 0.35 m tall, 0.3 m out, at the floors and the top."""
    for z in levels:
        fbox(b, F, s0, s1, d, d + 0.3, z - 0.35, z, BAND, bottom=True, ends=False)
    fbox(b, F, s0, s1, d - 0.2, d + 0.3, top, top + 0.4, BAND, ends=False)


for k, F in GF.items():
    L = GL_[k]
    if k == "N":
        # the ground storey along the road: shopfronts behind stone piers, recessed; the entrance at the corner box
        wq(qb, F, 0.0, L, 0.0, 4.2, GZ, GSTONE)
        wq(qg, F, 12.0, 82.0, -0.6, ZB, 3.9, GL_LOB)
        wq(qb, F, 12.0, 82.0, -0.6, 3.9, 4.2, DARKM)
        hq(qb, F, 12.0, 82.0, -0.6, 0.0, 4.2, GSTONE, up=-1)
        for j in range(11):
            s = 12.0 + j * 7.0
            fbox(qb, F, s - 0.45, s + 0.45, -0.6, 0.0, ZB, 4.2, GSTONE, top=False)
        wq(qb, F, 82.0, L, -1.0, ZB, 4.2, GDARK)                    # the east end's dark recessed base
        hq(qb, F, 82.0, L, -1.0, 0.0, 4.2, GDARK, up=-1)
        wq(qb, F, 82.0, L, 0.05, 4.2, GZ, GCREAM)                   # and its cream upper part
    else:
        wq(qb, F, 0.0, L, 0.0, ZB, GZ, GSTONE)
    bands(qb, F, 0.0, L)
# the north-east corner, round onto the east face: the cream upper part over the dark recessed base (Jun 2018)
wq(qb, GF["E"], 0.0, 16.0, 0.05, 4.2, GZ, GCREAM)
wq(qb, GF["E"], 0.0, 16.0, 0.03, 0.0, 4.2, GDARK)
# the north-west corner: the cream box (out 1.5 m north, 3 m west) to the second band, the entrance cut into its north side,
# two louvred vents; the sign box over the corner
NW = Frame((GX0 - 3.0, GY1 + 1.5), (1.0, 0.0), (0.0, 1.0))       # its north face, s east
wq(qb, NW, 0.0, 6.0, 0.0, ZB, 8.2, GCREAM)
wq(qb, NW, 6.0, 15.4, 0.0, 4.6, 8.2, GCREAM)
wq(qg, NW, 6.0, 15.4, -1.5, ZB, 4.6, GL_LOB)                    # the entrance, its glass at the main face
hq(qb, NW, 6.0, 15.4, -1.5, 0.0, 4.6, GCREAM, up=-1)
cq(qb, NW, 15.4, -1.5, 0.0, ZB, 8.2, GCREAM, side=1)
for c in (1.6, 4.4):
    wq(qb, NW, c - 1.0, c + 1.0, 0.04, 5.4, 7.9, GVENT)
FNWW = Frame((GX0 - 3.0, GY1 + 1.5), (0.0, -1.0), (-1.0, 0.0))  # its west face, s south
wq(qb, FNWW, 0.0, 11.5, 0.0, ZB, 8.2, GCREAM)
cq(qb, FNWW, 11.5, 0.0, -3.0, ZB, 8.2, GCREAM, side=1)
hpoly(qb, [(GX0 - 3.0, GY1 + 1.5), (GX0 + 12.4, GY1 + 1.5), (GX0 + 12.4, GY1), (GX0, GY1), (GX0, GY1 - 10.0), (GX0 - 3.0, GY1 - 10.0)], 8.2, GCREAM)
fbox(qb, NW, 0.0, 15.4, -0.2, 0.3, 7.85, 8.2, BAND, ends=False)
fbox(qb, FNWW, 0.0, 11.5, -0.2, 0.3, 7.85, 8.2, BAND, ends=False)
SB = [(GX0 - 1.5, GY1 - 11.0), (GX0 + 10.5, GY1 - 11.0), (GX0 + 10.5, GY1 + 0.6), (GX0 - 1.5, GY1 + 0.6)]
qb.prism(SB, 8.2, 17.7, GSTONE, top_mat=GSTONE)
qb.prism(A.offset_ring(SB, 0.25), 17.7, 18.0, BAND, top_mat=BAND)
# the south-west corner's dark box, standing 3 m out to the west
SWB = [(GX0 - 3.0, GY0), (GX0 + 9.0, GY0), (GX0 + 9.0, GY0 + 12.0), (GX0 - 3.0, GY0 + 12.0)]
qb.prism(SWB, ZB, 16.0, GDARK, top_mat=GDARK)
# cream bays on the west face (out 0.6 m) between the corner boxes
FWG = GF["W"]
for c in (22.0, 30.0):
    fbox(qb, FWG, c - 2.2, c + 2.2, 0.0, 0.6, ZB, GZ - 0.4, GCREAM)
# the roof: membrane inside the parapet's band, four skylight strips (Google 2026), the plant enclosures
hpoly(qb, [(GX0, GY0), (GX1, GY0), (GX1, GY1), (GX0, GY1)], GZ - 0.5, MEMB)
for (x0, x1) in ((-1.8, 7.0), (15.9, 28.9), (33.2, 41.9), (46.4, 50.9)):
    qb.prism(A.ccw([(x0, -73.6), (x1, -73.6), (x1, -70.4), (x0, -70.4)]), GZ - 0.5, GZ + 0.2, DARKM)
    hpoly(qg, [(x0, -73.6), (x1, -73.6), (x1, -70.4), (x0, -70.4)], GZ + 0.22, SKY)
for (x0, y0, x1, y1, h, m) in ((32.5, -62.0, 41.5, -46.0, 2.6, DARKM), (10.5, -58.0, 31.5, -46.0, 1.4, PLANT), (8.5, -70.0, 35.5, -63.0, 0.4, ROOF),
                               (56.0, -73.0, 74.0, -66.0, 2.0, PLANT)):
    qb.prism(A.ccw([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]), GZ - 0.5, GZ - 0.5 + h, m, top_mat=m)
# the hedge along its north face (Street View, Oct 2016 and 2019), golden duranta clipped
hedges.append(([(-8.0, -41.2), (62.0, -41.2)], 0.8, 0.9, 0, 0, 0.9, 0.0, 0.0))

ob.done()
gb.done()
cb.done()
db.done()
gd.done()
for o in (qb.done(), qg.done()):
    o.location.z = GALL - HOTEL
A.write_plants("kempinski", S, plants)
A.write_hedges("kempinski", S, hedges)
A.write_flags("kempinski", flags)
A.export("kempinski")
