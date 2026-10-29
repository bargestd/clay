"""Okaiman Kingdom Hall of Jehovah's Witnesses, Nii Okaiman West: the hall on the corner of Esi Ahoofe Link and Hon.
Ayorkor Street, 366 m north-east of the Koomson's in Tabora (Kobina knows it well). OSM has nothing here; Open
Buildings has its roof (ob@-4497.7,789.4, 20.2 x 14.2 m).

Built in the cream it was repainted in by February 2026 (the newest evidence, as asked), not the mauve of the 2024
Street View; the fence's wall and piers are taken to be cream too (only the boundary walls are seen repainted), the
railings and gates stay orange-brown.

References (looked at only; docs/hero/landmarks/jw-okaiman.md): Google Street View, Sept 2024, on Esi Ahoofe Link (the
front square on at 90, 60 and 50 deg fields of view, obliquely from the west-north-west and the north-east, the west
end and the side yard's gate) and on Hon. Ayorkor Street (the east gable over the boundary wall, the annex and its
polytank); a visitor's photo on Google Maps (Oscar Ampomah, taken Feb 2026): the west bay and the west gable wall, cream,
the brown step-tile roof and fascias, the hexagonal pavers, the tiled hand-wash counter; the satellite (Esri, undated;
Google, 2026 at 0.03 m a pixel) for the plan. Sizes: the gables, the front eave and the roof's ends on Open Buildings'
outline; the back eave, the ridge cap, the fence, the east wall and the side yard's west wall where Google's 2026
imagery has them (the roof's back edge is 1.3 m inside the outline, the ridge 1.8 m forward of its middle); along the
front, the face-on Street View (the east bay to the portico's column 4.2 m, the portico 11.5 m, the west bay 3.4 m);
heights from the 2026 photo (the eave soffit 3.95 m over the pavers, windows 1.55 to 2.9 m, the JW.ORG panel 0.6 x
0.82 m as the scale) and the pano (the yard 0.35 m over the road, the fence's low wall 0.95 m and its piers 2.3 m, the
eaves 4.3 m over the road); the east gable seen square on for the ridge (1.3 m over the eaves). Every Street View was
rendered from its panorama's place (refitted: the cars' GPS is 2 to 3 m out) and laid on it.

Frame: u along the front, east-north-east positive (67.9 deg); v across, north-north-west positive, towards Esi
Ahoofe Link (the end bays' fronts at v = 6.4, the fence at 11.85); z up from the yard, which the hall's parts stand on
(they are lifted YL over the model's ground; the walls and the fence stand on the road's level). The anchor is the
middle of the outline.

- The hall: one tall storey of cream render on a plinth course, pilasters at its corners and along both gables, under
  a gable roof of chocolate-brown step-tile sheet, the ridge forward of the middle (the front slope the steeper), brown
  timber fascia and barge boards, pale soffits and a grey ridge cap. The two end bays come forward to the front line;
  between them the front is set back 2 m behind the portico: a deep band lapping over the bays, on two corner columns
  and the arcade of four narrow round-headed openings; behind it the entrance porch (the brown double door with lattice
  panels, a meter box, a ceiling lamp) and two windows. On the band, a little west of the middle, the raised sign block
  with its pale cap carries the blue sign board in a white frame (blank; its small JW.ORG square pale). In the west bay
  the window and the blue JW.ORG panel (blank) at the corner, the tiled hand-wash counter with its trough and taps. The
  windows are very dark brown frames of three panels with grilles of square bars over louvred glass; on the west gable
  two narrow windows and a narrow door on a step; globe lamps on the walls.
- The annex along the east gable: rows of breeze-block vents under a rusty lean-to roof on a brown fascia, its taller
  north end the stand of the black ribbed polytank.
- The front fence on Esi Ahoofe Link: a low cream wall, square capped piers, orange-brown railings with spear tops; the
  pedestrian double gate on the entrance's axis and the vehicle gate before the west bay, each a pair of sheets rising
  to their meeting edge under railings. West of it, on the same line, an opening onto a cobbled apron, the side yard's
  sheet gate and two bays of fence. The solid cream boundary walls with pilasters: on Hon. Ayorkor Street (its corner
  with the fence cut on the diagonal, as Google 2026 has it), behind the hall, and on the side yard's west side.
- The grounds paved in hexagonal pavers (grey-brown) 0.35 m over the road, the cobbles ramping down to it, a concrete
  apron and step at the pedestrian gate. The meeting-times board on its posts inside the north-east corner (blank). The
  potted shrubs along the fence are the game's hedges, clipped round. No trees on the plot.

Guessed: the rear (south) wall, never seen (four windows like the front's); the portico's depth (2 m); the annex's
length; the ridge's height; the side yard's back and its gate's leaf; whether the fence was repainted cream.
"""
import math
import sys
from pathlib import Path

from mathutils.geometry import tessellate_polygon
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
LID = "jw-okaiman"
S = A.site(LID)

# ------------------------------------------------------------------------------------------------ frame and sizes
T = (0.92653, 0.37622)             # along the front, 67.9 deg
V = (-0.37622, 0.92653)            # across, towards the road (337.9 deg)
F0 = ((0.0, 0.0), T, V)            # the frame for Builder.obox: s = u, d = v


def P(u, v, z=0.0):
    return (T[0] * u + V[0] * v, T[1] * u + V[1] * v, z)


def XY(u, v):
    return (T[0] * u + V[0] * v, T[1] * u + V[1] * v)


