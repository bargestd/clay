"""Jubilee House (Flagstaff House), the seat of the Presidency, and its compound, Independence Avenue, Accra (2008).

References (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "The 'Seat of Government and Presidential
Complex' of the Republic of Ghana ... .jpg" (Ministry of External Affairs of India: the front from the forecourt),
"Golden Jubilee House.jpg" (Jessica Gardner, CC BY 2.0), "The Golden Jubilee House.jpg" (James Cridland, CC BY 2.0),
"Jubilee House.jpg" (Amuzujoe, CC BY-SA 4.0); Bing aerial imagery (Maxar) for the compound's layout, look only (Google's
satellite is blacked out over the compound); OSM for the outline, the ring road, its roundabouts and the lawns.

The building, on the Golden Stool (and the user's photos of 9 Oct 2026: the front from the gate, the front at the
entrance, a corner from the side, an aerial from behind):
- four towers at the corners of a square under one roof. Each sweeps out on its two outer faces in a concave curve,
  the sides about 14 m at the podium and the fronts and backs about 7 m, clad in a golden lattice: cream ribs every 1.6 m on the face as it is at the top
  and a fan of ribs in the sweep, slim golden members and rails between them. The faces towards the slots between the
  towers are maroon and straight;
- the slot at the front is wide: two boxes of glass one above the other with a dark band between them, the terrace
  open above under an arch. The slots at the sides and back are narrow, glazed deep inside;
- a podium of mint-green panels with a white band at the top, the towers' sweeps landing on it; the entrance under a
  white cantilevered canopy on four columns banded in brown;
- a white space-frame roof with translucent panels floating over all four towers on slim columns, its ends sweeping
  up, a flag;
- the office wings either side (the OSM outline beyond the podium): two storeys over grass berms, maroon walls between
  cream columns, a band of windows, a cream fascia, mint-green roofs floating out over them round light wells.
The compound: the parade forecourt in beige paving with a red band from the building to the gate; formal lawns either
side with rows of trees and small pavilions at the path crossings; the dual-carriageway ring road with roundabouts at
the four corners; the front wall on Independence Avenue (a white plinth wall, black steel railings with panels, white
piers) with the main gate (two pier blocks with dark emblem panels and lanterns, sliding gates), the gatehouse with its
leaning cream frame, and rows of flags behind the wall.
The plan's axes run along the building (bearing 29) and towards Independence Avenue (bearing 119).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("jubilee-house")

GOLD = A.op("metal", "#dcbb78", rough=0.35, metal=0.7, wear=0.1)
SCREEN = A.op("metal", "#c2a06a", rough=0.5, metal=0.45)
RIB = A.op("acp", "#efe7d4", rough=0.4, metal=0.3)
MAROON = A.op("stone", "#7a2f2a", rough=0.5, wear=0.15)
MAROON_W = A.op("render", "#8a3a30", rough=0.7, wear=0.2)
MINT = A.op("acp", "#a3d6c3", rough=0.4, metal=0.2)
MINT_JOINT = A.op("acp", "#8cc2ae", rough=0.45, metal=0.2)
CREAM = A.op("render", "#e9d89c", rough=0.6, wear=0.2)
BAND = A.op("render", "#6e3b2b", rough=0.6)
WHITE = A.op("acp", "#f4f3ef", rough=0.4, metal=0.3)
WALL = A.op("render", "#f2f0ea", rough=0.75, wear=0.25)
ROOF_MINT = A.op("render", "#8fc1a6", rough=0.7, wear=0.3)
MULL = A.op("metal", "#6a7074", rough=0.4, metal=0.7)
STEEL = A.op("metal", "#1d2023", rough=0.45, metal=0.7)
PANEL = A.op("metal", "#2a2c2e", rough=0.5, metal=0.4)
STONE = A.op("stone", "#a39b8c", rough=0.8, wear=0.3)
PAVING = A.op("stone", "#d9ccb2", rough=0.8, wear=0.3)
RED_PAVING = A.op("stone", "#b45a4a", rough=0.8, wear=0.3)
PATH = A.op("stone", "#cbbf9f", rough=0.85, wear=0.35)
LAWN = A.op("lawn", "#4d7a35", rough=0.95, wear=0.1)     # the grass shader's look, and the blades on High and Ultra
TREE = A.op("render", "#2f5a2a", rough=0.95)
TRUNK = A.op("render", "#5a4636", rough=0.9)
ASPHALT = A.op("concrete", "#3d3f42", rough=0.9, wear=0.3)
KERB = A.op("concrete", "#e2e0d8", rough=0.8)
FLAG_R = A.op("render", "#c8102e", rough=0.8)
FLAG_Y = A.op("render", "#fcd116", rough=0.8)
FLAG_G = A.op("render", "#006b3f", rough=0.8)
STAR = A.op("render", "#111111", rough=0.8)
WIN_GLASS = A.gl("#9fb3b8", 0.4)
GLASS = A.gl("#4c6f80", 0.55, rooms=True)
DARK_GLASS = A.gl("#25313a", 0.5)
PANES = A.gl("#e6eef0", 0.2)
ROOF_PANE = A.op("acp", "#dfe3df", rough=0.55, metal=0.1)

U_ = (math.sin(math.radians(29)), math.cos(math.radians(29)))
V_ = (math.sin(math.radians(119)), math.cos(math.radians(119)))
XY = lambda u, v: (U_[0] * u + V_[0] * v, U_[1] * u + V_[1] * v)
P3 = lambda u, v, z: (*XY(u, v), z)


def rect(u0, u1, v0, v1):
    return A.ccw([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)])



# ================================================================================================ the plan
def to_uv(p):
    return (p[0] * U_[0] + p[1] * U_[1], p[0] * V_[0] + p[1] * V_[1])


def clip(poly, keep):
    """Sutherland-Hodgman: the part of a (u, v) polygon where keep(u) >= 0."""
    out = []
    for i in range(len(poly)):
        a, c = poly[i], poly[(i + 1) % len(poly)]
        ka, kc = keep(a[0]), keep(c[0])
        if ka >= 0:
            out.append(a)
        if (ka >= 0) != (kc >= 0):
            t = ka / (ka - kc)
            out.append((a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t))
    return out


# The four towers at the top (u0, u1, v0, v1) and their outer faces, which sweep out; the faces towards the slots
# between them are maroon and straight. The slot at the front is wide (the entrance, with stacked glass), the slots at
# the sides and back narrow. The bases of the sweeps reach the podium's edges (the OSM outline).
PL = 7.0                    # the podium of mint panels the towers stand on
H = 30.0                    # the top of the lattice
FU, FV = 14.0, 7.0          # how far the outer side faces and the fronts and backs sweep out at the podium
TOWERS = (((-19.0, -5.5, 10.5, 25.5), ("u-", "v+")),
          ((5.5, 19.0, 10.5, 25.5), ("u+", "v+")),
          ((-19.0, -3.0, -13.0, 6.0), ("u-", "v-")),
          ((3.0, 19.0, -13.0, 6.0), ("u+", "v-")))
FACES = (("v-", (0.0, -1.0)), ("u+", (1.0, 0.0)), ("v+", (0.0, 1.0)), ("u-", (-1.0, 0.0)))
NZ = 26
ZS = [PL + (H - PL) * (k / NZ) ** 0.85 for k in range(NZ + 1)]       # closer together low down, where the sweep bends
CU = 33.5                                                            # the podium's half width; the wings beyond it


def sweep(z):
    return max(0.0, (H - z) / (H - PL)) ** 1.6


def section(tw, z):
    (u0, u1, v0, v1), outer = tw
    fu, fv = FU * sweep(z), FV * sweep(z)
    return (u0 - fu if "u-" in outer else u0, u1 + fu if "u+" in outer else u1,
            v0 - fv if "v-" in outer else v0, v1 + fv if "v+" in outer else v1)


def corners(s):
    u0, u1, v0, v1 = s
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def strip(p0, p1, tu, tv, w, mat, bld=None):
    """A flat ribbon from p0 to p1 (3D), w either side along the plan direction (tu, tv) in (u, v)."""
    bld = bld or b
    ox, oy = tu * w * U_[0] + tv * w * V_[0], tu * w * U_[1] + tv * w * V_[1]
    bld.quad((p0[0] - ox, p0[1] - oy, p0[2]), (p0[0] + ox, p0[1] + oy, p0[2]), (p1[0] + ox, p1[1] + oy, p1[2]), (p1[0] - ox, p1[1] - oy, p1[2]), mat)


def rail(p0, p1, h, mat, bld=None):
    """A horizontal band h high centred on the line p0-p1 (3D)."""
    (bld or b).quad((p0[0], p0[1], p0[2] - h / 2), (p1[0], p1[1], p1[2] - h / 2), (p1[0], p1[1], p1[2] + h / 2), (p0[0], p0[1], p0[2] + h / 2), mat)


b = A.Builder("jubilee_house")
g = A.Builder("jubilee_house_glass")
gr = A.Builder("drape_jubilee_ground")
yard = A.Builder("drape_jubilee_yard")
berms = A.Builder("jubilee_berms")

# ================================================================================================ the wings
# The OSM outline beyond the podium: two storeys over grass berms, maroon walls between cream columns, a band of
# windows, a cream fascia and a mint-green roof floating out over it; light wells (the outline's outer holes).
ring = A.outline(S, "r7892588")
holes_all = [[tuple(p) for p in h] for h in next(f for f in S["features"] if f["id"] == "r7892588")["rings"][0]["holes"]]
ring_uv = [to_uv(p) for p in ring]
WZ = 7.0
for side in (-1, 1):
    wing = A.ccw([XY(u, v) for u, v in clip(ring_uv, lambda u: side * u - CU)])
    holes = [A.ccw(h)[::-1] for h in holes_all
             if side * sum(to_uv(p)[0] for p in h) / len(h) > 37.0]
    b.prism(wing, -0.6, WZ, MAROON_W)
    for h in holes:
        b.prism(h, 0.0, WZ + 0.5, WALL)
    n = len(wing)
    berm = []
    for i in range(n):
        p0, p1 = wing[i], wing[(i + 1) % n]
        fr, l = A.frame_of(p0, p1)
        if abs(abs(to_uv(p0)[0]) - CU) < 0.05 and abs(abs(to_uv(p1)[0]) - CU) < 0.05:
            berm.append(False)
            continue                                         # the cut against the podium
        berm.append(l >= 8.0)
        nc = max(1, int(l / 4.2))
        for k in range(nc + 1):                              # cream columns
            s = k * l / nc
            b.obox(fr, max(0.0, s - 0.3), min(l, s + 0.3), 0.0, 0.35, -0.6, WZ, CREAM)
        for k in range(nc):                                  # a window in each bay, white frames
            s0, s1 = k * l / nc + 0.7, (k + 1) * l / nc - 0.7
            if s1 - s0 > 0.8:
                g.obox(fr, s0, s1, 0.0, 0.05, 3.0, 5.4, WIN_GLASS)
                b.obox(fr, s0 - 0.1, s1 + 0.1, 0.0, 0.12, 2.85, 3.0, WHITE)
                b.obox(fr, s0 - 0.1, s1 + 0.1, 0.0, 0.12, 5.4, 5.55, WHITE)
                b.obox(fr, (s0 + s1) / 2 - 0.05, (s0 + s1) / 2 + 0.05, 0.0, 0.1, 3.0, 5.4, WHITE)
        b.obox(fr, -0.2, l + 0.2, 0.0, 0.45, 5.9, WZ, CREAM)                     # the fascia
    roof = A.offset_ring(wing, 1.3)
    b.prism(roof, WZ, WZ + 0.5, CREAM)
    b.polygon_holes(roof, holes, WZ + 0.5, ROOF_MINT)
    b.polygon_holes(roof, holes, WZ, WHITE)
    # the berms: grass sloping from under the windows to the ground 5 m out, fanned round convex corners
    BZ, BW = 2.6, 5.0
    for i in range(n):
        if not berm[i]:
            continue
        p0, p1 = wing[i], wing[(i + 1) % n]
        (o, t, nn), l = A.frame_of(p0, p1)
        q = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
        berms.quad(q(0, 0.4, BZ), q(l, 0.4, BZ), q(l, BW, -0.5), q(0, BW, -0.5), LAWN)
        berms.face([q(0, 0.4, BZ), q(0, BW, -0.5), q(0, 0.4, -0.5)], LAWN)
        berms.face([q(l, 0.4, BZ), q(l, 0.4, -0.5), q(l, BW, -0.5)], LAWN)
        j = (i + 1) % n
        if berm[j]:
            p2 = wing[(j + 1) % n]
            (_, t2, n2), _ = A.frame_of(p1, p2)
            if t[0] * t2[1] - t[1] * t2[0] < 0:              # a convex corner (the ring turns right... clockwise)
                a0 = math.atan2(nn[1], nn[0])
                a1 = math.atan2(n2[1], n2[0])
                da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
                pts = [(p1[0] + BW * math.cos(a0 + da * k / 4), p1[1] + BW * math.sin(a0 + da * k / 4), -0.5) for k in range(5)]
                for k in range(4):
                    berms.face([(p1[0], p1[1], BZ), pts[k], pts[k + 1]], LAWN)

# ================================================================================================ the podium
pod = rect(-CU, CU, -27.5, 40.0)
b.prism(pod, -0.6, PL, MINT)
b.polygon(pod, PL, PAVING)
for i in range(4):
    fr, l = A.frame_of(pod[i], pod[(i + 1) % 4])
    nk = int(l / 1.8)
    for k in range(nk + 1):                                  # the panel joints
        s = k * l / nk
        b.obox(fr, s - 0.03, s + 0.03, 0.0, 0.04, -0.6, PL - 0.5, MINT_JOINT)
    b.obox(fr, 0.0, l, 0.0, 0.12, PL - 0.5, PL, WHITE)       # the white band the lattice starts from
# the entrance under the canopy: a recess of dark glass with white frames
efr = (XY(-6.5, 40.0), U_, V_)
g.obox(efr, 0.0, 13.0, 0.0, 0.06, 0.0, 4.6, DARK_GLASS)
for k in range(7):
    b.obox(efr, k * 13.0 / 6 - 0.08, k * 13.0 / 6 + 0.08, 0.0, 0.14, 0.0, 4.6, WHITE)
b.obox(efr, -0.2, 13.2, 0.0, 0.16, 2.9, 3.05, WHITE)
# the canopy: a white slab with a tapered edge on four columns banded in brown
b.prism(rect(-12.5, 12.5, 40.0, 50.5), 7.4, 8.1, WHITE, WHITE, bottom=True)
b.prism(rect(-13.2, 13.2, 49.6, 51.2), 7.2, 8.2, WHITE, WHITE, bottom=True)
for cu, cv, r in ((-7.6, 48.6, 0.55), (7.6, 48.6, 0.55), (-3.8, 43.5, 0.45), (3.8, 43.5, 0.45)):
    x, y = XY(cu, cv)
    prof = [(r, 0.0, WHITE), (r, 1.2, BAND), (r, 1.6, WHITE), (r, 3.2, BAND), (r, 3.6, WHITE), (r, 7.4, WHITE), (0.0, 7.4, WHITE)]
    b.lathe(x, y, [(0.0, 0.0, WHITE)] + prof, seg=14)

# at the back: a white porte-cochere over the drive on slim columns, glazed roofs sloping up from it to the podium
b.prism(rect(-13.0, 13.0, -45.0, -33.0), 5.4, 6.1, WHITE, WHITE, bottom=True)
for cu in (-11.5, -4.0, 4.0, 11.5):
    x, y = XY(cu, -43.5)
    b.lathe(x, y, [(0.0, 0.0, WHITE), (0.3, 0.0, WHITE), (0.3, 5.4, WHITE), (0.0, 5.4, WHITE)], seg=10)
for ua, ub in ((-12.0, -1.0), (1.0, 12.0)):
    g.quad(P3(ua, -33.0, 6.1), P3(ub, -33.0, 6.1), P3(ub, -27.5, PL), P3(ua, -27.5, PL), PANES)
    for q in range(6):
        uq = ua + (ub - ua) * q / 5
        strip(P3(uq, -33.0, 6.15), P3(uq, -27.5, PL + 0.05), 1.0, 0.0, 0.08, WHITE)

# ================================================================================================ the towers
for tw in TOWERS:
    outer = tw[1]
    secs = [corners(section(tw, z)) for z in ZS]
    for k, (name, nrm) in enumerate(FACES):
        i, j = k, (k + 1) % 4
        mat = SCREEN if name in outer else MAROON
        for m in range(NZ):
            a0, b0, a1, b1 = secs[m][i], secs[m][j], secs[m + 1][i], secs[m + 1][j]
            b.quad(P3(*a0, ZS[m]), P3(*b0, ZS[m]), P3(*b1, ZS[m + 1]), P3(*a1, ZS[m + 1]), mat)
        if name not in outer:
            continue
        # the lattice: ribs every 1.6 m across the face as it is at the top, and in the sweep a fan of ribs from the
        # top of the corner; between them slim golden members, and golden rails every 1.2 m up
        hip_at_start = FACES[k - 1][0] in outer
        A_i, B_i = (j, i) if hip_at_start else (i, j)
        top = secs[-1]
        W = math.dist(top[A_i], top[B_i])
        td = ((top[B_i][0] - top[A_i][0]) / W, (top[B_i][1] - top[A_i][1]) / W)
        F = FU if name[0] == "v" else FV                     # the face grows by the other outer face's sweep
        flare = lambda z: F * sweep(z)
        nW = max(2, round(W / 1.6))
        nF = max(2, round(F / 1.6))
        pos = [W * q / nW for q in range(nW + 1)]
        ribs = [(lambda z, s=s: s) for s in pos] + [(lambda z, mm=mm: W + flare(z) * mm / nF) for mm in range(1, nF + 1)]
        mids = [(lambda z, s=s: s + W / nW / 2) for s in pos[:-1]] + \
               [(lambda z, mm=mm: W + flare(z) * (mm - 0.5) / nF) for mm in range(1, nF + 1)]

        def at(z, s, off):
            sc = corners(section(tw, z))
            a = sc[A_i]
            return P3(a[0] + td[0] * s + nrm[0] * off, a[1] + td[1] * s + nrm[1] * off, z)

        for q, fs in enumerate(ribs):
            w = 0.24 if q == len(ribs) - 1 else 0.11
            for m in range(NZ):
                strip(at(ZS[m], fs(ZS[m]), 0.32), at(ZS[m + 1], fs(ZS[m + 1]), 0.32), td[0], td[1], w, RIB)
        for fs in mids:
            for m in range(NZ):
                strip(at(ZS[m], fs(ZS[m]), 0.16), at(ZS[m + 1], fs(ZS[m + 1]), 0.16), td[0], td[1], 0.045, GOLD)
        z = PL + 0.6
        while z < H - 0.3:
            rail(at(z, 0.0, 0.22), at(z, W + flare(z), 0.22), 0.09, GOLD)
            z += 1.2
    # the cap at the top
    top = corners(section(tw, H))
    b.prism(A.ccw([XY(*p) for p in top]), H, H + 0.8, RIB, WHITE)

# ================================================================================================ between the towers
# the front slot: two boxes of glass one above the other, a dark band between them, the terrace open above with an arch
def glass_wall(fr, l, z0, z1, mod, floor):
    g.obox(fr, 0.0, l, -0.05, 0.0, z0, z1, GLASS)
    nk = max(1, round(l / mod))
    for k in range(nk + 1):
        s = k * l / nk
        b.obox(fr, s - 0.06, s + 0.06, 0.0, 0.14, z0, z1, MULL)
    z = z0
    while z <= z1 + 0.01:
        b.obox(fr, 0.0, l, 0.0, 0.16, z - 0.07, z + 0.07, MULL)
        z += floor


g.prism(rect(-5.5, 5.5, 6.0, 22.0), PL, 27.0, DARK_GLASS)
g.prism(rect(-16.0, 16.0, 6.0, 10.5), PL, 27.0, DARK_GLASS)
g.prism(rect(-3.0, 3.0, -10.0, 6.0), PL, 27.0, DARK_GLASS)
ffr = (XY(-5.5, 22.0), U_, V_)
glass_wall(ffr, 11.0, PL, 16.4, 1.83, 3.1)
glass_wall(ffr, 11.0, 17.4, 27.0, 1.83, 3.2)
for z0 in (16.4, 17.25):
    b.obox(ffr, 0.0, 11.0, -0.3, 0.35, z0, z0 + 0.15, WHITE, skip_bottom=False)
b.polygon(rect(-5.5, 5.5, 6.0, 25.5), 27.0, PAVING)
g.obox(ffr, 0.0, 11.0, 3.4, 3.46, 27.0, 28.1, PANES)
b.obox(ffr, 0.0, 11.0, 3.3, 3.5, 28.1, 28.2, WHITE)
arch = [P3(-5.4 * math.cos(math.pi * k / 16), 24.8, 28.0 + 3.0 * math.sin(math.pi * k / 16)) for k in range(17)]
b.sweep(arch, [(-0.18, -0.2), (0.18, -0.2), (0.18, 0.2), (-0.18, 0.2)], WHITE, side_axis=(V_[0], V_[1], 0.0))
# the slots at the sides and the back: glass set deep between the maroon faces
for sgn in (-1, 1):
    o = XY(sgn * 16.0, 6.0)
    glass_wall((o, (V_[0], V_[1]), (sgn * U_[0], sgn * U_[1])), 4.5, PL, 27.0, 1.5, 3.2)
glass_wall((XY(-3.0, -10.0), U_, (-V_[0], -V_[1])), 6.0, PL, 27.0, 1.5, 3.2)

# ================================================================================================ the space-frame roof
# a white frame with translucent panels floating on slim columns over the four towers, its ends sweeping up
RU0, RU1, RV0, RV1 = -24.5, 24.5, -16.5, 29.0
Z0 = H + 3.2
up = lambda u: (max(0.0, abs(u) - 12.0) / (RU1 - 12.0)) ** 2 * 3.5
zr = lambda u: Z0 + up(u)
NU = 28
us = [RU0 + (RU1 - RU0) * k / NU for k in range(NU + 1)]
D = 1.6                                                      # depth of the space frame
BAND_W = 2.6                                                 # the solid white band round the edge
for k in range(NU):
    u0, u1 = us[k], us[k + 1]
    edge = u1 <= RU0 + BAND_W + 0.01 or u0 >= RU1 - BAND_W - 0.01
    if edge:
        b.quad(P3(u0, RV0, zr(u0)), P3(u1, RV0, zr(u1)), P3(u1, RV1, zr(u1)), P3(u0, RV1, zr(u0)), WHITE)
    else:
        b.quad(P3(u0, RV0 + BAND_W, zr(u0) + 0.05), P3(u1, RV0 + BAND_W, zr(u1) + 0.05), P3(u1, RV1 - BAND_W, zr(u1) + 0.05), P3(u0, RV1 - BAND_W, zr(u0) + 0.05), ROOF_PANE)
        for va, vb in ((RV0, RV0 + BAND_W), (RV1 - BAND_W, RV1)):
            b.quad(P3(u0, va, zr(u0)), P3(u1, va, zr(u1)), P3(u1, vb, zr(u1)), P3(u0, vb, zr(u0)), WHITE)
    for v in (RV0, RV1):
        b.quad(P3(u0, v, zr(u0) - D), P3(u1, v, zr(u1) - D), P3(u1, v, zr(u1)), P3(u0, v, zr(u0)), WHITE)
        b.quad(P3(u0, v + (BAND_W if v == RV0 else -BAND_W), zr(u0) - D), P3(u1, v + (BAND_W if v == RV0 else -BAND_W), zr(u1) - D),
               P3(u1, v, zr(u1) - D), P3(u0, v, zr(u0) - D), WHITE)
for u in (RU0, RU1):
    b.quad(P3(u, RV0, zr(u) - D), P3(u, RV1, zr(u) - D), P3(u, RV1, zr(u)), P3(u, RV0, zr(u)), WHITE)
# top chords every 3 m both ways (every other one deeper), bottom chords offset half a bay, diagonals between them
CELL = 3.0
vs_top = [RV0 + CELL * k for k in range(int((RV1 - RV0) / CELL) + 1)]
us_top = [RU0 + (RU1 - RU0) * k / round((RU1 - RU0) / CELL) for k in range(round((RU1 - RU0) / CELL) + 1)]
for q, v in enumerate(vs_top):
    for k in range(NU):
        u0, u1 = us[k], us[k + 1]
        strip(P3(u0, v, zr(u0) + 0.06), P3(u1, v, zr(u1) + 0.06), 0.0, 1.0, 0.16 if q % 2 == 0 else 0.08, WHITE)
for q, u in enumerate(us_top):
    strip(P3(u, RV0, zr(u) + 0.06), P3(u, RV1, zr(u) + 0.06), 1.0, 0.0, 0.16 if q % 2 == 0 else 0.08, WHITE)
for v in vs_top[:-1]:
    vb = v + CELL / 2
    for k in range(NU):
        u0, u1 = us[k], us[k + 1]
        strip(P3(u0, vb, zr(u0) - D), P3(u1, vb, zr(u1) - D), 0.0, 1.0, 0.07, WHITE)
    for qi, u in enumerate(us_top[:-1]):
        ub = (u + us_top[qi + 1]) / 2
        for cu, cv in ((u, v), (us_top[qi + 1], v), (u, v + CELL), (us_top[qi + 1], v + CELL)):
            if cv <= RV1 + 0.01:
                p0, p1 = P3(ub, vb, zr(ub) - D), P3(cu, cv, zr(cu))
                b.quad((p0[0] - 0.05, p0[1], p0[2]), (p0[0] + 0.05, p0[1], p0[2]), (p1[0] + 0.05, p1[1], p1[2]), (p1[0] - 0.05, p1[1], p1[2]), WHITE)
# slim columns from the tower tops
for tw in TOWERS:
    u0, u1, v0, v1 = tw[0]
    for u in (u0 + 2.0, u1 - 2.0):
        for v in (v0 + 2.0, v1 - 2.0):
            x, y = XY(u, v)
            b.lathe(x, y, [(0.0, H + 0.8, RIB), (0.28, H + 0.8, RIB), (0.28, zr(u) - D, RIB), (0.0, zr(u) - D, RIB)], seg=10)


def flag(bld, u, v, z0, h, w=3.0, fh=2.0):
    """A flagpole and a flag in three bands with a star, flying along +u."""
    x, y = XY(u, v)
    bld.lathe(x, y, [(0.0, z0, RIB), (0.1, z0, RIB), (0.05, z0 + h, RIB), (0.0, z0 + h + 0.15, RIB)], seg=8)
    zt = z0 + h - 0.2
    for k, mat in enumerate((FLAG_R, FLAG_Y, FLAG_G)):
        za, zb = zt - fh * (k + 1) / 3, zt - fh * k / 3
        bld.quad(P3(u, v, za), P3(u + w, v, za), P3(u + w, v, zb), P3(u, v, zb), mat)
    r0 = fh / 7
    star = []
    for k in range(10):
        r = r0 if k % 2 == 0 else r0 * 0.42
        ang = math.pi / 2 + k * math.pi / 5
        star.append(P3(u + w / 2 + r * math.cos(ang), v + 0.02, zt - fh / 2 + r * math.sin(ang)))
    bld.face(star, STAR)


flag(b, 0.2, 6.25, Z0, 9.0)
b.done()
g.done()

# ================================================================================================ the grounds
def fine(bld, outer, holes, z, mat, maxe=8.0):
    """A ground polygon (with holes) cut into triangles no longer than maxe a side, so that draped over the terrain
    every few metres it follows the ground instead of cutting through it."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    loops = [[Vector((p[0], p[1], 0.0)) for p in outer]] + [[Vector((p[0], p[1], 0.0)) for p in h] for h in holes]
    flat = [v for loop in loops for v in loop]

    def split(a, c, d):
        la, lc, ld = (c - d).length, (d - a).length, (a - c).length
        if max(la, lc, ld) <= maxe:
            if (c - a).cross(d - a).z < 0:
                c, d = d, c
            bld.face([(a.x, a.y, z), (c.x, c.y, z), (d.x, d.y, z)], mat)
        elif la >= lc and la >= ld:
            m = (c + d) / 2
            split(a, c, m)
            split(a, m, d)
        elif lc >= ld:
            m = (d + a) / 2
            split(c, d, m)
            split(c, m, a)
        else:
            m = (a + c) / 2
            split(d, a, m)
            split(d, m, c)

    for tri in tessellate_polygon(loops):
        split(*(flat[i] for i in tri))


