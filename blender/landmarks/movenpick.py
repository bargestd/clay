"""Mövenpick Ambassador Hotel, Independence Avenue / Ridge (built where the 1957 Ambassador Hotel stood until 2006): a
bent slab of ten storeys round the pool garden, its two wings meeting at an elliptical drum. On the pool side (the
concave side of the bend) the drum is a round tower of stacked curved balconies; on the entrance side (convex) it is a
curved bay glazed in brown frames; over all of it a crown of bronze panels a storey and a half tall stands round the
drum's roof, overhanging the walls. The two-storey podium to the north-east (lobby, ballroom, shops) and the
porte-cochère in front of it.

References (looked at only; docs/hero/landmarks/movenpick.md): Commons "Mövenpick Ambassador Hotel Accra.jpg" (Friedmut
Abel, 1 Feb 2015, CC BY-SA 4.0), from the pool garden; Commons "Mövenpick Ambassador Hotel Accra Ghana.jpg" (Amuzujoe,
13 Mar 2022, CC BY-SA 4.0), from beside Cedi House; Commons "Ambassador Hotel Accra.jpg" (Zoomgh, 14 Mar 2017,
CC BY-SA 4.0), the long view of the south-east wing; Commons "A drone footage of Accra central, Ghana.jpg" (Amanor
kwaku, 24 Feb 2018, CC BY-SA 4.0); Street View at the main gate on Independence Avenue (Sept 2024), from the north-east
car park (Mar 2016) and a visitor's photosphere on a round-tower balcony (Apr 2019); the satellite (Google and Esri, 2026).

Sizes:
- Plan. OSM's south-west lines are the wings' pool-side faces. Laid over Google's 2026 imagery with its lean measured
  on the south end (the base there matches OSM; the roof at ~36 m stands 6 m west and 8.3 m north of it), a 20 m deep
  slab on those lines fits both wings' roofs (OSM's north-east line of the north-west wing is 24 to 26 m out: that strip
  is the podium). The south-east wing ends square at 70.5 m along its face.
- The drum: the crown's ring read off the same imagery at 11 points and fitted with an ellipse, centre (1.34, -23.06),
  semi-axes 21.45 m (bearing 140.2 deg, the wings' mean direction) and 13.49 m. On the pool side it bulges ~3 m past
  OSM's chamfer, on the entrance side ~4 m past the south-east wing's face, as the photos and the gate view show. Seen
  from the north-east the crown's north-west half hides behind that wing's parapet, as in Zoomgh's photo.
- Heights from the photos' storey counts and proportions (the pool view, Zoomgh's long view): ground floor 4.6 m, first
  floor 4.6 m, eight room storeys of 3.3 m (the top one 3.9 m), roof 36.2 m, parapet 37.4 m; the crown 35.0 to 39.8 m
  (OSM: 11 levels; the shipped height was 39.3 m).
- Facades: window columns 3.3 to 3.6 m apart (counted on Zoomgh's photo and the gate view: the south-east wing's
  entrance face 2 plain, 6 bays of 2, 2 plain; on the drum one column, the glazed bay, one column and blank wall);
  in the bays French windows with black railings between brown pilasters, which run from the first floor to an
  orange-brown cornice under the top storey; the columns at the wings' ends plain. Both ends have a glazed stair strip
  in the middle (the drone view). Glazed ground and first floors where the podium does not cover them.
- The round tower: seven curved balconies (the room storeys 2 to 8), orange-brown slab edges, steel rails, glass behind
  in three bays between cream piers; under them an orange fascia, the first floor glazed, the ground floor open between
  columns. The crown: bronze tile cladding, two dark louvre panels on the entrance side (the lettering left out).
- Podium on OSM's outline, 8 m with a 1 m parapet, the ballroom's roof raised to 11.2 m, a roof lantern; the
  porte-cochère from the satellite (23.6 x 10.1 m, two-tier fascia, 6.5 m clear, square columns) over a glazed lobby.
- Planting: palms and broad trees round the pool garden, the forecourt and the car parks, read off Google's imagery,
  go to the game's vegetation; one Ghana flag at the entrance to the game's flags (the others there, not in the flag
  set, left out).

Frame: site metres from the anchor (x east, y north), z up from the ground at the drum.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
SITE = A.site("movenpick")

# ------------------------------------------------------------------------------------------------ looks
WALL = A.op("render", "#e4d7b9", rough=0.8, wear=0.25)          # the cream render
WALLD = A.op("render", "#cdbf9f", rough=0.85, wear=0.3)        # plinth, parapets' inner faces
PIL = A.op("render", "#a77a4f", rough=0.75, wear=0.2)          # pilasters and the cornice under the top storey
SLABE = A.op("render", "#b8763f", rough=0.7, wear=0.2)         # the round tower's slab edges and fascia
SOFFIT = A.op("render", "#efe6d2", rough=0.85, wear=0.2)
DECK = A.op("tile", "#b9aa94", rough=0.8, wear=0.3)            # balcony floors
CROWN = A.op("panel", "#a88b6b", rough=0.45, metal=0.35, wear=0.15)
CROWNI = A.op("render", "#8f8576", rough=0.85, wear=0.3)
LOUV = A.op("louvre", "#55493f", rough=0.6, metal=0.3)
FRAME = A.op("metal", "#86685a", rough=0.5, metal=0.3, wear=0.15)  # the drum's brown frames
MULL = A.op("metal", "#2f3133", rough=0.5, metal=0.4)          # dark mullions
RAIL = A.op("metal", "#262728", rough=0.5, metal=0.5, wear=0.2)  # French balconies' railings
STEEL = A.op("metal", "#c9cccd", rough=0.3, metal=0.9)
RAILG = A.clear("#cfd6d6", 0.22)                                  # the balconies' rods, read as a see-through band
ROOF = A.op("concrete", "#b9b2a5", rough=0.9, wear=0.45)
ROOFD = A.op("concrete", "#8f8c86", rough=0.9, wear=0.35)
PLANT = A.op("metal", "#a9aba8", rough=0.6, metal=0.4, wear=0.3)
PV = A.op("panel", "#2b3646", rough=0.25, metal=0.4)
GLASS = A.gl("#2f3a42", 0.4, rooms=True)                         # the rooms' windows
GLASSB = A.gl("#3b3631", 0.45, rooms=True)                       # the drum's glazing, brown reflections
GLASSG = A.gl("#33403f", 0.35, rooms=True)                       # ground and first floors
STONE = A.op("stone", "#c9bca6", rough=0.8, wear=0.3)

ZB = -3.0                      # walls run this far under the ground
Z1 = 4.6                       # the first floor
ZR = 9.2                       # the first room storey
PITCH = 3.3
FLOORS = [ZR + PITCH * k for k in range(8)]       # the room storeys' floors (the top one 32.3, 3.9 m tall)
ZROOF, ZPAR = 36.2, 37.4
ZC0, ZC1 = 35.0, 39.8          # the crown
ZPOD, ZPODP = 8.0, 9.0         # the podium's roof and parapet


# ------------------------------------------------------------------------------------------------ plan
def unit(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy)
    return (dx / ln, dy / ln)


def add(p, v, k):
    return (p[0] + v[0] * k, p[1] + v[1] * k)


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1]


def bearing(deg):
    return (math.sin(math.radians(deg)), math.cos(math.radians(deg)))


A0, BCH, C0 = (-59.96, 10.6), (-17.55, -17.18), (-5.82, -30.63)  # OSM: the north-west wing's end, the chamfer
U1 = unit(A0, BCH)
N1 = (-U1[1], U1[0])                    # into the north-west wing (north-east)
U2 = unit(C0, (13.74, -88.6))
N2 = (-U2[1], U2[0])                    # into the south-east wing
W = 20.0                                # the wings' depth
L2 = 70.5                               # the south-east wing's pool face, from C0
D = add(C0, U2, L2)
E = add(D, N2, W)
F = add(A0, N1, W)
_a, _b = add(A0, N1, W), add(C0, N2, W)
_t = ((_b[0] - _a[0]) * U2[1] - (_b[1] - _a[1]) * U2[0]) / (U1[0] * U2[1] - U1[1] * U2[0])
PIN = add(_a, U1, _t)                   # the wings' entrance faces meet here (the convex corner)

EC, EA, EB = (1.34, -23.06), 21.45, 13.49
EU, EV = bearing(140.2), bearing(50.2)


def ell(th, d=0.0):
    """The drum's ellipse at parameter th (radians), d metres out along its normal."""
    c, s = math.cos(th), math.sin(th)
    gx, gy = c / EA * EU[0] + s / EB * EV[0], c / EA * EU[1] + s / EB * EV[1]
    g = math.hypot(gx, gy)
    return (EC[0] + EA * c * EU[0] + EB * s * EV[0] + d * gx / g, EC[1] + EA * c * EU[1] + EB * s * EV[1] + d * gy / g)


