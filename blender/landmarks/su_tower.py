"""SU Tower, Castle Road at the Kanda Highway (Commission Circle), North Ridge, Accra (Boogertman + Partners, 2018).

References (looked at only; docs/hero/circle/notes.md): the architect's case study in Crown Publications' "Lighting in
Design" ("Reflecting a modern Accra", 10 June 2019, five photos); Street View Castle Rd and Hilla Limann Hwy, Sept 2024.
A box of eleven office floors over a glazed ground floor, its curtain wall a grid of dark glass in several shades of
blue and teal with dark spandrels. The corner on the junction is the entrance: a recessed strip of clear glass up the
full height, its floor slabs showing, between two dark frames that run straight down from the roof and, from about the
third floor, curve out across both faces to the ground, so the clear glass widens into a tall triangle over the lobby.
Strips of warm light follow the frames at night. Outline from OSM: way/607178005, 33.4 x 30.1 m (12 levels).
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("su-tower")
random.seed(7)

SHADES = [A.gl(c, 0.5, rooms=True) for c in ("#3b5a72", "#46667e", "#4f7486", "#33506a", "#41637c", "#587d8c")]
CLEAR = A.gl("#9fb6bd", 0.3, rooms=True)
LOBBY = A.gl("#8ea6ad", 0.3)
SPANDREL = A.op("acp", "#30363c", rough=0.4, metal=0.5)
MULLION = A.op("metal", "#2e3338", rough=0.4, metal=0.7)
FRAME = A.op("acp", "#3a332c", rough=0.4, metal=0.5)
SLAB = A.op("concrete", "#e6e4de", rough=0.7)
LIGHT = A.op("metal", "#e2bf72", rough=0.3, metal=0.6)
ROOF = A.op("concrete", "#9c9a94", rough=0.9, wear=0.4)
PLANT = A.op("metal", "#b9bcbe", rough=0.5, metal=0.5)

ring = A.ccw(A.outline(S, "w607178005"))
n = len(ring)
cx = sum(p[0] for p in ring) / n
cy = sum(p[1] for p in ring) / n
# the entrance corner: the one facing the junction, about 60 m south-east of the tower
ic = max(range(n), key=lambda i: (ring[i][0] - cx) - (ring[i][1] - cy))

b = A.Builder("su_tower")
g = A.Builder("su_tower_glass")

GROUND, FH, NF = 4.5, 3.6, 11                 # a glazed ground floor, eleven office floors
TOP = GROUND + NF * FH
MOD = 1.5
STRIP = 2.4                                    # the clear strip's half width at the corner (along each face)
SPLAY_Z = GROUND + 2 * FH                      # where the frames start to splay
REACH = 15.0                                   # how far along each face the splayed frames reach at the ground
SET = 0.9                                      # how far the clear strip stands back


def frame_line(s_edge, from_corner_end):
    """The frame's position along an edge at height z: straight above SPLAY_Z, splaying out below it."""
    def at(z):
        d = STRIP if z >= SPLAY_Z else STRIP + (REACH - STRIP) * (1 - z / SPLAY_Z) ** 1.6    # flaring out near the ground
        return s_edge - d if from_corner_end else d
    return at


