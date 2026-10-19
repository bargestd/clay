"""Sandbox Beach Club, Labadi, Accra (Adjaye Associates, 2020): built on 18 Oct 2026 from Kobina's pictures (drone views
from the beach and over the terraces, March 2025; the upper terrace; the pool by day and at dusk), the architect's
description (sand-toned clay render, local timber, a pergola over the entry lounge and bar, an elevated stage) and the
satellite (2020, look only) for the plan; notes in docs/hero/la-labadi/sandbox.md. Not in OSM; Open Buildings has ten
pieces of it, which the model replaces.

The club steps down a bluff from the road to the beach, along the shore (bearing 65 deg):
  - the entry building on the road, its flat salmon roof the stage, with a frame of woven green panels at the east end;
  - in front of it the bar under a reed-mat pergola on timber beams, open to the sea between slatted timber posts, its
    lanterns along the edge;
  - west: the restaurant block (tall clay walls, black-framed windows on the upper terrace), the corrugated-roofed
    block at the west end, and under the upper terrace a row of timber cabanas facing the pool;
  - the pool on its platform at the beach, an infinity edge, shower spouts on the tall wall at its west end;
  - the grand stair from the upper terrace down to the beach, the lounges under white fabric pergolas beside it;
  - east: the three-storey wing (black-framed windows, the top-floor bar with its clay pots and the wall with the round
    opening), a big pergola terrace in front of it, an outside stair, the hedge, the walls down to the sand.
Levels from the pictures (people and cabanas for scale), on the game's beach (the anchor's ground, 0): pool deck 2.0,
upper terrace and bar 5.6, the east wing's top floor 9.1 m.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("sandbox-beach-club")

WALL = A.op("render", "#cf8f57", rough=0.85, wear=0.35)        # sand-toned clay render
WALL2 = A.op("render", "#b8723f", rough=0.85, wear=0.45)       # its darker plinths and the pool's rim
FLOOR = A.op("concrete", "#8f4f38", rough=0.5, wear=0.2)       # red-brown polished floors, the stair
TIMBER = A.op("render", "#8a5a34", rough=0.8, wear=0.1)        # posts, frames, tables
SLATS = A.op("ribbed", "#9b6238", rough=0.75, metal=0.0)       # slatted timber screens
DARKWOOD = A.op("render", "#4a3324", rough=0.8, wear=0.05)     # the bar's posts, the pergolas' beams
STEEL = A.op("metal", "#262626", rough=0.5, metal=0.6)         # railings
REED = A.op("louvre", "#a8977a", rough=0.95, metal=0.0)        # the bar's reed matting
FABRIC = A.op("render", "#f3efe7", rough=0.9, wear=0.05)       # pergola squares, cushions
SALMON = A.op("concrete", "#de8e70", rough=0.9, wear=0.3)      # the entry building's roof: the stage
ROOFM = A.op("concrete", "#7d6f64", rough=0.9, wear=0.4)
GREEN = A.op("render", "#3c9a52", rough=0.8, wear=0.2)         # the east wing's coping
WEAVE = A.op("ribbed", "#4f7f37", rough=0.9, metal=0.0)        # the stage frame's woven panels
CORR = A.op("ribbed", "#c86450", rough=0.6, metal=0.3)         # corrugated sheet
WATER = A.op("glassy", "#2fb6c9", rough=0.04, metal=0.1)
POOLTILE = A.op("tile", "#6cc6d2", rough=0.4)
HEDGE = A.op("turf", "#466f2c")
POT = A.op("render", "#a8653a", rough=0.9, wear=0.3)
LAMP = A.op("render", "#f6f3ea", rough=0.6)
GLASS = A.gl("#2c3439", 0.45, rooms=True)                      # the black-framed windows

# frame: s along the shore (bearing 65), t inland (bearing 335). Plan from the satellite in its own registration; the
# whole club is set 3 m towards the sea, as OSM's road (the game's) runs about 4 m south-east of the real one and
# would cross its back wall.
T0 = -3.0
SX, SY = math.sin(math.radians(65)), math.cos(math.radians(65))
TX, TY = math.sin(math.radians(335)), math.cos(math.radians(335))
XY = lambda s, t: (SX * s + TX * (t + T0), SY * s + TY * (t + T0))

b = A.Builder("sandbox_beach_club")
g = A.Builder("sandbox_beach_club_glass")


def rect(s0, s1, t0, t1):
    return A.ccw([XY(s0, t0), XY(s1, t0), XY(s1, t1), XY(s0, t1)])


def blk(s0, s1, t0, t1, z0, z1, mat=WALL, top=None, bottom=False, bld=None):
    """A box over a rectangle in the club's frame (either order in each pair)."""
    (bld or b).prism(rect(min(s0, s1), max(s0, s1), min(t0, t1), max(t0, t1)), z0, z1, mat, top or mat, bottom=bottom)