def ell_th(p):
    v = (p[0] - EC[0], p[1] - EC[1])
    return math.atan2(dot(v, EV) / EB, dot(v, EU) / EA)


def hits(p, u):
    """t where p + t u crosses the ellipse"""
    d = (p[0] - EC[0], p[1] - EC[1])
    qa = (dot(u, EU) / EA) ** 2 + (dot(u, EV) / EB) ** 2
    qb = 2 * (dot(d, EU) * dot(u, EU) / EA ** 2 + dot(d, EV) * dot(u, EV) / EB ** 2)
    qc = (dot(d, EU) / EA) ** 2 + (dot(d, EV) / EB) ** 2 - 1
    r = math.sqrt(qb * qb - 4 * qa * qc)
    return sorted(((-qb - r) / (2 * qa), (-qb + r) / (2 * qa)))


I1 = add(A0, U1, hits(A0, U1)[0])                  # the north-west wing's pool face meets the drum
I2 = add(C0, U2, hits(C0, U2)[1])                  # the south-east wing's pool face leaves it
_ne = hits(add(C0, N2, W), U2)
I3 = add(add(C0, N2, W), U2, _ne[1])               # the south-east wing's entrance face meets the drum
I4 = add(add(C0, N2, W), U2, _ne[0])               # and leaves it, just short of the corner
TH1, TH2 = ell_th(I1), ell_th(I2)                  # the pool-side arc (the round tower), th increasing
TH3, TH4 = ell_th(I3), ell_th(I4)                  # the entrance-side arc (the glazed bay)
if TH2 < TH1:
    TH2 += 2 * math.pi
