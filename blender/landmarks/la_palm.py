"""La-Palm Royal Beach Hotel, La, Accra (the resort in its palm grove between La Road and the sea): the main building, the sixteen hexagonal chalets, the lagoon pool, the African village by the sea, the events
marquee, the gardens to the beach and the sea fence. The gate on La Road is its own landmark (la_palm_gate.py) and is
kept clear of: nothing is drawn or planted in its box.

References (looked at only; notes and images in the session's scratchpad, ref_iconic2/la-palm/notes.md):
- Satellite: Google (2026, z19-z21) and Esri (z18-z19) with OSM's outlines: every plan here is read from them.
- Commons "La-Palm Royal Beach Hotel 02.jpg", "04.jpg", "05.jpg" (daSupremo, 26 Oct 2022, CC BY-SA 4.0): the gate, the
  conference hall's north face (marble ground storey, glazed upper storey, the tile roof on a blue fascia), a car park.
- Street View on La Road through the gate (Aug 2024): the hall's north face, its eaves ~10 m and ridge ~13 m (scaled
  from the gate tower at a known distance).
- Visitors' photospheres on the grounds (Google Maps, Oct and Dec 2018, look only): the south faces from the big lawn,
  the glazed south-east pavilion and its spired tower, the restaurant terraces on salmon podiums, the village's thatched
  huts and red mud tower, the beach gazebos, a chalet across the lawn, the sea fence.
- Visitors' photos on Google Maps (Oct 2026, look only): the pool, its arched white footbridge, the pool bar, the comb
  of roofs over the restaurant, the corner turret.

Plan: OSM's outlines (the main building, way 175996170; the chalets) and the satellite, in the site's metres. The main
building is laid out on a 60-degree grid: wing A runs at +29.7 deg, wing B at -29.2 deg, the hall is three sides of a
hexagon (outer radius 31 m round (4.8, 21.3), wings 18.6 m deep), the chalets, kiosks and pavilions are hexagons.
Heights: from the photos (the billboards on La Road show over the wings from the lawn; the hall from the gate).

- The chalets: sixteen hexagons ~28 m across on OSM's outlines (the eaves), twelve in three columns west of the main
  building and four in the east grove: one tall storey of rooms on a raised terrace with a low white parapet, three
  sliding doors in each face, a terracotta roof in two tiers (17 and 24 deg) with a ring of vents between them (the
  satellite's step shadow, ~0.7 m) and a small louvred lantern on top. Drawn into the merged mesh per placement, each
  its own ground group (see below).
- The main building: the west wing along the pool, wing A and wing B: one tall storey under steep hipped roofs (eaves
  4.4 m, ridges ~9.6 m) with small hipped vents in two rows (the satellite's dark triangles, ~12 m apart); the corner
  block where the west wing meets wing A in two storeys with the hexagonal turret (pent roof, lantern, green-grey
  spire); the restaurant on the pool under a comb of five pitched bays, glazed to the deck; the lobby in three storeys
  under a band of tiles round a pale low middle (the satellite's pale roof); the north-west block and the entrance block
  on the car park; the service yard; two hexagonal kiosks at the porte-cochere; three hexagonal restaurant pavilions on
  salmon podiums with railings and raised lanterns; the conference hall (eaves 9.6 m, a ribbed tile roof with dark
  ribs, a marble ground storey and a glazed upper storey standing out on its outer faces, three rows of windows on its
  court); its service court with low white buildings, a red-roofed block and four water tanks; the timber pergola over
  the terrace south of the court; the south-east pavilion (an elongated hexagon, OSM's corners) with its glazed upper
  storey and balcony, and the spired tower beside it; the honeycomb of seven hexagonal pyramids to the north-east and
  its grey-roofed annex.
- The pool: the water traced from Google's imagery (smoothed), two basins round a planted tongue, a stone coping, the
  red-tiled deck with its white grid (4.2 m), the arched white footbridge, the octagonal pool bar with its curved white
  wall, rock cascades, ten white umbrellas.
- The village by the sea: nine round huts (red-brown walls, a yellow and a black band, tall thatched cones), the red mud
  tower; eight square thatched gazebos along the sea fence, two on the lawn, seven thatched umbrellas.
- The events marquee (64 x 39 m, arched bays) on its green-carpeted platform with a chequered walk.
- The gardens: lawn in 12 m cells (6 m at the edges) that follow the terrain, off the buildings, deck, car parks,
  drives, forecourt and the gate; sandy paths; the sea fence (a low white wall, white posts every 3 m, teal rails) from
  the south-west corner to La Beach. Palms (groves among the chalets, the avenue, round the pool and the lawns, along the
  sea fence), a few broad trees, shrubs and clipped beds go to the game's vegetation and hedges.

Guessed: the wings' and chalets' storey counts and heights (from distant photos; no close view of a chalet), the lobby's
and the north blocks' facades, the courtyard's buildings, the hall's roof pitch, the village huts' sizes (from the
satellite's thatch), the marquee's height. Signs and lettering are left out.

Grounding (checked against the game's own terrain, 22 Oct 2026): every block, chalet and hut is its own ground-mid*
group, standing on the mean of the terrain under its box; where the terrain rises more than that under its walls (it
slopes 2 to 4 m across the main building), the block is raised by LIFT so the terrain never covers its floor (walls run
3.6 m below). The pool, its deck and coping are draped, the water 0.08 m over the terrain. Along the sea the game's
terrain is a bluff whose top lies 8 to 20 m inside the fence: the sea wall, the terrace of lawn out to it, the fence,
the beach gazebos and the huts and umbrellas by it are placed at the grounds' level behind (SEA_T). Lawns and paths
hug the terrain (drape_*).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import thatch as TH  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402

A.reset()
LID = "la-palm"
S = A.site(LID)

# ------------------------------------------------------------------------------------------------ looks
WALL = A.op("render", "#ece6da", rough=0.75, wear=0.3)          # cream-white render
WHITE = A.op("render", "#f3f1ea", rough=0.7, wear=0.25)          # white trim, fascias, frames
PLINTH = A.op("render", "#d9d2c4", rough=0.85, wear=0.35)
TILE = A.op("tile", "#c0663f", rough=0.75, wear=0.3)             # terracotta roof tiles
TILE2 = A.op("tile", "#c4846a", rough=0.8, wear=0.35)            # the restaurant's weathered tiles
HALL = A.op("ribbed", "#c98a62", rough=0.6, metal=0.2, wear=0.3)  # the conference hall's ribbed roof (orange from the lawn)
RIB = A.op("metal", "#985238", rough=0.6, metal=0.3)             # its dark ribs
PALE = A.op("concrete", "#cbbfa8", rough=0.85, wear=0.35)        # the lobby's pale low roof
FLAT = A.op("concrete", "#7b766d", rough=0.9, wear=0.4)          # service roofs
BLUE = A.op("metal", "#2f5f9e", rough=0.5, metal=0.3)            # the blue fascia (Commons 04)
MARBLE = A.op("stone", "#d6d4ce", rough=0.45, wear=0.2)          # marble-clad lower storey
LOUVRE = A.op("louvre", "#d8d2c6", rough=0.7)                    # the chalets' vent ring, lanterns
SPIRE = A.op("metal", "#4d5b4c", rough=0.5, metal=0.5)           # the turrets' green-grey spires
GLASS = A.gl("#33424c", 0.42, rooms=True)
GLASS2 = A.gl("#2e3b40", 0.35, rooms=True)                       # the chalets' sliding doors
TANK = A.op("metal", "#c9c9c4", rough=0.5, metal=0.4)
WATER = A.op("glassy", "#2fb0d0", rough=0.04, metal=0.1)          # the pool
COPING = A.op("stone", "#dcd3c2", rough=0.8, wear=0.3)
DECK = A.op("tile", "#a85b40", rough=0.85, wear=0.3)              # the pool deck's red tiles
DECKLINE = A.op("stone", "#ece9e2", rough=0.8, wear=0.3)
ROCK = A.op("stone", "#6d655c", rough=0.95, wear=0.3)
LAWN = A.op("lawn", "#5f8a3a")
LAWN2 = A.op("lawn", "#7c8a48")                                   # the drier lawn under the palms
PATH = A.op("stone", "#cdbd9f", rough=0.9, wear=0.35)            # sandy paths
SAND = A.op("render", "#d8c8a6", rough=0.95, wear=0.2)
STRAW = TH.Straw("#8b7457", 0.55)                                # the thatched cones' straw (src/surface/thatch.ts)
POST = A.op("wood", "#5a4430", rough=0.9)
MUD = A.op("render", "#8a4a2c", rough=0.95, wear=0.3)             # the village's red-brown walls
PAINT = A.op("render", "#d9b24a", rough=0.9, wear=0.3)            # their yellow painted bands
INK = A.op("render", "#2a2422", rough=0.9)                        # and the black ones
TEAL = A.op("metal", "#3f8f8c", rough=0.5, metal=0.4)             # the sea fence's rails
FABRIC = A.op("panel", "#f2f1ec", rough=0.6, wear=0.1)            # the marquee
CARPET = A.op("turf", "#3d6b4a")                                  # its green platform
CHECK = A.op("stone", "#d9d5cc", rough=0.8, wear=0.3)

ZB = -3.6                    # walls run this far below their ground (the game's terrain slopes under the wings)


# ------------------------------------------------------------------------------------------------ 2D helpers
def add(p, q, k=1.0):
    return (p[0] + q[0] * k, p[1] + q[1] * k)


def lerp(p, q, t):
    return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)


def unit(deg):
    return (math.cos(math.radians(deg)), math.sin(math.radians(deg)))


def centroid(r):
    return (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))


def scale_about(r, c, k):
    return [(c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k) for p in r]


def hexring(c, R, rot=0.0, sx=1.0):
    """A hexagon's corners (counter-clockwise), the first at angle `rot` (deg); sx stretches it along rot."""
    out = []
    u, n = unit(rot), unit(rot + 90)
    for k in range(6):
        a = math.radians(60 * k)
        s, t = R * math.cos(a) * sx, R * math.sin(a)
        out.append((c[0] + u[0] * s + n[0] * t, c[1] + u[1] * s + n[1] * t))
    return out


def rect(c, deg, L, W):
    """Rectangle centred at c, its length L along deg, counter-clockwise from the back-left corner."""
    u, n = unit(deg), unit(deg + 90)
    h, w = L / 2, W / 2
    return [add(add(c, u, -h), n, -w), add(add(c, u, h), n, -w), add(add(c, u, h), n, w), add(add(c, u, -h), n, w)]


def frame_pt(o, deg):
    u, n = unit(deg), unit(deg + 90)
    return lambda s, t: (o[0] + u[0] * s + n[0] * t, o[1] + u[1] * s + n[1] * t)