def pane(s0, t0, s1, t1, z0, z1, mat, bld=None):
    """One vertical quad (drawn two-sided)."""
    p, q = XY(s0, t0), XY(s1, t1)
    (bld or b).face([(p[0], p[1], z0), (q[0], q[1], z0), (q[0], q[1], z1), (p[0], p[1], z1)], mat)


def flat(s0, s1, t0, t1, z, mat):
    """A horizontal quad facing up."""
    b.polygon(rect(min(s0, s1), max(s0, s1), min(t0, t1), max(t0, t1)), z, mat)


def rail(pts, z, h=1.05, step=0.14):
    """A black steel railing along a polyline of (s, t): top rail, bottom rail, flat bars."""
    for (s0, t0), (s1, t1) in zip(pts, pts[1:]):
        l = math.hypot(s1 - s0, t1 - t0)
        ds, dt = (s1 - s0) / l, (t1 - t0) / l
        ns, nt = -dt * 0.025, ds * 0.025
        pane(s0, t0, s1, t1, z + h - 0.05, z + h, STEEL)
        pane(s0, t0, s1, t1, z + 0.08, z + 0.12, STEEL)
        n = max(1, int(l / step))
        for i in range(n + 1):
            s, t = s0 + ds * l * i / n, t0 + dt * l * i / n
            pane(s - nt, t + ns, s + nt, t - ns, z + 0.08, z + h, STEEL)


def rail_slope(s, t0, t1, z0, z1, h=1.0, step=0.3):
    """A railing down a stair (along t at a fixed s, from height z0 at t0 to z1 at t1)."""
    p, q = XY(s, t0), XY(s, t1)
    b.face([(p[0], p[1], z0 + h - 0.05), (q[0], q[1], z1 + h - 0.05), (q[0], q[1], z1 + h), (p[0], p[1], z0 + h)], STEEL)
    n = max(1, int(abs(t1 - t0) / step))
    for i in range(n + 1):
        t = t0 + (t1 - t0) * i / n
        z = z0 + (z1 - z0) * i / n
        pane(s - 0.02, t, s + 0.02, t, z, z + h, STEEL)


def stair(s0, s1, t_top, z_top, z_bot, run=0.32):
    """A straight flight down towards the sea (-t): returns the t where it lands."""
    n = max(1, round((z_top - z_bot) / 0.175))
    rise = (z_top - z_bot) / n
    for i in range(n):
        z = z_top - rise * (i + 1)
        blk(s0, s1, t_top - run * (i + 1), t_top - run * i, FOOT, z, mat=FLOOR, top=FLOOR)
    return t_top - run * n


