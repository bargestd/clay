"""Where the city's selling points stand (19 Dec 2026; the rules and their sources: docs/research/markets/README.md, 2).

It takes the place of the roads stage's dice (one stall every 14 m or so, of three kinds, anywhere). A stand here belongs to
an anchor within 45 m (a stop, a station, a market, a junction, a school, a church, a fuel station, a row of shops), in a
cluster beside it, by the density of its kind of area, and stands where there is room for it: never on the carriageway, in
an open drain, across a gate, a plank or a crossing, in a wall, a pole or a building, or on a slope over 8 degrees.

  cd pipeline && uv run python -m accra_pipeline.trade_extract      once after the roads, buildings or walls stage
  cd pipeline && uv run python -m accra_pipeline.trade              writes public/data/v1/stands.bin (about a minute)
       --dry     writes nothing
       --map x,y,r[;x,y,r...] --out <dir>    a plan of a place, drawn with what stood in the way

How: every street's two sides are cut into slots a metre apart, those near an anchor kept. Each anchor's stretch of a side
is told how many stands its area's density gives it. For the stretches that get any, three sizes of stand at three depths
from the kerb are tested against everything solid, all at once, and the stretch is filled from the anchor outwards.

The stands are named by recipe here and numbered by src/render/tradeKinds.json. A recipe that is not made yet is left out
(its name is printed), so a new one needs this run again, nothing else.

stands.bin: "TRD2", u32 count, u32 cells, then a cell (i16 cx, i16 cy, u32 first) each, sorted, of 500 m; then by columns u16 x, u16 y
(1/128 m in the cell), u8 recipe (high bit: on a raised footway), u8 heading (1/256 turn), u8 stock (low 4 bits) and age (high 4),
u16 feet (who stands on another level than the stand, or has no place: feet_of).
"""
import gzip
import json
import math
import pickle
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

from .common import hash32
from .fetch import CACHE
from .frame import DETAIL
from .yards import PACKS, read_buildings
from .yardplants import read_tanks

ROOT = CACHE.parent.parent
PLACE = CACHE / "trade" / "place"
DATA = ROOT / "public" / "data" / "v1"
REACH = 45.0
SHORT = {"junction": 30.0, "worship": 30.0, "fuel": 30.0, "school": 35.0}      # an anchor's own reach, where it is less
CELL = 500.0

INFORMAL, COMMERCIAL, PLANNED, ESTATE, INDUSTRIAL, SPARSE, MARKET, STATION, RICH = range(9)
AREAS = ["informal", "commercial", "planned", "estate", "industrial", "sparse", "market", "station", "rich"]
# stands and tables, kiosks and containers, MoCa: per 100 m of road, both sides, at its busiest
DENSITY = {INFORMAL: (8, 5, 1.2), COMMERCIAL: (7, 3, 1.2), PLANNED: (1.8, 2.6, 0.6), ESTATE: (0.5, 0.7, 0.25), INDUSTRIAL: (1.6, 1.6, 0.3),
           SPARSE: (0.7, 0.9, 0.12), MARKET: (32, 2, 2.5), STATION: (15, 5, 2.5), RICH: (0.25, 0.3, 0.15)}
AGE = {INFORMAL: 0.55, COMMERCIAL: 0.4, PLANNED: 0.35, ESTATE: 0.25, INDUSTRIAL: 0.5, SPARSE: 0.45, MARKET: 0.5, STATION: 0.5, RICH: 0.12}
# a road's own share of its area's density
CLASS = {1: 0.8, 2: 1, 3: 1, 4: 1, 6: 0.4, 7: 0.5, 8: 0.6, 9: 0.6, 10: 0.6, 11: 0.16, 12: 0.4, 13: 0.04}
# markets mapped as one point, and how far they spread from it (m; the rest 70)
BIG = {"Makola Market": 170, "Nima Market": 130, "La Main Market": 100, "Dansoman Market": 90, "Odoornaa Market": 100, "Central Market": 100}
RICH_NAMES = re.compile(r"east legon|cantonments|airport residential|north ridge|^ridge|labone|dzorwulu|roman ridge|trasacco|airport hills|abelemkpe", re.I)

# a size: along the road, its depth, the gap it keeps beside it (m)
S, K, C, W = 0, 1, 2, 3
SIZE = [(2.6, 1.6), (2.8, 2.6), (6.3, 2.7), (3.6, 2.4)]
# what is sold -> its recipes (a pattern over the ids), its size, the metres to the next of its own kind, how squarely it stands
KIND = {
    "roast": (r"^(corn|plantain)", S, 80, 6), "popcorn": (r"^popcorn", S, 120, 5), "juice": (r"^juice", S, 110, 4),
    "ice": (r"^ice-", S, 30, 8), "fruit": (r"^(fruit|pineapple)", S, 0, 6), "coconut": (r"^coconut", W, 40, 6), "veg": (r"^(vegetables|grain|yam|foodstuff|charcoal)", S, 0, 6),
    "fish": (r"^smoked-fish", S, 0, 6), "wear": (r"^(shoe-ground|clothes-rails|secondhand-heap)", W, 0, 4), "bend": (r"^secondhand-table", S, 0, 5),
    "moca": (r"^moca-counter", S, 50, 4), "mocabooth": (r"^moca-booth", K, 50, 2),
    "food": (r"^(food-joint|noodle-stand|waakye|kenkey|kitchen)", K, 40, 2), "kiosk": (r"^(timber|provisions)-", K, 12, 2),
    "container": (r"^container-", C, 9, 1),
}
# what stands under a roof in some rows: a market's zinc sheds side by side, a lone seller's plastic sheet on four poles; the
# goods are then the recipe's "-bare" one, with no umbrella (tools/trade/pack.py)
ROOFED = ("veg", "fruit", "fish")
# what an area's clusters are made of: the table kinds, then the kiosk kinds, and the kinds an anchor brings of its own
TABLES = {INFORMAL: {"veg": 3, "fruit": 2, "roast": 2, "fish": 1.5, "ice": 1, "bend": 0.5, "coconut": 0.3}, COMMERCIAL: {"fruit": 3, "roast": 2, "ice": 1.5, "veg": 1, "wear": 1.5, "bend": 1, "juice": 1.2, "popcorn": 0.6, "coconut": 0.5},
          PLANNED: {"roast": 2, "fruit": 2, "veg": 1, "ice": 0.6, "popcorn": 0.25, "juice": 0.3}, ESTATE: {"fruit": 2, "roast": 1}, INDUSTRIAL: {"ice": 2, "fruit": 1, "roast": 1},
          SPARSE: {"fruit": 2, "veg": 2, "roast": 1}, MARKET: {"veg": 8, "fruit": 3, "fish": 3, "wear": 2.5, "bend": 2, "ice": 0.4},
          STATION: {"fruit": 2, "ice": 2, "roast": 2, "wear": 1.2, "bend": 1, "veg": 1, "popcorn": 0.7, "juice": 0.7, "coconut": 0.4}, RICH: {"fruit": 2, "juice": 0.4, "coconut": 0.6}}
