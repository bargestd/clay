"""University of Ghana Sports Stadium, Legon (built for the 2023 African Games), from the BHIM Festival's 3D map.

Source: the festival map's model (https://bhimfestival.com/map loads https://bhimfestival.com/assets/stadium.glb), taken
on 30 Oct 2026 on Kobina's word into models/bhim/stadium.glb (git-ignored; 3.3 MB, glTF-Transform, meshopt). It was built
on the OSM outlines in the same local frame as our site (blender/sites/ug-stadium.json): its cladding lies on the OSM
stadium outline to 1 m rms, and no shift or turn improves that. The model this replaces (the 9 Oct one, from Commons
photos) is in git history.

What is done to it so the game can draw it at its cost:
- kept: the stadium and the warm-up track (OSM r18357328). Left out: the festival's props (vans, stalls, gensets, bins,
  murals, signs), its roads, kerbs and plaza paving, trees and stand-in houses: the game draws its own;
- its pitch (3.68 m under its datum) is the anchor's ground: the terrain is flat there (terrain.flatten_stadiums);
- every material becomes one of the game's finishes (blender/lib/accra.py). Textures become geometry: the cladding's
  painted panels ribbed panels, the athletes on it and on the main stand their outlines, the bands of doors, windows
  and louvres rectangles; the fences (alpha-cut bars) clear panels;
- the 10,614 seats (a 12-triangle box each) become one 4-triangle seat drawn as instances, a set per sector and colour,
  under near_* Empties: the game draws them only within the detail range (Quality.heroDetailR, dithered out over its
  last 30%), and the steps under them carry their colour beyond it.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

SRC = A.ROOT / "models/bhim/stadium.glb"
LIFT = 3.68 + 0.25           # the source's pitch level under its datum: up to the anchor's ground, and 25 cm over it (the
#                              flattened terrain under the pitch is within 10 cm of the anchor's: the track would flicker in it)
WARMUP_Z = 0.1 - 0.25        # the source's warm-up track level less how far its draped parts stand over the terrain
MAX_DRAPE = 8.0              # draped faces are cut on a grid of this (m), or they cut through the terrain

A.reset()
bpy.ops.import_scene.gltf(filepath=str(SRC))
SOURCE = list(bpy.data.objects)


def root_of(o):
    while o.parent:
        o = o.parent
    return o


# what of the source is kept, by its root node (the importer's names for the file's nodes): the stadium, and the warm-up
# track with its grass and its masts
ROOTS = {"__stadium_S__": "bowl", "__warmup_WG__": "warmup", "Mesh_242": "warmup", "Mesh_243": "warmup", "Mesh_244": "masts"}
# the stadium's materials that are left out: roads and their sides (the game's own), the festival's props, signs and
# murals, the seats' boxes (instanced below) and the planters' shrubs
DROP = {"road", "verge", "kerbStone", "footpath", "manhole", "hydrant", "drain", "binGreen", "bin", "bin.001", "bin.002",
        "sectorSign", "washSign", "washSign.001", "washrooms", "wcPair", "plaque", "consar", "stone", "arms", "signBack",
        "tex.002", "tex.003", "tex.004", "tex.005", "tex.007", "hoseReel", "lift", "shrub", "spiky",
        "seatGreen", "seatRed2", "seatVvip"}
SEATS = ("seatGreen", "seatRed2", "seatVvip")
TRACE = {"silhouette", "silhouette.001", "silhouette.002", "silhouette.003", "silhouette.004", "silhouette.005", "tex.008", "tex.009"}
SEE_THROUGH = {"fence", "bars"}
# textures drawn as their mean colour: paving and tiling (the tile finish draws the joints), wood slats
FLAT = {"pavers", "tiledWall", "tiles.001", "tiles.002", "tiles.003", "tex", "tex.001", "tex.010", "tex.011"}
# textures read a block of pixels at a time (doors, windows and vents survive, their slats merge)
STEP = {"rooms": 8, "roomsOut": 8, "louvreBlock": 4, "bigDoor": 4, "tex.006": 8, "tex.012": 4, "curtain": 4}


def base_name(n):
    return n if not n.startswith("seatBoard") else "seatBoard"


def is_dropped(name):
    return name in DROP or name.startswith("seatBoard") or name.startswith("Material_12") or name.startswith("Material_13")


def srgb(c):
    return tuple(max(0.0, min(1.0, x)) ** (1 / 2.2) for x in c[:3])


def hexof(rgb, step=4):
    """sRGB (0..1) to #rrggbb, rounded to `step` levels of 255 (fewer materials, no visible change)"""
    return "#" + "".join(f"{min(255, round(x * 255 / step) * step):02x}" for x in rgb)


def node_of(m, kind):
    return next((n for n in m.node_tree.nodes if n.type == kind), None) if m and m.use_nodes else None


def base_colour(m):
    """a material's flat colour (linear) and alpha"""
    b = node_of(m, "BSDF_PRINCIPLED")
    if not b:
        return (0.8, 0.8, 0.8, 1.0), 1.0
    c = tuple(b.inputs["Base Color"].default_value)
    return c, b.inputs["Alpha"].default_value


