"""Kingdom Hall of Jehovah's Witnesses, Lapaz: the hall on the north-east corner of Nii Okaiman West Main Road and
Anorhuma Street (OSM way 1232068400, node 14060008726), near the Koomson's in Tabora (Kobina knows it well).

References (looked at only; docs/hero/landmarks/jw-lapaz.md): Google Street View, Sept 2024, on the main road (the
front square on at 90 and 45 deg fields of view, and its east end), at the corner with Anorhuma Street, and on Anorhuma
Street (the west gable over the boundary wall, the red-roofed building behind); the satellite (Esri, undated; Google,
2026) for the plan. Sizes: OSM's outline is the roof (15.6 x 11.2 m, its long side along 110.6 deg, parallel to the
road), and the renders laid on Esri agree with it to about half a metre; along the front, the zoomed Street View read at
69 px a metre (the facade 15.6 m wide in it); heights from the same picture (window head 2.75 m, eaves 3.0 m) and the
west gable seen square on from Anorhuma Street (the ridge about 1.15 m over the eaves); depths (the bollards, the
forecourt's edge, the yard's fence) from the pano's ground plane, the camera 2.24 m up. Every view was rendered from its
panorama's place and laid on it.

Frame: u along the front, east-south-east positive (110.6 deg); v across, north-north-east positive (the front is at
v = -5.1, the road beyond it); z up from the forecourt. The anchor is the middle of OSM's outline.

- The hall: one storey of smooth render (pale warm grey) on a darker plinth band, under a low gable roof of faded
  terracotta corrugated sheet, its edges a thin dark red-brown band, gables to the west and east (the west one seen
  square on: a gable, not the hip the notes guessed). Four windows along the front (maroon frames of two leaves, steel
  bars across them every 0.125 m, louvred glass), two black floodlights under the eaves; in the east part a maroon
  panelled double door on a step, a small white plaque, a row of vent blocks over the door, a maroon lattice panel with
  a rusty meter box over it, and the corner porch behind a maroon grille gate. Over the east 5.0 m the front slope runs
  on down and out as the porch canopy (eave 2.5 m), its east end cut back. A lamp on the blank west gable.
- The sign on two brown posts in the planting strip between the second and third windows: a blue board with cut
  corners in a brown frame over a white schedule board, both blank (the lettering is left out).
- The forecourt: open saw-cut concrete from the wall to the road's sandy shoulder, rust-brown steel bollards along it
  joined by a sagging chain (the east one leaning), the white culvert slab at the road's edge, the planting strip behind
  a low kerb. The paved west yard behind its own fence (two bays from the hall's south-west corner to the street, a
  short solid return) and the boundary wall on Anorhuma Street: off-white render, square capped piers about every 3 m,
  rusty railings with spear tops over a solid wall. Two concrete market counters at the corner, before the yard's fence.
- Plants: the shrubs in the planting strip are the game's hedges, clipped round; the two umbrella trees (Terminalia
  mantaly, by their tiers) on the forecourt and the coconut palm by the north-west corner are the game's vegetation.
  The agave and sansevieria in the strip are modelled (a few leaves each).

Guessed: the back (north) wall, never seen (four windows like the front's); the east wall (blank: it almost meets the
neighbour's wall); the porch's depth (1.3 m) and the door at its back; the yard's paving.
"""
import math
import sys
from pathlib import Path

from mathutils.geometry import tessellate_polygon
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
LID = "jw-lapaz"
S = A.site(LID)

# ------------------------------------------------------------------------------------------------ frame and sizes
T = (0.93571, -0.35286)            # along the front, 110.6 deg
V = (0.35286, 0.93571)             # across, towards the back (20.6 deg)
F0 = ((0.0, 0.0), T, V)            # the frame for Builder.obox: s = u, d = v


def P(u, v, z=0.0):
    return (T[0] * u + V[0] * v, T[1] * u + V[1] * v, z)


def XY(u, v):
    return (T[0] * u + V[0] * v, T[1] * u + V[1] * v)


ZB = -2.5                          # walls run this far below the ground
FL = 0.15                          # the hall's floor over the forecourt
UW, UE = -7.6, 7.8                 # the gable walls
VF, VK = -5.1, 5.1                 # the front and back walls
UWR, UER = -8.0, 7.9               # the roof's ends (the gables' overhang; the east end nearly flush)
VE = 5.58                          # the eaves (OSM's outline)
ZE = 3.0                           # the eaves' edge
ZR = 4.15                          # the ridge (1.15 m over the eaves: the front's roof seen over the eave, the west gable)
K = (ZR - ZE) / VE                 # the roof's slope (11.7 deg)
ZW = ZR - K * abs(VF) - 0.03       # the walls' top, under the sheets (3.07)
UC = 2.92                          # where the canopy begins (the main block's end)
VC, ZC = -6.55, 2.5                # the canopy's front edge and its height
UCE = 7.35                         # the canopy's front ends short of the corner: its east end is cut back like a hip