def pergola(s0, s1, t0, t1, z, h=2.9, squares=True):
    """Dark timber posts and beams carrying a roof of white fabric squares, each tilted, alternately."""
    zt = z + h
    for s in (s0, s1):
        for t in (t0, t1):
            blk(s - 0.11, s + 0.11, t - 0.11, t + 0.11, z, zt, mat=DARKWOOD)
    blk(s0 - 0.11, s1 + 0.11, t0 - 0.08, t0 + 0.08, zt - 0.25, zt, mat=DARKWOOD)
    blk(s0 - 0.11, s1 + 0.11, t1 - 0.08, t1 + 0.08, zt - 0.25, zt, mat=DARKWOOD)
    ns = max(2, round((s1 - s0) / 1.0))
    for i in range(ns + 1):
        s = s0 + (s1 - s0) * i / ns
        blk(s - 0.05, s + 0.05, t0, t1, zt - 0.18, zt, mat=DARKWOOD)
    if not squares:
        return
    nt = max(2, round((t1 - t0) / 1.0))
    ws, wt = (s1 - s0) / ns, (t1 - t0) / nt
    for i in range(ns):
        for j in range(nt):
            a, c = s0 + ws * i + 0.06, s0 + ws * (i + 1) - 0.06
            d, e = t0 + wt * j + 0.06, t0 + wt * (j + 1) - 0.06
            lift = 0.18 if (i + j) % 2 else -0.04
            p0, p1, p2, p3 = XY(a, d), XY(c, d), XY(c, e), XY(a, e)
            b.face([(p0[0], p0[1], zt + 0.04), (p1[0], p1[1], zt + 0.04 + lift), (p2[0], p2[1], zt + 0.04 + lift), (p3[0], p3[1], zt + 0.04)], FABRIC)


# ------------------------------------------------------------------------------------------------ levels (m)
# (the game's coast model lays a flat beach at the anchor's level up to some 8 m inland of the bar's front, then a bluff
# up to the road, about 10 m higher: the club's back is built into it, its stage roof about level with the road)
FOOT = -1.5            # walls go this deep into the sand
B = 0.0                # the beach
P = 2.0                # pool deck, cabanas, the east wing's ground floor
U = 5.6                # upper terrace, the bar, the east wing's first floor
E2 = 9.1               # the east wing's top floor
FRONT = -15.4          # the platform's edge on the sand

# ------------------------------------------------------------------------------------------------ the pool platform
# deck at P from the west wall to the stair, the pool cut into it; the rim drops to the beach
# (the pool runs the length of the cabanas in the 2025 pictures; the 2020 satellite shows a shorter one)
PS0, PS1, PT0, PT1 = -33.0, -8.0, -15.1, -6.4                # the pool, outer
WS0, WS1, WT0, WT1 = -32.6, -8.4, -14.7, -6.8                # its water
deck = rect(-34.8, -0.8, FRONT, -5.0)
hole = rect(PS0, PS1, PT0, PT1)
b.polygon_holes(deck, [hole[::-1]], P, FLOOR)
for (a, c) in ((XY(-34.8, FRONT), XY(-0.8, FRONT)), (XY(-0.8, FRONT), XY(-0.8, -5.0)), (XY(-34.8, -5.0), XY(-34.8, FRONT))):
    b.face([(a[0], a[1], FOOT), (c[0], c[1], FOOT), (c[0], c[1], P), (a[0], a[1], P)], WALL2)
blk(-34.8, -0.8, FRONT - 0.35, FRONT, FOOT, P + 0.25, mat=WALL2)        # the rim along the sand
b.polygon(rect(WS0, WS1, WT0, WT1), P - 1.4, POOLTILE)
for (s0, t0, s1, t1) in ((WS0, WT0, WS1, WT0), (WS1, WT0, WS1, WT1), (WS1, WT1, WS0, WT1), (WS0, WT1, WS0, WT0)):
    pane(s0, t0, s1, t1, P - 1.4, P - 0.12, POOLTILE)
