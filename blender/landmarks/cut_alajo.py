"""The Alajo bridge, Accra: Nsawam Road (N6) over Obibini Street and the Accra-Nsawam railway, which run side by side at
the foot of the bank that rises east of the track: the deck on its precast girders, the pierced wall pier between the
street and the track, the abutment walls and their wing walls, the N6's crushed-rock embankment north-west of the
bridge, the bank east of the track, the parapets and railings, the posters.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_alajo.py

Kobina, 8 Nov 2026: "the bridge that passes over the Storm drain at Alajo ... is totally broken"; 14 Nov: "continue with
alajo". The pipeline lays the levels and grades the ground (earthworks.py site "alajo" -> blender/sites/cut-alajo.json:
the roads through the site with their levels, the bank east of the track, the N6's embankment faces, the terrain as the
game draws it); this script gives them their materials and builds the bridge on them.

References (docs/screens/interchanges/refs/alajo; Google Street View Aug 2024 under the deck, at the north mouth both
ways, from the south on Obibini Street, from the frontage road, from Bobby Morton Lane; the satellite):
- one deck for both carriageways, skewed about 47 degrees to the street, on closely spaced precast I-girders running
  along the N6 with cross beams over the supports, a deep plain fascia, a concrete upstand with a galvanised tube
  railing (posts and three rails); the concrete weathered brownish grey, darker under the deck;
- between the street and the track a wall pier of columns about 1.5 m wide, the openings between them about 4.6 m with
  their top corners chamfered, under a cap beam: trucks park in them, the track shows through; posters on every column;
- the west abutment a long plain cast wall about 5.5 m high under the girders, vertical form joints, a grimy foot,
  posters and graffiti, a small open drain along its foot; its wing walls run on along the street, retaining the
  embankment (precast ribbed panels at the north one);
- the east abutment a plain wall beyond the track; the bank east of the track grey crushed rock, grass along its top,
  a steel railing at its crest;
- north-west of the bridge the N6 on an embankment 4-5 m high of grey crushed rock with grass in patches, a W-beam
  guardrail at the carriageway's edge, a narrow footway and a steel railing on the crest;
- west of the street the land low and flat (the frontage road, trucks), the street and the track at its level;
- at the bridge's north-east corner a concrete wall along the bank's crest, posters on its face (from Bobby Morton Lane).
Left out: the billboards, the kiosks and parked trucks, the solar street lights.

Railing posts are instances (EXT_mesh_gpu_instancing). A low version (cut-alajo-low.glb) is drawn on Low and Medium and
is the game's collision (the registry's col "low"): the banks, the embankment, the walls (the crest's too), the deck as
one slab, the pier as one wall, solid 1.1 m parapets.
"""
import json
import math
import os
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402
import murals as M  # noqa: E402
import posters as PO  # noqa: E402

M_CUT = 2.7                     # the roads' level strip beyond their edge at this site (earthworks.py M_CUT0)
FILL_S, FILL_M = 1 / 1.5, 1.8   # the embankment as the site draws it (earthworks.py "alajo" fill_face): slope, shoulder
RAIL_HW = 1.6                   # the track's half width as the site cuts it ("alajo" rails hw)
DROP = 0.14                     # the deck's top under the road's level (the packs draw a bare deck 10 cm under it)
SLAB, GIRDER = 0.22, 1.1        # the deck slab; the girders under it
CAP = 1.0                       # the pier's cap beam
EVERY = 1.3                     # the girders' centres across the deck
PIER_T, COL_W, OPEN_W, CHAMFER = 0.8, 1.5, 4.6, 0.85
ROCK_UV = 1.0                   # crushed rock (the gravel finish): texture coordinates in metres along the bank
ROCK_UP = 1.8                   # ... and up it, per metre of height (its slope's length at 1:1.5)
R_ROCK = 130.0                  # the embankment's crushed rock this far from the crossing (a patchy edge 30 m wide); grass
                                # beyond, north-west along Nshonma Tata Lane (Street View Aug 2024 from the lane: bushy grass)
FILL_LIFT = 0.3                 # the embankment's face at least this far over the site's terrain (the game's ground by a road can stand higher)
CAP_DROP = 0.12                 # the east approach's cap under the decks' design: the game draws a deck 0.1 m under it (src/gen/roadKinds.ts DECK_DROP)
CAP_UV = 5.0                    # ... its gravel fine (chippings of about 2 cm): at the bank's scale it read as cobbles beside the road


class Line:
    """a polyline in plan: the distance and station of a point's nearest point on it, the point at a station"""

    def __init__(self, pts):
        self.p = [(float(p[0]), float(p[1])) for p in pts]
        self.acc = [0.0]
        for i in range(len(self.p) - 1):
            self.acc.append(self.acc[-1] + math.dist(self.p[i], self.p[i + 1]))

    def near(self, x, y):
        best = (1e18, 0.0, 0)
        for i in range(len(self.p) - 1):
            (ax_, ay_), (bx_, by_) = self.p[i], self.p[i + 1]
            dx, dy = bx_ - ax_, by_ - ay_
            ll = dx * dx + dy * dy or 1e-12
            k = max(0.0, min(1.0, ((x - ax_) * dx + (y - ay_) * dy) / ll))
            d2 = (ax_ + dx * k - x) ** 2 + (ay_ + dy * k - y) ** 2
            if d2 < best[0]:
                best = (d2, self.acc[i] + k * math.sqrt(ll), i)
        return math.sqrt(best[0]), best[1]

    def at(self, s):
        s = max(0.0, min(self.acc[-1], s))
        for i in range(len(self.p) - 1):
            if s <= self.acc[i + 1] or i == len(self.p) - 2:
                k = (s - self.acc[i]) / ((self.acc[i + 1] - self.acc[i]) or 1.0)
                return (self.p[i][0] + (self.p[i + 1][0] - self.p[i][0]) * k, self.p[i][1] + (self.p[i + 1][1] - self.p[i][1]) * k)


def lerp(a, b, k):
    return a + (b - a) * k


def refine(VV, tris, maxlen, mids=None):
    """Triangles (index triples into the point list VV, which grows) split until no edge is longer than maxlen in
    plan. Whether an edge is split depends on the edge alone and its midpoint is shared, so two triangles that share
    an edge split it the same way: no cracks when the new points are moved (sets refined one after another share
    `mids`)."""
    mids = {} if mids is None else mids

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in mids:
            p, q = VV[a], VV[b]
            VV.append(tuple((p[i] + q[i]) / 2 for i in range(3)))
            mids[k] = len(VV) - 1
        return mids[k]

    out, stack = [], list(tris)
    while stack:
        t = stack.pop()
        ring = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            ring.append(a)
            if math.dist(VV[a][:2], VV[b][:2]) > maxlen or (min(a, b), max(a, b)) in mids:
                ring.append(-1 - mid(a, b))                     # (a midpoint: marked negative; an edge another set split is split here too)
        if len(ring) == 3:
            out.append(t)
            continue
        r = [(-1 - v) if v < 0 else v for v in ring]
        isn = [v < 0 for v in ring]
        n = len(r)
        if n == 4:                                              # one edge split: a fan from its midpoint
            i = isn.index(True)
            kids = [(r[i], r[(i + 1) % 4], r[(i + 2) % 4]), (r[i], r[(i + 2) % 4], r[(i + 3) % 4])]
        elif n == 5:                                            # two: the corner between them, and the rest
            i = next(j for j in range(5) if isn[j] and isn[(j + 2) % 5])
            kids = [(r[i], r[(i + 1) % 5], r[(i + 2) % 5]), (r[(i + 2) % 5], r[(i + 3) % 5], r[(i + 4) % 5]), (r[i], r[(i + 2) % 5], r[(i + 4) % 5])]
        else:                                                   # all three: the corners and the middle
            kids = [(r[0], r[1], r[5]), (r[1], r[2], r[3]), (r[3], r[4], r[5]), (r[1], r[3], r[5])]
        stack.extend(kids)
    return out


def open_edges(tris):
    """the edges of a triangle set that only one triangle has: (a, b, the triangle)"""
    cnt = {}
    for t in tris:
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            cnt.setdefault((min(a, b), max(a, b)), []).append((a, b, t))
    return [v[0] for v in cnt.values() if len(v) == 1]


def seal(VV, tris, tz, avoid, rise=1.5, most=10.0, skirt=True):
    """Close a ground mesh down onto the terrain: from every edge only one of its triangles has (an edge the site cut, a
    face's toe) that stands over the terrain as drawn, a rim out and down to just under the terrain, as steep as a bank
    (`rise` m out per m down, up to `most`); where that would lie on a road (`avoid`), a skirt straight down. The rims
    share their outer points, so they close round corners. Returns (quads as point lists, the triangle each edge is
    from), oriented to face up and out."""
    E = open_edges(tris)
    acc = {}
    for a, b, t in E:
        pa, pb = VV[a], VV[b]
        o = VV[[j for j in t if j not in (a, b)][0]]
        ex, ey = pb[0] - pa[0], pb[1] - pa[1]
        L = math.hypot(ex, ey)
        if L < 1e-6:
            continue
        nx, ny = ey / L, -ex / L
        if (o[0] - pa[0]) * nx + (o[1] - pa[1]) * ny > 0:
            nx, ny = -nx, -ny
        for v in (a, b):
            s = acc.setdefault(v, [0.0, 0.0])
            s[0] += nx
            s[1] += ny
    outer, high = {}, {}
    for v, (nx, ny) in acc.items():
        L = math.hypot(nx, ny) or 1.0
        nx, ny = nx / L, ny / L
        p = VV[v]
        h = p[2] - tz(p[0], p[1])
        high[v] = h
        w = max(0.3, min(most, rise * h))
        if L < 1.2:                                           # (a sharp corner: its edges' normals cancel, the rim fans out)
            w = min(w, 0.8)
        q = (p[0] + nx * w, p[1] + ny * w)
        if avoid(*q) or avoid(p[0] + nx * 0.3, p[1] + ny * 0.3):
            if not skirt:
                continue                                      # (by a road: no rim and no skirt, the edge is the road's)
            q = (p[0] + nx * 0.06, p[1] + ny * 0.06)
        outer[v] = (q[0], q[1], min(p[2], tz(*q)) - 0.12)
    quads = []
    for a, b, t in E:
        if a not in outer or b not in outer or max(high[a], high[b]) < 0.04:
            continue
        P = [VV[a], VV[b], outer[b], outer[a]]
        if math.dist(P[2][:2], P[3][:2]) > 3.0 * math.dist(P[0][:2], P[1][:2]) + 2.0:
            continue                                          # (a sliver from crossing corners)
        if math.dist(P[0][:2], P[1][:2]) < 0.6 and max(high[a], high[b]) > 1.0:
            continue                                          # (a spike from a short edge high over the ground)
        area = sum(P[i][0] * P[(i + 1) % 4][1] - P[(i + 1) % 4][0] * P[i][1] for i in range(4))
        quads.append((P if area > 0 else P[::-1], t))
    return quads


def tube(b, a, c, r, mat):
    """a square tube from a to c (3D), r its half side: a rail that shows from any side"""
    dx, dy = c[0] - a[0], c[1] - a[1]
    h = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / h * r, dx / h * r                       # across, horizontal
    P = lambda p, sx, sz: (p[0] + nx * sx, p[1] + ny * sx, p[2] + r * sz)
    mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2)
    for (s0, z0), (s1, z1) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        C.out(b, [P(a, s0, z0), P(c, s0, z0), P(c, s1, z1), P(a, s1, z1)], mat, mid)