# ------------------------------------------------------------------------------------------------ looks
WALL = A.op("render", "#b4ac9e", rough=0.85, wear=0.45)       # smooth render, warm grey-beige (read too white in the game against the photos)
PLINTH = A.op("render", "#958d80", rough=0.9, wear=0.55)      # the darker band at its foot
ROOF = A.op("ribbed", "#c9875c", rough=0.6, metal=0.3, wear=0.5)   # faded terracotta corrugated sheet
UNDER = A.op("metal", "#8a7f74", rough=0.7, metal=0.2)       # the sheets' underside
EDGE = A.op("metal", "#7a3a2c", rough=0.6, metal=0.3, wear=0.3)    # the thin dark red-brown edge of the sheets
MAROON = A.op("metal", "#5e3329", rough=0.55, metal=0.3, wear=0.25)  # grilles, frames, the gate
DOOR = A.op("render", "#683a2e", rough=0.5, wear=0.2)          # the painted timber doors
DOOR_D = A.op("render", "#4a2820", rough=0.6)                  # their panel mouldings
DARK = A.op("concrete", "#2a2624", rough=0.95)                 # vents, the porch's shade
GLASS = A.gl("#2f363b", 0.35, rooms=True)                     # louvred glass behind the grilles
CARRIER = A.op("metal", "#b9b7ae", rough=0.4, metal=0.7)       # the louvres' aluminium carriers
BRASS = A.op("metal", "#b8963e", rough=0.35, metal=0.9)
PLAQUE = A.op("render", "#ecebe6", rough=0.6)
RUST = A.op("metal", "#7a4a33", rough=0.75, metal=0.3, wear=0.5)
LAMP = A.op("metal", "#1d1e20", rough=0.5, metal=0.5)
GLOBE = A.op("render", "#f2efe6", rough=0.3)
CONC = A.op("concrete", "#cdbfa6", rough=0.9, wear=0.55)       # the forecourt, sunlit #dcc7aa
JOINT = A.op("concrete", "#8f8676", rough=0.95)
YARD = A.op("concrete", "#b9b2a4", rough=0.9, wear=0.5)        # the west yard, greyer
SLAB = A.op("concrete", "#e4e1d8", rough=0.85, wear=0.4)       # the culvert's white slab
SOIL = A.op("render", "#6a5a44", rough=0.95, wear=0.3)
KERB = A.op("concrete", "#b7ae9c", rough=0.9, wear=0.5)
BWALL = A.op("render", "#cdc5b2", rough=0.9, wear=0.55)        # the boundary wall
BCAP = A.op("concrete", "#d8d2c3", rough=0.85, wear=0.45)
RAIL = A.op("metal", "#74432f", rough=0.7, metal=0.3, wear=0.45)     # rusty railings
BOLL = A.op("metal", "#815d47", rough=0.7, metal=0.4, wear=0.5)      # the bollards, rust-brown
CHAIN = A.op("metal", "#4f4339", rough=0.6, metal=0.6)
POST = A.op("metal", "#5a3a2a", rough=0.6, metal=0.4)          # the sign's brown posts
BLUE = A.op("acp", "#3658a6", rough=0.4, wear=0.15)          # the sign board (blank)
WHITE = A.op("acp", "#efefea", rough=0.5, wear=0.15)
AGAVE = A.op("render", "#5f8060", rough=0.8)
SANSE = A.op("render", "#4f6e3a", rough=0.8)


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
        """a quad in the face's plane, d out from it"""
        b.quad(self.p(t0, d, z0), self.p(t1, d, z0), self.p(t1, d, z1), self.p(t0, d, z1), mat)

    def box(self, b, t0, t1, d0, d1, z0, z1, mat, bottom=False):
        c = [self.p(t0, d0, z0), self.p(t1, d0, z0), self.p(t1, d1, z0), self.p(t0, d1, z0),
             self.p(t0, d0, z1), self.p(t1, d0, z1), self.p(t1, d1, z1), self.p(t0, d1, z1)]
        for f in [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else []):
            b.face([c[i] for i in f], mat)


