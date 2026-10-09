"""Achimota School's administration block (1927), Achimota: the arcaded front, the three-storey middle under its cupola
and the clock tower with its flared slate spire.

References (looked at only; docs/hero/achimota/notes.md): Wikimedia Commons "ACHIMOTA.jpg" and "ACHIMOTA SCHOOL.jpg"
(Kandymotownie, 2009: the front from the path) and "Founders' Day.jpg" (the forecourt and the path seen from the
block); the satellite, looked at only, for where the tower and the entrance stand along the front (about a third of the
way from the west end, over the rear stair wing; OSM's path is drawn some 6 m east of it). OSM: the block (way/146922939),
a U open to the north.

- White walls; the ground floor an arcade of round arches along the whole front, a loggia behind it.
- The middle three storeys, the wings two; tall windows in dark green frames over every arch; broad-eaved hipped roofs
  of dark slate; a teal cupola on the middle ridge over the entrance.
- The entrance a wider arch under a carved cartouche, steps down to the paved forecourt and the long tiled path.
- The clock tower west of the entrance: a square shaft with quoins, windows on every floor, a cornice, the clock stage
  with a dial on each face, a flared eave and the bell-shaped slate spire rising to a railed platform and a rod.
Windows, arches and parts that repeat are instances (EXT_mesh_gpu_instancing) under an Empty named perch_ad.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("achimota-admin")

WHITE = A.op("render", "#f1f0ea", rough=0.7, wear=0.3)
TRIM = A.op("render", "#f8f7f2", rough=0.6, wear=0.2)
SHADE = A.op("render", "#cfccc3", rough=0.85, wear=0.2)
SLATE = A.op("tile", "#55595b", rough=0.7, wear=0.35)
FASCIA = A.op("render", "#ecebe5", rough=0.7, wear=0.3)
GREENF = A.op("render", "#22463a", rough=0.6, wear=0.2)
GLASS = A.gl("#2c3638", 0.4)
TEAL = A.op("metal", "#3f8584", rough=0.5, metal=0.4, wear=0.3)
DARK = A.op("concrete", "#2a2c2e", rough=0.95)
DIAL = A.op("render", "#fbfaf5", rough=0.5)
BLACK = A.op("metal", "#1b1b1b", rough=0.5, metal=0.3)
IRON = A.op("metal", "#26282a", rough=0.5, metal=0.6)
PAVE = A.op("concrete", "#c9b79a", rough=0.85, wear=0.35)
TILES = A.op("tile", "#c4a785", rough=0.85, wear=0.35)
STEPS = A.op("concrete", "#b9ab95", rough=0.85, wear=0.4)
HEDGE = A.op("render", "#3c6a2e", rough=0.95)
KERB = A.op("render", "#e6e3da", rough=0.8)

PLACE = []

# the front's own axes: s along it from the west end, d into the block (north); the front faces south-south-west
P0 = (-33.3, -1.6)
T = (59.5 / 61.31, -14.8 / 61.31)
M = (-T[1], T[0])                                                   # into the block
XY = lambda s, d: (P0[0] + T[0] * s + M[0] * d, P0[1] + T[1] * s + M[1] * d)
HEAD = math.atan2(T[1], T[0])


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


# a tall window in a dark green frame (unit frame: x along the wall, z up, outwards -y), with a white sill
_fb = 0.07
WIN_GLASS = A.template_mesh("ad_window_glass", quad_tris([(0, 1, 0, 1, -0.012)]), GLASS)
WIN_FRAME = A.template_mesh("ad_window_frame", quad_tris([
    (0, 1, 0, _fb, -0.03), (0, 1, 1 - _fb, 1, -0.03), (0, _fb, 0, 1, -0.03), (1 - _fb, 1, 0, 1, -0.03),
    (0.5 - _fb / 2, 0.5 + _fb / 2, 0, 1, -0.03), (0, 1, 0.33, 0.33 + _fb / 2, -0.03), (0, 1, 0.66, 0.66 + _fb / 2, -0.03)]), GREENF)
WIN_SILL = A.template_mesh("ad_window_sill", box_tris(-0.08, -0.14, -0.08, 1.08, 0.0, 0.0) + box_tris(-0.06, -0.06, 1.0, 1.06, 0.0, 1.06), TRIM)


# an arch of the arcade: the pier faces either side and the spandrel over the round head, 1 m deep (unit width,
# scaled to the bay), its opening dark behind
def arch_tris(w_open, spring, crown, depth, bay):
    """A bay of arcade, `bay` wide in the unit frame (0..bay along x), the opening centred."""
    tris = []
    o0, o1 = (bay - w_open) / 2, (bay + w_open) / 2
    r = w_open / 2
    cx = bay / 2
    seg = 8
    pts = [(cx - r * math.cos(math.pi * k / seg), spring + r * math.sin(math.pi * k / seg)) for k in range(seg + 1)]
    top = crown + 0.0
    # front face: piers and spandrels as strips from the arc up to the bay top
    tris += quad_tris([(0, o0, 0, top, 0.0), (o1, bay, 0, top, 0.0)])
    for (xa, za), (xb, zb) in zip(pts, pts[1:]):
        tris += [[(xa, 0.0, za), (xb, 0.0, zb), (xb, 0.0, top)], [(xa, 0.0, za), (xb, 0.0, top), (xa, 0.0, top)]]
        tris += [[(xa, 0.0, za), (xa, depth, za), (xb, depth, zb)], [(xa, 0.0, za), (xb, depth, zb), (xb, 0.0, zb)]]
    for x in (o0, o1):                                              # the jambs
        tris += [[(x, 0.0, 0.0), (x, depth, 0.0), (x, depth, spring)], [(x, 0.0, 0.0), (x, depth, spring), (x, 0.0, spring)]]
    # an impost moulding at the spring and a keystone
    tris += box_tris(o0 - 0.12, -0.06, spring - 0.12, o0, 0.0, spring) + box_tris(o1, -0.06, spring - 0.12, o1 + 0.12, 0.0, spring)
    tris += box_tris(cx - 0.14, -0.07, spring + r - 0.1, cx + 0.14, 0.0, spring + r + 0.22)
    return tris


BAY = 2.75
ARCH = A.template_mesh("ad_arch", arch_tris(1.85, 2.35, 4.2, 2.4, BAY), WHITE)
ARCH_W = A.template_mesh("ad_arch_wing", arch_tris(1.85, 2.2, 4.0, 2.4, BAY), WHITE)


def on_wall(fr, s, z, w, h, mesh, d=0.0, depth=1.0):
    (o, t, nn) = fr
    x, y = o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d
    PLACE.append((mesh, (x, y, z), math.atan2(t[1], t[0]), (w, depth, h)))


def window(fr, s, z, w=1.05, h=2.4):
    on_wall(fr, s, z, w, h, WIN_GLASS)
    on_wall(fr, s, z, w, h, WIN_FRAME)
    on_wall(fr, s, z, w, h, WIN_SILL)


def sbox(bld, s0, s1, d0, d1, z0, z1, mat, skip_bottom=True):
    """A box in the front's axes."""
    bld.obox((XY(s0, d0), T, M), 0.0, s1 - s0, 0.0, d1 - d0, z0, z1, mat, skip_bottom=skip_bottom)


