"""Accra STEM Academy, East Legon (off Boundary Road; opened 2024): the classroom building and the laboratory block.

References (looked at only; docs/hero/east-legon/notes.md): Kobina's photos (10 Oct 2026): the A-frame entrance block
and the long yellow front from the road, the courtyard, the laboratory block's stair end with its portholes, its louvred
long sides and orange piers, the white slanted frames at the wing ends, and a satellite crop; Ghana's Presidency photo
of the yellow wing with its slanted frames. The architect's model and render show an earlier design and are not used.
OSM (blender/sites/stem-academy.json): the classroom building (way/1492579168, an L with a chamfered corner and a notch
between the two end blocks) and the laboratory block (way/1492579169, "Asa Auditorium").

- The classroom building:
  - four storeys, two double-loaded wings meeting at the north-west corner, each under dark sheet roofs behind a white
    parapet with a skylight strip over its middle;
  - white walls with broad lemon-yellow pilasters, each window in a deep white box;
  - glazed stair towers of dark glass in the road front and the courtyard front;
  - at the south end of the west wing, two end blocks, each with a white frame on slanted legs round stacked
    balconies with black railings over a yellow back wall.
- The corner block on the road: yellow walls with big black-framed windows, a deep orange band round its top, an open
  loggia at the corner, and the orange "A" over the glazed entrance.
- The laboratory block:
  - three storeys of white under a broad low hipped roof of dark sheet;
  - a grey pier at the courtyard corner;
  - on the courtyard end, the stair projects in orange bands with black railings, and the white wall is pierced by
    round windows with deep orange rims;
  - on the long sides, a first-floor gallery behind black vertical louvre screens over an arcade with orange walls and
    black V struts, tall glazed strips framed in orange, and orange A-shaped piers on the side facing the classrooms.
- The fence of white piers and black bars round the laboratory block, the gravel and the red-earth courtyard, the flag.
Windows, window boxes, louvres, railings and fence bars are instances (EXT_mesh_gpu_instancing) under perch_st.
"""
import math
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("stem-academy")

WHITE = A.op("render", "#f3f2ee", rough=0.7, wear=0.25)
YELLOW = A.op("render", "#f1d957", rough=0.7, wear=0.25)
ORANGE = A.op("render", "#f07b20", rough=0.6, wear=0.2)
GREYFIN = A.op("render", "#c6c9cc", rough=0.7, wear=0.2)
BLACK = A.op("metal", "#1c1d1f", rough=0.5, metal=0.5)
DARK = A.op("concrete", "#26292c", rough=0.95)
GLASS = A.gl("#252c31", 0.45)
ROOF = A.op("ribbed", "#2f3742", rough=0.6, metal=0.4, wear=0.3)
SKY = A.op("ribbed", "#a7aeb3", rough=0.5, metal=0.5, wear=0.3)
DECK = A.op("concrete", "#c7c1b5", rough=0.9, wear=0.4)
SOFFIT = A.op("render", "#9fa3a6", rough=0.8)
GRAVEL = A.op("concrete", "#9c9a95", rough=0.95, wear=0.5)
EARTH = A.op("render", "#c07a4c", rough=0.95, wear=0.4)
STEEL = A.op("metal", "#d0d2d4", rough=0.4, metal=0.8)
FLAG_R, FLAG_Y, FLAG_G = (A.op("render", c, rough=0.8) for c in ("#ce1126", "#fcd116", "#006b3f"))
FLAG_K = A.op("render", "#111111", rough=0.8)

PLACE = []
ZB = -4.5                                  # walls run this far below the floors: the site falls 3 m from the road
# The ground data falls about 3 m from the road front to the courtyard and the laboratory block (the real site is
# graded: the photos show the road front at full height, and a ramp down from the courtyard to the laboratory
# block). Each block stands on the mean ground under it (a mid* ground group) and is then lifted: the classroom
# building to the road's level, the laboratory block a little.
LIFT_MAIN, LIFT_LAB = 1.3, 0.5


# ------------------------------------------------------------------------------------------------ templates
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


def quad_tris(quads):
    tris = []
    for x0, x1, z0, z1, y in quads:
        a, b, c, d = (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)
        tris += [[a, b, c], [a, c, d]]
    return tris


