"""The National Museum of Ghana on Barnes Road, Adabraka (opened 1957 for independence; Drake & Lasdun): the saucer dome
of aluminium on its glazed drum over the flat-roofed exhibition hall, the gallery wing to the west, the entrance at the
south tip under the flat canopy that carries the roof on over the drive, and the grounds inside the blue-and-white fence
on Barnes Road.

References (looked at only; docs/hero/landmarks/national-museum.md): Google Street View on Barnes Road (Sept 2024: the
dome over the fence, the hall's north-east face, the drum close to, the gate, the canopy from the south-east); Commons
photos by Livinba (Sept 2012, CC BY-SA 3.0): "National Museum of Ghana" (the entrance front and the dome), "Main
entrance of National Museum of Ghana" and "Museum2" (the porch, the doors, the drive's passage, the cannons), the two
"Sculpture garden" photos; The Conversation's photo of the hall inside (2022, the dome's triangulated grid, the
clerestory); the satellite (Google and Esri, 2026) for the plan.

Plan from the satellite, laid on OSM way 187124244 (which matches Esri's roof edges to ~1 m): the hall is an elongated
hexagon 35 m across (its west and east corners on one line) with a link 17 m wide north to the gallery wing and a notch
of open ground between them; OSM's outline is the roof's edge, the canopy's at the south tip. The dome's disc is 24.8 m
across on Google's image (warped into the site's metres by a fit to five corners of OSM's outline, 1-2 m residuals) and
24.4-25 m on Esri's, centred at (8.5, -8.9) from the anchor, on the hexagon's widest line. Heights from Street View
(cameras fitted to the fence, the canopy, the dome's limb and the wing's gable; proportions checked on the drum seen
close from the north-east and the entrance seen from the south-east): the hall's fascia 4.55 to 5.3 m, the drum's
glazing 5.65 to 7.25 m, the dome's eave 7.5 m, its crown 10.5 m (2.45 m to 3.2 m of rise all fit within the cameras'
uncertainty; the drum seen close favours the higher); the gallery wing's gable shows ~1.5 m over the hall's fascia
from the road, so its eaves are ~7.6 m and its ridge ~9.1 m.

- The hall: white rendered walls set 0.9 m under the roof's edge, in bays of ~4.2 m (from the north-east face in Street
  View): a white panel with a dark strip of high windows under the soffit and a dark louvred vent at its foot, a tall
  narrow dark slot window at every joint; a dark blue-grey plinth. The white fascia (painted white in the 2015-22
  restoration; dark in 2012) and soffit all round; the flat roof grey-green with seven rooflights and a dark rooflight by
  the north-east edge (Google).
- The drum and dome: a white upstand ring on the roof, the clerestory (louvred glass seen close) between 48 white
  mullions with a transom, the eave 1.1 m out over the glass, the saucer a spherical cap in 48 x 6 triangulated facets
  (the inside is a triangulated grid) with 24 darker ribs and two ring ribs, as the 2012 photo shows the panels.
- The entrance (the 2012 photos with the 2024 view from the south-east): the canopy continues the roof south over the
  drive, which passes under it between the hall's south face and a white room at the canopy's south end (high windows
  under the soffit, the dark relief panel on the north part of its east face, the horn-blower before its south part);
  the doors are in a porch at the south end of the hall's south-east face, its glazed wall 2 m in with big dark timber
  doors, a white column at the roof's corner; a small block on the canopy's top; a low stone wall along the drive's
  south side.
- The gallery wing: 39 x 12.5 m on OSM's outline (turned 6.6 deg), white walls with a band of high windows, a low tan
  gabled roof with white gable parapets (Google), a round vent in the gables (Street View), a paved walk along its south.
- The grounds (draped): the fence on Barnes Road (white piers, blue panels with white patches at their foot, a band of
  blue breeze blocks, a white coping, two gates with white leaves) on the line through OSM's two gate nodes, where the
  satellite shows it; lawns east of the hall, in the west courtyard and on the island between the drives with its bed;
  the paved walk west of the hall, the terracotta path from the gate to the porch; two cannons by the path (2012); three
  sculptures as simple forms (the horn-blower, the seated figure in the island bed, a statue on a granite plinth on the
  west lawn where the satellite has a plinth). Trees, palms and shrubs go to the game's vegetation (crowns read off the
  satellite), the hedges to the game's hedges, the flag on its pole in the island bed (2012) to the game's flags. The
  drives are OSM's, drawn by the game.

Guessed: the hall's west faces (no photo; drawn as the north-east face), the wing's windows, doors and exact height
(only its gable top is seen), the relief room's plan and its west side, where the sculptures stand.
Left out: lettering, banners and signs, the relief's carving, the sculpture garden's red walls (not placed on any image).
"""
import math
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("national-museum")

# ------------------------------------------------------------------------------------------------ sizes
ZB = -2.6                            # walls run this far under the ground
Z0 = 0.3                             # the floor, the plinth's top
ZH = 3.95                            # the high windows' sill
ZW = 4.55                            # the walls' top, the soffit
ZR = 5.3                             # the roof and the fascia's top
ZS = 3.75                            # the slot windows' head
BAY, SLOT = 4.2, 0.6
INSET = 0.9                          # the walls under the roof's edge
DC = (8.5, -8.9)                     # the dome's centre
R_UP, R_GL, R_RIM = 11.7, 11.3, 12.4  # the drum's upstand, its glazing, the dome's eave
Z_UP, Z_GT, Z_RIM, Z_TOP = 5.65, 7.25, 7.5, 10.5
SEG = 48