def outward(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = math.hypot(dx, dy) or 1.0
    return (dy / l, -dx / l)


# ------------------------------------------------------------------------------------------------ 3D parts
def walls(b, ring, z0, z1, mat, skip=()):
    n = len(ring)
    for i in range(n):
        if i in skip:
            continue
        a, c = ring[i], ring[(i + 1) % n]
        b.quad((a[0], a[1], z0), (c[0], c[1], z0), (c[0], c[1], z1), (a[0], a[1], z1), mat)


def pane(b, a, c, z0, z1, mat, out=0.04):
    """A flat panel on the wall from a to c (the wall's outside on the right of a->c), `out` metres proud."""
    o = outward(a, c)
    p, q = add(a, o, out), add(c, o, out)
    b.quad((p[0], p[1], z0), (q[0], q[1], z0), (q[0], q[1], z1), (p[0], p[1], z1), mat)


def bands(b, ring, levels, mat=GLASS, margin=1.0, mull=0.0, mullmat=WHITE, edges=None, minlen=3.0):
    """Ribbon windows on every edge (or `edges`): per level (z0, z1) a glass band `margin` in from the corners, with
    white mullions every `mull` metres."""
    n = len(ring)
    for i in range(n):
        if edges is not None and i not in edges:
            continue
        a, c = ring[i], ring[(i + 1) % n]
        L = math.dist(a, c)
        if L < minlen:
            continue
        p, q = lerp(a, c, margin / L), lerp(a, c, 1 - margin / L)
        for z0, z1 in levels:
            pane(b, p, q, z0, z1, mat)
            if mull > 0:
                k = max(1, round((L - 2 * margin) / mull))
                for j in range(1, k):
                    m = lerp(p, q, j / k)
                    d = ((q[0] - p[0]) / (L - 2 * margin) * 0.07, (q[1] - p[1]) / (L - 2 * margin) * 0.07)
                    pane(b, add(m, d, -1), add(m, d, 1), z0, z1, mullmat, out=0.07)


def slab_edges(b, ring, zs, h=0.25, out=0.12, mat=WHITE):
    """White floor-slab bands round a block at the heights zs."""
    for z in zs:
        n = len(ring)
        for i in range(n):
            a, c = ring[i], ring[(i + 1) % n]
            pane(b, a, c, z, z + h, mat, out=out)


def hipq(b, q, z, rise, ov, mat, fascia=WHITE, soffit=WHITE, fh=0.35):
    """Hip roof over a convex quad q (counter-clockwise; q0-q1 and q2-q3 the ends, q1-q2 and q3-q0 the long sides): eaves
    `ov` out, the ridge `rise` over them between the ends' middles moved in by half the width."""
    if math.dist(q[0], q[1]) + math.dist(q[2], q[3]) > math.dist(q[1], q[2]) + math.dist(q[3], q[0]):
        q = q[1:] + q[:1]                                   # the ends are the short sides
    e = A.offset_ring(q, ov)
    m0, m1 = lerp(e[0], e[1], 0.5), lerp(e[2], e[3], 0.5)
    L = math.dist(m0, m1)
    w = (math.dist(e[1], e[2]) + math.dist(e[3], e[0])) / 2 * 0 + (math.dist(e[0], e[1]) + math.dist(e[2], e[3])) / 4
    k = min(0.49, w / L) if L > 1e-6 else 0.5
    r0, r1 = lerp(m0, m1, k), lerp(m0, m1, 1 - k)
    E = [(p[0], p[1], z) for p in e]
    R0, R1 = (r0[0], r0[1], z + rise), (r1[0], r1[1], z + rise)
    b.face([E[0], E[1], R0], mat)
    b.face([E[1], E[2], R1, R0], mat)
    b.face([E[2], E[3], R1], mat)
    b.face([E[3], E[0], R0, R1], mat)
    b.face(E[::-1], soffit)
    if fascia is not None:
        for i in range(4):
            a, c = E[i], E[(i + 1) % 4]
            b.quad((a[0], a[1], z - fh), (c[0], c[1], z - fh), c, a, fascia)
    return e, (r0, r1)


def pyr(b, ring, z, rise, ov, mat, fascia=WHITE, soffit=WHITE, fh=0.3, top=None):
    """Pyramid roof over a convex ring (all hips to its centroid), eaves `ov` out. top=(r, h, mat): a lantern of that
    radius share, h tall, and its own small pyramid."""
    e = A.offset_ring(ring, ov)
    c = centroid(e)
    E = [(p[0], p[1], z) for p in e]
    n = len(E)
    if top is None:
        apex = (c[0], c[1], z + rise)
        for i in range(n):
            b.face([E[i], E[(i + 1) % n], apex], mat)
    else:
        kr, h, lm = top
        inner = [(c[0] + (p[0] - c[0]) * kr, c[1] + (p[1] - c[1]) * kr, z + rise * (1 - kr)) for p in e]
        for i in range(n):
            j = (i + 1) % n
            b.quad(E[i], E[j], inner[j], inner[i], mat)
        up = [(p[0], p[1], p[2] + h) for p in inner]
        for i in range(n):
            j = (i + 1) % n
            b.quad(inner[i], inner[j], up[j], up[i], lm)
        apex = (c[0], c[1], up[0][2] + rise * kr * 1.3)
        cap = [(c[0] + (p[0] - c[0]) * 1.25, c[1] + (p[1] - c[1]) * 1.25, p[2]) for p in up]
        for i in range(n):
            b.face([cap[i], cap[(i + 1) % n], apex], mat)
        b.face(cap[::-1], soffit)
    b.face(E[::-1], soffit)
    if fascia is not None:
        for i in range(n):
            a, c2 = E[i], E[(i + 1) % n]
            b.quad((a[0], a[1], z - fh), (c2[0], c2[1], z - fh), c2, a, fascia)
    return e


def dormers(b, e, ridge, z, rise, every=11.0, w=2.2, h=1.25, d_in=2.4, mat=TILE, face=LOUVRE):
    """Small hipped vents on the long slopes of a hipq roof (e its eaves, ridge its two ends): a dark front triangle and
    two roof faces back to the slope."""
    for side in (1, 3):
        a, c = e[side], e[(side + 1) % 4]
        L = math.dist(a, c)
        k = max(1, int((L - 6.0) / every) + 1)
        t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L)
        o = outward(a, c)
        mid, rm = lerp(a, c, 0.5), lerp(ridge[0], ridge[1], 0.5)
        run = abs((rm[0] - mid[0]) * o[0] + (rm[1] - mid[1]) * o[1])
        slope = rise / run
        for j in range(k):
            s = L / 2 + (j - (k - 1) / 2) * every
            base = add(lerp(a, c, s / L), o, -d_in)
            zf = z + slope * d_in
            F0, F1 = add(base, t, -w / 2), add(base, t, w / 2)
            F0, F1 = (F0[0], F0[1], zf), (F1[0], F1[1], zf)
            top = (base[0], base[1], zf + h)
            bk = add(base, o, -h / slope)
            B = (bk[0], bk[1], zf + h)
            b.face([F0, F1, top], face)
            b.face([F1, B, top], mat)
            b.face([F0, top, B], mat)


