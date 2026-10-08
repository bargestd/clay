"""The Balme Library, University of Ghana, Legon (1959).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Balme Library of University of Ghana, Accra,
Ghana.jpg" (Rjruiziii, CC BY-SA 3.0), "The Balme Library, Legon 2.jpg" (Enock4seth, CC BY-SA 3.0). White rendered
ranges round courtyards under broad-eaved terracotta hip roofs, rows of dark-framed windows; a one-storey entrance range
with a round-arched doorway; a three-storey central block carrying the stepped clock tower (a tiled skirt roof, the
clock stage, a lantern under a pointed roof with a finial); the two wings that come forward at the ends with dark
timber-boarded upper floors. Plan from OSM (blender/sites/balme-library.json): relation/7304886 with its four courts.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("balme-library")

WALL = A.op("render", "#eeebe3", rough=0.85, wear=0.35)
PLINTH = A.op("stone", "#8b7a68", rough=0.8, wear=0.4)
TILE = A.op("tile", "#b5582f", rough=0.75, wear=0.4)
TIMBER = A.op("render", "#4a3122", rough=0.7, wear=0.35)
FRAME = A.op("render", "#5a3d2a", rough=0.6, wear=0.3)
SOFFIT = A.op("render", "#d9d3c7", rough=0.8, wear=0.4)
DOOR = A.op("render", "#6b4a33", rough=0.6, wear=0.3)
CLOCK = A.op("render", "#f4f1e8", rough=0.6, wear=0.2)
DARK = A.op("metal", "#2a2a2a", rough=0.5, metal=0.6)
GLASS = A.gl("#2a3236", 0.35)

ONE, TWO = 5.2, 8.6           # eaves of the one- and two-storey ranges


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def windows(b, ring, rows, step=3.6, w=1.5):
    """Dark-framed windows along each side of a counter-clockwise ring: rows = [(sill, head), ...]."""
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        fr, l = A.frame_of(a, c)
        n = int((l - 1.5) // step)
        for k in range(n):
            s = (l - (n - 1) * step) / 2 + k * step
            for z0, z1 in rows:
                b.obox(fr, s - w / 2 - 0.12, s + w / 2 + 0.12, -0.02, 0.08, z0 - 0.12, z1 + 0.12, FRAME)
                b.obox(fr, s - w / 2, s + w / 2, 0.0, 0.1, z0, z1, GLASS)
                b.obox(fr, s - 0.04, s + 0.04, 0.0, 0.14, z0, z1, FRAME)


def range_(b, r, eaves, rows, timber=False, pitch=0.5, over=1.3):
    """A rendered range: plinth, walls, windows, (timber upper floor), broad-eaved hip roof."""
    r = A.ccw(r)
    b.prism(r, -0.5, 0.6, PLINTH)
    b.prism(r, 0.6, eaves, WALL)
    if timber:
        for i in range(4):
            a, c = r[i], r[(i + 1) % 4]
            fr, l = A.frame_of(a, c)
            b.obox(fr, -0.05, l + 0.05, -0.05, 0.12, 4.6, eaves, TIMBER)
    windows(b, r, rows)
    w = min(math.dist(r[0], r[1]), math.dist(r[1], r[2]))
    b.hip_roof(r, eaves, (w / 2 + over) * pitch, over, TILE, fascia=FRAME)


R1 = [(1.0, 3.2)]
R2 = [(1.0, 3.2), (5.0, 7.2)]
b = A.Builder("ranges")
# the spine and the north block round its three courts
range_(b, rect(-80.1, -7.3, 80.2, 7.3), TWO, R2)
range_(b, rect(-64.9, 23.0, 65.3, 32.9), TWO, R2)
for x0, x1 in ((-64.9, -50.7), (-29.7, -15.0), (13.8, 28.7), (51.3, 65.3)):
    range_(b, rect(x0, 7.3, x1, 23.0), TWO, R2)
range_(b, rect(65.3, 18.7, 71.1, 27.4), ONE, R1)
# the wings that come forward at the ends: timber-boarded upper floors
range_(b, rect(-64.8, -32.5, -50.7, -7.3), TWO, R2, timber=True)
range_(b, rect(51.3, -32.4, 65.3, -7.3), TWO, R2, timber=True)
# the south court: one-storey ranges, the entrance range in the middle of the front
range_(b, rect(-29.7, -36.6, -15.0, -23.6), ONE, R1)
range_(b, rect(13.8, -36.6, 28.7, -23.6), ONE, R1)
range_(b, rect(-29.7, -23.6, -15.0, -7.3), ONE, R1)
range_(b, rect(13.9, -23.6, 28.7, -7.3), ONE, R1)
b.done()

# entrance range: a storey and a half, the round-arched doorway, steps
e = A.Builder("entrance")
er = rect(-15.0, -32.2, 13.8, -23.6)
e.prism(A.ccw(er), -0.5, 0.6, PLINTH)
e.prism(A.ccw(er), 0.6, 6.4, WALL)
e.hip_roof(A.ccw(er), 6.4, 3.0, 1.3, TILE, fascia=FRAME)
front = ((-15.0, -32.2), (13.8, -32.2))          # travelling east: the outward normal faces south
fr, l = A.frame_of(*front)
mid = l / 2
# arched doorway: a dark recess with a timber door, a rendered surround
r = 2.1
arch = [(mid - r, 0.6), (mid + r, 0.6), (mid + r, 3.6)] + [(mid + r * math.cos(math.pi * k / 10), 3.6 + r * math.sin(math.pi * k / 10)) for k in range(1, 10)] + [(mid - r, 3.6)]
(ox, oy), (tx, ty), (nx, ny) = fr
P = lambda s, z, d: (ox + tx * s + nx * d, oy + ty * s + ny * d, z)
pts = [P(s, z, 0.06) for s, z in arch]
flip = (tx * ny - ty * nx) > 0
e.face(pts[::-1] if flip else pts, DOOR)
e.obox(fr, mid - r - 0.5, mid + r + 0.5, 0, 0.25, 0.6, 1.0, WALL)
for k in range(3):
    e.obox(fr, mid - 6 - k, mid + 6 + k, 0, 1.2 + k * 1.2, 0.6 - 0.2 * (k + 1), 0.6 - 0.2 * k, PLINTH, skip_bottom=False)
for s in (mid - 6.5, mid + 6.5):
    e.obox(fr, s - 0.9, s + 0.9, 0, 0.1, 1.2, 3.4, GLASS)
    e.obox(fr, s - 1.0, s + 1.0, -0.02, 0.06, 1.1, 3.5, FRAME)
e.done()

# the central block, three storeys under a broad hip roof, a row of small windows under the eave
c = A.Builder("central_block")
cr = A.ccw(rect(-11.1, -10.7, 9.8, 11.2))
c.prism(cr, -0.5, 14.6, WALL)
windows(c, cr, [(11.2, 12.6)], step=2.4, w=1.0)
c.hip_roof(cr, 14.6, 4.0, 1.6, TILE, fascia=FRAME)
c.done()

# the clock tower: a white shaft, a tiled skirt, the clock stage with a small balcony, a lantern, a pointed roof, a finial
t = A.Builder("clock_tower")
tx0, ty0 = -0.65, 0.25
sq = lambda h: A.ccw(rect(tx0 - h, ty0 - h, tx0 + h, ty0 + h))
t.prism(sq(3.6), 14.6, 23.4, WALL)
windows(t, sq(3.6), [(20.0, 21.8)], step=2.2, w=0.8)
t.hip_roof(sq(3.6), 23.4, 1.6, 1.4, TILE, fascia=FRAME)
t.prism(sq(2.7), 23.4, 30.0, WALL)
for i in range(4):
    a, cc = sq(2.7)[i], sq(2.7)[(i + 1) % 4]
    fr, l = A.frame_of(a, cc)
    (ox, oy), (tx, ty), (nx, ny) = fr
    flip = (tx * ny - ty * nx) > 0
    for rr, mat, d in ((1.25, DARK, 0.04), (1.05, CLOCK, 0.08)):
        ring = [(ox + tx * (l / 2 + rr * math.cos(2 * math.pi * k / 20)) + nx * d,
                 oy + ty * (l / 2 + rr * math.cos(2 * math.pi * k / 20)) + ny * d, 27.2 + rr * math.sin(2 * math.pi * k / 20)) for k in range(20)]
        t.face(ring[::-1] if flip else ring, mat)
    t.obox(fr, l / 2 - 0.05, l / 2 + 0.05, 0.08, 0.14, 27.2, 28.1, DARK)
    t.obox(fr, -0.6, l + 0.6, 0, 0.6, 25.0, 25.25, WALL, skip_bottom=False)    # balcony slab
    t.obox(fr, -0.6, l + 0.6, 0.5, 0.6, 25.25, 26.1, FRAME)                    # balustrade
t.hip_roof(sq(2.7), 30.0, 0.9, 0.9, TILE, fascia=FRAME)
t.prism(sq(1.7), 30.0, 32.8, WALL)
windows(t, sq(1.7), [(30.7, 32.2)], step=1.6, w=0.7)
t.hip_roof(sq(1.7), 32.8, 3.8, 0.7, TILE, fascia=FRAME)
fx, fy = tx0, ty0
t.sweep([(fx, fy, 36.4), (fx, fy, 38.8)], [(-0.07, -0.07), (0.07, -0.07), (0.07, 0.07), (-0.07, 0.07)], DARK)
t.lathe(fx, fy, [(0.0, 37.4, DARK), (0.22, 37.6, DARK), (0.0, 37.8, DARK)], seg=8)
t.done()
A.export("balme-library")