for i in range(n):
    p0, p1 = ring[i], ring[(i + 1) % n]
    fr, l = A.frame_of(p0, p1)
    (o, t, nn) = fr
    P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
    corner_end = (i + 1) % n == ic             # this edge runs into the entrance corner
    corner_start = i == ic                     # this edge runs out of it
    fl = frame_line(l, True) if corner_end else frame_line(l, False) if corner_start else None

    def in_corner(s, z):
        if fl is None:
            return False
        f = fl(z)
        return s > f if corner_end else s < f

    # the curtain wall, panel by panel in mixed shades; the corner's clear glass stands back behind it
    nm = max(1, round(l / MOD))
    for k in range(nm):
        s0, s1 = k * l / nm, (k + 1) * l / nm
        for f in range(NF):
            z0, z1 = GROUND + f * FH + 0.45, GROUND + (f + 1) * FH - 0.35
            sm, zm = (s0 + s1) / 2, (z0 + z1) / 2
            if in_corner(sm, zm):
                g.quad(P(s0, -SET, z0), P(s1, -SET, z0), P(s1, -SET, z1), P(s0, -SET, z1), CLEAR)
            else:
                g.quad(P(s0, 0, z0), P(s1, 0, z0), P(s1, 0, z1), P(s0, 0, z1), random.choice(SHADES))
    # spandrels at every slab (white slab edges in the clear strip), mullions on the module
    for f in range(NF + 1):
        z = GROUND + f * FH
        if fl is None:
            b.obox(fr, 0.0, l, -0.05, 0.06, z - 0.35, z + 0.45, SPANDREL)
            continue
        # split the band where the frame crosses this slab
        sf = fl(z)
        dark, clear = ((0.0, sf), (sf, l)) if corner_end else ((sf, l), (0.0, sf))
        b.obox(fr, dark[0], dark[1], -0.05, 0.06, z - 0.35, z + 0.45, SPANDREL)
        b.obox(fr, clear[0], clear[1], -SET - 0.05, -SET + 0.15, z - 0.2, z + 0.15, SLAB)
    for k in range(nm + 1):
        s = k * l / nm
        b.obox(fr, s - 0.04, s + 0.04, 0.0, 0.12, GROUND, TOP, MULLION)
    # the ground floor: lobby glass set back under the first slab
    g.quad(P(0, -1.5, 0), P(l, -1.5, 0), P(l, -1.5, GROUND - 0.4), P(0, -1.5, GROUND - 0.4), LOBBY)
    b.obox(fr, 0.0, l, -1.6, 0.0, GROUND - 0.4, GROUND, SLAB, skip_bottom=False)
    for k in range(int(l / 7.5) + 1):
        s = k * l / int(l / 7.5)
        b.obox(fr, s - 0.35, s + 0.35, -1.2, -0.5, 0.0, GROUND - 0.4, SLAB)
    # the frames and their light strips: straight from the roof to SPLAY_Z, then splayed out to the ground
    if fl is not None:
        zs = [SPLAY_Z * k / 10 for k in range(11)] + [TOP + 1.2]
        path = [P(fl(z), 0.0, z) for z in zs]
        b.sweep(path, [(0.0, -0.32), (0.55, -0.32), (0.55, 0.32), (0.0, 0.32)], FRAME, side_axis=(nn[0], nn[1], 0.0))
        for side in (-0.36, 0.36):
            b.sweep(path, [(0.1, side - 0.03), (0.6, side - 0.03), (0.6, side + 0.03), (0.1, side + 0.03)], LIGHT,
                    side_axis=(nn[0], nn[1], 0.0))

# the clear strip's own corner: two panes folded into the recess, so the corner reads as a slot
pc = ring[ic]
fr_in, l_in = A.frame_of(ring[ic - 1], pc)
fr_out, l_out = A.frame_of(pc, ring[(ic + 1) % n])
(o1, t1, n1), (o2, t2, n2) = fr_in, fr_out
q_in = (o1[0] + t1[0] * l_in - n1[0] * SET, o1[1] + t1[1] * l_in - n1[1] * SET)
q_out = (o2[0] - n2[0] * SET, o2[1] - n2[1] * SET)
deep = (pc[0] - (n1[0] + n2[0]) * 1.4, pc[1] - (n1[1] + n2[1]) * 1.4)
for qa in (q_in, q_out):
    g.quad((qa[0], qa[1], GROUND), (deep[0], deep[1], GROUND), (deep[0], deep[1], TOP), (qa[0], qa[1], TOP), CLEAR)

# the roof: parapet, slab, plant
b.prism(A.offset_ring(ring, 0.1), TOP, TOP + 1.2, SPANDREL)
b.polygon(ring, TOP + 0.2, ROOF)
inner = A.offset_ring(ring, -9.0)
b.prism(inner, TOP + 0.2, TOP + 3.4, PLANT, PLANT)
b.done()
g.done()
A.export("su-tower")