# ------------------------------------------------------------------------------------------------ looks
WHITE = A.op("render", "#ebe7da", rough=0.8, wear=0.25)         # the walls (lit; #aca890 in shade)
FASCIA = A.op("concrete", "#eceae3", rough=0.7, wear=0.2)       # the fascia, the drum's upstand
SOFFIT = A.op("render", "#d8d5cb", rough=0.85, wear=0.2)
ROOF = A.op("concrete", "#8a8a7c", rough=0.9, wear=0.45)        # the flat roof (#7d8566 / #8c8a7f on the satellite)
PLINTH = A.op("render", "#4b5560", rough=0.85, wear=0.3)
LOUVRE = A.op("louvre", "#3c3f42", rough=0.6, metal=0.3)
DOME = A.op("metal", "#9f9c95", rough=0.45, metal=0.55, wear=0.35)   # the aluminium (Street View #9f9c95)
RIB = A.op("metal", "#6f6d68", rough=0.5, metal=0.5, wear=0.3)
MULL = A.op("metal", "#e4e2dc", rough=0.5, metal=0.3, wear=0.15)
FRAME = A.op("metal", "#2e2b28", rough=0.5, metal=0.4)
DOOR = A.op("wood", "#4a2e22", rough=0.6)
RELIEF = A.op("stone", "#3d3b37", rough=0.8, wear=0.2)
LIGHT = A.op("render", "#dcdcd4", rough=0.6)                    # the rooflights
PLANT = A.op("metal", "#3e4144", rough=0.6, metal=0.4, wear=0.3)
WROOF = A.op("ribbed", "#c4b28e", rough=0.6, metal=0.3, wear=0.35)   # the wing's tan roof (#c8b695 / #b09f8f)
GL_DRUM = A.gl("#3e3b3f", 0.4, rooms=True)                       # the clerestory (#444044)
GL_HIGH = A.gl("#34373a", 0.35, rooms=True)
GL_SLOT = A.gl("#2c3034", 0.35)
GL_ENT = A.gl("#2f3133", 0.4, rooms=True)
# the grounds
BLUE = A.op("render", "#5b75a3", rough=0.85, wear=0.3)          # the fence (#414a62 in shade)
BREEZE = A.op("precast", "#8a9cc0", rough=0.8, wear=0.25)
FWHITE = A.op("render", "#ecebe5", rough=0.8, wear=0.3)
GATE = A.op("metal", "#e8e8e4", rough=0.5, metal=0.3, wear=0.2)
LAWN = A.op("lawn", "#6f8c45")
PAVE = A.op("stone", "#c4876a", rough=0.85, wear=0.4)           # the terracotta slabs of the paths (2012)
WALK = A.op("concrete", "#bdb8ad", rough=0.9, wear=0.4)
SOIL = A.op("render", "#6a5640", rough=0.95)
CSTONE = A.op("stone", "#b9a98f", rough=0.85, wear=0.35)        # the low wall's crazy paving
CEMENT = A.op("concrete", "#bdb6a8", rough=0.85, wear=0.3)      # the cement sculptures
BRONZE = A.op("metal", "#6d5434", rough=0.4, metal=0.85)
GRANITE = A.op("stone", "#b8ad9e", rough=0.75, wear=0.3)
IRON = A.op("metal", "#1d1f22", rough=0.5, metal=0.6, wear=0.2)

ob = A.Builder("ground-midnm-museum")
gb = A.Builder("ground-midnm-glass")
yb = A.Builder("drape_nm-grounds")


# ------------------------------------------------------------------------------------------------ helpers
def edge(a, c):
    """An edge's frame: P(s along, d out to the right of travel, z), and its length. Out is outward on a CCW ring."""
    dx, dy = c[0] - a[0], c[1] - a[1]
    L = math.hypot(dx, dy)
    t = (dx / L, dy / L)
    n = (t[1], -t[0])
    return (lambda s, d, z: (a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d, z)), L


def wq(b, P, s0, s1, d, z0, z1, mat):
    """A vertical quad along an edge's frame, facing out."""
    b.quad(P(s0, d, z0), P(s1, d, z0), P(s1, d, z1), P(s0, d, z1), mat)


def flat(b, outer, holes, z, mat, up=True):
    """A horizontal polygon with holes, facing up or down."""
    loops = [[Vector((p[0], p[1], z)) for p in outer]] + [[Vector((p[0], p[1], z)) for p in h] for h in holes]
    vs = [v for loop in loops for v in loop]
    for tri in tessellate_polygon(loops):
        a, c, d = (vs[i] for i in tri)
        if ((c - a).cross(d - a).z < 0) == up:
            c, d = d, c
        b.face([a, c, d], mat)


def offset_edges(ring, ds):
    """A CCW ring with each edge moved in by its own distance (negative: out)."""
    n, lines = len(ring), []
    for i in range(n):
        a, c = ring[i], ring[(i + 1) % n]
        dx, dy = c[0] - a[0], c[1] - a[1]
        L = math.hypot(dx, dy)
        lines.append(((a[0] - dy / L * ds[i], a[1] + dx / L * ds[i]), (dx / L, dy / L)))
    out = []
    for i in range(n):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        det = -d1[0] * d2[1] + d1[1] * d2[0]
        if abs(det) < 1e-9:
            out.append(p2)
            continue
        rx, ry = p2[0] - p1[0], p2[1] - p1[1]
        s = (-rx * d2[1] + ry * d2[0]) / det
        out.append((p1[0] + d1[0] * s, p1[1] + d1[1] * s))
    return out


