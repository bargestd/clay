"""The Cathedral Church of the Most Holy Trinity (Anglican, 1894; Aston Webb), High Street, Accra: the church, its bell
tower standing free at the north-west of the south-west end, the paving and lawns along its north-west side and the
crucifix shrine before the tower.

References (looked at only; docs/hero/landmarks/holy-trinity.md): Wikimedia Commons, Category:Holy Trinity Cathedral
(Accra): Williams Penuku's photos of 8 Oct 2023 (CC BY-SA 4.0: the north-west side square-on and raking, the north-east
gable, the tower), Shahadusadik's of Sept 2019 (CC BY-SA 4.0: from the car park to the north-east, from the walk, the
forecourt), Kwameghana's of the tower (2015, 2023), Fkoku's from High Street (2017), Guido Sohne's of 2006 (CC BY-SA 2.0,
the roof then green-grey, re-tiled red since), The National Archives' of 1925; Street View on High Street (Sept 2024:
only the spire shows over the trees); the satellite (Google and Esri, 2026).

How it was measured: the plan is OSM's (way 546664046, 37.5 x 10.5 m along 34.9 deg). The satellite puts the ridge
0.55 m south-east of OSM's middle and the cross gables' copings inside its north-west edge, so the cross gables come out
to that edge and the church's north-west wall stands 1.45 m behind it (the raking photos show their returns that deep).
Heights and positions along the side are from the square-on photo of the north-west side (36 mm lens; the door ~1.0 m
wide, which the camera's distance and the east gable's proportions in the car-park photo agree with): the chancel's
eave on its corbel table 6.05 m, the nave's 5.5 m, the cross gables 4.8 m wide from 3.95 m at their feet to 6.3 m at
the coping's apex, the gablet piers to 7.4 m, the chancel's ridge 10.3 m and the nave's 10.7 m with a stone parapet
between them. Cameras fitted to those points (least squares, 6 to 9 points, 2 to 25 px) for the car-park, the raking
and the north photos, then overlaid; the tower (5.1 m square by its door, eave 15.9 m, spire to 22.4 m) placed between
where three of them put it and where the satellite's leaning roof does, ~0.85 m off the nave's north-west wall.

Frame: u along the nave from the south-west end (0) to the north-east end (37.5), v across, north-west positive (OSM's
edges at -5.25 and +5.25), z up from the ground.

- Rubble sandstone walls (warm red-ochre), dressed lighter sandstone for the plinth, bands, window surrounds, arch rings
  and the gable copings; roofs of red-brown clay tiles with ridge tiles; parapet gables with stone (Celtic) crosses.
- The north-east (liturgical east) gable: clasping corner buttresses with set-offs and gabled caps, a deep round-arched
  recess (5.6 m across, 7.7 m to its crown) with three lancets, the middle one tallest; bands at the springing and sill.
- The north-west side from the north-east: a gablet pier; the arch bay (a deep round arch with two lancets and a window
  in it, under a corbel table); a gablet pier; cross gable 1 (two lancets, an oculus, a lancet in its return); the
  chancel's parapet over the valley with a gablet pier and the red downpipe with its 1894 rainwater head; cross gable 2
  (the door north-east of its middle, a lancet, an oculus); then the nave's plain wall, lancet pairs between low
  buttresses, to the south-west end.
- The tower: plinth, the door under a gabled hood on the north-west face, paired louvred windows on every face between
  bands, the clock on the north-west face, the belfry stage recessed between corner piers with two louvred round-arched
  openings a face and a timber band, the tiled pyramid spire with a bell-cast eave and ridge tiles on its hips, an iron
  cross.
- Grounds (draped): the paved walk along the north-west side, the forecourt round the tower, the lawn strip along the
  wall with its painted kerbs and the path to the door; the crucifix shrine (red low walls with white panels, a red
  gabled shelter over the cross). The cluster palms, shrubs and the palm before the east gable go to the game's
  vegetation, round clipped bushes to its hedges.

Guessed (no photo shows them): the south-east side (drawn plain: lancet pairs between buttresses ~4 m apart, where the
satellite has dark marks; the chancel's corbel table carried round), the south-west (liturgical west) gable (a door,
three lancets, an oculus), the tower's south-west and south-east faces (as the others).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402

LID = "holy-trinity"
A.reset()
S = A.site(LID)

# ------------------------------------------------------------------------------------------------ frame and sizes
T = (0.5727993, 0.8196956)           # along the nave, north-east (bearing 34.9 deg)
N = (-0.8196956, 0.5727993)          # across, north-west
O = (-9.06, -14.54)                  # the middle of OSM's south-west edge


def P(u, v, z):
    return (O[0] + T[0] * u + N[0] * v, O[1] + T[1] * u + N[1] * v, z)


def XY(u, v):
    return (O[0] + T[0] * u + N[0] * v, O[1] + T[1] * u + N[1] * v)


ZB = -2.5                            # walls run this far under the ground
VNW, VSE = 3.8, -4.9                 # the side walls' outer faces
OVH = 0.3                            # the main roofs' eaves over the walls
VC = (VNW + OVH + VSE - OVH) / 2     # the ridge (-0.55)
U_SW, U_NE = 0.6, 37.0               # the gable walls' outer faces
U_PAR = 26.8                         # the parapet between nave and chancel
WALL = 0.6                           # wall (and parapet) thickness
PAR = 0.32                           # a parapet gable over its roof

# the two roofs: (u from, u to, eave z, ridge z)
NAVE = (U_SW, U_PAR, 5.5, 10.7)
CHANCEL = (U_PAR, U_NE, 6.05, 10.3)


def tanp(sec):
    return (sec[3] - sec[2]) / (VNW + OVH - VC)


def roof_z(sec, v):
    """the roof's surface over v (either slope)"""
    return sec[3] - abs(v - VC) * tanp(sec)


# ------------------------------------------------------------------------------------------------ looks
STONE = A.op("stone", "#a46e4a", rough=0.9, wear=0.35)            # the rubble sandstone
DRESSED = A.op("stone", "#c4925f", rough=0.8, wear=0.3)           # dressed sandstone: bands, surrounds, arch rings
COPING = A.op("stone", "#a68a6c", rough=0.85, wear=0.45)          # the weathered copings
TILE = A.op("tile", "#b05a3a", rough=0.75, wear=0.3)              # the clay tiles
RIDGE = A.op("tile", "#8e4430", rough=0.75, wear=0.3)
SPIRE = A.op("tile", "#bb653f", rough=0.75, wear=0.3)
TIMBER = A.op("wood", "#4d3526", rough=0.8)                        # fascias, the belfry's band and louvres
DOOR = A.op("wood", "#6a4630", rough=0.7)
SOFFIT = A.op("render", "#6b5444", rough=0.9)
DIAL = A.op("render", "#efece4", rough=0.6)
IRON = A.op("metal", "#24262a", rough=0.5, metal=0.6)
PIPE = A.op("metal", "#8c2424", rough=0.5, metal=0.3)
GLASS = A.gl("#323c48", 0.35)                                     # leaded lights, dark
PAVE = A.op("stone", "#8d7268", rough=0.85, wear=0.35)            # the concrete pavers, red-grey
PAVE2 = A.op("stone", "#a69a92", rough=0.85, wear=0.35)           # the forecourt's grey pavers
KERB = A.op("concrete", "#6c6372", rough=0.8, wear=0.4)           # the painted kerbs, grey-purple
LAWN = A.op("lawn", "#6a8a40")
RED = A.op("render", "#b3282a", rough=0.7, wear=0.3)
WHITE = A.op("render", "#ece9e1", rough=0.8, wear=0.3)
WOODR = A.op("wood", "#8a2c22", rough=0.7)