def disc(b, c, r, z, mat, n=12):
    pts = [(c[0] + r * math.cos(2 * math.pi * k / n), c[1] + r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
    b.face(pts, mat)


def turret(b, c, R, z0, ze, sides=6, rot=90.0, glass=True):
    """A white tower with windows, a terracotta pent flaring out, a small white lantern under a second pent and a
    green-grey spire (the gate towers' family, seen on the main building from the lawns)."""
    ring = hexring(c, R, rot) if sides == 6 else rect(c, rot, 2 * R, 2 * R)
    walls(b, ring, z0, ze, WALL)
    if glass:
        for zz in range(int(z0 + 2), int(ze - 1), 3):
            bands(b, ring, [(zz + 0.5, zz + 1.7)], GLASS, margin=R * 0.35, minlen=0.5)
    pyr(b, ring, ze, 2.0, 0.7, TILE, fascia=WHITE, top=(0.5, 1.3, WALL))
    sp_z = ze + 2.0 * 0.5 + 1.3 + 2.0 * 0.5 * 1.3
    b.lathe(c[0], c[1], [(R * 0.32, sp_z - 0.3, SPIRE), (0.05, sp_z + 3.2, SPIRE), (0.0, sp_z + 3.6, SPIRE)], seg=6)


# ================================================================================================ the sea edge
# The grounds end at a sea wall with the fence on it (the lawn's photospheres, Dec 2018); the beach is below. The game's
# terrain models the coast as a bluff some 8 m high whose top runs 8 to 20 m inside that line, so everything along the
# sea (the terrace of lawn out to the wall, the wall, the fence, the beach gazebos, the huts and umbrellas by it) is
# placed at the level of the grounds behind it, not on the slope: SEA_T, the terrain's highest point within 24 m inside
# the fence, every 6 m along it from its west end, and G0, the terrain at the anchor (the level non-grounded parts are
# placed from), both read from the game's terrain (window.__accra.groundAt) on 22 Oct 2026; SEA_STOP is how far inside
# the fence the terrain reaches that level (no plants nearer the sea than that: they would stand on the slope).
SEA = [(-262.0, -164.0), (-249.0, -182.0), (-236.0, -195.0), (-194.0, -179.0), (-117.0, -144.0), (-80.0, -131.0), (-14.0, -118.0), (79.0, -83.0), (101.0, -70.0),
       (165.0, -56.0), (215.0, -26.0)]                  # (beyond, by La Beach, the game's compound wall stays)
G0 = 9.22
SEA_STEP = 6.0
SEA_T = [7.71, 7.74, 7.82, 7.92, 7.94, 8.0, 8.0, 7.84, 7.91, 7.97, 8.03, 8.1, 8.16, 8.25, 8.35, 8.4, 8.41, 8.44, 8.48, 8.54,
         8.59, 8.67, 8.81, 8.95, 9.06, 9.13, 9.2, 9.24, 9.31, 9.35, 9.4, 9.45, 9.46, 9.47, 9.49, 9.51, 9.52, 9.52, 9.52, 9.52,
         9.52, 9.52, 9.52, 9.5, 9.47, 9.43, 9.4, 9.38, 9.35, 9.31, 9.28, 9.25, 9.21, 9.16, 9.12, 9.09, 9.07, 9.02, 8.96, 8.91,
         8.86, 8.83, 8.79, 8.78, 8.78, 8.78, 8.78, 8.76, 8.75, 8.73, 8.71, 8.69, 8.67, 8.65, 8.61, 8.56, 8.5, 8.41, 8.42, 8.33,
         8.22, 8.07, 7.92, 7.73, 7.54, 7.34, 7.12, 6.91, 6.79]
SEA_STOP = [0, 0, 0, 0, 0, 10, 21, 13, 13, 13, 13, 13, 13, 13, 12, 12, 11, 10, 10, 9, 9, 9, 9, 9, 9, 9, 10, 8, 9, 7, 7, 7, 5,
            5, 5, 3, 5, 5, 7, 6, 8, 9, 11, 13, 15, 16, 18, 17, 18, 17, 18, 17, 18, 17, 17, 16, 18, 17, 18, 16, 17, 16, 17, 16,
            13, 13, 10, 8, 8, 7, 7, 8, 8, 10, 11, 13, 15, 16, 17, 16, 15, 14, 13, 11, 10, 8, 8, 6, 6]
S_IN = 24.0                   # the terrace's depth inside the fence
SEA_SEG = []
_acc = 0.0
for _a, _c in zip(SEA, SEA[1:]):
    SEA_SEG.append((_a, _c, math.dist(_a, _c), _acc))
    _acc += math.dist(_a, _c)
SEA_LEN = _acc


def sea_proj(p):
    """(distance along the fence from its west end, distance inside it; None if p is beyond its ends)"""
    best = None
    for k, (a, c, L, a0) in enumerate(SEA_SEG):
        t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L)
        u = (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1]
        if (k == 0 and u < 0) or (k == len(SEA_SEG) - 1 and u > L):
            continue
        uc = max(0.0, min(L, u))
        d = math.dist(p, (a[0] + t[0] * uc, a[1] + t[1] * uc))
        if best is None or d < best[0]:
            best = (d, a0 + uc, (p[0] - a[0]) * -t[1] + (p[1] - a[1]) * t[0])
    return (best[1], best[2]) if best else (None, None)


def sea_at(table, prm):
    f = max(0.0, min(len(table) - 1.0, prm / SEA_STEP))
    i = min(int(f), len(table) - 2)
    return table[i] + (table[i + 1] - table[i]) * (f - i)


def in_strip(p, smax=S_IN):
    prm, sd = sea_proj(p)
    return prm is not None and -3.0 <= sd < smax


def by_the_sea(b):
    """Lift a builder's vertices from the anchor's ground to the grounds' level by the fence (its object's name must not
    be ground-* or drape_*: it is placed from the anchor's ground, G0)."""
    for v in b.bm.verts:
        prm, _ = sea_proj((v.co.x, v.co.y))
        v.co.z += (sea_at(SEA_T, prm) if prm is not None else G0) - G0


def straw_roof(roof, name, thick, seed, sea):
    """a thatch over the village's huts and gazebos: courses drawn by the shader, the shaggy eave as strips (the plain
    form of blender/lib/thatch.py: there are twenty-six of them)"""
    ob = TH.lay(roof, STRAW, name, low=True, thick=thick, seed=seed)
    if sea:
        for v in ob.data.vertices:
            prm, _ = sea_proj((v.co.x, v.co.y))
            v.co.z += (sea_at(SEA_T, prm) if prm is not None else G0) - G0


# ================================================================================================ the chalets
# Sixteen hexagonal chalets, ~28 m across, twelve in four rows west of the main building and four in the palm grove to
# the east. Each on OSM's outline (the roof's eaves): one tall storey of rooms on a raised terrace, sliding doors in each
# face, a terracotta roof in two tiers, a ring of vents between them and a small lantern at the top.
CHALETS = ["w175996162", "w175996158", "w175996160", "w175996168", "w175996177",
           "w1143170187", "w175996164", "w175996182", "w175996166",
           "w1143170188", "w175996183", "w175996179",
           "w527598419", "w527598420", "w527598421", "w527598422"]
CH_EAVE = 4.9                # the eaves over the terrace
CH_TER = 0.55                # the terrace's top
CH_K = 0.56                  # the upper tier's share of the outline
CH_LOW = 17.0                # the lower tier's pitch (deg)
CH_UP = 24.0                 # the upper tier's pitch
CH_STEP = 0.7                # the vent ring between them


def chalet(k, ring):
    b = A.Builder(f"ground-midch{k:02d}-chalet")
    c = centroid(ring)
    R = sum(math.dist(c, p) for p in ring) / 6
    wall = A.offset_ring(ring, -1.3)                       # the walls under 1.3 m of eaves
    ter = A.offset_ring(ring, 0.6)                          # the terrace, a little beyond the eaves
    # terrace: its edge (white), its top (light paving), then the walls
    walls(b, ter, ZB, CH_TER, PLINTH)
    walls(b, ter, CH_TER, CH_TER + 0.6, WHITE)                # the terrace's low white parapet
    for i in range(6):
        j = (i + 1) % 6
        b.quad((ter[i][0], ter[i][1], CH_TER), (ter[j][0], ter[j][1], CH_TER), (wall[j][0], wall[j][1], CH_TER), (wall[i][0], wall[i][1], CH_TER), COPING)
    walls(b, wall, CH_TER, CH_EAVE, WALL)
    # each face: three bays of sliding doors onto the terrace, plain wall over them up to the eaves
    for i in range(6):
        a, d = wall[i], wall[(i + 1) % 6]
        for m in range(3):
            f0, f1 = (m + 0.5) / 3 - 0.12, (m + 0.5) / 3 + 0.12
            p, q = lerp(a, d, f0), lerp(a, d, f1)
            pane(b, p, q, CH_TER, CH_TER + 2.3, GLASS2)
            pane(b, lerp(p, q, 0.48), lerp(p, q, 0.52), CH_TER, CH_TER + 2.3, WHITE, out=0.07)
    # the lower tier: from the eaves up to the vent ring
    up_ring = scale_about(ring, c, CH_K)
    run = (1 - CH_K) * R * math.cos(math.pi / 6)
    z1 = CH_EAVE + run * math.tan(math.radians(CH_LOW))
    E = [(p[0], p[1], CH_EAVE) for p in ring]
    U = [(p[0], p[1], z1) for p in up_ring]
    for i in range(6):
        j = (i + 1) % 6
        b.quad(E[i], E[j], U[j], U[i], TILE)
        b.quad((E[i][0], E[i][1], CH_EAVE - 0.3), (E[j][0], E[j][1], CH_EAVE - 0.3), E[j], E[i], WHITE)      # fascia
        b.quad((wall[i][0], wall[i][1], CH_EAVE - 0.3), (wall[j][0], wall[j][1], CH_EAVE - 0.3), (E[j][0], E[j][1], CH_EAVE - 0.3), (E[i][0], E[i][1], CH_EAVE - 0.3), WHITE)  # soffit
    # the vent ring, set back a little, and the upper tier overhanging it
    vr = scale_about(ring, c, CH_K - 0.03)
    walls(b, vr, z1 - 0.2, z1 + CH_STEP, LOUVRE)
    top_ring = scale_about(ring, c, CH_K + 0.03)
    pyr(b, top_ring, z1 + CH_STEP, (CH_K + 0.03) * R * math.cos(math.pi / 6) * math.tan(math.radians(CH_UP)), 0.0, TILE,
        fascia=WHITE, fh=0.2, top=(0.13, 0.75, LOUVRE))
    b.done()
    return c, R


CH = [chalet(k, A.outline(S, oid)) for k, oid in enumerate(CHALETS)]

# ================================================================================================ the main building
# Built from wings on a 60-degree grid, as the satellite reads them: the west wing along the pool, wing A to the north-west
# (+30 deg) and wing B (-30 deg) of three storeys under hipped terracotta roofs with small hipped vents; the restaurant
# by the pool under a comb of pitched roofs; the lobby under a pale low roof; the entrance block and the service yard
# on the car park; the three hexagonal restaurant pavilions; the conference hall, three sides of a hexagon round its
# service court; the glazed hexagonal pavilion to the south-east; the honeycomb of small pyramids to the north-east.
TA = 29.7                     # wing A's bearing (deg from east)
TB = -29.2                    # wing B's
PA = frame_pt((0.0, 0.0), TA)
PB = frame_pt((0.0, 0.0), TB)

# --- the west group: west wing, wing A, the comb restaurant, the corner turret
wb = A.Builder("ground-midmw1-westwing")
WW = [(-137.4, -68.8), (-122.6, -77.0), (-122.6, 3.0), (-137.4, 3.0)]     # q0-q1 the chamfered south end
Z3 = 4.4                     # the wings' eaves: one tall storey under a steep roof, its attic lit by the hipped vents
LEV3 = [(0.5, 3.5)]          # (from the lawn and the pool, Dec 2018 and 2026: the billboards on La Road show over them)
RISE = 5.2
walls(wb, WW, ZB, Z3, WALL)
bands(wb, WW, LEV3, GLASS, margin=1.5, mull=3.6, edges=(1, 3))
e, rg = hipq(wb, WW, Z3, RISE, 1.0, TILE)
dormers(wb, e, rg, Z3, RISE, every=12.5)

wb.done()
wb = A.Builder("ground-midmw2-winga")
WA = [PA(-117.0, 52.0), PA(-65.4, 52.0), PA(-65.4, 67.3), PA(-117.0, 67.3)]
WA = [WA[3], WA[0], WA[1], WA[2]]                                      # ends first: the west end, then the long south side
walls(wb, WA, ZB, Z3, WALL)
bands(wb, WA, LEV3, GLASS, margin=1.5, mull=3.6, edges=(1, 3))
e, rg = hipq(wb, WA, Z3, RISE, 1.0, TILE)
dormers(wb, e, rg, Z3, RISE, every=12.0)

wb.done()
wb = A.Builder("ground-midmw3-restaurant")
# the comb restaurant: one storey glazed to the pool, five pitched bays running north from its front to wing A
FRONT = [(-112.6, -23.9), (-84.8, -10.0)]
CR = [(-118.6, -14.8), (-112.6, -23.9), (-84.8, -10.0), (-88.6, -2.0), (-100.0, 5.0), (-121.0, -5.0)]
ZR = 4.2
walls(wb, CR, ZB, ZR, WALL)
bands(wb, CR, [(0.3, 3.2)], GLASS, margin=0.6, mull=2.4, edges=(0, 1, 2))
D = unit(97.0)                 # the bays' axis (a little west of north)
NA = unit(TA + 90)
for i in range(5):
    p0, p1 = lerp(FRONT[0], FRONT[1], i / 5), lerp(FRONT[0], FRONT[1], (i + 1) / 5)
    # each bay runs north until it is under wing A's south eave (n = 52 in wing A's frame)
    def to_wa(p):
        n0 = p[0] * NA[0] + p[1] * NA[1]
        t = (51.0 - n0) / (D[0] * NA[0] + D[1] * NA[1])
        return add(p, D, t)
    q = [p0, p1, to_wa(p1), to_wa(p0)]
    hipq(wb, q, ZR, 2.7, 0.6, TILE2, fascia=WHITE)

wb.done()
wb = A.Builder("ground-midmw4-corner")
# the corner block where the west wing meets wing A: two storeys, blue-framed windows (the pool photos), the turret
CB = rect((-124.5, 3.5), TA, 17.0, 15.0)
walls(wb, CB, ZB, 7.4, WALL)
bands(wb, CB, [(0.6, 3.2), (4.3, 6.6)], GLASS, margin=1.2, mull=1.8, mullmat=BLUE)
slab_edges(wb, CB, [3.7])
hipq(wb, CB, 7.4, 3.6, 0.9, TILE)
turret(wb, (-119.5, 0.5), 3.2, ZB, 11.2, sides=6)
wb.done()

# --- wing B and the north side: the entrance block, the service yard, the lobby
bb = A.Builder("ground-midmb1-wingb")
WBQ = [PB(-91.4, -21.3), PB(-91.4, -40.2), PB(-25.2, -40.2), PB(-25.2, -21.3)]
walls(bb, WBQ, ZB, Z3, WALL)
bands(bb, WBQ, LEV3, GLASS, margin=1.5, mull=3.6, edges=(1, 3))
e, rg = hipq(bb, WBQ, Z3, RISE, 1.0, TILE)
dormers(bb, e, rg, Z3, RISE, every=12.0)
bb.done()
bb = A.Builder("ground-midmb2-north")
# the north-west block on the car park
NB1 = [PB(-91.3, -21.3), PB(-72.7, -21.3), PB(-72.7, -2.0), PB(-91.3, -2.0)]
walls(bb, NB1, ZB, 7.2, WALL)
bands(bb, NB1, [(1.0, 3.0), (4.4, 6.2)], GLASS, margin=1.2, mull=3.0, edges=(1, 2, 3))
hipq(bb, NB1, 7.2, 3.6, 0.9, TILE)
# the service yard behind it: low flat roofs
SY = [PB(-72.7, -21.3), PB(-61.4, -21.3), PB(-66.0, -2.0), PB(-72.7, -2.0)]
walls(bb, SY, ZB, 3.6, PLINTH)
bb.polygon(SY, 3.6, FLAT)
# the entrance block (Commons "La-Palm Royal Beach Hotel 04.jpg"): a marble-clad ground storey, a glazed upper storey
# standing out over it, a hipped tile roof on a blue fascia
NB2 = [PB(-66.5, 6.0), PB(-48.0, 6.0), PB(-48.0, 15.5), PB(-66.5, 15.5)]
walls(bb, NB2, ZB, 3.6, MARBLE)
bands(bb, NB2, [(0.4, 3.0)], GLASS, margin=0.8, mull=2.6)
UP2 = A.offset_ring(NB2, 0.9)
walls(bb, UP2, 3.6, 7.4, WALL)
bb.polygon(UP2[::-1], 3.6, WHITE)
bands(bb, UP2, [(4.0, 6.3)], GLASS, margin=0.4, mull=1.6, mullmat=WHITE)
hipq(bb, UP2, 7.4, 3.0, 0.7, TILE, fascia=BLUE)
bb.done()
bb = A.Builder("ground-midmb3-lobby")
# the lobby: a parallelogram on wing A's grid north of wing B, two tall storeys under a pale low roof
LOB = [(-63.7, 11.9), (-48.1, 2.3), (-9.5, 23.1), (-25.1, 32.7)]
ZL = 9.6
walls(bb, LOB, ZB, ZL, WALL)
bands(bb, LOB, [(0.6, 2.8), (3.8, 5.6), (6.8, 8.6)], GLASS, margin=1.5, mull=3.0, edges=(2, 3))
# its roof: a band of tiles round a pale low middle (the satellite's pale roof; tiles from the lawn)
le = A.offset_ring(LOB, 0.9)
li = A.offset_ring(LOB, -3.2)
for i in range(4):
    j = (i + 1) % 4
    bb.quad((le[i][0], le[i][1], ZL), (le[j][0], le[j][1], ZL), (li[j][0], li[j][1], ZL + 1.6), (li[i][0], li[i][1], ZL + 1.6), TILE)
    bb.quad((le[i][0], le[i][1], ZL - 0.35), (le[j][0], le[j][1], ZL - 0.35), (le[j][0], le[j][1], ZL), (le[i][0], le[i][1], ZL), WHITE)
bb.face([(p[0], p[1], ZL) for p in le[::-1]], WHITE)
hipq(bb, li, ZL + 1.6, 1.0, 0.0, PALE, fascia=None, soffit=PALE)
# the two hexagonal kiosks at the porte-cochere
bb.done()
for k, c in enumerate(((-17.8, 47.4), (-25.3, 40.0))):
    bb = A.Builder(f"ground-midmk{k}-kiosk")
    kr = hexring(c, 5.0, 0.0)
    walls(bb, kr, ZB, 3.6, WALL)
    bands(bb, kr, [(0.5, 2.8)], GLASS, margin=0.9, minlen=1.0)
    pyr(bb, kr, 3.6, 3.0, 0.6, TILE, top=(0.18, 0.6, WALL))
    bb.done()
# the restaurant pavilions south of the lobby: hexagons with a raised lantern
SALMON = A.op("render", "#d8a184", rough=0.85, wear=0.3)          # the terraces' podiums (lawn views, Dec 2018)
RAIL = A.op("metal", "#26292b", rough=0.5, metal=0.5)
for k, c in enumerate(((-25.5, -1.5), (-15.5, -2.1), (-30.8, -10.1))):
    bb = A.Builder(f"ground-midmr{k}-pavilion")
    kr = hexring(c, 6.6, 30.0)
    pod = hexring(c, 8.2, 30.0)
    walls(bb, pod, ZB, 1.0, SALMON)
    bb.polygon(pod, 1.0, COPING)
    bands(bb, pod, [(1.0, 1.9)], RAIL, margin=0.3, minlen=1.0)
    walls(bb, kr, 1.0, 4.8, WALL)
    bands(bb, kr, [(1.4, 3.9)], GLASS, margin=0.8, mull=2.0)
    slab_edges(bb, kr, [4.3], h=0.5, out=0.6)
    pyr(bb, kr, 4.8, 3.2, 1.0, TILE2, top=(0.3, 0.9, LOUVRE))
    bb.done()
bb = A.Builder("ground-midmb4-pink")
# the pink-roofed block between them and the lobby
PK = [(-45.0, -6.0), (-31.0, 2.0), (-38.0, 13.5), (-51.0, 6.0)]
walls(bb, PK, ZB, 6.0, WALL)
bands(bb, PK, [(0.6, 3.4)], GLASS, margin=1.0, mull=2.6, edges=(0, 1))
hipq(bb, PK, 6.0, 2.4, 0.6, TILE2)
bb.done()

# --- the conference hall: three sides of a hexagon (outer radius 31 m) round its service court, the court's low
# buildings and tanks, the glazed hexagonal pavilion to the south-east and the spired tower between them
hb = A.Builder("ground-midmh1-hall")
HC = (4.8, 21.3)
HR = 31.0
DEP = 18.6                   # the wings' depth
ZH = 9.6                     # the hall's eaves (Street View Aug 2024 through the gate: eaves ~10 m, ridge ~13 m)
RH = 3.6                     # its ridge over them


def hpt(r, ang):
    return (HC[0] + r * math.cos(math.radians(ang)), HC[1] + r * math.sin(math.radians(ang)))


O_W, O_N, O_E = hpt(HR, 150), hpt(HR, 90), hpt(HR, 30)
O_SE = (O_E[0], 10.5)
ap = DEP / math.cos(math.radians(30))          # the depth along a corner's diagonal
I_N = hpt(HR - ap, 90)
I_E = hpt(HR - ap, 30)
# the west wing of the hall: its end cut square (perpendicular to its axis)
wdir = unit(-60.0)
I_W = add(O_W, wdir, DEP)
I_SE = (I_E[0], O_SE[1])
HALL_O = [O_W, O_N, O_E, O_SE]                 # the outer eave line
HALL_I = [I_W, I_N, I_E, I_SE]                 # the inner (court) line
OV = 0.9
# walls: outer, inner and the two ends
for (a, c) in zip(HALL_O, HALL_O[1:]):
    walls(hb, [c, a], ZB, ZH, WALL)
for (a, c) in zip(HALL_I, HALL_I[1:]):
    walls(hb, [a, c], ZB, ZH, WALL)
walls(hb, [I_W, O_W], ZB, ZH, WALL)
walls(hb, [O_SE, I_SE], ZB, ZH, WALL)
# the outer faces (Commons "La-Palm Royal Beach Hotel 04.jpg", the north face from the car park): a ground storey of
# grey marble piers and dark glass, a glazed upper storey in white frames standing out 1.2 m over it, a grey band over
# that (the hotel's name on it left out), the roof's edge on a blue fascia
for (a, c) in zip(HALL_O, HALL_O[1:]):
    walls(hb, [c, a], 0.0, 4.2, MARBLE)
    bands(hb, [c, a], [(0.5, 3.6)], GLASS, margin=1.5, mull=4.2, mullmat=MARBLE, edges=(0,))
    o = outward(c, a)
    c2, a2 = add(c, o, 1.2), add(a, o, 1.2)
    walls(hb, [c2, a2], 4.6, 8.8, WALL, skip=(1,))
    hb.quad((c[0], c[1], 4.6), (a[0], a[1], 4.6), (a2[0], a2[1], 4.6), (c2[0], c2[1], 4.6), WHITE)
    bands(hb, [c2, a2], [(4.9, 7.6)], GLASS, margin=0.6, mull=1.5, edges=(0,))
    pane(hb, c2, a2, 7.7, 8.8, A.op("panel", "#9a9b98", rough=0.5, wear=0.2), out=0.06)
for (a, c) in zip(HALL_I, HALL_I[1:]):
    bands(hb, [a, c], [(0.6, 2.6), (3.6, 5.4), (6.4, 8.2)], GLASS, margin=1.0, mull=2.4, edges=(0,))
# the roof: an outer and an inner slope to a ridge midway, hips at the corners, the west end hipped
mid = [lerp(o, i, 0.5) for o, i in zip(HALL_O, HALL_I)]


def push(p, q, d):
    """p moved d metres away from q"""
    l = math.dist(p, q)
    return (p[0] + (p[0] - q[0]) / l * d, p[1] + (p[1] - q[1]) / l * d)


oo = [push(o, m, OV) for o, m in zip(HALL_O, mid)]
ii = [push(i, m, OV) for i, m in zip(HALL_I, mid)]
mid[0] = add(mid[0], wdir, 0.0)
# the ridge's west end is pulled in by half the depth (the hip)
ridge = list(mid)
ridge[0] = lerp(mid[0], mid[1], (DEP / 2) / math.dist(mid[0], mid[1]))
ridge[3] = lerp(mid[3], mid[2], (DEP / 2) / math.dist(mid[3], mid[2]))
ZR_ = ZH + RH
for k in range(3):
    o0, o1, i0, i1, r0, r1 = oo[k], oo[k + 1], ii[k], ii[k + 1], ridge[k], ridge[k + 1]
    hb.face([(o1[0], o1[1], ZH), (o0[0], o0[1], ZH), (r0[0], r0[1], ZR_), (r1[0], r1[1], ZR_)], HALL)
    hb.face([(i0[0], i0[1], ZH), (i1[0], i1[1], ZH), (r1[0], r1[1], ZR_), (r0[0], r0[1], ZR_)], HALL)
    # the soffits
    hb.face([(o0[0], o0[1], ZH), (o1[0], o1[1], ZH), (i1[0], i1[1], ZH), (i0[0], i0[1], ZH)], WHITE)
    # dark ribs across the slopes every ~6 m
    L = math.dist(o0, o1)
    nr = max(1, int(L / 6.0))
    for j in range(1, nr):
        t = j / nr
        for (pa, pb_) in ((lerp(o0, o1, t), lerp(r0, r1, t)), (lerp(i0, i1, t), lerp(r0, r1, t))):
            dd = (pb_[0] - pa[0], pb_[1] - pa[1])
            dl = math.hypot(*dd)
            s = (-dd[1] / dl * 0.35, dd[0] / dl * 0.35)
            hb.face([(pa[0] - s[0], pa[1] - s[1], ZH + 0.06), (pa[0] + s[0], pa[1] + s[1], ZH + 0.06),
                     (pb_[0] + s[0], pb_[1] + s[1], ZR_ + 0.06), (pb_[0] - s[0], pb_[1] - s[1], ZR_ + 0.06)], RIB)
# the hipped ends
hb.face([(oo[0][0], oo[0][1], ZH), (ridge[0][0], ridge[0][1], ZR_), (ii[0][0], ii[0][1], ZH)], HALL)
hb.face([(ii[3][0], ii[3][1], ZH), (ridge[3][0], ridge[3][1], ZR_), (oo[3][0], oo[3][1], ZH)], HALL)
for (a, c) in zip(oo, oo[1:]):
    hb.quad((c[0], c[1], ZH - 0.35), (a[0], a[1], ZH - 0.35), (a[0], a[1], ZH), (c[0], c[1], ZH), BLUE)
hb.done()
hb = A.Builder("ground-midmh2-court")
# the service court: low white buildings, a pink roof, the water tanks
CT = [(-11.0, 8.0), (14.0, 5.0), (14.0, 15.0), (2.0, 24.0), (-9.5, 20.5)]
walls(hb, CT, ZB, 3.2, WALL)
hb.polygon(A.ccw(CT), 3.2, PLINTH)
hipq(hb, rect((5.0, 18.0), TA, 9.0, 8.0), 3.4, 2.0, 0.4, TILE2)
for c in ((-3.0, 9.5), (2.5, 11.0), (8.0, 12.5), (-6.5, 14.5)):
    hb.lathe(c[0], c[1], [(1.7, 3.2, TANK), (1.7, 5.4, TANK), (0.0, 5.7, TANK)], seg=10)
hb.done()
hb = A.Builder("ground-midmh3-pergola")
# the terrace's pergola between the court and the lawn (timber slats on posts, the satellite's stripes)
TIMBER = A.op("wood", "#7a5a3c", rough=0.85)
PG = frame_pt((-9.0, -10.0), 24.6)              # along the terrace, from its west end
PGL, PGW, PGZ = 26.0, 9.0, 3.4
for sx in range(0, 27, 4):
    for ty in (0.4, PGW - 0.4):
        p = PG(min(sx, PGL - 0.3), ty)
        hb.box(p[0] - 0.15, p[1] - 0.15, ZB, p[0] + 0.15, p[1] + 0.15, PGZ, TIMBER)
for ty in (0.4, PGW - 0.4):
    a, c = PG(0.0, ty), PG(PGL, ty)
    hb.quad((a[0], a[1], PGZ), (c[0], c[1], PGZ), (c[0], c[1], PGZ + 0.35), (a[0], a[1], PGZ + 0.35), TIMBER)
for k in range(33):
    sx = 0.4 + k * (PGL - 0.8) / 32
    a, c = PG(sx - 0.12, -0.3), PG(sx + 0.12, -0.3)
    d, e2 = PG(sx + 0.12, PGW + 0.3), PG(sx - 0.12, PGW + 0.3)
    hb.face([(a[0], a[1], PGZ + 0.4), (c[0], c[1], PGZ + 0.4), (d[0], d[1], PGZ + 0.4), (e2[0], e2[1], PGZ + 0.4)], TIMBER)
hb.polygon([PG(0, 0), PG(PGL, 0), PG(PGL, PGW), PG(0, PGW)], 0.12, COPING)
hb.done()
hb = A.Builder("ground-midmh4-pavilion")
# the south-east pavilion: two storeys, the upper one glazed all round with a balcony, a hexagonal pyramid roof
SE = [(16.25, 1.8), (25.47, -3.82), (39.14, 3.87), (38.84, 14.79), (29.58, 20.35), (15.85, 12.74)]
walls(hb, SE, ZB, 9.2, WALL)
bands(hb, SE, [(0.6, 3.6)], GLASS, margin=1.2, mull=2.6)
bands(hb, SE, [(5.2, 8.6)], GLASS, margin=0.5, mull=1.8)
slab_edges(hb, SE, [4.6], h=0.35, out=0.5)
pyr(hb, SE, 9.2, 4.2, 1.0, TILE, top=(0.1, 0.6, WALL))
turret(hb, (16.6, 7.2), 2.4, ZB, 12.4, sides=6)
hb.done()

# --- the honeycomb block to the north-east: seven small hexagonal pyramids, and the grey-roofed annex beside it
cb = A.Builder("ground-midmc1-honey")
HONEY = [(45.6, 71.1), (56.7, 70.5), (66.5, 70.4), (51.1, 62.0), (61.3, 61.1), (71.4, 60.7), (45.2, 53.3)]
HONEY_OUT = [(38.8, 74.6), (37.8, 51.3), (52.2, 39.9), (51.0, 53.5), (55.8, 55.8), (66.3, 49.7), (77.7, 55.7),
             (78.3, 70.5), (65.8, 78.7), (44.4, 78.0)]
walls(cb, A.ccw(HONEY_OUT), ZB, 4.6, WALL)
bands(cb, A.ccw(HONEY_OUT), [(0.6, 3.4)], GLASS, margin=1.0, mull=2.6)
for c in HONEY:
    pyr(cb, hexring(c, 5.95, 90.0), 4.6, 3.0, 0.3, TILE, fascia=WHITE, fh=0.25)
cb.done()
cb = A.Builder("ground-midmc2-annex")
AN = [(31.0, 28.3), (52.2, 39.9), (37.8, 51.3), (30.5, 47.0)]
walls(cb, A.ccw(AN), ZB, 5.0, WALL)
hipq(cb, A.ccw(AN), 5.0, 2.0, 0.5, FLAT)
cb.done()

# ================================================================================================ the pool
# The lagoon pool by the restaurant, traced from Google's 2026 imagery (its water, smoothed): two basins joined under an
# arched white footbridge round a planted tongue of deck, a stone coping, the red-tiled deck with its white grid, the
# pool bar's octagonal pavilion, a rock cascade, white umbrellas. The game's terrain rises 2 m across it towards the sea,
# where the real deck is level: so the deck, the coping and the water follow the terrain (drape_*, cut into triangles of
# at most 5 m), the water 0.08 m over it (a surface under the terrain would be hidden by it), the coping and the deck
# 0.24 to 0.32 m higher, the deck's edge a skirt down into the lawn; the water's 2.5% tilt cannot be seen.
POOL = [(-106.0, -33.1), (-105.3, -36.2), (-101.2, -36.5), (-98.8, -35.5), (-95.4, -37.4), (-94.7, -39.2), (-93.2, -40.5),
        (-93.9, -42.0), (-96.6, -41.6), (-99.3, -43.3), (-101.5, -45.9), (-102.8, -49.6), (-102.9, -53.7), (-100.6, -59.0),
        (-98.4, -60.8), (-96.3, -61.4), (-92.1, -60.5), (-90.4, -60.8), (-89.6, -59.4), (-87.8, -58.6), (-87.3, -56.0),
        (-83.6, -52.3), (-80.9, -52.4), (-76.7, -55.3), (-74.1, -55.3), (-73.1, -53.7), (-71.1, -53.1), (-71.1, -51.4),
        (-69.8, -50.0), (-68.9, -47.2), (-69.8, -43.8), (-71.5, -42.2), (-72.6, -39.7), (-74.8, -39.1), (-77.5, -40.4),
        (-77.8, -42.7), (-80.0, -44.9), (-84.1, -44.6), (-88.3, -46.3), (-90.3, -45.3), (-91.1, -44.0), (-90.5, -42.2),
        (-87.8, -41.0), (-86.9, -39.8), (-86.3, -36.6), (-86.6, -35.3), (-85.4, -33.3), (-84.5, -33.3), (-82.8, -34.2),
        (-80.8, -40.4), (-78.1, -40.7), (-78.0, -38.5), (-76.0, -36.4), (-76.6, -30.3), (-79.7, -29.7), (-82.0, -28.3),
        (-83.6, -26.3), (-86.7, -27.6), (-88.5, -26.8), (-88.5, -23.6), (-84.2, -20.3), (-85.1, -18.3), (-87.2, -17.9),
        (-88.9, -18.7), (-93.4, -24.3), (-94.4, -27.4), (-95.9, -29.2), (-99.1, -30.3), (-104.1, -30.1), (-105.2, -30.9)]
DECK_RING = [(-121.5, -50.0), (-115.0, -58.0), (-108.0, -66.0), (-97.0, -68.0), (-86.0, -64.0), (-74.0, -60.0), (-66.5, -50.0),
             (-66.0, -30.0), (-70.0, -18.0), (-84.5, -10.6), (-112.6, -24.5), (-121.5, -17.0)]
ZD = 0.32                     # the deck, over the terrain
ZW = 0.08                     # the water
pb = A.Builder("drape_lp-pool")


def fine_tri(b, p, q, r, z, mat, maxlen=5.0):
    """A ground triangle split (longest edge first) until no edge is over maxlen, so it follows the terrain."""
    stack = [(p, q, r)]
    while stack:
        p, q, r = stack.pop()
        ls = (math.dist(p, q), math.dist(q, r), math.dist(r, p))
        L = max(ls)
        if L <= maxlen:
            b.face([(p[0], p[1], z), (q[0], q[1], z), (r[0], r[1], z)], mat)
        elif ls[0] == L:
            m = lerp(p, q, 0.5)
            stack += [(p, m, r), (m, q, r)]
        elif ls[1] == L:
            m = lerp(q, r, 0.5)
            stack += [(p, q, m), (p, m, r)]
        else:
            m = lerp(r, p, 0.5)
            stack += [(p, q, m), (m, q, r)]


def fine_poly(b, outer, holes, z, mat, maxlen=5.0):
    """A ground polygon with holes, triangulated and split finely (fine_tri)."""
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    loops = [[Vector((p[0], p[1], 0.0)) for p in outer]] + [[Vector((p[0], p[1], 0.0)) for p in h] for h in holes]
    flat = [v for loop in loops for v in loop]
    for tri in tessellate_polygon(loops):
        a_, b_, c_ = (flat[i] for i in tri)
        if (b_ - a_).cross(c_ - a_).z < 0:
            b_, c_ = c_, b_
        fine_tri(b, (a_.x, a_.y), (b_.x, b_.y), (c_.x, c_.y), z, mat, maxlen)


def fine_wall(b, ring, z0, z1, mat, step=5.0, closed=True):
    """Vertical faces along a ring (outside on the right), cut every `step` m so they follow the terrain."""
    n = len(ring)
    for i in range(n if closed else n - 1):
        a_, c_ = ring[i], ring[(i + 1) % n]
        k = max(1, math.ceil(math.dist(a_, c_) / step))
        for j in range(k):
            p_, q_ = lerp(a_, c_, j / k), lerp(a_, c_, (j + 1) / k)
            b.quad((p_[0], p_[1], z0), (q_[0], q_[1], z0), (q_[0], q_[1], z1), (p_[0], p_[1], z1), mat)


def inside(pt, ring):
    x, y, c = pt[0], pt[1], False
    n = len(ring)
    for i in range(n):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            c = not c
    return c


cop = A.offset_ring(POOL, 0.45)
fine_poly(pb, POOL, [], ZW, WATER)
fine_wall(pb, POOL[::-1], ZW - 0.05, ZD + 0.06, A.op("tile", "#7cc4d8", rough=0.3))
fine_poly(pb, cop, [POOL[::-1]], ZD + 0.06, COPING)
fine_poly(pb, DECK_RING, [cop[::-1]], ZD, DECK)
fine_wall(pb, DECK_RING, -0.4, ZD, PLINTH)                      # its edge, down into the lawn
# the deck's white grid: lines 4.2 m apart on the wings' grid, kept where they cross the deck and not the pool
for ang in (TB + 90.0, TB):
    u, n = unit(ang), unit(ang + 90)
    for k in range(-20, 21):
        off = k * 4.2
        run = None
        for j in range(-90, 91):
            t = j * 0.5
            p = (-92.0 + n[0] * off + u[0] * t, -38.0 + n[1] * off + u[1] * t)
            ok = inside(p, DECK_RING) and not inside(p, cop)
            if ok and run is None:
                run = t
            if (not ok or j == 90) and run is not None:
                t1 = t if ok else t - 0.5
                if t1 - run > 0.6:
                    a = (-92.0 + n[0] * off + u[0] * run, -38.0 + n[1] * off + u[1] * run)
                    c = (-92.0 + n[0] * off + u[0] * t1, -38.0 + n[1] * off + u[1] * t1)
                    w = (n[0] * 0.13, n[1] * 0.13)
                    kk = max(1, math.ceil(math.dist(a, c) / 4.0))
                    for jj in range(kk):
                        a1, c1 = lerp(a, c, jj / kk), lerp(a, c, (jj + 1) / kk)
                        pb.face([(a1[0] - w[0], a1[1] - w[1], ZD + 0.02), (c1[0] - w[0], c1[1] - w[1], ZD + 0.02),
                                 (c1[0] + w[0], c1[1] + w[1], ZD + 0.02), (a1[0] + w[0], a1[1] + w[1], ZD + 0.02)], DECKLINE)
                run = None
# the arched footbridge over the channel between the basins
B0, B1 = (-95.6, -37.3), (-89.2, -27.7)
bt = ((B1[0] - B0[0]) / math.dist(B0, B1), (B1[1] - B0[1]) / math.dist(B0, B1))
bn = (-bt[1], bt[0])
NS = 8
arch = [(lerp(B0, B1, k / NS), ZD + 0.9 * math.sin(math.pi * k / NS)) for k in range(NS + 1)]
for (pa, za), (pc, zc) in zip(arch, arch[1:]):
    l0, l1 = add(pa, bn, 1.1), add(pc, bn, 1.1)
    r0, r1 = add(pa, bn, -1.1), add(pc, bn, -1.1)
    pb.quad((r0[0], r0[1], za + 0.15), (r1[0], r1[1], zc + 0.15), (l1[0], l1[1], zc + 0.15), (l0[0], l0[1], za + 0.15), COPING)
    for sd, (q0, q1) in ((1, (l0, l1)), (-1, (r0, r1))):
        pb.quad((q0[0], q0[1], za - 0.25), (q1[0], q1[1], zc - 0.25), (q1[0], q1[1], zc + 0.15), (q0[0], q0[1], za + 0.15), WHITE)
        pb.quad((q0[0], q0[1], za + 1.05), (q1[0], q1[1], zc + 1.05), (q1[0], q1[1], zc + 1.15), (q0[0], q0[1], za + 1.15), WHITE)
        for f in (0.0, 0.5):
            m = lerp(q0, q1, f)
            zm = za + (zc - za) * f
            pb.quad((m[0] - bt[0] * 0.04, m[1] - bt[1] * 0.04, zm + 0.15), (m[0] + bt[0] * 0.04, m[1] + bt[1] * 0.04, zm + 0.15),
                    (m[0] + bt[0] * 0.04, m[1] + bt[1] * 0.04, zm + 1.1), (m[0] - bt[0] * 0.04, m[1] - bt[1] * 0.04, zm + 1.1), WHITE)
# the pool bar: an octagonal pavilion on posts, a terracotta roof with a dark band under its eaves
GZ = (-78.0, -24.8)
oc = [(GZ[0] + 3.4 * math.cos(math.pi * k / 4 + math.pi / 8), GZ[1] + 3.4 * math.sin(math.pi * k / 4 + math.pi / 8)) for k in range(8)]
bar = A.Builder("ground-midpb-bar")                              # rigid, on the ground under it
for p in oc:
    bar.box(p[0] - 0.14, p[1] - 0.14, -0.4, p[0] + 0.14, p[1] + 0.14, ZD + 2.9, WHITE)
walls(bar, scale_about(oc, GZ, 0.55), -0.4, ZD + 1.1, A.op("wood", "#6a4a32", rough=0.8))         # the bar counter
pyr(bar, oc, ZD + 2.9, 2.3, 0.8, TILE, fascia=A.op("render", "#3a3330", rough=0.8), fh=0.45, top=(0.15, 0.4, WHITE))
bar.done()
# the curved white wall and bench round its east side
for k in range(9):
    a0, a1 = math.radians(-40 + 12 * k), math.radians(-40 + 12 * (k + 1))
    for r, h in ((6.2, 0.9), (6.6, 1.2)):
        p0 = (GZ[0] + r * math.cos(a0), GZ[1] + r * math.sin(a0))
        p1 = (GZ[0] + r * math.cos(a1), GZ[1] + r * math.sin(a1))
        pb.quad((p0[0], p0[1], ZD), (p1[0], p1[1], ZD), (p1[0], p1[1], ZD + h), (p0[0], p0[1], ZD + h), WHITE)
        pb.quad((p0[0], p0[1], ZD + h), (p1[0], p1[1], ZD + h), (p1[0] * 1.0, p1[1], ZD + h), (p0[0], p0[1], ZD + h), WHITE)
# the rock cascade at the head of the upper basin and on the tongue
for (cx, cy, r, h) in ((-86.8, -21.6, 2.4, 1.6), (-84.6, -23.6, 1.6, 1.0), (-84.2, -37.4, 1.8, 1.1), (-90.6, -21.0, 1.4, 0.8)):
    pts = [(cx + r * (0.8 + 0.25 * math.sin(3 * k)) * math.cos(2 * math.pi * k / 7), cy + r * (0.8 + 0.25 * math.cos(5 * k)) * math.sin(2 * math.pi * k / 7)) for k in range(7)]
    top = (cx + 0.2, cy - 0.1, ZD + h)
    for k in range(7):
        a, c = pts[k], pts[(k + 1) % 7]
        pb.face([(a[0], a[1], ZW), (c[0], c[1], ZW), top], ROCK)
# umbrellas on the deck
UMB = A.op("panel", "#f1efe8", rough=0.7)
for (ux, uy) in ((-109.0, -27.0), (-104.0, -25.0), (-99.0, -22.5), (-112.0, -40.0), (-110.0, -47.0), (-107.0, -56.0), (-80.0, -58.0),
                 (-74.0, -57.0), (-68.5, -36.0), (-70.0, -26.5)):
    pb.box(ux - 0.04, uy - 0.04, ZD, ux + 0.04, uy + 0.04, 2.4, WHITE)
    ring = [(ux + 1.4 * math.cos(math.pi * k / 4), uy + 1.4 * math.sin(math.pi * k / 4), 2.15) for k in range(8)]
    for k in range(8):
        pb.face([ring[k], ring[(k + 1) % 8], (ux, uy, 2.65)], UMB)
pb.done()

# ================================================================================================ the village and the beach
# The African village by the sea (look only: the lawn's photospheres, Oct and Dec 2018): round huts of red-brown walls
# painted with yellow and black bands under tall thatched cones, a mud tower, and thatched gazebos along the sea fence;
# two big square gazebos on the lawn.
HUTS = [(-15.0, -89.0, 7.6, 3.2), (-27.2, -83.6, 4.4, 2.8), (-32.0, -96.2, 4.0, 2.6), (-39.4, -99.2, 4.6, 2.8),
        (-25.0, -101.4, 5.4, 2.8), (-13.0, -99.2, 3.4, 2.4), (-16.8, -75.4, 3.0, 2.4), (-1.2, -76.1, 3.4, 2.4),
        (-33.1, -108.1, 4.6, 2.6)]
for k, (hx, hy, r, wh) in enumerate(HUTS):
    sea = in_strip((hx, hy))                                      # by the fence: at the grounds' level (by_the_sea)
    hb_ = A.Builder(f"lp-sea-hut{k}" if sea else f"ground-midvh{k}-hut")
    n = 12 if r > 4 else 10
    ring = [(hx + r * 0.82 * math.cos(2 * math.pi * j / n), hy + r * 0.82 * math.sin(2 * math.pi * j / n)) for j in range(n)]
    walls(hb_, ring, ZB / 2, wh * 0.45, MUD)
    walls(hb_, scale_about(ring, (hx, hy), 1.005), wh * 0.45, wh * 0.62, PAINT)
    walls(hb_, scale_about(ring, (hx, hy), 1.005), wh * 0.62, wh * 0.72, INK)
    walls(hb_, ring, wh * 0.72, wh, MUD)
    straw_roof(TH.Cone(hx, hy, wh - 0.2, r * 1.12, r * 0.9 + 0.2, top=0.3, seg=24 if r > 4 else 18), f"lp-sea-hut{k}-straw" if sea else f"ground-midvh{k}-straw", 0.3, 20 + k, sea)
    if sea:
        by_the_sea(hb_)
    hb_.done()
tw_ = A.Builder("ground-midvt-tower")                          # the red mud tower, round and tapering
TOWERM = A.op("render", "#9a4430", rough=0.95, wear=0.35)
tw_.lathe(-6.5, -83.0, [(1.4, ZB / 2, TOWERM), (1.4, 0.0, TOWERM), (1.05, 8.0, TOWERM), (1.3, 8.3, TOWERM), (0.85, 9.0, TOWERM), (0.0, 9.3, TOWERM)], seg=10)
tw_.done()


def gazebo(name, c, half, h, roof_h, rot=TA, sea=False):
    g = A.Builder(name)
    sq = rect(c, rot, 2 * half, 2 * half)
    for p in scale_about(sq, c, 0.85):
        g.box(p[0] - 0.13, p[1] - 0.13, ZB / 3, p[0] + 0.13, p[1] + 0.13, h, POST)
    e = A.offset_ring(sq, 0.6)
    E = [(p[0], p[1], h) for p in e]
    for i in range(4):                                     # the plates its straw sits on
        a, b = scale_about(E, c, 0.8)[i], scale_about(E, c, 0.8)[(i + 1) % 4]
        g.quad((a[0], a[1], h - 0.02), (b[0], b[1], h - 0.02), (b[0], b[1], h + 0.12), (a[0], a[1], h + 0.12), POST)
    F, o = frame_pt(c, rot), half + 0.6
    straw_roof(TH.Hip(lambda u, v, z: (*F(u, v), z), -o, o, -o, o, h - 0.1, roof_h + 0.1), name.replace("-gazebo", "") + "-straw", 0.24, round(abs(c[0]) * 7), sea)
    if sea:
        by_the_sea(g)
    g.done()


# the two on the lawn (Open Buildings' pieces), and the beach row along the sea fence
gazebo("ground-midgz0-gazebo", (3.6, -20.2), 2.9, 2.5, 2.4)
gazebo("ground-midgz1-gazebo", (20.9, -21.0), 2.9, 2.5, 2.4)
BEACH_GZ = [(-1.9, -107.4), (4.4, -105.0), (12.0, -102.2), (18.6, -100.0), (25.0, -97.8), (31.4, -95.5), (38.0, -93.0), (45.5, -90.4)]
for k, c in enumerate(BEACH_GZ):
    gazebo(f"lp-sea-gz{k}", c, 2.0, 2.3, 1.8, rot=20.0, sea=True)
um = A.Builder("lp-sea-umbrellas")
for (ux, uy) in ((-13.8, -106.6), (-12.3, -111.1), (-7.9, -109.6), (-22.7, -111.1), (-24.9, -115.5), (-33.1, -116.3), (-18.0, -114.0)):
    um.box(ux - 0.08, uy - 0.08, -0.5, ux + 0.08, uy + 0.08, 2.3, POST)
    straw_roof(TH.Cone(ux, uy, 2.05, 1.9, 1.1, top=0.1, seg=14), f"lp-sea-umbrella{round(-ux * 10)}-straw", 0.12, round(-uy), True)
by_the_sea(um)
um.done()

# ================================================================================================ the marquee
# The events marquee in the north-east of the grounds (Google 2026, Esri): a white tent of arched bays, 64 x 39 m, on a
# green-carpeted platform with a chequered walk along its west side.
MQ = frame_pt((143.9, 91.2), 18.5)              # u east along the tent from its west end, v across (north)
mq = A.Builder("ground-midmq-marquee")
mq.polygon([MQ(-25.0, -24.0), MQ(66.0, -24.0), MQ(66.0, 24.0), MQ(-25.0, 24.0)], 0.25, CARPET)
walls(mq, [MQ(-25.0, -24.0), MQ(66.0, -24.0), MQ(66.0, 24.0), MQ(-25.0, 24.0)], ZB / 2, 0.25, PLINTH)
mq.polygon([MQ(-29.0, -24.0), MQ(-25.0, -24.0), MQ(-25.0, 24.0), MQ(-29.0, 24.0)], 0.27, CHECK)
TW, TL, TE, TH = 19.6, 64.0, 4.6, 10.4
prof = [(-TW + 2 * TW * k / 10, TE + (TH - TE) * (1 - ((-1 + 2 * k / 10) ** 2))) for k in range(11)]
for (va, za), (vb, zb) in zip(prof, prof[1:]):
    a0, a1, b0, b1 = MQ(0.0, va), MQ(TL, va), MQ(0.0, vb), MQ(TL, vb)
    mq.quad((a0[0], a0[1], za), (a1[0], a1[1], za), (b1[0], b1[1], zb), (b0[0], b0[1], zb), FABRIC)
for uu in (0.0, TL):
    pts = [MQ(uu, -TW)] + [MQ(uu, v) for v, _ in prof] + [MQ(uu, TW)]
    zs = [0.25] + [z for _, z in prof] + [0.25]
    mq.face([(p[0], p[1], z) for p, z in zip(pts, zs)], FABRIC)
for vv in (-TW, TW):
    a, c = MQ(0.0, vv), MQ(TL, vv)
    mq.quad((a[0], a[1], 0.25), (c[0], c[1], 0.25), (c[0], c[1], TE), (a[0], a[1], TE), FABRIC)
FRAMEM = A.op("metal", "#b9bcbd", rough=0.4, metal=0.7)
for k in range(0, 13):
    uu = TL * k / 12
    for (va, za), (vb, zb) in zip(prof, prof[1:]):
        a0, a1, b0, b1 = MQ(uu - 0.15, va), MQ(uu + 0.15, va), MQ(uu - 0.15, vb), MQ(uu + 0.15, vb)
        mq.quad((a0[0], a0[1], za + 0.05), (a1[0], a1[1], za + 0.05), (b1[0], b1[1], zb + 0.05), (b0[0], b0[1], zb + 0.05), FRAMEM)
mq.done()

# ================================================================================================ the sea fence
# Along the grounds' edge over the beach (the lawn's photosphere, Dec 2018): a low white wall, white posts every 3 m and
# a wave-topped railing in pale teal, on the sea wall; behind it the terrace of lawn out to the wall, over the game's
# bluff (see SEA_T). All placed by_the_sea.
SEAWALL = A.op("stone", "#9d968a", rough=0.9, wear=0.4)
sf = A.Builder("lp-sea-fence")
for a, c in zip(SEA, SEA[1:]):
    L = math.dist(a, c)
    n_ = max(1, round(L / 12.0))
    for j in range(n_):
        p, q = lerp(a, c, j / n_), lerp(a, c, (j + 1) / n_)
        o = outward(p, q)
        p0, q0, p1, q1 = add(p, o, -0.2), add(q, o, -0.2), add(p, o, 0.2), add(q, o, 0.2)
        sf.quad((p1[0], p1[1], -0.6), (q1[0], q1[1], -0.6), (q1[0], q1[1], 0.7), (p1[0], p1[1], 0.7), WALL)
        sf.quad((p0[0], p0[1], 0.7), (q0[0], q0[1], 0.7), (q1[0], q1[1], 0.7), (p1[0], p1[1], 0.7), WHITE)
        sf.quad((p0[0], p0[1], -0.6), (q0[0], q0[1], -0.6), (q0[0], q0[1], 0.7), (p0[0], p0[1], 0.7), WALL)
        for zz, hh in ((1.45, 0.08), (0.95, 0.05)):
            sf.quad((p[0], p[1], zz), (q[0], q[1], zz), (q[0], q[1], zz + hh), (p[0], p[1], zz + hh), TEAL)
        m_ = max(1, round(L / n_ / 3.0))
        for i in range(m_):
            f = lerp(p, q, i / m_)
            sf.quad((f[0] - o[1] * 0.1, f[1] + o[0] * 0.1, 0.7), (f[0] + o[1] * 0.1, f[1] - o[0] * 0.1, 0.7),
                    (f[0] + o[1] * 0.1, f[1] - o[0] * 0.1, 1.6), (f[0] - o[1] * 0.1, f[1] + o[0] * 0.1, 1.6), WHITE)
for a, c, c2 in zip(SEA, SEA[1:], SEA[2:]):                      # (each bend closed: the two lengths' faces stand apart there)
    e0, e1 = add(c, outward(a, c), 0.2), add(c, outward(c, c2), 0.2)
    sf.quad((e0[0], e0[1], -0.6), (e1[0], e1[1], -0.6), (e1[0], e1[1], 0.7), (e0[0], e0[1], 0.7), WALL)
    sf.face([(c[0], c[1], 0.7), (e0[0], e0[1], 0.7), (e1[0], e1[1], 0.7)], WHITE)
by_the_sea(sf)
sf.done()
tb = A.Builder("lp-sea-terrace")
for k, (a, c, L, a0) in enumerate(SEA_SEG):
    t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L)
    inn = (-t[1], t[0])
    n_ = max(1, math.ceil(L / SEA_STEP))
    for j in range(n_):
        p, q = lerp(a, c, j / n_), lerp(a, c, (j + 1) / n_)
        # the sea wall's face, from well under the beach (z 0 over the sea's datum) up to the fence's foot
        w0, w1 = add(p, inn, -0.35), add(q, inn, -0.35)
        tb.quad((w1[0], w1[1], -sea_at(SEA_T, a0 + L * (j + 1) / n_)), (w0[0], w0[1], -sea_at(SEA_T, a0 + L * j / n_)),
                (w0[0], w0[1], -0.6), (w1[0], w1[1], -0.6), SEAWALL)
        # the lawn from the wall to S_IN inside it, in two bands, and a skirt at its inner edge
        for s0, s1 in ((-0.35, S_IN / 2), (S_IN / 2, S_IN)):
            tb.quad((p[0] + inn[0] * s0, p[1] + inn[1] * s0, 0.05), (q[0] + inn[0] * s0, q[1] + inn[1] * s0, 0.05),
                    (q[0] + inn[0] * s1, q[1] + inn[1] * s1, 0.05), (p[0] + inn[0] * s1, p[1] + inn[1] * s1, 0.05), LAWN2)
        i0_, i1_ = add(p, inn, S_IN), add(q, inn, S_IN)
        tb.quad((i0_[0], i0_[1], -1.2), (i1_[0], i1_[1], -1.2), (i1_[0], i1_[1], 0.05), (i0_[0], i0_[1], 0.05), LAWN2)
    if k + 1 < len(SEA_SEG):                                     # the wedge at a bend
        c2 = SEA_SEG[k + 1][1]
        L2 = math.dist(c, c2)
        inn2 = (-(c2[1] - c[1]) / L2, (c2[0] - c[0]) / L2)
        tb.face([(c[0], c[1], 0.05), add(c, inn2, S_IN) + (0.05,), add(c, inn, S_IN) + (0.05,)], LAWN2)
        tb.face([(c[0], c[1], 0.05), add(c, inn, S_IN) + (0.05,), add(c, inn2, S_IN) + (0.05,)], LAWN2)
        e0, e1, zt = add(c, inn, -0.35), add(c, inn2, -0.35), -sea_at(SEA_T, a0 + L)
        tb.quad((e1[0], e1[1], zt), (e0[0], e0[1], zt), (e0[0], e0[1], -0.6), (e1[0], e1[1], -0.6), SEAWALL)