if TH4 < TH3:
    TH4 += 2 * math.pi


def arc(th0, th1, n, d=0.0):
    return [ell(th0 + (th1 - th0) * k / n, d) for k in range(n + 1)]


# the tower's outline, counter-clockwise
OUTLINE = [A0] + arc(TH1, TH2, 24) + [D, E] + arc(TH3, TH4, 28) + [PIN, F]

tw = A.Builder("ground-midmov-tower")
tg = A.Builder("ground-midmov-glass")


# ------------------------------------------------------------------------------------------------ straight facades
class Face:
    """A straight wall from p to q, seen from outside left to right: s along it, d out, z up."""

    def __init__(self, p, q):
        self.p = p
        self.L = math.dist(p, q)
        self.t = unit(p, q)
        self.n = (self.t[1], -self.t[0])

    def P(self, s, d, z):
        return (self.p[0] + self.t[0] * s + self.n[0] * d, self.p[1] + self.t[1] * s + self.n[1] * d, z)

    def front(self, b, s0, s1, d, z0, z1, mat):
        b.quad(self.P(s0, d, z0), self.P(s1, d, z0), self.P(s1, d, z1), self.P(s0, d, z1), mat)

    def back(self, b, s0, s1, d, z0, z1, mat):
        b.quad(self.P(s1, d, z0), self.P(s0, d, z0), self.P(s0, d, z1), self.P(s1, d, z1), mat)

    def jamb(self, b, s, d0, d1, z0, z1, mat, facing):
        q = [self.P(s, d1, z0), self.P(s, d0, z0), self.P(s, d0, z1), self.P(s, d1, z1)]
        b.face(q if facing > 0 else q[::-1], mat)

    def flat(self, b, s0, s1, d0, d1, z, mat, up=True):
        q = [self.P(s0, d0, z), self.P(s0, d1, z), self.P(s1, d1, z), self.P(s1, d0, z)]
        b.face(q if up else q[::-1], mat)

    def box(self, b, s0, s1, d0, d1, z0, z1, mat, top=True, bottom=False):
        self.front(b, s0, s1, d1, z0, z1, mat)
        self.jamb(b, s0, d0, d1, z0, z1, mat, -1)
        self.jamb(b, s1, d0, d1, z0, z1, mat, 1)
        if top:
            self.flat(b, s0, s1, d0, d1, z1, mat, True)
        if bottom:
            self.flat(b, s0, s1, d0, d1, z0, mat, False)

    def window(self, b, g, s0, s1, z0, z1, depth, glass, mat):
        """an opening with its reveals and the glass at the back"""
        self.front(g, s0, s1, -depth, z0, z1, glass)
        self.jamb(b, s0, -depth, 0.0, z0, z1, mat, 1)
        self.jamb(b, s1, -depth, 0.0, z0, z1, mat, -1)
        self.flat(b, s0, s1, -depth, 0.0, z0, mat, True)
        self.flat(b, s0, s1, -depth, 0.0, z1, mat, False)

    def rows(self, b, g, rows, mat=WALL):
        """horizontal rows of wall, each solid or with openings [(s0, s1, glass, depth)]"""
        for z0, z1, ops in rows:
            x = 0.0
            for s0, s1, gm, dep in sorted(ops):
                if s0 > x + 1e-3:
                    self.front(b, x, s0, 0.0, z0, z1, mat)
                self.window(b, g, s0, s1, z0, z1, dep, gm, mat)
                x = s1
            if x < self.L - 1e-3:
                self.front(b, x, self.L, 0.0, z0, z1, mat)

    def columns(self, b, g, z0, z1, cols, mat=WALL):
        """vertical strips: the columns of windows [(s0, s1, [(zs, zh, glass, depth)])], piers between"""
        x = 0.0
        for s0, s1, wins in cols:
            if s0 > x + 1e-3:
                self.front(b, x, s0, 0.0, z0, z1, mat)
            z = z0
            for zs, zh, gm, dep in wins:
                if zs > z + 1e-3:
                    self.front(b, s0, s1, 0.0, z, zs, mat)
                self.window(b, g, s0, s1, zs, zh, dep, gm, mat)
                z = zh
            if z < z1 - 1e-3:
                self.front(b, s0, s1, 0.0, z, z1, mat)
            x = s1
        if x < self.L - 1e-3:
            self.front(b, x, self.L, 0.0, z0, z1, mat)


HW = 0.72                      # half a room window's width


