"""Action Chapel International's Prayer Cathedral, 37 Spintex Road (OSM way 169117992; dedicated 1992, about 8,000
seats): the 110 m hall between Spintex Road and the Motorway, its red-brick front with the white portico and the bell
gable carrying the steel cross, the four brick corner towers with teal glass lanterns and pyramid caps, the long grey
roof over the cream gable, the side elevations with their brick cross gables, the stage block at the back, the annexes
built against the sides, and the forecourt in front with its rock fountain.

References (looked at only; docs/hero/landmarks/action-chapel.md): Google Street View on Spintex Road (Aug 2024), the
front from three panoramas; the one at 5.6243256,-0.1642825 (heading 342.6, pitch 5, fov 30) is the measuring camera;
visitors' photos on Google Maps (the front close up, Oct 2017, when a glass lantern stood where the cross is; the west
annex's entrance, Feb 2018 and Nov 2021; the front from the south-west in sun, Sept 2024); a visitor's photosphere in
the west car park (Dec 2017), the west elevation; Street View from the Motorway (Aug 2024), the back behind trees; the
satellite (Google 2026 at zoom 21, Esri).

Sizes. The plan is OSM's outline read with the satellite, in a frame turned to bearing 342.2 deg (the outline's long
axis): n along it to the north-north-west (the back), e across it to the east-north-east, metres from the site's
anchor. The four towers stand on the outline's corner notches (n -22.85 and +18.8, e +-26.5, 5.8 m square); the side
walls step out 1.8 m for a 12.5 m bay in the middle of each side, where a brick gable stands over the aisle; the front
is canted (the outline's chamfers) behind brick wings on the two Open Buildings footprints along them, the portico on
the outline's front bay. The satellite puts the roof's eaves at e +-22.8 (its lean of about 1.5 m taken out) and its
gable ends at n -26 and +24. Heights from the measuring camera: its focal length fitted on the two front towers
(1535 px, which then puts the two back towers where they are seen, to 2 px), its height 3.3 m over the hall's ground
(the game's terrain); a second panorama (south-west, Aug 2024) gives the same tower and cross heights to a pixel. The
towers' brick shafts 13.4 m, the glass lanterns to 16.5, the caps to 18.4; the roof's eaves 10.9 and ridge 16.4; the
wings' cornice 9.35, their windows 3.1-4.7 and 6.3-7.9; the portico's floor 2.0 up, its entablature 7.4-8.5; the bell
gable's pediment 11.55-12.6, its upper stage's cornice 15.1 and the cross 5.75 m over it, 3.9 m across; the side
gables' clipped tops about 14 m (the photosphere). Colours from the sunlit photos (brick #8e5038, cream #e2d2a2, the
gable #d9cba6, teal glass, grey-green caps) and the satellite (the roof #b4b4a8, the brown wing roofs).

The model: ground-midac-* stands rigid on the mean ground under the hall; drape_ac-grounds (the forecourt island and
plaza, lawns, kerbs, the chequered paving, the car parks' islands) hugs the terrain. Walls run 3 m below ground. Signs,
the inscription over the portico, the gold emblems, the empty flagpoles and the gilt hands on the rock fountain are
left out. Every tree and palm inside the model's bounds goes to the game's vegetation (A.write_plants), the clipped
bushes before the terrace to its hedges.

Guessed (not seen in any reference): the back of the hall and the stage block's walls (the Motorway view shows a cream
block with brick bands behind trees), the side faces under the annexes, the rear chamfers, the roof decks over the
aisles, the east side's entrance front (mirrored from the west's), the annexes' faces against the car parks.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

LID = "action-chapel"
A.reset()
S = A.site(LID)

# ------------------------------------------------------------------------------------------------ frame
BEAR = math.radians(342.2)
NA = (math.sin(BEAR), math.cos(BEAR))      # n: along the hall, to the back (north-north-west)
EA = (NA[1], -NA[0])                       # e: across, east-north-east (e, n is right-handed like x, y)


def XY(e, n):
    return (EA[0] * e + NA[0] * n, EA[1] * e + NA[1] * n)


def P(e, n, z):
    x, y = XY(e, n)
    return (x, y, z)


def EN(x, y):
    return (x * EA[0] + y * EA[1], x * NA[0] + y * NA[1])


def newell(pts):
    nx = ny = nz = 0.0
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    return nx, ny, nz


def F(b, pts, mat, out=None):
    """A face from (e, n, z) points; with `out` (a direction in the frame) turned to face it."""
    if out is not None:
        nx, ny, nz = newell(pts)
        if nx * out[0] + ny * out[1] + nz * out[2] < 0:
            pts = pts[::-1]
    b.face([P(*p) for p in pts], mat)


def hexa(b, c, mat, top=True, bottom=False, sides=(0, 1, 2, 3)):
    """Eight corners (e, n, z), the bottom ring then the top; faces turned outwards."""
    cen = [sum(p[i] for p in c) / 8 for i in range(3)]
    ring = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    faces = [ring[k] for k in sides] + ([(4, 5, 6, 7)] if top else []) + ([(3, 2, 1, 0)] if bottom else [])
    for f in faces:
        pts = [c[i] for i in f]
        fc = [sum(p[i] for p in pts) / 4 for i in range(3)]
        F(b, pts, mat, out=(fc[0] - cen[0], fc[1] - cen[1], fc[2] - cen[2]))


def box(b, e0, e1, n0, n1, z0, z1, mat, top=True, bottom=False):
    hexa(b, [(e0, n0, z0), (e1, n0, z0), (e1, n1, z0), (e0, n1, z0), (e0, n0, z1), (e1, n0, z1), (e1, n1, z1), (e0, n1, z1)],
         mat, top, bottom)


class Seg:
    """A wall line from a to c (e, n); outwards is to the right of travel (rings counter-clockwise)."""

    def __init__(self, a, c):
        self.a = a
        dx, dy = c[0] - a[0], c[1] - a[1]
        self.L = math.hypot(dx, dy)
        self.t = (dx / self.L, dy / self.L)
        self.o = (self.t[1], -self.t[0])

    def p(self, s, d, z):
        return (self.a[0] + self.t[0] * s + self.o[0] * d, self.a[1] + self.t[1] * s + self.o[1] * d, z)

    def out(self):
        return (self.o[0], self.o[1], 0.0)

    def quad(self, b, s0, s1, d, z0, z1, mat):
        F(b, [self.p(s0, d, z0), self.p(s1, d, z0), self.p(s1, d, z1), self.p(s0, d, z1)], mat, out=self.out())

    def poly(self, b, sz, d, mat):
        F(b, [self.p(s, d, z) for s, z in sz], mat, out=self.out())

    def box(self, b, s0, s1, d0, d1, z0, z1, mat, top=True, back=False, bottom=False):
        """A box standing out from the wall: its face, two ends, top (and back, bottom)."""
        c = [self.p(s0, d0, z0), self.p(s1, d0, z0), self.p(s1, d1, z0), self.p(s0, d1, z0),
             self.p(s0, d0, z1), self.p(s1, d0, z1), self.p(s1, d1, z1), self.p(s0, d1, z1)]
        hexa(b, c, mat, top, bottom, sides=(0, 1, 2, 3) if back else (1, 2, 3))


def arch(sc, hw, z0, zs, n=6):
    """An arched opening's outline (s, z): sides from z0 to the springing zs, a half circle over."""
    pts = [(sc - hw, z0), (sc + hw, z0)]
    for k in range(n + 1):
        a = math.pi * k / n
        pts.append((sc + hw * math.cos(a), zs + hw * math.sin(a)))
    return pts


