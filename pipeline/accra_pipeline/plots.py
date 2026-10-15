"""Stage 5b (M5): compound plots, walls and gates -> cache/stage/walls.pkl

Compound walls are the first thing that makes a residential street read as Accra from the air and at eye level. OSM maps
only 544 wall and fence lines in the detail area (71.6 km), so most walls are generated:

1. Which buildings get a wall: types and district profiles in SPEC (probability by profile), decided by hash(key).
   Walled buildings under 2.2 m apart share a compound, and a small unwalled building within 4 m of one stands inside it.
2. The land is divided among the buildings: a compound's cell is everything nearer to its footprints than to any other
   building (a Voronoi diagram of points along every footprint). Cells tile the ground, so plots never overlap and a
   wall never crosses a building or another wall.
3. A plot is a rectangle in the main building's own axes, inside its cell: side and back yards by type, less where the
   cell ends nearer; the front reaches the nearest street. From it goes everything a wall must not stand on (road
   surfaces, sidewalks, shoulders, roadside drains, bridges, cuttings, water, rivers and storm drains, railway, airport
   pavement: `barriers`), each with SETBACK to spare, and land cut off beyond a road is dropped. Two plots that face
   each other less than STRIP apart share one wall: the edge of the one with the lower key.
4. The walls are the plot boundary, minus the stretches along building facades, minus the side a neighbour with a lower
   key walls, minus what an OSM-mapped wall covers (mapped walls win, and are themselves cut where they cross a road).
5. One gate per compound, on its wall nearest the street in front of the main building (mapped `barrier=gate` nodes are
   kept as they are).

Output per wall: polyline, material, height, and the owning building's type, district and wall colour index (so the
runtime paints it like the house). Everything is deterministic (hash of the building key). Check a run with
tools/walls/wallcheck.py (what stands in a road, a drain, a building or across another wall) and look at any place with
tools/walls/wallmap.py; `PLOTS_BBOX=x0,y0,x1,y1[;x0,y0,x1,y1...]` walls only the buildings in those boxes and writes walls_debug.pkl, and
`PLOTS_OUT=name.pkl` writes a whole run beside walls.pkl without replacing it.
"""
from __future__ import annotations

import math
import os
import pickle
import sys
import time
from collections import Counter, defaultdict
from multiprocessing import get_context

import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import Voronoi
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union

from .common import parse_length
from .fetch import CACHE
from .frame import DETAIL, PACK, in_detail
from .typology import CTX, TYP, hash_arr

STAGE = CACHE / "stage"

MAT = {"panel": 0, "render": 1, "block": 2, "sheet": 3, "hoarding": 4}
# type -> (probability of a wall by district profile [informal, commercial, planned, estate, industrial, sparse],
#          side margin m, back margin m, wall height m, material)
SPEC = {
    "compound": ((0.0, 0.0, 0.62, 0.90, 0.50, 0.50), 2.5, 3.0, 2.0, "render"),
    "bungalow": ((0.0, 0.0, 0.68, 0.92, 0.50, 0.55), 3.5, 4.5, 2.0, "render"),
    "villa": ((0.0, 0.0, 0.90, 0.96, 0.60, 0.80), 5.0, 6.0, 2.3, "panel"),
    "block": ((0.0, 0.0, 0.50, 0.80, 0.40, 0.40), 2.5, 3.0, 2.0, "render"),
    "unfinished": ((0.0, 0.0, 0.45, 0.60, 0.30, 0.40), 2.5, 3.0, 1.8, "block"),
    "school": ((0.2, 0.3, 0.85, 0.90, 0.50, 0.80), 12.0, 12.0, 2.2, "panel"),
    "hospital": ((0.2, 0.3, 0.85, 0.90, 0.50, 0.80), 14.0, 14.0, 2.2, "panel"),
    "civic": ((0.2, 0.3, 0.80, 0.90, 0.50, 0.80), 10.0, 10.0, 2.4, "panel"),
    "church": ((0.2, 0.2, 0.75, 0.85, 0.50, 0.70), 8.0, 8.0, 2.0, "render"),
    "mosque": ((0.2, 0.2, 0.75, 0.85, 0.50, 0.70), 8.0, 8.0, 2.2, "panel"),
    "hotel": ((0.2, 0.3, 0.80, 0.90, 0.50, 0.80), 8.0, 8.0, 2.2, "panel"),
    "warehouse": ((0.3, 0.3, 0.70, 0.80, 0.90, 0.60), 6.0, 8.0, 2.4, "sheet"),
    "construction": ((0.6, 0.6, 0.80, 0.80, 0.80, 0.80), 3.0, 3.0, 2.4, "hoarding"),
}
SPEC_BY_CODE = {TYP[k]: v for k, v in SPEC.items()}

