"""The Supreme Court of Ghana, Accra (Prof. Atta Mills High Street, Tudu): the court building, the Judicial Service blocks
behind it, its gardens and its fence.

References (looked at only; docs/hero/courts/notes.md): Wikimedia Commons "Supreme Court of Ghana.jpg" (an elevated view
from the south-west), "Ghana Supreme Court Accra.jpg", "Supreme Court of Ghana 01.jpg", "The supreme court of Ghana
1.jpg", "Supreme Court, Accra (IMG 20230201 140723 1).jpg", "Palace of Justice, Accra, Ghana.JPG", "Courts
(3106530378).jpg" (licences in the notes); Street View (Sept 2024, Prof. Atta Mills High Street) and the satellite, looked
at only, for the end porticoes, the fence and the plan of the roofs. OSM (blender/sites/supreme-court.json): the
building (way/1211246299, 119 x 23 m), the Judicial Service blocks (relation/4007661), the lawns, the paths and the
memorial in the garden, the roads.

- Seven parts along 119 m, the front to the south: three blocks under hipped roofs of clay tile, joined by two entrance
  bays with belvederes over them, and an end pavilion at each end.
- Every block stands on a base storey with small windows and a red-brown plinth band; above it a giant order of Ionic
  columns (single at the ends, six pairs between) in front of a loggia two storeys high. The east and west blocks end at
  the entablature under their roofs; the middle block carries a balustraded terrace and a top floor set back behind it.
- The entrance bays: red steps, the door, a round-arched recess with a window and the coat of arms in the lunette,
  pilasters, a pediment; behind each, a square tower carrying an open lantern (corner piers, a column on each side, a
  balustrade) under a pyramid roof with a finial.
- The end pavilions: flat roofs behind balustrades, and on the end faces a portico of two columns between piers under a
  pediment.
- Behind, across the road: the long Judicial Service block (a pediment with the arms on its east end) and the
  administration block, joined by covered walkways (one over the road from the main entrance).
- The garden in front: two lawns edged with hedges either side of a red path, the memorial in the middle, the flag; the
  east lawn with its hedge and shrubs; the trees; the fence of white piers and black railings on a stone base along the
  south road (the main gate opposite the main entrance) and on a white base along the High Street.
Columns, balusters, windows, air-conditioners, the fence's piers and railings and the trees are instances
(EXT_mesh_gpu_instancing) under an Empty named perch_sc.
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
S = A.site("supreme-court")
random.seed(11)

WHITE = A.op("render", "#f3f2ed", rough=0.7, wear=0.25)
TRIM = A.op("render", "#fbfaf6", rough=0.6, wear=0.15)
SHADE = A.op("render", "#d6d3ca", rough=0.85, wear=0.2)
PLINTH = A.op("render", "#7b3a2f", rough=0.75, wear=0.35)
ROOF = A.op("tile", "#9a4e3b", rough=0.75, wear=0.35)
STEPS = A.op("tile", "#8c3e31", rough=0.8, wear=0.4)
DECK = A.op("concrete", "#bdb8ad", rough=0.9, wear=0.4)
GLASS = A.gl("#2e393c", 0.45)
FRAME = A.op("render", "#e6e4dc", rough=0.6)
DARK = A.op("concrete", "#24272a", rough=0.95)
IRON = A.op("metal", "#1c1d1f", rough=0.5, metal=0.6)
GOLD = A.op("metal", "#c8a14a", rough=0.35, metal=0.8)
ARMS_BLUE = A.op("render", "#2d4f98", rough=0.6)
ARMS_GREEN = A.op("render", "#1f7a3c", rough=0.6)
AC_GREY = A.op("metal", "#d4d4cf", rough=0.5, metal=0.3)
STONE = A.op("stone", "#b49a76", rough=0.85, wear=0.3)
LAWN = A.op("lawn", "#5b8a3c", rough=0.95, wear=0.1)     # the grass shader's look, and the blades on High and Ultra
HEDGE = A.op("render", "#3c6a2e", rough=0.95)
PAVER = A.op("tile", "#9a3d30", rough=0.85, wear=0.35)
SOIL = A.op("render", "#6b4a35", rough=0.95)
FLOWER = A.op("render", "#c8343a", rough=0.9)
BRONZE = A.op("metal", "#4a3b2a", rough=0.5, metal=0.7)
GREY = A.op("concrete", "#b5b0a6", rough=0.85, wear=0.4)
STEEL = A.op("metal", "#c9ccce", rough=0.4, metal=0.8)
TRUNK = A.op("render", "#5b4636", rough=0.9)
PALM_TRUNK = A.op("render", "#8a7a64", rough=0.9)
LEAF = A.op("render", "#3c6a32", rough=0.95)
LEAF2 = A.op("render", "#4c7a3a", rough=0.95)
FROND = A.op("render", "#4f7a34", rough=0.9)
FLAG_R, FLAG_Y, FLAG_G = (A.op("render", c, rough=0.8) for c in ("#ce1126", "#fcd116", "#006b3f"))
BLACK = A.op("render", "#111111", rough=0.8)

PLACE = []                                                          # instances: (mesh, location, heading, scale)


# ------------------------------------------------------------------------------------------------ template shapes
def box_tris(x0, y0, z0, x1, y1, z1, bottom=False):
    """A box as triangles; each face pulled in a hair so the template keeps its flat normals (vertices are merged by
    position)."""
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else [])
    tris = []
    for f in faces:
        pts = [v[i] for i in f]
        c = [sum(p[k] for p in pts) / 4 for k in range(3)]
        pts = [tuple(p[k] + (c[k] - p[k]) * 4e-4 for k in range(3)) for p in pts]
        tris += [[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]]
    return tris


def lathe_tris(prof, seg, top=True, x=0.0, y=0.0):
    rings = [[(x + r * math.cos(2 * math.pi * (k + 0.5) / seg), y + r * math.sin(2 * math.pi * (k + 0.5) / seg), z) for k in range(seg)]
             for r, z in prof]
    tris = []
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            p, q, r_, s = a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]
            tris += [[p, q, r_], [p, r_, s]]
    if top and prof[-1][0] > 0:
        c = (x, y, prof[-1][1] + 1e-4)
        last = rings[-1]
        tris += [[c, last[k], last[(k + 1) % seg]] for k in range(seg)]
    return tris


def cyl_y(cx, cz, r, y0, y1, seg=8):
    """A cylinder along y (an Ionic volute seen end on)."""
    ring = lambda y: [(cx + r * math.cos(2 * math.pi * k / seg), y, cz + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    a, b = ring(y0), ring(y1)
    tris = []
    for k in range(seg):
        tris += [[a[k], a[(k + 1) % seg], b[(k + 1) % seg]], [a[k], b[(k + 1) % seg], b[k]]]
    for rr, y in ((a, y0), (b, y1)):
        c = (cx, y + (1e-4 if y == y1 else -1e-4), cz)
        tris += [[c, rr[k], rr[(k + 1) % seg]] for k in range(seg)]
    return tris


def quad_tris(quads):
    """Unit-frame quads (x0, x1, z0, z1, y): x along the wall, z up, y outwards is -y."""
    tris = []
    for x0, x1, z0, z1, y in quads:
        a, b, c, d = (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)
        tris += [[a, b, c], [a, c, d]]
    return tris


# the giant Ionic column, 8 m: Attic base on a square plinth, a tapering shaft, volutes and an abacus
COL_H = 8.0
_col = box_tris(-0.52, -0.52, 0.0, 0.52, 0.52, 0.26)
_col += lathe_tris([(0.5, 0.26), (0.5, 0.34), (0.43, 0.42), (0.47, 0.48), (0.41, 0.56), (0.41, 0.6), (0.355, 7.3), (0.39, 7.33),
                    (0.39, 7.4), (0.36, 7.43), (0.44, 7.55)], 12, top=False)
_col += box_tris(-0.46, -0.3, 7.5, 0.46, 0.3, 7.82)
_col += cyl_y(-0.44, 7.62, 0.2, -0.31, 0.31) + cyl_y(0.44, 7.62, 0.2, -0.31, 0.31)
_col += box_tris(-0.53, -0.53, 7.82, 0.53, 0.53, COL_H)
COLUMN = A.template_mesh("sc_column", _col, WHITE)

# a baluster, 0.62 m
BAL_H = 0.62
BALUSTER = A.template_mesh("sc_baluster", lathe_tris([(0.075, 0.0), (0.075, 0.06), (0.11, 0.2), (0.12, 0.27), (0.06, 0.45), (0.05, 0.5),
                                                      (0.085, 0.55), (0.085, BAL_H)], 6), WHITE)

# windows: glass, a frame with a mullion and a transom, an architrave round them and a sill (unit frame)
_fb = 0.06
WIN_GLASS = A.template_mesh("sc_window_glass", quad_tris([(0, 1, 0, 1, -0.012)]), GLASS)
WIN_FRAME = A.template_mesh("sc_window_frame", quad_tris([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.7 - _fb / 2, 0.7 + _fb / 2, -0.03)]), FRAME)
_ar = 0.09
WIN_SURROUND = A.template_mesh("sc_window_surround", box_tris(-_ar, -0.09, 1.0, 1 + _ar, 0.0, 1.0 + _ar, bottom=True)
                                + box_tris(-_ar, -0.09, 0.0, 0.0, 0.0, 1.0) + box_tris(1.0, -0.09, 0.0, 1 + _ar, 0.0, 1.0)
                                + box_tris(-0.12, -0.16, -0.06, 1.12, 0.0, 0.0), TRIM)
# glazed doors onto the loggias: four panes high
DOOR_FRAME = A.template_mesh("sc_door_frame", quad_tris([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb / 2, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.25, 0.25 + _fb / 2, -0.03), (0, 1, 0.5, 0.5 + _fb / 2, -0.03),
    (0, 1, 0.78, 0.78 + _fb / 2, -0.03)]), FRAME)
# the iron grille over the entrance doors
_gr = []
for k in range(11):
    x = k / 10
    _gr.append((max(0, x - 0.012), min(1, x + 0.012), 0, 1, -0.05))
for z in (0.0, 0.33, 0.66, 0.98):
    _gr.append((0, 1, z, z + 0.02, -0.05))
GRILLE = A.template_mesh("sc_grille", quad_tris(_gr), IRON)
# a split air-conditioner's outdoor unit
AC = A.template_mesh("sc_ac", box_tris(0.0, -0.32, 0.0, 0.84, 0.0, 0.58), AC_GREY)
AC_FAN = A.template_mesh("sc_ac_fan", [[(0.3, -0.325, 0.29), (0.3 + 0.19 * math.cos(2 * math.pi * k / 8), -0.325, 0.29 + 0.19 * math.sin(2 * math.pi * k / 8)),
                                        (0.3 + 0.19 * math.cos(2 * math.pi * (k + 1) / 8), -0.325, 0.29 + 0.19 * math.sin(2 * math.pi * (k + 1) / 8))]
                                       for k in range(8)], DARK)

# the fence: a white pier with a cap and a lamp-globe finial, and a railing panel (bars with spear heads) 3 m long
PIER_H = 2.7
FENCE_PIER = A.template_mesh("sc_fence_pier", box_tris(-0.27, -0.27, -0.4, 0.27, 0.27, PIER_H) + box_tris(-0.34, -0.34, PIER_H, 0.34, 0.34, PIER_H + 0.12)
                             + [[(-0.3, -0.3, PIER_H + 0.12), (0.3, -0.3, PIER_H + 0.12), (0.0, 0.0, PIER_H + 0.3)],
                                [(0.3, -0.3, PIER_H + 0.12), (0.3, 0.3, PIER_H + 0.12), (0.0, 0.0, PIER_H + 0.3)],
                                [(0.3, 0.3, PIER_H + 0.12), (-0.3, 0.3, PIER_H + 0.12), (0.0, 0.0, PIER_H + 0.3)],
                                [(-0.3, 0.3, PIER_H + 0.12), (-0.3, -0.3, PIER_H + 0.12), (0.0, 0.0, PIER_H + 0.3)]], TRIM)
_rail = []
for k in range(25):
    x = 0.06 + k * 0.12
    _rail += [[(x - 0.012, 0.0, 0.0), (x + 0.012, 0.0, 0.0), (x + 0.012, 0.0, 1.85)], [(x - 0.012, 0.0, 0.0), (x + 0.012, 0.0, 1.85), (x - 0.012, 0.0, 1.85)]]
    _rail += [[(x, -0.012, 0.0), (x, 0.012, 0.0), (x, 0.012, 1.85)], [(x, -0.012, 0.0), (x, 0.012, 1.85), (x, -0.012, 1.85)]]
    _rail += [[(x - 0.035, 0.0, 1.85), (x + 0.035, 0.0, 1.85), (x, 0.0, 2.02)], [(x, -0.035, 1.85), (x, 0.035, 1.85), (x, 0.0, 2.02)]]
for z0, z1 in ((0.08, 0.13), (1.62, 1.68)):
    _rail += box_tris(0.0, -0.025, z0, 3.0, 0.025, z1, bottom=True)
RAILING = A.template_mesh("sc_railing", _rail, IRON)


def tree_mesh(name, mat, prof, seg=7):
    return A.template_mesh(name, lathe_tris(prof, seg), mat)


TREE_TRUNK = tree_mesh("sc_tree_trunk", TRUNK, [(0.38, -0.5), (0.32, 2.8), (0.22, 4.0)], seg=6)
TREE_CANOPY = tree_mesh("sc_tree_canopy", LEAF, [(0.0, 2.8), (3.0, 3.3), (4.6, 4.9), (5.0, 6.6), (4.2, 8.2), (2.4, 9.3), (0.0, 9.7)])
TREE_CANOPY2 = tree_mesh("sc_tree_canopy2", LEAF2, [(0.0, 3.2), (2.4, 3.6), (3.8, 5.4), (4.0, 7.2), (3.0, 8.9), (1.4, 9.9), (0.0, 10.2)])
SHRUB = tree_mesh("sc_shrub", HEDGE, [(0.0, 0.0), (0.9, 0.15), (1.2, 0.6), (1.0, 1.15), (0.5, 1.45), (0.0, 1.55)])
PALM_STEM = tree_mesh("sc_palm_trunk", PALM_TRUNK, [(0.26, -0.5), (0.2, 4.0), (0.17, 8.5), (0.22, 9.2)], seg=6)
_fr = []
for k in range(9):                                                  # nine drooping fronds round the crown
    a = 2 * math.pi * k / 9
    ca, sa = math.cos(a), math.sin(a)
    pts = [(0.0, 9.2), (1.2, 9.9), (2.6, 9.9), (3.6, 9.2), (4.1, 8.3)]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        w0, w1 = 0.55 * (1 - r0 / 4.5) + 0.1, 0.55 * (1 - r1 / 4.5) + 0.1
        p0, p1 = (ca * r0, sa * r0), (ca * r1, sa * r1)
        q = (-sa, ca)
        _fr += [[(p0[0] - q[0] * w0, p0[1] - q[1] * w0, z0), (p0[0] + q[0] * w0, p0[1] + q[1] * w0, z0), (p1[0] + q[0] * w1, p1[1] + q[1] * w1, z1)],
                [(p0[0] - q[0] * w0, p0[1] - q[1] * w0, z0), (p1[0] + q[0] * w1, p1[1] + q[1] * w1, z1), (p1[0] - q[0] * w1, p1[1] - q[1] * w1, z1)]]
PALM_CROWN = A.template_mesh("sc_palm_crown", _fr, FROND)


# ------------------------------------------------------------------------------------------------ placing parts
def F(a, b):
    """The frame along a wall from a to b (its outward normal to the right of travel) and its length."""
    return A.frame_of(a, b)


def at(fr, s, d=0.0):
    (o, t, nn) = fr
    return (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d)


def on_wall(fr, s, z, w, h, mesh, d=0.0):
    (o, t, nn) = fr
    x, y = at(fr, s, d)
    PLACE.append((mesh, (x, y, z), math.atan2(t[1], t[0]), (w, 1.0, h)))


def window(fr, s, z, w, h, surround=True, door=False):
    """A window w by h with its lower-left corner s along the wall and z up."""
    on_wall(fr, s, z, w, h, WIN_GLASS)
    on_wall(fr, s, z, w, h, DOOR_FRAME if door else WIN_FRAME)
    if surround:
        on_wall(fr, s, z, w, h, WIN_SURROUND)


def column(x, y, z, scale=1.0):
    PLACE.append((COLUMN, (x, y, z), 0.0, (scale, scale, scale)))


def ac(fr, s, z, d=0.0):
    on_wall(fr, s, z, 1.0, 1.0, AC, d)
    on_wall(fr, s, z, 1.0, 1.0, AC_FAN, d)


def balustrade(bld, fr, s0, s1, z, d=0.0, h=1.05, pedestals=()):
    """A balustrade along a frame from s0 to s1 at height z: plinth, balusters every 0.3 m, a moulded rail; solid
    pedestals at the given positions (s, half-width)."""
    bld.obox(fr, s0, s1, d - 0.16, d + 0.16, z, z + 0.16, TRIM, skip_bottom=False)
    bld.obox(fr, s0, s1, d - 0.2, d + 0.2, z + h - 0.18, z + h, TRIM, skip_bottom=False)
    cuts = sorted((p - hw, p + hw) for p, hw in pedestals)
    for p, hw in pedestals:
        bld.obox(fr, p - hw, p + hw, d - 0.22, d + 0.22, z, z + h + 0.06, TRIM, skip_bottom=False)
    n = max(1, int((s1 - s0) / 0.3))
    sc = (h - 0.34) / BAL_H
    (o, t, nn) = fr
    for k in range(n):
        s = s0 + (k + 0.5) * (s1 - s0) / n
        if any(a - 0.12 < s < b + 0.12 for a, b in cuts):
            continue
        x, y = at(fr, s, d)
        PLACE.append((BALUSTER, (x, y, z + 0.16), 0.0, (1.0, 1.0, sc)))


# ------------------------------------------------------------------------------------------------ the court building
FRONT = -11.4                                                       # the colonnades' front (the outline's south edge)
BACK = 9.5                                                          # the north walls
COLY = -10.92                                                       # the column centres
Z0 = 3.2                                                            # the loggia floors, over the base storey
ZC = Z0 + COL_H                                                     # the column tops (11.2)
ZB = -1.2                                                           # walls run down this far (the ground falls away)
PITCH = math.tan(math.radians(28))

WP, WB, WJ, CB, EJ, EB, EP = (-59.7, -56.0), (-56.0, -27.0), (-27.0, -19.0), (-19.0, 13.8), (13.8, 21.6), (21.6, 54.6), (54.6, 59.7)

court = A.Builder("ground-sccourt-walls")
roofs = A.Builder("ground-sccourt-roofs")
fronts = A.Builder("ground-sccourt-fronts")
towers = A.Builder("ground-sccourt-towers")


def rect(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def plinth(bld, x0, x1, y0, y1, sides="nsew"):
    """The red-brown band round the foot of the walls."""
    for side in sides:
        if side == "s":
            bld.box(x0 - 0.05, y0 - 0.05, ZB, x1 + 0.05, y0 + 0.02, 0.45, PLINTH)
        elif side == "n":
            bld.box(x0 - 0.05, y1 - 0.02, ZB, x1 + 0.05, y1 + 0.05, 0.45, PLINTH)
        elif side == "w":
            bld.box(x0 - 0.05, y0 - 0.05, ZB, x0 + 0.02, y1 + 0.05, 0.45, PLINTH)
        else:
            bld.box(x1 - 0.02, y0 - 0.05, ZB, x1 + 0.05, y1 + 0.05, 0.45, PLINTH)


def rhythm(x0, x1, end=3.3):
    """The colonnade: a single column near each end and six pairs between; returns column x's and bay centres."""
    a, b = x0 + end, x1 - end
    step = (b - a) / 7
    cols, groups = [a], [(a, a)]
    for k in range(1, 7):
        c = a + k * step
        cols += [c - 0.5, c + 0.5]
        groups.append((c - 0.5, c + 0.5))
    cols.append(b)
    groups.append((b, b))
    bays = [((g0[1] + g1[0]) / 2, g1[0] - g0[1]) for g0, g1 in zip(groups, groups[1:])]
    return cols, groups, bays