def facade(b, face, z0, z1, ops, mat_at, t0=0.0, t1=None):
    """A wall with real openings: quads round them and reveals into them. ops: (t0, t1, za, zb, depth); mat_at(z) the
    wall's material at a height (the plinth band)."""
    t1 = face.L if t1 is None else t1
    ts = sorted({t0, t1} | {o[0] for o in ops} | {o[1] for o in ops})
    zs = sorted({z0, z1} | {o[2] for o in ops} | {o[3] for o in ops} | {0.35})
    zs = [z for z in zs if z0 <= z <= z1]
    for ta, tb in zip(ts, ts[1:]):
        for za, zb in zip(zs, zs[1:]):
            tm, zm = (ta + tb) / 2, (za + zb) / 2
            if any(o[0] < tm < o[1] and o[2] < zm < o[3] for o in ops):
                continue
            face.q(b, ta, tb, 0.0, za, zb, mat_at(zm))
    for (a, c, za, zb, dep) in ops:
        b.quad(face.p(a, 0, za), face.p(a, -dep, za), face.p(a, -dep, zb), face.p(a, 0, zb), mat_at(za + 0.5))
        b.quad(face.p(c, -dep, za), face.p(c, 0, za), face.p(c, 0, zb), face.p(c, -dep, zb), mat_at(za + 0.5))
        b.quad(face.p(a, 0, za), face.p(c, 0, za), face.p(c, -dep, za), face.p(a, -dep, za), mat_at(za + 0.5))
        b.quad(face.p(a, -dep, zb), face.p(c, -dep, zb), face.p(c, 0, zb), face.p(a, 0, zb), mat_at(zb))


def window(b, face, t0, t1, z0, z1, d):
    """This hall's windows: a maroon frame of two leaves; in each, steel bars across every 0.125 m in front of the glass
    louvres, whose pale carriers show up each side."""
    for (ta, tb, za, zb) in ((t0, t1, z0, z0 + 0.05), (t0, t1, z1 - 0.05, z1), (t0, t0 + 0.05, z0, z1), (t1 - 0.05, t1, z0, z1)):
        face.q(b, ta, tb, d, za, zb, MAROON)
    m = (t0 + t1) / 2
    face.q(b, m - 0.03, m + 0.03, d, z0, z1, MAROON)
    for (a, c) in ((t0 + 0.05, m - 0.03), (m + 0.03, t1 - 0.05)):
        for t in (a + 0.1, c - 0.1):
            face.q(b, t - 0.008, t + 0.008, d - 0.03, z0, z1, CARRIER)
    n = round((z1 - z0) / 0.125)
    for k in range(1, n):
        z = z0 + (z1 - z0) * k / n
        face.q(b, t0, t1, d + 0.004, z - 0.009, z + 0.009, MAROON)


