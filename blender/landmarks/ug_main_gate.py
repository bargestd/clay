"""The University of Ghana's main gate at Legon and its forecourt, on Dr. J.B. Danquah Avenue west of the Legon roundabout
on the N4: the gatehouse, its two links, the two long wings beside the carriageways, and the garden between the
carriageways from the gate to the roundabout.

References (looked at only, nothing traced or kept): Kobina's pictures of 12 Oct 2026: the gate and the forecourt from the
lawns (three photographs), a 1950s postcard of the gate over the pool, the gatehouse head-on, a sign wall, and Street View
of Sept 2024 from the roundabout. OSM (blender/sites/ug-main-gate.json): the gatehouse (way/320073867), the south wing
(way/452701541, "Ghana Dance Ensemble"), the two carriageways and the road across in front of the gate; Open Buildings
for the north wing and the paved court round the pool (both dropped in the registry).

Seen in the pictures:
- The gatehouse: white, a red-brown plinth, two solid ends and an open portal between them of three bays on two slender
  square columns a face, a beam with a thin slab over the columns, panels of dark fretwork above it (pale lines on a
  dark ground), a round window high on each solid end over a tall barred one. The roof is one shallow pitch each way with deep eaves and verges: the
  head-on picture and the postcard both show the ridge as long as the eaves, so it is gabled north and south, not hipped.
- A lower link each side with small high windows, then the carriageway, then a long single-storey wing: white, the same
  plinth, a gabled tile roof with dark barge boards, a row of dark louvred shutters, one in the gable end.
- The garden: lawns on terraces held by rubble-stone walls with pale copings, a long basin in pale tile with fountain
  jets on the axis, paved steps, a row of seven flagpoles each side (Ghana's flag nearest the gate, a light blue one at
  the far end), white globe lamps, small palms and conifers; at the roundabout end a paved walk between low walls, a
  tall conifer each side, the two black granite sign walls under small tiled roofs with royal palms behind, and a
  forecourt of brick pavers with bollards.

Inferred, not seen:
- The gatehouse's north and south end walls (plain gables), its west face (taken as the east face again), the passage's
  ceiling, and the wings' far sides and west ends.
- Sizes: the gatehouse is 18.8 m by 9.6 m here (OSM draws 20 m by 10 m, probably round the eaves); heights are scaled
  from the pictures by its width (walls 6.3 m, ridge 8.35 m). The links are 2.4 m wide, about half what the pictures
  show, because the carriageways as mapped pass 15.9 m from the axis and leave no more.
- The ground: the pictures show the land falling about a metre from the gate to the roundabout, the pool court a few
  steps below the lawns. The game's ground here is level, so the court stands 0.5 m and the upper lawns 1.0 m above it.
- The plan of the garden east of the pool (the lawns, where the lamps and the small trees stand) is laid out from the
  pictures' composition, not surveyed. The lettering on the sign walls is blocks of gold, not letters; flags are plain
  bands of their colours; the water is a glossy pale blue surface and the fountain white plumes.
- The gatekeepers' booths and the piers stand beyond each carriageway, by the wings: the pictures show white booths
  and piers by the vehicle gates, on the links' side, where the carriageways as mapped leave no room.

How it stands in the game: the gatehouse and each wing are rigid on the mean ground under them (ground-mid* groups; their
plinths run deep), the garden and the apron are draped on the terrain, and every post, wall and trunk is checked against
the carriageways as drawn and the 31.3 m kept clear round the roundabout's middle (check()). Fretwork, shutters, poles, lamp heads, conifers and palm
crowns are placed parts (PARTS, put()): drawn into the model's meshes, or instanced under an Empty named perch_ug when
INSTANCED is set.
"""
import json
import math
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402

A.reset()
S = A.site("ug-main-gate")

WHITE = A.op("render", "#f4f2ec", rough=0.75, wear=0.25)
CEIL = A.op("render", "#7d7972", rough=0.9, wear=0.1)
SOFFIT = A.op("render", "#4a3a30", rough=0.85, wear=0.1)
PLINTH = A.op("render", "#a2452f", rough=0.8, wear=0.35)
TILE = A.op("tile", "#c8643a", rough=0.75, wear=0.35)
TIMBER = A.op("render", "#2b221d", rough=0.7, wear=0.2)
FRETL = A.op("render", "#d8d1c0", rough=0.8, wear=0.1)
LOUVRE = A.op("louvre", "#2c2a28", rough=0.7, metal=0.0, wear=0.2)
DARK = A.op("concrete", "#1f2123", rough=0.95)
STONE = A.op("stone", "#b5804f", rough=0.9, wear=0.4)
COPING = A.op("concrete", "#ddd3bc", rough=0.8, wear=0.3)
PAVE = A.op("stone", "#d2bd95", rough=0.85, wear=0.35)
BASIN = A.op("tile", "#ece6d6", rough=0.5, wear=0.15)
WATER = A.op("tile", "#62bccb", rough=0.12, wear=0.0)          # seen from above as much as across: opaque, glossy
JET = A.op("render", "#f6fafb", rough=0.4, wear=0.0)
LAWN = A.op("render", "#5b8540", rough=0.95, wear=0.1)
BRICKPAVE = A.op("brick", "#a8604a", rough=0.9, wear=0.4)
ASPHALT = A.op("concrete", "#5d5c5a", rough=0.95, wear=0.3)
KERB = A.op("render", "#eceae3", rough=0.8)
GRANITE = A.op("stone", "#1c1d20", rough=0.25, wear=0.05)
GOLD = A.op("metal", "#c9a13c", rough=0.35, metal=0.9)
STEEL = A.op("metal", "#d9dad8", rough=0.45, metal=0.6)
GLOBE = A.op("render", "#fbf8ec", rough=0.4, wear=0.0)
LEAF = A.op("render", "#2f5d2c", rough=0.95)
FROND = A.op("render", "#6f9a36", rough=0.9)
TRUNK = A.op("render", "#8d8375", rough=0.95)
FL = {k: A.op("render", c, rough=0.8, wear=0.0) for k, c in (("red", "#ce1126"), ("gold", "#fcd116"), ("green", "#006b3f"), ("black", "#111111"),
                                                             ("white", "#f4f4f2"), ("blue", "#1f4fa0"), ("sky", "#5aa9dc"), ("yellow", "#f2c21a"))}