def half_disc(sc, zc, r, n=8):
    return [(sc + r * math.cos(math.pi * k / n), zc + r * math.sin(math.pi * k / n)) for k in range(n + 1)]


# ------------------------------------------------------------------------------------------------ looks
BRICK = A.op("brick", "#8e5038", rough=0.85, wear=0.2)
CREAM = A.op("render", "#e2d2a2", rough=0.8, wear=0.3)          # the annexes, aisles and stage block
GABLE = A.op("render", "#d9cba6", rough=0.8, wear=0.3)          # the hall's gable ends
WHITE = A.op("render", "#eeede7", rough=0.7, wear=0.25)         # cornices, quoins, columns, copings
ROOF = A.op("ribbed", "#b4b4a8", rough=0.5, metal=0.4, wear=0.3)  # the hall's roof
VERGE = A.op("metal", "#9fa29c", rough=0.5, metal=0.4, wear=0.2)  # its fascias and barge boards
ROOFB = A.op("ribbed", "#9b5c45", rough=0.6, metal=0.3, wear=0.3)  # the wings' and annexes' brown roofs
ROOFL = A.op("ribbed", "#babbab", rough=0.5, metal=0.4, wear=0.3)  # the stage block's lighter roof
DECK = A.op("concrete", "#bdb6a4", rough=0.9, wear=0.4)         # flat roofs
GLASS = A.gl("#27333a", 0.4, rooms=True)
TEAL = A.gl("#5f8c87", 0.55)                                     # the towers' lanterns
FRAME = A.op("metal", "#5b6463", rough=0.45, metal=0.6)         # their frames, window mullions
CAP = A.op("metal", "#6f786a", rough=0.5, metal=0.5, wear=0.2)  # the pyramid caps
CROSS = A.op("metal", "#c4c4c2", rough=0.4, metal=0.8)
GOLD = A.op("metal", "#b8913e", rough=0.35, metal=0.9)          # capitals, railings
STEP = A.op("stone", "#d6cebd", rough=0.85, wear=0.35)
PAVE = A.op("stone", "#e6dcc4", rough=0.85, wear=0.35)          # the plaza
PAVE2 = A.op("stone", "#cfc4ab", rough=0.85, wear=0.35)         # paths and borders
CHEQ = A.op("tile", "#c7bba3", rough=0.8, wear=0.35)            # the chequered terraces by the wings
KERB = A.op("concrete", "#e4e2dc", rough=0.8, wear=0.3)
LAWN = A.op("lawn", "#6f8c45")
ROCK = A.op("stone", "#4e4d4b", rough=0.9, wear=0.2)
WATER = A.op("tile", "#4f8e98", rough=0.08)

ZB = -3.0                    # walls run this far below the ground
ob = A.Builder("ground-midac-hall")
gb = A.Builder("ground-midac-glass")
rb = A.Builder("ground-midac-roofs")
db = A.Builder("drape_ac-grounds")

# ================================================================================================ the hall's roof
EW = 22.3                    # the nave's side walls
EV = 22.8                    # its eaves
ZE, ZR = 10.9, 16.4          # eaves and ridge
NF, NB = -26.0, 24.0         # its gable ends
OV = 0.6                     # the roof over the gables
SL = (ZR - ZE) / EV


def zroof(e):
    return ZE + (EV - abs(e)) * SL


for sgn in (-1, 1):
    F(rb, [(sgn * EV, NF - OV, ZE), (sgn * EV, NB + OV, ZE), (0, NB + OV, ZR), (0, NF - OV, ZR)], ROOF, out=(sgn * 0.3, 0, 1))
    F(ob, [(sgn * EV, NF - OV, ZE - 0.35), (sgn * EV, NB + OV, ZE - 0.35), (sgn * EV, NB + OV, ZE), (sgn * EV, NF - OV, ZE)],
      VERGE, out=(sgn, 0, 0))
    for nn, sg in ((NF - OV, -1), (NB + OV, 1)):
        F(ob, [(sgn * EV, nn, ZE - 0.4), (0, nn, ZR - 0.4), (0, nn, ZR), (sgn * EV, nn, ZE)], VERGE, out=(0, sg, 0))
# a ridge cap
F(rb, [(-0.25, NF - OV, ZR - 0.06), (0.25, NF - OV, ZR - 0.06), (0.25, NB + OV, ZR - 0.06), (-0.25, NB + OV, ZR - 0.06)], VERGE, out=(0, 0, 1))
# the cream gable ends, and the brick side walls over the aisles
for nn, sg in ((NF, -1), (NB, 1)):
    F(ob, [(-EW, nn, 7.5), (EW, nn, 7.5), (EW, nn, zroof(EW)), (0, nn, ZR), (-EW, nn, zroof(EW))], GABLE, out=(0, sg, 0))
for sgn in (-1, 1):
    F(ob, [(sgn * EW, NF, 7.8), (sgn * EW, NB, 7.8), (sgn * EW, NB, zroof(EW)), (sgn * EW, NF, zroof(EW))], BRICK, out=(sgn, 0, 0))

# ================================================================================================ the towers
TS = 2.9                     # half the brick shaft
TZ = 13.0                    # the shaft's top, under its cornice
TOWERS = [(-26.5, -22.85), (26.5, -22.85), (-26.5, 18.8), (26.5, 18.8)]


def tower(ce, cn):
    box(ob, ce - TS, ce + TS, cn - TS, cn + TS, ZB, TZ, BRICK)
    for (sd, axis) in ((-1, 'e'), (1, 'e'), (-1, 'n'), (1, 'n')):
        # three narrow windows up each face
        for z0 in (3.4, 7.0, 10.4):
            if axis == 'e':
                ee = ce + sd * (TS + 0.03)
                F(gb, [(ee, cn - 0.4, z0), (ee, cn + 0.4, z0), (ee, cn + 0.4, z0 + 1.5), (ee, cn - 0.4, z0 + 1.5)], GLASS, out=(sd, 0, 0))
            else:
                nn = cn + sd * (TS + 0.03)
                F(gb, [(ce - 0.4, nn, z0), (ce + 0.4, nn, z0), (ce + 0.4, nn, z0 + 1.5), (ce - 0.4, nn, z0 + 1.5)], GLASS, out=(0, sd, 0))
    box(ob, ce - TS - 0.22, ce + TS + 0.22, cn - TS - 0.22, cn + TS + 0.22, TZ, TZ + 0.4, WHITE, bottom=True)
    z = TZ + 0.4
    box(ob, ce - 2.05, ce + 2.05, cn - 2.05, cn + 2.05, z, z + 0.25, FRAME)
    # the lantern: a wide glass box, a sloped glass skirt, a narrower glass box, mullions at the corners and middles
    L1, L2 = 1.95, 1.4
    z1, z2, z3, z4 = z + 0.25, 15.1, 15.5, 16.5
    box(gb, ce - L1, ce + L1, cn - L1, cn + L1, z1, z2, TEAL, top=False)
    corners = lambda h: [(ce - h, cn - h), (ce + h, cn - h), (ce + h, cn + h), (ce - h, cn + h)]
    lo, hi = corners(L1), corners(L2)
    for k in range(4):
        a, b_ = lo[k], lo[(k + 1) % 4]
        c, d = hi[(k + 1) % 4], hi[k]
        F(gb, [(a[0], a[1], z2), (b_[0], b_[1], z2), (c[0], c[1], z3), (d[0], d[1], z3)], TEAL, out=(a[0] + b_[0] - 2 * ce, a[1] + b_[1] - 2 * cn, 1))
    box(gb, ce - L2, ce + L2, cn - L2, cn + L2, z3, z4, TEAL, top=False)
    for (h, za, zb) in ((L1, z1, z2), (L2, z3, z4)):
        for s in (-1, 0, 1):
            for (sd, axis) in ((-1, 'e'), (1, 'e'), (-1, 'n'), (1, 'n')):
                w = 0.08
                if axis == 'e':
                    ee = ce + sd * (h + 0.02)
                    F(ob, [(ee, cn + s * (h - w) - w, za), (ee, cn + s * (h - w) + w, za), (ee, cn + s * (h - w) + w, zb), (ee, cn + s * (h - w) - w, zb)], FRAME, out=(sd, 0, 0))
                else:
                    nn = cn + sd * (h + 0.02)
                    F(ob, [(ce + s * (h - w) - w, nn, za), (ce + s * (h - w) + w, nn, za), (ce + s * (h - w) + w, nn, zb), (ce + s * (h - w) - w, nn, zb)], FRAME, out=(0, sd, 0))
    box(ob, ce - 1.75, ce + 1.75, cn - 1.75, cn + 1.75, z4, z4 + 0.15, CAP, bottom=True)
    ap = (ce, cn, 18.4)
    for k in range(4):
        a, b_ = corners(1.75)[k], corners(1.75)[(k + 1) % 4]
        F(ob, [(a[0], a[1], z4 + 0.15), (b_[0], b_[1], z4 + 0.15), ap], CAP, out=(a[0] + b_[0] - 2 * ce, a[1] + b_[1] - 2 * cn, 1))


