"""Standard Chartered Bank Ghana head office, Independence Avenue, Accra.

Reference (looked at only; docs/hero/independence-ave/notes.md): Wikimedia Commons "Standard Chartered Bank
Headquarters Accra 01.jpg" to "05.jpg" (Owula kpakpo, CC BY-SA 4.0) and "Charter-night.jpg" (Kallulu, CC BY-SA 4.0). A
glass tower of fifteen floors, pale green-grey glass in a square grid with grey bands at the floor lines, between two
lower wings of seven floors that stand forward of it, wrapped in a white lattice screen of diamonds over their glass.
Outline from OSM (blender/sites/stanchart-hq.json): way/766565426, 58 m in Open Buildings. Signage left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("stanchart-hq")

WHITE = A.op("precast", "#eceae4", rough=0.5, wear=0.25)
GREY = A.op("acp", "#8f969b", rough=0.35, metal=0.55, wear=0.2)
FRAME = A.op("metal", "#b7bdc1", rough=0.35, metal=0.8)
ROOF = A.op("concrete", "#b3b1ab", rough=0.9, wear=0.5)
GLASS = A.gl("#8fa9a5", 0.5, rooms=True)
GLASS_WING = A.gl("#566e74", 0.45, rooms=True)

ring = A.ccw(A.outline(S, "w766565426"))
cx = sum(p[0] for p in ring) / 4
cy = sum(p[1] for p in ring) / 4
u_ = (math.sin(math.radians(27)), math.cos(math.radians(27)))     # along the front
v_ = (u_[1], -u_[0])                                                # out of the front, towards Independence Avenue
UV = lambda p: ((p[0] - cx) * u_[0] + (p[1] - cy) * u_[1], (p[0] - cx) * v_[0] + (p[1] - cy) * v_[1])
XY = lambda u, v: (cx + u_[0] * u + v_[0] * v, cy + u_[1] * u + v_[1] * v)
uv = [UV(p) for p in ring]
U0, U1 = min(p[0] for p in uv), max(p[0] for p in uv)
V0, V1 = min(p[1] for p in uv), max(p[1] for p in uv)


def rect(u0, u1, v0, v1):
    return A.ccw([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)])


FH, Z_G = 3.7, 5.0
WING_FL, TOWER_FL = 6, 14
Z_WING = Z_G + WING_FL * FH          # 27.2
Z_TOW = Z_G + TOWER_FL * FH          # 56.8
b = A.Builder("stanchart")
g = A.Builder("stanchart_glass")

# ---------------------------------------------------------------- wings: glass behind a white diamond lattice
for wu0, wu1 in ((U0, -12.0), (12.0, U1)):
    w = rect(wu0, wu1, V0, V1)
    g.prism(w, -0.5, Z_WING, GLASS_WING)
    b.polygon(w, Z_WING, ROOF)
    for i in range(4):
        a, c = w[i], w[(i + 1) % 4]
        fr, l = A.frame_of(a, c)
        mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        if abs(UV(mid)[0]) < 12.5:              # the face against the tower
            continue
        b.obox(fr, -0.3, l + 0.3, -0.1, 0.6, Z_WING, Z_WING + 1.0, WHITE, skip_bottom=False)
        n = max(1, round(l / 3.6))
        m = l / n
        (ox, oy), (tx, ty), (nx, ny) = fr
        P = lambda s, d, z: (ox + tx * s + nx * d, oy + ty * s + ny * d, z)
        for f in range(WING_FL):
            z0, z1 = Z_G + f * FH, Z_G + (f + 1) * FH
            b.obox(fr, 0, l, 0.0, 0.7, z0 - 0.15, z0 + 0.15, WHITE)
            for k in range(n):
                s0, s1 = k * m, (k + 1) * m
                sm = (s0 + s1) / 2
                # a diamond in each bay: four bars from the mid-points of its edges
                for (sa, za), (sb, zb) in (((sm, z0), (s1, (z0 + z1) / 2)), ((s1, (z0 + z1) / 2), (sm, z1)),
                                           ((sm, z1), (s0, (z0 + z1) / 2)), ((s0, (z0 + z1) / 2), (sm, z0))):
                    b.sweep([P(sa, 0.45, za), P(sb, 0.45, zb)], [(-0.12, -0.2), (0.12, -0.2), (0.12, 0.2), (-0.12, 0.2)], WHITE,
                            side_axis=(nx, ny, 0))
                b.obox(fr, max(0, s0 - 0.12), s0 + 0.12, 0.0, 0.7, z0, z1, WHITE)
        b.obox(fr, 0, l, 0.0, 0.7, Z_WING - 0.15, Z_WING + 0.15, WHITE)
    # ground floor: the lobby glass set back under the screen
    for i in range(4):
        a, c = w[i], w[(i + 1) % 4]
        fr, l = A.frame_of(a, c)
        b.obox(fr, 0, l, 0.0, 0.3, Z_G - 0.6, Z_G, GREY)

# ---------------------------------------------------------------- the tower: square-grid glass, grey floor bands
tw = rect(-12.0, 12.0, V0 + 4.0, V1 - 5.0)
g.prism(tw, Z_WING, Z_TOW, GLASS)
# the tower runs down between the wings to the ground on the front and back
g.prism(rect(-12.0, 12.0, V0 + 4.0, V1 - 5.0), -0.5, Z_WING, GLASS)
for i in range(4):
    a, c = tw[i], tw[(i + 1) % 4]
    fr, l = A.frame_of(a, c)
    n = max(1, round(l / 1.5))
    for k in range(n + 1):
        s = l * k / n
        b.obox(fr, max(0, s - 0.05), min(l, s + 0.05), 0, 0.1, 0.0, Z_TOW, FRAME)
    for f in range(TOWER_FL + 2):
        z = Z_G + (f - 1) * FH if f else Z_G
        b.obox(fr, 0, l, 0, 0.15, z - 0.45, z + 0.35, GREY)
        b.obox(fr, 0, l, 0, 0.08, z + 1.6, z + 1.68, FRAME)
    b.obox(fr, -0.2, l + 0.2, -0.2, 0.25, Z_TOW, Z_TOW + 1.4, GREY, skip_bottom=False)
b.polygon(tw, Z_TOW, ROOF)
pl = rect(-7.0, 7.0, V0 + 10.0, V1 - 12.0)
b.prism(pl, Z_TOW, Z_TOW + 3.2, GREY, top_mat=ROOF)
b.done()
g.done()
A.export("stanchart-hq")
