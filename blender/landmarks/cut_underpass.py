"""The Spintex - East Legon underpass, Accra: the road under the Accra-Tema Motorway in a single-cell box, its portals,
wing walls and stone-pitched cutting, the lamps under its soffit; and beside it the old cattle crossing.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_underpass.py

Kobina, 8 Nov 2026: "the east legon - spintex under bridge which you didn't draw but made as disconnected roads (note
the lights beneath)"; 10 Nov, of the first models: "your initial models were shit. do a good job. visually inspect you
work for defects on all sides at all angles"; 13 Nov: "let's model the rest of the interchanges. start with east legon
underpass". OSM maps both passages as tunnels, which the roads stage used to drop. The pipeline keeps them, digs the
road down under the motorway and grades the ground (earthworks.py site "underpass" -> blender/sites/cut-underpass.json:
the banks, and the designed roads' lines and levels): this script builds on that.

References, looked at only (Google Street View Aug 2024 at both portals, in the box, down both approaches and on the
motorway over it, re-taken 13 Nov into docs/screens/interchanges/refs/underpass; the 2018 news photos;
docs/hero/interchanges/underpass-notes.md, underpass-plan.md):
- a single-cell reinforced-concrete box, 8.5 m clear, about 3.9 m high (signed 3.3 m), 55.7 m long, its south face
  centre at (6951.3, 2103.4) and its north at (6947.2, 2158.9); the motorway over it at grade, no parapets;
- each headwall square to the road and about a metre wider than the opening either side: a lower band (the slab's
  edge) with the round 3.3 m height sign at its middle, a shadow line, an upper parapet with posters along it ("2018"
  cast into the south one, right of centre); the opening's top edge chamfered;
- wing walls about 7 m long in line with the box's inner walls, about 0.6 m thick, their tops (a coping) falling with
  the slope to about a metre at the end; on the south-west a low concrete planter box at the foot of the pitching, on
  the south-east wing a grey louvred cabinet, a small concrete block at the north-west wing's end;
- the approaches between grouted stone-pitched banks (grey rubble in pale mortar, a concrete coping along the crest,
  movement joints about every 5 m) on both sides of the road, and on both sides of the old crossing's;
- inside: plain cast walls with board marks, grimy, pasted over with posters and flyers from the wall's foot to about
  2.9 m, sand drifted along both walls' feet; a dark soffit with two rows of round lamps a little in from the walls,
  staggered, lit by day too;
- over the south portal a pipe gantry (three posts and a top rail, a torn banner on it); over the north a bare
  billboard frame of two posts and two stacked trusses; yellow-and-black chevron boards on the east bank of the
  south approach's curve;
- 27 m west the old cattle crossing (1965), 4.5 m wide, about 41 m long, a dark one-way lane: plain portals.
Left out: the stepped concrete platform beside the north-west wing (the banks here stand at one slope from the roads'
level strip: it would be buried), the free-standing billboards round the site, the poster boards on the north
approach's median, the double-arm
street lights (the game's own), the drain channel at the east bank's foot and the planters on the west footway (the
roads' level strip is 1.2 m: no room for them).

A low version (cut-underpass-low.glb) is drawn on Low and Medium and is the game's collision (col "low"): the banks, the
boxes' walls and the wing walls; no posters, lamps, signs or steel.
"""
import math
import os
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402
import murals as M  # noqa: E402

# (world metres) the boxes: the south and north faces' centres, clear width, clear height, the way that runs in it
BOXES = [
    {"name": "box", "s": (6951.3, 2103.4), "n": (6947.2, 2158.9), "w": 8.5, "h": 3.6, "way": 120725688, "lamps": True,
     "head": 2.0, "wing": 7.0, "wing_t": 0.6, "flare": 2.5, "cover": 8.0},
    {"name": "old", "s": (6921.0, 2101.0), "n": (6923.5, 2142.5), "w": 4.5, "h": 3.2, "way": 1352894214, "lamps": False,
     "head": 1.4, "wing": 5.0, "wing_t": 0.45, "flare": 1.2, "cover": 6.5},
]
WALL_T, ROOF_T = 0.45, 0.6
LAMP_IN, LAMP_EVERY = 0.6, 6.5
BAND = 1.25                     # the headwall's lower band (the slab's edge) over the opening; the parapet above it
WALK = 0.13                     # the roads' walk over the road (sidewalks 13 cm)
PITCH = 1.6                     # the pitching's texture coordinates per metre (the shader's rubble is 0.42: stones of 0.26 m)
M_CUT = 1.2                     # the roads' level strip beyond their edge at this site (earthworks.py "underpass" m_cut)
LOFT = 5.0                      # past a wing wall's end, metres over which its bank meets the banks' own
POSTERS = (["#f1eee6", "#e8e3d5", "#f6f3ec", "#dcd9d0", "#ece4c8"],                       # pale: flyers' paper
           ["#c8261f", "#1d7f45", "#efc21b", "#27499a", "#5f2a80", "#161616", "#e57420", "#0e6874", "#9a1b2b", "#d84f86"],
           ["#7d6450", "#4f6a8a", "#a0815f", "#3e4a3a", "#8c5a46", "#6e7f96"],             # mid: photographs
           ["#1a1a1a", "#2b3f8c", "#a81e1e"])                                             # ink: lines of print


def FP(frame, s, d, z):
    """a point in a box's frame: s along it, d across it (to the right of travel), z up. A frame may carry a shear
    (k at the south face, k at the north face, the box's length): its faces then lie along the motorway over them, not
    square to the box (the shear k in between the faces runs evenly from one to the other; past them it stays)"""
    (ox, oy), (tx, ty), (nx, ny) = frame[:3]
    if len(frame) > 3:
        k0, k1, lk = frame[3]
        s = s + (k0 + (k1 - k0) * min(1.0, max(0.0, s / lk))) * d
    return (ox + tx * s + nx * d, oy + ty * s + ny * d, z)


def interp(xs, ys, x):
    if x <= xs[0]:
        return ys[0]
    for i in range(len(xs) - 1):
        if x <= xs[i + 1]:
            k = (x - xs[i]) / (xs[i + 1] - xs[i] or 1.0)
            return ys[i] + (ys[i + 1] - ys[i]) * k
    return ys[-1]


def sbox(bld, frame, s0, s1, d0, d1, z0, z1, mat):
    """a box in a box's frame, sheared with it (Builder.obox takes no shear)"""
    c = FP(frame, (s0 + s1) / 2, (d0 + d1) / 2, (z0 + z1) / 2)
    P = lambda s, d, z: FP(frame, s, d, z)
    for q in ([P(s0, d0, z1), P(s1, d0, z1), P(s1, d1, z1), P(s0, d1, z1)], [P(s0, d0, z0), P(s1, d0, z0), P(s1, d0, z1), P(s0, d0, z1)],
              [P(s1, d0, z0), P(s1, d1, z0), P(s1, d1, z1), P(s1, d0, z1)], [P(s1, d1, z0), P(s0, d1, z0), P(s0, d1, z1), P(s1, d1, z1)],
              [P(s0, d1, z0), P(s0, d0, z0), P(s0, d0, z1), P(s0, d1, z1)]):
        C.out(bld, q, mat, c)


class Line:
    """a polyline in plan: the station and distance of a point's nearest point on it, the point at a station"""

    def __init__(self, pts):
        self.p = [(float(p[0]), float(p[1])) for p in pts]
        self.acc = [0.0]
        for i in range(len(self.p) - 1):
            self.acc.append(self.acc[-1] + math.dist(self.p[i], self.p[i + 1]))

    def near(self, x, y):
        best = (1e18, 0.0)
        for i in range(len(self.p) - 1):
            (ax_, ay_), (bx_, by_) = self.p[i], self.p[i + 1]
            dx, dy = bx_ - ax_, by_ - ay_
            ll = dx * dx + dy * dy or 1e-12
            k = max(0.0, min(1.0, ((x - ax_) * dx + (y - ay_) * dy) / ll))
            d2 = (ax_ + dx * k - x) ** 2 + (ay_ + dy * k - y) ** 2
            if d2 < best[0]:
                best = (d2, self.acc[i] + k * math.sqrt(ll))
        return math.sqrt(best[0]), best[1]

    def at(self, s):
        s = max(0.0, min(self.acc[-1], s))
        for i in range(len(self.p) - 1):
            if s <= self.acc[i + 1] or i == len(self.p) - 2:
                k = (s - self.acc[i]) / ((self.acc[i + 1] - self.acc[i]) or 1.0)
                return (self.p[i][0] + (self.p[i + 1][0] - self.p[i][0]) * k, self.p[i][1] + (self.p[i + 1][1] - self.p[i][1]) * k)