for ce, cn in TOWERS:
    tower(ce, cn)

# ================================================================================================ the front: wings, apse, link
# the canted front of the hall behind the wings: two roof planes rising from the wings' eaves along the chamfers (the
# satellite's grey wedge, its ridge down the middle), a brick pediment facing the forecourt behind the bell gable (the
# 2017 photo; Street View sees its west slope rise from the wings' cornice at 23 deg), the nave's gable over the back
QW, QE, QN = (-24.0, -7.5), (24.0, 6.0), (-26.0, -45.0)     # the chamfers' ends (e at n -26 and -45)
ZQ, KQ = 9.3, 0.20                                          # the eaves, the pitch (rise a metre)


def qplane(side):
    """(origin (e, n), inward unit normal) of the plane rising from a chamfer's eave line."""
    a, c = ((QW[0], QN[0]), (QW[1], QN[1])) if side < 0 else ((QE[0], QN[0]), (QE[1], QN[1]))
    dx, dy = c[0] - a[0], c[1] - a[1]
    L = math.hypot(dx, dy)
    nrm = (-dy / L, dx / L) if side < 0 else (dy / L, -dx / L)
    if nrm[0] * -side < 0:
        nrm = (-nrm[0], -nrm[1])
    return a, nrm


def zq(side, e, n):
    a, nr = qplane(side)
    return ZQ + KQ * ((e - a[0]) * nr[0] + (n - a[1]) * nr[1])


def ridge_e(n):
    """Where the two planes meet at n (bisection on e)."""
    lo, hi = -6.0, 6.0
    for _ in range(40):
        m = (lo + hi) / 2
        if zq(-1, m, n) < zq(1, m, n):
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


RF = (ridge_e(QN[1]), QN[1])
RB = (ridge_e(QN[0]), QN[0])
for side, (e0, e1) in ((-1, QW), (1, QE)):
    pts = [(e0, QN[0], ZQ), (e1, QN[1], ZQ), (RF[0], RF[1], zq(side, *RF)), (RB[0], RB[1], zq(side, *RB))]
    F(rb, pts, ROOF, out=(-side * 0.3, 0, 1))
    F(ob, [(e0, QN[0], ZQ - 0.3), (e1, QN[1], ZQ - 0.3), (e1, QN[1], ZQ), (e0, QN[0], ZQ)], VERGE, out=(side, -0.5, 0))
# the brick pediment over the front, behind the bell gable, under its own short gabled roof (23 deg)
PH, PZ_ = 6.5, 12.0
pe0, pe1, pc_ = -0.35 - PH, -0.35 + PH, -0.35
F(ob, [(QW[1], QN[1], 8.6), (QE[1], QN[1], 8.6), (QE[1], QN[1], ZQ), (pe1, QN[1], ZQ), (pc_, QN[1], PZ_), (pe0, QN[1], ZQ), (QW[1], QN[1], ZQ)],
  BRICK, out=(0, -1, 0))
for e_ in (pe0, pe1):
    F(ob, [(e_, QN[1] - 0.12, ZQ - 0.1), (pc_, QN[1] - 0.12, PZ_ - 0.1), (pc_, QN[1] - 0.12, PZ_ + 0.22), (e_, QN[1] - 0.12, ZQ + 0.22)], WHITE, out=(0, -1, 0))
    F(rb, [(e_, QN[1] - 0.2, ZQ), (e_, QN[1] + 5.0, ZQ), (pc_, QN[1] + 5.0, PZ_), (pc_, QN[1] - 0.2, PZ_)], ROOF, out=(e_ - pc_, 0, 3))
F(ob, [(pe0, QN[1] + 5.0, ZQ), (pe1, QN[1] + 5.0, ZQ), (pc_, QN[1] + 5.0, PZ_)], BRICK, out=(0, 1, 0))
F(rb, [(QW[0], QN[0], 8.9), (QW[1], QN[1], 8.9), (QE[1], QN[1], 8.9), (QE[0], QN[0], 8.9)], DECK, out=(0, 0, 1))

ZW = 8.75                    # the wings' walls, under a white cornice to 9.35
WINGS = {
    -1: dict(ring=[(-29.4, -25.9), (-30.8, -35.1), (-19.0, -47.0), (-8.3, -47.0), (-7.5, -45.0), (-13.0, -38.6), (-24.0, -26.0)],
             faces=[(0, 1), (1, 2)], link=(2, 3), bar=[(-27.0, -31.4), (-30.8, -35.1), (-19.0, -47.0), (-15.2, -43.2)]),
    1: dict(ring=[(29.4, -25.9), (24.0, -26.0), (12.5, -38.6), (6.0, -45.0), (6.5, -48.0), (19.9, -48.9), (32.6, -35.1)],
            faces=[(5, 6), (6, 0)], link=(4, 5), bar=[(28.1, -30.9), (15.4, -44.7), (19.9, -48.9), (32.6, -35.1)]),
}
ZT = 2.0                     # the terrace and the portico's floor
WROWS = [(3.1, 4.7), (6.3, 7.9)]


def window_rows(sg, s0, s1, rows, w, pitch, mull=True):
    """Windows along a wall: (z0, z1) rows, each window w wide, one every `pitch` metres, centred in [s0, s1]."""
    n = max(1, int((s1 - s0) / pitch))
    for k in range(n):
        sc = s0 + (s1 - s0) * (k + 0.5) / n
        for z0, z1 in rows:
            sg.quad(gb, sc - w / 2, sc + w / 2, 0.03, z0, z1, GLASS)
            if mull:
                sg.quad(ob, sc - 0.05, sc + 0.05, 0.06, z0, z1, FRAME)
            sg.quad(ob, sc - w / 2 - 0.1, sc + w / 2 + 0.1, 0.07, z0 - 0.18, z0, WHITE)      # a sill