def inside(f):
    """Whether an OSM area lies inside the compound's ring road (the fields beyond it are left to the terrain)."""
    pts = [to_uv(p) for p in f["rings"][0]["outer"]]
    cu, cv = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    return abs(cu) < 100.0 and -60.0 < cv < 140.0


# the gardens' paths, then the lawns (OSM landuse=grass), the forecourt with its red band, the court behind
fine(gr, rect(-96.0, 96.0, 28.0, 132.0), [], 0.05, PATH, 12.0)
for f in S["features"]:
    if (f.get("tags") or {}).get("landuse") == "grass" and inside(f):
        for r in f["rings"]:
            fine(gr, A.ccw([tuple(p) for p in r["outer"]]), [], 0.1, LAWN)
fine(gr, rect(-25.3, 27.4, 40.5, 186.0), [], 0.14, PAVING)
for v0, v1 in ((40.5, 127.5), (150.5, 186.0)):              # the red band, broken by the ring road
    fine(gr, rect(-9.0, 9.4, v0, v1), [], 0.24, RED_PAVING)
fine(gr, rect(-30.0, 30.0, -55.0, -28.0), [], 0.14, A.op("stone", "#c9a08c", rough=0.8, wear=0.3))
# the ring road: dual carriageways on all four sides, roundabouts at the corners (OSM service roads)
CW = 7.0