# Heights are over the yard, which stands YL over the road (the pano: the fence's low wall 0.95 m on the road side, the
# yard seen over it through the railings; the eaves 4.35 m over the road, 3.95 m over the pavers in the 2026 photo)
YL = 0.35
ZB = -2.5                          # walls run this far below the ground
UW, UE = -9.45, 9.6                # the gable walls
VF, VK = 6.4, -5.1                 # the front (the end bays) and the back walls
VR = 4.4                           # the wall set back behind the portico
UCE, UCW = 5.35, -6.1              # the portico's corner columns' inner faces (the end bays' edges behind the band)
UBE, UBW = 6.45, -7.0              # the band's ends: it laps over the end bays' fronts
UWR, UER = -10.07, 10.3            # the roof's ends (Open Buildings' outline; Google 2026 to the east)
VE, VEK = 7.1, -5.8                # the eaves' edges: the front on the outline, the back where Google's 2026 roof ends
VRID = 1.8                          # the ridge's line: forward of the middle (Google 2026's ridge cap; the east gable's
                                   # apex over the polytank's north side)
ZS = 3.95                          # the eave soffits, the walls' top
ZEE = 4.25                         # the roof's surface at the eaves' edge
ZR = 5.55                          # the ridge (1.3 m over the eaves: the east gable square on)
KF, KB = (ZR - ZEE) / (VE - VRID), (ZR - ZEE) / (VRID - VEK)   # the front and back slopes (13.8, 9.8 deg)
ZBT, ZBB = 4.75, 3.9               # the portico's band: its top (above the eaves: no roof shows over it), its underside
VBF = 6.62                         # the band's face
FL = 0.15                          # the portico's floor
WZ0, WZ1 = 1.55, 2.9               # the windows: sill, head (the 2026 photo)

# ------------------------------------------------------------------------------------------------ looks (cream, 2026)
WALL = A.op("render", "#e2cb92", rough=0.85, wear=0.4)        # warm yellow cream render (the 2026 photo)
PLINTH = A.op("render", "#cdb47e", rough=0.9, wear=0.5)
CAP = A.op("render", "#e7decb", rough=0.8, wear=0.35)         # the sign block's and the piers' caps
CEIL = A.op("render", "#e6dfce", rough=0.85, wear=0.3)        # soffits, the portico's ceiling
ROOF = A.op("tile", "#5e3121", rough=0.5, metal=0.3, wear=0.35)    # chocolate-brown step-tile sheet
FASCIA = A.op("wood", "#5e3321", rough=0.7)                    # brown timber fascia and barge boards
RIDGE = A.op("metal", "#b9b8b2", rough=0.5, metal=0.6, wear=0.3)   # the grey cappings (2026)
FRAME = A.op("metal", "#3f2519", rough=0.55, metal=0.3, wear=0.2)  # window frames, grilles: very dark brown
GLASS = A.gl("#2e3438", 0.35, rooms=True)
DOOR = A.op("wood", "#5a3424", rough=0.6)                      # the brown timber doors
DARK = A.op("concrete", "#2a2624", rough=0.95)
BLUE = A.op("acp", "#2c3f8f", rough=0.4, wear=0.1)           # the sign board (blank)
JWBLUE = A.op("acp", "#3462b0", rough=0.4, wear=0.1)         # the JW.ORG panel (blank)
PALE = A.op("acp", "#eef0f2", rough=0.4)
RAIL = A.op("metal", "#8f5232", rough=0.6, metal=0.3, wear=0.3)    # orange-brown railings and gates
PAVE = A.op("pitch", "#7a6a58", rough=0.9, wear=0.4)           # hexagonal pavers, grey-brown
COBBLE = A.op("pitch", "#8a7a66", rough=0.95, wear=0.5)
CONC = A.op("concrete", "#bdb3a2", rough=0.9, wear=0.55)
TILEG = A.op("tile", "#c0c2bf", rough=0.4, wear=0.2)          # the counter's pale grey tiles (2026)
STEEL = A.op("metal", "#c8ccce", rough=0.3, metal=0.9)
TANK = A.op("render", "#1f2224", rough=0.6)                   # the black polytank
TIN = A.op("ribbed", "#8a4c33", rough=0.7, metal=0.3, wear=0.6)    # the annex's rusty sheets
LAMP = A.op("render", "#f2efe6", rough=0.3)
METER = A.op("metal", "#9a9c98", rough=0.5, metal=0.5, wear=0.3)


# ------------------------------------------------------------------------------------------------ helpers
class Face:
    """A wall line from a to b in (u, v): t along it, d out (to the right of travel), z up."""

    def __init__(self, a, b):
        self.a = a
        du, dv = b[0] - a[0], b[1] - a[1]
        self.L = math.hypot(du, dv)
        self.t = (du / self.L, dv / self.L)
        self.n = (self.t[1], -self.t[0])

    def uv(self, t, d):
        return (self.a[0] + self.t[0] * t + self.n[0] * d, self.a[1] + self.t[1] * t + self.n[1] * d)

    def p(self, t, d, z):
        return P(*self.uv(t, d), z)

    def q(self, b, t0, t1, d, z0, z1, mat):
        b.quad(self.p(t0, d, z0), self.p(t1, d, z0), self.p(t1, d, z1), self.p(t0, d, z1), mat)

    def box(self, b, t0, t1, d0, d1, z0, z1, mat, bottom=False):
        c = [self.p(t0, d0, z0), self.p(t1, d0, z0), self.p(t1, d1, z0), self.p(t0, d1, z0),
             self.p(t0, d0, z1), self.p(t1, d0, z1), self.p(t1, d1, z1), self.p(t0, d1, z1)]
        for f in [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else []):
            b.face([c[i] for i in f], mat)