# unit frame: x along the wall, z up, outwards -y
_fb = 0.05
WIN_GLASS = A.template_mesh("st_window_glass", quad_tris([(0, 1, 0, 1, -0.012)]), GLASS)
WIN_FRAME = A.template_mesh("st_window_frame", quad_tris([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.62, 0.62 + _fb, -0.03)]), BLACK)
BIG_FRAME = A.template_mesh("st_bigwin_frame", quad_tris([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.5 - _fb / 2, 0.5 + _fb / 2, -0.03)]), BLACK)
# the deep white box round each classroom window (unit: the window 1 x 1, the box 0.35 deep)
_bw = 0.14
HOOD = A.template_mesh("st_window_box", box_tris(-_bw, -0.35, 1.0, 1 + _bw, 0.0, 1.0 + _bw, bottom=True)
                       + box_tris(-_bw, -0.35, -_bw, 1 + _bw, 0.0, 0.0, bottom=True)
                       + box_tris(-_bw, -0.35, 0.0, 0.0, 0.0, 1.0) + box_tris(1.0, -0.35, 0.0, 1 + _bw, 0.0, 1.0), WHITE)
# a vertical louvre blade (unit height), a railing panel 3 m long, 1.1 m high (scaled), a fence bar panel
BLADE = A.template_mesh("st_louvre_blade", box_tris(-0.06, -0.14, 0.0, 0.06, 0.14, 1.0), BLACK)
_r = []
for k in range(25):
    x = 0.06 + k * 0.12
    _r += box_tris(x - 0.012, -0.012, 0.0, x + 0.012, 0.012, 1.0)
_r += box_tris(0.0, -0.03, 0.96, 3.0, 0.03, 1.02, bottom=True) + box_tris(0.0, -0.02, 0.06, 3.0, 0.02, 0.1, bottom=True)
RAIL = A.template_mesh("st_railing", _r, BLACK)
_f = []
for k in range(24):
    x = 0.07 + k * 0.125
    _f += box_tris(x - 0.02, -0.02, 0.0, x + 0.02, 0.02, 1.0)
_f += box_tris(0.0, -0.03, 0.97, 3.0, 0.03, 1.0, bottom=True)
FENCE_BARS = A.template_mesh("st_fence_bars", _f, BLACK)


def on_wall(fr, s, z, w, h, mesh, d=0.0, depth=1.0):
    (o, t, nn) = fr
    PLACE.append((mesh, (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z), math.atan2(t[1], t[0]), (w, depth, h)))


def window(fr, s, z, w, h, hood=True, big=False):
    on_wall(fr, s, z, w, h, WIN_GLASS)
    on_wall(fr, s, z, w, h, BIG_FRAME if big else WIN_FRAME)
    if hood:
        on_wall(fr, s, z, w, h, HOOD)


def P3(fr, s, d, z):
    (o, t, nn) = fr
    return (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)


def curtain(bld, fr, s0, s1, z0, z1, d=0.12, col=1.1, row=1.2, frame=BLACK, border=None):
    """A glazed strip: glass, a mullion grid, and optionally a coloured border round it."""
    bld.quad(P3(fr, s0, d, z0), P3(fr, s1, d, z0), P3(fr, s1, d, z1), P3(fr, s0, d, z1), GLASS)
    n = max(1, round((s1 - s0) / col))
    for k in range(n + 1):
        s = s0 + k * (s1 - s0) / n
        bld.obox(fr, s - 0.04, s + 0.04, d, d + 0.1, z0, z1, frame)
    m = max(1, round((z1 - z0) / row))
    for k in range(m + 1):
        z = z0 + k * (z1 - z0) / m
        bld.obox(fr, s0, s1, d, d + 0.08, z - 0.035, z + 0.035, frame)
    if border is not None:
        bw = 0.45
        for a0, a1 in ((s0 - bw, s0), (s1, s1 + bw)):
            bld.obox(fr, a0, a1, 0.0, 0.35, z0 - bw, z1 + bw, border)
        bld.obox(fr, s0, s1, 0.0, 0.35, z1, z1 + bw, border, skip_bottom=False)
        bld.obox(fr, s0, s1, 0.0, 0.35, z0 - bw, z0, border)