def carriageway(ua, va, ubb, vbb):
    du, dv = ubb - ua, vbb - va
    L = math.hypot(du, dv)
    nu, nv = -dv / L * CW / 2, du / L * CW / 2
    fine(gr, A.ccw([XY(ua + nu, va + nv), XY(ubb + nu, vbb + nv), XY(ubb - nu, vbb - nv), XY(ua - nu, va - nv)]), [], 0.19, ASPHALT)


for (ua, va), (ubb, vbb) in (((-82.0, 131.8), (87.0, 131.8)), ((-82.0, 146.0), (87.0, 146.0)),
                             ((-87.0, -58.4), (83.0, -58.4)), ((-88.0, -67.6), (83.0, -67.6)),
                             ((-94.6, -45.0), (-94.6, 125.0)), ((-105.0, -45.0), (-105.0, 125.0)),
                             ((96.8, -47.0), (96.8, 120.0)), ((106.0, -47.0), (106.0, 120.0))):
    carriageway(ua, va, ubb, vbb)
for cu, cv, r in ((102.2, 135.7, 15.9), (-97.2, 140.5, 15.9), (99.2, -63.7, 17.2), (-102.8, -60.4, 15.9)):
    n = 40
    outer = [XY(cu + (r + 3.8) * math.cos(2 * math.pi * k / n), cv + (r + 3.8) * math.sin(2 * math.pi * k / n)) for k in range(n)]
    inner = [XY(cu + (r - 3.8) * math.cos(2 * math.pi * k / n), cv + (r - 3.8) * math.sin(2 * math.pi * k / n)) for k in range(n)]
    fine(gr, A.ccw(outer), [A.ccw(inner)[::-1]], 0.19, ASPHALT)
    fine(gr, A.ccw(inner), [], 0.22, LAWN)
    kerb_out = [XY(cu + (r - 3.8) * math.cos(2 * math.pi * k / n), cv + (r - 3.8) * math.sin(2 * math.pi * k / n)) for k in range(n + 1)]
    for k in range(n):
        fr, l = A.frame_of(kerb_out[k + 1], kerb_out[k])
        yard.obox(fr, 0.0, l, -0.15, 0.15, -0.4, 0.3, KERB)