def box(b, x0, y0, x1, y1, z0, z1, mat, top=True):
    b.box(x0, y0, z0, x1, y1, z1, mat) if top else None
    if not top:
        for f in ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)):
            b.quad((f[0], f[1], z0), (f[2], f[3], z0), (f[2], f[3], z1), (f[0], f[1], z1), mat)


def obox(b, c, t, L, W, z0, z1, mat):
    """A box centred at c, L long along unit t, W wide across, from z0 to z1."""
    n = (-t[1], t[0])
    P = lambda s, d, z: (c[0] + t[0] * s + n[0] * d, c[1] + t[1] * s + n[1] * d, z)
    v = [P(-L / 2, -W / 2, z0), P(L / 2, -W / 2, z0), P(L / 2, W / 2, z0), P(-L / 2, W / 2, z0)]
    u = [(p[0], p[1], z1) for p in v]
    for i in range(4):
        j = (i + 1) % 4
        b.quad(v[i], v[j], u[j], u[i], mat)
    b.face(u, mat)


def cyl(b, p0, p1, r, mat, n=8):
    """A cylinder between two 3D points (capped)."""
    b.sweep([p0, p1], [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)], mat)


# ================================================================================================ the hall
# OSM's outline from the anchor (way 187124244): the roof's edge. The hall and its link north to the wing, the canopy
# at the south tip; the link's west end meets the wing's gable (moved 0.3-0.9 m west to close on it)
ROOF_RING = [(-7.5, 19.1), (0.8, 19.9), (1.7, 13.2), (-2.8, 12.8), (-8.1, -9.0), (1.8, -31.2), (10.3, -31.1),
             (10.4, -31.8), (10.9, -39.4), (14.2, -41.8), (16.6, -41.2), (20.0, -30.7), (27.0, -9.3), (9.8, 26.1),
             (-8.1, 24.3)]
# the walls' outline: the roof's without the canopy, moved in (the link's west side, against the wing, not at all)
BASE = [(-7.5, 19.1), (0.8, 19.9), (1.7, 13.2), (-2.8, 12.8), (-8.1, -9.0), (1.8, -31.2), (20.0, -30.7), (27.0, -9.3),
        (9.8, 26.1), (-8.1, 24.3)]
PORCH_L, PORCH_D = 6.0, 2.0                 # the porch at the south end of the south-east face: its length, its depth


def porch(ring):
    """The walls' outline with the porch: the south-east wall's last PORCH_L metres set PORCH_D further in."""
    p5, p6, p7 = ring[5], ring[6], ring[7]
    L = math.hypot(p7[0] - p6[0], p7[1] - p6[1])
    t = ((p7[0] - p6[0]) / L, (p7[1] - p6[1]) / L)
    nin = (-t[1], t[0])
    r1 = (p6[0] + t[0] * PORCH_L, p6[1] + t[1] * PORCH_L)
    r1i = (r1[0] + nin[0] * PORCH_D, r1[1] + nin[1] * PORCH_D)
    # where the south face meets the porch's wall
    d = (p6[0] - p5[0], p6[1] - p5[1])
    det = -d[0] * t[1] + d[1] * t[0]
    rx, ry = r1i[0] - p5[0], r1i[1] - p5[1]
    k = (-rx * t[1] + ry * t[0]) / det
    s2 = (p5[0] + d[0] * k, p5[1] + d[1] * k)
    return ring[:6] + [s2, r1i, r1] + ring[7:]


WALLS = porch(offset_edges(BASE, [INSET] * 9 + [0.0]))
E_PORCH, E_LINKW = 6, 11                    # the porch's glazed wall, the link's west side (against the wing)


def panel(P, a, c):
    """A white panel: a strip of dark high windows under the soffit, a louvred vent at its foot."""
    wq(ob, P, a, c, 0, Z0, ZH, WHITE)
    if c - a > 1.0:
        wq(ob, P, a, a + 0.15, 0, ZH, ZW, WHITE)
        wq(ob, P, c - 0.15, c, 0, ZH, ZW, WHITE)
        wq(gb, P, a + 0.15, c - 0.15, -0.06, ZH, ZW, GL_HIGH)
    else:
        wq(ob, P, a, c, 0, ZH, ZW, WHITE)
    if c - a > 1.6:
        wq(ob, P, a + 0.4, c - 0.4, 0.03, 0.4, 0.95, LOUVRE)


def slot(P, j):
    """A tall narrow dark window at a joint, set in 0.12 m, a white lintel over it."""
    a, c = j - SLOT / 2, j + SLOT / 2
    wq(gb, P, a, c, -0.12, Z0, ZS, GL_SLOT)
    ob.quad(P(a, 0, Z0), P(a, -0.12, Z0), P(a, -0.12, ZS), P(a, 0, ZS), WHITE)
    ob.quad(P(c, -0.12, Z0), P(c, 0, Z0), P(c, 0, ZS), P(c, -0.12, ZS), WHITE)
    wq(ob, P, a, c, 0, ZS, ZW, WHITE)


def run(P, s0, s1):
    """A stretch of wall in bays: panels, a slot at every joint."""
    n = max(1, round((s1 - s0) / BAY))
    joints = [s0 + (s1 - s0) * k / n for k in range(1, n)]
    cuts = [s0] + joints + [s1]
    for k in range(len(cuts) - 1):
        panel(P, cuts[k] + (SLOT / 2 if k > 0 else 0.0), cuts[k + 1] - (SLOT / 2 if k < len(cuts) - 2 else 0.0))
    for j in joints:
        slot(P, j)