flat(WS0, WS1, WT0, WT1, P - 0.12, WATER)
for (s0, s1, t0, t1) in ((PS0, WS0, PT0, PT1), (WS1, PS1, PT0, PT1), (WS0, WS1, PT0, WT0), (WS0, WS1, WT1, PT1)):
    flat(s0, s1, t0, t1, P - 0.05, WALL2)                                # the pool's coping
# four shower spouts on the tall wall at the pool's west end (Kobina's picture from the stair)
for i in range(4):
    t = -13.6 + i * 1.6
    blk(-34.8, -34.45, t - 0.05, t + 0.05, P + 2.0, P + 2.08, mat=STEEL)
    blk(-34.8, -34.75, t - 0.12, t + 0.12, P + 0.9, P + 2.1, mat=STEEL)
# loungers on the deck east of the pool, under the terrace's end
for (s, t) in ((-6.2, -3.2), (-4.6, -3.2), (-3.0, -3.2), (-6.2, -11.0), (-4.6, -11.0), (-3.0, -11.0)):
    blk(s - 0.35, s + 0.35, t - 0.95, t + 0.95, P, P + 0.32, mat=TIMBER)
    blk(s - 0.32, s + 0.32, t - 0.9, t + 0.9, P + 0.32, P + 0.42, mat=FABRIC)

# ------------------------------------------------------------------------------------------------ the west wall
blk(-35.4, -34.8, FRONT, -5.0, FOOT, P + 2.6, top=WALL)
blk(-35.4, -34.8, -5.0, 1.0, FOOT, U + 1.2, top=WALL)

# ------------------------------------------------------------------------------------------------ cabanas and the upper terrace over them
CB = [-34.8, -29.0] + [-29.0 + (21.8 / 5) * i for i in range(1, 6)]   # bay lines; the first bay a lounge under the west block
blk(-34.8, -7.2, -5.0, 1.0, U - 0.35, U, mat=WALL2, top=FLOOR, bottom=True)            # the terrace's slab
blk(-34.8, -7.2, -1.6, -1.3, P, U - 0.35, mat=SLATS)                                  # cabanas' back screens
blk(-34.8, -7.2, -1.3, 1.0, FOOT, U - 0.35)                                           # the restaurant block's footing
blk(-7.2, -0.8, -1.0, 1.0, FOOT, U - 0.35)                                            # the terrace's retaining wall
flat(-7.2, -0.8, -5.0, -1.0, P, FLOOR)
for i, s in enumerate(CB):
    blk(s - 0.16, s + 0.16, -5.0, -4.7, P, U - 0.35, mat=TIMBER)                      # posts
    if 0 < i < len(CB) - 1:
        blk(s - 0.05, s + 0.05, -4.7, -1.6, P, U - 0.6, mat=SLATS)                    # slatted partitions
for i in range(len(CB) - 1):
    a, c = CB[i] + 0.25, CB[i + 1] - 0.25
    blk(a, c, -5.0, -4.85, U - 0.85, U - 0.35, mat=SLATS)                             # a slatted valance
    blk(a + 0.2, c - 0.2, -3.9, -1.7, P, P + 0.38, mat=TIMBER)                        # built-in loungers
    blk(a + 0.25, c - 0.25, -3.85, -1.75, P + 0.38, P + 0.55, mat=FABRIC)
rail([(-34.8, -5.0), (-7.2, -5.0), (-7.2, 1.0)], U)
rail([(-7.2, -1.0), (-0.8, -1.0)], U)
for s in [-31.9] + [CB[i] + 2.18 for i in range(1, 6)]:                               # lanterns on the edge
    blk(s - 0.2, s + 0.2, -5.0, -4.6, U, U + 0.45, mat=LAMP)
# the small lounge pergola at the west end of the terrace
pergola(-34.4, -29.4, -4.6, -1.4, U, 2.6)

