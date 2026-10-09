"""Accra Academy (1931; on this campus since 1956), Bubuashie, Accra: the whole campus.

References (looked at only; docs/hero/accra-academy/notes.md): Wikimedia Commons, by Osy (CC BY-SA 3.0) unless noted:
"Accra Academy Administration Block.jpg", "Accra Academy campus.jpg", "Accra Academy Science Resource Centre.JPG",
"Dining hall of Accra Academy.jpg", "Nana Akuako Sarpong hall.jpg", "K. G. Konuah hall of Accra Academy.jpg", "S.S Sackey
Block.jpg", "Aglionby library of Accra Academy.jpg"; "South Gate- Main school entrance - panoramio.jpg" (Simon Ontoyin,
CC BY-SA 3.0); the satellite, looked at only, for roof colours and where the clock tower stands. OSM (blender/sites/
accra-academy.json): the campus (way/339660117), its buildings, lawns, woods, pitches, the parade square (Interact
Square), its roads and paths, and 150 mapped trees.

- Every building on its own ground (an object per building named ground-b<k>: the runtime stands each on the lowest
  ground under it; the campus falls about 10 m from north-west to south-east).
- White walls; the maroon base band on the newer, red- and blue-roofed blocks; dark-brown framed windows and maroon
  doors; verandas (galleries on the upper floors) along one long side of the long classroom and dormitory blocks, facing
  the middle of the campus; breeze-block screens at their ends; low hip roofs of sheet with broad eaves and dark fascias
  (brown-grey, red, or blue on the Nana Akuoko Sarpong Hall), drawn as the union of hips over the plan's maximal
  rectangles, so L, T and U plans get their valleys; the Dining Hall under a gable.
- The K. G. Konuah Hall: eight bays between white pilasters, tall maroon double doors on a stepped plinth, clerestory
  windows under the eaves, the crest over the middle, breeze-block screens at the ends. (The clock tower at its west
  corner is its own model, accra_academy_tower.py.)
- The grounds, draped over the terrain: the lawns and woods, the Astro pitch and the tennis courts with their markings,
  the parade square, the roundabout's island with its monument, the K. G. Konuah courtyard and its bust.
- The perimeter wall (white, piers, coping) with the South Gate (blue sliding gates between white piers, the gatehouse),
  the east gate and the north footpath gate.
- The trees: the 150 mapped ones and the woods filled at about 9 m, instanced, each on the ground under it.
Windows, doors, screen blocks and trees are instances (EXT_mesh_gpu_instancing) under an Empty named perch_*.
"""
import math
import random
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("accra-academy")
random.seed(31)

WHITE = A.op("render", "#f2f0ea", rough=0.75, wear=0.3)
MAROON = A.op("render", "#7a2e2a", rough=0.7, wear=0.3)
FASCIA = A.op("render", "#4a3528", rough=0.7, wear=0.3)
WOOD = A.op("render", "#4a3225", rough=0.6, wear=0.2)
DOOR = A.op("render", "#7b3424", rough=0.6, wear=0.25)
GOLD = A.op("metal", "#c9a24a", rough=0.4, metal=0.7)
DARK = A.op("concrete", "#26292b", rough=0.95)
GREY = A.op("concrete", "#b9b5ac", rough=0.85, wear=0.4)
SCREEN = A.op("concrete", "#e9e7e0", rough=0.8, wear=0.3)
ROOFS = {"grey": A.op("ribbed", "#6b625b", rough=0.7, metal=0.3, wear=0.4),
         "red": A.op("ribbed", "#9a4a36", rough=0.6, metal=0.3, wear=0.35),
         "blue": A.op("ribbed", "#3e5f95", rough=0.5, metal=0.4, wear=0.3)}
DECK = A.op("concrete", "#a8a49b", rough=0.9, wear=0.4)
TANK = A.op("render", "#1f1f21", rough=0.6)
GLASS = A.gl("#3a4549", 0.4)
LAWN = A.op("render", "#58803c", rough=0.95, wear=0.1)
WOODS = A.op("render", "#3f5a30", rough=0.95, wear=0.1)
TURF = A.op("render", "#3e8a40", rough=0.6)
LINE = A.op("render", "#f2f2ee", rough=0.6)
COURT = A.op("render", "#3c6f8c", rough=0.6)
PAVING = A.op("concrete", "#c4beb2", rough=0.85, wear=0.35)
TERRACOTTA = A.op("stone", "#b0705a", rough=0.85, wear=0.3)
WALL = A.op("render", "#efede6", rough=0.75, wear=0.35)
GATE_BLUE = A.op("metal", "#2f4fa0", rough=0.45, metal=0.5)
STEEL = A.op("metal", "#3a3d40", rough=0.5, metal=0.6)
TRUNK = A.op("render", "#5b4636", rough=0.9)
LEAF = A.op("render", "#3c6a32", rough=0.95)
LEAF2 = A.op("render", "#4c7a3a", rough=0.95)
FLAG_R, FLAG_Y, FLAG_G = (A.op("render", c, rough=0.8) for c in ("#c8102e", "#fcd116", "#006b3f"))

# ------------------------------------------------------------------------------------------------ the plan
CAMPUS = [tuple(p) for p in next(f for f in S["features"] if f["id"] == "w339660117")["rings"][0]["outer"]]


def inside(p, ring):
    x, y = p
    c = False
    n = len(ring)
    for i in range(n):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def area(ring):
    return A.signed_area(ring)