def entrance(P, s0, s1, sd0, sd1):
    """The glazed screen under the canopy: dark frames, a transom, the big timber doors."""
    wq(gb, P, s0, s1, -0.1, Z0, ZW, GL_ENT)
    n = max(2, round((s1 - s0) / 1.5))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        wq(ob, P, s - 0.06, s + 0.06, 0.0, Z0, ZW, FRAME)
        ob.quad(P(s + 0.06, 0.0, Z0), P(s + 0.06, -0.1, Z0), P(s + 0.06, -0.1, ZW), P(s + 0.06, 0.0, ZW), FRAME)
    wq(ob, P, s0, s1, 0.0, 3.05, 3.17, FRAME)
    wq(ob, P, sd0, sd1, -0.05, Z0, 3.05, DOOR)
    wq(ob, P, (sd0 + sd1) / 2 - 0.02, (sd0 + sd1) / 2 + 0.02, -0.03, Z0, 3.05, FRAME)


for i in range(len(WALLS)):
    if i == E_LINKW:
        continue
    a, c = WALLS[i], WALLS[(i + 1) % len(WALLS)]
    P, L = edge(a, c)
    wq(ob, P, 0, L, 0.02, ZB, Z0, PLINTH)
    if i == E_PORCH:
        entrance(P, 0.3, L - 0.3, L / 2 - 1.8, L / 2 + 1.8)
        wq(ob, P, 0, 0.3, 0, Z0, ZW, WHITE)
        wq(ob, P, L - 0.3, L, 0, Z0, ZW, WHITE)
    elif L < 2.5:
        wq(ob, P, 0, L, 0, Z0, ZW, WHITE)
    else:
        run(P, 0.0, L)

# the roof (a hole for the drum), the soffit under the overhang and the canopy, the fascia all round
UPSTAND = [(DC[0] + R_UP * math.cos(2 * math.pi * k / SEG), DC[1] + R_UP * math.sin(2 * math.pi * k / SEG)) for k in range(SEG)]
flat(ob, ROOF_RING, [UPSTAND], ZR, ROOF)
flat(ob, ROOF_RING, [porch(offset_edges(BASE, [INSET] * 9 + [0.05]))], ZW, SOFFIT, up=False)
for i in range(len(ROOF_RING)):
    if i == len(ROOF_RING) - 1:              # the link's west end, against the wing
        continue
    P, L = edge(ROOF_RING[i], ROOF_RING[(i + 1) % len(ROOF_RING)])
    wq(ob, P, 0, L, 0, ZW, ZR, FASCIA)

# the column at the roof's corner before the porch (dark in 2012, white now)
box(ob, 19.45, -30.75, 19.85, -30.35, ZB, ZW, WHITE, top=False)
# the room under the canopy's south end, past the drive's passage: white walls with the high windows under the soffit,
# the dark relief panel on the northern part of its east face; the small block on the canopy over it
ROOM = [(11.4, -38.6), (13.3, -39.8), (15.8, -39.6), (16.1, -35.8), (11.4, -35.8)]
for i in range(len(ROOM)):
    P, L = edge(ROOM[i - 1], ROOM[i])
    wq(ob, P, 0, L, 0.02, ZB, Z0, PLINTH)
    panel(P, 0, L)
P, L = edge(ROOM[2], ROOM[3])
wq(ob, P, L - 3.05, L - 0.25, 0.04, 0.9, 3.4, RELIEF)
box(ob, 15.3, -37.0, 16.2, -36.1, ZR, ZR + 0.85, FASCIA)
# the rooflights (Google) and the dark plant box by the north-east edge
for (x, y) in ((6.1, 24.3), (6.4, 20.9), (6.7, 17.5), (7.0, 14.1), (7.7, 7.0), (2.1, 3.8), (13.8, 4.4)):
    box(ob, x - 0.65, y - 0.65, x + 0.65, y + 0.65, ZR, ZR + 0.4, LIGHT)
obox(ob, (17.0, 8.3), (-0.437, 0.899), 6.5, 2.8, ZR, ZR + 0.15, PLANT)

# ================================================================================================ the drum and the dome
cx, cy = DC


def ring(r, z, off=0.0, n=SEG):
    return [(cx + r * math.cos(2 * math.pi * (k + off) / n), cy + r * math.sin(2 * math.pi * (k + off) / n), z) for k in range(n)]


ob.loft([ring(R_UP, ZR - 0.05), ring(R_UP, Z_UP)], FASCIA)          # the white upstand
ob.loft([ring(R_UP, Z_UP), ring(R_GL, Z_UP)], FASCIA)               # its top
gb.loft([ring(R_GL, Z_UP), ring(R_GL, Z_GT)], GL_DRUM)              # the clerestory
ob.loft([ring(R_GL + 0.05, 6.72), ring(R_GL + 0.05, 6.82)], MULL)   # its transom
for k in range(SEG):                                                # the mullions: a face and a flank each
    a = 2 * math.pi * k / SEG
    u, t = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    p = lambda r, s, z: (cx + u[0] * r + t[0] * s, cy + u[1] * r + t[1] * s, z)
    ob.quad(p(R_GL + 0.1, -0.05, Z_UP), p(R_GL + 0.1, 0.05, Z_UP), p(R_GL + 0.1, 0.05, Z_GT), p(R_GL + 0.1, -0.05, Z_GT), MULL)
    ob.quad(p(R_GL, 0.05, Z_UP), p(R_GL, 0.05, Z_GT), p(R_GL + 0.1, 0.05, Z_GT), p(R_GL + 0.1, 0.05, Z_UP), MULL)
ob.loft([ring(R_GL, Z_GT), ring(R_RIM, Z_GT)], SOFFIT)              # under the eave (facing down)
ob.loft([ring(R_RIM, Z_GT), ring(R_RIM, Z_RIM)], DOME)              # the eave's edge