def leg(bld, fr, s_bottom, s_top, d, z0, z1, w, mat, dd=None):
    """A slanted column: a square section w wide sliding from s_bottom at z0 to s_top at z1 (d out from the face)."""
    dd = w if dd is None else dd
    sq = lambda s, z: [P3(fr, s - w / 2, d - dd / 2, z), P3(fr, s + w / 2, d - dd / 2, z), P3(fr, s + w / 2, d + dd / 2, z), P3(fr, s - w / 2, d + dd / 2, z)]
    a, b = sq(s_bottom, z0), sq(s_top, z1)
    # keep the winding outward whichever way the frame turns
    (o, t, nn) = fr
    if (t[0] * nn[1] - t[1] * nn[0]) > 0:
        a, b = a[::-1], b[::-1]
    bld.loft([a, b], mat)
    bld.face(b, mat)


# ------------------------------------------------------------------------------------------------ the classroom building
ring = A.ccw(A.outline(S, "w1492579168"))
H = 14.9                                   # the walls' top; the parapet stands over it to 16.0
FLOORS = (0.0, 4.0, 7.6, 11.2)
mb = A.Builder("ground-midstemmain-walls")
mr = A.Builder("ground-midstemmain-roof")
mb.prism(ring, ZB, H, WHITE)
n = len(ring)
for i in range(n):                          # the parapet and its coping
    fr, l = A.frame_of(ring[i], ring[(i + 1) % n])
    mr.obox(fr, -0.05, l + 0.05, -0.3, 0.05, H, 16.0, WHITE)
    mr.obox(fr, -0.1, l + 0.1, -0.35, 0.1, 16.0, 16.12, DECK, skip_bottom=False)
mr.polygon(A.offset_ring(ring, -0.3), H + 0.15, ROOF)


def edge_of(a, b, tol=1.0):
    """The frame and length of the outline edge from near a to near b."""
    for i in range(n):
        p, q = ring[i], ring[(i + 1) % n]
        if math.dist(p, a) < tol and math.dist(q, b) < tol:
            return A.frame_of(p, q)
    raise KeyError((a, b))


def classroom_face(fr, l, glazed=(), s_from=0.0, s_to=None):
    """White wall between broad yellow pilasters, each window in a deep white box; `glazed`: (s0, s1) stair towers."""
    s_to = l if s_to is None else s_to
    span = s_to - s_from
    nb = max(1, round(span / 4.2))
    bw = span / nb
    for k in range(nb + 1):
        s = s_from + k * bw
        a0, a1 = max(s_from, s - 0.7), min(s_to, s + 0.7)
        if any(g0 - 0.5 < s < g1 + 0.5 for g0, g1 in glazed):
            continue
        mb.obox(fr, a0, a1, 0.0, 0.45, ZB, H, YELLOW)
    for k in range(nb):
        c = s_from + (k + 0.5) * bw
        if any(g0 - 1.0 < c < g1 + 1.0 for g0, g1 in glazed):
            continue
        for f, z in enumerate(FLOORS):
            window(fr, c - 1.1, z + 1.0, 2.2, 1.7 if f else 1.9)
    for g0, g1 in glazed:
        curtain(mb, fr, g0, g1, 0.3, H - 0.3, border=None)
        mb.obox(fr, g0 - 0.3, g0, 0.0, 0.3, ZB, H, DARK)
        mb.obox(fr, g1, g1 + 0.3, 0.0, 0.3, ZB, H, DARK)


# the road front of the west wing, with its glazed stair in the middle
fr, l = edge_of((-29.9, -7.4), (-14.2, -49.9))
classroom_face(fr, l, glazed=((21.0, 25.0),))
# the courtyard fronts: the west wing's and the north wing's (its glazed stair by the bridge over the middle)
fr, l = edge_of((7.9, -42.5), (-7.3, -0.7))
classroom_face(fr, l)
fr, l = edge_of((-7.3, -0.7), (46.8, 8.3))
classroom_face(fr, l, glazed=((30.0, 34.5),))
fr, l = edge_of((46.8, 8.3), (42.9, 32.2))
classroom_face(fr, l)
# the north front: classrooms east of the corner block
fr, l = edge_of((42.9, 32.2), (-30.8, 18.9))
classroom_face(fr, l, s_to=l - 20.5)
FR_NORTH, L_NORTH = fr, l
# the notch's walls: plain, a window per floor
for a, b in (((-5.2, -47.0), (-7.5, -39.7)), ((-7.5, -39.7), (-3.4, -38.4)), ((-3.4, -38.4), (-1.0, -45.6))):
    fr, l = edge_of(a, b)
    if l > 5:
        for z in FLOORS:
            window(fr, l / 2 - 0.8, z + 1.0, 1.6, 1.6)