PLACE = []

AY = -2.8                                                           # the axis: the gate, the pool and the walk lie on y = AY
ROUND = (4425.3 - S["anchor"][0], 4497.5 - S["anchor"][1])          # the middle of the Legon roundabout (pipeline cuts.py)
LIMIT = 31.3                                                        # nothing nearer its middle: its walkway ends at 31 m
KEEP = LIMIT + 0.2                                                  # the pavers' edge (their kerb stands 0.18 m beyond it)
ZB = -2.4                                                           # how far walls run below their floor


def Y(v):
    return AY + v


# ------------------------------------------------------------------------------------------------ the roads to keep off
# The carriageways as the roads stage draws them (tools/hero/ug_gate_roads.py; OSM's lines in the site file are not where
# the rebuilt roundabout's arms run): pieces of centre line with their widths.
AXES = [(a["w"], [tuple(p) for p in a["line"]]) for a in json.load(open(A.ROOT / "blender/sites/ug-main-gate-roads.json"))["axes"]]


def arm(x0, x1, y0, y1, along_x=True):
    """The centre line of one 5.4 m carriageway inside a box, from the pieces that run its way."""
    pts = set()
    for w, line in AXES:
        ew = abs(line[-1][0] - line[0][0]) > 3 * abs(line[-1][1] - line[0][1])
        if w == 5.4 and ew == along_x:
            pts.update(q for q in line if x0 <= q[0] <= x1 and y0 <= q[1] <= y1)
    return sorted(pts) if along_x else sorted(pts, key=lambda q: q[1])


RS, RN = arm(-22.0, 104.5, -21.0, -14.5), arm(-9.0, 103.0, 11.5, 16.0)      # the avenue's south and north carriageways
RX = arm(25.5, 28.0, -19.0, 14.0, along_x=False)                    # the road across in front of the gate
HALF = 2.7                                                          # half of each (5.4 m)
assert len(RS) > 8 and len(RN) > 8 and len(RX) > 3, "the avenue's carriageways were not found: rerun tools/hero/ug_gate_roads.py"


def y_at(line, x):
    pts = sorted(line)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[0][1] if x < pts[0][0] else pts[-1][1]


def road_gap(x, y):
    """Metres from (x, y) to the nearest carriageway's edge."""
    best = 1e9
    for w, line in AXES:
        for (ax, ay), (bx, by) in zip(line, line[1:]):
            dx, dy = bx - ax, by - ay
            q = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy or 1.0)))
            best = min(best, math.hypot(x - ax - dx * q, y - ay - dy * q) - w / 2)
    return best


def check(x, y, what, need=0.75):
    """Every post, wall and trunk is kept off the carriageways, their drains (0.6 m beyond the edge) and the roundabout."""
    g = road_gap(x, y)
    assert g >= need, f"{what} at ({x:.1f}, {y:.1f}) is {g:.2f} m from a carriageway"
    assert math.hypot(x - ROUND[0], y - ROUND[1]) >= LIMIT, f"{what} at ({x:.1f}, {y:.1f}) is within {LIMIT} m of the roundabout's middle"


KS = lambda x: y_at(RS, x) + HALF + 1.05                            # the island's kerbs: past each carriageway's drain
KN = lambda x: y_at(RN, x) - HALF - 1.05


# ------------------------------------------------------------------------------------------------ shared shapes
def box_tris(x0, y0, z0, x1, y1, z1, bottom=False):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    tris = []
    for f in [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else []):
        pts = [v[i] for i in f]
        c = [sum(p[k] for p in pts) / 4 for k in range(3)]
        pts = [tuple(p[k] + (c[k] - p[k]) * 4e-4 for k in range(3)) for p in pts]      # faces apart: flat shading
        tris += [[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]]
    return tris


def lathe_tris(profile, seg, cx=0.0, cy=0.0):
    """Triangles of a surface of revolution about the vertical through (cx, cy): profile = [(radius, z), ...]."""
    rings = [[(cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg), z) for k in range(seg)] for r, z in profile]
    tris = []
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            tris += [[r0[i], r0[j], r1[j]], [r0[i], r1[j], r1[i]]]
    return tris


# The parts that repeat, as triangles in their own frames; `put` places one. They are drawn into the model's meshes
# rather than instanced: the loader gives each instanced part a draw of its own in every pass (six parts: 21 draws a
# frame on High against 3), and here nothing repeats more than 70 times. Measured in the forecourt at street level
# (tools/profile.mjs, 12 Oct 2026, M3 Pro, 1080p): on Ultra the model costs 1.3 ms a frame this way and 1.5 ms instanced;
# on High neither can be told from the model hidden. Instanced, the file is 210 kB smaller (UG_GATE_INSTANCED=1).
INSTANCED = os.environ.get("UG_GATE_INSTANCED") == "1"

# a module of the fretwork over the portal (unit square in x and z): a frame, a broken square inside it and a bar in the
# middle, tied to the frame. The pictures show it as pale lines on a dark panel (the gaps of a heavy dark lattice), so
# the lines are pale bars on both sides of a dark sheet (at y = -0.025)
_t = 0.07
_bars = [(0, 0, 1, _t), (0, 1 - _t, 1, 1), (0, _t, _t, 1 - _t), (1 - _t, _t, 1, 1 - _t),
         (0.2, 0.74, 0.8, 0.8), (0.2, 0.2, 0.8, 0.26), (0.2, 0.26, 0.26, 0.56), (0.74, 0.44, 0.8, 0.74),
         (0.38, 0.47, 0.62, 0.53), (_t, 0.47, 0.2, 0.53), (0.8, 0.47, 1 - _t, 0.53), (0.47, 0.8, 0.53, 1 - _t), (0.47, _t, 0.53, 0.2),
         (0.38, 0.26, 0.44, 0.47), (0.56, 0.53, 0.62, 0.74)]
_in = lambda q: 0.09 + 0.82 * q