def centroid(ring):
    a = 0.0
    cx = cy = 0.0
    n = len(ring)
    for i in range(n):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % n]
        w = x1 * y2 - x2 * y1
        a += w
        cx += (x1 + x2) * w
        cy += (y1 + y2) * w
    if abs(a) < 1e-9:
        return (sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n)
    return (cx / (3 * a), cy / (3 * a))


class Frame:
    """A building's own axes: u along its longest edge, v across."""

    def __init__(self, ring):
        n = len(ring)
        i = max(range(n), key=lambda k: math.dist(ring[k], ring[(k + 1) % n]))
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % n]
        L = math.dist((x1, y1), (x2, y2))
        self.u = ((x2 - x1) / L, (y2 - y1) / L)
        self.v = (-self.u[1], self.u[0])
        self.o = centroid(ring)

    def to(self, p):
        dx, dy = p[0] - self.o[0], p[1] - self.o[1]
        return (dx * self.u[0] + dy * self.u[1], dx * self.v[0] + dy * self.v[1])

    def back(self, u, v):
        return (self.o[0] + self.u[0] * u + self.v[0] * v, self.o[1] + self.u[1] * u + self.v[1] * v)

    def rect(self, u0, u1, v0, v1):
        return A.ccw([self.back(u0, v0), self.back(u1, v0), self.back(u1, v1), self.back(u0, v1)])


class DiningFrame:
    """The Dining Hall's own axes (u along the hall's long side, origin at its west corner): the hall is u 0..36, v
    0..25.2; the side wing u 0..19.2, v 25.2..51; a small end piece beyond."""
    o = (98.2, -31.2)
    u = (30.6 / 35.9, -18.8 / 35.9)
    v = (18.8 / 35.9, 30.6 / 35.9)

    def back(self, u, v):
        return (self.o[0] + self.u[0] * u + self.v[0] * v, self.o[1] + self.u[1] * u + self.v[1] * v)

    def rect(self, u0, u1, v0, v1):
        return A.ccw([self.back(u0, v0), self.back(u1, v0), self.back(u1, v1), self.back(u0, v1)])


class Swap:
    """A frame with its axes swapped, for a gable whose ridge runs along v."""

    def __init__(self, fr):
        self.fr = fr

    def back(self, u, v):
        return self.fr.back(v, u)


def orthogonal(uv):
    n = len(uv)
    for i in range(n):
        (a, b), (c, d) = uv[i], uv[(i + 1) % n]
        L = math.hypot(c - a, d - b)
        if L < 0.3:
            continue
        if min(abs(c - a), abs(d - b)) / L > 0.08:
            return False
    return True


def max_rects(uv):
    """Maximal axis-aligned rectangles covering an orthogonal polygon (its hips' union is its hipped roof)."""
    snap = lambda x: round(x / 0.1) * 0.1
    xs = sorted({snap(p[0]) for p in uv})
    ys = sorted({snap(p[1]) for p in uv})
    nx, ny = len(xs) - 1, len(ys) - 1
    cell = [[inside(((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2), uv) for j in range(ny)] for i in range(nx)]
    pre = [[0] * (ny + 1) for _ in range(nx + 1)]
    for i in range(nx):
        for j in range(ny):
            pre[i + 1][j + 1] = pre[i][j + 1] + pre[i + 1][j] - pre[i][j] + (1 if cell[i][j] else 0)
    full = lambda i0, i1, j0, j1: pre[i1][j1] - pre[i0][j1] - pre[i1][j0] + pre[i0][j0] == (i1 - i0) * (j1 - j0)
    rects = []
    for i0 in range(nx):
        for i1 in range(i0 + 1, nx + 1):
            for j0 in range(ny):
                for j1 in range(j0 + 1, ny + 1):
                    if not full(i0, i1, j0, j1):
                        continue
                    grow = ((i0 > 0 and full(i0 - 1, i1, j0, j1)) or (i1 < nx and full(i0, i1 + 1, j0, j1)) or
                            (j0 > 0 and full(i0, i1, j0 - 1, j1)) or (j1 < ny and full(i0, i1, j0, j1 + 1)))
                    if not grow:
                        rects.append((xs[i0], xs[i1], ys[j0], ys[j1]))
    return rects


def fine(bld, outer, holes, z, mat, maxe=8.0):
    """A ground polygon cut into triangles no longer than maxe a side, to drape over the terrain."""
    loops = [[Vector((p[0], p[1], 0.0)) for p in outer]] + [[Vector((p[0], p[1], 0.0)) for p in h] for h in holes]
    flat = [v for loop in loops for v in loop]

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


# ------------------------------------------------------------------------------------------------ the instanced parts
def unit_quads(quads):
    """Triangles from quads given as (x0, x1, z0, z1, y) in a unit frame (x along the wall, z up, y outwards = -y)."""
    tris = []
    for x0, x1, z0, z1, y in quads:
        a, b, c, d = (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)
        tris += [[a, b, c], [a, c, d]]
    return tris


_fb = 0.05                                                         # frame bars, in the unit window
WIN_FRAME = A.template_mesh("aa_window_frame", unit_quads([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.62 - _fb / 2, 0.62 + _fb / 2, -0.03)]), WOOD)
WIN_GLASS = A.template_mesh("aa_window_glass", unit_quads([(0, 1, 0, 1, -0.01)]), GLASS)
DOME = A.op("metal", "#7f9289", rough=0.45, metal=0.5, wear=0.3)
DOORS = A.template_mesh("aa_door", unit_quads([
    (0, 1, 0, 1, -0.02), (0.48, 0.52, 0, 0.82, -0.04), (0, 1, 0.82, 0.86, -0.04)]), DOOR)