BOOTHS = {INFORMAL: {"kiosk": 5, "food": 3}, COMMERCIAL: {"container": 4, "kiosk": 3, "food": 2}, PLANNED: {"kiosk": 4, "food": 2, "container": 2},
          ESTATE: {"kiosk": 2, "container": 1}, INDUSTRIAL: {"food": 3, "container": 2}, SPARSE: {"kiosk": 3, "container": 2},
          MARKET: {"food": 2, "kiosk": 1}, STATION: {"food": 3, "kiosk": 2, "container": 2}, RICH: {"kiosk": 1}}
OWN = {"school": {"popcorn": 3, "ice": 1, "fruit": 1}, "worship": {"popcorn": 1, "ice": 1}, "fuel": {"popcorn": 1, "juice": 1.5}, "mall": {"popcorn": 3, "juice": 2},
       "stop": {"roast": 2, "ice": 1}, "station": {}, "junction": {"roast": 1, "popcorn": 0.3, "juice": 0.3}, "market": {}, "shops": {"juice": 0.6}, "bar": {"roast": 2}, "beach": {"fish": 2, "fruit": 2, "coconut": 3}}
PULL = {"market": 1.0, "station": 1.0, "stop": 1.0, "junction": 0.8, "school": 0.8, "mall": 0.8, "shops": 0.55, "fuel": 0.5, "worship": 0.4, "bar": 0.6, "beach": 0.7}


def rnd(key, salt=0):
    return hash32((int(key) ^ (salt * 0x9E3779B1)) & 0xFFFFFFFF) / 4294967296.0


def load(n):
    with open(PLACE / f"{n}.pkl", "rb") as f:
        return pickle.load(f)


class Clock:
    t = time.time()

    def __call__(self, what):
        print(f"  {time.time() - self.t:5.1f} s  {what}", flush=True)


said = Clock()


def streets():
    """the ways with room beside them, each with its line and its two sides (ways-edit.json: the roads stage's own)"""
    out = []
    for w in json.loads((DATA / "ways-edit.json").read_text())["ways"]:
        if w[1] not in CLASS or w[4] & 6 or w[11] is None or len(w[9]) < 4:
            continue
        p = np.cumsum(np.array(w[9], float).reshape(-1, 2), axis=0) * 0.1
        nid = np.cumsum(w[10]) if w[10] else None
        out.append({"id": w[0], "cls": w[1], "hw": w[2] * 0.05, "p": p, "prof": w[11], "ends": (int(nid[0]), int(nid[-1])) if nid is not None else (0, 0),
                    "nids": nid, "t0": w[6] / 1e4, "t1": w[7] / 1e4})
    # (stretches the editor cleared of stalls)
    off = defaultdict(list)
    for f in (DATA / "ways-baked.json", ROOT / "public/edits/world.json"):
        for r in json.loads(f.read_text()).get("roads") or [] if f.exists() else []:
            if r.get("trade") is False and r.get("way"):
                off[r["way"]].append((r.get("t0", 0), r.get("t1", 1)))
    return [w for w in out if not any(a < w["t1"] - 1e-3 and b > w["t0"] + 1e-3 for a, b in off.get(w["id"], []))]


def anchors(ways, osm, furn):
    """[(x, y, kind)], and the polygons whose whole edge is an anchor"""
    out = []
    zones = {"market": [], "station": []}
    kind = {("amenity", "bus_station"): "station", ("amenity", "taxi"): "station", ("amenity", "marketplace"): "market", ("amenity", "school"): "school",
            ("amenity", "kindergarten"): "school", ("amenity", "college"): "school", ("amenity", "university"): "school", ("amenity", "place_of_worship"): "worship",
            ("amenity", "fuel"): "fuel", ("shop", "mall"): "mall", ("shop", "supermarket"): "mall", ("highway", "bus_stop"): "stop", ("amenity", "bar"): "bar",
            ("amenity", "pub"): "bar", ("natural", "beach"): "beach", ("landuse", "fishing_harbour"): "beach"}
    of = lambda t: next((v for (k, val), v in kind.items() if t.get(k) == val), None)
    for t, (x, y) in zip(osm["pt_tags"], osm["pt"]):
        a = of(t)
        if a and a != "stop":
            out.append((x, y, a))
            if a in zones:
                zones[a].append(shapely.Point(x, y).buffer(BIG.get(t.get("name"), 70) if a == "market" else 40))
    for t, g in zip(osm["ar_tags"], osm["ar"]):
        a = of(t)
        if not a:
            continue
        if a in zones:
            zones[a].append(g.buffer(14))
        # (a wide place has its gate somewhere on its edge: every 60 m of it is tried, and only what is by a road counts)
        e = g.boundary
        n = 1 if a in ("school", "worship", "fuel", "mall") else max(1, min(40, int(e.length / 50)))
        for k in range(n):
            q = e.interpolate((k + 0.5) / n, normalized=True)
            out.append((q.x, q.y, a))
    # (a market is its streets too, not its edge alone: an anchor every 40 m all over it)
    for g in zones["market"]:
        if g.area > 400:
            x0, y0, x1, y1 = g.bounds
            q = np.stack(np.meshgrid(np.arange(x0 + 20, x1, 40.0), np.arange(y0 + 20, y1, 40.0)), -1).reshape(-1, 2)
            out += [(x, y, "market") for x, y in q[shapely.contains_xy(g, q[:, 0], q[:, 1])]]
    stops = furn[np.isin(furn[:, 0], (10, 11))]
    out += [(x, y, "stop") for x, y in stops[:, 1:3]]
    arms = defaultdict(list)
    for w in ways:
        if w["nids"] is None or w["cls"] == 13:
            continue
        last = len(w["nids"]) - 1
        for k, n in enumerate(w["nids"]):
            arms[int(n)].append((w["cls"], 1 if k in (0, last) else 2, *w["p"][k]))
    for a in arms.values():
        if sum(q[1] for q in a) < 3:
            continue
        best = min(q[0] for q in a)
        # (a corner of two small streets is one in six: the kiosk at a residential corner)
        if best <= 10 or rnd(int(a[0][2] * 10) ^ int(a[0][3] * 10), 5) < 0.17:
            out.append((a[0][2], a[0][3], "junction"))
    return out, zones