def flat_tris(x0, z0, x1, z1, y):
    return [[(x0, y, z0), (x1, y, z0), (x1, y, z1)], [(x0, y, z0), (x1, y, z1), (x0, y, z1)]]


_globe = lambda cx, cz: lathe_tris([(0.0, cz - 0.21), (0.15, cz - 0.15), (0.21, cz), (0.15, cz + 0.15), (0.0, cz + 0.21)], 6, cx)
def crown_tris():
    """A palm's crown of unit radius: fronds arching out and drooping all round, shorter ones standing in the middle."""
    tris = []
    kinds = [(11, 0.0, [(0.04, 0.0, 0.1), (0.42, 0.34, 0.2), (0.82, 0.24, 0.18), (1.12, -0.22, 0.03)]),
             (11, 0.5, [(0.04, -0.04, 0.1), (0.46, 0.08, 0.2), (0.84, -0.2, 0.17), (1.02, -0.62, 0.03)]),
             (5, 0.3, [(0.03, 0.05, 0.08), (0.2, 0.5, 0.17), (0.42, 0.82, 0.13), (0.62, 0.8, 0.02)])]
    for n, turn, spine in kinds:
        for k in range(n):
            a = 2 * math.pi * (k + turn) / n
            ux, uy = math.cos(a), math.sin(a)
            px, py = -uy, ux
            edge = [((ux * r - px * w / 2, uy * r - py * w / 2, z), (ux * r + px * w / 2, uy * r + py * w / 2, z)) for r, z, w in spine]
            for (a0, b0), (a1, b1) in zip(edge, edge[1:]):
                tris += [[a0, b0, b1], [a0, b1, a1]]
    return tris


PARTS = {
    "fret": ([t for x0, z0, x1, z1 in _bars for y in (-0.05, 0.0) for t in flat_tris(_in(x0), _in(z0), _in(x1), _in(z1), y)], FRETL),
    # a louvred shutter, a barred window or a door (unit frame: x along the wall, z up, outwards -y)
    "shutter": (flat_tris(0, 0, 1, 1, -0.04), LOUVRE),
    # a post of unit radius and height: flagpoles, lamp posts, bollards
    "pole": (lathe_tris([(1.0, 0.0), (1.0, 1.0), (0.0, 1.0)], 6), STEEL),
    # a lamp's head: three white globes on short arms, from the top of its post
    "lamp": (_globe(0.0, 0.3) + _globe(-0.5, -0.05) + _globe(0.5, -0.05) + box_tris(-0.5, -0.025, -0.38, 0.5, 0.025, -0.33)
             + box_tris(-0.52, -0.02, -0.38, -0.48, 0.02, -0.2) + box_tris(0.48, -0.02, -0.38, 0.52, 0.02, -0.2), GLOBE),
    # a conifer of unit height (also, squashed, a clipped shrub)
    "conifer": (lathe_tris([(0.0, 0.02), (0.2, 0.1), (0.25, 0.3), (0.16, 0.65), (0.06, 0.9), (0.0, 1.0)], 7), LEAF),
    "crown": (crown_tris(), FROND),
}
GARDEN = "drape_ug"                                                 # parts in the garden follow the terrain; a building's stand with it


def put(kind, group, loc, rot=0.0, scale=(1.0, 1.0, 1.0)):
    PLACE.append((kind, group, loc, rot, scale))


def on_wall(fr, s, z, w, h, kind, group, d=0.0, depth=1.0):
    (o, t, nn) = fr
    put(kind, group, (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z), math.atan2(t[1], t[0]), (w, depth, h))


def gable(b, org, u, s0, s1, half, eave, t, z_wall, thick=0.12):
    """A gabled tile roof: the ridge along unit vector u through org from s0 to s1 (verges included), each slope running
    out to half + eave; its top is z_wall high over the wall line. Returns the ridge's height."""
    w = (-u[1], u[0])
    zr = z_wall + t * half
    E = half + eave
    ze = zr - t * E
    P = lambda s, d, z: (org[0] + u[0] * s + w[0] * d, org[1] + u[1] * s + w[1] * d, z)
    for sg in (-1, 1):
        b.quad(P(s0, sg * E, ze), P(s1, sg * E, ze), P(s1, 0, zr), P(s0, 0, zr), TILE)
        b.quad(P(s0, sg * E, ze - thick), P(s1, sg * E, ze - thick), P(s1, 0, zr - thick), P(s0, 0, zr - thick), SOFFIT)
        b.quad(P(s0, sg * E, ze - thick - 0.06), P(s1, sg * E, ze - thick - 0.06), P(s1, sg * E, ze + 0.02), P(s0, sg * E, ze + 0.02), TIMBER)
        for s in (s0, s1):                                          # barge boards
            b.quad(P(s, sg * E, ze - thick - 0.1), P(s, 0, zr - thick - 0.1), P(s, 0, zr + 0.02), P(s, sg * E, ze + 0.02), TIMBER)
    return zr


# ------------------------------------------------------------------------------------------------ the gatehouse
CX = 0.43                                                           # its middle (OSM)
XW, XE = CX - 4.8, CX + 4.8                                         # west and east faces
HW = 9.4                                                            # half its width, north to south
PW = 4.5                                                            # half the portal
COL = 2.45                                                          # the columns, either side of the axis
ZE = 6.3                                                            # the wall head under the eaves
PITCH = 1.0 / 3.0
FR, FW = 0.35, 0.5                                                  # the roadway and the side walks through the portal: over the
#                                                                     ground on the uphill side while it slopes under the gatehouse

