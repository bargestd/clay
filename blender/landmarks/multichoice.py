"""MultiChoice Ghana's office beside the N1 (George Walker Bush Highway) at Abelemkpe, Accra, west of the Achimota Forest
roundabout: a long two-storey building whose front folds back in a V round the entrance.

References (looked at only; docs/hero/n1/npa-multichoice.md): Kobina's four pictures (12 Oct 2026: Street View of Aug 2024 from the
slip road, and three photographs of 2018 to 2019); Street View, Aug 2024, from the slip road (from the north-west and
the north-east); the satellite, looked at only, for the plan, the roof and the fence. Not named in OSM; Open Buildings
has it as one footprint (ob@513.3,481.6), which the plan follows. Placed between the drives OSM maps round it.

Axes: e along the building (east-north-east), n across it towards the highway, from its south-west corner.

- The entrance in the V: a flat canopy with a maroon edge, higher than the roof, on two maroon columns in front and the
  maroon frame of the glazed entrance behind.
- East of it, facing north-west, the hall: beige stone tiles round a wide curtain wall of dark glass, its parapet above
  the rest; the tall white pylon at its outer corner (the logo on it left out).
- Beyond the pylon, facing north-east, dark glazing between four piers; the grey service tower at the east end.
- West of the entrance: white walls, a long ribbon window over curtain bays; a block standing forward with four tall
  fins; the west end set back behind planting.
- The roof: dark, a plant room, solar panels along the south edge, the satellite dishes.
- The fence along the front: white pillars with grey pyramid caps on a dark base, rails between; three flagpoles by the
  entrance (the national flag; the company's as plain colours).
Windows, mullions, dishes and fence pillars repeat tens of times, not thousands, so they are drawn into the model's two
meshes (walls, glass) instead of standing as instances with a draw call each: the whole model is two draws. Logos,
lettering, the posters on the fence and the cloth draped on it for the opening are left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()

WHITE = A.op("render", "#e4e0d6", rough=0.75, wear=0.35)             # cream-white render, weathered
GREY = A.op("concrete", "#a9a69d", rough=0.9, wear=0.45)             # the unpainted tower at the east end
STONE = A.op("stone", "#c8b493", rough=0.8, wear=0.25)               # the hall's beige stone tiles
JOINT = A.op("stone", "#a48f6c", rough=0.9)
MAROON = A.op("render", "#7b2b2a", rough=0.6, wear=0.2)
GLASS = A.gl("#1e2a33", 0.5)
FRAME = A.op("metal", "#3a3f44", rough=0.5, metal=0.5)               # dark window frames and mullions
MEMB = A.op("concrete", "#3f4548", rough=0.9, wear=0.3)              # the roof
ROOF_L = A.op("concrete", "#9b9d9c", rough=0.9, wear=0.3)
SOLAR = A.op("metal", "#1d2c47", rough=0.3, metal=0.4)
DISH_D = A.op("metal", "#3b3e41", rough=0.6, metal=0.4)
DISH_W = A.op("metal", "#e6e6e2", rough=0.5, metal=0.3)
SLAB = A.op("render", "#eceae4", rough=0.7, wear=0.2)
BASE = A.op("concrete", "#55585a", rough=0.9, wear=0.3)              # the fence's base
CAP = A.op("concrete", "#8c8f92", rough=0.85)
RAIL = A.op("metal", "#4c524e", rough=0.6, metal=0.5)
POLE = A.op("metal", "#d9dbdc", rough=0.4, metal=0.7)
FLAGS = [A.op("render", c, rough=0.8) for c in ("#ce1126", "#fcd116", "#006b3f", "#f1f1ee", "#2a6fb0")]
LEAF = A.op("render", "#3a6a30", rough=0.95)
TRUNK = A.op("render", "#6b5a48", rough=0.95)

O = (-39.2, -23.9)                         # the south-west corner
E, N = (0.989, 0.144), (-0.144, 0.989)
P = lambda e, n: (O[0] + E[0] * e + N[0] * n, O[1] + E[1] * e + N[1] * n)
P3 = lambda e, n, z: P(e, n) + (z,)
ZB = -3.0
H = 8.6                                    # the parapet
F1 = 4.2                                   # the first floor


class Face:
    """A wall line from p0 to p1 in (e, n): t along it, d out to the right of travel, z up."""

    def __init__(self, p0, p1):
        self.fr, self.L = A.frame_of(P(*p0), P(*p1))

    def pt(self, t, d, z):
        (o, tt, nn) = self.fr
        return (o[0] + tt[0] * t + nn[0] * d, o[1] + tt[1] * t + nn[1] * d, z)

    @property
    def heading(self):
        return math.atan2(self.fr[1][1], self.fr[1][0])


def stamp(bld, tris, mat, loc, heading, scale=(1.0, 1.0, 1.0)):
    """A small repeated shape drawn into a builder: its triangles scaled, turned about z and moved. These models repeat
    their parts tens of times, not thousands, so the parts ride in the model's two meshes instead of a draw each."""
    c, s = math.cos(heading), math.sin(heading)
    for t in tris:
        bld.face([(loc[0] + p[0] * scale[0] * c - p[1] * scale[1] * s, loc[1] + p[0] * scale[0] * s + p[1] * scale[1] * c, loc[2] + p[2] * scale[2]) for p in t], mat)