def slots(ways, pts):
    """every metre of the streets' sides within REACH of an anchor: columns"""
    tree = cKDTree(np.array([p[:2] for p in pts]))
    reach = np.array([SHORT.get(p[2], REACH) for p in pts] + [0.0])
    col = defaultdict(list)
    for k, w in enumerate(ways):
        p = w["p"]
        seg = np.hypot(*np.diff(p, axis=0).T)
        if seg.sum() < 9:
            continue
        keep = np.r_[True, seg > 1e-6]
        p = p[keep]
        seg = np.hypot(*np.diff(p, axis=0).T)
        cum = np.r_[0, np.cumsum(seg)]
        s = np.arange(3.0, cum[-1] - 3.0, 1.0)
        if not len(s):
            continue
        i = np.clip(np.searchsorted(cum, s, side="right") - 1, 0, len(seg) - 1)
        t = (p[i + 1] - p[i]) / seg[i][:, None]
        at = p[i] + t * (s - cum[i])[:, None]
        d, j = tree.query(at, distance_upper_bound=REACH + w["hw"])
        ok = d < reach[j] + w["hw"]
        if not ok.any():
            continue
        for side in (1, -1):
            pr = w["prof"][0:5] if side == 1 else w["prof"][5:10]
            n = int(ok.sum())
            col["way"].append(np.full(n, k))
            col["side"].append(np.full(n, side))
            col["s"].append(s[ok])
            col["at"].append(at[ok])
            col["t"].append(t[ok])
            col["near"].append(j[ok])
            col["dist"].append(d[ok] - w["hw"])
            e = w["hw"] + (0.18 if pr[0] else 0)
            col["kerb"].append(np.full(n, pr[0] > 0))
            col["e"].append(np.full(n, e))
            col["walk"].append(np.full(n, pr[1] * 0.1))
            col["drain"].append(np.full(n, pr[2]))
            col["dw"].append(np.full(n, pr[3] * 0.1))
    c = {k: np.concatenate(v) for k, v in col.items()}
    c["n"] = np.stack([-c["t"][:, 1] * c["side"], c["t"][:, 0] * c["side"]], 1)          # from the road outwards
    return c


def offsets(c, size):
    """the three depths a stand of a size is tried at (m from the road's line to its middle), NaN where there is none:
    behind the footway and the drain; at the back of a footway wide enough to leave 0.9 m; on the footway, or the slabs, whole"""
    d = SIZE[size][1]
    open_, slab = np.isin(c["drain"], (1, 3)), c["drain"] == 2
    e, walk, dw = c["e"], c["walk"], c["dw"]
    gap = [0.2, 0.5, 1.4, 0.2][size]
    behind = e + walk + np.where(open_ | slab, dw + gap, np.where(walk > 0, gap, gap + 0.5)) + d / 2
    back = np.where(walk - d >= 0.9, e + walk - d / 2 - 0.05, np.nan)
    # (on a drain's slabs it stands whole on what is raised: 12 cm, as a footway with a kerb)
    slabs = slab & (size in (S, W)) & ((dw >= d - 0.1) | c["kerb"].astype(bool) & (walk + dw >= d - 0.1))
    on = np.where(slabs, e + walk + dw - d / 2, np.where(~slab & (walk >= 1.2) & (size in (S, W)), e + walk - d / 2 + 0.2, np.nan))
    return [behind, back, on]


def raised(c, i, depth):
    """whether a place so far from the road's line is 13 cm up: a footway with a kerb, or a drain's slabs"""
    e, walk = c["e"][i], c["walk"][i]
    return bool(c["kerb"][i] and e < depth <= e + walk or c["drain"][i] == 2 and e + walk < depth <= e + walk + c["dw"][i])


def feet_of(c, i, kind, x, y, head, up):
    """bits 0 to 3 the customers and 8 the seller who stand on another level than the stand; 4 to 7 the customers with no
    place: on the road, or over an open drain"""
    sn, cs, (nx, ny) = math.sin(head), math.cos(head), c["n"][i]
    off = (x - c["at"][i][0]) * nx + (y - c["at"][i][1]) * ny
    depth = lambda lx, lz: off + (cs * lx - sn * lz) * nx + (-sn * lx - cs * lz) * ny
    bits = 0
    for k, q in enumerate((kind.get("customers") or [])[:4]):
        d, gully = depth(*q), c["e"][i] + c["walk"][i]
        if d < c["e"][i] + 0.1 or c["drain"][i] in (1, 3) and gully - 0.1 < d < gully + c["dw"][i] + 0.1:
            bits |= 16 << k
        elif raised(c, i, d) != up:
            bits |= 1 << k
    if (s := kind.get("seller")) and raised(c, i, depth(s["at"][0], s["at"][2])) != up:
        bits |= 256
    return bits


def parked():
    """the cars the traffic stage parked beside the roads: x, y, heading (radians clockwise from north). Its layout is at
    the top of traffic.py"""
    f = DATA / "traffic.bin"
    if not f.exists():
        return np.zeros((0, 3))
    b = f.read_bytes()
    b = gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b
    assert b[:4] == b"ATRF"
    nodes, edges, points, deck, appr, cross, spots, birds, cars, *_ = np.frombuffer(b, "<u4", 11, 8)
    at = 60 + 8 * int(nodes)
    e = np.frombuffer(b, np.uint8, 32 * int(edges), at).reshape(-1, 32)
    n, on = e[:, 12:14].copy().view("<u2")[:, 0].astype(int), e[:, 15] & 4 != 0
    z = int(n[on].sum())
    at += 32 * int(edges) + 8 * int(edges) + 4 * int(points - edges) + 2 * (z + (z & 1)) + 12 * int(appr) + 8 * int(cross) + 12 * int(spots) + 12 * int(birds)
    r = np.frombuffer(b, np.dtype([("x", "<i4"), ("y", "<i4"), ("h", "u1"), ("z", "u1"), ("p", "<u2")]), int(cars), at)
    out = np.stack([r["x"] / 10, r["y"] / 10, r["h"] * (2 * math.pi / 256)], 1)
    assert not r["z"].any() and (out[:, 0] > DETAIL[0]).all() and (out[:, 0] < DETAIL[2]).all() and (out[:, 1] > DETAIL[1]).all() and (out[:, 1] < DETAIL[3]).all(), "traffic.bin's layout changed"
    return out