wb = A.Builder("ground-midht-walls")
gb = A.Builder("ground-midht-glass")


def q(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def f(b, pts, mat):
    b.face([P(*p) for p in pts], mat)


def ubox(b, u0, u1, v0, v1, z0, z1, mat, top=True, bottom=False):
    c = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(4, 5, 6, 7)] if top else []) + ([(3, 2, 1, 0)] if bottom else [])
    for fc in faces:
        b.face([c[i] for i in fc], mat)


def bar(b, p, qq, across, w, t, mat, ends=True):
    """a straight bar from p to qq (u, v, z) lying on that line: w wide along `across` (a horizontal (u, v) unit), t thick
    above the line"""
    d = Vector(qq) - Vector(p)
    a = Vector((across[0], across[1], 0.0))
    up = a.cross(d).normalized()
    if up.z < 0:
        up = -up
    c = []
    for o in (Vector(p), Vector(qq)):
        for sa, su in ((-0.5, 0.0), (0.5, 0.0), (0.5, 1.0), (-0.5, 1.0)):
            c.append(tuple(o + a * (w * sa) + up * (t * su)))
    for k in range(4):
        k2 = (k + 1) % 4
        f(b, [c[k], c[k2], c[4 + k2], c[4 + k]], mat)
    if ends:
        f(b, c[0:4], mat)
        f(b, c[4:8], mat)


class Wall:
    """a vertical wall plane: s along it from (ou, ov) in the (au, av) direction, d out along (nu, nv)"""

    def __init__(self, ou, ov, along, out):
        self.o, self.a, self.n = (ou, ov), along, out

    def uv(self, s, d=0.0):
        return (self.o[0] + self.a[0] * s + self.n[0] * d, self.o[1] + self.a[1] * s + self.n[1] * d)

    def p(self, s, z, d=0.0):
        u, v = self.uv(s, d)
        return P(u, v, z)


def wface(b, W, pts, d, mat):
    """a polygon (s, z) on the wall, d out"""
    b.face([W.p(s, z, d) for s, z in pts], mat)


def wquad(b, W, s0, s1, z0, z1, d, mat):
    b.quad(W.p(s0, z0, d), W.p(s1, z0, d), W.p(s1, z1, d), W.p(s0, z1, d), mat)


def wpoly_holes(b, W, outer, holes, d, mat):
    """a polygon with holes on the wall, triangulated in its plane"""
    loops = [[Vector((s, z, 0.0)) for s, z in outer]] + [[Vector((s, z, 0.0)) for s, z in h] for h in holes]
    flat = [p for lp in loops for p in lp]
    for tri in tessellate_polygon(loops):
        b.face([W.p(flat[i].x, flat[i].y, d) for i in tri], mat)


def wbox(b, W, s0, s1, d0, d1, z0, z1, mat, top=True):
    """a box standing out of the wall: its front, its two ends and its top"""
    for s in (s0, s1):
        b.quad(W.p(s, z0, d0), W.p(s, z0, d1), W.p(s, z1, d1), W.p(s, z1, d0), mat)
    wquad(b, W, s0, s1, z0, z1, d1, mat)
    if top:
        b.quad(W.p(s0, z1, d0), W.p(s1, z1, d0), W.p(s1, z1, d1), W.p(s0, z1, d1), mat)


def head(sc, z0, w, zs, kind, n=4):
    """an opening's outline: its sill, up the right jamb to the springing, over the head ('pt' an equilateral pointed
    arch, 'rd' a round one) and down to the left springing"""
    pts = [(sc - w / 2, z0), (sc + w / 2, z0)]
    if kind == "rd":
        r = w / 2
        for k in range(2 * n + 1):
            a = math.pi * k / (2 * n)
            pts.append((sc + r * math.cos(a), zs + r * math.sin(a)))
    else:
        for k in range(n + 1):
            a = math.radians(60) * k / n
            pts.append((sc - w / 2 + w * math.cos(a), zs + w * math.sin(a)))
        for k in range(1, n + 1):
            a = math.radians(120 + 60 * k / n)
            pts.append((sc + w / 2 + w * math.cos(a), zs + w * math.sin(a)))
    return pts


def opening(W, sc, z0, w, zs, kind, fill=GLASS, fw=0.13, proj=0.11, d0=0.0, n=4, sill=0.08):
    """a window or door: the fill (glass in the glass mesh, else in the walls) just proud of the wall, a dressed
    surround standing `proj` out with its reveal"""
    inner = head(sc, z0, w, zs, kind, n)
    outer = head(sc, z0 - sill, w + 2 * fw, zs, kind, n)
    (gb if fill is GLASS else wb).face([W.p(s, z, d0 + 0.012) for s, z in inner], fill)
    ring_i = [inner[0]] + inner[2:][::-1] + [inner[1]]          # round the outline from the left sill
    ring_o = [outer[0]] + outer[2:][::-1] + [outer[1]]
    for k in range(len(ring_i)):
        k2 = (k + 1) % len(ring_i)
        a, b_ = ring_i[k], ring_i[k2]
        c, d = ring_o[k2], ring_o[k]
        wb.quad(W.p(*a, d0 + proj), W.p(*b_, d0 + proj), W.p(*c, d0 + proj), W.p(*d, d0 + proj), DRESSED)
        wb.quad(W.p(*a, d0 + 0.012), W.p(*b_, d0 + 0.012), W.p(*b_, d0 + proj), W.p(*a, d0 + proj), DRESSED)


def oculus(W, sc, zc, r_glass, r_ring, d0=0.0, n=12):
    ci = [(sc + r_glass * math.cos(2 * math.pi * k / n), zc + r_glass * math.sin(2 * math.pi * k / n)) for k in range(n)]
    co = [(sc + r_ring * math.cos(2 * math.pi * k / n), zc + r_ring * math.sin(2 * math.pi * k / n)) for k in range(n)]
    gb.face([W.p(s, z, d0 + 0.012) for s, z in ci], GLASS)
    for k in range(n):
        k2 = (k + 1) % n
        wb.quad(W.p(*ci[k], d0 + 0.08), W.p(*ci[k2], d0 + 0.08), W.p(*co[k2], d0 + 0.08), W.p(*co[k], d0 + 0.08), DRESSED)
        wb.quad(W.p(*ci[k], d0 + 0.012), W.p(*ci[k2], d0 + 0.012), W.p(*ci[k2], d0 + 0.08), W.p(*ci[k], d0 + 0.08), DRESSED)


