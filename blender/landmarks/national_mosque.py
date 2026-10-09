"""Ghana National Mosque (Kawukudi), Kanda, Accra (opened 2021, Ottoman style).

References (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Ghana National Mosque 2.jpg" (daSupremo,
CC BY-SA 4.0: the hall, a minaret and the arcades), "Architecture National Mosque Kanda, Accra Ghana.jpg" (Warmglow,
CC BY-SA 4.0: the courtyard arcades); the satellite
for the plan and the domes (look only). Sandstone walls with paired arched windows behind lattice, arches in striped
beige and red-brown voussoirs, lead-grey domes: a central dome on four half-domes over the prayer hall with smaller
domes round it, four pencil minarets with two balconies at the hall's corners, and a courtyard on the west ringed by
arcades on marble columns, every bay under its own small dome, a fountain in the middle. Outline from OSM
(blender/sites/national-mosque.json): relation/13161605, the courtyard its inner ring; the plan's axes run along the
qibla (bearing 69) and across it (bearing 339).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("national-mosque")

STONE = A.op("stone", "#d9c8a6", rough=0.75, wear=0.3)
STONE_DARK = A.op("stone", "#c8b48e", rough=0.8, wear=0.35)
RED = A.op("stone", "#9c4a35", rough=0.75, wear=0.3)
MARBLE = A.op("stone", "#ece7dc", rough=0.4, wear=0.15)
LEAD = A.op("metal", "#8f979c", rough=0.5, metal=0.6, wear=0.3)
GOLD = A.op("metal", "#c9a240", rough=0.3, metal=0.9)
PAVING = A.op("stone", "#d8d2c6", rough=0.7, wear=0.3)
LATTICE = A.op("render", "#3a3732", rough=0.6)
GLASS = A.gl("#2c3238", 0.35)

# the plan's frame: u along the qibla (bearing 69), v across (bearing 339)
U_ = (math.sin(math.radians(69)), math.cos(math.radians(69)))
V_ = (math.sin(math.radians(339)), math.cos(math.radians(339)))
XY = lambda u, v: (U_[0] * u + V_[0] * v, U_[1] * u + V_[1] * v)


def rect(u0, u1, v0, v1):
    return A.ccw([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)])


b = A.Builder("mosque")
g = A.Builder("mosque_glass")


def dome(cu, cv, z, r, mat, seg=24, rings=8, a0=0.0, a1=2 * math.pi, rise=1.0):
    """A dome (or a part of one, between plan angles a0 and a1) of radius r springing at height z; rise scales its
    height (1 = hemisphere)."""
    pts = []
    for i in range(rings + 1):
        phi = (math.pi / 2) * i / rings
        rr, zz = r * math.cos(phi), z + r * rise * math.sin(phi)
        ring = []
        for k in range(seg + 1):
            t = a0 + (a1 - a0) * k / seg
            x, y = XY(cu + rr * math.cos(t), cv + rr * math.sin(t))
            ring.append((x, y, zz))
        pts.append(ring)
    for i in range(rings):
        for k in range(seg):
            b.quad(pts[i][k], pts[i][k + 1], pts[i + 1][k + 1], pts[i + 1][k], mat)
    return z + r * rise


def finial(cu, cv, z, h=2.4):
    x, y = XY(cu, cv)
    b.lathe(x, y, [(0.0, z, GOLD), (0.25, z, GOLD), (0.18, z + h * 0.3, GOLD), (0.35, z + h * 0.45, GOLD), (0.18, z + h * 0.6, GOLD),
                   (0.08, z + h * 0.85, GOLD), (0.0, z + h, GOLD)], seg=10)


def drum(cu, cv, z0, z1, r, mat, seg=24, windows=0):
    ring0 = [(*XY(cu + r * math.cos(2 * math.pi * k / seg), cv + r * math.sin(2 * math.pi * k / seg)), z0) for k in range(seg)]
    ring1 = [(p[0], p[1], z1) for p in ring0]
    b.loft([ring0, ring1], mat)
    for k in range(windows):
        t = 2 * math.pi * (k + 0.5) / windows
        ou, ov = cu + (r + 0.05) * math.cos(t), cv + (r + 0.05) * math.sin(t)
        tu, tv = -math.sin(t), math.cos(t)
        w, h = 0.55, (z1 - z0) * 0.55
        zc = z0 + (z1 - z0) * 0.2
        quad = [(*XY(ou - tu * w, ov - tv * w), zc), (*XY(ou + tu * w, ov + tv * w), zc), (*XY(ou + tu * w, ov + tv * w), zc + h), (*XY(ou - tu * w, ov - tv * w), zc + h)]
        g.face(quad, GLASS)


def arched_windows(u0, v0, u1, v1, z, w, h, n, out=0.04):
    """n arched windows along the wall from (u0, v0) to (u1, v1), facing outward (right of travel), sill at z."""
    du, dv = u1 - u0, v1 - v0
    L = math.hypot(du, dv)
    tu, tv = du / L, dv / L
    nu, nv = tv, -tu
    for k in range(n):
        s = (k + 0.5) * L / n
        cu, cv = u0 + tu * s + nu * out, v0 + tv * s + nv * out
        pts = [(cu - tu * w / 2, cv - tv * w / 2, z), (cu + tu * w / 2, cv + tv * w / 2, z), (cu + tu * w / 2, cv + tv * w / 2, z + h - w / 2)]
        for j in range(1, 8):
            a = math.pi * j / 8
            pts.append((cu + tu * (w / 2) * math.cos(a), cv + tv * (w / 2) * math.cos(a), z + h - w / 2 + (w / 2) * math.sin(a)))
        pts.append((cu - tu * w / 2, cv - tv * w / 2, z + h - w / 2))
        b.face([(*XY(p[0], p[1]), p[2]) for p in pts], LATTICE)
        # the striped arch round it
        for j in range(9):
            a0, a1 = math.pi * j / 9, math.pi * (j + 1) / 9
            ro, ri = w / 2 + 0.35, w / 2 + 0.02
            P = lambda r, a: (*XY(cu + nu * 0.02 + tu * r * math.cos(a), cv + nv * 0.02 + tv * r * math.cos(a)), z + h - w / 2 + r * math.sin(a))
            b.face([P(ri, a0), P(ri, a1), P(ro, a1), P(ro, a0)][::-1], RED if j % 2 else STONE)


# ------------------------------------------------------------------------------------------------ prayer hall
HU0, HU1, HV0, HV1 = -12.1, 29.3, -25.8, 26.0
HW = 15.0                                            # the hall's walls
b.prism(rect(HU0, HU1, HV0, HV1), -0.6, HW, STONE)
b.polygon(rect(HU0, HU1, HV0, HV1), HW, STONE_DARK)
b.prism(rect(HU0 - 0.3, HU1 + 0.3, HV0 - 0.3, HV1 + 0.3), HW - 0.9, HW - 0.3, STONE_DARK)        # cornice
# side porticos and the mihrab projection on the qibla wall
for u0, u1, v0, v1, h in ((-12.1, 3.3, -27.7, -25.8, 9.0), (24.4, 34.0, -27.8, -25.8, 9.0), (-12.2, 2.2, 26.0, 27.5, 9.0),
                          (22.8, 34.0, 26.0, 28.3, 9.0), (29.3, 34.0, -13.8, 13.9, 11.0), (29.3, 38.5, -7.4, 8.3, 12.5)):
    b.prism(rect(u0, u1, v0, v1), -0.6, h, STONE)
    b.polygon(rect(u0, u1, v0, v1), h, STONE_DARK)
# two tiers of arched windows on the long walls, one on the qibla wall
for z, h in ((1.6, 4.2), (7.4, 4.6)):
    arched_windows(HU0, HV0, HU1, HV0, z, 1.5, h, 9)                  # south-south-east wall
    arched_windows(HU1, HV1, HU0, HV1, z, 1.5, h, 9)                  # north-north-west wall
arched_windows(HU0, HV1, HU0, HV0, 7.4, 1.5, 4.6, 7)
# the domes: central dome on a drum of windows, four half-domes, four corner domes, small domes along the side galleries
CU, CV = (HU0 + HU1) / 2, (HV0 + HV1) / 2
R = 11.0
drum(CU, CV, HW, HW + 4.0, R, STONE, seg=32, windows=20)
top = dome(CU, CV, HW + 4.0, R, LEAD, seg=32, rings=10, rise=0.92)
finial(CU, CV, top, 3.2)
for ang in (0.0, math.pi / 2, math.pi, 1.5 * math.pi):
    hu, hv = CU + math.cos(ang) * R, CV + math.sin(ang) * R
    dome(hu, hv, HW, R * 0.62, LEAD, seg=16, rings=6, a0=ang - math.pi / 2, a1=ang + math.pi / 2, rise=1.0)
for su in (-1, 1):
    for sv in (-1, 1):
        du, dv = CU + su * 14.5, CV + sv * 16.5
        drum(du, dv, HW, HW + 1.6, 4.2, STONE, seg=16, windows=8)
        t2 = dome(du, dv, HW + 1.6, 4.2, LEAD, seg=16, rings=6)
        finial(du, dv, t2, 1.4)
for k in range(5):
    u = HU0 + 4.5 + k * (HU1 - HU0 - 9.0) / 4
    for v in (HV0 + 3.2, HV1 - 3.2):
        if abs(u - CU) < 9:
            continue
        t3 = dome(u, v, HW, 2.6, LEAD, seg=12, rings=5)
        finial(u, v, t3, 0.9)
dome(33.5, 0.4, 12.5, 4.0, LEAD, seg=12, rings=5, a0=-math.pi / 2, a1=math.pi / 2)                      # over the mihrab

# ------------------------------------------------------------------------------------------------ the courtyard
CU0, CU1, CV0, CV1 = -45.7, HU0, -24.1, 26.2          # the courtyard block
IU0, IU1, IV0, IV1 = -38.9, -18.9, -18.1, 20.2        # the open court
ZA = 8.2                                              # the arcades' roof
outer = rect(CU0, CU1, CV0, CV1)
court = rect(IU0, IU1, IV0, IV1)
b.prism(outer, -0.6, ZA, STONE)
b.polygon_holes(outer, [court[::-1]], ZA, STONE_DARK)
b.prism(rect(-47.6, CU0, -2.8, 5.4), -0.6, 11.5, STONE)                                             # the west portal
b.polygon(rect(-47.6, CU0, -2.8, 5.4), 11.5, STONE_DARK)
arched_windows(CU0, CV1, CU0, CV0, 2.0, 1.4, 3.8, 8)
arched_windows(CU1, CV1, CU0, CV1, 2.0, 1.4, 3.8, 6)
arched_windows(CU0, CV0, CU1, CV0, 2.0, 1.4, 3.8, 6)
# the court: paving, the arcade on marble columns all round, striped arches, a small dome over every bay, the fountain
pv = A.Builder("drape_court")
pv.polygon(court, 0.05, PAVING)
pv.done()
for (ua, va), (ub, vb) in zip(
        [(IU0, IV0), (IU1, IV0), (IU1, IV1), (IU0, IV1)], [(IU1, IV0), (IU1, IV1), (IU0, IV1), (IU0, IV0)]):
    L = math.hypot(ub - ua, vb - va)
    n = max(3, round(L / 5.0))
    tu, tv = (ub - ua) / L, (vb - va) / L
    nu, nv = tv, -tu                               # out of the court, over the arcade
    for k in range(n + 1):
        s = k * L / n
        cu, cv = ua + tu * s, va + tv * s
        x, y = XY(cu, cv)
        b.lathe(x, y, [(0.0, 0.0, MARBLE), (0.38, 0.0, MARBLE), (0.3, 0.3, MARBLE), (0.27, 4.4, MARBLE), (0.42, 4.9, MARBLE), (0.0, 4.9, MARBLE)], seg=10)
    for k in range(n):
        s0, s1 = k * L / n, (k + 1) * L / n
        for j in range(10):
            a0, a1 = math.pi * j / 10, math.pi * (j + 1) / 10
            mid = (s0 + s1) / 2
            rr = (s1 - s0) / 2
            P = lambda a, r, z0: (*XY(ua + tu * (mid - r * math.cos(a)), va + tv * (mid - r * math.cos(a))), z0 + r * math.sin(a))
            b.face([P(a0, rr - 0.25, 4.9), P(a1, rr - 0.25, 4.9), P(a1, rr + 0.15, 4.9), P(a0, rr + 0.15, 4.9)], RED if j % 2 else STONE)
        # the spandrel wall above the arch up to the roof, and the bay's dome
        b.quad((*XY(ua + tu * s0, va + tv * s0), 4.9 + (s1 - s0) / 2), (*XY(ua + tu * s1, va + tv * s1), 4.9 + (s1 - s0) / 2),
               (*XY(ua + tu * s1, va + tv * s1), ZA), (*XY(ua + tu * s0, va + tv * s0), ZA), STONE)
        mu, mv = ua + tu * (s0 + s1) / 2 + nu * 3.2, va + tv * (s0 + s1) / 2 + nv * 3.2
        t4 = dome(mu, mv, ZA, 2.2, LEAD, seg=12, rings=5)
        finial(mu, mv, t4, 0.8)
fx, fy = XY((IU0 + IU1) / 2, (IV0 + IV1) / 2)
b.lathe(fx, fy, [(0.0, 0.0, MARBLE), (3.2, 0.0, MARBLE), (3.2, 0.9, MARBLE), (2.6, 1.0, MARBLE), (2.6, 3.4, MARBLE), (3.0, 3.6, MARBLE),
                 (1.5, 4.8, LEAD), (0.0, 5.6, LEAD)], seg=12)

# ------------------------------------------------------------------------------------------------ minarets
M_TOP = 55.0
for mu, mv in ((HU0 - 1.5, HV0 - 3.5), (HU0 - 1.5, HV1 + 3.5), (HU1 + 1.0, HV0 - 3.0), (HU1 + 1.0, HV1 + 3.0)):
    x, y = XY(mu, mv)
    b.box(x - 2.4, y - 2.4, -0.6, x + 2.4, y + 2.4, HW + 1.0, STONE)
    prof = [(0.0, HW + 1.0, STONE), (2.2, HW + 1.0, STONE), (2.0, HW + 3.0, STONE), (1.75, 30.0, STONE),
            (2.6, 30.4, STONE_DARK), (2.6, 31.4, STONE), (1.7, 31.6, STONE), (1.6, 43.0, STONE),
            (2.4, 43.4, STONE_DARK), (2.4, 44.4, STONE), (1.45, 44.6, STONE), (1.4, M_TOP - 7.0, STONE),
            (1.5, M_TOP - 6.8, LEAD), (0.0, M_TOP, LEAD)]
    b.lathe(x, y, prof, seg=12)
    b.lathe(x, y, [(0.0, M_TOP, GOLD), (0.12, M_TOP, GOLD), (0.25, M_TOP + 0.8, GOLD), (0.1, M_TOP + 1.6, GOLD), (0.0, M_TOP + 2.6, GOLD)], seg=8)
b.done()
g.done()
A.export("national-mosque")