# ------------------------------------------------------------------------------------------------ the west blocks
# the corrugated-roofed block at the west end
blk(-34.8, -29.0, 1.0, 16.8, U - 0.35, U + 3.6, top=WALL)
p0, p1, p2, p3 = XY(-35.0, 0.8), XY(-28.8, 0.8), XY(-28.8, 17.0), XY(-35.0, 17.0)
b.face([(p0[0], p0[1], U + 3.75), (p1[0], p1[1], U + 3.75), (p2[0], p2[1], U + 4.25), (p3[0], p3[1], U + 4.25)], CORR)
blk(-34.4, -29.4, 0.96, 1.0, U, U + 2.6, mat=GLASS, bld=g)
# the restaurant block: tall clay walls, four black-framed windows on the terrace, a flat roof behind a parapet
RT = U + 6.0
blk(-28.6, -7.2, 1.0, 17.6, U - 0.35, RT, top=ROOFM)
blk(-28.6, -7.2, 1.0, 1.4, RT, RT + 0.5, top=WALL)
blk(-28.6, -7.2, 17.2, 17.6, RT, RT + 0.5, top=WALL)
for (s0, s1) in ((-28.6, -28.2), (-7.6, -7.2)):
    blk(s0, s1, 1.0, 17.6, RT, RT + 0.5, top=WALL)
for i in range(4):
    s0 = -27.2 + i * 5.0
    blk(s0, s0 + 3.6, 0.94, 1.0, U, U + 2.8, mat=GLASS, bld=g)
    blk(s0 - 0.08, s0 + 3.68, 0.9, 0.96, U + 2.8, U + 2.9, mat=STEEL)
    for k in range(4):
        s = s0 + 1.2 * k
        blk(s - 0.04, s + 0.04, 0.9, 0.96, U, U + 2.8, mat=STEEL)
# its upper wall stands proud over the terrace as a deep frame (the corner in Kobina's picture)
blk(-28.6, -20.0, -0.4, 1.0, U + 3.4, RT + 0.5, top=WALL, bottom=True)

# ------------------------------------------------------------------------------------------------ the bar and the entry building
blk(-7.2, 13.7, 1.0, 14.0, U - 0.4, U, mat=WALL2, top=FLOOR)                           # the bar's floor (the terrace in front)
blk(-7.2, 13.7, 1.0, 1.4, FOOT, U - 0.4, mat=WALL2)
# reed-mat roof on dark timber beams, open to the sea between slatted posts
ZR = U + 3.4
blk(-7.2, 13.7, 5.0, 14.0, ZR, ZR + 0.12, mat=REED, bottom=True)
for i in range(11):
    s = -7.2 + i * 2.09
    blk(s - 0.08, s + 0.08, 5.0, 14.0, ZR - 0.22, ZR, mat=DARKWOOD)
blk(-7.3, 13.8, 4.9, 5.1, ZR - 0.3, ZR + 0.12, mat=DARKWOOD)
for i in range(7):
    s = -6.9 + i * 3.4
    blk(s - 0.28, s + 0.28, 5.0, 5.5, U, ZR - 0.3, mat=SLATS)
    blk(s - 0.2, s + 0.2, 4.95, 5.35, ZR + 0.12, ZR + 0.62, mat=LAMP)                 # lanterns on the edge
rail([(-7.2, 1.0), (-0.8, 1.0)], U)
rail([(2.9, 1.0), (11.2, 1.0)], U)
# the entry building on the road: clay walls, a big timber door, the flat salmon roof (the stage)
ZE = U + 3.9
blk(-7.2, 13.7, 14.0, 18.5, P, ZE, top=SALMON)
blk(13.7, 19.6, 5.0, 18.5, P, ZE, top=SALMON)
blk(-7.2, 19.6, 18.1, 18.5, ZE, ZE + 0.6, top=WALL)
blk(19.2, 19.6, 5.0, 18.5, ZE, ZE + 0.6, top=WALL)
blk(-7.2, 13.7, 14.0, 14.3, ZE, ZE + 0.6, top=WALL)
blk(1.2, 3.8, 18.5, 18.6, U - 1.4, U + 2.0, mat=TIMBER)                                # the timber entry doors
blk(13.7, 13.9, 5.0, 14.0, U, ZE, mat=WALL)
# the stage's frame: clay posts and beams, woven green panels on its back and one side
FZ = ZE + 3.0
for (s, t) in ((14.2, 8.0), (19.2, 8.0), (14.2, 15.5), (19.2, 15.5)):
    blk(s - 0.3, s + 0.3, t - 0.3, t + 0.3, ZE, FZ, top=WALL)
