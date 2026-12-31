"""Accra Mall (opened 2008) at the Tetteh Quarshie interchange, as it stands since its repaint of 2015 to 2019: light
warm grey render, dark grey boxes, two steel entrance towers; seated on its graded ground (22 Oct 2026), with its
entrances, terraces, car parks and gates.

References (looked at only; docs/hero/landmarks/accra-mall.md): Kobina's 15 pictures (22 Oct 2026: the LC Waikiki
terrace, entrance 1 and its forecourt, entrance 2 and Jet's terrace, the louvred entrance on the north-west frontage,
the car parks); Commons photos (Matti Blume, Feb 2023, from a high floor 500 m NNE, CC BY-SA; Serieminou, Dec 2019, tower
2 from its door, CC BY-SA 4.0; Nkansahrexford, Apr 2015, CC BY-SA 4.0; jbdodane, Sep 2013, the Shoprite gable, CC BY
2.0); Street View round the mall (Aug 2024: the frontages, both towers, the gates on Tetteh Quarshie Road and Spintex
Road, the cinema box, the service yard, Shoprite's south face; users' photospheres of 2020 on the west car park); the
satellite (Esri; Google 2026). The game's natural ground round it: a 5 m grid of the heightmap as the runtime samples it.

The footprint is OSM's (relation 8418096, its hole the open court). The parts, in world metres (x east, y north):
- A, the Shoprite block: a barrel vault on an E-W axis 55.7 m across, eaves 10 m over the south car park, crown 13 m;
  its S face to Spintex Road, line shops under a continuous dark canopy at 4 m. A1, a flat-roofed strip along its W
  side since about 2019, parapet level with A's eaves, a dark grey box at each end 8 m wide and 12 m high; Jet's
  shopfront in its north face on the terrace, its west face blank over a plinth (the casino's door at the car park).
- B, the NE block (once Game): one shallow segmental barrel on a NW-SE axis, 119 x 46 m, eaves 6.3 m, crown 9 m,
  cream render with pilasters every 6 m, segmental gables, shopfronts in the NW gable, a lean-to walkway along the NE.
- C, the cinema box: 51 x 37 m, a flat roof 16.5 m over the yard with a sunken plant well through its middle, cream
  render on a grey plinth, a concrete stair up its NE face.
- E, the arcades: the rest of the outline, one storey with a 6 m parapet, shopfronts under slatted grey canopies along
  the W and NW frontage, raised clerestory ridges (9.6 m) along the two arms from the towers.
- T1 and T2, the entrance towers (entrance 1 facing NW over the north car park, entrance 2 facing W over the west car
  park): a grey base box 5.6 m tall over the glazed doors between two stacked-slate piers, four pairs of galvanised
  columns round a charcoal core, two bands of louvres, a sign panel on the front and one side (the logo left out), and a
  dark corrugated roof plate 14 m square on raking struts, its top at 15 m.

The ground (z over the datum, the natural ground at the anchor; blender/sites/accra-mall-ground.json, which the roads
stage lays into the terrain, pipeline/accra_pipeline/grounds.py): the site falls 7 to 10 m from the north car park to
Spintex Road, and the mall stands level block by block, the differences taken up by its terraces, steps and plinths.
Both towers' forecourts are at grade (Kobina's 38 and 46: bollards, no steps), 2.9 m apart in height, and the shops
between them stand higher where the car park climbs (First National 4 steps up, 45; the louvred entrance 5 steps, 44
and 50), so the arcades are three floors: W -1.95 (tower 2, Woodin, the shop south of the tower and Jet's terrace in
front of A1's north face; the arm east to the cinema), M -0.85 (First National's unit), N +1.0 (the louvred entrance
to tower 1, the court, round the cinema). A's line shops stand at the south car park (-4.6), B on +1.4 (its gable's
shops at grade with the north car park, Street View 2024), C on +1.5. Jet's terrace is the W floor carried west over
the falling car park: 3 risers at its curved stair (47), a stacked-stone wall and a lower planter (49), 10 risers at
its west end and a ramp down A1's blank west face to the casino door (48). The car parks are the natural ground
smoothed (10 m) and drawn to those levels along the blocks' feet, spot heights every 6 m on those lines and 14 m
between; they are `drape_` (pavers cut on the terrain's own 7.8 m cells, 0.12 m over it), the flights of steps sized
to the designed ground at their feet. The model is rigid at its levels; its walls run down to -7.5.

The grounds (22 Oct 2026, from Kobina's pictures 36 to 50, Street View and the satellite): red herringbone forecourts
with bollard arcs and lines; the curved stacked-stone planters, the terrace's two tiers and the planter by the shop
south of tower 2 (their hedges are the game's, A.write_hedges); the louvred entrance (a glass box under a curved roof
canopy, three stacked-stone piers, a flat canopy over its doors, white louvred screens on frames over a stone plinth,
its stair with three handrails); grey pavers, white bay lines (one strip each), yellow box junctions at entrance 1 and
the louvred entrance, red-paver islands with kerbs at the double rows' ends; fan palms in round gravel planters with
dark kerbs (the palms the game's, A.write_plants); light poles with two CCTV heads and a two-sided light box (one
archetype, instanced); drain gratings; water barriers; the black welded-mesh fence behind the boundary hedges, its
gates (mesh leaves, banded posts; the north-west gate's middle island), the east yard's steel gates in a block wall,
the north car park's blue cabin. The aisles OSM maps are the road layer's: the paving stops 1.95 m either side of them.
"""
import bpy
import json
import math
import sys
from pathlib import Path

from mathutils.geometry import delaunay_2d_cdt, tessellate_polygon
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
LID = "accra-mall"
S = A.site(LID)
AX, AY = S["anchor"]
DATUM = 43.294                         # the natural ground at the anchor (m over sea level, the game's heightmap)


def L(p):
    """World metres to the model's (from the anchor)."""
    return (p[0] - AX, p[1] - AY)


W = lambda x, y: L((x, y))

# ------------------------------------------------------------------------------------------------ levels (over the datum)
ZW, ZM, ZN = -1.95, -0.85, 1.0          # the arcades' three floors (west wing, First National's unit, north wing)
ZA = -4.6                              # A: the south car park's line shops (Shoprite's block stands on them)
ZBL, ZCL = 1.4, 1.5                    # B's floor (its gable's shops at the north car park), C's (the east yard)
ZDEEP = -7.5                           # every wall's foot: under the lowest ground on the site (Spintex Road, -5.4)
ZE = 6.0                               # the arcades' parapet over their floor
ZA_EAVE = ZA + 10.0                    # Shoprite's eaves (and A1's parapet, level with them)

# ------------------------------------------------------------------------------------------------ looks
REND = A.op("render", "#c9c5bc", rough=0.8, wear=0.3)                  # the frontage's light warm grey render
PLINTH = A.op("render", "#6d6a63", rough=0.85, wear=0.3)
BOX = A.op("render", "#6a685f", rough=0.75, wear=0.25)                 # the dark grey boxes
SHOPS = A.op("render", "#d8d3c8", rough=0.8, wear=0.35)                # Shoprite's off-white S face
BCREAM = A.op("render", "#dccfb6", rough=0.8, wear=0.35)
CCREAM = A.op("render", "#d9cdb8", rough=0.8, wear=0.3)
CPLINTH = A.op("render", "#86796a", rough=0.85, wear=0.3)
COPING = A.op("metal", "#a3a7a8", rough=0.5, metal=0.4, wear=0.2)
SLAT = A.op("metal", "#5a6161", rough=0.5, metal=0.5, wear=0.2)        # the slatted canopies
DCANOPY = A.op("metal", "#2f2e2b", rough=0.6, metal=0.3, wear=0.2)     # Shoprite's dark canopy
STEEL = A.op("metal", "#a9adb0", rough=0.4, metal=0.8)                 # galvanised columns, posts
SLATE = A.op("ledge", "#96938d", wear=0.15)                            # the stacked stone of the piers, planters and walls: the scan's own stones (src/surface/ledge.ts), the court's tint
TBOX = A.op("render", "#8e929b", rough=0.75, wear=0.25)                # the towers' base boxes
CORE = A.op("render", "#2a2e32", rough=0.8)
SIGN = A.op("metal", "#4b4f55", rough=0.5, metal=0.4)
PLATE = A.op("ribbed", "#4e5653", rough=0.6, metal=0.4, wear=0.25)
PLATEU = A.op("metal", "#262127", rough=0.7, metal=0.3)
LOUV = A.op("metal", "#768088", rough=0.5, metal=0.5, wear=0.2)
ROOF_A = A.op("ribbed", "#dcd6c3", rough=0.5, metal=0.4, wear=0.3)
ROOF_B = A.op("ribbed", "#d6cfbd", rough=0.5, metal=0.4, wear=0.3)
ROOF_A1 = A.op("ribbed", "#bbab8b", rough=0.6, metal=0.3, wear=0.35)
ROOF_E = A.op("ribbed", "#c8c9c4", rough=0.55, metal=0.35, wear=0.35)
ROOF_C = A.op("concrete", "#bfc0bb", rough=0.9, wear=0.4)
WELL = A.op("concrete", "#7d8a80", rough=0.9, wear=0.3)
PLANT = A.op("metal", "#b9bcbd", rough=0.6, metal=0.4, wear=0.3)
SHUT = A.op("metal", "#374041", rough=0.5, metal=0.5, wear=0.25)
STAIR = A.op("concrete", "#b3aea4", rough=0.85, wear=0.35)
GL_SHOP = A.gl("#2f3a42", 0.4, rooms=True)
GL_CLER = A.gl("#46525a", 0.45, rooms=True)
GL_HIGH = A.gl("#2a3238", 0.4)
# the grounds (22 Oct 2026)
PAVE = A.op("tile", "#8b8882", rough=0.9, wear=0.45)                   # the car parks' grey interlocking pavers
RED = A.op("tile", "#9c5d4a", rough=0.85, wear=0.35)                   # the brick-red herringbone pavers
ASPH = A.op("concrete", "#55534e", rough=0.9, wear=0.5)                # the overflow yard's asphalt
KERB = A.op("concrete", "#b7b3aa", rough=0.85, wear=0.45)
DKERB = A.op("concrete", "#4f4e4b", rough=0.85, wear=0.3)              # the palm planters' dark kerbs
GRAVEL = A.op("concrete", "#d9d6cd", rough=0.95, wear=0.3)
LINE = A.op("concrete", "#dedcd4", rough=0.75, wear=0.55)              # white bay lines
YELLOW = A.op("concrete", "#d3ae33", rough=0.75, wear=0.5)             # the box junctions' hatching
CAPST = A.op("concrete", "#c3bdb0", rough=0.8, wear=0.3)               # the planters' copings
RAIL = A.op("metal", "#b4b8ba", rough=0.35, metal=0.85)                # handrails
WHITE = A.op("metal", "#e8e8e4", rough=0.5, metal=0.3, wear=0.15)      # the louvred screens and their frames
SOFFIT = A.op("render", "#ecebe6", rough=0.7, wear=0.2)
FASCIA = A.op("metal", "#6f7477", rough=0.5, metal=0.5, wear=0.2)
BLACK = A.op("metal", "#1d1d1c", rough=0.6, metal=0.3, wear=0.3)
BYELLOW = A.op("metal", "#d9aa1e", rough=0.55, metal=0.2, wear=0.35)
POLEG = A.op("metal", "#9da2a4", rough=0.45, metal=0.7, wear=0.25)
ADFACE = A.op("panel", "#d7dbe0", rough=0.4, wear=0.1)                 # the light boxes' faces (the adverts left out)
GRATE = A.op("metal", "#2b2b29", rough=0.6, metal=0.5)
BLOCKW = A.op("render", "#b9b4a8", rough=0.9, wear=0.5)                # block walls
GATEM = A.op("metal", "#2a2d2c", rough=0.6, metal=0.5, wear=0.3)
CAB = A.op("render", "#8a8e8f", rough=0.8, wear=0.3)
MESH = A.clear("#1f2422", 0.42)                                        # the boundary's black welded-mesh fence
BARR_R = A.op("concrete", "#c23a32", rough=0.6, wear=0.3)             # plastic water barriers
BARR_Y = A.op("concrete", "#e2b627", rough=0.6, wear=0.3)
COURTP = A.op("tile", "#b4a898", rough=0.85, wear=0.35)                # the open court's paving

ob = A.Builder("mall-walls")           # rigid at the design's levels (over the datum: the anchor's ground)
gb = A.Builder("mall-glass")
sb = A.Builder("mall-site")            # forecourts, terraces, steps, planters, walls: rigid
pb = A.Builder("drape_mall-paving")    # the car parks' surfaces: follow the terrain as built
mb = A.Builder("drape_mall-marks")     # their lines, hatching, islands, kerbs, gratings
# what shuts the building while nobody is near it: its doors, the shopfronts behind them, the court's glazing and paving. A model
# of its own (accra-mall-doors), taken away in the game once the mall's inside is loaded (src/mall/city.ts)
db = A.Builder("mall-shut")
dgb = A.Builder("mall-shut-glass")
fb = A.Builder("drape_mall-fence")     # the boundary fence's mesh, the gates
PAVE_Z, MARK_Z = 0.12, 0.15            # over the terrain: the road layer's parking areas and aisles lie at 0.05

# ------------------------------------------------------------------------------------------------ geometry helpers


class Edge:
    """A wall line from a to b (model metres), t along it, d out to the right of travel (outward for a CCW ring)."""

    def __init__(self, a, b):
        self.a = a
        self.fr, self.L = A.frame_of(a, b)

    def p(self, t, d, z):
        (o, tt, nn) = self.fr
        return (o[0] + tt[0] * t + nn[0] * d, o[1] + tt[1] * t + nn[1] * d, z)

    def bearing(self):
        n = self.fr[2]
        return math.degrees(math.atan2(n[0], n[1])) % 360

    def quad(self, b, t0, t1, d, z0, z1, mat):
        b.quad(self.p(t0, d, z0), self.p(t1, d, z0), self.p(t1, d, z1), self.p(t0, d, z1), mat)

    def box(self, b, t0, t1, d0, d1, z0, z1, mat, top=True, bottom=False):
        q = [self.p(t0, d0, z0), self.p(t1, d0, z0), self.p(t1, d1, z0), self.p(t0, d1, z0),
             self.p(t0, d0, z1), self.p(t1, d0, z1), self.p(t1, d1, z1), self.p(t0, d1, z1)]
        faces = [(1, 2, 6, 5), (3, 0, 4, 7), (0, 1, 5, 4), (2, 3, 7, 6)]
        if top:
            faces.append((4, 5, 6, 7))
        if bottom:
            faces.append((3, 2, 1, 0))
        # (the frame is left-handed, d being to the right of travel: each face is wound the other way round)
        for f in faces:
            b.face([q[i] for i in f[::-1]], mat)