MAX_STREET_DIST = 30.0       # a plot needs a street within this distance
FRONT_REACH = 14.0           # and runs up to the street if its building stands this near it
CLUSTER_GAP = 2.2            # walled buildings closer than this share a compound
OUTBUILDING = (45.0, 4.0)    # an unwalled building under this area (m2), within this distance (m) of a walled one, is inside its compound
SETBACK = 0.5                # a wall stands this far clear of every barrier
SAMPLE = 1.5                 # spacing of the points that stand for a footprint in the Voronoi diagram
CELL_TIDY = 0.3              # the lines between cells are simplified to within this,
# and straightened to within the first of these (m), in turn, where the line then clears every footprint by the second
STRAIGHTEN = ((1.0, 0.35), (2.0, 0.35), (4.0, 0.4), (8.0, 0.5))
SITE_MARGIN = 160.0          # footprints this far beyond a tile's compounds take part in its diagram
PLOT_MARGIN = 80.0           # plots are worked out this far beyond them, so the far side of a shared wall is known
STRIP = 2.5                  # two plots nearer than this share one wall instead of leaving a strip between two
SLIVER = 0.6                 # parts of a plot narrower than twice this are dropped
TIDY = 0.15                  # a wall line is simplified to within this (its ends stay, so walls still meet)
ROAD_TIDY = 0.25             # and the barriers before anything is measured from them, the same for every plot along a road
SHARE = 4.0                  # two plots share a wall if they face each other, under STRIP apart, for at least this length
# half widths (m) of what the game draws along a line mapped without one
WATERWAY_HALF = {"river": 7.0, "canal": 5.0, "stream": 2.5, "drain": 1.5, "ditch": 0.8}
RAIL_HALF = 2.5
G: dict = {}                 # shared with forked workers


def pieces(g) -> list[LineString]:
    if g is None or g.is_empty:
        return []
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "LineString" and p.length > 0]


def polygons(g) -> list[Polygon]:
    if g is None or g.is_empty:
        return []
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def barriers(roads_stage: dict, ov: dict) -> tuple[np.ndarray, np.ndarray]:
    """(street polygons, everything a wall must not stand on). Streets are what a plot fronts and a gate opens on."""
    street, extra = [], []
    drains, dw = [], []
    for tl in roads_stage["chunks"].values():
        for kind in ("surfaces", "sidewalks", "shoulders"):
            street += [g for g, _ in tl[kind] if g is not None and not g.is_empty]
        for line, _typ, w in tl.get("drains", ()):
            drains.append(line)
            dw.append(w)
        extra += [g for g, _ in tl.get("decks", ()) if g is not None and not g.is_empty]
        extra += [b["line"].buffer(b["width"] / 2.0, cap_style="flat", quad_segs=2) for b in tl.get("bridges", ()) if b["line"].length > 0]
    # ground dug out for a road in a cutting (roads.py / cuts.py): floor and banks, so no compound runs down a bank
    street += list(roads_stage.get("cut_areas", []))
    if drains:                                              # the channel itself, drawn just outside the sidewalk or the carriageway
        extra += list(shapely.buffer(np.array(drains, dtype=object), np.array(dw) / 2.0, cap_style="flat", quad_segs=2))
    for a in ov["areas"]:
        if a["cat"] in (1, 9):                              # water, airport pavement
            rings = a["rings"]
            if len(rings[0]) >= 4:
                extra.append(shapely.make_valid(Polygon(rings[0], [r for r in rings[1:] if len(r) >= 4])))
    for r in ov["lines"]["waterway"]:
        half = WATERWAY_HALF.get(r.get("tags", {}).get("waterway"))
        if half and len(r["xy"]) >= 2:
            extra.append(LineString(r["xy"]).buffer(half, quad_segs=2))
    for r in ov["lines"]["railway"]:
        if len(r["xy"]) >= 2:
            extra.append(LineString(r["xy"]).buffer(RAIL_HALF, quad_segs=2))
    for r in ov["lines"]["aeroway"]:
        if len(r["xy"]) >= 2:
            extra.append(LineString(r["xy"]).buffer(max(r.get("width", 20.0), 6.0) / 2.0, cap_style="flat", quad_segs=2))
    extra = [p for g in extra for p in polygons(g)]
    bars = shapely.simplify(np.array(street + extra, dtype=object), ROAD_TIDY)
    return np.array(street, dtype=object), bars[~shapely.is_empty(bars)]


