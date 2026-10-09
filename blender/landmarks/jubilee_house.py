"""Jubilee House (Flagstaff House), the seat of the Presidency, Liberation Road, Accra (2008).

References (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Golden Jubilee House.jpg" (Jessica Gardner,
CC BY 2.0: the front), "The Golden Jubilee House.jpg" (James Cridland, CC BY 2.0: the front from Liberation Road) and
"Jubilee House.jpg" (Amuzujoe, CC BY-SA 4.0: from the north-east corner); the satellite is blacked out over the
compound. Shaped
on the Golden Stool:
- two towers clad in a golden lattice (a fine screen of small cells with white ribs running down its curves), each
  tower's outer side, front and back flaring out towards the ground like the stool's legs, its inner side straight,
  a solid maroon pier on the inner edge of the front and back; the lowest storey a band of pale green glass that keeps
  to the flare;
- between them a bridge of blue-green glass set back from the faces;
- over both a white roof floating on slim columns: a deep overhang, a fascia of white ribs, a grid of beams under it,
  the long ends sweeping up like the stool's seat; a flagpole on top;
- round them a podium of one storey of pale green glass on the OSM outline (relation/7892588, its inner rings the
  light wells of the office wings).
The plan's axes run along the building (bearing 29) and towards Liberation Road (bearing 119).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("jubilee-house")

GOLD = A.op("metal", "#c79d57", rough=0.35, metal=0.85, wear=0.1)
SCREEN = A.op("metal", "#9c7a48", rough=0.45, metal=0.7)
RIB = A.op("acp", "#f1efe9", rough=0.4, metal=0.3)
MAROON = A.op("stone", "#7a2e2a", rough=0.5, wear=0.15)
WHITE = A.op("acp", "#f4f3ef", rough=0.4, metal=0.3)
UNDER = A.op("acp", "#e9e8e3", rough=0.5, metal=0.2)
CREAM = A.op("render", "#ece6d8", rough=0.8, wear=0.3)
GREEN_GLASS = A.gl("#9fd3bf", 0.35)
GLASS = A.gl("#3f6f7c", 0.55, rooms=True)
DARK_GLASS = A.gl("#25313a", 0.5)

U_ = (math.sin(math.radians(29)), math.cos(math.radians(29)))
V_ = (math.sin(math.radians(119)), math.cos(math.radians(119)))
XY = lambda u, v: (U_[0] * u + V_[0] * v, U_[1] * u + V_[1] * v)
P3 = lambda u, v, z: (*XY(u, v), z)

b = A.Builder("jubilee_house")
g = A.Builder("jubilee_house_glass")

# ------------------------------------------------------------------------------------------------ the podium (office wings)
ring = A.outline(S, "r7892588")
# one storey of pale green glass between white mullions under a white fascia, as the towers' own ground floor
g.prism(ring, -0.6, 4.5, GREEN_GLASS)
b.prism(ring, 4.5, 5.3, RIB)
b.polygon(ring, 5.3, CREAM)
for i in range(len(ring)):
    fr, l = A.frame_of(ring[i], ring[(i + 1) % len(ring)])
    n = max(1, int(l / 2.4))
    for k in range(n + 1):
        s = k * l / n
        b.obox(fr, max(0.0, s - 0.07), min(l, s + 0.07), 0.0, 0.1, -0.6, 4.5, RIB)

# ------------------------------------------------------------------------------------------------ the towers
BR = 6.5                    # half the bridge's width (u)
TW = 18.0                   # a tower's width at the top (u)
TD0, TD1 = -12.0, 12.0      # its depth at the top (v)
H = 32.0                    # the top of the lattice
FU, FV = 14.0, 6.0          # how far the outer side and the front and back flare out at the ground
GB = 4.5                    # the green glass band at the bottom
NZ = 16


def flare(z):
    """0 at the top, 1 at the ground, curving like the stool's legs (steep above, spreading near the ground)."""
    return (1 - z / H) ** 2.2


def section(sign, z):
    """The tower's corners at height z, counter-clockwise."""
    f = flare(z)
    ui = sign * BR
    uo = sign * (BR + TW + FU * f)
    v0, v1 = TD0 - FV * f, TD1 + FV * f
    c = [(ui, v0), (uo, v0), (uo, v1), (ui, v1)]
    return c if sign > 0 else [c[1], c[0], c[3], c[2]]


def strip(p0, p1, tu, tv, w, mat):
    """A flat strip of half-width w across the direction (tu, tv) in the plan, from p0 to p1 (3D points)."""
    ox, oy = tu * w * U_[0] + tv * w * V_[0], tu * w * U_[1] + tv * w * V_[1]
    b.quad((p0[0] - ox, p0[1] - oy, p0[2]), (p0[0] + ox, p0[1] + oy, p0[2]), (p1[0] + ox, p1[1] + oy, p1[2]), (p1[0] - ox, p1[1] - oy, p1[2]), mat)