def srect(s0, s1, d0, d1):
    return [XY(s0, d0), XY(s1, d0), XY(s1, d1), XY(s0, d1)]        # counter-clockwise (the axes are right-handed)


ZB = -1.5
TW0, TW1 = 17.3, 23.5                                               # the tower
C0, C1 = 23.5, 47.5                                                 # the three-storey middle
ENT = 32.98                                                         # the entrance: the middle of an arcade bay
FRONT_FR = A.frame_of(XY(0.0, 0.0), XY(61.4, 0.0))[0]               # along the front, outwards to the right of travel
LOG = 2.4                                                           # the loggia's depth behind the arcade

b = A.Builder("ground-adblock-walls")
r = A.Builder("ground-adblock-roofs")
tw = A.Builder("ground-adblock-tower")

# ------------------------------------------------------------------------------------------------ the block
H2, H3 = 8.6, 12.4                                                  # the wings' and the middle's eaves
# the wings (two storeys), their arms to the north, and the middle (three storeys) with its rear stair wing
for s0, s1, d0, d1, h in ((0.0, C0, LOG, 11.0, H2), (C1, 61.4, LOG, 11.0, H2), (0.0, 5.45, 11.0, 28.7, H2), (54.2, 61.4, 11.0, 28.9, H2),
                          (C0, C1, LOG, 11.0, H3), (26.0, 38.4, 11.0, 18.5, H3)):
    sbox(b, s0, s1, d0, d1, ZB, h, WHITE)