for (s0, s1, t0, t1) in ((13.9, 19.5, 7.7, 8.3), (13.9, 19.5, 15.2, 15.8), (13.9, 14.5, 7.7, 15.8), (18.9, 19.5, 7.7, 15.8)):
    blk(s0, s1, t0, t1, FZ - 0.5, FZ, top=WALL, bottom=True)
blk(14.5, 18.9, 15.35, 15.55, ZE, FZ - 0.5, mat=WEAVE)
blk(18.95, 19.15, 8.3, 15.2, ZE, FZ - 0.5, mat=WEAVE)

# ------------------------------------------------------------------------------------------------ the grand stair and the lower lounges
blk(-0.8, 2.9, 0.2, 1.0, U - 0.4, U, mat=FLOOR)
t = stair(-0.8, 2.9, 0.2, U, U - 1.75)
blk(-0.8, 2.9, t - 2.0, t, FOOT, U - 1.75, mat=FLOOR, top=FLOOR)
t2 = stair(-0.8, 2.9, t - 2.0, U - 1.75, P)
blk(-0.8, 2.9, t2 - 3.8, t2, FOOT, P, mat=FLOOR, top=FLOOR)
t3 = stair(-0.8, 2.9, t2 - 3.8, P, B)
for s in (-0.8, 2.9):                                                                    # low walls and rails each side
    rail_slope(s, 0.2, t, U, U - 1.75)
    rail_slope(s, t - 2.0, t2, U - 1.75, P)
blk(-1.2, -0.8, t2 - 3.8, 1.0, FOOT, P + 0.2, mat=WALL2)
# east of the stair: a deck between the pool level and the terrace, two fabric pergolas, a kiosk on the sand below
L1 = P + 1.2
blk(2.9, 11.2, -12.0, -1.0, FOOT, L1, mat=WALL2, top=FLOOR)
blk(2.9, 11.2, -1.0, 1.0, FOOT, U - 0.4, top=WALL)
rail([(2.9, -12.0), (11.2, -12.0), (11.2, -7.0)], L1)
pergola(3.5, 7.7, -6.4, -2.2, L1, 2.6)
pergola(6.9, 10.9, -11.4, -7.4, L1, 2.6)
for (s, t) in ((4.6, -4.3), (6.6, -4.3), (8.0, -9.4), (9.8, -9.4)):
    blk(s - 0.7, s + 0.7, t - 0.4, t + 0.4, L1, L1 + 0.42, mat=FABRIC)
blk(4.5, 9.8, -14.6, -12.0, FOOT, B + 2.3, mat=WALL, top=TIMBER)                      # the beach kiosk
blk(4.8, 9.5, -14.65, -14.6, B + 0.2, B + 2.0, mat=SLATS)

# ------------------------------------------------------------------------------------------------ the big pergola terrace and the east wing
blk(11.2, 17.6, -6.7, 2.1, FOOT, U, mat=WALL, top=FLOOR)
rail([(11.2, -1.0), (11.2, -6.7), (17.6, -6.7)], U)
pergola(11.5, 17.3, -6.4, 1.8, U, 3.0)
for (s, t) in ((12.8, -4.6), (14.4, -4.6), (16.0, -4.6), (12.8, -1.6), (14.4, -1.6), (16.0, -1.6)):
    blk(s - 0.55, s + 0.55, t - 0.55, t + 0.55, U, U + 0.42, mat=FABRIC)