# the saucer: a spherical cap, rings of facets turned half a step each (a triangulated grid, as inside)
H = Z_TOP - Z_RIM
RS = (R_RIM ** 2 + H ** 2) / (2 * H)
zc = lambda r: Z_TOP - (RS - math.sqrt(RS * RS - r * r))
RADII = [R_RIM, 10.6, 8.6, 6.5, 4.4, 2.3]
rings = [ring(r, zc(r), off=0.5 * i) for i, r in enumerate(RADII)]
for i in range(len(rings) - 1):
    A_, B_ = rings[i], rings[i + 1]
    for k in range(SEG):
        k1 = (k + 1) % SEG
        ob.face([A_[k], A_[k1], B_[k]], DOME)
        ob.face([B_[k], A_[k1], B_[k1]], DOME)
apex = (cx, cy, Z_TOP)
for k in range(SEG):
    ob.face([rings[-1][k], rings[-1][(k + 1) % SEG], apex], DOME)
# the ribs: 24 meridians and two rings, 6 cm proud
LIFT, RW = 0.07, 0.22
for k in range(24):
    a = 2 * math.pi * k / 24
    pts = [(r, zc(r) + LIFT) for r in RADII] + [(0.0, Z_TOP + LIFT)]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        w0, w1 = RW / 2, RW / 2
        def pp(r, z, s):
            return (cx + r * math.cos(a) - s * math.sin(a), cy + r * math.sin(a) + s * math.cos(a), z)
        if r1 > 0:
            ob.quad(pp(r0, z0, -w0), pp(r0, z0, w0), pp(r1, z1, w1), pp(r1, z1, -w1), RIB)
        else:
            ob.face([pp(r0, z0, -w0), pp(r0, z0, w0), pp(r1, z1, 0.0)], RIB)
for rr in (8.6, 4.4):
    ob.loft([ring(rr + RW / 2, zc(rr + RW / 2) + LIFT), ring(rr - RW / 2, zc(rr - RW / 2) + LIFT)], RIB)

# ================================================================================================ the gallery wing
WC, WT = (-27.05, 19.3), (0.9934, 0.1149)
WN = (-WT[1], WT[0])
UL, VR, VW = 19.45, 6.25, 5.65               # half its length, half the roof's width, half the walls'
ZE, ZEV, ZRG = 7.4, 7.6, 9.1                 # the walls' top, the eaves, the ridge


def W(u, v, z):
    return (WC[0] + WT[0] * u + WN[0] * v, WC[1] + WT[1] * u + WN[1] * v, z)


def zroof(v):
    return ZEV + (ZRG - ZEV) * (1 - abs(v) / VR)


# the long walls: plinth, white, a band of high windows in bays
for sgn in (-1, 1):
    a, c = (W(-UL, -VW, 0), W(UL, -VW, 0)) if sgn < 0 else (W(UL, VW, 0), W(-UL, VW, 0))
    P, L = edge(a, c)
    wq(ob, P, 0, L, 0.02, ZB, Z0, PLINTH)
    wq(ob, P, 0, L, 0, Z0, 5.5, WHITE)
    wq(ob, P, 0, L, 0, 6.8, ZE, WHITE)
    n = round(L / BAY)
    for k in range(n):
        s0, s1 = L * k / n, L * (k + 1) / n
        wq(ob, P, s0, s0 + 0.35, 0, 5.5, 6.8, WHITE)
        wq(ob, P, s1 - 0.35, s1, 0, 5.5, 6.8, WHITE)
        wq(gb, P, s0 + 0.35, s1 - 0.35, -0.08, 5.5, 6.8, GL_HIGH)
    if sgn < 0:                                # a pair of doors in the middle of the south side
        wq(ob, P, L / 2 - 1.3, L / 2 + 1.3, 0.04, Z0, 3.0, DOOR)
    # the eave: soffit and fascia
    ob.quad(W(-UL, sgn * VW, ZE), W(UL, sgn * VW, ZE), W(UL, sgn * VR, ZE), W(-UL, sgn * VR, ZE), SOFFIT)
    p0, p1 = W(-UL, sgn * VR, 0), W(UL, sgn * VR, 0)
    if sgn > 0:
        p0, p1 = p1, p0
    ob.quad((p0[0], p0[1], ZE), (p1[0], p1[1], ZE), (p1[0], p1[1], ZEV + 0.05), (p0[0], p0[1], ZEV + 0.05), FASCIA)
# the roof's two planes
for sgn in (-1, 1):
    q4 = [W(-UL, sgn * VR, ZEV), W(UL, sgn * VR, ZEV), W(UL, 0, ZRG), W(-UL, 0, ZRG)]
    ob.face(q4 if sgn < 0 else q4[::-1], WROOF)
# the gable ends, flush with the roof's ends, standing 0.25 m over it as white parapets
PAR = 0.25
for su in (-1, 1):
    u = su * UL
    for prof in ([(-VW, ZB), (VW, ZB), (VW, ZE), (-VW, ZE)], [(-VR, ZE), (VR, ZE), (VR, ZEV + PAR), (0.0, ZRG + PAR), (-VR, ZEV + PAR)]):
        ob.face([W(u, v, z) for v, z in (prof if su > 0 else prof[::-1])], WHITE)
    ui = u - su * 0.3
    for (v0, v1) in ((-VR, 0.0), (0.0, VR)):
        z0, z1 = zroof(v0) + PAR, zroof(v1) + PAR
        ob.quad(W(ui, v0, zroof(v0)), W(ui, v1, zroof(v1)), W(ui, v1, z1), W(ui, v0, z0), WHITE)
        ob.quad(W(ui, v0, z0), W(ui, v1, z1), W(u, v1, z1), W(u, v0, z0), WHITE)
    # a round vent high in the gable (Street View): a dark disc
    ob.face([W(u + su * 0.03, 0.5 * math.cos(2 * math.pi * k / 10), 8.2 + 0.45 * math.sin(2 * math.pi * k / 10))
             for k in (range(10) if su > 0 else range(9, -1, -1))], FRAME)