def facade(b, face, z0, z1, ops, t0=0.0, t1=None, plinth=True):
    """A wall with real openings: quads round them, reveals into them (ops: t0, t1, za, zb, depth); the plinth course,
    standing a little proud, from the ground to 0.6 m (the 2026 photo)."""
    t1 = face.L if t1 is None else t1
    ts = sorted({t0, t1} | {o[0] for o in ops} | {o[1] for o in ops})
    zs = sorted({z0, z1} | {o[2] for o in ops} | {o[3] for o in ops})
    zs = [z for z in zs if z0 <= z <= z1]
    for ta, tb in zip(ts, ts[1:]):
        for za, zb in zip(zs, zs[1:]):
            tm, zm = (ta + tb) / 2, (za + zb) / 2
            if any(o[0] < tm < o[1] and o[2] < zm < o[3] for o in ops):
                continue
            face.q(b, ta, tb, 0.0, za, zb, WALL)
    for (a, c, za, zb, dep) in ops:
        b.quad(face.p(a, 0, za), face.p(a, -dep, za), face.p(a, -dep, zb), face.p(a, 0, zb), WALL)
        b.quad(face.p(c, -dep, za), face.p(c, 0, za), face.p(c, 0, zb), face.p(c, -dep, zb), WALL)
        b.quad(face.p(a, 0, za), face.p(c, 0, za), face.p(c, -dep, za), face.p(a, -dep, za), WALL)
        b.quad(face.p(a, -dep, zb), face.p(c, -dep, zb), face.p(c, 0, zb), face.p(a, 0, zb), WALL)
    if plinth:                                     # the plinth course, broken by the doors
        cuts = sorted((o[0], o[1]) for o in ops if o[2] < 0.6)
        t = t0
        for (a, c) in cuts + [(t1, t1)]:
            if a - t > 0.05:
                face.box(b, t, a, 0.0, 0.03, ZB + 1.0, 0.6, PLINTH)
            t = max(t, c)


def grille(b, face, t0, t1, z0, z1, d, cols=3, cell=0.18, fw=0.05):
    """A burglar-proof grille: a frame, mullions into `cols` panels, a grid of square bars in each."""
    for (ta, tb, za, zb) in ((t0, t1, z0, z0 + fw), (t0, t1, z1 - fw, z1), (t0, t0 + fw, z0, z1), (t1 - fw, t1, z0, z1)):
        face.q(b, ta, tb, d, za, zb, FRAME)
    pw = (t1 - t0) / cols
    for k in range(1, cols):
        t = t0 + pw * k
        face.q(b, t - 0.025, t + 0.025, d, z0, z1, FRAME)
    nz = max(1, round((z1 - z0) / cell))
    for k in range(1, nz):
        z = z0 + (z1 - z0) * k / nz
        face.q(b, t0, t1, d + 0.004, z - 0.01, z + 0.01, FRAME)
    for c in range(cols):
        a = t0 + pw * c
        nt = max(1, round(pw / cell))
        for k in range(1, nt):
            t = a + pw * k / nt
            face.q(b, t - 0.01, t + 0.01, d + 0.008, z0, z1, FRAME)


def window(b, g, face, t0, t1, z0, z1):
    """A window: its reveal (cut by facade), the glass louvres, the grille, a sill."""
    face.q(g, t0, t1, -0.12, z0, z1, GLASS)
    grille(b, face, t0, t1, z0, z1, -0.035, cols=3 if t1 - t0 > 1.2 else 1)
    face.box(b, t0 - 0.04, t1 + 0.04, -0.16, 0.05, z0 - 0.05, z0, CAP, bottom=True)