_bm = 0.14
# the Science Resource Centre's stair tower: blocks with a horizontal slot (unit block)
SLOT_BLOCK = A.template_mesh("aa_slot_block", unit_quads([
    (0, 1, 0, 0.32, -0.03), (0, 1, 0.68, 1, -0.03), (0, 0.1, 0.32, 0.68, -0.03), (0.9, 1, 0.32, 0.68, -0.03)]), SCREEN)
SCREEN_BLOCK = A.template_mesh("aa_screen_block", unit_quads([
    (0, 1, 0, _bm, -0.03), (0, 1, 1 - _bm, 1, -0.03), (0, _bm, _bm, 1 - _bm, -0.03), (1 - _bm, 1, _bm, 1 - _bm, -0.03)]), SCREEN)


def tree_mesh(name, mat, prof, seg=7):
    """A surface of revolution about the origin as triangles (a trunk or a canopy)."""
    tris = []
    rings = [[(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z) for k in range(seg)] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            p, q, r_, s = a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]
            tris += [[p, q, r_], [p, r_, s]]
    return A.template_mesh(name, tris, mat)


TREE_TRUNK = tree_mesh("aa_tree_trunk", TRUNK, [(0.35, -0.5), (0.3, 2.6), (0.22, 3.6)], seg=6)
TREE_CANOPY = tree_mesh("aa_tree_canopy", LEAF, [(0.0, 2.6), (2.6, 3.0), (3.9, 4.4), (4.2, 5.8), (3.6, 7.2), (2.0, 8.2), (0.0, 8.6)])
TREE_CANOPY2 = tree_mesh("aa_tree_canopy2", LEAF2, [(0.0, 3.0), (2.0, 3.4), (3.2, 5.0), (3.4, 6.8), (2.6, 8.4), (1.2, 9.4), (0.0, 9.7)])
PLACE = []                                                         # (mesh, location, heading, scale)


