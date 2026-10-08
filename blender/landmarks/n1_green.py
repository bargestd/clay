"""The green faceted building on the N1 at Achimota (George Walker Bush Highway).

Reference (looked at only; docs/hero/n1/notes.md): Street View on the highway, Aug 2024, from the north
(5.61438,-0.21879 h172) and the north-east (5.61441,-0.21838 h225). A wedge of offices on the highway side clad in a mosaic of two
greens with windows scattered across it, its faces leaning back towards the block behind it (south) as they rise; the
block, seven storeys, lime-yellow on its east face with a grey stripe and a strip of blue glass, white with rows of windows to the
north. Outlines from OSM (blender/sites/n1-green.json): way/1424426390 (the wedge), 1424426389 (the block), 1424426388
(its stair core). Name unknown.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("n1-green")
random.seed(7)

G1 = A.op("acp", "#3f8a3e", rough=0.4, metal=0.25, wear=0.2)
G2 = A.op("acp", "#2e6b33", rough=0.4, metal=0.25, wear=0.2)
LIME = A.op("render", "#c7c45c", rough=0.7, wear=0.3)
WHITE = A.op("render", "#ecebe5", rough=0.7, wear=0.3)
GREY = A.op("acp", "#8c9196", rough=0.4, metal=0.4)
ROOF = A.op("concrete", "#a9a7a1", rough=0.9, wear=0.5)
WIN = A.gl("#2b3a44", 0.45, rooms=True)
BLUE = A.gl("#2f6fb4", 0.5, rooms=True)

# ---------------------------------------------------------------- the block behind
blk = A.ccw(A.outline(S, "w1424426389"))
H_BLK = 26.0
b = A.Builder("block")
g = A.Builder("block_glass")
b.prism(blk, -0.5, H_BLK, WHITE)
for i in range(len(blk)):
    a, c = blk[i], blk[(i + 1) % len(blk)]
    fr, l = A.frame_of(a, c)
    nx, ny = fr[2]
    bearing = math.degrees(math.atan2(nx, ny)) % 360
    east = 45 < bearing < 135
    if east:
        b.obox(fr, 0, l, 0.0, 0.08, 0.0, H_BLK, LIME)
        b.obox(fr, l * 0.62, l * 0.70, 0.0, 0.12, 0.0, H_BLK, GREY)
        g.obox(fr, l * 0.30, l * 0.40, 0.0, 0.14, 3.0, H_BLK - 1.0, BLUE)
    else:
        for f in range(7):
            z = 3.4 + f * 3.3
            n = int(l // 2.6)
            for k in range(n):
                s = (l - (n - 1) * 2.6) / 2 + k * 2.6
                g.obox(fr, s - 0.8, s + 0.8, 0.0, 0.06, z + 0.6, z + 2.2, WIN)
    b.obox(fr, -0.1, l + 0.1, -0.1, 0.2, H_BLK, H_BLK + 1.0, WHITE)
b.polygon(blk, H_BLK, ROOF)
core = A.ccw(A.outline(S, "w1424426388"))
b.prism(core, -0.5, H_BLK + 2.5, GREY, top_mat=ROOF)
b.done()
g.done()

# ---------------------------------------------------------------- the green wedge
base = A.ccw(A.outline(S, "w1424426390"))
cx = sum(p[0] for p in base) / len(base)
cy = sum(p[1] for p in base) / len(base)
H = 23.0
# the top: drawn in towards the block behind it (south): the north face leans back, the west and east faces in
bx_ = sum(p[0] for p in A.outline(S, "w1424426389")) / len(A.outline(S, "w1424426389"))
by_ = sum(p[1] for p in A.outline(S, "w1424426389")) / len(A.outline(S, "w1424426389"))
top = [(cx + (x - cx) * 0.7 + (bx_ - cx) * 0.25, cy + (y - cy) * 0.6 + (by_ - cy) * 0.3) for (x, y) in base]
w = A.Builder("wedge")
wg = A.Builder("wedge_glass")
n = len(base)
ROWS = 8
for i in range(n):
    a0, a1 = base[i], base[(i + 1) % n]
    t0, t1 = top[i], top[(i + 1) % n]
    L = math.dist(a0, a1)
    cols = max(1, round(L / 1.6))
    for r in range(ROWS):
        v0, v1 = r / ROWS, (r + 1) / ROWS
        for c in range(cols):
            u0, u1 = c / cols, (c + 1) / cols
            def P(u, v):
                bx, by = a0[0] + (a1[0] - a0[0]) * u, a0[1] + (a1[1] - a0[1]) * u
                tx, ty = t0[0] + (t1[0] - t0[0]) * u, t0[1] + (t1[1] - t0[1]) * u
                return (bx + (tx - bx) * v, by + (ty - by) * v, -0.5 + (H + 0.5) * v)
            q = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]
            roll = random.random()
            if roll < 0.18 and 0 < r < ROWS - 1:
                wg.face(q, WIN)
            else:
                w.face(q, G1 if (r + c + (1 if roll > 0.7 else 0)) % 2 else G2)
w.polygon(A.ccw(top), H, ROOF)
w.loft([[(p[0], p[1], H) for p in top], [(p[0], p[1], H + 0.8) for p in top]], G2)
w.done()
wg.done()
A.export("n1-green")
