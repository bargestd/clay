"""Accra Academy (1931; on this campus since 1956), Bubuashie, Accra: the whole campus.

References (looked at only; docs/hero/accra-academy/notes.md): Wikimedia Commons, by Osy (CC BY-SA 3.0) unless noted:
"Accra Academy Administration Block.jpg", "Accra Academy campus.jpg", "Accra Academy Science Resource Centre.JPG",
"Dining hall of Accra Academy.jpg", "Nana Akuako Sarpong hall.jpg", "K. G. Konuah hall of Accra Academy.jpg", "S.S Sackey
Block.jpg", "Aglionby library of Accra Academy.jpg"; "South Gate- Main school entrance - panoramio.jpg" (Simon Ontoyin,
CC BY-SA 3.0); Kobina's photos (9 Oct 2026) of the arched main gateway, the gateway with the palm avenue up to the
K. G. Konuah Hall, and the hall's front steps with the clock tower; the satellite, looked at only, for roof colours and
where the clock tower stands. OSM (blender/sites/
accra-academy.json): the campus (way/339660117), its buildings, lawns, woods, pitches, the parade square (Interact
Square), its roads and paths, and 150 mapped trees.

- Every building on its own ground (an object per building named ground-midb<k>: the runtime stands each on the mean
  ground under it, its walls running 4 m down; the campus falls about 10 m from north-west to south-east).
- White walls; the maroon base band on the newer, red- and blue-roofed blocks; dark-brown framed windows and maroon
  doors; verandas (galleries on the upper floors) along one long side of the long classroom and dormitory blocks, facing
  the middle of the campus; breeze-block screens at their ends; low hip roofs of sheet with broad eaves and dark fascias
  (brown-grey, red, or blue on the Nana Akuoko Sarpong Hall), drawn as the union of hips over the plan's maximal
  rectangles, so L, T and U plans get their valleys; the Dining Hall under a gable.
- The K. G. Konuah Hall: eight bays between white pilasters, tall maroon double doors, clerestory windows under the
  eaves, the crest, breeze-block screens at the ends; on its platform facing the avenue a broad flight of white steps
  the length of the hall and past the clock tower. The clock tower at its west corner shares the hall's ground: a
  slender white shaft with slits, square dials under a low brown skirt roof, a lantern of lattice screens, a brown cap.
  The administration block beside it stands on a terrace walled in rubble stone.
- The grounds, draped over the terrain: the lawns and woods, the Astro pitch and the tennis courts with their markings,
  the parade square, the roundabout's island with its monument, the K. G. Konuah courtyard and its bust.
- The perimeter wall (white, piers, coping), the east gate and the north footpath gate; the main gate on Darko Kwame
  Close an arched gateway: two tall white pylons battered at the foot carrying lattice lanterns under brown caps, the
  great round arch between them with its brown archivolt, terracotta soffit and curved brown coping, the crest (no
  lettering), two gatehouses and the black sliding gate under it; the avenue of oil palms up to the hall.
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
DOOR = A.op("render", "#66291f", rough=0.6, wear=0.25)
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
BROWN = A.op("render", "#5a3b2c", rough=0.6, wear=0.3)                # the clock tower's skirt and cap
ARCH_BROWN = A.op("render", "#9a6844", rough=0.6, wear=0.3)           # the gateway's archivolt and coping
TERRA_SOFFIT = A.op("tile", "#c58a63", rough=0.8, wear=0.3)
DIAL = A.op("render", "#fbfaf6", rough=0.5)
BLACK = A.op("metal", "#1d1d1d", rough=0.5, metal=0.3)
STEPS_W = A.op("concrete", "#e3e0d8", rough=0.85, wear=0.45)
RUBBLE = A.op("stone", "#6e5242", rough=0.9, wear=0.45)
ASPHALT = A.op("concrete", "#4b4d50", rough=0.9, wear=0.3)
LANDING = A.op("concrete", "#b3a895", rough=0.9, wear=0.45)          # the hall's landings (tan concrete in the aerial)
GATE_BLACK = A.op("metal", "#1b1c1e", rough=0.5, metal=0.6)
FROND = A.op("render", "#4a7432", rough=0.9)
PALM_BARK = A.op("render", "#6f5e49", rough=0.9)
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
# oil palms for the avenue (Kobina's photo from the gate): a short rough trunk under a bushy crown of drooping fronds
PALM_STEM = tree_mesh("aa_palm_trunk", PALM_BARK, [(0.32, -0.5), (0.26, 2.5), (0.3, 4.6), (0.4, 5.3)], seg=6)
_fr = []
for k in range(13):
    a = 2 * math.pi * k / 13 + (0.25 if k % 2 else 0.0)
    ca, sa = math.cos(a), math.sin(a)
    rise = 0.6 if k % 2 else 0.0
    pts = [(0.0, 5.2), (1.0, 6.1 + rise), (2.2, 6.3 + rise), (3.2, 5.7 + rise), (3.7, 4.8 + rise)]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        w0, w1 = 0.45 * (1 - r0 / 4.0) + 0.08, 0.45 * (1 - r1 / 4.0) + 0.08
        p0, p1, qq = (ca * r0, sa * r0), (ca * r1, sa * r1), (-sa, ca)
        _fr += [[(p0[0] - qq[0] * w0, p0[1] - qq[1] * w0, z0), (p0[0] + qq[0] * w0, p0[1] + qq[1] * w0, z0), (p1[0] + qq[0] * w1, p1[1] + qq[1] * w1, z1)],
                [(p0[0] - qq[0] * w0, p0[1] - qq[1] * w0, z0), (p1[0] + qq[0] * w1, p1[1] + qq[1] * w1, z1), (p1[0] - qq[0] * w1, p1[1] - qq[1] * w1, z1)]]
PALM_CROWN = A.template_mesh("aa_palm_crown", _fr, FROND)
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


def lattice(bld, P, s0, s1, z0, z1, cols, rows, bar=0.05):
    """A white lattice over a dark opening on a face: P(s, d, z) maps the face's (along, out, up) to the world."""
    bld.quad(P(s0, 0.015, z0), P(s1, 0.015, z0), P(s1, 0.015, z1), P(s0, 0.015, z1), DARK)
    for c in range(cols + 1):
        x = s0 + (s1 - s0) * c / cols
        bld.quad(P(x - bar, 0.035, z0), P(x + bar, 0.035, z0), P(x + bar, 0.035, z1), P(x - bar, 0.035, z1), WHITE)
    for r in range(rows + 1):
        z = z0 + (z1 - z0) * r / rows
        bld.quad(P(s0, 0.035, z - bar), P(s1, 0.035, z - bar), P(s1, 0.035, z + bar), P(s0, 0.035, z + bar), WHITE)