def on_wall(fr, s, z, w, h, mesh, d=0.0):
    """An instance of a unit-frame part on a wall: lower-left corner at s along the wall, z up, w by h."""
    (o, t, nn) = fr
    loc = (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
    PLACE.append((mesh, loc, math.atan2(t[1], t[0]), (w, 1.0, h)))


def window(fr, s, z, w=1.5, h=1.3):
    on_wall(fr, s, z, w, h, WIN_GLASS, 0.0)
    on_wall(fr, s, z, w, h, WIN_FRAME, 0.0)


def slot_panel(bld, fr, s0, s1, z0, z1):
    """Breeze blocks with horizontal slots, laid like bricks, over a dark backing (the stair tower's faces)."""
    (o, t, nn) = fr
    P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
    bld.quad(P(s0, 0.01, z0), P(s1, 0.01, z0), P(s1, 0.01, z1), P(s0, 0.01, z1), DARK)
    cols, rows = max(1, round((s1 - s0) / 0.42)), max(1, round((z1 - z0) / 0.26))
    bw, bh = (s1 - s0) / cols, (z1 - z0) / rows
    for r in range(rows):
        off = (bw / 2) if r % 2 else 0.0
        for c in range(cols + (1 if off else 0)):
            a = s0 + c * bw - off
            lo, hi = max(s0, a), min(s1, a + bw)
            if hi - lo < 0.05:
                continue
            on_wall(fr, lo, z0 + r * bh, hi - lo, bh, SLOT_BLOCK, 0.0)


def screen_panel(bld, fr, s0, s1, z0, z1):
    """Breeze blocks over a dark backing."""
    (o, t, nn) = fr
    P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
    bld.quad(P(s0, 0.01, z0), P(s1, 0.01, z0), P(s1, 0.01, z1), P(s0, 0.01, z1), DARK)
    cols, rows = max(1, round((s1 - s0) / 0.4)), max(1, round((z1 - z0) / 0.3))
    bw, bh = (s1 - s0) / cols, (z1 - z0) / rows
    for c in range(cols):
        for r in range(rows):
            on_wall(fr, s0 + c * bw, z0 + r * bh, bw, bh, SCREEN_BLOCK, 0.0)


# ------------------------------------------------------------------------------------------------ the buildings
RED = {"w452666123", "w452668298", "w452671185", "w614834700", "w614834698", "w741341452", "w614834708", "ob@-2532.5,-4058.4",
       "w741342129", "w1004299478", "w1004299475", "w1004299476", "ob@-2375.1,-4235.7", "ob@-2394.3,-4222.3", "w614834699"}
BLUE = {"w452663390", "w741341027"}
FLOORS = {"w452663390": 3, "w452663431": 2, "w452666123": 1, "w741342130": 3}
HALL = "w452666541"                                                # the K. G. Konuah Hall
SRC = "w452663431"                                                 # the Science Resource Centre
DINING = "w452666123"
FLAT = {"w741342130"}
TANKS = {"w452663390"}
PITCH = 0.3
ZB = -4.0                                                          # walls and plinths run this far below the floor
CENTRE = (0.0, 0.0)                                                # the anchor: the middle of the campus

stats = {"buildings": 0, "verandas": 0}


def hip_union(bld, fr, uv, H, mat, over=0.9):
    rects = max_rects(uv) if orthogonal(uv) else []
    if not rects or len(rects) > 12:
        us, vs = [p[0] for p in uv], [p[1] for p in uv]
        rects = [(min(us), max(us), min(vs), max(vs))]
    for u0, u1, v0, v1 in rects:
        rise = PITCH * min(u1 - u0, v1 - v0) / 2
        bld.hip_roof(fr.rect(u0, u1, v0, v1), H, rise, over, mat, fascia=FASCIA)


def gable(bld, fr, u0, u1, v0, v1, H, mat, over=0.9):
    rise = PITCH * 1.4 * (v1 - v0) / 2
    vm = (v0 + v1) / 2
    P = lambda u, v, z: (*fr.back(u, v), z)
    a0, a1 = u0 - over, u1 + over
    for va, vb in ((v0 - over, vm), (v1 + over, vm)):
        za = H - over * rise / ((v1 - v0) / 2)
        bld.quad(P(a0, va, za), P(a1, va, za), P(a1, vb, H + rise), P(a0, vb, H + rise), mat)
        bld.quad(P(a0, va, za - 0.3), P(a1, va, za - 0.3), P(a1, va, za), P(a0, va, za), FASCIA)
    for u in (u0, u1):                                             # the gable ends: white triangles, brown barge boards
        bld.face([P(u, v0, H), P(u, v1, H), P(u, vm, H + rise)], WHITE)
    for u in (a0, a1):
        for va in (v0 - over, v1 + over):
            za = H - over * rise / ((v1 - v0) / 2)
            bld.quad(P(u, va, za - 0.3), P(u, vm, H + rise - 0.3), P(u, vm, H + rise), P(u, va, za), FASCIA)


def building(k, fp):
    bid = fp["id"]
    ring = A.ccw([tuple(p) for p in fp["rings"][0]["outer"]])
    if len(ring) > 3 and ring[0] == ring[-1]:
        ring = ring[:-1]
    fr = Frame(ring)
    uv = [fr.to(p) for p in ring]
    us, vs = [p[0] for p in uv], [p[1] for p in uv]
    U0, U1, V0, V1 = min(us), max(us), min(vs), max(vs)
    rect_like = area(ring) / max(1.0, (U1 - U0) * (V1 - V0)) > 0.9
    h = fp.get("height") or 3.4
    floors = FLOORS.get(bid, 1 if h < 5.5 else 2 if h < 9.0 else 3)
    FH = 3.3
    H = (7.2 if bid == HALL else 3.9 if floors == 1 else 3.6 + (floors - 1) * FH)
    col = "red" if bid in RED else "blue" if bid in BLUE else "grey"
    dado = col != "grey"
    # mid*: each building stands on the mean ground under it (the campus falls ~10 m), its walls and plinth running deep
    b = A.Builder(f"ground-midb{k}-{bid.replace('@', 'x').replace(',', '_').replace('.', 'p').replace('-', 'm')}")
    stats["buildings"] += 1

    # a veranda (galleries above) along the long side facing the middle of the campus
    veranda = None
    if rect_like and bid not in (HALL, DINING) and bid not in FLAT and (U1 - U0) >= 14 and (U1 - U0) / (V1 - V0) >= 2.0 and (V1 - V0) >= 7:
        mid_v = fr.to(CENTRE)[1]
        veranda = "v1" if mid_v > 0 else "v0"
        stats["verandas"] += 1
    VD = 2.4
    if veranda:
        wv0, wv1 = (V0 + VD, V1) if veranda == "v0" else (V0, V1 - VD)
        wall_ring = fr.rect(U0, U1, wv0, wv1)
    else:
        wall_ring = ring

    # walls, the maroon base band, windows and doors
    n = len(wall_ring)
    for i in range(n):
        fr_e, l = A.frame_of(wall_ring[i], wall_ring[(i + 1) % n])
        (o, t, nn) = fr_e
        P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
        b.quad(P(0, 0, ZB), P(l, 0, ZB), P(l, 0, H), P(0, 0, H), WHITE)
        if dado:
            b.quad(P(0, 0.015, ZB), P(l, 0.015, ZB), P(l, 0.015, 0.9), P(0, 0.015, 0.9), MAROON)
        if l < 2.6:
            continue
        mid = ((wall_ring[i][0] + wall_ring[(i + 1) % n][0]) / 2, (wall_ring[i][1] + wall_ring[(i + 1) % n][1]) / 2)
        on_veranda = veranda and abs(fr.to(mid)[1] - (wv0 if veranda == "v0" else wv1)) < 0.2
        short_end = rect_like and l < (V1 - V0) + 0.5 and (U1 - U0) > 1.6 * (V1 - V0)
        if bid == HALL:
            continue
        if short_end and (veranda or l >= 6.0) and l >= 5.0:
            sw = min(2.8, l - 1.6)
            screen_panel(b, fr_e, (l - sw) / 2, (l + sw) / 2, 1.0, min(H - 0.6, 3.6))
            continue
        nb = max(1, int(l / 3.2))
        bw = l / nb
        for f in range(floors):
            zf = f * FH
            for j in range(nb):
                sc = (j + 0.5) * bw
                if on_veranda and f == 0 and j % 3 == 1:
                    on_wall(fr_e, sc - 0.55, zf + 0.0, 1.1, 2.25, DOORS, 0.0)
                else:
                    ww = min(1.5, bw - 0.9)
                    if ww > 0.6:
                        window(fr_e, sc - ww / 2, zf + 1.05, ww, 1.3)

    # the veranda: columns at the edge, the floor, galleries and their parapets above
    if veranda:
        ve, vi = (V0, V0 + VD) if veranda == "v0" else (V1, V1 - VD)
        P2 = lambda u, v, z: (*fr.back(u, v), z)
        b.prism(fr.rect(U0, U1, min(ve, vi), max(ve, vi)), ZB, 0.3, GREY, GREY)
        nc = max(2, round((U1 - U0) / 3.2))
        for c in range(nc + 1):
            uc = U0 + 0.15 + c * (U1 - U0 - 0.3) / nc
            vc = ve + (0.15 if veranda == "v0" else -0.15)
            b.prism(fr.rect(uc - 0.15, uc + 0.15, vc - 0.15, vc + 0.15), 0.3, H, WHITE, WHITE)
        for f in range(1, floors):
            zf = f * FH
            b.prism(fr.rect(U0, U1, min(ve, vi), max(ve, vi)), zf - 0.25, zf, WHITE, WHITE, bottom=True)
            # the parapet along the edge, a brown rail on top
            e0, e1 = (ve, ve + 0.15) if veranda == "v0" else (ve - 0.15, ve)
            b.prism(fr.rect(U0, U1, e0, e1), zf, zf + 0.95, WHITE, WOOD)
        b.prism(fr.rect(U0, U1, min(ve, vi), max(ve, vi)), H - 0.25, H, WHITE, WHITE, bottom=True)   # the ceiling

    # the Science Resource Centre's stair tower: proud of the veranda at its right-hand end (seen from the veranda),
    # breeze blocks with horizontal slots on its face, a strip of square blocks down its side, the maroon base, and a
    # small dome on top (Commons "Accra Academy Science Resource Centre.JPG")
    if bid == SRC and veranda:
        out = -1 if veranda == "v0" else 1
        ve = V0 if veranda == "v0" else V1
        u_end = U1 if veranda == "v0" else U0
        du = 1 if u_end == U1 else -1
        ua, ub = sorted((u_end - du * 0.6, u_end + du * 4.0))
        va, vb = sorted((ve + out * 1.4, ve - out * 4.6))
        TH = H + 3.0
        ring_t = fr.rect(ua, ub, va, vb)
        b.prism(ring_t, ZB, TH, WHITE, WHITE)
        b.prism(A.offset_ring(ring_t, 0.02), ZB, 0.9, MAROON)
        b.prism(A.offset_ring(ring_t, 0.12), TH, TH + 0.25, WHITE, WHITE, bottom=True)
        for i in range(4):
            a, c = ring_t[i], ring_t[(i + 1) % 4]
            fr_t, lt = A.frame_of(a, c)
            nrm = fr_t[2]
            facing = nrm[0] * fr.v[0] * out + nrm[1] * fr.v[1] * out
            side = nrm[0] * fr.u[0] * du + nrm[1] * fr.u[1] * du
            if facing > 0.7:                                       # the face: two panels of slotted blocks
                slot_panel(b, fr_t, 0.45, lt - 0.45, 1.2, 3.0)
                slot_panel(b, fr_t, 0.45, lt - 0.45, 3.4, TH - 0.8)
            elif side > 0.7:                                       # the outer side: a strip of square blocks
                s0 = lt - 1.6 if facing >= 0 else 0.6
                screen_panel(b, fr_t, s0, s0 + 0.9, 3.4, TH - 0.8)
        cx, cy = fr.back((ua + ub) / 2, (va + vb) / 2 - out * 0.6)
        b.lathe(cx, cy, [(1.45, TH + 0.25, WHITE), (1.45, TH + 0.75, WHITE), (1.5, TH + 0.75, DOME), (1.42, TH + 1.15, DOME),
                         (1.2, TH + 1.6, DOME), (0.85, TH + 1.98, DOME), (0.4, TH + 2.2, DOME), (0.0, TH + 2.26, DOME)], seg=14)

    # the Dining Hall: an L, the hall (36 x 25 m) and its side wing, each under a gable; on the hall's gable end towards
    # the middle of the campus a lean-to of sheet along the eaves on slim posts, and broad steps (Commons "Dining hall of
    # Accra Academy.jpg")
    if bid == DINING:
        M = DiningFrame()
        u_front, sg = 0.0, -1
        P2 = lambda u, v, z: (*M.back(u, v), z)
        uo = u_front + sg * 2.6
        v0, v1 = -0.6, 25.8
        b.quad(P2(u_front, v0, H - 0.15), P2(uo, v0, H - 0.85), P2(uo, v1, H - 0.85), P2(u_front, v1, H - 0.15), ROOFS["red"])
        b.quad(P2(uo, v0, H - 1.1), P2(uo, v1, H - 1.1), P2(uo, v1, H - 0.85), P2(uo, v0, H - 0.85), FASCIA)
        for j in range(9):
            x, y = M.back(uo + 0.2, 25.2 * j / 8)
            b.lathe(x, y, [(0.0, -0.5, WOOD), (0.05, -0.5, WOOD), (0.05, H - 0.95, WOOD), (0.0, H - 0.95, WOOD)], seg=5)
        for st in range(4):
            b.prism(M.rect(-3.4 + 0.4 * st, 0.0, 0.0, 25.2), ZB, 0.05 + 0.12 * st, GREY, GREY)

    # the hall: pilasters, tall maroon doors on a stepped plinth, clerestory windows, the crest
    if bid == HALL:
        for v_side in (V0, V1):
            outward = 1 if v_side == V1 else -1
            for st in range(3):                                    # the steps along the front
                d = 1.8 - st * 0.6
                vv = (v_side, v_side + outward * d)
                b.prism(fr.rect(U0, U1, min(vv), max(vv)), ZB, 0.2 + st * 0.2, GREY, GREY)
            nb = 8
            bw = (U1 - U0) / nb
            for j in range(nb + 1):
                uc = U0 + j * bw
                vv = (v_side, v_side + outward * 0.3)
                b.prism(fr.rect(uc - 0.3, uc + 0.3, min(vv), max(vv)), 0.6, H, WHITE, WHITE)
            # doors and clerestory windows: on the wall frame of this long side
            a, c = (fr.back(U0, v_side), fr.back(U1, v_side)) if outward < 0 else (fr.back(U1, v_side), fr.back(U0, v_side))
            fr_e, l = A.frame_of(a, c)
            for j in range(nb):
                sc = (j + 0.5) * bw
                on_wall(fr_e, sc - 0.85, 0.6, 1.7, 2.9, DOORS, 0.0)
                window(fr_e, sc - 1.1, 5.0, 2.2, 1.0)
            if outward > 0:
                (o, t, nn) = fr_e[0], fr_e[1], fr_e[2]
                P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
                s = l / 2
                b.quad(P(s - 0.45, 0.32, 3.8), P(s + 0.45, 0.32, 3.8), P(s + 0.45, 0.32, 4.8), P(s - 0.45, 0.32, 4.8), GOLD)
        for u_side in (U0, U1):                                    # breeze-block screens at the ends
            a, c = (fr.back(u_side, V1), fr.back(u_side, V0)) if u_side == U0 else (fr.back(u_side, V0), fr.back(u_side, V1))
            fr_e, l = A.frame_of(a, c)
            for s0 in (1.5, l - 5.0):
                screen_panel(b, fr_e, s0, s0 + 3.5, 1.0, 5.6)

    # the roof
    mat = ROOFS[col]
    if bid in FLAT:
        b.prism(A.offset_ring(ring, 0.05), H, H + 1.0, WHITE)
        b.polygon(ring, H + 0.2, DECK)
    elif bid == DINING:
        M = DiningFrame()
        gable(b, M, 0.0, 36.0, 0.0, 25.2, H, mat)                  # the hall
        gable(b, Swap(M), 25.2, 51.1, 0.1, 19.2, H, mat)            # the side wing, its ridge the other way
        b.hip_roof(M.rect(0.1, 15.4, 46.4, 57.2), H, PITCH * 5.4, 0.9, mat, fascia=FASCIA)
    else:
        hip_union(b, fr, uv, H, mat)
    if bid in TANKS:                                               # black water tanks on the roof
        for j in range(3):
            x, y = fr.back(U0 + (U1 - U0) * (0.3 + 0.2 * j), (V0 + V1) / 2)
            b.lathe(x, y, [(0.0, H + 1.0, TANK), (0.8, H + 1.0, TANK), (0.8, H + 2.6, TANK), (0.0, H + 2.7, TANK)], seg=10)
    b.done()


campus_fps = []
for fp in S["footprints"]:
    o = fp["rings"][0]["outer"]
    if len(o) >= 3 and inside(centroid([tuple(p) for p in o]), CAMPUS):
        campus_fps.append(fp)
for k, fp in enumerate(campus_fps):
    building(k, fp)
print(stats)

# ------------------------------------------------------------------------------------------------ the grounds
gr = A.Builder("drape_aa_ground")
for f in S["features"]:
    t = f["tags"]
    if f["kind"] != "area" or not f["rings"]:
        continue
    o = [tuple(p) for p in f["rings"][0]["outer"]]
    if not inside(centroid(o), CAMPUS):
        continue
    holes = [[tuple(p) for p in h] for h in f["rings"][0].get("holes", [])]
    if t.get("landuse") == "grass":
        fine(gr, A.ccw(o), [A.ccw(h)[::-1] for h in holes], 0.06, LAWN)
    elif t.get("natural") == "wood":
        fine(gr, A.ccw(o), [], 0.05, WOODS)
    elif t.get("leisure") == "park":                               # Interact Square: the parade square
        fine(gr, A.ccw(o), [], 0.08, PAVING)
    elif t.get("leisure") in ("pitch", "sports_centre"):
        surf = TURF if t.get("sport") == "soccer" else COURT
        ring = A.ccw(o)
        fine(gr, ring, [], 0.1 if surf is TURF else 0.12, surf)
        fr = Frame(ring)
        uv = [fr.to(p) for p in ring]
        us, vs = [p[0] for p in uv], [p[1] for p in uv]
        U0, U1, V0, V1 = min(us) + 1.5, max(us) - 1.5, min(vs) + 1.5, max(vs) - 1.5
        Lw = 0.12
        Q = lambda u0, u1, v0, v1: gr.polygon(fr.rect(u0, u1, v0, v1), 0.16, LINE)
        if t.get("sport") == "soccer":
            for u0, u1, v0, v1 in ((U0, U1, V0, V0 + Lw), (U0, U1, V1 - Lw, V1), (U0, U0 + Lw, V0, V1), (U1 - Lw, U1, V0, V1),
                                   ((U0 + U1) / 2 - Lw / 2, (U0 + U1) / 2 + Lw / 2, V0, V1)):
                Q(u0, u1, v0, v1)
            for side in (U0, U1):                                  # the penalty boxes
                dd = 12.0 if side == U0 else -12.0
                vm, hw = (V0 + V1) / 2, min(16.0, (V1 - V0) / 2 - 2)
                ua, ub = sorted((side, side + dd))
                Q(ua, ub, vm - hw, vm - hw + Lw)
                Q(ua, ub, vm + hw - Lw, vm + hw)
                Q(side + dd - Lw / 2, side + dd + Lw / 2, vm - hw, vm + hw)
            cu, cv = (U0 + U1) / 2, (V0 + V1) / 2                  # the centre circle
            for m in range(24):
                a0, a1 = 2 * math.pi * m / 24, 2 * math.pi * (m + 1) / 24
                p0, p1 = fr.back(cu + 7.0 * math.cos(a0), cv + 7.0 * math.sin(a0)), fr.back(cu + 7.0 * math.cos(a1), cv + 7.0 * math.sin(a1))
                q0, q1 = fr.back(cu + 6.88 * math.cos(a0), cv + 6.88 * math.sin(a0)), fr.back(cu + 6.88 * math.cos(a1), cv + 6.88 * math.sin(a1))
                gr.face([(*p0, 0.16), (*p1, 0.16), (*q1, 0.16), (*q0, 0.16)], LINE)
        else:                                                      # tennis: the court's outline and the net line
            for u0, u1, v0, v1 in ((U0, U1, V0, V0 + Lw), (U0, U1, V1 - Lw, V1), (U0, U0 + Lw, V0, V1), (U1 - Lw, U1, V0, V1),
                                   ((U0 + U1) / 2 - Lw / 2, (U0 + U1) / 2 + Lw / 2, V0, V1)):
                Q(u0, u1, v0, v1)
# the K. G. Konuah courtyard: paving round the bust (its place from the satellite)
COURT_C = (-81.7, 58.5)
hall_fp = next(fp for fp in campus_fps if fp["id"] == HALL)
hfr = Frame(A.ccw([tuple(p) for p in hall_fp["rings"][0]["outer"]]))
cu, cv = hfr.to(COURT_C)
fine(gr, hfr.rect(cu - 9, cu + 9, cv - 8, cv + 8), [], 0.08, TERRACOTTA, maxe=6.0)
gr.done()

# monuments: the bust in the courtyard, the founders' monument on the roundabout's island, the flagstaff on the square
mon = A.Builder("ground-mon-aa")
x, y = COURT_C
mon.lathe(x, y, [(1.2, -0.6, GREY), (1.2, 0.4, GREY), (0.8, 0.4, WHITE), (0.8, 1.9, WHITE), (0.55, 1.9, DARK), (0.45, 2.4, DARK),
                 (0.3, 2.8, DARK), (0.0, 2.9, DARK)], seg=8)
mon.done()
island = next((f for f in S["features"] if f["kind"] == "area" and f["tags"].get("landuse") == "grass"
               and 150 < abs(area([tuple(p) for p in f["rings"][0]["outer"]])) < 260), None)
if island:
    ix, iy = centroid([tuple(p) for p in island["rings"][0]["outer"]])
    m2 = A.Builder("ground-isl-aa")
    m2.box(ix - 1.2, iy - 1.2, -0.6, ix + 1.2, iy + 1.2, 0.5, GREY)
    m2.box(ix - 0.8, iy - 0.8, 0.5, ix + 0.8, iy + 0.8, 2.6, WHITE)
    m2.box(ix - 0.95, iy - 0.95, 2.6, ix + 0.95, iy + 0.95, 2.8, WHITE, skip_bottom=False)
    m2.done()
square = next((f for f in S["features"] if f["kind"] == "area" and f["tags"].get("name") == "Interact Square"), None)
if square:
    sq = [tuple(p) for p in square["rings"][0]["outer"]]
    sx, sy = centroid(sq)
    fl = A.Builder("ground-flag-aa")
    fl.lathe(sx, sy, [(0.0, -0.5, STEEL), (0.09, -0.5, STEEL), (0.05, 10.0, STEEL), (0.0, 10.2, STEEL)], seg=8)
    for j, mat in enumerate((FLAG_R, FLAG_Y, FLAG_G)):
        za, zb = 9.8 - 0.6 * (j + 1), 9.8 - 0.6 * j
        fl.quad((sx, sy, za), (sx + 2.7, sy, za), (sx + 2.7, sy, zb), (sx, sy, zb), mat)
    fl.box(sx - 1.5, sy - 1.5, -0.5, sx + 1.5, sy + 1.5, 0.35, GREY)
    fl.done()

# ------------------------------------------------------------------------------------------------ the wall and the gates
GATES = []                                                         # (point, width, kind)
for r in S["roads"]:
    hw = r["tags"].get("highway")
    line = [tuple(p) for p in r["line"]]
    for i in range(len(line) - 1):
        a, c = line[i], line[i + 1]
        for j in range(len(CAMPUS)):
            p, q = CAMPUS[j], CAMPUS[(j + 1) % len(CAMPUS)]
            d = (c[0] - a[0]) * (q[1] - p[1]) - (c[1] - a[1]) * (q[0] - p[0])
            if abs(d) < 1e-9:
                continue
            tt = ((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])) / d
            uu = ((p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0])) / d
            if 0 <= tt <= 1 and 0 <= uu <= 1:
                pt = (a[0] + (c[0] - a[0]) * tt, a[1] + (c[1] - a[1]) * tt)
                name = r["tags"].get("name", "")
                kind = "south" if name == "Darko Kwame Close" else "gate" if hw == "service" else "path"
                if all(math.dist(pt, g[0]) > 4.0 for g in GATES):
                    GATES.append((pt, 9.0 if kind == "south" else 6.5 if kind == "gate" else 2.0, kind, j))