def bar(b, p, q, w, mat):
    """A thin bar between two points as two crossed strips (the runtime draws both faces)."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    if abs(dx) + abs(dy) < 1e-6:
        for (ex, ey) in ((w / 2, 0.0), (0.0, w / 2)):
            b.quad((p[0] - ex, p[1] - ey, p[2]), (p[0] + ex, p[1] + ey, p[2]), (q[0] + ex, q[1] + ey, q[2]), (q[0] - ex, q[1] - ey, q[2]), mat)
        return
    L = math.hypot(dx, dy)
    bx, by = -dy / L * w / 2, dx / L * w / 2
    b.quad((p[0] + bx, p[1] + by, p[2]), (q[0] + bx, q[1] + by, q[2]), (q[0] - bx, q[1] - by, q[2]), (p[0] - bx, p[1] - by, p[2]), mat)
    b.quad((p[0], p[1], p[2] - w / 2), (q[0], q[1], q[2] - w / 2), (q[0], q[1], q[2] + w / 2), (p[0], p[1], p[2] + w / 2), mat)


def fine(b, outer, z, mat, maxe=3.0, holes=()):
    """A ground polygon (u, v), with holes, cut into triangles no longer than maxe a side, to drape over the terrain."""
    loops = [[Vector((p[0], p[1], 0.0)) for p in r] for r in [outer, *holes]]
    loop = [v for r in loops for v in r]

    def split(a, c, d):
        la, lc, ld = (c - d).length, (d - a).length, (a - c).length
        if max(la, lc, ld) <= maxe:
            if (c - a).cross(d - a).z < 0:
                c, d = d, c
            b.face([P(a.x, a.y, z), P(c.x, c.y, z), P(d.x, d.y, z)], mat)
        elif la >= lc and la >= ld:
            m = (c + d) / 2
            split(a, c, m)
            split(a, m, d)
        elif lc >= ld:
            m = (d + a) / 2
            split(c, d, m)
            split(c, m, a)
        else:
            m = (a + c) / 2
            split(d, a, m)
            split(d, m, c)

    for tri in tessellate_polygon(loops):
        split(*(loop[i] for i in tri))


# ================================================================================================ the hall
hb = A.Builder("ground-midjwo-walls")
hg = A.Builder("ground-midjwo-glass")
hr = A.Builder("ground-midjwo-roof")

# (faces run so that their outside, right of travel, is the road's side: the fronts from east to west)
# the east bay's front, to the portico's corner column: its window, a lamp over it
FBE = Face((UE, VF), (UCE, VF))
facade(hb, FBE, ZB, ZS, [(1.7, 3.8, WZ0, WZ1, 0.16)])
window(hb, hg, FBE, 1.7, 3.8, WZ0, WZ1)
lx, ly, _ = FBE.p(2.8, 0.12, 0.0)
FBE.box(hb, 2.75, 2.85, 0.0, 0.08, 3.5, 3.58, FRAME)
hb.lathe(lx, ly, [(0.0, 3.4, LAMP), (0.1, 3.45, LAMP), (0.1, 3.55, LAMP), (0.0, 3.6, LAMP)], seg=8)
# the west bay's front, from the column: the window, the JW.ORG panel (blank) high at the corner, the hand-wash counter
FBW = Face((UCW, VF), (UW, VF))
facade(hb, FBW, ZB, ZS, [(0.6, 2.25, WZ0, WZ1, 0.16)])
window(hb, hg, FBW, 0.6, 2.25, WZ0, WZ1)
FBW.box(hb, 2.3, 2.9, 0.0, 0.03, 2.95, 3.77, JWBLUE, bottom=True)
lx, ly, _ = FBW.p(0.3, 0.12, 0.0)
FBW.box(hb, 0.25, 0.35, 0.0, 0.08, 3.25, 3.33, FRAME)
hb.lathe(lx, ly, [(0.0, 3.15, LAMP), (0.1, 3.2, LAMP), (0.1, 3.3, LAMP), (0.0, 3.35, LAMP)], seg=8)
FBW.box(hb, 0.45, 1.6, 0.0, 0.62, -1.0, 0.98, TILEG)                           # the hand-wash counter, tiled
FBW.box(hb, 0.55, 1.5, 0.1, 0.52, 0.82, 0.982, DARK)                            # its basin trough
for t in (0.75, 1.3):                                                           # the taps
    FBW.box(hb, t - 0.02, t + 0.02, 0.0, 0.18, 1.05, 1.09, STEEL, bottom=True)

# the set-back front behind the portico (t from its east end): the entrance door (u 1.85 to 3.55), a window behind the
# arcade, a wide one west of it
FR = Face((UCE, VR), (UCW, VR))
DOOR_T = (UCE - 3.55, UCE - 1.85)
WIN_R = [(UCE + 0.4, UCE + 2.0), (UCE + 3.35, UCE + 5.45)]
facade(hb, FR, ZB, ZBB, [(DOOR_T[0], DOOR_T[1], FL, FL + 2.35, 0.15)] + [(a, c, WZ0, WZ1, 0.16) for a, c in WIN_R], plinth=False)
for a, c in WIN_R:
    window(hb, hg, FR, a, c, WZ0, WZ1)
d0, d1 = DOOR_T                                              # the double door: panelled leaves, a lattice panel in each
mid = (d0 + d1) / 2
FR.q(hb, d0, d1, -0.15, FL, FL + 2.35, DOOR)
FR.q(hb, mid - 0.012, mid + 0.012, -0.145, FL, FL + 2.35, FRAME)
for (a, c) in ((d0 + 0.12, mid - 0.1), (mid + 0.1, d1 - 0.12)):
    za, zc = FL + 1.0, FL + 2.15
    for (ta, tb, zz0, zz1) in ((a, c, za, za + 0.04), (a, c, zc - 0.04, zc), (a, a + 0.04, za, zc), (c - 0.04, c, za, zc)):
        FR.q(hb, ta, tb, -0.14, zz0, zz1, DARK)
    for k in range(1, 6):                                    # the lattice: two families of diagonals
        f = k / 6
        for (p0, p1) in (((a + (c - a) * f, za), (c, za + (1 - f) * (zc - za))), ((a + (c - a) * f, za), (a, za + f * (zc - za)))):
            hb.quad(FR.p(p0[0] - 0.012, -0.135, p0[1]), FR.p(p0[0] + 0.012, -0.135, p0[1]),
                    FR.p(p1[0] + 0.012, -0.135, p1[1]), FR.p(p1[0] - 0.012, -0.135, p1[1]), DARK)
    for (zz0, zz1) in ((FL + 0.15, FL + 0.85),):
        for (ta, tb, z0_, z1_) in ((a, c, zz0, zz0 + 0.04), (a, c, zz1 - 0.04, zz1), (a, a + 0.04, zz0, zz1), (c - 0.04, c, zz0, zz1)):
            FR.q(hb, ta, tb, -0.14, z0_, z1_, DARK)
FR.box(hb, 0.65, 1.15, 0.0, 0.18, 2.2, 2.8, METER, bottom=True)                  # the meter box by the door
# the recess's sides: the end bays' returns, from the front line back to the set-back wall
for (u, a, c) in ((UCE, VF, VR), (UCW, VR, VF)):
    f = Face((u, a), (u, c))
    facade(hb, f, ZB, ZBB, [], plinth=False)

# the gables: the east one blank behind the annex, two pilasters; the west one with two narrow windows and a narrow door
FE = Face((UE, VK), (UE, VF))
facade(hb, FE, ZB, ZS, [])
for t in (4.3, 8.6):
    FE.box(hb, t - 0.2, t + 0.2, 0.0, 0.07, -1.0, ZS, WALL)
FW_ = Face((UW, VF), (UW, VK))
W_OPS = [(1.4, 2.0, WZ0, WZ0 + 1.5, 0.16), (2.6, 3.2, WZ0, WZ0 + 1.5, 0.16), (7.25, 8.05, 0.2, 2.3, 0.12)]
facade(hb, FW_, ZB, ZS, W_OPS)
for (a, c, za, zb, _) in W_OPS[:2]:
    window(hb, hg, FW_, a, c, za, zb)
a, c = W_OPS[2][:2]
FW_.q(hb, a, c, -0.12, 0.2, 2.3, DOOR)
FW_.box(hb, a - 0.15, c + 0.15, 0.0, 0.45, -1.0, 0.2, CONC)                      # its step
for t in (2.3, 9.4):
    FW_.box(hb, t - 0.2, t + 0.2, 0.0, 0.07, -1.0, ZS, WALL)
lx, ly, _ = FW_.p(3.7, 0.12, 0.0)
FW_.box(hb, 3.65, 3.75, 0.0, 0.08, 2.72, 2.8, FRAME)
hb.lathe(lx, ly, [(0.0, 2.62, LAMP), (0.1, 2.67, LAMP), (0.1, 2.77, LAMP), (0.0, 2.82, LAMP)], seg=8)
# the corner piers at the front, a little proud of both faces
hb.obox(F0, UW - 0.06, UW + 0.45, VF - 0.45, VF + 0.06, -1.0, ZS, WALL)
hb.obox(F0, UE - 0.45, UE + 0.06, VF - 0.45, VF + 0.06, -1.0, ZS, WALL)
# the back: four windows like the front's (guessed)
FK = Face((UW, VK), (UE, VK))
BW = [(2.2, 4.0), (6.6, 8.4), (10.6, 12.4), (15.0, 16.8)]
facade(hb, FK, ZB, ZS, [(a, c, WZ0, WZ1, 0.16) for a, c in BW])
for a, c in BW:
    window(hb, hg, FK, a, c, WZ0, WZ1)
# the gable triangles
for (u, a, c) in ((UW, VF, VK), (UE, VK, VF)):
    hb.face([P(u, a, ZS), P(u, c, ZS), P(u, VRID, ZR - 0.2)], WALL)

# ------------------------------------------------------------------------------------------------ the portico
# the floor a step up, the ceiling under the band; the band on the two corner columns and the arcade, lapping over the
# end bays' fronts; the arcade's four narrow round-headed openings; the sign block on the band
pf = A.Builder("ground-midjwo-portico")
pf.obox(F0, UCW, UCE, VR, VF, -1.0, FL, CONC)                                    # the floor and its step
pf.quad(P(UCW, VR, ZBB), P(UCE, VR, ZBB), P(UCE, VF, ZBB), P(UCW, VF, ZBB), CEIL)  # the ceiling
pf.obox(F0, UBW, UBE, VF, VBF, ZBB, ZBT, WALL, skip_bottom=False)                # the band, in front of the bays too
pf.obox(F0, UCW, UCE, VR, VF, ZBB + 0.3, ZBT - 0.05, WALL)                       # the slab behind it
pf.obox(F0, UBW - 0.03, UBE + 0.03, VF - 0.1, VBF + 0.03, ZBT, ZBT + 0.06, CAP)  # its top edge
UA0, UA1 = 1.2, -3.2                                                            # the arcade's ends
for (u0, u1) in ((UCE - 0.0, UCE + 0.4), (UCW - 0.4, UCW)):                      # the corner columns, a little proud
    pf.obox(F0, u0, u1, VF - 0.05, VBF, FL, ZBB, WALL)
FA = Face((UA0, VBF), (UA1, VBF))                    # t from its east end; out to the road
AW, AD, nseg = 0.73, 0.35, 8                         # an opening's width, the screen's depth
AP = (FA.L - 4 * AW) / 5
ZSP = 3.65 - AW / 2                                  # the springing (the crowns 0.25 m under the band)
opens = [(AP + k * (AW + AP), AP + k * (AW + AP) + AW) for k in range(4)]
for dd in (0.0, -AD):                                # its front and back faces
    t = 0.0
    for (a, c) in opens + [(FA.L, FA.L)]:
        FA.q(pf, t, a, dd, FL, ZBB, WALL)            # the pier before the opening
        t = c
    for (a, c) in opens:                             # over each head, a fan of quads up to the band
        r, m = (c - a) / 2, (a + c) / 2
        for j in range(nseg):
            t0_, z0_ = m - r * math.cos(math.pi * j / nseg), ZSP + r * math.sin(math.pi * j / nseg)
            t1_, z1_ = m - r * math.cos(math.pi * (j + 1) / nseg), ZSP + r * math.sin(math.pi * (j + 1) / nseg)
            pf.quad(FA.p(t0_, dd, z0_), FA.p(t1_, dd, z1_), FA.p(t1_, dd, ZBB), FA.p(t0_, dd, ZBB), WALL)
for (a, c) in opens:                                 # the reveals: the sides and the round heads
    r, m = (c - a) / 2, (a + c) / 2
    for t in (a, c):
        pf.quad(FA.p(t, 0.0, FL), FA.p(t, -AD, FL), FA.p(t, -AD, ZSP), FA.p(t, 0.0, ZSP), WALL)
    for j in range(nseg):
        t0_, z0_ = m - r * math.cos(math.pi * j / nseg), ZSP + r * math.sin(math.pi * j / nseg)
        t1_, z1_ = m - r * math.cos(math.pi * (j + 1) / nseg), ZSP + r * math.sin(math.pi * (j + 1) / nseg)
        pf.quad(FA.p(t0_, 0.0, z0_), FA.p(t1_, 0.0, z1_), FA.p(t1_, -AD, z1_), FA.p(t0_, -AD, z0_), WALL)
lx, ly, _ = P(2.4, 5.4)                              # the lamp on the porch's ceiling
pf.lathe(lx, ly, [(0.0, ZBB - 0.25, LAMP), (0.11, ZBB - 0.2, LAMP), (0.11, ZBB - 0.08, LAMP), (0.05, ZBB, FRAME)], seg=8)
# the sign block, a little west of the middle: rendered, a pale cap; the blue board in its white frame (blank), the
# small JW.ORG square at its west end pale
SB = -1.23
ZK = 5.62
pf.obox(F0, SB - 1.2, SB + 1.2, VBF - 0.45, VBF, ZBT - 0.1, ZK, WALL)
pf.obox(F0, SB - 1.27, SB + 1.27, VBF - 0.52, VBF + 0.07, ZK, ZK + 0.1, CAP)
pf.obox(F0, SB - 0.95, SB + 0.95, VBF, VBF + 0.03, ZBT + 0.0, ZK - 0.02, PALE)
pf.obox(F0, SB - 0.92, SB + 0.92, VBF + 0.03, VBF + 0.04, ZBT + 0.03, ZK - 0.05, BLUE)
pf.obox(F0, SB - 0.9, SB - 0.62, VBF + 0.04, VBF + 0.045, ZBT + 0.5, ZK - 0.1, PALE)
pf.done().location.z = YL

# ------------------------------------------------------------------------------------------------ the roof
# two slopes of step-tile sheet from the ridge; over the portico the front slope stops behind the band; brown fascia
# and barge boards, pale soffits under the eaves and the gables' overhang, a grey cap on the ridge
z_at = lambda v: ZR - (KF if v > VRID else KB) * abs(v - VRID)
VBK = VF                                             # over the portico the front slope ends behind the band
for (u0, u1, ve) in ((UWR, UBW, VE), (UBW, UBE, VBK), (UBE, UER, VE), (UWR, UER, VEK)):
    a, b_, c, d = P(u0, ve, z_at(ve)), P(u1, ve, z_at(ve)), P(u1, VRID, ZR), P(u0, VRID, ZR)
    hr.quad(a, b_, c, d, ROOF)
FH = 0.3
for (u0, u1, ve) in ((UWR, UBW, VE), (UBE, UER, VE), (UWR, UER, VEK)):
    z = z_at(ve)
    hr.quad(P(u0, ve, z - FH), P(u1, ve, z - FH), P(u1, ve, z + 0.02), P(u0, ve, z + 0.02), FASCIA)   # the fascia
    vw = VF if ve > 0 else VK
    hr.quad(P(u0, ve, ZS), P(u1, ve, ZS), P(u1, vw, ZS), P(u0, vw, ZS), CEIL)                    # the soffit
for (u, uw) in ((UWR, UW), (UER, UE)):                                                          # the gables' overhang
    for (va, vb) in ((VEK, VRID), (VRID, VE)):
        hr.quad(P(u, va, z_at(va) - FH), P(u, vb, z_at(vb) - FH), P(u, vb, z_at(vb) + 0.02), P(u, va, z_at(va) + 0.02), FASCIA)
        hr.quad(P(u, va, z_at(va) - 0.1), P(u, vb, z_at(vb) - 0.1), P(uw, vb, z_at(vb) - 0.1), P(uw, va, z_at(va) - 0.1), CEIL)
for sgn in (-1, 1):
    k = KF if sgn > 0 else KB
    hr.quad(P(UWR - 0.03, VRID, ZR + 0.05), P(UER + 0.03, VRID, ZR + 0.05), P(UER + 0.03, VRID + sgn * 0.2, ZR + 0.05 - 0.2 * k), P(UWR - 0.03, VRID + sgn * 0.2, ZR + 0.05 - 0.2 * k), RIDGE)
for o in (hb.done(), hg.done(), hr.done()):
    o.location.z = YL

# ================================================================================================ the east annex
# along the east gable: walls with rows of breeze-block vents, a rusty lean-to roof on a brown fascia; its north end
# taller, the stand of the black polytank (the tank at (10.7, 0.5) on Google's 2026 imagery)
an = A.Builder("ground-midjwo-annex")
UA = 12.05                                           # its outer face (the boundary wall 0.4 m beyond; Google 2026)
VA0, VA1, VT = -4.6, 1.4, -0.4                       # its ends; where the tank stand begins
ZAL, ZAH, ZTS = 2.65, 3.1, 3.15                      # the lean-to's outer and inner edges, the stand's top
an.obox(F0, UE, UA, VA0, VT, ZB, ZAL - 0.05, WALL)
an.obox(F0, UE, UA, VT, VA1, ZB, ZTS, WALL)
an.obox(F0, UE - 0.02, UA + 0.06, VT - 0.06, VA1 + 0.06, ZTS, ZTS + 0.08, CAP)
an.quad(P(UE, VA0 - 0.3, ZAH), P(UE, VT, ZAH), P(UA + 0.2, VT, ZAL), P(UA + 0.2, VA0 - 0.3, ZAL), TIN)
an.quad(P(UA + 0.2, VA0 - 0.3, ZAL), P(UA + 0.2, VT, ZAL), P(UA + 0.2, VT, ZAL - 0.25), P(UA + 0.2, VA0 - 0.3, ZAL - 0.25), FASCIA)
an.quad(P(UE, VA0 - 0.3, ZAH), P(UA + 0.2, VA0 - 0.3, ZAL), P(UA + 0.2, VA0 - 0.3, ZAL - 0.25), P(UE, VA0 - 0.3, ZAH - 0.25), FASCIA)
FAN = Face((UA, VA0), (UA, VA1))                     # its east face (outward: east)
for (t0, t1) in ((0.3, 1.25), (1.55, 2.5), (2.8, 3.75), (5.3, 6.05), (6.2, 6.95)):
    for r in range(3):                               # each group three rows of two slots
        for (a, c) in ((t0, (t0 + t1) / 2 - 0.03), ((t0 + t1) / 2 + 0.03, t1)):
            z = 1.7 + r * 0.22
            FAN.q(an, a, c, 0.005, z, z + 0.13, DARK)
# the polytank: black, ribbed
tx, ty = XY(10.75, 0.5)
prof = [(0.7, ZTS + 0.08, TANK)]
for k in range(8):
    prof.append((0.72 if k % 2 == 0 else 0.69, ZTS + 0.08 + 0.2 * (k + 1), TANK))
prof += [(0.55, ZTS + 1.85, TANK), (0.28, ZTS + 1.95, TANK), (0.28, ZTS + 2.02, TANK), (0.0, ZTS + 2.03, TANK)]
an.lathe(tx, ty, prof, seg=14)
an.done().location.z = YL

# ================================================================================================ the walls and the fence
# heights from the road (the fence and the walls stand on it; the yard behind them is YL higher)
wl = A.Builder("drape_jwo-walls")
ZFW, ZRT, ZPP = 0.95, 2.0, 2.25                      # the fence: its low wall, its railings' top rail, its piers
ZBW = 2.2                                            # the solid boundary walls
VFN = 11.85                                          # the fence line on Esi Ahoofe Link (Google 2026, the pano)
VRW = -6.6                                           # the wall behind, just past the roof's edge
UYW = -20.0                                          # the side yard's west wall (Google 2026)
piers = []


def rails(f, t0, t1, z0, z1, spacing=0.13):
    """railings between t0 and t1 on face f: a bottom and top rail, close bars with spear tops"""
    for z in (z0 + 0.08, z1):
        bar(wl, f.p(t0, 0.0, z), f.p(t1, 0.0, z), 0.035, RAIL)
    nb = max(1, round((t1 - t0) / spacing))
    for j in range(nb + 1):
        t = t0 + (t1 - t0) * j / nb
        bar(wl, f.p(t, 0.0, z0), f.p(t, 0.0, z1 + 0.06), 0.018, RAIL)
        for (dd, tt) in ((0.0, 0.03), (0.03, 0.0)):
            wl.face([f.p(t - tt, -dd, z1 + 0.06), f.p(t + tt, dd, z1 + 0.06), f.p(t, 0.0, z1 + 0.13)], RAIL)


def fence(stations, v):
    """The front fence through its piers (u along the line at v): low wall, railings."""
    for a, c in zip(stations, stations[1:]):
        f = Face((a, v), (c, v))
        f.box(wl, 0.0, f.L, -0.1, 0.1, -0.6, ZFW, WALL)
        f.box(wl, -0.01, f.L + 0.01, -0.13, 0.13, ZFW, ZFW + 0.05, CAP)
        rails(f, 0.27, f.L - 0.27, ZFW + 0.05, ZRT)
    for s_ in stations:
        if (s_, v) not in piers:
            piers.append((s_, v))


def gate(u0, u1, leaves, top, v):
    """A gate of `leaves` between piers: each leaf a frame, a solid sheet below with a stepped top, railings above.
    top: the sheet's top along a leaf from its hinge (0) to its meeting edge (1), [(x, z), ...]."""
    lw = (u1 - u0) / leaves
    at = lambda x: next(z0 + (z1 - z0) * (x - x0) / max(x1 - x0, 1e-6) for (x0, z0), (x1, z1) in zip(top, top[1:]) if x <= x1 + 1e-6)
    for k in range(leaves):
        a, c = u0 + k * lw + 0.02, u0 + (k + 1) * lw - 0.02
        f = Face((a, v), (c, v)) if k % 2 == 0 else Face((c, v), (a, v))         # (from its hinge at the pier)
        Lf = f.L
        poly = [(0.0, 0.05), (Lf, 0.05)] + [(Lf * x, z) for x, z in reversed(top)]
        wl.face([f.p(t, 0.012, z) for t, z in poly], RAIL)
        wl.face([f.p(t, -0.012, z) for t, z in reversed(poly)], RAIL)
        zt = ZPP - 0.1
        for (ta, tb, za, zb) in ((0.0, Lf, 0.05, 0.1), (0.0, Lf, zt - 0.06, zt), (0.0, 0.05, 0.05, zt), (Lf - 0.05, Lf, 0.05, zt)):
            f.box(wl, ta, tb, -0.02, 0.02, za, zb, RAIL)
        nb = max(1, round(Lf / 0.12))
        for j in range(1, nb):
            t = Lf * j / nb
            bar(wl, f.p(t, 0.0, at(t / Lf) - 0.02), f.p(t, 0.0, zt - 0.04), 0.018, RAIL)