def plate(b, O, R, N, x0, y0, x1, y1, depth, mat, base=0.0):
    """a raised plate on a wall: O the wall's origin (3D), R its right (unit, horizontal), N its outward normal; x, y
    in metres right and up from O; `depth` proud of the wall, standing on `base` (already proud)"""
    def P(x, y, d):
        return (O[0] + R[0] * x + N[0] * d, O[1] + R[1] * x + N[1] * d, O[2] + y)
    behind = P((x0 + x1) / 2, (y0 + y1) / 2, base - 1.0)
    f = [P(x0, y0, base + depth), P(x1, y0, base + depth), P(x1, y1, base + depth), P(x0, y1, base + depth)]
    C.out(b, f, mat, behind)
    if depth > 0.004:
        r = [P(x0, y0, base), P(x1, y0, base), P(x1, y1, base), P(x0, y1, base)]
        for i in range(4):
            C.out(b, [r[i], r[(i + 1) % 4], f[(i + 1) % 4], f[i]], mat, P((x0 + x1) / 2, (y0 + y1) / 2, base))


SEG = {"0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "8": "abcdefg", "m": ""}


def digit(b, O, R, N, x, y, w, h, t, depth, ch, mat):
    """a seven-segment figure, its lower left corner at (x, y), w wide and h high, strokes t"""
    segs = {"a": (x, y + h - t, x + w, y + h), "d": (x, y, x + w, y + t), "g": (x, y + h / 2 - t / 2, x + w, y + h / 2 + t / 2),
            "f": (x, y + h / 2, x + t, y + h), "e": (x, y, x + t, y + h / 2), "b": (x + w - t, y + h / 2, x + w, y + h),
            "c": (x + w - t, y, x + w, y + h / 2)}
    for k in SEG[ch]:
        plate(b, O, R, N, *segs[k], depth, mat)


def disc(b, O, R, N, cx, cy, r0, r1, d, mat, n=20):
    """a ring (r0 > 0) or a disc (r0 = 0) on a wall, d proud"""
    def P(x, y):
        return (O[0] + R[0] * x + N[0] * d, O[1] + R[1] * x + N[1] * d, O[2] + y)
    behind = P(cx, cy)
    behind = (behind[0] - N[0], behind[1] - N[1], behind[2])
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        if r0 <= 0:
            C.out(b, [P(cx, cy), P(cx + r1 * math.cos(a0), cy + r1 * math.sin(a0)), P(cx + r1 * math.cos(a1), cy + r1 * math.sin(a1))], mat, behind)
        else:
            C.out(b, [P(cx + r0 * math.cos(a0), cy + r0 * math.sin(a0)), P(cx + r1 * math.cos(a0), cy + r1 * math.sin(a0)),
                      P(cx + r1 * math.cos(a1), cy + r1 * math.sin(a1)), P(cx + r0 * math.cos(a1), cy + r0 * math.sin(a1))], mat, behind)


def height_sign(b, O, R, N, cx, cy, mats):
    """the round height-limit sign: a red ring on white, "3.3" in black, on a thin backing plate"""
    red, white, black, grey = mats
    disc(b, O, R, N, cx, cy, 0.0, 0.40, 0.03, grey)
    disc(b, O, R, N, cx, cy, 0.0, 0.37, 0.035, white)
    disc(b, O, R, N, cx, cy, 0.28, 0.37, 0.04, red)
    digit(b, O, R, N, cx - 0.21, cy - 0.11, 0.12, 0.22, 0.03, 0.04, "3", black)
    plate(b, O, R, N, cx - 0.06, cy - 0.11, cx - 0.025, cy - 0.075, 0.04, black)
    digit(b, O, R, N, cx - 0.01, cy - 0.11, 0.12, 0.22, 0.03, 0.04, "3", black)
    plate(b, O, R, N, cx + 0.14, cy - 0.11, cx + 0.22, cy - 0.04, 0.04, black)       # (the "m", small)
    # the arrowheads above and below the figures
    for sgn in (1, -1):
        y0 = cy + sgn * 0.16
        P = lambda x, y: (O[0] + R[0] * x + N[0] * 0.04, O[1] + R[1] * x + N[1] * 0.04, O[2] + y)
        C.out(b, [P(cx - 0.05, y0), P(cx + 0.05, y0), P(cx, y0 + sgn * 0.07)], black,
              (O[0] + R[0] * cx - N[0], O[1] + R[1] * cx - N[1], O[2] + y0))


def poster(b, rng, pts4, inside, mats):
    """a poster, flyer or banner: four corners (lower left, lower right, upper right, upper left) on a wall face, set
    off it. As the walls have them: mostly pale flyers (a coloured head band, a picture, lines of print), some printed
    all over in a strong colour, banners white with a band and a picture. `mats`: (pale, strong, mid, ink)."""
    pale, strong, mid, ink = mats
    p0, p1, p2, p3 = pts4
    L = lambda a, c, k: tuple(a[i] + (c[i] - a[i]) * k for i in range(3))
    off = [(inside[i] - (p0[i] + p2[i]) / 2) for i in range(3)]
    n = math.sqrt(sum(o * o for o in off)) or 1.0
    lift = lambda p, k: tuple(p[i] - off[i] / n * 0.003 * k for i in range(3))

    def rect(u0, v0, u1, v1, m, k=1):
        """the part of the poster from u0 to u1 across and v0 to v1 up (0..1), k layers proud"""
        a, c = L(p0, p1, u0), L(p0, p1, u1)
        d, e = L(p3, p2, u0), L(p3, p2, u1)
        C.out(b, [lift(L(a, d, v0), k), lift(L(c, e, v0), k), lift(L(c, e, v1), k), lift(L(a, d, v1), k)], m, inside)

    wide = math.dist(p0, p1) > 1.5
    kind = "banner" if wide else rng.choices(("flyer", "print", "torn"), (0.55, 0.38, 0.07))[0]
    if kind == "torn":                               # the pale remains of one torn off
        rect(0, 0, 1, rng.uniform(0.3, 0.7), rng.choice(pale), 0)
        return
    body = rng.choice(pale) if kind != "print" else rng.choice(strong)
    rect(0, 0, 1, 1, body, 0)
    if kind == "banner":
        band = rng.choice(strong)
        if rng.random() < 0.5:
            rect(0, 0, 1, 0.22, band)
        else:
            rect(0, 0.78, 1, 1, band)
        rect(0.04, 0.28, 0.38, 0.74, rng.choice(mid))              # the picture: people, a building
        for k in range(3):
            v = 0.62 - k * 0.12
            rect(0.45, v, rng.uniform(0.75, 0.95), v + 0.06, rng.choice(ink) if k else band)
        return
    head = rng.choice(strong) if kind == "flyer" else rng.choice(pale)
    hb = rng.uniform(0.14, 0.26)
    rect(0, 1 - hb, 1, 1, head)
    if rng.random() < 0.75:                          # the picture
        rect(rng.uniform(0.08, 0.2), rng.uniform(0.32, 0.42), rng.uniform(0.8, 0.92), 1 - hb - 0.04, rng.choice(mid))
    for k in range(rng.randint(1, 3)):               # lines of print under it
        v = 0.08 + k * 0.08
        rect(0.1, v, rng.uniform(0.55, 0.9), v + 0.045, rng.choice(ink) if kind == "flyer" else rng.choice(pale))


def build(low: bool) -> None:
    A.reset()
    S = A.site("cut-underpass")
    ax, ay = S["anchor"]
    rng = random.Random(1965)
    ROCK = A.op("pitch", "#a69f90", rough=0.96, wear=0.35)           # grouted random rubble, grey stones in pale mortar
    TURF = A.op("turf", "#6b7046", rough=0.97, wear=0.0)
    DIRT = A.op("render", "#ab8d6b", rough=1.0, wear=0.25)            # the covered top: bare dirt, as the verges are (his photo)
    CONC = A.op("concrete", "#9d9585", rough=0.9, wear=1.0)          # the portals: beige-grey, weathered
    COPE = A.op("concrete", "#aaa393", rough=0.9, wear=0.8)
    INNER = A.op("concrete", "#8f877a", rough=0.92, wear=1.0)        # the box's inside: grimy
    SOFF = A.op("concrete", "#6c6861", rough=0.95, wear=0.5)
    SOFF_OLD = A.op("concrete", "#4c4943", rough=0.95, wear=0.5)
    SAND = A.op("render", "#b8996b", rough=0.98, wear=0.1)
    LAMP = A.op("lamp", "#fff0d2")                                   # warm white, given off
    LAMPRIM = A.op("metal", "#8e9396", rough=0.5, metal=0.6, wear=0.3)
    STEEL = A.op("metal", "#4d5054", rough=0.6, metal=0.7, wear=0.5)
    RUST = A.op("metal", "#6e4a35", rough=0.75, metal=0.5, wear=0.6)
    CAB = A.op("louvre", "#7e8285", rough=0.6, metal=0.5, wear=0.4)
    SOIL = A.op("render", "#5d4b37", rough=1.0, wear=0.0)
    SIGN = (A.op("render", "#c8231f", rough=0.5, wear=0.2), A.op("render", "#f3f1ea", rough=0.5, wear=0.2),
            A.op("render", "#121212", rough=0.5, wear=0.1), A.op("metal", "#9a9ea2", rough=0.5, metal=0.6, wear=0.3))
    YEL, BLK = A.op("render", "#f2c41a", rough=0.5, wear=0.2), A.op("render", "#151515", rough=0.5, wear=0.1)
    BANNER = [A.op("render", c, rough=0.8, wear=0.3) for c in ("#5679b0", "#e3e0d6", "#8aa6cf")]
    PMATS = tuple([A.op("render", c, rough=0.75, wear=0.15) for c in g] for g in POSTERS)

    import bpy

    # ------------------------------------------------------------------------------------------ the roads
    def chain(ids):
        pts = []
        for i in ids:
            r = next(r for r in S["roads"] if r["id"] == i)
            p = r["pts"]
            if pts and math.dist(pts[-1][:2], p[-1][:2]) < math.dist(pts[-1][:2], p[0][:2]):
                p = p[::-1]
            pts += p if not pts else p[1:]
        return pts
    roads = {"box": chain([169117993, 120725688, 1098155260]), "old": chain([1448704646, 1352894214, 1357532789])}
    have = {r["id"] for r in S["roads"]}
    for k, i in (("pair-w", 705654547), ("pair-e", 120725687)):        # the north approach's one-way pair (banked links)
        if i in have:
            roads[k] = chain([i])
    lines = {k: Line(v) for k, v in roads.items()}

    def road_at(key, x, y):
        """the road's level and its station at a point (its nearest)"""
        ln = lines[key]
        s = ln.near(x, y)[1]
        return interp(ln.acc, [p[2] for p in roads[key]], s), s

    def nearest_road(x, y):
        return min(lines, key=lambda k: lines[k].near(x, y)[0])

    over = [p for r in S["roads"] if r["over"] for p in r["pts"]]

    def over_z(x, y):
        return min(over, key=lambda p: (p[0] - x) ** 2 + (p[1] - y) ** 2)[2] if over else 0.0

    # ------------------------------------------------------------------------------------------ the banks
    # Stone pitching on the steep faces, with texture coordinates of their own: metres along the road they face and
    # metres up the slope, so the rubble runs on across the faces' triangles (the shader's own would turn with each
    # face). The grass beyond the crest as it was.
    V = [tuple(p) for p in S["slopes"]["v"]]
    rock_t = [tuple(S["slopes"]["rock"][i:i + 3]) for i in range(0, len(S["slopes"]["rock"]), 3)]
    grass_t = [tuple(S["slopes"]["grass"][i:i + 3]) for i in range(0, len(S["slopes"]["grass"]), 3)]

    # what the boxes' covered tops take over (below): over and beside each box out to its cover's width, from one wing
    # walls' end to the other's. The banks' faces, ground and copings there are left out (they lay under the cover or
    # poked through it)
    # Each box's faces lie along the motorway's carriageway over them (Kobina, 14 Nov 2026: "align the lip-like guard
    # rail wall with the road above, at both sides"): the box's frame carries a shear, k at each face, from the
    # carriageway nearest that face (its direction there)
    over_lines_ = [Line(r["pts"]) for r in S["roads"] if r["over"]]

    def face_k(fr_, s_):
        x, y, _ = FP(fr_, s_, 0.0, 0.0)
        ln = min(over_lines_, key=lambda l_: l_.near(x, y)[0])
        st_ = ln.near(x, y)[1]
        (x0, y0), (x1, y1) = ln.at(st_ - 2.0), ln.at(st_ + 2.0)
        mx, my = x1 - x0, y1 - y0
        ms_, md_ = mx * fr_[1][0] + my * fr_[1][1], mx * fr_[2][0] + my * fr_[2][1]
        return ms_ / md_
    frames = {}
    covers = []
    for bx in BOXES:
        fr_, L_ = A.frame_of((bx["s"][0] - ax, bx["s"][1] - ay), (bx["n"][0] - ax, bx["n"][1] - ay))
        fr_ = (fr_[0], fr_[1], fr_[2], (face_k(fr_, 0.0), face_k(fr_, L_), L_))
        frames[bx["name"]] = (fr_, L_)
        covers.append((fr_, L_, bx["wing"] + LOFT, bx["w"] / 2 + WALL_T + bx["cover"]))
        print(f"  {bx['name']}: faces skewed to the motorway, k {fr_[3][0]:.3f} south, {fr_[3][1]:.3f} north")

    def in_cover(x, y, ms=0.0):
        for (((ox_, oy_), (tx_, ty_), (nx_, ny_), (k0_, k1_, lk_))), L_, wg, cw in covers:
            s_, d_ = (x - ox_) * tx_ + (y - oy_) * ty_, (x - ox_) * nx_ + (y - oy_) * ny_
            k_ = k0_ if s_ < 0 else k1_ if s_ > lk_ else k0_ + (k1_ - k0_) * s_ / lk_
            s_ -= k_ * d_                                   # (back through the shear)
            if -wg + ms <= s_ <= L_ + wg - ms and abs(d_) <= cw:
                return True
        return False
    mid3 = lambda t: ((V[t[0]][0] + V[t[1]][0] + V[t[2]][0]) / 3, (V[t[0]][1] + V[t[1]][1] + V[t[2]][1]) / 3)
    rock_all, grass_all = rock_t, grass_t
    rock_t = [t for t in rock_t if not in_cover(*mid3(t), 1.0)]          # (those across the loft's far end run on under it)
    # (the ground beside them where the cover lies over it or within 0.6 m under it: higher, it shows through; beyond, it is kept)
    grass_t = [t for t in grass_t if not (in_cover(*mid3(t)) and max(V[j][2] for j in t) < over_z(*mid3(t)) - 0.08 + 0.6)]

    def ground_z(x, y, fallback):
        """the banks' and their ground's height at a point (the highest kept triangle over it), else `fallback`: the
        cover's edges are stitched to it, so they meet the ground round them with no step"""
        best = None
        for t in rock_all + grass_all:                    # (all of them: what is left out lies under what replaces it)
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
        return fallback if best is None else best - 0.03

    def wind_up(t):
        p, q, r = (V[j] for j in t)
        return t if (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0 else (t[0], t[2], t[1])

    vinfo = {}
    for t in rock_all:
        for j in t:
            if j not in vinfo:
                k = nearest_road(V[j][0], V[j][1])
                zr, s = road_at(k, V[j][0], V[j][1])
                vinfo[j] = (k, s, zr)
    ub = M.UVBuilder("und-banks-rock")
    for t in rock_t:
        t = wind_up(t)
        uv = []
        for j in t:
            k, s, zr = vinfo[j]
            uv.append((s * PITCH, max(0.0, V[j][2] - zr) * 1.28 * PITCH))
        ub.face([V[j] for j in t], uv, ROCK)
    ub.done()
    # (under the motorway's carriageways and a metre and a half beside them the ground is dirt, as its verges are:
    # Kobina, 14 Nov 2026, "grass on road above": the grass blades the game grows on grass stood up through the decks)
    over_lines = [(Line(r["pts"]), r["hw"]) for r in S["roads"] if r["over"]]
    near_road = lambda t: any(min(ln.near(*V[j][:2])[0] for j in t) < hw_ + 1.5 or ln.near(*mid3(t))[0] < hw_ + 1.5 for ln, hw_ in over_lines)
    dirt_t = [t for t in grass_t if near_road(t)]
    grass_t = [t for t in grass_t if not near_road(t)]
    for name, ts, mat in (("grass", grass_t, TURF), ("verge", dirt_t, DIRT)):
        if ts:
            ob = bpy.data.objects.new(f"und-banks-{name}", A.template_mesh(f"und_banks_{name}", [tuple(V[j] for j in wind_up(t)) for t in ts], mat))
            bpy.context.scene.collection.objects.link(ob)

    # the crest of the pitching: the rock faces' edges that no other rock face shares and stand well over the road
    cnt = {}
    for t in rock_all:
        for a, c in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            cnt.setdefault((min(a, c), max(a, c)), []).append(t)
    if not low:
        cope = A.Builder("und-coping")
        for (a, c), ts in cnt.items():
            if len(ts) != 1:
                continue
            pa, pc = V[a], V[c]
            if min(pa[2] - vinfo[a][2], pc[2] - vinfo[c][2]) < 1.0 or in_cover((pa[0] + pc[0]) / 2, (pa[1] + pc[1]) / 2):
                continue
            o = V[[j for j in ts[0] if j not in (a, c)][0]]
            ex, ey = pc[0] - pa[0], pc[1] - pa[1]
            le = math.hypot(ex, ey) or 1.0
            nx, ny = -ey / le, ex / le
            if (o[0] - pa[0]) * nx + (o[1] - pa[1]) * ny > 0:                 # (outwards: away from the face)
                nx, ny = -nx, -ny
            w, up, dn = 0.32, 0.18, 0.2
            q = lambda p, k, dz: (p[0] + nx * k, p[1] + ny * k, p[2] + dz)
            C.up(cope, [q(pa, -0.06, up), q(pc, -0.06, up), q(pc, w, up), q(pa, w, up)], COPE)
            C.out(cope, [q(pa, -0.06, -dn), q(pc, -0.06, -dn), q(pc, -0.06, up), q(pa, -0.06, up)], COPE, q(pa, 1.0, 0.0))
            C.out(cope, [q(pa, w, -dn), q(pc, w, -dn), q(pc, w, up), q(pa, w, up)], COPE, q(pa, -1.0, 0.0))
        # movement joints down the pitching about every 5 m: thin concrete strips on the face, foot to crest
        rock_by_road = {}
        for t in rock_t:
            rock_by_road.setdefault(vinfo[t[0]][0], []).append(t)

        def face_z(x, y, ts):
            for t in ts:
                p, q, r = (V[j] for j in t)
                d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1])
                if abs(d) < 1e-9:
                    continue
                l1 = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / d
                l2 = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / d
                l3 = 1 - l1 - l2
                if min(l1, l2, l3) >= -1e-6:
                    return l1 * p[2] + l2 * q[2] + l3 * r[2]
            return None
        for key, ts in rock_by_road.items():
            ln = lines[key]
            smin = min(vinfo[j][1] for t in ts for j in t)
            smax = max(vinfo[j][1] for t in ts for j in t)
            s = math.ceil(smin / 5.0) * 5.0
            while s < smax:
                c0, c1 = ln.at(max(0.0, s - 0.5)), ln.at(s + 0.5)
                tx, ty = c1[0] - c0[0], c1[1] - c0[1]
                tl = math.hypot(tx, ty) or 1.0
                tx, ty = tx / tl, ty / tl
                c = ln.at(s)
                for side in (-1, 1):
                    nx, ny = ty * side, -tx * side
                    run = []
                    for k in range(0, 80):
                        dd = 3.0 + k * 0.25
                        x, y = c[0] + nx * dd, c[1] + ny * dd
                        z = face_z(x, y, ts)
                        if z is None:
                            if run:
                                break
                            continue
                        run.append((x, y, z))
                    if len(run) < 3:
                        continue
                    for i in range(len(run) - 1):
                        p, q = run[i], run[i + 1]
                        C.up(cope, [(p[0] - tx * 0.07, p[1] - ty * 0.07, p[2] + 0.04), (q[0] - tx * 0.07, q[1] - ty * 0.07, q[2] + 0.04),
                                    (q[0] + tx * 0.07, q[1] + ty * 0.07, q[2] + 0.04), (p[0] + tx * 0.07, p[1] + ty * 0.07, p[2] + 0.04)], COPE)
                s += 5.0
        cope.done()

    # ------------------------------------------------------------------------------------------ the boxes
    b = A.Builder("und-boxes")
    det = A.Builder("und-detail")                   # signs, steel, cabinet, planter, steps (not in the low version)
    pst = A.Builder("und-posters")
    lamps = A.Builder("und-lamps")
    for bx in BOXES:
        key = bx["name"]
        s0 = (bx["s"][0] - ax, bx["s"][1] - ay)
        n0 = (bx["n"][0] - ax, bx["n"][1] - ay)
        fr, L = frames[key]                                 # along the box from its south face to its north (sheared)
        (tx, ty), (nx, ny) = fr[1], fr[2]
        hw, WT, FL = bx["w"] / 2, bx["wing_t"], bx["flare"]
        old = key == "old"
        st = C.frange(-bx["wing"] - 2.0, L + bx["wing"] + 2.0, 2.0)
        zroad = [road_at(key, *FP(fr, s, 0.0, 0.0)[:2])[0] for s in st]
        zf = lambda s: interp(st, zroad, s) - 0.05         # the floor under the road
        sb = C.frange(0.0, L, 4.0)
        zt_ = [zf(s) + 0.05 + bx["h"] for s in sb]                 # (Kobina, 14 Nov: "the width of the tunnel you made looks smaller": it stood 4.4-5 m high)
        zr_ = [max(t + ROOF_T * 0.5, over_z(*FP(fr, s, 0.0, 0.0)[:2]) - 0.08) for s, t in zip(sb, zt_)]
        zt = lambda s: interp(sb, zt_, s)
        zr = lambda s: interp(sb, zr_, s)
        mid = lambda s: FP(fr, s, 0.0, 1.0)
        W_IN = SOFF_OLD if old else INNER
        # the walls' inner faces and the soffit
        for i in range(len(sb) - 1):
            a, c = sb[i], sb[i + 1]
            for side in (-1, 1):
                C.out(b, [FP(fr, a, side * hw, zf(a) - 0.3), FP(fr, c, side * hw, zf(c) - 0.3), FP(fr, c, side * hw, zt(c)),
                          FP(fr, a, side * hw, zt(a))], W_IN, mid((a + c) / 2))
                if not low:                                 # the walls' outer faces (seen only at the portals' edges)
                    C.out(b, [FP(fr, a, side * (hw + WALL_T), zf(a) - 0.3), FP(fr, c, side * (hw + WALL_T), zf(c) - 0.3),
                              FP(fr, c, side * (hw + WALL_T), zr(c)), FP(fr, a, side * (hw + WALL_T), zr(a))], CONC, mid((a + c) / 2))
            C.up(b, [FP(fr, a, -hw, zt(a)), FP(fr, c, -hw, zt(c)), FP(fr, c, hw, zt(c)), FP(fr, a, hw, zt(a))], SOFF_OLD if old else SOFF, down=True)

        # The old box's floor beside its track: a footway 0.12 m over the road each side, out to the walls (the bare
        # ground there grew the game's grass blades inside the box, up its walls, in the dark: a landmark's surface near
        # the ground holds them out, src/render/grass.ts LIE; look check 14 Nov)
        if old:
            rhw = next((r["hw"] for r in S["roads"] if r["id"] == bx["way"]), 2.5)
            ln_ = lines[key]
            for i in range(len(sb) - 1):
                a, c = sb[i], sb[i + 1]
                sides = []
                for s_ in (a, c):
                    x0, y0, _ = FP(fr, s_, 0.0, 0.0)
                    rx, ry = ln_.at(ln_.near(x0, y0)[1])
                    dr = (rx - x0) * nx + (ry - y0) * ny     # (the track's middle, metres across the box)
                    sides.append((dr - rhw - 0.05, dr + rhw + 0.05, zf(s_) + 0.17))
                (la, ra, za), (lc, rc, zc) = sides
                # (and under the track, 4 cm below its surface wall to wall: where the track runs close by a wall, the
                # ground left between was enough for blades)
                C.up(b, [FP(fr, a, -hw, zf(a) + 0.01), FP(fr, c, -hw, zf(c) + 0.01), FP(fr, c, hw, zf(c) + 0.01), FP(fr, a, hw, zf(a) + 0.01)], CONC)
                for d0a, d1a, d0c, d1c, toward in ((-hw, la, -hw, lc, 1.0), (ra, hw, rc, hw, -1.0)):
                    if max(d1a - d0a, d1c - d0c) < 0.02:
                        continue
                    C.up(b, [FP(fr, a, d0a, za), FP(fr, c, d0c, zc), FP(fr, c, d1c, zc), FP(fr, a, d1a, za)], CONC)
                    ka, kc = (d1a, d1c) if toward > 0 else (d0a, d0c)       # (its kerb, facing the track)
                    C.out(b, [FP(fr, a, ka, za - 0.17), FP(fr, c, kc, zc - 0.17), FP(fr, c, kc, zc), FP(fr, a, ka, za)], CONC,
                          FP(fr, (a + c) / 2, (ka + kc) / 2 - toward * 1.0, za))

        # The top, covered flat (Kobina, 14 Nov 2026: "the top does not have holes, it's covered flat"): over the box and
        # beside it, out to `cover` metres past its walls, the motorway's verges and median in bare dirt at the motorway's level (its
        # nearest carriageway's, 8 cm under the packs' decks, which lie over it where they run); over the box at least
        # the roof's thickness over the soffit. Beyond that a grass skirt down into the ground round it (the pipeline
        # lifts the motorway to clear the box, and the ground as it was lies lower here: dips and, along the box's walls,
        # slots down to the road were what showed).
        HW = hw + WT
        CW = hw + WALL_T + bx["cover"]

        def gz(s, d):
            x, y, _ = FP(fr, s, d, 0.0)
            z = over_z(x, y) - 0.08
            return max(z, zt(min(max(s, 0.0), L)) + ROOF_T * 0.5) if abs(d) <= hw + WALL_T + 0.01 and -0.01 <= s <= L + 0.01 else z
        dd_ = C.frange(-CW, CW, 2.0)

        def lip(s, d, fallback):
            """a point of the cover's edge slope: on the ground round it"""
            x, y, _ = FP(fr, s, d, 0.0)
            return (x, y, ground_z(x, y, fallback))
        for i in range(len(sb) - 1):
            a, c = sb[i], sb[i + 1]
            for j in range(len(dd_) - 1):
                d0, d1 = dd_[j], dd_[j + 1]
                C.up(b, [FP(fr, a, d0, gz(a, d0)), FP(fr, c, d0, gz(c, d0)), FP(fr, c, d1, gz(c, d1)), FP(fr, a, d1, gz(a, d1))], DIRT)
            for side in (-1, 1):                                # a lip down into the ground round it
                C.up(b, [FP(fr, a, side * CW, gz(a, side * CW)), FP(fr, c, side * CW, gz(c, side * CW)),
                         lip(c, side * (CW + 2.0), gz(c, side * CW) - 1.5), lip(a, side * (CW + 2.0), gz(a, side * CW) - 1.5)], DIRT)

        # the portals
        for end, s_at, out in ((0, 0.0, -1.0), (1, L, 1.0)):
            z_open = zt(s_at)
            z_top = max(zr(s_at) + 0.5, z_open + bx["head"])       # the parapet stands proud of the verge
            z_band = min(z_open + (BAND if not old else 0.8), z_top - 0.35)
            HW = hw + WT                                    # the headwall's half width: out to the wing walls' backs
            ins = FP(fr, s_at - out * 2.0, 0.0, (z_open + z_top) / 2)
            # the lower band, flush with the face; the parapet above set back 4 cm behind a shadow line
            C.out(b, [FP(fr, s_at, -HW, z_open), FP(fr, s_at, HW, z_open), FP(fr, s_at, HW, z_band), FP(fr, s_at, -HW, z_band)], CONC, ins)
            sp = s_at - out * 0.04
            C.up(b, [FP(fr, s_at, -HW, z_band), FP(fr, s_at, HW, z_band), FP(fr, sp, HW, z_band), FP(fr, sp, -HW, z_band)], CONC)
            C.out(b, [FP(fr, sp, -HW, z_band), FP(fr, sp, HW, z_band), FP(fr, sp, HW, z_top), FP(fr, sp, -HW, z_top)], CONC, ins)
            back = s_at - out * 0.45
            C.up(b, [FP(fr, sp, -HW, z_top), FP(fr, sp, HW, z_top), FP(fr, back, HW, z_top), FP(fr, back, -HW, z_top)], COPE)
            C.out(b, [FP(fr, back, -HW, zr(s_at)), FP(fr, back, HW, zr(s_at)), FP(fr, back, HW, z_top), FP(fr, back, -HW, z_top)], CONC,
                  FP(fr, s_at + out * 2.0, 0.0, z_top))
            for side in (-1, 1):                            # the parapet's ends
                C.out(b, [FP(fr, sp, side * HW, z_band), FP(fr, back, side * HW, z_band), FP(fr, back, side * HW, z_top),
                          FP(fr, sp, side * HW, z_top)], CONC, FP(fr, (sp + back) / 2, 0.0, z_top))
            # the opening's top edge chamfered (15 cm)
            C.out(b, [FP(fr, s_at, -hw, z_open), FP(fr, s_at, hw, z_open), FP(fr, s_at - out * 0.15, hw, z_open - 0.15),
                      FP(fr, s_at - out * 0.15, -hw, z_open - 0.15)], CONC, FP(fr, s_at - out * 2, 0.0, z_open + 1.0))
            C.up(b, [FP(fr, s_at - out * 0.15, -hw, z_open - 0.15), FP(fr, s_at - out * 0.15, hw, z_open - 0.15),
                     FP(fr, s_at - out * 0.6, hw, z_open - 0.15), FP(fr, s_at - out * 0.6, -hw, z_open - 0.15)], SOFF_OLD if old else SOFF, down=True)

            # wing walls splayed out from the box's inner walls (Kobina, 14 Nov 2026: "the flap like entrance concrete angle
            # in your model is tight"): their inner faces from the box's at the face to `flare` metres out at their
            # ends, WT thick, their tops (a coping) falling with the slope
            e = s_at + out * bx["wing"]
            FLR = bx["flare"]
            wfr = lambda s, s_at=s_at, e=e: (s - s_at) / (e - s_at)            # 0 at the face, 1 at the wall's end
            din = lambda s, FLR=FLR, wfr=wfr: hw + FLR * wfr(s)                # the inner face's distance off the axis
            zw0, zw1 = z_top - 0.1, zf(e) + 1.0
            wing_top = lambda s, zw0=zw0, zw1=zw1, wfr=wfr: zw0 + (zw1 - zw0) * wfr(s)
            sm = (s_at + e) / 2
            for side in (-1, 1):
                W = lambda s, k, z, side=side: FP(fr, s, side * (din(s) + k), z)
                inside = W(sm, WT / 2, (zw0 + zw1) / 2)
                for k in (0.0, WT):
                    C.out(b, [W(s_at, k, zf(s_at) - 0.3), W(e, k, zf(e) - 0.3), W(e, k, zw1), W(s_at, k, zw0)], CONC, inside)
                C.out(b, [W(e, 0.0, zf(e) - 0.3), W(e, WT, zf(e) - 0.3), W(e, WT, zw1), W(e, 0.0, zw1)], CONC, W(e - out, WT / 2, zw1))
                # the coping: 5 cm proud each side, 8 cm deep
                C.up(b, [W(s_at, -0.05, zw0 + 0.08), W(e, -0.05, zw1 + 0.08), W(e, WT + 0.05, zw1 + 0.08), W(s_at, WT + 0.05, zw0 + 0.08)], COPE)
                for k in (-0.05, WT + 0.05):
                    C.out(b, [W(s_at, k, zw0 - 0.02), W(e, k, zw1 - 0.02), W(e, k, zw1 + 0.08), W(s_at, k, zw0 + 0.08)], COPE, inside)
                C.out(b, [W(e, -0.05, zw1 - 0.02), W(e, WT + 0.05, zw1 - 0.02), W(e, WT + 0.05, zw1 + 0.08), W(e, -0.05, zw1 + 0.08)],
                      COPE, W(e - out, WT / 2, zw1))

            # in front of each wall, from the roads' level strip (their walk) out to it, paving at the walk's level;
            # behind it the ground level with the motorway's out to the cover's width, the pitching coming down to the
            # wall's top (0.3 m under it: the coping stands proud as in the pictures) at 1:0.8 as the banks do; past the
            # wall's end the bank lofted over LOFT metres from that to the banks' own (their toe at the roads' strip,
            # their crest lower: the ground as it was)
            RWAY = next(r["hw"] for r in S["roads"] if r["id"] == bx["way"])

            def toe(s, side):
                """the banks' toe off the axis on a side: the road's own centre, its half width and the level strip"""
                cx_, cy_, _ = FP(fr, s, 0.0, 0.0)
                rx_, ry_ = lines[key].at(lines[key].near(cx_, cy_)[1])
                return side * ((rx_ - cx_) * nx + (ry_ - cy_) * ny) + RWAY + M_CUT

            ws = C.frange(s_at, e, abs(e - s_at) / 6.0)
            uvp = lambda q: [((p[0] * tx + p[1] * ty) * PITCH, max(0.0, p[2] - zf(s_at)) * 1.28 * PITCH) for p in q]

            def flip(q):
                return q if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) >= 0 else [q[1], q[0], q[3], q[2]]
            for side in (-1, 1):
                rows = []
                for s in ws:
                    do = din(s) + WT
                    zg = gz(s, side * do)
                    zfoot = min(zg, wing_top(s) - 0.3)
                    dc = min(do + max(0.0, zg - zfoot) / 1.25, CW - 0.5)
                    rows.append((s, do, zfoot, dc, zg))
                cu = M.UVBuilder(f"und-cone-{key}-{end}-{side}")
                for (s0_, o0, f0, c0_, g0), (s1_, o1, f1, c1_, g1) in zip(rows, rows[1:]):
                    q = flip([FP(fr, s0_, side * o0, f0), FP(fr, s1_, side * o1, f1), FP(fr, s1_, side * c1_, g1), FP(fr, s0_, side * c0_, g0)])
                    cu.face(q, uvp(q), ROCK)
                    C.up(b, [FP(fr, s0_, side * c0_, g0), FP(fr, s1_, side * c1_, g1), FP(fr, s1_, side * CW, gz(s1_, side * CW)),
                             FP(fr, s0_, side * CW, gz(s0_, side * CW))], DIRT)
                    C.up(b, [FP(fr, s0_, side * CW, gz(s0_, side * CW)), FP(fr, s1_, side * CW, gz(s1_, side * CW)),
                             lip(s1_, side * (CW + 2.0), gz(s1_, side * CW) - 1.5), lip(s0_, side * (CW + 2.0), gz(s0_, side * CW) - 1.5)], DIRT)
                    # the paving in front of the wall
                    t0_, t1_ = toe(s0_, side), toe(s1_, side)
                    if din(s0_) > t0_ + 0.02 or din(s1_) > t1_ + 0.02:
                        zp0, zp1 = zf(s0_) + 0.05 + WALK + 0.01, zf(s1_) + 0.05 + WALK + 0.01
                        C.up(b, [FP(fr, s0_, side * min(t0_, din(s0_)), zp0), FP(fr, s1_, side * min(t1_, din(s1_)), zp1),
                                 FP(fr, s1_, side * din(s1_), zp1), FP(fr, s0_, side * din(s0_), zp0)], COPE)

                # the loft past the wall's end: sections across the bank from its toe to the cover's edge
                s_e, o_e, f_e, c_e, g_e = rows[-1]
                NU = 14

                def sec_a(u, s_e=s_e, o_e=o_e, f_e=f_e, c_e=c_e, g_e=g_e, side=side):
                    """the section at the wall's end, u from the toe (0) to the cover's edge (1): the paving to the wall,
                    over the wall's end, up its slope to the crest, the dirt to the edge"""
                    t_ = toe(s_e, side)
                    d = t_ + (CW - t_) * u
                    zp = zf(s_e) + 0.05 + WALK + 0.01
                    if d <= din(s_e):
                        z = zp
                    elif d <= o_e:
                        z = zp + (f_e - zp) * (d - din(s_e)) / max(1e-6, o_e - din(s_e))
                    elif d <= c_e:
                        z = f_e + (g_e - f_e) * (d - o_e) / max(1e-6, c_e - o_e)
                    else:
                        z = gz(s_e, side * d)
                    return d, z
                sl = C.frange(s_e, s_e + out * LOFT, 1.25)
                grid = []
                for si in sl:
                    t = abs(si - s_e) / LOFT
                    t_ = toe(si, side)
                    row = []
                    for k in range(NU + 1):
                        u = k / NU
                        da, za = sec_a(u)
                        d = t_ + (CW - t_) * u
                        x, y, _ = FP(fr, si, side * d, 0.0)
                        zb = ground_z(x, y, za) if t > 0 else za
                        row.append((x, y, za + (zb - za) * (t * t * (3 - 2 * t))))
                    x, y, _ = FP(fr, si, side * (CW + 2.0), 0.0)           # and its edge down onto the ground round it
                    row.append((x, y, ground_z(x, y, row[-1][2] - 1.5)))
                    grid.append(row)
                for r0, r1 in zip(grid, grid[1:]):
                    for k in range(NU + 1):
                        q = flip([r0[k], r0[k + 1], r1[k + 1], r1[k]])
                        steep = abs(q[1][2] - q[0][2]) > 0.45 * math.dist(q[0][:2], q[1][:2]) and k < NU
                        if steep:
                            cu.face(q, uvp(q), ROCK)
                        else:
                            C.up(b, q, DIRT)
                cu.done()

            if low:
                continue
            # the headwall's face: who is looking at it from outside has the box's right on their left at the north
            O = FP(fr, s_at, 0.0, z_open)
            kf = fr[3][0] if end == 0 else fr[3][1]           # (the face lies along the motorway: sheared)
            rl = math.hypot(nx + kf * tx, ny + kf * ty)
            R = ((nx + kf * tx) / rl, (ny + kf * ty) / rl)
            R = R if end == 0 else (-R[0], -R[1])
            N = (R[1], -R[0]) if end == 0 else (R[1], -R[0])
            if N[0] * tx + N[1] * ty > 0 if end == 0 else N[0] * tx + N[1] * ty < 0:
                N = (-N[0], -N[1])
            R3, N3 = (R[0], R[1], 0.0), (N[0], N[1], 0.0)
            if not old:
                height_sign(det, O, R3, N3, 0.15, BAND * 0.5, SIGN)
                Op = FP(fr, sp, 0.0, z_band)
                if end == 0:                                # "2018" cast in the south parapet, right of centre
                    for i, ch in enumerate("2018"):
                        digit(det, Op, R3, N3, 0.55 + i * 0.5, 0.12, 0.3, 0.46, 0.07, 0.025, ch, CONC)
                # posters pasted along the parapet: the south one's left half, a few on the north
                xs = -HW + 0.25
                while xs < (0.3 if end == 0 else HW - 0.6):
                    w = rng.choice((0.42, 0.42, 0.59))
                    if end == 1 and rng.random() < 0.6:
                        xs += w + rng.uniform(0.3, 1.5)
                        continue
                    hgt = w * 1.41 if w < 0.5 else 0.6
                    y0 = rng.uniform(0.05, 0.12)
                    y1 = min(z_top - z_band - 0.04, y0 + hgt)
                    P = lambda x, y: (Op[0] + R[0] * x + N[0] * 0.012, Op[1] + R[1] * x + N[1] * 0.012, Op[2] + y)
                    poster(pst, rng, [P(xs, y0), P(xs + w, y0), P(xs + w, y1), P(xs, y1)],
                           (Op[0] + R[0] * xs - N[0], Op[1] + R[1] * xs - N[1], Op[2] + y0), PMATS)
                    xs += w + rng.uniform(0.01, 0.06)
            # posters on the wing walls' inner faces, below their tops
            for side in (-1, 1):
                s = s_at + out * 0.3
                while abs(s - s_at) < bx["wing"] - 1.0:
                    w = rng.choice((0.42, 0.59, 0.59, 0.84))
                    h = w * 1.41 if w < 0.8 else 0.6
                    sa, sc = s, s + out * w
                    ztop = min(wing_top(sa), wing_top(sc)) - 0.15 - zf(sa)
                    if ztop > 0.9 and rng.random() < 0.85:
                        y0 = rng.uniform(0.3, max(0.31, min(1.2, ztop - h)))
                        y1 = min(ztop, y0 + h)
                        da, dc_ = side * (din(sa) - 0.012), side * (din(sc) - 0.012)
                        pts = [FP(fr, sa, da, zf(sa) + y0), FP(fr, sc, dc_, zf(sc) + y0), FP(fr, sc, dc_, zf(sc) + y1), FP(fr, sa, da, zf(sa) + y1)]
                        if side * out > 0:
                            pts = [pts[1], pts[0], pts[3], pts[2]]
                        poster(pst, rng, pts, FP(fr, s, side * (din(s) + 1.0), zf(s) + y0), PMATS)
                    s += out * (w + rng.uniform(0.02, 0.5))

        def wall_frame(end, side):
            """a wing wall's inner face as a frame: along it from the box's face to its end, and the sign of its
            normal that points to the road"""
            s_at_, e_ = (0.0, -bx["wing"]) if end == 0 else (L, L + bx["wing"])
            p0, p1 = FP(fr, s_at_, side * hw, 0.0)[:2], FP(fr, e_, side * (hw + bx["flare"]), 0.0)[:2]
            wf, _l = A.frame_of(p0, p1)
            ax_ = FP(fr, (s_at_ + e_) / 2, 0.0, 0.0)
            sgn = 1.0 if (ax_[0] - p0[0]) * wf[2][0] + (ax_[1] - p0[1]) * wf[2][1] > 0 else -1.0
            return wf, sgn
        PL_S, CAB_S = (3.8, 6.4), (1.4, 2.6)               # the planter and the cabinet: metres along their walls
        if low:
            if not old:                                    # the planter and the cabinet stop a car (the low version is
                # the game's collision, and what Low and Medium draw: plain boxes there)
                wf, sg = wall_frame(0, -1)
                b.obox(wf, *PL_S, *sorted((sg * 0.05, sg * 1.15)), zf(-5.0) - 0.1, zf(-5.0) + 0.05 + WALK + 0.85, CONC)
                wf, sg = wall_frame(0, 1)
                b.obox(wf, *CAB_S, *sorted((sg * 0.02, sg * 0.32)), zf(-2.0) - 0.1, zf(-2.0) + 1.8, CAB)
            continue
        # posters and flyers on both inner walls, the foot to about 2.9 m: the whole length near the portals, thinner
        # in the middle; big vinyl banners among them
        if not old:
            for side in (-1, 1):
                s = 0.3
                while s < L - 0.4:
                    near = min(s, L - s)
                    dens = 0.97 if near < 14 else 0.88
                    if rng.random() < 0.12:
                        w, h = rng.choice(((2.4, 1.2), (3.0, 1.4), (1.8, 1.0)))
                    else:
                        w = rng.choice((0.42, 0.42, 0.59, 0.59, 0.84))
                        h = w * 1.41
                    w = min(w, L - 0.3 - s)
                    if w > 0.3 and rng.random() < dens:
                        y = rng.uniform(0.4, 0.65)
                        while y + 0.4 < 2.9:
                            hh = min(h, 2.95 - y)
                            if rng.random() < dens:
                                dd = side * (hw - 0.012)
                                sa, sc = s, s + w
                                pts = [FP(fr, sa, dd, zf(sa) + y), FP(fr, sc, dd, zf(sc) + y), FP(fr, sc, dd, zf(sc) + y + hh),
                                       FP(fr, sa, dd, zf(sa) + y + hh)]
                                if side < 0:
                                    pts = [pts[1], pts[0], pts[3], pts[2]]
                                poster(pst, rng, pts, FP(fr, s, side * (hw + 1.0), zf(s) + y), PMATS)
                            y += hh + rng.uniform(-0.04, 0.12)
                            if h > 0.9:
                                break
                    s += w + rng.uniform(-0.05, 0.15 if near < 14 else 0.35)

        # sand drifted along both walls' feet: over the roads' walk and kerb (13 cm) all the way, then down onto the
        # road, its edge wandering slowly; low at the wing walls' ends
        if not old:
            RW = next(r["hw"] for r in S["roads"] if r["id"] == bx["way"])
            ss = C.frange(-0.5, L + 0.5, 1.0)

            def drift(s, side):
                cx_, cy_, _ = FP(fr, s, 0.0, 0.0)
                ln = lines[key]
                st_ = ln.near(cx_, cy_)[1]
                rx_, ry_ = ln.at(st_)
                dr = (rx_ - cx_) * nx + (ry_ - cy_) * ny            # the road's centre across the box
                zr0 = road_at(key, cx_, cy_)[0]
                gk = hw - side * dr - RW                            # the wall to the kerb
                reach = gk + 0.38 + 0.2 * math.sin(s * 0.55 + 1.3 * side) + 0.1 * math.sin(s * 0.21 + side)
                top = 0.27 + 0.05 * math.sin(s * 0.37 + side)
                fade = min(1.0, max(0.3, (min(s, L - s) + 0.5) / 3.0))
                prof = [(0.0, top), (gk - 0.2, 0.235), (gk + 0.08, 0.205), (reach, -0.01)]
                return [(FP(fr, s, side * (hw - g), 0.0), zr0 + z * fade if z > 0 else zr0 + z) for g, z in prof]
            for side in (-1, 1):
                rows = [drift(s, side) for s in ss]
                for i in range(len(ss) - 1):
                    A_, B_ = rows[i], rows[i + 1]
                    for k in range(len(A_) - 1):
                        q = lambda r, kk: (r[kk][0][0], r[kk][0][1], r[kk][1])
                        C.up(det, [q(A_, k), q(B_, k), q(B_, k + 1), q(A_, k + 1)], SAND)

        # the lamps: two rows under the soffit, staggered, round fittings (a disc lit, a dark rim)
        if bx["lamps"]:
            for row, side in enumerate((-1, 1)):
                s = 3.2 + row * LAMP_EVERY / 2
                while s < L - 2.0:
                    zs = zt(s) - 0.02
                    cx, cy, _ = FP(fr, s, side * (hw - LAMP_IN), 0.0)
                    ring = [(cx + 0.18 * math.cos(2 * math.pi * k / 12), cy + 0.18 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
                    rim = [(cx + 0.24 * math.cos(2 * math.pi * k / 12), cy + 0.24 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
                    C.up(lamps, [(x, y, zs - 0.09) for x, y in ring], LAMP, down=True)
                    for k in range(12):
                        p0, p1, q0, q1 = rim[k], rim[(k + 1) % 12], ring[k], ring[(k + 1) % 12]
                        C.out(lamps, [(p0[0], p0[1], zs), (p1[0], p1[1], zs), (q1[0], q1[1], zs - 0.09), (q0[0], q0[1], zs - 0.09)], LAMPRIM,
                              (cx, cy, zs + 1.0))
                    s += LAMP_EVERY

        if old:
            continue
        # ---- the south-east wing: the grey louvred feeder cabinet on its inner face, near the headwall
        wf, sg = wall_frame(0, 1)
        z0 = zf(-2.0) + 0.05 + WALK
        det.obox(wf, *CAB_S, *sorted((sg * 0.02, sg * 0.32)), z0 + 0.25, z0 + 1.75, CAB)
        det.obox(wf, CAB_S[0] - 0.05, CAB_S[1] + 0.05, *sorted((sg * 0.0, sg * 0.35)), z0 + 1.75, z0 + 1.8, STEEL)
        det.obox(wf, *CAB_S, *sorted((sg * 0.0, sg * 0.27)), z0 - 0.1, z0 + 0.25, CONC)
        # ---- the south-west planter: a low concrete box on the paving in front of the wing wall, soil in it
        wf, sg = wall_frame(0, -1)
        zp = zf(-5.0) + 0.05 + WALK
        (pa, pc), (r0, r1) = PL_S, (sg * 0.05, sg * 1.15)
        lo_, hi_ = sorted((r0, r1))
        for (q0, q1, a0, a1) in ((pa, pc, lo_, lo_ + 0.15), (pa, pc, hi_ - 0.15, hi_), (pa, pa + 0.15, lo_, hi_), (pc - 0.15, pc, lo_, hi_)):
            det.obox(wf, q0, q1, a0, a1, zp - 0.1, zp + 0.85, CONC)
        det.obox(wf, pa + 0.15, pc - 0.15, lo_ + 0.15, hi_ - 0.15, zp - 0.1, zp + 0.7, SOIL)
        # ---- the small concrete block at the north-west wing's end, on its paving
        wf, sg = wall_frame(1, -1)
        z0 = zf(L + bx["wing"]) + 0.05 + WALK
        det.obox(wf, bx["wing"] - 0.8, bx["wing"] - 0.15, *sorted((sg * 0.05, sg * 0.6)), z0 - 0.1, z0 + 0.45, CONC)

        # ---- over the south portal: a pipe gantry (three posts, a top rail) with a torn banner on it
        zg = zr(0.0) + 0.75
        for d in (-(hw + WT), 0.6, hw + WT):
            sbox(det, fr, -0.35, -0.23, d - 0.06, d + 0.06, zg - 0.6, zg + 4.6, STEEL)
            sbox(det, fr, -0.37, -0.21, d - 0.08, d + 0.08, zg + 3.05, zg + 3.12, STEEL)
        sbox(det, fr, -0.36, -0.22, -(hw + WT) - 0.1, hw + WT + 0.1, zg + 4.45, zg + 4.6, STEEL)
        sbox(det, fr, -0.36, -0.22, -(hw + WT), hw + WT, zg + 3.05, zg + 3.13, STEEL)
        for d0_, d1_, drop, m in ((-(hw + WT) + 0.3, -(hw + WT) + 0.9, 2.6, BANNER[0]), (-1.6, 1.4, 0.5, BANNER[1]),
                                  (1.4, 3.2, 0.9, BANNER[2]), (3.5, 4.2, 1.6, BANNER[0])):
            pts = [FP(fr, -0.3, d0_, zg + 4.44), FP(fr, -0.3, d1_, zg + 4.44), FP(fr, -0.3, d1_ - 0.1, zg + 4.44 - drop),
                   FP(fr, -0.3, d0_ + 0.15, zg + 4.44 - drop * 0.8)]
            C.out(det, pts, m, FP(fr, 1.0, 0.0, zg + 4.0))
        # ---- over the north portal: a bare billboard frame, two posts and two stacked trusses
        sF = L + 0.9
        zb = zr(L) + 0.1
        span = (-(hw + 2.6), hw + 2.6)
        for d in span:
            sbox(det, fr, sF - 0.2, sF + 0.2, d - 0.2, d + 0.2, zb - 0.5, zb + 10.4, STEEL)
        for z0 in (zb + 3.6, zb + 8.2):
            for zz in (z0, z0 + 1.5):
                sbox(det, fr, sF - 0.07, sF + 0.07, span[0] - 0.3, span[1] + 0.3, zz - 0.07, zz + 0.07, STEEL)
            n_p = 12
            for k in range(n_p):
                da = span[0] - 0.3 + (span[1] - span[0] + 0.6) * k / n_p
                dc = span[0] - 0.3 + (span[1] - span[0] + 0.6) * (k + 1) / n_p
                za, zc = (z0, z0 + 1.5) if k % 2 == 0 else (z0 + 1.5, z0)
                for w_ in (0.035,):
                    q = lambda d, z: FP(fr, sF, d, z)
                    tvec = (dc - da, zc - za)
                    tl = math.hypot(*tvec)
                    ox_, oz_ = -tvec[1] / tl * w_, tvec[0] / tl * w_
                    C.out(det, [q(da - ox_, za - oz_), q(dc - ox_, zc - oz_), q(dc + ox_, zc + oz_), q(da + ox_, za + oz_)], STEEL,
                          FP(fr, sF - 1.0, 0.0, z0))
                sbox(det, fr, sF - 0.05, sF + 0.05, dc - 0.04, dc + 0.04, z0, z0 + 1.5, STEEL)
        # ---- chevron boards on the east bank of the south approach's curve (pointing left, as a driver going north
        # sees them) and one by the north approach's side culvert
        for (wx, wy, look) in ((6956.2, 2076.0, 330.0), (6957.1, 2083.5, 340.0), (6953.6, 2187.0, 175.0)):
            px_, py_ = wx - ax, wy - ay
            zr0, _s = road_at(key, px_, py_)
            hd = math.radians(look)
            fx, fy = math.sin(hd), math.cos(hd)            # the board faces this way
            rx, ry = fy, -fx                               # its right, seen from the front
            zc = zr0 + 1.25
            Ob = (px_, py_, zc)
            det.obox(((px_ - fx * 0.1, py_ - fy * 0.1), (rx, ry), (fx, fy)), -0.04, 0.04, -0.04, 0.04, zr0 - 0.3, zc, STEEL)
            plate(det, (Ob[0], Ob[1], zc - 0.25), (rx, ry, 0), (fx, fy, 0), -0.65, 0.0, 0.65, 0.5, 0.02, BLK)
            for k in range(3):
                x0 = -0.42 + k * 0.38
                Pc = lambda x, y: (Ob[0] + rx * x + fx * 0.025, Ob[1] + ry * x + fy * 0.025, zc - 0.25 + y)
                back_ = (Ob[0] - fx, Ob[1] - fy, zc)
                C.out(det, [Pc(x0 + 0.12, 0.05), Pc(x0 + 0.27, 0.05), Pc(x0 + 0.1, 0.25), Pc(x0 - 0.05, 0.25)], YEL, back_)
                C.out(det, [Pc(x0 - 0.05, 0.25), Pc(x0 + 0.1, 0.25), Pc(x0 + 0.27, 0.45), Pc(x0 + 0.12, 0.45)], YEL, back_)

    b.done()
    if not low:
        det.done()
        pst.done()
        lamps.done()

    if low:
        A.export("cut-underpass-low")
    else:
        A.export("cut-underpass", texcoords=True)


build(low=False)
build(low=True)
