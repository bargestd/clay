"""Kotoka International Airport, Terminal 3, Accra (Mapa Construction with Arup; opened to traffic September 2018).

Rebuilt on 22 Oct 2026 from Kobina's fifteen pictures of the terminal ("rebuild what we have with it to make it more like
it's supposed to look"); the reference pass is docs/hero/landmarks/kotoka-t3.md.

References (looked at only): Kobina's pictures of 22 Oct 2026 (the landside from the south-west and the north-west by
drone, about 2018-19; the front from the west, mid 2018; the airside links and towers from the south; the car-park
walkways, 2018; the arrivals curb at night; the departures curb and its canopy posts, about 2024; the north mosaic box,
Mar 2023, a Google Maps photo by Dave Hayibor; the apron at gate C5); Wikimedia Commons "Kotoka Int. Airport T3.jpg"
(Enock4seth, 2019, CC BY-SA 4.0) and "Jan 2019 Kotoka Airport Terminal 3.jpg" (Sm105, CC BY-SA 4.0), the arrivals front
from the car park; GACL's opening photos (18 Jun 2018); Esri and Google satellite imagery for the plan, the skylights,
the plant strips, the links and the towers; Open Buildings 2.5D (2023) for relative heights. Facts: airport-technology.com
and GACL (48,268 m2, five levels, 6 contact stands, 6 fixed links, 7 jet bridges).

Plan: OSM, in the pier frame (s along the pier's apron face, bearing 22.8 deg; d out to the apron, negative landside;
origin at the pier's south-east corner): the pier way/598559575 (376 x 19.5 m), the processor behind it from s 125 to 257
with its front at d -109.8 (the "International Arrivals" outline way/1210036876 is its front bay, part of the building),
the north hall way/940757709, the south (CIP) hall way/1068436501, the six fixed links way/1338018704-09 and the seven jet
bridges (footway bridges 1222374930-36), the two covered walkways way/1210009229-30. Heights are read from the photos
(no drawings were found): see the doc.

- The processor under the long curved roof: a wing in section, its landside eave at 16 m over the forecourt on a thick
  rounded white fascia, rising in a convex curve over the first 30 m and then nearly flat to its crown (~26 m) on the
  airside, where a white band with the lounges' windows stands over the pier's roof; rounded front corners; light grey
  standing-seam metal with four transverse skylights (dark glass with a light raised panel at their airside end).
- Its front: the departures facade on the curb, shopfronts under a cream overhang and glazing over it to the roof's cream
  soffit; the arrivals glazing at grade beneath the departures sidewalk, the sidewalk's columns in violet mosaic; white
  corners. Its ends: lower flat-roofed plant strips
  with air-conditioning plant, screened by the teal-blue perforated mosaic (south face, and a band on the north face over
  the north hall), the mosaic box at the north-west corner with a white stair box at its foot, white walls above.
- The north hall (white and ribbed metal) and the CIP hall (white, glazed at the foot, its entrance canopy and blank sign
  to the south car park): flat-roofed boxes lower than the processor, plant on their roofs.
- The departures curb (Kobina's six pictures of 22 Oct 2026, about 2024): from the road's edge a curb up to a concrete
  strip with the shed's posts and a row of black and yellow bollards, a floor drain, the tiled floor to the facade. The
  shed: one row of grey steel posts, each bending out over the road into the main beam of the large roof (translucent
  panels on purlins with X bracing, rising to a thin edge over the road's middle), a smaller curved hood over the bend
  rolling down over the tiles; two links, cream translucent barrel roofs on dark portal frames, from the doors out to
  it; blue cladding at those doors.
- The viaduct (the departures road's loop up from the south, the curb, the ramp down to the north): its road is the
  game's, laid by the roads stage at its height and width (pipeline/accra_pipeline/viaducts.py, which writes
  blender/sites/kotoka-t3-viaduct.json); the model is what carries it (k6, k11, k12, k20): pale concrete parapets and
  edge beams, a shallow box on single rectangular piers every ~12 m, walls down to the ground at the ramps' feet; along
  the frontage a flat slab on the violet arrivals columns and a row of white ones, a footway behind the outer parapet
  and a deep fascia (its "KOTOKA INTERNATIONAL AIRPORT" letters left out: the band is blank).
- The arrivals curb canopy: a dark segmental barrel on inverted-J posts along the car-park side of the arrivals road.
- The two covered walkways across the car park: dark ribbed barrel roofs in four stepped segments on arched anthracite
  portal frames.
- The pier: white base at apron level, the gate level a two-tier curtain wall of grey-green glass on a 1.5 m grid, a
  rounded white fascia, a light roof with a shallow ridge and plant at its north end; no skylight along it. A strip of blue
  mosaic beside each link.
- Six fixed links: glazed corridors on slender white piers, each ending in a square blue-mosaic tower with its yellow
  gate sign (blank) on a post, a rotunda, and an apron-drive jet bridge (two at gate 6) with blue side panels and a cab.

Guessed: every height (from photos, +-1 to 3 m), the skylights' positions along the roof (+-8 m), the mosaic's exact
pattern (generated in its colours and panel sizes), the canopies' extents, the CIP hall's west porch, the stair box; the
viaduct's ramps (7.4% up the loop, 3.4% down the north ramp: steep enough to clear the arrivals road), its pier spacing
and its deck's depth; the shed's dimensions (+-1 m) and the links' places along the front (+-3 m, from the satellite).

Grounding: the terminal stands rigid at the anchor's ground (58.3 m in the game's terrain); the game's terrain under it
is not level (the forecourt ~1 m lower, the apron ~1.8 m higher), so the landside parts are set on the forecourt (FG) and
the pier on the apron (APRON). The links, the canopies and the walkways out on the apron and the car park hug the terrain
(drape_*), their heights over the ground under them.
"""
import json
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
from mathutils import Vector  # noqa: E402

A.reset()
S = A.site("kotoka-t3")

# ------------------------------------------------------------------------------------------------ the pier frame
T3 = A.outline(S, "w598559575")
O = T3[5]                                             # the pier's south-east corner (site metres)
_tx, _ty = T3[20][0] - O[0], T3[20][1] - O[1]
_l = math.hypot(_tx, _ty)
TX, TY = _tx / _l, _ty / _l                           # s: along the pier, NNE
NX, NY = TY, -TX                                      # d: out to the apron, ESE


def W(s, d, z=0.0):
    """pier frame -> site metres"""
    return (O[0] + TX * s + NX * d, O[1] + TY * s + NY * d, z)


def SD(p):
    return ((p[0] - O[0]) * TX + (p[1] - O[1]) * TY, (p[0] - O[0]) * NX + (p[1] - O[1]) * NY)


TV = Vector((TX, TY, 0.0))                            # the frame's axes in the world
NV = Vector((NX, NY, 0.0))

# ------------------------------------------------------------------------------------------------ levels (model z)
# The model's z = 0 is the game's terrain at the anchor (58.3 m). Measured in the game (22 Oct 2026, picking the ground):
# the forecourt and the arrivals road 57.0-57.5, the processor's footprint 57.2-58.6, the halls' 58.2-59.5, the apron
# along the pier's face 59.9-60.5.
FG = -1.0                                             # the forecourt, the arrivals level
DZ = FG + 7.5                                         # the departures level: the sidewalk on the curb
APRON = 1.8                                           # the apron at the pier's face
PIER_TOP = APRON + 16.0                               # the pier's rounded fascia
ZB = -3.0                                             # walls run down to here

# ------------------------------------------------------------------------------------------------ looks
WHITE = A.op("render", "#e6e4df", rough=0.75, wear=0.25)          # walls, the SW corner, the bands
FASCIA = A.op("precast", "#eceae5", rough=0.6, wear=0.2)          # the rounded fascias
BEIGE = A.op("render", "#d8d2c4", rough=0.8, wear=0.3)            # the service sides
ROOF = A.op("ribbed", "#b5b8b8", rough=0.5, metal=0.4, wear=0.25)  # the curved roof's standing seams
ROOF_FLAT = A.op("metal", "#d6d3cc", rough=0.65, metal=0.3, wear=0.35)
PIER_ROOF = A.op("ribbed", "#d3d3cf", rough=0.5, metal=0.45, wear=0.3)
SKY_GL = A.gl("#5e6a72", 0.5)                                      # the skylights
SKY_END = A.op("louvre", "#e2dccb", rough=0.6, wear=0.2)          # their raised light panels
SOFFIT = A.op("render", "#cfbfa7", rough=0.8, wear=0.2)           # the cream soffit over the departures facade
GL_DEP = A.gl("#2f3d46", 0.45, rooms=True)                         # the departures and arrivals glazing
GL_PIER = A.gl("#557a84", 0.5, rooms=True)                         # the pier's grey-green curtain wall
GL_LINK = A.gl("#7fa9a4", 0.4)                                     # the fixed links' glazing
GL_BAND = A.gl("#3c4a52", 0.45, rooms=True)                        # the lounges' windows in the airside band
MULL = A.op("metal", "#8f969b", rough=0.4, metal=0.7)             # the pier's grey mullions
MULL_D = A.op("metal", "#3a3634", rough=0.5, metal=0.6)           # the departures facade's dark frames
SCREEN_IN = A.op("metal", "#34424c", rough=0.6, metal=0.4)        # the back of the mosaic screens
MOSAIC = [A.op("panel", c, rough=0.5, metal=0.4, wear=0.15) for c in ("#0a6e9e", "#0b4470", "#13a3c4", "#6cc6d6", "#bfe3ee")]
TOWER = [A.op("panel", c, rough=0.5, metal=0.4, wear=0.15) for c in ("#1b409c", "#7299cd", "#4d74b8")]
RIBBED = A.op("ribbed", "#cbc7bd", rough=0.5, metal=0.5, wear=0.3)  # the north hall's horizontally ribbed walls
CONC = A.op("render", "#c9c6be", rough=0.85, wear=0.35)           # the curb's concrete strip
PAVE = A.op("tile", "#d2cdc4", rough=0.8, wear=0.35)              # the departures sidewalk
VIOLET = A.op("tile", "#454d69", rough=0.6, wear=0.15)            # the arrivals columns' mosaic
LILAC = A.op("tile", "#8e99c2", rough=0.6, wear=0.15)
STEEL_D = A.op("metal", "#34302e", rough=0.5, metal=0.6, wear=0.15)  # the departures canopy's posts and beams
CANOPY = A.clear("#d6d6d8", 0.78)                                   # its translucent panels
ARR = A.op("metal", "#2a2b28", rough=0.5, metal=0.5, wear=0.2)    # the arrivals canopy
WALK = A.op("metal", "#353834", rough=0.5, metal=0.6, wear=0.2)   # the walkways' frames
WALK_ROOF = A.op("ribbed", "#3e413d", rough=0.55, metal=0.5, wear=0.25)
SILVER = A.op("metal", "#c8ccd0", rough=0.4, metal=0.6, wear=0.2)  # the jet bridges' tunnels
BLUE_P = A.op("panel", "#264083", rough=0.5, metal=0.3)           # their blue side panels
YELLOW = A.op("panel", "#e7b416", rough=0.5)                      # the gate signs (blank)
DARK = A.op("metal", "#2e3236", rough=0.6, metal=0.4)             # doors, louvres, wheels, the CIP sign board
AC = A.op("metal", "#b9bcbc", rough=0.5, metal=0.5, wear=0.3)     # air-conditioning plant
DUCT = A.op("metal", "#9a9fa3", rough=0.5, metal=0.6, wear=0.3)

