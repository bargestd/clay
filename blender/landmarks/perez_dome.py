"""The Perez Dome, Perez Chapel International, Dzorwulu / Abelenkpe (OSM way 403277958): the gold lamella dome on an
octagonal plan (Geometrica's Freedome, 59 m across, galvanised steel clad in gold-anodised aluminium, built in two months
and opened in 2011) on a white base of three storeys, its entrance a curved glass front on the north-north-west.

References (looked at only; docs/hero/landmarks/perez-dome.md): the satellite (Google 2026, Airbus / Maxar, 7.4 cm a
pixel; Esri World Imagery); Street View at the railway on Alajo Link Road (Aug 2024, the panorama at 5.6057554,
-0.2081841, 38.5 m east and 104.3 m south of the anchor) and on Achimota Road at the gate (Aug 2024); visitors' photos on
Google Maps: a drone over the roundabout from the north-east (Dec 2022), a drone at night from the south-west (Dec
2017), the curved front from the north-west car park (Feb 2020); Geometrica's renders of the dome and its frame, its
construction photo and two interior photos (copyright, look-only).

How the sizes were read:
- The satellite leans: every metre up shows 0.46 m further north-north-west (the south-south-east facade shows as a
  5 m strip of windows for its 11 m; the crown ring sits 4 m north of the octagon's middle in both Google and Esri).
  Everything at roof level was set back by it; the night drone photo, fitted with a camera, has the crown centred.
- The octagon from the satellite's corners: 59.5 m across u (the 59 m of Geometrica), 58.1 m across v, not regular:
  the chamfers are 13.8 m a leg at the south-west, about 10 m at the north-west and south-east, shortest at the
  north-east, where the base steps in (OSM's notch there is real: the drone photo shows the blue stair core set back).
- Heights from the Street View at the railway, the viewer's fov being vertical over the window (checked at three zooms
  on a kiosk and on the shed's end): the parapet 11.0 m, the balcony doors' heads 6.5 and 9.6 m, the crown ring's top
  19.6 m (the eye 2.1 m over the building's ground, which is what makes the parapet and the ring agree; the drone
  photos and the satellite's lean agree with them). The dome rises 7.6 m from its eave (11.4 m) to the crown ring; its
  profile, fitted to the silhouettes from the railway and the drone, is 1 - (r / L)^1.6 along each ray from the ring to
  the octagon.
- The eight skylights at 45 deg from the satellite's bright lines (bearings 40, 85, 130 ... 355 deg), checked on the
  night photo; the sixteen gores between ribs, the crown ring 8 m across, from the drone photo.

What the model has: the dome as a lamella mesh, 64 meridians by 14 rings, each ring staggered half a step on the one
inside it so the facets make the lamella's diamonds, the sixteen gores dipping between their ribs; gold-anodised metal,
the eight pale skylight strips over their ribs, the crown ring (a short drum and a lipped cap), a gold gutter on a white
curb round the octagon. The base on OSM's outline: white render, three storeys of windows in brown frames (brown
louvres on the east-north-east face), the stairs' tall slots and blue cores, the stack of balconies under a sign disc on
the south-south-east face with the stair head behind its parapet, the lower block at the south-east corner, the blue
corner entrance in the south-west notch, the curved front of thirteen blue-grey panes between white wings over a
recessed entrance with yellow columns, red doors and three steps; the roof deck round the dome with air-conditioning
units, the stair heads at the north-west and south-west corners, three water tanks at the north-east corner. The
compound's paving round it (the car parks to the service roads), draped. Signs are blank discs.

Guessed: the west-south-west face's windows (seen only at night from far), the north-north-west face's eastern part,
the stair heads' shapes, the lower south-east block (the Street View shows the facade ending at u 25.5 and the drone
photo a terrace there), the floors behind the windows; the cladding's ribs are not modelled (the metal is brushed).

Frame: u along the base's long faces (bearing 61 deg), v across (bearing 331 deg, north-north-west), z up from the
base's ground; the anchor is the base's middle.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("perez-dome")

# ------------------------------------------------------------------------------------------------ frame and sizes
# u along the base's long faces (bearing 61 deg: from the south-south-west corner towards east-north-east), v across
# (bearing 331 deg, towards north-north-west); the anchor is the base's middle
ANG = math.radians(29.0)
T = (math.cos(ANG), math.sin(ANG))
N = (-math.sin(ANG), math.cos(ANG))


def XY(u, v):
    return (T[0] * u + N[0] * v, T[1] * u + N[1] * v)


def P(u, v, z):
    x, y = XY(u, v)
    return (x, y, z)


ZB = -2.5                      # walls run this far under the ground
FLOORS = (0.0, 3.9, 7.0)       # the base's three storeys
ROOF = 10.2                    # the roof deck round the dome
PAR = 11.0                     # the parapet's top
ZE = 11.4                      # the dome's eave, on its gold gutter
ZR = 19.0                      # the dome at the foot of its crown ring
DRUM = 0.6                     # the crown ring's height
R0 = 3.9                       # the crown ring's radius (8 m across)
PEXP = 1.6                     # the dome's profile: 1 - (r / L)^PEXP from the crown ring (r = R0) to the eave (r = L)
SAG = 0.32                     # how far each of the 16 gores dips between its ribs at mid-radius
NM = 64                        # meridians round the dome (4 to a gore)
NR = 14                        # rings from the crown to the eave (even: the eave ring is not staggered)
TH0 = math.radians(21.0)       # the first skylight's bearing in the frame (the skylights every 45 deg)

# the dome's octagon (where the cladding meets the gutter), from the satellite (Google 2026, 7.4 cm a pixel), its roof
# level set back by the image's lean (0.46 m north-north-west for every metre up)
OCT = [(-16.2, -30.4), (19.3, -30.4), (29.5, -22.6), (29.5, 17.6), (28.4, 19.0), (24.0, 27.7), (-19.5, 27.7), (-30.0, 16.7),
       (-30.0, -16.6)]
C = (0.0, -0.8)                # the crown ring's centre

# the base (OSM's outline where the satellite agrees), counter-clockwise; the curved glass front between ARC0 and ARC1
ARC0, ARC1, ARCV, BULGE = 3.0, -15.5, 31.8, 2.4
NARC = 13
ARC = [(ARC0 + (ARC1 - ARC0) * i / NARC, ARCV + BULGE * math.sin(math.pi * i / NARC)) for i in range(NARC + 1)]
BASE = ([(-30.9, -23.3), (-26.3, -23.3), (-26.3, -32.1), (25.5, -32.1), (25.5, -27.5), (31.0, -23.0), (31.0, 17.2),
         (28.4, 20.4), (28.5, 28.9), (8.4, 30.25), (8.4, ARCV)] + ARC + [(-21.1, ARCV), (-21.1, 27.0), (-30.9, 27.0)])
LOWSE = [(25.5, -32.1), (31.0, -32.1), (31.0, -23.0), (25.5, -27.5)]     # the lower block at the south-east corner
ZLOW, PARLOW = 6.6, 7.2

# ------------------------------------------------------------------------------------------------ looks
GOLD = A.op("metal", "#d6b06a", rough=0.36, metal=0.75, wear=0.15)        # the gold-anodised aluminium
GOLD2 = A.op("metal", "#b08a52", rough=0.45, metal=0.7, wear=0.2)        # the crown ring's cap
SKY = A.op("acp", "#e4dfd2", rough=0.45, metal=0.1, wear=0.1)            # the skylight strips (translucent sheet)
WHITE = A.op("render", "#ecebe6", rough=0.85, wear=0.3)
DECK = A.op("concrete", "#c9c6be", rough=0.9, wear=0.4)
SOFFIT = A.op("render", "#d8d6d0", rough=0.85, wear=0.2)
BLUE = A.op("render", "#2a4fa8", rough=0.7, wear=0.15)
GREYP = A.op("render", "#9d9e9c", rough=0.8, wear=0.3)
FRAME = A.op("metal", "#5a3c26", rough=0.5, metal=0.3)                  # the windows' brown frames
MULL = A.op("metal", "#c9ccce", rough=0.35, metal=0.8)                  # the curtain wall's silver mullions
YELLOW = A.op("render", "#d9a62a", rough=0.6, wear=0.2)
DOOR = A.op("render", "#6a2a22", rough=0.6)
WOOD = A.op("wood", "#7a4a2c", rough=0.7)
SIGN = A.op("acp", "#23408f", rough=0.4)                                 # the sign discs, blank
PLANT = A.op("metal", "#d6d6d2", rough=0.5, metal=0.4, wear=0.3)          # air-conditioning units
TANK = A.op("render", "#1f1f1f", rough=0.6)
STEP = A.op("concrete", "#bdb8ae", rough=0.85, wear=0.35)
PAVE = A.op("concrete", "#aaa396", rough=0.9, wear=0.45)
LOUVRE = A.op("louvre", "#6b4a30", rough=0.6, metal=0.1)                # brown louvred windows
GL = A.gl("#2e2a27", 0.35, rooms=True)                                   # the windows (dark, brown-tinted)
GL_FRONT = A.gl("#2c3d57", 0.55, rooms=True)                             # the entrance's blue-grey curtain wall
GL_DOOR = A.gl("#3a3f45", 0.4, rooms=True)

wb = A.Builder("ground-midpzd-walls")
gb = A.Builder("ground-midpzd-glass")
db = A.Builder("ground-midpzd-dome")
yb = A.Builder("drape_pzd-grounds")


def quad(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def ubox(b, u0, u1, v0, v1, z0, z1, mat, bottom=False, top=True):
    """A box in the frame (u, v, z)."""
    c = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []) + ([(3, 2, 1, 0)] if bottom else [])
    for f in faces:
        b.face([c[i] for i in f], mat)


def tri_up(b, p, q, r, mat):
    """A triangle of the dome, wound to face up."""
    ux, uy, uz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
    vx, vy, vz = r[0] - p[0], r[1] - p[1], r[2] - p[2]
    if ux * vy - uy * vx < 0:
        q, r = r, q
    b.face([p, q, r], mat)


class Face:
    """A wall from a to b (counter-clockwise round the base): s along it, d out of it, z up."""

    def __init__(self, a, b):
        self.a = a
        dx, dy = b[0] - a[0], b[1] - a[1]
        self.L = math.hypot(dx, dy)
        self.t = (dx / self.L, dy / self.L)
        self.n = (self.t[1], -self.t[0])

    def p(self, s, d, z):
        return P(self.a[0] + self.t[0] * s + self.n[0] * d, self.a[1] + self.t[1] * s + self.n[1] * d, z)

    def q(self, b, s0, s1, d, z0, z1, mat):
        b.quad(self.p(s0, d, z0), self.p(s1, d, z0), self.p(s1, d, z1), self.p(s0, d, z1), mat)

    def box(self, b, s0, s1, d0, d1, z0, z1, mat, top=True, bottom=False):
        """A box against the wall: its face out at d1, its ends, its top."""
        self.q(b, s0, s1, d1, z0, z1, mat)
        b.quad(self.p(s0, d0, z0), self.p(s0, d1, z0), self.p(s0, d1, z1), self.p(s0, d0, z1), mat)
        b.quad(self.p(s1, d1, z0), self.p(s1, d0, z0), self.p(s1, d0, z1), self.p(s1, d1, z1), mat)
        if top:
            b.quad(self.p(s0, d1, z1), self.p(s1, d1, z1), self.p(s1, d0, z1), self.p(s0, d0, z1), mat)
        if bottom:
            b.quad(self.p(s0, d0, z0), self.p(s1, d0, z0), self.p(s1, d1, z0), self.p(s0, d1, z0), mat)


def window(f, s, floor, w=1.25, h=1.45, sill=1.3, win=None):
    """A window: its brown frame on the wall and the dark glass in it (or brown louvres)."""
    z0 = FLOORS[floor] + sill
    f.q(wb, s - w / 2 - 0.09, s + w / 2 + 0.09, 0.03, z0 - 0.09, z0 + h + 0.09, FRAME)
    if win is None:
        f.q(gb, s - w / 2, s + w / 2, 0.06, z0, z0 + h, GL)
    else:
        f.q(wb, s - w / 2, s + w / 2, 0.06, z0, z0 + h, win)


def pairs(f, centres, floors=(0, 1, 2), gap=1.1, **kw):
    for c in centres:
        for fl in floors:
            window(f, c - gap, fl, **kw)
            window(f, c + gap, fl, **kw)


def singles(f, centres, floors=(0, 1, 2), **kw):
    for c in centres:
        for fl in floors:
            window(f, c, fl, **kw)


def slot(f, s, w=1.5):
    """A stair's tall window: dark glass from the first landing to under the parapet between grey jambs."""
    f.q(gb, s - w / 2, s + w / 2, 0.05, 1.2, ROOF - 0.6, GL)
    f.box(wb, s - w / 2 - 0.35, s - w / 2, 0.0, 0.18, 0.0, ROOF - 0.3, GREYP)
    f.box(wb, s + w / 2, s + w / 2 + 0.35, 0.0, 0.18, 0.0, ROOF - 0.3, GREYP)