class Near:
    """the 32 m cells round the slots in play: what stands in none of them is not looked at"""
    M = 32.0

    def __init__(self, at):
        nx, ny = int((DETAIL[2] - DETAIL[0]) / self.M) + 3, int((DETAIL[3] - DETAIL[1]) / self.M) + 3
        self.on = np.zeros((nx, ny), bool)
        i, j = self.cell(at[:, 0], at[:, 1])
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                self.on[np.clip(i + a, 0, nx - 1), np.clip(j + b, 0, ny - 1)] = True

    def cell(self, x, y):
        n = self.on.shape
        return (np.clip(((x - DETAIL[0]) / self.M).astype(int) + 1, 0, n[0] - 1), np.clip(((y - DETAIL[1]) / self.M).astype(int) + 1, 0, n[1] - 1))

    def __call__(self, g):
        """which shapes may touch a slot's stand"""
        if not len(g):
            return np.zeros(0, bool)
        b = np.nan_to_num(shapely.bounds(g), nan=-1e9, posinf=1e9, neginf=-1e9)
        wide = (b[:, 2] - b[:, 0] > self.M) | (b[:, 3] - b[:, 1] > self.M)
        return wide & (b[:, 0] > -1e8) | self.on[self.cell((b[:, 0] + b[:, 2]) / 2, (b[:, 1] + b[:, 3]) / 2)]


def solid(roads, walls, blds, osm, ways, near):
    """everything no stand may touch near the slots in play, as one list of shapes, and what each is"""
    parts, what = [], []

    def add(name, g):
        g = np.asarray(g, object)
        g = g[~shapely.is_empty(g)]
        g = g[near(g)]
        parts.append(g)
        what.append(np.full(len(g), name, object))
    add("road", shapely.buffer(roads["surfaces"], 0.25, quad_segs=1))
    add("rail", shapely.buffer(roads["rails"], 3.2, quad_segs=1))
    kinds = np.array([k[0] for k in roads["drains_k"]])
    wide = np.array([k[1] for k in roads["drains_k"]])
    o = (kinds != 2) & near(roads["drains"])
    add("drain", shapely.buffer(roads["drains"][o], wide[o] / 2 + 0.04, quad_segs=1, cap_style="flat"))
    add("plank", shapely.buffer(roads["crossings"][near(roads["crossings"])], 0.6, quad_segs=1))
    add("deck", roads["decks"])
    add("building", blds["poly"])
    add("wall", shapely.buffer(walls["line"][near(walls["line"])], 0.14, quad_segs=1))
    # (the houses' water tanks on their stands in the yards, where yards.py stood them)
    tanks = [xy for f in sorted(PACKS.glob("y_*.bin")) for pi, pj in [map(int, f.stem.split("_")[1:])] if (B := read_buildings(pi, pj)) for xy in read_tanks(pi, pj, B).values()]
    add("tank", shapely.buffer(shapely.points(np.array(tanks).reshape(-1, 2)), 1.75, quad_segs=2))
    g = walls["gates"]
    g = g[near(shapely.points(g[:, :2]))]
    gp = shapely.points(g[:, :2])
    add("gate", shapely.buffer(gp, g[:, 3] / 2 + 0.9, quad_segs=3))
    # (the way from a gate to its road stays open)
    lines = np.array([shapely.LineString(w["p"]) for w in ways], object)
    tree = shapely.STRtree(lines)
    (gi, li), gd = tree.query_nearest(gp, max_distance=16.0, return_distance=True, all_matches=False)
    far = gd > 0.5
    gi, li = gi[far], li[far]
    foot = shapely.line_interpolate_point(lines[li], shapely.line_locate_point(lines[li], gp[gi]))
    a, b = shapely.get_coordinates(gp[gi]), shapely.get_coordinates(foot)
    add("driveway", shapely.buffer(shapely.linestrings(np.stack([a, b], 1)), g[gi, 3] / 2 + 0.2, quad_segs=1, cap_style="flat"))
    f = roads["furniture"]
    f = f[(f[:, 0] >= 0) & ~np.isin(f[:, 0], (14, 15, 16, 17, 33))]
    add("post", shapely.buffer(shapely.points(f[:, 1:3]), np.where(f[:, 0] == 11, 2.3, np.where(np.isin(f[:, 0], (12, 13)), 0.7, 0.32)), quad_segs=2))
    # (the fuel stations as the game builds them, src/fuel: the canopy and the way round it, the totem, the signs)
    fuel = [json.loads(q) for q in re.findall(r"^\s*(\{.*\}),?$", (ROOT / "src/fuel/stations.gen.ts").read_text(), re.M)]
    h = np.radians([q["h"] for q in fuel])
    t = np.stack([np.sin(h), np.cos(h)], 1)
    add("fuel", rects(np.array([(q["x"], q["y"]) for q in fuel]), t, np.stack([-t[:, 1], t[:, 0]], 1), np.array([q["L"] + 9 for q in fuel]), np.array([q["D"] + 11 for q in fuel])))
    add("fuel", shapely.buffer(shapely.points([p[:2] for q in fuel for p in [q.get("t"), *q.get("e", [])] if p]), 2.5, quad_segs=2))
    # (the parked cars, laid by the traffic stage beside the roads: 4.8 x 2 m each, some longer: room left for a door
    # beside them and for the sacks and the canopy that reach past a stand's table)
    cars = parked()
    if len(cars):
        t = np.stack([np.sin(cars[:, 2]), np.cos(cars[:, 2])], 1)
        add("parked", rects(cars[:, :2], t, np.stack([-t[:, 1], t[:, 0]], 1), 6.4, 3.6))
    cross = np.array([xy for t, xy in zip(osm["pt_tags"], osm["pt"]) if t.get("highway") == "crossing"]).reshape(-1, 2)
    add("crossing", shapely.buffer(shapely.points(cross), 7.0, quad_segs=2))
    # what Kobina placed by hand
    w = json.loads((ROOT / "public/edits/world.json").read_text())
    hand = []
    for a in w.get("assets") or []:
        hand.append(shapely.Point(a["x"], a["y"]).buffer(3.5 if "telecom" in a["asset"] else 1.6))
    for b in (w.get("boards") or {}).values():
        if "x" in b:
            hand.append(shapely.Point(b["x"], b["y"]).buffer(1.2))
    for b in w.get("waterFeatures") or []:
        if "x" in b:
            hand.append(shapely.Point(b["x"], b["y"]).buffer(max(b.get("poolW", 2), b.get("poolD", 2), 2 * b.get("radius", 1)) / 2 + 1))
    for b in (w.get("hedges") or []) + (w.get("drains") or []):
        if len(b.get("pts", [])) > 1:
            hand.append(shapely.LineString(b["pts"]).buffer(b.get("w", 1.2) / 2 + 0.2))
    for b in w.get("vegAreas") or []:
        if len(b.get("ring", [])) > 2:
            hand.append(shapely.make_valid(shapely.Polygon(b["ring"])))
    for k in ("bins",):
        for key, b in (w.get(k) or {}).items():
            if "x" in b:
                hand.append(shapely.Point(b["x"], b["y"]).buffer(1.2))
    add("placed", hand)
    water = [shapely.make_valid(shapely.Polygon(b["ring"])) for b in json.loads((DATA / "water.json").read_text())["bodies"] if len(b.get("ring", [])) > 2]
    add("water", shapely.buffer(np.array(water, object), 1.0, quad_segs=1))
    return np.concatenate(parts), np.concatenate(what)