gr.done()

# trees in rows on the lawns, small square pavilions where the garden paths cross
PLANTS = []
for f in S["features"]:
    if (f.get("tags") or {}).get("landuse") != "grass":
        continue
    pts = [tuple(p) for p in f["rings"][0]["outer"]]
    uvs = [((p[0] * U_[0] + p[1] * U_[1]), (p[0] * V_[0] + p[1] * V_[1])) for p in pts]
    u0, u1 = min(p[0] for p in uvs), max(p[0] for p in uvs)
    v0, v1 = min(p[1] for p in uvs), max(p[1] for p in uvs)
    if not (-100 < u0 and u1 < 100 and v0 > 25):
        continue                                             # only the forecourt gardens are planted in rows
    u = u0 + 5.0
    while u < u1 - 3.0:
        v = v0 + 5.0
        while v < v1 - 3.0:
            x, y = XY(u, v)
            # (a tree here: the game's own vegetation draws it since 12 Oct 2026, Kobina; it was a lathed crown 3 m
            # in radius and 6.2 m tall in this mesh)
            PLANTS.append(("tree", x, y, 0.68))
            v += 9.5
        u += 9.0
for cu in (-58.0, -25.0, 27.0, 60.0):
    for cv in (102.0,):
        yard.prism(rect(cu - 2.4, cu + 2.4, cv - 2.4, cv + 2.4), 0.0, 3.4, WHITE)
        yard.prism(rect(cu - 3.0, cu + 3.0, cv - 3.0, cv + 3.0), 3.4, 3.8, ROOF_MINT, ROOF_MINT, bottom=True)