for side, wd in WINGS.items():
    ring = wd["ring"]
    for i, j in wd["faces"]:
        sg = Seg(ring[i], ring[j])
        sg.quad(ob, 0, sg.L, 0.0, ZB, ZW, BRICK)
        sg.box(ob, -0.15, sg.L + 0.15, 0.0, 0.2, ZW, ZW + 0.6, WHITE)
        window_rows(sg, 0.8, sg.L - 0.8, WROWS, 2.3, 3.3)
    # the face to the forecourt: brick with two rows of windows, and next to the portico a recessed glazed bay
    i, j = wd["link"]
    sg = Seg(ring[i], ring[j])
    g0, g1 = (sg.L - 3.0, sg.L) if side < 0 else (0.0, 3.0)          # the glazed bay, by the portico
    w0, w1 = (0.0, g0) if side < 0 else (g1, sg.L)
    GZ = ZW - 0.55
    sg.quad(ob, w0, w1, 0.0, ZB, ZW, BRICK)
    sg.quad(ob, g0, g1, 0.0, ZB, ZT, BRICK)
    sg.quad(ob, g0, g1, 0.0, GZ, ZW, BRICK)
    sg.box(ob, -0.15, sg.L + 0.15, 0.0, 0.2, ZW, ZW + 0.6, WHITE)
    window_rows(sg, w0 + 0.3, w1 - 0.3, WROWS, 2.0, 2.5)
    sg.quad(gb, g0, g1, -0.8, ZT, GZ, GLASS)
    for s_ in (g0 + 0.1, (g0 + g1) / 2, g1 - 0.1):
        sg.box(ob, s_ - 0.06, s_ + 0.06, -0.8, -0.7, ZT, GZ, FRAME, top=False)
    sg.box(ob, g0, g1, -0.8, -0.65, 5.0, 5.25, FRAME)
    for s_ in (g0, g1):
        F(ob, [sg.p(s_, 0, ZT), sg.p(s_, -0.8, ZT), sg.p(s_, -0.8, GZ), sg.p(s_, 0, GZ)], BRICK, out=(sg.t[0] * (1 if s_ == g0 else -1), sg.t[1] * (1 if s_ == g0 else -1), 0))
    F(ob, [sg.p(g0, 0, GZ), sg.p(g1, 0, GZ), sg.p(g1, -0.8, GZ), sg.p(g0, -0.8, GZ)], WHITE, out=(0, 0, -1))
    # the roof: a low brown hip over the bar, a brown deck over the rest, both behind the cornice
    rb.polygon([XY(*p) for p in A.ccw(ring)], ZW + 0.3, ROOFB)
    bar = A.ccw([XY(*p) for p in wd["bar"]])
    rb.hip_roof(A.offset_ring(bar, -0.3), ZW + 0.35, 0.5, 0.0, ROOFB)

# ================================================================================================ the portico and bell gable
BE0, BE1 = -8.3, 6.5         # the outline's bay: the portico's floor
PE0, PE1 = -7.8, 6.6         # the portico's entablature
PN0, PN1 = -57.2, -47.0
PC = (PE0 + PE1) / 2         # its middle line
box(ob, BE0, BE1, PN0, PN1, ZB, ZT, STEP)                                                   # the floor
NR = 11                                                                                     # risers up to it
for i in range(NR - 1):
    box(ob, PE0, PE1, PN0 - 0.42 * (i + 1), PN0 - 0.42 * i, ZB, ZT * (NR - 1 - i) / NR, STEP)
# the entrance wall: glass doors behind
F(gb, [(BE0, PN1, ZT), (BE1, PN1, ZT), (BE1, PN1, 7.4), (BE0, PN1, 7.4)], GLASS, out=(0, -1, 0))
# six white columns in two rows, gilt capitals
ZC = 7.4                     # the entablature's foot
for ce in (PC - 5.75, PC, PC + 5.75):
    for cn in (PN0 + 0.8, PN0 + 5.6):
        x, y = XY(ce, cn)
        ob.lathe(x, y, [(0.6, ZT, WHITE), (0.6, ZT + 0.35, WHITE), (0.46, ZT + 0.45, WHITE), (0.4, ZC - 0.55, GOLD), (0.58, ZC, GOLD),
                        (0.0, ZC, GOLD)], seg=10)
# the entablature round the portico (the inscription band left plain), its cornice, the ceiling
box(ob, PE0, PE1, PN0, PN0 + 1.2, ZC, 8.5, CREAM, bottom=True)
for e0, e1 in ((PE0, PE0 + 1.0), (PE1 - 1.0, PE1)):
    box(ob, e0, e1, PN0 + 1.2, PN1, ZC, 8.5, CREAM, bottom=True)
box(ob, PE0 - 0.25, PE1 + 0.25, PN0 - 0.25, PN1, 8.5, 8.8, WHITE, bottom=True)
F(ob, [(PE0 + 1.0, PN0 + 1.2, ZC + 0.2), (PE1 - 1.0, PN0 + 1.2, ZC + 0.2), (PE1 - 1.0, PN1, ZC + 0.2), (PE0 + 1.0, PN1, ZC + 0.2)], WHITE, out=(0, 0, -1))
# the bell gable: a cream stage between white pilasters with two arched windows, a white cornice, a brick pediment
BC = -0.35                   # its middle line (the Street View camera: 0.6 m east of the portico's)
BW, BN0, BN1 = 3.15, -53.6, -50.4
be0, be1 = BC - BW, BC + BW
fr = Seg((be0, BN0), (be1, BN0))                                                           # its front, facing south
ZL0, ZL1 = 8.8, 11.3
box(ob, be0, be1, BN0, BN1, ZL0, ZL1, CREAM)
for s0 in (0.0, 2 * BW - 0.5):
    fr.box(ob, s0, s0 + 0.5, 0.0, 0.12, ZL0, ZL1, WHITE, top=False)
for sc in (BW - 1.65, BW + 1.65):
    fr.poly(gb, arch(sc, 0.4, 9.6, 10.45, 6), 0.03, GLASS)
    fr.poly(ob, arch(sc, 0.6, 9.45, 10.45, 6), 0.015, WHITE)
box(ob, be0 - 0.2, be1 + 0.2, BN0 - 0.2, BN1 + 0.2, ZL1, ZL1 + 0.25, WHITE, bottom=True)
PZ0, PZ1 = ZL1 + 0.25, 12.6
fr.poly(ob, [(0.0, PZ0), (2 * BW, PZ0), (BW, PZ1)], 0.0, BRICK)
for side in (-1, 1):
    a = (BW + side * BW, PZ0)
    fr.poly(ob, [(a[0], a[1]), (a[0] - side * 0.3, a[1]), (BW, PZ1 - 0.05), (BW, PZ1 + 0.25)], 0.06, WHITE)
F(ob, [(be0, BN1, PZ0), (be1, BN1, PZ0), (BC, BN1, PZ1)], BRICK, out=(0, 1, 0))
for sd in (-1, 1):                                                                             # the pediment's roof
    F(rb, [(BC + sd * (BW + 0.15), BN0 - 0.25, PZ0 - 0.03), (BC + sd * (BW + 0.15), BN1 + 0.1, PZ0 - 0.03), (BC, BN1 + 0.1, PZ1 + 0.1),
           (BC, BN0 - 0.25, PZ1 + 0.1)], VERGE, out=(sd * 0.4, 0, 1))
# the upper stage: brick with white quoins, an arched window, a white cornice; the steel cross on it
UW, UN0, UN1 = 1.35, -52.8, -50.8
ue0, ue1 = BC - UW, BC + UW
box(ob, ue0, ue1, UN0, UN1, ZL1, 14.85, BRICK)
up = Seg((ue0, UN0), (ue1, UN0))
for s0 in (0.0, 2 * UW - 0.3):
    up.box(ob, s0, s0 + 0.3, 0.0, 0.08, 12.0, 14.85, WHITE, top=False)