by_the_sea(tb)
tb.done()

# ================================================================================================ the gardens
# Lawn over the grounds, cut into cells of 12 m (6 m along their edges) that follow the terrain, kept off the buildings,
# the pool deck, the car parks, the drives, the marquee and the gate: the big lawn south of the main building and the
# lawn by the village greener, the ground under the palm groves drier, the village's ground sand. Sandy paths with
# their lamp posts' line: round the big lawn, down the palm avenue to the village, from the pool to the sea, along the
# sea fence and between the chalets.
RES = A.outline(S, "w11949226")
PARKS = [A.outline(S, f) for f in ("w1446049213", "w1446049214", "w1446049215", "w1446049216")]
MAINO = A.offset_ring(A.outline(S, "w175996170"), 1.0)
CHT = [A.offset_ring(A.outline(S, f), 0.8) for f in CHALETS]
MQP = [MQ(-29.5, -24.5), MQ(66.5, -24.5), MQ(66.5, 24.5), MQ(-29.5, 24.5)]
DRIVES = [r["line"] for r in S["roads"] if r["tags"].get("highway") == "service"]
GATE = (-37.0, 75.0, 30.0, 128.0)
BIG = [(-12.0, -18.0), (58.0, -18.0), (60.0, -86.0), (2.0, -100.0), (-12.0, -95.0), (-70.0, -100.0), (-70.0, -62.0), (-12.0, -58.0)]
VILLAGE = (-20.0, -96.0, 24.0)


