"""Accra Academy's clock tower, Bubuashie, Accra (between the K. G. Konuah Hall and the administration block).

References (looked at only; docs/hero/accra-academy/notes.md): Wikimedia Commons "K. G. Konuah hall of Accra Academy.jpg"
and "Accra Academy Administration Block.jpg" (Osy, CC BY-SA 3.0); the satellite, looked at only, for where it stands
(at the west corner of the K. G. Konuah Hall, OSM way/452666541; the tower itself is in neither OSM nor Open
Buildings).

- A plain white square shaft with a few slit windows, its corners flaring out just under the eaves.
- A square clock face on each side near the top: a raised white panel, dot markers (larger at the quarters), black
  hands.
- A flared skirt roof of copper-red sheet with a dark fascia, rising to a smaller white lantern whose sides are
  perforated screens, under a copper-red pyramid with a ball finial and a lightning rod.
- At its foot, the school's maroon base band.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("accra-academy-tower")

WHITE = A.op("render", "#f3f2ee", rough=0.7, wear=0.25)
FACE = A.op("render", "#fbfaf6", rough=0.6, wear=0.1)
MAROON = A.op("render", "#7a2e2a", rough=0.7, wear=0.3)
COPPER = A.op("metal", "#a95a3c", rough=0.5, metal=0.4, wear=0.3)
FASCIA = A.op("render", "#3b3430", rough=0.7)
BLACK = A.op("metal", "#1d1d1d", rough=0.5, metal=0.3)
DARK = A.op("concrete", "#2b2d2f", rough=0.95)

# the tower has no footprint of its own: it stands at the anchor (the hall's west corner, from the satellite), square to
# the hall
cx, cy = 0.0, 0.0
U_ = (math.sin(math.radians(123)), math.cos(math.radians(123)))
V_ = (math.sin(math.radians(34)), math.cos(math.radians(34)))
XY = lambda u, v: (cx + U_[0] * u + V_[0] * v, cy + U_[1] * u + V_[1] * v)
P3 = lambda u, v, z: (*XY(u, v), z)
FACES = ((0.0, -1.0), (1.0, 0.0), (0.0, 1.0), (-1.0, 0.0))     # outward normals in (u, v), counter-clockwise


def square(h, z):
    """Corners of a square of half-side h at height z, counter-clockwise."""
    return [P3(-h, -h, z), P3(h, -h, z), P3(h, h, z), P3(-h, h, z)]


def on_face(k, half, s, d, z):
    """A point on face k of a square of half-side `half`: s along the face (left to right seen from outside), d out."""
    nu, nv = FACES[k]
    tu, tv = -nv, nu                                              # along the face (counter-clockwise round the tower)
    return P3(nu * (half + d) + tu * s, nv * (half + d) + tv * s, z)


def panel(bld, k, half, s0, s1, z0, z1, d, mat):
    bld.quad(on_face(k, half, s0, d, z0), on_face(k, half, s1, d, z0), on_face(k, half, s1, d, z1), on_face(k, half, s0, d, z1), mat)


b = A.Builder("accra_academy_tower")

# its foot: the maroon base band the school's buildings have
base = A.ccw([(p[0], p[1]) for p in square(2.6, 0.0)])
b.prism(base, -0.6, 0.9, MAROON)

SW = 2.5                    # the shaft's half-side
TOP = 17.0                  # the eaves
FLARE = 0.3                 # the corners flare out by this much just under them
b.loft([square(SW, z) for z in (0.9, 15.8)], WHITE)
b.loft([square(SW, 15.8), square(SW + FLARE * 0.4, 16.5), square(SW + FLARE, TOP)], WHITE)
b.face(square(SW + FLARE, TOP), WHITE)

# slit windows
for k in range(4):
    for z0, s in ((6.0, -0.6), (9.6, 0.5)):
        panel(b, k, SW, s - 0.13, s + 0.13, z0, z0 + 1.0, 0.01, DARK)

# the clock faces
ZC, R = 13.9, 1.35          # the face's centre height and half-size
for k in range(4):
    panel(b, k, SW, -R - 0.1, R + 0.1, ZC - R - 0.1, ZC + R + 0.1, 0.06, WHITE)          # the raised frame
    panel(b, k, SW, -R, R, ZC - R, ZC + R, 0.1, FACE)
    for h in range(12):
        a = math.radians(h * 30)
        sz = 0.07 if h % 3 else 0.12
        s, z = math.sin(a) * 1.0, ZC + math.cos(a) * 1.0
        panel(b, k, SW, s - sz, s + sz, z - sz, z + sz, 0.12, BLACK)
    for ang, length, w in ((math.radians(-60 + k * 7), 0.62, 0.07), (math.radians(48 + k * 11), 0.95, 0.05)):   # hands
        ds, dz = math.sin(ang), math.cos(ang)
        ps, pz = -dz, ds
        pts = [(-ps * w, -pz * w), (ps * w, pz * w), (ds * length + ps * w, dz * length + pz * w), (ds * length - ps * w, dz * length - pz * w)]
        b.face([on_face(k, SW, s, 0.14, ZC + z) for s, z in pts], BLACK)

# the skirt roof: eaves well out over the shaft, flaring up to the lantern
EAVE, LW = SW + FLARE + 0.9, 1.65
b.loft([square(EAVE, TOP - 0.25), square(EAVE, TOP)], FASCIA)
b.face(square(EAVE, TOP - 0.25)[::-1], WHITE)                                              # its soffit
b.loft([square(EAVE, TOP), square(EAVE - 0.5, TOP + 0.4), square(LW + 0.05, TOP + 1.9)], COPPER)          # kicked at the eaves, then steep

# the lantern: white, its sides perforated screens over a dark inside
LZ0, LZ1 = TOP + 1.9, TOP + 5.3
b.loft([square(LW, LZ0), square(LW, LZ1)], WHITE)
for k in range(4):
    cols, rows = 7, 11
    s0, s1, z0, z1 = -1.25, 1.25, LZ0 + 0.3, LZ1 - 0.35
    cw, rh = (s1 - s0) / cols, (z1 - z0) / rows
    for c in range(cols):
        for r in range(rows):
            off = 0.25 * cw if r % 2 else -0.25 * cw                                      # staggered openings
            a0, a1 = s0 + c * cw + 0.2 * cw + off, s0 + (c + 1) * cw - 0.2 * cw + off
            if a0 < s0 + 0.05 or a1 > s1 - 0.05:
                continue
            panel(b, k, LW, a0, a1, z0 + r * rh + 0.15 * rh, z0 + (r + 1) * rh - 0.15 * rh, 0.01, DARK)

# the lantern's pyramid roof, a ball finial and a lightning rod
PE = LW + 0.6
b.loft([square(PE, LZ1 - 0.2), square(PE, LZ1)], FASCIA)
b.face(square(PE, LZ1 - 0.2)[::-1], WHITE)
apex = P3(0.0, 0.0, LZ1 + 1.7)
ring_e, ring_m = square(PE, LZ1), square(PE * 0.6, LZ1 + 0.45)
b.loft([ring_e, ring_m], COPPER)
for i in range(4):
    b.face([ring_m[i], ring_m[(i + 1) % 4], apex], COPPER)
x, y = XY(0.0, 0.0)
b.lathe(x, y, [(0.0, LZ1 + 1.65, BLACK), (0.06, LZ1 + 1.65, BLACK), (0.22, LZ1 + 1.8, BLACK), (0.22, LZ1 + 1.95, BLACK),
               (0.06, LZ1 + 2.1, BLACK), (0.02, LZ1 + 2.9, BLACK), (0.0, LZ1 + 2.9, BLACK)], seg=10)
b.done()
A.export("accra-academy-tower")