def end_frame(fr, l):
    """An end block: a white frame on two slanted legs round stacked balconies over a yellow back wall."""
    mb.quad(P3(fr, 0.3, 0.02, 0.0), P3(fr, l - 0.3, 0.02, 0.0), P3(fr, l - 0.3, 0.02, H), P3(fr, 0.3, 0.02, H), YELLOW)
    TOP0 = 12.9
    mb.obox(fr, -0.3, l + 0.3, 0.0, 2.6, TOP0, 16.0, WHITE, skip_bottom=False)            # the deep white box on top
    for sb in (0.5, l - 2.1):                                                           # the legs, leaning together
        leg(mb, fr, sb, sb + 1.6, 2.2, ZB, TOP0, 0.75, WHITE)
    for z in FLOORS[1:]:                                                                # the balconies
        mb.obox(fr, 1.0, l - 1.0, 0.0, 1.9, z - 0.3, z, WHITE, skip_bottom=False)
        on_wall(fr, 1.0, z, (l - 2.0) / 3.0, 1.1, RAIL, 1.85)
        window(fr, 1.6, z + 0.2, 1.1, 2.3, hood=False)                                  # a door and a window behind
        window(fr, l / 2, z + 0.9, 2.0, 1.5, hood=False)
    window(fr, l / 2 - 1.2, 0.0, 2.4, 2.8, hood=False, big=True)                        # the glazed doors below
    for s in (1.2, l - 1.2):                                                            # white columns at the ground floor
        mb.obox(fr, s - 0.25, s + 0.25, 1.6, 2.1, ZB, FLOORS[1] - 0.3, WHITE)


end_frame(*edge_of((-14.2, -49.9), (-5.2, -47.0)))
end_frame(*edge_of((-1.0, -45.6), (7.9, -42.5)))

# ------------------------------------------------------------------------------------------------ the corner block
AH = 16.0
fr0, l0 = edge_of((-35.0, 10.2), (-28.8, -7.0))          # its road front (north end at s = 0)
frc, lc = edge_of((-30.8, 18.9), (-35.0, 10.2))          # the chamfer
# yellow walls over the white: the road front, the chamfer and the corner block's stretch of the north front
PORTAL = 9.4
for fr, s0, s1 in ((fr0, PORTAL, l0), (frc, 0.0, lc), (FR_NORTH, L_NORTH - 20.5, L_NORTH)):
    mb.quad(P3(fr, s0, 0.02, 0.0), P3(fr, s1, 0.02, 0.0), P3(fr, s1, 0.02, H), P3(fr, s0, 0.02, H), YELLOW)
for fr, s0, s1 in ((fr0, 0.0, l0), (frc, 0.0, lc), (FR_NORTH, L_NORTH - 20.5, L_NORTH)):
    mb.obox(fr, s0 - 0.05, s1 + 0.05, -0.05, 0.85, 12.6, AH, ORANGE, skip_bottom=False)    # the orange band round the top
# the north stretch: big black-framed windows in three rows
for s in (L_NORTH - 18.5, L_NORTH - 13.5, L_NORTH - 8.5):
    for z in (1.0, 5.2, 9.0):
        window(FR_NORTH, s, z, 3.0, 2.8, hood=False, big=True)
# the road front: the portal at its north end, big windows to the south of it
mb.obox(fr0, PORTAL, PORTAL + 0.5, 0.0, 0.85, 0.0, 12.6, ORANGE)                      # the frame's inner post
for s in (11.0, 14.6):
    for z in (1.0, 5.2, 9.0):
        window(fr0, s, z, 2.8, 2.8, hood=False, big=True)