# ================================================================================================ the front wall and the gate
WV = 172.0                                                   # the line of the front wall, short of Independence Avenue
GATE = 9.0                                                   # half the gate's opening


def lantern(u, z):
    x, y = XY(u, WV)
    yard.lathe(x, y, [(0.0, z, STEEL), (0.1, z, STEEL), (0.1, z + 0.45, STEEL), (0.28, z + 0.45, PANES), (0.28, z + 1.05, STEEL),
                      (0.38, z + 1.15, STEEL), (0.0, z + 1.45, STEEL)], seg=8)


def pier(u, h=4.2, w=0.45):
    fr = (XY(u, WV), U_, V_)
    yard.obox(fr, -w, w, -w, w, -0.6, h, WHITE)
    yard.obox(fr, -w - 0.1, w + 0.1, -w - 0.1, w + 0.1, h, h + 0.22, WHITE, skip_bottom=False)
    lantern(u, h + 0.22)


def plate(fr, s0, s1, z0, z1, d=0.0):
    """A flat piece of steel in the railing's plane (drawn both sides)."""
    (ox, oy), (tx, ty), (nx, ny) = fr
    P = lambda q, z: (ox + tx * q + nx * d, oy + ty * q + ny * d, z)
    yard.quad(P(s0, z0), P(s1, z0), P(s1, z1), P(s0, z1), STEEL)