def build(low: bool) -> None:
    A.reset()
    import bpy
    # (ALAJO_SITE: a scratch run's site file instead of blender/sites/cut-alajo.json, to build against it)
    S = json.load(open(os.environ["ALAJO_SITE"])) if os.environ.get("ALAJO_SITE") else A.site("cut-alajo")
    # (ALAJO_ANCHOR "x,y": the anchor the game places the model at, when it is not yet the site's (a preview before the
    # registry is regenerated): everything the model reads is moved to be relative to it)
    if os.environ.get("ALAJO_ANCHOR"):
        gx, gy = (float(v) for v in os.environ["ALAJO_ANCHOR"].split(","))
        sx, sy = S["anchor"][0] - gx, S["anchor"][1] - gy
        mv = lambda p: [p[0] + sx, p[1] + sy, *p[2:]]
        for r in S["roads"]:
            r["pts"] = [mv(p) for p in r["pts"]]
        S["slopes"]["v"] = [mv(p) for p in S["slopes"]["v"]]
        if S.get("fill"):
            S["fill"]["v"] = [mv(p) for p in S["fill"]["v"]]
            if S["fill"].get("walls"):
                S["fill"]["walls"] = [[w[0] + sx, w[1] + sy, w[2], w[3] + sx, w[4] + sy, *w[5:]] for w in S["fill"]["walls"]]
        S["bridge"]["rails"] = {k: [[mv(p) for p in line] for line in v] for k, v in S["bridge"]["rails"].items()}
        S["terrain"]["x0"] += sx
        S["terrain"]["y0"] += sy
        if S.get("parapet"):
            S["parapet"]["line"] = [mv(p) for p in S["parapet"]["line"]]
        for P_ in S.get("parapets", []):
            P_["line"] = [mv(p) for p in P_["line"]]
        if S["terrain"].get("extra"):
            S["terrain"]["extra"]["x0"] += sx
            S["terrain"]["extra"]["y0"] += sy
        for M_ in S.get("medians", []):
            M_["top"] = [mv(p) for p in M_["top"]]
        # (the walls' file is read against the anchor the model is placed at)
        S["anchor"] = [gx, gy]
        S["anchor"] = [gx, gy]
    rng = random.Random(7)
    ROCK = A.op("gravel", "#7b7974", rough=0.97, wear=0.2)              # crushed rock on the banks and the embankment
    TURF = A.op("turf", "#706a4a", rough=0.97, wear=0.0)                # (dry khaki-olive as Street View sv36 has the bank; #6c7148 read lime in the sun)
    DIRT = A.op("gravel", "#857d70", rough=0.97, wear=0.3)               # beside the roads: a gravel shoulder (a flat render read as plaster)
    CAPG = A.op("gravel", "#57534e", rough=0.97, wear=0.4)               # the east approach's fill top: dark, where it shows between decks
    WALL = A.op("concrete", "#8f8370", rough=0.93, wear=0.85)            # the abutments: cast, weathered brownish grey
    GRIME = A.op("concrete", "#5e5649", rough=0.95, wear=0.9)            # their feet, black with dirt
    JOINT = A.op("concrete", "#6c6354", rough=0.95, wear=0.6)            # form joints
    SOFFIT = A.op("concrete", "#6c6457", rough=0.95, wear=0.5)
    GIRD = A.op("concrete", "#837868", rough=0.93, wear=0.6)
    FASCIA = A.op("concrete", "#9a8e7b", rough=0.92, wear=0.75)
    PIERC = A.op("concrete", "#8d816e", rough=0.93, wear=0.9)
    RIB = A.op("precast", "#968b78", rough=0.9, wear=0.7)                # the north wing wall's ribbed panels
    FOOT = A.op("render", "#9e978a", rough=0.95, wear=0.7)               # the embankment's footway, the drain's sides
    DRAIN = A.op("concrete", "#4c4a45", rough=0.95, wear=0.5)
    STEEL = A.op("metal", "#aeb2b3", rough=0.5, metal=0.7, wear=0.4)     # galvanised tube railings, the guardrail
    PARA = A.op("concrete", "#77726a", rough=0.95, wear=0.95)            # the north-east corner's curved wall: dark, weathered grey
    LANEG = A.op("turf", "#5f6a3c", rough=0.97, wear=0.0)               # the N6's bank over Nshonma Tata Lane: green (Street View Aug 2024, bushy)
    PMATS = PO.materials(A)
    posts = []
    # (Kobina, 17 Nov 2026, of the embankment's guardrail and the railings behind it and on the bank's crest: "replace
    # with guard rail walls" and "a metal barrier ... make a new wall type for it and use it to replace what you did in
    # the model": they are the game's walls now (WALL_MAT guardrail and barrier, laid in world.json). Their lines go out
    # to <out>/alajo-walls.json; ALAJO_RAILS_IN_MODEL=1 draws them in the model as before)
    in_model = os.environ.get("ALAJO_RAILS_IN_MODEL") == "1"
    wall_lines = {"anchor": S["anchor"], "datum": S.get("datum", 0.0), "guard": [], "barrier": [], "walk": []}
    post = None if low else A.template_mesh("alj_post", C.box_tris(-0.03, -0.03, 0.0, 0.03, 0.03, 1.0), STEEL)
    gpost = None if low else A.template_mesh("alj_gpost", C.box_tris(-0.07, -0.05, -0.3, 0.07, 0.05, 0.75), STEEL)

    # ------------------------------------------------------------------------------------------ the site's data
    T = S["terrain"]
    tn, tst, tx0, ty0, TZ = T["n"], T["step"], T["x0"], T["y0"], T["z"]

    TE = T.get("extra")                                   # (the site's second grid, round the embankment north-west)

    def tz(x, y):
        """the terrain as the game draws it (bilinear on the site's 2 m grid, or on its `extra` one out of that)"""
        if TE is not None and not (tx0 <= x <= tx0 + tst * (tn - 1) and ty0 <= y <= ty0 + tst * (tn - 1)):
            ex_, ey_ = (x - TE["x0"]) / TE["step"], (y - TE["y0"]) / TE["step"]
            nx_, ny_ = TE["nx"], TE["ny"]
            if 0.0 <= ex_ <= nx_ - 1 and 0.0 <= ey_ <= ny_ - 1:
                i, j = max(0, min(nx_ - 2, int(math.floor(ex_)))), max(0, min(ny_ - 2, int(math.floor(ey_))))
                a, c = ex_ - i, ey_ - j
                Z = TE["z"]
                return lerp(lerp(Z[j * nx_ + i], Z[j * nx_ + i + 1], a), lerp(Z[(j + 1) * nx_ + i], Z[(j + 1) * nx_ + i + 1], a), c)
        fx, fy = (x - tx0) / tst, (y - ty0) / tst
        i, j = max(0, min(tn - 2, int(math.floor(fx)))), max(0, min(tn - 2, int(math.floor(fy))))
        a, c = max(0.0, min(1.0, fx - i)), max(0.0, min(1.0, fy - j))
        z00, z10, z01, z11 = TZ[j * tn + i], TZ[j * tn + i + 1], TZ[(j + 1) * tn + i], TZ[(j + 1) * tn + i + 1]
        return lerp(lerp(z00, z10, a), lerp(z01, z11, a), c)

    roads = S["roads"]
    street = [r for r in roads if r["under"] and not r.get("rail")]
    rail = [r for r in roads if r.get("rail")]
    over = [(Line(r["pts"]), r) for r in roads if r["over"]]
    HW = max(r["hw"] for r in street)

    # the street's direction under the bridge (u, northwards: the piece of it the deck crosses, end to end; north of the
    # deck it bends away north-west) and east of it (e, towards the track)
    under = min(street, key=lambda r: Line([p[:2] for p in r["pts"]]).near(0.0, 0.0)[0])
    (ax_, ay_), (bx_, by_) = under["pts"][0][:2], under["pts"][-1][:2]
    L_ = math.hypot(bx_ - ax_, by_ - ay_)
    u = ((bx_ - ax_) / L_, (by_ - ay_) / L_)
    if u[1] < 0:
        u = (-u[0], -u[1])
    e = (u[1], -u[0])
    k_ = -(ax_ * u[0] + ay_ * u[1])
    O = (ax_ + u[0] * k_, ay_ + u[1] * k_)               # the street's centre line, nearest the anchor
    SD = lambda x, y: ((x - O[0]) * u[0] + (y - O[1]) * u[1], (x - O[0]) * e[0] + (y - O[1]) * e[1])
    XY = lambda s, d: (O[0] + u[0] * s + e[0] * d, O[1] + u[1] * s + e[1] * d)
    FR = (O, u, e)                                       # the street's frame for Builder.obox: s along, d east
    PF = lambda s, d, z: (*XY(s, d), z)

    rail_l = Line([p[:2] for p in rail[0]["pts"]])
    rail_z = lambda x, y: interp_line(rail[0]["pts"], rail_l, x, y)
    # where the supports stand (d, metres east of the street's centre line), parallel to the street
    rd = [SD(*p[:2])[1] for p in rail[0]["pts"] if abs(SD(*p[:2])[0]) < 20.0]
    dR = sum(rd) / len(rd)
    dW = -(HW + M_CUT)                                   # the west abutment's face: the street's level strip's edge
    dE = dR + RAIL_HW + M_CUT                             # the east abutment's face: the track's
    dP = HW + M_CUT + 0.5                                 # the pier wall: at the back of the street's walk (Street View)

    # the deck's edges: the two parapet lines (site rails "outer"), as s along the street at each d, with their levels
    par = []
    for line in S["bridge"]["rails"]["outer"]:
        q = sorted((SD(p[0], p[1])[1], SD(p[0], p[1])[0], p[2]) for p in line)
        par.append(q)
    s_at = lambda q, d: interp([a for a, _, _ in q], [b for _, b, _ in q], d)
    z_at = lambda q, d: interp([a for a, _, _ in q], [c for _, _, c in q], d)
    par.sort(key=lambda q: s_at(q, 0.0))
    pS, pN = par                                          # the south-west parapet (lower s), the north-east one
    sS, sN = (lambda d: s_at(pS, d)), (lambda d: s_at(pN, d))
    zroad = lambda d, f: lerp(z_at(pS, d), z_at(pN, d), f)  # the road's level across the deck (f 0 at pS, 1 at pN)
    # the N6's direction (along its parapets)
    _a, _b = XY(sS(-20.0), -20.0), XY(sS(20.0), 20.0)
    _l = math.hypot(_b[0] - _a[0], _b[1] - _a[1])
    n6 = ((_b[0] - _a[0]) / _l, (_b[1] - _a[1]) / _l)
    # the deck's width square to the N6 (for the girders' spacing)
    slope_s = (sS(10.0) - sS(-10.0)) / 20.0               # the parapets' s per metre of d: the skew
    width = abs(sN(0.0) - sS(0.0)) / math.sqrt(1 + slope_s * slope_s)

    def over_near(x, y):
        """the nearest carriageway above: (distance from its edge, its level there)"""
        best = (1e9, 0.0)
        for ln, r in over:
            d_, s_ = ln.near(x, y)
            if d_ - r["hw"] < best[0]:
                best = (d_ - r["hw"], interp(ln.acc, [p[2] for p in r["pts"]], s_))
        return best

    def in_fill(x, y):
        """whether a point lies on the embankment the site draws"""
        for (ax_, ay_), (bx_, by_), (cx_, cy_) in ftri2:
            if x < min(ax_, bx_, cx_) or x > max(ax_, bx_, cx_) or y < min(ay_, by_, cy_) or y > max(ay_, by_, cy_):
                continue
            d1 = (bx_ - ax_) * (y - ay_) - (by_ - ay_) * (x - ax_)
            d2 = (cx_ - bx_) * (y - by_) - (cy_ - by_) * (x - bx_)
            d3 = (ax_ - cx_) * (y - cy_) - (ay_ - cy_) * (x - cx_)
            if (d1 >= 0 and d2 >= 0 and d3 >= 0) or (d1 <= 0 and d2 <= 0 and d3 <= 0):
                return True
        return False

    def fill_top(x, y):
        """the embankment's surface as the site draws it (earthworks.py Fm)"""
        ed, z = over_near(x, y)
        return z - FILL_S * max(0.0, ed - FILL_M)

    street_l = [(Line([p[:2] for p in r["pts"]]), r["hw"]) for r in street]

    def on_road(x, y):
        """whether a point lies on a road or the track (a rim laid there would cover it)"""
        if rail_l.near(x, y)[0] < RAIL_HW + 0.3:
            return True
        for ln, hw in street_l:
            if ln.near(x, y)[0] < hw + 0.4:
                return True
        return any(ln.near(x, y)[0] < r["hw"] + 0.3 for ln, r in over)

    def in_approach(x, y):
        """inside the ground the east approach walls in (the pipeline's `approach` rings): no rims there, the fill's cap
        and walls stand over it (rims down to the low ground behind the abutment fanned out in spikes)"""
        for fill in S.get("approach", ()):
            ring = fill["ring"]
            inside, n_ = False, len(ring)
            for i in range(n_):
                (xa, ya), (xb, yb) = ring[i][:2], ring[(i + 1) % n_][:2]
                if (ya > y) != (yb > y) and x < xa + (y - ya) * (xb - xa) / (yb - ya):
                    inside = not inside
            if inside:
                return True
        return False

    # ------------------------------------------------------------------------------------------ the bank east of the track
    V = [tuple(p) for p in S["slopes"]["v"]]
    tris = lambda key: [tuple(S["slopes"][key][i:i + 3]) for i in range(0, len(S["slopes"][key]), 3)]
    rock_t, grass_t = tris("rock"), tris("grass")
    # (the rock faces split to 2.5 m, and the ground on top where it shares their edges, so they can be lifted over the
    # terrain where it stands higher: where the track's level ground is narrow the terrain comes up close under them)
    V = list(V)
    mids_b = {}
    rock_t = refine(V, rock_t, 2.5, mids_b)
    grass_t = refine(V, grass_t, 1e9, mids_b)
    # (the bank's crest: the edges between a rock face and the ground on top, as the site laid them, before any of its
    # triangles are left out below; a wall or railing goes on those only, never on an edge the leaving out made)
    _ek = lambda a, c: (min(a, c), max(a, c))
    crest_e = {_ek(t[i], t[(i + 1) % 3]) for t in grass_t for i in range(3)} & \
              {_ek(t[i], t[(i + 1) % 3]) for t in rock_t for i in range(3)}
    mid3 = lambda t: tuple(sum(V[j][k] for j in t) / 3 for k in range(3))
    # (the ground the site lays behind its banks lies at the road's level under the deck and along the N6: the road's own
    # fill, not ground; it would cover the road)
    # (beside and under the N6 the ground the site lays is brought down to just under the road's edge, rising back to
    # its own level within 4 m: at its own level it covered the road, and left out it left the road's edge over a drop)
    # (and the ground on top of the bank that is only the junction's own, near its roads and within a metre and a half
    # of their level, is left to the terrain, which is graded to those roads: laid over it, it stood as gravel aprons)
    def junction_ground(t):
        m = mid3(t)
        ed, zr = over_near(m[0], m[1])
        return ed < 12.0 and abs(m[2] - zr) < 1.5
    grass_t = [t for t in grass_t if not junction_ground(t)]
    for j in {j for t in rock_t + grass_t for j in t}:
        x_, y_, z_ = V[j]
        ed, zr = over_near(x_, y_)
        if ed < 4.0:
            V[j] = (x_, y_, min(z_, zr - 0.25 + max(0.0, ed) * 0.6))
    # (18 Nov, Kobina's shot behind the poster wall: "the ground here should be level ... not bumpy". The site laid the
    # ground on top of the bank behind the north-east corner's tall wall at the road's old level, ~1 m over the lane as
    # it runs down there: a hump of turf and a rock pile between the wall and the bank's edge. Behind a tall wall, out
    # to 12 m, the ground comes down to the walk's level at the nearest point of its line, level across; the bank's face
    # beyond it falls from there. Rock left lying flat on it is drawn as the ground)
    behind_ = []
    for P_ in S.get("parapets", []):
        ti_ = P_.get("tall", 0)
        if ti_ >= len(P_["line"]) - 1:
            continue
        behind_ += [(P_["line"][i], P_["line"][i + 1], P_["out"][i]) for i in range(ti_, len(P_["line"]) - 1)]

    def behind_wall(x, y):
        best = None
        for a_, b_, o_ in behind_:
            ex_, ey_ = b_[0] - a_[0], b_[1] - a_[1]
            t_ = max(0.0, min(1.0, ((x - a_[0]) * ex_ + (y - a_[1]) * ey_) / (ex_ * ex_ + ey_ * ey_ or 1e-9)))
            px_, py_ = a_[0] + ex_ * t_, a_[1] + ey_ * t_
            d_ = (x - px_) * o_[0] + (y - py_) * o_[1]
            if 0.0 < d_ < 12.0 and math.hypot(x - px_, y - py_) < d_ + 0.5:
                z_ = a_[2] + (b_[2] - a_[2]) * t_ + 0.1
                if best is None or d_ < best[0]:
                    best = (d_, z_)
        return best
    flat_ = set()
    for j in {j for t in rock_t + grass_t for j in t}:
        x_, y_, z_ = V[j]
        bw_ = behind_wall(x_, y_)
        if bw_ and z_ > bw_[1]:
            V[j] = (x_, y_, bw_[1])
            flat_.add(j)
    if flat_:
        lay_ = [t for t in rock_t if all(j in flat_ for j in t)]
        if lay_:
            rock_t = [t for t in rock_t if not all(j in flat_ for j in t)]
            grass_t = grass_t + lay_
        print(f"alajo: {len(flat_)} ground points behind the tall walls brought to the walk's level, {len(lay_)} rock faces laid as ground", flush=True)
    # (the bank is the track's east one: west of it, towards the street, the land is low and flat; the site's few faces
    # there are the low land laid a little over the track's level)
    def east_of_rail(x, y):
        _d, s_ = rail_l.near(x, y)
        a = rail_l.at(s_ - 0.5)
        b = rail_l.at(s_ + 0.5)
        return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0.0      # (right of the track's direction)
    rock_t = [t for t in rock_t if east_of_rail(*mid3(t)[:2])]
    # (the ground the site lays behind the banks only east of the track: west of it, between the track and the street,
    # it is the low land a little over the terrain's level ground, which the terrain draws; east of it all of it,
    # the plateau's ground over the terrain's graded slope: a piece left out there left a cliff to the terrain)
    grass_t = [t for t in grass_t if east_of_rail(*mid3(t)[:2])]
    # (nor any of it in the deck's opening: under it the street and the track are open)
    def at_deck(m):
        s_, d_ = SD(m[0], m[1])
        return dW - 6.0 < d_ < dE + 6.0 and sS(d_) - 2.5 < s_ < sN(d_) + 2.5

    def in_opening(m):
        s_, d_ = SD(m[0], m[1])
        return dW < d_ < dE and sS(d_) < s_ < sN(d_)
    grass_t = [t for t in grass_t if not in_opening(mid3(t))]
    # (17 Nov, the look ring at the south-east walk: a few of the site's ground-on-top triangles run from the street's
    # level up to the crest, 4 to 7 m in one face; drawn as turf they stood as an olive sheet out of the rock. Ground
    # that steep is the bank's face: drawn as rock, the same faces, so no edge is opened for a rim)
    def steep_(t):
        p, q, r = (V[j] for j in t)
        zs_ = (p[2], q[2], r[2])
        ux, uy, uz, vx, vy, vz = q[0] - p[0], q[1] - p[1], q[2] - p[2], r[0] - p[0], r[1] - p[1], r[2] - p[2]
        nx_, ny_, nz_ = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        return max(zs_) - min(zs_) > 2.0 and abs(nz_) < 0.85 * math.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_)
    steep_g = [t for t in grass_t if steep_(t)]
    if steep_g:
        grass_t = [t for t in grass_t if not steep_(t)]
        rock_t = rock_t + steep_g
        print(f"alajo: {len(steep_g)} steep ground faces drawn as the bank's rock", flush=True)

    def wind_up(t, VV=V):
        p, q, r = (VV[j] for j in t)
        return t if (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0 else (t[0], t[2], t[1])

    def rock_uv(p):
        """crushed rock's coordinates: metres along the track (or the road the face stands over) and up the face"""
        d_, s_ = rail_l.near(p[0], p[1])
        # (up the face as the distance up the slope: across the track and up together; by the height alone the stones
        # stretched to scales where the rock lies flat, at the bank's top and its corners by the deck)
        return (s_ * ROCK_UV, math.hypot(max(0.0, d_ - RAIL_HW), max(0.0, p[2] - rail_z(p[0], p[1]))) * ROCK_UV)

    # (over the terrain wherever it stands higher, but by the roads above, where the ground is brought under the road)
    lifted = {}
    for j in {j for t in rock_t + grass_t for j in t}:
        x_, y_, z_ = V[j]
        if over_near(x_, y_)[0] > 4.0:
            t_ = tz(x_, y_) + 0.04
            if t_ > z_:
                V[j] = (x_, y_, t_)
            lifted[j] = True
    for _pass in range(3):                                # (and where the terrain's cells fold between a face's corners)
        lift = {}
        for t in rock_t:
            if not all(j in lifted for j in t):
                continue
            a_, b_, c_ = (V[j] for j in t)
            ex_ = 0.0
            for w0, w1, w2 in ((1 / 3, 1 / 3, 1 / 3), (0.5, 0.5, 0.0), (0.0, 0.5, 0.5), (0.5, 0.0, 0.5)):
                x_ = a_[0] * w0 + b_[0] * w1 + c_[0] * w2
                y_ = a_[1] * w0 + b_[1] * w1 + c_[1] * w2
                z_ = a_[2] * w0 + b_[2] * w1 + c_[2] * w2
                ex_ = max(ex_, tz(x_, y_) + 0.04 - z_)
            if ex_ > 0.005:
                for j in t:
                    lift[j] = max(lift.get(j, 0.0), ex_)
        if not lift:
            break
        for j, dz_ in lift.items():
            V[j] = (V[j][0], V[j][1], V[j][2] + dz_)
    # (where triangles were left out, and at the toes, the edges stand over the terrain: rims down onto it)
    rock_set = set(rock_t)
    bank_rims = seal(V, rock_t + grass_t, tz, lambda x, y: on_road(x, y) or in_approach(x, y), skirt=False)
    if low:
        rim_tris = [tri for P, _t in bank_rims for tri in ((P[0], P[1], P[2]), (P[0], P[2], P[3]))]
        ob = bpy.data.objects.new("alj-banks", A.template_mesh("alj_banks", [tuple(V[j] for j in wind_up(t)) for t in rock_t + grass_t] + rim_tris, ROCK))
        bpy.context.scene.collection.objects.link(ob)
    else:
        ub = M.UVBuilder("alj-banks-rock")
        # (north of the bridge the bank's faces are grassed, crushed rock only within 25 m of the deck: Street View
        # from the north mouth; south of it all crushed rock)
        grassed = lambda t: (lambda m: SD(m[0], m[1])[0] > sN(SD(m[0], m[1])[1]) + 25.0)(mid3(t))
        for t in rock_t:
            if grassed(t):
                continue
            t = wind_up(t)
            ub.face([V[j] for j in t], [rock_uv(V[j]) for j in t], ROCK)
        # (the ground on top of the bank: grass, but dirt within a metre and a half of the roads over it: the game grows
        # grass blades on the turf finish, and they stand up through a road laid on it)
        near_road = lambda t: over_near(*mid3(t)[:2])[0] < 1.5
        dirt_t = [t for t in grass_t if near_road(t)]
        grass_t = [t for t in grass_t if not near_road(t)]
        rims = {"grass": [], "verge": []}
        for P, t in bank_rims:
            if t in rock_set and not grassed(t):
                ub.face(P, [rock_uv(p) for p in P], ROCK)
            else:
                m_ = tuple(sum(p[k] for p in P) / 4 for k in range(3))
                if over_near(m_[0], m_[1])[0] < 1.5:
                    ub.face(P, [rock_uv(p) for p in P], DIRT)
                else:
                    rims["grass"] += [(P[0], P[1], P[2]), (P[0], P[2], P[3])]
        # (the shoulder by the roads: gravel, with the crushed rock's coordinates)
        for t in dirt_t:
            t = wind_up(t)
            ub.face([V[j] for j in t], [rock_uv(V[j]) for j in t], DIRT)
        ub.done()
        grass_t = grass_t + [t for t in rock_t if grassed(t)]
        for name, ts, mat in (("grass", grass_t, TURF),):
            if ts or rims[name]:
                ob = bpy.data.objects.new(f"alj-banks-{name}", A.template_mesh(f"alj_banks_{name}", [tuple(V[j] for j in wind_up(t)) for t in ts] + rims[name], mat))
                bpy.context.scene.collection.objects.link(ob)

    # ------------------------------------------------------------------------------------------ the N6's embankment
    F = S.get("fill")
    FV, ftri2 = [], []
    if F:
        FV = [tuple(p) for p in F["v"]]
        ftris = lambda key: [tuple(F[key][i:i + 3]) for i in range(0, len(F[key]), 3)]
        ftri2 = [tuple(FV[j][:2] for j in t) for key in ("slope", "shoulder") for t in ftris(key)]
        # (the site's faces are up to 10 m across and the terrain's 7.8 m cells cross them: split to 2 m and lifted
        # over the terrain where it stands higher, they cover it; and left off the street and the track at the toe,
        # where the frontage road runs along it)
        mids = {}
        parts = {key: refine(FV, [wind_up(t, FV) for t in ftris(key)], 4.0 if low else 2.0, mids) for key in ("slope", "shoulder")}
        used = {j for ts in parts.values() for t in ts for j in t}
        # (by Nshonma Tata Lane the face's toe runs on into the ground (the site's fill "dive"): not lifted, the ground
        # takes it as it lies)
        dive = set(F.get("dive", ()))
        grown_ = True
        while grown_ and dive:                               # (and the points the refining put between two such)
            grown_ = False
            for (ea_, eb_), vm_ in mids.items():
                if vm_ not in dive and ea_ in dive and eb_ in dive:
                    dive.add(vm_)
                    grown_ = True
        # (0.3 m over the terrain, not 4 cm: the game levels the ground under the frontage road's surfaces, and by its
        # toe that raised the ground 0.2 m over the site's terrain: a wedge of dirt up through the rock face (sv32))
        for j in used:
            if j in dive:
                continue
            x_, y_, z_ = FV[j]
            FV[j] = (x_, y_, max(z_, tz(x_, y_) + FILL_LIFT))
        # (and where the terrain's cells fold between those corners, a ridge of it came up through the face: each
        # triangle is sampled at its middle and its edges' middles and raised until the terrain is under it there)
        for _pass in range(3):
            lift = {}
            for ts in parts.values():
                for t in ts:
                    if any(j in dive for j in t):
                        continue
                    a_, b_, c_ = (FV[j] for j in t)
                    ex_ = 0.0
                    for w0, w1, w2 in ((1 / 3, 1 / 3, 1 / 3), (0.5, 0.5, 0.0), (0.0, 0.5, 0.5), (0.5, 0.0, 0.5)):
                        x_ = a_[0] * w0 + b_[0] * w1 + c_[0] * w2
                        y_ = a_[1] * w0 + b_[1] * w1 + c_[1] * w2
                        z_ = a_[2] * w0 + b_[2] * w1 + c_[2] * w2
                        ex_ = max(ex_, tz(x_, y_) + FILL_LIFT - z_)
                    if ex_ > 0.005:
                        for j in t:
                            lift[j] = max(lift.get(j, 0.0), ex_)
            if not lift:
                break
            for j, dz_ in lift.items():
                FV[j] = (FV[j][0], FV[j][1], FV[j][2] + dz_)
        fmid = lambda t: ((FV[t[0]][0] + FV[t[1]][0] + FV[t[2]][0]) / 3, (FV[t[0]][1] + FV[t[1]][1] + FV[t[2]][1]) / 3)
        # (a street clears the face only where it runs under it: Obibini Street climbs onto the fill as the N6's ramp,
        # and every thin face along its edges, its middle within 0.5 m of the street's, was dropped: saw teeth along both
        # sides of the ramp and in the gore, Kobina 17 Nov 2026)
        st_z = [[p[2] for p in r["pts"]] for r in street]

        def under_street(x, y, z):
            for k_, (ln, hw) in enumerate(street_l):
                d_, s_ = ln.near(x, y)
                if d_ >= hw + 0.5:
                    continue
                acc_, zz_ = ln.acc, st_z[k_]
                i_ = max(0, min(len(acc_) - 2, next((q for q in range(len(acc_) - 1) if acc_[q + 1] >= s_), len(acc_) - 2)))
                f_ = (s_ - acc_[i_]) / max(acc_[i_ + 1] - acc_[i_], 1e-6)
                if zz_[i_] + (zz_[i_ + 1] - zz_[i_]) * f_ < z - 1.0:
                    return True
            return False
        clear = lambda x, y, z: rail_l.near(x, y)[0] < RAIL_HW + 0.5 or under_street(x, y, z)
        # (the embankment is the N6's west approach: the site lays fill wherever the road stands over the lowered land,
        # which takes in the deck's east corners too, where the bank and the abutment are; none east of the west one)
        fz3 = lambda t: (FV[t[0]][2] + FV[t[1]][2] + FV[t[2]][2]) / 3
        parts = {key: [t for t in ts if not clear(*fmid(t), fz3(t)) and SD(*fmid(t))[1] < dW - 0.3] for key, ts in parts.items()}
        kind = {t: key for key, ts in parts.items() for t in ts}
        fuv = lambda p: ((p[0] * n6[0] + p[1] * n6[1]) * ROCK_UV, -max(0.0, over_near(p[0], p[1])[1] - p[2]) * ROCK_UP)   # (up the face, as the bank's: the stones are lit from above)
        fb = M.UVBuilder("alj-embankment")

        def slope_mat(P):
            """crushed rock near the bridge, grass beyond, the edge between them ragged (R_ROCK)"""
            cx_, cy_ = sum(q[0] for q in P) / 3.0, sum(q[1] for q in P) / 3.0
            jit = (math.sin(cx_ * 12.9898 + cy_ * 78.233) * 43758.5453) % 1.0
            return ROCK if math.hypot(cx_, cy_) < R_ROCK + 30.0 * jit else LANEG
        for key in ("slope", "shoulder"):
            for t in parts[key]:
                pts = [FV[j] for j in t]
                # (along the N6's own direction: the road's pieces each count from their own start, and a face
                # across two of them took its coordinates from both, the stones smeared to nothing)
                fb.face(pts, [fuv(p) for p in pts], slope_mat(pts) if key == "slope" else FOOT)
        # (not along the west abutment's line: the wing walls stand there, their tops on the fill)
        on_wing = lambda P: all(dW - 1.2 < SD(p[0], p[1])[1] < dW + 0.6 for p in P[:2])
        # the retaining walls where the embankment stops short of Nshonma Tata Lane (the site's fill "walls": 1 m pieces,
        # x0, y0, foot, x1, y1, top0, top1 and the normal out to the lane): ribbed precast panels as Street View has them
        # there, 0.35 m thick, their tops a little over the face's edge; no rim along them
        FW = F.get("walls", [])

        def on_wall(x, y):
            for w in FW:
                ax_, ay_, bx_, by_ = w[0], w[1], w[3], w[4]
                ex_, ey_ = bx_ - ax_, by_ - ay_
                L2_ = ex_ * ex_ + ey_ * ey_ or 1e-9
                f_ = max(0.0, min(1.0, ((x - ax_) * ex_ + (y - ay_) * ey_) / L2_))
                if math.hypot(x - ax_ - ex_ * f_, y - ay_ - ey_ * f_) < 0.6:
                    return True
            return False
        for P, t in seal(FV, parts["slope"] + parts["shoulder"], tz, lambda x, y: on_road(x, y) or on_wall(x, y), skirt=True):
            if not on_wing(P) and not (on_wall(*P[0][:2]) and on_wall(*P[1][:2])):
                # (the rim from the face's toe down onto the ground: the ground's own dirt, the grass ending on it)
                fb.face(P, [fuv(p) for p in P], (slope_mat([FV[j] for j in t]) if (P[0][2] + P[1][2]) / 2 - (P[2][2] + P[3][2]) / 2 < 0.25
                                                  else DIRT) if kind[t] == "slope" else FOOT)
        fb.done()
        if FW:
            wb = A.Builder("alj-retaining")
            for w in FW:
                ax_, ay_, foot_, bx_, by_, t0_, t1_, nx_, ny_ = w
                bk = (-nx_ * 0.35, -ny_ * 0.35)
                f0, f1 = foot_ - 1.2, foot_ - 1.2              # (the ground beside it is the mesh's: it can lie lower at the foot)
                q0, q1 = (ax_, ay_, f0), (bx_, by_, f1)
                q2, q3 = (bx_, by_, t1_ + 0.12), (ax_, ay_, t0_ + 0.12)
                # (the face out to the lane, wound to face it; the coping)
                face_ = [q0, q1, q2, q3]
                ux_, uy_ = bx_ - ax_, by_ - ay_
                if ux_ * ny_ - uy_ * nx_ > 0:                   # (b->a to the lane's side: flip so the face looks out)
                    face_ = face_[::-1]
                wb.face(face_, RIB)
                top_ = [(ax_, ay_, t0_ + 0.12), (bx_, by_, t1_ + 0.12), (bx_ + bk[0], by_ + bk[1], t1_ + 0.12), (ax_ + bk[0], ay_ + bk[1], t0_ + 0.12)]
                c_ = (top_[1][0] - top_[0][0]) * (top_[2][1] - top_[0][1]) - (top_[1][1] - top_[0][1]) * (top_[2][0] - top_[0][0])
                wb.face(top_ if c_ > 0 else top_[::-1], WALL)
                # (the panels' ribs: 0.12 m wide, 0.07 proud of the face, every 0.5 m, foot to top)
                L_ = math.hypot(ux_, uy_)
                if L_ > 0.05:
                    tx_, ty_ = ux_ / L_, uy_ / L_
                    for k_ in range(int(L_ / 0.5)):
                        f_ = (k_ + 0.5) * 0.5 / L_
                        cx_, cy_ = ax_ + ux_ * f_, ay_ + uy_ * f_
                        zt_ = t0_ + (t1_ - t0_) * f_ + 0.05
                        q = [(cx_ - tx_ * 0.06 + nx_ * o_, cy_ - ty_ * 0.06 + ny_ * o_) for o_ in (0.0, 0.07)] + \
                            [(cx_ + tx_ * 0.06 + nx_ * o_, cy_ + ty_ * 0.06 + ny_ * o_) for o_ in (0.07, 0.0)]
                        for (pa_, pb_) in ((q[0], q[1]), (q[1], q[2]), (q[2], q[3])):
                            fq = [(pa_[0], pa_[1], f0), (pb_[0], pb_[1], f0), (pb_[0], pb_[1], zt_), (pa_[0], pa_[1], zt_)]
                            ex_, ey_ = pb_[0] - pa_[0], pb_[1] - pa_[1]
                            mx_, my_ = (pa_[0] + pb_[0]) / 2 - cx_, (pa_[1] + pb_[1]) / 2 - cy_
                            wb.face(fq if ey_ * mx_ - ex_ * my_ > 0 else fq[::-1], RIB)
            wb.done()

    # ------------------------------------------------------------------------------------------ the deck
    d0, d1 = dW - 4.0, dE + 3.0                            # the slab from behind one abutment to behind the other (the parapets' run)
    dk = A.Builder("alj-deck")
    nseg = max(2, int((d1 - d0) / 3.0))
    ds = [lerp(d0, d1, k / nseg) for k in range(nseg + 1)]
    south = [PF(sS(d), d, zroad(d, 0.0) - DROP) for d in ds]
    north = [PF(sN(d), d, zroad(d, 1.0) - DROP) for d in ds]
    for i in range(nseg):
        C.up(dk, [south[i], south[i + 1], north[i + 1], north[i]], FASCIA)
        lo = lambda p: (p[0], p[1], p[2] - SLAB - (GIRDER if low else 0.0))
        C.up(dk, [lo(south[i]), lo(south[i + 1]), lo(north[i + 1]), lo(north[i])], SOFFIT, down=True)
    if not low:
        # precast I-girders along the N6 (a web and a bottom bulb), resting on the abutments' seats and the pier's cap;
        # cross beams over each support and at mid-span
        n_g = max(2, round((width - 0.7) / EVERY) + 1)
        for kk in range(n_g):
            f = (0.35 + kk * (width - 0.7) / (n_g - 1)) / width
            for a_, b_ in ((dW - 0.45, dP - 0.5), (dP + 0.5, dE + 0.45)):
                pa = XY(lerp(sS(a_), sN(a_), f), a_)
                pb = XY(lerp(sS(b_), sN(b_), f), b_)
                fr, L = A.frame_of(pa, pb)
                zt = (zroad(a_, f) + zroad(b_, f)) / 2 - DROP - SLAB
                dk.obox(fr, 0.0, L, -0.1, 0.1, zt - GIRDER + 0.24, zt, GIRD)
                dk.obox(fr, 0.0, L, -0.3, 0.3, zt - GIRDER, zt - GIRDER + 0.24, GIRD, skip_bottom=False)
                dk.obox(fr, 0.0, L, -0.18, 0.18, zt - GIRDER + 0.24, zt - GIRDER + 0.36, GIRD)      # (the bulb's haunch)
        for dd in (dW + 0.15, dP, dE - 0.15, (dW + dP) / 2, (dP + dE) / 2):
            mid_span = dd not in (dW + 0.15, dP, dE - 0.15)
            s0, s1 = sS(dd) + 0.45, sN(dd) - 0.45
            zt = zroad(dd, 0.5) - DROP - SLAB
            dk.obox(FR, s0, s1, dd - (0.12 if mid_span else 0.2), dd + (0.12 if mid_span else 0.2),
                    zt - GIRDER + (0.35 if mid_span else 0.1), zt, GIRD)
        # the fascia: the outer girder's face and the slab's edge, one plain band, a drip line under the slab
        for q, fsgn in ((pS, -1.0), (pN, 1.0)):
            pts_top, pts_bot, dd_ = [], [], []
            for d in ds:                                     # (the slab's whole run: short of its ends it left a dark notch)
                zr = z_at(q, d)
                pts_top.append(PF(s_at(q, d), d, zr - DROP + 0.02))
                pts_bot.append(PF(s_at(q, d), d, zr - DROP - SLAB - GIRDER - 0.05))
                dd_.append(d)
            for i in range(len(pts_top) - 1):
                dm = (dd_[i] + dd_[i + 1]) / 2                 # (inside: towards the deck's middle at that d)
                C.out(dk, [pts_bot[i], pts_bot[i + 1], pts_top[i + 1], pts_top[i]], FASCIA,
                      PF(s_at(q, dm) - fsgn * 3.0, dm, pts_top[i][2]))
    # behind each abutment, under the slab: the approach's fill, closed at the deck's two edges (a little inside the
    # fascia) and at its end, from under the ground up to the slab; open, it was a dark hole at each corner
    for da, db, d_end in ((d0, dW - 0.8, d0), (dE + 0.8, d1, d1)):
        nd = max(2, int(math.ceil((db - da) / 1.0)))
        dd = [lerp(da, db, k / nd) for k in range(nd + 1)]
        for q, fsgn in ((pS, -1.0), (pN, 1.0)):
            for i in range(nd):
                a_, c_ = dd[i], dd[i + 1]
                pa = PF(s_at(q, a_) - fsgn * 0.12, a_, 0.0)
                pc = PF(s_at(q, c_) - fsgn * 0.12, c_, 0.0)
                za, zc = z_at(q, a_) - DROP - SLAB, z_at(q, c_) - DROP - SLAB
                ga, gc = min(tz(*pa[:2]) - 0.5, za - 0.05), min(tz(*pc[:2]) - 0.5, zc - 0.05)
                if za - ga < 0.15 and zc - gc < 0.15:
                    continue                                  # (the ground is up to the slab there)
                C.out(dk, [(pa[0], pa[1], ga), (pc[0], pc[1], gc), (pc[0], pc[1], zc), (pa[0], pa[1], za)], WALL,
                      PF(s_at(q, (a_ + c_) / 2) - fsgn * 3.0, (a_ + c_) / 2, za))
        ea = PF(sS(d_end) + 0.12, d_end, 0.0)
        eb = PF(sN(d_end) - 0.12, d_end, 0.0)
        out_d = d_end + (-1.0 if d_end == d0 else 1.0)
        za, zb = zroad(d_end, 0.0) - DROP - SLAB, zroad(d_end, 1.0) - DROP - SLAB
        C.out(dk, [(ea[0], ea[1], min(tz(*ea[:2]) - 0.5, za - 0.05)), (eb[0], eb[1], min(tz(*eb[:2]) - 0.5, zb - 0.05)), (eb[0], eb[1], zb), (ea[0], ea[1], za)], WALL,
              PF((sS(d_end) + sN(d_end)) / 2, d_end - (out_d - d_end), za))
    dk.done()

    # ------------------------------------------------------------------------------------------ parapets and railings
    pr = A.Builder("alj-parapets")
    for q, fsgn in ((pS, -1.0), (pN, 1.0)):
        da, db = dW - 4.0, dE + 3.0
        dd = [lerp(da, db, k / 24) for k in range(25)]
        for i in range(len(dd) - 1):
            a_, c_ = dd[i], dd[i + 1]
            # the upstand: 0.25 m thick inside the parapet line, 0.6 m over the road
            A0, A1 = PF(s_at(q, a_), a_, 0.0), PF(s_at(q, c_), c_, 0.0)
            if any(ln_.near((A0[0] + A1[0]) / 2, (A0[1] + A1[1]) / 2)[0] < r_["hw"] - 0.2 for ln_, r_ in over):
                continue                                     # (where a road parts from the deck before the slab's end: its lane)
            fr, L = A.frame_of(A0[:2], A1[:2])
            za, zc = z_at(q, a_), z_at(q, c_)
            zz = (za + zc) / 2
            # (fr's normal is the line's right: towards the deck's inside for one parapet, outside for the other)
            to_in = (sS(a_) + sN(a_)) / 2 - s_at(q, a_)
            n_in = 1.0 if (fr[2][0] * u[0] + fr[2][1] * u[1]) * to_in > 0 else -1.0
            pr.obox(fr, 0.0, L, *(sorted((0.0, n_in * 0.25))), zz - DROP, zz + (1.1 if low else 0.6), FASCIA, skip_bottom=False)
            if not low:
                top_a, top_c = (A0[0] + fr[2][0] * n_in * 0.12, A0[1] + fr[2][1] * n_in * 0.12, za + 0.6), \
                               (A1[0] + fr[2][0] * n_in * 0.12, A1[1] + fr[2][1] * n_in * 0.12, zc + 0.6)
                for h in (0.3, 0.6):
                    tube(pr, (top_a[0], top_a[1], top_a[2] + h - 0.02), (top_c[0], top_c[1], top_c[2] + h - 0.02), 0.025, STEEL)
                m_ = max(1, round(L / 2.0))
                hd = math.atan2(top_c[1] - top_a[1], top_c[0] - top_a[0])
                for k in range(m_):
                    t_ = k / m_
                    posts.append((post, (lerp(top_a[0], top_c[0], t_), lerp(top_a[1], top_c[1], t_), lerp(top_a[2], top_c[2], t_)),
                                  hd, (1.0, 1.0, 0.62)))
    pr.done()
    if os.environ.get("ALAJO_DEBUG"):
        for q, nm in ((pS, "south-west"), (pN, "north-east")):
            for d_ in (dW - 4.0, dE + 3.0):
                x_, y_, z_ = PF(s_at(q, d_), d_, 0.0)
                print(f"deck parapet {nm} at d {d_:.1f}: ({x_ + S['anchor'][0]:.1f}, {y_ + S['anchor'][1]:.1f}) z {z_at(q, d_):.2f}", flush=True)

    # the east approach: where the roads above run on past the slab over the terrain as drawn (the pipeline lays them
    # as decks there, to where they come down onto the ground), walled on their outer edges from under the ground to
    # 0.6 m over the road, posters on the walls' outer faces (Street View from Bobby Morton Lane: a low wall with
    # posters at the bridge's east end); a side another road above runs close to is left open (a junction's arm)
    def face_z(x, y):
        """the banks' faces' height at a point in plan (the highest face over it), None off them"""
        best = None
        for t3 in rock_t + grass_t:
            p_, q_, r_ = (V[j] for j in t3)
            if x < min(p_[0], q_[0], r_[0]) or x > max(p_[0], q_[0], r_[0]) or y < min(p_[1], q_[1], r_[1]) or y > max(p_[1], q_[1], r_[1]):
                continue
            den = (q_[1] - r_[1]) * (p_[0] - r_[0]) + (r_[0] - q_[0]) * (p_[1] - r_[1])
            if abs(den) < 1e-9:
                continue
            l1 = ((q_[1] - r_[1]) * (x - r_[0]) + (r_[0] - q_[0]) * (y - r_[1])) / den
            l2 = ((r_[1] - p_[1]) * (x - r_[0]) + (p_[0] - r_[0]) * (y - r_[1])) / den
            if min(l1, l2, 1 - l1 - l2) >= -1e-6:
                z = l1 * p_[2] + l2 * q_[2] + (1 - l1 - l2) * r_[2]
                best = z if best is None else max(best, z)
        return best

    apb = A.Builder("alj-approach")
    apst = None if low else A.Builder("alj-approach-posters")
    if S.get("approach"):
        # (the pipeline's outline of the ground walled in behind the east abutment (earthworks `approach_fill`): one fill
        # under the decks coming off the slab, capped at the road's level where no deck covers it (the gore where the
        # link parts from the N6, the median), walled round where the ground lies under the road, the walls 0.6 m over
        # the road; a wall along each deck's outer edge had left a trench between two parting decks and a median slot)
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        capb = M.UVBuilder("alj-approach-cap")
        for fill in S["approach"]:
            ring = fill["ring"]
            if len(ring) < 3:
                continue
            area2 = sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1] for i in range(len(ring)))
            ccw = area2 > 0
            # (the cap: the pipeline's triangles, each point at the road's level 8 cm under its surface; dark gravel on the
            # ground's own coordinates (concrete read as a pale slab by the roads, a light gravel as patches between decks))
            cv_, ct_ = fill["cap_v"], fill["cap_t"]
            # (17 Nov, the look ring: the outline the pipeline cuts at a walk's outer edge lies 0.2 to 0.4 m past the
            # walk's face, and the cap showed there as a dark ledge along it, under the barrier, from the bank below;
            # a cap point out past a walk's face is brought back onto it)
            wsegs_ = [(P_["line"][i], P_["line"][i + 1], P_["out"][i]) for P_ in S.get("parapets", []) for i in range(len(P_["line"]) - 1)]

            def onto_walk(q):
                for a_, b_, o_ in wsegs_:
                    ex_, ey_ = b_[0] - a_[0], b_[1] - a_[1]
                    t_ = ((q[0] - a_[0]) * ex_ + (q[1] - a_[1]) * ey_) / (ex_ * ex_ + ey_ * ey_ or 1e-9)
                    if not -0.05 <= t_ <= 1.05:
                        continue
                    d_ = (q[0] - a_[0] - ex_ * t_) * o_[0] + (q[1] - a_[1] - ey_ * t_) * o_[1]
                    if -0.03 < d_ < 1.5:
                        return (q[0] - o_[0] * (d_ + 0.03), q[1] - o_[1] * (d_ + 0.03), q[2])
                return q
            cv_ = [onto_walk(q) for q in cv_]
            for k_ in range(0, len(ct_), 3):
                a_, b_, c_ = ((cv_[i][0], cv_[i][1], cv_[i][2] - CAP_DROP) for i in ct_[k_:k_ + 3])
                if ((b_[0] - a_[0]) * (c_[1] - a_[1]) - (b_[1] - a_[1]) * (c_[0] - a_[0])) < 0:
                    b_, c_ = c_, b_
                capb.face([a_, b_, c_], [(q[0] * CAP_UV, q[1] * CAP_UV) for q in (a_, b_, c_)], CAPG)
            for i in range(len(ring)):
                a, c = ring[i], ring[(i + 1) % len(ring)]
                if max(a[2] - a[3], c[2] - c[3]) < 0.3:
                    continue                                 # (the ground is up to the road there: a junction's arm)
                if min(SD(a[0], a[1])[1], SD(c[0], c[1])[1]) < d1 + 0.8:
                    continue                                 # (at the slab's end: the closing wall stands there)
                fr, L2 = A.frame_of((a[0], a[1]), (c[0], c[1]))
                n_out = 1.0 if (fr[2][0] * (c[1] - a[1]) - fr[2][1] * (c[0] - a[0]) > 0) == ccw else -1.0
                # (none whose footprint reaches into a road above, anywhere along it: by its middle alone a stub stood in the
                # N6's lanes at the corner where the outline turns; beside a road it stays, a parapet at its edge, or the fill
                # lay open there)
                foot = [(a[0] + (c[0] - a[0]) * t_ + fr[2][0] * n_out * o_, a[1] + (c[1] - a[1]) * t_ + fr[2][1] * n_out * o_)
                        for t_ in (0.0, 0.25, 0.5, 0.75, 1.0) for o_ in (0.0, 0.3)]
                if any(ln_.near(qx_, qy_)[0] < r_["hw"] - 0.05 for qx_, qy_ in foot for ln_, r_ in over):
                    continue
                if any(Line([q_[:2] for q_ in P_["line"]]).near((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)[0] < 3.0
                       for P_ in S.get("parapets", [])):
                    continue                                 # (along a walk's outer edge, or the strip the walk left when it
                                                             # came in onto the bridge's line (17 Nov): the walk's face stands there)
                g = min(a[3], c[3]) - 0.4
                # (along the bank's crest the ground under the outline is down at the rock's foot: from it the wall stood
                # out of the bank as a fin 6 m tall (Kobina's views from the north mouth, 15 Nov 2026). Over the bank it
                # stands on the bank's face, its foot 0.6 m into it: a parapet on the crest)
                bz_ = [z_ for z_ in (face_z(a[0], a[1]), face_z(c[0], c[1]), face_z((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)) if z_ is not None]
                if bz_:
                    g = max(g, min(bz_) - 0.6)
                ztop = max(a[2], c[2]) + 0.6
                if os.environ.get("ALAJO_DEBUG"):
                    ax_, ay_ = S["anchor"]
                    print(f"approach wall ({a[0] + ax_:.1f}, {a[1] + ay_:.1f}) - ({c[0] + ax_:.1f}, {c[1] + ay_:.1f}) g {g + 0:.2f} top {ztop:.2f} "
                          f"tz {a[3]:.2f}/{c[3]:.2f} bank {bz_}", flush=True)
                apb.obox(fr, -0.02, L2 + 0.02, *(sorted((0.0, n_out * 0.3))), g, ztop, WALL)
                if apst is not None and ztop - g > 1.6 and rng.random() < 0.3:
                    w_ = rng.choice((0.42, 0.6))
                    nx_, ny_ = fr[2][0] * n_out, fr[2][1] * n_out
                    tx_, ty_ = fr[1]
                    fx_, fy_ = nx_ * 0.32, ny_ * 0.32
                    z0 = g + 0.4 + rng.uniform(0.5, 0.9)
                    q0 = (a[0] + fx_, a[1] + fy_)
                    q1 = (a[0] + fx_ + tx_ * w_, a[1] + fy_ + ty_ * w_)
                    PO.poster(apst, rng, [(q0[0], q0[1], z0), (q1[0], q1[1], z0), (q1[0], q1[1], z0 + w_ * 1.35), (q0[0], q0[1], z0 + w_ * 1.35)],
                              ((a[0] + c[0]) / 2 - nx_ * 5, (a[1] + c[1]) / 2 - ny_ * 5, z0), PMATS)
        capb.done()
    for ln, r in ([] if S.get("approach") else over):
        pts = r["pts"]
        dense = []
        for i in range(len(pts) - 1):
            a, c = pts[i], pts[i + 1]
            n_ = max(1, int(math.dist(a[:2], c[:2])))
            dense += [(lerp(a[0], c[0], k / n_), lerp(a[1], c[1], k / n_), lerp(a[2], c[2], k / n_)) for k in range(n_)]
        dense.append(tuple(pts[-1]))
        on = [SD(p[0], p[1])[1] > d1 - 0.5 and p[2] - tz(p[0], p[1]) > 0.15 and math.hypot(p[0], p[1]) < 90.0 for p in dense]
        for i in range(len(dense) - 1):
            if not (on[i] or on[i + 1]):
                continue
            a, c = dense[i], dense[i + 1]
            dx, dy = c[0] - a[0], c[1] - a[1]
            L = math.hypot(dx, dy) or 1.0
            nx, ny = dy / L, -dx / L
            o = r["hw"] + 0.3
            for sgn in (-1.0, 1.0):
                mx, my = (a[0] + c[0]) / 2 + nx * sgn * (o + 0.6), (a[1] + c[1]) / 2 + ny * sgn * (o + 0.6)
                if any(o2 is not ln and o2.near(mx, my)[0] < r2["hw"] + 0.4 for o2, r2 in over):
                    continue
                wa = (a[0] + nx * sgn * o, a[1] + ny * sgn * o)
                wc = (c[0] + nx * sgn * o, c[1] + ny * sgn * o)
                fr, L2 = A.frame_of(wa, wc)
                ztop = (a[2] + c[2]) / 2 - DROP + 0.6
                g = min(tz(*wa), tz(*wc)) - 0.4
                apb.obox(fr, 0.0, L2 + 0.02, -0.15, 0.15, g, ztop, WALL)
                if apst is not None and ztop - g > 1.6 and rng.random() < 0.35:
                    w_ = rng.choice((0.42, 0.6))
                    fx_, fy_ = nx * sgn * 0.16, ny * sgn * 0.16
                    z0 = g + 0.4 + rng.uniform(0.5, 0.9)
                    q0 = (wa[0] + fx_, wa[1] + fy_)
                    q1 = (wa[0] + fx_ + dx / L * w_, wa[1] + fy_ + dy / L * w_)
                    PO.poster(apst, rng, [(q0[0], q0[1], z0), (q1[0], q1[1], z0), (q1[0], q1[1], z0 + w_ * 1.35), (q0[0], q0[1], z0 + w_ * 1.35)],
                              ((wa[0] + wc[0]) / 2 - fx_ * 5, (wa[1] + wc[1]) / 2 - fy_ * 5, z0), PMATS)
    apb.done()
    if apst is not None:
        apst.done()
    # ------------------------------------------------------------------------------------------ the medians at the deck ends
    # (Kobina 18 Nov 2026, the bridge's north-west end: "a hole that makes you see the ground". The two carriageways'
    # decks end 7 m apart along the N6, and between them for that length neither a road nor the model covered the 2 m
    # median: the ground showed 6.5 m down. The site's `medians`: a block a gap, its top four corners (local, z the top,
    # a little under the roads on either side) and its foot; the top paved as the bridge's median, its sides cast)
    for k_m, M_ in enumerate(S.get("medians", [])):
        mb = A.Builder(f"alj-median{k_m or ''}")
        tq, ft = [tuple(p) for p in M_["top"]], M_["foot"]
        mb.face(tq if ((tq[1][0] - tq[0][0]) * (tq[2][1] - tq[0][1]) - (tq[1][1] - tq[0][1]) * (tq[2][0] - tq[0][0])) > 0 else tq[::-1], FOOT)
        cx_, cy_ = sum(p[0] for p in tq) / 4, sum(p[1] for p in tq) / 4
        for i in range(4):
            p, q = tq[i], tq[(i + 1) % 4]
            sd = [(p[0], p[1], ft), (q[0], q[1], ft), q, p]
            nx_, ny_ = q[1] - p[1], -(q[0] - p[0])
            if nx_ * ((p[0] + q[0]) / 2 - cx_) + ny_ * ((p[1] + q[1]) / 2 - cy_) < 0:
                sd = sd[::-1]
            # (outward: the face's winding as the top's, seen from outside)
            ux, uy, uz = sd[1][0] - sd[0][0], sd[1][1] - sd[0][1], sd[1][2] - sd[0][2]
            vx, vy, vz = sd[2][0] - sd[0][0], sd[2][1] - sd[0][1], sd[2][2] - sd[0][2]
            fnx, fny = uy * vz - uz * vy, uz * vx - ux * vz
            mx_, my_ = (p[0] + q[0]) / 2 - cx_, (p[1] + q[1]) / 2 - cy_
            mb.face(sd if fnx * mx_ + fny * my_ >= 0 else sd[::-1], WALL)
        mb.done()

    # ------------------------------------------------------------------------------------------ the north-east corner's wall
    # (the site's `parapet`: where Bobby Morton Lane turns west onto the bridge, round the inside of the turn from the
    # deck's corner: a low wall at the road's edge, a raised paved strip and a curved cast wall 1.45 m over it, posters on
    # its road face, torn layers and fresh rows of one campaign; the bank to the track behind it. Street View from Bobby
    # Morton Lane (Aug 2024) and Kobina's two of 15 Nov 2026, from the turn and from the bridge's walk)
    for k_pp, PP in enumerate(S.get("parapets") or ([S["parapet"]] if S.get("parapet") else [])):
        pl = [tuple(q) for q in PP["line"]]
        po_, pg_ = PP["out"], PP["ground"]
        # (Kobina 17 Nov 2026, Street View of the turn: the walk is low, at a sidewalk's height, the low wall stands well
        # over it, and the walk runs on from the bridge's own at its level and width; was a strip 0.5 m up, the wall 5 cm
        # over it)
        gap_, LOW_T, STRIP, TT = PP["back"] - PP["low"], 0.3, 0.13, 0.3
        LOW_H, TALL = STRIP + 0.6, 1.45                     # (the low wall's top over the road; the tall wall over the walk)
        TALL_I = PP.get("tall", 0)                         # (the tall wall from this point of the line)
        pb = A.Builder(f"alj-parapet{k_pp or ''}")

        def qf(b_, pts, want, mat):
            (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = pts[0], pts[1], pts[2]
            ux, uy, uz, vx, vy, vz = x1 - x0, y1 - y0, z1 - z0, x2 - x0, y2 - y0, z2 - z0
            nx_, ny_, nz_ = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
            b_.face(pts if nx_ * want[0] + ny_ * want[1] + nz_ * want[2] >= 0 else pts[::-1], mat)
        at = lambda i, d, z: (pl[i][0] + po_[i][0] * d, pl[i][1] + po_[i][1] * d, z)
        n_ = len(pl)
        # (each point: how far in the walk reaches, and whether the low wall stands there: on the run on from the bridge
        # (`pre`) the walk reaches the N6's kerb, no wall, as the bridge's own; round the turn the wall at the road's edge
        # wherever there is room for it and the walk)
        EDGE = PP.get("edge") or [PP["back"]] * n_
        PRE = PP.get("pre", 0)
        WALL_ = [i >= PRE and EDGE[i] >= gap_ + LOW_T - 0.05 for i in range(n_)]
        # (18 Nov, Kobina's shots of the poster wall: a dark strip of ground showed between the road's edge and the low
        # wall's face, which stood 0.5 m in from it: the low wall now stands at the road's edge, the walk as wide as that
        # leaves)
        G_ = [max(gap_, EDGE[i] - LOW_T - 0.02) if WALL_[i] else max(0.3, min(gap_ if i >= PRE else 4.0, EDGE[i] - 0.02)) for i in range(n_)]
        walk_only = TALL_I >= n_ - 1
        # (the walk's top over the road: beside the deck the bridge's own walk's (the game draws a deck 0.1 under its
        # record and its walk 0.13 over that: 0.03), rising over 3 m to a sidewalk's 0.13 round the turn; a walk alone
        # eases down to the road's level at its far end)
        # (17 Nov, the shots at the deck's end: the bridge's walk there is the deck's own top, ~0.135 under the record (measured)
        # (DECK_DROP), so the walk starts at that level and comes up to 0.03 over its first two points (~1.8 m))
        BASE = [(-0.135 + 0.165 * min(1.0, k / 2.0) if PRE > 0 else 0.03) if k < PRE
                else min(STRIP, 0.03 + (STRIP - 0.03) * (k - PRE + 1) / 3.0) for k in range(n_)]
        SH = [BASE[k] * (min(1.0, (n_ - 1 - k) / 3.0) if walk_only else 1.0) for k in range(n_)]
        for i in range(n_ - 1):
            j = i + 1
            ra, rb = pl[i][2], pl[j][2]                       # (the road's level beside it)
            # (a walk alone eases down to the road's level at its far end: its strip and low wall by SH)
            ra_s, rb_s = ra + SH[i] - STRIP, rb + SH[j] - STRIP
            ga, gb = min(pg_[i], ra - 0.4) - 0.3, min(pg_[j], rb - 0.4) - 0.3
            ina = (-po_[i][0], -po_[i][1], 0.0)               # (towards the road)
            gi, gj = G_[i], G_[j]
            if WALL_[i] and WALL_[j]:
                # the low wall at the road's edge: its face, its top, its back down to the walk
                qf(pb, [at(i, -gi - LOW_T, ra - 0.3), at(j, -gj - LOW_T, rb - 0.3), at(j, -gj - LOW_T, rb_s + LOW_H), at(i, -gi - LOW_T, ra_s + LOW_H)], ina, PARA)
                qf(pb, [at(i, -gi - LOW_T, ra_s + LOW_H), at(j, -gj - LOW_T, rb_s + LOW_H), at(j, -gj, rb_s + LOW_H), at(i, -gi, ra_s + LOW_H)], (0, 0, 1), PARA)
                qf(pb, [at(i, -gi, ra_s + LOW_H), at(j, -gj, rb_s + LOW_H), at(j, -gj, rb_s + STRIP), at(i, -gi, ra_s + STRIP)], ina, PARA)
            else:
                # (no wall: the walk's kerb, down to the road)
                qf(pb, [at(i, -gi, ra - 0.3), at(j, -gj, rb - 0.3), at(j, -gj, rb_s + STRIP), at(i, -gi, ra_s + STRIP)], ina, FOOT)
            # the walk
            qf(pb, [at(i, -gi, ra_s + STRIP), at(j, -gj, rb_s + STRIP), at(j, 0.0, rb_s + STRIP), at(i, 0.0, ra_s + STRIP)], (0, 0, 1), FOOT)
            if i < TALL_I:
                # (before the tall wall: the walk's outer edge down to the ground behind; a metal barrier on it, the game's)
                qf(pb, [at(i, 0.0, ga), at(j, 0.0, gb), at(j, 0.0, rb_s + STRIP), at(i, 0.0, ra_s + STRIP)], (po_[i][0], po_[i][1], 0.0), PARA)
                wall_lines["walk"].append([list(at(i, -0.12, ra_s + STRIP)), list(at(j, -0.12, rb_s + STRIP)), [po_[i][0], po_[i][1]]])
                continue
            # the tall wall: its road face, top, back down to the ground behind
            qf(pb, [at(i, 0.0, ra + SH[i]), at(j, 0.0, rb + SH[j]), at(j, 0.0, rb + SH[j] + TALL), at(i, 0.0, ra + SH[i] + TALL)], ina, PARA)
            qf(pb, [at(i, 0.0, ra + SH[i] + TALL), at(j, 0.0, rb + SH[j] + TALL), at(j, TT, rb + SH[j] + TALL), at(i, TT, ra + SH[i] + TALL)], (0, 0, 1), PARA)
            qf(pb, [at(i, TT, ga), at(j, TT, gb), at(j, TT, rb + SH[j] + TALL), at(i, TT, ra + SH[i] + TALL)], (po_[i][0], po_[i][1], 0.0), PARA)
        # (the low wall's ends where it starts or stops along the line, square across it)
        for i in range(n_):
            st_ = WALL_[i] and (i == 0 or not WALL_[i - 1])
            en_ = WALL_[i] and (i == n_ - 1 or not WALL_[i + 1])
            if not (st_ or en_) or (st_ and en_):
                continue
            k_ = min(n_ - 1, i + 1) if st_ else max(0, i - 1)
            tx_, ty_ = pl[i][0] - pl[k_][0], pl[i][1] - pl[k_][1]
            r_ = pl[i][2]
            rs_ = r_ + SH[i] - STRIP
            qf(pb, [at(i, -G_[i] - LOW_T, r_ - 0.3), at(i, -G_[i], r_ - 0.3), at(i, -G_[i], rs_ + LOW_H), at(i, -G_[i] - LOW_T, rs_ + LOW_H)], (tx_, ty_, 0), PARA)
        for i, sgn in ((0, -1.0), (n_ - 1, 1.0)):              # (its two ends)
            r_, g_ = pl[i][2], min(pg_[i], pl[i][2] - 0.4) - 0.3
            k_ = 1 if i == 0 else n_ - 2
            tx_, ty_ = pl[i][0] - pl[k_][0], pl[i][1] - pl[k_][1]
            rs_ = r_ + SH[i] - STRIP                          # (a walk alone's far end: down at the road's level)
            if i == 0 and PRE > 0:
                # (runs on from the bridge's own walk: only a paving lip over the deck's end, the walk's colour, so no
                # grey slab and no gap under the walk's edge show where the two meet)
                qf(pb, [at(i, -G_[i], rs_ + STRIP - 0.15), at(i, 0.0, rs_ + STRIP - 0.15), at(i, 0.0, rs_ + STRIP), at(i, -G_[i], rs_ + STRIP)], (tx_, ty_, 0), FOOT)
                continue
            qf(pb, [at(i, -G_[i], r_ - 0.3), at(i, 0.0, r_ - 0.3), at(i, 0.0, rs_ + STRIP), at(i, -G_[i], rs_ + STRIP)], (tx_, ty_, 0), PARA)
            if (i == 0 and TALL_I > 0) or TALL_I >= n_ - 1:
                continue                                     # (a walk's end: no tall wall there)
            qf(pb, [at(i, 0.0, g_), at(i, TT, g_), at(i, TT, r_ + SH[i] + TALL), at(i, 0.0, r_ + SH[i] + TALL)], (tx_, ty_, 0), PARA)
        if 0 < TALL_I < n_ - 1:                              # (the tall wall's west end, over the walk, square as Street View has it)
            i, r_ = TALL_I, pl[TALL_I][2]
            tx_, ty_ = pl[i - 1][0] - pl[i][0], pl[i - 1][1] - pl[i][1]
            qf(pb, [at(i, 0.0, r_ + SH[i]), at(i, TT, r_ + SH[i]), at(i, TT, r_ + SH[i] + TALL), at(i, 0.0, r_ + SH[i] + TALL)], (tx_, ty_, 0), PARA)
        pb.done()
        if not low and TALL_I < n_ - 1:
            # posters on the tall wall's road face: s metres along it, z over the strip, k off the face
            acc = [0.0]
            for i in range(1, n_):
                acc.append(acc[-1] + math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]))

            def PW(s_, z_, k_):
                i = max(0, min(n_ - 2, next((q for q in range(n_ - 1) if acc[q + 1] >= s_), n_ - 2)))
                f_ = (s_ - acc[i]) / max(acc[i + 1] - acc[i], 1e-6)
                x_ = pl[i][0] + (pl[i + 1][0] - pl[i][0]) * f_ - (po_[i][0]) * k_
                y_ = pl[i][1] + (pl[i + 1][1] - pl[i][1]) * f_ - (po_[i][1]) * k_
                zr_ = pl[i][2] + (pl[i + 1][2] - pl[i][2]) * f_ + STRIP
                return (x_, y_, zr_ + z_), (x_ + po_[i][0] * 5.0, y_ + po_[i][1] * 5.0, zr_ + z_)
            ppst = A.Builder(f"alj-parapet-posters{k_pp or ''}")
            rp = random.Random(43)
            lay_ = [0]

            def paste_p(s0, z0, w, h, r_, kind):
                lay_[0] += 1
                k_ = 0.008 + 0.0015 * (lay_[0] % 12)
                (c0, ins), (c1, _), (c2, _), (c3, _) = PW(s0, z0, k_), PW(s0 + w, z0, k_), PW(s0 + w, z0 + h, k_), PW(s0, z0 + h, k_)
                PO.poster(ppst, r_, [c0, c1, c2, c3], ins, PMATS, kind)
            L_p, S_p = acc[-1], acc[TALL_I]                  # (on the tall wall only)
            for _ in range(int((L_p - S_p) * 1.2)):            # (the torn remains of old ones, all along)
                w = rp.choice((0.42, 0.6, 0.8))
                paste_p(rp.uniform(S_p + 0.3, L_p - 0.3 - w), rp.uniform(0.15, 0.75), w, w * rp.uniform(1.25, 1.45), rp, "torn")
            placed_p = []
            for _ in range(5):                                 # (fresh rows of one campaign each)
                w, ncol, nrow = rp.choice((0.42, 0.6)), rp.choice((2, 3, 3, 4)), rp.choice((1, 2, 2))
                h, cw_ = w * 1.35, ncol * (w + 0.02)
                for _try in range(12):
                    s0 = rp.uniform(S_p + 0.5, L_p - 0.5 - cw_)
                    box = (s0 - 0.15, s0 + cw_ + 0.15)
                    if all(box[1] < q[0] or q[1] < box[0] for q in placed_p):
                        break
                else:
                    continue
                placed_p.append(box)
                seed, kind = rp.randrange(1 << 30), rp.choice(("flyer", "flyer", "print"))
                z0 = 0.15 if nrow == 2 else rp.uniform(0.25, 0.6)
                for rr in range(nrow):
                    for cc in range(ncol):
                        paste_p(s0 + cc * (w + 0.02), z0 + rr * (h + 0.02), w, h, random.Random(seed), kind)
            ppst.done()

    # the embankment: a W-beam guardrail at the carriageways' outer edges and a steel railing on the crest, where it
    # stands up (the road's edge more than a metre over the ground two metres out)
    if not low and F:
        gr = A.Builder("alj-guardrails")
        for ln, r in over:
            pts = r["pts"]
            for i in range(len(pts) - 1):
                a, c = pts[i], pts[i + 1]
                dx, dy = c[0] - a[0], c[1] - a[1]
                L = math.hypot(dx, dy) or 1.0
                # which side is the outside: away from the other carriageway (the nearer one of the others)
                for sgn in (-1.0, 1.0):
                    nx, ny = dy / L * sgn, -dx / L * sgn
                    mxp, myp = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
                    other = min((o for o in over if o[1] is not r), key=lambda o: o[0].near(mxp, myp)[0], default=None)
                    if other is not None and other[0].near(mxp + nx * (r["hw"] + 3.0), myp + ny * (r["hw"] + 3.0))[0] < \
                            other[0].near(mxp, myp)[0]:
                        continue                              # (this side faces the other carriageway: the median)
                    # (the fill 1.5 m out: where the retaining walls stand close to the edge, beside Nshonma Tata Lane, 3 m out
                    # was past them and the rails stopped for 65 m)
                    ex, ey = mxp + nx * (r["hw"] + 1.5), myp + ny * (r["hw"] + 1.5)
                    if not in_fill(ex, ey) or SD(mxp, myp)[1] > dW - 3.0:
                        continue
                    o1 = r["hw"] + 0.35
                    wa = (a[0] + nx * o1, a[1] + ny * o1, a[2] - 0.1)
                    wc = (c[0] + nx * o1, c[1] + ny * o1, c[2] - 0.1)
                    o2 = r["hw"] + FILL_M - 0.15
                    ra = (a[0] + nx * o2, a[1] + ny * o2, a[2] - 0.12)
                    rc = (c[0] + nx * o2, c[1] + ny * o2, c[2] - 0.12)
                    wall_lines["guard"].append([list(wa), list(wc), [nx, ny]])
                    wall_lines["barrier"].append([list(ra), list(rc), [nx, ny]])
                    if not in_model:
                        continue
                    fr, L2 = A.frame_of(wa[:2], wc[:2])
                    gr.obox(fr, 0.0, L2, -0.03, 0.03, (wa[2] + wc[2]) / 2 + 0.45, (wa[2] + wc[2]) / 2 + 0.76, STEEL)
                    posts.append((gpost, wa, math.atan2(dy, dx), (1.0, 1.0, 1.0)))
                    for h in (0.55, 1.05):
                        tube(gr, (ra[0], ra[1], ra[2] + h), (rc[0], rc[1], rc[2] + h), 0.022, STEEL)
                    posts.append((post, ra, math.atan2(dy, dx), (1.0, 1.0, 1.08)))
        gr.done()

    # ------------------------------------------------------------------------------------------ the bank's crest
    # the rock faces' top edges (edges no other rock face shares, well over the track): by the bridge's north-east
    # corner a concrete wall curving with the crest, retaining the junction over the bank, posters on its face (Street
    # View from Bobby Morton Lane); along the rest of the bank's top a steel railing (from the street at the north mouth)
    if rock_t:
        cnt = {}
        for t3 in rock_t:
            for a, c in ((t3[0], t3[1]), (t3[1], t3[2]), (t3[2], t3[0])):
                cnt.setdefault((min(a, c), max(a, c)), []).append(t3)
        ne = XY(sN(dE), dE)
        cw = A.Builder("alj-crest")
        cpst = None if low else A.Builder("alj-crest-posters")
        for (a, c), ts in cnt.items():
            if len(ts) != 1 or (a, c) not in crest_e:
                continue
            pa, pc = V[a], V[c]
            if min(pa[2] - rail_z(*pa[:2]), pc[2] - rail_z(*pc[:2])) < 2.0:
                continue
            mx_, my_ = (pa[0] + pc[0]) / 2, (pa[1] + pc[1]) / 2
            if math.hypot(mx_ - ne[0], my_ - ne[1]) > 140.0 or at_deck((mx_, my_, 0.0)):
                continue
            o = V[[j for j in ts[0] if j not in (a, c)][0]]
            ex, ey = pc[0] - pa[0], pc[1] - pa[1]
            le = math.hypot(ex, ey) or 1.0
            nx, ny = -ey / le, ex / le
            if (o[0] - pa[0]) * nx + (o[1] - pa[1]) * ny > 0:      # (outwards: over the face, towards the track)
                nx, ny = -nx, -ny
            q = lambda p, k, dz: (p[0] - nx * k, p[1] - ny * k, p[2] + dz)
            # (with the east approach walled in (`approach`), its walls are the low poster wall of Street View sv43; the
            # crest's own wall came out as five pieces 2-3 m long with gaps up to 5.6 m: fins standing on the rock, 15 Nov
            # 2026. The crest takes the railing there as everywhere else)
            if math.hypot(mx_ - ne[0], my_ - ne[1]) < 13.0 and not S.get("approach"):
                if os.environ.get("ALAJO_DEBUG"):
                    print(f"crest wall piece ({pa[0] + S['anchor'][0]:.1f}, {pa[1] + S['anchor'][1]:.1f}) - ({pc[0] + S['anchor'][0]:.1f}, {pc[1] + S['anchor'][1]:.1f})", flush=True)
                if low:
                    C.out(cw, [q(pa, 0.0, -1.6), q(pc, 0.0, -1.6), q(pc, 0.0, 0.9), q(pa, 0.0, 0.9)], WALL, q(pa, 1.0, 0.0))
                    C.up(cw, [q(pa, 0.0, 0.9), q(pc, 0.0, 0.9), q(pc, 0.3, 0.9), q(pa, 0.3, 0.9)], WALL)
                    continue
                # the wall: its face from 1.6 m down the bank to 0.9 m over the crest, 0.3 m thick behind it
                C.out(cw, [q(pa, 0.0, -1.6), q(pc, 0.0, -1.6), q(pc, 0.0, 0.9), q(pa, 0.0, 0.9)], WALL, q(pa, 1.0, 0.0))
                C.up(cw, [q(pa, 0.0, 0.9), q(pc, 0.0, 0.9), q(pc, 0.3, 0.9), q(pa, 0.3, 0.9)], FASCIA)
                C.out(cw, [q(pa, 0.3, -0.2), q(pc, 0.3, -0.2), q(pc, 0.3, 0.9), q(pa, 0.3, 0.9)], WALL, q(pa, -1.0, 0.0))
                if le > 0.8 and rng.random() < 0.7:
                    w_ = min(le - 0.1, rng.choice((0.42, 0.6)))
                    k0 = rng.uniform(0.0, max(0.0, le - w_)) / le
                    k1 = k0 + w_ / le
                    L3 = lambda k, z_: (pa[0] + ex * k + nx * 0.01, pa[1] + ey * k + ny * 0.01, pa[2] + (pc[2] - pa[2]) * k + z_)
                    z0_ = rng.uniform(-1.3, -0.6)
                    PO.poster(cpst, rng, [L3(k0, z0_), L3(k1, z0_), L3(k1, z0_ + w_ * 1.35), L3(k0, z0_ + w_ * 1.35)],
                              q(pa, 1.0, 0.0), PMATS)
            elif not low:
                ra, rc = q(pa, 0.25, 0.0), q(pc, 0.25, 0.0)
                wall_lines["barrier"].append([list(ra), list(rc), [nx, ny]])
                if not in_model:
                    continue
                for h in (0.55, 1.05):
                    tube(cw, (ra[0], ra[1], ra[2] + h), (rc[0], rc[1], rc[2] + h), 0.022, STEEL)
                posts.append((post, ra, math.atan2(ey, ex), (1.0, 1.0, 1.08)))
        cw.done()
        if cpst:
            cpst.done()

    # ------------------------------------------------------------------------------------------ the abutments
    ab = A.Builder("alj-abutments")
    pst = A.Builder("alj-posters")
    wing_n = wing_s = 0.0

    def seat_z(d):
        return min(zroad(d, 0.0), zroad(d, 1.0)) - DROP - SLAB - GIRDER - 0.08

    for d_face, back in ((dW, -1.0), (dE, 1.0)):
        sa, sb = sS(d_face) - 0.6, sN(d_face) + 0.6
        zs = seat_z(d_face)
        foot = min(tz(*XY(s, d_face)) for s in (sa, (sa + sb) / 2, sb)) - 0.5
        # the face, the seat behind it, the backwall up to the slab
        ab.obox(FR, sa, sb, *sorted((d_face, d_face + back * 1.0)), foot, zs, WALL)      # (its foot under the ground)
        ab.obox(FR, sa, sb, *sorted((d_face + back * 0.8, d_face + back * 1.25)), zs, min(zroad(d_face, 0.0), zroad(d_face, 1.0)) - DROP - SLAB, WALL)
        if low:
            continue
        # a grimy foot, form joints every 2.4 m
        nf = (-back * e[0], -back * e[1])                 # the face's outward normal (towards the street or the track)
        P = lambda s, z, k=0.004: (XY(s, d_face)[0] + nf[0] * k, XY(s, d_face)[1] + nf[1] * k, z)
        g_top = lambda s: tz(*XY(s, d_face - back * 0.5)) + 1.25
        sv = [lerp(sa, sb, k / 12) for k in range(13)]
        for i in range(12):
            C.out(ab, [P(sv[i], foot + 0.4), P(sv[i + 1], foot + 0.4), P(sv[i + 1], g_top(sv[i + 1])), P(sv[i], g_top(sv[i]))], GRIME,
                  (*XY((sv[i] + sv[i + 1]) / 2, d_face + back), zs / 2))
        s_ = sa + 1.2
        while s_ < sb - 0.6:
            C.out(ab, [P(s_ - 0.025, foot + 0.4, 0.006), P(s_ + 0.025, foot + 0.4, 0.006), P(s_ + 0.025, zs, 0.006), P(s_ - 0.025, zs, 0.006)],
                  JOINT, (*XY(s_, d_face + back), zs / 2))
            s_ += 2.4
        # posters: thick along the street's wall at a walker's height, fewer by the track. As Street View has them (sv02):
        # the old ones torn pale in layers, the fresh ones pasted as campaigns, two to six copies of one poster side by
        # side in a row or two; each a layer of its own off the wall (overlapping on one plane they flickered)
        n_p = int((sb - sa) * (0.7 if back < 0 else 0.5))
        lay = [0]

        def paste(s0, z0, w, h, r_, kind):
            lay[0] += 1
            k_ = 0.008 + 0.0015 * (lay[0] % 12)
            PO.poster(pst, r_, [P(s0, z0, k_), P(s0 + w, z0, k_), P(s0 + w, z0 + h, k_), P(s0, z0 + h, k_)],
                      (*XY(s0 + w / 2, d_face + back), z0 + h / 2), PMATS, kind)
        for _ in range(n_p // 2):
            w = rng.choice((0.42, 0.6, 0.8))
            s0 = rng.uniform(sa + 0.3, sb - 0.3 - w)
            paste(s0, tz(*XY(s0, d_face - back * 0.5)) + rng.uniform(0.5, 2.2 if back < 0 else 1.8), w, w * rng.uniform(1.25, 1.45), rng, "torn")
        placed = []
        for _ in range(max(1, n_p // 5)):
            w = rng.choice((0.42, 0.42, 0.6)) if back < 0 else rng.choice((0.42, 0.6))
            h = w * 1.35
            ncol, nrow = rng.choice((2, 2, 3, 3, 4)), rng.choice((1, 1, 2))
            cw_ = ncol * (w + 0.02)
            for _try in range(12):
                s0 = rng.uniform(sa + 0.3, sb - 0.3 - cw_)
                z0 = tz(*XY(s0, d_face - back * 0.5)) + rng.uniform(1.0, 2.2 if back < 0 else 1.6)
                box = (s0 - 0.1, z0 - 0.1, s0 + cw_ + 0.1, z0 + nrow * (h + 0.02) + 0.1)
                if all(box[2] < q[0] or q[2] < box[0] or box[3] < q[1] or q[3] < box[1] for q in placed):
                    break
            else:
                continue
            placed.append(box)
            seed = rng.randrange(1 << 30)
            kind = rng.choice(("flyer", "flyer", "print"))
            for rr in range(nrow):
                for cc in range(ncol):
                    paste(s0 + cc * (w + 0.02), z0 + rr * (h + 0.02), w, h, random.Random(seed), kind)
        if back < 0 and rng.random() < 0.5:                 # (and a banner or two)
            s0 = rng.uniform(sa + 0.3, sb - 2.1)
            paste(s0, tz(*XY(s0, d_face - back * 0.5)) + rng.uniform(2.0, 2.6), 1.8, rng.uniform(0.8, 1.1), rng, None)

    # the wing walls: on along the west abutment's line beyond the deck, retaining the embankment's flanks, their tops on
    # its surface; the north one of ribbed precast panels
    for sgn, start in ((1.0, sN(dW) + 0.6), (-1.0, sS(dW) - 0.6)):
        s_ = start
        run = []
        while True:
            x_, y_ = XY(s_, dW - 0.3)
            top = fill_top(x_, y_) + 0.25
            if top < tz(*XY(s_, dW + 1.0)) + 0.6 or abs(s_ - start) > 30.0:
                break
            run.append((s_, top))
            s_ += sgn * 1.0
        if sgn > 0:
            wing_n = abs(s_ - start)
        else:
            wing_s = abs(s_ - start)
        for (sa_, ta), (sb_, tb) in zip(run, run[1:]):
            fa = min(tz(*XY(sa_, dW + 0.5)), tz(*XY(sb_, dW + 0.5))) - 0.5
            mat = WALL if (sgn < 0 or low) else RIB
            # (its top slopes with the embankment's surface: the face, the back and the top as quads, the ends below)
            C.out(ab, [PF(sa_, dW, fa), PF(sb_, dW, fa), PF(sb_, dW, tb), PF(sa_, dW, ta)], mat, PF((sa_ + sb_) / 2, dW - 2.0, fa))
            C.out(ab, [PF(sa_, dW - 0.5, fa), PF(sb_, dW - 0.5, fa), PF(sb_, dW - 0.5, tb), PF(sa_, dW - 0.5, ta)], mat,
                  PF((sa_ + sb_) / 2, dW + 2.0, fa))
            C.up(ab, [PF(sa_, dW, ta), PF(sb_, dW, tb), PF(sb_, dW - 0.5, tb), PF(sa_, dW - 0.5, ta)], mat)
            if not low:
                C.up(ab, [PF(sa_, dW + 0.08, ta + 0.15), PF(sb_, dW + 0.08, tb + 0.15), PF(sb_, dW - 0.6, tb + 0.15), PF(sa_, dW - 0.6, ta + 0.15)], WALL)
                C.out(ab, [PF(sa_, dW + 0.08, ta), PF(sb_, dW + 0.08, tb), PF(sb_, dW + 0.08, tb + 0.15), PF(sa_, dW + 0.08, ta + 0.15)], WALL,
                      PF((sa_ + sb_) / 2, dW - 2.0, ta))
                if sgn > 0:                                  # the panels' ribs, every 1.2 m
                    for sr in (sa_ + 0.3 * sgn, sa_ + 0.9 * sgn):
                        zr = ta + (tb - ta) * (sr - sa_) / (sb_ - sa_)
                        ab.obox(FR, sr - 0.12, sr + 0.12, dW, dW + 0.07, fa + 0.3, zr, RIB)
        if run:                                              # (the wall's end)
            s_e, t_e = run[-1]
            fa = tz(*XY(s_e, dW + 0.5)) - 0.5
            C.out(ab, [PF(s_e, dW, fa), PF(s_e, dW - 0.5, fa), PF(s_e, dW - 0.5, t_e), PF(s_e, dW, t_e)], WALL, PF(s_e - sgn, dW - 0.25, fa))
    # the east abutment's returns under the fascias: down the bank's face beside the deck (the bank is not modelled
    # under the deck)
    if S["slopes"]["rock"]:
        def bank_z(x, y):
            best = None
            for t in rock_t + grass_t:
                p, q, r = (V[j] for j in t)
                if x < min(p[0], q[0], r[0]) or x > max(p[0], q[0], r[0]) or y < min(p[1], q[1], r[1]) or y > max(p[1], q[1], r[1]):
                    continue
                den = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1])
                if abs(den) < 1e-9:
                    continue
                l1 = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / den
                l2 = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / den
                if min(l1, l2, 1 - l1 - l2) >= -1e-6:
                    z = l1 * p[2] + l2 * q[2] + (1 - l1 - l2) * r[2]
                    best = z if best is None else max(best, z)
            return best
        for q, out_s in ((pS, -1.0), (pN, 1.0)):
            d_ = dE
            while d_ < d1 - 0.5:                              # (under the parapets only: beyond them is the road on its ground)
                d2 = min(d_ + 1.0, d1)
                sa_, sb_ = s_at(q, d_) + out_s * 0.32, s_at(q, d2) + out_s * 0.32
                za_ = bank_z(*XY(sa_ + out_s * 0.6, d_))
                zb_ = bank_z(*XY(sb_ + out_s * 0.6, d2))
                zr = z_at(q, d_) - DROP - SLAB - GIRDER - 0.05
                if za_ is None or zb_ is None or min(za_, zb_) > zr:
                    break
                lo = min(tz(*XY(sa_, d_)), tz(*XY(sb_, d2))) - 0.4
                fr, L = A.frame_of(XY(sa_, d_), XY(sb_, d2))
                ab.obox(fr, 0.0, L, -0.25, 0.25, lo, zr, WALL)
                d_ = d2
    ab.done()

    # ------------------------------------------------------------------------------------------ the pier wall
    pw = A.Builder("alj-pier")
    sa, sb = sS(dP) - 0.7, sN(dP) + 0.7
    ztop = min(zroad(dP, 0.0), zroad(dP, 1.0)) - DROP - SLAB - GIRDER
    zcap = ztop - CAP
    floor = min(tz(*XY(s, dP)) for s in (sa, (sa + sb) / 2, sb)) - 0.4
    pw.obox(FR, sa - 0.3, sb + 0.3, dP - 0.65, dP + 0.65, zcap, ztop, PIERC, skip_bottom=False)
    if low:
        pw.obox(FR, sa, sb, dP - PIER_T / 2, dP + PIER_T / 2, floor, zcap, PIERC)
    else:  # (the columns' feet under the ground: no bottoms)
        L = sb - sa
        pitch = COL_W + OPEN_W
        n = max(1, int((L - COL_W) / pitch))
        s0 = sa + (L - n * OPEN_W - (n + 1) * COL_W) / 2 + COL_W      # the first opening's start
        opens = [(s0 + k * pitch, s0 + k * pitch + OPEN_W) for k in range(n)]
        zo = zcap - 0.55 - CHAMFER                            # the openings' straight sides end here
        edges = [sa] + [v for o in opens for v in o] + [sb]
        for a_, b_ in zip(edges[0::2], edges[1::2]):           # the columns
            if b_ - a_ > 0.05:
                pw.obox(FR, a_, b_, dP - PIER_T / 2, dP + PIER_T / 2, floor, zcap, PIERC)
        for a_, b_ in opens:                                  # over each opening the lintel, its corners chamfered
            for side in (-1, 1):
                t_ = dP + side * PIER_T / 2
                pts = [PF(a_, t_, zo), PF(a_ + CHAMFER, t_, zo + CHAMFER), PF(b_ - CHAMFER, t_, zo + CHAMFER), PF(b_, t_, zo),
                       PF(b_, t_, zcap), PF(a_, t_, zcap)]
                C.out(pw, pts, PIERC, PF((a_ + b_) / 2, dP - side, (zo + zcap) / 2))
            for (s_a, z_a), (s_b, z_b) in (((a_, zo), (a_ + CHAMFER, zo + CHAMFER)), ((a_ + CHAMFER, zo + CHAMFER), (b_ - CHAMFER, zo + CHAMFER)),
                                           ((b_ - CHAMFER, zo + CHAMFER), (b_, zo))):
                C.out(pw, [PF(s_a, dP - PIER_T / 2, z_a), PF(s_b, dP - PIER_T / 2, z_b), PF(s_b, dP + PIER_T / 2, z_b), PF(s_a, dP + PIER_T / 2, z_a)],
                      PIERC, PF((s_a + s_b) / 2, dP, zcap))
        # the columns' grime and posters (all over the street's side, some on the track's)
        for a_, b_ in zip(edges[0::2], edges[1::2]):
            if b_ - a_ < 0.5:
                continue
            for side, dens in ((-1, 7), (1, 2)):
                t_ = dP + side * (PIER_T / 2 + 0.004)
                g0 = tz(*XY((a_ + b_) / 2, dP + side * 1.5))
                C.out(pw, [PF(a_, t_, floor + 0.3), PF(b_, t_, floor + 0.3), PF(b_, t_, g0 + 1.1), PF(a_, t_, g0 + 1.1)], GRIME,
                      PF((a_ + b_) / 2, dP, g0))
                # (torn layers, each its own small step off the face, then now and then a campaign of two or three
                # alike on top, side by side: a column face 7 posters thick at random had them stacked like tiles)
                for i_ in range(dens):
                    w = rng.choice((0.42, 0.5, 0.6))
                    h = w * rng.uniform(1.25, 1.45)
                    x0 = rng.uniform(a_ + 0.05, b_ - 0.05 - w)
                    z0 = g0 + rng.uniform(0.6, 2.2)
                    t2 = dP + side * (PIER_T / 2 + 0.008 + 0.0015 * i_)
                    PO.poster(pst, rng, [PF(x0, t2, z0), PF(x0 + w, t2, z0), PF(x0 + w, t2, z0 + h), PF(x0, t2, z0 + h)],
                              PF(x0 + w / 2, dP, z0 + h / 2), PMATS, "torn")
                if side < 0 and rng.random() < 0.65:
                    w = rng.choice((0.38, 0.42))
                    h = w * 1.35
                    n_ = min(3, int((b_ - a_ - 0.1) // (w + 0.02)))
                    if n_ >= 1:
                        x0 = a_ + 0.05 + rng.uniform(0.0, max(0.0, (b_ - a_ - 0.1) - n_ * (w + 0.02)))
                        z0 = g0 + rng.uniform(1.2, 1.9)
                        t2 = dP + side * (PIER_T / 2 + 0.008 + 0.0015 * (dens + 1))
                        seed, kind = rng.randrange(1 << 30), rng.choice(("flyer", "print"))
                        for c_ in range(n_):
                            xa = x0 + c_ * (w + 0.02)
                            PO.poster(pst, random.Random(seed), [PF(xa, t2, z0), PF(xa + w, t2, z0), PF(xa + w, t2, z0 + h), PF(xa, t2, z0 + h)],
                                      PF(xa + w / 2, dP, z0 + h / 2), PMATS, kind)
    pw.done()
    pst.done()

    # ------------------------------------------------------------------------------------------ the drain at the west wall's foot
    if not low:
        dr = A.Builder("alj-drain")
        sa_, sb_ = sS(dW) - 0.6, sN(dW) + 0.6               # (under the deck: along the wings the ground rises over it)
        k_ = max(2, int((sb_ - sa_) / 2.0))
        for i in range(k_):
            a_, b_ = lerp(sa_, sb_, i / k_), lerp(sa_, sb_, (i + 1) / k_)
            ga, gb = tz(*XY(a_, dW + 0.6)), tz(*XY(b_, dW + 0.6))
            g = min(ga, gb)
            dr.obox(FR, a_, b_, dW + 0.05, dW + 0.6, g - 0.4, g - 0.38, DRAIN)            # its floor
            dr.obox(FR, a_, b_, dW + 0.6, dW + 0.75, g - 0.4, g + 0.06, FOOT)              # its kerb on the street's side
        dr.done()

    # (ALAJO_DATUM: the ground at the anchor the game places the model at, when the site's own datum differs: the
    # model's levels are over the site's datum, so every object moves by the difference; the walls' file keeps the
    # site's datum, which is what its levels are over)
    if os.environ.get("ALAJO_DATUM"):
        dz_ = float(S.get("datum", 0.0)) - float(os.environ["ALAJO_DATUM"])
        for ob in bpy.data.objects:
            if ob.parent is None:
                ob.location.z += dz_
    if low:
        A.export("cut-alajo-low")
    else:
        A.instances("alj_posts", posts)
        if os.environ.get("ACCRA_LANDMARK_OUT"):
            json.dump(wall_lines, open(os.path.join(os.environ["ACCRA_LANDMARK_OUT"], "alajo-walls.json"), "w"))
        A.export("cut-alajo", gpu_instances=True, texcoords=True)


def interp(xs, ys, x):
    if x <= xs[0]:
        return ys[0]
    for i in range(len(xs) - 1):
        if x <= xs[i + 1]:
            k = (x - xs[i]) / ((xs[i + 1] - xs[i]) or 1.0)
            return ys[i] + (ys[i + 1] - ys[i]) * k
    return ys[-1]


def interp_line(pts, ln, x, y):
    """the level of a polyline (3D points) at the point nearest (x, y)"""
    return interp(ln.acc, [p[2] for p in pts], ln.near(x, y)[1])


build(low=False)
build(low=True)
