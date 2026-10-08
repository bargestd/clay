"""Black Star Square (Independence Square), Accra: the Black Star Gate, the Independence Arch and the grandstands.

Reference (looked at only, nothing kept; docs/hero/landmarks/notes.md): Wikimedia Commons "Black stars square.jpg",
"Black Star Gate, Accra.jpg", "Independence Square, Korle-Klottey (IMG 20230201 120939).jpg", "The independence square
of Ghana.jpg", "Independence Square, Ghana.JPG", "Outside view of Independence Square, Accra, Ghana.jpg"; for the arch and the stands
(8 Oct, second pass) "The Independence Arch.jpg" (Bambiwa, CC BY 4.0, the front), "Independence Square, Korle-Klottey
(IMG 20230201 124359 1).jpg" (Matti Blume, CC BY-SA 4.0, the back and the three ribs), "Ghanas 50th Independence
Anniversary national parade.jpg" (CC BY 2.0) and "Ghana 54th 2011 Pic003 B004.jpg", "Ghana 54th Pic001 B003.jpg"
(Ben Sutherland, CC BY 2.0) for the stands. Objects named ground-<group>-* stand on the lowest ground under their
group (src/render/landmarks.ts), so the arch and the stands sit on the square's own ground. Outlines and
heights from OSM (blender/sites/black-star-gate.json): the gate way/169866126 with its parts (piers 16 m, star 21-23 m),
the Independence Arch way/169866122 (30 m), the grandstands way/169866121, 123, 124, 125, 127, 128, 129, 130.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/black_star_square.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("black-star-gate")

SAND = A.op("stone", "#c6a676", rough=0.7, wear=0.35)          # the gate's sandstone ashlar
SAND_PLAIN = A.op("precast", "#cbad80", rough=0.75, wear=0.3)   # soffits, entablature band
GRANITE = A.op("stone", "#3b3936", rough=0.5, wear=0.2)
BRONZE = A.op("metal", "#7b6040", rough=0.4, metal=0.8)
STAR = A.op("metal", "#141516", rough=0.35, metal=0.2)
STAR_EDGE = A.op("metal", "#26282a", rough=0.4, metal=0.2)
WHITE = A.op("render", "#ebe7dc", rough=0.75, wear=0.3)
CREAM = A.op("render", "#ecdcb4", rough=0.85, wear=0.3)
GOLD = A.op("acp", "#d6a32e", rough=0.4, metal=0.35)
DARK_GLASS = A.gl("#4a5a63", 0.4)
TIER = A.op("concrete", "#a9a59e", rough=0.95, wear=0.4)
SEAT_RED = A.op("render", "#a5302a", rough=0.6)
STAND_ROOF = A.op("render", "#f0efeb", rough=0.7, wear=0.3)
STEEL = A.op("metal", "#c9cbcd", rough=0.4, metal=0.85)


def ring_torus(b: A.Builder, c, axis_t, axis_n, r=0.55, tube=0.13, seg=14):
    """Bronze wreath ring on a wall: circle of radius r in the wall plane (t, up), tube of square section, centre c."""
    path = []
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg
        path.append((c[0] + axis_t[0] * r * math.cos(a), c[1] + axis_t[1] * r * math.cos(a), c[2] + r * math.sin(a)))
    sec = [(-tube, -tube), (tube, -tube), (tube, tube), (-tube, tube)]
    # offset the ring off the wall along the normal
    path = [(p[0] + axis_n[0] * 0.08, p[1] + axis_n[1] * 0.08, p[2]) for p in path]
    b.sweep(path, sec, BRONZE)


# ------------------------------------------------------------------------------------------------ Black Star Gate
def gate():
    ring = A.outline(S, "w169866126")
    # the long axis (26 m) runs along 169 deg; build in a frame centred on the footprint centroid
    cx = sum(p[0] for p in ring) / len(ring)
    cy = sum(p[1] for p in ring) / len(ring)
    ang = math.radians(169)
    t = (math.sin(ang), math.cos(ang))        # along the gate (towards 169 deg)
    n = (t[1], -t[0])                          # across (towards 259 deg, the west face)
    F = ((cx, cy), t, n)
    W, D = 26.4, 10.0
    hw, hd = W / 2, D / 2
    b = A.Builder("black_star_gate")
    # granite plinth step
    b.obox(F, -hw - 0.6, hw + 0.6, -hd - 0.6, hd + 0.6, -0.6, 0.35, GRANITE)
    # the two solid piers (6 m along, full depth), up to the entablature
    z_ent, z_cor, z_att, z_top = 11.0, 12.9, 13.4, 16.2
    for s0, s1 in ((-hw, -hw + 6.2), (hw - 6.2, hw)):
        b.obox(F, s0, s1, -hd, hd, 0.35, z_ent, SAND)
    # four inner columns (front and back row on each side of the central opening)
    for sc in (-4.9, 4.9):
        for dc in (-hd + 0.9, hd - 0.9):
            b.obox(F, sc - 0.75, sc + 0.75, dc - 0.75, dc + 0.75, 0.35, z_ent, SAND)
    # entablature band over the whole gate (the lettering band), the soffit of the opening, cornice, attic
    b.obox(F, -hw, hw, -hd, hd, z_ent, z_cor, SAND_PLAIN, skip_bottom=False)
    b.obox(F, -hw - 0.55, hw + 0.55, -hd - 0.55, hd + 0.55, z_cor, z_cor + 0.5, SAND, skip_bottom=False)
    b.obox(F, -hw + 0.3, hw - 0.3, -hd + 0.3, hd - 0.3, z_cor + 0.5, z_top, SAND)
    # the recessed "AD 1957" panel on both long faces (a shallow sunk panel reads as a darker frame)
    for side in (-1, 1):
        d = side * (hd - 0.3)
        b.obox(F, -4.2, 4.2, d - 0.02 if side > 0 else d - 0.06, d + 0.06 if side > 0 else d + 0.02, z_att + 0.9, z_att + 2.1, SAND_PLAIN)
    # bronze rings near the top of each pier face and on the column fronts
    up = (0, 0)
    for side in (-1, 1):
        nd = (n[0] * side, n[1] * side)
        for s in (-hw + 0.9, -hw + 5.3, -4.9, 4.9, hw - 5.3, hw - 0.9):
            p = (cx + t[0] * s + n[0] * side * hd, cy + t[1] * s + n[1] * side * hd, 10.1)
            ring_torus(b, p, t, nd)
    for end in (-1, 1):            # the short faces (rings near both corners)
        nt = (t[0] * end, t[1] * end)
        for d in (-hd + 1.0, hd - 1.0):
            p = (cx + t[0] * end * hw + n[0] * d, cy + t[1] * end * hw + n[1] * d, 10.1)
            ring_torus(b, p, n, nt)
    # white plinth for the star, stepped
    b.obox(F, -4.6, 4.6, -2.2, 2.2, z_top, z_top + 0.7, WHITE)
    b.obox(F, -3.6, 3.6, -1.7, 1.7, z_top + 0.7, z_top + 1.6, WHITE)
    b.done()
    # the black star: 5 points, ~7.4 m tall, faceted (ridges from each point to raised front and back centres)
    st = A.Builder("black_star")
    zc = z_top + 1.6 + 3.3
    R, r = 3.9, 1.6
    rim = []
    for k in range(10):
        rr = R if k % 2 == 0 else r
        a = math.pi / 2 + k * math.pi / 5
        u, v = rr * math.cos(a), rr * math.sin(a)          # u along the gate, v up
        rim.append((cx + t[0] * u, cy + t[1] * u, zc + v))
    for side in (-1, 1):
        apex = (cx + n[0] * side * 0.95, cy + n[1] * side * 0.95, zc)
        for k in range(10):
            a, c = rim[k], rim[(k + 1) % 10]
            tri = [apex, a, c] if side > 0 else [apex, c, a]
            st.face(tri, STAR if k % 2 == 0 else STAR_EDGE)
    st.done()


# ------------------------------------------------------------------------------------------------ helpers
def extrude_sz(b: A.Builder, F, poly, d0, d1, mat, caps=True):
    """A prism from a counter-clockwise polygon in a frame's (s, z) plane, between d0 and d1 across."""
    (ox, oy), (tx, ty), (nx, ny) = F
    P = lambda s, d, z: (ox + tx * s + nx * d, oy + ty * s + ny * d, z)
    flip = (tx * ny - ty * nx) < 0
    face = lambda pts: b.face(pts[::-1] if flip else pts, mat)
    if caps:
        face([P(s_, d1, z) for s_, z in poly][::-1])
        face([P(s_, d0, z) for s_, z in poly])
    for k in range(len(poly)):
        (sa, za), (sb, zb) = poly[k], poly[(k + 1) % len(poly)]
        face([P(sa, d1, za), P(sb, d1, zb), P(sb, d0, zb), P(sa, d0, za)])