def railing(fr, s0, s1, z0, z1):
    """Black steel: rails at the top and bottom, pickets every 0.2 m, a band of key pattern across the middle."""
    for za in (z0, z1 - 0.1):
        yard.obox(fr, s0, s1, -0.04, 0.04, za, za + 0.1, STEEL)
    m = max(2, int((s1 - s0) / 0.2))
    for j in range(m + 1):
        q = s0 + j * (s1 - s0) / m
        plate(fr, q - 0.02, q + 0.02, z0, z1)
    zm = z0 + (z1 - z0) * 0.6
    for za in (zm - 0.4, zm + 0.35):
        plate(fr, s0, s1, za, za + 0.05, 0.03)
    q = s0 + 0.05
    while q + 0.7 < s1:
        plate(fr, q, q + 0.5, zm + 0.15, zm + 0.2, 0.03)
        plate(fr, q + 0.45, q + 0.5, zm - 0.2, zm + 0.2, 0.03)
        plate(fr, q + 0.2, q + 0.7, zm - 0.2, zm - 0.15, 0.03)
        q += 0.7


# the wall: a low white plinth, black railings with posts every 3 m, white piers with lanterns every 24 m, and the
# emblem panels (dark, a golden boss) either side of the gate
for ua, ub in ((-150.0, -GATE - 27.5), (-GATE - 11.5, -GATE - 0.6), (GATE + 0.6, GATE + 11.5), (GATE + 27.5, 150.0)):
    fr = (XY(ua, WV), U_, V_)
    L = ub - ua
    yard.obox(fr, 0.0, L, -0.25, 0.25, -0.6, 0.7, WALL, skip_bottom=False)
    yard.obox(fr, 0.0, L, -0.3, 0.3, 0.7, 0.8, WHITE, skip_bottom=False)
    railing(fr, 0.0, L, 0.8, 3.0)
    for k in range(int(L / 3.0) + 1):
        q = k * L / int(L / 3.0)
        yard.obox(fr, q - 0.06, q + 0.06, -0.06, 0.06, 0.8, 3.1, STEEL, skip_bottom=True)
    n_p = max(1, round(L / 24.0))
    for k in range(n_p + 1):
        pier(ua + k * L / n_p)