up.poly(gb, arch(UW, 0.38, 12.6, 13.55, 6), 0.03, GLASS)
up.poly(ob, arch(UW, 0.56, 12.45, 13.55, 6), 0.015, WHITE)
box(ob, ue0 - 0.18, ue1 + 0.18, UN0 - 0.18, UN1 + 0.18, 14.85, 15.1, WHITE, bottom=True)
CZ0, CZ1, CB0, CB1, CHW, CBW = 15.1, 20.85, 18.75, 19.37, 0.35, 1.95     # the cross: an outline of square steel tubes
cross = [(-CHW, CZ0), (CHW, CZ0), (CHW, CB0), (CBW, CB0), (CBW, CB1), (CHW, CB1), (CHW, CZ1), (-CHW, CZ1), (-CHW, CB1),
         (-CBW, CB1), (-CBW, CB0), (-CHW, CB0)]
CN = (UN0 + UN1) / 2
for k in range(len(cross)):
    (s0, z0), (s1, z1) = cross[k], cross[(k + 1) % len(cross)]
    t = 0.06
    if abs(z1 - z0) < 1e-6:
        box(ob, BC + min(s0, s1) - t, BC + max(s0, s1) + t, CN - 0.17, CN + 0.17, z0 - t, z0 + t, CROSS, bottom=True)
    else:
        box(ob, BC + s0 - t, BC + s0 + t, CN - 0.17, CN + 0.17, min(z0, z1), max(z0, z1), CROSS, top=False)
for z in (16.5, 17.9, 20.1):                                                                  # lattice rungs
    box(ob, BC - CHW, BC + CHW, CN - 0.04, CN + 0.04, z - 0.04, z + 0.04, CROSS, top=False)
for s in (-1.3, -0.65, 0.65, 1.3):
    box(ob, BC + s - 0.04, BC + s + 0.04, CN - 0.04, CN + 0.04, CB0, CB1, CROSS, top=False)

# ================================================================================================ the sides: aisles, cross gables
EO, EX = 27.6, 29.4          # the aisle's face; the cross gable bay's
ZA = 8.6                     # the aisles' parapet
NC0, NC1 = -8.75, 3.7        # the cross gable bay
NCC, NCH = (NC0 + NC1) / 2, (NC1 - NC0) / 2
BAYS = [(-19.95, NC0), (NC1, 15.9)]
for sgn in (-1, 1):
    # the aisle's roof deck, a white coping round it
    rb.polygon([XY(*p) for p in A.ccw([(sgn * EW, -19.95), (sgn * EO, -19.95), (sgn * EO, 15.9), (sgn * EW, 15.9)])], ZA - 0.3, DECK)
    rb.polygon([XY(*p) for p in A.ccw([(sgn * EO, NC0), (sgn * EX, NC0), (sgn * EX, NC1), (sgn * EO, NC1)])], ZA - 0.3, DECK)
    for n0, n1 in BAYS:
        a, c = ((sgn * EO, n0), (sgn * EO, n1)) if sgn > 0 else ((sgn * EO, n1), (sgn * EO, n0))
        sg = Seg(a, c)
        # the upper storey over a colonnade: cream, a white slab edge, windows of four panes
        sg.quad(ob, 0, sg.L, 0.0, 3.6, ZA, CREAM)
        sg.box(ob, -0.05, sg.L + 0.05, 0.0, 0.15, 3.6, 4.0, WHITE, top=True)
        sg.box(ob, -0.05, sg.L + 0.05, 0.0, 0.18, ZA, ZA + 0.25, WHITE, top=True)
        nw = 3
        for k in range(nw):
            sc = sg.L * (k + 0.5) / nw
            sg.quad(gb, sc - 1.1, sc + 1.1, 0.03, 4.9, 7.3, GLASS)
            sg.quad(ob, sc - 0.05, sc + 0.05, 0.06, 4.9, 7.3, WHITE)
            sg.quad(ob, sc - 1.1, sc + 1.1, 0.06, 6.05, 6.15, WHITE)
            sg.box(ob, sc - 1.25, sc + 1.25, 0.0, 0.12, 4.75, 4.9, WHITE)
        # the colonnade: the wall 1.8 m back, glazed, square cream columns at the face
        sg.quad(ob, 0, sg.L, -1.8, ZB, 3.6, CREAM)
        for k in range(nw):
            sc = sg.L * (k + 0.5) / nw
            sg.quad(gb, sc - 1.2, sc + 1.2, -1.77, 0.3, 2.9, GLASS)
        F(ob, [sg.p(0, 0, 3.6), sg.p(sg.L, 0, 3.6), sg.p(sg.L, -1.8, 3.6), sg.p(0, -1.8, 3.6)], CREAM, out=(0, 0, -1))
        for k in range(nw + 1):
            s = min(max(sg.L * k / nw, 0.3), sg.L - 0.3)
            sg.box(ob, s - 0.28, s + 0.28, -0.55, 0.0, ZB, 3.6, CREAM, top=False)
    # the cross gable bay: cream to the parapet with windows, a brick gable over it with a cream half-moon, white copings
    a, c = ((sgn * EX, NC0), (sgn * EX, NC1)) if sgn > 0 else ((sgn * EX, NC1), (sgn * EX, NC0))
    sg = Seg(a, c)
    sg.quad(ob, 0, sg.L, 0.0, ZB, ZA, CREAM)
    sg.box(ob, -0.05, sg.L + 0.05, 0.0, 0.15, 3.6, 4.0, WHITE)
    for k in range(3):
        sc = sg.L * (k + 0.5) / 3
        sg.quad(gb, sc - 1.1, sc + 1.1, 0.03, 4.9, 7.3, GLASS)
        sg.quad(ob, sc - 0.05, sc + 0.05, 0.06, 4.9, 7.3, WHITE)
        sg.quad(ob, sc - 1.1, sc + 1.1, 0.06, 6.05, 6.15, WHITE)
        sg.quad(gb, sc - 1.2, sc + 1.2, 0.03, 0.3, 2.9, GLASS)
    # over the parapet a brick gable standing free, its top clipped flat (the west photosphere: eaves ~10.4 m, top ~14),
    # a cream half-moon at its foot, white copings; 0.5 m thick, its back plain (the roof behind it is the aisle's deck)
    hw, ft = NCH, 1.75                                   # half the bay; half the flat top
    ZG0, ZG1 = 10.4, 14.0
    outline = [(0, ZA), (sg.L, ZA), (sg.L, ZG0), (hw + ft, ZG1), (hw - ft, ZG1), (0, ZG0)]
    sg.poly(ob, outline, 0.0, BRICK)
    sg.poly(ob, outline, -0.5, BRICK)
    sg.poly(ob, half_disc(hw, ZA, 4.0, 12), 0.05, CREAM)
    sg.box(ob, -0.1, sg.L + 0.1, 0.0, 0.2, ZA - 0.05, ZA + 0.2, WHITE)
    for (s0, z0, s1, z1) in ((0, ZG0, hw - ft, ZG1), (hw - ft, ZG1, hw + ft, ZG1), (hw + ft, ZG1, sg.L, ZG0)):
        sg.poly(ob, [(s0, z0), (s1, z1), (s1, z1 + 0.3), (s0, z0 + 0.3)], 0.12, WHITE)
        sg.poly(ob, [(s0, z0), (s1, z1), (s1, z1 + 0.3), (s0, z0 + 0.3)], -0.62, WHITE)
        F(ob, [sg.p(s0, 0.12, z0 + 0.3), sg.p(s1, 0.12, z1 + 0.3), sg.p(s1, -0.62, z1 + 0.3), sg.p(s0, -0.62, z0 + 0.3)], WHITE, out=(0, 0, 1))
    for s_, zz in ((0.0, ZG0), (sg.L, ZG0)):
        F(ob, [sg.p(s_, 0.0, ZA), sg.p(s_, -0.5, ZA), sg.p(s_, -0.5, zz), sg.p(s_, 0.0, zz)], BRICK, out=(sg.t[0] * (-1 if s_ == 0 else 1), sg.t[1] * (-1 if s_ == 0 else 1), 0))