# from the corner west (the piers where the pano has them): three bays to the pedestrian gate, three to the vehicle
# gate, the vehicle gate, its pier
fence([10.2, 8.1, 5.6, 2.95], VFN)
fence([0.85, -1.95, -4.55, -7.25], VFN)
gate(1.15, 2.65, 2, [(0.0, 1.25), (0.45, 1.25), (0.65, 1.65), (1.0, 1.65)], VFN)   # the pedestrian gate: the sheets high mid-way
gate(-10.65, -7.5, 2, [(0.0, 1.25), (0.45, 1.25), (0.65, 1.75), (1.0, 1.75)], VFN)  # the vehicle gate
piers.append((-10.9, VFN))
# the side yard's frontage on the same line (Google 2026; the west end's view): an opening over the cobbled apron, its
# sheet gate, two bays of fence to the side yard's west wall
piers.append((-13.0, VFN))
gate(-15.9, -13.25, 1, [(0.0, 1.4), (1.0, 1.4)], VFN)
fence([-16.15, -18.1, -20.0], VFN)
for (s_, v) in piers:
    wl.obox(F0, s_ - 0.27, s_ + 0.27, v - 0.27, v + 0.27, -0.6, ZPP, WALL)
    wl.obox(F0, s_ - 0.31, s_ + 0.31, v - 0.31, v + 0.31, ZPP, ZPP + 0.07, CAP)