walls = A.Builder("t3-walls")                         # everything rigid, opaque
glass = A.Builder("t3-glass")
clear = A.Builder("t3-clear")
air = A.Builder("drape_t3-links")                     # the links, towers and bridges, on the apron
land = A.Builder("drape_t3-canopies")                 # the arrivals canopy and the walkways, on the car park


# ------------------------------------------------------------------------------------------------ helpers (s, d, z)
def face(b, pts, mat, out=None):
    """A face from (s, d, z) points; with `out` (ds, dd, dz) it is wound to face that way."""
    w = [Vector(W(*p)) for p in pts]
    if out is not None:
        n = Vector((0.0, 0.0, 0.0))
        for i in range(1, len(w) - 1):
            n += (w[i] - w[0]).cross(w[i + 1] - w[0])
        o = TV * out[0] + NV * out[1] + Vector((0, 0, out[2]))
        if n.dot(o) < 0:
            w = w[::-1]
    b.face([tuple(v) for v in w], mat)


def box(b, s0, s1, d0, d1, z0, z1, mat, top=True, bottom=False, skip=()):
    """A box in the frame; skip: sides left out ('-s', '+s', '-d', '+d')."""
    if "-s" not in skip:
        face(b, [(s0, d0, z0), (s0, d1, z0), (s0, d1, z1), (s0, d0, z1)], mat, (-1, 0, 0))
    if "+s" not in skip:
        face(b, [(s1, d0, z0), (s1, d1, z0), (s1, d1, z1), (s1, d0, z1)], mat, (1, 0, 0))
    if "-d" not in skip:
        face(b, [(s0, d0, z0), (s1, d0, z0), (s1, d0, z1), (s0, d0, z1)], mat, (0, -1, 0))
    if "+d" not in skip:
        face(b, [(s0, d1, z0), (s1, d1, z0), (s1, d1, z1), (s0, d1, z1)], mat, (0, 1, 0))
    if top:
        face(b, [(s0, d0, z1), (s1, d0, z1), (s1, d1, z1), (s0, d1, z1)], mat, (0, 0, 1))
    if bottom:
        face(b, [(s0, d0, z0), (s1, d0, z0), (s1, d1, z0), (s0, d1, z0)], mat, (0, 0, -1))


def wall_d(b, s0, s1, d, z0, z1, mat, out):
    """a wall in the plane d = const, facing out (+1: the apron side, -1: landside)"""
    face(b, [(s0, d, z0), (s1, d, z0), (s1, d, z1), (s0, d, z1)], mat, (0, out, 0))


def wall_s(b, d0, d1, s, z0, z1, mat, out):
    """a wall in the plane s = const, facing out (+1: north, -1: south)"""
    face(b, [(s, d0, z0), (s, d1, z0), (s, d1, z1), (s, d0, z1)], mat, (out, 0, 0))


def mull_d(b, s, d, out, z0, z1, mat, w=0.16, depth=0.18):
    """a mullion on a d-wall: its face and two flanks"""
    e = d + out * depth
    face(b, [(s - w / 2, e, z0), (s + w / 2, e, z0), (s + w / 2, e, z1), (s - w / 2, e, z1)], mat, (0, out, 0))
    for sgn in (-1, 1):
        x = s + sgn * w / 2
        face(b, [(x, d, z0), (x, e, z0), (x, e, z1), (x, d, z1)], mat, (sgn, 0, 0))


def mull_s(b, d, s, out, z0, z1, mat, w=0.16, depth=0.18):
    e = s + out * depth
    face(b, [(e, d - w / 2, z0), (e, d + w / 2, z0), (e, d + w / 2, z1), (e, d - w / 2, z1)], mat, (out, 0, 0))
    for sgn in (-1, 1):
        y = d + sgn * w / 2
        face(b, [(s, y, z0), (e, y, z0), (e, y, z1), (s, y, z1)], mat, (0, sgn, 0))


def sweep(b, pts_sdz, sec, mat, side=None):
    """A tube along (s, d, z) points (accra's sweep); side: 's' or 'd' for paths in a vertical plane."""
    axis = None if side is None else (tuple(TV) if side == "s" else tuple(NV))
    b.sweep([W(*p) for p in pts_sdz], sec, mat, side_axis=axis)


def rect(w, h):
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]


def mosaic_cells(nu, nv, weights, seed):
    """A pixel-camouflage colour grid (nu x nv) in len(weights) colours: colour 0 the ground, colour 1 in patches of up
    to 5 x 3 cells over it, the others laid over both as rectangles of up to 3 x 2 cells (the palest 3 x 1) until each
    covers about its share (k17, k18, k23)."""
    rng = random.Random(seed)
    tot = sum(weights)
    share = [w / tot for w in weights]
    g = [[0] * nu for _ in range(nv)]
    n1 = 0
    while n1 < share[1] * nu * nv:
        w, h = rng.randint(1, 5), rng.randint(1, 3)
        i, j = rng.randrange(nu), rng.randrange(nv)
        for jj in range(j, min(nv, j + h)):
            for ii in range(i, min(nu, i + w)):
                if g[jj][ii] == 0:
                    g[jj][ii] = 1
                    n1 += 1
    for c in range(2, len(weights)):
        want, got, tries = share[c] * nu * nv, 0, 0
        while got < want and tries < 4000:
            tries += 1
            w, h = rng.randint(1, 3), rng.randint(1, 1 if c == len(weights) - 1 else 2)
            i, j = rng.randrange(nu), rng.randrange(nv)
            for jj in range(j, min(nv, j + h)):
                for ii in range(i, min(nu, i + w)):
                    if g[jj][ii] < 2:
                        got += 1
                    g[jj][ii] = c
    return g


def mosaic(b, plane, fixed, a0, a1, z0, z1, out, mats, weights, cell=(1.4, 1.25), seed=1, off=0.03):
    """Perforated panels over a wall: plane 'd' (a wall along s at d = fixed) or 's' (along d at s = fixed), from a0 to
    a1 along it, z0 to z1; runs of one colour drawn as one face."""
    nu = max(1, round(abs(a1 - a0) / cell[0]))
    nv = max(1, round((z1 - z0) / cell[1]))
    g = mosaic_cells(nu, nv, weights, seed)
    du, dv = (a1 - a0) / nu, (z1 - z0) / nv
    f = fixed + out * off
    for j in range(nv):
        i = 0
        while i < nu:
            c = g[j][i]
            k = i
            while k + 1 < nu and g[j][k + 1] == c:
                k += 1
            u0, u1 = a0 + du * i, a0 + du * (k + 1)
            za, zb = z0 + dv * j, z0 + dv * (j + 1)
            if plane == "d":
                face(b, [(u0, f, za), (u1, f, za), (u1, f, zb), (u0, f, zb)], mats[c], (0, out, 0))
            else:
                face(b, [(f, u0, za), (f, u1, za), (f, u1, zb), (f, u0, zb)], mats[c], (out, 0, 0))
            i = k + 1


MOSAIC_W = (43, 20, 22, 12, 3)                        # ocean (the ground), navy, cyan, aqua, pale (k17, k18)
TOWER_W = (55, 37, 8)


def units(b, s0, s1, d0, d1, z, ns, nd, size=(2.4, 1.6, 1.8), seed=3):
    """rows of air-conditioning units on a flat roof"""
    rng = random.Random(seed)
    for i in range(ns):
        for j in range(nd):
            if rng.random() < 0.18:
                continue
            sc = s0 + (s1 - s0) * (i + 0.5) / ns
            dc = d0 + (d1 - d0) * (j + 0.5) / nd
            h = size[2] * (0.8 + 0.4 * rng.random())
            box(b, sc - size[0] / 2, sc + size[0] / 2, dc - size[1] / 2, dc + size[1] / 2, z, z + h, AC)