# ================================================================================================ the grounds
def ground(b, poly, mat, z=0.05, step=7.0):
    """A convex polygon on the ground, cut into cells of `step` metres so it follows the terrain."""
    poly = A.ccw(poly)
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    nx, ny = max(1, math.ceil((max(xs) - min(xs)) / step)), max(1, math.ceil((max(ys) - min(ys)) / step))
    gx = [min(xs) + (max(xs) - min(xs)) * i / nx for i in range(nx + 1)]
    gy = [min(ys) + (max(ys) - min(ys)) * j / ny for j in range(ny + 1)]
    for i in range(nx):
        for j in range(ny):
            cell = poly
            for (k, v, keep_ge) in ((0, gx[i], True), (0, gx[i + 1], False), (1, gy[j], True), (1, gy[j + 1], False)):
                out = []
                for m in range(len(cell)):
                    p, q = cell[m], cell[(m + 1) % len(cell)]
                    ip = (p[k] >= v) if keep_ge else (p[k] <= v)
                    iq = (q[k] >= v) if keep_ge else (q[k] <= v)
                    if ip:
                        out.append(p)
                    if ip != iq:
                        f = (v - p[k]) / (q[k] - p[k])
                        out.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f))
                cell = out
                if len(cell) < 3:
                    break
            if len(cell) >= 3 and abs(A.signed_area(cell)) > 0.01:
                b.face([(p[0], p[1], z) for p in cell], mat)


def strip(b, pts, w, mat, z=0.06, step=7.0):
    """A path of width w along a polyline, in pieces of `step` metres."""
    for a, c in zip(pts, pts[1:]):
        P, L = edge(a, c)
        n = max(1, math.ceil(L / step))
        for k in range(n):
            s0, s1 = L * k / n, L * (k + 1) / n
            b.quad(P(s0, w / 2, z), P(s1, w / 2, z), P(s1, -w / 2, z), P(s0, -w / 2, z), mat)


# lawns: east of the hall inside the gate, the west courtyard and the lawn south-west of the hall, the island between
# the drives (its bed of soil in a hedge, the flag); the walk west of the hall and along the wing, the path from the gate
ground(yb, [(21.8, -26.0), (37.4, -23.9), (37.0, -12.0), (28.2, -12.0)], LAWN)
ground(yb, [(-9.7, 12.4), (-3.9, 12.4), (-9.3, -8.9), (-10.3, -8.9)], LAWN)
ground(yb, [(-10.3, -8.9), (-9.3, -8.9), (0.2, -30.2), (-3.5, -30.6), (-11.4, -14.0)], LAWN)
ground(yb, [(19.6, -35.6), (22.0, -35.0), (28.2, -33.8), (27.5, -38.0), (25.8, -41.6), (22.8, -45.2), (18.2, -45.6), (17.7, -41.6)], LAWN)
ground(yb, [(23.5 + 3.0 * math.cos(2 * math.pi * k / 12), -39.8 + 3.6 * math.sin(2 * math.pi * k / 12)) for k in range(12)],
       SOIL, z=0.09)
strip(yb, [(-10.65, 12.6), (-11.4, -2.0), (-12.2, -12.0), (-14.6, -21.5)], 2.0, WALK)
strip(yb, [W(-UL, -VR - 1.2, 0)[:2], W(UL, -VR - 1.2, 0)[:2]], 2.2, WALK)
strip(yb, [(37.6, -25.3), (29.0, -26.3), (21.6, -27.6)], 2.4, PAVE)

# the low wall of crazy paving along the drive's south side, from the relief room east (2012)
for a, c in (((16.4, -36.2), (22.0, -34.6)), ((22.0, -34.6), (28.0, -33.4))):
    P, L = edge(a, c)
    for d in (0.15, -0.15):
        wq(yb, P, 0, L, d, -0.6, 0.55, CSTONE)
    yb.quad(P(0, 0.15, 0.55), P(L, 0.15, 0.55), P(L, -0.15, 0.55), P(0, -0.15, 0.55), CSTONE)

# ------------------------------------------------------------------------------------------------ the fence
# on Barnes Road: the line through OSM's two gate nodes (38.5, -28.5) and (40.1, -46.1), on the light line the satellite
# shows north of them; white piers ~3.8 m apart, the blue panel with a white patch at its foot on the street side, a band
# of blue breeze blocks, a white coping. Openings: the gate (6 m, white leaves open inward) and a wicket north of it, the
# exit gate (6 m)
FENCE = [(41.5, -62.0), (40.11, -46.11), (38.54, -28.54), (36.6, -10.0), (35.6, 10.0), (34.6, 40.0), (34.0, 58.0)]
GAPS = [(-49.1, -43.1), (-31.6, -25.6), (-25.1, -23.9)]          # openings as y ranges
ZP, ZPANEL, ZBR, ZCOP = 2.25, 1.3, 1.85, 1.95