def star_face(b: A.Builder, c, t, n, R, z, mat, r_ratio=0.4, out=0.0):
    """A flat five-pointed star standing in the plane (t, up), facing n."""
    pts = []
    for k in range(10):
        rr = R if k % 2 == 0 else R * r_ratio
        a = math.pi / 2 + k * math.pi / 5
        pts.append((c[0] + t[0] * rr * math.cos(a) + n[0] * out, c[1] + t[1] * rr * math.cos(a) + n[1] * out, z + rr * math.sin(a)))
    ctr = (c[0] + n[0] * out, c[1] + n[1] * out, z)
    flip = (t[0] * n[1] - t[1] * n[0]) > 0
    for k in range(10):
        tri = [ctr, pts[k], pts[(k + 1) % 10]]
        b.face(tri[::-1] if flip else tri, mat)


def disc_face(b: A.Builder, c, t, n, r, z, mat, out=0.0, seg=20):
    """A flat disc standing in the plane (t, up), facing n."""
    pts = [(c[0] + t[0] * r * math.cos(2 * math.pi * k / seg) + n[0] * out, c[1] + t[1] * r * math.cos(2 * math.pi * k / seg) + n[1] * out,
            z + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    flip = (t[0] * n[1] - t[1] * n[0]) > 0
    b.face(pts[::-1] if flip else pts, mat)


# ------------------------------------------------------------------------------------------------ Independence Arch
ARCH_SAND = A.op("render", "#c4a27a", rough=0.75, wear=0.35)     # the ribs and the legs
DECK_SAND = A.op("render", "#cdb183", rough=0.75, wear=0.35)
PAVING = A.op("concrete", "#bdb6a8", rough=0.9, wear=0.45)     # slabs and fascias
WALL_CREAM = A.op("render", "#e7e1d3", rough=0.8, wear=0.3)
MAROON = A.op("render", "#5e2b26", rough=0.6, wear=0.3)
RAIL = A.op("metal", "#e9e9e4", rough=0.5, metal=0.4)
STEEL_DARK = A.op("metal", "#3d4044", rough=0.5, metal=0.8)
EMBLEM = A.op("metal", "#a8863f", rough=0.45, metal=0.7)
WIN = A.gl("#3b4a52", 0.35)


def independence_arch():
    """The Independence Arch (1961): a stand of two decks between two sloping legs, carrying three parallel arch ribs
    that rise through the upper decks to 30 m. Front (towards the square): the open VIP level under the roof, the lower
    stand on square piers, a steel tripod with a ring carrying the black star. Back: the upper decks closed, with small
    square windows."""
    # rectangle corners from the outline: (23.1,-275.3) (26.6,-292.5) (76.3,-282.5) (72.8,-265.3)
    c0, c1 = (24.85, -283.9), (74.55, -273.9)      # mid-points of the short ends
    cx, cy = (c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2
    ang = math.radians(79)
    t = (math.sin(ang), math.cos(ang))             # along the stand (towards 79 deg)
    n = (-t[1], t[0])                               # towards the square (348 deg)
    F = ((cx, cy), t, n)
    P = lambda s_, d, z: (cx + t[0] * s_ + n[0] * d, cy + t[1] * s_ + n[1] * d, z)
    L, D = 50.7, 17.6
    hl, hd = L / 2, D / 2
    Z_UD0, Z_UD1 = 11.6, 14.2                     # upper deck slab
    Z_RF0, Z_RF1 = 19.6, 21.6                     # roof slab
    Z_LD0, Z_LD1 = 4.9, 6.7                       # lower stand deck
    b = A.Builder("ground-arch-main")
    # base: a low granite platform and steps towards the square
    b.obox(F, -hl + 1.5, hl - 1.5, -hd + 1.0, hd - 0.5, -1.0, 0.3, PAVING)
    for k in range(3):
        b.obox(F, -9 - k, 9 + k, hd - 0.5, hd + 0.4 + k * 0.9, -1.0, 0.3 - 0.1 * k, PAVING)
    # the legs: one solid wedge at each end, the inner face upright, the outer sloping out to the ground
    for e in (-1, 1):
        poly = [(14.0, -1.0), (22.9, -1.0), (19.4, Z_UD0), (14.0, Z_UD0)]
        if e < 0:
            poly = [(-sv, z) for sv, z in poly][::-1]
        extrude_sz(b, F, poly, -hd + 1.4, hd - 1.4, ARCH_SAND)
    # lower stand between the legs: deck on square piers, maroon seating rising to the back, balustrade, emblem
    b.obox(F, -14.0, 14.0, -5.5, 6.8, Z_LD0, Z_LD1, DECK_SAND, skip_bottom=False)
    for sv in (-10.5, -3.5, 3.5, 10.5):
        for d in (-4.0, 5.2):
            b.obox(F, sv - 0.9, sv + 0.9, d - 0.9, d + 0.9, -1.0, Z_LD0, DECK_SAND)
    for k in range(4):
        d1 = 3.6 - k * 1.5
        b.obox(F, -13.0, 13.0, d1 - 1.5, d1, Z_LD1, Z_LD1 + 0.45 * (k + 1), MAROON if k % 2 == 0 else DECK_SAND)
    b.obox(F, -13.9, 13.9, 6.55, 6.75, Z_LD1, Z_LD1 + 1.0, RAIL)
    disc_face(b, P(0, 6.8, 0), t, n, 0.85, (Z_LD0 + Z_LD1) / 2, EMBLEM, out=0.04)
    # upper deck: thick fascia slab over the whole length, cantilevered past the legs
    b.obox(F, -hl, hl, -hd, hd, Z_UD0, Z_UD1, DECK_SAND, skip_bottom=False)
    b.obox(F, -hl - 0.1, hl + 0.1, hd - 0.05, hd + 0.1, Z_UD0 + 0.3, Z_UD0 + 0.6, WALL_CREAM)  # drip line
    # the back half closed: rooms with small square windows towards the land, a glazed loggia in the middle
    b.obox(F, -hl + 0.6, hl - 0.6, -hd + 0.4, -2.6, Z_UD1, Z_RF0, DECK_SAND)
    bk0, bk1 = P(-hl + 0.6, -hd + 0.4, 0)[:2], P(hl - 0.6, -hd + 0.4, 0)[:2]
    bf, bl = A.frame_of(bk0, bk1)                   # the back face, outward to the land
    for z0, z1 in ((14.9, 16.1), (17.4, 18.6)):
        for k in range(15):
            sv = 2.4 + k * (bl - 4.8) / 14
            if abs(sv - bl / 2) < 6.5:
                continue
            b.obox(bf, sv - 0.6, sv + 0.6, -0.02, 0.06, z0 - 0.1, z1 + 0.1, WALL_CREAM)
            b.obox(bf, sv - 0.5, sv + 0.5, 0.0, 0.08, z0, z1, WIN)
    b.obox(bf, bl / 2 - 6.0, bl / 2 + 6.0, -1.6, 0.05, Z_UD1, Z_RF0 - 0.6, WIN)               # loggia glazing, set back
    b.obox(bf, bl / 2 - 6.0, bl / 2 + 6.0, 0.0, 0.1, Z_UD1, Z_UD1 + 1.1, RAIL)
    # the front: the open VIP level, cream back wall, the central box and the box to the east
    b.obox(F, -hl + 0.6, hl - 0.6, -2.6, -2.4, Z_UD1, Z_RF0, WALL_CREAM)
    b.obox(F, -5.0, 5.0, -2.4, 2.0, Z_UD1, 18.1, WALL_CREAM)
    b.obox(F, -4.2, 4.2, 2.0, 2.08, 15.5, 17.4, WIN)
    b.obox(F, -5.4, 5.4, -2.4, 2.6, 18.1, 18.4, DECK_SAND, skip_bottom=False)                  # its canopy
    b.obox(F, 6.5, 13.5, -2.4, 0.6, Z_UD1, 18.6, WALL_CREAM)
    for sv in (8.2, 11.8):
        b.obox(F, sv - 1.4, sv + 1.4, 0.6, 0.68, 15.4, 17.8, WIN)
    b.obox(F, -hl + 0.4, hl - 0.4, hd - 0.4, hd - 0.2, Z_UD1, Z_UD1 + 1.05, RAIL)              # balustrade
    for sv in [-hl + 0.6 + k * 2.0 for k in range(26)]:
        b.obox(F, sv - 0.05, sv + 0.05, hd - 0.4, hd - 0.2, Z_UD1, Z_UD1 + 1.05, STEEL_DARK)
    # roof: a deep slab with a fascia, a lighter band at the top, masts
    b.obox(F, -hl, hl, -hd, hd, Z_RF0, Z_RF1, DECK_SAND, skip_bottom=False)
    b.obox(F, -hl - 0.05, hl + 0.05, -hd - 0.05, hd + 0.05, Z_RF1 - 0.45, Z_RF1, WALL_CREAM)
    for sv in (-6.0, 0.0, 6.0):
        x, y, _ = P(sv, hd - 1.0, 0)
        b.sweep([(x, y, Z_RF1), (x, y, Z_RF1 + 5.0)], [(-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05)], RAIL)
    b.done()
    # three parallel arch ribs: one ellipse (half-span 16.3 m at the ground, 32 m high) in three planes across the
    # depth, rising from the legs through the upper deck and the roof
    ar = A.Builder("ground-arch-ribs")
    a_, H = 16.3, 32.0                            # crown ~33 m: the front photo, scaled by the 50.7 m deck
    th0 = math.asin(Z_UD0 / H)
    for d in (-6.2, 0.0, 6.2):
        path = []
        for k in range(41):
            th = th0 + (math.pi - 2 * th0) * k / 40
            path.append(P(-a_ * math.cos(th), d, H * math.sin(th)))
        ar.sweep(path, [(-0.8, -0.95), (0.8, -0.95), (0.8, 0.95), (-0.8, 0.95)], ARCH_SAND, side_axis=(n[0], n[1], 0))
    ar.done()
    # the star on its tripod: three steel legs from the lower stand to the upper balustrade, a ring, the black star
    sb = A.Builder("ground-arch-star")
    top = P(0, hd + 0.2, Z_UD1 + 0.6)
    for k in range(3):
        a = math.pi / 2 + k * 2 * math.pi / 3
        foot = P(2.4 * math.cos(a), 6.0 + 1.2 * math.sin(a), Z_LD1)
        sb.sweep([foot, top], [(-0.07, -0.07), (0.07, -0.07), (0.07, 0.07), (-0.07, 0.07)], STEEL_DARK)
    ring = [P(1.9 * math.cos(2 * math.pi * k / 24), 6.9 + 0.9 * math.sin(2 * math.pi * k / 24), 10.6) for k in range(25)]
    sb.sweep(ring, [(-0.06, -0.06), (0.06, -0.06), (0.06, 0.06), (-0.06, 0.06)], STEEL_DARK)
    star_face(sb, P(0, hd + 0.3, 0), t, n, 0.95, Z_UD1 + 1.6, STAR, out=0.0)
    star_face(sb, P(0, hd + 0.26, 0), t, (-n[0], -n[1]), 0.95, Z_UD1 + 1.6, STAR, out=0.0)
    sb.done()


# ------------------------------------------------------------------------------------------------ grandstands
SQUARE_CENTRE = (30.0, -165.0)
STAND_CREAM = A.op("render", "#ebe4d3", rough=0.8, wear=0.35)
STAND_CONC = A.op("concrete", "#9a958c", rough=0.95, wear=0.45)
STRIPE_RED = A.op("render", "#c1272d", rough=0.6, wear=0.2)
STRIPE_GOLD = A.op("render", "#e9b31c", rough=0.6, wear=0.2)
STRIPE_GREEN = A.op("render", "#1f7a3a", rough=0.6, wear=0.2)
SEAT_GREY = A.op("render", "#aaa69e", rough=0.7, wear=0.3)
DOORWAY = A.op("render", "#2c2a28", rough=0.9)


CLOCK_WHITE = A.op("render", "#f2efe6", rough=0.6, wear=0.2)
STAND_OCHRE = A.op("render", "#d4bb84", rough=0.8, wear=0.4)        # the back box, the posts, the rake's underside
STAND_SHELL = A.op("concrete", "#cbc4b0", rough=0.85, wear=0.55)      # roof, V-fork frames, ribs, columns


def ellipse_arc(cx, cz, rx, rz, a0, a1, n):
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cz + rz * math.sin(math.radians(a0 + (a1 - a0) * k / n)))
            for k in range(n + 1)]


# the stand's cross-section, u metres from the back of the footprint (15.3 m deep) towards the square, z up; from the
# end and back view (Kobina's photo) scaled by the footprint depth, the front from "Ghana 54th 2011 Pic003 B004.jpg"
RT_B, RV, RT_F = (0.0, 10.5), (6.3, 8.9), (15.3, 10.8)      # roof top: back edge, valley, front edge (a butterfly roof)
SLAB = 0.3
# the V-fork frame at each end: two leaning legs meeting under the coat of arms, the roof's V on top, rounded soffits
FORK = ([(0.9, 0.0), (2.1, 0.0), (4.6, 5.8)] + ellipse_arc(6.25, 5.8, 1.65, 1.2, 180, 0, 10)[1:]
        + [(9.2, 0.0), (10.4, 0.0), (9.1, 6.2)] + ellipse_arc(15.3, 6.2, 6.2, 3.4, 180, 90, 10)[1:]
        + [RT_F, RV, RT_B] + ellipse_arc(0.0, 6.2, 3.4, 3.5, 90, 0, 10))
# a transverse rib under the roof: haunched down to the valley beam
RIB = (ellipse_arc(0.0, 7.6, 5.6, 2.0, 90, 0, 8) + ellipse_arc(15.3, 7.6, 8.3, 2.3, 180, 90, 10)
       + [(RT_F[0], RT_F[1] - SLAB), (RV[0], RV[1] - SLAB), (RT_B[0], RT_B[1] - SLAB)])
ROWS, RD, RH, Z_ROW0 = 11, 0.86, 0.39, 1.2
U_FRONT = 12.4                                              # front edge of the first row; the rake rises to the back


def rake_z(u: float) -> float:
    return Z_ROW0 + (U_FRONT - u) / RD * RH


def grandstand(osm_id: str, red: bool = False):
    """A grandstand of the square (1961): concrete tiers raked up from the parade ground to a cantilevered back box on
    posts and triangular fins; over them a butterfly roof, carried along its valley by columns whose heads flare into
    haunches (an arcade, seen from the front) and at each end by a V-fork frame, two leaning legs meeting under the coat
    of arms with the roof's V on top; haunched ribs under the roof; the fascias and the forks painted red over gold over
    green, the black star in the middle of the front fascia."""
    ring = A.outline(S, osm_id)
    best = None
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        fr, l = A.frame_of(a, c)
        if l < 30:
            continue
        mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        (ox, oy), tt, nn = fr
        if (SQUARE_CENTRE[0] - mid[0]) * nn[0] + (SQUARE_CENTRE[1] - mid[1]) * nn[1] > 0:
            best = (fr, l)
    fr, L = best
    (ox, oy), tt, nn = fr
    depth = 15.3
    back = ((ox - nn[0] * depth, oy - nn[1] * depth), tt, nn)       # s along the stand, d (= u) from the back to the square
    (bx, by) = back[0]
    P = lambda s_, d, z: (bx + tt[0] * s_ + nn[0] * d, by + tt[1] * s_ + nn[1] * d, z)
    # a frame for cross-section polygons (u, z), extruded along the stand from s0
    XS = lambda s0: ((bx + tt[0] * s0, by + tt[1] * s0), nn, tt)
    b = A.Builder(f"ground-{osm_id}-stand")
    seat = SEAT_RED if red else SEAT_GREY
    BAYS = 6
    cols = [L * k / BAYS for k in range(1, BAYS)]               # valley columns, also the aisles and the raking beams
    # tiers: stepped slabs on raking beams, open underneath
    for k in range(ROWS):
        d1 = U_FRONT - k * RD
        d0 = d1 - RD
        zt = Z_ROW0 + k * RH
        b.obox(back, 0.9, L - 0.9, d0, d1, zt - 0.55, zt, STAND_CONC, skip_bottom=False)
        edges = [0.9] + [x for a in cols for x in (a - 0.6, a + 0.6)] + [L - 0.9]
        for s0, s1 in zip(edges[::2], edges[1::2]):
            b.obox(back, s0 + 0.05, s1 - 0.05, d0 + 0.38, d1 - 0.06, zt, zt + 0.4, seat)
    for sc in [1.2] + cols + [L - 1.2]:
        rb = [(U_FRONT, Z_ROW0 - 0.5), (U_FRONT, Z_ROW0 - 0.55 - 0.9), (U_FRONT - ROWS * RD, rake_z(U_FRONT - ROWS * RD) - 1.45),
              (U_FRONT - ROWS * RD, rake_z(U_FRONT - ROWS * RD) - 0.5)]
        extrude_sz(b, XS(sc - 0.25), rb[::-1], 0.0, 0.5, STAND_OCHRE)                          # raking beam
        for u in (5.0, 9.0):
            b.obox(back, sc - 0.25, sc + 0.25, u - 0.25, u + 0.25, -1.0, rake_z(u) - 1.4, STAND_OCHRE)
    b.obox(back, 0.9, L - 0.9, U_FRONT, U_FRONT + 0.25, -1.0, Z_ROW0 + 1.0, STAND_OCHRE)        # front parapet
    # the back: a box cantilevered over a row of posts with triangular fins; its top is the back gallery
    top_u = U_FRONT - ROWS * RD
    zg = rake_z(top_u)
    b.obox(back, 0.0, L, 0.3, top_u, 3.1, zg, STAND_OCHRE, skip_bottom=False)
    b.obox(back, 0.0, L, 0.3, 0.6, zg, zg + 1.0, STAND_OCHRE)
    n_posts = int(L / 1.8)
    for k in range(n_posts + 1):
        sv = 0.4 + (L - 0.8) * k / n_posts
        b.obox(back, sv - 0.15, sv + 0.15, 2.0, 2.6, -1.0, 3.1, STAND_OCHRE)              # the box overhangs them by 1.7 m
        if k % 2 == 0:
            extrude_sz(b, XS(sv - 0.15), [(2.0, -1.0), (2.0, 2.4), (0.3, -1.0)][::-1], 0.0, 0.3, STAND_OCHRE)
    # the V-fork frames at both ends, with the coat of arms and the stripes on their outer faces
    for s0, out in ((0.0, -1), (L - 0.9, 1)):
        extrude_sz(b, XS(s0), FORK, 0.0, 0.9, STAND_SHELL)
        sf = s0 if out < 0 else s0 + 0.9
        Q = lambda u, z: P(sf + out * 0.03, u, z)
        o = (tt[0] * out, tt[1] * out)
        disc_face(b, P(sf, 6.3, 0), nn, o, 0.62, 8.0, CLOCK_WHITE, out=0.0)
        disc_face(b, P(sf + out * 0.02, 6.3, 0), nn, o, 0.48, 8.0, EMBLEM, out=0.0)
        for (ua, za), (ub, zb), lo, hi in ((RT_B, RV, 0.0, 5.55), (RV, RT_F, 7.05, 15.3)):
            for off, mat in ((0.25, STRIPE_RED), (0.47, STRIPE_GOLD), (0.69, STRIPE_GREEN)):
                zt0 = lambda u: za + (zb - za) * (u - ua) / (ub - ua) - off
                pts = [Q(lo, zt0(lo)), Q(hi, zt0(hi)), Q(hi, zt0(hi) - 0.2), Q(lo, zt0(lo) - 0.2)]
                b.face(pts, mat)
        for u0, u1 in ((4.3, 5.55), (7.05, 8.3)):                                     # the dark lines either side
            b.face([Q(u0, 7.97), Q(u1, 7.94), Q(u1, 8.06), Q(u0, 8.03)], STAR)
    # the roof: two slabs meeting at the valley, edge beams with the stripes, ribs underneath
    for (ua, za), (ub, zb) in ((RT_B, RV), (RV, RT_F)):
        top = [P(0.0, ua, za), P(L, ua, za), P(L, ub, zb), P(0.0, ub, zb)]
        bot = [P(0.0, ua, za - SLAB), P(L, ua, za - SLAB), P(L, ub, zb - SLAB), P(0.0, ub, zb - SLAB)]
        b.face(top, STAND_SHELL)
        b.face(bot[::-1], STAND_SHELL)
    for (u, z), sgn in ((RT_B, -1), (RT_F, 1)):
        b.obox(back, 0.0, L, u - 0.35 if sgn > 0 else u, u if sgn > 0 else u + 0.35, z - 0.9, z, STAND_SHELL, skip_bottom=False)
        for off, mat in ((0.2, STRIPE_RED), (0.4, STRIPE_GOLD), (0.6, STRIPE_GREEN)):
            uu = u + sgn * 0.02
            b.obox(back, 0.0, L, min(u, uu), max(u, uu), z - off - 0.2, z - off, mat)
    c = P(L / 2, RT_F[0] + 0.05, 0)
    disc_face(b, c, tt, nn, 0.42, RT_F[1] - 0.5, CLOCK_WHITE, out=0.0)
    star_face(b, c, tt, nn, 0.32, RT_F[1] - 0.5, STAR, out=0.02)
    n_ribs = int(L / 4.2)
    for k in range(1, n_ribs):
        extrude_sz(b, XS(L * k / n_ribs - 0.18), RIB, 0.0, 0.36, STAND_SHELL)
    # the valley beam and its columns: flared heads along the stand make the arcade seen from the front
    b.obox(back, 0.9, L - 0.9, 5.6, 7.0, 7.3, RV[1] - SLAB, STAND_SHELL, skip_bottom=False)
    ZS, ZH, CW, HX = 5.6, 7.3, 0.35, 2.6
    for sc in cols:
        z0 = rake_z(6.3) - 0.5
        prof = ([(sc - CW, z0), (sc + CW, z0), (sc + CW, ZS)]
                + [(sc + CW + HX * (1 - math.cos(math.pi / 2 * j / 8)), ZS + (ZH - ZS) * math.sin(math.pi / 2 * j / 8)) for j in range(1, 9)]
                + [(sc - CW - HX * (1 - math.cos(math.pi / 2 * j / 8)), ZS + (ZH - ZS) * math.sin(math.pi / 2 * j / 8)) for j in range(8, 0, -1)]
                + [(sc - CW, ZS)])
        extrude_sz(b, back, prof, 5.95, 6.65, STAND_SHELL)
    b.done()


gate()
independence_arch()
for sid in ("w169866121", "w169866124", "w169866125"):
    grandstand(sid)
for sid in ("w169866123", "w169866127", "w169866128"):
    grandstand(sid, red=(sid == "w169866123"))
grandstand("w169866129")
grandstand("w169866130", red=True)
A.export("black-star-square")