def finish(name, hx, alpha=1.0):
    """the game's material for a source material's name and colour"""
    n = name.lower()
    if alpha < 0.6:
        return A.clear(hx, round(min(0.5, alpha), 2))
    if alpha < 0.95 or "win" in n or "glass" in n:
        return A.gl(hx, 0.45)
    if "cladding" in n:
        return A.op("ribbed", hx, rough=0.5, metal=0.35, wear=0.25)
    if "louvre" in n:
        return A.op("louvre", hx, rough=0.6, wear=0.2)
    if any(k in n for k in ("steel", "stainless", "rail", "post", "plate", "speaker", "lamp", "ribs", "beam", "bars", "roof", "door")):
        return A.op("metal", hx, rough=0.45, metal=0.65, wear=0.2)
    if any(k in n for k in ("concrete", "podium", "steps", "pier", "fascia", "soffit", "parapet", "chamber", "col", "seat")):
        return A.op("concrete", hx, rough=0.85, wear=0.3)
    if "tile" in n or "paver" in n:
        return A.op("tile", hx, rough=0.8, wear=0.3)
    if "tex" == n or n.startswith("tex.00") and n in ("tex.001",):
        return A.op("wood", hx, rough=0.7)
    if any(k in n for k in ("track", "pitch", "grass", "sand", "soil", "ground")):
        return A.op("render", hx, rough=0.95, wear=0.1)
    return A.op("render", hx, rough=0.8, wear=0.25)


# ------------------------------------------------------------------------------------------------ the seats
# Each seat of the source is an object with its own matrix; the seat's box is 0.42 m a side. The seat that replaces it:
# a pan 0.40 m up and a back to 0.80 m, in its own axes (x along the row, +y towards the pitch, z up, the origin on the
# step under the seat's middle). Its two parts share no vertex, so each keeps its flat normal.
SEAT_TRIS = [((-0.2, -0.17, 0.40), (0.2, -0.17, 0.40), (0.2, 0.2, 0.40)), ((-0.2, -0.17, 0.40), (0.2, 0.2, 0.40), (-0.2, 0.2, 0.40)),
             ((-0.2, -0.18, 0.41), (0.2, -0.18, 0.41), (0.2, -0.24, 0.80)), ((-0.2, -0.18, 0.41), (0.2, -0.24, 0.80), (-0.2, -0.24, 0.80))]
HS = 32.0                    # the bowl's straights end at y = +-32 (the bends' centres): seats face the nearest point of that axis
seats = []                   # (x, y, z of the step, material name)
for o in SOURCE:
    if o.type == "MESH" and o.data.materials and o.data.materials[0] and o.data.materials[0].name in SEATS:
        w = o.matrix_world
        half = 0.21 * w.to_scale().z / 0.21 if False else max(o.dimensions) / 2 if False else None
        top = max((w @ v.co).z for v in o.data.vertices)
        bot = min((w @ v.co).z for v in o.data.vertices)
        c = w.translation
        seats.append((c.x, c.y, bot + LIFT, o.data.materials[0].name))
print(f"seats {len(seats)}: " + ", ".join(f"{k} {sum(1 for s in seats if s[3] == k)}" for k in SEATS))

seat_col = {}
for o in SOURCE:
    if o.type == "MESH":
        for m in o.data.materials:
            if m and m.name in SEATS and m.name not in seat_col:
                seat_col[m.name] = srgb(base_colour(m)[0])


# ---- the words in the seats: yellow seats spell UG SPORTS round each bend and UG 1948 along the east stand, opposite the
# main stand (Kobina's aerial photo, 30 Oct 2026), in lines one seat wide (his words). Each reads from the pitch, the
# letters' tops towards the back rows: UG 1948 north to south, the south bend's from its east end, the north bend's from
# its west end. A seat is laid out along its stand (u, metres along the stand's middle row) and away from the pitch (v,
# its distance from the bowl's axis); the letters are drawn in that plane as centre lines (a stroke font, below), spread
# over 88% of the stand's length and 76% of its depth, and the seat nearest each point of a line turns yellow.
YELLOW = "#e2c03a"
WORDS = {"east": "UG 1948", "south": "UG SPORTS", "north": "UG SPORTS"}


def arc(cx, cy, r, a0, a1, n=12, sx=1.0):
    return [(cx + sx * r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n)))
            for k in range(n + 1)]


# the letters as centre lines in a box 0.6 wide and 1 high
STROKES = {
    "U": [[(0, 1), (0, 0.3)] + arc(0.3, 0.3, 0.3, 180, 360)[1:] + [(0.6, 1)]],
    "O": [[(0, 0.7), (0, 0.3)] + arc(0.3, 0.3, 0.3, 180, 360)[1:] + [(0.6, 0.7)] + arc(0.3, 0.7, 0.3, 0, 180)[1:]],
    "G": [arc(0.3, 0.7, 0.3, 25, 180) + [(0, 0.3)] + arc(0.3, 0.3, 0.3, 180, 360)[1:] + [(0.6, 0.45), (0.33, 0.45)]],
    "S": [arc(0.3, 0.75, 0.25, 20, 270, 14, 1.2) + arc(0.3, 0.25, 0.25, 90, -160, 14, 1.2)[1:]],
    "P": [[(0, 0), (0, 1), (0.36, 1)] + arc(0.36, 0.775, 0.225, 90, -90)[1:] + [(0, 0.55)]],
    "R": [[(0, 0), (0, 1), (0.36, 1)] + arc(0.36, 0.775, 0.225, 90, -90)[1:] + [(0, 0.55)], [(0.3, 0.55), (0.6, 0)]],
    "T": [[(0, 1), (0.6, 1)], [(0.3, 1), (0.3, 0)]],
    "1": [[(0.12, 0.78), (0.36, 1), (0.36, 0)], [(0.12, 0), (0.58, 0)]],
    "9": [arc(0.3, 0.7, 0.29, 0, 360, 20), [(0.59, 0.7), (0.59, 0.27)] + arc(0.33, 0.27, 0.26, 0, -150)[1:]],
    "4": [[(0.46, 0), (0.46, 1), (0, 0.32), (0.6, 0.32)]],
    "8": [arc(0.3, 0.77, 0.23, 0, 360, 18), arc(0.3, 0.28, 0.28, 0, 360, 20)],
}