def tower(sign):
    zs = [GB + (H - GB) * k / NZ for k in range(NZ + 1)]
    # the green glass band at the bottom, keeping to the flare, white mullions
    g.loft([[P3(u, v, z) for u, v in section(sign, z)] for z in (0.0, GB)], GREEN_GLASS)
    for i in range(4):
        a0, a1 = section(sign, 0.0)[i], section(sign, 0.0)[(i + 1) % 4]
        b0, b1 = section(sign, GB)[i], section(sign, GB)[(i + 1) % 4]
        L = math.dist(a0, a1)
        tu, tv = (a1[0] - a0[0]) / L, (a1[1] - a0[1]) / L
        for m in range(int(L / 2.4) + 1):
            t = m / max(1, int(L / 2.4))
            p = (a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t)
            q = (b0[0] + (b1[0] - b0[0]) * t, b0[1] + (b1[1] - b0[1]) * t)
            strip(P3(*p, 0.0), P3(*q, GB), tu, tv, 0.07, RIB)
    b.loft([[P3(u, v, z) for u, v in section(sign, z)] for z in (GB - 0.3, GB)], RIB)
    # the screen's backing, then the lattice of small cells standing off it, white ribs down its curves
    rings = [[P3(u, v, z) for u, v in section(sign, z)] for z in zs]
    b.loft(rings, SCREEN)
    cen = (sign * (BR + TW / 2), 0.0)
    for i in range(4):
        if i == (3 if sign > 0 else 1):
            continue                                             # the inner side meets the bridge
        for j in range(NZ):
            c0, c1 = section(sign, zs[j]), section(sign, zs[j + 1])
            a0, a1 = c0[i], c0[(i + 1) % 4]
            d0, d1 = c1[i], c1[(i + 1) % 4]
            L = math.dist(a0, a1)
            mid = ((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2)
            on = (math.copysign(1, mid[0] - cen[0]), 0.0) if abs(a0[0] - a1[0]) < 0.01 else (0.0, math.copysign(1, mid[1] - cen[1]))

            def at(t, s, off):
                pu, pv = a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t
                qu, qv = d0[0] + (d1[0] - d0[0]) * t, d0[1] + (d1[1] - d0[1]) * t
                return P3(pu + (qu - pu) * s + on[0] * off, pv + (qv - pv) * s + on[1] * off, zs[j] + (zs[j + 1] - zs[j]) * s)

            tu, tv = (a1[0] - a0[0]) / L, (a1[1] - a0[1]) / L
            n_cells = max(2, int(L / 0.7))
            for m in range(n_cells + 1):
                strip(at(m / n_cells, 0.0, 0.18), at(m / n_cells, 1.0, 0.18), tu, tv, 0.06, GOLD)
            for s in (0.0, 0.5):
                q0, q1 = at(0.0, s, 0.2), at(1.0, s, 0.2)
                b.quad((q0[0], q0[1], q0[2] - 0.07), (q1[0], q1[1], q1[2] - 0.07), (q1[0], q1[1], q1[2] + 0.07), (q0[0], q0[1], q0[2] + 0.07), GOLD)
            n_ribs = max(2, int(L / 2.2))
            for m in range(1, n_ribs):
                strip(at(m / n_ribs, 0.0, 0.35), at(m / n_ribs, 1.0, 0.35), tu, tv, 0.13, RIB)
    # the maroon piers on the inner edge of the front and back, straight up
    ui = sign * BR
    for v_edge, vs in ((TD0, -1), (TD1, 1)):
        for j in range(NZ):
            z0, z1 = zs[j], zs[j + 1]
            ve0, ve1 = v_edge + vs * (FV * flare(z0) + 0.3), v_edge + vs * (FV * flare(z1) + 0.3)
            u_out = ui + sign * 3.0
            b.quad(P3(ui, ve0, z0), P3(u_out, ve0, z0), P3(u_out, ve1, z1), P3(ui, ve1, z1), MAROON)
    # the tower's top: a white band and the terrace under the roof
    top = section(sign, H)
    b.loft([[P3(u, v, H) for u, v in top], [P3(u, v, H + 0.8) for u, v in top]], RIB)
    b.face([P3(u, v, H + 0.8) for u, v in top], WHITE)


tower(-1)
tower(1)

# ------------------------------------------------------------------------------------------------ the bridge
br = A.ccw([XY(-BR, TD0 + 3.0), XY(BR, TD0 + 3.0), XY(BR, TD1 - 3.0), XY(-BR, TD1 - 3.0)])
g.prism(br, 9.0, H + 0.8, GLASS)
for i in range(4):
    fr, l = A.frame_of(br[i], br[(i + 1) % 4])
    for k in range(int(l / 1.6) + 1):
        s = k * l / int(l / 1.6)
        b.obox(fr, s - 0.05, s + 0.05, 0.0, 0.1, 9.0, H + 0.8, RIB)
    z = 9.0
    while z <= H + 0.8:
        b.obox(fr, 0.0, l, 0.0, 0.15, z - 0.15, z + 0.15, RIB)
        z += 3.8
low = A.ccw([XY(-BR, TD0 + 6.0), XY(BR, TD0 + 6.0), XY(BR, TD1 - 6.0), XY(-BR, TD1 - 6.0)])
g.prism(low, -0.5, 9.0, DARK_GLASS)

# ------------------------------------------------------------------------------------------------ the roof
RU, RV0, RV1 = 47.0, -21.0, 21.0
Z0 = H + 3.0                 # the roof's underside over the middle
NU = 40
zr = lambda u: Z0 + (max(0.0, abs(u) - 30.0) / (RU - 30.0)) ** 2 * 4.5
us = [-RU + 2 * RU * k / NU for k in range(NU + 1)]
T = 1.1
for k in range(NU):
    u0, u1 = us[k], us[k + 1]
    b.quad(P3(u0, RV0, zr(u0) + T), P3(u1, RV0, zr(u1) + T), P3(u1, RV1, zr(u1) + T), P3(u0, RV1, zr(u0) + T), WHITE)
    b.quad(P3(u0, RV1, zr(u0)), P3(u1, RV1, zr(u1)), P3(u1, RV0, zr(u1)), P3(u0, RV0, zr(u0)), UNDER)
    for v in (RV0, RV1):
        b.quad(P3(u0, v, zr(u0)), P3(u1, v, zr(u1)), P3(u1, v, zr(u1) + T), P3(u0, v, zr(u0) + T), WHITE)
for u in (-RU, RU):
    b.quad(P3(u, RV0, zr(u)), P3(u, RV1, zr(u)), P3(u, RV1, zr(u) + T), P3(u, RV0, zr(u) + T), WHITE)
# the ribbed fascia: white fins standing down from the roof's edge all round
for v in (RV0, RV1):
    n = int(2 * RU / 0.9)
    for k in range(n + 1):
        u = -RU + k * 2 * RU / n
        b.quad(P3(u - 0.07, v, zr(u) - 1.1), P3(u + 0.07, v, zr(u) - 1.1), P3(u + 0.07, v, zr(u)), P3(u - 0.07, v, zr(u)), RIB)
for u in (-RU, RU):
    n = int((RV1 - RV0) / 0.9)
    for k in range(n + 1):
        v = RV0 + k * (RV1 - RV0) / n
        b.quad(P3(u, v - 0.07, zr(u) - 1.1), P3(u, v + 0.07, zr(u) - 1.1), P3(u, v + 0.07, zr(u)), P3(u, v - 0.07, zr(u)), RIB)
# a grid of beams under it, the slim columns that carry it, a flagpole
for v in (-14.0, -7.0, 0.0, 7.0, 14.0):
    for k in range(NU):
        u0, u1 = us[k], us[k + 1]
        b.quad(P3(u0, v, zr(u0) - 0.7), P3(u1, v, zr(u1) - 0.7), P3(u1, v, zr(u1)), P3(u0, v, zr(u0)), RIB)
for k in range(0, NU + 1, 4):
    u = us[k]
    b.quad(P3(u, RV0, zr(u) - 0.7), P3(u, RV1, zr(u) - 0.7), P3(u, RV1, zr(u)), P3(u, RV0, zr(u)), RIB)
for sign in (-1, 1):
    for u in (sign * (BR + 1.5), sign * (BR + TW - 1.5)):
        for v in (TD0 + 1.5, TD1 - 1.5):
            x, y = XY(u, v)
            b.lathe(x, y, [(0.0, H + 0.8, RIB), (0.28, H + 0.8, RIB), (0.28, zr(u), RIB), (0.0, zr(u), RIB)], seg=10)
fx, fy = XY(0.0, 0.0)
b.lathe(fx, fy, [(0.0, Z0 + T, RIB), (0.12, Z0 + T, RIB), (0.06, Z0 + T + 9.0, RIB), (0.0, Z0 + T + 9.2, RIB)], seg=8)
b.done()
g.done()
A.export("jubilee-house")