# the solid walls: on Hon. Ayorkor Street from the corner to the back, pilasters about every 3.5 m; behind the hall; the
# side yard's back and its west side
for (a, c, step) in (((10.2, VFN), (12.45, 9.6), 3.6), ((12.45, 9.6), (12.45, VRW), 3.6), ((12.45, VRW), (UYW, VRW), 3.6), ((UYW, VRW), (UYW, VFN - 0.3), 3.6)):
    f = Face(a, c)
    f.box(wl, 0.0, f.L, -0.1, 0.1, -0.6, ZBW, WALL)
    f.box(wl, -0.02, f.L + 0.02, -0.12, 0.12, ZBW, ZBW + 0.05, CAP)
    n = max(1, round(f.L / step))
    for k in range(n + 1):
        t = f.L * k / n
        f.box(wl, t - 0.2, t + 0.2, -0.17, 0.17, -0.6, ZBW + 0.05, WALL)
wl.done()

# the meeting-times board on its posts in the north-east corner, inside the fence (blank: white over blue)
sb = A.Builder("drape_jwo-board")
FBD = Face((10.6, VFN - 0.6), (9.3, VFN - 0.6))
for t in (0.15, 1.15):
    FBD.box(sb, t - 0.04, t + 0.04, 0.0, 0.08, -0.4, 2.6, FRAME)