g = A.Builder("ground-midugpav-gatehouse")
# the roof first: its ridge height shapes the end walls
ZR = gable(g, (CX, AY), (0.0, 1.0), -HW - 1.25, HW + 1.25, 4.8, 1.4, PITCH, ZE + 0.45)
WT = ZE + 0.45 - 0.12 + 0.02                                        # walls end just inside the roof
for sg in (-1, 1):
    v0, v1 = sorted((sg * PW, sg * HW))
    g.box(XW, Y(v0), 0.9, XE, Y(v1), WT, WHITE)
    g.box(XW - 0.03, Y(v0) - (0.03 if sg < 0 else 0.0), ZB, XE + 0.03, Y(v1) + (0.03 if sg > 0 else 0.0), 0.9, PLINTH)
    g.face([(XW, Y(sg * HW), WT), (XE, Y(sg * HW), WT), (CX, Y(sg * HW), ZR - 0.12)], WHITE)       # the gable
    vc = sg * (PW + HW) / 2
    for x, out in ((XE, 1), (XW, -1)):
        # the round window high up, a lantern under it
        ring = [(x + out * 0.02, Y(vc) + 0.48 * math.cos(2 * math.pi * k / 14), 5.55 + 0.48 * math.sin(2 * math.pi * k / 14)) for k in range(14)]
        g.face(ring, LOUVRE)
        x0, x1 = sorted((x, x + out * 0.14))
        g.box(x0, Y(vc) - 0.1, 4.3, x1, Y(vc) + 0.1, 4.62, COPING, skip_bottom=False)
    # doors off the passage
    for x in (CX - 2.3, CX + 2.3):
        g.quad((x - 0.5, Y(sg * (PW - 0.02)), FW), (x + 0.5, Y(sg * (PW - 0.02)), FW), (x + 0.5, Y(sg * (PW - 0.02)), FW + 2.15), (x - 0.5, Y(sg * (PW - 0.02)), FW + 2.15), DARK)
    # the raised walk through each side bay, a ramp down at either end
    w0, w1 = sorted((sg * (COL - 0.2), sg * PW))
    g.box(XW, Y(w0), ZB, XE, Y(w1), FW, PLINTH)
    for x, out in ((XE, 1), (XW, -1)):
        g.quad((x, Y(w0), FW), (x + out * 3.6, Y(w0), -0.7), (x + out * 3.6, Y(w1), -0.7), (x, Y(w1), FW), PAVE)
# the roadway through the middle bay and its ramps
g.box(XW, Y(-COL + 0.2), ZB, XE, Y(COL - 0.2), FR, ASPHALT)
for x, out in ((XE, 1), (XW, -1)):
    g.quad((x, Y(-COL + 0.2), FR), (x + out * 5.5, Y(-COL + 0.2), -0.7), (x + out * 5.5, Y(COL - 0.2), -0.7), (x, Y(COL - 0.2), FR), ASPHALT)
# the portal on each face: columns, the beam and its thin slab, posts between the fret panels, the head band
for x, out in ((XE, 1), (XW, -1)):
    a, c = sorted((x, x - out * 0.4))
    for sg in (-1, 1):
        g.box(a, Y(sg * COL) - 0.2, 0.0, c, Y(sg * COL) + 0.2, 4.85, WHITE)
        g.box(a, Y(sg * COL) - 0.2, 5.05, c, Y(sg * COL) + 0.2, 6.0, WHITE)
    g.box(a, Y(-PW), 4.85, c, Y(PW), 5.05, WHITE, skip_bottom=False)
    a2, c2 = sorted((x - out * 0.4, x + out * 0.45))
    g.box(a2, Y(-PW - 0.25), 5.05, c2, Y(PW + 0.25), 5.12, WHITE, skip_bottom=False)
    g.box(a, Y(-PW), 6.0, c, Y(PW), WT, WHITE, skip_bottom=False)
    g.quad((x - out * 0.145, Y(-PW), 5.05), (x - out * 0.145, Y(PW), 5.05), (x - out * 0.145, Y(PW), 6.0), (x - out * 0.145, Y(-PW), 6.0), TIMBER)
for sg in (-1, 1):                                                  # beams from face to face on the column lines
    g.box(XW, Y(sg * COL) - 0.15, 4.85, XE, Y(sg * COL) + 0.15, 5.05, WHITE, skip_bottom=False)
g.quad((XW, Y(-PW), ZE), (XW, Y(PW), ZE), (XE, Y(PW), ZE), (XE, Y(-PW), ZE), CEIL)      # the passage's ceiling
# fretwork and the barred windows, on both faces
for fr, vs in ((A.frame_of((XE, Y(-HW)), (XE, Y(HW)))[0], lambda a, c: a + HW), (A.frame_of((XW, Y(HW)), (XW, Y(-HW)))[0], lambda a, c: HW - c)):
    for a, c, n in ((-PW, -COL - 0.2, 2), (-COL + 0.2, COL - 0.2, 5), (COL + 0.2, PW, 2)):
        w = (c - a) / n
        for k in range(n):
            on_wall(fr, vs(a + k * w, a + (k + 1) * w), 5.1, w, 0.9, "fret", "ground-midugpav", d=-0.12)
    for sg in (-1, 1):
        vc = sg * (PW + HW) / 2
        on_wall(fr, vs(vc - 0.65, vc + 0.65), 1.4, 1.3, 1.95, "shutter", "ground-midugpav")

# the links: lower, set back from both faces, a gable at the outer end
LH, LD, LW = 3.45, 3.2, 2.4                                         # wall height, half depth, width
for sg in (-1, 1):
    v0, v1 = sorted((sg * HW, sg * (HW + LW)))
    zl = gable(g, (CX, AY), (0.0, 1.0), v0 - (0.45 if sg < 0 else 0.0), v1 + (0.45 if sg > 0 else 0.0), LD, 0.8, PITCH, LH + 0.4)
    lt = LH + 0.4 - 0.12 + 0.02
    g.box(CX - LD, Y(v0), 0.9, CX + LD, Y(v1), lt, WHITE)
    g.box(CX - LD - 0.03, Y(v0) - (0.03 if sg < 0 else 0.0), ZB, CX + LD + 0.03, Y(v1) + (0.03 if sg > 0 else 0.0), 0.9, PLINTH)
    g.face([(CX - LD, Y(sg * (HW + LW)), lt), (CX + LD, Y(sg * (HW + LW)), lt), (CX, Y(sg * (HW + LW)), zl - 0.12)], WHITE)
    for fr, vs in ((A.frame_of((CX + LD, Y(-HW - LW)), (CX + LD, Y(HW + LW)))[0], lambda a, c: a + HW + LW),
                   (A.frame_of((CX - LD, Y(HW + LW)), (CX - LD, Y(-HW - LW)))[0], lambda a, c: HW + LW - c)):
        for vc in (sg * (HW + 0.7), sg * (HW + 1.7)):
            on_wall(fr, vs(vc - 0.28, vc + 0.28), 2.25, 0.56, 0.85, "shutter", "ground-midugpav")
    for x, y in ((CX - LD, Y(sg * (HW + LW))), (CX + LD, Y(sg * (HW + LW)))):
        check(x, y, "link corner", need=0.75)