def compounds(polys: np.ndarray, walled: np.ndarray, area: np.ndarray, tree: shapely.STRtree) -> np.ndarray:
    """The compound each building belongs to, as the lowest index among its walled buildings (its own index if it stands alone)."""
    n = len(polys)
    wi = np.flatnonzero(walled)
    a, b = tree.query(polys[wi], predicate="dwithin", distance=CLUSTER_GAP)
    a = wi[a]
    m = walled[b] & (a < b)
    _, comp = connected_components(coo_matrix((np.ones(int(m.sum()), np.int8), (a[m], b[m])), shape=(n, n)), directed=False)
    root = np.full(comp.max() + 1, n, np.int64)
    np.minimum.at(root, comp, np.arange(n))
    lab = root[comp]
    small = np.flatnonzero(~walled & (area < OUTBUILDING[0]))
    a, b = tree.query(polys[small], predicate="dwithin", distance=OUTBUILDING[1])
    m = walled[b]
    a, b = small[a[m]], b[m]
    if len(a):
        d = shapely.distance(polys[a], polys[b])
        order = np.lexsort((b, d, a))
        a, b = a[order], b[order]
        first = np.r_[True, a[1:] != a[:-1]]
        lab[a[first]] = lab[b[first]]
    return lab


def cells_of(sb: np.ndarray, org: np.ndarray) -> np.ndarray:
    """Cells of the Voronoi diagram of the footprints `sb`, one per compound (and per building outside a compound), as polygons."""
    polys, lab = G["polys"], G["lab"]
    xy, idx = shapely.get_coordinates(shapely.segmentize(shapely.boundary(polys[sb]), SAMPLE), return_index=True)
    q = np.round((xy - org) * 1000.0).astype(np.int64)
    _, first = np.unique(q, axis=0, return_index=True)
    first.sort()
    pts = xy[first] - org
    pl = lab[sb][idx[first]]
    # four far points close every cell
    lo, hi = pts.min(axis=0) - 6000.0, pts.max(axis=0) + 6000.0
    pts = np.vstack([pts, [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]]])
    pl = np.r_[pl, -1, -2, -3, -4]
    vor = Voronoi(pts)
    rp, rv = vor.ridge_points, np.asarray(vor.ridge_vertices)
    m = (rv >= 0).all(axis=1) & (pl[rp[:, 0]] != pl[rp[:, 1]])
    segs = vor.vertices[rv[m]] + org
    segs = segs[np.hypot(*(segs[:, 1] - segs[:, 0]).T) > 1e-7]
    chains = shapely.get_parts(shapely.line_merge(shapely.multilinestrings(shapely.linestrings(segs))))
    # straighten the lines between cells (where a plot's corner runs past its cell, the cell's line is its wall): as far
    # as a line stays clear of every footprint, and no footprint stands between it and its straightened form
    rtree = shapely.STRtree(polys[sb])
    reps = shapely.STRtree(shapely.point_on_surface(polys[sb]))
    base = shapely.simplify(chains, CELL_TIDY, preserve_topology=False)
    out = base.copy()
    long = shapely.get_num_points(chains) >= 3
    for tol, need in STRAIGHTEN:
        s = shapely.simplify(chains, tol, preserve_topology=False)
        ok = long & (shapely.get_num_points(s) < shapely.get_num_points(out))
        ok[rtree.query(s, predicate="dwithin", distance=need)[0]] = False
        idx = np.flatnonzero(ok)
        if len(idx):                                        # the ring of each line and its straightened form, run backwards
            axy, ai = shapely.get_coordinates(chains[idx], return_index=True)
            sxy, si = shapely.get_coordinates(s[idx], return_index=True)
            gi = np.r_[ai, si[::-1]]
            order = np.argsort(gi, kind="stable")
            rings = shapely.polygons(shapely.linearrings(np.vstack([axy, sxy[::-1]])[order], indices=gi[order]))
            ok[idx[np.unique(reps.query(rings, predicate="contains")[0])]] = False
        out = np.where(ok, s, out)
    for _ in range(2):                                      # two straightened lines must not cross
        a, b = shapely.STRtree(out).query(out, predicate="crosses")
        if not len(a):
            break
        bad = np.unique(np.r_[a, b])
        out[bad] = base[bad]
    return shapely.get_parts(shapely.polygonize(out))


def opened(g):
    """The shape without its parts narrower than 2 x SLIVER. (Shrunk with round joins: GEOS loses thin parts when it shrinks
    with mitred ones. The mitred growing-back overshoots a hollow corner by a few cm, hence the intersection.)"""
    return g.buffer(-SLIVER, quad_segs=4).buffer(SLIVER, join_style="mitre").intersection(g)


