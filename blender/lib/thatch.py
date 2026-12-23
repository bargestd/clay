"""Thatch laid as it is laid (Kobina, 22 Dec 2026: "the texture for the tatch roof is shit. get some PBR ones ... and add POM
for realism"): straw in courses from the eave up, each course's butts standing over the one below, a ragged strip of
straw hanging past every row of butts, a thick shaggy eave, the straw's own back and the canes it is tied to seen from
inside. The straw itself (the scans, their depth, how a strip is cut) is the shader's: src/surface/thatch.ts, which this
file and the houses' roofs (wasm/accra-gen/src/thatch.rs) both write for:

- the finish `thatch`, with texture coordinates: u in metres along the course, v in courses from the eave up
  (floor: which course; the rest: how far up it, 0 at its butts);
- the part, told by the material's metalness: a course's slope 0, a strip 0.25 (v's rest 0 at its tips, 0.4 at the
  butts it hangs from), a long strip at an eave 0.4 (the same, twice as long), the eave's cut face 0.55, the straw from
  below 0.75;
- the wear: how much of it is old grey straw (0 new, 1 all of it).

Two shapes: Cone (a round roof) and Hip (a rectangle's hipped roof, its corners rounded as straw turns a corner)."""
import math
import random

from mathutils import Vector

import accra as A
from murals import UVBuilder

COURSE = 0.32                    # what a course shows of its slope (m): TH_COURSE in src/surface/thatch.ts
STEP = 0.055                     # how far its butts stand over the course below, plumb (m)
HANG = 0.4                       # a strip's hang past the butts, in courses
LAP = 0.04                       # a course runs on under the next by this (m)
HANGS = 1.37                     # how far from upright a hanging fringe looks (rad): as wasm/accra-gen/src/thatch.rs
TIP = 0.02                       # where a strip's v starts: nearer 0 the course below's shows as a line of dots
PARTS = {"slope": 0.0, "strip": 0.25, "fringe": 0.4, "cut": 0.55, "under": 0.75}