print("gates", [(round(g[0][0]), round(g[0][1]), g[2]) for g in GATES])

wl = A.Builder("drape_aa_wall")
WH = 2.4
for j in range(len(CAMPUS)):
    p, q = CAMPUS[j], CAMPUS[(j + 1) % len(CAMPUS)]
    fr_e, l = A.frame_of(p, q)
    (o, t, nn) = fr_e
    cuts = []
    for pt, w, kind, je in GATES:                                  # every edge the opening reaches (a gate on a corner)
        s = (pt[0] - o[0]) * t[0] + (pt[1] - o[1]) * t[1]
        off = abs((pt[0] - o[0]) * nn[0] + (pt[1] - o[1]) * nn[1])
        if off < 1.0 and -w / 2 < s < l + w / 2:
            cuts.append((s - w / 2, s + w / 2))
    cuts.sort()
    spans, s0 = [], 0.0
    for a, c in cuts:
        if a > s0:
            spans.append((s0, a))
        s0 = max(s0, c)
    if s0 < l:
        spans.append((s0, l))
    for a, c in spans:
        if c - a < 0.3:
            continue
        wl.obox(fr_e, a, c, -0.12, 0.12, -0.6, WH, WALL)
        wl.obox(fr_e, a, c, -0.17, 0.17, WH, WH + 0.12, GREY, skip_bottom=False)
        npier = max(1, int((c - a) / 3.2))
        for m in range(npier + 1):
            s = a + m * (c - a) / npier
            wl.obox(fr_e, s - 0.22, s + 0.22, -0.22, 0.22, -0.6, WH + 0.25, WALL)
    for a, c in cuts:                                              # gate piers either side of each opening
        for s in (a, c):
            if not 0.0 <= s <= l:
                continue
            wl.obox(fr_e, s - 0.4, s + 0.4, -0.4, 0.4, -0.6, 3.0, WALL)
            wl.obox(fr_e, s - 0.48, s + 0.48, -0.48, 0.48, 3.0, 3.18, GREY, skip_bottom=False)
