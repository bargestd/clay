"""Black Star Square (Independence Square), Accra: the Black Star Gate, the Independence Arch and the grandstands.

Reference (looked at only, nothing kept; docs/hero/landmarks/notes.md): Wikimedia Commons "Black stars square.jpg",
"Black Star Gate, Accra.jpg", "Independence Square, Korle-Klottey (IMG 20230201 120939).jpg", "The independence square
of Ghana.jpg", "Independence Square, Ghana.JPG", "Outside view of Independence Square, Accra, Ghana.jpg". Outlines and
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


# ------------------------------------------------------------------------------------------------ Independence Arch
def independence_arch():
    ring = A.outline(S, "w169866122")
    # main rectangle: long axis along 79 deg (50.7 m), depth along 168 deg (17.6 m); faces the square at 348 deg
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    # rectangle corners from the outline: (23.1,-275.3) (26.6,-292.5) (76.3,-282.5) (72.8,-265.3)
    c0, c1 = (24.85, -283.9), (74.55, -273.9)      # mid-points of the short ends
    cx, cy = (c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2
    ang = math.radians(79)
    t = (math.sin(ang), math.cos(ang))             # along the stand (towards 79 deg)
    n = (-t[1], t[0])                               # towards the square (348 deg)
    F = ((cx, cy), t, n)
    L, D = 50.7, 17.6
    hl, hd = L / 2, D / 2
    b = A.Builder("independence_arch")
    stand = 21.5                                   # half-width of the stand between the inclined legs
    b.obox(F, -stand - 1, stand + 1, -hd, hd + 1.0, -0.6, 1.2, GRANITE)                # plinth
    b.obox(F, -stand, stand, -hd + 1.5, hd - 3.0, 1.2, 6.0, CREAM)                    # ground storey
    b.obox(F, -6, 6, hd - 3.0, hd + 1.8, 1.2, 1.5, GRANITE)                           # dais steps in front
    # deck slabs with gold fascias, cantilevered towards the square
    decks = [(6.0, 0.9), (11.2, 0.9), (16.4, 1.4)]
    for z, th in decks:
        b.obox(F, -stand - 0.5, stand + 0.5, -hd, hd + 2.5, z, z + th, CREAM, skip_bottom=False)
        b.obox(F, -stand - 0.55, stand + 0.55, hd + 2.5, hd + 2.56, z + 0.15, z + th - 0.1, GOLD)
    # level 2: recessed VIP lounge (dark glass) behind slender columns; level 3: open stand under the roof
    b.obox(F, -14, 14, -hd + 2.0, hd - 2.5, 6.9, 11.2, CREAM)
    gb = A.Builder("independence_arch_glass")
    gb.obox(F, -9, 9, hd - 2.52, hd - 2.48, 7.6, 10.4, DARK_GLASS)
    gb.done()
    for s in [-20 + 4 * k for k in range(11)]:
        b.obox(F, s - 0.35, s + 0.35, hd + 1.2, hd + 1.9, 6.9, 11.2, CREAM)
        b.obox(F, s - 0.3, s + 0.3, hd + 1.2, hd + 1.8, 12.1, 16.4, CREAM)
    b.obox(F, -stand, stand, -hd, -hd + 1.2, 6.9, 16.4, CREAM)                         # back wall of the upper levels
    # tiered seating on level 3
    for k in range(5):
        b.obox(F, -18, 18, -hd + 1.2 + k * 1.6, -hd + 1.2 + (k + 1) * 1.6, 12.1, 12.1 + (5 - k) * 0.45, TIER)
    # the inclined legs at both ends: thick slanted piers from the roof ends down to the ground
    for e in (-1, 1):
        for dd in (-hd + 0.5, hd - 0.5):
            top = (cx + t[0] * e * (hl - 0.8) + n[0] * dd, cy + t[1] * e * (hl - 0.8) + n[1] * dd, 17.8)
            foot = (cx + t[0] * e * (stand + 0.6) + n[0] * dd, cy + t[1] * e * (stand + 0.6) + n[1] * dd, 0.0)
            b.sweep([foot, top], [(-0.8, -0.7), (0.8, -0.7), (0.8, 0.7), (-0.8, 0.7)], CREAM)
    # roof slab spanning to the legs, gold band
    b.obox(F, -hl, hl, -hd - 1.0, hd + 3.0, 17.8, 19.0, CREAM, skip_bottom=False)
    b.obox(F, -hl - 0.05, hl + 0.05, hd + 3.0, hd + 3.06, 18.0, 18.8, GOLD)
    b.obox(F, -hl - 0.05, hl + 0.05, -hd - 1.06, -hd - 1.0, 18.0, 18.8, GOLD)
    b.done()
    # the white arch over it: a half-ellipse springing from the roof ends, rising to 30 m
    a, rise, z0 = hl - 3.0, 11.0, 19.0
    path = []
    for k in range(33):
        th = math.pi * k / 32
        s = -a * math.cos(th)
        z = z0 + rise * math.sin(th)
        path.append((cx + t[0] * s, cy + t[1] * s, z))
    ar = A.Builder("independence_arch_white")
    ar.sweep(path, [(-1.3, -1.1), (1.3, -1.1), (1.3, 1.1), (-1.3, 1.1)], WHITE, side_axis=(n[0], n[1], 0))
    ar.done()


# ------------------------------------------------------------------------------------------------ grandstands
SQUARE_CENTRE = (30.0, -165.0)


def grandstand(osm_id: str, red: bool = False):
    ring = A.outline(S, osm_id)
    # the long edge facing the square
    best = None
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        fr, l = A.frame_of(a, c)
        if l < 30:
            continue
        mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        (ox, oy), tt, nn = fr
        to_c = (SQUARE_CENTRE[0] - mid[0], SQUARE_CENTRE[1] - mid[1])
        if to_c[0] * nn[0] + to_c[1] * nn[1] > 0 and (best is None or True):
            best = (fr, l)
    fr, L = best
    (ox, oy), tt, nn = fr
    # depth into the stand = against the outward normal; local d grows towards the square from the back
    depth = 15.3
    back = ((ox - nn[0] * depth, oy - nn[1] * depth), tt, nn)
    b = A.Builder(f"stand_{osm_id}")
    rows = 8
    seat = SEAT_RED if red else TIER
    for k in range(rows):
        d0 = depth - 2.2 - k * 1.45
        b.obox(back, 0.4, L - 0.4, d0 - 1.45, d0, 0, 0.9 + k * 0.55, seat if k % 2 == 0 else TIER)
    b.obox(back, 0, L, depth - 2.2, depth, 0, 1.0, TIER)                       # front walkway
    b.obox(back, 0, L, depth - 0.25, depth, 1.0, 2.1, WHITE)                    # front parapet
    b.obox(back, 0, L, 0, 0.5, 0, 5.4, WHITE)                                   # back wall
    for e in (0, L):                                                            # end walls
        b.obox(back, e - 0.25 if e else 0, e if e else 0.25, 0, depth - 2.2, 0, 5.4, WHITE)
    # roof slab on slender columns (front row and back row)
    for s in [1.0 + k * (L - 2.0) / 6 for k in range(7)]:
        b.obox(back, s - 0.2, s + 0.2, 0.3, 0.7, 0, 8.2, STEEL)
        b.obox(back, s - 0.18, s + 0.18, depth - 1.0, depth - 0.64, 1.0, 7.8, STEEL)
    b.obox(back, -0.6, L + 0.6, -0.5, depth + 1.8, 7.8, 8.4, STAND_ROOF, skip_bottom=False)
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
