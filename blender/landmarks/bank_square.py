"""The Bank Square, the Bank of Ghana's head office, North Ridge, Accra (Adjaye Associates, completed 2024).

References (looked at only; docs/hero/circle/notes.md): Wikimedia Commons "DJI 0062-Enhanced-NR.jpg" (Peoplelikeme2000,
CC BY-SA 4.0, a night aerial from the north, Nov 2024); the Daily Graphic's photo of the tower (18 Nov 2024);
Wikipedia "The Bank Square" (the Tower 100 m and 22 floors, the Urban Block nine storeys, the Amenity Pavilion six
storeys). Outlines from OSM (blender/sites/bank-square.json).

- The Tower and the Urban Block share one facade: a deep grid of warm beige precast piers, each tapering from the
  facade to a narrow face, with a spandrel at every floor and tall narrow windows set back between them. A crown of
  taller openings (the lantern, lit at night) on both. The ground floors stand back behind the piers as colonnades.
- The east block (the Amenity Pavilion of six storeys) in closer, thinner fins of the same precast.
- The flat-roofed pavilions on slim columns: the entrance pavilion towards the north-east road with a round oculus,
  and the canopy over the south court (OSM's "Amenity Pavillion", building=roof).
- A solar canopy over the Urban Block's roof; a precast wall with vertical ribs round the site, gatehouses at the
  gates (left for later); the court paved.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("bank-square")

PRECAST = A.op("precast", "#d3c7b2", rough=0.75, wear=0.15)
PRECAST_DARK = A.op("precast", "#bfb19a", rough=0.8, wear=0.2)
LANTERN = A.op("render", "#ecd6a4", rough=0.6)
GLASS = A.gl("#6f838d", 0.5, rooms=True)
LOBBY = A.gl("#9db0b6", 0.3)
BRONZE = A.op("metal", "#3b342d", rough=0.4, metal=0.6)
SOLAR = A.op("metal", "#1d2836", rough=0.25, metal=0.6)
STEEL = A.op("metal", "#8d9296", rough=0.4, metal=0.7)
ROOF = A.op("concrete", "#a7a39b", rough=0.9, wear=0.4)
PAVING = A.op("stone", "#d8d2c6", rough=0.8, wear=0.3)

b = A.Builder("bank_square")
g = A.Builder("bank_square_glass")
gr = A.Builder("drape_bank_square_ground")


def ring_of(osm_id):
    return A.ccw(A.outline(S, osm_id))


def tapered_pier(fr, s, z0, z1, depth, back_w, face_w, mat):
    """A pier standing out of the facade, wide where it meets the wall and narrow at its face."""
    (o, t, nn) = fr
    P = lambda ss, d, z: (o[0] + t[0] * ss + nn[0] * d, o[1] + t[1] * ss + nn[1] * d, z)
    bl, br, fl, fr_ = P(s - back_w / 2, 0, 0), P(s + back_w / 2, 0, 0), P(s - face_w / 2, depth, 0), P(s + face_w / 2, depth, 0)
    pts = [bl, fl, fr_, br]
    for a, c in ((0, 1), (1, 2), (2, 3)):
        b.quad((pts[a][0], pts[a][1], z0), (pts[c][0], pts[c][1], z0), (pts[c][0], pts[c][1], z1), (pts[a][0], pts[a][1], z1), mat)
    b.face([(p[0], p[1], z1) for p in pts], mat)


def precast_block(ring, ground, floors, fh, crown, pier=2.1, depth=0.9, back_w=1.1, face_w=0.4):
    """Walls, windows, spandrels, the tapered piers, the colonnade at the ground and the lantern crown; returns the
    height of the roof."""
    top = ground + floors * fh
    roof = top + crown
    b.prism(A.offset_ring(ring, -1.2), 0.0, roof - 0.6, PRECAST_DARK)          # the body behind the glass
    b.prism(A.offset_ring(ring, -2.4), top, roof - 0.6, LANTERN)               # the lit back wall of the lantern
    for i in range(len(ring)):
        fr, l = A.frame_of(ring[i], ring[(i + 1) % len(ring)])
        nb = max(2, round(l / pier))
        ss = [k * l / nb for k in range(nb + 1)]
        (o, t, nn) = fr
        Q = lambda s_, d, z: (o[0] + t[0] * s_ + nn[0] * d, o[1] + t[1] * s_ + nn[1] * d, z)
        # the ground floor's glass stands far back behind the colonnade
        g.quad(Q(0, -3.0, 0.0), Q(l, -3.0, 0.0), Q(l, -3.0, ground - 0.6), Q(0, -3.0, ground - 0.6), LOBBY)
        for f in range(floors):
            z = ground + f * fh
            g.quad(Q(0, -0.3, z + 0.95), Q(l, -0.3, z + 0.95), Q(l, -0.3, z + fh - 0.25), Q(0, -0.3, z + fh - 0.25), GLASS)
            b.obox(fr, 0.0, l, -0.3, 0.8, z - 0.25, z + 0.9, PRECAST, skip_bottom=False)                     # spandrel
        b.obox(fr, 0.0, l, -3.0, 0.45, ground - 0.6, ground - 0.25, PRECAST, skip_bottom=False)            # soffit band
        b.obox(fr, 0.0, l, -0.3, 0.6, roof - 0.9, roof, PRECAST, skip_bottom=False)                        # lintel at the top
        for s in ss:
            tapered_pier(fr, s, 0.0, roof - 0.9, depth, back_w, face_w, PRECAST)
    b.prism(A.offset_ring(ring, -0.3), roof - 0.15, roof + 1.0, PRECAST)
    b.polygon(A.offset_ring(ring, -0.3), roof - 0.1, ROOF)
    return roof


def flat_pavilion(ring, h, oculus=None):
    """A thin flat roof with a bronze fascia on slim columns; an optional round opening."""
    if oculus:
        cx, cy, r = oculus
        hole = [(cx + r * math.cos(2 * math.pi * k / 24), cy + r * math.sin(2 * math.pi * k / 24)) for k in range(24)]
        b.polygon_holes(ring, [A.ccw(hole)[::-1]], h + 0.9, ROOF)
        b.polygon_holes(ring, [A.ccw(hole)[::-1]], h, PRECAST)
        b.prism(A.ccw(hole)[::-1], h, h + 0.9, BRONZE)
    else:
        b.prism(ring, h, h + 0.9, BRONZE, ROOF, bottom=True)
    b.prism(ring, h, h + 0.9, BRONZE)
    inner = A.offset_ring(ring, -3.0)
    for i in range(len(inner)):
        fr, l = A.frame_of(inner[i], inner[(i + 1) % len(inner)])
        n = max(1, round(l / 7.5))
        for k in range(n):
            s = k * l / n
            b.obox(fr, s - 0.25, s + 0.25, -0.25, 0.25, 0.0, h, PRECAST)


# ------------------------------------------------------------------------------------------------ the buildings
tower = ring_of("w1336499411")
urban = ring_of("w1336499414")
east = ring_of("w1336499413")
canopy = ring_of("w1336499412")

TOWER_TOP = precast_block(tower, ground=6.5, floors=20, fh=4.05, crown=9.0)                 # about 100 m
URBAN_TOP = precast_block(urban, ground=6.5, floors=8, fh=4.05, crown=5.0)
precast_block(east, ground=5.5, floors=5, fh=4.1, crown=0.0, pier=1.0, depth=0.7, back_w=0.45, face_w=0.18)

# the solar canopy over the Urban Block's roof, on posts
sol = A.offset_ring(urban, -2.5)
for i in range(len(sol)):
    fr, l = A.frame_of(sol[i], sol[(i + 1) % len(sol)])
    for k in range(max(1, round(l / 8.0)) + 1):
        s = k * l / max(1, round(l / 8.0))
        b.obox(fr, s - 0.15, s + 0.15, -0.15, 0.15, URBAN_TOP + 1.0, URBAN_TOP + 4.0, STEEL)
b.prism(sol, URBAN_TOP + 4.0, URBAN_TOP + 4.3, STEEL, SOLAR, bottom=True)

# the pavilions: the canopy over the south court, and the entrance pavilion towards the north-west road
flat_pavilion(canopy, 6.5)
tc = (sum(p[0] for p in tower) / 4, sum(p[1] for p in tower) / 4)
# the tower's north-east face, towards the road: its outward normal, and the pavilion out in front of it
k_nw = max(range(4), key=lambda i: ((tower[i][0] + tower[(i + 1) % 4][0]) / 2 - tc[0]) + ((tower[i][1] + tower[(i + 1) % 4][1]) / 2 - tc[1]))
(o, t, nn), l = A.frame_of(tower[k_nw], tower[(k_nw + 1) % 4])
mid = (o[0] + t[0] * l / 2 + nn[0] * 24.0, o[1] + t[1] * l / 2 + nn[1] * 24.0)
ent = A.ccw([(mid[0] + t[0] * su + nn[0] * sv, mid[1] + t[1] * su + nn[1] * sv) for su, sv in ((-15, -8), (15, -8), (15, 8), (-15, 8))])
flat_pavilion(ent, 7.0, oculus=(mid[0], mid[1], 2.6))
# glass walls under the entrance pavilion
g.prism(A.offset_ring(ent, -4.0), 0.0, 6.9, LOBBY)

# ------------------------------------------------------------------------------------------------ the site
site = A.ccw(next(f for f in S["features"] if f["id"] == "w1336499415")["rings"][0]["outer"])
site = [tuple(p) for p in site]
for i in range(len(site)):
    fr, l = A.frame_of(site[i], site[(i + 1) % len(site)])
    b.obox(fr, 0.0, l, -0.25, 0.0, -0.6, 3.0, PRECAST_DARK)
    for k in range(int(l / 1.2) + 1):
        s = k * l / int(l / 1.2)
        b.obox(fr, s - 0.12, s + 0.12, 0.0, 0.18, -0.6, 3.0, PRECAST)
    b.obox(fr, 0.0, l, -0.3, 0.25, 3.0, 3.25, PRECAST, skip_bottom=False)
b.done()
g.done()

# the court: paving over the whole site (draped, cut fine to follow the ground)
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402


def fine(bld, outer, z, mat, maxe=8.0):
    loops = [[Vector((p[0], p[1], 0.0)) for p in outer]]
    flat = loops[0]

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


fine(gr, A.offset_ring(site, -0.3), 0.12, PAVING)
gr.done()
A.export("bank-square")