def blue(f, s0, s1, z0=0.0, z1=PAR):
    """A stair core's blue panel, full height."""
    f.box(wb, s0, s1, 0.0, 0.12, z0, z1, BLUE)


# ================================================================================================ the base
# its walls (white render, 2.5 m into the ground) round the outline, except the curved front (its own below)
# (the bays set into a wall leave it open from the ground to their head: (s0, s1, z1) along the wall from its start)
OPEN = {(-26.3, -32.1): [(20.8, 27.4, ROOF - 0.1), (30.9, 33.4, ROOF - 0.1)], (28.5, 28.9): [(2.5, 6.5, ROOF - 0.1)]}
n = len(BASE)
arc_edges = {i for i in range(n) if BASE[i] in ARC and BASE[(i + 1) % n] in ARC}
for i in range(n):
    if i in arc_edges:
        continue
    a, b = BASE[i], BASE[(i + 1) % n]
    f = Face(a, b)
    cuts = sorted(OPEN.get(a, []))
    s = 0.0
    for (s0, s1, z1) in cuts:
        f.q(wb, s, s0, 0.0, ZB, PAR, WHITE)
        f.q(wb, s0, s1, 0.0, ZB, 0.0, WHITE)
        f.q(wb, s0, s1, 0.0, z1, PAR, WHITE)
        s = s1
    f.q(wb, s, f.L, 0.0, ZB, PAR, WHITE)