# the link block (its roof a terrace at the top floor), the outside stair up the east wing's west wall
blk(17.6, 25.1, -6.7, 10.7, FOOT, E2, top=FLOOR)
rail([(17.6, -6.7), (25.1, -6.7)], E2)
for i in range(4):
    s0 = 18.4 + i * 1.7
    blk(s0, s0 + 1.2, -6.75, -6.7, U + 0.3, U + 2.9, mat=GLASS, bld=g)
EW0, EW1, ET0, ET1 = 25.1, 39.4, -6.3, 11.0
RE = E2 + 3.5
blk(EW0, EW1, ET0, ET1, FOOT, E2, top=FLOOR)
blk(EW0, EW1, ET0 + 3.0, ET1, E2, RE - 0.4)                       # the top floor, behind its open front
blk(EW0, EW1, ET0, ET1, RE - 0.4, RE, top=ROOFM, bottom=True)
blk(EW1 - 0.4, EW1, ET0, ET0 + 3.0, E2, RE - 0.4)
for (s0, s1, t0, t1) in ((EW0, EW1, ET0, ET0 + 0.4), (EW0, EW1, ET1 - 0.4, ET1), (EW0, EW0 + 0.4, ET0, ET1), (EW1 - 0.4, EW1, ET0, ET1)):
    blk(s0, s1, t0, t1, RE, RE + 0.45, mat=GREEN)
# its sea face: the first floor's black-framed windows; the top floor open as a bar east of the wall with the round hole
for i in range(3):
    s0 = 31.2 + i * 2.7
    blk(s0, s0 + 2.0, ET0 - 0.06, ET0, U + 0.2, E2 - 0.5, mat=GLASS, bld=g)
    blk(s0 - 0.08, s0 + 2.08, ET0 - 0.1, ET0 - 0.04, E2 - 0.5, E2 - 0.4, mat=STEEL)
blk(EW0 + 0.6, 30.0, ET0 - 0.06, ET0, U + 0.4, E2 - 0.6, mat=GLASS, bld=g)
# (the bar: open to the sea under the roof, glazed 3 m back)
blk(29.5, EW1 - 0.4, ET0 + 2.94, ET0 + 3.0, E2, RE - 0.6, mat=GLASS, bld=g)
rail([(29.5, ET0 + 0.2), (EW1 - 0.4, ET0 + 0.2)], E2)
blk(30.6, 34.9, ET0 + 2.2, ET0 + 2.9, E2, E2 + 1.0, mat=DARKWOOD)                      # clay pots on a counter
for i in range(5):
    s = 31.0 + i * 0.75
    b.lathe(*XY(s, ET0 + 2.55), [(0.0, E2 + 1.0, POT), (0.22, E2 + 1.05, POT), (0.32, E2 + 1.5, POT), (0.18, E2 + 1.95, POT), (0.0, E2 + 1.96, POT)], seg=10)