# over the loggia: the upper floors carried on the arcade
for s0, s1, h in ((0.0, TW0, H2), (TW1, C0, H2), (C0, C1, H3), (C1, 61.4, H2)):
    sbox(b, s0, s1, 0.0, LOG, 4.2 if h == H3 else 4.0, h, WHITE)
    b.face([XY(s0, 0.0) + (4.0,), XY(s0, LOG) + (4.0,), XY(s1, LOG) + (4.0,), XY(s1, 0.0) + (4.0,)], SHADE)
    sbox(b, s0, s1, 0.0, LOG, ZB, 0.15, SHADE)                      # the loggia's floor
# string courses and the cornices under the eaves
for s0, s1, h, courses in ((0.0, C0, H2, (4.0,)), (C1, 61.4, H2, (4.0,)), (C0, C1, H3, (4.2, 8.3))):
    for z in courses:
        sbox(b, s0, s1, -0.12, 0.0, z, z + 0.22, TRIM)
    sbox(b, s0 - 0.1, s1 + 0.1, -0.25, 0.0, h - 0.35, h, TRIM)
# the arcade: a bay of arches along the front, the entrance wider; the windows over them
bays = []
for s0, s1 in ((0.0, TW0), (TW1, 61.4)):
    n = round((s1 - s0) / BAY)
    w = (s1 - s0) / n
    for k in range(n):
        bays.append((s0 + k * w, w))
for s, w in bays:
    c = s + w / 2
    mid = C0 <= c <= C1
    if abs(c - ENT) < 1.5 * w + 0.1:
        continue
    on_wall(FRONT_FR, s, 0.0, w / BAY, 1.0, ARCH if mid else ARCH_W, 0.0, depth=LOG / 2.4)
    if mid:
        window(FRONT_FR, c - 0.52, 4.75)
        window(FRONT_FR, c - 0.52, 8.95, h=2.25)
    else:
        window(FRONT_FR, c - 0.52, 4.7)
for s, w in bays:                                                   # over the entrance: the cartouche, windows beside it
    c = s + w / 2
    if abs(c - ENT) < 1.5 * w + 0.1:
        if abs(c - ENT) > 0.5:
            window(FRONT_FR, c - 0.52, 4.75)
        window(FRONT_FR, c - 0.52, 8.95, h=2.25)
# the arcade's back wall: windows and doors in the loggia
BACK_FR = A.frame_of(XY(0.0, LOG), XY(61.4, LOG))[0]
for s, w in bays:
    c = s + w / 2
    window(BACK_FR, c - 0.55, 0.9, 1.1, 2.3)
# the entrance: a wider arch under a cartouche, its doors behind, steps down to the forecourt
EW = 3.6
ew = [w for s, w in bays if abs(s + w / 2 - ENT) < 0.5][0]
for s0, s1 in ((ENT - 1.5 * ew, ENT - EW / 2), (ENT + EW / 2, ENT + 1.5 * ew)):
    sbox(b, s0, s1, -0.25, LOG, ZB, 4.0, WHITE)
R = EW / 2
seg = 10
for k in range(seg):
    a0, a1 = math.pi * k / seg, math.pi * (k + 1) / seg
    xa, za = ENT - R * math.cos(a0), 2.25 + R * math.sin(a0)
    xb, zb = ENT - R * math.cos(a1), 2.25 + R * math.sin(a1)
    b.face([XY(xa, -0.25) + (za,), XY(xb, -0.25) + (zb,), XY(xb, -0.25) + (4.0,), XY(xa, -0.25) + (4.0,)], WHITE)
    b.face([XY(xa, -0.25) + (za,), XY(xa, LOG) + (za,), XY(xb, LOG) + (zb,), XY(xb, -0.25) + (zb,)], SHADE)
    ra = R + 0.22                                                   # the archivolt
    b.face([XY(xa, -0.33) + (za,), XY(xb, -0.33) + (zb,), XY(ENT - ra * math.cos(a1), -0.33) + (2.25 + ra * math.sin(a1),),
            XY(ENT - ra * math.cos(a0), -0.33) + (2.25 + ra * math.sin(a0),)], TRIM)