def bar(b, p, q, w, mat):
    """A thin bar between two points as two crossed strips (seen from any side; the runtime draws both faces)."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    if abs(dx) + abs(dy) < 1e-6:
        ax, ay = w / 2, 0.0
        bx, by = 0.0, w / 2
    else:
        L = math.hypot(dx, dy)
        ax, ay = dx / L * w / 2, dy / L * w / 2
        bx, by = -dy / L * w / 2, dx / L * w / 2
        if abs(q[2] - p[2]) < 0.5 * L:                       # a horizontal bar: one strip flat, one upright
            b.quad((p[0] + bx, p[1] + by, p[2]), (q[0] + bx, q[1] + by, q[2]), (q[0] - bx, q[1] - by, q[2]), (p[0] - bx, p[1] - by, p[2]), mat)
            b.quad((p[0], p[1], p[2] - w / 2), (q[0], q[1], q[2] - w / 2), (q[0], q[1], q[2] + w / 2), (p[0], p[1], p[2] + w / 2), mat)
            return
    for (ex, ey) in ((ax, ay), (bx, by)):
        b.quad((p[0] - ex, p[1] - ey, p[2]), (p[0] + ex, p[1] + ey, p[2]), (q[0] + ex, q[1] + ey, q[2]), (q[0] - ex, q[1] - ey, q[2]), mat)


def fine(b, outer, z, mat, maxe=3.0):
    """A ground polygon (u, v) cut into triangles no longer than maxe a side, to drape over the terrain."""
    loop = [Vector((p[0], p[1], 0.0)) for p in outer]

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

    for tri in tessellate_polygon([loop]):
        split(*(loop[i] for i in tri))


def strip(b, p0, p1, w, z, mat, maxl=3.0):
    """A thin ground strip (a joint) from p0 to p1 in (u, v), cut every maxl so it drapes."""
    du, dv = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(du, dv)
    nu, nv = -dv / L * w / 2, du / L * w / 2
    n = max(1, math.ceil(L / maxl))
    for k in range(n):
        a, c = k / n, (k + 1) / n
        ua, va = p0[0] + du * a, p0[1] + dv * a
        uc, vc = p0[0] + du * c, p0[1] + dv * c
        b.quad(P(ua - nu, va - nv, z), P(uc - nu, vc - nv, z), P(uc + nu, vc + nv, z), P(ua + nu, va + nv, z), mat)


# ================================================================================================ the hall
hb = A.Builder("ground-midjwl-walls")
hg = A.Builder("ground-midjwl-glass")
hr = A.Builder("ground-midjwl-roof")
plinth = lambda z: PLINTH if z < 0.35 else WALL

FF = Face((UW, VF), (UE, VF))                      # the front, west to east
FE = Face((UE, VF), (UE, VK))                      # the east gable
FK = Face((UE, VK), (UW, VK))                      # the back, east to west
FW_ = Face((UW, VK), (UW, VF))                     # the west gable

# the front: t from the west corner
WIN = [(0.88, 2.48), (3.48, 5.08), (6.06, 7.66), (8.53, 10.13)]
WZ0, WZ1 = 1.1, 2.75
DOOR_T = (11.1, 12.7)
PORCH_T = (13.87, FF.L)
PORCH_D = 1.3
ops = [(a, c, WZ0, WZ1, 0.16) for a, c in WIN] + [(DOOR_T[0], DOOR_T[1], FL, FL + 2.05, 0.12), (PORCH_T[0], PORCH_T[1] - 0.1, FL, 2.3, PORCH_D)]
facade(hb, FF, ZB, ZW, ops, plinth)
for a, c in WIN:
    FF.q(hg, a, c, -0.12, WZ0, WZ1, GLASS)
    window(hb, FF, a, c, WZ0, WZ1, -0.035)
    FF.box(hb, a - 0.04, c + 0.04, -0.16, 0.04, WZ0 - 0.05, WZ0, WALL, bottom=True)     # the sill
# the double door: two leaves of raised panels, a brass handle, the threshold step
d0, d1 = DOOR_T
FF.q(hb, d0, d1, -0.12, FL, FL + 2.05, DOOR)
mid = (d0 + d1) / 2
FF.q(hb, mid - 0.012, mid + 0.012, -0.115, FL, FL + 2.05, DOOR_D)
for (a, c) in ((d0 + 0.12, mid - 0.1), (mid + 0.1, d1 - 0.12)):
    for (za, zc) in ((FL + 0.15, FL + 0.85), (FL + 1.0, FL + 1.85)):
        for (ta, tb, zz0, zz1) in ((a, c, za, za + 0.04), (a, c, zc - 0.04, zc), (a, a + 0.04, za, zc), (c - 0.04, c, za, zc)):
            FF.q(hb, ta, tb, -0.112, zz0, zz1, DOOR_D)
FF.box(hb, mid - 0.09, mid - 0.03, -0.12, -0.08, FL + 0.95, FL + 1.12, BRASS)
FF.box(hb, d0 - 0.1, d1 + 0.1, 0.0, 0.3, ZB, FL, CONC)                                # the step
# the small white plaque left of the door, the vent blocks over it
FF.box(hb, 10.1, 10.4, 0.0, 0.02, 1.74, 1.93, PLAQUE)
for k in range(8):
    t = 10.85 + k * 0.24
    FF.q(hb, t, t + 0.17, 0.006, 2.3, 2.43, DARK)
# the maroon lattice panel on the wall and the rusty meter box over it
lt0, lt1, lz0, lz1 = 12.95, 13.58, FL + 0.03, 2.14
for (ta, tb, za, zb) in ((lt0, lt1, lz0, lz0 + 0.04), (lt0, lt1, lz1 - 0.04, lz1), (lt0, lt0 + 0.04, lz0, lz1), (lt1 - 0.04, lt1, lz0, lz1)):
    FF.q(hb, ta, tb, 0.03, za, zb, MAROON)
for s_ in (1.0, -1.0):                            # the lattice: diagonals both ways, 0.16 m apart, clipped to it
    c = lt0 - (lz1 - lz0) - 0.16
    while c < lt1 + (lz1 - lz0) + 0.16:
        pts = []
        for tt in (lt0, lt1):                      # the line z = lz0 + s (t - c) (or from the top, s < 0)
            zz = (lz0 + (tt - c)) if s_ > 0 else (lz1 - (tt - c))
            if lz0 - 1e-6 <= zz <= lz1 + 1e-6:
                pts.append((tt, zz))
        for zz in (lz0, lz1):
            tt = (c + (zz - lz0)) if s_ > 0 else (c + (lz1 - zz))
            if lt0 - 1e-6 <= tt <= lt1 + 1e-6:
                pts.append((tt, zz))
        if len(pts) >= 2:
            pts.sort()
            (ta, za_), (tb, zb_) = pts[0], pts[-1]
            if tb - ta > 0.02:
                hb.quad(FF.p(ta, 0.035, za_ - 0.012), FF.p(tb, 0.035, zb_ - 0.012), FF.p(tb, 0.035, zb_ + 0.012), FF.p(ta, 0.035, za_ + 0.012), MAROON)
        c += 0.16
FF.box(hb, 13.25, 13.75, 0.05, 0.3, 1.57, 2.17, RUST, bottom=True)
# the corner porch behind the grille gate: its back wall with a dark door, the gate in the front
pa, pc = PORCH_T[0], PORCH_T[1] - 0.1
FF.q(hb, pa, pc, -PORCH_D, FL, 2.3, WALL)
FF.q(hb, pa + 0.2, pc - 0.25, -PORCH_D + 0.02, FL, FL + 2.0, DOOR_D)
FF.q(hb, pa, pc, -PORCH_D + 0.03, FL - 0.001, FL, CONC)
gz0, gz1 = FL + 0.02, 2.28
for (ta, tb, za, zb) in ((pa, pc, gz0, gz0 + 0.05), (pa, pc, gz1 - 0.05, gz1), (pa, pa + 0.05, gz0, gz1), (pc - 0.05, pc, gz0, gz1),
                          (pa, pc, 1.9, 1.94), (pa, pc, 0.9, 0.93)):
    FF.q(hb, ta, tb, -0.04, za, zb, MAROON)
nb = round((pc - pa) / 0.12)
for k in range(1, nb):
    t = pa + (pc - pa) * k / nb
    FF.q(hb, t - 0.009, t + 0.009, -0.045, gz0, gz1, MAROON)
for k in range(5):                                 # the scrolls of its head band: small squares
    t = pa + 0.15 + k * (pc - pa - 0.3) / 4
    for (za, zb) in ((1.98, 2.02), (2.16, 2.2)):
        FF.q(hb, t - 0.08, t + 0.08, -0.05, za, zb, MAROON)
# the two black floodlights under the eaves
for t in (2.94, 8.33):
    FF.box(hb, t - 0.14, t + 0.14, 0.0, 0.1, 2.72, 2.95, LAMP, bottom=True)
    FF.q(hb, t - 0.11, t + 0.11, 0.101, 2.75, 2.92, A.op("render", "#d9d6c8", rough=0.3))

# the east gable: blank (it nearly meets the neighbour's wall); the back: four windows like the front's (guessed)
facade(hb, FE, ZB, ZW, [], plinth)
BW = [(FK.L - c, FK.L - a) for a, c in WIN]
facade(hb, FK, ZB, ZW, [(a, c, WZ0, WZ1, 0.16) for a, c in BW], plinth)
for a, c in BW:
    FK.q(hg, a, c, -0.12, WZ0, WZ1, GLASS)
    window(hb, FK, a, c, WZ0, WZ1, -0.035)
    FK.box(hb, a - 0.04, c + 0.04, -0.16, 0.04, WZ0 - 0.05, WZ0, WALL, bottom=True)
# the west gable: blank, a lamp in its middle
facade(hb, FW_, ZB, ZW, [], plinth)
FW_.box(hb, FW_.L / 2 - 0.06, FW_.L / 2 + 0.06, 0.0, 0.18, 2.62, 2.7, LAMP, bottom=True)
lx, ly, _ = FW_.p(FW_.L / 2, 0.2, 0.0)
hb.lathe(lx, ly, [(0.0, 2.5, GLOBE), (0.1, 2.56, GLOBE), (0.1, 2.66, GLOBE), (0.0, 2.72, GLOBE)], seg=8)
# the gable triangles over the end walls
for (u, a, c) in ((UW, VK, VF), (UE, VF, VK)):
    hb.face([P(u, a, ZW), P(u, c, ZW), P(u, 0.0, ZR - 0.03)], WALL)

# ------------------------------------------------------------------------------------------------ the roof
# two slopes of corrugated sheet from the ridge, the undersides a hair below; the front slope runs on down over the east
# 4.6 m as the porch canopy (eave 2.5 m); thin dark edges on the eaves and the barges, a cap on the ridge
for sgn in (-1, 1):
    ve = sgn * VE
    a, b_, c, d = P(UWR, ve, ZE), P(UER, ve, ZE), P(UER, 0.0, ZR), P(UWR, 0.0, ZR)
    hr.quad(a, b_, c, d, ROOF)
    hr.quad(*((x, y, z - 0.035) for (x, y, z) in (d, c, b_, a)), UNDER)
hr.quad(P(UC, -VE, ZE), P(UER, -VE, ZE), P(UCE, VC, ZC), P(UC, VC, ZC), ROOF)
hr.quad(P(UC, VC, ZC - 0.035), P(UCE, VC, ZC - 0.035), P(UER, -VE, ZE - 0.035), P(UC, -VE, ZE - 0.035), UNDER)
EH = 0.11
for (u0, u1, v, z) in ((UWR, UC, -VE, ZE), (UWR, UER, VE, ZE), (UC, UCE, VC, ZC)):        # the eaves' edges
    hr.quad(P(u0, v, z - EH), P(u1, v, z - EH), P(u1, v, z), P(u0, v, z), EDGE)
for u in (UWR, UER):                                                                     # the barges
    for (va, za, vb, zb) in ((-VE, ZE, 0.0, ZR), (0.0, ZR, VE, ZE)):
        hr.quad(P(u, va, za - EH), P(u, vb, zb - EH), P(u, vb, zb), P(u, va, za), EDGE)
for (u0, u1) in ((UC, UC), (UER, UCE)):                                                  # the canopy's sides (the east one hipped)
    hr.quad(P(u0, -VE, ZE - EH), P(u1, VC, ZC - EH), P(u1, VC, ZC), P(u0, -VE, ZE), EDGE)
for sgn in (-1, 1):                                                                      # the ridge cap
    hr.quad(P(UWR, 0.0, ZR + 0.02), P(UER, 0.0, ZR + 0.02), P(UER, sgn * 0.16, ZR + 0.02 - 0.16 * K), P(UWR, sgn * 0.16, ZR + 0.02 - 0.16 * K), EDGE)
hb.done()
hg.done()
hr.done()

# ================================================================================================ the sign
# blue board (1.2 x 0.55 m, top 2.3 m) over a white schedule board (1.1 x 0.6 m, top 1.6 m) on two brown posts, in the
# planting strip between the second and third windows; both blank
sg = A.Builder("drape_jwl-sign")
SU, SV = -2.03, -5.75
FS = Face((SU - 0.7, SV), (SU + 0.7, SV))
for t in (0.12, 1.28):
    FS.box(sg, t - 0.03, t + 0.03, 0.0, 0.06, -0.4, 2.36, POST)
def board(t0, t1, z0, z1, ch, d, mat):
    """a flat board with its corners cut off, facing the road (and the back the same)"""
    ring = [(t0 + ch, z0), (t1 - ch, z0), (t1, z0 + ch), (t1, z1 - ch), (t1 - ch, z1), (t0 + ch, z1), (t0, z1 - ch), (t0, z0 + ch)]
    sg.face([FS.p(t, d, z) for t, z in ring], mat)


board(0.07, 1.33, 1.72, 2.33, 0.07, 0.0, POST)                      # the blue board's brown frame
board(0.1, 1.3, 1.75, 2.3, 0.06, 0.01, BLUE)
board(0.1, 1.3, 1.75, 2.3, 0.06, -0.01, BLUE)
FS.box(sg, 0.12, 1.28, -0.02, 0.02, 0.98, 1.62, POST, bottom=True)   # the schedule board in its frame
FS.q(sg, 0.15, 1.25, 0.021, 1.01, 1.59, WHITE)
for k in range(3):                                 # its three blue column heads
    FS.q(sg, 0.17 + k * 0.365, 0.5 + k * 0.365, 0.024, 1.5, 1.56, BLUE)
sg.done()

# ================================================================================================ the grounds
gr = A.Builder("drape_jwl-grounds")
V_EDGE = -12.0                                     # the forecourt's edge on the road's sandy shoulder (the bollards inside it)
U_W, U_E = -12.5, 9.0                              # the boundary wall's line, the east neighbour
STRIP_V = VF - 0.8                                 # the planting strip in front of the wall
# the forecourt: to the wall, round the planting strip and the step; to the west yard's fence at the corner
U_S0, U_S1 = UW - 0.15, DOOR_T[0] + UW - 0.1       # the planting strip, from the yard's return wall to the door
V_YF = -6.2                                        # the west yard's front fence
fine(gr, [(U_W, V_EDGE), (U_E, V_EDGE), (U_E, VF), (U_S1, VF), (U_S1, STRIP_V), (U_S0, STRIP_V), (U_S0, V_YF), (U_W, V_YF)], 0.05, CONC)
# the paved west yard, behind its fence, to the boundary wall
fine(gr, [(U_W, V_YF), (U_S0, V_YF), (U_S0, VF), (UW, VF), (UW, VK + 0.1), (-12.9, VK + 0.1)], 0.05, YARD)
# the planting strip: soil behind a low kerb
fine(gr, [(U_S0, STRIP_V), (U_S1, STRIP_V), (U_S1, VF), (U_S0, VF)], 0.07, SOIL)
nk = math.ceil((U_S1 - U_S0) / 3.0)
for k in range(nk):
    u0, u1 = U_S0 + (U_S1 - U_S0) * k / nk, U_S0 + (U_S1 - U_S0) * (k + 1) / nk
    gr.obox(F0, u0, u1, STRIP_V - 0.06, STRIP_V + 0.04, -0.2, 0.15, KERB)
# the saw cuts: bays of about 2.8 m
for k in range(1, 8):
    u = U_W + (U_E - U_W) * k / 8
    strip(gr, (u, V_EDGE + 0.05), (u, STRIP_V - 0.1 if U_S0 < u < U_S1 else V_YF - 0.05 if u < U_S0 else VF - 0.05), 0.025, 0.056, JOINT)
for v in (V_EDGE + 2.6, V_EDGE + 5.2):
    strip(gr, (U_W + 0.05, v), (U_E - 0.05, v), 0.025, 0.056, JOINT)
# the forecourt's front edge, a little proud, and the white culvert slab at the road's edge before the middle
strip(gr, (U_W, V_EDGE + 0.06), (U_E, V_EDGE + 0.06), 0.14, 0.06, KERB)
gr.obox(F0, 0.7, 1.35, -13.35, -12.85, -0.3, 0.1, SLAB)
gr.done()

# the bollards: rust-brown steel posts along the edge, a sagging chain between them (the east one leans)
bl = A.Builder("drape_jwl-bollards")
VB = -11.0                                         # (the pano from the road: 5.9 m out from the wall, about 5 m apart)
BOLLARDS = [(-12.2, 1.1, 0.0), (-6.8, 1.1, 0.0), (-1.75, 1.1, 0.0), (3.0, 1.1, 0.0), (9.9, 1.05, 0.25)]
tops = []
for (u, h, lean) in BOLLARDS:
    x, y = XY(u, VB)
    top = P(u + lean * 0.4, VB - lean * 0.5, h * math.cos(lean))
    r = 0.045
    rings = []
    for (px, py, pz) in ((x, y, -0.3), top):
        rings.append([(px + r * math.cos(2 * math.pi * k / 6), py + r * math.sin(2 * math.pi * k / 6), pz) for k in range(6)])
    bl.loft(rings, BOLL)
    bl.face(rings[-1], BOLL)
    tops.append((top[0], top[1], top[2] - 0.06))
for p, q in zip(tops, tops[1:]):
    n = 8
    sag = 0.05 * math.dist(p[:2], q[:2])
    pts = [(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, p[2] + (q[2] - p[2]) * k / n - sag * 4 * (k / n) * (1 - k / n)) for k in range(n + 1)]
    for a, c in zip(pts, pts[1:]):
        bar(bl, a, c, 0.025, CHAIN)
bl.done()

# ================================================================================================ the boundary wall
# off-white render, a solid wall to 1.35 m, rusty railings with spear tops to 2.1 m, square piers to 2.2 m with a cap
wl = A.Builder("drape_jwl-wall")
ZS, ZT, ZP = 1.35, 2.1, 2.2
piers = []


def fence(line, rails=True):
    """A run of the wall through its piers' places, given in (u, v)."""
    for a, c in zip(line, line[1:]):
        f = Face(a, c)
        f.box(wl, 0.0, f.L, -0.1, 0.1, -0.6, ZS, BWALL)
        f.box(wl, -0.01, f.L + 0.01, -0.12, 0.12, ZS, ZS + 0.06, BCAP)
        if rails:                                  # a bottom and a top rail, bars every 0.2 m with spear tops
            r0, r1 = 0.22, f.L - 0.22
            for z in (ZS + 0.12, ZT - 0.12):
                bar(wl, f.p(r0, 0.0, z), f.p(r1, 0.0, z), 0.03, RAIL)
            nb = max(1, round((r1 - r0) / 0.2))
            for j in range(nb + 1):
                t = r0 + (r1 - r0) * j / nb
                bar(wl, f.p(t, 0.0, ZS + 0.06), f.p(t, 0.0, ZT), 0.02, RAIL)
                for (dd, tt) in ((0.0, 0.035), (0.035, 0.0)):
                    wl.face([f.p(t - tt, -dd, ZT), f.p(t + tt, dd, ZT), f.p(t, 0.0, ZT + 0.07)], RAIL)
        for (pu, pv) in (a, c):
            if not any(abs(pu - qu) + abs(pv - qv) < 0.3 for qu, qv in piers):
                piers.append((pu, pv))