def plot_of(cell, o: np.ndarray, f: np.ndarray, s: np.ndarray, box: tuple[float, float, float, float], margin: tuple[float, float, float],
            front: float | None, members) -> tuple | None:
    """A compound's plot: a rectangle round the footprints' box (f0, f1, s0, s1 along the axes f and s from o), inside its
    cell and clear of the barriers. `margin` is the yard at the front, the back and the sides; a side stands nearer than
    that where the cell ends nearer (measured by rays from the box, a metre apart), so the plot stays a rectangle square
    to its building. `front` is where the front edge goes when the plot runs up to its street: the street's edge then
    shapes the front. Returns the plot and the land it could have had (its cell near the rectangle, clear of the barriers)."""
    bars, btree = G["bars"], G["bar_tree"]
    f0, f1, s0, s1 = box
    mf, mb, ms = margin
    at = lambda F, S: o + np.multiply.outer(F, f) + np.multiply.outer(S, s)
    rect = lambda a0, a1, b0, b1: Polygon(at(np.array([a0, a1, a1, a0]), np.array([b0, b0, b1, b1])))
    big = rect(f0 - mb - STRIP, (front if front is not None else f1 + mf) + STRIP, s0 - ms - STRIP, s1 + ms + STRIP)
    avail = cell.intersection(big)
    bi = btree.query(big, predicate="dwithin", distance=SETBACK + 1.0)   # one just outside still sets the land's edge back
    if len(bi):
        x0, y0, x1, y1 = big.bounds
        parts = shapely.get_parts(shapely.clip_by_rect(bars[bi], x0 - 4.0, y0 - 4.0, x1 + 4.0, y1 + 4.0))
        parts = parts[shapely.get_type_id(parts) == 3]
        if len(parts):                                      # closed over 1 m, so a drain's end or a kerb's step does not notch the wall (shrunk round: see opened)
            avail = avail.difference(shapely.union_all(parts).buffer(SETBACK + 1.0, join_style="mitre", mitre_limit=2.0).buffer(-1.0, quad_segs=3))
    if avail.is_empty:
        return None

    def yard(along_f: bool, edge: float, sign: float, t0: float, t1: float, m: float) -> float:
        t = np.arange(t0 + 0.5, t1, 1.0) if t1 - t0 > 1.0 else np.array([(t0 + t1) / 2.0])
        e0, e1 = np.full(len(t), edge - sign * 0.05), np.full(len(t), edge + sign * m)
        a, b = (at(t, e0), at(t, e1)) if along_f else (at(e0, t), at(e1, t))
        ln = shapely.length(shapely.intersection(shapely.linestrings(np.stack([a, b], axis=1)), avail)) - 0.05
        ln = ln[ln > 0.0]                                   # a ray that starts outside the land (a footprint over a road) says nothing
        return max(float(ln.min()), 0.0) if len(ln) else m
    a1 = front if front is not None else f1 + yard(False, f1, 1.0, s0, s1, mf)
    a0 = f0 - yard(False, f0, -1.0, s0, s1, mb)
    b1 = s1 + yard(True, s1, 1.0, f0, f1, ms)
    b0 = s0 - yard(True, s0, -1.0, f0, f1, ms)
    plot = opened(avail.intersection(rect(a0, a1, b0, b1)))
    keep = [p for p in polygons(plot) if p.area >= 20.0 and p.intersection(members).area > 1.0]
    if not keep:
        return None
    return unary_union(keep), avail, (a0, a1, b0, b1)


def shared(plot, land, o: np.ndarray, f: np.ndarray, s: np.ndarray, lim: tuple[float, float, float, float], front: float | None, lows, low_land):
    """The plot with each side moved out to a neighbour's edge (`lows`: the plots near it that keep their walls) where that
    edge faces it less than STRIP away over SHARE or more: the rectangle then runs into the neighbour, which is cut out of
    it, so the neighbour's edge is the boundary there. `front` is the footprints' front edge when the plot runs on to its
    street: there the gap is measured from where the plot stops short of a neighbour. None if no side moves."""
    a0, a1, b0, b1 = lim
    at = lambda F, S: o + np.multiply.outer(F, f) + np.multiply.outer(S, s)
    u = unary_union(lows)
    out = [a0, a1, b0, b1]
    moved = False
    for n, (along_f, edge, sign, t0, t1) in enumerate(((False, a0, -1.0, b0, b1), (False, a1, 1.0, b0, b1), (True, b0, -1.0, a0, a1), (True, b1, 1.0, a0, a1))):
        if t1 - t0 < SHARE:
            continue
        t = np.arange(t0 + 0.5, t1, 1.0)
        if n == 1 and front is not None:                    # from the building out to the street: the plot may stop at a neighbour's cell
            e0, e1 = np.full(len(t), front), np.full(len(t), edge)
            rays = shapely.linestrings(np.stack([at(e0, t), at(e1, t)], axis=1))
            d = shapely.distance(shapely.points(at(e0, t)), shapely.intersection(rays, u))
            hit = d - shapely.length(shapely.intersection(rays, plot)) < STRIP
            if hit.sum() >= SHARE:
                out[1] = front + float(d[hit].max()) + 0.3
                moved = True
            continue
        e0, e1 = np.full(len(t), edge), np.full(len(t), edge + sign * 2.0 * STRIP)
        a, b = (at(t, e0), at(t, e1)) if along_f else (at(e0, t), at(e1, t))
        d = shapely.distance(shapely.points(a), shapely.intersection(shapely.linestrings(np.stack([a, b], axis=1)), u))
        if (d < STRIP).sum() >= SHARE:                      # nan where the ray meets no neighbour; then out to the far end of its edge
            out[n] = edge + sign * (float(np.nanmax(d)) + 0.3)
            moved = True
    if not moved:
        return None
    rect = Polygon(at(np.array([out[0], out[1], out[1], out[0]]), np.array([out[2], out[2], out[3], out[3]])))
    g = opened(unary_union([plot, rect.intersection(unary_union([land] + low_land))]).difference(u))
    keep = [p for p in polygons(g) if p.intersects(plot)]
    return unary_union(keep) if keep else None