def nose(b, path, mat, depth=1.8, bulge=0.65, cap=0.5):
    """A thick rounded fascia along a polyline of (s, d, z_top, (out_s, out_d)) points: a rounded nose standing out
    `bulge` from the line, from z_top - depth to z_top + 0.3, with a lip back over the roof."""
    prof = [(0.0, -depth), (bulge * 0.55, -depth + 0.15), (bulge * 0.95, -depth * 0.62), (bulge, -depth * 0.3),
            (bulge * 0.8, 0.05), (bulge * 0.35, 0.28), (-cap, 0.32)]
    rings = []
    for s, d, z, (os_, od) in path:
        rings.append([(s + os_ * o, d + od * o, z + h) for o, h in prof])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(len(prof) - 1):
            a, c = r0[k], r0[k + 1]
            e, f_ = r1[k + 1], r1[k]
            face(b, [a, c, e, f_], mat)


# ================================================================================================ the processor's roof
R_S0, R_S1 = 132.5, 250.0                             # its south and north edges
D_EAVE, D_AIR = -112.0, -19.5                         # the landside eave, the airside edge (the pier's landside face)
Z_EAVE, Z_CROWN = FG + 16.5, FG + 26.5                # 16.5 m over the forecourt; the crown ~26 m
RC = 5.0                                              # the front corners' radius in plan
FH = FG + 14.5                                        # the departures facade's head, under the soffit


def zr(d):
    """the roof's height across its depth: a convex rise over the first ~30 m, then nearly flat to the crown"""
    u = min(1.0, max(0.0, (d - D_EAVE) / (D_AIR - D_EAVE)))
    return Z_EAVE + (Z_CROWN - Z_EAVE) * (1.0 - (1.0 - u) ** 2.5)


def inset(d):
    e = d - D_EAVE
    if e >= RC:
        return 0.0
    return RC - math.sqrt(max(0.0, RC * RC - (RC - e) ** 2))


ST = [D_EAVE + RC * (1 - math.cos(math.pi / 2 * k / 5)) for k in range(6)]
ST += [D_EAVE + RC + (D_AIR - D_EAVE - RC) * (k / 11) ** 1.35 for k in range(1, 12)]
lo = lambda d: R_S0 + inset(d)
hi = lambda d: R_S1 - inset(d)
for da, db in zip(ST, ST[1:]):
    face(walls, [(lo(da), da, zr(da)), (hi(da), da, zr(da)), (hi(db), db, zr(db)), (lo(db), db, zr(db))], ROOF, (0, 0, 1))

# the rounded fascia round the eave, the corners and the end edges; and the airside edge
path = []
for d in reversed(ST):
    path.append([lo(d), d, zr(d)])
for d in ST:
    path.append([hi(d), d, zr(d)])
cs, cd = (R_S0 + R_S1) / 2, -60.0
out = []
for i, p in enumerate(path):
    a, c = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
    ts, td = c[0] - a[0], c[1] - a[1]
    L = math.hypot(ts, td) or 1.0
    ns_, nd_ = td / L, -ts / L
    if ns_ * (p[0] - cs) + nd_ * (p[1] - cd) < 0:
        ns_, nd_ = -ns_, -nd_
    out.append((p[0], p[1], p[2], (ns_, nd_)))
nose(walls, out, FASCIA, depth=1.5, bulge=0.7)
nose(walls, [(R_S0, D_AIR, Z_CROWN, (0, 1)), (R_S1, D_AIR, Z_CROWN, (0, 1))], FASCIA, depth=1.2, bulge=0.5)

# the four transverse skylights: dark glass on the curve, a light raised panel at their airside end, low upstands
SKY_S = [142.0, 174.5, 207.0, 239.5]
SKY_D = [-93.0, -51.0, -37.0]
for sc in SKY_S:
    s0, s1 = sc - 3.0, sc + 3.0
    ds = [SKY_D[0] + (SKY_D[1] - SKY_D[0]) * k / 6 for k in range(7)]
    for da, db in zip(ds, ds[1:]):
        face(glass, [(s0, da, zr(da) + 0.35), (s1, da, zr(da) + 0.35), (s1, db, zr(db) + 0.35), (s0, db, zr(db) + 0.35)], SKY_GL, (0, 0, 1))
        for x, o in ((s0, -1), (s1, 1)):
            face(walls, [(x, da, zr(da)), (x, db, zr(db)), (x, db, zr(db) + 0.35), (x, da, zr(da) + 0.35)], MULL, (o, 0, 0))
    face(walls, [(s0, ds[0], zr(ds[0])), (s1, ds[0], zr(ds[0])), (s1, ds[0], zr(ds[0]) + 0.35), (s0, ds[0], zr(ds[0]) + 0.35)], MULL, (0, -1, 0))
    # glazing bars across the strip
    for da in ds[1:-1]:
        box(walls, s0, s1, da - 0.08, da + 0.08, zr(da) + 0.3, zr(da) + 0.45, MULL, skip=("-s", "+s"))
    da, db = SKY_D[1], SKY_D[2]
    za, zb = zr(da) + 0.9, zr(db) + 0.9
    face(walls, [(s0, da, za), (s1, da, za), (s1, db, zb), (s0, db, zb)], SKY_END, (0, 0, 1))
    face(walls, [(s0, da, zr(da)), (s1, da, zr(da)), (s1, da, za), (s0, da, za)], SKY_END, (0, -1, 0))
    for x, o in ((s0, -1), (s1, 1)):
        face(walls, [(x, da, zr(da)), (x, db, zr(db)), (x, db, zb), (x, da, za)], SKY_END, (o, 0, 0))

# ---- the airside band over the pier's roof: the lounges' windows, a blank band where the letters are, white
s0, s1 = R_S0, R_S1
wall_d(walls, s0, s1, D_AIR, PIER_TOP - 1.0, FG + 21.0, WHITE, 1)
wall_d(glass, s0 + 2.0, s1 - 2.0, D_AIR + 0.01, FG + 21.0, FG + 23.2, GL_BAND, 1)
wall_d(walls, s0, s0 + 2.0, D_AIR, FG + 21.0, FG + 23.2, WHITE, 1)
wall_d(walls, s1 - 2.0, s1, D_AIR, FG + 21.0, FG + 23.2, WHITE, 1)
wall_d(walls, s0, s1, D_AIR, FG + 23.2, Z_CROWN, WHITE, 1)
n = int((s1 - s0 - 4.0) / 3.0)
for k in range(n + 1):
    mull_d(walls, s0 + 2.0 + (s1 - s0 - 4.0) * k / n, D_AIR, 1, FG + 21.0, FG + 23.2, MULL_D, w=0.2, depth=0.15)
box(walls, s0, s1, D_AIR, D_AIR + 0.35, FG + 23.2, FG + 23.5, WHITE, skip=("-d",))

# ================================================================================================ the processor's walls
F0, F1 = 134.4, 248.9                                 # the front, at d -109.8 (OSM)
DF = -109.8
# ---- the front: arrivals glazing at grade, the departures facade above the sidewalk, white corners
wall_d(walls, F0, F1, DF, ZB, FG - 0.6, WHITE, -1)
wall_d(glass, F0 + 3.0, F1 - 3.0, DF, FG - 0.6, DZ - 1.2, GL_DEP, -1)
ZSH = DZ + 5.0                                        # the shopfronts' head, under the cream overhang (k19, k20)
wall_d(glass, F0 + 3.0, F1 - 3.0, DF, DZ, ZSH, GL_DEP, -1)
wall_d(glass, F0 + 3.0, F1 - 3.0, DF, ZSH + 0.7, FH, GL_DEP, -1)
for s0, s1 in ((F0, F0 + 3.0), (F1 - 3.0, F1)):
    wall_d(walls, s0, s1, DF, FG - 0.6, FH, WHITE, -1)
wall_d(walls, F0, F1, DF, DZ - 1.2, DZ, WHITE, -1)
nb = int((F1 - F0 - 6.0) / 3.0)
for k in range(nb + 1):
    s = F0 + 3.0 + (F1 - F0 - 6.0) * k / nb
    mull_d(walls, s, DF, -1, DZ, ZSH, MULL_D, w=0.2, depth=0.2)
    mull_d(walls, s, DF, -1, ZSH + 0.7, FH, MULL_D, w=0.16, depth=0.15)
    if k % 2 == 0:
        mull_d(walls, s, DF, -1, FG - 0.6, DZ - 1.2, MULL_D, w=0.25, depth=0.15)
box(walls, F0 + 3.0, F1 - 3.0, DF - 0.25, DF, DZ + 3.3, DZ + 3.5, MULL_D, skip=("+d",))   # the doors' head
# the cream overhang over the shopfronts, 2.4 m out over the sidewalk
box(walls, F0, F1, DF - 2.4, DF, ZSH, ZSH + 0.7, SOFFIT, bottom=True, skip=("+d",))
# the cream soffit from the facade's head out to the fascia's foot
face(walls, [(F0, DF, FH), (F1, DF, FH), (hi(D_EAVE) + RC * 0.2, D_EAVE + 0.3, Z_EAVE - 1.5),
             (lo(D_EAVE) - RC * 0.2, D_EAVE + 0.3, Z_EAVE - 1.5)], SOFFIT, (0, 0, -1))
# the returns at the front's ends, white, up under the roof
face(walls, [(F0, -96.3, ZB), (F0, DF, ZB), (F0, DF, zr(DF) - 0.3), (F0, -96.3, zr(-96.3) - 0.3)], WHITE, (-1, 0, 0))
face(walls, [(F1, -95.2, ZB), (F1, DF, ZB), (F1, DF, zr(DF) - 0.3), (F1, -95.2, zr(-95.2) - 0.3)], WHITE, (1, 0, 0))