# along Anorhuma Street, its piers where the west view has them (about 3 m apart); across the west yard's front, from
# the hall's south-west corner to the street (the pano: two bays); a short solid return into the corner
fence([(-12.45, -6.2), (-12.51, -3.25), (-12.61, -0.26), (-12.71, 3.06), (-12.81, 5.97), (-12.87, 8.5), (-12.93, 10.19)])
fence([(-7.75, -6.2), (-10.5, -6.2), (-12.45, -6.2)])
fence([(-7.75, -5.1), (-7.75, -6.2)], rails=False)
piers.remove(min(piers, key=lambda p: abs(p[0] + 7.75) + abs(p[1] + 5.1)))   # (the return ends on the hall's wall)
for (pu, pv) in piers:
    wl.obox(F0, pu - 0.21, pu + 0.21, pv - 0.21, pv + 0.21, -0.6, ZP, BWALL)
    wl.obox(F0, pu - 0.25, pu + 0.25, pv - 0.25, pv + 0.25, ZP, ZP + 0.08, BCAP)
# the two concrete market counters at the corner, in front of the yard's fence: a slab on a box, an opening under it
for (u0, u1) in ((-12.3, -11.1), (-10.9, -9.8)):
    wl.obox(F0, u0, u1, -7.9, -7.0, -0.4, 0.95, BWALL)
    wl.obox(F0, u0 - 0.05, u1 + 0.05, -7.98, -6.96, 0.95, 1.03, BCAP)
    m = (u0 + u1) / 2
    wl.quad(P(m - 0.3, -7.905, 0.1), P(m + 0.3, -7.905, 0.1), P(m + 0.3, -7.905, 0.7), P(m - 0.3, -7.905, 0.7), DARK)