def extended(pc: LineString, facades, others) -> np.ndarray:
    """The line's points, with each end that was cut at a facade or at a neighbour's wall carried on to meet it."""
    c = np.array(pc.coords)
    if len(c) < 2 or np.hypot(*(c[0] - c[-1])) < 1e-6:
        return c
    for end, nxt in ((0, 1), (-1, -2)):
        d = c[end] - c[nxt]
        ln = float(np.hypot(*d))
        if ln < 1e-6:
            continue
        p = Point(c[end])
        e = 0.3 if facades is not None and facades.distance(p) < 0.02 else 0.15 if others is not None and others.distance(p) < 0.02 else 0.0
        c[end] = c[end] + d / ln * e
    return c


def do_tile(tile: tuple[int, int]) -> dict:
    polys, lab, key, area, cx, cy, typ, ctx = (G[k] for k in ("polys", "lab", "key", "area", "cx", "cy", "typ", "ctx"))
    walled, members, tree = G["walled"], G["members"], G["poly_tree"]
    sp, st = G["street_polys"], G["street_tree"]
    own = G["tile_roots"][tile]
    own_s = set(own.tolist())
    stats = Counter()
    # the footprints that take part, and the compounds worked out here: this tile's, and those around them
    ob = np.concatenate([members[r] for r in own])
    bx = shapely.bounds(polys[ob])
    x0, y0, x1, y1 = bx[:, 0].min(), bx[:, 1].min(), bx[:, 2].max(), bx[:, 3].max()
    sb = np.sort(tree.query(shapely.box(x0 - SITE_MARGIN, y0 - SITE_MARGIN, x1 + SITE_MARGIN, y1 + SITE_MARGIN), predicate="intersects"))
    near = walled[sb] & (cx[sb] > x0 - PLOT_MARGIN) & (cx[sb] < x1 + PLOT_MARGIN) & (cy[sb] > y0 - PLOT_MARGIN) & (cy[sb] < y1 + PLOT_MARGIN)
    roots = np.unique(np.r_[lab[sb[near]], own])
    cells = cells_of(sb, np.array([x0, y0]))
    if len(cells) == 0:
        return {"walls": [], "gates": [], "stats": stats}

    # each compound's cell: the one its buildings stand in (a cell claimed by two compounds goes to the one with more of them in it)
    wm = np.concatenate([members[r] for r in roots])
    wr = np.concatenate([np.full(len(members[r]), r) for r in roots])
    a, c = shapely.STRtree(cells).query(shapely.point_on_surface(polys[wm]), predicate="within")
    claims: dict[int, Counter] = defaultdict(Counter)
    for k in range(len(a)):
        claims[int(c[k])][int(wr[a[k]])] += 1
    cell_of: dict[int, list[int]] = defaultdict(list)
    for ci, cnt in claims.items():
        cell_of[min(cnt, key=lambda r: (-cnt[r], r))].append(ci)

    # the nearest street of each compound: the point on a footprint, the point on the street
    si, sj = st.query(polys[wm], predicate="dwithin", distance=MAX_STREET_DIST)
    street: dict[int, tuple] = {}
    if len(si):
        sd = shapely.distance(polys[wm[si]], sp[sj])
        order = np.lexsort((sj, sd, wr[si]))
        first = order[np.r_[True, wr[si][order][1:] != wr[si][order][:-1]]]
        pq = shapely.get_coordinates(shapely.shortest_line(polys[wm[si[first]]], sp[sj[first]])).reshape(-1, 2, 2)
        for k, f in enumerate(first):
            street[int(wr[si[f]])] = (pq[k, 0], pq[k, 1], float(sd[f]), int(sj[f]))

    plots: dict[int, object] = {}
    land: dict[int, object] = {}
    frames: dict[int, tuple] = {}
    mains: dict[int, int] = {}
    for r in roots:
        r = int(r)
        mem = members[r]
        if r not in street:
            stats["no_street"] += r in own_s
            continue
        if r not in cell_of:
            stats["no_cell"] += r in own_s
            continue
        main = int(mem[np.argmax(area[mem])])
        p, q, dg, _ = street[r]
        o = np.array([cx[main], cy[main]])
        n = q - p if dg > 1e-6 else q - o
        nl = float(np.hypot(*n))
        # the main building's own axes; the front is the one that faces the street
        env = np.asarray(shapely.oriented_envelope(polys[main]).exterior.coords)
        e0 = env[1] - env[0]
        l0 = float(np.hypot(*e0))
        a0 = e0 / l0 if l0 > 1e-6 else np.array([1.0, 0.0])
        n = n / nl if nl > 1e-6 else a0
        f = max((a0, -a0, np.array([-a0[1], a0[0]]), np.array([a0[1], -a0[0]])), key=lambda v: float(v @ n))
        s = np.array([-f[1], f[0]])
        rel = np.vstack([np.asarray(polys[int(i)].exterior.coords) for i in mem]) - o
        F, S = rel @ f, rel @ s
        _, sm, bm, _, _ = SPEC_BY_CODE[int(typ[main])]
        jit = 0.8 + 0.4 * hash_arr(np.array([key[main]], np.uint32), 53)[0]
        front = None
        if dg <= FRONT_REACH:                             # up to the street: far enough that both front corners are over its edge
            fn = max(float(f @ n), 0.5)
            need = max((1.5 - float((o + s * sv - q) @ n)) / fn for sv in (S.min() - sm * jit, S.max() + sm * jit))
            front = min(max(need, F.max() + 1.0), F.max() + FRONT_REACH + 8.0)
        try:                                              # a house behind others has its own yard at the front too
            cell = cells[cell_of[r][0]] if len(cell_of[r]) == 1 else unary_union([cells[k] for k in cell_of[r]])
            plot = plot_of(cell, o, f, s, (F.min(), F.max(), S.min(), S.max()), (bm * jit, bm * jit, sm * jit), front,
                           unary_union([polys[int(i)] for i in mem]) if len(mem) > 1 else polys[main])
        except shapely.errors.GEOSException:
            stats["failed"] += r in own_s
            continue
        if plot is None:
            stats["clipped_away"] += r in own_s
            continue
        plots[r], land[r], lim = plot
        frames[r] = (o, f, s, lim, float(F.max()) if front is not None else None)
        mains[r] = main

    walls, gates = [], []
    pr = np.array(sorted(plots), np.int64)
    if len(pr) == 0:
        return {"walls": walls, "gates": gates, "stats": stats}
    pg = np.array([plots[int(r)] for r in pr], dtype=object)
    # two plots that face each other less than STRIP apart share one wall: the edge of the one with the lower key (they
    # go first, so each sees its neighbours as they end up)
    rank = {int(k): i for i, k in enumerate(sorted(range(len(pr)), key=lambda k: (int(key[mains[int(pr[k])]]), int(pr[k]))))}
    a, b = shapely.STRtree(pg).query(pg, predicate="dwithin", distance=STRIP)
    close = defaultdict(list)
    for k in range(len(a)):
        if rank[int(b[k])] < rank[int(a[k])]:
            close[int(a[k])].append(int(b[k]))
    grown = pg.copy()
    for k in sorted(close, key=rank.get):
        r = int(pr[k])
        try:
            g = shared(pg[k], land[r], *frames[r], [grown[j] for j in close[k]], [land[int(pr[j])] for j in close[k]])
            if g is not None:
                grown[k] = g
        except shapely.errors.GEOSException:
            pass
    pg = shapely.simplify(grown, 0.1)
    plots = {int(r): pg[k] for k, r in enumerate(pr)}
    ptree = shapely.STRtree(pg)
    for r in own:
        r = int(r)
        if r not in plots:
            continue
        plot, main = plots[r], mains[r]
        try:
            line = plot.boundary
            # the shared side is walled by the neighbour with the lower key
            mine = (int(key[main]), r)
            nb = [int(k) for k in ptree.query(plot.buffer(0.3), predicate="intersects")
                  if int(pr[k]) != r and (int(key[mains[int(pr[k])]]), int(pr[k])) < mine]
            others = unary_union([pg[k].buffer(0.25) for k in nb]) if nb else None
            fb = tree.query(plot.buffer(1.0), predicate="intersects")
            facades = unary_union([polys[int(b)].buffer(0.3) for b in fb]) if len(fb) else None
            for u in (others, facades):
                if u is not None:
                    line = line.difference(u)
            if line.geom_type == "MultiLineString":
                line = shapely.line_merge(line)
        except shapely.errors.GEOSException:
            stats["failed"] += 1
            continue
        stats["plots"] += 1
        code = int(typ[main])
        _, _, _, h, mat = SPEC_BY_CODE[code]
        first = len(walls)
        for pc in pieces(line):
            if pc.length < 1.2:
                continue
            xy = extended(pc.simplify(TIDY), facades, others)
            walls.append({"xy": xy, "mat": MAT[mat], "h": int(round(h * 10)), "typ": code, "ctx": int(ctx[main]), "pal": int(G["pal"][main]),
                          "src": 0, "owner": main})
        # the gate: on the wall nearest the street in front of the main building
        target = Point(shapely.get_coordinates(shapely.shortest_line(Point(cx[main], cy[main]), sp[street[r][3]]))[1])
        reach = 3.5 if street[r][2] <= FRONT_REACH else MAX_STREET_DIST + 6.0
        best = None
        for wi in range(first, len(walls)):
            ls = LineString(walls[wi]["xy"])
            dd = ls.distance(target)
            if dd < reach and (best is None or dd < best[0]):
                best = (dd, wi, ls)
        if best is None:
            continue
        _, wi, ls = best
        gw = min(3.4 if area[main] >= 220 else 2.6, ls.length - 1.0)
        if gw < 1.1:
            continue
        c0 = min(max(ls.project(target), gw / 2 + 0.5), ls.length - gw / 2 - 0.5)
        gp = ls.interpolate(c0)
        ga, gb = ls.interpolate(max(c0 - 0.3, 0.0)), ls.interpolate(min(c0 + 0.3, ls.length))
        w = walls[wi]
        walls[wi] = None
        for part in (substring(ls, 0.0, c0 - gw / 2), substring(ls, c0 + gw / 2, ls.length)):
            if part.geom_type == "LineString" and part.length >= 0.6:
                walls.append({**w, "xy": np.asarray(part.coords)})
        gates.append({"x": gp.x, "y": gp.y, "head": math.atan2(gb.y - ga.y, gb.x - ga.x), "w": gw, "typ": code, "ctx": int(ctx[main]),
                      "pal": int(G["pal"][main]), "src": 0})
        stats["gates"] += 1
    walls = [w for w in walls if w is not None]
    stats["walls"] = len(walls)
    stats["wall_m"] = int(sum(LineString(w["xy"]).length for w in walls))
    return {"walls": walls, "gates": gates, "stats": stats}