FBD.box(sb, 0.0, 1.3, -0.03, 0.0, 1.95, 2.65, PALE, bottom=True)
FBD.box(sb, 0.0, 1.3, -0.03, 0.0, 1.3, 1.92, BLUE, bottom=True)
sb.done()

# ================================================================================================ the grounds
gd = A.Builder("drape_jwo-grounds")
Y = YL + 0.04
# the yard, YL over the road: hexagonal pavers in front, round the hall, in the side yard
fine(gd, [(UYW, VRW), (12.45, VRW), (12.45, 9.6), (10.2, VFN), (UYW, VFN)], Y, PAVE,
     holes=[[(UW, VK), (UE, VK), (UE, VF), (UCE, VF), (UCE, VR), (UCW, VR), (UCW, VF), (UW, VF)]])
# the cobbled apron before the opening and the side yard's gate: a ramp from the yard's level down to the road, then
# spreading out on it
for (u0, u1) in ((-10.9, -13.0), (-13.0, -16.15)):
    gd.face([P(u0, VFN, Y), P(u1, VFN, Y), P(u1, VFN + 1.2, 0.05), P(u0, VFN + 1.2, 0.05)][::-1], COBBLE)
fine(gd, [(-10.9, VFN + 1.2), (-16.15, VFN + 1.2), (-17.2, 13.6), (-15.4, 14.6), (-12.6, 14.8), (-10.6, 14.0)], 0.05, COBBLE)
# the concrete apron outside the pedestrian gate, and the step up through it
fine(gd, [(0.75, VFN + 0.3), (3.05, VFN + 0.3), (3.15, 13.1), (2.4, 14.1), (1.2, 13.9), (0.6, 12.9)], 0.05, CONC)
gd.obox(F0, 1.15, 2.65, VFN - 0.3, VFN + 0.3, -0.3, Y, CONC)
gd.done()

# ================================================================================================ to the game's systems
# no trees on the plot; the potted shrubs inside the fence are clipped round hedges (ficus, croton), on the yard
hedges = []
for (u, h, w, plant) in ((9.6, 0.8, 0.6, 1), (5.0, 0.7, 0.6, 6), (-0.4, 0.75, 0.6, 1), (-2.6, 0.7, 0.55, 6), (-5.2, 0.8, 0.6, 1)):
    hedges.append(([XY(u - 0.08, VFN - 0.5), XY(u + 0.08, VFN - 0.5)], h, w, plant, 1, 0.7, 0.0, YL + 0.04))
A.write_plants(LID, S, [])
A.write_hedges(LID, S, hedges)
A.export(LID)