wl.done()

# ================================================================================================ the small plants
# the agave between the third and fourth windows and the sansevieria at the sign's foot: a few leaves each
pl = A.Builder("drape_jwl-plants")


def rosette(u, v, n, length, rise, width, mat, seed):
    cx, cy, _ = P(u, v)
    for k in range(n):
        a = 2 * math.pi * (k + 0.37 * seed) / n + 0.3 * math.sin(k * 2.1 + seed)
        el = rise * (0.75 + 0.25 * math.sin(k * 1.3 + seed))
        L = length * (0.8 + 0.2 * math.cos(k * 1.7 + seed))
        ca, sa = math.cos(a), math.sin(a)
        tip = (cx + ca * L * math.cos(el), cy + sa * L * math.cos(el), 0.07 + L * math.sin(el))
        pl.face([(cx - sa * width, cy + ca * width, 0.07), (cx + sa * width, cy - ca * width, 0.07), tip], mat)


rosette(0.57, VF - 0.4, 11, 0.55, 0.65, 0.07, AGAVE, 1)
rosette(-2.3, VF - 0.45, 9, 0.6, 1.25, 0.05, SANSE, 2)
rosette(-1.75, VF - 0.35, 7, 0.5, 1.3, 0.045, SANSE, 3)
pl.done()