for sg in (-1, 1):                                                  # the jambs
    xj = ENT + sg * R
    b.face([XY(xj, -0.25) + (0.0,), XY(xj, LOG) + (0.0,), XY(xj, LOG) + (2.25,), XY(xj, -0.25) + (2.25,)], SHADE)
b.face([XY(ENT - R, LOG - 0.02) + (0.0,), XY(ENT + R, LOG - 0.02) + (0.0,), XY(ENT + R, LOG - 0.02) + (4.0,), XY(ENT - R, LOG - 0.02) + (4.0,)], DARK)
# the cartouche over the entrance: a broken pediment round a panel
sbox(b, ENT - 2.4, ENT + 2.4, -0.3, 0.0, 4.9, 5.25, TRIM, skip_bottom=False)
sbox(b, ENT - 1.0, ENT + 1.0, -0.35, 0.0, 5.25, 7.4, TRIM)
sbox(b, ENT - 0.75, ENT + 0.75, -0.4, -0.35, 5.5, 7.1, DARK)
for sg in (-1, 1):
    a, c = ENT + sg * 2.4, ENT + sg * 1.15
    b.face([XY(a, -0.32) + (5.25,), XY(c, -0.32) + (5.25,), XY(c, -0.32) + (6.3,)], TRIM)
for k in range(5):                                                  # the steps
    sbox(b, ENT - 3.4 - 0.4 * k, ENT + 3.4 + 0.4 * k, -0.6 - 0.45 * (k + 1), -0.25, ZB if k == 4 else -0.2 * (k + 1), 0.2 - 0.2 * k, STEPS)
# windows round the back and the ends: the outline counter-clockwise from the east end of the front
OUT = [(61.4, 0.0), (61.4, 28.9), (54.2, 28.9), (54.2, 11.0), (38.4, 11.0), (38.4, 18.5), (26.0, 18.5), (26.0, 11.0),
       (5.45, 11.0), (5.45, 28.7), (0.0, 28.7), (0.0, 0.0)]
for (sa, da), (sb, db) in zip(OUT, OUT[1:]):
    fr, l = A.frame_of(XY(sa, da), XY(sb, db))
    mid = C0 <= (sa + sb) / 2 <= C1 and min(da, db) >= 11.0
    n = max(1, int(l / 3.0))
    for k in range(n):
        sm = (k + 0.5) * l / n
        window(fr, sm - 0.52, 0.9, h=2.2)
        window(fr, sm - 0.52, 4.75 if mid else 4.7)
        if mid:
            window(fr, sm - 0.52, 8.95, h=2.25)
b.done()

# ------------------------------------------------------------------------------------------------ the roofs
PITCH = math.tan(math.radians(26))
for s0, s1, d0, d1, h in ((0.0, C0 + 4.0, 0.0, 11.0, H2), (C1 - 4.0, 61.4, 0.0, 11.0, H2), (0.0, 5.45, 0.0, 28.7, H2), (54.2, 61.4, 0.0, 28.9, H2),
                          (C0, C1, 0.0, 11.0, H3), (26.0, 38.4, 0.0, 18.5, H3)):
    rect = srect(s0, s1, d0, d1)
    r.hip_roof(rect, h, PITCH * (min(s1 - s0, d1 - d0) / 2 + 0.9), 0.9, SLATE, fascia=FASCIA)
# the cupola on the middle ridge, over the entrance
cx, cy = XY(ENT, 5.5)
ridge = H3 + PITCH * (5.5 + 0.9)
r.lathe(cx, cy, [(1.05, ridge - 1.2, WHITE), (1.05, ridge + 0.6, WHITE), (1.15, ridge + 0.6, WHITE), (1.15, ridge + 0.8, TEAL),
                 (0.8, ridge + 0.8, TEAL), (0.8, ridge + 2.4, TEAL), (0.95, ridge + 2.5, TEAL), (0.95, ridge + 2.65, TEAL),
                 (0.75, ridge + 3.0, TEAL), (0.4, ridge + 3.35, TEAL), (0.06, ridge + 3.5, BLACK), (0.03, ridge + 4.3, BLACK),
                 (0.0, ridge + 4.32, BLACK)], seg=8)