def arch_recess(W, sc, z0, w, zs, depth, ring, outer_wall, back=STONE, n=8, band=None):
    """a wall face (outer_wall: its outline (s, z)) with a deep round-arched recess cut into it: the face with the hole,
    the recess's sides and soffit, its back wall, a dressed voussoir ring and jambs; returns the back wall's frame"""
    hole = head(sc, z0, w, zs, "rd", n)
    loop = [hole[0]] + hole[2:][::-1] + [hole[1]]
    loop = loop[::-1]
    wpoly_holes(wb, W, outer_wall, [loop], 0.0, STONE)
    ring_i = [hole[1]] + hole[2:] + [hole[0]]          # right sill, up and over, left sill
    for k in range(len(ring_i) - 1):
        a, b_ = ring_i[k], ring_i[k + 1]
        wb.quad(W.p(*a, 0.0), W.p(*b_, 0.0), W.p(*b_, -depth), W.p(*a, -depth), DRESSED if a[1] > zs - 0.01 and b_[1] > zs - 0.01 else STONE)
    # the sill of the recess
    wb.quad(W.p(*hole[0], 0.0), W.p(*hole[1], 0.0), W.p(*hole[1], -depth), W.p(*hole[0], -depth), DRESSED)
    # the back wall
    wb.face([W.p(s, z, -depth) for s, z in loop], back)
    # the voussoirs: a ring over the arch, standing out a little, and the dressed jambs below it
    r0, r1 = w / 2, w / 2 + ring
    for k in range(2 * n):
        a0, a1 = math.pi * k / (2 * n), math.pi * (k + 1) / (2 * n)
        pa = [(sc + r0 * math.cos(a0), zs + r0 * math.sin(a0)), (sc + r0 * math.cos(a1), zs + r0 * math.sin(a1)),
              (sc + r1 * math.cos(a1), zs + r1 * math.sin(a1)), (sc + r1 * math.cos(a0), zs + r1 * math.sin(a0))]
        wface(wb, W, pa, 0.06, DRESSED)
    for s0, s1 in ((sc - r1, sc - r0), (sc + r0, sc + r1)):
        wquad(wb, W, s0, s1, z0, zs, 0.03, DRESSED)
    # the ring's outer edge
    for k in range(2 * n):
        a0, a1 = math.pi * k / (2 * n), math.pi * (k + 1) / (2 * n)
        p0 = (sc + r1 * math.cos(a0), zs + r1 * math.sin(a0))
        p1 = (sc + r1 * math.cos(a1), zs + r1 * math.sin(a1))
        wb.quad(W.p(*p0, 0.0), W.p(*p1, 0.0), W.p(*p1, 0.06), W.p(*p0, 0.06), DRESSED)
    return Wall(*W.uv(0.0, -depth), W.a, W.n)


def gablet(u0, u1, v0, v1, z0, rise, mat=COPING, ridge_along_v=True):
    """a pier's cap: a little stone gable facing out along v (its ridge along v, its slopes falling along u)"""
    if ridge_along_v:
        um = (u0 + u1) / 2
        q(wb, (u0, v0, z0), (um, v0, z0 + rise), (um, v1, z0 + rise), (u0, v1, z0), mat)
        q(wb, (u1, v1, z0), (um, v1, z0 + rise), (um, v0, z0 + rise), (u1, v0, z0), mat)
        f(wb, [(u0, v0, z0), (u1, v0, z0), (um, v0, z0 + rise)], mat)
        f(wb, [(u1, v1, z0), (u0, v1, z0), (um, v1, z0 + rise)], mat)
    else:
        vm = (v0 + v1) / 2
        q(wb, (u0, v0, z0), (u1, v0, z0), (u1, vm, z0 + rise), (u0, vm, z0 + rise), mat)
        q(wb, (u1, v1, z0), (u0, v1, z0), (u0, vm, z0 + rise), (u1, vm, z0 + rise), mat)
        f(wb, [(u0, v0, z0), (u0, v1, z0), (u0, vm, z0 + rise)], mat)
        f(wb, [(u1, v1, z0), (u1, v0, z0), (u1, vm, z0 + rise)], mat)


def pier(u0, u1, v0, v1, z1, cap=0.7, along_v=True):
    """a buttress pier rising over the eaves with a gablet cap"""
    ubox(wb, u0, u1, v0, v1, ZB, z1, STONE, top=False)
    ubox(wb, u0 - 0.05, u1 + 0.05, v0 - 0.05, v1 + 0.05, z1 - 0.25, z1, DRESSED, top=False)
    gablet(u0 - 0.08, u1 + 0.08, v0 - 0.08, v1 + 0.08, z1, cap, ridge_along_v=along_v)


def buttress(W, s, w, p0, p1, z_set, z_top):
    """a low buttress on a wall: p0 out below the set-off at z_set, p1 out above it to z_top, sloped weatherings"""
    wbox(wb, W, s - w / 2, s + w / 2, 0.0, p0, ZB, z_set, STONE, top=False)
    # the set-off: a slope from p0 back to p1
    z2 = z_set + (p0 - p1)
    wb.quad(W.p(s - w / 2, z_set, p0), W.p(s + w / 2, z_set, p0), W.p(s + w / 2, z2, p1), W.p(s - w / 2, z2, p1), DRESSED)
    for ss in (s - w / 2, s + w / 2):
        wb.face([W.p(ss, z_set, p0), W.p(ss, z2, p1), W.p(ss, z_set, p1)], STONE)
    wbox(wb, W, s - w / 2, s + w / 2, 0.0, p1, z_set, z_top, STONE, top=False)
    zt = z_top + p1 * 0.9
    wb.quad(W.p(s - w / 2, z_top, p1), W.p(s + w / 2, z_top, p1), W.p(s + w / 2, zt, 0.0), W.p(s - w / 2, zt, 0.0), DRESSED)
    for ss in (s - w / 2, s + w / 2):
        wb.face([W.p(ss, z_top, p1), W.p(ss, zt, 0.0), W.p(ss, z_top, 0.0)], STONE)