# ---- the south end: the SW corner block, white; the plant strip behind its mosaic screen; the end wall above
PS0 = 124.9                                           # the processor's south face (OSM)
CB = -82.0                                            # where the mosaic screen gives way to the white corner
# (its top follows the roof's south edge)
zc = lambda d: zr(d) - 0.4
face(walls, [(PS0, -96.3, ZB), (PS0, CB, ZB), (PS0, CB, zc(CB)), (PS0, -96.3, zc(-96.3))], WHITE, (-1, 0, 0))
face(walls, [(PS0, -96.3, ZB), (F0, -96.3, ZB), (F0, -96.3, zc(-96.3)), (PS0, -96.3, zc(-96.3))], WHITE, (0, -1, 0))
face(walls, [(PS0, -96.3, zc(-96.3)), (F0, -96.3, zc(-96.3)), (F0, CB, zc(CB)), (PS0, CB, zc(CB))], ROOF_FLAT, (0, 0, 1))
# the south plant strip: a flat roof with plant, screened to the south by the perforated mosaic
Z_PLS = FG + 15.5
box(walls, PS0, R_S0, CB, D_AIR, ZB, Z_PLS, ROOF_FLAT, skip=("-s", "-d", "+d"))
wall_s(walls, CB, D_AIR, PS0, ZB, FG + 13.0, WHITE, -1)
mosaic(walls, "s", PS0, CB, D_AIR - 0.5, FG + 13.0, FG + 22.5, -1, MOSAIC, MOSAIC_W, seed=17)
wall_s(walls, CB, D_AIR - 0.5, PS0 + 0.3, Z_PLS, FG + 22.5, SCREEN_IN, 1)
box(walls, PS0 - 0.05, PS0 + 0.3, CB, D_AIR - 0.5, FG + 22.5, FG + 22.7, WHITE, skip=("+d", "-d"))
units(walls, PS0 + 1.5, R_S0 - 1.0, CB + 4.0, D_AIR - 3.0, Z_PLS, 2, 10, seed=5)
# the end wall over it, up to the roof's edge
for da, db in zip(ST, ST[1:]):
    if db <= CB:
        continue
    a = max(da, CB)
    face(walls, [(R_S0, a, Z_PLS), (R_S0, db, Z_PLS), (R_S0, db, zr(db)), (R_S0, a, zr(a))], WHITE, (-1, 0, 0))
box(walls, PS0, F0, -96.3, -95.9, zc(-96.3), zc(-96.3) + 0.8, WHITE)

# ---- the north end: the plant strip with its mosaic band over the north hall, the NW mosaic box, the stair box
PN1 = 257.4
Z_PLN = FG + 16.5
box(walls, R_S1, PN1, -80.0, -23.0, ZB, Z_PLN, ROOF_FLAT, skip=("+s", "-d", "+d"))
wall_s(walls, -80.0, -23.0, PN1, ZB, FG + 16.0, WHITE, 1)
mosaic(walls, "s", PN1, -80.0, -23.0, FG + 16.0, FG + 21.0, 1, MOSAIC, MOSAIC_W, seed=29)
wall_s(walls, -80.0, -23.0, PN1 - 0.3, Z_PLN, FG + 21.0, SCREEN_IN, -1)
box(walls, PN1 - 0.3, PN1 + 0.05, -80.0, -23.0, FG + 21.0, FG + 21.2, WHITE, skip=("+d", "-d"))
units(walls, R_S1 + 1.5, PN1 - 1.5, -78.0, -26.0, Z_PLN, 2, 9, seed=11)
for z in (Z_PLN + 0.2,):                              # a duct run along the strip
    box(walls, R_S1 + 3.6, R_S1 + 4.6, -79.0, -24.0, z, z + 1.0, DUCT)
# the NW box: mosaic on its north and west faces from 9 m up, white below
NWD0, NWD1 = -95.2, -80.0
Z_NW = FG + 20.5
box(walls, R_S1, PN1, NWD0, NWD1, ZB, Z_NW, WHITE, skip=("+d",))
mosaic(walls, "s", PN1, NWD0, NWD1, FG + 9.0, Z_NW, 1, MOSAIC, MOSAIC_W, seed=41)
mosaic(walls, "d", NWD0, R_S1, PN1, FG + 9.0, Z_NW, -1, MOSAIC, MOSAIC_W, seed=43)
box(walls, R_S1 - 0.05, PN1 + 0.05, NWD0 - 0.05, NWD1, Z_NW, Z_NW + 0.35, WHITE)
# the end wall at the roof's north edge, over the strip and the box
for da, db in zip(ST, ST[1:]):
    if db <= NWD0:
        continue
    a = max(da, NWD0)
    zf = (lambda d: Z_NW if d < NWD1 else Z_PLN)
    face(walls, [(R_S1, a, zf(a + 0.01)), (R_S1, db, zf(db - 0.01)), (R_S1, db, zr(db)), (R_S1, a, zr(a))], WHITE, (1, 0, 0))
# the white stair box at the NW box's foot (an Open Buildings block, ob@5216.7,-795.9, dropped for it)
box(walls, 258.0, 268.5, -101.0, -86.0, ZB, FG + 12.5, BEIGE)
box(walls, 258.0, 268.5, -101.2, -100.8, FG + 12.5, FG + 13.1, WHITE)
for z in (FG + 3.0, FG + 7.0, FG + 11.0):
    wall_d(glass, 260.5, 266.0, -101.05, z - 0.6, z + 0.6, GL_DEP, -1)

# ================================================================================================ the halls
# ---- the CIP hall (south): white, its foot glazed to the south car park and the west, the entrance canopy and its
# sign board (blank) on the south face; a porch on the west (an Open Buildings block, ob@5146.7,-940.3, dropped for it)
CS0, CS1, CD0, CD1 = 82.3, 120.4, -98.7, -27.0
Z_CIP = 12.0
box(walls, CS0, CS1, CD0, CD1, ZB, Z_CIP, WHITE, top=False, skip=("+d",))
face(walls, [(CS0, CD0, Z_CIP), (CS1, CD0, Z_CIP), (CS1, CD1, Z_CIP), (CS0, CD1, Z_CIP)], ROOF_FLAT, (0, 0, 1))
for (a0, a1, pl, fx, o) in ((CD0 + 3.0, CD1 - 6.0, "s", CS0, -1), (CS0 + 3.0, CS1 - 3.0, "d", CD0, -1)):
    if pl == "s":
        wall_s(glass, a0, a1, fx - 0.02, 0.3, 4.6, GL_DEP, o)
        box(walls, fx - 0.4, fx, a0, a1, 4.6, 5.2, WHITE, skip=("+s",))
        for k in range(int((a1 - a0) / 3.0) + 1):
            mull_s(walls, a0 + 3.0 * k, fx, o, 0.3, 4.6, MULL_D)
    else:
        wall_d(glass, a0, a1, fx - 0.02, 0.3, 4.6, GL_DEP, o)
        box(walls, a0, a1, fx - 0.4, fx, 4.6, 5.2, WHITE, skip=("+d",))
        for k in range(int((a1 - a0) / 3.0) + 1):
            mull_d(walls, a0 + 3.0 * k, fx, o, 0.3, 4.6, MULL_D)
# the parapet
for (s0, s1, d0, d1) in ((CS0, CS1, CD0, CD0 + 0.4), (CS0, CS1, CD1 - 0.4, CD1), (CS0, CS0 + 0.4, CD0, CD1), (CS1 - 0.4, CS1, CD0, CD1)):
    box(walls, s0, s1, d0, d1, Z_CIP, Z_CIP + 0.9, WHITE)
# the entrance canopy and the sign board over it
box(walls, CS0 - 5.0, CS0, -72.0, -52.0, 5.0, 5.6, WHITE, bottom=True)
for dd in (-71.0, -53.0):
    box(walls, CS0 - 4.6, CS0 - 4.2, dd - 0.2, dd + 0.2, ZB, 5.0, DARK)
wall_s(walls, -66.0, -58.0, CS0 - 0.05, 6.6, 8.0, DARK, -1)
units(walls, CS0 + 4.0, CS1 - 4.0, CD0 + 8.0, CD1 - 8.0, Z_CIP, 4, 5, seed=7)
# the west porch
box(walls, 97.0, 109.0, -106.8, CD0, 5.4, 6.0, WHITE, bottom=True, skip=("+d",))
for s in (97.5, 108.5):
    box(walls, s - 0.25, s + 0.25, -106.5, -106.0, ZB, 5.4, WHITE)

# ---- the north hall: the OSM outline, a beige foot, horizontally ribbed metal walls, a white parapet band; plant on top
NH = [SD(p) for p in A.ccw(A.outline(S, "w940757709"))]
Z_NH = 15.0
for i in range(len(NH)):
    a, c = NH[i], NH[(i + 1) % len(NH)]
    if abs(a[1] - c[1]) < 1.0 and max(a[1], c[1]) > -24.0:
        continue                                      # (against the pier)
    if abs(a[0] - c[0]) < 1.0 and min(a[0], c[0]) < 258.0:
        continue                                      # (against the processor)
    for z0, z1, m in ((ZB, 4.0, BEIGE), (4.0, Z_NH - 1.2, RIBBED), (Z_NH - 1.2, Z_NH + 0.8, WHITE)):
        face(walls, [(a[0], a[1], z0), (c[0], c[1], z0), (c[0], c[1], z1), (a[0], a[1], z1)], m)
walls.polygon([W(s, d)[:2] for s, d in NH], Z_NH, ROOF_FLAT)
units(walls, 266.0, 320.0, -84.0, -28.0, Z_NH, 4, 4, seed=13)
box(walls, 262.0, 324.0, -56.0, -55.0, Z_NH, Z_NH + 1.1, DUCT)
# a low annex along its west face (k23), with a slim canopy
box(walls, 270.0, 312.0, -94.5, -90.0, ZB, 4.6, BEIGE)
box(walls, 270.0, 312.0, -97.0, -94.5, 3.4, 3.6, DARK, bottom=True, skip=("+d",))
wall_d(glass, 272.0, 310.0, -94.55, 1.2, 2.6, GL_DEP, -1)