for k in range(8):                                                  # louvred openings in the drum
    a = 2 * math.pi * (k + 0.5) / 8
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    w = 0.22
    r.quad((cx + ux * 0.81 - px * w, cy + uy * 0.81 - py * w, ridge + 1.2), (cx + ux * 0.81 + px * w, cy + uy * 0.81 + py * w, ridge + 1.2),
           (cx + ux * 0.81 + px * w, cy + uy * 0.81 + py * w, ridge + 2.1), (cx + ux * 0.81 - px * w, cy + uy * 0.81 - py * w, ridge + 2.1), DARK)
r.done()

# ------------------------------------------------------------------------------------------------ the clock tower
D0, D1 = -0.8, TW1 - TW0 - 0.8                                      # it stands 0.8 m proud of the front
SH = 19.4                                                           # the shaft's cornice
sbox(tw, TW0, TW1, D0, D1, ZB, SH, WHITE)
for s0 in (TW0 - 0.08, TW1 - 0.5):                                  # quoins
    for d0 in (D0 - 0.08, D1 - 0.5):
        sbox(tw, s0, s0 + 0.58, d0, d0 + 0.58, 0.0, SH, TRIM)
for z in (4.0, 8.3, 12.5):
    sbox(tw, TW0 - 0.12, TW1 + 0.12, D0 - 0.12, D1 + 0.12, z, z + 0.22, TRIM)
sbox(tw, TW0 - 0.35, TW1 + 0.35, D0 - 0.35, D1 + 0.35, SH, SH + 0.5, TRIM, skip_bottom=False)
# its faces: windows on each floor, the arcade's arch at its foot on the front
faces = [A.frame_of(XY(TW0, D0), XY(TW1, D0))[0], A.frame_of(XY(TW1, D0), XY(TW1, D1))[0],
         A.frame_of(XY(TW1, D1), XY(TW0, D1))[0], A.frame_of(XY(TW0, D1), XY(TW0, D0))[0]]
W6 = TW1 - TW0
for i, fr in enumerate(faces):
    for z, h in ((4.75, 2.3), (9.0, 2.25), (13.6, 2.2)):
        window(fr, W6 / 2 - 0.55, z, 1.1, h)
    if i == 0:
        on_wall(fr, (W6 - BAY) / 2, 0.0, 1.0, 1.0, ARCH_W, 0.0, depth=0.6 / 2.4)
# the clock stage, its dials, the flared eave
CS0, CS1 = SH + 0.5, SH + 5.0
inset = 0.25
sbox(tw, TW0 + inset, TW1 - inset, D0 + inset, D1 - inset, CS0, CS1, WHITE)
for s0 in (TW0 + inset - 0.05, TW1 - inset - 0.45):
    for d0 in (D0 + inset - 0.05, D1 - inset - 0.45):
        sbox(tw, s0, s0 + 0.5, d0, d0 + 0.5, CS0, CS1, TRIM)
