"""Every railway track in the area, for the modelled track on High and Ultra (src/rail/track.ts; docs/research/railways
README D1, D3, D4): the lines as the roads stage draws them (railway=rail, light_rail and narrow_gauge, not in a tunnel,
within the area; yards and sidings too), chained through the nodes where only two ways meet, sampled every STEP metres,
with what the game needs to lay each one:

- its gauge (mm; OSM's, Cape gauge where absent: the same as roads.py gauge_m);
- the formation's height where the track is up on a bridge or a bank (the roads stage's records, as rail_routes.py
  reads them), else nothing (the game lays it on its ground);
- the kind of track along it, decided once here (README D3): 0 new (standard gauge: 60E1 welded, concrete sleepers),
  1 old and open (Cape gauge on its ballast: 80 lb rail with fishplates, steel and hardwood sleepers), 2 old and buried
  (built-up Accra, where the photos show the ballast under earth to the sleeper tops: many buildings close to the line);
- how polished the rails' heads are (a train runs on it: the new line, the Accra to Tema line) and the old line's mix
  of steel and hardwood sleepers and missing ones.

The lines are smoothed (a Gaussian of SMOOTH m along them, the ends kept where they are): OSM's lines are straight
between their nodes, and a rail bent at each node reads as a kink; the samples are kept to the centimetre (until
10 Dec 2026 to the decimetre, which drew the rails wavy: 5 cm of noise every 2 m).

Where the roads stage leaves the railway out (where a road's surface is laid instead; roads.py `railways, minus level
crossings`), the track is left out too: "x", the stretches along the line (m) with no ballast. A stretch a road on the
ground crosses is a level crossing (docs/research/railways README D5): the track is laid through it (not in "x") and the
crossing goes to its own file, CROSS_OUT, for the road worker's crossing table and the street's ground
(src/rail/crossings.ts): the track's line across it, the road's direction, and the site's finish and kind:

  {"version": 1, "crossings": [{"g": gauge mm, "x0", "y0" (m), "dx", "dy" (cm, every XING_STEP m along the track),
   "a", "b" (m along that line: the road's edges, its sidewalks too, where they meet the track's middle), "s" (m along
   the track's own line where this one starts), "line" (that line's index), "r": [east, north] (the road's direction),
   "fin" (0 paving blocks with check rails, 1 timber boards, 2 tar to the rails, broken, 3 earth), "kind" (0 open with a
   flagman, 1 barrier, 2 informal), "sink" (1: the track comes down to the road, which stays flat: the old lines in
   town, 02-level-crossings.md 2.1; 0: the road rises to the rails on a table: the new line, on its full ballast bank),
   "cls", "surf" (the road's), "node" (the OSM level crossing, 0 if unmapped), "way", "name"}]}. The line runs
   XING_EASE m further each way than the table reaches, for the track's descent to a sunk crossing.

Layout (JSON, about 20 kB gzipped): {"version": 2, "step": STEP, "lines": [{"g": gauge mm, "n": samples, "len": metres,
"x0", "y0" (m), "dx", "dy" (centimetres from the sample before), "up": [[first sample, [formation heights, cm]], ...],
"k": [[first sample, kind], ...] (runs), "x": [[from, to], ...] (m along), "band": 0..1, "steel": 0..1, "gone": 0..1,
"ends": [osm node, osm node]}]}, positions in local metres, x east and y north; sample i at i * len / (n - 1) along.
"""
from __future__ import annotations

import json
import pickle
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point
from shapely.ops import substring

from .frame import region_geom
from .rail_routes import lifted

STEP = 2.0
SMOOTH = 6.0             # the Gaussian's sigma along the line (m): an OSM node's corner rounded over about 20 m
DRAWN = 0.6              # a sample within this of the roads stage's railway (or up on its bridge or bank) is drawn
ROOT = Path(__file__).resolve().parents[2]
STAGE = ROOT / "pipeline/cache/stage"
OUT = ROOT / "public/data/v1/rail/track.json"
ROUTES = ROOT / "public/data/v1/rail/routes.json"