def run() -> None:
    t0 = time.time()
    with open(STAGE / ("buildings_t.pkl"), "rb") as f:
        B = pickle.load(f)["buildings"]
    with open(STAGE / "roads.pkl", "rb") as f:
        roads_stage = pickle.load(f)
    with open(STAGE / "overview.pkl", "rb") as f:
        ov = pickle.load(f)
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    n = len(B)
    bbox = os.environ.get("PLOTS_BBOX")
    bb = [[float(v) for v in b.split(",")] for b in bbox.split(";")] if bbox else None
    polys = np.array([b["poly"] for b in B], dtype=object)
    cx = np.array([b["cx"] for b in B]); cy = np.array([b["cy"] for b in B])
    typ = np.array([b["typ"] for b in B], np.int64)
    ctx = np.array([b["ctx"] for b in B], np.int64)
    key = np.array([b["key"] for b in B], np.uint32)
    pal = np.array([b["pal"] & 15 for b in B], np.int64)
    area = shapely.area(polys)
    # who gets a wall
    u = hash_arr(key, 51)
    walled = np.zeros(n, bool)
    for code, (probs, *_rest) in SPEC_BY_CODE.items():
        m = typ == code
        pr = np.array(probs)[ctx[m]]
        walled[np.flatnonzero(m)] = u[m] < pr
    walled &= area >= 25.0
    if bb:
        walled &= np.any([(cx >= b[0]) & (cx <= b[2]) & (cy >= b[1]) & (cy <= b[3]) for b in bb], axis=0)
    print(f"  {int(walled.sum()):,} of {n:,} buildings get a compound wall in {time.time() - t0:.0f} s", file=sys.stderr)

    street_polys, bars = barriers(roads_stage, ov)
    poly_tree = shapely.STRtree(polys)
    lab = compounds(polys, walled, area, poly_tree)
    wi = np.flatnonzero(walled)
    order = wi[np.argsort(lab[wi], kind="stable")]
    cut = np.flatnonzero(np.r_[True, lab[order][1:] != lab[order][:-1]])
    members = {int(lab[order[c]]): order[c:e] for c, e in zip(cut, np.r_[cut[1:], len(order)])}
    tiles = defaultdict(list)
    for r in members:
        tiles[(int((cx[r] - DETAIL[0]) // PACK), int((cy[r] - DETAIL[1]) // PACK))].append(r)
    G.update(polys=polys, typ=typ, ctx=ctx, key=key, area=area, cx=cx, cy=cy, walled=walled, pal=pal, lab=lab, members=members,
             street_polys=street_polys, street_tree=shapely.STRtree(street_polys), bars=bars, bar_tree=shapely.STRtree(bars),
             poly_tree=poly_tree, tile_roots={t: np.array(sorted(v), np.int64) for t, v in tiles.items()})
    print(f"  {len(members):,} compounds in {len(tiles)} tiles, {len(street_polys):,} street polygons, {len(bars):,} barriers at {time.time() - t0:.0f} s",
          file=sys.stderr)

    workers = max(1, min(9, (os.cpu_count() or 4) - 1))
    out = {"walls": [], "gates": []}
    stats = Counter()
    with get_context("fork").Pool(workers) as pool:
        for r in pool.imap_unordered(do_tile, sorted(tiles, key=lambda t: -len(tiles[t]))):
            out["walls"] += r["walls"]
            out["gates"] += r["gates"]
            stats.update(r["stats"])
    print(f"  generated: {stats['plots']:,} compounds, {len(out['walls']):,} wall lines ({stats['wall_m'] / 1000:.1f} km), {stats['gates']:,} gates, "
          f"{stats['no_street']:,} without a street, {stats['no_cell']:,} without a cell, {stats['clipped_away']:,} clipped away, "
          f"{stats['failed']:,} failed at {time.time() - t0:.0f} s", file=sys.stderr)

    # ---------------------------------------------------------------- mapped walls and gates win
    mapped = []
    st = G["street_tree"]
    for r in ov["lines"]["barrier"]:
        t = r.get("tags", {})
        b = t.get("barrier")
        if b not in ("wall", "fence", "retaining_wall"):
            continue
        h = parse_length(t.get("height")) or (2.0 if b != "fence" else 1.8)
        mat = MAT["render"] if b == "wall" else MAT["sheet"] if b == "fence" else MAT["block"]
        rec = {"mat": mat, "h": int(round(min(h, 6.0) * 10)), "typ": TYP["compound"], "ctx": CTX["planned"],
               "pal": int(hash_arr(np.array([r["id"] & 0xFFFFFFFF], np.uint32), 55)[0] * 16) % 16, "src": 1, "owner": -1}
        ls = LineString(r["xy"])
        hit = st.query(ls, predicate="intersects")
        if len(hit):                                       # a mapped wall drawn across a road stops at its edges: that is its gateway
            ls = ls.difference(shapely.union_all(street_polys[hit]))
        mapped += [{**rec, "xy": np.asarray(pc.coords)} for pc in pieces(ls) if pc.length >= 1.0]
    if mapped:
        mu = unary_union([LineString(w["xy"]).buffer(1.5) for w in mapped])
        kept = []
        for w in out["walls"]:
            ls = LineString(w["xy"])
            for pc in pieces(ls.difference(mu)):
                if pc.length >= 1.0:
                    kept.append({**w, "xy": np.asarray(pc.coords)})
        out["walls"] = kept + mapped
    mg = []
    for nid, t, x, y in osm["points"]:
        if t.get("barrier") == "gate" and in_detail(x, y):
            mg.append({"x": x, "y": y, "head": 0.0, "w": 3.0, "typ": TYP["compound"], "ctx": CTX["planned"], "pal": 0, "src": 1})
    out["gates"] += mg
    out["stats"] = {"plots": int(stats["plots"]), "generated_lines": int(len(out["walls"]) - len(mapped)), "generated_km": round(stats["wall_m"] / 1000, 1),
                    "mapped_lines": len(mapped), "mapped_km": round(sum(LineString(w["xy"]).length for w in mapped) / 1000, 1),
                    "gates": int(stats["gates"]), "mapped_gates": len(mg), "walled_buildings": int(walled.sum()), "buildings": n}
    dst = STAGE / (os.environ.get("PLOTS_OUT") or ("walls_debug.pkl" if bb else "walls.pkl"))
    tmp = dst.with_suffix(".tmp")
    with open(tmp, "wb") as f:
        pickle.dump(out, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(dst)
    print(f"plots: {out['stats']} in {time.time() - t0:.0f} s -> {dst.name}", file=sys.stderr)


if __name__ == "__main__":
    run()