def ring_edges(ring):
    return [Edge(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]


def fine_tris(tris, step=12.0):
    """Split triangles at the midpoint of their longest edge until no edge is longer than `step`."""
    out, todo = [], list(tris)
    while todo:
        a, b, c = todo.pop()
        e = [(math.dist(a, b), 0), (math.dist(b, c), 1), (math.dist(c, a), 2)]
        lng, k = max(e)
        if lng <= step:
            out.append((a, b, c))
            continue
        p, q, r = [(a, b, c), (b, c, a), (c, a, b)][k]
        m = tuple((p[i] + q[i]) / 2 for i in range(len(p)))
        todo += [(p, m, r), (m, q, r)]
    return out


def tess(outer, holes=()):
    """A ring with holes as 2D triangles (counter-clockwise)."""
    loops = [[Vector((p[0], p[1], 0.0)) for p in outer]] + [[Vector((p[0], p[1], 0.0)) for p in h] for h in holes]
    flat = [v for loop in loops for v in loop]
    out = []
    for t in tessellate_polygon(loops):
        pa, pb_, pc = ((flat[i].x, flat[i].y) for i in t)
        if (pb_[0] - pa[0]) * (pc[1] - pa[1]) - (pb_[1] - pa[1]) * (pc[0] - pa[0]) < 0:
            pb_, pc = pc, pb_
        out.append((pa, pb_, pc))
    return out


def roof(b, outer, holes, z, mat, step=12.0):
    """A flat roof over a ring with holes."""
    for (pa, pb_, pc) in fine_tris(tess(outer, holes), step):
        b.face([(pa[0], pa[1], z), (pb_[0], pb_[1], z), (pc[0], pc[1], z)], mat)


def inside(p, ring):
    n, c = len(ring), False
    for i in range(n):
        (x0, y0), (x1, y1) = ring[i], ring[(i + 1) % n]
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < x0 + (p[1] - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


def near_ring(p, ring, tol=0.6):
    if inside(p, ring):
        return True
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        if math.dist(p, (a[0] + dx * t, a[1] + dy * t)) < tol:
            return True
    return False


def bilinear(c, s, t):
    """A point in a quad c = (corner at s0 t0, s1 t0, s1 t1, s0 t1)."""
    a = ((1 - s) * c[0][0] + s * c[1][0], (1 - s) * c[0][1] + s * c[1][1])
    b = ((1 - s) * c[3][0] + s * c[2][0], (1 - s) * c[3][1] + s * c[2][1])
    return ((1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1])


def barrel(b, c, z0, eave, rise, mat, ns=14, nt=None, step=12.0):
    """A barrel vault over the quad c (s across the span, t along the axis): z = z0 + eave + rise * 4s(1-s). Returns z(s)."""
    span_l = max(math.dist(c[0], c[3]), math.dist(c[1], c[2]))
    nt = nt or max(1, int(math.ceil(span_l / step)))
    zf = lambda s: z0 + eave + rise * 4 * s * (1 - s)
    for i in range(ns):
        s0, s1 = i / ns, (i + 1) / ns
        for j in range(nt):
            t0, t1 = j / nt, (j + 1) / nt
            p00, p10, p11, p01 = bilinear(c, s0, t0), bilinear(c, s1, t0), bilinear(c, s1, t1), bilinear(c, s0, t1)
            b.quad((*p00, zf(s0)), (*p01, zf(s0)), (*p11, zf(s1)), (*p10, zf(s1)), mat)
    return zf


def beam(b, p, q, w, mat):
    """A square bar from p to q (model metres): struts and tubes."""
    d = Vector(q) - Vector(p)
    t = d.normalized()
    s = t.cross(Vector((0, 0, 1)))
    s = s.normalized() if s.length > 1e-6 else Vector((1, 0, 0))
    u = s.cross(t).normalized()
    ring = [(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)]
    c = lambda o, a, bb: tuple(Vector(o) + s * a + u * bb)
    for k in range(4):
        (a0, b0), (a1, b1) = ring[k], ring[(k + 1) % 4]
        b.quad(c(p, a0, b0), c(p, a1, b1), c(q, a1, b1), c(q, a0, b0), mat)


# ---- convex clipping (the arcades' floors, the paving against the aisles)
def clip_plane(poly, a, n):
    """Split a convex polygon by the line through a with normal n: (the part where (p - a).n >= 0, the rest)."""
    ins, outs = [], []
    m = len(poly)
    for i in range(m):
        p, q = poly[i], poly[(i + 1) % m]
        dp = (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]
        dq = (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]
        (ins if dp >= 0 else outs).append(p)
        if (dp >= 0) != (dq >= 0):
            t = dp / (dp - dq)
            x = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            ins.append(x)
            outs.append(x)
    ok = lambda P: P if len(P) >= 3 and abs(A.signed_area(P)) > 1e-4 else None
    return ok(ins), ok(outs)


def planes_of(ring):
    """A convex counter-clockwise ring as inward half-planes."""
    ring = A.ccw(list(ring))
    out = []
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        out.append((a, (-(b[1] - a[1]), b[0] - a[0])))
    return out


def split_by(poly, planes):
    """(the part of a convex polygon inside the half-planes or None, [the parts outside])"""
    rest, outs = poly, []
    for a, n in planes:
        ins, out = clip_plane(rest, a, n)
        if out:
            outs.append(out)
        rest = ins
        if rest is None:
            break
    return rest, outs


def in_planes(p, planes, eps=0.0):
    return all((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] >= -eps for a, n in planes)


def bbox(P):
    xs, ys = [p[0] for p in P], [p[1] for p in P]
    return (min(xs), min(ys), max(xs), max(ys))


def bb_hit(a, b, m=0.0):
    return not (a[2] < b[0] - m or b[2] < a[0] - m or a[3] < b[1] - m or b[3] < a[1] - m)


def fan(b, poly, z, mat):
    """A convex polygon (counter-clockwise) as a face at height z (a number or a function of (x, y))."""
    P = A.ccw(list(poly))
    zf = z if callable(z) else (lambda x, y: z)
    b.face([(p[0], p[1], zf(p[0], p[1])) for p in P], mat)


def along(pts, d):
    """The point at distance d along a polyline, and its unit tangent."""
    for a, b in zip(pts, pts[1:]):
        L_ = math.dist(a, b)
        if d <= L_ or (a, b) == (pts[-2], pts[-1]):
            t = (b[0] - a[0]) / L_, (b[1] - a[1]) / L_
            return (a[0] + t[0] * d, a[1] + t[1] * d), t
        d -= L_


def plen(pts):
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


def offset_pl(pts, d):
    """A polyline offset d to its left (mitred)."""
    out = []
    for i, p in enumerate(pts):
        ns = []
        for a, b in ((pts[max(i - 1, 0)], pts[max(i, 1)]), (pts[min(i, len(pts) - 2)], pts[min(i + 1, len(pts) - 1)])):
            L_ = math.dist(a, b)
            ns.append((-(b[1] - a[1]) / L_, (b[0] - a[0]) / L_))
        n = (ns[0][0] + ns[1][0], ns[0][1] + ns[1][1])
        ln = math.hypot(*n)
        cosh = max(0.4, (n[0] * ns[0][0] + n[1] * ns[0][1]) / ln)
        out.append((p[0] + n[0] / ln * d / cosh, p[1] + n[1] / ln * d / cosh))
    return out


def strip(b, pts, w, z, mat, zf=None):
    """A flat strip of width w along a polyline (its centre line) at height z: quads per segment."""
    for a, c in zip(pts, pts[1:]):
        fr, L_ = A.frame_of(a, c)
        (o, t, n) = fr
        P = lambda s, d: (o[0] + t[0] * s + n[0] * d, o[1] + t[1] * s + n[1] * d)
        q = [P(0, -w / 2), P(L_, -w / 2), P(L_, w / 2), P(0, w / 2)]
        fan(b, q, z if zf is None else zf, mat)


# ================================================================================================ the parts' outlines
F_MALL = next(f for f in S["features"] if f["id"] == "r8418096")
OUTER = A.ccw([tuple(p) for p in F_MALL["rings"][0]["outer"]])
COURT = A.ccw([tuple(p) for p in F_MALL["rings"][0]["holes"][0]])

# A, the Shoprite barrel: SW, SE, NE, NW
A_SW, A_SE, A_NE, A_NW = W(5080.0, 1249.0), W(5153.6, 1232.7), W(5152.5, 1290.0), W(5088.0, 1304.6)
A_N2 = W(5098.9, 1302.1)                                    # where Jet's north face meets the arcades
A_RING = A.ccw([A_SW, A_SE, A_NE, A_N2, A_NW])
A1_NW = W(5073.3, 1308.0)
A1_RING = A.ccw([W(5059.8, 1253.5), W(5064.4, 1252.5), A_SW, A_NW, A1_NW])
# B, the NE block: W, N, E and S, a rectangle on OSM's three corners
B_W, B_N, B_E = W(5192.9, 1437.5), W(5231.8, 1462.4), W(5296.0, 1362.3)
B_S = (B_W[0] + B_E[0] - B_N[0], B_W[1] + B_E[1] - B_N[1])
B_RING = A.ccw([B_W, B_N, B_E, B_S])
# C, the cinema box (corners triangulated from two panoramas)
C_E, C_S, C_W, C_N = W(5231.0, 1313.0), W(5195.0, 1277.0), W(5169.0, 1303.0), W(5205.0, 1340.0)
C_RING = A.ccw([C_E, C_S, C_W, C_N])

# ---- the arcades' three floors: M, First National's unit (a convex quad off the frontage); N, everything north and east
# of the line from the louvred entrance past the court's south side to the cinema's west corner and south-west face;
# W, the rest (tower 2's wing and the arm to the cinema)
ZONE_M = planes_of([(-63.6, -7.2), (-58.27, 3.42), (-52.0, 14.0), (-30.4, 1.5), (-39.2, -12.5)])
_LW = [(-52.0, 14.0), (-30.4, 1.5), (-6.76, 3.31), (-9.9, -34.8), (16.1, -60.8), (25.0, -75.0)]


def _left(a, b):
    return (a, (-(b[1] - a[1]), b[0] - a[0]))


ZONE_N1 = [_left(_LW[0], _LW[1]), _left(_LW[1], _LW[2])]                      # north of the line's first two legs
_s2 = _left(_LW[1], _LW[2])
ZONE_N2 = [_left(_LW[2], _LW[3]), _left(_LW[3], _LW[4]), (_s2[0], (-_s2[1][0], -_s2[1][1]))]
ZFLOOR = {"W": ZW, "M": ZM, "N": ZN}


def zone(p):
    if in_planes(p, ZONE_M):
        return "M"
    if in_planes(p, ZONE_N1) or in_planes(p, ZONE_N2):
        return "N"
    return "W"


def zone_pieces(poly):
    """A convex polygon split into its parts on each floor."""
    out, rest = [], [poly]
    for zn, planes in (("M", ZONE_M), ("N", ZONE_N1), ("N", ZONE_N2)):
        nxt = []
        for p in rest:
            ins, outs = split_by(p, planes)
            if ins:
                out.append((zn, ins))
            nxt += outs
        rest = nxt
    return out + [("W", p) for p in rest]


ZONE_LINES = [pl for pl in ZONE_M + ZONE_N1 + ZONE_N2]


def runs(e, t0=0.0, t1=None):
    """An edge's stretches on each floor: [(t0, t1, zone)], the breaks found to a centimetre."""
    t1 = e.L if t1 is None else t1
    zat = lambda t: zone(e.p(t, -0.05, 0)[:2])
    n = max(2, int(e.L / 0.5))
    ts = [t0 + (t1 - t0) * k / n for k in range(n + 1)]
    out, cur, start = [], zat(ts[0] + 0.01), t0
    for a, b in zip(ts, ts[1:]):
        zb = zat(min(b, t1 - 0.01))
        if zb != cur:
            lo, hi = a, b
            for _ in range(20):
                mid = (lo + hi) / 2
                if zat(mid) == cur:
                    lo = mid
                else:
                    hi = mid
            out.append((start, lo, cur))
            cur, start = zb, lo
    out.append((start, t1, cur))
    return out


# ================================================================================================ E, the arcades
FRONT = lambda brg: brg >= 200 or brg <= 25     # the W, NW and N frontage faces the car parks


def shopfront(e, t0, t1, zf, canopy=True, court=False, top=None, way=None, lintel=4.2):
    """Shop glazing between render piers, the wall over it, a slatted canopy on outriggers (zf: the floor). `way`: a stretch
    of it one goes in by, its glass, sill and piers up to `lintel` made in the doors' model."""
    top = zf + ZE if top is None else top
    n = max(1, round((t1 - t0) / 6.0))
    a, b = (max(t0, way[0]), min(t1, way[1])) if way else (t1, t1)
    for (s0, s1, w) in ((t0, a, False), (a, b, True), (b, t1, False)):
        if s1 - s0 < 0.02:
            continue
        foot = zf - 0.08 if w else zf + 0.15
        e.quad(dgb if w else gb, s0, s1, -0.25, zf + 0.15, zf + 4.2, GL_SHOP)
        e.quad(ob, s0, s1, 0.0, ZDEEP, foot, PLINTH)
        if w:
            e.quad(db, s0, s1, 0.0, foot, zf + 0.15, PLINTH)
        else:                                      # (the sill the glass stands on: without it one looks in under the glass)
            ob.quad(e.p(s0, -0.27, foot), e.p(s1, -0.27, foot), e.p(s1, 0.0, foot), e.p(s0, 0.0, foot), PLINTH)
            ob.quad(e.p(s0, 0.0, zf + 4.2), e.p(s1, 0.0, zf + 4.2), e.p(s1, -0.27, zf + 4.2), e.p(s0, -0.27, zf + 4.2), REND)   # (and its head)
        e.quad(ob, s0, s1, 0.0, zf + (lintel if w else 4.2), top - 0.5, REND)
        e.quad(ob, s0, s1, 0.1, top - 0.5, top + 0.2, COPING)
    on = lambda t: db if a - 0.35 < t < b + 0.35 and way else ob
    for k in range(n + 1):
        t = t0 + (t1 - t0) * k / n
        e.box(on(t), max(t0, t - 0.3), min(t1, t + 0.3), -0.25, 0.05, zf, zf + 4.2, SLATE if court else REND, top=False)
        if k < n:
            for f in (1 / 3, 2 / 3):
                tm = t + (t1 - t0) / n * f
                e.box(on(tm), tm - 0.04, tm + 0.04, -0.25, -0.18, zf + 0.15, zf + 4.2, COPING, top=False)
    if way and not court:                          # (the opening's own jambs)
        for t in (a, b):
            if t0 + 0.4 < t < t1 - 0.4:
                e.box(ob, t - 0.12 if t == a else t, t if t == a else t + 0.12, -0.4, 0.05, zf - 0.08, zf + lintel, REND, top=False)
    if not canopy:
        return
    zc = zf + 4.7
    for k in range(n + 1):                         # the outriggers and their raking struts
        t = t0 + 0.4 + (t1 - t0 - 0.8) * k / n
        e.box(ob, t - 0.08, t + 0.08, 0.0, 3.0, zc - 0.35, zc, SLAT, bottom=True)
        pa, pb_ = e.p(t, 0.05, zf + 2.9), e.p(t, 2.8, zc - 0.35)
        beam(on(t), pa, pb_, 0.1, SLAT)
    for k in range(8):                             # the slats across them
        d = 0.35 + 2.6 * k / 7
        ob.quad(e.p(t0, d, zc + 0.02), e.p(t1, d, zc + 0.02), e.p(t1, d + 0.22, zc + 0.02), e.p(t0, d + 0.22, zc + 0.02), SLAT)


def plain(e, t0, t1, zf, z1, mat=REND, plinth=PLINTH, ways=()):
    """A plain wall from the deep foot to z1, its plinth to 1.2 m over the floor zf (`ways`: the stretches one goes in by, 3.4 m high,
    made in the doors' model)."""
    cuts = [t0, *(t for w in ways for t in w), t1]
    for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
        if k % 2:
            e.quad(ob, a, b, 0.0, ZDEEP, zf - 0.08, plinth)
            e.quad(db, a, b, 0.0, zf - 0.08, zf + 1.2, plinth)
            e.quad(db, a, b, 0.0, zf + 1.2, zf + 3.4, mat)
            e.quad(ob, a, b, 0.0, zf + 3.4, z1 - 0.5, mat)
        else:
            e.quad(ob, a, b, 0.0, ZDEEP, zf + 1.2, plinth)
            e.quad(ob, a, b, 0.0, zf + 1.2, z1 - 0.5, mat)
    e.quad(ob, t0, t1, 0.1, z1 - 0.5, z1 + 0.2, COPING)


# the louvred entrance's stretch of the north-west frontage (its screens and box are drawn below)
LOUVRED = ((-52.0, 14.0), (-28.0, 49.0))


def in_louvred(p):
    (x0, y0), (x1, y1) = LOUVRED
    t = ((p[0] - x0) * (x1 - x0) + (p[1] - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2)
    d = abs((p[0] - x0) * (y1 - y0) - (p[1] - y0) * (x1 - x0)) / math.dist(LOUVRED[0], LOUVRED[1])
    return 0.0 <= t <= 1.0 and d < 4.0


def tower_at(cx, cy, facing):
    """a tower's own axes on the plan: (u along its front, v out of it) of a point, and back (class Tower)"""
    c, o = W(cx, cy), (math.sin(math.radians(facing)), math.cos(math.radians(facing)))
    return (lambda p: ((p[0] - c[0]) * o[1] - (p[1] - c[1]) * o[0], (p[0] - c[0]) * o[0] + (p[1] - c[1]) * o[1]))


TOWERS = (tower_at(5182.0, 1421.0, 305.0), tower_at(5107.0, 1319.0, 280.0))
BAYS = ((2.6, 7.4), (8.5, 13.35))                  # the louvred entrance's two door bays along F5 (tools/mall/plan.py has the same)
F5A, F5B = (-34.42, 40.33), (-44.22, 27.77)


def way_in(e, t0, t1):
    """the stretch of a wall under a tower's box, or None"""
    for uv in TOWERS:
        ts = [t for t in (t0 + (t1 - t0) * k / 200 for k in range(201)) if abs(uv(e.p(t, 0, 0)[:2])[0]) < 4.5 and -3.0 < uv(e.p(t, 0, 0)[:2])[1] < 5.5]
        if ts and ts[-1] - ts[0] > 1.0:
            return (ts[0], ts[-1])
    return None


def bays_on(e, t0, t1):
    """the louvred entrance's door bays on a wall"""
    out, L = [], math.dist(F5A, F5B)
    for w in BAYS:
        ts = []
        for t in w:
            p = (F5A[0] + (F5B[0] - F5A[0]) * t / L, F5A[1] + (F5B[1] - F5A[1]) * t / L)
            d = e.p(1.0, 0, 0), e.p(0.0, 0, 0)
            k = (p[0] - d[1][0]) * (d[0][0] - d[1][0]) + (p[1] - d[1][1]) * (d[0][1] - d[1][1])
            ts.append(k)
        # (a bay may lie over two stretches of the wall: each opens its part)
        a, b = max(t0, min(ts)), min(t1, max(ts))
        q = [(F5A[i] + (F5B[i] - F5A[i]) * sum(w) / 2 / L) for i in (0, 1)]
        if b - a > 0.05 and abs((q[0] - e.p(0, 0, 0)[0]) * (e.p(1, 0, 0)[1] - e.p(0, 0, 0)[1]) - (q[1] - e.p(0, 0, 0)[1]) * (e.p(1, 0, 0)[0] - e.p(0, 0, 0)[0])) < 0.3:
            out.append((a, b))
    return sorted(out)


OWNED = (A_RING, A1_RING, B_RING)
N_WAYS = 0
for e in ring_edges(OUTER):
    mid = e.p(e.L / 2, 0, 0)[:2]
    if any(near_ring(mid, r) for r in OWNED):
        continue                                   # A, A1 and B draw their own walls
    for (t0, t1, zn) in runs(e):
        zf = ZFLOOR[zn]
        pm = e.p((t0 + t1) / 2, 0, 0)[:2]
        if in_louvred(pm):
            _bays = bays_on(e, t0, t1)
            N_WAYS += len(_bays)
            plain(e, t0, t1, zf, zf + ZE, REND, ways=_bays)    # behind the screens
        elif way_in(e, t0, t1):
            # (tower 2's half that stands inside the west wall: a porch as high as its box's soffit)
            N_WAYS += 1
            shopfront(e, t0, t1, zf, canopy=e.L > 8.0, way=way_in(e, t0, t1), lintel=3.0 if zf == ZW and e.L > 8.0 else 4.2)
        elif t1 - t0 >= 3.0 and e.L >= 6.0 and FRONT(e.bearing()):
            shopfront(e, t0, t1, zf)
        else:
            plain(e, t0, t1, zf, zf + ZE)
# the open court: restaurant glazing between stone-clad columns, no canopies (walls face into the court), its paving
for e in ring_edges(COURT[::-1]):
    shopfront(e, 0.0, e.L, ZN, canopy=False, court=True, way=(0.0, e.L), lintel=3.88)
for t in fine_tris(tess(COURT), 8.0):
    fan(db, t, ZN + 0.02, COURTP)

# the roofs: each floor's parapet level, a step face where two meet
_pieces = []
for t in fine_tris(tess(OUTER, [COURT]), 12.0):
    _pieces += zone_pieces(list(t))
# (the atrium, where the escalators go up to the cinema, is higher than the arcades round it: a flat lantern over it, 1.6 m over their
# roof; the ring is the mall's own, tools/mall/plan.py, and its ceiling is at 8.25: wasm/accra-mall lib.rs HALL)
_RJ = json.loads((Path(A.ROOT) / "blender/sites" / f"{LID}-rooms.json").read_text())
_h = _RJ["over"]
ATRIUM = A.ccw([(_h[i], _h[i + 1]) for i in range(0, len(_h), 2)])
ATRIUM_Z = 8.6
_at = [(t, planes_of(t), bbox(t)) for t in (list(t) for t in tess(ATRIUM))]
for zn, P in _pieces:
    left = [P]
    for (_t, planes, bb) in _at:
        if bb_hit(bbox(P), bb):
            left = [o for q in left for o in split_by(q, planes)[1]]
    for q in left:
        fan(ob, q, ZFLOOR[zn] + ZE, ROOF_E)
for (t, _p, _b) in _at:
    fan(ob, t, ATRIUM_Z, ROOF_E)
for i in range(len(ATRIUM)):
    a, b = ATRIUM[i], ATRIUM[(i + 1) % len(ATRIUM)]
    ob.quad((a[0], a[1], ZW + ZE), (b[0], b[1], ZW + ZE), (b[0], b[1], ATRIUM_Z + 0.2), (a[0], a[1], ATRIUM_Z + 0.2), REND)


def _in_e(p):
    return inside(p, OUTER) and not inside(p, COURT)


for zn, P in _pieces:
    zr = ZFLOOR[zn] + ZE
    cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        if math.dist(a, b) < 0.05:
            continue
        on = any(abs((a[0] - q[0]) * n[0] + (a[1] - q[1]) * n[1]) < 1e-3 * math.hypot(*n) and
                 abs((b[0] - q[0]) * n[0] + (b[1] - q[1]) * n[1]) < 1e-3 * math.hypot(*n) for q, n in ZONE_LINES)
        if not on:
            continue
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        dx, dy = m[0] - cx, m[1] - cy
        dl = math.hypot(dx, dy) or 1.0
        q = (m[0] + dx / dl * 0.08, m[1] + dy / dl * 0.08)
        if not _in_e(q):
            continue
        zo = ZFLOOR[zone(q)] + ZE
        if zo > zr + 0.01:
            ob.quad((a[0], a[1], zr - 0.3), (b[0], b[1], zr - 0.3), (b[0], b[1], zo + 0.2), (a[0], a[1], zo + 0.2), REND)

# the clerestory ridges along the two arms from the towers
ARMS = [(W(5185.0, 1404.0), W(5212.0, 1345.0)), (W(5112.0, 1305.0), W(5165.0, 1295.5))]
for (pa, pb_) in ARMS:
    e = Edge(pa, pb_)
    z0 = ZFLOOR[zone(e.p(e.L / 2, 0, 0)[:2])] + ZE
    hw, zg, zr = 3.0, z0 + 2.6, z0 + 3.6
    for side in (-1, 1):
        d = side * hw
        if side > 0:
            e.quad(gb, 0.0, e.L, d, z0, zg, GL_CLER)
        else:
            e.quad(gb, e.L, 0.0, d, z0, zg, GL_CLER)
        ob.quad(e.p(0.0, d, zg), e.p(e.L, d, zg), e.p(e.L, 0.0, zr), e.p(0.0, 0.0, zr), ROOF_E)
        n = int(e.L / 3.0)
        for k in range(n + 1):
            t = e.L * k / n
            e.box(ob, t - 0.06, t + 0.06, d - 0.06, d + 0.06, z0, zg, COPING, top=False)
    for t in (0.0, e.L):
        ob.face([e.p(t, -hw, z0), e.p(t, hw, z0), e.p(t, hw, zg), e.p(t, 0.0, zr), e.p(t, -hw, zg)], REND)
# plant on the arcade roofs
for (cx, cy, w, d, h, ang) in ((5122.0, 1306.0, 10.0, 6.0, 2.5, 0.0), (5150.0, 1395.0, 7.0, 5.0, 2.0, 0.6), (5210.0, 1400.0, 6.0, 5.0, 2.0, 1.0)):
    c = W(cx, cy)
    z0 = ZFLOOR[zone(c)] + ZE
    e = Edge((c[0] - w / 2 * math.cos(ang), c[1] - w / 2 * math.sin(ang)), (c[0] + w / 2 * math.cos(ang), c[1] + w / 2 * math.sin(ang)))
    e.box(ob, 0.0, w, -d / 2, d / 2, z0 - 0.2, z0 + h, PLANT)

# ================================================================================================ A, the Shoprite block, and A1
RA = 3.0
A_QUAD = (A_SW, A_NW, A_NE, A_SE)              # s across from the S face to the N, t along from the W end to the E
zfa = barrel(ob, A_QUAD, ZA, 10.0, RA, ROOF_A)
e_s = Edge(A_SW, A_SE)                         # the S face, to Spintex Road: line shops under a dark canopy
e_s.quad(gb, 0.0, e_s.L - 14.0, -0.25, ZA + 0.15, ZA + 3.8, GL_SHOP)
e_s.quad(ob, 0.0, e_s.L, 0.0, ZDEEP, ZA + 0.15, PLINTH)
e_s.quad(ob, 0.0, e_s.L - 14.0, 0.0, ZA + 3.8, ZA_EAVE - 0.7, SHOPS)
e_s.quad(ob, e_s.L - 14.0, e_s.L, 0.0, ZA + 0.15, ZA_EAVE - 0.7, SHOPS)
e_s.quad(ob, 0.0, e_s.L, 0.08, ZA_EAVE - 0.7, ZA_EAVE + 0.15, A.op("render", "#e6e2d9", rough=0.75, wear=0.3))
for k in range(int((e_s.L - 14.0) / 6.0) + 1):
    t = k * 6.0
    e_s.box(ob, t - 0.3, t + 0.3, -0.25, 0.05, ZA, ZA + 3.8, SHOPS, top=False)
e_s.box(ob, 0.0, e_s.L - 14.0, 0.0, 3.0, ZA + 3.8, ZA + 4.1, DCANOPY, bottom=True)
for k in range(int((e_s.L - 14.0) / 6.0) + 1):
    t = 0.5 + k * 6.0
    beam(ob, e_s.p(t, 0.05, ZA + 2.6), e_s.p(t, 2.8, ZA + 3.8), 0.1, DCANOPY)
for k in range(int(e_s.L / 15.0)):              # downpipes
    t = 7.5 + 15.0 * k
    e_s.box(ob, t - 0.08, t + 0.08, 0.0, 0.18, ZA, ZA_EAVE, COPING, top=False)
# the dock opening at the E end, and the gallery over it
e_s.quad(ob, e_s.L - 12.5, e_s.L - 2.0, -1.5, ZA + 0.15, ZA + 4.2, SHUT)
e_s.box(ob, e_s.L - 13.5, e_s.L - 1.0, 0.0, 1.5, ZA + 4.4, ZA + 4.6, STEEL, bottom=True)
e_s.quad(ob, e_s.L - 13.5, e_s.L - 1.0, 1.5, ZA + 4.6, ZA + 5.6, STEEL)
# the S face's walkway under the canopy, a kerb up from the south car park
e_s.box(sb, 0.0, e_s.L - 14.0, 0.0, 3.2, ZA - 0.9, ZA + 0.02, KERB, top=False)
fan(sb, [e_s.p(0.0, 0.0, 0)[:2], e_s.p(e_s.L - 14.0, 0.0, 0)[:2], e_s.p(e_s.L - 14.0, 3.2, 0)[:2], e_s.p(0.0, 3.2, 0)[:2]], ZA + 0.02, PAVE)
# the E end (the dock yard) and A's own stretch of the north face: plain; the gables' arcs over the eaves
for (a, b) in ((A_SE, A_NE), (A_NE, A_N2)):
    e = Edge(a, b)
    plain(e, 0.0, e.L, ZA, ZA_EAVE, SHOPS)
for (a, b, s_a, s_b) in ((A_SE, A_NE, 0.0, 1.0), (A_NW, A_SW, 1.0, 0.0)):   # the gables: E end, W end (behind A1)
    n = 12
    for k in range(n):
        f0, f1 = k / n, (k + 1) / n
        p0 = (a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0)
        p1 = (a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1)
        s0, s1 = s_a + (s_b - s_a) * f0, s_a + (s_b - s_a) * f1
        ob.quad((*p0, ZA_EAVE), (*p1, ZA_EAVE), (*p1, zfa(s1)), (*p0, zfa(s0)), SHOPS)
# a row of condensers on the barrel's N slope
for k in range(10):
    t = 0.12 + 0.76 * k / 9
    p = bilinear(A_QUAD, 0.72, t)
    z = zfa(0.72)
    e = Edge((p[0] - 1.2, p[1]), (p[0] + 1.2, p[1]))
    e.box(ob, 0.0, 2.4, -0.9, 0.9, z - 0.3, z + 1.1, PLANT)

# Jet's north face (A's stretch and A1's): shopfronts on the terrace, under slatted canopies
JET = Edge(A_N2, A1_NW)                         # (from the arcades west to A1's north-west box)
shopfront(JET, 0.0, JET.L - 3.2, ZW, top=ZA_EAVE)
JET.quad(ob, JET.L - 3.2, JET.L, 0.0, ZDEEP, ZA_EAVE + 0.2, REND)
# A1: its west face blank over a grey plinth, the dark boxes at both ends; the casino's door at the car park
for e in ring_edges(A1_RING):
    if e.L < 1.0:
        continue
    brg = e.bearing()
    if 240 <= brg <= 320 and e.L > 30:         # the W face
        e.quad(ob, 9.0, e.L - 9.0, 0.0, ZDEEP, ZW + 0.6, PLINTH)
        e.quad(ob, 9.0, e.L - 9.0, 0.0, ZW + 0.6, ZA_EAVE - 0.5, REND)
        e.quad(ob, 9.0, e.L - 9.0, 0.1, ZA_EAVE - 0.5, ZA_EAVE + 0.2, COPING)
        for (t0, t1) in ((0.5, 8.5), (e.L - 8.5, e.L - 0.5)):
            e.box(ob, t0, t1, 0.0, 1.0, ZDEEP, ZA + 12.0, BOX)
        e.quad(ob, 0.0, 0.5, 0.0, ZDEEP, ZA_EAVE, REND)
        e.quad(ob, e.L - 0.5, e.L, 0.0, ZDEEP, ZA_EAVE, REND)
        e.quad(ob, 8.5, 9.0, 0.0, ZDEEP, ZA_EAVE, REND)
        e.quad(ob, e.L - 9.0, e.L - 8.5, 0.0, ZDEEP, ZA_EAVE, REND)
        A1W = e                                 # (blank: Kobina's 48, 2020; the lettering left out)
    elif 330 <= brg or brg <= 30:              # the N face: drawn as Jet's
        continue
    else:
        plain(e, 0.0, e.L, ZA, ZA_EAVE, REND)
roof(ob, A1_RING, [], ZA_EAVE, ROOF_A1)

# ================================================================================================ B, the NE block
ZBE, RB = 6.3, 2.7                             # (the eaves 0.3 m over the arcades' roof)
B_QUAD = (B_W, B_N, B_E, B_S)                  # s across from the SW side (W-S) to the NE side (N-E), t from the NW gable
zfb = barrel(ob, B_QUAD, ZBL, ZBE, RB, ROOF_B)
for (a, b, ne) in ((B_N, B_E, True), (B_S, B_W, False)):
    e = Edge(a, b)
    if not inside(e.p(e.L / 2, -1.0, 0)[:2], B_RING):
        e = Edge(b, a)
    plain(e, 0.0, e.L, ZBL, ZBL + ZBE, BCREAM, PLINTH)
    n = int(e.L / 6.0)
    for k in range(1, n):
        t = e.L * k / n
        e.box(ob, t - 0.25, t + 0.25, 0.0, 0.3, ZBL, ZBL + ZBE - 0.5, BCREAM, top=False)
        if k % 2:
            e.quad(ob, t + 1.5, t + 2.3, 0.05, ZBL + 4.2, ZBL + 5.0, SHUT)
    if ne:                                     # the lean-to walkway and the roller shutters along the NE side
        e.box(ob, 4.0, e.L - 4.0, 0.0, 3.0, ZBL + 3.3, ZBL + 3.5, A.op("metal", "#e4e4e0", rough=0.5, metal=0.3), bottom=True)
        for k in range(6):
            t = 10.0 + (e.L - 20.0) * k / 5
            e.quad(ob, t - 2.0, t + 2.0, 0.06, ZBL, ZBL + 3.2, SHUT)
            beam(ob, e.p(t + 3.0, 2.9, ZBL), e.p(t + 3.0, 2.9, ZBL + 3.3), 0.12, STEEL)
        e.box(sb, 2.0, e.L - 2.0, 0.0, 3.0, ZBL - 0.8, ZBL + 0.02, KERB)          # its concrete apron
for (a, b, s_a, s_b, glazed) in ((B_W, B_N, 0.0, 1.0, True), (B_E, B_S, 1.0, 0.0, False)):   # the gables
    e = Edge(a, b)
    if not inside(e.p(e.L / 2, -1.0, 0)[:2], B_RING):
        e, s_a, s_b = Edge(b, a), s_b, s_a
    if glazed:
        shopfront(e, 0.0, e.L, ZBL, top=ZBL + ZBE)
        e.box(sb, 0.0, e.L, 0.0, 3.0, ZBL - 0.8, ZBL + 0.02, KERB, top=False)      # the gable's walkway
        fan(sb, [e.p(0.0, 0.0, 0)[:2], e.p(e.L, 0.0, 0)[:2], e.p(e.L, 3.0, 0)[:2], e.p(0.0, 3.0, 0)[:2]], ZBL + 0.02, PAVE)
    else:
        plain(e, 0.0, e.L, ZBL, ZBL + ZBE, BCREAM, PLINTH)
    n = 12
    for k in range(n):
        f0, f1 = k / n, (k + 1) / n
        s0, s1 = s_a + (s_b - s_a) * f0, s_a + (s_b - s_a) * f1
        ob.quad(e.p(e.L * f0, 0.0, ZBL + ZBE), e.p(e.L * f1, 0.0, ZBL + ZBE), e.p(e.L * f1, 0.0, zfb(s1)), e.p(e.L * f0, 0.0, zfb(s0)), BCREAM)
    e.quad(ob, 0.0, e.L, 0.12, ZBL + ZBE - 0.3, ZBL + ZBE + 0.1, COPING)

# ================================================================================================ C, the cinema box
ZC = 16.5
for e in ring_edges(C_RING):
    e.quad(ob, 0.0, e.L, 0.0, ZDEEP, ZCL + 1.5, CPLINTH)
    e.quad(ob, 0.0, e.L, 0.0, ZCL + 1.5, ZCL + ZC - 0.6, CCREAM)
    e.quad(ob, 0.0, e.L, 0.08, ZCL + ZC - 0.6, ZCL + ZC + 0.3, CCREAM)
    for z in (5.5, 11.0):                      # the render's horizontal joints
        e.quad(ob, 0.0, e.L, 0.03, ZCL + z - 0.04, ZCL + z + 0.04, CPLINTH)
    brg = e.bearing()
    if 100 <= brg <= 170:                      # the SE face: one nine-pane window high up
        e.quad(gb, e.L * 0.18 - 2.2, e.L * 0.18 + 2.2, 0.05, ZCL + 9.5, ZCL + 13.0, GL_HIGH)
        for k in (1, 2):
            e.quad(ob, e.L * 0.18 - 2.2 + 4.4 * k / 3 - 0.05, e.L * 0.18 - 2.2 + 4.4 * k / 3 + 0.05, 0.07, ZCL + 9.5, ZCL + 13.0, COPING)
    if 10 <= brg <= 80:                        # the NE face: a concrete stair up to a door at 5 m
        for k in range(14):
            z = 5.0 * (k + 1) / 14
            e.box(ob, 4.0 + k * 0.6, 4.6 + k * 0.6, 0.0, 1.4, ZCL - 0.5, ZCL + z, STAIR)
        e.box(ob, 12.4, 15.0, 0.0, 1.6, ZCL + 4.8, ZCL + 5.0, STAIR, bottom=True)
        e.quad(ob, 13.0, 14.4, 0.05, ZCL + 5.0, ZCL + 7.3, SHUT)
roof(ob, C_RING, [], ZCL + ZC, ROOF_C)
e_ne = next(e for e in ring_edges(C_RING) if 10 <= e.bearing() <= 80)
cm = ((C_E[0] + C_S[0] + C_W[0] + C_N[0]) / 4, (C_E[1] + C_S[1] + C_W[1] + C_N[1]) / 4)
tt = e_ne.fr[1]
well = Edge((cm[0] - tt[0] * 16.0, cm[1] - tt[1] * 16.0), (cm[0] + tt[0] * 16.0, cm[1] + tt[1] * 16.0))
ob.quad(well.p(0.0, -3.0, ZCL + ZC + 0.03), well.p(well.L, -3.0, ZCL + ZC + 0.03), well.p(well.L, 3.0, ZCL + ZC + 0.03), well.p(0.0, 3.0, ZCL + ZC + 0.03), WELL)
for k in range(7):
    t = 2.5 + (well.L - 5.0) * k / 6
    well.box(ob, t - 1.0, t + 1.0, -1.8, 1.8, ZCL + ZC, ZCL + ZC + 1.2, PLANT)

# ================================================================================================ the towers


class Tower:
    """An entrance tower centred on its roof plate at (cx, cy) (world), its front to `facing` (degrees), on floor zf:
    u along the frontage, v out to the car park, z up."""

    def __init__(self, cx, cy, facing, zf):
        self.c = W(cx, cy)
        self.o = (math.sin(math.radians(facing)), math.cos(math.radians(facing)))
        self.x = (self.o[1], -self.o[0])
        self.zf = zf

    def P(self, u, v, z=0.0):
        c, x, o = self.c, self.x, self.o
        return (c[0] + x[0] * u + o[0] * v, c[1] + x[1] * u + o[1] * v, self.zf + z)


def tower(T):
    P = T.P

    def box(u0, u1, v0, v1, z0, z1, mat, top=True, bottom=False, b=ob):
        q = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
        faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []) + ([(3, 2, 1, 0)] if bottom else [])
        for f in faces:
            b.face([q[i] for i in f], mat)

    def front(u0, u1, v, z0, z1, mat, b=ob):
        b.quad(P(u1, v, z0), P(u0, v, z0), P(u0, v, z1), P(u1, v, z1), mat)

    # (its sides a hand outside the porch's own walls, which are 12 cm thick from 4.4)
    SIDE = 4.64
    box(-SIDE, SIDE, -1.0, 4.0, 3.0, 5.6, TBOX, bottom=True)
    front(-4.5, 4.5, 3.6, 0.0, 3.0, GL_SHOP, dgb)
    for u in (-3.0, -1.5, 0.0, 1.5, 3.0):
        box(u - 0.05, u + 0.05, 3.6, 3.7, 0.0, 3.0, COPING, top=False, b=db)
    # the porch's sides, from the glass back to the building's own wall
    for (u, sgn) in ((-SIDE, -1), (SIDE, 1)):
        vs = [v for v in (3.6 - 0.05 * k for k in range(130)) if inside(P(u, v)[:2], OUTER)]
        v0 = vs[0] if vs else 3.6
        if v0 < 3.0:
            q = [P(u, v0 - 0.1, -1.5), P(u, 3.0, -1.5), P(u, 3.0, 3.0), P(u, v0 - 0.1, 3.0)]
            ob.face(q if sgn > 0 else q[::-1], REND)
            if v0 < -1.0:                          # (its box does not reach the wall: the roof over the gap)
                box(0.2, 4.5, v0 - 0.4, -1.0, 3.0, 5.6, TBOX, bottom=True)
    for u0 in (-5.7, 4.5):
        box(u0, u0 + 1.2, 2.8, 4.0, ZDEEP - T.zf, 6.9, SLATE)
        box(u0 - 0.05, u0 + 1.25, 2.75, 4.05, 6.9, 7.1, STAIR)
    box(-2.0, 2.0, -2.0, 2.0, 5.6, 12.0, CORE)
    for (u, v) in ((-4.0, 4.0), (4.0, 4.0), (-4.0, -4.0), (4.0, -4.0)):
        z0 = 4.0 if v > 0 else ZE
        for du in (-0.35, 0.1):
            box(u + du, u + du + 0.25, v - 0.12, v + 0.12, z0, 14.4, STEEL, top=False)
    for (z0, z1, n) in ((5.7, 7.9, 5), (12.3, 13.3, 3)):
        for k in range(n):
            z = z0 + (z1 - z0) * k / max(1, n - 1)
            box(-4.8, 4.8, 4.15, 4.4, z - 0.04, z + 0.04, LOUV, bottom=True)
            box(-4.8, 4.8, -4.4, -4.15, z - 0.04, z + 0.04, LOUV, bottom=True)
            box(-4.4, -4.15, -4.8, 4.8, z - 0.04, z + 0.04, LOUV, bottom=True)
            box(4.15, 4.4, -4.8, 4.8, z - 0.04, z + 0.04, LOUV, bottom=True)
    box(-2.0, 2.0, 4.1, 4.3, 8.0, 12.0, SIGN)
    box(4.1, 4.3, -2.0, 2.0, 8.0, 12.0, SIGN)
    box(-7.0, 7.0, -7.0, 7.0, 14.4, 15.0, PLATE)
    box(-7.0, 7.0, -7.0, 7.0, 14.38, 14.4, PLATEU, top=False, bottom=True)
    for (u, v) in ((-4.0, 4.0), (4.0, 4.0), (-4.0, -4.0), (4.0, -4.0)):
        for (du, dv) in ((math.copysign(2.8, u), 0.0), (0.0, math.copysign(2.8, v))):
            beam(ob, P(u, v, 11.0), P(u + du, v + dv, 14.38), 0.14, STEEL)


T1 = Tower(5182.0, 1421.0, 305.0, ZN)
T2 = Tower(5107.0, 1319.0, 280.0, ZW)
tower(T1)
tower(T2)
# tower 2's porch, where the west wall stands before its glass: its far side and the soffit from the box to the wall
ob.quad(T2.P(-4.5, 5.2, -0.1), T2.P(-4.5, 3.5, -0.1), T2.P(-4.5, 3.5, 3.0), T2.P(-4.5, 5.2, 3.0), REND)
ob.face([T2.P(-4.5, 4.0, 3.0), T2.P(-4.5, 4.78, 3.0), T2.P(0.3, 4.66, 3.0), T2.P(0.3, 4.0, 3.0)], TBOX)
sb.quad(T2.P(-4.5, 3.4, 0.0), T2.P(0.35, 3.4, 0.0), T2.P(0.35, 4.8, 0.0), T2.P(-4.5, 4.9, 0.0), RED)

# ================================================================================================ the designed ground
# (written to blender/sites/accra-mall-ground.json at the end; the roads stage lays it into the terrain)
GROUND_BOUNDARY = [  # <ground-boundary> (generated: see the doc's "The ground")
    (21.00, 190.00), (60.50, 129.00), (66.00, 141.00), (86.00, 150.00), (95.00, 150.50), (117.50, 93.50),
    (118.50, 81.00), (116.50, 47.00), (120.50, 33.00), (127.00, 21.50), (105.18, 4.02), (90.95, -8.58),
    (49.65, -53.17), (33.43, -69.28), (19.76, -84.47), (8.55, -94.24), (-19.01, -108.26), (-39.31, -116.34),
    (-51.97, -118.41), (-64.02, -118.97), (-90.65, -115.51), (-111.34, -111.58), (-133.63, -106.63),
    (-152.41, -101.00), (-159.00, -101.00), (-172.00, -88.00), (-180.00, -72.00), (-175.50, -62.00),
    (-152.50, -29.00), (-117.80, 23.40), (-87.80, 70.60), (-53.60, 119.80), (-15.60, 170.60), (13.00, 187.60),
]  # </ground-boundary>
GROUND_POINTS = [  # <ground-points>
    (-99.64, -92.12, -4.73), (-93.97, -93.37, -4.73), (-88.31, -94.63, -4.73), (-82.65, -95.88, -4.73),
    (-76.99, -97.13, -4.73), (-71.33, -98.39, -4.73), (-65.67, -99.64, -4.73), (-60.00, -100.90, -4.73),
    (-54.34, -102.15, -4.73), (-48.68, -103.40, -4.73), (-43.02, -104.66, -4.73), (-37.36, -105.91, -4.73),
    (-31.70, -107.17, -4.73), (-26.04, -108.42, -4.73), (-98.34, -86.26, -4.73), (-92.68, -87.52, -4.73),
    (-87.01, -88.77, -4.73), (-81.35, -90.02, -4.73), (-75.69, -91.28, -4.73), (-70.03, -92.53, -4.73),
    (-64.37, -93.78, -4.73), (-58.71, -95.04, -4.73), (-53.05, -96.29, -4.73), (-47.38, -97.55, -4.73),
    (-41.72, -98.80, -4.73), (-36.06, -100.05, -4.73), (-30.40, -101.31, -4.73), (-24.74, -102.56, -4.73),
    (-101.71, -101.49, -4.82), (-96.05, -102.75, -4.82), (-90.39, -104.00, -4.82), (-84.73, -105.25, -4.82),
    (-79.06, -106.51, -4.82), (-73.40, -107.76, -4.82), (-67.74, -109.02, -4.82), (-62.08, -110.27, -4.82),
    (-56.42, -111.52, -4.82), (-50.76, -112.78, -4.82), (-45.10, -114.03, -4.82), (-39.43, -115.28, -4.82),
    (-33.77, -116.54, -4.82), (-28.11, -117.79, -4.82), (-117.00, -100.50, -4.92), (-111.69, -101.61, -4.92),
    (-106.38, -102.72, -4.92), (-101.06, -103.84, -4.92), (-95.75, -104.95, -4.92), (-90.44, -106.06, -4.91),
    (-85.12, -107.18, -4.91), (-79.81, -108.29, -4.91), (-74.50, -109.40, -4.91), (-70.00, -111.43, -4.91),
    (-65.50, -113.47, -4.91), (-61.00, -115.50, -4.91), (-55.50, -114.42, -4.91), (-50.00, -113.33, -4.90),
    (-44.50, -112.25, -4.90), (-39.00, -111.17, -4.90), (-33.50, -110.08, -4.90), (-28.00, -109.00, -4.90),
    (-123.18, -83.29, -4.35), (-121.83, -77.84, -4.25), (-120.48, -72.39, -4.16), (-119.13, -66.94, -4.06),
    (-117.78, -61.49, -3.97), (-116.43, -56.04, -3.88), (-115.08, -50.59, -3.78), (-113.73, -45.14, -3.68),
    (-112.38, -39.69, -3.59), (-111.03, -34.24, -3.50), (-109.68, -28.79, -3.40), (-116.38, -84.97, -4.35),
    (-115.03, -79.52, -4.25), (-113.68, -74.07, -4.16), (-112.33, -68.62, -4.06), (-110.98, -63.17, -3.97),
    (-109.63, -57.72, -3.88), (-108.28, -52.27, -3.78), (-106.93, -46.82, -3.68), (-105.58, -41.37, -3.59),
    (-104.23, -35.92, -3.50), (-102.88, -30.47, -3.40), (-23.50, -104.00, -3.90), (-22.38, -98.88, -3.81),
    (-21.25, -93.75, -3.72), (-20.12, -88.62, -3.64), (-19.00, -83.50, -3.55), (-14.17, -84.50, -3.47),
    (-9.33, -85.50, -3.38), (-4.50, -86.50, -3.30), (-28.38, -102.93, -3.90), (-27.27, -97.86, -3.83),
    (-26.16, -92.80, -3.76), (-25.05, -87.73, -3.70), (-23.94, -82.67, -3.63), (-22.82, -77.60, -3.56),
    (-17.99, -78.60, -3.49), (-13.16, -79.60, -3.43), (-8.32, -80.60, -3.36), (-3.49, -81.60, -3.30),
    (-113.60, -39.80, -3.35), (-113.45, -36.10, -3.29), (-113.30, -32.40, -3.24), (-111.50, -29.10, -3.18),
    (-109.70, -25.80, -3.13), (-105.10, -24.35, -3.06), (-100.50, -22.90, -2.98), (-95.00, -22.10, -2.90),
    (-107.60, -40.04, -3.35), (-107.48, -37.04, -3.29), (-107.36, -34.04, -3.22), (-105.59, -30.80, -3.15),
    (-102.37, -29.78, -3.08), (-99.16, -28.77, -3.01), (-94.14, -28.04, -2.90), (-92.60, -23.90, -2.45),
    (-91.00, -21.20, -2.35), (-85.30, -19.60, -2.15), (-89.16, -25.94, -2.45), (-88.38, -24.62, -2.37),
    (-84.22, -23.45, -2.15), (-85.00, -20.00, -2.11), (-85.00, -16.15, -2.10), (-85.00, -12.30, -2.10),
    (-80.65, -10.60, -2.09), (-76.30, -8.90, -2.08), (-73.00, -5.30, -2.08), (-68.50, -2.60, -2.07),
    (-81.00, -20.00, -2.11), (-81.00, -15.03, -2.10), (-77.49, -13.66, -2.09), (-73.98, -12.29, -2.09),
    (-70.44, -8.43, -2.08), (-66.44, -6.03, -2.07), (-64.60, -6.90, -2.15), (-63.70, -2.83, -2.03),
    (-62.80, 1.23, -1.90), (-61.90, 5.30, -1.78), (-59.73, 8.97, -1.65), (-57.57, 12.63, -1.53),
    (-55.40, 16.30, -1.40), (-60.69, -7.76, -2.15), (-59.41, -1.98, -1.96), (-58.13, 3.81, -1.78),
    (-56.07, 7.30, -1.65), (-54.01, 10.78, -1.53), (-51.96, 14.27, -1.40), (-53.22, 14.69, -1.45),
    (-50.63, 19.28, -0.95), (-48.03, 23.87, -0.45), (-45.44, 28.46, 0.05), (-48.87, 12.23, -1.45),
    (-46.27, 16.82, -0.95), (-43.68, 21.41, -0.45), (-41.09, 26.00, 0.05), (-49.42, 31.83, 0.08),
    (-46.16, 36.02, 0.09), (-42.89, 40.20, 0.11), (-39.62, 44.39, 0.12), (-45.48, 28.75, 0.08),
    (-42.21, 32.94, 0.09), (-38.95, 37.13, 0.11), (-35.68, 41.31, 0.12), (-35.55, 41.16, 0.15),
    (-32.34, 45.50, 0.33), (-29.13, 49.83, 0.50), (-31.53, 38.19, 0.15), (-28.32, 42.52, 0.33),
    (-25.11, 46.86, 0.50), (-26.30, 52.00, 0.52), (-23.53, 56.53, 0.55), (-20.77, 61.07, 0.58),
    (-18.00, 65.60, 0.61), (-14.50, 67.93, 0.63), (-11.00, 70.27, 0.65), (-7.50, 72.60, 0.67), (-11.50, 75.00, 0.70),
    (-22.03, 49.40, 0.52), (-19.46, 53.61, 0.54), (-16.88, 57.83, 0.56), (-14.31, 62.05, 0.58),
    (-10.27, 64.74, 0.60), (-6.23, 67.44, 0.61), (-2.19, 70.13, 0.63), (1.85, 72.82, 0.65), (-1.74, 74.98, 0.67),
    (-5.34, 77.13, 0.68), (-8.93, 79.29, 0.70), (7.60, 92.24, 0.87), (2.53, 94.15, 0.87), (-2.71, 93.37, 0.87),
    (-6.73, 90.08, 0.87), (-8.44, 85.19, 0.87), (-7.39, 79.99, 0.87), (-3.86, 75.88, 0.87), (-0.18, 85.49, 0.87),
    (-0.59, 85.78, 0.87), (5.00, 93.50, 0.88), (8.30, 95.45, 1.00), (11.60, 97.40, 1.12), (13.00, 101.20, 1.25),
    (7.03, 90.06, 0.88), (10.95, 92.37, 1.00), (14.86, 94.68, 1.11), (16.75, 99.82, 1.25), (-9.35, 72.39, 0.88),
    (-13.00, 76.77, 0.89), (-16.64, 81.15, 0.89), (-15.25, 85.47, 0.90), (-13.86, 89.78, 0.91),
    (-12.46, 94.10, 0.91), (-8.89, 96.88, 0.92), (-5.31, 99.67, 0.92), (-1.73, 102.45, 0.93), (2.82, 101.10, 0.93),
    (7.36, 99.75, 0.94), (-22.95, 84.35, 0.98), (-21.37, 88.94, 1.00), (-19.78, 93.53, 1.02), (-18.20, 98.11, 1.04),
    (-14.43, 101.17, 1.06), (-10.66, 104.23, 1.08), (-6.89, 107.29, 1.10), (51.12, 127.38, 1.25),
    (46.26, 124.27, 1.25), (41.40, 121.15, 1.25), (36.53, 118.04, 1.25), (31.67, 114.93, 1.25),
    (26.81, 111.82, 1.25), (21.95, 108.70, 1.25), (17.08, 105.59, 1.25), (12.22, 102.48, 1.25),
    (54.36, 122.33, 1.25), (49.49, 119.21, 1.25), (44.63, 116.10, 1.25), (39.77, 112.99, 1.25),
    (34.91, 109.88, 1.25), (30.04, 106.76, 1.25), (25.18, 103.65, 1.25), (20.32, 100.54, 1.25), (15.46, 97.43, 1.25),
    (119.88, 26.28, 1.28), (116.67, 31.29, 1.28), (113.46, 36.29, 1.28), (110.25, 41.30, 1.28),
    (107.04, 46.30, 1.27), (103.83, 51.31, 1.27), (100.62, 56.31, 1.27), (97.41, 61.32, 1.27), (94.20, 66.32, 1.27),
    (90.99, 71.33, 1.27), (87.78, 76.33, 1.26), (84.57, 81.34, 1.26), (81.36, 86.34, 1.26), (78.15, 91.35, 1.26),
    (74.94, 96.35, 1.26), (71.73, 101.36, 1.26), (68.52, 106.36, 1.26), (65.31, 111.37, 1.25), (62.10, 116.37, 1.25),
    (58.89, 121.38, 1.25), (55.68, 126.38, 1.25), (114.83, 23.04, 1.28), (111.62, 28.05, 1.28),
    (108.41, 33.05, 1.28), (105.20, 38.06, 1.28), (101.99, 43.06, 1.27), (98.78, 48.07, 1.27), (95.57, 53.07, 1.27),
    (92.36, 58.08, 1.27), (89.15, 63.08, 1.27), (85.94, 68.09, 1.27), (82.73, 73.09, 1.26), (79.52, 78.10, 1.26),
    (76.31, 83.10, 1.26), (73.10, 88.11, 1.26), (69.89, 93.11, 1.26), (66.68, 98.12, 1.26), (63.47, 103.12, 1.26),
    (60.26, 108.13, 1.25), (57.05, 113.13, 1.25), (53.84, 118.14, 1.25), (50.63, 123.14, 1.25), (78.52, -0.91, 1.25),
    (83.39, 2.21, 1.26), (88.25, 5.32, 1.26), (93.11, 8.43, 1.27), (97.97, 11.54, 1.27), (102.84, 14.66, 1.28),
    (107.70, 17.77, 1.29), (112.56, 20.88, 1.29), (117.42, 23.99, 1.30), (75.83, 3.31, 1.25), (80.69, 6.42, 1.26),
    (85.55, 9.53, 1.26), (90.42, 12.64, 1.27), (95.28, 15.76, 1.27), (100.14, 18.87, 1.28), (105.00, 21.98, 1.29),
    (109.87, 25.09, 1.29), (114.73, 28.21, 1.30), (126.36, 30.44, 1.38), (123.15, 35.44, 1.38),
    (119.94, 40.45, 1.38), (116.73, 45.45, 1.38), (113.52, 50.46, 1.37), (110.31, 55.46, 1.37),
    (107.10, 60.47, 1.37), (103.89, 65.47, 1.37), (100.68, 70.48, 1.37), (97.47, 75.48, 1.37), (94.26, 80.49, 1.36),
    (91.05, 85.49, 1.36), (87.84, 90.50, 1.36), (84.63, 95.50, 1.36), (81.42, 100.51, 1.36), (78.21, 105.51, 1.36),
    (75.00, 110.52, 1.36), (71.79, 115.52, 1.35), (68.58, 120.53, 1.35), (65.37, 125.53, 1.35),
    (62.16, 130.54, 1.35), (83.05, -7.98, 1.28), (87.91, -4.87, 1.29), (92.78, -1.76, 1.30), (97.64, 1.36, 1.31),
    (102.50, 4.47, 1.31), (107.36, 7.58, 1.32), (112.23, 10.69, 1.33), (117.09, 13.81, 1.34), (121.95, 16.92, 1.35),
    (47.00, -16.00, 1.30), (50.79, -11.50, 1.29), (54.57, -7.00, 1.28), (58.36, -2.50, 1.27), (62.14, 2.00, 1.26),
    (65.93, 6.50, 1.25), (69.71, 11.00, 1.25), (73.50, 15.50, 1.24), (78.75, 18.38, 1.23), (84.00, 21.25, 1.22),
    (89.25, 24.12, 1.21), (94.50, 27.00, 1.20), (43.94, -13.42, 1.30), (47.79, -8.84, 1.29), (51.65, -4.26, 1.28),
    (55.50, 0.32, 1.27), (59.36, 4.90, 1.26), (63.21, 9.48, 1.26), (67.07, 14.07, 1.25), (70.92, 18.65, 1.24),
    (75.25, 21.02, 1.23), (79.58, 23.39, 1.22), (83.92, 25.76, 1.21), (88.25, 28.14, 1.21), (92.58, 30.51, 1.20),
    (-137.00, -98.00, -4.56), (-123.00, -98.00, -4.66), (-11.00, -98.00, -3.41), (-158.00, -84.00, -3.95),
    (-144.00, -84.00, -4.01), (-130.00, -84.00, -4.26), (10.00, -84.00, -2.49), (-165.00, -70.00, -3.46),
    (-151.00, -70.00, -3.41), (-137.00, -70.00, -3.68), (17.00, -70.00, -1.40), (-158.00, -56.00, -3.00),
    (-144.00, -56.00, -3.10), (-130.00, -56.00, -3.45), (38.00, -56.00, 0.60), (-151.00, -42.00, -2.69),
    (-137.00, -42.00, -2.84), (-123.00, -42.00, -3.18), (-144.00, -28.00, -2.32), (-130.00, -28.00, -2.39),
    (66.00, -28.00, 1.18), (-123.00, -14.00, -1.71), (-109.00, -14.00, -1.76), (-95.00, -14.00, -1.89),
    (59.00, -14.00, 1.46), (73.00, -14.00, 1.28), (-116.00, 0.00, -0.94), (-102.00, 0.00, -0.94),
    (-88.00, 0.00, -1.17), (-74.00, 0.00, -1.57), (-109.00, 14.00, -0.31), (-95.00, 14.00, -0.47),
    (-81.00, 14.00, -0.80), (-67.00, 14.00, -1.06), (-102.00, 28.00, 0.02), (-88.00, 28.00, -0.24),
    (-74.00, 28.00, -0.39), (-60.00, 28.00, -0.42), (-95.00, 42.00, 0.24), (-81.00, 42.00, 0.12),
    (-67.00, 42.00, 0.12), (-53.00, 42.00, 0.15), (-88.00, 56.00, 0.53), (-74.00, 56.00, 0.54),
    (-60.00, 56.00, 0.55), (-46.00, 56.00, 0.54), (-32.00, 56.00, 0.50), (-81.00, 70.00, 0.89),
    (-67.00, 70.00, 0.93), (-53.00, 70.00, 0.88), (-39.00, 70.00, 0.78), (-25.00, 70.00, 0.67),
    (-60.00, 84.00, 1.22), (-46.00, 84.00, 1.08), (-32.00, 84.00, 0.96), (108.00, 84.00, 2.55),
    (-53.00, 98.00, 1.51), (-39.00, 98.00, 1.35), (-25.00, 98.00, 1.21), (101.00, 98.00, 2.66),
    (-46.00, 112.00, 1.85), (-32.00, 112.00, 1.66), (-18.00, 112.00, 1.51), (-4.00, 112.00, 1.42),
    (10.00, 112.00, 1.37), (80.00, 112.00, 2.05), (94.00, 112.00, 2.76), (-39.00, 126.00, 2.22),
    (-25.00, 126.00, 2.05), (-11.00, 126.00, 1.95), (3.00, 126.00, 1.91), (17.00, 126.00, 1.76),
    (31.00, 126.00, 1.51), (73.00, 126.00, 2.22), (87.00, 126.00, 2.88), (-32.00, 140.00, 2.76),
    (-18.00, 140.00, 2.65), (-4.00, 140.00, 2.62), (10.00, 140.00, 2.49), (24.00, 140.00, 2.20),
    (38.00, 140.00, 2.07), (80.00, 140.00, 3.09), (-11.00, 154.00, 3.53), (3.00, 154.00, 3.59),
    (17.00, 154.00, 3.34), (31.00, 154.00, 3.00), (-4.00, 168.00, 4.27), (10.00, 168.00, 4.56),
    (24.00, 168.00, 4.66), (17.00, 182.00, 5.20), (21.00, 190.00, 5.52), (26.64, 181.29, 5.57),
    (32.29, 172.57, 5.44), (37.93, 163.86, 5.19), (43.57, 155.14, 4.90), (49.21, 146.43, 4.63),
    (54.86, 137.71, 4.34), (60.50, 129.00, 4.08), (63.25, 135.00, 4.55), (66.00, 141.00, 4.97),
    (76.00, 145.50, 5.55), (86.00, 150.00, 6.03), (95.00, 150.50, 6.34), (98.75, 141.00, 6.30),
    (102.50, 131.50, 6.24), (106.25, 122.00, 6.18), (110.00, 112.50, 6.12), (113.75, 103.00, 6.03),
    (117.50, 93.50, 5.92), (118.00, 87.25, 5.75), (118.50, 81.00, 5.58), (117.83, 69.67, 5.19),
    (117.17, 58.33, 4.77), (116.50, 47.00, 4.31), (118.50, 40.00, 4.14), (120.50, 33.00, 3.95),
    (123.75, 27.25, 3.90), (127.00, 21.50, 3.88), (119.73, 15.67, 3.28), (112.45, 9.85, 2.80), (105.18, 4.02, 2.43),
    (98.07, -2.28, 2.21), (90.95, -8.58, 2.05), (84.07, -16.01, 1.92), (77.18, -23.44, 1.93), (70.30, -30.88, 1.99),
    (63.42, -38.31, 2.00), (56.53, -45.74, 1.75), (49.65, -53.17, 1.20), (41.54, -61.23, 0.53),
    (33.43, -69.28, -0.12), (26.59, -76.88, -0.74), (19.76, -84.47, -1.41), (14.16, -89.36, -1.79),
    (8.55, -94.24, -2.10), (-0.64, -98.92, -2.32), (-9.82, -103.59, -2.67), (-19.01, -108.26, -3.29),
    (-29.16, -112.30, -4.00), (-39.31, -116.34, -4.48), (-45.64, -117.38, -4.69), (-51.97, -118.41, -4.88),
    (-57.99, -118.69, -5.04), (-64.02, -118.97, -5.17), (-72.90, -117.82, -5.29), (-81.78, -116.67, -5.30),
    (-90.65, -115.51, -5.25), (-101.00, -113.55, -5.22), (-111.34, -111.58, -5.25), (-122.48, -109.11, -5.29),
    (-133.63, -106.63, -5.28), (-143.02, -103.82, -5.20), (-152.41, -101.00, -5.05), (-159.00, -101.00, -5.01),
    (-165.50, -94.50, -4.67), (-172.00, -88.00, -4.31), (-176.00, -80.00, -3.90), (-180.00, -72.00, -3.57),
    (-175.50, -62.00, -3.24), (-169.75, -53.75, -3.02), (-164.00, -45.50, -2.79), (-158.25, -37.25, -2.52),
    (-152.50, -29.00, -2.20), (-146.72, -20.27, -1.80), (-140.93, -11.53, -1.33), (-135.15, -2.80, -0.85),
    (-129.37, 5.93, -0.42), (-123.58, 14.67, -0.07), (-117.80, 23.40, 0.18), (-111.80, 32.84, 0.34),
    (-105.80, 42.28, 0.40), (-99.80, 51.72, 0.47), (-93.80, 61.16, 0.62), (-87.80, 70.60, 0.86),
    (-80.96, 80.44, 1.18), (-74.12, 90.28, 1.53), (-67.28, 100.12, 1.91), (-60.44, 109.96, 2.24),
    (-53.60, 119.80, 2.49), (-47.27, 128.27, 2.68), (-40.93, 136.73, 2.90), (-34.60, 145.20, 3.15),
    (-28.27, 153.67, 3.42), (-21.93, 162.13, 3.75), (-15.60, 170.60, 4.14), (-6.07, 176.27, 4.52),
    (3.47, 181.93, 4.90), (13.00, 187.60, 5.25),
]  # </ground-points>
GROUND_PADS = [{"poly": [(-14.0, -16.0), (14.0, -16.0), (16.0, 8.0), (2.0, 14.0), (-14.0, 8.0)], "z": 0.0}]
FEATHER = 8.0


class Tin:
    """The design's spot heights and pads' corners, linear on their Delaunay triangles (as grounds.py makes the terrain,
    before its 7.8 m mesh): where the model's hedges and kerbs stand."""

    def __init__(self, pts):
        vs = [Vector((p[0], p[1])) for p in pts]
        out = delaunay_2d_cdt(vs, [], [], 0, 1e-6)
        self.v, self.f, orig = out[0], out[2], out[3]
        self.z = [pts[o[0]][2] if o else 0.0 for o in orig]
        self.cell = {}
        for k, f in enumerate(self.f):
            xs, ys = [self.v[i].x for i in f], [self.v[i].y for i in f]
            for gx in range(int(math.floor(min(xs) / 10)), int(math.floor(max(xs) / 10)) + 1):
                for gy in range(int(math.floor(min(ys) / 10)), int(math.floor(max(ys) / 10)) + 1):
                    self.cell.setdefault((gx, gy), []).append(k)

    def __call__(self, x, y, default=None):
        for k in self.cell.get((int(math.floor(x / 10)), int(math.floor(y / 10))), []):
            a, b, c = (self.v[i] for i in self.f[k])
            d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
            if abs(d) < 1e-12:
                continue
            l1 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d
            l2 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d
            l3 = 1 - l1 - l2
            if min(l1, l2, l3) >= -1e-6:
                i, j, k_ = self.f[k]
                return l1 * self.z[i] + l2 * self.z[j] + l3 * self.z[k_]
        return default


_gp = [tuple(p) for p in GROUND_POINTS] + [(x, y, pd["z"]) for pd in GROUND_PADS for (x, y) in pd["poly"]]
TIN = Tin(_gp) if len(_gp) >= 3 else (lambda x, y, default=None: default)


def gz(x, y):
    v = TIN(x, y)
    return 0.0 if v is None else v


# ================================================================================================ the entrances
def slab(poly, ztop, zbot, top, side, against=(), b=sb, coping=None, skip=None):
    """A level slab (a forecourt, a terrace) over a ring: its top, and its sides down to zbot except where they stand
    against the building (`against`: rings) or `skip(midpoint)` says another wall stands there."""
    ring = A.ccw(list(poly))
    for t in tess(ring):
        b.face([(p[0], p[1], ztop) for p in t], top)
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        if any(near_ring(m, r, 0.35) and not inside(m, r) for r in against) or math.dist(a, c) < 0.05 or (skip and skip(m)):
            continue
        b.quad((a[0], a[1], zbot), (c[0], c[1], zbot), (c[0], c[1], ztop), (a[0], a[1], ztop), side)
        if coping is not None:
            e = Edge(a, c)
            e.box(b, 0.0, e.L, -0.05, 0.12, ztop, ztop + 0.06, coping)


def steps(p, out, width, n, rise, tread, ztop, mat=STAIR, rails=(), b=sb):
    """A straight flight down from ztop at p (the top nosing's middle), going `out` (a unit vector). n risers of about
    `rise`; n None: as many as reach the designed ground at the flight's foot (risers 0.14 to 0.18 m)."""
    side = (-out[1], out[0])
    if n is None:
        n = 3
        for _ in range(3):
            foot = (p[0] + out[0] * n * tread, p[1] + out[1] * n * tread)
            drop = ztop - (gz(*foot) + PAVE_Z)
            n = max(1, round(drop / rise))
        rise = drop / n
        STAIRS.append((round(p[0], 1), round(p[1], 1), n, round(rise, 3)))
    for k in range(n):
        d0, d1 = k * tread, (k + 1) * tread
        z = ztop - (k + 1) * rise
        q = [(p[0] + out[0] * d0 + side[0] * s, p[1] + out[1] * d0 + side[1] * s) for s in (-width / 2, width / 2)]
        r = [(p[0] + out[0] * d1 + side[0] * s, p[1] + out[1] * d1 + side[1] * s) for s in (-width / 2, width / 2)]
        poly = [q[0], q[1], r[1], r[0]]
        slab(poly, z + rise, z - 0.6, mat, mat, b=b)
    for s in rails:                            # a handrail down the flight at side offset s
        a = (p[0] + side[0] * s - out[0] * 0.3, p[1] + side[1] * s - out[1] * 0.3, ztop + 0.9)
        c = (p[0] + out[0] * n * tread + side[0] * s, p[1] + out[1] * n * tread + side[1] * s, ztop - n * rise + 0.9)
        beam(b, a, c, 0.05, RAIL)
        for f in (0.0, 0.5, 1.0):
            q = (a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, a[2] + (c[2] - a[2]) * f)
            beam(b, (q[0], q[1], q[2] - 0.9 - (0.05 if f else 0.0)), q, 0.05, RAIL)


STAIRS = []                            # (x, y, risers, rise): the flights sized to the ground
BOLLARDS = []                          # (x, y, z): the black-and-yellow bollards, instanced below
PALMS = []                             # (x, y, scale): the fan palms (the game's vegetation), in round planters
POLES = []                             # (x, y): light poles with CCTV and light boxes
HEDGES = []                            # for A.write_hedges
PAVE_CUT = []                          # convex polygons the car parks' grey paving stops at (besides the aisles)
BAY_CUT = []                           # convex or not: no bay lines in these (forecourts, steps, islands)


def arc_pts(c, r, a0, a1, n):
    return [(c[0] + r * math.cos(a0 + (a1 - a0) * k / n), c[1] + r * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]


# ---- tower 1's forecourt: red herringbone pavers a kerb over the car park, its front an arc of bollards
FC1 = [T1.P(u, v)[:2] for (u, v) in [(-9.6, -0.8), (8.2, -0.8)]] + \
      [T1.P((8.2 if a < math.pi / 2 else 9.6) * math.cos(a), 1.0 + 10.5 * math.sin(a))[:2] for a in [math.radians(x) for x in range(0, 181, 15)]]
slab(FC1, ZN + 0.02, ZN - 0.7, RED, KERB, against=[OUTER])
BAY_CUT.append(FC1)
for k in range(13):
    a = math.radians(14 + 152 * k / 12)
    BOLLARDS.append((*T1.P(8.8 * math.cos(a), 1.0 + 9.7 * math.sin(a))[:2], ZN + 0.02))

# ---- the west wing's apron at tower 2's floor: the forecourt, Woodin's walkway, Jet's terrace round to A1's west face
TE = [(-111.2, -39.4), (-111.6, -33.0), (-108.5, -27.4), (-100.0, -24.7), (-90.0, -23.2), (-85.0, -21.5)]


def near_line(m, pl, tol):
    for a, c in zip(pl, pl[1:]):
        dx, dy = c[0] - a[0], c[1] - a[1]
        t = max(0.0, min(1.0, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        if math.dist(m, (a[0] + dx * t, a[1] + dy * t)) < tol:
            return True
    return False


APRON_W = [(-64.13, -7.1), (-66.51, -6.47), (-69.62, -19.02), (-76.45, -17.69), (-80.02, -35.69), (-105.58, -29.79), (-107.9, -39.0),
           (-111.2, -39.4), (-111.6, -33.0), (-108.5, -27.4), (-100.0, -24.7), (-90.0, -23.2), (-85.0, -21.5),
           (-84.5, -12.0), (-76.0, -8.6), (-72.8, -5.0), (-68.3, -3.2)]
_jet_ring = [A_N2, A1_NW, (-107.9, -39.0)]
slab(APRON_W, ZW + 0.02, ZW - 1.8, RED, KERB, against=[OUTER, A1_RING], skip=lambda m: near_line(m, TE, 0.2))
BAY_CUT.append(APRON_W)
# the terrace's edge: stacked stone with a coping where it stands over the car park (west of the forecourt)
for a, c in zip(TE, TE[1:]):
    e = Edge(a, c)
    e.quad(sb, 0.0, e.L, 0.01, ZDEEP + 3.0, ZW + 0.02, SLATE)
    e.box(sb, -0.05, e.L + 0.05, -0.05, 0.14, ZW + 0.02, ZW + 0.1, CAPST)
# the lower planter in front of Jet (its two tiers, Kobina's 48 and 49): a stone wall 1.8 m out, ixora and green hedge
TL = offset_pl(TE[:4] + [(-95.0, -23.9)], 1.8)
for a, c in zip(TL, TL[1:]):
    e = Edge(a, c)
    e.quad(sb, 0.0, e.L, 0.0, ZDEEP + 3.0, ZW - 0.75, SLATE)
    e.box(sb, -0.05, e.L + 0.05, -0.05, 0.16, ZW - 0.75, ZW - 0.67, CAPST)
for (a, c) in ((TL[0], TE[0]), (TL[-1], TE[-2])):
    sb.quad((a[0], a[1], ZDEEP + 3.0), (c[0], c[1], ZDEEP + 3.0), (c[0], c[1], ZW - 0.7), (a[0], a[1], ZW - 0.7), SLATE)
_soil = TL + TE[:4][::-1]
for t in tess(A.ccw(_soil)):
    sb.face([(p[0], p[1], ZW - 0.9) for p in t], A.op("concrete", "#4b3a2e", rough=0.95))
_th = offset_pl(TE[:4], 0.9)
HEDGES.append((_th[:3], 0.75, 1.1, 2, 1, 0.8, 0.45, "terrace"))         # ixora, red-flowered, and the green hedge
HEDGES.append((_th[2:], 0.75, 1.1, 2, 1, 0.8, 0.45, "terrace"))
# the steps at the terrace's east end (to the aisle in front, OSM 1337970092) and west end (OSM 1337970091), handrails
steps((-92.6, -23.6), (0.0, 1.0), 3.0, None, 0.16, 0.32, ZW + 0.02, rails=(-1.4,))
steps((-111.6, -40.2), (-0.62, -0.78), 2.6, None, 0.16, 0.3, ZW + 0.02, rails=(-1.2, 1.2))
BAY_CUT += [[(-95.0, -24.0), (-90.0, -24.0), (-90.0, -21.0), (-95.0, -21.0)]]
# the curved stone planter at the forecourt's south corner (Kobina's 47), green hedge in it
_pc = (-86.4, -22.6)
_pl = arc_pts(_pc, 2.6, math.radians(200), math.radians(320), 6)
for a, c in zip(_pl, _pl[1:]):
    e = Edge(a, c)
    e.box(sb, 0.0, e.L, -0.2, 0.2, ZW - 0.5, ZW + 0.55, SLATE)
    e.box(sb, -0.02, e.L + 0.02, -0.25, 0.25, ZW + 0.55, ZW + 0.63, CAPST)
HEDGES.append((arc_pts(_pc, 1.7, math.radians(205), math.radians(315), 4), 0.6, 1.1, 4, 1, 0.7, 0.0, "fcplanter"))
for k in range(7):                             # the forecourt's bollards
    BOLLARDS.append((-83.8, -20.0 + k * 1.45, ZW + 0.02))
for k in range(4):
    BOLLARDS.append((-82.0 + k * 2.6, -10.3 + k * 1.3, ZW + 0.02))

# the raised planter along the shop south of tower 2 (Kobina's 47: stacked stone, a coping, a green hedge)
_cw = Edge((-76.45, -17.69), (-80.02, -35.69))
_cw.box(sb, 9.0, 17.6, 0.0, 1.4, ZW, ZW + 0.55, SLATE)
_cw.box(sb, 8.95, 17.65, -0.03, 1.43, ZW + 0.55, ZW + 0.62, CAPST)
HEDGES.append(([_cw.p(9.4, 0.7, 0)[:2], _cw.p(17.2, 0.7, 0)[:2]], 0.6, 1.0, 1, 0, 0.85, 0.0, "cwplanter"))

# ---- First National's unit (floor M): its walkway a few steps over the car park, a raised planter
APRON_M = [(-60.71, -7.87), (-58.27, 3.42), (-52.0, 14.0), (-55.03, 15.75), (-61.56, 4.69), (-64.13, -7.13)]
slab(APRON_M, ZM + 0.02, ZW - 0.6, RED, SLATE, against=[OUTER])
BAY_CUT.append(APRON_M)
steps((-58.9, 9.9), (-0.866, 0.5), 3.0, None, 0.15, 0.32, ZM + 0.02, rails=(1.3,))
_pm = [(-61.2, 5.3), (-63.4, -5.6)]
for a, c in zip(_pm, _pm[1:]):
    e = Edge(c, a)
    e.box(sb, 0.0, e.L, -1.0, 0.0, ZM, ZM + 0.55, SLATE)
    e.box(sb, -0.03, e.L + 0.03, -1.03, 0.03, ZM + 0.55, ZM + 0.62, CAPST)
HEDGES.append((offset_pl(_pm, 0.5), 0.55, 0.8, 1, 0, 0.9, 0.0, "fnplanter"))

# ---- the louvred entrance (Kobina's 44, 48 to 50): a glass box with a curved roof canopy between three stacked-stone
# piers, a flat canopy over its doors, six steps the box's width down to the car park, handrails; white louvred screens
# on frames either side, over a stacked-stone plinth
F5 = Edge((-34.42, 40.33), (-44.22, 27.77))     # (d out to the car park)
ZLB = ZN - 0.9                                  # the car park at the steps' foot
for (t0, t1) in ((-2.0, 18.0),):                 # the landing, its plinth
    F5.box(sb, t0, t1, 0.0, 3.4, ZDEEP + 4.0, ZN + 0.02, SLATE)
    sb.quad(F5.p(t0, 0.0, ZN + 0.025), F5.p(t1, 0.0, ZN + 0.025), F5.p(t1, 3.4, ZN + 0.025), F5.p(t0, 3.4, ZN + 0.025), RED)
_mid = F5.p(F5.L / 2, 3.4, 0)[:2]
steps(_mid, F5.fr[2], 13.0, None, 0.15, 0.32, ZN + 0.02, rails=(-6.0, 0.0, 6.0))
BAY_CUT.append([F5.p(-2.5, 0.0, 0)[:2], F5.p(18.5, 0.0, 0)[:2], F5.p(18.5, 6.0, 0)[:2], F5.p(-2.5, 6.0, 0)[:2]])
for (t0, t1) in ((1.45, 2.55), (7.4, 8.5), (13.35, 14.45)):      # the piers
    F5.box(ob, t0, t1, 2.3, 3.4, ZN, ZN + 6.6, SLATE)
    F5.box(ob, t0 - 0.05, t1 + 0.05, 2.25, 3.45, ZN + 6.6, ZN + 6.75, CAPST)
for (t0, t1) in ((2.55, 7.4), (8.5, 13.35)):                     # the doors, the flat canopies over them
    F5.quad(dgb, t0, t1, 0.05, ZN + 0.02, ZN + 3.4, GL_SHOP)
    F5.box(ob, t0, t1, 0.0, 3.3, ZN + 3.4, ZN + 3.75, FASCIA, bottom=True)
    sb.quad(F5.p(t0, 3.3, ZN + 3.39), F5.p(t1, 3.3, ZN + 3.39), F5.p(t1, 0.0, ZN + 3.39), F5.p(t0, 0.0, ZN + 3.39), SOFFIT)
F5.quad(gb, 0.8, 15.1, 1.2, ZN + 3.75, ZN + 8.3, GL_CLER)          # the box's glazed upper storey
for t in (0.8, 15.1):
    F5.box(ob, t - 0.06, t + 0.06, 0.0, 1.25, ZN + 3.75, ZN + 8.3, FASCIA)
for k in range(1, 6):
    t = 0.8 + 14.3 * k / 6
    F5.box(ob, t - 0.04, t + 0.04, 1.15, 1.25, ZN + 3.75, ZN + 8.3, FASCIA, top=False)
for (t0, t1) in ((0.8, 15.1),):
    F5.box(ob, t0, t1, -0.5, 1.2, ZN + 3.75, ZN + 3.85, FASCIA, top=False)
# the curved roof canopy: its top an arch across the box's width, overhanging the front by 2 m
NC = 10
zarc = lambda s: ZN + 8.45 + 1.15 * 4 * s * (1 - s)
for k in range(NC):
    s0, s1 = k / NC, (k + 1) / NC
    t0, t1 = -0.6 + 17.1 * s0, -0.6 + 17.1 * s1
    ob.quad(F5.p(t0, -3.0, zarc(s0)), F5.p(t1, -3.0, zarc(s1)), F5.p(t1, 3.2, zarc(s1)), F5.p(t0, 3.2, zarc(s0)), FASCIA)
    sb.quad(F5.p(t0, 3.2, zarc(s0) - 0.03), F5.p(t1, 3.2, zarc(s1) - 0.03), F5.p(t1, -0.5, zarc(s1) - 0.03), F5.p(t0, -0.5, zarc(s0) - 0.03), SOFFIT)
    ob.quad(F5.p(t0, 3.2, zarc(s0) - 0.4), F5.p(t1, 3.2, zarc(s1) - 0.4), F5.p(t1, 3.2, zarc(s1)), F5.p(t0, 3.2, zarc(s0)), FASCIA)
for t in (-0.6, 16.5):
    ob.quad(F5.p(t, -3.0, ZN + 8.3), F5.p(t, 3.2, ZN + 8.3), F5.p(t, 3.2, ZN + 8.45), F5.p(t, -3.0, ZN + 8.45), FASCIA)
F5.box(ob, 0.6, 15.3, -0.4, 1.25, ZN + 8.3, ZN + 8.45, FASCIA, top=False)
for t in (3.0, 13.0):                                              # its raking hangers
    beam(ob, F5.p(t, 1.2, ZN + 6.2), F5.p(t, 3.0, zarc((t + 0.6) / 17.1) - 0.4), 0.08, STEEL)


def screen(e, t0, t1, zf):
    """A louvred screen in front of wall e from t0 to t1: frames every 4 m on a stone plinth, 16 white blades."""
    e.box(sb, t0, t1, 0.0, 1.1, ZDEEP + 4.0, zf + 0.02, SLATE)
    e.box(sb, t0 - 0.03, t1 + 0.03, -0.03, 1.13, zf + 0.02, zf + 0.1, CAPST)
    n = max(1, round((t1 - t0) / 4.0))
    for k in range(n + 1):
        t = t0 + (t1 - t0) * k / n
        e.box(ob, t - 0.08, t + 0.08, 0.5, 0.75, zf + 0.1, zf + 5.8, WHITE)
    for k in range(16):
        z = zf + 0.5 + k * 0.33
        ob.quad(e.p(t0, 0.55, z), e.p(t1, 0.55, z), e.p(t1, 0.8, z + 0.12), e.p(t0, 0.8, z + 0.12), WHITE)
    e.box(ob, t0, t1, 0.45, 0.8, zf + 5.8, zf + 6.0, WHITE)


F4 = Edge((-44.22, 27.77), (-58.27, 3.42))
F6 = Edge((-18.08, 62.75), (-34.42, 40.33))
screen(F4, 0.0, F4.L - 12.3, ZN)
screen(F5, 0.0, 0.8, ZN)
screen(F5, 15.1, F5.L, ZN)
screen(F6, F6.L - 10.8, F6.L, ZN)
for e, t0, t1 in ((F4, 0.0, F4.L - 12.3), (F6, F6.L - 10.8, F6.L)):
    BAY_CUT.append([e.p(t0, 0.0, 0)[:2], e.p(t1, 0.0, 0)[:2], e.p(t1, 3.0, 0)[:2], e.p(t0, 3.0, 0)[:2]])

# ---- the north-west frontage's walkway to tower 1 (floor N), steps down to the car park
NWW = [F6.p(F6.L - 10.8, 0.0, 0)[:2], (-18.08, 62.75), (-6.05, 69.84), (-8.86, 74.27), (-6.5, 75.9)]
_nwo = offset_pl(NWW, 3.0)
NW_RING = NWW + _nwo[::-1]
slab(NW_RING, ZN + 0.02, ZN - 1.2, PAVE, KERB, against=[OUTER])
BAY_CUT.append(NW_RING)
steps(F6.p(F6.L - 17.0, 3.0, 0)[:2], F6.fr[2], 3.0, None, 0.15, 0.32, ZN + 0.02)
_f7 = Edge((-6.05, 69.84), (-18.08, 62.75))
steps(_f7.p(7.0, 3.0, 0)[:2], _f7.fr[2], 3.0, None, 0.15, 0.32, ZN + 0.02)

# ---- A1's west face: the ramp down from the terrace's west end to the casino's door at the car park, its parapet
RT0, RT1 = 9.6, 36.0
zr = lambda t: ZW + (-3.95 - ZW) * (t - RT0) / (RT1 - RT0)
for k in range(8):
    t0, t1 = RT0 + (RT1 - RT0) * k / 8, RT0 + (RT1 - RT0) * (k + 1) / 8
    sb.quad(A1W.p(t0, 1.1, zr(t0) + 0.02), A1W.p(t1, 1.1, zr(t1) + 0.02), A1W.p(t1, 3.3, zr(t1) + 0.02), A1W.p(t0, 3.3, zr(t0) + 0.02), PAVE)
    sb.quad(A1W.p(t0, 3.5, ZDEEP + 3.0), A1W.p(t1, 3.5, ZDEEP + 3.0), A1W.p(t1, 3.5, zr(t1) + 1.0), A1W.p(t0, 3.5, zr(t0) + 1.0), PLINTH)
    sb.quad(A1W.p(t0, 3.3, zr(t0) + 1.0), A1W.p(t1, 3.3, zr(t1) + 1.0), A1W.p(t1, 3.5, zr(t1) + 1.0), A1W.p(t0, 3.5, zr(t0) + 1.0), CAPST)
    sb.quad(A1W.p(t1, 3.3, zr(t1) + 0.02), A1W.p(t0, 3.3, zr(t0) + 0.02), A1W.p(t0, 3.3, zr(t0) + 1.0), A1W.p(t1, 3.3, zr(t1) + 1.0), PLINTH)
sb.quad(A1W.p(RT1, 1.1, ZDEEP + 3.0), A1W.p(RT1, 3.5, ZDEEP + 3.0), A1W.p(RT1, 3.5, -3.95 + 1.0), A1W.p(RT1, 1.1, -3.95 + 0.02), PLINTH)
BAY_CUT.append([A1W.p(RT0 - 1.0, 0.0, 0)[:2], A1W.p(RT1 + 6.0, 0.0, 0)[:2], A1W.p(RT1 + 6.0, 4.5, 0)[:2], A1W.p(RT0 - 1.0, 4.5, 0)[:2]])
# the casino's door at the ramp's foot (Kobina's 48: "4 Casino" over it), a small slatted canopy
A1W.quad(ob, RT1 + 1.0, RT1 + 3.4, 0.03, -3.95, -1.5, SHUT)
A1W.box(ob, RT1 + 0.4, RT1 + 4.0, 0.0, 1.8, -1.2, -1.0, SLAT, bottom=True)
A1W.box(sb, RT1 + 0.4, RT1 + 4.0, 0.0, 2.0, -4.6, -3.93, KERB)

# ================================================================================================ the car parks
# Grey interlocking pavers (drape_, cut on the terrain's own 7.8125 m mesh so they lie exactly on it), stopping at the
# aisles and service roads OSM maps (the game's road layer draws those, 3.6 m wide); white bay lines as thin strips;
# red-paver islands with kerbs at the double rows' ends; fan palms in round gravel planters with dark kerbs; light poles
# with their CCTV heads and two-sided light boxes; the yellow box junctions in front of the entrances.
RES, DET_X0, DET_Y1 = 7.8125, -20000.0, 24000.0
GX = lambda i: DET_X0 + i * RES - AX
GY = lambda j: DET_Y1 - j * RES - AY
FEAT = {f["id"]: f for f in S["features"]}
ROADS = {r["id"]: [tuple(p) for p in r["line"]] for r in S["roads"]}
P_W = A.ccw([tuple(p) for p in FEAT["w20918723"]["rings"][0]["outer"]])
P_S = A.ccw([(-114.5, -85.3), (-25.3, -105.1), (-27.5, -110.6), (-61.0, -117.0), (-74.5, -110.9), (-117.6, -102.0)])
P_SW = A.ccw([(-148.5, -72.8), (-143.8, -82.0), (-119.1, -84.3), (-114.5, -85.3), (-117.6, -102.0), (-121.5, -105.5),
              (-150.0, -103.0), (-157.5, -98.5), (-162.5, -88.0), (-158.5, -77.5)])
P_YARD = A.ccw([B_N, (61.5, 133.5), (84.0, 145.0), (93.0, 145.8), (113.0, 92.5), (114.5, 81.0), (112.5, 47.0), (116.5, 32.0), B_E])
AREAS = [P_W, P_S, P_SW]


def seg_quad(a, b, hw, ext):
    fr, L_ = A.frame_of(a, b)
    (o, t, n) = fr
    P = lambda s, d: (o[0] + t[0] * s + n[0] * d, o[1] + t[1] * s + n[1] * d)
    return [P(-ext, -hw), P(L_ + ext, -hw), P(L_ + ext, hw), P(-ext, hw)]


AISLE_Q = []
for r in S["roads"]:
    if r["tags"].get("highway") == "service":
        for a, b in zip(ROADS[r["id"]], ROADS[r["id"]][1:]):
            AISLE_Q.append(seg_quad(a, b, 1.95, 1.2))


def crosses(tri, ring):
    for i in range(3):
        p, q = tri[i], tri[(i + 1) % 3]
        for k in range(len(ring)):
            a, b = ring[k], ring[(k + 1) % len(ring)]
            d1 = (q[0] - p[0]) * (a[1] - p[1]) - (q[1] - p[1]) * (a[0] - p[0])
            d2 = (q[0] - p[0]) * (b[1] - p[1]) - (q[1] - p[1]) * (b[0] - p[0])
            d3 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
            d4 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
            if (d1 > 0) != (d2 > 0) and (d3 > 0) != (d4 > 0):
                return True
    return False


def pave(ring, mat, z, cuts):
    """The ring's area, on the terrain mesh's cells, less the convex `cuts`."""
    T = [(t, bbox(t), planes_of(t)) for t in tess(ring)]
    rb = bbox(ring)
    C = [(bbox(q), planes_of(q)) for q in cuts if bb_hit(bbox(q), rb)]
    i0, i1 = int(math.floor((rb[0] + AX - DET_X0) / RES)), int(math.ceil((rb[2] + AX - DET_X0) / RES))
    j0, j1 = int(math.floor((DET_Y1 - rb[3] - AY) / RES)), int(math.ceil((DET_Y1 - rb[1] - AY) / RES))
    n = 0
    for i in range(i0, i1):
        for j in range(j0, j1):
            tl, tr, bl, br = (GX(i), GY(j)), (GX(i + 1), GY(j)), (GX(i), GY(j + 1)), (GX(i + 1), GY(j + 1))
            for tri in ([tl, bl, tr], [tr, bl, br]):              # (the runtime's cells: split tr-bl)
                tb = bbox(tri)
                if not bb_hit(tb, rb):
                    continue
                if all(inside(p, ring) for p in tri) and not crosses(tri, ring):
                    pieces = [tri]
                else:
                    pieces = []
                    for t, b_, pl in T:
                        if bb_hit(b_, tb):
                            ins, _ = split_by(tri, pl)
                            if ins:
                                pieces.append(ins)
                for qb, pl in C:
                    nxt = []
                    for p in pieces:
                        if not bb_hit(bbox(p), qb):
                            nxt.append(p)
                            continue
                        _, outs = split_by(p, pl)
                        nxt += outs
                    pieces = nxt
                for p in pieces:
                    fan(pb, p, z, mat)
                    n += 1
    return n


def stadium(c, axis, length, width, r=0.7, n=2):
    """An island's outline (Kobina's 46 and 48): a rectangle with rounded corners, centre, unit axis, length, width."""
    ax_, nx = axis, (-axis[1], axis[0])
    hl, hw = length / 2 - r, width / 2 - r
    out = []
    for (sa, sb_, a0) in ((1, 1, 0.0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)):
        for k in range(n + 1):
            a = a0 + math.pi / 2 * k / n
            u, v = sa * hl + r * math.cos(a), sb_ * hw + r * math.sin(a)
            out.append((c[0] + ax_[0] * u + nx[0] * v, c[1] + ax_[1] * u + nx[1] * v))
    return A.ccw(out)


ISLANDS = []


def island(c, axis, length, width=3.2, pole=False, palm=False):
    ring = stadium(c, axis, length, width)
    ISLANDS.append(ring)
    BAY_CUT.append(ring)
    inner = stadium(c, axis, length - 0.3, width - 0.3)
    for t in tess(inner):
        mb.face([(p[0], p[1], PAVE_Z + 0.15) for p in t], RED)
    for i in range(len(ring)):
        a, b, a2, b2 = ring[i], ring[(i + 1) % len(ring)], inner[i], inner[(i + 1) % len(inner)]
        mb.quad((a[0], a[1], PAVE_Z - 0.05), (b[0], b[1], PAVE_Z - 0.05), (b[0], b[1], PAVE_Z + 0.15), (a[0], a[1], PAVE_Z + 0.15), KERB)
        mb.quad((a[0], a[1], PAVE_Z + 0.15), (b[0], b[1], PAVE_Z + 0.15), (b2[0], b2[1], PAVE_Z + 0.151), (a2[0], a2[1], PAVE_Z + 0.151), KERB)
    if pole:
        POLES.append((c[0] + axis[0] * (length / 2 - 1.2), c[1] + axis[1] * (length / 2 - 1.2)))
    if palm:
        PALMS.append((c[0] - axis[0] * (length / 2 - 1.5), c[1] - axis[1] * (length / 2 - 1.5), 0.8))


def at(aid, s, side=0, d=0.0):
    p, t = along(ROADS[aid], s)
    n = (-t[1] * side, t[0] * side)
    return (p[0] + n[0] * d, p[1] + n[1] * d), t, n


OUT_, MID_, INN_ = 413842872, 141959463, 112260632
N1_, N2_, N3_, S1_ = 456203312, 456203322, 456203315, 413842867
# the islands at the double rows' ends (where the cross aisles meet them), a light pole on each, a palm on some
for (aid, s, d, L_, pole, palm) in ((OUT_, 4.5, 8.8, 10.8, True, False), (OUT_, 76.5, 8.8, 10.8, True, True), (OUT_, 88.5, 8.8, 10.8, True, False),
                                    (OUT_, 146.5, 8.8, 10.8, True, True), (OUT_, 158.0, 8.8, 10.8, False, True),
                                    (MID_, 4.5, 8.8, 10.8, True, True), (MID_, 77.5, 8.8, 10.8, True, False), (MID_, 89.5, 8.8, 10.8, True, True),
                                    (MID_, 146.5, 8.8, 10.8, True, False), (N1_, 61.0, -9.2, 11.0, True, True), (N1_, 61.0, 9.1, 11.0, True, False),
                                    (N1_, 3.5, -9.2, 11.0, True, False)):
    c, t, n = at(aid, s, 1 if d > 0 else -1, abs(d))
    island(c, n, L_, 3.2, pole, palm)
# palms in planters and light poles along the double rows' middles, alternately every 12.5 m
for (aid, side, d, s0, s1, skip) in ((OUT_, 1, 8.8, 14.0, 214.0, ((70.0, 95.0), (140.0, 165.0))),
                                     (MID_, 1, 8.8, 14.0, 140.0, ((70.0, 97.0),)),
                                     (N1_, -1, 9.2, 10.0, 56.0, ()), (N1_, 1, 9.1, 10.0, 56.0, ())):
    s, k = s0, 0
    while s <= s1:
        if not any(a <= s <= b for a, b in skip):
            c, _, _ = at(aid, s, side, d)
            if k % 2 == 0:
                PALMS.append((c[0], c[1], 0.78 + 0.1 * ((k * 7) % 3) / 2))
            else:
                POLES.append(c)
            k += 1
        s += 12.5
# the hedge row along Tetteh Quarshie Road: light poles at its back; the south car park: palms along its fence
for s in range(10, 215, 25):
    c, _, _ = at(OUT_, s, -1, 8.8)
    POLES.append(c)
for k in range(9):
    c, _, _ = at(S1_, 6.0 + k * 8.6, 1, 8.6)
    PALMS.append((c[0], c[1], 0.8 + 0.06 * (k % 3)))
for k in range(3):
    c, _, _ = at(S1_, 10.0 + k * 26.0, -1, 7.4)
    POLES.append(c)
# by the frontage: palms at the forecourts' corners, poles along the inner aisle
PALMS += [(*T1.P(-11.5, 11.0)[:2], 0.85), (*T1.P(11.5, 9.0)[:2], 0.8), (-88.5, -6.0, 0.85), (-87.0, -28.0, 0.75), (-60.5, 21.0, 0.8),
          (-36.5, 50.5, 0.8)]
for s in (20.0, 45.0, 100.0, 125.0):
    c, _, _ = at(INN_, s, 1, 3.6)
    POLES.append(c)


def near_any(p, pts, r):
    return any(math.dist(p, q[:2]) < r for q in pts)


def in_any(p, rings):
    return any(inside(p, r) for r in rings)


def ok_ground(p):
    return in_any(p, AREAS) and not inside(p, OUTER) and not in_any(p, BAY_CUT) and \
        not any(in_planes(p, pl) for pl in AISLE_PL)


AISLE_PL = [planes_of(q) for q in AISLE_Q]
N_LINES = 0


def mark(a, b, w, mat=LINE):
    global N_LINES
    fr, L_ = A.frame_of(a, b)
    (o, t, n) = fr
    q = [(o[0] + n[0] * w / 2, o[1] + n[1] * w / 2), (o[0] + t[0] * L_ + n[0] * w / 2, o[1] + t[1] * L_ + n[1] * w / 2),
         (o[0] + t[0] * L_ - n[0] * w / 2, o[1] + t[1] * L_ - n[1] * w / 2), (o[0] - n[0] * w / 2, o[1] - n[1] * w / 2)]
    fan(mb, q, MARK_Z, mat)
    N_LINES += 1


def bays(aid, side, s0, s1, ang=90.0, depth=5.0, d0=3.25, skip=()):
    """White lines between bays along one side of an aisle, 2.5 m bays at `ang` to it."""
    a = math.radians(90.0 - ang)
    pitch = 2.5 / math.cos(a)
    s = s0
    while s <= s1:
        if not any(x <= s <= y for x, y in skip):
            p, t = along(ROADS[aid], s)
            n = (-t[1] * side, t[0] * side)
            dv = (n[0] * math.cos(a) + t[0] * math.sin(a), n[1] * math.cos(a) + t[1] * math.sin(a))
            p0 = (p[0] + n[0] * d0, p[1] + n[1] * d0)
            p1 = (p0[0] + dv[0] * depth / math.cos(a), p0[1] + dv[1] * depth / math.cos(a))
            mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
            if ok_ground(p0) and ok_ground(p1) and ok_ground(mid) and not near_any(mid, PALMS, 1.5) and not near_any(mid, POLES, 0.6):
                mark(p0, p1, 0.11)
        s += pitch


_X = ((78.0, 87.5), (148.0, 157.5))
for side in (-1, 1):
    bays(OUT_, side, 2.0, 219.0, skip=_X)
    bays(MID_, side, 2.0, 214.0, skip=((79.0, 88.5), (148.0, 157.5)))
for side in (-1, 1):
    bays(INN_, side, 2.0, 136.0, skip=((77.5, 86.5),))
    bays(N1_, side, 2.0, 64.0)
    bays(N2_, side, 2.0, 69.0, skip=((14.5, 20.0), (32.0, 37.5), (51.0, 56.5)))
    bays(456203311, side, 3.0, 15.0)
    bays(456203316, side, 3.0, 18.0)
    bays(456203313, side, 3.0, 20.0)
    bays(S1_, side, 2.0, 80.0, ang=60.0)
bays(N3_, -1, 2.0, 53.0)
for side in (-1, 1):
    bays(456203321, side, 18.0, 52.0)


def box_junction(c, u, w, h, step=1.6):
    """A yellow box junction: its border and criss-cross hatching, centred at c, u along its width."""
    v = (-u[1], u[0])
    P = lambda a, b: (c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b)
    corners = [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)]
    for a, b in zip(corners, corners[1:] + corners[:1]):
        mark(a, b, 0.14, YELLOW)
    for sgn in (1, -1):
        k = -int((w + h) / step)
        while k * step <= w + h:
            # the line a - sgn * b = k * step across the box, clipped to it
            pts = []
            off = k * step
            for (a0, b0, a1, b1) in ((-w / 2, -h / 2, w / 2, -h / 2), (w / 2, -h / 2, w / 2, h / 2), (w / 2, h / 2, -w / 2, h / 2), (-w / 2, h / 2, -w / 2, -h / 2)):
                f0, f1 = a0 - sgn * b0 - off, a1 - sgn * b1 - off
                if (f0 > 0) != (f1 > 0):
                    t_ = f0 / (f0 - f1)
                    pts.append((a0 + (a1 - a0) * t_, b0 + (b1 - b0) * t_))
            if len(pts) == 2 and math.dist(*pts) > 0.3:
                mark(P(*pts[0]), P(*pts[1]), 0.12, YELLOW)
            k += 1


box_junction(T1.P(0.0, 16.0)[:2], T1.x, 9.0, 7.0)
box_junction(F5.p(F5.L / 2, 9.0, 0)[:2], F5.fr[1], 12.0, 4.5)        # (Kobina's 50: hatching in front of the steps)
# drain gratings at the entrances (Kobina's 46 and 48)
for (c, u) in ((T1.P(-3.0, 13.5)[:2], T1.x), ((-89.0, -6.0), (0.5, 0.866)), (F5.p(4.0, 7.0, 0)[:2], F5.fr[1]), ((-70.0, -98.0), (1.0, 0.0)),
               ((-95.0, 0.0), (0.5, 0.866)), ((-40.0, 75.0), (0.5, 0.866))):
    v = (-u[1], u[0])
    q = [(c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b) for a, b in ((-0.5, -0.3), (0.5, -0.3), (0.5, 0.3), (-0.5, 0.3))]
    fan(mb, q, MARK_Z + 0.005, GRATE)

# the paving stops under every slab the model stands over it (forecourts, terraces, walkways, the ramp)
def _edge_out(a, b, ring):
    e = Edge(a, b)
    return e if inside(e.p(e.L / 2, -1.0, 0)[:2], ring) else Edge(b, a)


_q = lambda e, t0, t1, d0, d1: [e.p(t0, d0, 0)[:2], e.p(t1, d0, 0)[:2], e.p(t1, d1, 0)[:2], e.p(t0, d1, 0)[:2]]
_eg, _en = _edge_out(B_W, B_N, B_RING), _edge_out(B_N, B_E, B_RING)
PAVE_CUT += [_q(e_s, 0.0, e_s.L - 14.0, -0.1, 3.25), _q(_eg, 0.0, _eg.L, -0.1, 3.05), _q(_en, 2.0, _en.L - 2.0, -0.1, 3.05),
             _q(F5, -2.0, 18.0, -0.1, 3.45), _q(A1W, RT0 - 0.5, RT1 + 0.5, 1.0, 3.55)]
for _r in (FC1, APRON_W, APRON_M, NW_RING, _soil):
    PAVE_CUT += [list(t) for t in tess(A.ccw(list(_r)))]
N_PAVE = sum(pave(r, PAVE, PAVE_Z, AISLE_Q + PAVE_CUT) for r in AREAS) + pave(P_YARD, ASPH, PAVE_Z, AISLE_Q)

# ================================================================================================ the boundary: fence, gates
# A black welded-mesh fence 1.9 m high behind the hedges along Tetteh Quarshie Road and Spintex Road (Street View, Aug
# 2024), its posts every 3 m; open where the drives cross it: the north-west gate from Tetteh Quarshie Road (two lanes
# either side of a kerbed island, the mesh gate leaves swung back), the south-west and south gates on Spintex Road (mesh
# double gates), the east gate into the overflow yard (steel gates in a block wall).


def seg_x(p, q, a, b):
    """where segments p-q and a-b cross: the share along p-q, or None"""
    d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0])
    if abs(d) < 1e-9:
        return None
    t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d
    u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d
    return t if 0 <= t <= 1 and 0 <= u <= 1 else None


def inset(edge_pts, d, toward):
    out = []
    for i, pnt in enumerate(edge_pts):
        a_, b_ = edge_pts[max(0, i - 1)], edge_pts[min(len(edge_pts) - 1, i + 1)]
        tx_, ty_ = b_[0] - a_[0], b_[1] - a_[1]
        ln = math.hypot(tx_, ty_) or 1.0
        nx_, ny_ = -ty_ / ln, tx_ / ln
        if (toward[0] - pnt[0]) * nx_ + (toward[1] - pnt[1]) * ny_ < 0:
            nx_, ny_ = -nx_, -ny_
        out.append((pnt[0] + nx_ * d, pnt[1] + ny_ * d))
    return out


def runs_along(line, gap):
    """A polyline's stretches between the drives that cross it (`gap` m either side of each crossing)."""
    cuts = []
    for rd in S.get("roads", []):
        if rd["tags"].get("highway") not in ("service", "footway"):
            continue
        ln_ = ROADS[rd["id"]]
        for k in range(len(line) - 1):
            for a_, b_ in zip(ln_, ln_[1:]):
                t = seg_x(line[k], line[k + 1], a_, b_)
                if t is not None:
                    cuts.append(k + t)
    L_at = [0.0]
    for p0, p1 in zip(line, line[1:]):
        L_at.append(L_at[-1] + math.dist(p0, p1))
    pos = lambda kt: L_at[int(kt)] + (L_at[min(int(kt) + 1, len(L_at) - 1)] - L_at[int(kt)]) * (kt - int(kt))

    def point_at(d):
        for k in range(len(line) - 1):
            if L_at[k] <= d <= L_at[k + 1]:
                f = (d - L_at[k]) / max(1e-9, L_at[k + 1] - L_at[k])
                return (line[k][0] + (line[k + 1][0] - line[k][0]) * f, line[k][1] + (line[k + 1][1] - line[k][1]) * f)
        return line[-1]

    opens = sorted((pos(c) - gap, pos(c) + gap) for c in cuts)
    out, d0 = [], 0.0
    for (g0, g1) in opens:
        if g0 > d0 + 3.0:
            out.append((d0, g0))
        d0 = max(d0, g1)
    if L_at[-1] > d0 + 3.0:
        out.append((d0, L_at[-1]))
    return [[point_at(d0)] + [line[k] for k in range(len(line)) if d0 < L_at[k] < d1] + [point_at(d1)] for d0, d1 in out], opens, point_at


_park = FEAT["w20918723"]["rings"][0]["outer"]
_edge = [tuple(_park[i]) for i in list(range(28, 38)) + [0]]
_cx, _cy = sum(p[0] for p in _edge) / len(_edge), sum(p[1] for p in _edge) / len(_edge)
HEDGE_W = inset(_edge, 1.5, (_cx, _cy))
FENCE_W = inset(_edge, 2.2, (_cx, _cy))
_s_edge = [(-117.6, -102.0), (-74.5, -110.9), (-61.0, -117.0), (-27.5, -110.6)]
HEDGE_S = inset(_s_edge, 1.2, (-70.0, -95.0))
FENCE_S = inset(_s_edge, 1.9, (-70.0, -95.0))
_sw_edge = [(-162.0, -88.5), (-157.5, -98.5), (-150.0, -103.0), (-121.5, -105.5)]
HEDGE_SW = inset(_sw_edge, 1.2, (-140.0, -90.0))
FENCE_SW = inset(_sw_edge, 1.9, (-140.0, -90.0))
POSTS = []
for line, gap in ((FENCE_W, 5.0), (FENCE_S, 4.5), (FENCE_SW, 4.5)):
    rs, _, _ = runs_along(line, gap)
    for r in rs:
        for a, b in zip(r, r[1:]):
            n = max(1, int(math.ceil(math.dist(a, b) / 6.0)))
            for k in range(n):
                p0 = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
                p1 = (a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n)
                fb.quad((*p0, -0.05), (*p1, -0.05), (*p1, 1.9), (*p0, 1.9), MESH)
        Lr = plen(r)
        m = max(1, int(round(Lr / 4.0)))
        for k in range(m + 1):
            POSTS.append(along(r, min(Lr, Lr * k / m))[0])
for line, gap in ((HEDGE_W, 4.0), (HEDGE_S, 3.5), (HEDGE_SW, 3.5)):
    rs, _, _ = runs_along(line, gap)
    for r in rs:
        HEDGES.append((r, 1.1, 0.9, 1, 0, 0.85, 0.0, "boundary"))


def gate_leaf(hinge, d, length, h=1.8, b=fb):
    """A mesh gate leaf from its hinge along direction d (swung back against the fence)."""
    q = (hinge[0] + d[0] * length, hinge[1] + d[1] * length)
    b.quad((*hinge, 0.05), (*q, 0.05), (*q, h), (*hinge, h), MESH)
    beam(b, (*hinge, h), (*q, h), 0.05, GATEM)
    beam(b, (*hinge, 0.1), (*q, 0.1), 0.05, GATEM)
    beam(b, (*q, 0.05), (*q, h), 0.05, GATEM)


def gate_post(p, h=2.2, w=0.22, banded=True, b=fb):
    e = Edge((p[0] - w / 2, p[1]), (p[0] + w / 2, p[1]))
    n = 6 if banded else 1
    for k in range(n):
        e.box(b, 0.0, w, -w / 2, w / 2, h * k / n - (0.3 if k == 0 else 0.0), h * (k + 1) / n, (BLACK, WHITE)[k % 2] if banded else GATEM,
              top=(k == n - 1))


# the gates: at each opening in the fences, posts either side and the leaves swung back
GATES = []
for line, gap in ((FENCE_W, 5.0), (FENCE_S, 4.5), (FENCE_SW, 4.5)):
    _, opens, point_at = runs_along(line, gap)
    merged = []
    for (g0, g1) in opens:
        if merged and g0 <= merged[-1][1] + 1.0:
            merged[-1] = (merged[-1][0], max(merged[-1][1], g1))
        else:
            merged.append((g0, g1))
    for (g0, g1) in merged:
        pa, pb2 = point_at(g0), point_at(g1)
        if math.dist(pa, pb2) < 4.0:
            continue
        gate_post(pa)
        gate_post(pb2)
        GATES.append((round((pa[0] + pb2[0]) / 2, 1), round((pa[1] + pb2[1]) / 2, 1), round(math.dist(pa, pb2), 1)))
        dv = ((pa[0] - pb2[0]) / math.dist(pa, pb2), (pa[1] - pb2[1]) / math.dist(pa, pb2))
        inward = (_cx - pa[0], _cy - pa[1])
        gate_leaf(pa, dv, min(4.5, math.dist(pa, pb2) / 2 - 0.2))
        gate_leaf(pb2, (-dv[0], -dv[1]), min(4.5, math.dist(pa, pb2) / 2 - 0.2))
# the north-west gate's middle island (Street View, Aug 2024): between the way in and the way out, kerbed, two
# black-and-white posts, a palm
for (gx, gy, gw) in GATES:
    if gy > 100 and gw > 14.0:
        nrm = (_cx - gx, _cy - gy)
        ln = math.hypot(*nrm)
        ax_ = (nrm[0] / ln, nrm[1] / ln)
        island((gx + ax_[0] * 4.0, gy + ax_[1] * 4.0), ax_, 9.0, 1.8, False, True)
        for k in (-1, 1):
            gate_post((gx + ax_[0] * (4.0 + 3.6 * k), gy + ax_[1] * (4.0 + 3.6 * k)), 1.1, 0.16)
# the north car park's attendants' cabin by the fence (Street View, Aug 2024: a blue timber cabin, a white window, a
# dark roof; Open Buildings has it as ob@5158.6,1483.2): stands on the mean ground under it
cab = A.Builder("ground-midcabin-walls")
CABIN = Edge((-20.84, 141.75), (-16.94, 143.76))
CABIN.box(cab, 0.0, CABIN.L, 0.0, -6.0, -0.4, 2.7, A.op("wood", "#2c4f8c", rough=0.7, wear=0.35))
CABIN.box(cab, -0.3, CABIN.L + 0.3, 0.3, -6.3, 2.7, 2.95, A.op("metal", "#3a3f44", rough=0.6, metal=0.4, wear=0.3), bottom=True)
CABIN.quad(cab, 1.2, 3.2, 0.03, 1.1, 2.1, A.op("metal", "#e8e8e4", rough=0.5))
CABIN.quad(gb, 1.35, 3.05, 0.04, 1.2, 2.0, GL_HIGH)
cab.done()
# the east gate into the overflow yard: steel double gates in a block wall either side of the yard's road
_eg = (126.5, 22.5)
_ed = (0.80, -0.60)                    # along Spintex Road
for s0, s1 in ((-14.0, -4.0), (4.0, 14.0)):
    e = Edge((_eg[0] + _ed[0] * s0, _eg[1] + _ed[1] * s0), (_eg[0] + _ed[0] * s1, _eg[1] + _ed[1] * s1))
    e.box(fb, 0.0, e.L, -0.1, 0.1, -0.6, 2.4, BLOCKW)
for s0, s1 in ((-4.0, 0.0), (0.0, 4.0)):
    e = Edge((_eg[0] + _ed[0] * s0, _eg[1] + _ed[1] * s0), (_eg[0] + _ed[0] * s1, _eg[1] + _ed[1] * s1))
    e.box(fb, 0.05, e.L - 0.05, -0.04, 0.04, 0.05, 2.3, GATEM)
for s in (-4.0, 4.0):
    e = Edge((_eg[0] + _ed[0] * (s - 0.25), _eg[1] + _ed[1] * (s - 0.25)), (_eg[0] + _ed[0] * (s + 0.25), _eg[1] + _ed[1] * (s + 0.25)))
    e.box(fb, 0.0, e.L, -0.25, 0.25, -0.6, 2.7, BLOCKW)


# plastic water-filled barriers (Kobina's 37 to 41: yellow and red by entrance 1; red and yellow at the gates)
def barrier(c, u, mat):
    v = (-u[1], u[0])
    P = lambda a, b, z: (c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b, z)
    prof = [(-0.3, 0.0), (0.3, 0.0), (0.12, 0.8), (-0.12, 0.8)]
    for (b0, b1) in ((-0.6, 0.6),):
        for k in range(4):
            (a0, z0), (a1, z1) = prof[k], prof[(k + 1) % 4]
            mb.quad(P(b0, a0, z0 + PAVE_Z), P(b1, a0, z0 + PAVE_Z), P(b1, a1, z1 + PAVE_Z), P(b0, a1, z1 + PAVE_Z), mat)
        for b_ in (b0, b1):
            mb.face([P(b_, a, z + PAVE_Z) for a, z in prof], mat)


for (c, u, m) in ((T1.P(-10.5, 6.0)[:2], T1.x, BARR_Y), (T1.P(-10.5, 8.0)[:2], T1.x, BARR_Y), (T1.P(-12.0, 3.0)[:2], T1.x, BARR_R),
                  (T1.P(10.8, 5.0)[:2], T1.x, BARR_Y), ((-150.0, -99.5), (0.99, 0.12), BARR_R), ((-148.6, -99.7), (0.99, 0.12), BARR_Y),
                  ((-119.0, -103.0), (0.2, 0.98), BARR_Y)):
    barrier(c, u, m)

# ================================================================================================ the instanced parts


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


def prism_tris(r, z0, z1, n=6, top=True):
    tris = []
    pts = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    for k in range(n):
        a, b = pts[k], pts[(k + 1) % n]
        tris += [[(*a, z0), (*b, z0), (*b, z1)], [(*a, z0), (*b, z1), (*a, z1)]]
    if top:
        for k in range(1, n - 1):
            tris.append([(*pts[0], z1), (*pts[k], z1), (*pts[k + 1], z1)])
    return tris


def ring_tris(r0, r1, z0, z1, n=16):
    """A round kerb: outer wall, top, inner wall."""
    tris = []
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        o0, o1 = (r1 * math.cos(a0), r1 * math.sin(a0)), (r1 * math.cos(a1), r1 * math.sin(a1))
        i0, i1 = (r0 * math.cos(a0), r0 * math.sin(a0)), (r0 * math.cos(a1), r0 * math.sin(a1))
        tris += [[(*o0, z0), (*o1, z0), (*o1, z1)], [(*o0, z0), (*o1, z1), (*o0, z1)],
                 [(*o0, z1), (*o1, z1), (*i1, z1)], [(*o0, z1), (*i1, z1), (*i0, z1)],
                 [(*i1, z0 + 0.1), (*i0, z0 + 0.1), (*i0, z1)], [(*i1, z0 + 0.1), (*i0, z1), (*i1, z1)]]
    return tris


def disc_tris(r, z, n=16):
    return [[(0.0, 0.0, z), (r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z),
             (r * math.cos(2 * math.pi * (k + 1) / n), r * math.sin(2 * math.pi * (k + 1) / n), z)] for k in range(n)]


# a light pole: 5.2 m galvanised, a two-sided light box (0.9 x 1.5 m) at 2.5 to 4.0 m, a cross arm with two CCTV cameras
POLE = A.template_mesh("mall_pole", prism_tris(0.09, -0.3, 5.2) + box_tris(-0.28, -0.28, -0.3, 0.28, 0.28, 0.35)
                       + box_tris(-0.47, -0.12, 2.5, 0.47, 0.12, 4.0) + box_tris(-0.65, -0.05, 4.95, 0.65, 0.05, 5.05)
                       + box_tris(-0.68, -0.09, 4.6, -0.42, 0.09, 4.95) + box_tris(0.42, -0.09, 4.6, 0.68, 0.09, 4.95), POLEG)
POLE_FACE = A.template_mesh("mall_pole_face", [[(-0.42, -0.125, 2.56), (0.42, -0.125, 2.56), (0.42, -0.125, 3.94)],
                                               [(-0.42, -0.125, 2.56), (0.42, -0.125, 3.94), (-0.42, -0.125, 3.94)],
                                               [(0.42, 0.125, 2.56), (-0.42, 0.125, 2.56), (-0.42, 0.125, 3.94)],
                                               [(0.42, 0.125, 2.56), (-0.42, 0.125, 3.94), (0.42, 0.125, 3.94)]], ADFACE)
PLANTER = A.template_mesh("mall_planter", ring_tris(1.05, 1.25, -0.1, 0.3, 12), DKERB)
GRAV = A.template_mesh("mall_gravel", disc_tris(1.06, 0.22, 12), GRAVEL)
_bands = [(0.0, 0.22), (0.42, 0.62), (0.82, 1.0)]
BOL_K = A.template_mesh("mall_bollard_k", sum((prism_tris(0.1, z0, z1, 6, top=(z1 == 1.0)) for z0, z1 in _bands), []), BLACK)
BOL_Y = A.template_mesh("mall_bollard_y", sum((prism_tris(0.1, z0, z1, 6, top=False) for z0, z1 in ((0.22, 0.42), (0.62, 0.82))), []), BYELLOW)
FPOST = A.template_mesh("mall_fence_post", box_tris(-0.03, -0.03, -0.2, 0.03, 0.03, 2.0), GATEM)


def heading(p):
    """a pole's light box turned square to the nearest aisle"""
    best, bd = 0.0, 1e9
    for aid in (OUT_, MID_, INN_, N1_, N2_, N3_, S1_):
        pl = ROADS[aid]
        for a, b in zip(pl, pl[1:]):
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
            d = math.dist(p, (a[0] + dx * t, a[1] + dy * t))
            if d < bd:
                bd, best = d, math.atan2(dy, dx)
    return best


A.instances("perchT_mall_poles", [(m, (p[0], p[1], 0.0), heading(p), (1.0, 1.0, 1.0)) for p in POLES for m in (POLE, POLE_FACE)])
A.instances("perchT_mall_planters", [(m, (p[0], p[1], 0.0), 0.0, (1.0, 1.0, 1.0)) for p in PALMS[:] if not in_any(p[:2], ISLANDS) and in_any(p[:2], AREAS) for m in (PLANTER, GRAV)])
A.instances("mall_bollards", [(m, b_, 0.0, (1.0, 1.0, 1.0)) for b_ in BOLLARDS for m in (BOL_K, BOL_Y)])
A.instances("perchT_mall_fenceposts", [(FPOST, (p[0], p[1], 0.0), 0.0, (1.0, 1.0, 1.0)) for p in POSTS])

# ================================================================================================ planting and hedges
A.write_plants(LID, S, [("palm", x, y, s) for (x, y, s) in PALMS])
_hedges = []
for (pts, h, w, plant, shape, trim, flowers, kind) in HEDGES:
    if kind == "boundary":
        lift = 0.0
    elif kind == "terrace":
        lift = max(0.0, (ZW - 0.9) - sum(gz(*p) for p in pts) / len(pts))
    elif kind == "fcplanter":
        lift = max(0.0, (ZW + 0.5) - sum(gz(*p) for p in pts) / len(pts))
    elif kind == "cwplanter":
        lift = max(0.0, (ZW + 0.5) - sum(gz(*p) for p in pts) / len(pts))
    else:
        lift = max(0.0, (ZM + 0.5) - sum(gz(*p) for p in pts) / len(pts))
    _hedges.append((pts, h, w, plant, shape, trim, flowers, lift))
A.write_hedges(LID, S, _hedges)

# ================================================================================================ the ground design
ground = {"id": LID, "anchor": [AX, AY], "datum": DATUM,
          "boundary": [[round(x, 2), round(y, 2)] for x, y in GROUND_BOUNDARY], "feather": FEATHER,
          "pads": [{"poly": [[round(x, 2), round(y, 2)] for x, y in pd["poly"]], "z": pd["z"]} for pd in GROUND_PADS],
          "points": [[round(x, 2), round(y, 2), round(z, 2)] for x, y, z in GROUND_POINTS], "paves": True}
(Path(A.ROOT) / "blender/sites" / f"{LID}-ground.json").write_text(json.dumps(ground, separators=(",", ":")) + "\n")
print(f"{LID}: ground design: {len(GROUND_POINTS)} spot heights, {len(GROUND_PADS)} pads; {N_PAVE} paving pieces, {N_LINES} lines, "
      f"{len(PALMS)} palms, {len(POLES)} poles, {len(BOLLARDS)} bollards, {len(POSTS)} fence posts; flights {STAIRS}; gates {GATES}")



# ---- what of the shell stands in the mall's own rooms (the porches' floors and soffits, the court's plinth, the fronts' backs) goes into the doors'
# model, cut at the rooms' edge (tools/mall/plan.py writes it): in the game it is there until the inside is
def _tri(r):
    ts = [[(r[i], r[i + 1]), (r[i + 2], r[i + 3]), (r[i + 4], r[i + 5])] for i in range(0, len(r), 6)]
    return [(t, planes_of(t), bbox(t)) for t in ts if abs(A.signed_area(t)) > 1e-4]


ROOMS, IN_HALL = _tri(_RJ["rooms"]), _tri(_RJ["hall"])
_CB = bbox(COURT)


def cut3(P, f):
    """a flat polygon parted by a signed distance: (where it is not negative, the rest), either None"""
    D = [f(p) for p in P]
    if min(D) >= -1e-5:
        return P, None
    if max(D) <= 1e-5:
        return None, P
    a, b = [], []
    for i, p in enumerate(P):
        q, d, e = P[(i + 1) % len(P)], D[i], D[(i + 1) % len(P)]
        (a if d >= 0 else b).append(p)
        if (d >= 0) != (e >= 0):
            x = p.lerp(q, d / (d - e))
            a.append(x)
            b.append(x)
    return (a if len(a) > 2 else None), (b if len(b) > 2 else None)


def area3(P):
    s = Vector((0, 0, 0))
    for i in range(1, len(P) - 1):
        s += (P[i] - P[0]).cross(P[i + 1] - P[0])
    return s.length / 2


def rooms(src, to, where=ROOMS, under=None):
    """(faces moved whole, faces cut); `to` None: left out altogether"""
    moved = parted = 0
    for f in list(src.bm.faces):
        P = [v.co.copy() for v in f.verts]
        bb = (min(p.x for p in P), min(p.y for p in P), max(p.x for p in P), max(p.y for p in P))
        near = [r for r in where if bb_hit(bb, r[2])]
        if not near:
            continue
        c = sum(P, Vector((0, 0, 0))) / len(P)
        court = bb_hit(bb, _CB, 1.0) and (inside((c.x, c.y), COURT) or near_ring((c.x, c.y), COURT, 1.0))
        u, v = TOWERS[0]((c.x, c.y))               # (tower 1's porch stands before the north wing's own zone)
        top = ZN + 3.85 if court else (ZN if abs(u) < 7 and -8 < v < 6 else ZFLOOR[zone((c.x, c.y))]) + 4.35
        top = under or top
        low, high = cut3(P, lambda p: top - p.z)
        if low is None:
            continue
        ins, outs = [], [low]
        for (_t, planes, _b) in near:
            rest = []
            for q in outs:
                for (a, n) in planes:
                    m = math.hypot(*n)
                    q, o = cut3(q, lambda p: ((p.x - a[0]) * n[0] + (p.y - a[1]) * n[1]) / m)
                    if o:
                        rest.append(o)
                    if q is None:
                        break
                if q:
                    ins.append(q)
            outs = rest
        if sum(map(area3, ins)) < 0.004:
            continue
        mat = src.mats[f.material_index]
        if high is None and sum(map(area3, outs)) < 0.004:
            if to:
                to.face(P, mat)
            moved += 1
        else:
            for q in ins if to else ():
                to.face(q, mat)
            for q in outs + ([high] if high else []):
                if area3(q) > 1e-4:
                    src.face(q, mat)
            parted += 1
        src.bm.faces.remove(f)
    return moved, parted


print(f"{LID}: {N_WAYS} openings under the doors' model; of the shell in the rooms (moved, cut): walls {rooms(ob, db)}, ground {rooms(sb, db)}, glass {rooms(gb, dgb)}, "
      f"paving {rooms(pb, None)}, marks {rooms(mb, None)}; in the atrium: walls {rooms(ob, db, IN_HALL, 8.4)}, glass {rooms(gb, dgb, IN_HALL, 8.4)}")
for b in (ob, gb, sb, pb, mb, fb):
    b.done()
A.export(LID, gpu_instances=True)


def only(keep):
    for o in list(bpy.data.objects):
        if not keep(o):
            bpy.data.objects.remove(o, do_unlink=True)


# the low version (Low and Medium, and far off): the same walls, forecourts and car parks, without the lines, the fence, the poles
only(lambda o: o.type == "MESH" and o.name in ("mall-walls", "mall-glass", "mall-site", "drape_mall-paving"))
A.export(LID + "-low")
only(lambda o: False)
for b in (db, dgb):
    b.done()
A.export(LID + "-doors")
A.export(LID + "-doors-low")                    # (the same: the registry's `low`)