def stand_of(x, y):
    """the stand a seat is in, its u and v (see above)"""
    if abs(y) <= HS:
        return ("east", -y, x) if x > 0 else (None, 0, 0)
    cy = HS if y > 0 else -HS
    r, th = math.hypot(x, y - cy), math.atan2(y - cy, x)
    return ("north", (math.pi - th) * 69.0, r) if y > 0 else ("south", -th * 69.0, r)


in_stand = {}
for i, (x, y, z, kind) in enumerate(seats):
    if kind == "seatGreen":
        st, u, v = stand_of(x, y)
        if st:
            in_stand.setdefault(st, []).append((i, u, v))
lettered = set()
for st, word in WORDS.items():
    pts = in_stand[st]
    grid = {}
    for i, u, v in pts:
        grid.setdefault((math.floor(u), math.floor(v)), []).append((i, u, v))
    u0, u1 = min(p[1] for p in pts), max(p[1] for p in pts)
    v0, v1 = min(p[2] for p in pts), max(p[2] for p in pts)
    H = (v1 - v0) * 0.76
    W = 0.6 * H
    # the letters spread over the span; the space between the words takes two gaps
    gaps = (len(word) - 1) + word.count(" ")
    letters = len(word) - word.count(" ")
    gap = max(0.5, ((u1 - u0) * 0.88 - letters * W) / gaps)
    at, base = (u0 + u1) / 2 - (letters * W + gaps * gap) / 2, v0 + (v1 - v0) * 0.12
    for c in word:
        if c == " ":
            at += gap
            continue
        for line in STROKES[c]:
            for (ax, ay), (bx, by) in zip(line, line[1:]):
                pa, pb = (at + ax * W, base + ay * H), (at + bx * W, base + by * H)
                n = max(1, int(math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / 0.1))
                for k in range(n + 1):
                    u = pa[0] + (pb[0] - pa[0]) * k / n
                    v = pa[1] + (pb[1] - pa[1]) * k / n
                    best = min((q for gi in (-1, 0, 1) for gj in (-1, 0, 1) for q in grid.get((math.floor(u) + gi, math.floor(v) + gj), ())),
                               key=lambda q: (q[1] - u) ** 2 + (q[2] - v) ** 2, default=None)
                    if best and (best[1] - u) ** 2 + (best[2] - v) ** 2 < 0.8 ** 2:
                        lettered.add(best[0])
        at += W + gap
for i in lettered:
    seats[i] = seats[i][:3] + ("seatYellow",)
seat_col["seatYellow"] = tuple(int(YELLOW[k:k + 2], 16) / 255 for k in (1, 3, 5))
print(f"seats in the words: {len(lettered)}")


def seat_group(x, y, kind):
    if kind not in ("seatGreen", "seatYellow"):
        return "red" if kind == "seatRed2" else "vvip"
    return ("g" if kind == "seatGreen" else "y") + f"{int(((math.atan2(y, x) + math.pi) / (2 * math.pi)) * 4) % 4}"


groups = {}
for x, y, z, kind in seats:
    tx, ty = 0.0, max(-HS, min(HS, y))
    fx, fy = tx - x, ty - y
    l = math.hypot(fx, fy) or 1.0
    heading = math.atan2(-fx / l, fy / l)
    groups.setdefault(seat_group(x, y, kind), (kind, []))[1].append(((x, y, z), heading))
for g, (kind, pl) in sorted(groups.items()):
    hx = hexof(seat_col[kind])
    me = A.template_mesh(f"seat_{g}", SEAT_TRIS, A.op("render", hx, rough=0.5, wear=0.15))
    A.instances(f"near_seats_{g}", [(me, loc, rot, (1.0, 1.0, 1.0)) for loc, rot in pl])
    print(f"  seats {g}: {len(pl)} {kind} {hx}")

# a grid of the seats for colouring the steps under them
seat_grid = {}
for x, y, z, kind in seats:
    seat_grid.setdefault((math.floor(x), math.floor(y)), []).append((x, y, z, kind))


def seat_under(p):
    """the kind of seat standing on the step at p, if any"""
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for x, y, z, kind in seat_grid.get((math.floor(p.x) + i, math.floor(p.y) + j), ()):
                if abs(z - p.z) < 0.25 and math.hypot(x - p.x, y - p.y) < 0.6:
                    return kind
    return None


# ------------------------------------------------------------------------------------------------ textures to geometry
def labels(img, tol=0.07, step=1):
    """an image's pixels as palette labels (rows bottom-up as Blender keeps them), -1 where it is see-through; with
    `step`, a label a block of step x step pixels (the one most of them have): slats and joints merge into their panel"""
    w, h = img.size
    px = img.pixels[:]
    pal, full = [], []
    for y in range(h):
        row = []
        for x in range(w):
            i = 4 * (y * w + x)
            r, g, b, a = px[i:i + 4]
            if a < 0.5 or (r > 0.95 and g < 0.05 and b > 0.95):          # see-through, or the magenta of a cut-out
                row.append(-1)
                continue
            for k, p in enumerate(pal):
                if abs(p[0] - r) + abs(p[1] - g) + abs(p[2] - b) < tol:
                    row.append(k)
                    break
            else:
                pal.append((r, g, b))
                row.append(len(pal) - 1)
        full.append(row)
    if step == 1:
        return w, h, pal, full
    W, H = w // step, h // step
    lab = []
    for y in range(H):
        row = []
        for x in range(W):
            votes = {}
            for j in range(step):
                for i in range(step):
                    k = full[y * step + j][x * step + i]
                    votes[k] = votes.get(k, 0) + 1
            row.append(max(votes, key=votes.get))
        lab.append(row)
    return W, H, pal, lab