# the wall with the round opening at the bar's west end: four plain strips round a square, the square's corners filled
# as fans from each corner to its quarter of the circle, then the hole's reveal
WS, WT = 25.1, 29.5
cs, cz, cr = 27.3, E2 + 1.8, 0.85
N = 24
circ = [(cs + cr * math.cos(2 * math.pi * k / N), cz + cr * math.sin(2 * math.pi * k / N)) for k in range(N + 1)]
for tt in (ET0 - 0.02, ET0 + 0.42):
    def sq(s0, s1, z0, z1):
        pane(s0, tt, s1, tt, z0, z1, WALL)
    sq(WS, cs - cr, E2, RE)
    sq(cs + cr, WT, E2, RE)
    sq(cs - cr, cs + cr, E2, cz - cr)
    sq(cs - cr, cs + cr, cz + cr, RE)
    for q, corner in enumerate(((cs + cr, cz + cr), (cs - cr, cz + cr), (cs - cr, cz - cr), (cs + cr, cz - cr))):
        pc = XY(corner[0], tt)
        for k in range(q * N // 4, (q + 1) * N // 4):
            (s0, z0), (s1, z1) = circ[k], circ[k + 1]
            p0, p1 = XY(s0, tt), XY(s1, tt)
            b.face([(p0[0], p0[1], z0), (p1[0], p1[1], z1), (pc[0], pc[1], corner[1])], WALL)
for k in range(N):
    (s0, z0), (s1, z1) = circ[k], circ[k + 1]
    p0, p1, q0, q1 = XY(s0, ET0 - 0.02), XY(s1, ET0 - 0.02), XY(s1, ET0 + 0.42), XY(s0, ET0 + 0.42)
    b.face([(p0[0], p0[1], z0), (p1[0], p1[1], z1), (q0[0], q0[1], z1), (q1[0], q1[1], z0)], WALL)
# the hedge along the bank in front of the east wing, the walls down to the sand, the stair to the beach
blk(17.6, 34.0, -8.6, -7.2, P - 0.4, P + 0.9, mat=HEDGE, top=HEDGE)
blk(11.2, 39.4, -9.0, ET0, FOOT, P - 0.4, mat=WALL2, top=HEDGE)
blk(39.4, 40.0, -14.0, 11.0, FOOT, P + 2.0, top=WALL)
blk(11.2, 36.4, -9.6, -9.0, FOOT, P - 0.2, mat=WALL2)
t4 = stair(36.6, 39.4, -9.0, P - 0.4, B, run=0.34)
blk(36.6, 39.4, -9.0, ET0, FOOT, P - 0.4, mat=FLOOR, top=FLOOR)

# the rock revetment on the sand: in front of the pool's west end and along the east wing's bank (boulders of 0.5 to
# 1.4 m, each a squashed, jittered octahedron; drawn into the mesh)
ROCK = A.op("stone", "#5d5a55", rough=0.8, wear=0.4)
_seed = [20261018]


def rnd():
    _seed[0] = (_seed[0] * 1103515245 + 12345) & 0x7FFFFFFF
    return _seed[0] / 0x7FFFFFFF


def rock(s, t, r):
    x, y = XY(s, t)
    k = [(r * (0.8 + 0.4 * rnd()), 0.0), (0.0, r * (0.8 + 0.4 * rnd())), (-r * (0.8 + 0.4 * rnd()), 0.0), (0.0, -r * (0.8 + 0.4 * rnd()))]
    a0 = rnd() * math.pi
    ca, sa = math.cos(a0), math.sin(a0)
    ring = [(x + ca * u - sa * v, y + sa * u + ca * v, B + 0.15 * r) for u, v in k]
    top = (x + (rnd() - 0.5) * r * 0.4, y + (rnd() - 0.5) * r * 0.4, B + r * (0.55 + 0.35 * rnd()))
    bot = (x, y, B - 0.3)
    for i in range(4):
        p, q = ring[i], ring[(i + 1) % 4]
        b.face([p, q, top], ROCK)
        b.face([q, p, bot], ROCK)


for i in range(26):                                              # in front of the pool's west half
    rock(-35.0 + i * 0.75 + rnd() * 0.5, FRONT - 0.8 - rnd() * 2.4, 0.35 + rnd() * 0.45)
for i in range(44):                                              # along the east wing's bank, down to the stair
    rock(11.8 + i * 0.58 + rnd() * 0.4, -10.4 - rnd() * 3.0, 0.3 + rnd() * 0.5)

# the club's own palms (the game's vegetation draws them): in the bed beside the stair's foot and on the lounge deck
A.write_plants("sandbox-beach-club", S, [("palm", *XY(-3.6, -2.6), 1.0), ("palm", *XY(4.2, -1.4), 0.9)])

b.done()
g.done()
A.export("sandbox-beach-club")