# under the portal: the glazed entrance two storeys high; over it the loggia, open to the road and round the chamfer,
# its floor a white slab, a black railing along its edge, dark behind
curtain(mb, fr0, 0.6, PORTAL, 0.0, 8.3, d=0.04, col=1.3, row=1.4)
mb.obox(fr0, 0.0, PORTAL, 0.0, 0.7, 8.4, 8.75, WHITE, skip_bottom=False)
mb.quad(P3(fr0, 0.0, 0.03, 8.75), P3(fr0, PORTAL, 0.03, 8.75), P3(fr0, PORTAL, 0.03, 12.6), P3(fr0, 0.0, 0.03, 12.6), DARK)
on_wall(fr0, 0.3, 8.75, (PORTAL - 0.6) / 3.0, 1.05, RAIL, 0.6)
mb.obox(frc, 0.0, lc, 0.0, 0.7, 8.4, 8.75, WHITE, skip_bottom=False)
mb.quad(P3(frc, 0.0, 0.03, 8.75), P3(frc, lc, 0.03, 8.75), P3(frc, lc, 0.03, 12.6), P3(frc, 0.0, 0.03, 12.6), DARK)
on_wall(frc, 0.4, 8.75, (lc - 0.8) / 3.0, 1.05, RAIL, 0.6)
for s in (1.0, lc / 2 + 0.5):
    window(frc, s, 1.0, 3.0, 2.8, hood=False, big=True)
    window(frc, s, 5.2, 3.0, 2.8, hood=False, big=True)
# the orange "A": two legs from the ground meeting under the band, standing out from the face
leg(mb, fr0, 0.8, PORTAL / 2, 1.1, ZB, 12.6, 1.2, ORANGE, dd=0.8)
leg(mb, fr0, PORTAL - 0.6, PORTAL / 2, 1.1, ZB, 12.6, 1.2, ORANGE, dd=0.8)
mb.obox(fr0, -0.6, 0.6, -0.3, 0.85, ZB, AH, ORANGE)                                   # the frame's outer post at the corner

# ------------------------------------------------------------------------------------------------ the roofs
# the corner block: a flat deck; the wings: skylight strips over their middles, with the stair bridges across
corner = A.ccw([(-35.0, 10.2), (-28.8, -7.0), (-7.3, -0.7), (-11.2, 22.4), (-30.8, 18.9)])
mr.polygon(A.offset_ring(corner, -0.3), H + 0.3, DECK)
TU, TV = (0.9865, 0.1641), (-0.1641, 0.9865)           # the north wing's axes, from its inner corner
LW, LD = (0.3465, -0.9380), (0.9380, 0.3465)           # the west wing's axes, from the jog in its road front
XT = lambda u, v: (-7.3 + TU[0] * u + TV[0] * v, -0.7 + TU[1] * u + TV[1] * v)
XL = lambda w, d: (-29.9 + LW[0] * w + LD[0] * d, -7.4 + LW[1] * w + LD[1] * d)


def skylight(X, a0, a1, b0, b1, bridge):
    """A glazed ridge over a wing's middle (a along the wing, b across), ribs every 1.5 m, a bridge across it."""
    zb, zr = H + 0.3, H + 1.3
    bm = (b0 + b1) / 2
    for (ba, bb) in ((b0, bm), (b1, bm)):
        mr.face([(*X(a0, ba), zb), (*X(a1, ba), zb), (*X(a1, bb), zr), (*X(a0, bb), zr)] if ba < bb else
                [(*X(a1, ba), zb), (*X(a0, ba), zb), (*X(a0, bb), zr), (*X(a1, bb), zr)], SKY)
    for k in range(int((a1 - a0) / 1.5) + 1):
        a = a0 + k * 1.5
        for ba in (b0, b1):
            p, q = X(a, ba), X(a, bm)
            mr.quad((*p, zb), (*q, zr), (*q, zr + 0.08), (*p, zb + 0.08), STEEL)
    for a in (a0, a1):                                   # the glazed ridge's gable ends
        mr.face([(*X(a, b0), zb), (*X(a, b1), zb), (*X(a, bm), zr)], WHITE)
    c0, c1 = bridge
    r = [X(c0, b0 - 0.2), X(c1, b0 - 0.2), X(c1, b1 + 0.2), X(c0, b1 + 0.2)]
    mr.prism(A.ccw(r), H, zr + 0.2, WHITE, DECK)


skylight(XT, 0.5, 53.5, 9.8, 13.9, (30.0, 34.5))
skylight(XL, 1.5, 37.5, 9.8, 13.9, (21.0, 25.0))
for ob in (mb.done(), mr.done()):
    ob.location.z += LIFT_MAIN