def back_windows(x0, x1, rows, step=3.3):
    """Windows on a north wall: the base storey's small ones and the floors above."""
    fr, l = F((x1, BACK), (x0, BACK))
    n = max(1, int((l - 1.6) / step))
    sp = (l - 1.6) / n
    for k in range(n):
        s = 0.8 + (k + 0.5) * sp
        window(fr, s - 0.45, 1.2, 0.9, 1.1)
        for z, h in rows:
            window(fr, s - 0.6, z, 1.2, h)
        if random.random() < 0.35:
            ac(fr, s + 0.75, 1.1)


def loggia_block(x0, x1, top_floor):
    """A block with a giant colonnade in front of a two-storey loggia; `top_floor`: the middle block's terrace and set-back
    top floor, else a hipped roof straight over the entablature."""
    wall = -7.4 if top_floor else -8.6                              # the loggia's back wall
    # the base storey under the whole block, its top the loggia floor
    court.box(x0, FRONT, ZB, x1, BACK, Z0, WHITE)
    court.box(x0 - 0.12, FRONT - 0.12, Z0 - 0.25, x1 + 0.12, FRONT + 3.0, Z0, TRIM)    # the string course
    plinth(court, x0, x1, FRONT, BACK, "sn")
    # the main body behind the loggia
    ztop = 16.0 if top_floor else ZC
    court.box(x0, wall, Z0, x1, BACK, ztop, WHITE)
    # the loggia's end piers, its ceiling, the entablature over the columns
    court.box(x0, FRONT, Z0, x0 + 1.4, wall, ZC, WHITE)
    court.box(x1 - 1.4, FRONT, Z0, x1, wall, ZC, WHITE)
    court.face([(x0 + 1.4, FRONT, ZC), (x0 + 1.4, wall, ZC), (x1 - 1.4, wall, ZC), (x1 - 1.4, FRONT, ZC)], SHADE)
    court.box(x0, FRONT - 0.05, ZC, x1, wall, ZC + 0.55, WHITE, skip_bottom=False)    # architrave and frieze
    court.box(x0 - 0.25, FRONT - 0.3, ZC + 0.55, x1 + 0.25, wall + 0.1, ZC + 0.85, TRIM, skip_bottom=False)   # cornice
    # the entablature runs round the sides and the back as a band
    for (a, b) in (((x0 - 0.18, wall), (x0 + 0.02, BACK + 0.18)), ((x1 - 0.02, wall), (x1 + 0.18, BACK + 0.18)),
                   ((x0 - 0.18, BACK - 0.02), (x1 + 0.18, BACK + 0.18))):
        court.box(a[0], a[1], ZC + 0.4, b[0], b[1], ZC + 0.85, TRIM, skip_bottom=False)
    cols, groups, bays = rhythm(x0, x1)
    for x in cols:
        column(x, COLY, Z0)
    fr_front, _ = F((x0, FRONT), (x1, FRONT))
    fr_wall, _ = F((x0, wall), (x1, wall))
    for bx, bw in bays:
        s = bx - x0
        # the base storey's small windows, two to a bay
        for off in (-0.75, 0.75):
            window(fr_front, s + off - 0.4, 1.25, 0.8, 1.0)
        # in the loggia: glazed doors below, windows above
        window(fr_wall, s - 0.7, Z0 + 0.1, 1.4, 3.0, door=True)
        window(fr_wall, s - 0.65, Z0 + 4.4, 1.3, 2.3)
        if random.random() < 0.45:
            ac(fr_wall, s + 0.95, Z0 + 0.05, 0.0)
        if random.random() < 0.3:
            ac(fr_front, s + 1.1, 0.5)
    if top_floor:
        # balustrades between the inner column groups, at the loggia floor
        for g0, g1 in list(zip(groups, groups[1:]))[2:5]:
            balustrade(court, fr_front, g0[1] - x0 + 0.45, g1[0] - x0 - 0.45, Z0, d=-(COLY - FRONT))
        # the terrace over the entablature and its balustrade, pedestals over the columns
        court.face([(x0, FRONT, ZC + 0.85), (x1, FRONT, ZC + 0.85), (x1, wall, ZC + 0.85), (x0, wall, ZC + 0.85)], DECK)
        peds = [((g[0] + g[1]) / 2 - x0, 0.32 + (g[1] - g[0]) / 2) for g in groups]
        balustrade(court, fr_front, 0.0, x1 - x0, ZC + 0.85, d=-0.3, h=1.1, pedestals=[(0.25, 0.25), (x1 - x0 - 0.25, 0.25)] + peds)
        # the top floor: windows in pairs over the bays, a cornice, the roof
        fr_top, _ = F((x0, wall), (x1, wall))
        for bx, bw in bays:
            for off in (-0.7, 0.7):
                window(fr_top, bx - x0 + off - 0.48, ZC + 1.9, 0.95, 1.7)
            if random.random() < 0.5:
                ac(fr_top, bx - x0 + 1.3, ZC + 0.9)
        court.box(x0 - 0.3, wall - 0.3, 16.0, x1 + 0.3, BACK + 0.3, 16.35, TRIM, skip_bottom=False)
        r = rect(x0, x1, wall, BACK)
        roofs.hip_roof(r, 16.35, PITCH * ((BACK - wall) / 2 + 0.75), 0.75, ROOF, fascia=TRIM)
        back_windows(x0, x1, [(4.1, 2.2), (7.9, 2.2), (13.0, 1.7)])
    else:
        r = rect(x0, x1, FRONT - 0.3, BACK)
        roofs.hip_roof(r, ZC + 0.85, PITCH * ((BACK - FRONT) / 2 + 0.65), 0.5, ROOF, fascia=TRIM)
        back_windows(x0, x1, [(4.1, 2.2), (7.9, 2.2)])