# buried (the old line where the city has grown over it: Circle, Kantamanto, the Dzorwulu crossing): a commercial or
# market area within BURY_LAND metres of the line; or at least BURY_N buildings' centres within BURY_R metres of it
# over BURY_WIN metres along (kiosks and shops against the rail), both spread BURY_SPREAD metres either way; or within
# BURY_LC metres of a level crossing. Runs shorter than BURY_MIN metres given back to their neighbours'. Checked
# against Street View at Circle (buried: commercial land 40 m off, the crossing), the Dzorwulu crossing (buried:
# commercial land, five buildings within 10 m) and between Dzorwulu and Airport Residential (open, steel sleepers: houses
# 12 m and more away, the crossing 30 m off): docs/research/railways/01-track.md 2.5 and 5. Building density alone did
# not tell them apart (all three have 25 to 33 % of the land within 30 m built on).
BURY_LAND, BURY_R, BURY_WIN, BURY_N, BURY_LC, BURY_SPREAD, BURY_MIN = 30.0, 12.0, 100.0, 3, 20.0, 30.0, 60.0
BURY_USES = {("landuse", "commercial"), ("landuse", "retail"), ("amenity", "marketplace"), ("shop", "mall")}

# level crossings (docs/research/railways/02-level-crossings.md, README D5)
CROSS_OUT = ROOT / "public/data/v1/rail/crossings.json"
XING_STEP = 1.0
#: the roads that make a crossing where they cross a line on the ground, by rank (the highest wins where two do)
XING_RANK = {"trunk": 9, "primary": 8, "trunk_link": 7, "primary_link": 7, "secondary": 6, "secondary_link": 5, "tertiary": 5,
             "tertiary_link": 4, "unclassified": 4, "residential": 3, "living_street": 3, "road": 3, "service": 2, "track": 1,
             "pedestrian": 1}
XING_EARTH = {"unpaved", "dirt", "ground", "sand", "earth", "gravel", "fine_gravel", "compacted", "grass", "mud", "laterite"}
#: Tema port's four crossings on the new line's service roads (L55 to L58): "the semi-automatic barrier arm system at all
#: four level crossings" of the 2012 harbour extension (02-level-crossings.md 1.2); Street View to confirm
XING_BARRIER = {3914659062, 1810235090, 1810235092, 3914656847, 3914659059}
#: the crossing table's reach either side of the track's middle (m; src/rail/crossings.ts: its panel and its ramps),
#: for the line kept past the road's edges where a skewed road meets it further along
XING_REACH = 6.6
#: how far along the track it comes down to a sunk crossing, past the table's reach (src/rail/crossings.ts dropAt)
XING_EASE = 20.0
XING_SIN_MIN = 0.3             # a road at a sharper angle (under 17.5 degrees) is taken as at this one
XING_SIDE = 6.0                # how far past the road's own stretch its sidewalks may carry the crossing (m)
#: the Cape-gauge crossings east of this (m) are on the Tema branch, which leaves the old line at the junction near Alajo
#: (E 480, N -900); west of it, the old line from Accra Central to Nsawam, Tema's trains on it as far as the junction
TEMA_BRANCH_X = 400.0


def gauge_mm(g) -> int:
    """OSM's gauge (the first of a dual gauge's "1067;1435") in millimetres; Cape gauge where absent or odd"""
    m = re.search(r"\d+(?:\.\d+)?", str(g).split(";")[0]) if g is not None else None
    mm = float(m.group()) if m else 1067.0
    return int(round(mm)) if 500.0 <= mm <= 2000.0 else 1067


def chains(ways: list) -> list:
    """ways joined end to end through the nodes where exactly two ways of one gauge meet: [(ids, xy, gauge, yard)]"""
    deg = defaultdict(int)
    for ids, _xy, g, _y in ways:
        deg[(ids[0], g)] += 1
        deg[(ids[-1], g)] += 1
    by_end = defaultdict(list)
    for k, (ids, _xy, g, _y) in enumerate(ways):
        by_end[(ids[0], g)].append(k)
        by_end[(ids[-1], g)].append(k)
    used = [False] * len(ways)
    out = []

    def extend(ids: list, xy: list, g: int, yard: bool, at_end: bool) -> None:
        while True:
            node = ids[-1] if at_end else ids[0]
            if node == (ids[0] if at_end else ids[-1]) or deg[(node, g)] != 2:
                return
            nxt = [k for k in by_end[(node, g)] if not used[k]]
            if not nxt:
                return
            k = nxt[0]
            used[k] = True
            wi, wxy, _g, wy = ways[k]
            if wi[0] != node:
                wi, wxy = wi[::-1], wxy[::-1]
            if at_end:
                ids += wi[1:]
                xy += wxy[1:]
            else:
                ids[:0] = wi[::-1][:-1]
                xy[:0] = wxy[::-1][:-1]

    for k, (ids, xy, g, yard) in enumerate(ways):
        if used[k]:
            continue
        used[k] = True
        ids, xy = list(ids), list(xy)
        extend(ids, xy, g, yard, True)
        extend(ids, xy, g, yard, False)
        out.append((ids, xy, g, yard))
    return out