# ================================================================================================ the back: rear chamfers, stage block
RS = [(-29.4, 21.7), (-26.0, 21.9), (-15.3, 34.7), (14.6, 34.7), (26.0, 22.7), (29.4, 21.7)]
ZS = 9.0
rb.polygon([XY(*p) for p in A.ccw(RS + [(0.0, 20.0)])], ZS - 0.3, DECK)
for i, j in ((0, 1), (1, 2), (3, 4), (4, 5)):
    a, c = RS[i], RS[j]
    sg = Seg(c, a)            # (the ring runs clockwise here)
    sg.quad(ob, 0, sg.L, 0.0, ZB, ZS, CREAM)
    sg.box(ob, -0.05, sg.L + 0.05, 0.0, 0.18, ZS, ZS + 0.25, WHITE)
    sg.box(ob, -0.05, sg.L + 0.05, 0.0, 0.15, 3.6, 4.0, WHITE)
    if sg.L > 6:
        window_rows(sg, 0.8, sg.L - 0.8, [(1.0, 3.0), (5.0, 7.4)], 2.0, 3.4)
# the stage block: three storeys, cream with brick bands, a low hipped roof
RB = [(-15.4, 34.7), (14.4, 34.7), (13.6, 53.3), (-15.4, 52.7)]
ZK = 12.6
for i in range(4):
    a, c = RB[i], RB[(i + 1) % 4]
    sg = Seg(a, c)
    sg.quad(ob, 0, sg.L, 0.0, ZB, ZK, CREAM)
    for z0, z1 in ((3.7, 4.3), (7.7, 8.3), (11.7, ZK)):
        sg.quad(ob, 0, sg.L, 0.03, z0, z1, BRICK)
    if i != 0:
        window_rows(sg, 1.0, sg.L - 1.0, [(1.3, 3.0), (5.3, 7.0), (9.3, 11.0)], 1.6, 3.6, mull=False)
rb.hip_roof(A.ccw([XY(*p) for p in RB]), ZK, 2.0, 0.6, ROOFL, fascia=WHITE)

# ================================================================================================ the annexes against the sides
def annex(ring, z_top, roof=None, rise=1.6, faces=None, ground_glass=True):
    """A cream block of one or two storeys: windows on the faces listed, a flat roof with a parapet or a hipped one."""
    ring = A.ccw(ring)
    for i in range(len(ring)):
        if faces is not None and i not in faces:
            continue
        sg = Seg(ring[i], ring[(i + 1) % len(ring)])
        sg.quad(ob, 0, sg.L, 0.0, ZB, z_top, CREAM)
        sg.box(ob, -0.1, sg.L + 0.1, 0.0, 0.18, z_top - 0.35, z_top, WHITE)
        if z_top > 5:
            sg.box(ob, -0.05, sg.L + 0.05, 0.0, 0.12, 3.5, 3.8, WHITE)
            window_rows(sg, 0.6, sg.L - 0.6, [(4.7, 6.3)] + ([(0.6, 2.8)] if ground_glass else []), 1.8, 3.2, mull=False)
        else:
            window_rows(sg, 0.6, sg.L - 0.6, [(0.8, 2.4)], 1.6, 3.4, mull=False)
    if roof is None:
        rb.polygon([XY(*p) for p in ring], z_top - 0.3, DECK)
    else:
        rb.hip_roof([XY(*p) for p in ring], z_top, rise, 0.5, roof, fascia=WHITE)


# west: the entrance annex in the middle bay (its arched gable over the door), a single storey further back
A1 = [(-35.8, -10.6), (-29.4, -10.6), (-29.4, 2.1), (-35.8, 2.1)]
annex(A1, 7.6, faces=[0, 2, 3])
fs = Seg((-35.8, 2.1), (-35.8, -10.6))         # its face to the car park (west)
fs.box(ob, -0.1, fs.L + 0.1, 0.0, 0.2, 3.5, 4.0, WHITE)                    # a white frieze over the shopfront


def frontispiece(sg, sc, hw, z0, zt, zp, za, d=0.5, oc=0.5):
    """An entrance front stood out from a wall (Seg sg, centred at sc, hw half wide): cream between white pilasters to
    zt, a pointed gable to zp with white copings, a white arch springing at za round a cream tympanum with an oculus."""
    sg.box(ob, sc - hw, sc + hw, 0.0, d, z0, zt, CREAM, top=True, bottom=z0 > 0)
    sg.poly(ob, [(sc - hw, zt), (sc + hw, zt), (sc, zp)], d, CREAM)
    for sd in (-1, 1):
        sg.poly(ob, [(sc + sd * hw, zt), (sc + sd * (hw + 0.2), zt - 0.15), (sc, zp + 0.22), (sc, zp)], d + 0.06, WHITE)
        sg.box(ob, sc + sd * hw - 0.3, sc + sd * hw + 0.3, d, d + 0.12, z0, zt, WHITE, top=False)
    r = hw - 0.45
    sg.poly(ob, [(sc + r * math.cos(math.pi * k / 10), za + r * math.sin(math.pi * k / 10)) for k in range(11)], d + 0.04, WHITE)
    sg.poly(ob, [(sc + (r - 0.35) * math.cos(math.pi * k / 10), za + (r - 0.35) * math.sin(math.pi * k / 10)) for k in range(11)], d + 0.07, CREAM)
    zo = za + 0.45 * r
    sg.poly(ob, [(sc + (oc + 0.2) * math.cos(2 * math.pi * k / 12), zo + (oc + 0.2) * math.sin(2 * math.pi * k / 12)) for k in range(12)], d + 0.09, WHITE)
    sg.poly(gb, [(sc + oc * math.cos(2 * math.pi * k / 12), zo + oc * math.sin(2 * math.pi * k / 12)) for k in range(12)], d + 0.11, GLASS)


# the entrance in it (Dec 2017 photosphere: towards its north end): white pilasters, an arch with an oculus, a pointed top
frontispiece(fs, 2.4, 2.2, ZB, 7.6, 9.0, 4.6)
fs.quad(gb, 2.4 - 1.3, 2.4 + 1.3, 0.53, 0.2, 3.3, GLASS)
# the pointed entrance fronts on the aisles by the front towers (ps 2017, SW Street View 2024; the east one mirrored)
for sgn in (-1, 1):
    a, c = ((sgn * EO, -19.95), (sgn * EO, NC0)) if sgn > 0 else ((sgn * EO, NC0), (sgn * EO, -19.95))
    sg = Seg(a, c)
    sc = 2.6 if sgn > 0 else sg.L - 2.6
    frontispiece(sg, sc, 1.8, 3.6, ZA - 0.2, 10.0, 6.6, d=0.35, oc=0.45)
# a single storey under a dark hipped roof south of it (Google 2026; no footprint in the data)
annex([(-37.0, -22.0), (-29.6, -22.0), (-29.6, -11.2), (-37.0, -11.2)], 4.4, roof=A.op("ribbed", "#4f5a66", rough=0.55, metal=0.3, wear=0.3),
      rise=1.4, faces=[0, 2, 3])