def facade(p, q, layout, lower="glazed", end=False, margin=1.7):
    """A wing's face: `layout` a letter a window column, p plain, b in a pilaster bay (pairs); lower 'glazed' (ground and
    first floors open) or 'hidden' (behind the podium); end: a wing's end, with the glazed stair strip in the middle."""
    f = Face(p, q)
    n = len(layout)
    cs = [margin + (f.L - 2 * margin) * i / (n - 1) for i in range(n)] if not end else [2.6, 5.9, f.L - 5.9, f.L - 2.6]
    kinds = layout if not end else "pppp"
    pitch = cs[1] - cs[0]
    # ground and first floors
    if lower == "hidden":
        f.front(tw, 0.0, f.L, 0.0, ZB, ZR, WALL)
    else:
        lc = cs + ([f.L / 2] if end else [])
        f.rows(tw, tg, [(ZB, 0.35, []),
                        (0.35, 3.9, [(c - 1.3, c + 1.3, GLASSG, 0.25) for c in lc]),
                        (3.9, 5.2, []),
                        (5.2, 8.1, [(c - 1.25, c + 1.25, GLASSG, 0.2) for c in lc]),
                        (8.1, ZR, [])])
        # a mullion in each opening, the cornice over the first floor
        for c in lc:
            for z0, z1, dep in ((0.35, 3.9, 0.25), (5.2, 8.1, 0.2)):
                f.front(tg, c - 0.04, c + 0.04, -dep + 0.04, z0, z1, MULL)
        f.box(tw, -0.2 if not end else 0.0, f.L + (0.2 if not end else 0.0), 0.0, 0.35, 8.65, ZR, WALL, bottom=True)
    # the room storeys
    cols = []
    for c, k in zip(cs, kinds):
        wins = []
        for j, z in enumerate(FLOORS):
            if j == 0:
                wins.append((z + 1.0, z + 2.4, GLASS, 0.2))
            elif j == 7:
                wins.append((z + 0.95, z + 2.9, GLASS, 0.2))
            elif k == "b":
                wins.append((z + 0.3, z + 2.6, GLASS, 0.2))
            else:
                wins.append((z + 0.95, z + 2.6, GLASS, 0.2))
        cols.append((c - HW, c + HW, wins))
    if end:
        # the stair strip: a pane a storey, thin spandrels
        m = f.L / 2
        cols.append((m - 1.1, m + 1.1, [(z + 0.25, z + (3.05 if j < 7 else 3.6), GLASS, 0.25) for j, z in enumerate(FLOORS)]))
        cols.sort(key=lambda c: c[0])
    f.columns(tw, tg, ZR, ZPAR, cols)
    # French balconies' railings in the bays (storeys 2 to 7)
    for c, k in zip(cs, kinds):
        if k == "b":
            for z in FLOORS[1:7]:
                f.front(tw, c - HW - 0.04, c + HW + 0.04, 0.1, z + 0.28, z + 1.25, RAIL)
    # the pilasters round the bays, the cornice under the top storey over them
    pil = []
    i = 0
    while i < n:
        if kinds[i] == "b":
            j = i
            while j < n and kinds[j] == "b":
                j += 1
            pil.append(cs[i] - pitch / 2)
            for k2 in range(i + 2, j, 2):
                pil.append((cs[k2 - 1] + cs[k2]) / 2)
            pil.append(cs[j - 1] + pitch / 2)
            i = j
        else:
            i += 1
    for s in pil:
        f.box(tw, s - 0.3, s + 0.3, 0.0, 0.14, Z1, 31.9, PIL, top=False)
    if pil:
        f.box(tw, pil[0] - 0.45, pil[-1] + 0.45, 0.0, 0.3, 31.9, 32.5, PIL, bottom=True)
    # the parapet: its coping, its inner face and top
    f.box(tw, 0.0, f.L, 0.0, 0.1, ZPAR - 0.3, ZPAR + 0.05, WALL, top=False, bottom=True)
    f.back(tw, 0.0, f.L, -0.3, ZROOF, ZPAR + 0.05, WALLD)
    f.flat(tw, 0.0, f.L, -0.3, 0.1, ZPAR + 0.05, WALLD)
    return f


facade(A0, I1, "pp" + "bb" * 6 + "pp")                         # the north-west wing, pool side
facade(I2, D, "pp" + "bb" * 7 + "ppp")                         # the south-east wing, pool side
facade(D, E, "", end=True)                                     # its south end
facade(E, I3, "pp" + "bb" * 6 + "pp")                          # its entrance side
facade(PIN, F, "pp" + "bb" * 8 + "pp", lower="hidden")         # the north-west wing over the podium
facade(F, A0, "", end=True)                                    # its north-west end
_c = Face(I4, PIN)                                             # the step at the convex corner
_c.front(tw, 0.0, _c.L, 0.0, ZB, ZPAR + 0.05, WALL)