for u in (-GATE - 7.5, GATE + 7.5):
    fr = (XY(u, WV), U_, V_)
    yard.obox(fr, -1.0, 1.0, 0.05, 0.12, 1.0, 3.0, PANEL, skip_bottom=False)
    yard.obox(fr, -1.05, 1.05, 0.12, 0.16, 0.95, 3.05, STEEL, skip_bottom=False)
    yard.obox(fr, -0.45, 0.45, 0.12, 0.2, 1.55, 2.45, GOLD, skip_bottom=False)
# the gate: slim piers with lanterns, two sliding leaves closed in the key pattern
for sgn in (-1, 1):
    pier(sgn * (GATE + 0.6), 4.6, 0.55)
    gfr = (XY(min(0.0, sgn * GATE), WV), U_, V_)
    yard.obox(gfr, 0.0, GATE, -0.06, 0.06, 0.0, 0.15, STEEL)
    railing(gfr, 0.0, GATE, 0.15, 2.9)
    for q in (0.0, GATE / 2, GATE):
        yard.obox(gfr, q - 0.07, q + 0.07, -0.07, 0.07, 0.0, 3.0, STEEL)
# the gatehouses either side of the gate: a cream frame whose outer end leans down to the ground, a flat roof running
# out towards the gate, a maroon fascia and base, ribbed stone walls with a door, dark glass on the gate side
GV0, GV1 = WV - 7.5, WV + 0.3
for sgn in (-1, 1):
    U = lambda q: sgn * q                                    # q measured outwards from the gate's axis
    gi, go = GATE + 12.0, GATE + 27.0
    yard.prism(rect(U(go - 4.0), U(gi), GV0, GV1), -0.6, 1.0, MAROON_W)
    yard.prism(rect(U(go - 4.0), U(gi + 6.0), GV0 + 0.3, GV1 - 0.3), 1.0, 4.2, STONE)
    ua, ub = sorted((U(go - 4.0), U(gi + 6.0)))
    for k in range(12):
        yard.obox((XY(ua, GV1 - 0.3), U_, V_), 0.0, ub - ua, 0.0, 0.04, 1.2 + k * 0.25, 1.28 + k * 0.25, WALL)
    ua, ub = sorted((U(go - 7.5), U(go - 9.1)))
    yard.obox((XY(ua, GV1 - 0.3), U_, V_), 0.0, ub - ua, 0.0, 0.08, 1.0, 3.6, BAND)                 # the door
    yard.prism(rect(U(gi + 6.0), U(gi), GV0 + 0.3, GV1 - 0.3), 1.0, 4.2, DARK_GLASS)
    yard.prism(rect(U(go - 4.0), U(gi - 1.0), GV0, GV1), 4.2, 4.8, BAND)
    yard.prism(rect(U(go - 4.0), U(gi - 2.5), GV0 - 0.4, GV1 + 0.4), 4.8, 5.4, CREAM, CREAM, bottom=True)
    for vv in (GV0 - 0.4, GV1 + 0.4):
        yard.face([P3(U(go - 4.0), vv, 5.4), P3(U(go - 4.0), vv, 4.8), P3(U(go - 0.6), vv, -0.6), P3(U(go), vv, -0.6)], CREAM)
    yard.quad(P3(U(go - 4.0), GV0 - 0.4, 5.4), P3(U(go - 4.0), GV1 + 0.4, 5.4), P3(U(go), GV1 + 0.4, -0.6), P3(U(go), GV0 - 0.4, -0.6), CREAM)
    yard.quad(P3(U(go - 4.0), GV0 - 0.4, 4.8), P3(U(go - 4.0), GV1 + 0.4, 4.8), P3(U(go - 0.6), GV1 + 0.4, -0.6), P3(U(go - 0.6), GV0 - 0.4, -0.6), CREAM)
# a row of flagpoles either side of the forecourt behind the wall
for sgn in (-1, 1):
    for k in range(5):
        flag(yard, sgn * (17.0 + 9.0 * k), WV - 12.0, 0.0, 11.0, 2.4, 1.6)
yard.done()
berms.done()
A.write_plants("jubilee-house", S, PLANTS)
A.export("jubilee-house")