def fence_bay(P, s0, s1):
    for d in (0.1, -0.1):
        wq(yb, P, s0, s1, d, -0.3, ZPANEL, BLUE)
        wq(yb, P, s0, s1, d, ZPANEL, ZBR, BREEZE)
    yb.quad(P(s0, 0.13, ZBR), P(s1, 0.13, ZBR), P(s1, -0.13, ZBR), P(s0, -0.13, ZBR), FWHITE)
    for d in (0.13, -0.13):
        wq(yb, P, s0, s1, d, ZBR, ZCOP, FWHITE)
    yb.quad(P(s0, 0.13, ZCOP), P(s1, 0.13, ZCOP), P(s1, -0.13, ZCOP), P(s0, -0.13, ZCOP), FWHITE)
    m = (s0 + s1) / 2                                            # the white patch at the foot, on the street side
    wq(yb, P, m - 0.6, m + 0.6, 0.12, 0.05, 0.42, FWHITE)


def pier(P, s):
    c, o, e = P(s, 0, 0), P(0, 0, 0), P(1, 0, 0)
    obox(yb, c[:2], (e[0] - o[0], e[1] - o[1]), 0.42, 0.42, -0.3, ZP, FWHITE)


for a, c in zip(FENCE, FENCE[1:]):
    P, L = edge(a, c)                         # walking north, the street (east) on the right: out
    # cut the run at the openings
    lo, hi = sorted((a[1], c[1]))
    spans = [(0.0, L)]
    for (g0, g1) in GAPS:
        if g1 <= lo or g0 >= hi:
            continue
        s_g = sorted(((g - a[1]) / (c[1] - a[1]) * L for g in (g0, g1)))
        nxt = []
        for (s0, s1) in spans:
            if s_g[1] <= s0 or s_g[0] >= s1:
                nxt.append((s0, s1))
                continue
            if s_g[0] > s0:
                nxt.append((s0, s_g[0]))
            if s_g[1] < s1:
                nxt.append((s_g[1], s1))
        spans = nxt
    for (s0, s1) in spans:
        if s1 - s0 < 0.5:
            continue
        n = max(1, round((s1 - s0) / 3.8))
        for k in range(n):
            fence_bay(P, s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n)
        for k in range(n + 1):
            pier(P, s0 + (s1 - s0) * k / n)


def leaf(x, y, dx, dy, w):
    """A gate's white leaf, open inward (west), standing at (x, y) along (dx, dy)."""
    yb.quad((x, y, 0.05), (x + dx * w, y + dy * w, 0.05), (x + dx * w, y + dy * w, 1.9), (x, y, 1.9), GATE)


for (yc, w) in ((-28.6, 6.0), (-46.1, 6.0)):
    xf = 38.54 + (yc + 28.54) / (-46.11 + 28.54) * (40.11 - 38.54)
    for sgn in (-1, 1):
        leaf(xf - 0.2, yc + sgn * (w / 2 - 0.1), -0.99, -0.1 * sgn, w / 2 - 0.2)

# ------------------------------------------------------------------------------------------------ cannons, sculptures
def cannon(x, y, hd):
    """An old iron gun on its carriage, pointing along heading hd (radians from east)."""
    t = (math.cos(hd), math.sin(hd))
    n = (-t[1], t[0])
    obox(yb, (x, y), t, 1.3, 0.62, 0.15, 0.6, IRON)
    cyl(yb, (x - t[0] * 0.9, y - t[1] * 0.9, 0.75), (x + t[0] * 1.2, y + t[1] * 1.2, 0.8), 0.19, IRON)
    for s in (-0.38, 0.38):
        for f in (-0.45, 0.45):
            c = (x + t[0] * f + n[0] * s, y + t[1] * f + n[1] * s)
            cyl(yb, (c[0] - n[0] * 0.05, c[1] - n[1] * 0.05, 0.36), (c[0] + n[0] * 0.05, c[1] + n[1] * 0.05, 0.36), 0.36, IRON, n=10)


def figure(x, y, z0, h, mat, seated=False):
    """A sculpture as a simple form: a body and a head turned on a lathe."""
    if seated:
        prof = [(0.0, z0, mat), (0.45, z0, mat), (0.5, z0 + 0.35 * h, mat), (0.3, z0 + 0.55 * h, mat), (0.24, z0 + 0.8 * h, mat),
                (0.1, z0 + 0.82 * h, mat), (0.13, z0 + 0.88 * h, mat), (0.12, z0 + h, mat), (0.0, z0 + h, mat)]
    else:
        prof = [(0.0, z0, mat), (0.22, z0, mat), (0.2, z0 + 0.45 * h, mat), (0.27, z0 + 0.7 * h, mat), (0.22, z0 + 0.84 * h, mat),
                (0.08, z0 + 0.86 * h, mat), (0.12, z0 + 0.92 * h, mat), (0.1, z0 + h, mat), (0.0, z0 + h, mat)]
    yb.lathe(x, y, prof, seg=8)


cannon(23.0, -25.6, math.radians(-20))
cannon(25.4, -20.4, math.radians(-15))
box(yb, 16.5, -39.9, 17.3, -39.1, 0.0, 0.25, CEMENT)
figure(16.9, -39.5, 0.25, 1.9, CEMENT)                       # the horn-blower by the relief room
figure(24.6, -39.0, 0.1, 1.2, CEMENT, seated=True)           # the seated figure in the island bed
box(yb, -4.9, -28.4, -3.5, -27.0, 0.0, 1.5, GRANITE)         # the statue on its plinth on the west lawn
yb.lathe(-4.2, -27.7, [(2.4, 0.0, GRANITE), (2.4, 0.3, GRANITE), (2.15, 0.3, GRANITE), (2.15, 0.12, GRANITE)], seg=20)
figure(-4.2, -27.7, 1.5, 2.3, BRONZE)

ob.done()
gb.done()
yb.done()