def shade(colour: str, k: float) -> str:
    """a hex colour times k (in the light's own scale)"""
    c = [int(colour.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return "#" + "".join(f"{round(255 * min(1.0, (x ** 2.2 * k)) ** (1 / 2.2)):02x}" for x in c)


class Laid(UVBuilder):
    """a UVBuilder whose vertices may be given the way they look: straw is lit as the roof it lies on, whatever its strips'
    own lean (their true normals draw hard dark bands across a roof under a low sun)"""

    def __init__(self, name):
        super().__init__(name)
        self.way = self.bm.verts.layers.float_vector.new("way")

    def verts(self, pts, ways=None):
        vs = super().verts(pts)
        for v, w in zip(vs, ways or ()):
            v[self.way] = w
        return vs

    def done(self):
        ob = super().done()
        me = ob.data
        ways = [tuple(d.vector) for d in me.attributes["way"].data]
        me.attributes.remove(me.attributes["way"])
        me.normals_split_custom_set_from_vertices(ways)     # (nothing given: its own)
        return ob


class Straw:
    """the materials of one roof's straw: its mean colour and its age"""

    def __init__(self, colour="#98764a", wear=0.35, inside=None):
        op = lambda part, c: A.op("thatch", c, metal=PARTS[part], wear=wear if part != "under" else min(wear, 0.4))
        self.slope, self.strip, self.fringe = op("slope", colour), op("strip", colour), op("fringe", colour)
        self.fringe2, self.cut = op("fringe", shade(colour, 0.7)), op("cut", shade(colour, 0.5))
        self.under = op("under", inside or "#a87b52")
        self.butts = op("cut", shade(colour, 1.15))


class Cone:
    """a round roof: its centre, the eave's radius and height, how far it rises to `top` (a radius)"""

    def __init__(self, x, y, z, r, rise, top=0.3, seg=40, sag=1.0):
        self.x, self.y, self.z, self.r, self.rise, self.top, self.n, self.sag = x, y, z, r, rise, top, seg, sag
        self.length = math.hypot(r - top, rise)
        self.panels = [(0, seg)]                            # (the columns of each stretch whose u runs on)

    def radius(self, s):
        return self.r + (self.top - self.r) * s / self.length

    def at(self, i, s):
        a, t, r = 2 * math.pi * i / self.n, s / self.length, self.radius(s)
        return (self.x + r * math.cos(a), self.y + r * math.sin(a), self.z + self.rise * (t ** self.sag if t > 0 else t))

    def way(self, i):
        """the way out of the roof at a column, level"""
        a = 2 * math.pi * i / self.n
        return (math.cos(a), math.sin(a))

    def u(self, panel, i, s, butt):
        return 2 * math.pi * i / self.n * self.radius(butt)


class Hip:
    """a hipped roof over a rectangle: `P` puts (u, v, z) in the world, the eave's rectangle and height, how far it rises
    to the ridge; the corners rounded, less and less up the slope"""

    def __init__(self, P, u0, u1, v0, v1, z, rise, round_=0.55, ridge=0.22, bay=0.9, turn=4):
        self.P, self.c, self.z, self.rise = P, ((u0 + u1) / 2, (v0 + v1) / 2), z, rise
        self.a, self.b = (u1 - u0) / 2, (v1 - v0) / 2
        self.run = min(self.a, self.b) - ridge
        self.length = math.hypot(self.run, rise)
        self.rho = min(round_, min(self.a, self.b) * 0.45)
        cols, self.panels = [], []
        for q in range(4):                                  # front (towards -v), right, back, left; then each one's corner
            h = (self.a, self.b)[q % 2] - self.rho
            m = max(1, round(2 * h / bay))
            j0 = len(cols)
            cols += [("s", q, -h + 2 * h * j / m) for j in range(m + 1)]
            self.panels.append((j0, len(cols) - 1))
            self.panels.append((len(cols) - 1, len(cols) + turn - 1))
            cols += [("c", q, (j + 1) / turn) for j in range(turn - 1)]
        self.cols, self.n = cols, len(cols)

    def at(self, i, s):
        kind, q, p = self.cols[i % self.n]
        t = s / self.length
        ins = self.run * t
        ha, hb = max(self.a - ins, 0.02), max(self.b - ins, 0.02)
        rho = min(max(self.rho * (1 - t), 0.1), ha, hb)
        # (in the side's own frame: x along it, y out of it)
        hx, hy = (ha, hb) if q % 2 == 0 else (hb, ha)
        if kind == "s":
            x, y = min(max(p, -(hx - rho)), hx - rho), hy
        else:
            g = p * math.pi / 2
            x, y = hx - rho + rho * math.sin(g), hy - rho + rho * math.cos(g)
        # the side's frame turned to its place: front looks to -v, then round anticlockwise seen from above
        cu, cv = ((x, -y), (y, x), (-x, y), (-y, -x))[q]
        return self.P(self.c[0] + cu, self.c[1] + cv, self.z + self.rise * t)

    def way(self, i):
        """the way out of the roof at a column, level: its side's own, or round the corner"""
        kind, q, p = self.cols[i % self.n]
        g = p * math.pi / 2 if kind == "c" else 0.0
        x, y = math.sin(g), math.cos(g)
        cu, cv = ((x, -y), (y, x), (-x, y), (-y, -x))[q]
        a, b = self.P(*self.c, 0.0), self.P(self.c[0] + cu, self.c[1] + cv, 0.0)
        return (b[0] - a[0], b[1] - a[1])

    def along(self, i, s):
        """metres along its side, the side's middle 0"""
        kind, q, p = self.cols[i % self.n]
        t = s / self.length
        ins = self.run * t
        hx = (self.a, self.b)[q % 2] - ins
        rho = min(max(self.rho * (1 - t), 0.1), max(self.a - ins, 0.02), max(self.b - ins, 0.02))
        return min(max(p, -(hx - rho)), hx - rho) if kind == "s" else 0.0

    def u(self, panel, i, s, butt):
        if panel % 2 == 0:
            return 40.0 * panel + self.along(i, s)
        j0 = self.panels[panel][0]
        return 40.0 * panel + (i - j0) * 0.36 * max(0.25, 1 - butt / self.length)


def lay(roof, straw, name, low=False, thick=0.32, seed=1, bands=5, cap=True):
    """The roof's straw as an object `name`: its courses, their strips, the eave, the straw from below and the cap at its
    head. `low`: the plain form (a few bands with the courses drawn by the shader, one row of strips at the eave)."""
    ub, rnd = Laid(name), random.Random(seed)
    n = max(2, round(roof.length / COURSE))
    c = roof.length / n
    N = roof.n
    up = lambda p, dz: (p[0], p[1], p[2] + dz)

    def out(i):
        """the way out from the roof at a column, level"""
        a, b = roof.at(i, 0.0), roof.at(i, 0.3)
        d = Vector((a[0] - b[0], a[1] - b[1]))
        d.normalize()
        return d

    def looks(s, k=0.0, lean=0.0):
        """which way the roof looks at `s` up it, `k` of the way over to how a hanging fringe does; `lean`: how much less it
        climbs than the roof (a course's face does: its butts stand over the one below), a metre up it.
        Every band is told this and none is left to its own faces: where a side narrows to its hip its columns run together
        on one line, and the slivers between them look anywhere (dark flats beside every hip, seen from above, 22 Dec 2026)"""
        q, h, lo = [], 0.15, min(max(s, 0.0), roof.length - 0.15)
        for i in range(N):
            a, b = roof.at(i, lo), roof.at(i, lo + h)
            t = math.atan2(b[2] - a[2] - lean * h, max((a[0] - b[0]) * W[i][0] + (a[1] - b[1]) * W[i][1], 1e-6))
            t += (HANGS - t) * k
            q.append((W[i][0] * math.sin(t), W[i][1] * math.sin(t), math.cos(t)))
        return q

    def band(lo, hi, vlo, vhi, butt, slo, shi, m, wlo=None, whi=None):
        """a ring of quads between two rows of points, smooth round it; `wlo`, `whi`: the way they look, where not their own"""
        a, b = ub.verts(lo, wlo), ub.verts(hi, whi)
        for pi, (j0, j1) in enumerate(roof.panels):
            for j in range(j0, j1):
                k, k1 = j % N, (j + 1) % N
                if (Vector(hi[k]) - Vector(hi[k1])).length < 1e-4 and (Vector(lo[k]) - Vector(lo[k1])).length < 1e-4:
                    continue
                U = lambda i, s: roof.u(pi, i, s, butt)
                if (Vector(hi[k]) - Vector(hi[k1])).length < 1e-4:
                    ub.face([a[k], a[k1], b[k1]], [(U(j, slo), vlo), (U(j + 1, slo), vlo), (U(j + 1, shi), vhi)], m, True)
                else:
                    ub.face([a[k], a[k1], b[k1], b[k]], [(U(j, slo), vlo), (U(j + 1, slo), vlo), (U(j + 1, shi), vhi), (U(j, shi), vhi)], m, True)

    ring = lambda s, dz=0.0, J=None, H=None: [up(roof.at(i, s + (J[i] if J else 0.0)), dz + (H[i] if H else 0.0)) for i in range(N)]
    O = [out(i) for i in range(N)]
    W = [roof.way(i) for i in range(N)]
    move = lambda r, o, dz: [(p[0] + O[i].x * o, p[1] + O[i].y * o, p[2] + dz) for i, p in enumerate(r)]
    if low:
        m = max(2, math.ceil(n / bands))
        for k in range(m):
            a, b = n * k / m, n * (k + 1) / m
            band(ring(a * c, STEP), ring(b * c, STEP), a, b - 1e-3, (a + b) / 2 * c, a * c, b * c, straw.slope, looks(a * c), looks(b * c))
    else:
        # (the butts not quite in line, a course not quite level: what tells a thatcher's hand from a ruler's)
        for k in range(n):
            J = [rnd.uniform(-0.028, 0.028) if k else rnd.uniform(-0.012, 0.012) for _ in range(N)]
            H = [rnd.uniform(-0.007, 0.009) for _ in range(N)]
            s0, s1 = k * c, min((k + 1) * c + LAP, roof.length)
            lo, hi = ring(s0, STEP, J, H), ring(s1)
            band(lo, hi, k + 5e-4, k + 0.998, s0, s0, s1, straw.slope, looks(s0, 0.0, STEP / (s1 - s0)), looks(s1, 0.0, STEP / (s1 - s0)))
            if k:                                           # its butts' own face, then its strip, over the course below
                foot = ring(s0 + 0.015, -0.012, J)
                band(foot, ring(s0 + 0.004, STEP - 0.014, J, H), k + 2e-3, k + 0.17, s0, s0, s0, straw.butts, looks(s0, 1.0), looks(s0, 1.0))
                root = ring(s0 + 0.03, STEP * 0.92 + 0.004, J, H)
                tip = ring(s0 - HANG * c, STEP * 0.47 + 0.011, J)
                w = looks(s0)
                band(tip, root, k + TIP, k + HANG + 0.03 / COURSE, s0, s0 - HANG * c, s0 + 0.03, straw.strip, w, w)
    # ---- the eave: strips bent over its edge and hanging, two rows behind them, the cut ends in their shade
    e = ring(0.0, STEP)
    long = 2 * HANG * COURSE                                 # (a fringe's length: v's rest 0 to 0.4)
    band(move(e, 0.03, -0.035), move(ring(0.06, STEP * 0.85), 0.0, 0.006), HANG * (1 - 0.04 / long), HANG * (1 + 0.06 / long), 0.0, 0.0, 0.06, straw.fringe, looks(0.0, 0.2), looks(0.0))
    # (the plain form has the one row: it hangs over the cut ends by itself)
    band(move(e, 0.075, -0.24) if not low else move(e, 0.06, -thick - 0.06), move(e, 0.03, -0.035), TIP, HANG * (1 - 0.04 / long), 0.0, 0.0, 0.0, straw.fringe, looks(0.0, 0.4), looks(0.0, 0.2))
    if not low:
        band(move(e, 0.035, -0.33), move(e, -0.004, -0.09), 71.0 + TIP, 71.0 + HANG, 0.0, 0.0, 0.0, straw.fringe2)
        band(move(e, -0.03, -0.42), move(e, -0.045, -0.18), 72.0 + TIP, 72.0 + HANG, 0.0, 0.0, 0.0, straw.fringe2)
    band(move(e, -0.09, -thick), move(e, -0.02, -0.02), 0.0, 0.9, 0.0, 0.0, 0.0, straw.butts if low else straw.cut)
    # ---- from below
    m = max(1, round(n / 6))
    head = roof.length
    for k in range(m):
        a, b = head * k / m, head * (k + 1) / m
        lo, hi = ring(a, STEP - thick), ring(b, STEP - thick)
        if k == 0:
            lo = move(e, -0.09, -thick)
        band(lo, hi, a / COURSE, b / COURSE - 1e-3, (a + b) / 2, a, b, straw.under, looks(a), looks(b))
    # (its head, closed: over a cone's post, under a hip's ridge)
    top = [(x, y, z + 0.004) for x, y, z in ring(head, STEP - thick)]
    r = ub.verts(top)
    for i in range(1, N - 1):
        if (Vector(top[i]) - Vector(top[0])).cross(Vector(top[i + 1]) - Vector(top[0])).length > 1e-4:
            ub.face([r[0], r[i], r[i + 1]], [(top[0][0] + top[0][1], head / COURSE), (top[i][0] + top[i][1], head / COURSE), (top[i + 1][0] + top[i + 1][1], head / COURSE)], straw.under, True)
    if cap:
        _cap(ub, roof, straw, low, rnd)
    return ub.done()


def _cap(ub, roof, straw, low, rnd):
    """the head: a cone's tuft, bound once; a hip's ridge, straw laid over it both ways"""
    if isinstance(roof, Cone):
        t, z, q = roof.top, roof.z + roof.rise, min(1.0, roof.r / 5)
        N = 10 if low else 18
        prof = [(t + 0.3 * q, z - 0.24 * q, 91), (t * 0.55, z + 0.3 * q, 91.9), (t * 0.42, z + 0.42 * q, 92), (t * 0.62, z + 0.62 * q, 92.5), (0.05 * q, z + 0.86 * q, 93)]
        rows = [ub.verts([(roof.x + r * math.cos(2 * math.pi * k / N), roof.y + r * math.sin(2 * math.pi * k / N), h) for k in range(N)]) for r, h, _ in prof]
        for (r0, _, v0), (r1, _, v1), a, b in zip(prof, prof[1:], rows, rows[1:]):
            for k in range(N):
                k1, w = (k + 1) % N, 2 * math.pi * 0.35 / N
                ub.face([a[k], a[k1], b[k1], b[k]], [(k * w, v0 + 1e-3), ((k + 1) * w, v0 + 1e-3), ((k + 1) * w, v1 - 1e-3), (k * w, v1 - 1e-3)], straw.slope, True)
        if not low:
            r, h = t + 0.3 * q, z - 0.24 * q
            for (a0, h0, a1, h1, v) in ((r + 0.1, h - 0.17, r - 0.02, h + 0.05, 91.0 + TIP),):
                lo = ub.verts([(roof.x + a0 * math.cos(2 * math.pi * k / N), roof.y + a0 * math.sin(2 * math.pi * k / N), h0) for k in range(N)])
                hi = ub.verts([(roof.x + a1 * math.cos(2 * math.pi * k / N), roof.y + a1 * math.sin(2 * math.pi * k / N), h1) for k in range(N)])
                for k in range(N):
                    k1, w = (k + 1) % N, 2 * math.pi * 0.35 / N
                    ub.face([lo[k], lo[k1], hi[k1], hi[k]], [(k * w, v), ((k + 1) * w, v), ((k + 1) * w, v + 0.48), (k * w, v + 0.48)], straw.fringe, True)
        return
    # the ridge: along the longer side, between the hips' heads
    along_u = roof.a >= roof.b
    half = max(roof.a, roof.b) - roof.run + 0.16
    zr = roof.z + roof.rise
    pitch = roof.rise / roof.run
    n = max(2, round(2 * half / 0.8))
    w = 0.36
    J = [[rnd.uniform(-0.02, 0.02) for _ in range(n + 1)] for _ in range(2)]

    def P(x, y, z):
        return roof.P(roof.c[0] + (x if along_u else y), roof.c[1] + (y if along_u else x), z)
    xs = [-half + 2 * half * j / n for j in range(n + 1)]
    crest = [P(x, 0, zr + 0.13 + 0.012 * math.sin(3.1 * j)) for j, x in enumerate(xs)]
    side = Vector(P(0, 1, 0)) - Vector(P(0, 0, 0))
    lean = math.atan(pitch)
    look_ = lambda sg, t: [(sg * side.x * math.sin(t), sg * side.y * math.sin(t), math.cos(t))] * (n + 1)

    def put(pts, ways, uv, m, out=Vector((0, 0, 1))):
        """a face of the ridge, turned to look `out`: its two sides run the same way along it, so one of them comes out of
        the rows wound to look down, and was not drawn (every ridge had one side missing from above, 22 Dec 2026)"""
        if (Vector(pts[1]) - Vector(pts[0])).cross(Vector(pts[-1]) - Vector(pts[0])).dot(out) < 0:
            pts, ways, uv = pts[::-1], ways[::-1], uv[::-1]
        ub.face(ub.verts(pts, ways), uv, m, True)
    shape = []                                              # (each side's rows at the ridge's two ends)
    for q, sg in enumerate((-1, 1)):
        ways = [look_(sg, lean), look_(sg, lean), look_(sg, lean * 0.62), look_(sg, 0.0)]
        run = lambda d, dz: [P(x, sg * d, zr - max(d - 0.22, 0) * pitch + dz) for x in xs]
        rows = [run(w + 0.17, 0.0), run(w, 0.055), run(0.12, 0.105), crest]
        shape.append([[r[j] for r in rows[1:]] for j in (0, n)])
        vs = [80.0 + q, 80.0 + q + 0.4, 80.0 + q + 0.55, 80.0 + q + 0.99]
        for j in range(n):
            for k in range(1, 3):
                a, b = rows[k], rows[k + 1]
                v0, v1 = (82.0 + q + 1e-3, 82.0 + q + 0.3) if k == 1 else (82.0 + q + 0.3, 82.0 + q + 0.48)    # (over 0.5 the shader goes in under a next course)
                put([a[j], a[j + 1], b[j + 1], b[j]], [ways[k][j], ways[k][j + 1], ways[k + 1][j + 1], ways[k + 1][j]],
                    [(xs[j], v0), (xs[j + 1], v0), (xs[j + 1], v1), (xs[j], v1)], straw.slope)
            if not low:
                a, b = rows[0], [tuple(Vector(p) + Vector((0, 0, 0.012))) for p in rows[1]]
                put([a[j], a[j + 1], b[j + 1], b[j]], [ways[0][j]] * 4,
                    [(xs[j], 82.0 + TIP + q), (xs[j + 1], 82.0 + TIP + q), (xs[j + 1], 82.0 + q + HANG), (xs[j], 82.0 + q + HANG)], straw.fringe)
    # (its ends: the straw's cut face shuts each, and a fringe hangs from the ridge's end over the hip below)
    axis = Vector(P(1, 0, 0)) - Vector(P(0, 0, 0))
    for e, (sg, j) in enumerate(((-1, 0), (1, n))):
        out = axis * sg
        way = (out.x * math.sin(lean), out.y * math.sin(lean), math.cos(lean))
        L, R = shape[0][e], shape[1][e]
        z0 = L[0][2] - 0.1
        L, R = [(L[0][0], L[0][1], z0), *L], [(R[0][0], R[0][1], z0), *R]
        for k in range(3):
            pts = [L[k], R[k], R[k + 1], L[k + 1]] if k < 2 else [L[k], R[k], L[k + 1]]
            put(pts, [way] * len(pts), [(0.36 if p in R else -0.36, 0.9 * (p[2] - z0) / (L[3][2] - z0)) for p in pts], straw.butts if low else straw.cut, out)
        if low:
            continue
        half_ = [(y, z) for y, z in ((-w - 0.02, 0.055 - 0.14 * pitch), (-0.13, 0.112), (0.0, 0.14), (0.13, 0.112), (w + 0.02, 0.055 - 0.14 * pitch))]
        x1, long = xs[j] + sg * 0.12, 2 * HANG * COURSE
        foot = -(x1 * sg - half + 0.16) * pitch + STEP * 0.6    # (on the hip's own straw)
        # (bent over the ridge's end as the eave's strips are over theirs, so that none of the cut face shows above it)
        rows = [([P(x1 if abs(y) < w else xs[j] + sg * 0.06, y * 1.12, zr + foot - (0.0 if abs(y) < w else 0.05)) for y, _ in half_], TIP),
                ([P(xs[j] + sg * 0.014, y * 1.03, zr + z - 0.004) for y, z in half_], HANG * (1 - 0.03 / long)),
                ([P(xs[j] - sg * 0.07, y, zr + z + 0.013) for y, z in half_], HANG * (1 + 0.06 / long))]
        for (a, v0), (b, v1) in zip(rows, rows[1:]):
            for k in range(4):
                u0, u1 = half_[k][0], half_[k + 1][0]
                put([a[k], a[k + 1], b[k + 1], b[k]], [way] * 4,
                    [(u0, 84.0 + v0 + e), (u1, 84.0 + v0 + e), (u1, 84.0 + v1 + e), (u0, 84.0 + v1 + e)], straw.fringe, out + Vector((0, 0, 1)))