# the lower block at the south-east corner
for i in range(4):
    a, b = LOWSE[i], LOWSE[(i + 1) % 4]
    if i == 3:
        continue                                          # (inside the base)
    quad(wb, (a[0], a[1], ZB), (b[0], b[1], ZB), (b[0], b[1], PARLOW), (a[0], a[1], PARLOW), WHITE)
lin = A.offset_ring(LOWSE, -0.25)
wb.polygon_holes([XY(*p) for p in LOWSE], [[XY(*p) for p in lin]], PARLOW, WHITE)
for i in range(4):
    a, b = lin[i], lin[(i + 1) % 4]
    quad(wb, (b[0], b[1], ZLOW), (a[0], a[1], ZLOW), (a[0], a[1], PARLOW), (b[0], b[1], PARLOW), WHITE)
wb.polygon([XY(*p) for p in lin], ZLOW, DECK)

# the parapet (its inner face and cap) and the roof deck round the dome
INNER = A.offset_ring(BASE, -0.25)
for i in range(n):
    a, b = INNER[i], INNER[(i + 1) % n]
    quad(wb, (b[0], b[1], ROOF), (a[0], a[1], ROOF), (a[0], a[1], PAR), (b[0], b[1], PAR), WHITE)
wb.polygon_holes([XY(*p) for p in BASE], [[XY(*p) for p in INNER]], PAR, WHITE)
CURB = A.offset_ring(OCT, 0.3)
wb.polygon_holes([XY(*p) for p in INNER], [[XY(*p) for p in CURB]], ROOF, DECK)