cz = (CS0 + CS1) / 2 + 0.1
for fr in faces:
    (o, t, nn) = fr
    sc = W6 / 2
    centre = (o[0] + t[0] * sc + nn[0] * (-inset + 0.06), o[1] + t[1] * sc + nn[1] * (-inset + 0.06))
    seg = 20
    rr = 1.35
    ring = [(centre[0] + t[0] * rr * math.cos(2 * math.pi * k / seg), centre[1] + t[1] * rr * math.cos(2 * math.pi * k / seg),
             cz + rr * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    ring_o = [(centre[0] + t[0] * (rr + 0.15) * math.cos(2 * math.pi * k / seg) + nn[0] * 0.03,
               centre[1] + t[1] * (rr + 0.15) * math.cos(2 * math.pi * k / seg) + nn[1] * 0.03,
               cz + (rr + 0.15) * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    for k in range(seg):
        tw.face([(centre[0], centre[1], cz), ring[k], ring[(k + 1) % seg]], DIAL)
        tw.quad(ring[k], ring_o[k], ring_o[(k + 1) % seg], ring[(k + 1) % seg], BLACK)
    for h in range(12):                                             # the hour marks
        a = 2 * math.pi * h / 12
        rm = 1.12
        ux, uz = math.sin(a), math.cos(a)
        p = (centre[0] + t[0] * rm * ux + nn[0] * 0.02, centre[1] + t[1] * rm * ux + nn[1] * 0.02, cz + rm * uz)
        q = (centre[0] + t[0] * (rm - 0.2) * ux + nn[0] * 0.02, centre[1] + t[1] * (rm - 0.2) * ux + nn[1] * 0.02, cz + (rm - 0.2) * uz)
        w = 0.05
        tw.quad((p[0] - t[0] * w * uz, p[1] - t[1] * w * uz, p[2] + w * ux), (p[0] + t[0] * w * uz, p[1] + t[1] * w * uz, p[2] - w * ux),
                (q[0] + t[0] * w * uz, q[1] + t[1] * w * uz, q[2] - w * ux), (q[0] - t[0] * w * uz, q[1] - t[1] * w * uz, q[2] + w * ux), BLACK)
    for ang, ln, w in ((math.radians(-50), 0.65, 0.07), (math.radians(65), 1.0, 0.05)):   # the hands
        ux, uz = math.sin(ang), math.cos(ang)
        e = (centre[0] + t[0] * ln * ux + nn[0] * 0.04, centre[1] + t[1] * ln * ux + nn[1] * 0.04, cz + ln * uz)
        s_ = (centre[0] + nn[0] * 0.04, centre[1] + nn[1] * 0.04, cz)
        tw.quad((s_[0] - t[0] * w * uz, s_[1] - t[1] * w * uz, s_[2] + w * ux), (s_[0] + t[0] * w * uz, s_[1] + t[1] * w * uz, s_[2] - w * ux),
                (e[0] + t[0] * w * uz, e[1] + t[1] * w * uz, e[2] - w * ux), (e[0] - t[0] * w * uz, e[1] - t[1] * w * uz, e[2] + w * ux), BLACK)
# the bell-shaped spire: a flared eave, concave sides up to a railed platform
sc0, dc0 = (TW0 + TW1) / 2, (D0 + D1) / 2
cxs, cys = XY(sc0, dc0)


def square(hw, z):
    return [(*XY(sc0 - hw, dc0 - hw), z), (*XY(sc0 + hw, dc0 - hw), z), (*XY(sc0 + hw, dc0 + hw), z), (*XY(sc0 - hw, dc0 + hw), z)]


E = W6 / 2 + 0.55
tw.loft([square(W6 / 2 - inset, CS1), square(E, CS1 + 0.25), square(E, CS1 + 0.55)], FASCIA)
prof = [(E, CS1 + 0.55), (E - 0.45, CS1 + 0.9), (2.6, CS1 + 1.6), (2.0, CS1 + 2.6), (1.5, CS1 + 3.6), (1.15, CS1 + 4.6), (0.95, CS1 + 5.5),
        (0.85, CS1 + 6.1)]
tw.loft([square(hw, z) for hw, z in prof], SLATE)
PZ = prof[-1][1]
tw.face(square(0.85, PZ)[::-1], DARK)
for k in range(4):                                                  # the platform's railing
    a, c = square(0.85, PZ)[k], square(0.85, PZ)[(k + 1) % 4]
    tw.quad(a, c, (c[0], c[1], PZ + 0.75), (a[0], a[1], PZ + 0.75), IRON)
tw.lathe(cxs, cys, [(0.0, PZ, IRON), (0.05, PZ, IRON), (0.03, PZ + 3.0, IRON), (0.0, PZ + 3.02, IRON)], seg=6)
tw.done()

# ------------------------------------------------------------------------------------------------ the forecourt and the path
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402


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


gd = A.Builder("drape_ad_grounds")
fine(gd, srect(ENT - 15.0, ENT + 15.0, -24.0, -3.3), 0.05, PAVE)
fine(gd, srect(ENT - 1.8, ENT + 1.8, -95.0, -24.0), 0.06, TILES)
for side in (-1, 1):                                                # the path's kerbs, the hedges along the forecourt
    s_ = ENT + side * 1.9
    for k in range(12):
        d0 = -95.0 + k * 71.0 / 12
        sbox(gd, s_ - 0.1, s_ + 0.1, d0, d0 + 71.0 / 12, -0.1, 0.18, KERB)
for s0 in (ENT - 15.0, ENT - 9.5, ENT + 4.0, ENT + 9.5):
    sbox(gd, s0, s0 + 5.5, -3.4, -2.6, -0.1, 0.9, HEDGE)
gd.done()

print(len(PLACE), "instances")
A.instances("perch_ad", PLACE)
A.export("achimota-admin", gpu_instances=True)
