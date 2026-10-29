"""The Sketchfab people's hairstyles (lowpoly.py), redone on 19 Oct 2026 from Kobina's references: the men's hairline
lined up as a barber does it (straight across the brow, square at the temples) with faded sides, locs on top over
faded sides; for the women hair laid flat and gathered into a ponytail, cornrows, box braids; the bob gone.

Their heads are bald (lowpoly.head_skin) and every style is laid over the head:

- a surface over the scalp (the model's cap of hair drawn in, or for the men the bald head inside their hairline),
  lifted as deep as the hair is. Its colour comes down to the skin's at its edge, and the shader draws what is on it
  per pixel (src/npc/hairLook.ts: curls, waves, gelled lines, plaited rows, a fade's stubble, the men's line itself)
  and, near the camera, the hairs over it in layers (src/npc/hairShell.ts);
- what stands off it or hangs from it. Buns, puffs and a ponytail are surfaces too, and the levels of detail take them
  down with the rest. Locs and braids are made for each level in a form of their own: tubes up close, fewer and
  coarser further out, and box braids as a sheet beyond the close level, where a braid is two or three pixels wide.

A part's kind (the high byte of `hair`) says what the shader draws on it; `uv` carries a plait's coordinates (round
it, or across a sheet of them, and along it), packed into the vertex's two spare bytes (pack_models.py).
"""
from __future__ import annotations

import numpy as np

from . import lowpoly as L
from .faces import noise, sstep
from .rig import B, DARK, HAIR, NB

# ---- what the shader draws on a part (the high byte of `hair`; lowpoly's face parts are 1 to 9, a skirt 11)
#: a loc: curls, with the hair's layers
K_LOC = 10
#: a box braid as a tube (close up): `uv` round it (0 .. 1) and along it (m); a plait drawn per pixel
K_BRAID = 12
#: box braids as a sheet (further out): `uv` across it (braids, see SHEET_UNIT) and along it (m)
K_SHEET = 13
#: hair laid flat and gelled: fine lines combed towards where it is gathered, a sheen
K_SLEEK = 14
#: cornrows: rows from the brow back to the nape, plaited, the scalp showing between them
K_ROWS = 15
#: box braids where they lie on the head: rows from the crown down, plaited
K_BOXES = 16
#: hair that hangs in a mass (a ponytail): curls, with the hair's layers
K_FALL = 17
#: a piece of a style of its own (a bun, a puff, a ponytail's band): curls (a band its own colour), with the hair's
#: layers. A piece (this, a loc, a ponytail, the braids) has an id within its style, which the hair library moves and
#: sizes (src/npc/hair.ts pieces): `uv` x holds it (packed into the ramp byte: such a piece is all moved)
K_PIECE = 18
#: brows: a patch of the face's skin under and round each brow, 0.35 mm over it, the brow drawn on it per pixel
#: (src/npc/hairLook.ts: its shape from the face's numbers, its hairs) and cut away elsewhere; `uv`: along the brow
#: (0 its inner end, 1 its tail) and across it (m from the model's brow's middle line)
K_BROWS = 2
#: lashes: strips along each lid, the lashes drawn on them per pixel and cut away between; `uv`: along the lid (0 its
#: inner corner), out along the lashes (0 at the lid, 1 at the longest's tip)
K_LASHES = 4
#: the kinds that hang: the hair library's length draws them out
HANGING = (K_BRAID, K_SHEET, K_FALL)
#: the kinds without the hair's layers (their look is all drawn on them)
FLAT = (K_BRAID, K_SHEET, K_SLEEK, K_ROWS, K_BOXES)
#: a plait's length along it is kept in steps of this (m): up to 76 cm
S_UNIT = 0.003
#: across a sheet of braids, a byte of `uv` is this many braids
SHEET_UNIT = 32.0

# ---- the men's hairline as a barber lines it up (Kobina, 19 Oct 2026: "the front hairline shape is for women not men",
# with his references): its height (m) round the head by the angle from the front (degrees, about the head's centre,
# both sides alike): straight across the brow, a square corner above the brow's outer third, down and back along the
# temple to the sideburn, the sideburn's foot, up the front of the ear, over it, down behind it to the nape
#: (twelve knots: the hair library edits them as a path on the head, src/npc/hair.ts; this is the line as it comes)
LINEUP = [(0.0, 1.716), (20.0, 1.716), (36.0, 1.716), (50.0, 1.690), (62.0, 1.662), (64.5, 1.613), (80.0, 1.613), (84.0, 1.652),
          (100.0, 1.652), (122.0, 1.580), (150.0, 1.578), (180.0, 1.576)]
#: the lowest the line may be brought (the hair library keeps its knots above it): the surface reaches this far, 4 mm
#: past it, and the shader cuts it away past the line (across the brow to 1.2 cm over the brows, the temples to the
#: eyes' height, the sideburns to the ears' middle; over the ears it stays over them)
LINE_MIN = [(0.0, 1.680), (36.0, 1.680), (50.0, 1.650), (62.0, 1.632), (64.5, 1.600), (80.0, 1.600), (84.0, 1.646), (100.0, 1.646),
            (122.0, 1.566), (180.0, 1.562)]
MARGIN = 0.004
#: where a fade's or a curly top's dense hair starts above the line, round the head (degrees, m): at the line itself
#: across the brow
TOP = [(0.0, 1.716), (36.0, 1.716), (55.0, 1.690), (110.0, 1.688), (180.0, 1.658)]


def _angle(m: L.Model, P: np.ndarray) -> np.ndarray:
    v = P - m.head_c
    return np.degrees(np.abs(np.arctan2(v[:, 0], v[:, 2])))


def line_y(m: L.Model, P: np.ndarray, line=LINEUP) -> np.ndarray:
    k = np.asarray(line)
    return np.interp(_angle(m, P), k[:, 0], k[:, 1])


def _copy(q: dict) -> dict:
    return {k: v.copy() for k, v in q.items()}