# ------------------------------------------------------------------------------------------------ the faces
F_WSW = Face((-30.9, 27.0), (-30.9, -23.3))
F_NOTCH_N = Face((-21.1, 27.0), (-30.9, 27.0))
F_NOTCH_E = Face((-21.1, ARCV), (-21.1, 27.0))
F_WING_L = Face((ARC1, ARCV), (-21.1, ARCV))
F_WING_R = Face((8.4, ARCV), (ARC0, ARCV))
F_NNW = Face((28.5, 28.9), (8.4, 30.25))
F_NE1 = Face((31.0, 17.2), (28.4, 20.4))
F_NE2 = Face((28.4, 20.4), (28.5, 28.9))
F_ENE = Face((31.0, -23.0), (31.0, 17.2))
F_CUT = Face((25.5, -27.5), (31.0, -23.0))
F_SSE = Face((-26.3, -32.1), (25.5, -32.1))
F_SW1 = Face((-30.9, -23.3), (-26.3, -23.3))
F_SW2 = Face((-26.3, -23.3), (-26.3, -32.1))
F_LOW_S = Face((25.5, -32.1), (31.0, -32.1))
F_LOW_E = Face((31.0, -32.1), (31.0, -23.0))

# the west-south-west face (the south-west car park): pairs of windows, a stair's slot, a blue stair core by the corner
pairs(F_WSW, [4.5, 11.0, 17.5, 23.0, 36.0, 42.5])
blue(F_WSW, 26.6, 28.3)
slot(F_WSW, 29.6)
singles(F_WSW, [47.8])
# the north-west corner's notch
pairs(F_NOTCH_N, [4.9])
singles(F_NOTCH_E, [2.4])
# the entrance's white wings either side of the curved front, two windows a storey
singles(F_WING_L, [1.6, 4.0], w=1.2)
singles(F_WING_R, [1.4, 3.9], w=1.2)
# the north-north-west face's eastern part: a stack of recessed balconies by the north-east corner, then windows
pairs(F_NNW, [10.5, 16.5])
# the east-north-east face (the lane to the next building): windows in pairs, two stairs' slots, the blue core
pairs(F_ENE, [3.0, 6.5, 15.0, 26.0, 29.5, 36.0], win=LOUVRE)
slot(F_ENE, 11.0)
slot(F_ENE, 22.0)
# the north-east corner: a short white wall across the corner, the blue face of the stair core set back behind it
singles(F_NE1, [2.0], w=1.0)
blue(F_NE2, 0.2, 8.3)
# the corner over the lower block: the top storey's windows
singles(F_CUT, [2.2, 4.9], floors=(2,))
# the lower block's two faces
singles(F_LOW_S, [1.6, 3.9], floors=(0, 1))
pairs(F_LOW_E, [4.5], floors=(0, 1))
# the south-west notch: a blue panel round the corner door
blue(F_SW1, 0.3, 4.3)
F_SW1.q(gb, 1.4, 3.2, 0.15, 0.0, 2.6, GL_DOOR)
singles(F_SW2, [2.2, 6.4])

