"""The Great Hall and its clock tower, Legon Hill, University of Ghana.

References (looked at only; docs/hero/legon-hill/notes.md): Wikimedia Commons "Legon Tower.JPG" (Rtevels, CC BY-SA 3.0),
the hall and the tower from the south-east; "Great Hall Tower.jpg" (Khobbyyyy, CC0), the top of the tower; "Great hall
university of Ghana.jpg" (Shannon Kwabi, CC BY-SA 4.0), the hill and the tower from the east; the satellite for the
roof plan and the semicircular terraces on the west (look only). The 1950s Legon style: white render, terracotta tile
roofs with deep eaves. The hall rises in three tiers, each a white wall with a row of windows under a tile roof, to a
broad hipped roof over a clerestory of square windows. The tower stands in the notch at the hall's south-east corner:
a tall white shaft with small slit windows, a balcony with a grille parapet, a clock stage with a black star on each
face under a deep cornice, and a red lantern finial (about 45 m). Outline from OSM (blender/sites/great-hall.json):
way/720486436.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("great-hall")

WALL = A.op("render", "#f1ede4", rough=0.8, wear=0.35)
TOWER = A.op("render", "#ece8de", rough=0.8, wear=0.45)
TILE = A.op("tile", "#a4532f", rough=0.75, wear=0.4)
SOFFIT = A.op("render", "#e6e1d6", rough=0.8)
DARK = A.op("render", "#22272b", rough=0.6)
RED = A.op("render", "#b0372b", rough=0.6, wear=0.3)
BLACK = A.op("metal", "#15181b", rough=0.5, metal=0.3)
CURB = A.op("concrete", "#e8e4da", rough=0.85, wear=0.4)
GLASS = A.gl("#2b3338", 0.35)

ring = A.outline(S, "w720486436")

b = A.Builder("great_hall")
g = A.Builder("great_hall_glass")


def windows(r, z0, h, w, every, inset=0.0, frame=True):
    """Dark punched windows along every edge of ring r (sill z0, height h, width w, about one per `every` m)."""
    for i in range(len(r)):
        fr, l = A.frame_of(r[i], r[(i + 1) % len(r)])
        n = int((l - 1.5) / every)
        if n < 1:
            continue
        for k in range(n):
            s = (k + 0.5) * l / n
            g.obox(fr, s - w / 2, s + w / 2, -0.12, 0.02, z0, z0 + h, GLASS)
            if frame:
                b.obox(fr, s - w / 2 - 0.12, s + w / 2 + 0.12, 0.0, 0.08, z0 - 0.15, z0 - 0.02, SOFFIT)


def lean_to(outer, inner, z_out, z_in, overhang):
    """A tile skirt roof from the eaves of `outer` (offset out by `overhang`) up to the ring `inner` (same vertex count)."""
    eav = A.offset_ring(outer, overhang)
    slope = (z_in - z_out) / max(1e-6, overhang + 3.0)
    ze = z_out - overhang * slope
    for i in range(len(outer)):
        j = (i + 1) % len(outer)
        q = [(eav[i][0], eav[i][1], ze), (eav[j][0], eav[j][1], ze), (inner[j][0], inner[j][1], z_in), (inner[i][0], inner[i][1], z_in)]
        b.face(q, TILE)
        b.face([(eav[i][0], eav[i][1], ze - 0.25), (eav[j][0], eav[j][1], ze - 0.25), (eav[j][0], eav[j][1], ze), (eav[i][0], eav[i][1], ze)], TILE)
        b.face([(outer[i][0], outer[i][1], z_out), (outer[j][0], outer[j][1], z_out), (eav[j][0], eav[j][1], ze - 0.25), (eav[i][0], eav[i][1], ze - 0.25)][::-1], SOFFIT)
    b.polygon(inner, z_in - 0.05, TILE)


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# ------------------------------------------------------------------------------------------------ the hall, three tiers
Z1, Z1R = 4.6, 6.2           # ground storey and the top of its skirt roof
Z2, Z2R = 9.6, 11.0          # the middle wall and its roof
Z3, RISE = 13.8, 6.2         # the clerestory and the main roof's rise

b.prism(ring, -0.5, Z1, WALL)
windows(ring, 1.1, 2.1, 1.3, 3.4)
inner1 = A.offset_ring(ring, -3.2)
lean_to(ring, inner1, Z1, Z1R, 1.3)

body = rect(-14.2, -10.2, 14.1, 15.4)                 # the main body inset by 3.2 m (the south porch stays low)
b.prism(body, Z1R - 0.2, Z2, WALL)
windows(body, Z1R + 0.9, 1.7, 1.5, 3.0)
top = rect(-11.2, -7.2, 11.1, 12.4)
lean_to(body, top, Z2, Z2R, 1.1)

b.prism(top, Z2R - 0.2, Z3, WALL)
windows(top, Z2R + 0.8, 1.2, 1.2, 2.2, frame=False)
b.hip_roof(top, Z3, RISE, 1.4, TILE)
# the soffits under the main roof's eaves
eav = A.offset_ring(top, 1.4)
for i in range(4):
    j = (i + 1) % 4
    b.face([(top[i][0], top[i][1], Z3), (top[j][0], top[j][1], Z3), (eav[j][0], eav[j][1], Z3), (eav[i][0], eav[i][1], Z3)][::-1], SOFFIT)
# a finial on the ridge
cx = sum(p[0] for p in top) / 4
cy = sum(p[1] for p in top) / 4
b.box(cx - 0.25, cy - 0.25, Z3 + RISE - 0.2, cx + 0.25, cy + 0.25, Z3 + RISE + 0.9, TILE)

# the semicircular terraces on the west side: low white walls with grass between (satellite)
wx, wy = -17.6, 4.6
for r in (7.0, 9.5, 12.0):
    n = 28
    for k in range(n):
        a0 = math.pi / 2 + math.pi * k / n
        a1 = math.pi / 2 + math.pi * (k + 1) / n
        p0, p1 = (wx + r * math.cos(a0), wy + r * math.sin(a0)), (wx + r * math.cos(a1), wy + r * math.sin(a1))
        fr, l = A.frame_of(p0, p1)
        b.obox(fr, 0, l, -0.2, 0.2, -0.5, 0.55 + (12.0 - r) * 0.12, CURB)
b.done()
g.done()

# ------------------------------------------------------------------------------------------------ the clock tower
t = A.Builder("great_hall_tower")
tg = A.Builder("great_hall_tower_glass")
TX, TY = 16.0, -14.6
H_SHAFT = 33.0
sq = lambda h, z: [(TX - h, TY - h, z), (TX + h, TY - h, z), (TX + h, TY + h, z), (TX - h, TY + h, z)]
t.loft([sq(2.8, -0.5), sq(2.5, H_SHAFT)], TOWER)

# slit windows staggered up each face
FACES = [((TX - 1, TY - 1), (1, 0), (0, -1)), ((TX + 1, TY - 1), (0, 1), (1, 0)), ((TX + 1, TY + 1), (-1, 0), (0, 1)), ((TX - 1, TY + 1), (0, -1), (-1, 0))]


def face_frame(k, half):
    """Frame on tower face k at half-width `half`: origin at the face's left end, tangent along it, outward normal."""
    _, tt, nn = FACES[k]
    o = (TX + nn[0] * half - tt[0] * half, TY + nn[1] * half - tt[1] * half)
    return (o, tt, nn)