def stripes(img, period=6, tol=0.11):
    """the cladding: rows are alike, its panels painted with ribs (2 px dark, 4 px light); averaged over a rib and cut
    where the panel's colour changes. Labels as labels() gives them."""
    w, h = img.size
    px = img.pixels[:]
    y = h // 2
    row = [px[4 * (y * w + x):4 * (y * w + x) + 3] for x in range(w)]
    avg = [tuple(sum(row[(x + k) % w][c] for k in range(period)) / period for c in range(3)) for x in range(w)]
    segs, s = [], 0
    for x in range(1, w + 1):
        if x == w or sum(abs(avg[x][c] - avg[s][c]) for c in range(3)) > tol:
            segs.append([s, x])
            s = x
    # the blur leaves slivers of an in-between colour where two panels meet: each goes to the neighbour nearer in colour
    mean = lambda sg: [sum(avg[k][c] for k in range(sg[0], sg[1])) / (sg[1] - sg[0]) for c in range(3)]
    while True:
        thin = [i for i, sg in enumerate(segs) if sg[1] - sg[0] < period]
        if not thin or len(segs) < 2:
            break
        i = min(thin, key=lambda i: segs[i][1] - segs[i][0])
        m = mean(segs[i])
        nb = [j for j in (i - 1, i + 1) if 0 <= j < len(segs)]
        j = min(nb, key=lambda j: sum(abs(a - b) for a, b in zip(mean(segs[j]), m)))
        segs[j] = [min(segs[i][0], segs[j][0]), max(segs[i][1], segs[j][1])]
        del segs[i]
    pal, cols = [], []
    for s, e in segs:
        c = tuple(sorted(avg[k][ch] for k in range(s, e))[(e - s) // 2] for ch in range(3))
        pal.append(c)
        cols += [len(pal) - 1] * (e - s)
    return w, h, pal, [cols[:] for _ in range(h)]


def rects(w, h, lab):
    """runs of one label merged down the rows into rectangles (x0, y0, x1, y1, label), pixels"""
    out, open_ = [], {}
    for y in range(h + 1):
        runs = set()
        if y < h:
            row, s = lab[y], 0
            for x in range(1, w + 1):
                if x == w or row[x] != row[s]:
                    if row[s] >= 0:
                        runs.add((s, x, row[s]))
                    s = x
        for k in [k for k in open_ if k not in runs]:
            out.append((k[0], open_.pop(k), k[1], y, k[2]))
        for k in runs:
            open_.setdefault(k, y)
    return out


def clip(poly, a, b):
    """the part of a polygon left of the line a -> b"""
    out = []
    side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        sp, sq = side(p), side(q)
        if sp >= 0:
            out.append(p)
        if (sp >= 0) != (sq >= 0):
            t = sp / (sp - sq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def area2(poly):
    return sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))


def affine(tri3, triuv):
    """uv -> 3D over a triangle"""
    (u0, v0), (u1, v1), (u2, v2) = triuv
    d = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)
    if abs(d) < 1e-12:
        return None
    a, b, c = tri3

    def f(u, v):
        l1 = ((u - u0) * (v2 - v0) - (u2 - u0) * (v - v0)) / d
        l2 = ((u1 - u0) * (v - v0) - (u - u0) * (v1 - v0)) / d
        return a + (b - a) * l1 + (c - a) * l2
    return f


class Tex:
    """a texture as rectangles of colour, mapped onto the faces that use it"""

    def __init__(self, mat, mode, step=1):
        tn = node_of(mat, "TEX_IMAGE")
        mp = node_of(mat, "MAPPING")
        self.loc = tuple(mp.inputs["Location"].default_value[:2]) if mp else (0.0, 0.0)
        self.scale = tuple(mp.inputs["Scale"].default_value[:2]) if mp else (1.0, 1.0)
        self.w, self.h, pal, self.lab = stripes(tn.image) if mode == "stripes" else labels(tn.image, step=step)
        self.pal = [finish(mat.name, hexof(c)) for c in pal]
        self.name = mat.name
        self.crops = {}

    def rects(self, x0, x1, y0, y1):
        """the rectangles of the part of the picture from pixel column x0 to x1 and row y0 to y1 (a face shows only a
        part: split alone, its plain wall stays whole)"""
        k = (x0, x1, y0, y1)
        if k not in self.crops:
            crop = [row[x0:x1] for row in self.lab[y0:y1]]
            self.crops[k] = [(a + x0, c + y0, b + x0, d + y0, lb) for a, c, b, d, lb in rects(x1 - x0, y1 - y0, crop)]
        return self.crops[k]

    def emit(self, b, tri3, triuv, normal):
        """the texture's rectangles over a convex face (its corners in 3D and uv)"""
        uv = [(u * self.scale[0] + self.loc[0], v * self.scale[1] + self.loc[1]) for u, v in triuv]
        if area2(uv) < 0:
            uv, tri3 = uv[::-1], tri3[::-1]
        f = affine(tri3[:3], uv[:3])
        if not f:
            return 0
        n = 0
        u0, u1 = min(p[0] for p in uv), max(p[0] for p in uv)
        v0, v1 = min(p[1] for p in uv), max(p[1] for p in uv)
        for ti in range(math.floor(u0), math.ceil(u1)):
            for tj in range(math.floor(v0), math.ceil(v1)):
                cx0 = max(0, min(self.w - 1, math.floor((u0 - ti) * self.w + 1e-6)))
                cx1 = max(cx0 + 1, min(self.w, math.ceil((u1 - ti) * self.w - 1e-6)))
                cy0 = max(0, min(self.h - 1, math.floor((v0 - tj) * self.h + 1e-6)))
                cy1 = max(cy0 + 1, min(self.h, math.ceil((v1 - tj) * self.h - 1e-6)))
                for x0, y0, x1, y1, k in self.rects(cx0, cx1, cy0, cy1):
                    ra, rb = ti + x0 / self.w, ti + x1 / self.w
                    rc, rd = tj + y0 / self.h, tj + y1 / self.h
                    poly = [(ra, rc), (rb, rc), (rb, rd), (ra, rd)]
                    for i in range(len(uv)):
                        poly = clip(poly, uv[i], uv[(i + 1) % len(uv)])
                        if len(poly) < 3:
                            break
                    if len(poly) < 3 or abs(area2(poly)) < 1e-9:
                        continue
                    pts = [f(u, v) for u, v in poly]
                    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(normal) < 0:
                        pts.reverse()
                    b.face(pts, self.pal[k])
                    n += 1
        return n