def cross_on(u, v, z, along, h=1.15, ring=True, mat=DRESSED, t=0.14):
    """a cross standing at (u, v, z), its arms along `along` (a horizontal (u, v) unit), with a ring (Celtic)"""
    a = along
    nrm = (-a[1], a[0])
    def bx(s0, s1, z0, z1):
        cs = [(s0, -t / 2), (s1, -t / 2), (s1, t / 2), (s0, t / 2)]
        pts0 = [(u + a[0] * s + nrm[0] * d, v + a[1] * s + nrm[1] * d, z0) for s, d in cs]
        pts1 = [(u + a[0] * s + nrm[0] * d, v + a[1] * s + nrm[1] * d, z1) for s, d in cs]
        for k in range(4):
            k2 = (k + 1) % 4
            f(wb, [pts0[k], pts0[k2], pts1[k2], pts1[k]], mat)
        f(wb, pts1, mat)
    bx(-t / 2, t / 2, z, z + h)
    bx(-h * 0.34, h * 0.34, z + h * 0.62, z + h * 0.62 + t)
    if ring:
        zc, r0, r1, n = z + h * 0.62 + t / 2, h * 0.2, h * 0.2 + t * 0.6, 10
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            for d in (-t / 3, t / 3):
                pts = [(math.cos(a0) * r0, math.sin(a0) * r0), (math.cos(a1) * r0, math.sin(a1) * r0),
                       (math.cos(a1) * r1, math.sin(a1) * r1), (math.cos(a0) * r1, math.sin(a0) * r1)]
                f(wb, [(u + a[0] * s + nrm[0] * d, v + a[1] * s + nrm[1] * d, zc + zz) for s, zz in pts], mat)


# ================================================================================================ the roofs
def slope_poly(sec, side, u0, u1, notches=()):
    """one slope of a main roof between u0 and u1: side +1 the north-west slope, -1 the south-east. notches: the cross
    gables' valleys (u at the eave left, u of the ridge's end, its v, u at the eave right)"""
    ve = VNW + OVH if side > 0 else VSE - OVH
    outline = [(u0, ve)]
    for (ul, uc, vr, ur) in sorted(notches):
        outline += [(ul, ve), (uc, vr), (ur, ve)]
    outline += [(u1, ve), (u1, VC), (u0, VC)]
    if side < 0:
        outline = outline[::-1]
    loops = [[Vector((u, v, 0.0)) for u, v in outline]]
    flat = loops[0]
    tp = tanp(sec)
    zf = lambda v: sec[3] - abs(v - VC) * tp
    for tri in tessellate_polygon(loops):
        f(wb, [(flat[i].x, flat[i].y, zf(flat[i].y)) for i in tri], TILE)
    # the eave: a timber fascia and the soffit back to the wall
    vw = VNW if side > 0 else VSE
    cuts = [u0] + [x for nch in sorted(notches) for x in (nch[0], nch[3])] + [u1]
    for a, b_ in zip(cuts[0::2], cuts[1::2]):
        if b_ - a < 0.05:
            continue
        q(wb, (a, ve, sec[2] - 0.22), (b_, ve, sec[2] - 0.22), (b_, ve, sec[2] + 0.04), (a, ve, sec[2] + 0.04), TIMBER)
        q(wb, (a, ve, sec[2] - 0.22), (b_, ve, sec[2] - 0.22), (b_, vw, sec[2] - 0.22), (a, vw, sec[2] - 0.22), SOFFIT)


def ridge_cap(sec, u0, u1):
    zr = sec[3]
    for side in (1, -1):
        q(wb, (u0, VC + side * 0.2, zr - 0.2 * tanp(sec) + 0.06), (u1, VC + side * 0.2, zr - 0.2 * tanp(sec) + 0.06),
          (u1, VC, zr + 0.08), (u0, VC, zr + 0.08), RIDGE)


# cross gables on the north-west side: (centre u, half width), their fronts at v = 5.25
VF = 5.25
XG = [(29.2, 2.4), (24.45, 2.4)]
XZE, XZR = 3.95, 5.95                 # their walls' tops at the sides, their ridge
XT = (XZR - XZE) / 2.4                # their pitch (40 deg)
XO = 0.15                             # their eaves over the returns


def notch(sec, uc):
    """where a cross gable's roof meets the main roof's north-west slope"""
    if XZR < sec[2] + 0.05:
        return None                   # its ridge under the eave: its roof stops at the wall
    tp = tanp(sec)
    v_end = VNW + OVH - (XZR - sec[2]) / tp
    a = (XZR - sec[2]) / XT
    return (uc - a, uc, v_end, uc + a)


slope_poly(NAVE, 1, NAVE[0], NAVE[1], [n for n in [notch(NAVE, XG[1][0])] if n])
slope_poly(NAVE, -1, NAVE[0], NAVE[1])
slope_poly(CHANCEL, 1, CHANCEL[0], CHANCEL[1], [n for n in [notch(CHANCEL, XG[0][0])] if n])
slope_poly(CHANCEL, -1, CHANCEL[0], CHANCEL[1])
ridge_cap(NAVE, NAVE[0], NAVE[1])
ridge_cap(CHANCEL, CHANCEL[0], CHANCEL[1])

# ================================================================================================ the side walls
NW = Wall(0.0, VNW, (1, 0), (0, 1))
SE = Wall(0.0, VSE, (1, 0), (0, -1))
NE = Wall(U_NE, 0.0, (0, 1), (1, 0))
SW = Wall(U_SW, 0.0, (0, 1), (-1, 0))


def wall_top(sec, side):
    return sec[2] + 0.25


# the south-east wall: nave and chancel
wquad(wb, SE, U_SW, U_PAR, ZB, wall_top(NAVE, -1), 0.0, STONE)
wquad(wb, SE, U_PAR, U_NE, ZB, wall_top(CHANCEL, -1), 0.0, STONE)
# the north-west wall: the nave's plain part, behind the cross gables, the chancel (the arch bay is cut into it below)
wquad(wb, NW, U_SW, U_PAR, ZB, wall_top(NAVE, 1), 0.0, STONE)
ARCH_U0, ARCH_U1 = 31.6, 34.9         # the arch bay between its piers
wquad(wb, NW, U_PAR, ARCH_U0, ZB, wall_top(CHANCEL, 1), 0.0, STONE)
wquad(wb, NW, ARCH_U1, U_NE, ZB, wall_top(CHANCEL, 1), 0.0, STONE)

# the plinth: a dressed base course round the church
for W, s0, s1 in ((SE, U_SW, U_NE), (NW, U_SW, U_NE)):
    wbox(wb, W, s0, s1, 0.0, 0.09, ZB, 0.55, DRESSED)

# the chancel's corbel table under its eaves (both sides): a projecting course on small corbels
for W, s0, s1 in ((NW, ARCH_U0, ARCH_U1 - 0.1), (SE, U_PAR + 0.3, U_NE - 0.6)):
    wbox(wb, W, s0, s1, 0.0, OVH, CHANCEL[2] - 0.5, CHANCEL[2] - 0.22, DRESSED, top=False)
    n = int((s1 - s0) / 0.62)
    for k in range(n):
        s = s0 + (s1 - s0) * (k + 0.5) / n
        wbox(wb, W, s - 0.1, s + 0.1, 0.0, 0.22, CHANCEL[2] - 0.78, CHANCEL[2] - 0.5, DRESSED, top=False)