A2 = [(-34.8, 7.5), (-27.6, 7.5), (-27.6, 15.4), (-34.8, 15.4)]
annex(A2, 3.6, faces=[0, 2, 3])
# east: two blocks of two storeys under brown hipped roofs
annex([(29.4, -26.2), (35.6, -26.2), (35.6, -14.0), (29.4, -14.0)], 7.4, roof=ROOFB, rise=1.8, faces=[0, 1, 2])
annex([(29.4, -1.6), (36.7, -1.6), (36.7, 11.4), (29.4, 11.4)], 7.4, roof=ROOFB, rise=1.8, faces=[0, 1, 2])

# ================================================================================================ the terrace before the front
# the wings and the portico stand on a terrace 1.5 m up, cream walls with a white coping and a gilt railing, planters of
# clipped bushes along its foot (the game's hedges)
TERR = {-1: ([(-26.9, -54.0), (-8.3, -54.0), (-8.3, -47.0), (-19.0, -47.0), (-26.9, -39.0)], [(4, 0), (0, 1)]),
        1: ([(6.5, -54.0), (26.0, -54.0), (26.0, -42.3), (19.9, -48.9), (6.5, -48.0)], [(0, 1), (1, 2)])}
for side, (ring, edges) in TERR.items():
    rb.polygon([XY(*p) for p in ring], ZT, STEP)
    for i, j in edges:
        sg = Seg(ring[i], ring[j])
        sg.quad(ob, 0, sg.L, 0.0, ZB, ZT, CREAM)
        sg.box(ob, -0.1, sg.L + 0.1, -0.3, 0.1, ZT, ZT + 0.12, WHITE, back=True)
        sg.box(ob, 0, sg.L, -0.25, -0.2, ZT + 0.95, ZT + 1.0, GOLD, back=True)                 # the railing's rail
        for k in range(int(sg.L / 1.8) + 1):
            s = min(sg.L - 0.05, 0.05 + 1.8 * k)
            sg.box(ob, s - 0.03, s + 0.03, -0.25, -0.2, ZT + 0.12, ZT + 0.95, GOLD, top=False, back=True)

# ================================================================================================ the forecourt (on the ground)
from mathutils.geometry import tessellate_polygon  # noqa: E402
from mathutils import Vector  # noqa: E402

G = 6.0                      # ground pieces at most this big, so they follow the terrain


def clip(poly, k, c, keep_lo):
    """Clip a convex polygon (e, n) to the half-plane coordinate k <= c (keep_lo) or >= c."""
    out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        ina = a[k] <= c if keep_lo else a[k] >= c
        inb = b[k] <= c if keep_lo else b[k] >= c
        if ina:
            out.append(a)
        if ina != inb:
            t = (c - a[k]) / (b[k] - a[k])
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def ground(outer, mat, z=0.05, holes=()):
    """A flat piece of ground over a ring (e, n), with holes, cut on a G-metre grid so it follows the terrain."""
    loops = [[Vector((p[0], p[1], 0.0)) for p in outer]] + [[Vector((p[0], p[1], 0.0)) for p in h] for h in holes]
    flat = [v for loop in loops for v in loop]
    for tri in tessellate_polygon(loops):
        t = [(flat[i].x, flat[i].y) for i in tri]
        e0, e1 = math.floor(min(p[0] for p in t) / G), math.floor(max(p[0] for p in t) / G)
        n0, n1 = math.floor(min(p[1] for p in t) / G), math.floor(max(p[1] for p in t) / G)
        for i in range(e0, e1 + 1):
            for j in range(n0, n1 + 1):
                pc = t
                for k, c, lo in ((0, i * G, False), (0, (i + 1) * G, True), (1, j * G, False), (1, (j + 1) * G, True)):
                    pc = clip(pc, k, c, lo)
                    if len(pc) < 3:
                        break
                if len(pc) >= 3 and abs(A.signed_area(pc)) > 1e-4:
                    F(db, [(p[0], p[1], z) for p in pc], mat, out=(0, 0, 1))


def kerb(pts, mat=KERB, w=0.3, h=0.15):
    """A kerb along a polyline (e, n) on the ground, in pieces of at most G metres."""
    for a, c in zip(pts, pts[1:]):
        L = math.dist(a, c)
        m = max(1, math.ceil(L / G))
        for k in range(m):
            p = (a[0] + (c[0] - a[0]) * k / m, a[1] + (c[1] - a[1]) * k / m)
            q = (a[0] + (c[0] - a[0]) * (k + 1) / m, a[1] + (c[1] - a[1]) * (k + 1) / m)
            sg = Seg(p, q)
            sg.box(db, 0, sg.L, -w / 2, w / 2, 0.0, h, mat, back=True)


def rounded(e0, e1, n0, n1, r_sw=0.0, r_se=0.0, steps=6):
    """A rectangle (counter-clockwise) with its south-west and south-east corners rounded."""
    pts = []
    if r_sw:
        pts += [(e0 + r_sw - r_sw * math.cos(math.pi / 2 * k / steps), n0 + r_sw - r_sw * math.sin(math.pi / 2 * k / steps)) for k in range(steps + 1)]
    else:
        pts.append((e0, n0))
    if r_se:
        pts += [(e1 - r_se + r_se * math.sin(math.pi / 2 * k / steps), n0 + r_se - r_se * math.cos(math.pi / 2 * k / steps)) for k in range(steps + 1)]
    else:
        pts.append((e1, n0))
    return pts + [(e1, n1), (e0, n1)]


# the island before the terrace (Google 2026): the plaza in the middle with the rock fountain, paths either side of it,
# a paved panel in each lawn, the lawns to a white kerb that rounds the south corners; the chequered paving at the wings'
# ends, a paved strip along the planters
IN0, IS0 = -58.5, -80.0      # the island's north and south edges
IW, IE = -37.5, 39.6
PLZ = (-8.5, 9.5, -77.5, -61.5)
ground(rounded(IW, -11.5, IS0, IN0, r_sw=9.0), LAWN, holes=[[(-26.0, -71.0), (-11.5, -71.0), (-11.5, -66.0), (-26.0, -66.0)][::-1]][:0])
ground([(-26.0, -71.0), (-11.6, -71.0), (-11.6, -66.0), (-26.0, -66.0)], PAVE2, z=0.08)
ground(rounded(12.5, IE, IS0, IN0, r_se=9.0), LAWN)
ground([(12.6, -71.0), (26.0, -71.0), (26.0, -66.0), (12.6, -66.0)], PAVE2, z=0.08)
for e0, e1 in ((-11.5, PLZ[0]), (PLZ[1], 12.5)):
    ground([(e0, IS0), (e1, IS0), (e1, IN0), (e0, IN0)], PAVE2, z=0.06)
