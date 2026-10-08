"""The Octagon, Independence Avenue, Accra (office and retail, 2010s).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "The Octagon - Ghana.jpg" (Fquasie,
CC BY-SA 4.0) and "Octagon Ghana.jpg" (Amuzujoe, CC BY-SA 4.0), the north-east corner from the junction; "The Octagon,
Accra .jpg" (Enock4seth, CC BY-SA 4.0), the dark glass grid towards Independence Avenue; the satellite for the plan
(look only). A U of office floors round a courtyard open to the south, on a podium of shops behind a colonnade with a
band of louvres above it. The chamfered north-west and north-east corners are faceted bays of ribbon glazing between
white pylons that rise past the roof; the west front is a grid of dark glass in silver frames; the other faces are a
white grid of punched windows. Twelve storeys, 40 m to the parapet from the photos (OSM has 30 m). Outlines from OSM
(blender/sites/octagon.json): way/663861439 (podium) and part 389939159 (the tower U). Signage left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("octagon")

WHITE = A.op("precast", "#e7e6e1", rough=0.6, wear=0.3)
SILVER = A.op("acp", "#a9aeb2", rough=0.35, metal=0.6, wear=0.2)
GREY = A.op("acp", "#6e7378", rough=0.4, metal=0.5, wear=0.25)
LOUVRE = A.op("louvre", "#9ca1a4", rough=0.45, metal=0.6, wear=0.3)
ROOF = A.op("concrete", "#b9b7b1", rough=0.9, wear=0.5)
PLANT = A.op("render", "#4e6b3a", rough=0.95, wear=0.3)
GLASS = A.gl("#4b5862", 0.5, rooms=True)
GLASS_DARK = A.gl("#2d353b", 0.45, rooms=True)
SHOP = A.gl("#33403f", 0.35)

Z_SHOP, Z_LOUV = 5.6, 8.6          # shops and the colonnade; the louvre band above
FH, FLOORS = 3.0, 10
Z_TOP = Z_LOUV + FH * FLOORS       # 38.6: the bay about as tall as it is wide, as in the photos
Z_PAR = Z_TOP + 1.4

pod = A.ccw(A.outline(S, "w663861439"))
tower = A.ccw(A.outline(S, "p389939159"))


def edge_kind(a, c):
    dx, dy = c[0] - a[0], c[1] - a[1]
    l = math.hypot(dx, dy)
    if l < 0.5:
        return None, l
    ang = math.degrees(math.atan2(dx, dy)) % 90
    if 20 < ang < 70:
        return "bay", l
    mx = (a[0] + c[0]) / 2
    if abs(dx) < 1.0 and mx < -44 and min(a[1], c[1]) > -70:    # the west front, on Independence Avenue
        return "dark", l
    return "white", l


def floors_z():
    return [Z_LOUV + k * FH for k in range(FLOORS)]


b = A.Builder("octagon")
g = A.Builder("octagon_glass")
# ---------------------------------------------------------------- podium: shops behind a colonnade, the louvre band
b.prism(pod, -0.6, Z_SHOP, GREY)
b.polygon(pod, Z_LOUV, ROOF)
for i in range(len(pod)):
    a, c = pod[i], pod[(i + 1) % len(pod)]
    fr, l = A.frame_of(a, c)
    if l < 2:
        continue
    g.obox(fr, 0.3, l - 0.3, 0.0, 0.05, 0.2, Z_SHOP - 1.2, SHOP)                      # shopfronts
    b.obox(fr, 0, l, 0, 2.6, Z_SHOP - 1.0, Z_SHOP, SILVER, skip_bottom=False)          # canopy fascia
    n = max(1, round(l / 7.0))
    for k in range(n + 1):
        sv = l * k / n
        b.obox(fr, max(0, sv - 0.3), min(l, sv + 0.3), 2.0, 2.6, -0.5, Z_SHOP - 1.0, GREY)   # colonnade
    b.obox(fr, 0, l, -0.1, 0.0, Z_SHOP, Z_LOUV, LOUVRE)
    for z in [Z_SHOP + 0.25 * k for k in range(1, 12)]:
        b.obox(fr, 0, l, 0.0, 0.18, z - 0.04, z + 0.04, LOUVRE)
# the courtyard over the podium: a planted strip down the middle
b.obox(((0.0, 0.0), (1.0, 0.0), (0.0, 1.0)), -6.0, 6.0, -60.0, 6.0, Z_LOUV, Z_LOUV + 0.5, PLANT)

# ---------------------------------------------------------------- the tower U
b.polygon(tower, Z_TOP, ROOF)
for i in range(len(tower)):
    a, c = tower[i], tower[(i + 1) % len(tower)]
    kind, l = edge_kind(a, c)
    if kind is None:
        continue
    fr, l = A.frame_of(a, c)
    (ox, oy), (tx, ty), (nx, ny) = fr
    # parapet
    b.obox(fr, -0.1, l + 0.1, -0.3, 0.15, Z_TOP, Z_PAR, WHITE if kind != "dark" else GREY, skip_bottom=False)
    if kind == "white":
        b.quad((a[0], a[1], Z_LOUV), (c[0], c[1], Z_LOUV), (c[0], c[1], Z_TOP), (a[0], a[1], Z_TOP), WHITE)
        n = int((l - 1.0) // 1.6)
        Q = lambda sv, d, z: (ox + tx * sv + nx * d, oy + ty * sv + ny * d, z)
        flip = (tx * ny - ty * nx) > 0
        for k in range(n):
            sv = (l - (n - 1) * 1.6) / 2 + k * 1.6
            for z in floors_z():
                # a grey reveal and the glass on the face: flat quads keep the model light
                for d, w, z0, z1, mat, bb in ((0.02, 0.66, z + 0.32, z + 2.78, GREY, b), (0.04, 0.58, z + 0.4, z + 2.7, GLASS, g)):
                    q = [Q(sv - w, d, z0), Q(sv + w, d, z0), Q(sv + w, d, z1), Q(sv - w, d, z1)]
                    bb.face(q[::-1] if flip else q, mat)
    elif kind == "dark":
        g.quad((a[0], a[1], Z_LOUV), (c[0], c[1], Z_LOUV), (c[0], c[1], Z_TOP), (a[0], a[1], Z_TOP), GLASS_DARK)
        n = max(1, round(l / 2.4))
        for k in range(n + 1):
            sv = l * k / n
            b.obox(fr, max(0, sv - 0.09), min(l, sv + 0.09), 0.0, 0.3, Z_LOUV, Z_TOP, SILVER)
        for z in floors_z():
            b.obox(fr, 0, l, 0.0, 0.25, z - 0.06, z + 0.06, SILVER)
            b.obox(fr, 0, l, 0.0, 0.08, z + 0.9, z + 1.0, SILVER)
    else:
        # a faceted bay: three facets bulging 2.4 m out of the chamfer, ribbon glazing, white slab edges
        bulge = 2.4
        pts = [(0.0, 0.0), (l * 0.22, bulge), (l * 0.78, bulge), (l, 0.0)]
        for (s0, d0), (s1, d1) in zip(pts, pts[1:]):
            p0 = (ox + tx * s0 + nx * d0, oy + ty * s0 + ny * d0)
            p1 = (ox + tx * s1 + nx * d1, oy + ty * s1 + ny * d1)
            ffr, fl = A.frame_of(p0, p1)
            g.quad((p0[0], p0[1], Z_LOUV), (p1[0], p1[1], Z_LOUV), (p1[0], p1[1], Z_TOP), (p0[0], p0[1], Z_TOP), GLASS)
            nm = max(1, round(fl / 1.5))
            for k in range(nm + 1):
                sv = fl * k / nm
                b.obox(ffr, max(0, sv - 0.05), min(fl, sv + 0.05), 0.0, 0.12, Z_LOUV, Z_TOP, SILVER)
            for z in floors_z() + [Z_TOP]:
                b.obox(ffr, -0.05, fl + 0.05, -0.1, 0.35, z - 0.12, z + 0.12, WHITE, skip_bottom=False)   # slab edge
                if z < Z_TOP:
                    b.obox(ffr, 0, fl, 0.0, 0.1, z + 0.12, z + 0.9, SILVER)                             # spandrel
        # the bay's top and the triangles closing it to the chamfer
        ring = [(ox + tx * s0 + nx * d0, oy + ty * s0 + ny * d0) for s0, d0 in pts]
        b.polygon(A.ccw(ring), Z_TOP, ROOF)
        b.polygon(A.ccw(ring), Z_LOUV, ROOF)
        # white pylons at both ends, past the roof
        for sv in (0.0, l):
            p = (ox + tx * sv, oy + ty * sv)
            b.box(p[0] - 2.2, p[1] - 2.2, Z_LOUV - 0.2, p[0] + 2.2, p[1] + 2.2, Z_PAR + 2.6, WHITE)
# rooftop plant
for cx_, cy_, w_, h_ in ((-35, -10, 10, 7), (33, -5, 9, 7), (0, 26, 14, 6)):
    b.box(cx_ - w_ / 2, cy_ - h_ / 2, Z_TOP, cx_ + w_ / 2, cy_ + h_ / 2, Z_TOP + 3.0, WHITE)
b.done()
g.done()
A.export("octagon")