# ------------------------------------------------------------------------------------------------ the arch bay
outer = [(ARCH_U0, ZB), (ARCH_U1, ZB), (ARCH_U1, wall_top(CHANCEL, 1)), (ARCH_U0, wall_top(CHANCEL, 1))]
AB = arch_recess(NW, 33.25, 0.0, 2.3, 3.5, 0.9, 0.4, outer)
# in the recess: two tall lancets over a low window
for s in (32.85, 33.65):
    opening(AB, s, 2.1, 0.34, 3.75, "pt", fw=0.09, proj=0.07)
opening(AB, 33.25, 0.8, 0.9, 1.6, "rd", fw=0.09, proj=0.06)

# ------------------------------------------------------------------------------------------------ the piers
ZP = 6.85                             # the gablet piers' tops (caps to ~7.4)
pier(34.9, 36.0, VNW - 0.1, VNW + 0.8, ZP, cap=0.55)              # the arch bay's north-east flank
pier(30.7, 31.6, VNW - 0.1, VNW + 0.8, ZP, cap=0.55)              # between the arch bay and cross gable 1
pier(26.45, 27.15, VNW - 0.1, VNW + 0.7, ZP, cap=0.55)            # in the valley between the cross gables

# ------------------------------------------------------------------------------------------------ the cross gables
for gi, (uc, hw) in enumerate(XG):
    F = Wall(uc, VF, (1, 0), (0, 1))
    zt = lambda s: XZE + (hw - abs(s)) * XT + PAR
    # the front: a gable wall, its parapet over the roof, with its openings
    wb.face([F.p(-hw, ZB), F.p(hw, ZB), F.p(hw, zt(hw)), F.p(0.0, zt(0.0)), F.p(-hw, zt(-hw))], STONE)
    wbox(wb, F, -hw, hw, 0.0, 0.09, ZB, 0.55, DRESSED)                          # plinth
    wbox(wb, F, -hw, hw, 0.0, 0.05, 2.6, 2.71, DRESSED)                         # the band at the lancets' springing
    # the coping along both rakes, kneelers at the feet
    for sg in (-1, 1):
        p0 = (uc + sg * (hw + 0.06), VF - 0.25, zt(sg * hw) - 0.06)
        p1 = (uc, VF - 0.25, zt(0.0) - 0.02)
        bar(wb, p0, p1, (0, 1), 0.72, 0.2, COPING)
        k0, k1 = sorted((uc + sg * (hw - 0.42), uc + sg * (hw + 0.06)))
        ubox(wb, k0, k1, VF - 0.62, VF + 0.1, XZE - 0.2, XZE + 0.42, COPING)                 # the kneelers
    # the openings: cross gable 1 two lancets, cross gable 2 the door (north-east of the middle) and a lancet; an oculus
    if gi == 0:
        for s in (-1.2, 1.2):
            opening(F, s, 1.35, 0.36, 2.49, "pt")
    else:
        opening(F, 1.12, 0.0, 1.0, 1.7, "rd", fill=DOOR, fw=0.15, proj=0.1, n=5)
        opening(F, -1.13, 1.35, 0.36, 2.49, "pt")
    oculus(F, 0.0, 4.2, 0.15, 0.48)
    # the returns back to the church's wall
    for sg in (-1, 1):
        R = Wall(uc + sg * hw, 0.0, (0, 1), (sg, 0))
        wquad(wb, R, VNW, VF, ZB, XZE, 0.0, STONE)
        wbox(wb, R, VNW, VF, 0.0, 0.09, ZB, 0.55, DRESSED)
    if gi == 0:     # a small lancet in the north-east return (the raking photos show it)
        R = Wall(uc + hw, 0.0, (0, 1), (1, 0))
        opening(R, (VNW + VF) / 2, 1.4, 0.3, 2.45, "pt", fw=0.09, proj=0.07)
    # its roof: two slopes from the ridge, into the main roof's slope
    sec = CHANCEL if uc > U_PAR else NAVE
    nch = notch(sec, uc)
    v_end = nch[2] if nch else VNW
    for sg in (-1, 1):
        ue = uc + sg * (hw + XO)
        ze = XZR - (hw + XO) * XT
        if nch:
            ua = uc + sg * abs(nch[3] - uc)
            pts = [(uc, VF - 0.3, XZR), (ue, VF - 0.3, ze), (ue, VNW, ze), (ua, VNW + OVH, sec[2]), (uc, v_end, XZR)]
        else:
            pts = [(uc, VF - 0.3, XZR), (ue, VF - 0.3, ze), (ue, VNW, ze), (uc, VNW, XZR)]
        f(wb, pts if sg > 0 else pts[::-1], TILE)
        q(wb, (ue, VF - 0.3, ze - 0.2), (ue, VNW, ze - 0.2), (ue, VNW, ze + 0.03), (ue, VF - 0.3, ze + 0.03), TIMBER)
    vr0 = VF - 0.3
    q(wb, (uc - 0.18, vr0, XZR - 0.18 * XT + 0.06), (uc - 0.18, v_end, XZR - 0.18 * XT + 0.06), (uc, v_end, XZR + 0.08), (uc, vr0, XZR + 0.08), RIDGE)
    q(wb, (uc, vr0, XZR + 0.08), (uc, v_end, XZR + 0.08), (uc + 0.18, v_end, XZR - 0.18 * XT + 0.06), (uc + 0.18, vr0, XZR - 0.18 * XT + 0.06), RIDGE)

# the red downpipe with its 1894 rainwater head, at the valley between the cross gables
ubox(wb, U_PAR - 0.07, U_PAR + 0.07, VF, VF + 0.14, 0.0, 3.35, PIPE)
ubox(wb, U_PAR - 0.25, U_PAR + 0.25, VF, VF + 0.3, 3.35, 3.72, PIPE)

# ------------------------------------------------------------------------------------------------ the parapet
# the nave's east gable wall rising over both roofs between them, its coping
xv = VNW + OVH - (CHANCEL[2] - NAVE[2]) / (tanp(NAVE) - tanp(CHANCEL))
prof = []
for v in (VNW + OVH, xv, VC, 2 * VC - xv, VSE - OVH):
    prof.append((v, max(roof_z(NAVE, v), roof_z(CHANCEL, v)) + 0.38))
for uu in (U_PAR - WALL / 2, U_PAR + WALL / 2):
    G = Wall(uu, 0.0, (0, 1), (1, 0))
    wb.face([G.p(s, z) for s, z in [(VSE - OVH, 5.0)] + prof[::-1] + [(VNW + OVH, 5.0)]], STONE)
for (va, za), (vb, zb) in zip(prof, prof[1:]):
    bar(wb, (U_PAR, va, za), (U_PAR, vb, zb), (1, 0), WALL + 0.14, 0.18, COPING)

