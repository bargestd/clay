"""The gate of La-Palm Royal Beach Hotel on La Road, Accra: the two towers, their wing walls, the fence and the flags.

References (looked at only; docs/hero/la-labadi/notes.md): Wikimedia Commons "La-Palm Royal Beach Hotel 02.jpg" and
"03.jpg" (daSupremo, CC BY-SA 4.0, 2022: the gate from La Road); the satellite, looked at only, for the towers' roofs,
the island in front and the fence's line. OSM (blender/sites/la-palm-gate.json): the two towers (way/538212838 and
way/538212840, traced round their pent roofs), the lift gate between them, the car parks behind the fence.

- Two square white towers either side of the drive: a pent roof of terracotta tile flaring out near the top, a small
  white lantern with an opening on each face under a second, smaller pent, and a pointed bronze spire with a finial.
- On the outer side of each tower a white wing wall whose top sweeps down in a curve to the fence, its edge capped in
  terracotta (the hotel's name on it is left out).
- The fence along La Road: white piers on a white base with panels of terracotta lattice blocks between them; a row of
  flagpoles in front of it on each side (the flags as plain colours).
- The planted island in front of the gate, the lift gate's barrier.
Lattice blocks and flagpoles are instances (EXT_mesh_gpu_instancing) under an Empty named perch_lp.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("la-palm-gate")

WHITE = A.op("render", "#f2f0ea", rough=0.7, wear=0.3)
TILE = A.op("tile", "#b85a3a", rough=0.75, wear=0.35)
BRONZE = A.op("metal", "#6a6a4c", rough=0.5, metal=0.6, wear=0.3)
TERRA = A.op("brick", "#9b4a32", rough=0.85, wear=0.3)
DARK = A.op("concrete", "#2a2c2e", rough=0.95)
GLASS = A.gl("#33403f", 0.4)
STEEL = A.op("metal", "#d6d8d9", rough=0.4, metal=0.8)
KERB = A.op("render", "#e8e6df", rough=0.8)
SOIL = A.op("render", "#5d4a34", rough=0.95)
LEAF = A.op("render", "#3f6e30", rough=0.95)
YELLOW = A.op("render", "#e6b31e", rough=0.6)
FLAGS = [A.op("render", c, rough=0.8) for c in ("#ce1126", "#fcd116", "#006b3f", "#1f4fa0", "#f4f4f4", "#e06a1b")]

PLACE = []

T1, T2 = (-6.5, -8.2), (12.0, -3.0)                                 # the towers (OSM)
L = math.dist(T1, T2)
TG = ((T2[0] - T1[0]) / L, (T2[1] - T1[1]) / L)                     # along the gate line, west to east
OUT = (-TG[1], TG[0])                                               # outwards, towards La Road
M = ((T1[0] + T2[0]) / 2, (T1[1] + T2[1]) / 2)
G = lambda s, d, z: (M[0] + TG[0] * s + OUT[0] * d, M[1] + TG[1] * s + OUT[1] * d, z)
GFR = (M, TG, OUT)


def box_tris(x0, y0, z0, x1, y1, z1):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    tris = []
    for f in [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        pts = [v[i] for i in f]
        c = [sum(p[k] for p in pts) / 4 for k in range(3)]
        pts = [tuple(p[k] + (c[k] - p[k]) * 4e-4 for k in range(3)) for p in pts]
        tris += [[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]]
    return tris


# a terracotta lattice block (unit square, seen from both sides: the fence is open): a frame round four small openings
_m, _b = 0.16, 0.12
LATTICE = A.template_mesh("lp_lattice", box_tris(0, -0.06, 0, 1, 0.06, _m) + box_tris(0, -0.06, 1 - _m, 1, 0.06, 1)
                          + box_tris(0, -0.06, _m, _m, 0.06, 1 - _m) + box_tris(1 - _m, -0.06, _m, 1, 0.06, 1 - _m)
                          + box_tris(0.5 - _b / 2, -0.05, _m, 0.5 + _b / 2, 0.05, 1 - _m) + box_tris(_m, -0.05, 0.5 - _b / 2, 1 - _m, 0.05, 0.5 + _b / 2), TERRA)
POLE = A.template_mesh("lp_pole", box_tris(-0.05, -0.05, -0.3, 0.05, 0.05, 9.0) + box_tris(-0.09, -0.09, 9.0, 0.09, 0.09, 9.18), STEEL)

# ------------------------------------------------------------------------------------------------ the towers
tw = A.Builder("ground-lpgate-towers")
H = 7.2                                                             # the shaft's eaves


def sq(sc, half, z):
    return [G(sc - half, -half, z), G(sc + half, -half, z), G(sc + half, half, z), G(sc - half, half, z)]


for sc in (-L / 2, L / 2):
    side = -1 if sc < 0 else 1
    tw.loft([sq(sc, 2.0, -1.2), sq(sc, 2.0, H)], WHITE)
    # a door on the drive's side and a window towards the road, a dark plaque by the door
    inner = sc - side * 2.0
    tw.quad(G(inner - side * 0.01, -0.6, 0.0), G(inner - side * 0.01, 0.6, 0.0), G(inner - side * 0.01, 0.6, 2.2), G(inner - side * 0.01, -0.6, 2.2), DARK)
    tw.quad(G(sc - 0.55, 2.01, 3.4), G(sc + 0.55, 2.01, 3.4), G(sc + 0.55, 2.01, 4.6), G(sc - 0.55, 2.01, 4.6), GLASS)
    tw.quad(G(sc - 0.5, 2.02, 0.6), G(sc + 0.5, 2.02, 0.6), G(sc + 0.5, 2.02, 2.0), G(sc - 0.5, 2.02, 2.0), DARK)
    # the pent roof, flaring out beyond the shaft
    tw.loft([sq(sc, 3.3, H - 0.25), sq(sc, 3.3, H)], TILE)
    tw.face(sq(sc, 3.3, H - 0.25)[::-1], WHITE)
    tw.loft([sq(sc, 3.3, H), sq(sc, 2.4, H + 0.55), sq(sc, 1.15, H + 1.35)], TILE)
    # the lantern
    L0, L1 = H + 1.35, H + 2.9
    tw.loft([sq(sc, 1.05, L0), sq(sc, 1.05, L1)], WHITE)
    for k in range(4):
        nu, nv = ((0.0, 1.0), (1.0, 0.0), (0.0, -1.0), (-1.0, 0.0))[k]
        tu, tv = -nv, nu
        P = lambda a, z: G(sc + nu * 1.06 + tu * a, nv * 1.06 + tv * a, z)
        tw.quad(P(-0.4, L0 + 0.35), P(0.4, L0 + 0.35), P(0.4, L1 - 0.3), P(-0.4, L1 - 0.3), DARK)
    # the second, small pent and the spire
    tw.loft([sq(sc, 1.45, L1), sq(sc, 1.45, L1 + 0.15), sq(sc, 0.75, L1 + 0.6)], TILE)
    tw.face(sq(sc, 1.45, L1)[::-1], WHITE)
    apex = G(sc, 0.0, L1 + 3.6)
    ring = sq(sc, 0.75, L1 + 0.6)
    mid = sq(sc, 0.45, L1 + 1.9)
    tw.loft([ring, mid], BRONZE)
    for i in range(4):
        tw.face([mid[i], mid[(i + 1) % 4], apex], BRONZE)
    x, y, _ = G(sc, 0.0, 0.0)
    tw.lathe(x, y, [(0.0, L1 + 3.5, BRONZE), (0.1, L1 + 3.6, BRONZE), (0.04, L1 + 3.75, BRONZE), (0.02, L1 + 4.3, BRONZE), (0.0, L1 + 4.32, BRONZE)], seg=6)
    # the wing wall on the outer side: its top sweeps down from the tower to the fence, a terracotta coping on it
    WL = 9.0
    prof = []
    for k in range(13):
        q = k / 12
        prof.append((2.0 + q * WL, 1.9 + 4.1 * (1 - q) ** 1.8))
    for (a0, z0), (a1, z1) in zip(prof, prof[1:]):
        s0, s1 = sc + side * a0, sc + side * a1
        for d in (-0.22, 0.22):
            tw.quad(G(s0, d, -1.2), G(s1, d, -1.2), G(s1, d, z1), G(s0, d, z0), WHITE)
        tw.quad(G(s0, -0.32, z0), G(s1, -0.32, z1), G(s1, 0.32, z1), G(s0, 0.32, z0), TERRA)
        for d in (-0.32, 0.32):
            tw.quad(G(s0, d, z0 - 0.12), G(s1, d, z1 - 0.12), G(s1, d, z1), G(s0, d, z0), TERRA)
    s_end = sc + side * (2.0 + WL)
    for d in (-0.22,):
        tw.quad(G(s_end, -0.22, -1.2), G(s_end, 0.22, -1.2), G(s_end, 0.22, 1.9), G(s_end, -0.22, 1.9), WHITE)
    # the planter at the wing's foot, towards the road
    a0, a1 = sorted((sc + side * 2.0, sc + side * (2.0 + WL)))
    tw.obox(GFR, a0, a1, 0.22, 1.4, -0.6, 0.55, TERRA)
    tw.obox(GFR, a0 + 0.1, a1 - 0.1, 0.32, 1.3, 0.55, 0.58, SOIL, skip_bottom=False)
    for k in range(int((a1 - a0) / 1.1)):
        x, y, _ = G(a0 + 0.55 + k * 1.1, 0.8, 0.0)
        tw.lathe(x, y, [(0.0, 0.55, LEAF), (0.45, 0.65, LEAF), (0.5, 1.0, LEAF), (0.3, 1.3, LEAF), (0.0, 1.35, LEAF)], seg=6)
# the lift gate's barrier across the drive
tw.obox(GFR, -L / 2 + 2.0, -L / 2 + 2.6, -0.3, 0.3, -0.5, 1.0, YELLOW)
tw.obox(GFR, -L / 2 + 2.6, 1.5, -0.06, 0.06, 0.92, 1.04, WHITE, skip_bottom=False)
tw.done()

# ------------------------------------------------------------------------------------------------ the island in front
isl = A.Builder("drape_lp_island")
tri = [G(-6.0, 4.2, 0.0)[:2], G(5.0, 4.2, 0.0)[:2], G(-0.8, 11.5, 0.0)[:2]]
tri = A.ccw(tri)
rnd = A.round_ring(tri, 2.0, steps=5)
isl.polygon(rnd, 0.18, SOIL)
for i in range(len(rnd)):
    fr, l = A.frame_of(rnd[i], rnd[(i + 1) % len(rnd)])
    isl.obox(fr, 0.0, l, -0.12, 0.12, -0.3, 0.25, KERB)
isl.done()
bush = A.Builder("ground-lpisl-plants")
for k, (s, d) in enumerate(((-2.5, 6.0), (0.5, 5.8), (-0.8, 8.4), (2.6, 5.4), (-4.0, 5.2))):
    x, y, _ = G(s, d, 0.0)
    bush.lathe(x, y, [(0.0, 0.1, LEAF), (0.8, 0.3, LEAF), (0.95, 0.9, LEAF), (0.6, 1.5, LEAF), (0.0, 1.6, LEAF)], seg=7)
bush.done()

# ------------------------------------------------------------------------------------------------ the fence and the flags
fw = A.Builder("drape_lp_fence")
WEST = [(-L / 2 - 11.0, 0.0), (-60.0, -6.0), (-103.0, -27.0)]       # in the gate's (s, d): along the car parks' edges
EAST = [(L / 2 + 11.0, 0.0), (48.0, 4.5), (72.0, 6.5)]
for run in (WEST, EAST):
    for (sa, da), (sb, db) in zip(run, run[1:]):
        a, c = G(sa, da, 0.0)[:2], G(sb, db, 0.0)[:2]
        fr, l = A.frame_of(a, c)
        nb = max(1, round(l / 3.2))
        bw = l / nb
        for k in range(nb):
            p0 = k * bw
            fw.obox(fr, p0, p0 + bw, -0.18, 0.18, -0.5, 0.85, WHITE)
            fw.obox(fr, p0, p0 + bw, -0.14, 0.14, 1.85, 1.97, WHITE, skip_bottom=False)
            cols = max(1, round((bw - 0.5) / 0.32))
            for c_ in range(cols):
                w = (bw - 0.5) / cols
                x0 = p0 + 0.25 + c_ * w
                (o, t, nn) = fr
                PLACE.append((LATTICE, (o[0] + t[0] * x0, o[1] + t[1] * x0, 0.85), math.atan2(t[1], t[0]), (w, 1.0, 1.0)))
                PLACE.append((LATTICE, (o[0] + t[0] * x0, o[1] + t[1] * x0, 0.85 + 0.5), math.atan2(t[1], t[0]), (w, 1.0, 0.5)))
        for k in range(nb + 1):
            fw.obox(fr, k * bw - 0.25, k * bw + 0.25, -0.25, 0.25, -0.5, 2.2, WHITE)
            fw.obox(fr, k * bw - 0.3, k * bw + 0.3, -0.3, 0.3, 2.2, 2.32, WHITE, skip_bottom=False)
fw.done()
# the flags: six poles a side in front of the fence, each flag in two colours
flag = A.Builder("drape_lp_flags")                                # hung on the poles, which stand on the terrain
for side in (-1, 1):
    for k in range(6):
        s = side * (L / 2 + 13.0 + k * 4.2)
        d = 3.2 + (0.3 * k if side > 0 else -0.5 * k)
        x, y, _ = G(s, d, 0.0)
        PLACE.append((POLE, (x, y, 0.0), 0.0, (1.0, 1.0, 1.0)))
        c1, c2 = FLAGS[(k * 2 + (side > 0)) % 6], FLAGS[(k * 2 + 3 + (side > 0)) % 6]
        for j, cm in enumerate((c1, c2)):
            z0, z1 = 8.95 - 0.55 * (j + 1), 8.95 - 0.55 * j
            p0 = G(s, d, z0)
            p1 = G(s + 1.6, d, z0)
            flag.quad(p0, p1, (p1[0], p1[1], z1), (p0[0], p0[1], z1), cm)
flag.done()

print(len(PLACE), "instances")
A.instances("perch_lp", PLACE)
A.export("la-palm-gate", gpu_instances=True)