# ================================================================================================ the pier
PL = 375.6
PW = -19.5
Z_GL0, Z_GL1 = APRON + 5.0, APRON + 14.0
# the apron face: white base, the curtain wall in two tiers on a 1.5 m grid, the rounded fascia
wall_d(walls, 0.0, PL, 0.0, ZB, Z_GL0, WHITE, 1)
wall_d(glass, 0.0, PL, 0.0, Z_GL0, Z_GL1, GL_PIER, 1)
n = int(PL / 1.5)
for k in range(n + 1):
    s = PL * k / n
    if k % 2 == 0:
        mull_d(walls, s, 0.0, 1, Z_GL0, Z_GL1, MULL, w=0.14, depth=0.16)
    else:
        face(walls, [(s - 0.05, 0.12, Z_GL0), (s + 0.05, 0.12, Z_GL0), (s + 0.05, 0.12, Z_GL1), (s - 0.05, 0.12, Z_GL1)], MULL, (0, 1, 0))
for z in (Z_GL0 + 0.0, (Z_GL0 + Z_GL1) / 2, Z_GL1):
    box(walls, 0.0, PL, 0.0, 0.25, z - 0.15, z + 0.15, MULL, skip=("-d", "-s", "+s"))
# service doors in the white base
for k in range(26):
    s = 6.0 + k * 14.2
    if any(abs(s - c) < 6.0 for c in (6.0, 78.5, 151.0, 223.6, 296.8, 368.8)):
        continue
    wall_d(walls, s - 1.6, s + 1.6, 0.04, APRON + 0.0, APRON + 3.4, DARK, 1)
# the landside face: white, glazed where the halls leave it open
wall_d(walls, 0.0, PL, PW, ZB, PIER_TOP - 1.2, WHITE, -1)
for s0, s1 in ((4.0, 80.0), (329.0, PL - 4.0)):
    wall_d(glass, s0, s1, PW - 0.02, APRON + 6.0, APRON + 12.5, GL_PIER, -1)
# the ends
for s, o in ((0.0, -1), (PL, 1)):
    wall_s(walls, PW, 0.0, s, ZB, Z_GL0, WHITE, o)
    wall_s(glass, PW + 1.5, -1.5, s + o * 0.02, Z_GL0, Z_GL1, GL_PIER, o)
    wall_s(walls, PW, PW + 1.5, s, Z_GL0, Z_GL1, WHITE, o)
    wall_s(walls, -1.5, 0.0, s, Z_GL0, Z_GL1, WHITE, o)
    wall_s(walls, PW, 0.0, s, Z_GL1, PIER_TOP - 1.2, WHITE, o)
# the roof: two light slopes to a shallow ridge; the rounded fascia round its edge
ZR0, ZR1 = PIER_TOP - 0.2, PIER_TOP + 0.6
face(walls, [(0, 0, ZR0), (PL, 0, ZR0), (PL, PW / 2, ZR1), (0, PW / 2, ZR1)], PIER_ROOF, (0, 0, 1))
face(walls, [(0, PW, ZR0), (PL, PW, ZR0), (PL, PW / 2, ZR1), (0, PW / 2, ZR1)], PIER_ROOF, (0, 0, 1))
for s, o in ((0.0, -1), (PL, 1)):
    face(walls, [(s, 0, ZR0), (s, PW, ZR0), (s, PW / 2, ZR1)], WHITE, (o, 0, 0))
nose(walls, [(-0.0, 0.0, PIER_TOP, (0, 1)), (PL, 0.0, PIER_TOP, (0, 1))], FASCIA, depth=2.0, bulge=0.6)
nose(walls, [(PL, PW, PIER_TOP, (0, -1)), (0.0, PW, PIER_TOP, (0, -1))], FASCIA, depth=2.0, bulge=0.6)
for s, o in ((0.0, -1), (PL, 1)):
    nose(walls, [(s, PW, PIER_TOP, (o, 0)), (s, 0.0, PIER_TOP, (o, 0))], FASCIA, depth=2.0, bulge=0.6)
# plant on the roof at the north end (the 2.5D raster's high reading there)
units(walls, 332.0, 371.0, -16.5, -3.0, ZR0, 6, 3, size=(3.0, 2.2, 2.4), seed=19)
box(walls, 336.0, 352.0, -12.5, -7.0, ZR0, ZR1 + 2.8, WHITE)
# a strip of blue mosaic on the pier's face beside each link (k25)
LINKS = [
    # corridor s0, s1; head s0, s1, d0, d1; jet bridges [(s, d) root, cab, (door end)]
    (3.1, 8.7, -3.7, 8.7, 30.7, 35.7, [[(5.1, 35.7), (27.8, 47.0), (30.8, 46.1)]]),
    (75.6, 81.4, 68.6, 81.6, 30.3, 34.4, [[(77.3, 34.3), (99.0, 44.4), (101.7, 43.0)]]),
    (148.2, 153.7, 141.4, 153.8, 29.9, 34.9, [[(149.8, 34.9), (175.2, 48.7), (176.5, 46.8)]]),
    (220.8, 226.4, 214.0, 226.4, 29.2, 34.2, [[(223.0, 34.2), (242.8, 45.5), (245.2, 43.8)]]),
    (294.0, 299.5, 287.1, 299.6, 28.0, 33.0, [[(295.6, 33.0), (317.5, 45.9), (319.6, 44.1)]]),
    (366.0, 371.6, 359.2, 371.6, 28.5, 33.5, [[(368.1, 33.5), (390.0, 47.6)], [(371.6, 31.1), (394.6, 33.7)]]),
]
for i, (c0, c1, *_r) in enumerate(LINKS):
    if c0 - 3.4 > 0:
        mosaic(walls, "d", 0.0, c0 - 3.4, c0 - 0.4, APRON + 0.5, Z_GL1, 1, TOWER, TOWER_W, cell=(1.5, 1.6), seed=60 + i, off=0.2)

# ================================================================================================ the departures viaduct
# Kobina, 22 Oct 2026: "rebuild the kotoka viaduct ... (that looks like an over pass in blender to make it look good)".
# The roads stage lays its road (pipeline/accra_pipeline/viaducts.py) and writes where: blender/sites/
# kotoka-t3-viaduct.json, the route every 2 m in site metres with the road's and the ground's heights over the anchor's
# ground and the carriageway's width. The game draws the road surface and its markings; this draws what carries it
# (k6, k11, k12, k20): pale concrete with solid parapets, a shallow box under the road on single rectangular piers every
# ~12 m, walls down to the ground where it is too low for piers (the ramps' feet); along the departures frontage a flat
# slab on the arrivals columns and a row of white ones, a footway behind the outer parapet (k13) and a deep fascia (its
# "KOTOKA INTERNATIONAL AIRPORT" letters left out).
VIA = json.load(open(Path(__file__).resolve().parents[1] / "sites" / "kotoka-t3-viaduct.json"))
# (smooth: the concrete finish's board marks read as stripes on the long flat faces)
DECK = A.op("render", "#e4e2dc", rough=0.8, wear=0.25)              # parapets, fascias, walls
DECK_U = A.op("render", "#c6c3ba", rough=0.85, wear=0.3)            # the undersides
PIER = A.op("render", "#dcdad2", rough=0.8, wear=0.3)
FOOTWAY = A.op("render", "#bcb8af", rough=0.9, wear=0.4)           # the kerb strips and the frontage's footway
PAR_T, PAR_H, KERB = 0.45, 1.1, 0.15                  # the parapets: thick, tall over the kerb; the kerb
EDGE, FOOT = 0.5, 1.6                                 # inside a parapet: the kerb strip; the frontage's outer footway
FD, FD_F, BOX, SLAB = 0.9, 1.9, 1.2, 1.05             # under the road: the edge beams, the frontage's fascia, the box, the slab
OPEN = 2.6                                            # clear under the road from here; lower, walls down to the ground
CROSS = (116.1, 142.3)                                # along: where the arrivals road passes under the loop (no pier)
S_T = (130.4, 252.9)                                  # s: the tiled curb, the facade's length and 4 m beyond each end

RT = VIA["route"]
NR = len(RT)
RP = [Vector((r[0], r[1], 0.0)) for r in RT]
RR = []                                               # right of the route (it runs north): the building's side
for i in range(NR):
    t = (RP[min(i + 1, NR - 1)] - RP[max(i - 1, 0)]).normalized()
    RR.append(Vector((t.y, -t.x, 0.0)))
ALONG, ROAD, GRD, WID = ([r[k] for r in RT] for k in (2, 3, 4, 5))
RSD = [SD(r[:2]) for r in RT]
CLR = [ROAD[i] - GRD[i] for i in range(NR)]
FRONT = [S_T[0] <= RSD[i][0] <= S_T[1] and WID[i] > 10 for i in range(NR)]
# (the frontage's slab and fascia come in over 10 m from each end of the tiled curb)
FB = [min(1.0, max(0.0, min(RSD[i][0] - S_T[0], S_T[1] - RSD[i][0]) / 10.0)) if FRONT[i] else 0.0 for i in range(NR)]


def at(i, o, z):
    """route row i: o metres right of its centreline (negative: left, outward), z over its road"""
    p = RP[i] + RR[i] * o
    return (p.x, p.y, ROAD[i] + z)


def runs(flags):
    """the runs of consecutive rows where flags hold, as index lists"""
    out, cur = [], []
    for i, f in enumerate(flags):
        if f:
            cur.append(i)
        elif cur:
            out.append(cur)
            cur = []
    return out + ([cur] if cur else [])


def close(i, m, j):
    """row m lies within 3 cm (in plan, height and width) of the straight line from row i to row j"""
    u = (ALONG[m] - ALONG[i]) / (ALONG[j] - ALONG[i])
    lerp = lambda v: v[i] + (v[j] - v[i]) * u
    return ((RP[i].lerp(RP[j], u) - RP[m]).length < 0.03 and abs(lerp(ROAD) - ROAD[m]) < 0.03 and abs(lerp(WID) - WID[m]) < 0.05
            and abs(lerp(FB) - FB[m]) < 0.02 and abs(lerp(GRD) - GRD[m]) < 0.25)


