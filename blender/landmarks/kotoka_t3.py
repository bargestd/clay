"""Kotoka International Airport, Terminal 3, Accra (2018).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Kotoka Int. Airport T3.jpg" (Enock4seth,
CC BY-SA 4.0) and "Jan 2019 Kotoka Airport Terminal 3.jpg" (Sm105, CC BY-SA 4.0 / GFDL), both of the landside front from
the car park; the satellite view for the roofs (look only). Landside: the departures road on a viaduct in front of a
glazed hall under a deep steel-and-glass forecourt canopy, a pale concrete fascia band over the departures level, the
arrivals kerb below under curved canopies. Airside: one long pier along the apron, glazed at gate level over a service
level, under a shallow curved metal roof with a skylight, six fixed links with rotundas and telescopic bridges. Behind
the forecourt the processor and two big halls north and south with pale metal roofs. Outlines from OSM
(blender/sites/kotoka-t3.json): way/598559575 (pier + processor), 940757709, 1068436501, 1210036876 (forecourt canopy),
1338018704-09 (fixed links), 1210009229-30 (walkway canopies).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("kotoka-t3")

SILVER = A.op("acp", "#c3c7ca", rough=0.35, metal=0.55, wear=0.2)
SILVER_DARK = A.op("acp", "#646a70", rough=0.4, metal=0.5, wear=0.25)
WHITE = A.op("precast", "#e2e1dc", rough=0.7, wear=0.3)
ROOF = A.op("metal", "#cfd2d3", rough=0.5, metal=0.6, wear=0.3)
ROOF_HALL = A.op("metal", "#dcdddc", rough=0.5, metal=0.5, wear=0.35)
STEEL = A.op("metal", "#8e959b", rough=0.45, metal=0.85)
STEEL_DARK = A.op("metal", "#3d4247", rough=0.5, metal=0.7)
BRIDGE = A.op("metal", "#d3d6d8", rough=0.4, metal=0.5, wear=0.25)
CONC = A.op("concrete", "#a9a6a0", rough=0.9, wear=0.45)
GLASS = A.gl("#4f6a7a", 0.45)
GLASS_DARK = A.gl("#2f3a42", 0.4)
SKY = A.gl("#7d97a6", 0.5)
WALK_GLASS = A.gl("#9aabb3", 0.3)


def pts(fid):
    return A.ccw(A.outline(S, fid))


# the pier frame: origin at the pier's south-east corner, t along the pier (north-north-east), n out to the apron
T3 = A.outline(S, "w598559575")
O = T3[5]
tx, ty = T3[20][0] - O[0], T3[20][1] - O[1]
PL = math.hypot(tx, ty)
tx, ty = tx / PL, ty / PL
nx, ny = ty, -tx
F = (O, (tx, ty), (nx, ny))
SD = lambda p: ((p[0] - O[0]) * tx + (p[1] - O[1]) * ty, (p[0] - O[0]) * nx + (p[1] - O[1]) * ny)
XY = lambda s, d: (O[0] + tx * s + nx * d, O[1] + ty * s + ny * d)
PW = 20.5                                   # pier width (OSM 19.2-22.8)
PL = SD(T3[21])[0]


def clip(ring, f):
    """Sutherland-Hodgman: the part of ring where f(p) >= 0."""
    out = []
    for i in range(len(ring)):
        a, b = ring[i - 1], ring[i]
        fa, fb = f(a), f(b)
        if fb >= 0:
            if fa < 0:
                k = fa / (fa - fb)
                out.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k))
            out.append(b)
        elif fa >= 0:
            k = fa / (fa - fb)
            out.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k))
    return out


def facade(b, ring, bands, step=3.0):
    """Walls round a counter-clockwise ring in horizontal bands (z0, z1, material, kind): 'glass' gets mullions and a
    transom, 'band' stands 0.35 m proud, anything else is plain."""
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        fr, l = A.frame_of(a, c)
        if l < 0.5:
            continue
        for z0, z1, mat, kind in bands:
            if kind == "band":
                b.obox(fr, 0, l, -0.05, 0.35, z0, z1, mat, skip_bottom=False)
                continue
            b.quad((a[0], a[1], z0), (c[0], c[1], z0), (c[0], c[1], z1), (a[0], a[1], z1), mat)
            if kind == "glass":
                n = max(1, round(l / step))
                for k in range(n + 1):
                    s = l * k / n
                    b.obox(fr, max(0, s - 0.09), min(l, s + 0.09), 0, 0.22, z0, z1, STEEL_DARK)
                b.obox(fr, 0, l, 0, 0.15, (z0 + z1) / 2 - 0.08, (z0 + z1) / 2 + 0.08, STEEL_DARK)


# ---------------------------------------------------------------- the pier: service level, glazed gate level, curved roof
pier = A.Builder("pier")
ring = [XY(0, -PW), XY(PL, -PW), XY(PL, 0), XY(0, 0)]
ring = A.ccw(ring)
facade(pier, ring, [(0, 5.2, SILVER_DARK, "plain"), (5.2, 12.6, GLASS, "glass"), (12.6, 13.8, SILVER, "band")])
d0, d1, z_eave, rise = -PW - 2.0, 2.5, 13.6, 2.2
prof = [(d0 + (d1 - d0) * k / 12, z_eave + rise * math.sin(math.pi * k / 12)) for k in range(13)]
s0, s1 = -2.0, PL + 2.0
for (da, za), (db, zb) in zip(prof, prof[1:]):
    pa0, pa1 = XY(s0, da), XY(s1, da)
    pb0, pb1 = XY(s0, db), XY(s1, db)
    pier.quad((pa0[0], pa0[1], za), (pb0[0], pb0[1], zb), (pb1[0], pb1[1], zb), (pa1[0], pa1[1], za), ROOF)
for s in (s0, s1):
    face = [(*XY(s, d), z) for d, z in prof] + [(*XY(s, d1), z_eave - 0.6), (*XY(s, d0), z_eave - 0.6)]
    pier.face(face if s == s1 else face[::-1], SILVER)
for da, db in ((d0, -PW), (0.0, d1)):
    pier.obox(F, s0, s1, da, db, z_eave - 0.6, z_eave, SILVER, skip_bottom=False)
# skylight along the crest
pier.obox(F, 4, PL - 4, -PW / 2 - 2.0, -PW / 2 + 2.0, z_eave + rise - 0.1, z_eave + rise + 0.35, SKY)
pier.done()

# ---------------------------------------------------------------- the processor, behind the forecourt
proc = clip(T3, lambda p: -PW - SD(p)[1])
proc = clip(proc, lambda p: SD(p)[0] - 124.5)
proc = A.ccw(clip(proc, lambda p: 257.6 - SD(p)[0]))
pb = A.Builder("processor")
facade(pb, proc, [(0, 6.0, GLASS_DARK, "glass"), (6.0, 13.0, GLASS, "glass"), (13.0, 17.4, WHITE, "band"),
                  (17.4, 18.8, SILVER, "plain")])
pb.polygon(proc, 18.8, ROOF)
pb.done()

# ---------------------------------------------------------------- the two halls north and south
for fid, name in (("w940757709", "hall_north"), ("w1068436501", "hall_south")):
    r = pts(fid)
    hb = A.Builder(name)
    facade(hb, r, [(0, 6.0, GLASS_DARK, "glass"), (6.0, 13.0, GLASS, "glass"), (13.0, 14.0, WHITE, "band"),
                   (14.0, 21.5, SILVER, "plain")])
    hb.polygon(r, 21.5, ROOF_HALL)
    # parapet and skylight strips along the hall's length
    for i in range(len(r)):
        a, c = r[i], r[(i + 1) % len(r)]
        fr, l = A.frame_of(a, c)
        hb.obox(fr, 0, l, -0.4, 0, 21.5, 22.3, SILVER)
    sd = [SD(p) for p in r]
    smin, smax = min(p[0] for p in sd), max(p[0] for p in sd)
    dmin, dmax = min(p[1] for p in sd), max(p[1] for p in sd)
    for k in range(1, 4):
        d = dmin + (dmax - dmin) * k / 4
        hb.obox(F, smin + 8, smax - 8, d - 1.2, d + 1.2, 21.4, 22.0, SKY)
    hb.done()

# ---------------------------------------------------------------- the forecourt canopy: a steel-and-glass deck on columns
can = pts("w1210036876")
cd = [SD(p) for p in can]
c_s0, c_s1 = min(p[0] for p in cd), max(p[0] for p in cd)
c_dw = min(p[1] for p in cd)                      # the outer (west) edge
c_de = max(p[1] for p in cd)
cb = A.Builder("forecourt_canopy")
Z0, Z1 = 15.2, 15.9
cb.obox(F, c_s0, c_s1, c_dw - 4.0, c_de, Z1 - 0.05, Z1, SKY, skip_bottom=True)
cb.obox(F, c_s0, c_s1, c_dw - 4.0, c_dw - 3.4, Z0, Z1 + 0.25, SILVER, skip_bottom=False)
for s in (c_s0, c_s1):
    cb.obox(F, s - 0.3, s + 0.3, c_dw - 4.0, c_de, Z0, Z1 + 0.25, SILVER, skip_bottom=False)
# the lattice: primary beams across, secondaries along
k = 0
s = c_s0
while s <= c_s1 + 0.1:
    cb.obox(F, s - 0.25, s + 0.25, c_dw - 4.0, c_de, Z0, Z1, STEEL_DARK, skip_bottom=False)
    s += 6.0
d = c_dw - 4.0
while d <= c_de:
    cb.obox(F, c_s0, c_s1, d - 0.12, d + 0.12, Z0 + 0.25, Z1, STEEL_DARK, skip_bottom=False)
    d += 3.0
# columns: a row along the outer edge, splaying into four arms under the deck
s = c_s0 + 3.0
while s < c_s1 - 2.0:
    x, y = XY(s, c_dw - 1.0)
    cb.sweep([(x, y, 0.0), (x, y, Z0 - 3.0)], [(-0.35, -0.35), (0.35, -0.35), (0.35, 0.35), (-0.35, 0.35)], STEEL)
    for ds, dd in ((2.5, 2.5), (-2.5, 2.5), (2.5, -2.5), (-2.5, -2.5)):
        x2, y2 = XY(s + ds, c_dw - 1.0 + dd)
        cb.sweep([(x, y, Z0 - 3.0), (x2, y2, Z0)], [(-0.15, -0.15), (0.15, -0.15), (0.15, 0.15), (-0.15, 0.15)], STEEL)
    s += 12.0
# the departures kerb: a deck at the departures level under the canopy, on columns, with a glass balustrade; the
# arrivals kerb runs underneath
DK = 6.0
cb.obox(F, c_s0, c_s1, c_dw - 4.0, c_de, DK - 0.9, DK, CONC, skip_bottom=False)
cb.obox(F, c_s0, c_s1, c_dw - 4.0, c_dw - 3.8, DK, DK + 1.1, SKY)
cb.obox(F, c_s0, c_s1, c_dw - 4.05, c_dw - 3.75, DK + 1.1, DK + 1.2, STEEL)
s = c_s0 + 3.0
while s < c_s1 - 2.0:
    for dd in (c_dw - 2.0, (c_dw + c_de) / 2):
        x, y = XY(s, dd)
        cb.sweep([(x, y, 0.0), (x, y, DK - 0.9)], [(-0.4, -0.4), (0.4, -0.4), (0.4, 0.4), (-0.4, 0.4)], CONC)
    s += 12.0
cb.done()

# ---------------------------------------------------------------- fixed links, rotundas and telescopic bridges
jb = A.Builder("jet_bridges")
SQ = lambda r: [(-r, -r), (r, -r), (r, r), (-r, r)]
for fid in ("w1338018704", "w1338018705", "w1338018706", "w1338018707", "w1338018708", "w1338018709"):
    sd = [SD(p) for p in pts(fid)]
    sm = sum(p[0] for p in sd) / len(sd)
    reach = max(p[1] for p in sd)
    jb.obox(F, sm - 2.4, sm + 2.4, 0.0, reach - 3.0, 5.6, 8.9, GLASS, skip_bottom=False)
    for zz, mat in ((8.9, BRIDGE), (5.0, BRIDGE)):
        jb.obox(F, sm - 2.6, sm + 2.6, 0.0, reach - 3.0, zz, zz + 0.6, mat, skip_bottom=False)
    for d in (8.0, reach - 6.0):
        x, y = XY(sm, d)
        jb.sweep([(x, y, 0.0), (x, y, 5.0)], SQ(0.35), CONC)
    # rotunda and its column
    rx, ry = XY(sm, reach - 1.0)
    jb.lathe(rx, ry, [(0.6, 0.0, CONC), (0.6, 4.6, CONC), (2.6, 4.6, BRIDGE), (2.6, 9.4, BRIDGE), (0.0, 9.6, BRIDGE)], seg=16)
    # telescopic bridge: on towards the stand, sloping down to the door sill
    a = XY(sm + 2.0, reach + 0.5)
    b = XY(sm + 22.0, reach + 8.5)
    jb.sweep([(a[0], a[1], 7.0), (b[0], b[1], 5.4)], [(-1.6, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.6, 1.6)], BRIDGE)
    cx, cy = XY(sm + 23.5, reach + 9.1)
    jb.box(cx - 2.0, cy - 2.0, 3.6, cx + 2.0, cy + 2.0, 7.4, SILVER_DARK)
    wx, wy = XY(sm + 18.0, reach + 6.9)
    jb.sweep([(wx, wy, 0.0), (wx, wy, 3.8)], SQ(0.3), STEEL_DARK)
jb.done()

# ---------------------------------------------------------------- the arched walkway canopies across the arrivals road
for fid in ("w1210009229", "w1210009230"):
    r = pts(fid)
    # long axis: the longest edge's direction; span: the extent across it
    best = max(range(len(r)), key=lambda i: math.dist(r[i], r[(i + 1) % len(r)]))
    a, c = r[best], r[(best + 1) % len(r)]
    ux, uy = (c[0] - a[0]) / math.dist(a, c), (c[1] - a[1]) / math.dist(a, c)
    vx, vy = -uy, ux
    us = [(p[0] * ux + p[1] * uy) for p in r]
    vs = [(p[0] * vx + p[1] * vy) for p in r]
    u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
    P = lambda u, v, z: (ux * u + vx * v, uy * u + vy * v, z)
    wb = A.Builder("walkway_" + fid)
    prof = [(v0 + (v1 - v0) * k / 10, 4.2 + 2.6 * math.sin(math.pi * k / 10)) for k in range(11)]
    for (va, za), (vb, zb) in zip(prof, prof[1:]):
        wb.quad(P(u0, va, za), P(u0, vb, zb), P(u1, vb, zb), P(u1, va, za), WALK_GLASS)
    u = u0
    while u <= u1 + 0.1:
        for (va, za), (vb, zb) in zip(prof, prof[1:]):
            wb.sweep([P(u, va, za), P(u, vb, zb)], [(-0.1, -0.1), (0.1, -0.1), (0.1, 0.1), (-0.1, 0.1)], STEEL)
        for v in (v0, v1):
            wb.sweep([P(u, v, 0.0), P(u, v, 4.2)], [(-0.14, -0.14), (0.14, -0.14), (0.14, 0.14), (-0.14, 0.14)], STEEL)
        u += 4.5
    wb.done()
A.export("kotoka-t3")