# the south-south-east face (on the forecourt and the railway): windows, the stack of balconies in the middle (u -5.5 to
# 1.1) under the sign disc, a recessed bay at u 4.6 to 7.1, and the grey panel at the east end (Street View, Aug 2024)
blue(F_SSE, 0.3, 2.8)
F_SSE.q(gb, 0.8, 2.3, 0.15, 0.0, 2.6, GL_DOOR)
pairs(F_SSE, [5.6, 11.2])
singles(F_SSE, [19.4], w=1.0)
for z0 in (1.0, 3.9, 7.0):                                    # (the east part's storeys lie lower: Street View, satellite)
    for c in (34.55, 37.55, 40.9, 44.35, 46.85):
        F_SSE.q(wb, c - 0.89, c + 0.89, 0.03, z0 - 0.09, z0 + 1.54, FRAME)
        F_SSE.q(gb, c - 0.8, c + 0.8, 0.06, z0, z0 + 1.45, GL)
singles(F_SSE, [28.6], w=0.8)
F_SSE.box(wb, 49.3, 51.8, 0.0, 0.1, 0.0, PAR, GREYP)


def recess(f, s0, s1, depth, z1, doors=True):
    """A bay set back `depth` into the wall from the ground to z1, its back wall white with a door on each storey, the
    floors' slabs across it and white pilasters at its front."""
    f.q(wb, s0, s1, -depth, 0.0, z1, WHITE)                                        # the back wall
    wb.quad(f.p(s0, -depth, 0.0), f.p(s0, 0.0, 0.0), f.p(s0, 0.0, z1), f.p(s0, -depth, z1), WHITE)
    wb.quad(f.p(s1, 0.0, 0.0), f.p(s1, -depth, 0.0), f.p(s1, -depth, z1), f.p(s1, 0.0, z1), WHITE)
    wb.quad(f.p(s0, -depth, z1), f.p(s1, -depth, z1), f.p(s1, 0.0, z1), f.p(s0, 0.0, z1), SOFFIT)
    wb.quad(f.p(s0, 0.0, 0.0), f.p(s1, 0.0, 0.0), f.p(s1, -depth, 0.0), f.p(s0, -depth, 0.0), STEP)
    for fl in (1, 2):
        z = FLOORS[fl]
        f.box(wb, s0, s1, -depth, 0.05, z - 0.25, z, WHITE, bottom=True)
        f.box(wb, s0 + 0.1, s1 - 0.1, -0.05, 0.0, z, z + 1.0, WHITE, top=True)     # the balcony's solid front
    if doors:
        m = (s0 + s1) / 2
        for fl in (0, 1, 2):
            z = FLOORS[fl]
            f.q(wb, m - 0.9, m + 0.9, -depth + 0.03, z, z + 2.6, WOOD)
            f.q(gb, s0 + 0.4, s0 + 1.4, -depth + 0.03, z + 0.9, z + 2.4, GL)
            f.q(gb, s1 - 1.4, s1 - 0.4, -depth + 0.03, z + 0.9, z + 2.4, GL)
    for s in (s0 + 1.8, s1 - 1.8):
        f.box(wb, s - 0.2, s + 0.2, -0.3, 0.05, 0.0, z1, WHITE)


recess(F_SSE, 20.8, 27.4, 1.6, ROOF - 0.1)
recess(F_SSE, 30.9, 33.4, 1.2, ROOF - 0.1, doors=False)
F_SSE.q(gb, 31.4, 32.9, -1.15, 0.9, 8.6, GL)
recess(F_NNW, 2.5, 6.5, 1.5, ROOF - 0.1)
# the sign disc on the parapet over the balconies (left blank)
for k in range(16):
    a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
    def dp(a, r=0.62):
        s = 24.1 + r * math.cos(a)
        return F_SSE.p(s, 0.08, 9.9 + r * math.sin(a))
    wb.face([F_SSE.p(24.1, 0.08, 9.9), dp(a0), dp(a1)], SIGN)