N_MAIN = len(PLACE)
PLACE[:] = [(m, (x, y, z + LIFT_MAIN), r, sc) for m, (x, y, z), r, sc in PLACE]

# ------------------------------------------------------------------------------------------------ the laboratory block
LAB = A.ccw(A.outline(S, "w1492579169"))
SW = min(LAB, key=lambda p: p[1] - 0.3 * p[0])          # the south-west corner
i0 = LAB.index(SW)
LAB = LAB[i0:] + LAB[:i0]                                # SW, SE, NE, NW counter-clockwise
U = ((LAB[1][0] - LAB[0][0]) / math.dist(LAB[0], LAB[1]), (LAB[1][1] - LAB[0][1]) / math.dist(LAB[0], LAB[1]))
V = (-U[1], U[0])
LU, LV = math.dist(LAB[0], LAB[1]), math.dist(LAB[0], LAB[3])
XB = lambda u, v: (LAB[0][0] + U[0] * u + V[0] * v, LAB[0][1] + U[1] * u + V[1] * v)
E1, E2 = 8.0, 11.8                                       # the gallery's top (the upper floor's floor), the eaves
RS = (7.0, LU - 6.0)                                     # the recessed arcade and gallery on the south side
RN = (11.0, LU - 11.0)                                   # and on the north side
RD = 2.6
lb = A.Builder("ground-midstemlab-walls")
lr = A.Builder("ground-midstemlab-roof")
lower = [(0, 0), (RS[0], 0), (RS[0], RD), (RS[1], RD), (RS[1], 0), (LU, 0), (LU, LV), (RN[1], LV), (RN[1], LV - RD),
         (RN[0], LV - RD), (RN[0], LV), (0, LV)]
lb.prism(A.ccw([XB(u, v) for u, v in lower]), ZB, E1, WHITE)
lb.prism(A.ccw([XB(0, 0), XB(LU, 0), XB(LU, LV), XB(0, LV)]), E1, E2, WHITE, bottom=True)
rise = math.tan(math.radians(12)) * (LV / 2 + 1.8)
lr.hip_roof(A.ccw([XB(0, 0), XB(LU, 0), XB(LU, LV), XB(0, LV)]), E2 + 0.2, rise, 1.8, ROOF, fascia=GREYFIN)
lr.face([(*XB(-1.8, -1.8), E2 + 0.19), (*XB(-1.8, LV + 1.8), E2 + 0.19), (*XB(LU + 1.8, LV + 1.8), E2 + 0.19), (*XB(LU + 1.8, -1.8), E2 + 0.19)], SOFFIT)
FS = A.frame_of(XB(0, 0), XB(LU, 0))[0]                  # the south side, outward south
FN = A.frame_of(XB(LU, LV), XB(0, LV))[0]                # the north side (s from the east), outward north
FW = A.frame_of(XB(0, LV), XB(0, 0))[0]                  # the courtyard end (s from the north), outward west
FE = A.frame_of(XB(LU, 0), XB(LU, LV))[0]                # the east end


def gallery(fr, s0, s1, flip_s=False):
    """The recessed bays of a long side: an arcade with orange walls and black V struts, the gallery above it behind a
    railing and black louvre screens, small windows on the top floor."""
    P = lambda s, d, z: P3(fr, s, d, z)
    for z0, z1 in ((0.0, 4.0), (4.35, E1)):
        lb.quad(P(s0, -RD + 0.01, z0), P(s1, -RD + 0.01, z0), P(s1, -RD + 0.01, z1), P(s0, -RD + 0.01, z1), ORANGE)
    lb.obox(fr, s0, s1, -RD, 0.0, 4.0, 4.35, WHITE, skip_bottom=False)
    on_wall(fr, s0, 4.35, (s1 - s0) / 3.0, 1.05, RAIL, -0.05)
    span = s1 - s0
    for k in range(int(span / 7.0)):                     # V struts in the arcade
        c = s0 + (k + 0.5) * span / int(span / 7.0)
        for sg in (-1, 1):
            leg(lb, fr, c, c + sg * 1.6, -0.5, 0.0, 4.0, 0.16, BLACK)
    npanel = max(1, int(span / 6.5))
    for k in range(npanel):                              # louvre screens over the gallery
        c = s0 + (k + 0.5) * span / npanel
        for j in range(11):
            on_wall(fr, c - 1.7 + j * 0.34, 4.5, 1.0, E1 - 4.6, BLADE, 0.35)
    for k in range(4):                                   # small windows on the top floor
        s = s0 + (k + 1) * span / 5
        window(fr, s - 0.6, E1 + 1.0, 1.2, 1.7, hood=False)
    for k in range(3):                                   # doors and windows at the back of the arcade
        s = s0 + (k + 0.5) * span / 3
        window(fr, s - 0.6, 0.0, 1.2, 2.4, hood=False)
        lb.quad(P(s - 0.6, -RD + 0.02, 0.0), P(s + 0.6, -RD + 0.02, 0.0), P(s + 0.6, -RD + 0.02, 2.4), P(s - 0.6, -RD + 0.02, 2.4), DARK)