# ------------------------------------------------------------------------------------------------ the drum
class Arc:
    """A run of the drum's ellipse from th0 to th1 (th increasing, the outside on the right), in n segments."""

    def __init__(self, th0, th1, n):
        self.th = [th0 + (th1 - th0) * k / n for k in range(n + 1)]
        self.n = n

    def P(self, k, d, z):
        x, y = ell(self.th[k], d)
        return (x, y, z)

    def front(self, b, k0, k1, d, z0, z1, mat):
        for k in range(k0, k1):
            b.quad(self.P(k, d, z0), self.P(k + 1, d, z0), self.P(k + 1, d, z1), self.P(k, d, z1), mat)

    def back(self, b, k0, k1, d, z0, z1, mat):
        for k in range(k0, k1):
            b.quad(self.P(k + 1, d, z0), self.P(k, d, z0), self.P(k, d, z1), self.P(k + 1, d, z1), mat)

    def flat(self, b, k0, k1, d0, d1, z, mat, up=True):
        for k in range(k0, k1):
            q = [self.P(k, d0, z), self.P(k, d1, z), self.P(k + 1, d1, z), self.P(k + 1, d0, z)]
            b.face(q if up else q[::-1], mat)

    def side(self, b, k, d0, d1, z0, z1, mat, facing):
        """a radial face at segment boundary k, facing towards higher k (facing > 0) or lower"""
        q = [self.P(k, d1, z0), self.P(k, d0, z0), self.P(k, d0, z1), self.P(k, d1, z1)]
        b.face(q if facing > 0 else q[::-1], mat)

    def post(self, b, k, w, d0, d1, z0, z1, mat):
        """a narrow box standing out at segment boundary k, w wide along the arc, from d0 to d1"""
        th = self.th[k]
        tx = -EA * math.sin(th) * EU[0] + EB * math.cos(th) * EV[0]
        ty = -EA * math.sin(th) * EU[1] + EB * math.cos(th) * EV[1]
        tl = math.hypot(tx, ty)
        tx, ty = tx / tl, ty / tl
        x, y = ell(th, 0.0)
        f = Face((x - tx * w / 2, y - ty * w / 2), (x + tx * w / 2, y + ty * w / 2))
        f.box(b, 0.0, w, d0, d1, z0, z1, mat, top=False)