def runs(v: np.ndarray, min_len: int) -> list:
    """a per-sample code as runs [[first, code]], runs shorter than `min_len` samples given to the run before"""
    out = []
    for i, c in enumerate(v.tolist()):
        if not out or out[-1][1] != c:
            out.append([i, int(c)])
    merged = []
    for k, (i, c) in enumerate(out):
        nxt = out[k + 1][0] if k + 1 < len(out) else len(v)
        if merged and nxt - i < min_len and merged[-1][1] != c:
            continue                                        # (too short: the run before carries on)
        if merged and merged[-1][1] == c:
            continue
        merged.append([i, c])
    return merged or [[0, int(v[0])]]


def smoothed(line: LineString) -> LineString:
    """the line through a Gaussian along it (SMOOTH m), its ends where they were: points every 0.5 m, padded at each
    end by the points reflected through the end (so a straight end stays straight and the end stays put)"""
    m = max(2, int(round(line.length / 0.5)) + 1)
    p = shapely.get_coordinates(shapely.line_interpolate_point(line, np.linspace(0.0, line.length, m)))
    k = min(int(3 * SMOOTH / 0.5), m - 1)
    if k < 2:
        return line
    pad = np.concatenate([2 * p[0] - p[k:0:-1], p, 2 * p[-1] - p[-2:-k - 2:-1]])
    t = np.arange(-k, k + 1) * 0.5
    w = np.exp(-0.5 * (t / SMOOTH) ** 2)
    w /= w.sum()
    q = np.stack([np.convolve(pad[:, a], w, "valid") for a in (0, 1)], axis=1)
    return LineString(q)


def hidden(line: LineString, drawn) -> list:
    """the stretches of `line` (m along) more than DRAWN from every line in `drawn` (an STRtree's geometries), found
    every 0.25 m: [[from, to], ...]"""
    m = max(2, int(round(line.length / 0.25)) + 1)
    s = np.linspace(0.0, line.length, m)
    pts = shapely.line_interpolate_point(line, s)
    near = np.zeros(m, bool)
    if drawn is not None:
        ip, _ig = drawn.query(pts, predicate="dwithin", distance=DRAWN)
        near[np.unique(ip)] = True
    out, i = [], 0
    while i < m:
        if near[i]:
            i += 1
            continue
        j = i
        while j < m and not near[j]:
            j += 1
        a = (s[i - 1] + s[i]) / 2 if i > 0 else 0.0
        b = (s[j - 1] + s[j]) / 2 if j < m else line.length
        out.append([round(float(a), 2), round(float(b), 2)])
        i = j
    return out


def _parts(g) -> list:
    return [g] if not hasattr(g, "geoms") else list(g.geoms)


