"""The Law Courts Complex, Accra (Prof. Atta Mills High Street at Liberia Avenue, opened 2011): the High Court's
divisions (commercial, land, labour, financial, human rights) under one roof.

References (looked at only; docs/hero/courts/notes.md): Wikimedia Commons "Law Courts Complex Ghana.jpg" (licence in the
notes); Street View (Sept 2024) on Prof. Atta Mills High Street and Liberia Avenue, and the satellite, looked at only, for
the plan of the roofs, the drum, the courts and the car park's shades. OSM (blender/sites/law-courts.json): the
building (relation/8448044, with its two courts), the annex on the High Street (way/888719649), the gatehouse
(way/888719650), the car park, the roads.

- Seven storeys of cream render round two courts, laid out on its own axes (about 10 degrees off north): paired windows
  between pilasters, a cornice and a parapet over low hipped roofs.
- The corner pavilions: every outer corner notched, a tall glazed strip down the middle of each face, and the parapet
  sweeping up into a horn either side of the notch.
- The east front on the car park: glazed curtain walls either side of the entrance, and the entrance itself a tall
  portal (deep piers, a lintel with the coat of arms, slender golden columns rising to it) over a glazed atrium and a
  canopy.
- The drum on the west: five storeys, banded with glass; a skylit hall behind it.
- The annex on the High Street with its breeze-block screens; the gatehouse and its canopy on Liberia Avenue; the fence
  of white piers and arched black railings; the palms; the blue shades along the car park on the west.
Windows, screen blocks, the fence's piers and railings, columns and trees are instances (EXT_mesh_gpu_instancing)
under an Empty named perch_lc.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("law-courts")
random.seed(17)

CREAM = A.op("render", "#dcc9a1", rough=0.7, wear=0.25)
TRIM = A.op("render", "#e9ddc2", rough=0.6, wear=0.2)
BEIGE = A.op("render", "#d9c49c", rough=0.7, wear=0.25)
GOLDCOL = A.op("render", "#d6b981", rough=0.5, wear=0.15)
WHITE = A.op("render", "#f2f1ec", rough=0.7, wear=0.25)
ROOF = A.op("ribbed", "#c0a685", rough=0.6, metal=0.3, wear=0.35)
DECK = A.op("concrete", "#b9b3a7", rough=0.9, wear=0.4)
GLASS = A.gl("#41576a", 0.55)
CURTAIN = A.gl("#4b6577", 0.65)
MULLION = A.op("metal", "#c9cdd0", rough=0.4, metal=0.7)
FRAME = A.op("render", "#ecebe6", rough=0.6)
DARK = A.op("concrete", "#25282b", rough=0.95)
IRON = A.op("metal", "#1c1d1f", rough=0.5, metal=0.6)
GOLD = A.op("metal", "#c8a14a", rough=0.35, metal=0.8)
ARMS_BLUE = A.op("render", "#2d4f98", rough=0.6)
ARMS_GREEN = A.op("render", "#1f7a3c", rough=0.6)
BLACK = A.op("render", "#111111", rough=0.8)
PAVE = A.op("tile", "#b5704f", rough=0.85, wear=0.35)
SOIL = A.op("render", "#6b4a35", rough=0.95)
SCREEN = A.op("concrete", "#ece6d6", rough=0.8, wear=0.3)
SHADE_BLUE = A.op("ribbed", "#3f63a8", rough=0.5, metal=0.4, wear=0.3)
STEEL = A.op("metal", "#9aa0a4", rough=0.45, metal=0.7)
TRUNK = A.op("render", "#5b4636", rough=0.9)
PALM_TRUNK = A.op("render", "#8a7a64", rough=0.9)
LEAF = A.op("render", "#3c6a32", rough=0.95)
LEAF2 = A.op("render", "#4c7a3a", rough=0.95)
FROND = A.op("render", "#4f7a34", rough=0.9)
SHRUB_GREEN = A.op("render", "#3c6a2e", rough=0.95)

PLACE = []

# the building's own axes: u along the edges at bearing 79.6 (east, a little north), v at 349.6 (north, a little west)
_a = math.radians(79.6)
U = (math.sin(_a), math.cos(_a))
V = (-U[1], U[0])
XY = lambda u, v: (u * U[0] + v * V[0], u * U[1] + v * V[1])
UV = lambda x, y: (x * U[0] + y * U[1], x * V[0] + y * V[1])
HEAD = math.atan2(U[1], U[0])                                       # heading of the u axis


# ------------------------------------------------------------------------------------------------ template shapes
def box_tris(x0, y0, z0, x1, y1, z1, bottom=False):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else [])
    tris = []
    for f in faces:
        pts = [v[i] for i in f]
        c = [sum(p[k] for p in pts) / 4 for k in range(3)]
        pts = [tuple(p[k] + (c[k] - p[k]) * 4e-4 for k in range(3)) for p in pts]
        tris += [[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]]
    return tris


def lathe_tris(prof, seg, top=True):
    rings = [[(r * math.cos(2 * math.pi * (k + 0.5) / seg), r * math.sin(2 * math.pi * (k + 0.5) / seg), z) for k in range(seg)] for r, z in prof]
    tris = []
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            p, q, r_, s = a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]
            tris += [[p, q, r_], [p, r_, s]]
    if top and prof[-1][0] > 0:
        c = (0.0, 0.0, prof[-1][1] + 1e-4)
        tris += [[c, rings[-1][k], rings[-1][(k + 1) % seg]] for k in range(seg)]
    return tris


def quad_tris(quads):
    tris = []
    for x0, x1, z0, z1, y in quads:
        a, b, c, d = (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)
        tris += [[a, b, c], [a, c, d]]
    return tris


_fb = 0.06
WIN_GLASS = A.template_mesh("lc_window_glass", quad_tris([(0, 1, 0, 1, -0.012)]), GLASS)
WIN_FRAME = A.template_mesh("lc_window_frame", quad_tris([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.68 - _fb / 2, 0.68 + _fb / 2, -0.03)])
    + box_tris(-0.05, -0.12, -0.07, 1.05, 0.0, 0.0), FRAME)
# a breeze block (the annex's screens): a square frame round a cross, dark behind
_bm = 0.13
SCREEN_BLOCK = A.template_mesh("lc_screen_block", quad_tris([
    (0, 1, 0, _bm, -0.03), (0, 1, 1 - _bm, 1, -0.03), (0, _bm, _bm, 1 - _bm, -0.03), (1 - _bm, 1, _bm, 1 - _bm, -0.03),
    (0.45, 0.55, _bm, 1 - _bm, -0.02), (_bm, 1 - _bm, 0.45, 0.55, -0.02)]), SCREEN)
# the slender golden column of the portal, 1 m across, 24 m
COLUMN = A.template_mesh("lc_column", lathe_tris([(0.62, 0.0), (0.62, 0.5), (0.5, 0.6), (0.5, 23.4), (0.6, 23.5), (0.62, 24.0)], 14), GOLDCOL)
# the fence: a white pier, and a railing 3 m long whose top rises in an arch, bars with finials
PIER_H = 2.5
FENCE_PIER = A.template_mesh("lc_fence_pier", box_tris(-0.25, -0.25, -0.4, 0.25, 0.25, PIER_H) + box_tris(-0.31, -0.31, PIER_H, 0.31, 0.31, PIER_H + 0.1)
                             + [[(-0.25, -0.25, PIER_H + 0.1), (0.25, -0.25, PIER_H + 0.1), (0.0, 0.0, PIER_H + 0.32)],
                                [(0.25, -0.25, PIER_H + 0.1), (0.25, 0.25, PIER_H + 0.1), (0.0, 0.0, PIER_H + 0.32)],
                                [(0.25, 0.25, PIER_H + 0.1), (-0.25, 0.25, PIER_H + 0.1), (0.0, 0.0, PIER_H + 0.32)],
                                [(-0.25, 0.25, PIER_H + 0.1), (-0.25, -0.25, PIER_H + 0.1), (0.0, 0.0, PIER_H + 0.32)]], WHITE)
_rail = []
for k in range(24):
    x = 0.0625 + k * 0.125
    h = 1.45 + 0.4 * math.sin(math.pi * x / 3.0)
    _rail += [[(x - 0.012, 0.0, 0.0), (x + 0.012, 0.0, 0.0), (x + 0.012, 0.0, h)], [(x - 0.012, 0.0, 0.0), (x + 0.012, 0.0, h), (x - 0.012, 0.0, h)]]
    _rail += [[(x, -0.012, 0.0), (x, 0.012, 0.0), (x, 0.012, h)], [(x, -0.012, 0.0), (x, 0.012, h), (x, -0.012, h)]]
    _rail += [[(x - 0.03, 0.0, h), (x + 0.03, 0.0, h), (x, 0.0, h + 0.1)]]
_seg = 12
for k in range(_seg):                                               # the arched top rail and a straight lower rail
    x0, x1 = 3.0 * k / _seg, 3.0 * (k + 1) / _seg
    z0, z1 = 1.38 + 0.4 * math.sin(math.pi * x0 / 3.0), 1.38 + 0.4 * math.sin(math.pi * x1 / 3.0)
    _rail += [[(x0, 0.0, z0), (x1, 0.0, z1), (x1, 0.0, z1 + 0.06)], [(x0, 0.0, z0), (x1, 0.0, z1 + 0.06), (x0, 0.0, z0 + 0.06)]]
_rail += box_tris(0.0, -0.025, 0.1, 3.0, 0.025, 0.16, bottom=True) + box_tris(0.0, -0.025, 1.05, 3.0, 0.025, 1.1, bottom=True)
RAILING = A.template_mesh("lc_railing", _rail, IRON)

tree = lambda name, mat, prof, seg=7: A.template_mesh(name, lathe_tris(prof, seg), mat)
TREE_TRUNK = tree("lc_tree_trunk", TRUNK, [(0.36, -0.5), (0.3, 2.8), (0.2, 4.2)], seg=6)
TREE_CANOPY = tree("lc_tree_canopy", LEAF, [(0.0, 3.0), (3.4, 3.6), (5.2, 5.0), (5.4, 6.4), (4.0, 7.6), (1.8, 8.4), (0.0, 8.7)])
TREE_CANOPY2 = tree("lc_tree_canopy2", LEAF2, [(0.0, 3.2), (2.4, 3.6), (3.8, 5.4), (4.0, 7.2), (3.0, 8.9), (1.4, 9.9), (0.0, 10.2)])
UMB_TRUNK = tree("lc_umb_trunk", TRUNK, [(0.34, -0.5), (0.26, 4.0), (0.2, 7.0)], seg=6)
UMB_CANOPY = tree("lc_umb_canopy", LEAF, [(0.0, 6.6), (3.5, 6.9), (6.0, 7.6), (6.4, 8.3), (4.8, 9.1), (2.0, 9.6), (0.0, 9.7)], seg=9)
SHRUB = tree("lc_shrub", SHRUB_GREEN, [(0.0, 0.0), (0.9, 0.15), (1.2, 0.6), (1.0, 1.15), (0.5, 1.45), (0.0, 1.55)])
PALM_STEM = tree("lc_palm_trunk", PALM_TRUNK, [(0.26, -0.5), (0.2, 3.5), (0.17, 6.5), (0.22, 7.2)], seg=6)
_fr = []
for k in range(9):
    a = 2 * math.pi * k / 9
    ca, sa = math.cos(a), math.sin(a)
    pts = [(0.0, 7.2), (1.1, 7.8), (2.4, 7.8), (3.3, 7.2), (3.8, 6.4)]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        w0, w1 = 0.5 * (1 - r0 / 4.2) + 0.1, 0.5 * (1 - r1 / 4.2) + 0.1
        p0, p1, q = (ca * r0, sa * r0), (ca * r1, sa * r1), (-sa, ca)
        _fr += [[(p0[0] - q[0] * w0, p0[1] - q[1] * w0, z0), (p0[0] + q[0] * w0, p0[1] + q[1] * w0, z0), (p1[0] + q[0] * w1, p1[1] + q[1] * w1, z1)],
                [(p0[0] - q[0] * w0, p0[1] - q[1] * w0, z0), (p1[0] + q[0] * w1, p1[1] + q[1] * w1, z1), (p1[0] - q[0] * w1, p1[1] - q[1] * w1, z1)]]
PALM_CROWN = A.template_mesh("lc_palm_crown", _fr, FROND)


# ------------------------------------------------------------------------------------------------ placing
def F(a, b):
    return A.frame_of(a, b)


def at(fr, s, d=0.0):
    (o, t, nn) = fr
    return (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d)


def at3(fr, s, d, z):
    return (*at(fr, s, d), z)


def on_wall(fr, s, z, w, h, mesh, d=0.0):
    (o, t, nn) = fr
    x, y = at(fr, s, d)
    PLACE.append((mesh, (x, y, z), math.atan2(t[1], t[0]), (w, 1.0, h)))


def window(fr, s, z, w=1.2, h=1.6):
    on_wall(fr, s, z, w, h, WIN_GLASS)
    on_wall(fr, s, z, w, h, WIN_FRAME)


def curtain(bld, fr, s0, s1, z0, z1, d=0.06, col=1.25, row=1.8, mat=CURTAIN):
    """A glazed curtain wall on a face: the glass, vertical mullions and transoms."""
    bld.quad(at3(fr, s0, d, z0), at3(fr, s1, d, z0), at3(fr, s1, d, z1), at3(fr, s0, d, z1), mat)
    n = max(1, round((s1 - s0) / col))
    for k in range(n + 1):
        s = s0 + k * (s1 - s0) / n
        bld.obox(fr, s - 0.05, s + 0.05, d, d + 0.14, z0, z1, MULLION)
    m = max(1, round((z1 - z0) / row))
    for k in range(m + 1):
        z = z0 + k * (z1 - z0) / m
        bld.obox(fr, s0, s1, d, d + 0.1, z - 0.04, z + 0.04, MULLION)


# ------------------------------------------------------------------------------------------------ the plan
B = next(f for f in S["features"] if f["id"] == "r8448044")["rings"][0]
OUTER = [tuple(p) for p in B["outer"]]
# the main block's ring: the drum (points 4..9) and the entrance block (26..27) are built on their own
MAIN = OUTER[0:4] + OUTER[10:26] + OUTER[28:]
MAIN = A.ccw(MAIN)
COURTS = [A.ccw([tuple(p) for p in h])[::-1] for h in B["holes"]]  # clockwise: their frames face into the courts
H = 25.6                                                            # the walls' top (seven storeys of 3.6 m)
E0, E1, EV0, EV1 = 27.8, 40.7, -7.44, 9.86                          # the entrance block (u, v)
ZB = -1.2
LEVELS = 7
HORN = 3.4                                                          # how far the parapets sweep up at the notches
uvm = [UV(*p) for p in MAIN]


wall = A.Builder("ground-lccourt-walls")
top = A.Builder("ground-lccourt-top")
glz = A.Builder("ground-lccourt-glass")
wall.prism(MAIN, ZB, H, CREAM)
for c in COURTS:
    wall.prism(c, ZB, H, CREAM)
top.polygon_holes(MAIN, COURTS, H, DECK)

# the parapets: plain along the wings; at the east front's two corners the notch and its two tips stand high, and the
# pavilion faces sweep up towards them
NOTCHES = [(26.7, -40.5), (29.0, 41.3)]                            # the two on the east front (the west corners are plain)
n = len(MAIN)
notch_i = [i for i in range(n) if any(math.dist(uvm[i], q) < 0.8 for q in NOTCHES)]
hi = [False] * n
for i in notch_i:
    for j in (i - 1, i, (i + 1) % n):
        hi[j % n] = True
kind = []                                                           # "wing", "face" (a pavilion face) or "notch"
for i in range(n):
    a, b = hi[i], hi[(i + 1) % n]
    l = math.dist(MAIN[i], MAIN[(i + 1) % n])
    ua, ub = uvm[i], uvm[(i + 1) % n]
    mu, mv = (ua[0] + ub[0]) / 2, (ua[1] + ub[1]) / 2
    corner_face = l > 8.0 and (abs(mv) > 43.0 or (mu < -35.0 and abs(mv) > 20.0))      # the west pavilions' faces
    kind.append("notch" if a and b else "face" if ((a or b) and l > 8.0) or corner_face else "wing")


def pavilion_face(fr, l):
    """The glazed strip down the middle of a pavilion face, and windows either side."""
    gw = max(2.8, 0.3 * l)
    s0, s1 = l / 2 - gw / 2, l / 2 + gw / 2
    curtain(glz, fr, s0, s1, 0.8, H + 0.6)
    wall.obox(fr, s0 - 0.35, s0, 0.0, 0.25, ZB, H, TRIM)
    wall.obox(fr, s1, s1 + 0.35, 0.0, 0.25, ZB, H, TRIM)
    for s in (s0 / 2 - 0.6, (s1 + l) / 2 - 0.6):
        for k in range(LEVELS):
            window(fr, s, 1.0 + 3.6 * k)


for i in range(n):
    a, b = MAIN[i], MAIN[(i + 1) % n]
    fr, l = F(a, b)
    if l < 0.3:
        continue
    top.obox(fr, -0.35, l + 0.35, -0.05, 0.35, H - 0.45, H, TRIM, skip_bottom=False)   # the cornice
    ha, hb = hi[i], hi[(i + 1) % n]
    if not (ha or hb):
        top.obox(fr, 0.0, l, -0.3, 0.0, H, H + 1.0, CREAM, skip_bottom=False)
        if kind[i] == "face":
            pavilion_face(fr, l)
        continue
    steps = 1 if (ha and hb) else 8
    for k in range(steps):
        s0, s1 = l * k / steps, l * (k + 1) / steps
        zz = []
        for s in (s0, s1):
            f = 1.0 if (ha and hb) else (s / l if hb else 1 - s / l)
            zz.append(H + 1.0 + HORN * f ** 2.2)
        p = [at3(fr, s0, 0.0, H), at3(fr, s1, 0.0, H), at3(fr, s1, 0.0, zz[1]), at3(fr, s0, 0.0, zz[0])]
        q = [at3(fr, s0, -0.3, H), at3(fr, s1, -0.3, H), at3(fr, s1, -0.3, zz[1]), at3(fr, s0, -0.3, zz[0])]
        top.face(p, CREAM)
        top.face(q[::-1], CREAM)
        top.face([p[3], p[2], q[2], q[3]], TRIM)
    if (ha and hb) or not (ha or hb):
        continue
    # the end of a sweep: close the tall end against the next parapet
    s_hi = l if hb else 0.0
    top.face([at3(fr, s_hi, 0.0, H + 1.0), at3(fr, s_hi, -0.3, H + 1.0), at3(fr, s_hi, -0.3, H + 1.0 + HORN), at3(fr, s_hi, 0.0, H + 1.0 + HORN)], CREAM)
    if kind[i] == "face":
        pavilion_face(fr, l)
print("notches", notch_i, "kinds", {k: kind.count(k) for k in set(kind)})

# windows on the wings: pairs in bays of about 4.2 m between pilasters
EAST_GLASS = []                                                     # the east wing's curtain walls either side of the entrance


def bays(fr, l, z_levels, pil=True, skip=None):
    nb = max(1, round(l / 4.2))
    bw = l / nb
    for k in range(nb):
        c = (k + 0.5) * bw
        if skip and skip(c):
            continue
        for z in z_levels:
            window(fr, c - 1.35, z)
            window(fr, c + 0.15, z)
    if pil:
        for k in range(1, nb):
            wall.obox(fr, k * bw - 0.25, k * bw + 0.25, 0.0, 0.14, 0.4, H - 0.45, TRIM)


levels = [1.0 + 3.6 * k for k in range(LEVELS)]
for i in range(n):
    a, b = MAIN[i], MAIN[(i + 1) % n]
    fr, l = F(a, b)
    if kind[i] == "face" or l < 2.5:
        continue
    ma, mb = UV(*a), UV(*b)
    mv = (ma[1] + mb[1]) / 2
    if ma[0] > 27.0 and mb[0] > 27.0 and EV0 - 0.5 < mv < EV1 + 0.5:
        continue                                                    # behind the entrance block
    if ma[0] < -29.5 and mb[0] < -29.5 and -12.0 < mv < 13.0:
        bays(fr, l, levels[6:], pil=False)                          # over the drum
        continue
    if min(ma[0], mb[0]) > 27.0 and abs(ma[0] - mb[0]) < 1.0 and l > 15:
        # the east wing either side of the entrance: glass curtain walls over five floors, windows above
        curtain(glz, fr, 1.2, l - 1.2, 0.8, 18.8, col=1.5)
        bays(fr, l, levels[5:], pil=False)
        continue
    bays(fr, l, levels)
for c in COURTS:
    for i in range(len(c)):
        a, b = c[i], c[(i + 1) % len(c)]
        fr, l = F(a, b)
        if l > 2.5:
            bays(fr, l, levels, pil=l > 8)

# ------------------------------------------------------------------------------------------------ the roofs
roofs = A.Builder("ground-lccourt-roofs")
PITCH = math.tan(math.radians(18))


def urect(u0, u1, v0, v1):
    return [XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)]


for (u0, u1, v0, v1) in ((-29.6, -18.4, 13.6, 41.8), (-29.6, -18.4, -39.8, -12.6), (12.9, 27.2, -39.8, 41.8), (-29.6, 27.2, 33.6, 41.8),
                         (-29.6, 27.2, -39.8, -23.6), (-9.4, 27.2, -3.0, 12.0)):
    roofs.hip_roof(urect(u0, u1, v0, v1), H + 0.05, PITCH * min(u1 - u0, v1 - v0) / 2, 0.0, ROOF)
# the skylit hall behind the drum: a glazed ridge on steel ribs
SK = (-17.6, -9.4, -3.2, 12.2)
ridge = H + 2.6
for side in (-1, 1):
    vm = (SK[2] + SK[3]) / 2
    ve = SK[2] if side < 0 else SK[3]
    glz.face([(*XY(SK[0], ve), H + 0.1), (*XY(SK[1], ve), H + 0.1), (*XY(SK[1], vm), ridge), (*XY(SK[0], vm), ridge)], CURTAIN)
for k in range(9):
    u = SK[0] + k * (SK[1] - SK[0]) / 8
    for side in (-1, 1):
        ve = SK[2] if side < 0 else SK[3]
        vm = (SK[2] + SK[3]) / 2
        p0, p1 = XY(u, ve), XY(u, vm)
        glz.quad((*p0, H + 0.12), (*p1, ridge + 0.02), (*p1, ridge + 0.14), (*p0, H + 0.24), MULLION)
for v in (SK[2], SK[3]):
    glz.face([(*XY(SK[0], v), H), (*XY(SK[1], v), H), (*XY(SK[1], (SK[2] + SK[3]) / 2), H + 0.1), (*XY(SK[0], (SK[2] + SK[3]) / 2), H + 0.1)], DECK)
# plant on the flat roofs: tanks and condensers
for (u, v) in ((-24.0, 28.0), (-24.0, -30.0), (20.0, 30.0), (20.0, -30.0)):
    x, y = XY(u, v)
    roofs.box(x - 1.4, y - 1.4, H, x + 1.4, y + 1.4, H + 1.6, DARK)

# ------------------------------------------------------------------------------------------------ the drum
DH = 19.0
C = (-23.6, 0.45)
R = 14.6
a0, a1 = math.radians(116.7), math.radians(243.3)
segs = 14
arc = [(C[0] + R * math.cos(a0 + (a1 - a0) * k / segs), C[1] + R * math.sin(a0 + (a1 - a0) * k / segs)) for k in range(segs + 1)]
drum_ring = A.ccw([XY(*p) for p in arc])
drum = A.Builder("ground-lccourt-drum")
for k in range(segs):
    a, b = XY(*arc[k]), XY(*arc[k + 1])
    fr, l = F(a, b)                                                 # counter-clockwise round the drum: outward to the right
    drum.obox(fr, 0.0, l, -0.4, 0.0, ZB, DH, BEIGE)
    for j in range(5):                                              # a glass band on every floor
        z0 = 1.0 + 3.6 * j
        drum.quad(at3(fr, 0.0, 0.03, z0), at3(fr, l, 0.03, z0), at3(fr, l, 0.03, z0 + 1.9), at3(fr, 0.0, 0.03, z0 + 1.9), GLASS)
        drum.obox(fr, 0.0, l, 0.0, 0.18, z0 - 0.12, z0, TRIM)
        drum.obox(fr, 0.0, l, 0.0, 0.12, z0 + 1.9, z0 + 2.0, TRIM)
    drum.obox(fr, -0.06, 0.12, 0.0, 0.2, ZB, DH, TRIM)              # a fin at every facet
    drum.obox(fr, -0.1, l + 0.1, -0.1, 0.4, DH - 0.4, DH, TRIM, skip_bottom=False)
    drum.obox(fr, 0.0, l, -0.3, 0.0, DH, DH + 1.0, BEIGE, skip_bottom=False)
drum.polygon(drum_ring, DH, DECK)
drum.done()

# ------------------------------------------------------------------------------------------------ the entrance on the east
ent = A.Builder("ground-lccourt-entrance")
PW = 2.6                                                            # the portal's piers
ZT = 30.0                                                           # the lintel's top at the sides
EVC = (EV0 + EV1) / 2


def ubox(bld, u0, u1, v0, v1, z0, z1, mat, skip_bottom=True):
    ring = urect(u0, u1, v0, v1)
    fr = F(ring[0], ring[1])[0]
    bld.obox((ring[0], fr[1], (-fr[1][1], fr[1][0])), 0.0, u1 - u0, 0.0, v1 - v0, z0, z1, mat, skip_bottom=skip_bottom)


for v0, v1 in ((EV0, EV0 + PW), (EV1 - PW, EV1)):
    ubox(ent, E0, E1, v0, v1, ZB, ZT, CREAM)
# the lintel, deep and arched on top, carried forward over the columns
ubox(ent, E0 + 2.0, E1 + 1.6, EV0, EV1, 24.4, ZT, CREAM, skip_bottom=False)
segs = 10
for k in range(segs):
    va, vb = EV0 + (EV1 - EV0) * k / segs, EV0 + (EV1 - EV0) * (k + 1) / segs
    za = ZT + 1.3 * math.sin(math.pi * k / segs)
    zb = ZT + 1.3 * math.sin(math.pi * (k + 1) / segs)
    pa, pb = XY(E1 + 1.6, va), XY(E1 + 1.6, vb)
    qa, qb = XY(E0, va), XY(E0, vb)
    ent.face([(*pa, ZT), (*pb, ZT), (*pb, zb), (*pa, za)], CREAM)
    ent.face([(*qa, ZT), (*qa, za), (*qb, zb), (*qb, ZT)], CREAM)
    ent.face([(*pa, za), (*pb, zb), (*qb, zb), (*qa, za)], TRIM)
for v in (EV0, EV1):
    ent.face([(*XY(E0, v), ZT), (*XY(E1 + 1.6, v), ZT), (*XY(E1 + 1.6, v), ZT + 0.01), (*XY(E0, v), ZT + 0.01)], CREAM)
# the arms on the lintel's face
fr_front = F(XY(E1 + 1.6, EV0), XY(E1 + 1.6, EV1))[0]


def coat_of_arms(bld, fr, s, z, d, size=1.0):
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
    for side in (-1, 1):
        u = side * 0.78
        bld.face([P(u - 0.12, -0.75, 0.08), P(u + 0.12, -0.75, 0.08), P(u + 0.16, 0.45, 0.08), P(u, 0.75, 0.08), P(u - 0.16, 0.45, 0.08)], GOLD)
        bld.face([P(u, 0.45, 0.09), P(u + side * 0.3, 0.2, 0.09), P(u + side * 0.05, 0.05, 0.09)], GOLD)
    star = A.star_points(0.0, 0.92, 0.17, 0.07)
    for k in range(10):
        bld.face([P(0.0, 0.92, 0.1), P(*star[k], 0.1), P(*star[(k + 1) % 10], 0.1)], BLACK)


coat_of_arms(ent, fr_front, EVC - EV0, 27.6, 0.02, size=1.5)
# the atrium's glass between the piers, set back; the canopy over the doors; the doors; the steps
fr_atr = F(XY(E0 + 2.0, EV0 + PW), XY(E0 + 2.0, EV1 - PW))[0]
curtain(glz, fr_atr, 0.0, EV1 - EV0 - 2 * PW, 0.2, 24.4, col=1.5, row=2.4)
ubox(ent, E0 + 2.0, E1 + 2.4, EV0 + PW, EV1 - PW, 5.4, 6.0, TRIM, skip_bottom=False)
ent.face([(*XY(E0, EV0 + PW), 0.0), (*XY(E0, EV1 - PW), 0.0), (*XY(E0 + 2.0, EV1 - PW), 0.0), (*XY(E0 + 2.0, EV0 + PW), 0.0)], DECK)
for k in range(4):
    ubox(ent, E1 - 0.4, E1 + 2.6 - 0.6 * k, EV0 + PW - 0.4, EV1 - PW + 0.4, ZB if k == 0 else 0.0, 0.15 * (k + 1), DECK)
# the slender golden columns rising to the lintel, two before each pier
for v in (EV0 + 0.65, EV0 + 1.95, EV1 - 1.95, EV1 - 0.65):
    x, y = XY(E1 + 0.9, v)
    PLACE.append((COLUMN, (x, y, 0.0), 0.0, (1.0, 1.0, 24.4 / 24.0)))
# the piers' outer faces and the lintel's sides carry windows on the wings' floors
for v, sgn in ((EV0, -1), (EV1, 1)):
    fr_s = F(XY(E0, v), XY(E1, v))[0] if sgn < 0 else F(XY(E1, v), XY(E0, v))[0]
    for k in range(1, LEVELS):
        window(fr_s, 4.0, 1.0 + 3.6 * k)
        window(fr_s, 7.6, 1.0 + 3.6 * k)
ent.done()
wall.done()
top.done()
roofs.done()
glz.done()

# ------------------------------------------------------------------------------------------------ the courts inside
crt = A.Builder("ground-lccourt-courts")
for c in COURTS:
    ring = A.ccw(c)
    crt.polygon(ring, 0.12, PAVE)
    us = [UV(*p)[0] for p in ring]
    vs = [UV(*p)[1] for p in ring]
    cu, cv = (min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2
    for du, dv in ((-6.0, -3.0), (6.0, 3.0), (-6.0, 3.0), (6.0, -3.0)):
        x, y = XY(cu + du, cv + dv)
        crt.box(x - 1.3, y - 1.3, 0.0, x + 1.3, y + 1.3, 0.55, TRIM)
        crt.box(x - 1.15, y - 1.15, 0.55, x + 1.15, y + 1.15, 0.6, SOIL)
        PLACE.append((SHRUB, (x, y, 0.6), random.uniform(0, 6.28), (0.8, 0.8, 0.8)))
    for du in (-2.0, 2.0):
        x, y = XY(cu + du, cv)
        PLACE.append((PALM_STEM, (x, y, 0.1), random.uniform(0, 6.28), (0.9, 0.9, 0.9)))
        PLACE.append((PALM_CROWN, (x, y, 0.1), random.uniform(0, 6.28), (0.9, 0.9, 0.9)))
crt.done()

# ------------------------------------------------------------------------------------------------ the annex and the gatehouse
ann = A.Builder("ground-lcannex")
ring = A.ccw(A.outline(S, "w888719649"))
ann.prism(ring, ZB, 5.8, CREAM)
ann.prism(A.offset_ring(ring, 0.6), 5.8, 6.3, TRIM, top_mat=DECK)
for i in range(4):
    a, b = ring[i], ring[(i + 1) % 4]
    fr, l = F(a, b)
    nsc = 3 if l > 12 else 2
    w = (l - 1.2 * (nsc + 1)) / nsc
    for k in range(nsc):
        s0 = 1.2 + k * (w + 1.2)
        ann.quad(at3(fr, s0, 0.01, 1.2), at3(fr, s0 + w, 0.01, 1.2), at3(fr, s0 + w, 0.01, 4.8), at3(fr, s0, 0.01, 4.8), DARK)
        cols, rows = max(1, round(w / 0.4)), 9
        for cc in range(cols):
            for rr in range(rows):
                on_wall(fr, s0 + cc * w / cols, 1.2 + rr * 0.4, w / cols, 0.4, SCREEN_BLOCK)
ann.done()
gh = A.Builder("ground-lcgate")
gring = A.ccw(A.outline(S, "w888719650"))
gh.prism(gring, ZB, 3.2, WHITE)
gc = (sum(p[0] for p in gring) / len(gring), sum(p[1] for p in gring) / len(gring))
fr_g = F(gring[0], gring[1])[0]
# the canopy over the gate lane, on four square columns
cx0, cy0 = gc[0] + 4.0, gc[1]
for dx in (-3.6, 3.6):
    for dy in (-4.2, 4.2):
        gh.box(cx0 + dx - 0.25, cy0 + dy - 0.25, ZB, cx0 + dx + 0.25, cy0 + dy + 0.25, 4.3, WHITE)
gh.box(cx0 - 4.6, cy0 - 5.2, 4.3, cx0 + 4.6, cy0 + 5.2, 5.0, WHITE, skip_bottom=False)
gh.box(gc[0] - 3.6, gc[1] - 5.0, 3.2, gc[0] + 3.6, gc[1] + 5.0, 3.6, TRIM, skip_bottom=False)
for i in range(len(gring)):
    fr, l = F(gring[i], gring[(i + 1) % len(gring)])
    if l > 3:
        window(fr, l / 2 - 0.6, 1.0, 1.2, 1.3)
gh.done()

# ------------------------------------------------------------------------------------------------ the fence
HIGH = [(-44.0, -91.8), (-38.0, -90.0), (0.0, -81.0), (14.0, -79.0), (45.0, -70.0), (82.0, -62.0)]
LIB = [(99.0, -43.0), (84.0, 28.0), (71.0, 78.0)]


def offset_line(pts, d):
    """The polyline moved d metres to its left."""
    out = []
    for i, p in enumerate(pts):
        a = pts[max(0, i - 1)]
        b = pts[min(len(pts) - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        out.append((p[0] - dy / l * d, p[1] + dx / l * d))
    return out


SOUTH_F = offset_line(HIGH, 12.0)
EAST_F = offset_line(LIB, 9.5)
# join them at the corner by the junction
corner = (EAST_F[0][0] - 2.0, SOUTH_F[-1][1] + 2.0)
FENCE = SOUTH_F[:-1] + [corner] + EAST_F
GATES = [((-37.0, -77.6), 7.0), ((76.6, 12.4), 8.5)]
fw = A.Builder("drape_lc_fence")
for a, c in zip(FENCE, FENCE[1:]):
    fr, l = F(a, c)
    cuts = []
    for g, w in GATES:
        s = (g[0] - fr[0][0]) * fr[1][0] + (g[1] - fr[0][1]) * fr[1][1]
        off = abs((g[0] - fr[0][0]) * fr[2][0] + (g[1] - fr[0][1]) * fr[2][1])
        if off < 4.0 and 0 < s < l:
            cuts.append((s - w / 2, s + w / 2))
    spans, s0 = [], 0.0
    for g0, g1 in sorted(cuts):
        if g0 > s0:
            spans.append((s0, g0))
        s0 = max(s0, g1)
    if s0 < l:
        spans.append((s0, l))
    for s0, s1 in spans:
        if s1 - s0 < 0.6:
            continue
        nb = max(1, round((s1 - s0) / 3.4))
        bay = (s1 - s0) / nb
        for k in range(nb):
            fw.obox(fr, s0 + k * bay, s0 + (k + 1) * bay, -0.2, 0.2, -0.5, 0.45, WHITE)
            x, y = at(fr, s0 + k * bay)
            PLACE.append((FENCE_PIER, (x, y, 0.0), math.atan2(fr[1][1], fr[1][0]), (1.0, 1.0, 1.0)))
            x, y = at(fr, s0 + k * bay + 0.27)
            PLACE.append((RAILING, (x, y, 0.45), math.atan2(fr[1][1], fr[1][0]), ((bay - 0.54) / 3.0, 1.0, 1.0)))
        x, y = at(fr, s1)
        PLACE.append((FENCE_PIER, (x, y, 0.0), math.atan2(fr[1][1], fr[1][0]), (1.0, 1.0, 1.0)))
    for g0, g1 in cuts:
        for s in (g0, g1):
            if 0 <= s <= l:
                fw.obox(fr, s - 0.4, s + 0.4, -0.4, 0.4, -0.5, 3.0, WHITE)
                fw.obox(fr, s - 0.48, s + 0.48, -0.48, 0.48, 3.0, 3.15, WHITE, skip_bottom=False)
fw.done()
# the guard house inside the south-west gate (Street View: a white box under a flat roof)
gw2 = A.Builder("ground-lcguard")
gx, gy = -44.5, -73.5
gw2.box(gx - 2.2, gy - 1.8, ZB, gx + 2.2, gy + 1.8, 3.2, WHITE)
gw2.box(gx - 2.7, gy - 2.3, 3.2, gx + 2.7, gy + 2.3, 3.6, TRIM, skip_bottom=False)
gfr = F((gx - 2.2, gy - 1.8), (gx + 2.2, gy - 1.8))[0]
gw2.done()
window(gfr, 0.6, 1.1, 1.4, 1.2)
window(gfr, 2.4, 1.1, 1.4, 1.2)
# the car park's blue shades along the west drive
sh = A.Builder("drape_lc_shades")
SHADES = [(-57.0, 46.0), (-58.0, 30.0), (-55.5, 12.0), (-50.5, -3.0), (-44.0, -18.0), (-38.0, -40.0), (-33.0, -58.0)]
for a, c in zip(SHADES, SHADES[1:]):
    fr, l = F(a, c)
    nb = max(1, round(l / 5.0))
    for k in range(nb + 1):
        s = k * l / nb
        for d in (-2.0,):
            x, y = at(fr, s, d)
            sh.box(x - 0.08, y - 0.08, -0.3, x + 0.08, y + 0.08, 2.6, STEEL)
    for k in range(nb):
        s0, s1 = k * l / nb, (k + 1) * l / nb
        sh.quad(at3(fr, s0, -2.2, 2.75), at3(fr, s1, -2.2, 2.75), at3(fr, s1, 2.8, 2.35), at3(fr, s0, 2.8, 2.35), SHADE_BLUE)
        sh.obox(fr, s0, s1, -2.0, 2.4, 2.5, 2.6, STEEL)
sh.done()

# ------------------------------------------------------------------------------------------------ the trees
for k, (a, c) in enumerate(zip(SOUTH_F, SOUTH_F[1:])):
    fr, l = F(a, c)
    for j in range(int(l / 9.0)):
        x, y = at(fr, 4.5 + j * 9.0, -2.5)
        sc = random.uniform(0.85, 1.1)
        PLACE.append((PALM_STEM, (x, y, 0.0), random.uniform(0, 6.28), (sc, sc, sc)))
        PLACE.append((PALM_CROWN, (x, y, 0.0), random.uniform(0, 6.28), (sc, sc, sc)))
for x, y in ((88.0, -22.0), (85.0, -4.0), (83.0, 22.0), (79.0, 44.0)):           # the acacias on the Liberia Avenue verge
    sc = random.uniform(0.95, 1.15)
    rot = random.uniform(0, 2 * math.pi)
    PLACE.append((UMB_TRUNK, (x, y, 0.0), rot, (sc, sc, sc)))
    PLACE.append((UMB_CANOPY, (x, y, 0.0), rot, (sc, sc, sc)))
for x, y in ((7.04, 78.06), (-66.0, 60.0), (-70.0, 20.0)):
    sc = random.uniform(0.9, 1.25)
    rot = random.uniform(0, 2 * math.pi)
    PLACE.append((TREE_TRUNK, (x, y, 0.0), rot, (sc, sc, sc)))
    PLACE.append((random.choice((TREE_CANOPY, TREE_CANOPY2)), (x, y, 0.0), rot, (sc, sc, sc)))
# the trees, palms and shrubs are the game's own vegetation now (Kobina, 12 Oct 2026): their places go to the pipeline
PLACE, PLANTS = A.take_plants(PLACE, {TREE_TRUNK.name: ("tree", 1.05), UMB_TRUNK.name: ("elm", 0.72), PALM_STEM.name: ("palm", 0.64), SHRUB.name: ("shrub", 0.2)},
                              (TREE_CANOPY.name, TREE_CANOPY2.name, UMB_CANOPY.name, PALM_CROWN.name))
A.write_plants("law-courts", S, PLANTS)
print(len(PLACE), "instances")
A.instances("perch_lc", PLACE)
A.export("law-courts", gpu_instances=True)