def lineup_base(m: L.Model) -> dict:
    """the bald head inside the men's hairline, MARGIN past it: the scalp, and the face's skin where the line runs below
    the model's own hairline (across the brow, the temples' corners, the sideburns); never the ears"""
    scalp, _ = L.head_skin(m)
    skin = m.parts["skin"]
    t = skin["p"][skin["tri"]]
    a = _angle(m, t.mean(1))
    near = (a < 86.0) & (t[:, :, 1].min(1) > LINE_MIN[4][1] - 0.02) & (np.abs(t[:, :, 0]).max(1) < 0.092) & (skin["w"][skin["tri"]][:, :, L.HEAD_B].min(1) > 0.5)
    pieces = []
    for q in (scalp, L.sub(skin, near)):
        inside, _ = L.split(q, q["p"][:, 1] - line_y(m, q["p"], LINE_MIN) + MARGIN)
        pieces.append(inside)
    base = L.join(pieces)
    base["n"] = L.wnormals(base["p"], base["tri"])
    for k in ("hair", "opt", "ramp", "off", "uv"):
        base[k][:] = 0
    base["reg"][:] = HAIR
    w = np.zeros((len(base["p"]), NB))
    w[:, L.HEAD_B] = 1.0
    base["w"] = w
    return base


def scalp_base(m: L.Model) -> dict:
    """the bald head's scalp as a base to lift a style from (the cap drawn in comes down to the skin over 3 cm at its
    edge: a style drawn in from the cap with a sharper edge than that went under the scalp there, and the skin showed)"""
    base = L.head_skin(m)[0]
    base["n"] = L.wnormals(base["p"], base["tri"])
    for k in ("hair", "opt", "ramp", "off", "uv"):
        base[k][:] = 0
    base["reg"][:] = HAIR
    w = np.zeros((len(base["p"]), NB))
    w[:, L.HEAD_B] = 1.0
    base["w"] = w
    return base


def lift(base: dict, depth, edge: float = 0.006, least: float = 0.3, radial=None, centre=None, kind: int = 0) -> dict:
    """the base lifted by `depth` (m, one or per vertex) along its normals (or from `centre` outwards, `radial`), rising
    from its edge over `edge` m on a smooth ramp from `least` of it: a surface lying on the skin at its edge flickered
    against it, and the line Kobina sees is the one the shader draws inside that edge. `ramp` is that ramp (how much of
    the vertex the hair library resizes)"""
    t = np.clip(L._edge_dist(base) / edge, 0.0, 1.0)
    ramp = t * t * (3 - 2 * t)
    out = _copy(base)
    depth = np.broadcast_to(np.asarray(depth, np.float64), ramp.shape)
    # (no more than 1.2 mm off the skin at its edge: a high top's edge 1.5 cm off it showed the sky under it)
    d = depth * ramp + np.minimum(depth * least, 0.0012) * (1 - ramp)
    if radial:
        v = base["p"] - centre
        out["p"] = base["p"] + v / np.linalg.norm(v, axis=1, keepdims=True) * d[:, None]
    else:
        out["p"] = base["p"] + base["n"] * d[:, None]
    out["n"] = L.wnormals(out["p"], out["tri"])
    out["ramp"] = ramp
    out["reg"][:] = HAIR
    out["hair"][:] = kind << 8
    return out


def restyle(m: L.Model, cap: dict, move, edge: float = 0.035, reg: int = HAIR, kind: int = 0) -> dict:
    """the cap of hair (the woman's hairline as the model has it) moved by `move(p, n, d, ramp)`: `d` the way out from
    the head's centre, `ramp` 0 at the hairline (which stays where it is, against the face) to 1 `edge` m in"""
    v = cap["p"] - m.head_c
    d = v / np.linalg.norm(v, axis=1)[:, None]
    ramp = np.clip(L._edge_dist(cap) / edge, 0.0, 1.0)
    ramp = ramp * ramp * (3 - 2 * ramp)
    out = _copy(cap)
    out["p"] = move(cap["p"], cap["n"], d, ramp)
    out["n"] = L.vnormals(out["p"], out["tri"])
    out["reg"][:] = reg
    out["ramp"] = ramp
    out["hair"][:] = kind << 8
    return out


def pushed_out(f):
    """a fuller style: the cap pushed out from the head's centre by `f(d)` m"""
    return lambda p, n, d, ramp: p + d * (ramp * f(d))[:, None]


def _lumps(P: np.ndarray, size: float, amount: float, seed: int) -> np.ndarray:
    k = 1.0 / size
    a = noise(P[:, 0] * k + P[:, 1] * k * 0.7, P[:, 2] * k - P[:, 1] * k * 0.5, seed)
    b = noise(P[:, 2] * k * 1.3 + P[:, 0] * k * 0.4, P[:, 1] * k * 1.3, seed + 7)
    return amount * (0.6 * a + 0.4 * b - 0.5)