# ================================================================================================ the east gable
outer = [(VSE, ZB), (VNW, ZB), (VNW, roof_z(CHANCEL, VNW) + PAR), (VC, CHANCEL[3] + PAR), (VSE, roof_z(CHANCEL, VSE) + PAR)]
EB = arch_recess(NE, VC, 2.4, 4.7, 4.9, 0.55, 0.45, outer, n=10)
# the three lancets in the recess, the middle one tallest
opening(EB, VC, 3.35, 0.32, 6.67, "pt", fw=0.12, proj=0.08)
for s in (VC - 1.0, VC + 1.0):
    opening(EB, s, 3.3, 0.3, 5.89, "pt", fw=0.12, proj=0.08)
# bands: at the springing and the recess's sill (each side of the arch), the plinth
for (s0, s1) in ((VSE, VC - 2.8), (VC + 2.8, VNW)):
    wbox(wb, NE, s0, s1, 0.0, 0.06, 4.8, 4.95, DRESSED)
    wbox(wb, NE, s0, s1, 0.0, 0.06, 2.28, 2.4, DRESSED)
wbox(wb, NE, VSE, VNW, 0.0, 0.09, ZB, 0.55, DRESSED)
# the inner face of the parapet over the roof, and the coping along both rakes
G = Wall(U_NE - WALL, 0.0, (0, 1), (1, 0))
wb.face([G.p(s, z) for s, z in [(VNW, roof_z(CHANCEL, VNW) - 0.3), (VNW, roof_z(CHANCEL, VNW) + PAR), (VC, CHANCEL[3] + PAR),
                                (VSE, roof_z(CHANCEL, VSE) + PAR), (VSE, roof_z(CHANCEL, VSE) - 0.3)]], STONE)
for vs in (VNW + 0.1, VSE - 0.1):
    bar(wb, (U_NE - WALL / 2, vs, roof_z(CHANCEL, vs) + PAR - 0.04), (U_NE - WALL / 2, VC, CHANCEL[3] + PAR - 0.02), (1, 0), WALL + 0.16, 0.2, COPING)
cross_on(U_NE - WALL / 2, VC, CHANCEL[3] + PAR + 0.12, (0, 1), h=1.0)
# both corners: clasping buttresses with two set-offs and a gabled cap
for sg in (-1, 1):
    vv = VSE if sg < 0 else VNW
    for (z0, z1, a) in ((ZB, 3.3, 0.45), (3.3, 5.0, 0.33), (5.0, 6.0, 0.22)):
        v0, v1 = sorted((vv + sg * a, vv - sg * (1.0 - (0.45 - a))))
        ubox(wb, U_NE - 1.0 + (0.45 - a), U_NE + a, v0, v1, z0, z1, STONE, top=False)
        if z1 < 5.5:
            v0, v1 = sorted((vv + sg * (a + 0.03), vv - sg * 1.02))
            ubox(wb, U_NE - 1.02, U_NE + a + 0.03, v0, v1, z1 - 0.12, z1, DRESSED)
    v0, v1 = sorted((vv + sg * 0.25, vv - sg * 0.8))
    gablet(U_NE - 0.8, U_NE + 0.25, v0, v1, 6.0, 0.45, ridge_along_v=False)

# ================================================================================================ the west gable (guessed)
outer = [(VSE, ZB), (VNW, ZB), (VNW, roof_z(NAVE, VNW) + PAR), (VC, NAVE[3] + PAR), (VSE, roof_z(NAVE, VSE) + PAR)]
wb.face([SW.p(s, z) for s, z in outer], STONE)
opening(SW, VC, 0.0, 1.6, 2.5, "rd", fill=DOOR, fw=0.25, proj=0.14, n=6)
opening(SW, VC, 3.9, 0.42, 6.9, "pt", fw=0.14)
for s in (VC - 1.1, VC + 1.1):
    opening(SW, s, 4.1, 0.38, 6.1, "pt", fw=0.14)
oculus(SW, VC, 8.75, 0.28, 0.62)
wbox(wb, SW, VSE, VNW, 0.0, 0.06, 3.6, 3.72, DRESSED)
wbox(wb, SW, VSE, VNW, 0.0, 0.09, ZB, 0.55, DRESSED)
G = Wall(U_SW + WALL, 0.0, (0, 1), (-1, 0))
wb.face([G.p(s, z) for s, z in [(VNW, roof_z(NAVE, VNW) - 0.3), (VNW, roof_z(NAVE, VNW) + PAR), (VC, NAVE[3] + PAR),
                                (VSE, roof_z(NAVE, VSE) + PAR), (VSE, roof_z(NAVE, VSE) - 0.3)]], STONE)
for vs in (VNW + 0.1, VSE - 0.1):
    bar(wb, (U_SW + WALL / 2, vs, roof_z(NAVE, vs) + PAR - 0.04), (U_SW + WALL / 2, VC, NAVE[3] + PAR - 0.02), (1, 0), WALL + 0.16, 0.2, COPING)
cross_on(U_SW + WALL / 2, VC, NAVE[3] + PAR + 0.12, (0, 1), h=1.0)
for vv in (VNW, VSE):                 # clasping buttresses at both corners
    sg = 1 if vv > 0 else -1
    v0, v1 = sorted((vv - sg * 0.9, vv + sg * 0.4))
    ubox(wb, U_SW - 0.4, U_SW + 0.9, v0, v1, ZB, 3.0, STONE, top=False)
    v0, v1 = sorted((vv - sg * 0.75, vv + sg * 0.28))
    ubox(wb, U_SW - 0.28, U_SW + 0.75, v0, v1, 3.0, 5.0, STONE, top=False)
    ubox(wb, U_SW - 0.42, U_SW + 0.92, min(vv - sg * 0.92, vv + sg * 0.42), max(vv - sg * 0.92, vv + sg * 0.42), 2.88, 3.0, DRESSED)
    gablet(U_SW - 0.3, U_SW + 0.77, v0 - 0.02, v1 + 0.02, 5.0, 0.45, ridge_along_v=False)

# ================================================================================================ the plain sides
# the nave's north-west wall behind the palms and the whole south-east side: lancet pairs between low buttresses
BAYS_SE = [U_SW + 0.6, 5.75, 9.75, 13.75, 17.75, 21.75, U_PAR, 31.9, U_NE - 1.0]
for a, b_ in zip(BAYS_SE, BAYS_SE[1:]):
    m = (a + b_) / 2
    tall = a >= U_PAR - 0.01
    for s in (m - 0.5, m + 0.5):
        if tall:
            opening(SE, s, 2.1, 0.4, 4.2, "pt")
        else:
            opening(SE, s, 1.9, 0.38, 3.55, "pt")
for s in BAYS_SE[1:-1]:
    buttress(SE, s, 0.6, 0.75, 0.48, 1.8, 3.4 if s < U_PAR else 4.2)
BAYS_NW = [U_SW + 0.6, 6.2, 10.2, 14.2, 18.2, XG[1][0] - XG[1][1]]
for a, b_ in zip(BAYS_NW, BAYS_NW[1:]):
    m = (a + b_) / 2
    for s in (m - 0.5, m + 0.5):
        opening(NW, s, 1.9, 0.38, 3.55, "pt")