ground([(PLZ[0], IS0), (PLZ[1], IS0), (PLZ[1], PLZ[2]), (PLZ[0], PLZ[2])], PAVE2, z=0.06)
ground([(PLZ[0], PLZ[3]), (PLZ[1], PLZ[3]), (PLZ[1], IN0), (PLZ[0], IN0)], PAVE2, z=0.06)
ground([(-38.0, IN0), (40.0, IN0), (40.0, -56.2), (-38.0, -56.2)], PAVE2, z=0.06)
# the plaza a step up, cream paving, a stone border
ground([(PLZ[0], PLZ[2]), (PLZ[1], PLZ[2]), (PLZ[1], PLZ[3]), (PLZ[0], PLZ[3])], PAVE, z=0.2)
kerb([(PLZ[0], PLZ[2]), (PLZ[1], PLZ[2]), (PLZ[1], PLZ[3]), (PLZ[0], PLZ[3]), (PLZ[0], PLZ[2])], PAVE2, w=0.5, h=0.22)
# the rock fountain: a stone basin, water, a mound of dark rock in steps (the gilt hands on it left out)
FCX, FCN = 0.0, -69.0
kerb([(FCX - 2.9, FCN - 2.4), (FCX + 2.9, FCN - 2.4), (FCX + 2.9, FCN + 2.4), (FCX - 2.9, FCN + 2.4), (FCX - 2.9, FCN - 2.4)], STEP, w=0.45, h=0.6)
ground([(FCX - 2.7, FCN - 2.2), (FCX + 2.7, FCN - 2.2), (FCX + 2.7, FCN + 2.2), (FCX - 2.7, FCN + 2.2)], WATER, z=0.45)
x, y = XY(FCX, FCN)
db.lathe(x, y, [(2.2, 0.2, ROCK), (2.0, 0.8, ROCK), (1.6, 1.0, ROCK), (1.45, 1.5, ROCK), (0.95, 1.7, ROCK), (0.6, 2.2, ROCK),
                (0.0, 2.35, ROCK)], seg=9)
# the island's kerb
isl = rounded(IW, IE, IS0, IN0, r_sw=9.0, r_se=9.0)
kerb([isl[-1]] + isl[:-1])
# the chequered paving at the wings' ends, the lawn west of it
ground([(-35.5, -56.2), (-26.9, -56.2), (-26.9, -39.0), (-30.8, -35.1), (-29.6, -26.5), (-35.5, -26.5)], CHEQ, z=0.06)
ground([(-41.0, -56.2), (-35.5, -56.2), (-35.5, -32.5), (-41.0, -32.5)], LAWN)
ground([(26.0, -56.2), (40.0, -56.2), (40.0, -27.0), (31.0, -27.0), (32.6, -35.1), (26.0, -42.3)], CHEQ, z=0.06)
kerb([(-41.0, -32.5), (-41.0, -56.2)])
# the plaza's tile grid: darker joints every 2 m
for k in range(1, 9):
    e = PLZ[0] + 2.0 * k
    ground([(e - 0.06, PLZ[2] + 0.3), (e + 0.06, PLZ[2] + 0.3), (e + 0.06, PLZ[3] - 0.3), (e - 0.06, PLZ[3] - 0.3)], PAVE2, z=0.215)
for k in range(1, 8):
    n = PLZ[2] + 2.0 * k
    if abs(n - FCN) < 2.5:
        continue
    ground([(PLZ[0] + 0.3, n - 0.06), (PLZ[1] - 0.3, n - 0.06), (PLZ[1] - 0.3, n + 0.06), (PLZ[0] + 0.3, n + 0.06)], PAVE2, z=0.216)

# the car parks' edges near the hall (Google 2026; drawn in the site's metres, x east and y north from the anchor): the
# lawn in the curve of the drive north-west of the hall, the planted island in the west car park, the chequered paving
# east of the front between the east annexes and the drive's kerb
SITE = lambda pts: [EN(*p) for p in pts]
nwl = SITE([(-36.5, 7.0), (-43.0, 7.5), (-47.0, 16.0), (-48.6, 28.0), (-46.5, 40.0), (-41.0, 46.0), (-29.0, 46.0), (-26.0, 29.0), (-31.0, 13.0)])
ground(A.ccw(nwl), LAWN)
kerb(nwl[:7])
wst = SITE([(-44.0, -55.5), (-40.8, -55.5), (-38.5, -84.0), (-41.7, -84.0)])
ground(A.ccw(wst), LAWN, z=0.15)
kerb(wst + [wst[0]])
che = SITE([(37.5, -36.0), (42.0, -46.5), (51.0, -44.0), (55.5, -35.0), (57.0, -22.0), (55.5, -8.0), (51.0, 0.0), (41.5, 1.0), (40.5, -14.0), (41.8, -24.0)])
ground(A.ccw(che), CHEQ, z=0.06)
kerb(che[2:8])

# ------------------------------------------------------------------------------------------------ on the roofs
# air-conditioning condensers on the aisles' decks (the satellite's clutter there)
for sgn in (-1, 1):
    for n in (-17.0, -13.5, -11.0, 6.0, 9.5, 13.0):
        e = sgn * (EW + 2.6 + (0.9 if n % 2 else 0.0))
        box(rb, e - 0.5, e + 0.5, n - 0.7, n + 0.7, ZA - 0.3, ZA + 0.7, A.op("metal", "#c9cbc8", rough=0.5, metal=0.4))

# ------------------------------------------------------------------------------------------------ planting and hedges
hedges = []


def hedge(pts, h=1.0, w=1.3, plant=1, shape=1, trim=0.85, flowers=0.0, lift=0.0):
    hedges.append(([XY(*p) for p in pts], h, w, plant, shape, trim, flowers, lift))


hedge([(-26.0, -55.3), (-9.2, -55.3)])
hedge([(7.6, -55.3), (25.0, -55.3)])
# every tree and palm inside the model's bounds (its outline and its grounds box [-49, -90, 62, 47], 20 m round: the
# vegetation plants nothing else there), read off the satellite (Google 2026) in the site's metres: (species, x, y, scale)
plants = [
    ("tree", -9.7, -69.3, 2.1), ("tree", 45.0, -47.0, 1.6), ("tree", 52.0, -55.0, 1.4),             # the forecourt's two
    ("street", -42.0, -58.7, 0.8), ("street", -42.0, -64.0, 0.8), ("street", -42.6, -69.3, 0.8),   # the west car park's island
    ("street", -41.0, -75.7, 0.8), ("street", -40.0, -81.0, 0.8),
    ("small", -53.5, -5.5, 0.8), ("small", -49.5, -14.5, 0.8), ("small", -50.0, -22.6, 0.9), ("small", -48.0, -27.0, 0.8),
    ("small", -67.0, -54.0, 0.7),
    ("tree", 7.8, -107.0, 0.9), ("tree", 33.9, -101.0, 0.85), ("tree", 49.8, -94.3, 1.1), ("tree", 65.7, -88.4, 0.95),
    ("tree", 73.7, -86.3, 0.8),
    ("palm", 5.5, -87.0, 0.85), ("palm", 14.2, -85.2, 0.85), ("palm", 25.9, -82.0, 0.85), ("palm", 31.2, -80.0, 0.85),  # along the drive
    ("palm", 36.5, -78.9, 0.85), ("palm", 41.8, -76.7, 0.85), ("palm", 47.7, -75.7, 0.85),
    ("palm", 62.0, -19.0, 0.85), ("palm", 63.0, -29.0, 0.85), ("palm", 65.0, -40.0, 0.85), ("palm", 67.0, -47.0, 0.85),
    ("tree", -63.0, 67.0, 1.6), ("tree", -51.0, 63.0, 1.5), ("tree", -24.0, 71.0, 1.2), ("tree", -12.0, 72.0, 1.2),   # by the Motorway
    ("tree", -3.0, 72.0, 1.0), ("small", -65.0, 32.0, 0.9), ("small", -55.5, 38.5, 0.7),
    ("tree", 50.3, 28.1, 1.7), ("tree", 52.5, 14.3, 1.4), ("small", 23.8, 33.4, 0.6), ("small", 73.7, 20.7, 0.8),       # the east car park
    ("small", 33.0, 54.0, 0.5), ("small", 45.0, 52.0, 0.5),
]

ob.done()
gb.done()
rb.done()
db.done()
A.write_plants(LID, S, plants)
A.write_hedges(LID, S, hedges)
A.export(LID)