# The pool-side arc: the round tower. Narrow cream frames at both ends; between them seven balconies over an orange
# fascia, the first floor glazed, the ground floor open between columns.
SW = Arc(TH1, TH2, 22)
FR = 1                                          # the frames, a segment each
SW.front(tw, 0, FR, 0.0, ZB, ZC0, WALL)
SW.front(tw, SW.n - FR, SW.n, 0.0, ZB, ZC0, WALL)
k0, k1 = FR, SW.n - FR
SW.side(tw, k0, -2.5, 0.0, ZB, ZC0, WALL, 1)
SW.side(tw, k1, -2.5, 0.0, ZB, ZC0, WALL, -1)
# ground floor: glass 2.5 m back, the soffit, columns
SW.front(tg, k0, k1, -2.5, ZB, 4.0, GLASSG)
SW.flat(tw, k0, k1, -2.5, 0.0, 4.0, SOFFIT, up=False)
for k in (k0 + (k1 - k0) // 3, k0 + 2 * (k1 - k0) // 3):
    x, y = ell(SW.th[k], -0.6)
    tw.lathe(x, y, [(0.42, ZB, WALL), (0.42, 4.0, WALL)], seg=10)
# a cream band, the first floor's glass, the orange fascia
SW.front(tw, k0, k1, 0.0, 4.0, 5.2, WALL)
SW.flat(tw, k0, k1, -0.25, 0.0, 5.2, WALL, up=True)
SW.front(tg, k0, k1, -0.25, 5.2, 7.9, GLASSG)
SW.flat(tw, k0, k1, -0.25, 0.0, 7.9, SOFFIT, up=False)
for k in range(k0, k1 + 1, 2):
    SW.post(tw, k, 0.08, -0.25, -0.17, 5.2, 7.9, MULL)
SW.front(tw, k0, k1, 0.0, 7.9, 9.7, SLABE)
SW.flat(tw, k0, k1, -1.8, 0.0, 9.7, DECK)
# the rooms' glass, 1.8 m back, mullions, two cream piers
SW.front(tg, k0, k1, -1.8, 9.7, ZC0, GLASSB)
for k in range(k0, k1 + 1):
    SW.post(tw, k, 0.1, -1.8, -1.72, 9.7, ZC0, MULL)
for k in (k0 + (k1 - k0) // 3, k0 + 2 * (k1 - k0) // 3):
    SW.post(tw, k, 0.7, -1.8, -1.3, 9.7, ZC0, WALL)
# the balconies: slab, its orange edge, the soffit, the rail (a see-through band of rods under a steel handrail)
for z in FLOORS[1:]:
    SW.flat(tw, k0, k1, -1.8, 0.0, z + 0.05, DECK)
    SW.front(tw, k0, k1, 0.0, z - 0.5, z + 0.05, SLABE)
    SW.flat(tw, k0, k1, -1.8, 0.0, z - 0.5, SOFFIT, up=False)
    SW.front(tw, k0, k1, -0.08, z + 0.05, z + 1.05, RAILG)
    SW.flat(tw, k0, k1, -0.13, -0.03, z + 1.1, STEEL)

# The entrance-side arc: a bay glazed in brown frames between plain ends; below it the lobby's glass under the
# porte-cochère, the podium against its north part.
NE = Arc(TH3, TH4, 26)
e0, e1 = 3, 19                                    # the bay (~18 m); a plain end with a window a storey to the south,
NE.front(tw, 0, e0, 0.0, ZR, ZC0, WALL)           # a longer one to the north, a window column by the bay, blank after
NE.front(tw, e1, NE.n, 0.0, ZR, ZC0, WALL)
for m in (1, e1 + 1):
    for j, z in enumerate(FLOORS):
        NE.front(tg, m, m + 1, 0.03, z + 0.95, z + (2.9 if j == 7 else 2.6), GLASS)
NE.front(tg, e0, e1, -0.15, ZR, ZC0, GLASSB)
NE.side(tw, e0, -0.15, 0.0, ZR, ZC0, FRAME, 1)
NE.side(tw, e1, -0.15, 0.0, ZR, ZC0, FRAME, -1)
for z in FLOORS:
    NE.front(tw, e0, e1, 0.0, max(ZR, z - 0.45), z + 0.45, FRAME)
for k in range(e0, e1 + 1):
    NE.post(tw, k, 0.12, -0.15, -0.05, ZR, ZC0, FRAME)
# broad frames at its ends and a quarter in from them (narrow, wide, narrow: two panes, four, two)
for k in (e0, e0 + (e1 - e0) // 4, e1 - (e1 - e0) // 4, e1):
    NE.post(tw, k, 0.75, 0.0, 0.22, ZR, ZC0, FRAME)
# below: the podium covers it from th ~70 deg; south of that the lobby's glass and the first floor
TH_POD = ell_th((15.78, -20.47))
kp = max(1, min(NE.n - 1, round((TH_POD - TH3) / (TH4 - TH3) * NE.n)))
NE.front(tw, kp, NE.n, 0.0, ZB, ZR, WALL)
NE.front(tw, 0, kp, 0.0, ZB, 0.35, WALL)
NE.front(tg, 0, kp, -0.3, 0.35, 4.0, GLASSG)
NE.flat(tw, 0, kp, -0.3, 0.0, 0.35, WALL, up=True)
NE.flat(tw, 0, kp, -0.3, 0.0, 4.0, SOFFIT, up=False)
NE.side(tw, 0, -0.3, 0.0, 0.35, 4.0, WALL, 1)
NE.side(tw, 0, -0.2, 0.0, 5.2, 8.1, WALL, 1)
NE.front(tw, 0, kp, 0.0, 4.0, 5.2, WALL)
NE.front(tg, 0, kp, -0.2, 5.2, 8.1, GLASSG)
NE.flat(tw, 0, kp, -0.2, 0.0, 5.2, WALL, up=True)
NE.flat(tw, 0, kp, -0.2, 0.0, 8.1, SOFFIT, up=False)
NE.front(tw, 0, kp, 0.0, 8.1, ZR, WALL)
for k in range(0, kp + 1, 2):
    NE.post(tw, k, 0.08, -0.3, -0.22, 0.35, 4.0, MULL)

# The crown: a ring of bronze panels round the whole ellipse, its inner face over the roof; two louvre panels on the
# entrance side either side of where the lettering is.
RING = Arc(0.0, 2 * math.pi, 64)
RING.front(tw, 0, RING.n, 0.6, ZC0, ZC1, CROWN)
RING.flat(tw, 0, RING.n, -0.4, 0.6, ZC1, CROWNI)
RING.back(tw, 0, RING.n, -0.4, ZROOF, ZC1, CROWNI)
RING.flat(tw, 0, RING.n, -0.4, 0.6, ZC0, SOFFIT, up=False)
for kk in (e0 + 1, e1 - 1):
    LV = Arc(NE.th[kk] - 0.1, NE.th[kk] + 0.1, 4)
    LV.front(tw, 0, LV.n, 0.65, ZC1 - 2.3, ZC1 - 0.9, LOUV)

# ------------------------------------------------------------------------------------------------ the roofs
tw.polygon(OUTLINE, ZROOF, ROOF)
# the south-east wing's south end: a darker membrane, a plant enclosure and a lift motor room
_p = [add(add(C0, U2, 44.0), N2, 0.3), add(D, N2, 0.3), add(D, N2, W - 0.3), add(add(C0, U2, 44.0), N2, W - 0.3)]
tw.polygon(_p, ZROOF + 0.02, ROOFD)


def roofbox(o, u, n, s0, s1, d0, d1, z0, z1, mat):
    q = [add(add(o, u, s0), n, d0), add(add(o, u, s1), n, d0), add(add(o, u, s1), n, d1), add(add(o, u, s0), n, d1)]
    tw.prism(A.ccw(q), z0, z1, mat, mat)


roofbox(C0, U2, N2, 50.0, 61.0, 5.0, 14.0, ZROOF, ZROOF + 2.6, WALLD)       # plant enclosure
roofbox(C0, U2, N2, 52.0, 58.0, 7.0, 12.0, ZROOF + 2.6, ZROOF + 3.4, PLANT)
roofbox(C0, U2, N2, 14.0, 19.0, 8.0, 12.0, ZROOF, ZROOF + 3.0, WALLD)       # lift motor rooms by the drum
roofbox(A0, U1, N1, 44.0, 49.0, 8.0, 12.0, ZROOF, ZROOF + 3.0, WALLD)
roofbox(A0, U1, N1, 4.0, 9.5, 11.0, 17.0, ZROOF, ZROOF + 4.2, WALLD)     # the stair and lift tower at the north-west end
# inside the crown: plant
for (th, r, w_, h) in ((1.2, 0.45, 3.0, 2.2), (3.6, 0.5, 4.0, 2.0), (5.4, 0.35, 2.5, 1.8)):
    x, y = EC[0] + r * EA * math.cos(th) * EU[0] + r * EB * math.sin(th) * EV[0], EC[1] + r * EA * math.cos(th) * EU[1] + r * EB * math.sin(th) * EV[1]
    tw.box(x - w_ / 2, y - w_ / 2, ZROOF, x + w_ / 2, y + w_ / 2, ZROOF + h, PLANT)
# photovoltaic arrays on the north-west wing: five rows across it, tilted to the south
for s in (14.0, 20.0, 26.0, 32.0, 38.0):
    a0, a1 = add(add(A0, U1, s), N1, 2.0), add(add(A0, U1, s), N1, 12.5)
    b0, b1 = add(a0, U1, 3.2), add(a1, U1, 3.2)
    tw.quad((a0[0], a0[1], ZROOF + 0.5), (b0[0], b0[1], ZROOF + 1.2), (b1[0], b1[1], ZROOF + 1.2), (a1[0], a1[1], ZROOF + 0.5), PV)
    tw.quad((b0[0], b0[1], ZROOF), (b1[0], b1[1], ZROOF), (b1[0], b1[1], ZROOF + 1.2), (b0[0], b0[1], ZROOF + 1.2), PLANT)

# ------------------------------------------------------------------------------------------------ the podium
# OSM's outline (way 175996663), its edge along the tower moved just inside the tower's faces; the entrance box under
# the porte-cochère (OSM's 22.9,-16 .. 30.9,-9.7) is the glazed lobby, drawn with the canopy.
POD_OSM = [tuple(p) for p in next(f for f in SITE["features"] if f["id"] == "w175996663")["rings"][0]["outer"]]
_in = 0.4
_fq = add(add(F, U1, 0.3), N1, -_in)
_pq = add(PIN, (-(N1[0] + N2[0]) / 2, -(N1[1] + N2[1]) / 2), _in)
_arc = [ell(TH4 - (TH4 - TH_POD) * k / 6, -_in) for k in range(7)]
POD = [_fq, _pq] + _arc + [POD_OSM[5], POD_OSM[6], POD_OSM[9]] + POD_OSM[10:] + [POD_OSM[0]]
HIDDEN = set(range(0, len(_arc) + 2))             # the edges inside the tower (from _fq along the tower to OSM's point)
pb = A.Builder("ground-midmov-podium")
for i in range(len(POD)):
    p, q = POD[i], POD[(i + 1) % len(POD)]
    if i in HIDDEN or math.dist(p, q) < 0.5:
        continue
    f = Face(p, q)
    nb = int(f.L / 3.6)
    ops_g, ops_1 = [], []
    if nb >= 1:
        bw = f.L / nb
        ops_g = [(bw * j + 0.45, bw * (j + 1) - 0.45, GLASSG, 0.2) for j in range(nb)]
        ops_1 = [(bw * j + 0.7, bw * (j + 1) - 0.7, GLASSG, 0.2) for j in range(nb)]
    f.rows(pb, tg, [(ZB, 0.4, []), (0.4, 3.7, ops_g), (3.7, 4.9, []), (4.9, 7.0, ops_1), (7.0, ZPODP, [])])
    f.box(pb, 0.0, f.L, 0.0, 0.25, 3.7, 4.2, WALL, bottom=True)
    f.back(pb, 0.0, f.L, -0.3, ZPOD, ZPODP, WALLD)
    f.flat(pb, 0.0, f.L, -0.3, 0.0, ZPODP, WALLD)
pb.polygon(A.ccw(POD), ZPOD, ROOF)
# the ballroom's raised roof, a strip of rooflights beside it, a lantern; in the podium's own axes
PO = POD_OSM[0]
PU = (math.sin(math.radians(125.35)), math.cos(math.radians(125.35)))
PN = (-PU[1], PU[0])


def pq(u0, u1, v0, v1):
    return A.ccw([add(add(PO, PU, u0), PN, v0), add(add(PO, PU, u1), PN, v0), add(add(PO, PU, u1), PN, v1), add(add(PO, PU, u0), PN, v1)])


pb.prism(pq(33.0, 71.0, 17.0, 39.5), ZPOD, 11.2, WALL, ROOF)
pb.prism(pq(33.4, 70.6, 17.4, 39.1), 11.2, 11.9, WALLD)
pb.polygon(pq(35.0, 55.0, 40.3, 44.0), ZPOD + 0.05, GLASSG)
pb.prism(pq(12.5, 21.5, 3.0, 12.0), ZPOD, 9.6, WALL, ROOF)
pb.prism(pq(13.5, 20.5, 4.0, 11.0), 9.6, 10.6, GLASSG, ROOFD)
pb.done()

# ------------------------------------------------------------------------------------------------ the porte-cochère
# Its roof from the satellite: 23.6 x 10.1 m, the long side along 125 deg; a deep fascia in two tiers on square
# columns, 6.5 m clear; under its north-west half the glazed lobby (OSM's entrance box).
cb = A.Builder("ground-midmov-porch")
CW, CN, CE, CS = (20.1, -14.1), (26.3, -6.0), (45.6, -19.6), (39.8, -27.8)
CU = unit(CN, CE)
CV = unit(CS, CE)                                  # across, towards the north-east
LEN, WID = math.dist(CN, CE), math.dist(CE, CS)


ZCL = 6.5
CS2 = add(CS, CU, -LEN)                            # the canopy's west corner, its frame's origin


def cq2(u0, u1, v0, v1):
    return A.ccw([add(add(CS2, CU, u0), CV, v0), add(add(CS2, CU, u1), CV, v0), add(add(CS2, CU, u1), CV, v1), add(add(CS2, CU, u0), CV, v1)])


cb.prism(cq2(0.0, LEN, 0.0, WID), ZCL, ZCL + 1.8, WALL, ROOFD, bottom=True)
cb.prism(cq2(0.8, LEN - 0.8, 0.8, WID - 0.8), ZCL + 1.8, ZCL + 2.7, WALL, ROOFD)
for u in (1.6, LEN / 2, LEN - 1.6):
    for v in (1.4, WID - 1.4):
        cb.prism(cq2(u - 0.45, u + 0.45, v - 0.45, v + 0.45), ZB, ZCL, WALL)
# the lobby box: glass in a frame, a flat roof
LB = [(22.9, -16.0), (33.07, -22.87), (38.56, -15.4), (30.91, -9.67)]
LB = A.ccw(LB)
for i in range(4):
    f = Face(LB[i], LB[(i + 1) % 4])
    f.front(tg, 0.0, f.L, 0.0, 0.0, 4.6, GLASSG)
    for s in [f.L * j / 4 for j in range(5)]:
        f.box(cb, max(0.0, s - 0.1), min(f.L, s + 0.1), 0.0, 0.1, 0.0, 4.6, MULL, top=False)
cb.prism(LB, 4.6, 5.2, WALL, ROOF)
cb.done()

tw.done()
tg.done()

# ------------------------------------------------------------------------------------------------ flag and planting
A.write_flags("movenpick", [{"x": 47.0, "y": -31.0, "z": 0.0, "on": "ground", "h": 10.0, "d": 0.12, "finish": 1,
                             "plinth": False, "fly": 1.8, "hoist": 1.2, "design": "ghana"}])
# Read off Google's 2026 imagery: coconut palms round the round lawn east of the pool, along the pool deck and in the
# grove south of it, in front of the round tower; small trees and shrubs along the lawns; the forecourt garden's palms
# and shrubs; the row of trees on the north-east boundary towards Cedi House; trees by the car parks.
PLANTS = [("palm", -40.0 + 11.0 * math.cos(2 * math.pi * k / 9), -48.0 + 11.0 * math.sin(2 * math.pi * k / 9), 0.8) for k in range(9)]
PLANTS += [("palm", x, y, 0.85) for x, y in ((-10, -72), (-9, -80), (-10, -88), (-13, -95), (-22, -42), (-27, -37), (-15, -48),
                                             (-67, -62))]
PLANTS += [("palm", x, y, 0.9) for x, y in ((-58, -114), (-50, -109), (-42, -115), (-35, -106), (-28, -113), (-22, -104), (-15, -111),
                                            (-8, -104), (-74, -112))]
PLANTS += [("small", x, y, 0.7) for x, y in ((-77, -22), (-70, -25), (-64, -28), (-57, -31), (-51, -35))]
PLANTS += [("tree", -36, -18, 0.8), ("tree", -31, -24, 0.7), ("tree", -27, -30, 0.6), ("tree", -17, -61, 0.7), ("tree", -22, -57, 0.6),
           ("tree", -68, 35, 1.3), ("tree", -72, 86, 1.0), ("tree", 2, -105, 0.8), ("small", -5, -92, 0.6),
           ("shrub", -64, -4, 0.4), ("shrub", -59, -12, 0.4)]
PLANTS += [("palm", 53, -22, 0.7), ("palm", 60, -27, 0.7), ("palm", 47, -55, 0.7), ("palm", 66, 25, 0.8), ("palm", 70, 28, 0.8),
           ("tree", 73, -76, 0.9), ("tree", 55, -100, 0.8), ("tree", 57, 45, 0.8), ("tree", 62, 40, 0.8), ("small", 40, 58, 0.6)]
PLANTS += [("shrub", x, y, 0.45) for x, y in ((45, -33), (66, -37), (52, -42), (63, -45), (72, -45), (64, 8), (68, 6))]
PLANTS += [("tree", x, y, 0.8) for x, y in ((15, 87), (22, 84), (30, 80), (38, 75), (44, 70), (50, 66), (56, 62), (62, 58), (68, 54),
                                            (74, 50))]
PLANTS += [("small", x, y, 0.6) for x, y in ((26, 47), (32, 43), (38, 40))]
A.write_plants("movenpick", SITE, PLANTS)
A.export("movenpick")