def seg_dist(p, a, c):
    dx, dy = c[0] - a[0], c[1] - a[1]
    l2 = dx * dx + dy * dy or 1e-9
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def near_line(p, line, d):
    return any(seg_dist(p, a, c) < d for a, c in zip(line, line[1:]))


FORECOURT = [(-124.0, 4.0), (-95.0, 20.0), (-60.0, 30.0), (-30.0, 40.0), (0.0, 45.0), (40.0, 50.0), (75.0, 78.0),
             (82.0, 112.0), (60.0, 112.0), (35.0, 90.0), (8.0, 86.0), (-5.0, 82.0), (-28.0, 74.0), (-122.0, 40.0)]


def ground_ok(p):
    if not inside(p, RES) or inside(p, MAINO) or inside(p, DECK_RING) or inside(p, MQP) or inside(p, FORECOURT[::-1]):
        return False
    if (p[0] > 60.0 and p[1] > 112.0) or (62.0 < p[0] < 100.0 and -60.0 < p[1] < -10.0):
        return False                                    # the service yards by La Road, the nursery east of the lawn
    if GATE[0] < p[0] < GATE[2] and GATE[1] < p[1] < GATE[3]:
        return False
    if any(inside(p, r) for r in PARKS) or any(inside(p, r) for r in CHT):
        return False
    if any(near_line(p, ln, 3.5) for ln in DRIVES):
        return False
    return True