def simplify(idx):
    """the rows of a run worth a section: its ends, and enough between them that the rest are close() to the lines
    between them (the frontage's straight, level 120 m takes a few)"""
    out, a = [idx[0]], 0
    while a < len(idx) - 1:
        b = a + 1
        while b + 1 < len(idx) and all(close(idx[a], idx[m], idx[b + 1]) for m in range(a + 1, b + 1)):
            b += 1
        out.append(idx[b])
        a = b
    return out


def oriented(b, pts, out, mat):
    """a face wound so that its normal points along `out`: the runtime draws both sides, but the shadows' normal offset
    follows the winding, and a top wound downward shadows itself in stripes"""
    v = [Vector(p) for p in pts]
    n = Vector((0.0, 0.0, 0.0))
    for k in range(1, len(v) - 1):
        n += (v[k] - v[0]).cross(v[k + 1] - v[0])
    b.face(pts if n.dot(out) >= 0 else pts[::-1], mat)


def tangent(i):
    return Vector((-RR[i].y, RR[i].x, 0.0))


def loft_rows(b, idx, sec, mat, caps=False, hand=1):
    """quads between the cross-sections (open polylines of (o, z)) of consecutive rows, in one material or one per
    segment of the section, each facing the section's right-hand side going along it (hand -1: its left); caps closes
    both ends"""
    mats = mat if isinstance(mat, list) else None
    rows = simplify(idx)
    secs = [sec(i) for i in rows]
    rings = [[at(i, o, z) for o, z in sc] for i, sc in zip(rows, secs)]
    for i, sc, r0, r1 in zip(rows, secs, rings, rings[1:]):
        for k in range(len(r0) - 1):
            do, dz = sc[k + 1][0] - sc[k][0], sc[k + 1][1] - sc[k][1]
            out = RR[i] * (dz * hand) + Vector((0.0, 0.0, -do * hand))
            oriented(b, [r0[k], r0[k + 1], r1[k + 1], r1[k]], out, mats[k] if mats else mat)
    if caps and len(rings) > 1:
        oriented(b, rings[0], -tangent(rows[0]), mats[0] if mats else mat)
        oriented(b, rings[-1], tangent(rows[-1]), mats[0] if mats else mat)


def under_z(i, depth):
    """the underside of an edge: the beam's, or (too low for piers) the ground's, buried"""
    return -depth if CLR[i] >= OPEN else GRD[i] - ROAD[i] - 0.5


def edge_sec(i, side, f):
    """a parapet's section: the kerb, the strip inside it (the footway along the frontage), the parapet, its outer face
    down to the beam's underside (or the ground) and that underside back in; side -1 the outer (west), +1 the building's"""
    w = WID[i] / 2
    e = w + EDGE + (FOOT - EDGE) * f
    zb = under_z(i, FD + (FD_F - FD) * f)
    return [(side * w, -0.03), (side * w, KERB), (side * e, KERB), (side * e, KERB + PAR_H),
            (side * (e + PAR_T), KERB + PAR_H), (side * (e + PAR_T), zb), (side * (e - 0.25), zb)]


def under_sec(i):
    """the underside between the edges: the box's (wings, webs, bottom) on the loop and the ramps, the frontage's flat
    slab behind its deep fascia along the curb, blended in between"""
    w, f = WID[i] / 2, FB[i]
    el, er = w + EDGE + (FOOT - EDGE) * f, w + EDGE
    fd = FD + (FD_F - FD) * f
    ramp = [(-el + 0.25, -FD), (-2.9, -FD - 0.05), (-2.5, -BOX), (2.5, -BOX), (2.9, -FD - 0.05), (er - 0.25, -FD)]
    flat = [(-el + 0.25, -fd), (-el + 0.25, -SLAB), (-el + 0.35, -SLAB), (w + 0.1, -SLAB), (w + 0.2, -SLAB), (w + 0.3, -SLAB)]
    return [(a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f) for a, c in zip(ramp, flat)]


UP = [c > 0.15 for c in CLR]
EDGE_M = [DECK, FOOTWAY, DECK, DECK, DECK, DECK_U]      # the kerb, its strip, the parapet's faces, the beam's underside
for run in runs(UP):                                  # the outer parapet, all along
    loft_rows(walls, run, lambda i: edge_sec(i, -1, FB[i]), EDGE_M, caps=True)
for run in runs([UP[i] and not FRONT[i] for i in range(NR)]):     # the building's side, except along the tiled curb
    loft_rows(walls, run, lambda i: edge_sec(i, 1, 0.0), EDGE_M, caps=True, hand=-1)
for run in runs([c >= OPEN for c in CLR]):
    loft_rows(walls, run, under_sec, DECK_U)
    # the abutments where it comes off its walls: the section closed down to the ground
    for i, o in ((run[0], 1), (run[-1], -1)):
        if 0 < i < NR - 1:
            el, er, zg = WID[i] / 2 + EDGE + PAR_T, WID[i] / 2 + EDGE + PAR_T, GRD[i] - ROAD[i] - 0.5
            oriented(walls, [at(i, -el, -FD), at(i, er, -FD), at(i, er, zg), at(i, -el, zg)], tangent(i) * o, DECK)


def pier(a):
    """a pier at `a` along the route: a chamfered rectangle 1.4 m along and 2.4 m across, up to the box's bottom (k11, k12)"""
    i = max(k for k in range(NR) if ALONG[k] <= a)
    j = min(i + 1, NR - 1)
    u = 0.0 if j == i else (a - ALONG[i]) / (ALONG[j] - ALONG[i])
    p = RP[i].lerp(RP[j], u)
    r = RR[i].lerp(RR[j], u).normalized()
    t = Vector((-r.y, r.x, 0.0))
    road = ROAD[i] + (ROAD[j] - ROAD[i]) * u
    g = GRD[i] + (GRD[j] - GRD[i]) * u
    xy = lambda ta, rc: (p.x + t.x * ta + r.x * rc, p.y + t.y * ta + r.y * rc)
    ring = [xy(*q) for q in ((0.7, -1.05), (0.7, 1.05), (0.55, 1.2), (-0.55, 1.2), (-0.7, 1.05), (-0.7, -1.05), (-0.55, -1.2), (0.55, -1.2))]
    walls.prism(A.ccw(ring), g - 1.0, road - BOX + 0.05, PIER)


for run in runs([CLR[i] >= OPEN and not FRONT[i] for i in range(NR)]):
    a0, a1 = ALONG[run[0]] + 3.0, ALONG[run[-1]] - 3.0
    if a1 - a0 < 4.0:
        continue
    n = max(1, math.ceil((a1 - a0) / 12.0))
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n
        if all(abs(a - c) > 5.0 for c in CROSS):
            pier(a)

# ================================================================================================ the departures curb
# Kobina, 22 Oct 2026, with six pictures of it (about 2024): "from the viaduct road you climb a curb height higher to
# the concrete connection to the departure hall entrance tiled floor", and "between the concrete connection ... and the
# entrance tiled floor is a floor drain". From the road's edge: the curb (0.15 m), a concrete strip with the shed's posts
# and a row of black and yellow bollards on its road side (his pictures 3 and 5), the drain's grating, then the tiled
# floor to the facade; under it all the slab on the arrivals columns. The strip follows the road's edge as laid.
GRATE = A.op("metal", "#3a3c3d", rough=0.6, metal=0.5, wear=0.3)
BLACK = A.op("metal", "#1e1e1e", rough=0.5, metal=0.3, wear=0.2)
D_DRAIN = (-120.35, -120.0)                           # the drain's two edges
D_POST, D_BOLL = -120.9, -121.85                      # the shed's posts; the bollards
FR = [i for i in range(NR) if FRONT[i]]
S0, S1 = RSD[FR[0]][0], RSD[FR[-1]][0]
FRS = simplify(FR)
for i, j in zip(FRS, FRS[1:]):
    ei, ej = at(i, WID[i] / 2, 0.0), at(j, WID[j] / 2, 0.0)       # the road's edge
    si, sj = SD(ei)[0], SD(ej)[0]
    oriented(walls, [(ei[0], ei[1], DZ), (ej[0], ej[1], DZ), W(sj, D_DRAIN[0], DZ), W(si, D_DRAIN[0], DZ)], Vector((0, 0, 1)), CONC)
    oriented(walls, [(ei[0], ei[1], DZ - 1.2), (ej[0], ej[1], DZ - 1.2), (ej[0], ej[1], DZ), (ei[0], ei[1], DZ)], -NV, CONC)
    oriented(walls, [(ei[0], ei[1], DZ - 1.2), (ej[0], ej[1], DZ - 1.2), W(sj, DF, DZ - 1.2), W(si, DF, DZ - 1.2)], Vector((0, 0, -1)), DECK_U)
face(walls, [(S0, D_DRAIN[0], DZ - 0.03), (S1, D_DRAIN[0], DZ - 0.03), (S1, D_DRAIN[1], DZ - 0.03), (S0, D_DRAIN[1], DZ - 0.03)], GRATE, (0, 0, 1))
wall_d(walls, S0, S1, D_DRAIN[0], DZ - 0.03, DZ, CONC, 1)
wall_d(walls, S0, S1, D_DRAIN[1], DZ - 0.03, DZ, PAVE, -1)
face(walls, [(S0, D_DRAIN[1], DZ), (S1, D_DRAIN[1], DZ), (S1, DF, DZ), (S0, DF, DZ)], PAVE, (0, 0, 1))
for s, o, i in ((S0, -1, FR[0]), (S1, 1, FR[-1])):     # its ends, white, from the facade to the road's edge
    de = SD(at(i, WID[i] / 2, 0.0))[1]
    face(walls, [(s, de, DZ - 1.2), (s, DF, DZ - 1.2), (s, DF, DZ), (s, de, DZ)], DECK, (o, 0, 0))