def contours(mask, w, h):
    """closed outlines of a mask (marching squares on the pixel centres), in pixel units"""
    def m(x, y):
        return 0 <= x < w and 0 <= y < h and mask[y][x]
    segs = {}
    for y in range(-1, h):
        for x in range(-1, w):
            c = (m(x, y) << 0) | (m(x + 1, y) << 1) | (m(x + 1, y + 1) << 2) | (m(x, y + 1) << 3)
            if c in (0, 15):
                continue
            # edge midpoints, in pixel-centre space: bottom, right, top, left
            e = {"b": (x + 1.0, y + 0.5), "r": (x + 1.5, y + 1.0), "t": (x + 1.0, y + 1.5), "l": (x + 0.5, y + 1.0)}
            table = {1: [("l", "b")], 2: [("b", "r")], 3: [("l", "r")], 4: [("r", "t")], 5: [("l", "t"), ("r", "b")],
                     6: [("b", "t")], 7: [("l", "t")], 8: [("t", "l")], 9: [("t", "b")], 10: [("t", "r"), ("b", "l")],
                     11: [("t", "r")], 12: [("r", "l")], 13: [("r", "b")], 14: [("b", "l")]}
            for p, q in table[c]:
                segs[e[p]] = e[q]
    loops = []
    while segs:
        start, nxt = segs.popitem()
        loop = [start]
        while nxt != start and nxt in segs:
            loop.append(nxt)
            nxt = segs.pop(nxt)
        if len(loop) > 3:
            loops.append(loop)
    return loops


def simplify(pts, tol):
    """Ramer-Douglas-Peucker on a closed loop"""
    def rdp(a):
        if len(a) < 3:
            return a
        (x0, y0), (x1, y1) = a[0], a[-1]
        L = math.hypot(x1 - x0, y1 - y0) or 1e-9
        dmax, imax = 0.0, 0
        for i in range(1, len(a) - 1):
            d = abs((x1 - x0) * (y0 - a[i][1]) - (x0 - a[i][0]) * (y1 - y0)) / L
            if d > dmax:
                dmax, imax = d, i
        if dmax <= tol:
            return [a[0], a[-1]]
        return rdp(a[:imax + 1])[:-1] + rdp(a[imax:])
    k = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    out = rdp(pts[:k + 1])[:-1] + rdp(pts[k:] + [pts[0]])[:-1]
    return out if len(out) >= 3 else pts


class Figure:
    """a cut-out picture (the athletes): its opaque pixels as outlined, filled polygons"""

    def __init__(self, mat):
        img = node_of(mat, "TEX_IMAGE").image
        w, h, pal, lab = labels(img)
        self.w, self.h = w, h
        mask = [[k >= 0 for k in row] for row in lab]
        n = sum(sum(r) for r in mask) or 1
        col = [sum(pal[k][c] for row in lab for k in row if k >= 0) / n for c in range(3)]
        self.mat = A.op("render", hexof(col), rough=0.7, wear=0.1)
        self.loops = [simplify(l, 0.9) for l in contours(mask, w, h)]

    def emit(self, b, tri3, triuv, normal, lift=0.03):
        f = affine(tri3, triuv)
        if not f:
            return 0
        loops3 = [[f(x / self.w, y / self.h) + normal * lift for x, y in l] for l in self.loops]
        flat = [p for l in loops3 for p in l]
        n = 0
        for t in tessellate_polygon([[(x / self.w, y / self.h, 0.0) for x, y in l] for l in self.loops]):
            pts = [flat[i] for i in t]
            if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(normal) < 0:
                pts.reverse()
            b.face(pts, self.mat)
            n += 1
        return n