# ------------------------------------------------------------------------------------------------ planting, hedges, flag
# crowns read off the satellite (Google 2026, warped into the site's metres): (x, y, crown radius)
CROWNS = [(35.6, 26.1, 8.3), (30.3, 56.2, 7.4), (57.5, -47.5, 7.2), (57.5, -54.0, 7.1), (-51.1, -1.7, 7.0),
          (56.9, -19.2, 6.7), (35.3, 53.0, 6.6), (-29.8, -16.8, 6.6), (17.6, 25.5, 6.4), (0.0, -63.0, 6.1),
          (-25.3, -30.2, 5.9), (-6.1, -63.5, 5.7), (-30.6, -59.1, 5.6), (51.6, 56.8, 5.3), (58.7, 17.5, 5.2),
          (30.3, -13.0, 5.0), (36.3, -2.1, 4.8), (49.6, 45.1, 4.4), (40.1, -67.1, 4.3), (-62.5, 3.7, 4.1),
          (-25.2, -7.7, 4.1), (60.6, -67.4, 4.0), (-36.1, -5.3, 3.9), (29.8, -25.4, 3.9), (-64.3, 13.6, 3.8),
          (12.3, -54.6, 3.8), (-43.6, -35.0, 3.6), (2.1, -45.5, 3.4), (22.2, -56.8, 3.4), (52.6, 15.3, 3.2),
          (61.7, 41.8, 3.0), (-57.5, -34.2, 3.0), (24.5, 47.7, 2.8), (60.2, 31.0, 2.8), (52.5, 26.8, 2.8),
          (50.0, 21.0, 2.6), (39.5, -60.7, 2.6), (62.3, 6.6, 2.4), (-16.2, -66.5, 2.3), (61.6, 48.7, 2.1),
          (47.9, 33.2, 2.1), (-33.2, -26.7, 2.1), (50.9, -69.5, 2.0), (51.4, -65.6, 1.8)]
# Barnes Road's two carriageways (OSM ways 514981257 + 1067222411, 524604560): a crown over one stands on the verge
# by the fence or in the median; only what is inside the model's bounds (its outline and grounds, 20 m round) is planted
# here, the vegetation plants the rest
ROAD_W = [(43.95, 56.78), (46.48, 34.69), (55.47, -26.78), (58.12, -44.87), (62.32, -73.64)]
ROAD_E = [(57.37, 74.27), (66.77, -9.27), (75.62, -83.91)]
BOUNDS = (-67.0, -70.0, 61.0, 60.0)


def road_x(line, y):
    for (x0, y0), (x1, y1) in zip(line, line[1:]):
        if min(y0, y1) <= y <= max(y0, y1):
            return x0 + (x1 - x0) * (y - y0) / (y1 - y0)
    return line[0][0] if y > line[0][1] else line[-1][0]


plants = []
for x, y, r in CROWNS:
    if r > 6.5:                                   # a merged canopy: two trees
        trees = [(x - r * 0.35, y + r * 0.2, r * 0.7), (x + r * 0.35, y - r * 0.2, r * 0.7)]
    else:
        trees = [(x, y, r)]
    for tx, ty, tr in trees:
        xw, xe = road_x(ROAD_W, ty), road_x(ROAD_E, ty)
        if xw - 7.5 < tx < xw + 4.5:              # over the carriageway or its sidewalk: on the verge by the fence
            tx = xw - 9.5
        elif abs(tx - xe) < 4.5:
            tx = (xw + xe) / 2
        if BOUNDS[0] <= tx <= BOUNDS[2] and BOUNDS[1] <= ty <= BOUNDS[3]:
            plants.append(("tree", tx, ty, max(0.45, tr / 4.5)))
# the big trees on the verge in front of the fence (Street View: trunks just outside it)
for (x, y) in ((42.4, -7.5), (42.6, -15.5), (43.0, -20.5)):
    plants.append(("street", x, y, 1.0))
# palms and shrubs in the west courtyard, shrubs by the hall's south-east face and in the island bed
for (x, y, s) in ((-13.5, 6.3, 0.85), (-14.0, -1.0, 0.8), (-7.5, 9.3, 0.8), (-26.5, 10.5, 0.7), (-22.2, 6.1, 0.75)):
    plants.append(("palm", x, y, s))
for (x, y) in ((-24.0, 3.0), (-19.5, 9.0), (21.6, -23.0), (24.2, -17.0), (22.2, -40.6), (24.8, -41.2)):
    plants.append(("shrub", x, y, 0.8))
A.write_plants("national-museum", S, plants)

hedges = []
# the bed in the island: a loose hedge round it (2012), a clipped golden duranta along the drive inside the gate and
# along the exit drive (Street View 2024)
hedges.append(([(23.5 + 3.4 * math.cos(2 * math.pi * k / 14), -39.8 + 4.0 * math.sin(2 * math.pi * k / 14)) for k in range(15)],
               1.1, 0.8, 2, 1, 0.5, 0.3, 0.0))
hedges.append(([(37.8, -32.2), (31.0, -33.0), (28.6, -33.2)], 0.6, 0.5, 0, 0, 0.9, 0.0, 0.0))
hedges.append(([(38.9, -42.6), (29.0, -43.6), (26.4, -44.6)], 0.6, 0.5, 0, 0, 0.9, 0.0, 0.0))
A.write_hedges("national-museum", S, hedges)

A.write_flags("national-museum", [{"x": 22.4, "y": -38.6, "z": 0.0, "on": "ground", "h": 10.0, "d": 0.12, "finish": 1,
                                   "plinth": False, "fly": 1.8, "hoist": 1.2, "design": "ghana"}])
A.export("national-museum")