loggia_block(*WB, top_floor=False)
loggia_block(*CB, top_floor=True)
loggia_block(*EB, top_floor=False)


def coat_of_arms(bld, fr, s, z, d, size=1.0):
    """The arms, simplified: a gilt cartouche, the blue shield quartered by a green cross edged in gold, two gold
    supporters, the black star over it."""
    P = lambda u, v, dd=0.0: (*at(fr, s + u * size, d + dd), z + v * size)
    seg = 16
    ring = [(0.95 * math.cos(2 * math.pi * k / seg), 1.05 * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    for k in range(seg):
        a, b = ring[k], ring[(k + 1) % seg]
        bld.quad(P(a[0], a[1], 0.0), P(b[0], b[1], 0.0), P(b[0] * 0.82, b[1] * 0.82, 0.06), P(a[0] * 0.82, a[1] * 0.82, 0.06), GOLD)
    shield = [(-0.55, 0.55), (0.55, 0.55), (0.55, -0.15), (0.0, -0.7), (-0.55, -0.15)]
    bld.face([P(u, v, 0.07) for u, v in shield], ARMS_BLUE)
    for (u0, u1, v0, v1) in ((-0.1, 0.1, -0.62, 0.55), (-0.55, 0.55, 0.0, 0.18)):
        bld.quad(P(u0 - 0.04, v0, 0.08), P(u1 + 0.04, v0, 0.08), P(u1 + 0.04, v1, 0.08), P(u0 - 0.04, v1, 0.08), GOLD)
        bld.quad(P(u0, v0, 0.09), P(u1, v0, 0.09), P(u1, v1, 0.09), P(u0, v1, 0.09), ARMS_GREEN)
    for side in (-1, 1):                                            # the supporters
        u = side * 0.78
        bld.face([P(u - 0.12, -0.75, 0.08), P(u + 0.12, -0.75, 0.08), P(u + 0.16, 0.45, 0.08), P(u, 0.75, 0.08), P(u - 0.16, 0.45, 0.08)], GOLD)
        bld.face([P(u, 0.45, 0.09), P(u + side * 0.3, 0.2, 0.09), P(u + side * 0.05, 0.05, 0.09)], GOLD)
    star = A.star_points(0.0, 0.92, 0.17, 0.07)
    for k in range(10):
        bld.face([P(0.0, 0.92, 0.1), P(*star[k], 0.1), P(*star[(k + 1) % 10], 0.1)], BLACK)


def entrance_bay(x0, x1):
    """An entrance bay between two blocks: its body, the frontispiece (steps, door, arched recess with the arms,
    pilasters, pediment), and the tower with its open lantern."""
    jc = (x0 + x1) / 2
    YF = FRONT - 0.2                                                # the frontispiece's face
    YB = FRONT + 1.3                                                # the body behind the frontispiece
    court.box(x0, YB, ZB, x1, BACK, 13.2, WHITE)
    court.box(x0 - 0.15, YB - 0.15, 13.2, x1 + 0.15, BACK + 0.15, 13.5, TRIM, skip_bottom=False)
    court.face([(x0, YB, 13.52), (x1, YB, 13.52), (x1, BACK, 13.52), (x0, BACK, 13.52)], DECK)
    plinth(court, x0, x1, FRONT, BACK, "n")
    fr = F((jc - 4.0, YF), (jc + 4.0, YF))[0]                       # s 0..8 across the frontispiece, out to the south
    b = fronts
    # the steps up to the door
    for k in range(6):
        b.obox(fr, -0.7 + 0.0, 8.7, 0.0, 1.95 - 0.33 * k, ZB if k == 0 else 0.0, 0.17 * (k + 1), STEPS, skip_bottom=True)
    for s0 in (-1.0, 8.7):                                         # cheek walls
        b.obox(fr, s0, s0 + 0.3, 0.0, 2.0, ZB, 1.25, TRIM)
    # the lower storey: piers either side of the door, a lintel; the door recessed with its grille
    b.obox(fr, 0.0, 2.5, -1.5, 0.0, ZB, 4.6, WHITE)
    b.obox(fr, 5.5, 8.0, -1.5, 0.0, ZB, 4.6, WHITE)
    b.obox(fr, 2.5, 5.5, -1.5, 0.0, 4.25, 4.6, WHITE)
    b.obox(fr, 2.5, 5.5, -0.9, 0.0, 4.2, 4.25, SHADE)
    b.obox(fr, 2.5, 5.5, -1.5, 0.0, ZB, 1.02, WHITE)
    b.quad(at3(fr, 2.5, -0.9, 1.02), at3(fr, 5.5, -0.9, 1.02), at3(fr, 5.5, -0.9, 4.2), at3(fr, 2.5, -0.9, 4.2), DARK)
    on_wall(fr, 2.55, 1.02, 2.9, 3.15, GRILLE, -0.85)
    # the sill band under the arched recess, carried round as a cornice
    b.obox(fr, -0.3, 8.3, -0.1, 0.35, 4.6, 5.0, TRIM, skip_bottom=False)
    # the upper storey: piers either side of the recess, the recess's jambs and back
    b.obox(fr, 0.0, 1.7, -1.5, 0.0, 5.0, 12.0, WHITE)
    b.obox(fr, 6.3, 8.0, -1.5, 0.0, 5.0, 12.0, WHITE)
    RD = -1.2                                                       # the recess's depth
    b.quad(at3(fr, 1.7, RD, 5.0), at3(fr, 6.3, RD, 5.0), at3(fr, 6.3, RD, 12.0), at3(fr, 1.7, RD, 12.0), SHADE)
    for s0 in (1.7, 6.3):
        b.quad(at3(fr, s0, 0.0, 5.0), at3(fr, s0, RD, 5.0), at3(fr, s0, RD, 9.7), at3(fr, s0, 0.0, 9.7), WHITE)
    b.quad(at3(fr, 1.7, 0.0, 5.0), at3(fr, 6.3, 0.0, 5.0), at3(fr, 6.3, RD, 5.0), at3(fr, 1.7, RD, 5.0), TRIM)
    # the window in the recess, a balcony rail before it, the impost moulding at the spring of the arch
    window(F(at(fr, 1.9, RD + 0.01), at(fr, 6.1, RD + 0.01))[0], 0.0, 5.4, 4.2, 3.9, surround=False)
    balustrade(b, fr, 1.75, 6.25, 5.0, d=-0.25, h=0.95)
    b.obox(fr, 1.7, 6.3, RD, RD + 0.25, 9.5, 9.75, TRIM, skip_bottom=False)
    # the arch: spandrel strips from the curve up to the entablature, the soffit, an archivolt band
    R, ZS, seg = 2.3, 9.7, 10
    arc = [4.0 + R * math.cos(math.pi - math.pi * k / seg) for k in range(seg + 1)]
    zz = [ZS + R * math.sin(math.pi * k / seg) for k in range(seg + 1)]
    for k in range(seg):
        sa, sb, za, zb = arc[k], arc[k + 1], zz[k], zz[k + 1]
        b.quad(at3(fr, sa, 0.0, za), at3(fr, sb, 0.0, zb), at3(fr, sb, 0.0, 12.0), at3(fr, sa, 0.0, 12.0), WHITE)
        b.quad(at3(fr, sa, RD, za), at3(fr, sb, RD, zb), at3(fr, sb, 0.0, zb), at3(fr, sa, 0.0, za), WHITE)
        ra, rb = R + 0.25, R + 0.25
        sa2, sb2 = 4.0 + ra * math.cos(math.pi - math.pi * k / seg), 4.0 + rb * math.cos(math.pi - math.pi * (k + 1) / seg)
        za2, zb2 = ZS + ra * math.sin(math.pi * k / seg), ZS + rb * math.sin(math.pi * (k + 1) / seg)
        b.quad(at3(fr, sa, 0.08, za), at3(fr, sb, 0.08, zb), at3(fr, sb2, 0.08, zb2), at3(fr, sa2, 0.08, za2), TRIM)
    coat_of_arms(b, fr, 4.0, ZS + 1.05, RD + 0.02, size=1.0)
    # the pilasters with their capitals
    for s0, s1 in ((0.0, 0.85), (7.15, 8.0)):
        b.obox(fr, s0, s1, 0.0, 0.3, 1.0, 11.35, TRIM)
        b.obox(fr, s0 - 0.08, s1 + 0.08, 0.0, 0.42, 11.35, 11.75, TRIM, skip_bottom=False)
        b.obox(fr, s0 - 0.05, s1 + 0.05, 0.0, 0.36, 0.45, 1.0, TRIM)
    # the entablature and the pediment
    b.obox(fr, -0.3, 8.3, -1.5, 0.45, 11.75, 12.55, WHITE, skip_bottom=False)
    b.obox(fr, -0.45, 8.45, -1.5, 0.6, 12.55, 12.85, TRIM, skip_bottom=False)
    PH = 4.45 * math.tan(math.radians(22))
    apex = at3(fr, 4.0, 0.3, 12.85 + PH)
    b.face([at3(fr, -0.25, 0.3, 12.85), at3(fr, 8.25, 0.3, 12.85), apex], WHITE)
    for sgn in (-1, 1):                                             # the raking cornices
        e = at3(fr, 4.0 + sgn * 4.45, 0.6, 12.85)
        e_in = at3(fr, 4.0 + sgn * 4.45, -1.0, 12.85)
        a_out, a_in = at3(fr, 4.0, 0.6, 12.85 + PH + 0.12), at3(fr, 4.0, -1.0, 12.85 + PH + 0.12)
        b.quad(e, e_in, a_in, a_out, TRIM)
    # the tower: a square shaft from the bay's roof, windows, a cornice, the lantern and its pyramid roof
    T, ty = 3.0, 1.0
    tw = towers
    tw.box(jc - T, ty - T, 13.5, jc + T, ty + T, 18.0, WHITE)
    tw.box(jc - T - 0.25, ty - T - 0.25, 18.0, jc + T + 0.25, ty + T + 0.25, 18.4, TRIM, skip_bottom=False)
    sides = [F((jc - T, ty - T), (jc + T, ty - T))[0], F((jc + T, ty - T), (jc + T, ty + T))[0],
             F((jc + T, ty + T), (jc - T, ty + T))[0], F((jc - T, ty + T), (jc - T, ty - T))[0]]
    for sfr in sides:
        for off in (1.7, 3.5):
            window(sfr, off, 15.0, 0.85, 1.9)
    # the lantern: corner piers, a column in the middle of each side, balustrades between, entablature, ceiling
    L0, L1 = 18.4, 22.4
    tw.face([(jc - T, ty - T, L0 + 0.01), (jc + T, ty - T, L0 + 0.01), (jc + T, ty + T, L0 + 0.01), (jc - T, ty + T, L0 + 0.01)], DECK)
    for cx in (jc - T + 0.4, jc + T - 0.4):
        for cy in (ty - T + 0.4, ty + T - 0.4):
            tw.box(cx - 0.4, cy - 0.4, L0, cx + 0.4, cy + 0.4, L1, WHITE)
    for sfr in sides:
        mx, my = at(sfr, T, -0.35)
        column(mx, my, L0, scale=(L1 - L0) / COL_H)
        balustrade(tw, sfr, 0.85, T - 0.35, L0, d=-0.35, h=0.9)
        balustrade(tw, sfr, T + 0.35, 2 * T - 0.85, L0, d=-0.35, h=0.9)
    tw.box(jc - T - 0.1, ty - T - 0.1, L1, jc + T + 0.1, ty + T + 0.1, L1 + 0.7, WHITE, skip_bottom=False)
    tw.box(jc - T - 0.3, ty - T - 0.3, L1 + 0.7, jc + T + 0.3, ty + T + 0.3, L1 + 0.9, TRIM, skip_bottom=False)
    # the pyramid roof: broad eaves, a finial with a ball and a spike
    E = T + 0.9
    ez = L1 + 0.9
    top = (jc, ty, ez + E * math.tan(math.radians(33)))
    eaves = [(jc - E, ty - E, ez), (jc + E, ty - E, ez), (jc + E, ty + E, ez), (jc - E, ty + E, ez)]
    for k in range(4):
        tw.face([eaves[k], eaves[(k + 1) % 4], top], ROOF)
        a, c = eaves[k], eaves[(k + 1) % 4]
        tw.quad(a, c, (c[0], c[1], ez - 0.25), (a[0], a[1], ez - 0.25), TRIM)
    tw.face([(p[0], p[1], ez - 0.25) for p in eaves[::-1]], SHADE)
    tw.lathe(jc, ty, [(0.0, top[2] - 0.05, GOLD), (0.12, top[2] - 0.05, GOLD), (0.22, top[2] + 0.2, GOLD), (0.2, top[2] + 0.38, GOLD),
                      (0.05, top[2] + 0.5, GOLD), (0.03, top[2] + 1.6, STEEL), (0.0, top[2] + 1.62, STEEL)], seg=8)


def at3(fr, s, d, z):
    return (*at(fr, s, d), z)


entrance_bay(*WJ)
entrance_bay(*EJ)


def end_pavilion(x0, x1, east):
    """An end pavilion: a flat roof behind a balustrade and, on the end face, a portico of two columns between piers under
    a pediment (Street View, Prof. Atta Mills High Street)."""
    ys = FRONT + 1.8
    court.box(x0, ys, ZB, x1, BACK, Z0, WHITE)
    plinth(court, x0, x1, ys, BACK)
    court.box(x0 - 0.2, ys - 0.2, ZC + 0.4, x1 + 0.2, BACK + 0.2, ZC + 1.2, TRIM, skip_bottom=False)
    court.face([(x0, ys, ZC + 1.21), (x1, ys, ZC + 1.21), (x1, BACK, ZC + 1.21), (x0, BACK, ZC + 1.21)], DECK)
    xo = x1 if east else x0                                         # the end face
    sgn = 1 if east else -1
    fr_end = F((xo, ys), (xo, BACK))[0] if east else F((xo, BACK), (xo, ys))[0]
    L = BACK - ys
    yc = (ys + BACK) / 2
    sc = (yc - ys) if east else (BACK - yc)                         # the portico's centre along the end face
    # the parapet's balustrades either side of the pediment, and along the front and back
    balustrade(court, fr_end, 0.2, sc - 5.6, ZC + 1.2, d=-0.25, h=1.0, pedestals=[(0.35, 0.3)])
    balustrade(court, fr_end, sc + 5.6, L - 0.2, ZC + 1.2, d=-0.25, h=1.0, pedestals=[(L - 0.35, 0.3)])
    fr_s = F((x0, ys), (x1, ys))[0]
    balustrade(court, fr_s, 0.2, x1 - x0 - 0.2, ZC + 1.2, d=-0.25, h=1.0)
    # the portico: the end face recessed 2 m between two broad piers; two columns; entablature and pediment
    depth = 2.0
    pfr = fr_end
    court.obox(pfr, 0.0, L, -(x1 - x0), -depth, Z0, ZC + 1.2, WHITE)
    court.obox(pfr, 0.0, sc - 3.9, -depth, 0.0, Z0, ZC + 1.2, WHITE)
    court.obox(pfr, sc + 3.9, L, -depth, 0.0, Z0, ZC + 1.2, WHITE)
    for s0, s1 in ((sc - 5.2, sc - 3.9), (sc + 3.9, sc + 5.2)):
        court.obox(pfr, s0, s1, 0.0, 0.25, Z0, ZC + 0.1, WHITE)
    court.obox(pfr, sc - 3.9, sc + 3.9, -depth, 0.0, Z0 - 0.05, Z0, DECK)
    for c in (sc - 1.6, sc + 1.6):
        x, y = at(pfr, c, -0.45)
        column(x, y, Z0)
    window(F(at(pfr, sc - 1.0, -depth + 0.01), at(pfr, sc + 1.0, -depth + 0.01))[0], 0.0, Z0 + 0.2, 2.0, 3.2, door=True)
    window(F(at(pfr, sc - 0.8, -depth + 0.01), at(pfr, sc + 0.8, -depth + 0.01))[0], 0.0, Z0 + 4.4, 1.6, 2.3)
    # the door below, in the base storey under the portico
    court.obox(pfr, sc - 1.3, sc + 1.3, -0.3, 0.02, 0.9, 3.0, DARK)
    on_wall(pfr, sc - 1.25, 0.95, 2.5, 2.0, GRILLE, 0.02)
    for k in range(4):
        court.obox(pfr, sc - 2.0, sc + 2.0, 0.0, 1.4 - 0.35 * k, ZB if k == 0 else 0.0, 0.22 * (k + 1), STEPS)
    # the portico's soffit, entablature and pediment
    court.quad(at3(pfr, sc - 3.9, 0.25, ZC), at3(pfr, sc - 3.9, -depth, ZC), at3(pfr, sc + 3.9, -depth, ZC), at3(pfr, sc + 3.9, 0.25, ZC), SHADE)
    court.obox(pfr, sc - 5.4, sc + 5.4, -depth, 0.35, ZC, ZC + 1.2, WHITE, skip_bottom=False)
    court.obox(pfr, sc - 5.55, sc + 5.55, -depth, 0.5, ZC + 1.2, ZC + 1.45, TRIM, skip_bottom=False)
    PH = 5.5 * math.tan(math.radians(22))
    zb = ZC + 1.45
    court.face([at3(pfr, sc - 5.3, 0.3, zb), at3(pfr, sc + 5.3, 0.3, zb), at3(pfr, sc, 0.3, zb + PH - 0.1)], WHITE)
    for sg in (-1, 1):
        e_o, e_i = at3(pfr, sc + sg * 5.6, 0.5, zb), at3(pfr, sc + sg * 5.6, -depth - 0.5, zb)
        a_o, a_i = at3(pfr, sc, 0.5, zb + PH + 0.1), at3(pfr, sc, -depth - 0.5, zb + PH + 0.1)
        court.quad(e_o, e_i, a_i, a_o, ROOF)
        court.quad(at3(pfr, sc + sg * 5.6, 0.5, zb - 0.2), at3(pfr, sc, 0.5, zb + PH - 0.1), a_o, e_o, TRIM)
    # windows on the pavilion's front and back faces, and either side of the portico
    for wfr, l in (F((x0, ys), (x1, ys)), F((x1, BACK), (x0, BACK))):
        for z, h in ((1.2, 1.1), (4.1, 2.2), (7.9, 2.2)):
            window(wfr, l / 2 - 0.6, z, 1.2, h)
    for s in (sc - 7.6, sc + 6.4):
        if 0.6 < s < L - 1.8:
            for z, h in ((1.2, 1.1), (4.1, 2.2), (7.9, 2.2)):
                window(fr_end, s, z, 1.2, h)


end_pavilion(*EP, east=True)
end_pavilion(*WP, east=False)
court.done()
roofs.done()
fronts.done()
towers.done()

# the covered walkway from the main entrance across the road to the Judicial Service block (way/1211246300)
wk = A.Builder("ground-sccourt-walk")
for y in (BACK + 0.3, 19.9):
    for x in (18.4, 21.5):
        wk.box(x - 0.18, y - 0.18, ZB, x + 0.18, y + 0.18, 4.7, WHITE)
wk.box(17.9, BACK, 4.7, 22.0, 20.6, 5.05, WHITE, skip_bottom=False)
wk.box(17.8, BACK, 5.05, 22.1, 20.6, 5.2, TRIM, skip_bottom=False)
wk.done()

# ------------------------------------------------------------------------------------------------ the Judicial Service blocks
north = A.Builder("ground-scnorth-walls")
nroofs = A.Builder("ground-scnorth-roofs")


def plain_block(bld, rb, x0, x1, y0, y1, floors, gable_east=False, porch=None):
    H = 0.6 + 3.7 * floors
    bld.box(x0, y0, ZB, x1, y1, H, WHITE)
    plinth(bld, x0, x1, y0, y1)
    bld.box(x0 - 0.25, y0 - 0.25, H, x1 + 0.25, y1 + 0.25, H + 0.3, TRIM, skip_bottom=False)
    for k in range(1, floors):
        bld.box(x0 - 0.06, y0 - 0.06, 0.6 + 3.7 * k - 0.12, x1 + 0.06, y1 + 0.06, 0.6 + 3.7 * k + 0.08, TRIM)
    for fr, l in (F((x0, y0), (x1, y0)), F((x1, y1), (x0, y1))):
        n = int((l - 2.0) / 3.3)
        sp = (l - 2.0) / n
        for k in range(n):
            s = 1.0 + (k + 0.5) * sp
            for f in range(floors):
                window(fr, s - 0.6, 1.5 + 3.7 * f, 1.2, 1.8)
                if random.random() < 0.18:
                    ac(fr, s + 0.75, 1.0 + 3.7 * f)
    for fr, l in (F((x1, y0), (x1, y1)), F((x0, y1), (x0, y0))):
        for s in (l / 2 - 2.6, l / 2 + 1.4):
            for f in range(floors):
                window(fr, s, 1.5 + 3.7 * f, 1.2, 1.8)
    z = H + 0.3
    half = (y1 - y0) / 2
    rise = PITCH * 0.93 * (half + 0.7)
    if not gable_east:
        rb.hip_roof(rect(x0, x1, y0, y1), z, rise, 0.7, ROOF, fascia=TRIM)
        return
    # hipped at the west end, a pediment on the east end (the arms in it)
    ym = (y0 + y1) / 2
    xe = x1 + 0.7
    r0 = (x0 + half, ym, z + rise)
    r1 = (xe, ym, z + rise)
    e = [(x0 - 0.7, y0 - 0.7, z), (xe, y0 - 0.7, z), (xe, y1 + 0.7, z), (x0 - 0.7, y1 + 0.7, z)]
    rb.face([e[0], e[1], r1, r0], ROOF)
    rb.face([e[2], e[3], r0, r1], ROOF)
    rb.face([e[3], e[0], r0], ROOF)
    rb.face([e[3], e[2], e[1], e[0]], SHADE)
    for a, c in ((e[0], e[1]), (e[2], e[3]), (e[3], e[0])):
        rb.quad(a, c, (c[0], c[1], z - 0.3), (a[0], a[1], z - 0.3), TRIM)
    ph = (half + 0.0) * (rise / (half + 0.7))
    bld.face([(x1 + 0.05, y0, z), (x1 + 0.05, y1, z), (x1 + 0.05, ym, z + ph)], WHITE)
    for yb in (y0 - 0.7, y1 + 0.7):
        rb.quad((xe, yb, z - 0.3), (xe, ym, z + rise - 0.3), (xe, ym, z + rise), (xe, yb, z), TRIM)
    fr_e = F((x1 + 0.05, y0), (x1 + 0.05, y1))[0]
    coat_of_arms(bld, fr_e, half, z + ph * 0.38, 0.02, size=0.75)


plain_block(north, nroofs, -59.6, 36.3, 20.2, 32.0, 3, gable_east=True)
plain_block(north, nroofs, -21.4, 40.0, 45.3, 58.6, 3)
# the covered walkway across the courtyard between them
for y in (32.4, 35.6, 38.8, 42.0, 44.9):
    for x in (9.3, 12.7):
        north.box(x - 0.15, y - 0.15, ZB, x + 0.15, y + 0.15, 3.4, WHITE)
north.box(8.9, 32.0, 3.4, 13.1, 45.3, 3.7, WHITE, skip_bottom=False)
north.done()
nroofs.done()


# ------------------------------------------------------------------------------------------------ the garden
def fine(bld, outer, holes, z, mat, maxe=6.0):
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


def wall_run(bld, pts, d0, d1, z0, z1, mat, step=3.0, closed=False):
    """A low wall (a hedge, a kerb) along a polyline, cut every `step` m so it drapes."""
    segs = list(zip(pts, pts[1:] + ([pts[0]] if closed else [])))
    for a, c in segs:
        l = math.dist(a, c)
        if l < 0.05:
            continue
        fr = F(a, c)[0]
        n = max(1, int(l / step + 0.5))
        for k in range(n):
            bld.obox(fr, k * l / n, (k + 1) * l / n, d0, d1, z0, z1, mat)


gd = A.Builder("drape_sc_garden")
lawn_w = A.ccw(A.outline(S, "w1211246302"))
lawn_e = A.ccw(A.outline(S, "w1211246301"))
lawn_x = A.ccw(A.outline(S, "w936700152"))
for ring in (lawn_w, lawn_e):
    fine(gd, ring, [], 0.06, LAWN)
    # hedges along the outer edges (not along the red path)
    outer = [p for p in A.offset_ring(ring, -0.45)]
    run = []
    for k in range(len(outer)):
        a, c = outer[k], outer[(k + 1) % len(outer)]
        mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        if abs(mid[0] + 3.0) < 6.0:
            if len(run) > 1:
                wall_run(gd, run, -0.35, 0.35, -0.1, 0.85, HEDGE)
            run = []
            continue
        if not run:
            run = [a]
        run.append(c)
    if len(run) > 1:
        wall_run(gd, run, -0.35, 0.35, -0.1, 0.85, HEDGE)
# the red path between the lawns and the square round the memorial
path = A.ccw([(-5.2, -57.4), (-0.2, -57.4), (-0.6, -44.3), (2.6, -42.9), (2.7, -34.8), (-0.4, -31.6), (-1.1, -18.6), (-6.3, -18.6),
              (-5.6, -31.7), (-8.4, -32.1), (-8.2, -43.0), (-5.3, -44.2)])
fine(gd, path, [], 0.05, PAVER)
# white kerbs along the path
for ring in (lawn_w, lawn_e):
    wall_run(gd, ring, -0.08, 0.08, -0.1, 0.16, TRIM, closed=True)
# the flower bed round the memorial's plinth
MX, MY = -3.2, -38.1
bed = [(MX + 3.1 * math.cos(2 * math.pi * k / 16), MY + 3.1 * math.sin(2 * math.pi * k / 16)) for k in range(16)]
fine(gd, bed, [], 0.12, SOIL)
for k in range(16):
    a = 2 * math.pi * (k + 0.5) / 16
    PLACE.append((SHRUB, (MX + 2.6 * math.cos(a), MY + 2.6 * math.sin(a), 0.05), a, (0.45, 0.45, 0.45)))
# the east lawn: its hedge on the west and south, rounded at the corner, and its shrubs
fine(gd, lawn_x, [], 0.06, LAWN)
hx = A.round_ring(A.offset_ring(lawn_x, -0.6), 6.0, steps=6)
# keep the part of the ring along the west and south edges
xs = [p[0] for p in lawn_x]
ys = [p[1] for p in lawn_x]
hrun = [p for p in hx if p[0] < min(xs) + 3.0 or p[1] < min(ys) + 3.0]
hrun.sort(key=lambda p: (math.atan2(p[1] - (min(ys) + max(ys)) / 2, p[0] - (min(xs) + max(xs)) / 2)) % (2 * math.pi))
wall_run(gd, hrun, -0.4, 0.4, -0.1, 0.95, HEDGE)
gd.done()

# shrubs and small trees on the east lawn (the satellite: a dozen round heads)
for k in range(14):
    for _ in range(40):
        x, y = random.uniform(min(xs) + 3, max(xs) - 2), random.uniform(min(ys) + 3, max(ys) - 2)
        if all(math.dist((x, y), (p[1][0], p[1][1])) > 4.5 for p in PLACE if p[0] in (SHRUB,) and p[1][2] == 0.0):
            break
    sc = random.uniform(0.6, 1.2)
    PLACE.append((SHRUB, (x, y, 0.0), random.uniform(0, 6.28), (sc, sc, sc)))

# the memorial (OSM node 11222427497): a stepped plinth, a white pedestal and a bronze figure
mem = A.Builder("ground-scmem")
mem.box(MX - 1.9, MY - 1.9, -0.6, MX + 1.9, MY + 1.9, 0.35, GREY)
mem.box(MX - 1.35, MY - 1.35, 0.35, MX + 1.35, MY + 1.35, 0.8, GREY)
mem.box(MX - 0.75, MY - 0.75, 0.8, MX + 0.75, MY + 0.75, 2.6, WHITE)
mem.box(MX - 0.9, MY - 0.9, 2.6, MX + 0.9, MY + 0.9, 2.8, TRIM, skip_bottom=False)
mem.lathe(MX, MY, [(0.0, 2.8, BRONZE), (0.42, 2.8, BRONZE), (0.36, 3.6, BRONZE), (0.3, 4.4, BRONZE), (0.24, 4.75, BRONZE),
                   (0.13, 4.85, BRONZE), (0.15, 5.05, BRONZE), (0.0, 5.2, BRONZE)], seg=10)
mem.done()

# the flag in front of the main entrance
FX, FY = 12.6, -22.2
fl = A.Builder("ground-scflag")
fl.box(FX - 0.7, FY - 0.7, -0.5, FX + 0.7, FY + 0.7, 0.3, GREY)
fl.lathe(FX, FY, [(0.0, 0.3, STEEL), (0.08, 0.3, STEEL), (0.05, 11.0, STEEL), (0.09, 11.1, GOLD), (0.0, 11.25, GOLD)], seg=8)
for j, mat in enumerate((FLAG_R, FLAG_Y, FLAG_G)):
    za, zb = 10.8 - 0.65 * (j + 1), 10.8 - 0.65 * j
    fl.quad((FX, FY, za), (FX + 2.9, FY, za), (FX + 2.9, FY, zb), (FX, FY, zb), mat)
_st = A.star_points(0.0, 0.0, 0.3, 0.12)
for k in range(10):
    fl.face([(FX + 1.45, FY - 0.01, 9.825), (FX + 1.45 + _st[k][0], FY - 0.01, 9.825 + _st[k][1]),
             (FX + 1.45 + _st[(k + 1) % 10][0], FY - 0.01, 9.825 + _st[(k + 1) % 10][1])], BLACK)
fl.done()

# ------------------------------------------------------------------------------------------------ the fence and the gates
SOUTH = [(-21.5, -42.0), (-20.6, -50.0), (-18.0, -55.6), (-13.5, -58.6), (-4.0, -59.9), (49.0, -59.9), (93.5, -57.6)]
HIGH = [(93.5, -57.6), (97.8, -49.4), (115.3, -28.3), (134.6, -5.6), (150.6, 7.0)]
GATES = [((24.4, -59.9), 7.6), ((121.0, -21.6), 8.0)]
fw = A.Builder("drape_sc_fence")


def fence(pts, base_mat, base_h, rail_z):
    for a, c in zip(pts, pts[1:]):
        fr, l = F(a, c)
        cuts = []
        for g, w in GATES:
            s = (g[0] - fr[0][0]) * fr[1][0] + (g[1] - fr[0][1]) * fr[1][1]
            off = abs((g[0] - fr[0][0]) * fr[2][0] + (g[1] - fr[0][1]) * fr[2][1])
            if off < 1.5 and -w / 2 < s < l + w / 2:
                cuts.append((s - w / 2, s + w / 2))
        spans, s0 = [], 0.0
        for g0, g1 in sorted(cuts):
            if g0 > s0:
                spans.append((s0, g0))
            s0 = max(s0, g1)
        if s0 < l:
            spans.append((s0, l))
        for s0, s1 in spans:
            if s1 - s0 < 0.5:
                continue
            n = max(1, round((s1 - s0) / 3.4))
            bay = (s1 - s0) / n
            for k in range(n):
                fw.obox(fr, s0 + k * bay, s0 + (k + 1) * bay, -0.22, 0.22, -0.5, base_h, base_mat)
                fw.obox(fr, s0 + k * bay, s0 + (k + 1) * bay, -0.26, 0.26, base_h, base_h + 0.08, TRIM, skip_bottom=False)
                x, y = at(fr, s0 + k * bay)
                PLACE.append((FENCE_PIER, (x, y, 0.0), math.atan2(fr[1][1], fr[1][0]), (1.0, 1.0, (PIER_H + 0.3) / PIER_H)))
                x, y = at(fr, s0 + k * bay + 0.3)
                PLACE.append((RAILING, (x, y, rail_z), math.atan2(fr[1][1], fr[1][0]), ((bay - 0.6) / 3.0, 1.0, 1.0)))
            x, y = at(fr, s1)
            PLACE.append((FENCE_PIER, (x, y, 0.0), math.atan2(fr[1][1], fr[1][0]), (1.0, 1.0, (PIER_H + 0.3) / PIER_H)))
        for g0, g1 in cuts:                                         # the gate piers, with lamps
            for s in (g0, g1):
                if 0 <= s <= l:
                    fw.obox(fr, s - 0.45, s + 0.45, -0.45, 0.45, -0.5, 3.3, TRIM)
                    fw.obox(fr, s - 0.55, s + 0.55, -0.55, 0.55, 3.3, 3.45, TRIM, skip_bottom=False)
                    x, y = at(fr, s)
                    fw.lathe(x, y, [(0.0, 3.45, IRON), (0.06, 3.45, IRON), (0.05, 3.9, IRON), (0.2, 3.95, TRIM), (0.24, 4.2, TRIM),
                                    (0.16, 4.45, TRIM), (0.0, 4.5, TRIM)], seg=8)


fence(SOUTH, STONE, 0.85, 0.85)
fence(HIGH, TRIM, 0.45, 0.5)
# the main gate's two railed leaves, swung open inwards
for (gx, gy), w in GATES[:1]:
    for sg in (-1, 1):
        PLACE.append((RAILING, (gx + sg * (w / 2 - 0.55), gy + 0.45, 0.12), math.pi / 2, ((w / 2 - 0.7) / 3.0, 1.0, 1.15)))
fw.done()

# ------------------------------------------------------------------------------------------------ the trees
TREES = [(-46.0, -19.5), (-37.5, -24.5), (-30.5, -21.0), (-58.0, -36.5), (-33.0, -48.5), (-37.0, 16.6), (77.25, 33.83),
         (126.93, 18.67), (141.41, 9.93), (-63.0, -26.0)]
for x, y in TREES:
    sc = random.uniform(0.85, 1.3)
    rot = random.uniform(0, 2 * math.pi)
    PLACE.append((TREE_TRUNK, (x, y, 0.0), rot, (sc, sc, sc)))
    PLACE.append((random.choice((TREE_CANOPY, TREE_CANOPY2)), (x, y, 0.0), rot, (sc, sc, sc)))
for x, y in ((18.6, -57.6), (30.2, -57.6), (90.0, -54.0)):                # either side of the main gate, the south-east corner
    sc = random.uniform(0.9, 1.1)
    rot = random.uniform(0, 2 * math.pi)
    PLACE.append((PALM_STEM, (x, y, 0.0), rot, (sc, sc, sc)))
    PLACE.append((PALM_CROWN, (x, y, 0.0), rot, (sc, sc, sc)))
# the trees, palms and shrubs are the game's own vegetation now (Kobina, 12 Oct 2026): their places go to the pipeline
PLACE, PLANTS = A.take_plants(PLACE, {TREE_TRUNK.name: ("tree", 1.05), PALM_STEM.name: ("palm", 0.82), SHRUB.name: ("shrub", 0.2)},
                              (TREE_CANOPY.name, TREE_CANOPY2.name, PALM_CROWN.name))
A.write_plants("supreme-court", S, PLANTS)
print(len(PLACE), "instances")

A.instances("perch_sc", PLACE)
A.export("supreme-court", gpu_instances=True)