# ------------------------------------------------------------------------------------------------ the curved front
# Thirteen panes of blue-grey glass in silver mullions over the first and second storeys, bowed 1.4 m out; under them
# the ground storey stands back behind yellow columns, red doors on a landing up three steps; the sign disc over the
# middle (Google Maps photo, Feb 2020)
ZSOF = 3.2                     # the entrance's soffit (its storey lower than the base's: the Feb 2020 photo)
ZG0, ZG1 = ZSOF + 0.3, ROOF - 0.1
VBACK = ARCV - 1.6
for i in range(NARC):
    a, b = ARC[i], ARC[i + 1]
    # the plinth under the landing, the slab edge over the ground storey, the glass, the parapet band over it
    quad(wb, (a[0], a[1], ZB), (b[0], b[1], ZB), (b[0], b[1], 0.45), (a[0], a[1], 0.45), WHITE)
    quad(wb, (a[0], a[1], ZSOF), (b[0], b[1], ZSOF), (b[0], b[1], ZG0), (a[0], a[1], ZG0), WHITE)
    gb.quad(P(a[0], a[1], ZG0), P(b[0], b[1], ZG0), P(b[0], b[1], ZG1), P(a[0], a[1], ZG1), GL_FRONT)
    quad(wb, (a[0], a[1], ZG1), (b[0], b[1], ZG1), (b[0], b[1], PAR), (a[0], a[1], PAR), WHITE)
    # the soffit over the ground storey, from the slab edge back to the doors
    quad(wb, (a[0], a[1], ZSOF), (a[0], VBACK, ZSOF), (b[0], VBACK, ZSOF), (b[0], b[1], ZSOF), SOFFIT)
    # the landing
    quad(wb, (a[0], VBACK, 0.45), (a[0], a[1], 0.45), (b[0], b[1], 0.45), (b[0], VBACK, 0.45), STEP)
# the mullions at the panes' joints and a transom at the second floor
for i in range(NARC + 1):
    u, v = ARC[i]
    du = -0.06
    ubox(wb, u - 0.06, u + 0.06, v - 0.05, v + 0.2, ZG0, ZG1, MULL)
for i in range(NARC):
    a, b = ARC[i], ARC[i + 1]
    for k in range(1, 6):
        z = ZG0 + (ZG1 - ZG0) * k / 6
        quad(wb, (a[0], a[1] + 0.06, z - 0.05), (b[0], b[1] + 0.06, z - 0.05), (b[0], b[1] + 0.06, z + 0.05), (a[0], a[1] + 0.06, z + 0.05), MULL)
# the doors' wall behind, its ends to the wings
quad(wb, (ARC0, VBACK, 0.45), (ARC1, VBACK, 0.45), (ARC1, VBACK, ZSOF), (ARC0, VBACK, ZSOF), WHITE)
for k in range(5):
    um = ARC1 + (ARC0 - ARC1) * (k + 0.5) / 5
    quad(wb, (um + 1.3, VBACK + 0.03, 0.45), (um - 1.3, VBACK + 0.03, 0.45), (um - 1.3, VBACK + 0.03, 3.0), (um + 1.3, VBACK + 0.03, 3.0), DOOR)
for uu in (ARC0, ARC1):
    quad(wb, (uu, VBACK, 0.0), (uu, ARCV, 0.0), (uu, ARCV, ZSOF), (uu, VBACK, ZSOF), WHITE)
# yellow columns along the front
for i in (1, 4, 9, 12):
    u, v = ARC[i]
    x, y = XY(u, v - 0.4)
    wb.lathe(x, y, [(0.32, 0.45, YELLOW), (0.32, ZSOF, YELLOW)], seg=10)
# three steps up to the landing, following the bow
for k in range(3):
    d0, d1 = 0.4 * (3 - k), 0.4 * (2 - k)
    z = 0.15 * (k + 1)
    for i in range(NARC):
        a, b = ARC[i], ARC[i + 1]
        if i in (0, NARC - 1):
            continue
        quad(wb, (a[0], a[1] + d0, z - 0.15), (b[0], b[1] + d0, z - 0.15), (b[0], b[1] + d0, z), (a[0], a[1] + d0, z), STEP)
        quad(wb, (a[0], a[1] + d0, z), (b[0], b[1] + d0, z), (b[0], b[1] + d1, z), (a[0], a[1] + d1, z), STEP)