def rects(mid, t, n, w, d):
    a, b = t * np.reshape(np.asarray(w) / 2, (-1, 1)), n * np.reshape(np.asarray(d) / 2, (-1, 1))
    ring = np.stack([mid - a - b, mid + a - b, mid + a + b, mid - a + b, mid - a - b], 1)
    return shapely.polygons(ring)


def fits(c, tree, size, where, shuts, posts):
    """per slot the middle's distance from the road's line where a stand of a size has room, NaN where none has (or where
    nothing of that size is wanted); and at which of the three depths. `shuts`: the walls and buildings, none of which may stand
    between it and its street; `posts`: the poles and signs, none of them before a kiosk's opening or
    where a stand's seller stands"""
    w, d = SIZE[size]
    best, how = np.full(len(c["s"]), np.nan), np.zeros(len(c["s"]), np.uint8)
    if size not in (S, W):
        where = where & (c["s"].astype(int) % 2 == 0)
    for k, off in enumerate(offsets(c, size)):
        i = np.flatnonzero(np.isnan(best) & np.isfinite(off) & where)
        if not len(i):
            continue
        r = rects(c["at"][i] + c["n"][i] * off[i][:, None], c["t"][i], c["n"][i], w, d)
        bad = np.zeros(len(i), bool)
        bad[np.unique(tree.query(r, predicate="intersects")[0])] = True
        front = off[i] - d / 2
        # (its way to the street: a strip 1.6 m wide from the road's edge to its front)
        e = np.minimum(c["e"][i], front - 0.05)
        lane = rects(c["at"][i] + c["n"][i] * ((front + e) / 2)[:, None], c["t"][i], c["n"][i], 1.6, front - e)
        bad[np.unique(shuts.query(lane, predicate="intersects")[0])] = True
        if size in (K, C):
            face = rects(c["at"][i] + c["n"][i] * (front - 0.7)[:, None], c["t"][i], c["n"][i], w - 0.4, 1.4)
            bad[np.unique(posts.query(face, predicate="intersects")[0])] = True
        else:
            # (its seller stands behind it: no pole within half a metre of its back)
            back = rects(c["at"][i] + c["n"][i] * (off[i] + d / 2 + 0.25)[:, None], c["t"][i], c["n"][i], w - 0.4, 0.5)
            bad[np.unique(posts.query(back, predicate="intersects")[0])] = True
        best[i[~bad]] = off[i[~bad]]
        how[i[~bad]] = k
    return best, how


