"""Accra Ghana Temple, Independence Avenue, Accra (2004).

Reference (looked at only; docs/hero/independence-ave/notes.md): Wikimedia Commons "The Church of Jesus Christ of
Latter-day Saints Ghana.jpg" (Amuzujoe, CC BY-SA 4.0), the front from Independence Avenue; "Accra Temple -
panoramio.jpg" (Nate N., CC BY-SA 3.0). A single tall storey in pale granite with slim dark windows; in the middle of
the front a pavilion with a round-arched window, carrying the spire: four stepped stages, each with a dark slot up the
middle of its faces, a gold sphere and the gilded statue at the top. Outline from OSM (blender/sites/accra-temple.json):
way/295287636.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("accra-temple")

GRANITE = A.op("stone", "#d3cfc5", rough=0.55, wear=0.25)
GRANITE_D = A.op("stone", "#bdb8ad", rough=0.55, wear=0.25)
GOLD = A.op("metal", "#d4a838", rough=0.3, metal=0.95)
ROOF = A.op("concrete", "#c3bfb6", rough=0.85, wear=0.4)
SLOT = A.gl("#2a3238", 0.4)

ring = A.ccw(A.outline(S, "w295287636"))
cx = sum(p[0] for p in ring) / len(ring)
cy = sum(p[1] for p in ring) / len(ring)
v_ = (math.sin(math.radians(119)), math.cos(math.radians(119)))   # out of the front, towards Independence Avenue
u_ = (-v_[1], v_[0])
UV = lambda p: ((p[0] - cx) * u_[0] + (p[1] - cy) * u_[1], (p[0] - cx) * v_[0] + (p[1] - cy) * v_[1])
XY = lambda u, v: (cx + u_[0] * u + v_[0] * v, cy + u_[1] * u + v_[1] * v)
uv = [UV(p) for p in ring]
V1 = max(p[1] for p in uv)
FU = (min(p[0] for p in uv) + max(p[0] for p in uv)) / 2       # the front's middle

b = A.Builder("temple")
g = A.Builder("temple_glass")
H = 9.5
b.prism(ring, -0.6, H, GRANITE, top_mat=ROOF)
for i in range(len(ring)):
    a, c = ring[i], ring[(i + 1) % len(ring)]
    fr, l = A.frame_of(a, c)
    b.obox(fr, -0.3, l + 0.3, -0.05, 0.4, H - 0.9, H, GRANITE_D, skip_bottom=False)   # cornice
    b.obox(fr, -0.2, l + 0.2, -0.05, 0.3, -0.6, 0.6, GRANITE_D)                       # base course
    n = int((l - 2.0) // 4.2)
    for k in range(n):
        s = (l - (n - 1) * 4.2) / 2 + k * 4.2
        g.obox(fr, s - 0.45, s + 0.45, 0.0, 0.06, 2.0, 7.2, SLOT)
        b.obox(fr, s - 0.6, s + 0.6, -0.02, 0.04, 1.85, 7.35, GRANITE_D)

# the front pavilion with its arched window
P = lambda u, v, z: (cx + u_[0] * u + v_[0] * v, cy + u_[1] * u + v_[1] * v, z)
b.obox(((cx, cy), u_, v_), FU - 7.0, FU + 7.0, V1 - 9.0, V1 + 2.5, -0.6, 13.0, GRANITE, skip_bottom=True)
b.obox(((cx, cy), u_, v_), FU - 7.4, FU + 7.4, V1 - 9.4, V1 + 2.9, 12.2, 13.0, GRANITE_D, skip_bottom=False)
r = 2.2
arch = [(FU - r, 0.6), (FU + r, 0.6), (FU + r, 7.6)] + [(FU + r * math.cos(math.pi * k / 12), 7.6 + r * math.sin(math.pi * k / 12)) for k in range(1, 12)] + [(FU - r, 7.6)]
g.face([P(u, V1 + 2.56, z) for u, z in arch][::-1], SLOT)
for du in (-4.6, 4.6):
    g.obox(((cx, cy), u_, v_), FU + du - 0.45, FU + du + 0.45, V1 + 2.5, V1 + 2.56, 2.0, 9.0, SLOT)

# the spire: four stepped stages with slots, a gold sphere and the statue
sc_u, sc_v = FU, V1 - 3.3
z = 13.0
for half, h in ((4.4, 5.5), (3.6, 5.5), (2.8, 5.0), (2.0, 4.5), (1.3, 2.6)):
    sq = [XY(sc_u - half, sc_v - half), XY(sc_u + half, sc_v - half), XY(sc_u + half, sc_v + half), XY(sc_u - half, sc_v + half)]
    sq = A.ccw(sq)
    b.prism(sq, z, z + h, GRANITE, top_mat=GRANITE_D)
    for i in range(4):
        a, c = sq[i], sq[(i + 1) % 4]
        fr, l = A.frame_of(a, c)
        if half > 1.5:
            g.obox(fr, l / 2 - 0.35, l / 2 + 0.35, 0.0, 0.05, z + 0.6, z + h - 0.6, SLOT)
        b.obox(fr, -0.15, l + 0.15, -0.05, 0.2, z + h - 0.35, z + h, GRANITE_D)
    z += h
x, y = XY(sc_u, sc_v)
b.lathe(x, y, [(0.0, z, GOLD), (0.45, z + 0.15, GOLD), (0.65, z + 0.6, GOLD), (0.45, z + 1.05, GOLD), (0.0, z + 1.2, GOLD)], seg=14)
z += 1.2
# the statue: a slim gilded figure with a trumpet
b.lathe(x, y, [(0.28, z, GOLD), (0.22, z + 1.4, GOLD), (0.16, z + 1.9, GOLD), (0.12, z + 2.2, GOLD), (0.0, z + 2.35, GOLD)], seg=10)
tx_, ty_ = v_[0] * 0.9, v_[1] * 0.9
b.sweep([(x, y, z + 1.85), (x + tx_, y + ty_, z + 2.25)], [(-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05)], GOLD)
b.done()
g.done()
A.export("accra-temple")
