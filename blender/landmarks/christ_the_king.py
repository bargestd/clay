"""Christ the King Parish, Liberation Road, Accra.

Reference (looked at only; docs/hero/independence-ave/notes.md): Wikimedia Commons "Christ the King Parish in
Accra.jpg" (Fkoku, CC BY-SA 4.0): a free-standing beige concrete pylon, narrowing towards the ground, its head a cross
of square arms with a square window through it; behind it the hall under a light ribbed metal gable roof. The hall's
walls are hidden behind the compound wall on Liberation Rd (Street View, Aug 2024), drawn plain with tall windows.
Outline from OSM (blender/sites/christ-the-king.json): way/600309582.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("christ-the-king")

WALL = A.op("render", "#efe6d2", rough=0.8, wear=0.35)
BEIGE = A.op("precast", "#c9bea3", rough=0.7, wear=0.35)
ROOF = A.op("ribbed", "#d6d0bd", rough=0.5, metal=0.6, wear=0.3)
FRAME = A.op("metal", "#6a5a48", rough=0.5, metal=0.5)
GLASS = A.gl("#3c4a52", 0.35)
SKY = A.gl("#9fb7c4", 0.3, rooms=False)

# the hall: the rectangle of the outline, long axis at 58 degrees
c0, c1, c2, c3 = (-24.4, -1.4), (-11.2, -22.1), (24.8, 0.6), (11.6, 21.2)
t = ((c2[0] - c1[0]) / math.dist(c1, c2), (c2[1] - c1[1]) / math.dist(c1, c2))     # along (58 deg)
n = (-t[1], t[0])                                                                    # across, towards 328 deg
L, W = math.dist(c1, c2), math.dist(c0, c1)
o = c1
P = lambda s, d, z: (o[0] + t[0] * s + n[0] * d, o[1] + t[1] * s + n[1] * d, z)
F = (o, t, n)
EAVE, RIDGE = 8.5, 15.0
b = A.Builder("hall")
g = A.Builder("hall_glass")
b.obox(F, 0, L, 0, W, -0.5, EAVE, WALL)
# tall narrow windows along both long sides, and at the gable ends
for d, side in ((0.0, -1), (W, 1)):
    for k in range(9):
        s = 3.0 + k * (L - 6.0) / 8
        g.obox(F, s - 0.55, s + 0.55, d - 0.06 if side < 0 else d, d if side < 0 else d + 0.06, 1.2, 7.0, GLASS)
        b.obox(F, s - 0.75, s + 0.75, d - 0.12 if side < 0 else d, d if side < 0 else d + 0.12, 1.0, 7.2, BEIGE)
# gable ends: triangles, a round window high in the west gable
for s, sgn in ((0.0, -1), (L, 1)):
    tri = [P(s, 0, EAVE), P(s, W, EAVE), P(s, W / 2, RIDGE)]
    b.face(tri[::-1] if sgn < 0 else tri, WALL)
rings = [P(-0.05, W / 2 + 1.6 * math.cos(2 * math.pi * k / 16), 0) for k in range(16)]
g.face([(p[0], p[1], EAVE + 2.6 + 1.6 * math.sin(2 * math.pi * k / 16)) for k, p in enumerate(rings)][::-1], GLASS)
# the roof: two ribbed slopes with an overhang, a fascia
ov = 1.0
for d0, d1 in ((-ov, W / 2), (W + ov, W / 2)):
    z0 = EAVE - ov * (RIDGE - EAVE) / (W / 2)
    q = [P(-ov, d0, z0), P(L + ov, d0, z0), P(L + ov, d1, RIDGE), P(-ov, d1, RIDGE)]
    b.face(q if d0 > W / 2 else q[::-1], ROOF)
    b.face(q[::-1] if d0 > W / 2 else q, ROOF)
# the entrance porch on the west gable
b.obox(F, -5.0, 0.0, W / 2 - 4.5, W / 2 + 4.5, 4.8, 5.3, BEIGE, skip_bottom=False)
for dd in (W / 2 - 4.0, W / 2 + 4.0):
    b.obox(F, -4.7, -4.1, dd - 0.3, dd + 0.3, 0.0, 4.8, BEIGE)
b.done()
g.done()

# the pylon, free-standing off the hall's west corner towards Liberation Road
px, py, _ = P(-12.0, -4.0, 0)
fr = ((px, py), n, (-t[0], -t[1]))         # s across the pylon's face, d its depth
pb = A.Builder("pylon")
H0, H1 = 0.0, 18.0                         # the shaft
prof = [(-0.9, H0), (0.9, H0), (1.6, H1), (-1.6, H1)]
# the head: a cross of square arms, 7 m wide and 7.5 m tall, a square window through the middle
head = [(-1.6, H1), (-3.5, H1), (-3.5, H1 + 5.2), (-1.6, H1 + 5.2), (-1.6, H1 + 6.3), (1.6, H1 + 6.3), (1.6, H1 + 5.2),
        (3.5, H1 + 5.2), (3.5, H1), (1.6, H1)]


def slab(poly, d0, d1, mat):
    (ox, oy), (ux, uy), (vx, vy) = fr
    Q = lambda s, d, z: (ox + ux * s + vx * d, oy + uy * s + vy * d, z)
    face = lambda pts: pb.face(pts, mat)
    face([Q(s, d1, z) for s, z in poly][::-1])
    face([Q(s, d0, z) for s, z in poly])
    for k in range(len(poly)):
        (sa, za), (sb, zb) = poly[k], poly[(k + 1) % len(poly)]
        face([Q(sa, d1, za), Q(sb, d1, zb), Q(sb, d0, zb), Q(sa, d0, za)])


slab(prof, -0.6, 0.6, BEIGE)
slab(head, -0.6, 0.6, BEIGE)
# the window: a dark square with a cross of mullions, both faces, and a small sill hood
(ox, oy), (ux, uy), (vx, vy) = fr
Q = lambda s, d, z: (ox + ux * s + vx * d, oy + uy * s + vy * d, z)
for d, flip in ((0.62, False), (-0.62, True)):
    sq = [Q(-1.1, d, H1 + 1.6), Q(1.1, d, H1 + 1.6), Q(1.1, d, H1 + 3.8), Q(-1.1, d, H1 + 3.8)]
    pb.face(sq[::-1] if flip else sq, A.op("render", "#2c3236", rough=0.5))
    pb.face([Q(-0.06, d * 1.01, H1 + 1.6), Q(0.06, d * 1.01, H1 + 1.6), Q(0.06, d * 1.01, H1 + 3.8), Q(-0.06, d * 1.01, H1 + 3.8)][::-1 if flip else 1], BEIGE)
pb.obox(fr, -1.4, 1.4, -0.9, 0.9, H1 + 3.8, H1 + 4.05, BEIGE, skip_bottom=False)
pb.done()
A.export("christ-the-king")