def _icosphere(c, r, sub: int = 1, sy: float = 1.0) -> tuple[np.ndarray, np.ndarray]:
    t = (1 + 5 ** 0.5) / 2
    p = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6),
         (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    p = [np.array(x, float) / np.linalg.norm(x) for x in p]
    for _ in range(sub):
        mid, nf = {}, []
        for a, b, cc in f:
            def m_(i, j):
                key = (min(i, j), max(i, j))
                if key not in mid:
                    x = p[i] + p[j]
                    p.append(x / np.linalg.norm(x))
                    mid[key] = len(p) - 1
                return mid[key]
            ab, bc, ca = m_(a, b), m_(b, cc), m_(cc, a)
            nf += [(a, ab, ca), (b, bc, ab), (cc, ca, bc), (ab, bc, ca)]
        f = nf
    p = np.asarray(p) * np.array([1.0, sy, 1.0]) * r + np.asarray(c)
    return p, np.asarray(f)


def rigid(p: np.ndarray, tri: np.ndarray, reg: int = HAIR, kind: int = 0, w: np.ndarray | None = None, n: np.ndarray | None = None) -> dict:
    """a piece of its own (a bun, a loc, a braid): on the head bone unless `w` says otherwise, resized by the hair library
    all over (`ramp` 1)"""
    if w is None:
        w = np.zeros((len(p), NB))
        w[:, L.HEAD_B] = 1.0
    q = L.part(p, L.vnormals(p, tri) if n is None else n, w, tri, reg, hair=kind << 8)
    q["ramp"][:] = 1.0
    return q


def ball(c, r, sub: int = 1, sy: float = 1.0, kind: int = K_PIECE, lumps: float = 0.0, seed: int = 0, piece: int = 1) -> dict:
    p, tri = _icosphere(c, r, sub, sy)
    if lumps:
        v = p - np.asarray(c)
        p = p + v / np.linalg.norm(v, axis=1, keepdims=True) * _lumps(p, r * 0.45, lumps, seed)[:, None]
    q = rigid(p, tri, kind=kind)
    q["uv"][:, 0] = piece
    return q


def hanging_weights(m: L.Model, P: np.ndarray) -> np.ndarray:
    """what hangs from the head goes with the head at the top and with the neck, then the chest, further down (on the
    head alone, a braid or a ponytail swung through the shoulders as the head turned on them)"""
    yh, yn = m.h[B["head"], 1], m.h[B["neck"], 1]
    th = sstep(yn - 0.01, yh + 0.05, P[:, 1])
    tc = sstep(yn - 0.07, yn + 0.01, P[:, 1])
    w = np.zeros((len(P), NB))
    w[:, B["head"]] = th
    w[:, B["neck"]] = (1 - th) * tc
    w[:, B["chest"]] = (1 - th) * (1 - tc)
    return w


class Body:
    """the person's skin, for what hangs to rest on: the nearest point of it and the way out there"""

    def __init__(self, m: L.Model):
        from scipy.spatial import cKDTree
        # (the skin, the scalp and the model's own clothes: the woman has no skin under her top)
        skin = L.join([m.parts["skin"], L.head_skin(m)[0]] + [m.parts[k] for k in ("top", "bottom") if k in m.parts])
        self.p = skin["p"]
        self.n = L.wnormals(skin["p"], skin["tri"])
        self.tree = cKDTree(self.p)

    def gap(self, q: np.ndarray) -> tuple[float, np.ndarray, np.ndarray]:
        """how far `q` stands off the skin (along the skin's way out at the nearest of it), and that point and way"""
        _, i = self.tree.query(q, k=4)
        n = self.n[i].mean(0)
        n /= max(np.linalg.norm(n), 1e-9)
        b = self.p[i].mean(0)
        return float((q - b) @ n), b, n


def hang(body: Body, start: np.ndarray, clear: float, end_y: float, step: float = 0.008, way=None) -> np.ndarray:
    """a path falling from `start` to `end_y`: straight down where it is free; where it rests on the body (an ear, a
    shoulder, the back) sliding down over it `clear` m off it, and towards `way` (a direction: hair falls behind the
    shoulder or in front of it, not out over it)"""
    down = np.array([0.0, -1.0, 0.0])
    way = np.zeros(3) if way is None else np.asarray(way, np.float64)
    pts = [np.asarray(start, np.float64)]
    p = pts[0]
    for _ in range(400):
        if p[1] <= end_y:
            break
        q = p + down * step
        g, _, n = body.gap(q)
        if g < clear:
            t = 0.5 * (down - (down @ n) * n) + (way - (way @ n) * n)
            tn = np.linalg.norm(t)
            t = t / tn if tn > 1e-3 else np.array([n[0], 0.0, n[2]]) / max(np.hypot(n[0], n[2]), 1e-9)
            q = p + t * step
            g, _, n = body.gap(q)
            if g < clear:
                q = q + n * (clear - g)
        pts.append(q)
        p = q
    P = np.asarray(pts)
    # (smoothed, the ends where they are: the steps round a shoulder were a staircase)
    for _ in range(6):
        P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
    return P


def resample(P: np.ndarray, n: int) -> tuple[np.ndarray, np.ndarray]:
    """`n` points along a path, evenly by length, and their distances along it"""
    s = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    t = np.linspace(0.0, s[-1], n)
    return np.stack([np.interp(t, s, P[:, c]) for c in range(3)], 1), t


def tube(P: np.ndarray, radius: np.ndarray, sides: int, s0: float = 0.0, start_pole: bool = True) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """a tube along the path P (rings at its points, `radius` at each), its ends closed in points: places, normals,
    triangles and `uv` (round it 0 .. 1, the ring's seam twice; along it in m from `s0`)"""
    T = np.gradient(P, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    e1 = np.cross(T[0], [0.0, 0.0, 1.0] if abs(T[0][2]) < 0.9 else [1.0, 0.0, 0.0])
    e1 /= np.linalg.norm(e1)
    s = s0 + np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    pts, nrm, uv = [], [], []
    for i in range(len(P)):
        e1 = e1 - (e1 @ T[i]) * T[i]
        e1 /= max(np.linalg.norm(e1), 1e-9)
        e2 = np.cross(T[i], e1)
        for j in range(sides + 1):
            a = 2 * np.pi * j / sides
            d = np.cos(a) * e1 + np.sin(a) * e2
            pts.append(P[i] + radius[i] * d)
            nrm.append(d)
            uv.append((j / sides, s[i]))
    k = sides + 1
    tri = []
    for i in range(len(P) - 1):
        for j in range(sides):
            a0, a1 = i * k + j, i * k + j + 1
            tri += [(a0, a0 + k, a1), (a1, a0 + k, a1 + k)]
    # the ends: a point a little past each, the ring's normals turning to it
    for end, (ring, out) in enumerate(((0, -T[0]), (len(P) - 1, T[-1]))):
        if end == 0 and not start_pole:
            continue
        tip = len(pts)
        pts.append(P[ring] + out * radius[ring] * 0.9)
        nrm.append(out)
        uv.append((0.5, s[ring] + (-1 if end == 0 else 1) * radius[ring] * 0.9))
        for j in range(sides):
            a, b = ring * k + j, ring * k + j + 1
            tri.append((b, a, tip) if end == 0 else (a, b, tip))
    return np.asarray(pts), np.asarray(nrm), np.asarray(tri, np.int64), np.asarray(uv)


def _part(p, n, tri, uv, kind: int, w: np.ndarray) -> dict:
    q = rigid(p, tri, kind=kind, w=w, n=n)
    q["uv"] = np.asarray(uv, np.float64)
    return q


# ---- the men's styles
def _top(m: L.Model, P: np.ndarray) -> np.ndarray:
    """how much of the head's top a place is (where a curly top's or a fade's dense hair is): 1 above TOP"""
    k = np.asarray(TOP)
    y0 = np.interp(_angle(m, P), k[:, 0], k[:, 1])
    return sstep(y0 - 0.004, y0 + 0.012, P[:, 1])


#: the men's locs (Kobina's reference: "redo the locs"): so many on top of the head, from the hairline back to the crown,
#: standing up and falling out and over the brow; their width (m), how long (m)
LOCS = {"count": 30, "r": 0.0076, "len": (0.05, 0.08)}
#: a loc at each level: sides round it, rings along it (0: none at that level), and how many of the locs
LOC_LEVELS = {0: (4, 2, 22), 1: (3, 1, 14), 2: (0, 0, 0), 3: (7, 9, 30)}


def _loc_roots(m: L.Model, surf: dict) -> list[tuple[np.ndarray, np.ndarray]]:
    """where each loc grows from: on top of the head, a jittered grid over it from the hairline back to the crown, on the
    style's surface, with the way out there"""
    rng = np.random.default_rng(11)
    P, N = surf["p"], surf["n"]
    c = m.head_c
    front = float(P[:, 2].max())
    out = []
    xs = np.linspace(-0.048, 0.048, 6)
    zs = np.linspace(front - 0.022, c[2] - 0.075, 6)
    for j, z in enumerate(zs):
        for i, x in enumerate(xs):
            if (i in (0, 5)) and j in (0, 5):
                continue                                           # (round the corners)
            x1 = x + rng.uniform(-0.005, 0.005) + (0.008 if j % 2 else -0.002)
            z1 = z + rng.uniform(-0.006, 0.006)
            k = np.nonzero((np.abs(P[:, 0] - x1) < 0.012) & (np.abs(P[:, 2] - z1) < 0.012))[0]
            if not len(k):
                continue
            top = k[np.argmax(P[k, 1])]
            if P[top, 1] < 1.69:
                continue
            out.append((P[top].copy(), N[top] / np.linalg.norm(N[top])))
    order = np.argsort([-p[2] for p, _ in out])
    return [out[i] for i in order][:LOCS["count"]]


def _locs(m: L.Model, surf: dict, lv: int) -> dict | None:
    sides, rings, count = LOC_LEVELS[lv]
    if not sides:
        return None
    rng = np.random.default_rng(23)
    c = m.head_c
    roots = _loc_roots(m, surf)
    lens = rng.uniform(*LOCS["len"], len(roots))
    parts = []
    # (the fewer at a lower level are the longest, which make the outline)
    keep = np.argsort(-lens)[:count] if count < len(roots) else np.arange(len(roots))
    for k in keep:
        r, n = roots[k]
        ln = lens[k]
        out = np.array([r[0], 0.0, r[2] - c[2] + 0.02])
        out = out / max(np.linalg.norm(out), 1e-9)
        # (each a little its own way)
        tw = np.radians(rng.uniform(-35.0, 35.0))
        out = np.array([out[0] * np.cos(tw) + out[2] * np.sin(tw), 0.0, -out[0] * np.sin(tw) + out[2] * np.cos(tw)])
        front = r[2] > c[2] + 0.02
        # (up out of the head, more up than the head's way out at the sides (twisted locs stand), then over: outwards,
        # and over the brow for those at the front, drooping as they go)
        n = n * 0.55 + np.array([0.0, 1.0, 0.0])
        n /= np.linalg.norm(n)
        p1 = r + n * ln * 0.62 + out * ln * 0.1
        droop = ln * (0.7 if front else 0.12 + 0.3 * rng.random())
        p2 = p1 + out * ln * (0.45 if front else 0.32) + n * ln * (0.0 if front else 0.12) + np.array([0.0, -droop, 0.0])
        t = np.linspace(0.0, 1.0, 24)[:, None]
        P = (1 - t) ** 2 * r + 2 * (1 - t) * t * p1 + t * t * p2
        # (kept off the head: a loc over the brow lies on it, not in it)
        for i in range(len(P)):
            v = P[i] - c
            near = np.argmin(np.linalg.norm(surf["p"] - P[i], axis=1))
            g = (P[i] - surf["p"][near]) @ surf["n"][near]
            if i > 2 and g < LOCS["r"] * 1.1:
                P[i] = P[i] + surf["n"][near] * (LOCS["r"] * 1.1 - g)
        P = P - n * LOCS["r"] * 0.6                                # (its root sunk in the hair)
        Q, _ = resample(P, rings + 1)
        t = np.linspace(0, 1, rings + 1)
        # (thicker and thinner along it, as a loc is; its tip rounded: a ring short of it, narrower)
        rad = LOCS["r"] * (1.0 - 0.2 * t ** 2) * (1.0 + 0.16 * np.sin(t * 9.0 + k * 1.7)) * (0.95 + 0.1 * rng.random())
        d = Q[-1] - Q[-2]
        Q = np.concatenate([Q, [Q[-1] + d / np.linalg.norm(d) * rad[-1] * 0.55]])
        rad = np.concatenate([rad, [rad[-1] * 0.72]])
        p, nn, tri, uv = tube(Q, rad, sides)
        q = _part(p, nn, tri, uv, K_LOC, None)
        q["uv"][:, 0] = k + 1                                       # (its piece: the same loc at every level)
        parts.append(q)
    return L.join(parts)


def man_styles(m: L.Model) -> list[tuple[str, dict, dict]]:
    """the men's eight, each (name, its surface, what each level adds of its own)"""
    base = lineup_base(m)
    P, c = base["p"], m.head_c
    top = _top(m, P)
    afro = lambda d: 0.048 + 0.012 * np.clip(d[:, 1], 0, 1) - 0.012 * np.clip(d[:, 2], 0, 1)
    v = P - c
    d = v / np.linalg.norm(v, axis=1, keepdims=True)
    hightop = lift(base, 0.004 + 0.062 * np.clip((d[:, 1] - 0.25) / 0.5, 0, 1), edge=0.015, radial=True, centre=c)
    hightop["p"][:, 1] = np.minimum(hightop["p"][:, 1], float(P[:, 1].max()) + 0.062)
    hightop["n"] = L.wnormals(hightop["p"], hightop["tri"])
    locs = lift(base, 0.0055, edge=0.006)
    return [
        ("shaved", lift(base, 0.0011, edge=0.004), {}),
        ("low", lift(base, 0.0035, edge=0.005), {}),
        # (a curly top over the faded sides: Kobina's second reference)
        ("fade", lift(base, 0.0025 + top * (0.024 + _lumps(P, 0.009, 0.009, 3)), edge=0.010), {}),
        ("waves", lift(base, 0.0045, edge=0.006), {}),
        ("short", lift(base, 0.008 + _lumps(P, 0.007, 0.003, 5), edge=0.008), {}),
        ("hightop", hightop, {}),
        ("locs", locs, {lv: _locs(m, locs, lv) for lv in range(4)}),
        ("afro", lift(base, afro(d) + _lumps(P, 0.02, 0.009, 5), edge=0.03, radial=True, centre=c), {}),
    ]


# ---- the women's
#: box braids (Kobina's references: "redo the braid"): so many each side, from the temple round to the back; how thick (m);
#: where the last ends (m above the ground, give or take); the levels' sheets: every how many braids a column
BRAIDS = {"each": 22, "r": 0.0042, "end": 1.245, "from": 56.0}
SHEETS = {0: (3, 7), 1: (6, 4), 2: (11, 3), 3: (2, 11)}


def _braid_paths(m: L.Model, scalp: dict, body: Body) -> list[tuple[np.ndarray, float]]:
    """each braid's path, in order round the head (the left side from the front to the back, then the right from the
    back to the front), and its angle round the head: lying on the head from a little above where it leaves it, then
    hanging"""
    rng = np.random.default_rng(31)
    c = m.head_c
    P, N = scalp["p"], scalp["n"]
    ang = np.degrees(np.arctan2(P[:, 0] - c[0], P[:, 2] - c[2]))
    r = BRAIDS["r"]
    out = []
    n = BRAIDS["each"]
    for side in (1.0, -1.0):
        order = range(n) if side > 0 else reversed(range(n))
        for k in order:
            a = BRAIDS["from"] + (179.0 - BRAIDS["from"]) * k / (n - 1)
            # (where it leaves the head: at the temple at the front, just over the ear, below the crown at the back)
            drop = c[1] + float(np.interp(a, [56.0, 100.0, 180.0], [0.016, 0.014, -0.044]))
            near = np.nonzero(np.abs(((ang - side * a) + 180) % 360 - 180) < 4.0)[0]
            if not len(near):
                continue
            pts = []
            for y in (drop + 0.035, drop + 0.017, drop):
                i = near[np.argmin(np.abs(P[near, 1] - y))]
                pts.append(P[i] + N[i] * (r + 0.001))
            end = BRAIDS["end"] + rng.uniform(-0.025, 0.025)
            # (those from in front of the ear fall in front of the shoulder, the rest behind it)
            way = [0.0, 0.0, 1.0] if a < 86.0 else [0.0, 0.0, -1.0]
            path = np.concatenate([np.asarray(pts[:-1]), hang(body, pts[-1], r + 0.012, end, way=way)])
            out.append((path, side * a))
    return out


def _braids(m: L.Model, paths, lv: int) -> dict:
    """the hanging braids at a level: tubes up close, with a sheet of them inside (box braids are many layers deep:
    the tubes alone were a cage); a sheet through every few of them further out, thick enough to show from the front
    beside the face, its foot in points"""
    r = BRAIDS["r"]
    if lv == 3:
        parts = []
        for P, _ in paths:
            n = max(6, int(np.ceil(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() / 0.02)))
            Q, _ = resample(P, n)
            u = np.linspace(0.0, 1.0, n)
            rad = r * (1.0 - 0.45 * sstep(0.88, 1.0, u)) * (0.75 + 0.25 * sstep(0.0, 0.08, u))
            p, nn, tri, uv = tube(Q, rad, 5)
            parts.append(_part(p, nn, tri, uv, K_BRAID, hanging_weights(m, p)))
        inner = [(P - _outward(m, P) * (r * 1.6), a) for P, a in paths]
        return L.join(parts + [_sheet(m, inner, *SHEETS[3], r * 0.6)])
    return _sheet(m, paths, *SHEETS[lv], r)


def _outward(m: L.Model, P: np.ndarray) -> np.ndarray:
    """the way out from the head's upright axis, level"""
    d = P - np.array([m.head_c[0], 0.0, m.head_c[2]])
    d[:, 1] = 0.0
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)


def _sheet(m: L.Model, paths, every: int, rings: int, r: float) -> dict:
    # the columns: every few braids, both sides' first, and the back's two
    half = len(paths) // 2
    pick = sorted(set(list(range(0, half, every)) + [half - 1, half] + list(range(len(paths) - 1, half, -every))))
    cols, sv = [], []
    for i in pick:
        Q, s = resample(paths[i][0], rings)
        cols.append(Q)
        sv.append(s)
    C, S = np.asarray(cols), np.asarray(sv)                       # (columns, rings, 3)
    # across: the braids between two columns
    gaps = np.diff(np.asarray(pick)).astype(np.float64)
    # (in bytes: alternate columns 0 and the braids to the next, so the value across a gap runs 0 .. braids either way;
    # where the gaps either side of an odd column differ, it takes the larger)
    across = np.array([0.0 if k % 2 == 0 else max(gaps[k - 1], gaps[k] if k < len(gaps) else 0.0) for k in range(len(pick))])
    out_dir = C - np.array([m.head_c[0], 0.0, m.head_c[2]])[None, None, :]
    out_dir[..., 1] = 0.0
    out_dir /= np.maximum(np.linalg.norm(out_dir, axis=-1, keepdims=True), 1e-9)
    parts = []
    for sgn in (1.0, -1.0):
        V = C + out_dir * (sgn * r)
        p, uv, tri = [], [], []
        nc = len(pick)
        for k in range(nc):
            for j in range(rings):
                p.append(V[k, j])
                uv.append((across[k] / SHEET_UNIT, S[k, j]))
        idx = lambda k, j: k * rings + j
        for k in range(nc - 1):
            for j in range(rings - 2):
                a, b, cc, d = idx(k, j), idx(k + 1, j), idx(k, j + 1), idx(k + 1, j + 1)
                tri += [(a, cc, b), (b, cc, d)] if sgn > 0 else [(a, b, cc), (b, d, cc)]
            # the last stretch in points: each column's tip, and between two a notch
            j = rings - 2
            mid = 0.5 * (V[k, j] + V[k + 1, j]) + 0.25 * (0.5 * (V[k, j + 1] + V[k + 1, j + 1]) - 0.5 * (V[k, j] + V[k + 1, j]))
            mi = len(p)
            p.append(mid)
            uv.append((0.5 * (across[k] + across[k + 1]) / SHEET_UNIT, 0.5 * (S[k, j] + S[k + 1, j]) + 0.25 * (S[k, j + 1] - S[k, j])))
            a, b, ta, tb = idx(k, j), idx(k + 1, j), idx(k, j + 1), idx(k + 1, j + 1)
            tri += [(a, ta, mi), (a, mi, b), (b, mi, tb)] if sgn > 0 else [(a, mi, ta), (a, b, mi), (b, tb, mi)]
        p = np.asarray(p)
        q = _part(p, None, np.asarray(tri, np.int64), uv, K_SHEET, hanging_weights(m, p))
        q["n"] = L.vnormals(q["p"], q["tri"])
        parts.append(q)
    # the front edges, beside the face: the two sheets closed there
    for k in (0, len(pick) - 1):
        V0, V1 = C[k] + out_dir[k] * r, C[k] - out_dir[k] * r
        p = np.concatenate([V0, V1])
        uv = [(0.0, s) for s in S[k]] * 2
        tri = []
        for j in range(rings - 1):
            a, b, cc, d = j, j + 1, rings + j, rings + j + 1
            tri += [(a, b, cc), (b, d, cc)] if k == 0 else [(a, cc, b), (b, cc, d)]
        q = _part(p, None, np.asarray(tri, np.int64), uv, K_SHEET, hanging_weights(m, p))
        q["n"] = L.vnormals(q["p"], q["tri"])
        # (its normals face forward or back off the face's side: take them from its triangles, whichever way they turn)
        parts.append(q)
    return L.join(parts)


#: the ponytail of laid hair (Kobina's references): gathered at the back of the crown, a great curly mass falling down
#: the back; its width at the tie, at its fullest and at its foot (m), how long (m)
PONY = {"tie": 0.022, "full": 0.075, "foot": 0.03, "len": 0.25}
#: its depth front to back against its width
FLAT = 0.62


def _pony(m: L.Model, gather: np.ndarray, body: Body) -> tuple[dict, dict]:
    """the ponytail (a lumpy round mass lofted along a path from the tie, back and then down, resting on the back) and
    the band round its root"""
    start = gather + np.array([0.0, 0.004, -0.010])
    path = np.concatenate([[start], hang(body, start + np.array([0.0, -0.025, -0.022]), 0.02, start[1] - PONY["len"], way=[0.0, 0.0, -1.0])])
    rings, sides = 15, 14
    Q, s = resample(path, rings)
    u = s / s[-1]
    rad = np.where(u < 0.25, PONY["tie"] + (PONY["full"] - PONY["tie"]) * sstep(0.0, 0.25, u) ** 0.5,
                   PONY["full"] + (PONY["foot"] - PONY["full"]) * sstep(0.25, 1.0, u) ** 1.8)
    # (resting on the head, the neck and the back, its front against them: hanging straight from the bulge of the head
    # it stood 4 cm off the neck; the tie where it is)
    # (its front just on the skin at the neck; where the clothes are, past them: pulled further in, the neck and the back
    # of the top came through it)
    yn = m.h[B["neck"], 1]
    for _ in range(4):
        for i in range(2, rings):
            g, _, n = body.gap(Q[i])
            want = rad[i] * FLAT * 0.95 + 0.016 * sstep(yn + 0.02, yn - 0.04, Q[i, 1])
            Q[i] = Q[i] + n * (want - g) * (1.0 if g < want else 0.6)
        Q[2:-1] = 0.5 * Q[2:-1] + 0.25 * (Q[1:-2] + Q[3:])
    p, nn, tri, _ = tube(Q, rad, sides)
    # (flatter front to back than across: it lies against the head and the neck)
    ring = np.minimum(np.arange(len(p)) // (sides + 1), rings - 1)
    ring[-2:] = [0, rings - 1]
    p[:, 2] = Q[ring, 2] + (p[:, 2] - Q[ring, 2]) * FLAT
    nn[:, 2] /= FLAT
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    # (lumpy, as kinky hair is; less so against the body, where lumps went into it)
    p = p + nn * (_lumps(p, 0.02, 0.022, 41) * (0.55 + 0.45 * np.clip(-nn[:, 2] * 1.5, 0.0, 1.0)))[:, None]
    pony = rigid(p, tri, kind=K_FALL, w=hanging_weights(m, p))
    # the band: a short ring round its root
    axis = (Q[1] - Q[0]) / np.linalg.norm(Q[1] - Q[0])
    bp, _, btri, _ = tube(np.array([Q[0] - axis * 0.002, Q[0] + axis * 0.006]), np.full(2, PONY["tie"] + 0.0035), 12)
    band = rigid(bp, btri, reg=DARK, kind=K_PIECE, w=hanging_weights(m, bp))
    pony["uv"][:, 0], band["uv"][:, 0] = 1, 2
    return pony, band


def woman_styles(m: L.Model) -> tuple[list[tuple[str, dict, dict]], dict]:
    """the women's eight, each (name, its surface, what each level adds of its own), and the poles their patterns are
    laid out from (src/npc/hairLook.ts)"""
    cap = m.parts["cap"]
    c = m.head_c
    top_y = float(cap["p"][:, 1].max())
    back = float(cap["p"][:, 2].min()) - c[2]
    body = Body(m)
    own = restyle(m, cap, lambda p, n, d, ramp: p)
    afro = pushed_out(lambda d: 0.048 + 0.012 * np.clip(d[:, 1], 0, 1) - 0.012 * np.clip(d[:, 2], 0, 1))
    wrap = restyle(m, cap, pushed_out(lambda d: 0.016 + 0.05 * np.clip(d[:, 1], 0, 1) + 0.022 * np.clip(-d[:, 2], 0, 1)), reg=L.TOP)
    puff_c = c + np.array([0.0, top_y - c[1] - 0.005, back * 0.45])
    bun_c = c + np.array([0.0, top_y - c[1] - 0.025, back * 0.75])
    rows_c = c + np.array([0.0, -0.05, back - 0.014])
    # (the ponytail's tie: on the back of the crown, out from the cap's surface there)
    P = cap["p"]
    k = np.nonzero((np.abs(P[:, 0]) < 0.012) & (P[:, 2] < c[2]))[0]
    k = k[np.argmin(np.abs(P[k, 1] - (c[1] + 0.045)))]
    gather = P[k] + cap["n"][k] / np.linalg.norm(cap["n"][k]) * 0.004
    # (what lies flat on the head: lifted off the bald scalp so far, its edge rising over so far)
    bald = scalp_base(m)
    sleek = lambda depth, edge: lift(bald, depth, edge=edge, kind=K_SLEEK)
    # box braids: on the head, rows from the crown; hanging, tubes or sheets by level
    boxes = lift(bald, 0.006, edge=0.008, kind=K_BOXES)
    paths = _braid_paths(m, boxes, body)
    pony, band = _pony(m, gather, body)
    styles = [
        ("puff", L.join([sleek(0.007, 0.012), ball(puff_c, 0.075, 2, 0.9, lumps=0.012, seed=3)]), {}),
        ("bun", L.join([sleek(0.007, 0.012), ball(bun_c, 0.045, 1, lumps=0.004, seed=5)]), {}),
        ("short", own, {}),
        ("braids", boxes, {lv: _braids(m, paths, lv) for lv in range(4)}),
        ("rows", L.join([lift(bald, 0.0055, edge=0.007, kind=K_ROWS), ball(rows_c, 0.032, 1, lumps=0.003, seed=7)]), {}),
        ("wrap", wrap, {}),
        ("afro", restyle(m, cap, afro), {}),
        # (laid: 2.5 mm over the scalp, its edge sharp, gathered into the ponytail)
        ("laid", L.join([sleek(0.0025, 0.005), pony, band]), {}),
    ]
    F = lambda y, z: [0.0, float(y), float(z)]
    # (each style's two poles and its rows' angle (radians) and the plait's pitch (m); a style with no pattern, zeros)
    sleek_ax = lambda g: F(c[1] - 0.01, c[2] + 0.35) + list(map(float, g)) + [0.012, 0.0]
    poles = [sleek_ax(puff_c), sleek_ax(bun_c), [0.0] * 8,
             F(top_y + 0.004, c[2] - 0.02) + F(top_y - 0.3, c[2] - 0.02) + [0.125, 0.0085],
             F(m.eye_y + 0.02, c[2] + 0.30) + list(map(float, rows_c)) + [np.pi / 18, 0.0085],
             [0.0] * 8, [0.0] * 8, sleek_ax(gather)]
    return styles, {"poles": poles}


#: the kinds that are pieces of their own: their id in `uv` x (the braids, kinds 12 and 13, are all piece 1)
PIECES = (K_LOC, K_FALL, K_PIECE)


def piece_centres(parts: list[dict]) -> list[list[float]]:
    """where each piece of a style is (its middle, which it is sized about): index the piece's id less one"""
    out: dict[int, np.ndarray] = {}
    for q in parts:
        kind = q["hair"] >> 8
        for i in np.unique(q["uv"][:, 0][np.isin(kind, PIECES)]).astype(int):
            k = np.isin(kind, PIECES) & (q["uv"][:, 0] == i)
            out[i] = q["p"][k].mean(0)
        braid = np.isin(kind, (K_BRAID, K_SHEET))
        if braid.any():
            out[1] = q["p"][braid].mean(0)
    n = max(out) if out else 0
    return [[round(float(x), 5) for x in out.get(i + 1, np.zeros(3))] for i in range(n)]


# ---- the brows and the lashes (Kobina, 19 Oct 2026: "make the eye brows look like eye brows and lashes look like
# lashes for the women and copy same for the men")
#: a brow's patch: how far past the model's brow it reaches along it and across it (m: room for the face library's
#: brows, raised, arched and thicker), how far over the skin it lies (m)
BROW_PATCH = {"along": 0.008, "across": 0.010, "lift": 0.00035}
#: the lashes: how long the upper and lower lashes are at their longest (m); columns along each lid
LASH = {"upper": 0.0100, "lower": 0.0040, "cols": 10}


def brow_line(m: L.Model):
    """the model's (left) brow: its inner and outer end (|x|, m), and at five places along it its middle's height and
    half its height"""
    q = m.parts["brows_hair"]["p"]
    q = q[q[:, 0] >= 0]
    x0, x1 = float(q[:, 0].min()), float(q[:, 0].max())
    edges = np.linspace(x0, x1, 6)
    yc, half = [], []
    for a, b in zip(edges[:-1], edges[1:]):
        k = (q[:, 0] >= a - 1e-6) & (q[:, 0] <= b + 1e-6)
        yc.append(0.5 * (q[k, 1].max() + q[k, 1].min()))
        half.append(0.5 * (q[k, 1].max() - q[k, 1].min()))
    at = 0.5 * (edges[1:] + edges[:-1])
    return x0, x1, at, np.asarray(yc), np.asarray(half)


def brows(m: L.Model, skin: dict) -> dict:
    """the two brows' patches, out of the skin they lie on (the level's own: the close level's is smoothed)"""
    x0, x1, at, yc, half = brow_line(m)
    t = skin["p"][skin["tri"]]
    ax, y = np.abs(t[..., 0]), t[..., 1]
    mid = np.interp(ax, at, yc)
    hh = np.interp(ax, at, half)
    # (every triangle the patch touches: the face's mesh is coarse there, a triangle 1.5 to 2 cm across)
    keep = ((ax > x0 - BROW_PATCH["along"]) & (ax < x1 + BROW_PATCH["along"]) & (np.abs(y - mid) < hh + BROW_PATCH["across"])).any(1)
    keep &= (t[..., 2] > m.parts["brows_hair"]["p"][:, 2].min() - 0.015).all(1)
    q = L.sub(skin, keep)
    n = L.wnormals(q["p"], q["tri"])
    out = rigid(q["p"] + n * BROW_PATCH["lift"], q["tri"], kind=K_BROWS, n=n)
    ax = np.abs(out["p"][:, 0])
    out["uv"] = np.stack([(ax - x0) / (x1 - x0), out["p"][:, 1] - np.interp(ax, at, yc)], 1)
    out["ramp"][:] = 0.0
    return out


def _eye_rim(skin: dict, c: np.ndarray) -> np.ndarray:
    """the edge of the face's hole for an eye, as places in order round it"""
    w = L._weld(skin["p"])
    t = w[skin["tri"]]
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    u, cnt = np.unique(e, axis=0, return_counts=True)
    P = np.zeros((w.max() + 1, 3))
    P[w] = skin["p"]
    v = np.unique(u[cnt == 1])
    v = v[(np.hypot(P[v, 0] - c[0], P[v, 1] - c[1]) < 0.03) & (P[v, 2] > c[2] - 0.025)]
    return P[v]


def lashes(m: L.Model, skin: dict) -> dict:
    """strips of lashes along each eye's upper and lower lid: from the rim of the face's hole for the eye, out from the
    face and curling up (the upper) or down (the lower); `uv` along the lid from its inner corner, out along the lashes"""
    eyes = m.parts["eyes_eyes"]["p"]
    nrm = L.wnormals(skin["p"], skin["tri"])
    from scipy.spatial import cKDTree
    tree = cKDTree(skin["p"])
    up = np.array([0.0, 1.0, 0.0])
    parts = []
    for left in (True, False):
        c = eyes[(eyes[:, 0] >= 0) == left].mean(0)
        sgn = 1.0 if left else -1.0
        rim = _eye_rim(skin, c)
        a, b = (rim[:, 0] - c[0]) * sgn, rim[:, 1] - c[1]
        th = np.arctan2(b, a)
        for upper in (True, False):
            k = th >= -0.05 if upper else th <= 0.05
            # (from the inner corner (towards the nose) to the outer one)
            order = np.argsort(-th[k]) if upper else np.argsort(th[k])
            P = rim[k][order]
            if len(P) < 3:
                continue
            Q, _ = resample(P, LASH["cols"])
            n = nrm[tree.query(Q)[1]]
            n /= np.linalg.norm(n, axis=1, keepdims=True)
            ln = LASH["upper"] if upper else LASH["lower"]
            # (the upper ones more up than out, curling up; the lower out and down)
            d = n * (0.6 if upper else 0.75) + up * (0.8 if upper else -0.65)
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            rows = (0.0, 0.4, 1.0)
            pts, uv = [], []
            for v in rows:
                pts.append(Q + n * 0.0003 + d * ln * v + (up * 0.25 + n * 0.25) * ln * (1.0 if upper else -0.6) * v * v)
                uv += [(i / (LASH["cols"] - 1), v) for i in range(LASH["cols"])]
            p = np.concatenate(pts)
            nc, tri = LASH["cols"], []
            for r in range(len(rows) - 1):
                for i in range(nc - 1):
                    a0, a1 = r * nc + i, r * nc + i + 1
                    tri += [(a0, a1, a0 + nc), (a1, a1 + nc, a0 + nc)]
            tri = np.asarray(tri)
            # (both faces: seen from in front and from below or above)
            for t2 in (tri, tri[:, ::-1]):
                q = rigid(p, t2, kind=K_LASHES, n=np.repeat(n, len(rows), axis=0))
                q["uv"] = np.asarray(uv, np.float64)
                q["ramp"][:] = 0.0
                parts.append(q)
    return L.join(parts)


def face_hair(m: L.Model, skin: dict) -> list[dict]:
    """the brows and the lashes, on a level's skin"""
    return [brows(m, skin), lashes(m, skin)]


def hairstyles(m: L.Model) -> tuple[list[tuple[str, dict, dict]], dict]:
    """this head's eight styles (build.py STYLES_M, STYLES_F, in that order): each (name, its surface, {level: parts of
    that level's own}), every vertex with the style's bit (1 << its place) in `hair`; and what the shader needs to know
    of them (people.json `hair`)"""
    if m.female:
        styles, info = woman_styles(m)
    else:
        styles = man_styles(m)
        info = {"poles": [[0.0] * 8] * 8, "lineup": [list(k) for k in LINEUP], "lineMin": [list(k) for k in LINE_MIN], "centre": [float(m.head_c[0]), float(m.head_c[2])]}
    out = []
    info["pieces"] = []
    for k, (name, q, extra) in enumerate(styles):
        bit = lambda p: None if p is None else {**_copy(p), "hair": (p["hair"] & 0xFF00) | (1 << k)}
        out.append((name, bit(q), {lv: bit(p) for lv, p in extra.items() if p is not None}))
        info["pieces"].append(piece_centres([q] + ([extra[3]] if extra.get(3) is not None else [])))
    x0, x1, at, yc, half = brow_line(m)
    # (the model's brows are solid slabs, their height their thickness too: a brow is drawn 0.85 as tall)
    info["brow"] = {"x": [round(x0, 5), round(x1, 5)], "half": [round(float(h) * 0.85, 5) for h in half]}
    return out, info