for pt, w, kind, je in GATES:
    if kind == "path":
        continue
    p, q = CAMPUS[je], CAMPUS[(je + 1) % len(CAMPUS)]
    fr_e, l = A.frame_of(p, q)
    (o, t, nn) = fr_e
    s = (pt[0] - o[0]) * t[0] + (pt[1] - o[1]) * t[1]
    # the blue sliding gates: two leaves, slid open a little, ribbed sheet on a frame
    for side in (-1, 1):
        a0 = s + side * 0.4
        a1 = s + side * (w / 2 - 0.4)
        lo, hi = sorted((a0, a1))
        wl.obox(fr_e, lo, hi, 0.25, 0.35, 0.1, 2.5, GATE_BLUE, skip_bottom=False)
        for r in range(int((hi - lo) / 0.25)):
            x0 = lo + r * 0.25
            wl.obox(fr_e, x0, x0 + 0.05, 0.35, 0.39, 0.1, 2.5, GATE_BLUE)
wl.done()
# the gatehouse at the South Gate: inside, to the right seen from the road, under a gable
south = next((g for g in GATES if g[2] == "south"), None)
if south:
    pt, w, kind, je = south
    p, q = CAMPUS[je], CAMPUS[(je + 1) % len(CAMPUS)]
    fr_e, l = A.frame_of(p, q)
    (o, t, nn) = fr_e
    s = (pt[0] - o[0]) * t[0] + (pt[1] - o[1]) * t[1]
    gh = A.Builder("ground-gh-aa")
    inward = (-nn[0], -nn[1])
    # its front wall on the wall line, right of the gate seen from the road, its gable showing over the wall
    c0 = (o[0] + t[0] * (s + w / 2 + 3.2) + inward[0] * 2.2, o[1] + t[1] * (s + w / 2 + 3.2) + inward[1] * 2.2)
    ring = A.ccw([(c0[0] + t[0] * a + inward[0] * b2, c0[1] + t[1] * a + inward[1] * b2) for a, b2 in ((-2.6, -2.2), (2.6, -2.2), (2.6, 2.2), (-2.6, 2.2))])
    gh.prism(ring, -0.8, 3.3, WHITE)
    gfr = Frame(ring)
    guv = [gfr.to(p2) for p2 in ring]
    gu, gv = [p2[0] for p2 in guv], [p2[1] for p2 in guv]
    gable(gh, gfr, min(gu), max(gu), min(gv), max(gv), 3.3, ROOFS["grey"], over=0.6)
    fe, fl2 = A.frame_of(ring[0], ring[1])
    gh.done()
    window(fe, fl2 / 2 - 0.6, 1.0, 1.2, 1.1)