for s in BAYS_NW[1:-1]:
    buttress(NW, s, 0.6, 0.75, 0.48, 1.8, 3.4)

# ================================================================================================ the tower
TU, TV, TH = 3.0, 7.2, 2.55           # its middle and half its side
ZE_T = 15.9                           # the spire's eave
ZS0, ZS1 = 11.65, 11.9                # the belfry's sill band
FACES = {"nw": Wall(0.0, TV + TH, (1, 0), (0, 1)), "se": Wall(0.0, TV - TH, (1, 0), (0, -1)),
         "ne": Wall(TU + TH, 0.0, (0, 1), (1, 0)), "sw": Wall(TU - TH, 0.0, (0, 1), (-1, 0))}
CENTRE = {"nw": TU, "se": TU, "ne": TV, "sw": TV}
PIERW, RECESS = 1.1, 0.15             # the belfry's corner piers and how deep its panel is set back
for name, W in FACES.items():
    c = CENTRE[name]
    s0, s1 = c - TH, c + TH
    # the shaft to the belfry's sill
    wquad(wb, W, s0, s1, ZB, ZS0, 0.0, STONE)
    wbox(wb, W, s0 - 0.1, s1 + 0.1, 0.0, 0.1, ZB, 0.8, DRESSED)                  # plinth
    wbox(wb, W, s0 - 0.08, s1 + 0.08, 0.0, 0.08, 4.85, 5.0, DRESSED)            # the bands under and over the paired windows
    wbox(wb, W, s0 - 0.06, s1 + 0.06, 0.0, 0.06, 7.0, 7.12, DRESSED)
    wbox(wb, W, s0 - 0.1, s1 + 0.1, 0.0, 0.1, ZS0, ZS1, DRESSED)                # the belfry's sill band
    # the paired windows (louvred)
    for s in (c - 0.56, c + 0.56):
        opening(W, s, 5.1, 0.48, 6.6, "rd", fill=TIMBER, fw=0.15, proj=0.1)
    # the belfry: the corner piers flush, the panel set back, its sides
    pa, pb = s0 + PIERW, s1 - PIERW
    wquad(wb, W, s0, pa, ZS1, ZE_T, 0.0, STONE)
    wquad(wb, W, pb, s1, ZS1, ZE_T, 0.0, STONE)
    wquad(wb, W, pa, pb, ZS1, ZE_T, -RECESS, STONE)
    for s in (pa, pb):
        wb.quad(W.p(s, ZS1, 0.0), W.p(s, ZS1, -RECESS), W.p(s, ZE_T, -RECESS), W.p(s, ZE_T, 0.0), STONE)
    wquad(wb, W, pa, pb, ZE_T - 0.32, ZE_T, -RECESS + 0.03, TIMBER)               # the timber band under the eave
    for s in (c - 0.7, c + 0.7):
        opening(W, s, 12.5, 0.6, 14.0, "rd", fill=TIMBER, fw=0.16, proj=0.1, d0=-RECESS)
    if name == "nw":
        opening(W, c, 0.0, 1.0, 1.95, "rd", fill=DOOR, fw=0.18, proj=0.12, n=5)
        # the gabled hood moulding over the door
        vf = TV + TH + 0.06
        for sg in (-1, 1):
            bar(wb, (c + sg * 1.2, vf, 1.85), (c, vf, 3.45), (0, 1), 0.14, 0.13, DRESSED)
        # the clock: a dressed square frame, the white dial, its ring and hands
        wbox(wb, W, c - 0.62, c + 0.62, 0.0, 0.1, 10.3, 11.54, DRESSED)
        zc = 10.92
        dial = [(c + 0.44 * math.cos(2 * math.pi * k / 16), zc + 0.44 * math.sin(2 * math.pi * k / 16)) for k in range(16)]
        wface(wb, W, dial, 0.11, DIAL)
        for k in range(16):
            a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
            wface(wb, W, [(c + 0.44 * math.cos(a0), zc + 0.44 * math.sin(a0)), (c + 0.44 * math.cos(a1), zc + 0.44 * math.sin(a1)),
                          (c + 0.36 * math.cos(a1), zc + 0.36 * math.sin(a1)), (c + 0.36 * math.cos(a0), zc + 0.36 * math.sin(a0))], 0.115, IRON)
        wface(wb, W, [(c - 0.025, zc), (c + 0.025, zc), (c + 0.025, zc + 0.3), (c - 0.025, zc + 0.3)], 0.12, IRON)
        wface(wb, W, [(c, zc - 0.025), (c + 0.22, zc - 0.1), (c + 0.23, zc - 0.06), (c, zc + 0.025)], 0.12, IRON)