def ground_mat(p):
    if math.dist(p, VILLAGE[:2]) < VILLAGE[2]:
        return SAND
    return LAWN if inside(p, BIG) else LAWN2


lb = A.Builder("drape_lp-lawns")
CELL = 12.0
xs = [p[0] for p in RES]
ys = [p[1] for p in RES]
x = math.floor(min(xs) / CELL) * CELL
while x < max(xs):
    y = math.floor(min(ys) / CELL) * CELL
    while y < max(ys):
        corners = [(x, y), (x + CELL, y), (x + CELL, y + CELL), (x, y + CELL), (x + CELL / 2, y + CELL / 2)]
        oks = [ground_ok(c) and not in_strip(c) for c in corners]
        if all(oks):
            m = ground_mat(corners[4])
            if all(ground_mat(c) == m for c in corners[:4]):
                lb.face([(c[0], c[1], 0.05) for c in corners[:4]], m)
                y += CELL
                continue
        if any(oks) or any(ground_ok((x + CELL * a, y + CELL * b)) and not in_strip((x + CELL * a, y + CELL * b)) for a in (0.25, 0.75) for b in (0.25, 0.75)):
            h = CELL / 2
            for a in (0, 1):
                for b in (0, 1):
                    x0, y0 = x + a * h, y + b * h
                    c = (x0 + h / 2, y0 + h / 2)
                    if ground_ok(c) and not in_strip(c):
                        lb.face([(x0, y0, 0.05), (x0 + h, y0, 0.05), (x0 + h, y0 + h, 0.05), (x0, y0 + h, 0.05)], ground_mat(c))
        y += CELL
    x += CELL
