"""National Theatre of Ghana, Accra (1992).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "National Theater of Ghana - Accra.jpg",
"National Theatre of Ghana 20060826.jpg", "Ghana National Theater (21927550006).jpg", "A drone footage of Accra central,
Ghana.jpg". A one-storey podium of grey-brown granite carries three white aluminium-clad "hulls" on short curved white
legs: each hull flares outwards from a tightly rounded underside to a flat top that rises towards the fly tower, with
big rounded corners and horizontal panel joints. The main auditorium hull wraps the fly tower; a north hull and a west
hull sit beside it. Outlines from OSM (blender/sites/national-theatre.json): building way/156362159 and its parts
775640495-503 (levels 0.5 to 6).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("national-theatre")

GRANITE = A.op("stone", "#7c7068", rough=0.55, wear=0.35)
GRANITE_DARK = A.op("stone", "#5d544e", rough=0.5, wear=0.3)
PANEL = A.op("acp", "#e4e3df", rough=0.38, metal=0.35, wear=0.25)
PANEL_UNDER = A.op("acp", "#cfcdc8", rough=0.45, metal=0.3, wear=0.3)
LEG = A.op("render", "#f0efeb", rough=0.6, wear=0.2)
DECK = A.op("concrete", "#a8a49c", rough=0.9, wear=0.5)
DARK_GLASS = A.gl("#3a4248", 0.35)

PODIUM_TOP = 6.0
HULL_BOTTOM = 8.8


def pts(osm_id):
    return A.outline(S, osm_id)


def hull(name, top_ring, z_low, z_high, towards, inset=5.5, corner=7.0):
    """White hull: top outline = the OSM outline (rounded), underside inset, flared profile, top sloping up towards a point."""
    top = A.ccw(A.round_ring(A.ccw(A.convex_hull(top_ring)), corner))
    cx = sum(p[0] for p in top) / len(top)
    cy = sum(p[1] for p in top) / len(top)
    dx, dy = towards[0] - cx, towards[1] - cy
    dl = math.hypot(dx, dy) or 1
    dx, dy = dx / dl, dy / dl
    proj = [(p[0] - cx) * dx + (p[1] - cy) * dy for p in top]
    p0, p1 = min(proj), max(proj)
    ztop = lambda p: z_low + (z_high - z_low) * (((p[0] - cx) * dx + (p[1] - cy) * dy - p0) / ((p1 - p0) or 1))
    b = A.Builder(name)
    hs = [0.0, 0.05, 0.12, 0.22, 0.36, 0.52, 0.7, 0.86, 1.0]
    rings = []
    for h in hs:
        ins = inset * (1 - h) ** 2.2
        r2 = A.offset_ring(top, -ins)
        rings.append([(q[0], q[1], HULL_BOTTOM + h * (ztop(t) - HULL_BOTTOM)) for q, t in zip(r2, top)])
    b.loft(rings[:3], PANEL_UNDER)
    b.loft(rings[2:], PANEL)
    # roof: a shallow parapet lip around the sloping deck
    lip = A.offset_ring(top, -0.5)
    b.loft([[(q[0], q[1], ztop(t)) for q, t in zip(top, top)], [(q[0], q[1], ztop(t) + 0.6) for q, t in zip(top, top)]], PANEL)
    b.loft([[(q[0], q[1], ztop(t) + 0.6) for q, t in zip(top, top)], [(q[0], q[1], ztop(t) + 0.6) for q, t in zip(lip, top)]], PANEL)
    b.polygon_z(lip, lambda p: ztop(p) + 0.05, DECK)
    # underside
    b.polygon_z(A.offset_ring(top, -inset), lambda p: HULL_BOTTOM, PANEL_UNDER, up=False)
    # legs: short white columns flaring into the underside, every ~8 m along the underside edge
    under = A.offset_ring(top, -inset - 1.2)
    per = sum(math.hypot(under[(i + 1) % len(under)][0] - under[i][0], under[(i + 1) % len(under)][1] - under[i][1]) for i in range(len(under)))
    nlegs = max(4, int(per / 8))
    acc, k, target = 0.0, 0, 0.0
    for i in range(len(under)):
        a, c = under[i], under[(i + 1) % len(under)]
        l = math.hypot(c[0] - a[0], c[1] - a[1])
        while target <= acc + l and k < nlegs:
            s = (target - acc) / (l or 1)
            x, y = a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s
            b.sweep([(x, y, PODIUM_TOP), (x, y, HULL_BOTTOM - 0.6), (x, y, HULL_BOTTOM + 0.2)],
                    [(-0.45, -0.45), (0.45, -0.45), (0.45, 0.45), (-0.45, 0.45)], LEG)
            k += 1
            target = k * per / nlegs
        acc += l
    b.done()
    return ztop


# podium: the whole building outline in granite, with a dark recessed band (entrances, glazing) at the base
outline = pts("w156362159")
pod = A.Builder("podium")
pod.prism(outline, -0.6, PODIUM_TOP, GRANITE, top_mat=DECK)
inner = A.offset_ring(A.ccw(A.convex_hull(outline)), -12)
pod.done()
gl = A.Builder("podium_glass")
for i in range(len(outline)):
    a, c = outline[i], outline[(i + 1) % len(outline)]
    fr, l = A.frame_of(a, c)
    if l > 9:
        gl.obox(fr, 2.0, l - 2.0, 0.02, 0.05, 0.8, 3.4, DARK_GLASS)
gl.done()

tower_c = (5.0, -4.0)
main = pts("p775640501") + pts("p775640500")
hull("hull_main", main, 17.5, 23.5, tower_c, inset=6.0, corner=8.0)
hull("hull_north", pts("p775640498"), 15.5, 18.5, tower_c, inset=5.0, corner=7.0)
hull("hull_west", pts("p775640503"), 15.0, 17.5, tower_c, inset=4.5, corner=6.0)
# the fly tower: a white box rising out of the main hull, slightly flared, with a dark louvre band
ft = A.ccw(A.round_ring(A.ccw(pts("p775640500")), 3.0))
fb = A.Builder("fly_tower")
fb.loft([[(p[0], p[1], 20.0) for p in A.offset_ring(ft, -1.5)], [(p[0], p[1], 27.5) for p in ft]], PANEL)
fb.polygon(A.offset_ring(ft, -0.4), 27.5, DECK)
fb.loft([[(p[0], p[1], 27.5) for p in ft], [(p[0], p[1], 28.2) for p in ft]], PANEL)
fb.done()
A.export("national-theatre")