# the spire: a pyramid with a bell-cast eave, ridge tiles on its hips, the cross
SP = [(TH + 0.33, ZE_T - 0.1), (TH - 0.1, ZE_T + 0.55), (0.0, 22.4)]
rings = []
for hh, z in SP:
    rings.append([(TU + sx * hh, TV + sy * hh, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
for r0, r1 in zip(rings, rings[1:]):
    for k in range(4):
        k2 = (k + 1) % 4
        if r1[0] == r1[1]:
            f(wb, [r0[k], r0[k2], r1[k]], SPIRE)
        else:
            f(wb, [r0[k], r0[k2], r1[k2], r1[k]], SPIRE)
f(wb, rings[0][::-1], SOFFIT)                                                # the eave's underside
for k, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
    for r0, r1 in zip(rings, rings[1:]):
        a, b_ = r0[k], r1[k]
        bar(wb, (a[0], a[1], a[2] + 0.02), (b_[0], b_[1], b_[2] + 0.02), (-sy * 0.7071, sx * 0.7071), 0.16, 0.1, RIDGE)
# the cross: iron, with a ring
cross_on(TU, TV, 22.3, (1, 0), h=1.35, mat=IRON, t=0.09)

# ================================================================================================ the grounds
db = A.Builder("drape_ht-grounds")


def ground(u0, u1, v0, v1, mat, z=0.05, step=6.0):
    nu, nv = max(1, int(math.ceil((u1 - u0) / step))), max(1, int(math.ceil((v1 - v0) / step)))
    for i in range(nu):
        for j in range(nv):
            a0, a1 = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
            b0, b1 = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
            q(db, (a0, b0, z), (a1, b0, z), (a1, b1, z), (a0, b1, z), mat)


def kerb(pts, h=0.16, w=0.14):
    """a painted kerb along a polyline (u, v), on the ground"""
    for (ua, va), (ub, vb) in zip(pts, pts[1:]):
        L = math.hypot(ub - ua, vb - va)
        n_ = max(1, int(math.ceil(L / 6.0)))
        for k in range(n_):
            pa = (ua + (ub - ua) * k / n_, va + (vb - va) * k / n_)
            pb = (ua + (ub - ua) * (k + 1) / n_, va + (vb - va) * (k + 1) / n_)
            nx, ny = -(vb - va) / L * w / 2, (ub - ua) / L * w / 2
            c0 = [(pa[0] - nx, pa[1] - ny), (pb[0] - nx, pb[1] - ny), (pb[0] + nx, pb[1] + ny), (pa[0] + nx, pa[1] + ny)]
            q(db, (*c0[0], h), (*c0[1], h), (*c0[2], h), (*c0[3], h), KERB)
            q(db, (*c0[0], -0.05), (*c0[1], -0.05), (*c0[1], h), (*c0[0], h), KERB)
            q(db, (*c0[2], -0.05), (*c0[3], -0.05), (*c0[3], h), (*c0[2], h), KERB)


# the walk along the north-west side (red-grey pavers), the lawn strip along the wall behind its kerb, the forecourt
# round the tower (grey pavers) and the path to the door of cross gable 2
VK = 7.6                              # the kerb between the lawn strip and the walk
DU0, DU1 = XG[1][0] + 0.42, XG[1][0] + 1.82   # the path to the door
ground(6.2, 38.0, VK, VK + 3.4, PAVE)
ground(-3.0, 7.0, 4.0, 25.0, PAVE2)
ground(6.2, 38.0, VK + 3.4, VK + 5.0, LAWN, z=0.06)
ground(6.2, DU0, VNW + 0.6, VK, LAWN, z=0.06)
ground(DU0, DU1, VF, VK, PAVE, z=0.05)
ground(DU1, 37.5, VNW + 0.6, VK, LAWN, z=0.06)
kerb([(6.2, VK), (DU0, VK)])
kerb([(DU1, VK), (37.5, VK), (37.5, VNW + 0.6)])
kerb([(6.2, VK + 3.4), (38.0, VK + 3.4)])
kerb([(DU0, VF), (DU0, VK)])
kerb([(DU1, VF), (DU1, VK)])

# ------------------------------------------------------------------------------------------------ the crucifix shrine
sb = A.Builder("ground-shrine-shrine")
SU, SV, SA, SB = 4.0, 19.6, 1.6, 3.4  # its middle, half its size along u and v (c13: its shelter ~7 m before the tower)


def sbox(u0, u1, v0, v1, z0, z1, mat, top=True):
    ubox(sb, u0, u1, v0, v1, z0, z1, mat, top=top)


# the low walls: red posts and copings, white panels between (open on the north-east side, towards the walk)
for (u0, u1, v0, v1) in ((SU - SA, SU + SA, SV - SB, SV - SB + 0.18), (SU - SA, SU - SA + 0.18, SV - SB, SV + SB),
                         (SU + SA - 0.18, SU + SA, SV - SB, SV - 0.6), (SU + SA - 0.18, SU + SA, SV + 0.6, SV + SB),
                         (SU - SA, SU + SA, SV + SB - 0.18, SV + SB)):
    sbox(u0 + 0.02, u1 - 0.02, v0 + 0.02, v1 - 0.02, -0.3, 0.75, WHITE)
    sbox(u0 - 0.03, u1 + 0.03, v0 - 0.03, v1 + 0.03, 0.75, 0.9, RED)
    sbox(u0 - 0.02, u1 + 0.02, v0 - 0.02, v1 + 0.02, -0.3, 0.12, RED)
for (pu, pv) in ((SU - SA, SV - SB), (SU + SA, SV - SB), (SU - SA, SV + SB), (SU + SA, SV + SB), (SU + SA, SV - 0.6), (SU + SA, SV + 0.6),
                 (SU, SV - SB), (SU - SA, SV), (SU, SV + SB), (SU - SA, SV - SB / 2), (SU - SA, SV + SB / 2), (SU + SA, SV - SB / 2),
                 (SU + SA, SV + SB / 2)):
    sbox(pu - 0.14, pu + 0.14, pv - 0.14, pv + 0.14, -0.3, 0.98, RED)
# the shelter over the cross at the back (towards the tower): two posts, a red gabled roof
for pu in (SU - 0.95, SU + 0.95):
    sbox(pu - 0.08, pu + 0.08, SV - SB + 0.25, SV - SB + 0.41, -0.3, 2.7, WOODR)
ru0, ru1, rv0, rv1 = SU - 1.25, SU + 1.25, SV - SB - 0.05, SV - SB + 1.1
for sg in (-1, 1):
    ue = SU + sg * 1.25
    q(sb, (SU, rv0, 3.45), (ue, rv0, 2.62), (ue, rv1, 2.62), (SU, rv1, 3.45), WOODR)
for vv in (rv1,):
    f(sb, [(SU - 1.25, vv, 2.62), (SU + 1.25, vv, 2.62), (SU, vv, 3.45)], WOODR)
# the cross under it
sbox(SU - 0.07, SU + 0.07, SV - SB + 0.35, SV - SB + 0.49, -0.3, 2.55, TIMBER)
sbox(SU - 0.62, SU + 0.62, SV - SB + 0.35, SV - SB + 0.49, 1.85, 1.98, TIMBER)
sbox(SU - 0.13, SU + 0.13, SV - SB + 0.49, SV - SB + 0.62, 0.95, 1.85, A.op("wood", "#5b3a27", rough=0.6))

wb.done()
gb.done()
db.done()
sb.done()

# ================================================================================================ planting
plants = []
# the cluster palms (Macarthur palms) along the nave's north-west wall, between the tower and cross gable 2
for k, (pu, pv) in enumerate(((8.4, 5.4), (10.4, 6.2), (12.3, 5.2), (14.3, 6.3), (16.2, 5.3), (18.2, 6.2), (20.2, 5.3), (9.4, 4.7),
                              (15.2, 4.7), (21.2, 6.4))):
    plants.append(("palm", *XY(pu, pv), 0.42 + 0.05 * (k % 3)))
# the palm before the east gable, shrubs (ixora) along the lawn strip
plants.append(("palm", *XY(40.0, 2.6), 0.5))
for (pu, pv) in ((27.9, 6.4), (31.2, 6.8), (34.2, 6.0), (23.0, 6.6)):
    plants.append(("shrub", *XY(pu, pv), 0.5))
A.write_plants(LID, S, plants)

# round clipped bushes on the lawn beyond the walk (the game's hedges, a ring each)
hedges = []
for (bu, bv, r) in ((12.0, VK + 4.2, 0.6), (20.0, VK + 4.2, 0.6), (28.0, VK + 4.2, 0.6), (35.0, VK + 4.2, 0.6), (7.0, 6.2, 0.55)):
    hedges.append(([XY(bu + r * math.cos(2 * math.pi * k / 10), bv + r * math.sin(2 * math.pi * k / 10)) for k in range(11)],
                   0.9, 0.9, 1, 1, 0.85, 0.0, 0.0))
A.write_hedges(LID, S, hedges)
A.export(LID)