def clock_tower(name, centre, au, av, z0):
    """The K. G. Konuah Hall's clock tower (Kobina's photo, 9 Oct 2026): a slender white shaft standing on the hall's
    platform, a slit on each face at three heights, a square dial on each face under a low brown skirt roof, a white
    lantern of lattice screens, a brown cornice and a low pyramid cap with a finial."""
    tb = A.Builder(name)
    cx, cy = centre
    XYt = lambda u, v: (cx + au[0] * u + av[0] * v, cy + au[1] * u + av[1] * v)
    P3t = lambda u, v, z: (*XYt(u, v), z)
    sq = lambda h, z: [P3t(-h, -h, z), P3t(h, -h, z), P3t(h, h, z), P3t(-h, h, z)]
    FACES = ((0.0, -1.0), (1.0, 0.0), (0.0, 1.0), (-1.0, 0.0))

    def face_P(k, half):
        nu, nv = FACES[k]
        tu, tv = -nv, nu
        return lambda s_, d, z: P3t(nu * (half + d) + tu * s_, nv * (half + d) + tv * s_, z)

    SW, TOP = 1.6, z0 + 17.0
    tb.loft([sq(SW, ZB), sq(SW, TOP)], WHITE)
    tb.loft([sq(SW + 0.06, TOP - 0.7), sq(SW + 0.06, TOP)], WHITE)                 # the band under the eaves
    for k in range(4):
        P = face_P(k, SW)
        for zs in (5.1, 8.2, 11.3):
            tb.quad(P(-0.09, 0.01, z0 + zs), P(0.09, 0.01, z0 + zs), P(0.09, 0.01, z0 + zs + 0.65), P(-0.09, 0.01, z0 + zs + 0.65), DARK)
        ZC, R = z0 + 15.3, 1.0
        tb.quad(P(-R - 0.07, 0.04, ZC - R - 0.07), P(R + 0.07, 0.04, ZC - R - 0.07), P(R + 0.07, 0.04, ZC + R + 0.07), P(-R - 0.07, 0.04, ZC + R + 0.07), DARK)
        tb.quad(P(-R, 0.07, ZC - R), P(R, 0.07, ZC - R), P(R, 0.07, ZC + R), P(-R, 0.07, ZC + R), DIAL)
        for hh in range(12):                                       # dashes round the dial, longer at the quarters
            ang = 2 * math.pi * hh / 12
            ux, uz = math.sin(ang), math.cos(ang)
            r1, r0 = 0.88, (0.62 if hh % 3 == 0 else 0.72)
            w = 0.045
            px, pz = -uz, ux
            tb.quad(P(ux * r0 - px * w, 0.09, ZC + uz * r0 - pz * w), P(ux * r0 + px * w, 0.09, ZC + uz * r0 + pz * w),
                    P(ux * r1 + px * w, 0.09, ZC + uz * r1 + pz * w), P(ux * r1 - px * w, 0.09, ZC + uz * r1 - pz * w), BLACK)
        for ang, ln, w in ((math.radians(-60 + 9 * k), 0.5, 0.06), (math.radians(115 + 5 * k), 0.78, 0.045)):
            ux, uz = math.sin(ang), math.cos(ang)
            px, pz = -uz, ux
            tb.quad(P(-px * w, 0.1, ZC - pz * w), P(px * w, 0.1, ZC + pz * w), P(ux * ln + px * w, 0.1, ZC + uz * ln + pz * w),
                    P(ux * ln - px * w, 0.1, ZC + uz * ln - pz * w), BLACK)
    # the low brown skirt roof, the lantern of lattice screens, its cornice, the pyramid cap, the finial
    E = 2.5
    tb.loft([sq(E, TOP - 0.15), sq(E, TOP), sq(1.1, TOP + 0.6)], BROWN)
    tb.face(sq(E, TOP - 0.15)[::-1], WHITE)
    LW, L0, L1 = 0.95, TOP + 0.6, TOP + 3.4
    tb.loft([sq(LW, L0), sq(LW, L1)], WHITE)
    for k in range(4):
        lattice(tb, face_P(k, LW), -0.72, 0.72, L0 + 0.3, L1 - 0.3, 6, 10, bar=0.03)
    tb.loft([sq(1.25, L1), sq(1.25, L1 + 0.22)], BROWN)
    tb.face(sq(1.25, L1)[::-1], WHITE)
    apex = P3t(0.0, 0.0, L1 + 1.05)
    ring = sq(1.35, L1 + 0.22)
    for i in range(4):
        tb.face([ring[i], ring[(i + 1) % 4], apex], BROWN)
    x, y = XYt(0.0, 0.0)
    tb.lathe(x, y, [(0.0, L1 + 1.0, DARK), (0.08, L1 + 1.0, DARK), (0.12, L1 + 1.2, DARK), (0.05, L1 + 1.35, DARK), (0.02, L1 + 1.9, DARK),
                    (0.0, L1 + 1.92, DARK)], seg=6)
    return tb.done()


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
ADMIN = "w741341025"                                               # the administration block west of the tower
TOWER_AT = (-76.5, 45.0)                                           # the clock tower (the hall's west corner, from the satellite)
HALL_LIFT = 0.5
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
    n_place = len(PLACE)
    lifted = []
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
        to_gate = (-0.52, -0.85)
        front = V1 if fr.v[0] * to_gate[0] + fr.v[1] * to_gate[1] > 0 else V0
        # The front, from Kobina's photos and his marked-up aerial (9 Oct 2026), in the hall's own axes (s along the front
        # from its west corner, d out towards the avenue): two steps up into the hall from a long paved landing (L2) the
        # length of the front, which runs out between the administration block and the S. S. Sackey Block; then a flight
        # down to a narrow landing (L1) and a second flight down to the drop-off. Behind the hall a paved apron at its back
        # doors and two flights with a landing between rise to the higher ground. Treads white, landings paved, sides white.
        HF = A.frame_of((-77.4, 47.9), (-50.5, 30.9))[0]
        FL = 0.6                                                   # the floor at the doors

        def slab(s0, s1, d0, d1, top, tread=LANDING):
            b.obox(HF, s0, s1, min(d0, d1), max(d0, d1), ZB, top - 0.06, WHITE)
            b.obox(HF, s0, s1, min(d0, d1), max(d0, d1), top - 0.06, top, tread, skip_bottom=False)

        slab(3.9, 31.8, 0.0, 0.42, FL, STEPS_W)                    # the two steps along the doors
        slab(3.9, 31.8, 0.42, 0.84, FL - 0.15, STEPS_W)
        L2 = FL - 0.3
        slab(3.9, 31.8, 0.84, 4.8, L2)                             # L2: the length of the front ...
        slab(7.4, 25.6, 4.8, 10.0, L2)                             # ... and out between the two blocks
        b.obox(HF, 6.2, 7.4, 4.8, 10.0, ZB, L2 + 0.35, RUBBLE)     # a planter along the administration block's end
        b.obox(HF, 6.25, 7.35, 4.85, 9.95, L2 + 0.35, L2 + 0.4, LAWN, skip_bottom=False)
        b.obox(HF, 25.6, 26.0, 4.8, 10.0, ZB, L2 + 0.4, WHITE)     # and a low white wall at the other side
        d, z = 10.0, L2
        flights = [(6, None), (0, 1.0), (9, None)]                 # six risers, L1, nine risers (the last few in the ground)
        for risers, landing in flights:
            if landing:
                slab(7.4, 25.6, d, d + landing, z)
                for s0 in (7.0, 25.6):
                    b.obox(HF, s0, s0 + 0.4, d, d + landing, ZB, z + 0.4, RUBBLE if s0 < 10 else WHITE)
                d += landing
                continue
            for _ in range(risers):
                z -= 0.16
                slab(7.4, 25.6, d, d + 0.3, z, STEPS_W)
                for s0 in (7.0, 25.6):                             # cheek walls stepping down beside the flights
                    b.obox(HF, s0, s0 + 0.4, d, d + 0.3, ZB, z + 0.4, RUBBLE if s0 < 10 else WHITE)
                d += 0.3
        HB = 18.2                                                  # the hall's depth: the back wall
        slab(1.0, 31.8, -HB - 6.0, -HB, FL - 0.15)                 # the apron at the back doors
        d, z = -HB - 6.0, FL - 0.15
        for risers, landing in ((4, None), (0, 1.6), (4, None), (0, 3.0)):
            if landing:
                slab(5.0 if landing < 2 else 2.0, 23.0 if landing < 2 else 27.0, d - landing, d, z)
                d -= landing
                continue
            for _ in range(risers):
                z += 0.16
                slab(5.0, 23.0, d - 0.35, d, z, STEPS_W)
                d -= 0.35
        for v_side in (V0, V1):
            outward = 1 if v_side == V1 else -1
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
            if v_side == front:
                (o, t, nn) = fr_e[0], fr_e[1], fr_e[2]
                P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
                s = l / 2
                b.quad(P(s - 0.45, 0.32, 3.8), P(s + 0.45, 0.32, 3.8), P(s + 0.45, 0.32, 4.8), P(s - 0.45, 0.32, 4.8), GOLD)
        for u_side in (U0, U1):                                    # breeze-block screens at the ends
            a, c = (fr.back(u_side, V1), fr.back(u_side, V0)) if u_side == U0 else (fr.back(u_side, V0), fr.back(u_side, V1))
            fr_e, l = A.frame_of(a, c)
            for s0 in (1.5, l - 5.0):
                screen_panel(b, fr_e, s0, s0 + 3.5, 1.0, 5.6)
        # the clock tower at the hall's west corner, on the same ground (it stands on the hall's platform)
        lifted.append(clock_tower(f"ground-midb{k}-tower", TOWER_AT, fr.u, fr.v, 0.6))

    # the administration block beside the tower stands on a terrace walled in rubble stone along its front and its end
    # towards the hall (Kobina's photo), a white coping on top
    if bid == ADMIN:
        a_, c_ = (-114.6, 51.1), (-80.9, 30.7)                     # its front; the east end meets the hall's steps
        ia = min(range(len(ring)), key=lambda i: math.dist(ring[i], a_))
        ic = min(range(len(ring)), key=lambda i: math.dist(ring[i], c_))
        pa, pc = ring[ia], ring[ic]
        fr_t, lt = A.frame_of(pa, pc)
        if (ic - ia) % len(ring) != 1:                             # the ring runs the other way: keep the outward side
            fr_t, lt = A.frame_of(pc, pa)
        east0 = math.dist(fr_t[0], c_) < 1.0
        e0, e1 = (0.0, lt + 3.0) if east0 else (-3.0, lt)
        b.obox(fr_t, e0, e1, 0.0, 3.0, ZB, 0.95, RUBBLE)
        b.obox(fr_t, e0, e1, 2.75, 3.1, 0.95, 1.15, WHITE, skip_bottom=False)
        b.obox(fr_t, e0, e1, 0.0, 2.75, 0.95, 1.0, PAVING)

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
    lifted.append(b.done())
    if bid == HALL:
        # the hall's floor stands some 2.2 m over the drop-off (Kobina's photos), more than the mean ground under it gives:
        # the hall, its tower, its steps and their windows and doors go up together
        for ob in lifted:
            ob.location.z += HALL_LIFT
        for i in range(n_place, len(PLACE)):
            mesh, (x, y, z), rot, scl = PLACE[i]
            PLACE[i] = (mesh, (x, y, z + HALL_LIFT), rot, scl)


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
# the drop-off in front of the hall's steps: asphalt with a dashed white line (Kobina's photo; the satellite)
HQ = lambda s_, d_: (-77.4 + 0.8454 * s_ - 0.5343 * d_, 47.9 - 0.5343 * s_ - 0.8454 * d_)
fine(gr, A.ccw([HQ(6.5, 15.4), HQ(38.0, 15.4), HQ(38.0, 29.5), HQ(-6.0, 29.5), HQ(-6.0, 19.8), HQ(6.5, 19.8)]), [], 0.05, ASPHALT)
for k in range(14):
    s_ = -4.0 + k * 3.0
    gr.polygon(A.ccw([HQ(s_, 22.4), HQ(s_ + 1.6, 22.4), HQ(s_ + 1.6, 22.55), HQ(s_, 22.55)]), 0.08, LINE)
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
                    GATES.append((pt, 23.0 if kind == "south" else 6.5 if kind == "gate" else 2.0, kind, j))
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
            cuts.append((s - w / 2, s + w / 2, kind))
    cuts.sort()
    spans, s0 = [], 0.0
    for a, c, _ in cuts:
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
    for a, c, kind in cuts:                                        # gate piers either side of each opening
        if kind == "south":                                        # the gateway's pylons stand there
            continue
        for s in (a, c):
            if not 0.0 <= s <= l:
                continue
            wl.obox(fr_e, s - 0.4, s + 0.4, -0.4, 0.4, -0.6, 3.0, WALL)
            wl.obox(fr_e, s - 0.48, s + 0.48, -0.48, 0.48, 3.0, 3.18, GREY, skip_bottom=False)