# ================================================================================================ to the game's systems
# the trees: two umbrella trees (Terminalia mantaly, 6 to 7 m, crowns about 6 m) on the forecourt, the coconut palm (9
# to 10 m) by the north-west corner; the shrubs in the planting strip are clipped round hedges (ficus; ixora where they
# flower red)
# (the trunks placed from the pano, by their bearings and where their feet meet the ground, and a second bearing from the
# corner of Anorhuma Street: the notes' places, 2 to 3 m nearer the road, were read off the Street View cars' positions)
plants = [("elm", *XY(-6.9, -7.8), 0.45), ("elm", *XY(7.2, -7.4), 0.45), ("palm", *XY(-10.4, 3.8), 0.9)]
hedges = []
for (u, h, w, plant, flowers) in ((-3.32, 0.55, 0.55, 2, 0.35), (-0.73, 0.6, 0.6, 1, 0.0), (1.33, 0.8, 0.6, 1, 0.0), (2.72, 0.6, 0.55, 5, 0.3)):
    hedges.append(([XY(u - 0.08, VF - 0.42), XY(u + 0.08, VF - 0.42)], h, w, plant, 1, 0.7, flowers, 0.0))
A.write_plants(LID, S, plants)
A.write_hedges(LID, S, hedges)
A.export(LID)