# ------------------------------------------------------------------------------------------------ the trees
trees = [(p["x"], p["y"]) for p in S["points"] if p["tags"].get("natural") == "tree" and inside((p["x"], p["y"]), CAMPUS)]
for f in S["features"]:
    if f["kind"] == "area" and f["tags"].get("natural") == "wood":
        o = [tuple(p) for p in f["rings"][0]["outer"]]
        if not inside(centroid(o), CAMPUS):
            continue
        xs, ys = [p[0] for p in o], [p[1] for p in o]
        x = min(xs)
        while x < max(xs):
            y = min(ys)
            while y < max(ys):
                pt = (x + random.uniform(-3, 3), y + random.uniform(-3, 3))
                if inside(pt, o):
                    trees.append(pt)
                y += 9.0
            x += 9.0
for x, y in trees:
    sc = random.uniform(0.8, 1.35)
    rot = random.uniform(0, 2 * math.pi)
    PLACE.append((TREE_TRUNK, (x, y, 0.0), rot, (sc, sc, sc)))
    PLACE.append((random.choice((TREE_CANOPY, TREE_CANOPY2)), (x, y, 0.0), rot, (sc, sc, sc)))
print(len(trees), "trees,", len(PLACE), "instances")

A.instances("perch_aa", PLACE)
A.export("accra-academy", gpu_instances=True)