for f in CHALETS:                                  # a ring of lawn round each chalet's terrace (the cells stop short)
    r0 = A.offset_ring(A.outline(S, f), 0.7)
    r1 = A.offset_ring(r0, 4.5)
    for i in range(6):
        j = (i + 1) % 6
        lb.quad((r0[i][0], r0[i][1], 0.04), (r1[i][0], r1[i][1], 0.04), (r1[j][0], r1[j][1], 0.04), (r0[j][0], r0[j][1], 0.04), LAWN2)
lb.done()

PATHS = [
    [(-64.0, -33.0), (-36.0, -25.0), (-8.0, -19.5), (28.0, -23.0), (57.0, -20.0)],          # round the big lawn
    [(-12.0, -21.0), (-12.0, -50.0), (-12.0, -72.0)],                                        # the palm avenue
    [(-95.0, -69.0), (-86.0, -88.0), (-70.0, -108.0), (-50.0, -121.0)],                      # the pool to the sea
    [(-8.0, -114.0), (30.0, -100.0), (78.0, -84.0), (100.0, -72.0)],                         # along the sea fence
    [(-125.0, -12.0), (-180.0, -14.0), (-181.0, -150.0), (-150.0, -160.0)],                  # between the chalets
    [(-180.0, -14.0), (-224.0, -22.0), (-224.0, -158.0)],
    [(-123.0, -86.0), (-150.0, -88.0)],
    [(60.0, -30.0), (110.0, -20.0), (150.0, -16.0), (190.0, 8.0), (225.0, 30.0)],           # the east grove
    [(150.0, -16.0), (165.0, 30.0), (200.0, 60.0)],
]
# spurs from each chalet's terrace to the nearest path
for f in CHALETS:
    r = A.outline(S, f)
    c = centroid(r)
    best = None
    for ln in PATHS:
        for a, b2 in zip(ln, ln[1:]):
            d = seg_dist(c, a, b2)
            if best is None or d < best[0]:
                dx, dy = b2[0] - a[0], b2[1] - a[1]
                t = max(0.0, min(1.0, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / (dx * dx + dy * dy)))
                best = (d, (a[0] + t * dx, a[1] + t * dy))
    if best and best[0] < 45:
        PATHS.append([lerp(c, best[1], 15.0 / best[0]) if best[0] > 15 else c, best[1]])
