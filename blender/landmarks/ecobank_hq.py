"""Ecobank Ghana head office, Ridge, Accra.

Reference (looked at only; docs/hero/independence-ave/notes.md): Wikimedia Commons "Ecobank Ghana Limited - Head
Office.jpg" (Fquasie, CC BY-SA 4.0) and "New Ecobank Ghana Head Office in Accra.jpg" (Fkoku, CC BY-SA 4.0). A curved
glass tower: its east half taller, glazed behind close vertical silver fins, its west half stepped down with dark
horizontal bands; both on a bronze metal band two storeys high (the map of Africa etched on it) over a dark glass
ground floor; beside it a bronze-clad drum of five storeys in curved horizontal bands. Outline from OSM
(blender/sites/ecobank-hq.json): way/1306326896, the tower's round plan joined to the drum's; 66 m in Open Buildings.
Signage left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("ecobank-hq")

BRONZE = A.op("metal", "#9c8457", rough=0.45, metal=0.75, wear=0.25)
SILVER = A.op("metal", "#c3c9ce", rough=0.3, metal=0.85)
DARK = A.op("acp", "#3a4045", rough=0.4, metal=0.5)
ROOF = A.op("concrete", "#a9a7a1", rough=0.9, wear=0.5)
GLASS = A.gl("#7f98aa", 0.55, rooms=True)
GLASS_DARK = A.gl("#2b343b", 0.45)

ring = A.outline(S, "w1306326896")
whole = A.ccw(ring)
drum_pts = ring[0:13] + ring[45:47]
dcx = sum(p[0] for p in ring[0:13]) / 13
dcy = sum(p[1] for p in ring[0:13]) / 13
dr = sum(math.dist(p, (dcx, dcy)) for p in ring[0:13]) / 13
tower = A.ccw(ring[17:40])
tcx = sum(p[0] for p in tower) / len(tower)
tcy = sum(p[1] for p in tower) / len(tower)

Z_POD, Z_W, Z_E = 11.5, 60.0, 66.0
FH = (Z_W - Z_POD) / 14


def clip(rg, f):
    out = []
    for i in range(len(rg)):
        a, b = rg[i - 1], rg[i]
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


b = A.Builder("ecobank")
g = A.Builder("ecobank_glass")

# ---------------------------------------------------------------- podium: dark glass ground floor, the bronze band
g.prism(whole, -0.5, 4.6, GLASS_DARK)
b.prism(whole, 4.6, Z_POD, BRONZE)
b.polygon(whole, Z_POD, ROOF)
for i in range(len(whole)):
    a, c = whole[i], whole[(i + 1) % len(whole)]
    fr, l = A.frame_of(a, c)
    b.obox(fr, 0, l, -0.05, 0.25, 4.4, 4.8, DARK)

# ---------------------------------------------------------------- the drum: bronze bands, five storeys
circle = A.ccw([(dcx + (dr + 0.4) * math.cos(2 * math.pi * k / 40), dcy + (dr + 0.4) * math.sin(2 * math.pi * k / 40)) for k in range(40)])
b.prism(circle, Z_POD, 21.0, BRONZE)
b.polygon(circle, 21.0, ROOF)
for z in (13.5, 16.0, 18.5):
    rr = [(dcx + (dr + 0.75) * math.cos(2 * math.pi * k / 40), dcy + (dr + 0.75) * math.sin(2 * math.pi * k / 40)) for k in range(40)]
    b.loft([[(p[0], p[1], z) for p in circle], [(p[0], p[1], z + 0.25) for p in A.ccw(rr)]], BRONZE)
    b.loft([[(p[0], p[1], z + 0.25) for p in A.ccw(rr)], [(p[0], p[1], z + 0.5) for p in circle]], BRONZE)

# ---------------------------------------------------------------- the tower
g.prism(tower, Z_POD, Z_W, GLASS)
east = A.ccw(clip(tower, lambda p: p[0] - (tcx - 3.0)))
g.prism(east, Z_W, Z_E, GLASS)
b.polygon(tower, Z_W, ROOF)
b.polygon(east, Z_E, ROOF)
for poly, z0, z1 in ((tower, Z_POD, Z_W), (east, Z_W, Z_E)):
    for i in range(len(poly)):
        a, c = poly[i], poly[(i + 1) % len(poly)]
        fr, l = A.frame_of(a, c)
        if l < 0.3:
            continue
        mx, my = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
        is_east = mx > tcx - 3.0
        # parapet
        b.obox(fr, -0.05, l + 0.05, -0.2, 0.15, z1, z1 + 1.2, SILVER, skip_bottom=False)
        if is_east:
            n = max(1, round(l / 0.9))
            for k in range(n + 1):
                s = l * k / n
                b.obox(fr, max(0, s - 0.04), min(l, s + 0.04), 0, 0.45, z0, z1, SILVER)
            for z in [z0 + FH * k for k in range(int((z1 - z0) / FH) + 1)]:
                b.obox(fr, 0, l, 0, 0.12, z - 0.05, z + 0.05, SILVER)
        else:
            for z in [z0 + FH * k for k in range(int((z1 - z0) / FH) + 1)]:
                b.obox(fr, 0, l, 0, 0.35, z, z + 1.2, DARK)
            n = max(1, round(l / 1.5))
            for k in range(n + 1):
                s = l * k / n
                b.obox(fr, max(0, s - 0.04), min(l, s + 0.04), 0, 0.1, z0, z1, SILVER)
# the silver spine where the halves meet, and the mast on the west roof
for p in (min(tower, key=lambda q: (q[0] - (tcx - 3)) ** 2 + (q[1] - tcy - 20) ** 2),):
    b.box(p[0] - 0.6, p[1] - 0.6, Z_POD, p[0] + 0.6, p[1] + 0.6, Z_E + 1.2, SILVER)
mx, my = tcx - 12.0, tcy + 2.0
b.sweep([(mx, my, Z_W), (mx, my, Z_W + 14.0)], [(-0.35, -0.35), (0.35, -0.35), (0.35, 0.35), (-0.35, 0.35)], SILVER)
b.done()
g.done()
A.export("ecobank-hq")