for k in range(4):
    for j, z in enumerate((5.5, 10.0, 14.5, 19.0, 23.5, 28.0)):
        half = 2.8 - 0.3 * z / H_SHAFT
        fr = face_frame(k, half)
        s = half + (0.9 if (j + k) % 2 else -0.9)
        tg.obox(fr, s - 0.22, s + 0.22, -0.06, 0.02, z, z + 1.0, GLASS)

# the balcony: a slab on corbels and a grille parapet of posts and rails
ZB = H_SHAFT
t.box(TX - 3.1, TY - 3.1, ZB - 0.35, TX + 3.1, TY + 3.1, ZB, TOWER, skip_bottom=False)
for k in range(4):
    fr = face_frame(k, 3.0)
    n = 11
    for j in range(n + 1):
        s = j * 6.0 / n
        t.obox(fr, s - 0.09, s + 0.09, -0.18, 0.0, ZB, ZB + 1.5, TOWER)
    for z in (ZB + 0.45, ZB + 0.95, ZB + 1.45):
        t.obox(fr, 0.0, 6.0, -0.16, -0.02, z - 0.08, z + 0.08, TOWER)
# the clock stage
ZC0, ZC1 = ZB, ZB + 5.2
t.box(TX - 2.2, TY - 2.2, ZC0, TX + 2.2, TY + 2.2, ZC1, TOWER)
for k in range(4):
    fr = face_frame(k, 2.2)
    (ox, oy), (ux, uy), (nx, ny) = fr
    P = lambda s, d, z: (ox + ux * s + nx * d, oy + uy * s + ny * d, z)
    zc = ZC0 + 2.9
    t.obox(fr, 0.55, 3.85, 0.0, 0.08, zc - 1.65, zc + 1.65, BLACK)
    t.obox(fr, 0.75, 3.65, 0.08, 0.12, zc - 1.45, zc + 1.45, TOWER)
    star = A.star_points(0.0, 0.0, 1.15, 0.47)
    t.face([P(2.2 + x, 0.14, zc + y) for x, y in star][::-1], BLACK)
    # the hands
    t.obox(fr, 2.15, 2.25, 0.15, 0.17, zc, zc + 1.0, BLACK)
    t.obox(fr, 2.2, 2.9, 0.15, 0.17, zc - 0.05, zc + 0.05, BLACK)
# the cornice and the plinth of the finial
t.box(TX - 2.9, TY - 2.9, ZC1, TX + 2.9, TY + 2.9, ZC1 + 0.45, TOWER, skip_bottom=False)
t.box(TX - 1.6, TY - 1.6, ZC1 + 0.45, TX + 1.6, TY + 1.6, ZC1 + 1.2, TOWER)
# the red lantern finial: a drum, a flared ring, a smaller drum, a cap and a spike
Z = ZC1 + 1.2
prof = [(0.0, Z), (1.3, Z), (1.3, Z + 1.5), (1.05, Z + 1.7), (1.05, Z + 2.7), (1.35, Z + 2.95), (1.35, Z + 3.15), (0.7, Z + 3.35),
        (0.7, Z + 4.0), (0.85, Z + 4.15), (0.3, Z + 4.45), (0.12, Z + 5.2), (0.0, Z + 5.4)]
t.lathe(TX, TY, [(r, z, RED) for r, z in prof], seg=20)
t.done()
tg.done()
A.export("great-hall")
