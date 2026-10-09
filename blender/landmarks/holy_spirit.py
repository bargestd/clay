"""Holy Spirit Cathedral, Adabraka, Accra (Barnes Avenue at Castle Road): the Catholic cathedral and its bell tower.

References (looked at only; docs/hero/circle/notes.md): Wikimedia Commons "Holy Spirit Cathedral Accra 01.jpg" (Adoscam,
CC0, 2024, from the Castle Road junction); Street View (Sept 2024) on Barnes Avenue, looking west at the front; the
satellite, looked at only, for the roofs, the round chapel on the south side and where the tower stands. OSM
(blender/sites/holy-spirit.json): the cross-shaped plan (way/426158380), its notch at the north-east corner (the tower).

- Light grey render throughout, the recesses a darker grey, the tracery and reliefs white.
- The east front on Barnes Avenue: a frontispiece 17.5 m high with rounded shoulders and a cross in relief; in its
  middle the pointed oval window with white tracery in a recessed panel, between two tall channels of slotted breeze
  blocks; below the window a band of breeze blocks, a canopy and the main door. Either side, the lower east walls.
- The bell tower in the notch at the north-east corner, set back behind the frontispiece: a slender square shaft
  (5 m, 30 m to the cap) with narrow grooves of small openings down each face, a louvred belfry with three openings a
  face, a projecting cap and a tall cross. The statue and a side door in the notch at its foot.
- The nave and the transepts under flat roofs behind parapets; the walls in bays between pilasters, each with a tall
  panel of breeze blocks over coloured glass; the round chapel on the south side near the east end.
- The compound's fence of white breeze-block panels between piers along Barnes Avenue and Castle Road.
Breeze blocks, louvres and windows are instances (EXT_mesh_gpu_instancing) under an Empty named perch_hs.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("holy-spirit")

GREY = A.op("render", "#b3b7b9", rough=0.7, wear=0.3)
LIGHT = A.op("render", "#c2c5c7", rough=0.65, wear=0.25)
DEEP = A.op("render", "#868d91", rough=0.75, wear=0.3)
WHITE = A.op("render", "#f1f1ee", rough=0.6, wear=0.2)
DARK = A.op("concrete", "#2a2d30", rough=0.95)
STAINED = A.gl("#3f4f63", 0.35)
ROOF = A.op("concrete", "#8c9a93", rough=0.9, wear=0.4)
DOOR = A.op("render", "#4a3628", rough=0.6, wear=0.3)
IRON = A.op("metal", "#26282a", rough=0.5, metal=0.6)
STATUE = A.op("stone", "#ecebe6", rough=0.6, wear=0.2)
PAVE = A.op("concrete", "#bdb7ab", rough=0.85, wear=0.35)

PLACE = []

# the church's own axes: u along the nave towards the east front (bearing 77.6), v across towards the north
U = (0.97660, 0.21505)
V = (-0.21505, 0.97660)
XY = lambda u, v: (u * U[0] + v * V[0], u * U[1] + v * V[1])
P = lambda u, v, z: (*XY(u, v), z)


def box_tris(x0, y0, z0, x1, y1, z1):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    tris = []
    for f in [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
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


# a breeze block (unit square): a frame round a cross (the fence and the bays) or a frame round a vertical slot (the
# frontispiece's channels, the tower's grooves); a louvre blade
_m = 0.14
SCREEN_BLOCK = A.template_mesh("hs_screen_block", quad_tris([
    (0, 1, 0, _m, -0.04), (0, 1, 1 - _m, 1, -0.04), (0, _m, _m, 1 - _m, -0.04), (1 - _m, 1, _m, 1 - _m, -0.04),
    (0.45, 0.55, _m, 1 - _m, -0.03), (_m, 1 - _m, 0.45, 0.55, -0.03)]), WHITE)
SLOT_BLOCK = A.template_mesh("hs_slot_block", quad_tris([
    (0, 1, 0, 0.16, -0.04), (0, 1, 0.84, 1, -0.04), (0, 0.32, 0.16, 0.84, -0.04), (0.68, 1, 0.16, 0.84, -0.04)]), LIGHT)
LOUVRE = A.template_mesh("hs_louvre", box_tris(0.0, -0.06, 0.0, 1.0, 0.06, 0.08), DEEP)


def on_face(fr, s, z, w, h, mesh, d=0.0):
    (o, t, nn) = fr
    x, y = o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d
    PLACE.append((mesh, (x, y, z), math.atan2(t[1], t[0]), (w, 1.0, h)))


def blocks(bld, fr, s0, s1, z0, z1, mesh, bw=0.4, bh=0.4, back=DARK, d=0.0):
    """A panel of breeze blocks over a dark (or glazed) backing."""
    (o, t, nn) = fr
    Q = lambda s, z, dd: (o[0] + t[0] * s + nn[0] * dd, o[1] + t[1] * s + nn[1] * dd, z)
    if back is not None:                                            # none: an open screen (the fence)
        bld.quad(Q(s0, z0, d - 0.12), Q(s1, z0, d - 0.12), Q(s1, z1, d - 0.12), Q(s0, z1, d - 0.12), back)
    cols, rows = max(1, round((s1 - s0) / bw)), max(1, round((z1 - z0) / bh))
    for c in range(cols):
        for r in range(rows):
            on_face(fr, s0 + c * (s1 - s0) / cols, z0 + r * (z1 - z0) / rows, (s1 - s0) / cols, (z1 - z0) / rows, mesh, d)


def ubox(bld, u0, u1, v0, v1, z0, z1, mat, skip_bottom=True):
    bld.obox((XY(u0, v0), U, V), 0.0, u1 - u0, 0.0, v1 - v0, z0, z1, mat, skip_bottom=skip_bottom)


ZB = -1.2
HN = 13.0                                                           # the nave's walls (the roof behind the parapet)
b = A.Builder("ground-hsc-walls")
roof = A.Builder("ground-hsc-roof")

# ------------------------------------------------------------------------------------------------ the body
ring = A.ccw(A.outline(S, "w426158380"))
b.prism(ring, ZB, HN, GREY)
roof.polygon(A.offset_ring(ring, -0.35), HN - 0.6, ROOF)
n = len(ring)
for i in range(n):                                                  # the parapet and its coping
    fr, l = A.frame_of(ring[i], ring[(i + 1) % n])
    roof.obox(fr, 0.0, l, -0.35, 0.0, HN - 0.6, HN + 0.9, GREY)
    roof.obox(fr, -0.1, l + 0.1, -0.4, 0.08, HN + 0.9, HN + 1.05, WHITE, skip_bottom=False)
    roof.obox(fr, 0.0, l, -0.02, 0.06, 0.0, 0.5, DEEP)              # a dark plinth band
# the walls in bays between pilasters: a tall panel of breeze blocks over coloured glass in each bay
for i in range(n):
    fr, l = A.frame_of(ring[i], ring[(i + 1) % n])
    mid = ((ring[i][0] + ring[(i + 1) % n][0]) / 2, (ring[i][1] + ring[(i + 1) % n][1]) / 2)
    um = mid[0] * U[0] + mid[1] * U[1]
    if um > 34.0 or l < 4.0:                                        # the east front is drawn on its own
        continue
    nb = max(1, round(l / 4.6))
    bw = l / nb
    for k in range(nb + 1):
        b.obox(fr, k * bw - 0.35, k * bw + 0.35, 0.0, 0.22, 0.5, HN - 0.6, LIGHT)
    for k in range(nb):
        sc = (k + 0.5) * bw
        blocks(b, fr, sc - 0.8, sc + 0.8, 3.2, 10.4, SCREEN_BLOCK, back=STAINED, d=0.02)
        b.obox(fr, sc - 0.95, sc + 0.95, 0.0, 0.16, 10.4, 10.65, LIGHT, skip_bottom=False)
        b.obox(fr, sc - 0.95, sc + 0.95, 0.0, 0.2, 3.0, 3.2, LIGHT, skip_bottom=False)
# skylights on the flat roofs (the satellite's white dots)
for u, v in ((-28.0, 1.0), (-13.0, -12.0), (-13.0, 14.0), (-13.0, 1.0), (4.0, 0.0), (14.0, -4.0), (14.0, 5.0), (24.0, 0.0)):
    x, y = XY(u, v)
    roof.box(x - 0.7, y - 0.7, HN - 0.6, x + 0.7, y + 0.7, HN - 0.1, WHITE)

# ------------------------------------------------------------------------------------------------ the round chapel
cx, cy = XY(26.0, -14.4)
seg = 20
b.lathe(cx, cy, [(3.3, ZB, GREY), (3.3, 9.0, GREY), (3.55, 9.0, WHITE), (3.55, 9.3, WHITE), (0.0, 9.3, WHITE)], seg=seg)
roof.lathe(cx, cy, [(3.2, 9.3, ROOF), (0.0, 9.32, ROOF)], seg=seg)
for k in range(6):                                                  # tall slits of breeze blocks round it
    a = math.radians(-160 + 28 * k)
    p0 = (cx + 3.31 * math.cos(a - 0.09), cy + 3.31 * math.sin(a - 0.09))
    p1 = (cx + 3.31 * math.cos(a + 0.09), cy + 3.31 * math.sin(a + 0.09))
    fr, l = A.frame_of(p0, p1)                                      # counter-clockwise: outwards to the right
    blocks(b, fr, 0.0, l, 2.2, 7.6, SLOT_BLOCK, bw=0.3, bh=0.3, back=STAINED)

# ------------------------------------------------------------------------------------------------ the east front
fx = A.Builder("ground-hsc-front")
UF, UW = 38.8, 35.5                                                 # the frontispiece's face, the east walls behind it
V0F, V1F = -3.4, 5.8
HF = 17.5
ubox(fx, UW - 0.5, UF, V0F, V1F, ZB, HF - 1.6, GREY)
# the rounded shoulders: the top 1.6 m in steps of a quarter circle at each corner
R = 1.6
STEPS = 6
for k in range(STEPS):
    z0 = HF - R + R * k / STEPS
    z1 = HF - R + R * (k + 1) / STEPS
    inset = R - math.sqrt(max(0.0, R * R - (R * (k + 1) / STEPS) ** 2))
    ubox(fx, UW - 0.5, UF, V0F + inset, V1F - inset, z0, z1, GREY)
ubox(fx, UF - 0.05, UF + 0.04, V0F + 0.6, V1F - 0.6, HF - 1.95, HF - 1.75, WHITE)     # a band under the shoulders
# the cross in relief on top
VC = (V0F + V1F) / 2
ubox(fx, UF, UF + 0.12, VC - 0.12, VC + 0.12, HF - 1.55, HF - 0.25, WHITE)
ubox(fx, UF, UF + 0.12, VC - 0.85, VC + 0.85, HF - 0.95, HF - 0.72, WHITE)
FF = (XY(UF, V0F), V, U)                                            # the frontispiece's face: s along v, d out (east)
# the two tall channels of slotted blocks, recessed
for s0 in (0.75, 7.15):
    fx.quad(P(UF + 0.01, V0F + s0 - 0.08, 4.0), P(UF + 0.01, V0F + s0 + 1.38, 4.0), P(UF + 0.01, V0F + s0 + 1.38, 15.2),
            P(UF + 0.01, V0F + s0 - 0.08, 15.2), DEEP)
    blocks(fx, FF, s0, s0 + 1.3, 4.2, 15.0, SLOT_BLOCK, bw=0.33, bh=0.42, d=0.03)
# the recessed panel with the pointed oval window
fx.quad(P(UF + 0.015, V0F + 2.3, 4.0), P(UF + 0.015, V0F + 6.9, 4.0), P(UF + 0.015, V0F + 6.9, 15.2), P(UF + 0.015, V0F + 2.3, 15.2), LIGHT)
WC, WH, WW = 11.6, 3.1, 1.45                                        # the window's centre height, half-height, half-width


def vesica(t, scale=1.0):
    """A point on the pointed oval: t in 0..1 round it (0 the bottom point), as (s across, z)."""
    a = 2 * math.pi * t
    s = math.sin(a) * WW * scale
    z = -math.cos(a) * WH * scale
    s *= (1 - 0.25 * abs(math.cos(a)) ** 3)                         # pinched to points top and bottom
    return s, WC + z


N = 32
outer = [vesica(k / N, 1.12) for k in range(N)]
inner = [vesica(k / N, 1.0) for k in range(N)]
for k in range(N):                                                  # the white surround
    (sa, za), (sb, zb) = outer[k], outer[(k + 1) % N]
    (ia, ja), (ib, jb) = inner[k], inner[(k + 1) % N]
    fx.quad(P(UF + 0.06, VC + sa, za), P(UF + 0.06, VC + sb, zb), P(UF + 0.06, VC + ib, jb), P(UF + 0.06, VC + ia, ja), WHITE)
fx.face([P(UF + 0.02, VC + s, z) for s, z in inner], STAINED)
# the tracery: a central mullion, flames curving out from it, a band across
fx.quad(P(UF + 0.05, VC - 0.07, WC - WH), P(UF + 0.05, VC + 0.07, WC - WH), P(UF + 0.05, VC + 0.07, WC + WH), P(UF + 0.05, VC - 0.07, WC + WH), WHITE)
for side in (-1, 1):
    for k in range(3):
        z0 = WC - 1.8 + k * 1.2
        pts = [(0.0, z0), (side * 0.5, z0 + 0.35), (side * 0.9, z0 + 0.95), (side * 1.05, z0 + 1.7)]
        for (s0, z0_), (s1, z1_) in zip(pts, pts[1:]):
            fx.quad(P(UF + 0.05, VC + s0, z0_ - 0.06), P(UF + 0.05, VC + s1, z1_ - 0.06), P(UF + 0.05, VC + s1, z1_ + 0.06),
                    P(UF + 0.05, VC + s0, z0_ + 0.06), WHITE)
# below the window: a band of breeze blocks, the canopy, the main door
blocks(fx, FF, 2.7, 6.5, 6.6, 7.8, SCREEN_BLOCK, bw=0.38, bh=0.4, d=0.03)
ubox(fx, UF, UF + 1.6, VC - 2.0, VC + 2.0, 5.2, 5.45, WHITE, skip_bottom=False)
fx.quad(P(UF + 0.02, VC - 1.3, 0.0), P(UF + 0.02, VC + 1.3, 0.0), P(UF + 0.02, VC + 1.3, 3.9), P(UF + 0.02, VC - 1.3, 3.9), DOOR)
for k in range(9):
    s = VC - 1.2 + k * 0.3
    fx.quad(P(UF + 0.05, s - 0.02, 0.1), P(UF + 0.05, s + 0.02, 0.1), P(UF + 0.05, s + 0.02, 3.8), P(UF + 0.05, s - 0.02, 3.8), IRON)
for k in range(4):                                                  # steps up to it
    ubox(fx, UF, UF + 2.4 - 0.5 * k, VC - 3.0, VC + 3.0, ZB if k == 0 else 0.0, 0.15 * (k + 1) - 0.6, PAVE)
# the lower east wall south of the frontispiece: a door and a tall slit of blocks
FS = (XY(UW, -11.7), V, U)
(o, t, nn) = FS
fx.quad(P(UW + 0.02, -9.0, 0.0), P(UW + 0.02, -7.4, 0.0), P(UW + 0.02, -7.4, 3.0), P(UW + 0.02, -9.0, 3.0), DOOR)
blocks(fx, FS, 4.4, 5.6, 4.0, 11.0, SLOT_BLOCK, bw=0.3, bh=0.42)
fx.done()

# ------------------------------------------------------------------------------------------------ the bell tower
tw = A.Builder("ground-hsc-tower")
TU0, TU1, TV0, TV1 = 30.0, 35.0, 5.8, 10.8
TH = 30.0
ubox(tw, TU0, TU1, TV0, TV1, ZB, TH - 4.6, LIGHT)
# the belfry: corner piers, louvred openings between them, three a face
ubox(tw, TU0, TU1, TV0, TV1, TH - 4.6, TH - 4.3, DEEP)              # the band under it
for (u0, u1, v0, v1) in ((TU0, TU0 + 0.55, TV0, TV0 + 0.55), (TU1 - 0.55, TU1, TV0, TV0 + 0.55), (TU0, TU0 + 0.55, TV1 - 0.55, TV1),
                         (TU1 - 0.55, TU1, TV1 - 0.55, TV1)):
    ubox(tw, u0, u1, v0, v1, TH - 4.3, TH - 0.6, LIGHT)
ubox(tw, TU0 + 0.25, TU1 - 0.25, TV0 + 0.25, TV1 - 0.25, TH - 4.3, TH - 0.6, DARK)
ubox(tw, TU0, TU1, TV0, TV1, TH - 0.6, TH, LIGHT, skip_bottom=False)
ubox(tw, TU0 - 0.3, TU1 + 0.3, TV0 - 0.3, TV1 + 0.3, TH, TH + 0.55, WHITE, skip_bottom=False)    # the cap
ubox(tw, TU0 + 0.4, TU1 - 0.4, TV0 + 0.4, TV1 - 0.4, TH + 0.55, TH + 0.95, WHITE)
# the cross
CU, CV = (TU0 + TU1) / 2, (TV0 + TV1) / 2
ubox(tw, CU - 0.13, CU + 0.13, CV - 0.13, CV + 0.13, TH + 0.95, TH + 5.0, WHITE)
ubox(tw, CU - 0.13, CU + 0.13, CV - 0.85, CV + 0.85, TH + 3.6, TH + 3.86, WHITE)
# each face: louvres in three openings, two grooves of small openings down the shaft
faces = [((XY(TU1, TV0), V, U), TV1 - TV0), ((XY(TU1, TV1), (-U[0], -U[1]), V), TU1 - TU0),
         ((XY(TU0, TV1), (-V[0], -V[1]), (-U[0], -U[1])), TV1 - TV0), ((XY(TU0, TV0), U, (-V[0], -V[1])), TU1 - TU0)]
for fr, l in faces:
    (o, t, nn) = fr
    Q = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
    for k in range(3):
        s0 = 0.55 + k * (l - 1.1) / 3 + 0.12
        s1 = 0.55 + (k + 1) * (l - 1.1) / 3 - 0.12
        tw.quad(Q(s0, -0.24, TH - 4.3), Q(s1, -0.24, TH - 4.3), Q(s1, -0.24, TH - 0.6), Q(s0, -0.24, TH - 0.6), DARK)
        for r in range(12):
            on_face(fr, s0, TH - 4.15 + r * 0.29, s1 - s0, 1.0, LOUVRE, -0.12)
        if k < 2:                                                   # the mullions between the openings
            tw.obox(fr, s1, s1 + 0.24, -0.25, 0.0, TH - 4.3, TH - 0.6, LIGHT)
    for sg in (l * 0.33, l * 0.67):
        tw.quad(Q(sg - 0.22, 0.01, 6.0), Q(sg + 0.22, 0.01, 6.0), Q(sg + 0.22, 0.01, TH - 5.2), Q(sg - 0.22, 0.01, TH - 5.2), DEEP)
        for r in range(int((TH - 11.2) / 0.9)):
            z = 6.3 + r * 0.9
            tw.quad(Q(sg - 0.08, 0.02, z), Q(sg + 0.08, 0.02, z), Q(sg + 0.08, 0.02, z + 0.36), Q(sg - 0.08, 0.02, z + 0.36), DARK)
# the notch in front of it: a door at the tower's foot and the statue on a plinth
tw.quad(P(TU1 + 0.02, 7.6, 0.0), P(TU1 + 0.02, 9.0, 0.0), P(TU1 + 0.02, 9.0, 2.6), P(TU1 + 0.02, 7.6, 2.6), DOOR)
x, y = XY(37.3, 7.4)
tw.box(x - 0.5, y - 0.5, ZB, x + 0.5, y + 0.5, 1.4, LIGHT)
tw.lathe(x, y, [(0.0, 1.4, STATUE), (0.32, 1.4, STATUE), (0.36, 2.0, STATUE), (0.24, 2.9, STATUE), (0.2, 3.1, STATUE), (0.14, 3.15, STATUE),
                (0.15, 3.4, STATUE), (0.0, 3.5, STATUE)], seg=8)
tw.done()
b.done()
roof.done()

# ------------------------------------------------------------------------------------------------ the fence
# white breeze-block panels on a low base between piers, along Barnes Avenue (east) and Castle Road (south)
fw = A.Builder("drape_hs_fence")
RUNS = [[(67.0, 30.0), (67.0, -30.0), (61.0, -36.0), (-40.0, -36.0)]]
GATES = [(67.0, 20.0, 7.0), (67.0, -14.0, 6.0), (-31.0, -36.0, 7.0)]
for run in RUNS:
    for (ua, va), (ub, vb) in zip(run, run[1:]):
        a, c = XY(ua, va), XY(ub, vb)
        fr, l = A.frame_of(a, c)
        cuts = []
        for gu, gv, gw in GATES:
            g = XY(gu, gv)
            s = (g[0] - a[0]) * fr[1][0] + (g[1] - a[1]) * fr[1][1]
            off = abs((g[0] - a[0]) * fr[2][0] + (g[1] - a[1]) * fr[2][1])
            if off < 1.0 and 0 < s < l:
                cuts.append((s - gw / 2, s + gw / 2))
        spans, s0 = [], 0.0
        for g0, g1 in sorted(cuts):
            spans.append((s0, g0))
            s0 = g1
        spans.append((s0, l))
        for s0, s1 in spans:
            nb = max(1, round((s1 - s0) / 2.8))
            bw = (s1 - s0) / nb
            for k in range(nb):
                p0 = s0 + k * bw
                fw.obox(fr, p0, p0 + bw, -0.15, 0.15, -0.5, 0.45, WHITE)
                blocks(fw, fr, p0 + 0.2, p0 + bw - 0.2, 0.45, 1.65, SCREEN_BLOCK, bw=0.4, bh=0.4, back=None, d=0.0)
                fw.obox(fr, p0, p0 + bw, -0.12, 0.12, 1.65, 1.75, WHITE, skip_bottom=False)
            for k in range(nb + 1):
                p0 = s0 + k * bw
                fw.obox(fr, p0 - 0.22, p0 + 0.22, -0.22, 0.22, -0.5, 1.95, WHITE)
fw.done()

print(len(PLACE), "instances")
A.instances("perch_hs", PLACE)
A.export("holy-spirit", gpu_instances=True)
