"""Jamestown Lighthouse, Accra (1930s tower on the site of the 1871 light).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Jamestown Lighthouse (Accra, Ghana 2017).jpg"
and the category's other views. A tapered round tower: a red-brown base, a cream lower shaft, a wide red band, a white
upper shaft with a thin red line and a small window, a red gallery with railings, a glazed lantern with white frames
and a red domed cap with a finial. Beside it the keeper's house: two storeys of white render with a red cornice band,
green shutters and a red-brown hipped roof, and a lower wing. Outlines from OSM (blender/sites/jamestown-lighthouse.json):
way/316143859 (the tower, 8 m across) and the parts 777917225 and 777917226.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("jamestown-lighthouse")

RED = A.op("render", "#c1272d", rough=0.7, wear=0.35)
RED_DARK = A.op("render", "#8e2a24", rough=0.75, wear=0.4)
CREAM = A.op("render", "#ebe2cf", rough=0.8, wear=0.45)
WHITE = A.op("render", "#f3f1ea", rough=0.75, wear=0.4)
LANTERN = A.gl("#9db4bb", 0.35)
FRAME = A.op("metal", "#efefef", rough=0.4, metal=0.5)
ROOF = A.op("tile", "#8a3a2c", rough=0.7, wear=0.3)
SHUTTER = A.op("render", "#2f6b47", rough=0.6)
WIN = A.op("render", "#2a2c2e", rough=0.4)

tw = A.outline(S, "w316143859")
cx = sum(p[0] for p in tw) / len(tw)
cy = sum(p[1] for p in tw) / len(tw)
R0 = 4.0


def r_at(z):
    return R0 - 1.15 * min(z, 24.0) / 24.0


t = A.Builder("lighthouse")
bands = [(0.0, RED_DARK), (3.8, CREAM), (11.5, RED), (17.6, WHITE), (19.0, RED), (19.4, WHITE), (24.0, None)]
prof = []
for (z, m), (z2, _) in zip(bands, bands[1:]):
    prof.append((r_at(z), z, m))
prof.append((r_at(24.0), 24.0, WHITE))
t.lathe(cx, cy, prof, seg=28)
# gallery: a red deck overhanging the shaft, railing, lantern, dome, finial
t.lathe(cx, cy, [(r_at(24.0), 24.0, RED), (3.7, 24.0, RED), (3.7, 24.6, RED), (0.0, 24.6, RED)], seg=28)
for k in range(28):
    a = 2 * math.pi * k / 28
    x, y = cx + 3.55 * math.cos(a), cy + 3.55 * math.sin(a)
    t.box(x - 0.04, y - 0.04, 24.6, x + 0.04, y + 0.04, 25.7, RED)
t.lathe(cx, cy, [(3.6, 25.6, RED), (3.6, 25.7, RED), (3.5, 25.7, RED)], seg=28)
t.lathe(cx, cy, [(1.75, 24.6, RED), (1.75, 25.2, RED), (1.7, 25.2, RED)], seg=16)
t.lathe(cx, cy, [(1.95, 27.9, RED), (1.6, 28.4, RED), (1.1, 28.9, RED), (0.5, 29.2, RED), (0.08, 29.3, RED), (0.08, 30.1, FRAME), (0.0, 30.1, FRAME)], seg=16)
for k in range(8):
    a = 2 * math.pi * k / 8
    x, y = cx + 1.62 * math.cos(a), cy + 1.62 * math.sin(a)
    t.box(x - 0.06, y - 0.06, 25.2, x + 0.06, y + 0.06, 27.9, FRAME)
# the small window high on the seaward and landward sides
for a in (0.3, 0.3 + math.pi):
    r = r_at(21.5) + 0.02
    x, y = cx + r * math.cos(a), cy + r * math.sin(a)
    tx, ty = -math.sin(a), math.cos(a)
    t.quad((x - tx * 0.45, y - ty * 0.45, 20.8), (x + tx * 0.45, y + ty * 0.45, 20.8), (x + tx * 0.45, y + ty * 0.45, 22.0), (x - tx * 0.45, y - ty * 0.45, 22.0), WIN)
t.done()
gl = A.Builder("lantern")
gl.lathe(cx, cy, [(1.6, 25.2, LANTERN), (1.6, 27.9, LANTERN)], seg=16)
gl.done()

# keeper's house (two storeys, hipped roof) and its lower wing (gabled)
h = A.Builder("keepers_house")
for pid, top, rise in (("p777917225", 7.0, 2.2), ("p777917226", 4.0, 1.8)):
    ring = A.ccw(A.outline(S, pid))
    rect = A.ccw(A.convex_hull(ring))
    # reduce to the minimum box of 4 corners when the outline has extra vertices
    if len(rect) > 4:
        best = None
        for i in range(len(rect)):
            fr, l = A.frame_of(rect[i], rect[(i + 1) % len(rect)])
            (ox, oy), (tx, ty), (nx, ny) = fr
            ss = [(p[0] - ox) * tx + (p[1] - oy) * ty for p in rect]
            dd = [(p[0] - ox) * nx + (p[1] - oy) * ny for p in rect]
            area = (max(ss) - min(ss)) * (max(dd) - min(dd))
            if best is None or area < best[0]:
                best = (area, [(ox + tx * s + nx * d, oy + ty * s + ny * d) for s, d in ((min(ss), min(dd)), (max(ss), min(dd)), (max(ss), max(dd)), (min(ss), max(dd)))])
        rect = A.ccw(best[1])
    h.prism(rect, -0.4, top, WHITE)
    h.prism(A.offset_ring(rect, 0.08), top - 0.6, top, RED)
    for i in range(4):
        a, c = rect[i], rect[(i + 1) % 4]
        fr, l = A.frame_of(a, c)
        n = max(1, int(l / 3.0))
        for k in range(n):
            s = (k + 0.5) * l / n
            for z0 in ((1.2, 4.3) if top > 5 else (1.2,)):
                h.obox(fr, s - 0.55, s - 0.45, 0.0, 0.06, z0, z0 + 1.6, SHUTTER)
                h.obox(fr, s + 0.45, s + 0.55, 0.0, 0.06, z0, z0 + 1.6, SHUTTER)
                h.obox(fr, s - 0.45, s + 0.45, 0.0, 0.03, z0, z0 + 1.6, WIN)
    h.hip_roof(rect, top, rise, 0.5, ROOF)
h.done()
A.export("jamestown-lighthouse")