# the sign disc over the middle pane (blank)
um, vm = ARC[NARC // 2]
for k in range(16):
    a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
    wb.face([P(um, vm + 0.3, 10.35), P(um + 1.0 * math.cos(a0), vm + 0.3, 10.35 + 1.0 * math.sin(a0)),
             P(um + 1.0 * math.cos(a1), vm + 0.3, 10.35 + 1.0 * math.sin(a1))], SIGN)

# ================================================================================================ the dome
def ray_len(th):
    """Distance from the crown's centre to the octagon along bearing th (frame angle)."""
    dx, dy = math.cos(th), math.sin(th)
    best = 1e9
    for i in range(len(OCT)):
        (ax, ay), (bx, by) = OCT[i], OCT[(i + 1) % len(OCT)]
        ex, ey = bx - ax, by - ay
        den = dx * ey - dy * ex
        if abs(den) < 1e-9:
            continue
        t = ((ax - C[0]) * ey - (ay - C[1]) * ex) / den
        s = ((ax - C[0]) * dy - (ay - C[1]) * dx) / den
        if t > 0 and -1e-6 <= s <= 1 + 1e-6:
            best = min(best, t)
    return best


def surf(jf, s, lift=0.0, dth=0.0):
    """The dome at meridian jf (in meridian steps, fractional allowed) and s (0 at the crown ring, 1 at the eave)."""
    th = TH0 + 2 * math.pi * jf / NM + dth
    L = ray_len(th)
    r = R0 + s * (L - R0)
    g = (1 - (r / L) ** PEXP) / (1 - (R0 / L) ** PEXP)
    f = (jf % 4) / 4
    sag = SAG * math.sin(math.pi * f) * 4 * s * (1 - s) * (L / 30.0)
    u, v = C[0] + r * math.cos(th), C[1] + r * math.sin(th)
    return P(u, v, ZE + (ZR - ZE) * g - sag + lift)


ring = []
for k in range(NR + 1):
    s = k / NR
    off = 0.5 if k % 2 else 0.0
    ring.append([surf(j + off, s) for j in range(NM)])

# the octagon's corners, by their bearing from the crown
corner_th = []
for (cu, cv) in OCT:
    corner_th.append(((math.atan2(cv - C[1], cu - C[0]) - TH0) % (2 * math.pi), P(cu, cv, ZE)))


def corners_between(j):
    a0 = (2 * math.pi * j / NM) % (2 * math.pi)
    a1 = (2 * math.pi * (j + 1) / NM)
    out = []
    for th, p in corner_th:
        t = th if th >= a0 else th + 2 * math.pi
        if a0 < t < a1:
            out.append((t, p))
    return [p for _, p in sorted(out)]


for k in range(NR):
    a, b = ring[k], ring[k + 1]
    for j in range(NM):
        j1 = (j + 1) % NM
        if k % 2 == 0:            # a at whole steps, b staggered half a step on
            tri_up(db, a[j], a[j1], b[j], GOLD)
            tri_up(db, b[j], a[j1], b[j1], GOLD)
        else:                     # a staggered, b at whole steps (the last band: b on the octagon, its corners put in)
            cs = corners_between(j) if k == NR - 1 else []
            pts = [b[j]] + cs + [b[j1]]
            for p, q in zip(pts, pts[1:]):
                tri_up(db, p, q, a[j], GOLD)
            tri_up(db, a[j], b[j1], a[j1], GOLD)

# the eight skylight strips from the crown to the eave, a little over the ribs they run along
HW = 0.45
for js in range(0, NM, 8):
    prev = None
    for k in range(NR + 1):
        s = k / NR
        th = TH0 + 2 * math.pi * js / NM
        L = ray_len(th)
        r = R0 + s * (L - R0)
        d = HW / r
        pa = surf(js, s, 0.1, -d)
        pb = surf(js, s, 0.1, d)
        if prev:
            tri_up(db, prev[0], prev[1], pb, SKY)
            tri_up(db, prev[0], pb, pa, SKY)
        prev = (pa, pb)

# the crown ring: a short drum, its cap a shallow disc with a lip
cx, cy = XY(*C)
db.lathe(cx, cy, [(R0 + 0.03, ZR - 0.2, GOLD), (R0 + 0.03, ZR + DRUM, GOLD2), (R0 + 0.3, ZR + DRUM, GOLD2),
                  (R0 + 0.3, ZR + DRUM + 0.18, GOLD2), (R0 - 0.2, ZR + DRUM + 0.25, GOLD2), (0.0, ZR + DRUM + 0.45, GOLD2)], seg=32)

# the gutter: a gold fascia round the octagon over a white curb standing on the roof deck
for i in range(len(OCT)):
    a, b = CURB[i], CURB[(i + 1) % len(OCT)]
    oa, ob = OCT[i], OCT[(i + 1) % len(OCT)]
    quad(wb, (a[0], a[1], ROOF), (b[0], b[1], ROOF), (b[0], b[1], ZE - 0.55), (a[0], a[1], ZE - 0.55), WHITE)
    quad(db, (a[0], a[1], ZE - 0.55), (b[0], b[1], ZE - 0.55), (b[0], b[1], ZE + 0.08), (a[0], a[1], ZE + 0.08), GOLD)
    quad(db, (a[0], a[1], ZE + 0.08), (b[0], b[1], ZE + 0.08), (ob[0], ob[1], ZE), (oa[0], oa[1], ZE), GOLD)

# ================================================================================================ on the roof
# stair heads at the north-west and south-west corners, the stair head behind the south-south-east parapet, the water
# tanks at the north-east corner and air-conditioning units along the walkway (the satellite; Street View; the drone
# photo from the north-east, Dec 2022)
ubox(wb, -30.6, -26.2, 22.2, 26.75, ROOF, 12.6, WHITE)
ubox(wb, -26.0, -22.0, -31.85, -26.8, ROOF, 12.4, WHITE)
ubox(wb, -5.8, 4.6, -31.85, -30.75, ROOF, 11.9, WHITE)
F_HEAD = Face((-5.8, -31.85), (4.6, -31.85))
F_HEAD.q(gb, 1.2, 3.3, 0.03, 11.05, 11.75, GL)
F_HEAD.box(wb, 6.8, 10.3, 0.0, 0.12, 11.3, 12.5, GREYP)
for (u, v) in ((26.2, 27.9), (27.4, 26.4), (27.3, 23.9)):
    x, y = XY(u, v)
    wb.lathe(x, y, [(0.7, ROOF, TANK), (0.7, ROOF + 1.5, TANK), (0.0, ROOF + 1.75, TANK)], seg=10)
AC = [(-12.0, -31.4), (-9.0, -31.4), (6.0, -31.4), (9.5, -31.4), (13.0, -31.4), (20.0, 28.5), (14.0, 28.8), (-3.0, 30.9),
      (-10.0, 30.9), (-14.0, 30.9)]
for (u, v) in AC:
    ubox(wb, u - 0.5, u + 0.5, v - 0.3, v + 0.3, ROOF, ROOF + 0.75, PLANT)
for v in (-14.0, -6.0, 2.0, 10.0):
    ubox(wb, 29.85, 30.7, v - 0.5, v + 0.5, ROOF, ROOF + 0.75, PLANT)
for (u, v) in ((27.5, -30.5), (29.2, -30.5), (29.6, -27.2)):
    ubox(wb, u - 0.6, u + 0.6, v - 0.45, v + 0.45, ZLOW, ZLOW + 0.9, PLANT)

# ================================================================================================ the grounds
# the compound's paving, the car parks to the south-west, north-north-west and south-south-east, inside the service
# roads round it; on the ground, in pieces of 8.5 m or less


def inside(p, poly):
    x, y = p
    c = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


GU0, GU1, GV0, GV1 = -52.0, 33.0, -40.0, 43.0
nu, nv = int(math.ceil((GU1 - GU0) / 8.5)), int(math.ceil((GV1 - GV0) / 8.5))
for i in range(nu):
    for j in range(nv):
        u0, u1 = GU0 + (GU1 - GU0) * i / nu, GU0 + (GU1 - GU0) * (i + 1) / nu
        v0, v1 = GV0 + (GV1 - GV0) * j / nv, GV0 + (GV1 - GV0) * (j + 1) / nv
        if all(inside(p, BASE) for p in ((u0, v0), (u1, v0), (u1, v1), (u0, v1), ((u0 + u1) / 2, (v0 + v1) / 2))):
            continue
        quad(yb, (u0, v0, 0.05), (u1, v0, 0.05), (u1, v1, 0.05), (u0, v1, 0.05), PAVE)

# the trees inside the site's 100 m (the vegetation plants nothing else there), from the satellite, in site metres: the
# one on the south-west car park, the clumps to the west and north-west, the big trees south of the forecourt road, the
# clump between the next building and the roundabout, the oil palm between the sheds and the railway
plants = [("tree", -51.6, 8.5, 0.9), ("tree", -60.0, -6.0, 0.8), ("tree", -85.0, 25.0, 1.0), ("tree", -78.0, 15.0, 1.0),
          ("tree", -88.0, 13.0, 0.9), ("tree", -70.0, 33.0, 0.9), ("tree", -59.0, 37.0, 0.8), ("tree", -46.0, -60.0, 1.0),
          ("tree", -14.0, -64.0, 1.1), ("tree", 60.0, 40.0, 0.9), ("tree", 66.0, 30.0, 0.9), ("tree", 58.0, 27.0, 0.8),
          ("tree", 23.0, -77.0, 0.7), ("palm", 26.0, -81.0, 1.0)]

wb.done()
gb.done()
db.done()
yb.done()
A.write_plants("perez-dome", S, plants)
A.export("perez-dome")