gallery(FS, *RS)
gallery(FN, *RN)
# the south side: tall glazed strips framed in orange at both ends
curtain(lb, FS, 2.4, 5.6, 0.4, E2 - 0.8, border=ORANGE)
curtain(lb, FS, LU - 4.6, LU - 1.6, 0.4, E2 - 0.8, border=ORANGE)
# the north side: two orange A piers round glazed strips
for sa in (2.5, LU - 9.5):
    curtain(lb, FN, sa + 2.6, sa + 4.4, 0.4, E2 - 1.0)
    leg(lb, FN, sa, sa + 3.5, 0.45, ZB, E2, 0.8, ORANGE, dd=0.6)
    leg(lb, FN, sa + 7.0, sa + 3.5, 0.45, ZB, E2, 0.8, ORANGE, dd=0.6)
# the grey pier at the courtyard corner (south-west), wrapping both faces
fin = A.ccw([XB(-0.6, -0.6), XB(1.5, -0.6), XB(1.5, 1.5), XB(-0.6, 1.5)])
lb.prism(fin, ZB, E2 + 0.2, GREYFIN, GREYFIN)
fin = A.ccw([XB(LU - 1.5, -0.6), XB(LU + 0.6, -0.6), XB(LU + 0.6, 1.5), XB(LU - 1.5, 1.5)])
lb.prism(fin, ZB, E2 + 0.2, GREYFIN, GREYFIN)