nb = int((S1 - S0 - 2.0) / 2.0)
for k in range(nb + 1):
    bx, by, _ = W(S0 + 1.0 + (S1 - S0 - 2.0) * k / nb, D_BOLL)
    walls.lathe(bx, by, [(0.11, DZ, BLACK), (0.11, DZ + 0.45, YELLOW), (0.11, DZ + 0.75, BLACK), (0.11, DZ + 1.0, BLACK)], seg=6)
# the arrivals columns under the slab's middle, in violet mosaic with a lilac band (k9, k20); under the road's outer
# lanes plain white columns like the loop's piers (k11), clear of the arrivals road
for k in range(13):
    s = F0 + 4.0 + (F1 - F0 - 8.0) * k / 12
    box(walls, s - 0.55, s + 0.55, -126.6, -125.4, ZB, FG + 2.4, VIOLET)
    box(walls, s - 0.56, s + 0.56, -126.61, -125.39, FG + 2.4, FG + 3.4, LILAC)
    box(walls, s - 0.55, s + 0.55, -126.6, -125.4, FG + 3.4, DZ - 1.2, VIOLET)
    box(walls, s - 0.65, s + 0.65, -133.7, -132.3, ZB, DZ - 1.2, PIER)

# ================================================================================================ the departures shed
# Kobina, 22 Oct 2026: "it has two curved roofs (facing east and west). the larger roof covers the viaduct half way and
# stands on a short concrete connection to the departure hall entrance tiled floor. the smaller roof covers a small part
# of the entrance tiled floor" (his pictures 1-5; k13, k14). One row of grey steel posts on the strip every ~9.25 m,
# each a tapered blade rising straight and bending out over the road into the large roof's main beam, a short raking
# strut at its foot on the floor's side (picture 3); the large roof on those beams, translucent panels on purlins with X
# bracing (picture 1), rising 10 degrees to its thin edge over the road's middle; the small roof a curved hood over the
# bend, springing from the beams and rolling down over the tiles (picture 5).
SHED = A.op("metal", "#4c5054", rough=0.45, metal=0.6, wear=0.15)
K0, K1 = 136.0, 247.0
NP = 12
posts = [K0 + (K1 - K0) * k / NP for k in range(NP + 1)]
KS0, KS1 = K0 - 1.2, K1 + 1.2                         # the roofs' ends
# in a post's plane: u out from the post line toward the road (d = D_POST - u), z over the departures floor
ZV, RB, TH = 2.8, 3.0, math.radians(80)               # the straight foot; the bend's radius and where it ends
UB = RB - RB * math.cos(TH)                           # the bend's end, 2.48 m out
ZT0 = ZV + RB * math.sin(TH) + 0.375                  # the beam's top there
U_TIP = 9.3                                           # the large roof's edge (d -130.2: the road's middle)
SLOPE = math.tan(math.radians(10))
zt = lambda u: ZT0 + (u - UB) * SLOPE                 # the top line of the large roof's beams
HC, HA, HB, HZ = -0.9, 3.2, 1.5, 6.15                 # the hood's ellipse: centre u, half width, rise, centre z
PH = [math.radians(185 * k / 12) for k in range(13)]


def hood(ph, off=0.0):
    return (HC + (HA + off) * math.cos(ph), HZ + (HB + off) * math.sin(ph))


def blade(b, s, path, depth, width, mat):
    """a tapered member in a post's plane: a path of (u, z), its depth across the path at each point, its width along s"""
    rings = []
    for k, (u, z) in enumerate(path):
        a, c = path[max(k - 1, 0)], path[min(k + 1, len(path) - 1)]
        l = math.hypot(c[0] - a[0], c[1] - a[1])
        nu, nz = -(c[1] - a[1]) / l, (c[0] - a[0]) / l
        h = depth[k] / 2
        rings.append([W(s + ds, D_POST - (u + nu * dh), DZ + z + nz * dh)
                      for ds, dh in ((-width / 2, -h), (width / 2, -h), (width / 2, h), (-width / 2, h))])
    b.loft(rings, mat)
    b.face(rings[0][::-1], mat)
    b.face(rings[-1], mat)


POST, POST_D = [], []
for z in (0.0, 1.4, ZV):                              # the foot, 0.9 deep at the floor
    POST.append((0.0, z))
    POST_D.append(0.9 - 0.15 * z / ZV)
for k in range(1, 9):                                 # the bend
    th = TH * k / 8
    POST.append((RB - RB * math.cos(th), ZV + RB * math.sin(th)))
    POST_D.append(0.75)
for u in (UB + 1.6, 5.5, 7.5, U_TIP):                 # the beam, its top straight, tapering to 0.32 at the edge
    h = 0.75 + (0.32 - 0.75) * (u - UB) / (U_TIP - UB)
    POST.append((u, zt(u) - h / 2))
    POST_D.append(h)
for s in posts:
    blade(walls, s, POST, POST_D, 0.5, SHED)
    blade(walls, s, [(-1.2, 0.0), (-0.3, 2.3)], [0.28, 0.28], 0.28, SHED)      # the strut
    blade(walls, s, [hood(ph) for ph in PH], [0.3] * len(PH), 0.3, SHED)       # the hood's rib
# the large roof: purlins along, light ribs across every ~4.6 m, X bracing in each bay, the panels
for u in (2.6, 4.8, 7.0, U_TIP):
    sweep(walls, [(KS0, D_POST - u, DZ + zt(u) - 0.15), (KS1, D_POST - u, DZ + zt(u) - 0.15)], rect(0.18, 0.3), SHED)
for k in range(25):
    s = KS0 + (KS1 - KS0) * k / 24
    sweep(walls, [(s, D_POST - 2.3, DZ + zt(2.3) - 0.03), (s, D_POST - U_TIP, DZ + zt(U_TIP) - 0.03)], rect(0.07, 0.1), SHED)
for s0, s1 in zip(posts, posts[1:]):
    for (sa, ua), (sc, uc) in (((s0, 2.6), (s1, 7.0)), ((s0, 7.0), (s1, 2.6))):
        sweep(walls, [(sa, D_POST - ua, DZ + zt(ua) - 0.2), (sc, D_POST - uc, DZ + zt(uc) - 0.2)], rect(0.1, 0.1), SHED)
face(clear, [(KS0, D_POST - 2.2, DZ + zt(2.2) + 0.03), (KS1, D_POST - 2.2, DZ + zt(2.2) + 0.03),
             (KS1, D_POST - U_TIP - 0.1, DZ + zt(U_TIP) + 0.03), (KS0, D_POST - U_TIP - 0.1, DZ + zt(U_TIP) + 0.03)], CANOPY, (0, 0, 1))
# the hood: purlins along it, curved light ribs across, the panels
for k in (2, 5, 8, 11, 12):
    u, z = hood(PH[k], 0.17)
    sweep(walls, [(KS0, D_POST - u, DZ + z), (KS1, D_POST - u, DZ + z)], rect(0.16, 0.22), SHED)
for k in range(25):
    s = KS0 + (KS1 - KS0) * k / 24
    sweep(walls, [(s, D_POST - hood(ph, 0.3)[0], DZ + hood(ph, 0.3)[1]) for ph in PH[::2]], rect(0.06, 0.09), SHED, side="s")
for a, c in zip(PH, PH[1:]):
    (ua, za), (uc, zc) = hood(a, 0.36), hood(c, 0.36)
    face(clear, [(KS0, D_POST - ua, DZ + za), (KS1, D_POST - ua, DZ + za), (KS1, D_POST - uc, DZ + zc), (KS0, D_POST - uc, DZ + zc)], CANOPY)

# ---- the two links (Kobina: "2 other curved roofs ... connects entrance and exits to large shed"; his picture 6, and
# 1, 2 and 4): from the facade's doors out under the hood, a cream translucent sheet over dark portal frames with
# rounded shoulders, where the satellite shows them (s 160 and 219); blue cladding either side of the doors (picture 6)
LINK = A.clear("#e4dccb", 0.85)
ENTRY = A.op("panel", "#2d54b9", rough=0.4, metal=0.3, wear=0.1)
LD0, LD1 = DF - 0.1, -118.6
# (in a frame's plane: x across from the link's middle, z over the floor) posts to 2.7 m, shoulders of 1.7 m radius, a
# short flat crown at 4.4 m
LR, LX, LZ = 1.7, 0.9, 2.7
shoulders = lambda r: ([(-LX + r * math.cos(a), LZ + r * math.sin(a)) for a in (math.pi - math.pi / 12 * k for k in range(7))]
                       + [(LX + r * math.cos(a), LZ + r * math.sin(a)) for a in (math.pi / 2 - math.pi / 12 * k for k in range(7))])
FRAME = [(-LX - LR, 0.0)] + shoulders(LR) + [(LX + LR, 0.0)]
SHEET = [(-LX - LR - 0.18, 2.3)] + shoulders(LR + 0.18) + [(LX + LR + 0.18, 2.3)]
for sc in (160.0, 219.0):
    for d in (-110.5, -113.2, -115.9, LD1 + 0.15):
        sweep(walls, [(sc + x, d, DZ + z) for x, z in FRAME], rect(0.22, 0.3), SHED, side="d")
    for x in (-LX - LR, LX + LR):
        sweep(walls, [(sc + x, LD0, DZ + LZ), (sc + x, LD1, DZ + LZ)], rect(0.18, 0.25), SHED)
    for (xa, za), (xc, zc) in zip(SHEET, SHEET[1:]):
        face(clear, [(sc + xa, LD0, DZ + za), (sc + xc, LD0, DZ + zc), (sc + xc, LD1, DZ + zc), (sc + xa, LD1, DZ + za)], LINK)
    for x0, x1 in ((-4.6, -3.0), (3.0, 4.6)):
        box(walls, sc + x0, sc + x1, DF - 0.3, DF, DZ, ZSH, ENTRY, skip=("+d",))