# ------------------------------------------------------------------------------------------------ the rest, face by face
def gridded(pts, cell=MAX_DRAPE):
    """a flat-ish polygon cut along a square grid of `cell` metres (for draped parts: no piece is longer than a cell's
    diagonal, and long thin ones are not cut into slivers); heights by the polygon's plane"""
    a, b, c = pts[0], pts[1], pts[2]
    nrm = (b - a).cross(c - a)
    if abs(nrm.z) < 1e-9:
        return [pts]
    zat = lambda x, y: a.z - (nrm.x * (x - a.x) + nrm.y * (y - a.y)) / nrm.z
    poly = [(p.x, p.y) for p in pts]
    if area2(poly) < 0:
        poly.reverse()
    x0, x1 = math.floor(min(p[0] for p in poly) / cell), math.ceil(max(p[0] for p in poly) / cell)
    y0, y1 = math.floor(min(p[1] for p in poly) / cell), math.ceil(max(p[1] for p in poly) / cell)
    if x1 - x0 <= 1 and y1 - y0 <= 1:
        return [pts]
    out = []
    for i in range(x0, x1):
        for j in range(y0, y1):
            q = poly
            # (clip keeps what is left of each line: east of the cell's west side, west of its east side, and so on)
            for e0, e1 in (((i * cell, 1), (i * cell, 0)), (((i + 1) * cell, 0), ((i + 1) * cell, 1)),
                           ((0, j * cell), (1, j * cell)), ((1, (j + 1) * cell), (0, (j + 1) * cell))):
                q = clip(q, e0, e1)
                if len(q) < 3:
                    break
            if len(q) >= 3 and abs(area2(q)) > 1e-6:
                piece = [Vector((x, y, zat(x, y))) for x, y in q]
                out.append(piece if nrm.z > 0 else piece[::-1])
    return out


_quads = {}


def quads(me):
    """a copy of a mesh with the importer's triangles joined back into the source's quads where they were one (flat,
    same material and uvs): a texture cut over a quad gives half the pieces it does over its two triangles"""
    if me.name not in _quads:
        q = me.copy()
        bm = bmesh.new()
        bm.from_mesh(q)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
        bmesh.ops.join_triangles(bm, faces=bm.faces[:], cmp_seam=False, cmp_sharp=False, cmp_uvs=True, cmp_vcols=True,
                                 cmp_materials=True, angle_face_threshold=math.radians(0.5), angle_shape_threshold=math.radians(180))
        bm.to_mesh(q)
        bm.free()
        _quads[me.name] = q
    return _quads[me.name]


def line_runs(me, co, tol=0.01):
    """a line mesh's edges as segments, straight runs merged (the source draws a straight lane line in many pieces)"""
    nb = {}
    for e in me.edges:
        a, b = e.vertices
        nb.setdefault(a, []).append(b)
        nb.setdefault(b, []).append(a)
    seen, out = set(), []
    for start in sorted(nb, key=lambda v: len(nb[v]) != 1):      # chain ends first, then the loops
        for nxt in nb[start]:
            if (start, nxt) in seen:
                continue
            chain, prev, cur = [start], start, nxt
            seen.add((start, nxt)); seen.add((nxt, start))
            while True:
                chain.append(cur)
                ahead = [v for v in nb[cur] if v != prev and (cur, v) not in seen]
                if len(nb[cur]) != 2 or not ahead:
                    break
                prev, cur = cur, ahead[0]
                seen.add((prev, cur)); seen.add((cur, prev))
            keep = [chain[0]]
            for i in range(1, len(chain) - 1):
                a, b, c = co[keep[-1]], co[chain[i]], co[chain[i + 1]]
                if (c - a).length < 1e-6 or ((b - a).cross(c - a)).length / (c - a).length > tol:
                    keep.append(chain[i])
            keep.append(chain[-1])
            out += [(co[keep[i]], co[keep[i + 1]]) for i in range(len(keep) - 1)]
    return out