def crossing(line: LineString, a: float, b: float, roads: list, road_tree, polys: list, poly_tree, lcs: list, lc_xy: np.ndarray):
    """The level crossing on the stretch [a, b] of `line` the roads stage left out, or None (no road on the ground
    crosses it: a road over it on a bridge, a yard's apron): the road crossing there (the highest class where two do), the
    track's extent under the road and its sidewalks, and the line kept past them for a skewed road's far corners."""
    L = line.length
    seg = substring(line, max(0.0, a - 1.0), min(L, b + 1.0))
    best = None
    for j in road_tree.query(seg):
        wid, t, rl = roads[j]
        x = seg.intersection(rl)
        for p in _parts(x):
            if p.geom_type != "Point":
                continue
            s = line.project(p)
            if not (a - 1.0 <= s <= b + 1.0):
                continue
            key = (XING_RANK.get(t.get("highway"), 0), -abs(s - (a + b) / 2))
            if best is None or key > best[0]:
                best = (key, wid, t, rl, p, s)
    if best is None:
        return None
    _k, wid, t, rl, p, s = best
    q = rl.project(p)
    r0, r1 = rl.interpolate(max(0.0, q - 1.5)), rl.interpolate(min(rl.length, q + 1.5))
    rx, ry = r1.x - r0.x, r1.y - r0.y
    rn = float(np.hypot(rx, ry)) or 1.0
    rx, ry = rx / rn, ry / rn
    t0, t1 = line.interpolate(max(0.0, s - 1.5)), line.interpolate(min(L, s + 1.5))
    tx, ty = t1.x - t0.x, t1.y - t0.y
    tn = float(np.hypot(tx, ty)) or 1.0
    tx, ty = tx / tn, ty / tn
    sin_a = max(XING_SIN_MIN, abs(rx * ty - ry * tx))
    # the road's drawn surface over the track where it crosses (the roads stage's surfaces, its sidewalks and shoulders
    # beside it, gaps under a metre between them closed), and the 0.5 m the roads stage keeps the railway clear of it: the
    # crossing's extent, which may be shorter than the stretch left out (a stretch beyond the roads' area, or along a
    # road) or reach past it (sidewalks). No surface drawn there: no crossing.
    wide = substring(line, max(0.0, s - 80.0), min(L, s + 80.0))
    near = [polys[k] for k in poly_tree.query(wide)] if poly_tree is not None else []
    if not near:
        return None
    spans = []
    for part in _parts(wide.intersection(shapely.union_all(near))):
        if part.geom_type != "LineString" or part.length < 0.05:
            continue
        c = shapely.get_coordinates(part)
        spans.append(sorted((line.project(Point(c[0])), line.project(Point(c[-1])))))
    spans.sort()
    own = next((k for k, (u0, u1) in enumerate(spans) if u0 - 0.6 <= s <= u1 + 0.6), None)
    if own is None:
        return None
    u0, u1 = spans[own]
    r0_, r1_ = u0, u1
    for k in range(own - 1, -1, -1):
        if spans[k][1] >= u0 - 1.0 and spans[k][0] >= r0_ - XING_SIDE:
            u0 = min(u0, spans[k][0])
    for k in range(own + 1, len(spans)):
        if spans[k][0] <= u1 + 1.0 and spans[k][1] <= r1_ + XING_SIDE:
            u1 = max(u1, spans[k][1])
    s0, s1 = u0 - 0.5, u1 + 0.5
    # the line from where the table's far corner may reach to the other's, every XING_STEP m
    reach = XING_REACH * float(np.sqrt(1.0 - sin_a * sin_a)) / sin_a + 2.0 + XING_EASE
    lo, hi = max(0.0, s0 - reach), min(L, s1 + reach)
    m = max(2, int(np.ceil((hi - lo) / XING_STEP)) + 1)
    pts = shapely.get_coordinates(shapely.line_interpolate_point(line, np.linspace(lo, hi, m)))
    cm = np.round(pts * 100).astype(np.int64)
    # the mapped level crossing (its tags: a barrier), if any within 8 m
    node, tags = 0, {}
    if len(lcs):
        d = np.hypot(lc_xy[:, 0] - p.x, lc_xy[:, 1] - p.y)
        k = int(np.argmin(d))
        if d[k] < 8.0:
            node, tags = lcs[k][0], lcs[k][1]
    return {"x0": float(cm[0, 0]) / 100, "y0": float(cm[0, 1]) / 100, "dx": np.diff(cm[:, 0]).tolist(), "dy": np.diff(cm[:, 1]).tolist(),
            "a": round(s0 - lo, 2), "b": round(s1 - lo, 2), "s": round(lo, 2), "r": [round(rx, 4), round(ry, 4)],
            "cls": t.get("highway"), "surf": t.get("surface"), "node": int(node), "way": int(wid), "name": t.get("name", ""),
            "tags": tags, "step": (hi - lo) / (m - 1)}


def route_at(xc: dict, rpts: list, rstep: float):
    """The trains' route over a crossing and where on it (routes.json's index, and metres along it as the trains
    count them: a sample every `rstep` m, src/rail/timetable.ts), or None where no train runs (the Nsawam line). The
    street simulation shuts the road there before each train (README D5)."""
    x = xc["x0"] + np.concatenate([[0.0], np.cumsum(xc["dx"]) / 100])
    y = xc["y0"] + np.concatenate([[0.0], np.cumsum(xc["dy"]) / 100])
    f = min(max((xc["a"] + xc["b"]) / 2 / xc["step"], 0.0), len(x) - 1.000001)
    i = int(f)
    c = np.array([x[i] + (x[i + 1] - x[i]) * (f - i), y[i] + (y[i + 1] - y[i]) * (f - i)])
    best = None
    for ri, p in enumerate(rpts):
        a, ab = p[:-1], np.diff(p, axis=0)
        t = np.clip(np.einsum("ij,ij->i", c - a, ab) / np.maximum(np.einsum("ij,ij->i", ab, ab), 1e-9), 0.0, 1.0)
        d = np.hypot(*(a + ab * t[:, None] - c).T)
        k = int(np.argmin(d))
        if d[k] < 3.0 and (best is None or d[k] < best[2]):
            best = (ri, round(float((k + t[k]) * rstep), 1), float(d[k]))
    return None if best is None else [best[0], best[1]]