pa = A.Builder("drape_lp-paths")
ps = A.Builder("lp-sea-paths")                                   # the pieces on the terrace
for ln in PATHS:
    for a, c in zip(ln, ln[1:]):
        L = math.dist(a, c)
        n_ = max(1, math.ceil(L / 9.0))
        o = outward(a, c)
        for j in range(n_):
            p, q = lerp(a, c, j / n_), lerp(a, c, (j + 1) / n_)
            p0, q0, p1, q1 = add(p, o, -1.1), add(q, o, -1.1), add(p, o, 1.1), add(q, o, 1.1)
            (ps if in_strip(lerp(p, q, 0.5)) else pa).quad((p1[0], p1[1], 0.09), (q1[0], q1[1], 0.09), (q0[0], q0[1], 0.09), (p0[0], p0[1], 0.09), PATH)
pa.done()
by_the_sea(ps)
ps.done()

# ================================================================================================ planting
# Coconut palms through the grounds as the satellite shows them: dense groves among the chalets, west and east, rows
# down the palm avenue and along the big lawn, round the pool and the village, along the sea fence; a few broad trees
# on the car parks' islands and by La Road; shrubs at the pool and the restaurant's terraces.
import random
rnd = random.Random(1170)
plants = []


def free(p, clear=2.5):
    if not ground_ok(p):
        return False
    if any(near_line(p, ln, clear) for ln in PATHS):
        return False
    return True


def grove(x0, y0, x1, y1, step, scale=(0.85, 1.1)):
    y = y0
    while y < y1:
        x = x0 + (step / 2 if int((y - y0) / step) % 2 else 0.0)
        while x < x1:
            p = (x + rnd.uniform(-0.35, 0.35) * step, y + rnd.uniform(-0.35, 0.35) * step)
            if free(p) and not any(inside(p, A.offset_ring(r, 2.5)) for r in CHT):
                plants.append(("palm", p[0], p[1], rnd.uniform(*scale)))
            x += step
        y += step * 0.87


grove(-272.0, -196.0, -122.0, -8.0, 8.6)                      # the west grove among the chalets
grove(80.0, -60.0, 268.0, 90.0, 8.6)                          # the east grove
grove(40.0, -16.0, 80.0, 46.0, 8.0)                           # east of the hall
grove(-66.0, -58.0, -18.0, -6.0, 7.8)                         # between the pool and the big lawn
for yy in range(-24, -80, -6):                                # the palm avenue
    for xx in (-15.2, -8.8):
        plants.append(("palm", xx + rnd.uniform(-0.3, 0.3), yy + rnd.uniform(-0.6, 0.6), rnd.uniform(0.95, 1.15)))
for yy in range(-22, -88, -6):                                # the big lawn's east edge, two rows
    for xx in (55.0, 61.5):
        p = (xx + rnd.uniform(-0.5, 0.5), yy + rnd.uniform(-0.8, 0.8))
        if ground_ok(p):
            plants.append(("palm", p[0], p[1], rnd.uniform(0.95, 1.15)))
for xx in range(0, 52, 8):                                    # along the lawn's north path
    plants.append(("palm", xx + 2.0, -16.0 + rnd.uniform(-0.5, 0.5), rnd.uniform(0.9, 1.1)))
for a, c in zip(SEA[4:9], SEA[5:10]):                          # along the sea fence, where the ground is level
    L = math.dist(a, c)
    for j in range(int(L / 9.0)):
        m = lerp(a, c, (j + 0.5) / int(L / 9.0))
        p = add(m, outward(a, c), -max(5.0, sea_at(SEA_STOP, sea_proj(m)[0]) + 2.5))
        if ground_ok(p) and not any(math.dist(p, g) < 4.0 for g in BEACH_GZ) and math.dist(p, VILLAGE[:2]) > 22:
            plants.append(("palm", p[0], p[1], rnd.uniform(0.9, 1.15)))
for (px, py) in ((-118.0, -30.0), (-117.5, -42.0), (-117.0, -54.0), (-112.0, -64.0), (-102.0, -71.0), (-88.0, -69.0),
                 (-76.0, -64.0), (-64.0, -56.0), (-62.0, -44.0), (-63.0, -24.0), (-70.0, -14.0), (-89.0, -38.5)):
    plants.append(("palm", px, py, rnd.uniform(0.9, 1.1)))          # round the pool deck, one on the tongue
for (px, py, s_) in ((-37.0, -72.0, 1.0), (-48.0, -82.0, 0.95), (-55.0, -96.0, 1.05), (-4.0, -86.0, 1.0), (6.0, -82.0, 0.9),
                     (-44.0, -110.0, 1.0), (8.0, -95.0, 1.0), (-58.0, -70.0, 1.0), (-30.0, -64.0, 1.05), (20.0, -60.0, 1.0),
                     (35.0, -45.0, 1.0), (40.0, -72.0, 1.0)):
    plants.append(("palm", px, py, s_))                              # scattered on the lawns, round the village
for (px, py) in ((2.0, 66.0), (8.0, 62.0), (14.0, 70.0), (18.0, 64.0), (-2.0, 72.0), (24.0, 69.0)):
    plants.append(("palm", px, py, 0.85))                           # the planted islands at the porte-cochere
for (px, py) in ((-120.0, 62.0), (-100.0, 70.0), (-80.0, 80.0), (-60.0, 90.0), (40.0, 128.0), (60.0, 133.0)):
    if inside((px, py), RES):
        plants.append(("tree", px, py, 0.7))                         # broad trees along La Road
for k in range(18):                                                # the tree line along the west boundary
    plants.append(("tree", -281.0 + rnd.uniform(-2.0, 2.0), -42.0 - 8.0 * k, rnd.uniform(0.6, 0.85)))
for (px, py) in ((-108.0, -25.5), (-100.0, -21.5), (-92.0, -17.5), (-86.0, -14.0), (-70.0, -22.0), (-67.0, -40.0),
                 (-24.0, -14.0), (-12.0, -12.0), (-35.0, -20.0), (8.0, -12.0), (20.0, -9.0)):
    plants.append(("shrub", px, py, 0.6))                            # the pool's and terraces' beds

# none on the bluff's slope by the sea, where the game's terrain falls to the beach (SEA_STOP)
def on_level(x, y):
    prm, sd = sea_proj((x, y))
    return prm is None or sd < -3.0 or sd >= sea_at(SEA_STOP, prm) + 1.5


plants = [pl for pl in plants if on_level(pl[1], pl[2])]

# low clipped beds (the game's hedges): ixora and duranta along the big lawn's north path and the palm avenue, round the
# pool deck's lawn side (the lawn's photospheres, Dec 2018: planted borders edged with stones along the paths)
hedges = []
for ln, plant in ((PATHS[0], 2), (PATHS[1], 0)):
    for a, c in zip(ln, ln[1:]):
        o = outward(a, c)
        for sd in (-1.0, 1.0):
            pts = [add(lerp(a, c, 0.08), o, sd * 2.0), add(lerp(a, c, 0.92), o, sd * 2.0)]
            if all(ground_ok(q) for q in pts):
                hedges.append((pts, 0.5, 0.7, plant, 1, 0.7, 0.4 if plant == 2 else 0.0, 0.0))
hedges.append(([(-66.0, -28.0), (-65.5, -48.0), (-73.0, -59.0)], 0.6, 0.8, 4, 1, 0.6, 0.0, 0.0))
hedges.append(([(-111.0, -64.0), (-98.0, -69.5), (-84.0, -66.5)], 0.6, 0.8, 2, 1, 0.6, 0.3, 0.0))

# ================================================================================================ ground levels
# Each block stands on the mean of the terrain at its box's corners and middle (src/gen/landmark.ts); where the game's
# terrain rises more than that under its walls (it slopes 2 to 4 m across the main building towards the sea, where the
# real building is level), the block is raised so the terrain never covers its floor: a plinth shows on the low side
# (the walls run ZB below). Measured on the game's terrain (window.__accra.groundAt), 22 Oct 2026.
LIFT = {'midch12': 0.29, 'midmb1': 0.94, 'midmc1': 0.98, 'midmh1': 1.16, 'midmh3': 0.13, 'midmq': 0.08, 'midmw1': 1.0, 'midmw2': 0.17,
        'midmw3': 0.67}
for o in bpy.data.objects:
    if o.type == "MESH" and o.name.startswith("ground-"):
        dz = LIFT.get(o.name.split("-")[1], 0.0)
        if dz:
            o.data.transform(Matrix.Translation((0.0, 0.0, dz)))

# ================================================================================================ out
A.write_plants(LID, S, plants)
A.write_hedges(LID, S, hedges)
A.export(LID, texcoords=True)
