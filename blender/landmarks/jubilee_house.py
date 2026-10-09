"""Jubilee House (Flagstaff House), the seat of the Presidency, Liberation Road, Accra (2008).

References (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Golden Jubilee House.jpg" (Jessica
Gardner, CC BY 2.0: the front from Liberation Road); the satellite for the plan (look only). Shaped on the Golden Stool: two towers clad in a bronze
lattice whose outer sides flare out towards the ground like the stool's legs, a glazed bridge set back between them,
and over both a wide white roof whose ends turn up like the stool's seat, white beams under it; a low podium round
them. Outline from OSM (blender/sites/jubilee-house.json): relation/7892588 (its inner rings are the light wells of
the two towers); the plan's axes run along the building (bearing 29) and towards Liberation Road (bearing 119).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("jubilee-house")

BRONZE = A.op("metal", "#c9a35c", rough=0.35, metal=0.85, wear=0.1)
BRONZE_DARK = A.op("metal", "#8f7448", rough=0.45, metal=0.6)
WHITE = A.op("acp", "#f2f2ef", rough=0.4, metal=0.3)
CREAM = A.op("render", "#ece6d8", rough=0.8, wear=0.3)
ROOF = A.op("metal", "#e4e4e0", rough=0.45, metal=0.5)
GLASS = A.gl("#2a3740", 0.55, rooms=True)

U_ = (math.sin(math.radians(29)), math.cos(math.radians(29)))
V_ = (math.sin(math.radians(119)), math.cos(math.radians(119)))
XY = lambda u, v: (U_[0] * u + V_[0] * v, U_[1] * u + V_[1] * v)
P3 = lambda u, v, z: (*XY(u, v), z)

b = A.Builder("jubilee_house")
g = A.Builder("jubilee_house_glass")

# ------------------------------------------------------------------------------------------------ the podium
ring = A.outline(S, "r7892588")
b.prism(ring, -0.6, 7.0, CREAM)
b.polygon(ring, 7.0, CREAM)
for i in range(len(ring)):
    fr, l = A.frame_of(ring[i], ring[(i + 1) % len(ring)])
    n = int(l / 3.0)
    for k in range(n):
        s = (k + 0.5) * l / n
        g.obox(fr, s - 1.0, s + 1.0, -0.05, 0.03, 1.0, 5.6, GLASS)

# ------------------------------------------------------------------------------------------------ the two towers
H = 30.0
NZ = 10


def tower(sign):
    """The tower on the side `sign` (-1 south-south-west, +1 north-north-east): its inner face straight, the outer face
    and the front and back flaring out towards the ground."""
    ui, uo = 18.0 * sign, 54.0 * sign
    v0, v1 = -24.0, 20.0
    rings = []
    for k in range(NZ + 1):
        z = H * k / NZ
        f = (1 - z / H) ** 2
        uo_z = uo + sign * 12.0 * f
        v0_z, v1_z = v0 - 6.0 * f, v1 + 6.0 * f
        corners = [(ui, v0_z), (uo_z, v0_z), (uo_z, v1_z), (ui, v1_z)]
        if sign < 0:
            corners = corners[::-1]
        rings.append([P3(u, v, z) for u, v in corners])
    b.loft(rings, BRONZE_DARK)
    top = rings[-1]
    b.face(top, BRONZE_DARK)
    # the lattice: vertical fins and horizontal bars standing off every face
    for i in range(4):
        for j in range(NZ):
            a0, a1 = rings[j][i], rings[j][(i + 1) % 4]
            c0, c1 = rings[j + 1][i], rings[j + 1][(i + 1) % 4]
            L = math.dist(a0[:2], a1[:2])
            n = max(1, int(L / 1.1))
            # outward offset: away from the tower's centre in plan
            cx = sum(p[0] for p in top) / 4
            cy = sum(p[1] for p in top) / 4
            mx, my = (a0[0] + a1[0]) / 2 - cx, (a0[1] + a1[1]) / 2 - cy
            ml = math.hypot(mx, my) or 1
            ox, oy = mx / ml * 0.25, my / ml * 0.25
            for m in range(n + 1):
                t = m / n
                p0 = (a0[0] + (a1[0] - a0[0]) * t + ox, a0[1] + (a1[1] - a0[1]) * t + oy, a0[2])
                p1 = (c0[0] + (c1[0] - c0[0]) * t + ox, c0[1] + (c1[1] - c0[1]) * t + oy, c0[2])
                ex, ey = (a1[0] - a0[0]) / L * 0.09, (a1[1] - a0[1]) / L * 0.09
                b.quad((p0[0] - ex, p0[1] - ey, p0[2]), (p0[0] + ex, p0[1] + ey, p0[2]), (p1[0] + ex, p1[1] + ey, p1[2]), (p1[0] - ex, p1[1] - ey, p1[2]), BRONZE)
            for zz in (0.25, 0.75):
                q0 = [a0[k] + (c0[k] - a0[k]) * zz for k in range(3)]
                q1 = [a1[k] + (c1[k] - a1[k]) * zz for k in range(3)]
                b.quad((q0[0] + ox, q0[1] + oy, q0[2] - 0.08), (q1[0] + ox, q1[1] + oy, q1[2] - 0.08), (q1[0] + ox, q1[1] + oy, q1[2] + 0.08), (q0[0] + ox, q0[1] + oy, q0[2] + 0.08), BRONZE)


tower(-1)
tower(1)

# ------------------------------------------------------------------------------------------------ the bridge
br = A.ccw([XY(-18.0, -11.0), XY(18.0, -11.0), XY(18.0, 11.0), XY(-18.0, 11.0)])
g.prism(br, 9.0, 27.0, GLASS)
b.polygon(br, 27.0, WHITE)
for i in range(4):
    fr, l = A.frame_of(br[i], br[(i + 1) % 4])
    for k in range(int(l / 1.8) + 1):
        s = k * l / int(l / 1.8)
        b.obox(fr, s - 0.06, s + 0.06, 0.0, 0.12, 9.0, 27.0, WHITE)
    for z in (9.0, 13.5, 18.0, 22.5, 27.0):
        b.obox(fr, 0.0, l, 0.0, 0.2, z - 0.25, z + 0.25, WHITE)
# columns under the bridge
for u in (-12.0, 0.0, 12.0):
    for v in (-9.0, 9.0):
        x, y = XY(u, v)
        b.lathe(x, y, [(0.0, 7.0, CREAM), (0.7, 7.0, CREAM), (0.7, 9.0, CREAM), (0.0, 9.0, CREAM)], seg=12)

# ------------------------------------------------------------------------------------------------ the roof
# a wide white slab over both towers, its ends turning up like the stool's seat; white beams under it
RU, RV0, RV1 = 80.0, -34.0, 30.0
NU = 32
zf = lambda u: 31.0 + (max(0.0, abs(u) - 58.0) / (RU - 58.0)) ** 2 * 5.0
us = [-RU + 2 * RU * k / NU for k in range(NU + 1)]
for k in range(NU):
    u0, u1 = us[k], us[k + 1]
    for (va, vb, mat, off) in ((RV0, RV1, ROOF, 1.4), (RV1, RV0, WHITE, 0.0)):
        b.quad(P3(u0, va, zf(u0) + off), P3(u1, va, zf(u1) + off), P3(u1, vb, zf(u1) + off), P3(u0, vb, zf(u0) + off), mat)
    for v in (RV0, RV1):
        b.quad(P3(u0, v, zf(u0)), P3(u1, v, zf(u1)), P3(u1, v, zf(u1) + 1.4), P3(u0, v, zf(u0) + 1.4), WHITE)
for u in (-RU, RU):
    b.quad(P3(u, RV0, zf(u)), P3(u, RV1, zf(u)), P3(u, RV1, zf(u) + 1.4), P3(u, RV0, zf(u) + 1.4), WHITE)
for k in range(NU + 1):
    u = us[k]
    b.quad(P3(u, RV0, zf(u) - 1.2), P3(u, RV1, zf(u) - 1.2), P3(u, RV1, zf(u)), P3(u, RV0, zf(u)), WHITE)
for v in (RV0 + 2, -12.0, 8.0, RV1 - 2):
    for k in range(NU):
        u0, u1 = us[k], us[k + 1]
        b.quad(P3(u0, v, zf(u0) - 0.9), P3(u1, v, zf(u1) - 0.9), P3(u1, v, zf(u1)), P3(u0, v, zf(u0)), WHITE)
b.done()
g.done()
A.export("jubilee-house")