def finish_and_kind(xc: dict, g: int, tema: bool) -> tuple:
    """A crossing's finish between the rails and its kind (README D5, from 02-level-crossings.md 2.2 and 1): earth where
    the road is not paved; else paving blocks with check rails on the Accra to Tema line and the new line (Ayawaso West,
    2023), timber boards on the Nsawam line (by Circle, 2020) but tar to the rails, broken along them, where a main road
    crosses it (Circle, 2026). Barriers at Tema port (XING_BARRIER) or where the map has one; a flagman on the old lines'
    tertiary roads and above; elsewhere none (informal)."""
    cls, surf = xc["cls"], xc["surf"]
    main = cls in ("trunk", "primary", "primary_link", "trunk_link", "secondary", "secondary_link")
    if surf in XING_EARTH or cls in ("track", "path"):
        fin = 3
    elif g >= 1400 or tema:
        fin = 0
    else:
        fin = 2 if main else 1
    bar = xc["tags"].get("crossing:barrier")
    if xc["node"] in XING_BARRIER or (bar not in (None, "no")):
        kind = 1
    elif g < 1400 and (main or cls in ("tertiary", "tertiary_link")):
        kind = 0
    else:
        kind = 2
    return fin, kind


def run() -> None:
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    with open(STAGE / "roads.pkl", "rb") as f:
        chunks = pickle.load(f)["chunks"]
    up = lifted(chunks)
    up_tree = shapely.STRtree([l for l, _ in up]) if up else None
    # what the roads stage draws of the railways: their lines less the level crossings, and the lines up on bridges
    drawn_l = [r[0] for tl in chunks.values() for r in tl.get("rails", [])] + [l for l, _ in up]
    drawn = shapely.STRtree(drawn_l) if drawn_l else None
    dom = region_geom(150.0)
    ways = []
    for kind, _wid, t, xy, ids in osm["lines"]:
        if kind == "railway" and t.get("railway") in ("rail", "light_rail", "narrow_gauge") and t.get("tunnel") in (None, "no") \
                and len(ids) >= 2 and LineString(xy).intersects(dom):
            ways.append(([int(n) for n in ids], [tuple(map(float, p)) for p in xy], gauge_mm(t.get("gauge")),
                         t.get("service") in ("yard", "siding", "spur", "crossover")))
    # buildings' centres, in a grid of BURY_R cells, for the density along the old line
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    bx = np.fromiter((b["cx"] for b in B), np.float64, len(B))
    by = np.fromiter((b["cy"] for b in B), np.float64, len(B))
    cell = defaultdict(list)
    for i, (cx, cy) in enumerate(zip((bx // BURY_R).astype(np.int64).tolist(), (by // BURY_R).astype(np.int64).tolist())):
        cell[(cx, cy)].append(i)
    # commercial and market land, and the level crossings
    land = [g for _k, t, g in osm["areas"] if any((k, t.get(k)) in BURY_USES for k in ("landuse", "amenity", "shop"))]
    land_tree = shapely.STRtree(land) if land else None
    lc = np.array([(x, y) for _id, t, x, y in osm["points"] if t.get("railway") in ("level_crossing", "crossing")] or [(1e9, 1e9)])
    # the level crossings: the roads on the ground near a line (not on a bridge, in a tunnel or on another level), the
    # roads stage's surfaces and sidewalks near one, the mapped crossings
    rail_near = shapely.union_all([LineString(xy) for _i, xy, _g, _y in ways]).buffer(40.0) if ways else None
    xroads = []
    for wid, t, xy, _ids in osm["roads"]:
        if t.get("highway") not in XING_RANK or t.get("bridge") not in (None, "no") or t.get("tunnel") not in (None, "no") \
                or str(t.get("layer", "0")) != "0" or len(xy) < 2:
            continue
        rl = LineString(xy)
        if rail_near is not None and rl.intersects(rail_near):
            xroads.append((wid, t, rl))
    road_tree = shapely.STRtree([r for _w, _t, r in xroads])
    xpolys = []
    for tl in chunks.values():
        for key in ("surfaces", "sidewalks", "shoulders"):
            for it in tl.get(key, ()):
                g0 = it[0] if isinstance(it, tuple) else it
                if getattr(g0, "geom_type", "") in ("Polygon", "MultiPolygon") and rail_near is not None and g0.intersects(rail_near):
                    xpolys.append(g0)
    poly_tree = shapely.STRtree(xpolys) if xpolys else None
    lcs = [(int(i), t) for i, t, _x, _y in osm["points"] if t.get("railway") == "level_crossing"]
    lc_xy = np.array([(x, y) for _i, t, x, y in osm["points"] if t.get("railway") == "level_crossing"] or [(1e9, 1e9)])
    xings = []
    # the trains' routes: where a train runs, the heads are polished
    routes = json.loads(ROUTES.read_text())["routes"] if ROUTES.exists() else []
    rlines = {}
    # (and each route's samples, for the crossings a train runs over: route_at)
    rpts = []
    rstep = json.loads(ROUTES.read_text())["step"] if ROUTES.exists() else 4.0
    for r in routes:
        x, y = r["x0"] * 10, r["y0"] * 10
        pts = [(x / 10, y / 10)]
        for a, b in zip(r["dx"], r["dy"]):
            x += a
            y += b
            pts.append((x / 10, y / 10))
        rlines[r["id"]] = LineString(pts).buffer(3.0)
        rpts.append(np.asarray(pts))

    lines, total, kinds_m = [], 0.0, [0.0, 0.0, 0.0]
    gaps_m = 0.0
    for ids, xy, g, yard in chains(ways):
        line = LineString(xy)
        if line.length < 4.0:
            continue
        line = smoothed(line)
        n = max(2, int(round(line.length / STEP)) + 1)
        s = np.linspace(0.0, line.length, n)
        pts = shapely.get_coordinates(shapely.line_interpolate_point(line, s))
        gaps = hidden(line, drawn)
        gaps_m += sum(b - a for a, b in gaps)
        # the formation where the track is up (within 1.5 m of a record), along it
        z = np.full(n, np.nan)
        if up_tree is not None:
            for i, (x, y) in enumerate(pts):
                p = Point(x, y)
                for j in up_tree.query(p.buffer(1.5)):
                    rl, rz = up[j]
                    if rl.distance(p) > 1.5:
                        continue
                    cs = np.asarray(rl.coords)
                    d = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(cs, axis=0).T))])
                    z[i] = float(np.interp(rl.project(p), d, rz))
                    break
        ups, i = [], 0
        while i < n:
            if np.isnan(z[i]):
                i += 1
                continue
            j = i
            while j < n and not np.isnan(z[j]):
                j += 1
            ups.append([i, [int(round(v * 100)) for v in z[i:j]]])
            i = j
        # the kind along it
        if g >= 1400:
            kind = np.zeros(n, np.int64)
        elif yard:
            kind = np.ones(n, np.int64)
        else:
            near = np.zeros(n, np.int64)
            seen = [set() for _ in range(n)]
            for i, (x, y) in enumerate(pts):
                cx, cy = int(x // BURY_R), int(y // BURY_R)
                for ax in (cx - 1, cx, cx + 1):
                    for ay in (cy - 1, cy, cy + 1):
                        for b in cell.get((ax, ay), ()):
                            if (bx[b] - x) ** 2 + (by[b] - y) ** 2 < BURY_R * BURY_R:
                                seen[i].add(b)
            # the distinct buildings within BURY_R of the line over the window around each sample
            h = max(1, int(BURY_WIN / STEP / 2))
            for i in range(n):
                near[i] = len(set().union(*seen[max(0, i - h):i + h + 1]))
            bury = near >= BURY_N
            if land_tree is not None:
                for i, (x, y) in enumerate(pts):
                    if not bury[i] and len(land_tree.query(Point(x, y), predicate="dwithin", distance=BURY_LAND)):
                        bury[i] = True
            sp = max(1, int(BURY_SPREAD / STEP))
            bury = np.convolve(bury.astype(np.int64), np.ones(2 * sp + 1, np.int64), "same") > 0
            dlc = np.min(np.hypot(pts[:, 0, None] - lc[None, :, 0], pts[:, 1, None] - lc[None, :, 1]), axis=1)
            bury |= dlc < BURY_LC
            kind = np.where(bury, 2, 1)
        krun = runs(kind, int(BURY_MIN / STEP))
        for a, (i0, c) in enumerate(krun):
            i1 = krun[a + 1][0] if a + 1 < len(krun) else n
            kinds_m[c] += (i1 - i0) * line.length / (n - 1)
        # the heads' polish and the old line's sleepers: by the share of the line a train runs on
        on = {rid: line.intersection(buf).length / line.length for rid, buf in rlines.items()}
        if g >= 1400:
            band, steel, gone = 1.0, 0.0, 0.0
        elif on.get("accra-tema", 0.0) > 0.5:
            band, steel, gone = 0.55, 0.8, 0.01       # the Tema branch, renewed (steel sleepers at Dzorwulu, c03)
        else:
            band, steel, gone = 0.12, 0.5, 0.06       # the Nsawam line and the sidings: mixed, some gone (2014, 2022 press)
        # the stretches a road on the ground crosses: level crossings, the track laid through them
        keep = []
        for a, b in gaps:
            xc = crossing(line, a, b, xroads, road_tree, xpolys, poly_tree, lcs, lc_xy)
            if xc is None:
                keep.append([a, b])
                continue
            # (what is left out of the stretch before and after the crossing stays left out)
            s0, s1 = xc["s"] + xc["a"], xc["s"] + xc["b"]
            if s0 - a > 0.3:
                keep.append([a, round(s0, 2)])
            if b - s1 > 0.3:
                keep.append([round(s1, 2), b])
            px = xc["x0"] + sum(xc["dx"][:int(xc["a"])]) / 100
            xc["fin"], xc["kind"] = finish_and_kind(xc, g, px > TEMA_BRANCH_X)
            # (in town the old lines' track is nearly level with the ground and the road runs flat over the rails; the new
            # line's stands on a full bank of ballast, and the road rises to it: README D5)
            xc["sink"] = 1 if g < 1400 else 0
            xc.update({"g": g, "line": len(lines), "s": round(xc["s"], 2)})
            xings.append(xc)
        gaps_m -= sum(b - a for a, b in gaps) - sum(b - a for a, b in keep)
        gaps = keep
        cm = np.round(pts * 100).astype(np.int64)
        lines.append({"g": g, "n": n, "len": round(float(line.length), 2), "x0": float(cm[0, 0]) / 100, "y0": float(cm[0, 1]) / 100,
                      "dx": np.diff(cm[:, 0]).tolist(), "dy": np.diff(cm[:, 1]).tolist(), "up": ups, "k": krun, "x": gaps,
                      "band": band, "steel": steel, "gone": gone, "ends": [ids[0], ids[-1]]})
        total += line.length
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"version": 2, "step": STEP, "lines": lines}, separators=(",", ":")))
    for xc in xings:
        xc["route"] = route_at(xc, rpts, rstep)
        xc["tags"] = {k: v for k, v in xc["tags"].items() if k.startswith("crossing") or k in ("supervised", "railway")}
        xc["step"] = round(xc["step"], 5)
    CROSS_OUT.write_text(json.dumps({"version": 1, "crossings": xings}, separators=(",", ":")))
    fins, kinds = np.bincount([x["fin"] for x in xings], minlength=4), np.bincount([x["kind"] for x in xings], minlength=3)
    print(f"rail crossings: {len(xings)} (blocks {fins[0]}, timber {fins[1]}, tar {fins[2]}, earth {fins[3]}; flagman {kinds[0]}, "
          f"barrier {kinds[1]}, informal {kinds[2]}; {sum(1 for x in xings if x['node'])} on a mapped crossing); "
          f"{CROSS_OUT.relative_to(ROOT)} {CROSS_OUT.stat().st_size / 1024:.0f} kB", file=sys.stderr)
    print(f"rail track: {len(lines)} lines from {len(ways)} ways, {total / 1000:.1f} km (new {kinds_m[0] / 1000:.1f}, "
          f"old open {kinds_m[1] / 1000:.1f}, old buried {kinds_m[2] / 1000:.1f}); {gaps_m / 1000:.2f} km left out (crossings, not drawn); {OUT.relative_to(ROOT)} "
          f"{OUT.stat().st_size / 1024:.0f} kB", file=sys.stderr)


if __name__ == "__main__":
    run()