def bays(c):
    """one anchor's slots on one side of one way: its number per slot, and per bay its middle slot"""
    key = (c["way"].astype(np.int64) * 2 + (c["side"] > 0)) * 100000 + c["near"]
    _, bay = np.unique(key, return_inverse=True)
    bay = bay.ravel()
    order = np.argsort(bay, kind="stable")
    first = np.flatnonzero(np.r_[True, np.diff(bay[order]) > 0])
    n = np.diff(np.r_[first, len(bay)])
    return bay, order[first + n // 2]


def area_of(at, blds, mid, zones):
    """what kind of place a point is in: the seven buildings nearest it vote; then the markets, stations and the rich districts"""
    _, j = mid.query(at, k=7, distance_upper_bound=70.0, workers=4)
    ctx = np.r_[blds["ctx"], SPARSE][np.minimum(j, mid.n)]
    area = np.stack([(ctx == k).sum(1) for k in range(6)], 1).argmax(1)
    N = json.loads((DATA / "names.json").read_text())
    rich = np.array([(p[2], p[3]) for p in N["pts"] if N["cats"][p[1]] in ("district", "estate", "locality") and RICH_NAMES.search(p[0])]).reshape(-1, 2)
    if len(rich):
        near = cKDTree(rich).query(at, distance_upper_bound=1000.0)[0] < np.inf
        area[near & np.isin(area, (PLANNED, ESTATE, SPARSE))] = RICH
    p = shapely.points(at)
    for name, k in (("station", STATION), ("market", MARKET)):
        if zones[name]:
            area[np.unique(shapely.STRtree(p).query(np.array(zones[name], object), predicate="intersects")[1])] = k
    return area


def wanted(c, bay, area, pts):
    """how many stands, kiosks and MoCa each bay gets: its area's density along its length, spread half to one and a half
    about that, the fraction left to chance"""
    near = np.clip(1.15 - c["dist"] / 50.0, 0.25, 1.0)
    pull = np.array([PULL[p[2]] for p in pts])[c["near"]]
    lut = np.zeros(21)
    for k, v in CLASS.items():
        lut[k] = v
    cls, ar = c["cls"], area[bay]
    inside = np.isin(ar, (MARKET, STATION))
    by_class = np.where(inside, np.maximum(lut[cls], 0.7), np.where((ar == INFORMAL) & (cls == 11), 0.28, lut[cls]))
    rate = near * pull * by_class / 200.0
    metres = np.bincount(bay, rate, minlength=len(area))
    dens = np.array([DENSITY[k] for k in range(9)])[area]
    u = np.array([[rnd(b, k) for k in (1, 2, 3, 4)] for b in range(len(area))])
    return np.floor(dens * metres[:, None] * (0.5 + u[:, :1]) + u[:, 1:]).astype(int)


def by_shops(c, blds, mid):
    """the slots with a shop front beside them"""
    d, j = mid.query(c["at"] + c["n"] * (c["e"] + 6)[:, None], k=5, distance_upper_bound=16.0, workers=4)
    return ((np.r_[blds["fl"], 0][np.minimum(j, mid.n)] & 1) > 0).any(1)


def slope(at):
    z = np.load(CACHE / "stage" / "terrain.npz")
    g, res = z["dtm"], float(z["detail_res"])
    h = lambda x, y: map_coordinates(g, [(DETAIL[3] - y) / res - 0.5, (x - DETAIL[0]) / res - 0.5], order=1, mode="nearest")
    e = 12.0
    return np.hypot(h(at[:, 0] + e, at[:, 1]) - h(at[:, 0] - e, at[:, 1]), h(at[:, 0], at[:, 1] + e) - h(at[:, 0], at[:, 1] - e)) / (2 * e)


class Taken:
    """what has been stood so far: circles in 8 m cells; and by kind, for the distance one keeps from its own"""

    def __init__(self):
        self.cells = defaultdict(list)
        self.kinds = defaultdict(lambda: defaultdict(list))

    def free(self, x, y, r, me, hard):
        cx, cy = int(x // 8), int(y // 8)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for a, b, q, bay, h in self.cells.get((cx + i, cy + j), ()):
                    # (beside its neighbour in one row the gap between them was measured along the road)
                    if bay != me and (a - x) ** 2 + (b - y) ** 2 < (q + r + (0.6 if hard or h else 0)) ** 2:
                        return False
        return True

    def lonely(self, kind, x, y, d):
        if d <= 0:
            return True
        cx, cy = int(x // d), int(y // d)
        cells = self.kinds[kind]
        return all((a - x) ** 2 + (b - y) ** 2 >= d * d for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in cells.get((cx + i, cy + j), ()))

    def add(self, kind, x, y, r, me, d, hard):
        self.cells[(int(x // 8), int(y // 8))].append((x, y, r, me, hard))
        if d > 0:
            self.kinds[kind][(int(x // d), int(y // d))].append((x, y))


def pick(weights, u):
    u *= sum(weights.values())
    for k, w in weights.items():
        u -= w
        if u <= 0:
            return k
    return next(iter(weights))


def stand(c, fit, how, pts, bay, area, want_, shop, recipes, kinds):
    """each anchor's stretch of each side filled, from the anchor outwards: [(kind, recipe, x, y, heading, area, seed)]"""
    order = np.lexsort((c["dist"], bay))
    groups = np.split(order, np.flatnonzero(np.diff(bay[order])) + 1)
    rank = {"market": 0, "station": 1, "stop": 2, "mall": 3, "school": 4, "junction": 5, "beach": 5, "fuel": 6, "worship": 7, "bar": 8, "shops": 9}
    groups.sort(key=lambda g: (rank[pts[c["near"][g[0]]][2]], int(c["near"][g[0]])))
    taken, out, short = Taken(), [], Counter()
    for gi, g in enumerate(groups):
        seed = int(c["near"][g[0]]) * 8 + int(c["side"][g[0]]) + int(c["way"][g[0]]) * 131
        a = pts[c["near"][g[0]]][2]
        ar, want = int(area[bay[g[0]]]), want_[bay[g[0]]]
        tables = dict(TABLES[ar])
        for k, v in OWN[a].items():
            tables[k] = tables.get(k, 0) + v
        plan = []
        theme, left, roof = None, 0, None
        for q in range(want[0]):
            # like beside like: in a market a run of five to fifteen of one kind; elsewhere each to its own, no two alike in turn
            if ar == MARKET:
                if left <= 0:
                    theme, left = pick(tables, rnd(seed, 50 + q)), 5 + int(10 * rnd(seed, 90 + q))
                    roof = "shed" if theme in ROOFED and rnd(seed, 310 + q) < 0.45 else None
                plan.append((theme, roof))
                left -= 1
            else:
                k = pick(tables, rnd(seed, 50 + q))
                if plan and plan[-1][0] == k and len(tables) > 1:
                    k = pick({x: v for x, v in tables.items() if x != k}, rnd(seed, 130 + q))
                plan.append((k, "tarp" if k in ROOFED and ar in (INFORMAL, STATION) and rnd(seed, 310 + q) < 0.18 else None))
        for q in range(want[2]):
            plan.insert(int(rnd(seed, 170 + q) * (len(plan) + 1)), ("moca" if rnd(seed, 180 + q) < (0.75 if ar in (MARKET, STATION, INFORMAL) else 0.45) else "mocabooth", None))
        plan += [(pick(BOOTHS[ar], rnd(seed, 210 + q)), None) for q in range(want[1])]
        spans = []
        for q, (kind, roof) in enumerate(plan):
            if not recipes[kind]:
                short[kind] += 1
                continue
            _, size, apart, turn = KIND[kind]
            apart = apart * (0.5 if ar in (STATION, MARKET) and kind in ("moca", "mocabooth", "roast") else 1)
            own = "moca" if kind == "mocabooth" else kind
            if roof and (rec_bare := recipes[kind + "-bare"]):
                size, turn = W, 0
            else:
                roof = None
            w, d = SIZE[size] if not roof else (3.0, 2.6) if roof == "shed" else (3.4, 2.7)
            gap = 0.0 if roof == "shed" else 0.15 if ar == MARKET and size in (S, W) else 0.3 + 0.7 * rnd(seed, 250 + q)
            for i in g:
                if not np.isfinite(fit[size][i]):
                    continue
                # (a juice bar stands by a shop it draws its current from, or where the anchor has some)
                if kind == "juice" and not shop[i] and a not in ("station", "mall", "fuel", "bar", "beach"):
                    continue
                s = c["s"][i]
                # (a kiosk's hatch and door swing out beside it: 0.7 m to whatever stands next)
                # (and an umbrella's canopy clear of a shed's posts and a sheet's poles: 0.6 m; sheds side by side in a run)
                if any(abs(s - b) < (w + bw) / 2 + (max(gap, 0.7) if size in (K, C) or boxy else max(gap, 0.6) if roof != rf else gap) for b, bw, boxy, rf in spans):
                    continue
                x, y = c["at"][i] + c["n"][i] * fit[size][i]
                r = max(w, d) / 2
                if not taken.free(x, y, r * 0.95, gi, bool(roof) or size in (K, C)) or not taken.lonely(own, x, y, apart):
                    continue
                nx, ny = c["n"][i]
                sid = int(x * 8) * 73856093 ^ int(y * 8) * 19349663
                head = math.atan2(-nx, -ny) + math.radians(turn) * (2 * rnd(sid, 3) - 1)
                r_ = rec_bare if roof else recipes[kind]
                # (one kind's row in a market is one good or two: its recipe changes every few stands)
                rec = r_[int(rnd(seed if ar == MARKET else sid, 7 + (q // 4 if ar == MARKET else 0)) * len(r_))]
                # (its right hand, seen from behind it: its front looks along its heading)
                ox = x - math.cos(head) * MIDDLE[rec]
                oy = y + math.sin(head) * MIDDLE[rec]
                # (a footway with a kerb stands 13 cm over the ground)
                up = raised(c, i, fit[size][i])
                out.append((kind, rec, ox, oy, head, ar, sid, up, feet_of(c, i, kinds[rec], ox, oy, head, up)))
                # (its roof, over the same room: a shed's posts and zinc, side by side in a run; or a plastic sheet on poles)
                if roof:
                    out.append((roof, recipes[roof][0], x, y, head, ar, sid ^ 0x5bd1, up, 0))
                spans.append((s, w, size in (K, C), roof))
                taken.add(own, x, y, r * 0.95, gi, apart, bool(roof) or size in (K, C))
                break
            else:
                short[kind + " (no room)"] += 1
    return out, short


# a recipe -> how far to its right the middle of what is solid of it lies: that stands in the middle of its room
MIDDLE = {}


def recipes_by_kind():
    kinds = json.loads((ROOT / "src/render/tradeKinds.json").read_text())["kinds"]
    out = {}
    for k, (pat, size, *_rest) in KIND.items():
        ids = [i for i, r in enumerate(kinds) if not r.get("hidden") and not r.get("gone") and re.search(pat, r["id"])]
        if k == "moca":
            ids = [i for i in ids if not re.search(KIND["mocabooth"][0], kinds[i]["id"])]
        out[k] = ids
        if k in ROOFED:
            out[k + "-bare"] = [i for i, r in enumerate(kinds) if not r.get("gone") and r["id"].endswith("-bare") and re.search(pat, r["id"])]
        for i in ids + out.get(k + "-bare", []):
            b = kinds[i].get("solid") or [[0] * 6]
            x0, x1 = min(q[0] - q[3] / 2 for q in b), max(q[0] + q[3] / 2 for q in b)
            MIDDLE[i] = (x0 + x1) / 2
            if x1 - x0 > SIZE[size][0] + 0.15 or max(abs(q[2]) + q[5] / 2 for q in b) > SIZE[size][1] / 2 + 0.25:
                print(f"  {kinds[i]['id']}: solid {x1 - x0:.2f} m along, more than the room kept for it, {SIZE[size]}")
    out["shed"] = [i for i, r in enumerate(kinds) if r["id"] == "market-shed"]
    out["tarp"] = [i for i, r in enumerate(kinds) if r["id"] == "tarpaulin"]
    return out, kinds


def pack(out, stations):
    n = len(out)
    x, y = np.array([o[2] for o in out]), np.array([o[3] for o in out])
    cx, cy = np.floor(x / CELL).astype(int), np.floor(y / CELL).astype(int)
    order = np.lexsort((x, cx, cy))
    cell = np.stack([cx, cy], 1)[order]
    first = np.flatnonzero(np.r_[True, (np.diff(cell, axis=0) != 0).any(1)]) if n else np.zeros(0, int)
    head = np.zeros(len(first), np.dtype([("x", "<i2"), ("y", "<i2"), ("first", "<u4")]))
    head["x"], head["y"], head["first"] = cell[first, 0], cell[first, 1], first
    q = lambda v, c: np.minimum(np.round((v - c * CELL) * 128), 65535).astype("<u2")[order].tobytes()
    u8 = lambda v: np.array(v, np.uint8)[order].tobytes()
    stock = [int(round((0.5 + 0.5 * rnd(o[6], 21)) * 15)) for o in out]
    age = [int(round(min(1, max(0, AGE[o[5]] + 0.4 * (rnd(o[6], 22) - 0.5))) * 15)) for o in out]
    return b"TRD2" + np.array([n, len(first)], "<u4").tobytes() + head.tobytes() + q(x, cx) + q(y, cy) + u8([o[1] | (128 if o[7] else 0) for o in out]) \
        + u8([int(round(o[4] / (2 * math.pi) * 256)) % 256 for o in out]) + u8([s | a << 4 for s, a in zip(stock, age)]) + np.array([o[8] for o in out], "<u2")[order].tobytes() \
        + np.array([len(stations)], "<u4").tobytes() + np.array(stations, "<f4").tobytes()


def plan_picture(dst, x0, y0, r, out, shapes, what, tree, pts, c, fit):
    from PIL import Image, ImageDraw
    px = 1400
    k = px / (2 * r)
    im = Image.new("RGB", (px, px), "#e9e2d4")
    dr = ImageDraw.Draw(im)
    xy = lambda a: [((x - x0 + r) * k, (y0 + r - y) * k) for x, y in a]
    col = {"road": "#8f8f93", "building": "#c9a98a", "wall": "#6e5a48", "drain": "#3a6ea5", "gate": "#f2c14e", "driveway": "#f7dd97", "post": "#222222", "plank": "#b5d3ee",
           "rail": "#553333", "crossing": "#dddddd", "parked": "#d98cb3", "fuel": "#f2b8a0", "placed": "#cc44cc", "water": "#7fb7e6", "tank": "#333366", "deck": "#777777"}
    hit = tree.query(shapely.box(x0 - r, y0 - r, x0 + r, y0 + r), predicate="intersects")
    for i in sorted(hit, key=lambda i: list(col).index(what[i])):
        for g in getattr(shapes[i], "geoms", [shapes[i]]):
            if g.geom_type == "Polygon":
                dr.polygon(xy(g.exterior.coords), fill=col[what[i]])
    for x, y, a in pts:
        if abs(x - x0) < r and abs(y - y0) < r:
            (u, v), = xy([(x, y)])
            dr.ellipse((u - 9, v - 9, u + 9, v + 9), outline="#d00000", width=3)
            dr.text((u + 11, v - 6), a, fill="#d00000")
    tone = {"roast": "#e07b00", "popcorn": "#ff4fa0", "juice": "#ff9a3c", "ice": "#00a7c7", "fruit": "#2ea043", "veg": "#8bc34a", "fish": "#7a5cff", "wear": "#c2185b", "bend": "#e91e63", "coconut": "#1b5e20",
            "moca": "#0d5557", "mocabooth": "#0d5557", "food": "#b71c1c", "kiosk": "#1a237e", "container": "#4a148c"}
    for kind, rec, x, y, h, ar, *_ in out:
        if abs(x - x0) < r and abs(y - y0) < r:
            w, d = SIZE[W] if kind in ("shed", "tarp") else SIZE[KIND[kind][1]]
            f, s = np.array([math.sin(h), math.cos(h)]), np.array([math.cos(h), -math.sin(h)])
            m = np.array([x, y])
            dr.polygon(xy([m + s * a * w / 2 + f * b * d / 2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), fill=tone.get(kind, "#c9b27a"), outline="#000000")
            dr.line(xy([m, m + f * (d / 2 + 0.8)]), fill="#000000", width=2)
            (u, v), = xy([(x, y)])
            dr.text((u + 8, v + 4), kind, fill="#000000")
    im.save(dst)
    print(f"  {dst}")


def main(args):
    roads, osm, blds, walls = load("roads"), load("osm"), load("buildings"), load("walls")
    said("what was taken out of the stages")
    ways = streets()
    pts, zones = anchors(ways, osm, roads["furniture"])
    said(f"{len(ways):,} stretches of street, {len(pts):,} anchors: {dict(Counter(p[2] for p in pts))}")
    c = slots(ways, pts)
    c["cls"] = np.array([w["cls"] for w in ways])[c["way"]]
    ok = slope(c["at"]) < math.tan(math.radians(8))
    c = {k: v[ok] for k, v in c.items()}
    said(f"{len(c['s']):,} slots ({(~ok).sum():,} too steep)")
    mid = cKDTree(shapely.get_coordinates(shapely.centroid(blds["poly"])))
    bay, middle = bays(c)
    area = area_of(c["at"][middle] + c["n"][middle] * (c["e"][middle] + 6)[:, None], blds, mid, zones)
    want = wanted(c, bay, area, pts)
    get = want.any(1)
    said(f"{len(area):,} bays, {get.sum():,} of them with something: " + ", ".join(f"{AREAS[k]} {n:,}" for k, n in enumerate(np.bincount(area[get], minlength=9)))
         + f"; wanted: stands {want[:, 0].sum():,}, kiosks {want[:, 1].sum():,}, MoCa {want[:, 2].sum():,}")
    keep = get[bay]
    c, bay = {k: v[keep] for k, v in c.items()}, bay[keep]
    shop = by_shops(c, blds, mid)
    said(f"{len(bay):,} slots to look at, {shop.sum():,} by a shop front")
    shapes, what = solid(roads, walls, blds, osm, ways, Near(c["at"]))
    del walls, blds, mid
    tree = shapely.STRtree(shapes)
    said(f"{len(shapes):,} solid things: {dict(Counter(what))}")
    tables, booths, moca = (want[bay, k] > 0 for k in range(3))
    asked = [tables | moca, booths | moca, booths, tables]
    shuts, posts = shapely.STRtree(shapes[np.isin(what, ("wall", "building"))]), shapely.STRtree(shapes[what == "post"])
    both = [fits(c, tree, k, asked[k], shuts, posts) for k in (S, K, C, W)]
    fit, how = [b[0] for b in both], [b[1] for b in both]
    said("room: " + ", ".join(f"{n} {np.isfinite(f[a]).mean():.0%}" for n, f, a in zip(("tables", "kiosks", "containers", "wide ones"), fit, asked)))
    recipes, kinds = recipes_by_kind()
    all_ = "--all" in args          # (every kind counted and drawn, made or not)
    if all_:
        recipes = {k: v or [0] for k, v in recipes.items()}
    out, short = stand(c, fit, how, pts, bay, area, want, shop, recipes, kinds)
    said(f"{len(out):,} stands: {dict(Counter(o[0] for o in out).most_common())}")
    print("  by area:", {AREAS[k]: v for k, v in sorted(Counter(o[5] for o in out).items())})
    print("  left out:", dict(short.most_common()))
    cells = Counter((int(o[2] // 100), int(o[3] // 100)) for o in out)
    print("  the fullest hectares:", [(f"{k[0] * 100 + 50},{k[1] * 100 + 50}", v) for k, v in cells.most_common(5)])
    # (the stations, where porters with sacks go too: a middle and a reach each)
    b = pack(out, [(p.x, p.y, min(90.0, math.sqrt(g.area / math.pi))) for g in zones["station"] for p in [g.centroid]])
    # (and the beaches' umbrellas and benches, laid by hand: beach.py)
    from .beach import splice
    b = splice(b)
    import gzip
    print(f"  stands.bin {len(b) / 1e3:.0f} KB, {len(gzip.compress(b, 9)) / 1e3:.0f} KB gzipped")
    if "--dry" not in args and not all_:
        (DATA / "stands.bin").write_bytes(b)
        print(f"  written: {DATA / 'stands.bin'}")
    if "--map" in args:
        dst = Path(args[args.index("--out") + 1] if "--out" in args else ".")
        dst.mkdir(parents=True, exist_ok=True)
        for k, m in enumerate(args[args.index("--map") + 1].split(";")):
            x, y, r = map(float, m.split(","))
            plan_picture(dst / f"plan{k}.png", x, y, r, out, shapes, what, tree, pts, c, fit)


if __name__ == "__main__":
    main(sys.argv[1:])