# ================================================================================================ the arrivals canopy
# (drape: heights over the car park's ground) a dark segmental barrel on inverted-J posts, every ~9.6 m
AS0, AS1 = 124.0, 250.0
AD0, AD1 = -147.6, -154.6                             # the road side, the car-park side
NA = 13
prof = [(AD0 + (AD1 - AD0) * k / 6, 3.95 + 0.6 * math.sin(math.pi * k / 6)) for k in range(7)]
for k in range(NA):
    s0, s1 = AS0 + (AS1 - AS0) * k / NA, AS0 + (AS1 - AS0) * (k + 1) / NA
    for (da, za), (db, zb) in zip(prof, prof[1:]):
        face(land, [(s0, da, za), (s1, da, za), (s1, db, zb), (s0, db, zb)], ARR, (0, 0, 1))
for k in range(NA + 1):
    s = AS0 + (AS1 - AS0) * k / NA
    # the rib along the barrel, and the post: up on the car-park side, curving over toward the road
    sweep(land, [(s, d, z - 0.12) for d, z in prof], rect(0.18, 0.22), ARR, side="s")
    pts = [(s, AD1 + 0.4, -1.5), (s, AD1 + 0.4, 2.6)]
    for j in range(1, 5):
        a = math.pi / 2 * j / 4
        pts.append((s, AD1 + 0.4 + 1.4 * (1 - math.cos(a)), 2.6 + 1.1 * math.sin(a)))
    sweep(land, pts, rect(0.32, 0.3), ARR, side="s")
for k in range(NA):
    s0, s1 = AS0 + (AS1 - AS0) * k / NA, AS0 + (AS1 - AS0) * (k + 1) / NA
    for d, z in (prof[0], prof[-1]):
        sweep(land, [(s0, d, z - 0.1), (s1, d, z - 0.1)], rect(0.22, 0.3), ARR)

# ================================================================================================ the covered walkways
# (drape) four segments each, stepping, a dark ribbed barrel on arched anthracite portal frames at their ends
for fid, seed in (("w1210009229", 1), ("w1210009230", 2)):
    r = [SD(p) for p in A.outline(S, fid)]
    sc = (min(p[0] for p in r) + max(p[0] for p in r)) / 2
    dA, dB = max(p[1] for p in r), min(p[1] for p in r)          # the curb end, the car-park end
    half = 4.1
    seg, gap = 4, 0.6
    L = (dA - dB - gap * (seg - 1)) / seg
    arc = [(-half + 2 * half * j / 12, 3.4 + 1.6 * math.sin(math.pi * j / 12)) for j in range(13)]
    for k in range(seg):
        lift = 0.35 if k % 2 else 0.0
        d1 = dA - k * (L + gap)
        d0 = d1 - L
        # the roof, a little over the frames
        for (ua, za), (ub, zb) in zip(arc, arc[1:]):
            face(land, [(sc + ua, d0 - 0.3, za + lift + 0.18), (sc + ub, d0 - 0.3, zb + lift + 0.18),
                        (sc + ub, d1 + 0.3, zb + lift + 0.18), (sc + ua, d1 + 0.3, za + lift + 0.18)], WALK_ROOF, (0, 0, 1))
        # the frames at the segment's two ends
        for d in (d0 + 0.5, d1 - 0.5):
            pts = [(sc - half, d, -1.5)] + [(sc + u, d, z + lift) for u, z in arc] + [(sc + half, d, -1.5)]
            sweep(land, pts, rect(0.4, 0.26), WALK, side="d")
        # edge beams along the segment
        for u in (-half, half):
            sweep(land, [(sc + u, d0 + 0.5, 3.4 + lift), (sc + u, d1 - 0.5, 3.4 + lift)], rect(0.2, 0.3), WALK)

# ================================================================================================ the fixed links
# (drape: heights over the apron) the glazed corridor on slender white piers, the square blue-mosaic tower with its gate
# sign, the rotunda and the apron-drive jet bridge(s)
Z_FL, Z_RF = 5.0, 9.6                                 # the corridor's floor and roof


def tube(b, a, c, w, h, mat):
    """a box from a to c (3D Vectors, the section's centre), w wide and h tall"""
    b.sweep([tuple(a), tuple(c)], rect(w, h), mat)


for i, (c0, c1, h0, h1, hd0, hd1, bridges) in enumerate(LINKS):
    cm = (c0 + c1) / 2
    # the corridor
    box(air, c0, c1, 0.0, hd0, Z_FL - 0.6, Z_FL + 0.6, WHITE, bottom=True, skip=("-d",))
    box(air, c0 - 0.1, c1 + 0.1, 0.0, hd0 + 0.2, Z_RF - 0.7, Z_RF, WHITE, bottom=True, skip=("-d",))
    for s, o in ((c0, -1), (c1, 1)):
        wall_s(air, 0.0, hd0, s + o * 0.02, Z_FL + 0.6, Z_RF - 0.7, GL_LINK, o)
        for k in range(11):
            mull_s(air, hd0 * k / 10, s, o, Z_FL + 0.6, Z_RF - 0.7, WHITE, w=0.14, depth=0.1)
    for d in (9.0, 20.0):
        box(air, cm - 0.4, cm + 0.4, d - 0.5, d + 0.5, -1.5, Z_FL - 0.6, WHITE)
    # the tower: the head's south part, 7 x 7 m, ~11.5 m tall
    t0, t1 = h0, h0 + 7.0
    tdm = (hd0 + hd1) / 2
    e0, e1 = tdm - 3.5, tdm + 3.5
    TZ = 11.5
    for plane, fx, a0, a1, o, sd in (("s", t0, e0, e1, -1, 1), ("s", t1, e0, e1, 1, 2), ("d", e0, t0, t1, -1, 3), ("d", e1, t0, t1, 1, 4)):
        mosaic(air, plane, fx, a0, a1, -1.5, TZ, o, TOWER, TOWER_W, cell=(1.75, 1.6), seed=100 + 7 * i + sd, off=0.0)
    face(air, [(t0, e0, TZ), (t1, e0, TZ), (t1, e1, TZ), (t0, e1, TZ)], ROOF_FLAT, (0, 0, 1))
    box(air, t0, t1, e0, e1, TZ, TZ + 0.4, WHITE, skip=())
    # the gate sign on a post (its letter and number left out)
    px, pd = t0 + 1.5, e1 - 1.2
    box(air, px - 0.1, px + 0.1, pd - 0.1, pd + 0.1, TZ + 0.4, TZ + 2.4, DARK)
    box(air, px - 1.0, px + 1.0, pd - 0.15, pd + 0.15, TZ + 2.4, TZ + 3.5, YELLOW)
    # the rotunda at the corridor's end, on its column
    rs, rd = (t1 + h1) / 2, tdm
    rx, ry, _ = W(rs, rd)
    air.lathe(rx, ry, [(0.7, -1.5, WHITE), (0.7, Z_FL - 0.3, SILVER), (2.7, Z_FL - 0.3, SILVER), (2.7, Z_RF - 0.3, SILVER), (0.0, Z_RF, SILVER)], seg=12)
    # the jet bridges
    for br in bridges:
        root, cab = Vector(W(*br[0])), Vector(W(*br[1]))
        door = Vector(W(*br[2])) if len(br) > 2 else cab + (cab - root).normalized() * 3.0
        up = Vector((0, 0, 1))
        z_root, z_cab = Z_FL + 1.55, 4.3 + 1.5
        a = Vector((root.x, root.y, z_root))
        c = Vector((cab.x, cab.y, z_cab))
        dirn = (c - a)
        m1 = a + dirn * 0.55
        m0 = a + dirn * 0.48
        tube(air, a, m1, 3.0, 3.0, SILVER)
        tube(air, m0, c - dirn.normalized() * 1.6, 3.3, 3.3, SILVER)
        # the blue panels on both sides of the outer tunnel
        t = dirn.normalized()
        side = t.cross(up).normalized()
        nrm = side.cross(t).normalized()
        for sg in (-1, 1):
            p0 = m0 + t * 0.6
            p1 = c - t * 2.2
            off = side * (sg * 1.68)
            q = [p0 + off - nrm * 1.05, p1 + off - nrm * 1.05, p1 + off + nrm * 1.25, p0 + off + nrm * 1.25]
            air.face([tuple(v) for v in (q if sg > 0 else q[::-1])], BLUE_P)
        # the cab, turned to the aircraft's door
        hd = Vector((door.x - cab.x, door.y - cab.y, 0.0))
        hd = hd.normalized() if hd.length > 0.1 else Vector((t.x, t.y, 0)).normalized()
        cc = Vector((cab.x, cab.y, 4.3 + 1.5))
        tube(air, cc - hd * 1.5, cc + hd * 1.5, 3.4, 3.0, SILVER)
        face_dark = [cc + hd * 1.52 + hd.cross(up) * 1.5 + up * 0.1, cc + hd * 1.52 - hd.cross(up) * 1.5 + up * 0.1,
                     cc + hd * 1.52 - hd.cross(up) * 1.5 + up * 1.3, cc + hd * 1.52 + hd.cross(up) * 1.5 + up * 1.3]
        air.face([tuple(v) for v in face_dark], DARK)
        # the drive leg: two posts on a wheeled bogie, ~3/4 along
        lg = a + dirn * 0.74
        for sg in (-1, 1):
            p = lg + side * (sg * 1.1)
            tube(air, Vector((p.x, p.y, 0.9)), Vector((p.x, p.y, lg.z - 1.65)), 0.32, 0.32, SILVER)
        tube(air, Vector((lg.x, lg.y, 0.45)) - side * 1.5, Vector((lg.x, lg.y, 0.45)) + side * 1.5, 1.4, 0.9, DARK)

walls.done()
glass.done()
clear.done()
air.done()
land.done()
A.export("kotoka-t3")