g.done()


# ------------------------------------------------------------------------------------------------ the wings
def wing(tag, ring, road_side):
    """A long single-storey wing on its footprint (four corners): gabled, shuttered, on the red plinth. `road_side` is
    -1 when the carriageway passes south of it, 1 when north: the doors are on that side."""
    pts = sorted(ring)
    p0 = ((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2)   # the middle of the west end
    p1 = ((pts[2][0] + pts[3][0]) / 2, (pts[2][1] + pts[3][1]) / 2)
    W = math.dist(pts[0], pts[1])
    L = math.dist(p0, p1)
    u = ((p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L)
    n = (-u[1], u[0])
    fr = (p0, u, n)
    P = lambda s, d: (p0[0] + u[0] * s + n[0] * d, p0[1] + u[1] * s + n[1] * d)
    grp = f"ground-midug{tag}"
    b = A.Builder(f"{grp}-wing")
    zr = gable(b, p0, u, -0.6, L + 0.6, W / 2, 0.75, 0.445, 3.85)
    wt = 3.85 - 0.12 + 0.02
    b.obox(fr, 0.0, L, -W / 2, W / 2, 0.9, wt, WHITE)
    b.obox(fr, -0.03, L + 0.03, -W / 2 - 0.03, W / 2 + 0.03, ZB, 0.9, PLINTH)
    for s in (0.0, L):
        b.face([P(s, -W / 2) + (wt,), P(s, W / 2) + (wt,), P(s, 0.0) + (zr - 0.12,)], WHITE)
    nb = round(L / 3.05)
    bay = L / nb
    for side in (-1, 1):
        f = A.frame_of(P(0.0, -W / 2), P(L, -W / 2))[0] if side < 0 else A.frame_of(P(L, W / 2), P(0.0, W / 2))[0]
        for k in range(nb):
            sc = (k + 0.5) * bay
            if side == road_side and k in (3, nb - 4):
                on_wall(f, sc - 0.5, 0.9, 1.0, 2.1, "shutter", grp)       # a door
            else:
                on_wall(f, sc - 0.52, 1.2, 1.05, 1.55, "shutter", grp)
    for f in (A.frame_of(P(L, -W / 2), P(L, W / 2))[0], A.frame_of(P(0.0, W / 2), P(0.0, -W / 2))[0]):
        on_wall(f, W / 2 - 0.52, 1.2, 1.05, 1.55, "shutter", grp)
    b.done()
    return P, L, W


FOOT = {f["id"]: f["rings"][0]["outer"] for f in S["footprints"]}
wing("n", FOOT["ob@4306.9,4520.2"], -1)
wing("s", FOOT["w452701541"], 1)

# ------------------------------------------------------------------------------------------------ the forecourt
CT, UT = 0.5, 1.0                                                   # the pool court and the upper lawns, above the ground
X0 = 30.0                                                           # the garden's west wall, past the road across
XC0, XC1 = 35.5, 70.0                                               # the pool court (Open Buildings has it 38 m long)
CW, TW = 6.6, 10.4                                                  # half widths of the court and of the terraces
XB0, XB1, BW = 40.0, 65.0, 3.3                                      # the basin
XK = 82.5                                                           # where the lawns end and the pavers begin
SW = 2.0                                                            # half the east walk


def fine(bld, outer, z, mat, maxe=6.0):
    """A ground polygon cut into triangles no longer than maxe a side, to drape over the terrain."""
    loop = [Vector((p[0], p[1], 0.0)) for p in outer]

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

    for tri in tessellate_polygon([loop]):
        split(*(loop[i] for i in tri))


def arc_x(kerb):
    """Where a kerb line meets the circle the model keeps outside of, round the roundabout."""
    lo, hi = XK, ROUND[0] - 5.0
    for _ in range(40):
        m = (lo + hi) / 2
        if math.hypot(m - ROUND[0], kerb(m) - ROUND[1]) > KEEP:
            lo = m
        else:
            hi = m
    return lo


XS, XN = arc_x(KS), arc_x(KN)
a_s, a_n = math.atan2(KS(XS) - ROUND[1], XS - ROUND[0]), math.atan2(KN(XN) - ROUND[1], XN - ROUND[0])
a_s += 2 * math.pi if a_s < 0 else 0.0                              # the arc runs from the south kerb to the north one
ARC = [(ROUND[0] + KEEP * math.cos(a_s + (a_n - a_s) * k / 10), ROUND[1] + KEEP * math.sin(a_s + (a_n - a_s) * k / 10)) for k in range(11)]
south = [(x, KS(x)) for x in [X0] + [q[0] for q in RS if X0 < q[0] < XK] + [XK]]
north = [(x, KN(x)) for x in [X0] + [q[0] for q in RN if X0 < q[0] < XK] + [XK]]

gd = A.Builder("drape_ug_grounds")
fine(gd, A.ccw(south + north[::-1]), 0.10, LAWN)
pav_s = [south[-1]] + [(q[0], KS(q[0])) for q in RS if XK < q[0] < XS]
pav_n = [north[-1]] + [(q[0], KN(q[0])) for q in RN if XK < q[0] < XN]
fine(gd, A.ccw(pav_s + ARC + pav_n[::-1]), 0.07, BRICKPAVE)
# the apron in front of the gate, between the carriageways, as far as the road across
XA0, XA1 = XE + 0.3, y_at([(q[1], q[0]) for q in RX], AY) - HALF - 0.75       # (the road across runs north to south)
fine(gd, A.ccw([(x, KS(x)) for x in (XA0, 14.0, XA1)] + [(x, KN(x)) for x in (XA1, 14.0, XA0)]), 0.11, ASPHALT)     # over the mapped footpath
# white kerbs round the island
edge = south + pav_s[1:] + ARC + pav_n[:0:-1] + north[::-1]
for p, q in zip(edge, edge[1:]):
    fr, l = A.frame_of(p, q)
    gd.obox(fr, 0.0, l, 0.0, 0.18, -0.2, 0.2, KERB)
for (xa, ya), (xb, yb) in (((X0, KS(X0)), (X0, Y(-TW))), ((X0, Y(TW)), (X0, KN(X0))), ((XK, KS(XK)), (XK, Y(-SW - 1.6))), ((XK, Y(SW + 1.6)), (XK, KN(XK)))):
    gd.box(xa - 0.09, min(ya, yb), -0.2, xa + 0.09, max(ya, yb), 0.2, KERB)
gd.done()

ct = A.Builder("drape_ug_court")
cbox = lambda x0, x1, v0, v1, z0, z1, mat, **kw: ct.box(x0, Y(v0), z0, x1, Y(v1), z1, mat, **kw)


def vwall(pts, z0, z1, mat):
    for (xa, va), (xb, vb) in zip(pts, pts[1:]):
        ct.quad((xa, Y(va), z0), (xb, Y(vb), z0), (xb, Y(vb), z1), (xa, Y(va), z1), mat)


def flat(x0, x1, v0, v1, z, mat):
    ct.quad((x0, Y(v0), z), (x1, Y(v0), z), (x1, Y(v1), z), (x0, Y(v1), z), mat)


XN0 = X0 + 1.8                                                      # the head of the west steps
# the upper lawns: a U round the pool court, held by rubble walls
for sg in (-1, 1):
    vwall([(X0, sg * 2.5), (X0, sg * TW), (XC1, sg * TW), (XC1, sg * CW)], -0.3, UT, STONE)
    vwall([(X0, sg * 2.5), (XN0, sg * 2.5)], -0.3, UT, STONE)
    vwall([(XC1, sg * CW), (XC0, sg * CW), (XC0, sg * 2.5)], CT - 0.1, UT, STONE)
    a, c = sorted((sg * 2.5, sg * TW))
    flat(X0, XC0, a, c, UT, LAWN)
    a, c = sorted((sg * CW, sg * TW))
    flat(XC0, XC1, a, c, UT, LAWN)
    # copings
    a, c = sorted((sg * TW, sg * (TW - 0.4)))
    cbox(X0, XC1, a, c, UT, UT + 0.1, COPING)
    a, c = sorted((sg * CW, sg * (CW + 0.4)))
    cbox(XC0, XC1, a, c, UT, UT + 0.1, COPING)
    a, c = sorted((sg * 2.5, sg * (TW - 0.4)))
    cbox(X0, X0 + 0.4, a, c, UT, UT + 0.1, COPING)
    a, c = sorted((sg * (CW + 0.4), sg * (TW - 0.4)))
    cbox(XC1 - 0.4, XC1, a, c, UT, UT + 0.1, COPING)
    a, c = sorted((sg * 2.5, sg * CW))
    cbox(XC0, XC0 + 0.4, a, c, UT, UT + 0.1, COPING)
    a, c = sorted((sg * 2.5, sg * 2.9))
    cbox(X0 + 0.4, XN0, a, c, UT, UT + 0.1, COPING)
flat(XN0, XC0, -2.5, 2.5, UT, PAVE)
for k in range(6):                                                  # the steps up from the apron
    cbox(X0 + 0.3 * k, XN0, -2.5, 2.5, -0.3 if k == 0 else UT * k / 6, UT * (k + 1) / 6, COPING)
for k in range(2):                                                  # and down to the pool court
    cbox(XC0 + 0.3 * k, XC0 + 0.3 * (k + 1), -2.5, 2.5, CT, UT - (UT - CT) * (k + 1) / 3, COPING)
# the pool court: paving round the basin, a wall and steps at its east end
ct.polygon_holes([(XC0, Y(-CW)), (XC1, Y(-CW)), (XC1, Y(CW)), (XC0, Y(CW))], [[(XB0, Y(-BW)), (XB1, Y(-BW)), (XB1, Y(BW)), (XB0, Y(BW))]], CT, PAVE)
vwall([(XC1, -CW), (XC1, CW)], -0.3, CT, STONE)
basin = [(XB0, -BW), (XB1, -BW), (XB1, BW), (XB0, BW), (XB0, -BW)]
vwall(basin, 0.15, CT + 0.12, BASIN)
flat(XB0, XB1, -BW, BW, 0.3, WATER)
for x0, x1, v0, v1 in ((XB0 - 0.35, XB1 + 0.35, -BW - 0.35, -BW), (XB0 - 0.35, XB1 + 0.35, BW, BW + 0.35), (XB0 - 0.35, XB0, -BW, BW), (XB1, XB1 + 0.35, -BW, BW)):
    cbox(x0, x1, v0, v1, CT, CT + 0.12, BASIN)
ZW = 0.2                                                            # the east walk, over the lawn
for k in range(2):
    cbox(XC1 + 0.32 * k, XC1 + 0.32 * (k + 1), -SW, SW, -0.3, CT - (CT - ZW) * (k + 1) / 3, COPING)
# the fountain: a tall plume in the middle of the basin ringed by small ones, and a lower plume towards each end
jets = []
XBC = (XB0 + XB1) / 2


def plume(x, y, r, h, seg):
    jets.extend(lathe_tris([(r, 0.3), (r * 0.72, 0.3 + 0.22 * h), (r * 0.36, 0.3 + 0.62 * h), (0.0, 0.3 + h)], seg, x, y))


plume(XBC, Y(0.0), 0.65, 3.6, 8)
for k in range(6):
    plume(XBC + 1.35 * math.cos(math.pi * k / 3), Y(1.35 * math.sin(math.pi * k / 3)), 0.28, 1.5, 5)
for x in (XB0 + 4.2, XB1 - 4.2):
    plume(x, Y(0.0), 0.42, 2.3, 6)
bpy.context.scene.collection.objects.link(bpy.data.objects.new("drape_ug_jets", A.template_mesh("ug_jets", jets, JET)))
# the east walk between its low walls, which splay at the roundabout end
XF = XK - 2.6
ct.quad((XC1 + 0.64, Y(-SW), ZW), (XF, Y(-SW), ZW), (XF, Y(SW), ZW), (XC1 + 0.64, Y(SW), ZW), PAVE)
ct.quad((XF, Y(-SW), ZW), (XK, Y(-SW - 1.6), 0.09), (XK, Y(SW + 1.6), 0.09), (XF, Y(SW), ZW), PAVE)      # down to the pavers
for sg in (-1, 1):
    for (xa, va), (xb, vb) in (((XC1, sg * SW), (XF, sg * SW)), ((XF, sg * SW), (XK, sg * (SW + 1.6)))):
        a, c = ((xa, Y(va)), (xb, Y(vb))) if sg < 0 else ((xb, Y(vb)), (xa, Y(va)))      # the wall on the walk's outer side
        fr, l = A.frame_of(a, c)
        ct.obox(fr, 0.0, l, 0.0, 0.4, -0.3, 0.5, STONE)
        ct.obox(fr, -0.03, l + 0.03, -0.05, 0.45, 0.5, 0.58, KERB)
# the gate piers beyond each carriageway and the walls from them to the wings
GX = 1.0
for line, sg, wall_y in ((RS, -1, y_at([FOOT["w452701541"][0], FOOT["w452701541"][3]], GX)), (RN, 1, y_at([FOOT["ob@4306.9,4520.2"][0], FOOT["ob@4306.9,4520.2"][3]], GX))):
    py = y_at(line, GX) + sg * (HALF + 0.9)
    check(GX, py - sg * 0.3, "gate pier", need=0.55)
    ct.box(GX - 0.3, py - 0.3, -0.3, GX + 0.3, py + 0.3, 2.5, WHITE)
    ct.box(GX - 0.4, py - 0.4, 2.5, GX + 0.4, py + 0.4, 2.6, TILE, skip_bottom=False)
    cap = [(GX - 0.4, py - 0.4, 2.6), (GX + 0.4, py - 0.4, 2.6), (GX + 0.4, py + 0.4, 2.6), (GX - 0.4, py + 0.4, 2.6)]
    for i in range(4):
        ct.face([cap[i], cap[(i + 1) % 4], (GX, py, 2.95)], TILE)
    a, c = sorted((py + sg * 0.3, wall_y))
    ct.box(GX - 0.12, a, 0.8, GX + 0.12, c, 2.1, WHITE)
    ct.box(GX - 0.15, a, -0.3, GX + 0.15, c, 0.8, PLINTH)
    # the gatekeeper's booth beside the pier: a hatch towards the carriageway, a small tiled roof
    bx0, bx1 = GX - 1.85, GX - 0.45
    b0, b1 = sorted((py, py + sg * 1.4))
    for x in (bx0, bx1):
        check(x, py, "gate booth")
    ct.box(bx0, b0, -0.3, bx1, b1, 2.3, WHITE)
    ct.quad((bx0 + 0.25, py - sg * 0.02, 1.0), (bx1 - 0.25, py - sg * 0.02, 1.0), (bx1 - 0.25, py - sg * 0.02, 1.9), (bx0 + 0.25, py - sg * 0.02, 1.9), DARK)
    cap = [(bx0 - 0.25, b0 - 0.25, 2.3), (bx1 + 0.25, b0 - 0.25, 2.3), (bx1 + 0.25, b1 + 0.25, 2.3), (bx0 - 0.25, b1 + 0.25, 2.3)]
    ct.face(cap[::-1], SOFFIT)
    for i in range(4):
        ct.face([cap[i], cap[(i + 1) % 4], ((bx0 + bx1) / 2, (b0 + b1) / 2, 2.85)], TILE)
ct.done()

# the sign walls: black granite on two steps under a small tiled roof, facing the roundabout
SX, S0, S1 = 77.8, 4.8, 9.8
for sg, tag in ((-1, "s"), (1, "n")):
    sb = A.Builder(f"ground-ugsign{tag}-wall")
    v0, v1 = sorted((sg * S0, sg * S1))
    sb.box(SX - 0.75, Y(v0 - 0.45), -0.6, SX + 0.75, Y(v1 + 0.45), 0.22, GRANITE)
    sb.box(SX - 0.5, Y(v0 - 0.2), 0.22, SX + 0.5, Y(v1 + 0.2), 0.42, GRANITE)
    sb.box(SX - 0.25, Y(v0), 0.42, SX + 0.25, Y(v1), 2.5, GRANITE)
    zr = gable(sb, (SX, AY), (0.0, 1.0), v0 - 0.55, v1 + 0.55, 0.25, 1.0, 0.5, 2.72, thick=0.1)
    for v in (v0 - 0.5, v1 + 0.5):                                  # boarded gables
        sb.face([(SX - 1.2, Y(v), zr - 0.5 * 1.2 - 0.1), (SX + 1.2, Y(v), zr - 0.5 * 1.2 - 0.1), (SX, Y(v), zr - 0.1)], TIMBER)
    vc = (v0 + v1) / 2
    for z, n in ((1.82, 10), (1.36, 2), (0.9, 5)):                  # three lines of gold blocks where the lettering is
        for k in range(n):
            c = vc + (n / 2 - k - 0.5) * 0.34                       # read from the east: left is north
            sb.quad((SX + 0.26, Y(c - 0.13), z), (SX + 0.26, Y(c + 0.13), z), (SX + 0.26, Y(c + 0.13), z + 0.32), (SX + 0.26, Y(c - 0.13), z + 0.32), GOLD)
    for v in (v0 - 0.45, v1 + 0.45):
        check(SX, Y(v), "sign wall")
    sb.done()

# ------------------------------------------------------------------------------------------------ flags, lamps, planting
pl = A.Builder("drape_ug_planting")


def post(x, v, z, r, h, what):
    check(x, Y(v), what)
    put("pole", GARDEN, (x, Y(v), z), 0.0, (r, r, h))


def lamp(x, v, z):
    post(x, v, z, 0.055, 3.5, "lamp post")
    put("lamp", GARDEN, (x, Y(v), z + 3.9), math.pi / 2 if abs(v) > 3 else 0.0)


def conifer(x, v, z, h, wide=None):
    check(x, Y(v), "conifer")
    put("conifer", GARDEN, (x, Y(v), z), 0.0, (wide or h * 0.85, wide or h * 0.85, h))


def palm(x, v, z, h, r, trunk):
    check(x, Y(v), "palm")
    pl.lathe(x, Y(v), [(trunk * 1.25, z - 0.3, TRUNK), (trunk, z + 0.25 * h, TRUNK), (trunk * 0.8, z + h, TRUNK)], seg=5)
    put("crown", GARDEN, (x, Y(v), z + h), (x * 1.7 + v) % 6.28, (r, r, r))


# seven flagpoles a side on the upper lawns, Ghana's flag nearest the gate; the flags fly north
BANDS = [("h", "red", "gold", "green"), ("v", "white", "blue", "white"), ("v", "green", "white", "green"), ("h", "blue", "yellow", "blue"),
         ("v", "yellow", "blue", "yellow"), ("h", "white", "sky", "white"), ("h", "sky", "sky", "sky")]
FH, FLEN, FTOP = 1.2, 1.9, UT + 9.3
for sg in (-1, 1):
    for k, (way, *cols) in enumerate(BANDS):
        x, v = 39.0 + 3.6 * k, sg * 8.6
        post(x, v, UT, 0.05, 9.5, "flagpole")
        F = lambda a, c: (x + 0.12 * a, Y(v) + 0.06 + FLEN * a, FTOP - FH * c - 0.18 * a)      # a along the fly, c down the hoist
        for j, col in enumerate(cols):
            a0, a1, c0, c1 = (0.0, 1.0, j / 3, (j + 1) / 3) if way == "h" else (j / 3, (j + 1) / 3, 0.0, 1.0)
            pl.quad(F(a0, c1), F(a1, c1), F(a1, c0), F(a0, c0), FL[col])
        if k == 0:                                                  # the black star, on both sides of the gold band
            for off in (-0.015, 0.015):
                star = [F(0.5 + dx / FLEN, 0.5 - dz / FH) for dx, dz in A.star_points(0.0, 0.0, 0.19, 0.075)]
                pl.face([(p[0] + off, p[1], p[2]) for p in star], FL["black"])
# lamps: at the corners of the upper lawns and on the lower lawns
for x, v, z in ((32.6, 8.6, UT), (32.6, -8.6, UT), (67.6, 8.6, UT), (67.6, -8.6, UT), (72.4, 9.3, 0.1), (72.4, -9.3, 0.1)):
    lamp(x, v, z)
# small conifers by the steps and along the court, a tall one each side of the east walk, clipped shrubs by the pavers
for sg in (-1, 1):
    for x, v, h in ((32.4, 3.5, 1.9), (34.4, 3.5, 1.7), (32.8, 6.2, 2.1), (44.4, 7.6, 1.8), (55.2, 7.6, 1.8), (66.0, 7.6, 1.8), (71.8, 3.4, 2.0)):
        conifer(x, sg * v, UT if x < XC1 else 0.1, h)
    conifer(80.0, sg * 4.4, 0.1, 6.4, wide=5.6)
    for x, v in ((81.5, 5.0), (81.5, 7.2), (81.5, 9.3)):
        conifer(x, sg * v, 0.1, 0.75, wide=3.0)
    # royal palms behind each sign wall, small palms on the lawns, a tall fan palm by each link
    for x, v, h in ((74.4, 5.4, 9.2), (75.0, 7.4, 10.0), (74.2, 9.3, 8.6)):
        palm(x, sg * v, 0.1, h, 3.3, 0.24)
    for x, v, z in ((40.8, 7.5, UT), (51.6, 7.5, UT), (62.4, 7.6, UT), (72.6, 5.6, 0.1), (76.8, 3.4, 0.1), (31.6, 9.0, UT)):
        palm(x, sg * v, z, 1.7, 1.25, 0.06)
    palm(XE + 2.2, sg * (HW + 1.9), 0.05, 10.5, 2.7, 0.27)
    pl.lathe(XE + 2.2, Y(sg * (HW + 1.9)), [(0.95, -0.2, KERB), (0.95, 0.3, KERB), (0.8, 0.3, LAWN), (0.0, 0.32, LAWN)], seg=8)      # its planter in the apron
# bollards along the pavers' edge, towards each carriageway
for k in (1.5, 2.5, 3.5, 10.5, 11.5, 12.5):
    a = a_s + (a_n - a_s) * k / 14
    bx, by = ROUND[0] + (KEEP + 0.6) * math.cos(a), ROUND[1] + (KEEP + 0.6) * math.sin(a)
    post(bx, by - AY, 0.07, 0.1, 0.75, "bollard")
pl.done()

count = {k: sum(1 for q in PLACE if q[0] == k) for k in PARTS}
own = sum(len(q.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for q in o.data.polygons)
rep = sum(len(PARTS[k][0]) * n for k, n in count.items())
if INSTANCED:
    meshes = {k: A.template_mesh(f"ug_{k}", tris, mat) for k, (tris, mat) in PARTS.items()}
    A.instances("perch_ug", [(meshes[k], loc, rot, scale) for k, _, loc, rot, scale in PLACE])
    print(f"triangles: {own} in the model's meshes, {rep} drawn as {len(PLACE)} instances {count}")
else:
    baked = {}
    for kind, group, (x, y, z), rot, (sx, sy, sz) in PLACE:
        c, sn = math.cos(rot), math.sin(rot)
        baked.setdefault((group, kind), []).extend(
            [(x + c * q[0] * sx - sn * q[1] * sy, y + sn * q[0] * sx + c * q[1] * sy, z + q[2] * sz) for q in tri] for tri in PARTS[kind][0])
    for (group, kind), tris in baked.items():
        name = f"{group}-{kind}" if group.startswith("ground") else f"{group}_{kind}"
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, A.template_mesh(name, tris, PARTS[kind][1])))
    print(f"triangles: {own + rep} ({own} unique, {rep} in {len(PLACE)} repeated parts {count}), no instances")
A.export("ug-main-gate", gpu_instances=INSTANCED)