for pt, w, kind, je in GATES:
    if kind in ("path", "south"):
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
# ------------------------------------------------------------------------------------------------ the main gate
# The arched gateway where Darko Kwame Close comes in from Dr. Busia High Street (Kobina's photos, 9 Oct 2026): two tall
# white pylons battered at the foot, each carrying a small white lantern of lattice screens over a brown pent ledge and
# under a brown pyramid cap; between them a great round arch with a brown archivolt and a soffit of terracotta tiles, the
# white attic above it under a brown coping that curves up to the middle, the crest at its centre (its lettering left
# out); under the arch two white gatehouses either side of the black sliding gate; hedges along the approach.
south = next((g for g in GATES if g[2] == "south"), None)
if south:
    G = south[0]
    road = [tuple(p) for p in next(r for r in S["roads"] if r["tags"].get("name") == "Darko Kwame Close")["line"]]
    ti = max(range(len(road) - 1), key=lambda i: -min(math.dist(road[i], G), math.dist(road[i + 1], G)))
    rd = (road[ti + 1][0] - road[ti][0], road[ti + 1][1] - road[ti][1])
    rl = math.hypot(*rd)
    out = (-rd[0] / rl, -rd[1] / rl)                               # outwards: back down the road, away from the campus
    if out[0] * (road[0][0] - G[0]) + out[1] * (road[0][1] - G[1]) < 0:
        out = (-out[0], -out[1])
    tg = (-out[1], out[0])                                         # along the gateway
    gfr = (G, tg, out)
    GP = lambda s_, d, z: (G[0] + tg[0] * s_ + out[0] * d, G[1] + tg[1] * s_ + out[1] * d, z)
    gw = A.Builder("ground-gate-aa")
    # the pylons
    for sc in (-9.0, 9.0):
        rect = lambda hs, hd, z: [GP(sc - hs, -hd, z), GP(sc + hs, -hd, z), GP(sc + hs, hd, z), GP(sc - hs, hd, z)]
        gw.loft([rect(2.45, 2.0, -1.5), rect(2.4, 1.95, 0.0), rect(1.85, 1.55, 3.0), rect(1.7, 1.45, 6.0), rect(1.5, 1.3, 11.0)], WHITE)
        gw.loft([rect(1.7, 1.5, 11.0), rect(1.7, 1.5, 11.3)], WHITE)
        gw.face(rect(1.7, 1.5, 11.3), WHITE)
        gw.loft([rect(1.95, 1.75, 11.3), rect(1.05, 1.05, 11.75)], BROWN)       # the pent ledge
        gw.face(rect(1.95, 1.75, 11.3)[::-1], WHITE)
        gw.loft([rect(1.0, 1.0, 11.75), rect(1.0, 1.0, 13.85)], WHITE)        # the lantern
        for fs in (0, 1, 2, 3):
            # each face's own (along, out) axes
            ou, ov = ((0.0, 1.0), (1.0, 0.0), (0.0, -1.0), (-1.0, 0.0))[fs]
            au_, av_ = -ov, ou
            P = lambda a, d, z, ou=ou, ov=ov, au_=au_, av_=av_: GP(sc + ou * (1.0 + d) + au_ * a, ov * (1.0 + d) + av_ * a, z)
            lattice(gw, P, -0.6, 0.6, 12.15, 13.45, 5, 6, bar=0.035)
        gw.loft([rect(1.25, 1.25, 13.85), rect(1.25, 1.25, 14.05)], BROWN)
        cap = rect(1.35, 1.35, 14.05)
        top = GP(sc, 0.0, 15.15)
        for i in range(4):
            gw.face([cap[i], cap[(i + 1) % 4], top], BROWN)
        gw.face(cap[::-1], WHITE)
        x, y = GP(sc, 0.0, 0.0)[:2]
        gw.lathe(x, y, [(0.0, 15.1, DARK), (0.06, 15.1, DARK), (0.1, 15.3, DARK), (0.0, 15.6, DARK)], seg=6)
    # the arch: faces of the attic over the opening, the soffit, the archivolt, the coping
    R, ZA, HW = 7.3, 1.0, 1.25
    z_arch = lambda s_: ZA + math.sqrt(max(0.0, R * R - s_ * s_))
    z_top = lambda s_: 10.4 + 2.0 * (1 - (s_ / R) ** 2)
    N = 28
    for m in range(N):
        sa, sb = -R + 2 * R * m / N, -R + 2 * R * (m + 1) / N
        for d in (-HW, HW):
            gw.quad(GP(sa, d, z_arch(sa)), GP(sb, d, z_arch(sb)), GP(sb, d, z_top(sb)), GP(sa, d, z_top(sa)), WHITE)
        gw.quad(GP(sa, -HW, z_arch(sa)), GP(sb, -HW, z_arch(sb)), GP(sb, HW, z_arch(sb)), GP(sa, HW, z_arch(sa)), TERRA_SOFFIT)
        # the coping: a brown cap along the curved top
        ta, tb_ = z_top(sa), z_top(sb)
        gw.quad(GP(sa, -HW - 0.15, ta + 0.25), GP(sb, -HW - 0.15, tb_ + 0.25), GP(sb, HW + 0.15, tb_ + 0.25), GP(sa, HW + 0.15, ta + 0.25), ARCH_BROWN)
        for d in (-HW - 0.15, HW + 0.15):
            gw.quad(GP(sa, d, ta - 0.1), GP(sb, d, tb_ - 0.1), GP(sb, d, tb_ + 0.25), GP(sa, d, ta + 0.25), ARCH_BROWN)
    for m in range(N):                                             # the archivolt on both faces
        a0, a1 = math.pi * m / N, math.pi * (m + 1) / N
        for d in (-HW - 0.04, HW + 0.04):
            p0 = GP(-R * math.cos(a0), d, ZA + R * math.sin(a0))
            p1 = GP(-R * math.cos(a1), d, ZA + R * math.sin(a1))
            q1 = GP(-(R + 0.55) * math.cos(a1), d, ZA + (R + 0.55) * math.sin(a1))
            q0 = GP(-(R + 0.55) * math.cos(a0), d, ZA + (R + 0.55) * math.sin(a0))
            gw.quad(p0, p1, q1, q0, ARCH_BROWN)
    # the crest at the middle of the attic, both faces: a gilt plaque (no lettering)
    for d in (-HW - 0.06, HW + 0.06):
        gw.face([GP(-0.5, d, 9.55), GP(0.5, d, 9.55), GP(0.5, d, 10.7), GP(0.0, d, 10.95), GP(-0.5, d, 10.7)], GOLD)
    # the two gatehouses under the arch and the black sliding gate between them
    for s0_, s1_ in ((-6.9, -3.9), (3.9, 6.9)):
        gw.obox(gfr, s0_, s1_, -1.7, 0.9, -1.0, 3.0, WHITE)
        gw.obox(gfr, s0_ - 0.25, s1_ + 0.25, -1.95, 1.15, 3.0, 3.3, WHITE, skip_bottom=False)
        gw.obox(gfr, s0_ - 0.02, s1_ + 0.02, -1.72, 0.92, -1.0, 0.55, MAROON)
        inner = s1_ if s0_ < 0 else s0_
        sg = 1 if s0_ < 0 else -1
        # a window towards the road and one facing out, a door at the back
        gw.quad(GP(inner + sg * 0.01, -0.9, 1.1), GP(inner + sg * 0.01, 0.4, 1.1), GP(inner + sg * 0.01, 0.4, 2.2), GP(inner + sg * 0.01, -0.9, 2.2), DARK)
        mid_ = (s0_ + s1_) / 2
        gw.quad(GP(mid_ - 0.7, 0.91, 1.1), GP(mid_ + 0.7, 0.91, 1.1), GP(mid_ + 0.7, 0.91, 2.2), GP(mid_ - 0.7, 0.91, 2.2), DARK)
        gw.quad(GP(mid_ - 0.45, -1.71, 0.0), GP(mid_ + 0.45, -1.71, 0.0), GP(mid_ + 0.45, -1.71, 2.2), GP(mid_ - 0.45, -1.71, 2.2), DOOR)
    gw.obox(gfr, -3.9, 3.9, -1.25, -1.15, 0.1, 0.25, GATE_BLACK, skip_bottom=False)
    gw.obox(gfr, -3.9, 3.9, -1.25, -1.15, 2.2, 2.32, GATE_BLACK, skip_bottom=False)
    gw.obox(gfr, -3.9, 3.9, -1.25, -1.15, 1.2, 1.27, GATE_BLACK, skip_bottom=False)
    for m in range(64):
        x0 = -3.85 + m * 7.7 / 63
        gw.quad(GP(x0 - 0.018, -1.2, 0.1), GP(x0 + 0.018, -1.2, 0.1), GP(x0 + 0.018, -1.2, 2.45), GP(x0 - 0.018, -1.2, 2.45), GATE_BLACK)
    gw.done()
    hg = A.Builder("drape_aa_gate")                                # hedges and white kerbs along the approach
    for sgn in (-1, 1):
        for k in range(3):
            d0 = 2.6 + k * 3.4
            hg.obox(gfr, sgn * 10.6 - 0.6, sgn * 10.6 + 0.6, d0, d0 + 3.3, -0.2, 1.0, LEAF2)
            hg.obox(gfr, sgn * 9.7 - 0.12, sgn * 9.7 + 0.12, d0, d0 + 3.3, -0.2, 0.25, WHITE)
    hg.done()
    # the avenue of oil palms from the gate up to the hall
    total = sum(math.dist(road[i], road[i + 1]) for i in range(len(road) - 1))
    acc, posts = 0.0, []
    for i in range(len(road) - 1):
        a_, c_ = road[i], road[i + 1]
        L = math.dist(a_, c_)
        t_ = ((c_[0] - a_[0]) / L, (c_[1] - a_[1]) / L)
        nrm = (-t_[1], t_[0])
        sd = 0.0
        while sd < L:
            pos = (a_[0] + t_[0] * sd, a_[1] + t_[1] * sd)
            if inside(pos, CAMPUS) and math.dist(pos, G) > 12.0 and math.dist(pos, road[-1]) > 22.0:
                for side in (-1, 1):
                    posts.append((pos[0] + nrm[0] * side * 5.2, pos[1] + nrm[1] * side * 5.2))
            sd += 7.0
    for x, y in posts:
        sc = random.uniform(0.85, 1.15)
        rot = random.uniform(0, 2 * math.pi)
        PLACE.append((PALM_STEM, (x, y, 0.0), rot, (sc, sc, sc)))
        PLACE.append((PALM_CROWN, (x, y, 0.0), rot, (sc, sc, sc)))
    print("gateway at", [round(v, 1) for v in G], len(posts), "avenue palms")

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

# the trees and the avenue's palms are the game's own vegetation now (Kobina, 12 Oct 2026): their places go to the pipeline
PLACE, PLANTS = A.take_plants(PLACE, {TREE_TRUNK.name: ("tree", 0.9), PALM_STEM.name: ("palm", 0.5)}, (TREE_CANOPY.name, TREE_CANOPY2.name, PALM_CROWN.name))
A.write_plants("accra-academy", S, PLANTS)
A.instances("perch_aa", PLACE)
A.export("accra-academy", gpu_instances=True)