B = {k: A.Builder(n) for k, n in (("bowl", "bowl"), ("warmup", "drape_warmup"), ("masts", "ground-wumasts"))}
texs, figs, flat_mats, flat_tex, counts = {}, {}, {}, {}, {}
see_through = A.clear("#3b3f44", 0.35)
for o in SOURCE:
    if o.type != "MESH":
        continue
    part = ROOTS.get(root_of(o).name)
    if not part:
        continue
    me, w = quads(o.data), o.matrix_world
    b = B[part]
    dz = LIFT if part == "bowl" else -WARMUP_Z
    co = [w @ v.co + Vector((0, 0, dz)) for v in me.vertices]
    if not me.polygons and me.edges:
        # lines (the track's lanes and markings): flat strips 6 cm wide just over the surface
        line = A.op("render", "#eef0ea", rough=0.8, wear=0.1)
        for p, q in line_runs(me, co):
            d = (q - p)
            if d.length < 1e-4:
                continue
            s = Vector((-d.y, d.x, 0)).normalized() * 0.03
            lift = Vector((0, 0, 0.02))
            quad = [p - s + lift, q - s + lift, q + s + lift, p + s + lift]
            if part == "warmup":
                for piece in gridded(quad):
                    b.face(piece, line)
            else:
                b.face(quad, line)
        continue
    uvl = me.uv_layers.active.data if me.uv_layers else None
    vcol = me.color_attributes[0] if me.color_attributes else None
    for p in me.polygons:
        m = me.materials[p.material_index] if me.materials else None
        name = m.name if m else "-"
        if is_dropped(name):
            continue
        pts = [co[i] for i in p.vertices]
        normal = (w.to_3x3() @ p.normal).normalized()
        counts[name] = counts.get(name, 0) + 1
        tex = node_of(m, "TEX_IMAGE")
        if name in TRACE:
            if name not in figs:
                figs[name] = Figure(m)
            figs[name].emit(b, pts[:3], [tuple(uvl[li].uv) for li in p.loop_indices][:3], normal)
            continue
        if name in SEE_THROUGH:
            b.face(pts, see_through)
            continue
        if tex and uvl and tex.image and name in FLAT:
            if name not in flat_tex:
                px, n, acc = tex.image.pixels[:], 0, [0.0, 0.0, 0.0]
                for i in range(0, len(px), 4):
                    if px[i + 3] > 0.5:
                        n += 1
                        for k in range(3):
                            acc[k] += px[i + k]
                flat_tex[name] = finish(name, hexof([a / max(1, n) for a in acc]))
            mat = flat_tex[name]
            if part == "warmup":
                for piece in gridded(pts):
                    b.face(piece, mat)
            else:
                b.face(pts, mat)
            continue
        if tex and uvl and tex.image:
            if name not in texs:
                texs[name] = Tex(m, "stripes" if name == "cladding" else "rects", STEP.get(name, 1))
            texs[name].emit(b, pts, [tuple(uvl[li].uv) for li in p.loop_indices], normal)
            continue
        col, alpha = base_colour(m) if m else ((0.8, 0.8, 0.8, 1), 1.0)
        rgb = srgb(col)
        if vcol and node_of(m, "VERTEX_COLOR"):
            cs = [vcol.data[li].color_srgb for li in p.loop_indices] if vcol.domain == "CORNER" else [vcol.data[i].color_srgb for i in p.vertices]
            vc = [sum(c[k] for c in cs) / len(cs) for k in range(3)]
            rgb = tuple(rgb[k] * vc[k] for k in range(3))
        if name == "seat" and normal.z > 0.8:
            # a step that carries seats takes on their colour, for when the seats are not drawn (far away)
            c = sum(pts, Vector()) / len(pts)
            kind = seat_under(c) or next((seat_under((pts[i] + pts[(i + 1) % len(pts)]) / 2) for i in range(len(pts))
                                          if seat_under((pts[i] + pts[(i + 1) % len(pts)]) / 2)), None)
            if kind:
                sc = seat_col["seatGreen" if kind == "seatYellow" else kind]       # (the letters have patches of their own)
                rgb = tuple(rgb[k] * 0.45 + sc[k] * 0.55 for k in range(3))
        key = (name, hexof(rgb), round(alpha, 2))
        mat = flat_mats.get(key) or flat_mats.setdefault(key, finish(name, hexof(rgb), alpha))
        if part == "warmup":
            for piece in gridded(pts):
                b.face(piece, mat)
        else:
            b.face(pts, mat)

# a patch of yellow on the step under each seat of the words: beyond the seats' range they are what spells them
patch = A.op("render", YELLOW, rough=0.6, wear=0.1)
for x, y, z, kind in seats:
    if kind == "seatYellow":
        tx, ty = 0.0, max(-HS, min(HS, y))
        f = Vector((tx - x, ty - y, 0.0)).normalized()
        sd = Vector((-f.y, f.x, 0.0)) * 0.24
        c, fw = Vector((x, y, z + 0.03)), f * 0.28
        B["bowl"].face([c - sd - fw, c + sd - fw, c + sd + fw, c - sd + fw], patch)

for k, b in B.items():
    b.done()

# ------------------------------------------------------------------------------------------------ the gate on Jubilee Drive
# OSM way/765264264 (building=roof, 11 x 24 m) is the roof of a gate over Jubilee Drive, north-west of the stadium, with a
# lift gate on the road under it (OSM node at -73.0, 179.8); the game drew it as a house (Kobina, 30 Oct 2026: "this is
# not supposed to be a house but an entrance gate with a roof"). No photograph of it was at hand: columns at its corners
# and either side of the road, a guard booth each side, the barrier arms raised, a low hipped roof over a fascia, in
# the stadium's white and grey. It stands on its own ground (group `gate`).
g = A.Builder("ground-gate")
o, e = (-78.07, 166.95), (-67.04, 166.06)
L = math.hypot(e[0] - o[0], e[1] - o[1])
t = ((e[0] - o[0]) / L, (e[1] - o[1]) / L)
n = (-t[1], t[0])
D = 23.98                                         # across the road (the outline's long side)
FG = (o, t, n)
gp = lambda s_, d_: (o[0] + t[0] * s_ + n[0] * d_, o[1] + t[1] * s_ + n[1] * d_)
G_WHITE = A.op("render", "#eceae4", rough=0.8, wear=0.3)
G_GREY = A.op("concrete", "#a8a8a2", rough=0.85, wear=0.35)
G_ROOF = A.op("metal", "#5c6064", rough=0.5, metal=0.5, wear=0.2)
G_GLASS = A.gl("#2a3a44", 0.45)
G_RED = A.op("render", "#c43a32", rough=0.6, wear=0.2)
for s_ in (0.35, L - 0.35):
    for d_ in (0.35, 5.6, D - 5.6, D - 0.35):
        g.obox(FG, s_ - 0.3, s_ + 0.3, d_ - 0.3, d_ + 0.3, -1.0, 6.0, G_GREY)
# the guard booths, either side of the road: rendered walls, a band of windows, a slab
for d0, d1 in ((1.1, 5.0), (D - 5.0, D - 1.1)):
    g.obox(FG, 3.2, 7.9, d0, d1, -1.0, 2.9, G_WHITE, skip_bottom=True)
    for (a, b_) in ((3.2, 7.9),):
        for dd in (d0 - 0.02, d1 + 0.02):
            pts = [gp(a + 0.4, dd) + (1.1,), gp(b_ - 0.4, dd) + (1.1,), gp(b_ - 0.4, dd) + (2.3,), gp(a + 0.4, dd) + (2.3,)]
            g.face([(x, y, z) for x, y, z in pts], G_GLASS)
    g.obox(FG, 3.0, 8.1, d0 - 0.2, d1 + 0.2, 2.9, 3.15, G_GREY, skip_bottom=False)