def porthole(bld, fr, s, z, r):
    """A round window with a deep orange rim."""
    seg = 16
    ro, depth = r + 0.2, 0.4
    ring = lambda rad, d: [P3(fr, s + rad * math.cos(2 * math.pi * k / seg), d, z + rad * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    oi, oo, ii, gb = ring(r, depth), ring(ro, depth), ring(r, 0.0), ring(r, -0.15)
    o0 = ring(ro, 0.0)
    for k in range(seg):
        k1 = (k + 1) % seg
        bld.quad(oo[k], oo[k1], oi[k1], oi[k], ORANGE)        # the rim's face
        bld.quad(o0[k], o0[k1], oo[k1], oo[k], ORANGE)        # its outer side
        bld.quad(oi[k], oi[k1], gb[k1], gb[k], ORANGE)        # its inner side, back to the glass
    c = P3(fr, s, -0.15, z)
    for k in range(seg):
        bld.face([c, gb[k], gb[(k + 1) % seg]], DARK)


# the courtyard end: the stair in orange bands at its north part, portholes in the white wall to the south
ST0, ST1, SD = 2.5, 12.5, 3.4
for z0, z1 in ((3.3, 4.6), (7.1, 8.4), (9.6, E2)):
    lb.obox(FW, ST0, ST1, SD - 0.4, SD, z0, z1, ORANGE, skip_bottom=False)            # the front of each band
    lb.obox(FW, ST0, ST0 + 0.35, 0.0, SD, z0, z1, ORANGE, skip_bottom=False)          # its sides
    lb.obox(FW, ST1 - 0.35, ST1, 0.0, SD, z0, z1, ORANGE, skip_bottom=False)
    lb.obox(FW, ST0, ST1, 0.0, SD, z0 - 0.3, z0, WHITE, skip_bottom=False)            # the landing slab, a white line
for z in (4.6, 8.4):
    on_wall(FW, ST0 + 0.3, z, (ST1 - ST0 - 0.6) / 3.0, 1.05, RAIL, SD - 0.2)
for s in (ST0 + 0.6, ST1 - 0.6):
    leg(lb, FW, s, s, SD - 0.5, ZB, 9.6, 0.45, WHITE)
for s in (4.5, 8.0):
    window(FW, s, 0.0, 1.4, 2.4, hood=False)
for s, z, r in ((15.0, 9.8, 0.75), (14.2, 6.0, 0.5), (20.0, 7.0, 0.85), (19.0, 2.7, 0.65), (10.0, 2.6, 0.45), (24.0, 4.5, 0.5)):
    porthole(lb, FW, s, z, r)
# the east end: windows on each floor
for k in range(5):
    s = 3.0 + k * (LV - 6.0) / 4
    for z in (1.0, 5.0, 8.8):
        window(FE, s - 0.7, z, 1.4, 1.8, hood=False)
for ob in (lb.done(), lr.done()):
    ob.location.z += LIFT_LAB
PLACE[N_MAIN:] = [(m, (x, y, z + LIFT_LAB), r, sc) for m, (x, y, z), r, sc in PLACE[N_MAIN:]]
N_LAB = len(PLACE)


# ------------------------------------------------------------------------------------------------ the grounds and the fence
def fine(bld, outer, z, mat, maxe=6.0):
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


gd = A.Builder("drape_st_ground")
fine(gd, A.offset_ring(A.ccw([XB(0, 0), XB(LU, 0), XB(LU, LV), XB(0, LV)]), 9.0), 0.04, GRAVEL)
fine(gd, A.ccw([(-6.2, -1.6), (9.0, -43.5), (24.5, -38.0), (22.0, -9.0), (24.0, 3.3)]), 0.06, EARTH)
fine(gd, A.ccw([XL(-1.0, -9.0), XL(46.0, -9.0), XL(46.0, -0.3), XL(-1.0, -0.3)]), 0.05, GRAVEL)
gd.done()

fw = A.Builder("drape_st_fence")
FENCE = [XB(LU + 4.0, -4.5), XB(-4.5, -4.5), XB(-4.5, 14.0)]
for a, c in zip(FENCE, FENCE[1:]):
    fr, l = A.frame_of(a, c)
    nb = max(1, round(l / 3.6))
    bw = l / nb
    for k in range(nb):
        s0 = k * bw
        fw.obox(fr, s0, s0 + bw, -0.15, 0.15, -0.5, 0.55, WHITE)
        fw.obox(fr, s0, s0 + bw, -0.17, 0.17, 0.55, 0.65, BLACK, skip_bottom=False)
        on_wall(fr, s0 + 0.45, 0.65, (bw - 0.9) / 3.0, 1.75, FENCE_BARS, 0.0)
    for k in range(nb + 1):
        s = k * bw
        fw.obox(fr, s - 0.45, s + 0.45, -0.3, 0.3, -0.5, 2.45, WHITE)
        fw.obox(fr, s - 0.5, s + 0.5, -0.35, 0.35, 2.45, 2.6, BLACK, skip_bottom=False)
fw.done()

# the flag on the road front, by the corner block
fx, fy = XL(-4.0, -6.0)
fl = A.Builder("ground-stemflag")
fl.lathe(fx, fy, [(0.0, -0.5, STEEL), (0.09, -0.5, STEEL), (0.06, 11.5, STEEL), (0.0, 11.6, STEEL)], seg=8)
for j, mat in enumerate((FLAG_R, FLAG_Y, FLAG_G)):
    za, zb = 11.3 - 0.7 * (j + 1), 11.3 - 0.7 * j
    fl.quad((fx, fy, za), (fx + 3.1, fy, za), (fx + 3.1, fy, zb), (fx, fy, zb), mat)
st = A.star_points(0.0, 0.0, 0.32, 0.13)
for k in range(10):
    fl.face([(fx + 1.55, fy - 0.01, 10.25), (fx + 1.55 + st[k][0], fy - 0.01, 10.25 + st[k][1]),
             (fx + 1.55 + st[(k + 1) % 10][0], fy - 0.01, 10.25 + st[(k + 1) % 10][1])], FLAG_K)
fl.done()

print(len(PLACE), "instances")
A.instances("perch_st", PLACE)
A.export("stem-academy", gpu_instances=True)