def tris(quads):
    out = []
    for q in quads:
        out += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    return out


# a window in the unit frame (x along the wall, out is -y, z up): the pane and a frame round it
fb = 0.05
T_WIN = tris([[(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]])
T_WFR = tris([[(0, -0.02, 0), (1, -0.02, 0), (1, -0.02, fb), (0, -0.02, fb)], [(0, -0.02, 1 - fb), (1, -0.02, 1 - fb), (1, -0.02, 1), (0, -0.02, 1)],
                                             [(0, -0.02, 0), (fb, -0.02, 0), (fb, -0.02, 1), (0, -0.02, 1)], [(1 - fb, -0.02, 0), (1, -0.02, 0), (1, -0.02, 1), (1 - fb, -0.02, 1)],
                                             [(0.5 - fb / 2, -0.02, 0), (0.5 + fb / 2, -0.02, 0), (0.5 + fb / 2, -0.02, 1), (0.5 - fb / 2, -0.02, 1)]])
# a mullion: a bar's face and two sides
T_BAR = tris([[(0, -1, 0), (1, -1, 0), (1, -1, 1), (0, -1, 1)], [(0, 0, 0), (0, -1, 0), (0, -1, 1), (0, 0, 1)], [(1, -1, 0), (1, 0, 0), (1, 0, 1), (1, -1, 1)]])
# a satellite dish on its post, tilted up to the south
dish = []
for k in range(8):
    a0, a1 = 2 * math.pi * k / 8, 2 * math.pi * (k + 1) / 8
    rim0, rim1 = (math.cos(a0), 0.22, math.sin(a0)), (math.cos(a1), 0.22, math.sin(a1))
    dish += [[(0.0, 0.0, 0.0), rim0, rim1]]
tilt = math.radians(50)
dish = [[(p[0], p[1] * math.cos(tilt) - p[2] * math.sin(tilt), 1.5 + p[1] * math.sin(tilt) + p[2] * math.cos(tilt)) for p in t] for t in dish]
dish += tris([[(-0.07, 0.3, 0), (0.07, 0.3, 0), (0.07, 0.3, 1.5), (-0.07, 0.3, 1.5)], [(0.07, 0.3, 0), (0.07, 0.44, 0), (0.07, 0.44, 1.5), (0.07, 0.3, 1.5)],
              [(-0.07, 0.44, 0), (-0.07, 0.3, 0), (-0.07, 0.3, 1.5), (-0.07, 0.44, 1.5)]])
# a fence pillar: a square shaft, a pyramid cap
s_ = 0.24
pil = tris([[(-s_, -s_, -0.4), (s_, -s_, -0.4), (s_, -s_, 2.1), (-s_, -s_, 2.1)], [(s_, -s_, -0.4), (s_, s_, -0.4), (s_, s_, 2.1), (s_, -s_, 2.1)],
            [(s_, s_, -0.4), (-s_, s_, -0.4), (-s_, s_, 2.1), (s_, s_, 2.1)], [(-s_, s_, -0.4), (-s_, -s_, -0.4), (-s_, -s_, 2.1), (-s_, s_, 2.1)]])
c_ = 0.31
cap = [[(-c_, -c_, 2.1), (c_, -c_, 2.1), (0, 0, 2.5)], [(c_, -c_, 2.1), (c_, c_, 2.1), (0, 0, 2.5)], [(c_, c_, 2.1), (-c_, c_, 2.1), (0, 0, 2.5)], [(-c_, c_, 2.1), (-c_, -c_, 2.1), (0, 0, 2.5)]]

ob = A.Builder("ground-midmc-walls")
gb = A.Builder("ground-midmc-glass")


def win(f, t, z, w, h, d=0.03, frame=True):
    x, y, _ = f.pt(t, d, 0)
    stamp(gb, T_WIN, GLASS, (x, y, z), f.heading, (w, 1.0, h))
    if frame:
        stamp(ob, T_WFR, FRAME, (x, y, z), f.heading, (w, 1.0, h))


def glazing(f, t0, t1, z0, z1, module=1.5, d=0.04, lines=()):
    """A curtain bay in front of the wall: the glass, a mullion at each module, transoms at the heights in `lines`."""
    gb.quad(f.pt(t0, d, z0), f.pt(t1, d, z0), f.pt(t1, d, z1), f.pt(t0, d, z1), GLASS)
    n = max(1, round((t1 - t0) / module))
    for k in range(n + 1):
        x, y, _ = f.pt(t0 + (t1 - t0) * k / n - 0.03, d, 0)
        stamp(ob, T_BAR, FRAME, (x, y, z0), f.heading, (0.06, 0.06, z1 - z0))
    for z in (z0, z1) + tuple(lines):
        ob.quad(f.pt(t0, d + 0.03, z - 0.035), f.pt(t1, d + 0.03, z - 0.035), f.pt(t1, d + 0.03, z + 0.035), f.pt(t0, d + 0.03, z + 0.035), FRAME)


# ---- the body: the plan, anticlockwise from the south-west corner
TIP, AP0, AP1, WT = (66.7, 31.3), (58.5, 23.0), (52.5, 23.0), (45.9, 29.3)
plan = [(0.0, 1.0), (85.0, 1.0), (85.0, 18.6), (76.6, 18.6), (75.1, 23.3), TIP, AP0, AP1, WT, (29.2, 29.3), (29.2, 32.3), (21.0, 32.3), (21.0, 20.8), (7.5, 20.8), (-2.5, 14.4)]
ring = [P(*p) for p in plan]
ob.prism(ring, ZB, H, WHITE)
ob.polygon(ring, H - 0.5, MEMB)
fc = {i: Face(plan[i], plan[(i + 1) % len(plan)]) for i in range(len(plan))}
S, EW, NE, HALL, ENT, NWV, NW, BW, BN, BE, REC, ANG, WW = fc[0], fc[1], fc[4], fc[5], fc[6], fc[7], fc[8], fc[9], fc[10], fc[11], fc[12], fc[13], fc[14]

# the back and the ends: windows on both floors
for f, ts in ((S, tuple(3.0 + 5.6 * k for k in range(15))), (EW, (3.0, 7.0)), (WW, (3.5, 9.0)), (ANG, (3.0, 7.5))):
    for t in ts:
        for z in (1.0, F1 + 1.0):
            win(f, t, z, 1.8, 1.5)
# the west end's set-back front: curtain bays on both floors
for (t0, t1) in ((1.0, 5.8), (7.2, 12.5)):
    glazing(REC, t0, t1, 0.4, H - 1.4, lines=(F1,))
# the block standing forward: four tall fins, glass between
ob.prism([P(21.0, 20.8), P(29.2, 20.8), P(29.2, 32.3), P(21.0, 32.3)], H, 9.6, WHITE, SLAB)
for k in range(4):
    t = 0.25 + (BN.L - 1.2) * k / 3
    ob.obox(BN.fr, t, t + 0.7, 0.0, 0.7, ZB, 9.6, WHITE)
    if k < 3:
        glazing(BN, t + 0.7, t + (BN.L - 1.2) / 3, 0.4, 8.6, module=1.0, d=0.08, lines=(F1,))
# the north wall west of the entrance: a ribbon window over three curtain bays
glazing(NW, 1.2, NW.L - 1.2, F1 + 0.9, F1 + 2.7, module=1.4)
for k in range(3):
    t = 1.2 + (NW.L - 2.4) * k / 3
    glazing(NW, t + 0.3, t + (NW.L - 2.4) / 3 - 0.3, 0.4, 3.2, module=1.3)
# the V's west side: a tall bay of glass
glazing(NWV, 2.2, NWV.L - 1.6, 0.4, H - 1.3, lines=(F1,))

# ---- the entrance: glass in a maroon frame, the canopy over the V on two maroon columns
gb.quad(ENT.pt(0.5, 0.04, 0.15), ENT.pt(ENT.L - 0.5, 0.04, 0.15), ENT.pt(ENT.L - 0.5, 0.04, 8.2), ENT.pt(0.5, 0.04, 8.2), GLASS)
for k in range(5):
    x, y, _ = ENT.pt(0.5 + (ENT.L - 1.0) * k / 4 - 0.035, 0.04, 0)
    stamp(ob, T_BAR, FRAME, (x, y, 0.15), ENT.heading, (0.07, 0.07, 8.05))
for z in (2.7, F1 + 0.3):
    ob.quad(ENT.pt(0.5, 0.08, z - 0.04), ENT.pt(ENT.L - 0.5, 0.08, z - 0.04), ENT.pt(ENT.L - 0.5, 0.08, z + 0.04), ENT.pt(0.5, 0.08, z + 0.04), FRAME)
CZ0, CZ1 = 11.0, 12.0                      # the canopy slab
for (t0, t1) in ((-0.2, 0.5), (ENT.L - 0.5, ENT.L + 0.2)):
    ob.obox(ENT.fr, t0, t1, -0.3, 0.45, ZB, CZ0, MAROON)
ob.obox(ENT.fr, -0.2, ENT.L + 0.2, -0.3, 0.45, 8.2, 9.0, MAROON)
CE0, CE1, CN0, CN1 = 48.2, 60.6, 21.6, 31.4
ob.prism([P(CE0, CN0), P(CE1, CN0), P(CE1, CN1), P(CE0, CN1)], CZ0 + 0.12, CZ1, MAROON, ROOF_L)
ob.polygon([P(CE0 + 0.25, CN0 + 0.25), P(CE1 - 0.25, CN0 + 0.25), P(CE1 - 0.25, CN1 - 0.25), P(CE0 + 0.25, CN1 - 0.25)], CZ0, SLAB)
ob.prism([P(CE0 + 0.25, CN0 + 0.25), P(CE1 - 0.25, CN0 + 0.25), P(CE1 - 0.25, CN1 - 0.25), P(CE0 + 0.25, CN1 - 0.25)], CZ0, CZ0 + 0.12, SLAB)
for e in (CE0 + 1.1, CE1 - 1.1):
    ob.prism([P(e - 0.36, CN1 - 1.5), P(e + 0.36, CN1 - 1.5), P(e + 0.36, CN1 - 0.78), P(e - 0.36, CN1 - 0.78)], ZB, CZ0, MAROON)

# ---- the hall: stone tiles round a wide curtain wall, its parapet above the rest; the pylon at its corner
HZ = 9.3
ob.obox(HALL.fr, 0.0, HALL.L, -0.7, 0.12, ZB, HZ, STONE)
G0, G1, GZ0, GZ1 = 2.0, HALL.L - 2.2, 0.5, 7.0
glazing(HALL, G0, G1, GZ0, GZ1, module=1.25, d=0.16, lines=(F1 - 0.4,))
z = 0.75
while z < HZ - 0.3:                                              # the tile courses, clear of the glass
    for (t0, t1) in (((0.0, HALL.L),) if z > GZ1 + 0.1 else ((0.0, G0), (G1, HALL.L))):
        ob.quad(HALL.pt(t0, 0.125, z - 0.012), HALL.pt(t1, 0.125, z - 0.012), HALL.pt(t1, 0.125, z + 0.012), HALL.pt(t0, 0.125, z + 0.012), JOINT)
    z += 0.75
for t in (0.66, 1.33, G1 + 0.73, G1 + 1.46):
    ob.quad(HALL.pt(t - 0.012, 0.125, 0.0), HALL.pt(t + 0.012, 0.125, 0.0), HALL.pt(t + 0.012, 0.125, HZ), HALL.pt(t - 0.012, 0.125, HZ), JOINT)
ob.obox(HALL.fr, G0 - 0.2, G0 + 3.0, 0.12, 0.9, F1 - 0.55, F1 - 0.4, SLAB, skip_bottom=False)         # the small ledge at the first floor
pc = P(TIP[0] + 0.9, TIP[1] + 0.5)                                # the pylon: a white slab, broad face to the forecourt
ob.obox((pc, HALL.fr[1], HALL.fr[2]), -1.6, 1.6, -0.45, 0.45, ZB, 13.5, SLAB)

# ---- east of the pylon: glazing between four piers; the grey tower at the end
for k in range(4):
    t = (NE.L - 0.9) * k / 3
    ob.obox(NE.fr, t, t + 0.9, 0.0, 0.55, ZB, H, WHITE)
    if k < 3:
        glazing(NE, t + 0.9, t + (NE.L - 0.9) / 3, 0.4, H - 1.0, module=0.95, d=0.1, lines=(F1,))
TB = [P(76.6, 10.8), P(85.0, 10.8), P(85.0, 18.6), P(76.6, 18.6)]
ob.prism(TB, ZB, 11.5, GREY, ROOF_L)
tn, te = Face((85.0, 18.6), (76.6, 18.6)), Face((85.0, 10.8), (85.0, 18.6))
for f in (tn, te):
    for z in (1.4, F1 + 1.4, 8.6):
        for t in (1.6, 5.2):
            win(f, t, z, 0.9, 1.1)

# ---- the roof: the plant room, solar panels along the south edge, the dishes
ob.prism([P(30.0, 7.0), P(41.0, 7.0), P(41.0, 14.0), P(30.0, 14.0)], H - 0.5, H + 1.9, WHITE, ROOF_L)
ob.prism([P(29.8, 6.8), P(41.2, 6.8), P(41.2, 14.2), P(29.8, 14.2)], H + 1.9, H + 2.25, MAROON, ROOF_L)
for (e0, e1) in ((6.0, 28.0), (44.0, 60.0), (62.0, 84.0)):
    n_ = int((e1 - e0) / 2.2)
    for k in range(n_):
        a, b = e0 + k * 2.2, e0 + k * 2.2 + 2.0
        ob.quad(P3(a, 2.0, H - 0.2), P3(b, 2.0, H - 0.2), P3(b, 5.4, H + 0.25), P3(a, 5.4, H + 0.25), SOLAR)
EH = math.atan2(E[1], E[0])
for k in range(10):
    x, y = P(44.0 + 3.6 * k, 8.2)
    stamp(ob, dish, DISH_D, (x, y, H - 0.5), EH, (0.85, 0.85, 0.85))
for (e, n, s) in ((79.5, 4.0, 1.5), (82.5, 8.0, 1.3), (72.0, 12.0, 1.4), (66.0, 16.0, 1.2)):
    x, y = P(e, n)
    stamp(ob, dish, DISH_W, (x, y, H - 0.5), EH + (0.4 if e > 75 else -0.3), (s, s, s))
ob.done()
gb.done()

# ---- the fence along the front, inside the track; flagpoles by the entrance; trees before the west wing
fn = A.Builder("drape_mcfence")
FN = 37.6
GATE = (50.5, 58.5)
runs = ((-9.0, GATE[0]), (GATE[1], 101.0))
for (e0, e1) in runs:
    f = Face((e1, FN), (e0, FN))                                  # travelling west, the highway on the right
    n_ = max(1, round(f.L / 3.4))
    for k in range(n_ + 1):
        x, y, _ = f.pt(f.L * k / n_, 0.0, 0)
        stamp(fn, pil, SLAB, (x, y, 0.0), f.heading)
        stamp(fn, cap, CAP, (x, y, 0.0), f.heading)
    fn.obox(f.fr, 0.0, f.L, -0.1, 0.1, -0.6, 0.85, BASE)
    for z in (1.1, 1.5, 1.9):
        fn.quad(f.pt(0, 0.0, z - 0.03), f.pt(f.L, 0.0, z - 0.03), f.pt(f.L, 0.0, z + 0.03), f.pt(0, 0.0, z + 0.03), RAIL)
    for k in range(n_ * 4):
        t = f.L * (k + 0.5) / (n_ * 4)
        fn.quad(f.pt(t - 0.015, 0.0, 0.85), f.pt(t + 0.015, 0.0, 0.85), f.pt(t + 0.015, 0.0, 1.95), f.pt(t - 0.015, 0.0, 1.95), RAIL)
fn.done()

ex = A.Builder("ground-midmc-extras")
for i, e in enumerate((62.5, 64.3, 66.1)):
    x, y = P(e, 37.0)
    ex.lathe(x, y, [(0.06, ZB, POLE), (0.045, 9.0, POLE), (0.0, 9.1, POLE)], seg=6)
    f = Face((e, 37.0), (e + 1.9, 37.0))
    cols = (FLAGS[0], FLAGS[1], FLAGS[2]) if i == 1 else (FLAGS[3],) * 3 if i == 0 else (FLAGS[4],) * 3
    for k, c in enumerate(cols):
        z1 = 8.9 - 0.4 * k
        ex.quad(f.pt(0.05, 0, z1 - 0.4), f.pt(1.85, 0, z1 - 0.4), f.pt(1.85, 0, z1), f.pt(0.05, 0, z1), c)
for (e, n, s) in ((33.0, 31.5, 0.8), (38.5, 31.7, 0.9), (43.0, 31.4, 0.75), (12.0, 23.4, 0.7), (16.5, 23.2, 0.6)):
    x, y = P(e, n)
    ex.lathe(x, y, [(0.16 * s, ZB, TRUNK), (0.11 * s, 2.6 * s, TRUNK)], seg=5)
    ex.lathe(x, y, [(0.0, 2.2 * s, LEAF), (2.1 * s, 3.4 * s, LEAF), (2.4 * s, 4.6 * s, LEAF), (1.5 * s, 5.9 * s, LEAF), (0.0, 6.4 * s, LEAF)], seg=7)
ex.done()

A.export("multichoice")