# the barrier arms at the kerbs, raised, red and white
for d_, sgn in ((7.7, 1), (D - 7.7, -1)):
    g.obox(FG, 5.3, 5.7, d_ - 0.2, d_ + 0.2, -0.5, 1.1, G_WHITE, skip_bottom=False)
    for k in range(4):
        a0, a1 = 0.2 + k * 1.0, 0.2 + (k + 1) * 1.0
        ang = math.radians(78)
        p0 = gp(5.5, d_ + sgn * a0 * math.cos(ang))
        p1 = gp(5.5, d_ + sgn * a1 * math.cos(ang))
        g.sweep([(p0[0], p0[1], 1.0 + a0 * math.sin(ang)), (p1[0], p1[1], 1.0 + a1 * math.sin(ang))],
                [(-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05)], G_RED if k % 2 == 0 else G_WHITE)
# the roof: a fascia band round the canopy, its soffit, a low hipped roof over it
FAS0, FAS1 = 6.0, 6.75
ring = [gp(-0.4, -0.4), gp(L + 0.4, -0.4), gp(L + 0.4, D + 0.4), gp(-0.4, D + 0.4)]
for i in range(4):
    (ax, ay), (bx, by) = ring[i], ring[(i + 1) % 4]
    g.quad((ax, ay, FAS0), (bx, by, FAS0), (bx, by, FAS1), (ax, ay, FAS1), G_WHITE)
    g.quad((ax, ay, FAS1 - 0.18), (bx, by, FAS1 - 0.18), (bx, by, FAS1 - 0.08), (ax, ay, FAS1 - 0.08), G_RED)
g.face([(x, y, FAS0) for x, y in ring[::-1]], G_WHITE)
g.hip_roof(ring, FAS1, 1.2, 0.0, G_ROOF)
g.done()

# ------------------------------------------------------------------------------------------------ trees and flags
# The source's trees, palms and flags are the game's to draw (Kobina, 30 Oct 2026: "remove the trees and flag from the
# stadium and use ours"): where its trees stand inside the site, the vegetation stage plants its own (the site plants
# nothing else: the registry's bounds are bare ground to it), and its six flags at the VIP gate west of the main stand
# fly as the game's flags.
S = A.site("ug-stadium")
plants = []
for o in SOURCE:
    if o.type != "MESH" or not o.data.materials or not o.data.materials[0]:
        continue
    kind = o.data.materials[0].name
    if kind not in ("tree", "palmCrown"):
        continue
    c = o.matrix_world.translation
    if not (-260 < c.x < 120 and -280 < c.y < 230):
        continue
    r = max(o.dimensions.x, o.dimensions.y) / 2
    plants.append(("palm", c.x, c.y, 1.0) if kind == "palmCrown" else ("tree", c.x, c.y, round(max(0.5, r / 4.5), 2)))
A.write_plants("ug-stadium", S, plants)


def islands(o, mat=None):
    """the world vertices of each connected piece of a mesh object"""
    me, w = o.data, o.matrix_world
    parent = list(range(len(me.vertices)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for p in me.polygons:
        if mat is None or me.materials[p.material_index].name == mat:
            for i in p.vertices[1:]:
                parent[find(i)] = find(p.vertices[0])
    out = {}
    for p in me.polygons:
        if mat is None or me.materials[p.material_index].name == mat:
            for i in p.vertices:
                out.setdefault(find(i), set()).add(i)
    return [[w @ me.vertices[i].co for i in vs] for vs in out.values()]


src = {o.name: o for o in SOURCE}
cloths = islands(src["Mesh_240"])
poles = []                   # a pole is several pieces (shaft, foot, finial): the pieces standing within 1.5 m of each other
for piece in islands(src["Mesh_239"]):
    c = sum(piece, Vector()) / len(piece)
    pole = next((q for q in poles if math.hypot(q[0].x - c.x, q[0].y - c.y) < 1.5), None)
    if pole:
        pole[1].extend(piece)
    else:
        poles.append((c, list(piece)))
flags = []
for _, pole in poles:
    x, y = sum(p.x for p in pole) / len(pole), sum(p.y for p in pole) / len(pole)
    z0, z1 = min(p.z for p in pole), max(p.z for p in pole)
    cloth = min(cloths, key=lambda c: min(math.hypot(p.x - x, p.y - y) for p in c))
    fly = max(max(p.y for p in cloth) - min(p.y for p in cloth), max(p.x for p in cloth) - min(p.x for p in cloth))
    flags.append({"x": x, "y": y, "z": 0.0, "on": "ground", "h": round(z1 - z0, 2), "d": 0.12, "finish": 1,
                  "fly": round(fly, 2), "hoist": round(max(p.z for p in cloth) - min(p.z for p in cloth), 2), "design": "ghana"})
A.write_flags("ug-stadium", flags)

for o in SOURCE:
    bpy.data.objects.remove(o, do_unlink=True)
print("source faces kept by material: " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items(), key=lambda kv: -kv[1])[:30]))
print("textures as geometry: " + ", ".join(f"{k} {len(t.pal)} colours" for k, t in texs.items()))
print("figures: " + ", ".join(f"{k} {sum(len(l) for l in f.loops)} points" for k, f in figs.items()))
for o in bpy.data.objects:
    if o.type == "MESH" and not o.parent:
        print(f"  {o.name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)} triangles, {len(o.data.materials)} materials")
A.export("ug-stadium", gpu_instances=True)
